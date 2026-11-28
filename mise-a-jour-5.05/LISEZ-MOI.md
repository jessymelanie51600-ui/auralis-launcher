# Mise à jour Astra 5.05

À installer **après la 5.04**. Le plus simple : `publier-5.05.ps1` fait tout (sauvegarde, copie, `index.html`, `sw.js`,
`build.gradle`, compilation, vérification de la signature, nettoyage du téléphone s'il est branché, release `v5.05`).

## Fichiers

| Fichier de `fichiers/` | Où | Action |
|---|---|---|
| `astra-finitions.css`, `astra-graphite.css`, `astra-ambiances.css`, `astra-lien.css` | à côté de `refonte.css` | nouveaux |
| `js/astra-finitions.js`, `js/astra-ambiances.js`, `js/astra-lien.js` | dans `js/` | nouveaux |
| `js/snap-refonte.js` | dans `js/` | remplace |
| `version.json` | remplace | 5.05 + notes |

`fichiers/` contient les versions allégées (livrées), `sources/` les mêmes en version lisible.

`index.html` : après les lignes 5.04 (elles doivent rester en dernier) :

```html
<link rel="stylesheet" href="astra-finitions.css">
<link rel="stylesheet" href="astra-graphite.css">
<link rel="stylesheet" href="astra-ambiances.css">
<link rel="stylesheet" href="astra-lien.css">
...
<script src="js/astra-finitions.js"></script>
<script src="js/astra-ambiances.js"></script>
<script src="js/astra-lien.js"></script>
```

`build.gradle` (tâche `preparerWeb`) : les 7 nouveaux fichiers doivent être dans la liste copiée dans l'APK (le script le fait).

## Astra ↔ Astra
Voir `ASTRA-A-ASTRA-FIREBASE.md` (base Firebase à créer une fois, 5 minutes).

## Commandes vocales nouvelles
« thème sombre » / « thème graphite » · « ambiance forêt / océan / pluie / feu de cheminée / nuit d'été », « arrête l'ambiance » ·
« ouvre Astra à Astra », « dis à … que … », « où est … », « partage ma position ».
