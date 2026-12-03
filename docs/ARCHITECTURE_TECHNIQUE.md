# Architecture Technique

## 1. Stack technique (100 % statique + Supabase)
L'application est conçue pour être hébergée directement sur **GitHub Pages** sans étape de build :
- **Front-end** : HTML5, CSS3 modulaire (`css/styles.css`), JavaScript ES2020+ modulaire sans bundler (`js/`).
- **Librairies CDN** :
  - Tailwind CSS CDN (configuration inline de la palette CCMVR : `#42396B`, `#BDC106`, `#EA8E00`, `#E4093B`, `#FDCB02`).
  - `@supabase/supabase-js@2` (client REST + RPC + Auth avec clé publique `sb_publishable_...`).
  - `Chart.js` v4 (visualisations statistiques Admin).
  - `qrcodejs` (génération dynamique du QR Code sur la page d'accueil et en modal).
  - `canvas-confetti` (micro-célébration à la soumission d'une proposition).
- **Back-end managé** : Supabase (`https://bnloivgpihtsxydjkgyc.supabase.co`).

---

## 2. Schéma de base de données (`mandat2027_*`)
Toutes les tables du projet sont préfixées `mandat2027_` afin de **coexister sans aucune interférence** avec les tables CTG existantes (`SONDAGE_reponses`, `SONDAGE_idees`, `sondage_voter_idee`).

### `public.mandat2027_elus`
Référentiel des élus ayant ouvert une session :
- `id` (`uuid`, PK)
- `commune` (`text`, NOT NULL)
- `prenom` (`text`, NOT NULL)
- `nom` (`text`, NOT NULL)
- `nom_normalise` (`text`, NOT NULL) — clé de déduplication `UNIQUE (commune, nom_normalise)`
- `created_at`, `last_seen_at` (`timestamptz`)

### `public.mandat2027_propositions`
Propositions soumises par les élus (0 à 3 par élu et par thématique) :
- `id` (`uuid`, PK)
- `commune`, `thematique` (`text`, NOT NULL)
- `elu_id` (`uuid`, FK → `mandat2027_elus.id`)
- `auteur_nom` (`text`, NOT NULL — renseigné côté serveur par la RPC, masqué aux autres élus)
- `intitule`, `description`, `besoin_publics` (`text`, NOT NULL)
- `portee_communes` (`text`: `notre_commune` | `plusieurs_communes` | `toutes_communes`)
- `communes_concernees` (`text[]`)
- `cout_investissement`, `cout_fonctionnement` (`text`, NOT NULL)
- `financements` (`text`)
- `acteurs_associer` (`text[]`), `acteurs_autres` (`text`)
- `echeance` (`text`, NOT NULL), `indicateurs` (`text`)
- `created_at` (`timestamptz`)

### `public.mandat2027_votes`
Répartition des points (1 à 10 points max par élu et par thématique) :
- `id` (`uuid`, PK)
- `commune`, `thematique` (`text`, NOT NULL)
- `elu_id` (`uuid`, FK → `mandat2027_elus.id`)
- `proposition_id` (`uuid`, FK → `mandat2027_propositions.id` ON DELETE CASCADE)
- `points` (`integer`, CHECK `1 <= points <= 10`)
- `updated_at` (`timestamptz`)
- Contrainte `UNIQUE (elu_id, proposition_id)`

---

## 3. Sécurité, cloisonnement et anonymat (RLS + RPC)
Pour garantir simultanément :
1. qu'un élu ne puisse **jamais** lire les propositions d'une autre commune,
2. qu'un élu ne puisse **jamais** voir `auteur_nom` des propositions de ses collègues,
3. qu'un élu ne puisse **jamais** modifier/supprimer une proposition ou dépasser ses quotas (3 propositions / 10 points),

la sécurité repose sur **two layers** :
- **RLS activée sur les 3 tables** : aucune policy `SELECT`/`INSERT`/`UPDATE`/`DELETE` n'est accordée au rôle `anon`. Seuls les comptes authentifiés `admin2@ccmvr.fr` et `admin@ccmvr.fr` disposent d'un accès complet direct (`ALL`).
- **Fonctions RPC `SECURITY DEFINER`** exposées à `anon` et `authenticated` :
  - `mandat2027_get_elus_commune(p_commune)`
  - `mandat2027_upsert_elu(p_commune, p_prenom, p_nom)`
  - `mandat2027_get_commune_overview(p_commune, p_elu_id)`
  - `mandat2027_get_theme_data(p_commune, p_thematique, p_elu_id)` — omet volontairement `auteur_nom` et renvoie uniquement un booléen `is_mine`.
  - `mandat2027_get_my_summary(p_commune, p_elu_id)`
  - `mandat2027_add_proposition(...)` — vérifie l'appartenance à la commune et le quota `< 3`, déduit `auteur_nom` côté serveur.
  - `mandat2027_adjust_vote(p_elu_id, p_proposition_id, p_delta)` — vérifie la commune et contrôle transactionnellement le plafond de 10 points sur la thématique.
  - `mandat2027_reset_theme_votes(p_elu_id, p_thematique)`

---

## 4. Carte géographique SVG (`js/map-data.js`)
Les polygones SVG des 14 communes sont extraits des contours officiels `geo.api.gouv.fr` (IGN Admin Express), projetés avec correction de latitude moyenne (`cos(45.29°) ≈ 0.7035`), simplifiés (Douglas-Peucker) et normalisés dans un repère `viewBox="0 0 800 560"`. Le même composant `js/map-ui.js` alimente la carte de sélection côté Élus et la carte choroplèthe analytique côté Admin.
