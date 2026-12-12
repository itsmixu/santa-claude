import { LabKit } from "./kit.js";
import { THEMES } from "./themes.js";
import { createWorld, webglOK } from "./world.js";
import { sfx, unlock, setSound } from "./sfx.js";

const qs = new URLSearchParams(location.search);
const tile = qs.has("tile");
const root = document.documentElement;
const $ = (s, r = document) => r.querySelector(s);
const ui = $("#ui");

// Placeholder room data for the leaderboard (made-up handles).
const ROWS = [
  ["dasher-dev", 1, 87, "coal"], ["tinsel-ops", 3, 41, "coal"], ["frost-byte", 0, 12, "gift"], ["sleighwright", 2, 64, "coal"],
  ["mistletoe-js", 0, 33, "gift"], ["eggnog-rs", 0, 71, "coal"], ["wrap-it-up", 0, 8, "gift"], ["chimney-ci", 1, 22, "coal"],
];
const FEED = [
  ["Requesting workshop records for @dasher-dev", "OPEN"],
  ["3 recent public repos: advent-bot, sleigh-router, cookie-ledger", "FOUND"],
  ["Cloning advent-bot, last 30 commits", "DONE"],
  ["gitleaks: 1 AWS access key in history. Hidden from Santa.", "KEPT", "secret"],
  ["Commit messages read: 14 say “Update”", "SLOP"],
  ["Comments that narrate the code: 41", "SLOP"],
  ["Planning docs: PLAN.md, PLAN_v2.md, IMPLEMENTATION_SUMMARY.md", "SLOP"],
  ["Santa Claude is writing the letter", "NOW"],
];
const TAGS = ["Evidence A", "Evidence B", "Evidence C", "Exhibit 1", "Exhibit 2", "Exhibit 3", "Exhibit 4", "Statement"];

const defaults = {
  state: "landing", autoAdvance: true, waitSpeed: 1, flyDuration: 2.6, scrubOn: false, scrub: 0,
  snow: 1, fog: 0.0025, stars: true, glow: 1, fov: 50, landingDistance: 1,
  houseX: 0.42, sound: true,
  dock: "auto", flat: false, fps: 30, pixelRatio: 1, showFps: false,
};

let world = null, theme = THEMES[0], waitTimer = 0, who = "dasher-dev";
const lookupForm = $(".lookup"), uInput = $("#u");
const panelsEls = [...document.querySelectorAll("[data-anchor]")];
const Q = s => panelsEls.map(p => p.matches(s) ? [p] : [...p.querySelectorAll(s)]).flat();
const q1 = s => Q(s)[0];
const flat = !webglOK() || JSON.parse(localStorage.getItem("lab:naughty:values") || "{}").flat || qs.has("flat");
root.classList.toggle("flat", flat);

function flapify(el, text, animate) {
  const target = String(text).toUpperCase();
  el.classList.add("flap");
  el.innerHTML = [...target].map(() => "<i></i>").join("");
  const cells = [...el.children], CH = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-";
  if (!animate) { cells.forEach((c, i) => c.textContent = target[i]); return; }
  let n = 0;
  const id = setInterval(() => {
    n++;
    cells.forEach((c, i) => c.textContent = n > 4 + i * 1.2 ? target[i] : CH[(Math.random() * CH.length) | 0]);
    if (n > 6 + cells.length * 1.2) clearInterval(id);
  }, 45);
}

function renderCopy() {
  Q("[data-copy]").forEach(el => el.textContent = theme.copy[el.dataset.copy] ?? "");
  Q("[data-copy-html]").forEach(el => el.innerHTML = (theme.copy[el.dataset.copyHtml] ?? "").replaceAll("@dasher-dev", `@${who}`));
  const tb = q1(".leaderboard tbody");
  tb.innerHTML = ROWS.map(([u, s, p, o], i) => `<tr><td>${i + 1}</td><td class="u">@${u}</td><td>${s}</td><td>${p}</td><td class="o ${o === "gift" ? "nice" : ""}">${o === "gift" ? "Gift" : "Coal"}</td></tr>`).join("");
  if (theme.key === "board") {
    tb.querySelectorAll("td.o").forEach(td => flapify(td, td.textContent, false));
    q1(".leaderboard header h2").textContent = "Departures";
  }
}

