# Solution 44 — Check au vert, migrations 140-145 et contrôle de schéma au démarrage (Vague 0)

**Fiche problème :** [`erreurs/44-check-rouge-outillage-et-migrations-vague-0.md`](../erreurs/44-check-rouge-outillage-et-migrations-vague-0.md) (et `erreurs/02`, `erreurs/11`)
**Commit :** `59fe8d2` (Vague 0) ; ajout des colonnes de la 145 au contrôle de schéma dans `e205d32`
**Statut :** **Corrigé** (outillage) ; migrations sur staging : **Corrigé, à vérifier**

## Le problème en une phrase
Le hook pre-push était rouge pour quatre raisons triviales, et rien ne signalait que la base de staging n'avait pas les migrations 140 à 144, d'où des 500 à l'inscription et aux invitations.

## Cause racine
- Code mort détecté par knip (deux exports inutilisés), une règle de lint React violée, et un script de test qui dépendait du bit exécutable de `node_modules/.bin/cross-env`, perdu quand le dossier est copié.
- Les migrations SQL s'appliquent **à la main** dans ce projet : rien ne garantit que la base suit le code, et le script fourni n'était ni rejouable ni transactionnel.

## Solution apportée

### 1. `npm run check` au vert
| Échec | Correction | Pourquoi ce choix |
|---|---|---|
| knip backend : `resolveOfferActorType` | Fonction supprimée de `Backend/src/modules/offers/offers.service.ts` | Elle n'était appelée nulle part |
| knip front : `API_URL` / `normalizeApiUrl` | Supprimés de `FrontEnd/src/lib/apiHelper.ts` | Idem |
| lint front : `JitsiEmbed.tsx:37` | `onCloseRef.current = onClose` déplacé dans un `useEffect([onClose])` | React interdit d'écrire une ref pendant le rendu ; l'effet garde le dernier callback sans relancer Jitsi |
| `cross-env: Permission denied` | Scripts `test` et `test:watch` : `jest` direct (cross-env n'y servait à rien). `test:integration` : `node node_modules/cross-env/dist/bin/cross-env.js …` | Ne plus dépendre du bit exécutable, cassé quand le dépôt est copié (cas de cette copie `BEST_VERSION`) |

### 2. Script de migrations rejouable
`erreurs/appliquer-migrations-140-a-144.sql` :
- tout le script est entre `BEGIN;` et `COMMIT;` (tout ou rien) ;
- la contrainte `email_otps_attempts_non_negative` (140) n'est ajoutée que si elle n'existe pas (bloc `DO $$ … $$`), donc le script peut être relancé sans erreur ;
- une requête de vérification finale liste les colonnes attendues absentes : elle doit renvoyer **0 ligne**.

### 3. Contrôle de schéma au démarrage du backend
- Nouveau `Backend/src/services/schema-check.service.ts`, appelé dans `Backend/src/index.ts` au `app.listen` (`void checkDatabaseSchema()`).
- Une liste `EXPECTED_COLUMNS` décrit, par table, les colonnes dont le code dépend : `email_otps.attempts`, `code_salt` (140, 141), `institution_invitations.token_hash`, `expires_at` (144), puis en Vague 1 `profile_export_tokens.include_cv` et `endorsements.email_sent_at` (145).
- Le service fait un `select(colonnes).limit(0)` par table ; sur l'erreur Postgres `42703` (colonne inconnue), il teste chaque colonne pour dire laquelle manque.
- Il **journalise sans jamais bloquer** le démarrage : `[schema-check] Colonnes manquantes en base : …`. Choix délibéré : un backend qui refuse de démarrer serait pire en dev qu'un avertissement clair, et une table inaccessible (réseau, droits) est signalée à part (« Vérification impossible pour : … ») au lieu d'être déclarée manquante.

### 4. Application des migrations
Les migrations **140 à 145** ont été appliquées sur la base de **staging** le 11/12/2026 vers 15h20 (action manuelle). Vérifié : plus aucune colonne manquante.

## Fichiers modifiés
- `Backend/package.json`
- `Backend/src/index.ts`
- `Backend/src/services/schema-check.service.ts` (nouveau)
- `Backend/tests/unit/schema-check.test.ts` (nouveau)
- `Backend/src/modules/offers/offers.service.ts`
- `FrontEnd/src/components/JitsiEmbed.tsx`
- `FrontEnd/src/lib/apiHelper.ts`
- `erreurs/appliquer-migrations-140-a-144.sql`
- `AGENTS.md`, `Backend/AGENTS.md` (documentation)

## Comment vérifier
**Automatique**
- `npm run check` à la racine : doit passer de bout en bout.
- `cd Backend && npx jest tests/unit/schema-check.test.ts` : couvre colonnes présentes, colonne manquante et table non vérifiable.

**Manuel**
1. Démarrer le backend (`cd Backend && npm run dev`) : **aucune** ligne `[schema-check] Colonnes manquantes` ne doit apparaître.
2. Inscription réelle sur `/fr/register` : la demande de code (`POST /auth/register/request-otp`) doit répondre 200 (et non 500 « Failed to create OTP »). En local, `EMAIL_LOG_ONLY=true` : le code apparaît dans les logs du backend.
3. En Owner, `/fr/company/settings/settings` : le lien d'invitation s'affiche (plus de 500 sur `/institution/invitations`) ; envoyer une invitation depuis `/fr/company/settings/hr`.

## Limites et suites
- Le contrôle de schéma ne connaît que les colonnes listées : **ajouter une entrée à `EXPECTED_COLUMNS` à chaque nouvelle migration** dont le code dépend.
- Il ne vérifie ni les fonctions SQL (142, 143), ni les policies RLS.
- Production : appliquer 140 à 145 **avant** d'y déployer le code de Vague 1 (fiche `erreurs/49`).
- Les étapes 2 et 3 du test manuel restent à faire pour passer les fiches 02 et 11 de « Corrigé, à vérifier » à « Corrigé ».
