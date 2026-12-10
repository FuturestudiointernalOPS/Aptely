# 14 — Analytiques RH : incohérence entre effectif actif (`0`) et indicateur de turnover (`Actifs : 1`)

## Problème (symptôme exact)
Sur `/fr/company/analytics`, lorsque l'entreprise ne compte aucun employé enregistré :
- Les cartes du haut affichent correctement `Effectif total : 0` et `Actifs : 0`.
- L'encart **TURNOVER (12 MOIS)** affiche `Actifs : 1` (au lieu de `0`).

## Étapes pour reproduire
1. Se connecter en Owner sur un espace de travail avec 0 fiche dans `employee_records`.
2. Ouvrir `/fr/company/analytics`.
3. Comparer la carte « Effectif total / Actifs » (`0`) avec la carte « TURNOVER (12 MOIS) » (`Actifs : 1`).

## Cause racine
Dans `Backend/src/modules/analytics/analytics.controller.ts` (`getHrTurnover`, ligne 228), le code calculait :
```ts
const avgHeadcount = rows.filter((e) => e.employment_status !== "TERMINATED").length || 1;
```
pour éviter une division par zéro lors du calcul de `turnoverRate`, puis renvoyait directement `currentHeadcount: avgHeadcount` dans la réponse JSON (ligne 248).

## Correction appliquée
- **`Backend/src/modules/analytics/analytics.controller.ts`** : séparation de `activeHeadcount` (effectif réel, pouvant être `0`) et du diviseur `divisor = activeHeadcount || 1` utilisé uniquement pour le calcul du taux, et renvoi de `currentHeadcount: activeHeadcount`.

```ts
const activeHeadcount = rows.filter((e) => e.employment_status !== "TERMINATED").length;
const divisor = activeHeadcount || 1;
const turnoverRate = Number(((terminatedLast12 / divisor) * 100).toFixed(1));
```

## Vérification
- `cd Backend && npx tsc --noEmit && NODE_ENV=test npx jest --forceExit` : succès (4 suites, 62 tests).
- Rejeu navigateur sur `/fr/company/analytics`.

## Statut
**Corrigé**.
