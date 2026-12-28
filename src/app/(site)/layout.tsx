import { CallAgent } from "@/components/site/CallAgent";
import { Nav } from "@/components/site/Nav";
import { SmoothScroll } from "@/components/site/SmoothScroll";
import { hasDatabase } from "@/lib/env";
import { jsonLd, organizationJsonLd } from "@/lib/seo";
import { getSite } from "@/lib/site";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { content } = await getSite();
  const agent = content.agent_on === "yes" && hasDatabase && Boolean(process.env.GEMINI_API_KEY);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(organizationJsonLd(content))} />
      <Nav />
      <SmoothScroll />
      {children}
      {agent && <CallAgent />}
    </>
  );
}
