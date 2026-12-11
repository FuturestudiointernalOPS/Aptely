# Solution 40 — Sessions fiables : déconnexion attendue, révocation côté API, changement de mot de passe par le backend

**Fiche problème :** [`erreurs/40-securite-sessions-logout-et-mot-de-passe.md`](../erreurs/40-securite-sessions-logout-et-mot-de-passe.md)
**IDs :** A1-01, S1, S2, P7, N3, S11
**Commit :** `e205d32` (Vague 1, agent 1A)
**Statut :** **Corrigé, à vérifier** ; durée du JWT à 900 s : **À faire par vous (action manuelle)**

## Le problème en une phrase
La déconnexion échouait une fois sur deux, un jeton d'accès restait valide après déconnexion, et le changement de mot de passe ne demandait pas l'ancien (et ne fonctionnait probablement pas).

## Cause racine
1. **Déconnexion** : les deux requêtes de déconnexion (`/auth/logout` et `/api/auth/clear-cookies`) étaient lancées sans être attendues, puis `window.location.replace` naviguait aussitôt, ce qui annulait les requêtes en vol.
2. **Jetons** : `authGuard` vérifie la signature du JWT localement (rapide, sans appel réseau) ; il ignore donc qu'une session a été révoquée chez Supabase.
3. **Mot de passe** : l'appel se faisait depuis le navigateur avec un client Supabase sans session (`persistSession: false`).

## Solution apportée

### Déconnexion (A1-01, S1)
- `FrontEnd/src/lib/auth.tsx` : `logout` devient `async` et renvoie une `Promise<void>`. Il arrête le timer de rafraîchissement, lance les deux requêtes avec `keepalive: true`, puis attend `Promise.allSettled([révocation, effacement des cookies])`, **borné à 3 s** (`LOGOUT_REQUESTS_TIMEOUT_MS`).
- `FrontEnd/src/components/Sidebar.tsx` : le bouton fait `await logout()` puis navigue vers le login **localisé** (`localizePath(ROUTES.login, currentLocale)`) ; il est désactivé pendant l'opération (`loggingOut`).
- Pourquoi ce choix : `keepalive` permet à la requête de survivre à la navigation, l'attente garantit l'ordre, et le délai max évite qu'un réseau lent bloque l'utilisateur sur la page.

### Révocation côté API (S2)
- `Backend/src/middleware/auth.middleware.ts` : nouvelle fonction `revokeAuthSession(token, scope)` et vérification `isRevokedToken` dans `authGuard` (erreur « Session revoked » → 401).
  - `global` (déconnexion) : la session (`session_id` du JWT) est marquée révoquée, et tous les jetons de l'utilisateur émis avant maintenant (`iat`) sont refusés.
  - `others` (changement de mot de passe) : tous les jetons antérieurs sont refusés **sauf** la session courante.
  - Le cache utilisateur (`authProfileCache`, `tokenUserCache`) est vidé pour cet utilisateur.
  - Les révocations expirent après 1 h (`REVOCATION_TTL_MS`) et sont purgées par le balayage périodique existant.
- `Backend/src/modules/auth/auth.controller.ts` (`logout`) appelle `revokeAuthSession(token, "global")` avant `auth.admin.signOut`.
- Pourquoi ce choix : garder la vérification locale (performance) tout en rendant la révocation immédiate dans le processus, sans table supplémentaire. La décision n°8 complète ce dispositif en raccourcissant la vie des jetons à 15 min.

### Changement de mot de passe (P7, N3, S11)
- Nouvelle route `POST /auth/me/password` (`Backend/src/modules/auth/auth.router.ts`) : `authGuard` → limiteur dédié (5 échecs / 15 min, **par utilisateur** car toutes les requêtes arrivent de l'IP du proxy Next) → `validate(changePasswordSchema)` → `changeMyPassword`.
- `changePasswordSchema` (`auth.schema.ts`) : ancien mot de passe obligatoire, nouveau mot de passe 8 à 72 caractères (politique partagée avec l'inscription via `passwordPolicy`), différent de l'ancien.
- `changeMyPassword` (`auth.controller.ts`) : vérifie l'ancien mot de passe par `signInWithPassword` sur un client isolé non persistant, met à jour via `auth.admin.updateUserById`, puis révoque les **autres** sessions (`revokeAuthSession(token, "others")` + `auth.admin.signOut(token, "others")`). Message générique « Current password is incorrect » en cas d'échec.
- Front : composant partagé `FrontEnd/src/components/ChangePasswordForm.tsx` (champ « mot de passe actuel » inclus), utilisé sur `/candidate/settings` et `/company/settings/settings` ; appel API dans `FrontEnd/src/lib/api.auth.ts`. Libellés dans `fr.json` / `en.json`.
- Au passage : la suppression de compte candidat (confirmation manquante) a été réparée dans `candidate/settings/page.tsx`.

## Fichiers modifiés
- Backend : `src/middleware/auth.middleware.ts`, `src/modules/auth/auth.controller.ts`, `src/modules/auth/auth.router.ts`, `src/modules/auth/auth.schema.ts`
- Front : `src/lib/auth.tsx`, `src/components/Sidebar.tsx`, `src/components/ChangePasswordForm.tsx` (nouveau), `src/lib/api.auth.ts`, `src/app/candidate/settings/page.tsx`, `src/app/company/settings/settings/page.tsx`, `src/i18n/locales/fr.json`, `src/i18n/locales/en.json`

## Comment vérifier
**Automatique**
- `Backend/tests/unit/auth-session-revocation.test.ts` (jeton refusé après logout, session courante conservée en mode `others`)
- `Backend/tests/unit/auth-change-password.test.ts` (ancien mot de passe faux → 400, succès → mise à jour + révocation des autres sessions)
- `FrontEnd/src/lib/auth-logout.test.tsx`, `FrontEnd/src/components/auth-sidebar-logout.test.tsx` (navigation seulement après la fin des requêtes, délai max)
- `FrontEnd/src/components/auth-change-password-form.test.tsx`, `FrontEnd/src/lib/auth-password.test.ts`
- Lancer : `cd Backend && npm test` et `cd FrontEnd && npm test`

**Manuel**
1. Se connecter, ouvrir l'onglet réseau, cliquer « Se déconnecter » dix fois de suite (en se reconnectant entre chaque) : `POST /auth/logout` et `clear-cookies` ne doivent jamais apparaître « annulés » ; on arrive sur `/fr/login`.
2. Après déconnexion, rejouer un ancien `Authorization: Bearer …` sur `GET /auth/me` : réponse 401.
3. Sur `/fr/candidate/settings` : mauvais mot de passe actuel → message d'erreur ; bon mot de passe → succès ; une autre session ouverte (autre navigateur) est déconnectée à la requête suivante.
4. Même test sur `/fr/company/settings/settings`.

## Limites et suites
- **Révocation en mémoire** : perdue au redémarrage du backend et non partagée entre plusieurs instances. Acceptable avec des jetons de 15 min ; avec plusieurs instances, passer à un stockage partagé (Redis ou table).
- **Durée du JWT à 900 s** : à régler dans Supabase (fiche `erreurs/49`). `REVOCATION_TTL_MS` (1 h) doit rester supérieur à cette durée.
- Le message d'erreur du backend est en anglais : vérifier qu'il est bien traduit côté front (voir fiche `erreurs/53`).
