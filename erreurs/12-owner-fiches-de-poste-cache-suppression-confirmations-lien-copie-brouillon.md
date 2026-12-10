# 12 — Fiches de poste : synchronisation de suppression, confirmations, lien copié sans locale, et création de brouillon incomplet

## Problème (symptômes exacts)
Sur `/fr/company/recruitment/roles`, `/roles/create` et `/roles/[id]` :
1. Après suppression d'une fiche de poste (`DELETE /roles/:id` -> `200`), la fiche et le compteur (`11 fiches de poste créées`) restent affichés dans la liste jusqu'au rechargement complet de la page.
2. Le clic sur **« Copier le lien »** copie `http://localhost:3000/apply/<shareLink>` sans préfixe `/fr`, et sur `/roles/[id]` le bouton « Partager le lien personnalisé » reste cliquable même sur un brouillon (`DRAFT`).
3. Les actions **Arrêter** et **Annuler** s'exécutent sans fenêtre de confirmation, et **Supprimer** utilise un `window.confirm` natif.
4. Dans `/roles/[id]`, l'accordéon « Modifier la fiche » affiche le grand en-tête `Créer une fiche de poste` avec une flèche de retour ; à la création (`/roles/create`), le bouton s'intitule « Publier la Fiche de Poste » alors qu'il crée un `DRAFT`, et aucun bouton ne permet d'enregistrer un brouillon incomplet pour tester le blocage « Compléter la fiche ».

## Étapes pour reproduire
1. Sur `/fr/company/recruitment/roles`, supprimer une fiche de poste `[QA]` : elle reste visible avant F5.
2. Sur `/fr/company/recruitment/roles/create`, tenter de créer une fiche avec uniquement un titre : impossible de sauvegarder un brouillon incomplet ; avec 7 champs remplis, le bouton dit « Publier » mais crée un brouillon.
3. Cliquer sur « Copier le lien » sur une fiche active : le lien copié ne contient pas `/fr`.

## Cause racine
- `FrontEnd/src/app/company/recruitment/roles/actions.ts` appelait `revalidatePath("/roles")` (route inexistante) au lieu de `/[locale]/company/recruitment/roles`.
- `FrontEnd/src/app/company/recruitment/roles/RolesClient.tsx` n'écoutait pas les mises à jour de `initialRoles` (`useState(initialRoles)` sans `useEffect`), utilisait `window.confirm` uniquement pour la suppression, et copiait `role.shareLink` brut sans `localizePath`.
- `FrontEnd/src/app/company/recruitment/roles/[id]/page.tsx` n'ajoutait pas `localizePath` à `copyRoleLink` et ne désactivait pas le bouton de partage quand `role.status !== "ACTIVE"`.
- `FrontEnd/src/components/RoleDnaForm.tsx` affichait le `<h1>` de création même quand `isUpdate={true}`, utilisait la clé `roles.publishDna` comme libellé par défaut, et n'exposait pas d'action « Enregistrer en brouillon ».

## Correction appliquée
- **`FrontEnd/src/app/company/recruitment/roles/actions.ts`** : `revalidateRolePages(roleId)` revalide `/company/recruitment/roles`, `/fr/company/recruitment/roles`, `/en/company/recruitment/roles` et le détail `[id]`.
- **`FrontEnd/src/app/company/recruitment/roles/RolesClient.tsx`** : synchronisation de `roles` sur changement de `initialRoles` + `router.refresh()` après chaque action ; ajout d'un `<Modal>` de confirmation unifié pour `stop`, `cancel` et `delete` ; localisation de l'URL copiée via `localizedShareUrl` (`/fr/apply/...`).
- **`FrontEnd/src/app/company/recruitment/roles/[id]/page.tsx`** : localisation du lien copié et désactivation du bouton « Partager » hors statut `ACTIVE`.
- **`FrontEnd/src/components/RoleDnaForm.tsx`** : masquage du titre « Créer une fiche de poste » quand `isUpdate === true`, remplacement du libellé par défaut par `roles.create.submit` (« Créer la fiche de poste »), et ajout du bouton secondaire **« Enregistrer en brouillon »** (exigeant au moins un titre >= 2 caractères) afin de pouvoir créer un brouillon incomplet et déclencher le garde-fou « Compléter la fiche » lors de la tentative de publication.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : succès.
- Rejeu navigateur en Phase 1 : création d'un brouillon incomplet bloqué par « Compléter la fiche », publication fiche complète, copie lien `/fr/apply/...`, modification via accordéon, arrêt/annulation/suppression avec modale de confirmation et disparition immédiate.

## Statut
**Corrigé**.
