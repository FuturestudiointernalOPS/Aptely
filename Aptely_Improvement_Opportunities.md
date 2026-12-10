# Aptely — Opportunités d’amélioration

> **Date** : 2026-11-27  
> **Périmètre** : Backend (Express/TS) · FrontEnd (Next.js 16) · Supabase (148 migrations) · CI/scripts  
> **Méthode** : exploration statique du repo (routers, middleware, storage, workspace, tests, CI, inventaire QA) — lecture seule, aucun refactor  
> **Contraintes produit respectées** : personas UX au-dessus du RBAC ; pas de collapse/rename des rôles DB ; pas de casse `institution_custom_roles` ; pas de fusion des tables de permissions ; pas de déclenchement de `069_drop_profiles_role`

---

## Synthèse exécutive

Le socle RBAC backend (source unique, `/institution/me/profile`, invites hash+expiry, gate `/members`) est en place. Les gains les plus élevés sont maintenant **sécurité storage vault**, **consommation FE du contrat persona**, **alignement des gates/UI permissions**, et **filet CI/tests**.

| Priorité | Domaine | Effort | Impact |
|---|---|---|---|
| P0 | Sécurité — bucket `vault-proofs` public | M | Fuite de preuves candidat |
| P1 | Produit — brancher personas FE (`/me/profile`) | M–L | Débloque la simplification UX |
| P1 | Produit — switcher workspace | M | Multi-entreprise inutilisable en UI |
| P1 | Sécurité/DX — tokens invite encore en clair + OpenAPI | S–M | Surface fuite + drift API |
| P1 | Qualité — CI sur `dev` + build FE + tests d’intégration | M | Régressions non détectées |
| P1 | Produit — éditeur permissions incomplet (19/25) | S | Customs/Phase 4 non configurables |
| P2 | DX — `ROLE_RANK` dupliqué FE ; logs `console` vs pino | S–M | Dérive + ops |
| P2 | Produit — score profil dual (INV-004) ; Phase 4 nav | S–M | Confiance candidat / clarté produit |

---

## Opportunités

### O-001 | Rendre `vault-proofs` privé (signed URLs) — F-B06

- **Domaine** : Sécurité
- **Priorité** : P0
- **Pourquoi** : Le bucket est créé `public: true` avec une policy `SELECT` ouverte. Les preuves vault (PDF/images) sont exposées via `getPublicUrl`. Tout URL fuité ou enumerable est lisible sans auth.
- **Preuve dans le repo** :
  - `Backend/supabase/migrations/054_vault_storage_bucket.sql` (`public = true`, policy `vault_proofs_public_read`)
  - `Backend/src/services/storage.service.ts` — `PUBLIC_BUCKETS` inclut `"vault-proofs"`
  - `Backend/src/modules/vault/vault.controller.ts` — `getPublicUrl(storagePath)` après upload
  - Policy INSERT : tout `authenticated` peut uploader (`auth.role() = 'authenticated'`) sans contrainte de dossier
- **Comment (simple)** :
  1. Migration : `UPDATE storage.buckets SET public = false WHERE id = 'vault-proofs'` ; remplacer la policy SELECT par ownership (`foldername(name)[1] = auth.uid()` ou mapping `individual_profiles`)
  2. Durcir INSERT : imposer le préfixe dossier = profil courant
  3. Remplacer `getPublicUrl` par `createSignedUrl` (TTL court) dans `vault.controller.ts` + retirer `"vault-proofs"` de `PUBLIC_BUCKETS`
  4. QA : upload → URL signée OK ; URL publique brute → 403/404
- **Fichiers / zones** : `054_vault_storage_bucket.sql` (nouvelle migration) · `storage.service.ts` · `vault.controller.ts`
- **Effort** : M
- **Risques / dépendances** : URLs publiques déjà partagées (endorsements/emails) — prévoir TTL + invalidation douce ; ne pas casser le flux endorsement
- **Définition de done** : bucket non public ; aucun `getPublicUrl` vault ; test unitaire/intégration upload+signed read

