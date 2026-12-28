"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { alphaBoost, IRIDESCENCE } from "./glsl";
import { useModel } from "./loaders";
import { stage, useStage, type Tier } from "./stage";
import { Train } from "./Train";

const MODEL = { high: "/models/peacock.glb", lite: "/models/peacock-lite.glb" } as const;

/** A joint we can turn in the bird's own space, whatever its rest rotation is. */
type Joint = { node: THREE.Object3D; rest: THREE.Quaternion; parent: THREE.Quaternion; parentInv: THREE.Quaternion };

const E = new THREE.Euler();
const Q = new THREE.Quaternion();
function turn(j: Joint | undefined, x: number, y: number, z: number) {
  if (!j) return;
  Q.setFromEuler(E.set(x, y, z, "YXZ"));
  j.node.quaternion.copy(j.parentInv).multiply(Q).multiply(j.parent).multiply(j.rest);
}

function featherMaterial(src: THREE.MeshStandardMaterial, tier: Tier, uniforms: Record<string, THREE.IUniform>) {
  const m = new THREE.MeshPhysicalMaterial({
    map: src.map,
    normalMap: src.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    vertexColors: true,
    roughness: 0.46,
    metalness: 0.42,
    side: THREE.DoubleSide,
    alphaTest: 0.42,
    alphaToCoverage: tier === "high",
    envMapIntensity: 1.15,
    ...(tier === "high" ? { sheen: 0.55, sheenRoughness: 0.42, sheenColor: new THREE.Color("#0e6f8e") } : {}),
  });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec2 uv1;
        uniform float uTime, uRuffle;`)
      // uv1.x is a random id for each feather; uv1.y runs tip to root (glTF flips V)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float mwT = (1.0 - uv1.y) * (1.0 - uv1.y);
        float mwP = uv1.x * 6.2831;
        float mwGust = sin(uTime * 1.3 + position.y * 1.1 + mwP * 0.35) * 0.5 + 0.5;
        float mwLift = (sin(uTime * (1.6 + uv1.x) + mwP) * 0.006 + mwGust * 0.010) * mwT;
        transformed += objectNormal * (mwLift + uRuffle * 0.085 * mwT * (0.55 + 0.45 * sin(uTime * 21.0 + mwP)));`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${IRIDESCENCE}`)
      .replace("#include <map_fragment>", `#include <map_fragment>\n${alphaBoost(1024, 1024)}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          float mwBlue = smoothstep(0.02, 0.16, max(diffuseColor.b, diffuseColor.g) - diffuseColor.r);
          diffuseColor.rgb = mwPlume(diffuseColor.rgb, saturate(dot(normal, normalize(vViewPosition))), mwBlue);
          metalnessFactor *= 0.35 + 0.65 * mwBlue;
        }`);
  };
  m.customProgramCacheKey = () => `mw-body-${tier}`;
  return m;
}

export function Peacock({ tier }: { tier: Exclude<Tier, "static"> }) {
  const { scene } = useModel(MODEL[tier]);
  const setReady = useStage((s) => s.setSceneReady);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uRuffle: { value: 0 } }), []);
  const root = useRef<THREE.Group>(null);

  const { joints, chest, lids, materials } = useMemo(() => {
    scene.updateMatrixWorld(true);
    const inv = scene.getWorldQuaternion(new THREE.Quaternion()).invert();
    const joint = (name: string): Joint | undefined => {
      const node = scene.getObjectByName(name);
      if (!node?.parent) return undefined;
      const parent = node.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(inv);
      return { node, rest: node.quaternion.clone(), parent, parentInv: parent.clone().invert() };
    };
    const made: THREE.Material[] = [];
    scene.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      mesh.castShadow = tier === "high" && mesh.name !== "BodyFeathers";
      mesh.receiveShadow = tier === "high";
      const src = mesh.material as THREE.MeshStandardMaterial;
      if (src.name === "Feathers") mesh.material = featherMaterial(src, tier, uniforms);
      else if (src.name === "Eyes")
        mesh.material = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 });
      else if (src.name === "Skin") mesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66 });
      else if (src.name === "Beak") mesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, envMapIntensity: 0.9 });
      else if (src.name === "Legs") mesh.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58 });
      if (mesh.material !== src) made.push(mesh.material as THREE.Material);
    });
    return {
      joints: { neck1: joint("neck1"), neck2: joint("neck2"), neck3: joint("neck3"), head: joint("head"), crest: joint("crest"), body: joint("body") },
      chest: scene.getObjectByName("chest"),
      lids: (["LidL", "LidR"] as const).map((n, i) => ({ j: joint(n), dir: i === 0 ? -1 : 1 })),
      materials: made,
    };
  }, [scene, tier, uniforms]);

  useEffect(() => { setReady(); return () => materials.forEach((m) => m.dispose()); }, [materials, setReady]);

  const mind = useRef({ yaw: 0, pitch: 0, roll: 0, gazeY: 0, gazeP: 0, gazeR: 0, next: 1, blink: 2.2, blinkAt: -1, crest: 0, crestV: 0, ruffle: 9, ruffleAt: -9 });

  useFrame(({ clock }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), t = clock.elapsedTime, m = mind.current;
    uniforms.uTime.value = t;

    // Birds do not drift their heads around. They look, hold still, then look again.
    if (t > m.next) {
      m.gazeY = (Math.random() - 0.5) * 0.44;
      m.gazeP = (Math.random() - 0.5) * 0.16;
      m.gazeR = (Math.random() - 0.5) * 0.14;
      m.next = t + 1.4 + Math.random() * 2.6;
      if (Math.random() < 0.35) m.blink = Math.min(m.blink, t + 0.05);
    }
    const attention = 1 - stage.inner.about * 0.35;
    const yaw = m.gazeY + stage.pointer.x * 0.52 * attention;
    const pitch = m.gazeP - stage.pointer.y * 0.24 * attention;
    const before = m.yaw;
    m.yaw = THREE.MathUtils.damp(m.yaw, yaw, 6.5, dt);
    m.pitch = THREE.MathUtils.damp(m.pitch, pitch, 6.5, dt);
    m.roll = THREE.MathUtils.damp(m.roll, m.gazeR, 5, dt);

    const breath = Math.sin(t * 1.55);
    turn(joints.body, breath * 0.006, 0, 0);
    turn(joints.neck1, m.pitch * 0.14 - breath * 0.012, m.yaw * 0.14, 0);
    turn(joints.neck2, m.pitch * 0.18, m.yaw * 0.2, 0);
    turn(joints.neck3, m.pitch * 0.26 + breath * 0.008, m.yaw * 0.26, m.roll * 0.3);
    turn(joints.head, m.pitch * 0.5, m.yaw * 0.5, m.roll);
    if (chest) chest.scale.setScalar(1 + breath * 0.014);

    // crest: a light spring that trails behind the head
    m.crestV += (-(m.yaw - before) * 9 - m.crest * 90 * dt - m.crestV * 7 * dt);
    m.crest = THREE.MathUtils.clamp(m.crest + m.crestV * dt, -0.12, 0.12);
    turn(joints.crest, Math.abs(m.crest) * 0.5, 0, m.crest + Math.sin(t * 2.1) * 0.008);

    // blink: 150 ms, every few seconds
    if (m.blinkAt < 0 && t > m.blink) m.blinkAt = t;
    let shut = 0;
    if (m.blinkAt >= 0) {
      const k = (t - m.blinkAt) / 0.17;
      shut = Math.sin(Math.min(1, k) * Math.PI);
      if (k >= 1) { m.blinkAt = -1; m.blink = t + 2.4 + Math.random() * 4; }
    }
    for (const { j, dir } of lids) {
      if (!j) continue;
      j.node.visible = shut > 0.06;
      turn(j, 0, 0, dir * shut * 1.35);
    }

    // now and then the whole coat lifts and settles
    if (t > m.ruffle) { m.ruffleAt = t; m.ruffle = t + 14 + Math.random() * 12; }
    const r = (t - m.ruffleAt) / 1.1;
    uniforms.uRuffle.value = r < 1 ? Math.sin(r * Math.PI) ** 2 : 0;
  });

  return (
    <group ref={root}>
      <primitive object={scene} />
      <Train tier={tier} />
    </group>
  );
}
