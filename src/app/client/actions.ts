"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { done, f, failed, read, type ActionState } from "@/lib/action";
import { requireClient } from "@/lib/auth";
import { tellAgency } from "@/lib/notify";
import { userClient } from "@/lib/supabase/server";

/*
 * Everything a client can change. The project id comes from the browser, so it is never trusted:
 * Row Level Security refuses any project that does not belong to the signed-in client.
 */

async function add(table: string, row: Record<string, unknown>, saved: string): Promise<ActionState> {
  const { error } = await (await userClient()).from(table).insert(row);
  if (error) return failed(error);
  revalidatePath("/client", "layout");
  return done(saved);
}

export async function sendMessage(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireClient();
  const { data, bad } = read(z.object({ project_id: f.id, body: f.text(5000, "Write a message first.") }), form);
  if (bad) return bad;
  const r = await add("messages", data, "Sent.");
  if (r.ok) after(() => tellAgency(data.project_id, "New message about", data.body, me.full_name || me.email));
  return r;
}

export async function requestRevision(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireClient();
  const { data, bad } = read(z.object({ project_id: f.id, title: f.text(200, "Say what should change."), details: f.text(5000) }), form);
  if (bad) return bad;
  const r = await add("revision_requests", data, "Sent. The founders will reply here.");
  if (r.ok) after(() => tellAgency(data.project_id, "Revision requested on", `${data.title}\n\n${data.details}`, me.full_name || me.email));
  return r;
}

export async function recordRequirement(file: { project_id: string; kind: string; path: string; name: string; size_bytes: number; mime: string }): Promise<ActionState> {
  const me = await requireClient();
  const r = z.object({ project_id: z.uuid(), path: z.string().max(400), name: z.string().trim().min(1).max(255), size_bytes: z.number().int().min(0).max(52428800), mime: z.string().max(200) })
    .refine((v) => v.path.startsWith(`${v.project_id}/requirement/`)).safeParse(file);
  if (!r.success) return failed(null, "The file was not saved. Try again.");
  const saved = await add("project_files", { ...r.data, kind: "requirement" }, "Uploaded.");
  if (saved.ok) after(() => tellAgency(r.data.project_id, "New file for", r.data.name, me.full_name || me.email));
  return saved;
}
