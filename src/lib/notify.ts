import "server-only";
import { brand } from "@/content/site";
import { siteUrl } from "./env";
import { sendMail } from "./mail";
import { serviceClient } from "./db";

/*
 * Short emails that say something happened in a project. They run after the reply has been
 * sent, and a failure is only logged: the message itself is already saved in the dashboard.
 */

async function project(id: string) {
  const { data } = await (await serviceClient()).from("projects").select("name,client_id").eq("id", id).maybeSingle();
  return data as { name: string; client_id: string } | null;
}

export async function tellClient(projectId: string, what: string, body: string) {
  try {
    const p = await project(projectId);
    if (!p) return;
    const db = await serviceClient();
    const { data: members } = await db.from("client_members").select("user_id").eq("client_id", p.client_id);
    if (!members?.length) return;
    const { data: people } = await db.from("profiles").select("email").in("id", members.map((m) => m.user_id));
    for (const { email } of people ?? [])
      await sendMail({ to: email, subject: `${what} ${p.name}`, text: `${body}\n\nOpen your project: ${siteUrl}/client/projects/${projectId}\n\nMAYURA WORKS` });
  } catch (e) {
    console.error("[notify client]", e instanceof Error ? e.message : e);
  }
}

export async function tellAgency(projectId: string, what: string, body: string, from: string) {
  try {
    const p = await project(projectId);
    if (!p) return;
    await sendMail({ to: process.env.ENQUIRY_NOTIFY_TO || brand.email, subject: `${what} ${p.name}`, text: `${from} wrote:\n\n${body}\n\nOpen the project: ${siteUrl}/admin/projects/${projectId}` });
  } catch (e) {
    console.error("[notify agency]", e instanceof Error ? e.message : e);
  }
}
