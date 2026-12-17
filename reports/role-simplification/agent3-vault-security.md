# Agent 3 — Vault Storage Security Investigation (P0)

**Date:** 2026-12-03  
**Branch inspected:** `feat/role-rbac-profile-piste-a` (`f8482e5`) — **read-only investigation; no branches created, no migrations written, no code modified.**  
**Gate Verdict:** `GATE_STOP`

---

## 1. Executive Summary & Gate Decision

Switching `vault-proofs` from public to private (`public = false`) and replacing `getPublicUrl` with `createSignedUrl` in `uploadVaultFile` alone **will break active user flows**:

1. **Full URL persisted at upload time, read back verbatim without re-signing:**
   - `POST /vault/me/proofs/upload` (`Backend/src/modules/vault/vault.controller.ts:50-78`) uploads to `${individualId}/${randomUUID()}${ext}`, calls `getPublicUrl(storagePath)`, and returns `{ data: { url } }` — discarding `storagePath`.
   - `FrontEnd/src/app/candidate/vault/page.tsx:187-232` sends that URL as `file_url` to `POST /vault/me/proofs`.
   - `addSkillProof` (`vault.controller.ts:100-125`) stores `file_url` directly into `skill_proofs.file_url` (`TEXT`). The `skill_proofs` table (`052_skill_vault.sql:12-26`) has **no `storage_path` column**.
2. **Candidate Vault breaks after 1 hour (and legacy proofs break immediately):**
   - `GET /vault/me/proofs` (`listSkillProofs`, `vault.controller.ts:83-96`) returns `skill_proofs.*` verbatim without re-signing.
   - `FrontEnd/src/app/candidate/vault/page.tsx:620-627` renders `<a href={proof.link_url ?? proof.file_url}>` directly.
   - Making `vault-proofs` private immediately breaks all existing rows storing `/object/public/vault-proofs/...`, and any new upload storing a 3600s signed URL expires after 1 hour, locking candidates out of their own uploaded file proofs.
3. **Public Profile API returns raw `file_url` without re-signing:**
   - `GET /individuals/public/profile/:token` (`Backend/src/modules/individuals/individuals.controller.ts:424,464`) selects and returns `skill_proofs.file_url` verbatim, whereas `cv_url` in the same handler (`lines 443-458`) re-signs `identity.links.cv_path` on every read.
   - (Note: `FrontEnd/src/app/public/profile/[token]/page.tsx:209-214` currently only renders `p.link_url` and shows a `"File"` badge without a clickable link for `FILE` proofs, even though `candidate/export/page.tsx:219` advertises file proofs and the backend returns `file_url`.)
4. **Pre-existing storage RLS folder mismatch in `054_vault_storage_bucket.sql`:**
   - `uploadVaultFile` writes to `${individualId}/${randomUUID()}${ext}`, where `individualId` is `individual_profiles.id`, NOT `auth.uid()` (`profiles.id`).
   - `054_vault_storage_bucket.sql:39-44` defines `vault_proofs_owner_delete` using `auth.uid()::text = (storage.foldername(name))[1]`, which never matches `individual_profiles.id`. Any tightened RLS policy in a future migration must join `individual_profiles` (`EXISTS (SELECT 1 FROM individual_profiles ip WHERE ip.id::text = (storage.foldername(name))[1] AND ip.profile_id = auth.uid())`), matching `052_skill_vault.sql`.

Per the Gate rule (*"If the list of consumers in step 2 shows a flow that would break, stop and ask me before changing the code"*), implementation is **halted at `GATE_STOP`** pending your architectural decision.

---

## 2. Complete Producer & Consumer Map

### 2.1 Producers (writes to `vault-proofs` / `skill_proofs`)

