/* ============================================================
   RÉGLAGES – le seul fichier à modifier.
   Après un changement, enregistrer puis recharger la page.
   ============================================================ */
window.CONFIG = {

  /* ---------- ZONES ----------
     L'ordre de la liste = l'ordre affiché (du plus proche au plus loin de Gaspé).
     base / sommet : [latitude, longitude, altitude en mètres]
       base   = stationnement, ou point le plus bas du secteur skiable
       sommet = point le plus haut relevé dans le secteur skiable
     acces : true affiche le lien « Vérifier l'accès » (parc et réserve)          */
  zones: [
    { id: "pesaq",       nom: "Mont Pesaq",              base: [48.8932, -64.6004, 16],  sommet: [48.8865, -64.6068, 262] },
    { id: "puddingstone",nom: "Puddingstone",            base: [48.7613, -64.4560, 14],  sommet: [48.7214, -64.4761, 474] },
    { id: "forillon",    nom: "Forillon – Le Portage",   base: [48.8598, -64.3877, 140], sommet: [48.8658, -64.3907, 315] },
    { id: "porphyre",    nom: "Mont Porphyre",           base: [48.9843, -65.5026, 642], sommet: [48.9734, -65.5067, 863] },
    { id: "marsoui",     nom: "Marsoui",                 base: [49.1622, -66.0557, 115], sommet: [49.1480, -66.0690, 530] },
    { id: "laforce",     nom: "Mont Ernest-Laforce",     base: [48.9370, -66.0769, 566], sommet: [48.9250, -66.0889, 762],  acces: true },
    { id: "madeleine",   nom: "Mines Madeleine",         base: [48.9784, -66.0774, 342], sommet: [48.9882, -66.0057, 1082], acces: true },
    { id: "albert",      nom: "Mont Albert",             base: [48.9082, -66.1286, 527], sommet: [48.9248, -66.1768, 991],  acces: true },
    { id: "hogsback",    nom: "Hog's Back",              base: [48.8541, -66.0970, 403], sommet: [48.8541, -66.1075, 789],  acces: true },
    { id: "vallieres",   nom: "Vallières-de-Saint-Réal", base: [48.8034, -66.0388, 486], sommet: [48.8309, -66.0306, 833],  acces: true },
    { id: "lyall",       nom: "Mont Lyall",              base: [48.7919, -66.0651, 505], sommet: [48.7849, -66.0756, 925],  acces: true },
    { id: "stpierre",    nom: "Montagne Saint-Pierre",   base: [48.4358, -67.8587, 365], sommet: [48.4254, -67.8193, 722] }
  ],

  /* ---------- SEUILS DES DRAPEAUX ----------
     Valeurs de départ personnelles, PAS une norme officielle.
     jaune = attention, rouge = important                                        */
  seuils: {
    vent:     { jaune: 30,  rouge: 50 },   // vent soutenu au sommet, km/h
    rafales:  { jaune: 50,  rouge: 80 },   // rafales au sommet, km/h
    pluie:    { jaune: 0.1, rouge: 5 },    // pluie (base ou sommet), mm en 24 h
    degel:    { base: 0,    sommet: 0 },   // jaune si la base dépasse, rouge si le sommet dépasse, °C
    ressenti: { jaune: -28, rouge: -40 },  // refroidissement éolien au sommet
    neigeVent:{ neige: 10,  vent: 30 }     // drapeau « neige + vent » : cm en 24 h ET km/h soutenu
  },

  /* ---------- NEIGE NOUVELLE, EN BLEU ----------
     Trois paliers en cm en 24 h au sommet : bleu léger, bleu franc, bleu intense.
     La neige est mise en valeur, ce n'est pas une alerte. « Neige + vent » en reste une. */
  neige: [5, 15, 30],

  /* ---------- HEURES ----------
     Vent, température et ressenti : de heureDebut à heureFin.
     Neige, pluie et dégel : les 24 h qui se terminent à heureFin.               */
  heureDebut: 7,
  heureFin: 17,

  /* cm de neige par mm d'eau × 10. 10 = même hypothèse que SpotWx (ratio 10:1). */
  ratioNeige: 10,

  /* ---------- FRAÎCHEUR DES DONNÉES ----------
     Bandeau « données périmées » si la sortie du modèle est plus vieille que… (h)
     GDPS n'est calculé qu'aux 12 h, d'où sa limite plus longue.                 */
  perime: { hrdps: 12, rdps: 12, gdps: 24 },
  cacheMinutes: 30,                        // ne pas retélécharger plus souvent

  /* ---------- LIENS ---------- */
  liens: {
    acces: "https://www.sepaq.com/fr/destinations/parcs-nationaux/gaspesie/activites/ski-montagne",
    bulletin: "https://avalanchequebec.ca"
  }
};
