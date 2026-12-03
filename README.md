# Enquête auprès des communes — Plan-guide du mandat 2026–2032 (CCMVR)

Application web interactive destinée aux **élus des 14 communes de la Communauté de Communes Marches du Velay Rochebaron (CCMVR)** pour recenser, partager et prioriser les propositions d'actions du mandat **2026–2032** dans le cadre des travaux des commissions (pages 34 à 37 du Plan-guide du mandat).

🌐 **Application en ligne (GitHub Pages)** : `https://ccmvr.github.io/Sondages-aux-communes-2027/`  
📦 **Dépôt GitHub** : `https://github.com/CCMVR/Sondages-aux-communes-2027`

---

## Principes fonctionnels

### Côté Élus (parcours guidé et collaboratif par commune)
1. **Accueil & QR Code** : page d'accueil épurée aux couleurs de la CCMVR, avec QR code dynamique pour un accès immédiat sur smartphone ou tablette (en séance de conseil municipal ou en commission) et reprise rapide de la dernière session locale.
2. **Carte interactive des 14 communes** : sélection de sa commune directement sur la carte réelle du territoire (données officielles `geo.api.gouv.fr` / IGN) ou via accès rapide.
3. **Sauvegarde individuelle** : identification par Prénom et Nom (sans mot de passe) permettant à chaque élu de retrouver à tout moment ses propositions et la répartition de ses points depuis Supabase.
4. **Constellation des 12 thématiques** : navigation radiale interactive autour du cœur *Plan-guide 2026–2032*, avec indicateur d'avancement personnel et activité de la commune sur chaque thématique.
5. **Nuage collaboratif & capital de 10 points** :
   - **Cloisonnement strict par commune** : chaque élu voit uniquement les propositions formulées par les élus de *sa propre commune*.
   - **Anonymat entre collègues** : le nom de l'auteur n'est jamais affiché aux autres élus (visible uniquement dans le tableau de bord administrateur).
   - **Vote par répartition de 10 points** : dans chaque thématique, l'élu dispose de **10 points** qu'il répartit librement par simples clics (`+1` / `-1`, y compris plusieurs points sur une même proposition, pour ses propres idées comme pour celles de ses collègues).
   - **De 0 à 3 propositions par élu et par thématique** : saisie guidée en 3 étapes rapides reprenant les 11 questions du Plan-guide (page 37). Une proposition soumise ne peut plus être modifiée ou supprimée par l'élu afin de préserver l'équité des votes en cours.

### Côté Administration (`admin2@ccmvr.fr` & `admin@ccmvr.fr`)
Accessible via le cadenas discret en bas à droite de l'écran :
- Authentification sécurisée via **Supabase Auth** et politiques **RLS**.
- **Vue d'ensemble** : indicateurs clés (propositions, élus actifs, communes mobilisées, enveloppe PPI indicative), **carte choroplèthe interactive des 14 communes** et **matrice 14 communes × 12 thématiques**.
- **Top 3 par commune** : classement automatique Or / Argent / Bronze par commune et par thématique à partir des points attribués par les élus, avec détection des ex-æquo.
- **Analyses & Graphiques** : 6 visualisations interactives (Chart.js) — volumes et points par thématique, projection PPI par échéance, coûts d'investissement et de fonctionnement, radar comparatif commune vs moyenne CCMVR, portée territoriale et acteurs à associer.
- **Nuages & Comparateur** : consultation des nuages pondérés par commune et comparaison côte à côte de 2 à 3 communes sur une thématique.
- **Base & Modération** : consultation complète avec nom de l'auteur, édition, suppression, suivi des élus participants et **impression au format Fiche Action (page 41)**.
- **Exports Commissions** : export CSV (UTF-8 BOM, séparateur `;` prêt pour Excel) de l'ensemble des propositions, du Top 3 pré-formaté pour la **grille d'analyse des commissions (page 35)** et de la matrice 14×12.

---

## Structure du projet

```text
.
├── index.html                    # Point d'entrée de l'application (vues Élus + Modals + Admin)
├── logo.png                      # Logo officiel CCMVR
├── supabase_mandat2027.sql       # Script SQL non-destructif (tables mandat2027_*, RLS, RPC)
├── css/
│   └── styles.css                # Charte CCMVR, animations, carte SVG, constellation, nuage, print
├── js/
│   ├── config.js                 # Configuration Supabase, 14 communes, 12 thématiques, référentiel Q1-Q11
│   ├── map-data.js               # Contours SVG normalisés des 14 communes (geo.api.gouv.fr / IGN)
│   ├── api.js                    # Couche d'accès Supabase (RPC sécurisées + Auth/CRUD Admin)
│   ├── map-ui.js                 # Rendu et interactions des cartes SVG (sélection + choroplèthe)
│   ├── app.js                    # Logique du parcours Élu (nuage, 10 points, formulaire 3 étapes)
│   └── admin.js                  # Logique du tableau de bord Admin, graphiques, Top 3 et exports CSV
└── docs/
    ├── CAHIER_DES_CHARGES.md     # Spécifications fonctionnelles issues du Plan-guide (p. 34-37)
    ├── ARCHITECTURE_TECHNIQUE.md # Schéma BDD, sécurité RLS/RPC et architecture front-end
    └── DEPLOIEMENT_SUPABASE.md   # Guide pas-à-pas d'installation SQL dans Supabase
```

---

## Mise en service rapide

1. Exécuter [`supabase_mandat2027.sql`](supabase_mandat2027.sql) dans **Supabase → SQL Editor** (aucune suppression, préserve intégralement les tables `SONDAGE_*` existantes de la CTG).
2. Vérifier la présence des comptes `admin2@ccmvr.fr` (et `admin@ccmvr.fr`) dans **Supabase → Authentication → Users**.
3. Activer **GitHub Pages** sur la branche `main` (dossier racine `/`) du dépôt `CCMVR/Sondages-aux-communes-2027`.
4. Consulter les détails techniques dans [`docs/DEPLOIEMENT_SUPABASE.md`](docs/DEPLOIEMENT_SUPABASE.md).
