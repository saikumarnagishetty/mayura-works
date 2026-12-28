"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef } from "react";
import * as THREE from "three";
import { useFeather } from "./HeroFeather";

function Feather({ hue, onReady }: { hue: string; onReady: () => void }) {
  const { geometry, set } = useFeather(1, [hue]);
  const group = useRef<THREE.Group>(null);
  const near = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => { onReady(); invalidate(); }, [onReady, invalidate]);

  useFrame(({ clock, pointer }, dtRaw) => {
    const g = group.current;
    if (!g) return;
    const t = clock.elapsedTime, dt = Math.min(dtRaw, 0.05);
    // it arrives glowing, straight from the dive into its eye, then settles
    near.current = THREE.MathUtils.damp(near.current, 1, 1.7, dt);
    const arrive = 1 - near.current;
    set[0].uniforms.uTime.value = t;
    set[0].uniforms.uGlow.value = 0.24 + Math.sin(t * 0.8) * 0.08 + arrive * 1.4;
    g.position.set(Math.sin(t * 0.33) * 0.1, Math.sin(t * 0.5) * 0.1 - arrive * 1.6, arrive * 4);
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, pointer.y * -0.18, 3, dt);
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, pointer.x * 0.5 + Math.sin(t * 0.25) * 0.22, 3, dt);
    g.rotation.z = -0.3 + Math.sin(t * 0.4) * 0.05;
  });
  return <group ref={group}><mesh geometry={geometry} material={set[0].material} /></group>;
}

/** One feather on its own small stage, for the service pages. */
export default function FeatherCanvas({ hue, onReady }: { hue: string; onReady: () => void }) {
  return (
    <Canvas
      dpr={[1, 1.5]} camera={{ fov: 30, position: [0, 0, 12.5], near: 0.1, far: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15; }}
    >
      <directionalLight position={[-4, 5, 7]} intensity={2.6} color="#ffe9c8" />
      <directionalLight position={[5, 3, -6]} intensity={3} color="#7fd6ff" />
      <Suspense fallback={null}>
        <Feather hue={hue} onReady={onReady} />
        <Environment resolution={128} frames={1} environmentIntensity={0.7}>
          <color attach="background" args={["#020505"]} />
          <Lightformer form="rect" intensity={3} color="#ffeccd" position={[-6, 5, 5]} scale={[5, 7, 1]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={2.4} color="#58c7ff" position={[7, 2, -4]} scale={[3, 9, 1]} target={[0, 0, 0]} />
        </Environment>
      </Suspense>
    </Canvas>
  );
}
