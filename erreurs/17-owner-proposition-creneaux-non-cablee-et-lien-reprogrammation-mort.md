# 17 — Proposition de créneaux au candidat non câblée, lien de reprogrammation mort et provider vidéo

## Problème (symptômes exacts)
1. Dans le planificateur d'entretien (`/fr/company/recruitment/applications/[id]/interview`), aucune action UI ne permet d'appeler `POST /interviews/:id/propose-window` pour laisser le candidat choisir lui-même un créneau (`PENDING_CANDIDATE_BOOKING`). Seule la confirmation directe (`SCHEDULED`) est accessible.
2. À l'étape 4 du planificateur, le modèle d'email candidat inclut systématiquement un « Lien de reprogrammation » pointant vers `/company/recruitment/interviews/book/<token>` (sans préfixe de locale `/fr` ou `/en`), alors que l'endpoint `GET /interviews/book/:token` rejette les entretiens déjà `SCHEDULED` (liste de créneaux vide).
3. Le provider par défaut (`selectedMeetingProvider`) est initialisé à `MANUAL` au lieu de `JITSI`, si bien qu'un entretien à distance confirmé sans URL manuelle n'obtient aucun `meeting_link`, tout en affichant « Appel vidéo (lien ci-dessous) » dans le mail.
4. Lorsqu'un candidat confirme via `confirmBooking`, `meeting_location` était écrasé à `null`, et le filtrage des horaires ouvrés dans `getBookingByToken` utilisait `getUTCHours()` au lieu du fuseau de l'entretien.

## Étapes pour reproduire
1. Aller sur `/fr/company/recruitment/applications/[id]/interview`.
2. Créer un entretien à distance avec l'Owner, passer à l'étape 2 : aucun bouton ne permet de proposer une fenêtre au candidat.
3. Confirmer un créneau (`SCHEDULED`) et inspecter le mail généré à l'étape 4 puis ouvrir le lien `/company/recruitment/interviews/book/<token>` généré : aucun créneau n'est disponible.

## Cause racine
- `FrontEnd/src/app/company/recruitment/applications/[id]/interview/InterviewScheduler.tsx` importait `interviewProposeWindowApi` sans l'exposer dans l'UI, initialisait `selectedMeetingProvider` à `"MANUAL"`, n'appliquait pas `localizePath` sur `interviewBookPath(bookingToken)`, et injectait toujours `bookingToken` dans le mail de confirmation `SCHEDULED`.
- `Backend/src/modules/interviews/interviews.service.ts` : `confirmBooking` remettait `meeting_location: null` et `getBookingByToken` comparait `d.getUTCHours()` aux bornes locales `workingHoursStart/End`.

## Correction appliquée
- **`FrontEnd/src/app/company/recruitment/applications/[id]/interview/InterviewScheduler.tsx`** :
  - Ajout de `proposeCandidateWindow()` et d'un bloc « Proposer des créneaux au candidat » à l'étape 2 appelant `POST /interviews/:id/propose-window`.
  - Initialisation de `selectedMeetingProvider` à `"JITSI"`.
  - Affichage du lien de réservation localisé (`localizePath(interviewBookPath(bookingToken), locale)`) à l'étape 4 lorsque `!scheduledAt && bookingToken`, avec modèle d'email adapté (`PENDING_CANDIDATE_BOOKING` vs `SCHEDULED` sans lien mort et sans mention « lien ci-dessous » si `meetingLink` est absent).
- **`Backend/src/modules/interviews/interviews.service.ts`** :
  - Préservation de `meeting_location` dans `confirmBooking` et génération Jitsi si entretien à distance sans lien.
  - Filtrage des heures ouvrées de `getBookingByToken` dans le fuseau `timezone` via `Intl.DateTimeFormat`.

## Vérification
- `cd Backend && npx tsc --noEmit && NODE_ENV=test npx jest --forceExit` : 4 suites, 62 tests OK.
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : 6 fichiers, 23 tests OK, `i18n OK: 4478 keys`.
- Rejeu navigateur E2E Owner → `propose-window` → réservation côté Candidat.

## Statut
**Corrigé**.
