# Passation — Aptely, corrections de l'audit du 10/12/2026

**Date :** 11/12/2026, fin d'après-midi
**Pour :** la personne qui reprend le projet.
Aptely est un SaaS B2B de recrutement « Evidence > Claims » : FrontEnd Next.js 16 (`FrontEnd/`), Backend Express 5 + Supabase (`Backend/`). Vue d'ensemble : [`AGENTS.md`](../AGENTS.md) à la racine.

> Ce document ne contient **aucun secret**. Ne jamais committer `Backend/.env` ni `FrontEnd/.env.local`.

---

## 1. Lancer le projet

| Étape | Commande |
|---|---|
| Terminal 1 : backend (port 4000) | `cd Backend && npm install && npm run dev` |
| Terminal 2 : frontend (port 3000) | `cd FrontEnd && npm install && npm run dev` |
| Vérification complète (lint, types, i18n, code mort, tests) | `npm run check` à la racine |
| Santé du backend | `curl localhost:4000/health` (renvoie seulement `status`, `db`, `timestamp`) |
| Arrêt | `Ctrl+C` dans chaque terminal, ou `pkill -f "next dev"; pkill -f nodemon` |

Au démarrage, le backend écrit `[schema-check] Colonnes manquantes en base : …` s'il manque une colonne attendue : c'est le signe qu'une migration n'est pas appliquée (voir [`erreurs/44`](../erreurs/44-check-rouge-outillage-et-migrations-vague-0.md)).
En cas d'erreur « Another next dev server » : `pkill -f next`.

### Variables d'environnement (noms seulement)
Les valeurs sont connues de l'équipe ; le schéma de référence du backend est `Backend/src/config/env.ts`.

**Backend, obligatoires** : `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `CRON_SECRET` (16 caractères ou plus), et `WEBHOOK_SECRET_KEY` en production.
**Backend, optionnelles** : `PORT`, `NODE_ENV`, `FRONTEND_URL`, `SHARE_LINK_BASE_URL`, `EMAIL_LOG_ONLY` (mettre `true` en local : les emails sont écrits dans les logs au lieu d'être envoyés), `RESEND_FROM_EMAIL`, `RESEND_FROM_NAME`, `GEMINI_MODEL`, `SENTRY_DSN`, `CALENDLY_LINK`, `BODY_LIMIT`, `RATE_LIMIT_*`, `AUTH_RATE_LIMIT_*`, `MATCH_RATE_LIMIT_*`.
**Frontend** : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_URL`.

### Comptes de démo
- Entreprise (Owner) : `owner@aptely.demo`
- Candidat : `candidate@aptely.demo`

Le mot de passe est connu de l'équipe ; il n'est écrit nulle part dans le dépôt.

---

## 2. État actuel

- Dépôt git **local** dans `BEST_VERSION`, **sans remote** : rien n'est poussé.
- Branche : `fix/audit-2026-12-10`, créée à partir de `89fa6df` (état avant corrections).
- `59fe8d2` : Vague 0, check au vert, script de migrations rejouable, contrôle de schéma au démarrage.
- `e205d32` : Vague 1, sécurité (sessions, isolation multi-entreprises, Vault et profil public, gardes front).
- `a5b369e` : matching automatique des candidatures (N1, A1-07, N2, A1-05).
- `b037848` : lien de candidature visible sans compte (P2, A1-10, P15 partiel).
- `dd86c7d` : brief IA limité à l'offre publique, en français et au « vous » (P10, S12).
- `2df145b` : bouton « Publier » et contrats CDI / Alternance (A1-08, A1-09).
- `9b776d7` : documentation `erreurs/` et `solutions/`. Les mises à jour de documentation du 11/12 après 15h45 (statuts vérifiés, fiche 59, ce fichier) ne sont **pas encore commitées**.
- Base **staging** : migrations 140 à 145 appliquées le 11/12/2026 vers 15h20. **Production : non appliquées.**

---

## 3. Ce qui marche et a été vérifié

**Automatique** : `npm run check` vert à la racine (backend : 154 tests Jest ; frontend : Vitest, i18n, knip, lint et types verts).

