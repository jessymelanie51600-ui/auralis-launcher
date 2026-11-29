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
    const calme = performance.now() - toucher, pas = calme < 3000 ? 0 : calme < 15000 ? 50 : calme < 45000 ? 100 : calme < 120000 ? 250 : 1000;   // 60 → 20 → 10 → 4 → 1 image/s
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

  /* ---------- 5. la bulle Astra (par-dessus les autres applis) n'apparaît que si vous l'avez activée vous-même */
  (function bulle(n) {
    const P = A.androidPont, R = A.etat && A.etat.reglages;
    if (!P || !P.bulle || !R) { if (n < 120) setTimeout(() => bulle(n + 1), 500); return; }
    if (!P.bulle.__voulue) {
      const b0 = P.bulle.bind(P);
      P.bulle = function (on) { R.bulleVoulue = !!on; try { A.sauver && A.sauver(); } catch (e) {} return b0(on); };   // seuls vos réglages et votre voix l'appellent
      P.bulle.__voulue = 1;
      const verifier = () => { try { if (R.bulleVoulue !== true && P.bulleActive && P.bulleActive()) b0(false); } catch (e) {} };
      verifier(); setTimeout(verifier, 4000);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) verifier(); });
    }
  })(0);

  /* ---------- 6. le bouton Post du dock est retiré de l'accueil (marqué ici, masqué par astra-compact.css) */
  (function post(n) { const b = [...document.querySelectorAll(".dock .dock-msg button")].find(x => /^\s*post\s*$/i.test(x.innerText || "")); if (b) b.classList.add("ac-post"); else if (n < 60) setTimeout(() => post(n + 1), 500); })(0);

  /* ---------- 7. pas d'Arena sur le téléphone : l'entrée est retirée du panneau d'applis et des suggestions d'Astra */
  const sansArena = () => document.querySelectorAll("#tiroir button, #tiroir [role=button], .as-idees button, .idees button").forEach(b => { const x = (b.innerText || "").trim(); if (/^arena$/i.test(x) || /^⚽/.test(x)) b.style.display = "none"; });
  new MutationObserver(() => { clearTimeout(sansArena.m); sansArena.m = setTimeout(sansArena, 60); }).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- 8. Post du jour : une image qui correspond à chaque sujet (photo Wikipédia du lieu ou du nom principal du titre) */
  const imgCache = {};
  const MOTS_VIDES = /^(Le|La|Les|Un|Une|Des|Du|De|En|Au|Aux|Ce|Cette|Ces|Pour|Avec|Sans|Sur|Dans|Par|Et|Ou|Il|Elle|Ils|Elles|On|Nous|Vous|Quand|Comment|Pourquoi|Après|Avant|Selon|Football|Météo|Vidéo|Direct|Info|Infos)$/;
  function sujetPrincipal(titre) {
    const avant = String(titre).replace(/\s+-\s+[^-]+$/, "");   // sans le nom du journal en fin de titre
    const m = avant.match(/[A-ZÀ-Ý][\wÀ-ÿ'’-]+(?:\s+(?:de|du|des|d’|d'|la|le|sur|en)?\s*[A-ZÀ-Ý][\wÀ-ÿ'’-]+)*/g) || [];
    const c = m.map(x => x.trim()).filter(x => !MOTS_VIDES.test(x.split(" ")[0]));
    return c.sort((a, b) => b.split(" ").length - a.split(" ").length)[0] || c[0] || "";
  }
  async function imageWiki(nom) {
    if (!nom) return null; if (nom in imgCache) return imgCache[nom];
    imgCache[nom] = null;
    try {
      const r = await fetch("https://fr.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(nom.replace(/ /g, "_")), { headers: { accept: "application/json" } });
      if (r.ok) { const d = await r.json(); imgCache[nom] = (d.thumbnail && d.thumbnail.source) || (d.originalimage && d.originalimage.source) || null; }
    } catch (e) {}
    return imgCache[nom];
  }
  function illustrerPost() {
    document.querySelectorAll(".pa-feuille .pa-rub > p:not([data-img])").forEach(async p => {
      p.dataset.img = "1";
      const titre = (p.firstChild && p.firstChild.textContent) || p.textContent, nom = sujetPrincipal(titre);
      const src = await imageWiki(nom); if (!src) return;
      const i = document.createElement("img"); i.className = "pa-vignette"; i.alt = nom; i.loading = "lazy"; i.src = src;
      i.onerror = () => i.remove(); p.prepend(i); p.classList.add("avec-image");
    });
  }
  new MutationObserver(() => { clearTimeout(illustrerPost.m); illustrerPost.m = setTimeout(illustrerPost, 120); }).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- 4. « Faire relire par Astra » avec un champ vide : on le dit au lieu de ne rien faire */
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest('[aria-label="Faire relire par Astra"]'); if (!b) return;
    const f = b.closest("form"), c = f && f.querySelector("input, textarea");
    if (c && !c.value.trim()) { e.preventDefault(); e.stopImmediatePropagation(); const p0 = c.placeholder; c.placeholder = "Écrivez d’abord un texte : Astra le relira"; c.focus(); setTimeout(() => { c.placeholder = p0; }, 3500); }
  }, true);
})();
