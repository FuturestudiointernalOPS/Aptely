# FrontEnd/AGENTS.md

Next.js 16 (App Router, `src/app`), React 19, Tailwind 3.4, zod 4, lucide-react, Vitest 1.6 + Testing Library (jsdom).
Pas de bibliothèque d'état (Context React uniquement), pas de lib i18n, pas de `cn()`/clsx.

## Structure
| Chemin | Rôle |
|---|---|
| `src/app/company/**` | Espace Owner/RH (recrutement, employés, réglages, analytics…) |
| `src/app/candidate/**` | Espace candidat (espace personnel) |
| `src/app/admin/**` | Super-admin |
| `src/app/api/backend/[...path]/route.ts` | Proxy BFF vers le Backend (injecte `Bearer hr_access_token`) |
| `src/app/api/auth/*` | Cookies httpOnly `hr_access_token` / `hr_refresh_token` |
| `src/components/` (+ `ui/`) | Composants partagés (PascalCase) : `Button`, `Card`, `StatusBadge`, `ui/Modal`, `ui/Toast`, `ui/EmptyState`, `ui/SlideOverDrawer`… |
| `src/lib/routes.ts` | Registre unique `ROUTES` (pages) et `API` (endpoints, type marqué `ApiPath`) |
| `src/lib/apiHelper.ts` | `apiFetch`, `apiCall`, `apiSend`, `isApiSuccess` |
| `src/lib/api.*.ts` | Fonctions API par domaine. `src/lib/api.ts` réexporte `api.types`, `api.utils`, `api.core`, `api.interviews`, `api.owner` ; `api.waves` s'importe directement (`@/lib/api.waves`) |
| `src/lib/apiServer.ts` | Appels depuis les Server Components |
| `src/lib/auth.tsx`, `src/lib/workspace.tsx` | `useAuth()`, `useWorkspace()` (workspace actif, permissions, modules) |
| `src/lib/companyAccess.ts`, `src/components/RequireCompanyAccess.tsx` | Garde d'accès Owner/RH côté client |
| `src/lib/i18n.ts` + `src/i18n/locales/{fr,en}.json` | i18n maison |
| `middleware.ts` (racine de `FrontEnd/`) | Logique du middleware : redirection de locale + cookie `NEXT_LOCALE`, laisse passer `/api`, puis garde de session (présence des cookies `hr_access_token`/`hr_refresh_token`) sur `/(fr\|en)/(company\|candidate\|admin)` via `src/lib/authGuard.ts`. |
| `src/proxy.ts` | Point d'entrée que Next détecte (à côté de `src/app`) : délègue à `middleware()`. **Ne pas supprimer** (sinon plus aucun middleware). Son `config.matcher` doit rester identique à celui de `middleware.ts` (test `src/proxy.test.ts`). |
| `src/lib/authGuard.ts`, `src/app/company/layout.tsx`, `src/app/admin/layout.tsx` | Règles d'accès pures + écrans « Accès refusé » localisés (`AccessDenied`) |

## Règles clés
- **Appels API** : toujours `apiFetch(API.x, "HR", {...})` ou une fonction de `src/lib/api.*.ts`. Pas de `fetch()` direct vers le backend, jamais d'appel direct à `http://localhost:4000` depuis le navigateur (CORS, erreurs/32). ESLint interdit `mkApiPath` et les templates `${API.x}/…` / `${ROUTES.x}/…` hors `src/lib/api*.ts` ; utiliser les helpers de `routes.ts` / `withParams`.
- **Résultat d'`apiFetch`** : `null` pour toute erreur (4xx/5xx, réseau, 304, 403 « not linked to any institution »), objet truthy `{ isAuthError }` / `{ isPermissionError }` sur 401/403, `{}` sur 204 → tester avec `isApiSuccess(res)`. La réponse est déballée (`data.data`) sauf si `meta`/`pagination` est présent. Pour récupérer le message d'erreur du backend, utiliser `apiSend` (lève une erreur avec le message).
- **Routes** : `ROUTES.*` + `localizePath(path, locale)` pour tout lien, `router.push`, URL copiée. Locales supportées : `fr` (défaut) et `en`.
- **i18n** : `t(locale, "cle.pointee", "Fallback")` avec `const locale = getClientLocale(pathname)` ; ajouter chaque clé dans `fr.json` **et** `en.json`.
- **UI** : suivre `DESIGN.md` (variables `var(--bg-surface)`, `var(--accent)`, `rounded-xl`, pas de couleurs en dur, pas de glassmorphisme/gradient text).
- **Client components** : `"use client"` en tête ; attendre `!loading` du workspace avant les appels dépendants (`active.kind === "institution"`).

## Commandes
```bash
npm run dev            # next dev -p 3000
npm run lint           # eslint (next/core-web-vitals + règles R3)
npm run type-check     # tsc --noEmit
npm run i18n:check     # parité des clés fr/en
npm run dead-code      # knip
npm test               # vitest run
npx vitest run src/lib/api.interviews.test.ts   # un seul fichier
npm run build          # prebuild (i18n:check + knip) puis next build --webpack
```

## Tests
Fichiers `*.test.ts(x)` à côté du code (`src/**/*.test.{ts,tsx}`), globals Vitest activés, setup `src/test/setup.ts` (jest-dom). Mocker `@/lib/api` avec `vi.mock`. Les assertions de texte acceptent souvent FR **ou** EN par regex.

## Pièges
- Restart du dev server après modification de `next.config.mjs` ou `middleware.ts`.
- `next.config.mjs` réécrit aussi `/de` et `/pt`, non supportés par `i18n.ts`.
- Pas de `transition-all` sur des éléments de layout ; `min-w-0` sur les enfants flex (erreurs/16, /33).
- `src/app/company/recruitment/roles/[id]/pipeline.bak/` est une ancienne version (toujours compilée et routable, mais liée nulle part) : ne pas s'en inspirer.
