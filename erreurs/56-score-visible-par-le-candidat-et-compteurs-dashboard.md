# 56 — Score et compteurs visibles par le candidat sur son dashboard

**Date :** 2026-12-11 (constat de l'audit du 10/12/2026)
**IDs de l'audit :** P13
**Statut :** **Reporté** (dépend d'une **décision produit**)

## Symptôme observé
Sur le dashboard candidat : « Terminé 0 » alors que 5 cartes sont marquées TERMINÉ, et un score « 0 % » affiché. Classé Mineur et NON VÉRIFIABLE par l'audit (pas de navigateur authentifié pour l'agent technique).

## Cause
Non localisée précisément. Point de départ : `FrontEnd/src/app/candidate/dashboard/page.tsx`. Le « 0 % » est vraisemblablement le score de matching d'une candidature jamais analysée (voir fiche 45), exposé au candidat.

## Question produit à trancher
Le candidat doit-il voir le score de matching calculé pour l'entreprise ? Un score bas ou « 0 % » (souvent dû à une analyse non lancée) est démotivant et peut être mal interprété. Options : masquer le score côté candidat, ou ne montrer qu'un retour qualitatif.

## Statut
**Reporté** jusqu'à la décision produit. Les compteurs incohérents peuvent être corrigés indépendamment.
