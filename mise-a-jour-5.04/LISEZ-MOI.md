# Mise à jour Astra 5.04

## 1. Copier les fichiers (dossier de l'appli, celui qui contient `index.html`)

| Fichier de `fichiers/` | Où le mettre | Action |
|---|---|---|
| les 10 `.css` (`snap-refonte`, `messageries`, `raccourcis`, `astra-stable`, `astra-contexte`, `astra-cinema`, `astra-bulles`, `astra-journee`, `astra-theme`, `astra-optimiseur`) | à côté de `refonte.css` | nouveaux |
| les 10 `js/*.js` (`snap-refonte`, `messageries`, `raccourcis`, `astra-stable`, `astra-contexte`, `astra-cinema`, `astra-bulles`, `astra-journee`, `astra-migration`, `astra-optimiseur`) | dans `js/` | nouveaux |
| `version.json` | remplace l'ancien | version 5.04 + notes |
| `sw.js` | remplace l'ancien | cache « 5.04 » + nouveaux fichiers hors ligne |

Si votre `sw.js` a changé depuis la 5.03, modifiez seulement `const VERSION = '5.04';` et ajoutez les 20 nouveaux fichiers à `FICHIERS`.

## 2. Ajouter 20 lignes dans `index.html`

```html
<link rel="stylesheet" href="refonte.css">
<link rel="stylesheet" href="snap-refonte.css">
<link rel="stylesheet" href="messageries.css">
<link rel="stylesheet" href="raccourcis.css">
<link rel="stylesheet" href="astra-stable.css">
<link rel="stylesheet" href="astra-contexte.css">
<link rel="stylesheet" href="astra-cinema.css">
<link rel="stylesheet" href="astra-bulles.css">
<link rel="stylesheet" href="astra-journee.css">
<link rel="stylesheet" href="astra-theme.css">
<link rel="stylesheet" href="astra-optimiseur.css">
...
<script src="js/tout.js"></script>
<script src="js/snap-refonte.js"></script>
<script src="js/messageries.js"></script>
<script src="js/raccourcis.js"></script>
<script src="js/astra-stable.js"></script>
<script src="js/astra-contexte.js"></script>
<script src="js/astra-cinema.js"></script>
<script src="js/astra-bulles.js"></script>
<script src="js/astra-journee.js"></script>
<script src="js/astra-migration.js"></script>
<script src="js/astra-optimiseur.js"></script>
```

L'ordre compte : les scripts **après** `js/tout.js`, `astra-theme.css` puis `astra-optimiseur.css` **en dernier**.
Les icônes des raccourcis sont celles déjà présentes dans `icones/` (`app-whatsapp.svg`…).

## Nettoyage automatique à l'installation

Au premier lancement de la 5.04, `astra-migration.js` supprime les caches hors ligne des anciennes versions,
les données temporaires de session, les notifications et messages de plus de 30 jours et les SMS programmés
déjà passés. La mémoire d'Astra, les réglages, le profil, l'agenda, les rappels à venir et la musique ne sont
pas touchés. Il ne tourne qu'une fois. Côté Android, voir aussi `ANDROID-son-et-ne-pas-deranger.md`
(vider le cache de la WebView au changement de version).

## 3. Compiler

```
astra\outils\compiler-apk.ps1 -Version 5.04
```

Puis publier la release GitHub `v5.04` avec `Astra.apk` et le texte de `NOTES-DE-VERSION-5.04.md`.

## 4. Côté Android (facultatif, recommandé)

`ANDROID-son-et-ne-pas-deranger.md` : supprimer le bip du micro à la source et faire couper aussi
les sonneries du téléphone par « Ne pas déranger ». À faire dans le code Kotlin.

## Captures

`captures/` : l'accueil 5.04, WhatsApp ouvert depuis son raccourci, la vue Astra sans noyau animé, les messageries.

## Tests

232 vérifications dans un navigateur (lanceur complet, messageries, Snapchat, stabilité) : 230 réussies,
2 faux positifs des tests, aucun échec lié à la 5.04. Reste à vérifier sur le téléphone : vraies notifications,
micro, appels, GPS.
