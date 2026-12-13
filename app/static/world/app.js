// Boots the 3D Records Dept. on top of the server-rendered pages and keeps it alive across them: in 3D,
// same-site links and the scan form are fetched and swapped in (one continuous scene); any failure falls
// back to a normal page load. Without WebGL, with reduced motion or ?flat, pages stay plain (html.flat).
import { createWorld, webglOK } from "./world.js";
import { ledger } from "./ledger.js";
import { sfx, unlock } from "./sfx.js";

const root = document.documentElement;
const STATES = { index: "landing", pending: "waiting", verdict: "verdict", leaderboard: "leaderboard", error: "verdict", owner: "owner" };
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const flat = reduce || !webglOK() || new URLSearchParams(location.search).has("flat");
const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const loader = window.worldLoader; // set by base.html's inline script; absent with reduced motion, ?flat or no WebGL
let everRendered = false; // once 3D has shown, this session never downgrades to flat
const docked = () => innerWidth < 700;
const T = new URLSearchParams(location.search).has("shots") ? (window.__t = {}) : {}; // screenshot timing hooks
let world = null, page = "index", STATE = "landing", BACKDROP = false;
let openedFor = null, bookSeq = 0; // the verdict book opens once per person; returning to the same one skips it
const verdictUser = () => document.querySelector(".verdict .handle")?.textContent.trim().replace(/^@/, "") ?? null;

function readPage() {
  page = (document.body.className.match(/page-(\w+)/) || [])[1] || "index";
  STATE = STATES[page] ?? "landing";
  BACKDROP = page === "owner" || (page === "verdict" && docked()); // long text (and the phone verdict): a normal scrolling page over the scene
}

function updateCounters(c) {
  if (!c) return;
  for (const [cls, k] of [[".secrets-seen", "secrets_seen"], [".secrets-kept", "secrets_kept"], [".scans", "scans"]])
    document.querySelectorAll(cls).forEach(el => { if (c[k] != null) el.textContent = c[k]; });
}

// ── waiting: type each progress line on the typewriter. One typer per pending page.
function makeTyper(paper) {
  const queue = []; let busy = false, feed = null, started = false, dead = false, onIdle = null;
  const COLS = 43;
  function ensureFeed() {
    if (!feed) { feed = Object.assign(document.createElement("ol"), { className: "feed" }); paper.querySelector(".progress")?.after(feed); }
    return feed;
  }
  async function typeLine(text) {
    const li = Object.assign(document.createElement("li"), { className: "typing", innerHTML: '<span class="msg"></span>' });
    ensureFeed().append(li);
    for (let col = 0; col < text.length && !dead; col++) {
      const ch = text[col];
      li.firstChild.textContent += ch;
      world?.emit("type", { col: col % COLS, ch });
      if (col % COLS === COLS - 1) { world?.emit("return"); await sleep(160); }
      if (ch !== " ") sfx.key();
      if (col % COLS === 34) sfx.ding();
      await sleep(1000 / 26 * (0.6 + Math.random() * 0.8) + (ch === " " ? 40 : 0));
    }
    li.classList.remove("typing");
    if (dead) return;
    await sleep(240); world?.emit("return"); sfx.ret(); await sleep(380);
  }
  async function pump() {
    if (busy || !started) return; busy = true;
    while (queue.length && !dead) await typeLine(queue.shift());
    busy = false; onIdle?.();
  }
  return {
    push(line) { queue.push(line); pump(); },
    start() { if (started) return; started = true; world?.emit("reset"); pump(); },
    kill() { dead = true; queue.length = 0; onIdle?.(); },
    get started() { return started; },
    whenIdle() { return new Promise(r => { if (!busy && !queue.length) r(); else onIdle = () => { onIdle = null; r(); }; }); },
  };
}
let typer = null;
addEventListener("scan:line", e => typer?.push(e.detail));
addEventListener("scan:counters", e => updateCounters(e.detail));

