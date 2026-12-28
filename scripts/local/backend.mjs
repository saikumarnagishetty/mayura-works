/**
 * A small stand-in for Supabase, for development and tests on a machine without Docker.
 *
 * It runs real PostgreSQL (PGlite, compiled to WebAssembly), applies the same files from
 * supabase/migrations, and answers the parts of the Supabase HTTP API this project uses.
 * Every request runs as the caller's database role, so Row Level Security is genuinely
 * enforced here. It is NOT meant to be put on the internet: use Supabase for that.
 */
import { PGlite } from "@electric-sql/pglite";
import { jwtVerify, SignJWT } from "jose";
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

const PLATFORM = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage;
create table auth.users (
  id uuid primary key default gen_random_uuid(), email text unique, encrypted_password text,
  raw_user_meta_data jsonb not null default '{}', email_confirmed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), last_sign_in_at timestamptz
);
create table auth.refresh_tokens (token text primary key, user_id uuid not null references auth.users on delete cascade, created_at timestamptz not null default now());
create table auth.one_time_tokens (hash text primary key, user_id uuid not null references auth.users on delete cascade, type text not null, created_at timestamptz not null default now());
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
create table storage.buckets (id text primary key, name text not null, public boolean not null default false, file_size_limit bigint, created_at timestamptz not null default now());
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text not null references storage.buckets, name text not null,
  owner uuid, metadata jsonb not null default '{}', created_at timestamptz not null default now(), unique (bucket_id, name)
);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema auth, storage to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
grant all on storage.objects, storage.buckets to service_role;
grant select, insert, update, delete on storage.objects to anon, authenticated;
create table public._local_migrations (name text primary key);
alter table public._local_migrations enable row level security;
`;

class HttpError extends Error {
  constructor(status, body) { super(body.message ?? body.msg ?? "error"); this.status = status; this.body = body; }
}
const authError = (status, code, msg) => new HttpError(status, { code: status, error_code: code, msg });
const q = (name) => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) throw new HttpError(400, { code: "PGRST100", message: `Bad name: ${name}` });
  return `"${name}"`;
};
const sha = (s) => createHash("sha256").update(s).digest("hex");
const hashPassword = (p) => { const salt = randomBytes(16); return `${salt.toString("hex")}:${scryptSync(p, salt, 32).toString("hex")}`; };
const checkPassword = (p, stored) => {
  if (!stored) return false;
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(scryptSync(p, Buffer.from(salt, "hex"), 32), Buffer.from(hash, "hex"));
};

export async function createBackend({ dataDir, filesDir, port = 54321, secret, quiet = true } = {}) {
  const jwtSecret = new TextEncoder().encode(secret ?? randomBytes(32).toString("hex"));
  const sign = (claims, ttl) => new SignJWT(claims).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setIssuedAt().setExpirationTime(ttl).sign(jwtSecret);
  const anonKey = await sign({ role: "anon", iss: "local" }, "10y");
  const serviceKey = await sign({ role: "service_role", iss: "local" }, "10y");

  if (dataDir) await mkdir(dataDir, { recursive: true });
  const db = await PGlite.create(dataDir ? { dataDir } : {});
  const memoryFiles = new Map();

  const ready = (await db.query("select to_regclass('public._local_migrations') as t")).rows[0].t;
  if (!ready) await db.exec(PLATFORM);
  const applied = new Set((await db.query("select name from public._local_migrations")).rows.map((r) => r.name));
  const dir = join(root, "supabase", "migrations");
  for (const name of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    if (applied.has(name)) continue;
    const sql = await readFile(join(dir, name), "utf8");
    await db.exec(`begin;\n${sql}\ncommit;`).catch(async (e) => { await db.exec("rollback"); throw new Error(`${name}: ${e.message}`); });
    await db.query("insert into public._local_migrations values ($1)", [name]);
    if (!quiet) console.log(`  applied ${name}`);
  }

  // column and argument types, so text from a URL can be cast the way PostgREST does it
  const types = new Map();
  for (const r of (await db.query(`select c.relname t, a.attname c, format_type(a.atttypid, null) ty from pg_attribute a join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and a.attnum > 0 and not a.attisdropped and c.relkind in ('r','v')`)).rows) {
    if (!types.has(r.t)) types.set(r.t, new Map());
    types.get(r.t).set(r.c, r.ty);
  }
  const functions = new Map((await db.query(`select p.proname n, p.proargnames a, array(select format_type(x, null) from unnest(p.proargtypes) x) t, format_type(p.prorettype, null) r
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public'`)).rows.map((r) => [r.n, r]));

  /** Runs work in one transaction as the caller, so policies see exactly what Supabase would show them. */
  const as = (claims, work) => db.transaction(async (tx) => {
    const role = ["anon", "authenticated", "service_role"].includes(claims.role) ? claims.role : "anon";
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await tx.exec(`set local role ${role}`);
    return work(tx);
  });

  // ---------------------------------------------------------------- REST
  const column = (table, name) => {
    const ty = types.get(table)?.get(name);
    if (!ty) throw new HttpError(400, { code: "42703", message: `column ${table}.${name} does not exist` });
    return ty;
  };
  const splitTop = (s) => {
    const out = []; let depth = 0, quoted = false, at = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '"' && s[i - 1] !== "\\") quoted = !quoted;
      else if (!quoted && s[i] === "(") depth++;
      else if (!quoted && s[i] === ")") depth--;
      else if (!quoted && !depth && s[i] === ",") { out.push(s.slice(at, i)); at = i + 1; }
    }
    return [...out, s.slice(at)].filter(Boolean);
  };
  const unquote = (s) => (s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1).replace(/\\(.)/g, "$1") : s);
  function condition(table, name, expr, params) {
    let not = "";
    if (expr.startsWith("not.")) { not = "not "; expr = expr.slice(4); }
    const dot = expr.indexOf("."), op = expr.slice(0, dot), raw = expr.slice(dot + 1);
    const ty = column(table, name), col = `${q(table)}.${q(name)}`;
    const p = (v, cast = ty) => { params.push(v); return `($${params.length}::text)::${cast}`; };
    const ops = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };
    if (ops[op]) return `${not}(${col} ${ops[op]} ${p(unquote(raw))})`;
    if (op === "like" || op === "ilike") return `${not}(${col}::text ${op} ${p(unquote(raw).replaceAll("*", "%"), "text")})`;
    if (op === "is") {
      if (!["null", "true", "false"].includes(raw)) throw new HttpError(400, { code: "PGRST100", message: "bad is value" });
      return `${not}(${col} is ${raw})`;
    }
    if (op === "in") {
      const list = splitTop(raw.slice(1, -1)).map((v) => p(unquote(v)));
      return list.length ? `${not}(${col} in (${list.join(",")}))` : "false";
    }
    throw new HttpError(400, { code: "PGRST100", message: `Unsupported operator ${op}` });
  }
  function where(table, url, params) {
    const reserved = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
    const parts = [];
    for (const [k, v] of url.searchParams) {
      if (reserved.has(k)) continue;
      if (k === "or" || k === "and") {
        const inner = splitTop(v.slice(1, -1)).map((x) => { const d = x.indexOf("."); return condition(table, x.slice(0, d), x.slice(d + 1), params); });
        parts.push(`(${inner.join(` ${k} `)})`);
      } else parts.push(condition(table, k, v, params));
    }
    return parts.length ? ` where ${parts.join(" and ")}` : "";
  }
  const columns = (table, url, prefix = q(table)) => {
    const s = url.searchParams.get("select");
    if (!s || s === "*") return `${prefix}.*`;
    return splitTop(s).map((c) => { const name = c.trim(); column(table, name); return `${prefix}.${q(name)}`; }).join(", ");
  };

  async function rest(req, url, claims, body) {
    const path = url.pathname.slice("/rest/v1/".length);
    const prefer = String(req.headers.prefer ?? "");
    const single = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
    if (path.startsWith("rpc/")) {
      const fn = functions.get(path.slice(4));
      if (!fn) throw new HttpError(404, { code: "PGRST202", message: "Could not find the function" });
      const args = JSON.parse(body.toString() || "{}"), params = [];
      const list = Object.entries(args).map(([k, v]) => {
        const i = (fn.a ?? []).indexOf(k);
        if (i < 0) throw new HttpError(404, { code: "PGRST202", message: `Unknown argument ${k}` });
        params.push(v === null || v === undefined ? null : typeof v === "object" ? JSON.stringify(v) : String(v));
        return `${q(k)} => ($${params.length}::text)::${fn.t[i]}`;
      });
      const { rows } = await as(claims, (tx) => tx.query(`select to_jsonb(public.${q(fn.n)}(${list.join(", ")}))::text as v`, params));
      return fn.r === "void" ? { status: 204 } : { status: 200, text: rows[0].v ?? "null" };
    }

    const table = path.split("/")[0];
    if (!types.has(table) || table === "_local_migrations") throw new HttpError(404, { code: "PGRST205", message: `Could not find the table 'public.${table}'` });
    const params = [];
    let rows, total;

    await as(claims, async (tx) => {
      const run = async (sql) => JSON.parse((await tx.query(`select coalesce(json_agg(row_to_json(z)), '[]')::text as v from (${sql}) z`, params)).rows[0].v);
      if (req.method === "GET" || req.method === "HEAD") {
        const cond = where(table, url, params);
        const order = (url.searchParams.get("order") ?? "").split(",").filter(Boolean).map((o) => {
          const [c, ...m] = o.split("."); column(table, c);
          return `${q(c)} ${m.includes("desc") ? "desc" : "asc"}${m.includes("nullslast") ? " nulls last" : m.includes("nullsfirst") ? " nulls first" : ""}`;
        });
        const n = (k) => (url.searchParams.has(k) ? ` ${k} ${Math.max(0, Number(url.searchParams.get(k)) | 0)}` : "");
        if (prefer.includes("count=")) total = Number((await tx.query(`select count(*)::int as c from public.${q(table)}${cond}`, params)).rows[0].c);
        rows = req.method === "HEAD" ? [] : await run(`select ${columns(table, url)} from public.${q(table)}${cond}${order.length ? ` order by ${order.join(", ")}` : ""}${n("limit")}${n("offset")}`);
        return;
      }
      const back = prefer.includes("return=representation");
      const write = async (sql) => {
        if (!back) { await tx.query(sql, params); rows = []; return; }
        rows = JSON.parse((await tx.query(`with w as (${sql} returning ${q(table)}.*) select coalesce(json_agg(row_to_json(z)), '[]')::text as v from (select ${columns(table, url, "w")} from w) z`, params)).rows[0].v);
      };
      if (req.method === "POST") {
        const data = JSON.parse(body.toString()), list = Array.isArray(data) ? data : [data];
        const keys = [...new Set(list.flatMap((r) => Object.keys(r)))];
        keys.forEach((k) => column(table, k));
        params.push(JSON.stringify(list));
        const cols = keys.map(q).join(", ");
        let sql = `insert into public.${q(table)} (${cols}) select ${cols} from jsonb_populate_recordset(null::public.${q(table)}, ($1::text)::jsonb)`;
        if (prefer.includes("resolution=")) {
          // without on_conflict, PostgREST uses the primary key
          const on = url.searchParams.get("on_conflict")?.split(",") ?? (await tx.query("select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = ('public.' || quote_ident($1))::regclass and i.indisprimary", [table])).rows.map((r) => r.attname);
          const set = keys.filter((k) => !on.includes(k)).map((k) => `${q(k)} = excluded.${q(k)}`);
          sql += ` on conflict (${on.map(q).join(", ")}) do ${prefer.includes("merge") && set.length ? `update set ${set.join(", ")}` : "nothing"}`;
        }
        return write(sql);
      }
      if (req.method === "PATCH") {
        const data = JSON.parse(body.toString()), keys = Object.keys(data);
        keys.forEach((k) => column(table, k));
        params.push(JSON.stringify(data));
        return write(`update public.${q(table)} set ${keys.map((k) => `${q(k)} = r.${q(k)}`).join(", ")} from (select * from jsonb_populate_record(null::public.${q(table)}, ($1::text)::jsonb)) r${where(table, url, params)}`);
      }
      if (req.method === "DELETE") return write(`delete from public.${q(table)}${where(table, url, params)}`);
      throw new HttpError(405, { code: "PGRST105", message: "Method not allowed" });
    });

    const headers = total === undefined ? {} : { "content-range": `${rows.length ? `0-${rows.length - 1}` : "*"}/${total}` };
    if (single) {
      if (rows.length !== 1) throw new HttpError(406, { code: "PGRST116", message: "Cannot coerce the result to a single JSON object", details: `The result contains ${rows.length} rows`, hint: null });
      return { status: 200, json: rows[0], headers };
    }
    const wrote = req.method !== "GET" && req.method !== "HEAD";
    if (wrote && !prefer.includes("return=representation")) return { status: req.method === "POST" ? 201 : 204 };
    return { status: req.method === "POST" ? 201 : 200, json: rows, headers };
  }

  // ---------------------------------------------------------------- Auth
  const publicUser = (u) => ({
    id: u.id, aud: "authenticated", role: "authenticated", email: u.email, phone: "",
    email_confirmed_at: u.email_confirmed_at, last_sign_in_at: u.last_sign_in_at, created_at: u.created_at, updated_at: u.updated_at,
    app_metadata: { provider: "email", providers: ["email"] }, user_metadata: u.raw_user_meta_data ?? {}, identities: [],
  });
  const findUser = async (by, v) => (await db.query(`select * from auth.users where ${by === "id" ? "id = $1" : "lower(email) = lower($1)"}`, [v])).rows[0];
  async function session(user) {
    const token = randomBytes(24).toString("base64url");
    await db.query("insert into auth.refresh_tokens (token, user_id) values ($1, $2)", [token, user.id]);
    await db.query("update auth.users set last_sign_in_at = now() where id = $1", [user.id]);
    const access = await sign({ sub: user.id, email: user.email, role: "authenticated", aud: "authenticated", aal: "aal1", session_id: randomUUID(), iss: "local" }, "1h");
    return { access_token: access, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: token, user: publicUser(user) };
  }
  const createUser = async (b) => {
    if (await findUser("email", b.email)) throw authError(422, "email_exists", "A user with this email address has already been registered");
    const { rows } = await db.query("insert into auth.users (email, encrypted_password, raw_user_meta_data, email_confirmed_at) values (lower($1), $2, ($3::text)::jsonb, $4) returning *",
      [b.email, b.password ? hashPassword(b.password) : null, JSON.stringify(b.user_metadata ?? b.data ?? {}), b.email_confirm ? new Date() : null]);
    return rows[0];
  };

  async function auth(req, url, claims, body) {
    const path = url.pathname.slice("/auth/v1/".length);
    const b = body.length ? JSON.parse(body.toString()) : {};
    if (path === "token") {
      if (url.searchParams.get("grant_type") === "password") {
        const u = await findUser("email", b.email ?? "");
        if (!u || !checkPassword(b.password ?? "", u.encrypted_password)) throw authError(400, "invalid_credentials", "Invalid login credentials");
        return { status: 200, json: await session(u) };
      }
      const { rows } = await db.query("delete from auth.refresh_tokens where token = $1 returning user_id", [b.refresh_token ?? ""]);
      if (!rows[0]) throw authError(400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found");
      return { status: 200, json: await session(await findUser("id", rows[0].user_id)) };
    }
    if (path === "verify") {
      const type = b.type === "email" ? "invite" : b.type;
      const { rows } = await db.query("delete from auth.one_time_tokens where hash = $1 and type = $2 and created_at > now() - interval '24 hours' returning user_id", [b.token_hash ?? "", type]);
      if (!rows[0]) throw authError(403, "otp_expired", "Email link is invalid or has expired");
      await db.query("update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id = $1", [rows[0].user_id]);
      return { status: 200, json: await session(await findUser("id", rows[0].user_id)) };
    }
    if (path === "user") {
      const u = claims.sub ? await findUser("id", claims.sub) : null;
      if (!u) throw authError(403, "user_not_found", "User from sub claim in JWT does not exist");
      if (req.method === "PUT") {
        if (b.password !== undefined) {
          if (String(b.password).length < 6) throw authError(422, "weak_password", "Password should be at least 6 characters.");
          await db.query("update auth.users set encrypted_password = $2, updated_at = now() where id = $1", [u.id, hashPassword(b.password)]);
        }
        return { status: 200, json: publicUser(await findUser("id", u.id)) };
      }
      return { status: 200, json: publicUser(u) };
    }
    if (path === "logout") {
      if (claims.sub) await db.query("delete from auth.refresh_tokens where user_id = $1", [claims.sub]);
      return { status: 204 };
    }
    if (path === ".well-known/jwks.json") return { status: 200, json: { keys: [] } };
    if (path.startsWith("admin/")) {
      if (claims.role !== "service_role") throw authError(403, "not_admin", "User not allowed");
      const [, what, id] = path.split("/");
      if (what === "users" && req.method === "POST") return { status: 200, json: publicUser(await createUser(b)) };
      if (what === "users" && req.method === "GET" && !id) return { status: 200, json: { users: (await db.query("select * from auth.users order by created_at")).rows.map(publicUser), aud: "authenticated" } };
      if (what === "users" && id) {
        const u = await findUser("id", id);
        if (!u) throw authError(404, "user_not_found", "User not found");
        if (req.method === "DELETE") await db.query("delete from auth.users where id = $1", [id]);
        if (req.method === "PUT" && b.password) await db.query("update auth.users set encrypted_password = $2 where id = $1", [id, hashPassword(b.password)]);
        return { status: 200, json: publicUser(u) };
      }
      if (what === "generate_link") {
        let u = await findUser("email", b.email);
        if (b.type === "invite") u = await createUser(b);
        else if (!u) throw authError(404, "user_not_found", "User with this email not found");
        const token = sha(randomBytes(32));
        await db.query("delete from auth.one_time_tokens where user_id = $1", [u.id]);
        await db.query("insert into auth.one_time_tokens (hash, user_id, type) values ($1, $2, $3)", [token, u.id, b.type]);
        return { status: 200, json: { ...publicUser(u), action_link: "", email_otp: "000000", hashed_token: token, redirect_to: b.redirect_to ?? "", verification_type: b.type } };
      }
    }
    throw authError(404, "not_found", "Not found");
  }

  // ---------------------------------------------------------------- Storage
  const diskPath = (bucket, name) => {
    const p = resolve(filesDir, bucket, ...name.split("/"));
    if (!p.startsWith(resolve(filesDir))) throw new HttpError(400, { statusCode: "400", error: "InvalidKey", message: "Invalid key" });
    return p;
  };
  const save = async (bucket, name, bytes) => {
    if (!filesDir) return void memoryFiles.set(`${bucket}/${name}`, bytes);
    await mkdir(dirname(diskPath(bucket, name)), { recursive: true });
    await writeFile(diskPath(bucket, name), bytes);
  };
  const load = (bucket, name) => (filesDir ? readFile(diskPath(bucket, name)) : memoryFiles.get(`${bucket}/${name}`));
  const storageError = (status, error, message) => new HttpError(status, { statusCode: String(status), error, message });
  const findObject = async (claims, bucket, name) => (await as(claims, (tx) => tx.query("select * from storage.objects where bucket_id = $1 and name = $2", [bucket, name]))).rows[0];

  async function storage(req, url, claims, body) {
    const parts = url.pathname.slice("/storage/v1/object/".length).split("/").map(decodeURIComponent);
    const send = async (o) => {
      const dl = url.searchParams.get("download");
      return {
        status: 200, bytes: await load(o.bucket_id, o.name),
        headers: { "content-type": o.metadata.mimetype || "application/octet-stream", ...(dl === null ? {} : { "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(dl || o.name.split("/").pop())}` }) },
      };
    };
    if (parts[0] === "public") {
      const { rows } = await db.query("select o.* from storage.objects o join storage.buckets b on b.id = o.bucket_id where b.public and o.bucket_id = $1 and o.name = $2", [parts[1], parts.slice(2).join("/")]);
      if (!rows[0]) throw storageError(404, "not_found", "Object not found");
      return send(rows[0]);
    }
    if (parts[0] === "sign") {
      const bucket = parts[1], name = parts.slice(2).join("/");
      if (req.method === "GET") {
        const t = await jwtVerify(url.searchParams.get("token") ?? "", jwtSecret).catch(() => null);
        if (t?.payload.url !== `${bucket}/${name}`) throw storageError(400, "InvalidJWT", "This link has expired");
        return send((await db.query("select * from storage.objects where bucket_id = $1 and name = $2", [bucket, name])).rows[0]);
      }
      const { expiresIn } = JSON.parse(body.toString());
      if (!(await findObject(claims, bucket, name))) throw storageError(400, "not_found", "Object not found");
      const token = await sign({ url: `${bucket}/${name}` }, `${Number(expiresIn)}s`);
      return { status: 200, json: { signedURL: `/object/sign/${bucket}/${name.split("/").map(encodeURIComponent).join("/")}?token=${token}` } };
    }
    if (parts[0] === "authenticated") parts.shift();
    const bucket = parts[0], name = parts.slice(1).join("/");
    if (req.method === "DELETE") {
      const names = name ? [name] : JSON.parse(body.toString()).prefixes;
      const gone = [];
      for (const n of names) {
        const { rows } = await as(claims, (tx) => tx.query("delete from storage.objects where bucket_id = $1 and name = $2 returning *", [bucket, n]));
        if (!rows[0]) continue;
        gone.push(rows[0]);
        if (filesDir) await rm(diskPath(bucket, n), { force: true }); else memoryFiles.delete(`${bucket}/${n}`);
      }
      return { status: 200, json: gone };
    }
    if (req.method === "GET") {
      const o = await findObject(claims, bucket, name);
      if (!o) throw storageError(400, "not_found", "Object not found");
      return send(o);
    }
    let bytes = body, mime = String(req.headers["content-type"] ?? "application/octet-stream");
    if (mime.startsWith("multipart/form-data")) {
      const form = await new Response(body, { headers: { "content-type": mime } }).formData();
      const file = [...form.values()].find((v) => typeof v !== "string");
      bytes = Buffer.from(await file.arrayBuffer());
      mime = file.type || "application/octet-stream";
    }
    const { rows } = await db.query("select file_size_limit from storage.buckets where id = $1", [bucket]);
    if (!rows[0]) throw storageError(404, "Bucket not found", "Bucket not found");
    if (rows[0].file_size_limit && bytes.length > Number(rows[0].file_size_limit)) throw storageError(413, "Payload too large", "The object exceeded the maximum allowed size");
    const upsert = req.headers["x-upsert"] === "true" || req.method === "PUT";
    const id = randomUUID();
    await as(claims, (tx) => tx.query(`insert into storage.objects (id, bucket_id, name, owner, metadata) values ($1, $2, $3, $4, ($5::text)::jsonb)${upsert ? " on conflict (bucket_id, name) do update set metadata = excluded.metadata" : ""}`,
      [id, bucket, name, claims.sub ?? null, JSON.stringify({ size: bytes.length, mimetype: mime })])).catch((e) => {
      throw storageError(e.code === "23505" ? 409 : 403, e.code === "23505" ? "Duplicate" : "Unauthorized", e.message);
    });
    await save(bucket, name, bytes);
    return { status: 200, json: { Key: `${bucket}/${name}`, Id: id } };
  }

  // ---------------------------------------------------------------- HTTP
  const server = createServer(async (req, res) => {
    const cors = {
      "access-control-allow-origin": req.headers.origin ?? "*", "access-control-allow-methods": "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS",
      "access-control-allow-headers": String(req.headers["access-control-request-headers"] ?? "*"), "access-control-expose-headers": "content-range, x-supabase-api-version",
    };
    const reply = (status, headers = {}, data) => { res.writeHead(status, { ...cors, ...headers }); res.end(req.method === "HEAD" ? undefined : data); };
    try {
      if (req.method === "OPTIONS") return reply(204);
      const url = new URL(req.url, "http://localhost");
      const chunks = [];
      let size = 0;
      for await (const c of req) { size += c.length; if (size > 60 * 1024 * 1024) throw new HttpError(413, { message: "Too large" }); chunks.push(c); }
      const body = Buffer.concat(chunks);
      const open = /^\/storage\/v1\/object\/(public|sign)\//.test(url.pathname) && req.method === "GET";
      const bearer = String(req.headers.authorization ?? "").replace(/^Bearer /i, "") || String(req.headers.apikey ?? "");
      let claims = { role: "anon" };
      if (!open) {
        const v = await jwtVerify(bearer, jwtSecret).catch(() => null);
        if (!v) throw new HttpError(401, { code: "PGRST301", message: "JWT expired or invalid", msg: "invalid JWT" });
        claims = v.payload;
      }
      const handler = url.pathname.startsWith("/rest/v1/") ? rest : url.pathname.startsWith("/auth/v1/") ? auth : url.pathname.startsWith("/storage/v1/object/") ? storage : null;
      if (!handler) throw new HttpError(404, { message: "Not found" });
      const r = await handler(req, url, claims, body);
      if (r.bytes) return reply(r.status, { "content-length": r.bytes.length, ...r.headers }, r.bytes);
      if (r.status === 204) return reply(204);
      return reply(r.status, { "content-type": "application/json", ...r.headers }, r.text ?? JSON.stringify(r.json));
    } catch (e) {
      if (e instanceof HttpError) return reply(e.status, { "content-type": "application/json" }, JSON.stringify(e.body));
      const status = { 42501: 403, 23505: 409, 23503: 409, P0002: 404 }[e.code] ?? (e.code ? 400 : 500);
      if (status === 500 && !quiet) console.error(e);
      reply(status, { "content-type": "application/json" }, JSON.stringify({ code: e.code ?? "XX000", message: e.message, details: e.detail ?? null, hint: e.hint ?? null }));
    }
  });
  await new Promise((ok, no) => { server.once("error", no); server.listen(port, "127.0.0.1", ok); });

  return {
    url: `http://127.0.0.1:${server.address().port}`, anonKey, serviceKey, db,
    close: async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); await db.close(); },
  };
}

/** Same secret every time on this machine, so sign-ins survive a restart. */
export async function localSecret(folder) {
  const file = join(folder, "jwt-secret.txt");
  if (existsSync(file)) return (await readFile(file, "utf8")).trim();
  await mkdir(folder, { recursive: true });
  const s = randomBytes(32).toString("hex");
  await writeFile(file, s);
  return s;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folder = join(root, ".local");
  const b = await createBackend({ dataDir: join(folder, "db"), filesDir: join(folder, "files"), port: Number(process.env.LOCAL_BACKEND_PORT || 54321), secret: await localSecret(folder), quiet: false });
  console.log(`Local backend ready at ${b.url}\n\nNEXT_PUBLIC_SUPABASE_URL=${b.url}\nNEXT_PUBLIC_SUPABASE_ANON_KEY=${b.anonKey}\nSUPABASE_SERVICE_ROLE_KEY=${b.serviceKey}`);
}
