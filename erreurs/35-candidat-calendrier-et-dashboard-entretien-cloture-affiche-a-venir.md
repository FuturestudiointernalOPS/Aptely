# 35 — Calendrier et tableau de bord candidat : entretien clôturé (`COMPLETED`) affiché comme à venir

## Problème (symptômes exacts)
Lorsque l'Owner clôture un entretien (`status: "COMPLETED"`), l'API candidat (`GET /individuals/me/applications/:appId/interview` et `GET /individuals/me/applications`) renvoie bien `COMPLETED` et le lien **Réflexion** apparaît, mais :
1. Sur `/fr/candidate/calendar`, la fiche événement continue d'afficher le badge **`ENTRETIEN`** au lieu de **`Terminé`**.
2. Sur `/fr/candidate/dashboard`, la carte affiche toujours **`ENTRETIEN`** et **`Entretien dans 3 jours (07/12/2026)`** tant que la date réservée est future.

## Étapes pour reproduire
1. Réserver un créneau futur côté candidat, puis clôturer l'entretien côté Owner (`PATCH /interviews/:id/complete`).
2. Ouvrir `/fr/candidate/dashboard` et `/fr/candidate/calendar`.

## Cause racine
- `FrontEnd/src/app/candidate/calendar/page.tsx` (`EventCard`) n'exploitait pas `ev.interviewStatus === "COMPLETED"` et affichait `Entretien` pour toute date non passée.
- `FrontEnd/src/app/candidate/dashboard/page.tsx` vérifiait `app.interview_scheduled_at` (calcul de jours restants) avant de vérifier `app.interview_status === "COMPLETED"`.

## Correction appliquée
- **`FrontEnd/src/app/candidate/calendar/page.tsx`** : affichage du badge `Terminé` (`interviewer.status.completed`) lorsque `ev.interviewStatus === "COMPLETED"`.
- **`FrontEnd/src/app/candidate/dashboard/page.tsx`** : affichage du badge et de l'état `Entretien terminé` (`individual.dashboard.interviewCompleted`) lorsque `app.interview_status === "COMPLETED"`.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : 6 fichiers, 23 tests OK, `i18n OK: 4510 keys`.

## Statut
**Corrigé**.
