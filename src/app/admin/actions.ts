"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { siteDefaults } from "@/content/site";
import { done, f, failed, read, type ActionState } from "@/lib/action";
import { requireFounder, requireStaff } from "@/lib/auth";
import { siteUrl } from "@/lib/env";
import { day, inr } from "@/lib/format";
import { sendMail } from "@/lib/mail";
import { tellClient } from "@/lib/notify";
import { SITE_TAG } from "@/lib/site";
import { serviceClient } from "@/lib/supabase/admin";
import { userClient } from "@/lib/supabase/server";
import { callStatuses, enquiryStatuses, leadStages, milestoneStatuses, priorities, projectStatuses, revisionStatuses, taskStatuses } from "@/lib/types";

/*
 * Every function here can be called by anyone who finds its address, so each one starts by
 * checking who is asking. The database then applies its own rules to the same request.
 */

const refresh = () => revalidatePath("/admin", "layout");
const id = f.optionalId;

/** Insert when there is no id, update when there is. */
async function put(table: string, recordId: string | null, values: Record<string, unknown>, saved = "Saved.") {
  const db = await userClient();
  const { data, error } = recordId ? await db.from(table).update(values).eq("id", recordId).select("id") : await db.from(table).insert(values).select("id");
  if (error) return failed(error);
  if (!data?.length) return failed(null, "That record is no longer there. Refresh the page.");
  refresh();
  return done(saved);
}

/* ------------------------------------------------------------ small changes, shared by many lists */

const quick = {
  lead: ["leads", "stage", leadStages],
  task: ["tasks", "status", taskStatuses],
  milestone: ["milestones", "status", milestoneStatuses],
  enquiry: ["enquiries", "status", enquiryStatuses],
  project: ["projects", "status", projectStatuses],
  call: ["calls", "status", callStatuses],
} as const;

export async function setStatus(_: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff();
  const { data, bad } = read(z.object({ what: z.enum(Object.keys(quick) as [keyof typeof quick]), id: f.id, value: z.string() }), form);
  if (bad) return bad;
  const [table, column, list] = quick[data.what];
  if (!list.some(([v]) => v === data.value)) return failed(null, "Choose one from the list.");
  return put(table, data.id, { [column]: data.value });
}

/** What can be deleted, and whether only a founder may do it. */
const removable: Record<string, boolean> = {
  leads: false, milestones: false, tasks: false, meetings: false, notes: false,
  clients: true, projects: true, enquiries: true, invoices: true, payments: true, portfolio_items: true, calls: true,
};

export async function remove(_: ActionState, form: FormData): Promise<ActionState> {
  const { data, bad } = read(z.object({ table: z.enum(Object.keys(removable) as [string]), id: f.id, to: z.string().regex(/^\/admin\/[\w/-]+$/).or(z.literal("")).default("") }), form);
  if (bad) return bad;
  if (removable[data.table]) await requireFounder();
  else await requireStaff();
  const db = await userClient();
  // files live outside the database, so collect their paths before the rows that name them go
  const files = data.table === "projects" ? await db.from("project_files").select("path").eq("project_id", data.id)
    : data.table === "enquiries" ? await db.from("enquiry_files").select("path").eq("enquiry_id", data.id) : null;
  let q = db.from(data.table).delete().eq("id", data.id);
  if (data.table === "invoices") q = q.eq("status", "draft"); // a number that was sent stays on record
  const { data: gone, error } = await q.select("id");
  if (error) return failed(error);
  if (!gone.length) return failed(null, data.table === "invoices" ? "Only a draft can be deleted. Cancel a sent invoice instead." : "That record is no longer there. Refresh the page.");
  if (files?.data?.length) {
    const { error: left } = await serviceClient().storage.from(data.table === "projects" ? "project-files" : "enquiry-attachments").remove(files.data.map((x) => x.path));
    if (left) console.error("[delete files]", left.message);
  }
  if (data.table === "portfolio_items") updateTag(SITE_TAG);
  refresh();
  if (data.to) redirect(data.to);
  return done("Deleted.");
}

/* ------------------------------------------------------------ leads */

