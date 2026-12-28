"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { alphaBoost, IRIDESCENCE } from "./glsl";
import { useModel } from "./loaders";

export type FeatherUniforms = {
  uTime: THREE.IUniform<number>;
  uGlow: THREE.IUniform<number>;
  uDim: THREE.IUniform<number>;
  uTint: THREE.IUniform<THREE.Color>;
  uSeed: THREE.IUniform<number>;
};

/** One high-detail feather with its own glow and sway. Geometry and textures are shared. */
export function useFeather(count: number, tints?: string[], msaa = true) {
  const { nodes } = useModel("/models/feather.glb");
  const mesh = Object.values(nodes).find((n) => (n as THREE.Mesh).isMesh) as THREE.Mesh;
  const set = useMemo(() => {
    const src = mesh.material as THREE.MeshStandardMaterial;
    if (src.map) src.map.anisotropy = 8;
    return Array.from({ length: count }, (_, i) => {
      const uniforms: FeatherUniforms = {
        uTime: { value: 0 }, uGlow: { value: 0 }, uDim: { value: 1 },
        uTint: { value: new THREE.Color(tints?.[i] ?? "#d4af37") }, uSeed: { value: i * 1.7 },
      };
      const m = new THREE.MeshStandardMaterial({
        map: src.map, normalMap: src.normalMap, normalScale: new THREE.Vector2(0.9, 0.9),
        roughness: 0.42, metalness: 0.38, side: THREE.DoubleSide, alphaTest: 0.36, alphaToCoverage: msaa, envMapIntensity: 1.15,
      });
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uniforms);
        s.vertexShader = s.vertexShader
          .replace("#include <common>", "#include <common>\nuniform float uTime, uSeed;")
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            float mwV = position.y / 6.0 + 0.5;
            float mwW = uTime * 0.9 + uSeed;
            transformed.z += (sin(mwW + mwV * 2.4) * 0.10 + sin(mwW * 1.7 + position.x * 5.0 + mwV * 6.0) * 0.022) * mwV * mwV;
            transformed.x += sin(mwW * 0.8 + mwV * 2.0) * 0.045 * mwV * mwV;`);
        s.fragmentShader = s.fragmentShader
          .replace("#include <common>", `#include <common>\nuniform float uGlow, uDim;\nuniform vec3 uTint;\n${IRIDESCENCE}`)
          .replace("#include <map_fragment>", `#include <map_fragment>\n${alphaBoost(768, 4608)}`)
          .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
            float mwNdv = saturate(dot(normal, normalize(vViewPosition)));
            diffuseColor.rgb = mwPlume(diffuseColor.rgb, mwNdv, 0.7) * uDim;
            vec2 mwE = vec2((vMapUv.x - 0.5) / 0.375, ((1.0 - vMapUv.y) - 0.86) / 0.0785);
            float mwQ = length(mwE);
            float mwEye = 1.0 - smoothstep(0.85, 1.2, mwQ);
            roughnessFactor = mix(roughnessFactor, 0.25, mwEye);
            metalnessFactor = mix(metalnessFactor, 0.6, mwEye);
            totalEmissiveRadiance += diffuseColor.rgb * (0.05 + mwEye * (0.10 + uGlow * 1.15) + uGlow * 0.22);
            totalEmissiveRadiance += uTint * uGlow * 0.16 * exp(-pow((mwQ - 0.98) * 7.0, 2.0));`);
      };
      m.customProgramCacheKey = () => "mw-feather";
      return { material: m, uniforms };
    });
  }, [mesh, count, tints, msaa]);
  useEffect(() => () => set.forEach((s) => s.material.dispose()), [set]);
  return { geometry: mesh.geometry, set };
}

/** A single feather adrift in the dark, for the quieter stations and the footer. */
export function DriftingFeather({ y, x = 0, z = 0, scale = 1, tilt = 0, spin = 0.12, dim = 1, active }: {
  y: number; x?: number; z?: number; scale?: number; tilt?: number; spin?: number; dim?: number; active: RefObject<(y: number) => boolean>;
}) {
  const { geometry, set } = useFeather(1);
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    g.visible = active.current(y);
    if (!g.visible) return;
    const t = clock.elapsedTime;
    set[0].uniforms.uTime.value = t;
    set[0].uniforms.uDim.value = dim;
    set[0].uniforms.uGlow.value = 0.18 + Math.sin(t * 0.8) * 0.08;
    g.position.set(x + Math.sin(t * 0.31) * 0.22, y + Math.sin(t * 0.5) * 0.24, z);
    g.rotation.set(Math.sin(t * 0.37) * 0.12, Math.sin(t * spin) * 0.75, tilt + Math.sin(t * 0.43) * 0.07);
  });
  return (
    <group ref={ref} scale={scale}>
      <mesh geometry={geometry} material={set[0].material} />
    </group>
  );
}
