import { visitorClient } from "@/lib/db";
import { hasDatabase } from "@/lib/env";

const types: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Founder photos and portfolio pictures added in the dashboard. Every new picture gets a new address. */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join("/"), type = types[path.split(".").pop() ?? ""];
  const body = hasDatabase && type ? await (await visitorClient()).files("public-media").read(path) : null;
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" } });
}
