# Mise à jour Astra 5.04

## 1. Copier les fichiers (dossier de l'appli, celui qui contient `index.html`)

| Fichier de `fichiers/` | Où le mettre | Action |
|---|---|---|
| `snap-refonte.css`, `messageries.css`, `raccourcis.css`, `astra-stable.css` | à côté de `refonte.css` | nouveaux |
| `js/snap-refonte.js`, `js/messageries.js`, `js/raccourcis.js`, `js/astra-stable.js` | dans `js/` | nouveaux |
| `version.json` | remplace l'ancien | version 5.04 + notes |
| `sw.js` | remplace l'ancien | cache « 5.04 » (vide l'ancien cache) + nouveaux fichiers hors ligne |

Si votre `sw.js` a changé depuis la 5.03, modifiez seulement ces deux lignes au lieu de le remplacer :
`const VERSION = '5.04';` et ajouter les 8 nouveaux fichiers à la liste `FICHIERS`.

## 2. Ajouter 8 lignes dans `index.html`

```html
<link rel="stylesheet" href="refonte.css">
<link rel="stylesheet" href="snap-refonte.css">
<link rel="stylesheet" href="messageries.css">
<link rel="stylesheet" href="raccourcis.css">
<link rel="stylesheet" href="astra-stable.css">
...
<script src="js/tout.js"></script>
<script src="js/snap-refonte.js"></script>
<script src="js/messageries.js"></script>
<script src="js/raccourcis.js"></script>
<script src="js/astra-stable.js"></script>
```

L'ordre compte : les 4 scripts **après** `js/tout.js`, `messageries.css` **après** `snap-refonte.css`.
Les icônes des raccourcis sont celles déjà présentes dans `icones/` (`app-whatsapp.svg`…).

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
