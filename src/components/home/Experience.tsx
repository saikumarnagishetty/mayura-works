"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { preload } from "react-dom";
import { concepts } from "@/content/concepts";
import { processStages } from "@/content/site";
import { detectTier, SECTIONS, smoothstep, stage, useStage } from "@/three/stage";
import { IntroOverlay } from "./IntroOverlay";
import { useDive } from "./useDive";

const World = dynamic(() => import("@/three/World"), { ssr: false });

/** Everything the peacock needs, asked for at once instead of one after another. */
function fetchBird(tier: "high" | "lite") {
  for (const file of [
    tier === "high" ? "/models/peacock.glb" : "/models/peacock-lite.glb", "/models/plinth.glb",
    "/textures/train-color.ktx2", "/textures/train-normal.ktx2",
    "/decoders/draco/draco_wasm_wrapper.js", "/decoders/draco/draco_decoder.wasm",
    "/decoders/ktx2/basis_transcoder.js", "/decoders/ktx2/basis_transcoder.wasm",
  ]) preload(file, { as: "fetch", crossOrigin: "anonymous" });
}

/** Gives up on the live scene and shows the stills instead. */
function goStatic() {
  document.documentElement.dataset.tier = "static";
  useStage.getState().setTier("static");
  useStage.getState().setIntro("done");
}

export function Experience({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const tier = useStage((s) => s.tier);
  const diving = useStage((s) => s.diving);
  const dive = useDive();
  const lost = useCallback(() => goStatic(), []);

  // Choose a scene the device can run, and decide whether the opening plays.
  useEffect(() => {
    const s = useStage.getState();
    const t = detectTier();
    if (t === "static") goStatic();
    else {
      delete document.documentElement.dataset.tier;
      fetchBird(t);
      s.setTier(t);
      if (document.documentElement.dataset.intro !== "play") s.setIntro("done");
    }
    s.setDiving(null);
    s.setService(null);
    return () => {
      useStage.getState().setDiving(null);
      useStage.getState().setOpenIdea(null);
      document.body.style.cursor = "";
    };
  }, []);

  // Scroll position of every section, written to the stage once per frame.
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const made: ScrollTrigger[] = [];
    for (const name of SECTIONS) {
      const el = root.current?.querySelector<HTMLElement>(`[data-section="${name}"]`);
      if (!el) continue;
      if (name !== "hero") {
        const enter = (s: ScrollTrigger) => { stage.enter[name] = s.progress; };
        made.push(ScrollTrigger.create({ trigger: el, start: "top bottom", end: "clamp(top top)", onUpdate: enter, onRefresh: enter }));
      }
      const inner = (s: ScrollTrigger) => {
        const p = (stage.inner[name] = s.progress);
        el.style.setProperty("--p", p.toFixed(4));
        if (name === "process") useStage.getState().setStep(Math.min(processStages.length - 1, Math.floor(p * processStages.length * 0.999)));
        if (name === "ideas") {
          const last = concepts.length - 1;
          const g = Math.min(last, Math.max(0, p * (last + 0.6) - 0.3));
          useStage.getState().setIdea(Math.round(Math.floor(g) + smoothstep(0.3, 0.7, g - Math.floor(g))));
        }
      };
      made.push(ScrollTrigger.create({ id: `inner-${name}`, trigger: el, start: "top top", end: "bottom bottom", onUpdate: inner, onRefresh: inner }));
    }
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
    return () => made.forEach((t) => t.kill());
  }, [tier]);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      stage.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      stage.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);

  return (
    <div ref={root} id="top" className="relative">
      <div aria-hidden className="fixed inset-0 -z-10 h-lvh bg-ink">
        {tier && tier !== "static" && <World tier={tier} events={root} onChoose={dive} onLost={lost} />}
      </div>
      <IntroOverlay />
      {children}
      <div aria-hidden className={`pointer-events-none fixed inset-0 z-50 bg-ink transition-opacity duration-500 ${diving !== null ? "opacity-100 delay-500" : "opacity-0"}`} />
    </div>
  );
}