export async function saveLead(_: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff();
  const { data, bad } = read(z.object({
    id, title: f.text(200, "Give the lead a name."), contact_name: f.text(120), email: f.optionalEmail, phone: f.text(30),
    value_inr: f.optionalMoney, owner_id: f.optionalId, next_step: f.text(300), stage: f.oneOf(leadStages),
  }), form);
  if (bad) return bad;
  const { id: lead, ...values } = data;
  return put("leads", lead, values, lead ? "Saved." : "Lead added.");
}

/** Called by the pipeline board after a drop. */
export async function moveLead(lead: string, stage: string, position: number): Promise<ActionState> {
  await requireStaff();
  const r = z.object({ lead: z.uuid(), stage: f.oneOf(leadStages), position: z.number().finite() }).safeParse({ lead, stage, position });
  if (!r.success) return failed(null);
  return put("leads", r.data.lead, { stage: r.data.stage, position: r.data.position });
}

export async function convertLead(_: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff();
  const { data, bad } = read(z.object({ id: f.id, name: f.text(200, "Name the project.") }), form);
  if (bad) return bad;
  const { data: project, error } = await (await userClient()).rpc("convert_lead", { p_lead_id: data.id, p_project_name: data.name });
  if (error) return failed(error);
  refresh();
  redirect(`/admin/projects/${project}`);
}

/* ------------------------------------------------------------ clients and portal access */

export async function saveClient(_: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff();
  const { data, bad } = read(z.object({
    id, name: f.text(160, "Enter the contact's name."), business_name: f.text(160), email: f.optionalEmail, phone: f.text(30), address: f.text(500),
    gstin: z.string().trim().toUpperCase().default("").refine((v) => !v || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(v), "A GSTIN has 15 characters, like 36ABCDE1234F1Z5."),
  }), form);
  if (bad) return bad;
  const { id: client, ...values } = data;
  return put("clients", client, values, client ? "Saved." : "Client added.");
}

/** Creates the login (or finds it) and returns a private link for choosing a password. */
async function invite(email: string, name: string) {
  const auth = serviceClient().auth.admin;
  let made = await auth.generateLink({ type: "invite", email, options: { data: { full_name: name } } });
  const existed = made.error?.code === "email_exists";
  if (existed) made = await auth.generateLink({ type: "recovery", email });
  if (made.error || !made.data.user || !made.data.properties) {
    console.error("[invite]", made.error?.message);
    return null;
  }
  const link = `${siteUrl}/auth/confirm?token_hash=${made.data.properties.hashed_token}&type=${existed ? "recovery" : "invite"}`;
  return { user: made.data.user.id, link, existed };
}

async function mailInvite(email: string, link: string, what: string) {
  try {
    await sendMail({ to: email, subject: `Your MAYURA WORKS ${what}`, text: `You have been given access to the MAYURA WORKS ${what}.\n\nOpen this link to choose a password. It works once and expires within a day.\n\n${link}` });
    return "The link was emailed. You can also copy it and send it yourself.";
  } catch {
    return "The email could not be sent. Copy this link and send it yourself. It works once.";
  }
}

export async function inviteClient(_: ActionState, form: FormData): Promise<ActionState> {
  await requireFounder();
  const { data, bad } = read(z.object({ client_id: f.id, full_name: f.text(120, "Enter their name."), email: f.email }), form);
  if (bad) return bad;
  const db = await userClient();
  const { data: taken } = await db.from("profiles").select("id,role").eq("email", data.email).maybeSingle();
  if (taken && taken.role !== "client") return failed(null, "That address belongs to a founder or team member. Use a different email for the client.");
  const made = await invite(data.email, data.full_name);
  if (!made) return failed(null, "The login was not created. Check the address and try again.");
  const { error } = await db.from("client_members").upsert({ client_id: data.client_id, user_id: made.user }, { onConflict: "client_id,user_id", ignoreDuplicates: true });
  if (error) return failed(error);
  refresh();
  return done(await mailInvite(data.email, made.link, "client portal"), { link: made.link });
}

export async function removeMember(_: ActionState, form: FormData): Promise<ActionState> {
  await requireFounder();
  const { data, bad } = read(z.object({ client_id: f.id, user_id: f.id }), form);
  if (bad) return bad;
  const { error } = await (await userClient()).from("client_members").delete().eq("client_id", data.client_id).eq("user_id", data.user_id);
  if (error) return failed(error);
  refresh();
  return done("Access removed.");
}

