// Each theme: palette (numbers for three.js; CSS vars live in themes.css), copy, interior build, anchors, camera shots.
// Anchors: pos/rot in world units, width = panel width in world units, px = panel DOM width.

const tex = (THREE, w, h, draw) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
const lambert = (THREE, color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const basic = (THREE, color) => new THREE.MeshBasicMaterial({ color });

function room(THREE, ROOM, group, { floor, walls, ceiling }) {
  const hw = ROOM.w / 2 - 0.02, hd = ROOM.d / 2 - 0.02;
  const plane = (w, h, mat, pos, rot) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...pos); m.rotation.set(...rot); group.add(m); return m; };
  plane(ROOM.w, ROOM.d, floor, [0, 0.01, 0], [-Math.PI / 2, 0, 0]);
  plane(ROOM.w, ROOM.d, ceiling, [0, ROOM.h - 0.2, 0], [Math.PI / 2, 0, 0]);
  plane(ROOM.w, ROOM.h, walls, [0, ROOM.h / 2, -hd], [0, 0, 0]);
  plane(ROOM.d, ROOM.h, walls, [-hw, ROOM.h / 2, 0], [0, Math.PI / 2, 0]);
  plane(ROOM.d, ROOM.h, walls, [hw, ROOM.h / 2, 0], [0, -Math.PI / 2, 0]);
  // front wall, with the doorway left open
  const sw = (ROOM.w - 3.2) / 2;
  plane(sw, ROOM.h, walls, [-(1.6 + sw / 2), ROOM.h / 2, hd], [0, Math.PI, 0]);
  plane(sw, ROOM.h, walls, [1.6 + sw / 2, ROOM.h / 2, hd], [0, Math.PI, 0]);
  plane(3.2, ROOM.h - 4.6, walls, [0, 4.6 + (ROOM.h - 4.6) / 2, hd], [0, Math.PI, 0]);
}

const signText = (ctx, c, { bg, fg, font, text, sub, border }) => {
  ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height);
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 10; ctx.strokeRect(14, 14, c.width - 28, c.height - 28); }
  ctx.fillStyle = fg; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = font; ctx.fillText(text, c.width / 2, sub ? c.height * 0.42 : c.height / 2);
  if (sub) { ctx.font = `28px "Courier Prime", monospace`; ctx.fillText(sub, c.width / 2, c.height * 0.78); }
};

