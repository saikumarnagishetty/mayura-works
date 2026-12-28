"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { processStages } from "@/content/site";
import { stage, useStage } from "./stage";

/**
 * The seven stages sit along one golden shaft, built like the rachis of a feather. As you
 * scroll, the gold runs upward and the barbs grow out behind it.
 */
const SPAN = 18.4;
const at = (k: number) => new THREE.Vector3(Math.sin(k * 5.2) * 0.75, (k - 0.5) * SPAN, Math.cos(k * 4.1) * 0.85);

export function ProcessShaft({ y, barbs }: { y: number; barbs: number }) {
  const group = useRef<THREE.Group>(null);
  const rings = useRef<(THREE.Group | null)[]>([]);
  const uniforms = useMemo(() => ({ uP: { value: 0 }, uTime: { value: 0 } }), []);

  const made = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => at(i / 23)));
    const tube = new THREE.TubeGeometry(curve, 320, 0.055, 10, false);
    const gold = new THREE.MeshStandardMaterial({ color: "#d4af37", metalness: 1, roughness: 0.26 });
    gold.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uP;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          float mwAhead = vMwU - uP;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.06, 0.06), smoothstep(0.0, 0.004, mwAhead));`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.28) * (0.10 * step(mwAhead, 0.0) + 2.6 * exp(-pow(mwAhead * 95.0, 2.0)));`)
        .replace("void main() {", "varying float vMwU;\nvoid main() {");
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nvarying float vMwU;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMwU = uv.x;");
    };

    // barbs: tapered slivers, instanced on both sides of the shaft
    const sliver = new THREE.PlaneGeometry(1, 1, 1, 14).translate(0, 0.5, 0);
    const inst = new THREE.InstancedBufferGeometry();
    inst.index = sliver.index;
    for (const k of ["position", "normal", "uv"] as const) inst.setAttribute(k, sliver.attributes[k]);
    const root = new Float32Array(barbs * 3), info = new Float32Array(barbs * 4);
    for (let i = 0; i < barbs; i++) {
      const k = 0.015 + 0.97 * (i / barbs);
      const p = curve.getPointAt(k);
      root.set([p.x, p.y, p.z], i * 3);
      // the outline swells at each stage and closes towards the tip
      const beat = 0.5 + 0.5 * Math.cos(((k * SPAN) / (SPAN / 6)) * Math.PI * 2);
      const len = (0.9 + 0.75 * beat + 0.25 * Math.sin(i * 12.9898)) * Math.sin(Math.min(1, (1 - k) * 5 + 0.25) * Math.PI * 0.5);
      info.set([k, i % 2 ? 1 : -1, len, (Math.sin(i * 78.233) * 43758.5453) % 1], i * 4);
    }
    inst.setAttribute("aRoot", new THREE.InstancedBufferAttribute(root, 3));
    inst.setAttribute("aInfo", new THREE.InstancedBufferAttribute(info, 4));
    inst.instanceCount = barbs;
    const barb = new THREE.ShaderMaterial({
      uniforms, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aRoot; attribute vec4 aInfo;
        uniform float uP, uTime; varying float vT, vK, vS;
        void main() {
          float t = uv.y, grow = smoothstep(0.0, 0.05, uP - aInfo.x);
          float side = aInfo.y, len = aInfo.z * grow, sd = aInfo.w;
          float a = 1.02 - 0.62 * t;
          vec3 p = aRoot;
          p.x += side * sin(a) * len * t;
          p.y += cos(a) * len * t * 0.9 + 0.10 * t * t;
          p.z += (sd * 0.5) * t * len + sin(uTime * 0.9 + aInfo.x * 30.0 + sd * 3.0) * 0.045 * t * t;
          p.y += position.x * mix(0.022, 0.003, t);
          p.x -= side * position.x * mix(0.012, 0.002, t);
          vT = t; vK = aInfo.x; vS = abs(sd);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vT, vK, vS; uniform float uP;
        void main() {
          vec3 c = mix(vec3(0.02, 0.36, 0.30), vec3(0.03, 0.20, 0.52), smoothstep(0.1, 0.7, vS));
          c = mix(vec3(0.78, 0.58, 0.18), c, smoothstep(0.02, 0.35, vT));
          c = mix(c, vec3(0.42, 0.36, 0.10), smoothstep(0.65, 1.0, vT));
          float near = exp(-pow((uP - vK) * 9.0, 2.0));
          gl_FragColor = vec4(c * (0.46 + near * 0.9), (1.0 - vT * 0.65));
        }`,
    });

    const ring = new THREE.TorusGeometry(0.34, 0.022, 14, 72);
    const eye = new THREE.SphereGeometry(0.15, 32, 24);
    return { curve, tube, gold, inst, barb, ring, eye };
  }, [barbs, uniforms]);

  useEffect(() => () => { made.tube.dispose(); made.gold.dispose(); made.inst.dispose(); made.barb.dispose(); made.ring.dispose(); made.eye.dispose(); }, [made]);

  const nodes = processStages.map((_, i) => 0.032 + (i / (processStages.length - 1)) * 0.936);

  useFrame(({ clock }, dt) => {
    const g = group.current;
    if (!g) return;
    g.visible = stage.enter.process > 0.02 && stage.enter.enquiry < 0.98;
    if (!g.visible) return;
    uniforms.uTime.value = clock.elapsedTime;
    uniforms.uP.value = THREE.MathUtils.damp(uniforms.uP.value, stage.inner.process * 0.975 + 0.035, 5, Math.min(dt, 0.05));
    const step = useStage.getState().step;
    rings.current.forEach((r, i) => {
      if (!r) return;
      const reached = uniforms.uP.value > nodes[i] - 0.01;
      const size = THREE.MathUtils.damp(r.scale.x, reached ? (step === i ? 1.5 : 0.85) : 0.35, 6, Math.min(dt, 0.05));
      r.scale.setScalar(size);
      r.rotation.set(Math.sin(clock.elapsedTime * 0.5 + i) * 0.35, clock.elapsedTime * 0.35 + i, 0);
    });
  });

  return (
    <group ref={group} position={[0, y, 0]} visible={false}>
      <mesh geometry={made.tube} material={made.gold} />
      <mesh geometry={made.inst} material={made.barb} frustumCulled={false} />
      {nodes.map((k, i) => (
        <group key={i} position={made.curve.getPointAt(k)} ref={(r) => { rings.current[i] = r; }}>
          <mesh geometry={made.ring}><meshStandardMaterial color="#d4af37" metalness={1} roughness={0.2} /></mesh>
          <mesh geometry={made.eye}><meshPhysicalMaterial color="#0b2f8f" emissive="#0a6f6a" emissiveIntensity={0.5} metalness={0.4} roughness={0.12} clearcoat={1} /></mesh>
        </group>
      ))}
    </group>
  );
}
