# 13 — Page notes d'entretien : requête `422` automatique lorsqu'aucun intervieweur n'est assigné

## Problème (symptôme exact)
À l'ouverture de `/fr/company/recruitment/applications/[id]/interview/notes/[interviewId]` pour un entretien brouillon sans intervieweur assigné, l'interface déclenche immédiatement et automatiquement une requête `POST /api/backend/interviews/:id/questions/generate-during` qui échoue en HTTP `422` (`Please assign at least one interviewer before generating questions`).

## Étapes pour reproduire
1. Se connecter en Owner.
2. Ouvrir une page de notes d'entretien dont le brouillon ne comporte aucun participant assigné.
3. Observer l'erreur réseau `422` automatique dans les journaux / console au montage de la page.

## Cause racine
Dans `FrontEnd/src/app/company/recruitment/applications/[id]/interview/notes/[interviewId]/page.tsx` (lignes 116-124), `generateDuringInterviewQuestions` était appelé inconditionnellement après le `try/catch` de chargement, sans vérifier si l'entretien trouvé (`found.participants`) contenait au moins un intervieweur. Or `Backend/src/modules/interviews/interviews.service.ts` (ligne 2236) rejette à juste titre la génération avec `422` lorsqu'il n'y a aucun participant.

## Correction appliquée
- **`FrontEnd/src/app/company/recruitment/applications/[id]/interview/notes/[interviewId]/page.tsx`** :
  - Déplacement de l'auto-génération à l'intérieur du `try` uniquement si `Array.isArray(found.participants) && found.participants.length > 0`.
  - En cas de clic manuel sur « Générer » sans participant assigné, affichage d'un message d'aide traduit (`interview.notes.error.noInterviewers`) avant tout appel réseau.
- **`FrontEnd/src/i18n/locales/fr.json`** & **`en.json`** : ajout de la clé `interview.notes.error.noInterviewers`.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : succès.
- Rejeu navigateur sur `/fr/company/recruitment/applications/[id]/interview/notes/[interviewId]`.

## Statut
**Corrigé**.
