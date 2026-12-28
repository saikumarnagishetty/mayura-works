/** Every glyph of every invoice font must have the same outline and width after unpacking. */
import fontkitModule from "@pdf-lib/fontkit";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { woff2ToTtf } from "../../src/lib/woff2.ts";

const fontkit = fontkitModule.default ?? fontkitModule;
for (const [family, file] of [["jost", "jost-latin-400-normal"], ["jost", "jost-latin-ext-400-normal"], ["jost", "jost-latin-600-normal"], ["jost", "jost-latin-ext-600-normal"], ["marcellus", "marcellus-latin-400-normal"]])
  test(file, () => {
    const bytes = readFileSync(new URL(`../../node_modules/@fontsource/${family}/files/${file}.woff2`, import.meta.url));
    const web = fontkit.create(bytes), plain = fontkit.create(woff2ToTtf(bytes));
    assert.equal(plain.numGlyphs, web.numGlyphs);
    assert.deepEqual(plain.characterSet, web.characterSet);
    let drawn = 0;
    for (let i = 0; i < web.numGlyphs; i++) {
      const a = web.getGlyph(i), b = plain.getGlyph(i);
      assert.equal(b.path.toSVG(), a.path.toSVG(), `outline of glyph ${i}`);
      assert.equal(b.advanceWidth, a.advanceWidth, `width of glyph ${i}`);
      if (a.path.commands.length) drawn++;
    }
    assert.ok(drawn > 100, "the font has outlines to compare");
  });
