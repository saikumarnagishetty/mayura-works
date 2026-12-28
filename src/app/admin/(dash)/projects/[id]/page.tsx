import Link from "next/link";
import { notFound } from "next/navigation";
import { answerRevision, deleteFile, recordFile, saveProject, sendMessage, setStatus } from "@/app/admin/actions";
import { Delete, Notes } from "@/components/admin/bits";
import { MilestoneEditor, ProjectFields, TaskEditor } from "@/components/admin/editors";
import { Area, Form, QuickSelect, Select } from "@/components/dash/form";
import { Thread } from "@/components/dash/Thread";
import { Empty, Page, Panel, Progress, Status, Tabs } from "@/components/dash/ui";
import { Uploader } from "@/components/dash/Uploader";
import { requireStaff } from "@/lib/auth";
import { day, isLate, size, when } from "@/lib/format";
import { clientOptions, nameIn, people } from "@/lib/options";
import { userClient } from "@/lib/supabase/server";
import { fileKinds, label, milestoneStatuses, projectStatuses, revisionStatuses, taskStatuses, type Message, type Milestone, type Project, type ProjectFile, type Revision, type Task } from "@/lib/types";

export const metadata = { title: "Project" };

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const me = await requireStaff();
  const { id } = await params;
  const { tab = "work" } = await searchParams;
  const db = await userClient();
  const { data } = await db.from("project_overview").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const project = data as Project;
  const here = `/admin/projects/${id}`;
  const tabs = [["work", "Work"], ["files", "Files"], ["talk", project.open_revisions ? `Messages and revisions (${project.open_revisions})` : "Messages and revisions"], ["notes", "Notes"], ["details", "Details"]] as const;
  return (
    <Page title={project.name} back={["/admin/projects", "Projects"]} actions={me.role === "founder" ? <Link className="dbtn" href={`/admin/invoices/new?project=${id}`}>New invoice</Link> : undefined}>
      <div className="mb-7 grid max-w-3xl items-center gap-x-8 gap-y-3 sm:grid-cols-[auto_auto_minmax(10rem,1fr)]">
        <p><Link className="text-link" href={`/admin/clients/${project.client_id}`}>{project.client_name}</Link></p>
        <Status value={project.status}>{label(projectStatuses, project.status)}{project.deadline ? `, due ${day(project.deadline)}` : ""}</Status>
        <Progress value={project.progress} />
      </div>
      <Tabs current={tab === "work" ? here : `${here}?tab=${tab}`} items={tabs.map(([v, l]) => [v === "work" ? here : `${here}?tab=${v}`, l] as const)} />
      {tab === "files" ? <Files id={id} /> : tab === "talk" ? <Talk id={id} /> : tab === "notes" ? <Notes type="project" id={id} /> : tab === "details" ? <Details project={project} founder={me.role === "founder"} /> : <Work id={id} />}
    </Page>
  );
}

async function Work({ id }: { id: string }) {
  const db = await userClient();
  const [m, t, staff] = await Promise.all([db.from("milestones").select("*").eq("project_id", id).order("position").order("created_at"), db.from("tasks").select("*").eq("project_id", id).order("status").order("due_date", { nullsFirst: false }), people()]);
  const milestones = (m.data ?? []) as Milestone[], tasks = (t.data ?? []) as Task[];
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <Panel title="Milestones" action={<MilestoneEditor projectId={id} position={(milestones.at(-1)?.position ?? 0) + 1} />}>
        <ul className="divide-y divide-line">
          {milestones.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-40 flex-1"><p className="font-[560] [overflow-wrap:anywhere]">{x.title}</p>{x.due_date && <p className={x.status !== "done" && isLate(x.due_date) ? "text-alert" : "text-mute"}>Due {day(x.due_date)}</p>}</div>
              <div className="flex flex-wrap items-center gap-2"><QuickSelect action={setStatus} hidden={{ what: "milestone", id: x.id }} name="value" label={`Status of ${x.title}`} value={x.status} options={milestoneStatuses} /><MilestoneEditor milestone={x} projectId={id} position={x.position} /><Delete table="milestones" id={x.id} what={`“${x.title}”`} /></div>
            </li>
          ))}
        </ul>
        {!milestones.length && <Empty>No milestones yet. The client sees these in their portal, so name them in plain words.</Empty>}
      </Panel>
      <Panel title="Tasks" action={<TaskEditor people={staff} projectId={id} />}>
        <ul className="divide-y divide-line">
          {tasks.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-40 flex-1"><p className={`font-[560] [overflow-wrap:anywhere] ${x.status === "done" ? "text-mute line-through" : ""}`}>{x.title}</p><p className={x.status !== "done" && isLate(x.due_date) ? "text-alert" : "text-mute"}>{[nameIn(staff, x.assignee_id) || "Nobody yet", x.due_date && `due ${day(x.due_date)}`].filter(Boolean).join(", ")}</p></div>
              <div className="flex flex-wrap items-center gap-2"><QuickSelect action={setStatus} hidden={{ what: "task", id: x.id }} name="value" label={`Status of ${x.title}`} value={x.status} options={taskStatuses} /><TaskEditor task={x} people={staff} projectId={id} /><Delete table="tasks" id={x.id} what={`“${x.title}”`} /></div>
            </li>
          ))}
        </ul>
        {!tasks.length && <Empty>No tasks yet. Only founders and the team see these.</Empty>}
      </Panel>
    </div>
  );
}

