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
    const calme = performance.now() - toucher, guidage = document.documentElement.classList.contains("en-guidage");
    // en guidage GPS : jamais moins de 20 images/s (la carte doit rester fluide en roulant), sinon 60 → 20 → 10 → 4 → 1 image/s
    const pas = calme < 3000 ? 0 : guidage ? 50 : calme < 15000 ? 50 : calme < 45000 ? 100 : calme < 120000 ? 250 : 1000;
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
  (function post(n) { const b = [...document.querySelectorAll(".dock .dock-msg button")].find(x => /^\s*post\s*$/i.test(x.textContent || "")); if (b) b.classList.add("ac-post"); else if (n < 60) setTimeout(() => post(n + 1), 500); })(0);

  /* ---------- 7. Arena supprimée du téléphone, avec toutes ses connexions à Astra :
     - les modules arena et arenaSync (chargés plus tard par differe.js) ne démarrent jamais : plus de suivi de scores en fond ;
     - A.arena et A.arenaSync restent vides : Astra ne propose plus de matchs (suggestions, accueil, consignes, alertes) ;
     - l'écran Arena renvoie à l'accueil ; les entrées « Arena », « Les matchs du jour » et le réglage « Alertes avant les matchs » disparaissent */
  ["arena", "arenaSync"].forEach(k => { try { Object.defineProperty(A, k, { configurable: false, enumerable: false, get: () => undefined, set: () => {} }); } catch (e) {} });
  (function gardien(n) {
    const G = A.gardien; if (!G || !G.inscrire) { if (n < 120) setTimeout(() => gardien(n + 1), 50); return; }
    if (G.inscrire.__sansArena) return;
    const i0 = G.inscrire;
    G.inscrire = function (nom) { if (/^arena/i.test(String(nom))) return; return i0.apply(this, arguments); };
    G.inscrire.__sansArena = 1;
  })(0);
  (function aller(n) {
    const app = A.app; if (!app || !app.aller) { if (n < 120) setTimeout(() => aller(n + 1), 100); return; }
    if (app.aller.__sansArena) return;
    const a0 = app.aller;
    app.aller = function (v) { if (/^arena$/i.test(String(v))) v = "accueil"; return a0.call(this, v, ...[].slice.call(arguments, 1)); };
    app.aller.__sansArena = 1;
  })(0);
  // Sans chauffe : on lit textContent (aucun recalcul de mise en page) et seulement les éléments nouvellement ajoutés,
  // au lieu de relire tout l'écran à chaque seconde de l'horloge.
  const ARENA = /^(?:[⚽🏆]\s*)?(arena|les matchs du jour|alertes avant les matchs)(\s|$)/iu, SEL = "button, [role=button], label, li, .ligne, .rg-ligne";
  const masquer = b => { if (b.__va) return; const x = (b.textContent || "").replace(/\s+/g, " ").trim(); if (ARENA.test(x) || /^⚽/u.test(x)) { b.style.display = "none"; b.__va = 1; } };
  const fouiller = r => { if (r.matches && r.matches(SEL)) masquer(r); if (r.querySelectorAll) r.querySelectorAll(SEL).forEach(masquer); };
  const sansArena = () => { fouiller(document.body || document.documentElement); const v = document.getElementById("vue-arena"); if (v) v.remove(); };
  let enAttente = new Set(), arenaPrevu = 0;
  const traiter = () => { arenaPrevu = 0; const l = enAttente; enAttente = new Set(); l.forEach(n => n.isConnected && fouiller(n)); const v = document.getElementById("vue-arena"); if (v) v.remove(); };
  new MutationObserver(ms => {
    for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.tagName !== "IMG" && n.tagName !== "CANVAS") enAttente.add(n);
    if (enAttente.size && !arenaPrevu) arenaPrevu = (window.requestIdleCallback || setTimeout)(traiter, { timeout: 400 });
  }).observe(document.documentElement, { childList: true, subtree: true });
  sansArena();

  /* ---------- 9. écrans lourds : la carte (MapLibre, 3D) libère ses tuiles quand on l'a quittée depuis 5 minutes,
     et les écrans cachés ne sont plus dessinés */
  let quitteCarte = 0, purge = 0;
  const gl = () => { try { return A.carte && A.carte.gl && A.carte.gl(); } catch (e) { return null; } };
  function surVue(v) {
    const m = gl();
    if (v === "carte") { clearTimeout(purge); if (m && m.__purgee) { m.__purgee = false; try { Object.values(m.style.sourceCaches || {}).forEach(s => s.reload && s.reload()); m.triggerRepaint(); } catch (e) {} } return; }
    if (!quitteCarte || v !== "carte") { quitteCarte = Date.now(); clearTimeout(purge);
      purge = setTimeout(() => { const g = gl(); if (!g || (A.etat && A.etat.seance && A.etat.seance.vue === "carte")) return; try { Object.values(g.style.sourceCaches || {}).forEach(s => s.clearTiles && s.clearTiles()); g.__purgee = true; } catch (e) {} }, 5 * 60e3); }
  }
  (function brancherVues(n) { if (!A.sur) { if (n < 120) setTimeout(() => brancherVues(n + 1), 250); return; } try { A.sur("vue", () => surVue(A.etat && A.etat.seance && A.etat.seance.vue)); } catch (e) {} })(0);

  /* ---------- 4. « Faire relire par Astra » avec un champ vide : on le dit au lieu de ne rien faire */
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest('[aria-label="Faire relire par Astra"]'); if (!b) return;
    const f = b.closest("form"), c = f && f.querySelector("input, textarea");
    if (c && !c.value.trim()) { e.preventDefault(); e.stopImmediatePropagation(); const p0 = c.placeholder; c.placeholder = "Écrivez d’abord un texte : Astra le relira"; c.focus(); setTimeout(() => { c.placeholder = p0; }, 3500); }
  }, true);
})();

