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
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { localFile, localFiles, openLocal, root } from "./database.mjs";
import { addSampleData } from "./sample-data.mjs";

const has = (flag) => process.argv.includes(flag);
const folder = join(root, ".local"), outbox = join(folder, "outbox");
const port = Number(process.env.PORT || 3000);
const next = join(root, "node_modules", "next", "dist", "bin", "next");
if (!existsSync(next)) { console.error("The packages are not installed yet. Run: npm install"); process.exit(1); }

await mkdir(outbox, { recursive: true });
const local = openLocal();
const people = () => local.db.prepare("select count(*) as n from profiles").get().n;
if (has("--sample")) {
  if (people()) console.log("The local database already has records, so no sample data was added.");
  else { await addSampleData(local); console.log("Sample records added. Their logins are at the top of scripts/local/sample-data.mjs"); }
} else if (!people()) console.log('No login exists yet. In a second window run: npm run founder:create -- "Your Name" you@example.com --local');

const env = {
  ...process.env, MAYURA_DB: localFile, MAYURA_FILES: localFiles,
  NEXT_PUBLIC_SITE_URL: `http://localhost:${port}`, MAIL_OUTBOX: outbox, SMTP_USER: "", SMTP_PASS: "", ENQUIRY_NOTIFY_TO: process.env.ENQUIRY_NOTIFY_TO || "", RATE_LIMIT_SALT: randomBytes(16).toString("hex"), NEXT_TELEMETRY_DISABLED: "1",
};
const run = (...args) => spawn(process.execPath, [next, ...args], { cwd: root, env, stdio: "inherit" });
if (has("--fast")) {
  const code = await new Promise((done) => run("build").on("exit", done));
  if (code) { local.close(); process.exit(code); }
}
console.log(`\nWebsite            http://localhost:${port}\nFounder dashboard  http://localhost:${port}/admin\nClient portal      http://localhost:${port}/client\nEmails are saved in ${outbox}\n`);
const web = run(has("--fast") ? "start" : "dev", "--port", String(port), "--hostname", "localhost");
let closing = false;
const stop = (code = 0) => { if (closing) return; closing = true; web.kill(); local.close(); process.exit(code); };
web.on("exit", (code) => stop(code ?? 0));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => stop());
