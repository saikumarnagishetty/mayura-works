/** Shared shader pieces for everything made of feathers. */

/**
 * View-dependent colour. Real peacock colour comes from stacked melanin rods, not pigment,
 * so the hue slides as the angle changes: blue to teal to green to bronze.
 */
export const IRIDESCENCE = /* glsl */ `
vec3 mwHue(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float s = sin(a), co = cos(a);
  return c * co + cross(k, c) * s + k * dot(k, c) * (1.0 - co);
}
vec3 mwPlume(vec3 base, float ndv, float strength) {
  float edge = 1.0 - ndv;
  vec3 shifted = max(mwHue(base, mix(0.24, -1.05, edge)), 0.0);
  vec3 sheen = mix(vec3(0.0, 0.42, 0.5), vec3(0.62, 0.48, 0.12), smoothstep(0.55, 0.95, edge));
  float lum = dot(base, vec3(0.3, 0.5, 0.2));
  return mix(base, shifted + sheen * (0.10 + lum) * edge * edge, strength);
}`;

/** Keeps thin barbs from vanishing at a distance, where averaged alpha falls below the cutoff. */
export const alphaBoost = (w: number, h: number) => /* glsl */ `
{
  vec2 mwD = fwidth(vMapUv * vec2(${w.toFixed(1)}, ${h.toFixed(1)}));
  float mwLod = 0.5 * log2(max(dot(mwD, mwD), 1.0));
  diffuseColor.a = clamp(diffuseColor.a * (1.0 + 0.42 * mwLod), 0.0, 1.0);
}`;
