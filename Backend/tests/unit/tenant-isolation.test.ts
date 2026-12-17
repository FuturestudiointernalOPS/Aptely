/**
 * Multi-tenant isolation: supabaseAdmin bypasses RLS, so every handler must scope its
 * queries to the caller's company. Company A members must neither read nor modify
 * company B's resources, while company B keeps full access to them.
 */
jest.mock("@/config/supabase", () => jest.requireActual("./support/fake-supabase").supabaseModule);

import type { RequestHandler } from "express";
import { authGuard, clearAuthCache, type AuthenticatedRequest } from "@/middleware/auth.middleware";
import {
  requirePermission,
  requirePermissionOrPersonalWorkspace,
} from "@/middleware/permissions.middleware";
import { resolveInstitutionId } from "@/modules/institution/institution.service";
import {
  getSigningChain,
  rejectSignerStep,
  signDocument,
} from "@/modules/onboarding/onboarding.controller";
import {
  completeInterview,
  getInterview,
  getLatestInterviewSummary,
  listInterviewScorecards,
  updateInterviewNotes,
} from "@/modules/interviews/interviews.controller";
import { getApplicationById, getShareLink } from "@/modules/applications/applications.controller";
import { fakeSupabase, runHandlers, type Row } from "./support/fake-supabase";

function member(userId: string, institutionId: string, role: "OWNER" | "HR_LEAD"): Row {
  return {
    user_id: userId,
    institution_id: institutionId,
    status: role === "OWNER" ? "OWNER" : "ACTIVE",
    role_specialization: role,
    custom_role_id: null,
  };
}

const MEMBERS: Row[] = [
  member("owner-a", "inst-a", "OWNER"),
  member("hr-a", "inst-a", "HR_LEAD"),
  member("owner-b", "inst-b", "OWNER"),
  member("hr-b", "inst-b", "HR_LEAD"),
];

const PROFILES: Row[] = [
  { id: "owner-a", institution_id: "inst-a", full_name: "Owner A", email: "owner-a@a.test" },
  { id: "hr-a", institution_id: "inst-a", full_name: "HR A", email: "hr-a@a.test" },
  { id: "owner-b", institution_id: "inst-b", full_name: "Owner B", email: "owner-b@b.test" },
  { id: "hr-b", institution_id: "inst-b", full_name: "HR B", email: "hr-b@b.test" },
  { id: "cand-1", institution_id: null, full_name: "Camille Candidate", email: "camille@example.test" },
];

const TOKENS = {
  "token-hr-a": { id: "hr-a", email: "hr-a@a.test" },
  "token-hr-b": { id: "hr-b", email: "hr-b@b.test" },
  "token-cand": { id: "cand-1", email: "camille@example.test" },
};

const APPLICATION_B: Row = {
  id: "app-b",
  candidate_id: "cand-1",
  role_id: "role-b",
  status: "SUBMITTED",
  share_link: "app-share-b",
  match_score: null,
  notes: "Note interne B",
  dna_snapshot: {},
  answers: {},
  created_at: "2026-12-01T09:00:00.000Z",
  updated_at: "2026-12-01T09:00:00.000Z",
  roles: {
    id: "role-b",
    status: "ACTIVE",
    institution_id: "inst-b",
    institutions: { name: "B Corp" },
    role_dna: { full_form_json: { title: "Backend Engineer" } },
  },
  profiles: { id: "cand-1", full_name: "Camille Candidate", email: "camille@example.test", avatar_url: null },
};

function seed(extra: Record<string, Row[]> = {}): void {
  fakeSupabase.reset(
    { institution_members: MEMBERS, profiles: PROFILES, applications: [APPLICATION_B], ...extra },
    {
      tokens: TOKENS,
      embeds: {
        document_signers: {
          profiles: (row, db) => db.row("profiles", row.signer_user_id as string) ?? null,
        },
      },
    }
  );
  for (const { id } of PROFILES) clearAuthCache(id as string);
}

/** Request fields as authGuard leaves them for a member of `institutionId` (or a candidate). */
function actor(userId: string, institutionId?: string): Row {
  return {
    headers: { "x-workspace-id": institutionId ?? "individual" },
    user: {
      id: userId,
      email: `${userId}@example.test`,
      institutionId,
      activeInstitutionId: institutionId ?? null,
      isSuperAdmin: false,
    },
  };
}

// ─── S3 — onboarding signing chain ───────────────────────────────────────────

