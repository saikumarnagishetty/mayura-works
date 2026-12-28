"use server";

import { randomUUID } from "node:crypto";
import { after } from "next/server";
import { brand } from "@/content/site";
import { checkEnquiry, readAttachments, readEnquiry, type EnquiryErrors, type EnquiryValues } from "@/lib/enquiry";
import { siteUrl } from "@/lib/env";
import { sendMail } from "@/lib/mail";
import { scramble, visitorCode, withinLimits } from "@/lib/rate-limit";
import { serviceClient } from "@/lib/supabase/admin";

export type EnquiryState = { status: "idle" | "error" | "sent"; message?: string; errors?: EnquiryErrors; reference?: string };

/** First bytes of each accepted file type, so a renamed program cannot pass as a PDF. */
const signatures: Record<string, { mime: string; test: (b: Uint8Array) => boolean }> = {
  pdf: { mime: "application/pdf", test: (b) => ascii(b, 0, 5) === "%PDF-" },
  png: { mime: "image/png", test: (b) => b[0] === 0x89 && ascii(b, 1, 3) === "PNG" },
  jpg: { mime: "image/jpeg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  webp: { mime: "image/webp", test: (b) => ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP" },
  doc: { mime: "application/msword", test: (b) => b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0 },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", test: (b) => ascii(b, 0, 2) === "PK" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", test: (b) => ascii(b, 0, 2) === "PK" },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", test: (b) => ascii(b, 0, 2) === "PK" },
  txt: { mime: "text/plain", test: (b) => !b.subarray(0, 4096).includes(0) },
};
const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const extension = (name: string) => (name.toLowerCase().split(".").pop() ?? "").replace("jpeg", "jpg");

const failed = `Your enquiry was not saved. Try again in a minute, or email ${brand.email} and we will take it from there.`;

export async function submitEnquiry(_prev: EnquiryState, form: FormData): Promise<EnquiryState> {
  // Two quiet traps for bots: a field people cannot see, and a form completed impossibly fast.
  if (String(form.get("website") ?? "") !== "") return { status: "sent", reference: "RECEIVED" };
  const opened = Number(form.get("opened_at"));
  if (!opened || Date.now() - opened < 3000) return { status: "error", message: "That was very quick. Check your details and press send again." };

  const values = readEnquiry(form);
  const files = readAttachments(form);
  const errors = checkEnquiry(values, files);
  const loaded: { name: string; mime: string; bytes: Uint8Array }[] = [];
  if (!errors.attachments) {
    for (const f of files) {
      const kind = signatures[extension(f.name)];
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (!kind || !kind.test(bytes)) {
        errors.attachments = `${f.name} does not look like a valid file of its type. Attach a different copy.`;
        break;
      }
      loaded.push({ name: f.name.slice(-200), mime: kind.mime, bytes });
    }
  }
  if (Object.keys(errors).length) return { status: "error", message: "Some details need another look.", errors };

  try {
    const db = serviceClient();
    const allowed = await withinLimits([[`enquiry:ip:${await visitorCode()}`, 5, 3600], [`enquiry:email:${scramble(values.email)}`, 3, 3600], ["enquiry:all", 60, 3600]]);
    if (!allowed) return { status: "error", message: `We have several enquiries from you already. Give us an hour, or email ${brand.email}.` };

    const id = randomUUID();
    const { error } = await db.from("enquiries").insert({ id, ...values, deadline: values.deadline || null });
    if (error) throw error;

    const missed: string[] = [];
    for (const f of loaded) {
      const path = `${id}/${randomUUID()}.${extension(f.name)}`;
      const up = await db.storage.from("enquiry-attachments").upload(path, f.bytes, { contentType: f.mime });
      const row = up.error ? up : await db.from("enquiry_files").insert({ enquiry_id: id, path, name: f.name, size_bytes: f.bytes.length, mime: f.mime });
      if (row.error) missed.push(f.name);
    }

    after(() => notify(id, values, loaded.length - missed.length));
    return {
      status: "sent",
      reference: id.slice(0, 6).toUpperCase(),
      message: missed.length ? `Your enquiry is saved, but ${missed.join(" and ")} did not upload. Reply with it when we email you.` : undefined,
    };
  } catch (err) {
    console.error("[enquiry]", err instanceof Error ? err.message : err);
    return { status: "error", message: failed };
  }
}

/** The enquiry is already safe in the database. If the email fails, the dashboard shows that it did. */
async function notify(id: string, v: EnquiryValues, files: number) {
  const db = serviceClient();
  try {
    await sendMail({
      to: process.env.ENQUIRY_NOTIFY_TO || brand.email,
      replyTo: v.email,
      subject: `New enquiry: ${v.full_name}${v.business_name ? `, ${v.business_name}` : ""}`,
      text: [
        `Name: ${v.full_name}`,
        `Business: ${v.business_name || "not given"}`,
        `Email: ${v.email}`,
        `Phone: ${v.phone}`,
        `Services: ${v.services.join(", ")}`,
        `Budget: ${v.budget_range}`,
        `Deadline: ${v.deadline || "flexible"}`,
        `Attachments: ${files}`,
        "",
        v.description,
        "",
        `Open it in the dashboard: ${siteUrl}/admin/enquiries/${id}`,
      ].join("\n"),
    });
    await db.from("enquiries").update({ notified_at: new Date().toISOString(), notify_error: null }).eq("id", id);
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Unknown error";
    console.error("[enquiry email]", reason);
    await db.from("enquiries").update({ notify_error: reason.slice(0, 300) }).eq("id", id);
  }
}
