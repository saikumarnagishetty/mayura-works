/*
 * A small query builder for Cloudflare D1. Every statement carries the access rule of whoever
 * is asking (rules.ts). It never throws for a refused or invalid request: like the pages expect,
 * the answer is { data, error }.
 */
import { operations } from "./operations.ts";
import { buckets, fileRule, rulesFor, type Actor, type Bucket } from "./rules.ts";

export type Param = string | number | null;
export type Row = Record<string, unknown>;
export type Statement = { sql: string; params: Param[] };
/** The database itself: D1 on Cloudflare, a SQLite file everywhere else. A batch saves everything or nothing. */
export type Driver = { all(s: Statement): Promise<Row[]>; batch(list: Statement[]): Promise<Row[][]> };
/** Where file contents are kept: Workers KV on Cloudflare, a folder everywhere else. */
export type Blobs = { put(key: string, bytes: Uint8Array): Promise<void>; get(key: string): Promise<Uint8Array<ArrayBuffer> | null>; remove(prefix: string): Promise<void> };

export type DbError = { code: string; message: string };
// Rows are read by many pages that each know their own columns, so they are not typed here.
/* eslint-disable @typescript-eslint/no-explicit-any */
type OneRow = any;
type Rows = any[];
/* eslint-enable @typescript-eslint/no-explicit-any */
export type Result<T = OneRow> = { data: T; error: null; count: number | null } | { data: null; error: DbError; count: null };

export class Refused extends Error {
  code: string;
  constructor(code: string, message: string) { super(message); this.code = code; }
}
const noAccess = () => new Refused("42501", "This account may not do that");

/** The codes match the ones lib/action.ts turns into plain sentences. */
export function asError(e: unknown): DbError {
  if (e instanceof Refused) return { code: e.code, message: e.message };
  const m = e instanceof Error ? e.message : String(e);
  const rule = /RULE:(.+?)(?:: SQLITE_|$)/.exec(m);
  if (rule) return { code: "P0001", message: rule[1] };
  const code = /FOREIGN KEY constraint/.test(m) ? "23503" : /UNIQUE constraint/.test(m) ? "23505" : /(CHECK|NOT NULL) constraint/.test(m) ? "23514" : "DB";
  return { code, message: m };
}

const json: Record<string, string[]> = { enquiries: ["services"], calls: ["transcript"], site_content: ["value"], founders: ["links"] };
const yesNo: Record<string, string[]> = { messages: ["from_agency"], portfolio_items: ["is_concept", "published"], calls: ["spoke"] };
const money = new Set(["value_inr", "gst_rate", "amount"]);
const times = /^(created|updated|starts|started|notified)_at$/;
const touched = new Set(["clients", "leads", "projects", "tasks", "revision_requests", "site_content", "founders", "portfolio_items", "invoices"]);
const noId = new Set(["client_members", "site_content", "founders"]);
/** Lists whose natural order is not alphabetical. */
const ranks: Record<string, string[]> = { "tasks.status": ["todo", "doing", "done"] };

const column = (c: string) => { if (!/^[a-z][a-z0-9_]{0,40}$/.test(c)) throw new Refused("42703", "Unknown column"); return c; };

