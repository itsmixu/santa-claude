// The 3D shell: exterior (mountain + workshop) shared by every theme, interior built by the theme.
// DOM panels marked data-anchor are lifted onto theme anchors with CSS3DRenderer so they stay real HTML.
// CSS3D always draws above WebGL, so a 3D object can never hide an active panel. Parts that must pass
// in front of one (theme.overlay) render on a second transparent canvas stacked above the CSS layer.
// This module is the one meant to be ported to app/static/.
import * as THREE from "three";
import { CSS3DRenderer, CSS3DObject } from "./vendor/CSS3DRenderer.js";
import { ROOM, terrainHeight, hash } from "./terrain.js";
import { buildExterior } from "./exterior.js";
export { ROOM };

const ease = t => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

export function createWorld({ host, options = {} }) {
  const opt = { fps: 30, pixelRatio: 1, snow: 1, fog: 0.0042, stars: 1, fov: 50, glow: 1, docked: false, flyDuration: 2.6, landingDistance: 1, houseX: 0.42, ...options };

  const mkRenderer = (alpha) => {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha, powerPreference: "low-power" });
    r.setPixelRatio(Math.min(devicePixelRatio, opt.pixelRatio)); r.outputColorSpace = THREE.SRGBColorSpace; return r;
  };
  const renderer = mkRenderer(false); renderer.domElement.className = "world-gl";
  const css = new CSS3DRenderer(); css.domElement.className = "world-css";
  const over = mkRenderer(true); over.domElement.className = "world-over"; over.setClearColor(0x000000, 0);
  const dock = document.createElement("div"); dock.className = "world-dock";
  host.append(renderer.domElement, css.domElement, over.domElement, dock);

  const scene = new THREE.Scene(), cssScene = new THREE.Scene(), overScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(opt.fov, 1, 0.1, 2500);
  const look = new THREE.Vector3();

  // ---- lights
  // dim cool moonlight as the base; warmth comes from windows, lamps and torches
  const hemi = new THREE.HemisphereLight(0x5a6e9e, 0x0a0c12, 0.22);
  const moon = new THREE.DirectionalLight(0x9fb4f0, 0.32); moon.position.set(-120, 200, 140);
  scene.add(hemi, moon);
  overScene.add(new THREE.HemisphereLight(0xffe2b8, 0x3a2a1d, 1.6));
  { const l = new THREE.DirectionalLight(0xffd9a0, 1.2); l.position.set(-2, 6, 4); overScene.add(l); }

  // ---- terrain
  const terrain = (() => {
    const g = new THREE.PlaneGeometry(1000, 1000, 150, 150);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, terrainHeight(p.getX(i), p.getZ(i)));
    const ng = g.toNonIndexed(); ng.computeVertexNormals();
    const n = ng.attributes.normal, cols = new Float32Array(ng.attributes.position.count * 3);
    const snow = new THREE.Color(0xe9f0f7), shade = new THREE.Color(0xc5d3e3), rock = new THREE.Color(0x4a5160), c = new THREE.Color();
    for (let i = 0; i < n.count; i += 3) { // per-face colour: rock on steep faces, snow elsewhere
      const ny = (n.getY(i) + n.getY(i + 1) + n.getY(i + 2)) / 3;
      c.copy(ny < 0.72 ? rock : ny < 0.86 ? shade : snow).offsetHSL(0, 0, (hash(i * 0.37, 3.1) - 0.5) * 0.04);
      for (let j = 0; j < 3; j++) cols.set([c.r, c.g, c.b], (i + j) * 3);
    }
    ng.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    g.dispose();
    return new THREE.Mesh(ng, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  })();
  scene.add(terrain);

  // ---- stars
  const stars = (() => {
    const N = 1200, a = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const th = hash(i, 9) * Math.PI * 2, ph = Math.acos(hash(i, 10) * 0.9 + 0.1);
      a.set([Math.sin(ph) * Math.cos(th) * 1500, Math.cos(ph) * 1500 + 50, Math.sin(ph) * Math.sin(th) * 1500], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 2.2, sizeAttenuation: false, fog: false }));
  })();
  scene.add(stars);

  // ---- snowfall (a box that follows the camera; no per-frame allocation)
  const SNOW_N = 2400, SNOW_BOX = 60;
  const snowGeo = new THREE.BufferGeometry(), snowPos = new Float32Array(SNOW_N * 3);
  for (let i = 0; i < SNOW_N; i++) snowPos.set([(hash(i, 5) - 0.5) * SNOW_BOX, hash(i, 6) * SNOW_BOX, (hash(i, 7) - 0.5) * SNOW_BOX], i * 3);
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.85, depthWrite: false }));
  snow.frustumCulled = false; scene.add(snow);

  // ---- workshop exterior
  const ext = buildExterior(scene);
  const { board, rocks, signCanvas, signTex } = ext, EM = ext.mats;
  const spill = new THREE.PointLight(0xffb54a, 14, 20, 1.6); spill.position.set(0, 3.5, ROOM.d / 2 + 3); scene.add(spill);
  const smokeMat = new THREE.MeshLambertMaterial({ color: 0xb9c3d0, transparent: true, opacity: 0.5, depthWrite: false });
  const smokeGeo = new THREE.IcosahedronGeometry(1, 0);
  const smoke = Array.from({ length: 10 }, (_, i) => { const m = new THREE.Mesh(smokeGeo, smokeMat.clone()); m.userData.k = i / 10; scene.add(m); return m; });

  // ---- theme-owned interior + anchors
  let theme = null, interior = null, anchors = {}, shots = {};
  const panels = new Map(); // anchor name -> { el, obj, wrap, hWorld }
  const legacyBox = (w, h, d, mat, x, y, z, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; };
  const fire = evt => onEvent?.(evt);

  function setTheme(next) {
    if (interior) { scene.remove(interior.group); disposeTree(interior.group); if (interior.overlay) { overScene.remove(interior.overlay); disposeTree(interior.overlay); } }
    theme = next;
    interior = theme.build({ THREE, ROOM, box: legacyBox });
    scene.add(interior.group);
    if (interior.overlay) overScene.add(interior.overlay);
    anchors = {};
    for (const [name, a] of Object.entries(interior.anchors)) {
      const o = new THREE.Object3D(); o.position.fromArray(a.pos); o.rotation.fromArray(a.rot ?? [0, 0, 0]);
      anchors[name] = { ...a, object: o };
    }
    anchors["landing-form"] = { object: new THREE.Object3D(), width: 5.4, px: 470, states: ["landing"] }; // fewer px per unit: bigger type
    shots = { landing: landingShot(), ...interior.shots };
    placeLookout();
    EM.bulbs.color.set(theme.palette.bulbs ?? theme.palette.glow); EM.lamp.color.set(theme.palette.glow); spill.color.set(theme.palette.glow);
    scene.background = new THREE.Color(theme.palette.sky);
    scene.fog = new THREE.FogExp2(theme.palette.sky, opt.fog);
    hemi.color.set(theme.palette.skyLight ?? 0x7d93c4);
    theme.drawSign?.(signCanvas.getContext("2d"), signCanvas); signTex.needsUpdate = true;
    for (const [name, p] of panels) placePanel(name, p);
    applyGlow();
  }

  // The lander looks across from a lookout on the facing ridge at the workshop; the view is yawed so
  // the house sits right of centre (houseX in NDC) and the notice board fills the left.
  const HOUSE = [0, 8, 0], LOOK_FROM = [-34, 22, 74];
  const landscape = () => camera.aspect > 1.05 && !opt.docked;
  function landingShot() {
    const k = opt.landingDistance;
    const P = new THREE.Vector3(...LOOK_FROM.map((p, i) => HOUSE[i] + (p - HOUSE[i]) * k));
    const dir = new THREE.Vector3(...HOUSE).sub(P);
    const hHalf = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    const yaw = landscape() ? Math.atan(opt.houseX * Math.tan(hHalf)) : 0;
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    return { pos: P.toArray(), look: P.clone().add(dir).toArray(), hHalf };
  }
  function placeLookout() {
    const sh = shots.landing, cam = new THREE.Vector3().fromArray(sh.pos), view = new THREE.Vector3().fromArray(sh.look).sub(cam).normalize();
    // keep the board's frame (half-width ~3.1) clear of the left edge; back it off rather than crowd the house
    const t = Math.tan(sh.hHalf), HALF = 3.9; // frame plus its torches
    const L = Math.atan(0.94 * t), minSide = Math.atan(0.3 * t); // left edge 5% in; centre no further right than -0.35
    let dist = 10.5, side = L - Math.atan(HALF / dist);
    if (side < minSide) { side = minSide; dist = HALF / Math.tan(L - minSide); }
    if (!landscape()) { side = 0; dist = 10.5; }
    const dir = view.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), side);
    const base = cam.clone().addScaledVector(dir, dist); base.y -= 3.05 + 0.25;
    board.position.copy(base); board.rotation.y = Math.atan2(cam.x - base.x, cam.z - base.z);
    board.updateMatrixWorld(true);
    const lo = anchors["landing-form"].object; lo.position.set(0, 3.0, 0.14); lo.applyMatrix4(board.matrixWorld); lo.rotation.set(0, board.rotation.y, 0);
    // stack rocks from the board down to the ground
    const ground = terrainHeight(base.x, base.z), m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pp = new THREE.Vector3(), eu = new THREE.Euler();
    let n = 0;
    for (let y = base.y - 1.2; y > ground - 4 && n < 40; y -= 2.2) for (let j = 0; j < 3 && n < 40; j++) {
      const a = j * 2.1 + y, r = 2.6 + (base.y - y) * 0.12;
      rocks.setMatrixAt(n++, m.compose(pp.set(base.x + Math.cos(a) * r * 0.6, y, base.z + Math.sin(a) * r * 0.6), q.setFromEuler(eu.set(a, a * 1.7, 0)), sc.setScalar(r)));
    }
    rocks.count = n; rocks.instanceMatrix.needsUpdate = true;
    const p = panels.get("landing-form"); if (p) placePanel("landing-form", p);
  }

  // ---- panels
  const sizeObs = new ResizeObserver(entries => {
    for (const e of entries) for (const [name, p] of panels) if (p.el === e.target && p.el.parentNode === p.wrap) p.hWorld = p.el.offsetHeight * (anchors[name]?.width ?? 1) / (anchors[name]?.px ?? 1);
  });
  function attach(el, name) {
    const old = panels.get(name);
    if (old) { sizeObs.unobserve(old.el); cssScene.remove(old.obj); old.wrap.remove(); panels.delete(name); }
    const wrap = document.createElement("div"); wrap.className = "world-panel";
    const obj = new CSS3DObject(wrap);
    const p = { el, obj, wrap, home: el.parentNode, next: el.nextSibling, hWorld: 1 };
    wrap.append(el); panels.set(name, p); cssScene.add(obj); sizeObs.observe(el);
    placePanel(name, p);
    return p;
  }
  function detachAll(keep = []) { // client-side navigation: the next page brings its own panels; `keep` ones stay in the scene
    for (const [name, p] of panels) {
      if (keep.includes(name) && !opt.docked) continue;
      sizeObs.unobserve(p.el); cssScene.remove(p.obj); p.wrap.remove(); p.el.remove(); panels.delete(name);
    }
    dock.replaceChildren(); dock.classList.remove("has-panel");
  }
  function placePanel(name, p) {
    const a = anchors[name];
    if (!a) { p.obj.visible = false; return; }
    p.obj.visible = true;
    p.obj.position.copy(a.object.position); p.obj.quaternion.copy(a.object.quaternion);
    p.wrap.style.width = `${a.px}px`;
    p.obj.scale.setScalar(a.width / a.px);
  }
  function setActive(st) {
    for (const [name, p] of panels) {
      const on = anchors[name]?.states?.includes(st);
      p.wrap.classList.toggle("is-active", !!on); p.el.classList.toggle("is-active", !!on);
      p.wrap.classList.toggle("is-kept", name === "landing-form" && !opt.docked && st === null); // the sign stays up while the camera moves
      const docked = on && opt.docked && !anchors[name]?.noDock;
      if (docked && p.el.parentNode !== dock) dock.append(p.el);
      if (!docked && p.el.parentNode !== p.wrap) p.wrap.append(p.el);
    }
    dock.classList.toggle("has-panel", opt.docked && !!dock.children.length);
    interior?.on?.("state", st, fire);
  }

  // ---- camera paths
  let state = "landing", flight = null;
  const v = a => new THREE.Vector3().fromArray(a);
  const DOORWAY = { approach: [0, 3.4, 19], sill: [0, 2.7, 9.6], inside: [0, 3.0, 4.5] };
  function shotOf(s) {
    const sh = opt.docked && shots[s].dock ? shots[s].dock : shots[s]; const out = { pos: v(sh.pos), look: v(sh.look) };
    if (opt.docked && s !== "landing" && !shots[s].dock) { const back = out.pos.clone().sub(out.look); out.pos.add(back.multiplyScalar(0.35)); }
    else if (!opt.docked && sh.minAspect && camera.aspect < sh.minAspect) { const back = out.pos.clone().sub(out.look); out.pos.add(back.multiplyScalar(sh.minAspect / camera.aspect - 1)); } // narrow windows: pull back to keep the width
    return out;
  }
  function buildPath(fromPos, fromLook, to) {
    const b = shotOf(to), inside = s => s !== "landing";
    const P = [fromPos.clone()], L = [fromLook.clone()];
    const goingIn = !inside(state) && inside(to), goingOut = inside(state) && !inside(to);
    if (goingIn) { P.push(v(DOORWAY.approach), v(DOORWAY.sill), v(DOORWAY.inside)); L.push(v([0, 3.2, 0]), v([0, 2.8, -4]), v([0, 3, -8])); }
    else if (goingOut) { P.push(v(DOORWAY.inside), v(DOORWAY.sill), v(DOORWAY.approach)); L.push(v([0, 3, -8]), v([0, 3, 0]), v([0, 3.2, 0])); }
    else { const mid = fromPos.clone().lerp(b.pos, 0.5); mid.y += 0.6; P.push(mid); L.push(fromLook.clone().lerp(b.look, 0.5)); }
    P.push(b.pos); L.push(b.look);
    return { p: new THREE.CatmullRomCurve3(P, false, "centripetal"), l: new THREE.CatmullRomCurve3(L, false, "centripetal"), long: goingIn || goingOut };
  }
  function goTo(next, { duration, instant } = {}) {
    if (!shots[next]) return;
    interior?.on?.("target", next, fire);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (instant || reduce || !camera.userData.ready) {
      const s = shotOf(next); camera.position.copy(s.pos); look.copy(s.look); camera.lookAt(look);
      camera.userData.ready = true; flight = null; state = next; setActive(next); return;
    }
    const path = buildPath(camera.position, look, next);
    flight = { path, t0: performance.now(), dur: (duration ?? opt.flyDuration * (path.long ? 1 : 0.55)) * 1000, to: next, fixP: new THREE.Vector3(), fixL: new THREE.Vector3() };
    setActive(null);
    state = next;
    // content never waits on the camera: if frames stall (hidden tab, slow software GL), land anyway
    const f = flight; setTimeout(() => { if (flight === f) land(); }, f.dur + 1500);
  }
  function land() { // always end exactly on the current target pose
    if (!flight) return;
    const to = flight.to, s = shotOf(to); flight = null;
    camera.position.copy(s.pos); look.copy(s.look); camera.lookAt(look);
    setActive(to); interior?.on?.("arrive", to, fire); onArrive?.(to);
  }
  function scrub(t, to = "waiting") { // lab only: scrub the landing → first interior shot path
    const s = shotOf("landing"); state = "landing";
    const path = buildPath(s.pos, s.look, to);
    camera.position.copy(path.p.getPoint(t)); look.copy(path.l.getPoint(t)); camera.lookAt(look);
    flight = null; camera.userData.ready = true;
    setActive(t < 0.02 ? "landing" : t > 0.98 ? to : null);
  }
  // per-page fly-in: remember the pose so the next page load can start where this one ended
  function savePose(key = "world:pose") { sessionStorage.setItem(key, JSON.stringify({ p: camera.position.toArray(), l: look.toArray(), s: state })); }
  // direct load of an inner page: start just behind its pose and settle in, rather than flying through the house
  function enterNear(next) {
    const s = shotOf(next);
    camera.position.copy(s.pos).addScaledVector(s.pos.clone().sub(s.look), 0.4); camera.position.y += 0.6; look.copy(s.look);
    camera.userData.ready = true; state = next; goTo(next, { duration: 1.4 });
  }
  function enterFromSaved(next, key = "world:pose") {
    const raw = sessionStorage.getItem(key);
    if (raw) { const { p, l, s } = JSON.parse(raw); camera.position.fromArray(p); look.fromArray(l); state = s; camera.userData.ready = true; }
    goTo(next);
  }

  // ---- loop (throttled; nothing allocated per frame)
  let running = true, paused = false, last = 0, raf = 0, frames = 0, rendered = 0, fpsT = 0, fpsShown = 0, overDirty = false, onArrive = null, onEvent = null;
  const clock = { t: 0 };
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (opt.docked && theme && undockedState() !== lastUndocked) resize();
    if (!running) return;
    if (now - last < 1000 / opt.fps - 1) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now; clock.t += dt;
    frames++; rendered++; if (now - fpsT > 1000) { fpsShown = frames; frames = 0; fpsT = now; }

    if (flight) {
      const k = Math.min(1, Math.max(0, (now - flight.t0) / flight.dur)), e = ease(k); // rAF time can precede t0
      flight.path.p.getPoint(e, camera.position).addScaledVector(flight.fixP, e); flight.path.l.getPoint(e, look).addScaledVector(flight.fixL, e);
      if (k >= 1) land();
    }
    camera.lookAt(look);

    const sp = snowGeo.attributes.position.array, cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    const inside = Math.abs(cx) < ROOM.w / 2 && Math.abs(cz) < ROOM.d / 2 && cy < ROOM.h;
    snow.visible = opt.snow > 0 && !inside;
    if (snow.visible) {
      const n = Math.floor(SNOW_N * Math.min(1, opt.snow)), fall = dt * 2.2, hb = SNOW_BOX / 2;
      snowGeo.setDrawRange(0, n);
      for (let i = 0; i < n * 3; i += 3) {
        sp[i + 1] -= fall * (0.7 + (i % 7) * 0.08);
        sp[i] += Math.sin(clock.t * 0.7 + i) * dt * 0.4;
        if (sp[i + 1] < cy - hb) sp[i + 1] += SNOW_BOX; if (sp[i + 1] > cy + hb) sp[i + 1] -= SNOW_BOX;
        if (sp[i] < cx - hb) sp[i] += SNOW_BOX; else if (sp[i] > cx + hb) sp[i] -= SNOW_BOX;
        if (sp[i + 2] < cz - hb) sp[i + 2] += SNOW_BOX; else if (sp[i + 2] > cz + hb) sp[i + 2] -= SNOW_BOX;
      }
      snowGeo.attributes.position.needsUpdate = true;
    }
    for (const m of smoke) {
      const k = (m.userData.k + clock.t * 0.06) % 1;
      m.position.set(6 + Math.sin(k * 6 + m.userData.k * 9) * 1.2 * k, ROOM.h + 8.4 + k * 14, -3 - k * 4);
      m.scale.setScalar(0.8 + k * 2.8); m.material.opacity = 0.45 * (1 - k);
    }
    EM.bulbs.color.set(theme.palette.bulbs ?? theme.palette.glow).multiplyScalar((0.75 + 0.25 * Math.sin(clock.t * 2)) * opt.glow);

    if (interior.place) for (const [name, p] of panels) if (anchors[name]?.dynamic && p.el.parentNode === p.wrap) interior.place(name, p.obj, p.hWorld);
    interior.update?.(dt, clock.t);
    ext.torches?.update(dt, clock.t);

    renderer.render(scene, camera);
    css.render(cssScene, camera);
    if (interior.overlayActive?.()) { over.render(overScene, camera); overDirty = true; }
    else if (overDirty) { over.clear(); overDirty = false; }
  }

  const undockedState = () => Object.values(anchors).some(a => a.noDock && a.states?.includes(state)); // CSS3D ignores view offsets
  let lastUndocked = null;
  function resize() {
    lastUndocked = undockedState();
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h); css.setSize(w, h); over.setSize(w, h);
    camera.aspect = w / h; camera.fov = opt.fov * (w / h < 0.8 ? 1.25 : 1);
    // docked: shift the frame so the camera's target sits in the top part the bottom sheet leaves free.
    // CSS3D ignores view offsets, which is fine because the active panel lives in the dock then.
    if (opt.docked && !undockedState()) camera.setViewOffset(w, h, 0, h * 0.24, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    if (theme) {
      shots.landing = landingShot(); placeLookout();
      if (flight) { // the window changed mid-flight (tiling WMs do this on open): bend the path's end to the new pose
        const s = shotOf(flight.to);
        flight.fixP.copy(s.pos).sub(flight.path.p.getPoint(1)); flight.fixL.copy(s.look).sub(flight.path.l.getPoint(1));
      } else if (camera.userData.ready) { const s = shotOf(state); camera.position.copy(s.pos); look.copy(s.look); camera.lookAt(look); }
    }
  }
  const ro = new ResizeObserver(resize); ro.observe(host);
  // phones: the on-screen keyboard changes the visual viewport without always resizing the host
  const vvFix = () => requestAnimationFrame(resize);
  window.visualViewport?.addEventListener("resize", vvFix); window.visualViewport?.addEventListener("scroll", vvFix);
  addEventListener("orientationchange", vvFix);
  const onVis = () => { running = !document.hidden && !paused; };
  document.addEventListener("visibilitychange", onVis);

  function applyGlow() {
    EM.window.color.set(theme.palette.glow).multiplyScalar(opt.glow);
    spill.intensity = 30 * opt.glow;
  }
  function setOptions(o) {
    const prev = { ...opt }; Object.assign(opt, o);
    renderer.setPixelRatio(Math.min(devicePixelRatio, opt.pixelRatio)); over.setPixelRatio(Math.min(devicePixelRatio, opt.pixelRatio));
    if (scene.fog) scene.fog.density = opt.fog;
    stars.visible = opt.stars > 0;
    board.visible = rocks.visible = !opt.docked; // the landing form is in the dock then, so the empty board would just block the view
    resize();
    if (theme) applyGlow();
    if (prev.docked !== opt.docked && !flight) { setActive(state); goTo(state, { instant: true }); }
  }

  function disposeTree(root) {
    root.traverse(o => {
      o.geometry?.dispose();
      const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(mm => { mm.map?.dispose(); mm.dispose(); });
    });
  }
  function dispose() {
    // panels first, so the page keeps its content even if GL teardown throws; next may be a lifted panel too
    for (const [, p] of [...panels].reverse()) p.home?.insertBefore(p.el, p.next?.parentNode === p.home ? p.next : null);
    panels.clear();
    cancelAnimationFrame(raf); ro.disconnect(); sizeObs.disconnect(); document.removeEventListener("visibilitychange", onVis);
    disposeTree(scene); disposeTree(overScene); renderer.dispose(); over.dispose();
    host.replaceChildren();
  }

  setOptions({});
  raf = requestAnimationFrame(frame);

  return {
    resize, setTheme, attach, detachAll, enterNear, goTo, scrub, setOptions, dispose, savePose, enterFromSaved,
    emit: (evt, data) => interior?.on?.(evt, data, fire),
    douse: () => ext.torches?.douse(), ignite: o => ext.torches?.ignite(o),
    wrapOf: name => panels.get(name)?.wrap,
    get state() { return state; }, get fps() { return fpsShown; }, get rendered() { return rendered; },
    set onArrive(fn) { onArrive = fn; }, set onEvent(fn) { onEvent = fn; },
    pause(p) { paused = p; running = !p && !document.hidden; },
    renderer, camera, scene,
  };
}

export function webglOK() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
