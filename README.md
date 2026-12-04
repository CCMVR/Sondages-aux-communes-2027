# Enquête auprès des communes — Plan-guide du mandat 2026–2032 (CCMVR)

Application web interactive destinée aux **élus des 14 communes de la Communauté de Communes Marches du Velay Rochebaron (CCMVR)** pour recenser, consolider et arbitrer les actions du mandat **2026–2032** dans le cadre des commissions (pages 34 à 37 du Plan-guide).

🌐 **Application en ligne (GitHub Pages)** : `https://ccmvr.github.io/Sondages-aux-communes-2027/`  
📦 **Dépôt GitHub** : `https://github.com/CCMVR/Sondages-aux-communes-2027`

---

## Méthode outillée en 3 étapes (catalogue territorial unique)

Pour éviter 504 formulations isolées et supprimer le retraitement manuel des doublons, l'outil structure la démarche en **3 étapes pilotées depuis l'administration** (globalement, par dates automatiques, ou thématique par thématique) :

### Étape 1 — Boîte à idées individuelle (en ligne)
- Sur un même écran fluide, l'élu clique sur sa commune sur la **carte interactive des 14 communes** et s'identifie par Prénom + Nom (normalisation sans accents ni tirets, reprise sans mot de passe).
- Il navigue entre les 12 thématiques en **constellation radiale** ou en **vue liste** et dépose de **0 à 3 propositions** structurées (questions page 37, avec sauvegarde automatique du brouillon).
- **Mode aveugle par défaut** : l'élu ne voit que ses propres dépôts, avec une **suggestion discrète anti-doublon** lors de la saisie de l'intitulé et un **bouton discret** *« Voir les propositions des autres élus en temps réel pour éviter les doublons »* (affichage neutre et anonyme + bouton `👍 Moi aussi`).

### Étape 2 — Consolidation en assemblée communale (panier de 3 idées)
- Les élus de chaque commune consultent le **catalogue unique du territoire** (100 % neutre et anonyme : sans nom d'auteur ni commune d'origine) après éventuel dédoublonnage par les services.
- Ils sélectionnent leur **panier consolidé de 3 idées par thématique** (priorité 1, 2, 3), en pouvant reprendre une bonne idée proposée ailleurs au lieu de la réécrire.
- La validation du panier s'effectue directement sans code d'accès complexe : saisie du nom du rapporteur / élus présents et simple case de confirmation au nom de l'assemblée communale.

### Étape 3 — Arbitrage en commission EPCI (CCMVR)
- L'outil fusionne et compte automatiquement les soutiens des 14 communes (*« Retenue par 8 communes sur 14 »*).
- **Double mode en séance** :
  - **Vote smartphone en direct** des membres de commission (via QR Code dédié `#commission=<thematique>` ou depuis la constellation) : `Pour` / `Contre` / `Abstention` idée par idée.
  - **Mode Vidéoprojecteur / Animateur (Admin)** : classement automatique, suivi temps réel des votes, saisie optionnelle à main levée, désignation du **Top 3 Commission**, remplissage en direct de la **grille d'analyse (page 35)** et impression en **Fiche Action (page 41)**.

---

## Administration (`admin2@ccmvr.fr` & `admin@ccmvr.fr`)
Accessible via le cadenas discret en bas à droite :
- **Pilotage des étapes** : passage en 1 clic entre Étapes 1/2/3, **programmation automatique par dates**, dérogations thématique par thématique.
- **Vue d'ensemble** : indicateurs clés, carte choroplèthe des 14 communes, matrice 14×12.
- **Catalogue & Fusion doublons** : visibilité auteurs/communes, **détection automatique locale des doublons potentiels**, **fusion non-destructive** en 1 clic, édition/suppression, impression Fiche Action.
- **Classement & Paniers** : vue des idées classées par nombre de communes, vue par commune et **saisie/correction d'un panier communal côté Admin** (plan B mairie par mail).
- **Séance Commission** : pilotage live, QR code dédié projetable, plein écran, grille d'analyse slide 35 et **impression du dossier complet Top 3 (livret Fiches Action)**.
- **Analyses & Graphiques** : 8 graphiques Chart.js (volumes, soutiens, projection PPI, coûts, radar comparatif, portée/acteurs, Publics cibles et Types de besoins Q3).
- **Exports Commissions** : CSV Excel FR (`;`, UTF-8 BOM) complets, grille d'analyse Top 3, paniers communaux, matrice 14×12 et livret PDF Top 3.

---

## Mise en service rapide

1. Exécuter [`supabase_mandat2027.sql`](supabase_mandat2027.sql) dans **Supabase → SQL Editor** (100 % additif et non-destructif, préserve intégralement les tables `SONDAGE_*`).
2. Vérifier les comptes `admin2@ccmvr.fr` / `admin@ccmvr.fr` dans **Supabase → Authentication → Users**.
3. Activer **GitHub Pages** sur `main` / `/ (root)`.
4. Consulter [`docs/DEPLOIEMENT_SUPABASE.md`](docs/DEPLOIEMENT_SUPABASE.md).
