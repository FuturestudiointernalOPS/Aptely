# 44 — `npm run check` rouge, procédure des migrations 140-144 et absence de contrôle de schéma (Vague 0)

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026, Partie A §7)
**IDs de l'audit :** A1-02 / P1, A1-03, A1-04 (côté outillage), Top 10 action n°1, « remettre `npm run check` au vert »
**Statut :** **Corrigé** (commit `59fe8d2`, Vague 0). Migrations 140 à 145 appliquées sur staging le 11/12/2026 : **Corrigé, à vérifier** par un test réel d'inscription et d'invitation (fiches 02 et 11). Le test de fumée du 11/12/2026 a utilisé les comptes de démo : ni inscription ni invitation n'ont été testées.
**Solution :** [`solutions/44-check-rouge-outillage-et-migrations-vague-0.md`](../solutions/44-check-rouge-outillage-et-migrations-vague-0.md)

## Problème 1 — Le hook pre-push serait rouge pour 4 raisons

### Symptôme observé
`npm run check` (racine) s'arrête dès la première étape en erreur. Sous-commandes lancées séparément :

| Étape | Résultat | Cause (fichier:ligne, au moment de l'audit) |
|---|---|---|
| Backend `dead-code` (knip) | FAIL | Export inutilisé `resolveOfferActorType` (`Backend/src/modules/offers/offers.service.ts:22`) |
| Backend `test` | FAIL | `cross-env: Permission denied` : le fichier de `node_modules/.bin` n'a pas le bit exécutable dans cette copie du dépôt (`Backend/package.json`, script `test`) |
| FrontEnd `lint` | FAIL | `FrontEnd/src/components/JitsiEmbed.tsx:37` : ref modifiée pendant le rendu (`onCloseRef.current = onClose`), interdit par la règle React |
| FrontEnd `dead-code` (knip) | FAIL | Export inutilisé `API_URL` (`FrontEnd/src/lib/apiHelper.ts:23`) |

Toutes les autres étapes (lint backend, type-check, i18n, vitest, jest lancé à la main) passaient.

## Problème 2 — Migrations présentes dans le dépôt mais absentes de la base

### Symptôme
Inscription en 500 (« Failed to create OTP ») et invitations RH en 500 : voir fiches 02 et 11.

### Cause
- Les migrations 140 à 144 n'avaient pas été appliquées sur staging (elles s'appliquent à la main, voir `AGENTS.md`).
- Le script `erreurs/appliquer-migrations-140-a-144.sql` n'était pas rejouable (la contrainte de 140 échouait au second lancement) ni transactionnel.
- Rien, au démarrage du backend, ne signalait qu'une colonne attendue manquait : on ne le découvrait qu'au premier 500.

## Statut
- Check au vert : **Corrigé**.
- Script de migrations rejouable + contrôle de schéma au démarrage : **Corrigé**.
- Application des migrations 140 à 145 sur staging (11/12/2026 vers 15h20, plus aucune colonne manquante) : **Corrigé, à vérifier** par une inscription et une invitation réelles.
- Production : à appliquer avant tout déploiement du code de Vague 1 (la 145 doit précéder le code qui lit `include_cv` et `email_sent_at`).
