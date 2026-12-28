import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type RGB } from "pdf-lib";
import { brand } from "@/content/site";
import { day, inr } from "./format";
import type { Client, Invoice, InvoiceItem } from "./types";
import { woff2ToTtf } from "./woff2";

const kept = new Map<string, Promise<Buffer>>();
/** The website's own fonts, unpacked once and then remembered. */
const font = (family: string, file: string) => {
  const path = join(process.cwd(), "node_modules/@fontsource", family, "files", file);
  if (!kept.has(path)) kept.set(path, readFile(path).then(woff2ToTtf));
  return kept.get(path)!;
};
const ink = rgb(0.02, 0.1, 0.11), soft = rgb(0.33, 0.4, 0.4), gold = rgb(0.72, 0.56, 0.14), rule = rgb(0.84, 0.86, 0.84), peacock = rgb(0, 0.24, 0.29);

/** Neither font has a rupee sign, so it is drawn: two bars, the bowl and the leg, one unit per em. */
const RUPEE = "M.05 -.67L.5 -.67M.05 -.49L.5 -.49M.05 -.67L.19 -.67C.43 -.67 .43 -.31 .19 -.31L.07 -.31L.39 0";
const RUPEE_WIDTH = 0.56;

/** An A4 invoice. Accented letters live in a second font file, so text is drawn in runs. */
export async function invoicePdf(invoice: Invoice, items: InvoiceItem[], client: Client | null, email: string = brand.email) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [r, rx, b, bx, d] = await Promise.all([
    font("jost", "jost-latin-400-normal.woff2"), font("jost", "jost-latin-ext-400-normal.woff2"), font("jost", "jost-latin-600-normal.woff2"), font("jost", "jost-latin-ext-600-normal.woff2"), font("marcellus", "marcellus-latin-400-normal.woff2"),
  ].map(async (f) => pdf.embedFont(await f, { subset: true })));
  type Face = [PDFFont, PDFFont];
  const regular: Face = [r, rx], bold: Face = [b, bx], display: Face = [d, rx];
  const sets = new Map([r, rx, b, bx, d].map((f) => [f, new Set(f.getCharacterSet())]));
  const runs = (s: string, face: Face) => {
    const out: [string, PDFFont | null][] = [];
    for (const ch of s.normalize("NFC")) {
      if (ch === "₹") { out.push(["", null]); continue; }
      const f = face.find((x) => sets.get(x)!.has(ch.codePointAt(0)!));
      const c = f ? ch : "?", use = f ?? face[0], last = out.at(-1);
      if (last && last[1] === use) last[0] += c;
      else out.push([c, use]);
    }
    return out;
  };
  const width = (s: string, size: number, face: Face) => runs(s, face).reduce((n, [t, f]) => n + (f ? f.widthOfTextAtSize(t, size) : RUPEE_WIDTH * size), 0);

  const W = 595.28, H = 841.89, L = 52, R = W - 52;
  let page = pdf.addPage([W, H]);
  const text = (s: string, x: number, y: number, size = 10.5, face: Face = regular, color: RGB = ink, right = false) => {
    let at = right ? x - width(s, size, face) : x;
    for (const [t, f] of runs(s, face)) {
      if (f) { page.drawText(t, { x: at, y, size, font: f, color }); at += f.widthOfTextAtSize(t, size); }
      else { page.drawSvgPath(RUPEE, { x: at, y, scale: size, borderColor: color, borderWidth: face === bold ? 0.105 : 0.07 }); at += RUPEE_WIDTH * size; }
    }
  };
  const wrap = (s: string, max: number, size = 10.5, face: Face = regular) => s.split(/\r?\n/).flatMap((para) => {
    const lines: string[] = [];
    let line = "";
    for (let word of para.split(/\s+/)) {
      while (width(word, size, face) > max) { // a very long word, such as a link, is broken
        let n = word.length;
        while (n > 1 && width(word.slice(0, n), size, face) > max) n--;
        if (line) { lines.push(line); line = ""; }
        lines.push(word.slice(0, n));
        word = word.slice(n);
      }
      if (line && width(`${line} ${word}`, size, face) > max) { lines.push(line); line = word; }
      else line = line ? `${line} ${word}` : word;
    }
    return [...lines, line];
  });
  const hr = (y: number, color = rule, thickness = 0.7) => page.drawLine({ start: { x: L, y }, end: { x: R, y }, color, thickness });

  // the feather mark, drawn from the same curves as the logo
  const drop = (top: number, w: number) => { const h = 46 - top; return `M24 46C${24 - w * 1.3} ${46 - h * 0.2} ${24 - w * 1.22} ${top} 24 ${top}C${24 + w * 1.22} ${top} ${24 + w * 1.3} ${46 - h * 0.2} 24 46Z`; };
  const mark = { x: L - 6, y: H - 40, scale: 0.72 };
  page.drawSvgPath(drop(2, 20), { ...mark, borderColor: gold, borderWidth: 1.4 });
  for (const [t, w, c] of [[11, 14, rgb(0, 0.56, 0.45)], [20, 8.6, rgb(0.09, 0.29, 0.65)], [29, 4, ink]] as const) page.drawSvgPath(drop(t, w), { ...mark, color: c });
  page.drawSvgPath("M24 45C24 54 23.4 62 21.6 68.5", { ...mark, borderColor: gold, borderWidth: 1.5 });

  text("MAYURA WORKS", L + 42, H - 66, 19, display, peacock);
  text(email, L + 42, H - 83, 10, regular, soft);
  text("Invoice", R, H - 66, 24, display, ink, true);
  text(invoice.number, R, H - 84, 11, bold, ink, true);
  if (invoice.status !== "sent") text(invoice.status === "draft" ? "Draft, not yet sent" : "Cancelled", R, H - 99, 10, bold, rgb(0.72, 0.2, 0.12), true);
  hr(H - 112, gold, 1.1);

  let y = H - 138;
  text("Billed to", L, y, 10, regular, soft);
  text("Invoice date", 350, y, 10, regular, soft); text(day(invoice.issue_date), R, y, 10.5, regular, ink, true);
  text("Due date", 350, y - 17, 10, regular, soft); text(day(invoice.due_date), R, y - 17, 10.5, bold, ink, true);
  if (invoice.project_name) { text("Project", 350, y - 34, 10, regular, soft); wrap(invoice.project_name, 135).slice(0, 2).forEach((l, i) => text(l, R, y - 34 - i * 14, 10.5, regular, ink, true)); }
  const to = [...wrap(client?.business_name || client?.name || invoice.client_name, 260, 12, bold)];
  to.forEach((l, i) => text(l, L, y - 17 - i * 15, 12, bold));
  let ty = y - 17 - to.length * 15;
  for (const l of [client?.business_name ? client.name : "", ...(client?.address ? wrap(client.address, 270) : []), client?.gstin ? `GSTIN ${client.gstin}` : "", client?.email ?? ""].filter(Boolean)) { text(l, L, ty); ty -= 14.5; }
  y = Math.min(ty, y - 66) - 20;

  const cols = { qty: 370, price: 455 };
  const head = () => { text("Description", L, y, 10, regular, soft); text("Quantity", cols.qty, y, 10, regular, soft, true); text("Price", cols.price, y, 10, regular, soft, true); text("Amount", R, y, 10, regular, soft, true); hr(y - 8, ink, 0.9); y -= 25; };
  const room = (need: number, again = false) => { if (y - need > 70) return; page = pdf.addPage([W, H]); y = H - 64; if (again) head(); };
  head();
  for (const x of items) {
    const lines = wrap(x.description, 260);
    room(Math.min(lines.length, 40) * 14.5 + 12, true);
    text(String(Number(x.quantity)), cols.qty, y, 10.5, regular, ink, true); text(inr(x.unit_price), cols.price, y, 10.5, regular, ink, true); text(inr(Number(x.quantity) * Number(x.unit_price)), R, y, 10.5, regular, ink, true);
    for (const l of lines) { text(l, L, y); y -= 14.5; }
    hr(y + 3); y -= 14;
  }

  const sums: [string, string, boolean?][] = [["Subtotal", inr(invoice.subtotal)], ...(Number(invoice.gst_rate) ? [[`GST at ${Number(invoice.gst_rate)}%`, inr(invoice.gst)] as [string, string]] : []), ["Total", inr(invoice.total), true], ...(Number(invoice.paid) ? ([["Paid", inr(invoice.paid)], ["Balance due", inr(invoice.balance), true]] as [string, string, boolean?][]) : [])];
  room(sums.length * 22 + 10); y -= 6;
  for (const [k, v, strong] of sums) { text(k, 350, y, strong ? 12.5 : 10.5, strong ? bold : regular); text(v, R, y, strong ? 13.5 : 10.5, strong ? bold : regular, strong ? peacock : ink, true); y -= strong ? 24 : 18; }

  if (invoice.notes) {
    y -= 14; room(50); text("Notes", L, y, 10, regular, soft); y -= 17;
    for (const l of wrap(invoice.notes, R - L)) { room(16); text(l, L, y); y -= 14.5; }
  }
  const pages = pdf.getPages();
  pages.forEach((p, i) => { page = p; hr(48); text(brand.tagline, L, 32, 9.5, regular, soft); if (pages.length > 1) text(`Page ${i + 1} of ${pages.length}`, R, 32, 9.5, regular, soft, true); });
  pdf.setTitle(`Invoice ${invoice.number}`); pdf.setAuthor(brand.name); pdf.setCreator(brand.name);
  return pdf.save();
}
