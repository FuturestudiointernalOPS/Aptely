# Backend/AGENTS.md

Express 5 + TypeScript (strict), zod 4, `@supabase/supabase-js` (clé service role), Sentry 10, Resend (emails), Gemini (IA), Jest 30 + ts-jest. Port 4000 (`PORT`). Pas de paiement.

## Structure
| Chemin | Rôle |
|---|---|
| `src/index.ts` | Démarrage : `app.listen`, jobs `setInterval` (offres expirées, entretiens, file d'emails) |
| `src/app.ts` | Ordre des middlewares (helmet → cors → json → morgan → rate limit), montage des routers, Swagger (hors prod), `notFound` → Sentry → `errorHandler` |
| `src/config/env.ts` | Schéma zod des variables d'env (charge `.env` via dotenv ; le process s'arrête si une variable requise manque ; sous `NODE_ENV=test`, des valeurs factices comblent les manquantes) |
| `src/config/supabase.ts` | `supabaseAdmin` (service role, contourne la RLS), `createUserClient`, `createAuthenticatedClient` |
| `src/middleware/` | `auth` (`authGuard`, `requireSuperAdmin`, `requirePersonalWorkspace`), `permissions` (RBAC), `validate`, `error` (`AppError`), `rateLimiter`, `webhook`, `audit` |
| `src/modules/<domaine>/` | `<d>.router.ts`, `<d>.controller.ts`, `<d>.schema.ts`, parfois `<d>.service.ts` (28 modules, montés dans `app.ts`) |
| `src/services/` | `email.service.ts`, `gemini.service.ts`, `storage.service.ts` |
| `src/utils/helpers.ts` | `asyncHandler`, `paginate`, `generateShareLink` |
| `supabase/migrations/` | Migrations SQL (voir `.cursor/rules/supabase-migrations.mdc`) |
| `tests/unit/` | Tests Jest (seuls les `tests/unit/**/*.test.ts` tournent par défaut) |

## Auth et rôles
- `authGuard` vérifie le JWT Supabase (HS256 local, puis repli sur `auth.getUser`) et remplit `req.user` (`id`, `institutionId`, `activeInstitutionId`…). L'en-tête `X-Workspace-Id` désigne l'institution active si l'utilisateur en est membre actif ; `individual`/`personal`/`null`/vide = aucune institution demandée (`authGuard` retombe alors sur l'institution du JWT, tandis que `isPersonalWorkspaceRequest` le traite comme espace personnel). Le frontend envoie toujours l'en-tête (`individual` côté candidat). `req.workspace` est typé mais jamais assigné.
- RBAC centralisé dans `src/middleware/permissions.middleware.ts` : `normalizeRole()` ramène tout à `OWNER` | `ADMIN` | `HR_LEAD` (anciens rôles → `HR_LEAD`) et laisse passer les états `PENDING` / `SUSPENDED` (aucun droit). Owner/Admin ont toutes les permissions ; HR a `DEFAULT_PERMISSIONS.HR_LEAD` ou les surcharges en base (`institution_role_permissions`).
- Super-admin : table `super_admins` + `requireSuperAdmin`. Candidat : `requirePersonalWorkspace` / `requirePermissionOrPersonalWorkspace`.
- **La RLS ne protège pas l'API** (tout passe par `supabaseAdmin`) : chaque requête doit filtrer par `institution_id` (`resolveInstitutionId(req)` de `@/modules/institution/institution.service`, ou `req.user.institutionId` — forme la plus répandue) ou par l'utilisateur.

## Commandes
```bash
npm run dev                 # nodemon + ts-node (watch src et .env)
npm run lint                # eslint (config effective : eslint.config.mjs ; .eslintrc.json est ignoré par ESLint 10)
npm run type-check          # tsc --noEmit
npm run dead-code           # knip
npm test                    # jest --forceExit (tests/unit)
npx jest tests/unit/rbac-permissions.test.ts   # un seul fichier
npx jest -t "normalizeRole"                    # par nom de test
npm run test:integration    # RUN_INTEGRATION_TESTS=true (aucun test d'intégration n'existe aujourd'hui)
npm run build               # prebuild (type-check + knip) → tsc → tsc-alias → copie openapi.yaml
```
`test:integration` appelle `cross-env` via `node` pour ne pas dépendre du bit d'exécution de `node_modules/.bin` (cassé quand le dossier est copié).

## Variables d'environnement (noms seulement, voir `src/config/env.ts`)
Requises : `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `CRON_SECRET` (≥ 16 caractères).
Optionnelles (avec défaut) : `PORT`, `NODE_ENV`, `SENTRY_DSN`, `FRONTEND_URL`, `SHARE_LINK_BASE_URL`, `EMAIL_LOG_ONLY` (mettre `true` en local), `RESEND_FROM_EMAIL`, `RESEND_FROM_NAME`, `CALENDLY_LINK`, `WEBHOOK_SECRET_KEY` (requise en prod), `GEMINI_MODEL`, `RATE_LIMIT_*`, `AUTH_RATE_LIMIT_*`, `MATCH_RATE_LIMIT_*`, `BODY_LIMIT`.

## Pièges
- Réponses non uniformes (`{ data }`, `{ data, meta }`, `{ message }`…) : vérifier ce que le frontend consomme avant de changer une forme de réponse.
- `validateQuery` écrit dans `res.locals.query` (Express 5 : `req.query` est en lecture seule).
- Les clés de formulaire public ne doivent jamais être étalées directement dans un upsert : mapper explicitement vers les colonnes réelles (erreurs/30).
- Envoyer les notifications **après** avoir répondu au client quand elles sont lentes (erreurs/30).
- Fichiers très gros : `modules/interviews/interviews.service.ts` (~3900 lignes), `modules/institution/institution.controller.ts` (~2300) — lire la zone ciblée, pas tout le fichier.
- Logs : `console.*` + morgan (pas de logger central ; pino seulement dans cv-studio).
