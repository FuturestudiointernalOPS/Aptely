# 41 — Isolation multi-entreprises : accès aux données d'une autre entreprise (IDOR) et petites fuites

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026, Partie A)
**IDs de l'audit :** S3, S4, S5, S14, S15, S16 (et S13, non traité)
**Statut :** **Corrigé** (commit `e205d32`, Vague 1, agent 1B), sauf S13 : **Reporté**.
**Solution :** [`solutions/41-isolation-multi-entreprises-idor-et-fuites.md`](../solutions/41-isolation-multi-entreprises-idor-et-fuites.md)

> « IDOR » : une route vérifie que l'utilisateur est connecté et a la bonne permission, mais **pas** que l'objet demandé (par son identifiant) appartient à son entreprise. Un membre de l'entreprise A peut alors agir sur un objet de l'entreprise B en connaissant son identifiant.
> Numéros de ligne au moment de l'audit (commit `89fa6df`). Ces failles ont été trouvées par lecture du code, pas exploitées.

| ID | Gravité | Problème | Cause (fichier:ligne) |
|---|---|---|---|
| S3 | Majeur | Signer ou rejeter une étape de signature d'un document d'onboarding d'**une autre entreprise** | `Backend/src/modules/onboarding/onboarding.controller.ts:753-830` (`signDocument`) et `:836-875` (`rejectSignerStep`) : le document était cherché par `id` seul ; seul le rôle du signataire était contrôlé, dans l'entreprise de l'appelant. `getSigningChain` / `initSigningChain` avaient le même défaut. |
| S4 | Majeur | Lire un entretien d'une autre entreprise (lien de visio, emails des intervieweurs) | `Backend/src/modules/interviews/interviews.controller.ts:57-97` : `GET /interviews/:id` sans filtre `institution_id`. |
| S5 | Mineur | Obtenir le lien de partage d'une candidature d'une autre entreprise | `Backend/src/modules/applications/applications.controller.ts:446-461` : `GET /applications/:id/share-link` sans contrôle de propriété. |
| S14 | Mineur | `/health`, public, exposait la configuration d'envoi d'emails et la latence de la base | `Backend/src/app.ts:105` |
| S15 | Mineur (latent) | Avec l'en-tête `X-Workspace-Id: individual`, la permission est sautée mais `req.user.institutionId` reste renseigné : un contrôleur pourrait agir sur l'entreprise sans permission | `Backend/src/middleware/permissions.middleware.ts:345-367` (`requirePermissionOrPersonalWorkspace`) |
| S16 | Mineur | Côté candidat, « marquer comme lu » marquait aussi les messages **internes** (entre recruteurs) ; les aperçus de fil pouvaient refléter ces messages | `Backend/src/modules/messages/messages.controller.ts:276-281` (`markRead`) et `listThreads` |
| S13 | À arbitrer | Le rôle RH a `compensation.manage` par défaut (accès aux salaires) | `Backend/src/middleware/permissions.middleware.ts:245` (toujours présent, lignes 222/234/244 au 11/12) |

## Symptôme observé
Aucun symptôme visible en usage normal : ces failles ne se voient que si quelqu'un forge une requête avec l'identifiant d'un objet d'une autre entreprise. C'est précisément ce qui les rend dangereuses pour un SaaS B2B.

## Statut
- S3, S4, S5, S14, S15, S16 : **Corrigé** (tests automatisés d'isolation ajoutés).
- S13 : **Reporté**. La décision n°5 (`DECISIONS.md`) est de retirer `compensation.manage` des permissions par défaut du rôle RH (l'Owner peut l'accorder dans la matrice) ; ce n'est pas encore fait dans le code.
