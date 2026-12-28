import { brotliDecompressSync } from "node:zlib";

/*
 * Unpacks a WOFF2 web font into the plain TrueType form that a PDF can embed.
 * Written from the W3C "WOFF File Format 2.0" recommendation. Only what the fonts in
 * this project need: one font per file, TrueType outlines.
 */

const TAGS = "cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG  sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill";
const known = (i: number) => TAGS.slice(i * 5, i * 5 + 4);

class Reader {
  b: Buffer;
  at: number;
  constructor(b: Buffer, at = 0) { this.b = b; this.at = at; }
  u8() { return this.b[this.at++]; }
  u16() { this.at += 2; return this.b.readUInt16BE(this.at - 2); }
  i16() { this.at += 2; return this.b.readInt16BE(this.at - 2); }
  u32() { this.at += 4; return this.b.readUInt32BE(this.at - 4); }
  take(n: number) { this.at += n; return this.b.subarray(this.at - n, this.at); }
  /** UIntBase128: seven bits at a time, most significant first. */
  base128() { let v = 0; for (let i = 0; i < 5; i++) { const c = this.u8(); v = v * 128 + (c & 127); if (!(c & 128)) return v; } throw new Error("Bad font file"); }
  /** 255UInt16: small numbers in one byte. */
  short() { const c = this.u8(); return c === 253 ? this.u16() : c === 255 ? this.u8() + 253 : c === 254 ? this.u8() + 506 : c; }
}

const i16 = (list: number[]) => { const b = Buffer.alloc(list.length * 2); list.forEach((v, i) => b.writeInt16BE(v, i * 2)); return b; };
const u16 = (list: number[]) => { const b = Buffer.alloc(list.length * 2); list.forEach((v, i) => b.writeUInt16BE(v, i * 2)); return b; };

function glyphs(data: Buffer) {
  const h = new Reader(data, 2);
  const options = h.u16(), count = h.u16();
  h.u16();
  const sizes = Array.from({ length: 7 }, () => h.u32());
  let at = h.at;
  const [contours, points, flags, coords, composite, boxes, code] = sizes.map((n) => { const r = new Reader(data.subarray(at, at + n)); at += n; return r; });
  const overlap = options & 1 ? data.subarray(at) : null;
  const boxMap = boxes.take(4 * ((count + 31) >> 5));
  const bit = (map: Buffer, i: number) => Boolean(map[i >> 3] & (128 >> (i & 7)));
  const out: Buffer[] = [], left: number[] = [];

  for (let g = 0; g < count; g++) {
    const n = contours.i16();
    const box = bit(boxMap, g) ? [boxes.i16(), boxes.i16(), boxes.i16(), boxes.i16()] : null;
    if (n === 0) { out.push(Buffer.alloc(0)); left.push(0); continue; }
    if (n < 0) {
      const start = composite.at;
      let more = true, hinted = false;
      while (more) {
        const f = composite.u16();
        composite.take(2 + (f & 1 ? 4 : 2) + (f & 8 ? 2 : f & 0x40 ? 4 : f & 0x80 ? 8 : 0));
        more = Boolean(f & 0x20); hinted ||= Boolean(f & 0x100);
      }
      const end = composite.at; composite.at = start;
      const body = composite.take(end - start);
      const len = hinted ? coords.short() : 0;
      out.push(Buffer.concat([i16([-1, ...box!]), body, ...(hinted ? [u16([len]), code.take(len)] : [])]));
      left.push(box![0]);
      continue;
    }
    const ends: number[] = [];
    let total = 0;
    for (let c = 0; c < n; c++) { total += points.short(); ends.push(total - 1); }
    const marks = Buffer.alloc(total), xs: number[] = [], ys: number[] = [];
    let x = 0, y = 0;
    const real = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < total; i++) {
      const raw = flags.u8(), f = raw & 127, sign = (b: number, v: number) => (b & 1 ? v : -v);
      let dx = 0, dy = 0;
      if (f < 10) dy = sign(f, ((f & 14) << 7) + coords.u8());
      else if (f < 20) dx = sign(f, (((f - 10) & 14) << 7) + coords.u8());
      else if (f < 84) { const a = f - 20, b = coords.u8(); dx = sign(f, 1 + (a & 0x30) + (b >> 4)); dy = sign(f >> 1, 1 + ((a & 0x0c) << 2) + (b & 15)); }
      else if (f < 120) { const a = f - 84; dx = sign(f, 1 + (Math.floor(a / 12) << 8) + coords.u8()); dy = sign(f >> 1, 1 + (((a % 12) >> 2) << 8) + coords.u8()); }
      else if (f < 124) { const a = coords.u8(), b = coords.u8(); dx = sign(f, (a << 4) + (b >> 4)); dy = sign(f >> 1, ((b & 15) << 8) + coords.u8()); }
      else { dx = sign(f, coords.u16()); dy = sign(f >> 1, coords.u16()); }
      x += dx; y += dy; xs.push(dx); ys.push(dy);
      marks[i] = raw & 128 ? 0 : 1;
      real[0] = Math.min(real[0], x); real[1] = Math.min(real[1], y); real[2] = Math.max(real[2], x); real[3] = Math.max(real[3], y);
    }
    if (overlap && bit(overlap, g)) marks[0] |= 0x40;
    const len = coords.short();
    const b = box ?? real;
    out.push(Buffer.concat([i16([n, ...b]), u16(ends), u16([len]), code.take(len), marks, i16(xs), i16(ys)]));
    left.push(b[0]);
  }
  return { out, left };
}

