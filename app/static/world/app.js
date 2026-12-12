// Boots the 3D Records Dept. on top of the server-rendered pages. Without WebGL, with reduced motion,
// or if anything here fails, the page stays the plain flat page (html.flat). Polling works in both modes.
import { createWorld, webglOK } from "./world.js";
import { ledger } from "./ledger.js";
import { sfx, unlock } from "./sfx.js";

const root = document.documentElement;
const page = (document.body.className.match(/page-(\w+)/) || [])[1] || "index";
const STATE = { index: "landing", pending: "waiting", verdict: "verdict", leaderboard: "leaderboard", error: "verdict", owner: "owner" }[page] ?? "landing";
const BACKDROP = page === "owner"; // long, copyable text: the scene sits behind a normal scrolling page
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const flat = reduce || !webglOK() || new URLSearchParams(location.search).has("flat");
const POSE = "world:pose";
const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let world = null;

const ready = () => root.classList.remove("world-pending");
const docked = () => innerWidth < 700;

function updateCounters(c) {
  if (!c) return;
  for (const [cls, k] of [[".secrets-seen", "secrets_seen"], [".secrets-kept", "secrets_kept"], [".scans", "scans"]])
    document.querySelectorAll(cls).forEach(el => { if (c[k] != null) el.textContent = c[k]; });
}

// ── waiting: type each new progress line on the typewriter (world) or show it (flat)
const typer = (() => {
  const queue = []; let busy = false, feed = null, started = false, onIdle = null;
  const COLS = 43;
  function ensureFeed() {
    if (feed) return feed;
    const w = $(".waiting");
    feed = Object.assign(document.createElement("ol"), { className: "feed" });
    w.querySelector(".progress")?.after(feed);
    return feed;
  }
  async function typeLine(text) {
    const li = Object.assign(document.createElement("li"), { className: "typing", innerHTML: '<span class="msg"></span>' });
    ensureFeed().append(li);
    for (let col = 0; col < text.length; col++) {
      const ch = text[col];
      li.firstChild.textContent += ch;
      world?.emit("type", { col: col % COLS, ch });
      if (col % COLS === COLS - 1) { world?.emit("return"); await sleep(160); }
      if (ch !== " ") sfx.key();
      if (col % COLS === 34) sfx.ding();
      await sleep(1000 / 26 * (0.6 + Math.random() * 0.8) + (ch === " " ? 40 : 0));
    }
    li.classList.remove("typing");
    await sleep(240); world?.emit("return"); sfx.ret(); await sleep(380);
  }
  async function pump() {
    if (busy || !started) return; busy = true;
    while (queue.length) await typeLine(queue.shift());
    busy = false; onIdle?.();
  }
  return {
    push(line) { queue.push(line); pump(); },
    start() { if (started) return; started = true; world?.emit("reset"); pump(); },
    whenIdle() { return new Promise(r => { if (!busy && !queue.length) r(); else onIdle = () => { onIdle = null; r(); }; }); },
  };
})();

function startPolling() {
  const el = $("[data-poll]"); if (!el) return;
  const user = el.dataset.username;
  let last = null;
  if (world) typer.push(`File requested: @${user}`);
  const finish = async () => {
    if (world) { typer.push("Filed. Taking it to the ledger."); await typer.whenIdle(); await sleep(400); world.savePose(POSE); }
    location.reload();
  };
  const tick = async () => {
    try {
      const j = await (await fetch(el.dataset.poll, { cache: "no-store" })).json();
      updateCounters(j.counters);
      if (j.progress && j.progress !== last) {
        last = j.progress;
        if (world) typer.push(j.progress.replace(/…$/, "")); else { const p = $(".waiting .progress"); if (p) p.textContent = `${j.progress}…`; }
      }
      if (j.state && j.state !== "queued" && j.state !== "running") return finish();
    } catch { /* keep polling */ }
    setTimeout(tick, 1500);
  };
  tick();
}

