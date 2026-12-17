# 45 — Matching IA : candidature jamais analysée, ignorée pendant un run, score sans rapport

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026)
**IDs de l'audit :** N1 + A1-07, N2, A1-05
**Statut :** **Corrigé** (commit `a5b369e`, Phase 2 ; vérifié en navigateur le 11/12/2026 vers 15h45)
**Solution :** [`solutions/45-matching-candidature-jamais-analysee-et-score-sans-rapport.md`](../solutions/45-matching-candidature-jamais-analysee-et-score-sans-rapport.md)

> Numéros de ligne au moment de l'audit (commit `89fa6df`). C'est le cœur de la promesse « Evidence > Claims » : un score doit toujours être accompagné d'un rapport.

## Problème 1 — Une nouvelle candidature n'est jamais analysée automatiquement (N1, A1-07) — Bloquant

### Symptôme observé
- Côté entreprise, une candidature reste en « IA en attente… » indéfiniment (« Architect » depuis le 23/10).
- La candidature envoyée par l'agent candidat (`84af9c27…`) est restée `PENDING`.

### Cause
- `Backend/src/modules/applications/applications.public.controller.ts:322-324` insère la candidature au statut `PENDING`, puis `:411-416` lance `runMatching`.
- Or `runMatching` ne sélectionne que les candidatures `ANALYSING` (`Backend/src/modules/matching/matching.service.ts:406-411`) : l'« auto-match » ne fait **rien**.
- Seul le bouton RH « évaluer » (`Backend/src/modules/roles/roles.controller.ts:394-399`) fait passer en `ANALYSING`.

## Problème 2 — Une candidature arrivée pendant une analyse en cours reste bloquée (N2) — Majeur, probable

### Cause
- `matching.service.ts:367-371` : si un run est déjà actif pour la fiche de poste, le nouvel appel est **ignoré** (`return []`), sans relance.
- Aucune tâche de rattrapage des `ANALYSING` orphelins : `Backend/src/index.ts` ne lance que des jobs entretiens et offres.

## Problème 3 — Score affiché sans rapport, ou score 0 qui masque une panne (A1-05) — Majeur, probable

### Symptôme
Score de 91 % affiché sans aucun rapport IA.

### Cause
- `matching.service.ts:513-516` écrit `applications.match_score` **avant** l'upsert de `match_results` (`:637-647`). Si cet upsert échoue (simplement journalisé, `:645`) ou si le processus redémarre entre les deux (fréquent avec le mode watch en dev), le score existe sans rapport.
- `:544-547` : en cas d'échec de l'analyse, la candidature passe en `FINISHED` avec un score de 0, ce qui fait passer une panne pour un mauvais profil.

## Hors périmètre de cette correction
- Libellé « IA en attente » affiché pour tout `matchScore` nul : **Reporté** (fiche 55).
- Rapport IA contradictoire (« 4 ans » puis « 6 ans », A1-06, non vérifiable) : **Reporté** (fiche 55).

## Statut
**Corrigé** (commit `a5b369e`, vérifié en navigateur le 11/12/2026 vers 15h45) :
- N1 / A1-07 : candidature publique insérée en `ANALYSING`, donc analysée automatiquement.
- N2 : run demandé pendant un run actif rejoué une fois à la fin du run.
- A1-05 : en erreur, retour en `PENDING` sans score ; `FINISHED` + score écrits seulement après le rapport.

Tests : `Backend/tests/unit/matching-public-apply.test.ts`, `Backend/tests/unit/matching-service.test.ts`. Limites (verrou en mémoire, pas de statut `FAILED`) : voir la fiche solution.
