import { Delete } from "@/components/admin/bits";
import { MeetingEditor } from "@/components/admin/editors";
import { Empty, LoadError, Page, Panel, Tabs } from "@/components/dash/ui";
import { requireStaff } from "@/lib/auth";
import { hourAgo, when } from "@/lib/format";
import { clientOptions, nameIn } from "@/lib/options";
import { userClient } from "@/lib/supabase/server";
import type { Meeting } from "@/lib/types";

export const metadata = { title: "Meetings" };
const isLink = (s: string) => /^https?:\/\//.test(s);

export default async function Meetings({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireStaff();
  const past = (await searchParams).show === "past";
  const db = await userClient();
  const cut = hourAgo();
  const [{ data, error }, clients, l] = await Promise.all([
    past ? db.from("meetings").select("*").lt("starts_at", cut).order("starts_at", { ascending: false }).limit(100) : db.from("meetings").select("*").gte("starts_at", cut).order("starts_at").limit(100),
    clientOptions(), db.from("leads").select("id,title").order("created_at", { ascending: false }).limit(300),
  ]);
  const leads = (l.data ?? []).map((x) => [x.id as string, x.title as string] as const);
  const rows = (data ?? []) as Meeting[];
  return (
    <Page title="Meetings" actions={<MeetingEditor clients={clients} leads={leads} />}>
      <Tabs current={past ? "/admin/meetings?show=past" : "/admin/meetings"} items={[["/admin/meetings", "Coming up"], ["/admin/meetings?show=past", "Past"]]} />
      <LoadError error={error} />
      <Panel>
        <ul className="divide-y divide-line">
          {rows.map((m) => (
            <li key={m.id} className="grid gap-3 py-4 md:grid-cols-[13rem_minmax(0,1fr)_auto]">
              <p><span className="block font-[560]">{when(m.starts_at)}</span><span className="text-mute">{m.duration_minutes} minutes</span></p>
              <div className="min-w-0">
                <p className="font-[560] [overflow-wrap:anywhere]">{m.title}</p>
                <p className="text-mute [overflow-wrap:anywhere]">{[nameIn(clients, m.client_id), nameIn(leads, m.lead_id)].concat(isLink(m.location) ? "" : m.location).filter(Boolean).join(", ")} {isLink(m.location) && <a className="text-link" href={m.location} target="_blank" rel="noopener noreferrer">Join the call</a>}</p>
                {m.agenda && <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{m.agenda}</p>}
              </div>
              <div className="flex items-start gap-2"><MeetingEditor meeting={m} clients={clients} leads={leads} /><Delete table="meetings" id={m.id} what={`“${m.title}”`} /></div>
            </li>
          ))}
        </ul>
        {!rows.length && !error && <Empty>{past ? "No past meetings." : "No meetings coming up."}</Empty>}
      </Panel>
    </Page>
  );
}
