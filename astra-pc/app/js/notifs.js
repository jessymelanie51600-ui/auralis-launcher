/* Astra PC · Messageries du PC : les notifications reçues par Windows (Snapchat web, WhatsApp, Messenger, Instagram,
 * Discord, Telegram…), lues en local par outils/notifs-pc.ps1 et écrites dans ../donnees/notifs.js. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PC = window.AstraPC || {};
  const lire = (k, d) => { try { const v = JSON.parse(localStorage.getItem("astra_pc_" + k)); return v == null ? d : v; } catch (e) { return d; } };
  const ecrire = (k, v) => { try { localStorage.setItem("astra_pc_" + k, JSON.stringify(v)); } catch (e) {} };
  const MESSAGERIES = ["Snapchat", "WhatsApp", "Messenger", "Instagram", "Facebook", "Discord", "Telegram", "Signal", "Teams", "Lien avec Windows"];
  const STYLE = { Snapchat: ["#fffc00", "#111", "https://web.snapchat.com/"], WhatsApp: ["#25d366", "#fff", "whatsapp://"], Messenger: ["#0084ff", "#fff", "https://www.messenger.com/"],
    Instagram: ["#e1306c", "#fff", "https://www.instagram.com/direct/inbox/"], Facebook: ["#1877f2", "#fff", "https://www.facebook.com/"], Discord: ["#5865f2", "#fff", "discord://"],
    Telegram: ["#229ed9", "#fff", "tg://"], Signal: ["#3a76f0", "#fff", ""], Teams: ["#5b5fc7", "#fff", "msteams://"], Outlook: ["#0078d4", "#fff", "https://outlook.live.com/mail/"],
    Gmail: ["#ea4335", "#fff", "https://mail.google.com/"], X: ["#111", "#fff", "https://x.com/messages"], TikTok: ["#111", "#fff", "https://www.tiktok.com/messages"], "Lien avec Windows": ["#0067c0", "#fff", ""] };
  let filtre = lire("ntFiltre", "messageries"), vus = new Set(lire("ntVus", [])), connus = null, liste = [];

  function charger(fin) { const s = document.createElement("script"); s.src = "../donnees/notifs.js?t=" + Date.now(); s.onload = s.onerror = () => { s.remove(); fin && fin(); }; document.head.appendChild(s); }
  const quand = t => { const d = new Date(t), m = Math.round((Date.now() - d) / 60000); return m < 1 ? "à l’instant" : m < 60 ? m + " min" : m < 1440 && d.getDate() === new Date().getDate() ? d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); };

  function majDonnees() {
    const D = window.ASTRA_NOTIFS;
    if (!D) { $("ntEtat").textContent = "en attente"; return; }
    liste = (D.liste || []).filter(n => n && n.titre);
    $("ntEtat").textContent = D.erreur ? "lecture impossible" : "en direct";
    // nouvelles notifications depuis la dernière lecture : Astra prévient
    if (connus) { const neuves = liste.filter(n => !connus.has(n.id) && MESSAGERIES.includes(n.app)); if (neuves.length && PC.toast) PC.toast(neuves[0].app + " · " + neuves[0].titre + (neuves[0].texte ? " : " + neuves[0].texte.slice(0, 80) : "")); }
    connus = new Set(liste.map(n => n.id));
    rendre();
  }
  function rendre() {
    const apps = [...new Set(liste.map(n => n.app))];
    const filtres = [["messageries", "Messageries"], ["toutes", "Toutes"]].concat(apps.filter(a => MESSAGERIES.includes(a)).map(a => [a, a]));
    $("ntFiltres").innerHTML = filtres.map(([k, n]) => '<button data-nt-filtre="' + h(k) + '"' + (k === filtre ? ' class="actif"' : "") + ">" + h(n) + (k !== "messageries" && k !== "toutes" ? " <small>" + liste.filter(x => x.app === k).length + "</small>" : "") + "</button>").join("");
    const l = liste.filter(n => filtre === "toutes" || (filtre === "messageries" ? MESSAGERIES.includes(n.app) : n.app === filtre)).slice(0, 40);
    $("ntListe").innerHTML = l.length ? l.map(n => {
      const s = STYLE[n.app] || ["#64748b", "#fff", ""];
      return '<button class="nt-item' + (vus.has(n.id) ? "" : " neuf") + '" data-nt="' + h(n.id) + '"><span class="nt-ic" style="background:' + s[0] + ";color:" + s[1] + '">' + h((n.app || "?").slice(0, 1)) + '</span><span class="nt-txt"><b>' + h(n.titre) + "</b><small>" + h(n.texte || "") + '</small></span><span class="nt-meta"><em>' + h(n.app) + "</em><time>" + quand(n.t) + "</time></span></button>";
    }).join("") : '<p class="note">' + (liste.length ? "Aucune notification de messagerie récente." : "Aucune notification lue pour l’instant. Ouvrez Snapchat sur le web (web.snapchat.com), WhatsApp ou Messenger sur ce PC et autorisez leurs notifications : elles arriveront ici.") + "</p>";
    window.AstraNotifs.nonLues = liste.filter(n => MESSAGERIES.includes(n.app) && !vus.has(n.id)).length;
  }
  window.AstraNotifs = { nonLues: 0, derniere: () => liste.find(n => MESSAGERIES.includes(n.app) && !vus.has(n.id)) || null };

  $("ntFiltres").addEventListener("click", e => { const b = e.target.closest("[data-nt-filtre]"); if (!b) return; filtre = b.dataset.ntFiltre; ecrire("ntFiltre", filtre); rendre(); });
  $("ntListe").addEventListener("click", e => {
    const b = e.target.closest("[data-nt]"); if (!b) return; const n = liste.find(x => x.id === b.dataset.nt); if (!n) return;
    vus.add(n.id); ecrire("ntVus", [...vus].slice(-400)); rendre();
    const u = (STYLE[n.app] || [])[2]; if (!u) return PC.toast && PC.toast("Ouvrez " + n.app + " pour répondre.");
    if (/^https:/.test(u)) { const W = 1100, H = 820; window.open(u, "astra-" + n.app.toLowerCase(), "popup=yes,width=" + W + ",height=" + H + ",left=" + Math.round((screen.availWidth - W) / 2) + ",top=" + Math.round((screen.availHeight - H) / 2)); }
    else window.location.href = u;
  });
  charger(majDonnees); setInterval(() => charger(majDonnees), 5000);
})();
