"use client";

import { AdaptiveEvents, PerformanceMonitor, useGLTF } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import * as THREE from "three";
import { BIRD_YAW, CameraRig, STATION_GAP } from "./CameraRig";
import { Dust, Hall, Lights, Plinth, Rays } from "./Atmosphere";
import { Effects } from "./Effects";
import { DriftingFeather } from "./HeroFeather";
import { IdeaDisplays } from "./IdeaDisplays";
import { IntroFeather } from "./IntroFeather";
import { Peacock } from "./Peacock";
import { ProcessShaft } from "./ProcessShaft";
import { ServiceFan } from "./ServiceFan";
import { stage, stationNow, useStage, type Tier } from "./stage";
import { useFrame } from "@react-three/fiber";

/** Compiles shaders off to the side, then shows the group, so nothing hitches when it appears. */
function Warm({ children, onReady }: { children: ReactNode; onReady?: () => void }) {
  const ref = useRef<THREE.Group>(null);
  const { gl, scene, camera } = useThree();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let live = true;
    const g = ref.current;
    if (!g) return;
    gl.compileAsync(g, camera, scene).catch(() => null).then(() => { if (live) { setShown(true); onReady?.(); } });
    return () => { live = false; };
  }, [gl, scene, camera, onReady]);
  return <group ref={ref} visible={shown}>{children}</group>;
}

/** Hidden once the camera has moved a full station away. */
function Station({ index, children }: { index: number; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => { if (ref.current) ref.current.visible = Math.abs(stationNow() - index) < 0.985; });
  return <group ref={ref}>{children}</group>;
}

/** Later scenes are only built as the visitor gets close to them. */
function useReached(threshold: number) {
  const [on, setOn] = useState(false);
  useFrame(() => { if (!on && stationNow() + stage.inner.about * 0.9 > threshold) setOn(true); });
  return on;
}

function Scenes({ tier, onChoose }: { tier: Exclude<Tier, "static">; onChoose: (i: number) => void }) {
  const high = tier === "high";
  const near = useRef((y: number) => Math.abs(stationNow() * STATION_GAP + y) < STATION_GAP * 0.98);
  const later = useReached(0.45);
  const last = useReached(1.6);
  const intro = useStage((s) => s.intro);
  const [birdIn, setBirdIn] = useState(false);
  const birdReady = useCallback(() => setBirdIn(true), []);
  // the next scene is heavy to build, so it waits until the bird is fully lit
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!birdIn || intro !== "done") return;
    const t = window.setTimeout(() => setSettled(true), 3500);
    return () => clearTimeout(t);
  }, [birdIn, intro]);

  return (
    <>
      <Suspense fallback={null}><Hall tier={tier} /></Suspense>
      <Suspense fallback={null}><Lights tier={tier} on={birdIn} /></Suspense>
      <Dust count={high ? 520 : 180} />
      <Suspense fallback={null}>{intro !== "done" && <IntroFeather count={high ? 9000 : 4200} />}</Suspense>
      <Suspense fallback={null}>
        <Station index={0}>
          <Warm onReady={birdReady}>
            <group rotation-y={BIRD_YAW}>
              <Peacock tier={tier} />
              <Plinth shadows={high} />
            </group>
          </Warm>
          <Rays />
        </Station>
      </Suspense>
      {(later || settled) && (
        <Suspense fallback={null}>
          <Warm>
            <ServiceFan y={-STATION_GAP} msaa={high} onChoose={onChoose} />
          </Warm>
        </Suspense>
      )}
      {later && <IdeaDisplays y={-STATION_GAP * 2} />}
      {last && (
        <Suspense fallback={null}>
          <DriftingFeather active={near} y={-STATION_GAP * 3} x={4.6} z={-5} scale={1.5} tilt={-0.5} dim={0.32} />
          <DriftingFeather active={near} y={-STATION_GAP * 5} x={-3.4} z={-3} scale={1.3} tilt={0.5} dim={0.4} />
          <DriftingFeather active={near} y={-STATION_GAP * 6 + 0.9} x={0} z={0} scale={0.82} tilt={0.3} spin={0.2} />
        </Suspense>
      )}
      {last && <ProcessShaft y={-STATION_GAP * 4} barbs={high ? 620 : 300} />}
    </>
  );
}

function Exposure({ bare }: { bare: boolean }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    // the effect chain does its own tone mapping; without it the renderer has to
    gl.toneMapping = bare ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    gl.toneMappingExposure = 1.12;
  }, [gl, bare]);
  return null;
}

export default function World({ tier, events, onChoose, onLost }: {
  tier: Exclude<Tier, "static">; events: RefObject<HTMLElement | null>; onChoose: (i: number) => void; onLost: () => void;
}) {
  const high = tier === "high";
  const [dpr, setDpr] = useState(high ? 1.25 : 1);
  const [level, setLevel] = useState<0 | 1 | 2>(high ? 2 : 0);

  // leaving the page also ends the WebGL context, which is not a failure
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  useEffect(() => () => { useGLTF.clear(["/models/peacock.glb", "/models/peacock-lite.glb", "/models/feather.glb", "/models/plinth.glb"]); }, []);

  return (
    <Canvas
      shadows={high ? { type: THREE.PCFShadowMap } : false}
      dpr={dpr}
      eventSource={events as RefObject<HTMLElement>}
      eventPrefix="client"
      camera={{ fov: 30, near: 0.1, far: 90, position: [0, 4, 17] }}
      gl={{ antialias: !high, powerPreference: "high-performance", stencil: false, alpha: false }}
      onCreated={({ gl }) => {
        gl.setClearColor("#050706");
        gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (open.current) onLost(); });
      }}
    >
      <PerformanceMonitor
        ms={300} iterations={7} threshold={0.75} flipflops={4}
        bounds={(rate) => (rate > 90 ? [70, 110] : [46, 58])}
        onDecline={() => {
          // first the resolution, then the two heaviest passes, then every pass
          if (dpr > 1) setDpr(1);
          else if (level === 2) setLevel(1);
          else if (dpr > 0.8) setDpr(0.8);
          else if (level === 1) setLevel(0);
        }}
        onIncline={() => { if (high && level === 2 && dpr < 1.5 && window.devicePixelRatio > dpr) setDpr(Math.min(1.5, window.devicePixelRatio)); }}
      />
      <AdaptiveEvents />
      <CameraRig />
      <Scenes tier={tier} onChoose={onChoose} />
      <Exposure bare={level === 0} />
      {level > 0 && <Effects level={level as 1 | 2} />}
    </Canvas>
  );
}
