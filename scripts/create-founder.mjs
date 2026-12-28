/**
 * Creates a founder login, or makes an existing login a founder.
 *   npm run founder:create -- "Full Name" name@example.com            uses the Supabase project in .env.local
 *   npm run founder:create -- "Full Name" name@example.com --local    uses the local database (keep "npm run local" running)
 * It prints a private link. Whoever opens it chooses their own password, so none is ever typed here.
 */
import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const quit = (message) => { console.error(message); process.exit(1); };
const local = process.argv.includes("--local");
const [name, email] = process.argv.slice(2).filter((a) => a !== "--local").map((a) => a.trim());
if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email ?? "")) quit('Use it like this: npm run founder:create -- "Full Name" name@example.com');

let url, key, site;
if (local) {
  const file = join(root, ".local", "connection.json");
  if (!existsSync(file)) quit("Start the local version first with: npm run local");
  ({ url, serviceKey: key, site } = JSON.parse(readFileSync(file, "utf8")));
} else {
  const file = join(root, ".env.local");
  if (existsSync(file)) process.loadEnvFile(file);
  url = process.env.NEXT_PUBLIC_SUPABASE_URL; key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  site = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  if (!url || !key || url.includes("YOUR-PROJECT")) quit("Fill in NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first. docs/SETUP.md shows where to find them.");
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const fail = (error) => quit(`It did not work: ${error.message}${/fetch failed/i.test(error.message) ? local ? ". Is \"npm run local\" running?" : ". Check the Supabase URL and your internet connection." : ""}`);

const found = await db.from("profiles").select("id").eq("email", email.toLowerCase()).maybeSingle();
if (found.error) fail(found.error.code === "PGRST205" ? { message: "the database tables are missing. Run the files in supabase/migrations first" } : found.error);
const type = found.data ? "recovery" : "invite";
const { data, error } = await db.auth.admin.generateLink({ type, email: email.toLowerCase(), options: { data: { full_name: name } } });
if (error) fail(error);
const saved = await db.from("profiles").update({ role: "founder", full_name: name }).eq("id", data.user.id).select("id");
if (saved.error || !saved.data.length) fail(saved.error ?? { message: "the profile was not created. Check that both migration files ran" });
console.log(`\n${name} is a founder.\n\nOpen this link to choose a password. It works once, so keep it private:\n\n${site}/auth/confirm?token_hash=${data.properties.hashed_token}&type=${type}\n\nAfter that, sign in at ${site}/admin\n`);
