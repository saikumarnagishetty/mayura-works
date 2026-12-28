import Link from "next/link";
import { Empty, LoadError, Page, Progress, Status } from "@/components/dash/ui";
import { requireClient } from "@/lib/auth";
import { day, inr } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import { label, projectStatuses, type Invoice, type Project } from "@/lib/types";

export default async function ClientHome() {
  const me = await requireClient();
  const db = await userClient();
  const [p, i] = await Promise.all([db.from("project_overview").select("*").order("created_at", { ascending: false }), db.from("invoice_overview").select("*").in("state", ["due", "part_paid", "overdue"])]);
  const projects = (p.data ?? []) as Project[], open = (i.data ?? []) as Invoice[];
  const owed = open.reduce((n, x) => n + Number(x.balance), 0);
  return (
    <Page title={`Hello${me.full_name ? `, ${me.full_name.split(" ")[0]}` : ""}`}>
      <LoadError error={p.error ?? i.error} />
      {open.length > 0 && (
        <p className="panel mb-6 flex flex-wrap items-center justify-between gap-4 border-gold/45!"><span>{open.length === 1 ? "One invoice is" : `${open.length} invoices are`} waiting for payment, <strong className="tnum font-[600]">{inr(owed)}</strong> in total.</span><Link className="dbtn" href="/client/invoices">See invoices</Link></p>
      )}
      <ul className="grid gap-6 xl:grid-cols-2">
        {projects.map((x) => (
          <li key={x.id} className="panel flex flex-col p-6!">
            <h2 className="display display-sm"><Link className="hover:text-gold" href={`/client/projects/${x.id}`}>{x.name}</Link></h2>
            <p className="mt-2 text-mute">{x.service}</p>
            <div className="mt-6 mb-6"><Progress value={x.progress} /></div>
            <p className="mt-auto flex flex-wrap items-center justify-between gap-3"><Status value={x.status}>{label(projectStatuses, x.status)}</Status><span className="text-mute">{x.milestone_count > 0 && `${x.milestones_done} of ${x.milestone_count} milestones done`}{x.deadline && x.status !== "completed" && `${x.milestone_count ? ", " : ""}due ${day(x.deadline)}`}</span></p>
          </li>
        ))}
      </ul>
      {!projects.length && !p.error && <div className="panel"><Empty>Your project will appear here once the founders open it. If you expected to see it now, email them and they will link it to this login.</Empty></div>}
    </Page>
  );
}
