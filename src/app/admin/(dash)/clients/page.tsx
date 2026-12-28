import Link from "next/link";
import { NewClient } from "@/components/admin/editors";
import { Empty, LoadError, Page, Panel, Table } from "@/components/dash/ui";
import { requireStaff } from "@/lib/auth";
import { day } from "@/lib/format";
import { userClient } from "@/lib/supabase/server";
import type { Client } from "@/lib/types";

export const metadata = { title: "Clients" };

export default async function Clients({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireStaff();
  const { q = "" } = await searchParams;
  const db = await userClient();
  const [{ data, error }, projects] = await Promise.all([db.from("clients").select("*").order("created_at", { ascending: false }).limit(500), db.from("projects").select("client_id")]);
  const word = String(q).trim().toLowerCase();
  const all = (data ?? []) as Client[];
  const rows = word ? all.filter((c) => [c.name, c.business_name, c.email, c.phone].some((v) => v.toLowerCase().includes(word))) : all;
  const count = (id: string) => (projects.data ?? []).filter((p) => p.client_id === id).length;
  return (
    <Page title="Clients" actions={<NewClient />}>
      <LoadError error={error} />
      {(all.length > 5 || word) && (
        <form className="mb-6 flex max-w-md gap-3" role="search"><input name="q" type="search" defaultValue={q} aria-label="Search clients" placeholder="Name, business, email or phone" className="dfield" /><button className="dbtn">Search</button></form>
      )}
      <Panel>
        {rows.length ? (
          <Table label="Clients" head={["Client", "Email", "Phone", "Projects", "Added"]}>
            {rows.map((c) => (
              <tr key={c.id}>
                <td><Link className="font-[560] hover:text-gold" href={`/admin/clients/${c.id}`}>{c.business_name || c.name}</Link>{c.business_name && <span className="block text-mute">{c.name}</span>}</td>
                <td>{c.email}</td><td className="whitespace-nowrap">{c.phone}</td><td className="tnum">{count(c.id)}</td><td className="whitespace-nowrap">{day(c.created_at)}</td>
              </tr>
            ))}
          </Table>
        ) : !error && <Empty>{word ? "No client matches that." : "No clients yet. Turning a lead into a project adds its client here."}</Empty>}
      </Panel>
    </Page>
  );
}
