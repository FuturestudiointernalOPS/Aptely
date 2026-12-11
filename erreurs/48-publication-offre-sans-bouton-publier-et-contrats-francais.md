# 48 — Fiche de poste : pas de bouton « Publier », pas de CDI ni d'alternance

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026)
**IDs de l'audit :** A1-08, A1-09
**Statut :** **Corrigé** (commit `2df145b`, Phase 2 ; vérifié en navigateur le 11/12/2026 vers 15h45)
**Solution :** [`solutions/48-publication-offre-sans-bouton-publier-et-contrats-francais.md`](../solutions/48-publication-offre-sans-bouton-publier-et-contrats-francais.md)

> Numéros de ligne au moment de l'audit (commit `89fa6df`).

## Problème 1 — Publier une offre demande 3 actions (A1-08) — Majeur

### Symptôme observé
- « Créer » produit toujours un brouillon.
- Sur la fiche, il n'y a pas de bouton « Publier » ; « Partager » est désactivé avec une simple info-bulle.
- Pour obtenir le lien : créer, revenir à la liste, cliquer « Publier », puis « Copier le lien ».

### Cause
- `Backend/src/modules/roles/roles.controller.ts:130` : création forcée en `status: "DRAFT"`.
- La publication n'existe que dans la liste (`FrontEnd/src/app/company/recruitment/roles/RolesClient.tsx:292`).
- Sur la fiche, « Partager » est désactivé avec l'info-bulle « Publiez cette fiche pour activer le lien… » (`FrontEnd/src/app/company/recruitment/roles/[id]/page.tsx:607`). L'audit note que l'explication existe (faux positif partiel), mais le vrai manque, le bouton Publier, est confirmé.

## Problème 2 — Pas de CDI dans le type de contrat (A1-09) — Majeur (marché FR)

### Symptôme
Le sélecteur de contrat propose Full-time / Contract / Freelance / Internship / Other : ni CDI, ni CDD, ni alternance.

### Cause
`FrontEnd/src/components/RoleDnaForm.tsx:501-505` : liste d'options pensée pour le marché anglophone.

## Statut
**Corrigé** (commit `2df145b`, vérifié en navigateur le 11/12/2026 vers 15h45) : bouton « Publier » sur la fiche brouillon (permission `roles.update`), options CDI et Alternance. Test : `FrontEnd/src/app/company/recruitment/roles/[id]/page.test.tsx`. Restent hors périmètre : CDD, filtres `CONTRACT_TYPES` de `/offers` et `/candidate/opportunities` sans CDI ni Alternance (voir la fiche solution).
