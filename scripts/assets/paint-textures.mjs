/**
 * Paints every MAYURA WORKS feather texture, barb by barb.
 * All artwork is procedural and original, so there is no third-party licence to track.
 *
 *   node scripts/assets/paint-textures.mjs
 *
 * Output (assets/source/textures):
 *   train-feather.png          768 x 4608   colour + alpha of one ocellus feather
 *   train-feather-normal.png   768 x 4608   tangent-space normal
 *   contour-atlas.png          1024 x 1024  2x2 atlas: neck, back scale, wing bar, primary
 *   contour-atlas-normal.png   1024 x 1024
 *   surface.png                512 x 512    tileable smudges/scratches (roughness)
 */
import { createCanvas } from "@napi-rs/canvas";
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const OUT = path.resolve("assets/source/textures");
await mkdir(OUT, { recursive: true });

/* ---------- helpers ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => [0, 1, 2].map((i) => lerp(a[i], b[i], clamp(t)));
const scale = (c, k) => c.map((v) => clamp(v * k, 0, 255));
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

function noise1(seed) {
  const r = rng(seed);
  const v = Array.from({ length: 512 }, () => r() * 2 - 1);
  return (x) => {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return lerp(v[((i % 512) + 512) % 512], v[(((i + 1) % 512) + 512) % 512], u);
  };
}

/** Normal map from a height canvas (red channel), using a Sobel filter. */
async function saveNormal(canvas, file, width, height, strength) {
  const { data, info } = await sharp(await canvas.encode("png"))
    .resize(width, height, { kernel: "lanczos3" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const ch = info.channels;
  const at = (x, y) =>
    data[(clamp(y, 0, height - 1) * width + clamp(x, 0, width - 1)) * ch] / 255;
  const out = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx =
        (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) -
          at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) * strength;
      const dy =
        (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) -
          at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const o = (y * width + x) * 3;
      out[o] = (-dx / l * 0.5 + 0.5) * 255;
      out[o + 1] = (dy / l * 0.5 + 0.5) * 255;
      out[o + 2] = (1 / l * 0.5 + 0.5) * 255;
    }
  }
  await sharp(out, { raw: { width, height, channels: 3 } }).png().toFile(path.join(OUT, file));
}

/**
 * Colour + alpha. Transparent pixels are filled with nearby feather colour, so mip levels
 * and block compression never pull black into the feather edges.
 */
async function saveColour(canvas, file, width, height) {
  const png = await canvas.encode("png");
  const main = await sharp(png)
    .resize(width, height, { kernel: "lanczos3" })
    .ensureAlpha()
    .raw()
    .toBuffer();
  const small = await sharp(png)
    .resize(Math.round(width / 16), Math.round(height / 16), { kernel: "cubic" })
    .blur(3)
    .resize(width, height, { kernel: "cubic" })
    .ensureAlpha()
    .raw()
    .toBuffer();
  const out = Buffer.alloc(main.length);
  for (let i = 0; i < main.length; i += 4) {
    const a = main[i + 3] / 255;
    const t = smooth(0.0, 0.55, a);
    for (let c = 0; c < 3; c++) out[i + c] = lerp(small[i + c], main[i + c], t);
    out[i + 3] = main[i + 3];
  }
  await sharp(out, { raw: { width, height, channels: 4 } }).png().toFile(path.join(OUT, file));
}

/* ---------- 1. the ocellus feather: 1 unit wide, 6 units long ---------- */
export const EYE = { y: 5.16, a: 0.375, b: 0.47 };

const C = {
  pupil: hex("#0d0a4e"),
  pupilEdge: hex("#1649a5"),
  cyan: hex("#08a3ad"),
  teal: hex("#19c9b0"),
  copperDark: hex("#6d3c12"),
  copper: hex("#b8752a"),
  gold: hex("#c9a63c"),
  limeGold: hex("#8d9a35"),
  violet: hex("#5f4a52"),
  emerald: hex("#0f8f62"),
  green: hex("#3f8a35"),
  bronze: hex("#8a7a2c"),
  magenta: hex("#7a4a3c"),
  down: hex("#6b665a"),
};

