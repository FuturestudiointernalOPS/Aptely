# Solution 43 — Gardes d'accès du front : garde de session dans le middleware, layouts « Accès refusé », `isApiSuccess`

**Fiche problème :** [`erreurs/43-gardes-front-acces-pages-protegees-et-apifetch.md`](../erreurs/43-gardes-front-acces-pages-protegees-et-apifetch.md)
**IDs :** S6, S7, P11, P19, A1-18, P20
**Commit :** `e205d32` (Vague 1, agent 1D)
**Statut :** **Corrigé**

## Le problème en une phrase
Les pages protégées s'affichaient sans session, `/admin` plantait pour un candidat, `/company/employees` affichait « 0 employés » au lieu d'un refus, et après déconnexion on voyait « Accès refusé » au lieu du login.

## Cause racine
- La garde de `src/proxy.ts` ne reconnaissait pas les URL préfixées par la locale, et `middleware.ts` ne gérait que la locale.
- Le piège `apiFetch` : sur 401/403, il renvoie un objet truthy (`isAuthError` / `isPermissionError`) que plusieurs pages prenaient pour des données.
- `AppShell` ne distinguait pas « pas connecté » de « mauvais rôle ».

## Solution apportée

### Règles d'accès centralisées et testables
Nouveau `FrontEnd/src/lib/authGuard.ts`, **pur** (ni React, ni API navigateur) pour être importable par le middleware Edge :
- `isProtectedAppPath` : `/company`, `/candidate`, `/admin`, sauf les pages à jeton envoyées par email à des personnes sans compte (recommandation, signature d'offre, réservation d'entretien).
- `resolveAuthGuard` : décision du middleware à partir de la **seule présence** d'un cookie de session (`hr_access_token` ou `hr_refresh_token`), jamais du décodage du jeton. Sans cookie sur une page protégée → redirection vers le login **localisé** avec chemin de retour. Exception : navigation `Sec-Fetch-Site: cross-site` (lien cliqué dans un email), qui ne transporte jamais les cookies `SameSite=Strict` même pour un utilisateur connecté ; elle est laissée à la garde client.
- `resolveCompanySpaceAccess`, `resolveAdminAccess`, `homePathFor`, `loginRedirectPath`.

### Middleware (S6)
- `FrontEnd/middleware.ts` applique `resolveAuthGuard` après la gestion de la locale.
- `FrontEnd/src/proxy.ts` est réduit à une **délégation** vers `middleware.ts` : Next ne détecte le middleware qu'à côté de `src/app` (donc `src/proxy.ts`), tandis que Turbopack en dev compile le `middleware.ts` racine. Les deux doivent exécuter le même code et garder le même `matcher` (règle reprise dans `AGENTS.md`).

### Layouts et écrans « Accès refusé » (S7, P11, P19)
- Nouveau `FrontEnd/src/app/company/layout.tsx` : un candidat (espace personnel) voit `AccessDenied` avec un lien vers son espace ; les pages de création / rattachement d'entreprise restent accessibles. Seul le **premier** chargement du workspace masque la page, pour ne pas démonter les formulaires ouverts lors de la rotation du jeton.
- `FrontEnd/src/app/admin/layout.tsx` : `resolveAdminAccess` sur la sonde des statistiques → 401 : login localisé ; 403 : `AccessDenied` ; erreur réseau / 5xx : `ErrorState` avec « Réessayer ».
- `FrontEnd/src/app/admin/page.tsx` : chaque réponse passe par `isApiSuccess` avant d'être stockée ; accès `stats?.trends?.users` défensif.
- `FrontEnd/src/app/company/employees/page.tsx` : `isApiSuccess` sur les deux appels ; 403 → `AccessDenied`.
- `FrontEnd/src/lib/apiHelper.ts` : `apiCall` lève une erreur dès que la réponse n'est pas un succès (avant : seulement sur `null`), avec le message serveur s'il existe.
- Nouveau composant `FrontEnd/src/components/AccessDenied.tsx`, textes dans `fr.json` / `en.json`.

### Redirection après déconnexion (A1-18, P20)
`FrontEnd/src/components/AppShell.tsx` : si la page est protégée et qu'il n'y a pas d'utilisateur :
- juste après une déconnexion (il y avait un utilisateur) → login localisé immédiatement ;
- sinon, une seule tentative de restauration (`refreshHrSessionIfPossible`, cas où le cookie lisible d'expiration a disparu mais le jeton de rafraîchissement est valide), puis rechargement ; un horodatage en `sessionStorage` empêche une boucle de rechargements (30 s) ;
- en cas d'échec → login avec chemin de retour.

## Fichiers modifiés
`FrontEnd/middleware.ts`, `FrontEnd/src/proxy.ts`, `FrontEnd/src/lib/authGuard.ts` (nouveau), `FrontEnd/src/lib/routes.ts`, `FrontEnd/src/lib/apiHelper.ts`, `FrontEnd/src/app/company/layout.tsx` (nouveau), `FrontEnd/src/app/admin/layout.tsx`, `FrontEnd/src/app/admin/page.tsx`, `FrontEnd/src/app/company/employees/page.tsx`, `FrontEnd/src/components/AccessDenied.tsx` (nouveau), `FrontEnd/src/components/AppShell.tsx`, `FrontEnd/src/i18n/locales/fr.json`, `en.json`, `FrontEnd/AGENTS.md`, `AGENTS.md`

## Comment vérifier
**Automatique** (`cd FrontEnd && npm test`)
- `FrontEnd/src/lib/authGuard.test.ts` : redirection sans cookie vers le login localisé, locale anglaise conservée, exception cross-site, accès entreprise / admin.
- `FrontEnd/src/proxy.test.ts` : même `matcher` que `middleware.ts`, redirection, locale ajoutée d'abord.
- `FrontEnd/src/components/AppShell.test.tsx` : visiteur déconnecté renvoyé au login, pas de tentative de restauration après logout.
- `FrontEnd/src/app/company/layout.test.tsx`, `FrontEnd/src/app/admin/layout.test.tsx`, `FrontEnd/src/app/admin/page.test.tsx`, `FrontEnd/src/app/company/employees/page.test.tsx`, `FrontEnd/src/lib/apiHelper.test.ts`.

**Manuel**
1. Sans cookie : `curl -I localhost:3000/fr/company/dashboard` → redirection vers `/fr/login?…` (avant : 200).
2. En candidat : `/fr/admin` → écran « Accès refusé » (plus de « ERREUR 500 ») ; `/fr/company/employees` → « Accès refusé » (plus de « 0 employés »).
3. Se déconnecter depuis une page `/fr/company/...`, puis bouton retour : page de login, pas de page blanche ni « Accès refusé ».
4. Ouvrir depuis un email un lien `/fr/candidate/endorse/<jeton>` sans compte : la page s'affiche.

## Limites et suites
- **Défense en profondeur seulement** : le middleware teste la présence d'un cookie, pas sa validité. L'autorisation réelle reste au backend.
- Environ 40 autres usages d'`apiFetch` sans `isApiSuccess` : **Reporté** (fiche `erreurs/57`).
- Les rôles fins (Owner contre RH) restent gérés page par page par `RequireCompanyAccess`.
- Toute modification du routing ou du middleware doit être suivie d'un `npm --prefix FrontEnd run build` manuel (non lancé par `npm run check`).
