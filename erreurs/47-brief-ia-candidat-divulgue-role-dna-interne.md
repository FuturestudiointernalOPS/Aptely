# 47 — Brief de préparation IA : divulgation du Role DNA interne, anglais sur `/fr`, 3e personne

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026)
**IDs de l'audit :** P10, S12
**Statut :** **Corrigé** (commit `dd86c7d`, Phase 2 ; vérifié en navigateur le 11/12/2026 vers 15h45)
**Solution :** [`solutions/47-brief-ia-candidat-divulgue-role-dna-interne.md`](../solutions/47-brief-ia-candidat-divulgue-role-dna-interne.md)

> Numéros de ligne au moment de l'audit (commit `89fa6df`).

## Symptôme observé
- Le brief de préparation généré pour le candidat (`POST /prep/…/brief`, 200 en 10 s) est en anglais alors que l'interface est en `/fr`.
- Il parle du candidat à la 3e personne et contredit l'offre.
- Il cite « encadre 2 développeurs juniors », information **absente de l'offre publique** : c'est un critère interne de la fiche de poste.

## Cause
- `Backend/src/modules/prep/prep.controller.ts:255-286` : prompt entièrement en anglais, sans consigne de langue ni de vouvoiement, sans locale transmise.
- `:74`, `:90-91`, `:107` et `:259-260` : le Role DNA est lu puis injecté en **entier**, `role_dna.full_form_json` (jusqu'à 6 000 caractères) : critères internes, management, contexte d'évaluation. Le candidat y accède donc indirectement via le texte généré (S12).
- Le brief en cache était renvoyé tel quel, y compris ceux générés avec le Role DNA complet.
- À comparer : l'API publique de l'offre n'expose qu'un DTO minimal (`Backend/src/modules/roles/roles.public.controller.ts:102-121`).

## Statut
**Corrigé** (commit `dd86c7d`, vérifié en navigateur le 11/12/2026 vers 15h45). Seuls les champs publics de l'offre (titre, description, lieu, type) sont envoyés ; langue et vouvoiement imposés ; les anciens briefs ne sont plus servis. Test : `Backend/tests/unit/prep-brief.test.ts`.
