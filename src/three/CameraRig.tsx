"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { fanPose } from "./fan";
import { smoothstep, stage, stationNow, useStage } from "./stage";

/** Stations are stacked: scrolling down the page really does carry the camera down. */
export const STATION_GAP = 34;

/** Orbit around a target. `shift` slides the subject sideways by a fraction of the screen. */
type Pose = { az: number; el: number; dist: number; tx: number; ty: number; tz: number; shift: number; lift: number; fov: number };

/** The bird faces this way, so the camera ends its walk looking it in the eye. */
export const BIRD_YAW = -0.98;

const lerp = THREE.MathUtils.lerp;

function pose(station: number, portrait: boolean): Pose {
  const p = stage.inner;
  switch (station) {
    case 0: {
      const walk = smoothstep(0, 0.6, p.about);
      const settle = smoothstep(0.55, 1, p.about);
      return {
        az: lerp(portrait ? -0.12 : 0.02, BIRD_YAW, walk) + Math.sin(settle * Math.PI) * 0.05,
        el: lerp(0.05, 0.02, walk) + 0.05 * settle,
        dist: lerp(portrait ? 23 : 17.5, portrait ? 40 : 28.5, walk),
        tx: 0, ty: lerp(portrait ? 3.4 : 3.55, 6.0, walk), tz: 0,
        shift: portrait ? 0 : lerp(0.205, 0.19, smoothstep(0.35, 0.8, p.about)),
        lift: portrait ? lerp(-0.16, 0, walk) : 0,
        fov: 30,
      };
    }
    case 1:
      return { az: -0.12 + p.services * 0.16, el: 0.08, dist: portrait ? 25 : 20, tx: 0, ty: portrait ? 3.6 : 3.3, tz: 0, shift: portrait ? 0 : 0.215, lift: portrait ? -0.24 : 0, fov: 30 };
    case 2:
      return { az: 0, el: 0.05, dist: portrait ? 15 : 12, tx: 0, ty: 0, tz: 0, shift: portrait ? 0 : 0.225, lift: portrait ? -0.2 : 0, fov: 32 };
    case 3:
      return { az: 0.1, el: 0, dist: 14, tx: 0, ty: 0, tz: 0, shift: 0, lift: 0, fov: 30 };
    case 4: {
      const k = p.process;
      return { az: lerp(-0.55, 0.42, k), el: lerp(0.16, 0.04, k), dist: portrait ? 15 : 10.5, tx: 0, ty: lerp(-8.6, 8.2, k), tz: 0, shift: portrait ? 0.12 : 0.2, lift: 0, fov: 32 };
    }
    case 5:
      return { az: -0.1, el: 0, dist: 14, tx: 0, ty: 0, tz: 0, shift: 0, lift: 0, fov: 30 };
    default:
      return { az: 0.05, el: 0.03, dist: portrait ? 14 : 11.5, tx: 0, ty: 0.45, tz: 0, shift: portrait ? 0.2 : 0.3, lift: 0, fov: 30 };
  }
}

const A = new THREE.Vector3();
const FOCUS = new THREE.Vector3();
/** Where the camera really is between stations, after easing. The hall outside moves with it. */
export const rig = { station: 0 };
/** World point the lens is focused on, read by the depth-of-field pass. */
export const focusPoint = new THREE.Vector3(0, 4, 0);

export function CameraRig() {
  const s = useRef({ az: 0.02, el: 0.05, px: 0, py: 0, dive: 0, station: 0 });

  useFrame(({ camera, size, viewport }, dtRaw) => {
    const cam = camera as THREE.PerspectiveCamera;
    const dt = Math.min(dtRaw, 0.05), st = s.current;
    const portrait = size.width / size.height < 0.9;

    st.station = THREE.MathUtils.damp(st.station, stationNow(), 7, dt);
    rig.station = st.station;
    const i = Math.floor(st.station + 1e-4), f = st.station - i;
    const a = pose(i, portrait), b = pose(i + 1, portrait);
    const q = Object.fromEntries((Object.keys(a) as (keyof Pose)[]).map((k) => [k, lerp(a[k], b[k], f)])) as Pose;

    st.px = THREE.MathUtils.damp(st.px, stage.pointer.x, 2.4, dt);
    st.py = THREE.MathUtils.damp(st.py, stage.pointer.y, 2.4, dt);
    const az = q.az + st.px * 0.045, el = q.el - st.py * 0.025;
    const y0 = -STATION_GAP * st.station;

    FOCUS.set(q.tx, q.ty + y0, q.tz);
    A.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(q.dist).add(FOCUS);

    // Choosing a service: fall into the eye of its feather.
    const diving = useStage.getState().diving;
    st.dive = THREE.MathUtils.damp(st.dive, diving === null ? 0 : 1, 3.6, dt);
    if (st.dive > 0.001 && diving !== null) {
      const eye = fanPose(diving, 1).eye;
      const k = st.dive * st.dive;
      FOCUS.lerp(eye.setY(eye.y - STATION_GAP), Math.min(1, st.dive * 1.3));
      A.lerp(eye.clone().add(new THREE.Vector3(0, 0, 0.7)), k);
    }

    cam.position.copy(A);
    cam.lookAt(FOCUS);
    cam.fov = q.fov;
    const sx = q.shift * (1 - st.dive);
    cam.setViewOffset(size.width, size.height, -sx * size.width, -q.lift * size.height, size.width, size.height);
    void viewport;
    focusPoint.lerp(i === 0 && f < 0.5 ? A.set(FOCUS.x, FOCUS.y + 0.6, FOCUS.z).lerp(cam.position, 0.06) : FOCUS, 1 - Math.exp(-6 * dt));
  });
  return null;
}
