// LEDGER (picked by Miko, round 2): the Records Dept. office, in detail.
// Typist's return with a working typewriter (waiting), open ledger on a book stand (verdict),
// card file (card), wall ledger (leaderboard). Foreground parts that must pass in front of DOM panels
// (paper bail, the stamp mid-slam) live in `overlay`, which renders above the CSS3D layer.
import * as THREE from "three";
import { builder, canvasTex, rand } from "./kit3d.js";

const DESK_Y = 1.735;              // top of the leather inlay
const TW = new THREE.Vector3(-5.6, 1.42, -0.9); // typewriter on the typist's return
const PAPER = { px: 520, width: 1.95, padL: 38, fontPx: 17 };
const CHAR_W = PAPER.fontPx * 0.6 * (PAPER.width / PAPER.px); // Courier Prime advance is 0.6em
const PAPER_TILT = -0.32;

function phong(color, shininess = 60, specular = 0x333333) { return new THREE.MeshPhongMaterial({ color, shininess, specular }); }
const lam = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });

function textures() {
  const r = rand(7);
  return {
    wall: canvasTex(512, 512, (x, w, h) => {
      x.fillStyle = "#5e4b35"; x.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 32) { x.fillStyle = i % 64 ? "#57452f" : "#634f38"; x.fillRect(i, 0, 16, h); }
      x.fillStyle = "#6e5a40"; for (let yy = 12; yy < h * 0.6; yy += 48) for (let xx = 8; xx < w; xx += 32) { x.beginPath(); x.arc(xx, yy, 2.2, 0, 7); x.fill(); }
      // wainscot
      x.fillStyle = "#3a2b1f"; x.fillRect(0, h * 0.64, w, h * 0.36);
      x.fillStyle = "#2c2018"; x.fillRect(0, h * 0.64, w, 12); x.fillRect(0, h - 14, w, 14);
      x.strokeStyle = "#4a3828"; x.lineWidth = 6;
      for (let i = 0; i < 4; i++) x.strokeRect(i * 128 + 14, h * 0.64 + 28, 100, h * 0.36 - 60);
    }, [4, 1]),
    floor: canvasTex(512, 512, (x, w, h) => {
      x.fillStyle = "#33241a"; x.fillRect(0, 0, w, h);
      for (let row = 0; row < 16; row++) {
        let xx = -(row * 97 % 200);
        while (xx < w) {
          const len = 140 + r() * 160, c = ["#3b2a1e", "#36261b", "#412f22", "#3e2c1f"][(r() * 4) | 0];
          x.fillStyle = c; x.fillRect(xx + 2, row * 32 + 1, len - 4, 30);
          x.strokeStyle = "#00000022"; x.lineWidth = 1;
          for (let g = 0; g < 3; g++) { x.beginPath(); x.moveTo(xx + 6, row * 32 + 6 + g * 8 + r() * 4); x.bezierCurveTo(xx + len * .3, row * 32 + 4 + r() * 20, xx + len * .6, row * 32 + 8 + r() * 16, xx + len - 6, row * 32 + 8 + g * 7); x.stroke(); }
          xx += len;
        }
      }
    }, [5, 4]),
    rug: canvasTex(512, 384, (x, w, h) => {
      x.fillStyle = "#5a1f1a"; x.fillRect(0, 0, w, h);
      x.strokeStyle = "#e8d9b0"; x.lineWidth = 6; x.strokeRect(18, 18, w - 36, h - 36);
      x.strokeStyle = "#5b4b8a"; x.lineWidth = 14; x.strokeRect(40, 40, w - 80, h - 80);
      x.fillStyle = "#e8d9b0";
      for (let i = 60; i < w - 60; i += 28) { x.fillRect(i, 26, 8, 8); x.fillRect(i, h - 34, 8, 8); }
      x.translate(w / 2, h / 2); x.rotate(Math.PI / 4); x.strokeStyle = "#cdb98a"; x.lineWidth = 5; x.strokeRect(-70, -70, 140, 140); x.strokeRect(-40, -40, 80, 80);
    }),
    wood: canvasTex(256, 256, (x, w, h) => {
      x.fillStyle = "#4a3324"; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(${20 + r() * 30},${10 + r() * 15},5,.35)`; x.lineWidth = 1 + r() * 2; x.beginPath(); const y = r() * h; x.moveTo(0, y); x.bezierCurveTo(w * .3, y + r() * 10 - 5, w * .6, y + r() * 10 - 5, w, y + r() * 6 - 3); x.stroke(); }
    }, [2, 1]),
    leather: canvasTex(128, 128, (x, w, h) => { x.fillStyle = "#4e1c18"; x.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(0,0,0,${r() * .15})`; x.fillRect(r() * w, r() * h, 2, 2); } x.strokeStyle = "#b08d57"; x.lineWidth = 2; x.strokeRect(5, 5, w - 10, h - 10); }),
    page: canvasTex(512, 640, (x, w, h) => {
      x.fillStyle = "#e8d9b0"; x.fillRect(0, 0, w, h);
      x.fillStyle = "#7fa3c466"; for (let yy = 70; yy < h; yy += 22) x.fillRect(0, yy, w, 1.5);
      x.fillStyle = "#b8261e88"; x.fillRect(60, 0, 2, h); x.fillRect(380, 0, 1.5, h); x.fillRect(440, 0, 1.5, h);
      x.fillStyle = "#1f1b16"; x.font = "28px 'Special Elite', monospace"; x.fillText("1926 — 2025", 120, 46);
      x.strokeStyle = "#1f1b16cc"; x.lineWidth = 1.6;
      for (let yy = 88; yy < h - 20; yy += 22) {
        // handwriting scribbles: name column, then a tick in naughty or nice
        x.beginPath(); let xx = 72; x.moveTo(xx, yy);
        const end = 150 + r() * 200;
        while (xx < end) { xx += 3 + r() * 5; x.lineTo(xx, yy - 2 - r() * 8); xx += 3 + r() * 4; x.lineTo(xx, yy - r() * 3); }
        x.stroke();
        const col = r() < 0.4 ? 395 : 455; x.beginPath(); x.moveTo(col, yy - 6); x.lineTo(col + 6, yy - 1); x.lineTo(col + 18, yy - 14); x.stroke();
      }
    }),
    clock: canvasTex(256, 256, (x, w, h) => {
      x.fillStyle = "#e8d9b0"; x.beginPath(); x.arc(128, 128, 120, 0, 7); x.fill();
      x.fillStyle = "#1f1b16"; x.font = "bold 30px 'Special Elite', monospace"; x.textAlign = "center"; x.textBaseline = "middle";
      for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2 - Math.PI / 2; x.fillText(String(i), 128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); }
      x.font = "14px 'Courier Prime', monospace"; x.fillText("RECORDS DEPT.", 128, 170);
    }),
    plate: canvasTex(256, 48, (x, w, h) => { x.fillStyle = "#1b1a19"; x.fillRect(0, 0, w, h); x.fillStyle = "#cdb98a"; x.font = "bold 26px 'Special Elite', monospace"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("NORTH POLE  No.5", w / 2, h / 2 + 2); }),
    notice: (title, body) => canvasTex(256, 320, (x, w, h) => {
      x.fillStyle = "#efe4c4"; x.fillRect(0, 0, w, h); x.strokeStyle = "#1f1b16"; x.lineWidth = 4; x.strokeRect(10, 10, w - 20, h - 20);
      x.fillStyle = "#1f1b16"; x.textAlign = "center"; x.font = "bold 26px 'Special Elite', monospace"; title.split("\n").forEach((t, i) => x.fillText(t, w / 2, 56 + i * 30));
      x.font = "17px 'Courier Prime', monospace"; body.split("\n").forEach((t, i) => x.fillText(t, w / 2, 150 + i * 24));
      x.fillStyle = "#b8261e"; x.font = "bold 22px 'Stardos Stencil', sans-serif"; x.save(); x.translate(w * .66, h - 48); x.rotate(-0.2); x.strokeStyle = "#b8261e"; x.lineWidth = 3; x.strokeRect(-56, -18, 112, 34); x.fillText("FILED", 0, 6); x.restore();
    }),
  };
}

