# Astra PC (Windows)

Astra OS PC (édition Workstation) fusionné avec Astra :
- même thème clair futuriste que le téléphone ;
- **Astra ↔ Astra réel** avec votre téléphone : messages écrits et vocaux, état (batterie, activité), position en direct
  sur la grande carte de l'espace GPS et dans la fenêtre Astra ↔ Astra (radar / carte 2D), tout chiffré ;
- commandes dans la barre Spotlight (Ctrl+K) : « dis à … que … », « où est … », « ouvre Astra à Astra » ; Alt+A ouvre la fenêtre.

## Adapté à Windows
- s'ouvre dans **sa propre fenêtre** (Edge ou Chrome en mode application, sans barres), avec son icône ;
- raccourcis **menu Démarrer** et **bureau** (option : ouverture au démarrage de Windows) ;
- police Segoe UI Variable si Inter n'est pas disponible ;
- **fonctionne hors ligne** : Tailwind est précompilé (15 Ko) et Leaflet inclus (la météo, les cartes et Gemini ont besoin d'internet) ;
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
`app/js/astra-lien.js` est le même module que sur le téléphone. `app/js/pont.js` l'adapte au PC.
Tailwind : `outils/tailwind.config.js` (relancer `tailwindcss -c outils/tailwind.config.js -i outils/tailwind-entree.css -o app/css/tailwind.css --minify` après avoir ajouté des classes).
