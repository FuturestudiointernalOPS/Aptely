# Solution 47 — Brief de préparation IA : seulement les champs publics de l'offre, dans la langue du candidat, à la 2e personne

**Fiche problème :** [`erreurs/47-brief-ia-candidat-divulgue-role-dna-interne.md`](../erreurs/47-brief-ia-candidat-divulgue-role-dna-interne.md)
**IDs :** P10, S12
**Commit :** _à compléter_
**Statut :** **En cours** (fiche à compléter à réception du compte-rendu de l'agent)

## Le problème en une phrase
Le brief IA destiné au candidat recevait tout le Role DNA interne de la fiche de poste (et pouvait donc en divulguer des critères), était rédigé en anglais et parlait du candidat à la 3e personne.

## Cause racine
`Backend/src/modules/prep/prep.controller.ts:255-286` : prompt en anglais sans consigne de langue ; `:259-260` injecte tout `role_dna.full_form_json`.

## Solution apportée
_À compléter :_
- [ ] Liste des champs envoyés au modèle (alignée sur le DTO public de `roles.public.controller.ts:102-121` ?)
- [ ] Transmission de la locale (en-tête `x-locale` ?) et consigne de langue
- [ ] Consignes de ton : 2e personne (« vous »), interdiction de contredire l'offre
- [ ] Sort des briefs déjà générés (contenant potentiellement des informations internes)

## Fichiers modifiés
_À compléter._ Pressentis (non commités au 11/12 15h30) : `Backend/src/modules/prep/prep.controller.ts`, `Backend/src/modules/prep/prep.prompt.ts` (nouveau).

## Commit
_À compléter._

## Comment vérifier
**Automatique** — _à confirmer_ : `Backend/tests/unit/prep-brief.test.ts` (vérifier notamment qu'aucun champ interne n'apparaît dans le prompt).

**Manuel** — _à compléter_. Proposition :
1. En candidat sur `/fr/candidate/prep`, générer un brief : texte en français, adressé en « vous ».
2. Ajouter un critère interne repérable (ex. « encadre 2 développeurs juniors ») dans le Role DNA d'une fiche de test : il ne doit pas apparaître dans le brief.

## Limites et suites
_À compléter._ Le comportement d'un LLM n'est pas déterministe : le test automatisé doit porter sur le **prompt envoyé**, pas sur la réponse.
