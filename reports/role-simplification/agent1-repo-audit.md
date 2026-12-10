# Agent 1 — Repo State Audit (Piste A) — 2026-12-03

Read-only audit. No app code, schema, git state, or DB was modified. `069_drop_profiles_role` not touched.

## 1. Git state

| Item | Value |
|---|---|
| Branch | `dev` (tracking `origin/dev`, in sync — no ahead/behind) |
| HEAD | `89eb9af` Merge pull request #9 from FuturestudiointernalOPS/qa/demo-accounts-smoke-test |
| Other branches | `main` (ec689aa), `qa/demo-accounts-smoke-test` (89eb9af, ahead 1 of its origin) |
| Staged files | none (all changes unstaged / untracked) |
| Last 5 | 89eb9af Merge PR #9 · ea25255 docs(qa) batch-5 fix log · eba4f87 chore(frontend) dev OOM · ec47f0b fix(frontend) nav/vault/admin/messages · e58a941 fix(admin,applications) SA job titles |

Totals: 26 modified tracked files (+869 / −322), 25 untracked entries.

## 2. File classification

### 2a. Piste A files (stage these)

| File | Piste A content |
|---|---|
| `Backend/src/middleware/permissions.middleware.ts` | `ROLE_RANK` exported, `effectiveRoleKey`, `permissionLookupKey`, `computeEffectivePermissions`, `memberHasPermission`, `loadEffectivePermissions`, `SPECIALIZATION_TO_PERSONA`, `resolvePersona`, `InstitutionPersona`; `checkPermission` refactored onto shared resolver |
| `Backend/src/modules/institution/institution.service.ts` | `hashInviteToken`, `INVITE_TTL_DAYS`, `inviteExpiresAt`, `inviteTokenPersistFields`, `findActiveInvitationByToken`; `checkPermission` now a thin wrapper over `loadEffectivePermissions` |
| `Backend/src/modules/institution/institution.router.ts` | `GET /me/profile` -> `getMyProfile`; `GET /members` gate -> `authGuard + requirePermission("members.view")`; `/join-requests` and `GET /invitations` -> `requirePermission("members.invite")` |
| `Backend/src/modules/institution/institution.controller.ts` | `getMyProfile` (uses `resolvePersona`), `getMyPermissions` refactor, invite create/regenerate use `inviteTokenPersistFields`, join/getInviteInfo use `findActiveInvitationByToken`, list invites no longer returns plaintext token and adds `expiresAt` — **MIXED FILE, see 2b note** |
| `Backend/supabase/migrations/144_invitation_token_hash_expires.sql` (untracked) | adds `token_hash`, `expires_at`, backfill, unique/expiry indexes |
| `Backend/tests/unit/rbac-permissions.test.ts` (untracked) | covers `resolvePersona`, `SPECIALIZATION_TO_PERSONA`, effective permissions |
| `Backend/tests/unit/invite-token.test.ts` (untracked) | covers `hashInviteToken`, `inviteTokenPersistFields` |
| `FrontEnd/src/app/company/settings/hr/page.tsx` | adapts to invite list no longer returning plaintext token (regenerate fallback). Piste A-coupled (invite hashing). `institutionInviteRegenerateApi` already exists at HEAD (`FrontEnd/src/lib/routes.ts:303`) |
| `FrontEnd/src/app/company/settings/settings/page.tsx` | same invite-list contract change |

**Required cross-file dependency (important for Agent 2):**
`institution.controller.ts` imports `esc` from `@/services/email.service`. At HEAD, `esc` is **not exported** (`function esc` is private). The export comes from the working-tree change to `Backend/src/services/email.service.ts`. If `institution.controller.ts` is staged without `email.service.ts`, the committed tree will **not type-check**. Options: stage `email.service.ts` too (it is otherwise an "other" security change, XSS-escaping), or use `git add -p` to stage only the minimal `export function esc` hunk. `institution.controller.ts` imports are otherwise satisfied by HEAD + the Piste A files (`sendEmailDirect` already exported at HEAD).

### 2b. Other uncommitted modified files (do NOT stage with Piste A)

Security-hardening / unrelated batch:

| File | Change |
|---|---|
| `Backend/src/app.ts` | strict helmet CSP; Swagger/OpenAPI disabled in production |
| `Backend/src/config/env.ts` | FATAL if `WEBHOOK_SECRET_KEY` missing in production |
| `Backend/src/middleware/auth.middleware.ts` | ignore `user_metadata` for super-admin; `requireSuperAdmin` now async live check |
| `Backend/src/modules/webhooks/webhooks.service.ts` | refuse plaintext webhook secret in production |
| `Backend/src/services/storage.service.ts` | `assertUploadAllowed` (size/MIME/extension) on `uploadFile` |
| `Backend/src/services/email.service.ts` | HTML escaping (`esc` now exported + `'` escaped), `safeHttpUrl`, `replaceTags` escaping, wave-invite email escaping (**but its `export esc` is needed by institution.controller — see dependency note**) |
| `Backend/src/modules/applications/applications.controller.ts` | removes cross-institution membership fallback (IDOR fix) |
| `Backend/src/modules/applications/applications.router.ts` | multer limits + MIME allow-list |
| `Backend/src/modules/individuals/individuals.controller.ts` | 7-day export-token TTL + 410 on expiry, 1h CV signed URL, `getCandidateProfileForHR` workspace scoping |
| `Backend/src/modules/individuals/individuals.router.ts` | multer limits + CV MIME allow-list |
| `Backend/src/modules/leave/leave.controller.ts` | `getLeaveBalance` self-or-`employees.view` |
| `Backend/src/modules/messages/messages.controller.ts` | thread access requires `applications.view` |
| `Backend/src/modules/offers/offers.controller.ts` | uses `access.actorType`; no `signature_token` in idempotent chain response |
| `Backend/src/modules/offers/offers.router.ts` | `resolve-signers` requires `offers.manage` |
| `Backend/src/modules/offers/offers.service.ts` | HR path requires `offers.manage`; returns `actorType` |
| `Backend/src/modules/onboarding/onboarding.controller.ts` | HR access requires `onboarding.manage` |
| `Backend/src/modules/roles/roles.public.controller.ts` | minimal public DTO, ACTIVE-only |
| `Backend/src/modules/roles/roles.router.ts` | `roles.update` gates on PATCH/dna/status/evaluate |
| `Backend/scripts/ensure-demo-superadmin.cjs` | demo password from env instead of hardcoded |
| `FrontEnd/src/app/api/analyze/route.ts` | auth-session check + per-IP rate limit |

> Note: the 2a/2b split for `institution.controller.ts` is mixed at hunk level. Non-invite/non-persona hunks present in it:
> (1) an approval email sent from `handleJoinRequest` (ACCEPT) — unrelated feature;
> (2) a `joinInstitution` comment/removal of a "already member of another institution" guard (multi-institution behaviour);
> (3) `esc()` use in invite email HTML (security escaping; ties to the `esc` export above).
> If Agent 2 wants a strictly pure Piste A commit, use `git add -p` on this file; otherwise stage the whole file and accept these small extras.

### 2c. Untracked artifacts (do NOT stage with Piste A code)

- Root docs/PDFs: `APTELY_Partie_2_Talent_Securite.pdf`, `Aptely_Improvement_Opportunities.md`, `Aptely_Improvement_Opportunities_EN.pdf`, `Aptely_Role_Simplification_Decision_Brief.pdf`, `Aptely_Role_Simplification_Decision_Brief_EN.pdf`, `Aptely_Role_Simplification_Task_Dispatch.pdf`, `Aptely_Role_Simplification_Technical_Investigation.pdf`
- `scripts/` (3 python generators: `generate_improvement_opportunities_en_pdf.py`, `generate_role_simplification_brief.py`, `generate_role_simplification_dispatch.py`)
- `Documents/Aptely — Rapport de correctifs.pdf`
- `Documents/qa-partie2/` (`APTELY_Partie2_E2E_Talent_Securite_REPORT.pdf`, `generate-report-pdf.cjs`, `run-gap-tests.cjs`, `screenshots/`)
- `Documents/qa/` (4 PDFs: `Aptely_Changes_Applied_EN`, `Aptely_Full_Report_EN`, `Aptely_Rapport_Complet_FR`, `Aptely_SuperAdmin_Bugs_Fixes`; 4 generators: `generate-changes-en.cjs`, `generate-pdfs.cjs`, `generate-superadmin-bugs.cjs`, `generate-unified-report.cjs`; `unified-report-data.cjs`)
- `reports/` (this report; created by Agent 1)

## 3. Marker verification

