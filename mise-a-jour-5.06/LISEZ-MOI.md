# Mise à jour 5.06 (téléphone)

**Pourquoi la 5.05 ne s'affichait pas.** L'appli charge son interface à l'adresse `https://hub.auralis.app/…`. Le `WebViewClient` sert cette adresse depuis les fichiers de l'APK. En revanche, Android ne transmet pas au `WebViewClient` les requêtes du service worker (`sw.js`), pour lesquelles il faut un `ServiceWorkerClient`. Le service worker installé sur le téléphone ne recevait donc jamais les fichiers des nouveaux APK. Il servait l'ancienne interface, avec son thème sombre, depuis son cache, et ne pouvait même pas se mettre à jour.

**La correction, dans le code natif** (`natif/AstraWeb.java`, appelé juste après `super.onCreate` de l'activité qui charge `hub.auralis.app`) :
1. Une fois par version installée, il efface `app_webview/Default/Service Worker`, c'est-à-dire l'inscription du service worker et son cache. Le stockage local d'Astra (réglages, données) n'est pas touché.
2. Il installe un `ServiceWorkerClient` qui sert aussi depuis l'APK (`assets/app/…`) les requêtes du service worker.

**Publier (sur le PC où se trouve la clé de signature)**, dans PowerShell, depuis le dossier du projet `Astra apk` :

```
irm "https://raw.githubusercontent.com/jessymelanie51600-ui/auralis-launcher/claude/determined-hypatia-67tv7f/mise-a-jour-5.06/publier-5.06.ps1" -OutFile .\publier-5.06.ps1; powershell -ExecutionPolicy Bypass -File .\publier-5.06.ps1
```

**Ce que fait le script :**
- il vérifie que la 5.05 est bien appliquée dans le projet ;
- il copie `version.json` 5.06 et ajoute `AstraWeb.java` avec son appel, en gardant une sauvegarde du fichier d'activité modifié ;
- il compile avec `compiler-apk.ps1 -Version 5.06` ;
- il vérifie dans l'APK les fichiers, la version, le correctif (présent dans le code compilé), le versionCode (supérieur à 2305) et le certificat (même empreinte que la 5.03, 5.04 et 5.05) ;
- il publie la release `v5.06` avec `mise-a-jour.json`.

Si le mot de passe de la clé est demandé, il se tape dans la fenêtre PowerShell. Il n'est écrit nulle part.
