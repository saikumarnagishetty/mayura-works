import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // The render loop writes to three.js objects and shared refs every frame. That is how
    // React Three Fiber works, so the compiler's immutability rules do not apply here.
    files: ["src/three/**/*.{ts,tsx}"],
    rules: { "react-hooks/immutability": "off", "react-hooks/refs": "off", "react-hooks/purity": "off" },
  },
  globalIgnores([".next/**", ".open-next/**", ".wrangler/**", "out/**", "build/**", ".local/**", "public/decoders/**", "next-env.d.ts"]),
]);
