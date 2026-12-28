"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { done, f, failed, read, type ActionState } from "@/lib/action";
import { getViewer } from "@/lib/auth";
import { hasDatabase, siteUrl } from "@/lib/env";
import { sendMail } from "@/lib/mail";
import { scramble, visitorCode, withinLimits } from "@/lib/rate-limit";
import { dropSession, keepSession, sessionToken, stores, userClient } from "@/lib/db";
import * as logins from "@/lib/db/logins";

/** False once a visitor, or anyone aiming at one address, has tried too often. */
async function allowed(what: string, email: string, limit: number) {
  return withinLimits([[`${what}:ip:${await visitorCode()}`, limit * 3, 900], [`${what}:email:${scramble(email)}`, limit, 900]]);
}

export async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
  if (!hasDatabase) return { ok: false, message: "The database is not connected yet. Follow docs/SETUP.md." };
  const { data, bad } = read(z.object({ email: f.email, password: z.string().min(1, "Enter your password."), side: z.enum(["/admin", "/client"]), next: z.string().default("") }), form);
  if (bad) return bad;
  try {
    if (!(await allowed("login", data.email, 8))) return { ok: false, message: "Too many attempts. Wait 15 minutes, or reset your password." };
  } catch (e) {
    console.error("[sign in]", e);
    return { ok: false, message: "Sign-in is not available right now. Try again in a minute." };
  }
  const { driver } = await stores();
  const token = await logins.signIn(driver, data.email, data.password);
  if (!token) return { ok: false, message: "That email and password do not match." };
  const viewer = await logins.viewerOf(driver, token);
  if (!viewer || (data.side === "/admin") !== (viewer.role !== "client")) {
    await logins.signOut(driver, token);
    return { ok: false, message: data.side === "/admin" ? "This account is for the client portal. Use the client login." : "This is a founder or team account. Use the founder login." };
  }
  await keepSession(token);
  // only ever return to a page on the same side of this website
  redirect(new RegExp(`^${data.side}/[\\w/-]+$`).test(data.next) ? data.next : data.side);
}

export async function signOut(side: string) {
  await logins.signOut((await stores()).driver, await sessionToken());
  await dropSession();
  redirect(side === "/client" ? "/client/login" : "/admin/login");
}

/** Runs on a button press rather than on page load, because mail scanners open links by themselves. */
export async function acceptLink(_: ActionState, form: FormData): Promise<ActionState> {
  const { data, bad } = read(z.object({ token_hash: z.string().regex(/^[\w-]{20,200}$/), type: z.enum(["invite", "recovery"]) }), form);
  if (bad) return { ok: false, message: "This link is incomplete. Open it again from the email." };
  const session = await logins.openLink((await stores()).driver, data.token_hash);
  if (!session) return { ok: false, message: "This link has expired or was already used. Ask for a new one." };
  await keepSession(session);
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
  await logins.setPassword((await stores()).driver, viewer.id, data.password, await sessionToken());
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
  const { driver } = await stores();
  // after the reply, so the time it takes does not reveal whether the account exists
  after(async () => {
    try {
      const link = await logins.makeLink(driver, data.email);
      if (!link) return;
      await sendMail({
        to: data.email, subject: "Reset your MAYURA WORKS password",
        text: `Open this link to choose a new password:\n\n${siteUrl}${link.path}\n\nIf you did not ask for this, ignore this email. Your password has not changed.`,
      });
    } catch (e) {
      console.error("[reset]", e instanceof Error ? e.message : e);
    }
  });
  return answer;
}
