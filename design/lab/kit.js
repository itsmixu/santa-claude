// LabKit: variant switcher, grid of live tiles, tweaks panel with persistence. Lab-only, never shipped.
export function LabKit({ id, variants, spec, defaults, onChange, onVariant, onGrid, gridQuery = "" }) {
  const qs = new URLSearchParams(location.search);
  const embed = qs.has("embed");
  const KEY = `lab:${id}`;
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(`${KEY}:${k}`)) ?? d; } catch { return d; } };
  const save = (k, v) => localStorage.setItem(`${KEY}:${k}`, JSON.stringify(v));

  let values = { ...defaults, ...load("values", {}) };
  let current = qs.get("v") || load("variant", variants[0].key);
  if (!variants.find(v => v.key === current)) current = variants[0].key;

  let panel = null;
  const api = { values, get variant() { return current; }, setVariant, set, embed };

  function set(k, v, silent) {
    values[k] = v; save("values", values);
    const input = panel?.querySelector(`[data-k="${k}"]`);
    if (input && !silent) syncInput(input, v);
    onChange?.(values, k);
  }
  function setVariant(key) {
    if (!variants.find(v => v.key === key)) return;
    current = key; save("variant", key);
    const u = new URL(location.href); u.searchParams.set("v", key); history.replaceState(null, "", u);
    renderPicker();
    onVariant?.(key);
  }

  if (embed) {
    document.documentElement.classList.add("lab-embed");
    addEventListener("storage", e => {
      if (e.key === `${KEY}:values`) { values = { ...defaults, ...JSON.parse(e.newValue || "{}") }; Object.assign(api.values, values); onChange?.(values, null); }
    });
    queueMicrotask(() => { onVariant?.(current); onChange?.(values, null); });
    return api;
  }

  // ---- panel
  panel = document.createElement("aside");
  panel.className = "lab-panel";
  const opener = document.createElement("button");
  opener.className = "lab-opener"; opener.textContent = "Lab";
  document.body.append(panel, opener);

  const folded = new Set(load("folded", []));
  panel.innerHTML = `
    <header class="lab-head">
      <div class="lab-picker"></div>
      <button class="lab-x" title="Hide (T)">×</button>
    </header>
    <p class="lab-premise"></p>
    <div class="lab-actions">
      <button data-act="grid">All (G)</button>
      <button data-act="copy">Copy values</button>
      <button data-act="reset">Reset</button>
    </div>
    <div class="lab-sections"></div>`;
  const sections = panel.querySelector(".lab-sections");

  for (const [group, fields] of Object.entries(spec)) {
    const sec = document.createElement("section");
    sec.className = "lab-sec" + (folded.has(group) ? " folded" : "");
    sec.innerHTML = `<h3>${group}</h3>`;
    sec.querySelector("h3").onclick = () => {
      sec.classList.toggle("folded");
      sec.classList.contains("folded") ? folded.add(group) : folded.delete(group);
      save("folded", [...folded]);
    };
    for (const f of fields) sec.append(field(f));
    sections.append(sec);
  }

  function field(f) {
    const row = document.createElement("label");
    row.className = "lab-row";
    const name = `<span class="lab-name">${f.label || f.k}</span>`;
    let html;
    if (f.type === "range") html = `<input type="range" data-k="${f.k}" min="${f.min}" max="${f.max}" step="${f.step ?? 0.01}"><output></output>`;
    else if (f.type === "select") html = `<select data-k="${f.k}">${f.options.map(o => `<option value="${o.value ?? o}">${o.label ?? o}</option>`).join("")}</select>`;
    else if (f.type === "toggle") html = `<input type="checkbox" data-k="${f.k}">`;
    else if (f.type === "color") html = `<input type="color" data-k="${f.k}">`;
    else if (f.type === "button") html = `<button type="button">${f.text}</button>`;
    row.innerHTML = name + html;
    const input = row.querySelector("[data-k]");
    if (f.type === "button") row.querySelector("button").onclick = f.onClick;
    if (input) {
      syncInput(input, values[f.k]);
      input.addEventListener("input", () => {
        const v = f.type === "toggle" ? input.checked : f.type === "range" ? +input.value : input.value;
        syncOut(input, v); set(f.k, v, true);
      });
    }
    return row;
  }
  function syncInput(input, v) {
    if (input.type === "checkbox") input.checked = !!v; else input.value = v;
    syncOut(input, v);
  }
  function syncOut(input, v) {
    const out = input.parentElement.querySelector("output");
    if (out) out.textContent = typeof v === "number" ? +v.toFixed(4) : v;
  }

  function renderPicker() {
    const p = panel.querySelector(".lab-picker");
    p.innerHTML = variants.map((v, i) =>
      `<button class="${v.key === current ? "on" : ""}" data-v="${v.key}" title="${v.name}">${i + 1}<span>${v.name}</span></button>`).join("");
    p.querySelectorAll("button").forEach(b => b.onclick = () => setVariant(b.dataset.v));
    panel.querySelector(".lab-premise").textContent = variants.find(v => v.key === current).premise;
  }
  renderPicker();

  const hidden = () => panel.classList.contains("hidden");
  function toggleHidden(force) {
    const h = force ?? !hidden();
    panel.classList.toggle("hidden", h); opener.classList.toggle("show", h); save("hidden", h);
  }
  toggleHidden(load("hidden", false));
  panel.querySelector(".lab-x").onclick = () => toggleHidden(true);
  opener.onclick = () => toggleHidden(false);

  panel.querySelector('[data-act="grid"]').onclick = () => toggleGrid();
  panel.querySelector('[data-act="copy"]').onclick = e => {
    navigator.clipboard.writeText(JSON.stringify({ variant: current, ...values }, null, 2));
    e.target.textContent = "Copied"; setTimeout(() => e.target.textContent = "Copy values", 1200);
  };
  panel.querySelector('[data-act="reset"]').onclick = () => {
    values = { ...defaults }; Object.assign(api.values, values); save("values", values);
    panel.querySelectorAll("[data-k]").forEach(i => syncInput(i, values[i.dataset.k]));
    onChange?.(values, null);
  };

  // ---- grid
  let grid = null;
  function toggleGrid(force) {
    const open = force ?? !grid;
    if (!open && grid) { grid.remove(); grid = null; onGrid?.(false); return; }
    if (open && !grid) {
      onGrid?.(true);
      const phone = innerWidth < 700;
      const [w, h] = phone ? [390, 844] : [1440, 900];
      grid = document.createElement("div");
      grid.className = "lab-grid";
      grid.innerHTML = `<button class="lab-grid-x">× close (G)</button><div class="lab-tiles"></div>`;
      const tiles = grid.querySelector(".lab-tiles");
      variants.forEach((v, i) => {
        const t = document.createElement("div");
        t.className = "lab-tile";
        t.innerHTML = `<div class="lab-frame" style="--w:${w}px;--h:${h}px"><iframe src="?v=${v.key}&embed&tile${gridQuery}" width="${w}" height="${h}" loading="lazy"></iframe></div><p><b>${i + 1} ${v.name}</b> ${v.premise}</p>`;
        t.onclick = () => { toggleGrid(false); setVariant(v.key); };
        tiles.append(t);
      });
      grid.querySelector(".lab-grid-x").onclick = e => { e.stopPropagation(); toggleGrid(false); };
      document.body.append(grid);
      requestAnimationFrame(() => tiles.querySelectorAll(".lab-frame").forEach(f => {
        f.style.setProperty("--s", f.parentElement.clientWidth / w);
      }));
    }
  }

  addEventListener("keydown", e => {
    if (e.target.closest("input, textarea, select, [contenteditable]")) return;
    const i = variants.findIndex(v => v.key === current);
    if (/^[1-9]$/.test(e.key) && variants[+e.key - 1]) setVariant(variants[+e.key - 1].key);
    else if (e.key === "ArrowRight") setVariant(variants[(i + 1) % variants.length].key);
    else if (e.key === "ArrowLeft") setVariant(variants[(i - 1 + variants.length) % variants.length].key);
    else if (e.key.toLowerCase() === "g") toggleGrid();
    else if (e.key.toLowerCase() === "t") toggleHidden();
    else if (e.key === "Escape" && grid) toggleGrid(false);
  });

  queueMicrotask(() => { onVariant?.(current); onChange?.(values, null); });
  return api;
}
