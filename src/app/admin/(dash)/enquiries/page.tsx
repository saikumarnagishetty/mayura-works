import Link from "next/link";
import { Empty, LoadError, Page, Panel, Status, Table, Tabs } from "@/components/dash/ui";
import { requireStaff } from "@/lib/auth";
import { when } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import { enquiryStatuses, label, type Enquiry } from "@/lib/types";

export const metadata = { title: "Enquiries" };

export default async function Enquiries({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireStaff();
  const { status } = await searchParams;
  const known = enquiryStatuses.some(([v]) => v === status) ? status : undefined;
  let q = (await userClient()).from("enquiries").select("*").order("created_at", { ascending: false }).limit(200);
  q = known ? q.eq("status", known) : q.neq("status", "spam");
  const { data, error } = await q;
  const rows = (data ?? []) as Enquiry[];
  return (
    <Page title="Enquiries">
      <Tabs current={known ? `/admin/enquiries?status=${known}` : "/admin/enquiries"} items={[["/admin/enquiries", "All"], ...enquiryStatuses.map(([v, l]) => [`/admin/enquiries?status=${v}`, l] as const)]} />
      <LoadError error={error} />
      <Panel>
        {rows.length ? (
          <Table label="Enquiries" head={["From", "Needs", "Budget", "Received", "Status"]}>
            {rows.map((e) => (
              <tr key={e.id}>
                <td><Link className="font-[560] hover:text-gold" href={`/admin/enquiries/${e.id}`}>{e.full_name}</Link>{e.business_name && <span className="block text-mute">{e.business_name}</span>}</td>
                <td className="min-w-48">{e.services.join(", ")}</td>
                <td className="whitespace-nowrap">{e.budget_range}</td>
                <td className="whitespace-nowrap">{when(e.created_at)}</td>
                <td><Status value={e.status}>{label(enquiryStatuses, e.status)}</Status>{e.notify_error && <span className="block text-alert">Email not sent</span>}</td>
              </tr>
            ))}
          </Table>
        ) : !error && <Empty>{known ? "Nothing here." : "No enquiries yet. They arrive here from the form on the website."}</Empty>}
      </Panel>
    </Page>
  );
}
