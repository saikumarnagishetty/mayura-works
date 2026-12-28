import { NextResponse } from "next/server";
import { hasSupabase } from "@/lib/env";
import { userClient } from "@/lib/supabase/server";

/** Turns a file id into a link that works for one minute. Row Level Security decides who gets one. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const missing = new NextResponse("This file is not available to your login.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  if (!hasSupabase || !/^[0-9a-f-]{36}$/i.test(id)) return missing;
  const db = await userClient();
  const { data: file } = await db.from("enquiry_files").select("path,name").eq("id", id).maybeSingle();
  if (!file) return missing;
  const { data } = await db.storage.from("enquiry-attachments").createSignedUrl(file.path, 60, { download: file.name });
  return data ? NextResponse.redirect(data.signedUrl) : missing;
}