---

### O-002 | Arrêter de persister le token d’invitation en clair

- **Domaine** : Sécurité
- **Priorité** : P1
- **Pourquoi** : Hash + `expires_at` existent (`144_invitation_token_hash_expires.sql`, `inviteTokenPersistFields`), mais le plaintext `token` est encore stocké et servi dans les URLs. Une fuite DB = toutes les invites actives.
- **Preuve dans le repo** :
  - `Backend/src/modules/institution/institution.service.ts` — `inviteTokenPersistFields` écrit `token` **et** `token_hash`
  - Fallback lookup `.eq("token", token)` pour legacy
- **Comment (simple)** :
  1. Nouvelles invites : n’écrire que `token_hash` + `expires_at` ; renvoyer le plaintext **une seule fois** dans la réponse API
  2. Garder le fallback plaintext en lecture jusqu’à backfill/rotation
  3. Job/script de rotation des invites legacy encore en clair
  4. Documenter le contrat FE (l’URL join utilise le token de la réponse, pas une relecture DB)
- **Fichiers / zones** : `institution.service.ts` · `institution.controller.ts` (create/regenerate) · migration éventuelle `token` nullable
- **Effort** : M
- **Risques / dépendances** : liens d’invite déjà distribués ; UI copie de lien
- **Définition de done** : nouvelles lignes sans plaintext utilisable ; join par hash OK ; tests `invite-token.test.ts` mis à jour

---

### O-003 | Aligner `PUT /institution/permissions/:role` sur `members.roles`

- **Domaine** : Sécurité / Backend
- **Priorité** : P1
- **Pourquoi** : Lecture permissions = `members.view`, mais l’écriture passe encore par `hrGuard` = `applications.view`. Un Recruiter avec `applications.view` atteint la route (le controller re-check `members.roles`, mais la surface et le message d’erreur sont incohérents ; pattern fragile).
- **Preuve dans le repo** :
  - `Backend/src/modules/institution/institution.router.ts` L279–280 : `put "/permissions/:role", ...hrGuard`
  - `hrGuard` = `requirePermission("applications.view")` (L78)
  - Controller : `checkPermission(..., "members.roles")`
- **Comment (simple)** :
  1. Remplacer `...hrGuard` par `authGuard, requirePermission("members.roles")` sur le PUT
  2. Ajouter un test d’intégration route (Recruiter → 403, OWNER → 200)
- **Fichiers / zones** : `institution.router.ts` · tests backend
- **Effort** : S
- **Risques / dépendances** : aucun si le controller reste la source métier
- **Définition de done** : middleware route = `members.roles` ; test 403/200

---

### O-004 | Piste B — Consommer `/institution/me/profile` (personas UX)

- **Domaine** : Produit / FrontEnd
- **Priorité** : P1
- **Pourquoi** : Le contrat backend existe (`getMyProfile`, `resolvePersona`, `SPECIALIZATION_TO_PERSONA`) mais le FE n’a pas de `usePersona` / flag. Sidebar et dashboard gate encore par listes de rôles hardcodées → la simplification UX n’est pas livrée.
- **Preuve dans le repo** :
  - BE : `institution.router.ts` `GET /me/profile` · `permissions.middleware.ts` `resolvePersona`
  - FE : `workspace.tsx` duplique `ROLE_RANK` ; pas d’appel `me/profile` ; `Sidebar.tsx` / `companyAccess.ts` / `dashboard/page.tsx` = groupes `FULL_HR` / `LAYOUTS`
- **Comment (simple)** :
  1. Ajouter `institutionMeProfileApi` + fetch dans `WorkspaceProvider`
  2. Helper `usePersona()` + flag `ROLE_PERSONAS_V1` (off défaut)
  3. Brancher dashboard `LAYOUTS` → 3 variantes ; aligner Sidebar / BottomTabBar / companyAccess
  4. CUSTOM : continuer `hasPermission`
