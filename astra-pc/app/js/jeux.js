/* Astra PC · Jeux : les jeux réellement installés sur ce PC.
 * La détection est faite par outils/detecter-jeux.ps1 (lancé par Astra PC à chaque ouverture, ou par « Actualiser »),
 * qui écrit ../donnees/jeux.js. Fiches et images : magasin Steam. Lancement : Steam, Epic, GOG Galaxy, Ubisoft Connect. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PC = window.AstraPC || {}, toast = m => PC.toast ? PC.toast(m) : null;
  const CDN = id => "https://cdn.cloudflare.steamstatic.com/steam/apps/" + id + "/";
  let jeux = [], source = "Tous", vu = "", attente = null;
  try { source = localStorage.getItem("astra_pc_jeuxSource") || "Tous"; } catch (e) {}

  function charger(apres) {
    const s = document.createElement("script");
    s.src = "../donnees/jeux.js?t=" + Date.now();
    s.onload = () => { s.remove(); apres && apres(true); };
    s.onerror = () => { s.remove(); apres && apres(false); };
    document.head.appendChild(s);
  }
  function lire() {
    const d = window.ASTRA_JEUX;
    if (!d) return false;
    if (d.maj === vu) return true;
    vu = d.maj; jeux = (d.jeux || []).map(j => Object.assign({ fiche: null }, j));
    rendre(); return true;
  }

  const date = s => { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d; };
  const depuis = d => { const j = Math.floor((Date.now() - d) / 864e5); return j <= 0 ? "aujourd’hui" : j === 1 ? "hier" : j < 30 ? "il y a " + j + " jours" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }); };
  const go = n => n == null || n === "" ? "—" : (n >= 1 ? String(n).replace(".", ",") + " Go" : Math.round(n * 1024) + " Mo");
  const initiales = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(m => m[0]).join("").toUpperCase();
  const teinte = n => { let x = 0; for (const c of n) x = (x * 31 + c.charCodeAt(0)) % 360; return x; };

  // images : jaquette verticale → bannière du magasin → carte aux initiales
  function jaquette(j, img) {
    const essais = [];
    if (j.steam) essais.push(CDN(j.steam) + "library_600x900_2x.jpg", CDN(j.steam) + "library_600x900.jpg");
    if (j.fiche && j.fiche.entete) essais.push(j.fiche.entete);
    let i = 0;
    const suivant = () => { if (i < essais.length) img.src = essais[i++]; else { img.removeAttribute("src"); img.closest(".jx-carte, .jx-fiche-tete") && img.classList.add("vide"); } };
    img.onerror = suivant; suivant();
  }

  function tries() {
    const q = $("jxRecherche").value.trim().toLowerCase(), t = $("jxTri").value;
    let l = jeux.filter(j => (source === "Tous" || j.source === source) &&
      (!q || [j.nom, j.source].concat(j.fiche ? [].concat(j.fiche.genres || [], j.fiche.studios || [], j.fiche.editeurs || []) : []).join(" ").toLowerCase().includes(q)));
    const k = { nom: j => j.nom.toLowerCase(), joue: j => -(date(j.joue) || 0), taille: j => -(j.taille || 0), note: j => -((j.fiche && j.fiche.note) || 0),
      sortie: j => -(j.fiche && j.fiche.sortie ? (date(j.fiche.sortie.replace(/(\d+) (\w+)\.? (\d{4})/, "$2 $1 $3")) || 0) : 0) }[t] || (j => j.nom.toLowerCase());
    return l.sort((a, b) => { const x = k(a), y = k(b); return x < y ? -1 : x > y ? 1 : a.nom.localeCompare(b.nom); });
  }

  function rendre() {
    const sources = ["Tous"].concat([...new Set(jeux.map(j => j.source))].sort());
    if (!sources.includes(source)) source = "Tous";
    $("jxFiltres").innerHTML = sources.map(s => '<button class="jx-filtre' + (s === source ? " actif" : "") + '" data-src="' + h(s) + '">' + h(s) + (s === "Tous" ? "" : " <small>" + jeux.filter(j => j.source === s).length + "</small>") + "</button>").join("");
    const l = tries(), d = date(window.ASTRA_JEUX && window.ASTRA_JEUX.maj);
    const total = jeux.reduce((s, j) => s + (+j.taille || 0), 0);
    $("jxEtat").textContent = jeux.length ? jeux.length + " jeu" + (jeux.length > 1 ? "x" : "") + " installé" + (jeux.length > 1 ? "s" : "") + " · " + go(Math.round(total * 10) / 10) + " sur le disque" + (d ? " · détection " + depuis(d) + " à " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "") + (l.length !== jeux.length ? " · " + l.length + " affiché" + (l.length > 1 ? "s" : "") : "")
      : "Aucun jeu trouvé sur ce PC pour l’instant (Steam, Epic Games, GOG, Ubisoft Connect, EA app, Battle.net).";
    const g = $("jxGrille"); g.innerHTML = "";
    l.forEach(j => {
      const c = document.createElement("button"); c.className = "jx-carte"; c.style.setProperty("--t", teinte(j.nom));
      const f = j.fiche || {};
      c.innerHTML = '<span class="jx-init">' + h(initiales(j.nom)) + '</span><img alt="" loading="lazy" /><span class="jx-carte-txt"><b>' + h(j.nom) + "</b><small>" + h(j.source) + (f.genres && f.genres[0] ? " · " + h(f.genres[0]) : "") + "</small></span>" + (f.note ? '<span class="jx-note">' + f.note + "</span>" : "");
      jaquette(j, c.querySelector("img"));
      c.addEventListener("click", () => ouvrir(j));
      g.appendChild(c);
    });
    // en vedette : le dernier jeu lancé, sinon le mieux noté
    const v = jeux.filter(j => j.joue).sort((a, b) => date(b.joue) - date(a.joue))[0] || [...jeux].sort((a, b) => ((b.fiche && b.fiche.note) || 0) - ((a.fiche && a.fiche.note) || 0))[0];
    const hero = $("jxHero");
    if (v) {
      hero.style.setProperty("--fond", v.steam ? 'url("' + CDN(v.steam) + 'library_hero.jpg"), url("' + ((v.fiche && v.fiche.fond) || "") + '")' : "none");
      $("jxHeroSur").textContent = v.joue ? "Reprendre · joué " + depuis(date(v.joue)) : "À la une de votre bibliothèque";
      $("jxHeroNom").textContent = v.nom;
      $("jxHeroInfo").textContent = (v.fiche && v.fiche.resume) || v.source + " · " + go(v.taille);
      $("jxHeroJouer").hidden = !v.lancer; $("jxHeroFiche").hidden = false;
      $("jxHeroJouer").onclick = () => jouer(v); $("jxHeroFiche").onclick = () => ouvrir(v);
    }
  }

  function jouer(j) {
    if (!j.lancer) return toast("Ouvrez " + j.source + " pour lancer " + j.nom + ".");
    window.location.href = j.lancer;   // Windows demande la première fois d’autoriser l’ouverture du lanceur
    toast("Lancement de " + j.nom + " via " + j.source + "…");
  }
  function magasin(j) { window.open(j.steam ? "https://store.steampowered.com/app/" + j.steam + "/" : "https://www.google.com/search?q=" + encodeURIComponent(j.nom + " jeu PC"), "_blank", "noopener"); }

  function ouvrir(j) {
    const f = j.fiche || {};
    const deg = "linear-gradient(135deg,hsl(" + teinte(j.nom) + " 50% 30%),#0d1220)";
    $("jxfFond").style.backgroundImage = (j.steam ? 'url("' + CDN(j.steam) + 'library_hero.jpg"), ' + (f.fond ? 'url("' + f.fond + '"), ' : "") : "") + deg;
    $("jxfFond").style.setProperty("--t", teinte(j.nom));
    jaquette(j, $("jxfJaquette")); $("jxfJaquette").classList.remove("vide");
    $("jxfSource").textContent = j.source;
    $("jxfNom").textContent = j.nom;
    $("jxfGenres").innerHTML = (f.genres || []).map(g => "<span>" + h(g) + "</span>").join("") + (f.multijoueur ? "<span>Multijoueur</span>" : "") + (f.manette ? "<span>Manette</span>" : "");
    $("jxfResume").innerHTML = f.resume ? h(f.resume) : '<span class="doux">Pas de fiche trouvée sur le magasin Steam pour ce jeu.</span>';
    const d = date(j.joue), infos = [
      ["Studio", (f.studios || []).join(", ")], ["Éditeur", (f.editeurs || []).join(", ")], ["Sortie", f.sortie],
      ["Note Metacritic", f.note ? f.note + " / 100" : ""], ["Plateforme", j.source], ["Taille", j.taille ? go(j.taille) : ""],
      ["Dernière partie", d ? depuis(d) : ""], ["Dossier", j.dossier]].filter(x => x[1]);
    $("jxfInfos").innerHTML = infos.map(x => "<div><dt>" + h(x[0]) + "</dt><dd" + (x[0] === "Dossier" ? ' class="chemin"' : "") + ">" + h(x[1]) + "</dd></div>").join("");
    $("jxfCaptures").innerHTML = (f.captures || []).map(u => '<button><img loading="lazy" alt="Capture d’écran" src="' + h(u.replace(/\.1920x1080/, ".600x338")) + '" data-grand="' + h(u) + '"></button>').join("");
    $("jxfCaptures").querySelectorAll("img").forEach(i => { i.onerror = () => { if (i.src !== i.dataset.grand) i.src = i.dataset.grand; else i.parentNode.remove(); }; });
    $("jxfJouer").hidden = !j.lancer; $("jxfJouer").onclick = () => jouer(j);
    $("jxfSteam").textContent = j.steam ? "Page Steam" : "Rechercher en ligne"; $("jxfSteam").onclick = () => magasin(j);
    $("jxfSite").hidden = !f.site; $("jxfSite").onclick = () => window.open(f.site, "_blank", "noopener");
    $("jxFiche").hidden = false; $("jxFiche").scrollTop = 0; $("jxfFermer").focus();
  }
  const fermer = () => { $("jxFiche").hidden = true; };
  $("jxfFermer").addEventListener("click", fermer);
  $("jxFiche").addEventListener("click", e => { if (e.target === $("jxFiche")) fermer(); });
  $("jxfCaptures").addEventListener("click", e => { const i = e.target.closest("img"); if (!i) return; $("jxVisioImg").src = i.dataset.grand; $("jxVisio").hidden = false; });
  $("jxVisio").addEventListener("click", () => { $("jxVisio").hidden = true; });
  document.addEventListener("keydown", e => { if (e.key !== "Escape") return; if (!$("jxVisio").hidden) $("jxVisio").hidden = true; else if (!$("jxFiche").hidden) fermer(); });

  $("jxFiltres").addEventListener("click", e => { const b = e.target.closest("[data-src]"); if (!b) return; source = b.dataset.src; try { localStorage.setItem("astra_pc_jeuxSource", source); } catch (x) {} rendre(); });
  $("jxRecherche").addEventListener("input", rendre);
  $("jxTri").addEventListener("change", rendre);

  // Actualiser : relance la détection sur le PC (lien astrapc: enregistré par Astra PC), puis guette le nouveau fichier
  function guetter(duree) {
    clearInterval(attente); const fin = Date.now() + duree;
    attente = setInterval(() => charger(() => { const avant = vu; lire(); if (vu !== avant || Date.now() > fin) { clearInterval(attente); if (vu !== avant) toast("Bibliothèque de jeux à jour."); } }), 4000);
  }
  $("jxActualiser").addEventListener("click", () => {
    toast("Détection des jeux en cours… Autorisez l’ouverture d’« Astra PC » si Windows le demande.");
    window.location.href = "astrapc:jeux";
    guetter(180000);
  });

  // premier chargement ; si la détection lancée à l’ouverture n’a pas encore fini, on attend son résultat
  charger(ok => { if (!(ok && lire())) { $("jxEtat").textContent = "Recherche des jeux installés sur ce PC… (la première détection prend environ une minute)"; guetter(240000); } });
  if (PC.bus) PC.bus.on("WORKSPACE", ws => { if (ws === "jeux") charger(lire); });
})();
