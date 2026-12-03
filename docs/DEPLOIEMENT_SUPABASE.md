# Guide de Déploiement — Supabase & GitHub Pages

## 1. Déploiement de la base de données (Supabase)

### Garantie de non-destruction
Le script [`../supabase_mandat2027.sql`](../supabase_mandat2027.sql) est **100 % additif et idempotent** :
- Il ne contient **aucun** `DROP`, `TRUNCATE` ni instruction destructive sur l'existant.
- Il ne modifie ni ne lit les tables `SONDAGE_reponses`, `SONDAGE_idees` ni la fonction `sondage_voter_idee` de l'enquête CTG.
- Toutes les nouvelles entités sont préfixées `mandat2027_`.

### Étapes d'exécution
1. Ouvrir le projet Supabase (`bnloivgpihtsxydjkgyc`) → menu **SQL Editor** → **New query**.
2. Copier-coller l'intégralité du fichier [`supabase_mandat2027.sql`](../supabase_mandat2027.sql).
3. Cliquer sur **Run**.
4. Vérifier dans **Table Editor** la présence des 3 nouvelles tables :
   - `mandat2027_elus`
   - `mandat2027_propositions`
   - `mandat2027_votes`
5. Vérifier que les tables `SONDAGE_reponses` et `SONDAGE_idees` sont toujours intactes.

### Comptes Administrateurs
Les politiques RLS autorisent l'accès complet aux utilisateurs authentifiés ayant pour email :
- `admin2@ccmvr.fr`
- `admin@ccmvr.fr`

Dans la fenêtre de connexion Admin de l'application, saisir l'adresse complète (ou simplement `admin2` / `admin` grâce au raccourci intégré) et le mot de passe configuré dans **Supabase → Authentication → Users**.

---

## 2. Déploiement sur GitHub Pages
1. Dépôt cible : `https://github.com/CCMVR/Sondages-aux-communes-2027` (branche `main`).
2. Dans GitHub : **Settings → Pages → Build and deployment** :
   - Source : **Deploy from a branch**
   - Branch : `main` / `/ (root)`
3. L'application sera accessible à l'adresse :  
   `https://ccmvr.github.io/Sondages-aux-communes-2027/`
4. Le QR Code affiché sur la page d'accueil de l'application encode automatiquement l'URL courante (`window.location.href`) et peut être téléchargé en PNG pour être collé directement sur le support du Plan-guide (page 36).
