# 54 — Emails non validés dans les formulaires : référent du Vault, invitation RH

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026)
**IDs de l'audit :** P17, A1-15
**Statut :** **Reporté**

> Numéros de ligne au moment de l'audit (commit `89fa6df`).

## Problème 1 — Email du référent invalide envoyé au serveur (P17, confirmé)

### Symptôme
Sur `/candidate/vault`, une adresse de référent invalide part quand même : `POST /vault/me/endorsements/request` → `422` (log l.693), sans message clair dans le formulaire.

### Cause
Pas de validation côté formulaire dans `FrontEnd/src/app/candidate/vault/page.tsx` (formulaire de demande de recommandation) ; seul le schéma zod du backend (`Backend/src/modules/vault/vault.schema.ts`) refuse.

## Problème 2 — Email d'invitation vide ou invalide envoyé (A1-15, probable)

### Cause
- `FrontEnd/src/app/company/settings/hr/page.tsx:201-217` n'empêche pas l'envoi.
- La route d'invitation n'a pas de `validate()` : `Backend/src/modules/institution/institution.router.ts:310`.

## Piste
`type="email"` + validation avant envoi côté front, message localisé ; schéma zod + `validate()` sur la route d'invitation côté backend.

## Statut
**Reporté.**
