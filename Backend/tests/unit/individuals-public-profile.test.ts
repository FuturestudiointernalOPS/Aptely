import type { RequestHandler } from "express";
import type { RecordedQuery, SupabaseFake } from "./helpers/supabase-fake";
import { invoke } from "./helpers/supabase-fake";
import * as individuals from "@/modules/individuals/individuals.controller";

jest.mock("@/config/supabase", () => {
  const { createSupabaseFake } = jest.requireActual("./helpers/supabase-fake");
  const fake = createSupabaseFake();
  return { supabaseAdmin: fake.client, __fake: fake };
});

const db = (jest.requireMock("@/config/supabase") as { __fake: SupabaseFake }).__fake;

const USER_ID = "d1ebe454-0000-4000-8000-000000000001";
const PUBLIC_TOKEN = "a".repeat(48);
const CV_PATH = `${USER_ID}/cv-1700000000000-Jane_Doe.pdf`;
const SIGNED_CV_URL = `https://example.supabase.co/storage/v1/object/sign/application-documents/${CV_PATH}?token=signed-jwt`;
const FUTURE = new Date(Date.now() + 86_400_000).toISOString();

/** Looks up a controller that the fix introduces, so a missing export fails the test instead of the suite. */
function handler(name: string): RequestHandler {
  const fn = (individuals as unknown as Record<string, RequestHandler | undefined>)[name];
  if (!fn) throw new Error(`${name} is not exported by individuals.controller`);
  return fn;
}

function ownerRequest(extra: Record<string, unknown> = {}) {
  return { user: { id: USER_ID, email: "jane@example.com", isSuperAdmin: false }, ...extra };
}

function queriesOn(table: string, op?: RecordedQuery["op"]) {
  return db.queries.filter((q) => q.table === table && (!op || q.op === op));
}

interface ProfileFixture {
  includeCv?: boolean;
  expiresAt?: string;
  tokenRow?: boolean;
}

function respondWithPublicProfile({ includeCv = false, expiresAt = FUTURE, tokenRow = true }: ProfileFixture = {}) {
  db.respond((q) => {
    if (q.table === "profile_export_tokens") {
      return tokenRow
        ? { data: { individual_profile_id: "ip_1", expires_at: expiresAt, include_cv: includeCv } }
        : { data: null };
    }
    if (q.table === "individual_profiles") {
      return { data: { headline: "Fullstack developer", profile_id: USER_ID } };
    }
    if (q.table === "skill_proofs") {
      return {
        data: [
          { skill_name: "TypeScript", proof_type: "LINK", title: "Repo", link_url: "https://example.com/repo" },
          {
            skill_name: "Go",
            proof_type: "FILE",
            title: "Certificate",
            file_url: "https://example.supabase.co/storage/v1/object/public/vault-proofs/ip_1/cert.pdf",
          },
        ],
      };
    }
    if (q.table === "work_evidence") return { data: [] };
    if (q.table === "endorsements") {
      return {
        data: [
          { dimension: "TypeScript", rating: 5, comment: "Great", submitted_at: FUTURE, email_sent_at: FUTURE },
          { dimension: "Go", rating: 4, comment: null, submitted_at: FUTURE, email_sent_at: null },
        ],
      };
    }
    if (q.table === "talent_dna") {
      return { data: { talent_identity: { links: { cv: SIGNED_CV_URL, cv_path: CV_PATH } } } };
    }
    return undefined;
  });
  db.storage.createSignedUrl.mockResolvedValue({ data: { signedUrl: SIGNED_CV_URL }, error: null });
}

beforeEach(() => {
  db.reset();
});

