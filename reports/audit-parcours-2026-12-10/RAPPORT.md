# Rapport d'audit des parcours Aptely — 10/12/2026

Synthèse de trois audits indépendants :
- [AGENT1_founder.md](AGENT1_founder.md) : founder pressé, compte `owner@aptely.demo` (navigateur) ;
- [AGENT2_candidat.md](AGENT2_candidat.md) : candidate exigeante, compte `candidate@aptely.demo` (navigateur) ;
- [PARTIE_A_audit_technique.md](PARTIE_A_audit_technique.md) : audit technique (Agent 3 : `npm run check`, logs, `erreurs/`, permissions, IDOR, pages orphelines).

Partie B (ce document, Agent 3) : chaque bug signalé par les agents navigateur a été vérifié **dans le code** et/ou par **curl en lecture seule non authentifié** sur `localhost:3000` / `localhost:4000`, sans connexion aux comptes de démo et sans aucune écriture.

Statuts : **CONFIRMÉ** (cause trouvée dans le code ou reproduite), **PROBABLE** (cause plausible identifiée, non reproduite), **FAUX POSITIF** (comportement voulu ou constat inexact), **NON VÉRIFIABLE** (impossible sans navigateur authentifié).

---

## 1. Verdict global

**Non, Aptely n'est pas prêt pour de vrais clients.** Aujourd'hui, un nouveau client ne peut ni créer de compte (inscription en 500), ni inviter son équipe (invitation en 500) : les migrations 140–144 manquent en base.
La promesse « Evidence > Claims » est minée de l'intérieur. Une nouvelle candidature n'est **jamais** analysée automatiquement (bug de statut PENDING/ANALYSING). Un score peut s'afficher sans rapport. Les badges et recommandations du Vault sont auto-déclarables, auto-recommandation comprise.
Côté confiance, ça ne passe pas pour des données RH : la déconnexion échoue de façon aléatoire, le profil « public » sert le CV complet sans possibilité de couper le lien, et le brief IA du candidat peut divulguer des critères internes de la fiche de poste.
Le socle est pourtant sain : l'API est bien cloisonnée (403 partout pour le candidat), la page entretien et le rapport IA impressionnent, et le mobile est propre.
Avec environ 2 semaines de corrections ciblées (Top 10 ci-dessous, majoritairement S/M), une bêta fermée accompagnée devient raisonnable ; pas une ouverture publique.

---

## 2. Ce qui marche bien

- **Cloisonnement API** : connecté comme candidat, tous les endpoints entreprise et admin renvoient 403 (« You are not linked to any institution », « Super admin required »). Aucune donnée d'entreprise n'a fuité (Agent 2, §3). Côté code, `authGuard` et `requirePermission` sont solides (Partie A §4.1).
- **Page entretien** : questions IA contextualisées depuis le CV, synthèse IA, grilles d'évaluation. C'est le « moment waouh » cité par l'Agent 1.
- **Rapport IA d'une candidature analysée** : décomposé, convaincant quand il existe.
- **Connexion, reconnexion, mot de passe oublié** : fonctionnels, avec un écran de confirmation clair.
- **Mobile (375 px)** : offre, dashboard, profil et coffre sans débordement côté candidat.
- **Suppression de compte** bien protégée (confirmation « Tapez DELETE »).
- **API publique de l'offre** propre : DTO minimal sans rémunération ni Role DNA (`roles.public.controller.ts:102-121`), vérifié par curl.
- **Dette historique** : sur les 30 fiches `erreurs/`, 26 sont corrigées dans le code (§6).
- **i18n** : 4 510 clés et `i18n:check` vert. Aucune clé brute affichée par les agents.

---

## 3. Bugs bloquants et majeurs, par priorité

Légende des parcours : **F** = founder/entreprise, **C** = candidat, **T** = transverse. Les preuves « log » renvoient à `/tmp/aptely-backend.log`.

