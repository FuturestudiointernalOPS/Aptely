# 59 — Petites anomalies relevées par le test de fumée du 11/12/2026

**Date :** 2026-12-11 (test navigateur vers 15h45 ; comptes de démo, serveurs locaux, base staging avec les migrations 140 à 145)
**IDs :** nouveaux constats, numérotés ici SM-1 à SM-7 (pas d'ID dans l'audit du 10/12)
**Statut :** **Reporté** (aucune n'est bloquante)

Le test de fumée a vérifié les corrections des fiches 40, 43, 45, 46, 47 et 48. En chemin, il a relevé les anomalies ci-dessous. Les causes n'ont **pas encore été recherchées dans le code** : les emplacements indiqués sont des points de départ probables, pas des causes établies.

| ID | Anomalie observée | Où regarder (point de départ) | Lien |
|---|---|---|---|
| SM-1 | Formulaire de candidature : le **pays n'est pas pré-rempli** alors que la ville l'est ; **années d'expérience à 0** | `FrontEnd/src/app/apply/[shareLink]/page.tsx` (pré-remplissage depuis le profil) | Déjà cité dans l'audit (§4) et la fiche 58 |
| SM-2 | Enum brut **`INTERMEDIATE`** dans le texte du brief de préparation IA | `Backend/src/modules/prep/prep.prompt.ts` (niveaux de compétence transmis tels quels au modèle) ou affichage du brief côté candidat | Fiche 47 |
| SM-3 | **« 0/0 Analysés — ENTIÈREMENT ANALYSÉ »** sur une fiche de poste sans aucun candidat | Indicateur d'avancement du matching sur la fiche de poste (`FrontEnd/src/app/company/recruitment/roles/[id]/page.tsx`) | Fiches 45, 55 |
| SM-4 | Un paramètre **`redirect` hérité d'une session précédente** (candidat) envoie brièvement le founder sur `/fr/candidate/dashboard` après sa connexion | Gestion de `redirect` à la connexion (`FrontEnd/src/app/login/…`, `FrontEnd/src/lib/authGuard.ts` / `createAuthRedirect`) : le chemin de retour n'est pas confronté au rôle de l'utilisateur qui se connecte | Fiches 43, 46 |
| SM-5 | Statut incohérent **pendant quelques secondes** : « TERMINÉ » sur la page préparation, « Analyse en cours » sur le dashboard candidat | Deux pages qui lisent le statut à des moments différents (`FrontEnd/src/app/candidate/prep/…`, `FrontEnd/src/app/candidate/dashboard/page.tsx`) | Fiche 56 |
| SM-6 | Le formulaire de création de fiche de poste **n'a pas de champ « description »** ; les textes obligatoires sont « Mission 90 jours » et « Réussite à 6 mois » | `FrontEnd/src/components/RoleDnaForm.tsx`. Depuis `b037848`, l'offre publique préfère `description` à `mission90Day` (`role-form.mapper.ts`) : sans champ dédié, c'est encore la mission qui sert de description | Fiches 46, 52 |
| SM-7 | **Pas de toast « lien copié »** au clic sur « Partager » | Bouton « Partager » de `FrontEnd/src/app/company/recruitment/roles/[id]/page.tsx` | Fiche 48 |

Point également noté « échec » par le test, mais classé UX : l'écran de confirmation après candidature ne reste affiché que 3 s. Il est traité dans la **fiche 50** (P12, Reporté).

## Données créées sur staging par le test (à nettoyer à la main)
**Ne pas supprimer automatiquement.** Elles s'ajoutent aux données de l'audit du 10/12 (`reports/audit-parcours-2026-12-10/RAPPORT.md`, annexe D).

| Type | Identifiant | Détail |
|---|---|---|
| Fiche de poste | `abb74d25-b6be-410a-8280-1a6014b84264` | « [SMOKE 2026-12-11] Développeur Backend », lien public `role-gJ1rfyB6`, **ACTIVE** (donc visible publiquement : la clore ou la supprimer en premier) |
| Candidature | `fd286914-1b4e-4b42-8321-52e905ba535d` | Compte `candidate@aptely.demo`, statut FINISHED (avec ses `match_results`) |
| Brief de préparation IA | `bacc1c7b-8119-4a38-a7da-5d1c8b5a09a4` | Lié à la candidature ci-dessus |

## Statut
**Reporté.** À traiter avec la Vague 3 (fiche 58) ou au fil des fiches liées.
