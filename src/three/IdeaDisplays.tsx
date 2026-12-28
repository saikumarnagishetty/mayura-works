"use client";

import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { concepts } from "@/content/concepts";
import { paintScreen } from "./screens";
import { smoothstep, stage, useStage } from "./stage";

/** Seven tablets on a slow spiral. Scrolling brings each one to the front in turn. */
export function IdeaDisplays({ y }: { y: number }) {
  const group = useRef<THREE.Group>(null);
  const items = useRef<(THREE.Group | null)[]>([]);
  const at = useRef(0);
  const gl = useThree((s) => s.gl);

  const made = useMemo(() => {
    const font = getComputedStyle(document.body).fontFamily;
    const body = new RoundedBoxGeometry(4.36, 2.94, 0.16, 5, 0.075);
    const screen = new THREE.PlaneGeometry(4.12, 2.704);
    const shell = new THREE.MeshPhysicalMaterial({ color: "#0c1110", metalness: 0.85, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25 });
    const rim = new RoundedBoxGeometry(4.41, 2.99, 0.05, 4, 0.024);
    const gold = new THREE.MeshStandardMaterial({ color: "#d4af37", metalness: 1, roughness: 0.24 });
    const faces = concepts.map((c) => {
      const map = new THREE.CanvasTexture(paintScreen(c, font));
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
      return new THREE.MeshStandardMaterial({ map, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.5, color: "#5a5a5a", roughness: 0.16, metalness: 0 });
    });
    return { body, screen, shell, rim, gold, faces };
  }, [gl]);

  useEffect(() => () => {
    made.body.dispose(); made.screen.dispose(); made.shell.dispose(); made.rim.dispose(); made.gold.dispose();
    made.faces.forEach((f) => { f.map?.dispose(); f.dispose(); });
  }, [made]);

  useFrame(({ clock }, dtRaw) => {
    const g = group.current;
    if (!g) return;
    g.visible = stage.enter.ideas > 0.02 && stage.enter.founders < 0.98;
    if (!g.visible) return;
    const dt = Math.min(dtRaw, 0.05), t = clock.elapsedTime;
    const last = concepts.length - 1;
    const goal = Math.min(last, Math.max(0, stage.inner.ideas * (last + 0.6) - 0.3));
    // settle on whole displays, so the front one is always readable
    const snapped = Math.floor(goal) + smoothstep(0.3, 0.7, goal - Math.floor(goal));
    at.current = THREE.MathUtils.damp(at.current, snapped, 5, dt);
    items.current.forEach((m, i) => {
      if (!m) return;
      const d = i - at.current;
      const a = d * 0.7;
      const near = Math.exp(-d * d * 1.6);
      // the next ones wait to the right; the ones already seen rise away behind
      const gone = Math.max(0, -d);
      m.position.set(d > 0 ? Math.sin(a) * 6.4 : gone * 1.1, d * -0.62 + gone * 2.6 + Math.sin(t * 0.7 + i * 1.3) * 0.07, d > 0 ? Math.cos(a) * 6.4 - 6.4 + near * 0.8 : near * 0.8 - gone * 5.2);
      m.rotation.set(
        Math.sin(t * 0.5 + i) * 0.02 - stage.pointer.y * 0.06 * near,
        a * 0.92 - 0.2 * near + stage.pointer.x * 0.12 * near,
        Math.sin(t * 0.4 + i * 2) * 0.012,
      );
      m.visible = Math.abs(d) < 3.2;
      made.faces[i].emissiveIntensity = 0.12 + near * 0.58;
    });
  });

  const click = (e: ThreeEvent<MouseEvent>, i: number) => {
    if ((e.nativeEvent.target as HTMLElement | null)?.closest?.("a,button,input,dialog")) return;
    e.stopPropagation();
    if (Math.abs(i - at.current) < 0.5) useStage.getState().setOpenIdea(i);
  };

  return (
    <group ref={group} position={[0, y, 0]} visible={false}>
      {concepts.map((c, i) => (
        <group key={c.slug} ref={(m) => { items.current[i] = m; }}>
          <mesh geometry={made.body} material={made.shell} onClick={(e) => click(e, i)}
            onPointerOver={() => { if (Math.abs(i - at.current) < 0.5) document.body.style.cursor = "pointer"; }}
            onPointerOut={() => { document.body.style.cursor = ""; }} />
          <mesh geometry={made.rim} material={made.gold} position-z={-0.02} />
          <mesh geometry={made.screen} material={made.faces[i]} position-z={0.0815} />
        </group>
      ))}
    </group>
  );
}
