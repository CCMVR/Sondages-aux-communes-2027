# Architecture Technique (v4.1 — Cloisonnement strict, 5 étapes & Plan de mandat)

## 1. Stack front-end (100 % statique sur GitHub Pages)
- **HTML5 / CSS3 / JS modulaire** sans étape de build : `index.html`, `css/styles.css`, `js/config.js`, `js/map-data.js`, `js/api.js`, `js/map-ui.js`, `js/app.js`, `js/admin.js` (cache-busting `?v=4.1`).
- **Librairies CDN** : Tailwind CSS, `@supabase/supabase-js@2`, `Chart.js` v4, `qrcodejs`, `canvas-confetti`.
- **Carte SVG réelle** : contours officiels IGN (`geo.api.gouv.fr`) projetés en `js/map-data.js`.

---

## 2. Modèle de données Supabase (`mandat2027_*`)
Toutes les tables sont préfixées `mandat2027_` et coexistent sans interférence avec `SONDAGE_reponses` et `SONDAGE_idees`.

| Table | Rôle |
| :--- | :--- |
| `mandat2027_elus` | Profils individuels (`commune`, `prenom`, `nom`, `nom_normalise`, `is_test`). |
| `mandat2027_propositions` | Propositions (`statut`: `active` \| `fusionnee`, `merged_into_id`, `origine_phase` `1..3`, `voix_commune_assemblee`, `voix_commune_contre`, `voix_commune_abstention`, Q1–Q10, `auteur_nom` masqué aux élus, `is_test`). |
| `mandat2027_config` | Configuration singleton `'global'` : `mode_pilotage` (`manuel`\|`dates`), `phase_globale` (`1..5`), `date_debut_phase2`, `date_debut_phase3`, `date_debut_phase4`, `date_debut_phase5`, `phase_overrides`, `commission_live_theme`, `commission_live_open`. |
| `mandat2027_commune_codes` | Codes d’accès communaux générés aléatoirement (`COM-...`) pour l’Étape 2. |
| `mandat2027_commission_codes` | Codes d’accès par thématique générés aléatoirement (`EPCI-...`) pour l’Étape 3. |
| `mandat2027_paniers_communes` | Paniers consolidés des 14 communes (rangs `1..3` par `(commune, thematique)`, `valide_par`, `is_test`). |
| `mandat2027_votes_commission` | Votes smartphone en direct (`pour` \| `contre` \| `abstention`) en séance de commission (Étape 3). |
| `mandat2027_arbitrages_commission` | Top 3 Commission (`retenue_top3`, `rang_commission`), voix manuelles et grille d’analyse technicien (page 35). |
| `mandat2027_soutiens_p1` | Table historique v2 conservée pour compatibilité de fusion, non exposée aux élus. |
| `mandat2027_votes` | Table historique v1 conservée intacte par principe de non-destruction. |

---

## 3. Sécurité RLS & Fonctions RPC `SECURITY DEFINER`
- **RLS activée** sur les 10 tables `mandat2027_*` sans aucune policy `anon` directe.
- **Accès direct Admin** : accordé par RLS uniquement aux comptes authentifiés `admin@ccmvr.fr` et `admin2@ccmvr.fr` via `(select auth.jwt()) ->> 'email'`.
- **Codes générés aléatoirement** : `supabase_mandat2027.sql` ne contient aucun code en clair (`gen_random_bytes(4)` via `pgcrypto`). Rotation en 1 clic via `mandat2027_admin_rotate_all_codes()`.
- **Résolution des phases (`mandat2027_resolve_phase`)** :
  1. Vérifie `phase_overrides` (`1..5`).
  2. Sinon, en mode `dates`, compare `now()` à `date_debut_phase2..5`.
  3. Sinon, retourne `phase_globale` (`1..5`).
- **RPC révoquées pour `anon`** :
  - `mandat2027_get_elus_commune` (réservée `authenticated`),
  - `mandat2027_get_territory_catalog` (verrouillée et révoquée),
  - `mandat2027_toggle_soutien_p1` (révoquée).
- **Parcours Élus & Animateurs** :
  - **Phase 1** : `mandat2027_upsert_elu`, `mandat2027_get_user_overview`, `mandat2027_get_phase1_mine`, `mandat2027_add_proposition`, `mandat2027_update_my_proposition`, `mandat2027_delete_my_proposition`, `mandat2027_get_my_summary`.
  - **Phase 2 (code commune vérifié)** : `mandat2027_verify_commune_code`, `mandat2027_get_commune_phase2_catalog`, `mandat2027_commune_set_votes`, `mandat2027_commune_set_vote_detail` (recalcul et sauvegarde auto du Top 3), `mandat2027_commune_create_or_merge_action`, `mandat2027_save_commune_basket`.
  - **Phase 3 (code commission vérifié)** : `mandat2027_verify_commission_code`, `mandat2027_get_commission_session`, `mandat2027_cast_commission_vote`, `mandat2027_commission_save_arbitrage`, `mandat2027_commission_reorder_top3`, `mandat2027_commission_create_or_merge_action`.
  - **Phases 4 & 5 (lecture publique sans code)** : `mandat2027_get_commission_public_top3(p_thematique)` (masque les avis techniques en Phase 4 ; révèle les avis + `non_retenues` avec motifs en Phase 5), `mandat2027_get_plan_mandat_definitif()` (agrège toutes les commissions publiées en Phase 5 pour la frise chronologique).
- **Fusions & intégrité des paniers** : `mandat2027_admin_merge_propositions`, `mandat2027_commune_create_or_merge_action` et `mandat2027_commission_create_or_merge_action` appellent `mandat2027_resequence_basket()` pour garantir des rangs contigus (`1..N`).
- **Maintenance exclusive `admin@ccmvr.fr`** : `mandat2027_admin_seed_test_data`, `mandat2027_admin_clear_test_data`, `mandat2027_admin_reset_all_data('REINITIALISER')`.
