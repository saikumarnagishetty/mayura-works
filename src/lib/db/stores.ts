/* The two places data can live: Cloudflare (D1 and Workers KV), or a folder on this computer. */
import type { DatabaseSync } from "node:sqlite";
import type { Blobs, Driver, Param, Row, Statement } from "./client.ts";

type D1Prepared = { bind(...p: Param[]): D1Prepared; all(): Promise<{ results?: unknown[] }> };
export type D1 = { prepare(sql: string): D1Prepared; batch(list: D1Prepared[]): Promise<{ results?: unknown[] }[]> };
export type KV = {
  put(key: string, value: ArrayBuffer | Uint8Array): Promise<void>;
  get(key: string, type: "arrayBuffer"): Promise<ArrayBuffer | null>;
  list(o: { prefix: string }): Promise<{ keys: { name: string }[] }>;
  delete(key: string): Promise<void>;
};

export function d1Driver(d1: D1): Driver {
  const ready = (s: Statement) => d1.prepare(s.sql).bind(...s.params);
  return {
    all: async (s) => ((await ready(s).all()).results ?? []) as Row[],
    batch: async (list) => (await d1.batch(list.map(ready))).map((r) => (r.results ?? []) as Row[]),
  };
}

export function kvBlobs(kv: KV): Blobs {
  return {
    put: (key, bytes) => kv.put(key, bytes),
    get: async (key) => { const b = await kv.get(key, "arrayBuffer"); return b && new Uint8Array(b); },
    remove: async (prefix) => { for (const k of (await kv.list({ prefix })).keys) await kv.delete(k.name); },
  };
}

export function sqliteDriver(db: DatabaseSync): Driver {
  const all = (s: Statement) => db.prepare(s.sql).all(...s.params) as Row[];
  return {
    all: async (s) => all(s),
    // no await inside, so nothing else can slip in between
    batch: async (list) => {
      db.exec("begin immediate");
      try { const out = list.map(all); db.exec("commit"); return out; } catch (e) { db.exec("rollback"); throw e; }
    },
  };
}

/** Node's own modules are asked for by name at run time, so the Cloudflare build never tries to pack them. */
export function openSqlite(file: string): DatabaseSync {
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
  const db = new DatabaseSync(file, { timeout: 5000 });
  db.exec("pragma foreign_keys = on; pragma journal_mode = wal");
  return db;
}

export function folderBlobs(folder: string): Blobs {
  const fs = process.getBuiltinModule("node:fs/promises"), path = process.getBuiltinModule("node:path");
  const at = (key: string) => path.join(folder, ...key.replace("#", "~").split("/"));
  return {
    put: async (key, bytes) => { await fs.mkdir(path.dirname(at(key)), { recursive: true }); await fs.writeFile(at(key), bytes); },
    get: async (key) => { try { return new Uint8Array(await fs.readFile(at(key))); } catch { return null; } },
    remove: async (prefix) => {
      const dir = path.dirname(at(prefix)), start = path.basename(at(prefix));
      for (const f of await fs.readdir(dir).catch(() => [])) if (f.startsWith(start)) await fs.rm(path.join(dir, f), { force: true });
    },
  };
}