| Prio | ID | Gravité | Parcours | Symptôme | Preuve | Vérification | Cause (fichier:ligne) | Piste de correction |
|---|---|---|---|---|---|---|---|---|
| 1 | A1-02 / P1 | **Bloquant** | F, C | Inscription impossible : « Failed to create OTP » (EN) | log l.25, 31, 438 : `Could not find the 'code_salt' column of 'email_otps'` ; 500 sur `POST /auth/register/request-otp` | **CONFIRMÉ** | Migrations 140–144 absentes de staging ; code : `Backend/src/modules/auth/auth.controller.ts:73,139,206,242,258` | Appliquer `erreurs/appliquer-migrations-140-a-144.sql` (identique aux fichiers 140–144), puis vérifier `request-otp`. Traduire le message d'erreur côté front. |
| 2 | A1-03, A1-04 | **Bloquant** | F | Invitation RH en 500 ; lien d'invitation « temporairement indisponible » | log l.161-164, 179-182 : `GET/POST /institution/invitations 500` | **CONFIRMÉ** | Écriture de `token_hash` et `expires_at` (migration 144) : `institution.service.ts:40-49` appelé par `institution.controller.ts:1085-1097` ; lecture de `expires_at` : `institution.controller.ts:1192` | Même migration 144. Ajouter un test d'intégration « créer une invitation ». |
| 3 | A1-01 | **Bloquant (sécurité)** | T | Déconnexion inefficace une fois sur deux ; `POST /auth/logout` annulé (« Failed to fetch ») ; `/auth/me` encore 200 | Agent 1 (réseau) | **CONFIRMÉ** (code) | `FrontEnd/src/components/Sidebar.tsx:549` appelle `logout(); window.location.replace(...)` en synchrone. `FrontEnd/src/lib/auth.tsx:256` (révocation) et `:268` (`clear-cookies`) sont des `fetch` **non attendus** (`void`). La navigation pleine page annule les requêtes en vol, d'où des cookies HttpOnly `hr_access_token`/`hr_refresh_token` parfois intacts. | Rendre `logout` `async`, `await Promise.allSettled([revocation, clearCookies])` puis naviguer (ou `navigator.sendBeacon` / `fetch(..., { keepalive: true })`). Voir aussi §5 (JWT non révocables). |
| 4 | N1 + A1-07 | **Bloquant (cœur produit)** | F | Candidature en « IA en attente… » pour toujours (« Architect » depuis le 23/10) ; la candidature de l'Agent 2 reste PENDING | Agent 1 #7 ; Agent 2 §4 (`84af9c27…` PENDING) | **CONFIRMÉ** (code) | `applications.public.controller.ts:322-324` insère en `PENDING`, puis `:411-416` lance `runMatching`, qui ne sélectionne que les `ANALYSING` (`matching.service.ts:406-411`). L'« auto-match » ne fait **rien** ; seul le bouton RH « évaluer » (`roles.controller.ts:394-399`) fait passer en ANALYSING. Libellé trompeur : `recruitment/applications/page.tsx:209` affiche « IA en attente » pour tout `matchScore` nul. | Insérer en `ANALYSING` (ou faire traiter les `PENDING` par `runMatching`). Remplacer le libellé par « Analyse non lancée » avec un bouton. |
| 5 | A1-05 | **Majeur** | F | Score 91 % affiché sans aucun rapport IA | Agent 1 #5 | **PROBABLE** | `matching.service.ts:513-516` écrit `applications.match_score` **avant** l'upsert de `match_results` (`:637-647`). Si l'upsert échoue (seulement journalisé, `:645`) ou si le processus redémarre entre les deux (fréquent avec le watch en dev), le score existe sans rapport. Autre chemin : `:544-547` met `FINISHED` + score 0 en cas d'échec, ce qui masque les pannes. | Écrire le rapport puis le score dans la même transaction (RPC). Introduire un statut `FAILED` au lieu de `FINISHED`/0. N'afficher un score que s'il existe une ligne `match_results`. |
| 6 | N2 | **Majeur** | F | Une candidature arrivée pendant une analyse en cours reste bloquée en ANALYSING | — | **PROBABLE** | `matching.service.ts:367-371` : si un run est déjà actif pour le rôle, le nouvel appel est **ignoré** (`return []`), sans relance. Aucune tâche de rattrapage des `ANALYSING` orphelins (`Backend/src/index.ts` n'a que des jobs entretiens/offres). | Remettre le run en file (flag « rerun requested ») ou ajouter un job périodique qui relance les ANALYSING de plus de 10 min. |
| 7 | P3, P5, P4 | **Majeur (vie privée)** | C | Le profil « public » sert le CV PDF complet à un anonyme ; lien impossible à désactiver ; UUID visible | Agent 2 P3-P5 | **CONFIRMÉ** (P3, P5) / **PROBABLE** (P4) | `individuals.controller.ts:456-480` renvoie toujours `cv_url` (URL signée 1 h, repli sur `links.cv` stocké). Jeton valable 7 jours (`:11`), et le routeur n'expose que `POST /me/export` (`individuals.router.ts:46`) : **aucune route de révocation**. L'upsert sur `individual_profile_id` (`:401-406`) ne régénère vraisemblablement pas le jeton. L'UUID vient du chemin de stockage `cv_path`. `console.log` des identifiants à `:446`. | CV en opt-in explicite. Ajouter `DELETE /individuals/me/export` et un bouton « Désactiver le lien ». Régénérer le jeton à chaque « Rafraîchir ». Servir le CV via un proxy sans UUID. Retirer le `console.log`. |
| 8 | P9 | **Majeur (intégrité)** | C | Le candidat peut s'auto-recommander | Agent 2 P9 ; log l.699-701 (`GET /vault/endorse/53388d30…` 200 par le candidat lui-même) | **CONFIRMÉ** (code, non soumis) | `vault.controller.ts:384-386` : `listEndorsements` renvoie le `token` au candidat. `submitEndorsement` (`:471-501`) est public, sans aucune vérification d'identité ; `endorser_name` est réécrit librement (`:489`). Rien n'interdit `endorser_email` = email du candidat (`:300-312`). | Ne jamais renvoyer `token` au propriétaire. Refuser son propre email (et son domaine). Faire confirmer l'email du référent (OTP ou lien unique reçu par email). Afficher « Recommandation de <email vérifié> ». |
| 9 | P8 | **Majeur (promesse produit)** | C | Badge « Testé » obtenu avec un simple lien `example.com` ; le profil public titre « Compétences vérifiées » | Agent 2 P8 | **CONFIRMÉ** | `FrontEnd/src/app/candidate/vault/page.tsx:895-928` : palier calculé par simple comptage des preuves (1 = Testé, 2+ = Validé, fichier = Expert). Aucune vérification côté backend (`vault.controller.ts:100-127`). | Renommer en « Déclaré / Documenté ». Réserver « Vérifié » à une validation tierce (recommandation vérifiée, test, contrôle RH). |
| 10 | P10 | **Majeur (fuite + qualité)** | C | Brief de préparation en anglais sur `/fr`, à la 3e personne, contradictoire avec l'offre ; cite « encadre 2 développeurs juniors », absent de l'offre publique | Agent 2 P10 ; log l.635 (`POST /prep/…/brief` 200, 10 s) | **CONFIRMÉ** | `Backend/src/modules/prep/prep.controller.ts:255-286` : prompt entièrement en anglais, sans consigne de langue ni de locale. `:259-260` injecte **tout** `role_dna.full_form_json` (6 000 car.) : critères internes, management, contexte d'évaluation. Le candidat y accède donc indirectement. | N'envoyer que les champs publics (ceux du DTO public). Passer la locale (`x-locale`). Imposer la 2e personne (« vous ») et l'interdiction de contredire la description. |
| 11 | P2, A1-10 | **Majeur (conversion)** | C | Lien de candidature ouvert déconnecté : « Postuler pour ce poste » sans titre, entreprise ni description ; connecté, seule la « mission 90 jours » s'affiche | Agent 2 P2 ; curl `GET :4000/roles/public/role-AiYpn-z7` → 200 (titre, description, lieu, entreprise) | **CONFIRMÉ** | `FrontEnd/src/app/apply/[shareLink]/page.tsx:184-185` : la récupération du poste attend `gateChecked`, qui exige un utilisateur (`:49-57`). Le portail d'auth (`:334-366`) lit `role.institutionName` alors que l'API renvoie `institution.name`. Côté contenu, `role-form.mapper.ts:127-129` prend `mission90Day` en priorité comme « description », et le DTO public ne contient ni compétences, ni télétravail, ni fourchette salariale. | Charger le poste sans condition d'auth et afficher la fiche avant le portail. Corriger `institution.name`. Enrichir le DTO public d'une description complète, des compétences, du mode de travail et du salaire (opt-in). |
| 12 | A1-08 | **Majeur** | F | « Créer » produit un brouillon ; pas de bouton Publier sur la fiche ; 3 actions pour obtenir le lien | Agent 1 #8 | **CONFIRMÉ** | `Backend/src/modules/roles/roles.controller.ts:130` (`status: "DRAFT"`). La publication n'existe que dans la liste (`RolesClient.tsx:292`). Sur la fiche, « Partager » est désactivé avec une simple info-bulle (`roles/[id]/page.tsx:607`). | Choix explicite « Enregistrer le brouillon / Publier » à la création. Bouton « Publier » sur la fiche. |
| 13 | A1-09 | **Majeur (marché FR)** | F | Pas de CDI dans le type de contrat | Agent 1 #9 | **CONFIRMÉ** | `FrontEnd/src/components/RoleDnaForm.tsx:501-505` : options Full-time / Contract / Freelance / Internship / Other | Ajouter CDI, CDD, alternance, stage, freelance (valeurs stables + libellés i18n). |
| 14 | A1-16 | **Majeur** | F, C | Offres expirées toujours ACTIVES et ouvertes à la candidature | Agent 1 #16 | **CONFIRMÉ** | Aucun job d'expiration des rôles (`Backend/src/index.ts:27,46` : seulement entretiens et offres). `is_open_for_applications: true` est codé en dur (`roles.public.controller.ts:110`). | Job horaire `ACTIVE → CLOSED` si `end_date` < aujourd'hui. Contrôle d'`end_date` dans `POST /applications/public/:shareLink`. |
| 15 | P7 + N3 | **Majeur (sécurité)** | C | Changement de mot de passe sans l'ancien ; et probablement **non fonctionnel** | Agent 2 P7 (non soumis) | **CONFIRMÉ** (pas d'ancien mot de passe) / **PROBABLE** (non fonctionnel) | `FrontEnd/src/app/candidate/settings/page.tsx:56` appelle `supabase.auth.updateUser` depuis le navigateur. Or le client est créé avec `persistSession: false` (`lib/supabase.ts:6-8`) et aucun `setSession` n'existe dans le front, donc pas de session : erreur « Auth session missing » affichée brute (`:58`). L'état `currentPassword` existe mais aucun champ. Aucun équivalent côté entreprise. | Endpoint backend `POST /auth/me/password` : vérifier l'ancien via `signInWithPassword`, puis `admin.updateUserById`, et révoquer les autres sessions. |
| 16 | N4 | **Majeur (sécurité)** | C | L'email de demande de recommandation injecte du HTML non échappé | — | **CONFIRMÉ** (code) | `vault.controller.ts:341-342` : `body.dimension` (200 car. libres, `vault.schema.ts:36`), `endorser_name` et `full_name` sont interpolés dans le HTML envoyé par Resend depuis le domaine Aptely, vers **n'importe quelle** adresse. Vecteur d'hameçonnage. | Échapper (`esc()` existe déjà dans `institution.controller.ts`). Limiter le débit d'envoi par utilisateur. |
| 17 | P11 | **Majeur** | T | `/fr/admin` en tant que candidat : « ERREUR 500 — Cannot read properties of undefined (reading 'users') » | Agent 2 P11 (`/admin/*` 403 ×6) | **CONFIRMÉ** | `FrontEnd/src/app/admin/page.tsx:326-328` stocke la réponse d'`apiFetch` sans `isApiSuccess`. Sur 403, `{ isPermissionError: true }` devient `stats`, puis `stats?.trends.users` plante (`:399`). La garde `admin/layout.tsx:33-44` laisse passer (Partie A S6). | `isApiSuccess` dans le layout et la page ; redirection vers un « Accès refusé » localisé. |
| 18 | A1-11 | **Majeur (produit)** | F | Modules RH vides, impossible d'ajouter ou d'importer ses salariés | Agent 1 #11 | **CONFIRMÉ** (manque) | Les employés ne naissent que d'une embauche (message de la page `company/employees`). Aucun endpoint de création ou d'import. | Import CSV + ajout manuel ; sinon masquer les modules RH tant qu'ils sont vides. |
| 19 | A1-12 | **Majeur** | F | CV Studio entreprise : champ obligatoire « UUID du candidat » ; page absente de la navigation | Agent 1 #12 | **CONFIRMÉ** | `FrontEnd/src/app/company/recruitment/cv-studio/page.tsx:87,104-111,216` ; page orpheline (Partie A §5.1) | Sélecteur de candidat (recherche par nom) ou lancement depuis la fiche candidature. |
| 20 | A1-13 | **Majeur (commercial)** | F | Aucun prix sur `/tarifs` | Agent 1 #13 ; curl `/fr/tarifs` 200 | **CONFIRMÉ** | `FrontEnd/src/app/tarifs/page.tsx` : aucun montant, CTA « Demander une démo » | Afficher au moins un prix d'appel, ou « à partir de ». Répondre à la FAQ « engagement ». |
| 21 | P6 | **Majeur (RGPD)** | C | Aucun réglage de confidentialité ni export RGPD | Agent 2 P5-P6 | **CONFIRMÉ** (manque) | `candidate/settings/page.tsx` : nom, email, mot de passe, suppression seulement | Visibilité du profil, consentements, export JSON/PDF des données (art. 15/20 RGPD). |
| 22 | P12 | **Majeur** | C | Aucune confirmation après envoi de la candidature (202) | Agent 2 P12 | **NON VÉRIFIABLE** | Non localisé sans navigateur authentifié | Écran de confirmation + email accusé de réception. |
| 23 | A1-06 | **Majeur (crédibilité)** | F | Rapport IA contradictoire (« 4 ans » puis « 6 ans ») | Agent 1 #6 | **NON VÉRIFIABLE** | Cause structurelle plausible : génération LLM (`matching.service.ts:494-500`) sans extraction factuelle préalable ni contrôle de cohérence | Extraire d'abord les faits (années, postes) de façon déterministe, les injecter comme vérité, et valider la sortie. |

