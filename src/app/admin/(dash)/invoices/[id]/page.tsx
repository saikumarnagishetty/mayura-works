import { notFound } from "next/navigation";
import { sendInvoice, voidInvoice } from "@/app/admin/actions";
import { Delete } from "@/components/admin/bits";
import { PaymentEditor } from "@/components/admin/editors";
import { InvoiceEditor } from "@/components/admin/InvoiceEditor";
import { Form } from "@/components/dash/form";
import { InvoiceSheet } from "@/components/dash/InvoiceSheet";
import { Empty, Page, Panel, Status } from "@/components/dash/ui";
import { requireFounder } from "@/lib/auth";
import { day, inr } from "@/lib/format";
import { clientOptions, projectOptions } from "@/lib/options";
import { userClient } from "@/lib/supabase/server";
import { invoiceStates, type Client, type Invoice, type InvoiceItem, type Payment } from "@/lib/types";

export const metadata = { title: "Invoice" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireFounder();
  const { id } = await params;
  const db = await userClient();
  const [{ data }, items, payments] = await Promise.all([
    db.from("invoice_overview").select("*").eq("id", id).maybeSingle(),
    db.from("invoice_items").select("*").eq("invoice_id", id).order("position"),
    db.from("payments").select("*").eq("invoice_id", id).order("paid_on"),
  ]);
  if (!data) notFound();
  const invoice = data as Invoice;
  const draft = invoice.status === "draft";
  const lines = (items.data ?? []) as InvoiceItem[], paid = (payments.data ?? []) as Payment[];
  const [clients, projects, client] = await Promise.all([draft ? clientOptions() : [], draft ? projectOptions() : [], db.from("clients").select("*").eq("id", invoice.client_id).single()]);
  return (
    <Page title={`Invoice ${invoice.number}`} back={["/admin/invoices", "Invoices"]} actions={<><a className="dbtn" href={`/api/invoices/${id}`}>Download PDF</a>{invoice.status === "sent" && Number(invoice.balance) > 0 && <PaymentEditor invoiceId={id} balance={Number(invoice.balance)} />}</>}>
      <p className="mb-6 flex flex-wrap gap-x-6 gap-y-1"><Status value={invoice.state}>{invoiceStates[invoice.state]}</Status><span>{invoice.client_name}</span><span className="tnum">{inr(invoice.total)}</span></p>
      <div className={`grid items-start gap-6 ${draft ? "" : "xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"}`}>
        <Panel>{draft ? <InvoiceEditor invoice={invoice} items={lines} clients={clients} projects={projects} /> : <InvoiceSheet invoice={invoice} items={lines} client={client.data as Client | null} />}</Panel>
        {draft ? (
          <Panel title="Send it">
            <p className="mb-5 max-w-[62ch] text-mute">Save the draft first if you changed it. After sending, the invoice cannot be edited, and the client sees it in their portal.</p>
            <div className="flex flex-wrap gap-4">
              <Form action={sendInvoice} hidden={{ id, email: "yes" }} submit="Send by email" confirm={`Send ${invoice.number} for ${inr(invoice.total)} to ${(client.data as Client | null)?.email || invoice.client_name}?`} className="">{null}</Form>
              <Form action={sendInvoice} hidden={{ id }} submit="Mark as sent, no email" quiet className="">{null}</Form>
              <Delete table="invoices" id={id} to="/admin/invoices" what="this draft" label="Delete draft" />
            </div>
          </Panel>
        ) : (
          <Panel title="Payments">
            <ul className="divide-y divide-line">
              {paid.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-4 py-3"><div><p className="tnum font-[560]">{inr(p.amount)}</p><p className="text-mute">{day(p.paid_on)}, {p.method}{p.reference && `, ${p.reference}`}</p></div><Delete table="payments" id={p.id} what={`the payment of ${inr(p.amount)}`} /></li>
              ))}
            </ul>
            {!paid.length && <Empty>No payments recorded.</Empty>}
            {invoice.status === "sent" && !paid.length && <div className="mt-5 border-t border-line pt-5"><Form action={voidInvoice} hidden={{ id }} submit="Cancel invoice" confirm={`Cancel ${invoice.number}? The number stays on record and the client will see it as cancelled.`} danger className="">{null}</Form></div>}
          </Panel>
        )}
      </div>
    </Page>
  );
}
