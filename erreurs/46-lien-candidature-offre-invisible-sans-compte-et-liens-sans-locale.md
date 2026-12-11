# 46 — Lien de candidature : offre invisible sans compte, liens sans préfixe de locale

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026)
**IDs de l'audit :** P2, A1-10 (partie affichage), P15
**Statut :** **En cours** (Phase 2 ; statut à confirmer). L'enrichissement du contenu de l'offre (compétences, télétravail, salaire) est **Reporté** (fiche 52).
**Solution :** [`solutions/46-lien-candidature-offre-invisible-sans-compte-et-liens-sans-locale.md`](../solutions/46-lien-candidature-offre-invisible-sans-compte-et-liens-sans-locale.md)

> Numéros de ligne au moment de l'audit (commit `89fa6df`).

## Problème 1 — Un visiteur non connecté ne voit pas l'offre (P2, A1-10) — Majeur (conversion)

### Symptôme observé
- Lien de candidature ouvert sans être connecté : « Postuler pour ce poste », sans titre, ni entreprise, ni description.
- Connecté, seule la « mission 90 jours » s'affiche comme description.
- Pourtant l'API publique répond correctement : `GET :4000/roles/public/role-AiYpn-z7` → 200 avec titre, description, lieu et entreprise (vérifié par curl).

### Cause
- `FrontEnd/src/app/apply/[shareLink]/page.tsx:184-185` : le chargement du poste attend `gateChecked`, qui exige un utilisateur connecté (`:49-57`).
- Le portail d'authentification (`:334-366`) lit `role.institutionName` alors que l'API renvoie `institution.name`.
- `Backend/src/modules/roles/role-form.mapper.ts:127-129` prend `mission90Day` en priorité comme « description ».

## Problème 2 — Liens sans préfixe de locale (P15) — Mineur

### Symptôme
Liens `/register?…`, `/login?…` sur la page de candidature ; lien de recommandation `http://localhost:3000/candidate/endorse/…` sans `/fr`.

### Cause
- Liens register/login de `FrontEnd/src/app/apply/[shareLink]/page.tsx:356-358`.
- Navigation candidat `FrontEnd/src/components/Sidebar.tsx:283-291`.
- Lien de recommandation construit sans locale : `Backend/src/modules/vault/vault.controller.ts:318`.
- La redirection de `FrontEnd/middleware.ts` rattrape le cas (d'où la gravité Mineur), mais la règle du projet est `localizePath(path, locale)` partout.

## Statut
**En cours.** Tests en préparation (non commités au 11/12 15h30) : `FrontEnd/src/app/apply/[shareLink]/page.test.tsx`, `Backend/tests/unit/role-form-mapper.test.ts`.
