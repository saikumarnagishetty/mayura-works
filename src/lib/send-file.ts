import "server-only";
import { userClient } from "./db";
import { hasDatabase } from "./env";

/** Always a download, never shown inside the website, because clients choose what they upload. */
export async function sendFile(table: "project_files" | "enquiry_files", bucket: "project-files" | "enquiry-attachments", id: string) {
  const missing = () => new Response("This file is not available to your login.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  if (!hasDatabase || !/^[0-9a-f-]{36}$/i.test(id)) return missing();
  const db = await userClient();
  const { data: file } = await db.from(table).select("path,name").eq("id", id).maybeSingle();
  const body = file && (await db.files(bucket).read(file.path));
  if (!body) return missing();
  return new Response(body, {
    headers: {
      "Content-Type": "application/octet-stream", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
    },
  });
}
