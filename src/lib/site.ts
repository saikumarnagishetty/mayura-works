import "server-only";
import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { founderDefaults, siteDefaults, type Founder, type SiteContent } from "@/content/site";
import { hasSupabase, supabaseAnonKey, supabaseUrl } from "./env";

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
    if (!hasSupabase) return fallback;
    try {
      const db = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const [c, f, p] = await Promise.all([
        db.from("site_content").select("key,value"),
        db.from("founders").select("slug,name,role,bio,photo_url,links,position").order("position"),
        db.from("portfolio_items").select("*").eq("published", true).order("position"),
      ]);
      const content: Record<string, unknown> = { ...siteDefaults };
      for (const row of c.data ?? []) if (row.key in siteDefaults && row.value !== null && row.value !== "") content[row.key] = row.value;
      return {
        content: content as SiteContent,
        founders: f.data?.length ? (f.data as Founder[]) : founderDefaults,
        portfolio: (p.data ?? []) as PortfolioItem[],
      };
    } catch {
      return fallback;
    }
  },
  ["site-v1"],
  { tags: [SITE_TAG], revalidate: 600 },
);