export async function inviteStaff(_: ActionState, form: FormData): Promise<ActionState> {
  await requireFounder();
  const { data, bad } = read(z.object({ full_name: f.text(120, "Enter their name."), email: f.email, role: z.enum(["founder", "team"]) }), form);
  if (bad) return bad;
  const db = await userClient();
  const { data: taken } = await db.from("profiles").select("id").eq("email", data.email).maybeSingle();
  if (taken) return failed(null, "That person already has a login. Change their role in the list instead.");
  const made = await invite(data.email, data.full_name);
  if (!made) return failed(null, "The login was not created. Check the address and try again.");
  const { error } = await db.rpc("set_user_role", { p_user_id: made.user, p_role: data.role });
  if (error) return failed(error);
  refresh();
  return done(await mailInvite(data.email, made.link, "dashboard"), { link: made.link });
}

export async function setRole(_: ActionState, form: FormData): Promise<ActionState> {
  await requireFounder();
  const { data, bad } = read(z.object({ id: f.id, role: z.enum(["founder", "team", "client"]) }), form);
  if (bad) return bad;
  const { error } = await (await userClient()).rpc("set_user_role", { p_user_id: data.id, p_role: data.role });
  if (error) return failed(error);
  refresh();
  return done("Saved.");
}

/* ------------------------------------------------------------ projects */

export async function saveProject(_: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff();
  const { data, bad } = read(z.object({
    id, client_id: f.id, name: f.text(200, "Name the project."), service: f.text(120), summary: f.text(4000), status: f.oneOf(projectStatuses),
    progress: f.number(0, 100, "Enter a number from 0 to 100."), owner_id: f.optionalId, start_date: f.optionalDate, deadline: f.optionalDate,
  }), form);
  if (bad) return bad;
  const { id: project, ...values } = data;
  values.progress = Math.round(values.progress);
  if (project) return put("projects", project, values);
  const { data: made, error } = await (await userClient()).from("projects").insert(values).select("id").single();
  if (error) return failed(error);
  refresh();
  redirect(`/admin/projects/${made.id}`);
}

export async function saveMilestone(_: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff();
  const { data, bad } = read(z.object({ id, project_id: f.id, title: f.text(200, "Name the milestone."), due_date: f.optionalDate, position: f.number(0, 999, "Enter a number.").default(0) }), form);
  if (bad) return bad;
  const { id: milestone, ...values } = data;
  return put("milestones", milestone, values, milestone ? "Saved." : "Milestone added.");
}

export async function saveTask(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireStaff();
  const { data, bad } = read(z.object({
    id, project_id: f.optionalId, title: f.text(240, "Say what needs doing."), details: f.text(4000), assignee_id: f.optionalId,
    priority: f.oneOf(priorities), status: f.oneOf(taskStatuses), due_date: f.optionalDate,
  }), form);
  if (bad) return bad;
  const { id: task, ...values } = data;
  return put("tasks", task, task ? values : { ...values, created_by: me.id }, task ? "Saved." : "Task added.");
}

export async function saveMeeting(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireStaff();
  const { data, bad } = read(z.object({
    id, title: f.text(200, "Name the meeting."), starts_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time."),
    duration_minutes: f.number(5, 600, "Enter 5 to 600 minutes."), location: f.text(300), client_id: f.optionalId, lead_id: f.optionalId, agenda: f.text(4000),
  }), form);
  if (bad) return bad;
  const { id: meeting, ...values } = data;
  const row = { ...values, duration_minutes: Math.round(values.duration_minutes), starts_at: `${values.starts_at}:00+05:30` }; // typed in Indian time
  return put("meetings", meeting, meeting ? row : { ...row, created_by: me.id }, meeting ? "Saved." : "Meeting added.");
}

export async function addNote(_: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff();
  const { data, bad } = read(z.object({ entity_type: z.enum(["client", "lead", "project", "enquiry"]), entity_id: f.id, body: f.text(5000, "Write the note first.") }), form);
  if (bad) return bad;
  return put("notes", null, data, "Note added.");
}