describe("public profile link management", () => {
  beforeEach(() => {
    db.respond((q) => {
      if (q.table === "individual_profiles") return { data: { id: "ip_1" } };
      if (q.table === "profile_export_tokens" && q.op === "upsert") {
        const payload = q.payload as Record<string, unknown>;
        return { data: { token: payload.token, expires_at: payload.expires_at, include_cv: false } };
      }
      if (q.table === "profile_export_tokens" && q.op === "select") {
        return { data: { token: PUBLIC_TOKEN, expires_at: FUTURE, include_cv: true } };
      }
      return undefined;
    });
  });

  it("issues a new token on every (re)generation so the previous link stops working", async () => {
    const first = await invoke(individuals.createExportToken, ownerRequest());
    const second = await invoke(individuals.createExportToken, ownerRequest());

    const upserts = queriesOn("profile_export_tokens", "upsert");
    expect(upserts).toHaveLength(2);
    const [tokenA, tokenB] = upserts.map((q) => (q.payload as { token?: string }).token);
    expect(tokenA).toMatch(/^[a-f0-9]{48}$/);
    expect(tokenB).toMatch(/^[a-f0-9]{48}$/);
    expect(tokenA).not.toBe(tokenB);
    expect((first.body as { data: { token: string } }).data.token).toBe(tokenA);
    expect((second.body as { data: { token: string } }).data.token).toBe(tokenB);
  });

  it("reads the current link without rotating it", async () => {
    const res = await invoke(handler("getExportToken"), ownerRequest());

    expect(res.body).toEqual({
      data: expect.objectContaining({ active: true, token: PUBLIC_TOKEN, include_cv: true }),
    });
    expect(queriesOn("profile_export_tokens", "upsert")).toHaveLength(0);
  });

  it("lets the candidate revoke the public link", async () => {
    const res = await invoke(handler("revokeExportToken"), ownerRequest());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { active: false } });
    const [deletion] = queriesOn("profile_export_tokens", "delete");
    expect(deletion?.filters).toEqual({ individual_profile_id: "ip_1" });
  });

  it("stores the CV opt-in on the candidate's own link only", async () => {
    db.respond((q) => {
      if (q.table === "individual_profiles") return { data: { id: "ip_1" } };
      if (q.table === "profile_export_tokens" && q.op === "update") {
        return { data: { token: PUBLIC_TOKEN, expires_at: FUTURE, include_cv: true } };
      }
      return undefined;
    });

    const res = await invoke(handler("updateExportSettings"), ownerRequest({ body: { include_cv: true } }));

    const [update] = queriesOn("profile_export_tokens", "update");
    expect(update?.payload).toEqual({ include_cv: true });
    expect(update?.filters).toEqual({ individual_profile_id: "ip_1" });
    expect(res.body).toEqual({ data: expect.objectContaining({ active: true, include_cv: true }) });
  });
});

