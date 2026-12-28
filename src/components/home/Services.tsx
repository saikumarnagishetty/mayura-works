"use client";

import Link from "next/link";
import { services } from "@/content/services";
import { useStage } from "@/three/stage";
import { Still } from "./Still";
import { useDive } from "./useDive";

/**
 * The same ten services twice over: as feathers in the scene, and as ordinary links here.
 * Pointing at either one lights up both.
 */
export function Services() {
  const active = useStage((s) => s.service);
  const set = useStage((s) => s.setService);
  const dive = useDive();

  const open = (e: React.MouseEvent, i: number) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    dive(i);
  };

  return (
    <section id="services" data-section="services" aria-labelledby="services-title" className="tall relative lg:h-[190svh]">
      <Still name="services" className="object-right" />
      <div className="pin-lg flex min-h-svh flex-col justify-center pt-[62svh] pb-24 lg:pt-24 lg:pb-6">
        <div aria-hidden className="absolute inset-x-0 top-[38svh] bottom-0 -z-[5] bg-linear-to-b from-transparent via-deep/88 via-30% to-deep/88 lg:hidden" />
        <div aria-hidden className="read-shade absolute inset-0 -z-[5] max-lg:hidden" />
        <div className="wrap">
          <h2 id="services-title" className="display display-lg max-lg:max-w-[11ch] lg:text-[clamp(1.9rem,min(3.3vw,7svh),3.6rem)]!">One train, ten feathers</h2>
          <p className="mt-3 hidden min-h-[3.2em] max-w-[31rem] text-ivory/82 lg:block" aria-hidden>
            {active === null ? "Everything a growing business needs from a digital team. Point at a feather, then open it." : services[active].line}
          </p>
          <p className="lede mt-5 max-w-[34rem] lg:hidden">Everything a growing business needs from a digital team.</p>
          <ol className="mt-8 max-w-[38rem] lg:mt-[2svh] lg:max-w-[33rem]" onPointerLeave={() => set(null)}>
            {services.map((s, i) => (
              <li key={s.slug}>
                <Link
                  href={`/services/${s.slug}`}
                  data-on={active === i || undefined}
                  className="service-row group grid grid-cols-[2.6rem_1fr] items-baseline py-3 lg:py-[clamp(0.12rem,0.62svh,0.6rem)]"
                  onPointerEnter={() => set(i)}
                  onFocus={() => set(i)}
                  onBlur={() => set(null)}
                  onClick={(e) => open(e, i)}
                >
                  <span className="tnum text-[0.98rem] text-gold">{String(i + 1).padStart(2, "0")}</span>
                  <span>
                    <span className="display display-sm block lg:text-[clamp(1.1rem,min(1.6vw,2.95svh),1.75rem)]! transition-transform duration-500 ease-plume group-data-on:translate-x-3">{s.name}</span>
                    <span className="mt-1 block text-ivory/72 lg:sr-only">{s.line}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
