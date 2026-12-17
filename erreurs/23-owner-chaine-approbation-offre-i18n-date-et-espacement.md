# 23 — Chaîne d'approbation d'offre : statuts bruts, date US et espacement du compteur

## Problème (symptômes exacts)
Sur `/fr/company/recruitment/offers/[offerId]`, le composant `OfferApprovalChain` affiche :
1. `Chaîne d'approbation(1/2 approuvées)` sans espace avant la parenthèse dans le texte rendu.
2. Les statuts bruts en anglais (`APPROVED`, `PENDING`, `REJECTED`) sur les étapes.
3. La date de décision au format américain (`12/4/2026` au lieu de `04/12/2026`).

## Étapes pour reproduire
1. Créer une offre pour une candidature acceptée et ouvrir la page de détail de l'offre.
2. Configurer une chaîne d'approbation (`Owner` -> `RH`) et approuver l'étape 1.

## Cause racine
`FrontEnd/src/components/OfferApprovalChain.tsx` affichait `step.status` brut, appelait `toLocaleDateString()` sans paramètre de locale (`fr-FR` / `en-US`), et ne séparait pas le titre du compteur par un espace texte.

## Correction appliquée
- **`FrontEnd/src/components/OfferApprovalChain.tsx`** : ajout de l'espace avant le compteur, traduction des statuts via `approvalChain.status.*`, et formatage `toLocaleDateString(locale === "fr" ? "fr-FR" : "en-US")`.
- **`fr.json` / `en.json`** : ajout de `approvalChain.status.approved`, `approvalChain.status.rejected`, `approvalChain.status.pending`.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : 6 fichiers, 23 tests OK, `i18n OK: 4496 keys`.
- Rejeu navigateur sur la page de l'offre créée.

## Statut
**Corrigé**.
