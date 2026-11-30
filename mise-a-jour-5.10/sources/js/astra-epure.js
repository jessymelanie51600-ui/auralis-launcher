/* Astra 5.07 · accueil Épure : un accueil en liste, sobre et rapide, pour Astra et tout ce qu'elle englobe.
 * Heure et date, une ligne d'Astra, les favoris en grand avec leur dernière notification en dessous,
 * un alphabet sur le bord pour toutes les applis. Le tableau en cartes reste accessible (« Tableau »).
 * Aucune animation continue ; aucune ligne ni bouton sans destination réelle. */
(function () {
  "use strict";
  const A = window.A; if (!A) return;
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fold = s => (A.fold ? A.fold(String(s || "")) : String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""));
  const reg = () => (A.etat && A.etat.reglages) || {};
  const actif = () => reg().accueilEpure !== false;
  const sauver = () => { try { A.sauver && A.sauver(); } catch (e) {} };
  const applis = () => { try { return (A.app && A.app.applications && A.app.applications()) || []; } catch (e) { return []; } };
  const trouver = noms => { const l = applis(); for (const n of noms) { const a = l.find(x => fold(x.nom || x.label) === fold(n)) || l.find(x => fold(x.nom || x.label).startsWith(fold(n))); if (a) return a; } return null; };
  const icone = a => { try { return a && a.paquet && A.androidPont && A.androidPont.icone ? A.androidPont.icone(a.paquet) : ""; } catch (e) { return ""; } };
  const lancer = a => { try { A.app.lancer(a); } catch (e) {} };

  /* favoris : les messageries et le téléphone (s'ils sont installés), puis l'écosystème Astra */
  const FAVORIS = [
    { nom: "WhatsApp", appli: ["WhatsApp"] }, { nom: "Messenger", appli: ["Messenger"] }, { nom: "Snapchat", appli: ["Snapchat"] },
    { nom: "Messages", appli: ["Messages", "SMS", "Google Messages"] }, { nom: "Téléphone", appli: ["Téléphone", "Phone", "Appels"] },
    { nom: "Astra", astra: true, faire: () => A.app.aller("cerveau"), dispo: () => !!document.getElementById("vue-cerveau") },
    { nom: "Astra\u00a0↔\u00a0Astra", astra: true, faire: () => A.astraLien && A.astraLien.ouvrir(), dispo: () => !!(A.astraLien && A.astraLien.ouvrir) },
    { nom: "Ambiances", astra: true, cache: true, faire: () => { const b = document.querySelector("#amb-cadre .amb-jouer"); if (b) b.click(); rendre(); }, dispo: () => !!document.querySelector("#amb-cadre .amb-jouer"), etat: () => document.querySelector("#amb-cadre.joue") ? "en écoute · " + ((document.querySelector("#amb-cadre .amb-nom") || {}).textContent || "") : "" },
    { nom: "Agenda", astra: true, cache: true, faire: () => A.app.aller("agenda"), dispo: () => !!document.getElementById("vue-agenda") },
  ];
  function derniereNotif(f, a) {
    const l = (A.etat && A.etat.notifs) || [], cles = [f.nom].concat(f.appli || []).map(fold);
    const m = l.filter(n => !n.lu && ((a && a.paquet && n.paquet === a.paquet) || cles.some(k => fold(n.app || n.source || n.titreAppli || "").includes(k))));
    return { n: m.length, der: m[m.length - 1] || null };
  }

  /* ---------- construction */
  let racine = null, lettres = null, bulle = null;
  function monter() {
    if (racine) return racine;
    racine = document.createElement("section");
    racine.id = "epure"; racine.setAttribute("aria-label", "Accueil");
    racine.innerHTML =
      '<header class="ep-tete"><button class="ep-heure" data-ep="horloge" aria-label="Agenda"><b id="ep-h"></b></button><p id="ep-date"></p>' +
      '<button class="ep-meteo nbw" data-ep="brief" id="ep-meteo" hidden></button><div class="ep-prevision" id="ep-prevision" hidden></div></header>' +
      '<div class="ep-widgets" id="ep-widgets"></div>' +
      '<div class="ep-plus" id="ep-plus"></div>' +
      '<ol class="ep-liste" id="ep-liste" hidden></ol>' +
      '<nav class="ep-bas"><button data-ep="tableau">Tableau</button><button data-ep="applis">Applis</button></nav>' +
      '<div class="ep-alpha" id="ep-alpha" aria-label="Applications par lettre"></div><div class="ep-bulle" id="ep-bulle" hidden></div>';
    document.body.appendChild(racine);
    lettres = racine.querySelector("#ep-alpha"); bulle = racine.querySelector("#ep-bulle");
    racine.addEventListener("click", clic);
    // alphabet : toucher ou glisser sur les lettres
    const vague = y => { lettres.querySelectorAll("[data-l]").forEach(s => { const r = s.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - y), k = Math.max(0, 1 - d / 90); s.style.transform = k ? "translateX(" + (-26 * k) + "px) scale(" + (1 + .9 * k) + ")" : ""; }); };
    const choisir = e => { const t = e.touches ? e.touches[0] : e; vague(t.clientY); const el = document.elementFromPoint(lettres.getBoundingClientRect().left + 15, t.clientY); if (el && el.dataset && el.dataset.l) montrerLettre(el.dataset.l, el); };
    lettres.addEventListener("touchstart", () => lettres.classList.add("ouvert"), { passive: true });
    lettres.addEventListener("touchend", () => setTimeout(() => { vague(-999); lettres.classList.remove("ouvert"); }, 900), { passive: true });
    lettres.addEventListener("touchstart", e => { choisir(e); }, { passive: true });
    lettres.addEventListener("touchmove", e => { choisir(e); }, { passive: true });
    lettres.addEventListener("click", choisir);
    return racine;
  }
  function montrerLettre(l, el) {
    const liste = applis().filter(a => (fold(a.nom || a.label).charAt(0).toUpperCase() || "#") === l).sort((x, y) => fold(x.nom).localeCompare(fold(y.nom)));
    if (!liste.length) return;
    lettres.querySelectorAll("[data-l]").forEach(b => b.classList.toggle("actif", b === el));
    bulle.innerHTML = "<b>" + h(l) + "</b>" + liste.slice(0, 9).map(a => '<button data-paquet="' + h(a.paquet || "") + '" data-nom="' + h(a.nom) + '">' + (icone(a) ? '<img alt="" src="' + h(icone(a)) + '">' : "") + "<span>" + h(a.nom) + "</span></button>").join("");
    const r = el.getBoundingClientRect(), H = Math.min(innerHeight - 140, 60 + liste.length * 46);
    bulle.style.top = Math.max(70, Math.min(r.top - 40, innerHeight - H - 110)) + "px";
    bulle.hidden = false;
  }
  function clic(e) {
    const b = e.target.closest("[data-plus],[data-w],[data-ep],[data-fav],[data-paquet]"); if (!b) { bulle.hidden = true; return; }
    if (b.dataset.paquet != null) { const a = applis().find(x => (x.paquet || "") === b.dataset.paquet && x.nom === b.dataset.nom); bulle.hidden = true; if (a) lancer(a); return; }
    if (b.dataset.plus) { const k = b.dataset.plus;
      if (k === "astra") A.app.aller("cerveau");
      else if (k === "lien") A.astraLien && A.astraLien.ouvrir();
      else if (k === "media-pause" || k === "media-suivante") { const x = document.querySelector('#cx-media [data-cx-m="' + k.slice(6) + '"]'); x && x.click(); setTimeout(rendre, 400); }
      else if (k === "media") A.app.aller("musique");
      else if (k === "lieu") A.app.aller("carte");
      else if (k === "nova") ouvrirNova();
      else if (k === "nova-adresse") reglerNova();
      else if (k === "plier") { reg().gpsReplie = reg().gpsReplie === false; sauver(); rendre();
        if (reg().gpsReplie === false) setTimeout(() => { const g = racine.querySelector(".ep-gps"); if (!g) return; const d = g.getBoundingClientRect().bottom - racine.getBoundingClientRect().bottom + 10; if (d > 0) racine.scrollTop += d; }, 60); }
      return; }
    if (b.dataset.w) { const w = WIDGETS.find(x => x.k === b.dataset.w); if (w) { w.faire(); setTimeout(rendre, 300); } return; }
    if (b.dataset.fav != null) { const f = visibles[+b.dataset.fav]; if (!f) return; if (f.astra) f.faire(); else if (f.a) lancer(f.a); return; }
    const k = b.dataset.ep;
    if (k === "tableau") { reg().accueilEpure = false; sauver(); appliquer(); }
    else if (k === "applis") A.app.tiroir(true);
    else if (k === "astra") A.app.aller("cerveau");
    else if (k === "horloge") A.app.aller("agenda");
    else if (k === "brief") nowBrief();
    else if (k === "meteo") { const P = racine.querySelector("#ep-prevision"); P.hidden = false; rendre(); radarOuvrir(); }
    else if (k === "fermer-meteo") { radarFermer(); racine.querySelector("#ep-prevision").hidden = true; rendre(); }
  }

  /* ---------- Roue des applis : halo doré animé au centre, applis en cercle autour.
   * On tourne la roue du doigt pour parcourir toutes les applis ; un toucher entoure l'appli du halo puis l'ouvre.
   * L'animation ne tourne que roue ouverte (aucune chauffe ensuite). « Liste » ouvre le menu classique. */
  const ROUE_N = 12; let PAS = 30, roueSlots = 12;
  let roueEl = null, roueListe = [], roueOff = 0, roueAng = 0;
  function roueApps() {
    const l = applis().filter(a => a && (a.nom || a.label));
    return l.sort((x, y) => fold(x.nom || x.label).localeCompare(fold(y.nom || y.label)));
  }
  function rouePlacer() {
    if (!roueEl) return;
    const R = Math.min(innerWidth, innerHeight * .62) * .39, N = roueListe.length;
    roueEl.querySelectorAll(".rq-app").forEach((b, k) => {
      const a = N && k < roueSlots ? roueListe[((roueOff + k) % N + N) % N] : null;
      if (!a) { b.hidden = true; return; } b.hidden = false;
      const ang = (k * PAS + roueAng - 90) * Math.PI / 180;
      b.style.transform = "translate(" + (Math.cos(ang) * R).toFixed(1) + "px," + (Math.sin(ang) * R).toFixed(1) + "px)";
      if (b.__a !== a) { b.__a = a; const ic = icone(a); b.innerHTML = (ic ? '<img alt="" src="' + h(ic) + '">' : '<i>' + h((a.nom || "?").charAt(0)) + "</i>") + "<span>" + h(a.nom || a.label) + "</span>"; }
    });
  }
  function roueFermer() { if (!roueEl) return; roueEl.classList.add("sort"); const r = roueEl; roueEl = null; setTimeout(() => r.remove(), 220); }
  function roueOuvrir() {
    roueListe = roueApps(); if (!roueListe.length) return tiroirClassique(true);
    roueFermer(); roueOff = 0; roueAng = 0; roueSlots = Math.min(ROUE_N, roueListe.length); PAS = 360 / roueSlots;
    const r = document.createElement("section"); r.id = "ep-roue"; r.setAttribute("role", "dialog"); r.setAttribute("aria-label", "Applications");
    r.innerHTML = '<div class="rq-scene"><div class="rq-halo" aria-hidden="true"><i></i><i></i></div><div class="rq-centre"><b>' + roueListe.length + ' applis</b><small>Tournez la roue · touchez une appli</small></div>' +
      Array.from({ length: ROUE_N }, () => '<button class="rq-app"></button>').join("") + "</div>" +
      '<nav class="rq-bas"><button data-rq="liste">Liste</button><button data-rq="fermer" aria-label="Fermer">✕</button></nav>';
    document.body.appendChild(r); roueEl = r; rouePlacer();
    const scene = r.querySelector(".rq-scene"); let a0 = null, ang0 = 0, bouge = 0;
    const angle = e => { const b = scene.getBoundingClientRect(); return Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180 / Math.PI; };
    scene.addEventListener("pointerdown", e => { a0 = angle(e); ang0 = roueAng; bouge = 0; }, { passive: true });
    scene.addEventListener("pointermove", e => {
      if (a0 == null) return; let d = angle(e) - a0; if (d > 180) d -= 360; if (d < -180) d += 360;
      bouge = Math.max(bouge, Math.abs(d)); roueAng = ang0 + d;
      while (roueAng >= PAS) { roueAng -= PAS; ang0 -= PAS; roueOff -= 1; }
      while (roueAng < 0) { roueAng += PAS; ang0 += PAS; roueOff += 1; }
      rouePlacer();
    }, { passive: true });
    const fin = () => { a0 = null; }; scene.addEventListener("pointerup", fin); scene.addEventListener("pointercancel", fin);
    r.addEventListener("click", e => {
      const k = e.target.closest("[data-rq]"); if (k) { if (k.dataset.rq === "liste") { roueFermer(); tiroirClassique(true); } else roueFermer(); return; }
      const b = e.target.closest(".rq-app"); if (!b || !b.__a || bouge > 6) return;
      const a = b.__a; r.querySelectorAll(".rq-app.choisi").forEach(x => x.classList.remove("choisi")); b.classList.add("choisi");
      const c = r.querySelector(".rq-centre"); c.innerHTML = "<b>" + h(a.nom || a.label) + "</b><small>Ouverture…</small>"; r.classList.add("lance");
      setTimeout(() => { lancer(a); roueFermer(); }, 380);
      if (e.target === r) roueFermer();
    });
  }
  // le menu des applis s'ouvre en roue ; « Liste » garde le menu classique
  let tiroirClassique = o => { try { A.app.tiroir(o); } catch (e) {} };
  (function brancherRoue(n) {
    if (!A.app || typeof A.app.tiroir !== "function") { if (n < 120) setTimeout(() => brancherRoue(n + 1), 250); return; }
    if (A.app.tiroir.__roue) return;
    const t0 = A.app.tiroir;
    tiroirClassique = function (o) { return t0.apply(A.app, arguments); };
    A.app.tiroir = function (o) { if (o && reg().roueApplis !== false) { roueOuvrir(); return; } if (!o) roueFermer(); return t0.apply(this, arguments); };
    A.app.tiroir.__roue = 1; A.app.tiroir.__compact = t0.__compact;
  })(0);

  /* ---------- NOVA : votre serveur de projets sur le PC (port 3199). Voyant vert s'il répond sur le Wi-Fi.
   * Vérifié toutes les 60 s seulement quand l'accueil est affiché (pas de chauffe), et à chaque appui. */
  const nova = { etat: "inconnu", ms: 0, t: 0 };
  // adresse : lien du site NOVA en ligne (https, consultable partout, même en 4G) ou IP du PC sur le Wi-Fi
  // ou lien https complet (tunnel). Un lien https est gardé tel quel.
  const novaBrut = () => String(reg().novaAdresse || "").trim().replace(/\/+$/, "");
  const novaAdr = () => novaBrut().replace(/^https?:\/\//, "");
  const novaUrl = () => { const b = novaBrut(), a = novaAdr(); if (!a) return ""; if (/^https:\/\//i.test(b)) return b; return "http://" + (/:\d+$/.test(a) ? a : a + ":3199"); };
  const adresseLocale = () => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|[a-z0-9-]+\.local\b)/i.test(novaAdr());
  const enDonneesMobiles = () => { const c = navigator.connection; return !!(c && c.type && c.type !== "wifi" && c.type !== "ethernet" && c.type !== "unknown"); };
  async function verifierNova() {
    const u = novaUrl(); if (!u) { nova.etat = "inconnu"; return; }
    if (nova.enCours) return; nova.enCours = true; nova.adr = u;
    const t0 = performance.now(); let ok = false;
    try { await fetch(u + "/", { mode: "no-cors", cache: "no-store", signal: AbortSignal.timeout(2500) }); ok = true; } catch (e) {}
    if (!ok) { try { const P = window.AuralisAndroid; if (P && P.rss) ok = !!P.rss(u + "/"); } catch (e) {} }   // passage natif (le WebView bloque http depuis https)
    nova.enCours = false; if (nova.adr !== novaUrl()) return verifierNova();   // l'adresse a changé pendant la vérification
    nova.etat = ok ? "ok" : "ko"; nova.ms = ok ? Math.round(performance.now() - t0) : 0; nova.t = Date.now();
    rendre();
  }
  function reglerNova() {
    const v = prompt("Adresse du site NOVA :\n• le lien du site en ligne (https://…) : consultable partout, sans Wi-Fi\n• ou l’adresse du PC sur le Wi-Fi, ex. 192.168.1.20", novaBrut());
    if (v == null) return;
    reg().novaAdresse = v.trim(); sauver(); nova.etat = "inconnu"; rendre(); verifierNova();
  }
  // consulter NOVA : seulement s'il est en ligne. Dans le launcher (fenêtre plein écran) quand c'est possible,
  // sinon dans le navigateur (une adresse http ne peut pas s'afficher dans Astra, qui est en https).
  function navigateurNova(u) {
    let ouvert = "";
    try { const P = window.AuralisAndroid; if (P && P.ouvrirLien) ouvert = P.ouvrirLien(u, "", "") || "ok"; } catch (e) {}
    if (!ouvert) window.open(u, "_blank");
  }
  function fermerVueNova() { const v = document.getElementById("ep-nova-vue"); if (v) v.remove(); }
  function vueNova(u) {
    fermerVueNova();
    const v = document.createElement("section"); v.id = "ep-nova-vue"; v.setAttribute("role", "dialog"); v.setAttribute("aria-label", "NOVA");
    v.innerHTML = '<header><i class="nv-voyant"></i><b>NOVA</b><small>' + h(novaAdr()) + '</small><button data-nv="nav" aria-label="Ouvrir dans le navigateur">↗</button><button data-nv="fermer" aria-label="Fermer">✕</button></header><iframe title="NOVA" referrerpolicy="no-referrer"></iframe><p class="nv-attente">Chargement de NOVA…</p>';
    document.body.appendChild(v);
    const f = v.querySelector("iframe"); let charge = false;
    f.addEventListener("load", () => { charge = true; v.classList.add("pret"); });
    f.src = u;
    setTimeout(() => { if (!charge && document.body.contains(v)) { fermerVueNova(); navigateurNova(u); } }, 5000);   // NOVA refuse l'affichage intégré : navigateur
    v.addEventListener("click", e => { const b = e.target.closest("[data-nv]"); if (!b) return; if (b.dataset.nv === "nav") navigateurNova(u); fermerVueNova(); });
  }
  async function ouvrirNova() {
    const u = novaUrl(); if (!u) return reglerNova();
    await verifierNova();   // on vérifie à chaque fois : on n'ouvre que si le site répond
    if (nova.etat !== "ok") return;   // hors ligne : la carte l'indique, rien ne s'ouvre
    const mixte = location.protocol === "https:" && /^http:/i.test(u);
    if (mixte) navigateurNova(u + "/"); else vueNova(u + "/");
  }
  function carteNova() {
    const adr = novaAdr(), e = adr ? nova.etat : "aucune";
    if (adr && (nova.etat === "inconnu" || nova.adr !== novaUrl()) && !nova.enCours) setTimeout(verifierNova, 0);   // nouvelle adresse : on vérifie tout de suite
    const etat = { ok: ["En ligne", nova.ms + " ms · " + adr], ko: ["Hors ligne", adresseLocale() && enDonneesMobiles() ? "sans Wi-Fi : mettez le lien du site NOVA (⚙)" : "le site NOVA ne répond pas"], inconnu: ["Vérification…", adr], aucune: ["Adresse du PC à régler", "touchez pour la saisir"] }[e];
    return '<div class="ew ep-nova n-' + e + '" data-plus="nova" role="button" tabindex="0"><i class="nv-voyant" aria-hidden="true"></i><span class="nv-txt"><small class="ew-sur">NOVA</small><b>' + h(etat[0]) + "</b><small>" + h(etat[1]) + '</small></span><button data-plus="nova-adresse" aria-label="Régler l’adresse de NOVA">⚙</button>' + (e === "ok" ? '<span class="nv-ouvrir">Ouvrir ›</span>' : "") + '</div>';
  }

  /* ---------- météo réelle : Open-Meteo à la position du téléphone, gardée 30 min (pas de requêtes en rafale) */
  const CIEL = c => c === 0 ? ["☀", "Soleil"] : c <= 2 ? ["⛅", "Éclaircies"] : c === 3 ? ["☁", "Couvert"] : c <= 48 ? ["🌫", "Brouillard"] : c <= 57 ? ["🌦", "Bruine"] : c <= 67 ? ["🌧", "Pluie"] : c <= 77 ? ["❄", "Neige"] : c <= 82 ? ["🌧", "Averses"] : c <= 86 ? ["❄", "Averses de neige"] : ["⛈", "Orage"];
  let meteo = null; try { meteo = JSON.parse(localStorage.getItem("astra_epure_meteo")); } catch (e) {}
  function position() { const g = A.geo && A.geo.position; if (g && (g.lat || g.latitude)) return Promise.resolve({ lat: g.lat || g.latitude, lon: g.lon || g.lng || g.longitude });
    return new Promise(ok => { try { navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), () => ok(meteo && meteo.pos || null), { maximumAge: 36e5, timeout: 8000 }); } catch (e) { ok(null); } }); }
  async function majMeteo() {
    if (meteo && meteo.v === 2 && Date.now() - meteo.t < 10 * 60e3) return;   // temps réel : toutes les 10 min
    const pos = await position(); if (!pos) return;
    try {
      const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + pos.lat.toFixed(3) + "&longitude=" + pos.lon.toFixed(3) + "&current=temperature_2m,weather_code,apparent_temperature,relative_humidity_2m,wind_speed_10m,is_day&hourly=temperature_2m,weather_code,precipitation_probability&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&forecast_days=2");
      const d = await r.json(); if (!d.current) return;
      const H = d.hourly || {}, now = Date.now(), heures = [];
      (H.time || []).forEach((x, i) => { const ts = new Date(x).getTime(); if (ts > now - 36e5 && ts < now + 24 * 36e5 && heures.length < 24) heures.push({ h: new Date(x).getHours(), t: Math.round(H.temperature_2m[i]), c: H.weather_code[i], p: H.precipitation_probability ? H.precipitation_probability[i] : null }); });
      const C0 = d.current, maintenant = heures[0] || {};
      meteo = { v: 2, t: Date.now(), pos, temp: Math.round(C0.temperature_2m), code: C0.weather_code, min: Math.round(d.daily.temperature_2m_min[0]), max: Math.round(d.daily.temperature_2m_max[0]), heures,
        ressenti: C0.apparent_temperature != null ? Math.round(C0.apparent_temperature) : null, hum: C0.relative_humidity_2m, vent: C0.wind_speed_10m != null ? Math.round(C0.wind_speed_10m) : null, jour: C0.is_day !== 0, pluie: maintenant.p,
        lever: d.daily.sunrise ? d.daily.sunrise[0] : null, coucher: d.daily.sunset ? d.daily.sunset[0] : null };
      try { localStorage.setItem("astra_epure_meteo", JSON.stringify(meteo)); } catch (e) {}
      rendre();
    } catch (e) {}
  }

  /* ---------- Radar de pluie en direct (vraies images RainViewer, 2 dernières heures) dans la fiche météo.
   * Sans chauffe : chargé seulement fiche ouverte ; une image visible à la fois (aucun calcul de dessin) ;
   * 3 boucles puis arrêt sur l'image la plus récente ; coupé dès que la fiche se ferme ou que l'écran s'éteint. */
  let radarMinuterie = 0, radarCache = null;
  function radarFermer() { clearInterval(radarMinuterie); radarMinuterie = 0; const r = racine && racine.querySelector(".ep-radar"); if (r) r.remove(); }   // libère les ~120 images du radar
  async function radarOuvrir() {
    radarFermer();
    const fiche = racine.querySelector("#ep-prevision .ep-fiche"); if (!fiche) return;
    const pos = (meteo && meteo.pos) || (A.geo && A.geo.position && { lat: A.geo.position.lat, lon: A.geo.position.lon }); if (!pos) return;
    let R = fiche.querySelector(".ep-radar");
    if (!R) { R = document.createElement("div"); R.className = "ep-radar"; R.innerHTML = '<div class="rd-carte"><div class="rd-tuiles"></div><i class="rd-moi"></i></div><div class="rd-pied"><b>Radar pluie</b><span class="rd-heure">chargement…</span></div>'; fiche.appendChild(R); }
    try {
      if (!radarCache || Date.now() - radarCache.t > 10 * 60e3) { const r = await fetch("https://api.rainviewer.com/public/weather-maps.json"); const d = await r.json(); radarCache = { t: Date.now(), d }; }
    } catch (e) { R.querySelector(".rd-heure").textContent = "radar indisponible"; return; }
    const d = radarCache.d, cadres = ((d.radar && d.radar.past) || []).slice(-10).concat(((d.radar && d.radar.nowcast) || []).slice(0, 2));
    if (!cadres.length) { R.querySelector(".rd-heure").textContent = "radar indisponible"; return; }
    const z = 7, n = 1 << z, la = pos.lat * Math.PI / 180, fx = (pos.lon + 180) / 360 * n, fy = (1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n;
    const tx = Math.floor(fx), ty = Math.floor(fy), ox = (fx - tx) * 256, oy = (fy - ty) * 256;
    const tuiles = (url, cls) => { let h0 = '<div class="' + cls + '">'; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = ((tx + dx) % n + n) % n, y = ty + dy; h0 += '<img alt="" style="left:' + ((dx + 1) * 256) + "px;top:" + ((dy + 1) * 256) + 'px" src="' + url(x, y) + '">'; } return h0 + "</div>"; };
    const hote = d.host || "https://tilecache.rainviewer.com";
    const T = R.querySelector(".rd-tuiles");
    T.style.transform = "translate(-" + (256 + ox).toFixed(0) + "px,-" + (256 + oy).toFixed(0) + "px)";
    T.innerHTML = tuiles((x, y) => "https://a.basemaps.cartocdn.com/dark_all/" + z + "/" + x + "/" + y + "@2x.png", "rd-fond") +
      cadres.map((c, k) => tuiles((x, y) => hote + c.path + "/256/" + z + "/" + x + "/" + y + "/2/1_1.png", "rd-cadre" + (k === 0 ? " vu" : ""))).join("");
    const L = [...T.querySelectorAll(".rd-cadre")], H = R.querySelector(".rd-heure"), maintenant = Date.now() / 1000;
    const etiquette = c => { const m = Math.round((c.time - maintenant) / 60); return m > 2 ? "dans " + m + " min" : m < -2 ? "il y a " + (-m) + " min" : "maintenant"; };
    let k = 0, tours = 0; H.textContent = etiquette(cadres[0]);
    radarMinuterie = setInterval(() => {
      if (document.hidden || !R.isConnected || racine.querySelector("#ep-prevision").hidden) return radarFermer();
      L[k].classList.remove("vu"); k = (k + 1) % L.length; if (k === 0) tours++;
      const fin = tours >= 3; if (fin) k = Math.max(0, cadres.length - 1 - ((d.radar.nowcast || []).slice(0, 2).length));   // arrêt sur l'image la plus récente
      L[k].classList.add("vu"); H.textContent = etiquette(cadres[k]);
      if (fin) radarFermer();
    }, 700);
  }

  /* ---------- 4 widgets : météo, agenda, activité, ambiance (valeurs lues dans l'accueil d'Astra) */
  const texte = s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; };
  const montrerTableau = () => { reg().accueilEpure = false; sauver(); appliquer(); };
  const WIDGETS = [
    { k: "meteo", sur: "Météo", val: () => { if (meteo && Date.now() - meteo.t < 3 * 36e5) { const c = CIEL(meteo.code); return [c[0] + " " + meteo.temp + "°", c[1] + " · " + meteo.min + "° / " + meteo.max + "°"]; } const M = A.meteo && A.meteo.donnees, c = M && (M.current || M.current_weather); if (c && (c.temperature_2m != null || c.temperature != null)) { const d = M.daily; return [Math.round(c.temperature_2m != null ? c.temperature_2m : c.temperature) + "°", d && d.temperature_2m_max ? Math.round(d.temperature_2m_min[0]) + "° / " + Math.round(d.temperature_2m_max[0]) + "°" : ""]; } const t = [...document.querySelectorAll("#uc-tete b")].map(b => b.textContent.trim()).find(x => /°/.test(x)) || "--°"; const e = (document.querySelector("#uc-tete .emo") || {}).textContent || ""; return [(e + " " + t).trim(), texte("#uc-tete .uc-ville, #uc-tete [class*=lieu]")]; }, faire: montrerTableau },
    { k: "agenda", sur: "Agenda", val: () => { const v = texte("#uc-t1 b") || "Libre"; const s = texte("#uc-t1 span"); return [v, /rien de pr/i.test(s) ? "" : s]; }, faire: () => A.app.aller("agenda"), dispo: () => !!document.getElementById("vue-agenda") },
    { k: "messages", sur: "Messages", val: () => { const l = ((A.etat && A.etat.notifs) || []).filter(n => !n.lu && (n.type === "message" || /whatsapp|messenger|snap|sms|instagram|telegram|signal/i.test(n.app || n.source || n.paquet || ""))); const qui = [...new Set(l.map(n => String(n.titre || "").split(" · ")[0]).filter(Boolean))]; return [l.length ? l.length + " non lu" + (l.length > 1 ? "s" : "") : "À jour", qui.slice(0, 2).join(", ")]; }, faire: () => A.notifCentre && A.notifCentre.ouvrir && A.notifCentre.ouvrir(), dispo: () => !!(A.notifCentre && A.notifCentre.ouvrir) },
    { k: "energie", sur: "Énergie", val: () => { const ap = (A.tableau && A.tableau.appareil) || {}; let b = ap.batterie != null ? ap.batterie : ap.niveau != null ? ap.niveau : null; if (b == null) { const m = /(\d{1,3})\s?%/.exec(texte("#uc-tete")); if (m) b = +m[1]; } if (b != null && b <= 1) b = Math.round(b * 100); return [(b != null ? b + " %" : "—") + ((ap.enCharge || ap.charge) ? " ⚡" : ""), (texte("#uc-t2 b") || "0") + " pas"]; }, faire: () => A.app.aller("activite"), dispo: () => !!document.getElementById("vue-activite") },
    { k: "ambiance", sur: "Ambiance", val: () => [texte("#amb-cadre .amb-nom") || "Ambiance", document.querySelector("#amb-cadre.joue") ? "❚❚ en écoute" : "▶"], faire: () => { const b = document.querySelector("#amb-cadre .amb-jouer"); if (b) b.click(); }, dispo: () => !!document.querySelector("#amb-cadre .amb-jouer") },
  ];

  /* ---------- GPS : petite carte de votre position (image de tuiles, pas de carte 3D : aucune chauffe), repliable */
  /* ---------- carte 3D du widget Position : plan vectoriel détaillé, bâtiments en relief, couleurs Astra.
   * Même moteur que l'écran Carte (MapLibre, déjà en cache). Ne dessine qu'à l'ouverture et quand on bouge :
   * aucune animation, aucun calcul au repos ; libérée quand la carte est repliée. */
  const ML = "https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl";
  let gl = null, glBoite = null, glPret = null, glPos = "";
  const chargerML = () => glPret || (glPret = new Promise((ok, ko) => {
    if (window.maplibregl) return ok();
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = ML + ".css"; l.integrity = "sha256-V2sIX92Uh6ZaGSFTKMHghsB85b9toJtmazgG09AI2uk="; l.crossOrigin = "anonymous"; document.head.appendChild(l);
    const sc = document.createElement("script"); sc.src = ML + ".js"; sc.integrity = "sha256-vpYzxNhw4m+zfxz+XFp3GBZnEUAD6hYgeseFDY2ordE="; sc.crossOrigin = "anonymous";
    sc.onload = () => ok(); sc.onerror = () => { glPret = null; ko(); }; document.head.appendChild(sc);
  }));
  const nom = ["coalesce", ["get", "name:fr"], ["get", "name"]];
  const STYLE_ASTRA = {
    version: 8, light: { anchor: "viewport", color: "#ece8e0", intensity: .22, position: [1.3, 205, 35] }, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: { omt: { type: "vector", url: "https://tiles.openfreemap.org/planet" } },
    layers: [
      { id: "fond", type: "background", paint: { "background-color": "#1f2125" } },
      { id: "sol", type: "fill", source: "omt", "source-layer": "landuse", paint: { "fill-color": "#24262b" } },
      { id: "vert", type: "fill", source: "omt", "source-layer": "park", paint: { "fill-color": "#25302a", "fill-opacity": .9 } },
      { id: "couvert", type: "fill", source: "omt", "source-layer": "landcover", filter: ["in", ["get", "class"], ["literal", ["grass", "wood", "farmland"]]], paint: { "fill-color": "#253027", "fill-opacity": .7 } },
      { id: "eau", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": "#26313b" } },
      { id: "riviere", type: "line", source: "omt", "source-layer": "waterway", paint: { "line-color": "#2c3945", "line-width": 2 } },
      { id: "chemins", type: "line", source: "omt", "source-layer": "transportation", filter: ["in", ["get", "class"], ["literal", ["path", "track", "service"]]], paint: { "line-color": "#34373d", "line-width": ["interpolate", ["linear"], ["zoom"], 14, .5, 18, 3] } },
      { id: "rues", type: "line", source: "omt", "source-layer": "transportation", filter: ["in", ["get", "class"], ["literal", ["minor", "tertiary"]]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#4a4c52", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 1, 18, 10] } },
      { id: "axes", type: "line", source: "omt", "source-layer": "transportation", filter: ["in", ["get", "class"], ["literal", ["secondary", "primary", "trunk", "motorway"]]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#b8893a", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.5, 18, 16] } },
      { id: "rail", type: "line", source: "omt", "source-layer": "transportation", filter: ["==", ["get", "class"], "rail"], paint: { "line-color": "#5a5248", "line-width": 1.5, "line-dasharray": [3, 2] } },
      { id: "batiments", type: "fill-extrusion", source: "omt", "source-layer": "building", minzoom: 14,
        paint: { "fill-extrusion-color": ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 6], 0, "#2c2f34", 12, "#34373c", 30, "#403d38", 60, "#5a4d36", 120, "#8a6c38"],
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6], "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0], "fill-extrusion-opacity": .92, "fill-extrusion-vertical-gradient": true } },
      { id: "noms-rues", type: "symbol", source: "omt", "source-layer": "transportation_name", minzoom: 14,
        layout: { "symbol-placement": "line", "text-field": nom, "text-font": ["Noto Sans Regular"], "text-size": 11 }, paint: { "text-color": "#d8d2c6", "text-halo-color": "#1f2125", "text-halo-width": 1.4 } },
      { id: "lieux", type: "symbol", source: "omt", "source-layer": "poi", minzoom: 15, filter: ["has", "name"],
        layout: { "text-field": nom, "text-font": ["Noto Sans Regular"], "text-size": 10, "text-max-width": 8 }, paint: { "text-color": "#e2c27c", "text-halo-color": "#1f2125", "text-halo-width": 1.2 } },
      { id: "quartiers", type: "symbol", source: "omt", "source-layer": "place", layout: { "text-field": nom, "text-font": ["Noto Sans Bold"], "text-size": 12, "text-transform": "uppercase", "text-letter-spacing": .1 }, paint: { "text-color": "#bdb6a9", "text-halo-color": "#1f2125", "text-halo-width": 1.5 } },
    ],
  };
  // fond TomTom (comme le GPS) avec les bâtiments 3D d'Astra ; sans clé TomTom, le plan vectoriel graphite
  const cleTomTom = () => { try { const k = localStorage.getItem("auralis_ios_tomtom"); if (k) return k; if (localStorage.getItem("auralis_ios_tomtom_retiree")) return ""; } catch (e) {} return "6RFFq1dcAIDjKUnq2PZxpeRLmGyC8Wpf"; };
  function styleWidget() {
    const cle = cleTomTom(); if (!cle) return STYLE_ASTRA;
    const st = JSON.parse(JSON.stringify(STYLE_ASTRA));
    st.sources.tomtom = { type: "raster", tileSize: 256, maxzoom: 20, tiles: ["a", "b", "c", "d"].map(x => "https://" + x + ".api.tomtom.com/map/1/tile/basic/main/{z}/{x}/{y}.png?tileSize=256&view=Unified&language=fr-FR&key=" + encodeURIComponent(cle)) };
    const bat = st.layers.find(l => l.id === "batiments");
    bat.paint["fill-extrusion-color"] = ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 6], 0, "#e2ddd4", 30, "#d6d0c5", 100, "#c8c1b5"];
    bat.paint["fill-extrusion-opacity"] = .8;
    st.layers = [{ id: "fond", type: "background", paint: { "background-color": "#efece6" } }, { id: "tomtom", type: "raster", source: "tomtom", paint: { "raster-fade-duration": 0 } }, bat];
    return st;
  }
  function carte3d(lon, lat) {
    const place = racine.querySelector(".gps-carte"); if (!place) return;
    if (!glBoite) { glBoite = document.createElement("div"); glBoite.className = "gps-gl"; }
    if (glBoite.parentElement !== place) { place.prepend(glBoite); gl && gl.resize(); }
    const cle = lon.toFixed(4) + "," + lat.toFixed(4);
    if (gl) { if (cle !== glPos) { glPos = cle; gl.jumpTo({ center: [lon, lat] }); } return; }
    chargerML().then(() => {
      if (gl || !glBoite.isConnected) return;
      try {
        gl = new maplibregl.Map({ container: glBoite, style: styleWidget(), center: [lon, lat], zoom: 15.7, pitch: 55, bearing: -20, interactive: false, attributionControl: false,
          pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5), antialias: false, fadeDuration: 0, maxTileCacheSize: 40, refreshExpiredTiles: false, renderWorldCopies: false });
        glPos = cle;
        gl.once("idle", () => place.classList.add("gl-pret"));
        gl.on("error", () => {});
      } catch (e) { gl = null; }   // pas de WebGL : le plan à plat reste affiché
    }).catch(() => {});
  }
  function liberer3d() { if (gl) { try { gl.remove(); } catch (e) {} gl = null; glPos = ""; } }

  function carteGps(lieu) {
    const pos = A.geo && A.geo.position, replie = reg().gpsReplie !== false;   // repliée par défaut
    let carte = "";
    if (pos && pos.lat != null && !replie) {
      const z = 16, n = 1 << z, la = pos.lat * Math.PI / 180;
      const fx = (pos.lon + 180) / 360 * n, fy = (1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n;
      const tx = Math.floor(fx), ty = Math.floor(fy), ox = (fx - tx) * 256, oy = (fy - ty) * 256;
      let tuiles = "";
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = ((tx + dx) % n + n) % n, y = ty + dy, s = "abcd"[(x + y) % 4];
        // plan détaillé (rues, bâtiments, noms) recoloré au thème Astra par la feuille de style
        tuiles += '<img alt="" loading="lazy" style="left:' + ((dx + 1) * 256) + "px;top:" + ((dy + 1) * 256) + 'px" src="https://' + s + ".basemaps.cartocdn.com/rastertiles/voyager/" + z + "/" + x + "/" + y + '@2x.png">';
      }
      carte = '<span class="gps-carte" data-plus="lieu"><span class="gps-tuiles" style="transform:translate(-' + (256 + ox).toFixed(0) + "px,-" + (256 + oy).toFixed(0) + 'px)">' + tuiles + '</span><i class="gps-moi"></i><small class="gps-credit">© TomTom · OpenStreetMap</small></span>';
    }
    return '<div class="ew ep-gps' + (replie ? " replie" : "") + '"><span class="gps-tete"><small class="ew-sur">GPS</small><b>📍 ' + h(lieu[0]) + "</b><small>" + h(lieu[1]) + '</small><button data-plus="plier" aria-label="' + (replie ? "Déplier la carte" : "Replier la carte") + '">' + (replie ? "⌄" : "⌃") + "</button></span>" + carte + "</div>";
  }

  /* ---------- widgets en verre graphite, chacun avec son visuel */
  const ICO = {
    agenda: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    messages: '<svg viewBox="0 0 24 24"><path d="M20 14a3 3 0 0 1-3 3H9l-5 4V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3z"/></svg>',
    energie: '<svg viewBox="0 0 24 24"><path d="M13 3 5 14h6l-1 7 8-11h-6z"/></svg>',
    ambiance: '<svg viewBox="0 0 24 24"><path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2"/></svg>',
  };
  function carteWidget(w) {
    const [v, s] = w.val(); let corps = "", fond = "";
    if (w.k === "agenda") {
      const d = new Date();
      corps = '<span class="ew-jour"><b>' + d.getDate() + "</b><small>" + h(d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "")) + '</small></span><span class="ew-txt"><b>' + h(v) + "</b>" + (s ? "<small>" + h(s) + "</small>" : "<small>rien de prévu</small>") + "</span>";
    } else if (w.k === "messages") {
      const qui = String(s || "").split(", ").filter(Boolean);
      corps = '<span class="ew-txt"><b>' + h(v) + "</b><small>" + (qui.length ? h(qui.join(" · ")) : "aucun nouveau message") + '</small></span><span class="ew-avatars">' + (qui.length ? qui.map(x => "<i>" + h(x.charAt(0).toUpperCase()) + "</i>").join("") : "<i class=\"ok\">✓</i>") + "</span>";
    } else if (w.k === "energie") {
      const pct = parseInt(v, 10), L = 2 * Math.PI * 21, ok = !isNaN(pct);
      corps = '<span class="ew-anneau"><svg viewBox="0 0 50 50"><circle cx="25" cy="25" r="21"/><circle class="val" cx="25" cy="25" r="21" stroke-dasharray="' + L.toFixed(1) + '" stroke-dashoffset="' + (ok ? (L * (1 - pct / 100)).toFixed(1) : L.toFixed(1)) + '"/></svg><b>' + (ok ? pct : "—") + "</b></span>" + '<span class="ew-txt"><b>' + (ok ? pct + " %" : "—") + (/⚡/.test(v) ? " ⚡" : "") + "</b><small>" + h(s || "") + "</small></span>";
    } else if (w.k === "ambiance") {
      const img = (document.querySelector("#amb-cadre .amb-photo") || {}).src || "", joue = !!document.querySelector("#amb-cadre.joue");
      fond = img && !document.querySelector("#amb-cadre.sans-photo") ? '<img class="ew-fond" alt="" src="' + h(img) + '">' : '<i class="ew-fond ew-degrade"></i>';
      corps = '<span class="ew-txt"><b>' + h(v) + "</b><small>" + (joue ? "en écoute" : "ambiance sonore") + '</small></span><span class="ew-lecture">' + (joue ? "❚❚" : "▶") + "</span>";
    }
    return '<button class="ep-w ew ew-' + w.k + '" data-w="' + w.k + '">' + fond + '<small class="ew-sur">' + h(w.sur) + '</small><span class="ew-ico">' + (ICO[w.k] || "") + '</span><span class="ew-corps">' + corps + "</span></button>";
  }

  /* ---------- affichage */
  let visibles = [];
  function rendre() {
    if (!racine || racine.hidden) return;
    const d = new Date();
    racine.querySelector("#ep-h").textContent = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    racine.querySelector("#ep-date").textContent = [d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })].filter(x => x && !/--/.test(x)).join(" · ");
    const Mb = racine.querySelector("#ep-meteo"), Pr = racine.querySelector("#ep-prevision");
    if (meteo && Date.now() - meteo.t < 3 * 36e5) {
      const c = CIEL(meteo.code); Mb.hidden = false;
      const typ = meteo.code === 0 || meteo.code === 1 ? (meteo.jour === false ? "lune" : "soleil") : meteo.code === 2 ? (meteo.jour === false ? "lune-nuage" : "eclaircie") : meteo.code === 3 ? "nuage" : meteo.code <= 48 ? "brume" : meteo.code >= 95 ? "orage" : (meteo.code >= 71 && meteo.code <= 77) || meteo.code === 85 || meteo.code === 86 ? "neige" : "pluie";
      const det = [meteo.vent != null ? '<i><span class="em-helice' + (meteo.vent < 2 ? " calme" : "") + '" style="--tour:' + Math.max(.35, 6 - meteo.vent / 8).toFixed(2) + 's"></span>' + meteo.vent + " km/h</i>" : "", meteo.hum != null ? "<i>💧 " + meteo.hum + " %</i>" : "", meteo.pluie != null ? "<i>☔ " + meteo.pluie + " %</i>" : ""].join("");
      // ciel vivant derrière la carte : moment de la journée + vraie météo
      const hh = new Date().getHours(), moment = meteo.jour === false ? "nuit" : hh < 9 ? "aube" : hh >= 17 ? "soir" : "jour";
      const ciel = '<span class="em-ciel em-c-' + typ + " em-" + moment + '" aria-hidden="true"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="pr"></i><i class="fl"></i></span>';
      const mh = ciel + '<span class="em-ic em-' + typ + '" aria-hidden="true"><i class="a1"></i><i class="a2"></i><i class="a3"></i><i class="a4"></i></span><b>' + meteo.temp + '°</b><span class="em-txt"><strong>' + h(c[1]) + "</strong><small>" + (meteo.ressenti != null ? "Ressenti " + meteo.ressenti + "° · " : "") + meteo.min + "°/" + meteo.max + '°</small></span><span class="em-det">' + det + "</span>";
      const mh2 = ciel + '<span class="nbw-l1">' + mh.slice(ciel.length) + '</span><span class="nbw-l3">' + rythme() + '</span><span class="nbw-l2">' + briefPuces() + "</span>";
      if (Mb.__h !== mh2) { Mb.innerHTML = mh2; Mb.__h = mh2; }
      // 4 moments clés en tuiles (pas de frise horaire) : dans 3 h, ce soir, cette nuit, demain matin
      const hs = meteo.heures || [], prend = (k, lab) => { const x = hs[Math.min(k, hs.length - 1)]; return x ? { lab, x } : null; };
      const idx = cible => { let best = -1, bd = 99; hs.forEach((x, i) => { const d = (x.h - cible + 24) % 24; if (i > 0 && d < bd) { bd = d; best = i; } }); return best; };
      const moments = [prend(3, "Dans 3 h"), idx(21) >= 0 ? { lab: "Ce soir", x: hs[idx(21)] } : null, idx(3) >= 0 ? { lab: "Cette nuit", x: hs[idx(3)] } : null, idx(9) >= 0 ? { lab: "Demain matin", x: hs[idx(9)] } : null].filter(Boolean);
      const ph = moments.map(m => "<div><small>" + m.lab + "</small><i>" + CIEL(m.x.c)[0] + "</i><b>" + m.x.t + "°</b><em>" + (m.x.p != null && m.x.p >= 30 ? "pluie " + m.x.p + " %" : h(CIEL(m.x.c)[1])) + "</em></div>").join("");
      const fiche = '<div class="ep-fiche"><header><small>Météo</small><b>' + c[0] + " " + meteo.temp + "°</b><span>" + h(c[1]) + " · " + meteo.min + "° / " + meteo.max + '°</span><button data-ep="fermer-meteo" aria-label="Fermer">✕</button></header><div class="ep-moments">' + ph + "</div></div>";
      if (Pr.__h !== fiche) { Pr.innerHTML = fiche; Pr.__h = fiche; }
    } else { Mb.hidden = false; const mh2 = '<span class="em-ciel em-jour" aria-hidden="true"></span><span class="nbw-l1"><b>Now Brief</b><span class="em-txt"><strong>' + h(salut()) + '</strong><small>Météo en attente de la position…</small></span></span><span class="nbw-l3">' + rythme() + '</span><span class="nbw-l2">' + briefPuces() + "</span>"; if (Mb.__h !== mh2) { Mb.innerHTML = mh2; Mb.__h = mh2; } }
    visibles = FAVORIS.map(f => Object.assign({}, f, { a: f.appli ? trouver(f.appli) : null })).filter(f => !f.cache && (f.astra ? f.dispo() : !!f.a));
    // à la place de la liste d'applis : la carte Astra et deux widgets (lecture, position)
    let dit = ((document.getElementById("cerveau-dernier") || {}).textContent || "").trim().replace(/^…\s*/, "");
    if (/mise à jour|installée|ménage|optimisé|version \d/i.test(dit)) dit = "";   // pas de message de mise à jour sur l'accueil
    const lien = A.astraLien && A.astraLien.pret && A.astraLien.pret() ? (A.astraLien.nom && A.astraLien.nom()) || "relié" : "";
    const titre = ((document.getElementById("cx-m-titre") || {}).textContent || "").trim(), joue = titre && titre !== "—";
    const g = A.geo || {}, dist = g.distance || 0, lieu = !g.position ? ["Position", "en attente du GPS"] : dist < 200 ? ["À la maison", "vous êtes chez vous"] : ["Dehors", (dist >= 1000 ? (dist / 1000).toFixed(1).replace(".", ",") + " km" : Math.round(dist) + " m") + " de la maison"];
    const plus = '<button class="ew ep-astra-carte" data-plus="astra"><span class="ea-orbe"></span><span class="ea-txt"><small>Astra</small><b>' + h(dit || "Je suis là. Touchez pour me parler.") + "</b></span>" + (lien ? '<span class="ea-lien" data-plus="lien">⇄ ' + h(lien) + "</span>" : '<span class="ea-parler">Parler ›</span>') + "</button>" +
      carteNova() +
      carteGps(lieu) +
      '<div class="ew ep-media" data-plus="media" role="button" tabindex="0"><small class="ew-sur">En lecture</small><b>' + h(joue ? titre : "Rien en cours") + '</b><span class="em-cmd"><button data-plus="media-pause" aria-label="Lecture ou pause">' + (joue ? "❚❚" : "▶") + '</button><button data-plus="media-suivante" aria-label="Suivant">⏭</button></span></div>';
    const PL = racine.querySelector("#ep-plus"); if (PL.__h !== plus) { PL.innerHTML = plus; PL.__h = plus; }
    { const p = A.geo && A.geo.position; if (p && p.lat != null && reg().gpsReplie === false) carte3d(+p.lon, +p.lat); else liberer3d(); }
    const L = racine.querySelector("#ep-liste");
    const ws = WIDGETS.filter(w => w.k !== "meteo" && (!w.dispo || w.dispo())).slice(0, 4);   // la météo a sa ligne au-dessus
    const wh = ws.map(w => carteWidget(w)).join("");
    const W = racine.querySelector("#ep-widgets"); if (W.__h !== wh) { W.innerHTML = wh; W.__h = wh; }
    // toujours 6 tuiles pleines : on complète avec Agenda, Ambiances puis vos autres applis
    if (visibles.length < 6) {
      FAVORIS.filter(f => f.cache && f.dispo()).forEach(f => { if (visibles.length < 6) visibles.push(Object.assign({}, f)); });
      const deja = new Set(visibles.filter(f => f.a).map(f => f.a.paquet + "|" + f.a.nom));
      applis().filter(x => !deja.has(x.paquet + "|" + x.nom)).forEach(x => { if (visibles.length < 6) visibles.push({ nom: x.nom, a: x }); });
    }
    visibles = visibles.slice(0, 6);   // 6 favoris au plus : l'accueil reste aéré, tout le reste est dans « Applis » ou l'alphabet
    const COUL = { whatsapp: "#25d366", messenger: "#0084ff", snapchat: "#f7d400", messages: "#3fca6b", telephone: "#2f80ed" };
    const htmlFav = visibles.map((f, i) => {
      const N = f.astra ? { n: 0, der: null } : derniereNotif(f, f.a), sous = N.der ? (N.der.titre || "") : "";
      const k = fold(f.nom).replace(/[^a-z]/g, ""), ic = f.a && icone(f.a);
      const SYM = { astra: "✦", astraastra: "⇄", ambiances: "♪", agenda: "◷" };
      const pastille = ic ? '<span class="pa-ic"><img alt="" src="' + h(ic) + '"></span>' : f.astra ? '<span class="pa-ic pa-astra"><i>' + (SYM[k] || "✦") + "</i></span>" : '<span class="pa-ic pa-ini" style="--c:' + (COUL[k] || "#5a5e66") + '"><i>' + h(f.nom.charAt(0)) + "</i></span>";
      return '<li><button data-fav="' + i + '"' + (f.astra ? ' class="astra"' : "") + ">" + pastille + "<b>" + h(f.nom.replace("\u00a0↔\u00a0", " ↔ ").replace("Astra ↔ Astra", "Astra ↔")) + "</b>" + (sous ? "<small>" + h(sous.slice(0, 26)) + "</small>" : "") + (N.n ? "<em>" + N.n + "</em>" : "") + "</button></li>";
    }).join("");
    if (L.__h !== htmlFav) { L.innerHTML = htmlFav; L.__h = htmlFav; }
    const pres = [...new Set(applis().map(a => fold(a.nom || a.label).charAt(0).toUpperCase()).filter(c => /[A-Z]/.test(c)))].sort();
    const html = pres.map(c => '<span data-l="' + c + '">' + c + "</span>").join("");
    if (lettres.__h !== html) { lettres.innerHTML = html; lettres.__h = html; }
    lettres.hidden = !pres.length;
    // hauteur : du haut de l'écran jusqu'au-dessus de la barre du bas
    const bas = [document.querySelector(".dock .dock-fixe"), document.querySelector(".dock .dock-cerveau")].filter(Boolean).map(x => x.getBoundingClientRect().top).filter(y => y > 100);
    racine.style.bottom = (bas.length ? innerHeight - Math.min(...bas) + 6 : 120) + "px";
  }
  function appliquer() {
    monter();
    const vue = A.etat && A.etat.seance && A.etat.seance.vue;
    racine.hidden = !(actif() && vue === "accueil");
    document.documentElement.classList.toggle("epure-actif", !racine.hidden);
    bouton();
    if (!racine.hidden) rendre();
  }
  // sur le tableau en cartes : un bouton pour revenir à l'accueil Épure
  function bouton() {
    let b = document.getElementById("ep-retour");
    if (!b) { b = document.createElement("button"); b.id = "ep-retour"; b.textContent = "‹ Accueil Épure"; b.addEventListener("click", () => { reg().accueilEpure = true; sauver(); appliquer(); }); }
    const ul = document.querySelector("#vue-accueil .cx-ul");
    if (ul && b.parentElement !== ul) ul.prepend(b);
    const vue = A.etat && A.etat.seance && A.etat.seance.vue;
    b.hidden = actif() || vue !== "accueil";
  }
  (function demarrer(n) {
    if (!A.app || !A.app.aller || !A.etat || !A.etat.seance) { if (n < 120) setTimeout(() => demarrer(n + 1), 250); return; }
    appliquer();
    try { A.sur && A.sur("vue", () => setTimeout(appliquer, 0)); } catch (e) {}
    setInterval(() => { if (!document.hidden && racine && !racine.hidden) rendre(); }, 5000);
    verifierNova(); setInterval(() => { if (!document.hidden && racine && !racine.hidden) verifierNova(); }, 60e3);
    majMeteo(); setInterval(() => { if (!document.hidden) majMeteo(); }, 10 * 60e3);
    // l'icône météo s'anime quand on regarde l'écran, puis se fige après 15 s sans toucher (pas de chauffe)
    let vu = Date.now(); addEventListener("pointerdown", () => { vu = Date.now(); document.documentElement.classList.remove("ep-calme"); }, { passive: true, capture: true });
    setInterval(() => document.documentElement.classList.toggle("ep-calme", Date.now() - vu > 15000), 3000);   // heure et notifications, sans animation
    addEventListener("resize", () => racine && !racine.hidden && rendre());
  })(0);
  // la journée en quatre puces : salut, prochain rendez-vous, rappels, messages
  function briefDonnees() {
    const jour = new Date().toDateString(), maint = Date.now();
    const ag = ((A.etat && A.etat.agenda) || []).filter(e => e && e.debut && new Date(e.debut).toDateString() === jour).sort((x, y) => x.debut - y.debut);
    const prochain = ag.find(e => (e.fin || e.debut) > maint);
    const rp = ((A.etat && A.etat.rappels) || []).filter(r => r && !r.fait && (!r.quand || new Date(r.quand).toDateString() === jour));
    return { ag, prochain, rp, nl: nonLus() };
  }
  // barre du rythme de la journée (6 h → minuit) : nuit / jour réels, rendez-vous dorés, repère de l'heure
  function rythme() {
    const D0 = new Date(); D0.setHours(6, 0, 0, 0); const debut = D0.getTime(), duree = 18 * 36e5, pc = t => Math.max(0, Math.min(100, (t - debut) / duree * 100));
    const hTxt = x => { if (!x) return null; const t = new Date(x).getTime(); return isNaN(t) ? null : t; };
    let lv = meteo && hTxt(meteo.lever), cc = meteo && hTxt(meteo.coucher);
    if (!lv || new Date(lv).toDateString() !== D0.toDateString()) { const x = new Date(D0); x.setHours(8, 0, 0, 0); lv = x.getTime(); }
    if (!cc || new Date(cc).toDateString() !== D0.toDateString()) { const x = new Date(D0); x.setHours(17, 30, 0, 0); cc = x.getTime(); }
    const D = briefDonnees();
    const rdv = D.ag.map(e => '<i class="ry-rdv" style="left:' + pc(e.debut).toFixed(1) + "%;width:" + Math.max(1.5, pc(e.fin || e.debut + 36e5) - pc(e.debut)).toFixed(1) + '%"></i>').join("");
    return '<span class="ry" aria-hidden="true"><i class="ry-jour" style="left:' + pc(lv).toFixed(1) + "%;width:" + (pc(cc) - pc(lv)).toFixed(1) + '%"></i>' + rdv +
      '<i class="ry-maint" style="left:' + pc(Date.now()).toFixed(1) + '%"></i></span><span class="ry-heures"><b>6 h</b><b>12 h</b><b>18 h</b><b>0 h</b></span>';
  }
  // météo intelligente : un conseil utile tiré des prochaines heures (sinon rien)
  function conseilMeteo() {
    if (!meteo || Date.now() - meteo.t > 3 * 36e5) return null;
    const hs = (meteo.heures || []).slice(0, 12), pluie = hs.find(x => x.p != null && x.p >= 50), c = meteo.code;
    if (c >= 95) return { ic: "⚡", txt: "Orage : évitez les sorties" };
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { ic: "❄", txt: "Neige : routes glissantes" };
    if (c >= 51 && c <= 82) return { ic: "☂", txt: "Pluie en cours : parapluie" };
    if (pluie) return { ic: "☂", txt: "Parapluie vers " + pluie.h + " h" };
    if (meteo.vent != null && meteo.vent >= 40) return { ic: "💨", txt: "Vent fort : prudence" };
    const r = meteo.ressenti != null ? meteo.ressenti : meteo.temp;
    if (r <= 3) return { ic: "🧣", txt: "Couvrez-vous, ressenti " + r + "°" };
    if (meteo.temp >= 28) return { ic: "💧", txt: "Chaleur : pensez à boire" };
    if (c <= 1 && meteo.jour !== false) return { ic: "☀", txt: "Beau temps pour sortir" };
    return null;
  }
  function briefPuces() {
    const D = briefDonnees(), hm = t => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const cs = conseilMeteo();
    return [cs ? '<i class="nb-p nb-salut">' + cs.ic + " " + h(cs.txt) + "</i>" : '<i class="nb-p nb-salut">☀ ' + h(salut()) + "</i>",
      '<i class="nb-p">◷ ' + (D.prochain ? h(hm(D.prochain.debut) + " " + D.prochain.titre) : "Journée libre") + "</i>",
      D.rp.length ? '<i class="nb-p">✓ ' + D.rp.length + " rappel" + (D.rp.length > 1 ? "s" : "") + "</i>" : "",
      D.nl.length ? '<i class="nb-p">✉ ' + D.nl.length + "</i>" : ""].join("");
  }
  /* ---------- Îlot en haut de l'écran : l'activité du moment (guidage, lecture, messages), agrandi d'un toucher.
   * ---------- Now Brief : le résumé de la journée (météo, agenda, rappels, messages, énergie, NOVA), lu par Astra si on veut.
   * Mise à jour toutes les 2 s (en pause écran éteint), texte seulement si quelque chose change : aucune chauffe. */
  let ilot = null, ilotOuvert = false;
  function nonLus() { return ((A.etat && A.etat.notifs) || []).filter(n => !n.lu); }
  function activite() {
    try { const g = A.carte && A.carte.guidageEnCours && A.carte.guidageEnCours(); if (g && g.etape) return { k: "gps", ic: g.etape.signe || "➤", txt: (g.etape.d >= 1000 ? (g.etape.d / 1000).toFixed(1).replace(".", ",") + " km" : Math.round(g.etape.d || 0) + " m"), sous: g.etape.texte || "", fin: g.minutes + " min · " + new Date(g.arrivee).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) }; } catch (e) {}
    const titre = ((document.getElementById("cx-m-titre") || {}).textContent || "").trim();
    if (titre && titre !== "—") return { k: "media", ic: "♪", txt: titre, sous: "En lecture" };
    const nl = nonLus(); if (nl.length) return { k: "notifs", ic: "✉", txt: nl.length + " non lu" + (nl.length > 1 ? "s" : ""), sous: String(nl[nl.length - 1].titre || "").split(" · ")[0] };
    return { k: "repos", ic: "", txt: "", sous: "" };
  }
  function ilotRendre() {
    if (document.hidden) return;
    if (!ilot) {
      ilot = document.createElement("div"); ilot.id = "astra-ilot"; ilot.setAttribute("role", "button"); ilot.setAttribute("aria-label", "Îlot Astra");
      document.body.appendChild(ilot);
      ilot.addEventListener("click", e => {
        const b = e.target.closest("[data-il]");
        if (!b) { ilotOuvert = !ilotOuvert; ilotRendre(); return; }
        const k = b.dataset.il; e.stopPropagation();
        if (k === "brief") { ilotOuvert = false; ilotRendre(); nowBrief(); }
        else if (k === "carte") { ilotOuvert = false; A.app.aller("carte"); }
        else if (k === "notifs") { ilotOuvert = false; A.notifCentre && A.notifCentre.ouvrir && A.notifCentre.ouvrir(); }
        else if (k === "pause" || k === "suivante") { const x = document.querySelector('#cx-media [data-cx-m="' + k + '"]'); x && x.click(); setTimeout(ilotRendre, 400); }
        else if (k === "fermer") { ilotOuvert = false; ilotRendre(); }
      });
      document.addEventListener("click", e => { if (ilotOuvert && ilot && !ilot.contains(e.target)) { ilotOuvert = false; ilotRendre(); } }, true);
    }
    const a = activite();
    let html;
    if (!ilotOuvert) html = a.k === "repos" ? '<span class="il-point"></span>' : '<i class="il-ic">' + h(a.ic) + "</i><b>" + h(a.txt) + "</b>" + (a.k === "media" ? '<span class="il-onde"><i></i><i></i><i></i></span>' : "");
    else {
      const corps = a.k === "gps" ? '<div class="il-l"><i class="il-gros">' + h(a.ic) + "</i><div><b>" + h(a.txt) + "</b><small>" + h(a.sous) + "</small><em>Arrivée " + h(a.fin) + '</em></div></div><div class="il-bt"><button data-il="carte">Voir la carte</button></div>'
        : a.k === "media" ? '<div class="il-l"><i class="il-gros">♪</i><div><b>' + h(a.txt) + '</b><small>En lecture</small></div></div><div class="il-bt"><button data-il="pause" aria-label="Lecture ou pause">❚❚</button><button data-il="suivante" aria-label="Suivant">⏭</button></div>'
        : a.k === "notifs" ? '<div class="il-l"><i class="il-gros">✉</i><div><b>' + h(a.txt) + "</b><small>" + h(a.sous) + '</small></div></div><div class="il-bt"><button data-il="notifs">Ouvrir</button></div>'
        : '<div class="il-l"><i class="il-gros">✦</i><div><b>' + h(salut()) + "</b><small>Rien en cours</small></div></div>";
      html = corps + '<div class="il-bt il-bas"><button data-il="brief">☀ Now Brief</button><button data-il="fermer" aria-label="Réduire">⌃</button></div>';
    }
    const cls = "il-" + a.k + (ilotOuvert ? " ouvert" : "");
    if (ilot.__h !== html) { ilot.innerHTML = html; ilot.__h = html; }
    if (ilot.className !== cls) ilot.className = cls;
  }
  function salut() { const hh = new Date().getHours(); return hh < 5 ? "Bonne nuit" : hh < 12 ? "Bonjour" : hh < 18 ? "Bon après-midi" : "Bonsoir"; }
  function nowBrief() {
    const ancien = document.getElementById("now-brief"); if (ancien) ancien.remove();
    const d = new Date(), jour = d.toDateString(), prenom = (A.etat && A.etat.profil && (A.etat.profil.surnom || A.etat.profil.prenom)) || "";
    const lignes = [], dire = [];
    if (meteo) { const c = CIEL(meteo.code); const cs = conseilMeteo(); lignes.push(["Météo", c[0] + " " + meteo.temp + "° · " + c[1], (cs ? cs.ic + " " + cs.txt + "\n" : "") + "Ressenti " + (meteo.ressenti != null ? meteo.ressenti : meteo.temp) + "° · " + meteo.min + "°/" + meteo.max + "°" + (meteo.pluie != null && meteo.pluie >= 30 ? " · pluie " + meteo.pluie + " %" : "")]); dire.push("Il fait " + meteo.temp + " degrés, " + c[1].toLowerCase() + "." + (cs ? " " + cs.txt.replace(/ : /, ", ") + "." : "")); }
    const ag = ((A.etat && A.etat.agenda) || []).filter(e => e && e.debut && new Date(e.debut).toDateString() === jour).sort((x, y) => x.debut - y.debut);
    lignes.push(["Agenda", ag.length ? ag.length + " rendez-vous" : "Journée libre", ag.slice(0, 3).map(e => new Date(e.debut).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + " " + e.titre + (e.lieu ? " · " + e.lieu : "")).join("\n") || "Rien de prévu aujourd’hui"]);
    dire.push(ag.length ? "Vous avez " + ag.length + " rendez-vous, le premier : " + ag[0].titre + "." : "Votre journée est libre.");
    const rp = ((A.etat && A.etat.rappels) || []).filter(r => r && !r.fait && (!r.quand || new Date(r.quand).toDateString() === jour));
    if (rp.length) { lignes.push(["Rappels", rp.length + " à faire", rp.slice(0, 3).map(r => "• " + r.texte).join("\n")]); dire.push(rp.length + " rappel" + (rp.length > 1 ? "s" : "") + " à faire."); }
    const nl = nonLus(); lignes.push(["Messages", nl.length ? nl.length + " non lu" + (nl.length > 1 ? "s" : "") : "À jour", [...new Set(nl.map(n => String(n.titre || "").split(" · ")[0]).filter(Boolean))].slice(0, 3).join(", ") || "Aucun nouveau message"]);
    if (nl.length) dire.push(nl.length + " message" + (nl.length > 1 ? "s" : "") + " non lu" + (nl.length > 1 ? "s" : "") + ".");
    const en = WIDGETS.find(w => w.k === "energie"); if (en) { const v = en.val(); lignes.push(["Énergie", v[0], v[1]]); }
    if (novaAdr()) lignes.push(["NOVA", nova.etat === "ok" ? "En ligne" : nova.etat === "ko" ? "Hors ligne" : "Vérification…", novaAdr()]);
    const texte = salut() + (prenom ? " " + prenom : "") + ". " + dire.join(" ");
    const b = document.createElement("section"); b.id = "now-brief"; b.setAttribute("role", "dialog"); b.setAttribute("aria-label", "Now Brief");
    const cielBrief = (() => { if (!meteo) return ""; const t = meteo.code <= 1 ? (meteo.jour === false ? "lune" : "soleil") : meteo.code === 2 ? (meteo.jour === false ? "lune-nuage" : "eclaircie") : meteo.code === 3 ? "nuage" : meteo.code <= 48 ? "brume" : meteo.code >= 95 ? "orage" : (meteo.code >= 71 && meteo.code <= 77) || meteo.code === 85 || meteo.code === 86 ? "neige" : "pluie"; const hh = new Date().getHours(); return '<span class="em-ciel em-c-' + t + " em-" + (meteo.jour === false ? "nuit" : hh < 9 ? "aube" : hh >= 17 ? "soir" : "jour") + '" aria-hidden="true"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="pr"></i><i class="fl"></i></span>'; })();
    b.innerHTML = '<div class="nb-feuille"><header><small>NOW BRIEF · ' + h(d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })) + "</small><h2>" + h(salut() + (prenom ? ", " + prenom : "")) + '</h2><button data-nb="fermer" aria-label="Fermer">✕</button></header><div class="nb-cartes">' +
      lignes.map((l, k) => '<div class="nb-carte' + (l[0] === "Météo" ? " nb-meteo" : "") + '">' + (l[0] === "Météo" ? cielBrief : "") + "<small>" + h(l[0]) + "</small><b>" + h(l[1]) + "</b><span>" + h(l[2]).replace(/\n/g, "<br>") + "</span>" + (l[0] === "Météo" ? '<button data-nb="radar">Prévisions et radar ›</button>' : "") + "</div>").join("") +
      '</div><div class="nb-bas"><button data-nb="lire">▶ Écouter le brief</button><button data-nb="astra">Parler à Astra</button></div></div>';
    document.body.appendChild(b);
    b.addEventListener("click", e => { const k = e.target.closest("[data-nb]"); if (!k) { if (e.target === b) b.remove(); return; }
      if (k.dataset.nb === "fermer") b.remove(); else if (k.dataset.nb === "lire") { try { A.cerveau && A.cerveau.dire && A.cerveau.dire(texte); } catch (x) {} } else if (k.dataset.nb === "astra") { b.remove(); A.app.aller("cerveau"); }
      else if (k.dataset.nb === "radar") { b.remove(); const P = racine && racine.querySelector("#ep-prevision"); if (P) { P.hidden = false; rendre(); radarOuvrir(); } } });
  }
  (function demarrerIlot(n) {
    if (!A.app || !A.etat || !A.etat.seance) { if (n < 120) setTimeout(() => demarrerIlot(n + 1), 250); return; }
    ilotRendre(); setInterval(ilotRendre, 2000);
    // mémoire : la carte 3D du widget est libérée une minute après avoir quitté l'accueil
    let cache3d = 0; setInterval(() => { if (racine && racine.hidden) { if (gl && ++cache3d >= 2) { liberer3d(); cache3d = 0; } } else cache3d = 0; }, 30000);   // en pause automatiquement écran éteint (minuteries < 10 s)
  })(0);

  /* ---------- Vue conduite (pendant le guidage) : carte 3D en haut, tableau de bord en bas.
   * Grande vitesse, limitation, route en perspective dont les marquages défilent selon la vitesse, véhicule,
   * rue actuelle, batterie / température / heure. Seul le marquage s'anime (transform), arrêté à l'arrêt ou écran éteint. */
  let cond = null, condV = 0, condLim = null;
  // flèche en relief : épaisseur (face inférieure), deux faces éclairées différemment, arête lumineuse
  const VEHICULE = '<svg viewBox="0 0 120 150" aria-hidden="true"><defs>' +
    '<linearGradient id="cv-gg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fbe7b0"/><stop offset="1" stop-color="#e2b55a"/></linearGradient>' +
    '<linearGradient id="cv-gd" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#c99636"/><stop offset="1" stop-color="#8a6322"/></linearGradient></defs>' +
    '<path d="M60 18 L112 140 L60 114 L8 140 Z" fill="#4a3412"/>' +
    '<path d="M8 128 L8 140 L60 114 L60 102 Z M112 128 L112 140 L60 114 L60 102 Z" fill="#6b4c18"/>' +
    '<path d="M60 6 L8 128 L60 102 Z" fill="url(#cv-gg)"/><path d="M60 6 L112 128 L60 102 Z" fill="url(#cv-gd)"/>' +
    '<path d="M60 6 L60 102" stroke="#fff6dc" stroke-width="2.2" stroke-linecap="round"/><path d="M60 6 L8 128 M60 6 L112 128" stroke="rgba(255,246,220,.7)" stroke-width="1.5" fill="none"/></svg>';
  function conduiteMaj() {
    if (!cond) return;
    const g = A.carte && A.carte.guidageEnCours && A.carte.guidageEnCours();
    const ap = (A.tableau && A.tableau.appareil) || {}; let bat = ap.batterie != null ? ap.batterie : ap.niveau; if (bat != null && bat <= 1) bat = Math.round(bat * 100);
    const rue = (A.geo && A.geo.adresse && (A.geo.adresse.ligne || "")) || "";
    const html = '<div class="cd-haut"><span class="cd-lim' + (condLim ? "" : " vide") + '">' + (condLim ? '<b>' + condLim + "</b>" : "") + '</span><div class="cd-vit"><b>' + Math.round(condV) + '</b><small>km/h</small></div></div>' +
      (rue ? '<span class="cd-rue">' + h(rue) + "</span>" : "") +
      '<div class="cd-bas"><span>' + (bat != null ? '<i class="cd-bat"><i style="width:' + Math.max(4, Math.min(100, bat)) + '%"></i></i>' + bat + " %" : "") + "</span><span>" + (meteo ? meteo.temp + " °C" : "") + "</span><span>" + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + "</span></div>";
    const zone = cond.querySelector(".cd-infos"); if (zone.__h !== html) { zone.innerHTML = html; zone.__h = html; }
    // marquage : vitesse de défilement proportionnelle à la vitesse réelle ; immobile à l'arrêt
    const r = cond.querySelector(".cd-route"); const d = condV > 3 ? Math.max(.18, 36 / condV).toFixed(2) + "s" : "0s";
    if (r.style.getPropertyValue("--defile") !== d) r.style.setProperty("--defile", d);
    r.classList.toggle("arret", condV <= 3);
    // la route s'incline vers le prochain virage quand il approche (moins de 300 m)
    const sg = g && g.etape ? String(g.etape.signe || "") : "", proche = g && g.etape && g.etape.d < 300;
    r.classList.toggle("vire-d", !!proche && /[↱↗➚⤴→↪]/.test(sg)); r.classList.toggle("vire-g", !!proche && /[↰↖⬉⤶←↩]/.test(sg));
  }
  function conduite() {
    const actif = document.documentElement.classList.contains("en-guidage") && reg().vueConduite !== false;
    document.documentElement.classList.toggle("vue-conduite", actif);
    if (!actif) { if (cond) { cond.remove(); cond = null; } return; }
    if (!cond) {
      cond = document.createElement("section"); cond.id = "astra-conduite"; cond.setAttribute("aria-label", "Vue conduite");
      cond.innerHTML = '<div class="cd-route"><div class="cd-sol"><i class="cd-ligne g"><i></i></i><i class="cd-ligne d"><i></i></i></div><div class="cd-halo"></div><div class="cd-vehicule">' + VEHICULE + '</div></div><div class="cd-infos"></div>';
      document.body.appendChild(cond);   // rattaché au corps : rien ne le décale
    }
    const tops = [document.querySelector(".dock .dock-fixe"), document.querySelector(".dock .dock-cerveau")].filter(Boolean).map(x => x.getBoundingClientRect().top).filter(y => y > 100);
    if (tops.length) { const b = Math.max(0, innerHeight - Math.min(...tops) - 4) + "px"; if (cond.style.getPropertyValue("--cd-bas") !== b) { cond.style.setProperty("--cd-bas", b); document.documentElement.style.setProperty("--cd-bas-g", b); } }
    conduiteMaj();
  }
  (function demarrerConduite(n) {
    if (!A.sur) { if (n < 120) setTimeout(() => demarrerConduite(n + 1), 250); return; }
    A.sur("vitesse", v => { if (v) { condV = +v.kmh || 0; condLim = v.limite || null; if (cond) conduiteMaj(); } });
    setInterval(conduite, 1000);   // en pause écran éteint ; rien n'existe hors guidage
  })(0);

  A.epure = { appliquer, rendre, nowBrief };
})();
