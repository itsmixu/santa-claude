// Static-geometry builder: collects primitives per material and merges them, so a detailed scene stays
// a few dozen draw calls (phones). Anything that animates should be its own Mesh instead.
import * as THREE from "three";
import { mergeGeometries } from "./vendor/BufferGeometryUtils.js";

export function builder() {
  const buckets = new Map();
  const stack = [new THREE.Matrix4()];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const local = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
    new THREE.Matrix4().compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz));

  function add(geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (g === geo) g = geo.clone();
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(m.copy(stack[stack.length - 1]).multiply(local(x, y, z, rx, ry, rz, sx, sy, sz)));
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(g);
    geo.dispose();
    return api;
  }
  const api = {
    add,
    box: (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz),
    cyl: (rt, rb, h, seg, mat, x, y, z, rx = 0, ry = 0, rz = 0) => add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, rx, ry, rz),
    sphere: (r, mat, x, y, z, sx = 1, sy = 1, sz = 1, seg = 8) => add(new THREE.SphereGeometry(r, seg, Math.max(3, seg / 2 | 0)), mat, x, y, z, 0, 0, 0, sx, sy, sz),
    cone: (r, h, seg, mat, x, y, z, rx = 0, ry = 0, rz = 0) => add(new THREE.ConeGeometry(r, h, seg), mat, x, y, z, rx, ry, rz),
    // run fn with a nested transform
    at(x, y, z, rx, ry, rz, fn) { stack.push(stack[stack.length - 1].clone().multiply(local(x, y, z, rx, ry, rz))); fn(); stack.pop(); return api; },
    flush(parent) {
      for (const [mat, list] of buckets) {
        const merged = mergeGeometries(list, false);
        list.forEach(g => g.dispose());
        if (!merged) continue;
        parent.add(new THREE.Mesh(merged, mat));
      }
      buckets.clear();
    },
  };
  return api;
}

export const canvasTex = (w, h, draw, repeat) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
};

// Deterministic pseudo-random, so every reload shows the same clutter.
export const rand = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
