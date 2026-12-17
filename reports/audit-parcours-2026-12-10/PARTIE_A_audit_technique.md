# Audit technique Aptely — Partie A (Agent 3)

Date : 2026-12-10, 11:30–11:50 (UTC+1). Périmètre : monorepo `BEST_VERSION` (copie hors git), base Supabase **staging partagée**.
Mode : **audit seul**. Aucun fichier source, de config ou de donnée n'a été modifié. Aucun appel en écriture n'a été fait ; seules des requêtes GET non authentifiées ont servi de sondes. Ni `.env` ni `.env.local` n'ont été lus.

Échelle de sévérité : **Bloquant** (empêche un parcours clé ou fuite de données réaliste), **Majeur** (faille ou défaut fonctionnel important, contournable ou atténué), **Mineur**, **Cosmétique**.

---

## 0. Synthèse (à lire en premier)

| # | Constat | Sévérité |
|---|---|---|
| S1 | L'inscription est cassée : `POST /auth/register/request-otp` renvoie 500, car les migrations 140 à 144 sont absentes de staging (`code_salt`, `purge_email_otps`). Les invitations d'équipe (migration 144) sont touchées aussi. | **Bloquant** |
| S2 | `npm run check` (racine) **échoue**. Le backend s'arrête à `dead-code` (knip), puis `npm test` plante sur `cross-env: Permission denied`. Côté front, `lint` échoue (1 erreur) ainsi que `dead-code`. | **Majeur** (pré-push cassé) |
| S3 | **La documentation se trompe sur le proxy Next.** C'est `FrontEnd/middleware.ts` (redirection de locale) qui s'exécute, **pas** `src/proxy.ts`, contrairement à ce qu'affirment `AGENTS.md` et `FrontEnd/AGENTS.md`. Conséquence : **aucune garde d'authentification côté serveur Next**, et toutes les pages `/company`, `/candidate` et `/admin` répondent 200 sans cookie. | **Majeur** (doc et défense en profondeur ; le backend reste la vraie barrière) |
| S4 | IDOR inter-entreprises en **écriture** : `POST /onboarding/documents/:id/signing-chain/:position/sign` et `/reject` ne vérifient pas que le document appartient à l'institution de l'appelant. `reject` ne vérifie même pas le rôle du signataire. | **Majeur** |
| S5 | IDOR inter-entreprises en **lecture** : `GET /interviews/:id` ne filtre pas sur `institution_id` (le titre, le lien de visio, les noms et emails des intervieweurs sont exposés à tout RH ayant `interviews.manage` dans n'importe quelle entreprise). | **Majeur** |
| S6 | La garde frontend `/admin` laisse passer un utilisateur connecté non super-admin : `apiFetch` renvoie `{isPermissionError}` (truthy) sur 403. C'est exactement le piège documenté. Pas de fuite, car le backend renvoie 403. | **Mineur** |
| S7 | Des pages existent sans aucun lien dans l'UI : `/company/interviewer`, `/company/recruitment/cv-studio`, `/company/settings/{integrations,webhooks,dashboard}`, `/candidate/{learning,prep}`, `roles/[id]/evaluate/[appId]` et `roles/[id]/pipeline.bak`. | **Mineur** |
| S8 | Sur les 30 fiches `erreurs/`, la quasi-totalité est **corrigée dans le code**. Restent présents : 02 et 11 (base de données) et 03 (cross-env). La fiche 01 est corrigée, mais sa doc contredit `AGENTS.md`. | — |

---

## 1. Vérifications qualité (`npm run check` décomposé)

Chaque sous-commande a été lancée séparément, backend et frontend en parallèle. Les durées sont mesurées par la commande elle-même. La commande racine `npm run check` n'a pas été lancée telle quelle : elle s'arrêterait à la première erreur (étape `Backend dead-code`).

| Dossier | Étape | Résultat | Durée | Détail |
|---|---|---|---|---|
| Backend | `npm run lint` | ✅ PASS | 5,7 s | 0 erreur, **168 warnings** (surtout `no-explicit-any` : `waves.service.ts`, `polyfill.ts`, `email.service.ts`, `utils/retry.ts`) |
| Backend | `npm run type-check` | ✅ PASS | 7,6 s | — |
| Backend | `npm run dead-code` (knip) | ❌ **FAIL** (rc=1) | 0,6 s | `Unused exports (1): resolveOfferActorType  src/modules/offers/offers.service.ts:22:17` |
| Backend | `npm test` | ❌ **FAIL** (rc=127) | 0,1 s | `sh: 1: cross-env: Permission denied` : `node_modules/cross-env/dist/bin/cross-env.js` est en `-rw-rw-r--`, le symlink `.bin/cross-env` pointe dessus |
| Backend | `npx jest --forceExit` (contournement) | ✅ PASS | 2,7 s | **4 suites, 62 tests OK**. NB : les tests chargent le vrai `Backend/.env` (« injecting env (17) from .env ») ; aucune valeur n'est affichée |
| FrontEnd | `npm run lint` | ❌ **FAIL** (rc=1) | 12,5 s | **1 erreur**, 134 warnings. Erreur : `src/components/JitsiEmbed.tsx:37:3 — Cannot update ref during render (react-hooks/refs)` (`onCloseRef.current = onClose;`). Déjà signalée dans erreurs/04 comme « préexistante » et jamais corrigée |
| FrontEnd | `npm run type-check` | ✅ PASS | 1,9 s | (cache incrémental probable) |
| FrontEnd | `npm run i18n:check` | ✅ PASS | 0,2 s | `i18n OK: 4510 keys` |
| FrontEnd | `npm run dead-code` (knip) | ❌ **FAIL** (rc=1) | 1,0 s | `Unused exports (1): API_URL  src/lib/apiHelper.ts:23:14` |
| FrontEnd | `npm test` (vitest) | ✅ PASS | 2,0 s | 6 fichiers, **23 tests OK** |
| FrontEnd | `next build` | ⏭️ non lancé | — | Volontairement, pour ne pas toucher au `.next` du serveur de dev |

**Conclusion.** Le hook `pre-push` (`check`) du repo git `../Aptely` serait **rouge** pour 4 raisons indépendantes, dont 3 relèvent du code (knip backend, knip front, lint front) et une de l'environnement (cross-env). Sévérité **Majeur** : aucune n'est grave isolément, mais la chaîne de qualité ne protège plus rien. Point positif : la couverture de tests est très faible (62 + 23 tests, quasiment rien sur les contrôleurs et le RBAC HTTP), mais ce qui existe passe.

---

## 2. Journaux backend (`/tmp/aptely-backend.log`)

Lu au début (26 lignes) puis à la fin (117 lignes, 99 requêtes HTTP). Aucun secret ni jeton ne figure dans le log. Les emails de test apparaissent en clair dans les lignes `[AUTH]` (ce sont des adresses de test).

### 2.1 Erreurs 5xx et exceptions

| Ligne | Requête | Statut | Temps | Message |
|---|---|---|---|---|
| 24–26 | `POST /auth/register/request-otp` | **500** | 1 789 ms | `[AUTH] OTP purge skipped: Could not find the function public.purge_email_otps…` puis `[AUTH] Failed to insert OTP for audit.probe+20261210@…: Could not find the 'code_salt' column of 'email_otps' in the schema cache` |
| 30–32 | `POST /auth/register/request-otp` | **500** | 1 941 ms | idem (`audit.founder+20261210@…`, tentative d'un autre agent) |

Aucune exception non gérée ni stack trace. Côté frontend, le même 500 apparaît (`POST /api/backend/auth/register/request-otp 500 in 2.0s`).

### 2.2 Erreurs 4xx

- `POST /auth/login 401` (680 ms) : un échec de connexion venant d'un autre agent (mauvais identifiants probables). Pas un bug.
- Les 19 autres 401 et les 400/404 viennent de **mes sondes** (GET sans jeton, ou faux jetons publics `xyz`) et correspondent au comportement attendu (voir §4.3).

### 2.3 Requêtes de plus de 2 s

| Ligne | Requête | Temps |
|---|---|---|
| 28 | `POST /auth/login` 200 | **2 514 ms** |
| 68 | `POST /auth/login` 200 | **2 119 ms** |
| (front) | `POST /api/backend/roles` 201 | 2,0 s (front log) |

Presque d'autres : `/auth/me` jusqu'à 1 827 ms, `/hr/dashboard/recent-roles` 1 816 ms, `/hr/dashboard/stats` 1 711–1 763 ms, `/health` 640–1 013 ms (une latence DB de 640–825 ms, mesurée par `/health` lui-même, explique une bonne partie de ces temps).

### 2.4 Observations de charge

- À chaque chargement du dashboard entreprise, `GET /notifications` part **2 fois** d'affilée, ainsi que `/institution/me/permissions` et `/auth/me` (log lignes 70–100). C'est un double-fetch côté client (Mineur, performance).
- `GET /health` expose publiquement la configuration email (`mode`, adresse `from`, indice `EMAIL_LOG_ONLY=true`) : `Backend/src/app.ts:105`. Fuite d'information, **Mineur**.

---

## 3. Fiches `erreurs/` : statut dans le code actuel

| Fiche | Statut | Preuve |
|---|---|---|
| **01** API redirigée vers `/fr/api/…` (404) | ✅ **CORRIGÉ** | `FrontEnd/middleware.ts:24-26` (sortie anticipée sur `/api`). Le middleware est bien celui qui s'exécute (§4.4) ; `curl /api/backend/health` renvoie 200 et le POST d'inscription atteint le backend (500 venu du backend, pas un 404). ⚠️ La fiche et `AGENTS.md` se contredisent : la fiche corrige `middleware.ts`, alors qu'`AGENTS.md` le dit inactif. C'est la fiche qui a raison. |
| **02** Inscription 500, migrations 140–144 | ❌ **TOUJOURS PRÉSENT** (base) | Log lignes 24–26 et 30–32. Le code attend `code_salt`, `attempts`, `purge_email_otps`, `record_otp_failed_attempt` : `Backend/src/modules/auth/auth.controller.ts:73, 139, 206, 242, 258`. `erreurs/appliquer-migrations-140-a-144.sql` reprend les fichiers 140–144 à l'identique (comparaison faite par diff, seuls les commentaires d'en-tête diffèrent). 144 fait `CREATE EXTENSION IF NOT EXISTS pgcrypto` (`144_…sql:8`). |
| **03** Lancement : réseau, port 3000, cross-env | ⚠️ **PARTIEL** | Le réseau et le port relèvent de l'environnement (les deux serveurs tournent). `cross-env` est **toujours non exécutable** (`-rw-rw-r-- cross-env.js`), donc `npm test` échoue (§1). |
| **04** Simplification des rôles | ✅ **CORRIGÉ** (code) | `permissions.middleware.ts:74-79` (`normalizeRole`), `:88-94` (`ROLE_RANK`), `:211-246` (`DEFAULT_PERMISSIONS` à 3 rôles) ; `institution.controller.ts:1543-1553` (rôles personnalisés en 410). Il reste une étiquette interne `"MEMBER"` dans l'UI (`TopBar.tsx:109-159`, `settings/permissions/page.tsx:22,95`) qui n'est qu'un regroupement d'affichage (Cosmétique). Non testé en conditions réelles par moi. |
| **10** Création d'offre bloquée / Valider sur VALIDATED | ✅ **CORRIGÉ** | `ApplicationPanel.tsx:646-648` (`DecisionMaker` sans verrou de recommandations), `:1190` (`app.status !== "VALIDATED"`), `:586` (`aiNotAvailable`) |
| **11** Invitations : 500 + erreur silencieuse | ⚠️ **PARTIEL** | UI corrigée : `settings/hr/page.tsx:126,1290-1299` (`inviteModalFeedback`), `settings/settings/page.tsx:121,1007-1010` (`inviteLoadError`). Le **500 reste attendu** tant que la migration 144 manque : `institution.service.ts:47` écrit `token_hash`, `:77` lit par hash, `institution.controller.ts:1192` sélectionne `expires_at`. Le 500 n'a pas été reproduit par moi (endpoint authentifié). |
| **12** Fiches de poste : cache, confirmations, lien, brouillon | ✅ **CORRIGÉ** | `roles/actions.ts:6-15` (`revalidateRolePages`), `RolesClient.tsx:32-38,71,110,124-136`, `roles/[id]/page.tsx:358-365,605-607`, `RoleDnaForm.tsx:414,1354-1361,1377` |
| **13** Notes : 422 automatique sans intervieweur | ✅ **CORRIGÉ** | `notes/[interviewId]/page.tsx:125-126` (garde `participants.length > 0`), `:195-196` (message `noInterviewers`). Le backend renvoie toujours 422 à juste titre : `interviews.service.ts:2297` |
| **14** Analytics effectif actif | ✅ **CORRIGÉ** | `analytics.controller.ts:228-230,249` |
| **15** i18n anciens rôles / `{{fiches de poste}}` | ✅ **CORRIGÉ** | Aucun `fiches de poste}}` ni libellé d'ancien rôle (`Recruteur`, `Hiring Manager`…) dans `fr.json` ; `Sidebar.tsx:184,195,234` |
| **16** Navbar hors viewport, `/individuals/me` 403, contrats `/offers`, `min-w-0` | ✅ **CORRIGÉ** | `landing/Navbar.tsx:44` (`initial={{ opacity: 0 }}`), `offers/page.tsx:83`, `AppShell.tsx:120` (`min-w-0`). La partie `apply` de la fiche a été réécrite par la fiche 31 (voir ci-dessous) |
| **17** propose-window, lien mort `/book`, MANUAL, fuseau | ✅ **CORRIGÉ** | `InterviewScheduler.tsx:291` (`"JITSI"`), `:719-726,1695` (`proposeCandidateWindow`), `:777,2161,2244` (`localizePath(interviewBookPath…)`) ; `interviews.service.ts:2000-2010` (`Intl.DateTimeFormat` en fuseau), `:2107-2119` (préserve `meeting_location`) |
| **18** Jointure `interview_participants` | ✅ **CORRIGÉ** | `individuals.controller.ts:256-262` (contrôle de propriété), `:278-284` (`.order().limit(1).maybeSingle()`), `interviews.controller.ts:66`, `interviews.service.ts:3722`, `candidate/prep/page.tsx:208-227`. ⚠️ La requête embarque aussi `interviewers(...)` (table legacy, `024_interviews_core.sql:45`) : si cette table ou sa FK disparaît un jour, **toute** la requête échouera en 500 (Mineur, latent) |
| **19** Flash d'erreur tiroir, Valider sur FINISHED, 403 messages | ✅ **CORRIGÉ** | `CandidateApplicationModal.tsx:77,109,126,151`, `ApplicationPanel.tsx:444` (FINISHED retiré), `:968`, `messages/page.tsx:27,49,51` |
| **20** Statuts entretien i18n + TopBar | ✅ **CORRIGÉ** (autrement) | `interviews/page.tsx:33-37`. `scroll-pt-20` n'existe plus : la fiche 21 a restructuré le layout (`AppShell.tsx:128` TopBar hors du scroll, `:130` `<main className="… overflow-y-auto scroll-pt-6">`) |
| **21** Double appel generate-during, clôture COMPLETED | ✅ **CORRIGÉ** | `notes/…/page.tsx:71,126-127` (`autoGenAttemptedRef`), `:164,181,315` ; `interviews.router.ts:177` (`PATCH /:id/complete`) |
| **22** Scorecard / décision i18n, redirection offre | ✅ **CORRIGÉ** | `applications/[id]/interview/ScorecardPanel.tsx:42-43,260`, `ApplicationPanel.tsx:405` (`localizePath(offerPath…)`), `:677-684`, `DecisionRatifier.tsx:72-75` |
| **23** Chaîne d'approbation offre | ✅ **CORRIGÉ** | `OfferApprovalChain.tsx:268-271,279` |
| **24** Régénération lente, tiroir, libellés | ✅ **CORRIGÉ** | `notes/…/page.tsx:129` (`getInterviewerQuestionPack` d'abord), `:498-499` ; `ApplicationPanel.tsx:717,726` ; `offers/[id]/page.tsx:63,389` ; `SlideOverDrawer.tsx` n'utilise plus d'animation. Le keyframe `drawerSlideIn` reste orphelin dans `globals.css:485` (Cosmétique) |
| **30** Upsert `talent_dna` colonne `evidence` | ✅ **CORRIGÉ** | `applications.public.controller.ts:239` (`cv_path`), `:245-270` (mapping explicite), `:303-306` (upsert sur colonnes réelles), `:363` réponse 202 **avant** les notifications. ⚠️ Un échec d'upsert `talent_dna` est seulement `console.warn` (`:309-311`) et la candidature est créée quand même : échec silencieux (Mineur) |
| **31** Pré-remplissage `/apply`, questions obligatoires | ✅ **CORRIGÉ** | `apply/[shareLink]/page.tsx:107-113` (`!institutionId && !isSuperAdmin`), `:236` (`customRequired`), `:725` (`setError(null)`), `:463` |
| **32** Opportunités vides (CORS), URL de partage | ✅ **CORRIGÉ** | `offers/page.tsx:61-62` et `candidate/opportunities/page.tsx:73-74` passent par `/api/backend` (un `fetch` direct same-origin, petite entorse à la règle « toujours `apiFetch` »), `candidate/export/page.tsx:47-51` (`window.location.origin` + `localizePath`) |
| **33** `transition-all`, fil d'Ariane, i18n candidat | ✅ **CORRIGÉ** | `AppShell.tsx:120` (`transition-[margin]`), `TopBar.tsx:51,53,66-67`, `CookieConsentBanner.tsx:14`, `candidate/messages/page.tsx:334` |
| **34** Créneaux passés, écran de confirmation | ✅ **CORRIGÉ** | `interviews.service.ts:523` (`Math.max(fromDate, Date.now())`), `BookingSlotPicker.tsx:100` (date et fuseau affichés) |
| **35** Entretien COMPLETED affiché « à venir » | ✅ **CORRIGÉ** | `candidate/calendar/page.tsx:341`, `candidate/dashboard/page.tsx:330,343,418` |

Limite : ces statuts reposent sur la **lecture du code**, pas sur un rejeu navigateur, que les agents 1 et 2 font en Partie B.

---

## 4. Protections par rôle

### 4.1 Rappel du modèle (vérifié)

- `authGuard` (`Backend/src/middleware/auth.middleware.ts:376-463`) : HS256 local, puis repli sur `auth.getUser`. L'`institutionId` est recalculé à partir des adhésions actives (`:425-447`). L'en-tête `X-Workspace-Id` n'est retenu que si l'utilisateur est membre actif de l'institution demandée (`:440-447`). C'est solide.
- `requirePermission` (`permissions.middleware.ts:315-338`) vérifie la permission sur l'institution **résolue par `authGuard`**, pas sur l'en-tête brut. C'est correct.
- **Incohérence notable :** avec `X-Workspace-Id: individual`, `authGuard` **garde** `req.user.institutionId` (repli sur le JWT et les adhésions), alors que `isPersonalWorkspaceRequest` répond `true` (`auth.middleware.ts:465-474`). `requirePermissionOrPersonalWorkspace` (`permissions.middleware.ts:345-367`) **saute alors le contrôle de permission**. Le seul contrôleur concerné, `GET /applications/:id`, compense correctement en exigeant `candidate_id === user.id` (`applications.controller.ts:124-131`). Pas d'exploitation trouvée, mais c'est fragile : tout futur contrôleur branché sur ce middleware et qui lirait `req.user.institutionId` deviendrait contournable. **Mineur (latent)**.
- La RLS est contournée partout (`supabaseAdmin`) : l'isolation repose **uniquement** sur les filtres des contrôleurs.

### 4.2 Inventaire des routes (29 routeurs + routes inline dans `app.ts`)

Le routeur `compensation` est dans `modules/employees/compensation.router.ts`, monté sur `/compensation` (`app.ts:154`). Les 29 fichiers sont tous montés (`app.ts:127-155`).

| Base (`app.ts`) | Garde dominante | Routes **sans auth** | Routes **authGuard seul** (contrôle déporté dans le contrôleur) |
|---|---|---|---|
| `/health` (`app.ts:105`) | aucune | `GET /health` (expose la config email, Mineur) | — |
| `/auth` | — | `GET /google`, `POST /register/request-otp`, `/register`, `/login`, `/refresh`, `/forgot-password`, `/reset-password` (rate-limités) | `POST /logout`, `GET/DELETE /me`, `POST /avatar/presign`, `/avatar` (scopés à l'utilisateur) |
| `/admin` | `router.use(authGuard, requireSuperAdmin)` (`admin.router.ts:23`), contrôle live sur `super_admins` (`auth.middleware.ts:494-515`) | — | — |
| `/roles` | `router.use(authGuard, requirePermission("applications.view"))` (`roles.router.ts:34`) + `roles.create/update/delete` | `GET /public/discover`, `GET /public/:shareLink` (publics par conception) | — |
| `/applications` | `requirePermission(applications.view/decide, communications.send)` | `GET /role/:slug` (public) | `POST /public/:shareLink` (authGuard, n'importe quel connecté peut postuler, voulu ; middleware `console.log` de debug en `applications.router.ts:76`, Cosmétique) ; `GET /:id` = `requirePermissionOrPersonalWorkspace` |
| `/hr/dashboard` | `hrGuard = authGuard + applications.view` | — | — |
| `/institution` | mixte : `members.*`, `settings.edit`, `hrGuard` | `GET /invitations/public/:token` (renvoie le nom et le logo de l'entreprise et le titre du poste, acceptable) | `POST /create`, `GET /memberships`, `PATCH /me/active`, `GET /me/*`, `POST /join`, `/:id/join-request`, `/invitations/join/:token`, `POST /transfer-ownership`, `GET /departments`, `GET /job-positions`, `GET/PUT /availability/me`, `GET /availability/overlap`, `GET /members/:userId/availability`. Échantillon vérifié : filtrage par `institutionId` OK (`institution.controller.ts:2028-2044, 2051-2074`). `PUT /permissions/:role` n'a que `hrGuard` (applications.view), mais le contrôleur exige `members.roles` et un rang strictement supérieur (`institution.controller.ts:1479-1499`) : OK |
| `/match` | `authGuard + applications.view` (`matching.router.ts:12`) | — | — |
| `/interviews` | `router.use(authGuard, requirePermission("interviews.manage"))` (`interviews.router.ts:94`) | `POST /send-reminders` (contrôle `X-Cron-Secret` dans le contrôleur, `interviews.controller.ts:983-988`, OK), `GET /booking/:token`, `POST /booking/:token/confirm` | — |
| `/decisions` | `applications.decide` / `applications.view` | — | — |
| `/offers` | `offers.manage` | `GET /public/:token`, `POST /public/:token/{accept,reject,counter}`, `POST /sign/:token` (jeton = secret) | `POST /:id/{counter,accept,reject}` (double acteur ; `assertOfferAccessByUser` vérifie candidat propriétaire **ou** institution + `offers.manage` : `offers.service.ts:77-113`, OK) |
| `/onboarding` | `onboarding.manage` pour les templates et la vérification | `POST /documents/sign/:token` | `GET /checklists/:applicationId`, `PATCH /tasks/:taskId/status`, `POST /documents/presign-upload`, `/documents/complete` (contrôle candidat ou institution + permission, OK : `onboarding.controller.ts:293-310, 380-402, 466-490, 543-571`) ; **`POST /documents/:id/signing-chain/:position/sign` et `/reject` : ❌ voir 4.3 (A1)** |
| `/communications` | `communications.send` | `POST /webhooks/resend` (`requireWebhookSecret`) | — |
| `/analytics` | `analytics.view` | — | — |
| `/individuals` | `requirePersonalWorkspace` | `GET /public/profile/:token` | — ; `GET /:userId/profile` = `applications.view` + lien candidature/membre (`individuals.controller.ts:490-510`, OK) |
| `/vault` | `requirePersonalWorkspace` (filtre `individual_profile_id`, `vault.controller.ts:131-138, 192-199, 399-415, 553-558`, OK) | `GET/POST /endorse/:token` | — |
| `/prep` | `requirePersonalWorkspace` (filtre `individual_profile_id` / `candidate_id`, `prep.controller.ts:38-55, 145-165`, OK) | — | — |
| `/messages` | **authGuard seul** | — | les 4 routes ; `assertParticipant` exige candidat propriétaire **ou** membre actif + `applications.view` (`messages.controller.ts:33-67`, OK). `markRead` marque aussi les messages **internes** comme lus quand c'est le candidat qui l'appelle (`:276-281`, Mineur) |
| `/waves` | `authGuard + interviews.manage` (`waves.router.ts:56`), service `assertWaveHRAccess` | `GET /booking/:token`, `POST /booking/:token/confirm` | — |
| `/employees` | `router.use(authGuard)` + `employees.view/manage` | — | `PATCH /:userId/reviews/:reviewId/acknowledge` (exige `user.id === userId` + institution, `employees.controller.ts:262-282`, OK) |
| `/notifications` | `router.use(authGuard)` | — | toutes, filtrées par `user_id` (`notifications.controller.ts:48-55`, OK) |
| `/leave` | `router.use(authGuard)` + `employees.view/manage` | — | `GET /requests/me`, `POST /requests`, `DELETE /requests/:id`, `GET /balance/:userId` (contrôle `employees.view` si autre utilisateur), `GET /policies` (`leave.controller.ts:69-93, 160-206`, OK) |
| `/offboarding-hr` | `authGuard` + `employees.view/manage` | — | — |
| `/payroll` | `payroll.view/manage` (HR n'a pas `payroll.view` par défaut) | — | — (filtres `institution_id` vérifiés : `payroll.controller.ts:51-62, 172-195, 204-222`) |
| `/webhooks` | `authGuard + settings.edit` | — | — |
| `/goals` | `router.use(authGuard)` + `goals.view/manage` | — | `POST /:id/validate`, `/:id/commit`, `/:id/session/responses` (`guardGoalAccess(id, institutionId)`, `goals.controller.ts:375-528`, OK) |
| `/retention` | `retention.view` | — | — |
| `/learning` | `router.use(authGuard)` + `learning.manage` | — | `GET /my-plan`, `PATCH /my-plan/activities/:actId` (filtre `employee_user_id`, `learning.controller.ts:285-306`, OK) |
| `/compensation` | `router.use(authGuard)` + `compensation.manage` (**HR l'a par défaut** : `permissions.middleware.ts:245`, donc l'accès aux salaires est ouvert à tout RH ; choix produit à confirmer) | — | — |
| `/cv-studio` | `requirePersonalWorkspace` ; `/hr/*` = `applications.view` + filtre institution (`cv-studio.controller.ts:202-216`) | — | — |
| inline `app.ts:156-162` | `/candidates/:candidateId/interviews/history[/enriched]` = `authGuard + applications.view`, filtre `roles.institution_id` (`interviews.service.ts:3238-3240`) | — | — |
| `/openapi.json`, `/api-docs` (`app.ts:166-190`) | aucune, **hors production seulement** | oui (dev) | — |

**Aucune route sans auth n'expose ou ne modifie de données non publiques**, hors jetons secrets par conception et `/health` (fuite mineure de config).

### 4.3 IDOR / isolation multi-tenant (échantillon des contrôleurs à risque)

| Id | Endpoint | Constat | Sévérité |
|---|---|---|---|
| **A1** | `POST /onboarding/documents/:id/signing-chain/:position/sign` (`onboarding.controller.ts:753-830`) et `…/reject` (`:836-875`) | Route en `authGuard` seul (`onboarding.router.ts`). `signDocument` vérifie l'adhésion à **sa propre** institution et le rôle du signataire, mais **jamais** que `document_signers.document_id` appartient à cette institution. `rejectSignerStep` ne vérifie **ni l'institution, ni le rôle, ni le signataire désigné** : tout membre (même sans `onboarding.manage`) d'une entreprise A peut **rejeter** ou **signer** une étape d'un document de l'entreprise B s'il connaît l'UUID du document. Atténuation : UUID difficiles à deviner. | **Majeur** |
| **A2** | `GET /interviews/:id` (`interviews.controller.ts:57-97`) | `institutionId` est lu (`:61-62`) puis **jamais utilisé** : `.eq("id", id).single()` sans filtre. Exposés : nom, type, date, lien de visio, lieu, noms **et emails** des intervieweurs d'une autre entreprise. Toutes les autres fonctions d'entretien passent par le service, qui vérifie l'institution (`assertInterviewAccessHR`, `interviews.service.ts:783-830`). | **Majeur** |
| **A3** | `GET /applications/:id/share-link` (`applications.controller.ts:446-461`) | Aucun filtre institution ni propriété (toutes les autres fonctions du fichier utilisent `assertHROwnership`). Ne fuit que `share_link`. | **Mineur** |
| OK | `GET /applications/:id` | Candidat propriétaire ou institution active égale à celle de la candidature (`applications.controller.ts:124-150`) | — |
| OK | autres routes `applications/*` | `assertHROwnership` / `assertCandidateOwnership` (`:22-44, 289, 347, 372-375, 415-418, 472, 530, 581, 626, 656, 727, 748`) | — |
| OK | offres (`assertOfferInstitution`, `assertOfferAccessByUser`), décisions (`assertAppInInstitution`, `decisions.controller.ts:60-89…`), employés (`employees.controller.ts:58-80`), paie, messages, vault, individuals, rôles (`roles.controller.ts:179-197, 321-325`), waves, rétention, compensation | Filtres présents | — |

Non vérifié de façon exhaustive : `institution.controller.ts` (~2 300 lignes) et `interviews.service.ts` (~3 900 lignes), seulement par échantillon. Je n'ai pas pu tester les IDOR par requête réelle : il faudrait des jetons de deux entreprises différentes, et cela impliquerait des écritures, ce qui est interdit.

### 4.4 Frontend : qui exécute quoi, et ce qui est accessible

**Constat principal (preuve directe) : `FrontEnd/middleware.ts` est actif et `FrontEnd/src/proxy.ts` ne l'est pas.** Les `AGENTS.md` affirment l'inverse.

- `.next/dev/server/middleware-manifest.json` : le matcher compilé est `/((?!api|_next|favicon.ico|robots.txt|sitemap.xml|.*\\..*).*)`, soit **celui de `middleware.ts:91`**, pas celui de `proxy.ts:66`.
- Le chunk edge `.next/dev/server/edge/chunks/[root-of-the-server]__13uyz5j._.js` contient `[project]/middleware.ts` et `MARKETING_PATHS`, et **aucune** occurrence de `SUSPICIOUS_PATTERNS` (propre à `proxy.ts`).
- Preuves comportementales (curl, sans cookie) :
  - `GET /` → `307 location: /en` + `set-cookie: NEXT_LOCALE=en`. Cela vient de `middleware.ts:15` (`MARKETING_PATHS` contient `/`) et `:46-48` (anglais par défaut pour les pages marketing sans cookie). **C'est donc `middleware.ts` qui fait la redirection `/` → `/en`.** Avec `Cookie: NEXT_LOCALE=fr`, on obtient `/fr`.
  - `GET /company/dashboard` → `307 /fr/company/dashboard` (redirection de locale). `proxy.ts` aurait renvoyé vers `/login?from=…&role=hr`.
  - `GET /fr/test.php` → **404**. `proxy.ts:31` aurait renvoyé **400** (`/\.php$/i`).
- Le libellé `proxy.ts: 3ms` des logs Next 16 est vraisemblablement le nom générique de la phase middleware/proxy dans Next 16. **Hypothèse non vérifiée** ; le bundle, lui, est sans ambiguïté. Je n'ai pas non plus vérifié pourquoi Next retient `middleware.ts` à la racine plutôt que `src/proxy.ts`.

Conséquences :
1. **Aucune garde d'auth côté serveur Next.** Sans cookie, `GET /fr/company/dashboard`, `/fr/company/payroll`, `/fr/company/employees`, `/fr/company/settings/permissions`, `/fr/candidate/dashboard`, `/fr/candidate/vault`, `/fr/admin`, `/fr/admin/users` et `/fr/company/recruitment/roles/x/pipeline.bak` renvoient tous **200**. Même si `proxy.ts` était actif, il ne protégerait rien : `HR_ROUTES` (`proxy.ts:14`) teste `pathname.startsWith("/company/dashboard" | "/roles" | "/applications" | "/institution")`, ce qui ne matche **jamais** un chemin préfixé `/fr/…` ou `/en/…`, et `/roles`, `/applications`, `/institution` sont d'anciennes routes inexistantes. `proxy.ts` est du code mort trompeur. **Majeur** (documentation fausse + défense en profondeur absente). Les données restent protégées par le backend.
2. `AGENTS.md` (« Pièges connus ») et `FrontEnd/AGENTS.md:22` sont **à corriger**, ainsi que le commentaire de `src/lib/i18n.ts:122-126`, qui est en réalité exact.

Gardes client :
- **Il n'y a pas de layout `/company`**, et `AppShell` (`components/AppShell.tsx:106`) affiche les enfants **sans shell** quand `!user`, sans rediriger. Chaque page doit se protéger elle-même. Par heuristique (recherche de `useRequireInstitution`, `ROUTES.login`, `createAuthRedirect`, `RequireCompanyAccess`, `active.kind`, `router.replace`), **24 pages sur 65** de `/company` et `/candidate` n'ont **aucun motif de garde**, notamment `company/analytics`, `company/payroll`, `company/employees`, `employees/[userId]`, `employees/leave`, `recruitment/offers`, `recruitment/offers/[id]`, `recruitment/applications/[id]` (+ `candidate`, `report`, `sorting`, `email-preview`), `recruitment/onboarding`, `settings/organization`, `candidate/learning`, `candidate/onboarding` et `candidate/settings`. Un visiteur non connecté y voit un squelette ou un état vide, car les appels API renvoient 401. **Mineur** (UX), et il reste à confirmer en navigateur (Partie B) que certaines ne se protègent pas indirectement via un composant enfant.
- `RequireCompanyAccess` (`components/RequireCompanyAccess.tsx`, `lib/companyAccess.ts`) n'est utilisé que sur 5 pages : `settings/hr/layout.tsx:12`, `settings/permissions/layout.tsx:12`, `recruitment/interviews/page.tsx:444`, `recruitment/roles/page.tsx:9`, `recruitment/applications/page.tsx:228`. Depuis la simplification des rôles, toutes les règles sauf `permissions` valent « tous les rôles entreprise ». La garde sert donc surtout à bloquer un **candidat**, qui obtient « Accès refusé ». Son lien de retour `href={ROUTES.company.dashboard}` n'a pas de `localizePath` (Cosmétique).
- **Mauvais rôle → `/admin`** : `app/admin/layout.tsx:33-44` ne refuse que `data === null || isAuthError`. Pour un utilisateur connecté non super-admin, `/admin/stats` répond 403 « Access denied. Super admin required. » et `apiFetch` renvoie `{ isPermissionError: true }` (`lib/apiHelper.ts:177-181`), un objet truthy. **La garde passe et le shell admin s'affiche** (navigation Utilisateurs/Entreprises/Métriques) ; les données restent bloquées par le backend (403). C'est le piège n°4 d'`AGENTS.md` ; il faudrait `isApiSuccess(res)`. En plus, `router.replace(ROUTES.login)` est fait sans `localizePath`. **Mineur** (fuite visuelle seulement, à confirmer en navigateur).
- **Mauvais rôle → `/candidate/*`** : `app/candidate/layout.tsx` est un simple passe-plat. Un Owner ou un RH peut ouvrir les pages candidat ; il verra son propre espace personnel (scopé utilisateur côté backend). Sans risque.
- **Candidat → `/company/*`** : les pages non gardées s'affichent avec des erreurs 403 côté API (`requirePermission` → « not linked to any institution »).

---

## 5. Code mort côté UX (pages sans lien)

Méthode : les 88 `page.tsx` ont été confrontés aux usages de `ROUTES.*`, des helpers `*Path()` de `lib/routes.ts`, des `href`/`router.push` en dur, à `Sidebar.tsx`, `TopBar.tsx` (menus), `BottomTabBar.tsx`, `NotificationBell.tsx` (`router.push(notif.link)`, `:88`) et aux liens générés par le backend (emails/notifications : `notifications.service.ts:21-27`, `vault.controller.ts:318`, `offers.controller.ts:530,1201`, `waves.service.ts:555`, `institution.controller.ts:1100,1289`, `auth.controller.ts:372,588`). Les entrées de `TopBar.tsx:31-67` (fil d'Ariane) et de `AppShell.tsx:20-46` (liste des routes publiques) **ne comptent pas comme liens**.

### 5.1 Pages orphelines (aucun lien trouvé)

| Page | Constat | Sévérité |
|---|---|---|
| `/company/interviewer` | Sortie de la sidebar (« merged into Entretiens », `Sidebar.tsx:181`), toujours routable. Seule référence : le fil d'Ariane `TopBar.tsx:43` | Mineur |
| `/company/recruitment/cv-studio` | CV Studio RH (les endpoints backend `/cv-studio/hr/*` existent). Seule référence : sa propre redirection de login (`cv-studio/page.tsx:99`) | **Mineur** (fonctionnalité invisible) |
| `/company/settings/integrations` | `ROUTES.company.settings.integrations` n'est jamais utilisé | Mineur |
| `/company/settings/webhooks` | `ROUTES.company.settings.webhooks` n'est jamais utilisé. Le module backend `/webhooks` est complet mais inaccessible depuis l'UI | **Mineur** (fonctionnalité invisible) |
| `/company/settings/dashboard` | Page de redirection (`InstitutionDashboardRedirectPage`) sans lien | Cosmétique |
| `/candidate/learning` | `ROUTES.candidate.learning` n'est jamais utilisé | Mineur |
| `/candidate/prep` | Préparation d'entretien : n'est ni dans la sidebar candidat (`Sidebar.tsx:282-292`) ni dans le dashboard. Seules références : `TopBar.tsx:59` (fil d'Ariane) et sa propre redirection de login. Les erreurs 18 et 33 l'ont pourtant corrigée | **Mineur** (fonctionnalité corrigée mais introuvable) |
| `/company/recruitment/roles/[id]/evaluate/[appId]` | Aucun lien ni helper | Mineur |
| `/company/recruitment/roles/[id]/pipeline.bak` | Ancienne version, compilée et **routable** (200 sans auth sur `/fr/company/recruitment/roles/x/pipeline.bak`) | Mineur |

### 5.2 Pages accessibles seulement par un chemin détourné

| Page | Seul point d'entrée |
|---|---|
| `/candidate/offers`, `/candidate/onboarding` | Notifications in-app (`notifications.service.ts:21,23` → `NotificationBell.tsx:88`) ; absentes de la sidebar candidat |
| `/candidate/messages` | `BottomTabBar` (mobile) `:41`, `TopBar.tsx:312`, lien contextuel du dashboard `:414`. Commentaire explicite « Messages hidden » dans `Sidebar.tsx:290` : **pas d'accès desktop par menu** |
| `/candidate/reflection/[interviewId]` | Dashboard candidat, entretien terminé (`candidate/dashboard/page.tsx:419`) |
| `/company/recruitment/applications` (liste) | Retirée de la sidebar (`Sidebar.tsx:179`) ; atteignable par `BottomTabBar.tsx:47` (mobile), le menu `TopBar.tsx:170` et des liens de retour dans `ApplicationPanel` |
| `/company/settings/teams` | Un seul lien dans `settings/hr/page.tsx:788` |
| `/company/settings/organization` | Un seul lien dans `employees/OrgChart.tsx:178` |
| `/company/settings/join` | `window.location.assign` dans `settings/onboarding/page.tsx:42` |
| `/workspaces/new` | Un bouton du dashboard entreprise (`company/dashboard/page.tsx:126`) |
| `/auth/callback` | Redirection OAuth Google (`auth.controller.ts:372`), normal |
| `/candidate/endorse/[token]`, `/waves/booking/[token]`, `/offers/public/[token]`, `/company/recruitment/offers/sign/[token]`, `/join/[token]`, `/public/profile/[token]`, `/company/recruitment/interviews/book/[token]` | Liens par email ou jeton, normal |

### 5.3 Fonctionnalités présentes dans le code mais non exposées

- Les webhooks sortants (backend complet, `webhooks.router.ts`) n'ont pas d'entrée UI.
- Le CV Studio RH (`/cv-studio/hr/*` + page) n'a pas d'entrée UI.
- Le kanban « Décisions » a été retiré de la sidebar (`Sidebar.tsx:182`) ; les endpoints `GET /decisions/queue` et `/action-queue` existent toujours. Je n'ai pas vérifié s'ils sont encore consommés.
- `ROUTES.candidatesHR`, `ROUTES.company.recruitment.root`, `ROUTES.company.settings.root` et `ROUTES.talents` ne sont jamais utilisés (constantes mortes que knip ne détecte pas, puisque l'objet `ROUTES` est utilisé).

### 5.4 Liens sans préfixe de locale (piège documenté)

On compte **114** `href={ROUTES.…}` ou `href={…Path(…)}` et **79** `router.push/replace(ROUTES.…|…Path(…))` sans `localizePath`, contre 53 appels `localizePath(` dans `app/` et `components/`. Exemples : la sidebar candidat entière (`Sidebar.tsx:283-291`), `ApplicationPanel.tsx:382,432,458`, `goals/page.tsx:81,114,122`, `RequireCompanyAccess.tsx`, `admin/layout.tsx`. Impact réel limité : `middleware.ts` redirige les URL sans préfixe (307 + cookie), et `getClientLocale` retombe sur le cookie `NEXT_LOCALE` (`lib/i18n.ts:67-74`), donc la langue est conservée. Mais l'URL perd `/fr` ou `/en` en navigation client (les requêtes RSC ne sont pas redirigées, `middleware.ts:52-59`), ce qui donne des URL copiées sans locale et des 307 en plus. **Mineur**.

---

## 6. Autres constats

| Constat | Preuve | Sévérité |
|---|---|---|
| Numéros de migration en double (`029`, `033`, `045`, `050`, `068`/`068b`, `075`) : l'ordre d'application devient ambigu | `ls Backend/supabase/migrations` (148 fichiers) | Mineur |
| `GET /roles/public/discover?limit=1` renvoie quand même 9 éléments : paramètre ignoré ou plancher minimal (intention non vérifiée) | sonde curl | Cosmétique |
| `next.config.mjs:48,64` réécrit `/de` et `/pt`, que `i18n.ts` ne gère pas | déjà signalé dans `FrontEnd/AGENTS.md` | Cosmétique |
| Les tests Jest chargent le vrai `Backend/.env` : des tests « unitaires » qui feraient un appel réseau toucheraient staging (aucun appel constaté) | `be-jest.log` « injecting env (17) from .env » | Mineur |
| Index `erreurs/00` : la ligne « Corrigé dans `FrontEnd/middleware.ts` » est **juste** ; c'est `AGENTS.md` qui est faux | §4.4 | Doc |

---

## 7. Ce que je n'ai pas pu vérifier

- Le comportement authentifié (aucun jeton utilisé) : les IDOR A1, A2 et A3 sont établis par **lecture de code**, sans exploitation réelle.
- `next build` : non lancé, pour protéger le `.next` du serveur de dev.
- L'état exact du schéma staging au-delà de ce que montrent les logs (`code_salt` et `purge_email_otps` absents). Les migrations 140, 142 et 144 sont supposées absentes d'après erreurs/02, sans test direct de ma part.
- Le rendu réel des 24 pages « sans garde » et de `/admin` pour un non-admin : à confirmer par les agents 1 et 2.
- La raison pour laquelle Next 16 charge `middleware.ts` (racine) plutôt que `src/proxy.ts`.

---

## 8. Pistes pour la Partie B (synthèse)

Points à recouper avec les rapports navigateur des agents 1 et 2 :
1. L'inscription échoue-t-elle en navigateur sur le 500 de S1 ? Le message affiché est-il compréhensible ?
2. Un RH ou un candidat qui ouvre `/fr/admin` voit-il le shell admin (S6) ?
3. `/candidate/prep`, `/candidate/messages` (desktop) et `/company/recruitment/applications` sont-ils trouvables sans URL directe (§5) ?
4. Les URL perdent-elles le préfixe `/fr` après navigation dans la sidebar candidat (§5.4) ?
5. Le dashboard entreprise met-il plus de 2 s à charger (double-fetch §2.4, `/auth/login` > 2 s) ?
6. Les flux corrigés (erreurs 10, 12, 17, 19, 21, 22, 31, 34, 35) se comportent-ils comme décrit ?
