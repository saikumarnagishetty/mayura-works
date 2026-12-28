import { InvoiceSheet } from "@/components/dash/InvoiceSheet";
import { Empty, LoadError, Page, Status } from "@/components/dash/ui";
import { requireClient } from "@/lib/auth";
import { day, inr } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import { invoiceStates, type Client, type Invoice, type InvoiceItem, type Payment } from "@/lib/types";

export const metadata = { title: "Invoices" };

export default async function ClientInvoices() {
  await requireClient();
  const db = await userClient();
  const [inv, items, payments, clients] = await Promise.all([
    db.from("invoice_overview").select("*").order("issue_date", { ascending: false }), db.from("invoice_items").select("*").order("position"),
    db.from("payments").select("*").order("paid_on"), db.from("clients").select("*"),
  ]);
  const rows = (inv.data ?? []) as Invoice[];
  return (
    <Page title="Invoices">
      <LoadError error={inv.error ?? items.error ?? payments.error} />
      <ul className="max-w-4xl space-y-4">
        {rows.map((i, n) => {
          const paid = ((payments.data ?? []) as Payment[]).filter((x) => x.invoice_id === i.id);
          return (
            <li key={i.id}>
              <details className="panel p-0!" open={n === 0}>
                <summary className="flex list-none flex-wrap items-center justify-between gap-x-8 gap-y-2 px-5 py-4 [&::-webkit-details-marker]:hidden"><span className="font-[560]">{i.number}<span className="block font-normal text-mute">{i.project_name ?? "MAYURA WORKS"}, due {day(i.due_date)}</span></span><span className="flex items-center gap-8"><Status value={i.state}>{invoiceStates[i.state]}</Status><span className="tnum text-[1.2rem]">{inr(i.total)}</span></span></summary>
                <div className="border-t border-line p-5">
                  <InvoiceSheet invoice={i} items={((items.data ?? []) as InvoiceItem[]).filter((x) => x.invoice_id === i.id)} client={((clients.data ?? []) as Client[]).find((c) => c.id === i.client_id)} />
                  {paid.length > 0 && <div className="mt-6 border-t border-line pt-5"><h2 className="font-[600]">Payments received</h2><ul className="mt-2">{paid.map((x) => <li key={x.id} className="tnum flex justify-between gap-6 py-1"><span>{day(x.paid_on)}, {x.method}</span><span>{inr(x.amount)}</span></li>)}</ul></div>}
                  <a className="dbtn mt-6" href={`/api/invoices/${i.id}`}>Download PDF</a>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
      {!rows.length && !inv.error && <div className="panel"><Empty>No invoices yet.</Empty></div>}
    </Page>
  );
}
