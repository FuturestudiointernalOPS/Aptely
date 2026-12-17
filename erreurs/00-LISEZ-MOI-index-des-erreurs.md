# Répertoire `erreurs/` : index

Chaque fichier explique **un problème rencontré**, **sa cause** et **comment il a été résolu**.

| Fichier | Problème | Statut |
|---|---|---|
| `01-inscription-echoue-appel-api-redirige-vers-404.md` | Inscription : « Registration failed » à cause d'un 404 | Corrigé dans `FrontEnd/middleware.ts` |
| `02-inscription-erreur-500-migrations-140-a-144-absentes.md` | Inscription : 500 car la base de staging n'a pas les migrations 140 à 144 | **Corrigé, à vérifier** : migrations 140-145 appliquées sur staging le 11/12/2026 ; confirmer par une inscription réelle |
| `03-lancement-serveurs-reseau-bloque-et-ancien-processus-next.md` | Au lancement : base inaccessible, port 3000 occupé | Corrigé (environnement) |
| `04-simplification-des-roles-super-admin-owner-hr-candidate.md` | Demande : ne garder que Super-admin, Owner, HR, Candidate | Fait (Backend + Frontend), à tester |
| `10-owner-creation-offre-bloquee-et-boutons-candidature-incoherents.md` | Owner : création d'offre bloquée (`DecisionMaker`), faux spinner IA, bouton Valider sur `VALIDATED` | Corrigé (`ApplicationPanel`, `DecisionMaker`, `DecisionRatifier`) |
| `11-owner-invitations-erreur-500-migration-144-et-erreur-silencieuse-ui.md` | Owner : 500 sur `/institution/invitations` et échec silencieux UI / lien `/join/` vide | **Corrigé, à vérifier** : UI corrigée ; migration 144 appliquée sur staging le 11/12/2026 ; confirmer par une invitation réelle |
| `12-owner-fiches-de-poste-cache-suppression-confirmations-lien-copie-brouillon.md` | Owner : désynchro suppression fiches, confirmations manquantes, lien copié sans `/fr`, brouillon incomplet impossible | Corrigé (`actions.ts`, `RolesClient`, `[id]/page.tsx`, `RoleDnaForm`) |
| `13-owner-notes-entretien-appel-422-automatique-sans-intervieweur.md` | Owner : erreur `422` automatique sur notes d'entretien sans intervieweur | Corrigé (`notes/[interviewId]/page.tsx`) |
| `14-owner-analytiques-effectif-actif-coherent-avec-turnover.md` | Owner : incohérence `Actifs : 0` vs `Turnover Actifs : 1` | Corrigé (`Backend/src/modules/analytics/analytics.controller.ts`) |
| `15-owner-i18n-traces-anciens-roles-et-remplacements-casses-fr.md` | Owner : `{{fiches de poste}}` cassés, traces anciens rôles, libellés anglais, sidebar Onboarding/Équipe | Corrigé (`fr.json`, `en.json`, `Sidebar.tsx`, `hr`, `permissions`, `access-status`, `StatusBadge`) |
| `16-owner-page-accueil-bouton-connexion-hors-viewport-et-offres-publiques-403.md` | Owner : `Se connecter` hors viewport, `/individuals/me` 403 en aperçu, filtre `/offers`, `min-w-0` AppShell | Corrigé (`Navbar.tsx`, `apply/[shareLink]`, `offers/page.tsx`, `AppShell.tsx`) |
| `17-owner-proposition-creneaux-non-cablee-et-lien-reprogrammation-mort.md` | Owner : `propose-window` non câblé en UI, lien mort `/book` sur `SCHEDULED`, provider `MANUAL`, TZ | Corrigé (`InterviewScheduler.tsx`, `interviews.service.ts`) |
| `18-owner-candidat-jointure-interview-participants-et-nom-candidat.md` | Owner/Candidat : `interviewers` vide côté candidat, « Candidat » dans Mes entretiens, carte `/prep` | Corrigé (`individuals.controller.ts`, `interviews.controller.ts`, `interviews.service.ts`, `prep/page.tsx`) |
| `19-owner-modal-candidature-flash-erreur-et-validation-application-panel.md` | Owner : flash erreur tiroir candidat + clés `talent_*`, bouton Valider absent sur `FINISHED`, `403` messages | Corrigé (`CandidateApplicationModal.tsx`, `ApplicationPanel.tsx`, `messages/page.tsx`) |
| `20-owner-i18n-statuts-entretien-et-barre-fixe-topbar.md` | Owner : statuts/types entretiens non traduits et `TopBar` interceptant les clics après scroll | Corrigé (`AppShell.tsx`, `interviews/page.tsx`, `InterviewHistory`, `InterviewScheduler`, `BookingSlotPicker`, i18n) |
| `21-owner-notes-entretien-double-appel-cloture-completed-et-topbar.md` | Owner : double appel `generate-during` > 7 s, notes texte/clôture `COMPLETED` absentes, `TopBar` sticky | Corrigé (`interviews.service/controller/router`, `notes/[interviewId]/page.tsx`, `AppShell`, `SlideOverDrawer`) |
| `22-owner-i18n-scorecard-decision-et-redirection-offre-locale.md` | Owner : libellés bruts scorecard/décision, `Grilles disponibles (0)`, redirection offre sans `/fr` | Corrigé (`ScorecardPanel`, `DecisionRatifier`, `ApplicationPanel`, `fr.json`/`en.json`) |
| `23-owner-chaine-approbation-offre-i18n-date-et-espacement.md` | Owner : chaîne d'approbation offre — statuts bruts, date US, espacement titre | Corrigé (`OfferApprovalChain.tsx`, `fr.json`/`en.json`) |
| `24-owner-regeneration-lente-questions-tiroir-adn-et-libelles-residuels.md` | Owner : re-génération lente questions (> 6 s), tiroir ADN, `Scorecard submitted`/`OFFER_CREATED`/`ACCEPT`/date | Corrigé (`notes/[interviewId]/page.tsx`, `ApplicationPanel`, `offers/[id]/page.tsx`, `SlideOverDrawer`, i18n) |
| `30-candidat-upsert-talent-dna-colonne-evidence-inexistante.md` | Candidat : erreur SQL `talent_dna` (colonne `evidence` inexistante) + `cv_path` + fan-out notifications | Corrigé (`Backend/src/modules/applications/applications.public.controller.ts`) |
| `31-candidat-apply-prefill-et-validation-questions-obligatoires.md` | Candidat : pré-remplissage `/apply` bloqué (`me.role`), validation questions `*` étape 7, badge contrat | Corrigé (`FrontEnd/src/app/apply/[shareLink]/page.tsx`) |
| `32-candidat-opportunites-vides-et-url-partage-origine.md` | Candidat : `/candidate/opportunities` vide (CORS `127.0.0.1`), lien `/candidate/export` sur `localhost` | Corrigé (`opportunities/page.tsx`, `offers/page.tsx`, `export/page.tsx`) |
| `33-candidat-layout-transition-all-et-i18n-fil-ariane-statuts.md` | Candidat : `transition-all` AppShell (`width: 0`), fils d'Ariane, statuts bruts `/prep`, i18n FR/EN | Corrigé (`AppShell`, `TopBar`, `CookieConsentBanner`, `prep`, `messages`, `dashboard`, `fr.json`/`en.json`) |
| `34-candidat-creneaux-passes-et-ecran-confirmation-reservation.md` | Candidat : créneaux passés du jour proposés + écran confirmation sans date/heure | Corrigé (`interviews.service.ts`, `BookingSlotPicker.tsx`) |
| `35-candidat-calendrier-et-dashboard-entretien-cloture-affiche-a-venir.md` | Candidat : entretien `COMPLETED` encore affiché comme à venir sur calendrier/dashboard | Corrigé (`candidate/calendar/page.tsx`, `candidate/dashboard/page.tsx`, `fr.json`/`en.json`) |
| `appliquer-migrations-140-a-144.sql` | Script SQL à coller dans Supabase (rendu rejouable et transactionnel en Vague 0) | Exécuté : migrations 140 à 145 appliquées sur staging le 11/12/2026 (prod : à faire, fiche 49) |

