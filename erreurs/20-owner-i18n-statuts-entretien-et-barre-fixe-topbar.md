# 20 — Statuts d'entretien non traduits et interception des clics par la `TopBar` fixe

## Problème (symptômes exacts)
1. Plusieurs pages d'entretiens affichent des codes bruts en anglais dans l'interface française :
   - `/fr/company/recruitment/interviews` (onglet Tous les entretiens) : `SCHEDULED`, `COMPLETED`, `DRAFT`, `PENDING_CANDIDATE_BOOKING`.
   - Historique des entretiens (`InterviewHistory.tsx`) : `SCHEDULED`, `DRAFT`, `SUBMITTED`.
   - Planificateur (`InterviewScheduler.tsx`) : `TECH_REVIEW`, `CUSTOM`, `CULTURE_FIT`, et clé manquante `interview.scheduler.mustSendEmailFirst` rendant `"Send email before exit"`.
   - Page de réservation (`BookingSlotPicker.tsx`) : statut brut `PENDING_CANDIDATE_BOOKING` et formatage date passé avec `locale` court au lieu de `fr-FR`/`en-US`.
2. Lorsqu'un bouton en bas de page (ex. « Enregistrer la grille » dans `ScorecardTemplateEditor.tsx`) est ramené dans la zone visible par scroll, la barre supérieure fixe (`TopBar`, 52 px) recouvre la cible du clic et l'intercepte.

## Étapes pour reproduire
1. Naviguer vers `/fr/company/recruitment/interviews`, `/fr/company/recruitment/applications/[id]/interview` et `/fr/company/recruitment/interviews/book/<token>`.
2. Dans l'éditeur de grille d'évaluation, faire défiler vers « Enregistrer la grille » : la `TopBar` peut masquer le haut du conteneur scrollé.

## Cause racine
- `statusBadgeAll` dans `interviews/page.tsx`, les badges de `InterviewHistory.tsx`, `h.interviewType` et `statusLabel` dans `InterviewScheduler.tsx`, et `BookingSlotPicker.tsx` n'utilisaient pas les clés i18n.
- Le conteneur principal `overflow-y-auto` de `FrontEnd/src/components/AppShell.tsx` n'avait pas `scroll-pt-20` pour compenser la hauteur de `TopBar`.

## Correction appliquée
- **`FrontEnd/src/components/AppShell.tsx`** : ajout de `scroll-pt-20` sur le conteneur `overflow-y-auto`.
- **`FrontEnd/src/app/company/recruitment/interviews/page.tsx`**, **`InterviewHistory.tsx`**, **`InterviewScheduler.tsx`**, **`BookingSlotPicker.tsx`** : traduction de tous les statuts, types d'entretien et messages, et ajout des clés manquantes dans `fr.json` et `en.json`.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : 6 fichiers, 23 tests OK, `i18n OK: 4478 keys`.
- Rejeu navigateur sur `/fr/company/recruitment/interviews`, le planificateur d'entretien et l'éditeur de grille.

## Statut
**Corrigé**.
