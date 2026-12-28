import Image from "next/image";
import { Delete } from "@/components/admin/bits";
import { PortfolioEditor } from "@/components/admin/editors";
import { Empty, LoadError, Page, Panel, Status } from "@/components/dash/ui";
import { requireFounder } from "@/lib/auth";
import type { PortfolioItem } from "@/lib/site";
import { userClient } from "@/lib/supabase/server";

export const metadata = { title: "Portfolio" };

export default async function Portfolio() {
  await requireFounder();
  const { data, error } = await (await userClient()).from("portfolio_items").select("*").order("position").order("created_at");
  const rows = (data ?? []) as PortfolioItem[];
  return (
    <Page title="Portfolio" actions={<PortfolioEditor />}>
      <LoadError error={error} />
      <p className="mb-6 max-w-[65ch] text-mute">Published work appears under the Idea Lab on the home page. The seven built-in concepts and their demos are part of the website and are not listed here.</p>
      <Panel>
        <ul className="divide-y divide-line">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-5 py-4">
              <div className="relative aspect-[16/10] w-36 shrink-0 overflow-hidden rounded-md bg-ink-3">{p.cover_url && <Image src={p.cover_url} alt="" fill sizes="144px" className="object-cover" />}</div>
              <div className="min-w-48 flex-1"><p className="font-[560] [overflow-wrap:anywhere]">{p.title}</p><p className="text-mute">{p.is_concept ? "Concept project" : p.client_name}{p.service && `, ${p.service}`}</p><Status value={p.published ? "done" : "draft"}>{p.published ? "On the website" : "Hidden"}</Status></div>
              <div className="flex gap-2"><PortfolioEditor item={p} /><Delete table="portfolio_items" id={p.id} what={`“${p.title}”`} /></div>
            </li>
          ))}
        </ul>
        {!rows.length && !error && <Empty>Nothing added yet. Add finished client work here once the client agrees to show it.</Empty>}
      </Panel>
    </Page>
  );
}