function connectTyper(paper) {
  typer?.kill(); typer = null;
  const hooks = (window.scanHooks = window.scanHooks || {});
  hooks.beforeLeave = null;
  if (!world || !paper) return;
  const t = (typer = makeTyper(paper));
  for (const l of window.scanLines || []) t.push(l);
  setTimeout(() => t.start(), 2000); // don't wait forever for the camera to arrive
  hooks.beforeLeave = async () => {
    if (!t.started) return;
    t.push("Filed. Taking it to the ledger.");
    await Promise.race([t.whenIdle(), sleep(2000)]);
  };
}

// ── leaderboard: swap in fresh rows without reloading the scene
setInterval(async () => {
  if (page !== "leaderboard" || document.hidden) return;
  try {
    const doc = new DOMParser().parseFromString(await (await fetch("/leaderboard", { cache: "no-store" })).text(), "text/html");
    const fresh = doc.querySelector(".leaderboard"), cur = $(".leaderboard");
    if (page === "leaderboard" && fresh && cur && fresh.innerHTML !== cur.innerHTML) cur.innerHTML = fresh.innerHTML;
    const c = {}; for (const [cls, k] of [[".secrets-seen", "secrets_seen"], [".secrets-kept", "secrets_kept"], [".scans", "scans"]]) { const v = doc.querySelector(cls); if (v) c[k] = v.textContent; }
    updateCounters(c);
  } catch { /* try again next time */ }
}, 10000);

// ── verdict: GIFT or COAL goes in the header's reserved top-right corner, where nothing else sits
function stampDecal() {
  if (page !== "verdict") return;
  const header = $(".verdict .verdict-header"); if (!header) return;
  document.querySelectorAll(".stamp-decal").forEach(d => d.remove());
  const nice = $("[data-verdict]")?.dataset.verdict === "nice";
  header.append(Object.assign(document.createElement("div"), { className: `stamp-decal${nice ? " nice" : ""}`, textContent: nice ? "GIFT" : "COAL" }));
  sfx.stamp();
  const letter = $(".verdict"); // not the CSS3D wrap: its transform is the 3D placement
  letter.classList.remove("shake"); void letter.offsetWidth; letter.classList.add("shake");
}

// ── verdict: the room's leaderboard beside the letter (inside it on phones and in flat mode), kept live
const esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function boardRow(e, me) {
  return `<li class="rb-row${me ? " is-me" : ""}"><span class="rb-rank">${e.rank}</span><a class="rb-name" href="/u/${encodeURIComponent(e.username)}">@${esc(e.username)}</a>`
    + `<span class="rb-verdict rb-${e.verdict === "naughty" ? "naughty" : "nice"}">${e.verdict === "naughty" ? "Naughty" : "Nice"}</span><span class="rb-score">${e.score10 ?? e.score}</span></li>`;
}
async function fillBoard() {
  const box = document.querySelector(".roomboard"), user = box?.dataset.user; if (!box) return;
  try {
    const d = await (await fetch(`/api/leaderboard?limit=10&user=${encodeURIComponent(user)}`, { cache: "no-store" })).json();
    const rows = (d.entries || []).map(e => boardRow(e, e.username === user));
    if (d.me && !(d.entries || []).some(e => e.username === user)) rows.push(`<li class="rb-gap">…</li>`, boardRow(d.me, true));
    box.querySelector("ol").innerHTML = rows.join("");
    box.querySelector(".rb-sub").textContent = d.me ? `You are #${d.me.rank} of ${d.totals?.judged ?? "?"} · naughtiest first` : "Naughtiest first";
    updateCounters(d.counters);
  } catch { /* keep the last rows */ }
}
function roomBoard() {
  const box = $(".roomboard"), letter = $(".verdict"); if (!box) return; // server-rendered on the book's right page
  if (!(world && !docked())) { delete box.dataset.anchor; letter?.append(box); }
  fillBoard();
}
setInterval(() => { if (page === "verdict" && !document.hidden) fillBoard(); }, 10000);

