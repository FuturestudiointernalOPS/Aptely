# 33 — Candidat : transition `AppShell` (`width: 0px`), fils d'Ariane et traductions FR manquantes

## Problème (symptômes exacts)
1. Le conteneur principal `flex-1` dans `AppShell.tsx` utilisait `transition-all`, provoquant une animation de `width` / `flex-grow` depuis `0px` lors du montage/redimensionnement (et chevauchement visuel du bouton d'envoi sur `/fr/candidate/messages`).
2. Les fils d'Ariane affichaient de l'anglais sur `/fr/candidate/opportunities` (`Candidate / Opportunities`), `/fr/candidate/cv-studio` (`Candidate / Cv studio`) et `/fr/candidate/settings` (`Candidate / Paramètres`).
3. Plusieurs chaînes non traduites ou incohérentes en français :
   - `/fr/candidate/prep` : badges bruts `PENDING` / `VALIDATED` / `FINISHED`.
   - `/fr/candidate/profile` : clés manquantes `CV / Resume`, `CV saved`, `Replace`, `Remove`, `Upload your CV...`.
   - `/fr/candidate/messages` : lien `Discover offers` en anglais et format horaire `01:05 PM`.
   - `/fr/candidate/dashboard` : `% match` au lieu de `% de compatibilité`.
   - `/fr/candidate/cv-studio` : `10 MB max` et tutoiement `Je t'aide à réaliser ton CV...` mélangé avec du vouvoiement.
   - `/fr/candidate/offers` : mention d'« institutions » au lieu d'« entreprises ».
   - Bannière cookies : `aria-label` anglais (`Accept cookies`, `Decline cookies`).
   - Permissions d'équipe : libellés contenant encore « membres » (`Équipe & membres`, `Voir les membres`, etc.).

## Cause racine
- `transition-all` dans `FrontEnd/src/components/AppShell.tsx` (ligne 120).
- Routes candidat récentes (`opportunities`, `cvStudio`, `settings`) absentes de `getBreadcrumbMap` / `SEGMENT_LABELS` dans `FrontEnd/src/components/TopBar.tsx`.
- Clés i18n manquantes dans `fr.json` et `en.json` ou appels sans locale explicite (`toLocaleTimeString`, `CookieConsent`, `prep/page.tsx`).

## Correction appliquée
- **`FrontEnd/src/components/AppShell.tsx`** : remplacement de `transition-all` par `transition-[margin]`.
- **`FrontEnd/src/components/TopBar.tsx`** : ajout de `opportunities`, `cvStudio`, `settings` dans `getBreadcrumbMap` et de `candidate`, `opportunities`, `cv-studio` dans `SEGMENT_LABELS`.
- **`FrontEnd/src/components/CookieConsentBanner.tsx`** : ajout de `ariaAcceptLabel` et `ariaDeclineLabel` traduits.
- **`FrontEnd/src/app/candidate/prep/page.tsx`** : mapping des statuts sur les clés `individual.dashboard.status.*` et `status.hired`.
- **`FrontEnd/src/app/candidate/messages/page.tsx`** : passage de `locale === "en" ? "en-US" : "fr-FR"` à `toLocaleTimeString`.
- **`FrontEnd/src/app/candidate/dashboard/page.tsx`** : utilisation de `individual.dashboard.match` (`% de compatibilité`).
- **`FrontEnd/src/app/candidate/offers/page.tsx`** & **`cv-studio/page.tsx`** : remplacement des libellés restants.
- **`FrontEnd/src/i18n/locales/fr.json` & `en.json`** : ajout de toutes les clés manquantes (4459 clés synchronisées) et harmonisation vouvoiement + termes « entreprise » / « équipe ».

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : succès (`i18n OK: 4459 keys`).
- Rejeu navigateur sur les pages candidat (`/fr/candidate/*`).

## Statut
**Corrigé**.