async function Files({ id }: { id: string }) {
  const { data } = await (await userClient()).from("project_files").select("*").eq("project_id", id).order("created_at", { ascending: false });
  const files = (data ?? []) as ProjectFile[];
  const groups = [["deliverable", "Deliverables", "The client can download these."], ["requirement", "Requirements", "What the client has sent."], ["internal", "Internal", "Only founders and the team."]] as const;
  return (
    <div className="space-y-6">
      <Uploader projectId={id} kinds={fileKinds} record={recordFile} />
      <div className="grid items-start gap-6 xl:grid-cols-3">
        {groups.map(([kind, title, hint]) => {
          const rows = files.filter((f) => f.kind === kind);
          return (
            <Panel key={kind} title={title}>
              <p className="-mt-2 mb-2 text-mute">{hint}</p>
              <ul className="divide-y divide-line">{rows.map((f) => (
                <li key={f.id} className="flex items-start justify-between gap-3 py-3"><div className="min-w-0"><a className="font-[560] [overflow-wrap:anywhere] hover:text-gold" href={`/api/files/${f.id}`}>{f.name}</a><p className="text-mute">{size(f.size_bytes)}, {f.uploaded_by_name}, {day(f.created_at)}</p></div>
                  <Form action={deleteFile} hidden={{ id: f.id }} submit="Delete" confirm={`Delete ${f.name}? This cannot be undone.`} danger className="">{null}</Form></li>
              ))}</ul>
              {!rows.length && <Empty>Nothing here yet.</Empty>}
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

async function Talk({ id }: { id: string }) {
  const db = await userClient();
  const [m, r] = await Promise.all([db.from("messages").select("*").eq("project_id", id).order("created_at").limit(500), db.from("revision_requests").select("*").eq("project_id", id).order("created_at", { ascending: false })]);
  const revisions = (r.data ?? []) as Revision[];
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <Panel title="Messages with the client"><Thread messages={(m.data ?? []) as Message[]} projectId={id} mine="agency" send={sendMessage} /></Panel>
      <Panel title="Revision requests">
        <ul className="divide-y divide-line">
          {revisions.map((x) => (
            <li key={x.id} className="py-4">
              <p className="font-[560] [overflow-wrap:anywhere]">{x.title}</p><p className="text-mute">{x.requested_by_name}, {when(x.created_at)}</p>
              {x.details && <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{x.details}</p>}
              <Form action={answerRevision} hidden={{ id: x.id, project_id: id }} submit="Save reply" quiet className="mt-4 space-y-3">
                <Select name="status" label="Status" options={revisionStatuses} defaultValue={x.status} />
                <Area name="response" label="Reply to the client" rows={2} defaultValue={x.response} />
              </Form>
            </li>
          ))}
        </ul>
        {!revisions.length && <Empty>No revision requests. Clients send these from their portal.</Empty>}
      </Panel>
    </div>
  );
}

async function Details({ project, founder }: { project: Project; founder: boolean }) {
  const [clients, staff] = await Promise.all([clientOptions(), people()]);
  return (
    <Panel className="max-w-3xl">
      <Form action={saveProject} hidden={{ id: project.id }}><ProjectFields project={project} clients={clients} people={staff} /></Form>
      {founder && <div className="mt-6 border-t border-line pt-5"><p className="mb-3 text-mute">Deleting a project also deletes its milestones, tasks, messages and files. Invoices are kept.</p><Delete table="projects" id={project.id} to="/admin/projects" what="this project and its files" label="Delete project" /></div>}
    </Panel>
  );
}
