# 15 — Traductions FR cassées (`{{fiches de poste}}`), traces d'anciens rôles, et navigation Onboarding / Équipe

## Problème (symptômes exacts)
1. Plusieurs libellés français contenaient des remplacements automatiques cassés de `role` en `fiches de poste`, notamment :
   - Variables d'interpolation cassées `{{fiches de poste}}` sur `/fr/company/recruitment/roles/[id]/finalize` (`finalize.hint`, `roles.dashboard.finalize.variablesHint`).
   - Chaînes mixtes ou grammaticalement cassées : `"fiches de poste Identity"`, `"fiches de poste Mission"`, `"fiches de poste Fit"`, `"fiches de poste Principal"`, `"fiches de poste du membre mis à jour"`, `"leur fiches de poste dans le score final"`, `"Veuillez sélectionner une fiche de poste"`.
2. Des libellés interdits par la simplification des 4 rôles (Super-admin, Owner, HR, Candidate) apparaissaient encore dans l'interface et les traductions : `"recruteur"` / `"Recruteur"`, `"Hiring Manager"`, `"Manager recruteur"`, `"Responsable RH"`, `"Membre"`, `"propriétaire/admin/membre"`, `"Ratification directeur"`, `"Rôle personnalisé"`.
3. Sur `/fr/company/recruitment/roles/[id]/finalize`, plusieurs textes s'affichaient en anglais (`Select candidates to email`, `Select all`, `Deselect all`, `Approved`).
4. Dans la barre latérale (`Sidebar.tsx`), deux entrées portaient le même libellé `"Équipe"` (`/company/employees` et `/company/settings/hr`), et la page `/company/recruitment/onboarding` n'avait aucun lien dans la barre latérale.
5. Sur `/fr/company/settings/access-status?state=approved&reason=already_member`, le motif brut `already_member` s'affichait sans traduction.
6. Sur `/fr/company/employees` et `/fr/company/recruitment/applications`, le mot/statut brut `HIRED` apparaissait sans libellé français.

## Étapes pour reproduire
Parcourir en français (`/fr`) la page d'accueil, `/company/settings/permissions`, `/company/settings/hr`, `/company/settings/access-status?state=approved&reason=already_member`, `/company/employees`, et `/company/recruitment/roles/[id]/finalize`.

## Cause racine
- Remplacement massif `role` -> `fiches de poste` appliqué sans discernement sur `FrontEnd/src/i18n/locales/fr.json` lors d'un précédent lot, et clés restantes d'anciens rôles/statuts avant la simplification (`erreurs/04`).
- Clés i18n manquantes pour `finalize.*`, `institution.accessStatus.reason.*`, `status.hired`.
- `Sidebar.tsx` utilisait `"Équipe"` pour deux routes distinctes et n'incluait pas `ROUTES.company.recruitment.onboarding`.

## Correction appliquée
- **`FrontEnd/src/i18n/locales/fr.json` et `en.json`** :
  - Correction de toutes les clés `fiches de poste` cassées (dont `{{fiches de poste}}` -> `{{role}}`), nettoyage de tous les anciens intitulés de rôles (`recruteur`, `Hiring Manager`, `Manager recruteur`, `Responsable RH`, `Membre`, `directeur`, `propriétaire/admin/membre`, `Rôle personnalisé`), traduction des textes anglais de la page d'accueil (`Capability Records`, `Workflow Manager`, `Soft Skills`, `Aptely Jobs`) et ajout des clés manquantes (`finalize.*`, `institution.accessStatus.reason.*`, `status.hired`, `applications.status.hired`, `hr.employees.status.HIRED`).
  - Distinction `nav.employees` (« Collaborateurs » / « Employees ») vs `nav.team` (« Équipe » / « Team »).
- **`FrontEnd/src/components/Sidebar.tsx`** : mise à jour de `nav.employees` et ajout du lien « Intégration » (`ROUTES.company.recruitment.onboarding`) dans `rhItems`.
- **`FrontEnd/src/app/company/settings/hr/page.tsx`** & **`permissions/page.tsx`** : libellés de statut ramenés à `Owner` / `Actif` (plus de `Admin` / `Member`).
- **`FrontEnd/src/app/company/settings/access-status/page.tsx`** : traduction du paramètre `reason`.
- **`FrontEnd/src/app/company/employees/page.tsx`**, **`applications/page.tsx`**, **`StatusBadge.tsx`**, **`api.types.ts`** : prise en charge et traduction du statut `HIRED` (« Embauché ») et suppression de l'occurrence brute dans le texte d'aide.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : succès (`i18n OK: 4439 keys`).
- Rejeu navigateur sur les écrans concernés.

## Statut
**Corrigé**.
