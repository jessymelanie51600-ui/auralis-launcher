/* Astra PC · cœur : espaces, raccourcis Windows, météo réelle (Open-Meteo), Foresight +24 h, tâches, agenda,
 * minuteur Focus, notes, dialogue avec Astra (Gemini ou réponses locales), carte et itinéraires réels
 * (Leaflet, Nominatim, OSRM), cinéma (plateformes réelles, JustWatch), diagnostic du PC, mises à jour.
 * Aucune donnée inventée : tout vient du PC, de vos saisies ou d'un service réel. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const lire = (k, d) => { try { const v = JSON.parse(localStorage.getItem("astra_pc_" + k)); return v == null ? d : v; } catch (e) { return d; } };
  const ecrire = (k, v) => { try { localStorage.setItem("astra_pc_" + k, JSON.stringify(v)); } catch (e) {} };
  const hm = d => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

  /* ------------------------------------------------------------------ passerelle publique (modules Astra) */
  const ecouteurs = {};
  const PC = window.AstraPC = Object.assign(window.AstraPC || {}, {
    commandes: (window.AstraPC && window.AstraPC.commandes) || [],
    bus: { on: (e, f) => (ecouteurs[e] = ecouteurs[e] || []).push(f), emit: (e, p) => (ecouteurs[e] || []).forEach(f => { try { f(p); } catch (x) {} }) },
    toast, parler, aller,
    carte: () => initCarte(),
  });

  function toast(t) { const el = $("toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.m); toast.m = setTimeout(() => el.hidden = true, 3200); }
  function parler(t) { try { if (!window.speechSynthesis || lire("muet", false)) return; const u = new SpeechSynthesisUtterance(t); u.lang = "fr-FR"; u.rate = 1.02; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} }
  function notifier(titre, texte) {
    try {
      if (!("Notification" in window)) return toast(texte);
      if (Notification.permission === "granted") new Notification(titre, { body: texte, icon: "icone-256.png" });
      else if (Notification.permission !== "denied") Notification.requestPermission().then(p => p === "granted" && new Notification(titre, { body: texte, icon: "icone-256.png" }));
      toast(texte);
    } catch (e) { toast(texte); }
  }

  // autorisation des notifications Windows : demandée dès l'ouverture, puis au premier clic si Windows a attendu un geste
  function autoriserNotifs() { try { if ("Notification" in window && Notification.permission === "default") return Notification.requestPermission(); } catch (e) {} return Promise.resolve(window.Notification && Notification.permission); }
  autoriserNotifs();
  document.addEventListener("pointerdown", function premier() { if (!window.Notification || Notification.permission !== "default") return document.removeEventListener("pointerdown", premier, true); autoriserNotifs(); }, true);
  PC.notifier = notifier;

  /* ------------------------------------------------------------------ liens extérieurs : jamais dans la fenêtre d'Astra */
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href]"); if (!a) return;
    const u = a.getAttribute("href");
    if (/^https?:/i.test(u)) { e.preventDefault(); window.open(a.href, "_blank", "noopener"); }
  }, true);

  /* ------------------------------------------------------------------ espaces, rail, thème, raccourcis */
  const ESPACES = ["accueil", "messages", "astra", "carte", "cinema", "jeux", "arena", "systeme"];
  function aller(ws) {
    if (ws === "gps") ws = "carte";
    if (!ESPACES.includes(ws)) return;
    document.querySelectorAll(".espace").forEach(e => e.classList.toggle("actif", e.id === "ws-" + ws));
    document.querySelectorAll(".rail-nav button").forEach(b => b.classList.toggle("actif", b.dataset.ws === ws));
    ecrire("espace", ws);
    if (ws === "carte") setTimeout(() => { initCarte(); carte && carte.invalidateSize(); }, 60);
    if (ws === "systeme") diagnostic();
    PC.bus.emit("WORKSPACE", ws);
  }
  document.querySelectorAll(".rail-nav button").forEach(b => b.addEventListener("click", () => aller(b.dataset.ws)));
  $("btnRail").addEventListener("click", () => { const r = document.querySelector(".rail"); r.classList.toggle("ouvert"); ecrire("rail", r.classList.contains("ouvert")); });
  if (lire("rail", false)) document.querySelector(".rail").classList.add("ouvert");

  const THEMES = [["pur", "Pur Clair"], ["graphite", "Graphite"], ["soir", "Soir"]];
  function theme(t) {
    document.documentElement.dataset.theme = t; ecrire("theme", t);
    $("themeNom").textContent = (THEMES.find(x => x[0] === t) || THEMES[0])[1];
    document.querySelectorAll("#choixTheme button").forEach(b => b.classList.toggle("actif", b.dataset.theme === t));
    document.querySelector('meta[name="theme-color"]').content = t === "pur" ? "#eef2fa" : "#11151d";
  }
  $("btnTheme").addEventListener("click", () => { const i = THEMES.findIndex(x => x[0] === document.documentElement.dataset.theme); theme(THEMES[(i + 1) % THEMES.length][0]); });
  document.querySelectorAll("#choixTheme button").forEach(b => b.addEventListener("click", () => theme(b.dataset.theme)));
  theme(lire("theme", "pur"));

  document.addEventListener("keydown", e => {
    const saisie = /^(INPUT|TEXTAREA)$/.test(document.activeElement && document.activeElement.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); $("spotInput").focus(); $("spotInput").select(); return; }
    if (e.altKey && e.key.toLowerCase() === "n") { e.preventDefault(); basculerNotes(); return; }
    if (e.altKey && e.key.toLowerCase() === "a" && PC.pont) { e.preventDefault(); PC.pont.ouvrir(); return; }
    if (e.key === "Escape") { if (!$("fenNotes").hidden) $("fenNotes").hidden = true; else if (PC.pont && document.getElementById("astra-lien") && !document.getElementById("astra-lien").classList.contains("cache")) document.getElementById("astra-lien").classList.add("cache"); else document.activeElement && document.activeElement.blur(); return; }
    if (!saisie && !e.ctrlKey && !e.altKey && /^[1-8]$/.test(e.key)) aller(ESPACES[+e.key - 1]);
  });

  /* ------------------------------------------------------------------ horloge, réseau */
  function horloge() {
    const d = new Date(); $("hHeure").textContent = hm(d);
    $("hDate").textContent = d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
    const hh = d.getHours(); $("salut").textContent = hh < 6 ? "BONNE NUIT" : hh < 12 ? "BONJOUR" : hh < 18 ? "BON APRÈS-MIDI" : "BONSOIR";
    verifierAgenda(d);
  }
  setInterval(() => !document.hidden && horloge(), 1000);
  function reseau() { const p = $("pilReseau"); p.textContent = navigator.onLine ? "En ligne" : "Hors ligne"; p.className = "pilule " + (navigator.onLine ? "ok" : "ko"); }
  addEventListener("online", () => { reseau(); meteo(); }); addEventListener("offline", reseau); reseau();

  /* ------------------------------------------------------------------ position du PC (service de localisation de Windows) */
  let position = lire("position", null);
  function localiser() {
    return new Promise(res => {
      if (!navigator.geolocation) return res(position);
      navigator.geolocation.getCurrentPosition(p => { position = { lat: p.coords.latitude, lon: p.coords.longitude, t: Date.now() }; ecrire("position", position); res(position); },
        () => res(position), { maximumAge: 600000, timeout: 10000 });
    });
  }

  /* ------------------------------------------------------------------ météo réelle + Foresight +24 h (Open-Meteo) */
  const WMO = c => c === 0 ? "Ciel clair" : c <= 2 ? "Éclaircies" : c === 3 ? "Couvert" : c <= 48 ? "Brouillard" : c <= 57 ? "Bruine" : c <= 67 ? "Pluie" : c <= 77 ? "Neige" : c <= 82 ? "Averses" : c <= 86 ? "Averses de neige" : "Orage";
  let heures = [];
  async function meteo() {
    const p = await localiser();
    if (!p) { $("meteoTexte").textContent = "Autorisez la localisation de Windows pour la météo de votre ville."; return; }
    try {
      const u = "https://api.open-meteo.com/v1/forecast?latitude=" + p.lat.toFixed(3) + "&longitude=" + p.lon.toFixed(3) +
        "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m&forecast_hours=24&timezone=auto";
      const d = await (await fetch(u)).json(), c = d.current;
      $("meteoTemp").textContent = Math.round(c.temperature_2m) + "°";
      $("meteoTexte").textContent = WMO(c.weather_code);
      $("meteoDetail").textContent = "Ressenti " + Math.round(c.apparent_temperature) + "° · vent " + Math.round(c.wind_speed_10m) + " km/h · humidité " + c.relative_humidity_2m + " %";
      heures = d.hourly.time.map((t, i) => ({ t, temp: d.hourly.temperature_2m[i], pluie: d.hourly.precipitation_probability[i], vent: d.hourly.wind_speed_10m[i], code: d.hourly.weather_code[i] }));
      foresight(); ecrire("meteo", { t: Date.now(), temp: c.temperature_2m, code: c.weather_code }); ecrire("meteoHeures", heures);
      const pil = $("pilMeteo"); pil.hidden = false; pil.textContent = Math.round(c.temperature_2m) + "° · " + WMO(c.weather_code);
      if (!lire("ville", null) || Date.now() - (lire("villeT", 0)) > 864e5) {
        const r = await (await fetch("https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&accept-language=fr&lat=" + p.lat + "&lon=" + p.lon)).json();
        const a = r.address || {}; ecrire("ville", a.city || a.town || a.village || a.municipality || ""); ecrire("villeT", Date.now());
      }
      $("meteoLieu").textContent = lire("ville", "") || "votre position";
      $("meteoTitre").textContent = "Météo · " + (lire("ville", "") || "ici");
    } catch (e) { $("meteoTexte").textContent = navigator.onLine ? "Météo indisponible pour le moment." : "Hors ligne : météo indisponible."; }
  }
  function foresight() {
    const i = +$("fsCurseur").value, x = heures[i]; if (!x) return;
    $("fsHeure").textContent = i === 0 ? "maintenant" : "dans " + i + " h · " + x.t.slice(11, 16);
    $("fsTemp").textContent = Math.round(x.temp) + "°"; $("fsPluie").textContent = (x.pluie == null ? "—" : x.pluie + " %");
    $("fsVent").textContent = Math.round(x.vent) + " km/h"; $("fsCiel").textContent = WMO(x.code);
  }
  $("fsCurseur").addEventListener("input", foresight);
  meteo(); setInterval(() => !document.hidden && meteo(), 30 * 60000);

  /* ------------------------------------------------------------------ tâches */
  let taches = lire("taches", []);
  function rendreTaches() {
    $("tachesCompte").textContent = taches.filter(t => !t.fait).length + " à faire";
    $("listeTaches").innerHTML = taches.length ? taches.map((t, i) => '<li class="' + (t.fait ? "fait" : "") + '"><input type="checkbox" data-t="' + i + '"' + (t.fait ? " checked" : "") + ' aria-label="Fait"><span>' + h(t.texte) + '</span><button data-tsup="' + i + '" aria-label="Supprimer">✕</button></li>').join("") : '<li class="vide">Aucune tâche</li>';
  }
  $("formTache").addEventListener("submit", e => { e.preventDefault(); const v = $("tacheInput").value.trim(); if (!v) { $("tacheInput").focus(); return toast("Écrivez d’abord la tâche."); } taches.unshift({ texte: v, fait: false }); ecrire("taches", taches); $("tacheInput").value = ""; rendreTaches(); });
  $("listeTaches").addEventListener("click", e => {
    const c = e.target.closest("[data-t]"), s = e.target.closest("[data-tsup]");
    if (c) { taches[+c.dataset.t].fait = c.checked; ecrire("taches", taches); rendreTaches(); }
    if (s) { taches.splice(+s.dataset.tsup, 1); ecrire("taches", taches); rendreTaches(); }
  });
  rendreTaches();

  /* ------------------------------------------------------------------ agenda du jour (rappel Windows à l'heure dite) */
  const jour = () => new Date().toDateString();
  let agenda = lire("agenda", []).filter(a => a.j === jour());
  function rendreAgenda() {
    agenda.sort((a, b) => a.h.localeCompare(b.h));
    $("listeAgenda").innerHTML = agenda.length ? agenda.map((a, i) => '<li><b>' + h(a.h) + "</b><span>" + h(a.texte) + '</span><button data-asup="' + i + '" aria-label="Supprimer">✕</button></li>').join("") : '<li class="vide">Rien de prévu aujourd’hui</li>';
    $("agendaCompte").textContent = agenda.length ? agenda.length + " aujourd’hui" : "libre";
  }
  $("formAgenda").addEventListener("submit", e => { e.preventDefault(); const t = $("agTexte").value.trim(), hh = $("agHeure").value; if (!t || !hh) return toast("Indiquez une heure et un texte.");
    agenda.push({ j: jour(), h: hh, texte: t, dit: false }); ecrire("agenda", agenda); $("agTexte").value = ""; rendreAgenda(); });
  $("listeAgenda").addEventListener("click", e => { const s = e.target.closest("[data-asup]"); if (s) { agenda.splice(+s.dataset.asup, 1); ecrire("agenda", agenda); rendreAgenda(); } });
  function verifierAgenda(d) { const maintenant = hm(d); agenda.forEach(a => { if (!a.dit && a.h <= maintenant) { a.dit = true; ecrire("agenda", agenda); notifier("Astra · " + a.h, a.texte); parler("Rappel : " + a.texte); } }); }
  rendreAgenda();

  /* ------------------------------------------------------------------ minuteur Focus (25 min) */
  let focusFin = 0, focusReste = 25 * 60, focusMin = 0;
  function majFocus() { const r = focusFin ? Math.max(0, Math.round((focusFin - Date.now()) / 1000)) : focusReste; $("btnFocus").textContent = "Focus " + String(Math.floor(r / 60)).padStart(2, "0") + ":" + String(r % 60).padStart(2, "0");
    if (focusFin && r === 0) { focusFin = 0; focusReste = 25 * 60; clearInterval(focusMin); notifier("Astra · Focus", "25 minutes de concentration terminées. Faites une pause."); parler("Session de concentration terminée. Faites une pause."); majFocus(); } }
  $("btnFocus").addEventListener("click", () => { if (focusFin) { focusReste = Math.round((focusFin - Date.now()) / 1000); focusFin = 0; clearInterval(focusMin); toast("Focus en pause."); } else { focusFin = Date.now() + focusReste * 1000; focusMin = setInterval(majFocus, 1000); toast("Focus lancé : " + Math.round(focusReste / 60) + " min de concentration."); } $("btnFocus").classList.toggle("plein", !!focusFin); majFocus(); });
  $("btnFocus").addEventListener("dblclick", () => { focusFin = 0; focusReste = 25 * 60; clearInterval(focusMin); $("btnFocus").classList.remove("plein"); majFocus(); toast("Focus remis à 25 min."); });

  /* ------------------------------------------------------------------ notes (fenêtre déplaçable) */
  function basculerNotes() { const f = $("fenNotes"); f.hidden = !f.hidden; if (!f.hidden) $("notesTexte").focus(); }
  $("btnNotes").addEventListener("click", basculerNotes);
  $("notesTexte").value = lire("notes", "");
  $("notesTexte").addEventListener("input", () => ecrire("notes", $("notesTexte").value));
  document.addEventListener("click", e => { const b = e.target.closest("[data-fermer]"); if (b) $(b.dataset.fermer).hidden = true; });
  (function glisser(fen, poignee) {
    let x0, y0, l0, t0;
    poignee.addEventListener("pointerdown", e => { if (e.target.closest("button")) return; const r = fen.getBoundingClientRect(); x0 = e.clientX; y0 = e.clientY; l0 = r.left; t0 = r.top; poignee.setPointerCapture(e.pointerId); });
    poignee.addEventListener("pointermove", e => { if (x0 == null) return; fen.style.left = Math.max(0, Math.min(innerWidth - 120, l0 + e.clientX - x0)) + "px"; fen.style.top = Math.max(0, Math.min(innerHeight - 60, t0 + e.clientY - y0)) + "px"; fen.style.right = "auto"; });
    poignee.addEventListener("pointerup", () => { x0 = null; });
  })($("fenNotes"), $("fenNotesTete"));

  /* ------------------------------------------------------------------ dialogue avec Astra (Gemini ou local) */
  let fil = lire("chat", []);
  function rendreChat() { $("chatFil").innerHTML = (fil.length ? fil : [{ moi: false, texte: "Bonjour, je suis Astra. Demandez-moi la météo, un itinéraire, de noter quelque chose, ou parlons de ce que vous voulez avec une clé Gemini." }])
    .map(m => '<div class="bulle' + (m.moi ? " moi" : "") + '">' + h(m.texte) + "</div>").join(""); $("chatFil").scrollTop = 1e9; }
  /* clé Gemini : comme sur le téléphone, « AQ… » (AI Studio) ou « AIza… » (anciennes), envoyée dans l'en-tête x-goog-api-key */
  const API = "https://generativelanguage.googleapis.com/v1beta/models";
  const MODELES = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"];
  const nettoyerCle = s => { const x = String(s || "").replace(/[\s"'«»]/g, ""), m = /(?:AIza|AQ)[0-9A-Za-z_.\-]{20,}/.exec(x); return m ? m[0] : x.replace(/^.*[:=]/, ""); };
  function modeAstra() { const e = lire("geminiEtat", null); $("astraMode").textContent = lire("gemini", "") ? "Gemini connecté · modèle " + lire("modele", MODELES[0]) + (e && e.message ? " · " + e.message : "") : "Réponses locales · ajoutez une clé Gemini pour discuter de tout"; }
  async function verifierCle(brute) {
    const cle = nettoyerCle(brute);
    if (cle.length < 20) return { ok: false, message: "Ce texte est trop court pour être une clé Gemini. Une clé d’AI Studio commence par « AQ » (ou « AIza » pour les anciennes)." };
    let r, d;
    try { r = await fetch(API + "?pageSize=200", { headers: { "x-goog-api-key": cle } }); d = await r.json().catch(() => ({})); }
    catch (e) { ecrire("gemini", cle); ecrire("geminiEtat", { message: "non vérifiée (pas de réseau)" }); return { ok: true, message: "Clé enregistrée, mais je n’ai pas pu la vérifier : pas de connexion." }; }
    if (r.status === 401 || r.status === 403 || (r.status === 400 && /API_KEY_INVALID|API key not valid/i.test(JSON.stringify(d)))) return { ok: false, message: "Google refuse cette clé (" + r.status + "). Copiez-la en entier depuis aistudio.google.com/apikey." };
    if (r.status === 404) return { ok: false, message: "La clé est reconnue, mais l’API « Generative Language » n’est pas activée pour son projet Google." };
    const score = n => { const m = /gemini-(\d+(?:\.\d+)?)/.exec(n); return (m ? 100 * parseFloat(m[1]) : 0) - (/preview/.test(n) ? 10 : 0) - (/lite/.test(n) ? 5 : 0) + (/latest/.test(n) ? 1 : 0); };
    const dispo = (d.models || []).filter(m => (m.supportedGenerationMethods || []).includes("generateContent")).map(m => m.name.replace("models/", ""))
      .filter(n => /^gemini-/.test(n) && /flash/.test(n) && !/image|tts|audio|live|embedding|exp|thinking|native|robotics|computer/.test(n)).sort((a, b) => score(b) - score(a));
    const modele = dispo.includes("gemini-flash-latest") ? "gemini-flash-latest" : dispo[0] || MODELES[0];
    ecrire("gemini", cle); ecrire("modele", modele); ecrire("modeles", dispo.slice(0, 6)); ecrire("geminiEtat", { message: "acceptée par Google" });
    return { ok: true, message: "Clé acceptée par Google. Modèle : " + modele + "." };
  }
  $("formCle").addEventListener("submit", async e => {
    e.preventDefault(); const v = $("cleGemini").value; if (!v.trim()) { $("cleGemini").focus(); return toast("Collez votre clé Gemini (elle commence par AQ)."); }
    toast("Vérification de la clé auprès de Google…");
    const r = await verifierCle(v); toast(r.message); if (r.ok) $("cleGemini").value = ""; modeAstra();
  });
  function local(q) {
    const t = q.toLowerCase();
    if (/heure/.test(t)) return "Il est " + hm(new Date()) + ".";
    if (/date|jour sommes/.test(t)) return "Nous sommes le " + new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + ".";
    if (/m[ée]t[ée]o|temps|temp[ée]rature/.test(t)) return $("meteoTexte").textContent && $("meteoTemp").textContent !== "--°" ? "À " + (lire("ville", "") || "votre position") + " : " + $("meteoTemp").textContent + ", " + $("meteoTexte").textContent.toLowerCase() + ". " + $("meteoDetail").textContent + "." : "La météo n’est pas encore chargée.";
    if (/t[âa]che/.test(t)) { const n = taches.filter(x => !x.fait); return n.length ? "À faire : " + n.slice(0, 5).map(x => x.texte).join(", ") + "." : "Aucune tâche en attente."; }
    return null;
  }
  async function demander(q) {
    fil.push({ moi: true, texte: q }); rendreChat();
    let r = local(q);
    const cle = lire("gemini", "");
    if (!r && cle) {
      try {
        const corps = { contents: fil.slice(-12).map(m => ({ role: m.moi ? "user" : "model", parts: [{ text: m.texte }] })),
          systemInstruction: { parts: [{ text: "Tu es Astra, l'assistante personnelle de l'utilisateur sur son PC Windows. Réponds en français, avec chaleur et précision, en quelques phrases." }] } };
        // le modèle choisi à la vérification, puis les autres en secours (modèle retiré, serveur occupé…)
        const essais = [lire("modele", MODELES[0]), ...lire("modeles", []), ...MODELES].filter((m, i, a) => m && a.indexOf(m) === i);
        let derniere = "";
        for (const m of essais) {
          const res = await fetch(API + "/" + m + ":generateContent", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": cle }, body: JSON.stringify(corps) });
          const d = await res.json().catch(() => ({}));
          r = d.candidates && d.candidates[0] && d.candidates[0].content && (d.candidates[0].content.parts || []).map(p => p.text || "").join("").trim();
          if (r) { if (m !== lire("modele", "")) ecrire("modele", m); break; }
          derniere = (d.error && d.error.message) || ("réponse " + res.status);
          if (res.status === 401 || res.status === 403) { r = "Google refuse la clé (" + res.status + ") : enregistrez-la à nouveau."; break; }
        }
        if (!r) r = "Gemini n’a pas pu répondre : " + derniere;
      } catch (e) { r = "Gemini est injoignable (internet ?)."; }
    }
    if (!r) r = "Je n’ai pas de réponse locale à cela. Ajoutez une clé Gemini (gratuite sur aistudio.google.com/apikey) pour que je puisse discuter de tout.";
    fil.push({ moi: false, texte: r }); fil = fil.slice(-60); ecrire("chat", fil); rendreChat();
    return r;
  }
  $("formChat").addEventListener("submit", e => { e.preventDefault(); const v = $("chatInput").value.trim(); if (!v) { $("chatInput").focus(); return toast("Écrivez votre message à Astra."); } $("chatInput").value = ""; demander(v); });
  rendreChat(); modeAstra();

  /* ------------------------------------------------------------------ carte et itinéraires réels */
  let carte = null, fond = null, etiquettes = null, marqueurMoi = null, ligne = null, modeRoute = "driving";
  // fonds acceptés depuis une appli ouverte en fichier (OpenStreetMap refuse les demandes sans site d'origine)
  const FONDS = {
    plan: ["https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png", "© OpenStreetMap © CARTO", true],
    sombre: ["https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png", "© OpenStreetMap © CARTO", true],
    satellite: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", "© Esri"],
    secours: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", "© Esri"],
  };
  function initCarte() {
    if (carte || typeof L === "undefined") return carte;
    const p = position || { lat: 46.6, lon: 2.4 };
    carte = L.map("carte", { zoomControl: false }).setView([p.lat, p.lon], position ? 13 : 6);
    L.control.zoom({ position: "bottomright" }).addTo(carte);
    fondCarte(lire("fond", "plan"));
    if (position) placerMoi();
    return carte;
  }
  function fondCarte(k) {
    if (!carte) return; if (!FONDS[k]) k = "plan";
    if (fond) carte.removeLayer(fond);
    let erreurs = 0, chargees = 0;
    if (etiquettes) { carte.removeLayer(etiquettes); etiquettes = null; }
    // tuiles 512 px affichées un niveau plus haut : rues et noms de villes deux fois plus grands, lisibles sur un écran de PC
    fond = L.tileLayer(FONDS[k][0], FONDS[k][2] ? { attribution: FONDS[k][1], maxZoom: 20, tileSize: 512, zoomOffset: -1 } : { attribution: FONDS[k][1], maxZoom: 19 }).addTo(carte);
    if (k === "satellite") etiquettes = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19 }).addTo(carte);
    fond.on("tileload", () => chargees++);
    // si ce fond ne répond pas (pare-feu, fournisseur indisponible), on passe tout seul au suivant
    fond.on("tileerror", () => { if (++erreurs === 6 && chargees === 0 && navigator.onLine && (fondCarte.essais = (fondCarte.essais || 0) + 1) <= 3) { const suite = { plan: "secours", secours: "satellite", sombre: "plan", satellite: "secours" }[k]; toast("Fond de carte indisponible, j’essaie un autre fournisseur."); fondCarte(suite); } });
    if (k !== "secours") ecrire("fond", k);
    document.querySelectorAll("#fondCarte button").forEach(b => b.classList.toggle("actif", b.dataset.fond === k)); }
  function placerMoi() { if (!carte || !position) return; const ic = L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9], html: '<div style="width:18px;height:18px;border-radius:50%;background:#4f7cff;border:3px solid #fff;box-shadow:0 0 0 6px rgba(79,124,255,.2)"></div>' });
    if (marqueurMoi) marqueurMoi.setLatLng([position.lat, position.lon]); else marqueurMoi = L.marker([position.lat, position.lon], { icon: ic, title: "Ce PC" }).addTo(carte); }
  document.querySelectorAll("#fondCarte button").forEach(b => b.addEventListener("click", () => fondCarte(b.dataset.fond)));
  addEventListener("resize", () => carte && carte.invalidateSize());
  document.querySelectorAll("#routeMode button").forEach(b => b.addEventListener("click", () => { modeRoute = b.dataset.mode; document.querySelectorAll("#routeMode button").forEach(x => x.classList.toggle("actif", x === b)); }));
  async function itineraire(dest) {
    aller("carte"); initCarte();
    const info = $("routeInfo"); info.textContent = "Recherche de « " + dest + " »…";
    try {
      const p = await localiser(); if (!p) { info.textContent = "Votre position est nécessaire : autorisez la localisation de Windows (Paramètres › Confidentialité › Localisation)."; return; }
      placerMoi();
      const g = await (await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=fr&countrycodes=fr,be,ch,lu&q=" + encodeURIComponent(dest))).json();
      if (!g.length) { info.textContent = "Adresse introuvable : « " + dest + " »."; return; }
      const D = { lat: +g[0].lat, lon: +g[0].lon, nom: g[0].display_name.split(",").slice(0, 2).join(",") };
      const profil = { driving: "routed-car/route/v1/driving", foot: "routed-foot/route/v1/foot", bike: "routed-bike/route/v1/bike" }[modeRoute];
      const r = await (await fetch("https://routing.openstreetmap.de/" + profil + "/" + p.lon + "," + p.lat + ";" + D.lon + "," + D.lat + "?overview=full&geometries=geojson")).json();
      if (!r.routes || !r.routes.length) { info.textContent = "Aucun itinéraire trouvé."; return; }
      const R = r.routes[0], km = R.distance / 1000, mn = Math.round(R.duration / 60);
      if (ligne) carte.removeLayer(ligne);
      ligne = L.geoJSON(R.geometry, { style: { color: "#4f7cff", weight: 6, opacity: .85 } }).addTo(carte);
      L.marker([D.lat, D.lon], { title: D.nom }).addTo(carte);
      carte.fitBounds(ligne.getBounds(), { padding: [40, 40] });
      const arrivee = new Date(Date.now() + R.duration * 1000);
      ecrire("dernierTrajet", { dest: D.nom.split(",")[0], mn, km: Math.round(km), t: Date.now() });
      info.innerHTML = "<b>" + (mn < 60 ? mn + " min" : Math.floor(mn / 60) + " h " + String(mn % 60).padStart(2, "0")) + "</b> · " + km.toFixed(km < 10 ? 1 : 0).replace(".", ",") + " km<br>Vers " + h(D.nom) + "<br>Arrivée vers " + hm(arrivee);
      return mn;
    } catch (e) { info.textContent = navigator.onLine ? "Service d’itinéraire indisponible pour le moment." : "Hors ligne : itinéraire impossible."; }
  }
  $("formRoute").addEventListener("submit", e => { e.preventDefault(); const v = $("routeDest").value.trim(); if (!v) { $("routeDest").focus(); return toast("Écrivez une adresse ou une ville."); } itineraire(v); });
  $("btnVoirTel").addEventListener("click", () => document.querySelector('[data-pont="carte"]') ? document.querySelector('[data-pont="carte"]').click() : toast("Reliez d’abord votre téléphone (Alt+A)."));

  /* ------------------------------------------------------------------ cinéma */
  // fenêtre cinéma dédiée : une seule, réutilisée, 16:9, centrée, sans onglets ni barre d'adresse
  function fenetreCinema(url) {
    const W = Math.min(screen.availWidth - 40, Math.max(960, Math.round(screen.availWidth * 0.86))), H = Math.min(screen.availHeight - 40, Math.round(W * 9 / 16) + 36);
    const x = Math.round((screen.availWidth - W) / 2) + (screen.availLeft || 0), y = Math.round((screen.availHeight - H) / 2) + (screen.availTop || 0);
    const w = window.open(url, "astra-cinema", "popup=yes,width=" + W + ",height=" + H + ",left=" + x + ",top=" + y);
    if (w) { try { w.focus(); } catch (e) {} } else toast("Windows a bloqué la fenêtre : autorisez les fenêtres pop-up pour Astra.");
  }
  function film(q) { fenetreCinema("https://www.justwatch.com/fr/recherche?q=" + encodeURIComponent(q)); }
  // lien vidéo : YouTube, Vimeo et Dailymotion dans la salle de cinéma d'Astra (js/salle.js) ; le reste dans la fenêtre cinéma
  function lireLien(u) {
    if (window.AstraSalle && AstraSalle.lire(u)) return;
    if (/^https?:\/\//i.test(u)) return fenetreCinema(u);
    toast("Collez l’adresse complète de la vidéo (elle commence par https://).");
  }
  document.querySelectorAll("[data-cine]").forEach(b => b.addEventListener("click", () => fenetreCinema(b.dataset.cine)));
  $("formLien").addEventListener("submit", e => { e.preventDefault(); const v = $("lienVideo").value.trim(); if (!v) { $("lienVideo").focus(); return toast("Collez un lien YouTube, Vimeo ou Dailymotion."); } lireLien(v); });
  PC.cinema = fenetreCinema;
  $("formFilm").addEventListener("submit", e => { e.preventDefault(); const v = $("filmInput").value.trim(); if (!v) { $("filmInput").focus(); return toast("Écrivez le titre d’un film ou d’une série."); } film(v); });

  /* ------------------------------------------------------------------ diagnostic réel du PC */
  async function diagnostic() {
    const l = [];
    l.push(["RÉSEAU", navigator.onLine ? "En ligne" + (navigator.connection && navigator.connection.downlink ? " · " + navigator.connection.downlink + " Mb/s" : "") : "Hors ligne"]);
    try { const b = navigator.getBattery && await navigator.getBattery(); l.push(["BATTERIE", b ? Math.round(b.level * 100) + " %" + (b.charging ? " · en charge" : "") : "secteur"]); } catch (e) { l.push(["BATTERIE", "—"]); }
    try { const s = navigator.storage && await navigator.storage.estimate(); l.push(["STOCKAGE ASTRA", s ? (s.usage / 1048576).toFixed(1) + " Mo utilisés" : "—"]); } catch (e) {}
    l.push(["PROCESSEUR", (navigator.hardwareConcurrency || "?") + " cœurs"]);
    l.push(["MÉMOIRE", navigator.deviceMemory ? "≥ " + navigator.deviceMemory + " Go" : "—"]);
    l.push(["ÉCRAN", screen.width + " × " + screen.height + (devicePixelRatio > 1 ? " · ×" + devicePixelRatio : "")]);
    const fps = await new Promise(r => { let n = 0; const t0 = performance.now(); const f = t => { n++; if (t - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); });
    l.push(["FLUIDITÉ", fps + " images/s"]);
    l.push(["LOCALISATION", position ? "autorisée" : "non autorisée"]);
    l.push(["NOTIFICATIONS", "Notification" in window ? ({ granted: "autorisées", denied: "refusées", default: "à autoriser" })[Notification.permission] : "—"]);
    l.push(["ASTRA ↔ ASTRA", window.A && A.astraLien && A.astraLien.pret() ? "relié" : "non relié"]);
    $("diag").innerHTML = l.map(([k, v]) => "<div><small>" + k + "</small><b>" + h(v) + "</b></div>").join("");
  }
  $("btnDiag").addEventListener("click", () => diagnostic().then(() => toast("Diagnostic actualisé à " + hm(new Date()) + ".")));
  function etatNotifs() { const p = window.Notification ? Notification.permission : "absent"; $("notifEtat").textContent = { granted: "· autorisées", denied: "· bloquées : Paramètres Windows › Notifications, puis autoriser Microsoft Edge", default: "· à autoriser", absent: "· non disponibles" }[p]; }
  $("btnNotif").addEventListener("click", () => autoriserNotifs().then(() => { etatNotifs(); if (Notification.permission === "granted") notifier("Astra PC", "Les notifications fonctionnent."); else toast("Notifications refusées : autorisez-les dans les paramètres de Windows (Notifications › Microsoft Edge)."); }));
  etatNotifs();
  $("btnEffacer").addEventListener("click", () => { if (!confirm("Effacer toutes les données d’Astra PC sur ce PC (tâches, notes, agenda, conversation, liaison) ?")) return; Object.keys(localStorage).filter(k => /^astra/.test(k)).forEach(k => localStorage.removeItem(k)); location.reload(); });
  (async function versions() {
    // version installée : lue dans js/version.js (un fichier local ne peut pas être lu par fetch dans la fenêtre Windows)
    const locale = window.ASTRA_PC_VERSION || "?";
    $("version").textContent = "v" + locale;
    try {
      const d = await (await fetch("https://raw.githubusercontent.com/jessymelanie51600-ui/auralis-launcher/claude/determined-hypatia-67tv7f/astra-pc/app/version.json?t=" + Date.now())).json();
      const plusRecente = (a, b) => { const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
      $("majEtat").textContent = plusRecente(d.version, locale) ? "v" + d.version + " disponible : fermez et rouvrez Astra PC" : "à jour (v" + locale + ")";
    } catch (e) { $("majEtat").textContent = navigator.onLine ? "GitHub injoignable pour le moment" : "hors ligne"; }
  })();

  /* ------------------------------------------------------------------ Spotlight (Ctrl+K) et dictée */
  async function commande(txt) {
    const t = txt.trim(), b = t.toLowerCase(); if (!t) return;
    for (const f of PC.commandes) { try { const r = f(t); if (r) return toast(r); } catch (e) {} }
    let m;
    if ((m = /^(?:itin[ée]raire|trajet|route|aller|va|emm[eè]ne[- ]moi|guide[- ]moi)\s+(?:vers|à|a|jusqu'à)?\s*(.+)$/i.exec(t))) return itineraire(m[1]);
    if ((m = /^(?:note|noter|écris dans mes notes)\s*:?\s*(.+)$/i.exec(t))) { $("notesTexte").value = (($("notesTexte").value ? $("notesTexte").value + "\n" : "") + m[1]); ecrire("notes", $("notesTexte").value); return toast("Ajouté à vos notes."); }
    if ((m = /^(?:t[âa]che|ajoute la t[âa]che|à faire)\s*:?\s*(.+)$/i.exec(t))) { taches.unshift({ texte: m[1], fait: false }); ecrire("taches", taches); rendreTaches(); return toast("Tâche ajoutée."); }
    if ((m = /^(?:regarder|film|s[ée]rie|où regarder)\s+(.+)$/i.exec(t))) return film(m[1]);
    if (/^(?:ouvre\s+|lance\s+|mets\s+)?(netflix|prime( video)?|disney\+?|canal\+?|youtube|france\.?tv)$/i.test(b)) { const k = b.replace(/^(ouvre|lance|mets)\s+/, "").slice(0, 4); const a = [...document.querySelectorAll("[data-cine]")].find(x => x.textContent.toLowerCase().startsWith(k)); if (a) a.click(); return; }
    if (/^https?:\/\/\S+$/i.test(t)) return lireLien(t);
    if (/^(th[èe]me|mode) (sombre|soir|nuit)$/.test(b)) return theme("soir");
    if (/^(th[èe]me|mode) (graphite)$/.test(b)) return theme("graphite");
    if (/^(th[èe]me|mode) (clair|pur)$/.test(b)) return theme("pur");
    if (/^(focus|minuteur|concentration)$/.test(b)) return $("btnFocus").click();
    if (/^(m[ée]t[ée]o|quel temps)/.test(b)) { aller("accueil"); return toast(local("météo")); }
    aller("astra"); demander(t);
  }
  $("spotlight").addEventListener("submit", e => { e.preventDefault(); const v = $("spotInput").value.trim(); if (!v) { $("spotInput").focus(); return toast("Écrivez ou dictez une demande (ex : itinéraire vers Reims)."); } $("spotInput").value = ""; commande(v); });
  $("btnMic").addEventListener("click", () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return toast("Dictée non disponible.");
    try { const r = new SR(); r.lang = "fr-FR"; r.onresult = e => { const t = e.results[0][0].transcript; $("spotInput").value = t; commande(t); }; r.onerror = () => toast("Micro indisponible."); r.start(); toast("Je vous écoute…"); } catch (e) {}
  });

  horloge();
  aller(lire("espace", "accueil"));
})();
