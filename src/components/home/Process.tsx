"use client";

import { processStages } from "@/content/site";
import { useStage } from "@/three/stage";
import { Still } from "./Still";

export function Process() {
  const step = useStage((s) => s.step);
  const flat = useStage((s) => s.tier === "static");
  return (
    <section id="process" data-section="process" aria-labelledby="process-title" className="tall relative h-[520svh]">
      <div className="pin flex items-center">
        <Still name="process" className="object-right" />
        <div aria-hidden className="ideas-shade absolute inset-0 -z-[5]" />
        <div className="wrap">
          <h2 id="process-title" className="display display-lg max-w-[12ch] md:pt-16">Seven steps along one shaft</h2>
          <ol className="mt-8 grid max-w-[29rem] md:mt-[6svh]">
            {processStages.map((p, i) => (
              <li key={p.name} className="idea-panel" data-on={flat || step === i || undefined}>
                <p className="tnum text-gold">Step {i + 1} of {processStages.length}</p>
                <h3 className="display display-md mt-2">{p.name}</h3>
                <p className="lede mt-4">{p.text}</p>
                <p className="mt-5 border-l-2 border-gold pl-4 text-ivory/85">You receive: {p.output.charAt(0).toLowerCase() + p.output.slice(1)}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
