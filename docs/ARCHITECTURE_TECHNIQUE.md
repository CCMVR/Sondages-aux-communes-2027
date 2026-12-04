# Architecture Technique (v2 — Catalogue territorial & 3 étapes)

## 1. Stack front-end (100 % statique sur GitHub Pages)
- **HTML5 / CSS3 / JS modulaire** sans étape de build : `index.html`, `css/styles.css`, `js/config.js`, `js/map-data.js`, `js/api.js`, `js/map-ui.js`, `js/app.js`, `js/admin.js`.
- **Librairies CDN** : Tailwind CSS, `@supabase/supabase-js@2`, `Chart.js` v4, `qrcodejs`, `canvas-confetti`.
- **Carte SVG réelle** : contours officiels IGN (`geo.api.gouv.fr`) projetés en `js/map-data.js`.

---

## 2. Modèle de données Supabase (`mandat2027_*`)
Toutes les tables sont préfixées `mandat2027_` et coexistent sans interférence avec `SONDAGE_reponses` et `SONDAGE_idees`.

| Table | Rôle |
| :--- | :--- |
| `mandat2027_elus` | Profils individuels (`commune`, `prenom`, `nom`, `nom_normalise`). |
| `mandat2027_propositions` | Catalogue des propositions (`statut`: `active` \| `fusionnee`, `merged_into_id`, Q1–Q10, `auteur_nom` masqué aux élus). |
| `mandat2027_config` | Configuration singleton `'global'` : `mode_pilotage` (`manuel`\|`dates`), `phase_globale`, `date_debut_phase2`, `date_debut_phase3`, `phase_overrides`, `commission_live_theme`, `commission_live_open`. |
| `mandat2027_commune_codes` | Codes d'accès communaux pour verrouiller l'enregistrement des paniers (Étape 2). |
| `mandat2027_soutiens_p1` | Soutiens individuels « Moi aussi » en Étape 1 (aperçu anti-doublon). |
| `mandat2027_paniers_communes` | Paniers consolidés des 14 communes (rangs `1..3` par `(commune, thematique)`). |
| `mandat2027_votes_commission` | Votes smartphone en direct (`pour` \| `contre` \| `abstention`) en séance de commission (Étape 3). |
| `mandat2027_arbitrages_commission` | Top 3 Commission, voix manuelles éventuelles et champs de la grille d'analyse (page 35). |
| `mandat2027_votes` | Table historique v1 conservée intacte par principe de non-destruction. |

---

## 3. Sécurité RLS & Fonctions RPC `SECURITY DEFINER`
- **RLS activée** sur toutes les tables `mandat2027_*` sans aucune policy `anon` directe : les codes communaux, `auteur_nom` et la confidentialité inter-étapes sont protégés côté serveur.
- **Accès direct Admin** : accordé par RLS uniquement aux comptes authentifiés `admin2@ccmvr.fr` et `admin@ccmvr.fr`.
- **Résolution automatique des phases (`mandat2027_resolve_phase`)** :
  1. Vérifie d'abord s'il existe une dérogation explicite dans `phase_overrides` pour la thématique.
  2. Sinon, en mode `dates`, compare `now()` à `date_debut_phase2` et `date_debut_phase3`.
  3. Sinon, retourne `phase_globale`.
- **Catalogue neutre (`mandat2027_get_territory_catalog`)** : omet volontairement `auteur_nom`, `commune` d'origine et `elu_id` afin de garantir une lecture impartiale en Étapes 1 et 2.
- **Fusion non-destructive (`mandat2027_admin_merge_propositions`)** : réservée aux admins authentifiés ; transfère les soutiens P1, les paniers communaux et les votes commission vers l'idée cible tout en conservant les doublons avec `statut = 'fusionnee'`.
