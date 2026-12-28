import { hasSupabase } from "@/lib/env";
import { invoicePdf } from "@/lib/invoice-pdf";
import { userClient } from "@/lib/supabase/server";
import type { Client, Invoice, InvoiceItem } from "@/lib/types";

/** The invoice as a PDF. A client can only reach their own, and never a draft. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const missing = () => new Response("This invoice is not available to your login.", { status: 404 });
  if (!hasSupabase || !/^[0-9a-f-]{36}$/i.test(id)) return missing();
  const db = await userClient();
  const { data } = await db.from("invoice_overview").select("*").eq("id", id).maybeSingle();
  if (!data) return missing();
  const invoice = data as Invoice;
  const [items, client, email] = await Promise.all([
    db.from("invoice_items").select("*").eq("invoice_id", id).order("position"),
    db.from("clients").select("*").eq("id", invoice.client_id).maybeSingle(),
    db.from("site_content").select("value").eq("key", "contact_email").maybeSingle(),
  ]);
  const pdf = await invoicePdf(invoice, (items.data ?? []) as InvoiceItem[], client.data as Client | null, typeof email.data?.value === "string" ? email.data.value : undefined);
  return new Response(pdf as BodyInit, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${invoice.number}.pdf"`, "Cache-Control": "private, no-store" } });
}
