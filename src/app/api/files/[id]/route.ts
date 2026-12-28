import { sendFile } from "@/lib/send-file";

/** Sends a private file. The database rules decide who gets it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return sendFile("project_files", "project-files", (await params).id);
}
