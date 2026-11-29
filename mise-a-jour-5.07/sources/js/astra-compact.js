/* Astra 5.07 : moins de chauffe, gestes plus sûrs, notifications qui restent ouvertes. */
(function () {
  "use strict";
  const A = window.A || {};

  /* ---------- 1. moins de chauffe : toutes les animations sont limitées à 20 images/s quand on ne touche pas l'écran,
     puis 10 images/s après 15 s (pleine vitesse 3 s après chaque toucher, rien du tout écran éteint ou appli cachée) */
  const raf0 = window.requestAnimationFrame.bind(window), caf0 = window.cancelAnimationFrame.bind(window);
  let toucher = performance.now(), file = new Map(), num = 1, prevu = 0, derniere = 0;
  addEventListener("touchstart", () => { toucher = performance.now(); }, { passive: true, capture: true });
  addEventListener("pointerdown", () => { toucher = performance.now(); }, { passive: true, capture: true });
  function planifier() {
    if (prevu) return;
    const calme = performance.now() - toucher, pas = calme < 3000 ? 0 : calme < 15000 ? 50 : calme < 45000 ? 100 : 250;   // 60 → 20 → 10 → 4 images/s
    const attente = Math.max(0, pas - (performance.now() - derniere));
    prevu = setTimeout(() => raf0(t => {
      prevu = 0; derniere = t;
      const l = [...file.values()]; file.clear();
      for (const f of l) { try { f(t); } catch (e) { console.error(e); } }
      if (file.size) planifier();
    }), attente);
  }
  window.requestAnimationFrame = function (f) { const id = num++; file.set(id, f); planifier(); return id; };
  window.cancelAnimationFrame = function (id) { if (!file.delete(id)) caf0(id); };

  /* ---------- 2. arrivé en bas de l'accueil, glisser vers le haut n'ouvre plus le menu des applis (le bouton Applis le fait) */
  let geste = 0;
  document.addEventListener("touchend", e => { if (e.target && e.target.closest && e.target.closest("#vue-accueil")) geste = performance.now(); }, { capture: true, passive: true });
  (function brancher(n) {
    const app = A.app;
    if (!app || typeof app.tiroir !== "function") { if (n < 120) setTimeout(() => brancher(n + 1), 250); return; }
    if (app.tiroir.__compact) return;
    const t0 = app.tiroir;
    app.tiroir = function (ouvrir) { if (ouvrir && performance.now() - geste < 120) return; return t0.apply(this, arguments); };
    app.tiroir.__compact = 1;
  })(0);

  /* ---------- 3. le centre de notifications ne se referme plus tout seul juste après son ouverture
     (le même toucher qui l'ouvre le refermait aussitôt) */
  let ouvertA = 0;
  (function surveiller(n) {
    const p = document.getElementById("nc-panneau");
    if (!p) { if (n < 240) setTimeout(() => surveiller(n + 1), 500); return; }
    new MutationObserver(() => {
      const ferme = p.classList.contains("cache");
      if (!ferme) ouvertA = performance.now();
      else if (performance.now() - ouvertA < 650 && !p.__fermeVoulue) p.classList.remove("cache");
      p.__fermeVoulue = false;
    }).observe(p, { attributes: true, attributeFilter: ["class"] });
    p.addEventListener("click", e => { if (e.target.closest("[data-fermer], .fermer, [aria-label*='Fermer'], [aria-label*='fermer']")) p.__fermeVoulue = true; }, true);
  })(0);

  /* ---------- 4. « Faire relire par Astra » avec un champ vide : on le dit au lieu de ne rien faire */
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest('[aria-label="Faire relire par Astra"]'); if (!b) return;
    const f = b.closest("form"), c = f && f.querySelector("input, textarea");
    if (c && !c.value.trim()) { e.preventDefault(); e.stopImmediatePropagation(); const p0 = c.placeholder; c.placeholder = "Écrivez d’abord un texte : Astra le relira"; c.focus(); setTimeout(() => { c.placeholder = p0; }, 3500); }
  }, true);
})();
