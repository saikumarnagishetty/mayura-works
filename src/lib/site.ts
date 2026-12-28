import "server-only";
import { unstable_cache } from "next/cache";
import { founderDefaults, siteDefaults, type Founder, type SiteContent } from "@/content/site";
import { visitorClient } from "./db";

export type PortfolioItem = {
  id: string;
  slug: string;
  title: string;
  is_concept: boolean;
  client_name: string;
  service: string;
  summary: string;
  cover_url: string | null;
  link_url: string | null;
  published: boolean;
  position: number;
};

export const SITE_TAG = "site-content";

/** Copy, founders and portfolio as edited in the dashboard, with the built-in text as a safety net. */
export const getSite = unstable_cache(
  async (): Promise<{ content: SiteContent; founders: Founder[]; portfolio: PortfolioItem[] }> => {
    const fallback = { content: siteDefaults, founders: founderDefaults, portfolio: [] as PortfolioItem[] };
    // while a page is built there may be no database yet
    if (process.env.NEXT_PHASE === "phase-production-build" && !process.env.MAYURA_DB) return fallback;
    const db = await visitorClient();
    const [c, f, p] = await Promise.all([
      db.from("site_content").select("key,value"),
      db.from("founders").select("slug,name,role,bio,photo_url,links,position").order("position"),
      db.from("portfolio_items").select("*").eq("published", true).order("position"),
    ]);
    // a failed read must not be kept as if it were the real text: the last good page stays up instead
    const broken = c.error ?? f.error ?? p.error;
    if (broken) throw new Error(broken.message);
    const content: Record<string, unknown> = { ...siteDefaults };
    for (const row of c.data ?? []) if (row.key in siteDefaults && row.value !== null && row.value !== "") content[row.key] = row.value;
    return {
      content: content as SiteContent,
      founders: f.data?.length ? (f.data as Founder[]) : founderDefaults,
      portfolio: (p.data ?? []) as PortfolioItem[],
    };
  },
  ["site-v1"],
  { tags: [SITE_TAG], revalidate: 86400 },
);