| Component | Location | Behavior | Persists to DB |
|---|---|---|---|
| Upload endpoint | `Backend/src/modules/vault/vault.controller.ts:50-78` (`POST /vault/me/proofs/upload`) | Validates MIME (`PDF`, `JPEG`, `PNG`, `GIF`, `WebP`) & size (10 MB), uploads to `${individualId}/${randomUUID()}${ext}` in `vault-proofs`, calls `.getPublicUrl(storagePath)` | Does not write DB; returns `{ data: { url } }` (drops `storagePath`) |
| Proof creation endpoint | `Backend/src/modules/vault/vault.controller.ts:100-125` (`POST /vault/me/proofs`), `vault.schema.ts:3-18` | Validates `file_url` as a URL (`z.string().url()`) when `proof_type === "FILE"` | Inserts `file_url` (`TEXT`) into `skill_proofs` (`052_skill_vault.sql:12-26`) |
| Vault upload UI | `FrontEnd/src/app/candidate/vault/page.tsx:187-232` | Uploads file via `POST /vault/me/proofs/upload`, takes `uploadRes.url`, immediately submits it as `file_url` to `POST /vault/me/proofs` | Triggers `skill_proofs` insert via API |
| Storage service config | `Backend/src/services/storage.service.ts:20` | Lists `"vault-proofs"` in `PUBLIC_BUCKETS`; note `"vault-proofs"` is absent from `STORAGE_BUCKETS` and `STORAGE_CONFIG`, and `vault.controller.ts` does not call `uploadFile()` | N/A |
| Bucket migration | `Backend/supabase/migrations/054_vault_storage_bucket.sql` | Creates `vault-proofs` with `public = true`, permissive `vault_proofs_upload` (`auth.role() = 'authenticated'`), `vault_proofs_public_read`, and mismatched `vault_proofs_owner_delete` (`auth.uid()`) | Storage schema & policies |

### 2.2 Consumers (Backend & FrontEnd)

| Consumer / Flow | Backend Location | FrontEnd Location | What it reads & how | Breaks if `getPublicUrl` -> `createSignedUrl(3600)` + private bucket? |
|---|---|---|---|---|
| **Candidate Vault — Proof list** | `vault.controller.ts:83-96` (`GET /vault/me/proofs`) | `FrontEnd/src/app/candidate/vault/page.tsx:149,620-627` | Reads `skill_proofs.*` verbatim; UI renders `<a href={proof.link_url ?? proof.file_url}>` | **YES (BREAKS)** — Existing public URLs fail immediately; new 1h signed URLs expire after 1 hour; no re-signing on read |
| **Candidate Vault — Proof delete** | `vault.controller.ts:129-143` (`DELETE /vault/me/proofs/:id`) | `FrontEnd/src/app/candidate/vault/page.tsx:256-259` | Deletes `skill_proofs` row only (never removes object from `vault-proofs` storage) | No immediate crash, but leaves orphaned files in storage |
| **Public / Shared Capability Record** | `individuals.controller.ts:406-470` (`GET /individuals/public/profile/:token`) | `FrontEnd/src/app/public/profile/[token]/page.tsx:50,75,192-218` | Backend selects & returns `skill_proofs.file_url` verbatim (`line 424`) without re-signing (unlike `cv_url` at `lines 443-458`). FrontEnd UI currently renders `link_url` only and omits `file_url` | **YES (API BREAKS)** — API returns dead public URLs or expired signed URLs after 1h; `candidate/export/page.tsx:219` also advertises shared file proofs |
| **Candidate Export page** | `individuals.controller.ts:381-402` (`POST /individuals/me/export`) | `FrontEnd/src/app/candidate/export/page.tsx:43,219` | Generates `/public/profile/${token}` URL; advertises `"Verified skill proofs (portfolio links, files)"` | Indirectly impacted via Public Capability Record |
| **Candidate Profile** | `individuals.controller.ts:35-77` (`GET /individuals/me`), `vault.controller.ts:208-296` (`GET /vault/me/score`) | `FrontEnd/src/app/candidate/profile/page.tsx:246,272` | Reads `vault/me/score` (counts only) and CV from `DOCUMENTS` (`application-documents`), NOT `vault-proofs` | **NO** — Does not touch `vault-proofs` or `file_url` |
| **Candidate Dashboard** | `vault.controller.ts:208-296` (`GET /vault/me/score`) | `FrontEnd/src/app/candidate/dashboard/page.tsx:85` | Reads completeness `score` and `nudges` only | **NO** — Does not touch `vault-proofs` or `file_url` |
| **Work Evidence Log** | `vault.controller.ts:147-204` (`GET/POST/DELETE /vault/me/evidence`), `052_skill_vault.sql:58-69` | `FrontEnd/src/components/Vault/EvidenceLog.tsx` | Stores text fields (`title`, `problem`, `tools`, `result`, `impact_score`) + optional `skill_proof_id`; no file URL column | **NO** — Does not store or read file URLs |
| **Endorsements (Request, List, Public Token Page & Email)** | `vault.controller.ts:300-502`, `053_endorsements.sql` | `FrontEnd/src/app/candidate/endorse/[token]/page.tsx` | Email links to `/candidate/endorse/${token}` (7-day DB token); `GET/POST /vault/endorse/:token` returns/updates rating/comment/dimension only | **NO** — No `vault-proofs` URLs are included in emails or endorsement endpoints |
| **Vault References** | `vault.controller.ts:506-562`, `085_vault_references.sql` | `FrontEnd/src/app/candidate/vault/page.tsx:158,935-1075` | Contact metadata only (`name`, `email`, `company`, `relationship`, `notes`) | **NO** — No file URLs |
| **AI Prep Brief** | `Backend/src/modules/prep/prep.controller.ts:98-99` | `FrontEnd/src/app/candidate/prep/` | Queries `skill_proofs (skill_name, proof_type, title, description)` and `work_evidence` | **NO** — Does not select `file_url` or fetch storage files |
| **HR — Candidate Profile endpoint** | `individuals.controller.ts:475-532` (`GET /individuals/:userId/profile`) | `FrontEnd/src/lib/api.core.ts:713` (`getCandidateProfile`, imported but unused in `applications/[id]/candidate/page.tsx`) | Queries `individual_profiles` + `profiles` only; does NOT query `skill_proofs` or `work_evidence` | **NO** — Does not touch `skill_proofs` or `vault-proofs` |
| **HR — Application Detail & Documents** | `applications.controller.ts:105-202,365-406`, `matching.service.ts:475-492` | `FrontEnd/src/components/ApplicationPanel.tsx`, `CandidateApplicationModal.tsx`, `applications/[id]/candidate/page.tsx` | `application_documents` uses `application-documents` bucket (`storage_path` re-signed 3600s on read); `proofDocument` in `dna_snapshot` is an unused empty string on `apply/[shareLink]` | **NO** — Separate bucket (`application-documents`); never reads `vault-proofs` or `skill_proofs` |
| **Public Apply (`/apply/[shareLink]`)** | `applications.public.controller.ts:77-354` | `FrontEnd/src/app/apply/[shareLink]/page.tsx:79,83,87,191-225` | Uploads CV and extra docs to `application-documents`; initializes `proofDocument: ""` in state without upload UI | **NO** — Does not touch `vault-proofs` |

