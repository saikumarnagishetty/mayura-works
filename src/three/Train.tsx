"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { alphaBoost, IRIDESCENCE } from "./glsl";
import { useKtx2, useModel } from "./loaders";
import { smoothstep, stage, type Tier } from "./stage";

/**
 * The train: about 150 long ocellus feathers and 250 short bronze scales at their base.
 * Each one is bent in the vertex shader by walking along its shaft and turning a little at
 * every step. Opening the fan only changes those angles, so no feather ever stretches.
 */
const LMAX = 8.7;
const STEPS = 9;

const BEND = /* glsl */ `
attribute vec4 aA; // fan angle (radians), row 0 rim to 1 front, length, seed
attribute vec4 aB; // start along the shaft, width, side -1..1, texture crop
uniform float uTime, uOpen, uShiver;
varying float vMwV;

void mwFeather(vec2 g, out vec3 P, out vec3 N, out vec3 T) {
  float seed = aA.w, side = aB.z;
  // the middle rises first, the outer feathers follow and complete the circle
  float k = clamp(uOpen * 1.5 - abs(side) * 0.38 - seed * 0.12, 0.0, 1.0);
  float raise = smoothstep(0.0, 0.62, k);
  float spread = smoothstep(0.18, 1.0, k);

  vec3 root = mix(
    vec3(side * 0.40 * (1.0 - 0.35 * aA.y), 3.16 + aA.y * 0.20 - side * side * 0.20, -1.62 - aA.y * 0.10),
    vec3(sin(aA.x) * 0.26, 3.34 + cos(aA.x) * 0.20, -1.52 + aA.y * 0.26), raise);

  float s = 0.0, L = aA.z;
  float target = aB.x + g.y * L;
  float h = target / float(${STEPS});
  P = root;
  float windT = uTime * 0.8 + seed * 6.2831;
  vec3 dir = vec3(0.0, 0.0, -1.0), Up = vec3(0.0, 1.0, 0.0);
  float psi = 0.0;
  for (int i = 0; i < ${STEPS}; i++) {
    float q = (float(i) + 0.5) * h / ${LMAX.toFixed(1)};
    float folded = 0.36 + aA.y * 0.10 - 1.86 * smoothstep(0.0, 0.92, q) - side * side * 0.10;
    float open = 1.40 + aA.y * 0.10 + 0.34 * q * q;
    psi = mix(folded, open, raise);
    psi += (sin(windT + q * 4.0) * 0.030 + sin(uTime * 1.9 + seed * 40.0) * 0.010) * q;
    psi += sin(uTime * 34.0 + seed * 50.0) * 0.012 * uShiver * q;
    float al = mix(side * 0.30, aA.x, spread) + sin(windT * 1.27 + 1.7) * 0.012 * q;
    al += sin(uTime * 31.0 + seed * 70.0) * 0.010 * uShiver * q;
    Up = vec3(sin(al), cos(al), 0.0);
    float yaw = side * 0.19 * (1.0 - spread) * (1.0 - 0.55 * q);
    dir = normalize(vec3(0.0, 0.0, -cos(psi)) + Up * sin(psi) + vec3(yaw, 0.0, 0.0));
    P += dir * h;
  }
  T = dir;
  N = normalize(vec3(0.0, 0.0, sin(psi)) + Up * cos(psi));
  vec3 B = normalize(cross(T, N));
  N = normalize(cross(B, T));
  float tw = (seed - 0.5) * mix(0.55, 0.34, raise) + sin(windT * 0.9) * 0.05;
  vec3 B2 = B * cos(tw) + N * sin(tw);
  N = normalize(cross(B2, T));
  float w = g.x * aB.y;
  P += B2 * w + N * (w * w * 0.32 + (seed - 0.5) * 0.10 + aA.y * 0.05);
}`;

