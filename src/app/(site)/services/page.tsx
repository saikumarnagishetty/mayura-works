import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/site/Footer";
import { services } from "@/content/services";
import { getSite } from "@/lib/site";

export const metadata: Metadata = {
  title: "Services",
  description: "Websites, AI automation, voice agents, mobile apps, video editing, social media, Meta ads, branding, SEO and custom software from MAYURA WORKS.",
  alternates: { canonical: "/services" },
};

export default async function ServicesPage() {
  const { content } = await getSite();
  return (
    <div id="top">
      <main id="main" className="wrap pt-40 pb-28">
        <h1 className="display display-xl max-w-[9ch]">What we can build for you</h1>
        <ul className="mt-20">
          {services.map((s) => (
            <li key={s.slug} className="border-t border-line last:border-b">
              <Link href={`/services/${s.slug}`} className="group grid gap-x-10 gap-y-2 py-8 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:items-baseline">
                <h2 className="display display-md transition-colors group-hover:text-gold">{s.name}</h2>
                <p className="lede">{s.line}</p>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <Footer content={content} />
    </div>
  );
}
