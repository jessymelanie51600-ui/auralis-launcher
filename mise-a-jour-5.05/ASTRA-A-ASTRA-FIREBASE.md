# Astra ↔ Astra : créer la base Firebase (une seule fois, 5 minutes)

Les deux téléphones utilisent la **même** base. Tout ce qui y passe est chiffré sur le téléphone avec le code commun :
Firebase ne voit que des données illisibles.

1. Ouvrir https://console.firebase.google.com avec un compte Google → **Ajouter un projet** (nom : `astra-lien`) →
   Google Analytics : non → **Créer**.
2. Menu de gauche **Créer → Realtime Database** → **Créer une base de données** → emplacement **Belgique (europe-west1)** →
   **Démarrer en mode verrouillé** → Activer.
3. Onglet **Règles** → remplacer tout par ceci, puis **Publier** :

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "astra": {
      "$canal": {
        ".read": "$canal.length === 40",
        ".write": "$canal.length === 40",
        "m": { "$id": { ".validate": "newData.hasChildren(['iv','c']) && newData.child('c').val().length < 1400000" } },
        "etat": { "$qui": { ".validate": "newData.hasChildren(['iv','c']) && newData.child('c').val().length < 20000" } }
      }
    }
  }
}
```

   Seuls les canaux de 40 caractères (tirés du code ASTRA-XXXX-XXXX) sont accessibles, et seulement des données chiffrées.

4. Copier l'adresse affichée en haut de l'onglet **Données**, par exemple
   `https://astra-lien-default-rtdb.europe-west1.firebasedatabase.app`.
5. Sur chaque téléphone : tuile **Astra ↔ Astra** de l'accueil → coller l'adresse, son prénom →
   le premier donne son code **ASTRA-XXXX-XXXX** à l'autre, qui le tape → **Relier les deux Astra**.

Commandes vocales : « ouvre Astra à Astra », « dis à Léa que j'arrive », « envoie un vocal à Léa »,
« où est Léa », « partage ma position », « arrête le partage de position », « pense à Léa ».

Le forfait gratuit de Firebase (1 Go stocké, 10 Go/mois échangés) suffit largement : Astra ne garde que les 300 derniers messages.
