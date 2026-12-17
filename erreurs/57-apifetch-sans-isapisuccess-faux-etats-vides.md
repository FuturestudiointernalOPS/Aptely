# 57 — Environ 40 appels `apiFetch` testés sans `isApiSuccess` : faux états vides et crashs possibles

**Date :** 2026-12-11 (suite de l'audit du 10/12/2026, constats S7 / P11 / P19)
**IDs de l'audit :** S7 (généralisation)
**Statut :** **Reporté**. Les cas signalés par l'audit (`/admin`, `/company/employees`, `apiCall`) sont corrigés (fiche 43).

## Le piège
`apiFetch` (`FrontEnd/src/lib/apiHelper.ts`) ne renvoie pas `null` sur 401/403 : il renvoie un objet **truthy** (`{ isAuthError: true }` ou `{ isPermissionError: true }`). Un test `if (res)` ou `!!res` le prend donc pour un succès. Conséquences observées pendant l'audit :
- objet d'erreur stocké comme données, puis crash au rendu (`/admin`, « Cannot read properties of undefined ») ;
- liste vide affichée au lieu de « Accès refusé » (`/company/employees`, « 0 employés »).

## Ampleur
Au 11/12/2026, environ **49 fichiers** de `FrontEnd/src` (hors tests) appellent `apiFetch(` sans jamais utiliser `isApiSuccess` (comptage `rg`, à affiner : tous n'ont pas forcément un test de vérité fautif). L'audit estimait ~40 usages à risque.

Commande pour retrouver la liste :
```bash
cd FrontEnd/src && rg -l "apiFetch\(" | xargs rg --files-without-match "isApiSuccess" | grep -v test
```

## Piste
Remplacer chaque `if (res)` / `!!res` / `res !== null` par `isApiSuccess(res)`, et traiter explicitement `isPermissionError` (écran `AccessDenied`) et `isAuthError` (redirection login). À plus long terme, envisager que `apiFetch` renvoie un type discriminé (`{ ok: true, data } | { ok: false, kind }`) pour que TypeScript empêche l'erreur.

## Statut
**Reporté.**
