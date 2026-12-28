import Link from "next/link";
import { setStatus } from "@/app/admin/actions";
import { Delete } from "@/components/admin/bits";
import { TaskEditor } from "@/components/admin/editors";
import { QuickSelect } from "@/components/dash/form";
import { Empty, LoadError, Page, Panel, Status, Table, Tabs } from "@/components/dash/ui";
import { requireStaff } from "@/lib/auth";
import { day, isLate, shortName } from "@/lib/format";
import { nameIn, people, projectOptions } from "@/lib/options";
import { userClient } from "@/lib/supabase/server";
import { label, priorities, taskStatuses, type Task } from "@/lib/types";

export const metadata = { title: "Tasks" };

export default async function Tasks({ searchParams }: { searchParams: Promise<{ who?: string; done?: string }> }) {
  const me = await requireStaff();
  const { who, done } = await searchParams;
  const [staff, projects] = await Promise.all([people(), projectOptions()]);
  const person = who === "all" ? null : staff.some(([v]) => v === who) ? who! : me.id;
  let q = (await userClient()).from("tasks").select("*").order("due_date", { ascending: !done, nullsFirst: false }).limit(300);
  if (person) q = q.eq("assignee_id", person);
  q = done ? q.eq("status", "done") : q.neq("status", "done");
  const { data, error } = await q;
  const rows = (data ?? []) as Task[];
  const at = (w: string | null, d = done) => `/admin/tasks?who=${w ?? "all"}${d ? "&done=1" : ""}`;
  return (
    <Page title="Tasks" actions={<TaskEditor people={staff} projects={projects} me={person ?? undefined} />}>
      <Tabs current={at(person)} items={[[at(null), "Everyone"], ...[...staff].sort((a, b) => Number(b[0] === me.id) - Number(a[0] === me.id)).map(([v]) => [at(v), v === me.id ? "You" : shortName(staff, v)] as const)]} />
      <LoadError error={error} />
      <Panel title={done ? "Finished" : "To do"} action={<Link className="text-link py-1" href={at(person, done ? undefined : "1")}>{done ? "Show open tasks" : "Show finished tasks"}</Link>}>
        {rows.length ? (
          <Table label="Tasks" head={["Task", "Assigned to", "Due", "Priority", "Status", ""]}>
            {rows.map((t) => (
              <tr key={t.id}>
                <td className="min-w-52"><span className="font-[560] [overflow-wrap:anywhere]">{t.title}</span>{t.project_id && <Link className="block text-mute hover:text-gold" href={`/admin/projects/${t.project_id}`}>{nameIn(projects, t.project_id)}</Link>}</td>
                <td className="whitespace-nowrap">{nameIn(staff, t.assignee_id) || "Nobody yet"}</td>
                <td className={`whitespace-nowrap ${!done && isLate(t.due_date) ? "text-alert" : ""}`}>{day(t.due_date)}</td>
                <td>{t.priority !== "normal" && <Status value={t.priority}>{label(priorities, t.priority)}</Status>}</td>
                <td><QuickSelect action={setStatus} hidden={{ what: "task", id: t.id }} name="value" label={`Status of ${t.title}`} value={t.status} options={taskStatuses} /></td>
                <td><div className="flex justify-end gap-2"><TaskEditor task={t} people={staff} projects={projects} /><Delete table="tasks" id={t.id} what={`“${t.title}”`} /></div></td>
              </tr>
            ))}
          </Table>
        ) : !error && <Empty>{done ? "Nothing finished yet." : "Nothing to do here."}</Empty>}
      </Panel>
    </Page>
  );
}
