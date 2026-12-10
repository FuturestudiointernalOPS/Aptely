# AGENTS.md — Aptely

## Produit
Aptely est un SaaS B2B de recrutement « Evidence > Claims » pour PME/scale-ups tech (marché francophone d'abord).
Côté entreprise : fiches de poste + « Role DNA », candidatures, matching IA, entretiens, scorecards, décisions, offres, onboarding, modules RH.
Côté candidat : profil « Talent DNA », Vault de preuves, CV Studio, candidature via lien de partage, réservation d'entretien.
Rôles : Super-admin (`/admin`), Owner et RH (espace entreprise `/company`), Candidat (espace personnel `/candidate`).
Détails produit : [PRODUCT.md](PRODUCT.md). Design system (obligatoire pour toute UI) : [DESIGN.md](DESIGN.md).

## Carte du monorepo
| Chemin | Contenu |
|---|---|
| `FrontEnd/` | Next.js 16 App Router, React 19, Tailwind 3, Vitest — voir [FrontEnd/AGENTS.md](FrontEnd/AGENTS.md) |
| `Backend/` | Express 5 + TypeScript, Supabase (service role), zod, Jest, Sentry — voir [Backend/AGENTS.md](Backend/AGENTS.md) |
| `Backend/supabase/migrations/` | Migrations SQL `NNN_description.sql` (appliquées manuellement) |
| `erreurs/` | Bugs résolus : symptôme → cause → correctif. **Lire l'index `00-LISEZ-MOI-index-des-erreurs.md` avant de corriger un bug.** |
| `reports/`, `Documents/qa*/` | Rapports d'audit / QA (historique, pas de code) |
| `Aptely_Improvement_Opportunities.md` | Backlog priorisé (O-001…O-018) |
| `package.json` (racine) | Orchestration `npm run check` (aucune dépendance). Le script `prepare` pointe `core.hooksPath` vers `.githooks/`, absent de cette copie (il existe dans le repo git `../Aptely` : hook `pre-push` = `check`) |

## Commandes
| But | Commande |
|---|---|
| Dev backend (port 4000) | `cd Backend && npm run dev` |
| Dev frontend (port 3000) | `cd FrontEnd && npm run dev` |
| Vérification complète | `npm run check` (racine) = `check:backend` puis `check:frontend` |
| Backend seul | `npm run check:backend` (lint → type-check → dead-code → test) |
| Frontend seul | `npm run check:frontend` (lint → type-check → i18n:check → dead-code → test) |
| Lint / types / tests (dans le dossier) | `npm run lint`, `npm run type-check`, `npm test` |
| i18n (front) | `npm --prefix FrontEnd run i18n:check` |
| Code mort (knip) | `npm run dead-code` dans chaque dossier |

Les étapes sont chaînées par `&&` : la première erreur arrête tout. Aucune commande ne lance `next build` ; le faire à la main si on touche `next.config.mjs`, au routing ou aux server components (`npm --prefix FrontEnd run build`).

## Workflow attendu
1. Lire le `AGENTS.md` du dossier concerné et les règles `.cursor/rules/` qui s'appliquent.
2. Chercher dans `erreurs/` si le symptôme est déjà documenté.
3. Après **toute** modification, lancer les vérifications pertinentes (au minimum lint + type-check + tests du dossier modifié ; `i18n:check` si un JSON de locale ou une chaîne UI a changé). Ne pas déclarer la tâche terminée si elles échouent.
4. Ne jamais lire, afficher ou committer `Backend/.env`, `FrontEnd/.env.local` ni aucun secret.
5. Pas de commit/push sans accord explicite de l'utilisateur.

## Conventions transverses
- TypeScript strict des deux côtés, alias `@/*` → `src/*`.
- Commits conventionnels : `fix(scope): …`, `feat(scope): …` (scopes fréquents : access, dashboard, interviews, apply, roles, i18n).
- Modifications de base de données **additives uniquement** (pas de DROP de colonnes/tables existantes).
- Commentaires uniquement pour le « pourquoi » non évident.

## Pièges connus (détails dans `erreurs/`)
- **Migrations présentes dans le repo mais absentes de la base** → erreurs 500 « column … schema cache » (erreurs/02, /11). Les migrations 140–144 n'étaient pas appliquées sur staging.
- **Préfixe de locale oublié** dans `router.push`, `href`, liens copiés/emails → toujours `localizePath(path, locale)`. `revalidatePath` : revalider le chemin nu + `/fr/…` + `/en/…` (voir `FrontEnd/src/app/company/recruitment/roles/actions.ts`).
- **Enums/statuts affichés bruts, dates sans locale** → mapper via `t()`, `toLocaleDateString(locale === "fr" ? "fr-FR" : "en-US")`.
- **`apiFetch` renvoie un objet truthy sur 401/403** → tester avec `isApiSuccess(res)`, jamais `!!res`.
- **Effets lancés trop tôt / deux fois** → attendre le chargement du workspace, garde par `useRef`.
- **Jointures Supabase** : utiliser `interview_participants` (pas `interviewers`), `.order().limit(1)` avant `.maybeSingle()`, le titre d'un poste est dans `role_dna.full_form_json`.
- **Deux fichiers « proxy » coexistent** : `FrontEnd/middleware.ts` (redirection de locale, cookie `NEXT_LOCALE`) est celui qui s'exécute (vérifié le 10/12/2026 : `/company/dashboard` → 307 `/fr/company/dashboard`, `/fr/test.php` → 404) ; `FrontEnd/src/proxy.ts` (garde auth, filtrage de chemins) **ne s'exécute pas**. Il n'y a donc aucune garde d'authentification côté serveur Next : les pages `/company`, `/candidate`, `/admin` répondent 200 sans cookie, seuls le backend et les gardes client protègent. Ne pas se fier à `.next/dev/server/middleware.js`, qui peut être un reste d'une ancienne compilation.
- **Env local** : `cross-env: Permission denied` → `chmod +x Backend/node_modules/cross-env/dist/bin/cross-env.js` (ou `npm ci`) ; « Another next dev server » → `pkill -f next` ; le sandbox peut bloquer le réseau vers Supabase.
- **`069_drop_profiles_role.sql` est marquée DEFERRED** : ne jamais l'appliquer.
