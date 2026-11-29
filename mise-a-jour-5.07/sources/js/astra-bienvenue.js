/* Astra 5.07 · bienvenue en 3 écrans (30 secondes), une seule fois : thème, autorisations, clé Gemini (facultative). */
(function () {
  "use strict";
  const A = window.A; if (!A) return;
  const R = () => (A.etat && A.etat.reglages) || {};
  const sauver = () => { try { A.sauver && A.sauver(); } catch (e) {} };
  let ecran = 0, el = null;
  const ETAPES = [
    () => '<small>Bienvenue · 1 / 3</small><h2>Votre ambiance</h2><p>Vous pourrez changer plus tard en disant « thème sombre » ou « thème graphite ».</p>' +
      '<div class="bv-choix"><button data-theme="graphite" class="bv-mineral"><i></i><b>Pur Clair Minéral</b><span>graphite et or, lumineux</span></button>' +
      '<button data-theme="sombre" class="bv-oled"><i></i><b>Soir OLED</b><span>noir profond, économise la batterie</span></button></div>',
    () => '<small>Bienvenue · 2 / 3</small><h2>Notifications et position</h2><p>Astra lit vos messages pour vous les résumer et utilise votre position pour la météo et les trajets. Rien ne quitte le téléphone sans vous.</p>' +
      '<button class="bv-plein" data-action="droits">Autoriser</button><button class="bv-lien" data-action="suite">Plus tard</button>',
    () => '<small>Bienvenue · 3 / 3</small><h2>Clé Gemini</h2><p>Facultative : elle rend Astra plus intelligente. Sans clé, Astra répond en mode local.</p>' +
      '<input id="bv-cle" type="password" autocomplete="off" placeholder="Collez votre clé (AQ… ou AIza…)" />' +
      '<button class="bv-plein" data-action="cle">Enregistrer la clé</button><button class="bv-lien" data-action="local">Passer, utiliser le mode local</button>',
  ];
  function montrer() {
    if (!el) { el = document.createElement("section"); el.id = "bienvenue"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); document.body.appendChild(el); el.addEventListener("click", clic); }
    el.innerHTML = '<div class="bv-carte">' + ETAPES[ecran]() + '<nav class="bv-points">' + ETAPES.map((_, i) => "<i" + (i === ecran ? ' class="actif"' : "") + "></i>").join("") + "</nav></div>";
  }
  function suite() { ecran++; if (ecran >= ETAPES.length) return finir(); montrer(); }
  function finir() { R().bienvenue507 = true; sauver(); if (el) el.remove(); el = null; }
  function clic(e) {
    const t = e.target.closest("[data-theme],[data-action]"); if (!t) return;
    if (t.dataset.theme) {
      try { A.finitions && A.finitions.theme(t.dataset.theme); } catch (x) {}
      R().oled = t.dataset.theme === "sombre"; document.documentElement.classList.toggle("oled", R().oled); sauver(); suite(); return;
    }
    const a = t.dataset.action;
    if (a === "droits") {
      try { A.guideDroits && A.guideDroits.ouvrir(); setTimeout(() => { const b = document.getElementById("gd-tout"); b && b.click(); }, 150); } catch (x) {}
      suite();
    } else if (a === "suite") suite();
    else if (a === "cle") {
      const v = (el.querySelector("#bv-cle").value || "").trim();
      if (!/^(AQ\.|AIza)[\w.-]{20,}$/.test(v)) { const i = el.querySelector("#bv-cle"); i.value = ""; i.placeholder = "Cette clé ne ressemble pas à une clé Gemini (AQ… ou AIza…)"; i.focus(); return; }
      try { A.secret && A.secret(v); } catch (x) {}
      finir();
    } else if (a === "local") finir();
  }
  (function demarrer(n) {
    if (!A.etat || !A.etat.reglages) { if (n < 120) setTimeout(() => demarrer(n + 1), 250); return; }
    document.documentElement.classList.toggle("oled", !!R().oled);
    if (R().bienvenue507) return;
    setTimeout(montrer, 600);
  })(0);
  A.bienvenue = { montrer: () => { ecran = 0; montrer(); } };
})();
