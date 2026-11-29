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

/* Halo de sélection : l'appli touchée garde son halo doré le temps qu'elle s'ouvre */
(function () {
  "use strict";
  document.addEventListener("pointerdown", e => {
    const b = e.target.closest && e.target.closest("#tiroir .tr-app, #epure .ep-bulle button, .dock-msg button");
    if (!b) return;
    b.classList.add("halo"); setTimeout(() => b.classList.remove("halo"), 650);
  }, { passive: true, capture: true });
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

/* GPS 3D au thème Astra : plan graphite (jamais beige), tracé doré, écran dégagé pendant le guidage */
(function () {
  "use strict";
  const OR = "#d2a656", OR_HALO = "rgba(226,194,124,.55)";
  let carte = null, embelli = null;
  // ne change une valeur que si elle diffère : sinon chaque modification relancerait « styledata » en boucle
  const regler = (m, id, k, v) => { try { if (m.getLayer(id) && JSON.stringify(m.getPaintProperty(id, k)) !== JSON.stringify(v)) m.setPaintProperty(id, k, v); } catch (e) {} };
  // passe complète (rues, fond, ciel) une seule fois par style ; tracé et chevrons dès que le trajet apparaît.
  // L'animation du tracé change un style ~7 fois/s : on ne relit plus toute la feuille à chaque fois.
  let fait = { base: false, route: false };
  function embellir(m) {
    if (!m.isStyleLoaded || !m.isStyleLoaded()) return;
    const nuit = (window.A && A.etat && A.etat.reglages && A.etat.reglages.carteJour) !== "jour";
    if (!fait.base && nuit) {
      const st = m.getStyle(); if (!st || !st.layers) return;
      st.layers.forEach(l => {
        const sl = (l["source-layer"] || "") + " " + l.id.toLowerCase();
        if (l.type === "background") regler(m, l.id, "background-color", "#15171a");
        else if (l.type === "line" && /transportation|road|street|highway/.test(sl) && !/route|tunnel|rail|path|ferry/.test(sl)) {
          const grand = /motorway|trunk|primary|secondary|major|main/.test(sl);
          regler(m, l.id, "line-color", grand ? "#4b4232" : "#2f3237");
        }
      });
      try { m.setSky && m.setSky({ "sky-color": "#0d0e10", "horizon-color": "#5a4a2c", "fog-color": "#15171a", "sky-horizon-blend": .55, "horizon-fog-blend": .7, "fog-ground-blend": .6 }); } catch (e) {}
      fait.base = true;
    }
    if (!fait.route && m.getLayer("route-corps")) {
      regler(m, "route-corps", "line-color", OR); regler(m, "route-halo", "line-color", OR_HALO); regler(m, "route-flux", "line-color", "#f3e3bf");
      try {
        if (!m.hasImage("astra-chevron")) {   // chevron dessiné une fois (aucune police nécessaire)
          const c = document.createElement("canvas"); c.width = c.height = 48; const g = c.getContext("2d");
          g.strokeStyle = "rgba(20,21,24,.9)"; g.lineWidth = 9; g.lineCap = "round"; g.lineJoin = "round";
          g.beginPath(); g.moveTo(16, 10); g.lineTo(32, 24); g.lineTo(16, 38); g.stroke();
          m.addImage("astra-chevron", g.getImageData(0, 0, 48, 48), { pixelRatio: 2 });
        }
        if (m.getSource("route") && !m.getLayer("astra-chevrons")) m.addLayer({ id: "astra-chevrons", type: "symbol", source: "route", minzoom: 13,
          layout: { "symbol-placement": "line", "symbol-spacing": 60, "icon-image": "astra-chevron", "icon-size": ["interpolate", ["linear"], ["zoom"], 13, .5, 18, 1.1], "icon-rotation-alignment": "map", "icon-pitch-alignment": "map", "icon-allow-overlap": true, "icon-ignore-placement": true },
          paint: { "icon-opacity": .9 } });
      } catch (e) {}
      fait.route = true;
    }
  }
  let prevuE = 0; const planE = m => { if (prevuE) return; prevuE = setTimeout(() => { prevuE = 0; embellir(m); }, 120); };
  function suivre() {
    const A = window.A; if (!A || !A.carte || !A.carte.gl) return;
    const R = A.etat && A.etat.reglages; if (R && !R.carteJour) { R.carteJour = "nuit"; A.sauver && A.sauver(); try { A.carte.retheme && A.carte.retheme(); } catch (e) {} }
    const m = A.carte.gl();
    if (m && m !== carte) { carte = m; fait = { base: false, route: false }; m.on("style.load", () => { fait = { base: false, route: false }; planE(m); }); m.on("styledata", () => { if (!fait.base || !fait.route) planE(m); }); planE(m);
      if (A.carte.retheme && !A.carte.retheme.__astra) { const r0 = A.carte.retheme; A.carte.retheme = function () { const x = r0.apply(this, arguments); fait.base = false; fait.route = false; planE(m); return x; }; A.carte.retheme.__astra = 1; } }
    const v = A.etat && A.etat.seance && A.etat.seance.vue, vc = document.getElementById("vue-carte");
    if (m && fait.route) { regler(m, "route-corps", "line-color", OR); regler(m, "route-halo", "line-color", OR_HALO); }
    document.documentElement.classList.toggle("en-guidage", v === "carte" && !!vc && vc.classList.contains("guidage"));
  }
  (function demarrer(n) {
    const A = window.A;
    if (!A || !A.etat || !A.etat.reglages || !A.sur) { if (n < 120) setTimeout(() => demarrer(n + 1), 250); return; }
    if (!A.etat.reglages.carteJour) { A.etat.reglages.carteJour = "nuit"; A.sauver && A.sauver(); }   // plan graphite, comme tout Astra
    A.sur("vue", () => setTimeout(suivre, 300));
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
