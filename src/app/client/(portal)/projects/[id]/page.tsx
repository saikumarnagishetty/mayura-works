import { notFound } from "next/navigation";
import { recordRequirement, requestRevision, sendMessage } from "@/app/client/actions";
import { Area, Field, Form } from "@/components/dash/form";
import { Thread } from "@/components/dash/Thread";
import { Empty, Page, Panel, Progress, Status } from "@/components/dash/ui";
import { Uploader } from "@/components/dash/Uploader";
import { requireClient } from "@/lib/auth";
import { day, size, when } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import { label, milestoneStatuses, projectStatuses, revisionStatuses, type Message, type Milestone, type Project, type ProjectFile, type Revision } from "@/lib/types";

export const metadata = { title: "Your project" };

export default async function ClientProject({ params }: { params: Promise<{ id: string }> }) {
  await requireClient();
  const { id } = await params;
  const db = await userClient();
  const [{ data }, ms, fs, rs, msgs] = await Promise.all([
    db.from("project_overview").select("*").eq("id", id).maybeSingle(),
    db.from("milestones").select("*").eq("project_id", id).order("position").order("created_at"),
    db.from("project_files").select("*").eq("project_id", id).order("created_at", { ascending: false }),
    db.from("revision_requests").select("*").eq("project_id", id).order("created_at", { ascending: false }),
    db.from("messages").select("*").eq("project_id", id).order("created_at").limit(500),
  ]);
  if (!data) notFound();
  const p = data as Project;
  const milestones = (ms.data ?? []) as Milestone[], files = (fs.data ?? []) as ProjectFile[], revisions = (rs.data ?? []) as Revision[];
  const list = (kind: string) => files.filter((f) => f.kind === kind).map((f) => (
    <li key={f.id}><a className="flex justify-between gap-4 py-3 hover:text-gold" href={`/api/files/${f.id}`}><span className="min-w-0 font-[560] [overflow-wrap:anywhere]">{f.name}<span className="block font-normal text-mute">{day(f.created_at)}</span></span><span className="shrink-0 text-mute">{size(f.size_bytes)}</span></a></li>
  ));
  const deliverables = list("deliverable"), requirements = list("requirement");
  return (
    <Page title={p.name} back={["/client", "Projects"]}>
      <div className="mb-7 grid max-w-3xl items-center gap-x-8 gap-y-3 sm:grid-cols-[auto_minmax(12rem,1fr)]">
        <Status value={p.status}>{label(projectStatuses, p.status)}{p.deadline && `, due ${day(p.deadline)}`}</Status>
        <Progress value={p.progress} />
      </div>
      {p.summary && <p className="mb-8 max-w-[68ch] whitespace-pre-wrap text-ivory/88">{p.summary}</p>}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-6">
          <Panel title="Milestones">
            <ol className="relative space-y-5 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-line">
              {milestones.map((m) => (
                <li key={m.id} className="relative ps-8"><span aria-hidden className={`absolute top-[0.45rem] left-0 h-[11px] w-[11px] rounded-full ${m.status === "done" ? "bg-gold" : m.status === "in_progress" ? "border-2 border-gold bg-ink-2" : "border-2 border-mute bg-ink-2"}`} /><p className="font-[560]">{m.title}</p><p className="text-mute">{label(milestoneStatuses, m.status)}{m.due_date && m.status !== "done" && `, due ${day(m.due_date)}`}</p></li>
              ))}
            </ol>
            {!milestones.length && <Empty>The founders have not added milestones yet.</Empty>}
          </Panel>
          <Panel title="Files for you"><ul className="divide-y divide-line">{deliverables}</ul>{!deliverables.length && <Empty>Finished work will be here for you to download.</Empty>}</Panel>
          <Panel title="Files from you">
            <Uploader projectId={id} kinds={[["requirement", "Requirement"]]} record={recordRequirement} label="Upload files" />
            <ul className="mt-3 divide-y divide-line">{requirements}</ul>
            {!requirements.length && <p className="mt-3 text-mute">Send logos, photos, text or anything else the project needs.</p>}
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel title="Messages"><Thread messages={(msgs.data ?? []) as Message[]} projectId={id} mine="client" send={sendMessage} /></Panel>
          <Panel title="Request a change">
            <Form action={requestRevision} hidden={{ project_id: id }} submit="Send request" clear>
              <Field name="title" label="What should change?" />
              <Area name="details" label="Details" rows={3} hint="Say which page or file, and what you would like instead." />
            </Form>
            {revisions.length > 0 && (
              <ul className="mt-6 divide-y divide-line border-t border-line">
                {revisions.map((r) => (
                  <li key={r.id} className="py-4"><p className="flex flex-wrap justify-between gap-x-6"><span className="font-[560] [overflow-wrap:anywhere]">{r.title}</span><Status value={r.status}>{label(revisionStatuses, r.status)}</Status></p><p className="text-mute">{when(r.created_at)}</p>{r.details && <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{r.details}</p>}{r.response && <p className="mt-3 border-s-2 border-gold ps-4 whitespace-pre-wrap [overflow-wrap:anywhere]">{r.response}</p>}</li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </Page>
  );
}
