/* Calculs seulement : aucun affichage ici. */
(function (g) {
  "use strict";
  const MODELES = ["hrdps", "rdps", "gdps"];
  const VARS = ["temperature_2m", "precipitation", "rain", "showers", "snowfall", "cloud_cover", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m"];
  const ok = x => x !== null && x !== undefined && !Number.isNaN(x);

  /* Refroidissement éolien d'Environnement Canada (valide à 0 °C et moins, 5 km/h et plus) */
  function ressenti(t, v) {
    if (!ok(t) || !ok(v)) return null;
    if (t > 0 || v < 5) return t;
    const p = Math.pow(v, 0.16);
    return 13.12 + 0.6215 * t - 11.37 * p + 0.3965 * t * p;
  }

  /* Pour chaque heure : le meilleur modèle qui la couvre au complet, et son nom. */
  function fusion(parModele) {
    const h = {};
    for (const m of [...MODELES].reverse()) {
      const d = parModele[m]; if (!d) continue;
      d.time.forEach((t, i) => {
        if (!["temperature_2m", "precipitation", "snowfall", "wind_speed_10m"].every(v => d[v] && ok(d[v][i]))) return;
        const o = { t, m };
        for (const v of VARS) o[v] = d[v] && ok(d[v][i]) ? d[v][i] : null;
        h[t] = o;
      });
    }
    return h;
  }

  function dateDecalee(jour, n) {
    const [a, m, j] = jour.split("-").map(Number);
    return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10);
  }
  const cle = (jour, h) => jour + "T" + String(h).padStart(2, "0") + ":00";
  const fenetreSki = (jour, c) => { const r = []; for (let h = c.heureDebut; h <= c.heureFin; h++) r.push(cle(jour, h)); return r; };
  /* Les cumuls horaires couvrent l'heure précédente : 24 valeurs se terminant à heureFin. */
  function fenetre24(jour, c) {
    const r = [], v = dateDecalee(jour, -1);
    for (let h = c.heureFin + 1; h < 24; h++) r.push(cle(v, h));
    for (let h = 0; h <= c.heureFin; h++) r.push(cle(jour, h));
    return r;
  }
  const max = a => a.length ? Math.max(...a) : null;
  const min = a => a.length ? Math.min(...a) : null;
  const neigeCm = (o, c) => o.snowfall / 0.7 * c.ratioNeige / 10; // Open-Meteo : 0,7 cm par mm d'eau
  const pluieMm = o => (o.rain || 0) + (o.showers || 0);

  function jour(date, S, B, c) {
    const ski = fenetreSki(date, c), j24 = fenetre24(date, c);
    let sSki = ski.map(t => S[t]), s24 = j24.map(t => S[t]), b24 = j24.map(t => B[t]);
    /* Une seule heure absente est tolérée (changement d'heure), jamais la dernière. */
    const troue = a => !a[a.length - 1] || a.filter(x => !x).length > 1;
    if (troue(sSki) || troue(s24) || troue(b24)) return { date, complet: false, drapeaux: [], modeles: [] };
    [sSki, s24, b24] = [sSki, s24, b24].map(a => a.filter(Boolean));
    const modeles = MODELES.filter(m => [...sSki, ...s24].some(o => o.m === m));
    const T = sSki.map(o => o.temperature_2m);
    const raf = sSki.map(o => o.wind_gusts_10m).filter(ok);
    const r = {
      date, complet: true, modeles, tendance: modeles.includes("gdps"),
      neige: s24.reduce((a, o) => a + neigeCm(o, c), 0),
      pluie: Math.max(s24.reduce((a, o) => a + pluieMm(o), 0), b24.reduce((a, o) => a + pluieMm(o), 0)),
      vent: max(sSki.map(o => o.wind_speed_10m)), rafales: max(raf),
      vent24: max(s24.map(o => o.wind_speed_10m)),
      tMin: min(T), tMax: max(T),
      baseMax24: max(b24.map(o => o.temperature_2m)), sommetMax24: max(s24.map(o => o.temperature_2m)),
      ressenti: min(sSki.map(o => ressenti(o.temperature_2m, o.wind_speed_10m)))
    };
    r.drapeaux = drapeaux(r, c.seuils);
    return r;
  }

  function drapeaux(r, s) {
    const d = [], n = x => Math.round(x);
    const haut = (id, nom, v, q, txt) => { if (!ok(v)) return; if (v >= q.rouge) d.push({ id, nom, niveau: "rouge", txt }); else if (v >= q.jaune) d.push({ id, nom, niveau: "jaune", txt }); };
    haut("vent", "Vent", r.vent, s.vent, n(r.vent) + " km/h soutenu au sommet");
    haut("rafales", "Rafales", r.rafales, s.rafales, n(r.rafales) + " km/h au sommet");
    haut("pluie", "Pluie", r.pluie, s.pluie, r.pluie.toFixed(1).replace(".", ",") + " mm en 24 h");
    if (r.sommetMax24 > s.degel.sommet) d.push({ id: "degel", nom: "Dégel", niveau: "rouge", txt: "jusqu'au sommet" });
    else if (r.baseMax24 > s.degel.base) d.push({ id: "degel", nom: "Dégel", niveau: "jaune", txt: "à la base" });
    if (ok(r.ressenti)) {
      const txt = "ressenti de " + String(n(r.ressenti)).replace("-", "−") + " au sommet";
      if (r.ressenti <= s.ressenti.rouge) d.push({ id: "froid", nom: "Froid", niveau: "rouge", txt });
      else if (r.ressenti <= s.ressenti.jaune) d.push({ id: "froid", nom: "Froid", niveau: "jaune", txt });
    }
    if (r.neige >= s.neigeVent.neige && r.vent24 >= s.neigeVent.vent)
      d.push({ id: "neigevent", nom: "Neige + vent", niveau: "jaune", txt: n(r.neige) + " cm avec vent de " + n(r.vent24) + " km/h" });
    return d.sort((a, b) => (a.niveau === "rouge" ? 0 : 1) - (b.niveau === "rouge" ? 0 : 1));
  }

  /* Palier de neige : 0 (peu) à 3 (gros). Comparé au chiffre arrondi affiché. */
  const palier = (cm, c) => ok(cm) ? (c.neige || [5, 15, 30]).filter(q => Math.round(cm) >= q).length : 0;

  /* Cumul heure par heure à partir de 0 à la première heure. Après un trou, plus de cumul :
     un total incomplet aurait l'air exact. */
  function cumul(valeurs) {
    let total = 0;
    return valeurs.map((v, i) => { if (i) total = total === null || !ok(v) ? null : total + v; else if (!ok(v)) total = null; return total; });
  }

  /* 7 derniers jours, aujourd'hui compris jusqu'à l'heure h. HRDPS seulement.
     L'heure 01:00 couvre 0 h à 1 h : un jour va donc de 01:00 à 00:00 le lendemain. */
  function recents(S, B, auj, h, c) {
    const jours = [], somme = (a, f) => a.reduce((x, o) => x + f(o), 0), heures = (a, f) => a.filter(f).length;
    for (let n = 6; n >= 0; n--) {
      const date = dateDecalee(auj, -n), t = [];
      for (let i = 1; i <= (n ? 23 : h); i++) t.push(cle(date, i));
      if (n) t.push(cle(dateDecalee(date, 1), 0));
      const s = t.map(k => S[k]).filter(o => o && o.m === "hrdps"), b = t.map(k => B[k]).filter(o => o && o.m === "hrdps");
      const complet = s.length >= t.length - 1 && b.length >= t.length - 1;
      jours.push(!complet ? { date, complet } : { date, complet, auj: !n,
        neige: somme(s, o => neigeCm(o, c)), pluie: Math.max(somme(s, pluieMm), somme(b, pluieMm)),
        vent: heures(s, o => o.wind_speed_10m >= c.seuils.neigeVent.vent),
        degelBase: heures(b, o => o.temperature_2m > c.seuils.degel.base), degelSommet: heures(s, o => o.temperature_2m > c.seuils.degel.sommet) });
    }
    const r = { jours, complet: jours.every(j => j.complet) };
    if (r.complet) for (const k of ["neige", "pluie", "vent", "degelBase", "degelSommet"]) r[k] = somme(jours, j => j[k]);
    return r;
  }

  function dansPolygone(lat, lon, geom) {
    const polys = geom.type === "MultiPolygon" ? geom.coordinates : [geom.coordinates];
    return polys.some(p => {
      const a = p[0]; let r = false;
      for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
        const [xi, yi] = a[i], [xj, yj] = a[j];
        if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) r = !r;
      }
      return r;
    });
  }
  const cardinal = d => ok(d) ? ["N", "NE", "E", "SE", "S", "SO", "O", "NO"][Math.round(d / 45) % 8] : "";

  g.LOGIQUE = { MODELES, VARS, ok, ressenti, fusion, jour, drapeaux, dateDecalee, fenetreSki, fenetre24, neigeCm, pluieMm, palier, cumul, recents, dansPolygone, cardinal };
})(typeof window !== "undefined" ? window : globalThis);
