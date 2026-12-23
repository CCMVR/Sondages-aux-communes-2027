# Enquête auprès des communes — Plan-guide du mandat 2026–2032 (CCMVR · v5.3)

Application web interactive destinée aux **14 communes de la Communauté de Communes Marches du Velay Rochebaron (CCMVR)**, aux **directeurs de pôle / agents administratifs** et aux **services techniques**, pour recenser, prioriser par adhésion, analyser en faisabilité et restituer les actions du mandat **2026–2032** dans le cadre du Plan-guide.

🌐 **Application en ligne (GitHub Pages)** : `https://ccmvr.github.io/Sondages-aux-communes-2027/`  
📦 **Dépôt GitHub** : `https://github.com/CCMVR/Sondages-aux-communes-2027`

---

## Démarche en 4 étapes (4 phases pilotées depuis l’Administration)

### Étape 1 — Instance municipale (Jusqu’au 15/02 · Mot de passe communal requis)
- Le Maire ou représentant sélectionne sa commune sur la **carte interactive des 14 communes**, saisit le **mot de passe de sa commune** et indique facultativement le **rapporteur / instance** (ex. *Maire, Bureau des adjoints, Commission municipale*).
- Navigation entre les 12 thématiques en **constellation radiale** ou en **vue liste** (les thématiques complétées passent en **vert clair** à toutes les étapes).
- Création, relecture, modification et suppression de **0 à 3 fiches action** par thématique via le formulaire complet à 10 questions en 3 écrans (sans classement ni adhésion).
- Toutes les fiches créées remontent automatiquement en Étape 2.

### Étape 2 — Commission EPCI (Jusqu’au 31/03 · Mot de passe unique requis)
- **Accès par thématique** depuis l’accueil : choix d’une commission dans la **constellation ou la vue liste** → saisie du **mot de passe unique** (communiqué aux directeurs de pôle et agents administratifs) → **page unique dédiée** pour renseigner obligatoirement la **date de la commission** et le **nombre de personnes présentes** → bouton **Continuer** vers les fiches des communes (accès direct possible par QR Code `#commission=<thematique>`).
- Pour chaque fiche action, saisie du **nombre brut d’adhésions** (calcul automatique du **taux d’adhésion en %** avec barre de progression verte : `adhésions / présents × 100 %`) ; une fois validée et classée, la fiche passe en **vert clair**.
- **Classement, sélection automatiques et départage des ex-æquo** : les fiches sont classées par adhésion décroissante et les **0 à 3 premières actions** ayant au moins une adhésion sont sélectionnées automatiquement (flèches `↑`/`↓` disponibles). En cas d’égalité faussant le Top 3 (ex. 4 fiches à 100 %), une **alerte visible** invite à ouvrir la modale **⚖️ Départager et choisir le Top 3** pour sélectionner un Top 3 distinct. Possibilité de **créer** une fiche complémentaire via le formulaire complet à 10 questions et mode plein écran vidéoprojecteur (le regroupement anti-doublon se fait côté Admin).

### Étape 3 — Analyse de faisabilité (Jusqu’au 15/05 · Partenariat techniciens & élus · Admin uniquement)
- **Côté public** : aucune visualisation des fiches tant que l’analyse de faisabilité n’est pas terminée.
- **Côté Administration (`admin@ccmvr.fr` & `admin2@ccmvr.fr`)** : l’onglet **🛠️ Étape 3 · Analyse de faisabilité** propose la **constellation des 12 commissions**. Pour chaque commission, les administrateurs visualisent clairement les montants **Invest.** et **Fonct.** de chaque action et instruisent les actions retenues en partenariat techniciens/élus : **Compétence EPCI**, **Faisabilité financière**, **Échéance** (`2026-2028` / `2029-2030` / `2031-2032`), **Indicateurs validés**, **Volet technique** (*Avis technicien* + *Commentaire technicien*) et **Décision politique finale** (*Avis final élu* + *Commentaire élu*). Au moment de l’enregistrement, chaque fiche se colore automatiquement selon l’avis final élu (**vert** = *Retenue*, **orange** = *Retenue sous réserve*, **rouge** = *Non retenue*). Possibilité de **repêcher une proposition de réserve (#4, #5, #6 et suivantes)** si une action prioritaire est jugée impossible.

### Étape 4 — Plan de mandat définitif (À partir du 15/05 · Accès libre en lecture seule)
- Accessible librement **sans mot de passe** en lecture seule uniquement :
  - **📅 Frise chronologique du mandat (onglet 1 par défaut)** : visualisation dynamique **multi-filtrable par commission et par mot-clé** sur les échéances **`2026-2028`**, **`2029-2030`** et **`2031-2032`**, avec **impression PDF (A4 paysage)**.
  - **🎯 Plan de mandat (Constellation · onglet 2)** : consultation des **0 à 3 axes définitifs** par thématique avec taux d’adhésion en commission, analyse de faisabilité complète et bloc dépliable *« Propositions non retenues à l’analyse de faisabilité (et motifs) »*.

---

## Administration (`admin@ccmvr.fr` & `admin2@ccmvr.fr`)
Accessible via le cadenas discret en bas à droite, avec **9 onglets** :
1. **📊 Synthèse par étape (DGS)** : pilotage synthétique des 4 étapes et encart **📣 Suivi & Relances rapides**.
2. **Pilotage & Codes** : bascule 1 clic Étapes 1/2/3/4, programmation par dates, dérogations par thématique, gestion et **régénération aléatoire en 1 clic** des 14 mots de passe communes et du mot de passe unique des commissions.
3. **Vue d’ensemble** : KPI clés, carte choroplèthe des 14 communes, matrice 14×12.
4. **Catalogue & Fusion** : visibilité rapporteurs/communes, détection locale des doublons, fusion non-destructive, édition/suppression.
5. **Séance Commission** : gestion date/présents, saisie d’adhésion (%), QR Code projetable, plein écran.
6. **🛠️ Étape 3 · Analyse de faisabilité** : constellation des 12 commissions, grille d’analyse, reclassement/repêchage `#4`/`#5`/`#6` et publication en Étape 4.
7. **Analyses & Graphiques** : 8 graphiques Chart.js.
8. **Exports Commissions** : exports CSV Excel FR (`;`, UTF-8 BOM) et livret PDF Fiches Action.
9. **🧪 Tests & Réinit.** *(réservé exclusivement à `admin@ccmvr.fr`)* : injection d’un jeu de test réaliste et asymétrique (0 à 3 fiches par commune × thème, marquées `is_test = true`), purge sélective des données de test et réinitialisation totale sécurisée par saisie de `REINITIALISER`.

---

## Mise en service rapide

1. Exécuter [`supabase_mandat2027.sql`](supabase_mandat2027.sql) dans **Supabase → SQL Editor**.
2. Vérifier les comptes `admin@ccmvr.fr` et `admin2@ccmvr.fr` dans **Supabase → Authentication → Users**.
3. Activer **GitHub Pages** sur `main` / `/ (root)`.
4. Avant ouverture, utiliser **Admin → Pilotage & Codes → Régénérer aléatoirement tous les codes**.
5. Consulter [`docs/DEPLOIEMENT_SUPABASE.md`](docs/DEPLOIEMENT_SUPABASE.md).
