/* Astra · refonte de l'espace Snapchat
 * Remplace le contenu de l'espace « snap » (A.espaces) par une interface en onglets :
 *   Snaps (miniatures éphémères 24 h, likables) · Chats (une ligne par contact) · Stories · Activité,
 * et un fil de discussion complet par contact, avec réponse.
 * Les envois passent par les mécanismes existants d'Astra (data-es-ecrire, data-es-reac, data-es-app…),
 * ce module ne fait que l'affichage et la navigation. */
(function () {
  "use strict";
  const A = window.A;
  if (!A) return;

  const VIE = 24 * 36e5; // durée de vie d'une miniature de snap
  const RE_SNAP = /envoy[ée] un snap|sent (?:you )?a snap|nouveau snap|a envoy[ée] une (?:photo|vid[ée]o)/i;
  const RE_VIDEO = /vid[ée]o/i;
  const RE_STORY = /\bstor(?:y|ies)\b|a publi[ée]|ajout[ée] (?:à|a) (?:sa|son)/i;
  const REACTIONS = ["❤️", "😂", "🔥", "😮", "👍"];

  const S = { onglet: "chats", fil: "", brouillon: {}, focus: false, defile: {}, basFil: true };

  const h = x => (A.h ? A.h(String(x ?? "")) : String(x ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"));
  const fold = x => (A.fold ? A.fold(String(x || "")) : String(x || "").toLowerCase());
  const hm = t => (A.hm ? A.hm(t) : new Date(t).toTimeString().slice(0, 5));
  const initiales = n => String(n || "?").replace(/[^\p{L}\s-]/gu, " ").split(/[\s-]+/).filter(Boolean).slice(0, 2).map(m => m[0].toUpperCase()).join("") || "?";
  const teinte = n => { let x = 0; for (const c of fold(n)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x % 360; };
  const avatar = (n, cls) => '<i class="sx-av' + (cls ? " " + cls : "") + '" style="--sx-h:' + teinte(n) + '">' + h(initiales(n)) + "</i>";

  function quand(t) {
    const j = new Date().setHours(0, 0, 0, 0);
    if (t >= j) return hm(t);
    if (t >= j - 864e5) return "hier";
    return new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  }
  function depuis(t) {
    const m = Math.max(0, Math.round((Date.now() - t) / 6e4));
    return m < 1 ? "à l’instant" : m < 60 ? m + " min" : Math.floor(m / 60) + " h";
  }
  function jour(t) {
    const a = new Date().setHours(0, 0, 0, 0), d = new Date(t), j = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const n = Math.round((a - j) / 864e5);
    return n <= 0 ? "Aujourd’hui" : n === 1 ? "Hier" : d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  }
  const aimes = () => (A.etat.snapAimes = A.etat.snapAimes || {});
  const nomNotif = n => {
    const p = String(n.titre || "").split(/\s*·\s*/).filter(Boolean).filter(x => !/^snap(chat)?$/i.test(x));
    return (p[0] || "?").slice(0, 40);
  };

  /* ---------- données ---------- */
  function donnees() {
    const convs = (A.espaces && A.espaces.convs) || [];
    const snaps = [];
    convs.forEach((c, i) => c.fil.forEach(m => {
      if (m.moi || !RE_SNAP.test(m.texte || "")) return;
      snaps.push({ c, i, m, video: RE_VIDEO.test(m.texte), cle: fold(c.qui) + "|" + m.t, ouvert: !!(m.n && m.n.lu) });
    }));
    snaps.sort((a, b) => b.m.t - a.m.t);
    let stories = [], activite = [];
    try { stories = A.flux.stories("snap") || []; } catch (e) {}
    try { activite = A.flux.activite("snap") || []; } catch (e) {}
    return {
      convs,
      snaps,
      frais: snaps.filter(s => Date.now() - s.m.t < VIE),
      stories,
      activite,
      nonLus: convs.reduce((n, c) => n + (c.nl || 0), 0),
    };
  }

  /* ---------- rendu ---------- */
  function onglets(d) {
    const nouveaux = d.frais.filter(s => !s.ouvert).length;
    const t = [
      ["snaps", "Snaps", nouveaux, "sx-rouge"],
      ["chats", "Chats", d.nonLus, "sx-bleu"],
      ["stories", "Stories", d.stories.length, "sx-violet"],
      ["activite", "Activité", d.activite.length, ""],
    ];
    return '<nav class="sx-onglets" role="tablist">' + t.map(o =>
      '<button type="button" role="tab" data-sx-onglet="' + o[0] + '" class="' + (S.onglet === o[0] ? "on " : "") + o[3] + '" aria-selected="' + (S.onglet === o[0]) + '">' +
      "<span>" + o[1] + "</span>" + (o[2] ? "<b>" + o[2] + "</b>" : "") + "</button>").join("") + "</nav>";
  }

  function tuileSnap(s) {
    const reste = Math.max(0, 1 - (Date.now() - s.m.t) / VIE);
    const aime = !!aimes()[s.cle];
    return '<div class="sx-tuile' + (s.ouvert ? " ouvert" : "") + (s.video ? " video" : "") + '" style="--sx-h:' + teinte(s.c.qui) + ";--sx-reste:" + reste.toFixed(3) + '">' +
      '<button type="button" class="sx-vignette" data-sx-ouvre="' + h(fold(s.c.qui)) + '" aria-label="Snap de ' + h(s.c.qui) + '">' +
      '<span class="sx-anneau"></span><span class="sx-carre"></span><em>' + h(initiales(s.c.qui)) + "</em>" +
      '<small class="sx-type">' + (s.video ? "Vidéo" : "Snap") + "</small></button>" +
      '<p class="sx-nom">' + h(s.c.qui) + "</p>" +
      '<p class="sx-meta"><span>' + depuis(s.m.t) + "</span>" +
      '<button type="button" class="sx-like' + (aime ? " on" : "") + '" data-sx-like="' + h(s.cle) + '"' +
      (aime ? "" : ' data-es-reac="' + s.i + ':❤️"') + ' aria-pressed="' + aime + '" aria-label="' + (aime ? "Déjà aimé" : "Aimer ce snap") + '">' + (aime ? "♥" : "♡") + "</button></p></div>";
  }

  function vueSnaps(d) {
    if (!d.frais.length) return vide("Aucun snap ces dernières 24 h.", "Les nouveaux snaps apparaîtront ici en miniatures, puis disparaîtront au bout d’un jour.");
    const neufs = d.frais.filter(s => !s.ouvert), vus = d.frais.filter(s => s.ouvert);
    const bloc = (titre, l) => l.length ? '<h5 class="sx-sec">' + titre + "<small>" + l.length + '</small></h5><div class="sx-grille">' + l.map(tuileSnap).join("") + "</div>" : "";
    return bloc("Nouveaux", neufs) + bloc("Déjà vus", vus) +
      '<p class="sx-note">♡ envoie un ❤️ à la personne. Pour regarder le snap lui-même, touchez-le puis « Voir dans Snapchat ».</p>';
  }

  function apercu(c) {
    const m = c.fil[c.fil.length - 1];
    if (!m) return "";
    if (!m.moi && RE_SNAP.test(m.texte || "")) return '<em class="sx-tag ' + (RE_VIDEO.test(m.texte) ? "sx-violet" : "sx-rouge") + '">' + (RE_VIDEO.test(m.texte) ? "Vidéo" : "Snap") + "</em>";
    return (m.moi ? "Vous : " : "") + h(m.texte);
  }

  function vueChats(d) {
    if (!d.convs.length) return vide("Aucune conversation pour l’instant.", "Chaque chat ou snap reçu par notification ouvre ici une conversation, un contact par ligne.");
    return '<div class="sx-liste">' + d.convs.map(c =>
      '<button type="button" class="sx-ligne' + (c.nl ? " neuf" : "") + '" data-sx-ouvre="' + h(fold(c.qui)) + '">' + avatar(c.qui) +
      '<span class="sx-txt"><b>' + h(c.qui) + "</b><span>" + apercu(c) + "</span></span>" +
      '<span class="sx-fin"><small>' + quand(c.t) + "</small>" + (c.nl ? "<em>" + c.nl + "</em>" : "") + "</span></button>").join("") + "</div>";
  }

  function vueStories(d) {
    if (!d.stories.length) return vide("Aucune story ces dernières 24 h.", "Quand un ami publie une story, il apparaît ici.");
    return '<div class="sx-stories">' + d.stories.slice(0, 30).map(n => {
      const nom = nomNotif(n);
      return '<button type="button" class="sx-story" data-es-app="snap">' + avatar(nom, "sx-av-story") + "<b>" + h(nom) + "</b><small>" + depuis(n.t) + "</small></button>";
    }).join("") + '</div><p class="sx-note">Touchez une story pour l’ouvrir dans Snapchat.</p>';
  }

  function vueActivite(d) {
    if (!d.activite.length) return vide("Rien de nouveau.", "Ajouts, captures d’écran et mentions s’affichent ici.");
    const type = t => /capture|screenshot/i.test(t) ? ["Capture d’écran", "sx-vert"] : /ajout|added|demande|request|accept/i.test(t) ? ["Ajout", "sx-vert"] :
      /mention/i.test(t) ? ["Mention", "sx-bleu"] : /aim[ée]|liked/i.test(t) ? ["J’aime", "sx-rouge"] : /comment/i.test(t) ? ["Commentaire", "sx-bleu"] : ["Activité", ""];
    return '<div class="sx-liste">' + d.activite.map(n => {
      const nom = nomNotif(n), ty = type((n.titre || "") + " " + (n.texte || ""));
      return '<button type="button" class="sx-ligne" data-es-app="snap">' + avatar(nom) + '<span class="sx-txt"><b>' + h(nom) + '</b><span><em class="sx-tag ' + ty[1] + '">' + ty[0] + "</em></span></span>" +
        '<span class="sx-fin"><small>' + quand(n.t) + "</small></span></button>";
    }).join("") + "</div>";
  }

  function vueFil(d, c) {
    const i = d.convs.indexOf(c);
    let jourPrec = "", fil = "";
    c.fil.forEach(m => {
      const j = jour(m.t);
      if (j !== jourPrec) { jourPrec = j; fil += '<p class="sx-jour">' + h(j) + "</p>"; }
      if (!m.moi && RE_SNAP.test(m.texte || "")) {
        const v = RE_VIDEO.test(m.texte), cle = fold(c.qui) + "|" + m.t, aime = !!aimes()[cle];
        fil += '<div class="sx-msg sx-msg-snap' + (v ? " video" : "") + '"><span class="sx-carre"></span><span>' + (v ? "Vidéo" : "Snap") + " reçu</span>" +
          '<button type="button" class="sx-like' + (aime ? " on" : "") + '" data-sx-like="' + h(cle) + '"' + (aime ? "" : ' data-es-reac="' + i + ':❤️"') + ' aria-label="Aimer">' + (aime ? "♥" : "♡") + "</button>" +
          "<small>" + hm(m.t) + "</small></div>";
      } else {
        fil += '<p class="sx-bulle' + (m.moi ? " moi" : "") + '">' + h(m.texte) + "<small>" + hm(m.t) + "</small></p>";
      }
    });
    const cle = fold(c.qui);
    const peutRepondre = !!A.messages && c.fil.some(m => !m.moi);
    return '<div class="sx-conv">' +
      '<header class="sx-conv-tete"><button type="button" class="sx-retour" data-sx-retour="1" aria-label="Retour">‹</button>' + avatar(c.qui) +
      '<span class="sx-txt"><b>' + h(c.qui) + "</b><small>" + c.fil.length + " message" + (c.fil.length > 1 ? "s" : "") + " · 14 derniers jours</small></span>" +
      '<button type="button" class="sx-ext" data-es-app="snap" aria-label="Voir dans Snapchat"><span class="sx-ext-txt">Voir dans Snapchat</span><span class="sx-ext-ico" aria-hidden="true">↗</span></button></header>' +
      '<div class="sx-fil" data-sx-fil="1">' + fil + "</div>" +
      '<footer class="sx-pied">' +
      (peutRepondre ? '<nav class="sx-reacs">' + REACTIONS.map(r => '<button type="button" data-es-reac="' + i + ":" + r + '">' + r + "</button>").join("") +
        (c.nl ? '<button type="button" class="sx-lu" data-es-lu1="' + i + '">✓ Lu</button>' : "") + "</nav>" +
        '<form class="es-ecrire sx-ecrire" data-es-ecrire="' + i + '"><input type="text" placeholder="Répondre à ' + h(String(c.qui).split(" ")[0]) + '…" aria-label="Votre réponse" autocomplete="off" value="' + h(S.brouillon[cle] || "") + '" data-sx-brouillon="' + h(cle) + '"><button type="submit" aria-label="Envoyer">➤</button></form>'
        : '<p class="sx-note">Astra ne peut pas répondre à ce contact depuis ici.</p>') +
      "</footer></div>";
  }

  const vide = (t, s) => '<div class="sx-vide"><span class="sx-carre"></span><b>' + t + "</b><small>" + s + "</small></div>";

  function rendre(corps) {
    const d = donnees();
    const c = S.fil && d.convs.find(x => fold(x.qui) === S.fil);
    if (S.fil && !c) S.fil = "";
    corps.dataset.sx = "1";
    corps.classList.toggle("sx-mode-fil", !!c);
    if (c) {
      corps.innerHTML = vueFil(d, c);
    } else {
      const v = { snaps: vueSnaps, chats: vueChats, stories: vueStories, activite: vueActivite }[S.onglet] || vueSnaps;
      corps.innerHTML = '<div class="sx">' + onglets(d) + '<div class="sx-page">' + v(d) + "</div></div>";
    }
    // défilement et saisie
    const fil = corps.querySelector("[data-sx-fil]");
    if (fil) {
      if (S.basFil) fil.scrollTop = fil.scrollHeight; else if (S.defile.fil != null) fil.scrollTop = S.defile.fil;
      S.basFil = false;
    } else if (S.defile[S.onglet] != null) corps.scrollTop = S.defile[S.onglet];
    if (S.focus) {
      const inp = corps.querySelector("[data-sx-brouillon]");
      if (inp) { inp.focus({ preventScroll: true }); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
    }
  }

  const corpsSnap = () => document.querySelector("#espaces .es-feuille.es-snap .es-corps");
  function maj() { const c = corpsSnap(); if (c) rendre(c); }

  /* Astra redessine l'espace quand un message arrive : on reprend la main à chaque fois. */
  new MutationObserver(() => {
    const c = corpsSnap();
    if (c && !c.dataset.sx) rendre(c);
  }).observe(document.body, { childList: true, subtree: true });

  /* ---------- interactions ---------- */
  document.addEventListener("click", ev => {
    const zone = ev.target.closest && ev.target.closest("#espaces .es-snap");
    if (!zone) return;
    const o = ev.target.closest("[data-sx-onglet]");
    if (o) { ev.stopPropagation(); S.onglet = o.dataset.sxOnglet; A.haptique && A.haptique("geste"); maj(); const c = corpsSnap(); if (c) c.scrollTop = 0; return; }
    const ouvre = ev.target.closest("[data-sx-ouvre]");
    if (ouvre) { ev.stopPropagation(); S.fil = ouvre.dataset.sxOuvre; S.basFil = true; A.haptique && A.haptique("geste"); maj(); return; }
    if (ev.target.closest("[data-sx-retour]")) { ev.stopPropagation(); S.fil = ""; S.focus = false; maj(); return; }
    const like = ev.target.closest("[data-sx-like]");
    if (like) {
      const k = like.dataset.sxLike;
      if (aimes()[k]) { ev.stopPropagation(); return; } // déjà aimé : rien à renvoyer
      aimes()[k] = Date.now();
      A.sauver && A.sauver();
      A.haptique && A.haptique("succes");
      like.classList.add("on", "pop"); like.textContent = "♥";
      // on laisse passer le clic : data-es-reac envoie le ❤️ par la réponse rapide de la notification
    }
  }, true);

  document.addEventListener("scroll", ev => {
    const t = ev.target;
    if (!(t instanceof Element)) return;
    if (t.matches("#espaces .es-snap .es-corps") && !S.fil) S.defile[S.onglet] = t.scrollTop;
    else if (t.matches("#espaces .es-snap [data-sx-fil]")) S.defile.fil = t.scrollTop;
  }, true);

  document.addEventListener("input", ev => {
    const t = ev.target;
    if (t && t.dataset && t.dataset.sxBrouillon != null) S.brouillon[t.dataset.sxBrouillon] = t.value;
  }, true);
  document.addEventListener("focusin", ev => { if (ev.target.dataset && ev.target.dataset.sxBrouillon != null) S.focus = true; }, true);
  document.addEventListener("focusout", ev => { if (ev.target.dataset && ev.target.dataset.sxBrouillon != null) setTimeout(() => { S.focus = !!(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.sxBrouillon != null); }, 0); }, true);
  document.addEventListener("submit", ev => {
    const f = ev.target.closest && ev.target.closest("#espaces .es-snap .sx-ecrire");
    if (!f) return;
    const inp = f.querySelector("[data-sx-brouillon]");
    if (inp) delete S.brouillon[inp.dataset.sxBrouillon];
    S.basFil = true;
  }, true); // passe avant l'envoi d'Astra (même phase, enregistré plus tard ⇒ on ne bloque rien)

  /* Ouvrir directement un contact : A.espaces.ouvrir("snap", "Léa") */
  (function brancher(n) { // A.espaces arrive avec js/differe.js, chargé en différé
    const es = A.espaces;
    if (!es || !es.ouvrir) { if (n < 120) setTimeout(() => brancher(n + 1), 250); return; }
    if (es.ouvrir.__sx) return;
    const ouvrir0 = es.ouvrir;
    es.ouvrir = function (app, qui) {
      if (app === "snap") { S.fil = qui ? fold(qui) : ""; S.basFil = true; if (!qui) S.onglet = "chats"; }   // 5.05 : toutes les conversations d'abord
      const r = ouvrir0.apply(this, arguments);
      if (app === "snap") setTimeout(maj, 0); // Astra ne redessine pas si rien n'a changé
      return r;
    };
    es.ouvrir.__sx = 1;
  })(0);

  A.snapRefonte = { etat: S, maj };
})();
