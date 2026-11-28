# Astra 5.03 : bruit sonore et « Ne pas déranger » côté Android

Analyse faite à partir de l'APK 5.03 (code compilé `classes.dex`). Les corrections ci-dessous sont à faire
dans le projet Kotlin (`astra\…\AccueilActivity.kt` et `Pont.kt`), qui n'est pas dans l'APK.

## 1. D'où vient le bruit

**Source principale : l'écoute continue « Astra ».**
Quand le réglage d'écoute est actif (`A.etat.reglages.ecoute`), la page appelle `AuralisAndroid.oreille(true)`.
Côté Android, `AccueilActivity.ouvrirOreille()` crée un `SpeechRecognizer`, appelle `startListening()`,
puis, à chaque fin d'écoute (silence, rien compris, erreur), le détruit et en relance un nouveau
(`relancerOreille(délai)`). Sur la plupart des téléphones, **chaque `startListening()` joue le bip système
de Google** : avec une relance toutes les quelques secondes, on entend un bip régulier, même écran éteint.

Autres sons, normaux, trouvés dans la partie web (aucun ne joue en boucle sans raison) :
réveil (bruits de forêt, océan, pluie, carillon), méditation (bol), coach sportif (bips du décompte),
alarme antivol (quand elle est armée), « bip de réflexion » (seulement si le réglage `bipReflexion` est activé).

### Correction déjà livrée (partie web, `js/astra-stable.js`)
Pendant « Ne pas déranger », l'écoute continue est suspendue (`oreille(false)`), puis reprise à la fin.

### Correction à faire dans `AccueilActivity.ouvrirOreille()` / `relancerOreille()`
1. **Espacer les relances** quand rien n'est entendu : 1 s, puis 3 s, puis 8 s (remise à 1 s dès qu'une phrase est reconnue).
   Aujourd'hui les relances rapides sur `ERROR_NO_MATCH` et `ERROR_SPEECH_TIMEOUT` font les rafales de bips.
2. **Ne pas relancer écran éteint** : dans `onPause()`/écran éteint, appeler `fermerOreille()` et ne rien relancer
   jusqu'à `onResume()`.
3. **Couper le bip** au démarrage : juste avant `startListening()`, mettre en sourdine le flux système et
   notification (pas la musique), puis remettre le son dans `onReadyForSpeech` (ou après 400 ms) :

```kotlin
val am = getSystemService(AUDIO_SERVICE) as AudioManager
listOf(AudioManager.STREAM_SYSTEM, AudioManager.STREAM_NOTIFICATION).forEach {
    am.adjustStreamVolume(it, AudioManager.ADJUST_MUTE, 0)
}
recognizer.startListening(intent)
Handler(Looper.getMainLooper()).postDelayed({
    listOf(AudioManager.STREAM_SYSTEM, AudioManager.STREAM_NOTIFICATION).forEach {
        am.adjustStreamVolume(it, AudioManager.ADJUST_UNMUTE, 0)
    }
}, 400)
```

Le flux qui porte le bip dépend du téléphone : si le bip reste, tester aussi `STREAM_MUSIC` (mais cela coupe
la musique pendant 0,4 s à chaque relance). À vérifier sur votre Pixel.

## 2. « Ne pas déranger »

Aujourd'hui, le mode « Ne pas déranger » d'Astra **n'existe que dans la page web** : la page envoie
`natif("ndp", {actif, fin})`, mais l'APK 5.03 ne traite pas ce message. Le téléphone, lui, continue de sonner.

### Défauts corrigés dans la partie web (`js/astra-stable.js`)
- Durée absente ou invalide → 8 h au lieu d'un mode qui ne s'arrêtait jamais ; durée limitée à 24 h.
- Fin garantie : vérifiée au retour sur l'écran et toutes les 15 s (avant, un mode expiré pendant
  la mise en veille pouvait rester affiché).
- État d'écran (classes `ndp` / `concentration`) toujours aligné sur l'état réel.

### À ajouter côté Android pour couper aussi le téléphone
Dans `Pont.kt`, traiter le message `ndp` :

```kotlin
@JavascriptInterface
fun ndp(actif: Boolean) {
    val nm = ecran.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (!nm.isNotificationPolicyAccessGranted) {
        ecran.startActivity(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS))
        return
    }
    nm.setInterruptionFilter(
        if (actif) NotificationManager.INTERRUPTION_FILTER_PRIORITY
        else NotificationManager.INTERRUPTION_FILTER_ALL
    )
}
```

et déclarer `android.permission.ACCESS_NOTIFICATION_POLICY` dans le manifeste.

## 3. Nettoyage à la mise à jour (côté Android)

La page nettoie déjà ses propres données (voir `astra-migration.js`). Pour libérer aussi le cache de la WebView
et les fichiers temporaires de l'appli, dans `AccueilActivity.onCreate()` :

```kotlin
val prefs = getSharedPreferences("astra", MODE_PRIVATE)
val code = packageManager.getPackageInfo(packageName, 0).longVersionCode
if (prefs.getLong("derniereVersion", 0) != code) {
    webView.clearCache(true)          // ancien cache HTTP de la WebView (pas les données d'Astra)
    cacheDir.deleteRecursively()      // fichiers temporaires de l'appli
    prefs.edit().putLong("derniereVersion", code).apply()
}
```

Ne pas appeler `WebStorage.getInstance().deleteAllData()` : cela effacerait la mémoire d'Astra.
Android ne permet pas à une appli de nettoyer les données des autres applis du téléphone.
