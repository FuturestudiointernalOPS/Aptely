# 47 — Brief de préparation IA : divulgation du Role DNA interne, anglais sur `/fr`, 3e personne

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026)
**IDs de l'audit :** P10, S12
**Statut :** **En cours** (Phase 2 ; statut à confirmer)
**Solution :** [`solutions/47-brief-ia-candidat-divulgue-role-dna-interne.md`](../solutions/47-brief-ia-candidat-divulgue-role-dna-interne.md)

> Numéros de ligne au moment de l'audit (commit `89fa6df`).

## Symptôme observé
- Le brief de préparation généré pour le candidat (`POST /prep/…/brief`, 200 en 10 s) est en anglais alors que l'interface est en `/fr`.
- Il parle du candidat à la 3e personne et contredit l'offre.
- Il cite « encadre 2 développeurs juniors », information **absente de l'offre publique** : c'est un critère interne de la fiche de poste.

## Cause
- `Backend/src/modules/prep/prep.controller.ts:255-286` : prompt entièrement en anglais, sans consigne de langue ni locale transmise.
- `:259-260` injecte **tout** `role_dna.full_form_json` (jusqu'à 6 000 caractères) : critères internes, management, contexte d'évaluation. Le candidat y accède donc indirectement via le texte généré (S12).
- À comparer : l'API publique de l'offre n'expose qu'un DTO minimal (`Backend/src/modules/roles/roles.public.controller.ts:102-121`).

## Statut
**En cours.** Test en préparation (non commité au 11/12 15h30) : `Backend/tests/unit/prep-brief.test.ts`.
