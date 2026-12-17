# Simplification des rôles : Super-admin, Owner, HR, Candidate

## Le problème (la demande)

Le projet avait beaucoup trop de rôles pour une entreprise : `OWNER`, `ADMIN`, `HR_LEAD`,
`STANDARD_HR`, `HIRING_MANAGER`, `RECRUITER`, `MEMBER`, `CUSTOM` (rôles personnalisés), plus des
« personas » (owner / hr / interviewer / employee). Votre supérieur ne veut garder que :

| Rôle voulu | Où il vit dans le code |
|---|---|
| **Super-admin** | table `super_admins`, espace `/admin` (inchangé) |
| **Owner** | `OWNER` **et** `ADMIN` (ADMIN devient un Owner de plein droit) |
| **HR** | `HR_LEAD` (valeur stockée) : tous les anciens rôles RH y sont ramenés |
| **Candidate** | espace personnel (aucune adhésion à une entreprise), inchangé |

Choix validés avec vous :

- **Niveau application seulement** : rien n'est supprimé dans la base. Les anciennes valeurs peuvent
  rester stockées ; l'application les **traite comme HR**. Aucune migration destructrice, donc
  réversible.
- **ADMIN = Owner** : tous les droits, plusieurs Owners possibles.
- **HIRING_MANAGER, RECRUITER, STANDARD_HR, MEMBER = HR** avec les droits RH complets.

## La cause

Les rôles étaient écrits « en dur » à de nombreux endroits (permissions, invitations, tableau de
bord, menu, validation des offres, signatures, paie…). Il n'existait pas de point unique pour dire
« tout ce qui n'est pas Owner est HR ».

## La solution

### Backend

- **Point unique : `normalizeRole()`** dans `Backend/src/middleware/permissions.middleware.ts`.
  `OWNER` reste `OWNER`, `ADMIN` reste `ADMIN` (niveau Owner), tout le reste (y compris les valeurs
  inconnues) devient `HR_LEAD`. `PENDING` / `SUSPENDED` restent des états, pas des rôles.
- `ROLE_RANK` réduit à OWNER (100) > ADMIN (80) > HR_LEAD (60).
- `DEFAULT_PERMISSIONS` ne contient plus que OWNER, ADMIN, HR_LEAD. Le jeu HR est un **sur-ensemble**
  de ce qu'avaient STANDARD_HR, RECRUITER et HIRING_MANAGER (personne ne perd de droit).
- OWNER et ADMIN reçoivent **toutes** les permissions. Un ADMIN **suspendu** n'en a aucune (cas
  vérifié par test, c'était un piège à l'écriture).
- Personas : seulement `owner` et `hr` (et `candidate` hors entreprise).
- **Invitations** : seuls `ADMIN` (= Owner) et `HR_LEAD` peuvent être proposés ; une invitation ou
  une demande acceptée sans rôle donne **HR** (avant : « MEMBER »).
- **Changement de rôle** : le schéma n'accepte plus que `ADMIN` / `HR_LEAD` (`OWNER` reste réservé
  au transfert de propriété).
- **Rôles personnalisés supprimés** : la création et la modification répondent `410 Gone`, la liste
  est vide, la suppression reste possible pour nettoyer d'éventuelles données (les membres
  repassent HR).
- **Matrice de permissions** : seul HR est configurable (par l'Owner).
- Contrôles de rôle adaptés : paie/rémunération (`compensation`), validation des offres
  (`offer-approvals`), signature de documents d'onboarding, journal de décisions, comptage RH côté
  super-admin. Tous passent par `normalizeRole()`.
- Les réponses de l'API (`/institution/members`, `/me/profile`, `/me/permissions`, `/memberships`,
  vues super-admin) renvoient directement le rôle **normalisé** : l'interface n'a jamais à gérer
  d'ancien rôle.

### Frontend

- Fichiers adaptés : `lib/workspace.tsx`, `lib/companyAccess.ts`, `components/Sidebar.tsx`,
  `TopBar.tsx`, `BottomTabBar.tsx`, `InterviewerPicker.tsx`, `OfferApprovalChain.tsx`, pages
  `company/dashboard`, `company/settings/hr` (équipe), `company/settings/permissions`,
  `company/recruitment/interviews`, `join/[token]`, `admin/institutions`.
- Les menus déroulants n'offrent plus que **Owner** et **RH** ; la section « Rôles personnalisés »
  a disparu ; la page Permissions n'affiche que Owner (lecture seule) et RH (modifiable par
  l'Owner) et n'est accessible qu'à l'Owner.
- Libellés ajoutés (FR/EN) : `perm.role.hr`, `institution.hr.role.hr`, `institution.hr.role.owner`.
  Anciens libellés inutilisés retirés.

### Tests

- `Backend/tests/unit/rbac-permissions.test.ts` réécrit : normalisation, rangs, permissions
  par défaut, ADMIN = Owner, anciens rôles = HR, ADMIN/HR suspendus sans droits, personas.
- Résultat : Backend 4 suites / 62 tests OK ; Frontend 6 fichiers / 23 tests OK, `tsc` et
  `i18n:check` OK.

## Points à connaître

1. **Rien n'est modifié en base.** Un membre stocké `RECRUITER` s'affiche et agit comme HR. Si
   votre supérieur veut aussi nettoyer la base plus tard, ce sera une migration à part.
2. Anciennes lignes `institution_role_permissions` pour les rôles supprimés : ignorées
   (seule la ligne `HR_LEAD` compte).
3. HR n'a **pas** `settings.edit`, `payroll.manage`, `members.manage`, `roles.delete` (comme l'ancien
   HR_LEAD). Pour donner plus de droits à HR : l'Owner coche les cases dans la page Permissions.
4. Mention restante hors périmètre : l'erreur ESLint de `JitsiEmbed.tsx` (« Cannot access refs
   during render ») existait déjà et n'a rien à voir avec les rôles.
