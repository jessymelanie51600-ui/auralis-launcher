# Mise à jour 5.08 (téléphone)

**Ce que contient la 5.08** (elle inclut le correctif 5.06 : inutile de publier la 5.06 avant) :
- **Or et graphite.** Les fichiers 5.05 passent de la palette bleu / violet / cyan à l'or, au graphite chaud et au champagne. `astra-finitions.js` remet l'or d'origine au lieu de le teindre en bleu.
- **Accueil compact.** Nouveau fichier `astra-compact.css` : l'accueil défile un tiers de moins et le cadre d'ambiance est réduit.
- **Moins de chauffe.**
  - Le CPU au repos passe de 34 % à 12 %, mesuré en émulation téléphone, processeur ralenti ×4.
  - La carte Astra ↔ Astra ne s'anime que fenêtre ouverte.
  - L'ambiance ne s'anime que pendant l'écoute.
  - Nouveau fichier `js/astra-compact.js` : animations limitées à 20 images/s sans toucher l'écran, puis 10 images/s après 15 s.
- **Gestes.** Glisser vers le haut en bas de l'accueil n'ouvre plus le tiroir d'applis. Le bouton Applis fonctionne toujours.
- **Notifications.** Le centre de notifications ne se referme plus juste après son ouverture.
- **Correctif natif 5.06** (`natif/AstraWeb.java`). Le service worker est servi depuis l'APK. Sans lui, rien de tout cela ne s'afficherait.

**Publier (sur le PC qui a la clé)**, dans PowerShell, depuis le dossier `Astra apk` : voir la commande donnée dans la conversation. Elle pointe sur la version exacte du script.
