import Link from "next/link";
import { RevenueBars, type MonthRow } from "@/components/admin/RevenueBars";
import { Empty, LoadError, Page, Panel, Status, Table } from "@/components/dash/ui";
import { requireFounder } from "@/lib/auth";
import { day, inr, today } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import { invoiceStates, type Invoice } from "@/lib/types";

export const metadata = { title: "Revenue" };

/** The last twelve months in order, with zero where nothing came in. */
function year(rows: { month: string; received: number; payments: number }[]): MonthRow[] {
  const [y, m] = today().split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const key = new Date(Date.UTC(y, m - 12 + i, 1)).toISOString().slice(0, 10);
    const hit = rows.find((r) => r.month === key);
    return { month: key, received: Number(hit?.received ?? 0), payments: hit?.payments ?? 0 };
  });
}

export default async function Revenue() {
  await requireFounder();
  const db = await userClient();
  const [months, open] = await Promise.all([db.from("revenue_by_month").select("*"), db.from("invoice_overview").select("*").in("state", ["due", "part_paid", "overdue"]).order("due_date")]);
  const all = (months.data ?? []) as MonthRow[], rows = year(all), pending = (open.data ?? []) as Invoice[];
  const [y, m] = today().split("-").map(Number);
  const fy = `${m >= 4 ? y : y - 1}-04-01`;
  const sum = (list: { received: number }[]) => list.reduce((n, r) => n + Number(r.received), 0);
  const owed = (list: Invoice[]) => list.reduce((n, i) => n + Number(i.balance), 0);
  const late = pending.filter((i) => i.state === "overdue");
  const figures = [["This month", inr(rows[11].received)], ["This financial year", inr(sum(all.filter((r) => r.month >= fy)))], ["Waiting for payment", inr(owed(pending))], ["Overdue", inr(owed(late))]];
  return (
    <Page title="Revenue">
      <LoadError error={months.error ?? open.error} />
      <dl className="panel mb-6 grid grid-cols-2 gap-px overflow-hidden bg-line! p-0! lg:grid-cols-4">
        {figures.map(([k, v]) => <div key={k} className="bg-ink-2 px-5 py-4"><dt className="text-mute">{k}</dt><dd className="tnum mt-1 text-[1.7rem] leading-tight">{v}</dd></div>)}
      </dl>
      <div className="space-y-6">
        <Panel title="Money received, last 12 months">{sum(rows) ? <RevenueBars rows={rows} /> : !months.error && <Empty>No payments recorded in the last 12 months. Record a payment on an invoice and it shows here.</Empty>}</Panel>
        <Panel title="Waiting for payment">
          {pending.length ? (
            <Table label="Invoices waiting for payment" head={["Client", "Invoice", "Due", "Status", ">Balance"]}>
              {pending.map((i) => <tr key={i.id}><td className="min-w-40 font-[560]">{i.client_name}</td><td className="whitespace-nowrap"><Link className="text-link" href={`/admin/invoices/${i.id}`}>{i.number}</Link></td><td className="whitespace-nowrap">{day(i.due_date)}</td><td><Status value={i.state}>{invoiceStates[i.state]}</Status></td><td className="tnum text-end">{inr(i.balance)}</td></tr>)}
            </Table>
          ) : !open.error && <Empty>Nobody owes you anything right now.</Empty>}
        </Panel>
      </div>
    </Page>
  );
}
