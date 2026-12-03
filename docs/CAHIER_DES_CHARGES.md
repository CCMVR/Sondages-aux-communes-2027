# Cahier des Charges — Enquête auprès des communes (Plan-guide 2026–2032)

## 1. Contexte et objectif
Dans le cadre du **Plan-guide du mandat 2026–2032** de la Communauté de Communes Marches du Velay Rochebaron (CCMVR), les commissions travaillent au premier semestre 2027 à l'identification de **3 actions ou projets nouveaux prioritaires par thématique**, destinés à être analysés puis inscrits au Plan Pluriannuel d'Investissement (PPI).

L'application répond à la méthodologie décrite en **pages 34 à 37** du Plan-guide :
- Recueillir auprès des élus des **14 communes** leurs propositions d'actions concrètes sur **12 thématiques**.
- Permettre aux élus d'une même commune de visualiser les propositions de leur commune dans un **nuage collaboratif** et de répartir **10 points** par thématique afin de faire émerger les **3 priorités communales**.
- Outiller l'administration et les commissions (tableaux de bord, analyses croisées, Top 3, exports vers la grille d'analyse page 35 et fiches actions page 41).

---

## 2. Périmètre territorial et thématique

### Les 14 communes membres
1. Bas-en-Basset
2. Beauzac
3. Boisset
4. La Chapelle-d'Aurec
5. Les Villettes
6. Malvalette
7. Monistrol-sur-Loire
8. Saint-André-de-Chalencon
9. Saint-Pal-de-Chalencon
10. Saint-Pal-de-Mons
11. Sainte-Sigolène
12. Solignac-sous-Roche
13. Tiranges
14. Valprivas

### Les 12 thématiques (page 36)
1. Eau Assainissement
2. Environnement-Énergie
3. Enfance jeunesse et solidarité
4. Sport et culture
5. Mobilité
6. Économie
7. Tourisme
8. GEMAPI
9. Bâtiment-Travaux
10. Déchets
11. Coopération-mutualisation
12. Logement-PVD

---

## 3. Règles métier côté Élus

| Règle | Comportement retenu |
| :--- | :--- |
| **Identification commune** | Sélection visuelle sur la carte SVG interactive des 14 communes (ou pastille rapide). |
| **Identification élu** | Sélection d'un profil existant dans la commune ou création via `Prénom` + `Nom` complet (sans mot de passe, reprise immédiate depuis Supabase). |
| **Cloisonnement** | Un élu ne voit **que** les propositions de sa commune. Il ne voit jamais les propositions des autres communes. |
| **Anonymat entre collègues** | Les propositions dans le nuage de la commune sont **anonymes** (seul un badge discret « Ma proposition » identifie ses propres créations ; le nom complet de l'auteur est visible uniquement en Admin). |
| **Quota de propositions** | **0 à 3 propositions** maximum par élu et par thématique. Un élu peut se contenter de voter (0 proposition). |
| **Immutabilité** | Une fois validée, une proposition rejoint le nuage de la commune et **ne peut plus être modifiée ni supprimée par l'élu** (modération réservée à l'Admin). |
| **Capital de votes** | **10 points par élu et par thématique**, répartissables librement par simples clics (`+1` / `-1`), y compris plusieurs points sur une même proposition, pour ses propres idées comme pour celles des autres élus de la commune. |
| **Priorisation (Q11)** | Remplacée naturellement par l'attribution des points dans le nuage collaboratif afin de dégager le **Top 3** de la commune sans doublon de saisie. |

---

## 4. Structure d'une fiche proposition (page 37)

Formulaire guidé en **3 étapes** courtes :

### Étape 1 — La proposition
- **Q1. Intitulé** *(obligatoire, max 80 car.)* — Sert de libellé dans le nuage collaboratif.
- **Q2. En quoi consiste-t-elle ?** *(obligatoire)* — Description concrète de l'action.
- **Q3. À quel besoin répond-elle, et pour qui ?** *(obligatoire)* — Publics cibles (habitants, communes, entreprises, associations...).
- **Q4. Quelles communes sont concernées ?** *(obligatoire)* — `Notre commune`, `Plusieurs communes` (multi-sélection parmi les 14 communes) ou `Toutes les communes`.

### Étape 2 — Les moyens
- **Q5. Coût d'investissement estimé** *(obligatoire)* — `< 50 k€`, `50 à 200 k€`, `> 200 k€`, `Je ne sais pas`.
- **Q6. Coût de fonctionnement annuel estimé** *(obligatoire)* — `Aucun`, `< 10 k€`, `10 à 50 k€`, `> 50 k€`, `Je ne sais pas`.
- **Q7. Financements possibles** *(facultatif)* — Champ texte + suggestions rapides cliquables (`DETR`, `DSIL`, `Département 43`, `Région AuRA`, `Fonds Vert`, `Europe / LEADER`).

### Étape 3 — La mise en œuvre
- **Q8. Qui faudrait-il associer ?** *(facultatif, choix multiples)* — `Communes`, `Habitants`, `Entreprises`, `Associations`, `Autres` (+ champ `Précisez` dynamique).
- **Q9. À quelle échéance ?** *(obligatoire)* — `Début de mandat (2026-2027)`, `Milieu de mandat (2028-2029)`, `Fin de mandat (2030-2032)`.
- **Q10. Comment saurons-nous que l'action a réussi ?** *(facultatif)* — 1 ou 2 indicateurs de réussite.

---

## 5. Tableau de bord Administrateur
- **Comptes autorisés** : `admin2@ccmvr.fr` et `admin@ccmvr.fr` via Supabase Auth.
- **Exigences analytiques** :
  - Suivi de participation par commune, par thématique et par élu.
  - Classement automatique **Top 3** par commune × thématique et vue comparée intercommunale.
  - Estimations indicatives d'enveloppes PPI (bornes basse / haute issues des tranches de coût).
  - Graphiques interactifs, nuages consultables et comparateur multi-communes.
  - Modération complète (édition / suppression) et impression en **Fiche Action (page 41)**.
  - Exports CSV compatibles Excel FR (`;`, UTF-8 BOM) incluant la trame de la **grille d'analyse des commissions (page 35)**.