// ── leaderboard: swap in fresh rows without reloading the scene
function startBoardRefresh() {
  setInterval(async () => {
    try {
      const doc = new DOMParser().parseFromString(await (await fetch(location.href, { cache: "no-store" })).text(), "text/html");
      const fresh = doc.querySelector(".leaderboard"), cur = document.querySelector(".leaderboard");
      if (fresh && cur && fresh.innerHTML !== cur.innerHTML) cur.innerHTML = fresh.innerHTML;
      const c = {}; for (const [cls, k] of [[".secrets-seen", "secrets_seen"], [".secrets-kept", "secrets_kept"], [".scans", "scans"]]) { const v = doc.querySelector(cls); if (v) c[k] = v.textContent; }
      updateCounters(c);
    } catch { /* try again next time */ }
  }, 10000);
}

function stampDecal() {
  const wrap = world?.wrapOf("verdict"); if (!wrap) return;
  document.querySelectorAll(".stamp-decal").forEach(d => d.remove());
  const letter = $(".verdict"); const host = letter?.parentNode?.classList.contains("world-dock") ? letter : wrap; // docked on phones
  const nice = $("[data-verdict]")?.dataset.verdict === "nice";
  if (page !== "verdict") return;
  host.append(Object.assign(document.createElement("div"), { className: `stamp-decal${nice ? " nice" : ""}`, textContent: nice ? "GIFT" : "COAL" }));
  sfx.stamp();
  wrap.classList.remove("shake"); void wrap.offsetWidth; wrap.classList.add("shake");
}

async function boot() {
  await Promise.race([document.fonts.ready, sleep(1500)]);
  const host = $("#world");
  world = createWorld({ host, options: { docked: docked(), fps: page === "leaderboard" ? 20 : BACKDROP ? 15 : 30 } });
  world.setTheme(ledger);
  const focused = document.activeElement, sel = focused?.selectionStart;
  const cta = $("[data-anchor=owner-cta]"), letter = $(".verdict");
  if (cta && letter) { delete cta.dataset.anchor; letter.append(cta); }
  if (!BACKDROP) document.querySelectorAll("[data-anchor]").forEach(el => { if (el.dataset.anchor !== "counter" && !(page === "index" && el.dataset.anchor === "leaderboard")) world.attach(el, el.dataset.anchor); });
  root.classList.add("has-world");
  root.classList.toggle("world-backdrop", BACKDROP);
  if (focused?.matches?.("input")) { focused.focus(); try { focused.setSelectionRange(sel, sel); } catch {} }

  world.onArrive = s => { if (s === "waiting") typer.start(); };
  world.onEvent = e => { if (e === "stamp") stampDecal(); };
  addEventListener("resize", () => world.setOptions({ docked: docked() }));
  addEventListener("pagehide", () => world.savePose(POSE));
  document.addEventListener("click", e => { const a = e.target.closest("[data-go]"); if (a) { e.preventDefault(); world.goTo(a.dataset.go); } });

  const saved = sessionStorage.getItem(POSE); sessionStorage.removeItem(POSE);
  if (saved) { sessionStorage.setItem(POSE, saved); world.enterFromSaved(STATE, POSE); sessionStorage.removeItem(POSE); }
  else { world.goTo("landing", { instant: true }); if (STATE !== "landing") { await sleep(300); world.goTo(STATE); } }
  ready();
}

addEventListener("pointerdown", unlock, { once: true });
addEventListener("keydown", unlock, { once: true });
if (page === "leaderboard") startBoardRefresh();

if (flat) { root.classList.add("flat"); ready(); }
else {
  try { await boot(); } catch (err) { console.error("3D unavailable, staying flat", err); root.classList.add("flat"); root.classList.remove("has-world"); ready(); }
}
if (page === "pending") startPolling(); // after boot, so lines go to the typewriter when the world is up
