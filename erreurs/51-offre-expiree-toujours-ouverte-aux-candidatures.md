# 51 — Offre expirée toujours active et ouverte aux candidatures

**Date :** 2026-12-11 (constat de l'audit du 10/12/2026)
**IDs de l'audit :** A1-16 (et A1-16 bis)
**Statut :** **Reporté**

> Numéros de ligne au moment de l'audit (commit `89fa6df`).

## Symptôme observé
Une fiche de poste dont la date de fin (`end_date`) est passée reste `ACTIVE`, visible et ouverte à la candidature.

## Cause
- Aucun job d'expiration des fiches de poste : `Backend/src/index.ts:27,46` ne lance que les jobs entretiens et offres (offres d'embauche, pas fiches de poste).
- `is_open_for_applications: true` est **codé en dur** dans l'API publique (`Backend/src/modules/roles/roles.public.controller.ts:110`).
- `POST /applications/public/:shareLink` ne contrôle pas `end_date`.

## Piste
Job horaire `ACTIVE → CLOSED` si `end_date` < aujourd'hui, calcul réel de `is_open_for_applications`, et refus de candidature (message localisé) si l'offre est close.

## Statut
**Reporté.**
