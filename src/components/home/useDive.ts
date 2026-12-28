"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { services } from "@/content/services";
import { useStage } from "@/three/stage";

/** Falls into the chosen feather's eye, then opens that service's page. */
export function useDive() {
  const router = useRouter();
  return useCallback(
    (i: number) => {
      const s = useStage.getState();
      const href = `/services/${services[i].slug}`;
      if (s.diving !== null) return;
      if (!s.tier || s.tier === "static" || !s.sceneReady) return router.push(href);
      router.prefetch(href);
      s.setDiving(i);
      window.setTimeout(() => router.push(href), 900);
    },
    [router],
  );
}