function resetWaiting() {
  clearTimeout(waitTimer);
  const feed = q1(".feed");
  feed.innerHTML = FEED.map(([m, st, cls], i) =>
    `<li class="${cls ?? ""}">${theme.key === "booking" ? `<span class="tag">${TAGS[i]}</span>` : ""}<span class="msg">${m}</span>${theme.key === "board" ? `<span class="st">${st}</span>` : ""}</li>`).join("");
  q1(".waiting .meter").style.setProperty("--p", "0%");
  q1(".waiting .kept").textContent = "0";
}
// Ledger: each progress line is typed on the typewriter; the carriage, keys and paper follow via world events.
function runTyped(instant) {
  clearTimeout(waitTimer);
  const feed = q1(".feed"); feed.innerHTML = "";
  q1(".waiting .kept").textContent = "0";
  world?.emit("reset");
  const lines = theme.feed.map(l => l.replace("{u}", who));
  if (instant) { feed.innerHTML = lines.map(l => `<li class="in"><span class="msg">${l}</span></li>`).join(""); q1(".waiting .kept").textContent = "1"; return; }
  let li = null, line = 0, col = 0;
  const cps = () => 26 * lab.values.waitSpeed;
  const step = () => {
    if (!li) { li = Object.assign(document.createElement("li"), { className: "in typing", innerHTML: '<span class="msg"></span>' }); feed.append(li); col = 0; }
    const text = lines[line], ch = text[col];
    li.firstChild.textContent += ch;
    world?.emit("type", { col, ch });
    if (ch !== " ") sfx.key();
    if (col === 34) sfx.ding();
    col++;
    if (col < text.length) { waitTimer = setTimeout(step, 1000 / cps() * (0.6 + Math.random() * 0.8) + (ch === " " ? 40 : 0)); return; }
    if (/withheld/i.test(text)) { q1(".waiting .kept").textContent = "1"; li.classList.add("secret"); }
    li.classList.remove("typing"); li = null; line++;
    waitTimer = setTimeout(() => {
      world?.emit("return"); sfx.ret();
      if (line < lines.length) waitTimer = setTimeout(step, 420 / lab.values.waitSpeed);
      else if (lab.values.autoAdvance && world?.state === "waiting") waitTimer = setTimeout(() => go("verdict"), 1400 / lab.values.waitSpeed);
    }, 260 / lab.values.waitSpeed);
  };
  waitTimer = setTimeout(step, 500);
}
function runWaiting(instant) {
  if (theme.typed) return runTyped(instant);
  resetWaiting();
  const items = [...Q(".waiting .feed li")];
  if (instant) { items.forEach(li => li.classList.add("in")); q1(".waiting .meter").style.setProperty("--p", "100%"); q1(".waiting .kept").textContent = "1"; return; }
  let i = 0;
  const step = () => {
    const li = items[i]; li.classList.add("in");
    if (theme.key === "board") flapify(li.querySelector(".st"), FEED[i][1], true);
    if (li.classList.contains("secret")) q1(".waiting .kept").textContent = "1";
    q1(".waiting .meter").style.setProperty("--p", `${Math.round((i + 1) / items.length * 100)}%`);
    i++;
    if (i < items.length) waitTimer = setTimeout(step, 1000 / lab.values.waitSpeed);
    else if (lab.values.autoAdvance && world?.state === "waiting") waitTimer = setTimeout(() => go("verdict"), 1600 / lab.values.waitSpeed);
  };
  waitTimer = setTimeout(step, 400);
}

function clearDecals() { document.querySelectorAll(".stamp-decal").forEach(d => d.remove()); }
function stampDecal() {
  const wrap = world?.wrapOf("verdict"); if (!wrap) return;
  clearDecals();
  const d = Object.assign(document.createElement("div"), { className: "stamp-decal", textContent: theme.copy.stamp });
  wrap.append(d); sfx.stamp();
  wrap.classList.remove("shake"); void wrap.offsetWidth; wrap.classList.add("shake");
}
function go(state, opts) {
  clearTimeout(waitTimer); clearDecals();
  if (!world) { location.hash = state; return; }
  world.goTo(state, opts);
  if (lab.values.state !== state) lab.set("state", state);
}

function dockOn(v) { return v.dock === "docked" || (v.dock === "auto" && innerWidth < 700); }

