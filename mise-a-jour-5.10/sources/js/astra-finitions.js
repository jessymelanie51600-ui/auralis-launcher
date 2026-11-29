/* Astra 5.05 · finitions
 * - interface d'Astra (la page qui s'ouvre en touchant la bulle) : l'intelligence, la clé et les modes d'affichage
 *   sont regroupés dans une seule carte au lieu de barres empilées ;
 * - accueil : « Ma journée » (agenda, pas, écran) reste ouverte, en tuiles ;
 * - aucune bulle d'Astra ne passe devant un panneau ouvert (messageries, post du jour) ;
 * - la marge du bas suit la vraie hauteur de la barre du bas : rien ne reste caché dessous ;
 * - le bip en boucle : l'écoute continue « Hey Astra » relance le micro sans arrêt et Android joue un bip à chaque
 *   relance. Elle est coupée une fois à l'installation de la 5.05 (le bouton « Parler » marche toujours ;
 *   on peut la rallumer dans les réglages). */
(function () {
  "use strict";
  const A = window.A;
  if (!A) return;

  /* ---------- interface d'Astra : une carte « Intelligence » ---------- */
  function rangerAstra() {
    const vue = document.getElementById("vue-cerveau");
    if (!vue) return;
    const tete = vue.querySelector(".as-tete");
    const morceaux = ["btn-intel", "cle-etat", "niveaux-astra", "cle-cerveau"].map(id => document.getElementById(id)).filter(Boolean);
    if (!tete || !morceaux.length) return;
    let carte = vue.querySelector(":scope > .fi-intel");
    if (!carte) {
      carte = document.createElement("div");
      carte.className = "fi-intel";
      tete.insertAdjacentElement("afterend", carte);
    }
    morceaux.forEach(m => { if (m.parentElement !== carte) carte.appendChild(m); });
  }

  /* ---------- accueil : « Ma journée » toujours ouverte ---------- */
  function rangerAccueil() {
    const j = document.querySelector("#vue-accueil .uc-jour");
    if (j && j.classList.contains("cx-replie")) { j.classList.remove("cx-replie"); j.classList.add("cx-ouvert-manuel"); }
    if (j) { const r = j.querySelector(":scope > .cx-replier"); if (r) r.remove(); }
  }

  /* ---------- panneaux ouverts / hauteur de la barre du bas ---------- */
  /* panneau d'applis : sans l'anneau, classement par usage au premier affichage */
  function rangerTiroir() {
    const t = document.getElementById("tiroir"); if (!t || t.classList.contains("cache")) return;
    const tris = t.querySelectorAll(".tr-tris button"); if (tris.length < 2) return;
    const actif = [...tris].find(b => b.classList.contains("on") || b.classList.contains("actif") || b.getAttribute("aria-selected") === "true");
    if (!actif || actif === tris[0]) { const usage = [...tris].find(b => /usage/i.test(b.textContent)) || tris[tris.length - 1]; if (!t.__fiTri) { t.__fiTri = 1; usage.click(); } }
  }
  function ouvert(id) { const e = document.getElementById(id); return !!(e && !e.classList.contains("cache") && e.offsetParent !== null); }
  function majBas() {
    const panneau = ouvert("espaces") || ouvert("post-actu") || ouvert("tiroir") || ouvert("astra-lien");
    document.body.classList.toggle("fi-panneau", panneau);
    const d = document.querySelector("nav.dock");
    if (d && d.offsetHeight) {
      const bas = d.offsetHeight + (parseFloat(getComputedStyle(d).bottom) || 0);
      const v = document.getElementById("vocal");
      const vocal = !panneau && v && v.offsetHeight ? v.offsetHeight + 10 : 0;   // la bulle s'efface quand un panneau est ouvert
      document.documentElement.style.setProperty("--fi-bas", Math.round(bas + vocal) + "px");
    }
  }

  /* ---------- dock intelligent : les messageries avec des messages non lus passent devant ---------- */
  const usage = () => (A.etat && (A.etat.dockUsage505 = A.etat.dockUsage505 || {})) || {};
  function dockIntelligent() {
    const d = document.querySelector(".dock-msg"); if (!d) return;
    const bts = [...d.querySelectorAll("button[data-pf]")]; if (!bts.length) return;
    const u = usage();
    let urgent = null, max = 0;
    bts.forEach((b, i) => {
      const n = parseInt((b.querySelector("u,b") || {}).textContent, 10) || 0;
      const fixe = b.dataset.pf === "post";
      // non lus d'abord, puis les plus utilisées ; « Post » reste à droite
      b.style.order = fixe ? 999 : String(-(n * 1000) - Math.min(999, u[b.dataset.pf] || 0));
      if (n > max) { max = n; urgent = b; }
    });
    bts.forEach(b => b.classList.toggle("fi-urgent", b === urgent));
    if (!d.__fi) { d.__fi = 1; d.addEventListener("click", e => { const b = e.target.closest("button[data-pf]"); if (b) { const x = usage(); x[b.dataset.pf] = (x[b.dataset.pf] || 0) + 1; } }, true); }
  }

  /* ---------- widgets connectés : chaque tuile repliée affiche son info en direct ---------- */
  const propre = s => String(s || "").replace(/[⏸▶⏯•·]+/g, " ").replace(/\s+/g, " ").trim();
  function infosTuiles() {
    document.querySelectorAll("#vue-accueil .cx-bloc.cx-replie").forEach(e => {
      let info = "", vivant = false;
      if (e.id === "ul-notifs") {
        const b = e.querySelector(".un-tete b"); info = propre(b && b.textContent) || "Tout est lu"; vivant = !/tout est lu/i.test(info);
      } else if (e.id === "cx-media") {
        const m = e.querySelector("#cx-m-titre"); const x = propre(m && m.textContent); info = x && x !== "—" ? x : "Rien en cours"; vivant = info !== "Rien en cours";
      } else if (e.classList.contains("ul-bande")) {
        const m = document.getElementById("trajet-mode"); info = propre(m && m.textContent) || "Carte"; info = info.charAt(0).toUpperCase() + info.slice(1); vivant = true;
      }
      info = (info ? info.slice(0, 34) : "Ouvrir") + "  ›";
      if (e.dataset.fiInfo !== info) e.dataset.fiInfo = info;
      if (vivant) e.dataset.fiVivant = "1"; else delete e.dataset.fiVivant;
    });
  }

  /* ---------- Post du jour : une image « une de journal » ---------- */
  function lignes(ctx, txt, l) {
    const mots = String(txt).split(/\s+/), out = []; let c = "";
    mots.forEach(m => { const e = c ? c + " " + m : m; if (ctx.measureText(e).width > l && c) { out.push(c); c = m; } else c = e; });
    if (c) out.push(c); return out;
  }
  function uneDeJournal(sujets) {
    const W = 1080, H = 1350, k = document.createElement("canvas"); k.width = W; k.height = H;
    const c = k.getContext("2d"), SERIF = 'Georgia, "Noto Serif", "Times New Roman", serif', SANS = "Helvetica, Arial, sans-serif", M = 72;
    c.fillStyle = "#fbfaf7"; c.fillRect(0, 0, W, H);
    c.fillStyle = "#141414";
    // bandeau de titre
    c.font = "600 22px " + SANS; c.textAlign = "center";
    const d = new Date(), date = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    c.fillText(date.toUpperCase().split("").join(String.fromCharCode(8202)), W / 2, 92);
    c.font = "700 112px " + SERIF; c.fillText("L’Essentiel", W / 2, 210);
    c.fillRect(M, 240, W - 2 * M, 4); c.fillRect(M, 250, W - 2 * M, 1.5);
    c.font = "italic 26px " + SERIF; c.fillStyle = "#5c5c5c"; c.fillText("Les informations du jour, sélectionnées par Astra", W / 2, 292);
    c.fillStyle = "#141414"; c.fillRect(M, 316, W - 2 * M, 1.5);
    // articles
    c.textAlign = "left"; let y = 372;
    const parRub = []; sujets.forEach(s => { let r = parRub.find(x => x.nom === s.nom); if (!r) parRub.push(r = { nom: s.nom || "À la une", l: [] }); r.l.push(s); });
    let premier = true;
    for (const r of parRub) {
      if (y > H - 200) break;
      c.font = "700 20px " + SANS; c.fillStyle = "#b3121f"; c.fillText(String(r.nom).toUpperCase().split("").join(String.fromCharCode(8202)), M, y); y += 18;
      for (const s of r.l) {
        const taille = premier ? 54 : 38, inter = premier ? 62 : 46; premier = false;
        c.font = "700 " + taille + "px " + SERIF; c.fillStyle = "#141414";
        const ls = lignes(c, s.titre, W - 2 * M).slice(0, 3);
        if (y + ls.length * inter + 40 > H - 140) break;
        ls.forEach(l => { y += inter; c.fillText(l, M, y); });
        if (s.source) { c.font = "italic 24px " + SERIF; c.fillStyle = "#5c5c5c"; y += 38; c.fillText(s.source, M, y); }
        y += 30; c.fillStyle = "rgba(0,0,0,.18)"; c.fillRect(M, y, W - 2 * M, 1); y += 34;
      }
      y += 10;
    }
    // pied de page
    c.fillStyle = "#141414"; c.fillRect(M, H - 110, W - 2 * M, 1.5);
    c.font = "600 20px " + SANS; c.fillStyle = "#5c5c5c"; c.textAlign = "center";
    const srcs = [...new Set(sujets.map(s => s.source).filter(Boolean))].slice(0, 4).join(" · ");
    c.fillText(("Préparé par Astra" + (srcs ? "  —  sources : " + srcs : "")).slice(0, 90), W / 2, H - 66);
    return k.toDataURL("image/jpeg", 0.92);
  }
  (function brancherPost(n) {
    const P = A.postActu;
    if (!P || !P.preparer) { if (n < 160) setTimeout(() => brancherPost(n + 1), 250); return; }
    if (P.preparer.__fi) return;
    const preparer0 = P.preparer;
    P.preparer = async function () {
      const s = await preparer0.apply(this, arguments);
      try { const suj = s && (s.sujets || (s.titres || []).map(x => ({ titre: x, nom: "À la une" }))); if (suj && suj.length) P.img = uneDeJournal(suj); } catch (e) {}
      return s;
    };
    P.preparer.__fi = 1;
  })(0);

  let prevu = 0, dernier = 0;
  function tout() {
    prevu = 0; dernier = Date.now();
    try { rangerAstra(); } catch (e) {}
    try { rangerAccueil(); } catch (e) {}
    try { majBas(); } catch (e) {}
    try { dockIntelligent(); } catch (e) {}
    try { infosTuiles(); } catch (e) {}
    try { rangerTiroir(); } catch (e) {}
  }
  // au plus 2 fois par seconde : l'appli change souvent des classes, inutile de tout revérifier à chaque fois
  function planifier() {
    if (prevu) return;
    const attente = Math.max(0, 500 - (Date.now() - dernier));
    prevu = setTimeout(() => requestAnimationFrame(tout), attente);
  }
  document.addEventListener("visibilitychange", () => document.documentElement.classList.toggle("fi-cache", document.hidden));

  // seulement les vrais changements de structure : l'horloge qui change de texte chaque seconde ne relance plus tout
  const utile = ms => ms.some(m => m.type === "attributes" ? !(m.target.closest && m.target.closest("#epure, .gps-gl, canvas")) : [...m.addedNodes, ...m.removedNodes].some(n => n.nodeType === 1 && n.tagName !== "IMG" && !(n.closest && n.closest("#epure"))));
  new MutationObserver(ms => { if (utile(ms)) planifier(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  window.addEventListener("resize", planifier);
  [300, 1500, 4000].forEach(t => setTimeout(tout, t));

  /* ---------- le bip en boucle : couper l'écoute continue une fois ---------- */
  function couperEcoute() {
    // on attend qu'Astra ait chargé ses réglages et démarré son module d'écoute
    const r = A.etat && A.etat.reglages;
    if (!r || !A.ecoute || !A.ecoute.arreter || !r.micro307) return false;
    if (r.fiEcoute505) return true;
    r.fiEcoute505 = Date.now();
    try {
      A.ecoute.arreter();
      const n = window.AuralisAndroid; if (n && n.oreille) n.oreille(false);
    } catch (e) { r.ecoute = false; }
    try { A.sauver && A.sauver(); } catch (e) {}
    return true;
  }
  (function essayer(n) { if (!couperEcoute() && n < 90) setTimeout(() => essayer(n + 1), 500); })(0);

  /* ---------- thème « Graphite » (clair) par défaut ; « thème sombre » / « thème graphite » pour changer ---------- */
  /* l'or d'origine devient la couleur d'Astra (bleu glacier) dans le thème graphite */
  // tons or / ambre / sable : rouge fort, vert moyen, bleu nettement plus bas
  const OR = /rgba?\(\s*(19[5-9]|2[0-4][0-9]|25[0-5])\s*,\s*(1[4-9][0-9]|20[0-9]|21[0-5])\s*,\s*([6-9][0-9]|1[0-5][0-9])\b/g;
  const ASTRA = "184, 137, 58";
  let modifs = null;
  function recolorer(actif) {
    if (actif && !modifs) {
      modifs = [];
      for (const f of document.styleSheets) {
        let regles; try { regles = f.cssRules; } catch (e) { continue; }
        (function parcourir(liste) {
          for (const r of liste) {
            if (r.cssRules && r.cssRules.length) parcourir(r.cssRules);
            const s = r.style; if (!s) continue;
            for (let i = 0; i < s.length; i++) {
              const p = s[i], v = s.getPropertyValue(p);
              if (v && v.indexOf("rgb") >= 0 && OR.test(v)) {
                OR.lastIndex = 0;
                const n = v.replace(OR, (m, r1, g, b) => m.slice(0, m.indexOf("(") + 1) + ASTRA);
                modifs.push([s, p, v, s.getPropertyPriority(p)]);
                s.setProperty(p, n, s.getPropertyPriority(p));
              }
              OR.lastIndex = 0;
            }
          }
        })(regles);
      }
    } else if (!actif && modifs) {
      modifs.forEach(([s, p, v, pr]) => s.setProperty(p, v, pr));
      modifs = null;
    }
  }

  function theme(nom) {
    const r = A.etat && A.etat.reglages;
    if (nom && r) { r.theme505 = nom; try { A.sauver && A.sauver(); } catch (e) {} }
    const sombre = (nom || (r && r.theme505)) === "sombre";
    document.documentElement.classList.toggle("theme-graphite", !sombre);
    try { recolorer(!sombre); } catch (e) {}
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", sombre ? "#0b0b0c" : "#eceef1");
    return sombre ? "Thème sombre." : "Thème graphite.";
  }
  theme();
  (function brancher(n) {
    const c = A.cerveau;
    if (!c || !c.repondre) { if (n < 120) setTimeout(() => brancher(n + 1), 250); return; }
    if (c.repondre.__fi) return;
    const repondre0 = c.repondre;
    c.repondre = function (texte) {
      const t = (A.fold ? A.fold(String(texte || "")) : String(texte || "").toLowerCase()).trim();
      const m = /^(?:mets? |passe en |active )?(?:le )?(?:theme|mode) (sombre|noir|graphite|clair)$/.exec(t);
      if (m) { const r = theme(/sombre|noir/.test(m[1]) ? "sombre" : "graphite"); try { c.dire && c.dire(r); } catch (e) {} return Promise.resolve(r); }
      return repondre0.apply(this, arguments);
    };
    c.repondre.__fi = 1;
  })(0);
  setTimeout(() => theme(), 1500);   // une fois les réglages chargés

  /* ---------- nettoyage et optimisation, une fois à l'installation de la 5.05 ---------- */
  async function nettoyage505() {
    const r = A.etat && A.etat.reglages;
    if (!r || r.nettoyage505) return;
    r.nettoyage505 = Date.now();
    let avant = 0; try { avant = JSON.stringify(A.etat).length; } catch (e) {}
    const fait = [];
    // anciens caches hors ligne (on garde celui de la 5.05)
    try { if (window.caches) { const k = await caches.keys(); const vieux = k.filter(x => x !== "astra-5.05"); await Promise.all(vieux.map(x => caches.delete(x))); if (vieux.length) fait.push(vieux.length + " cache(s) ancien(s)"); } } catch (e) {}
    // historiques trop longs
    const couper = (cle, max) => { const l = A.etat[cle]; if (Array.isArray(l) && l.length > max) { const n = l.length - max; l.sort((a, b) => (b.t || 0) - (a.t || 0)); l.length = max; fait.push(n + " entrée(s) de " + cle); } };
    couper("notifs", 400); couper("histoMsg", 500); couper("episodes", 300); couper("humeurs", 200); couper("conv", 300);
    try { sessionStorage.clear(); } catch (e) {}
    try { A.sauver && A.sauver(); } catch (e) {}
    let apres = avant; try { apres = JSON.stringify(A.etat).length; } catch (e) {}
    const ko = Math.max(0, Math.round((avant - apres) / 1024));
    setTimeout(() => { try { A.cerveau && A.cerveau.dire && A.cerveau.dire("Mise à jour 5.05 installée. J’ai fait le ménage" + (ko ? " : " + ko + " Ko libérés" : "") + ", tout est optimisé."); } catch (e) {} }, 6000);
  }
  (function attendre(n) { if (A.etat && A.etat.reglages && A.sauver) nettoyage505(); else if (n < 80) setTimeout(() => attendre(n + 1), 500); })(0);

  A.finitions = { tout, theme, version: "5.05" };
  // rangé dans l'écosystème d'Astra : le module s'inscrit auprès du gardien (le registre des modules du cerveau)
  (function inscrire(n) {
    const g = A.gardien;
    if (!g || !g.inscrire) { if (n < 120) setTimeout(() => inscrire(n + 1), 250); return; }
    try { g.inscrire("finitions", { init: tout }); } catch (e) {}
  })(0);
})();
