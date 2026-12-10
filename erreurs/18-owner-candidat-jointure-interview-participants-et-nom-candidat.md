# 18 — Jointure `interview_participants` / profils manquante côté Candidat et dans « Mes entretiens »

## Problème (symptômes exacts)
1. L'endpoint candidat `GET /individuals/me/applications/:appId/interview` retournait `interviewers: []`, empêchant le candidat de voir le nom de l'intervieweur (l'Owner) sur `/fr/candidate/prep`. En présence de plusieurs entretiens pour une même candidature, `.maybeSingle()` échouait également en 500.
2. Sur `/fr/candidate/prep`, la carte « Programme de l'entretien » n'était rendue qu'à l'intérieur de `{brief && ...}` : sans brief généré, aucun entretien ni bouton de choix de créneau n'apparaissait.
3. Dans l'onglet **« Mes entretiens »** (`/fr/company/recruitment/interviews`), tous les candidats s'affichaient avec le nom générique « Candidat » au lieu de leur nom complet.
4. `GET /interviews/:id` renvoyait `fullName: null` et `email: null` dans `interviewers`.

## Étapes pour reproduire
1. Planifier un entretien avec le compte Owner en tant qu'intervieweur pour une candidature.
2. Côté Owner : ouvrir `/fr/company/recruitment/interviews` (onglet Mes entretiens) -> le candidat apparaît comme « Candidat » ; inspecter `GET /interviews/:id` -> `fullName: null`.
3. Côté Candidat : ouvrir `/fr/candidate/prep` et sélectionner la candidature -> aucun intervieweur ni planning visible si aucun brief n'a été généré.

## Cause racine
- `Backend/src/modules/individuals/individuals.controller.ts` (`getMyApplicationInterview`) interrogeait la table obsolète `interviewers` au lieu de `interview_participants ( user_id, role, profiles!user_id ( full_name ) )` et n'ordonnait ni ne limitait la requête avant `.maybeSingle()`.
- `Backend/src/modules/interviews/interviews.controller.ts` (`getInterview`) sélectionnait `interview_participants(*)` sans joindre `profiles:user_id(full_name, email)`.
- `Backend/src/modules/interviews/interviews.service.ts` (`getAssignedToMeInterviews`) sélectionnait `applications!inner(candidate_id, role_id)` sans joindre `profiles!candidate_id(full_name)`, rendant `app?.profiles` toujours `undefined`.
- `FrontEnd/src/app/candidate/prep/page.tsx` plaçait la carte `interviewBrief` sous condition `{brief && ...}` et affichait `iv.role` brut (`MANDATORY`).

## Correction appliquée
- **`Backend/src/modules/individuals/individuals.controller.ts`** : lecture de `interview_participants ( user_id, role, profiles!user_id ( full_name ) )` (avec repli sur `interviewers`), `.order("created_at", { ascending: false }).limit(1).maybeSingle()`, et exposition de `booking_token` et `meeting_location`.
- **`Backend/src/modules/interviews/interviews.controller.ts`** : jointure `profiles:user_id(full_name, email)` dans `getInterview` et extraction propre des profils.
- **`Backend/src/modules/interviews/interviews.service.ts`** : ajout de `profiles!candidate_id(full_name)` dans `getAssignedToMeInterviews`.
- **`FrontEnd/src/app/candidate/prep/page.tsx`** : déplacement de la carte `interviewBrief` hors de `{brief && ...}`, ajout du bouton localisé « Choisir mon créneau » lorsque `status === "PENDING_CANDIDATE_BOOKING"`, et traduction du rôle participant (`Principal` / `Secondaire`).

## Vérification
- `cd Backend && npx tsc --noEmit && NODE_ENV=test npx jest --forceExit` : 4 suites, 62 tests OK.
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : 6 fichiers, 23 tests OK, `i18n OK: 4478 keys`.
- Rejeu navigateur côté Owner (« Mes entretiens ») et Candidat (`/fr/candidate/prep`).

## Statut
**Corrigé**.