/* Fitness : le programme et le suivi ne s'effacent plus.
 * Plusieurs fenêtres d'Astra (accueil, bulle, widget) écrivent la même mémoire : une fenêtre restée sur un
 * ancien état pouvait écraser les séances et les pesées. On garde un coffre à part, fusionné à chaque écriture
 * et à chaque changement venu d'une autre fenêtre : les séances et pesées s'additionnent, jamais ne se perdent. */
(function () {
  "use strict";
  const A = window.A; if (!A) return;
  const CLE = "astra_fitness_coffre";
  const lire = () => { try { return JSON.parse(localStorage.getItem(CLE) || "null"); } catch (e) { return null; } };
  const union = (a, b) => { const m = new Map(); (a || []).concat(b || []).forEach(x => { if (x && x.t) m.set(x.t + "|" + (x.nom || x.kg || ""), x); }); return [...m.values()].sort((x, y) => x.t - y.t).slice(-300); };
  function fusionner(c) {
    const E = A.etat; if (!E || !c || !c.f) return false;
    const f = E.fitness || (E.fitness = { profil: null, programme: null, seances: [], poids: [] }), k = c.f;
    const avant = JSON.stringify([f.profil, f.programme && f.programme.cree, (f.seances || []).length, (f.poids || []).length]);
    const recentLocal = (f.programme && f.programme.cree) || 0, recentCoffre = (k.programme && k.programme.cree) || 0;
    if (k.profil && (!f.profil || recentCoffre > recentLocal)) { f.profil = k.profil; f.programme = k.programme; }
    f.seances = union(f.seances, k.seances); f.poids = union(f.poids, k.poids);
    return avant !== JSON.stringify([f.profil, f.programme && f.programme.cree, f.seances.length, f.poids.length]);
  }
  function ranger() {
    const E = A.etat; if (!E || !E.fitness) return;
    fusionner(lire());
    const f = E.fitness; if (!f.profil && !(f.seances || []).length && !(f.poids || []).length) return;
    try { localStorage.setItem(CLE, JSON.stringify({ maj: Date.now(), f })); } catch (e) {}
  }
  (function demarrer(n) {
    if (!A.etat || !A.ecrireMaintenant) { if (n < 120) setTimeout(() => demarrer(n + 1), 250); return; }
    if (fusionner(lire())) { A.sauver && A.sauver(); A.fitness && A.fitness.rendre && A.fitness.rendre(); }
    const ecrire = A.ecrireMaintenant;
    A.ecrireMaintenant = function () { try { ranger(); } catch (e) {} return ecrire.apply(this, arguments); };
    addEventListener("storage", ev => {   // une autre fenêtre d'Astra a noté une séance ou une pesée
      if (ev.key !== CLE || !ev.newValue) return;
      try { if (fusionner(JSON.parse(ev.newValue))) { A.sauver(); const v = A.etat.seance && A.etat.seance.vue; if (v === "fitness" && A.fitness && A.fitness.rendre) A.fitness.rendre(); } } catch (e) {}
    });
  })(0);
})();



