# Audit parcours — Agent 2 (candidate exigeante) — 10/12/2026

Rapport produit par le sous-agent navigateur (compte `candidate@aptely.demo`, staging), copié ici tel quel par l'orchestrateur : l'outil de l'agent ne pouvait pas écrire de fichier. Captures non enregistrées (timeout de l'outil) ; les preuves sont des relevés DOM et réseau. Session fermée à la fin (`/auth/me` → 401).

**Verdict** : je ne recommanderais pas l'expérience en l'état. La candidature aboutit, mais le lien reçu n'affiche pas le poste sans compte, l'inscription est cassée (500), et le profil « public » expose le CV complet malgré la promesse de confidentialité. Le contrôle d'accès côté API est solide (403 partout).

## 1. Rapport par étape

| # | Étape | Statut | Constat |
|---|---|---|---|
| 0 | Déconnexion initiale | ✅ | `/auth/me` → 401 ; `/candidate/dashboard` → `/fr/login?redirect=…` |
| 1 | Postuler déconnecté | ❌ | Seulement « POSTULER POUR ce poste — Vous devez avoir un compte ». Ni titre, ni entreprise, ni description, alors que `GET /roles/public/role-AiYpn-z7` répond 200 sans authentification. |
| 2a | Inscription | ❌ | `POST /auth/register/request-otp` → 500, « Failed to create OTP » (EN). Texte destiné aux recruteurs, pas de case CGU. |
| 2b | Connexion puis candidature | ⚠️ | Redirection vers l'offre OK. Formulaire en 7 étapes, pays non pré-rempli (la ville l'est), années d'expérience à 0. `POST /applications/public/…` → 202, aucune confirmation avant le retour au dashboard. |
| 2c | `/candidate/onboarding` | ⚠️ | Checklist d'onboarding post-embauche, hors sujet pour un candidat. Appels N+1 en double vers `/onboarding/checklists/{id}`. |
| 3a | Dashboard | ⚠️ | La candidature apparaît. Compteurs incohérents (« Terminé 0 » pour 5 cartes TERMINÉ), « 0 % de compatibilité », données QA visibles. |
| 3b | Profil | ✅ | Complet à 95 %, CV présent, 375px OK. |
| 3c | Profil public anonyme | ❌ | 200 sans authentification : CV PDF complet via URL signée, UUID utilisateur interne, LinkedIn, enum brut « IMMEDIATE ». |
| 4a | CV Studio | ⚠️ | Redemande un PDF au lieu de proposer le CV enregistré. Upload impossible avec l'outil : analyse non testée. |
| 4b | Coffre | ⚠️ | Ajout de preuve OK (201), 375px OK. Badges trop faciles, erreurs génériques. |
| 4c | Export / partage | ⚠️ | Lien de partage seulement, pas d'export RGPD. Impossible de désactiver le lien ou de choisir les sections. |
| 5a | Opportunités | ⚠️ | L'offre déjà postulée affiche toujours « Postuler → ». Appels en double. |
| 5b | Offres, calendrier | ✅ | États vides corrects. |
| 5c | Messages | ✅/⚠️ | Envoi OK (201). Heure sans date (ordre trompeur : 12:07 après 13:33). Bouton d'envoi sans libellé accessible. |
| 5d | Préparation IA | ⚠️ | Brief en 12 s, mais en anglais sur `/fr`, à la troisième personne, avec une contre-vérité ; cite des critères internes du Role DNA. |
| 5e | Learning | ⚠️ | Plan « assigné par votre équipe RH », sans objet pour un candidat ; fil d'Ariane « Learning » en anglais. |
| 5f | Réflexion | ✅/⚠️ | `/candidate/reflection` seul → 404 (route `[interviewId]`). Accessible via « Reflect » sur le dashboard, enregistrement OK. Ni le poste concerné ni la visibilité recruteur ne sont indiqués. |
| 5g | Recommandation | ⚠️ | Demande créée (201). Lien copié sans préfixe de locale. Le candidat peut ouvrir son propre formulaire de recommandation. |
| 6 | Paramètres | ⚠️ | Aucun réglage de confidentialité. Changement de mot de passe sans l'ancien. Suppression présente, avec confirmation « Tapez DELETE » (ouverte puis annulée). |
| 7 | Déconnexion / reconnexion | ✅/⚠️ | OK (reconnexion en 3 s). Mauvais mot de passe : « Invalid email or password » (EN). Retour arrière après déconnexion : page blanche. |
| 8 | Contrôle d'accès | ✅/⚠️ | API : 403 partout. UI : `/admin` plante (500), `/company/employees` masque le 403 en liste vide. |
| — | FR/EN | ⚠️ | « CANDIDAT », « Passer en mode clair » restent en français sur `/en`. |
| — | Mobile 375px | ✅ | Offre, dashboard, profil, coffre sans débordement. |

