# Architecture Technique (v5.3 — Démarche en 4 étapes & Adhésion %)

## 1. Stack front-end (100 % statique sur GitHub Pages)
- **HTML5 / CSS3 / JS modulaire** sans étape de build : `index.html`, `css/styles.css`, `js/config.js`, `js/map-data.js`, `js/api.js`, `js/map-ui.js`, `js/app.js`, `js/admin.js` (cache-busting `?v=5.3`).
- **Librairies** : Tailwind CSS précompilé (`css/tailwind.min.css`), `@supabase/supabase-js@2`, `Chart.js` v4, `qrcodejs`, `canvas-confetti`.
- **Carte SVG réelle** : contours officiels IGN (`geo.api.gouv.fr`) projetés en `js/map-data.js`.

---

## 2. Modèle de données Supabase (`mandat2027_*`)
Toutes les tables sont préfixées `mandat2027_` et coexistent sans interférence avec les autres tables du projet.

| Table | Rôle |
| :--- | :--- |
| `mandat2027_propositions` | Fiches action (`statut`: `active` \| `fusionnee`, `merged_into_id`, `origine_phase` `1..2`, Q1–Q10, `auteur_nom` pour le rapporteur/instance, `is_test`). |
| `mandat2027_config` | Configuration singleton `'global'` : `mode_pilotage` (`manuel`\|`dates`), `phase_globale` (`1..4`), `date_debut_phase2..4`, `phase_overrides`, `commission_access_code` (mot de passe unique Étape 2). |
| `mandat2027_commune_codes` | Mots de passe communaux générés aléatoirement (`COM-...`) pour l’Étape 1. |
| `mandat2027_commission_sessions` | Paramètres de séance par thématique (`date_commission`, `nb_presents`, `top3_tie_resolved`, `is_test`). |
| `mandat2027_paniers_communes` | Lien commune × thématique × fiche action pour suivre les communes associées après fusion multi-communes. |
| `mandat2027_arbitrages_commission` | Adhésion brute (`nb_adhesions`), sélection automatique (`retenue_top3`, `rang_commission`) et grille d’analyse de faisabilité (`est_competence`, `coherent_financier`, `avis_technicien`, `commentaire_technicien`, `decision` pour l’avis final élu, `commentaire_elu`, `indicateurs_valides`). |

---

## 3. Sécurité RLS & Fonctions RPC `SECURITY DEFINER`
- **RLS activée** sur toutes les tables `mandat2027_*` sans aucune policy `anon` directe.
- **Accès direct Admin** : accordé par RLS uniquement aux comptes authentifiés `admin@ccmvr.fr` et `admin2@ccmvr.fr` via `(select auth.jwt()) ->> 'email'`.
- **Mot de passe unique Commissions EPCI** : stocké dans `mandat2027_config.commission_access_code` et **jamais exposé** par `mandat2027_get_phases_state()`.
- **Parcours Public** :
  - **Étape 1 (code commune vérifié)** : `mandat2027_verify_commune_code`, `mandat2027_get_commune_overview`, `mandat2027_get_commune_theme_fiches`, `mandat2027_commune_add_fiche`, `mandat2027_commune_update_fiche`, `mandat2027_commune_delete_fiche`.
  - **Étape 2 (code unique vérifié)** : `mandat2027_get_commission_themes_public` (compteurs agrégés avant authentification), `mandat2027_verify_commission_global_code`, `mandat2027_get_commission_overview`, `mandat2027_get_commission_session_v2`, `mandat2027_commission_save_session_meta`, `mandat2027_commission_set_adhesion`, `mandat2027_commission_reorder_top3_v2`, `mandat2027_commission_choose_top3` (arbitrage d’ex-æquo Top 3), `mandat2027_commission_create_or_merge_v2`.
  - **Étape 3** : bloquée côté public (`mandat2027_get_commission_public_top3` refuse toute thématique en phase ≠ 4).
  - **Étape 4 (lecture libre)** : `mandat2027_get_public_plan_overview`, `mandat2027_get_commission_public_top3`, `mandat2027_get_plan_mandat_definitif`.
- **Maintenance exclusive `admin@ccmvr.fr`** : `mandat2027_admin_seed_test_data`, `mandat2027_admin_clear_test_data`, `mandat2027_admin_reset_all_data('REINITIALISER')`.
