# Répertoire `erreurs/` : index

Chaque fichier explique **un problème rencontré**, **sa cause** et **comment il a été résolu**.

| Fichier | Problème | Statut |
|---|---|---|
| `01-inscription-echoue-appel-api-redirige-vers-404.md` | Inscription : « Registration failed » à cause d'un 404 | Corrigé dans `FrontEnd/middleware.ts` |
| `02-inscription-erreur-500-migrations-140-a-144-absentes.md` | Inscription : 500 car la base de staging n'a pas les migrations 140 à 144 | **À faire par vous** : exécuter `appliquer-migrations-140-a-144.sql` |
| `03-lancement-serveurs-reseau-bloque-et-ancien-processus-next.md` | Au lancement : base inaccessible, port 3000 occupé | Corrigé (environnement) |
| `04-simplification-des-roles-super-admin-owner-hr-candidate.md` | Demande : ne garder que Super-admin, Owner, HR, Candidate | Fait (Backend + Frontend), à tester |
| `10-owner-creation-offre-bloquee-et-boutons-candidature-incoherents.md` | Owner : création d'offre bloquée (`DecisionMaker`), faux spinner IA, bouton Valider sur `VALIDATED` | Corrigé (`ApplicationPanel`, `DecisionMaker`, `DecisionRatifier`) |
| `11-owner-invitations-erreur-500-migration-144-et-erreur-silencieuse-ui.md` | Owner : 500 sur `/institution/invitations` et échec silencieux UI / lien `/join/` vide | UI corrigée (`hr/page.tsx`, `settings/page.tsx`) ; **500 à faire côté base** (`appliquer-migrations-140-a-144.sql`) |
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
| `appliquer-migrations-140-a-144.sql` | Script SQL à coller dans Supabase | Fourni, non exécuté |

## Ordre de lecture conseillé

1 puis 2 : ce sont les deux causes successives de l'échec d'inscription. Corriger le 404 révèle la
seconde cause, qui demande une action sur la base.

## Rappel

Les modifications de code de cette session (`FrontEnd/middleware.ts`, rôles) ne sont **pas commitées**.
