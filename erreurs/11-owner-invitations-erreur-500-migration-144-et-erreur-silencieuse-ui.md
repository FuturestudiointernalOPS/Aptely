# 11 — Invitations d'équipe : erreur 500 base (migration 144) et échec silencieux dans l'interface

## Problème (symptômes exacts)
1. Sur `/fr/company/settings/settings`, au chargement de la page, les requêtes `GET /api/backend/institution/invitations` et `POST /api/backend/institution/invitations` renvoient HTTP `500` (`Failed to fetch invitations` / `Failed to create invite link`), et la carte « Lien d'invitation » affiche une URL cassée `http://localhost:3000/join/` ainsi que le code `--------` avec des boutons « Copier » actifs.
2. Sur `/fr/company/settings/hr`, lors de l'envoi d'une invitation dans la fenêtre modale « Inviter dans l'équipe » (`POST /institution/invitations` -> `500`), aucun message d'erreur n'apparaît dans la fenêtre modale (le bandeau d'erreur est rendu derrière le modal et disparaît après 3,5 s).

## Étapes pour reproduire
1. Ouvrir `/fr/company/settings/settings` en Owner : observer les 500 réseau sur `/institution/invitations` et l'URL `/join/` vide.
2. Ouvrir `/fr/company/settings/hr`, cliquer « Ajouter des membres », saisir un email fictif puis cliquer « Envoyer l'invitation » : la modale reste ouverte sans message visible.

## Cause racine
- **Côté base de données (staging)** : comme documenté dans `erreurs/02-inscription-erreur-500-migrations-140-a-144-absentes.md`, la migration 144 (`token_hash`, `expires_at` sur `institution_invitations`) n'est pas encore appliquée sur Supabase staging (`Backend/src/modules/institution/institution.controller.ts` lignes 1088 et 1192). Conformément aux règles de la mission, aucune requête SQL ni contournement de sécurité n'est appliqué dans le code backend.
- **Côté Frontend (`hr/page.tsx` et `settings/page.tsx`)** :
  - `FrontEnd/src/app/company/settings/hr/page.tsx` n'affichait `feedback` que sur la page sous-jacente, jamais à l'intérieur du `<Modal>` ; de plus `handleCopyInviteLink` / `handleCopyInviteCode` ignoraient silencieusement un retour `null`.
  - `FrontEnd/src/app/company/settings/settings/page.tsx` rendait `/join/${displayInviteToken}` même lorsque `displayInviteToken` était vide suite à une erreur serveur.

## Correction appliquée
- **`FrontEnd/src/app/company/settings/hr/page.tsx`** : ajout d'un état `inviteModalFeedback` affiché directement dans le modal d'invitation (`role="alert"`) pour `handleInviteMember`, `handleCopyInviteLink` et `handleCopyInviteCode`, avec remontée explicite de l'erreur si la création ou la récupération échoue.
- **`FrontEnd/src/app/company/settings/settings/page.tsx`** : suivi de `inviteLoadError` et remplacement de l'URL `/join/` cassée et de `--------` par un bandeau d'indisponibilité (`institution.settings.inviteLink.unavailable`) lorsque l'API d'invitation échoue.
- **`FrontEnd/src/i18n/locales/fr.json`** & **`en.json`** : ajout de la clé `institution.settings.inviteLink.unavailable`.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : succès.
- Rejeu navigateur sur `/fr/company/settings/hr` et `/fr/company/settings/settings`.

## Statut
- **Mise à jour du 11/12/2026 : Corrigé, à vérifier.** La migration 144 (avec 140 à 145) a été appliquée sur la base de staging le 11/12/2026 vers 15h20. Reste à confirmer par une invitation réelle (création du lien + envoi d'une invitation RH).
- **UI Frontend : Corrigé** (affichage clair de l'erreur dans la modale et suppression du faux lien `/join/`).
- **Erreur 500 `/institution/invitations` : À faire côté base** — le propriétaire du projet doit exécuter `erreurs/appliquer-migrations-140-a-144.sql` (en particulier la migration 144 sur `institution_invitations`) dans le SQL Editor de Supabase staging.
