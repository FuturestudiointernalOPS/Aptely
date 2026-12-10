# 32 — Opportunités candidat vides (`0 poste disponible`) et lien de partage de profil figé sur `localhost:3000`

## Problème (symptômes exacts)
1. Sur `http://127.0.0.1:3000/fr/candidate/opportunities` (et sur `/offers`), la liste affiche `0 poste disponible` alors que des fiches actives publiques existent en base (dont `[QA] Développeur Full Stack Senior`).
2. Sur `http://127.0.0.1:3000/fr/candidate/export`, le lien public généré (`share_url`) pointe vers `http://localhost:3000/public/profile/<token>` au lieu d'utiliser l'origine et la locale courantes.

## Étapes pour reproduire
1. Se connecter en candidat sur `http://127.0.0.1:3000` et ouvrir `/fr/candidate/opportunities`.
2. Ouvrir `/fr/candidate/export` et inspecter l'URL générée.

## Cause racine
- `FrontEnd/src/app/candidate/opportunities/page.tsx` et `FrontEnd/src/app/offers/page.tsx` appelaient directement `fetch(`${API_URL}/roles/public/discover...`)` vers `http://localhost:4000` au lieu d'utiliser le proxy Next.js same-origin `/api/backend` (`apiFetch`), ce qui provoque un blocage CORS dès que l'application est consultée depuis une autre origine (ex. `127.0.0.1:3000`).
- `FrontEnd/src/app/candidate/export/page.tsx` affichait directement `res.share_url` retourné par le Backend (`env.FRONTEND_URL`).

## Correction appliquée
- **`FrontEnd/src/app/candidate/opportunities/page.tsx`** et **`FrontEnd/src/app/offers/page.tsx`** : passage par le proxy same-origin `/api/backend${withParams(rolesPublicDiscoverApi, params.toString())}` via `fetch` (qui préserve `{ data, total }` contrairement à `apiFetch` qui déballe `data.data` et écrasait `total`), avec `{ cache: "no-store" }`.
- **`FrontEnd/src/app/candidate/export/page.tsx`** : construction de l'URL de partage à partir de `window.location.origin` et `localizePath(`/public/profile/${res.token}`, locale)` côté client.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : succès.
- Rejeu navigateur sur `http://127.0.0.1:3000/fr/candidate/opportunities` et `/fr/candidate/export`.

## Statut
**Corrigé**.