const lab = LabKit({
  id: "naughty",
  variants: THEMES.map(t => ({ key: t.key, name: t.name, premise: t.premise })),
  defaults,
  gridQuery: "",
  spec: {
    Flow: [
      { k: "state", label: "Screen", type: "select", options: ["landing", "waiting", "verdict", "card", "leaderboard"] },
      { type: "button", label: "Replay", text: "Fly in from the mountain", onClick: () => { lab.set("scrubOn", false); world?.goTo("landing", { instant: true }); lab.set("state", "landing"); setTimeout(() => { uInput.value = "dasher-dev"; go("waiting"); }, 700); } },
      { k: "autoAdvance", label: "Auto-advance", type: "toggle" },
      { k: "waitSpeed", label: "Wait speed", type: "range", min: 0.25, max: 4, step: 0.25 },
      { k: "flyDuration", label: "Fly time (s)", type: "range", min: 0.8, max: 6, step: 0.1 },
      { k: "scrubOn", label: "Scrub fly-in", type: "toggle" },
      { k: "scrub", label: "Fly-in point", type: "range", min: 0, max: 1, step: 0.01 },
    ],
    Scene: [
      { k: "snow", label: "Snowfall", type: "range", min: 0, max: 1, step: 0.05 },
      { k: "fog", label: "Fog", type: "range", min: 0, max: 0.02, step: 0.0005 },
      { k: "stars", label: "Stars", type: "toggle" },
      { k: "glow", label: "Window glow", type: "range", min: 0.3, max: 1.6, step: 0.05 },
      { k: "fov", label: "Field of view", type: "range", min: 30, max: 75, step: 1 },
      { k: "landingDistance", label: "Lander zoom-out", type: "range", min: 0.6, max: 3, step: 0.05 },
      { k: "houseX", label: "House position", type: "range", min: 0, max: 0.75, step: 0.01 },
      { k: "sound", label: "Typewriter sound", type: "toggle" },
    ],
    Panels: [
      { k: "dock", label: "Phone panels", type: "select", options: [{ value: "auto", label: "auto (dock < 700px)" }, { value: "world", label: "always in-world" }, { value: "docked", label: "always docked" }] },
      { k: "flat", label: "Flat fallback", type: "toggle" },
    ],
    Performance: [
      { k: "fps", label: "FPS cap", type: "select", options: ["15", "30", "60"] },
      { k: "pixelRatio", label: "Pixel ratio", type: "select", options: ["0.5", "0.75", "1", "2"] },
      { k: "showFps", label: "Show FPS", type: "toggle" },
    ],
  },
  onVariant(key) {
    theme = THEMES.find(t => t.key === key);
    root.classList.remove(...THEMES.map(t => `theme-${t.key}`)); root.classList.add(`theme-${key}`);
    renderCopy();
    if (world) { world.setTheme(theme); applyState(lab.values, true); }
  },
  onChange(v, k) {
    if (k === "flat") { location.reload(); return; }
    if (!world) return;
    world.setOptions({
      snow: v.snow, fog: v.fog, stars: v.stars ? 1 : 0, glow: v.glow, fov: v.fov, landingDistance: v.landingDistance, houseX: v.houseX,
      flyDuration: v.flyDuration, docked: dockOn(v),
      fps: tile ? 15 : +v.fps, pixelRatio: tile ? 0.5 : +v.pixelRatio,
    });
    fpsEl.hidden = !v.showFps || tile;
    setSound(v.sound);
    if (k === "state") applyState(v);
    if (k === "scrub" || k === "scrubOn") { if (v.scrubOn) world.scrub(v.scrub); else applyState(v, true); }
  },
  onGrid(open) { world?.pause(open); },
});

function applyState(v, instant) {
  if (v.scrubOn) { world.scrub(v.scrub); return; }
  if (world.state === v.state && !instant) return;
  clearDecals();
  world.goTo(v.state, { instant });
  if (v.state === "verdict" && instant) setTimeout(stampDecal, 50);
  if (v.state === "waiting" && instant) runWaiting(tile); // non-instant flights start it on arrival
}

const fpsEl = Object.assign(document.createElement("div"), { className: "lab-fps", hidden: true });
fpsEl.style.cssText = "position:fixed;left:10px;top:10px;z-index:999;font:12px ui-monospace,monospace;color:#ffb000;background:#000a;padding:3px 6px";
document.body.append(fpsEl);

if (!flat) {
  await document.fonts.ready;
  root.classList.add("has-world");
  world = createWorld({ host: $("#world") });
  world.setTheme(theme);
  panelsEls.forEach(el => world.attach(el, el.dataset.anchor));
  lab.values && world.setOptions({ docked: dockOn(lab.values) });
  world.onArrive = s => { if (s === "waiting") runWaiting(); };
  world.onEvent = e => { if (e === "stamp") stampDecal(); };
  addEventListener("resize", () => world.setOptions({ docked: dockOn(lab.values) }));
  lab.set("fps", lab.values.fps); // push all options once
  const forced = qs.get("state");
  if (forced) { lab.values.state = forced; }
  if (qs.has("p")) { world.scrub(+qs.get("p")); } else applyState({ ...lab.values, state: forced || lab.values.state }, true);
  setInterval(() => { if (!fpsEl.hidden) fpsEl.textContent = `${world.fps} fps`; }, 500);
}

addEventListener("pointerdown", unlock, { once: true }); addEventListener("keydown", unlock, { once: true });
lookupForm.addEventListener("submit", e => {
  e.preventDefault(); unlock();
  const u = uInput.value.trim().replace(/^@/, "") || "dasher-dev";
  who = u; renderCopy();
  Q(".who, .to, .handle").forEach(el => el.textContent = el.classList.contains("to") ? `To: @${u}` : `@${u}`);
  if (lab.values.scrubOn) lab.set("scrubOn", false);
  go("waiting");
});
document.addEventListener("click", e => {
  const a = e.target.closest("[data-go]"); if (!a || !world) return;
  e.preventDefault(); go(a.dataset.go);
});
renderCopy();
