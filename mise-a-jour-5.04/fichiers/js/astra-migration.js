/* Astra · nettoyage de mise à jour (une seule fois par version)
 * Au premier lancement d'une nouvelle version :
 *  - supprime les caches hors ligne des anciennes versions (CacheStorage « astra-x.yy ») ;
 *  - vide les données temporaires de session (sessionStorage) ;
 *  - allège l'état d'Astra : notifications et historique de messages de plus de 30 jours,
 *    envois de SMS programmés déjà passés.
 * Ne touche JAMAIS à la mémoire d'Astra, aux réglages, au profil, aux rappels à venir, à l'agenda
 * ni à la musique enregistrée (IndexedDB).  API : A.migration.bilan() */
(function () {
  "use strict";
  const A = window.A;
  if (!A) return;
  const VERSION = "5.04";
  const JOURS = 30 * 864e5;
  let bilan = null;

  async function nettoyer() {
    const r = A.etat && A.etat.reglages;
    if (!r || r.migration === VERSION) return null;
    const avant = JSON.stringify(A.etat).length;
    const res = { version: VERSION, caches: [], notifs: 0, messages: 0, smsProg: 0, octets: 0 };

    // 1. anciens caches hors ligne (le service worker 5.04 utilise « astra-5.04 »)
    try {
      if (window.caches && caches.keys) {
        for (const k of await caches.keys()) if (/^astra-/.test(k) && k !== "astra-" + VERSION) { await caches.delete(k); res.caches.push(k); }
      }
    } catch (e) {}
    // 2. données temporaires de session
    try { sessionStorage.clear(); } catch (e) {}
    // 3. état d'Astra : uniquement l'historique ancien
    const lim = Date.now() - JOURS;
    const garder = (liste, test) => { if (!Array.isArray(liste)) return [liste, 0]; const g = liste.filter(test); return [g, liste.length - g.length]; };
    let n;
    [A.etat.notifs, n] = garder(A.etat.notifs, x => !x || (x.t || 0) >= lim); res.notifs = n;
    if (A.etat.histoMsg) { [A.etat.histoMsg, n] = garder(A.etat.histoMsg, x => !x || (x.t || 0) >= lim); res.messages = n; }
    if (A.etat.smsProg) { [A.etat.smsProg, n] = garder(A.etat.smsProg, x => !x || (x.t || 0) > Date.now()); res.smsProg = n; }

    r.migration = VERSION;
    try { A.sauver && A.sauver(); } catch (e) {}
    res.octets = Math.max(0, avant - JSON.stringify(A.etat).length);
    bilan = res;
    const ko = Math.round(res.octets / 1024), menage = res.caches.length || res.notifs || res.messages || res.smsProg;
    try {
      A.cerveau && A.cerveau.dire && A.cerveau.dire("Mise à jour " + VERSION + " installée." +
        (menage ? " J’ai fait le ménage" + (ko ? " : " + ko + " Ko libérés" : "") + ", votre mémoire et vos réglages sont intacts." : ""));
    } catch (e) {}
    return res;
  }

  // après le démarrage complet d'Astra (son état est rechargé pendant l'initialisation)
  (function attendre(k) {
    if (A.etat && A.etat.reglages && A.sauver && document.body && document.body.dataset.vue) setTimeout(nettoyer, 3000);
    else if (k < 200) setTimeout(() => attendre(k + 1), 250);
  })(0);

  A.migration = { bilan: () => bilan, version: VERSION, nettoyer };
})();
