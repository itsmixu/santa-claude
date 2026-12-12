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

  const revealNative = () => {
    if (!navigator.share) return;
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
    if (action === "copy-text") say(box, (await copy(text)) ? "Post text copied." : "Copy failed. Select the text and copy it.");
    if (action === "copy-link") say(box, (await copy(box.dataset.shareUrl)) ? "Link copied." : "Copy failed.");
    if (action === "native") {
      try {
        const file = await nativeFile(box);
        const data = navigator.canShare && navigator.canShare({ files: [file] })
          ? { files: [file], text } : { text, url: box.dataset.shareUrl };
        await navigator.share(data);
      } catch (err) {
        if (err && err.name !== "AbortError") say(box, "Sharing didn't work here. Use the buttons beside it.");
      }
    }
  });
})();
