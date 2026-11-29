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
      '<button class="ep-astra" data-ep="astra"><i></i><span id="ep-astra">Astra est là.</span></button></header>' +
      '<div class="ep-widgets" id="ep-widgets"></div>' +
      '<ol class="ep-fil" id="ep-fil" hidden></ol>' +
      '<ol class="ep-liste" id="ep-liste"></ol>' +
      '<nav class="ep-bas"><button data-ep="tableau">Tableau</button><button data-ep="applis">Applis</button></nav>' +
      '<div class="ep-alpha" id="ep-alpha" aria-label="Applications par lettre"></div><div class="ep-bulle" id="ep-bulle" hidden></div>';
    document.body.appendChild(racine);
    lettres = racine.querySelector("#ep-alpha"); bulle = racine.querySelector("#ep-bulle");
    racine.addEventListener("click", clic);
    // alphabet : toucher ou glisser sur les lettres
    const choisir = e => { const t = e.touches ? e.touches[0] : e; const el = document.elementFromPoint(t.clientX, t.clientY); if (el && el.dataset && el.dataset.l) montrerLettre(el.dataset.l, el); };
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
    const b = e.target.closest("[data-ep],[data-fav],[data-paquet]"); if (!b) { bulle.hidden = true; return; }
    if (b.dataset.paquet != null) { const a = applis().find(x => (x.paquet || "") === b.dataset.paquet && x.nom === b.dataset.nom); bulle.hidden = true; if (a) lancer(a); return; }
    if (b.dataset.w) { const w = WIDGETS.find(x => x.k === b.dataset.w); if (w) { w.faire(); setTimeout(rendre, 300); } return; }
    if (b.dataset.fav != null) { const f = visibles[+b.dataset.fav]; if (!f) return; if (f.astra) f.faire(); else if (f.a) lancer(f.a); return; }
    const k = b.dataset.ep;
    if (k === "tableau") { reg().accueilEpure = false; sauver(); appliquer(); }
    else if (k === "applis") A.app.tiroir(true);
    else if (k === "astra") A.app.aller("cerveau");
    else if (k === "horloge") A.app.aller("agenda");
  }

  /* ---------- 4 widgets : météo, agenda, activité, ambiance (valeurs lues dans l'accueil d'Astra) */
  const texte = s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; };
  const montrerTableau = () => { reg().accueilEpure = false; sauver(); appliquer(); };
  const WIDGETS = [
    { k: "meteo", sur: "Météo", val: () => { const M = A.meteo && A.meteo.donnees, c = M && (M.current || M.current_weather); if (c && (c.temperature_2m != null || c.temperature != null)) { const d = M.daily; return [Math.round(c.temperature_2m != null ? c.temperature_2m : c.temperature) + "°", d && d.temperature_2m_max ? Math.round(d.temperature_2m_min[0]) + "° / " + Math.round(d.temperature_2m_max[0]) + "°" : ""]; } const t = [...document.querySelectorAll("#uc-tete b")].map(b => b.textContent.trim()).find(x => /°/.test(x)) || "--°"; const e = (document.querySelector("#uc-tete .emo") || {}).textContent || ""; return [(e + " " + t).trim(), texte("#uc-tete .uc-ville, #uc-tete [class*=lieu]")]; }, faire: montrerTableau },
    { k: "agenda", sur: "Agenda", val: () => { const v = texte("#uc-t1 b") || "Libre"; const s = texte("#uc-t1 span"); return [v, /rien de pr/i.test(s) ? "" : s]; }, faire: () => A.app.aller("agenda"), dispo: () => !!document.getElementById("vue-agenda") },
    { k: "activite", sur: "Activité", val: () => { const t3 = document.querySelectorAll(".uc-jour .uc-tuile")[2]; const e = t3 ? (t3.querySelector("b") || {}).textContent || "" : ""; return [(texte("#uc-t2 b") || "0") + " pas", e ? "écran " + e.trim() : ""]; }, faire: () => A.app.aller("activite"), dispo: () => !!document.getElementById("vue-activite") },
    { k: "ambiance", sur: "Ambiance", val: () => [texte("#amb-cadre .amb-nom") || "Ambiance", document.querySelector("#amb-cadre.joue") ? "❚❚ en écoute" : "▶"], faire: () => { const b = document.querySelector("#amb-cadre .amb-jouer"); if (b) b.click(); }, dispo: () => !!document.querySelector("#amb-cadre .amb-jouer") },
  ];

  /* ---------- affichage */
  let visibles = [];
  function rendre() {
    if (!racine || racine.hidden) return;
    const d = new Date();
    racine.querySelector("#ep-h").textContent = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const meteo = (document.querySelector("#uc-tete .uc-meteo, #uc-tete [class*=meteo]") || {}).textContent || "";
    const bat = (document.querySelector("#uc-tete [class*=batt], #uc-tete [class*=bat]") || {}).textContent || "";
    racine.querySelector("#ep-date").textContent = [d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }), meteo.replace(/\s+/g, " ").trim().slice(0, 18), bat.replace(/\s+/g, " ").trim()].filter(x => x && !/--/.test(x)).join(" · ");
    const dit = (document.getElementById("cerveau-dernier") || {}).textContent || "";
    racine.querySelector("#ep-astra").textContent = dit.trim() ? dit.trim().replace(/^…\s*/, "") : "Astra est là. Touchez pour lui parler.";
    const auj = new Date().toDateString(), maint = Date.now();
    const evts = [].concat(
      (A.etat.agenda || []).filter(e => e && e.debut && new Date(e.debut).toDateString() === auj && (e.fin || e.debut) > maint - 36e5).map(e => ({ t: e.debut, txt: e.titre + (e.lieu ? " · " + e.lieu : ""), k: "rdv" })),
      (A.etat.rappels || []).filter(r => r && !r.fait && r.quand && new Date(r.quand).toDateString() === auj && r.quand > maint - 6e5).map(r => ({ t: r.quand, txt: r.texte || r.titre || "Rappel", k: "rappel" }))
    ).sort((a, b) => a.t - b.t).slice(0, 3);
    const F = racine.querySelector("#ep-fil"), fh = evts.map(e => '<li class="' + e.k + (e.t < maint ? " passe" : "") + '"><button data-ep="horloge"><time>' + new Date(e.t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + "</time><i></i><span>" + h(e.txt) + "</span></button></li>").join("");
    if (F.__h !== fh) { F.innerHTML = fh; F.__h = fh; } F.hidden = !evts.length;
    const ws = WIDGETS.filter(w => !w.dispo || w.dispo());
    const wh = ws.map(w => { const [v, s] = w.val(); return '<button class="ep-w ep-w-' + w.k + (w.k === "ambiance" && document.querySelector("#amb-cadre.joue") ? " joue" : "") + '" data-w="' + w.k + '"><small>' + h(w.sur) + "</small><b>" + h(v) + "</b>" + (s ? "<span>" + h(s) + "</span>" : "") + "</button>"; }).join("");
    const W = racine.querySelector("#ep-widgets"); if (W.__h !== wh) { W.innerHTML = wh; W.__h = wh; }
    visibles = FAVORIS.map(f => Object.assign({}, f, { a: f.appli ? trouver(f.appli) : null })).filter(f => !f.cache && (f.astra ? f.dispo() : !!f.a));
    const L = racine.querySelector("#ep-liste");
    const place = Math.max(0, Math.floor((L.clientHeight || 0) / 46) - visibles.length);
    if (place > 0) {
      const deja = new Set(visibles.filter(f => f.a).map(f => f.a.paquet + "|" + f.a.nom));
      applis().filter(a => !deja.has(a.paquet + "|" + a.nom)).slice(0, place).forEach(a => visibles.push({ nom: a.nom, a }));
    }
    L.innerHTML = visibles.map((f, i) => {
      const N = f.astra ? { n: 0, der: null } : derniereNotif(f, f.a), sous = N.der ? ((N.der.titre ? N.der.titre + " : " : "") + (N.der.texte || "")) : f.etat ? f.etat() : "";
      return '<li><button data-fav="' + i + '"' + (f.astra ? ' class="astra"' : "") + ">" + (f.a && icone(f.a) ? '<img alt="" src="' + h(icone(f.a)) + '">' : f.astra ? "<i></i>" : "") +
        '<span><b>' + h(f.nom) + "</b>" + (sous ? "<small>" + h(sous.slice(0, 70)) + "</small>" : "") + "</span>" + (N.n ? "<em>" + N.n + "</em>" : "") + "</button></li>";
    }).join("");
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
    if (!b) { b = document.createElement("button"); b.id = "ep-retour"; b.textContent = "Épure"; b.addEventListener("click", () => { reg().accueilEpure = true; sauver(); appliquer(); }); document.body.appendChild(b); }
    const vue = A.etat && A.etat.seance && A.etat.seance.vue;
    b.hidden = actif() || vue !== "accueil";
  }
  (function demarrer(n) {
    if (!A.app || !A.app.aller || !A.etat || !A.etat.seance) { if (n < 120) setTimeout(() => demarrer(n + 1), 250); return; }
    appliquer();
    try { A.sur && A.sur("vue", () => setTimeout(appliquer, 0)); } catch (e) {}
    setInterval(() => { if (!document.hidden && racine && !racine.hidden) rendre(); }, 5000);   // heure et notifications, sans animation
    addEventListener("resize", () => racine && !racine.hidden && rendre());
  })(0);
  A.epure = { appliquer, rendre };
})();