function encode(table: string, col: string, v: unknown): Param {
  if (json[table]?.includes(col)) return JSON.stringify(v);
  if (v === null || v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return money.has(col) ? Math.round(v * 100) / 100 : v;
  if (times.test(col)) { const d = new Date(String(v)); if (Number.isNaN(d.getTime())) throw new Refused("22007", "Not a time"); return d.toISOString(); }
  return String(v);
}
function decode(table: string, row: Row): Row {
  const out: Row = { ...row };
  for (const c of json[table] ?? []) if (typeof out[c] === "string") out[c] = JSON.parse(out[c] as string);
  for (const c of yesNo[table] ?? []) if (c in out) out[c] = Boolean(out[c]);
  return out;
}

type Kind = "select" | "insert" | "update" | "delete";

class Query<T = Rows> implements PromiseLike<Result<T>> {
  private kind: Kind = "select";
  private rows: Row[] = [];
  private cols: string[] | null = null;
  private wantsRows = true;
  private where: string[] = [];
  private params: Param[] = [];
  private sort: string[] = [];
  private max: number | null = null;
  private counted = false;
  private headOnly = false;
  private one: "single" | "maybe" | null = null;
  private conflict: { on: string[]; ignore: boolean } | null = null;
  private broken: unknown = null;
  private driver: Driver;
  private actor: Actor;
  private table: string;
  constructor(driver: Driver, actor: Actor, table: string) { this.driver = driver; this.actor = actor; this.table = table; }

  select(cols = "*", o: { count?: "exact"; head?: boolean } = {}) {
    this.wantsRows = true;
    this.counted = o.count === "exact";
    this.headOnly = Boolean(o.head);
    return this.safely(() => { this.cols = cols === "*" ? null : cols.split(",").map((c) => column(c.trim())); });
  }
  insert(rows: object | object[]) { this.kind = "insert"; this.rows = [rows].flat() as Row[]; this.wantsRows = false; return this; }
  upsert(rows: object | object[], o: { onConflict: string; ignoreDuplicates?: boolean }) {
    this.insert(rows);
    return this.safely(() => { this.conflict = { on: o.onConflict.split(",").map(column), ignore: Boolean(o.ignoreDuplicates) }; });
  }
  update(values: object) { this.kind = "update"; this.rows = [values as Row]; this.wantsRows = false; return this; }
  delete() { this.kind = "delete"; this.wantsRows = false; return this; }

  eq(c: string, v: unknown) { return this.compare(c, "=", v); }
  neq(c: string, v: unknown) { return this.compare(c, "<>", v); }
  gt(c: string, v: unknown) { return this.compare(c, ">", v); }
  gte(c: string, v: unknown) { return this.compare(c, ">=", v); }
  lt(c: string, v: unknown) { return this.compare(c, "<", v); }
  in(c: string, list: readonly unknown[]) { return this.safely(() => { this.where.push(`${column(c)} in (select value from json_each(?))`); this.params.push(JSON.stringify(list)); }); }
  notIn(c: string, list: readonly unknown[]) { return this.safely(() => { this.where.push(`${column(c)} not in (select value from json_each(?))`); this.params.push(JSON.stringify(list)); }); }
  order(c: string, o: { ascending?: boolean; nullsFirst?: boolean } = {}) {
    const up = o.ascending ?? true, first = o.nullsFirst ?? !up;
    return this.safely(() => {
      const rank = ranks[`${this.table}.${column(c)}`];
      const by = rank ? `case ${c} ${rank.map((r, i) => `when '${r}' then ${i}`).join(" ")} end` : /name$/.test(c) ? `${c} collate nocase` : c;
      this.sort.push(`${by} ${up ? "asc" : "desc"} nulls ${first ? "first" : "last"}`);
    });
  }
  limit(n: number) { this.max = Math.max(0, Math.floor(n)); return this; }
  single() { this.one = "single"; return this as unknown as Query<OneRow>; }
  maybeSingle() { this.one = "maybe"; return this as unknown as Query<OneRow>; }

  then<A = Result<T>, B = never>(ok?: ((r: Result<T>) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) { return (this.run() as Promise<Result<T>>).then(ok, bad); }

  private safely(f: () => void) { try { f(); } catch (e) { this.broken ??= e; } return this; }
  private compare(c: string, op: string, v: unknown) { return this.safely(() => { this.where.push(`${column(c)} ${op} ?`); this.params.push(encode(this.table, c, v)); }); }

  private statement(rule: string, count = false): Statement {
    const where = `where ${[`(${rule})`, ...this.where].join(" and ")}`, values = this.rows[0];
    if (this.kind === "delete") return { sql: `delete from ${this.table} ${where} returning *`, params: this.params };
    if (this.kind === "update") {
      const cols = Object.keys(values).filter((c) => values[c] !== undefined).map(column);
      const set = cols.map((c) => `${c} = ?`);
      if (touched.has(this.table)) set.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
      return { sql: `update ${this.table} set ${set.join(", ")} ${where} returning *`, params: [...cols.map((c) => encode(this.table, c, values[c])), ...this.params] };
    }
    if (count) return { sql: `select count(*) as n from ${this.table} ${where}`, params: this.params };
    return { sql: `select ${this.cols?.join(", ") ?? "*"} from ${this.table} ${where}${this.sort.length ? ` order by ${this.sort.join(", ")}` : ""}${this.max === null ? "" : ` limit ${this.max}`}`, params: this.params };
  }

  private adding(rule: string, stamp: Record<string, string>): Statement[] {
    const { conflict } = this;
    return this.rows.map((given) => {
      const row: Row = noId.has(this.table) ? given : { id: crypto.randomUUID(), ...given };
      const cols = Object.keys(row).filter((c) => row[c] !== undefined && !(c in stamp)).map(column);
      const list = [...cols, ...Object.keys(stamp)];
      const tail = conflict ? ` on conflict (${conflict.on.join(", ")}) do update set ${(conflict.ignore ? conflict.on : cols.filter((c) => !conflict.on.includes(c))).map((c) => `${c} = excluded.${c}`).join(", ")}${!conflict.ignore && touched.has(this.table) ? ", updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')" : ""}` : "";
      return {
        // the rule looks at the new row before it is saved
        sql: `insert into ${this.table} (${list.join(", ")}) select * from (select ${[...cols.map((c) => `? as ${c}`), ...Object.entries(stamp).map(([c, sql]) => `${sql} as ${c}`)].join(", ")}) where (${rule})${tail} returning *`,
        params: cols.map((c) => encode(this.table, c, row[c])),
      };
    });
  }

  private async run(): Promise<Result> {
    try {
      if (this.broken) throw this.broken;
      const rules = rulesFor(this.actor)(this.table), rule = rules?.[this.kind];
      if (!rules || !rule) throw noAccess();
      let found: Row[], count: number | null = null;
      if (this.kind === "insert") {
        found = (await this.driver.batch(this.adding(rule, rules.stamp ?? {}))).flat();
        if (found.length < this.rows.length) throw noAccess();
      } else {
        if (this.kind === "update" && rules.columns && Object.keys(this.rows[0]).some((c) => !rules.columns!.includes(c))) throw noAccess();
        if (this.counted) {
          const [n, rows = []] = await this.driver.batch([this.statement(rule, true), ...(this.headOnly ? [] : [this.statement(rule)])]);
          count = Number(n[0].n);
          found = rows;
        } else found = await this.driver.all(this.statement(rule));
      }
      if (!this.wantsRows || this.headOnly) return { data: null, error: null, count };
      const rows = found.map((r) => {
        const whole = decode(this.table, r);
        return this.cols && this.kind !== "select" ? Object.fromEntries(this.cols.map((c) => [c, whole[c]])) : whole;
      });
      if (!this.one) return { data: rows, error: null, count };
      if (rows.length > 1 || (this.one === "single" && !rows.length)) throw new Refused("PGRST116", `Expected one row, found ${rows.length}`);
      return { data: rows[0] ?? null, error: null, count };
    } catch (e) {
      return { data: null, error: asError(e), count: null };
    }
  }
}

export function openDb(driver: Driver, blobs: Blobs, actor: Actor) {
  const may = async (bucket: Bucket, path: string, write: boolean) => {
    const rule = buckets.includes(bucket) ? fileRule(actor, bucket, path, write) : null;
    if (!rule) return false;
    if (rule === "1") return true;
    // a file that is already listed on a project cannot be replaced by someone else's upload
    const free = write && bucket === "project-files" ? " and not exists (select 1 from project_files where path = ?)" : "";
    return Boolean(Number((await driver.all({ sql: `select (${rule})${free} as ok`, params: free ? [path] : [] }))[0].ok));
  };
  return {
    from: (table: string) => new Query(driver, actor, table),
    rpc: async (name: string, args: Record<string, unknown>): Promise<Result> => {
      try {
        const run = Object.hasOwn(operations, name) ? operations[name as keyof typeof operations] : null;
        if (!run) throw noAccess();
        return { data: await run(driver, actor, args as never), error: null, count: null };
      } catch (e) {
        return { data: null, error: asError(e), count: null };
      }
    },
    /** Files. Large ones arrive in numbered pieces and are read back in the same order. */
    files: (bucket: Bucket) => ({
      save: async (path: string, bytes: Uint8Array, piece = 0): Promise<{ error: DbError | null }> => {
        try {
          if (!(await may(bucket, path, true))) throw noAccess();
          await blobs.put(`${bucket}/${path}#${piece}`, bytes);
          return { error: null };
        } catch (e) { return { error: asError(e) }; }
      },
      read: async (path: string): Promise<ReadableStream<Uint8Array<ArrayBuffer>> | null> => {
        if (!(await may(bucket, path, false))) return null;
        let next = await blobs.get(`${bucket}/${path}#0`), piece = 0;
        if (!next) return null;
        return new ReadableStream({
          async pull(out) {
            if (!next) return out.close();
            out.enqueue(next);
            next = await blobs.get(`${bucket}/${path}#${++piece}`);
          },
        });
      },
      remove: async (paths: string[]): Promise<{ error: DbError | null }> => {
        try {
          for (const p of paths) {
            if (!(await may(bucket, p, true))) throw noAccess();
            await blobs.remove(`${bucket}/${p}#`);
          }
          return { error: null };
        } catch (e) { return { error: asError(e) }; }
      },
    }),
  };
}
export type Db = ReturnType<typeof openDb>;
