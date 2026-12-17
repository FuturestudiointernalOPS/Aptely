# 22 — Libellés bruts scorecard/décision, contradiction `Grilles disponibles (0)` et redirection offre sans `/fr`

## Problème (symptômes exacts)
1. Sur la page notes/scorecard, `ScorecardPanel` affiche les statuts bruts `NONE`, `DRAFT`, `SUBMITTED`, le badge `REQ` au lieu d'« OBLIG. », et titre **`Grilles disponibles (0)`** juste sous **`1/1 grilles soumises`**.
2. Après soumission d'une offre depuis `ApplicationPanel`, la redirection envoie vers `/company/recruitment/offers/<id>` sans préfixe de locale (`/fr`).
3. Dans `DecisionRatifier` et le récapitulatif de décision d'`ApplicationPanel`, les enums bruts `ACCEPT` / `APPROVED` s'affichent au lieu de `Accepter` / `Approuvée`.

## Étapes pour reproduire
1. Soumettre une scorecard sur `/fr/company/recruitment/applications/[id]/interview/notes/[interviewId]`.
2. Proposer puis ratifier une décision sur `/fr/company/recruitment/applications/[id]`, puis créer une offre depuis la modale.

## Cause racine
- `ScorecardPanel.tsx` n'appliquait pas de mapping i18n sur `myScorecardStatus` ni `card.status`, et le libellé générique `interview.scorecard.panel.available` correspondait uniquement aux *autres* évaluateurs (`others`).
- `DecisionRatifier.tsx` et `ApplicationPanel.tsx` rendaient `decision.action` et `decisionState.ratification.status` bruts, et `ApplicationPanel.tsx` omettait `localizePath(..., locale)` sur `router.push(offerPath(...))`.

## Correction appliquée
- **`ScorecardPanel.tsx`** : traduction des statuts `NONE` / `DRAFT` / `SUBMITTED` / `ARCHIVED`, et clarification dans `fr.json`/`en.json` (`Grilles des autres évaluateurs`).
- **`DecisionRatifier.tsx`** & **`ApplicationPanel.tsx`** : traduction des actions (`Accepter`/`Rejeter`/`En attente`) et statuts de ratification (`Approuvée`/`Révision demandée`/`Rejetée`), et ajout de `localizePath(offerPath(result.offer.id), locale)`.
- **`fr.json`** : `interview.notes.interviewerRole.mandatoryShort` passé de `REQ` à `OBLIG.`.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : 6 fichiers, 23 tests OK, `i18n OK: 4496 keys`.
- Rejeu navigateur sur `/interview/notes/[id]`, décision et création d'offre.

## Statut
**Corrigé**.
