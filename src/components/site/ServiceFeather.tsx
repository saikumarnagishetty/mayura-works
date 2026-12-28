"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { detectTier, useStage } from "@/three/stage";

const FeatherCanvas = dynamic(() => import("@/three/FeatherCanvas"), { ssr: false });

/** A painted feather first, replaced by the live 3D one when the device can run it. */
export function ServiceFeather({ hue }: { hue: string }) {
  const tier = useStage((s) => s.tier);
  const [ready, setReady] = useState(false);
  const show = useCallback(() => setReady(true), []);
  useEffect(() => {
    if (!useStage.getState().tier) useStage.getState().setTier(detectTier());
  }, []);
  return (
    <div aria-hidden className="soft-edges relative h-full w-full">
      <div className={`absolute inset-0 grid place-items-center transition-opacity duration-700 ${ready ? "opacity-0" : "opacity-100"}`}>
        <Image src="/textures/feather-flat.webp" alt="" width={320} height={1920} priority className="h-[86%] w-auto rotate-[17deg]" />
      </div>
      {tier && tier !== "static" && <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}><FeatherCanvas hue={hue} onReady={show} /></div>}
    </div>
  );
}
