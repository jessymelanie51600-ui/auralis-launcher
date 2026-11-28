/* Astra · fil de la journée (timeline)
 * Sur l'accueil, une ligne de temps qui réunit ce qu'Astra sait de votre journée :
 * réveil, rendez-vous de l'agenda, rappels, messages reçus, avec un repère « maintenant ».
 * Chaque étape est reliée à Astra : toucher un rendez-vous ouvre l'agenda, un message ouvre la conversation.
 * Lit A.etat (agenda, rappels, notifs) et A.nuit.prochaine() ; mis à jour à la minute, rien écran caché. */
(function () {
  "use strict";
  const A = window.A;
  if (!A) return;
  const MESSAGERIES = /whatsapp|snap|messenger|sms|instagram|telegram|signal|discord/;
  const h = x => (A.h ? A.h(String(x ?? "")) : String(x ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"));
  const hm = t => (A.hm ? A.hm(t) : new Date(t).toTimeString().slice(0, 5));
  const source = n => { try { return A.notifCentre && A.notifCentre.source ? A.notifCentre.source(n) : ""; } catch (e) { return ""; } };
  const nomApp = s => ({ whatsapp: "WhatsApp", snap: "Snapchat", messenger: "Messenger", sms: "SMS", instagram: "Instagram", telegram: "Telegram", signal: "Signal", discord: "Discord" }[s] || s);
  const qui = n => (String(n.titre || "").split(/\s*·\s*/).filter(Boolean).filter(x => !/^(whatsapp|messenger|snapchat|instagram|messages?|sms)$/i.test(x))[0] || "?").slice(0, 30);
  let dernier = "";

  function etapes() {
    const d0 = new Date(); d0.setHours(0, 0, 0, 0);
    const debut = d0.getTime(), fin = debut + 864e5, now = Date.now(), l = [];
    try { const r = A.nuit && A.nuit.prochaine && A.nuit.prochaine(); if (r && r.quand >= debut && r.quand < fin) l.push({ t: r.quand, type: "reveil", ico: "⏰", titre: "Réveil", sous: r.nom || "", cmd: "mes alarmes" }); } catch (e) {}
    (A.etat.agenda || []).forEach(e => { if (e && e.debut >= debut && e.debut < fin) l.push({ t: e.debut, type: "rdv", ico: "▦", titre: String(e.titre || "Rendez-vous").slice(0, 40), sous: e.lieu ? String(e.lieu).slice(0, 30) : "", cmd: "mon agenda" }); });
    (A.etat.rappels || []).forEach(r => { if (r && !r.fait && r.quand >= debut && r.quand < fin) l.push({ t: r.quand, type: "rappel", ico: "◷", titre: String(r.texte || "Rappel").slice(0, 40), sous: "Rappel", cmd: "mes rappels" }); });
    // messages du jour : un repère par conversation (le plus récent), au plus 4
    const vus = {};
    (A.etat.notifs || []).filter(n => (n.t || 0) >= debut && (n.t || 0) <= now && MESSAGERIES.test(source(n))).sort((a, b) => b.t - a.t).forEach(n => {
      const s = source(n), q = qui(n), k = s + "|" + q;
      if (vus[k] || Object.keys(vus).length >= 4) return;
      vus[k] = 1;
      l.push({ t: n.t, type: "msg", ico: "✉", titre: q, sous: nomApp(s) + " · " + String(n.texte || "").slice(0, 40), app: s, qui: q, neuf: !n.lu });
    });
    return l.sort((a, b) => a.t - b.t);
  }

  function rendre() {
    const u = document.querySelector("#vue-accueil .st-ultime .ul");
    if (!u || document.hidden) return;
    let w = u.querySelector("#cx-journee");
    if (!w) {
      w = document.createElement("section");
      w.id = "cx-journee"; w.className = "cx-journee";
      w.setAttribute("aria-label", "Fil de la journée");
      w.addEventListener("click", clic);
      u.appendChild(w);
      A.interface && A.interface.auto && setTimeout(() => A.interface.auto(true), 0);   // le moteur de contexte place le nouveau bloc
    }
    const l = etapes(), now = Date.now();
    const cle = l.map(e => e.type + e.t + e.titre + (e.neuf ? 1 : 0)).join("|") + "|" + Math.floor(now / 6e4);
    if (cle === dernier) return;
    dernier = cle;
    const d = new Date();
    let html = '<header><small>FIL DE LA JOURNÉE</small><b>' + h(d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })) + "</b></header>";
    if (!l.length) {
      html += '<p class="cj-vide">Journée libre. Dites « rappelle-moi de… » ou ajoutez un rendez-vous, il apparaîtra ici.</p><div class="cj-act"><button type="button" data-cj-dire="mon agenda">Ajouter un rendez-vous</button><button type="button" data-cj-champ="rappelle-moi de ">Créer un rappel</button></div>';
    } else {
      let marque = false;
      html += '<ol class="cj-fil">';
      l.forEach(e => {
        if (!marque && e.t > now) { html += '<li class="cj-maintenant" aria-label="Maintenant"><i></i><span>Maintenant · ' + hm(now) + "</span></li>"; marque = true; }
        const attr = e.type === "msg" ? ' data-cj-app="' + h(e.app) + '" data-cj-qui="' + h(e.qui) + '"' : e.cmd ? ' data-cj-dire="' + h(e.cmd) + '"' : "";
        html += '<li class="cj-e ' + e.type + (e.t <= now ? " passe" : "") + (e.neuf ? " neuf" : "") + '"><button type="button"' + attr + '><time>' + hm(e.t) + '</time><i aria-hidden="true">' + e.ico + "</i><span><b>" + h(e.titre) + "</b>" + (e.sous ? "<small>" + h(e.sous) + "</small>" : "") + "</span></button></li>";
      });
      if (!marque) html += '<li class="cj-maintenant" aria-label="Maintenant"><i></i><span>Maintenant · ' + hm(now) + "</span></li>";
      html += "</ol>";
    }
    w.innerHTML = html;
  }

  function clic(ev) {
    const m = ev.target.closest("[data-cj-app]");
    if (m) { try { A.espaces.ouvrir(m.dataset.cjApp, m.dataset.cjQui); } catch (e) {} return; }
    const d = ev.target.closest("[data-cj-dire]");
    if (d) { try { A.cerveau.repondre(d.dataset.cjDire); } catch (e) {} return; }
    const c = ev.target.closest("[data-cj-champ]");
    if (c) { const f = document.getElementById("champ-accueil") || document.getElementById("champ"); if (f) { f.value = c.dataset.cjChamp; f.focus(); } }
  }

  (function attendre(k) {
    if (A.etat && document.querySelector("#vue-accueil .st-ultime .ul")) {
      rendre();
      setInterval(rendre, 60e3);
      ["notif-arrivee", "directs", "vue"].forEach(n => A.sur && A.sur(n, () => setTimeout(rendre, 150)));
      document.addEventListener("visibilitychange", () => { if (!document.hidden) rendre(); });
    } else if (k < 200) setTimeout(() => attendre(k + 1), 250);
  })(0);

  A.journee = { etapes, rendre };
})();
