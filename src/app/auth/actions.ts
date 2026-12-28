"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { done, f, failed, read, type ActionState } from "@/lib/action";
import { getViewer } from "@/lib/auth";
import { hasSupabase, siteUrl } from "@/lib/env";
import { sendMail } from "@/lib/mail";
import { serviceClient } from "@/lib/supabase/admin";
import { userClient } from "@/lib/supabase/server";

const hash = (s: string) => createHash("sha256").update(`${process.env.RATE_LIMIT_SALT ?? "mayura"}:${s}`).digest("hex").slice(0, 40);

/** False once a visitor, or anyone aiming at one address, has tried too often. */
async function allowed(what: string, email: string, limit: number) {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  const db = serviceClient();
  for (const [key, n] of [[`${what}:ip:${hash(ip)}`, limit * 3], [`${what}:email:${hash(email)}`, limit]] as const) {
    const { data, error } = await db.rpc("hit_rate_limit", { p_key: key, p_limit: n, p_window_seconds: 900 });
    if (error) throw new Error(error.message);
    if (!data) return false;
  }
  return true;
}

export async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
  if (!hasSupabase) return { ok: false, message: "The database is not connected yet. Follow docs/SETUP.md." };
  const { data, bad } = read(z.object({ email: f.email, password: z.string().min(1, "Enter your password."), side: z.enum(["/admin", "/client"]), next: z.string().default("") }), form);
  if (bad) return bad;
  try {
    if (!(await allowed("login", data.email, 8))) return { ok: false, message: "Too many attempts. Wait 15 minutes, or reset your password." };
  } catch (e) {
    console.error("[sign in]", e);
    return { ok: false, message: "Sign-in is not available right now. Try again in a minute." };
  }
  const db = await userClient();
  const { data: s, error } = await db.auth.signInWithPassword({ email: data.email, password: data.password });
  if (error || !s.user) return { ok: false, message: error?.code === "invalid_credentials" || error?.status === 400 ? "That email and password do not match." : "Sign-in is not available right now. Try again in a minute." };
  const { data: p } = await db.from("profiles").select("role").eq("id", s.user.id).maybeSingle();
  const right = p && (data.side === "/admin") === (p.role !== "client");
  if (!right) {
    await db.auth.signOut();
    return { ok: false, message: data.side === "/admin" ? "This account is for the client portal. Use the client login." : "This is a founder or team account. Use the founder login." };
  }
  // only ever return to a page on the same side of this website
  redirect(new RegExp(`^${data.side}/[\\w/-]+$`).test(data.next) ? data.next : data.side);
}

export async function signOut(side: string) {
  await (await userClient()).auth.signOut();
  redirect(side === "/client" ? "/client/login" : "/admin/login");
}

/** Runs on a button press rather than on page load, because mail scanners open links by themselves. */
export async function acceptLink(_: ActionState, form: FormData): Promise<ActionState> {
  const { data, bad } = read(z.object({ token_hash: z.string().regex(/^[\w-]{20,200}$/), type: z.enum(["invite", "recovery"]) }), form);
  if (bad) return { ok: false, message: "This link is incomplete. Open it again from the email." };
  const db = await userClient();
  const { error } = await db.auth.verifyOtp({ token_hash: data.token_hash, type: data.type });
  if (error) return { ok: false, message: "This link has expired or was already used. Ask for a new one." };
  redirect("/auth/password");
}

export async function setPassword(_: ActionState, form: FormData): Promise<ActionState> {
  const { data, bad } = read(
    z.object({ password: z.string().min(10, "Use at least 10 characters.").max(72, "Keep it under 72 characters."), again: z.string() })
      .refine((v) => v.password === v.again, { path: ["again"], message: "The two passwords do not match." }),
    form,
  );
  if (bad) return bad;
  const viewer = await getViewer();
  if (!viewer) return { ok: false, message: "Your session ended. Open the link from your email again." };
  const { error } = await (await userClient()).auth.updateUser({ password: data.password });
  if (error) return { ok: false, message: error.code === "same_password" ? "Choose a password you have not used here before." : error.code === "weak_password" ? "That password is too easy to guess. Choose a longer one." : "The password was not changed. Try again." };
  redirect(viewer.role === "client" ? "/client" : "/admin");
}

export async function saveAccount(_: ActionState, form: FormData): Promise<ActionState> {
  const { data, bad } = read(z.object({ full_name: f.text(120, "Enter your name."), phone: f.text(30) }), form);
  if (bad) return bad;
  const viewer = await getViewer();
  if (!viewer) redirect("/client/login");
  const { error } = await (await userClient()).from("profiles").update(data).eq("id", viewer.id);
  return error ? failed(error) : done("Saved.");
}

/** Answers the same way whether or not the account exists. */
export async function requestReset(_: ActionState, form: FormData): Promise<ActionState> {
  const { data, bad } = read(z.object({ email: f.email }), form);
  if (bad) return bad;
  const answer = done("If that address has an account, a link is on its way. It works once and expires within a day.");
  try {
    if (!(await allowed("reset", data.email, 3))) return answer;
  } catch (e) {
    console.error("[reset]", e instanceof Error ? e.message : e);
    return answer;
  }
  // after the reply, so the time it takes does not reveal whether the account exists
  after(async () => {
    try {
      const { data: link } = await serviceClient().auth.admin.generateLink({ type: "recovery", email: data.email });
      if (!link?.properties) return;
      await sendMail({
        to: data.email, subject: "Reset your MAYURA WORKS password",
        text: `Open this link to choose a new password:\n\n${siteUrl}/auth/confirm?token_hash=${link.properties.hashed_token}&type=recovery\n\nIf you did not ask for this, ignore this email. Your password has not changed.`,
      });
    } catch (e) {
      console.error("[reset]", e instanceof Error ? e.message : e);
    }
  });
  return answer;
}
