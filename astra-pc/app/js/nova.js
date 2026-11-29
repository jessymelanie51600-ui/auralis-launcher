/* Astra PC · NOVA : votre espace de projets (appli locale http://localhost:3199) relié à Astra.
 * État en direct (ouvert / arrêté), et, quand NOVA fournit /api/astra/resume, les vrais chiffres :
 * nouveaux fichiers, projets, fichiers, espace, derniers fichiers. Le jeton d'accès est copié par le lanceur (../donnees/nova.js). */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PC = window.AstraPC || {};
  const conf = () => Object.assign({ url: "http://localhost:3199", jeton: "" }, window.ASTRA_NOVA || {});
  const taille = o => !o ? "0 o" : o >= 1 << 30 ? (o / (1 << 30)).toFixed(1).replace(".", ",") + " Go" : o >= 1 << 20 ? Math.round(o / (1 << 20)) + " Mo" : Math.max(1, Math.round(o / 1024)) + " Ko";
  const depuis = d => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? "à l’instant" : m < 60 ? "il y a " + m + " min" : m < 1440 ? "il y a " + Math.round(m / 60) + " h" : new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); };
  let precedent = null, nouveauxAvant = null;
  window.AstraNova = { etat: null, resume: null };

  function charger(fin) { let n = 0; ["nova.js", "nova-etat.js"].forEach(f => { const s = document.createElement("script"); s.src = "../donnees/" + f + "?t=" + Date.now(); s.onload = s.onerror = () => { s.remove(); if (++n === 2) fin(); }; document.head.appendChild(s); }); }

  async function verifier() {
    const c = conf(); let ouvert = false, r = null, ms = null;
    const t0 = performance.now();
    try { await fetch(c.url + "/", { mode: "no-cors", cache: "no-store", signal: AbortSignal.timeout(2500) }); ouvert = true; ms = Math.round(performance.now() - t0); } catch (e) {}
    voyant(ouvert, ms);
    if (ouvert && c.jeton) {
      try { const x = await fetch(c.url + "/api/astra/resume", { headers: { "X-Astra-Jeton": c.jeton }, cache: "no-store", signal: AbortSignal.timeout(4000) }); if (x.ok) r = await x.json(); } catch (e) {}
    }
    AstraNova.etat = ouvert; AstraNova.resume = r;
    rendre(ouvert, r);
  }
  // voyant : vert qui pulse = serveur en ligne ; rouge = hors ligne ; avec temps de réponse et durée
  function voyant(ouvert, ms) {
    let et = {}; try { et = JSON.parse(localStorage.getItem("astra_pc_novaVoyant")) || {}; } catch (e) {}
    if (et.ouvert !== ouvert) { et = { ouvert, depuis: Date.now() }; try { localStorage.setItem("astra_pc_novaVoyant", JSON.stringify(et)); } catch (e) {} }
    const v = $("novaVoyant"); v.classList.toggle("en-ligne", ouvert); v.classList.toggle("hors-ligne", !ouvert);
    $("novaPing").textContent = ouvert ? "répond en " + ms + " ms" : "ne répond pas";
    const m = Math.round((Date.now() - et.depuis) / 60000);
    $("novaDepuis").textContent = (ouvert ? "en ligne depuis " : "hors ligne depuis ") + (m < 1 ? "moins d’une minute" : m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0")) + " · vérifié à " + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }
  function rendre(ouvert, r) {
    $("novaEtat").textContent = ouvert ? "serveur en ligne" : "serveur hors ligne";
    $("wNova").classList.toggle("ouvert", ouvert);
    $("novaChiffres").hidden = !r;
    if (r) {
      $("novaNouveaux").textContent = r.nouveaux || 0; $("novaProjets").textContent = r.projets || 0;
      $("novaFichiers").textContent = r.fichiers || 0; $("novaEspace").textContent = taille(r.espace);
      $("novaListe").innerHTML = (r.derniers || []).slice(0, 4).map(f => '<li><button data-nova="' + h(f.lien || "/") + '"><b>' + h(f.nom) + "</b><small>" + h(f.projet || "") + " · " + taille(f.taille) + " · " + depuis(f.date) + "</small></button></li>").join("");
      $("novaNote").textContent = r.nom ? "Espace de " + r.nom + (r.partages ? " · " + r.partages + " partage" + (r.partages > 1 ? "s" : "") : "") : "";
      $("novaNouv").textContent = r.nouveaux ? "Nouveautés (" + r.nouveaux + ")" : "Nouveautés";
      // un nouveau fichier arrive dans NOVA : Astra prévient
      if (nouveauxAvant != null && r.nouveaux > nouveauxAvant && PC.notifier) PC.notifier("NOVA", (r.nouveaux - nouveauxAvant) + " nouveau" + (r.nouveaux - nouveauxAvant > 1 ? "x" : "") + " fichier" + (r.nouveaux - nouveauxAvant > 1 ? "s" : "") + (r.derniers && r.derniers[0] ? " : " + r.derniers[0].nom : ""));
      nouveauxAvant = r.nouveaux || 0;
    } else {
      $("novaListe").innerHTML = "";
      $("novaNote").textContent = ouvert ? (conf().jeton ? "NOVA est ouvert. Les chiffres s’afficheront dès que NOVA aura sa liaison Astra." : "NOVA est ouvert. Liaison Astra en attente : elle s’active à la prochaine ouverture d’Astra PC.")
        : "NOVA est arrêté. Astra le démarre à chaque ouverture ; sinon, bouton « Démarrer NOVA ».";
    }
    // démarrage par Astra : état et, en cas d'échec, ce que NOVA a affiché
    const E = window.ASTRA_NOVA_ETAT;
    $("novaDemarrer").hidden = ouvert; $("novaOuvrir").hidden = !ouvert; $("novaNouv").hidden = !ouvert;
    const echec = !ouvert && E && (E.etat === "echec" || E.etat === "absent");
    $("novaJournal").hidden = !(echec && E.journal && E.journal.length);
    if (echec) { $("novaNote").textContent = E.message; $("novaJournal").textContent = (E.journal || []).join("\n"); }
    else if (!ouvert && E && E.etat === "demarrage") $("novaNote").textContent = "Démarrage de NOVA…";
    if (precedent !== ouvert && precedent !== null && PC.toast) PC.toast(ouvert ? "NOVA est ouvert." : "NOVA s’est arrêté.");
    precedent = ouvert;
  }
  function ouvrir(chemin) {
    const c = conf(), u = c.url + (chemin || "/");
    const W = Math.min(screen.availWidth - 60, 1320), H = Math.min(screen.availHeight - 60, 880);
    const w = window.open(u, "astra-nova", "popup=yes,width=" + W + ",height=" + H + ",left=" + Math.round((screen.availWidth - W) / 2) + ",top=" + Math.round((screen.availHeight - H) / 2));
    if (w) try { w.focus(); } catch (e) {}
    setTimeout(verifier, 3000);
  }
  $("novaOuvrir").addEventListener("click", () => ouvrir("/"));
  $("novaDemarrer").addEventListener("click", () => {
    PC.toast && PC.toast("Astra démarre NOVA… Autorisez l’ouverture d’« Astra PC » si Windows le demande.");
    window.location.href = "astrapc:nova";
    let n = 0; const t = setInterval(() => { charger(verifier); if (++n > 20 || AstraNova.etat) clearInterval(t); }, 2500);
  });
  $("novaNouv").addEventListener("click", () => ouvrir("/nouveautes"));
  $("novaListe").addEventListener("click", e => { const b = e.target.closest("[data-nova]"); if (b) ouvrir(b.dataset.nova); });
  (PC.commandes || []).push(t => { if (/^(ouvre |lance )?nova$/i.test(t.trim())) { ouvrir("/"); return "J’ouvre NOVA."; } return null; });
  charger(verifier); setInterval(() => { if (!document.hidden) charger(verifier); }, 10000);
})();
