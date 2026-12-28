import Link from "next/link";
import { notFound } from "next/navigation";
import { saveLead } from "@/app/admin/actions";
import { Delete, Notes } from "@/components/admin/bits";
import { ConvertLead, LeadFields, MeetingEditor } from "@/components/admin/editors";
import { Form } from "@/components/dash/form";
import { Empty, Page, Panel } from "@/components/dash/ui";
import { requireStaff } from "@/lib/auth";
import { when } from "@/lib/format";
import { clientOptions, people } from "@/lib/options";
import { userClient } from "@/lib/supabase/server";
import type { Lead, Meeting } from "@/lib/types";

export const metadata = { title: "Lead" };

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const db = await userClient();
  const [{ data }, staff, clients, meetings, project] = await Promise.all([
    db.from("leads").select("*").eq("id", id).maybeSingle(), people(), clientOptions(),
    db.from("meetings").select("*").eq("lead_id", id).order("starts_at", { ascending: false }),
    db.from("projects").select("id,name").eq("lead_id", id).maybeSingle(),
  ]);
  if (!data) notFound();
  const lead = data as Lead;
  return (
    <Page
      title={lead.title} back={["/admin/pipeline", "Pipeline"]}
      actions={<>
        {project.data ? <Link className="dbtn dbtn-main" href={`/admin/projects/${project.data.id}`}>Open the project</Link> : <ConvertLead lead={lead} />}
        {lead.enquiry_id && <Link className="dbtn" href={`/admin/enquiries/${lead.enquiry_id}`}>Open the enquiry</Link>}
      </>}
    >
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Details">
          <Form action={saveLead} hidden={{ id }}><LeadFields lead={lead} people={staff} /></Form>
          <div className="mt-6 border-t border-line pt-5"><Delete table="leads" id={id} to="/admin/pipeline" what="this lead" label="Delete lead" /></div>
        </Panel>
        <div className="space-y-6">
          <Panel title="Meetings" action={<MeetingEditor clients={clients} leads={[[id, lead.title]]} leadId={id} />}>
            <ul className="divide-y divide-line">{((meetings.data ?? []) as Meeting[]).map((m) => <li key={m.id} className="py-3"><p className="font-[560]">{m.title}</p><p className="text-mute">{when(m.starts_at)}</p></li>)}</ul>
            {!meetings.data?.length && <Empty>No meetings with this lead.</Empty>}
          </Panel>
          <Notes type="lead" id={id} />
        </div>
      </div>
    </Page>
  );
}
