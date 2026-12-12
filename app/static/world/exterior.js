// The workshop exterior: log cabin, porch, windows, sleigh, woodpile, trees, lookout notice board.
// Static parts are merged per material (see kit3d.js) to keep draw calls low.
import * as THREE from "three";
import { builder, canvasTex, rand } from "./kit3d.js";
import { ROOM, DOOR, terrainHeight, hash } from "./terrain.js";

// planar UVs in world units, so textures keep their scale across differently sized boxes
function planarUV(geo, scale) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

export function buildExterior(scene) {
  const R = rand(3);
  const logT = canvasTex(256, 256, (x, w, h) => {
    const n = 4, lh = h / n;
    for (let i = 0; i < n; i++) {
      const g = x.createLinearGradient(0, i * lh, 0, (i + 1) * lh);
      g.addColorStop(0, "#3d2619"); g.addColorStop(0.18, "#6b4630"); g.addColorStop(0.55, "#5a3a28"); g.addColorStop(0.92, "#3a2417"); g.addColorStop(1, "#1e140d");
      x.fillStyle = g; x.fillRect(0, i * lh, w, lh);
      x.strokeStyle = "#00000030"; for (let k = 0; k < 4; k++) { x.beginPath(); const y = i * lh + 10 + k * 13; x.moveTo(0, y); x.bezierCurveTo(w * .3, y + 3, w * .7, y - 3, w, y); x.stroke(); }
    }
  }, [1, 1]);
  logT.wrapS = logT.wrapT = THREE.RepeatWrapping;
  const stoneT = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = "#3f434b"; x.fillRect(0, 0, w, h);
    for (let r = 0; r < 6; r++) for (let k = 0; k < 5; k++) { x.fillStyle = ["#6b6f78", "#5d616a", "#767a82", "#555962"][(r + k * 3) % 4]; const ox = (r % 2) * 25; x.beginPath(); x.roundRect(k * 52 + ox + 3, r * 43 + 3, 46, 37, 9); x.fill(); }
  });
  stoneT.wrapS = stoneT.wrapT = THREE.RepeatWrapping;
  const shingleT = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = "#24180f"; x.fillRect(0, 0, w, h);
    for (let r = 0; r < 8; r++) for (let k = 0; k < 9; k++) { x.fillStyle = ["#3d281c", "#35231a", "#44301f"][(r * 3 + k) % 3]; x.fillRect(k * 32 + (r % 2) * 16 - 16, r * 32 + 2, 30, 28); }
  });
  shingleT.wrapS = shingleT.wrapT = THREE.RepeatWrapping;

  const M = {
    log: new THREE.MeshLambertMaterial({ map: logT }), stone: new THREE.MeshLambertMaterial({ map: stoneT }), shingle: new THREE.MeshLambertMaterial({ map: shingleT }),
    timber: new THREE.MeshLambertMaterial({ color: 0x3d281c }), logEnd: new THREE.MeshLambertMaterial({ color: 0x9a7350, flatShading: true }),
    snow: new THREE.MeshLambertMaterial({ color: 0xf1f5fa, flatShading: true }), ice: new THREE.MeshPhongMaterial({ color: 0xd8ecff, shininess: 120, transparent: true, opacity: 0.85 }),
    shutter: new THREE.MeshLambertMaterial({ color: 0x8a3324 }), frame: new THREE.MeshLambertMaterial({ color: 0xe8d9b0 }),
    brass: new THREE.MeshPhongMaterial({ color: 0xb08d57, shininess: 70 }), iron: new THREE.MeshLambertMaterial({ color: 0x2a2826 }),
    sleigh: new THREE.MeshPhongMaterial({ color: 0x8a3324, shininess: 50 }), sack: new THREE.MeshLambertMaterial({ color: 0xcdb98a, flatShading: true }),
    window: new THREE.MeshBasicMaterial({ color: 0xffb54a }), lamp: new THREE.MeshBasicMaterial({ color: 0xffc56b }), bulbs: new THREE.MeshBasicMaterial({ color: 0xffd28a }),
    trunk: new THREE.MeshLambertMaterial({ color: 0x3b2a1e }), needles: new THREE.MeshLambertMaterial({ color: 0x1f3a33, flatShading: true }),
  };
  const shell = new THREE.Group(), b = builder();
  const W = ROOM.w + ROOM.wall, D = ROOM.d + ROOM.wall, H = ROOM.h, t = ROOM.wall, FZ = D / 2;

  // foundation + log walls (front wall leaves the doorway open)
  // foundation as a ring, so it never pokes through the interior floor
  for (const s of [-1, 1]) { b.box(W + 0.7, 1.1, 0.75, M.stone, 0, 0.15, s * (D / 2 + 0.05)); b.box(0.75, 1.1, D + 0.7, M.stone, s * (W / 2 + 0.05), 0.15, 0); }
  b.box(t, H, D, M.log, -W / 2, H / 2, 0); b.box(t, H, D, M.log, W / 2, H / 2, 0); b.box(W, H, t, M.log, 0, H / 2, -FZ);
  const side = (W - DOOR.w) / 2;
  b.box(side, H, t, M.log, -(DOOR.w / 2 + side / 2), H / 2, FZ); b.box(side, H, t, M.log, DOOR.w / 2 + side / 2, H / 2, FZ);
  b.box(DOOR.w, H - DOOR.h, t, M.log, 0, DOOR.h + (H - DOOR.h) / 2, FZ);
  b.box(W, 0.3, D, M.timber, 0, H, 0);
  // crossed log ends at the corners
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let y = 0.9; y < H; y += 0.64) {
    const alongX = Math.round(y / 0.64) % 2;
    if (alongX) b.cyl(0.3, 0.3, 1.0, 8, M.logEnd, sx * (W / 2 + 0.25), y, sz * FZ, 0, 0, Math.PI / 2);
    else b.cyl(0.3, 0.3, 1.0, 8, M.logEnd, sx * W / 2, y, sz * (FZ + 0.25), Math.PI / 2, 0, 0);
  }
  // gable roof with shingles, snow blanket, icicles along both eaves
  const rise = 5.2, half = W / 2 + 1.4, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  for (const s of [-1, 1]) {
    b.box(slope, 0.45, D + 2.8, M.shingle, s * half / 2, H + rise / 2, 0, 0, 0, -s * ang);
    b.box(slope * 0.96, 0.4, D + 2.9, M.snow, s * half / 2 * 0.98, H + rise / 2 + 0.4, 0, 0, 0, -s * ang);
    b.cyl(0.32, 0.32, D + 2.9, 8, M.snow, s * (half - 0.15), H + 0.35, 0, Math.PI / 2, 0, 0); // snow lip on the eave
    for (let z = -D / 2 - 1.2; z < D / 2 + 1.2; z += 0.55 + R() * 0.3) {
      const len = 0.3 + R() * 0.9;
      b.cone(0.09 + R() * 0.05, len, 5, M.ice, s * (half - 0.05), H + 0.12 - len / 2, z, Math.PI, 0, 0);
    }
  }
  const gable = new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(0, rise)]);
  for (const z of [FZ, -FZ]) b.add(new THREE.ExtrudeGeometry(gable, { depth: t, bevelEnabled: false }), M.log, 0, H, z - t / 2);
  for (const s of [-1, 1]) b.box(slope + 0.6, 0.35, 0.2, M.timber, s * half / 2, H + rise / 2 + 0.05, FZ + 1.45, 0, 0, -s * ang); // bargeboards
  // round attic window
  b.add(new THREE.TorusGeometry(0.9, 0.16, 6, 20), M.timber, 0, H + 2.1, FZ + 0.25);
  const attic = new THREE.Mesh(new THREE.CircleGeometry(0.86, 20), M.window); attic.position.set(0, H + 2.1, FZ + 0.23); shell.add(attic);
  b.box(0.08, 1.7, 0.1, M.timber, 0, H + 2.1, FZ + 0.3); b.box(1.7, 0.08, 0.1, M.timber, 0, H + 2.1, FZ + 0.3);
  // chimney
  b.box(2.0, 7.5, 2.0, M.stone, 6, H + 3.6, -3); b.box(2.4, 0.3, 2.4, M.stone, 6, H + 7.45, -3); b.box(2.3, 0.35, 2.3, M.snow, 6, H + 7.75, -3);

  // windows: frame, glass, mullions, shutters, snowy sill
  const winGeo = new THREE.PlaneGeometry(2.3, 2.7);
  const addWindow = (x, z, ry) => {
    b.at(x, 4.6, z, 0, ry, 0, () => {
      b.box(2.8, 3.2, 0.25, M.frame, 0, 0, 0.05);
      b.box(0.1, 2.7, 0.1, M.frame, 0, 0, 0.25); b.box(2.3, 0.1, 0.1, M.frame, 0, 0.2, 0.25);
      for (const s of [-1, 1]) { b.box(1.1, 3.0, 0.12, M.shutter, s * 2.05, 0, 0.12, 0, s * 0.35, 0); for (let k = -1; k <= 1; k++) b.box(0.9, 0.06, 0.04, M.timber, s * 2.05, k * 0.8, 0.2, 0, s * 0.35, 0); }
      b.box(3.2, 0.2, 0.6, M.timber, 0, -1.7, 0.3); b.box(3.0, 0.25, 0.55, M.snow, 0, -1.48, 0.32);
    });
    const w = new THREE.Mesh(winGeo, M.window); w.position.set(x, 4.6, z); w.rotation.y = ry; w.translateZ(0.19); shell.add(w);
  };
  addWindow(-6.5, FZ + 0.1, 0); addWindow(6.5, FZ + 0.1, 0);
  for (const z of [-4, 3]) { addWindow(-W / 2 - 0.1, z, -Math.PI / 2); addWindow(W / 2 + 0.1, z, Math.PI / 2); }

  // door casing, open doors, steps, porch roof, lanterns
  b.box(DOOR.w + 0.9, 0.45, 0.7, M.timber, 0, DOOR.h + 0.22, FZ + 0.1);
  b.box(0.4, DOOR.h, 0.6, M.timber, -DOOR.w / 2 - 0.2, DOOR.h / 2, FZ + 0.1); b.box(0.4, DOOR.h, 0.6, M.timber, DOOR.w / 2 + 0.2, DOOR.h / 2, FZ + 0.1);
  for (const s of [-1, 1]) {
    b.at(s * (DOOR.w / 2 - 0.1), DOOR.h / 2, FZ - 1.0, 0, -s * 1.3, 0, () => {
      b.box(DOOR.w / 2, DOOR.h, 0.2, M.timber, 0, 0, 0);
      for (const y of [-1.4, 0, 1.4]) b.box(DOOR.w / 2 - 0.2, 0.18, 0.06, M.shutter, 0, y, 0.12);
    });
  }
  b.box(DOOR.w + 2.4, 0.35, 1.6, M.stone, 0, 0.45, FZ + 1.0); b.box(DOOR.w + 3.2, 0.35, 1.6, M.stone, 0, 0.12, FZ + 2.1);
  for (const s of [-1, 1]) b.cyl(0.18, 0.2, 5.6, 8, M.timber, s * 2.6, 2.8, FZ + 3.0);
  for (const s of [-1, 1]) {
    b.box(3.4, 0.25, 4.0, M.shingle, s * 1.4, 6.15, FZ + 1.6, 0, 0, -s * 0.55);
    b.box(3.3, 0.25, 4.1, M.snow, s * 1.4, 6.38, FZ + 1.6, 0, 0, -s * 0.55);
  }
  const porchLamps = [];
  for (const s of [-1, 1]) {
    b.box(0.06, 0.6, 0.06, M.iron, s * 2.0, DOOR.h + 0.05, FZ + 0.55);
    b.box(0.42, 0.06, 0.42, M.iron, s * 2.0, DOOR.h - 0.28, FZ + 0.55); b.box(0.42, 0.06, 0.42, M.iron, s * 2.0, DOOR.h - 0.9, FZ + 0.55);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.55, 0.32), M.lamp); l.position.set(s * 2.0, DOOR.h - 0.6, FZ + 0.55); shell.add(l); porchLamps.push(l);
  }

  // string lights along the eaves
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 4), M.bulbs, 80);
  { const m = new THREE.Matrix4(); let i = 0;
    for (const s of [-1, 1]) for (let k = 0; k < 40; k++) { const z = -D / 2 - 1.2 + (k + 0.5) * (D + 2.4) / 40; m.makeTranslation(s * (half - 0.1), H - 0.05 - Math.sin((k % 5) / 5 * Math.PI) * 0.35, z); bulbs.setMatrixAt(i++, m); }
  }
  shell.add(bulbs);

  // the sign over the door (texture drawn by the theme)
  const signCanvas = document.createElement("canvas"); signCanvas.width = 1024; signCanvas.height = 192;
  const signTex = new THREE.CanvasTexture(signCanvas); signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.42), new THREE.MeshBasicMaterial({ map: signTex }));
  sign.position.set(0, DOOR.h + 1.45, FZ + 0.48); shell.add(sign);
  b.box(8.0, 1.7, 0.15, M.timber, 0, DOOR.h + 1.45, FZ + 0.38);
  for (const s of [-1, 1]) b.cyl(0.02, 0.02, 0.7, 4, M.iron, s * 3.4, DOOR.h + 2.55, FZ + 0.42);

  // woodpile under a lean-to on the right wall
  b.at(W / 2 + 1.0, 0, -1.5, 0, 0, 0, () => {
    for (let r = 0; r < 6; r++) for (let k = 0; k < 14; k++) b.cyl(0.22, 0.22, 1.2, 7, k % 4 ? M.logEnd : M.trunk, (r % 2) * 0.05, 0.4 + r * 0.42, -2.8 + k * 0.42 + (r % 2) * 0.2, Math.PI / 2, 0, (R() - 0.5) * 0.3);
    b.box(1.8, 0.15, 7.2, M.shingle, 0.3, 3.2, -0.1, 0, 0, -0.3); b.box(1.7, 0.2, 7.2, M.snow, 0.32, 3.36, -0.1, 0, 0, -0.3);
    for (const z of [-3.4, 3.2]) b.box(0.15, 3.0, 0.15, M.timber, 1.0, 1.5, z);
  });

  // Santa's sleigh, parked (he is out): runners, curved body, seat, sack of letters
  b.at(-13.5, 0, 9.5, 0, 0.7, 0, () => {
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([[-2.6, 0.2], [1.6, 0.2], [2.5, 0.45], [2.8, 1.2], [2.3, 1.6], [1.9, 1.2]].map(([x, y]) => new THREE.Vector3(x, y, s * 1.0)));
      b.add(new THREE.TubeGeometry(curve, 24, 0.07, 5, false), M.brass);
      for (const x of [-1.8, -0.2, 1.2]) b.box(0.08, 0.7, 0.08, M.brass, x, 0.55, s * 1.0);
    }
    const prof = new THREE.Shape(); prof.moveTo(-2.4, 0.9); prof.lineTo(1.4, 0.9); prof.quadraticCurveTo(2.4, 1.0, 2.2, 2.4); prof.quadraticCurveTo(1.5, 1.7, 0.6, 1.8); prof.lineTo(-1.2, 1.8); prof.quadraticCurveTo(-1.8, 3.0, -2.5, 2.9); prof.lineTo(-2.4, 0.9);
    b.add(new THREE.ExtrudeGeometry(prof, { depth: 1.9, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 }), M.sleigh, 0, 0, -0.95);
    b.box(1.6, 0.25, 1.8, M.shutter, -1.6, 1.95, 0); b.box(0.2, 1.0, 1.8, M.shutter, -2.35, 2.4, 0);
    b.box(4.6, 0.08, 0.06, M.brass, -0.1, 1.75, 1.0); b.box(4.6, 0.08, 0.06, M.brass, -0.1, 1.75, -1.0);
    b.sphere(0.9, M.sack, 0.3, 2.3, 0, 1, 1.15, 0.9, 7);
    b.box(0.25, 0.4, 0.25, M.sack, 0.3, 3.35, 0);
    b.box(3.6, 0.3, 2.0, M.snow, -0.5, 1.95, 0, 0, 0, 0.02);
  });

  // path: lamp posts, split-rail fence, mailbox
  for (const [x, z] of [[-4, 14], [4, 14], [-4, 24], [4, 24]]) {
    b.cyl(0.12, 0.16, 3.4, 6, M.iron, x, 1.7, z);
    b.box(0.5, 0.08, 0.5, M.iron, x, 3.45, z); b.box(0.55, 0.12, 0.55, M.snow, x, 4.05, z);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.5, 0.36), M.lamp); l.position.set(x, 3.75, z); shell.add(l);
  }
  for (const s of [-1, 1]) for (let z = 11; z < 30; z += 3) {
    const y0 = terrainHeight(s * 5.6, z), y1 = terrainHeight(s * 5.6, z + 3);
    b.box(0.2, 1.5, 0.2, M.timber, s * 5.6, y0 + 0.75, z);
    for (const hgt of [0.6, 1.2]) b.box(0.12, 0.14, 3.1, M.timber, s * 5.6, (y0 + y1) / 2 + hgt, z + 1.5, Math.atan2(y0 - y1, 3), 0, 0);
    b.box(0.3, 0.1, 0.3, M.snow, s * 5.6, y0 + 1.55, z);
  }
  b.cyl(0.08, 0.08, 1.8, 6, M.timber, 3.4, 0.9, 29); b.box(0.7, 0.55, 1.0, M.shutter, 3.4, 2.05, 29); b.box(0.75, 0.15, 1.05, M.snow, 3.4, 2.4, 29);

  // snow drifts hugging the walls
  for (let i = 0; i < 26; i++) {
    const a = i / 26, onSide = i % 2, sx = onSide ? (i % 4 < 2 ? -1 : 1) : 0;
    const x = onSide ? sx * (W / 2 + 0.6) : -W / 2 + a * W, z = onSide ? -D / 2 + R() * D : (i % 4 < 2 ? FZ + 0.6 : -FZ - 0.6);
    if (!onSide && Math.abs(x) < 3 && z > 0) continue;
    b.sphere(1.1 + R(), M.snow, x, 0.2, z, 1.6, 0.45, 1.2, 7);
  }

  // lookout notice board: posts, little roof, lantern (placed by world.js)
  const board = new THREE.Group();
  { const bb = builder();
    for (const s of [-1, 1]) bb.box(0.35, 6.2, 0.35, M.timber, s * 2.85, 3.1, 0);
    bb.box(6.2, 4.1, 0.2, M.log, 0, 3.0, -0.08);
    bb.box(6.5, 0.2, 0.35, M.timber, 0, 0.9, 0); bb.box(6.5, 0.2, 0.35, M.timber, 0, 5.1, 0);
    for (const s of [-1, 1]) { bb.box(3.7, 0.18, 1.4, M.shingle, s * 1.6, 5.85, 0, 0, 0, -s * 0.4); bb.box(3.6, 0.22, 1.5, M.snow, s * 1.6, 6.05, 0, 0, 0, -s * 0.4); }
    bb.box(7, 0.6, 3.4, M.stone, 0, -0.3, 0.4);
    bb.box(0.05, 0.4, 0.05, M.iron, 3.3, 4.9, 0.3);
    bb.flush(board);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.22), M.lamp); lantern.position.set(3.3, 4.5, 0.3); board.add(lantern);
    for (const y of [4.32, 4.68]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.3), M.iron); c.position.set(3.3, y, 0.3); board.add(c); }
  }
  scene.add(board);
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x59606e, flatShading: true }), 40);
  scene.add(rocks);

  b.flush(shell);
  shell.traverse(o => { if (o.isMesh && [M.log, M.stone, M.shingle].includes(o.material)) planarUV(o.geometry, o.material === M.log ? 2.56 : 2.2); });
  board.traverse(o => { if (o.isMesh && [M.log, M.stone, M.shingle].includes(o.material)) planarUV(o.geometry, 2.4); });
  scene.add(shell);

  // trees: trunk, three tiers, two snow caps share one matrix each
  const trees = (() => {
    const parts = [
      [new THREE.CylinderGeometry(0.18, 0.25, 1.2, 6).translate(0, 0.6, 0), M.trunk],
      [new THREE.ConeGeometry(1.2, 1.6, 7).translate(0, 1.6, 0), M.needles],
      [new THREE.ConeGeometry(0.95, 1.4, 7).translate(0, 2.4, 0), M.needles],
      [new THREE.ConeGeometry(0.65, 1.2, 7).translate(0, 3.1, 0), M.needles],
      [new THREE.ConeGeometry(0.62, 0.55, 7).translate(0, 2.68, 0), M.snow],
      [new THREE.ConeGeometry(0.36, 0.45, 7).translate(0, 3.5, 0), M.snow],
    ];
    const meshes = parts.map(([geo, mat]) => new THREE.InstancedMesh(geo, mat, 700));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3();
    let n = 0;
    for (let i = 0; n < 700 && i < 6000; i++) {
      const x = (hash(i, 1) - 0.5) * 520, z = (hash(i, 2) - 0.5) * 520 - 40;
      if (Math.hypot(x, z) < 28 || (Math.abs(x) < 8 && z > 0 && z < 60) || Math.hypot(x + 13.5, z - 9.5) < 6) continue;
      const y = terrainHeight(x, z);
      if (y > 70) continue;
      const k = 1.3 + hash(i, 3) * 2.2;
      q.setFromAxisAngle(pos.set(0, 1, 0), hash(i, 8) * 6);
      m.compose(pos.set(x, y - 0.3, z), q, s.set(k, k * (1 + hash(i, 4) * 0.4), k));
      meshes.forEach(me => me.setMatrixAt(n, m)); n++;
    }
    meshes.forEach(me => { me.count = n; scene.add(me); });
    return meshes;
  })();

  const torches = makeTorches(scene, board, M, porchLamps);
  return { shell, board, rocks, signCanvas, signTex, mats: M, porchLamps, half, H, trees, torches };
}