- **Fichiers / zones** : `workspace.tsx` · `routes.ts` · `dashboard/page.tsx` · `Sidebar.tsx` · `companyAccess.ts`
- **Effort** : L (découpable M + M)
- **Risques / dépendances** : mapping produit (ADMIN→owner, RECRUITER→hr) déjà draft BE — ne pas changer le BE enum
- **Définition de done** : flag on → 3 expériences ; flag off → comportement actuel ; CUSTOM inchangé

---

### O-005 | Créer le switcher de workspace (UI)

- **Domaine** : Produit / FrontEnd
- **Priorité** : P1
- **Pourquoi** : Multi-membership + `switchTo` + `X-Workspace-Id` existent ; aucun composant UI n’appelle `switchTo` hors création de workspace. Les users multi-entreprises ne peuvent pas basculer.
- **Preuve dans le repo** :
  - `FrontEnd/src/lib/workspace.tsx` — `switchTo`, `memberships`
  - Seul appelant : `FrontEnd/src/app/workspaces/new/page.tsx`
  - TopBar/Sidebar : pas de menu workspace (seulement locale)
- **Comment (simple)** :
  1. Composant `WorkspaceSwitcher` (dropdown) branché sur `memberships` + `switchTo(null)` pour personnel
  2. Afficher **uniquement si** `memberships.length > 1` (ou >0 + personal selon PO)
  3. Placer dans TopBar ; i18n fr/en
- **Fichiers / zones** : `TopBar.tsx` · nouveau composant · `workspace.tsx`
- **Effort** : M
- **Risques / dépendances** : cookie/`localStorage` `aptely_active_workspace` déjà gérés
- **Définition de done** : bascule A↔B change permissions + données ; invisible si 1 seule membership

---

### O-006 | Compléter l’éditeur de permissions (19 → 25)

- **Domaine** : Produit / FrontEnd
- **Priorité** : P1
- **Pourquoi** : `ALL_PERMISSIONS` backend liste goals/retention/learning/compensation ; l’UI n’expose pas ces clés → impossible de les accorder via la matrice / rôles custom.
- **Preuve dans le repo** :
  - BE : `permissions.middleware.ts` `ALL_PERMISSIONS`
  - FE : `settings/permissions/page.tsx` `PERMISSION_GROUPS` s’arrête à payroll (pas de goals.*, retention.view, learning.manage, compensation.manage)
- **Comment (simple)** :
  1. Ajouter un groupe « Performance & RH » dans `PERMISSION_GROUPS`
  2. Vérifier que save/load envoie bien ces clés au PUT
  3. (Option) Owner-only pour l’accès à la page — produit
- **Fichiers / zones** : `FrontEnd/src/app/company/settings/permissions/page.tsx`
- **Effort** : S
- **Risques / dépendances** : customs existants ; ne pas toucher au stockage DB
- **Définition de done** : 25 clés éditables ; round-trip save/reload OK

---

### O-007 | Une seule source de vérité pour le % profil candidat (INV-004)

- **Domaine** : Produit / FrontEnd
- **Priorité** : P1
- **Pourquoi** : Deux formules (calcul local vs `/vault/me/score`) → % différents profil vs dashboard → perte de confiance.
- **Preuve dans le repo** :
  - `Documents/qa/ISSUES_INVENTORY.md` INV-004
  - `candidate/profile` vs `vaultMyScoreApi` (inventaire QA)
- **Comment (simple)** :
  1. Choisir l’API vault comme source unique
  2. Remplacer `computeProfileScore` local par le score API (ou l’inverse, mais **une** formule)
  3. Afficher le même % partout + test unitaire
- **Fichiers / zones** : `FrontEnd/src/app/candidate/profile/page.tsx` · dashboard candidat · module vault
- **Effort** : S–M
- **Risques / dépendances** : emails/copy qui citent un %
- **Définition de done** : mêmes valeurs profil = dashboard = API

