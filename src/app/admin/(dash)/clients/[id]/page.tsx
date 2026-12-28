import Link from "next/link";
import { notFound } from "next/navigation";
import { removeMember, saveClient } from "@/app/admin/actions";
import { Delete, Notes } from "@/components/admin/bits";
import { ClientFields, InviteClient, NewProject } from "@/components/admin/editors";
import { Form } from "@/components/dash/form";
import { Empty, Page, Panel, Progress, Status } from "@/components/dash/ui";
import { requireStaff } from "@/lib/auth";
import { day, inr } from "@/lib/format";
import { clientOptions, people } from "@/lib/options";
import { userClient } from "@/lib/supabase/server";
import { invoiceStates, type Client, type Invoice, type Project } from "@/lib/types";

export const metadata = { title: "Client" };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff();
  const founder = me.role === "founder";
  const { id } = await params;
  const db = await userClient();
  const [{ data }, projects, invoices, members, clients, staff] = await Promise.all([
    db.from("clients").select("*").eq("id", id).maybeSingle(),
    db.from("project_overview").select("*").eq("client_id", id).order("created_at", { ascending: false }),
    founder ? db.from("invoice_overview").select("*").eq("client_id", id).order("issue_date", { ascending: false }) : null,
    db.from("client_members").select("user_id").eq("client_id", id), clientOptions(), people(),
  ]);
  if (!data) notFound();
  const client = data as Client;
  const ids = (members.data ?? []).map((m) => m.user_id as string);
  const { data: logins } = ids.length ? await db.from("profiles").select("id,full_name,email").in("id", ids) : { data: [] };
  return (
    <Page title={client.business_name || client.name} back={["/admin/clients", "Clients"]} actions={<><NewProject clients={clients} people={staff} clientId={id} />{founder && <Link className="dbtn" href="/admin/invoices/new">New invoice</Link>}</>}>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="Projects">
            <ul className="divide-y divide-line">{((projects.data ?? []) as Project[]).map((p) => <li key={p.id} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[minmax(0,1fr)_11rem] sm:items-center"><Link className="font-[560] hover:text-gold" href={`/admin/projects/${p.id}`}>{p.name}<span className="block font-normal text-mute">{p.deadline ? `Due ${day(p.deadline)}` : "No deadline"}</span></Link><Progress value={p.progress} /></li>)}</ul>
            {!projects.data?.length && <Empty>No projects yet.</Empty>}
          </Panel>
          {founder && (
            <Panel title="Invoices">
              <ul className="divide-y divide-line">{((invoices?.data ?? []) as Invoice[]).map((i) => <li key={i.id}><Link className="flex flex-wrap justify-between gap-x-6 py-3 hover:text-gold" href={`/admin/invoices/${i.id}`}><span>{i.number} <span className="text-mute">{day(i.issue_date)}</span></span><span className="flex gap-6"><Status value={i.state}>{invoiceStates[i.state]}</Status><span className="tnum">{inr(i.total)}</span></span></Link></li>)}</ul>
              {!invoices?.data?.length && <Empty>No invoices yet.</Empty>}
            </Panel>
          )}
          <Notes type="client" id={id} />
        </div>
        <div className="space-y-6">
          <Panel title="Portal access" action={founder ? <InviteClient client={client} /> : undefined}>
            <ul className="divide-y divide-line">
              {(logins ?? []).map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="min-w-0"><span className="block font-[560]">{p.full_name || p.email}</span><span className="text-mute [overflow-wrap:anywhere]">{p.email}</span></span>
                  {founder && <Form action={removeMember} hidden={{ client_id: id, user_id: p.id }} submit="Remove access" confirm={`Remove portal access for ${p.email}?`} danger className="">{null}</Form>}</li>
              ))}
            </ul>
            {!logins?.length && <Empty>{founder ? "Nobody from this client can sign in yet. Invite them to share progress, files and invoices." : "Nobody from this client can sign in yet. A founder can invite them."}</Empty>}
          </Panel>
          <Panel title="Details">
            <Form action={saveClient} hidden={{ id }}><ClientFields client={client} /></Form>
            {founder && <div className="mt-6 border-t border-line pt-5"><Delete table="clients" id={id} to="/admin/clients" what="this client" label="Delete client" /></div>}
          </Panel>
        </div>
      </div>
    </Page>
  );
}
