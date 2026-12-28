"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { services } from "@/content/services";
import { FAN_COUNT, fanPose } from "./fan";
import { useFeather } from "./HeroFeather";
import { smoothstep, stage, useStage } from "./stage";

const overControl = (e: ThreeEvent<MouseEvent>) =>
  !!(e.nativeEvent.target as HTMLElement | null)?.closest?.("a,button,input,textarea,select,label,dialog");

export function ServiceFan({ y, msaa, onChoose }: { y: number; msaa: boolean; onChoose: (i: number) => void }) {
  const tints = useMemo(() => services.map((s) => s.hue), []);
  const { geometry, set } = useFeather(FAN_COUNT, tints, msaa);
  const group = useRef<THREE.Group>(null);
  const items = useRef<(THREE.Mesh | null)[]>([]);
  const lit = useRef(new Float32Array(FAN_COUNT));

  useEffect(() => () => { document.body.style.cursor = ""; }, []);

  useFrame(({ clock }, dtRaw) => {
    const g = group.current;
    if (!g) return;
    g.visible = stage.enter.services > 0.02 && stage.enter.ideas < 0.98;
    if (!g.visible) return;
    const dt = Math.min(dtRaw, 0.05), t = clock.elapsedTime;
    const { service, diving } = useStage.getState();
    const open = smoothstep(0.35, 1, stage.enter.services) * (1 - 0.75 * smoothstep(0.1, 0.9, stage.enter.ideas));
    const chosen = diving ?? service;
    for (let i = 0; i < FAN_COUNT; i++) {
      const mesh = items.current[i];
      if (!mesh) continue;
      const on = (lit.current[i] = THREE.MathUtils.damp(lit.current[i], chosen === i ? 1 : 0, 7, dt));
      const p = fanPose(i, 0.06 + 0.94 * open);
      // neighbours lean away to give the chosen feather room
      const push = chosen === null ? 0 : Math.sign(chosen - i) * 0.05 * Math.exp(-Math.abs(i - chosen) * 0.5);
      mesh.position.copy(p.centre).multiplyScalar(1 + on * 0.045);
      mesh.position.z = p.z + on * 0.7;
      mesh.rotation.set(0, 0, THREE.MathUtils.damp(mesh.rotation.z, p.angle + push, 9, dt));
      mesh.scale.setScalar(1 + on * 0.06);
      const u = set[i].uniforms;
      u.uTime.value = t;
      u.uGlow.value = on * (diving === i ? 1.5 : 1);
      u.uDim.value = THREE.MathUtils.damp(u.uDim.value, chosen === null || chosen === i ? 1 : 0.34, 6, dt);
    }
  });

  return (
    <group ref={group} position={[0, y, 0]} visible={false}>
      {services.map((s, i) => (
        <mesh
          key={s.slug}
          ref={(m) => { items.current[i] = m; }}
          geometry={geometry}
          material={set[i].material}
          onPointerOver={(e) => { e.stopPropagation(); useStage.getState().setService(i); document.body.style.cursor = "pointer"; }}
          onPointerOut={() => { if (useStage.getState().service === i) useStage.getState().setService(null); document.body.style.cursor = ""; }}
          onClick={(e) => { if (overControl(e)) return; e.stopPropagation(); document.body.style.cursor = ""; onChoose(i); }}
        />
      ))}
    </group>
  );
}
