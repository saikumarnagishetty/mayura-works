"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useRef } from "react";
import { concepts } from "@/content/concepts";
import type { PortfolioItem } from "@/lib/site";
import { paintScreen } from "@/three/screens";
import { useStage } from "@/three/stage";

const DemoDialog = dynamic(() => import("./demos/DemoDialog").then((m) => m.DemoDialog), { ssr: false });

/** Without WebGL the same screens are drawn straight onto the page. */
function FlatScreen({ index }: { index: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = paintScreen(concepts[index], getComputedStyle(document.body).fontFamily);
    c.className = "h-auto w-full rounded-xl border border-gold/60";
    box.current?.replaceChildren(c);
  }, [index]);
  return <div ref={box} aria-hidden className="mt-6 max-w-[34rem]" />;
}

/** Scrolls to the middle of a concept's stretch of the section. */
function goTo(i: number) {
  const t = ScrollTrigger.getById("inner-ideas");
  if (!t) return;
  const y = t.start + ((i + 0.3) / (concepts.length - 0.4)) * (t.end - t.start);
  const o = { y: window.scrollY };
  gsap.to(o, { y, duration: 1, ease: "power3.inOut", onUpdate: () => window.scrollTo(0, o.y) });
}

function Work({ title, items }: { title: string; items: PortfolioItem[] }) {
  if (!items.length) return null;
  return (
    <div className="relative bg-deep/85 py-28">
      <div className="wrap">
        <h3 className="display display-lg">{title}</h3>
        <ul className="mt-12 grid gap-x-10 gap-y-16 md:grid-cols-2">
          {items.map((p) => (
            <li key={p.id}>
              {p.cover_url && (
                <div className="relative aspect-[16/10] overflow-hidden rounded-[4px] bg-ink-3">
                  <Image src={p.cover_url} alt="" fill sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" />
                </div>
              )}
              <h4 className="display display-sm mt-5">{p.title}</h4>
              <p className="mt-2 max-w-[52ch] text-ivory/80">
                {p.is_concept ? "Concept project. " : p.client_name ? `For ${p.client_name}. ` : ""}
                {p.summary}
              </p>
              {p.link_url && <a href={p.link_url} target="_blank" rel="noopener" className="text-link mt-3 inline-block py-1">Visit {p.title}</a>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function Ideas({ portfolio }: { portfolio: PortfolioItem[] }) {
  const flat = useStage((s) => s.tier === "static");
  const idea = useStage((s) => s.idea);
  const open = useStage((s) => s.openIdea);
  const setOpen = useStage((s) => s.setOpenIdea);

  return (
    <section id="ideas" aria-labelledby="ideas-title" className="relative">
      <div data-section="ideas" className="tall h-[560svh]">
        <div className="pin flex flex-col justify-end pb-8 md:justify-center md:pt-24 md:pb-10">
          <div aria-hidden className="ideas-shade absolute inset-0 -z-[5]" />
          <div className="wrap">
            <h2 id="ideas-title" className="display display-lg md:text-[clamp(2rem,min(4.4vw,8.4svh),4.6rem)]!">Idea Lab</h2>
            <p className="mt-4 max-w-[27rem] text-ivory/82 max-md:hidden">
              Seven concept projects we designed to show what is possible. They are demonstrations with sample data, not client work.
            </p>
            <div className="mt-6 grid max-w-[27rem] md:mt-[4.5svh]">
              {concepts.map((c, i) => (
                <article key={c.slug} className="idea-panel" data-on={flat || idea === i || undefined} inert={!flat && idea !== i}>
                  <p className="inline-block rounded-[3px] bg-gold px-2 py-0.5 text-[0.92rem] leading-snug font-[600] text-ink">Concept project</p>
                  <h3 className="display display-md mt-3 md:text-[clamp(1.6rem,min(2.5vw,5svh),2.6rem)]!">{c.name}</h3>
                  <p className="mt-3 text-ivory/85">{c.problem} {c.idea}</p>
                  {flat && <FlatScreen index={i} />}
                  <button type="button" className="btn btn-gold mt-5" onClick={() => setOpen(i)}>Try the demo</button>
                </article>
              ))}
            </div>
            {!flat && (
              <ul className="mt-3 flex gap-1.5" aria-label="Choose a concept">
                {concepts.map((c, i) => (
                  <li key={c.slug}>
                    <button type="button" aria-label={c.name} aria-current={idea === i || undefined} onClick={() => goTo(i)} className="group flex h-11 w-9 items-center">
                      <span className="block h-[3px] w-full rounded-full bg-ivory/28 transition-colors group-hover:bg-ivory group-aria-current:bg-gold" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <Work title="Client work" items={portfolio.filter((p) => !p.is_concept)} />
      <Work title="More from the lab" items={portfolio.filter((p) => p.is_concept)} />
      {open !== null && <DemoDialog index={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