## Audit des parcours du 10/12/2026 (fiches 40 à 58)

Source : `reports/audit-parcours-2026-12-10/RAPPORT.md` (IDs A1-xx = founder, Pxx = candidat, Nx = nouveaux constats, Sx = sécurité) et `DECISIONS.md`.
Chaque fiche corrigée ou en cours a sa fiche de solution dans [`../solutions/`](../solutions/00-LISEZ-MOI-index-des-solutions.md).

Statuts possibles : **Corrigé**, **Corrigé, à vérifier**, **En cours**, **À faire par vous (action manuelle)**, **Reporté**.

| Fichier | Problème | IDs | Statut |
|---|---|---|---|
| `40-securite-sessions-logout-et-mot-de-passe.md` | Déconnexion aléatoire, jetons non révocables, changement de mot de passe sans l'ancien et cassé | A1-01, S1, S2, P7, N3, S11 | **Corrigé, à vérifier** (`e205d32` ; déconnexion vérifiée en navigateur le 11/12) ; JWT 900 s : **À faire par vous** |
| `41-isolation-multi-entreprises-idor-et-fuites.md` | Accès aux données d'une autre entreprise (onboarding, entretiens, share-link), `/health`, espace personnel, messages internes | S3, S4, S5, S14, S15, S16 (S13) | **Corrigé** (`e205d32`) ; S13 : **Reporté** |
| `42-vault-profil-public-badges-recommandations-rgpd.md` | CV exposé sur le profil public, lien non révocable, auto-recommandation, injection HTML, badges trompeurs, pas d'export RGPD | P3, P4, P5, P6, P8, P9, N4, S8, S9, S10 | **Corrigé, à vérifier** (`e205d32` + migration 145 appliquée) |
| `43-gardes-front-acces-pages-protegees-et-apifetch.md` | Pages protégées ouvertes sans session, crash `/admin`, « 0 employés », « Accès refusé » au lieu du login | S6, S7, P11, P19, A1-18, P20 | **Corrigé** (`e205d32` ; redirections vers le login vérifiées en navigateur le 11/12) |
| `44-check-rouge-outillage-et-migrations-vague-0.md` | `npm run check` rouge (knip, cross-env, lint), script de migrations non rejouable, pas de contrôle de schéma | A1-02, A1-03, A1-04 (outillage) | **Corrigé** (`59fe8d2`) ; migrations staging : **Corrigé, à vérifier** |
| `45-matching-candidature-jamais-analysee-et-score-sans-rapport.md` | Candidature jamais analysée, ignorée pendant un run, score sans rapport ou 0 en cas d'erreur | N1, A1-07, N2, A1-05 | **Corrigé** (`a5b369e`, vérifié en navigateur) |
| `46-lien-candidature-offre-invisible-sans-compte-et-liens-sans-locale.md` | Offre invisible sans compte sur le lien de candidature, liens sans `/fr` | P2, A1-10, P15 | **Corrigé** (`b037848`, vérifié en navigateur) ; P15 hors page de candidature : **Reporté** |
| `47-brief-ia-candidat-divulgue-role-dna-interne.md` | Brief IA du candidat en anglais, 3e personne, divulgue le Role DNA interne | P10, S12 | **Corrigé** (`dd86c7d`, vérifié en navigateur) |
| `48-publication-offre-sans-bouton-publier-et-contrats-francais.md` | Pas de bouton Publier sur la fiche, pas de CDI / alternance | A1-08, A1-09 | **Corrigé** (`2df145b`, vérifié en navigateur) |
| `49-actions-manuelles-supabase-jwt-redirect-buckets-cron.md` | JWT 900 s, rotation du mot de passe de la base, Redirect URLs, buckets, cron des rappels, migrations prod | S2, divers | **À faire par vous (action manuelle)** |
| `50-candidature-aucune-confirmation-ni-email-au-candidat.md` | Aucune confirmation ni email après candidature | P12 | **Reporté** |
| `51-offre-expiree-toujours-ouverte-aux-candidatures.md` | Offre expirée encore active et ouverte | A1-16 | **Reporté** |
| `52-page-offre-publique-sans-competences-teletravail-salaire.md` | Offre publique sans compétences, télétravail ni salaire | A1-10 (contenu) | **Reporté** |
| `53-inscription-connexion-messages-erreur-en-anglais.md` | Messages d'erreur serveur bruts en anglais à l'inscription / connexion | A1-02 (message) | **Reporté** |
| `54-validation-email-referent-et-invitation-cote-formulaire.md` | Email du référent et d'invitation non validés côté formulaire | P17, A1-15 | **Reporté** |
| `55-libelle-ia-en-attente-et-rapport-ia-contradictoire.md` | « IA en attente » trompeur, rapport IA contradictoire | A1-07 (libellé), A1-06 | **Reporté** |
| `56-score-visible-par-le-candidat-et-compteurs-dashboard.md` | Score « 0 % » et compteurs incohérents sur le dashboard candidat | P13 | **Reporté** (décision produit) |
| `57-apifetch-sans-isapisuccess-faux-etats-vides.md` | ~40 usages d'`apiFetch` sans `isApiSuccess` | S7 (suite) | **Reporté** |
| `58-vague-3-ux-entreprise-candidat-i18n-rh-tarifs-vault.md` | UX entreprise/candidat, i18n, import CSV RH, FAQ `/tarifs`, bucket `vault-proofs` public | A1-11 à A1-14, A1-19, P22… | **Reporté** |
| `59-anomalies-test-de-fumee-2026-12-11.md` | Petites anomalies du test de fumée du 11/12 (pré-remplissage, enum brut, « 0/0 Analysés », redirect hérité, statut incohérent, pas de champ description, pas de toast) | nouvelles (SM-1 à SM-7) | **Reporté** |

## Ordre de lecture conseillé

1 puis 2 : ce sont les deux causes successives de l'échec d'inscription. Corriger le 404 révèle la
seconde cause, qui demande une action sur la base.

Pour l'audit du 10/12/2026 : commencer par 49 (ce qui reste à faire à la main), puis 44 (outillage),
puis 40 à 43 (sécurité, Vague 1).

## Rappel

Les corrections de l'audit sont commitées : `59fe8d2` (Vague 0), `e205d32` (Vague 1), puis Phase 2 :
`a5b369e` (fiche 45), `b037848` (fiche 46), `dd86c7d` (fiche 47), `2df145b` (fiche 48). Les fiches 45 à 48
ont été vérifiées par un test de fumée navigateur le 11/12/2026 (voir fiche 59 et `solutions/PASSATION.md`).
