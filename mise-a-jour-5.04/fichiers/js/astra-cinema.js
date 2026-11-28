/* Astra · Mode Cinéma
 *  Une salle aux couleurs d'Astra (rideaux qui s'ouvrent, fauteuils, halo d'ambiance) qui :
 *   - ouvre l'appli officielle de la plateforme choisie (Netflix, Prime Video, Disney+, YouTube, Canal+) ;
 *   - lit une vidéo du téléphone avec un halo synchronisé sur les couleurs de l'image (Ambilight).
 *  Les vidéos protégées des plateformes (DRM) ne peuvent pas être lues ni analysées dans une page :
 *  elles restent dans leur appli officielle.
 *  Ressources : animations GPU (transform/opacity), échantillonnage 32×18 à ~12 images/s,
 *  tout est arrêté et libéré à la fermeture.
 *  API : A.cinema.ouvrir() · A.cinema.fermer() · commande « mode cinéma ». */
(function () {
  "use strict";
  const A = window.A;
  if (!A) return;

  const PLATEFORMES = [
    { id: "netflix", nom: "Netflix", paquet: "com.netflix.mediaclient", teinte: "#e50914" },
    { id: "prime", nom: "Prime Video", paquet: "com.amazon.avod.thirdpartyclient", teinte: "#1f8fff" },
    { id: "disney", nom: "Disney+", paquet: "com.disney.disneyplus", teinte: "#2b6dff" },
    { id: "youtube", nom: "YouTube", paquet: "com.google.android.youtube", teinte: "#ff3b30" },
    { id: "canal", nom: "Canal+", paquet: "com.canal.android.canal", teinte: "#d9d9d9" },
  ];
  let racine = null, video = null, url = null, raf = 0, rvfc = 0, minuterie = 0, toile = null, ctx = null, intensite = 0.7;
  const lireIntensite = () => { try { const v = parseFloat(localStorage.getItem("astra-cinema-halo")); if (isFinite(v)) intensite = Math.min(1, Math.max(0, v)); } catch (e) {} };
  const h = x => (A.h ? A.h(String(x)) : String(x).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"));

  /* fauteuils : rangée dessinée en SVG (formes simples, originales) */
  function fauteuils() {
    let g = "";
    for (let i = 0; i < 9; i++) {
      const x = 8 + i * 108;
      g += '<g transform="translate(' + x + ' 0)"><rect x="6" y="18" width="88" height="70" rx="22" class="dos"/><path d="M22 30 Q50 22 78 30" class="reflet"/><rect x="0" y="56" width="16" height="44" rx="7" class="acc"/><rect x="84" y="56" width="16" height="44" rx="7" class="acc"/><rect x="12" y="62" width="76" height="34" rx="12" class="ass"/></g>';
    }
    const defs = '<defs><linearGradient id="cn-dos" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a1c21"/><stop offset=".55" stop-color="#3a1014"/><stop offset="1" stop-color="#1c0607"/></linearGradient>' +
      '<linearGradient id="cn-ass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a2228"/><stop offset="1" stop-color="#2a0a0d"/></linearGradient>' +
      '<linearGradient id="cn-acc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#140506"/><stop offset=".5" stop-color="#2c0c0f"/><stop offset="1" stop-color="#140506"/></linearGradient></defs>';
    return '<svg class="cn-fauteuils" viewBox="0 0 980 110" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' + defs + g + "</svg>";
  }

  function ouvrir() {
    if (racine) return "La salle est déjà ouverte.";
    lireIntensite();
    racine = document.createElement("div");
    racine.id = "cinema"; racine.className = "cinema ferme";
    racine.setAttribute("role", "dialog"); racine.setAttribute("aria-label", "Mode Cinéma");
    racine.style.setProperty("--cn-int", intensite);
    racine.innerHTML =
      '<div class="cn-halo" aria-hidden="true"></div>' +
      '<div class="cn-ecran"><div class="cn-accueil" id="cn-accueil"><small>MODE CINÉMA · ASTRA</small><b>Que regardons-nous ?</b>' +
      '<p>Les plateformes s’ouvrent dans leur appli officielle. Vos vidéos se lisent ici, avec l’éclairage d’ambiance.</p>' +
      '<div class="cn-plats">' + PLATEFORMES.map(p => '<button type="button" data-cn-plat="' + p.id + '" style="--pt:' + p.teinte + '"><i>' + h(p.nom.charAt(0)) + "</i><span>" + h(p.nom) + "</span></button>").join("") + "</div>" +
      '<form class="cn-lien" id="cn-lien"><input type="url" id="cn-url" inputmode="url" autocomplete="off" placeholder="Coller un lien YouTube, Vimeo ou Dailymotion" aria-label="Lien d’une vidéo YouTube, Vimeo ou Dailymotion"><button type="submit">Lire ici</button></form>' +
      '<label class="cn-fichier"><input type="file" accept="video/*" id="cn-fichier"><span>▶ Lire une vidéo du téléphone</span></label></div>' +
      '<video id="cn-video" playsinline controls hidden></video></div>' +
      '<div class="cn-rideau g" aria-hidden="true"></div><div class="cn-rideau d" aria-hidden="true"></div>' +
      fauteuils() +
      '<aside class="cn-bord gauche" aria-label="Plateformes">' + PLATEFORMES.map(p => '<button type="button" data-cn-plat="' + p.id + '" title="' + h(p.nom) + '" aria-label="Ouvrir ' + h(p.nom) + '" style="--pt:' + p.teinte + '">' + h(p.nom.charAt(0)) + "</button>").join("") + "</aside>" +
      '<aside class="cn-bord droit" aria-label="Réglages de la salle"><label class="cn-int" title="Éclairage d’ambiance"><span>☀</span><input type="range" min="0" max="100" value="' + Math.round(intensite * 100) + '" id="cn-int" aria-label="Intensité de l’éclairage d’ambiance"></label>' +
      '<button type="button" id="cn-retour" aria-label="Choisir une autre vidéo" title="Autre vidéo">⌂</button><button type="button" id="cn-plein" aria-label="Plein écran" title="Plein écran">⤢</button><button type="button" id="cn-fermer" aria-label="Fermer la salle" title="Fermer">✕</button></aside>' +
      '<p class="cn-msg" id="cn-msg" role="status" aria-live="polite"></p>';
    document.body.appendChild(racine);
    document.body.classList.add("cinema-ouvert");
    toile = document.createElement("canvas"); toile.width = 32; toile.height = 18;
    ctx = toile.getContext("2d", { willReadFrequently: true });
    racine.addEventListener("click", clic);
    racine.querySelector("#cn-fichier").addEventListener("change", fichier);
    racine.querySelector("#cn-lien").addEventListener("submit", ev => { ev.preventDefault(); if (!integrer(racine.querySelector("#cn-url").value)) message("Lien non reconnu : YouTube, Vimeo ou Dailymotion."); });
    racine.querySelector("#cn-int").addEventListener("input", e => {
      intensite = e.target.value / 100; racine.style.setProperty("--cn-int", intensite);
      try { localStorage.setItem("astra-cinema-halo", String(intensite)); } catch (er) {}
    });
    ["pointermove", "pointerdown", "keydown"].forEach(t => racine.addEventListener(t, montrerBords, { passive: true }));
    document.addEventListener("keydown", echap);
    requestAnimationFrame(() => requestAnimationFrame(() => racine && racine.classList.remove("ferme")));
    montrerBords();
    return "Bienvenue dans la salle.";
  }

  function montrerBords() {
    if (!racine) return;
    racine.classList.add("bords");
    clearTimeout(minuterie);
    minuterie = setTimeout(() => racine && racine.classList.remove("bords"), 3200);
  }
  const echap = e => { if (e.key === "Escape") fermer(); };
  // appli en arrière-plan : la vidéo locale se met en pause (batterie), le halo s'arrête de lui-même
  document.addEventListener("visibilitychange", () => { if (document.hidden && video && !video.paused) { video.pause(); video.__auto = true; } });
  const message = t => { const m = racine && racine.querySelector("#cn-msg"); if (m) { m.textContent = t; m.classList.add("on"); clearTimeout(m.__t); m.__t = setTimeout(() => m.classList.remove("on"), 3500); } };

  function clic(ev) {
    const p = ev.target.closest("[data-cn-plat]");
    if (p) {
      const pf = PLATEFORMES.find(x => x.id === p.dataset.cnPlat);
      racine.style.setProperty("--cn-c1", pf.teinte); racine.style.setProperty("--cn-c2", pf.teinte);
      let ok = false;
      try { ok = !!(A.androidPont && A.androidPont.lancer && A.androidPont.lancer(pf.paquet) !== false && window.AuralisAndroid); } catch (e) {}
      message(ok ? "J’ouvre " + pf.nom + "…" : "Sur le téléphone, ceci ouvre l’appli " + pf.nom + ".");
      return;
    }
    if (ev.target.closest("#cn-fermer")) return fermer();
    if (ev.target.closest("#cn-retour")) return retourChoix();
    if (ev.target.closest("#cn-plein")) {
      try { document.fullscreenElement ? document.exitFullscreen() : racine.requestFullscreen({ navigationUI: "hide" }); } catch (e) { message("Le plein écran n’est pas disponible ici."); }
    }
  }

  function fichier(ev) {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    arreterLecture();
    url = URL.createObjectURL(f);
    video = racine.querySelector("#cn-video");
    video.src = url; video.hidden = false;
    racine.querySelector("#cn-accueil").hidden = true;
    racine.classList.add("lecture");
    video.play().catch(() => {});
    paysage(true);
    echantillonner();
  }

  /* Ambilight : moyenne des couleurs des bords gauche et droit de l'image */
  function echantillonner() {
    if (!video || !racine) return;
    const suivant = () => { if (!video) return; if (video.requestVideoFrameCallback) rvfc = video.requestVideoFrameCallback(etape); else raf = requestAnimationFrame(etape); };
    let dernier = 0;
    function etape(t) {
      if (!video || !racine) return;
      const maintenant = performance.now();
      if (maintenant - dernier >= 80 && !video.paused && video.readyState >= 2 && !document.hidden) {
        dernier = maintenant;
        try {
          ctx.drawImage(video, 0, 0, 32, 18);
          const g = moyenne(ctx.getImageData(0, 0, 8, 18).data), d = moyenne(ctx.getImageData(24, 0, 8, 18).data);
          racine.style.setProperty("--cn-c1", g); racine.style.setProperty("--cn-c2", d);
        } catch (e) { /* image non lisible : halo fixe */ }
      }
      suivant();
    }
    suivant();
  }
  function moyenne(px) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < px.length; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n++; }
    return "rgb(" + Math.round(r / n) + "," + Math.round(g / n) + "," + Math.round(b / n) + ")";
  }

  /* Fenêtre intégrée : lecteurs officiels des plateformes qui autorisent l'intégration */
  function analyser(u) {
    u = String(u || "").trim();
    let m;
    if ((m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/.exec(u)))
      return { type: "youtube", src: "https://www.youtube-nocookie.com/embed/" + m[1] + "?autoplay=1&playsinline=1&rel=0&enablejsapi=1", vignette: "https://i.ytimg.com/vi/" + m[1] + "/hqdefault.jpg" };
    if ((m = /vimeo\.com\/(?:video\/)?(\d{6,})/.exec(u)))
      return { type: "vimeo", src: "https://player.vimeo.com/video/" + m[1] + "?autoplay=1&api=1", vignette: "" };
    if ((m = /(?:dailymotion\.com\/(?:embed\/)?video\/|dai\.ly\/)([a-z0-9]{5,})/i.exec(u)))
      return { type: "dailymotion", src: "https://www.dailymotion.com/embed/video/" + m[1] + "?autoplay=1", vignette: "https://www.dailymotion.com/thumbnail/video/" + m[1] };
    return null;
  }
  let cadre = null, cadreType = "";
  function integrer(u) {
    const v = analyser(u);
    if (!v || !racine) return false;
    arreterLecture();
    cadre = document.createElement("iframe");
    cadre.className = "cn-cadre"; cadre.src = v.src; cadreType = v.type;
    cadre.allow = "autoplay; fullscreen; picture-in-picture; encrypted-media";
    cadre.setAttribute("allowfullscreen", ""); cadre.referrerPolicy = "strict-origin-when-cross-origin";
    cadre.title = "Lecteur " + v.type;
    racine.querySelector(".cn-ecran").appendChild(cadre);
    racine.querySelector("#cn-accueil").hidden = true;
    racine.classList.add("lecture");
    // halo d'ambiance : la miniature floutée (le lecteur ne laisse pas lire ses images)
    if (v.vignette) { racine.style.setProperty("--cn-img", 'url("' + v.vignette + '")'); racine.classList.add("vignette"); }
    else racine.classList.remove("vignette");
    paysage(true);
    return true;
  }
  function commandeLecteur(action) {
    if (video) { action === "pause" ? video.pause() : video.play().catch(() => {}); return true; }
    if (!cadre || !cadre.contentWindow) return false;
    const msg = cadreType === "youtube" ? JSON.stringify({ event: "command", func: action === "pause" ? "pauseVideo" : "playVideo", args: [] })
      : cadreType === "vimeo" ? JSON.stringify({ method: action }) : null;
    if (!msg) return false;
    cadre.contentWindow.postMessage(msg, "*");
    return true;
  }
  /* lecture en paysage : plein écran + rotation ; si le téléphone refuse, l'écran du lecteur est tourné à l'affichage */
  async function paysage(oui) {
    if (!racine) return;
    if (oui) {
      try {
        if (!document.fullscreenElement) await racine.requestFullscreen({ navigationUI: "hide" });
        await screen.orientation.lock("landscape");
        racine.classList.remove("paysage-force");
        return;
      } catch (e) {}
      if (racine && window.innerHeight > window.innerWidth) racine.classList.add("paysage-force");
    } else {
      try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); } catch (e) {}
      racine.classList.remove("paysage-force");
    }
  }
  window.addEventListener("resize", () => { if (racine && window.innerWidth > window.innerHeight) racine.classList.remove("paysage-force"); });

  function retourChoix() {
    if (!racine) return;
    arreterLecture();
    const v = racine.querySelector("#cn-video"); if (v) v.hidden = true;
    racine.querySelector("#cn-accueil").hidden = false;
    racine.classList.remove("lecture");
    paysage(false);
    racine.style.removeProperty("--cn-c1"); racine.style.removeProperty("--cn-c2");
  }
  function lumiere(delta) {
    intensite = Math.min(1, Math.max(0, Math.round((intensite + delta) * 10) / 10));
    if (racine) { racine.style.setProperty("--cn-int", intensite); const i = racine.querySelector("#cn-int"); if (i) i.value = Math.round(intensite * 100); }
    try { localStorage.setItem("astra-cinema-halo", String(intensite)); } catch (e) {}
    return "Éclairage à " + Math.round(intensite * 100) + " %.";
  }

  function arreterLecture() {
    if (cadre) { cadre.src = "about:blank"; cadre.remove(); cadre = null; cadreType = ""; }
    if (racine) { racine.classList.remove("vignette"); racine.style.removeProperty("--cn-img"); }
    cancelAnimationFrame(raf); raf = 0;
    if (video && rvfc && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(rvfc);
    rvfc = 0;
    if (video) { video.pause(); video.removeAttribute("src"); video.load(); }
    if (url) { URL.revokeObjectURL(url); url = null; }
  }

  function fermer() {
    if (!racine) return "La salle est déjà fermée.";
    arreterLecture();
    clearTimeout(minuterie);
    document.removeEventListener("keydown", echap);
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
    try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); } catch (e) {}
    const r = racine;
    racine = null; video = null; ctx = null; toile = null;
    r.classList.add("ferme");
    document.body.classList.remove("cinema-ouvert");
    setTimeout(() => r.remove(), 450);   // le temps que les rideaux se referment, puis tout est libéré
    return "Salle fermée.";
  }

  /* commande « mode cinéma » / « ferme le cinéma » */
  function brancher() {
    const c = A.cerveau;
    if (!c || !c.repondre || c.repondre.__cn) return;
    const repondre0 = c.repondre;
    c.repondre = function (texte) {
      const t = (A.fold ? A.fold(String(texte || "")) : String(texte || "").toLowerCase()).trim();
      if (/^(?:ouvre |lance |active |mets )?(?:le |la )?(?:mode cinema|salle de cinema|cinema)$/.test(t)) { const r = ouvrir(); try { c.dire && c.dire(r); } catch (e) {} return Promise.resolve(r); }
      if (/^(?:ferme|quitte|arrete|sors du)(?: le| la)? (?:mode cinema|cinema|salle)$/.test(t)) { const r = fermer(); try { c.dire && c.dire(r); } catch (e) {} return Promise.resolve(r); }
      if (racine) {   // vocal augmenté : seulement quand la salle est ouverte
        const dire = r => { try { c.dire && c.dire(r); } catch (e) {} return Promise.resolve(r); };
        if (/^(?:pause|mets en pause|stop)$/.test(t)) return dire(commandeLecteur("pause") ? "Pause." : "Touchez le lecteur pour mettre en pause.");
        if (/^(?:lecture|reprends|play|continue|relance)$/.test(t)) return dire(commandeLecteur("play") ? "Lecture." : "Touchez le lecteur pour reprendre.");
        if (/^(?:plus de lumiere|augmente (?:la )?lumiere|plus fort l eclairage|eclaire plus)$/.test(t)) return dire(lumiere(0.2));
        if (/^(?:moins de lumiere|baisse (?:la )?lumiere|tamise|eclaire moins)$/.test(t)) return dire(lumiere(-0.2));
        if (/^(?:eteins la lumiere|noir complet)$/.test(t)) return dire(lumiere(-1));
        if (/^(?:plein ecran|grand ecran)$/.test(t)) { try { racine.requestFullscreen(); } catch (e) {} return dire("Plein écran."); }
        const pf = /^(?:ouvre|lance|mets)\s+(.+)$/.exec(t), cible = pf && PLATEFORMES.find(p => A.fold ? A.fold(p.nom) === pf[1].replace(/^(?:sur |l appli )/, "") : p.nom.toLowerCase() === pf[1]);
        if (cible) { const b = racine.querySelector('.cn-plats [data-cn-plat="' + cible.id + '"]') || racine.querySelector('[data-cn-plat="' + cible.id + '"]'); b && b.click(); return dire("J’ouvre " + cible.nom + "."); }
      }
      return repondre0.apply(this, arguments);
    };
    c.repondre.__cn = 1;
  }
  // Astra peut remplacer sa fonction de réponse pendant son démarrage : on se réinstalle si besoin
  brancher(); setInterval(() => { if (!document.hidden) brancher(); }, 3000);

  A.cinema = { ouvrir, fermer, plateformes: () => PLATEFORMES.map(p => p.nom), ouvert: () => !!racine };
})();
