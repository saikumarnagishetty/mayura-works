import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EnquiryForm } from "@/components/site/EnquiryForm";
import { Footer } from "@/components/site/Footer";
import { ServiceFeather } from "@/components/site/ServiceFeather";
import { serviceBySlug, services } from "@/content/services";
import { siteUrl } from "@/lib/env";
import { jsonLd } from "@/lib/seo";
import { getSite } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => services.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const service = serviceBySlug((await params).slug);
  if (!service) return {};
  const description = `${service.line} ${service.benefits[0].text}`;
  return {
    title: service.name,
    description,
    alternates: { canonical: `/services/${service.slug}` },
    openGraph: { type: "website", url: `/services/${service.slug}`, title: `${service.name} by MAYURA WORKS`, description, images: ["/og.jpg"] },
  };
}

export default async function ServicePage({ params }: Props) {
  const service = serviceBySlug((await params).slug);
  if (!service) notFound();
  const { content } = await getSite();
  const next = services[(services.indexOf(service) + 1) % services.length];
  const url = `${siteUrl}/services/${service.slug}`;
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Service", "@id": `${url}#service`, name: service.name, description: service.description.join(" "), url, areaServed: "IN", provider: { "@id": `${siteUrl}/#organization` } },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
        { "@type": "ListItem", position: 2, name: "Services", item: `${siteUrl}/services` },
        { "@type": "ListItem", position: 3, name: service.name, item: url },
      ] },
    ],
  };

  return (
    <div id="top" style={{ "--hue": service.hue } as React.CSSProperties}>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(ld)} />
      <main id="main">
        <section className="service-hero relative overflow-clip">
          <div className="wrap grid min-h-svh items-center gap-8 pt-28 pb-16 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <div>
              <Link href="/services" className="text-link inline-block py-1">All services</Link>
              <h1 className="display display-lg mt-6">{service.name}</h1>
              <p className="display display-sm mt-6 max-w-[30ch] text-gold">{service.line}</p>
              <div className="lede mt-8 max-w-[38rem] space-y-4">{service.description.map((p) => <p key={p}>{p}</p>)}</div>
              <a href="#quote" className="btn btn-gold mt-10">Request a Quote</a>
            </div>
            <div className="h-[62svh] lg:h-[88svh]"><ServiceFeather hue={service.hue} /></div>
          </div>
        </section>

        <section aria-labelledby="benefits" className="py-24 md:py-32">
          <div className="wrap grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <h2 id="benefits" className="display display-lg max-w-[9ch]">What changes for you</h2>
            <dl className="shaft-list space-y-12 pl-10">
              {service.benefits.map((b) => (
                <div key={b.title}>
                  <dt className="display display-md">{b.title}</dt>
                  <dd className="lede mt-3 max-w-[44ch]">{b.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="bg-ink-2 py-24 md:py-32">
          <div className="wrap grid gap-20 lg:grid-cols-2 lg:gap-24">
            <div>
              <h2 className="display display-md">Where it fits</h2>
              <ul className="mt-8 divide-y divide-line">
                {service.useCases.map((u) => <li key={u} className="lede py-4">{u}</li>)}
              </ul>
            </div>
            <div>
              <h2 className="display display-md">What you receive</h2>
              <ul className="mt-8 grid gap-x-8 sm:grid-cols-2">
                {service.deliverables.map((d) => (
                  <li key={d} className="flex gap-3 py-3">
                    <svg viewBox="0 0 16 16" className="mt-1.5 h-4 w-4 shrink-0" fill="none" aria-hidden><path d="M2 9.2C4 10 5.4 11.4 6.2 13.4 7.6 8.6 10 5 14 2.6" stroke="#D4AF37" strokeWidth="1.6" strokeLinecap="round" /></svg>
                    {d}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="quote" aria-labelledby="quote-title" className="scroll-mt-20 py-24 md:py-36">
          <div className="wrap grid gap-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-24">
            <div>
              <h2 id="quote-title" className="display display-lg">Request a quote</h2>
              <p className="lede mt-6 max-w-[34ch]">{content.enquiry_intro}</p>
            </div>
            <EnquiryForm service={service.slug} />
          </div>
        </section>

        <Link href={`/services/${next.slug}`} className="group block border-t border-line py-14 transition-colors hover:bg-ink-2">
          <span className="wrap flex flex-wrap items-baseline gap-x-8 gap-y-2">
            <span className="text-mute">Next service</span>
            <span className="display display-md group-hover:text-gold">{next.name}</span>
          </span>
        </Link>
      </main>
      <Footer content={content} />
    </div>
  );
}
