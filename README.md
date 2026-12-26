# Météo ski Gaspésie

Tableau de bord météo pour le ski de randonnée : 12 zones, 7 jours, drapeaux selon des seuils réglables.
**Ce n'est pas un avis de sécurité.** Le site ne calcule aucune cote d'avalanche.

**Site :** https://rsurprenant.github.io/meteo-ski-gaspesie/

Le site se met à jour tout seul une minute ou deux après chaque changement dans la branche `main`.

## Modifier les réglages
Tout est dans `config.js` : zones, altitudes, seuils, heures, liens. Sur GitHub : ouvrir le fichier, cliquer sur le crayon, enregistrer.

## D'où viennent les chiffres
| Jours | Modèle | Maille |
|---|---|---|
| 0 à 48 h | HRDPS | 2,5 km |
| jusqu'à environ 3,5 jours | RDPS | 10 km |
| ensuite, jusqu'au 7e jour | GDPS, tendance seulement | environ 15 km |

- **Température** : corrigée pour l'altitude réelle de la base et du sommet.
- **Vent** : à 10 m, non corrigé. Il peut être sous-estimé sur les crêtes.
- **Neige** : 1 cm par mm d'eau (ratio 10:1), comme SpotWx.
- **Pluie** : le plus élevé des deux points, base ou sommet.
- **Neige en bleu** : trois paliers (5, 15 et 30 cm en 24 h), réglables avec `neige` dans `config.js`. Ce n'est pas une alerte.
- **Neige + vent** : drapeau jaune, vent le plus fort des mêmes 24 h.
- **Neige tombée en 7 jours** : aujourd'hui jusqu'à maintenant et les 6 jours d'avant. Somme de la neige du modèle HRDPS au sommet, sans tassement ni fonte : ce n'est ni une mesure ni l'épaisseur au sol.
- **Bulletin** : cotes officielles d'Avalanche Québec. La couverture de chaque zone est vérifiée avec le contour officiel.
- **Données périmées** : après 12 h pour HRDPS et RDPS, 24 h pour GDPS, qui sort aux 12 h.

Open-Meteo est gratuit pour un usage non commercial.
