import Link from "next/link";
import { InvoiceEditor } from "@/components/admin/InvoiceEditor";
import { Page, Panel } from "@/components/dash/ui";
import { requireFounder } from "@/lib/auth";
import { clientOptions, projectOptions } from "@/lib/options";

export const metadata = { title: "New invoice" };

export default async function NewInvoice({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  await requireFounder();
  const { project } = await searchParams;
  const [clients, projects] = await Promise.all([clientOptions(), projectOptions()]);
  return (
    <Page title="New invoice" back={["/admin/invoices", "Invoices"]}>
      <Panel>
        {clients.length ? <InvoiceEditor clients={clients} projects={projects} projectId={project} /> : <p>Add a client before you make an invoice. <Link className="text-link" href="/admin/clients">Go to clients</Link></p>}
      </Panel>
    </Page>
  );
}
