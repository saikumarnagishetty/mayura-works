/** Talks to the Cloudflare database through wrangler, for setup work only. The website uses its own binding. */
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { root } from "./local/database.mjs";

/** A short folder: Windows cannot write the store's long file names deep inside a project. */
export const tryFolder = join(tmpdir(), "mayura-cf");
const flags = (where) => (where === "online" ? ["--remote"] : ["--local", "--persist-to", tryFolder]);

export function wrangler(args, { show = false } = {}) {
  const r = spawnSync(process.execPath, [join(root, "node_modules", "wrangler", "bin", "wrangler.js"), ...args], {
    cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: show ? "inherit" : ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: show ? process.env.CI ?? "" : "1" },
  });
  if (r.status) throw new Error(show ? "wrangler did not finish" : `${r.stdout}\n${r.stderr}`.trim());
  return r.stdout ?? "";
}

export const applyMigrations = (where) => wrangler(["d1", "migrations", "apply", "DB", ...flags(where)]);

const quote = (v) => (v === null ? "null" : typeof v === "number" ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
function fill({ sql, params }) {
  let i = 0;
  return sql.replace(/\?/g, () => quote(params[i++]));
}
export function cloudDriver(where) {
  const run = (list) => {
    const out = wrangler(["d1", "execute", "DB", ...flags(where), "--json", "--yes", "--command", list.map(fill).join("; ")]);
    return JSON.parse(out.slice(out.indexOf("["))).map((r) => r.results ?? []);
  };
  return { all: async (s) => run([s])[0], batch: async (list) => run(list) };
}