// Inline handlers don't survive a swap reliably, so the copy button is bound here.
function bindCopy() {
  document.querySelectorAll(".copy-prompt").forEach(btn => {
    btn.onclick = async () => {
      const ta = $(btn.dataset.copy || ".fix-prompt-text");
      try { await navigator.clipboard.writeText(ta?.value ?? ""); btn.textContent = "Copied"; }
      catch { ta?.focus(); ta?.select(); btn.textContent = "Press Ctrl+C to copy"; }
    };
  });
}

// Everything a freshly shown page needs, on first load and after every swap.
function setupPage() {
  readPage();
  bindCopy();
  if (!world) return;
  const cta = $("[data-anchor=owner-cta]"), letter = $(".verdict");
  if (cta && letter) { delete cta.dataset.anchor; letter.append(cta); }
  if (page === "verdict") roomBoard();
  bookSeq++;
  if (page === "verdict" && !BACKDROP) { const fresh = verdictUser() !== openedFor; world.emit(fresh ? "bookClose" : "bookOpenNow"); root.classList.toggle("book-closed", fresh); }
  else root.classList.remove("book-closed");
  const paper = $(".waiting"); // grab it now: CSS3D detaches it from the document until its first render
  if (!BACKDROP) document.querySelectorAll("[data-anchor]").forEach(el => { if (el.dataset.anchor !== "counter" && !(page === "index" && el.dataset.anchor === "leaderboard")) world.attach(el, el.dataset.anchor); });
  root.classList.toggle("world-backdrop", BACKDROP);
  world.setOptions({ fps: page === "leaderboard" ? 20 : BACKDROP ? 15 : 30 });
  connectTyper(page === "pending" ? paper : null);
}

// ── client-side navigation (3D only)
let navSeq = 0;
function swapIn(doc) {
  const main = doc.querySelector("main"), cls = doc.body?.className ?? "";
  if (!main || !/page-\w+/.test(cls)) throw new Error("unexpected markup");
  window.scanPoll?.stop();
  world.detachAll(["landing-form"]); // the sign keeps its content (and the typed name) while the camera leaves
  $("main").replaceWith(document.adoptNode(main));
  document.body.className = cls;
  document.title = doc.title;
  window.scanPoll?.start(); // before setupPage: attaching lifts [data-poll] out of the document
  setupPage();
  scrollTo(0, 0);
  world.goTo(STATE);
}
// The landing sign shows scan problems itself: the camera only leaves once the scan is accepted.
const GH_USER = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
function showSignError(msg, user) {
  const sign = $(".landing"), form = sign?.querySelector(".scan-form"); if (!form) return;
  let p = sign.querySelector(".form-error");
  if (!p) { p = Object.assign(document.createElement("p"), { className: "form-error" }); p.setAttribute("role", "alert"); form.after(p); }
  p.textContent = msg;
  sign.querySelector(".form-busy")?.remove();
  const input = form.querySelector("input[name=username]");
  if (input) { if (user != null) input.value = user; input.focus(); input.select(); }
}
const docMessage = doc => doc.querySelector(".form-error, .form-busy, [role=alert]")?.textContent.trim() || "Something went wrong. Try again in a moment.";

