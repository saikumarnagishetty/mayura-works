"use server";

import { after } from "next/server";
import { z } from "zod";
import { brand } from "@/content/site";
import { callPrompt, callTools } from "@/lib/call-prompt";
import { siteUrl } from "@/lib/env";
import { sendMail } from "@/lib/mail";
import { visitorCode, withinLimits } from "@/lib/rate-limit";
import { getSite } from "@/lib/site";
import { serviceClient } from "@/lib/db";

/*
 * The visitor's browser talks to Google directly, so sound never passes through this server.
 * It gets a token that opens one call, expires within minutes and is locked to our
 * instructions. The API key itself never leaves the server.
 * The call's random id is the only thing that lets a browser add to that call's record.
 */

const model = () => process.env.GEMINI_LIVE_MODEL || "gemini-live-1";
const HOUR = 3600;

export type CallStart = { ok: true; id: string; token: string; model: string } | { ok: false; message: string };

export async function startCall(): Promise<CallStart> {
  const sorry = `The agent cannot take a call right now. Send the enquiry form or email ${brand.email}.`;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, message: sorry };
  try {
    const { content, founders } = await getSite();
    if (content.agent_on !== "yes") return { ok: false, message: sorry };
    const allowed = await withinLimits([[`call:ip:${await visitorCode()}`, 6, HOUR], ["call:hour", 40, HOUR], ["call:day", 150, 24 * HOUR]]);
    if (!allowed) return { ok: false, message: `The agent has taken many calls already. Try again in an hour, or email ${brand.email}.` };

    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        uses: 1,
        // a five minute call, with room for a server clock that runs slow
        expireTime: new Date(Date.now() + 9 * 60_000).toISOString(),
        bidiGenerateContentSetup: {
          model: `models/${model()}`,
          generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.GEMINI_LIVE_VOICE || "Kore" } } } },
          systemInstruction: { parts: [{ text: callPrompt(content, founders) }] },
          tools: callTools,
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
      }),
    });
    const body = (await res.json().catch(() => null)) as { name?: string; error?: { message?: string } } | null;
    if (!res.ok || !body?.name) throw new Error(`Gemini ${res.status}: ${body?.error?.message?.slice(0, 200) ?? "no token"}`);

    const { data, error } = await (await serviceClient()).from("calls").insert({ status: "new" }).select("id").single();
    if (error) throw error;
    return { ok: true, id: data.id, token: body.name, model: model() };
  } catch (err) {
    console.error("[call]", err instanceof Error ? err.message : err);
    return { ok: false, message: sorry };
  }
}

const open = () => new Date(Date.now() - 15 * 60_000).toISOString();

const lines = z.array(z.object({ who: z.enum(["caller", "agent"]), text: z.string().max(4000) })).max(200);

/** Called after each turn, so a closed tab loses at most the last sentence. */
export async function saveTranscript(id: string, transcript: z.infer<typeof lines>, seconds: number) {
  const v = z.object({ id: z.uuid(), transcript: lines, seconds: z.number().int().min(0).max(900) }).safeParse({ id, transcript, seconds });
  if (!v.success) return;
  const { error } = await (await serviceClient()).from("calls").update({ transcript: v.data.transcript, seconds: v.data.seconds }).eq("id", v.data.id).gt("started_at", open());
  if (error) console.error("[call transcript]", error.message);
}

const say = (max: number) => z.string().trim().default("").transform((s) => s.slice(0, max));
const details = z.object({ name: say(120), phone: say(30), email: say(200), business: say(160), need: say(2000), call_back_time: say(200) });

/** The answer goes back to the agent, which tells the caller. */
export async function saveCaller(id: string, args: Record<string, unknown>): Promise<{ ok: boolean; problem?: string }> {
  const v = details.safeParse(args);
  if (!z.uuid().safeParse(id).success || !v.success) return { ok: false, problem: "The details were not readable. Ask again." };
  const d = v.data;
  const digits = d.phone.replace(/\D/g, "").length;
  const phoneOk = /^\+?[\d\s()-]+$/.test(d.phone) && digits >= 8 && digits <= 15;
  const emailOk = z.email().safeParse(d.email).success;
  if (!d.name) return { ok: false, problem: "Ask for their name." };
  if (d.phone ? !phoneOk : !emailOk) return { ok: false, problem: d.phone ? "The phone number is not complete. Ask for it again." : "Ask for a phone number or an email address." };
  try {
    const db = await serviceClient();
    const { data: call, error } = await db.from("calls").select("id,lead_id").eq("id", id).gt("started_at", open()).maybeSingle();
    if (error) throw error;
    if (!call) return { ok: false, problem: `This call has expired. Ask them to email ${brand.email}.` };
    const email = emailOk ? d.email.toLowerCase() : "";
    const lead = { title: d.business || d.name, contact_name: d.name, email, phone: d.phone, next_step: `Call back${d.call_back_time ? `: ${d.call_back_time}` : ""}` };
    // a correction during the same call updates the lead instead of adding another
    const saved = call.lead_id ? await db.from("leads").update(lead).eq("id", call.lead_id).select("id").single() : await db.from("leads").insert(lead).select("id").single();
    if (saved.error) throw saved.error;
    const row = await db.from("calls").update({ caller_name: d.name, business_name: d.business, phone: d.phone, email, need: d.need, call_back_time: d.call_back_time, lead_id: saved.data.id }).eq("id", id);
    if (row.error) throw row.error;
    if (!call.lead_id) after(() => sendMail({
      to: process.env.ENQUIRY_NOTIFY_TO || brand.email,
      replyTo: email || undefined,
      subject: `New caller: ${d.name}${d.business ? `, ${d.business}` : ""}`,
      text: `The AI agent spoke to ${d.name}.\n\nPhone: ${d.phone || "not given"}\nEmail: ${email || "not given"}\nCall back: ${d.call_back_time || "any time"}\n\n${d.need}\n\nRead the call: ${siteUrl}/admin/calls/${id}`,
    }).catch((e) => console.error("[call email]", e instanceof Error ? e.message : e)));
    return { ok: true };
  } catch (err) {
    console.error("[caller]", err instanceof Error ? err.message : err);
    return { ok: false, problem: `The details could not be saved. Ask them to email ${brand.email}.` };
  }
}
