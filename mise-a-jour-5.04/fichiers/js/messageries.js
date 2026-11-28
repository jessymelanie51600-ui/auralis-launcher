/* Astra · modules de messagerie harmonisés : WhatsApp, Messenger, SMS, Instagram
 * Même structure que l'espace Snap (js/snap-refonte.js) :
 *   onglets avec compteurs · une ligne par contact avec bulle chiffrée · fil complet des 14 derniers jours
 *   · repère « N nouveaux messages » · réponses rapides cohérentes · réponse au clavier.
 * Les envois, appels et marquages passent par les mécanismes existants d'Astra
 * (data-es-ecrire, data-es-rep, data-es-reac, data-es-appel, data-es-lu1, data-es-app, data-es-pourmoi). */
(function () {
  "use strict";
  const A = window.A;
  if (!A) return;

  const JOURS = 14, FENETRE = JOURS * 864e5;
  const APPS = {
    whatsapp: { nom: "WhatsApp", accent: "#25d366", appels: [["audio", "☏", "Appel audio"], ["video", "▶", "Appel vidéo"]] },
    messenger: { nom: "Messenger", accent: "#2e8bff", appels: [["audio", "☏", "Appeler"]] },
    sms: { nom: "SMS", accent: "#3fca6b", appels: [["tel", "☏", "Appeler"]], services: true },
    instagram: { nom: "Instagram", accent: "#e4405f", activite: true },
  };
  const REACTIONS = ["👍", "❤️", "😂"];
  const EMOJIS = ["😀", "😂", "😍", "😘", "😉", "😊", "🙏", "👍", "👌", "🔥", "🎉", "❤️", "😢", "😮", "🤔", "👋"];
  const etats = {};
  const etat = app => etats[app] || (etats[app] = { onglet: "messages", fil: "", brouillon: {}, focus: false, defile: {}, bas: true, garde: [] });

  const h = x => (A.h ? A.h(String(x ?? "")) : String(x ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"));
  const fold = x => (A.fold ? A.fold(String(x || "")) : String(x || "").toLowerCase());
  const hm = t => (A.hm ? A.hm(t) : new Date(t).toTimeString().slice(0, 5));
  const initiales = n => String(n || "?").replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/[\s-]+/).filter(Boolean).slice(0, 2).map(m => m[0].toUpperCase()).join("") || "?";
  const teinte = n => { let x = 0; for (const c of fold(n)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x % 360; };
  const compte = n => (n > 99 ? "99+" : String(n));
  function quand(t) {
    const j = new Date().setHours(0, 0, 0, 0);
    if (t >= j) return hm(t);
    if (t >= j - 864e5) return "hier";
    return new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  }
  function jour(t) {
    const a = new Date().setHours(0, 0, 0, 0), d = new Date(t), j = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const n = Math.round((a - j) / 864e5);
    return n <= 0 ? "Aujourd’hui" : n === 1 ? "Hier" : d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  }
  const nomNotif = n => (String(n.titre || "").split(/\s*·\s*/).filter(Boolean).filter(x => !/^instagram$/i.test(x))[0] || "?").slice(0, 40);

  /* SMS de services : codes, livraisons, banques, numéros courts (même idée que le tri d'Astra) */
  const estService = c => {
    const qui = String(c.qui || "").trim(), txt = c.fil.map(m => m.texte).join(" ");
    return /^\+?\d[\d\s]{2,7}$/.test(qui) || (/^[A-Z0-9][A-Z0-9 &.-]{2,}$/.test(qui) && !/\s[a-z]/.test(qui)) ||
      /(?:amazon|no-?reply|newsletter|la poste|colissimo|chronopost|ups|dhl|uber|sncf|ameli|impots|edf|free|orange|sfr|bouygues|banque|caf)/i.test(qui) ||
      /\b(?:code|v[ée]rification|otp|ne le (?:partagez|communiquez)|votre colis|votre commande|livraison|facture)\b/i.test(txt);
  };
  const codeOTP = t => /\b(?:code|v[ée]rification|otp|mot de passe|passcode)\b/i.test(t) && (/\b(\d{4,8})\b/.exec(t) || [])[1];
  function texteMsg(t) {
    const code = codeOTP(t);
    return code ? h(t).replace(code, '<b class="mx-code">' + code + "</b>") : h(t);
  }

  /* ---------- réponses rapides ---------- */
  function reponses(app, c) {
    const derniers = [];
    for (let k = c.fil.length - 1; k >= 0 && !c.fil[k].moi; k--) derniers.unshift(c.fil[k].texte);
    if (!derniers.length) return [];
    let r = [];
    try {
      const txt = A.messages && A.messages.texteUtile ? A.messages.texteUtile(derniers) : derniers.join(" ");
      const type = ((A.notifCentre && A.notifCentre.SOURCES && A.notifCentre.SOURCES[app]) || [])[4] || "sms";
      if (A.messages && A.messages.reponsesLocales) r = (A.messages.reponsesLocales(txt, type) || []).map(String);
    } catch (e) {}
    if (r.length < 3) r = r.concat(repliRapide(derniers.join(" "), app));
    const vu = new Set();
    return r.map(x => x.trim()).filter(x => x && x.length <= 60 && !vu.has(fold(x)) && vu.add(fold(x))).slice(0, 3);
  }
  function repliRapide(t, app) {
    if (/merci/i.test(t)) return ["Avec plaisir !", "De rien 😊", "Pas de souci"];
    if (/\b(\d{1,2}\s?h|heure|ce soir|demain|rdv|rendez-vous|retrouve)\b/i.test(t)) return ["Ça marche 👍", "J’y serai", "Je te confirme vite"];
    if (/\?/.test(t)) return ["Oui 👍", "Je te dis vite", "Pas pour l’instant"];
    if (/(désolé|desole|pardon)/i.test(t)) return ["Pas de souci", "Ce n’est rien", "On en reparle"];
    return ["OK 👍", "Je te réponds dès que je peux", "Merci !"];
  }

  /* ---------- données ---------- */
  function donnees(app) {
    const lim = Date.now() - FENETRE;
    const toutes = ((A.espaces && A.espaces.convs) || []).map((c, i) => ({ c, i }));
    // historique limité aux deux dernières semaines
    toutes.forEach(x => { x.fil = x.c.fil.filter(m => (m.t || 0) >= lim); });
    const convs = toutes.filter(x => x.fil.length);
    convs.forEach(x => { x.nl = x.c.l ? x.c.l.filter(n => !n.lu && (n.t || 0) >= lim).length : 0; x.service = app === "sms" && estService(x.c); });
    convs.sort((a, b) => (b.nl ? 1 : 0) - (a.nl ? 1 : 0) || b.fil[b.fil.length - 1].t - a.fil[a.fil.length - 1].t);
    let activite = [];
    if (APPS[app].activite) {
      try { activite = (A.flux.stories(app) || []).map(n => ({ n, type: "Story" })).concat((A.flux.activite(app) || []).map(n => ({ n, type: "" }))); } catch (e) {}
      activite = activite.filter(a => (a.n.t || 0) >= lim).sort((a, b) => b.n.t - a.n.t);
    }
    const perso = convs.filter(x => !x.service), services = convs.filter(x => x.service);
    return { convs, perso, services, activite, nonLus: perso.reduce((s, x) => s + x.nl, 0), nonLusServices: services.reduce((s, x) => s + x.nl, 0) };
  }

  /* ---------- rendu ---------- */
  const avatar = (n, nl) => '<span class="mx-av" style="--sx-h:' + teinte(n) + '"><i>' + h(initiales(n)) + "</i>" + (nl ? '<b class="mx-bulle-n" aria-label="' + nl + ' nouveau' + (nl > 1 ? "x" : "") + '">' + compte(nl) + "</b>" : "") + "</span>";

  function onglets(app, d, S) {
    const t = [["messages", "Messages", d.nonLus], ["nonlus", "Non lus", d.perso.filter(x => x.nl).length]];
    if (APPS[app].services) t.push(["services", "Services", d.nonLusServices]);
    if (APPS[app].activite) t.push(["activite", "Activité", d.activite.length]);
    return '<nav class="sx-onglets mx-onglets" role="tablist" style="--mx-n:' + t.length + '">' + t.map(o =>
      '<button type="button" role="tab" data-mx-onglet="' + o[0] + '" class="' + (S.onglet === o[0] ? "on" : "") + '" aria-selected="' + (S.onglet === o[0]) + '"><span>' + o[1] + "</span>" + (o[2] ? "<b>" + compte(o[2]) + "</b>" : "") + "</button>").join("") + "</nav>";
  }

  function resume(app, d) {
    const n = d.nonLus + d.nonLusServices;
    return '<p class="mx-resume"><span class="' + (n ? "on" : "") + '"><b>' + n + "</b> nouveau" + (n > 1 ? "x" : "") + "</span><span><b>" + d.convs.length + "</b> conversation" + (d.convs.length > 1 ? "s" : "") + "</span><span>" + JOURS + " derniers jours</span></p>";
  }

  function ligne(x) {
    const m = x.fil[x.fil.length - 1];
    const code = !m.moi && codeOTP(m.texte);
    return '<button type="button" class="sx-ligne mx-ligne' + (x.nl ? " neuf" : "") + '" data-mx-ouvre="' + h(fold(x.c.qui)) + '">' + avatar(x.c.qui, 0) +
      '<span class="sx-txt"><b>' + h(x.c.qui) + "</b><span>" + (m.moi ? '<i class="mx-vu" aria-label="envoyé">✓✓</i> ' : "") + (code ? 'Code <b class="mx-code">' + code + "</b>" : h(m.texte)) + "</span></span>" +
      '<span class="sx-fin"><small>' + quand(m.t) + "</small>" + (x.nl ? '<b class="mx-badge" aria-label="' + x.nl + ' nouveau' + (x.nl > 1 ? "x" : "") + '">' + compte(x.nl) + "</b>" : "") + "</span></button>";
  }

  function vueListe(app, d, S) {
    const vide = (t, s) => '<div class="sx-vide mx-vide"><span class="mx-point"></span><b>' + t + "</b><small>" + s + "</small></div>";
    if (S.onglet === "activite") {
      if (!d.activite.length) return vide("Rien de nouveau.", "Stories, mentions, j’aime et nouveaux abonnés des 14 derniers jours s’affichent ici.");
      const type = a => a.type || (/comment/i.test(a.n.texte + a.n.titre) ? "Commentaire" : /aim[ée]|liked/i.test(a.n.texte + a.n.titre) ? "J’aime" : /suivre|following|vous suit/i.test(a.n.texte + a.n.titre) ? "Abonné" : /mention|identifi|tagged/i.test(a.n.texte + a.n.titre) ? "Mention" : "Activité");
      return '<div class="sx-liste">' + d.activite.map(a => { const nom = nomNotif(a.n); return '<button type="button" class="sx-ligne mx-ligne" data-es-app="' + app + '">' + avatar(nom, 0) + '<span class="sx-txt"><b>' + h(nom) + '</b><span><em class="mx-tag">' + type(a) + "</em></span></span><span class=\"sx-fin\"><small>" + quand(a.n.t) + "</small></span></button>"; }).join("") + "</div>";
    }
    let l = S.onglet === "services" ? d.services : d.perso;
    if (S.onglet === "nonlus") l = l.filter(x => x.nl);
    if (!l.length) return S.onglet === "nonlus" ? vide("Tout est lu.", "Les nouveaux messages apparaîtront ici avec leur compteur.") :
      S.onglet === "services" ? vide("Aucun SMS de service.", "Codes de vérification, livraisons et banques sont rangés ici.") :
      vide("Aucun message ces " + JOURS + " derniers jours.", "Les messages " + APPS[app].nom + " reçus par notification s’afficheront ici, un contact par ligne.");
    const neufs = l.filter(x => x.nl), autres = l.filter(x => !x.nl);
    const bloc = (t, a) => a.length ? '<h5 class="sx-sec">' + t + "<small>" + a.length + '</small></h5><div class="sx-liste">' + a.map(ligne).join("") + "</div>" : "";
    return S.onglet === "nonlus" ? '<div class="sx-liste">' + l.map(ligne).join("") + "</div>" : bloc("Nouveaux", neufs) + bloc("Récents", autres);
  }

  function vueFil(app, d, x, S) {
    const c = x.c, i = x.i, cfg = APPS[app];
    const premierNeuf = x.nl ? x.fil.findIndex(m => m.n && !m.n.lu) : -1;
    let jp = "", fil = "";
    x.fil.forEach((m, k) => {
      const j = jour(m.t);
      if (j !== jp) { jp = j; fil += '<p class="sx-jour">' + h(j) + "</p>"; }
      if (k === premierNeuf) fil += '<p class="mx-nouveaux" data-mx-nouveaux="1"><span>' + x.nl + " nouveau" + (x.nl > 1 ? "x" : "") + " message" + (x.nl > 1 ? "s" : "") + "</span></p>";
      const prec = x.fil[k - 1], suiv = x.fil[k + 1];
      const suite = prec && !!prec.moi === !!m.moi && jour(prec.t) === j && m.t - prec.t < 5 * 6e4 && k !== premierNeuf;
      const fin = !(suiv && !!suiv.moi === !!m.moi && jour(suiv.t) === j && suiv.t - m.t < 5 * 6e4);
      fil += '<p class="sx-bulle mx-bulle' + (m.moi ? " moi" : "") + (m.n && !m.n.lu ? " neuf" : "") + (suite ? " suite" : "") + (fin ? " fin" : "") + '">' +
        '<span class="mx-txt">' + texteMsg(m.texte) + '</span><small>' + hm(m.t) + (m.moi ? ' <i class="mx-vu" aria-label="envoyé">✓✓</i>' : "") + "</small></p>";
    });
    const reps = reponses(app, { fil: x.fil });
    c.reps = reps; // utilisé par data-es-rep (envoi d'Astra)
    const peut = !!A.messages && x.fil.some(m => !m.moi) && !x.service;
    const appels = (cfg.appels || []).filter(() => !x.service).map(a => '<button type="button" class="mx-appel" data-es-appel="' + i + ":" + a[0] + '" aria-label="' + a[2] + '" title="' + a[2] + '">' + a[1] + "</button>").join("");
    const ia = A.secret && A.secret() && A.messages && A.messages.reponsesIA;
    return '<div class="sx-conv">' +
      '<header class="sx-conv-tete mx-conv-tete"><button type="button" class="sx-retour" data-mx-retour="1" aria-label="Retour">‹</button>' + avatar(c.qui, 0) +
      '<span class="sx-txt"><b>' + h(c.qui) + "</b><small>" + (function () { const r = [...x.fil].reverse().find(m => !m.moi); return r ? "Dernier message " + (quand(r.t).includes(":") ? "à " : "") + quand(r.t) : cfg.nom; })() + "</small></span>" +
      '<span class="mx-actions">' + appels + (app !== "sms" ? '<button type="button" class="mx-appel" data-es-app="' + app + '" aria-label="Ouvrir ' + cfg.nom + '" title="Ouvrir ' + cfg.nom + '">↗</button>' : "") + "</span></header>" +
      '<div class="sx-fil" data-sx-fil="1">' + fil + "</div>" +
      '<footer class="sx-pied">' +
      (peut ? '<nav class="sx-reacs mx-reps" aria-label="Réponses rapides">' +
        reps.map((r, k) => '<button type="button" class="mx-rep" data-es-rep="' + i + ":" + k + '" data-mx-rep="' + h(r) + '">' + h(r) + "</button>").join("") +
        REACTIONS.map(r => '<button type="button" data-es-reac="' + i + ":" + r + '">' + r + "</button>").join("") +
        (ia ? '<button type="button" class="mx-ia" data-es-pourmoi="' + i + '">✦ Pour moi</button>' : "") +
        (x.nl ? '<button type="button" class="sx-lu" data-es-lu1="' + i + '">✓ Lu</button>' : "") + "</nav>" +
        '<div class="mx-emojis" hidden>' + EMOJIS.map(e => '<button type="button" data-mx-emo="' + e + '">' + e + "</button>").join("") + "</div>" +
        '<form class="es-ecrire sx-ecrire mx-saisie" data-es-ecrire="' + i + '"><button type="button" class="mx-emo-btn" data-mx-emoji="1" aria-label="Émojis">☺</button>' +
        '<input type="text" placeholder="Message" aria-label="Votre réponse à ' + h(c.qui) + '" autocomplete="off" value="' + h(S.brouillon[fold(c.qui)] || "") + '" data-mx-brouillon="' + h(fold(c.qui)) + '">' +
        '<button type="button" class="mx-micro" data-mx-micro="1" aria-label="Dicter à Astra">🎙</button><button type="submit" class="mx-envoyer" aria-label="Envoyer">➤</button></form>'
        : '<p class="sx-note">' + (x.service ? "Ce service n’accepte pas de réponse." : "Astra ne peut pas répondre à ce contact depuis ici.") + "</p>") +
      "</footer></div>";
  }

  function rendre(app, corps) {
    const S = etat(app), d = donnees(app);
    // SMS : on garde le bloc « Nouveau SMS » d'Astra (formulaire, modèles, envois programmés)
    if (app === "sms") {
      const frais = [...corps.querySelectorAll(":scope > .sms-plie, :scope > .sms-prog, :scope > #sms-carnet")];
      if (frais.length) S.garde = frais;
    }
    const x = S.fil && d.convs.find(y => fold(y.c.qui) === S.fil);
    if (S.fil && !x) S.fil = "";
    corps.dataset.mx = app;
    corps.classList.toggle("sx-mode-fil", !!x);
    corps.classList.add("mx-corps");
    if (x) corps.innerHTML = vueFil(app, d, x, S);
    else {
      corps.innerHTML = '<div class="sx mx">' + onglets(app, d, S) + resume(app, d) + (app === "sms" ? '<div class="mx-nouveau-sms"></div>' : "") + '<div class="sx-page">' + vueListe(app, d, S) + "</div></div>";
      const slot = corps.querySelector(".mx-nouveau-sms");
      if (slot) S.garde.forEach(n => slot.appendChild(n));
    }
    const fil = corps.querySelector("[data-sx-fil]");
    if (fil) {
      if (S.bas) { const nv = fil.querySelector("[data-mx-nouveaux]"); fil.scrollTop = nv ? Math.max(0, nv.offsetTop - 12) : fil.scrollHeight; }
      else if (S.defile.fil != null) fil.scrollTop = S.defile.fil;
      S.bas = false;
    } else if (S.defile[S.onglet] != null) corps.scrollTop = S.defile[S.onglet];
    if (S.focus) {
      const inp = corps.querySelector("[data-mx-brouillon]");
      if (inp) { inp.focus({ preventScroll: true }); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
    }
  }

  const appDe = el => { const f = el && el.closest && el.closest("#espaces .es-feuille"); if (!f) return ""; for (const a in APPS) if (f.classList.contains("es-" + a)) return a; return ""; };
  const corpsDe = app => document.querySelector("#espaces .es-feuille.es-" + app + " .es-corps");
  function maj(app) { const c = corpsDe(app); if (c) rendre(app, c); }

  new MutationObserver(() => {
    for (const a in APPS) { const c = corpsDe(a); if (c && c.dataset.mx !== a) rendre(a, c); }
  }).observe(document.body, { childList: true, subtree: true });

  /* ---------- interactions ---------- */
  document.addEventListener("click", ev => {
    const app = appDe(ev.target);
    if (!app || !ev.target.closest(".mx-corps")) return;
    const S = etat(app);
    const o = ev.target.closest("[data-mx-onglet]");
    if (o) { ev.stopPropagation(); S.onglet = o.dataset.mxOnglet; A.haptique && A.haptique("geste"); maj(app); const c = corpsDe(app); if (c) c.scrollTop = 0; return; }
    const ou = ev.target.closest("[data-mx-ouvre]");
    if (ou) { ev.stopPropagation(); S.fil = ou.dataset.mxOuvre; S.bas = true; A.haptique && A.haptique("geste"); maj(app); return; }
    if (ev.target.closest("[data-mx-retour]")) { ev.stopPropagation(); S.fil = ""; S.focus = false; maj(app); return; }
    if (ev.target.closest("[data-es-rep],[data-es-reac]")) S.bas = true; // l'envoi lui-même est fait par Astra
    const champ = () => document.querySelector("#espaces .es-feuille.es-" + app + " [data-mx-brouillon]");
    if (ev.target.closest("[data-mx-emoji]")) { ev.stopPropagation(); const z = document.querySelector("#espaces .es-feuille.es-" + app + " .mx-emojis"); if (z) z.hidden = !z.hidden; return; }
    const emo = ev.target.closest("[data-mx-emo]");
    if (emo) { ev.stopPropagation(); const c = champ(); if (c) { c.value += emo.dataset.mxEmo; c.dispatchEvent(new Event("input", { bubbles: true })); c.focus(); } return; }
    if (ev.target.closest("[data-mx-micro]")) {
      ev.stopPropagation();
      const c = champ(); if (!c) return;
      const ok = A.voix && A.voix.ecouter && A.voix.ecouter(t => { c.value = (c.value ? c.value + " " : "") + t; c.dispatchEvent(new Event("input", { bubbles: true })); c.focus(); });
      if (!ok) c.focus();
      return;
    }
  }, true);
  document.addEventListener("scroll", ev => {
    const t = ev.target; if (!(t instanceof Element)) return;
    const app = appDe(t); if (!app) return; const S = etat(app);
    if (t.classList.contains("es-corps") && !S.fil) S.defile[S.onglet] = t.scrollTop;
    else if (t.matches("[data-sx-fil]")) S.defile.fil = t.scrollTop;
  }, true);
  document.addEventListener("input", ev => { const t = ev.target, app = appDe(t); if (app && t.dataset.mxBrouillon != null) etat(app).brouillon[t.dataset.mxBrouillon] = t.value; }, true);
  document.addEventListener("focusin", ev => { const app = appDe(ev.target); if (app && ev.target.dataset.mxBrouillon != null) etat(app).focus = true; }, true);
  document.addEventListener("focusout", ev => { const app = appDe(ev.target); if (app && ev.target.dataset.mxBrouillon != null) setTimeout(() => { const a = document.activeElement; etat(app).focus = !!(a && a.dataset && a.dataset.mxBrouillon != null); }, 0); }, true);
  document.addEventListener("submit", ev => {
    const f = ev.target.closest && ev.target.closest(".mx-corps .sx-ecrire"); if (!f) return;
    const app = appDe(f), inp = f.querySelector("[data-mx-brouillon]");
    if (app && inp) { delete etat(app).brouillon[inp.dataset.mxBrouillon]; etat(app).bas = true; }
  }, true);

  (function brancher(n) {
    const es = A.espaces;
    if (!es || !es.ouvrir) { if (n < 120) setTimeout(() => brancher(n + 1), 250); return; }
    if (es.ouvrir.__mx) return;
    const ouvrir0 = es.ouvrir;
    es.ouvrir = function (app, qui) {
      if (APPS[app]) { const S = etat(app); S.fil = qui ? fold(String(qui).split(/\s*·\s*/).pop()) : ""; S.bas = true; if (!qui) S.onglet = "messages"; }
      const r = ouvrir0.apply(this, arguments);
      if (APPS[app]) setTimeout(() => maj(app), 0); // Astra ne redessine pas si rien n'a changé
      return r;
    };
    es.ouvrir.__mx = 1; if (ouvrir0.__sx) es.ouvrir.__sx = 1;
  })(0);

  A.messageries = { etats, maj, APPS, reponses };
})();
