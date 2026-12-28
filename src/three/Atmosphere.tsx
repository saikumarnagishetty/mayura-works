"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { rig, STATION_GAP } from "./CameraRig";
import { useModel } from "./loaders";
import { smoothstep, stage, stationNow, type Tier } from "./stage";

/**
 * Each floor of the hall: how bright, how far round it has turned, how far out of focus, and the
 * colour of its night. The first is the show; the ones people read on are dim and soft.
 */
const FLOORS = ([
  [1.2, 0.075, 0, "#ffffff"], [0.42, 0.3, 2.6, "#a9c4ff"], [0.44, 0.55, 2.8, "#9fb8ff"], [0.26, 0.13, 3.4, "#a6ffe6"],
  [0.5, 0.8, 2.6, "#a8ffe0"], [0.22, 0.46, 3.6, "#a9d8ff"], [0.34, 0.71, 2.4, "#b4c8ff"],
] as const).map(([light, turn, soft, tint]) => ({ light, turn, soft, tint: new THREE.Color(tint) }));

/**
 * The hall around the bird: a photograph-like render from scripts/assets/build_palace.py, wrapped
 * round the camera. Each station is one floor of it, so scrolling carries the visitor down the building.
 */
export function Hall({ tier }: { tier: Exclude<Tier, "static"> }) {
  const map = useLoader(THREE.TextureLoader, tier === "high" ? "/textures/hall.webp" : "/textures/hall-lite.webp");
  const mat = useMemo(() => {
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return new THREE.ShaderMaterial({
      side: THREE.BackSide, depthTest: false, depthWrite: false,
      uniforms: { uMap: { value: map }, uFloor: { value: 0 }, uLight: { value: new THREE.Vector2() }, uSoft: { value: 0 }, uTint: { value: new THREE.Color() }, uTurn: { value: 0 }, uTime: { value: 0 }, uIn: { value: 0 }, uAspect: { value: 1.7 }, uGlow: { value: 1 } },
      vertexShader: /* glsl */ `
        varying vec3 vD; varying float vU;
        void main(){ vD = position; vU = uv.x; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vD; varying float vU;
        uniform sampler2D uMap; uniform float uFloor, uTurn, uTime, uIn, uGlow, uSoft; uniform vec2 uLight; uniform vec3 uTint;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          float el = asin(clamp(normalize(vD).y, -1.0, 1.0));
          // the picture covers 25.2 degrees below the horizon to 36 above; floors repeat below it.
          // it is shown at about half its angle, as if the hall were twice as far away
          float v = (el * 1.85 + 0.4398) / 1.0681 - uFloor;
          float u = vU * 2.0 + uTurn;
          float k = v - floor(v);
          vec3 c = texture2D(uMap, vec2(u, v), uSoft).rgb;
          // lamps and flames get their true brightness back, so they bloom, and they breathe a little
          float lum = dot(c, vec3(0.3, 0.55, 0.15));
          float fire = smoothstep(0.55 - uSoft * 0.1, 0.95 - uSoft * 0.13, lum) * smoothstep(0.02, 0.2, c.r - c.b * 0.92 + 0.12);
          float low = 1.0 - smoothstep(0.16, 0.24, k); // the row of oil lamps on the floor
          vec3 flame = mix(vec3(1.0, 0.80, 0.52), vec3(1.0, 0.50, 0.15), low);
          c = mix(c * uTint, c * flame * (2.5 + 0.5 * sin(uTime * 7.0 + floor(u * 84.0) * 2.4) * low), fire);
          // rich, not neon: a little more colour in the mid tones only
          c = max(mix(vec3(lum), c, 1.12), 0.0);
          float slab = smoothstep(0.0, 0.07, k) * smoothstep(1.0, 0.86, k);
          float light = floor(v) >= -floor(uFloor + 0.0001) ? uLight.x : uLight.y;
          c *= slab * light;
          c += vec3(0.0012, 0.0052, 0.0064) * uGlow;
          c += (h(gl_FragCoord.xy) - 0.5) / 700.0;
          gl_FragColor = vec4(max(c, 0.0) * uIn, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }, [map]);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ clock }, dt) => {
    const s = rig.station, i = Math.min(6, Math.floor(s + 1e-4)), f = Math.max(0, s - i), u = mat.uniforms;
    const a = FLOORS[i], b = FLOORS[Math.min(6, i + 1)], mid = smoothstep(0, 1, f);
    const open = smoothstep(0.2, 0.8, stage.inner.about) * (1 - Math.min(1, s));
    u.uFloor.value = s;
    u.uTurn.value = THREE.MathUtils.lerp(a.turn, b.turn, mid);
    u.uSoft.value = THREE.MathUtils.lerp(a.soft, b.soft, mid);
    u.uTint.value.copy(a.tint).lerp(b.tint, mid);
    u.uLight.value.set(a.light * (1 - open * 0.45), b.light);
    u.uTime.value = clock.elapsedTime;
    u.uIn.value = Math.min(1, u.uIn.value + Math.min(dt, 0.05) / 1.4);
  });
  return <mesh material={mat} frustumCulled={false} renderOrder={-100}><sphereGeometry args={[1, 96, 48]} /></mesh>;
}

/** Gold dust in an endless box that wraps around the camera. */
export function Dust({ count }: { count: number }) {
  const { geometry, material } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3), s = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      p[i * 3] = Math.random() * 30; p[i * 3 + 1] = Math.random() * 20; p[i * 3 + 2] = Math.random() * 26;
      s[i] = Math.random();
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("aS", new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aS; uniform float uTime, uPx; uniform vec3 uCam; varying float vA;
        void main(){
          vec3 b = vec3(30.0, 20.0, 26.0);
          vec3 q = position + vec3(sin(uTime * 0.11 + aS * 40.0) * 0.9, uTime * (0.05 + aS * 0.09), cos(uTime * 0.09 + aS * 60.0) * 0.8);
          q = mod(q - uCam + b * 0.5, b) - b * 0.5 + uCam;
          vec4 v = viewMatrix * vec4(q, 1.0);
          float d = -v.z;
          vA = smoothstep(0.8, 3.0, d) * smoothstep(19.0, 10.0, d) * (0.35 + 0.65 * sin(uTime * (0.6 + aS) + aS * 90.0) * 0.5 + 0.3);
          gl_PointSize = uPx * (0.012 + aS * aS * 0.03) / max(d, 0.5);
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.76, 0.36) * vA * 0.75, smoothstep(0.5, 0.0, r)); }`,
    });
    return { geometry: g, material: m };
  }, [count]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useFrame(({ clock, camera, size, viewport }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
    material.uniforms.uCam.value.copy(camera.position);
    material.uniforms.uPx.value = (size.height * viewport.dpr) / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360));
  });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/** Shafts of light falling across the bird. */
