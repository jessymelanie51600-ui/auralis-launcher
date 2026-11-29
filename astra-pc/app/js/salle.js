/* Astra PC · salle de cinéma : la vidéo seule (aucun menu YouTube), ambilight, timeline et commandes d'Astra.
 * YouTube et Vimeo sont pilotés par leur interface officielle de messages (postMessage) ; si le lecteur ne répond pas,
 * la salle repasse sur les commandes du site pour que la vidéo reste toujours lisible. Dailymotion garde ses commandes. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const PC = window.AstraPC || {}, toast = m => PC.toast && PC.toast(m);
  const lire = (k, d) => { try { const v = JSON.parse(localStorage.getItem("astra_pc_" + k)); return v == null ? d : v; } catch (e) { return d; } };
  const ecrire = (k, v) => { try { localStorage.setItem("astra_pc_" + k, JSON.stringify(v)); } catch (e) {} };
  const mmss = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, "0"); return h ? h + ":" + String(m).padStart(2, "0") + ":" + x : m + ":" + x; };

  const S = { type: null, id: null, t: 0, d: 0, charge: 0, joue: false, vol: lire("salleVol", 100), muet: false, vitesse: 1, pilote: false, attente: null, cache: null, url: "" };
  const VITESSES = [1, 1.25, 1.5, 2, 0.75];
  const lecteur = () => $("salleLecteur").contentWindow, clone = () => $("salleAmbiLive").contentWindow;

  function analyser(u) {
    let m;
    if ((m = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/.exec(u))) return { type: "yt", id: m[1] };
    if ((m = /vimeo\.com\/(?:video\/)?(\d+)/.exec(u))) return { type: "vimeo", id: m[1] };
    if ((m = /(?:dailymotion\.com\/video\/|dai\.ly\/)([a-z0-9]+)/i.exec(u))) return { type: "dm", id: m[1] };
    return null;
  }
  const src = (v, ambi, natif) => v.type === "yt"
    ? "https://www.youtube-nocookie.com/embed/" + v.id + "?enablejsapi=1&autoplay=1&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&cc_load_policy=0&disablekb=1&fs=0&controls=" + (natif ? 1 : 0) + (ambi ? "&mute=1&loop=1&playlist=" + v.id : "")
    : v.type === "vimeo" ? "https://player.vimeo.com/video/" + v.id + "?autoplay=1&api=1&dnt=1&title=0&byline=0&portrait=0&pip=0&controls=" + (natif ? 1 : 0) + (ambi ? "&muted=1&loop=1&background=1" : "")
    : "https://www.dailymotion.com/embed/video/" + v.id + "?autoplay=1&queue-enable=false&sharing-enable=false&ui-logo=false" + (ambi ? "&mute=1&controls=0" : "");
  const vignettes = v => v.type === "yt" ? ["https://i.ytimg.com/vi/" + v.id + "/maxresdefault.jpg", "https://i.ytimg.com/vi/" + v.id + "/hqdefault.jpg"]
    : v.type === "vimeo" ? ["https://vumbnail.com/" + v.id + ".jpg"] : ["https://www.dailymotion.com/thumbnail/video/" + v.id];
  const pageSite = v => v.type === "yt" ? "https://www.youtube.com/watch?v=" + v.id + (S.t > 5 ? "&t=" + Math.floor(S.t) + "s" : "") : v.type === "vimeo" ? "https://vimeo.com/" + v.id : "https://www.dailymotion.com/video/" + v.id;

  /* ---------- messages avec le lecteur */
  function envoyer(fen, func, args) {
    if (!fen) return;
    if (S.type === "yt") fen.postMessage(JSON.stringify({ event: "command", func, args: args || [] }), "*");
    else if (S.type === "vimeo") fen.postMessage(JSON.stringify({ method: { playVideo: "play", pauseVideo: "pause", seekTo: "setCurrentTime", setVolume: "setVolume", mute: "setMuted", unMute: "setMuted", setPlaybackRate: "setPlaybackRate" }[func] || func,
      value: func === "setVolume" ? args[0] / 100 : func === "mute" ? true : func === "unMute" ? false : args ? args[0] : undefined }), "*");
  }
  const cmd = (f, a) => envoyer(lecteur(), f, a);
  function ecouter(fen) {
    if (!fen) return;
    if (S.type === "yt") fen.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");
    else if (S.type === "vimeo") ["timeupdate", "progress", "play", "pause", "ended"].forEach(e => fen.postMessage(JSON.stringify({ method: "addEventListener", value: e }), "*"));
  }
  addEventListener("message", e => {
    if ($("salle").hidden || e.source !== lecteur()) return;
    let d = e.data; if (typeof d === "string") { try { d = JSON.parse(d); } catch (x) { return; } }
    if (!d) return;
    if (S.type === "yt" && (d.event === "infoDelivery" || d.event === "initialDelivery" || d.event === "onReady")) {
      const i = d.info || {}; piloteOk();
      if (i.currentTime != null) S.t = i.currentTime;
      if (i.duration) S.d = i.duration;
      if (i.videoLoadedFraction != null) S.charge = i.videoLoadedFraction;
      if (i.playerState != null) { S.joue = i.playerState === 1 || i.playerState === 3; if (i.playerState === 0) fin(); }
      if (i.videoData && i.videoData.title) $("salleTitre").textContent = i.videoData.title;
      if (d.event === "onReady") { cmd("setVolume", [S.vol]); ecouter(lecteur()); }
      rendre();
    } else if (S.type === "vimeo" && (d.event || d.method)) {
      piloteOk();
      const x = d.data || {};
      if (d.event === "ready") { ecouter(lecteur()); cmd("setVolume", [S.vol]); }
      if (d.event === "timeupdate") { S.t = x.seconds; S.d = x.duration; }
      if (d.event === "progress") S.charge = x.percent;
      if (d.event === "play") S.joue = true;
      if (d.event === "pause") S.joue = false;
      if (d.event === "ended") fin();
      rendre();
    }
  });
  // le lecteur a répondu : la salle pilote la vidéo
  function piloteOk() { if (S.pilote) return; S.pilote = true; clearTimeout(S.attente); $("salle").classList.add("pilote"); }

  /* ---------- ouverture / fermeture */
  function ouvrir(v, url) {
    Object.assign(S, { type: v.type, id: v.id, t: 0, d: 0, charge: 0, joue: true, pilote: false, url });
    const sal = $("salle"); sal.className = "salle t-" + v.type + (ambiOn() ? " ambi" : "");
    $("salleTitre").textContent = v.type === "yt" ? "YouTube" : v.type === "vimeo" ? "Vimeo" : "Dailymotion";
    $("salleSource").textContent = v.type === "yt" ? "YouTube" : v.type === "vimeo" ? "Vimeo" : "Dailymotion";
    const vg = vignettes(v);
    [$("salleVignette"), $("sallePause")].forEach(img => { let n = 0; img.style.visibility = ""; img.onerror = () => { if (++n < vg.length) img.src = vg[n]; else img.style.visibility = "hidden"; }; img.src = vg[0]; });
    $("salleLecteur").src = src(v, false, v.type === "dm");
    $("salleAmbiLive").src = ambiOn() && v.type !== "dm" ? src(v, true) : "about:blank";
    $("salleVolume").value = S.vol;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();   // les touches (Espace, flèches) vont à la salle
    sal.hidden = false; montrer(); rendre();
    $("salleLecteur").onload = () => { ecouter(lecteur()); setTimeout(() => ecouter(lecteur()), 800); };
    $("salleAmbiLive").onload = () => setTimeout(() => envoyer(clone(), "mute"), 600);
    // pas de réponse du lecteur en 6 s : on rend les commandes du site, la vidéo reste lisible
    clearTimeout(S.attente);
    if (v.type !== "dm") S.attente = setTimeout(() => { if (S.pilote || sal.hidden) return; $("salleLecteur").src = src(v, false, true); sal.classList.add("natif"); }, 6000);
    else sal.classList.add("natif");
    clearInterval(S.synchro); S.synchro = setInterval(synchro, 4000);
    return true;
  }
  function fermer() {
    $("salleLecteur").src = "about:blank"; $("salleAmbiLive").src = "about:blank";
    $("salle").hidden = true; clearTimeout(S.attente); clearInterval(S.synchro);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  function fin() { S.joue = false; $("salle").classList.add("fini"); $("salleGros").textContent = "↻"; }

  /* ---------- ambilight : vignette floutée de la vidéo + copie vivante, muette, synchronisée */
  const ambiOn = () => lire("ambilight", true);
  function synchro() {
    if (!S.pilote || !ambiOn() || S.type === "dm") return;
    envoyer(clone(), "seekTo", [S.t + 0.3, true]);
    envoyer(clone(), S.joue ? "playVideo" : "pauseVideo");
    envoyer(clone(), "mute");
  }
  $("salleAmbilight").addEventListener("click", () => {
    const on = !ambiOn(); ecrire("ambilight", on);
    $("salle").classList.toggle("ambi", on);
    $("salleAmbiLive").src = on && S.type !== "dm" ? src({ type: S.type, id: S.id }, true) : "about:blank";
    if (on) setTimeout(synchro, 1500);
  });

  /* ---------- commandes */
  function rendre() {
    const sal = $("salle"), p = S.d ? S.t / S.d : 0;
    $("salleT").textContent = mmss(S.t); $("salleD").textContent = mmss(S.d);
    $("salleProg").style.width = (p * 100).toFixed(2) + "%"; $("salleTete").style.left = (p * 100).toFixed(2) + "%";
    $("salleCharge").style.width = Math.min(100, S.charge * 100).toFixed(1) + "%";
    $("sallePlay").textContent = S.joue ? "❚❚" : "▶";
    sal.classList.toggle("en-pause", !S.joue && S.pilote);
    if (S.joue) { sal.classList.remove("fini"); $("salleGros").textContent = "▶"; }
    $("salleSon").textContent = S.muet || S.vol == 0 ? "🔇" : S.vol < 50 ? "🔉" : "🔊";
    $("salleAmbilight").classList.toggle("actif", ambiOn());
    $("salleVitesse").textContent = String(S.vitesse).replace(".", ",") + "×";
    $("salleExterne").textContent = "Ouvrir sur " + (S.type === "yt" ? "YouTube" : S.type === "vimeo" ? "Vimeo" : "Dailymotion");
  }
  function basculer() {
    if (!S.pilote) return;
    if ($("salle").classList.contains("fini")) { cmd("seekTo", [0, true]); cmd("playVideo"); S.joue = true; }
    else { cmd(S.joue ? "pauseVideo" : "playVideo"); S.joue = !S.joue; }
    synchro(); rendre(); montrer();
  }
  function aller(t) { if (!S.pilote || !S.d) return; S.t = Math.max(0, Math.min(S.d - 0.5, t)); cmd("seekTo", [S.t, true]); envoyer(clone(), "seekTo", [S.t, true]); rendre(); montrer(); }
  function volume(v) { S.vol = Math.max(0, Math.min(100, v)); ecrire("salleVol", S.vol); $("salleVolume").value = S.vol; cmd("setVolume", [S.vol]); if (S.muet && S.vol > 0) { S.muet = false; cmd("unMute"); } rendre(); montrer(); }
  function plein() { const e = $("salle"); document.fullscreenElement ? document.exitFullscreen() : e.requestFullscreen && e.requestFullscreen().catch(() => {}); }

  $("salleVoile").addEventListener("click", basculer);
  $("salleVoile").addEventListener("dblclick", plein);
  $("sallePlay").addEventListener("click", basculer);
  $("salleRecul").addEventListener("click", () => aller(S.t - 10));
  $("salleAvance").addEventListener("click", () => aller(S.t + 10));
  $("salleSon").addEventListener("click", () => { S.muet = !S.muet; cmd(S.muet ? "mute" : "unMute"); rendre(); });
  $("salleVolume").addEventListener("input", e => volume(+e.target.value));
  $("salleVitesse").addEventListener("click", () => { S.vitesse = VITESSES[(VITESSES.indexOf(S.vitesse) + 1) % VITESSES.length]; cmd("setPlaybackRate", [S.vitesse]); envoyer(clone(), "setPlaybackRate", [S.vitesse]); rendre(); });
  $("salleExterne").addEventListener("click", () => { const u = pageSite(S); cmd("pauseVideo"); S.joue = false; rendre(); PC.cinema ? PC.cinema(u) : window.open(u, "_blank", "noopener"); });
  $("salleGrand").addEventListener("click", plein);
  $("salleFermer").addEventListener("click", fermer);

  // timeline : clic, glisser, survol avec l'heure, clavier
  const piste = $("sallePiste");
  const ratio = e => { const r = piste.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  piste.addEventListener("pointermove", e => { const r = ratio(e); $("salleBulle").textContent = mmss(r * S.d); $("salleBulle").style.left = (r * 100) + "%"; if (piste.glisse) { S.t = r * S.d; rendre(); } });
  piste.addEventListener("pointerdown", e => { piste.glisse = true; piste.setPointerCapture(e.pointerId); S.t = ratio(e) * S.d; rendre(); });
  piste.addEventListener("pointerup", e => { if (!piste.glisse) return; piste.glisse = false; aller(ratio(e) * S.d); });
  piste.addEventListener("keydown", e => { if (e.key === "ArrowLeft") { aller(S.t - 5); e.preventDefault(); e.stopPropagation(); } if (e.key === "ArrowRight") { aller(S.t + 5); e.preventDefault(); e.stopPropagation(); } });

  document.addEventListener("keydown", e => {
    if ($("salle").hidden) return;
    if (e.target.matches && e.target.matches("input[type=text],input:not([type]),textarea")) return;
    const k = e.key.toLowerCase();
    if (k === "escape") { if (!document.fullscreenElement) fermer(); }
    else if (k === " " || k === "k") basculer();
    else if (k === "arrowleft" || k === "j") aller(S.t - 10);
    else if (k === "arrowright" || k === "l") aller(S.t + 10);
    else if (k === "arrowup") volume(S.vol + 5);
    else if (k === "arrowdown") volume(S.vol - 5);
    else if (k === "m") $("salleSon").click();
    else if (k === "f") plein();
    else if (/^[0-9]$/.test(k)) aller(S.d * (+k) / 10);
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  // commandes et curseur masqués pendant la lecture, réapparaissent au moindre mouvement
  function montrer() { const s = $("salle"); s.classList.add("bouge"); clearTimeout(S.cache); S.cache = setTimeout(() => { if (S.joue && !piste.glisse && !s.matches(".salle-cmd:hover")) s.classList.remove("bouge"); }, 2600); }
  $("salle").addEventListener("pointermove", montrer);

  window.AstraSalle = { lire: u => { const v = analyser(u); return v ? ouvrir(v, u) : false; }, fermer };
})();