---

### O-008 | Étendre CI : branche `dev` + build FrontEnd

- **Domaine** : DX/CI
- **Priorité** : P1
- **Pourquoi** : CI ne push-trigger que `main`/`master` ; le FE n’a pas d’étape `build` (contrairement au Backend). Les régressions sur `dev` et les erreurs de build Next passent entre les mailles.
- **Preuve dans le repo** :
  - `.github/workflows/ci.yml` — `push.branches: [main, master]` ; job frontend sans `npm run build`
  - Root `package.json` orchestre check lint/type/test mais CI push ignore `dev`
- **Comment (simple)** :
  1. Ajouter `dev` aux branches push (garder PR sur toutes)
  2. Ajouter step `npm run build` au job FrontEnd (avec env dummy si besoin)
  3. Optionnel : matrix Node déjà en 22 — OK
- **Fichiers / zones** : `.github/workflows/ci.yml`
- **Effort** : S
- **Risques / dépendances** : secrets build / `NEXT_PUBLIC_*` — utiliser placeholders CI
- **Définition de done** : push `dev` lance CI ; build FE rouge si import cassé

---

### O-009 | Élargir la couverture de tests backend au-delà du pur unitaire

- **Domaine** : Qualité / Backend
- **Priorité** : P1
- **Pourquoi** : Seulement 4 fichiers sous `Backend/tests/unit` (RBAC, invite-token, jwt, helpers). Pas de tests de routers/controllers pour gates critiques (`/members`, `/permissions`, join multi-entreprise, vault). Les régressions RBAC route-level restent possibles.
- **Preuve dans le repo** :
  - `Backend/tests/unit/*.test.ts` (4 fichiers)
  - `package.json` : `test:integration` existe mais peu/pas de suite dédiée visible
- **Comment (simple)** :
  1. Ajouter 5–8 tests d’intégration ciblés (supertest ou handlers) : members.view, permissions PUT, me/profile personas, join second institution, invite expired
  2. Garder les unitaires RBAC comme filet rapide
  3. Brancher `test:integration` en CI nightly ou job séparé si lent
- **Fichiers / zones** : `Backend/tests/` · routers institution
- **Effort** : L (démarrage M pour le top 5)
- **Risques / dépendances** : besoin mocks supabaseAdmin
- **Définition de done** : ≥5 scénarios route critiques verts en CI

---

### O-010 | Logger structuré (pino) partout — réduire `console.*`

- **Domaine** : DX / Backend
- **Priorité** : P2
- **Pourquoi** : `pino` n’est utilisé que dans cv-studio ; le reste logue via `console`. Ops/Sentry moins exploitables ; fuite potentielle de contexte en prod.
- **Preuve dans le repo** :
  - `cv-studio.service.ts` / `controller.ts` — `pino`
  - Dizaines de `console.error/warn/log` dans institution, email, individuals, etc.
  - Sentry déjà branché dans `app.ts`
- **Comment (simple)** :
  1. Créer `Backend/src/utils/logger.ts` (pino + redaction)
  2. Remplacer progressivement les modules critiques (auth, institution, email, vault)
  3. Brancher Sentry breadcrumb sur logger
- **Fichiers / zones** : nouveau logger · modules ci-dessus
- **Effort** : M
- **Risques / dépendances** : format logs Railway/Render
- **Définition de done** : auth/institution/email sans `console.log` brut ; niveaux info/warn/error cohérents

---

### O-011 | Synchroniser OpenAPI avec les endpoints réels (`/me/profile`, …)

- **Domaine** : DX/CI
- **Priorité** : P2
- **Pourquoi** : `openapi.yaml` documente `/institution/me/permissions` mais pas `/me/profile` (et probablement d’autres drifts). Le contrat Piste B n’est pas découvrable.
- **Preuve dans le repo** :
  - `Backend/src/openapi.yaml` — grep `/institution/me` sans `/profile`
  - Route live : `institution.router.ts` `GET /me/profile`