describe("getPublicProfile", () => {
  it("hides the CV by default and never leaks its storage path or the user id", async () => {
    respondWithPublicProfile({ includeCv: false });

    const res = await invoke(individuals.getPublicProfile, { params: { token: PUBLIC_TOKEN } });

    expect(res.status).toBe(200);
    const json = JSON.stringify(res.body);
    expect(json).not.toContain(USER_ID);
    expect(json).not.toContain("cv_url");
    expect(json).not.toContain("signed-jwt");
    expect((res.body as { data: { has_cv: boolean } }).data.has_cv).toBe(false);
    expect(db.storage.createSignedUrl).not.toHaveBeenCalled();
  });

  it("only flags the CV as available when the candidate opted in", async () => {
    respondWithPublicProfile({ includeCv: true });

    const res = await invoke(individuals.getPublicProfile, { params: { token: PUBLIC_TOKEN } });

    const json = JSON.stringify(res.body);
    expect((res.body as { data: { has_cv: boolean } }).data.has_cv).toBe(true);
    expect(json).not.toContain(USER_ID);
    expect(json).not.toContain("signed-jwt");
    expect(json).not.toContain("vault-proofs/ip_1");
  });

  it("labels skills by evidence level instead of calling every proof verified", async () => {
    respondWithPublicProfile();

    const res = await invoke(individuals.getPublicProfile, { params: { token: PUBLIC_TOKEN } });

    const data = (res.body as {
      data: {
        badges: Array<{ skill_name: string; level: string }>;
        endorsements: Array<{ dimension: string; verified: boolean }>;
      };
    }).data;
    expect(data.badges.map((b) => [b.skill_name, b.level])).toEqual([
      ["TypeScript", "VERIFIED"],
      ["Go", "DOCUMENTED"],
    ]);
    expect(data.endorsements.map((e) => [e.dimension, e.verified])).toEqual([
      ["TypeScript", true],
      ["Go", false],
    ]);
    expect(JSON.stringify(data.endorsements)).not.toContain("email_sent_at");
  });

  it("does not log identifiers", async () => {
    respondWithPublicProfile({ includeCv: true });
    const log = jest.spyOn(console, "log").mockImplementation(() => undefined);

    await invoke(individuals.getPublicProfile, { params: { token: PUBLIC_TOKEN } });

    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("rejects an expired link", async () => {
    respondWithPublicProfile({ expiresAt: new Date(Date.now() - 1000).toISOString() });

    const res = await invoke(individuals.getPublicProfile, { params: { token: PUBLIC_TOKEN } });

    expect(res.status).toBe(410);
  });
});

describe("getPublicProfileCv", () => {
  it("refuses to serve the CV when the candidate did not opt in", async () => {
    respondWithPublicProfile({ includeCv: false });

    const res = await invoke(handler("getPublicProfileCv"), { params: { token: PUBLIC_TOKEN } });

    expect(res.status).toBe(404);
    expect(db.storage.download).not.toHaveBeenCalled();
  });

  it("returns 404 for a revoked or unknown link", async () => {
    respondWithPublicProfile({ includeCv: true, tokenRow: false });

    const res = await invoke(handler("getPublicProfileCv"), { params: { token: PUBLIC_TOKEN } });

    expect(res.status).toBe(404);
    expect(db.storage.download).not.toHaveBeenCalled();
  });

  it("serves the file through the public token without exposing its storage path", async () => {
    respondWithPublicProfile({ includeCv: true });
    const pdf = Buffer.from("%PDF-1.7 test");
    db.storage.download.mockResolvedValue({ data: new Blob([pdf]), error: null });

    const res = await invoke(handler("getPublicProfileCv"), { params: { token: PUBLIC_TOKEN } });

    expect(res.status).toBe(200);
    expect(db.storage.download).toHaveBeenCalledWith(CV_PATH);
    expect(Buffer.isBuffer(res.body)).toBe(true);
    expect((res.body as Buffer).equals(pdf)).toBe(true);
    expect(res.headers["content-type"]).toBe("application/pdf");
    expect(res.headers["content-disposition"]).toBe('attachment; filename="cv.pdf"');
    expect(JSON.stringify(res.headers)).not.toContain(USER_ID);
  });
});

describe("exportMyData (RGPD)", () => {
  beforeEach(() => {
    db.respond((q) => {
      switch (q.table) {
        case "profiles":
          return { data: { email: "jane@example.com", full_name: "Jane Doe", avatar_url: null, created_at: FUTURE } };
        case "individual_profiles":
          return { data: { id: "ip_1", headline: "Fullstack developer", skills: [] } };
        case "talent_dna":
          return {
            data: {
              talent_identity: { name: "Jane Doe", links: { cv: SIGNED_CV_URL, cv_path: CV_PATH, linkedin: "https://linkedin.com/in/jane" } },
              talent_snapshot: { primaryRole: "Developer" },
            },
          };
        case "applications":
          return {
            data: [
              {
                id: "app_1",
                status: "PENDING",
                created_at: FUTURE,
                updated_at: FUTURE,
                match_score: 72,
                answers: { why: "Because" },
                rejection_feedback_json: null,
                roles: { role_dna: [{ full_form_json: { title: "Backend Engineer", internalNotes: "secret criteria" } }], institutions: { name: "Acme" } },
                interviews: [{ status: "SCHEDULED", scheduled_at: FUTURE }],
                application_documents: [{ file_name: "cv.pdf", file_type: "CV", uploaded_at: FUTURE }],
              },
            ],
          };
        case "skill_proofs":
          return { data: [{ skill_name: "TypeScript", proof_type: "LINK", title: "Repo" }] };
        case "work_evidence":
        case "vault_references":
          return { data: [] };
        case "endorsements":
          return { data: [{ endorser_email: "ref@acme.com", dimension: "TypeScript", status: "SUBMITTED", rating: 5 }] };
        case "profile_export_tokens":
          return { data: { expires_at: FUTURE, include_cv: false } };
        default:
          return undefined;
      }
    });
  });

  it("exports only the caller's own data, without tokens or storage secrets", async () => {
    const res = await invoke(handler("exportMyData"), ownerRequest());

    expect(res.status).toBe(200);
    const byTable = (table: string) => queriesOn(table)[0]?.filters;
    expect(byTable("profiles")).toEqual({ id: USER_ID });
    expect(byTable("individual_profiles")).toEqual({ profile_id: USER_ID });
    expect(byTable("talent_dna")).toEqual({ candidate_id: USER_ID });
    expect(byTable("applications")).toEqual({ candidate_id: USER_ID });
    for (const table of ["skill_proofs", "work_evidence", "vault_references", "endorsements", "profile_export_tokens"]) {
      expect(byTable(table)).toEqual({ individual_profile_id: "ip_1" });
    }
    for (const table of ["endorsements", "profile_export_tokens"]) {
      expect(queriesOn(table)[0]?.columns).not.toMatch(/\btoken\b/);
    }

    const json = JSON.stringify(res.body);
    expect(json).not.toContain("signed-jwt");
    expect(json).not.toContain(CV_PATH);
    expect(json).not.toContain("secret criteria");

    const data = (res.body as { data: Record<string, unknown> }).data;
    expect(Object.keys(data)).toEqual(
      expect.arrayContaining(["account", "profile", "talent_dna", "vault", "endorsements", "applications", "public_profile_link"])
    );
    expect(data.applications).toEqual([
      expect.objectContaining({ id: "app_1", role_title: "Backend Engineer", institution_name: "Acme" }),
    ]);
  });
});

describe("uploadCv", () => {
  it("does not log the candidate id or the storage path", async () => {
    db.respond(() => ({ data: null }));
    db.storage.upload.mockResolvedValue({ data: { path: CV_PATH }, error: null });
    db.storage.createSignedUrl.mockResolvedValue({ data: { signedUrl: SIGNED_CV_URL }, error: null });
    const log = jest.spyOn(console, "log").mockImplementation(() => undefined);

    const res = await invoke(individuals.uploadCv, {
      ...ownerRequest(),
      file: { originalname: "cv.pdf", mimetype: "application/pdf", size: 12, buffer: Buffer.from("%PDF-1.7 cv") },
    });

    expect(res.status).toBe(200);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
