# Solution 42 — Vault et profil public : CV en opt-in, lien révocable, recommandations vérifiables, badges honnêtes, export RGPD

**Fiche problème :** [`erreurs/42-vault-profil-public-badges-recommandations-rgpd.md`](../erreurs/42-vault-profil-public-badges-recommandations-rgpd.md)
**IDs :** P3, P4, P5, P6, P8, P9, N4, S8, S9, S10
**Commit :** `e205d32` (Vague 1, agent 1C) + migration `145_vault_public_profile_security.sql` appliquée sur staging le 11/12/2026
**Statut :** **Corrigé, à vérifier**

## Le problème en une phrase
Le profil « public » exposait le CV complet par un lien impossible à couper, le candidat pouvait s'auto-recommander, l'email de recommandation acceptait du HTML, et les badges disaient « vérifié » pour un simple lien.

## Cause racine
La « preuve » reposait sur ce que le candidat déclare lui-même : le jeton de recommandation lui était renvoyé, rien ne vérifiait l'identité du référent, et les badges étaient calculés côté front en comptant les preuves. Côté profil public, aucune route de révocation ni de choix sur le CV n'existait.

## Solution apportée

### Profil public (P3, P4, P5, S8, P6 partie « désactivation »)
- Nouvelles routes (`Backend/src/modules/individuals/individuals.router.ts`) :
  - `GET /individuals/me/export` : lit le lien actuel **sans** le régénérer ;
  - `POST /individuals/me/export` : crée un **nouveau** jeton à chaque appel (`randomBytes(24)`), ce qui invalide l'ancien lien ;
  - `PATCH /individuals/me/export` (`{ include_cv: boolean }`, schéma `exportSettingsSchema`) : opt-in du CV ;
  - `DELETE /individuals/me/export` : supprime le jeton, le lien cesse de fonctionner ;
  - `GET /individuals/public/profile/:token/cv` : sert le CV **par le jeton public**, seulement si `include_cv` est vrai, sans exposer le chemin de stockage (donc plus d'UUID visible).
- `getPublicProfile` ne renvoie plus `cv_url` ni le chemin ; il indique seulement si un CV est disponible. Jeton expiré ou inconnu → 404.
- `console.log` d'identifiants retirés (profil public et upload de CV).
- Colonne `profile_export_tokens.include_cv` (migration 145), **fausse par défaut, y compris pour les liens déjà partagés** (décision n°2 : opt-in).
- Front : `FrontEnd/src/app/candidate/export/page.tsx` (afficher, régénérer, révoquer le lien, case « Inclure mon CV »), `FrontEnd/src/app/public/profile/[token]/page.tsx`, appels dans `FrontEnd/src/lib/api.candidatePrivacy.ts`.

### Export RGPD (P6, décision n°7)
- `GET /individuals/me/data-export` (`exportMyData`) : export JSON des données **du seul appelant**, sans identifiants internes ni chemins de stockage. Bouton de téléchargement sur `/candidate/export`.

### Recommandations (P9, S9)
- `listEndorsements` et `requestEndorsement` ne renvoient **plus jamais** le `token` ; chaque recommandation porte un booléen `verified`. Le bouton « Copier le lien » a disparu du Vault (le lien n'est envoyé qu'au référent).
- Refus (422) d'une demande adressée à son propre email (email du JWT **et** du profil), après normalisation `normalizeEmail` : minuscules, espaces retirés, suffixe `+tag` ignoré.
- Formulaire public de recommandation : si l'appelant est connecté et est le candidat lui-même, 403 « You cannot endorse yourself » (`assertNotOwnEndorsement`, à l'affichage et à la soumission). Le nom du référent fixé à la demande ne peut plus être réécrit par le formulaire.
- `endorsements.email_sent_at` (migration 145) est renseigné quand l'email est réellement parti. Une recommandation est **vérifiée** si elle est `SUBMITTED` **et** que son lien a été envoyé par email (`isVerifiedEndorsement`) : seul le titulaire de la boîte a pu la remplir. Les demandes antérieures restent à `NULL` (leur jeton a pu être vu).
- Migration 145 : retrait des policies RLS `endorsements_owner_all` (le candidat pouvait, via l'API Supabase directe, lire son jeton ou passer sa ligne en `SUBMITTED`) et `endorsements_hr_read` (tout RH lisait les recommandations de toutes les entreprises). Faille trouvée par la revue de sécurité. RLS reste activée : sans policy, seuls le backend (service role) y accède.

### Email de recommandation (N4, S10)
- Toutes les valeurs saisies (nom du demandeur, dimension, nom du référent, URL) passent par `esc()` (`Backend/src/services/email.service.ts`).
- Limite de **10 demandes par heure et par utilisateur** (`endorsementRequestLimiter`, `vault.router.ts`), par utilisateur et non par IP car le proxy Next partage une IP.

### Badges (P8, décision n°1)
- Calcul déplacé côté backend : `computeSkillBadges` dans `Backend/src/modules/vault/vault.rules.ts`, exposé par `GET /vault/me/badges`.
  - **Déclaré** : 1 preuve ;
  - **Documenté** : 2 preuves ou plus, ou un fichier ;
  - **Vérifié** : au moins une recommandation vérifiée dont la dimension nomme la compétence.
- Le profil public ne titre plus « Compétences vérifiées » pour des badges Déclaré/Documenté. Libellés dans `fr.json` / `en.json`.

## Fichiers modifiés
- Backend : `src/modules/individuals/individuals.controller.ts`, `individuals.router.ts`, `individuals.schema.ts` ; `src/modules/vault/vault.controller.ts`, `vault.router.ts`, `vault.rules.ts` (nouveau) ; `src/middleware/auth.middleware.ts` (`verifiedUserIdFromRequest`) ; `src/services/schema-check.service.ts` ; `supabase/migrations/145_vault_public_profile_security.sql` (nouveau)
- Front : `src/app/candidate/export/page.tsx`, `src/app/candidate/vault/page.tsx`, `src/app/candidate/endorse/[token]/page.tsx`, `src/app/public/profile/[token]/page.tsx`, `src/lib/api.candidatePrivacy.ts` (nouveau), `src/i18n/locales/fr.json`, `en.json`

## Comment vérifier
**Automatique**
- `Backend/tests/unit/individuals-public-profile.test.ts` : nouveau jeton à chaque régénération, lecture sans rotation, révocation, CV masqué par défaut, CV servi par jeton seulement avec opt-in, pas de log d'identifiants, lien expiré refusé, export RGPD limité à l'appelant.
- `Backend/tests/unit/vault-endorsements.test.ts` : jeton jamais renvoyé, propre email refusé, échappement HTML, `email_sent_at`, auto-recommandation refusée, référent anonyme accepté.
- `Backend/tests/unit/vault-badges.test.ts` : paliers et `normalizeEmail`.
- `Backend/tests/unit/vault-rate-limit.test.ts` : 10 demandes/heure, compteur par utilisateur.
- `FrontEnd/src/app/candidate/export/page.test.tsx` : lien affiché sans régénération, révocation, CV exclu par défaut, téléchargement de l'export.

**Manuel**
1. En candidat, `/fr/candidate/export` : créer le lien, l'ouvrir en navigation privée → pas de bouton CV. Cocher « Inclure mon CV » → le CV s'ouvre, URL sans UUID.
2. « Désactiver le lien » puis recharger la page privée → profil introuvable. Régénérer → l'ancien lien ne marche plus.
3. Télécharger l'export JSON : il ne contient que les données du candidat connecté.
4. `/fr/candidate/vault` : demander une recommandation à sa propre adresse (ou `adresse+test@…`) → refus avec message. Demander à un tiers → aucun lien copiable affiché.
5. Mettre `<b>test</b>` dans la dimension : l'email (logs en local avec `EMAIL_LOG_ONLY=true`) affiche le texte échappé.
6. Une preuve « lien » unique → badge « Déclaré » ; profil public sans « Compétences vérifiées ».

## Limites et suites
- « Vérifié » prouve que le référent contrôle sa boîte mail, pas qu'il est légitime (un candidat peut demander à un ami ou à une seconde adresse lui appartenant sur un autre domaine). P17 (validation de l'email du référent côté formulaire) est reporté (fiche `erreurs/54`).
- Le bucket `vault-proofs` est déclaré public (`storage.service.ts:20`) : les fichiers de preuve restent accessibles par URL (fiches `erreurs/49` et `erreurs/58`).
- Email de recommandation toujours en anglais (fiche `erreurs/58`).
- Consentements fins RGPD : plus tard (décision n°7).
