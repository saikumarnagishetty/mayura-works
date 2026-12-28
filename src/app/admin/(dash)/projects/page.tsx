import Link from "next/link";
import { NewProject } from "@/components/admin/editors";
import { Empty, LoadError, Page, Panel, Progress, Status, Table, Tabs } from "@/components/dash/ui";
import { requireStaff } from "@/lib/auth";
import { day, isLate } from "@/lib/format";
import { clientOptions, nameIn, people } from "@/lib/options";
import { userClient } from "@/lib/supabase/server";
import { label, projectStatuses, type Project } from "@/lib/types";

export const metadata = { title: "Projects" };

export default async function Projects({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireStaff();
  const finished = (await searchParams).show === "finished";
  let q = (await userClient()).from("project_overview").select("*").order("deadline", { ascending: true, nullsFirst: false });
  q = finished ? q.in("status", ["completed", "cancelled"]) : q.not("status", "in", "(completed,cancelled)");
  const [{ data, error }, clients, staff] = await Promise.all([q, clientOptions(), people()]);
  const rows = (data ?? []) as Project[];
  return (
    <Page title="Projects" actions={clients.length ? <NewProject clients={clients} people={staff} /> : undefined}>
      <Tabs current={finished ? "/admin/projects?show=finished" : "/admin/projects"} items={[["/admin/projects", "Open"], ["/admin/projects?show=finished", "Finished"]]} />
      <LoadError error={error} />
      <Panel>
        {rows.length ? (
          <Table label="Projects" head={["Project", "Status", "Progress", "Deadline", "Lead founder"]}>
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="min-w-52"><Link className="font-[560] hover:text-gold" href={`/admin/projects/${p.id}`}>{p.name}</Link><span className="block text-mute">{p.client_name}{p.open_revisions ? `, ${p.open_revisions} open ${p.open_revisions === 1 ? "revision" : "revisions"}` : ""}</span></td>
                <td><Status value={p.status}>{label(projectStatuses, p.status)}</Status></td>
                <td className="min-w-40"><Progress value={p.progress} /></td>
                <td className={`whitespace-nowrap ${!finished && isLate(p.deadline) ? "text-alert" : ""}`}>{p.deadline ? day(p.deadline) : "Not set"}</td>
                <td className="whitespace-nowrap">{nameIn(staff, p.owner_id) || "Not set"}</td>
              </tr>
            ))}
          </Table>
        ) : !error && <Empty>{finished ? "No finished projects yet." : clients.length ? "No open projects." : "No projects yet. Add a client first, or turn a lead into a project."}</Empty>}
      </Panel>
    </Page>
  );
}
