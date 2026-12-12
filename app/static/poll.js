// Pending page: polls the scan and goes to the verdict. No imports, so it runs before the 3D scene loads.
// world/app.js listens for "scan:line" and may set window.scanHooks.beforeLeave (raced against a deadline).
(function () {
  var el = document.querySelector("[data-poll]");
  if (!el) return;
  var user = el.dataset.username, last = null, fails = 0, leaving = false, t0 = Date.now(), first = true;
  var lines = (window.scanLines = ["File requested: @" + user]);
  var hooks = (window.scanHooks = window.scanHooks || {});

  var bar = document.createElement("div");
  bar.className = "scan-status"; bar.setAttribute("role", "status");
  bar.innerHTML = '<span class="scan-spinner" aria-hidden="true"></span><span class="scan-step"></span><span class="scan-time" aria-hidden="true">0s</span>';
  document.body.appendChild(bar);
  var step = bar.querySelector(".scan-step"), time = bar.querySelector(".scan-time");
  var progressEl = el.querySelector(".progress");
  step.textContent = (progressEl && progressEl.textContent.trim()) || "In the queue…";
  var clock = setInterval(function () { time.textContent = Math.round((Date.now() - t0) / 1000) + "s"; }, 1000);

  function setStep(text) { bar.classList.remove("is-failing"); step.textContent = text; }
  function line(text) { lines.push(text); dispatchEvent(new CustomEvent("scan:line", { detail: text })); }

  function leave() {
    if (leaving) return; leaving = true; clearInterval(clock);
    try { hooks.savePose && hooks.savePose(); } catch (e) {}
    location.reload();
  }
  function finish(immediately) {
    setStep("Filed. Taking it to the ledger…");
    if (immediately || !hooks.beforeLeave) return leave();
    setTimeout(leave, 2500); // hard deadline: navigation never waits on an animation
    try { Promise.resolve(hooks.beforeLeave()).then(leave, leave); } catch (e) { leave(); }
  }
  function tick() {
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { ctl && ctl.abort(); }, 8000);
    fetch(el.dataset.poll, { cache: "no-store", signal: ctl && ctl.signal })
      .then(function (r) { clearTimeout(timer); if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        fails = 0;
        dispatchEvent(new CustomEvent("scan:counters", { detail: j.counters }));
        if (j.state && j.state !== "queued" && j.state !== "running") return finish(first);
        first = false;
        if (j.progress) {
          var p = j.progress.replace(/…$/, "");
          setStep(p + "…");
          if (progressEl) progressEl.textContent = p + "…";
          if (j.progress !== last) { last = j.progress; line(p); }
        }
        setTimeout(tick, 1500);
      })
      .catch(function () {
        clearTimeout(timer);
        if (++fails >= 4) { bar.classList.add("is-failing"); step.innerHTML = 'Lost touch with the workshop. <a href="">Reload</a>'; }
        setTimeout(tick, 1500);
      });
  }
  tick();
})();