describe("S3 — signing chain of company B's onboarding document", () => {
  beforeEach(() =>
    seed({
      onboarding_documents: [
        {
          id: "doc-b",
          checklist_id: "checklist-b",
          onboarding_checklists: {
            application_id: "app-b",
            applications: { roles: { institution_id: "inst-b" } },
          },
        },
      ],
      document_signers: [
        { id: "step-b1", document_id: "doc-b", position: 1, signer_role: "HR_LEAD", signer_user_id: "hr-b", status: "PENDING", signed_at: null, signature_meta: null },
        { id: "step-b2", document_id: "doc-b", position: 2, signer_role: "OWNER", signer_user_id: null, status: "PENDING", signed_at: null, signature_meta: null },
      ],
    })
  );

  const stepRequest = (who: Row, position: number, body: Row = {}): Row => ({
    ...who,
    params: { id: "doc-b", position: String(position) },
    body,
  });
  const readChain = [requirePermission("onboarding.manage"), getSigningChain];

  it("company A cannot sign one of its steps", async () => {
    const result = await runHandlers([signDocument], stepRequest(actor("owner-a", "inst-a"), 1));

    expect(result.status).toBe(404);
    expect(fakeSupabase.row("document_signers", "step-b1")).toMatchObject({ status: "PENDING", signer_user_id: "hr-b" });
    expect(fakeSupabase.mutationsOf("document_signers")).toHaveLength(0);
  });

  it("company A cannot reject one of its steps", async () => {
    const result = await runHandlers(
      [rejectSignerStep],
      stepRequest(actor("hr-a", "inst-a"), 1, { reason: "sabotage" })
    );

    expect(result.status).toBe(404);
    expect(fakeSupabase.row("document_signers", "step-b1")).toMatchObject({ status: "PENDING" });
    expect(fakeSupabase.mutationsOf("document_signers")).toHaveLength(0);
  });

  it("company A cannot read the chain nor its signers' emails", async () => {
    const result = await runHandlers(readChain, { ...actor("hr-a", "inst-a"), params: { id: "doc-b" } });

    expect(result.status).toBe(404);
    expect(JSON.stringify(result.body)).not.toContain("hr-b@b.test");
  });

  it("company B reads, signs and rejects its own chain", async () => {
    const read = await runHandlers(readChain, { ...actor("hr-b", "inst-b"), params: { id: "doc-b" } });
    expect(read.status).toBe(200);
    expect((read.body as { data: Row[] }).data).toHaveLength(2);

    const signed = await runHandlers([signDocument], stepRequest(actor("hr-b", "inst-b"), 1));
    expect(signed.status).toBe(200);
    expect(fakeSupabase.row("document_signers", "step-b1")).toMatchObject({ status: "SIGNED", signer_user_id: "hr-b" });

    const rejected = await runHandlers(
      [rejectSignerStep],
      stepRequest(actor("owner-b", "inst-b"), 2, { reason: "Clause manquante" })
    );
    expect(rejected.status).toBe(200);
    expect(fakeSupabase.row("document_signers", "step-b2")).toMatchObject({ status: "REJECTED", signer_user_id: "owner-b" });
  });

  it("an HR member cannot reject an Owner-only step, as for signing", async () => {
    const result = await runHandlers([rejectSignerStep], stepRequest(actor("hr-b", "inst-b"), 2));

    expect(result.status).toBe(403);
    expect(fakeSupabase.row("document_signers", "step-b2")).toMatchObject({ status: "PENDING" });
  });
});

// ─── S4 — interviews ─────────────────────────────────────────────────────────

describe("S4 — company B's interview", () => {
  beforeEach(() =>
    seed({
      interviews: [
        {
          id: "interview-b",
          application_id: "app-b",
          name: "Entretien technique",
          interview_type: "TECHNICAL",
          status: "SCHEDULED",
          duration_minutes: 60,
          scheduled_at: "2026-12-15T09:00:00.000Z",
          meeting_provider: "GOOGLE_MEET",
          meeting_link: "https://meet.example.test/secret-b",
          meeting_location: null,
          notes: null,
          interview_participants: [
            { user_id: "hr-b", role: "PRIMARY", weight: 1, profiles: { full_name: "HR B", email: "hr-b@b.test" } },
          ],
          applications: { role_id: "role-b", roles: { institution_id: "inst-b" } },
        },
      ],
    })
  );

  const getChain = [requirePermission("interviews.manage"), getInterview];

  it("GET /interviews/:id: company A gets 404, without meeting link nor interviewer email", async () => {
    const result = await runHandlers(getChain, { ...actor("hr-a", "inst-a"), params: { id: "interview-b" } });

    expect(result.status).toBe(404);
    expect(JSON.stringify(result.body)).not.toContain("secret-b");
    expect(JSON.stringify(result.body)).not.toContain("hr-b@b.test");
  });

  it("GET /interviews/:id: company B reads its interview", async () => {
    const result = await runHandlers(getChain, { ...actor("hr-b", "inst-b"), params: { id: "interview-b" } });

    expect(result.status).toBe(200);
    expect((result.body as { data: Row }).data).toMatchObject({
      id: "interview-b",
      meetingLink: "https://meet.example.test/secret-b",
      interviewers: [{ userId: "hr-b", email: "hr-b@b.test" }],
    });
  });

  it.each<[string, RequestHandler, Row]>([
    ["PATCH /:id/notes", updateInterviewNotes, { notes: "écrasé par A" }],
    ["PATCH /:id/complete", completeInterview, {}],
    ["GET /:id/scorecards", listInterviewScorecards, {}],
    ["GET /:id/summary/latest", getLatestInterviewSummary, {}],
  ])("%s: company A is denied and nothing is written", async (_route, handler, body) => {
    const result = await runHandlers([requirePermission("interviews.manage"), handler], {
      ...actor("hr-a", "inst-a"),
      params: { id: "interview-b" },
      body,
    });

    expect([403, 404]).toContain(result.status);
    expect(fakeSupabase.mutations).toHaveLength(0);
  });
});