| Marker | Present? | Where |
|---|---|---|
| `resolvePersona` | YES (uncommitted) | `permissions.middleware.ts:208`; used in `institution.controller.ts` (`getMyProfile`, line ~1979); tested in `rbac-permissions.test.ts` |
| `SPECIALIZATION_TO_PERSONA` | YES (uncommitted) | `permissions.middleware.ts:169`; tested |
| `getMyProfile` (institution) | YES (uncommitted) | `institution.controller.ts:1942`; route `router.get("/me/profile", authGuard, getMyProfile)` at `institution.router.ts:106`. (A pre-existing unrelated `[getMyProfile]` log string exists in `individuals.controller.ts` — not this) |
| `hashInviteToken` | YES (uncommitted) | `institution.service.ts:31`; tested in `invite-token.test.ts` |
| `144_invitation_token_hash_expires.sql` | YES (untracked) | `Backend/supabase/migrations/144_...sql` |
| `rbac-permissions.test.ts` | YES (untracked) | `Backend/tests/unit/` |
| `invite-token.test.ts` | YES (untracked) | `Backend/tests/unit/` |
| `/institution/members` gate | YES (uncommitted) | `institution.router.ts:210`: `authGuard, requirePermission("members.view")` (was `...hrGuard`) |
| Piste A committed at HEAD? | NO | all markers are working-tree only |

## 4. Verification commands & results

Run from `/home/joakh/Documents/FUTURE_STUDIO/Aptely`, working tree as-is.

| # | Command | Result |
|---|---|---|
| 1 | `npm --prefix Backend run type-check` (`tsc --noEmit`) | **PASS** — exit 0, no TS errors |
| 2 | `npm --prefix Backend run lint` | **PASS** — exit 0; `169 problems (0 errors, 169 warnings)` (`no-explicit-any` etc.; 3 auto-fixable unused-disable warnings). No errors. |
| 3 | `npm --prefix Backend test` | **ENV FAILURE (not code)** — exit 127: `sh: 1: cross-env: Permission denied`. `node_modules/cross-env/dist/bin/cross-env.js` has mode `-rw-rw-r--` (not executable) in this checkout. Pre-existing environment issue, unrelated to any diff. |
| 3b | Workaround (equivalent to the npm script): `cd Backend && PATH="$PWD/node_modules/.bin:$PATH" node node_modules/cross-env/dist/bin/cross-env.js jest --forceExit --runInBand` | **PASS** — `Test Suites: 4 passed, 4 total; Tests: 56 passed, 56 total` (suites: `helpers`, `invite-token`, `jwt-es256`, `rbac-permissions`; exit 0). A run without `--runInBand` hit a sandbox-only `kill EACCES` from jest-worker (sandbox artifact, not a test failure). |
| 4 | `npm --prefix FrontEnd run type-check` (`tsc --noEmit`) | **PASS** — exit 0, no errors |
| 5 | `npm --prefix FrontEnd test` (`vitest run`) | **PASS** — `Test Files 6 passed (6); Tests 23 passed (23)`, exit 0 |

### Failure attribution
- The only failure (`npm --prefix Backend test`, exit 127) is a **pre-existing environment issue** (non-executable `cross-env` bin in `node_modules`), not caused by Piste A or any other uncommitted change. Fix without touching code: `chmod +x Backend/node_modules/cross-env/dist/bin/cross-env.js` (not done — read-only audit), or reinstall `node_modules`.
- With that bypassed, Backend tests (including both new Piste A suites) pass 56/56.
- Lint: 0 errors; the warnings are dominated by pre-existing `any` usage, spread across files both in and outside Piste A.

## 5. Gate verdict

**PASS** — Gate rule: "If Backend type-check or tests fail because of Piste A changes, stop and report. Otherwise continue."
- Backend type-check: PASS (exit 0).
- Backend tests: 56/56 pass (4/4 suites) once the `cross-env` permissions issue is bypassed; the literal `npm test` failure is an environment permission problem, not caused by Piste A.
- Lint 0 errors; FrontEnd type-check and tests all pass.

### Caveats for Agent 2
1. `institution.controller.ts` (Piste A) depends on `export function esc` in `email.service.ts` (not exported at HEAD). Stage the `esc` export hunk (or the whole `email.service.ts`) with it, or the Piste A commit alone will not compile.
2. `institution.controller.ts` is a mixed file (approval-email-on-accept, multi-institution join guard removal, `esc` escaping in invite email) — decide whole-file vs `git add -p`.
3. Migration 144 is not applied by this audit; application code falls back to plaintext `token` lookup for pre-migration rows, but `token_hash`/`expires_at` columns are selected/inserted, so the migration must be applied before deploying Piste A code.
4. Do not stage any untracked PDFs/scripts/`Documents/` artifacts or `reports/`.