function bendMaterial(m: THREE.MeshStandardMaterial, uniforms: Record<string, THREE.IUniform>, kind: "eye" | "scale") {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\n${BEND}`)
      .replace("#include <uv_vertex>", `#include <uv_vertex>
        ${kind === "eye"
          ? "vec2 mwUv = vec2(uv.x, 1.0 - (1.0 - uv.y) * aB.w);"
          : "vec2 mwUv = vec2(0.5 + (0.03 + uv.x * 0.94) * 0.5, 0.5 + (0.015 + uv.y * 0.97) * 0.5);"}
        vMwV = uv.y;
        vMapUv = vec2(mwUv.x, 1.0 - mwUv.y);
        #ifdef USE_NORMALMAP
          vNormalMapUv = vMapUv;
        #endif`)
      .replace("#include <beginnormal_vertex>", `vec3 mwP, objectNormal, mwT;
        mwFeather(vec2(uv.x - 0.5, uv.y), mwP, objectNormal, mwT);`)
      .replace("#include <begin_vertex>", "vec3 transformed = mwP;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vMwV;\nuniform float uGlow;\n${IRIDESCENCE}`)
      .replace("#include <map_fragment>", `#include <map_fragment>\n${kind === "eye" ? alphaBoost(384, 2304) : alphaBoost(1024, 1024)}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        float mwNdv = saturate(dot(normal, normalize(vViewPosition)));
        diffuseColor.rgb = mwPlume(diffuseColor.rgb, mwNdv, 0.72);
        // shade towards the root, where feathers lie on top of each other
        diffuseColor.rgb *= mix(0.28, 1.0, smoothstep(0.0, ${kind === "eye" ? "0.62" : "0.7"}, vMwV));
        ${kind === "eye" ? `
        float mwQ = length(vec2((vMapUv.x - 0.5) / 0.30, ((1.0 - vMapUv.y) - 0.86) / 0.066));
        float mwEye = 1.0 - smoothstep(0.75, 1.15, mwQ);
        roughnessFactor = mix(roughnessFactor, 0.27, mwEye);
        metalnessFactor = mix(metalnessFactor, 0.62, mwEye);
        totalEmissiveRadiance += diffuseColor.rgb * mwEye * uGlow;` : ""}`);
  };
  m.customProgramCacheKey = () => `mw-train-${kind}`;
  return m;
}

function strip(rows: number, cols: number) {
  const g = new THREE.InstancedBufferGeometry();
  const p = new THREE.PlaneGeometry(1, 1, cols, rows);
  g.index = p.index;
  g.setAttribute("position", p.attributes.position);
  g.setAttribute("normal", p.attributes.normal);
  g.setAttribute("uv", p.attributes.uv);
  return g;
}

function rand(seed: number) {
  let a = seed;
  return () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
}

