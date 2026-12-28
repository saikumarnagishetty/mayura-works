import { currentViewer, userClient } from "@/lib/db";
import { hasDatabase } from "@/lib/env";

const PIECE = 5 * 1024 * 1024, PIECES = 10;
const no = (status: number, text: string) => new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

/** Saves one piece of a project file. The database rules decide whose project it may go into. */
export async function PUT(request: Request) {
  const from = request.headers.get("sec-fetch-site");
  if (from && from !== "same-origin") return no(403, "Not allowed.");
  if (!hasDatabase || !(await currentViewer())) return no(401, "Sign in first.");
  const at = new URL(request.url).searchParams, piece = Number(at.get("piece"));
  if (!Number.isInteger(piece) || piece < 0 || piece >= PIECES) return no(400, "The file is too large.");
  if (Number(request.headers.get("content-length") ?? 0) > PIECE) return no(413, "The file is too large.");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > PIECE) return no(413, "The file is too large.");
  const { error } = await (await userClient()).files("project-files").save(at.get("path") ?? "", bytes, piece);
  if (error && error.code !== "42501") console.error("[upload]", error.message);
  return error ? no(error.code === "42501" ? 403 : 500, "The file was not saved.") : new Response(null, { status: 204 });
}