- **Comment (simple)** :
  1. Ajouter le path + schéma response persona
  2. (Plus tard) check CI : liste des `router.*` vs paths OpenAPI
- **Fichiers / zones** : `Backend/src/openapi.yaml`
- **Effort** : S
- **Risques / dépendances** : aucun
- **Définition de done** : Swagger affiche `/institution/me/profile` avec le contrat JSON

---

### O-012 | Nettoyer les locales fantômes `de` / `pt` dans Next config

- **Domaine** : FrontEnd / DX
- **Priorité** : P2
- **Pourquoi** : `SUPPORTED_LOCALES = ["fr","en"]` et fichiers `de.json`/`pt.json` absents, mais `next.config.mjs` rewrite/redirect encore `de` et `pt` → fausse promesse i18n et surface de bugs routing.
- **Preuve dans le repo** :
  - `FrontEnd/src/lib/i18n.ts` — `SUPPORTED_LOCALES`
  - `FrontEnd/next.config.mjs` — `locales = ["fr","en","de","pt"]` dans redirects/rewrites
  - Pas de `locales/de.json` ni `pt.json`
- **Comment (simple)** :
  1. Aligner config Next sur `fr|en` **ou** ajouter de/pt + check i18n
  2. Préférer retirer de/pt tant que non supportés
- **Fichiers / zones** : `next.config.mjs` · éventuellement `middleware.ts`
- **Effort** : S
- **Risques / dépendances** : bookmarks `/de/...`
- **Définition de done** : une seule liste de locales source de vérité

---

### O-013 | Décision produit Phase 4 nav (INV-006) + modules `is_active`

- **Domaine** : Produit
- **Priorité** : P2
- **Pourquoi** : Pages employees/payroll/goals existent ; la nav a longtemps été hard-disabled / dépendante de modules souvent inactifs → confusion QA et demos.
- **Preuve dans le repo** :
  - `Documents/qa/ISSUES_INVENTORY.md` INV-006
  - `Sidebar.tsx` — gates `showEmployees` / modules
  - `GET /institution/me/modules`
- **Comment (simple)** :
  1. Trancher : nav = `hasModule && hasPermission` **ou** modules off jusqu’à GA
  2. Documenter dans PRODUCT.md
  3. Seed demo : activer les modules prévus
- **Fichiers / zones** : `Sidebar.tsx` · `institution_modules` · docs produit
- **Effort** : S (décision) + M (alignement)
- **Risques / dépendances** : billing/modules futurs
- **Définition de done** : comportement nav = règle écrite + seed demo cohérent

---

### O-014 | Santé email / dead-letter queue (INV-002)

- **Domaine** : Backend / Ops
- **Priorité** : P2
- **Pourquoi** : File `email_queue` + retries ; clé Resend invalide saturait la queue. Le health expose déjà un statut email — manque une politique dead-letter claire et un runbook.
- **Preuve dans le repo** :
  - `email.service.ts` — queue + `getEmailDeliveryStatus`
  - `app.ts` `/health` inclut `email`
  - QA INV-002
- **Comment (simple)** :
  1. Cap de retries + statut `dead` rapide sur 401 Resend
  2. Endpoint admin ou log métrique dead-letter
  3. Documenter `RESEND_API_KEY` dans README Backend / env example
- **Fichiers / zones** : `email.service.ts` · scripts ops
- **Effort** : M
- **Risques / dépendances** : mails légitimes ralentis si mal calibré
- **Définition de done** : auth Resend fail → dead immédiat ; health reflète l’état

---

### O-015 | Dédupliquer `ROLE_RANK` FrontEnd

