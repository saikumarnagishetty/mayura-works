"use client";

import { Bloom, DepthOfField, EffectComposer, N8AO, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { useFrame } from "@react-three/fiber";
import { BlendFunction, ToneMappingMode, type DepthOfFieldEffect } from "postprocessing";
import { useRef } from "react";
import { focusPoint } from "./CameraRig";

/** Lens and film. `level` 2 is the full stack, 1 drops the two heaviest passes. */
export function Effects({ level }: { level: 1 | 2 }) {
  const dof = useRef<DepthOfFieldEffect>(null);
  useFrame(() => { if (dof.current) dof.current.target = focusPoint; });
  if (level === 2)
    return (
      <EffectComposer multisampling={4} enableNormalPass={false}>
        <N8AO halfRes aoRadius={0.9} distanceFalloff={0.7} intensity={2.4} color="#01060a" quality="performance" />
        <DepthOfField ref={dof} worldFocusRange={9} bokehScale={3.4} resolutionScale={0.5} />
        <Bloom mipmapBlur luminanceThreshold={0.82} luminanceSmoothing={0.25} intensity={0.55} radius={0.72} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.28} darkness={0.62} />
        <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.12} />
      </EffectComposer>
    );
  return (
    <EffectComposer multisampling={2} enableNormalPass={false}>
      <Bloom mipmapBlur luminanceThreshold={0.82} luminanceSmoothing={0.25} intensity={0.5} radius={0.7} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.28} darkness={0.6} />
    </EffectComposer>
  );
}
