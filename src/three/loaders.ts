"use client";

import { useGLTF } from "@react-three/drei";
import { useLoader, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";

const DRACO = "/decoders/draco/";
let shared: KTX2Loader | null = null;

/** One texture decoder for the whole site: its workers are not cheap. */
function ktx2(gl: THREE.WebGLRenderer) {
  shared ??= new KTX2Loader().setTranscoderPath("/decoders/ktx2/").setWorkerLimit(2);
  return shared.detectSupport(gl);
}

/** GLB with Draco geometry and KTX2 textures, both decoded by files we host ourselves. */
export function useModel(url: string) {
  const gl = useThree((s) => s.gl);
  return useGLTF(url, DRACO, false, (loader) => {
    (loader as unknown as GLTFLoader).setKTX2Loader(ktx2(gl));
  });
}

export function useKtx2(url: string, srgb: boolean) {
  const gl = useThree((s) => s.gl);
  const tex = useLoader(ktx2(gl), url);
  return useMemo(() => {
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }, [tex, srgb]);
}