// ───────────────────────────── 1 LEDGER ─────────────────────────────
const ledgerRound1 = { // superseded by ledger.js
  key: "ledger", name: "Ledger",
  premise: "North Pole Records Dept. A deadpan clerk types your file and stamps it.",
  palette: { sky: 0x0b1626, glow: 0xffb54a, bulbs: 0xffd9a0, skyLight: 0x9fb6d9 },
  copy: {
    kicker: "Records Dept. · Form NL-25",
    title: "Santa Claude's Naughty List",
    premise: "The workshop is offline, so Santa Claude is auditing developers on his behalf. Two charges on file: exposed secrets and code slop.",
    label: "GitHub username to look up",
    cta: "Open my file",
    waitTitle: "Pulling your file",
    verdictTitle: "Re: your conduct, 2026",
    letter: `<p>Dear @dasher-dev,</p><p>With the workshop offline, the reviewing has fallen to me. I have read your three most recent public repositories in full, which is more than anyone else has done.</p><p>The findings are entered below. They are, regrettably, in your own handwriting.</p>`,
    stamp: "COAL", sig: "Santa Claude, Acting Clerk", toCard: "Take your carbon copy", toBoard: "See the room's ledger",
    boardTitle: "The ledger, this room",
  },
  drawSign: (ctx, c) => signText(ctx, c, { bg: "#e8d9b0", fg: "#1f1b16", border: "#1f1b16", font: `86px "Special Elite", monospace`, text: "RECORDS DEPT.", sub: "naughty & nice · est. 1823" }),
  build({ THREE, ROOM, box }) {
    const g = new THREE.Group();
    const wallT = tex(THREE, 512, 512, (x, w, h) => {
      x.fillStyle = "#5c4a34"; x.fillRect(0, 0, w, h);
      x.fillStyle = "#4b3b29"; for (let i = 0; i < w; i += 64) x.fillRect(i, 0, 6, h);
      x.fillStyle = "#3a2c20"; x.fillRect(0, h * 0.62, w, h * 0.38);
      x.fillStyle = "#2a2018"; x.fillRect(0, h * 0.62, w, 10);
    });
    wallT.wrapS = THREE.RepeatWrapping; wallT.repeat.set(3, 1);
    const floorT = tex(THREE, 512, 512, (x, w, h) => {
      x.fillStyle = "#36261b"; x.fillRect(0, 0, w, h);
      for (let r = 0; r < 16; r++) for (let k = 0; k < 4; k++) { x.fillStyle = ["#3b2a1e", "#36261b", "#412f22"][(r * 3 + k) % 3]; x.fillRect(k * 128 + (r % 2) * 64, r * 32, 128, 31); }
    });
    floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(4, 4);
    room(THREE, ROOM, g, { floor: lambert(THREE, 0xffffff, { map: floorT }), walls: lambert(THREE, 0xffffff, { map: wallT }), ceiling: lambert(THREE, 0x2a2018) });

    const metal = lambert(THREE, 0x6f6a5e, { flatShading: true }), brass = lambert(THREE, 0xb08d57), wood = lambert(THREE, 0x4a3324), manila = lambert(THREE, 0xe8d9b0), ink = lambert(THREE, 0x1f1b16);
    // filing cabinets along the left wall
    for (let i = 0; i < 6; i++) {
      const z = -6.6 + i * 1.75;
      box(1.4, 4.4, 1.6, metal, -8.9, 2.2, z, g);
      for (let d = 0; d < 4; d++) { box(0.05, 0.9, 1.3, lambert(THREE, 0x5f5a4f), -8.18, 0.7 + d * 1.05, z, g); box(0.1, 0.08, 0.4, brass, -8.12, 0.9 + d * 1.05, z, g); }
    }
    // shelves of ledgers on the right wall
    const spines = [0xe8d9b0, 0x5b4b8a, 0x8a3324, 0xcdb98a, 0x3d3a36];
    for (let s = 0; s < 4; s++) {
      box(0.6, 0.12, 12, wood, 9.2, 1.6 + s * 1.6, -1, g);
      for (let k = 0; k < 26; k++) box(0.5, 1.1 + (k * 7 % 5) * 0.05, 0.36, lambert(THREE, spines[(k * 3 + s) % 5]), 9.2, 2.2 + s * 1.6, -6.6 + k * 0.44, g);
    }
    // desk
    box(7.6, 0.25, 3.4, wood, 0, 1.6, -1.6, g);
    for (const [x, z] of [[-3.6, -3.1], [3.6, -3.1], [-3.6, -0.1], [3.6, -0.1]]) box(0.25, 1.6, 0.25, wood, x, 0.8, z, g);
    box(2.2, 1.5, 3.2, wood, -2.6, 0.75, -1.6, g);
    // open ledger on a tilted lectern (the verdict sits on it)
    const lectern = new THREE.Group(); lectern.position.set(0.6, 1.75, -1.7); lectern.rotation.x = -0.42; g.add(lectern);
    box(3.2, 4.1, 0.12, ink, 0, 1.75, -0.08, lectern);
    box(3.05, 3.95, 0.1, manila, 0, 1.75, 0.0, lectern);
    // typewriter
    box(1.9, 0.5, 1.4, ink, -2.6, 1.98, -1.0, g); box(2.3, 0.22, 0.4, ink, -2.6, 2.3, -1.45, g);
    for (let k = 0; k < 12; k++) box(0.1, 0.08, 0.1, lambert(THREE, 0xd8d0bc), -3.3 + k * 0.13, 2.26, -0.5 - (k % 3) * 0.14, g);
    // index card holder
    box(2.2, 0.35, 0.6, brass, 2.8, 1.9, -0.9, g);
    // rubber stamp
    box(0.6, 0.18, 0.4, lambert(THREE, 0x8a1d17), 1.8, 1.82, 0.2, g);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.5, 8), wood); handle.position.set(1.8, 2.15, 0.2); g.add(handle);
    // big wall ledger frame (the leaderboard sits on it)
    box(13.8, 7.0, 0.3, wood, 0, 5.2, -7.45, g);
    // brass lamp
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.6, 12, 1, true), lambert(THREE, 0xb08d57, { side: THREE.DoubleSide })); shade.position.set(-1.0, 3.5, -2.6); g.add(shade);
    box(0.08, 1.8, 0.08, brass, -1.0, 2.6, -2.6, g);
    const lamp = new THREE.PointLight(0xffc27a, 60, 14, 1.5); lamp.position.set(-1.0, 3.3, -2.2); g.add(lamp);
    const fill = new THREE.PointLight(0xffd9a0, 40, 24, 1.4); fill.position.set(0, 7, 2); g.add(fill);
    return {
      group: g,
      anchors: {
        waiting: { pos: [-2.6, 3.05, -1.55], rot: [-0.18, 0, 0], width: 1.95, px: 520, states: ["waiting"] },
        verdict: { pos: [0.6, 3.5, -2.45], rot: [-0.42, 0, 0], width: 2.85, px: 640, states: ["verdict"] },
        card: { pos: [2.8, 2.75, -0.95], rot: [-0.12, -0.22, 0], width: 2.0, px: 520, states: ["card"] },
        leaderboard: { pos: [0, 5.2, -7.25], rot: [0, 0, 0], width: 13, px: 1240, states: ["leaderboard"] },
      },
      shots: {
        waiting: { pos: [-2.1, 3.6, 1.4], look: [-2.6, 2.95, -1.5] },
        verdict: { pos: [0.6, 5.0, 2.2], look: [0.6, 3.35, -2.4], dockDrop: 1.6 },
        card: { pos: [2.3, 3.1, 1.5], look: [2.8, 2.7, -0.95] },
        leaderboard: { pos: [0, 4.9, 6.6], look: [0, 5.1, -7.4] },
      },
      update: (dt, t) => { lamp.intensity = 58 + Math.sin(t * 13) * 0.6; },
    };
  },
};

