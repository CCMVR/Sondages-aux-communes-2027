# Guide de Déploiement — Supabase & GitHub Pages (v5.3)

## 1. Déploiement SQL dans Supabase (`bnloivgpihtsxydjkgyc`)

### Garantie 100 % additive & non-destructive sur les autres applications
Le script [`../supabase_mandat2027.sql`](../supabase_mandat2027.sql) ne modifie que les tables préfixées `mandat2027_*` :
- Aucun `DROP` de table, aucun `TRUNCATE`.
- Les autres tables du projet (notamment `SONDAGE_reponses`, `SONDAGE_idees`, etc.) ne sont ni lues ni modifiées.

### Procédure
1. Ouvrir **Supabase → SQL Editor → New query**.
2. Coller l’intégralité de [`../supabase_mandat2027.sql`](../supabase_mandat2027.sql) et cliquer sur **Run**.
3. Vérifier dans **Table Editor** la présence des 11 tables `mandat2027_*` (incluant `mandat2027_commission_sessions`).

---

## 2. Gestion & rotation des mots de passe (Étape 1 & Étape 2)
Aucun mot de passe n’est stocké en clair dans le dépôt GitHub public. Lors d’une première installation, des codes aléatoires (`COM-XXXXXX` pour les 14 communes et `EPCI-XXXXXX` pour les commissions) sont générés côté Supabase via `extensions.gen_random_bytes` (`pgcrypto`).

1. Se connecter à l’Admin (`admin@ccmvr.fr` ou `admin2@ccmvr.fr`) → onglet **Pilotage & Codes**.
2. Avant l’ouverture réelle aux communes et commissions (ou après une journée test), cliquer sur **🔐 Régénérer aléatoirement tous les codes**.
3. Transmettre à chaque mairie son **mot de passe communal** (Étape 1 · Instance municipale), et aux directeurs de pôle / agents administratifs le **mot de passe unique Commissions EPCI** (Étape 2).

---

## 3. Pilotage des 4 étapes
- **Étape 1 — Instance municipale (jusqu’au 15/02)** : accès par commune (carte des 14 communes + mot de passe communal + champ facultatif *Rapporteur / Instance*). Création, modification et suppression de **0 à 3 fiches action** par thématique sans classement ni adhésion.
- **Étape 2 — Commission EPCI (jusqu’au 31/03)** : choix du thème dans la constellation/liste → saisie du **mot de passe unique** → **page unique dédiée** pour saisir la **date de la commission** et le **nombre de personnes présentes** → bouton **Continuer** vers les fiches des communes (ou QR Code `#commission=<thematique>` depuis **Admin → Séance Commission**). Saisie du **nombre brut d’adhésions** donnant le **taux d’adhésion (%)** (barre verte) et la sélection automatique des **0 à 3 premières actions**, avec alerte et modale de départage en cas d’ex-æquo sur le Top 3.
- **Étape 3 — Analyse de faisabilité (jusqu’au 15/05)** : partenariat techniciens & élus **réservé exclusivement aux administrateurs** (aucun accès public tant que l’analyse n’est pas terminée). Les 2 comptes admins instruisent la grille d’analyse depuis **🛠️ Étape 3 · Analyse de faisabilité** (Invest. & Fonct. affichés, compétence EPCI, faisabilité financière, avis/commentaire technicien, avis final/commentaire élu avec coloration vert/orange/rouge), avec repêchage possible des actions `#4`, `#5`, `#6` et suivantes.
- **Étape 4 — Plan de mandat définitif (à partir du 15/05)** : publication depuis l’Admin pour ouvrir la **consultation libre sans mot de passe** en lecture seule uniquement (ouverture par défaut sur la frise chronologique **`2026-2028`**, **`2029-2030`**, **`2031-2032`**, avec la constellation + motifs des propositions non retenues en onglet 2).

---

## 4. Journée test & remise à zéro avant production (`admin@ccmvr.fr`)
Dans l’onglet **🧪 Tests & Réinit.** (visible uniquement pour `admin@ccmvr.fr`) :
1. **Injecter le jeu de test** (génère des données réalistes et asymétriques de 0 à 3 fiches par commune × thème sans conflit avec d’éventuelles données réelles ; laisse `mobilite`, `tourisme` et `dechets` vierges en Étape 2 & 3 pour les tests manuels) / **Purger uniquement les données de test (`is_test = true`)**.
2. **Réinitialisation totale avant ouverture officielle** : cliquer sur *Réinitialisation totale...* et saisir `REINITIALISER`, puis régénérer tous les mots de passe dans **Pilotage & Codes**.
