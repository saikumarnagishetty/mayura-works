/**
 * Puts the invoice fonts into a source file. Cloudflare has no disk to read them from.
 *   node scripts/assets/invoice-fonts.mjs
 */
import { readFile, writeFile } from "node:fs/promises";

const fonts = {
  regular: "jost/files/jost-latin-400-normal.woff2",
  regularExt: "jost/files/jost-latin-ext-400-normal.woff2",
  bold: "jost/files/jost-latin-600-normal.woff2",
  boldExt: "jost/files/jost-latin-ext-600-normal.woff2",
  display: "marcellus/files/marcellus-latin-400-normal.woff2",
};
const lines = await Promise.all(Object.entries(fonts).map(async ([name, file]) => `  ${name}: "${(await readFile(`node_modules/@fontsource/${file}`)).toString("base64")}",`));
await writeFile("src/lib/invoice-fonts.ts", `/** Made by scripts/assets/invoice-fonts.mjs. Jost and Marcellus, SIL Open Font License. */\nexport const invoiceFonts = {\n${lines.join("\n")}\n};\n`);