function eyeMetric(x, y) {
  const dy = y - EYE.y;
  // egg shape: broader towards the tip, drawn in towards the shaft
  const a = EYE.a * (1 + 0.16 * clamp(dy / EYE.b, -1, 1));
  return Math.hypot(x / a, dy / EYE.b);
}
function pupilMetric(x, y) {
  // heart-shaped pupil, notched on the side facing the shaft
  const dy = y - (EYE.y + 0.015);
  const base = Math.hypot(x / 0.158, dy / 0.165);
  const notch = Math.exp(-((x / 0.05) ** 2) - ((dy + 0.17) / 0.09) ** 2);
  return base + notch * 1.1;
}

function trainColour(x, y, wobble, tipT) {
  const q = eyeMetric(x, y) + wobble * 0.035;
  const p = pupilMetric(x, y) + wobble * 0.05;
  let c;
  if (q < 1.75) {
    const outer = mix(C.emerald, C.green, smooth(1.3, 1.75, q));
    c = outer;
    c = mix(C.violet, c, smooth(1.13, 1.24, q));
    c = mix(C.gold, c, smooth(0.99, 1.1, q));
    c = mix(C.limeGold, c, smooth(0.9, 0.97, q));
    c = mix(mix(C.copperDark, C.copper, smooth(0.6, 0.9, q)), c, smooth(0.84, 0.9, q));
    c = mix(mix(C.cyan, C.teal, smooth(0.38, 0.6, q)), c, smooth(0.57, 0.66, q));
    c = mix(C.pupilEdge, c, smooth(1.0, 1.22, p));
    c = mix(C.pupil, c, smooth(0.72, 1.02, p));
  } else {
    c = mix(C.emerald, C.green, smooth(0, 0.35, tipT));
    c = mix(c, C.bronze, smooth(0.3, 0.75, tipT));
    c = mix(c, C.magenta, smooth(0.72, 1, tipT) * 0.75);
  }
  return mix(C.down, c, smooth(0.25, 1.1, y));
}

