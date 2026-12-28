import Link from "next/link";
import { Empty, LoadError, Page, Panel, Status, Table, Tabs } from "@/components/dash/ui";
import { requireFounder } from "@/lib/auth";
import { day, inr } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import { invoiceStates, type Invoice } from "@/lib/types";

export const metadata = { title: "Invoices" };
const views = [["", "All"], ["open", "Waiting for payment"], ["paid", "Paid"], ["draft", "Drafts"]] as const;

export default async function Invoices({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireFounder();
  const { show = "" } = await searchParams;
  let q = (await userClient()).from("invoice_overview").select("*").order("issue_date", { ascending: false }).order("number", { ascending: false }).limit(300);
  if (show === "open") q = q.in("state", ["due", "part_paid", "overdue"]);
  if (show === "paid" || show === "draft") q = q.eq("state", show);
  const { data, error } = await q;
  const rows = (data ?? []) as Invoice[];
  return (
    <Page title="Invoices" actions={<Link className="dbtn dbtn-main" href="/admin/invoices/new">New invoice</Link>}>
      <Tabs current={show ? `/admin/invoices?show=${show}` : "/admin/invoices"} items={views.map(([v, l]) => [v ? `/admin/invoices?show=${v}` : "/admin/invoices", l] as const)} />
      <LoadError error={error} />
      <Panel>
        {rows.length ? (
          <Table label="Invoices" head={["Invoice", "Client", "Date", "Due", "Status", ">Total", ">Balance"]}>
            {rows.map((i) => (
              <tr key={i.id}>
                <td className="whitespace-nowrap"><Link className="font-[560] hover:text-gold" href={`/admin/invoices/${i.id}`}>{i.number}</Link></td>
                <td className="min-w-40">{i.client_name}</td><td className="whitespace-nowrap">{day(i.issue_date)}</td><td className="whitespace-nowrap">{day(i.due_date)}</td>
                <td><Status value={i.state}>{invoiceStates[i.state]}</Status></td><td className="tnum text-end">{inr(i.total)}</td><td className="tnum text-end">{i.status === "sent" ? inr(i.balance) : ""}</td>
              </tr>
            ))}
          </Table>
        ) : !error && <Empty>{show ? "Nothing here." : "No invoices yet."}</Empty>}
      </Panel>
    </Page>
  );
}
