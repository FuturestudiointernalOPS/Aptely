# 30 — Candidature publique : erreur SQL `Could not find the 'evidence' column of 'talent_dna'` lors de l'envoi

## Problème (symptômes exacts)
Lors de la soumission d'une candidature sur `/fr/apply/<shareLink>` (`POST /applications/public/<shareLink>`), les logs Backend affichent :
`[apply] talent_dna upsert failed for <candidateId>: Could not find the 'evidence' column of 'talent_dna' in the schema cache`.

En conséquence, le profil `talent_dna` du candidat n'est ni créé ni mis à jour en base et `cv_path` n'est pas enregistré dans `talent_identity.links`. De plus, la fan-out des notifications bloquait la réponse HTTP `202` jusqu'à ~6 s.

## Étapes pour reproduire
1. Se connecter en tant que candidat et ouvrir `/fr/apply/role-HI4ZrHXB`.
2. Remplir toutes les étapes (y compris l'étape 5 « Réalisations / Preuves ») et envoyer la candidature.
3. Observer les logs Backend (`/tmp/aptely-be.log`).

## Cause racine
- `FrontEnd/src/app/apply/[shareLink]/page.tsx` envoie dans `formDna` les clés `foundation`, `experience`, `skills`, `evidence`, `work_style`, `motivation`.
- `Backend/src/modules/applications/applications.public.controller.ts` faisait un spread direct `...parsedDna` dans `.from("talent_dna").upsert(updatePayload)`, alors que la table PostgreSQL `talent_dna` (`004_talent_dna.sql`) possède les colonnes `talent_snapshot`, `talent_experience`, `talent_skills`, `talent_evidence`, `talent_scenario`, `talent_style`, `talent_motivation`.
- Le chemin de stockage Storage (`cv_path`) du CV téléversé n'était pas stocké dans `talent_identity.links`, empêchant la régénération d'URL signées via `GET /individuals/me`.
- Les notifications vers les membres de l'entreprise étaient exécutées avant l'envoi de la réponse `202`.

## Correction appliquée
- **`Backend/src/modules/applications/applications.public.controller.ts`** :
  - Stockage de `cv_path` aux côtés de `cv` dans `talent_identity.links`.
  - Mapping explicite des clés publiques (`foundation` -> `talent_snapshot` avec normalisation `yearsExp`, `experience` -> `talent_experience`, `skills` -> `talent_skills`, `evidence` -> `talent_evidence`, `work_style` -> `talent_style`, `motivation` -> `talent_motivation`) vers les colonnes réelles de `talent_dna`.
  - Conservation des deux formats dans `applications.dna_snapshot` pour compatibilité avec le matching IA (`talent_*`) et les vues RH (`foundation`, `work_style`, etc.).
  - Déplacement de l'envoi des notifications après `res.status(202).json(...)` en tâche asynchrone.

## Vérification
- `cd Backend && npx tsc --noEmit && NODE_ENV=test npx jest --forceExit` : 4 suites, 62 tests réussis.
- Rejeu navigateur d'une candidature sur `/fr/apply/<shareLink>` et vérification de l'absence d'erreur `talent_dna` dans les logs Backend.

## Statut
**Corrigé**.
