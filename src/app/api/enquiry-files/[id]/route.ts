import { sendFile } from "@/lib/send-file";

/** Sends a private file. The database rules decide who gets it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  return sendFile("enquiry_files", "enquiry-attachments", (await params).id);
}