*(Secondary observation outside `vault-proofs`: `applications.public.controller.ts:185,237` writes a 1h signed URL into `talent_dna.talent_identity.links.cv` without `cv_path`, whereas `individuals.controller.ts:112` writes `cv_path` + `cv`. Flagged for awareness only; out of scope for `vault-proofs`.)*

---

## 3. Why Simple `getPublicUrl` -> `createSignedUrl` Fails the Gate

1. **Schema & API contract mismatch:** `skill_proofs` only has `file_url TEXT` (validated as URL by `addSkillProofSchema`), not a `storage_path` column.
2. **1-hour TTL breaks candidate self-access:** Candidates revisit `/candidate/vault` days/weeks/months after uploading a certificate or PDF proof. Storing a 3600s signed URL in `skill_proofs.file_url` causes all `FILE` proofs in `/candidate/vault` to fail after 1 hour.
3. **Public bucket flip breaks all historical proofs:** Flipping `vault-proofs.public = false` breaks every pre-existing `skill_proofs` row whose `file_url` points to `/storage/v1/object/public/vault-proofs/...`.
4. **Public capability record API (`GET /individuals/public/profile/:token`) exposes `file_url` un-re-signed:** Any viewer loading a shared profile (valid 7 days per unstaged `individuals.controller.ts`, or non-expiring per migration `134`) receives a dead/expired `file_url` unless re-signed on read.

---

## 4. Proposed Options & Questions Before Implementing

Please choose how you want Agent 3 to proceed:

### Option A (Recommended — Matches `application_documents` & `individuals.controller.ts` CV pattern)
1. **Migration (`145_vault_proofs_private.sql`):**
   - Set `storage.buckets.public = false` for `vault-proofs`.
   - Fix storage RLS policies on `storage.objects`: replace `vault_proofs_public_read` with owner-scoped SELECT, tighten `vault_proofs_upload` INSERT, and fix `vault_proofs_owner_delete` to check `individual_profiles` ownership (`EXISTS (SELECT 1 FROM individual_profiles ip WHERE ip.id::text = (storage.foldername(name))[1] AND ip.profile_id = auth.uid())`).
   - Add `storage_path TEXT` to `skill_proofs` (and backfill `storage_path` from existing `file_url` rows matching `.../vault-proofs/<path>` via SQL `regexp_replace` / `split_part`, plus relax `skill_proofs_url_check` or keep `file_url` nullable / optional when `storage_path` is set).
