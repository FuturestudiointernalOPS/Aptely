# 58 — Vague 3 : UX entreprise et candidat, i18n, modules RH, `/tarifs`, bucket `vault-proofs`

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026, §3 lignes 18-21 et §4)
**Statut :** **Reporté** (Vague 3)

> Numéros de ligne au moment de l'audit (commit `89fa6df`). Regroupement des sujets non bloquants ; chaque ligne pourra devenir sa propre fiche au moment de la correction.

## UX entreprise
| ID | Symptôme | Cause / emplacement | Décision / piste |
|---|---|---|---|
| A1-11 | Modules RH vides, impossible d'ajouter ou d'importer ses salariés | Les employés ne naissent que d'une embauche ; aucun endpoint de création ni d'import | Décision n°4 : **ajout manuel + import CSV** |
| A1-12 | CV Studio entreprise : champ obligatoire « UUID du candidat » ; page absente du menu | `FrontEnd/src/app/company/recruitment/cv-studio/page.tsx:87,104-111,216` | Sélecteur de candidat par nom, ou lancement depuis la fiche candidature |
| A1-13 | Aucun prix sur `/tarifs` | `FrontEnd/src/app/tarifs/page.tsx` | Décision n°6 : **pas de prix**, mention « tarif sur devis » et réponse claire à la FAQ « engagement » |
| A1-14 | `/company/settings` renvoie 404 ; le menu pointe vers `/company/settings/settings` | Routing | Créer une redirection `/company/settings` |
| A1-19 | « Candidatures » absent de la sidebar desktop (présent sur mobile) | `FrontEnd/src/components/Sidebar.tsx:179` (retrait volontaire commenté) | Remettre l'entrée |
| — | Statut de rôle « Active » codé en dur | `FrontEnd/src/app/company/recruitment/roles/RolesClient.tsx:44` | Passer par `t()` |

## UX candidat
- `/candidate/onboarding` et `/candidate/learning` n'ont pas de sens pour un candidat (contenu post-embauche).
- CV Studio candidat redemande un PDF au lieu de proposer le CV enregistré.
- Formulaire de candidature en 7 étapes : pays non pré-rempli, années d'expérience à 0.
- Enums bruts sur le profil public (« IMMEDIATE », « CV / Resume », P22).
- Consentements fins RGPD (suite de P6, décision n°7 : « plus tard »).

## i18n et formats
- Libellés anglais sur `/fr` : « Goals & OKRs », « Nouveau goal », « Planifier une interview », secteurs, pays (« Ivory Coast »).
- Sur `/en` : « CANDIDAT », « Passer en mode clair », « Job Post Sheets ».
- Formats non localisés : « 79.5% » au lieu de « 79,5 % », « 1 Départements », « Seniorv1 », placeholders « Elon Musk / elon@spacex.com », échelles « 3/5 » contre « Impact 3/10 ».
- Notifications internes et email de recommandation en anglais (`Backend/src/modules/applications/applications.public.controller.ts:399`, `Backend/src/modules/vault/vault.controller.ts`, gabarit de l'email).

## Sécurité / stockage
- Bucket **`vault-proofs` public** : `Backend/src/services/storage.service.ts:20` le range dans `PUBLIC_BUCKETS`. Les preuves du candidat sont donc lisibles par quiconque obtient l'URL. À rendre privé et servir par URL signée ou par jeton (comme le CV du profil public, fiche 42). Vérification de l'état réel du bucket : fiche 49.
- S13 (`compensation.manage` par défaut pour le RH) : voir fiche 41.

## Statut
**Reporté.**
