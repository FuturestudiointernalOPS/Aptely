# 40 — Sécurité des sessions : déconnexion aléatoire, jetons non révocables, changement de mot de passe

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026)
**IDs de l'audit :** A1-01, S1, S2, P7, N3, S11
**Statut :** **Corrigé, à vérifier** (code, commit `e205d32`, Vague 1, agent 1A). Durée du jeton d'accès à 15 min : **À faire par vous (action manuelle)**, voir fiche 49.
**Vérification navigateur (11/12/2026 vers 15h45) :** déconnexions founder et candidat vérifiées, puis `/fr/company/dashboard` redirige vers `/fr/login?redirect=…`. Le changement de mot de passe n'a pas été testé en navigateur (d'où « à vérifier »).
**Solution :** [`solutions/40-securite-sessions-logout-et-mot-de-passe.md`](../solutions/40-securite-sessions-logout-et-mot-de-passe.md)

> Les numéros de ligne ci-dessous sont ceux du code **au moment de l'audit** (commit `89fa6df`).

## Problème 1 — La déconnexion ne déconnecte pas toujours (A1-01, S1)

### Symptôme observé
- Clic sur « Se déconnecter » : une fois sur deux, `POST /auth/logout` apparaît « annulé » (« Failed to fetch ») dans l'onglet réseau.
- Juste après, `GET /auth/me` répond encore `200` : la session est toujours active.

### Cause
- `FrontEnd/src/components/Sidebar.tsx:549` appelait `logout(); window.location.replace(...)` **sans attendre** `logout`.
- `FrontEnd/src/lib/auth.tsx:256` (révocation côté serveur) et `:268` (`/api/auth/clear-cookies`, qui efface les cookies HttpOnly) étaient des `fetch` lancés avec `void`, donc non attendus.
- Une navigation pleine page annule les requêtes en vol : les cookies HttpOnly `hr_access_token` / `hr_refresh_token` restaient parfois en place.

## Problème 2 — Un jeton d'accès reste valide après la déconnexion (S2)

### Symptôme
Même quand la révocation Supabase réussit, un jeton d'accès copié (ou volé) continue d'être accepté par l'API jusqu'à son expiration.

### Cause
- `Backend/src/modules/auth/auth.controller.ts:563-576` révoque bien la session chez Supabase (`auth.admin.signOut`).
- Mais `authGuard` vérifie la signature HS256 **localement** (`Backend/src/middleware/auth.middleware.ts:376-463`) sans demander à Supabase si la session existe encore, et garde l'utilisateur en cache 5 minutes (`:40`, `:80-98`).

## Problème 3 — Changement de mot de passe sans l'ancien, et probablement cassé (P7, N3, S11)

### Symptôme
- Sur `/candidate/settings`, on peut définir un nouveau mot de passe sans saisir l'ancien.
- La soumission affiche l'erreur brute en anglais « Auth session missing ».
- Aucun équivalent côté entreprise.

### Cause
- `FrontEnd/src/app/candidate/settings/page.tsx:56` appelait `supabase.auth.updateUser` depuis le navigateur.
- Le client Supabase du front est créé avec `persistSession: false` (`FrontEnd/src/lib/supabase.ts:6-8`) et aucun `setSession` n'existe : il n'y a donc **pas** de session côté client, d'où l'erreur (affichée brute à `:58`).
- Un état `currentPassword` existait sans champ associé ; aucune vérification de l'ancien mot de passe, aucune révocation des autres sessions.

## Statut détaillé
| Point | Statut |
|---|---|
| Déconnexion attendue avant navigation (A1-01, S1) | Corrigé, à vérifier |
| Révocation immédiate côté API (S2, partie code) | Corrigé, à vérifier |
| Durée de vie du jeton à 900 s (S2, décision n°8) | À faire par vous (action manuelle) |
| Changement de mot de passe par le backend (P7, N3, S11) | Corrigé, à vérifier |
