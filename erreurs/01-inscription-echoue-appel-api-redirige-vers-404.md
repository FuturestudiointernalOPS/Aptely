# Erreur 1 : « Registration failed. Please try again. » à l'inscription

**Date :** 2026-12-03
**Statut :** corrigé (testé en ligne de commande, pas encore revérifié dans votre navigateur)
**Fichier modifié :** `FrontEnd/middleware.ts`

## Ce que vous avez vu

Sur la page d'inscription (« I'm a company »), après avoir rempli le formulaire et cliqué sur
« Continue with email », un bandeau rouge apparaissait : « Registration failed. Please try again. »

## Le problème, expliqué simplement

Quand vous cliquez sur le bouton, le navigateur envoie une demande à l'adresse
`/api/backend/auth/register/request-otp`. Cette adresse est un « couloir » interne du FrontEnd qui
transmet la demande au Backend.

Le FrontEnd a aussi un « portier » (`middleware.ts`) dont le rôle est d'ajouter la langue devant
les adresses des pages : `/register` devient `/fr/register` ou `/en/register`.

Ce portier traitait aussi le couloir interne. Il changeait `/api/backend/...` en
`/fr/api/backend/...` (ou `/en/...`). Cette adresse n'existe pas : réponse **404**. La demande
n'arrivait donc jamais au Backend. L'écran ne recevait qu'une page d'erreur (du HTML), ne savait pas
la lire et affichait le message générique.

## Comment je l'ai diagnostiqué

1. Les logs du FrontEnd montraient `POST /en/api/backend/auth/register/request-otp 404`. Le `/en/`
   n'a rien à faire devant une adresse d'API.
2. Un test avec `curl` sur `/api/backend/health` renvoyait `307` vers `/fr/api/backend/health`.
   Tout ce qui commence par `/api` était concerné, pas seulement l'inscription.
3. Le portier prétend exclure `/api` (le `matcher` en bas de `middleware.ts` le dit, et le fichier
   compilé aussi). Pourtant il agissait quand même. J'ai vidé le cache `.next` pour écarter un
   problème de cache périmé : même résultat. **Je n'ai pas expliqué pourquoi ce `matcher` est
   ignoré.** Le projet contient deux fichiers qui jouent ce rôle (`FrontEnd/middleware.ts` et
   `FrontEnd/src/proxy.ts`), ce qui est une piste, mais je ne l'ai pas prouvé.

## La correction

J'ai ajouté une règle explicite au tout début de la fonction `middleware` : si l'adresse commence
par `/api`, on laisse passer sans rien modifier.

```ts
if (pathname === "/api" || pathname.startsWith("/api/")) {
  return NextResponse.next();
}
```

Cela ne dépend plus du `matcher`, donc la correction tient quelle que soit la raison pour laquelle
il est ignoré.

## Ce que j'ai vérifié après la correction

- `/api/backend/health` répond maintenant `200` avec `"db":"ok"`.
- Un `POST` sur `/api/backend/auth/register/request-otp` avec un email invalide arrive bien au
  Backend, qui répond `422 Validation error` (réponse normale).
- Les pages continuent d'être redirigées vers leur langue (`/register` va vers `/fr/register`).
- `tsc` (typage), `eslint` sur le fichier et les 23 tests du FrontEnd passent.

## À savoir

- Après modification d'un fichier de configuration comme `middleware.ts`, le serveur de
  développement Next peut se mettre à renvoyer des réponses vides sur `/api`. C'est un défaut déjà
  documenté dans `Documents/Aptely — Rapport de correctifs.pdf`. Il faut alors redémarrer le
  serveur : `cd FrontEnd && npm run dev`.
- Cette correction fait apparaître le problème suivant : voir
  `02-inscription-erreur-500-migrations-140-a-144-absentes.md`.
