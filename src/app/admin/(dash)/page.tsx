import Link from "next/link";
import { setStatus } from "@/app/admin/actions";
import { QuickSelect } from "@/components/dash/form";
import { Empty, LoadError, Page, Panel, Progress, Status } from "@/components/dash/ui";
import { requireStaff } from "@/lib/auth";
import { day, hourAgo, inr, isLate, today, when } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import { invoiceStates, taskStatuses, type Call, type Enquiry, type Invoice, type Meeting, type Project, type Task } from "@/lib/types";

export default async function Overview() {
  const me = await requireStaff();
  const founder = me.role === "founder";
  const db = await userClient();
  const month = `${today().slice(0, 7)}-01`;
  const [enquiries, leads, projects, tasks, late, meetings, invoices, paid, calls] = await Promise.all([
    db.from("enquiries").select("id,full_name,business_name,services,created_at,status,notify_error", { count: "exact" }).eq("status", "new").order("created_at", { ascending: false }).limit(5),
    db.from("leads").select("id", { count: "exact", head: true }).not("stage", "in", "(completed,lost)"),
    db.from("project_overview").select("*", { count: "exact" }).not("status", "in", "(completed,cancelled)").order("deadline", { ascending: true, nullsFirst: false }).limit(6),
    db.from("tasks").select("*").eq("assignee_id", me.id).neq("status", "done").order("due_date", { ascending: true, nullsFirst: false }).limit(7),
    db.from("tasks").select("id", { count: "exact", head: true }).neq("status", "done").lt("due_date", today()),
    db.from("meetings").select("*").gte("starts_at", hourAgo()).order("starts_at").limit(5),
    founder ? db.from("invoice_overview").select("*").in("state", ["due", "part_paid", "overdue"]).order("due_date") : null,
    founder ? db.from("payments").select("amount").gte("paid_on", month) : null,
    db.from("calls").select("id,caller_name,need,started_at").eq("status", "new").neq("caller_name", "").order("started_at", { ascending: false }).limit(5),
  ]);
  const pending = (invoices?.data ?? []) as Invoice[];
  const owed = pending.reduce((n, i) => n + Number(i.balance), 0);
  const received = (paid?.data ?? []).reduce((n, p) => n + Number(p.amount), 0);
  const figures: [string, string, React.ReactNode][] = [
    ["New enquiries", "/admin/enquiries?status=new", enquiries.count ?? 0],
    ["Open leads", "/admin/pipeline", leads.count ?? 0],
    ["Active projects", "/admin/projects", projects.count ?? 0],
    ["Late tasks", "/admin/tasks?who=all", late.count ?? 0],
    ...(founder ? ([["Received this month", "/admin/revenue", inr(received)], ["Waiting for payment", "/admin/invoices", inr(owed)]] as [string, string, React.ReactNode][]) : []),
  ];
  const error = [enquiries, leads, projects, tasks, late, meetings, invoices, paid, calls].find((r) => r?.error)?.error;
  return (
    <Page title={`Hello${me.full_name ? `, ${me.full_name.split(" ")[0]}` : ""}`}>
      <LoadError error={error} />
      <ul className={`panel mb-6 grid grid-cols-2 gap-px overflow-hidden bg-line! p-0! sm:grid-cols-3 ${founder ? "xl:grid-cols-6" : "xl:grid-cols-4"}`}>
        {figures.map(([label, href, value]) => (
          <li key={label} className="bg-ink-2"><Link href={href} className="block h-full px-5 py-4 hover:bg-ink-3"><span className="block text-mute">{label}</span><span className="tnum mt-1 block text-[1.7rem] leading-tight">{value}</span></Link></li>
        ))}
      </ul>
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title="New enquiries" action={<Link className="text-link py-1" href="/admin/enquiries">All enquiries</Link>}>
          <ul className="divide-y divide-line">
            {((enquiries.data ?? []) as Enquiry[]).map((e) => (
              <li key={e.id}><Link href={`/admin/enquiries/${e.id}`} className="block py-3 hover:text-gold"><span className="font-[560]">{e.business_name || e.full_name}</span><span className="block text-mute">{e.services.join(", ")}. {when(e.created_at)}</span></Link></li>
            ))}
          </ul>
          {!enquiries.data?.length && <Empty>No new enquiries. They appear here the moment someone sends the form.</Empty>}
        </Panel>
        <Panel title="Callers to ring back" action={<Link className="text-link py-1" href="/admin/calls">All AI calls</Link>}>
          <ul className="divide-y divide-line">
            {((calls.data ?? []) as Call[]).map((c) => (
              <li key={c.id}><Link href={`/admin/calls/${c.id}`} className="block py-3 hover:text-gold"><span className="font-[560]">{c.caller_name}</span><span className="line-clamp-2 text-mute">{c.need} {when(c.started_at)}</span></Link></li>
            ))}
          </ul>
          {!calls.data?.length && <Empty>Nobody is waiting. Callers who leave their number with the AI agent appear here.</Empty>}
        </Panel>
        <Panel title="Your tasks" action={<Link className="text-link py-1" href="/admin/tasks">All tasks</Link>}>
          <ul className="divide-y divide-line">
            {((tasks.data ?? []) as Task[]).map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <div className="min-w-0"><p className="font-[560] [overflow-wrap:anywhere]">{t.title}</p>{t.due_date && <p className={isLate(t.due_date) ? "text-alert" : "text-mute"}>{isLate(t.due_date) ? "Was due" : "Due"} {day(t.due_date)}</p>}</div>
                <QuickSelect action={setStatus} hidden={{ what: "task", id: t.id }} name="value" label={`Status of ${t.title}`} value={t.status} options={taskStatuses} />
              </li>
            ))}
          </ul>
          {!tasks.data?.length && <Empty>Nothing is assigned to you.</Empty>}
        </Panel>
        <Panel title="Next deadlines" action={<Link className="text-link py-1" href="/admin/projects">All projects</Link>}>
          <ul className="divide-y divide-line">
            {((projects.data ?? []) as Project[]).map((p) => (
              <li key={p.id} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[minmax(0,1fr)_11rem] sm:items-center">
                <Link href={`/admin/projects/${p.id}`} className="min-w-0 hover:text-gold"><span className="font-[560]">{p.name}</span><span className={`block ${isLate(p.deadline) ? "text-alert" : "text-mute"}`}>{p.client_name}. {p.deadline ? `${isLate(p.deadline) ? "Was due" : "Due"} ${day(p.deadline)}` : "No deadline"}</span></Link>
                <Progress value={p.progress} />
              </li>
            ))}
          </ul>
          {!projects.data?.length && <Empty>No active projects. Turn a lead into a project to start one.</Empty>}
        </Panel>
        <Panel title="Next meetings" action={<Link className="text-link py-1" href="/admin/meetings">All meetings</Link>}>
          <ul className="divide-y divide-line">
            {((meetings.data ?? []) as Meeting[]).map((m) => <li key={m.id} className="py-3"><p className="font-[560]">{m.title}</p><p className="text-mute">{when(m.starts_at)}, {m.duration_minutes} minutes{m.location && !m.location.startsWith("http") ? `, ${m.location}` : ""}</p></li>)}
          </ul>
          {!meetings.data?.length && <Empty>No meetings coming up.</Empty>}
        </Panel>
        {founder && (
          <Panel title="Waiting for payment" className="xl:col-span-2" action={<Link className="text-link py-1" href="/admin/invoices">All invoices</Link>}>
            <ul className="divide-y divide-line">
              {pending.slice(0, 6).map((i) => (
                <li key={i.id}><Link href={`/admin/invoices/${i.id}`} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3 hover:text-gold"><span><span className="font-[560]">{i.client_name}</span> <span className="text-mute">{i.number}, due {day(i.due_date)}</span></span><span className="flex gap-6"><Status value={i.state}>{invoiceStates[i.state]}</Status><span className="tnum">{inr(i.balance)}</span></span></Link></li>
              ))}
            </ul>
            {!pending.length && <Empty>Nobody owes you anything right now.</Empty>}
          </Panel>
        )}
      </div>
    </Page>
  );
}
