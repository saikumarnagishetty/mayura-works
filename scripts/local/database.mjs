/**
 * Opens a database file on this computer and brings its tables up to date.
 * It is SQLite, the same engine Cloudflare D1 uses, with the same files from db/migrations.
 */
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { folderBlobs, openSqlite, sqliteDriver } from "../../src/lib/db/stores.ts";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const migrations = () => readdirSync(join(root, "db", "migrations")).filter((f) => f.endsWith(".sql")).sort().map((name) => ({ name, sql: readFileSync(join(root, "db", "migrations", name), "utf8") }));

export const localFile = join(root, ".local", "mayura.db");
export const localFiles = join(root, ".local", "mayura-files");

export function openLocal(file = localFile, files = localFiles) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = openSqlite(file);
  db.exec("create table if not exists d1_migrations (name text primary key)");
  for (const m of migrations()) {
    if (db.prepare("select 1 from d1_migrations where name = ?").get(m.name)) continue;
    db.exec("begin immediate");
    try { db.exec(m.sql); db.prepare("insert into d1_migrations (name) values (?)").run(m.name); db.exec("commit"); } catch (e) { db.exec("rollback"); throw e; }
  }
  return { db, driver: sqliteDriver(db), blobs: folderBlobs(files), close: () => db.close() };
}
