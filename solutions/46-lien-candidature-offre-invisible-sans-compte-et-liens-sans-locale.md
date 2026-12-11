# Solution 46 — Lien de candidature : offre visible sans compte, liens localisés

**Fiche problème :** [`erreurs/46-lien-candidature-offre-invisible-sans-compte-et-liens-sans-locale.md`](../erreurs/46-lien-candidature-offre-invisible-sans-compte-et-liens-sans-locale.md)
**IDs :** P2, A1-10 (affichage), P15
**Commit :** _à compléter_
**Statut :** **En cours** (fiche à compléter à réception du compte-rendu de l'agent)

## Le problème en une phrase
Un visiteur non connecté qui ouvrait un lien de candidature ne voyait ni le titre, ni l'entreprise, ni la description de l'offre, et plusieurs liens perdaient le préfixe de langue.

## Cause racine
- Chargement de l'offre conditionné à la connexion (`apply/[shareLink]/page.tsx:49-57`, `:184-185`).
- Mauvais champ lu pour l'entreprise (`role.institutionName` au lieu de `institution.name`, `:334-366`).
- `mission90Day` pris comme description (`Backend/src/modules/roles/role-form.mapper.ts:127-129`).
- Liens construits sans `localizePath` (`apply/[shareLink]/page.tsx:356-358`, `Sidebar.tsx:283-291`, `vault.controller.ts:318`).

## Solution apportée
_À compléter :_
- [ ] Chargement de l'offre sans condition d'authentification, affichage avant le portail de connexion
- [ ] Correction du nom de l'entreprise
- [ ] Choix de la description (ordre de priorité des champs dans `role-form.mapper.ts`)
- [ ] Liens localisés (lesquels exactement : apply, sidebar candidat, lien de recommandation ?)

## Fichiers modifiés
_À compléter._ Pressentis : `FrontEnd/src/app/apply/[shareLink]/page.tsx`, `Backend/src/modules/roles/role-form.mapper.ts`.

## Commit
_À compléter._

## Comment vérifier
**Automatique** — _à confirmer_ : `FrontEnd/src/app/apply/[shareLink]/page.test.tsx`, `Backend/tests/unit/role-form-mapper.test.ts`.

**Manuel** — _à compléter_. Proposition :
1. En navigation privée, ouvrir `/fr/apply/<lien public>` : titre, entreprise, lieu et description visibles avant toute connexion.
2. Les liens « Se connecter » / « Créer un compte » pointent vers `/fr/login?…` / `/fr/register?…`.
3. Même test sur `/en/apply/…`.

## Limites et suites
_À compléter._ Déjà identifié : compétences, mode de travail et salaire en opt-in dans l'offre publique (fiche `erreurs/52`, Reporté) ; écran de confirmation après candidature (fiche `erreurs/50`, Reporté).
