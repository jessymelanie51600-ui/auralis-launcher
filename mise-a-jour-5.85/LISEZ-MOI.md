# Mise à jour 5.85 (téléphone)

La 5.85 est la nouvelle interface **ASTRA ONE**. Elle remplace l'ancien hub et se met à jour par le même canal.

**Contenu du dossier**
- `Astra.apk` : l'APK 5.85 (versionCode 2387). Il est signé avec le même certificat que les versions publiées (SHA-256 `6C5BAD4D…03325852`), donc il s'installe par-dessus l'ancien Astra sans rien désinstaller.
- `mise-a-jour.json` : la fiche lue par l'ancien Astra (version, notes, lien de l'APK, taille, empreinte SHA-256).
- `NOTES-DE-VERSION-5.85.md` : les nouveautés.

**Comment l'ancien Astra la reçoit**
- Il lit `releases/latest/download/mise-a-jour.json`. La release [v5.85](https://github.com/jessymelanie51600-ui/auralis-launcher/releases/tag/v5.85) est marquée « Latest », donc la fenêtre « Mise à jour 5.85 disponible » apparaît. Touchez « Installer maintenant », puis confirmez dans Android.
- Si une adresse de mise à jour personnalisée est réglée, elle peut pointer sur la fiche de ce dossier : `https://raw.githubusercontent.com/jessymelanie51600-ui/auralis-launcher/claude/determined-hypatia-67tv7f/mise-a-jour-5.85/mise-a-jour.json`.

**Installation à la main** : téléchargez `Astra.apk`, puis ouvrez-le. Android refuse d'installer une version plus ancienne que celle déjà présente.

**Astra Services 3.12** : `Astra-Services.apk` dans ce dossier, à installer une fois pour la liaison automatique (inchangé depuis la 5.79).

**Clavier prédictif 1.18** : `Clavier.apk` dans ce dossier (correction IA remise dans le champ).