async function navigate(url, { method = "GET", body = null, mode = "push", fallback, accept } = {}) {
  const seq = ++navSeq;
  const bail = fallback || (() => location.assign(url));
  try {
    const res = await fetch(url, { method, body, credentials: "same-origin", headers: { Accept: "text/html" } });
    const final = new URL(res.url || url, location.href);
    if (final.origin !== location.origin || /^\/(auth|static|api)\//.test(final.pathname)) return bail();
    if (!(res.headers.get("content-type") || "").includes("text/html")) return bail();
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    if (seq !== navSeq) return; // a newer navigation won
    if (accept) { const ok = accept(doc); if (ok !== true) return showSignError(ok); }
    if (/\bpage-error\b/.test(doc.body?.className ?? "") && page !== "index") {
      // a scan that failed part-way: back to the sign with the message, never an error page in the book
      const msg = docMessage(doc), user = doc.querySelector("input[name=username]")?.value ?? "";
      await navigate("/", { mode: mode === "none" ? "push" : mode });
      return showSignError(msg, user);
    }
    swapIn(doc);
    const href = final.pathname + final.search + final.hash;
    if (mode === "push") history.pushState({ nav: 1 }, "", href); else history.replaceState({ nav: 1 }, "", href);
  } catch (err) {
    console.warn("swap failed, loading normally", err);
    bail();
  }
}
// A submit for a name that's already judged still goes via the typewriter: the usual lines on a timer, then the book.
async function replayOrGo(url, name) {
  let doc;
  try {
    const res = await fetch(url, { credentials: "same-origin", headers: { Accept: "text/html" } });
    doc = new DOMParser().parseFromString(await res.text(), "text/html");
  } catch { return navigate(url); }
  if (!/\bpage-verdict\b/.test(doc.body?.className ?? "")) return navigate(url);
  const seq = ++navSeq, esc = name.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const fake = new DOMParser().parseFromString(`<title>Checking @${esc}…</title><body class="page-pending"><main><section class="waiting" data-anchor="waiting" data-username="${esc}"><h1>Checking @${esc}</h1><p class="progress" aria-live="polite">In the queue…</p></section></main></body>`, "text/html");
  window.scanLines = [`File requested: @${name}`];
  swapIn(fake);
  history.pushState({ nav: 1 }, "", url);
  const t0 = performance.now();
  for (const [ms, l] of [[1300, "Looking up public repos"], [2600, "Downloading repos"], [3900, "Checking for secrets and slop"], [5000, "Judging"]]) {
    await sleep(Math.max(0, t0 + ms - performance.now()));
    if (seq !== navSeq) return;
    dispatchEvent(new CustomEvent("scan:line", { detail: l }));
  }
  const hook = window.scanHooks?.beforeLeave;
  if (hook) await Promise.race([hook(), sleep(2500)]);
  if (seq !== navSeq) return;
  swapIn(doc);
  history.replaceState({ nav: 1 }, "", url);
}
function interceptable(a) {
  if (!world || !a || a.target || a.hasAttribute("download") || a.dataset.go) return false;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin) return false;
  if (/^\/(auth|static|api)\//.test(u.pathname) || /\/owner$/.test(u.pathname) || /\.json$/.test(u.pathname)) return false; // sign-in is a real navigation
  if (u.pathname === location.pathname && u.search === location.search && u.hash) return false; // in-page anchor
  return true;
}
function startNavigation() {
  history.replaceState({ nav: 1 }, "", location.href);
  window.scanNavigate = url => navigate(url, { mode: "replace", fallback: () => location.reload() });
  document.addEventListener("click", e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest("a[href]");
    if (!interceptable(a)) return;
    e.preventDefault();
    navigate(a.href);
  });
  document.addEventListener("submit", e => {
    const form = e.target;
    if (e.defaultPrevented || !form.matches("form[action='/scan']")) return;
    e.preventDefault();
    const input = form.querySelector("input[name=username]"), name = (input?.value ?? "").trim().replace(/^@/, "");
    if (!name) return showSignError("Type a GitHub username.");
    if (!GH_USER.test(name)) return showSignError(`"${name.slice(0, 40)}" isn't a valid GitHub username.`);
    if (input) input.value = name;
    const btn = form.querySelector("button"); if (btn) btn.disabled = true;
    // POST /scan with Accept: json answers {ok, url} or {ok: false, error} (422 unknown/invalid user, 503 busy)
    fetch(form.action, { method: "POST", body: new URLSearchParams(new FormData(form)), credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(async res => {
        const j = await res.json().catch(() => null);
        if (!j) throw new Error("not json");
        if (j.ok && j.url) return replayOrGo(j.url, name);
        showSignError(j.error || "Something went wrong. Try again in a moment.");
      })
      .catch(() => form.submit())
      .finally(() => { if (btn) btn.disabled = false; });
  });
  addEventListener("popstate", () => navigate(location.href, { mode: "none" }));
}

async function boot() {
  await Promise.race([document.fonts.ready, sleep(1500)]);
  world = createWorld({ host: $("#world"), options: { docked: docked() } });
  world.setTheme(ledger);
  const focused = document.activeElement, sel = focused?.selectionStart;
  setupPage();
  root.classList.add("has-world");
  if (focused?.matches?.("input")) { focused.focus(); try { focused.setSelectionRange(sel, sel); } catch {} }

  world.onArrive = s => {
    T.arrive = performance.now();
    if (s === "verdict") {
      if (root.classList.contains("book-closed")) {
        // the closed book rises and opens (ledger.js, ~1.8 s); the printed pages appear as it lands open
        const user = verdictUser(), seq = ++bookSeq;
        world.emit("bookOpen");
        setTimeout(() => { if (seq !== bookSeq) return; root.classList.remove("book-closed"); openedFor = user; }, 1650);
        setTimeout(() => { if (seq === bookSeq) stampDecal(); }, 2050);
      } else setTimeout(stampDecal, 350);
    }
    if (s === "waiting") typer?.start();
  };
  addEventListener("resize", () => world.setOptions({ docked: docked() }));
  // the on-screen keyboard can leave the page scrolled and the canvas short once it closes
  document.addEventListener("focusout", e => { if (e.target.matches?.("input, textarea")) setTimeout(() => { if (!BACKDROP) scrollTo(0, 0); world?.resize?.(); }, 120); });
  document.addEventListener("click", e => { const a = e.target.closest("[data-go]"); if (a) { e.preventDefault(); world.goTo(a.dataset.go); } });
  startNavigation();

  // direct load: the landing is instant; the owner page (fresh after sign-in) settles in close by;
  // anything else flies in from the lookout, through the door
  world.goTo("landing", { instant: true });
  if (BACKDROP) world.enterNear(STATE);
  else if (STATE !== "landing") { await sleep(300); world.goTo(STATE); }
}

// Flat is only for no WebGL, a failed start, reduced motion or ?flat: never after 3D has rendered.
function goFlat(why) {
  if (everRendered) return;
  console.warn("3D unavailable, staying flat:", why);
  try { world?.dispose(); } catch {}
  world = null; window.scanNavigate = null;
  root.classList.add("flat"); root.classList.remove("has-world", "world-backdrop", "book-closed");
  bindCopy(); loader?.fail();
}
// Reveal once real frames have rendered. Only visible time counts; the loader's own 15 s budget decides giving up.
async function revealWhenRendered() {
  while (world && typeof world.rendered === "number" && world.rendered < 3) {
    if (loader?.gaveUp) return goFlat("no frames within the loading budget");
    await sleep(100);
  }
  if (!world) return;
  if (typeof world.rendered !== "number") return goFlat("stale world module");
  everRendered = true;
  loader?.done();
  if (loader?.intro) setTimeout(() => world?.ignite(), 950); // as the black lifts: torches catch one by one
}

addEventListener("pointerdown", unlock, { once: true });
addEventListener("keydown", unlock, { once: true });

readPage();
if (flat) { root.classList.add("flat"); bindCopy(); if (page === "verdict") roomBoard(); loader?.fail(); }
else {
  loader?.stage(0.8);
  try { await boot(); if (loader?.intro) world.douse(); loader?.stage(0.9); await revealWhenRendered(); } catch (err) { goFlat(err); }
}
