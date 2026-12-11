# Solution 48 — Fiche de poste : bouton « Publier » sur la fiche brouillon, contrats CDI et Alternance

**Fiche problème :** [`erreurs/48-publication-offre-sans-bouton-publier-et-contrats-francais.md`](../erreurs/48-publication-offre-sans-bouton-publier-et-contrats-francais.md)
**IDs :** A1-08, A1-09
**Commit :** `2df145b` — `fix(roles): bouton Publier sur la fiche brouillon, contrats CDI et Alternance`
**Statut :** **Corrigé** (vérifié en navigateur le 11/12/2026 vers 15h45, voir « Vérification navigateur »)

## Le problème en une phrase
Publier une offre demandait de repasser par la liste faute de bouton « Publier » sur la fiche, et le type de contrat ne proposait ni CDI ni alternance.

## Cause racine
- Sur `FrontEnd/src/app/company/recruitment/roles/[id]/page.tsx` (vers les l.604-607), « Partager » était désactivé avec une info-bulle, sans action pour publier. La publication n'existait que dans la liste (`RolesClient.tsx:280-302`). La création reste en `DRAFT` (`roles.controller.ts:130`), ce qui est voulu.
- `FrontEnd/src/components/RoleDnaForm.tsx:501-505` : options Full-time / Contract / Freelance / Internship / Other, sans CDI ni alternance.

## Solution apportée
- **Bouton « Publier »** sur la fiche, affiché seulement si la fiche est en `DRAFT` **et** que l'utilisateur a la permission `roles.update` (`canEditRole`).
  - Même contrôle des champs manquants que `RolesClient` (titre, description, localisation, métadonnées) : s'il en manque, message `roles.dashboard.publishMissingFields` et ouverture du tiroir de la fiche pour compléter.
  - Sinon, appel de la server action existante `publishRoleAction(id)` (`roles/actions.ts`), puis rechargement des données et `router.refresh()` ; « Partager » devient actif. En cas d'échec : `roles.dashboard.publishFailed`.
  - Pourquoi ce choix : réutiliser l'action et la règle de validation de la liste garantit un comportement identique aux deux endroits, sans nouvel endpoint. Le choix « brouillon / publier » dès la création n'a pas été retenu : il aurait demandé de modifier le backend (`roles.controller.ts`) et le formulaire de création.
- **Contrats** : options `CDI` et `APPRENTICESHIP` (Alternance) ajoutées à `RoleDnaForm`. Elles sont stockées dans `full_form_json` ; aucun enum backend ne les rejette, donc **pas de migration**.
- **i18n** (fr/en) : `roles.option.type.cdi`, `roles.option.type.apprenticeship`, `roles.dashboard.publishMissingFields`, `roles.dashboard.publishFailed`, `discover.type.APPRENTICESHIP`, `apply.public.type.cdi`, `apply.public.type.apprenticeship`.

## Fichiers modifiés
- `FrontEnd/src/app/company/recruitment/roles/[id]/page.tsx`
- `FrontEnd/src/app/company/recruitment/roles/[id]/page.test.tsx` (nouveau)
- `FrontEnd/src/components/RoleDnaForm.tsx`
- `FrontEnd/src/i18n/locales/fr.json`, `FrontEnd/src/i18n/locales/en.json`

## Comment vérifier
**Automatique**
- `FrontEnd/src/app/company/recruitment/roles/[id]/page.test.tsx` (3 tests) : « Publier » affiché pour une fiche `DRAFT` et publication effectuée ; bouton absent pour une fiche `ACTIVE` ; publication bloquée si des champs obligatoires manquent. Le cas « sans permission `roles.update` » et les nouvelles options de contrat n'ont pas de test dédié.
- `npm run check` à la racine est vert (dont `i18n:check`).

**Manuel**
1. En Owner, créer une fiche (elle est en brouillon), ouvrir sa page : le bouton « Publier » est présent.
2. Avec une fiche incomplète (sans localisation, par exemple) : clic sur « Publier » → message et ouverture du tiroir.
3. Fiche complète : « Publier » → statut actif, « Partager » activé, lien copiable sans repasser par la liste.
4. En RH sans `roles.update` : pas de bouton.
5. Dans le formulaire, choisir « CDI » puis « Alternance » : enregistrés, et affichés correctement sur `/fr/apply/<lien>`.

## Vérification navigateur (test de fumée du 11/12/2026 vers 15h45)
Comptes de démo, serveurs locaux, base staging avec les migrations 140 à 145.
- Le founder crée « [SMOKE 2026-12-11] Développeur Backend » : **CDI** et **Alternance** présents dans la liste des contrats. **A1-09 vérifié.**
- Fiche en BROUILLON : bouton **« Publier »** visible, « Partager » grisé. Après « Publier » : statut **ACTIVE** (« Pipeline Actif ») et « Partager » actif. **A1-08 vérifié.**
- Anomalies voisines : le formulaire de création n'a pas de champ « description » (textes obligatoires : Mission 90 jours, Réussite à 6 mois) ; pas de toast « lien copié » au partage (fiche `erreurs/59`).

## Limites et suites
- Les filtres `CONTRACT_TYPES` de `/offers` et `/candidate/opportunities` ne proposent pas encore CDI ni Alternance : une offre en CDI n'est pas filtrable comme telle.
- Pas de CDD : seuls CDI et Alternance ont été ajoutés (A1-09 citait aussi CDD).
- Les anciennes valeurs (Full-time, Contract…) restent, sans correspondance avec les contrats français.
- Expiration automatique des offres : fiche `erreurs/51`, Reporté.