// ───────────────────────────── 2 BOOKING ─────────────────────────────
const booking = {
  key: "booking", name: "Booking",
  premise: "North Pole PD, Precinct 1. A weary detective books you on two charges.",
  palette: { sky: 0x0d1422, glow: 0xf2d53c, bulbs: 0xf26b1d, skyLight: 0xa7b6cf },
  copy: {
    kicker: "North Pole PD · Precinct 1",
    title: "Santa Claude's Naughty List",
    premise: "The workshop is offline. Santa Claude is booking developers on two charges: exposed secrets and code slop.",
    label: "Suspect's GitHub username",
    cta: "Turn yourself in",
    waitTitle: "Building the case",
    verdictTitle: "Charge sheet",
    letter: `<p>@dasher-dev. Sit down.</p><p>I've been doing this a long time, kid. Three repos. I read every one. You want to tell me about the commit you called “Update”? Which one, you ask. Good question.</p><p>Here's what we've got.</p>`,
    stamp: "BOOKED: COAL", sig: "Det. Santa Claude, badge 2512", toCard: "Get your mugshot", toBoard: "See the most-wanted wall",
    boardTitle: "Most wanted, this room",
  },
  drawSign: (ctx, c) => signText(ctx, c, { bg: "#111111", fg: "#f2d53c", border: "#f2d53c", font: `96px "Anton", sans-serif`, text: "NORTH POLE PD", sub: "precinct 1 · walk-ins welcome" }),
  build({ THREE, ROOM, box }) {
    const g = new THREE.Group();
    const block = tex(THREE, 512, 512, (x, w, h) => {
      x.fillStyle = "#cfcabb"; x.fillRect(0, 0, w, h);
      x.strokeStyle = "#b5b0a0"; x.lineWidth = 4;
      for (let r = 0; r < 8; r++) { x.beginPath(); x.moveTo(0, r * 64); x.lineTo(w, r * 64); x.stroke(); for (let k = 0; k < 4; k++) { const xx = k * 128 + (r % 2) * 64; x.beginPath(); x.moveTo(xx, r * 64); x.lineTo(xx, r * 64 + 64); x.stroke(); } }
      x.fillStyle = "#6d6a5f"; x.fillRect(0, h * 0.7, w, h * 0.3);
    });
    block.wrapS = THREE.RepeatWrapping; block.repeat.set(3, 1);
    const lino = tex(THREE, 256, 256, (x, w, h) => { for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { x.fillStyle = (r + k) % 2 ? "#8f8a7a" : "#a9a491"; x.fillRect(k * 64, r * 64, 64, 64); } });
    lino.wrapS = lino.wrapT = THREE.RepeatWrapping; lino.repeat.set(6, 5);
    room(THREE, ROOM, g, { floor: lambert(THREE, 0xffffff, { map: lino }), walls: lambert(THREE, 0xffffff, { map: block }), ceiling: lambert(THREE, 0x9a968a) });

    // height chart on the back wall
    const chart = tex(THREE, 512, 640, (x, w, h) => {
      x.fillStyle = "#f5f3ee"; x.fillRect(0, 0, w, h);
      x.fillStyle = "#111"; x.font = `bold 30px "Anton", sans-serif`;
      for (let i = 0; i <= 20; i++) { const y = h - i * 30; x.fillRect(0, y, i % 2 ? 60 : w, i % 2 ? 2 : 4); if (i % 2 === 0) x.fillText(`${Math.round(i / 2)}'`, 8, y - 6); }
    });
    const ch = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 8), basic(THREE, 0xffffff)); ch.material.map = chart; ch.position.set(0, 4.3, -7.55); g.add(ch);
    // corkboard on the left wall
    const cork = lambert(THREE, 0xb98a55, { flatShading: true }), steel = lambert(THREE, 0x6e737a, { flatShading: true }), black = lambert(THREE, 0x111111), orange = lambert(THREE, 0xf26b1d);
    box(0.2, 5.0, 7.6, lambert(THREE, 0x3d2a1a), -9.5, 4.3, -1.6, g);
    box(0.25, 4.6, 7.2, cork, -9.45, 4.3, -1.6, g);
    // steel desk + clipboard
    box(5.2, 0.2, 2.6, steel, 4.4, 1.6, 0.9, g);
    box(0.2, 1.6, 2.6, steel, 2.0, 0.8, 0.9, g); box(0.2, 1.6, 2.6, steel, 6.8, 0.8, 0.9, g);
    const clip = new THREE.Group(); clip.position.set(4.0, 1.7, 0.4); clip.rotation.set(-0.25, -0.35, 0); g.add(clip);
    box(3.1, 4.0, 0.1, lambert(THREE, 0x7a5a3a), 0, 2.0, -0.1, clip); box(1.0, 0.3, 0.2, steel, 0, 4.0, 0, clip);
    // camera on a tripod, facing the height chart
    for (const a of [0, 2.1, 4.2]) { const leg = box(0.08, 2.8, 0.08, black, Math.sin(a) * 0.5, 1.3, -1.2 + Math.cos(a) * 0.5, g); leg.rotation.set(Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25); }
    box(0.8, 0.6, 0.6, black, 0, 2.85, -1.2, g);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 10), black); lens.rotation.x = Math.PI / 2; lens.position.set(0, 2.85, -1.6); g.add(lens);
    // most-wanted frame on the right wall
    box(0.2, 7.4, 13.2, black, 9.5, 4.8, -1, g);
    // bench
    box(5, 0.25, 1.2, steel, -4.5, 1.0, 5.8, g);
    // fluorescent tubes
    const tube = basic(THREE, 0xe9f2ff);
    for (const [x, z] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) box(3.2, 0.12, 0.3, tube, x, ROOM.h - 0.35, z, g);
    const l1 = new THREE.PointLight(0xe9f2ff, 70, 26, 1.3); l1.position.set(-3, 7.5, -2); g.add(l1);
    const l2 = new THREE.PointLight(0xe9f2ff, 60, 26, 1.3); l2.position.set(4, 7.5, 2); g.add(l2);
    // evidence-tag orange pin lamp over the board
    const warn = new THREE.PointLight(0xf26b1d, 14, 10, 1.6); warn.position.set(-7.5, 7, -1.6); g.add(warn);
    box(0.5, 0.5, 0.5, orange, -9, 7.4, -1.6, g);
    return {
      group: g,
      anchors: {
        waiting: { pos: [-9.28, 4.3, -1.6], rot: [0, Math.PI / 2, 0], width: 6.8, px: 960, states: ["waiting"] },
        verdict: { pos: [4.0, 3.75, 0.48], rot: [-0.25, -0.35, 0], width: 2.85, px: 640, states: ["verdict"] },
        card: { pos: [0, 4.0, -7.4], rot: [0, 0, 0], width: 3.6, px: 560, states: ["card"] },
        leaderboard: { pos: [9.35, 4.8, -1], rot: [0, -Math.PI / 2, 0], width: 12.6, px: 1240, states: ["leaderboard"] },
      },
      shots: {
        waiting: { pos: [-2.2, 4.4, -1.6], look: [-9.3, 4.3, -1.6] },
        verdict: { pos: [2.0, 5.0, 6.4], look: [4.0, 3.75, 0.5], dockDrop: 1.6 },
        card: { pos: [0, 4.1, 0.2], look: [0, 4.0, -7.4] },
        leaderboard: { pos: [-3.4, 4.9, -1], look: [9.3, 4.8, -1] },
      },
      update: (dt, t) => { l1.intensity = 70 * (Math.sin(t * 37) > 0.985 ? 0.55 : 1); },
    };
  },
};

