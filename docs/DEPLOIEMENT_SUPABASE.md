# Guide de Déploiement — Supabase & GitHub Pages (v2)

## 1. Déploiement SQL dans Supabase (`bnloivgpihtsxydjkgyc`)

### Garantie 100 % additive & non-destructive
Le script [`../supabase_mandat2027.sql`](../supabase_mandat2027.sql) peut être exécuté **que vous ayez déjà lancé la version 1 ou non** :
- Aucun `DROP`, aucun `TRUNCATE`.
- Les tables CTG existantes (`SONDAGE_reponses`, `SONDAGE_idees`, `sondage_voter_idee`) ne sont ni lues ni modifiées.
- Les éventuelles propositions déjà enregistrées sur `mandat2027_propositions` sont conservées et reçoivent automatiquement `statut = 'active'`.

### Procédure
1. Ouvrir **Supabase → SQL Editor → New query**.
2. Coller l'intégralité de [`../supabase_mandat2027.sql`](../supabase_mandat2027.sql) et cliquer sur **Run**.
3. Vérifier dans **Table Editor** la présence des tables `mandat2027_config`, `mandat2027_commune_codes`, `mandat2027_soutiens_p1`, `mandat2027_paniers_communes`, `mandat2027_votes_commission`, `mandat2027_arbitrages_commission` (en plus de `mandat2027_elus` et `mandat2027_propositions`).

---

## 2. Validation des paniers communaux (Étape 2)
Pour faciliter la prise en main lors des réunions en mairie, la constitution et l'enregistrement du panier consolidé de 3 idées ne nécessitent aucun code d'accès : il suffit d'indiquer le nom du rapporteur (ou des élus présents) et de cocher la confirmation au nom de l'assemblée communale.

---

## 3. Séances de commission & QR Code en direct (Étape 3)
1. Se connecter à l'Admin (`admin2@ccmvr.fr` ou `admin@ccmvr.fr`).
2. Ouvrir l'onglet **Séance Commission**, choisir la thématique du jour et cliquer sur **Ouvrir le vote smartphone en direct**.
3. Projeter le **QR Code dédié** affiché à l'écran (`https://ccmvr.github.io/Sondages-aux-communes-2027/#commission=<thematique>`) et activer le mode plein écran si souhaité : les membres présents votent depuis leur téléphone et les barres de résultats s'actualisent automatiquement.
