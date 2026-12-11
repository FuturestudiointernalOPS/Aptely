# 43 — Gardes d'accès du front : pages protégées ouvertes sans session, crash `/admin`, faux états vides

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026)
**IDs de l'audit :** S6, S7, P11, P19, A1-18, P20
**Statut :** **Corrigé** (commit `e205d32`, Vague 1, agent 1D). Les ~40 autres usages d'`apiFetch` sans `isApiSuccess` : **Reporté** (fiche 57).
**Vérification navigateur (11/12/2026 vers 15h45) :** après déconnexion, `/fr/company/dashboard` redirige vers `/fr/login?redirect=…` (S6, A1-18). Les écrans « Accès refusé » (`/fr/admin`, `/fr/company/employees` en candidat) n'ont pas été rejoués.
**Solution :** [`solutions/43-gardes-front-acces-pages-protegees-et-apifetch.md`](../solutions/43-gardes-front-acces-pages-protegees-et-apifetch.md)

> Numéros de ligne au moment de l'audit (commit `89fa6df`).
> Rappel : ces gardes sont une **défense en profondeur**. L'autorisation réelle reste au backend (`authGuard` + permissions), qui renvoyait déjà 403 partout.

| ID | Symptôme observé | Cause (fichier:ligne) |
|---|---|---|
| S6 | Toutes les pages `/company`, `/candidate`, `/admin` répondent 200 sans aucun cookie (vérifié par curl). Seules 5 pages sur 65 utilisaient `RequireCompanyAccess`. | `FrontEnd/middleware.ts` ne gérait que la locale. `FrontEnd/src/proxy.ts:14` contenait une garde, mais ses `HR_ROUTES` (`/company/dashboard`, `/roles`…) ne correspondaient jamais aux URL préfixées `/fr` ou `/en`. |
| S7, P11 | Candidat sur `/fr/admin` : « ERREUR 500 — Cannot read properties of undefined (reading 'users') » | `FrontEnd/src/app/admin/page.tsx:326-328` stockait la réponse d'`apiFetch` sans `isApiSuccess`. Sur 403, l'objet `{ isPermissionError: true }` devenait `stats`, puis `stats?.trends.users` plantait (`:399`). La garde `FrontEnd/src/app/admin/layout.tsx:33-44` ne testait que `null` et `isAuthError`, donc laissait passer le 403. |
| S7, P19 | Candidat sur `/company/employees` : « 0 employés » au lieu de « Accès refusé » | `FrontEnd/src/app/company/employees/page.tsx:74` testait `if (empRaw)` : l'objet d'erreur 403 est truthy (piège `apiFetch`, voir `AGENTS.md`). |
| A1-18 | Après déconnexion, une page protégée affiche « Accès refusé — votre rôle… » au lieu de renvoyer au login | `FrontEnd/src/components/AppShell.tsx:106` rendait la page sans shell et sans rediriger quand `!user` ; `RequireCompanyAccess` traitait « pas d'utilisateur » comme « mauvais rôle ». |
| P20 | Bouton retour après déconnexion : page blanche | Même cause qu'A1-18 (probable). |

## Statut
- S6, S7 (admin, employees, `apiCall`), P11, P19, A1-18, P20 : **Corrigé**.
- Autres usages d'`apiFetch` testés avec `!!res` ou `if (res)` : **Reporté** (fiche 57).