// Torches and warm pools of light on the snow. Two real point lights; flames, glows and pools are additive
// sprites and decals, so phones pay for almost nothing. ignite() lights them in a stagger; lit by default.
function radialTex(stops) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeTorches(scene, board, M, porchLamps) {
  const glowT = radialTex([[0, "#fff1c8"], [0.18, "#ffb54acc"], [0.5, "#ff7a1a44"], [1, "#ff6a0000"]]);
  const poolT = radialTex([[0, "#ffb060aa"], [0.45, "#ff8a3044"], [1, "#ff6a1000"]]);
  const add = { blending: THREE.AdditiveBlending, depthWrite: false, transparent: true };
  const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.16, 0.6, 6).translate(0, 0.3, 0), coreGeo = new THREE.ConeGeometry(0.08, 0.34, 6).translate(0, 0.17, 0);
  const flameM = new THREE.MeshBasicMaterial({ color: 0xff8a2a, ...add }), coreM = new THREE.MeshBasicMaterial({ color: 0xffe6a0, ...add });
  const list = [], v = new THREE.Vector3();
  const unlitLamp = new THREE.Color(0x2a1e12), litLamp = M.lamp.color.clone();

  function pool(x, z, r, strength = 1) {
    const m = new THREE.Mesh(poolGeo, new THREE.MeshBasicMaterial({ map: poolT, ...add, opacity: strength }));
    m.position.set(x, terrainHeight(x, z) + 0.25, z); m.scale.setScalar(r * 2); m.renderOrder = 2; scene.add(m); return m;
  }
  function torch(parent, x, y, z, worldPos) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.6, 6), M.timber); pole.position.y = 1.3; g.add(pole);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.12, 0.26, 7), M.iron); bowl.position.y = 2.7; g.add(bowl);
    const flame = new THREE.Mesh(flameGeo, flameM), core = new THREE.Mesh(coreGeo, coreM); flame.position.y = core.position.y = 2.8; g.add(flame, core);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, ...add, opacity: 0.9 })); glow.position.y = 3.05; glow.scale.setScalar(2.6); g.add(glow);
    parent.add(g);
    return { g, flame, core, glow, lit: 1, seed: list.length * 1.7 + 0.3 };
  }
  // by the notice board (board-local, so they follow it), then along the path to the cabin
  for (const sx of [-1, 1]) list.push(torch(board, sx * 3.75, -0.05, 1.0));
  for (const [x, z] of [[-6.6, 12.5], [6.6, 17.5], [-6.6, 23], [6.6, 28.5]]) list.push(torch(scene, x, terrainHeight(x, z) - 0.1, z));
  const pools = [];
  for (const t of list) { t.g.updateWorldMatrix(true, false); t.g.getWorldPosition(v); t.pool = pool(v.x, v.z, 3.2); }
  for (const [x, z] of [[-4, 14], [4, 14], [-4, 24], [4, 24]]) pools.push(pool(x, z, 3.4, 0.85));
  for (const l of porchLamps) { l.updateWorldMatrix(true, false); l.getWorldPosition(v); pools.push(pool(v.x, v.z + 1.5, 4.5, 0.9)); }
  const boardLight = new THREE.PointLight(0xff9a40, 0, 16, 1.4); boardLight.position.set(0, 4.2, 3.2); board.add(boardLight);
  const pathLight = new THREE.PointLight(0xff9a40, 0, 22, 1.5); pathLight.position.set(0, 3.2, 20); scene.add(pathLight);
  const BOARD_I = 26, PATH_I = 34;
  let seq = null; // { t, short }

  function apply(t) {
    let sum = 0;
    for (const T of list) {
      const k = T.lit, f = k * (0.86 + 0.09 * Math.sin(t * 11 + T.seed * 5) + 0.05 * Math.sin(t * 23.7 + T.seed));
      T.flame.scale.set(0.4 + 0.6 * k, f * (0.95 + 0.12 * Math.sin(t * 15 + T.seed)), 0.4 + 0.6 * k); T.core.scale.setScalar(Math.max(0.001, f));
      T.flame.visible = T.core.visible = k > 0.02;
      T.glow.material.opacity = 0.9 * f; T.glow.scale.setScalar(2.2 + 0.5 * f);
      T.pool.material.opacity = f; sum += f;
    }
    const avg = sum / list.length, b = (list[0].lit + list[1].lit) / 2;
    boardLight.intensity = BOARD_I * b * (0.9 + 0.1 * Math.sin(t * 13));
    pathLight.intensity = PATH_I * avg * (0.92 + 0.08 * Math.sin(t * 9.3));
    const lamps = seq ? Math.min(1, Math.max(0, seq.t / 0.9)) : 1;
    for (const p of pools) p.material.opacity = 0.9 * lamps;
    M.lamp.color.copy(unlitLamp).lerp(litLamp, lamps);
  }
  return {
    douse() { seq = { t: -1e9 }; for (const T of list) T.lit = 0; },
    ignite({ short } = {}) {
      if (short) { seq = null; for (const T of list) T.lit = 1; return; }
      seq = { t: 0 };
    },
    update(dt, t) {
      if (seq && seq.t > -1e8) {
        seq.t += dt;
        list.forEach((T, i) => {
          const s = (seq.t - 0.12 - i * 0.16) / 0.55; // staggered from the board outwards; sputter, then settle
          T.lit = s <= 0 ? 0 : s >= 1 ? 1 : Math.min(1, s * 1.25) * (0.55 + 0.45 * Math.abs(Math.sin(s * 19 + i)));
        });
        if (seq.t > 2) { seq = null; for (const T of list) T.lit = 1; }
      }
      apply(t);
    },
  };
}
