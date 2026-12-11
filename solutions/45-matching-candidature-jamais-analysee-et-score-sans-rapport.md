# Solution 45 — Matching IA : analyse automatique des nouvelles candidatures, relance pendant un run, score toujours accompagné d'un rapport

**Fiche problème :** [`erreurs/45-matching-candidature-jamais-analysee-et-score-sans-rapport.md`](../erreurs/45-matching-candidature-jamais-analysee-et-score-sans-rapport.md)
**IDs :** N1, A1-07, N2, A1-05
**Commit :** _à compléter_
**Statut :** **En cours** (fiche à compléter à réception du compte-rendu de l'agent)

## Le problème en une phrase
Une candidature envoyée par le lien public n'était jamais analysée, une candidature arrivée pendant une analyse était ignorée, et un score pouvait exister sans rapport (ou valoir 0 à cause d'une panne).

## Cause racine
- Insertion en `PENDING` alors que `runMatching` ne traite que les `ANALYSING` (`applications.public.controller.ts:322-324` / `matching.service.ts:406-411`).
- Run déjà actif pour la fiche de poste → nouvel appel ignoré, sans relance (`matching.service.ts:367-371`).
- Score écrit avant le rapport (`:513-516` puis `:637-647`) ; échec transformé en `FINISHED` + 0 (`:544-547`).

## Solution apportée
_À compléter :_
- [ ] Statut d'insertion ou sélection des `PENDING` par `runMatching` (choix retenu et pourquoi)
- [ ] Comportement quand un run est déjà actif (remise en file, drapeau de relance, job de rattrapage ?)
- [ ] Ordre / atomicité de l'écriture score + rapport
- [ ] Traitement des échecs (nouveau statut ? migration additive ?)

## Fichiers modifiés
_À compléter._ Pressentis (modifications non commitées au 11/12 15h30) :
- `Backend/src/modules/applications/applications.public.controller.ts`
- `Backend/src/modules/matching/matching.service.ts`

## Commit
_À compléter._

## Comment vérifier
**Automatique** — _à confirmer_ : `Backend/tests/unit/matching-public-apply.test.ts`, `Backend/tests/unit/matching-service.test.ts` (`cd Backend && npm test`).

**Manuel** — _à compléter_. Proposition :
1. Postuler via un lien public avec un compte candidat de test.
2. Côté entreprise, la candidature passe en analyse puis affiche un score **et** un rapport, sans clic sur « évaluer ».
3. Envoyer deux candidatures rapprochées sur la même fiche : les deux sont analysées.
4. Simuler une panne IA (clé invalide en local) : la candidature n'affiche pas un score de 0.

## Limites et suites
_À compléter._ Déjà identifié : le libellé « IA en attente » et le rapport contradictoire (A1-06) sont traités à part (fiche `erreurs/55`, Reporté) ; le score visible côté candidat dépend d'une décision produit (fiche `erreurs/56`).
