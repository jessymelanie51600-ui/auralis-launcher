# Astra PC (Windows)

Version Windows d'Astra, dans le style d'Astra OS Workstation, **sans aucune simulation** : chaque fonction utilise
un vrai service ou vos propres données.

| Espace | Contenu |
|---|---|
| 1 · Accueil | météo réelle et Foresight +24 h (Open-Meteo), votre téléphone, tâches, agenda (rappels Windows), minuteur Focus |
| 2 · Messages | conversation Astra ↔ Astra ; notifications du téléphone dès que le relais existera côté téléphone |
| 3 · Astra | dialogue avec Gemini (votre clé) ou réponses locales |
| 4 · Carte | Leaflet, recherche d'adresse (Nominatim), itinéraires réels voiture / à pied / vélo, position du téléphone |
| 5 · Cinéma & Ambiances | vraies plateformes, recherche JustWatch, ambiances sonores |
| 6 · Système | diagnostic réel du PC, mises à jour, thème |

En plus :
- trois ambiances Pur Clair, Graphite, Soir ;
- **Astra ↔ Astra réel** avec votre téléphone : messages écrits et vocaux, état (batterie, activité), position en direct
  sur la grande carte de l'espace GPS et dans la fenêtre Astra ↔ Astra (radar / carte 2D), tout chiffré ;
- commandes dans la barre Spotlight (Ctrl+K) : « dis à … que … », « où est … », « ouvre Astra à Astra » ; Alt+A ouvre la fenêtre.

## Adapté à Windows
- s'ouvre dans **sa propre fenêtre** (Edge ou Chrome en mode application, sans barres), avec son icône ;
- raccourcis **menu Démarrer** et **bureau** (option : ouverture au démarrage de Windows) ;
- police Segoe UI Variable si Inter n'est pas disponible ;
- **fonctionne hors ligne** : aucun moteur à télécharger, Leaflet inclus (la météo, les fonds de carte, les itinéraires et Gemini ont besoin d'internet) ;
- **mises à jour automatiques** : à chaque ouverture, le lanceur vérifie la version publiée et l'installe (4 s au plus).

## Installer (une commande dans PowerShell, sans droits administrateur)

```
irm "https://raw.githubusercontent.com/jessymelanie51600-ui/auralis-launcher/claude/determined-hypatia-67tv7f/astra-pc/installer.ps1" -OutFile "$env:TEMP\installer-astra-pc.ps1"; powershell -ExecutionPolicy Bypass -File "$env:TEMP\installer-astra-pc.ps1"
```
Ajoutez ` -Demarrage` à la fin pour l'ouvrir à chaque démarrage de Windows.

Désinstaller : `powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Programs\Astra PC\desinstaller.ps1"`

## Relier au téléphone
Fenêtre Astra ↔ Astra (Alt+A) : même adresse Firebase et **même code** que sur le téléphone (voir `mise-a-jour-5.05/ASTRA-A-ASTRA-FIREBASE.md`).

## Pour les développeurs
`app/js/astra-lien.js` et `app/js/astra-ambiances.js` sont les mêmes modules que sur le téléphone ; `app/js/pont.js` les adapte au PC,
`app/js/astra-pc.js` est le cœur de l'appli PC.

## Jeux (espace 6)
À chaque ouverture, Astra PC lance `app\outils\detecter-jeux.ps1` en arrière-plan. Ce script lit les bibliothèques Steam, Epic Games, GOG, Ubisoft Connect, EA app, Battle.net et Riot installées sur ce PC. Il récupère la fiche de chaque jeu sur le magasin Steam : description, genres, studio, date, note, captures et images. Le résultat va dans `donnees\jeux.js`, et les fiches sont gardées en cache dans `donnees\jeux-cache.json`. La première détection prend environ une minute, les suivantes quelques secondes.

Le bouton « Actualiser » relance la détection par le lien `astrapc:` qu'Astra PC enregistre pour votre compte Windows. Windows demande la première fois d'autoriser son ouverture. « Jouer » passe par le lanceur du jeu (Steam, Epic, GOG Galaxy ou Ubisoft Connect).

## Agent Astra (Système)
`app\outils\ranger-pc.ps1` fait le rangement ; Astra PC le lance par le lien `astrapc:` et affiche son journal en direct.
- **APK** (.apk, .xapk, .apks, .aab) du bureau, des documents et des téléchargements : déplacés dans `Bureau\APK projet`. Les copies identiques vont dans `APK projet\Doublons`.
- **Bureau** : les fichiers qui traînent sont classés par type. Images, vidéos et musique vont dans les dossiers Windows correspondants, sous-dossier « Rangé par Astra ». Le reste va dans `Documents\Rangé par Astra\<type>`. Les raccourcis et les dossiers restent sur le bureau.
- **Téléchargements** de plus de 7 jours : classés dans `Téléchargements\<type>`.
- **Fichiers temporaires** de Windows de plus de 2 jours : supprimés. C'est la seule suppression : aucun fichier personnel n'est jamais effacé.
- **Jamais touchés** : tout dossier qui contient un projet (Gradle, Git, Node, Visual Studio, `compiler-apk.ps1`…), donc « Astra apk » reste intact, ainsi que les fichiers modifiés depuis moins de 10 minutes.
- **Aperçu** : montre ce qui serait fait, sans rien déplacer.
- **Autonome** : l'agent range à chaque ouverture d'Astra PC.
- **Annuler le dernier rangement** : remet chaque fichier à sa place d'origine. Les 10 derniers journaux sont gardés dans `donnees`.
