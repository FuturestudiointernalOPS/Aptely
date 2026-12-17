# 24 — Re-génération lente des questions au rechargement (> 6 s), tiroir ADN et libellés résiduels

## Problème (symptômes exacts)
1. À chaque rechargement de `/fr/company/recruitment/applications/[id]/interview/notes/[interviewId]`, un nouvel appel `POST /interviews/:id/questions/generate-during` était déclenché (`9068 ms`, `6521 ms` > 5 s) même lorsque les questions avaient déjà été générées.
2. Libellés encore en anglais ou bruts : `Scorecard submitted`, `Edit`, `STRONG_YES` (badge recommandation IA), `OFFER_CREATED`, `Action: ACCEPT` (Fil de décision), et `DATE DE DÉBUT : 2027-01-04` au format ISO brut sur la page d'offre.
3. L'animation CSS `drawerSlideIn` sur `SlideOverDrawer` plaçait temporairement le bouton « Fermer » hors du viewport (`x > 1920`) pendant 250 ms à l'ouverture.

## Étapes pour reproduire
1. Recharger `/fr/company/recruitment/applications/[id]/interview/notes/[interviewId]` après une première visite.
2. Observer les libellés de la scorecard soumise, du résumé IA, du fil de décision et de la date de début d'offre.

## Cause racine
- `notes/[interviewId]/page.tsx` ne vérifiait pas `getInterviewerQuestionPack()` avant d'appeler `generateDuringInterviewQuestions()`, et ne traduisait pas `summary.recommendation`.
- `fr.json`/`en.json` ne contenaient pas les clés `interview.scorecard.panel.submitted` et `interview.scorecard.panel.edit`.
- `ApplicationPanel.tsx` ne mappait ni `OFFER_CREATED` ni `payload.action` dans le fil de décision.
- `offers/[id]/page.tsx` affichait `form.startDate` brut sans `formatOfferDate`.
- `SlideOverDrawer.tsx` utilisait `animation: drawerSlideIn` (`translateX(100%)`).

## Correction appliquée
- **`FrontEnd/src/app/company/recruitment/applications/[id]/interview/notes/[interviewId]/page.tsx`** : lecture préalable via `getInterviewerQuestionPack` (GET rapide) avant toute génération IA, et traduction de `summary.recommendation`.
- **`FrontEnd/src/components/ApplicationPanel.tsx`** : mapping i18n de `OFFER_CREATED`/`OFFER_SENT`/`OFFER_ACCEPTED`/`OFFER_REJECTED` et de `payload.action`.
- **`FrontEnd/src/app/company/recruitment/offers/[id]/page.tsx`** : formatage de `startDate` avec `formatStartDate`.
- **`FrontEnd/src/components/ui/SlideOverDrawer.tsx`** : suppression du décalage initial `translateX(100%)` empêchant le clic immédiat sur « Fermer ».
- **`fr.json` / `en.json`** : ajout de toutes les clés manquantes.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : 6 fichiers, 23 tests OK, `i18n OK: 4510 keys`.

## Statut
**Corrigé**.
