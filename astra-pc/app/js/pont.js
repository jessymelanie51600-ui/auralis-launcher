/* Astra PC · pont vers le téléphone (Astra ↔ Astra)
 * Ce fichier prépare sur le PC ce que le module Astra ↔ Astra du téléphone attend (mémoire, voix, dictée, batterie),
 * puis charge ce même module (js/astra-lien.js) : PC et téléphone parlent exactement le même langage chiffré.
 * Il ajoute les parties propres au PC : la carte « Astra ↔ Astra » de l'espace Écosystème, la position du téléphone
 * sur la grande carte de l'espace GPS, et les commandes de la barre Spotlight (Ctrl+K). */
(function () {
  "use strict";
  const PC = window.AstraPC = window.AstraPC || { commandes: [] };
  const CLE = "astra_pc_etat";

  /* ------------------------------------------------------------------ ce qu'Astra attend */
  let etat = {};
  try { etat = JSON.parse(localStorage.getItem(CLE) || "{}") || {}; } catch (e) { etat = {}; }
  etat.reglages = etat.reglages || {};
  etat.profil = etat.profil || {};
  const fold = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’']/g, " ").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const ecouter = cb => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { PC.toast && PC.toast("Dictée non disponible sur ce navigateur."); return; }
    try { const r = new SR(); r.lang = "fr-FR"; r.onresult = e => cb(e.results[0][0].transcript); r.onerror = () => cb(""); r.start(); } catch (e) { cb(""); }
  };
  const appareil = { batterie: null, charge: false };
  if (navigator.getBattery) navigator.getBattery().then(b => { const m = () => { appareil.batterie = Math.round(b.level * 100); appareil.charge = b.charging; }; m(); b.addEventListener("levelchange", m); b.addEventListener("chargingchange", m); }).catch(() => {});

  const A = window.A = window.A || {
    etat,
    sauver() { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) {} },
    fold,
    haptique() {},
    cerveau: { dire: t => { if (t) { PC.parler && PC.parler(t); PC.toast && PC.toast(t); } }, repondre: () => undefined },
    voix: { ecouter, dire: t => PC.parler && PC.parler(t) },
    tableau: { appareil },
    geo: null,
  };

  /* ------------------------------------------------------------------ le module partagé avec le téléphone */
  const s = document.createElement("script");
  s.src = "js/astra-lien.js";
  s.onload = demarrer;
  document.body.appendChild(s);

  function demarrer() {
    const L = window.A.astraLien; if (!L) return;
    PC.pont = { ouvrir: L.ouvrir, envoyer: L.envoyer };

    // commandes Spotlight : « dis à Léa que… », « où est Léa », « ouvre Astra à Astra », « partage ma position »
    PC.commandes.push(cmd => {
      const r = A.cerveau.repondre(cmd);
      if (r && typeof r.then === "function") { r.then(t => t && PC.toast && PC.toast(t)); return "Astra ↔ Astra"; }
      return null;
    });

    rendreCarte(); setInterval(rendreCarte, 5000);
    setInterval(majCarteLeaflet, 5000);
    if (PC.bus) PC.bus.on("WORKSPACE", () => setTimeout(majCarteLeaflet, 400));
  }

  /* ------------------------------------------------------------------ carte « Astra ↔ Astra » de l'espace Écosystème */
  const h = x => String(x == null ? "" : x).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ilya = t => { const s = Math.round((Date.now() - t) / 1000); return s < 45 ? "à l’instant" : s < 3600 ? "il y a " + Math.round(s / 60) + " min" : s < 86400 ? "il y a " + Math.round(s / 3600) + " h" : "le " + new Date(t).toLocaleDateString("fr-FR"); };
  function rendreCarte() {
    const L = window.A.astraLien, box = document.getElementById("pontCarte"), badge = document.getElementById("telBadge");
    if (!L || !box) return;
    const relie = L.pret(), e = L.etat(), s = e.autre, nom = L.nom() || "votre téléphone", enLigne = s && Date.now() - s.t < 150000;
    if (badge) { badge.textContent = !relie ? "Non relié" : enLigne ? "En ligne" : s ? "Vu " + ilya(s.t) : "Relié"; badge.className = "pilule" + (enLigne ? " ok" : ""); }
    rendreMessages(L, relie, nom);
    let html;
    if (!relie) {
      html = '<div class="liste"><div class="ligne" style="flex-direction:column;align-items:flex-start"><b>Reliez ce PC à votre Astra</b>' +
        '<small class="note">Messages, position et état de votre téléphone, chiffrés de bout en bout. Même base Firebase et même code que sur le téléphone.</small></div></div>' +
        '<button type="button" class="bouton plein" data-pont="ouvrir">Relier mon téléphone</button>';
    } else {
      const fil = L.fil(3).map(m => '<div class="ligne" style="justify-content:flex-start"><b>' + h(m.de === (L.moi() || {}).id ? "Vous" : (m.nom || nom)) + "</b><span class=\"note\">" +
        h(m.type === "texte" ? m.texte : m.type === "vocal" ? "message vocal" + (m.texte ? " · « " + m.texte + " »" : "") : "✦ pense à vous") + "</span></div>").join("");
      html = '<div class="diag">' +
        '<div><small>RELIÉ À</small><b>' + h(nom) + '</b><span class="note" style="display:block">' + (enLigne ? "En ligne · " + h(s.activite || "") : s ? "Vu " + ilya(s.t) : "En attente") + "</span></div>" +
        '<div><small>TÉLÉPHONE</small><b>' + (s && s.bat != null ? s.bat + " %" + (s.charge ? " ⚡" : "") : "—") + "</b><span class=\"note\" style=\"display:block\">" + (s && s.pos ? "Position " + ilya(s.pos.t) : "Position non partagée") + "</span></div></div>" +
        (fil ? '<div class="liste">' + fil + "</div>" : "") +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="bouton plein" data-pont="ouvrir">Ouvrir Astra ↔ Astra</button>' +
        '<button type="button" class="bouton" data-pont="carte">Voir sur la carte</button></div>';
    }
    if (box.__html !== html) { box.innerHTML = html; box.__html = html; }
  }
  function rendreMessages(L, relie, nom) {
    const zone = document.getElementById("msgPont"); if (!zone) return;
    const moi = (L.moi() || {}).id, fil = relie ? L.fil(40) : [];
    const html = !relie ? '<div class="note">Reliez votre téléphone pour échanger messages et vocaux (Alt+A).</div>'
      : !fil.length ? '<div class="note">Aucun message pour l’instant.</div>'
      : fil.map(m => '<div class="msg' + (m.de === moi ? " moi" : "") + '"><b>' + h(m.de === moi ? "Vous" : (m.nom || nom)) + "</b>" +
          h(m.type === "texte" ? m.texte : m.type === "vocal" ? "🎙 message vocal" + (m.texte ? " · « " + m.texte + " »" : "") : "✦ pense à vous") +
          ' <small>' + new Date(m.t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + "</small></div>").join("");
    if (zone.__html !== html) { zone.innerHTML = html; zone.__html = html; zone.scrollTop = 1e9; }
    const nl = (window.A.etat.astraLien || {}).nonLus || 0, u = document.getElementById("railNonLus");
    if (u) { u.hidden = !nl; u.textContent = nl; }
    const re = document.getElementById("relaisEtat"), rl = document.getElementById("relaisListe");
    if (rl && !rl.__init) { rl.__init = 1; rl.innerHTML = '<div class="note">Les notifications WhatsApp, Messenger, Snapchat et SMS de votre téléphone apparaîtront ici dès que le relais sera activé sur le téléphone (prochaine mise à jour d’Astra mobile). Rien n’est inventé en attendant.</div>'; }
    if (re) re.textContent = relie ? "en attente du téléphone" : "téléphone non relié";
  }

  document.addEventListener("click", e => {
    const b = e.target.closest("[data-pont]"); if (!b) return;
    if (b.dataset.pont === "ouvrir") window.A.astraLien && window.A.astraLien.ouvrir();
    if (b.dataset.pont === "carte") { PC.aller && PC.aller("gps"); setTimeout(() => majCarteLeaflet(true), 500); }
  });

  /* ------------------------------------------------------------------ téléphone sur la grande carte (espace GPS) */
  let marqueur = null, trace = null;
  function majCarteLeaflet(centrer) {
    const L = window.A.astraLien, carte = PC.carte && document.getElementById("ws-carte") && document.getElementById("ws-carte").classList.contains("actif") ? PC.carte() : null;
    if (!L || !carte || typeof window.L === "undefined") return;
    const pts = (L.trace() || []).filter(p => p && p.lat != null);
    if (!pts.length) return;
    const der = pts[pts.length - 1], nom = L.nom() || "Téléphone";
    if (!marqueur) {
      const icone = window.L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13],
        html: '<div class="pc-tel-marqueur"><i></i></div>' });
      marqueur = window.L.marker([der.lat, der.lon], { icon: icone, zIndexOffset: 900 }).addTo(carte);
      trace = window.L.polyline([], { color: "#8b5cf6", weight: 4, opacity: 0.8, lineJoin: "round" }).addTo(carte);
    }
    marqueur.setLatLng([der.lat, der.lon]);
    marqueur.bindTooltip(h(nom) + " · " + ilya(der.t), { direction: "top", offset: [0, -14] });
    trace.setLatLngs(pts.map(p => [p.lat, p.lon]));
    if (centrer) carte.setView([der.lat, der.lon], Math.max(carte.getZoom(), 14));
  }
})();
