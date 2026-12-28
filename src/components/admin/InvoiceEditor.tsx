"use client";

import { useState } from "react";
import { saveInvoice } from "@/app/admin/actions";
import { Area, Field, Form, FormError, Select } from "@/components/dash/form";
import { inr, today } from "@/lib/format";
import type { Invoice, InvoiceItem } from "@/lib/types";

type Row = { key: number; description: string; quantity: string; unit_price: string };
const num = (s: string) => Number(s.replace(/[,\s₹]/g, "")) || 0;

export function InvoiceEditor({ invoice, items, clients, projects, projectId }: { invoice?: Invoice; items?: InvoiceItem[]; clients: readonly (readonly [string, string])[]; projects: readonly (readonly [string, string, string])[]; projectId?: string }) {
  const start = projects.find(([id]) => id === projectId);
  const [client, setClient] = useState(invoice?.client_id ?? start?.[2] ?? "");
  const [gst, setGst] = useState(String(invoice?.gst_rate ?? 0));
  const [rows, setRows] = useState<Row[]>(() => items?.length ? items.map((x, i) => ({ key: i, description: x.description, quantity: String(x.quantity), unit_price: String(x.unit_price) })) : [{ key: 0, description: "", quantity: "1", unit_price: "" }]);
  const set = (key: number, change: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...change } : x)));
  const subtotal = rows.reduce((n, r) => n + num(r.quantity) * num(r.unit_price), 0);
  const tax = Math.round(subtotal * num(gst)) / 100;
  // an untouched last line is ignored rather than reported as a mistake
  const filled = rows.filter((r, i) => i === 0 || r.description.trim() || r.unit_price.trim());

  return (
    <Form action={saveInvoice} submit={invoice ? "Save draft" : "Create draft"} className="space-y-6" hidden={{ id: invoice?.id, items: JSON.stringify(filled.map((r) => ({ description: r.description, quantity: num(r.quantity), unit_price: r.unit_price.trim() ? num(r.unit_price) : null }))) }}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Select name="client_id" label="Client" options={clients} empty="Choose a client" value={client} onChange={(e) => setClient(e.target.value)} />
        <Select key={client} name="project_id" label="Project" options={projects.filter(([, , c]) => c === client).map(([v, l]) => [v, l] as const)} empty="No project" defaultValue={invoice?.project_id ?? projectId ?? ""} />
        <Field name="issue_date" label="Invoice date" type="date" defaultValue={invoice?.issue_date ?? today()} />
        <Field name="due_date" label="Due date" type="date" defaultValue={invoice?.due_date ?? today(14)} />
      </div>
      <fieldset>
        <legend className="mb-3 text-[1.15rem] font-[600]">Lines</legend>
        <ul className="space-y-3">
          {rows.map((r, i) => (
            <li key={r.key} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 border-b border-line pb-3 sm:grid-cols-[minmax(0,1fr)_6rem_9rem_8rem_auto] sm:border-0 sm:pb-0">
              <label className="max-sm:col-span-3"><span className={i ? "sm:sr-only" : ""}>Description</span><input className="dfield" value={r.description} onChange={(e) => set(r.key, { description: e.target.value })} /></label>
              <label><span className={i ? "sm:sr-only" : ""}>Quantity</span><input className="dfield tnum" inputMode="decimal" value={r.quantity} onChange={(e) => set(r.key, { quantity: e.target.value })} /></label>
              <label><span className={i ? "sm:sr-only" : ""}>Price in ₹</span><input className="dfield tnum" inputMode="decimal" value={r.unit_price} onChange={(e) => set(r.key, { unit_price: e.target.value })} /></label>
              <p className="tnum py-2.5 text-end max-sm:hidden">{inr(num(r.quantity) * num(r.unit_price))}</p>
              <button type="button" className="dbtn" disabled={rows.length === 1} aria-label={`Remove line ${i + 1}`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>Remove</button>
            </li>
          ))}
        </ul>
        <button type="button" className="dbtn mt-4" onClick={() => setRows([...rows, { key: Math.max(...rows.map((r) => r.key)) + 1, description: "", quantity: "1", unit_price: "" }])}>Add a line</button>
        <FormError name="items" />
      </fieldset>
      <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_18rem]">
        <Area name="notes" label="Notes on the invoice" hint="Bank or UPI details, terms, a thank you." defaultValue={invoice?.notes} />
        <div className="space-y-3">
          <Field name="gst_rate" label="GST %" inputMode="decimal" value={gst} onChange={(e) => setGst(e.target.value)} hint="Leave at 0 if you are not registered for GST." />
          <dl className="tnum space-y-1 border-t border-line pt-3">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{inr(subtotal)}</dd></div>
            <div className="flex justify-between"><dt>GST</dt><dd>{inr(tax)}</dd></div>
            <div className="flex justify-between text-[1.2rem] font-[600]"><dt>Total</dt><dd>{inr(subtotal + tax)}</dd></div>
          </dl>
        </div>
      </div>
    </Form>
  );
}