export async function sendMessage(_: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff();
  const { data, bad } = read(z.object({ project_id: f.id, body: f.text(5000, "Write a message first.") }), form);
  if (bad) return bad;
  const r = await put("messages", null, data, "Sent.");
  if (r.ok) after(() => tellClient(data.project_id, "New message about", data.body));
  return r;
}

export async function answerRevision(_: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff();
  const { data, bad } = read(z.object({ id: f.id, project_id: f.id, status: f.oneOf(revisionStatuses), response: f.text(4000) }), form);
  if (bad) return bad;
  const r = await put("revision_requests", data.id, { status: data.status, response: data.response });
  if (r.ok) after(() => tellClient(data.project_id, "Your revision request was updated on", data.response || "Open the project to see its status."));
  return r;
}

/** The browser has already put the file in storage; this records it against the project. */
export async function recordFile(file: { project_id: string; kind: string; path: string; name: string; size_bytes: number; mime: string }): Promise<ActionState> {
  await requireStaff();
  const r = z.object({
    project_id: z.uuid(), kind: z.enum(["deliverable", "requirement", "internal"]), path: z.string().max(400), name: z.string().trim().min(1).max(255),
    size_bytes: z.number().int().min(0).max(52428800), mime: z.string().max(200),
  }).refine((v) => v.path.startsWith(`${v.project_id}/${v.kind}/`)).safeParse(file);
  if (!r.success) return failed(null, "The file was not saved. Try again.");
  const saved = await put("project_files", null, r.data, "Uploaded.");
  if (saved.ok && r.data.kind === "deliverable") after(() => tellClient(r.data.project_id, "A file is ready to download for", r.data.name));
  return saved;
}

export async function deleteFile(_: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff();
  const { data, bad } = read(z.object({ id: f.id }), form);
  if (bad) return bad;
  const db = await userClient();
  const { data: row, error } = await db.from("project_files").delete().eq("id", data.id).select("path");
  if (error || !row.length) return failed(error, "That file is no longer there. Refresh the page.");
  const { error: left } = await db.storage.from("project-files").remove(row.map((x) => x.path));
  if (left) console.error("[delete file]", left.message);
  refresh();
  return done("Deleted.");
}

/* ------------------------------------------------------------ money: founders only */

const line = z.object({
  description: z.string().trim().min(1, "Describe each line.").max(500, "Keep each description under 500 characters."),
  quantity: z.number("Enter a quantity.").positive("Quantity must be more than 0.").max(99_999_999),
  unit_price: z.number("Enter a price.").min(0, "Enter a price.").max(9_999_999_999),
});

export async function saveInvoice(_: ActionState, form: FormData): Promise<ActionState> {
  await requireFounder();
  const { data, bad } = read(z.object({
    id, client_id: f.id, project_id: f.optionalId, issue_date: f.date, due_date: f.date, gst_rate: f.number(0, 100, "Enter a rate from 0 to 100."), notes: f.text(2000),
    items: z.string().transform((s, ctx) => { try { return JSON.parse(s) as unknown; } catch { ctx.addIssue({ code: "custom", message: "Check the invoice lines." }); return z.NEVER; } }).pipe(z.array(line).min(1, "Add at least one line.").max(100)),
  }), form);
  if (bad) return bad;
  if (data.due_date < data.issue_date) return { ok: false, message: "Check the marked fields.", errors: { due_date: "The due date is before the invoice date." }, at: Date.now() };
  const { data: invoice, error } = await (await userClient()).rpc("save_invoice", {
    p_id: data.id, p_client_id: data.client_id, p_project_id: data.project_id, p_issue_date: data.issue_date, p_due_date: data.due_date,
    p_gst_rate: data.gst_rate, p_notes: data.notes, p_items: data.items,
  });
  if (error) return failed(error);
  refresh();
  if (!data.id) redirect(`/admin/invoices/${invoice}`);
  return done("Draft saved.");
}

