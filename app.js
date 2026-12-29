(function () {
  "use strict";
  const C = window.CONFIG, L = window.LOGIQUE, $ = s => document.querySelector(s);
  const TZ = "America/Toronto", ok = L.ok;
  const API = { hrdps: ["gem_hrdps_continental", "cmc_gem_hrdps", 7], rdps: ["gem_regional", "cmc_gem_rdps_10km", 1], gdps: ["gem_global", "cmc_gem_gdps_15km", 1] };
  const AVA = "https://avcan-services-api.prod.avalanche.ca/forecasts/fr/";
  const COULEURS = { low: "#52ba4a", moderate: "#fff300", considerable: "#f7951d", high: "#ed1c24", extreme: "#231f20" };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const nb = (x, d = 0) => ok(x) ? (Object.is(+x.toFixed(d), -0) ? 0 : +x.toFixed(d)).toLocaleString("fr-CA", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−") : "–";
  const lien = u => /^https:\/\//.test(u) ? esc(u) : "#";
  const local = d => { const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(d).reduce((o, x) => (o[x.type] = x.value, o), {}); return { jour: `${p.year}-${p.month}-${p.day}`, h: +p.hour }; };
  const nomJour = (j, o) => new Date(j + "T12:00:00Z").toLocaleDateString("fr-CA", { timeZone: "UTC", ...o });
  const heureDe = ms => { const d = new Date(ms); return nomJour(local(d).jour, { weekday: "short", day: "numeric", month: "short" }) + " à " + d.toLocaleTimeString("fr-CA", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }); };
  /* Jamais le jour de la semaine sans sa date. */
  const deuxLignes = (j, auj) => (auj ? "auj." : esc(nomJour(j, { weekday: "short" }))) + "<br>" + +j.slice(8);

  /* ---------- Réserve locale ---------- */
  const lire = k => { try { return JSON.parse(localStorage.getItem("msg1-" + k)); } catch { return null; } };
  const ecrire = (k, v) => { try { localStorage.setItem("msg1-" + k, JSON.stringify(v)); } catch { /* réserve pleine ou bloquée */ } };

  /* ---------- Téléchargement ---------- */
  async function json(u) {
    const a = new AbortController(), t = setTimeout(() => a.abort(), 25000);
    try { const r = await fetch(u, { signal: a.signal, cache: "no-store" }); const j = await r.json(); if (!r.ok || j.error) throw new Error(j.reason || r.status); return j; }
    finally { clearTimeout(t); }
  }
  const signature = JSON.stringify(C.zones.map(z => [z.base, z.sommet]));
  async function modele(m, force) {
    const garde = lire(m), bon = garde && garde.sig === signature;
    if (bon && !force && Date.now() - garde.pris < C.cacheMinutes * 6e4) return garde;
    const pts = C.zones.flatMap(z => [z.sommet, z.base]), [nom, meta, passe] = API[m];
    try {
      const [d, s] = await Promise.all([
        json("https://api.open-meteo.com/v1/forecast?latitude=" + pts.map(p => p[0]) + "&longitude=" + pts.map(p => p[1]) + "&elevation=" + pts.map(p => p[2]) +
          "&hourly=" + L.VARS + "&models=" + nom + "&past_days=" + passe + "&forecast_days=7&timezone=" + encodeURIComponent(TZ)),
        json("https://api.open-meteo.com/data/" + meta + "/static/meta.json").catch(() => null)
      ]);
      if (!Array.isArray(d) || d.length !== pts.length) throw new Error("réponse incomplète");
      const r = { sig: signature, pris: Date.now(), sortie: s ? s.last_run_initialisation_time * 1000 : null, pts: d.map(x => x.hourly) };
      ecrire(m, r); return r;
    } catch (e) { return bon ? { ...garde, echec: true } : { echec: true, vide: true }; }
  }
  async function bulletin() {
    try {
      const p = (await json(AVA + "products")).find(x => x.report && x.owner && x.owner.value === "avalanche-quebec" || x.report && x.report.title === "Chic-Chocs");
      if (!p) return { etat: "absent" };
      let g = lire("aire");
      if (!g || g.id !== p.area.id) {
        const f = (await json(AVA + "areas")).features.find(x => x.id === p.area.id);
        if (f) { g = { id: p.area.id, geom: f.geometry }; ecrire("aire", g); } else g = null;
      }
      const r = p.report;
      return { etat: Date.parse(r.validUntil) < Date.now() ? "expire" : "ok", geom: g && g.geom, titre: r.title, url: p.url, emis: Date.parse(r.dateIssued), fin: Date.parse(r.validUntil),
        jours: Object.fromEntries((r.dangerRatings || []).map(d => [local(new Date(d.date.value)).jour, [["alp", "Alpin"], ["tln", "Limite forestière"], ["btl", "Sous la limite"]].filter(([k]) => d.ratings[k]).map(([k, nom]) => ({ nom, v: d.ratings[k].rating.value, txt: d.ratings[k].rating.display }))])) };
    } catch { return { etat: "erreur" }; }
  }

  /* ---------- État ---------- */
  let E = null, choix = { jour: null, tri: "proche", plage: 48, aide: false };
  async function charger(force) {
    $("#recharger").disabled = true; if (!E) $("#sorties").textContent = "Chargement des prévisions…";
    const [h, r, g, b] = await Promise.all([modele("hrdps", force), modele("rdps", force), modele("gdps", force), bulletin()]);
    const M = { hrdps: h, rdps: r, gdps: g }, auj = local(new Date()), jours = Array.from({ length: 7 }, (_, i) => L.dateDecalee(auj.jour, i));
    const zones = C.zones.map((z, i) => {
      const prend = k => L.fusion(Object.fromEntries(L.MODELES.filter(m => M[m].pts).map(m => [m, M[m].pts[2 * i + k]])));
      const S = prend(0), B = prend(1);
      return { ...z, S, B, J: jours.map(j => L.jour(j, S, B, C)), P: L.recents(S, B, auj.jour, auj.h, C), bul: b.geom ? L.dansPolygone(z.sommet[0], z.sommet[1], b.geom) : null };
    });
    E = { M, b, auj, jours, zones };
    if (!jours.includes(choix.jour)) choix.jour = jours[auj.h >= C.heureFin ? 1 : 0];
    $("#recharger").disabled = false; afficher();
  }

  /* ---------- Morceaux ---------- */
  const puces = d => d.map(f => `<span class="puce ${f.niveau}" title="${esc(f.txt)}">${esc(f.nom)}<span hidden> ${f.niveau}</span></span>`).join("");
  const temp = r => nb(r.tMin) === nb(r.tMax) ? nb(r.tMax) + "°" : `${nb(r.tMin)} à ${nb(r.tMax)}°`;
  const neige = r => `n${L.palier(r.neige, C)}`;
  /* Pluie : une décimale sous 10 mm, pour ne pas cacher une petite pluie ; colorée dès le seuil jaune. */
  const mm = v => !ok(v) ? "–" : v < 0.05 ? "0" : v < 9.95 ? nb(v, 1) : nb(v);
  const mouille = v => ok(v) && v >= C.seuils.pluie.jaune ? "pl" : "sec";
  const caseJour = (x, date, tend) => `<div><div class="neige ${x.complet ? neige(x) : ""} ${tend ? "tend" : ""}"><small>${date}</small>${x.complet ? nb(x.neige) + "<small>cm</small>" : "–"}</div><div class="mm ${mouille(x.pluie)}">${x.complet ? mm(x.pluie) + " mm" : "–"}</div></div>`;
  const tombee = p => p.complet ? `7 j : <strong>${nb(p.neige)} cm</strong>, pluie <strong class="${mouille(p.pluie)}">${mm(p.pluie)} mm</strong>${p.degelSommet ? `, dégel ${p.degelSommet}&nbsp;h` : ""}` : "7 derniers jours non disponibles";
  const nomsModeles = r => r.modeles.map(m => m.toUpperCase()).join(" + ");
  const etatBul = z => z.bul === false ? "Aucun bulletin pour ce secteur – évaluez le terrain vous-même" : z.bul === null ? "Couverture du bulletin non vérifiée – consultez Avalanche Québec" : "";
  const courtBul = z => z.bul === false ? "Aucun bulletin" : z.bul === null ? "Bulletin non vérifié" : "";
  function blocBulletin(j) {
    const b = E.b, src = `<a href="${lien(b.url || C.liens.bulletin)}">Bulletin complet</a>`;
    let c;
    if (b.etat === "erreur" || b.etat === "absent") c = `<p>Le bulletin n'a pas pu être chargé. <a href="${lien(C.liens.bulletin)}">Le consulter sur le site d'Avalanche Québec</a></p>`;
    else if (b.etat === "expire") c = `<p>Le dernier bulletin est expiré depuis ${esc(heureDe(b.fin))}. ${src}</p>`;
    else {
      const q = (b.jours[j] || []).reduce((a, x) => { const d = a[a.length - 1]; if (d && d.txt === x.txt) d.nom += " et " + x.nom.toLowerCase(); else a.push({ ...x }); return a; }, []); // bandes voisines de même cote
      c = (q.length ? `<div class="cotes">${q.map(x => `<span style="--c:${COULEURS[x.v] || "#9aa8ae"}">${esc(x.nom)} : <strong>${esc(x.txt)}</strong></span>`).join("")}</div>` : "<p>Pas encore de cote pour ce jour.</p>") + `<p class="emis">Émis ${esc(heureDe(b.emis))}. ${src}</p>`;
    }
    return `<div class="bulletin"><h3>Avalanche Québec, Chic-Chocs, ${esc(nomJour(j, { weekday: "short", day: "numeric" }))}</h3>${c}</div>`;
  }
  const sortie = m => { const x = E.M[m]; return m.toUpperCase() + " " + (x.vide ? "indisponible" : x.sortie ? esc(heureDe(x.sortie)) : "heure inconnue"); };
  function aide() {
    const s = C.seuils, n = C.neige || [5, 15, 30];
    return `<details class="aide" ${choix.aide ? "open" : ""}><summary>Comment lire</summary><div>
      <p class="cle">Neige nouvelle : <span class="n1">${n[0]} cm et +</span> <span class="n2">${n[1]} cm et +</span> <span class="n3">${n[2]} cm et +</span></p>
      <p><strong>Neige</strong> : au sommet, 24 h jusqu'à ${C.heureFin} h. <strong>Vent, rafales et température</strong> : au sommet, de ${C.heureDebut} h à ${C.heureFin} h.</p>
      <p><strong>Pluie</strong> : en mm, même période que la neige, au point le plus arrosé entre la base et le sommet. En orange dès ${nb(s.pluie.jaune, 1)} mm.</p>
      <p><strong>7 j</strong>, ce qui est tombé : aujourd'hui et les 6 jours d'avant, selon le modèle, sans tassement ni fonte. Les heures de dégel sont celles au sommet.</p>
      <p><strong>Drapeaux</strong> (jaune / rouge) : vent ${s.vent.jaune} / ${s.vent.rouge} km/h, rafales ${s.rafales.jaune} / ${s.rafales.rouge} km/h, pluie ${nb(s.pluie.jaune, 1)} / ${nb(s.pluie.rouge)} mm, ressenti ${nb(s.ressenti.jaune)} / ${nb(s.ressenti.rouge)}, dégel à la base / au sommet, neige + vent dès ${s.neigeVent.neige} cm et ${s.neigeVent.vent} km/h.</p>
      <p><strong>Tendance</strong> (contour pointillé) : modèle GDPS, trop grossier pour décider.</p>
      <p><strong>Sorties des modèles</strong> : ${L.MODELES.map(sortie).join(", ")}.</p></div></details>`;
  }
  function alertes() {
    const a = [], M = E.M;
    for (const m of L.MODELES) {
      const x = M[m], N = m.toUpperCase();
      if (x.vide) { a.push(m === "hrdps" ? (M.rdps.pts ? "HRDPS indisponible : le RDPS, moins précis, est affiché à sa place." : "HRDPS indisponible.") : N + " indisponible : certains jours manquent ou viennent d'un autre modèle."); continue; }
      const vieux = (Date.now() - (x.sortie || x.pris)) / 36e5 > C.perime[m];
      if (vieux) a.push(`Données périmées : la sortie ${N} date de ${heureDe(x.sortie || x.pris)}.`);
      else if (x.echec) a.push(`${N} : mise à jour impossible, données téléchargées ${heureDe(x.pris)}.`);
    }
    $("#alertes").innerHTML = a.map(t => `<p class="alerte">${esc(t)}</p>`).join("");
    $("#sorties").innerHTML = L.MODELES.map((m, i) => `<span${i ? ' class="grand"' : ""}>${i ? " · " : ""}${sortie(m)}</span>`).join("");
  }

  /* ---------- Accueil ---------- */
  function accueil() {
    const i = E.jours.indexOf(choix.jour);
    const zs = [...E.zones]; if (choix.tri === "neige") zs.sort((a, b) => (b.J[i].neige ?? -1) - (a.J[i].neige ?? -1));
    if (choix.tri === "tombee") zs.sort((a, b) => (b.P.neige ?? -1) - (a.P.neige ?? -1));
    const onglets = E.jours.map((j, k) => {
      const t = E.zones.some(z => z.J[k].tendance), n = E.zones.filter(z => z.J[k].drapeaux.some(f => f.niveau === "rouge")).length;
      const top = E.zones.map(z => z.J[k]).filter(r => r.complet).reduce((a, r) => r.neige > (a.neige ?? -1) ? r : a, {}), eau = Math.max(-1, ...E.zones.map(z => z.J[k].pluie ?? -1));
      return `<button class="onglet ${t ? "tendance" : ""}" role="tab" aria-selected="${j === choix.jour}" data-jour="${j}">${k ? esc(nomJour(j, { weekday: "short" })) : "auj."}<b>${+j.slice(8)}</b>${top.complet ? `<em class="${neige(top)}" aria-label="jusqu'à ${nb(top.neige)} cm de neige">${nb(top.neige)}<small>cm</small></em><span class="mm ${mouille(eau)}" aria-label="jusqu'à ${mm(eau)} mm de pluie">${mm(eau)}<small>mm</small></span>` : ""}<i>${t ? "tend." : n ? `<span aria-label="${n} zones avec drapeau rouge">▲ ${n}</span>` : ""}</i></button>`;
    }).join("");
    const lignes = zs.map(z => {
      const r = z.J[i];
      return `<li class="ligne ${r.tendance ? "pale" : ""}"><a href="#zone-${z.id}"><h3>${esc(z.nom)}<small>${z.base[2]}–${z.sommet[2]} m</small></h3>` +
        (r.complet ? `<div class="val neige ${neige(r)}">${nb(r.neige)} cm<small>neige 24 h</small></div><div class="val"><span class="${mouille(r.pluie)}">${mm(r.pluie)} mm</span><small>pluie 24 h</small></div><div class="val">${nb(r.vent)} / ${nb(r.rafales)}<small>vent / raf. km/h</small></div><div class="val">${temp(r)}<small>au sommet</small></div>${r.drapeaux.length ? `<div class="puces">${puces(r.drapeaux)}</div>` : ""}` : `<div class="puces">Données non disponibles pour ce jour</div>`) +
        `<div class="infos"><span>${tombee(z.P)}</span>${r.complet && !r.drapeaux.length ? "<span>Aucun seuil dépassé</span>" : ""}${courtBul(z) ? `<span class="sansbulletin">${courtBul(z)}</span>` : ""}</div></a></li>`;
    }).join("");
    const grille = `<table class="grille"><thead><tr><th>Zone</th>${E.jours.map((j, k) => { const x = E.zones[0].J[k]; return `<th><button class="jour" data-jour="${j}" aria-pressed="${j === choix.jour}">${esc(nomJour(j, { weekday: "long", day: "numeric" }))}</button><small>${x.complet ? nomsModeles(x) + (x.tendance ? ", tendance" : "") : "–"}</small></th>`; }).join("")}</tr></thead><tbody>` +
      zs.map(z => `<tr><th scope="row" class="zone"><a href="#zone-${z.id}">${esc(z.nom)}</a><small>${z.base[2]}–${z.sommet[2]} m</small><div class="tombee">${tombee(z.P)}</div>${courtBul(z) ? `<small>${courtBul(z)}</small>` : ""}</th>` + z.J.map(r => `<td class="${r.tendance ? "pale" : ""}">` + (r.complet ? `<div class="neige ${neige(r)}"><small>Neige</small> ${nb(r.neige)} cm</div><dl class="chiffres"><dt>Pluie</dt><dd class="${mouille(r.pluie)}">${mm(r.pluie)} mm</dd><dt>Vent</dt><dd>${nb(r.vent)} km/h</dd><dt>Rafales</dt><dd>${nb(r.rafales)} km/h</dd><dt>Temp.</dt><dd>${temp(r)}</dd></dl><div class="puces">${puces(r.drapeaux)}</div>` : "–") + "</td>").join("") + "</tr>").join("") + "</tbody></table>";
    const x = E.zones[0].J[i];
    $("#accueil").innerHTML = `<div class="onglets" role="tablist" aria-label="Jour">${onglets}</div>
      <div class="barre"><h2 class="jourseul">${esc(nomJour(choix.jour, { weekday: "long", day: "numeric", month: "long" }))}</h2>
      <div class="tri" role="group" aria-label="Trier les zones"><button data-tri="proche" aria-pressed="${choix.tri === "proche"}">Plus proche</button><button data-tri="neige" aria-pressed="${choix.tri === "neige"}">Neige prévue</button><button data-tri="tombee" aria-pressed="${choix.tri === "tombee"}">Neige tombée</button></div>
      ${x.tendance ? `<p class="jourseul">${esc(nomsModeles(x))} : tendance seulement, modèle trop grossier pour décider.</p>` : ""}</div>
      ${blocBulletin(choix.jour)}${aide()}<ul class="lignes">${lignes}</ul>${grille}`;
    const o = $(".onglets"), a = $('.onglet[aria-selected="true"]');
    if (o.scrollWidth > o.clientWidth && a) o.scrollLeft = a.offsetLeft - (o.clientWidth - a.offsetWidth) / 2;
  }

  /* ---------- Détail ---------- */
  let suivi = null;
  function detail(z) {
    const p = z.sommet, spot = q => `https://spotwx.com/products/grib_index.php?model=hrdps_continental&lat=${q[0]}&lon=${q[1]}&tz=America/Montreal`;
    const k = E.jours.indexOf(choix.jour), r = z.J[k];
    $("#detail").innerHTML = `<a class="retour" href="#">← Toutes les zones</a><h2>${esc(z.nom)}</h2><p class="sous">Base ${z.base[2]} m, sommet ${z.sommet[2]} m</p>
      <div class="liens"><a href="${spot(p)}">SpotWx sommet</a><a href="${spot(z.base)}">SpotWx base</a><a href="${lien(E.b.url && z.bul ? E.b.url : C.liens.bulletin)}">Avalanche Québec</a>${z.acces ? `<a href="${lien(C.liens.acces)}">Vérifier l'accès (caribou, laissez-passer)</a>` : ""}</div>
      ${z.bul ? blocBulletin(choix.jour) : `<div class="bulletin">${esc(etatBul(z))}</div>`}
      <h3>Tombé en 7 jours${z.P.complet ? ` : ${nb(z.P.neige)} cm de neige, ${mm(z.P.pluie)} mm de pluie` : ""}</h3><p class="sous">Selon le modèle. Neige au sommet, sans tassement ni fonte. Ce n'est pas l'épaisseur au sol.${z.P.degelSommet ? ` Dégel au sommet pendant ${z.P.degelSommet} h.` : ""}</p>
      <div class="semaine">${z.P.jours.map(x => caseJour(x, deuxLignes(x.date, x.auj))).join("")}</div>
      <h3>Neige et pluie prévues par jour</h3><p class="sous">Neige au sommet ; pluie au point le plus arrosé, base ou sommet.</p><div class="semaine">${z.J.map(x => caseJour(x, deuxLignes(x.date), x.tendance)).join("")}</div>
      <h3>Drapeaux, ${esc(nomJour(choix.jour, { weekday: "long", day: "numeric" }))}</h3><div class="${r.tendance ? "pale" : ""}">${r.complet ? r.drapeaux.map(f => `<p style="margin:4px 0"><span class="puce ${f.niveau}">${esc(f.nom)}</span> ${esc(f.txt)}</p>`).join("") || "<p>Aucun seuil dépassé.</p>" : "<p>Données non disponibles.</p>"}</div>
      <div class="barre" style="margin-top:22px"><h2 style="margin:0;font-size:23px">Heure par heure</h2><div class="tri" role="group" aria-label="Durée"><button data-plage="48" aria-pressed="${choix.plage === 48}">48 h</button><button data-plage="168" aria-pressed="${choix.plage === 168}">7 jours</button></div></div>
      <div class="lecture" aria-live="off"></div><div class="graphiques"></div>
      <details><summary>Voir les chiffres en tableau</summary><div class="defile" id="tableau"></div></details>
      <h3>Température brute et corrigée</h3><p class="sous">Le modèle lisse le relief. La température est corrigée pour l'altitude réelle ; le vent ne l'est pas et peut être sous-estimé sur les crêtes.</p><div id="brut" class="defile"><p>Chargement…</p></div>
      <h3>Les 7 derniers jours en détail</h3><p class="sous">Calculés par le modèle HRDPS, pas mesurés sur le terrain. Aujourd'hui compte jusqu'à ${E.auj.h} h.</p><div class="defile">${passe(z)}</div>`;
    graphiques(z); brut(z);
  }
  function passe(z) {
    const n = C.seuils.neigeVent.vent, c = x => `<td>${nb(x.neige)}</td><td>${nb(x.pluie, 1)}</td><td>${x.vent}&nbsp;h</td><td>${x.degelBase}&nbsp;h</td><td>${x.degelSommet}&nbsp;h</td>`;
    return `<table class="table"><thead><tr><th>Jour</th><th>Neige cm</th><th>Pluie mm</th><th>Vent ≥ ${n}</th><th>Dégel base</th><th>Dégel sommet</th></tr></thead><tbody>${z.P.jours.map(x => `<tr><td>${x.auj ? "auj. " + +x.date.slice(8) : esc(nomJour(x.date, { weekday: "short", day: "numeric" }))}</td>${x.complet ? c(x) : '<td colspan="5">non disponible</td>'}</tr>`).join("")}</tbody>${z.P.complet ? `<tfoot><tr><td>Total</td>${c(z.P)}</tr></tfoot>` : ""}</table>`;
  }
  async function brut(z) {
    const t = `${E.auj.jour}T${String(E.auj.h).padStart(2, "0")}:00`, q = [["Sommet", z.sommet, z.S], ["Base", z.base, z.B]];
    let h;
    try {
      const d = await json(`https://api.open-meteo.com/v1/forecast?latitude=${z.sommet[0]},${z.base[0]}&longitude=${z.sommet[1]},${z.base[1]}&elevation=nan,nan&hourly=temperature_2m&models=gem_hrdps_continental&forecast_days=2&timezone=${encodeURIComponent(TZ)}`);
      h = `<table class="table"><thead><tr><th>HRDPS à ${E.auj.h} h</th><th>Altitude réelle</th><th>Altitude du modèle</th><th>Brute</th><th>Corrigée</th></tr></thead><tbody>${q.map(([n, p, S], i) => { const k = d[i].hourly.time.indexOf(t), o = S[t]; return `<tr><td>${n}</td><td>${p[2]} m</td><td>${nb(d[i].elevation)} m</td><td>${nb(d[i].hourly.temperature_2m[k], 1)}°</td><td>${o && o.m === "hrdps" ? nb(o.temperature_2m, 1) + "°" : "–"}</td></tr>`; }).join("")}</tbody></table>`;
    } catch { h = "<p>La valeur brute n'a pas pu être chargée.</p>"; }
    if ($("#brut") && location.hash === "#zone-" + z.id) $("#brut").innerHTML = h;
  }
  function graphiques(z) {
    const debut = `${E.auj.jour}T${String(E.auj.h).padStart(2, "0")}:00`;
    const T = [...new Set([...Object.keys(z.S), ...Object.keys(z.B)])].filter(t => t >= debut).sort().slice(0, choix.plage), S = T.map(t => z.S[t]), B = T.map(t => z.B[t]), n = T.length;
    const boite = $(".graphiques"), lect = $(".lecture"); if (!n) { lect.textContent = "Données non disponibles."; return; }
    const cn = L.cumul(S.map(o => o && L.neigeCm(o, C))), cp = L.cumul(B.map(o => o && L.pluieMm(o)));
    const depuis = `${esc(nomJour(T[0].slice(0, 10), { weekday: "short", day: "numeric" }))}, ${+T[0].slice(11, 13)} h`;
    const defs = [
      { nom: "Température (°C)", s: [["Sommet", "--s1", S.map(o => o && o.temperature_2m)], ["Base", "--s2", B.map(o => o && o.temperature_2m)]], zero: 1 },
      { nom: "Vent au sommet (km/h)", s: [["Soutenu", "--s1", S.map(o => o && o.wind_speed_10m)], ["Rafales", "--s2", S.map(o => o && o.wind_gusts_10m)]], min: 0, fleches: 1 },
      { nom: "Précipitations par heure (neige cm, pluie mm)", s: [["Neige au sommet", "--s1", S.map(o => o && L.neigeCm(o, C))], ["Pluie à la base", "--s2", B.map(o => o && L.pluieMm(o))]], min: 0, barres: 1, plancher: 2 },
      { nom: `Accumulation depuis ${depuis} (neige cm, pluie mm)`, s: [["Neige au sommet", "--s1", cn, "cm"], ["Pluie à la base", "--s2", cp, "mm"]], min: 0, plancher: 5, fin: 1 },
      { nom: "Nuages au sommet (%)", s: [["Nuages", "--s1", S.map(o => o && o.cloud_cover)]], min: 0, max: 100, aire: 1 }
    ];
    boite.innerHTML = defs.map((d, i) => `<div class="graphe"><h4>${d.nom}</h4>${d.s.length > 1 ? `<div class="legende">${d.s.map(x => `<span><i style="background:var(${x[1]})"></i>${x[0]}${d.fin ? ` : <strong>${ok(x[2][n - 1]) ? nb(x[2][n - 1], x[2][n - 1] < 10 ? 1 : 0) + " " + x[3] : "–"}</strong>` : ""}</span>`).join("")}${d.fleches ? "<span>Flèches : où va le vent</span>" : ""}</div>` : ""}<svg data-g="${i}" role="img" aria-label="${d.nom}, chiffres dans le tableau plus bas"></svg></div>`).join("");
    const G = 34, D = 8, H = 164, bas = 128;
    const lire = i => { const o = S[i], b = B[i]; lect.innerHTML = `<strong>${esc(nomJour(T[i].slice(0, 10), { weekday: "long", day: "numeric" }))}, ${+T[i].slice(11, 13)} h</strong> (${o ? o.m.toUpperCase() : "–"})<br>` + (o ? `Sommet ${nb(o.temperature_2m)}°, base ${nb(b && b.temperature_2m)}°. Vent ${esc(L.cardinal(o.wind_direction_10m))} ${nb(o.wind_speed_10m)}, rafales ${nb(o.wind_gusts_10m)} km/h. Neige ${nb(L.neigeCm(o, C), 1)} cm, pluie ${nb(b && L.pluieMm(b), 1)} mm.<br>Accumulé : neige ${nb(cn[i], 1)} cm, pluie ${nb(cp[i], 1)} mm.` : ""); };
    function tracer() {
      boite.querySelectorAll("svg").forEach(svg => {
        const d = defs[+svg.dataset.g], W = svg.clientWidth || 340, v = d.s.flatMap(x => x[2]).filter(ok);
        let lo = d.min ?? Math.floor((Math.min(...v, 0) - 1) / 5) * 5, hi = d.max ?? Math.max(d.plancher || 0, Math.ceil((Math.max(...v, d.zero ? 0 : d.fin ? 0 : 10 * !d.barres) + .01) / (d.barres ? 1 : 5)) * (d.barres ? 1 : 5)); if (hi <= lo) hi = lo + 5;
        const haut = d.fleches ? 24 : 8, X = i => G + (n > 1 ? i / (n - 1) : 0) * (W - G - D), Y = y => bas - (y - lo) / (hi - lo) * (bas - haut); let s = "";
        T.forEach((t, i) => { if (S[i] && S[i].m === "gdps" && (!i || !S[i - 1] || S[i - 1].m !== "gdps")) s += `<rect x="${X(i)}" y="${haut}" width="${W - D - X(i)}" height="${bas - haut}" fill="var(--bande)"/>${d.fleches ? "" : `<text x="${X(i) + 4}" y="${haut + 13}">tendance</text>`}`; });
        for (const y of [lo, (lo + hi) / 2, hi]) s += `<line x1="${G}" x2="${W - D}" y1="${Y(y)}" y2="${Y(y)}" stroke="var(--trait)"/><text x="${G - 5}" y="${Y(y) + 4}" text-anchor="end">${nb(y, y % 1 ? 1 : 0)}</text>`;
        if (d.zero && lo < 0 && hi > 0) s += `<line x1="${G}" x2="${W - D}" y1="${Y(0)}" y2="${Y(0)}" stroke="var(--encre)" stroke-dasharray="3 3"/>`;
        T.forEach((t, i) => { const h = +t.slice(11, 13); if (h === 0) s += `<line x1="${X(i)}" x2="${X(i)}" y1="${haut}" y2="${bas}" stroke="var(--trait)"/>`; if (h === 12 && X(i) > G + 14 && X(i) < W - 18) s += `<text x="${X(i)}" y="${H - 20}" text-anchor="middle">${n > 60 ? `${esc(nomJour(t.slice(0, 10), { weekday: "short" }))}<tspan x="${X(i)}" dy="14">${+t.slice(8, 10)}</tspan>` : esc(nomJour(t.slice(0, 10), { weekday: "short", day: "numeric" })) + ", midi"}</text>`; });
        d.s.forEach(([, c, a], q) => {
          if (d.barres) { const w = Math.max(1, (W - G - D) / n / 2 - .6); a.forEach((y, i) => { if (y > 0.005) s += `<rect x="${X(i) + (q ? .3 : -w - .3)}" y="${Y(y)}" width="${w}" height="${bas - Y(y)}" fill="var(${c})"/>`; }); return; }
          let p = "", on = false; a.forEach((y, i) => { if (!ok(y)) { on = false; return; } p += (on ? "L" : "M") + X(i).toFixed(1) + " " + Y(y).toFixed(1); on = true; });
          if (d.aire && a.every(ok)) s += `<path d="${p}L${X(n - 1)} ${bas}L${X(0)} ${bas}Z" fill="var(${c})" opacity=".18"/>`;
          s += `<path d="${p}" fill="none" stroke="var(${c})" stroke-width="2" stroke-linejoin="round"/>`;
        });
        if (d.fleches) { const pas = Math.ceil(n / Math.floor((W - G) / 28)); for (let i = 0; i < n; i += pas) if (S[i] && ok(S[i].wind_direction_10m)) s += `<path d="M0 7V-6M-4 -2 0 -7 4 -2" transform="translate(${X(i)} 11) rotate(${S[i].wind_direction_10m + 180})" fill="none" stroke="var(--encre)" stroke-width="1.6"/>`; }
        svg.innerHTML = s + `<line class="curseur" y1="${haut}" y2="${bas}" stroke="var(--encre)" visibility="hidden"/>`; svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
        svg.onpointermove = svg.onpointerdown = e => { const b = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - b.left - G) / (b.width - G - D) * (n - 1)))); boite.querySelectorAll(".curseur").forEach(l => { l.setAttribute("x1", X(i)); l.setAttribute("x2", X(i)); l.setAttribute("visibility", "visible"); }); lire(i); };
      });
    }
    lire(0); if (suivi) suivi.disconnect(); suivi = new ResizeObserver(tracer); suivi.observe(boite);
    $("#tableau").innerHTML = `<table class="table"><thead><tr><th>Heure</th><th>Sommet °C</th><th>Base °C</th><th>Vent</th><th>Rafales</th><th>Dir.</th><th>Neige cm</th><th>Pluie mm</th><th>Neige accum.</th><th>Pluie accum.</th><th>Nuages %</th><th>Modèle</th></tr></thead><tbody>${T.map((t, i) => { const o = S[i], b = B[i]; return `<tr><td>${esc(nomJour(t.slice(0, 10), { weekday: "short", day: "numeric" }))}, ${+t.slice(11, 13)} h</td>` + (o ? `<td>${nb(o.temperature_2m, 1)}</td><td>${nb(b && b.temperature_2m, 1)}</td><td>${nb(o.wind_speed_10m)}</td><td>${nb(o.wind_gusts_10m)}</td><td>${L.cardinal(o.wind_direction_10m)}</td><td>${nb(L.neigeCm(o, C), 1)}</td><td>${nb(b && L.pluieMm(b), 1)}</td><td>${nb(cn[i], 1)}</td><td>${nb(cp[i], 1)}</td><td>${nb(o.cloud_cover)}</td><td>${o.m.toUpperCase()}</td>` : '<td colspan="11">–</td>') + "</tr>"; }).join("")}</tbody></table>`;
  }

  /* ---------- Navigation ---------- */
  function afficher() {
    if (!E) return; alertes();
    const z = E.zones.find(x => "#zone-" + x.id === location.hash);
    $("#accueil").hidden = !!z; $("#detail").hidden = !z; document.title = (z ? z.nom + " – " : "") + "Météo ski Gaspésie";
    if (z) detail(z); else accueil();
  }
  addEventListener("hashchange", () => { afficher(); scrollTo(0, 0); });
  document.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.jour) choix.jour = b.dataset.jour; else if (b.dataset.tri) choix.tri = b.dataset.tri; else if (b.dataset.plage) choix.plage = +b.dataset.plage; else if (b.id === "recharger") { charger(true); return; } else return;
    const y = scrollY; afficher(); scrollTo(0, y);
    const cle = Object.keys(b.dataset)[0]; const f = [...document.querySelectorAll(`[data-${cle}="${b.dataset[cle]}"]`)].find(x => x.offsetParent); if (f) f.focus({ preventScroll: true });
  });
  document.addEventListener("toggle", e => { if (e.target.matches && e.target.matches(".aide")) choix.aide = e.target.open; }, true);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && E && Date.now() - (E.M.hrdps.pris || 0) > C.cacheMinutes * 6e4) charger(); });
  charger();
})();
