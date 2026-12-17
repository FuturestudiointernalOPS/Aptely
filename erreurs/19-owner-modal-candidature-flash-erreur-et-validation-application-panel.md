# 19 — Tiroir détail candidature (flash d'erreur + champs vides), bouton Valider masqué sur `FINISHED` et race `403` sur `/messages`

## Problème (symptômes exacts)
1. À l'ouverture du tiroir **« Détail du formulaire candidat »** sur `/fr/company/recruitment/roles/[id]`, le message « Impossible de charger les détails de cette candidature. » s'affiche brièvement pendant ~1–2 s avant le rendu des données. Dans ce même tiroir, les sections 2 à 6 affichaient `-` pour les candidatures enregistrées au format `talent_*`.
2. Sur `/fr/company/recruitment/applications/[id]`, lorsqu'une candidature passe au statut `FINISHED` (analyse IA terminée), les boutons **« Valider la candidature »**, **« Rejeter »** et **« Arrêter »** disparaissent de la barre d'actions de `ApplicationPanel`. La disponibilité `IMMEDIATE` et l'unité `4y` restaient non traduites.
3. Lors d'une navigation directe vers `/fr/company/recruitment/applications/[id]/messages`, deux requêtes `GET /applications/:id` partaient avec `403` avant qu'une troisième ne réussisse en `200`.

## Étapes pour reproduire
1. Sur `/fr/company/recruitment/roles/[id]`, cliquer sur une candidature pour ouvrir le tiroir latéral.
2. Ouvrir `/fr/company/recruitment/applications/[id]` d'une candidature en statut `FINISHED` : le bouton « Valider la candidature » est absent.
3. Naviguer directement vers `/fr/company/recruitment/applications/[id]/messages` et observer les logs réseau.

## Cause racine
- `FrontEnd/src/app/company/recruitment/roles/[id]/CandidateApplicationModal.tsx` affichait `!application` avant le premier `useEffect` (`loading` initialisé à `false`) et ne lisait que `foundation`/`experience`/`skills`/`evidence`/`work_style`/`motivation` sans repli sur `talent_snapshot`, `talent_experience`, `talent_skills`, `talent_evidence`, `talent_style`, `talent_motivation`, `yearsExp` et `cv_path`.
- `FrontEnd/src/components/ApplicationPanel.tsx` incluait `"FINISHED"` dans `isDecisionFinalized` (ligne 444), masquant la barre d'actions de validation/rejet ; de plus `availLabel` gérait `IMMEDIATELY` mais pas `IMMEDIATE`.
- `FrontEnd/src/app/company/recruitment/applications/[id]/messages/page.tsx` appelait `GET /applications/:id` sans attendre `useWorkspace()` (`!wsLoading && active.kind === "institution"`).

## Correction appliquée
- **`FrontEnd/src/app/company/recruitment/roles/[id]/CandidateApplicationModal.tsx`** : état `hasFetched` empêchant le faux message d'erreur pendant le chargement initial, et lecture des deux schémas (`foundation`/`talent_snapshot`, `experience`/`talent_experience`, etc., `yearsExp`, `cv_path`).
- **`FrontEnd/src/components/ApplicationPanel.tsx`** : retrait de `"FINISHED"` de `isDecisionFinalized`, ajout de `IMMEDIATE` dans `availLabel` et clé `common.yearsShort` (`ans` / `y`).
- **`FrontEnd/src/app/company/recruitment/applications/[id]/messages/page.tsx`** : attente de `!loading && !wsLoading` et vérification `active.kind === "institution"` via `useWorkspace()` avant le chargement.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : 6 fichiers, 23 tests OK, `i18n OK: 4478 keys`.
- Rejeu navigateur sur le tiroir candidat, la fiche candidature et la messagerie.

## Statut
**Corrigé**.
