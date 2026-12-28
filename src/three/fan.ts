import * as THREE from "three";

/** Layout of the ten service feathers. The camera uses it too, to find an eye to dive into. */
export const FAN_COUNT = 10;
const SPREAD = 1.13;
const REACH = 3.55;

export function fanPose(i: number, open: number) {
  const f = (i / (FAN_COUNT - 1)) * 2 - 1;
  const angle = -f * SPREAD * open;
  const z = 0.05 * (FAN_COUNT / 2 - Math.abs(i - (FAN_COUNT - 1) / 2)) + i * 0.012;
  const dir = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0);
  return { angle, z, centre: dir.clone().multiplyScalar(REACH).setZ(z), eye: dir.clone().multiplyScalar(REACH + 2.16).setZ(z) };
}
