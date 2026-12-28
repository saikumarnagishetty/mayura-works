"use client";

import { useEffect } from "react";
import { Mark } from "@/components/Mark";
import { useStage } from "@/three/stage";

function finish() {
  try {
    sessionStorage.setItem("mw-intro", "1");
  } catch {
    // Private browsing: the opening simply plays again next time.
  }
  delete document.documentElement.dataset.intro;
}

/** The words and the skip button of the opening. The feather itself is in IntroFeather. */
export function IntroOverlay() {
  const intro = useStage((s) => s.intro);
  const setIntro = useStage((s) => s.setIntro);

  useEffect(() => {
    if (intro === "done") return finish();
    // Playing: let the page start to appear while the camera is still falling through the eye.
    // Pending: on a slow connection, never keep anyone waiting on a black screen.
    const t = intro === "playing" ? window.setTimeout(finish, 3050) : window.setTimeout(() => setIntro("done"), 7000);
    return () => clearTimeout(t);
  }, [intro, setIntro]);

  useEffect(() => {
    if (intro === "done") return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setIntro("done"); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [intro, setIntro]);

  return (
    <div className="intro-overlay fixed inset-0 z-50" data-playing={intro === "playing" || undefined}>
      <div className="intro-logo absolute inset-x-0 bottom-[11svh] flex flex-col items-center gap-4 text-center" aria-hidden>
        <Mark className="h-14 w-auto" />
        <p className="display foil text-[clamp(1.9rem,4.6vw,3.6rem)]">MAYURA WORKS</p>
      </div>
      <button type="button" onClick={() => setIntro("done")} className="absolute right-6 bottom-6 min-h-12 px-4 font-[540] text-ivory/85 hover:text-gold md:right-12 md:bottom-10">Skip intro</button>
    </div>
  );
}
