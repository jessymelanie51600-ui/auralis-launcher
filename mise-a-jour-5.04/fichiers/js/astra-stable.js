/* Astra · stabilité et légèreté
 *  1. Ne pas déranger : durée toujours valide, fin garantie même après une mise en veille, état d'écran cohérent.
 *  2. Vue Astra (bulle du dock) : noyau animé retiré, ses fonctions gardées (bouton Parler / Arrêter),
 *     en-tête ordonné et lisible, pas de bandeau ni d'entrée animée.
 *  3. Bandeau de parole d'Astra : placé au-dessus du dock réel (il ne recouvre plus les raccourcis).
 *  4. Légèreté : mode léger + ultra léger activés une fois au premier lancement (réversibles dans Réglages).
 * Ne modifie aucun fichier d'Astra ; s'appuie sur A.calme, A.avatar, A.voix, A.leger, A.optim. */
(function () {
  "use strict";
  const A = window.A;
  if (!A) return;
  const attendre = (test, faire, n = 0) => (test() ? faire() : n < 160 && setTimeout(() => attendre(test, faire, n + 1), 250));

  /* ---------- 1. Ne pas déranger ---------- */
  attendre(() => A.calme && A.calme.activer && A.calme.desactiver && A.etat, () => {
    const c = A.calme;
    if (c.__stable) return;
    c.__stable = 1;
    const activer0 = c.activer;
    c.activer = function (minutes, concentration) {
      let m = Number(minutes);
      if (!isFinite(m) || m <= 0) m = 480;     // durée absente ou invalide : 8 h, comme le bouton « Ne pas déranger 8 heures »
      m = Math.min(m, 24 * 60);                // jamais plus de 24 h
      return activer0.call(this, m, concentration);
    };
    const verifier = () => {
      const r = A.etat.reglages || {}, n = c.ndp || r.ndp;
      const actif = !!(n && isFinite(n.fin) && n.fin > Date.now());
      if (n && !actif) {                      // expiré ou corrompu : on termine proprement
        if (!c.ndp) c.ndp = n;
        try { c.desactiver("auto"); } catch (e) { c.ndp = null; }
        r.ndp = null;
        A.sauver && A.sauver();
      }
      const reste = !!(c.ndp && isFinite(c.ndp.fin) && c.ndp.fin > Date.now());
      document.body.classList.toggle("ndp", reste);
      if (!reste) document.body.classList.remove("concentration");
      micro(reste);
    };
    /* Pendant Ne pas déranger, l'écoute continue « Astra » est suspendue : chaque relance du micro
       fait biper Android. Elle reprend à la fin, si elle était active. */
    let coupe = false;
    function micro(ndp) {
      const nat = window.AuralisAndroid;
      if (!nat || !nat.oreille || !A.ecoute) return;
      try {
        if (ndp) { nat.oreille(false); coupe = true; }
        else if (coupe) { coupe = false; if (A.ecoute.active && A.etat.reglages.ecoute !== false) nat.oreille(true); }
      } catch (e) {}
    }
    verifier();
    document.addEventListener("visibilitychange", () => { if (!document.hidden) verifier(); });
    window.addEventListener("focus", verifier);
    setInterval(verifier, 15e3);
    A.sur && A.sur("directs", () => setTimeout(verifier, 0));
  });

  /* ---------- 2. Vue Astra épurée ---------- */
  const ETATS = { repos: "Prête", ecoute: "Je vous écoute…", parle: "Je parle", reflexion: "Je réfléchis…" };
  function enTete() {
    const vue = document.getElementById("vue-cerveau");
    if (!vue || vue.querySelector(".as-tete")) return;
    const t = document.createElement("div");
    t.className = "as-tete";
    t.innerHTML = '<div class="as-id"><b>Astra</b><small id="as-etat" aria-live="polite">Prête</small></div>' +
      '<button type="button" class="as-parler" id="as-parler" aria-label="Parler à Astra"><i aria-hidden="true"></i><span>Parler</span></button>';
    vue.insertBefore(t, vue.firstChild);
    t.querySelector("#as-parler").addEventListener("click", () => {
      const av = document.getElementById("avatar");     // même action que toucher le noyau : parler, ou faire taire Astra
      if (av && typeof av.onclick === "function") av.onclick();
      else if (A.voix && A.voix.ecouter) A.voix.ecouter(x => A.cerveau.repondre(x)) || (document.getElementById("champ") || {}).focus?.();
      majEtat();
    });
  }
  let dernierEtat = "";
  function majEtat() {
    const m = (A.avatar && A.avatar.mode) || "repos";
    if (m === dernierEtat) return;
    dernierEtat = m;
    const e = document.getElementById("as-etat"), b = document.getElementById("as-parler");
    if (e) e.textContent = ETATS[m] || "Prête";
    if (b) { b.classList.toggle("on", m === "ecoute" || m === "parle"); b.querySelector("span").textContent = m === "parle" ? "Arrêter" : m === "ecoute" ? "J’écoute" : "Parler"; }
    document.body.dataset.asEtat = m;
  }
  attendre(() => document.getElementById("vue-cerveau") && A.avatar, () => {
    enTete(); majEtat();
    A.sur && A.sur("etat-astra", majEtat);
    setInterval(() => { if (!document.hidden && document.body.dataset.vue === "cerveau") majEtat(); }, 700);   // seulement vue Astra affichée
  });

  /* ---------- 3. Bandeau de parole au-dessus du dock réel ---------- */
  let hDock = -1;
  function placer() {
    const d = document.querySelector("nav.dock");
    if (!d) return;
    const r = d.getBoundingClientRect(), h = Math.max(0, Math.round(window.innerHeight - r.top));
    if (h !== hDock) { hDock = h; document.documentElement.style.setProperty("--st-dock", h + "px"); }
  }
  attendre(() => document.querySelector("nav.dock"), () => {
    placer();
    window.addEventListener("resize", placer);
    new ResizeObserver(placer).observe(document.querySelector("nav.dock"));
  });

  /* ---------- 5. Voix calme et douce (réglage « voixCalme », actif par défaut) ---------- */
  attendre(() => A.voix && A.etat && A.etat.reglages && document.body.dataset.vue, () => {
    const v = A.voix, r = A.etat.reglages;
    if (r.voixCalme === undefined) r.voixCalme = true;
    const origine = { debit: v.debit, hauteur: v.hauteur };
    const appliquerVoix = () => {
      if (r.voixCalme) { v.debit = 0.9; v.hauteur = 0.96; }          // débit posé, ton apaisé
      else { v.debit = origine.debit; v.hauteur = origine.hauteur; }
    };
    appliquerVoix();
    if (v.direTon && !v.direTon.__calme) {                            // les nuances d'Astra restent, en plus doux
      const d0 = v.direTon;
      v.direTon = function (texte, ton) {
        if (r.voixCalme && ton) ton = { debit: ton.debit ? Math.min(ton.debit * 0.92, 0.98) : 0.9, hauteur: ton.hauteur ? Math.min(ton.hauteur, 1) : 0.96 };
        return d0.call(this, texte, ton);
      };
      v.direTon.__calme = 1;
    }
    function brancherVoix() {
      const c = A.cerveau; if (!c || !c.repondre || c.repondre.__voix) return;
      const r0 = c.repondre;
      c.repondre = function (texte) {
        const t = (A.fold ? A.fold(String(texte || "")) : String(texte || "").toLowerCase()).trim();
        if (/^(?:mets |prends |active )?(?:ta |la )?voix (?:calme|douce|posee|apaisee)$|^parle (?:plus )?(?:doucement|calmement)$/.test(t)) { r.voixCalme = true; appliquerVoix(); A.sauver && A.sauver(); const m = "D’accord, je parle plus calmement."; try { c.dire(m); } catch (e) {} return Promise.resolve(m); }
        if (/^(?:mets |reprends |active )?(?:ta |la )?voix (?:normale|habituelle|dynamique)$|^parle normalement$/.test(t)) { r.voixCalme = false; appliquerVoix(); A.sauver && A.sauver(); const m = "Je reprends ma voix habituelle."; try { c.dire(m); } catch (e) {} return Promise.resolve(m); }
        return r0.apply(this, arguments);
      };
      ["__cn"].forEach(f => { if (r0[f]) c.repondre[f] = r0[f]; });
      c.repondre.__voix = 1;
    }
    brancherVoix(); setInterval(() => { if (!document.hidden) brancherVoix(); }, 3000);
  });

  /* ---------- 6. Fenêtre de mise à jour : thèmes complets ---------- */
  const THEMES = [
    [/cin[ée]ma|vid[ée]o|youtube|vimeo/i, "▶", "Cinéma"],
    [/\bvoix\b/i, "♪", "Voix"],
    [/fil de la journ|rendez-vous|ligne de temps/i, "◷", "Journée"],
    [/ne pas d[ée]ranger|\bcalme\b/i, "☾", "Calme"],
    [/habitude|accueil vivant|se compose/i, "▦", "Interface"],
  ];
  const NOMS = { "◈": "Dock", "⌨": "Clavier", "✉": "Messages", "☾": "Veille", "↑": "Mise à jour", "⌖": "Carte", "⚡": "Fluidité", "✦": "Flux", "▦": "Interface", "•": "Divers" };
  function themesMaj() {
    const f = document.getElementById("bulle-maj"); if (!f) return;
    const items = [...f.querySelectorAll(".fm-liste > li")]; if (!items.length) return;
    const cats = [];
    items.forEach(li => {
      const i = li.querySelector("i"), txt = li.textContent;
      if (!li.dataset.cat) {
        const t = THEMES.find(x => x[0].test(txt));
        if (t && i && (i.textContent === "•" || i.textContent === "☾" || t[2] === "Cinéma" || t[2] === "Voix")) { i.textContent = t[1]; li.dataset.cat = t[2]; }
        else li.dataset.cat = NOMS[i ? i.textContent : "•"] || "Divers";
      }
      if (!cats.some(c => c[1] === li.dataset.cat)) cats.push([i ? i.textContent : "•", li.dataset.cat]);
    });
    const z = f.querySelector(".fm-cats"), html = cats.map(c => "<span><i>" + c[0] + "</i>" + c[1] + "</span>").join("");
    if (z && z.__h !== html) { z.__h = html; z.innerHTML = html; }
  }
  attendre(() => document.body, () => new MutationObserver(() => { const f = document.getElementById("bulle-maj"); if (f && !f.classList.contains("cache")) themesMaj(); }).observe(document.body, { childList: true, subtree: true }));

  /* ---------- 7. Hors connexion : la carte prévient au lieu de lever une erreur ---------- */
  let dernierAvisCarte = 0;
  window.addEventListener("unhandledrejection", ev => {
    const m = String((ev.reason && ev.reason.message) || ev.reason || "");
    if (!/biblioth[eè]que de carte injoignable/i.test(m)) return;
    ev.preventDefault();                                   // erreur connue et attendue sans réseau : on la gère
    if (Date.now() - dernierAvisCarte > 60e3) {
      dernierAvisCarte = Date.now();
      try { A.cerveau && A.cerveau.dire && A.cerveau.dire("La carte a besoin d’Internet. Je la charge dès que la connexion revient."); } catch (e) {}
    }
  });

  /* ---------- 4. Léger par défaut (une seule fois) ---------- */
  // après le démarrage complet d'Astra (son état est rechargé pendant l'initialisation)
  attendre(() => A.etat && A.etat.reglages && A.leger && A.optim && document.body.dataset.vue, () => setTimeout(() => {
    const r = A.etat.reglages;
    if (r.stableLeger) return;
    r.stableLeger = Date.now();
    try { if (!A.leger.actif) A.leger.appliquer(true); } catch (e) {}
    try { if (!r.ultra) A.optim.ultra(true); } catch (e) {}
    A.sauver && A.sauver();
  }, 2500));
})();