2. **Backend (`vault.controller.ts`, `vault.schema.ts`, `individuals.controller.ts`, `storage.service.ts`):**
   - `uploadVaultFile`: return `{ data: { storagePath, url: signedUrl } }` (3600s signed URL for immediate preview).
   - `addSkillProof`: accept `storage_path` (or derive/validate `storage_path` safely inside `${individualId}/...` to prevent path-spoofing IDOR!) and store `storage_path` in `skill_proofs` (optionally also storing/omitting `file_url` or keeping backward compatibility).
   - `listSkillProofs` (`GET /vault/me/proofs`) and `getPublicProfile` (`GET /individuals/public/profile/:token`): re-sign `storage_path` on read via `createSignedUrl(storagePath, 3600)` (including legacy rows where path can be parsed from old `file_url`), returning fresh `file_url` every time the candidate or public viewer loads the page.
   - `deleteSkillProof`: optionally also remove `storage_path` from `vault-proofs` bucket on delete.
   - Remove `"vault-proofs"` from `PUBLIC_BUCKETS` in `storage.service.ts`.
3. **FrontEnd (if Option A is chosen):**
   - `FrontEnd/src/app/candidate/vault/page.tsx`: pass `storage_path` (from `uploadRes.storagePath`) when calling `POST /vault/me/proofs`.
   - Optional: decide whether `FrontEnd/src/app/public/profile/[token]/page.tsx` should also render the re-signed `p.file_url` link for `FILE` proofs (since `candidate/export/page.tsx` advertises it).

### Option B (Backend Authenticated/Token Proxy Endpoint — No FrontEnd Upload Flow Change)
- Keep `storagePath` inside a backend proxy URL stored in `file_url` (or extract path in `GET /vault/me/proofs` & `GET /individuals/public/profile/:token`), e.g. `GET /vault/proofs/:id/file` (authenticated owner check) + `GET /individuals/public/profile/:token/proofs/:id/file` (public export token check), streaming or 302-redirecting to a fresh short-lived `createSignedUrl(storagePath, 60)`.
- Downside: requires `<img>`/`<a>` requests to send auth headers (which direct `<a href>` downloads do **not** send unless using a signed URL or fetch+blob, so `GET /vault/me/proofs` re-signing into short-lived Supabase `signedUrl` in Option A is much cleaner for `<a href target="_blank">`!).

### Option C (Keep `file_url` only, extract `storage_path` from stored `file_url` on read — Zero schema/frontend change)
- Have `uploadVaultFile` return a 3600s signed URL (or canonical URL/path), and in `listSkillProofs` + `getPublicProfile`, parse the `vault-proofs/<individualId>/<file>` path out of `skill_proofs.file_url` and re-sign with `createSignedUrl(parsedPath, 3600)` on every read.
- **Warning / Trade-off:** `addSkillProof` must strictly validate that `file_url` belongs to the caller's own `${individualId}/` prefix in `vault-proofs` (otherwise a malicious candidate could submit another user's `vault-proofs` path/URL in `file_url` and get a signed URL back on `GET /vault/me/proofs`!). Also less clean than an explicit `storage_path` column + `skill_proofs_url_check` constraint.

### Specific Questions for Confirmation
1. **Which option (A, B, or C) do you want implemented?** (If Option A, are FrontEnd edits in `candidate/vault/page.tsx` — and optionally rendering `file_url` in `public/profile/[token]/page.tsx` — approved?)
2. **Legacy `skill_proofs` rows:** Should we backfill `storage_path` (and/or re-sign old `/object/public/vault-proofs/...` URLs on read) so previously uploaded candidate proofs continue working seamlessly after `vault-proofs` becomes private?
3. **Signed URL TTL:** Confirm `3600` seconds (1 hour) for on-read re-signing in both `GET /vault/me/proofs` and `GET /individuals/public/profile/:token` (matching `PUBLIC_CV_SIGNED_URL_TTL_SEC = 3600` and `applications/:id/documents`).
4. **Endorsement / HR future scope:** Endorsements (`endorse/[token]`) currently do NOT surface `skill_proofs` or `vault-proofs` files, and HR does NOT currently have a `GET` endpoint exposing `skill_proofs` (only `052_skill_vault.sql` has a legacy `profiles.role = 'HR'` RLS policy). Should HR access to candidate `skill_proofs` remain out of scope for this P0 fix?
