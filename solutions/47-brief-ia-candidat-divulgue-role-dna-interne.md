# Solution 47 — Brief de préparation IA : seulement les champs publics de l'offre, dans la langue du candidat, avec vouvoiement

**Fiche problème :** [`erreurs/47-brief-ia-candidat-divulgue-role-dna-interne.md`](../erreurs/47-brief-ia-candidat-divulgue-role-dna-interne.md)
**IDs :** P10, S12
**Commit :** `dd86c7d` — `fix(prep): le brief IA ne reçoit que l'offre publique, langue et vouvoiement imposés`
**Statut :** **Corrigé** (vérifié en navigateur le 11/12/2026 vers 15h45, voir « Vérification navigateur »)

## Le problème en une phrase
Le brief IA destiné au candidat recevait tout le Role DNA interne de la fiche de poste (et pouvait donc en divulguer des critères), était rédigé en anglais et parlait du candidat à la 3e personne.

## Cause racine
- `Backend/src/modules/prep/prep.controller.ts:74, 90-91, 107, 259-260` : tout `role_dna.full_form_json` (jusqu'à 6 000 caractères : critères internes, management, contexte d'évaluation) était injecté dans le prompt.
- Prompt entièrement en anglais, sans consigne de langue ni de vouvoiement.
- Le brief en cache était renvoyé tel quel, y compris les anciens briefs générés avec le Role DNA complet.

## Solution apportée
- **Nouveau module pur** `Backend/src/modules/prep/prep.prompt.ts` (sans accès base, donc testable directement) :
  - `extractPublicRoleContext(fullForm)` : passe par `deriveRoleFieldsFromFullForm` (le mapper de l'offre publique) et ne garde que **titre, description, lieu, type de contrat**, c'est-à-dire les mêmes champs que l'offre publique (`roles.public.controller.ts`). Pourquoi : le candidat voit déjà ces champs, rien d'autre ne peut fuiter ; et s'appuyer sur le même mapper évite deux définitions divergentes de « ce qui est public ».
  - `resolvePrepLocale(headers)` : en-tête `x-locale`, sinon `Accept-Language`, sinon `fr`.
  - `buildPrepPrompt(...)` : impose la langue de sortie, le vouvoiement (« vous », jamais « tu » ni la 3e personne) et l'interdiction d'inventer des exigences absentes de l'offre.
  - `PREP_PROMPT_VERSION = 2` et `isPrepBriefCurrent(row, locale)`.
- **Cache** : les briefs sont stockés avec `prompt_version: 2` et `locale` dans le JSONB `brief`. `getPrepBrief` ne renvoie un brief que s'il est à la version courante **et** dans la locale demandée ; sinon `null`, et le front propose d'en générer un. Les anciens briefs ne sont donc plus servis. Aucune donnée supprimée, aucune migration (champs ajoutés dans le JSONB existant).
- `prep.controller.ts` : l'ancien `buildPrepPrompt` et `extractRoleTitleFromDna` sont retirés au profit du module.

## Fichiers modifiés
- `Backend/src/modules/prep/prep.controller.ts`
- `Backend/src/modules/prep/prep.prompt.ts` (nouveau)
- `Backend/tests/unit/prep-brief.test.ts` (nouveau)

## Comment vérifier
**Automatique**
- `Backend/tests/unit/prep-brief.test.ts` (5 tests) : seuls les champs publics du poste sont exposés au modèle ; français et vouvoiement imposés pour `fr` ; anglais imposé pour `en` ; priorité `x-locale` puis `Accept-Language`, `fr` par défaut ; rejet des briefs de l'ancien prompt ou d'une autre langue.
- `npm run check` à la racine est vert.

**Manuel**
1. Sur une fiche de test, ajouter dans le Role DNA un critère interne repérable (par exemple « encadre 2 développeurs juniors ») absent de la description publique.
2. En candidat ayant postulé à cette fiche, sur `/fr/candidate/prep` : l'ancien brief n'est plus affiché ; générer un brief. Il doit être en français, adressé en « vous », et ne pas mentionner le critère interne.
3. Passer sur `/en/candidate/prep` : le brief français n'est pas servi ; en générer un nouveau, en anglais.

## Vérification navigateur (test de fumée du 11/12/2026 vers 15h45)
Comptes de démo, serveurs locaux, base staging avec les migrations 140 à 145.
- Brief de préparation généré en **12 s**, **en français**, adressé au candidat en **« vous »**, **sans critère interne** de la fiche. **P10 / S12 vérifiés.**
- Anomalie voisine : l'enum brut `INTERMEDIATE` apparaît dans le texte du brief (fiche `erreurs/59`).

## Limites et suites
- **Un seul brief par candidature** : changer de langue demande de régénérer le brief, qui remplace le précédent.
- Le comportement d'un LLM n'est pas déterministe : les tests portent sur le **prompt envoyé**, pas sur la réponse. Le modèle peut encore formuler des approximations à partir du profil du candidat.
- Les anciens briefs (contenant potentiellement des informations internes) restent en base, simplement plus servis. Une purge éventuelle serait une décision séparée.
