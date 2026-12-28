import Link from "next/link";
import { notFound } from "next/navigation";
import { setStatus } from "@/app/admin/actions";
import { Delete, Facts } from "@/components/admin/bits";
import { QuickSelect } from "@/components/dash/form";
import { Empty, Page, Panel } from "@/components/dash/ui";
import { requireStaff } from "@/lib/auth";
import { talkTime, when } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import { callStatuses, type Call } from "@/lib/types";

export const metadata = { title: "AI call" };

export default async function CallPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff();
  const { id } = await params;
  const { data } = await (await userClient()).from("calls").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const c = data as Call;
  const tel = `tel:${c.phone.replace(/[^+\d]/g, "")}`;
  return (
    <Page
      title={c.caller_name || "No name given"} back={["/admin/calls", "AI calls"]}
      actions={<>
        {c.phone && <a className="dbtn dbtn-main" href={tel}>Call back</a>}
        {c.lead_id && <Link className="dbtn" href={`/admin/leads/${c.lead_id}`}>Open the lead</Link>}
      </>}
    >
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="What was said">
          {c.transcript.length ? (
            <ol className="space-y-4">
              {c.transcript.map((l, i) => (
                <li key={i} className="grid gap-x-5 sm:grid-cols-[4rem_minmax(0,1fr)]"><span className={l.who === "agent" ? "text-mute" : "text-gold"}>{l.who === "agent" ? "Agent" : "Caller"}</span><p className="max-w-[70ch] [overflow-wrap:anywhere]">{l.text}</p></li>
              ))}
            </ol>
          ) : <Empty>Nothing was said on this call.</Empty>}
          <p className="mt-6 border-t border-line pt-4 text-mute">Written by the AI as it listened, so names and numbers can contain mistakes.</p>
        </Panel>
        <div className="space-y-6">
          <Panel title="Caller">
            <Facts rows={[
              ["Needs", c.need], ["Business", c.business_name], ["Phone", c.phone && <a key="p" className="text-link" href={tel}>{c.phone}</a>], ["Email", c.email && <a key="e" className="text-link" href={`mailto:${c.email}`}>{c.email}</a>],
              ["Call back", c.call_back_time], ["Called", when(c.started_at)], ["Length", talkTime(c.seconds)],
            ]} />
          </Panel>
          <Panel title="Status">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <QuickSelect action={setStatus} hidden={{ what: "call", id }} name="value" label="Status" value={c.status} options={callStatuses} />
              {me.role === "founder" && <Delete table="calls" id={id} to="/admin/calls" what="this call and its transcript" />}
            </div>
          </Panel>
        </div>
      </div>
    </Page>
  );
}
