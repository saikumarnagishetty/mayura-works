import Link from "next/link";
import { saveAgent } from "@/app/admin/actions";
import { CallCharts, type CallStat } from "@/components/admin/CallCharts";
import { Area, Form, Select } from "@/components/dash/form";
import { Empty, LoadError, Page, Panel, Status, Table, Tabs } from "@/components/dash/ui";
import { siteDefaults } from "@/content/site";
import { requireStaff } from "@/lib/auth";
import { talkTime, today, when } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import { callStatuses, label, type Call } from "@/lib/types";

export const metadata = { title: "AI calls" };

export default async function Calls({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const me = await requireStaff();
  const { show } = await searchParams;
  const view = show === "details" || show === "done" ? show : "";
  const db = await userClient();
  let q = db.from("calls").select("*").order("started_at", { ascending: false }).limit(200);
  if (view === "done") q = q.eq("status", "done");
  if (view === "details") q = q.eq("status", "new").neq("caller_name", "");
  const days = Array.from({ length: 30 }, (_, i) => today(i - 29));
  const [{ data, error }, stats, settings] = await Promise.all([q, db.from("call_stats").select("*").gte("day", days[0]), me.role === "founder" ? db.from("site_content").select("key,value").in("key", ["agent_on", "agent_notes"]) : null]);
  const rows = (data ?? []) as Call[];
  const agent = { ...siteDefaults, ...Object.fromEntries((settings?.data ?? []).map((r) => [r.key, r.value])) };
  const ready = Boolean(process.env.GEMINI_API_KEY);
  return (
    <Page title="AI calls">
      <LoadError error={error ?? stats.error ?? settings?.error} />
      {!ready && <p role="alert" className="mb-6 rounded-lg border border-alert/50 px-4 py-3 text-alert">The agent is not connected, so the website does not show the call button. Add GEMINI_API_KEY to the website settings and deploy again.</p>}
      {Boolean(stats.data?.length) && <CallCharts stats={stats.data as CallStat[]} days={days} />}
      <Tabs current={view ? `/admin/calls?show=${view}` : "/admin/calls"} items={[["/admin/calls", "All"], ["/admin/calls?show=details", "To call back"], ["/admin/calls?show=done", "Handled"]]} />
      <Panel>
        {rows.length ? (
          <Table label="AI calls" head={["Caller", "Needs", "Length", "Called", "Status"]}>
            {rows.map((c) => (
              <tr key={c.id}>
                <td><Link className="font-[560] hover:text-gold" href={`/admin/calls/${c.id}`}>{c.caller_name || "No name given"}</Link>{(c.phone || c.email) && <span className="block text-mute">{c.phone || c.email}</span>}</td>
                <td className="min-w-56"><span className="line-clamp-2">{c.need || (c.transcript.length ? "Left no details" : "Said nothing")}</span></td>
                <td className="tnum whitespace-nowrap">{talkTime(c.seconds)}</td>
                <td className="whitespace-nowrap">{when(c.started_at)}</td>
                <td><Status value={c.status}>{label(callStatuses, c.status)}</Status></td>
              </tr>
            ))}
          </Table>
        ) : !error && <Empty>{view ? "Nothing here." : "No calls yet. They appear here when a visitor talks to the agent on the website."}</Empty>}
      </Panel>
      {me.role === "founder" && (
        <Panel title="Agent settings" className="mt-6 max-w-3xl">
          <Form action={saveAgent} submit="Save and update the agent">
            <Select name="agent_on" label="Calls on the website" options={[["yes", "On"], ["no", "Off"]]} defaultValue={agent.agent_on} />
            <Area name="agent_notes" label="Extra facts for the agent" rows={6} maxLength={4000} defaultValue={agent.agent_notes} hint="It already knows your services and process. Add offers, opening hours or answers to common questions. It may tell any caller what you write here, so keep private things out." />
          </Form>
        </Panel>
      )}
    </Page>
  );
}
