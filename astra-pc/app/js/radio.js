/* Astra PC · Radio : les radios françaises connues et toutes les radios du monde, en direct.
 * Flux Radio France : icecast.radiofrance.fr. Les autres adresses et les logos viennent de l'annuaire ouvert
 * Radio Browser (radio-browser.info), gardés en cache une semaine ; si un flux ne répond plus, Astra en cherche un autre. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PC = window.AstraPC || {}, toast = m => PC.toast && PC.toast(m);
  const lire = (k, d) => { try { const v = JSON.parse(localStorage.getItem("astra_pc_" + k)); return v == null ? d : v; } catch (e) { return d; } };
  const ecrire = (k, v) => { try { localStorage.setItem("astra_pc_" + k, JSON.stringify(v)); } catch (e) {} };
  const RF = n => "https://icecast.radiofrance.fr/" + n + "-hifi.aac";
  const STATIONS = [
    { n: "France Inter", u: RF("franceinter"), c: "#e2001a", g: "Généraliste" }, { n: "franceinfo", u: RF("franceinfo"), c: "#ffc800", g: "Info" },
    { n: "RTL", q: "RTL", c: "#e30613", g: "Généraliste" }, { n: "Europe 1", q: "Europe 1", c: "#0a2c6b", g: "Généraliste" },
    { n: "RMC", q: "RMC", c: "#0a3a7a", g: "Info · sport" }, { n: "France Culture", u: RF("franceculture"), c: "#6d1d8a", g: "Culture" },
    { n: "NRJ", q: "NRJ", c: "#d4002a", g: "Hits" }, { n: "Fun Radio", q: "Fun Radio", c: "#e5007d", g: "Dance" },
    { n: "Skyrock", q: "Skyrock", c: "#111111", g: "Rap · RnB" }, { n: "RTL2", q: "RTL2", c: "#cf0a2c", g: "Pop rock" },
    { n: "Nostalgie", q: "Nostalgie", c: "#00427a", g: "Classiques" }, { n: "Chérie FM", q: "Cherie FM", c: "#e4007c", g: "Love songs" },
    { n: "Rire & Chansons", q: "Rire et Chansons", c: "#ff7a00", g: "Humour" }, { n: "RFM", q: "RFM", c: "#0b1e3f", g: "Pop" },
    { n: "Europe 2", q: "Europe 2", c: "#1d1d1b", g: "Pop rock" }, { n: "Radio Nova", q: "Radio Nova", c: "#ff3c00", g: "Éclectique" },
    { n: "FIP", u: RF("fip"), c: "#e2007a", g: "Éclectique" }, { n: "Mouv'", u: RF("mouv"), c: "#ff2c50", g: "Rap" },
    { n: "France Musique", u: RF("francemusique"), c: "#c4002d", g: "Classique" }, { n: "Radio Classique", q: "Radio Classique", c: "#a6192e", g: "Classique" },
    { n: "TSF Jazz", q: "TSF Jazz", c: "#111111", g: "Jazz" }, { n: "BFM Business", q: "BFM Business", c: "#00205b", g: "Économie" },
    { n: "RFI", q: "RFI Monde", c: "#d5001c", g: "Monde" }, { n: "ici Champagne-Ardenne", q: "France Bleu Champagne", c: "#1a4b9b", g: "Locale" },
  ];
  const ANNUAIRES = ["https://de1.api.radio-browser.info", "https://fi1.api.radio-browser.info", "https://nl1.api.radio-browser.info", "https://de2.api.radio-browser.info"];
  const audio = new Audio(); audio.preload = "none";
  let actuelle = null, essais = 0, cache = lire("radioCache", {}), favoris = lire("radioFavoris", []);

  async function annuaire(chemin) {
    for (const base of ANNUAIRES) {
      try { const r = await fetch(base + chemin, { signal: AbortSignal.timeout(6000) }); if (r.ok) return await r.json(); } catch (e) {}
    }
    return null;
  }
  const simple = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "");
  async function resoudre(st, eviter) {
    const k = simple(st.n), c = cache[k];
    if (!eviter && c && c.u && Date.now() - c.t < 7 * 864e5) return c;
    const l = await annuaire("/json/stations/search?name=" + encodeURIComponent(st.q || st.n) + "&countrycode=FR&hidebroken=true&order=clickcount&reverse=true&limit=8");
    if (!l || !l.length) return c || null;
    const cible = simple(st.q || st.n);
    const bons = l.filter(x => x.url_resolved && simple(x.name).startsWith(cible)).concat(l.filter(x => x.url_resolved && !simple(x.name).startsWith(cible)));
    const choix = bons.find(x => !eviter || x.url_resolved !== eviter) || bons[0];
    if (!choix) return null;
    cache[k] = { u: choix.url_resolved, logo: choix.favicon || "", t: Date.now(), uuid: choix.stationuuid };
    ecrire("radioCache", cache); return cache[k];
  }

  async function jouer(st) {
    actuelle = st; essais = 0; rendreLecteur("connexion…");
    let url = st.u;
    if (!url) { const r = await resoudre(st); if (actuelle !== st) return; url = r && r.u; }
    if (!url) { rendreLecteur(""); return toast("Je ne trouve pas le flux de " + st.n + " pour le moment."); }
    lancer(url);
  }
  function lancer(url) {
    try { if (window.AstraSalle && !$("salle").hidden) AstraSalle.fermer(); } catch (e) {}
    audio.src = url; audio.volume = lire("radioVol", 80) / 100;
    audio.play().then(() => { ecrire("radioDerniere", actuelle.n); rendreLecteur("en direct"); }).catch(() => {});
  }
  // flux muet ou coupé : un autre flux de la même radio, puis on abandonne proprement
  audio.addEventListener("error", async () => {
    if (!actuelle || !audio.src || audio.src === location.href) return;
    if (essais++ >= 2) { rendreLecteur(""); return toast(actuelle.n + " ne répond pas. Réessayez dans un moment."); }
    rendreLecteur("nouvelle connexion…");
    const r = await resoudre(actuelle, audio.src); if (r && r.u) lancer(r.u); else rendreLecteur("");
  });
  audio.addEventListener("playing", () => rendreLecteur("en direct"));
  audio.addEventListener("waiting", () => rendreLecteur("mise en mémoire…"));
  audio.addEventListener("pause", () => rendreLecteur(audio.src ? "en pause" : ""));
  function arreter() { audio.pause(); audio.removeAttribute("src"); audio.load(); actuelle = null; rendreLecteur(""); }

  /* ---------- affichage */
  const logo = st => { const c = cache[simple(st.n)]; return c && c.logo ? c.logo : ""; };
  const tuile = (st, extra) => '<button class="rd-tuile' + (actuelle && actuelle.n === st.n ? " actif" : "") + '" data-radio="' + h(st.n) + '" style="--c:' + (st.c || "#4f7cff") + '"' + (extra || "") + '>' +
    '<span class="rd-logo">' + (logo(st) ? '<img alt="" loading="lazy" src="' + h(logo(st)) + '" onerror="this.remove()">' : "") + "<i>" + h(st.n.replace(/[^A-Za-zÀ-ÿ0-9 ]/g, "").split(" ").map(m => m[0]).join("").slice(0, 3)) + "</i></span>" +
    "<span><b>" + h(st.n) + "</b><small>" + h(st.g || "") + "</small></span>" + (favoris.includes(st.n) ? '<em title="Favori">★</em>' : "") + "</button>";
  function rendre() {
    const l = [...STATIONS].sort((a, b) => favoris.includes(b.n) - favoris.includes(a.n));
    $("rdGrille").innerHTML = l.map(st => tuile(st)).join("");
  }
  function rendreLecteur(etat) {
    const on = !!(actuelle && etat);
    ["rdLecteur", "rdMini"].forEach(id => $(id).hidden = !on);
    if (on) {
      $("rdNom").textContent = actuelle.n; $("rdEtat").textContent = etat; $("rdMiniNom").textContent = actuelle.n;
      const lg = logo(actuelle); $("rdLogo").innerHTML = "<i>" + h(actuelle.n.replace(/[^A-Za-zÀ-ÿ0-9 ]/g, "").split(" ").map(m => m[0]).join("").slice(0, 3)) + "</i>" + (lg ? '<img alt="" src="' + h(lg) + '" onerror="this.remove()">' : "");
      $("rdLogo").style.setProperty("--c", actuelle.c || "#4f7cff");
      const pause = audio.paused; $("rdPlay").textContent = pause ? "▶" : "❚❚"; $("rdMiniPlay").textContent = pause ? "▶" : "❚❚";
      $("rdFav").textContent = favoris.includes(actuelle.n) ? "★ Favori" : "☆ Favori";
      $("rdLecteur").classList.toggle("direct", etat === "en direct");
      $("rdMini").classList.toggle("direct", etat === "en direct");
    }
    document.querySelectorAll(".rd-tuile").forEach(b => b.classList.toggle("actif", !!(actuelle && b.dataset.radio === actuelle.n)));
    if (PC.bus) PC.bus.emit("RADIO", on ? { nom: actuelle.n, etat } : null);
  }
  // logos : demandés une fois à l'annuaire, puis gardés
  async function logos() {
    for (const st of STATIONS) { if (!cache[simple(st.n)] || !cache[simple(st.n)].logo) { await resoudre(st); } }
    rendre();
  }

  /* ---------- recherche dans toutes les radios du monde */
  let trouvees = [];
  $("rdForm").addEventListener("submit", async e => {
    e.preventDefault(); const q = $("rdRecherche").value.trim();
    if (!q) { $("rdRecherche").focus(); return toast("Tapez le nom d’une radio, une ville ou un style (jazz, rock, Reims…)."); }
    $("rdResultats").innerHTML = '<p class="note">Recherche…</p>';
    const [n, t] = await Promise.all([annuaire("/json/stations/search?name=" + encodeURIComponent(q) + "&hidebroken=true&order=clickcount&reverse=true&limit=12"),
      annuaire("/json/stations/search?tag=" + encodeURIComponent(q.toLowerCase()) + "&hidebroken=true&order=clickcount&reverse=true&limit=12")]);
    if (!n && !t) { $("rdResultats").innerHTML = '<p class="note">L’annuaire des radios ne répond pas. Vérifiez la connexion.</p>'; return; }
    const vu = new Set(); trouvees = [].concat(n || [], t || []).filter(x => x.url_resolved && !vu.has(x.stationuuid) && vu.add(x.stationuuid)).slice(0, 16)
      .map(x => ({ n: x.name.trim(), u: x.url_resolved, g: [x.country, (x.tags || "").split(",")[0]].filter(Boolean).join(" · "), c: "#4f7cff", logo: x.favicon }));
    trouvees.forEach(x => { if (x.logo) cache[simple(x.n)] = { u: x.u, logo: x.logo, t: Date.now() }; });
    $("rdResultats").innerHTML = trouvees.length ? '<div class="rd-grille">' + trouvees.map(st => tuile(st, ' data-trouvee="1"')).join("") + "</div>" : '<p class="note">Aucune radio trouvée pour « ' + h(q) + " ».</p>";
  });

  /* ---------- commandes */
  const trouver = n => STATIONS.find(s => s.n === n) || trouvees.find(s => s.n === n) || favorisInconnus().find(s => s.n === n);
  const favorisInconnus = () => lire("radioAutres", []);
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-radio]"); if (!b) return;
    const st = trouver(b.dataset.radio); if (!st) return;
    if (actuelle && actuelle.n === st.n && !audio.paused) return arreter();
    jouer(st);
  });
  $("rdPlay").addEventListener("click", () => audio.paused ? (audio.src ? audio.play().catch(() => {}) : actuelle && jouer(actuelle)) : audio.pause());
  $("rdMiniPlay").addEventListener("click", () => $("rdPlay").click());
  $("rdStop").addEventListener("click", arreter);
  $("rdMiniStop").addEventListener("click", arreter);
  $("rdMiniNom").addEventListener("click", () => PC.aller && PC.aller("cinema"));
  $("rdVolume").value = lire("radioVol", 80);
  $("rdVolume").addEventListener("input", e => { audio.volume = e.target.value / 100; ecrire("radioVol", +e.target.value); });
  $("rdFav").addEventListener("click", () => {
    if (!actuelle) return; const n = actuelle.n;
    favoris = favoris.includes(n) ? favoris.filter(x => x !== n) : [n].concat(favoris); ecrire("radioFavoris", favoris);
    if (!STATIONS.find(s => s.n === n) && favoris.includes(n)) { const a = favorisInconnus().filter(s => s.n !== n); a.push(actuelle); ecrire("radioAutres", a); STATIONS.push(actuelle); }
    rendre(); rendreLecteur($("rdEtat").textContent);
  });
  // radios trouvées et mises en favori : elles restent dans la grille
  favorisInconnus().forEach(s => { if (!STATIONS.find(x => x.n === s.n)) STATIONS.push(s); });

  // Spotlight : « radio NRJ », « mets France Inter », « écoute FIP », « coupe la radio »
  (PC.commandes || []).push(t => {
    const b = t.toLowerCase().trim();
    if (/^(coupe|arr[êe]te|stop)( la)? radio$/.test(b)) { arreter(); return "Radio coupée."; }
    const m = /^(?:radio|mets|met|écoute|ecoute|lance|joue)\s+(?:la radio\s+)?(.+)$/i.exec(t.trim()); if (!m) return null;
    const v = simple(m[1]); if (!v) return null;
    const st = STATIONS.find(s => simple(s.n) === v) || STATIONS.find(s => simple(s.n).startsWith(v) || v.startsWith(simple(s.n)));
    if (!st) { if (/^radio\s/i.test(t)) { PC.aller && PC.aller("cinema"); $("rdRecherche").value = m[1]; $("rdForm").requestSubmit(); return "Je cherche « " + m[1] + " » parmi les radios du monde."; } return null; }
    jouer(st); return "Je mets " + st.n + ".";
  });

  window.AstraRadio = { jouer: n => { const st = trouver(n); if (st) jouer(st); }, arreter, actuelle: () => actuelle && !audio.paused ? actuelle.n : null, derniere: () => lire("radioDerniere", null) };
  rendre(); setTimeout(logos, 2500);
})();
