/* Astra · moteur d'interface contextuelle
 *  - Collecteur d'indices : heure, conduite/vitesse, Bluetooth/réseau, batterie, messages non lus, média en cours.
 *    Il lit les états qu'Astra tient déjà à jour (aucun capteur supplémentaire) : un relevé toutes les 30 s
 *    et à chaque événement utile, rien quand l'écran est caché.
 *  - Compositeur : produit un schéma JSON de l'accueil (au plus 3 blocs majeurs, le reste en cartes repliées).
 *  - Mise en page : colonne à espacement garanti, aucun chevauchement, ordre et tailles animés sans saut (FLIP).
 *  API : A.interface.indices() · A.interface.schema() · A.interface.appliquer(schemaJSON) · A.interface.auto(true|false) */
(function () {
  "use strict";
  const A = window.A;
  if (!A) return;

  /* Blocs de l'accueil connus (id logique → sélecteur). « nav » réunit le bandeau et la carte. */
  const BLOCS = {
    tete: { sel: "#uc-tete", nom: "Heure et météo" },
    moment: { sel: "#astra-interface", nom: "Interface du moment" },
    jour: { sel: ".uc-jour", nom: "Ma journée" },
    conseil: { sel: ".uc-astra", nom: "Conseil d’Astra", ligne: true },
    etat: { sel: "#nx-bande", nom: "État d’Astra", ligne: true },
    nav: { sel: ".ul-bande", lie: ".ul-carte", nom: "Navigation" },
    trajet: { sel: "#trajet", nom: "Trajet" },
    notifs: { sel: "#ul-notifs", nom: "Notifications" },
    media: { sel: "#cx-media", nom: "Lecture en cours" },
    journee: { sel: "#cx-journee", nom: "Fil de la journée" },
  };
  const MAJEURS_MAX = 3;
  const MESSAGERIES = /whatsapp|snap|messenger|sms|instagram|telegram|signal|discord/;
  let autoActif = true, dernierSchema = null, dernierCle = "";

  const ul = () => document.querySelector("#vue-accueil .st-ultime .ul");
  const el = id => { const b = BLOCS[id]; return b ? (ul() || document).querySelector(b.sel) : null; };

  /* ---------- 1. Collecteur d'indices ---------- */
  function indices() {
    const maintenant = new Date(), h = maintenant.getHours() + maintenant.getMinutes() / 60;
    const app = (A.tableau && A.tableau.appareil) || {};
    const pos = A.geo && A.geo.position;
    const vitesse = pos && pos.coords && isFinite(pos.coords.speed) ? Math.round(pos.coords.speed * 3.6) : null;
    let voiture = false;
    try { voiture = !!((A.contexte && A.contexte.estVoiture && A.contexte.estVoiture()) || (A.carte && A.carte.guidageEnCours && A.carte.guidageEnCours())); } catch (e) {}
    if (vitesse != null && vitesse >= 20) voiture = true;
    const src = n => { try { return A.notifCentre && A.notifCentre.source ? A.notifCentre.source(n) : ""; } catch (e) { return ""; } };
    const recent = Date.now() - 15 * 6e4;
    const nonLus = (A.etat.notifs || []).filter(n => !n.lu && (n.t || 0) >= recent && MESSAGERIES.test(src(n)));
    const media = !!((A.radio && A.radio.joue) || (A.musique && A.musique.joue));
    return {
      heure: Math.round(h * 100) / 100,
      moment: h >= 21 || h < 6 ? "soir" : h < 11 ? "matin" : h < 18 ? "journee" : "fin-de-journee",
      voiture, vitesse,
      bluetooth: app.bluetooth || null,
      reseau: app.reseau || (navigator.onLine ? "en ligne" : "hors ligne"),
      batterie: app.batterie != null ? app.batterie : null,
      enCharge: !!app.charge,
      messages: nonLus.length,
      messagesDe: [...new Set(nonLus.map(src))],
      media,
      mediaSource: A.radio && A.radio.joue ? "radio" : A.musique && A.musique.joue ? "musique" : null,
      nuit: !!A.etat.nuitEnCours,
      ndp: !!(A.calme && A.calme.ndp),
    };
  }

  /* ---------- Habitudes : ce que vous ouvrez à chaque moment de la journée ---------- */
  const momentActuel = () => document.documentElement.dataset.cxMoment || "journee";
  function habitudes() { const r = A.etat && A.etat.reglages; if (!r) return {}; return (r.cxHabitudes = r.cxHabitudes || {}); }
  function noter(cle) {
    const H = habitudes(), m = momentActuel(), t = (H[m] = H[m] || {});
    t[cle] = (t[cle] || 0) + 1;
    const total = Object.values(t).reduce((a, b) => a + b, 0);
    if (total > 120) Object.keys(t).forEach(k => { t[k] = Math.floor(t[k] / 2); if (!t[k]) delete t[k]; });   // les vieilles habitudes s'effacent
    try { A.sauver && A.sauver(); } catch (e) {}
  }
  function prefere(prefixe, exclus) {
    const t = habitudes()[momentActuel()] || {};
    let best = null, n = 2;                          // au moins 3 fois pour compter comme une habitude
    Object.keys(t).forEach(k => { if (k.startsWith(prefixe) && !(exclus || []).includes(k.slice(prefixe.length)) && t[k] > n) { n = t[k]; best = k.slice(prefixe.length); } });
    return best;
  }

  /* ---------- 2. Compositeur : indices → schéma JSON ---------- */
  function composer(i) {
    let situation, majeurs, raison;
    if (i.voiture) { situation = "conduite"; majeurs = ["nav", i.media ? "media" : "trajet", "tete"]; raison = i.vitesse != null ? "en mouvement (" + i.vitesse + " km/h)" : "en voiture"; }
    else if (i.messages && !i.ndp) { situation = "messages"; majeurs = ["notifs", "tete", "journee"]; raison = i.messages + " nouveau(x) message(s)"; }
    else if (i.media) { situation = "media"; majeurs = ["tete", "media", "journee"]; raison = "lecture en cours"; }
    else if (i.moment === "soir" || i.nuit) { situation = "soir"; majeurs = ["tete", "journee"]; raison = "soirée : écran minimaliste"; }
    else { situation = i.moment; majeurs = ["tete", "journee", "moment"]; raison = "journée"; }
    // habitude : le bloc que vous ouvrez souvent à ce moment prend la dernière place principale
    if (situation !== "conduite" && situation !== "messages") {
      const hb = prefere("bloc:", majeurs);
      if (hb && BLOCS[hb] && !BLOCS[hb].ligne) { majeurs = majeurs.slice(0, Math.min(majeurs.length, MAJEURS_MAX - 1)).concat(hb); raison += " · selon vos habitudes"; }
    }
    if (i.batterie != null && i.batterie <= 15 && !i.enCharge && situation !== "conduite") { majeurs = majeurs.slice(0, 2); raison += " · batterie faible"; }
    const ordre = majeurs.concat(Object.keys(BLOCS).filter(k => !majeurs.includes(k)));
    const blocs = ordre.map(id => ({
      id,
      role: majeurs.includes(id) ? "majeur" : BLOCS[id].ligne ? (situation === "soir" || situation === "conduite" ? "masque" : "ligne") : "carte",
      taille: majeurs[0] === id && (situation === "conduite" || situation === "messages") ? "grand" : "normal",
    }));
    return { version: 1, ecran: "accueil", situation, raison, cree: new Date().toISOString(), blocs };
  }

  /* Validation stricte : un schéma venu d'ailleurs (Gemini, commande…) ne peut rien casser. */
  function valider(s) {
    if (typeof s === "string") { try { s = JSON.parse(s); } catch (e) { return null; } }
    if (!s || !Array.isArray(s.blocs)) return null;
    const vus = new Set(), blocs = [];
    let majeurs = 0;
    s.blocs.forEach(b => {
      if (!b || !BLOCS[b.id] || vus.has(b.id)) return;
      vus.add(b.id);
      let role = ["majeur", "carte", "ligne", "masque"].includes(b.role) ? b.role : "carte";
      if (role === "majeur" && ++majeurs > MAJEURS_MAX) role = "carte";
      blocs.push({ id: b.id, role, taille: b.taille === "grand" ? "grand" : "normal" });
    });
    Object.keys(BLOCS).forEach(id => { if (!vus.has(id)) blocs.push({ id, role: BLOCS[id].ligne ? "ligne" : "carte", taille: "normal" }); });
    return { version: 1, ecran: "accueil", situation: String(s.situation || "perso").slice(0, 30), raison: String(s.raison || "").slice(0, 120), blocs };
  }

  /* ---------- 3. Widget « Lecture en cours » (créé seulement si besoin) ---------- */
  function widgetMedia() {
    const u = ul(); if (!u) return null;
    let w = u.querySelector("#cx-media");
    if (!w) {
      w = document.createElement("section");
      w.id = "cx-media"; w.className = "cx-media";
      w.innerHTML = '<div class="cx-m-info"><small>LECTURE EN COURS</small><b id="cx-m-titre">—</b></div><div class="cx-m-cmd"><button type="button" data-cx-m="pause" aria-label="Lecture ou pause">❚❚</button><button type="button" data-cx-m="suivante" aria-label="Suivant">⏭</button></div>';
      w.addEventListener("click", ev => {
        const b = ev.target.closest("[data-cx-m]"); if (!b) return;
        const src = A.radio && A.radio.joue ? A.radio : A.musique && A.musique.joue ? A.musique : (A.radio && A.radio.station ? A.radio : A.musique);
        try { b.dataset.cxM === "pause" ? (src.joue ? src.pause() : src.jouer()) : src.suivante && src.suivante(); } catch (e) {}
        setTimeout(majMedia, 300);
      });
      u.appendChild(w);
    }
    return w;
  }
  function majMedia() {
    const w = document.getElementById("cx-media"); if (!w) return;
    let t = "—";
    try {
      if (A.radio && A.radio.joue) t = (A.radio.station && (A.radio.station.nom || A.radio.station.name)) || "Radio";
      else if (A.musique && A.musique.joue) { const p = (A.musique.pistes || [])[A.musique.index]; t = (p && (p.nom || p.titre)) || "Musique"; }
    } catch (e) {}
    const b = document.getElementById("cx-m-titre"); if (b && b.textContent !== t) b.textContent = t;
    const pp = w.querySelector('[data-cx-m="pause"]'); if (pp) pp.textContent = (A.radio && A.radio.joue) || (A.musique && A.musique.joue) ? "❚❚" : "▶";
  }

  /* ---------- 4. Mise en page : ordre, rôles, transitions sans saut ---------- */
  function appliquer(schema, raisonManuelle) {
    const s = valider(schema); const u = ul();
    if (!s || !u) return false;
    if (s.blocs.some(b => b.id === "media" && b.role !== "masque")) widgetMedia();
    const cibles = [];
    s.blocs.forEach(b => { const e = el(b.id); if (e) cibles.push([b, e, BLOCS[b.id].lie ? u.querySelector(BLOCS[b.id].lie) : null]); });
    // FLIP : positions avant
    const avant = new Map();
    cibles.forEach(([, e, l]) => [e, l].forEach(x => x && avant.set(x, x.getBoundingClientRect())));
    u.classList.add("cx-ul");
    cibles.forEach(([b, e, lie], k) => {
      const ordre = (k + 1) * 10;
      [e, lie].forEach((x, j) => {
        if (!x) return;
        x.style.order = ordre + j;
        x.classList.add("cx-bloc");
        x.classList.toggle("cx-majeur", b.role === "majeur");
        x.classList.toggle("cx-grand", b.taille === "grand");
        x.classList.toggle("cx-masque", b.role === "masque");
        x.dataset.cxRole = b.role;
        x.dataset.cxNom = BLOCS[b.id].nom;
      });
      const replie = b.role === "carte" && !e.classList.contains("cx-ouvert-manuel");
      e.classList.toggle("cx-carte", b.role === "carte");
      e.classList.toggle("cx-replie", replie);
      if (lie) lie.classList.toggle("cx-cache-lie", replie || b.role === "masque");
    });
    // FLIP : on joue le déplacement
    const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduit) avant.forEach((r0, x) => {
      const r1 = x.getBoundingClientRect(), dy = r0.top - r1.top;
      if (Math.abs(dy) > 2 && r1.height > 0) x.animate([{ transform: "translateY(" + dy + "px)" }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
    });
    document.body.dataset.cxSituation = s.situation;
    s.raison = raisonManuelle || s.raison;
    dernierSchema = s;
    const r = document.getElementById("cx-raison");
    if (r) r.textContent = "Composé pour : " + (s.raison || s.situation);
    majMedia();
    assurerReplier();
    // la carte reprend sa taille si elle réapparaît
    setTimeout(() => window.dispatchEvent(new Event("resize")), 340);
    A.emettre && A.emettre("interface", s);
    return true;
  }

  /* bouton « Replier » sur les cartes ouvertes (Astra peut redessiner un bloc : on le remet si besoin) */
  function assurerReplier() {
    document.querySelectorAll("#vue-accueil .cx-bloc.cx-carte").forEach(e => {
      if (!e.querySelector(":scope > .cx-replier")) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "cx-replier"; b.setAttribute("aria-label", "Replier " + (e.dataset.cxNom || "")); b.textContent = "Replier";
        e.appendChild(b);
      }
    });
  }

  /* ---------- Rythme : moment de la journée, jour, pouls d'Astra ---------- */
  function rythme() {
    const d = new Date(), h = d.getHours() + d.getMinutes() / 60, j = d.getDay();
    const moment = h < 5 ? "nuit" : h < 8 ? "aube" : h < 12 ? "matin" : h < 14 ? "midi" : h < 18 ? "apres-midi" : h < 21.5 ? "soiree" : "nuit";
    const racine = document.documentElement;
    if (racine.dataset.cxMoment !== moment) racine.dataset.cxMoment = moment;
    const jour = j === 0 || j === 6 ? "weekend" : "semaine";
    if (racine.dataset.cxJour !== jour) racine.dataset.cxJour = jour;
  }
  let pouls = 0;
  function battement() {           // une onde douce sur l'accueil quand quelque chose arrive
    const u = ul(); if (!u || document.hidden) return;
    u.classList.remove("cx-pouls"); void u.offsetWidth; u.classList.add("cx-pouls");
    clearTimeout(pouls); pouls = setTimeout(() => u.classList.remove("cx-pouls"), 1400);
  }

  /* ---------- 5. Boucle légère ---------- */
  function cycle(force) {
    if (!autoActif || document.hidden || document.body.dataset.vue !== "accueil") return;
    const i = indices(), s = composer(i);
    const cle = s.situation + "|" + s.blocs.map(b => b.id + b.role[0] + b.taille[0]).join(",");
    if (!force && cle === dernierCle) { majMedia(); return; }
    dernierCle = cle;
    appliquer(s);
  }

  /* cartes repliées : un toucher les ouvre, un second sur le titre les referme */
  document.addEventListener("click", ev => {
    const e = ev.target.closest && ev.target.closest(".cx-bloc.cx-carte");
    if (!e || !e.closest("#vue-accueil")) return;
    if (e.classList.contains("cx-replie")) {
      ev.preventDefault(); ev.stopPropagation();
      { const idh = Object.keys(BLOCS).find(k => e.matches(BLOCS[k].sel)); if (idh) noter("bloc:" + idh); }
      e.classList.remove("cx-replie"); e.classList.add("cx-ouvert-manuel");
      const u = ul(), id = Object.keys(BLOCS).find(k => e.matches(BLOCS[k].sel)), lie = id && BLOCS[id].lie && u.querySelector(BLOCS[id].lie);
      if (lie) { lie.classList.remove("cx-cache-lie"); setTimeout(() => window.dispatchEvent(new Event("resize")), 340); }
    } else if (ev.target.closest(".cx-replier")) {
      ev.preventDefault(); ev.stopPropagation();
      e.classList.remove("cx-ouvert-manuel"); e.classList.add("cx-replie");
      const u = ul(), id = Object.keys(BLOCS).find(k => e.matches(BLOCS[k].sel)), lie = id && BLOCS[id].lie && u.querySelector(BLOCS[id].lie);
      if (lie) lie.classList.add("cx-cache-lie");
    }
  }, true);

  function suivreEspaces(k) {           // la messagerie ouverte compte aussi comme habitude
    const es = A.espaces;
    if (!es || !es.ouvrir) return k < 120 && setTimeout(() => suivreEspaces(k + 1), 250);
    if (es.ouvrir.__cxh) return;
    const o = es.ouvrir;
    es.ouvrir = function (app) { if (app && app !== "flux") noter("app:" + app); return o.apply(this, arguments); };
    ["__sx", "__mx"].forEach(f => { if (o[f]) es.ouvrir[f] = o[f]; });
    es.ouvrir.__cxh = 1;
  }
  function majHabitudeApp() {             // le raccourci de la messagerie habituelle à ce moment est mis en avant
    const a = prefere("app:");
    if (a) document.body.dataset.cxHabitudeApp = a; else delete document.body.dataset.cxHabitudeApp;
  }

  function brancher() {
    const u = ul();
    if (!u) return setTimeout(brancher, 400);
    if (!document.getElementById("cx-raison")) {
      const r = document.createElement("p");
      r.id = "cx-raison"; r.className = "cx-raison"; r.setAttribute("aria-live", "polite");
      u.appendChild(r);
    }
    rythme();
    suivreEspaces(0);
    majHabitudeApp();
    cycle(true);
    setInterval(() => { rythme(); majHabitudeApp(); cycle(false); }, 30e3);
    A.sur && A.sur("notif-arrivee", battement);
    ["notif-arrivee", "vue", "directs", "etat-astra", "interface-demande"].forEach(n => A.sur && A.sur(n, () => setTimeout(() => cycle(false), 120)));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) cycle(false); });
    setInterval(() => { if (!document.hidden) { majMedia(); assurerReplier(); } }, 5e3);
  }
  (function attendre(n) { if (A.etat && A.app && document.body.dataset.vue) brancher(); else if (n < 200) setTimeout(() => attendre(n + 1), 250); })(0);

  A.interface = {
    indices, composer, valider,
    schema: () => dernierSchema && JSON.parse(JSON.stringify(dernierSchema)),
    appliquer: s => { autoActif = false; return appliquer(s, "votre choix"); },
    auto: v => { autoActif = v !== false; dernierCle = ""; cycle(true); return autoActif; },
    blocs: () => Object.keys(BLOCS),
    rythme, battement, habitudes, noter,
  };
})();
