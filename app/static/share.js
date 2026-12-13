// Share controls on the verdict card. Bound by delegation so it works after in-place page swaps.
(() => {
  if (window.__santaShare) return;
  window.__santaShare = true;

  const say = (box, msg) => { const s = box.querySelector(".share-status"); if (s) s.textContent = msg; };

  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; }
    catch { const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select();
      const ok = document.execCommand("copy"); t.remove(); return ok; }
  };

  const nativeFile = async (box) => {
    const blob = await (await fetch(box.dataset.shareImage)).blob();
    return new File([blob], box.dataset.shareFilename || "santa-claude.png", { type: "image/png" });
  };

  // the Share button is always there: without a native sheet it opens the post text with a Copy button
  const revealNative = () => {
    document.querySelectorAll('.share [data-share-action="native"][hidden]').forEach((b) => { b.hidden = false; });
  };
  revealNative();
  document.addEventListener("DOMContentLoaded", revealNative);
  new MutationObserver(revealNative).observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-share-action]");
    const box = btn && btn.closest(".share");
    if (!box) return;
    const text = box.querySelector(".share-text")?.value || box.dataset.shareUrl;
    const action = btn.dataset.shareAction;
    const openText = (force) => {
      const open = box.classList.toggle("is-open", force);
      const ta = box.querySelector(".share-text");
      if (ta && !box.querySelector(".share-copy")) ta.insertAdjacentHTML("afterend", '<button type="button" class="share-copy" data-share-action="copy-text">Copy</button>');
      if (open && ta) { ta.focus({ preventScroll: true }); ta.select(); }
    };
    if (action === "copy-text") {
      const ok = await copy(text); btn.textContent = ok ? "Copied" : "Select and copy";
      clearTimeout(btn._t); btn._t = setTimeout(() => { btn.textContent = "Copy"; }, 1600);
      return;
    }
    if (action === "native" && !navigator.share) return openText();
    if (action === "copy-link") say(box, (await copy(box.dataset.shareUrl)) ? "Link copied." : "Copy failed.");
    if (action === "native") {
      try {
        const file = await nativeFile(box);
        const data = navigator.canShare && navigator.canShare({ files: [file] })
          ? { files: [file], text } : { text, url: box.dataset.shareUrl };
        await navigator.share(data);
      } catch (err) {
        if (err && err.name !== "AbortError") openText(true);
      }
    }
  });
})();