- **Domaine** : DX / FrontEnd
- **Priorité** : P2
- **Pourquoi** : Mirror manuel du backend dans `workspace.tsx` — toute évolution de rang dérive (déjà vécu côté BE avant unification).
- **Preuve dans le repo** :
  - `FrontEnd/src/lib/workspace.tsx` L70–86 `ROLE_RANK`
  - BE exporte `ROLE_RANK` / `roleRank` depuis `permissions.middleware.ts`
- **Comment (simple)** :
  1. Court terme : FE utilise `rank` renvoyé par `/me/profile` pour les comparaisons UI
  2. Éviter de recopier la table ; commenter « do not edit — use profile.rank »
- **Fichiers / zones** : `workspace.tsx` · pages team/permissions
- **Effort** : S
- **Risques / dépendances** : UI rank gates offline pendant loading
- **Définition de done** : plus de table hardcodée utilisée pour les décisions UI (ou tests de parité)

---

### O-016 | Réduire l’usage fourre-tout de `hrGuard` (`applications.view`)

- **Domaine** : Backend / Sécurité
- **Priorité** : P2
- **Pourquoi** : Beaucoup de routes institution encore derrière `applications.view` (leave, getInstitution, personal-settings, list invitations…). Des membres sans recrutement mais avec d’autres droits (ou l’inverse) voient des 403/200 incohérents.
- **Preuve dans le repo** :
  - `institution.router.ts` — `hrGuard` sur leave, get `/`, personal-settings, get invitations, etc.
  - Commentaire L75–76 encore daté (« members.manage »)
- **Comment (simple)** :
  1. Inventaire route → permission minimale réelle
  2. Remplacer progressivement (ex. get institution → membership active ; personal-settings → auth only)
  3. Tests par route
- **Fichiers / zones** : `institution.router.ts`
- **Effort** : M–L
- **Risques / dépendances** : ne pas ouvrir trop large ; membership ACTIVE obligatoire
- **Définition de done** : table route/permission documentée ; plus de commentaire obsolète

---

### O-017 | DX monorepo (workspaces / scripts root)

- **Domaine** : DX/CI
- **Priorité** : P3
- **Pourquoi** : Root `package.json` orchestre les checks mais `package-lock.json` root est quasi vide ; pas de workspaces npm — DX acceptable mais perfectible pour onboarding.
- **Preuve dans le repo** :
  - `/package.json` scripts `check:*`
  - `/package-lock.json` très petit
  - Backend/ et FrontEnd/ isolés (OK) mais `npm run check` depuis root dépend des installs locales
- **Comment (simple)** :
  1. Documenter `npm --prefix Backend ci && npm --prefix FrontEnd ci && npm run check`
  2. Optionnel : npm workspaces plus tard (pas urgent)
- **Fichiers / zones** : README racine (à créer/étendre) · `package.json`
- **Effort** : S
- **Risques / dépendances** : workspaces peuvent casser Dockerfiles — rester doc-first
- **Définition de done** : README « Getting started » en &lt;10 commandes

---

### O-018 | Audit migrations legacy (noms de tables / policies trompeuses)

- **Domaine** : DB/RLS
- **Priorité** : P3
- **Pourquoi** : L’investigation rôles a déjà noté `institution_memberships` (typo) dans d’anciennes migrations et des policies RLS non autoritatives car le BE utilise `supabaseAdmin`. Risque pour **nouvelles** migrations qui copient de mauvais patterns.
- **Preuve dans le repo** :
  - Mentions historiques `078_interview_reminders_and_summaries.sql` (table `institution_memberships`)
  - Pattern répandu : controllers `supabaseAdmin` + RLS « défense en profondeur »
- **Comment (simple)** :
  1. Checklist PR migration : noms de tables = schéma réel ; pas de copy-paste `memberships`
  2. Documenter « app = source d’authz ; RLS = filet »
  3. Ne pas réécrire 148 fichiers