export async function sendInvoice(_: ActionState, form: FormData): Promise<ActionState> {
  await requireFounder();
  const { data, bad } = read(z.object({ id: f.id, email: z.string().default("") }), form);
  if (bad) return bad;
  const db = await userClient();
  const { data: row, error } = await db.from("invoices").update({ status: "sent" }).eq("id", data.id).eq("status", "draft").select("id");
  if (error || !row.length) return failed(error, "This invoice was already sent. Refresh the page.");
  refresh();
  if (data.email !== "yes") return done("Marked as sent. The client can see it in their portal.");
  const { data: inv } = await db.from("invoice_overview").select("*").eq("id", data.id).single();
  const { data: client } = await db.from("clients").select("name,email").eq("id", inv?.client_id).single();
  if (!client?.email) return done("Marked as sent. No email went out because this client has no email address.");
  try {
    await sendMail({
      to: client.email, subject: `Invoice ${inv.number} from MAYURA WORKS`,
      text: `Hello ${client.name},\n\nInvoice ${inv.number} for ${inr(inv.total)} is ready. It is due on ${day(inv.due_date)}.\n\nSee it and download the PDF in your portal:\n${siteUrl}/client/invoices\n\nMAYURA WORKS`,
    });
    return done(`Sent to ${client.email}.`);
  } catch {
    return done("Marked as sent, but the email did not go out. Download the PDF and send it yourself.");
  }
}

export async function voidInvoice(_: ActionState, form: FormData): Promise<ActionState> {
  await requireFounder();
  const { data, bad } = read(z.object({ id: f.id }), form);
  if (bad) return bad;
  const db = await userClient();
  const { count } = await db.from("payments").select("id", { count: "exact", head: true }).eq("invoice_id", data.id);
  if (count) return failed(null, "This invoice has payments. Delete those first if they were recorded by mistake.");
  return put("invoices", data.id, { status: "void" }, "Invoice cancelled.");
}

export async function addPayment(_: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireFounder();
  const { data, bad } = read(z.object({
    invoice_id: f.id, amount: f.number(0.01, 9_999_999_999, "Enter the amount received."), paid_on: f.date, method: f.text(60, "Say how it was paid."), reference: f.text(120),
  }), form);
  if (bad) return bad;
  return put("payments", null, { ...data, recorded_by: me.id }, "Payment recorded.");
}

/* ------------------------------------------------------------ website */

const pictures: Record<string, [ext: string, test: (b: Uint8Array) => boolean]> = {
  "image/jpeg": ["jpg", (b) => b[0] === 0xff && b[1] === 0xd8],
  "image/png": ["png", (b) => b[0] === 0x89 && b[1] === 0x50],
  "image/webp": ["webp", (b) => String.fromCharCode(...b.subarray(8, 12)) === "WEBP"],
};

