/* Astra · fait « sauter » la bulle d'un raccourci messagerie quand son nombre change. */
(function () {
  "use strict";
  const vus = {};
  function verifier() {
    document.querySelectorAll(".dock-msg button[data-pf]").forEach(b => {
      const app = b.dataset.pf, u = b.querySelector("u"), n = u ? u.textContent : "";
      if (n && vus[app] !== undefined && vus[app] !== n) { u.classList.remove("rc-pop"); void u.offsetWidth; u.classList.add("rc-pop"); }
      vus[app] = n;
    });
  }
  new MutationObserver(verifier).observe(document.body, { childList: true, subtree: true, characterData: true });
  verifier();
})();