## 2. Problèmes

| # | URL | Action | Attendu | Obtenu | Console | Réseau | Gravité |
|---|---|---|---|---|---|---|---|
| P1 | `/fr/register` | Inscription | OTP envoyé | « Failed to create OTP » (EN) | — | `POST /auth/register/request-otp` 500 | **Bloquant** |
| P2 | `/fr/apply/role-AiYpn-z7` | Ouvrir déconnecté | Voir l'offre avant de créer un compte | « Vous devez avoir un compte pour postuler » seulement | — | API publique 200 jamais appelée par le front | **Majeur** |
| P3 | `/fr/public/profile/a0b8…` | Ouvrir sans auth | Pas de coordonnées (promesse de `/candidate/export`) | « Voir le CV » → PDF complet (URL signée, bucket `application-documents`) | — | `fetch(credentials:'omit')` 200 | **Majeur** |
| P4 | Idem | Inspecter le HTML | « Identifiants internes jamais exposés » | UUID utilisateur `d1ebe454-…` dans le chemin du CV | — | 200 | Mineur |
| P5 | `/candidate/export` | Gérer le lien public | Désactiver, choisir les sections | Copier / Aperçu / Rafraîchir seulement ; pas d'export RGPD | — | — | Majeur |
| P6 | `/candidate/settings` | Confidentialité | Visibilité, consentements, notifications | Nom, email, mot de passe, suppression seulement | — | — | Majeur |
| P7 | `/candidate/settings` | Changer le mot de passe | Ancien mot de passe demandé | Nouveau + confirmation seulement (non soumis) | — | — | Majeur (sécurité) |
| P8 | `/candidate/vault` | Ajouter `https://example.com/…` | Vérification avant badge | Badge « Testé » immédiat (« Testé = 1 preuve · Validé = 2+ · Expert = fichier ») ; le profil public titre « Compétences vérifiées » | — | `POST /vault/me/proofs` 201 | Majeur |
| P9 | `/candidate/endorse/53388d30…` | Le candidat ouvre son propre lien | Vérification de l'identité du référent | Formulaire utilisable, nom optionnel (non soumis) → auto-recommandation probable | — | `GET /vault/endorse/…` 200 | Majeur |
| P10 | `/candidate/prep` | Générer le brief | FR, adressé au candidat, fidèle à l'offre | EN, « The candidate… », « build a new system from scratch » contre « Reprendre la base de code existante » ; cite « encadre 2 développeurs juniors », absent de la description publique (fuite possible du Role DNA, à confirmer) | — | `POST /prep/…/brief` 200 | Majeur |
| P11 | `/fr/admin` | Accès candidat | Redirection ou « Accès refusé » | « ERREUR 500 — Cannot read properties of undefined (reading 'users') » | Erreur JS | `/admin/stats`, `/admin/metrics`, `/admin/activity` 403 ×6 | Majeur |
| P12 | Après candidature | Envoyer | Confirmation + notification | Retour silencieux au dashboard | — | 202 | Majeur |
| P13 | Dashboard | Compteurs | Cohérents | « Terminé 0 » / 5 cartes TERMINÉ ; « 0 % » | — | 200 | Mineur |
| P14 | `/fr/register`, `/fr/login` | Textes | Textes candidat, FR | Citation recruteur, « Elon Musk / elon@spacex.com », erreurs serveur EN, pas de CGU | — | 401 / 500 | Mineur |
| P15 | Liens de l'offre, lien de recommandation | Cliquer / copier | Préfixe `/fr/…` | `/register?…`, `/login?…`, `http://localhost:3000/candidate/endorse/…` | — | — | Mineur |
| P16 | `/candidate/vault` | URL invalide / vide | Message précis | Vide : rien ; invalide : « Impossible d'enregistrer… » | — | `POST /vault/me/proofs` 422 | Mineur |
| P17 | `/candidate/vault` | Email référent invalide | Validation navigateur | Requête envoyée | — | `POST /vault/me/endorsements/request` 422 | Mineur |
| P18 | `/candidate/opportunities` | Offre déjà postulée | « Déjà postulé » | « Postuler → » | — | `/roles/public/discover` 200 | Mineur |
| P19 | `/fr/company/employees` | Accès candidat | « Accès refusé » | UI RH « 0 employés » | — | `/employees?limit=100` 403 | Mineur |
| P20 | Retour après déconnexion | Précédent | Login | Page blanche (le rechargement redirige) | — | — | Mineur |
| P21 | Coffre / profil public | Score d'impact | Même échelle | « 3/5 » contre « Impact 3/10 » | — | — | Cosmétique |
| P22 | Profil public | Disponibilité | Libellé traduit | « IMMEDIATE », « CV / Resume » | — | — | Cosmétique |
| P23 | `/en/candidate/*` | FR→EN | Tout en anglais | « CANDIDAT », « Passer en mode clair », « Learning » / « Reflection » | — | — | Cosmétique |
| P24 | Pages candidat | Réseau | Un appel par ressource | Appels en double (messages ×4, offres ×2…) | — | 200 | Mineur (perf) |

