"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { smoothstep, stage, useStage } from "./stage";

/** Total running time in seconds. The brief allows four. */
export const INTRO_SECONDS = 3.7;

const EYE_Y = 2.16;

/**
 * Gold dust gathers into a feather, the eye lights up, and the camera falls through it.
 * It lives in camera space, in front of a black sheet that lifts to reveal the homepage.
 */
export function IntroFeather({ count }: { count: number }) {
  const [points, setPoints] = useState<{ to: Float32Array; from: Float32Array; col: Float32Array; seed: Float32Array } | null>(null);
  const group = useRef<THREE.Group>(null);
  const setIntro = useStage((s) => s.setIntro);

  useEffect(() => {
    let live = true;
    const img = new Image();
    img.src = "/textures/feather-points.webp";
    img.decode().then(() => {
      if (!live) return;
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      const { data, width: w, height: h } = g.getImageData(0, 0, img.width, img.height);
      const to = new Float32Array(count * 3), from = new Float32Array(count * 3), col = new Float32Array(count * 3), seed = new Float32Array(count);
      const color = new THREE.Color();
      for (let i = 0; i < count; ) {
        const inEye = i % 5 < 3; // the eye is dense, the vane is airy
        const px = Math.floor(Math.random() * w);
        const py = Math.floor(inEye ? Math.random() * h * 0.24 : h * 0.2 + Math.random() * h * 0.62);
        const o = (py * w + px) * 4;
        if (data[o + 3] < 110) continue;
        const x = (px + Math.random()) / w - 0.5, y = (0.5 - (py + Math.random()) / h) * 6;
        to.set([x, y, 0.05 * Math.abs(x * 2) + 0.34 * (y / 6 - 0.05) ** 2 + (Math.random() - 0.5) * 0.03], i * 3);
        const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 6;
        from.set([Math.cos(a) * r, (Math.random() - 0.5) * 7 + 1.5, -6 + Math.random() * 9], i * 3);
        color.setRGB(data[o] / 255, data[o + 1] / 255, data[o + 2] / 255, THREE.SRGBColorSpace);
        col.set([color.r, color.g, color.b], i * 3);
        seed[i] = Math.random();
        i++;
      }
      setPoints({ to, from, col, seed });
    }).catch(() => { if (live) setIntro("done"); });
    return () => { live = false; };
  }, [count, setIntro]);

  const made = useMemo(() => {
    if (!points) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(points.to, 3));
    geo.setAttribute("aFrom", new THREE.BufferAttribute(points.from, 3));
    geo.setAttribute("aCol", new THREE.BufferAttribute(points.col, 3));
    geo.setAttribute("aS", new THREE.BufferAttribute(points.seed, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uForm: { value: 0 }, uColour: { value: 0 }, uFade: { value: 1 }, uPx: { value: 1000 } },
      vertexShader: /* glsl */ `
        attribute vec3 aFrom, aCol; attribute float aS;
        uniform float uT, uForm, uColour, uPx; varying vec3 vC; varying float vA;
        void main(){
          float k = smoothstep(aS * 0.42, 0.55 + aS * 0.45, uForm);
          float e = 1.0 - pow(1.0 - k, 3.0);
          vec3 p = mix(aFrom, position, e);
          float sw = (1.0 - e) * 2.4;
          p.xy += vec2(sin(uT * 1.1 + aS * 50.0), cos(uT * 0.9 + aS * 70.0)) * sw * 0.32;
          p += sin(vec3(uT * 2.0 + aS * 30.0, uT * 1.7 + aS * 80.0, uT * 1.4)) * 0.006;
          vec4 v = modelViewMatrix * vec4(p, 1.0);
          float d = max(-v.z, 0.05);
          vC = mix(vec3(1.0, 0.72, 0.30), aCol * 1.9 + vec3(0.05, 0.03, 0.0), uColour * e);
          vA = smoothstep(0.0, 0.22, uForm + aS * 0.05) * (0.35 + 0.65 * e) * smoothstep(0.05, 0.7, d);
          gl_PointSize = clamp(uPx * (0.013 + aS * 0.014) / d, 1.0, 26.0);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vA; uniform float uFade;
        void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * vA * uFade, smoothstep(0.5, 0.08, r) * 0.85); }`,
    });
    const glow = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `varying vec2 vUv; uniform float uK;
        void main(){ float r = length(vUv) * 2.0; vec3 c = vec3(0.0, 0.62, 0.46) * exp(-r * r * 7.0) + vec3(0.05, 0.25, 0.7) * exp(-r * r * 30.0) + vec3(0.5, 0.36, 0.1) * exp(-pow((r - 0.42) * 9.0, 2.0)) * 0.35;
          gl_FragColor = vec4(c * uK * smoothstep(1.0, 0.6, r), 1.0); }`,
    });
    const sheet = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: { uO: { value: 1 } },
      vertexShader: "void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: "uniform float uO; void main(){ gl_FragColor = vec4(0.0012, 0.0018, 0.0018, uO); }",
    });
    return { geo, mat, glow, sheet };
  }, [points]);
  useEffect(() => () => { made?.geo.dispose(); made?.mat.dispose(); made?.glow.dispose(); made?.sheet.dispose(); }, [made]);

  useFrame(({ camera, clock, size, viewport }) => {
    const g = group.current;
    if (!g || !made) return;
    if (stage.introStart < 0) { stage.introStart = clock.elapsedTime; setIntro("playing"); }
    const t = clock.elapsedTime - stage.introStart;
    const cam = camera as THREE.PerspectiveCamera;
    const push = smoothstep(2.5, 3.65, t);
    const fall = push * push;
    const portrait = size.width / size.height < 0.9;
    const z = THREE.MathUtils.lerp(portrait ? -10.5 : -8.2, 0.6, fall);
    const s = 0.92;
    // camera space, re-centred so the off-axis lens of the hero shot does not matter
    const off = new THREE.Vector3((cam.projectionMatrix.elements[8] * z) / cam.projectionMatrix.elements[0], (cam.projectionMatrix.elements[9] * z) / cam.projectionMatrix.elements[5], 0);
    const lift = THREE.MathUtils.lerp(0.62, 0, smoothstep(2.3, 3.0, t));
    g.position.set(off.x, off.y + lift - EYE_Y * s, z).applyMatrix4(cam.matrixWorld);
    g.quaternion.copy(cam.quaternion);
    g.rotateY(Math.sin(t * 0.9 - 0.5) * 0.5 * (1 - push));
    g.rotateZ((Math.sin(t * 0.7) * 0.05 + 0.03) * (1 - push));
    g.scale.setScalar(s);

    const u = made.mat.uniforms;
    u.uT.value = t;
    u.uForm.value = Math.min(1, Math.max(0, (t - 0.1) / 1.65));
    u.uColour.value = smoothstep(0.9, 1.9, t);
    u.uFade.value = 1 - smoothstep(3.35, 3.65, t);
    u.uPx.value = (size.height * viewport.dpr) / (2 * Math.tan((cam.fov * Math.PI) / 360));
    made.glow.uniforms.uK.value = smoothstep(0.85, 1.9, t) * (1 - smoothstep(3.2, 3.6, t)) * (0.9 + 0.1 * Math.sin(t * 5));
    made.sheet.uniforms.uO.value = 1 - smoothstep(2.95, 3.6, t);
    if (t > INTRO_SECONDS) setIntro("done");
  }, 0);

  if (!made) return null;
  return (
    <>
      <mesh material={made.sheet} frustumCulled={false} renderOrder={997}><planeGeometry args={[2, 2]} /></mesh>
      <group ref={group}>
        <mesh position={[0, EYE_Y, -0.05]} material={made.glow} renderOrder={998} frustumCulled={false}><planeGeometry args={[2.3, 2.6]} /></mesh>
        <points geometry={made.geo} material={made.mat} renderOrder={999} frustumCulled={false} />
      </group>
    </>
  );
}
