/** The peacock's textures must decode while building code from text is forbidden, as it is on the live site. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

/** Decodes one texture in a separate Node process and returns its size and a hash of its pixels. */
function run(script, file, flags = []) {
  const code = `
    const { readFileSync } = require("node:fs");
    const { createHash } = require("node:crypto");
    const [script, file] = process.argv.slice(1);
    const Module = require("node:module");
    const m = new Module("decoder"); m.paths = [];
    m._compile(readFileSync(script, "utf8") + ";module.exports=BASIS;", require("node:path").resolve(script));
    m.exports({ wasmBinary: readFileSync(script.replace(".js", ".wasm")) }).then((B) => {
      B.initializeBasis();
      const k = new B.KTX2File(new Uint8Array(readFileSync(file)));
      if (!k.isValid() || !k.startTranscoding()) throw new Error("not a readable texture");
      const out = new Uint8Array(k.getImageTranscodedSizeInBytes(0, 0, 0, 13));
      if (!k.transcodeImage(out, 0, 0, 0, 13, 0, -1, -1)) throw new Error("could not decode");
      console.log(k.getWidth() + "x" + k.getHeight() + " " + createHash("sha256").update(out).digest("hex"));
      k.close(); k.delete();
    }).catch((e) => { console.error(e); process.exit(1); });`;
  return execFileSync(process.execPath, [...flags, "-e", code, script, file], { encoding: "utf8" });
}

for (const name of ["train-color", "train-normal"])
  test(`${name} decodes under the live security policy, with the same pixels as the original decoder`, () => {
    const file = `public/textures/${name}.ktx2`;
    const ours = run("public/decoders/ktx2/basis_transcoder.js", file, ["--disallow-code-generation-from-strings"]);
    assert.match(ours, /^\d+x\d+ [0-9a-f]{64}/);
    assert.equal(ours, run("node_modules/three/examples/jsm/libs/basis/basis_transcoder.js", file));
  });