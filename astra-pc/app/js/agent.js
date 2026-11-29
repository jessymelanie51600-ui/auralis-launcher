/* Astra PC · Agent de rangement : affiche en direct ce que fait outils/ranger-pc.ps1 (lancé par les liens astrapc:…).
 * L'agent écrit ../donnees/rangement.js ; la page le relit pendant qu'il travaille. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PC = window.AstraPC || {}, toast = m => PC.toast && PC.toast(m);
  let vu = "", suivi = null;
  const ICONES = { APK: "📦", Images: "🖼", "Vidéos": "🎬", Musique: "🎵", Documents: "📄", Archives: "🗜", "Installateurs et scripts": "⚙", Autres: "📁", Optimisation: "🧹" };
  const court = p => { if (!p) return ""; const d = (window.ASTRA_RANGEMENT || {}).dossiers || {}; let s = String(p);
    if (d.bureau) s = s.replace(d.bureau, "Bureau"); if (d.telechargements) s = s.replace(d.telechargements, "Téléchargements"); return s.replace(/^C:\\Users\\[^\\]+\\/i, ""); };
  const taille = o => !o ? "" : o >= 1 << 30 ? (o / (1 << 30)).toFixed(1).replace(".", ",") + " Go" : o >= 1 << 20 ? Math.round(o / (1 << 20)) + " Mo" : Math.max(1, Math.round(o / 1024)) + " Ko";

  function charger(fin) { const s = document.createElement("script"); s.src = "../donnees/rangement.js?t=" + Date.now(); s.onload = s.onerror = () => { s.remove(); fin && fin(); }; document.head.appendChild(s); }
  function rendre() {
    const R = window.ASTRA_RANGEMENT; if (!R) return;
    const cle = R.debut + R.etat + R.actions.length + R.auto; if (cle === vu) return; vu = cle;
    const enCours = R.etat === "en cours", st = R.stats || {};
    $("agent").classList.toggle("travaille", enCours);
    $("agEtat").textContent = enCours ? (R.mode === "Appliquer" ? "Rangement en cours…" : R.mode === "Annuler" ? "Remise en place…" : "Analyse en cours…")
      : R.etat === "fini" ? "PC rangé " + quand(R.fin) : R.etat === "apercu" ? "Aperçu prêt : voici ce que l’agent ferait" : R.etat === "annule" ? "Dernier rangement annulé" : "Prêt à ranger votre PC";
    $("agApk").textContent = st.apk ?? "—"; $("agBureau").textContent = st.bureau ?? "—"; $("agTelech").textContent = st.telechargements ?? "—";
    $("agDoublons").textContent = st.doublons ?? "—"; $("agTemp").textContent = st.tempMo ?? "—"; $("agProteges").textContent = st.ignores ?? "—";
    document.querySelector("#agTemp + small").textContent = R.etat === "apercu" ? "Mo à libérer" : "Mo libérés";
    $("agAnnuler").hidden = !R.annulable || enCours;
    $("agAuto").checked = !!R.auto;
    const l = R.actions.slice(-80).reverse();
    $("agFlux").innerHTML = l.length ? "<ol>" + l.map(a => {
      const t = new Date(a.t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      if (a.type === "etape") return '<li class="etape"><time>' + t + "</time><b>" + h(a.cat) + "</b><span>" + h(a.de) + (a.vers ? " · " + h(court(a.vers)) : "") + "</span></li>";
      const ic = ICONES[String(a.cat).split(" · ")[0]] || "•", nom = String(a.de).split("\\").pop();
      const verbe = { deplace: "rangé", prevu: "à ranger", remis: "remis en place", protege: "protégé", ignore: "ignoré", nettoye: "nettoyé" }[a.type] || a.type;
      return '<li class="' + a.type + '"><time>' + t + '</time><i>' + ic + "</i><span><b>" + h(nom) + '</b> <em>' + verbe + "</em> " + (a.type === "protege" || a.type === "ignore" ? h(a.vers) : "→ " + h(court(String(a.vers).replace(/\\[^\\]*$/, "")))) + '</span><small>' + taille(a.taille) + "</small></li>";
    }).join("") + "</ol>" : '<p class="note">Rien à ranger : tout est déjà à sa place.</p>';
  }
  const quand = s => { const d = new Date(s); return d.toDateString() === new Date().toDateString() ? "aujourd’hui à " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "le " + d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" }); };

  function demander(action, message) {
    toast(message + " Autorisez l’ouverture d’« Astra PC » si Windows le demande.");
    window.location.href = "astrapc:" + action;
    clearInterval(suivi); const fin = Date.now() + 15 * 60e3; let calme = 0;
    suivi = setInterval(() => charger(() => { rendre(); const R = window.ASTRA_RANGEMENT; calme = R && R.etat !== "en cours" ? calme + 1 : 0; if (Date.now() > fin || calme > 8) clearInterval(suivi); }), 1500);
  }
  $("agApercu").addEventListener("click", () => demander("ranger-apercu", "L’agent analyse votre PC sans rien déplacer."));
  $("agLancer").addEventListener("click", () => demander("ranger", "L’agent range votre PC."));
  $("agAnnuler").addEventListener("click", () => { if (confirm("Remettre chaque fichier du dernier rangement à sa place d’origine ?")) demander("ranger-annuler", "L’agent remet les fichiers à leur place."); });
  $("agAuto").addEventListener("change", e => demander(e.target.checked ? "ranger-auto-oui" : "ranger-auto-non", e.target.checked ? "Mode autonome : l’agent rangera à chaque ouverture d’Astra PC." : "Mode autonome désactivé."));

  charger(rendre);
  if (PC.bus) PC.bus.on("WORKSPACE", ws => { if (ws === "systeme") charger(rendre); });
  // un rangement autonome peut tourner au démarrage : on le suit quelques minutes
  let n = 0; const t = setInterval(() => { if (++n > 120) return clearInterval(t); charger(rendre); }, 3000);
})();
