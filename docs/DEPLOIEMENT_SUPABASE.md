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

## 2. Codes communaux par défaut (Étape 2)
Lors de la première exécution du script, chaque commune reçoit un code simple modifiable à tout moment depuis l'onglet **Pilotage & Codes** de l'Admin :
- Bas-en-Basset : `BAS-2027`
- Beauzac : `BEAUZAC-2027`
- Boisset : `BOISSET-2027`
- La Chapelle-d'Aurec : `CHAPELLE-2027`
- Les Villettes : `VILLETTES-2027`
- Malvalette : `MALVALETTE-2027`
- Monistrol-sur-Loire : `MONISTROL-2027`
- Saint-André-de-Chalencon : `STANDRE-2027`
- Saint-Pal-de-Chalencon : `STPALCH-2027`
- Saint-Pal-de-Mons : `STPALMONS-2027`
- Sainte-Sigolène : `SIGOLENE-2027`
- Solignac-sous-Roche : `SOLIGNAC-2027`
- Tiranges : `TIRANGES-2027`
- Valprivas : `VALPRIVAS-2027`

---

## 3. Séances de commission & QR Code en direct (Étape 3)
1. Se connecter à l'Admin (`admin2@ccmvr.fr` ou `admin@ccmvr.fr`).
2. Ouvrir l'onglet **Séance Commission**, choisir la thématique du jour et cliquer sur **Ouvrir le vote smartphone en direct**.
3. Projeter le **QR Code dédié** affiché à l'écran (`https://ccmvr.github.io/Sondages-aux-communes-2027/#commission=<thematique>`) et activer le mode plein écran si souhaité : les membres présents votent depuis leur téléphone et les barres de résultats s'actualisent automatiquement.