async function paintTrain() {
  const W = 768, H = 4608, SS = 1.5;
  const w = W * SS, h = H * SS, U = w; // pixels per unit
  const col = createCanvas(w, h), hgt = createCanvas(w, h);
  const g = col.getContext("2d"), n = hgt.getContext("2d");
  n.fillStyle = "#000";
  n.fillRect(0, 0, w, h);
  for (const ctx of [g, n]) { ctx.lineCap = "round"; ctx.lineJoin = "round"; }
  const X = (x) => (x + 0.5) * U;
  const Y = (y) => h - y * U; // v = 0 at the quill

  const r = rng(20261);
  const clumpL = noise1(11), clumpR = noise1(12), wob = noise1(13);
  const TIP = 5.93;

  const half = (y) => {
    if (y < 0.9) return lerp(0.12, 0.4, smooth(0.1, 0.9, y));
    if (y < 4.2) return 0.43;
    const t = (y - EYE.y) / (y > EYE.y ? 0.8 : 1.5);
    return 0.468 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t), 2.4))) + (y < EYE.y ? 0.02 : 0);
  };

  const strands = [];
  for (const side of [-1, 1]) {
    for (let y = 0.22; y < 4.15; y += lerp(0.026, 0.021, y / 4.2) * (0.75 + r() * 0.5))
      strands.push({ side, y, loose: true });
    for (let y = 4.15; y < TIP; y += lerp(0.0085, 0.0052, smooth(4.15, 4.8, y)) * (0.8 + r() * 0.4))
      strands.push({ side, y, loose: false });
  }
  strands.sort((p, q) => p.y - q.y);

  for (const s of strands) {
    const clump = (s.side < 0 ? clumpL : clumpR)(s.y * 5.5) * 0.5 + (s.side < 0 ? clumpL : clumpR)(s.y * 17 + 40) * 0.5;
    const tipward = smooth(4.4, TIP, s.y);
    let a = s.loose
      ? lerp(1.12, 0.92, s.y / 4.2) + clump * 0.2 + (r() - 0.5) * 0.12
      : lerp(0.92, 0.05, Math.pow(tipward, 1.25)) + clump * 0.035;
    const a0 = a;
    const bright = 0.8 + r() * 0.42;
    const phase = r() * 100;
    const ds = 0.017;
    let x = 0, y = s.y, len = 0;
    const maxLen = s.loose ? 0.52 * (0.72 + r() * 0.42) : 2;
    const reach = s.loose ? 1 : 0.9 + r() * 0.13;
    const pts = [[x, y]];
    while (len < maxLen) {
      a = a0 * (1 - (s.loose ? 0.62 : 0.32) * (len / 0.55));
      x += Math.sin(a) * ds;
      y += Math.cos(a) * ds;
      len += ds;
      if (y > 5.985 || x > half(y) * reach) break;
      pts.push([x, y]);
    }
    const N = pts.length - 1;
    if (N < 1) continue;
    for (let i = 0; i < N; i++) {
      const t = i / N;
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const wb = wob(phase + i * 0.35);
      const c = scale(trainColour(x0 * s.side, y0, wb, t), bright * (0.92 + wb * 0.1));
      const lw = (s.loose ? lerp(0.0062, 0.0026, t) : lerp(0.0088, 0.0052, t)) * U;
      const alpha = s.loose ? lerp(1, 0.75, t) : lerp(1, 0.82, smooth(0.82, 1, t));
      g.strokeStyle = css(c, alpha);
      g.lineWidth = lw;
      g.beginPath(); g.moveTo(X(x0 * s.side), Y(y0)); g.lineTo(X(x1 * s.side), Y(y1)); g.stroke();
      // fine bright ridge: this is what catches light on a real barb
      g.strokeStyle = css(mix(c, [255, 244, 205], 0.3), 0.34);
      g.lineWidth = lw * 0.32;
      g.stroke();
      n.strokeStyle = css([95, 95, 95]);
      n.lineWidth = lw; n.beginPath(); n.moveTo(X(x0 * s.side), Y(y0)); n.lineTo(X(x1 * s.side), Y(y1)); n.stroke();
      n.strokeStyle = css([225, 225, 225]);
      n.lineWidth = lw * 0.42; n.stroke();

      // barbules: the soft fringe that separates loose barbs
      const fringe = s.loose || t > 0.72;
      if (fringe) {
        const reps = s.loose ? 3 : 1;
        for (let k = 0; k < reps; k++) {
          for (const d of [-1, 1]) {
            const q = r();
            const bx = lerp(x0, x1, q), by = lerp(y0, y1, q);
            const dir = a + d * (0.62 + r() * 0.35);
            const bl = (s.loose ? lerp(0.031, 0.015, t) : 0.012) * (0.6 + r() * 0.7);
            const bc = scale(c, 0.78 + r() * 0.6);
            g.strokeStyle = css(bc, 0.72);
            g.lineWidth = 0.0019 * U;
            g.beginPath(); g.moveTo(X(bx * s.side), Y(by));
            g.lineTo(X((bx + Math.sin(dir) * bl) * s.side), Y(by + Math.cos(dir) * bl)); g.stroke();
          }
        }
      }
    }
  }

  // rachis: ivory at the quill, thinning to gold through the eye.
  // Each layer is laid down whole and opaque, so segments never show as beads.
  for (const layer of [
    { ctx: g, k: 1, off: 0, tint: (c) => mix(c, [58, 38, 18], 0.42) },
    { ctx: g, k: 0.74, off: 0.1, tint: (c) => c },
    { ctx: g, k: 0.24, off: 0.18, tint: (c) => mix(c, [255, 255, 255], 0.55) },
    { ctx: n, k: 1, off: 0, tint: () => [130, 130, 130] },
    { ctx: n, k: 0.45, off: 0, tint: () => [255, 255, 255] },
  ]) {
    for (let y = 0; y < TIP - 0.02; y += 0.02) {
      const t = y / TIP;
      const lw = lerp(0.034, 0.0035, Math.pow(t, 0.8)) * U;
      const c = mix(hex("#efe6cf"), hex("#8f6a2a"), smooth(0.35, 0.92, t));
      const ox = layer.off * lw;
      layer.ctx.strokeStyle = css(layer.tint(c));
      layer.ctx.lineWidth = lw * layer.k;
      layer.ctx.beginPath();
      layer.ctx.moveTo(X(0) + ox, Y(y));
      layer.ctx.lineTo(X(0) + ox, Y(y + 0.022));
      layer.ctx.stroke();
    }
  }
  await saveColour(col, "train-feather.png", W, H);
  await saveNormal(hgt, "train-feather-normal.png", W, H, 0.95);
}

