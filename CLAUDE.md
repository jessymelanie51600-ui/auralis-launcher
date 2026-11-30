# Astra — règles du projet

Astra est un launcher Android (`fr.auralis.launcher`). L'interface est une appli web chargée dans un WebView
(`https://hub.auralis.app/index.html`, servie depuis `assets/app` de l'APK). Ce dépôt contient les **mises à jour**
de cette interface (`mise-a-jour-5.xx/`) et **Astra PC** (`astra-pc/`). Le projet Android complet et la clé de
signature sont uniquement sur le PC de l'utilisatrice : on ne compile ni ne signe jamais l'APK ici.

Toujours répondre en **français**.

## Garde-fous performance (non négociables)

1. **0 % GPU au repos.** Aucune boucle `requestAnimationFrame`, `setInterval` d'animation ou animation CSS infinie
   ne doit tourner sur l'accueil au repos ni écran éteint.
   - Animations décoratives : `transform` / `opacity` uniquement, figées par `html.ep-calme` (15 s sans toucher)
     et `html.fi-cache` (appli cachée).
   - Animations lourdes (radar, carte 3D, roue) : seulement quand leur fenêtre est ouverte et visible, 12–15 i/s
     au plus, arrêt immédiat à la fermeture, DOM et images libérés.
   - Le régulateur `requestAnimationFrame` de `astra-compact.js` limite tout le reste (60 → 20 → 10 → 4 → 1 i/s ;
     20 i/s minimum en guidage GPS).
2. **Zéro blocage du fil principal.** Pas de lecture de mise en page en boucle (`innerText`, `offsetWidth`,
   `getBoundingClientRect`, `getStyle()` de MapLibre) dans un observateur ou une minuterie. Lire `textContent`.
   Ne traiter que les nœuds ajoutés. Tout ce qui est lourd passe par `requestIdleCallback` ou un débounce.
3. **Mémoire.** Toute fenêtre temporaire (roue, radar, Now Brief, NOVA) est retirée du DOM à la fermeture.
   La carte 3D du widget est libérée une minute après avoir quitté l'accueil. Viser un tas JS ≈ 6 Mo au repos.
4. **Minuteries.** `setInterval` < 10 s est mis en pause écran éteint par l'appli ; au-delà, vérifier
   `document.hidden` soi-même. Ne réécrire le DOM que si le HTML a changé (`el.__h !== html`).
5. **Robustesse.** Chaque module est un IIFE `"use strict"` entouré de `try/catch` ; une erreur ne doit jamais
   casser le launcher. Pas de `const`/`let` utilisé avant sa déclaration par un code exécuté au chargement
   (préférer `function` hoistée pour les aides partagées).
6. **Mise en page stable.** Aucun widget ne bouge tout seul : hauteurs fixes, textes tronqués (`ellipsis`,
   `line-clamp`), place réservée même quand une donnée n'est pas encore arrivée.

## Identité visuelle

- Un seul thème sombre : graphite / obsidienne et or. Aucun ton clair dans l'interface (la carte GPS TomTom est
  la seule surface claire, à la demande de l'utilisatrice).
- Accents or `#d2a656` / `#e2c27c` ; texte `#ece7dd` ; cartes en dégradé graphite, coins arrondis, léger relief.
- Pas de flou temps réel imbriqué (`backdrop-filter`) sur les éléments répétés.

## Organisation

- `mise-a-jour-5.xx/sources/` : sources lisibles (CSS et `js/`). `fichiers/` : versions minifiées publiées.
- Modules principaux : `astra-compact.js` (régulateur, gardes, GPS, carte), `astra-epure.js` (accueil Épure,
  widgets, météo, roue des applis, îlot, Now Brief, NOVA), `astra-bienvenue.js`, CSS `astra-compact.css`,
  `astra-epure.css`, `astra-graphite.css`.
- API de l'appli de base : `window.A` (`A.app.aller/tiroir/lancer/applications`, `A.etat`, `A.sauver`, `A.sur`,
  `A.carte.gl()`, `A.geo`, `A.notifCentre`, `A.cerveau.dire`), pont natif `window.AuralisAndroid`.
- Une version déjà publiée ne se modifie jamais : toute nouveauté va dans `mise-a-jour-5.(xx+1)` avec
  `publier-5.xx.ps1`, `fichiers/version.json` et `NOTES-DE-VERSION-5.xx.md` (`$CodeMin` = versionCode précédent).

## Vérifications avant chaque commit

1. `node --check` sur chaque JS modifié, puis minification (lightningcss + terser) vers `fichiers/`.
2. Tests Playwright (Pixel 7) sur une copie locale de l'appli : parcours de tous les boutons (0 sans effet,
   0 erreur JS), recherche de tons clairs, stabilité de l'accueil, profil CPU ralenti ×4 au repos (≈ 8 %),
   tas JS et nœuds DOM avant / après ouverture-fermeture des fenêtres.
3. Captures d'écran pour l'aperçu web ; les services externes (TomTom, RainViewer, Open-Meteo, OpenFreeMap)
   sont simulés en test car injoignables depuis l'environnement.
