# Guide de Déploiement — Supabase & GitHub Pages (v4.1)

## 1. Déploiement SQL dans Supabase (`bnloivgpihtsxydjkgyc`)

### Garantie 100 % additive & non-destructive
Le script [`../supabase_mandat2027.sql`](../supabase_mandat2027.sql) peut être exécuté à tout moment :
- Aucun `DROP` de table, aucun `TRUNCATE`.
- Les tables CTG existantes (`SONDAGE_reponses`, `SONDAGE_idees`, `sondage_voter_idee`) ne sont ni lues ni modifiées.
- Les données existantes sont conservées.

### Procédure
1. Ouvrir **Supabase → SQL Editor → New query**.
2. Coller l’intégralité de [`../supabase_mandat2027.sql`](../supabase_mandat2027.sql) et cliquer sur **Run**.
3. Vérifier dans **Table Editor** la présence des 10 tables `mandat2027_*`.

---

## 2. Gestion & rotation des codes d’accès (Étape 2 & Étape 3)
Aucun code d’accès n’est stocké en clair dans le dépôt GitHub public. Lors d’une première installation, des codes aléatoires (`COM-XXXXXX` et `EPCI-XXXXXX`) sont générés côté Supabase via `pgcrypto`.

1. Se connecter à l’Admin (`admin@ccmvr.fr` ou `admin2@ccmvr.fr`) → onglet **Pilotage & Codes**.
2. Avant l’ouverture réelle aux communes/commissions (ou après une journée test), cliquer sur **🔐 Régénérer aléatoirement tous les codes**.
3. Transmettre uniquement à chaque mairie son code communal (Étape 2), et à chaque animateur de commission son code thématique (Étape 3).

---

## 3. Pilotage des 5 étapes
- **Phase 1 (Boîte à idées)** : les élus déposent, modifient ou suppriment leurs propres idées en toute confidentialité.
- **Phase 2 (Conseil municipal)** : l’animateur saisit le code communal et enregistre les voix `Pour` / `Contre` / `Abstention` ; le Top 3 se classe et s’enregistre automatiquement.
- **Phase 3 (Commission EPCI)** : dans **Admin → Séance Commission**, choisir la thématique, projeter le QR Code (`#commission=<thematique>`) et ouvrir le vote smartphone si souhaité ; l’animateur saisit le code commission pour voter à main levée et classer le Top 3 communautaire.
- **Phase 4 (Analyse technicien)** : basculer en **Étape 4 · Analyse technicien** ; les élus voient le Top 3 retenu en lecture seule, et les 2 comptes admins instruisent la grille d’analyse (slide 35) depuis la **Constellation Analyse technicien**, avec repêchage possible des propositions `#4`, `#5`….
- **Phase 5 (Plan de mandat définitif)** : publier en **Étape 5 · Plan de mandat** depuis l’onglet Analyse technicien ou Pilotage & Codes pour débloquer l’onglet **Frise chronologique du mandat** et les avis techniques côté élus.

---

## 4. Journée test & remise à zéro avant production (`admin@ccmvr.fr`)
Dans l’onglet **🧪 Tests & Réinit.** (visible uniquement pour `admin@ccmvr.fr`) :
1. **Injecter le jeu de test** / **Purger uniquement les données de test (`is_test = true`)**.
2. **Réinitialisation totale avant ouverture officielle** : cliquer sur *Réinitialiser toutes les données* et saisir `REINITIALISER`, puis régénérer tous les codes d’accès dans **Pilotage & Codes**.