/* ---------- 2. contour feather atlas ---------- */
async function paintContour() {
  const S = 1024, SS = 2, w = S * SS, cell = w / 2;
  const col = createCanvas(w, w), hgt = createCanvas(w, w);
  const g = col.getContext("2d"), n = hgt.getContext("2d");
  n.fillStyle = "#000"; n.fillRect(0, 0, w, w);
  for (const ctx of [g, n]) ctx.lineCap = "round";
  const r = rng(77);
  const wob = noise1(5), bar = noise1(6), bar2 = noise1(7);

  const types = [
    { // neck and breast: luminance only, the hue comes from vertex colour
      cx: 0, cy: 0, wide: 0.44, sharp: 2.2,
      colour: (x, y, t) => {
        const e = smooth(0.35, 1, t);
        const v = lerp(0.36, 0.86, smooth(0.15, 0.72, y)) * lerp(0.86, 1.12, e);
        return [v * 232, v * 240, v * 250];
      },
    },
    { // back scale: bronze-green heart, dark velvet edge
      cx: 1, cy: 0, wide: 0.46, sharp: 2.6,
      colour: (x, y) => {
        const d = Math.hypot(x / 0.42, (y - 0.56) / 0.42);
        let c = mix(hex("#d9b64a"), hex("#4f9a3c"), smooth(0.1, 0.55, d));
        c = mix(c, hex("#0f7d5c"), smooth(0.5, 0.74, d));
        return mix(c, hex("#07130f"), smooth(0.74, 0.92, d));
      },
    },
    { // wing covert: ivory with irregular dark bars
      cx: 0, cy: 1, wide: 0.42, sharp: 2.4,
      colour: (x, y, t, i) => {
        const v = y * 10.5 - Math.abs(x) * 4.4 + bar(y * 14 + Math.sign(x) * 30) * 0.75 + bar2(i * 0.05) * 0.18;
        const s = smooth(-0.12, 0.16, Math.sin(v * Math.PI));
        return mix(hex("#1b1712"), mix(hex("#d9c9a4"), hex("#b89a6a"), Math.abs(x)), s);
      },
    },
    { // primary: chestnut, darker along the shaft
      cx: 1, cy: 1, wide: 0.38, sharp: 3.2,
      colour: (x, y, t) => mix(hex("#5a2a12"), hex("#b4642c"), smooth(0.05, 0.75, t) * (0.7 + 0.3 * y)),
    },
  ];

  for (const ty of types) {
    const ox = ty.cx * cell, oy = ty.cy * cell;
    const X = (x) => ox + (x + 0.5) * cell;
    const Y = (y) => oy + (1 - y) * cell;
    const half = (y) => ty.wide * Math.pow(Math.max(0, 1 - Math.pow(Math.abs((y - 0.52) / 0.455), ty.sharp)), 0.62);
    for (const ctx of [g, n]) { ctx.save(); ctx.beginPath(); ctx.rect(ox + 2, oy + 2, cell - 4, cell - 4); ctx.clip(); }
    let i = 0;
    for (const side of [-1, 1]) {
      for (let y0 = 0.05; y0 < 0.955; y0 += 0.0043) {
        i++;
        const a0 = lerp(1.02, 0.16, Math.pow(smooth(0.35, 0.96, y0), 1.2)) + wob(y0 * 30 + side * 9) * 0.05;
        const bright = 0.82 + r() * 0.36;
        const reach = 0.93 + r() * 0.1;
        let x = 0, y = y0, len = 0;
        const pts = [[0, y0]];
        while (len < 1) {
          const a = a0 * (1 - 0.38 * len / 0.5);
          x += Math.sin(a) * 0.013; y += Math.cos(a) * 0.013; len += 0.013;
          if (y > 0.985 || x > half(y) * reach) break;
          pts.push([x, y]);
        }
        const N = pts.length - 1;
        for (let k = 0; k < N; k++) {
          const t = pts[k][0] / Math.max(0.02, half(pts[k][1]));
          const c = scale(ty.colour(pts[k][0] * side, pts[k][1], t, i), bright);
          const down = smooth(0.24, 0.05, y0);
          const lw = lerp(0.0066, 0.0044, k / N) * cell;
          for (const [ctx, cc, m, al] of [
            [g, mix(c, scale(c, 0.55), down), 1, lerp(1, 0.7, down)],
            [g, mix(c, [255, 255, 255], 0.24), 0.34, 0.36],
            [n, [90, 90, 90], 1, 1],
            [n, [225, 225, 225], 0.42, 1],
          ]) {
            ctx.strokeStyle = css(cc, al); ctx.lineWidth = lw * m;
            ctx.beginPath(); ctx.moveTo(X(pts[k][0] * side), Y(pts[k][1]));
            ctx.lineTo(X(pts[k + 1][0] * side), Y(pts[k + 1][1])); ctx.stroke();
          }
        }
      }
    }
    const mid = ty.colour(0, 0.5, 0, 0);
    g.strokeStyle = css(mix(mid, [30, 24, 18], 0.45)); g.lineWidth = 0.009 * cell;
    n.strokeStyle = css([255, 255, 255]); n.lineWidth = 0.009 * cell;
    for (const ctx of [g, n]) { ctx.beginPath(); ctx.moveTo(X(0), Y(0.02)); ctx.lineTo(X(0), Y(0.9)); ctx.stroke(); ctx.restore(); }
  }
  await saveColour(col, "contour-atlas.png", S, S);
  await saveNormal(hgt, "contour-atlas-normal.png", S, S, 0.8);
}

