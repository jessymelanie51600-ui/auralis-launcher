/* Astra · bulles de nouveaux messages
 * À chaque message reçu (WhatsApp, Messenger, Snapchat, SMS, Instagram…), une bulle apparaît au-dessus du dock :
 * avatar, nom, appli, début du message. Un toucher ouvre la conversation ; elle disparaît seule après 6 s.
 * Au plus 2 bulles visibles ; rien pendant « Ne pas déranger ». API : A.bulleMessage(notif). */
(function () {
  "use strict";
  const A = window.A;
  if (!A) return;
  const APPS = {
    whatsapp: ["WhatsApp", "#25d366"], messenger: ["Messenger", "#2e8bff"], snap: ["Snapchat", "#f5d90a"],
    sms: ["SMS", "#3fca6b"], instagram: ["Instagram", "#e4405f"], telegram: ["Telegram", "#2aabee"], signal: ["Signal", "#3a76f0"], discord: ["Discord", "#5865f2"],
  };
  const vus = new Set();
  let pile = null;
  const h = x => (A.h ? A.h(String(x ?? "")) : String(x ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"));
  const fold = x => (A.fold ? A.fold(String(x || "")) : String(x || "").toLowerCase());
  const initiales = n => String(n || "?").replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/[\s-]+/).filter(Boolean).slice(0, 2).map(m => m[0].toUpperCase()).join("") || "?";
  const teinte = n => { let x = 0; for (const c of fold(n)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x % 360; };
  const source = n => { if (n.app) return n.app; try { return A.notifCentre && A.notifCentre.source ? A.notifCentre.source(n) : ""; } catch (e) { return ""; } };
  const qui = n => (String(n.titre || "").split(/\s*·\s*/).filter(Boolean).filter(x => !/^(whatsapp|messenger|snapchat|instagram|messages?|sms)$/i.test(x))[0] || "?").slice(0, 40);

  function conteneur() {
    if (pile && pile.isConnected) return pile;
    pile = document.createElement("div");
    pile.className = "bm-pile"; pile.setAttribute("aria-live", "polite");
    (document.getElementById("app") || document.getElementById("tel") || document.body).appendChild(pile);
    return pile;
  }

  /* cohérence avec la bulle de parole d'Astra : les messages s'empilent au-dessus d'elle, jamais dessous */
  function placer() {
    if (!pile) return;
    const v = document.getElementById("vocal"), d = document.querySelector("nav.dock");
    let bas = 0;
    if (v && d) {
      const rv = v.getBoundingClientRect(), s = getComputedStyle(v);
      if (rv.height > 0 && s.display !== "none" && s.visibility !== "hidden" && !v.classList.contains("cache")) bas = Math.max(0, d.getBoundingClientRect().top - rv.top) + 4;
    }
    pile.style.transform = bas ? "translateY(-" + Math.round(bas) + "px)" : "";
  }
  setInterval(() => { if (pile && pile.children.length && !document.hidden) placer(); }, 400);

  function bulle(n) {
    if (!n || vus.has(n.id)) return;
    vus.add(n.id);
    if (A.calme && A.calme.ndp) return;
    const app = source(n), cfg = APPS[app];
    if (!cfg) return;
    if (document.querySelector("#espaces:not(.cache) .es-" + app)) return;   // déjà dans cette messagerie
    const nom = qui(n), p = conteneur();
    const b = document.createElement("button");
    b.type = "button"; b.className = "bm-bulle";
    b.style.setProperty("--bm-a", cfg[1]);
    b.innerHTML = '<span class="bm-av" style="--bm-h:' + teinte(nom) + '">' + h(initiales(nom)) + '<i aria-hidden="true"></i></span>' +
      '<span class="bm-txt"><b>' + h(nom) + "<em>" + h(cfg[0]) + "</em></b><span>" + h(String(n.texte || "").slice(0, 120)) + "</span></span>";
    b.setAttribute("aria-label", "Nouveau message " + cfg[0] + " de " + nom + " : " + String(n.texte || "").slice(0, 80));
    b.addEventListener("click", () => {
      fermer(b);
      try { A.espaces && A.espaces.ouvrir && A.espaces.ouvrir(app, nom); } catch (e) {}
    });
    p.prepend(b);
    while (p.children.length > 2) p.lastElementChild.remove();
    // rattachée à sa plateforme : la bulle pointe vers le raccourci, qui s'illumine
    const ancre = document.querySelector('.dock-msg button[data-pf="' + app + '"], .zone.pf[data-dock="' + app + '"]');
    if (ancre) {
      const ra = ancre.getBoundingClientRect(), rp = p.getBoundingClientRect();
      if (ra.width) { b.style.setProperty("--bm-x", Math.round(ra.left + ra.width / 2 - rp.left) + "px"); b.classList.add("pointe"); }
      const ic = ancre.querySelector(".ic-app"), fond = ic && getComputedStyle(ic).backgroundImage;
      if (fond && fond !== "none") { const i = b.querySelector(".bm-av i"); i.style.backgroundImage = fond; i.classList.add("logo"); }
    }
    allumer(app, cfg[1]);
    setTimeout(() => allumer(app, cfg[1]), 380);   // Astra redessine la rangée juste après l'arrivée : on rallume le nouveau bouton
    placer();
    requestAnimationFrame(() => b.classList.add("on"));
    try { A.haptique && A.haptique("notif"); } catch (e) {}
    b.__t = setTimeout(() => fermer(b), 6000);
  }
  function allumer(app, couleur) {
    const a = document.querySelector('.dock-msg button[data-pf="' + app + '"], .zone.pf[data-dock="' + app + '"]');
    if (!a || a.classList.contains("bm-recu")) return;
    a.style.setProperty("--bm-a", couleur);
    a.classList.add("bm-recu");
    setTimeout(() => a.classList.remove("bm-recu"), 1800);
  }
  function fermer(b) {
    clearTimeout(b.__t);
    b.classList.remove("on"); b.classList.add("sort");
    setTimeout(() => b.remove(), 260);
  }

  function nouveaux() {
    const recent = Date.now() - 60e3;
    (A.etat && A.etat.notifs || []).filter(n => !n.lu && (n.t || 0) >= recent && !vus.has(n.id)).slice(-3).forEach(bulle);
  }
  // au démarrage, les messages déjà là ne font pas de bulle
  (function init(k) {
    if (!A.etat) return k < 120 && setTimeout(() => init(k + 1), 250);
    (A.etat.notifs || []).forEach(n => vus.add(n.id));
    if (A.sur) A.sur("notif-arrivee", () => setTimeout(nouveaux, 60));
  })(0);

  A.bulleMessage = bulle;
})();