/** Stores a chosen picture and returns its public address, or a message about why it could not. */
async function picture(form: FormData, field: string, folder: string): Promise<{ url?: string; bad?: string }> {
  const file = form.get(field);
  if (!(file instanceof File) || !file.size) return {};
  if (file.size > 4 * 1024 * 1024) return { bad: "Choose a picture under 4 MB." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = pictures[file.type];
  if (!kind || !kind[1](bytes)) return { bad: "Choose a JPG, PNG or WebP picture." };
  const bucket = (await userClient()).storage.from("public-media");
  const path = `${folder}/${randomUUID()}.${kind[0]}`;
  const { error } = await bucket.upload(path, bytes, { contentType: file.type, cacheControl: "31536000" });
  if (error) return { bad: "The picture did not upload. Try again." };
  return { url: bucket.getPublicUrl(path).data.publicUrl };
}

const social = ["social_instagram", "social_linkedin", "social_youtube", "social_facebook", "social_whatsapp"] as const;

export async function saveAgent(_: ActionState, form: FormData): Promise<ActionState> {
  await requireFounder();
  const { data, bad } = read(z.object({ agent_on: z.enum(["yes", "no"]), agent_notes: f.text(4000) }), form);
  if (bad) return bad;
  const { error } = await (await userClient()).from("site_content").upsert(Object.entries(data).map(([key, value]) => ({ key, value })), { onConflict: "key" });
  if (error) return failed(error);
  updateTag(SITE_TAG);
  refresh();
  return done("Saved. The next call uses this.");
}

export async function saveContent(_: ActionState, form: FormData): Promise<ActionState> {
  await requireFounder();
  const { data, bad } = read(z.object({
    hero_intro: f.text(240, "The home page needs this line."), about_story: f.text(1200, "The about section needs this text."), enquiry_intro: f.text(400, "The enquiry section needs this text."),
    contact_email: f.email,
    line_1: f.text(60, "Write the first line."), line_2: f.text(60, "Write the second line."), line_3: f.text(60, "Write the third line."),
    ...Object.fromEntries([1, 2, 3].flatMap((n) => [[`pillar_title_${n}`, f.text(60, "Give it a title.")], [`pillar_text_${n}`, f.text(240, "Describe it in a sentence.")]])),
    ...Object.fromEntries(social.map((s) => [s, f.url])),
  }), form);
  if (bad) return bad;
  const v = data as unknown as Record<string, string>;
  const values: Partial<Record<keyof typeof siteDefaults, unknown>> = {
    hero_intro: v.hero_intro, about_story: v.about_story, enquiry_intro: v.enquiry_intro, contact_email: v.contact_email,
    about_lines: [v.line_1, v.line_2, v.line_3],
    about_pillars: [1, 2, 3].map((n) => ({ title: v[`pillar_title_${n}`], text: v[`pillar_text_${n}`] })),
    ...Object.fromEntries(social.map((s) => [s, v[s]])),
  };
  const { error } = await (await userClient()).from("site_content").upsert(Object.entries(values).map(([key, value]) => ({ key, value })), { onConflict: "key" });
  if (error) return failed(error);
  updateTag(SITE_TAG);
  refresh();
  return done("Saved. The website is updated.");
}

export async function saveFounder(_: ActionState, form: FormData): Promise<ActionState> {
  await requireFounder();
  const { data, bad } = read(z.object({
    slug: z.string().regex(/^[a-z0-9-]{2,40}$/), name: f.text(120, "Enter a name."), role: f.text(120, "Enter a role."), bio: f.text(2000), clear_photo: z.string().default(""),
    linkedin: f.url, instagram: f.url, website: f.url,
  }), form);
  if (bad) return bad;
  const photo = await picture(form, "photo", "founders");
  if (photo.bad) return { ok: false, message: "Check the marked fields.", errors: { photo: photo.bad }, at: Date.now() };
  const links = ([["LinkedIn", data.linkedin], ["Instagram", data.instagram], ["Website", data.website]] as const).filter(([, url]) => url).map(([label, url]) => ({ label, url }));
  const { error } = await (await userClient()).from("founders")
    .update({ name: data.name, role: data.role, bio: data.bio, links, ...(photo.url ? { photo_url: photo.url } : data.clear_photo ? { photo_url: null } : {}) }).eq("slug", data.slug);
  if (error) return failed(error);
  updateTag(SITE_TAG);
  refresh();
  return done("Saved. The website is updated.");
}

export async function savePortfolio(_: ActionState, form: FormData): Promise<ActionState> {
  await requireFounder();
  const { data, bad } = read(z.object({
    id, title: f.text(160, "Give it a title."), service: f.text(120), summary: f.text(1000), client_name: f.text(160), link_url: f.url,
    kind: z.enum(["concept", "client"]), published: z.string().default(""), position: f.number(0, 999, "Enter a number from 0 to 999.").default(0),
  }), form);
  if (bad) return bad;
  if (data.kind === "client" && !data.client_name) return { ok: false, message: "Check the marked fields.", errors: { client_name: "Name the client, or mark this as a concept." }, at: Date.now() };
  const cover = await picture(form, "cover", "portfolio");
  if (cover.bad) return { ok: false, message: "Check the marked fields.", errors: { cover: cover.bad }, at: Date.now() };
  const slug = data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "work";
  const r = await put("portfolio_items", data.id, {
    title: data.title, service: data.service, summary: data.summary, client_name: data.kind === "client" ? data.client_name : "", link_url: data.link_url || null,
    is_concept: data.kind === "concept", published: Boolean(data.published), position: Math.round(data.position),
    ...(cover.url ? { cover_url: cover.url } : {}), ...(data.id ? {} : { slug: `${slug}-${randomUUID().slice(0, 4)}` }),
  }, data.id ? "Saved." : "Added.");
  if (r.ok) updateTag(SITE_TAG);
  return r;
}
