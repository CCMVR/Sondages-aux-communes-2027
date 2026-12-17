# Enquête auprès des communes — Plan-guide du mandat 2026–2032 (CCMVR · v4.1)

Application web interactive destinée aux **élus des 14 communes de la Communauté de Communes Marches du Velay Rochebaron (CCMVR)**, aux **animateurs de séances** et aux **services techniques**, pour recenser, consolider, arbitrer, analyser et restituer les actions du mandat **2026–2032** dans le cadre du Plan-guide (pages 34 à 37).

🌐 **Application en ligne (GitHub Pages)** : `https://ccmvr.github.io/Sondages-aux-communes-2027/`  
📦 **Dépôt GitHub** : `https://github.com/CCMVR/Sondages-aux-communes-2027`

---

## Démarche en 5 étapes (5 phases pilotées depuis l’Administration)

### Étape 1 — Boîte à idées individuelle (en ligne · Phase 1)
- L’élu sélectionne sa commune sur la **carte interactive des 14 communes** et s’identifie par Prénom + Nom (normalisation sans accents ni tirets, reprise sans mot de passe).
- **Confidentialité stricte** : la liste des élus déjà inscrits est masquée côté public et chaque élu ne voit **que ses propres propositions**.
- Navigation entre les 12 thématiques en **constellation radiale** ou en **vue liste**, dépôt de **0 à 3 propositions** structurées (questions page 37, sauvegarde automatique du brouillon) avec possibilité de **modifier ou supprimer** ses propres idées tant que la thématique est en Phase 1.

### Étape 2 — Sélection en conseil municipal (Phase 2 · Code communal requis)
- **Cloisonnement communal** : déverrouillée par le **code d’accès communal** (saisi une fois par l’animateur). Chaque conseil municipal ne voit **que les propositions de sa propre commune**, présentées de façon **anonymisée**.
- **Vote Pour / Contre / Abstention & Top 3 automatique** : l’animateur saisit les voix `👍 Pour` / `👎 Contre` / `⚪ Abstention` (au clavier ou via les boutons tactiles `-`/`+`), les idées se **reclassent dynamiquement** et le **Top 3 communal est enregistré automatiquement** à chaque vote avec indicateur visuel *« Sauvegardé à HH:MM ✓ »* (flèches `↑`/`↓` en cas d’égalité, sans bouton « Valider »). Possibilité de **créer ou fusionner** des actions en séance et mode plein écran vidéoprojecteur.

### Étape 3 — Arbitrage en commission EPCI (Phase 3 · Code commission requis)
- **Cloisonnement par commission** : déverrouillée par le **code d’accès de la commission** (ou QR Code dédié `#commission=<thematique>`). Chaque commission n’étudie **que les Top 3 remontés par les 14 communes** sur sa thématique.
- **Double mode en séance** : vote smartphone en direct (si ouvert par l’Admin) ou saisie manuelle des voix à main levée, création/fusion d’actions en séance, désignation et **réordonnancement du Top 3 communautaire** (rangs 1 à 3).

### Étape 4 — Analyse technicien CCMVR (Phase 4)
- **Côté Élus (sans code)** : en cliquant sur une commission, les élus consultent en **lecture seule le Top 3 retenu par la commission** avec un bandeau *« Analyse technicien en cours »* (les avis techniques restent masqués jusqu’à l’Étape 5).
- **Côté Administration (`admin@ccmvr.fr` & `admin2@ccmvr.fr`)** : l’onglet **🛠️ Étape 4 · Analyse technicien** propose une **vue Constellation des 12 commissions** ; au clic sur une commission, les 2 comptes admins accèdent au Top 3 retenu (reclassement `↑`/`↓`, retrait, échéance, grille d’analyse slide 35) ainsi qu’aux **propositions de réserve (#4, #5…)** avec bouton **⬆️ Repêcher dans le Top 3** si un axe initial est hors compétence ou irréalisable.

### Étape 5 — Plan de mandat définitif & Frise chronologique (Phase 5)
- Publiée depuis l’Administration (globalement ou commission par commission), l’Étape 5 donne accès aux élus identifiés à **2 onglets** sur l’écran des thématiques :
  - **🎯 Plan de mandat (Constellation)** : consultation des **3 axes définitifs** par commission enrichis de l’**analyse technicien** complète, avec bloc dépliable *« Propositions non retenues à l’analyse technique (et motifs) »* pour la transparence.
  - **📅 Frise chronologique du mandat** : visualisation dynamique **multi-filtrable par commission et par mot-clé** des actions à mettre en œuvre en **Début (2026–2027)**, **Milieu (2028–2029)** et **Fin de mandat (2030–2032)**, avec **impression PDF (A4 paysage)**.

---

## Administration (`admin@ccmvr.fr` & `admin2@ccmvr.fr`)
Accessible via le cadenas discret en bas à droite, avec **10 onglets** :
1. **📊 Synthèse par étape (DGS)** : pilotage synthétique de l’avancement global (Étapes 1 à 4) et encart **📣 Suivi & Relances rapides** (communes à 0 idée, sans panier, commissions sans Top 3 ou analyse incomplète).
2. **Pilotage & Codes** : bascule 1 clic Étapes 1/2/3/4/5, programmation par dates, dérogations par thématique, consultation/édition et **régénération aléatoire en 1 clic** des 14 codes communes et 12 codes commissions.
3. **Vue d’ensemble** : KPI clés, carte choroplèthe des 14 communes, matrice 14×12.
4. **Catalogue & Fusion** : visibilité auteurs/communes, détection locale des doublons, fusion non-destructive avec réordonnancement automatique des paniers, édition/suppression, suivi des élus.
5. **Classement & Paniers** : classement par soutiens communaux et saisie/correction d’un panier communal côté Admin (plan B mairie par mail).
6. **Séance Commission** : ouverture du vote smartphone en direct, QR Code projetable, plein écran.
7. **🛠️ Étape 4 · Analyse technicien** : constellation des 12 commissions, grille d’analyse (slide 35), reclassement/repêchage `#4`/`#5` et publication en Étape 5.
8. **Analyses & Graphiques** : 8 graphiques Chart.js.
9. **Exports Commissions** : exports CSV Excel FR (`;`, UTF-8 BOM) et livret PDF Top 3.
10. **🧪 Tests & Réinit.** *(réservé exclusivement à `admin@ccmvr.fr`)* : jeu de test (`is_test = true`) et réinitialisation totale sécurisée par saisie de `REINITIALISER`.

---

## Mise en service rapide

1. Exécuter [`supabase_mandat2027.sql`](supabase_mandat2027.sql) dans **Supabase → SQL Editor** (100 % additif et non-destructif).
2. Vérifier les comptes `admin@ccmvr.fr` et `admin2@ccmvr.fr` dans **Supabase → Authentication → Users**.
3. Activer **GitHub Pages** sur `main` / `/ (root)`.
4. Avant ouverture aux élus, utiliser **Admin → Pilotage & Codes → Régénérer aléatoirement tous les codes**.
5. Consulter [`docs/DEPLOIEMENT_SUPABASE.md`](docs/DEPLOIEMENT_SUPABASE.md).
