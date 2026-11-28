# Mise à jour Astra 5.05 — finitions, thème Graphite

À installer **après la 5.04** (elle s'appuie sur ses fichiers).

## Ce qui change

| Fichier de `fichiers/` | Où le mettre | Action |
|---|---|---|
| `astra-finitions.css`, `astra-graphite.css` | à côté de `refonte.css` | nouveaux |
| `js/astra-finitions.js` | dans `js/` | nouveau |
| `js/snap-refonte.js` | dans `js/` | remplace (Snapchat s'ouvre sur toutes les conversations) |
| `version.json` | remplace | version 5.05 + notes |

`index.html` : 3 lignes, **après** les lignes 5.04, pour qu'elles restent en dernier :

```html
<link rel="stylesheet" href="astra-optimiseur.css">
<link rel="stylesheet" href="astra-finitions.css">
<link rel="stylesheet" href="astra-graphite.css">
...
<script src="js/astra-optimiseur.js"></script>
<script src="js/astra-finitions.js"></script>
```

`sw.js` : `const VERSION = '5.05';` et les 3 nouveaux fichiers dans `FICHIERS`.

`astra-natif\app\build.gradle` (tâche `preparerWeb`) : ajouter `'astra-finitions.css','astra-graphite.css','js/astra-finitions.js'`
à la liste des fichiers copiés dans l'APK, sinon ils n'y sont pas.

## Le plus simple

`publier-5.05.ps1` fait tout : sauvegarde, copie, `index.html`, `sw.js`, `build.gradle`, compilation,
vérification (versionCode > 2304, même certificat `CN=Astra, O=Auralis`, fichiers présents dans l'APK) puis release `v5.05`.

## Commandes vocales

« thème sombre » / « thème graphite » pour changer de thème.
