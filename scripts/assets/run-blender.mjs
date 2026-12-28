/** Finds Blender on this machine and runs build_peacock.py headless. Set BLENDER_PATH to override. */
import { existsSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

function findBlender() {
  if (process.env.BLENDER_PATH) return process.env.BLENDER_PATH;
  const base = "C:\\Program Files\\Blender Foundation";
  if (existsSync(base)) {
    const newest = readdirSync(base).sort().reverse()[0];
    if (newest) return path.join(base, newest, "blender.exe");
  }
  if (existsSync("/Applications/Blender.app")) return "/Applications/Blender.app/Contents/MacOS/Blender";
  return "blender";
}

const script = process.argv[2] ?? "scripts/assets/build_peacock.py";
const res = spawnSync(
  findBlender(),
  ["--background", "--factory-startup", "--python-exit-code", "1", "--python", path.resolve(script), "--", process.cwd(), ...process.argv.slice(3)],
  { stdio: "inherit" },
);
if (res.error) {
  console.error("Could not start Blender. Install it from blender.org or set BLENDER_PATH.", res.error.message);
  process.exit(1);
}
process.exit(res.status ?? 1);
