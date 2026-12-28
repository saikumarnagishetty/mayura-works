import Link from "next/link";
import { Still } from "@/components/home/Still";
import { services } from "@/content/services";
import { brand, type SiteContent } from "@/content/site";
import { socialLinks } from "@/lib/seo";
import { BackToTop } from "./BackToTop";
import { SectionLink } from "./Nav";

const link = "inline-block py-1 text-ivory/80 transition-colors hover:text-gold";
const sections = [["ideas", "Idea Lab"], ["founders", "Founders"], ["process", "Process"], ["enquiry", "Start a project"]] as const;
const pages = [["/client", "Client login"], ["/privacy", "Privacy policy"], ["/terms", "Terms"]] as const;

export function Footer({ content, scene = false }: { content: SiteContent; scene?: boolean }) {
  const social = socialLinks(content);
  return (
    <footer data-section={scene ? "footer" : undefined} className={`relative flex flex-col justify-end ${scene ? "min-h-svh pt-24" : "border-t border-line bg-ink-2"}`}>
      {scene && <Still name="footer" className="object-right" />}
      {scene && <div aria-hidden className="read-shade absolute inset-0 -z-[5]" />}
      <div className={`wrap relative ${scene ? "pt-10 pb-[5svh]" : "pt-28 pb-16"}`}>
        <p className="display display-lg foil">MAYURA WORKS</p>
        <p className="display display-sm mt-6">{brand.tagline}</p>
        <a href={`mailto:${content.contact_email}`} className="text-link mt-7 inline-block py-1 text-xl">{content.contact_email}</a>
      </div>
      <div className={`wrap relative grid gap-10 pb-14 sm:grid-cols-2 ${scene ? "lg:grid-cols-[2.4fr_1fr_1fr_1fr] lg:pr-[25%]" : "lg:grid-cols-[2.2fr_1fr_1fr_1fr]"}`}>
        <nav aria-label="Services" className="max-sm:order-last">
          <ul className="grid gap-x-8 sm:grid-cols-[repeat(2,max-content)]">
            {services.map((s) => (
              <li key={s.slug}><Link className={link} href={`/services/${s.slug}`}>{s.name}</Link></li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Site">
          <ul>
            {sections.map(([id, label]) => (
              <li key={id}><SectionLink id={id} className={link}>{label}</SectionLink></li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Account and legal">
          <ul>
            {pages.map(([href, label]) => (
              <li key={href}><Link href={href} className={link}>{label}</Link></li>
            ))}
          </ul>
        </nav>
        {social.length > 0 && (
          <nav aria-label="Social media">
            <ul>
              {social.map((s) => (
                <li key={s.label}><a href={s.url} rel="noopener" target="_blank" className={link}>{s.label}</a></li>
              ))}
            </ul>
          </nav>
        )}
      </div>
      <div className="wrap relative flex flex-wrap items-end justify-between gap-6 pb-24">
        <p className="text-mute">© {new Date().getFullYear()} {brand.name}. {brand.secondary}</p>
        <BackToTop />
      </div>
    </footer>
  );
}