// ───────────────────────────── 3 BOARD ─────────────────────────────
const board = {
  key: "board", name: "Board",
  premise: "Workshop dispatch hall. A split-flap board decides whether your parcel ships as a gift or coal.",
  palette: { sky: 0x080c14, glow: 0xffb000, bulbs: 0xffb000, skyLight: 0x8fa3c2 },
  copy: {
    kicker: "Workshop dispatch · Gate NL",
    title: "Santa Claude's Naughty List",
    premise: "The workshop is offline, so Santa Claude is checking every parcel before it ships. Two inspections: exposed secrets and code slop.",
    label: "GitHub username on the parcel",
    cta: "Check my departure",
    waitTitle: "Now inspecting",
    verdictTitle: "Dispatch notice",
    letter: `<p>Parcel @dasher-dev,</p><p>Your three most recent repositories were inspected at Gate NL. Two items failed inspection.</p><p>Your gift has been rerouted.</p>`,
    stamp: "REROUTED: COAL", sig: "Santa Claude, Dispatch", toCard: "Print your boarding pass", toBoard: "See the departures board",
    boardTitle: "Departures",
  },
  drawSign: (ctx, c) => {
    ctx.fillStyle = "#0e0e0e"; ctx.fillRect(0, 0, c.width, c.height);
    const cells = "DISPATCH".split(""), cw = 104, x0 = (c.width - cells.length * cw) / 2;
    ctx.font = `bold 110px "Big Shoulders Display", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    cells.forEach((ch, i) => { ctx.fillStyle = "#1c1c1c"; ctx.fillRect(x0 + i * cw + 4, 24, cw - 8, 144); ctx.fillStyle = "#000"; ctx.fillRect(x0 + i * cw + 4, 94, cw - 8, 4); ctx.fillStyle = "#ffb000"; ctx.fillText(ch, x0 + i * cw + cw / 2, 100); });
  },
  build({ THREE, ROOM, box }) {
    const g = new THREE.Group();
    const floorT = tex(THREE, 256, 256, (x, w, h) => { x.fillStyle = "#141414"; x.fillRect(0, 0, w, h); x.fillStyle = "#ffb000"; x.fillRect(0, 120, w, 4); x.fillStyle = "#1c1c1c"; x.fillRect(0, 0, 2, h); });
    floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(5, 4);
    room(THREE, ROOM, g, { floor: lambert(THREE, 0xffffff, { map: floorT }), walls: lambert(THREE, 0x222222), ceiling: lambert(THREE, 0x161616) });
    const black = lambert(THREE, 0x0e0e0e), dark = lambert(THREE, 0x2a2a2a, { flatShading: true }), amber = basic(THREE, 0xffb000);
    // departures board housing
    box(15.6, 7.6, 0.5, black, 0, 5.2, -7.5, g);
    box(15.6, 0.2, 0.6, amber, 0, 9.0 - 0.1, -7.4, g);
    // hanging "now inspecting" display
    box(5.6, 3.6, 0.4, black, -4, 5.6, 0.3, g);
    for (const x of [-6.2, -1.8]) box(0.05, 1.6, 0.05, dark, x, 8.2, 0.3, g);
    // dispatcher counter + printer
    box(6, 1.6, 1.6, dark, 3.6, 0.8, 2.4, g);
    box(6.2, 0.12, 1.8, lambert(THREE, 0x3a3a3a), 3.6, 1.66, 2.4, g);
    box(1.6, 0.7, 1.0, black, 3.6, 2.05, 2.0, g);
    // pedestal with a tagged parcel
    box(2.4, 1.4, 2.4, dark, -5, 0.7, 4.2, g);
    box(1.6, 1.2, 1.6, lambert(THREE, 0xf2f2f2), -5, 2.0, 4.0, g);
    box(1.7, 0.2, 0.25, lambert(THREE, 0x5ce1e6), -5, 2.0, 4.0, g); box(0.25, 1.25, 1.7, lambert(THREE, 0x5ce1e6), -5, 2.0, 4.0, g);
    // conveyor with parcels and coal
    box(18, 0.3, 1.6, dark, 0, 1.4, -4.4, g);
    for (let x = -8.5; x <= 8.5; x += 1) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.6, 6), black); r.rotation.x = Math.PI / 2; r.position.set(x, 1.6, -4.4); g.add(r); }
    const giftMat = lambert(THREE, 0xf2f2f2), ribbon = lambert(THREE, 0x5ce1e6), coal = lambert(THREE, 0x2b2b2b, { flatShading: true });
    const items = [];
    for (let i = 0; i < 9; i++) {
      const isCoal = i % 3 === 1;
      const m = isCoal ? new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), coal) : new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.9), giftMat);
      if (!isCoal) { const rb = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.15, 0.95), ribbon); m.add(rb); }
      m.position.set(-9 + i * 2, 2.1, -4.4); g.add(m); items.push(m);
    }
    const l1 = new THREE.PointLight(0xffb000, 40, 20, 1.4); l1.position.set(0, 7, -4); g.add(l1);
    const l2 = new THREE.PointLight(0xffe2a8, 50, 24, 1.4); l2.position.set(2, 7, 4); g.add(l2);
    return {
      group: g,
      anchors: {
        waiting: { pos: [-4, 5.6, 0.52], rot: [0, 0, 0], width: 5.2, px: 760, states: ["waiting"] },
        verdict: { pos: [3.6, 3.95, 2.0], rot: [-0.18, 0, 0], width: 2.75, px: 640, states: ["verdict"] },
        card: { pos: [-5, 3.6, 4.85], rot: [-0.1, 0.25, 0], width: 2.4, px: 560, states: ["card"] },
        leaderboard: { pos: [0, 5.1, -7.22], rot: [0, 0, 0], width: 15, px: 1400, states: ["leaderboard"] },
      },
      shots: {
        waiting: { pos: [-3.4, 4.9, 5.4], look: [-4, 5.5, 0.4] },
        verdict: { pos: [3.4, 5.3, 7.4], look: [3.6, 3.95, 2.0] },
        card: { pos: [-4.1, 3.7, 7.3], look: [-5, 3.5, 4.8] },
        leaderboard: { pos: [0, 5.0, 6.8], look: [0, 5.1, -7.4] },
      },
      update: (dt) => { for (const m of items) { m.position.x += dt * 0.8; if (m.position.x > 9) m.position.x -= 18; } },
    };
  },
};

export const THEMES = [ledger, booking, board];
import { ledger } from "./ledger.js";