## 3. Contrôle d'accès (connecté comme candidat)

| URL / endpoint | Affiché | API |
|---|---|---|
| `/fr/company/dashboard` | « Aucun espace de travail » (aucune donnée) | memberships / permissions / modules 200 vides |
| `/fr/company/recruitment/applications` | ✅ « Accès refusé » | — |
| `/fr/company/employees` | ⚠️ UI RH « 0 employés » | `/employees` 403 |
| `/fr/company/settings/permissions` | ✅ « Accès refusé » | 200 vide |
| `/fr/admin` | ❌ ERREUR 500 | `/admin/*` 403 |
| `fetch('/api/backend/applications')` | — | **403** « You are not linked to any institution » |
| `fetch('/api/backend/hr/dashboard/stats')` | — | **403** |
| `/employees`, `/roles`, `/admin/users` | — | 403 / 403 / 403 « Super admin required » |

Aucune donnée d'entreprise n'a fuité.

## 4. Données créées (préfixe « [AUDIT 2026-12-10] »)
Candidature `84af9c27-…` (PENDING) ; preuve coffre `facaa025-…` (visible sur le profil public) ; message dans la conversation « [QA] Développeur Full Stack Senior » ; réflexion `a0fd0685-…` (entretien `a8d5a5ee-…`) ; demande de recommandation `a14ca4de-…` vers `audit.referent+20261210@test.aptely.dev` ; brief IA `73bb0c44-…`. Rien n'a été supprimé ni modifié.

## 5. Recommanderais-je l'expérience ?
**Non, pas encore.** Temps : le lien ne montre rien sans compte, et la création de compte est cassée, donc un nouveau candidat ne peut pas postuler ; le formulaire redemande des informations du profil et se termine sans confirmation. Confidentialité : CV complet téléchargeable anonymement malgré la promesse ; lien impossible à désactiver ; aucun réglage ; mot de passe modifiable sans l'ancien. Promesse « preuves » : badge obtenu avec un simple lien, auto-recommandation probable. Points positifs : architecture cohérente, mobile propre, API bien cloisonnée, suppression de compte bien protégée.