export function Train({ tier }: { tier: Exclude<Tier, "static"> }) {
  const color = useKtx2("/textures/train-color.ktx2", true);
  const normal = useKtx2("/textures/train-normal.ktx2", false);
  const bird = useModel(tier === "high" ? "/models/peacock.glb" : "/models/peacock-lite.glb");

  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uOpen: { value: 0 }, uShiver: { value: 0 }, uGlow: { value: 0.12 } }), []);

  const { eyes, scales } = useMemo(() => {
    const r = rand(4177);
    const high = tier === "high";

    // --- ocellus feathers, back row first so nearer rows draw over it
    const rows = [
      { L: 1.0, n: 29 }, { L: 0.915, n: 27 }, { L: 0.82, n: 25 }, { L: 0.72, n: 23 },
      { L: 0.62, n: 20 }, { L: 0.515, n: 17 }, { L: 0.41, n: 13 },
    ];
    const A: number[] = [], B: number[] = [];
    rows.forEach(({ L, n }, j) => {
      const count = high ? n : Math.round(n * 0.66);
      for (let i = 0; i < count; i++) {
        const f = count === 1 ? 0 : (i + (j % 2) * 0.5) / (count - 0.5) * 2 - 1;
        const side = THREE.MathUtils.clamp(f + (r() - 0.5) * 0.02, -1, 1);
        const len = L * LMAX * (0.975 + r() * 0.05) * (1 - 0.10 * side ** 4);
        A.push(side * 1.84, j / (rows.length - 1), len, r());
        B.push(0, (high ? 1.42 : 1.55) * (0.94 + r() * 0.1), side, len / (LMAX * 1.03));
      }
    });
    const eyes = strip(high ? 26 : 16, 2);
    eyes.setAttribute("aA", new THREE.InstancedBufferAttribute(new Float32Array(A), 4));
    eyes.setAttribute("aB", new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
    eyes.instanceCount = A.length / 4;

    // --- bronze-green scales that cover the shafts near the body
    const C: number[] = [], D: number[] = [];
    const rings = high ? 15 : 9;
    for (let j = rings - 1; j >= 0; j--) {
      const start = 0.10 + (j / (rings - 1)) * 2.75;
      const n = Math.round((high ? 9 : 7) + j * (high ? 1.5 : 1.9));
      for (let i = 0; i < n; i++) {
        const side = THREE.MathUtils.clamp((i + (j % 2) * 0.5) / (n - 0.5) * 2 - 1 + (r() - 0.5) * 0.04, -1, 1);
        const grow = 0.62 + (j / rings) * 0.42;
        C.push(side * 1.84, 1.25 - j * 0.012, grow * (0.92 + r() * 0.16), r());
        D.push(start, grow * 0.74, side, 1);
      }
    }
    const scales = strip(4, 2);
    scales.setAttribute("aA", new THREE.InstancedBufferAttribute(new Float32Array(C), 4));
    scales.setAttribute("aB", new THREE.InstancedBufferAttribute(new Float32Array(D), 4));
    scales.instanceCount = C.length / 4;
    return { eyes, scales };
  }, [tier]);

  const [eyeMat, scaleMat] = useMemo(() => {
    let atlas: THREE.MeshStandardMaterial | null = null;
    bird.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.map && !atlas) atlas = m;
    });
    const src = atlas as THREE.MeshStandardMaterial | null;
    const shared = { side: THREE.DoubleSide, metalness: 0.36, alphaToCoverage: tier === "high", envMapIntensity: 1.1 } as const;
    return [
      bendMaterial(new THREE.MeshStandardMaterial({ ...shared, map: color, normalMap: normal, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.44, alphaTest: 0.34 }), uniforms, "eye"),
      bendMaterial(new THREE.MeshStandardMaterial({ ...shared, map: src?.map ?? null, normalMap: src?.normalMap ?? null, roughness: 0.4, alphaTest: 0.42 }), uniforms, "scale"),
    ];
  }, [bird, color, normal, tier, uniforms]);

  useEffect(() => () => { eyes.dispose(); scales.dispose(); eyeMat.dispose(); scaleMat.dispose(); }, [eyes, scales, eyeMat, scaleMat]);

  useFrame(({ clock }, dt) => {
    const goal = smoothstep(0.06, 0.62, stage.inner.about);
    uniforms.uTime.value = clock.elapsedTime;
    uniforms.uOpen.value = THREE.MathUtils.damp(uniforms.uOpen.value, goal, 3.2, Math.min(dt, 0.05));
    // a displaying peacock rattles its train in short bursts
    const burst = Math.max(0, Math.sin(clock.elapsedTime * 0.7)) ** 12;
    uniforms.uShiver.value = burst * smoothstep(0.75, 1, uniforms.uOpen.value);
    uniforms.uGlow.value = 0.1 + 0.16 * uniforms.uOpen.value;
  });

  return (
    <group>
      <mesh geometry={eyes} material={eyeMat} frustumCulled={false} receiveShadow={false} />
      <mesh geometry={scales} material={scaleMat} frustumCulled={false} />
    </group>
  );
}
