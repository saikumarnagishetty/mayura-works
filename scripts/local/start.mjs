/**
 * Runs the whole project on this computer with no accounts and no internet:
 *   npm run local               the website, dashboards and a local database
 *   npm run local -- --sample   the same, with made-up records to look around in
 *   npm run local -- --fast     builds first, then runs the fast version visitors would get
 * The database, files and emails are kept in the .local folder.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createBackend, localSecret } from "./backend.mjs";
import { addSampleData } from "./sample-data.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const has = (flag) => process.argv.includes(flag);
const folder = join(root, ".local"), outbox = join(folder, "outbox");
const port = Number(process.env.PORT || 3000);
const next = join(root, "node_modules", "next", "dist", "bin", "next");
if (!existsSync(next)) { console.error("The packages are not installed yet. Run: npm install"); process.exit(1); }

let backend;
try {
  await mkdir(outbox, { recursive: true });
  backend = await createBackend({ dataDir: join(folder, "db"), filesDir: join(folder, "files"), port: Number(process.env.LOCAL_BACKEND_PORT || 54321), secret: await localSecret(folder), quiet: false });
} catch (e) {
  if (e.code !== "EADDRINUSE") throw e;
  console.error("The local database is already running in another window. Close that one first."); process.exit(1);
}
await writeFile(join(folder, "connection.json"), JSON.stringify({ url: backend.url, anonKey: backend.anonKey, serviceKey: backend.serviceKey, site: `http://localhost:${port}` }, null, 2));

const people = async () => (await backend.db.query("select count(*)::int as n from public.profiles")).rows[0].n;
if (has("--sample")) {
  if (await people()) console.log("The local database already has records, so no sample data was added.");
  else { await addSampleData(backend); console.log("Sample records added. Their logins are at the top of scripts/local/sample-data.mjs"); }
} else if (!(await people())) console.log('No login exists yet. In a second window run: npm run founder:create -- "Your Name" you@example.com --local');

const env = {
  ...process.env, NEXT_PUBLIC_SUPABASE_URL: backend.url, NEXT_PUBLIC_SUPABASE_ANON_KEY: backend.anonKey, SUPABASE_SERVICE_ROLE_KEY: backend.serviceKey,
  NEXT_PUBLIC_SITE_URL: `http://localhost:${port}`, MAIL_OUTBOX: outbox, SMTP_USER: "", SMTP_PASS: "", ENQUIRY_NOTIFY_TO: process.env.ENQUIRY_NOTIFY_TO || "", RATE_LIMIT_SALT: randomBytes(16).toString("hex"), NEXT_TELEMETRY_DISABLED: "1",
};
const run = (...args) => spawn(process.execPath, [next, ...args], { cwd: root, env, stdio: "inherit" });
if (has("--fast")) {
  const code = await new Promise((done) => run("build").on("exit", done));
  if (code) { await backend.close(); process.exit(code); }
}
console.log(`\nWebsite            http://localhost:${port}\nFounder dashboard  http://localhost:${port}/admin\nClient portal      http://localhost:${port}/client\nEmails are saved in ${outbox}\n`);
const web = run(has("--fast") ? "start" : "dev", "--port", String(port), "--hostname", "localhost");
let closing = false;
const stop = async (code = 0) => { if (closing) return; closing = true; web.kill(); await backend.close().catch(() => {}); process.exit(code); };
web.on("exit", (code) => stop(code ?? 0));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => stop());
