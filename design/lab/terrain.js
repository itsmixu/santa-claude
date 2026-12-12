import * as THREE from "three";

export const ROOM = { w: 20, d: 16, h: 9, wall: 0.4 }; // interior is x ±9.6, z ±7.6, y 0..9
export const DOOR = { w: 3.2, h: 4.6 };

// Deterministic noise so every reload (and every grid tile) shows the same mountain.
export function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z) => vnoise(x, z) * 0.5 + vnoise(x * 2.1, z * 2.1) * 0.25 + vnoise(x * 4.3, z * 4.3) * 0.125;
const peaks = [[-130, -260, 230, 90], [70, -330, 290, 110], [260, -200, 200, 85], [-320, -130, 170, 90], [0, -170, 120, 70], [340, 60, 120, 90], [-330, 110, 130, 90]];
const raw = (x, z) => {
  let h = 0;
  for (const [px, pz, ph, pr] of peaks) h += ph * Math.exp(-((x - px) ** 2 + (z - pz) ** 2) / (2 * pr * pr));
  return h + (fbm(x * 0.02, z * 0.02) - 0.45) * 40;
};
const BASE = raw(0, 0); // the plateau sits level with the ridge around it
export function terrainHeight(x, z) {
  const h = raw(x, z) - Math.max(0, z - 34) * 0.42; // the shoulder drops into a valley toward the viewer
  const r = Math.hypot(x, z * 0.9), flat = THREE.MathUtils.smoothstep(r, 18, 46);
  return THREE.MathUtils.lerp(-0.4, h - BASE, flat);
}