// ─── S5 — applications ───────────────────────────────────────────────────────

describe("S5 — GET /applications/:id/share-link", () => {
  beforeEach(() => seed());

  const chain = [requirePermission("applications.view"), getShareLink];

  it("company A gets 404 and no share link", async () => {
    const result = await runHandlers(chain, { ...actor("hr-a", "inst-a"), params: { id: "app-b" } });

    expect(result.status).toBe(404);
    expect(JSON.stringify(result.body)).not.toContain("app-share-b");
  });

  it("company B gets its application's share link", async () => {
    const result = await runHandlers(chain, { ...actor("hr-b", "inst-b"), params: { id: "app-b" } });

    expect(result).toEqual({ status: 200, body: { shareUrl: "app-share-b" } });
  });
});

// ─── S15 — requirePermissionOrPersonalWorkspace, through the real authGuard ──

describe("S15 — personal-workspace bypass of requirePermissionOrPersonalWorkspace", () => {
  // Company A's custom matrix removes applications.view from its HR members.
  beforeEach(() =>
    seed({
      institution_role_permissions: [
        { institution_id: "inst-a", role: "HR_LEAD", permission: "interviews.manage", granted: true },
      ],
    })
  );

  const probe: RequestHandler = (req, res) => {
    res.json({ institutionId: resolveInstitutionId(req as AuthenticatedRequest) });
  };
  const chain = [authGuard, requirePermissionOrPersonalWorkspace("applications.view"), probe];

  it("company workspace: the missing permission is enforced", async () => {
    const result = await runHandlers(chain, {
      headers: { authorization: "Bearer token-hr-a", "x-workspace-id": "inst-a" },
    });

    expect(result.status).toBe(403);
  });

  it.each([["individual"], ["personal"], [""]])(
    "X-Workspace-Id %p: authGuard keeps the JWT company, but the handler gets no company to act on",
    async (workspace) => {
      const result = await runHandlers(chain, {
        headers: { authorization: "Bearer token-hr-a", "x-workspace-id": workspace },
      });

      expect(result).toEqual({ status: 200, body: { institutionId: null } });
    }
  );

  it("no X-Workspace-Id header: same as the personal workspace", async () => {
    const result = await runHandlers(chain, { headers: { authorization: "Bearer token-hr-a" } });

    expect(result).toEqual({ status: 200, body: { institutionId: null } });
  });
});

describe("S15 — GET /applications/:id, the route mounted on requirePermissionOrPersonalWorkspace", () => {
  beforeEach(() => seed());

  const chain = [authGuard, requirePermissionOrPersonalWorkspace("applications.view"), getApplicationById];
  const as = (token: string, workspace: string): Row => ({
    headers: { authorization: `Bearer ${token}`, "x-workspace-id": workspace },
    params: { id: "app-b" },
  });

  it("the candidate reads their own application, without the internal notes", async () => {
    const result = await runHandlers(chain, as("token-cand", "individual"));

    expect(result.status).toBe(200);
    expect((result.body as { data: Row }).data).toMatchObject({ id: "app-b", notes: undefined });
  });

  it("a company member in the personal workspace cannot read an application they did not submit", async () => {
    const result = await runHandlers(chain, as("token-hr-b", "individual"));

    expect(result.status).toBe(403);
  });

  it("company B reads its application with the notes; company A is denied", async () => {
    const own = await runHandlers(chain, as("token-hr-b", "inst-b"));
    expect(own.status).toBe(200);
    expect((own.body as { data: Row }).data).toMatchObject({ id: "app-b", notes: "Note interne B" });

    const other = await runHandlers(chain, as("token-hr-a", "inst-a"));
    expect(other.status).toBe(403);
  });
});
