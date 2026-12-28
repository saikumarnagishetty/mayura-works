/**
 * Creates a founder login, or makes an existing login a founder.
 *   npm run founder:create -- "Full Name" name@example.com            the online website
 *   npm run founder:create -- "Full Name" name@example.com --local    the website on this computer
 *   npm run founder:create -- "Full Name" name@example.com --try      the Cloudflare version on this computer
 * It prints a private link. Whoever opens it chooses their own password, so none is ever typed here.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { makeLink } from "../src/lib/db/logins.ts";
import { cloudDriver } from "./cloud-database.mjs";
import { openLocal, root } from "./local/database.mjs";

const quit = (message) => { console.error(message); process.exit(1); };
const where = process.argv.includes("--local") ? "local" : process.argv.includes("--try") ? "try" : "online";
const [name, email] = process.argv.slice(2).filter((a) => !a.startsWith("--")).map((a) => a.trim());
if (!name || !/^[^\s@']+@[^\s@']+\.[^\s@']+$/.test(email ?? "")) quit('Use it like this: npm run founder:create -- "Full Name" name@example.com');

let site = where === "local" ? `http://localhost:${process.env.PORT || 3000}` : "http://localhost:8787";
if (where === "online") {
  const file = join(root, ".env.local");
  site = (existsSync(file) ? parseEnv(readFileSync(file, "utf8")).NEXT_PUBLIC_SITE_URL ?? "" : "").replace(/\/$/, "");
  if (!site.startsWith("https://")) quit("Set NEXT_PUBLIC_SITE_URL in .env.local to your online address first. docs/SETUP.md shows how. For this computer only, add --local");
}
try {
  const driver = where === "local" ? openLocal().driver : cloudDriver(where);
  const link = await makeLink(driver, email, name);
  await driver.all({ sql: "update profiles set role = 'founder', full_name = ? where id = ?", params: [name, link.user] });
  console.log(`\n${name} is a founder.\n\nOpen this link to choose a password. It works once, for a day, so keep it private:\n\n${site}${link.path}\n\nAfter that, sign in at ${site}/admin\n`);
} catch (e) {
  quit(`It did not work: ${e.message}`);
}
