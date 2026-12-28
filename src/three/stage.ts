import { create } from "zustand";

/**
 * One stage for the whole homepage. Sections of the page write their scroll position here,
 * and the 3D scene reads it every frame. It is a plain object on purpose: nothing in React
 * needs to re-render sixty times a second.
 */
export const SECTIONS = ["hero", "about", "services", "ideas", "founders", "process", "enquiry", "footer"] as const;
export type SectionName = (typeof SECTIONS)[number];

export const stage = {
  /** 0 while a section is still below the screen, 1 once its top reaches the top. */
  enter: Object.fromEntries(SECTIONS.map((s, i) => [s, i === 0 ? 1 : 0])) as Record<SectionName, number>,
  /** 0 to 1 while a tall section is being scrolled through. */
  inner: Object.fromEntries(SECTIONS.map((s) => [s, 0])) as Record<SectionName, number>,
  pointer: { x: 0, y: 0 },
  /** Seconds since the intro began, or -1 when it is not running. */
  introStart: -1,
};

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Which station the camera is at: 0 hero and about, 1 services, 2 ideas, and so on. */
export function stationNow() {
  let s = 0;
  for (const name of SECTIONS.slice(2)) s += smoothstep(0.05, 0.95, stage.enter[name]);
  return s;
}

export type Tier = "high" | "lite" | "static";

type StageState = {
  tier: Tier | null;
  setTier: (t: Tier) => void;
  intro: "pending" | "playing" | "done";
  setIntro: (v: "pending" | "playing" | "done") => void;
  sceneReady: boolean;
  setSceneReady: () => void;
  service: number | null;
  setService: (i: number | null) => void;
  /** Set when a service feather is chosen; the camera dives into its eye before the page changes. */
  diving: number | null;
  setDiving: (i: number | null) => void;
  idea: number;
  setIdea: (i: number) => void;
  openIdea: number | null;
  setOpenIdea: (i: number | null) => void;
  step: number;
  setStep: (i: number) => void;
};

export const useStage = create<StageState>((set, get) => ({
  tier: null,
  setTier: (tier) => set({ tier }),
  intro: "pending",
  setIntro: (intro) => set({ intro }),
  sceneReady: false,
  setSceneReady: () => { if (!get().sceneReady) set({ sceneReady: true }); },
  service: null,
  setService: (service) => { if (get().service !== service) set({ service }); },
  diving: null,
  setDiving: (diving) => set({ diving }),
  idea: 0,
  setIdea: (idea) => { if (get().idea !== idea) set({ idea }); },
  openIdea: null,
  setOpenIdea: (openIdea) => set({ openIdea }),
  step: 0,
  setStep: (step) => { if (get().step !== step) set({ step }); },
}));

/** Picks a scene the device can run well. Anything uncertain gets the lighter one. */
export function detectTier(): Tier {
  if (typeof window === "undefined") return "static";
  const forced = new URLSearchParams(window.location.search).get("quality");
  if (forced === "high" || forced === "lite" || forced === "static") return forced;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "static";
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return "static";
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
  if (!gl) return "static";
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  if (/swiftshader|llvmpipe|basic render/i.test(gpu)) return "static";
  const phone = window.matchMedia("(max-width: 820px), (pointer: coarse)").matches;
  if (phone || (nav.deviceMemory ?? 8) < 4 || (navigator.hardwareConcurrency ?? 8) < 6) return "lite";
  return "high";
}
