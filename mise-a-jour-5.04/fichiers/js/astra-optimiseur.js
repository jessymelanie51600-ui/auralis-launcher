/* Astra · optimiseur automatique
 * Surveille, à très faible coût, la fluidité et les ressources, et allège Astra de lui-même :
 *  - mesure : images/s sur 2 s (toutes les 5 min, écran visible seulement), tâches longues (> 50 ms),
 *    mémoire JS si disponible, batterie (état tenu par Astra) ;
 *  - niveaux : « confort » (tout), « équilibre » (moins d'effets), « économie » (aucun effet décoratif) ;
 *    on descend dès qu'il y a des saccades ou une batterie faible, on remonte seulement après
 *    3 mesures fluides de suite (pas d'effet yo-yo) ;
 *  - ménage quotidien : historique > 30 jours, anciens caches, éléments orphelins.
 * Les niveaux ne touchent qu'aux effets visuels : aucune fonction n'est coupée.
 * API : A.optimiseur.bilan() · A.optimiseur.niveau() · A.optimiseur.mesurer() */
(function () {
  "use strict";
  const A = window.A;
  if (!A) return;
  const NIVEAUX = ["confort", "equilibre", "economie"];
  let niveau = "confort", fluidesDeSuite = 0, longues = 0, dernier = null;
  const racine = document.documentElement;

  try { new PerformanceObserver(l => { longues += l.getEntries().filter(e => e.duration > 50).length; }).observe({ type: "longtask", buffered: false }); } catch (e) {}

  function fps(duree) {
    return new Promise(res => {
      let n = 0, t0 = 0;
      const pas = t => { if (!t0) t0 = t; n++; if (t - t0 < duree) requestAnimationFrame(pas); else res(Math.round((n - 1) * 1000 / (t - t0))); };
      requestAnimationFrame(pas);
    });
  }
  function appliquer(n) {
    if (n === niveau && racine.dataset.optim === n) return;
    niveau = n;
    racine.dataset.optim = n;
    try { if (n === "economie" && A.optim && A.optim.ultra && !(A.etat.reglages || {}).ultra) A.optim.ultra(true); } catch (e) {}
    try { A.emettre && A.emettre("optimisation", n); } catch (e) {}
  }

  let enCours = null;
  function mesurer() {                       // une seule mesure à la fois : les appels simultanés partagent la même
    if (document.hidden) return Promise.resolve(dernier);
    if (!enCours) enCours = mesure().finally(() => { enCours = null; });
    return enCours;
  }
  async function mesure() {
    const app = (A.tableau && A.tableau.appareil) || {};
    const l0 = longues, i = await fps(2000), nLongues = longues - l0;
    const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    const batterie = app.batterie != null ? app.batterie : null, charge = !!app.charge;
    let cible;
    if ((batterie != null && batterie <= 15 && !charge) || i < 30 || nLongues >= 3) cible = "economie";
    else if ((batterie != null && batterie <= 30 && !charge) || i < 50 || nLongues >= 1 || (mem != null && mem > 350)) cible = "equilibre";
    else cible = "confort";
    const iCible = NIVEAUX.indexOf(cible), iActuel = NIVEAUX.indexOf(niveau);
    if (iCible > iActuel) { fluidesDeSuite = 0; appliquer(cible); }            // on allège tout de suite
    else if (iCible < iActuel) { if (++fluidesDeSuite >= 3) { fluidesDeSuite = 0; appliquer(NIVEAUX[iActuel - 1]); } }  // on remonte doucement
    else fluidesDeSuite = 0;
    dernier = { quand: new Date().toISOString(), imagesParSeconde: i, tachesLongues: nLongues, memoireMo: mem, batterie, enCharge: charge, niveau };
    return dernier;
  }

  async function menage() {
    const r = A.etat && A.etat.reglages; if (!r) return;
    const jour = new Date().toDateString();
    if (r.optimMenage === jour) return;
    r.optimMenage = jour;
    const lim = Date.now() - 30 * 864e5;
    ["notifs", "histoMsg"].forEach(k => { if (Array.isArray(A.etat[k])) A.etat[k] = A.etat[k].filter(x => !x || (x.t || 0) >= lim); });
    try { if (window.caches) for (const k of await caches.keys()) if (/^astra-/.test(k) && k !== "astra-" + ((A.migration && A.migration.version) || "")) await caches.delete(k); } catch (e) {}
    document.querySelectorAll("#cinema.ferme").forEach(x => x.remove());                 // salle restée par erreur
    document.querySelectorAll(".bm-bulle.sort").forEach(x => x.remove());                 // bulles déjà sorties
    try { A.sauver && A.sauver(); } catch (e) {}
  }

  (function demarrer(k) {
    if (!(A.etat && document.body && document.body.dataset.vue)) return k < 200 && setTimeout(() => demarrer(k + 1), 250);
    racine.dataset.optim = niveau;
    setTimeout(() => { mesurer(); menage(); }, 8000);                     // après le démarrage
    setInterval(() => { if (!document.hidden) mesurer(); }, 5 * 60e3);   // 2 s de mesure toutes les 5 min
    setInterval(menage, 60 * 60e3);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) setTimeout(mesurer, 1500); });
  })(0);

  A.optimiseur = { mesurer, menage, niveau: () => niveau, bilan: () => dernier, forcer: n => NIVEAUX.includes(n) && appliquer(n) };
})();
