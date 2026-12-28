/**
 * Turns assets/source into web-ready files in public/:
 *   models/peacock.glb, peacock-lite.glb, plinth.glb, feather.glb   Draco geometry, KTX2 textures
 *   textures/train-*.ktx2, surface.webp, hall*.webp, bay.webp, hall-light.hdr
 *   decoders/draco, decoders/ktx2                                   self-hosted decoders
 */
import { Document, NodeIO } from "@gltf-transform/core";
import { KHRDracoMeshCompression, KHRTextureBasisu } from "@gltf-transform/extensions";
import { dedup, draco, prune, weld } from "@gltf-transform/functions";
import draco3d from "draco3dgltf";
import { encodeToKTX2 } from "ktx2-encoder";
import sharp from "sharp";
import { cp, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SRC = "assets/source", TEX = `${SRC}/textures`;
for (const d of ["public/models", "public/textures", "public/decoders/draco"])
  await mkdir(d, { recursive: true });

const io = new NodeIO()
  .registerExtensions([KHRDracoMeshCompression, KHRTextureBasisu])
  .registerDependencies({
    "draco3d.encoder": await draco3d.createEncoderModule(),
    "draco3d.decoder": await draco3d.createDecoderModule(),
  });

const imageDecoder = async (buffer) => {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8Array(data) };
};

/** Colour: sRGB. Normals: linear, high-quality UASTC so lighting stays clean. */
async function toKtx2(input, { width, height, normal = false, uastc = normal, quality = 220 }) {
  const png = await sharp(input).resize(width, height, { fit: "fill", kernel: "lanczos3" }).png().toBuffer();
  // the encoder prints every mip slice; keep the log readable
  const log = console.log;
  console.log = () => {};
  return encodeToKTX2(new Uint8Array(png), {
    imageDecoder,
    generateMipmap: true,
    isUASTC: uastc,
    needSupercompression: uastc,
    enableRDO: uastc,
    rdoQualityLevel: normal ? 1.5 : 1,
    qualityLevel: quality,
    compressionLevel: 2,
    isPerceptual: !normal,
    isSetKTX2SRGBTransferFunc: !normal,
    isNormalMap: normal && !uastc,
  }).finally(() => { console.log = log; });
}
const report = async (f) => console.log(f.padEnd(40), `${((await stat(f)).size / 1024).toFixed(0)} KB`);

const dracoOptions = { method: "edgebreaker", quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8, quantizeGeneric: 10 };

/* ---------- the bird ---------- */
async function bird(name, size) {
  const doc = await io.read(`${SRC}/${name}.glb`);
  await doc.transform(dedup(), weld(), prune({ keepAttributes: true }));
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  for (const t of doc.getRoot().listTextures()) {
    const normal = /normal/i.test(t.getName() + t.getURI());
    const file = normal ? "contour-atlas-normal.png" : "contour-atlas.png";
    t.setImage(await toKtx2(await readFile(`${TEX}/${file}`), { width: size, height: size, normal }));
    t.setMimeType("image/ktx2").setURI("").setName(normal ? "contour-normal" : "contour");
  }
  await doc.transform(draco(dracoOptions));
  await io.write(`public/models/${name}.glb`, doc);
  await report(`public/models/${name}.glb`);
}

/* ---------- the plinth ---------- */
async function plinth() {
  const doc = await io.read(`${SRC}/plinth.glb`);
  await doc.transform(dedup(), weld(), prune({ keepAttributes: true }), draco(dracoOptions));
  await io.write("public/models/plinth.glb", doc);
  await report("public/models/plinth.glb");
}