const pad = (b: Buffer) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b);
const sum = (b: Buffer) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + b.readUInt32BE(i)) >>> 0; return s; };

export function woff2ToTtf(file: Buffer): Buffer {
  const r = new Reader(file);
  if (r.u32() !== 0x774f4632) throw new Error("Not a WOFF2 font");
  const flavor = r.u32(); r.u32();
  const count = r.u16(); r.take(6);
  const packed = r.u32(); r.take(24);
  const list = Array.from({ length: count }, () => {
    const f = r.u8(), tag = (f & 63) === 63 ? r.take(4).toString("latin1") : known(f & 63), version = f >> 6;
    const size = r.base128();
    const changed = tag === "glyf" || tag === "loca" ? version === 0 : version !== 0;
    return { tag, changed, length: changed ? r.base128() : size };
  });
  const data = brotliDecompressSync(file.subarray(r.at, r.at + packed));
  const tables = new Map<string, Buffer>(), changed = new Set<string>();
  let at = 0;
  for (const t of list) { tables.set(t.tag, Buffer.from(data.subarray(at, at + t.length))); if (t.changed) changed.add(t.tag); at += t.length; }

  if (changed.has("glyf")) {
    const { out, left } = glyphs(tables.get("glyf")!);
    const loca = Buffer.alloc((out.length + 1) * 4);
    const body = out.map(pad);
    let pos = 0;
    body.forEach((b, i) => { loca.writeUInt32BE(pos, i * 4); pos += b.length; });
    loca.writeUInt32BE(pos, out.length * 4);
    tables.set("glyf", Buffer.concat(body)); tables.set("loca", loca);
    tables.get("head")!.writeInt16BE(1, 50); // long offsets
    if (changed.has("hmtx")) { // side bearings left out because they equal each glyph's left edge
      const src = new Reader(tables.get("hmtx")!), f = src.u8(), wide = tables.get("hhea")!.readUInt16BE(34);
      const adv = Array.from({ length: wide }, () => src.u16());
      const lsb = Array.from({ length: out.length }, (_, i) => ((i < wide ? f & 1 : f & 2) ? left[i] : src.i16()));
      const b = Buffer.alloc(wide * 4 + (out.length - wide) * 2);
      lsb.forEach((v, i) => { if (i < wide) { b.writeUInt16BE(adv[i], i * 4); b.writeInt16BE(v, i * 4 + 2); } else b.writeInt16BE(v, wide * 4 + (i - wide) * 2); });
      tables.set("hmtx", b);
    }
  }

  const names = [...tables.keys()].sort(), power = Math.floor(Math.log2(names.length));
  tables.get("head")!.writeUInt32BE(0, 8);
  const head = Buffer.alloc(12 + names.length * 16);
  head.writeUInt32BE(flavor, 0); head.writeUInt16BE(names.length, 4); head.writeUInt16BE(16 << power, 6); head.writeUInt16BE(power, 8); head.writeUInt16BE(names.length * 16 - (16 << power), 10);
  let pos = head.length;
  const bodies = names.map((tag, i) => {
    const raw = tables.get(tag)!, b = pad(raw), o = 12 + i * 16;
    head.write(tag, o, "latin1"); head.writeUInt32BE(sum(b), o + 4); head.writeUInt32BE(pos, o + 8); head.writeUInt32BE(raw.length, o + 12);
    pos += b.length;
    return b;
  });
  const font = Buffer.concat([head, ...bodies]);
  font.writeUInt32BE((0xb1b0afba - sum(font)) >>> 0, head.readUInt32BE(12 + names.indexOf("head") * 16 + 8) + 8);
  return font;
}
