# Cahier des Charges — Enquête auprès des communes (Plan-guide 2026–2032 · v4.1)

## 1. Contexte et problématique résolue
Dans le cadre du **Plan-guide du mandat 2026–2032** de la CCMVR (pages 34–37), chaque commune doit présenter **3 propositions par thématique** pour alimenter les commissions EPCI, avant analyse technicien et publication du plan de mandat définitif.

L’application met en œuvre une **démarche cloisonnée en 5 étapes** (5 phases pilotées depuis l’Administration) :
1. **Boîte à idées individuelle (Phase 1)** : chaque élu dépose ses idées structurées de son côté, en toute confidentialité.
2. **Sélection en conseil municipal (Phase 2)** : chaque commune examine uniquement ses propres idées (anonymisées), vote en Pour/Contre/Abstention et voit son Top 3 se classer et s’enregistrer automatiquement.
3. **Arbitrage en commission EPCI (Phase 3)** : chaque commission étudie uniquement les Top 3 remontés par les communes sur sa thématique pour élire son Top 3 communautaire.
4. **Analyse technicien (Phase 4)** : après clôture des votes, les services techniques instruisent la grille d’analyse (slide 35) depuis une vue constellation en Admin (avec possibilité de repêcher les propositions #4, #5…), tandis que les élus voient le Top 3 retenu en lecture seule.
5. **Plan de mandat définitif (Phase 5)** : les élus consultent les 3 axes définitifs par commission (avec avis techniques) ainsi que la frise chronologique dynamique Début / Milieu / Fin de mandat.

---

## 2. Périmètre : 14 communes et 12 thématiques

### 14 communes membres
Bas-en-Basset, Beauzac, Boisset, La Chapelle-d'Aurec, Les Villettes, Malvalette, Monistrol-sur-Loire, Saint-André-de-Chalencon, Saint-Pal-de-Chalencon, Saint-Pal-de-Mons, Sainte-Sigolène, Solignac-sous-Roche, Tiranges, Valprivas.

### 12 thématiques (page 36)
Eau Assainissement, Environnement-Énergie, Enfance jeunesse et solidarité, Sport et culture, Mobilité, Économie, Tourisme, GEMAPI, Bâtiment-Travaux, Déchets, Coopération-mutualisation, Logement-PVD.

---

## 3. Règles métier détaillées par étape

### Pilotage des phases (Administration uniquement)
- **Mode manuel global** : bascule en 1 clic sur Étape 1, 2, 3, 4 ou 5 pour tout le territoire.
- **Mode automatique par dates** : passage automatique aux Phases 2, 3, 4 et 5 aux dates/heures programmées.
- **Dérogation par thématique** : possibilité de forcer individuellement une thématique sur la phase 1, 2, 3, 4 ou 5.

### Étape 1 — Boîte à idées individuelle (Phase 1)
- **Identification fluide et confidentielle** : sélection sur la carte SVG et saisie Prénom + Nom sur le même écran, avec **normalisation sans accents ni tirets**. La liste des élus inscrits n’est jamais exposée publiquement.
- **Navigation** : bascule **Constellation / Vue liste** mémorisée et **brouillon automatique** en `localStorage`.
- **Quota & édition** : **0 à 3 propositions** actives par élu et par thématique, **modifiables et supprimables** par leur auteur tant que la thématique est en Phase 1.
- **Cloisonnement strict** : l’élu ne voit que ses propres propositions.

### Étape 2 — Sélection en conseil municipal (Phase 2)
- **Accès protégé par code communal** : code propre à chaque commune (généré aléatoirement en base et géré dans *Admin → Pilotage & Codes*).
- **Cloisonnement & anonymat** : le conseil municipal ne voit **que les propositions de sa propre commune**, sans nom d’auteur.
- **Vote & enregistrement automatique du Top 3** : saisie des voix `Pour`, `Contre`, `Abstention` (clavier ou boutons `-`/`+`) sur chaque idée ; reclassement dynamique automatique et sauvegarde immédiate du Top 3 en base avec indicateur horodaté (et flèches `↑`/`↓` pour départager les égalités). Création/fusion d’actions en séance et mode plein écran vidéoprojecteur.

### Étape 3 — Arbitrage en commission EPCI (Phase 3)
- **Accès protégé par code commission** : code d’accès animateur par thématique (et QR Code direct `#commission=<theme>`).
- **Périmètre strict** : la commission n’examine **que les idées retenues dans les Top 3 des communes** (plus les actions créées/fusionnées en commission), avec décompte automatique des soutiens communaux.
- **Double mode en séance** : vote smartphone en direct (si ouvert par l’Admin) ou saisie manuelle `Pour` / `Contre` / `Abstention`, création/fusion d’actions, désignation et **réordonnancement du Top 3 communautaire** (rangs 1 à 3).

### Étape 4 — Analyse technicien (Phase 4)
- **Vue Élus (sans code)** : consultation en lecture seule du Top 3 retenu par chaque commission avec bandeau *« Analyse technicien en cours »* (avis techniques masqués).
- **Vue Admin (2 comptes admins)** : onglet **🛠️ Étape 4 · Analyse technicien** avec **Constellation des 12 commissions**, accès au Top 3 (reclassement `↑`/`↓`, retrait, échéance, grille slide 35) et aux **propositions de réserve (#4, #5…)** avec repêchage en 1 clic dans le Top 3.

### Étape 5 — Plan de mandat définitif & Frise chronologique (Phase 5)
- **Accès après identification** : sur l’écran des thématiques, deux onglets permettent aux élus de consulter :
  - **Plan de mandat (Constellation)** : les 3 axes définitifs par commission avec avis technicien complet et encart dépliable des propositions non retenues (avec motifs).
  - **Frise chronologique du mandat** : vue dynamique en 3 colonnes (**Début 2026–2027**, **Milieu 2028–2029**, **Fin 2030–2032**) multi-filtrable par commission et par mot-clé, avec ouverture de la fiche complète au clic et **export/impression PDF A4 paysage**.

---

## 4. Contenu d’une fiche proposition (page 37)
Formulaire guidé en 3 écrans rapides :
1. **La proposition** : Q1 Intitulé (obligatoire, 80 car.), Q2 Contenu concret (obligatoire), Q3 Besoin & publics (obligatoire — *Public cible* + *Type de besoin* avec « Autre (préciser) »), Q4 Communes concernées (obligatoire : Notre commune / Plusieurs communes / Toutes).
2. **Les moyens** : Q5 Coût investissement (obligatoire), Q6 Coût fonctionnement annuel (obligatoire), Q7 Financements possibles (facultatif + suggestions).
3. **La mise en œuvre** : Q8 Acteurs à associer (facultatif, multi-choix + *Précisez*), Q9 Échéance (obligatoire : Début / Milieu / Fin de mandat), Q10 Indicateurs de réussite (facultatif).
