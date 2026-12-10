# Audit parcours — Agent 1 (founder pressé et sceptique) — 10/12/2026

Rapport produit par le sous-agent navigateur (compte `owner@aptely.demo`, workspace « Aptely Demo », staging), copié ici tel quel par l'orchestrateur : l'outil de l'agent ne pouvait pas écrire de fichier.

**Lien public de candidature créé** : `http://localhost:3000/fr/apply/role-AiYpn-z7` → offre « [AUDIT 2026-12-10] Développeur Senior Full-Stack » (id `6a70f199-c5ed-4812-9fee-f8669ac185c7`, Paris, Senior, ACTIF). `GET /api/backend/roles/public/role-AiYpn-z7` → 200.

**Limites** : aucune capture enregistrée (l'outil de capture a expiré à chaque tentative de sauvegarde) ; les preuves sont des relevés DOM et réseau. Déconnexion finale vérifiée (`/auth/me` → 401).

## Parcours étape par étape

| # | Étape | État | Constat |
|---|---|---|---|
| 1 | Landing `/` + `/tarifs` | ⚠️ | Proposition de valeur claire en 10 s (« Recrutez sur des preuves. Pas sur des CV. »). « Se connecter » visible (desktop, et dans le burger en 375px). Aucun prix sur `/tarifs` (uniquement « Demander une démo »), pas de lien Tarifs sur la landing. |
| 2a | Inscription `/register` | ❌ | Validation client correcte. Envoi : `POST /api/backend/auth/register/request-otp` → **500**, message brut anglais « **Failed to create OTP** » sur la page FR. Pas de blocage de l'UI. |
| 2b | Connexion `/login` | ⚠️ | Fonctionne, session conservée au rechargement, 375px OK. Mauvais mot de passe : « Invalid email or password » (EN) et bouton « Redirection... » pendant l'échec. |
| 2c | `/workspaces/new`, onboarding | ⚠️ | Formulaire correct (non soumis). Secteurs non traduits (Healthcare, Retail, Manufacturing, Other). Onboarding → « Compte déjà actif » avec deux boutons identiques. |
| 3 | Dashboard | ✅ / ⚠️ | Clair (KPI, CTA « Créer une fiche de poste », « À traiter »). En 375px le CTA déborde (bord droit 427px). Flash de la section Recrutement grisée « BIENTÔT » pendant le chargement. |
| 4 | Paramètres | ❌ | `/company/settings` → 404 (le menu pointe vers `/company/settings/settings`). Invitation RH → 500. Matrice de permissions lisible (consultée seulement). « Équipes » = annuaire pour rejoindre une autre organisation, pas de création d'équipe. |
| 5 | Fiche de poste + publication + lien | ⚠️ | Création OK (`POST /api/backend/roles` → 201). « Créer » produit un **brouillon** ; il faut revenir à la liste → « Publier » → « Copier le lien » (3 actions). |
| 6 | Candidatures, CV Studio, entretiens, calendrier | ⚠️ | Page entretien excellente (questions IA contextualisées, synthèse IA, grilles). Rapport IA d'une candidature récente convaincant. Mais une candidature à 91 % n'a aucun rapport, et CV Studio demande un UUID de candidat. |
| 7 | Employés, congés, paie, objectifs, analytics | ⚠️ | Tout charge sans erreur, mais tout est vide, sans moyen d'ajouter ou d'importer ses salariés. Page objectifs en franglais. |
| 8 | Déconnexion / reconnexion / mot de passe oublié | ❌ / ✅ | Déconnexion inefficace lors d'un essai sur deux. Reconnexion OK. Mot de passe oublié OK (200, écran de confirmation clair). |

## Problèmes

| # | URL | Action | Attendu | Obtenu | Réseau / console | Gravité |
|---|---|---|---|---|---|---|
| 1 | `/fr/company/dashboard` | Cliquer « Déconnexion » | Session détruite | **Essai 1 sur 2 : la session reste valide** (l'API renvoie encore utilisateur, workspaces, offres) ; dashboard sans sidebar donc sans bouton de déconnexion ; retour arrière → page blanche ; rechargement → « Accès refusé » au lieu du login | Essai 1 : `GET /api/backend/auth/me` 200, `/institution/memberships` 200, `/roles` 200 après déconnexion. Essai 2 : `/api/auth/clear-cookies` 200, puis `/auth/me` 401. `POST /api/backend/auth/logout` **annulé** (« Failed to fetch ») | **Bloquant (sécurité)** |
| 2 | `/fr/register` | Inscription valide | Code envoyé | « Failed to create OTP » (EN) | `POST /api/backend/auth/register/request-otp` **500** | **Bloquant** |
| 3 | `/fr/company/settings/hr` | Inviter audit.hr+20261210@test.aptely.dev en RH | Invitation créée | « Impossible de créer le lien d'invitation. » | `POST /api/backend/institution/invitations` **500** `{"error":"Failed to create invite link"}` ; corps envoyé `{"email":…}`, **le rôle choisi n'est pas transmis** | **Bloquant** |
| 4 | `/fr/company/settings/settings` | Ouvrir la page | Lien d'invitation affiché | « Le lien d'invitation est temporairement indisponible » | `GET /api/backend/institution/invitations` **500**, appelé 4 fois | Majeur |
| 5 | `…/applications/0d420ba7…` | Ouvrir la candidature Alice Martin (91 % dans la liste) | Rapport expliquant le score | « Aucun rapport d'analyse IA disponible » | — | **Majeur** (cœur de la promesse) |
| 6 | `…/applications/ecd29cbb…` | Lire le rapport IA | Rapport cohérent | « 4 ans d'expérience » puis « L'expérience de 6 ans » | — | Majeur (crédibilité) |
| 7 | `/fr/company/recruitment/applications` | Lire la liste | Analyse terminée | Candidature « Architect » en « IA en attente... » depuis le 23/10 | — | Majeur |
| 8 | `/fr/company/recruitment/roles/create` | « Créer la fiche de poste » | Offre publiée, ou choix explicite | Brouillon ; sur la fiche, « Partager le lien » désactivé sans explication, pas de bouton Publier | `POST /roles` 201 | Majeur |
| 9 | Même formulaire | Type de contrat | CDI disponible | Temps plein / CDD / Freelance / Stage — **pas de CDI** | — | Majeur (marché FR) |
| 10 | `/fr/apply/role-AiYpn-z7` | Vue candidat | Description complète | Seule la « mission 90 jours » est affichée : ni salaire, ni compétences, ni télétravail, ni présentation de l'entreprise | — | Majeur (conversion) |
| 11 | `/fr/company/employees` | Ajouter 30 salariés | Ajout ou import | Aucun bouton (« apparaissent lorsqu'une candidature est embauchée ») | — | Majeur |
| 12 | `/fr/company/recruitment/cv-studio` | Analyser un CV | Choisir un candidat | Champ obligatoire « UUID du candidat » ; pays en anglais ; page absente de la sidebar | — | Majeur |
| 13 | `/fr/tarifs` | Chercher un prix | Prix affichés | Aucun prix ; la FAQ « Y a-t-il un engagement ? » ne répond pas | — | Majeur |
| 14 | `/fr/company/settings` | URL attendue | Page des paramètres | 404 | — | Mineur |
| 15 | `/fr/company/settings/hr` | Email vide ou invalide | Validation côté formulaire | Requête envoyée → 500 | `POST /invitations` 500 ×2 | Mineur |
| 16 | `/fr/company/recruitment/roles` | Statuts | Offres expirées fermées | « Inters Aptely » (fin 31/10) et « Architect » (fin 24/10) encore ACTIF | — | Mineur |
| 17 | Dashboard 375px | CTA principal | Visible | Coupé (bord à 427px) | — | Mineur |
| 18 | Après déconnexion | Page protégée | Redirection vers le login | « Accès refusé — votre rôle… » | — | Mineur |
| 19 | Sidebar desktop | Chercher « Candidatures » | Lien présent | Absent (seulement dans la barre du bas en mobile) | — | Mineur |
| 20 | Permissions | Matrice | Cohérente avec le menu | « Employés (à venir) », « Paie (à venir) » alors que ces modules sont actifs | — | Mineur |
| 21 | Équipe | Rôles | Rôles distincts | Hiring Manager, Recruiter et Member affichés « RH » ; « …demoRejoint le » collés | — | Mineur |
| 22 | UI FR | Bascule FR / EN | Pas de mélange de langues | Restes d'anglais en FR : « Invalid email or password », « Invalid email address », « Goals & OKRs », « Nouveau goal », « Ivory Coast », « Planifier une interview », « dashboard ». En EN : « Job Post Sheets », « Passer en mode clair » sur l'écran de chargement. Aucune clé i18n brute | — | Mineur |
| 23 | Divers | — | — | « 79.5% » au lieu de « 79,5 % », « Seniorv1 », « 1 Départements », placeholders « Elon Musk / elon@spacex.com », « SpaceX » sur la landing, titre d'onglet « Aptely » partout, « Profil ADN complet » ressemble à un bouton inactif | — | Cosmétique |

Aucune erreur JavaScript en console ; toutes les erreurs relevées sont réseau.

## Verdict founder : « Est-ce que je paierais pour ça ? »
**Pas aujourd'hui, mais je reviendrais dans un mois.**

Le moment « waouh » existe : le rapport IA décomposé de la candidature `[QA]` et la page entretien avec questions générées depuis le CV me feraient gagner du temps.

Mais je serais parti avant : impossible de créer un compte (500), aucun prix affiché, invitation RH en 500, premier score ouvert (91 %) sans explication et un autre rapport contradictoire (4 contre 6 ans) — fatal pour un produit qui vend « des preuves plutôt que des promesses » —, déconnexion qui ne déconnecte pas une fois sur deux (rédhibitoire pour des données RH), modules RH vides sans import d'équipe.

Pour sortir la carte bancaire : inscription, invitation et déconnexion fiables ; un rapport IA systématique et cohérent derrière chaque score ; des prix affichés ; publication en un clic, avec le CDI ; une page publique d'offre avec salaire et stack.
