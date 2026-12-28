"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useStage } from "@/three/stage";

/** One clock for everything: Lenis moves the page, GSAP reads the result in the same frame. */
export function SmoothScroll() {
  const lenis = useRef<Lenis | null>(null);
  const path = usePathname();
  const held = useStage((s) => (s.intro === "playing" && s.tier !== "static") || s.openIdea !== null || s.diving !== null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const l = new Lenis({ lerp: 0.105, anchors: true, wheelMultiplier: 0.95 });
    lenis.current = l;
    const tick = (t: number) => l.raf(t * 1000);
    l.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      l.destroy();
      lenis.current = null;
    };
  }, []);

  // A plain #link adds a history entry that Next.js does not recognise: going Back to it from
  // another page would change the address but not the page. Mark it as part of the current page.
  useEffect(() => {
    let page = history.state;
    const remember = () => { if (history.state?.__NA) page = history.state; };
    const mark = () => { if (!history.state && page?.__NA) history.replaceState(page, "", location.href); };
    document.addEventListener("click", remember, true);
    window.addEventListener("hashchange", mark);
    return () => {
      document.removeEventListener("click", remember, true);
      window.removeEventListener("hashchange", mark);
    };
  }, []);

  useEffect(() => {
    if (held) lenis.current?.stop();
    else lenis.current?.start();
  }, [held]);

  useEffect(() => {
    lenis.current?.resize();
  }, [path]);

  return null;
}
