# Solution 46 — Lien de candidature : offre visible sans compte, vrai nom d'entreprise et vraie description, liens localisés

**Fiche problème :** [`erreurs/46-lien-candidature-offre-invisible-sans-compte-et-liens-sans-locale.md`](../erreurs/46-lien-candidature-offre-invisible-sans-compte-et-liens-sans-locale.md)
**IDs :** P2, A1-10 (affichage), P15 (partie lien de candidature)
**Commit :** `b037848` — `fix(apply): offre visible sans compte, nom d'entreprise, vraie description, liens localisés`
**Statut :** **Corrigé** (vérifié en navigateur le 11/12/2026 vers 15h45, voir « Vérification navigateur ») ; P15 hors page de candidature : **Reporté**

## Le problème en une phrase
Un visiteur non connecté qui ouvrait un lien de candidature ne voyait ni le titre, ni l'entreprise, ni la description de l'offre, et les liens de connexion/inscription perdaient le préfixe de langue.

## Cause racine
- Le chargement du poste attendait `gateChecked` (`FrontEnd/src/app/apply/[shareLink]/page.tsx:185`), qui exige un utilisateur connecté (l.49-57) ; et le portail de connexion était rendu avant tout le reste (l.334). Un anonyme ne déclenchait donc jamais le chargement de l'offre.
- Le portail lisait `role.institutionName`, alors que l'API publique renvoie `institution.name`.
- `Backend/src/modules/roles/role-form.mapper.ts:128-129` préférait `mission90Day` à `description` pour construire la description.
- Liens et redirections construits sans `localizePath`.

## Solution apportée
- **Offre publique d'abord** : le poste est chargé sans condition (effet dépendant du seul `shareLink`). Le portail de connexion n'apparaît **qu'au clic sur « Postuler »** (`showForm && !user`), avec `redirect=/fr/apply/<shareLink>` (localisé) pour revenir à l'offre après connexion ou inscription. Pourquoi : l'API publique de l'offre est déjà minimale et sûre (DTO sans Role DNA ni salaire), rien ne justifiait de la cacher derrière un compte, et la décision de créer un compte se prend après avoir lu l'offre.
- **Nom de l'entreprise** : lecture de `role.institution?.name`.
- **Description** : ordre `description` → `mission90Day` → `mission` dans `deriveRoleFieldsFromFullForm` (et `description` → `summary` → `mission90Day` dans le repli imbriqué). Ce changement profite à tous les appelants du mapper (offre publique, brief IA de la fiche 47).
- **Liens localisés** sur la page de candidature : inscription, connexion (`createAuthRedirect`), redirection vers le dashboard candidat après succès et bouton associé passent par `localizePath(…, locale)`.
- `console.log` de soumission (chemin d'API et lien de partage) supprimé.
- Libellés `CDI` et `APPRENTICESHIP` (Alternance) ajoutés à `typeLabel`, en lien avec la fiche 48.

## Fichiers modifiés
- `FrontEnd/src/app/apply/[shareLink]/page.tsx`
- `FrontEnd/src/app/apply/[shareLink]/page.test.tsx` (nouveau)
- `Backend/src/modules/roles/role-form.mapper.ts`
- `Backend/tests/unit/role-form-mapper.test.ts` (nouveau)

## Comment vérifier
**Automatique**
- `FrontEnd/src/app/apply/[shareLink]/page.test.tsx` (3 tests) : offre affichée à un visiteur déconnecté sans portail ; portail avec liens localisés seulement après le clic sur « Postuler » ; formulaire ouvert directement pour un utilisateur connecté.
- `Backend/tests/unit/role-form-mapper.test.ts` (4 tests) : vraie description préférée à la mission 90 jours, repli sur la mission, description imbriquée lue avant la mission imbriquée, `null` si rien ne décrit le poste.
- `npm run check` à la racine est vert.

**Manuel**
1. En navigation privée, ouvrir `/fr/apply/<lien public>` (par exemple `role-AiYpn-z7` sur staging) : titre, entreprise, lieu et description visibles avant toute connexion.
2. Cliquer « Postuler » : le portail s'affiche avec le nom de l'entreprise ; les liens pointent vers `/fr/register?redirect=%2Ffr%2Fapply%2F…` et `/fr/login?…`.
3. Se connecter : retour sur l'offre, puis formulaire. Après envoi, arrivée sur `/fr/candidate/dashboard`.
4. Refaire le test sur `/en/apply/…`.

## Vérification navigateur (test de fumée du 11/12/2026 vers 15h45)
Comptes de démo, serveurs locaux, base staging avec les migrations 140 à 145.
- `/fr/apply/role-gJ1rfyB6` ouvert **déconnecté** : titre, entreprise, lieu, type « CDI » et description visibles ; le portail de compte n'apparaît qu'au clic sur « Postuler ». **P2 / A1-10 vérifiés.**
- « J'ai déjà un compte » → connexion puis **retour sur l'offre** (redirection localisée).
- Formulaire de candidature pré-rempli, envoi réussi (202).
- Point UX : l'écran de confirmation après envoi ne reste affiché que 3 s avant la redirection vers le dashboard (fiche `erreurs/50`, Reporté).
- Anomalies voisines : pays non pré-rempli, années d'expérience à 0 ; paramètre `redirect` hérité d'une session précédente (fiche `erreurs/59`).

## Limites et suites
- **P15 n'est que partiellement traité** : ce commit ne localise que les liens de la page de candidature. Restent sans préfixe de locale (rattrapés par la redirection du middleware, gravité Mineur) :
  - la navigation candidat de `FrontEnd/src/components/Sidebar.tsx` (`candidateNavigation`, vers les l.283-291 : `href: ROUTES.candidate.…` sans `localizePath`, contrairement à la navigation entreprise) ;
  - le lien de recommandation envoyé par email, `Backend/src/modules/vault/vault.controller.ts:373` (`${env.FRONTEND_URL}/candidate/endorse/${token}`).
- Le formulaire garde des couleurs Tailwind codées en dur, contraires à `DESIGN.md`.
- Contenu de l'offre toujours minimal (compétences, mode de travail, salaire en opt-in) : fiche `erreurs/52`, Reporté.
- Pas d'écran de confirmation ni d'email après candidature : fiche `erreurs/50`, Reporté.
