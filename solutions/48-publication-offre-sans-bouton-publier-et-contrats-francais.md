# Solution 48 — Fiche de poste : bouton « Publier » et types de contrat français

**Fiche problème :** [`erreurs/48-publication-offre-sans-bouton-publier-et-contrats-francais.md`](../erreurs/48-publication-offre-sans-bouton-publier-et-contrats-francais.md)
**IDs :** A1-08, A1-09
**Commit :** _à compléter_
**Statut :** **En cours** (fiche à compléter à réception du compte-rendu de l'agent)

## Le problème en une phrase
Publier une offre demandait trois actions faute de bouton « Publier » sur la fiche, et le type de contrat ne proposait ni CDI, ni CDD, ni alternance.

## Cause racine
- Création forcée en `DRAFT` (`Backend/src/modules/roles/roles.controller.ts:130`) ; publication disponible seulement dans la liste (`RolesClient.tsx:292`) ; « Partager » désactivé sur la fiche (`roles/[id]/page.tsx:607`).
- Options de contrat anglophones (`FrontEnd/src/components/RoleDnaForm.tsx:501-505`).

## Solution apportée
_À compléter :_
- [ ] Choix « Enregistrer le brouillon / Publier » à la création ?
- [ ] Bouton « Publier » sur la fiche et activation de « Partager » ensuite
- [ ] Valeurs stables des contrats (CDI, CDD, alternance, stage, freelance…) et libellés i18n
- [ ] Compatibilité avec les fiches existantes (anciennes valeurs Full-time / Contract…) : migration de données ou correspondance à l'affichage ?

## Fichiers modifiés
_À compléter._ Pressentis : `Backend/src/modules/roles/roles.controller.ts`, `FrontEnd/src/app/company/recruitment/roles/[id]/page.tsx`, `FrontEnd/src/components/RoleDnaForm.tsx`, `FrontEnd/src/i18n/locales/fr.json`, `en.json`.

## Commit
_À compléter._

## Comment vérifier
**Automatique** — _à confirmer_ : `FrontEnd/src/app/company/recruitment/roles/[id]/page.test.tsx` (non commité au 11/12 15h30).

**Manuel** — _à compléter_. Proposition :
1. En Owner, créer une fiche et la publier directement (ou depuis la fiche) : le lien de partage est copiable sans repasser par la liste.
2. Le sélecteur de contrat propose CDI, CDD, alternance ; une ancienne fiche « Full-time » s'affiche correctement.
3. `npm --prefix FrontEnd run i18n:check` passe.

## Limites et suites
_À compléter._ Lié : expiration automatique des offres (fiche `erreurs/51`, Reporté).
