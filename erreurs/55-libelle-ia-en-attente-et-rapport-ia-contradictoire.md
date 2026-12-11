# 55 — Libellé « IA en attente » trompeur et rapport IA contradictoire

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026)
**IDs de l'audit :** A1-07 (partie libellé), A1-06
**Statut :** **Reporté**. La cause de fond (candidature jamais analysée) est traitée dans la fiche 45 (En cours).

> Numéros de ligne au moment de l'audit (commit `89fa6df`).

## Problème 1 — « IA en attente… » affiché alors que rien ne tourne

### Symptôme
Liste des candidatures côté entreprise : « IA en attente… » pour des candidatures qu'aucune analyse ne traitera.

### Cause
`FrontEnd/src/app/company/recruitment/applications/page.tsx:209` affiche ce libellé pour **tout** `matchScore` nul, quel que soit le statut réel (`PENDING`, `ANALYSING`, échec).

### Piste
Libellé selon le statut : « Analyse non lancée » + bouton « Lancer l'analyse » (PENDING), « Analyse en cours » (ANALYSING), « Analyse échouée, relancer » (si la fiche 45 introduit un statut d'échec). À aligner sur ce que livrera la fiche 45.

## Problème 2 — Rapport IA contradictoire (A1-06, non vérifiable)

### Symptôme
Un rapport dit « 4 ans d'expérience » puis « 6 ans ».

### Cause plausible
Génération LLM (`Backend/src/modules/matching/matching.service.ts:494-500`) sans extraction factuelle préalable ni contrôle de cohérence.

### Piste
Extraire d'abord les faits (années, postes) de façon déterministe, les injecter comme vérité dans le prompt, puis valider la sortie.

## Statut
**Reporté.**
