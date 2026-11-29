/* Astra PC · widgets de l'accueil (ceux de l'accueil du téléphone, en version écran large)
 * Toutes les valeurs viennent du PC ou de vos données : horloge, batterie, réseau, tâches, agenda, temps passé
 * dans Astra PC aujourd'hui, messages Astra ↔ Astra, dernier trajet calculé, météo d'Open-Meteo. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const lire = (k, d) => { try { const v = JSON.parse(localStorage.getItem("astra_pc_" + k)); return v == null ? d : v; } catch (e) { return d; } };
  const ecrire = (k, v) => { try { localStorage.setItem("astra_pc_" + k, JSON.stringify(v)); } catch (e) {} };
  const hm = d => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const PC = window.AstraPC || {};

  /* temps passé dans Astra PC aujourd'hui (fenêtre visible) */
  let ecran = lire("ecran", { j: "", s: 0 });
  if (ecran.j !== new Date().toDateString()) ecran = { j: new Date().toDateString(), s: 0 };
  setInterval(() => { if (!document.hidden) { ecran.s += 10; ecrire("ecran", ecran); } }, 10000);

  /* batterie du PC */
  const bat = { n: null, charge: false };
  if (navigator.getBattery) navigator.getBattery().then(b => { const m = () => { bat.n = Math.round(b.level * 100); bat.charge = b.charging; rendre(); }; m(); b.addEventListener("levelchange", m); b.addEventListener("chargingchange", m); }).catch(() => {});

  function jauge(id, v) { const c = $(id); if (!c) return; const L = 2 * Math.PI * 26; c.style.strokeDasharray = L; c.style.strokeDashoffset = L * (1 - Math.max(0, Math.min(1, v))); }

  function rendre() {
    const d = new Date(), hh = d.getHours();
    $("wHeure").textContent = hm(d); $("wSec").textContent = String(d.getSeconds()).padStart(2, "0");
    const sem = (() => { const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const j = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - j); return Math.ceil(((x - new Date(Date.UTC(x.getUTCFullYear(), 0, 1))) / 864e5 + 1) / 7); })();
    $("wDate").textContent = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) + " · semaine " + sem;
    $("wBatterie").textContent = bat.n == null ? "secteur" : bat.n + " %" + (bat.charge ? " ⚡" : "");
    $("wReseau").textContent = navigator.onLine ? "En ligne" : "Hors ligne";

    // interface du moment
    const moment = hh < 6 ? ["Cette nuit", "nuit", "Astra veille en silence."] : hh < 12 ? ["Ce matin", "matin", "Votre journée commence : voici l’essentiel."] : hh < 18 ? ["Cet après-midi", "après-midi", "J’ai adapté l’accueil à votre après-midi."] : hh < 22 ? ["Ce soir", "soirée", "Fin de journée : ce qui reste ce soir."] : ["Cette nuit", "nuit", "Pensez à vous reposer."];
    $("wMomentTitre").textContent = moment[0]; $("wMomentPuce").textContent = moment[1]; $("wMomentTexte").textContent = moment[2];
    const taches = lire("taches", []), faites = taches.filter(t => t.fait).length;
    jauge("wJBat", bat.n == null ? 1 : bat.n / 100); $("wJBatTxt").textContent = bat.n == null ? "—" : bat.n + "%";
    jauge("wJTache", taches.length ? faites / taches.length : 0); $("wJTacheTxt").textContent = taches.length ? faites + "/" + taches.length : "0";

    // ma journée
    const agenda = lire("agenda", []).filter(a => a.j === new Date().toDateString()).sort((a, b) => a.h.localeCompare(b.h));
    const prochain = agenda.find(a => a.h >= hm(d));
    $("wTAgenda").textContent = prochain ? prochain.h : agenda.length ? "Fini" : "Libre";
    $("wTAgenda2").textContent = prochain ? prochain.texte : agenda.length ? "tout est passé" : "rien de prévu";
    $("wTTaches").textContent = taches.length - faites;
    const mn = Math.round(ecran.s / 60); $("wTEcran").textContent = mn < 60 ? mn + " min" : Math.floor(mn / 60) + " h " + String(mn % 60).padStart(2, "0");

    // fil de la journée : agenda, messages Astra ↔ Astra du jour, repère « maintenant »
    const L = window.A && A.astraLien, aujourd = new Date().toDateString();
    const evts = agenda.map(a => ({ h: a.h, t: "◷ " + a.texte }));
    if (L && L.pret()) L.fil(30).filter(m => new Date(m.t).toDateString() === aujourd).forEach(m => evts.push({ h: hm(new Date(m.t)), t: (m.de === (L.moi() || {}).id ? "↗ Vous : " : "✉ " + (m.nom || L.nom()) + " : ") + (m.type === "texte" ? m.texte : m.type === "vocal" ? "message vocal" : "✦ pense à vous") }));
    const tr = lire("dernierTrajet", null); if (tr && new Date(tr.t).toDateString() === aujourd) evts.push({ h: hm(new Date(tr.t)), t: "⌖ Trajet vers " + tr.dest });
    evts.push({ h: hm(d), t: "maintenant", maintenant: true });
    evts.sort((a, b) => a.h.localeCompare(b.h));
    $("wFilDate").textContent = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    const fil = evts.length > 1 ? evts.slice(-9).map(e => '<li class="' + (e.maintenant ? "maintenant" : e.h < hm(d) ? "passe" : "") + '"><b>' + h(e.h) + "</b><span>" + h(e.t) + "</span></li>").join("")
      : '<li class="maintenant"><b>' + hm(d) + "</b><span>Journée libre : ajoutez un rendez-vous dans l’agenda ou dites « rappelle-moi… ».</span></li>";
    if ($("wFil").__html !== fil) { $("wFil").innerHTML = fil; $("wFil").__html = fil; }

    // notifications, navigation
    var nl = ((window.A && A.etat && A.etat.astraLien) || {}).nonLus || 0;
    $("wNotif").textContent = nl ? nl + " message" + (nl > 1 ? "s" : "") + " non lu" + (nl > 1 ? "s" : "") : "Aucun message non lu";
    $("wTrajet").textContent = tr ? tr.mn + " min vers " + tr.dest : "Aucun trajet";

    // conseil d'Astra, à partir de vos données
    const m = lire("meteoHeures", []), pluie = m.slice(0, 4).find(x => x.pluie >= 55);
    const conseil = bat.n != null && bat.n <= 20 && !bat.charge ? "Batterie à " + bat.n + " % : branchez le chargeur."
      : prochain && prochain.h <= hm(new Date(Date.now() + 3600e3)) ? "Rendez-vous à " + prochain.h + " : " + prochain.texte + "."
      : pluie ? "Pluie probable vers " + pluie.t.slice(11, 16) + " (" + pluie.pluie + " %) : prévoyez de quoi vous couvrir."
      : taches.length - faites ? (taches.length - faites) + " tâche" + (taches.length - faites > 1 ? "s" : "") + " à faire, à commencer par « " + taches.find(t => !t.fait).texte + " »."
      : mn >= 120 ? "Plus de deux heures d’écran : une pause de quelques minutes vous fera du bien."
      : "Tout est calme. Dites « Ctrl+K » pour me demander quelque chose.";
    $("wConseil").textContent = conseil;

    intelligent({ d, hh, bat, prochain, nl, pluie, taches, faites, mn, conseil });
  }

  /* widget intelligent : Astra choisit ce qui compte le plus maintenant, à partir de vos vraies données, avec l'action utile */
  function intelligent(c) {
    const R = window.AstraRadio, enCours = R && R.actuelle(), jeux = (window.ASTRA_JEUX && ASTRA_JEUX.jeux) || [];
    const recent = jeux.filter(j => j.joue && Date.now() - new Date(j.joue) < 4 * 864e5).sort((a, b) => new Date(b.joue) - new Date(a.joue))[0];
    const choix = [
      c.bat.n != null && c.bat.n <= 20 && !c.bat.charge && ["Batterie", "Il reste " + c.bat.n + " % de batterie : branchez le chargeur.", null],
      window.AstraArena && AstraArena.direct() && (m => ["En direct", m.dom.nom + " " + (m.dom.score ?? 0) + " – " + (m.ext.score ?? 0) + " " + m.ext.nom + " · " + m.detail, ["Voir le match", () => PC.aller("arena")]])(AstraArena.direct()),
      c.prochain && c.prochain.h <= hm(new Date(Date.now() + 3600e3)) && ["Rendez-vous", "À " + c.prochain.h + " : " + c.prochain.texte + ".", ["Voir l’agenda", () => { $("agTexte").scrollIntoView({ behavior: "smooth", block: "center" }); }]],
      window.AstraNotifs && AstraNotifs.derniere() && (n => [n.app, n.titre + (n.texte ? " : " + n.texte.slice(0, 90) : ""), ["Voir", () => PC.aller("messages")]])(AstraNotifs.derniere()),
      c.nl && ["Messages", c.nl + " message" + (c.nl > 1 ? "s" : "") + " de votre téléphone vous attend" + (c.nl > 1 ? "ent" : "") + ".", ["Lire", () => PC.aller("messages")]],
      c.pluie && ["Météo", "Pluie probable vers " + c.pluie.t.slice(11, 16) + " (" + c.pluie.pluie + " %).", null],
      enCours && ["En direct", enCours + " est à l’antenne.", ["Couper", () => R.arreter()]],
      c.hh >= 6 && c.hh < 10 && R && ["Matinale", "C’est l’heure des infos du matin.", ["Écouter franceinfo", () => R.jouer("franceinfo")]],
      c.hh >= 18 && recent && recent.lancer && ["Détente", "Reprendre " + recent.nom + " ? Dernière partie " + (Date.now() - new Date(recent.joue) < 864e5 ? "aujourd’hui" : "il y a " + Math.ceil((Date.now() - new Date(recent.joue)) / 864e5) + " jours") + ".", ["Jouer", () => { location.href = recent.lancer; }]],
      c.taches.length - c.faites && ["À faire", "« " + c.taches.find(t => !t.fait).texte + " »" + (c.taches.length - c.faites > 1 ? " et " + (c.taches.length - c.faites - 1) + " autre" + (c.taches.length - c.faites > 2 ? "s" : "") : "") + ".", ["Voir", () => $("tacheInput").scrollIntoView({ behavior: "smooth", block: "center" })]],
      c.mn >= 120 && ["Pause", "Plus de deux heures d’écran aujourd’hui : quelques minutes de pause ?", ["Minuteur Focus", () => $("btnFocus").click()]],
      c.hh >= 21 && R && !enCours && ["Soirée", "Un peu de musique douce pour finir la journée ?", ["Écouter FIP", () => R.jouer("FIP")]],
    ].find(Boolean);
    const chat = lire("chat", []), der = [...chat].reverse().find(x => !x.moi);
    const [sur, texte, action] = choix || ["Astra", der ? der.texte.slice(0, 140) + (der.texte.length > 140 ? "…" : "") : "Tout est calme. Ctrl+K pour me demander quelque chose.", null];
    $("wAstraSur").textContent = "ASTRA · " + sur.toUpperCase();
    $("wAstraTexte").textContent = texte;
    const b = $("wAstraAction"); b.hidden = !action;
    if (action) { b.textContent = action[0]; b.onclick = e => { e.stopPropagation(); action[1](); rendre(); }; }
  }

  $("wAstra").addEventListener("click", e => { if (!e.target.closest("button")) PC.aller && PC.aller("astra"); });
  $("wAstra").addEventListener("keydown", e => { if (e.key === "Enter") PC.aller && PC.aller("astra"); });
  document.addEventListener("click", e => { const a = e.target.closest("[data-aller]"); if (a && PC.aller) PC.aller(a.dataset.aller); });
  rendre(); setInterval(() => { if (!document.hidden) rendre(); }, 1000);
})();