---

## 4. Problèmes UX

**Confusion et étapes inutiles**
- Publication en 3 actions (création, liste, Publier, Copier le lien) ; le bouton « Partager » est désactivé avec une simple info-bulle (A1-08).
- « Candidatures » est **volontairement** retiré de la sidebar desktop (`Sidebar.tsx:179`, commentaire), mais reste dans la barre mobile. L'entrée principale d'un ATS est introuvable sur desktop (A1-19, CONFIRMÉ).
- `/company/settings` renvoie 404 (curl confirmé). Le menu pointe vers `/company/settings/settings` : URL redondante (A1-14, CONFIRMÉ).
- « IA en attente… » est affiché alors que rien ne tourne (bug n°4).
- `/candidate/onboarding` (checklist post-embauche) et `/candidate/learning` (« plan assigné par votre équipe RH ») n'ont pas de sens pour un candidat.
- Après la déconnexion, une page protégée affiche « Accès refusé — votre rôle… » au lieu du login (A1-18, CONFIRMÉ : `AppShell.tsx:106` rend sans shell et sans rediriger quand `!user` ; `RequireCompanyAccess` traite « pas d'utilisateur » comme « mauvais rôle »). Le retour arrière donne une page blanche (P20, PROBABLE, même cause).
- `/company/employees` vu par un candidat : « 0 employés » au lieu d'« Accès refusé » (P19, CONFIRMÉ : `company/employees/page.tsx:74` teste `if (empRaw)` sur l'objet truthy d'erreur 403).
- CV Studio candidat redemande un PDF au lieu de proposer le CV déjà enregistré.
- Le formulaire de candidature en 7 étapes redemande des données du profil (pays non pré-rempli, années d'expérience à 0).
- Validations côté formulaire absentes : email d'invitation vide ou invalide envoyé au serveur (A1-15, PROBABLE : `settings/hr/page.tsx:201-217`, route sans `validate()` à `institution.router.ts:310`) ; email du référent (P17, CONFIRMÉ, log l.693 422).

**Incohérences avec DESIGN.md / cosmétique**
- CTA du dashboard coupé à 375 px (bord à 427 px) : NON VÉRIFIABLE sans navigateur.
- Formats non localisés : « 79.5% » au lieu de « 79,5 % », « 1 Départements », « Seniorv1 », placeholders « Elon Musk / elon@spacex.com ».
- Échelles d'impact incohérentes (« 3/5 » contre « Impact 3/10 »).
- Enums bruts : « IMMEDIATE », « CV / Resume » sur le profil public (P22, PROBABLE).
- Statuts de rôle : libellé « Active » codé en dur (`RolesClient.tsx:44`).

**Traductions manquantes (FR)**
- Messages serveur affichés bruts en anglais : « Invalid email or password » (`lib/auth.tsx:204` relaie `data.error`), « Failed to create OTP », « Invalid email address », « Auth session missing » (mot de passe). CONFIRMÉ.
- « Goals & OKRs », « Nouveau goal », « Planifier une interview », « dashboard », secteurs (« Healthcare, Retail… »), pays (« Ivory Coast »).
- Notifications et emails internes en anglais : `"${fullName} applied for ${roleTitle}"` (`applications.public.controller.ts:399`), email de recommandation entièrement en anglais (`vault.controller.ts:333-353`).
- Sur `/en` : « CANDIDAT », « Passer en mode clair », « Job Post Sheets ».
- Liens sans préfixe de locale : navigation candidat (`Sidebar.tsx:283-291`), liens register/login de `/apply` (`apply/[shareLink]/page.tsx:356-358`), lien de recommandation (`vault.controller.ts:318`). La redirection de `middleware.ts` rattrape le cas, d'où une gravité Mineur (P15, CONFIRMÉ).

---

## 5. Sécurité et permissions

| # | Constat | Gravité | Statut | Preuve |
|---|---|---|---|---|
| S1 | **Déconnexion non fiable** : course entre les `fetch` non attendus et `window.location.replace` | Bloquant | CONFIRMÉ | `Sidebar.tsx:549`, `lib/auth.tsx:256,268` |
| S2 | **JWT d'accès non révocables** : même quand `auth.admin.signOut` réussit (`auth.controller.ts:563-576`), `authGuard` vérifie le HS256 **localement** (`auth.middleware.ts:376-463`) et met en cache l'utilisateur 5 min (`:40,80-98`). Un jeton volé reste valide jusqu'à son `exp`. | Majeur | CONFIRMÉ (code) | idem |
| S3 | **IDOR en écriture inter-entreprises** : signer ou rejeter une étape de signature d'un document d'une autre entreprise | Majeur | CONFIRMÉ (code, Partie A A1) | `onboarding.controller.ts:753-830, 836-875` |
| S4 | **IDOR en lecture** : `GET /interviews/:id` sans filtre `institution_id` (lien de visio, emails des intervieweurs) | Majeur | CONFIRMÉ (code, Partie A A2) | `interviews.controller.ts:57-97` |
| S5 | `GET /applications/:id/share-link` sans contrôle de propriété | Mineur | CONFIRMÉ (Partie A A3) | `applications.controller.ts:446-461` |
| S6 | **Aucune garde serveur Next** : `middleware.ts` ne fait que la locale ; `src/proxy.ts` est inactif et ses `HR_ROUTES` ne matchent jamais `/fr`/`/en`. Toutes les pages `/company`, `/candidate` et `/admin` répondent 200 sans cookie. Seulement 5 pages sur 65 utilisent `RequireCompanyAccess`. | Majeur (défense en profondeur) | CONFIRMÉ (curl, Partie A §4.4) | `FrontEnd/middleware.ts`, `src/proxy.ts:14` |
| S7 | Piège `apiFetch` truthy : `/admin` plante (layout + page), `/company/employees` masque le 403 | Majeur / Mineur | CONFIRMÉ | `admin/layout.tsx:33-44`, `admin/page.tsx:326-328,399`, `company/employees/page.tsx:74` |
| S8 | **Profil public** : CV complet, lien de 7 jours non révocable, UUID dans le chemin, `console.log` d'identifiants | Majeur | CONFIRMÉ / PROBABLE (UUID) | `individuals.controller.ts:11,401-406,446,456-480`, `individuals.router.ts:46` |
| S9 | **Auto-recommandation** (jeton renvoyé au propriétaire, soumission publique sans identité) | Majeur | CONFIRMÉ | `vault.controller.ts:384-386, 471-501` |
| S10 | **Injection HTML** dans l'email de recommandation, envoyé à une adresse arbitraire | Majeur | CONFIRMÉ | `vault.controller.ts:341-342`, `vault.schema.ts:36` |
| S11 | **Mot de passe** : pas d'ancien mot de passe demandé ; appel client Supabase sans session (probablement cassé) ; pas de révocation des autres sessions | Majeur | CONFIRMÉ / PROBABLE | `candidate/settings/page.tsx:56`, `lib/supabase.ts:6-8` |
| S12 | **Fuite du Role DNA interne** vers le candidat via le brief IA | Majeur | CONFIRMÉ | `prep.controller.ts:259-260` |
| S13 | `compensation.manage` accordé par défaut au rôle RH (accès aux salaires) | À arbitrer | CONFIRMÉ (Partie A) | `permissions.middleware.ts:245` |
| S14 | `/health` public expose la configuration email | Mineur | CONFIRMÉ (Partie A) | `Backend/src/app.ts:105` |
| S15 | `requirePermissionOrPersonalWorkspace` saute la permission avec `X-Workspace-Id: individual` alors qu'`institutionId` reste renseigné. Non exploitable aujourd'hui, fragile. | Mineur (latent) | CONFIRMÉ (Partie A) | `permissions.middleware.ts:345-367` |
| S16 | `markRead` côté candidat marque aussi les messages internes comme lus | Mineur | CONFIRMÉ (Partie A) | `messages.controller.ts:276-281` |

**Ce qui tient** : aucune route non authentifiée n'expose de données non publiques (hors jetons secrets par conception) ; l'API publique de l'offre est minimale (vérifié par curl) ; le candidat obtient 403 sur tout l'espace entreprise et admin.

---

## 6. Statut des bugs connus (`erreurs/`)

Statuts établis en Partie A, par lecture du code (détails et lignes : [PARTIE_A §3](PARTIE_A_audit_technique.md)). La Partie B confirme le n°02 et le n°11 par les logs des agents.

| Fiche | Sujet | Statut |
|---|---|---|
| 01 | API redirigée vers `/fr/api/…` | ✅ Corrigé (`middleware.ts:24-26`) |
| 02 | Inscription 500 (migrations 140–144) | ❌ **Toujours présent** (base) : reproduit par les deux agents |
| 03 | Lancement : réseau, port, cross-env | ⚠️ Partiel : `cross-env` toujours non exécutable |
| 04 | Simplification des rôles | ✅ Corrigé (code) |
| 10 | Création d'offre bloquée | ✅ Corrigé |
| 11 | Invitations 500 + erreur silencieuse | ⚠️ Partiel : UI corrigée, **500 toujours présent** (migration 144), reproduit par l'Agent 1 |
| 12 | Fiches de poste : cache, confirmations, brouillon | ✅ Corrigé (mais le flux brouillon reste un problème UX, A1-08) |
| 13 | Notes : 422 sans intervieweur | ✅ Corrigé |
| 14 | Analytics effectif actif | ✅ Corrigé |
| 15 | i18n des anciens rôles | ✅ Corrigé |
| 16 | Navbar, `/individuals/me` 403, `min-w-0` | ✅ Corrigé |
| 17 | propose-window, `/book`, fuseau | ✅ Corrigé |
| 18 | Jointure `interview_participants` | ✅ Corrigé (jointure legacy `interviewers` encore embarquée, risque latent) |
| 19 | Flash d'erreur tiroir, 403 messages | ✅ Corrigé |
| 20 | Statuts entretien i18n + TopBar | ✅ Corrigé (autrement) |
| 21 | Double appel generate-during | ✅ Corrigé |
| 22 | Scorecard / décision i18n | ✅ Corrigé |
| 23 | Chaîne d'approbation offre | ✅ Corrigé |
| 24 | Régénération lente, tiroir | ✅ Corrigé |
| 30 | Upsert `talent_dna` | ✅ Corrigé (échec d'upsert silencieux, Mineur) |
| 31 | Pré-remplissage `/apply` | ✅ Corrigé |
| 32 | Opportunités vides (CORS) | ✅ Corrigé |
| 33 | `transition-all`, fil d'Ariane, i18n candidat | ✅ Corrigé |
| 34 | Créneaux passés | ✅ Corrigé |
| 35 | Entretien COMPLETED affiché « à venir » | ✅ Corrigé |

Les fiches non listées ci-dessus sont des procédures ou des index, sans bug associé (voir Partie A).

---

## 7. Résultat de `npm run check`

Sous-commandes lancées séparément en Partie A (`next build` non lancé). La commande racine s'arrêterait à la première erreur (`Backend dead-code`).

| Étape | Résultat | Durée | Cause |
|---|---|---|---|
| Backend `lint` | ✅ PASS | 5,7 s | 0 erreur, 168 warnings (`no-explicit-any`) |
| Backend `type-check` | ✅ PASS | 7,6 s | — |
| Backend `dead-code` (knip) | ❌ FAIL | 0,6 s | Export inutilisé `resolveOfferActorType` (`offers.service.ts:22`) |
| Backend `test` | ❌ FAIL | 0,1 s | `cross-env: Permission denied` (fichier non exécutable dans `node_modules`) |
| Backend `npx jest --forceExit` (contournement) | ✅ PASS | 2,7 s | 4 suites, 62 tests |
| FrontEnd `lint` | ❌ FAIL | 12,5 s | 1 erreur : `JitsiEmbed.tsx:37` (ref modifiée pendant le rendu), 134 warnings |
| FrontEnd `type-check` | ✅ PASS | 1,9 s | — |
| FrontEnd `i18n:check` | ✅ PASS | 0,2 s | 4 510 clés |
| FrontEnd `dead-code` (knip) | ❌ FAIL | 1,0 s | Export inutilisé `API_URL` (`lib/apiHelper.ts:23`) |
| FrontEnd `test` (vitest) | ✅ PASS | 2,0 s | 6 fichiers, 23 tests |
| `next build` | ⏭️ Non lancé | — | Pour ne pas toucher au `.next` du serveur de dev |

**Bilan** : le hook pre-push serait rouge pour 4 raisons, chacune triviale à corriger (effort S). La couverture de tests est très faible (85 tests au total, quasiment rien sur les contrôleurs et le RBAC HTTP). Aucun test n'aurait détecté les bugs n°1 à 4 ci-dessus.

---

## 8. Top 10 des actions (impact / effort)

| # | Action | Impact | Effort | Fichiers |
|---|---|---|---|---|
| 1 | **Appliquer les migrations 140–144** sur staging puis prod, et ajouter un contrôle de schéma au démarrage (colonnes attendues) | Débloque l'inscription **et** les invitations (2 bloquants) | **S** | `Backend/supabase/migrations/140…144`, `erreurs/appliquer-migrations-140-a-144.sql`, `Backend/src/index.ts` |
| 2 | **Fiabiliser les sessions** : `logout` async attendu avant navigation (ou `keepalive`) ; changement de mot de passe côté backend avec vérification de l'ancien et révocation des sessions ; durée de vie courte du jeton d'accès | Supprime un bloquant sécurité et une faille de compte | **S** | `FrontEnd/src/lib/auth.tsx:254-276`, `components/Sidebar.tsx:549`, `company/settings/settings/page.tsx:549,1191`, `candidate/settings/page.tsx:38-70`, `Backend/src/modules/auth/*` |
| 3 | **Réparer le matching automatique** : insérer en `ANALYSING` (ou traiter `PENDING`), remettre en file au lieu d'ignorer, écrire rapport et score de façon atomique, statut `FAILED`, job de rattrapage, libellé honnête | Restaure le cœur de la promesse (score toujours accompagné d'un rapport) | **M** | `applications.public.controller.ts:322-324,411-416`, `matching.service.ts:367-371,513-547,637-647`, `Backend/src/index.ts`, `recruitment/applications/page.tsx:209` |
| 4 | **Corriger les IDOR backend** (signature/rejet onboarding, `GET /interviews/:id`, share-link) + tests d'isolation multi-entreprises | Ferme 2 failles inter-clients | **S** | `onboarding.controller.ts:753-875`, `interviews.controller.ts:57-97`, `applications.controller.ts:446-461` |
| 5 | **Profil public respectueux** : CV en opt-in, route et bouton de révocation, jeton régénéré, pas d'UUID, retrait du `console.log` ; ajouter un export RGPD | Conformité RGPD et confiance candidat | **S/M** | `individuals.controller.ts:394-483`, `individuals.router.ts`, `FrontEnd/src/app/candidate/export/page.tsx`, `public/profile/[token]/page.tsx` |
| 6 | **Intégrité du Vault** : ne plus renvoyer le jeton de recommandation, refuser son propre email, vérifier le référent, échapper le HTML de l'email, renommer les badges (« Déclaré » ≠ « Vérifié ») | Rend « Evidence > Claims » défendable ; ferme un vecteur d'hameçonnage | **M** | `vault.controller.ts:300-501`, `vault.schema.ts`, `candidate/vault/page.tsx:895-928`, `candidate/endorse/[token]` |
| 7 | **Lien de candidature qui convertit** : afficher l'offre sans compte, corriger `institution.name`, enrichir le DTO public (description complète, compétences, télétravail, salaire en opt-in), écran de confirmation après envoi | Conversion candidat (aujourd'hui, un anonyme ne voit rien) | **S/M** | `apply/[shareLink]/page.tsx:49-57,184-185,334-366`, `roles.public.controller.ts:102-121`, `role-form.mapper.ts:127-129` |
| 8 | **Cycle de vie des offres** : choix Brouillon/Publier à la création, bouton Publier sur la fiche, CDI et types FR, job d'expiration + contrôle d'`end_date` à la candidature | Parcours founder fluide, données propres | **M** | `roles.controller.ts:130`, `roles/[id]/page.tsx:600-610`, `RoleDnaForm.tsx:493-505`, `roles.public.controller.ts:110`, `Backend/src/index.ts` |
| 9 | **Garde d'accès unique** : layout `/company` et `/admin` avec redirection vers le login localisé si pas de session, « Accès refusé » si mauvais rôle, `isApiSuccess` partout (admin, employees…) ; vérification de présence du cookie dans `middleware.ts` | Supprime les crashs, pages blanches et faux états vides | **M** | `FrontEnd/middleware.ts`, `components/AppShell.tsx:106`, `app/admin/layout.tsx:33-44`, `app/admin/page.tsx:326-328`, `company/employees/page.tsx:74`, nouveau `app/company/layout.tsx` |
| 10 | **Brief de préparation sûr et localisé** : n'envoyer que les champs publics de l'offre, passer la locale, adresser le candidat à la 2e personne | Ferme une fuite d'informations internes, crédibilité candidat | **S** | `Backend/src/modules/prep/prep.controller.ts:60-120,245-286` |

Hors Top 10, rapides : remettre `npm run check` au vert (4 corrections S) ; traduire les messages serveur côté front ; remettre « Candidatures » dans la sidebar desktop ; créer `/company/settings` (redirection) ; afficher des prix sur `/tarifs`.

---

## Annexe A — Faux positifs rejetés

| ID | Constat de l'agent | Raison du rejet |
|---|---|---|
| A1-03 (partie) | « Le rôle choisi n'est pas transmis » dans l'invitation RH | Voulu : `settings/hr/page.tsx:201-209` n'envoie `roleSpecialization` que pour un rôle autre que RH (`HR_LEAD`), et le backend applique RH par défaut au lien canonique. Le 500 vient de la migration 144, pas du rôle. |
| A1-08 (partie) | « Partager le lien » désactivé **sans explication** | Une explication existe, mais seulement en info-bulle (`roles/[id]/page.tsx:607`, « Publiez cette fiche pour activer le lien… »). Le vrai problème (pas de bouton Publier) reste confirmé. |
| A1-21 | Hiring Manager, Recruiter et Member affichés « RH » | Comportement voulu depuis la simplification à 3 rôles (fiche `erreurs/04`, `permissions.middleware.ts:74-79` `normalizeRole`). Le texte collé « …demoRejoint le » reste un défaut cosmétique non vérifié. |

## Annexe B — Décompte des vérifications

Agent 1 : 23 constats, dont 2 sous-constats évalués séparément (A1-03 rôle, A1-08 explication), soit 25 éléments. Agent 2 : 24 constats + N+1 de `/candidate/onboarding`, moins P1 (doublon d'A1-02), soit 24 éléments.

| Statut | Agent 1 | Agent 2 | Total | Éléments |
|---|---|---|---|---|
| **CONFIRMÉ** | 16 | 14 | **30** | A1-01, 02, 03, 04, 07, 08, 09, 10, 11, 12, 13, 14, 16, 18, 19, 22 ; P2, P3, P5, P6, P7, P8, P9, P10, P11, P14, P15, P17, P19, P24 |
| **PROBABLE** | 2 | 3 | **5** | A1-05, A1-15 ; P4, P20, P22 |
| **FAUX POSITIF** | 3 | 0 | **3** | A1-03 (rôle), A1-08 (explication), A1-21 |
| **NON VÉRIFIABLE** | 4 | 7 | **11** | A1-06, 17, 20, 23 ; P12, P13, P16, P18, P21, P23, onboarding N+1 |

Constats **nouveaux** de l'Agent 3 en Partie B (non signalés par les agents) : N1 auto-match inopérant (CONFIRMÉ), N2 candidatures ignorées pendant un run (PROBABLE), N3 changement de mot de passe probablement non fonctionnel (PROBABLE), N4 injection HTML dans l'email de recommandation (CONFIRMÉ), S2 JWT non révocables (CONFIRMÉ), A1-16 bis `is_open_for_applications` codé en dur (CONFIRMÉ), notifications internes en anglais (CONFIRMÉ).

## Annexe C — Limites

- **Aucune capture d'écran** : l'outil de capture des agents navigateur a expiré à chaque tentative. Les preuves sont des relevés DOM, des statuts réseau, les logs serveur et la lecture du code.
- **Comptes de démo** (`owner@aptely.demo`, `candidate@aptely.demo`) sur un workspace déjà peuplé de données QA. **L'onboarding d'un nouveau client avec un workspace vide n'a PAS été testé** (et ne pouvait pas l'être : l'inscription est en 500).
- **Aucune reproduction authentifiée par l'Agent 3** : la Partie B repose sur le code et sur des requêtes GET non authentifiées (`/roles/public/role-AiYpn-z7`, `/fr/company/settings`, `/fr/admin`, `/fr/apply/…`, `/fr/tarifs`). Les IDOR n'ont pas été exploités (il faudrait deux entreprises et des écritures).
- **`next build` non lancé** (pour préserver le serveur de dev) : les erreurs de build ou de server components éventuelles ne sont pas couvertes.
- Les comportements LLM (rapport contradictoire, contre-vérités du brief) ne sont pas reproductibles de façon déterministe.
- Base Supabase **staging partagée** : d'autres personnes ont pu agir en parallèle.

## Annexe D — Données créées sur staging (à nettoyer)

Toutes créées par les agents navigateur ; l'Agent 3 n'a rien écrit.

| Créée par | Type | Identifiant / détail |
|---|---|---|
| Agent 1 | Fiche de poste | `6a70f199-c5ed-4812-9fee-f8669ac185c7`, « [AUDIT 2026-12-10] Développeur Senior Full-Stack », workspace « Aptely Demo ». **Désormais ACTIVE** (vérifié par curl), lien public `role-AiYpn-z7` |
| Agent 1 | Invitation RH vers `audit.hr+20261210@test.aptely.dev` | Toutes les tentatives en 500 à l'insertion : **probablement rien de créé** (à vérifier dans `institution_invitations`) |
| Agents 1 et 2, Agent 3 (Partie A) | Inscriptions `audit.founder+…`, `audit.candidat+…`, `audit.probe+20261210@test.aptely.dev` | Échec à l'insertion d'OTP (500) : **probablement rien de créé** (vérifier `email_otps` et `auth.users`) |
| Agent 2 | Candidature | `84af9c27-2314-4789-a6e8-62ee66537132` (PENDING) sur `role-AiYpn-z7` |
| Agent 2 | Preuve du coffre | `facaa025-…` (visible sur le profil public) |
| Agent 2 | Message | Dans la conversation « [QA] Développeur Full Stack Senior » (candidature `ecd29cbb-9703-49c3-b683-b84f871e9a23`, log l.610) |
| Agent 2 | Réflexion | `a0fd0685-…` (entretien `a8d5a5ee-6396-4666-b26a-abad8ad501ff`) |
| Agent 2 | Demande de recommandation | `a14ca4de-…` (jeton `53388d30-c89d-485e-9c39-6fed6f6b1cd7`) vers `audit.referent+20261210@test.aptely.dev` ; un email a peut-être été envoyé via Resend |
| Agent 2 | Brief de préparation IA | `73bb0c44-…` (candidature `84af9c27-…`) |
| Agent 2 | Jeton de profil public | Ligne `profile_export_tokens` du candidat de démo, créée ou prolongée de 7 jours (log l.507 et 512 : `POST /individuals/me/export` 200 ×2) |
