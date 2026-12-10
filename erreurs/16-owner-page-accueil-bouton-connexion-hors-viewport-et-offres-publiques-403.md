# 16 — Accueil (`Se connecter` hors viewport), aperçu lien public `403`, filtre `/fr/offers` et largeur `<main>`

## Problème (symptômes exacts)
1. Sur `/fr`, au chargement initial, le bouton **« Se connecter »** de la barre de navigation est positionné hors écran (`top = -66`), ce qui bloque l'interaction immédiate.
2. Lorsque l'Owner ouvre le lien public d'une fiche publiée (`/fr/apply/<shareLink>`), un appel `GET /api/backend/individuals/me` est déclenché et échoue en HTTP `403`.
3. Sur la page publique `/fr/offers`, le filtre de type de contrat propose `CDI, CDD, FREELANCE, INTERNSHIP, PART_TIME` alors que les fiches de poste créées enregistrent `Full-time, Contract, Freelance, Internship` (et des libellés anglais `Contract` / `Internship` s'affichent).
4. Lors d'un rechargement sur `/fr/company/recruitment/roles/[id]`, la zone principale `<main>` pouvait présenter un défaut de largeur (`min-w-0` manquant dans le conteneur flex de `AppShell`).

## Étapes pour reproduire
1. Charger `/fr` et inspecter la position de la barre de navigation pendant la transition d'entrée.
2. En étant connecté en Owner, ouvrir `/fr/apply/<shareLink>` et vérifier les requêtes réseau.
3. Ouvrir `/fr/offers` et inspecter le menu déroulant des types de contrat et les badges des offres publiées.

## Cause racine
- `FrontEnd/src/components/landing/Navbar.tsx` (ligne 44) appliquait `initial={{ y: -100, opacity: 0 }}` avec ressort Framer Motion sur le `<nav>` fixe.
- `FrontEnd/src/app/apply/[shareLink]/page.tsx` (ligne 107) appelait `individualsMeApi` sans vérifier si l'utilisateur connecté était un compte `CANDIDATE`.
- `FrontEnd/src/app/offers/page.tsx` (ligne 81) utilisait une liste `CONTRACT_TYPES` obsolète ne correspondant pas aux valeurs sauvegardées par `RoleDnaForm.tsx` (contrairement à `FrontEnd/src/app/candidate/opportunities/page.tsx`).
- `FrontEnd/src/components/AppShell.tsx` (ligne 120) utilisait `flex-1` sans `min-w-0`.

## Correction appliquée
- **`FrontEnd/src/components/landing/Navbar.tsx`** : suppression du décalage initial `y: -100` (fondu d'opacité simple en place).
- **`FrontEnd/src/app/apply/[shareLink]/page.tsx`** : appel de `individualsMeApi` uniquement lorsque `me?.role === "CANDIDATE"`.
- **`FrontEnd/src/app/offers/page.tsx`** : alignement de `CONTRACT_TYPES` sur `["Full-time", "Contract", "Freelance", "Internship", "Trial-to-hire"]` et traduction de toutes les clés `discover.type.*` dans `fr.json` / `en.json`.
- **`FrontEnd/src/components/AppShell.tsx`** : ajout de `min-w-0` sur le conteneur `flex-1`.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : succès.
- Rejeu navigateur sur `/fr`, `/fr/offers`, `/fr/apply/<shareLink>` et `/fr/company/recruitment/roles/[id]`.

## Statut
**Corrigé**.
