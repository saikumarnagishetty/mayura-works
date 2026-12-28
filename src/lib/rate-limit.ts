import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { serviceClient } from "./db";

/** A scrambled code that cannot be turned back into the address or email it came from. */
export const scramble = (s: string) => createHash("sha256").update(`${process.env.RATE_LIMIT_SALT ?? "mayura"}:${s}`).digest("hex").slice(0, 40);

export async function visitorCode() {
  const h = await headers();
  // Cloudflare always writes this one itself. Elsewhere a visitor could send a made-up one, so it is ignored.
  if (process.env.ON_CLOUDFLARE === "yes") return scramble(h.get("cf-connecting-ip") ?? "unknown");
  return scramble(h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown");
}

/** Counts this attempt against every limit in turn. False as soon as one is used up. */
export async function withinLimits(limits: (readonly [key: string, limit: number, seconds: number])[]) {
  const db = await serviceClient();
  for (const [p_key, p_limit, p_window_seconds] of limits) {
    const { data, error } = await db.rpc("hit_rate_limit", { p_key, p_limit, p_window_seconds });
    if (error) throw error;
    if (!data) return false;
  }
  return true;
}
