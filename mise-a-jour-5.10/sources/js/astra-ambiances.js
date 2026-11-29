/* Astra 5.05 · Ambiances
 * Un cadre animé sur l'accueil : une scène réaliste (photo) qui vit doucement (zoom lent, pluie, braises,
 * étoiles, reflets) et, au toucher, le son d'ambiance qui lui correspond, créé en direct par le téléphone
 * (aucun fichier son). Branché sur Astra : commandes vocales, registre des modules (gardien),
 * pause automatique quand la musique, la radio ou le cinéma démarrent.
 *   « ambiance forêt », « mets la pluie », « son de l'océan », « feu de cheminée », « nuit d'été »,
 *   « ambiance suivante », « arrête l'ambiance » */
(function () {
  "use strict";
  const A = window.A;
  if (!A) return;

  /* ---------- les scènes : photo libre de droits + effet animé + son ---------- */
  const SCENES = [
    { id: "foret",  nom: "Forêt",            sous: "Vent dans les feuilles, oiseaux",  effet: "lumiere", img: "", credit: "", teinte: ["#2f5d3a", "#9cc27a"] },
    { id: "ocean",  nom: "Océan",            sous: "Vagues sur le rivage",             effet: "reflets", img: "", credit: "", teinte: ["#1f4e79", "#7cc7e8"] },
    { id: "pluie",  nom: "Pluie",            sous: "Averse douce",                     effet: "pluie",   img: "", credit: "", teinte: ["#3a4656", "#94a3b8"] },
    { id: "feu",    nom: "Feu de cheminée",  sous: "Crépitements, braises",            effet: "braises", img: "", credit: "", teinte: ["#4a1d0c", "#f59e0b"] },
    { id: "nuit",   nom: "Nuit d’été",       sous: "Grillons, ciel étoilé",            effet: "etoiles", img: "", credit: "", teinte: ["#0b1530", "#4f5bd5"] },
  ];
  /* photos réalistes : le téléphone les cherche lui-même sur Wikimedia Commons (sélection « images de qualité »,
     licences libres), une fois par scène, puis les garde en mémoire. Sans réseau : fond animé aux couleurs de la scène. */
  const RECHERCHE = {
    foret: "forest sunlight trees", ocean: "ocean waves beach", pluie: "rain drops window",
    feu: "fireplace fire flames", nuit: "night sky stars landscape",
  };
  const memoImages = () => { const e = etatBrut(); return (e.images = e.images || {}); };
  function etatBrut() { return (A.etat && (A.etat.ambiances505 = A.etat.ambiances505 || { scene: "", volume: 0.55 })) || {}; }
  function appliquerImages() { const m = memoImages(); SCENES.forEach(s => { const i = m[s.id]; if (i && i.url) { s.img = i.url; s.credit = i.credit || ""; } }); }
  async function chercherImage(s) {
    const m = memoImages(); if (m[s.id] && (m[s.id].url || Date.now() - (m[s.id].essai || 0) < 6 * 36e5)) return;
    m[s.id] = { essai: Date.now() };
    const q = RECHERCHE[s.id] + " incategory:Quality_images";
    const url = "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=12" +
      "&gsrsearch=" + encodeURIComponent(q) + "&prop=imageinfo&iiprop=url|size|extmetadata|mime&iiurlwidth=1280";
    try {
      const r = await fetch(url); if (!r.ok) return;
      const pages = Object.values(((await r.json()).query || {}).pages || {});
      const bonnes = pages.map(p => (p.imageinfo || [])[0]).filter(i => i && /jpeg|png/.test(i.mime || "") && i.width > i.height * 1.2 && i.thumburl);
      if (!bonnes.length) return;
      const i = bonnes[Math.floor(Math.random() * Math.min(5, bonnes.length))], md = i.extmetadata || {};
      const auteur = String((md.Artist && md.Artist.value) || "").replace(/<[^>]+>/g, "").trim().slice(0, 50);
      const licence = String((md.LicenseShortName && md.LicenseShortName.value) || "").trim();
      m[s.id] = { url: i.thumburl, credit: [auteur, licence, "Wikimedia Commons"].filter(Boolean).join(" · "), t: Date.now() };
      sauver(); appliquerImages(); majCadre();
    } catch (e) {}
  }

  const etat = () => etatBrut();
  const sauver = () => { try { A.sauver && A.sauver(); } catch (e) {} };
  const scene = id => SCENES.find(s => s.id === id) || SCENES[0];

  /* scène conseillée selon le moment et la météo */
  function conseillee() {
    const h = new Date().getHours();
    let pluie = false;
    try { pluie = /pluie|averse|orage|bruine/i.test(JSON.stringify((A.meteo && A.meteo.actuel) || "")) || document.body.dataset.recree && /pluie/.test(document.body.dataset.recree); } catch (e) {}
    if (pluie) return "pluie";
    if (h >= 22 || h < 6) return "nuit";
    if (h >= 18) return "feu";
    if (h >= 11 && h < 16) return "ocean";
    return "foret";
  }

  /* ---------- son : synthèse en direct (Web Audio) ---------- */
  let ctx = null, maitre = null, enCours = null;
  function audio() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      ctx = new C(); maitre = ctx.createGain(); maitre.gain.value = 0; maitre.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function bruit(type, secondes) {
    const n = Math.floor(ctx.sampleRate * (secondes || 3)), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let l = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (type === "brun") { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.2; }
      else if (type === "rose") { b0 = 0.997 * b0 + 0.029591 * w; b1 = 0.985 * b1 + 0.032534 * w; b2 = 0.95 * b2 + 0.048056 * w; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.6; }
      else d[i] = w;
    }
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; return s;
  }
  function filtre(type, f, q) { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q) x.Q.value = q; return x; }
  function gain(v) { const g = ctx.createGain(); g.gain.value = v; return g; }
  function lfo(freq, ampl, cible, base) { const o = ctx.createOscillator(), g = gain(ampl); o.frequency.value = freq; o.connect(g); g.connect(cible); cible.value = base; o.start(); return o; }
  function chaine(...n) { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; }

  const SONS = {
    pluie(sortie, arret) {
      const s = bruit("rose"); chaine(s, filtre("highpass", 380), filtre("lowpass", 7000), gain(0.55), sortie); s.start();
      const fond = bruit("brun"); chaine(fond, filtre("lowpass", 500), gain(0.35), sortie); fond.start();
      const goutte = () => { if (arret.fait) return; const t = ctx.currentTime, g = gain(0), b = bruit("blanc", 0.05), f = filtre("bandpass", 1800 + Math.random() * 3500, 6);
        chaine(b, f, g, sortie); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06 + Math.random() * 0.08, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        b.start(t); b.stop(t + 0.08); arret.minuteurs.push(setTimeout(goutte, 25 + Math.random() * 110)); };
      goutte(); return [s, fond];
    },
    ocean(sortie) {
      const s = bruit("brun"), f = filtre("lowpass", 700), g = gain(0.2); chaine(s, f, g, sortie); s.start();
      const o1 = lfo(0.085, 0.42, g.gain, 0.48), o2 = lfo(0.085, 500, f.frequency, 900);
      const h = bruit("rose"), gh = gain(0.05); chaine(h, filtre("highpass", 1800), gh, sortie); h.start(); const o3 = lfo(0.085, 0.05, gh.gain, 0.07);
      return [s, h, o1, o2, o3];
    },
    foret(sortie, arret) {
      const v = bruit("rose"), f = filtre("bandpass", 520, 0.6), g = gain(0.25); chaine(v, f, g, sortie); v.start(); const o = lfo(0.06, 0.18, g.gain, 0.3);
      const oiseau = () => { if (arret.fait) return; const n = 2 + Math.floor(Math.random() * 4), base = 2200 + Math.random() * 1800;
        for (let k = 0; k < n; k++) { const t = ctx.currentTime + k * (0.11 + Math.random() * 0.05), os = ctx.createOscillator(), gg = gain(0);
          os.type = "sine"; os.frequency.setValueAtTime(base, t); os.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.4), t + 0.07);
          os.connect(gg); gg.connect(sortie); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.045, t + 0.01); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
          os.start(t); os.stop(t + 0.12); }
        arret.minuteurs.push(setTimeout(oiseau, 1500 + Math.random() * 4500)); };
      arret.minuteurs.push(setTimeout(oiseau, 800)); return [v, o];
    },
    feu(sortie, arret) {
      const r = bruit("brun"); chaine(r, filtre("lowpass", 320), gain(0.6), sortie); r.start();
      const souffle = bruit("rose"), gs = gain(0.06); chaine(souffle, filtre("bandpass", 900, 0.7), gs, sortie); souffle.start(); const o = lfo(0.3, 0.04, gs.gain, 0.07);
      const crepite = () => { if (arret.fait) return; const t = ctx.currentTime, b = bruit("blanc", 0.03), g = gain(0);
        chaine(b, filtre("highpass", 1200 + Math.random() * 2500), g, sortie); g.gain.setValueAtTime(0.08 + Math.random() * 0.22, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.015 + Math.random() * 0.03);
        b.start(t); b.stop(t + 0.05); arret.minuteurs.push(setTimeout(crepite, Math.random() < 0.15 ? 15 : 40 + Math.random() * 220)); };
      crepite(); return [r, souffle, o];
    },
    nuit(sortie, arret) {
      const v = bruit("brun"); chaine(v, filtre("lowpass", 260), gain(0.25), sortie); v.start();
      const grillon = (frequence, decalage) => { const boucle = () => { if (arret.fait) return; const t0 = ctx.currentTime;
          for (let k = 0; k < 3; k++) { const t = t0 + k * 0.055, os = ctx.createOscillator(), gg = gain(0); os.frequency.value = frequence;
            os.connect(gg); gg.connect(sortie); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.02, t + 0.008); gg.gain.linearRampToValueAtTime(0, t + 0.04); os.start(t); os.stop(t + 0.05); }
          arret.minuteurs.push(setTimeout(boucle, 650 + Math.random() * 250)); };
        arret.minuteurs.push(setTimeout(boucle, decalage)); };
      grillon(4300, 0); grillon(4700, 330); grillon(3900, 760); return [v];
    },
  };

  function arreterSon(rapide) {
    if (!enCours) return;
    const e = enCours; enCours = null; e.arret.fait = true; e.arret.minuteurs.forEach(clearTimeout);
    if (ctx) { const t = ctx.currentTime; maitre.gain.cancelScheduledValues(t); maitre.gain.setValueAtTime(maitre.gain.value, t); maitre.gain.linearRampToValueAtTime(0, t + (rapide ? 0.25 : 1.2)); }
    setTimeout(() => e.noeuds.forEach(n => { try { n.stop(); } catch (x) {} }), rapide ? 300 : 1300);
    majCadre();
  }
  function jouerSon(id) {
    if (!audio()) return false;
    if (enCours && enCours.id === id) return true;
    if (enCours) arreterSon(true);
    const arret = { fait: false, minuteurs: [] }, sortie = gain(1); sortie.connect(maitre);
    const noeuds = (SONS[id] || SONS.foret)(sortie, arret);
    enCours = { id, noeuds, arret };
    const t = ctx.currentTime, v = Math.max(0.05, Math.min(1, etat().volume || 0.55));
    maitre.gain.cancelScheduledValues(t); maitre.gain.setValueAtTime(maitre.gain.value, t); maitre.gain.linearRampToValueAtTime(v, t + 1.5);
    majCadre(); return true;
  }

  /* ---------- le cadre animé ---------- */
  let cadre = null, toile = null, anim = 0, particules = [];
  function creerCadre() {
    const u = document.querySelector("#vue-accueil .ul");
    if (!u) return null;
    if (cadre && cadre.isConnected) return cadre;
    cadre = document.createElement("section");
    cadre.id = "amb-cadre"; cadre.className = "amb-cadre";
    cadre.setAttribute("aria-label", "Ambiance sonore");
    cadre.innerHTML =
      '<div class="amb-scene"><img class="amb-photo" alt="" decoding="async"><i class="amb-repli"></i><canvas class="amb-toile" aria-hidden="true"></canvas><i class="amb-voile"></i></div>' +
      '<div class="amb-bas"><div class="amb-txt"><small>AMBIANCE · ASTRA</small><b class="amb-nom"></b><span class="amb-sous"></span></div>' +
      '<button type="button" class="amb-jouer" aria-label="Écouter l’ambiance"><i></i></button></div>' +
      '<div class="amb-points" role="tablist"></div><p class="amb-credit"></p>' +
      '<button type="button" class="amb-prec" aria-label="Ambiance précédente">‹</button><button type="button" class="amb-suiv" aria-label="Ambiance suivante">›</button>';
    cadre.style.order = "25";
    const j = u.querySelector("#cx-journee");
    if (j && j.nextSibling) u.insertBefore(cadre, j.nextSibling); else u.appendChild(cadre);
    toile = cadre.querySelector(".amb-toile");
    cadre.querySelector(".amb-points").innerHTML = SCENES.map(s => '<button type="button" role="tab" data-amb="' + s.id + '" aria-label="' + s.nom + '"></button>').join("");
    cadre.addEventListener("click", ev => {
      const p = ev.target.closest("[data-amb]");
      if (p) { choisir(p.dataset.amb, !!enCours); return; }
      if (ev.target.closest(".amb-suiv")) { decaler(1); return; }
      if (ev.target.closest(".amb-prec")) { decaler(-1); return; }
      basculer();
    });
    // glisser pour changer de scène
    let x0 = null;
    cadre.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
    cadre.addEventListener("touchend", e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) { e.preventDefault(); decaler(dx < 0 ? 1 : -1); } });
    cadre.querySelector(".amb-photo").addEventListener("error", () => cadre.classList.add("sans-photo"));
    cadre.querySelector(".amb-photo").addEventListener("load", () => cadre.classList.remove("sans-photo"));
    majCadre(); lancerAnim();
    return cadre;
  }
  function majCadre() {
    if (!cadre) return;
    appliquerImages();
    const s = scene(etat().scene || conseillee());
    if (!s.img) chercherImage(s);
    cadre.dataset.scene = s.id;
    cadre.style.setProperty("--amb-a", s.teinte[0]); cadre.style.setProperty("--amb-b", s.teinte[1]);
    const img = cadre.querySelector(".amb-photo");
    if (s.img && img.getAttribute("src") !== s.img) { cadre.classList.add("change"); img.src = s.img; setTimeout(() => cadre && cadre.classList.remove("change"), 600); }
    if (!s.img) cadre.classList.add("sans-photo");
    cadre.querySelector(".amb-nom").textContent = s.nom;
    cadre.querySelector(".amb-sous").textContent = enCours ? "En écoute · " + s.sous : s.sous + " · toucher pour écouter";
    cadre.querySelector(".amb-credit").textContent = s.credit ? "Photo : " + s.credit : "";
    cadre.classList.toggle("joue", !!enCours);
    cadre.querySelector(".amb-jouer").setAttribute("aria-label", enCours ? "Arrêter l’ambiance" : "Écouter l’ambiance");
    cadre.querySelectorAll("[data-amb]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.amb === s.id)));
    particules = [];
    if (toile) lancerAnim();
  }
  function choisir(id, jouer) { etat().scene = id; sauver(); majCadre(); if (jouer) jouerSon(id); }
  function decaler(n) { const i = SCENES.findIndex(s => s.id === scene(etat().scene || conseillee()).id); const s = SCENES[(i + n + SCENES.length) % SCENES.length]; choisir(s.id, !!enCours); }
  function basculer() { const s = scene(etat().scene || conseillee()); if (enCours) arreterSon(); else { etat().scene = s.id; jouerSon(s.id); } }

  /* effets animés par-dessus la photo (légers : 30 images/s, arrêtés hors écran) */
  function lancerAnim() {
    cancelAnimationFrame(anim);
    let dernier = 0;
    const boucle = t => {
      anim = 0;
      if (!cadre || !cadre.isConnected) return;
      if (!enCours) { if (!document.hidden) dessiner(t || performance.now()); return; }   // 5.07 : à l'arrêt, une seule image (avant : animation continue → chauffe)
      anim = requestAnimationFrame(boucle);
      if (document.hidden || t - dernier < 33) return;
      const r = cadre.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
      dernier = t; dessiner(t);
    };
    anim = requestAnimationFrame(boucle);
  }
  function dessiner(t) {
    const w = toile.clientWidth, h = toile.clientHeight; if (!w || !h) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (toile.width !== Math.round(w * dpr)) { toile.width = Math.round(w * dpr); toile.height = Math.round(h * dpr); }
    const c = toile.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const e = scene(cadre.dataset.scene).effet, R = Math.random;
    if (e === "pluie") {
      while (particules.length < 90) particules.push({ x: R() * w, y: R() * h, v: 9 + R() * 8, l: 10 + R() * 14 });
      c.strokeStyle = "rgba(220,232,255,.45)"; c.lineWidth = 1; c.beginPath();
      particules.forEach(p => { c.moveTo(p.x, p.y); c.lineTo(p.x - 2, p.y + p.l); p.y += p.v; p.x -= 1; if (p.y > h) { p.y = -p.l; p.x = R() * w; } }); c.stroke();
    } else if (e === "braises") {
      while (particules.length < 40) particules.push({ x: w * (0.3 + R() * 0.4), y: h + R() * 40, v: 0.6 + R() * 1.4, r: 0.8 + R() * 1.8, a: 1, d: R() * 6 });
      particules.forEach(p => { p.y -= p.v; p.x += Math.sin(t / 400 + p.d) * 0.5; p.a -= 0.006; if (p.a <= 0 || p.y < 0) { p.y = h + 5; p.x = w * (0.3 + R() * 0.4); p.a = 1; }
        c.fillStyle = "rgba(255," + (140 + Math.floor(p.a * 90)) + ",60," + p.a.toFixed(2) + ")"; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); });
    } else if (e === "etoiles") {
      while (particules.length < 60) particules.push({ x: R() * w, y: R() * h * 0.65, r: 0.4 + R() * 1.3, d: R() * 6 });
      particules.forEach(p => { const a = 0.35 + 0.65 * Math.abs(Math.sin(t / 900 + p.d)); c.fillStyle = "rgba(255,255,255," + a.toFixed(2) + ")"; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); });
      if (Math.floor(t / 7000) % 2 === 0) { const k = (t % 7000) / 900; if (k < 1) { c.strokeStyle = "rgba(255,255,255," + (1 - k).toFixed(2) + ")"; c.beginPath(); c.moveTo(w * 0.2 + k * w * 0.4, h * 0.12 + k * h * 0.2); c.lineTo(w * 0.2 + k * w * 0.4 - 30, h * 0.12 + k * h * 0.2 - 12); c.stroke(); } }
    } else if (e === "reflets") {
      const g = c.createLinearGradient(0, h * 0.55, 0, h); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,.10)");
      c.fillStyle = g; for (let i = 0; i < 5; i++) { const y = h * 0.6 + i * h * 0.08 + Math.sin(t / 1200 + i) * 6; c.fillRect(0, y, w, 2 + i); }
    } else if (e === "lumiere") {
      while (particules.length < 30) particules.push({ x: R() * w, y: R() * h, r: 0.6 + R() * 1.6, d: R() * 6 });
      particules.forEach(p => { p.y -= 0.15; p.x += Math.sin(t / 1500 + p.d) * 0.3; if (p.y < 0) p.y = h; const a = 0.25 + 0.5 * Math.abs(Math.sin(t / 1300 + p.d));
        c.fillStyle = "rgba(255,250,220," + a.toFixed(2) + ")"; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); });
    }
  }

  /* ---------- branché sur Astra ---------- */
  // pause quand la musique, la radio ou le cinéma prennent le son
  setInterval(() => {
    if (!enCours) return;
    const musique = (A.radio && A.radio.joue) || (A.musique && A.musique.joue) || document.body.classList.contains("cinema-ouvert");
    if (musique) arreterSon();
  }, 2000);
  document.addEventListener("visibilitychange", () => { if (document.hidden && enCours && !(etat().fond)) arreterSon(); });

  // commandes vocales
  const MOTS = [[/for[eê]t|oiseau|nature|bois/, "foret"], [/oc[eé]an|mer|vague|plage/, "ocean"], [/pluie|averse|orage/, "pluie"], [/feu|chemin[eé]e|braise/, "feu"], [/nuit|grillon|[eé]toile/, "nuit"]];
  (function brancher(n) {
    const c = A.cerveau;
    if (!c || !c.repondre) { if (n < 160) setTimeout(() => brancher(n + 1), 250); return; }
    if (c.repondre.__amb) return;
    const r0 = c.repondre;
    c.repondre = function (texte) {
      const t = (A.fold ? A.fold(String(texte || "")) : String(texte || "").toLowerCase()).trim();
      const dire = x => { try { c.dire && c.dire(x); } catch (e) {} return Promise.resolve(x); };
      if (/^(arrete|coupe|stop|eteins)( l| le| la)? ?(ambiance|son d ambiance|bruit)/.test(t)) { arreterSon(); return dire("Ambiance arrêtée."); }
      if (/^(ambiance|son d ambiance) suivante$/.test(t)) { decaler(1); jouerSon(etat().scene); return dire(scene(etat().scene).nom + "."); }
      if (/(ambiance|son|bruit|mets|met|lance|joue)/.test(t) && !/musique|radio|chanson/.test(t)) {
        const m = MOTS.find(([re]) => re.test(t));
        if (m && /^(ambiance|son|bruit|mets|met|lance|joue|je veux)/.test(t)) { choisir(m[1], true); return dire("Ambiance " + scene(m[1]).nom.toLowerCase() + "."); }
        if (/^(mets|lance)? ?(une )?ambiance$/.test(t)) { const id = conseillee(); choisir(id, true); return dire("Ambiance " + scene(id).nom.toLowerCase() + "."); }
      }
      return r0.apply(this, arguments);
    };
    c.repondre.__amb = 1;
  })(0);

  // le cadre se remet en place si Astra redessine l'accueil
  const garder = () => { try { creerCadre(); } catch (e) {} };
  new MutationObserver(() => { if (!cadre || !cadre.isConnected) garder(); }).observe(document.body, { childList: true, subtree: true });
  [500, 2000, 5000].forEach(t => setTimeout(garder, t));

  A.ambiances = { scenes: SCENES, jouer: id => choisir(id || conseillee(), true), arreter: () => arreterSon(), suivante: () => decaler(1), conseillee, enCours: () => enCours && enCours.id };
  (function inscrire(n) { const g = A.gardien; if (!g || !g.inscrire) { if (n < 120) setTimeout(() => inscrire(n + 1), 250); return; } try { g.inscrire("ambiances", { init: garder }); } catch (e) {} })(0);
})();
