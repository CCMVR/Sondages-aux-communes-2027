# Cahier des Charges — Enquête auprès des communes (Plan-guide 2026–2032, v2)

## 1. Contexte et problématique résolue
Dans le cadre du **Plan-guide du mandat 2026–2032** de la CCMVR (pages 34–37), chaque commune doit présenter **3 propositions par thématique** pour alimenter les commissions au 1er semestre 2027.

Afin d'éviter la saisie de **504 textes libres isolés** (14 communes × 12 thématiques × 3 propositions) nécessitant un lourd retraitement manuel par les services, l'application met en œuvre une **méthode outillée en 3 étapes autour d'un catalogue territorial unique** :
1. **Boîte à idées individuelle** : les élus déposent leurs idées structurées en ligne.
2. **Consolidation en assemblée communale** : chaque commune choisit son panier de 3 idées dans le catalogue commun unique du territoire (fusion des doublons à la source).
3. **Arbitrage en commission EPCI** : classement automatique par nombre de communes soutenant chaque idée, vote en séance et passage dans la grille d'analyse (page 35).

---

## 2. Périmètre : 14 communes et 12 thématiques

### 14 communes membres
Bas-en-Basset, Beauzac, Boisset, La Chapelle-d'Aurec, Les Villettes, Malvalette, Monistrol-sur-Loire, Saint-André-de-Chalencon, Saint-Pal-de-Chalencon, Saint-Pal-de-Mons, Sainte-Sigolène, Solignac-sous-Roche, Tiranges, Valprivas.

### 12 thématiques (page 36)
Eau Assainissement, Environnement-Énergie, Enfance jeunesse et solidarité, Sport et culture, Mobilité, Économie, Tourisme, GEMAPI, Bâtiment-Travaux, Déchets, Coopération-mutualisation, Logement-PVD.

---

## 3. Règles métier détaillées par étape

### Pilotage des étapes (Administration uniquement)
- **Mode manuel global** : bascule en 1 clic sur Étape 1, 2 ou 3 pour tout le territoire.
- **Mode automatique par dates** : passage automatique à l'Étape 2 puis à l'Étape 3 aux dates/heures programmées.
- **Dérogation par thématique** : possibilité de forcer individuellement une thématique en Étape 1, 2 ou 3 selon le calendrier de chaque commission.

### Étape 1 — Boîte à idées individuelle
- **Identification fluide** : sélection sur la carte SVG et panneau d'identification glissant sur le même écran, avec **normalisation sans accents ni tirets** (`Frédéric` = `Frederic`, `Jean-Luc` = `Jean Luc`) pour éviter les doublons de profils.
- **Navigation** : bascule **Constellation / Vue liste** mémorisée et **brouillon automatique** du formulaire 3 étapes en `localStorage`.
- **Quota** : **0 à 3 propositions** actives par élu et par thématique, non modifiables/supprimables par l'élu après envoi.
- **Mode aveugle par défaut + aide anti-doublon** : l'élu ne voit que ses propres idées, avec une **suggestion discrète** si l'intitulé saisi se rapproche d'une idée existante, et un bouton *« Voir les propositions des autres élus en temps réel pour éviter les doublons »*.

### Étape 2 — Consolidation en assemblée communale
- **Catalogue unique neutre et anonyme** : toutes les idées actives du territoire (après fusion éventuelle des doublons par l'Admin) sont affichées **sans mention de l'auteur ni de la commune d'origine**.
- **Consultation et validation simplifiée (sans code)** : tout le monde peut consulter le catalogue ; en assemblée communale, les élus composent directement leur **panier officiel de 3 idées** (rangs 1, 2, 3), renseignent le rapporteur/élus présents et valident via une confirmation simple au nom de l'assemblée communale.

### Étape 3 — Arbitrage en commission EPCI
- **Agrégation automatique** : chaque idée affiche le nombre et la liste des communes qui l'ont retenue dans leur panier (*ex. 8 communes sur 14*).
- **Double mode en séance** :
  - **Vote smartphone en direct** (lorsque l'Admin ouvre la session live sur une thématique, accessible via QR Code `#commission=<theme>` ou depuis la constellation) : vote `Pour` / `Contre` / `Abstention` par idée.
  - **Mode Animateur / Vidéoprojecteur (Admin)** : suivi temps réel des voix smartphones + saisie manuelle optionnelle + désignation du **Top 3 Commission** + remplissage de la **Grille d'analyse (page 35)** (Compétence CCMVR, Enjeux *Éthique / Ambition / Conviction / Exigence*, Cohérence financière, Décision, Indicateurs).
- **Plan B Admin & Livret PDF** : l'Admin peut saisir/corriger le panier d'une commune (retour mairie par mail) et imprimer en 1 clic le **dossier complet Top 3 (Fiches Action slide 41)** d'une commission.

---

## 4. Contenu d'une fiche proposition (page 37)
Formulaire guidé en 3 écrans rapides :
1. **La proposition** : Q1 Intitulé (obligatoire, 80 car.), Q2 Contenu concret (obligatoire), Q3 Besoin & publics (obligatoire — double liste déroulante *Public cible* + *Type de besoin* avec option « Autre (préciser) » en écriture libre et précision facultative), Q4 Communes concernées (obligatoire : Notre commune / Plusieurs communes par pastilles / Toutes).
2. **Les moyens** : Q5 Coût investissement (obligatoire), Q6 Coût fonctionnement annuel (obligatoire), Q7 Financements possibles (facultatif + suggestions).
3. **La mise en œuvre** : Q8 Acteurs à associer (facultatif, multi-choix + *Précisez*), Q9 Échéance (obligatoire : Début / Milieu / Fin de mandat), Q10 Indicateurs de réussite (facultatif).
*(La Q11 « Rang 1 à 3 » est remplacée directement par l'ordre de sélection dans le panier communal à l'Étape 2).*