export function Rays() {
  const ref = useRef<THREE.Group>(null);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uK: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float uTime, uK;
      float n(float x){ float i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f); return mix(fract(sin(i*91.17)*47453.5), fract(sin((i+1.0)*91.17)*47453.5), f); }
      void main(){
        float x = (vUv.x - 0.5) / mix(0.42, 1.0, 1.0 - vUv.y) + 0.5;
        float edge = smoothstep(0.0, 0.3, x) * smoothstep(1.0, 0.7, x);
        float beam = pow(n(x * 7.0 + uTime * 0.05), 1.6) * 0.7 + n(x * 19.0 - uTime * 0.07) * 0.3;
        float fall = smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
        gl_FragColor = vec4(vec3(1.0, 0.84, 0.56) * edge * beam * fall * 0.05 * uK, 1.0);
      }`,
  }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ clock }) => {
    const k = 1 - smoothstep(0, 0.6, stage.enter.services);
    if (ref.current) ref.current.visible = k > 0.01;
    mat.uniforms.uTime.value = clock.elapsedTime;
    mat.uniforms.uK.value = k;
  });
  return (
    <group ref={ref}>
      {[[-0.5, 6.2, -2.8, -0.52, 9], [3.4, 6.4, -4.4, -0.46, 11], [-4.6, 6.2, -5.5, -0.58, 10]].map(([x, y, z, r, w], i) => (
        <mesh key={i} position={[x, y, z]} rotation={[0, 0.2, r]} material={mat}><planeGeometry args={[w, 20]} /></mesh>
      ))}
    </group>
  );
}

/** Lights travel with the camera, so every station is lit by the same studio. They rise once the bird is ready. */
export function Lights({ tier, on }: { tier: Exclude<Tier, "static">; on: boolean }) {
  const room = useLoader(HDRLoader, "/textures/hall-light.hdr");
  const group = useRef<THREE.Group>(null);
  const key = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const up = useRef(0);
  useFrame(({ scene }, dt) => {
    const s = stationNow();
    up.current = Math.min(1, up.current + (on || s > 0.4 ? Math.min(dt, 0.12) / 1.7 : 0));
    if (group.current) {
      group.current.position.y = -STATION_GAP * s;
      // rim lights first, so the outline appears before the bird does
      for (const l of group.current.children) {
        if (!(l as THREE.Light).isLight) continue;
        const light = l as THREE.Light;
        light.userData.full ??= light.intensity;
        light.intensity = light.userData.full * (l === key.current ? smoothstep(0.35, 1, up.current) : smoothstep(0, 0.6, up.current));
      }
    }
    scene.environmentIntensity = 0.8 * smoothstep(0.25, 1, up.current);
    // as the camera walks round, the key light follows so the open train is lit from the front
    const w = smoothstep(0, 0.6, stage.inner.about) * (1 - Math.min(1, s));
    if (key.current) {
      key.current.position.set(THREE.MathUtils.lerp(-5.5, -9, w), 11, THREE.MathUtils.lerp(8.5, 8, w));
      key.current.shadow.autoUpdate = s < 0.6; // nothing further down casts a shadow
    }
  });
  return (
    <>
      <group ref={group}>
        <primitive object={target} position={[0, 3.4, 0]} />
        <directionalLight ref={key} target={target} castShadow={tier === "high"} intensity={3.1} color="#ffe9c8" shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.03}>
          <orthographicCamera attach="shadow-camera" args={[-5, 5, 6, -5, 2, 26]} />
        </directionalLight>
        {/* cinematic rim: cool from behind, warm gold from low right */}
        <directionalLight target={target} position={[7, 7, -9]} intensity={3.6} color="#7fd6ff" />
        <directionalLight target={target} position={[-9, 4, -6]} intensity={1.5} color="#36c9a4" />
        <directionalLight target={target} position={[8, -1, 5]} intensity={0.55} color="#d4af37" />
        <pointLight position={[-1.6, 7.2, 4.6]} intensity={16} distance={6.5} decay={2} color="#fff1d8" />
        <ambientLight intensity={0.16} color="#8fb7c0" />
      </group>
      {/* image-based light: the hall itself, measured in the same render as the backdrop, plus two soft boxes */}
      <Environment resolution={tier === "high" ? 256 : 128} frames={1}>
        <mesh scale={[-60, 60, 60]}><sphereGeometry args={[1, 48, 24]} /><meshBasicMaterial map={room} side={THREE.FrontSide} toneMapped={false} /></mesh>
        <Lightformer form="rect" intensity={3.4} color="#ffeccd" position={[-6, 6, 5]} scale={[5, 7, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={2.6} color="#58c7ff" position={[7, 3, -5]} scale={[3, 9, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.8} color="#13b98f" position={[-8, 0, -4]} scale={[3, 8, 1]} target={[0, 0, 0]} />
        <Lightformer form="ring" intensity={2.2} color="#d4af37" position={[4, 7, 6]} scale={2.4} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={0.7} color="#2a63d8" position={[0, -6, 2]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
      </Environment>
    </>
  );
}

/** Carved basalt with gold collars. Smudges and fine scratches keep it from looking computer-clean. */
export function Plinth({ shadows }: { shadows: boolean }) {
  const { scene } = useModel("/models/plinth.glb");
  const wear = useLoader(THREE.TextureLoader, "/textures/surface.webp");
  useMemo(() => {
    wear.wrapS = wear.wrapT = THREE.RepeatWrapping;
    wear.repeat.set(1, 2);
    wear.needsUpdate = true;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const gold = (m.material as THREE.Material).name === "Gold";
      m.material = gold
        ? new THREE.MeshStandardMaterial({ name: "Gold", color: "#d4af37", metalness: 1, roughness: 0.42, roughnessMap: wear, bumpMap: wear, bumpScale: 0.35 })
        : new THREE.MeshPhysicalMaterial({ name: "Basalt", color: "#0d1212", metalness: 0.1, roughness: 0.78, roughnessMap: wear, bumpMap: wear, bumpScale: 0.6, clearcoat: 0.35, clearcoatRoughness: 0.3 });
      m.receiveShadow = shadows;
      m.castShadow = false;
    });
  }, [scene, wear, shadows]);
  return <primitive object={scene} />;
}
