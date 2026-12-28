import type { Metadata } from "next";
import { Experience } from "@/components/home/Experience";
import { Founders } from "@/components/home/Founders";
import { Ideas } from "@/components/home/Ideas";
import { About, Hero } from "@/components/home/Opening";
import { Process } from "@/components/home/Process";
import { Services } from "@/components/home/Services";
import { EnquiryForm } from "@/components/site/EnquiryForm";
import { Footer } from "@/components/site/Footer";
import { getSite } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const { content, founders, portfolio } = await getSite();
  return (
    <Experience>
      <main id="main">
        <Hero content={content} />
        <About content={content} />
        <Services />
        <Ideas portfolio={portfolio} />
        <Founders founders={founders} />
        <Process />
        <section id="enquiry" data-section="enquiry" aria-labelledby="enquiry-title" className="relative py-36 md:py-44">
          <div aria-hidden className="absolute inset-0 -z-[5] bg-deep/60" />
          <div className="wrap grid gap-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-24">
            <div className="lg:sticky lg:top-32 lg:self-start">
              <h2 id="enquiry-title" className="display display-col">Let&rsquo;s Create Something Extraordinary.</h2>
              <p className="lede mt-7 max-w-[34ch]">{content.enquiry_intro}</p>
              <a href={`mailto:${content.contact_email}`} className="text-link mt-6 inline-block py-1 text-lg">{content.contact_email}</a>
            </div>
            <EnquiryForm />
          </div>
        </section>
      </main>
      <Footer content={content} scene />
    </Experience>
  );
}