**Test de fumée navigateur du 11/12/2026 vers 15h45** (comptes de démo, serveurs locaux, base staging) :
- Déconnexion du founder puis du candidat : redirection vers le login ; `/fr/company/dashboard` sans session redirige vers `/fr/login?redirect=…` (A1-01, S6, A1-18).
- Création d'une fiche : CDI et Alternance proposés ; fiche en brouillon avec « Publier » visible et « Partager » grisé ; après « Publier », statut ACTIVE et « Partager » actif (A1-08, A1-09).
- Lien `/fr/apply/<lien>` ouvert déconnecté : titre, entreprise, lieu, contrat et description visibles ; portail de compte seulement au clic ; « J'ai déjà un compte » ramène à l'offre (P2, A1-10).
- Candidature : `POST /applications/public/…` → 202, statut ANALYSING ; côté founder, analysée en moins de 2 minutes (score 79 %, FINISHED, « 1/1 Analysés ») sans clic sur « Évaluer » (N1).
- Brief de préparation généré en 12 s, en français, au « vous », sans critère interne (P10, S12).

**Pas encore vérifié en réel** : l'inscription d'un nouveau compte et l'invitation d'un RH (le test a utilisé des comptes existants). Les fiches [`02`](../erreurs/02-inscription-erreur-500-migrations-140-a-144-absentes.md), [`11`](../erreurs/11-owner-invitations-erreur-500-migration-144-et-erreur-silencieuse-ui.md) et [`44`](../erreurs/44-check-rouge-outillage-et-migrations-vague-0.md) restent donc « Corrigé, à vérifier ». Restent aussi à vérifier en navigateur : le changement de mot de passe (fiche 40), le profil public et le Vault (fiche 42), et les écrans « Accès refusé » (fiche 43).

---

## 4. Actions manuelles restantes (détail : [`erreurs/49`](../erreurs/49-actions-manuelles-supabase-jwt-redirect-buckets-cron.md))