/* ---------- one hero feather, used in the intro, services, process and footer ---------- */
async function feather() {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const ROWS = 72, COLS = 9, LEN = 6, WID = 1;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= ROWS; j++)
    for (let i = 0; i <= COLS; i++) {
      const u = i / COLS, v = j / ROWS, x = (u - 0.5) * 2;
      // a shallow gutter along the shaft and a slow curve down the length
      const z = 0.05 * Math.abs(x) ** 1.4 * Math.sin(Math.PI * Math.min(1, v * 1.05)) + 0.34 * (v - 0.55) ** 2;
      pos.push(x * WID * 0.5, (v - 0.5) * LEN, z);
      uv.push(u, 1 - v);
    }
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const a = j * (COLS + 1) + i, b = a + 1, c = a + COLS + 1, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  const N = pos.length / 3, normal = new Float32Array(N * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]].map((k) => k * 3);
    const e1 = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), e2 = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) normal[q + k] += n[k];
  }
  for (let q = 0; q < normal.length; q += 3) {
    const l = Math.hypot(normal[q], normal[q + 1], normal[q + 2]);
    for (let k = 0; k < 3; k++) normal[q + k] /= l;
  }
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
  doc.createExtension(KHRTextureBasisu).setRequired(true);
  const color = doc.createTexture("feather").setMimeType("image/ktx2")
    .setImage(await toKtx2(await readFile(`${TEX}/train-feather.png`), { width: 768, height: 4608, quality: 255 }));
  const nrm = doc.createTexture("feather-normal").setMimeType("image/ktx2")
    .setImage(await toKtx2(await readFile(`${TEX}/train-feather-normal.png`), { width: 384, height: 2304, normal: true }));
  const mat = doc.createMaterial("OcellusFeather").setBaseColorTexture(color).setNormalTexture(nrm)
    .setAlphaMode("MASK").setAlphaCutoff(0.4).setDoubleSided(true).setRoughnessFactor(0.45).setMetallicFactor(0.3);
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", acc("VEC3", new Float32Array(pos)))
    .setAttribute("NORMAL", acc("VEC3", normal))
    .setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv)))
    .setIndices(acc("SCALAR", new Uint16Array(idx)))
    .setMaterial(mat);
  const node = doc.createNode("Feather").setMesh(doc.createMesh("Feather").addPrimitive(prim));
  doc.createScene("Feather").addChild(node);
  await doc.transform(draco(dracoOptions));
  await io.write("public/models/feather.glb", doc);
  await report("public/models/feather.glb");
}

/* ---------- loose textures ---------- */
async function textures() {
  await writeFile("public/textures/train-color.ktx2", await toKtx2(await readFile(`${TEX}/train-feather.png`), { width: 384, height: 2304, quality: 240 }));
  await writeFile("public/textures/train-normal.ktx2", await toKtx2(await readFile(`${TEX}/train-feather-normal.png`), { width: 256, height: 1536, normal: true }));
  await sharp(`${TEX}/surface.png`).webp({ quality: 80 }).toFile("public/textures/surface.webp");
  // small PNG alpha map the intro samples to place its particles
  await sharp(`${TEX}/train-feather.png`).resize(96, 576).webp({ quality: 90, alphaQuality: 90 }).toFile("public/textures/feather-points.webp");
  // flat feather for the no-WebGL and reduced-motion layouts
  await sharp(`${TEX}/train-feather.png`).resize(320, 1920).webp({ quality: 82, alphaQuality: 88 }).toFile("public/textures/feather-flat.webp");
  for (const f of ["train-color.ktx2", "train-normal.ktx2", "surface.webp", "feather-points.webp", "feather-flat.webp"]) await report(`public/textures/${f}`);
}

/* ---------- the hall behind the bird, and the light it gives ---------- */
async function palace() {
  const band = sharp(`${SRC}/palace-band.png`);
  const { width, height } = await band.metadata();
  await band.clone().webp({ quality: 74, effort: 5 }).toFile("public/textures/hall.webp");
  await band.clone().resize(3072).webp({ quality: 72, effort: 5 }).toFile("public/textures/hall-lite.webp");
  // one quiet bay for the pages without a 3D scene: sign-in, legal, not found
  const w = Math.round(height * 1.6), left = Math.round(width / 12 * 3.02 - w / 2);
  await band.clone().extract({ left, top: 0, width: w, height }).resize(1600).blur(3.2).webp({ quality: 66 }).toFile("public/textures/bay.webp");
  await cp(`${SRC}/palace-light.hdr`, "public/textures/hall-light.hdr");
  for (const f of ["hall.webp", "hall-lite.webp", "bay.webp", "hall-light.hdr"]) await report(`public/textures/${f}`);
}

/* ---------- decoders, served from our own domain ---------- */
const lib = "node_modules/three/examples/jsm/libs";
for (const f of ["draco_decoder.js", "draco_decoder.wasm", "draco_wasm_wrapper.js"]) await cp(path.join(lib, "draco/gltf", f), `public/decoders/draco/${f}`);
await import("./basis-decoder.mjs");

/*
 * Each part is independent. With no arguments, they run as separate processes, two at a
 * time (the encoder is single-threaded and memory-hungry). Pass names to run only those.
 */
const parts = {
  peacock: () => bird("peacock", 1024),
  "peacock-lite": () => bird("peacock-lite", 512),
  feather,
  plinth,
  textures,
  palace,
};
const wanted = process.argv.slice(2);
if (wanted.length) {
  for (const p of wanted) await parts[p]();
} else {
  const queue = Object.keys(parts);
  const worker = async () => {
    for (let p = queue.shift(); p; p = queue.shift())
      await new Promise((ok, fail) =>
        spawn(process.execPath, [fileURLToPath(import.meta.url), p], { stdio: "inherit" })
          .on("exit", (code) => (code ? fail(new Error(`${p} failed`)) : ok())));
  };
  await Promise.all([worker(), worker()]);
}