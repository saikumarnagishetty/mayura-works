import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { siteUrl } from "@/lib/env";
import { openDb, type Blobs, type Driver } from "./client";
import { SESSION_DAYS, viewerOf } from "./logins";
import { d1Driver, folderBlobs, kvBlobs, openSqlite, sqliteDriver, type D1, type KV } from "./stores";

type Stores = { driver: Driver; blobs: Blobs };
// kept on globalThis so a code reload in development does not open the file again
const kept = globalThis as { mayuraStores?: Stores };

export async function stores(): Promise<Stores> {
  const file = process.env.MAYURA_DB;
  if (file) return (kept.mayuraStores ??= { driver: sqliteDriver(openSqlite(file)), blobs: folderBlobs(process.env.MAYURA_FILES || `${file}-files`) });
  if (process.env.ON_CLOUDFLARE !== "yes") throw new Error("There is no database. Start the website with: npm run local");
  const { getCloudflareContext } = await import("@opennextjs/cloudflare");
  const { env } = await getCloudflareContext({ async: true });
  const { DB, FILES } = env as unknown as { DB: D1; FILES: KV };
  return { driver: d1Driver(DB), blobs: kvBlobs(FILES) };
}

const COOKIE = "mayura_session";
export const sessionToken = async () => (await cookies()).get(COOKIE)?.value ?? "";
export async function keepSession(token: string) {
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: siteUrl.startsWith("https://"), path: "/", maxAge: SESSION_DAYS * 86400 });
}
export const dropSession = async () => { (await cookies()).delete(COOKIE); };

/** The signed-in person, looked up in the database once per request. The cookie alone proves nothing. */
export const currentViewer = cache(async () => {
  const token = await sessionToken();
  return token ? viewerOf((await stores()).driver, token) : null;
});

/** Acts as the signed-in person. The rules in rules.ts decide what comes back. */
export async function userClient() {
  const { driver, blobs } = await stores(), viewer = await currentViewer();
  return openDb(driver, blobs, viewer ? { kind: "user", id: viewer.id } : { kind: "visitor" });
}

/** Acts as anyone on the internet: published content only. */
export async function visitorClient() {
  const { driver, blobs } = await stores();
  return openDb(driver, blobs, { kind: "visitor" });
}

/** Acts as the website itself, with no personal limits. For work a visitor starts, after checking it. */
export async function serviceClient() {
  const { driver, blobs } = await stores();
  return openDb(driver, blobs, { kind: "server" });
}
