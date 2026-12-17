# Solution 45 — Matching IA : analyse automatique des nouvelles candidatures, relance pendant un run, score toujours accompagné d'un rapport

**Fiche problème :** [`erreurs/45-matching-candidature-jamais-analysee-et-score-sans-rapport.md`](../erreurs/45-matching-candidature-jamais-analysee-et-score-sans-rapport.md)
**IDs :** N1, A1-07, N2, A1-05
**Commit :** `a5b369e` — `fix(matching): candidature analysée automatiquement, relance pendant un run, pas de score 0 en erreur`
**Statut :** **Corrigé** (vérifié en navigateur le 11/12/2026 vers 15h45, voir « Vérification navigateur »)

## Le problème en une phrase
Une candidature envoyée par le lien public n'était jamais analysée, une candidature arrivée pendant une analyse était ignorée, et un score pouvait exister sans rapport (ou valoir 0 à cause d'une panne).

## Cause racine
- **N1 / A1-07** : la candidature publique était insérée en `PENDING` (`Backend/src/modules/applications/applications.public.controller.ts:324`, réponse 202 l.366), alors que `runMatching` ne lit que les candidatures `ANALYSING` (`Backend/src/modules/matching/matching.service.ts:406-414`). L'« auto-match » lancé juste après ne trouvait donc rien.
- **N2** : si un run était déjà actif pour la fiche de poste, le nouvel appel était ignoré (`return []`, l.367-371), sans relance.
- **A1-05** : en cas d'erreur, la candidature passait en `FINISHED` avec `match_score = 0` (l.544-547) ; en cas de succès, le score était écrit **avant** l'upsert de `match_results` (le rapport), donc un échec de cet upsert laissait un score sans rapport.

## Solution apportée
1. **Insertion en `ANALYSING`** (les deux insertions de `applyPublic`, `applications.public.controller.ts`). `ANALYSING` est une valeur existante de l'enum (`Backend/supabase/migrations/001_enums.sql:46`) : pas de migration. Pourquoi ce choix plutôt que faire lire les `PENDING` à `runMatching` : `PENDING` signifie aussi « en attente d'une action RH » (et désormais « analyse échouée, à relancer »), le mélanger avec « à analyser » aurait relancé des candidatures que le RH n'a pas demandées.
2. **Relance au lieu d'ignorer** : une `Map` en mémoire `pendingMatchingReruns` (fiche de poste → locale) note qu'un run a été demandé pendant un run actif. Dans le `finally` du run en cours, s'il y a une demande, `runMatching` est relancé **une fois** (les demandes multiples se regroupent en une seule relance). La requête du premier run ne voyait pas les candidatures passées en `ANALYSING` après son démarrage ; la relance les traite.
3. **Pas de score 0 en cas d'erreur** : une candidature dont l'analyse échoue repasse en `PENDING`, **sans score**. Le RH peut la relancer avec le bouton « Évaluer ». Le faux résultat « Evaluation failed » à 0 n'est plus fabriqué (la fonction renvoie `null`, filtré).
4. **Score écrit seulement si le rapport est écrit** : `FINISHED` + `match_score` ne sont écrits qu'**après** le succès de l'upsert de `match_results`. Si cet upsert échoue, les candidatures du run repassent en `PENDING`.
5. **Sortie anticipée** si aucun candidat n'a été noté : la fonction s'arrête avant de toucher à `sorted_talents`, qui n'est donc plus vidé par un run entièrement en échec.

## Fichiers modifiés
- `Backend/src/modules/applications/applications.public.controller.ts`
- `Backend/src/modules/matching/matching.service.ts`
- `Backend/tests/unit/matching-public-apply.test.ts` (nouveau)
- `Backend/tests/unit/matching-service.test.ts` (nouveau)

## Comment vérifier
**Automatique**
5 tests au total :
- `Backend/tests/unit/matching-public-apply.test.ts` (1 test) : la candidature publique est insérée en `ANALYSING` et le matching est lancé.
- `Backend/tests/unit/matching-service.test.ts` (4 tests) : retour en `PENDING` sans score quand la notation échoue ; `FINISHED` + `match_score` écrits seulement après l'enregistrement de `match_results` ; retour en `PENDING` si `match_results` ne peut pas être enregistré ; relance d'un run demandé pendant un run actif sur la même fiche.
- La sortie anticipée qui préserve `sorted_talents` n'a pas de test dédié.
- `cd Backend && npm test` ; `npm run check` à la racine est vert (backend : 154 tests).

**Manuel**
1. Avec un compte candidat de test, postuler via un lien public `/fr/apply/<lien>`.
2. Côté entreprise (`/fr/company/recruitment/applications`), sans cliquer sur « Évaluer » : la candidature passe en analyse puis affiche un score **et** un rapport IA.
3. Envoyer deux candidatures à quelques secondes d'intervalle sur la même fiche : les deux finissent analysées (logs backend : `scheduling a rerun`).
4. En local, provoquer une panne de l'IA (par exemple sans accès réseau à Gemini) : la candidature revient en attente sans score, et « Évaluer » la relance.

## Vérification navigateur (test de fumée du 11/12/2026 vers 15h45)
Comptes de démo, serveurs locaux, base staging avec les migrations 140 à 145.
- Candidature envoyée par `/fr/apply/role-gJ1rfyB6` : `POST /applications/public/…` → **202**, statut **`ANALYSING`**.
- Côté founder, sans clic sur « Évaluer » : candidature analysée en **moins de 2 minutes**, score **79 %**, statut **`FINISHED`**, compteur « 1/1 Analysés ». **N1 / A1-07 vérifiés.**
- N2 (relance pendant un run) et A1-05 (pas de score sans rapport, retour en `PENDING` en erreur) ne sont couverts que par les tests automatisés : ces cas ne se provoquent pas facilement en navigateur.
- Anomalie voisine relevée : « 0/0 Analysés — ENTIÈREMENT ANALYSÉ » sur une fiche sans candidat (fiche `erreurs/59`).

## Limites et suites
- **Verrou et file en mémoire** : valables pour une seule instance du backend. Si le processus redémarre pendant un run (fréquent avec le mode watch en dev), des candidatures peuvent rester bloquées en `ANALYSING`. Suite possible : job périodique qui remet en `PENDING` (ou relance) les `ANALYSING` de plus de 10 minutes.
- **Pas de statut `FAILED` dédié** : une analyse échouée ressemble à une analyse jamais lancée (`PENDING`). Le libellé « IA en attente » reste à corriger (fiche `erreurs/55`, Reporté).
- `sorted_talents` ne réinsère que les candidatures du run (comportement préexistant), et peut rester à jour alors que l'upsert de `match_results` a échoué.
- Les candidatures historiques restées en `PENDING` (par exemple « Architect » depuis le 23/10, ou `84af9c27…` de l'audit) ne sont pas reprises automatiquement : utiliser « Évaluer ».
- Rapport IA contradictoire (A1-06) : non traité (fiche `erreurs/55`).