- **Fichiers / zones** : `Backend/supabase/migrations/` · CONTRIBUTING/DB.md
- **Effort** : S (doc) 
- **Risques / dépendances** : éviter migrations cosmétiques massives
- **Définition de done** : doc + template migration ; CI optionnelle `rg institution_memberships` sur nouveaux fichiers

---

## Quick wins (≤ 1 jour cumulé)

Ordre recommandé :

1. **O-003** — PUT permissions → `members.roles` (S)
2. **O-006** — Éditeur permissions 19→25 (S)
3. **O-012** — Align locales Next fr/en (S)
4. **O-011** — OpenAPI `/me/profile` (S)
5. **O-008** — CI `dev` + build FE (S)
6. **O-015** — FE utilise `profile.rank` (S)

≈ 1 jour si enchaîné sans digression.

---

## Chantiers structurants

| Chantier | Opportunités | Objectif |
|---|---|---|
| **Harden storage & invites** | O-001, O-002 | Plus de preuves/invites en clair ou publiques |
| **Livrer la simplification UX (Piste B)** | O-004, O-005, O-006, O-015 | Personas + switcher + matrice complète |
| **Qualité & filet CI** | O-008, O-009, O-011 | Catch régressions avant prod |
| **Authz fine institution** | O-003, O-016 | Gates = permissions réelles |
| **Cohérence produit candidat / Phase 4** | O-007, O-013, O-014 | Moins d’écarts QA inventaire |
| **Ops / DX** | O-010, O-017, O-018 | Logs, onboarding, migrations sûres |

---

## Hors scope / non-recommandé pour l’instant

| Tentation | Pourquoi **ne pas** le faire maintenant |
|---|---|
| Collapse DB vers 3 rôles (Owner/HR/Interviewer) | Casse customs, invites, rangs, historique — interdit par décision produit |
| Renommer/supprimer `role_specialization` enum | Migration destructive + FE/BE partout |
| Fusionner `institution_role_permissions` / drop customs | Flexibilité enterprise |
| Déclencher `069_drop_profiles_role` | Legacy encore écrit ; plan différé |
| Réécrire toutes les policies RLS pour remplacer le BE | Coût énorme ; `supabaseAdmin` dominant — mieux durcir l’app + filets ciblés (vault) |
| Ajouter de/pt i18n complets « pour faire joli » | 4400+ clés ; aligner config d’abord (O-012) |
| Monorepo Turborepo/Nx immédiat | Peu de gain vs risque Docker/CI ; doc suffit (O-017) |

---

## Suite proposée

### Vague 1 — Cette semaine
- **O-001** vault privé (P0) — en priorité absolue
- Quick wins O-003, O-006, O-008, O-011, O-012
- Kickoff Piste B : O-004 (flag + fetch profile) + O-005 switcher skeleton

### Vague 2 — Ce mois
- Terminer Piste B (O-004 dashboard/nav, O-005, O-015)
- O-002 plaintext invites off
- O-007 score profil unique
- O-009 top 5 tests intégration
- O-013 / O-014 décisions + dead-letter email

### Vague 3 — Plus tard
- O-010 logger pino global
- O-016 revue systématique `hrGuard`
- O-017/O-018 DX monorepo + discipline migrations
- Observabilité (Sentry FE, métriques queue email)

---

## Notes d’audit (faits vs inventaire QA)

- **INV-001** (dashboard Recruiter vide car `analytics.view`) : le code actuel de `hr-dashboard.router.ts` gate déjà sur `applications.view` — l’inventaire QA peut être **partiellement obsolète** ; revalider runtime avant de replanifier.
- **Piste A livrée côté BE** : unification RBAC, `/me/profile`, tests unitaires RBAC/invite-token, hash+expiry invites, gate `/members` → `members.view`. Le residual fort est **FE (Piste B)** + **vault public**.
- **148 migrations** : ne pas « nettoyer » en masse ; discipline sur les nouvelles seulement.

---

*Fin du livrable — fichier unique, aucune modification applicative associée à cet audit.*
