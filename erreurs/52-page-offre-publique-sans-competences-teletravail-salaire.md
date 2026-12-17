# 52 — Page d'offre publique sans compétences, mode de travail ni salaire

**Date :** 2026-12-11 (constat de l'audit du 10/12/2026)
**IDs de l'audit :** A1-10 (partie contenu), P2 (partie contenu)
**Statut :** **Corrigé, à vérifier** (code prêt ; migration **147** à appliquer sur staging/prod). La partie « offre invisible sans compte » est traitée à part (fiche 46).

> Numéros de ligne au moment de l'audit (commit `89fa6df`).

## Symptôme observé
Même affichée, l'offre publique ne dit ni les compétences attendues, ni le mode de travail (télétravail, hybride, sur site), ni la fourchette de salaire. Un candidat exigeant n'a pas de quoi décider.

## Cause
Le DTO public (`Backend/src/modules/roles/roles.public.controller.ts:102-121`) est volontairement minimal : il ne contient ni compétences, ni télétravail, ni rémunération. C'est bien pour la confidentialité (pas de Role DNA interne), mais trop pauvre pour convertir.

## Piste
Ajouter au DTO public une description complète, les compétences, le mode de travail, et la fourchette de salaire **uniquement si l'entreprise l'a choisi** (décision n°3 : salaire en opt-in, donc une case à cocher côté fiche de poste et probablement une colonne en base, migration additive).

## Statut
**Reporté.**