/* Un seul thème : pas de teinte qui change selon l'heure (le soir virait au violet) */
(function () {
  "use strict";
  (function demarrer(n) {
    const A = window.A;
    if (!A || !A.etat || !A.etat.reglages) { if (n < 120) setTimeout(() => demarrer(n + 1), 250); return; }
    if (A.etat.reglages.themeBulle !== false) { A.etat.reglages.themeBulle = false; A.sauver && A.sauver(); }
    document.body.classList.remove("theme-bulle"); document.documentElement.classList.remove("teinte-bulle");
    delete document.body.dataset.teinte; try { localStorage.removeItem("astra_teinte"); } catch (e) {}
  })(0);
})();

/* Icônes : décodage hors du fil principal et chargement à la demande (menu des applis, alphabet, accueil).
 * Le navigateur décode chaque icône une seule fois et la garde côté carte graphique. */
(function () {
  "use strict";
  const regler = img => { if (img.__ok) return; img.__ok = 1; img.decoding = "async"; if (!img.closest(".dock")) img.loading = "lazy"; };
  const tout = r => r.querySelectorAll && r.querySelectorAll("img").forEach(regler);
  new MutationObserver(l => { for (const m of l) for (const n of m.addedNodes) { if (n.nodeType !== 1) continue; if (n.tagName === "IMG") regler(n); else tout(n); } })
    .observe(document.documentElement, { childList: true, subtree: true });
  tout(document);
})();

/* Carte du GPS : fond de carte clair TomTom (rues, noms, lieux, détaillé), tracé et bâtiments 3D d'Astra par-dessus.
 * Utilise la clé TomTom déjà présente dans Astra (celle du trafic). Sans clé, la carte d'origine reste.
 * Une seule passe par style, rien d'animé : aucune chauffe en plus. */
