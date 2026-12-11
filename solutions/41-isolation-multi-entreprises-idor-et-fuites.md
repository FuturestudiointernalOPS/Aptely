# Solution 41 — Isolation multi-entreprises : filtre `institution_id` partout, `/health` minimal, messages internes protégés

**Fiche problème :** [`erreurs/41-isolation-multi-entreprises-idor-et-fuites.md`](../erreurs/41-isolation-multi-entreprises-idor-et-fuites.md)
**IDs :** S3, S4, S5, S14, S15, S16 (S13 non traité, Reporté)
**Commit :** `e205d32` (Vague 1, agent 1B)
**Statut :** **Corrigé**

## Le problème en une phrase
Plusieurs routes cherchaient un objet par son seul identifiant, sans vérifier qu'il appartenait à l'entreprise de l'appelant ; s'y ajoutaient trois petites fuites (`/health`, espace personnel, messages internes).

## Cause racine
Le backend utilise `supabaseAdmin` (clé service role), qui **contourne la RLS** : la base ne protège rien, chaque requête doit filtrer elle-même par `institution_id` (règle rappelée dans `Backend/AGENTS.md`). Ces routes l'avaient oublié.

## Solution apportée
| ID | Correction | Fichier |
|---|---|---|
| S3 | Nouvelle fonction `assertDocumentInInstitution(documentId, institutionId)` : jointure `onboarding_documents → onboarding_checklists → applications → roles` filtrée sur `roles.institution_id`, sinon **404** « Document not found ». Appelée dans `initSigningChain`, `getSigningChain`, `signDocument`, `rejectSignerStep`. L'entreprise vient de `resolveInstitutionId(req)` (entreprise active) au lieu de `req.user.institutionId`. Le contrôle de rôle du signataire est factorisé dans `assertCanActOnStep` et désormais appliqué **aussi au rejet** (un RH ne peut plus rejeter une étape réservée à l'Owner). | `Backend/src/modules/onboarding/onboarding.controller.ts` |
| S4 | `GET /interviews/:id` : jointure `applications!inner(roles!inner(institution_id))` + `.eq("applications.roles.institution_id", institutionId)` → 404 pour une autre entreprise. | `Backend/src/modules/interviews/interviews.controller.ts` |
| S5 | `GET /applications/:id/share-link` : exige une entreprise (403 sinon) et appelle `assertHROwnership(id, institutionId)`. | `Backend/src/modules/applications/applications.controller.ts` |
| S14 | `/health` ne renvoie plus que l'état de la sonde (`status`, `db`, `timestamp`) : ni configuration email, ni latence. `getEmailDeliveryStatus` supprimé car devenu inutilisé. | `Backend/src/app.ts`, `Backend/src/services/email.service.ts` |
| S15 | `requirePermissionOrPersonalWorkspace` : quand la requête est traitée comme espace personnel (permission sautée), `req.user.institutionId` et `activeInstitutionId` sont **effacés**, pour qu'aucun contrôleur ne puisse agir sur l'entreprise sans la permission. | `Backend/src/middleware/permissions.middleware.ts` |
| S16 | `markRead` : si l'appelant est le candidat, seuls les messages `visibility = external` sont marqués lus. `listThreads` : pour le candidat, dernier message et compteur de non-lus calculés sur les seuls messages externes. | `Backend/src/modules/messages/messages.controller.ts` |

Pourquoi un **404** plutôt qu'un 403 pour S3/S4/S5 : ne pas révéler à l'entreprise A qu'un objet portant cet identifiant existe chez B.

## Fichiers modifiés
- `Backend/src/modules/onboarding/onboarding.controller.ts`
- `Backend/src/modules/interviews/interviews.controller.ts`
- `Backend/src/modules/applications/applications.controller.ts`
- `Backend/src/app.ts`, `Backend/src/services/email.service.ts`
- `Backend/src/middleware/permissions.middleware.ts`
- `Backend/src/modules/messages/messages.controller.ts`
- Tests et doublures : `Backend/tests/unit/support/fake-supabase.ts`, `Backend/tests/unit/helpers/supabase-fake.ts` (nouveaux)

## Comment vérifier
**Automatique** (`cd Backend && npm test`)
- `Backend/tests/unit/tenant-isolation.test.ts` : S3 (A ne peut ni lire, ni signer, ni rejeter la chaîne de B ; B le peut ; un RH ne rejette pas une étape Owner), S4 (A reçoit 404 sans lien de visio ni email), S5 (A reçoit 404 sans lien), S15 (permission appliquée en espace entreprise, pas de contournement en espace personnel).
- `Backend/tests/unit/health.test.ts` : `/health` sans détail de configuration.
- `Backend/tests/unit/messages-visibility.test.ts` : S16.
- `Backend/tests/unit/rbac-permissions.test.ts` : S15, contexte entreprise effacé pour `individual`, `personal`, `null` et vide.

**Manuel** (nécessite deux entreprises de test sur staging)
1. Avec un Owner de l'entreprise A, appeler `GET /interviews/<id d'un entretien de B>` : 404.
2. Idem pour `GET /applications/<id de B>/share-link` et `POST` de signature d'un document d'onboarding de B : 404.
3. `curl :4000/health` : seulement `status`, `db`, `timestamp`.
4. En candidat, ouvrir une conversation contenant des messages internes : après lecture, côté recruteur, les messages internes restent non lus.

## Limites et suites
- Les tests utilisent une fausse base en mémoire : aucun test d'intégration sur une vraie base Supabase.
- L'audit n'a pas passé en revue **toutes** les routes : d'autres oublis de filtre `institution_id` restent possibles. Une revue systématique (une entreprise B de test, chaque route `/:id`) reste recommandée.
- S13 (`compensation.manage` par défaut pour le RH, décision n°5) : **Reporté**, à faire dans `permissions.middleware.ts` + `rbac-permissions.test.ts`.
