/* Astra 5.05 · Astra ↔ Astra
 * Deux launchers jumelés échangent messages écrits, messages vocaux, position en direct et état (batterie, activité),
 * au travers d'une base Firebase Realtime Database (API REST + flux en direct).
 * - Jumelage par un code partagé une fois (ex. ASTRA-7K4M-Q9TX). Le code donne le canal et la clé de chiffrement :
 *   tout est chiffré sur le téléphone (AES-GCM), Firebase ne voit que des données illisibles.
 * - La position n'est partagée que si chacun l'active, et s'arrête quand on veut.
 * - Branché sur Astra : « dis à Léa que… », « envoie un vocal à Léa », « où est Léa », « partage ma position », « ouvre Astra à Astra ». */
(function () {
  "use strict";
  const A = window.A;
  if (!A) return;

  /* ------------------------------------------------------------------ état et outils */
  const E = () => (A.etat && (A.etat.astraLien = A.etat.astraLien || {})) || {};
  const sauver = () => { try { A.sauver && A.sauver(); } catch (e) {} };
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  const ilya = t => { const s = Math.round((Date.now() - t) / 1000); return s < 45 ? "à l’instant" : s < 3600 ? "il y a " + Math.round(s / 60) + " min" : s < 86400 ? "il y a " + Math.round(s / 3600) + " h" : "le " + new Date(t).toLocaleDateString("fr-FR"); };
  const natif = () => window.AuralisAndroid || null;
  const dire = t => { try { A.cerveau && A.cerveau.dire && A.cerveau.dire(t); } catch (e) {} };
  const ALPHA = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  function codeNeuf() { const r = crypto.getRandomValues(new Uint8Array(8)); let c = ""; r.forEach((x, i) => { c += ALPHA[x % ALPHA.length]; if (i === 3) c += "-"; }); return "ASTRA-" + c; }
  const normCode = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^ASTRA/, "");
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const deb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  /* ------------------------------------------------------------------ chiffrement (clé tirée du code) */
  let cle = null;
  async function preparerCle(code) {
    const n = normCode(code), enc = new TextEncoder();
    const empreinte = await crypto.subtle.digest("SHA-256", enc.encode("astra-canal:" + n));
    const canal = Array.from(new Uint8Array(empreinte)).map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 40);
    const base = await crypto.subtle.importKey("raw", enc.encode(n), "PBKDF2", false, ["deriveKey"]);
    cle = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: enc.encode("astra-lien-5.05"), iterations: 120000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    return canal;
  }
  async function chiffrer(obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cle, new TextEncoder().encode(JSON.stringify(obj)));
    return { iv: b64(iv), c: b64(c) };
  }
  async function dechiffrer(p) {
    try { const d = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(p.iv) }, cle, deb64(p.c)); return JSON.parse(new TextDecoder().decode(d)); }
    catch (e) { return null; }
  }

  /* ------------------------------------------------------------------ Firebase (REST + flux) */
  const base = () => String(E().db || "").replace(/\/+$/, "");
  const chemin = p => base() + "/astra/" + E().canal + (p ? "/" + p : "") + ".json";
  async function fb(methode, p, corps) {
    const r = await fetch(chemin(p), { method: methode, headers: { "Content-Type": "application/json" }, body: corps === undefined ? undefined : JSON.stringify(corps) });
    if (!r.ok) throw new Error("Firebase " + r.status);
    return r.json();
  }
  let flux = null, fluxEtat = null, relance = 0;
  const messages = new Map();   // id -> message déchiffré
  const autre = { etat: null, positions: [] };

  function ecouter() {
    fermerFlux();
    if (!E().db || !E().canal || !cle) return;
    try {
      flux = new EventSource(chemin("m") + "?orderBy=%22$key%22&limitToLast=80");
      const surMsg = async ev => {
        const d = JSON.parse(ev.data || "null"); if (!d) return;
        const lot = d.path === "/" ? (d.data || {}) : { [d.path.replace(/^\//, "")]: d.data };
        for (const [id, p] of Object.entries(lot)) { if (!p || messages.has(id)) continue; const m = await dechiffrer(p); if (m) recevoir(id, m); }
        rendreFil();
      };
      flux.addEventListener("put", surMsg); flux.addEventListener("patch", surMsg);
      flux.onerror = () => { E().enLigne = false; majEtat(); };
      flux.onopen = () => { relance = 0; };
      fluxEtat = new EventSource(chemin("etat"));
      const surEtat = async ev => {
        const d = JSON.parse(ev.data || "null"); if (!d) return;
        const lot = d.path === "/" ? (d.data || {}) : { [d.path.replace(/^\//, "").split("/")[0]]: d.data };
        for (const [qui, p] of Object.entries(lot)) {
          if (qui === E().moi.id || !p) continue;
          const s = await dechiffrer(p); if (!s) continue;
          autre.etat = s; E().autreNom = s.nom || E().autreNom; E().autreVu = s.t;
          if (s.pos && (!autre.positions.length || autre.positions[autre.positions.length - 1].t !== s.pos.t)) { autre.positions.push(s.pos); if (autre.positions.length > 120) autre.positions.shift(); }
        }
        majEtat(); dessinerCarte();
      };
      fluxEtat.addEventListener("put", surEtat); fluxEtat.addEventListener("patch", surEtat);
    } catch (e) {}
  }
  function fermerFlux() { try { flux && flux.close(); fluxEtat && fluxEtat.close(); } catch (e) {} flux = fluxEtat = null; }

  /* ------------------------------------------------------------------ messages */
  function recevoir(id, m) {
    // un message reçu n'est accepté que s'il a la bonne forme (sécurité : rien d'autre n'est affiché)
    if (!m || typeof m !== "object" || !/^(texte|vocal|ping)$/.test(m.type) || typeof m.t !== "number" || typeof m.de !== "string"
      || (m.texte != null && typeof m.texte !== "string") || (m.duree != null && typeof m.duree !== "number")) return;
    messages.set(id, m);
    const deMoi = m.de === E().moi.id;
    if (!deMoi && !m.lu && m.t > (E().vuJusqua || 0)) {
      E().nonLus = (E().nonLus || 0) + 1;
      if (Date.now() - m.t < 120000) annoncer(m);
    }
  }
  function annoncer(m) {
    const nom = E().autreNom || "votre proche";
    try { A.haptique && A.haptique("succes"); } catch (e) {}
    if (m.type === "vocal") { dire("Message vocal de " + nom + "."); if (m.texte && !m.audio) setTimeout(() => lireAVoixHaute(m), 1200); else if (m.audio) setTimeout(() => jouerAudio(m.audio), 1200); }
    else if (m.type === "texte") dire("Message de " + nom + " : " + m.texte);
    else if (m.type === "ping") dire(nom + " pense à vous.");
    majBadge();
  }
  async function envoyer(type, contenu) {
    if (!pret()) { ouvrir(); return false; }
    const m = Object.assign({ type, de: E().moi.id, nom: E().moi.nom, t: Date.now() }, contenu);
    try {
      const r = await fb("POST", "m", await chiffrer(m));
      messages.set(r.name, m); rendreFil(); nettoyer();
      return true;
    } catch (e) { dire("Le message n’est pas parti : vérifiez la connexion."); return false; }
  }
  // on garde 300 messages au plus dans Firebase (les plus anciens sont effacés)
  let dernierNettoyage = 0;
  async function nettoyer() {
    if (Date.now() - dernierNettoyage < 3600e3 || messages.size < 320) return;
    dernierNettoyage = Date.now();
    const ids = [...messages.keys()].sort().slice(0, messages.size - 300);
    const lot = {}; ids.forEach(i => { lot[i] = null; messages.delete(i); });
    try { await fb("PATCH", "m", lot); } catch (e) {}
  }

  /* ------------------------------------------------------------------ vocal : enregistrement réel, sinon dictée lue par Astra */
  let enreg = null, morceaux = [], debutEnreg = 0;
  async function vocalDebut() {
    if (enreg) return;
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "";
      enreg = new MediaRecorder(flux, type ? { mimeType: type, audioBitsPerSecond: 24000 } : undefined);
      morceaux = []; debutEnreg = Date.now();
      enreg.ondataavailable = e => e.data && e.data.size && morceaux.push(e.data);
      enreg.onstop = async () => {
        flux.getTracks().forEach(t => t.stop());
        const duree = Date.now() - debutEnreg, blob = new Blob(morceaux, { type: enreg.mimeType || "audio/webm" }); enreg = null; majMicro();
        if (duree < 600 || blob.size > 900000) return;
        const audio = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
        envoyer("vocal", { audio, duree: Math.round(duree / 1000) });
      };
      enreg.start(); majMicro();
      setTimeout(() => enreg && enreg.state === "recording" && enreg.stop(), 60000);
    } catch (e) { enreg = null; vocalDictee(); }
  }
  function vocalFin() { if (enreg && enreg.state === "recording") enreg.stop(); }
  function vocalDictee() {
    // le micro du WebView est refusé : Astra écoute, écrit, et l'Astra d'en face le lira à voix haute
    if (!A.voix || !A.voix.ecouter) { dire("Le micro n’est pas disponible."); return; }
    dire("Je vous écoute.");
    setTimeout(() => A.voix.ecouter(t => { if (t && t.trim()) envoyer("vocal", { texte: t.trim() }); }), 900);
  }
  function jouerAudio(src) { try { const a = new Audio(src); a.play().catch(() => {}); } catch (e) {} }
  function lireAVoixHaute(m) { try { A.voix && A.voix.dire ? A.voix.dire(m.texte) : dire(m.texte); } catch (e) {} }

  /* ------------------------------------------------------------------ position et état (flux de données) */
  let minuteurEtat = 0, montre = null, maPos = null;
  function maPosition() {
    const g = A.geo && A.geo.position;
    if (g && g.lat != null && Date.now() - (g.t || 0) < 120000) return { lat: g.lat, lon: g.lon, v: g.vitesse || 0, t: g.t || Date.now(), p: g.precision || 0, alt: g.altitude != null ? g.altitude : null, cap: g.cap != null ? g.cap : null };
    return maPos;
  }
  function suivrePosition(oui) {
    if (montre != null) { try { navigator.geolocation.clearWatch(montre); } catch (e) {} montre = null; }
    if (!oui || !navigator.geolocation) return;
    montre = navigator.geolocation.watchPosition(p => { maPos = { lat: p.coords.latitude, lon: p.coords.longitude, v: p.coords.speed || 0, t: Date.now(), p: p.coords.accuracy || 0, alt: p.coords.altitude, cap: p.coords.heading }; dessinerCarte(); },
      () => {}, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
  }
  function infosAppareil() {
    let bat = null, charge = false;
    try { const t = A.tableau && A.tableau.appareil; if (t) { bat = t.batterie != null ? t.batterie : t.niveau; charge = !!t.charge; } } catch (e) {}
    const v = (maPosition() || {}).v || 0;
    const activite = v > 5 ? "en voiture" : v > 0.7 ? "à pied" : (A.radio && A.radio.joue) || (A.musique && A.musique.joue) ? "écoute de la musique" : "au calme";
    return { bat, charge, activite };
  }
  async function publierEtat() {
    if (!pret()) return;
    const s = Object.assign({ nom: E().moi.nom, t: Date.now() }, infosAppareil());
    if (E().partage && (!E().partageFin || Date.now() < E().partageFin)) { const p = maPosition(); if (p) s.pos = p; }
    else if (E().partage) { E().partage = false; E().partageFin = 0; sauver(); suivrePosition(false); majEtat(); }
    try { await fb("PUT", "etat/" + E().moi.id, await chiffrer(s)); E().enLigne = true; } catch (e) { E().enLigne = false; }
    majEtat();
  }
  function rythme() {
    clearInterval(minuteurEtat);
    if (!pret()) return;
    // toutes les 10 s quand la fenêtre est ouverte ou la position partagée, sinon toutes les 2 min (économie de batterie)
    const vite = (fen && !fen.classList.contains("cache")) || E().partage;
    minuteurEtat = setInterval(publierEtat, vite ? 10000 : 120000);
    publierEtat();
  }
  function partager(oui, heures) {
    E().partage = !!oui; E().partageFin = oui ? Date.now() + (heures || 2) * 3600e3 : 0; sauver();
    suivrePosition(oui); rythme(); majEtat();
    return oui ? "Je partage votre position avec " + (E().autreNom || "votre proche") + " pendant " + (heures || 2) + " h." : "Partage de position arrêté.";
  }

  /* ------------------------------------------------------------------ jumelage */
  const pret = () => !!(E().db && E().canal && cle && E().moi);
  async function jumeler(code, db, nom) {
    if (db) E().db = String(db).trim();
    if (!/^https:\/\/[a-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)\/?$/i.test(base() + "/") && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base())) throw new Error("Adresse Firebase invalide");
    if (normCode(code).length < 8) throw new Error("Code incomplet");
    E().code = code.toUpperCase().trim();
    E().canal = await preparerCle(E().code);
    E().moi = E().moi || { id: Array.from(crypto.getRandomValues(new Uint8Array(6))).map(x => x.toString(16).padStart(2, "0")).join("") };
    E().moi.nom = (nom || E().moi.nom || (A.etat.profil && A.etat.profil.prenom) || "Moi").trim().slice(0, 30);
    sauver(); messages.clear(); ecouter(); rythme(); rendre();
    return true;
  }
  function dejumeler() { fermerFlux(); clearInterval(minuteurEtat); suivrePosition(false); const db = E().db; A.etat.astraLien = { db }; cle = null; messages.clear(); autre.etat = null; autre.positions = []; sauver(); rendre(); }

  /* ------------------------------------------------------------------ fenêtre dédiée */
  let fen = null;
  function ouvrir() {
    if (!fen) {
      fen = document.createElement("div"); fen.id = "astra-lien"; fen.className = "cache al-fen";
      (document.getElementById("app") || document.body).appendChild(fen);
      fen.addEventListener("click", clic); fen.addEventListener("submit", soumettre);
      fen.addEventListener("pointerdown", e => { if (e.target.closest("[data-al-micro]")) { e.preventDefault(); vocalDebut(); } });
      ["pointerup", "pointercancel", "pointerleave"].forEach(t => fen.addEventListener(t, e => { if (e.target.closest && e.target.closest("[data-al-micro]")) vocalFin(); }));
    }
    fen.classList.remove("cache"); setTimeout(relancerCarte, 30); E().vuJusqua = Date.now(); E().nonLus = 0; sauver(); majBadge();
    if (pret()) suivrePosition(true);   // votre position sert à la distance, sans être partagée si le partage est coupé
    rendre(); rythme();
  }
  function fermer() { if (fen) fen.classList.add("cache"); if (!E().partage) suivrePosition(false); rythme(); }

  function rendre() {
    if (!fen) return;
    const e = E();
    if (!pret()) { fen.innerHTML = vueJumelage(); return; }
    const nom = h(e.autreNom || "En attente de l’autre Astra");
    fen.innerHTML =
      '<div class="al-feuille"><header class="al-tete">' +
        '<div class="al-duo" aria-hidden="true"><span class="orbe al-o1"><i></i><i></i><i></i></span><span class="al-lien"><i></i><i></i><i></i></span><span class="orbe al-o2"><i></i><i></i><i></i></span></div>' +
        '<div class="al-qui"><small>ASTRA ↔ ASTRA</small><b class="al-nom">' + nom + '</b><span class="al-statut"></span></div>' +
        '<button type="button" class="al-x" data-al="fermer" aria-label="Fermer">✕</button></header>' +
      '<div class="al-corps">' +
        '<section class="al-carte-bloc"><div class="al-carte-tete"><b>Position en direct</b><span class="al-vues" role="tablist"><button type="button" data-al-vue="radar">Radar</button><button type="button" data-al-vue="carte">Carte</button></span><span class="al-dist"></span></div>' +
          '<canvas class="al-carte" aria-label="Mini-carte des deux positions"></canvas>' +
          '<div class="al-carte-pied"><span class="al-maj"></span><button type="button" class="al-partage" data-al="partage"></button></div></section>' +
        '<section class="al-pos"><div><small>DIRECTION</small><b class="al-p-dir">—</b></div><div><small>À PIED</small><b class="al-p-pied">—</b></div><div><small>EN VOITURE</small><b class="al-p-auto">—</b></div>' +
          '<div><small>PRÉCISION</small><b class="al-p-prec">—</b></div><div><small>ALTITUDE</small><b class="al-p-alt">—</b></div><div><small>COORDONNÉES</small><b class="al-p-gps">—</b></div></section>' +
        '<section class="al-flux"><div class="al-donnee"><small>EN LIGNE</small><b class="al-d-ligne">—</b></div><div class="al-donnee"><small>BATTERIE</small><b class="al-d-bat">—</b></div>' +
          '<div class="al-donnee"><small>ACTIVITÉ</small><b class="al-d-act">—</b></div><div class="al-donnee"><small>VITESSE</small><b class="al-d-vit">—</b></div></section>' +
        '<section class="al-fil" aria-live="polite"></section>' +
      '</div>' +
      '<form class="al-ecrire"><button type="button" class="al-ping" data-al="ping" aria-label="Envoyer une pensée">✦</button>' +
        '<input class="al-champ" name="t" autocomplete="off" placeholder="Message pour ' + h(e.autreNom || "l’autre Astra") + '…" aria-label="Message">' +
        '<button type="button" class="al-micro" data-al-micro="1" aria-label="Maintenir pour un message vocal">🎙</button>' +
        '<button type="submit" class="al-envoi" aria-label="Envoyer">➤</button></form>' +
      '<p class="al-pied">Code ' + h(e.code) + ' · chiffré de bout en bout · <button type="button" data-al="code">montrer le code</button> · <button type="button" data-al="delier">délier</button></p></div>';
    majEtat(); rendreFil(); majVues(); requestAnimationFrame(dessinerCarte);
  }
  function vueJumelage() {
    const e = E(), code = e.codePropose || (e.codePropose = codeNeuf());
    sauver();
    return '<div class="al-feuille"><header class="al-tete"><div class="al-duo" aria-hidden="true"><span class="orbe al-o1"><i></i><i></i><i></i></span><span class="al-lien eteint"><i></i><i></i><i></i></span><span class="orbe al-o2"><i></i><i></i><i></i></span></div>' +
      '<div class="al-qui"><small>ASTRA ↔ ASTRA</small><b class="al-nom">Relier deux Astra</b><span class="al-statut">Messages, vocaux et position en direct, chiffrés</span></div>' +
      '<button type="button" class="al-x" data-al="fermer" aria-label="Fermer">✕</button></header>' +
      '<form class="al-corps al-jumelage" data-al-form="jumeler">' +
        '<section class="al-etape"><b>1 · Votre base Firebase</b><small>Une seule fois : l’adresse de votre Realtime Database (voir la notice).</small>' +
          '<input name="db" class="al-champ" inputmode="url" placeholder="https://mon-projet-default-rtdb.europe-west1.firebasedatabase.app" value="' + h(e.db || "") + '"></section>' +
        '<section class="al-etape"><b>2 · Votre prénom</b><input name="nom" class="al-champ" placeholder="Prénom affiché chez l’autre" value="' + h((e.moi && e.moi.nom) || (A.etat.profil && A.etat.profil.prenom) || "") + '"></section>' +
        '<section class="al-etape"><b>3 · Le code commun</b><small>Donnez ce code à l’autre personne, ou tapez le sien. Il sert aussi de clé de chiffrement.</small>' +
          '<div class="al-code">' + h(code) + '</div><input name="code" class="al-champ" placeholder="…ou le code reçu : ASTRA-XXXX-XXXX"></section>' +
        '<p class="al-erreur" role="alert"></p><button type="submit" class="al-relier">Relier les deux Astra</button></form></div>';
  }
  function majEtat() {
    if (!fen || !pret()) return;
    const e = E(), s = autre.etat, q = sel => fen.querySelector(sel);
    const enLigne = s && Date.now() - s.t < 150000;
    const nomEl = q(".al-nom"); if (nomEl && e.autreNom && nomEl.textContent !== e.autreNom) nomEl.textContent = e.autreNom;
    const ch = q(".al-ecrire .al-champ"); if (ch && e.autreNom) ch.placeholder = "Message pour " + e.autreNom + "…";
    const st = q(".al-statut"); if (st) st.textContent = !s ? "Pas encore de nouvelles" : enLigne ? "En ligne · " + (s.activite || "") : "Vu " + ilya(s.t);
    fen.classList.toggle("en-ligne", !!enLigne);
    const t = (c, v) => { const x = q(c); if (x) x.textContent = v; };
    t(".al-d-ligne", !s ? "—" : enLigne ? "oui" : ilya(s.t));
    t(".al-d-bat", s && s.bat != null ? Math.round(s.bat) + " %" + (s.charge ? " ⚡" : "") : "—");
    t(".al-d-act", s ? s.activite || "—" : "—");
    const p = s && s.pos; t(".al-d-vit", p ? Math.round((p.v || 0) * 3.6) + " km/h" : "—");
    const b = q(".al-partage"); if (b) { b.textContent = e.partage ? "Arrêter le partage" : "Partager ma position"; b.classList.toggle("on", !!e.partage); }
    const moi = maPosition();
    if (p) {
      t(".al-p-prec", p.p ? "± " + Math.round(p.p) + " m" : "—");
      t(".al-p-alt", p.alt != null ? Math.round(p.alt) + " m" : "—");
      t(".al-p-gps", p.lat.toFixed(4) + ", " + p.lon.toFixed(4));
      if (moi) {
        const R = 6371000, la1 = moi.lat * Math.PI / 180, la2 = p.lat * Math.PI / 180, dl = (p.lon - moi.lon) * Math.PI / 180;
        const d = 2 * R * Math.asin(Math.sqrt(Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dl / 2) ** 2));
        const cap = (Math.atan2(Math.sin(dl) * Math.cos(la2), Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dl)) * 180 / Math.PI + 360) % 360;
        const DIR = ["nord", "nord-est", "est", "sud-est", "sud", "sud-ouest", "ouest", "nord-ouest"];
        const duree = (m, kmh) => { const mn = Math.round(m * 1.3 / (kmh / 3.6) / 60); return mn < 1 ? "< 1 min" : mn < 60 ? mn + " min" : Math.floor(mn / 60) + " h " + String(mn % 60).padStart(2, "0"); };
        t(".al-p-dir", DIR[Math.round(cap / 45) % 8] + " · " + Math.round(cap) + "°");
        t(".al-p-pied", duree(d, 5)); t(".al-p-auto", duree(d, d < 5000 ? 25 : 60));
      } else { t(".al-p-dir", "activez votre position"); }
    }
    t(".al-maj", p ? "Position " + ilya(p.t) + (e.partage ? " · vous partagez" : "") : e.partage ? "Vous partagez votre position" : "Position non partagée par " + (e.autreNom || "l’autre"));
  }
  function rendreFil() {
    if (!fen) return; const f = fen.querySelector(".al-fil"); if (!f) return;
    const l = [...messages.entries()].sort((a, b) => a[1].t - b[1].t).slice(-80);
    if (!l.length) { f.innerHTML = '<p class="al-vide">Écrivez, envoyez un vocal (maintenez 🎙) ou une pensée ✦.</p>'; return; }
    let jour = "";
    f.innerHTML = l.map(([id, m]) => {
      const j = new Date(m.t).toDateString(), sep = j !== jour ? '<p class="al-jour">' + (j === new Date().toDateString() ? "Aujourd’hui" : new Date(m.t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })) + "</p>" : ""; jour = j;
      const moi = m.de === E().moi.id;
      let corps = "";
      if (m.type === "texte") corps = h(m.texte);
      else if (m.type === "ping") corps = '<span class="al-pense">✦ pense à ' + (moi ? h(E().autreNom || "l’autre") : "vous") + "</span>";
      else if (m.type === "vocal") corps = '<button type="button" class="al-lire" data-al-lire="' + h(id) + '"><i></i><span class="al-onde"></span><em>' + (Number(m.duree) > 0 ? Math.round(Number(m.duree)) + " s" : "vocal") + "</em></button>" + (m.texte ? '<span class="al-transcrit">« ' + h(m.texte) + " »</span>" : "");
      return sep + '<div class="al-msg' + (moi ? " moi" : "") + '"><p>' + corps + "<small>" + hm(m.t) + "</small></p></div>";
    }).join("");
    const corps = fen.querySelector(".al-corps"), n = l.length;
    if (corps && f.__n != null && n > f.__n && corps.scrollHeight - corps.scrollTop - corps.clientHeight < 220) corps.scrollTo({ top: corps.scrollHeight, behavior: "smooth" });
    f.__n = n;
  }

  /* mini-carte 2D : moi au centre, l'autre et sa trace, échelle automatique, nord en haut */
  function majVues() { if (!fen) return; const m = E().vueCarte || "radar"; fen.querySelectorAll("[data-al-vue]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.alVue === m))); const k = fen.querySelector(".al-carte"); if (k) k.classList.toggle("plan", m === "carte"); }

  /* carte 2D : tuiles OpenStreetMap, cadrage automatique sur les deux positions et la trace */
  const tuiles = new Map();
  function tuileCarte(z, x, y) {
    const n = 1 << z; x = ((x % n) + n) % n; const k = z + "/" + x + "/" + y;
    let i = tuiles.get(k);
    if (!i) { i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => dessinerCarte(); i.onerror = () => { i.echec = true; }; i.src = "https://tile.openstreetmap.org/" + k + ".png"; tuiles.set(k, i); if (tuiles.size > 200) tuiles.delete(tuiles.keys().next().value); }
    return i;
  }
  const mercator = (lat, lon, z) => { const s = 256 * (1 << z), r = lat * Math.PI / 180; return { x: (lon + 180) / 360 * s, y: (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * s }; };
  function dessinerPlan(c, w, H) {
    const moi = maPosition(), pts = autre.positions.slice(-40), lui = pts[pts.length - 1];
    const tous = [moi, ...pts].filter(Boolean); if (!tous.length) return false;
    let z = 18;
    for (; z > 3; z--) { const p = tous.map(q => mercator(q.lat, q.lon, z)), dx = Math.max(...p.map(q => q.x)) - Math.min(...p.map(q => q.x)), dy = Math.max(...p.map(q => q.y)) - Math.min(...p.map(q => q.y)); if (dx < w * 0.7 && dy < H * 0.7) break; }
    const p = tous.map(q => mercator(q.lat, q.lon, z)), cx = (Math.max(...p.map(q => q.x)) + Math.min(...p.map(q => q.x))) / 2, cy = (Math.max(...p.map(q => q.y)) + Math.min(...p.map(q => q.y))) / 2;
    const ox = cx - w / 2, oy = cy - H / 2;
    c.save(); c.beginPath(); c.roundRect ? c.roundRect(0, 0, w, H, 18) : c.rect(0, 0, w, H); c.clip();
    c.fillStyle = "#eef1f6"; c.fillRect(0, 0, w, H);
    for (let tx = Math.floor(ox / 256); tx <= Math.floor((ox + w) / 256); tx++) for (let ty = Math.floor(oy / 256); ty <= Math.floor((oy + H) / 256); ty++) {
      const i = tuileCarte(z, tx, ty); if (i.complete && !i.echec && i.naturalWidth) c.drawImage(i, tx * 256 - ox, ty * 256 - oy);
    }
    c.fillStyle = "rgba(238,241,248,.18)"; c.fillRect(0, 0, w, H);   // plan un peu adouci, dans le thème
    const P = q => { const m = mercator(q.lat, q.lon, z); return [m.x - ox, m.y - oy]; };
    if (pts.length > 1) { c.strokeStyle = "rgba(107,90,72,.85)"; c.lineWidth = 3.5; c.lineJoin = c.lineCap = "round"; c.beginPath(); pts.forEach((q, i) => { const [x, y] = P(q); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); }
    const point = (q, couleur, nom) => { const [x, y] = P(q); c.fillStyle = couleur + "33"; c.beginPath(); c.arc(x, y, 18, 0, 7); c.fill(); c.fillStyle = couleur; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 3; c.stroke();
      if (nom) { c.font = "600 12px Inter,system-ui,sans-serif"; const l = c.measureText(nom).width + 14; c.fillStyle = "rgba(255,255,255,.95)"; c.beginPath(); c.roundRect ? c.roundRect(x - l / 2, y - 36, l, 20, 10) : c.rect(x - l / 2, y - 36, l, 20); c.fill(); c.fillStyle = "#23283a"; c.textAlign = "center"; c.fillText(nom, x, y - 22); } };
    if (moi && lui) { const [a, b] = P(moi), [d, e] = P(lui); c.setLineDash([5, 6]); c.strokeStyle = "rgba(184,137,58,.7)"; c.lineWidth = 2; c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); c.setLineDash([]); }
    if (lui) point(lui, "#6b5a48", String(E().autreNom || "").slice(0, 16));
    if (moi) point(moi, "#b8893a", "Vous");
    c.fillStyle = "rgba(35,40,58,.55)"; c.font = "500 9.5px Inter,system-ui,sans-serif"; c.textAlign = "right"; c.fillText("© OpenStreetMap", w - 8, H - 7);
    c.restore(); return true;
  }

  function dessinerCarte() {
    if (!fen || fen.classList.contains("cache")) return;
    const k = fen.querySelector(".al-carte"); if (!k) return;
    const w = k.clientWidth, H = k.clientHeight; if (!w) return;
    const dpr = Math.min(2, devicePixelRatio || 1); if (k.width !== Math.round(w * dpr) || k.height !== Math.round(H * dpr)) { k.width = Math.round(w * dpr); k.height = Math.round(H * dpr); }
    const c = k.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, H);
    if ((E().vueCarte || "radar") === "carte") {
      const d0 = fen.querySelector(".al-dist"), moi0 = maPosition(), lui0 = autre.positions[autre.positions.length - 1];
      if (d0 && moi0 && lui0) { const m = Math.hypot((lui0.lon - moi0.lon) * Math.cos(moi0.lat * Math.PI / 180) * 111320, (lui0.lat - moi0.lat) * 110540); d0.textContent = m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(1) + " km"; }
      if (dessinerPlan(c, w, H)) return;
    }
    const cx = w / 2, cy = H / 2, R = Math.min(w, H) / 2 - 14;
    // fond : anneaux et repères
    c.strokeStyle = "rgba(184,137,58,.16)"; c.lineWidth = 1;
    for (let i = 1; i <= 4; i++) { c.beginPath(); c.arc(cx, cy, R * i / 4, 0, 7); c.stroke(); }
    c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx + R, cy); c.moveTo(cx, cy - R); c.lineTo(cx, cy + R); c.stroke();
    c.fillStyle = "rgba(60,70,110,.55)"; c.font = "600 10px Inter,system-ui,sans-serif"; c.textAlign = "center"; c.fillText("N", cx, cy - R - 3);
    // balayage radar
    const a = (Date.now() / 1600) % (Math.PI * 2), g = c.createConicGradient ? c.createConicGradient(a, cx, cy) : null;
    if (g) { g.addColorStop(0, "rgba(184,137,58,.22)"); g.addColorStop(0.12, "rgba(184,137,58,0)"); g.addColorStop(1, "rgba(184,137,58,0)"); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill(); }
    const moi = maPosition(), pts = autre.positions, lui = pts[pts.length - 1];
    const dist = (p, q) => { const r = 6371000, t1 = p.lat * Math.PI / 180, t2 = q.lat * Math.PI / 180, dl = (q.lat - p.lat) * Math.PI / 180, dn = (q.lon - p.lon) * Math.PI / 180;
      const x = Math.sin(dl / 2) ** 2 + Math.cos(t1) * Math.cos(t2) * Math.sin(dn / 2) ** 2; return 2 * r * Math.asin(Math.sqrt(x)); };
    const vers = (p, q) => ({ x: (q.lon - p.lon) * Math.cos(p.lat * Math.PI / 180) * 111320, y: (q.lat - p.lat) * 110540 });
    const d = fen.querySelector(".al-dist");
    if (moi && lui) {
      const m = dist(moi, lui); if (d) d.textContent = m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(m < 10000 ? 1 : 0) + " km";
      let echelle = Math.max(50, ...pts.slice(-40).map(p => Math.hypot(vers(moi, p).x, vers(moi, p).y))) * 1.15;
      const P = p => { const v = vers(moi, p); return [cx + v.x / echelle * R, cy - v.y / echelle * R]; };
      // trace (suivi)
      c.strokeStyle = "rgba(107,90,72,.55)"; c.lineWidth = 2; c.lineJoin = "round"; c.beginPath();
      pts.slice(-40).forEach((p, i) => { const [x, y] = P(p); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
      const [x, y] = P(lui);
      c.setLineDash([4, 5]); c.strokeStyle = "rgba(184,137,58,.5)"; c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke(); c.setLineDash([]);
      const pul = 6 + 4 * Math.abs(Math.sin(Date.now() / 500));
      c.fillStyle = "rgba(107,90,72,.18)"; c.beginPath(); c.arc(x, y, 10 + pul, 0, 7); c.fill();
      c.fillStyle = "#6b5a48"; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 2.5; c.stroke();
      c.fillStyle = "#23283a"; c.font = "600 12px Inter,system-ui,sans-serif"; c.fillText(String(E().autreNom || "").slice(0, 16), x, y - 16);
      c.fillStyle = "rgba(60,70,110,.6)"; c.font = "500 10px Inter,system-ui,sans-serif"; c.textAlign = "right"; c.fillText("rayon " + (echelle < 1000 ? Math.round(echelle) + " m" : (echelle / 1000).toFixed(1) + " km"), w - 8, H - 8); c.textAlign = "center";
    } else if (d) d.textContent = lui ? "votre position ?" : "—";
    // moi
    c.fillStyle = "rgba(184,137,58,.18)"; c.beginPath(); c.arc(cx, cy, 16, 0, 7); c.fill();
    c.fillStyle = "#b8893a"; c.beginPath(); c.arc(cx, cy, 8, 0, 7); c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 2.5; c.stroke();
  }
  let animCarte = 0;
  let dernierDessin = 0;
  // 5.07 : la carte ne s'anime que fenêtre ouverte (avant : 60 réveils par seconde en permanence → chauffe)
  function boucle(ts) { animCarte = 0; if (!fen || fen.classList.contains("cache") || document.hidden) return; animCarte = requestAnimationFrame(boucle); if (ts - dernierDessin < 66) return; dernierDessin = ts; dessinerCarte(); }
  const relancerCarte = () => { if (!animCarte && fen && !fen.classList.contains("cache") && !document.hidden) animCarte = requestAnimationFrame(boucle); };
  setInterval(relancerCarte, 800);

  /* ------------------------------------------------------------------ interactions */
  async function soumettre(ev) {
    ev.preventDefault();
    const f = ev.target;
    if (f.dataset.alForm === "jumeler") {
      const d = new FormData(f), err = f.querySelector(".al-erreur");
      const code = String(d.get("code") || "").trim() || E().codePropose;
      try { await jumeler(code, d.get("db"), d.get("nom")); dire("Les deux Astra sont reliées."); }
      catch (e) { if (err) err.textContent = e.message === "Adresse Firebase invalide" ? "L’adresse Firebase doit ressembler à https://mon-projet-default-rtdb.europe-west1.firebasedatabase.app" : e.message; }
      return;
    }
    const champ = f.querySelector(".al-champ"), t = champ && champ.value.trim();
    if (t) { champ.value = ""; envoyer("texte", { texte: t }); }
  }
  function clic(ev) {
    const v = ev.target.closest("[data-al-vue]"); if (v) { E().vueCarte = v.dataset.alVue; sauver(); majVues(); dessinerCarte(); return; }
    const b = ev.target.closest("[data-al]"), l = ev.target.closest("[data-al-lire]");
    if (l) { const m = messages.get(l.dataset.alLire); if (m) m.audio ? jouerAudio(m.audio) : lireAVoixHaute(m); return; }
    if (!b) return;
    const a = b.dataset.al;
    if (a === "fermer") fermer();
    else if (a === "partage") { const r = partager(!E().partage, 2); dire(r); }
    else if (a === "ping") envoyer("ping", {});
    else if (a === "code") { b.textContent = E().code; }
    else if (a === "delier") { if (b.dataset.sur) dejumeler(); else { b.dataset.sur = "1"; b.textContent = "toucher encore pour délier"; } }
  }
  function majMicro() { if (!fen) return; const m = fen.querySelector(".al-micro"); if (m) m.classList.toggle("enreg", !!enreg); }

  /* icône dédiée : deux Astra entrelacées et l'étincelle du lien, sur un dégradé bleu → violet → cyan */
  const ICONE = '<svg class="al-icone" viewBox="0 0 64 64" aria-hidden="true"><defs>' +
    '<linearGradient id="al-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b8893a"/><stop offset=".55" stop-color="#6b5a48"/><stop offset="1" stop-color="#e2c27c"/></linearGradient>' +
    '<radialGradient id="al-o" cx=".38" cy=".32" r=".7"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#dfe6ff"/><stop offset="1" stop-color="#e2c992" stop-opacity=".25"/></radialGradient></defs>' +
    '<rect x="2" y="2" width="60" height="60" rx="18" fill="url(#al-g)"/><rect x="2.5" y="2.5" width="59" height="29" rx="17" fill="#fff" opacity=".14"/>' +
    '<circle cx="24" cy="34" r="12" fill="url(#al-o)" stroke="#fff" stroke-opacity=".9" stroke-width="2"/><circle cx="40" cy="30" r="12" fill="none" stroke="#fff" stroke-width="2.6"/>' +
    '<circle cx="40" cy="30" r="5" fill="#fff"/><path d="M32 13l1.6 4.4L38 19l-4.4 1.6L32 25l-1.6-4.4L26 19l4.4-1.6z" fill="#fff"/></svg>';
  /* ------------------------------------------------------------------ tuile sur l'accueil et pastille */
  function tuile() {
    const u = document.querySelector("#vue-accueil .ul"); if (!u) return;
    let t = document.getElementById("al-tuile");
    if (!t) {
      t = document.createElement("button"); t.type = "button"; t.id = "al-tuile"; t.className = "al-tuile";
      t.addEventListener("click", ouvrir); u.appendChild(t);
    }
    t.style.order = "26";
    const e = E(), s = autre.etat, enLigne = s && Date.now() - s.t < 150000;
    let distance = ""; const p = s && s.pos, moi = maPosition();
    if (p && moi) { const dx = (p.lon - moi.lon) * Math.cos(moi.lat * Math.PI / 180) * 111320, dy = (p.lat - moi.lat) * 110540, m = Math.hypot(dx, dy); distance = " · à " + (m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(1).replace(".", ",") + " km"); }
    const html = ICONE + '<span class="al-tt"><small>ASTRA ↔ ASTRA</small><b>' +
      h(pret() ? (e.autreNom || "Relié") : "Relier deux Astra") + "</b><em>" + h(!pret() ? "Messages et position en direct" : e.nonLus ? e.nonLus + " nouveau" + (e.nonLus > 1 ? "x" : "") + " message" + (e.nonLus > 1 ? "s" : "") + distance : enLigne ? "En ligne" + (s.activite ? " · " + s.activite : "") + distance : s ? "Vu " + ilya(s.t) + distance : "En attente") + "</em></span>" +
      (e.nonLus ? '<u class="al-badge">' + e.nonLus + "</u>" : "");
    if (t.__html !== html) { t.innerHTML = html; t.__html = html; }
    t.classList.toggle("en-ligne", !!enLigne);
  }
  function majBadge() { try { tuile(); } catch (e) {} }

  /* ------------------------------------------------------------------ Astra comprend */
  (function brancher(n) {
    const c = A.cerveau;
    if (!c || !c.repondre) { if (n < 160) setTimeout(() => brancher(n + 1), 250); return; }
    if (c.repondre.__al) return;
    const r0 = c.repondre;
    c.repondre = function (texte) {
      const brut = String(texte || ""), t = (A.fold ? A.fold(brut) : brut.toLowerCase()).trim(), nom = A.fold ? A.fold(E().autreNom || "") : (E().autreNom || "").toLowerCase();
      const rep = x => { dire(x); return Promise.resolve(x); };
      if (/^(ouvre|lance|affiche)( l| le| la)? ?astra (a|vers|et) astra$|^astra a astra$/.test(t)) { ouvrir(); return rep("Voici Astra à Astra."); }
      if (nom && pret()) {
        const m1 = new RegExp("^(?:dis|ecris|envoie un message) a " + nom + " (?:que |qu )?(.+)$").exec(t);
        if (m1) { const mo = /\bqu(?:e\s+|[’']\s*)(.+)$/i.exec(brut) || /^\S+\s+(?:à|a)\s+\S+\s+(.+)$/i.exec(brut); const txt = mo ? mo[1].trim() : m1[1]; envoyer("texte", { texte: txt.charAt(0).toUpperCase() + txt.slice(1) }); return rep("C’est envoyé à " + E().autreNom + "."); }
        if (new RegExp("^envoie un (?:vocal|message vocal) a " + nom + "$").test(t)) { vocalDictee(); return Promise.resolve(""); }
        if (new RegExp("^(?:ou est|ou se trouve|localise) " + nom + "$").test(t)) {
          ouvrir(); const s = autre.etat, p = s && s.pos, moi = maPosition();
          if (!p) return rep(E().autreNom + " ne partage pas sa position en ce moment.");
          if (!moi) return rep(E().autreNom + " partage sa position : je l’affiche sur la carte.");
          const R = 6371000, d = 2 * R * Math.asin(Math.sqrt(Math.sin((p.lat - moi.lat) * Math.PI / 360) ** 2 + Math.cos(moi.lat * Math.PI / 180) * Math.cos(p.lat * Math.PI / 180) * Math.sin((p.lon - moi.lon) * Math.PI / 360) ** 2));
          return rep(E().autreNom + " est à " + (d < 1000 ? Math.round(d) + " mètres" : (d / 1000).toFixed(1).replace(".", ",") + " kilomètres") + ", " + (s.activite || "") + ", " + ilya(p.t) + ".");
        }
        if (/^(partage|envoie) ma position/.test(t)) return rep(partager(true, /(\d+) ?h/.test(t) ? +RegExp.$1 : 2));
        if (/^(arrete|stoppe|coupe) (le )?partage( de| de ma)? position/.test(t)) return rep(partager(false));
        if (new RegExp("^(?:pense a|bisou a|coucou a) " + nom + "$").test(t)) { envoyer("ping", {}); return rep("Pensée envoyée à " + E().autreNom + "."); }
      }
      return r0.apply(this, arguments);
    };
    c.repondre.__al = 1;
  })(0);

  /* ------------------------------------------------------------------ démarrage */
  async function demarrer() {
    try {
      if (E().code && E().canal && !cle) { await preparerCle(E().code); }
      if (E().partage) suivrePosition(true);
      if (pret()) { ecouter(); rythme(); }
    } catch (e) {}
    majBadge();
  }
  new MutationObserver(() => { if (!document.getElementById("al-tuile")) majBadge(); }).observe(document.body, { childList: true, subtree: true });
  setInterval(majBadge, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && pret()) { if (!flux || flux.readyState === 2) ecouter(); publierEtat(); } });
  [800, 3000].forEach(t => setTimeout(demarrer, t));

  A.astraLien = { icone: ICONE, ouvrir, fermer, envoyer: t => envoyer("texte", { texte: t }), partager, jumeler, dejumeler, pret, etat: () => ({ autre: autre.etat, positions: autre.positions.length, messages: messages.size }),
  trace: () => autre.positions.slice(-60), fil: n => [...messages.values()].sort((x, y) => x.t - y.t).slice(-(n || 5)), moi: () => E().moi, nom: () => E().autreNom || "" };
  (function inscrire(n) { const g = A.gardien; if (!g || !g.inscrire) { if (n < 120) setTimeout(() => inscrire(n + 1), 250); return; } try { g.inscrire("astraLien", { init: demarrer }); } catch (e) {} })(0);
})();