(function () {
  "use strict";
  const cleTomTom = () => { try { const k = localStorage.getItem("auralis_ios_tomtom"); if (k) return k; if (localStorage.getItem("auralis_ios_tomtom_retiree")) return ""; } catch (e) {} return "6RFFq1dcAIDjKUnq2PZxpeRLmGyC8Wpf"; };
  const regler = (m, id, k, v) => { try { if (JSON.stringify(m.getPaintProperty(id, k)) !== JSON.stringify(v)) m.setPaintProperty(id, k, v); } catch (e) {} };
  const montrer = (m, id, oui) => { try { const v = oui ? "visible" : "none"; if (m.getLayoutProperty(id, "visibility") !== v) m.setLayoutProperty(id, "visibility", v); } catch (e) {} };
  let carte = null;
  function traceAstra(m) {   // tracé : épais, doré, bordé de sombre, ligne centrale claire — bien visible sur fond clair
    if (!m.getLayer("route-corps")) return;
    regler(m, "route-halo", "line-color", "#5a3f10"); regler(m, "route-halo", "line-opacity", .9); regler(m, "route-halo", "line-blur", 0);
    regler(m, "route-halo", "line-width", ["interpolate", ["linear"], ["zoom"], 11, 9, 15, 16, 18, 28]);
    regler(m, "route-corps", "line-color", "#d29a2e"); regler(m, "route", "line-color", "#fff4d8");
  }
  function styler(m) {
    if (!m.isStyleLoaded || !m.isStyleLoaded()) return;
    const cle = cleTomTom(); if (!cle) { traceAstra(m); return; }
    if (!m.getSource("astra-tomtom")) {
      try { m.addSource("astra-tomtom", { type: "raster", tileSize: 256, maxzoom: 20, attribution: "© TomTom",
        tiles: ["a", "b", "c", "d"].map(x => "https://" + x + ".api.tomtom.com/map/1/tile/basic/main/{z}/{x}/{y}.png?tileSize=256&view=Unified&language=fr-FR&key=" + encodeURIComponent(cle)) }); } catch (e) { return; }
    }
    const st = m.getStyle(); if (!st || !st.layers) return;
    const premier = st.layers.find(l => l.type !== "background");
    if (!m.getLayer("astra-tomtom")) { try { m.addLayer({ id: "astra-tomtom", type: "raster", source: "astra-tomtom", paint: { "raster-fade-duration": 0 } }, premier && premier.id); } catch (e) {} }
    const sources = st.sources || {};
    st.layers.forEach(l => {
      if (l.id === "astra-tomtom") return;
      const src = sources[l.source] || {};
      // le fond TomTom dessine déjà sols, rues, eau et noms : on masque la carte vectorielle d'origine (sauf bâtiments 3D)
      if (l.type === "background") return regler(m, l.id, "background-color", "#efece6");
      if (src.type === "vector" && l.type !== "fill-extrusion") return montrer(m, l.id, false);
      if (l.type === "fill-extrusion") {
        try { if (m.getPaintProperty(l.id, "fill-extrusion-pattern") != null) m.setPaintProperty(l.id, "fill-extrusion-pattern", undefined); } catch (e) {}
        regler(m, l.id, "fill-extrusion-color", ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 6], 0, "#e2ddd4", 30, "#d6d0c5", 100, "#c8c1b5"]);
        regler(m, l.id, "fill-extrusion-opacity", .78);
      }
    });
    try { m.setSky && m.setSky({ "sky-color": "#cfd6de", "horizon-color": "#efe7d6", "fog-color": "#efece6", "sky-horizon-blend": .5, "horizon-fog-blend": .6, "fog-ground-blend": .55 }); } catch (e) {}
    traceAstra(m);
  }
  let prevu = 0; const plan = m => { if (prevu) return; prevu = setTimeout(() => { prevu = 0; styler(m); }, 150); };
  function suivre() {
    const A = window.A; if (!A || !A.etat) return;
    const v = A.etat.seance && A.etat.seance.vue, vc = document.getElementById("vue-carte");
    document.documentElement.classList.toggle("en-guidage", v === "carte" && !!vc && vc.classList.contains("guidage"));
    const m = A.carte && A.carte.gl && A.carte.gl();
    if (m && m !== carte) {
      carte = m;
      m.on("style.load", () => plan(m));
      // l'animation du tracé change un style ~7 fois/s : on ne repasse que quand de nouvelles couches arrivent
      let nb = 0; m.on("styledata", () => { const n = (m.style && m.style._order && m.style._order.length) || 0; if (n !== nb) { nb = n; plan(m); } });
      if (A.carte.retheme && !A.carte.retheme.__astra) { const r0 = A.carte.retheme; A.carte.retheme = function () { const x = r0.apply(this, arguments); carte && plan(carte); return x; }; A.carte.retheme.__astra = 1; }
      plan(m);
      // caméra « GPS 3D » pendant le guidage : plus inclinée, flèche plus bas pour voir la route devant
      if (!m.jumpTo.__astra) { const j0 = m.jumpTo; m.jumpTo = function (o) {
        if (o && o.padding && o.bearing != null && document.documentElement.classList.contains("en-guidage")) o = Object.assign({}, o, { pitch: Math.min(65, (o.pitch || 55) + 8), padding: document.documentElement.classList.contains("vue-conduite") ? { top: Math.round(innerHeight * .36), bottom: Math.round(innerHeight * .44), left: 0, right: 0 } : { top: Math.round(innerHeight * .42), bottom: 0, left: 0, right: 0 } });
        return j0.call(this, o); }; m.jumpTo.__astra = 1; }
    }
    if (m && carte === m) try { traceAstra(m); } catch (e) {}
  }
  (function demarrer(n) {
    const A = window.A;
    if (!A || !A.etat || !A.sur) { if (n < 120) setTimeout(() => demarrer(n + 1), 250); return; }
    suivre(); A.sur("vue", () => setTimeout(suivre, 300));
    setInterval(suivre, 2000);   // mis en pause automatiquement écran éteint
  })(0);
})();

/* Onde vocale : elle se dessinait sous l'accueil Épure (invisible) ~30 fois par seconde ; on la met en veille
 * dès qu'elle réapparaît sous l'Épure. Hors Épure, rien ne change. */
(function () {
  "use strict";
  const H = document.documentElement;
  const veille = v => { if (v && H.classList.contains("epure-actif") && !v.classList.contains("cache")) v.classList.add("cache"); };
  (function brancher(n) {
    const v = document.getElementById("vocal");
    if (!v) { if (n < 120) setTimeout(() => brancher(n + 1), 500); return; }
    new MutationObserver(() => veille(v)).observe(v, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(() => veille(v)).observe(H, { attributes: true, attributeFilter: ["class"] });
    veille(v);
  })(0);
})();