/* ---------- 3. surface imperfections ---------- */
async function paintSurface() {
  const S = 512, r = rng(909);
  const grid = (res) => Array.from({ length: res * res }, () => r());
  const oct = [[4, 0.4], [9, 0.26], [21, 0.18], [64, 0.16]].map(([res, amp]) => ({ res, amp, v: grid(res) }));
  const buf = Buffer.alloc(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let s = 0;
      for (const { res, amp, v } of oct) {
        const fx = (x / S) * res, fy = (y / S) * res;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        const u = smooth(0, 1, fx - ix), q = smooth(0, 1, fy - iy);
        const at = (i, j) => v[((j % res) * res) + (i % res)];
        s += amp * lerp(lerp(at(ix, iy), at(ix + 1, iy), u), lerp(at(ix, iy + 1), at(ix + 1, iy + 1), u), q);
      }
      buf[y * S + x] = clamp(s) * 255;
    }
  const cv = createCanvas(S, S), g = cv.getContext("2d");
  g.clearRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    const x = r() * S, y = r() * S, a = r() * Math.PI * 2, l = 12 + r() * 90;
    g.strokeStyle = `rgba(255,255,255,${0.05 + r() * 0.2})`;
    g.lineWidth = 0.4 + r() * 0.7;
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); g.stroke();
    }
  }
  await sharp(buf, { raw: { width: S, height: S, channels: 1 } })
    .toColourspace("srgb")
    .composite([{ input: await cv.encode("png") }])
    .png()
    .toFile(path.join(OUT, "surface.png"));
}

console.time("textures");
await paintTrain();
await paintContour();
await paintSurface();
console.timeEnd("textures");
