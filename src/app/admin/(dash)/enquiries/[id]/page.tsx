import Link from "next/link";
import { notFound } from "next/navigation";
import { setStatus } from "@/app/admin/actions";
import { Delete, Facts, Notes } from "@/components/admin/bits";
import { QuickSelect } from "@/components/dash/form";
import { Page, Panel } from "@/components/dash/ui";
import { requireStaff } from "@/lib/auth";
import { day, size, when } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import { enquiryStatuses, type Enquiry, type EnquiryFile } from "@/lib/types";

export const metadata = { title: "Enquiry" };

export default async function EnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff();
  const { id } = await params;
  const db = await userClient();
  const [{ data }, files, lead] = await Promise.all([
    db.from("enquiries").select("*").eq("id", id).maybeSingle(),
    db.from("enquiry_files").select("*").eq("enquiry_id", id),
    db.from("leads").select("id").eq("enquiry_id", id).maybeSingle(),
  ]);
  if (!data) notFound();
  const e = data as Enquiry;
  return (
    <Page
      title={e.business_name || e.full_name} back={["/admin/enquiries", "Enquiries"]}
      actions={<>
        <a className="dbtn dbtn-main" href={`mailto:${e.email}?subject=${encodeURIComponent("Your enquiry to MAYURA WORKS")}`}>Reply by email</a>
        {lead.data && <Link className="dbtn" href={`/admin/leads/${lead.data.id}`}>Open the lead</Link>}
      </>}
    >
      {e.notify_error && <p role="alert" className="mb-6 rounded-lg border border-alert/50 px-4 py-3 text-alert">The notification email for this enquiry did not go out: {e.notify_error}</p>}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="What they need">
            <p className="max-w-[70ch] whitespace-pre-wrap [overflow-wrap:anywhere]">{e.description}</p>
            <div className="mt-6 border-t border-line pt-5">
              <Facts rows={[
                ["Name", e.full_name], ["Business", e.business_name], ["Email", <a key="e" className="text-link" href={`mailto:${e.email}`}>{e.email}</a>], ["Phone", <a key="p" className="text-link" href={`tel:${e.phone.replace(/[^+\d]/g, "")}`}>{e.phone}</a>],
                ["Services", e.services.join(", ")], ["Budget", e.budget_range], ["Deadline", e.deadline ? day(e.deadline) : "Flexible"], ["Received", when(e.created_at)],
              ]} />
            </div>
          </Panel>
          {Boolean(files.data?.length) && (
            <Panel title="Attachments">
              <ul className="divide-y divide-line">{((files.data ?? []) as EnquiryFile[]).map((f) => <li key={f.id}><a className="flex justify-between gap-4 py-3 hover:text-gold" href={`/api/enquiry-files/${f.id}`}><span className="[overflow-wrap:anywhere]">{f.name}</span><span className="shrink-0 text-mute">{size(f.size_bytes)}</span></a></li>)}</ul>
            </Panel>
          )}
        </div>
        <div className="space-y-6">
          <Panel title="Status">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <QuickSelect action={setStatus} hidden={{ what: "enquiry", id }} name="value" label="Status" value={e.status} options={enquiryStatuses} />
              {me.role === "founder" && <Delete table="enquiries" id={id} to="/admin/enquiries" what="this enquiry and its attachments" />}
            </div>
          </Panel>
          <Notes type="enquiry" id={id} />
        </div>
      </div>
    </Page>
  );
}
