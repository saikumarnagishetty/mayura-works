import { SectionLink } from "@/components/site/Nav";
import type { SiteContent } from "@/content/site";
import { Still } from "./Still";

export function Hero({ content }: { content: SiteContent }) {
  return (
    <section data-section="hero" aria-label="Introduction" className="relative flex min-h-svh flex-col justify-end md:justify-center">
      <Still name="hero" className="object-right" />
      <div aria-hidden className="hero-shade absolute inset-0 -z-[5]" />
      <div className="behind-intro wrap relative pt-28 pb-28 md:pb-20">
        <h1>
          <span className="display display-xl foil block">MAYURA<br />WORKS.</span>
          <span className="display display-md mt-7 block">Three Minds.<br />Infinite Possibilities.</span>
        </h1>
        <p className="lede mt-7 max-w-[30rem]">{content.hero_intro}</p>
        <div className="mt-9 flex flex-wrap gap-4">
          <SectionLink id="ideas" className="btn btn-gold">Explore Our Work</SectionLink>
          <SectionLink id="enquiry" className="btn btn-line">Start a Project</SectionLink>
        </div>
      </div>
      <a href="#about" className="behind-intro absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 px-4 pt-2 text-[0.98rem] text-ivory/75 hover:text-gold md:bottom-6">
        Scroll
        <span aria-hidden className="scroll-shaft block h-8 w-px md:h-14" />
      </a>
    </section>
  );
}

export function About({ content }: { content: SiteContent }) {
  return (
    <section id="about" aria-labelledby="about-title" className="relative">
      <div data-section="about" className="tall h-[360svh]">
        <div className="pin flex items-end">
          <Still name="about" />
          <div aria-hidden className="about-shade absolute inset-0 -z-[5]" />
          <h2 id="about-title" className="wrap grid gap-y-1 pb-[9svh]">
            {content.about_lines.map((line, i) => (
              <span key={line} className="about-line display display-lg" style={{ "--i": i } as React.CSSProperties}>{line} </span>
            ))}
          </h2>
        </div>
      </div>
      <div className="relative bg-linear-to-b from-transparent via-deep/88 via-25% to-deep/72 pt-40 pb-40">
        <div className="wrap grid gap-16 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-24">
          <p className="display display-md max-w-[24ch] leading-[1.18]! lg:sticky lg:top-32 lg:self-start">{content.about_story}</p>
          <dl className="shaft-list space-y-14 pl-10">
            {content.about_pillars.map((p) => (
              <div key={p.title} className="relative">
                <dt className="display display-md">{p.title}</dt>
                <dd className="lede mt-3 max-w-[34ch]">{p.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
