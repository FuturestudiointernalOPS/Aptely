# 34 — Créneaux déjà passés proposés lors de la réservation et écran de confirmation sans date/heure

## Problème (symptômes exacts)
1. Sur la page publique de réservation candidat (`/fr/company/recruitment/interviews/book/<token>`), des créneaux déjà passés de la journée en cours (à partir de 09:00 alors qu'il était après 14:00) restaient proposés à la sélection.
2. Après confirmation d'un créneau, la carte « Entretien confirmé » affichait le lien de réunion mais ne rappelait ni la date ni l'heure confirmées.

## Étapes pour reproduire
1. Proposer une plage horaire (`POST /interviews/:id/propose-window`) dans l'après-midi à partir de l'heure courante.
2. Ouvrir `/fr/company/recruitment/interviews/book/<token>` côté candidat et observer les premiers créneaux du jour courant, puis confirmer un créneau.

## Cause racine
- `Backend/src/modules/interviews/interviews.service.ts` (`buildFallbackSlots`) initialisait `cursor` à `09:00` du jour de départ (`start.setHours(9, 0, 0, 0)`) et ajoutait chaque créneau ouvré sans vérifier `cursor.getTime() >= Math.max(fromDate.getTime(), Date.now())`.
- `FrontEnd/src/app/company/recruitment/interviews/book/[token]/BookingSlotPicker.tsx` ne conservait que `meetingLink` dans l'état `success` au lieu de mémoriser également le créneau confirmé.

## Correction appliquée
- **`Backend/src/modules/interviews/interviews.service.ts`** : filtrage des créneaux de repli avec `cursor.getTime() >= Math.max(fromDate.getTime(), Date.now())`.
- **`FrontEnd/src/app/company/recruitment/interviews/book/[token]/BookingSlotPicker.tsx`** : mémorisation et affichage de la date/heure confirmées + fuseau horaire dans la carte de confirmation.

## Vérification
- `cd Backend && npx tsc --noEmit && NODE_ENV=test npx jest --forceExit` : 4 suites, 62 tests OK.
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : 6 fichiers, 23 tests OK, `i18n OK: 4480 keys`.

## Statut
**Corrigé**.