1. **Durée du JWT à 900 s** : Dashboard Supabase > Authentication > JWT expiry (décision n°8).
2. **Rotation du mot de passe de la base** : il a circulé pendant l'application manuelle des migrations. Mettre ensuite à jour les environnements qui l'utilisent.
3. **Redirect URLs** Supabase : `/auth/callback` et `/reset-password`, pour chaque domaine (local, staging, prod).
4. **Buckets** `logos` et `vault-proofs` : vérifier qu'ils existent. `vault-proofs` est aujourd'hui **public** (`Backend/src/services/storage.service.ts:20`) : les preuves des candidats sont lisibles par quiconque a l'URL.
5. **Cron des rappels d'entretien** : planifier l'appel de `POST /interviews/send-reminders` (protégé par `CRON_SECRET`). Sans cron, aucun rappel ne part.
6. **Nettoyage des données de test** sur staging, à la main : audit du 10/12 (`RAPPORT.md`, annexe D) et test de fumée du 11/12 (fiche [`59`](../erreurs/59-anomalies-test-de-fumee-2026-12-11.md) : fiche `abb74d25-…`, encore ACTIVE et publique, candidature `fd286914-…`, brief `bacc1c7b-…`).
7. **`next build` jamais lancé** : `npm --prefix FrontEnd run build` avant tout déploiement, notamment pour confirmer que `src/proxy.ts` délègue bien à `middleware.ts` en build.
8. **Créer un remote et pousser** la branche (rien n'est sauvegardé hors de cette machine).
9. **Production** : appliquer les migrations 140 à 145 **avant** d'y déployer ce code (sinon 500 « column … does not exist »).
10. Tester en réel une **inscription** et une **invitation RH**, puis passer les fiches 02, 11 et 44 en « Corrigé ».

---

## 5. Reste à faire (🟠 majeur / ⚪ mineur)

| Prio | Sujet | IDs | Fiche |
|---|---|---|---|
| ✅ | Confirmation de candidature + email réception | P12 | [`50`](../erreurs/50-candidature-aucune-confirmation-ni-email-au-candidat.md) — commit `13492c4` |
| ✅ | Offre expirée refusée + job `CLOSED` | A1-16 | [`51`](../erreurs/51-offre-expiree-toujours-ouverte-aux-candidatures.md) — commit `13492c4` |
| ✅ | `compensation.manage` retiré du RH par défaut | S13 | décision n°5 — commit `13492c4` |
| ✅ | Messages OTP inscription en français | A1-02 (partiel) | [`53`](../erreurs/53-inscription-connexion-messages-erreur-en-anglais.md) — commit `1568a4f` |
| ✅ | Vault : URL signées + migration **146** (à appliquer) | Vague 3 | [`58`](../erreurs/58-vague-3-ux-entreprise-candidat-i18n-rh-tarifs-vault.md) — commit `1568a4f` |
| ✅ | Offre publique : compétences, mode de travail, salaire opt-in | A1-10 | [`52`](../erreurs/52-page-offre-publique-sans-competences-teletravail-salaire.md) — code OK ; appliquer migration **147** |
| 🟠 | ~40 usages d'`apiFetch` sans `isApiSuccess` | S7 (suite) | [`57`](../erreurs/57-apifetch-sans-isapisuccess-faux-etats-vides.md) — wrappers OK ; 2ᵉ passe pages en cours |
| ⚪ | Validation des emails (référent, invitation) côté formulaire | P17, A1-15 | [`54`](../erreurs/54-validation-email-referent-et-invitation-cote-formulaire.md) |
| ⚪ | Libellé « IA en attente », rapport IA contradictoire, pas de statut `FAILED` | A1-07 (libellé), A1-06 | [`55`](../erreurs/55-libelle-ia-en-attente-et-rapport-ia-contradictoire.md) |
| ⚪ | Score visible par le candidat (décision produit) et compteurs du dashboard | P13 | [`56`](../erreurs/56-score-visible-par-le-candidat-et-compteurs-dashboard.md) |
| ⚪ | Liens sans locale hors page de candidature (navigation candidat, lien de recommandation par email) | P15 (partiel) | [`46`](../erreurs/46-lien-candidature-offre-invisible-sans-compte-et-liens-sans-locale.md) |
| ⚪ | Vague 3 : modules RH (ajout manuel + import CSV), CV Studio entreprise, FAQ `/tarifs` (« tarif sur devis »), `/company/settings`, « Candidatures » dans la sidebar, i18n et formats | A1-11 à A1-14, A1-19, P22… | [`58`](../erreurs/58-vague-3-ux-entreprise-candidat-i18n-rh-tarifs-vault.md) |
| ⚪ | Anomalies du test de fumée (pré-remplissage, enum brut, « 0/0 Analysés », redirect hérité, statut incohérent, champ description, toast) | SM-1 à SM-7 | [`59`](../erreurs/59-anomalies-test-de-fumee-2026-12-11.md) |

Limites connues des corrections faites (détails dans chaque fiche `solutions/`) :
- révocation des sessions et file de relance du matching **en mémoire**, valables pour une seule instance du backend ;
- des candidatures peuvent rester en `ANALYSING` si le backend redémarre pendant une analyse.

---

## 6. Où trouver quoi

| Besoin | Emplacement |
|---|---|
| Constats de l'audit (IDs A1-xx, Pxx, Nx, Sx), causes, pistes | `reports/audit-parcours-2026-12-10/RAPPORT.md` (+ `PARTIE_A_audit_technique.md`, `AGENT1_founder.md`, `AGENT2_candidat.md`) |
| Décisions produit (badges, CV opt-in, salaire opt-in, RH, tarifs, RGPD, JWT) | `reports/audit-parcours-2026-12-10/DECISIONS.md` |
| Consignes données aux agents de correction | `reports/audit-parcours-2026-12-10/CONSIGNES_AGENTS.md` |
| Problèmes : symptôme, cause, statut | [`erreurs/00-LISEZ-MOI-index-des-erreurs.md`](../erreurs/00-LISEZ-MOI-index-des-erreurs.md) (à lire avant de corriger un bug) |
| Solutions : quoi, pourquoi, comment vérifier | [`solutions/00-LISEZ-MOI-index-des-solutions.md`](00-LISEZ-MOI-index-des-solutions.md) |
| Conventions, commandes, pièges | `AGENTS.md` (racine), `FrontEnd/AGENTS.md`, `Backend/AGENTS.md` |
| Règles par domaine (API, migrations, i18n…) | `.cursor/rules/` |
| Design system (obligatoire pour toute UI) | `DESIGN.md` ; produit : `PRODUCT.md` |
| Migrations SQL (appliquées à la main, additives uniquement ; ne jamais appliquer `069_drop_profiles_role.sql`) | `Backend/supabase/migrations/` |
