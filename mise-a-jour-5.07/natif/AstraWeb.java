package __PAQUET__;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.File;
import java.io.InputStream;

/**
 * Astra 5.06 : l'interface (https://hub.auralis.app/…) est servie depuis l'APK par le WebViewClient,
 * mais Android ne passe PAS par lui pour les requêtes du service worker : celui-ci restait donc sur une
 * ancienne version de l'interface, et les mises à jour (thème clair, 5.05…) ne s'affichaient jamais.
 * 1. Une fois par version installée : le service worker et son cache sont effacés (les réglages et
 *    données d'Astra, dans le stockage local, ne sont pas touchés).
 * 2. Les requêtes du service worker sont servies depuis l'APK, comme celles de la page.
 */
public final class AstraWeb {
    private AstraWeb() {}

    public static void preparer(Context contexte) {
        final Context c = contexte.getApplicationContext();
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            long v = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
            SharedPreferences p = c.getSharedPreferences("astra_web", Context.MODE_PRIVATE);
            if (p.getLong("purge", -1L) != v) {
                File w = new File(c.getApplicationInfo().dataDir, "app_webview");
                supprimer(new File(w, "Default/Service Worker"));
                supprimer(new File(w, "Service Worker"));
                p.edit().putLong("purge", v).apply();
            }
        } catch (Throwable t) { /* rien de grave : le point 2 suffit à corriger l'affichage */ }
        if (Build.VERSION.SDK_INT >= 24) {
            try {
                ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
                    @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest r) { return depuisApk(c, r.getUrl()); }
                });
            } catch (Throwable t) { }
        }
    }

    static WebResourceResponse depuisApk(Context c, Uri u) {
        if (u == null || !"hub.auralis.app".equals(u.getHost())) return null;
        String chemin = u.getPath();
        if (chemin == null || chemin.isEmpty() || chemin.equals("/")) chemin = "/index.html";
        try {
            InputStream in = c.getAssets().open("app" + chemin);
            String m = mime(chemin);
            return new WebResourceResponse(m, m.startsWith("text/") || m.contains("javascript") || m.contains("json") || m.contains("svg") ? "utf-8" : null, in);
        } catch (Exception e) { return null; }
    }

    static String mime(String p) {
        String x = p.toLowerCase();
        if (x.endsWith(".html")) return "text/html";
        if (x.endsWith(".css")) return "text/css";
        if (x.endsWith(".js")) return "application/javascript";
        if (x.endsWith(".json") || x.endsWith(".webmanifest")) return "application/json";
        if (x.endsWith(".svg")) return "image/svg+xml";
        if (x.endsWith(".png")) return "image/png";
        if (x.endsWith(".webp")) return "image/webp";
        if (x.endsWith(".jpg") || x.endsWith(".jpeg")) return "image/jpeg";
        if (x.endsWith(".mp3")) return "audio/mpeg";
        if (x.endsWith(".ogg")) return "audio/ogg";
        if (x.endsWith(".txt")) return "text/plain";
        if (x.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    static void supprimer(File f) {
        if (f == null || !f.exists()) return;
        File[] l = f.listFiles();
        if (l != null) for (File x : l) supprimer(x);
        f.delete();
    }
}
