/**
 * Puts the website on Cloudflare, or runs the Cloudflare version on this computer.
 *   npm run cloudflare:try       on this computer, at http://localhost:8787, with its own separate database
 *                                (add "-- --built" to skip building again)
 *   npm run cloudflare:deploy    online, with the settings in .env.local
 * The first deploy also makes the database and the two stores. Secret settings never go into
 * the built files: they are sent to Cloudflare as secrets.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { applyMigrations, cloudDriver, tryFolder, wrangler } from "./cloud-database.mjs";
import { openLocal, root } from "./local/database.mjs";

const at = (...p) => join(root, ...p);
const quit = (m) => { console.error(`\n${m}`); process.exit(1); };
const trying = process.argv[2] === "try", where = trying ? "try" : "online";
if (!trying && process.argv[2] !== "deploy") quit("Use: npm run cloudflare:try, or npm run cloudflare:deploy");

const settings = existsSync(at(".env.local")) ? parseEnv(readFileSync(at(".env.local"), "utf8")) : {};
if (trying) {
  Object.assign(settings, { NEXT_PUBLIC_SITE_URL: "http://localhost:8787" });
  for (const k of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "ENQUIRY_NOTIFY_TO"]) if (process.env[k]) settings[k] = process.env[k];
} else {
  const missing = ["NEXT_PUBLIC_SITE_URL", "RATE_LIMIT_SALT"].filter((k) => !settings[k]);
  if (missing.length) quit(`Fill these in .env.local first (docs/SETUP.md explains them): ${missing.join(", ")}`);
  if (!settings.NEXT_PUBLIC_SITE_URL.startsWith("https://")) quit("NEXT_PUBLIC_SITE_URL in .env.local must be the online address, starting with https://");
}
const secrets = Object.fromEntries(Object.entries(settings).filter(([k, v]) => !k.startsWith("NEXT_PUBLIC_") && k !== "MAIL_OUTBOX" && v));
const env = { ...process.env, ...settings, ON_CLOUDFLARE: "yes", NEXT_TELEMETRY_DISABLED: "1" };
delete env.MAIL_OUTBOX;
delete env.MAYURA_DB;

const bin = { next: "@opennextjs/cloudflare/dist/cli/index.js", wrangler: "wrangler/bin/wrangler.js" };
const run = (tool, args, more = {}) => {
  const r = spawnSync(process.execPath, [at("node_modules", bin[tool]), ...args], { cwd: root, env: { ...env, ...more }, stdio: "inherit" });
  if (r.status) quit("That step did not finish, so nothing after it was done.");
};

/** Finds the database and the two stores by name, makes the ones that are missing, and writes their ids down. */
function prepareAccount() {
  let config = readFileSync(at("wrangler.jsonc"), "utf8");
  const read = (out) => JSON.parse(out.slice(out.search(/^\[/m)));
  const need = (binding, key, list, create) => {
    if (new RegExp(`"${binding}"[^}]*"${key}"`).test(config)) return;
    let id = list();
    if (!id) { create(); id = list(); }
    if (!id) quit(`${binding} was not created. Check your Cloudflare account and try again.`);
    config = config.replace(`"binding": "${binding}"`, `"binding": "${binding}", "${key}": "${id}"`);
    writeFileSync(at("wrangler.jsonc"), config);
    console.log(`${binding} is ready.`);
  };
  need("DB", "database_id", () => read(wrangler(["d1", "list", "--json"])).find((d) => d.name === "mayura-works")?.uuid, () => wrangler(["d1", "create", "mayura-works", "--location", "apac"]));
  for (const [binding, title] of [["NEXT_INC_CACHE_KV", "mayura-works-pages"], ["FILES", "mayura-works-files"]])
    need(binding, "id", () => read(wrangler(["kv", "namespace", "list"])).find((n) => n.title === title)?.id, () => wrangler(["kv", "namespace", "create", title]));
}

const temp = mkdtempSync(join(tmpdir(), "mayura-build-"));
const file = at(trying ? ".dev.vars" : ".dev.vars.deploy");
process.on("exit", () => { rmSync(temp, { recursive: true, force: true }); rmSync(file, { force: true }); });
try {
  if (!trying) prepareAccount();
  console.log("Bringing the database up to date.");
  applyMigrations(where);
  if (!process.argv.includes("--built")) {
    // pages are prepared during the build, so it gets a copy of the public text and pictures' addresses
    const copy = openLocal(join(temp, "site.db"), join(temp, "files")), cloud = cloudDriver(where);
    for (const table of ["site_content", "founders", "portfolio_items"]) {
      copy.db.exec(`delete from ${table}`);
      for (const row of await cloud.all({ sql: `select * from ${table}${table === "portfolio_items" ? " where published" : ""}`, params: [] }))
        copy.db.prepare(`insert into ${table} (${Object.keys(row).join(", ")}) values (${Object.keys(row).map(() => "?").join(", ")})`).run(...Object.values(row));
    }
    copy.close();
    run("next", ["build"], { MAYURA_DB: join(temp, "site.db") });
  }
} catch (e) {
  quit(/not authenticated|login|CLOUDFLARE_API_TOKEN/i.test(e.message) ? "You are not signed in to Cloudflare. Run: npx wrangler login" : e.message);
}

// the build copies .env.local into the server files; keep only what is public anyway
const open = Object.fromEntries(Object.entries(settings).filter(([k]) => k.startsWith("NEXT_PUBLIC_")));
writeFileSync(at(".open-next", "cloudflare", "next-env.mjs"), ["production", "development", "test"].map((m) => `export const ${m} = ${JSON.stringify(open)};`).join("\n"));

writeFileSync(file, trying ? Object.entries(secrets).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join("\n") : JSON.stringify(secrets));
if (trying) run("wrangler", ["dev", "--port", "8787", "--persist-to", tryFolder]);
else run("next", ["deploy", "--", "--secrets-file", file]);