export const ledger = {
  key: "ledger", name: "Ledger",
  premise: "North Pole Records Dept. A deadpan clerk types your file and stamps it.",
  palette: { sky: 0x070e1b, glow: 0xffb54a, bulbs: 0xffd9a0, skyLight: 0x7d93c4 },
  typed: true, // waiting feed is typed out on the typewriter
  feed: [
    "Requesting file: @{u}",
    "Repos on record: 3",
    "Reading advent-bot (30 commits)",
    "1 AWS key found. Withheld from Santa.",
    "Commits titled \"Update\": 14",
    "Comments narrating code: 41",
    "Planning docs on file: 3",
    "Drafting the letter...",
  ],
  copy: {
    title: "Santa Claude's Naughty List",
    premise: "The workshop is offline, so Santa Claude is auditing developers on his behalf. Two charges on file: exposed secrets and code slop.",
    label: "GitHub username to look up",
    cta: "Open my file",
    waitTitle: "Form NL-25: Conduct review",
    verdictTitle: "Re: your conduct, 2026",
    letter: `<p>Dear @dasher-dev,</p><p>With the workshop offline, the reviewing has fallen to me. I have read your three most recent public repositories in full, which is more than anyone else has done.</p><p>The findings are entered below. They are, regrettably, in your own handwriting.</p>`,
    stamp: "COAL", sig: "Santa Claude, Acting Clerk", toCard: "Take your carbon copy", toBoard: "See the room's ledger",
    boardTitle: "The ledger, this room",
  },
  drawSign(ctx, c) {
    ctx.fillStyle = "#e8d9b0"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "#1f1b16"; ctx.lineWidth = 10; ctx.strokeRect(14, 14, c.width - 28, c.height - 28);
    ctx.lineWidth = 3; ctx.strokeRect(30, 30, c.width - 60, c.height - 60);
    ctx.fillStyle = "#1f1b16"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `86px "Special Elite", monospace`; ctx.fillText("RECORDS DEPT.", c.width / 2, c.height * 0.43);
    ctx.font = `26px "Courier Prime", monospace`; ctx.fillStyle = "#5b4b8a"; ctx.fillText("naughty & nice · est. 1823 · knock loudly", c.width / 2, c.height * 0.78);
  },

  build({ ROOM }) {
    const g = new THREE.Group(), overlay = new THREE.Group();
    const T = textures(), b = builder(), R = rand(11);
    const M = {
      wall: lam(0xffffff, { map: T.wall }), floor: lam(0xffffff, { map: T.floor }), ceil: lam(0x2a2018), beam: lam(0x3a2a1d, { flatShading: true }),
      wood: lam(0xffffff, { map: T.wood }), woodDark: lam(0x3b281b), leather: lam(0xffffff, { map: T.leather }),
      brass: phong(0xb08d57, 70, 0x775533), chrome: phong(0xcfcfcf, 110, 0x888888), enamel: phong(0x1b1a19, 90, 0x555555),
      rubber: lam(0x121212), keycap: lam(0xe8e0cc), paper: lam(0xe8d9b0), paperW: lam(0xf3ead2), ink: lam(0x1f1b16), oxblood: lam(0x8a3324),
      carbon: lam(0x5b4b8a), metal: phong(0x6f6a5e, 30, 0x222222), metalDark: lam(0x5a554b), red: lam(0xa3241c), white: lam(0xf1ede4),
      iron: phong(0x2a2826, 40, 0x333333), coal: lam(0x1e1d1c, { flatShading: true }), glass: new THREE.MeshPhongMaterial({ color: 0x9fb6d9, transparent: true, opacity: 0.25, shininess: 120 }),
      rug: lam(0xffffff, { map: T.rug }), page: lam(0xffffff, { map: T.page }), clock: lam(0xffffff, { map: T.clock }), plate: new THREE.MeshBasicMaterial({ map: T.plate }),
      fire: new THREE.MeshBasicMaterial({ color: 0xff8a2a }), bulb: new THREE.MeshBasicMaterial({ color: 0xffe2b0 }),
    };

    // ── room shell
    const hw = ROOM.w / 2 - 0.02, hd = ROOM.d / 2 - 0.02, H = ROOM.h;
    const plane = (w, h, mat, pos, rot) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...pos); m.rotation.set(...rot); g.add(m); };
    plane(ROOM.w, ROOM.d, M.floor, [0, 0.01, 0], [-Math.PI / 2, 0, 0]);
    plane(ROOM.w, ROOM.d, M.ceil, [0, H - 0.2, 0], [Math.PI / 2, 0, 0]);
    plane(ROOM.w, H, M.wall, [0, H / 2, -hd], [0, 0, 0]);
    plane(ROOM.d, H, M.wall, [-hw, H / 2, 0], [0, Math.PI / 2, 0]);
    plane(ROOM.d, H, M.wall, [hw, H / 2, 0], [0, -Math.PI / 2, 0]);
    const sw = (ROOM.w - 3.2) / 2;
    plane(sw, H, M.wall, [-(1.6 + sw / 2), H / 2, hd], [0, Math.PI, 0]);
    plane(sw, H, M.wall, [1.6 + sw / 2, H / 2, hd], [0, Math.PI, 0]);
    plane(3.2, H - 4.6, M.wall, [0, 4.6 + (H - 4.6) / 2, hd], [0, Math.PI, 0]);
    for (let i = 0; i < 5; i++) b.box(ROOM.w, 0.5, 0.45, M.beam, 0, H - 0.45, -6 + i * 3);
    b.box(0.45, 0.5, ROOM.d, M.beam, -4, H - 0.9, 0); b.box(0.45, 0.5, ROOM.d, M.beam, 4, H - 0.9, 0);
    // skirting + door casing
    b.box(ROOM.w, 0.3, 0.08, M.woodDark, 0, 0.15, -hd + 0.04);
    b.box(0.08, 0.3, ROOM.d, M.woodDark, -hw + 0.04, 0.15, 0); b.box(0.08, 0.3, ROOM.d, M.woodDark, hw - 0.04, 0.15, 0);
    b.box(0.3, 4.8, 0.12, M.woodDark, -1.75, 2.4, hd - 0.06); b.box(0.3, 4.8, 0.12, M.woodDark, 1.75, 2.4, hd - 0.06); b.box(3.8, 0.3, 0.12, M.woodDark, 0, 4.75, hd - 0.06);
    // rug
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(10, 6.6), M.rug); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.03, -1.4); g.add(rug);

    // ── filing cabinets (left wall)
    for (let i = 0; i < 6; i++) {
      const z = -6.6 + i * 1.75;
      b.box(1.4, 4.4, 1.62, M.metal, -8.9, 2.2, z);
      b.box(1.5, 0.12, 1.7, M.metalDark, -8.9, 4.46, z);
      for (let d = 0; d < 4; d++) {
        const open = i === 2 && d === 1 ? 0.9 : 0;
        const y = 0.62 + d * 1.05;
        b.box(0.06, 0.94, 1.42, M.metalDark, -8.17 + open, y, z);
        b.box(0.04, 0.18, 0.42, M.paperW, -8.13 + open, y + 0.22, z);       // label card
        b.box(0.1, 0.06, 0.46, M.brass, -8.1 + open, y - 0.05, z);         // pull
        if (open) {
          b.box(0.9, 0.7, 1.3, M.metal, -8.6 + open, y - 0.05, z);
          for (let f = 0; f < 9; f++) b.box(0.03, 0.62 + R() * 0.12, 1.2, f % 3 ? M.paper : M.carbon, -8.3 + f * 0.11, y + 0.2, z, 0, 0, (R() - 0.5) * 0.25);
        }
      }
    }
    // file boxes stacked on the floor
    for (let i = 0; i < 5; i++) b.box(1.1, 0.7, 0.8, M.paper, -7.4 + (i % 2) * 0.15, 0.35 + Math.floor(i / 2) * 0.72, 5.6 - (i > 2 ? 1.1 : 0), 0, (R() - 0.5) * 0.3);

    // ── shelves of ledgers (right wall)
    const spines = [M.paper, M.carbon, M.oxblood, lam(0xcdb98a), lam(0x3d3a36), lam(0x6b4a2f)];
    for (let s = 0; s < 4; s++) {
      const y = 1.5 + s * 1.65;
      b.box(0.9, 0.12, 12.4, M.wood, 9.1, y, -0.9);
      for (const z of [-6.8, -0.9, 5.0]) b.box(0.08, 0.5, 0.08, M.brass, 9.5, y - 0.3, z, 0, 0, 0.6);
      let z = -6.9;
      while (z < 4.9) {
        const tw = 0.22 + R() * 0.2, th = 1.0 + R() * 0.38, lean = R() < 0.07 ? 0.25 : 0;
        const mat = spines[(R() * spines.length) | 0];
        b.box(0.62, th, tw, mat, 9.12, y + 0.06 + th / 2, z + tw / 2, lean, 0, 0);
        b.box(0.63, 0.05, tw + 0.01, M.brass, 9.115, y + 0.06 + th * 0.78, z + tw / 2, lean, 0, 0);
        z += tw + 0.02 + (R() < 0.05 ? 0.4 : 0);
      }
    }
    // rolling ladder
    b.box(0.08, 7, 0.08, M.woodDark, 8.3, 3.5, 2.4, 0, 0, -0.12); b.box(0.08, 7, 0.08, M.woodDark, 8.3, 3.5, 3.2, 0, 0, -0.12);
    for (let k = 0; k < 9; k++) b.box(0.08, 0.06, 0.8, M.woodDark, 8.73 - k * 0.09, 0.6 + k * 0.75, 2.8);

    // ── pot-belly stove + coal scuttle (back right)
    b.at(7.4, 0, -6.0, 0, 0, 0, () => {
      for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) b.box(0.12, 0.5, 0.12, M.iron, x, 0.25, z);
      b.cyl(0.85, 0.75, 0.25, 16, M.iron, 0, 0.6, 0);
      b.cyl(0.9, 0.85, 1.6, 16, M.iron, 0, 1.5, 0);
      b.cyl(0.7, 0.9, 0.5, 16, M.iron, 0, 2.5, 0);
      b.cyl(0.85, 0.85, 0.08, 16, M.brass, 0, 2.27, 0);
      b.cyl(0.18, 0.18, 6.2, 10, M.iron, 0, 5.8, 0);
      b.box(0.5, 0.45, 0.06, M.brass, 0, 1.45, 0.9);
      b.box(1.1, 0.16, 0.9, M.iron, 1.6, 0.08, 0.4);
      b.cyl(0.42, 0.34, 0.7, 10, M.iron, 1.6, 0.5, 0.4);
      for (let i = 0; i < 9; i++) b.add(new THREE.DodecahedronGeometry(0.16 + R() * 0.06, 0), M.coal, 1.6 + (R() - 0.5) * 0.5, 0.88 + R() * 0.12, 0.4 + (R() - 0.5) * 0.5, R() * 3, R() * 3, 0);
    });
    const fireWin = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.32), M.fire); fireWin.position.set(7.4, 1.45, -5.06); g.add(fireWin);
    const fire = new THREE.PointLight(0xff8a2a, 18, 9, 1.6); fire.position.set(7.4, 1.6, -4.6); g.add(fire);

    // ── coat rack with Santa's hat (he is out)
    b.at(-7.9, 0, 6.4, 0, 0, 0, () => {
      b.cyl(0.07, 0.09, 5.4, 8, M.woodDark, 0, 2.7, 0);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; b.cyl(0.04, 0.04, 0.8, 6, M.woodDark, Math.cos(a) * 0.3, 0.35, Math.sin(a) * 0.3, 0, -a, 0.9); b.cyl(0.03, 0.03, 0.5, 6, M.brass, Math.cos(a) * 0.22, 5.0, Math.sin(a) * 0.22, 0, -a, 1.0); }
      b.cyl(0.42, 0.48, 0.22, 12, M.white, 0.38, 5.12, 0);
      b.cone(0.42, 1.1, 12, M.red, 0.42, 5.7, 0.05, 0.25, 0, -0.5);
      b.sphere(0.15, M.white, 0.78, 6.1, 0.18);
      b.box(0.16, 1.6, 0.08, M.carbon, -0.3, 4.3, 0.08, 0, 0, 0.1);
    });

    // ── wall dressing: clock, notices, pendant lamps
    b.cyl(0.95, 0.95, 0.14, 24, M.woodDark, -9.5, 6.4, -1.0, 0, 0, Math.PI / 2);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.82, 24), M.clock); clock.position.set(-9.42, 6.4, -1.0); clock.rotation.y = Math.PI / 2; g.add(clock);
    const hands = new THREE.Group(); hands.position.set(-9.38, 6.4, -1.0); hands.rotation.y = Math.PI / 2; g.add(hands);
    const hourH = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.02), M.ink); hourH.geometry.translate(0, 0.18, 0); hands.add(hourH);
    const minH = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.62, 0.02), M.ink); minH.geometry.translate(0, 0.28, 0); hands.add(minH);
    const notices = [
      ["NO SECRETS\nIN REPOS", "by order of\nthe Records Dept.\n\nKeys found will\nbe withheld from\nSanta and reported."],
      ["FORM NL-25", "to be filed in\ntriplicate.\n\nCarbon copies\nmay be posted\npublicly."],
      ["\"UPDATE\" IS\nNOT A COMMIT\nMESSAGE", "\n\nThe clerk\nwill find out\nwhat you\nupdated."],
    ];
    notices.forEach(([t, body], i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.62), lam(0xffffff, { map: T.notice(t, body) }));
      const pos = [[-9.5, 6.1, -5.4, Math.PI / 2, 0.04], [-9.5, 6.3, 3.4, Math.PI / 2, -0.05], [5.6, 6.6, -7.55, 0, 0.03]][i];
      m.position.set(pos[0] + (pos[3] ? 0.03 : 0), pos[1], pos[2] + (pos[3] ? 0 : 0.03)); m.rotation.set(0, pos[3], pos[4]); g.add(m);
    });
    for (const x of [-3.5, 3.5]) {
      b.cyl(0.015, 0.015, 1.6, 4, M.iron, x, H - 1.6, 1.8);
      b.add(new THREE.CylinderGeometry(0.15, 0.75, 0.55, 14, 1, true), M.brass, x, H - 2.6, 1.8);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 6), M.bulb); bulb.position.set(x, H - 2.8, 1.8); g.add(bulb);
    }

    // ── clerk's desk
    b.at(0.6, 0, -1.8, 0, 0, 0, () => {
      b.box(7.8, 0.2, 3.5, M.wood, 0, 1.625, 0);
      b.box(7.9, 0.08, 3.6, M.woodDark, 0, 1.51, 0);
      b.box(6.6, 0.012, 2.6, M.leather, 0, 1.731, 0.1);
      for (const s of [-1, 1]) {
        b.box(2.4, 1.5, 3.3, M.wood, s * 2.55, 0.76, 0);
        for (let d = 0; d < 3; d++) { b.box(2.15, 0.42, 0.05, M.woodDark, s * 2.55, 0.32 + d * 0.47, 1.66); b.box(0.5, 0.05, 0.06, M.brass, s * 2.55, 0.36 + d * 0.47, 1.7); b.box(0.36, 0.12, 0.02, M.paperW, s * 2.55, 0.48 + d * 0.47, 1.69); }
        b.box(2.5, 0.08, 3.4, M.woodDark, s * 2.55, 0.04, 0);
      }
      b.box(2.7, 1.3, 0.06, M.wood, 0, 0.85, -1.6);
      b.box(2.4, 0.3, 0.05, M.woodDark, 0, 1.36, 1.66);
    });
    // swivel chair
    b.at(0.6, 0, -4.4, 0, 0.25, 0, () => {
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; b.box(0.9, 0.08, 0.12, M.iron, Math.cos(a) * 0.45, 0.12, Math.sin(a) * 0.45, 0, -a, 0); b.cyl(0.07, 0.07, 0.1, 8, M.rubber, Math.cos(a) * 0.88, 0.05, Math.sin(a) * 0.88); }
      b.cyl(0.08, 0.1, 1.0, 8, M.iron, 0, 0.62, 0);
      b.cyl(0.85, 0.8, 0.16, 18, M.wood, 0, 1.15, 0);
      b.add(new THREE.CylinderGeometry(0.88, 0.88, 0.9, 18, 1, true, Math.PI * 0.15, Math.PI * 0.7), M.wood, 0, 1.75, 0, 0, Math.PI, 0);
      for (let k = 0; k < 5; k++) { const a = Math.PI * (1.15 + k * 0.175); b.box(0.06, 0.55, 0.06, M.woodDark, Math.cos(a) * 0.82, 1.45, -Math.sin(a) * 0.82 * -1); }
    });

    // ── the open ledger on its stand (verdict lives on the right page)
    // the book stand and lamp hide while the wall ledger is up: they would sit right under it
    const deskSet = new THREE.Group(); g.add(deskSet); const ds = builder();
    // the stand stays put; the book is its own group so it can lie closed, rise and open (see bookPose)
    ((b) => b.at(0.55, DESK_Y, -2.35, -0.42, 0, 0, () => {
      b.box(6.4, 0.1, 0.3, M.woodDark, 0, 0.05, 0.25, 0.42, 0, 0);   // stand lip
      b.box(6.3, 4.3, 0.1, M.woodDark, 0, 2.15, -0.2);               // stand back
    }))(ds);
    const BOOK = new THREE.Group(); deskSet.add(BOOK);
    const leftHalf = new THREE.Group(), rightHalf = new THREE.Group(); BOOK.add(leftHalf, rightHalf);
    for (const [half, sx] of [[leftHalf, -1], [rightHalf, 1]]) {
      const hb = builder();
      hb.box(3.125, 4.3, 0.12, M.oxblood, sx * 1.5625, 2.15, -0.1);   // board
      hb.box(3.0, 4.15, 0.16, M.paper, sx * 1.55, 2.15, 0.0, 0, -sx * 0.05, 0); // page block bowing from the spine
      for (const y of [0.15, 4.15]) hb.box(0.3, 0.3, 0.16, M.brass, sx * 3.05, y, -0.06); // corner guards
      if (sx < 0) hb.box(0.06, 1.2, 0.01, M.red, -0.05, 0.2, 0.11);   // ribbon bookmark
      hb.flush(half);
    }
    { const sb = builder(); sb.box(0.3, 4.3, 0.14, M.brass, 0, 2.15, -0.08); sb.flush(BOOK); } // spine edge
    const easeIO = k => k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2, clamp01 = k => Math.min(1, Math.max(0, k));
    // r: 0 lying closed on the desk .. 1 upright on the stand; o: 0 closed .. 1 open
    function bookPose(r, o) {
      const er = easeIO(r), eo = easeIO(o);
      BOOK.position.set(2.1 + (0.55 - 2.1) * eo, DESK_Y + 0.2 * (1 - er) + 0.9 * Math.sin(Math.PI * er), -0.05 + (-2.35 + 0.05) * er + 0.7 * Math.sin(Math.PI * er));
      BOOK.rotation.x = -Math.PI / 2 + (Math.PI / 2 - 0.42) * er;
      rightHalf.rotation.y = -Math.PI * (1 - eo); rightHalf.position.z = 0.17 * (1 - eo);
    }
    const BOOK_RISE = 0.9, BOOK_OPEN_AT = 0.75, BOOK_OPEN = 1.05; // seconds
    bookPose(1, 1);

    // ── desk things
    // banker's lamp, back left
    ((b) => b.at(-4.2, DESK_Y, -3.0, 0, 0.3, 0, () => {
      b.cyl(0.38, 0.45, 0.12, 16, M.brass, 0, 0.06, 0);
      b.cyl(0.04, 0.04, 1.5, 8, M.brass, 0, 0.8, 0);
      b.box(0.04, 0.04, 0.5, M.brass, 0, 1.52, 0.22);
      b.add(new THREE.CylinderGeometry(0.42, 0.42, 1.3, 16, 1, true, 0, Math.PI), M.oxblood, 0, 1.55, 0.45, 0, 0, Math.PI / 2);
      b.cyl(0.02, 0.02, 0.5, 4, M.brass, 0.25, 1.05, 0.38);
    }))(ds);
    ds.flush(deskSet);
    const lampBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.0, 8), M.bulb); lampBulb.rotation.z = Math.PI / 2; lampBulb.position.set(-4.2 + Math.sin(0.3) * 0.45, DESK_Y + 1.45, -3.0 + Math.cos(0.3) * 0.45); deskSet.add(lampBulb);
    const lamp = new THREE.PointLight(0xffc27a, 26, 10, 1.6); lamp.position.set(-3.6, DESK_Y + 1.2, -2.4); g.add(lamp);
    // inkwell + quill, stack of files, mug, spike of receipts
    b.cyl(0.2, 0.24, 0.28, 10, M.glass, -2.6, DESK_Y + 0.14, -0.8); b.cyl(0.18, 0.18, 0.18, 10, M.ink, -2.6, DESK_Y + 0.1, -0.8);
    b.cyl(0.012, 0.03, 1.0, 5, M.white, -2.55, DESK_Y + 0.62, -0.8, 0.3, 0, -0.35);
    b.add(new THREE.ConeGeometry(0.08, 0.5, 4), M.white, -2.38, DESK_Y + 0.98, -0.7, 0.3, 0, -0.35, 0.4, 1, 1);
    for (let i = 0; i < 7; i++) b.box(1.3, 0.05, 1.0, i % 3 ? M.paper : M.carbon, -2.2 + (R() - 0.5) * 0.1, DESK_Y + 0.03 + i * 0.055, -1.9, 0, (R() - 0.5) * 0.2, 0);
    b.cyl(0.19, 0.17, 0.38, 12, M.white, -1.2, DESK_Y + 0.19, -0.45); b.cyl(0.16, 0.16, 0.02, 12, lam(0x2a160c), -1.2, DESK_Y + 0.37, -0.45);
    b.add(new THREE.TorusGeometry(0.11, 0.03, 6, 10, Math.PI), M.white, -1.0, DESK_Y + 0.2, -0.45, 0, 0, -Math.PI / 2);
    b.cyl(0.14, 0.16, 0.06, 10, M.iron, 4.1, DESK_Y + 0.03, -3.0); b.cyl(0.01, 0.01, 0.6, 4, M.chrome, 4.1, DESK_Y + 0.33, -3.0);
    for (let i = 0; i < 6; i++) b.box(0.5, 0.01, 0.35, M.paperW, 4.1, DESK_Y + 0.08 + i * 0.07, -3.0, 0, R() * 3, (R() - 0.5) * 0.15);
    // in/out trays
    for (let t = 0; t < 2; t++) { const y = DESK_Y + 0.05 + t * 0.5; b.box(1.5, 0.04, 1.1, M.brass, 3.7, y, -2.0); for (const [x, z] of [[-0.72, -0.52], [0.72, -0.52], [-0.72, 0.52], [0.72, 0.52]]) b.box(0.04, 0.5, 0.04, M.brass, 3.7 + x, y + 0.25, -2.0 + z); for (let i = 0; i < 4; i++) b.box(1.3, 0.03, 0.95, M.paper, 3.7, y + 0.05 + i * 0.04, -2.0, 0, (R() - 0.5) * 0.15, 0); }
    // ink pad
    b.box(0.9, 0.1, 0.6, M.iron, -0.55, DESK_Y + 0.05, -0.15); b.box(0.8, 0.02, 0.5, lam(0x8a1d17), -0.55, DESK_Y + 0.11, -0.15);
    // card file (card lives here)
    b.at(3.55, DESK_Y, -0.65, 0, -0.22, 0, () => {
      b.box(1.7, 0.55, 1.0, M.wood, 0, 0.275, 0);
      b.box(1.74, 0.05, 1.04, M.brass, 0, 0.56, 0);
      for (let i = 0; i < 14; i++) b.box(1.55, 0.5 + (i % 4 === 0 ? 0.12 : 0), 0.015, i % 5 ? M.paperW : M.carbon, 0, 0.6, -0.4 + i * 0.05, -0.15 + i * 0.01, 0, 0);
      b.box(0.3, 0.12, 0.04, M.brass, 0, 0.3, 0.52);
    });

    // ── typist's return + typewriter
    b.at(TW.x, 0, TW.z - 0.1, 0, 0, 0, () => {
      b.box(3.2, 0.14, 2.3, M.wood, 0, TW.y - 0.07, 0);
      for (const [x, z] of [[-1.45, -1.0], [1.45, -1.0], [-1.45, 1.0], [1.45, 1.0]]) { b.cyl(0.07, 0.05, TW.y - 0.14, 8, M.woodDark, x, (TW.y - 0.14) / 2, z); b.cyl(0.09, 0.09, 0.08, 8, M.brass, x, 0.04, z); }
      b.box(3.0, 0.08, 2.1, M.woodDark, 0, 0.35, 0);
      for (let i = 0; i < 5; i++) b.box(1.2, 0.04, 0.9, M.paper, -0.6, 0.41 + i * 0.045, 0.2);
    });
    const tw = new THREE.Group(); tw.position.copy(TW); g.add(tw);
    const twb = builder();
    // body: side profile extruded across the width
    const prof = new THREE.Shape();
    // profile written as (world z, y); rotating the extrusion by +90° about y maps shape x to world -z
    [[-0.75, 0.14], [-0.75, 0.86], [-0.1, 0.9], [0.15, 0.78], [0.85, 0.32], [0.85, 0.14]].forEach(([z, y], i) => i ? prof.lineTo(-z, y) : prof.moveTo(-z, y));
    const bodyGeo = new THREE.ExtrudeGeometry(prof, { depth: 2.0, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 });
    twb.add(bodyGeo, M.enamel, -1.0, 0, 0, 0, Math.PI / 2, 0);
    twb.box(2.25, 0.14, 1.75, M.enamel, 0, 0.07, 0);
    for (const [x, z] of [[-1.0, -0.75], [1.0, -0.75], [-1.0, 0.75], [1.0, 0.75]]) twb.cyl(0.09, 0.09, 0.06, 8, M.rubber, x, -0.02, z);
    // front brand plate
    const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.17), M.plate); plateMesh.position.set(0, 0.23, 0.91); tw.add(plateMesh);
    // keyboard: four staggered rows of round keys on stalks
    const keyRows = [11, 11, 10, 9], keyPos = [];
    const slopeY = z => 0.78 - (z - 0.15) * 0.66;
    keyRows.forEach((n, r) => {
      const z = 0.3 + r * 0.15;
      for (let k = 0; k < n; k++) {
        const x = (k - (n - 1) / 2) * 0.17 + r * 0.03;
        const y = slopeY(z) + 0.14;
        keyPos.push([x, y, z]);
        twb.box(0.02, 0.18, 0.02, M.chrome, x, y - 0.09, z - 0.02, 0.5, 0, 0);
      }
    });
    twb.box(1.3, 0.05, 0.07, M.chrome, 0, slopeY(0.95) + 0.12, 0.95); // space bar
    twb.box(0.02, 0.12, 0.02, M.chrome, -0.5, slopeY(0.95) + 0.06, 0.93); twb.box(0.02, 0.12, 0.02, M.chrome, 0.5, slopeY(0.95) + 0.06, 0.93);
    const capGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.035, 14), rimGeo = new THREE.CylinderGeometry(0.078, 0.078, 0.03, 14);
    const caps = new THREE.InstancedMesh(capGeo, M.keycap, keyPos.length), rims = new THREE.InstancedMesh(rimGeo, M.chrome, keyPos.length);
    const km = new THREE.Matrix4(), kq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0, 0)), ks = new THREE.Vector3(1, 1, 1), kp = new THREE.Vector3();
    const setKey = (i, dip) => {
      const [x, y, z] = keyPos[i];
      caps.setMatrixAt(i, km.compose(kp.set(x, y + 0.02 - dip, z), kq, ks)); rims.setMatrixAt(i, km.compose(kp.set(x, y - dip, z), kq, ks));
      caps.instanceMatrix.needsUpdate = rims.instanceMatrix.needsUpdate = true;
    };
    keyPos.forEach((_, i) => setKey(i, 0));
    tw.add(caps, rims);
    // top deck: typebar basket, ribbon spools, bell
    twb.add(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 20, 1, false, -Math.PI / 2, Math.PI), M.iron, 0, 0.9, -0.05);
    for (let k = 0; k < 15; k++) { const a = -Math.PI / 2 + (k + 0.5) / 15 * Math.PI; twb.box(0.015, 0.015, 0.45, M.chrome, Math.sin(a) * 0.3, 0.94, -0.05 + Math.cos(a) * 0.3, 0, a, 0); }
    for (const s of [-1, 1]) { twb.cyl(0.24, 0.24, 0.05, 16, M.chrome, s * 0.72, 0.92, -0.1); twb.cyl(0.17, 0.17, 0.07, 16, s < 0 ? M.ink : M.red, s * 0.72, 0.96, -0.1); twb.cyl(0.05, 0.05, 0.09, 8, M.chrome, s * 0.72, 0.98, -0.1); }
    twb.box(0.12, 0.2, 0.05, M.chrome, 0, 1.0, 0.0); // type guide
    twb.box(2.7, 0.05, 0.08, M.chrome, 0, 0.94, -0.62); // carriage rail
    twb.flush(tw);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.brass); bell.position.set(0.95, 0.9, 0.12); tw.add(bell);
    // carriage (moves along x)
    const carriage = new THREE.Group(); carriage.position.set(0, 0.95, -0.42); tw.add(carriage);
    const cb = builder();
    cb.cyl(0.17, 0.17, 2.3, 18, M.rubber, 0, 0.22, 0, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) { cb.cyl(0.15, 0.15, 0.12, 14, M.enamel, s * 1.23, 0.22, 0, 0, 0, Math.PI / 2); cb.cyl(0.1, 0.1, 0.1, 12, M.chrome, s * 1.33, 0.22, 0, 0, 0, Math.PI / 2); cb.box(0.08, 0.42, 0.55, M.enamel, s * 1.15, 0.12, -0.05); }
    cb.box(2.1, 0.02, 0.6, M.chrome, 0, 0.5, -0.24, -1.05, 0, 0); // paper table
    cb.cyl(0.03, 0.03, 0.55, 6, M.chrome, -1.32, 0.42, 0.1, 0.4, 0, 0); cb.cyl(0.03, 0.03, 0.45, 6, M.chrome, -1.32, 0.6, 0.38, 1.4, 0, 0); // return lever
    cb.box(2.3, 0.1, 0.12, M.enamel, 0, -0.04, 0);
    cb.flush(carriage);
    // paper bail: rod and rollers sit in front of the paper, so a copy rides in the overlay while typing
    const bailParts = () => { const gg = new THREE.Group(); const bb = builder(); bb.cyl(0.018, 0.018, 2.15, 6, M.chrome, 0, 0.47, 0.1, 0, 0, Math.PI / 2); for (const x of [-0.45, 0.45]) bb.cyl(0.05, 0.05, 0.14, 10, M.rubber, x, 0.47, 0.1, 0, 0, Math.PI / 2); for (const s of [-1, 1]) bb.box(0.03, 0.22, 0.03, M.chrome, s * 1.07, 0.38, 0.08); bb.flush(gg); return gg; };
    carriage.add(bailParts());
    const bailOverlay = bailParts(); overlay.add(bailOverlay); bailOverlay.visible = false;

    // ── the rubber stamp (lives in overlay while it slams onto the letter)
    const stamp = new THREE.Group();
    { const sb = builder(); sb.box(0.62, 0.16, 0.42, M.woodDark, 0, 0.12, 0); sb.box(0.6, 0.05, 0.4, M.red, 0, 0.025, 0); sb.cyl(0.07, 0.09, 0.4, 10, M.wood, 0, 0.4, 0); sb.sphere(0.17, M.wood, 0, 0.66, 0, 1, 0.85, 1, 12); sb.box(0.63, 0.04, 0.43, M.brass, 0, 0.21, 0); sb.flush(stamp); }
    const STAMP_HOME = new THREE.Vector3(-0.55, DESK_Y + 0.12, -0.15);
    stamp.position.copy(STAMP_HOME); g.add(stamp);

    // ── wall ledger (leaderboard) frame
    b.box(14.2, 6.9, 0.3, M.woodDark, 0, 5.5, -7.45);
    b.box(13.6, 6.3, 0.05, M.paper, 0, 5.5, -7.28);
    b.box(3.6, 0.5, 0.08, M.brass, 0, 8.75, -7.3);
    for (const x of [-5, 5]) b.cyl(0.03, 0.03, 0.6, 4, M.brass, x, 8.9, -7.4);

    b.flush(g);

    // lights
    const fill = new THREE.PointLight(0xffd9a0, 38, 26, 1.3); fill.position.set(0, 7.2, 2); g.add(fill);
    const fill2 = new THREE.PointLight(0xffd9a0, 12, 16, 1.5); fill2.position.set(-4, 6, 2.5); g.add(fill2);

    // ── behaviour
    const startCx = PAPER.width / 2 - PAPER.padL * (PAPER.width / PAPER.px);
    const tws = { cx: startCx, cxT: startCx, h: 0.5, keyDown: -1, keyT: 0, bellT: 9 };
    let stampAnim = null, fire_ = () => {};
    const v3 = new THREE.Vector3(), q3 = new THREE.Quaternion(), e3 = new THREE.Euler(), up = new THREE.Vector3();

    const anchors = {
      waiting: { pos: [TW.x, TW.y + 1.8, TW.z - 0.5], rot: [PAPER_TILT, 0, 0], width: PAPER.width, px: PAPER.px, states: ["waiting"], dynamic: true },
      verdict: { pos: [0.55 - 1.55, 0, 0], rot: [-0.42, 0, 0], width: 2.85, px: 400, states: ["verdict"], dynamic: true }, // printed on the left page
      evidence: { pos: [0.55 - 1.55, 0, 0], rot: [-0.42, 0, 0], width: 2.85, px: 640, states: ["verdict"], dynamic: true }, // left page
      roomboard: { pos: [0.55 + 1.55, 0, 0], rot: [-0.42, 0, 0], width: 2.85, px: 400, states: ["verdict"], dynamic: true }, // printed on the right page
      card: { pos: [3.55, DESK_Y + 1.62, -0.72], rot: [-0.12, -0.22, 0], width: 2.0, px: 520, states: ["card"] },
      leaderboard: { pos: [0, 5.5, -7.22], rot: [0, 0, 0], width: 13, px: 1240, states: ["leaderboard"] },
    };

    return {
      group: g, overlay, anchors,
      shots: {
        waiting: { pos: [-4.7, 4.5, 1.9], look: [-5.6, 3.05, -1.3] },
        verdict: { pos: [0.55, 5.98, 1.91], look: [0.55, 3.7, -3.2], minAspect: 1.6, dock: { pos: [1.4, 6.3, 0.6], look: [1.1, 4.7, -3.8] } }, // square-on to the letter, leaderboard beside it
        card: { pos: [2.46, 3.98, 3.12], look: [3.55, 3.35, -0.72] }, // pulled back: the card holds the share block
        leaderboard: { pos: [0, 6.7, 3.6], look: [0, 6.25, -7.4] },
        owner: { pos: [-6.0, 3.0, 3.2], look: [-7.2, 1.9, -3.4] }, // the open drawer: backdrop for the owner's file
      },
      // per-frame placement of panels whose 3D position depends on their own height or on moving parts
      place(name, obj, hWorld) {
        if (name === "waiting") {
          // paper rises out of the platen: its bottom edge sits on the platen top, offset with the carriage
          const h = (tws.h += (hWorld - tws.h) * 0.12);
          up.set(0, Math.cos(PAPER_TILT), Math.sin(PAPER_TILT));
          v3.set(TW.x + tws.cx, TW.y + 0.95 + 0.38, TW.z - 0.42 + 0.02).addScaledVector(up, h / 2);
          obj.position.copy(v3); obj.quaternion.setFromEuler(e3.set(PAPER_TILT, 0, 0));
          bailOverlay.position.set(TW.x + tws.cx, TW.y + 0.95, TW.z - 0.42);
        } else if (name === "verdict" || name === "roomboard") {
          // printed on the open book: centred on its page block (pages are a fixed height in CSS)
          v3.set(name === "verdict" ? -1.55 : 1.55, 2.15, 0.1).applyEuler(e3.set(-0.42, 0, 0)).add(up.set(0.55, DESK_Y, -2.35));
          obj.position.copy(v3); obj.quaternion.setFromEuler(e3.set(-0.42, 0, 0));
        } else if (name === "evidence") {
          // top-aligned with the letter on the left-hand page
          const h = Math.min(hWorld, 4.1), top = 0.15 + Math.max(h, tws.verdictH ?? h);
          up.set(0, Math.cos(-0.42), Math.sin(-0.42));
          v3.set(0.55 - 1.55, DESK_Y, -2.35).addScaledVector(up, top - h / 2).add(new THREE.Vector3(0, 0, 0.12).applyEuler(e3.set(-0.42, 0, 0)));
          obj.position.copy(v3); obj.quaternion.setFromEuler(e3.set(-0.42, 0, 0));
        }
      },
      on(evt, data, fire) {
        fire_ = fire;
        if (evt === "type") {
          if (data.ch !== " ") { if (tws.keyDown >= 0) setKey(tws.keyDown, 0); tws.keyDown = (data.ch.charCodeAt(0) * 7) % keyPos.length; tws.keyT = 0.09; setKey(tws.keyDown, 0.045); }
          if (data.col === 34) tws.bellT = 0;
        }
        else if (evt === "reset") { tws.cxT = tws.cx = startCx; tws.h = 0.5; }
        else if (evt === "state") { bailOverlay.visible = data === "waiting"; if (data !== "verdict" && stampAnim) { stampAnim = null; stamp.position.copy(STAMP_HOME); stamp.rotation.set(0, 0, 0); g.add(stamp); } }
        else if (evt === "stampRun") stampAnim = { t: 0, fired: false }; // not used by the site: the mark animates on its own
        else if (evt === "stampAt") tws.stampAt = data; // letter px from its top-left: where the mark will land
        else if (evt === "target") deskSet.visible = data !== "leaderboard";
        else if (evt === "bookClose") { tws.bookT = null; bookPose(0, 0); }       // lying shut on the desk, waiting for the camera
        else if (evt === "bookOpen") tws.bookT = performance.now();             // rise, then open (wall clock: app.js reveals the pages on a timer)
        else if (evt === "bookOpenNow") { tws.bookT = null; bookPose(1, 1); }
      },
      update(dt, t) {
        if (tws.bookT != null) {
          const bt = (performance.now() - tws.bookT) / 1000;
          bookPose(clamp01(bt / BOOK_RISE), clamp01((bt - BOOK_OPEN_AT) / BOOK_OPEN));
          if (bt >= BOOK_OPEN_AT + BOOK_OPEN) { tws.bookT = null; bookPose(1, 1); }
        }
        lamp.intensity = 26 + Math.sin(t * 13) * 0.3;
        fire.intensity = 16 + Math.sin(t * 9) * 2 + Math.sin(t * 23) * 1.5;
        minH.rotation.z = -t * 0.05; hourH.rotation.z = -t * 0.004 - 1.2;
        // carriage: quick step while typing, a slide on carriage return
        const k = tws.cxT > tws.cx ? 6 : 30;
        tws.cx += (tws.cxT - tws.cx) * Math.min(1, dt * k);
        carriage.position.x = tws.cx;
        if (tws.keyDown >= 0 && (tws.keyT -= dt) <= 0) { setKey(tws.keyDown, 0); tws.keyDown = -1; }
        tws.bellT += dt; bell.scale.setScalar(1 + Math.max(0, 0.25 - tws.bellT) * 1.6);
        // stamp: lift from the pad, hover over the letter, slam, lift, home
        if (stampAnim) {
          const s = stampAnim; s.t += dt;
          const h = tws.verdictH ?? 3.5, W = 2.85;
          up.set(0, Math.cos(-0.42), Math.sin(-0.42));
          const normal = new THREE.Vector3(0, Math.sin(0.42), Math.cos(0.42));
          const px = W / 640, at = tws.stampAt ?? { x: 560, y: 70 };
          const target = new THREE.Vector3(0.55 + 1.55 - W / 2 + at.x * px, DESK_Y, -2.35).addScaledVector(up, 0.15 + h - at.y * px).addScaledVector(normal, 0.13);
          const above = target.clone().addScaledVector(normal, 1.4);
          const T0 = 0.5, T1 = 1.0, T2 = 1.12, T3 = 1.45, T4 = 2.2;
          if (stamp.parent !== overlay) overlay.add(stamp);
          let p, tilt;
          if (s.t < T0) { p = STAMP_HOME.clone().lerp(above, s.t / T0); tilt = (s.t / T0); }
          else if (s.t < T1) { p = above; tilt = 1; }
          else if (s.t < T2) { p = above.clone().lerp(target, (s.t - T1) / (T2 - T1)); tilt = 1; if (!s.fired && s.t > T2 - 0.03) { s.fired = true; fire_("stamp"); } }
          else if (s.t < T3) { p = target; tilt = 1; if (!s.fired) { s.fired = true; fire_("stamp"); } }
          else if (s.t < T4) { const k2 = (s.t - T3) / (T4 - T3); p = target.clone().lerp(STAMP_HOME, k2); p.addScaledVector(normal, Math.sin(k2 * Math.PI) * 1.2); tilt = 1 - k2; }
          else { p = STAMP_HOME; tilt = 0; stampAnim = null; g.add(stamp); }
          stamp.position.copy(p);
          stamp.rotation.set(tilt * (Math.PI / 2 - 0.42), tilt * 0.19, 0); // handle along the page normal, face on the paper, twisted like the mark
        }
      },
      overlayActive: () => bailOverlay.visible || stamp.parent === overlay,
    };
  },
};
