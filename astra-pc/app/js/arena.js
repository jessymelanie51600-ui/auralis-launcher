/* Astra PC · Arena : tous les sports en direct (données publiques ESPN), analyse détaillée et propositions de paris.
 * Rien n'est inventé : scores, classements, forme, statistiques et cotes viennent d'ESPN ; les probabilités d'Astra sont
 * calculées à partir de ces chiffres : football → modèle de Poisson (buts, terrain, forme, score en cours) ;
 * sports à points (basket, rugby, hockey, NFL, baseball) → écart de points attendu et loi normale ; tennis, UFC → cotes ; F1 → classement. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const h = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PC = window.AstraPC || {};
  const lire = (k, d) => { try { const v = JSON.parse(localStorage.getItem("astra_pc_" + k)); return v == null ? d : v; } catch (e) { return d; } };
  const ecrire = (k, v) => { try { localStorage.setItem("astra_pc_" + k, JSON.stringify(v)); } catch (e) {} };
  const API = "https://site.api.espn.com/apis/site/v2/sports/", API2 = "https://site.api.espn.com/apis/v2/sports/";
  // type : foot (Poisson), points (loi normale ; sd = écart-type de l'écart final, dom = avantage du terrain, nul = match nul possible), duel (tennis, UFC), course (F1)
  const SPORTS = [
    { n: "Football", i: "⚽", l: [["soccer/fra.1", "Ligue 1"], ["soccer/uefa.champions", "Ligue des champions"], ["soccer/eng.1", "Premier League"], ["soccer/esp.1", "LaLiga"], ["soccer/ita.1", "Serie A"], ["soccer/ger.1", "Bundesliga"], ["soccer/fra.2", "Ligue 2"], ["soccer/uefa.europa", "Europa League"], ["soccer/fra.coupe_de_france", "Coupe de France"], ["soccer/fifa.world", "Coupe du monde"]], type: "foot" },
    { n: "Basket", i: "🏀", l: [["basketball/nba", "NBA"], ["basketball/wnba", "WNBA"]], type: "points", sd: 12.5, dom: 2.5, per: 4, perSec: 720 },
    { n: "Rugby", i: "🏉", l: [["rugby/270559", "Top 14"], ["rugby/180659", "Six Nations"], ["rugby/271937", "Champions Cup"], ["rugby/164205", "Coupe du monde"]], type: "points", sd: 12, dom: 4, monte: 4800, nul: true },
    { n: "Tennis", i: "🎾", l: [["tennis/atp", "ATP"], ["tennis/wta", "WTA"]], type: "duel" },
    { n: "Hockey", i: "🏒", l: [["hockey/nhl", "NHL"]], type: "points", sd: 2.4, dom: 0.25, per: 3, perSec: 1200 },
    { n: "Football US", i: "🏈", l: [["football/nfl", "NFL"]], type: "points", sd: 13.5, dom: 1.8, per: 4, perSec: 900 },
    { n: "Baseball", i: "⚾", l: [["baseball/mlb", "MLB"]], type: "points", sd: 4.2, dom: 0.2, manches: 9 },
    { n: "Formule 1", i: "🏎", l: [["racing/f1", "Formule 1"]], type: "course" },
    { n: "UFC", i: "🥊", l: [["mma/ufc", "UFC"]], type: "duel" },
  ];
  const sportDe = k => SPORTS.find(s => s.l.some(x => x[0] === k)) || SPORTS[0];
  let ligue = lire("arenaLigue2", "soccer/fra.1"); if (!SPORTS.some(s => s.l.some(x => x[0] === ligue))) ligue = "soccer/fra.1";
  let jour = 0, matchs = [], choisi = null, onglet = "analyse", classements = {}, minuterie = null, detail = null;
  let favoris = lire("arenaFavoris", []);

  async function get(u) { const r = await fetch(u, { cache: "no-store", signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(r.status); return r.json(); }
  const ymd = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
  const jourDate = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
  const decimale = ml => { ml = Number(ml); if (!ml || isNaN(ml)) return null; return ml > 0 ? 1 + ml / 100 : 1 + 100 / Math.abs(ml); };
  const pc = p => Math.round(p * 100) + " %", cote = x => x ? x.toFixed(2).replace(".", ",") : "—";

  /* ---------- données */
  function lireMatch(ev, c) {
    c = c || ev.competitions[0]; const st = c.status || ev.status, eq = c.competitors.slice().sort((a, b) => (a.homeAway === "home" ? -1 : 0) - (b.homeAway === "home" ? -1 : 0) || (a.order || 0) - (b.order || 0));
    const t = x => { const T = x.team || x.athlete || {}; return {
      id: String(T.id || x.id), nom: T.shortDisplayName || T.shortName || T.displayName || "?", complet: T.displayName || T.fullName || "?",
      logo: T.logo || (T.logos && T.logos[0] && T.logos[0].href) || (T.flag && T.flag.href) || (T.headshot && T.headshot.href) || "",
      score: x.score != null && x.score !== "" ? (isNaN(+(x.score.value != null ? x.score.value : x.score)) ? null : +(x.score.value != null ? x.score.value : x.score)) : null,
      sets: (x.linescores || []).map(l => l.value).join(" "), gagnant: !!x.winner, pos: x.order || null,
      forme: x.form || "", bilan: ((x.records || []).find(r => r.type === "total") || (x.records || [])[0] || {}).summary || "", couleur: T.color ? "#" + T.color : "" }; };
    const o = (c.odds || [])[0];
    const tous = eq.map(t);
    return { id: String(c.id || ev.id), ev: ev.id, nomEv: ev.shortName || ev.name || "", tous, dom: tous[0], ext: tous[1] || tous[0], date: new Date(c.date || ev.date), etat: st.type.state, detail: st.type.shortDetail || st.type.detail || "", minute: parseInt(st.displayClock || "0", 10) || 0, periode: st.period || 0, horloge: st.clock || 0,
      fini: st.type.completed, lieu: (c.venue && c.venue.fullName) || "", cotes: o ? { source: (o.provider && o.provider.name) || "bookmaker", d: decimale(o.homeTeamOdds && o.homeTeamOdds.moneyLine), n: decimale(o.drawOdds && o.drawOdds.moneyLine), e: decimale(o.awayTeamOdds && o.awayTeamOdds.moneyLine), ou: o.overUnder } : null };
  }
  async function chargerMatchs(silencieux) {
    if (!silencieux) $("arListe").innerHTML = '<p class="note">Chargement des matchs…</p>';
    try {
      const d = await get(API + ligue + "/scoreboard?dates=" + ymd(jourDate(jour)));
      const S = sportDe(ligue);
      matchs = [].concat(...(d.events || []).map(ev => {
        const comps = ev.groupings ? [].concat(...ev.groupings.map(g => g.competitions || [])) : (ev.competitions || []);
        return comps.filter(c => c.competitors && c.competitors.length >= 2).map(c => lireMatch(ev, c)).filter(m => S.type === "course" || m.tous.length === 2);
      })).sort((a, b) => (b.etat === "in") - (a.etat === "in") || a.date - b.date);
      $("arMaj").textContent = "Mis à jour à " + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) + (matchs.some(m => m.etat === "in") ? " · en direct, toutes les 30 s" : "");
      rendreListe();
      if (choisi) { const m = matchs.find(x => x.id === choisi.id); if (m) { choisi = m; chargerDetail(true); } }
    } catch (e) { $("arListe").innerHTML = '<p class="note">Le service des scores ne répond pas (connexion ?). Nouvel essai dans 30 s.</p>'; }
    planifier();
  }
  async function chargerClassement() {
    if (classements[ligue]) return classements[ligue];
    try {
      const d = await get(API2 + ligue + "/standings");
      const entries = [].concat(...((d.children || [d]).map(g => (g.standings && g.standings.entries) || [])));
      const tab = {};
      entries.forEach((e, i) => { const s = {}; (e.stats || []).forEach(x => s[x.name] = x.value);
        const j = s.gamesPlayed || ((s.wins || 0) + (s.losses || 0) + (s.ties || 0));
        tab[e.team.id] = { rang: s.rank || s.playoffSeed || i + 1, pts: s.points, j, bp: s.pointsFor != null ? s.pointsFor : (s.avgPointsFor || 0) * j, bc: s.pointsAgainst != null ? s.pointsAgainst : (s.avgPointsAgainst || 0) * j,
          g: s.wins, n: s.ties, p: s.losses, pct: s.winPercent != null ? s.winPercent : j ? (s.wins || 0) / j : null }; });
      classements[ligue] = tab; return tab;
    } catch (e) { return (classements[ligue] = {}); }
  }
  function planifier() { clearTimeout(minuterie); const vivant = matchs.some(m => m.etat === "in"); minuterie = setTimeout(() => { if (!document.hidden && document.getElementById("ws-arena").classList.contains("actif")) chargerMatchs(true); else planifier(); }, vivant ? 30000 : 300000); }

  /* ---------- modèle d'Astra : Poisson à partir des vrais chiffres */
  const pois = (k, l) => { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p; };
  // sports à points : écart final attendu (forces offensive/défensive + terrain), loi normale, score et temps restant
  const phi = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
  function modelePoints(m, tab, S) {
    const sD = tab[m.dom.id], sE = tab[m.ext.id], moy = (s, k) => s && s.j ? s[k] / s.j : null;
    let ecart = S.dom, total = null;
    if (sD && sE && sD.j && sE.j) { const a = moy(sD, "bp"), b = moy(sD, "bc"), c = moy(sE, "bp"), d = moy(sE, "bc"); ecart += ((a - b) - (c - d)) / 2; total = (a + d + c + b) / 2; }
    else if (sD && sE && sD.pct != null && sE.pct != null) ecart += (sD.pct - sE.pct) * S.sd * 1.6;
    const fm = f => { const x = (f || "").slice(-5).toUpperCase().split(""); return x.length ? x.reduce((s, c) => s + (c === "W" ? 1 : c === "L" ? -1 : 0), 0) / x.length : 0; };
    ecart += (fm(m.dom.forme) - fm(m.ext.forme)) * S.sd * 0.15;
    let reste = 1, acquis = 0;
    if (m.etat === "in") {
      acquis = (m.dom.score || 0) - (m.ext.score || 0);
      // part du match déjà jouée : horloge décroissante (basket, hockey, NFL), croissante (rugby), manches (baseball)
      const fait = S.per ? (Math.min(m.periode, S.per) - 1 + (m.periode > S.per ? 1 : 1 - Math.min(1, m.horloge / S.perSec))) / S.per : S.monte ? Math.min(1, m.horloge / S.monte) : S.manches ? (Math.max(1, m.periode) - 0.5) / S.manches : 0.5;
      reste = Math.max(0.03, 1 - fait);
    }
    if (m.etat === "post") { acquis = (m.dom.score || 0) - (m.ext.score || 0); reste = 0; }
    const mu = acquis + ecart * reste, sd = Math.max(0.01, S.sd * Math.sqrt(reste));
    let pn = S.nul ? Math.max(0, phi((0.5 - mu) / sd) - phi((-0.5 - mu) / sd)) : 0;
    let pd = 1 - phi((0.5 - mu) / sd), pe = phi((-0.5 - mu) / sd);
    if (!S.nul) { const k = pd + pe; pd /= k; pe /= k; }
    return { d: pd, n: pn, e: pe, ecart: mu, total, sd, top: [], xd: null, xe: null, points: true };
  }
  function modeleCotes(m) {
    const c = m.cotes; if (!c || !c.d || !c.e) return { d: 0.5, n: 0, e: 0.5, sansDonnees: true, top: [] };
    const k = 1 / c.d + 1 / c.e; return { d: (1 / c.d) / k, n: 0, e: (1 / c.e) / k, top: [], duel: true };
  }
  function modele(m, tab) {
    const S = sportDe(ligue);
    if (S.type === "points") return modelePoints(m, tab, S);
    if (S.type !== "foot") return modeleCotes(m);
    const vals = Object.values(tab).filter(x => x.j > 0), mu = vals.length ? vals.reduce((s, x) => s + x.bp, 0) / vals.reduce((s, x) => s + x.j, 0) : 1.35;
    const force = (eq) => {
      const s = tab[eq.id];
      if (s && s.j > 0) { const att = (s.bp / s.j) / mu, def = (s.bc / s.j) / mu, k = s.j / (s.j + 3); return { att: k * att + (1 - k), def: k * def + (1 - k) }; }
      const b = (eq.bilan || "").split("-").map(Number); if (b.length === 3 && b[0] + b[1] + b[2] > 0) { const ppm = (3 * b[0] + b[1]) / (b[0] + b[1] + b[2]); return { att: 0.7 + ppm * 0.22, def: 1.3 - ppm * 0.22 }; }
      return { att: 1, def: 1 };
    };
    const forme = f => { const x = (f || "").slice(-5).toUpperCase().split(""); if (!x.length) return 1; const p = x.reduce((s, c) => s + (c === "W" ? 3 : c === "D" ? 1 : 0), 0) / (3 * x.length); return 0.94 + 0.12 * p; };
    const D = force(m.dom), E = force(m.ext);
    let ld = mu * 1.12 * D.att * E.def * forme(m.dom.forme), le = mu * 0.9 * E.att * D.def * forme(m.ext.forme);
    // match en cours : seuls les buts encore à venir comptent, le score actuel est acquis
    let sd = 0, se = 0, reste = 1;
    if (m.etat === "in") { sd = m.dom.score || 0; se = m.ext.score || 0; reste = Math.max(0.02, (95 - Math.min(m.minute, 94)) / 95); }
    if (m.etat === "post") { sd = m.dom.score || 0; se = m.ext.score || 0; reste = 0; }
    ld *= reste; le *= reste;
    const P = { d: 0, n: 0, e: 0, plus25: 0, bts: 0, top: [] };
    for (let i = 0; i <= 9; i++) for (let j = 0; j <= 9; j++) {
      const p = pois(i, ld) * pois(j, le), a = sd + i, b = se + j;
      if (a > b) P.d += p; else if (a === b) P.n += p; else P.e += p;
      if (a + b > 2.5) P.plus25 += p; if (a > 0 && b > 0) P.bts += p;
      P.top.push([a + " – " + b, p]);
    }
    P.top.sort((x, y) => y[1] - x[1]); P.top = P.top.slice(0, 3);
    P.xd = sd + ld; P.xe = se + le; P.mu = mu;
    return P;
  }
  const etoiles = p => "★★★★★".slice(0, p >= .75 ? 5 : p >= .62 ? 4 : p >= .5 ? 3 : p >= .38 ? 2 : 1).padEnd(5, "☆");
  function propositions(m, P) {
    const c = m.cotes || {}, S = sportDe(ligue);
    if (S.type !== "foot") {
      const bk2 = c.d && c.e ? 1 / c.d + (c.n ? 1 / c.n : 0) + 1 / c.e : 0;
      const L = [["Victoire " + m.dom.nom, P.d, c.d], ["Victoire " + m.ext.nom, P.e, c.e]];
      if (S.nul) L.push(["Match nul", P.n, c.n]);
      if (P.points) {
        const k = Math.round(Math.abs(P.ecart) * 2) / 2; if (k >= 1.5) { const fav = P.ecart > 0 ? m.dom.nom : m.ext.nom, p = 1 - phi((k - Math.abs(P.ecart)) / P.sd); L.push([fav + " gagne de plus de " + String(k).replace(".", ",") + " points", p, null]); }
        const ligne = c.ou || (P.total ? Math.round(P.total * 2) / 2 : null);
        if (ligne && P.total) { const sdT = P.sd * 1.3, pOver = 1 - phi((ligne - P.total) / sdT); L.push(["Plus de " + String(ligne).replace(".", ",") + " points au total", pOver, null], ["Moins de " + String(ligne).replace(".", ",") + " points au total", 1 - pOver, null]); }
      }
      return L.filter(x => x[1] > 0.005 && x[1] < 0.995).map(([nom, p, k]) => ({ nom, p, cote: k, juste: 1 / Math.max(p, 0.01), valeur: k && !P.duel && m.etat === "pre" ? p * k - 1 : null, implicite: k && bk2 ? (1 / k) / bk2 : null }))
        .sort((a, b) => ((b.valeur != null && b.valeur > 0.03) - (a.valeur != null && a.valeur > 0.03)) || b.p - a.p);
    }
    const bk = c.d && c.n && c.e ? 1 / c.d + 1 / c.n + 1 / c.e : 0;
    const L = [
      ["Victoire " + m.dom.nom, P.d, c.d], ["Match nul", P.n, c.n], ["Victoire " + m.ext.nom, P.e, c.e],
      [m.dom.nom + " ou nul", P.d + P.n, c.d && c.n ? 1 / (1 / c.d + 1 / c.n) : null], ["Nul ou " + m.ext.nom, P.n + P.e, c.n && c.e ? 1 / (1 / c.n + 1 / c.e) : null],
      ["Plus de 2,5 buts", P.plus25, null], ["Moins de 2,5 buts", 1 - P.plus25, null], ["Les deux équipes marquent", P.bts, null], ["Une équipe ne marque pas", 1 - P.bts, null]];
    const vivant = m.etat !== "pre";
    return L.filter(x => x[1] > 0.005 && x[1] < 0.995).map(([nom, p, k]) => ({ nom, p, cote: k, juste: 1 / Math.max(p, 0.01), valeur: k && !vivant ? p * k - 1 : null, implicite: k && bk ? (1 / k) / bk : null }))
      .sort((a, b) => ((b.valeur != null && b.valeur > 0.03 ? 1 : 0) - (a.valeur != null && a.valeur > 0.03 ? 1 : 0)) || b.p - a.p);
  }
  function analyse(m, P, tab) {
    const S = sportDe(ligue);
    if (S.type !== "foot") {
      const A = [], sD = tab[m.dom.id], sE = tab[m.ext.id], v = x => String(x).replace(".", ",");
      if (sD && sE && sD.j && sE.j) {
        A.push(m.dom.nom + " : " + (sD.g || 0) + " victoires, " + (sD.p || 0) + " défaites" + (sD.rang ? " (" + sD.rang + (sD.rang === 1 ? "er" : "e") + ")" : "") + " ; " + m.ext.nom + " : " + (sE.g || 0) + " victoires, " + (sE.p || 0) + " défaites" + (sE.rang ? " (" + sE.rang + (sE.rang === 1 ? "er" : "e") + ")" : "") + ".");
        if (sD.bp && sE.bp) A.push("Points marqués par match : " + v((sD.bp / sD.j).toFixed(1)) + " contre " + v((sE.bp / sE.j).toFixed(1)) + " ; encaissés : " + v((sD.bc / sD.j).toFixed(1)) + " contre " + v((sE.bc / sE.j).toFixed(1)) + ".");
      } else if (m.dom.bilan || m.ext.bilan) A.push("Bilans : " + m.dom.nom + " " + (m.dom.bilan || "—") + " · " + m.ext.nom + " " + (m.ext.bilan || "—") + ".");
      if (m.dom.forme || m.ext.forme) A.push("Forme récente : " + m.dom.nom + " " + (m.dom.forme || "—") + " · " + m.ext.nom + " " + (m.ext.forme || "—") + " (W = victoire, L = défaite).");
      if (P.points) A.push("Écart attendu par Astra : " + (P.ecart >= 0 ? m.dom.nom : m.ext.nom) + " de " + v(Math.abs(P.ecart).toFixed(1)) + " point" + (Math.abs(P.ecart) >= 2 ? "s" : "") + (m.etat === "in" ? " (score actuel et temps restant compris)" : ", avantage du terrain compris") + (P.total ? " ; total attendu " + Math.round(P.total) + " points." : "."));
      if (P.duel && m.cotes) A.push("Probabilités tirées des cotes de " + m.cotes.source + " (marge du bookmaker retirée).");
      if (P.sansDonnees) A.push("Pas de cotes ni de classement publiés pour ce duel : Astra ne peut pas estimer les chances, elle n’invente rien.");
      if (m.dom.sets || m.ext.sets) A.push("Manches : " + m.dom.nom + " " + (m.dom.sets || "—") + " · " + m.ext.nom + " " + (m.ext.sets || "—") + ".");
      return A;
    }
    const A = [], sD = tab[m.dom.id], sE = tab[m.ext.id];
    const f = x => (x || "").slice(-5).toUpperCase().split("").map(c => ({ W: "V", D: "N", L: "D" }[c] || c)).join(" ");
    if (sD && sE) {
      A.push(m.dom.nom + " est " + sD.rang + (sD.rang === 1 ? "er" : "e") + " avec " + sD.pts + " points en " + sD.j + " matchs ; " + m.ext.nom + " est " + sE.rang + (sE.rang === 1 ? "er" : "e") + " avec " + sE.pts + " points.");
      A.push("Attaque : " + (sD.bp / sD.j).toFixed(1).replace(".", ",") + " but par match pour " + m.dom.nom + ", " + (sE.bp / sE.j).toFixed(1).replace(".", ",") + " pour " + m.ext.nom + ". Défense : " + (sD.bc / sD.j).toFixed(1).replace(".", ",") + " contre " + (sE.bc / sE.j).toFixed(1).replace(".", ",") + " encaissés par match.");
      const ecart = sD.rang - sE.rang; if (Math.abs(ecart) >= 6) A.push((ecart < 0 ? m.dom.nom : m.ext.nom) + " a " + Math.abs(ecart) + " places d’avance au classement : l’écart de niveau est net.");
    }
    if (m.dom.forme || m.ext.forme) A.push("Forme sur les 5 derniers matchs : " + m.dom.nom + " " + (f(m.dom.forme) || "—") + " · " + m.ext.nom + " " + (f(m.ext.forme) || "—") + ".");
    const serie = (x, n) => { const s = (x || "").toUpperCase(); const k = s.match(/(W+|L+)$/); if (k && k[0].length >= 3) A.push(n + (k[0][0] === "W" ? " reste sur " + k[0].length + " victoires de suite." : " reste sur " + k[0].length + " défaites de suite.")); };
    serie(m.dom.forme, m.dom.nom); serie(m.ext.forme, m.ext.nom);
    A.push("Buts attendus selon Astra : " + P.xd.toFixed(1).replace(".", ",") + " pour " + m.dom.nom + ", " + P.xe.toFixed(1).replace(".", ",") + " pour " + m.ext.nom + (m.etat === "in" ? " (score actuel compris, " + m.minute + "e minute)" : "") + ".");
    A.push("Scores les plus probables : " + P.top.map(t => t[0] + " (" + pc(t[1]) + ")").join(", ") + ".");
    if (m.cotes && m.cotes.d) A.push("Le bookmaker (" + m.cotes.source + ") voit " + (m.cotes.d < m.cotes.e ? m.dom.nom : m.ext.nom) + " favori ; Astra donne " + pc(Math.max(P.d, P.e)) + " à " + (P.d > P.e ? m.dom.nom : m.ext.nom) + ".");
    return A;
  }

  /* ---------- affichage */
  const logo = (e, cl) => e.logo ? '<img class="' + (cl || "") + '" alt="" src="' + h(e.logo) + '" loading="lazy" onerror="this.style.visibility=\'hidden\'">' : '<span class="' + (cl || "") + ' ar-sans">' + h(e.nom.slice(0, 3).toUpperCase()) + "</span>";
  function rendreListe() {
    if (!matchs.length) { $("arListe").innerHTML = '<p class="note">Aucun match ' + (jour === 0 ? "aujourd’hui" : jour === -1 ? "hier" : "ce jour-là") + " dans cette compétition.</p>"; return; }
    if (sportDe(ligue).type === "course") {
      $("arListe").innerHTML = matchs.map(m => '<button class="ar-match' + (m.etat === "in" ? " direct" : "") + (choisi && choisi.id === m.id ? " actif" : "") + '" data-match="' + m.id + '"><span class="ar-heure">' + (m.etat === "in" ? "<i></i>en course" : m.etat === "pre" ? m.date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + " " + m.date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "Terminé") + '</span><span class="ar-eq"><b>' + h(m.nomEv || "Course") + "</b></span></button>").join("");
      return;
    }
    $("arListe").innerHTML = matchs.map(m => {
      const fav = favoris.includes(m.dom.id) || favoris.includes(m.ext.id);
      return '<button class="ar-match' + (m.etat === "in" ? " direct" : "") + (choisi && choisi.id === m.id ? " actif" : "") + (fav ? " fav" : "") + '" data-match="' + m.id + '">' +
        '<span class="ar-heure">' + (m.etat === "pre" ? m.date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : m.etat === "in" ? '<i></i>' + h(m.detail) : "Terminé") + "</span>" +
        '<span class="ar-eq">' + logo(m.dom, "ar-l") + "<b>" + h(m.dom.nom) + "</b><em>" + (m.dom.score ?? "") + "</em></span>" +
        '<span class="ar-eq">' + logo(m.ext, "ar-l") + "<b>" + h(m.ext.nom) + "</b><em>" + (m.ext.score ?? "") + "</em></span></button>";
    }).join("");
  }
  async function chargerDetail(silencieux) {
    if (!choisi) return;
    const m = choisi, tab = await chargerClassement();
    if (!silencieux || !detail || detail.id !== m.id) { detail = { id: m.id, stats: null, evts: [], h2h: [] }; rendreDetail(m, tab); }
    try {
      const S = sportDe(ligue); if (S.type === "duel" || S.type === "course") throw 0;
      const s = await get(API + ligue + "/summary?event=" + m.ev);
      const st = {}; ((s.boxscore && s.boxscore.teams) || []).forEach(t => { st[t.team.id] = {}; (t.statistics || []).forEach(x => { st[t.team.id][x.name] = x.displayValue; (st.__lib = st.__lib || {})[x.name] = x.label || x.abbreviation || x.name; }); });
      detail.stats = st;
      detail.evts = (s.keyEvents || []).filter(e => e.type && /goal|card|substitution|penalty/i.test(e.type.type || e.type.text || "")).map(e => ({ min: (e.clock && e.clock.displayValue) || "", txt: e.text || e.type.text, eq: e.team && e.team.id, type: (e.type.type || e.type.text || "").toLowerCase() }));
      if (!m.cotes) { const o = ((s.pickcenter || s.odds || [])[0]); if (o) m.cotes = { source: (o.provider && o.provider.name) || "bookmaker", d: decimale(o.homeTeamOdds && o.homeTeamOdds.moneyLine), n: decimale(o.drawOdds && o.drawOdds.moneyLine), e: decimale(o.awayTeamOdds && o.awayTeamOdds.moneyLine) }; }
      detail.h2h = [].concat(...((s.headToHeadGames || []).map(g => g.events || []))).slice(0, 5).map(e => ({ date: e.gameDate, score: e.score || ((e.homeTeamScore ?? "") + " – " + (e.awayTeamScore ?? "")), dom: e.homeTeamId, adv: e.opponent && e.opponent.displayName, res: e.gameResult }));
    } catch (e) {}
    if (choisi && choisi.id === m.id) rendreDetail(m, tab);
  }
  function rendreDetail(m, tab) {
    if (sportDe(ligue).type === "course") {
      const L = m.tous.slice().sort((a, b) => (a.pos || 99) - (b.pos || 99));
      $("arDetail").innerHTML = '<div class="ar-tete"><div class="ar-score" style="grid-column:1/-1"><small class="' + (m.etat === "in" ? "direct" : "") + '">' + (m.etat === "in" ? "<i></i>EN COURSE" : m.etat === "pre" ? m.date.toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "Terminé") + "</small><b>" + h(m.nomEv) + "</b><small>" + h(m.lieu) + "</small></div></div>" +
        '<ol class="ar-h2h">' + L.map((p, i) => "<li><small>" + (p.pos || i + 1) + "</small><b>" + h(p.complet) + "</b><span>" + (p.gagnant ? "🏆" : "") + "</span></li>").join("") + "</ol>" +
        '<p class="ar-legal">Classement officiel publié par ESPN' + (m.etat === "pre" ? " : ordre de la grille quand il est connu." : ".") + "</p>";
      return;
    }
    const P = modele(m, tab), props = propositions(m, P), A = analyse(m, P, tab), favD = favoris.includes(m.dom.id), favE = favoris.includes(m.ext.id);
    const barre = (a, b, lab) => { const x = parseFloat(a) || 0, y = parseFloat(b) || 0, t = x + y || 1; return '<div class="ar-stat"><span>' + h(a) + "</span><div><i style=\"width:" + (x / t * 100) + '%"></i><i style="width:' + (y / t * 100) + '%"></i></div><span>' + h(b) + "</span><small>" + h(lab) + "</small></div>"; };
    const ST = detail && detail.stats, sd = ST && ST[m.dom.id], se = ST && ST[m.ext.id];
    const FR = { possessionPct: "Possession (%)", totalShots: "Tirs", shotsOnTarget: "Tirs cadrés", wonCorners: "Corners", foulsCommitted: "Fautes", yellowCards: "Cartons jaunes", offsides: "Hors-jeu", saves: "Arrêts",
      fieldGoalPct: "Adresse aux tirs (%)", threePointFieldGoalPct: "Adresse à 3 points (%)", freeThrowPct: "Lancers francs (%)", totalRebounds: "Rebonds", assists: "Passes décisives", turnovers: "Balles perdues", steals: "Interceptions", blocks: "Contres",
      totalYards: "Yards gagnés", firstDowns: "Premiers essais", possessionTime: "Possession", shotsTotal: "Tirs", powerPlayGoals: "Buts en supériorité", hits: "Mises en échec", faceoffsWon: "Mises au jeu gagnées", runs: "Points", errors: "Erreurs", tries: "Essais", penaltiesConceded: "Pénalités concédées" };
    const cles = sd && se ? (sportDe(ligue).type === "foot" ? ["possessionPct", "totalShots", "shotsOnTarget", "wonCorners", "foulsCommitted", "yellowCards", "offsides", "saves"] : Object.keys(sd)).filter(k => sd[k] != null && se[k] != null && !isNaN(parseFloat(sd[k]))).slice(0, 10) : [];
    const stats = cles.length ? cles.map(k => barre(sd[k], se[k], FR[k] || (ST.__lib && ST.__lib[k]) || k)).join("") : '<p class="note">' + (m.etat === "pre" ? "Les statistiques arriveront au coup d’envoi." : "Statistiques indisponibles pour ce match.") + "</p>";
    const evts = detail && detail.evts.length ? '<ol class="ar-evts">' + detail.evts.map(e => '<li class="' + (e.eq === m.dom.id ? "dom" : "ext") + '"><b>' + h(e.min) + "</b><i>" + (/goal|but/.test(e.type) ? "⚽" : /red|rouge/.test(e.type) ? "🟥" : /card|carton/.test(e.type) ? "🟨" : "⇄") + "</i><span>" + h(e.txt) + "</span></li>").join("") + "</ol>" : "";
    const tabs = { analyse: "Analyse", direct: m.etat === "in" ? "Direct" : "Statistiques", paris: "Paris", h2h: "Face-à-face" };
    const c = m.cotes;
    $("arDetail").innerHTML =
      '<div class="ar-tete" style="--cd:' + (m.dom.couleur || "#4f7cff") + ";--ce:" + (m.ext.couleur || "#8b5cf6") + '">' +
        '<div class="ar-equipe">' + logo(m.dom, "ar-gl") + "<b>" + h(m.dom.complet) + '</b><button class="ar-fav' + (favD ? " on" : "") + '" data-fav="' + m.dom.id + '" title="Équipe favorite">' + (favD ? "★" : "☆") + "</button></div>" +
        '<div class="ar-score"><small class="' + (m.etat === "in" ? "direct" : "") + '">' + (m.etat === "in" ? "<i></i>EN DIRECT · " + h(m.detail) : m.etat === "pre" ? m.date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) + " · " + m.date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "Terminé") + "</small>" +
          "<b>" + (m.etat === "pre" ? "–" : m.dom.score == null && m.dom.sets ? h(m.dom.sets) + " <em>|</em> " + h(m.ext.sets) : (m.dom.score ?? 0) + " <em>:</em> " + (m.ext.score ?? 0)) + "</b><small>" + h(m.lieu || m.nomEv) + "</small></div>" +
        '<div class="ar-equipe">' + logo(m.ext, "ar-gl") + "<b>" + h(m.ext.complet) + '</b><button class="ar-fav' + (favE ? " on" : "") + '" data-fav="' + m.ext.id + '" title="Équipe favorite">' + (favE ? "★" : "☆") + "</button></div>" +
      "</div>" +
      '<div class="ar-proba"><div style="flex:' + P.d + '"><b>' + pc(P.d) + "</b><small>" + h(m.dom.nom) + '</small></div>' + (P.n > 0.005 ? '<div style="flex:' + P.n + '"><b>' + pc(P.n) + '</b><small>Nul</small></div>' : "") + '<div style="flex:' + P.e + '"><b>' + pc(P.e) + "</b><small>" + h(m.ext.nom) + "</small></div></div>" +
      '<div class="ar-onglets">' + Object.entries(tabs).map(([k, v]) => '<button data-onglet="' + k + '"' + (onglet === k ? ' class="actif"' : "") + ">" + v + "</button>").join("") + "</div>" +
      '<div class="ar-corps">' + (
        onglet === "analyse" ? '<ul class="ar-analyse">' + A.map(x => "<li>" + h(x) + "</li>").join("") + "</ul>" + evts
        : onglet === "direct" ? stats + evts
        : onglet === "paris" && m.etat === "post" ? '<p class="note">Match terminé : ' + h(m.dom.nom) + " " + (m.dom.score ?? "") + " – " + (m.ext.score ?? "") + " " + h(m.ext.nom) + ". Les propositions de paris concernent les matchs à venir ou en cours.</p>"
        : onglet === "paris" ? (m.etat === "in" ? '<p class="note">En direct : probabilités d’Astra recalculées avec le score et le temps restant. Les cotes affichées sont celles d’avant-match, sans calcul de valeur.</p>' : "") + '<div class="ar-cotes">' + (c && c.d ? "<div><small>Cotes " + (m.etat === "in" ? "d’avant-match " : "") + h(c.source) + "</small><b>1 · " + cote(c.d) + "</b><b>N · " + cote(c.n) + "</b><b>2 · " + cote(c.e) + "</b></div>" : '<p class="note">Pas de cotes de bookmaker publiées pour ce match : Astra affiche ses cotes justes (1 ÷ probabilité).</p>') + "</div>" +
            '<ol class="ar-paris">' + props.map((x, i) => '<li class="' + (x.valeur != null && x.valeur > 0.03 ? "valeur" : "") + '"><span class="ar-rang">' + (i + 1) + "</span><div><b>" + h(x.nom) + "</b><small>Probabilité Astra " + pc(x.p) + (x.implicite ? " · bookmaker " + pc(x.implicite) : "") + " · cote juste " + cote(x.juste) + "</small></div>" +
              '<span class="ar-cote">' + (x.cote ? cote(x.cote) : "—") + "</span>" + '<span class="ar-indice" title="Indice de confiance">' + etoiles(x.p) + "</span>" + (x.valeur != null ? '<span class="ar-valeur">' + (x.valeur > 0 ? "+" : "") + Math.round(x.valeur * 100) + " %</span>" : "<span></span>") + "</li>").join("") + "</ol>" +
            '<p class="ar-legal">Indice de confiance : probabilité calculée par Astra (★ moins de 38 %, ★★★★★ plus de 75 %). « Valeur » : écart entre la probabilité d’Astra et la cote ; positif = cote plus généreuse que le risque estimé. Aucune prédiction n’est sûre. Réservé aux majeurs. Jouer comporte des risques : endettement, isolement, dépendance. Pour être aidé, appelez le 09 74 75 13 13 (appel non surtaxé).</p>'
        : (detail && detail.h2h.length ? '<ol class="ar-h2h">' + detail.h2h.map(g => "<li><small>" + (g.date ? new Date(g.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "") + "</small><b>" + h(g.score) + "</b><span>" + h(g.adv || "") + "</span></li>").join("") + "</ol>" : '<p class="note">Pas de confrontations récentes publiées pour ces deux équipes.</p>')
      ) + "</div>";
  }

  /* ---------- interactions */
  function rendreLigues() {
    const S = sportDe(ligue);
    $("arLigues").innerHTML = '<div class="ar-sports">' + SPORTS.map(s => '<button data-sport="' + s.l[0][0] + '"' + (s === S ? ' class="actif"' : "") + ' title="' + s.n + '"><i>' + s.i + "</i>" + s.n + "</button>").join("") + "</div>" +
      (S.l.length > 1 ? '<div class="ar-comp">' + S.l.map(([k, n]) => '<button data-ligue="' + k + '"' + (k === ligue ? ' class="actif"' : "") + ">" + n + "</button>").join("") + "</div>" : "");
  }
  rendreLigues();
  $("arJ2").textContent = jourDate(2).toLocaleDateString("fr-FR", { weekday: "long" });
  document.getElementById("ws-arena").addEventListener("click", e => {
    const L = e.target.closest("[data-ligue],[data-sport]"), J = e.target.closest("[data-jour]"), M = e.target.closest("[data-match]"), O = e.target.closest("[data-onglet]"), F = e.target.closest("[data-fav]");
    if (L) { ligue = L.dataset.ligue || L.dataset.sport; ecrire("arenaLigue2", ligue); rendreLigues(); choisi = null; onglet = "analyse"; $("arDetail").innerHTML = '<div class="ar-vide"><b>' + h(sportDe(ligue).n) + "</b><p>Choisissez un match dans la liste.</p></div>"; chargerMatchs(); }
    else if (J) { jour = +J.dataset.jour; document.querySelectorAll("[data-jour]").forEach(b => b.classList.toggle("actif", b === J)); chargerMatchs(); }
    else if (M) { choisi = matchs.find(x => x.id === M.dataset.match); rendreListe(); chargerDetail(); }
    else if (O) { onglet = O.dataset.onglet; chargerDetail(true); }
    else if (F) { const id = F.dataset.fav; favoris = favoris.includes(id) ? favoris.filter(x => x !== id) : favoris.concat(id); ecrire("arenaFavoris", favoris); rendreListe(); chargerDetail(true); }
  });
  let charge = false;
  if (PC.bus) PC.bus.on("WORKSPACE", ws => { if (ws === "arena") { if (!charge) { charge = true; chargerMatchs(); } else chargerMatchs(true); } });
  if (document.getElementById("ws-arena").classList.contains("actif")) { charge = true; chargerMatchs(); }

  // widget intelligent : un match de vos équipes favorites en direct
  window.AstraArena = { direct: () => matchs.find(m => m.etat === "in" && (favoris.includes(m.dom.id) || favoris.includes(m.ext.id))) || null };
  (PC.commandes || []).push(t => /^(arena|scores?|match(s)?( en direct)?|foot)$/i.test(t.trim()) ? (PC.aller("arena"), "Voici les matchs.") : null);
})();
