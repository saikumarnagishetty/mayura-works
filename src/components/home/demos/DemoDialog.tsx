"use client";

import { useEffect, useRef } from "react";
import { concepts } from "@/content/concepts";
import { DentalDemo, GymDemo, ParlourDemo, RestaurantDemo } from "./shops";
import { AgriDemo, LeadsDemo, SupportDemo } from "./desks";

const demos: Record<string, React.ComponentType<{ hue: string }>> = {
  "dental-receptionist": DentalDemo,
  "beauty-booking": ParlourDemo,
  "gym-membership": GymDemo,
  "restaurant-ordering": RestaurantDemo,
  "agri-shop": AgriDemo,
  "customer-support": SupportDemo,
  "lead-generation": LeadsDemo,
};

export function DemoDialog({ index, onClose }: { index: number; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const concept = concepts[index];
  const Demo = demos[concept.slug];

  useEffect(() => {
    const d = box.current;
    if (d && !d.open) d.showModal();
    return () => window.speechSynthesis?.cancel();
  }, []);

  const quote = () => {
    onClose();
    requestAnimationFrame(() => document.getElementById("enquiry")?.scrollIntoView({ behavior: "smooth" }));
  };

  return (
    <dialog
      ref={box} onClose={onClose} data-lenis-prevent aria-labelledby="demo-title"
      onClick={(e) => { if (e.target === e.currentTarget) box.current?.close(); }}
      className="demo m-auto max-h-[92dvh] w-[min(64rem,94vw)] max-w-none overflow-y-auto overscroll-contain bg-ink-2 text-ivory backdrop:bg-ink/80"
      style={{ "--hue": concept.hue } as React.CSSProperties}
    >
      <div className="p-6 md:p-10">
        <div className="flex items-start justify-between gap-6">
          <div>
            <h2 id="demo-title" className="display display-md">{concept.name}</h2>
            <p className="mt-2 text-mute">Concept project with sample data. Nothing you enter leaves this page.</p>
          </div>
          <button type="button" className="-mt-2 -mr-3 min-h-12 px-3 font-[560] hover:text-gold" onClick={() => box.current?.close()}>Close</button>
        </div>
        <div className="mt-8"><Demo hue={concept.hue} /></div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
          <p className="max-w-[42ch] text-ivory/85">Need something like this? Tell us how your business works today.</p>
          <button type="button" className="btn btn-line" onClick={quote}>Start a project</button>
        </div>
      </div>
    </dialog>
  );
}
