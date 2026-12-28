import { day, inr } from "@/lib/format";
import type { Client, Invoice, InvoiceItem } from "@/lib/types";
import { Table } from "./ui";

/** An invoice as the client reads it. Used in both dashboards. */
export function InvoiceSheet({ invoice, items, client }: { invoice: Invoice; items: InvoiceItem[]; client?: Client | null }) {
  const sums: [string, string][] = [["Subtotal", inr(invoice.subtotal)], ...(Number(invoice.gst_rate) ? [[`GST at ${Number(invoice.gst_rate)}%`, inr(invoice.gst)] as [string, string]] : []), ["Total", inr(invoice.total)], ...(Number(invoice.paid) ? ([["Paid", inr(invoice.paid)], ["Balance", inr(invoice.balance)]] as [string, string][]) : [])];
  return (
    <>
      <div className="mb-6 flex flex-wrap justify-between gap-6">
        <div>
          <p className="text-mute">Billed to</p><p className="font-[560]">{client?.business_name || client?.name || invoice.client_name}</p>
          {client?.address && <p className="whitespace-pre-wrap">{client.address}</p>}{client?.gstin && <p>GSTIN {client.gstin}</p>}
        </div>
        <dl className="grid grid-cols-[auto_auto] content-start gap-x-6"><dt className="text-mute">Date</dt><dd>{day(invoice.issue_date)}</dd><dt className="text-mute">Due</dt><dd>{day(invoice.due_date)}</dd>{invoice.project_name && <><dt className="text-mute">Project</dt><dd>{invoice.project_name}</dd></>}</dl>
      </div>
      <Table label="Invoice lines" head={["Description", ">Quantity", ">Price", ">Amount"]}>
        {items.map((x) => <tr key={x.id}><td className="min-w-48 [overflow-wrap:anywhere]">{x.description}</td><td className="tnum text-end">{Number(x.quantity)}</td><td className="tnum text-end">{inr(x.unit_price)}</td><td className="tnum text-end">{inr(Number(x.quantity) * Number(x.unit_price))}</td></tr>)}
      </Table>
      <dl className="tnum ms-auto mt-4 w-full max-w-xs space-y-1 border-t border-line pt-4">{sums.map(([k, v]) => <div key={k} className={`flex justify-between ${k === "Total" ? "text-[1.2rem] font-[600]" : ""}`}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {invoice.notes && <p className="mt-6 max-w-[65ch] border-t border-line pt-5 whitespace-pre-wrap [overflow-wrap:anywhere]">{invoice.notes}</p>}
    </>
  );
}
