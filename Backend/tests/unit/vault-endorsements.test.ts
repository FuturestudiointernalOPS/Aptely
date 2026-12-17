import type { SupabaseFake } from "./helpers/supabase-fake";
import { invoke } from "./helpers/supabase-fake";
import {
  getEndorsementByToken,
  listEndorsements,
  requestEndorsement,
  submitEndorsement,
} from "@/modules/vault/vault.controller";

jest.mock("@/config/supabase", () => {
  const { createSupabaseFake } = jest.requireActual("./helpers/supabase-fake");
  const fake = createSupabaseFake();
  return { supabaseAdmin: fake.client, __fake: fake };
});

const mockSend = jest.fn();
jest.mock("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: { send: (...args: unknown[]) => mockSend(...args) },
  })),
}));

const mockCallerId = jest.fn();
jest.mock("@/middleware/auth.middleware", () => ({
  verifiedUserIdFromRequest: (...args: unknown[]) => mockCallerId(...args),
}));

const db = (jest.requireMock("@/config/supabase") as { __fake: SupabaseFake }).__fake;

const OWNER_ID = "owner-user-id";
const TOKEN = "11111111-2222-3333-4444-555555555555";

function ownerRequest(body: Record<string, unknown>, email = "owner@example.com") {
  return { user: { id: OWNER_ID, email, isSuperAdmin: false }, body };
}

function payloadOf(table: string, op: string): Record<string, unknown> | undefined {
  return db.queries.find((q) => q.table === table && q.op === op)?.payload as
    | Record<string, unknown>
    | undefined;
}

beforeEach(() => {
  db.reset();
  mockSend.mockReset();
  mockCallerId.mockReset();
  mockCallerId.mockResolvedValue(null);
});

describe("requestEndorsement", () => {
  beforeEach(() => {
    mockSend.mockResolvedValue({ data: { id: "email_1" }, error: null });
    db.respond((q) => {
      if (q.table === "individual_profiles") return { data: { id: "ip_1" } };
      if (q.table === "profiles") {
        return { data: { full_name: "<img src=x onerror=alert(1)>Eve", email: "Owner@Example.com" } };
      }
      if (q.table === "endorsements" && q.op === "insert") {
        const payload = q.payload as Record<string, unknown>;
        return {
          data: {
            id: "end_1",
            token: TOKEN,
            dimension: payload.dimension,
            endorser_email: payload.endorser_email,
          },
        };
      }
      return undefined;
    });
  });

  it("never returns the endorsement token to the requester", async () => {
    const res = await invoke(
      requestEndorsement,
      ownerRequest({ endorser_email: "ref@acme.com", dimension: "TypeScript" })
    );

    expect(res.status).toBe(201);
    expect(JSON.stringify(res.body)).not.toContain(TOKEN);
    expect(mockSend.mock.calls[0][0].html).toContain(TOKEN);
  });

  it.each(["owner@example.com", "  OWNER@Example.COM ", "owner+ref@example.com"])(
    "refuses the requester's own email (%p)",
    async (endorserEmail) => {
      const res = await invoke(
        requestEndorsement,
        ownerRequest({ endorser_email: endorserEmail, dimension: "TypeScript" })
      );

      expect(res.status).toBe(422);
      expect(payloadOf("endorsements", "insert")).toBeUndefined();
      expect(mockSend).not.toHaveBeenCalled();
    }
  );

  it("also compares with the profile email when the token carries none", async () => {
    const res = await invoke(
      requestEndorsement,
      ownerRequest({ endorser_email: "owner@example.com", dimension: "TypeScript" }, "")
    );

    expect(res.status).toBe(422);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("escapes every user-controlled value interpolated in the email HTML", async () => {
    await invoke(
      requestEndorsement,
      ownerRequest({
        endorser_email: "ref@acme.com",
        endorser_name: "<b>Bob</b>",
        dimension: '<a href="https://evil.example">Click here</a>',
      })
    );

    const html = mockSend.mock.calls[0][0].html as string;
    expect(html).not.toContain('<a href="https://evil.example"');
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>Bob</b>");
    expect(html).toContain("&lt;a href=&quot;https://evil.example&quot;&gt;Click here&lt;/a&gt;");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;Eve");
    expect(html).toContain("&lt;b&gt;Bob&lt;/b&gt;");
  });

  it("records the email delivery, which is what makes the endorsement verifiable", async () => {
    const res = await invoke(
      requestEndorsement,
      ownerRequest({ endorser_email: "ref@acme.com", dimension: "TypeScript" })
    );

    expect(res.body).toEqual({ data: expect.objectContaining({ id: "end_1", emailSent: true }) });
    const update = db.queries.find((q) => q.table === "endorsements" && q.op === "update");
    expect(update?.filters).toEqual({ id: "end_1" });
    expect((update?.payload as Record<string, unknown>).email_sent_at).toEqual(expect.any(String));
  });

  it("does not record a delivery when the email could not be sent", async () => {
    mockSend.mockResolvedValue({ data: null, error: { message: "Resend down" } });
    jest.spyOn(console, "error").mockImplementation(() => undefined);

    const res = await invoke(
      requestEndorsement,
      ownerRequest({ endorser_email: "ref@acme.com", dimension: "TypeScript" })
    );

    expect(res.body).toEqual({ data: expect.objectContaining({ emailSent: false }) });
    expect(db.queries.some((q) => q.table === "endorsements" && q.op === "update")).toBe(false);
  });
});

describe("listEndorsements", () => {
  it("does not expose the tokens and flags verified endorsements", async () => {
    db.respond((q) => {
      if (q.table === "individual_profiles") return { data: { id: "ip_1" } };
      if (q.table === "endorsements") {
        return {
          data: [
            { id: "e1", dimension: "TypeScript", status: "SUBMITTED", email_sent_at: "2026-12-01T10:00:00Z", token: TOKEN },
            { id: "e2", dimension: "Go", status: "SUBMITTED", email_sent_at: null },
            { id: "e3", dimension: "SQL", status: "PENDING", email_sent_at: "2026-12-01T10:00:00Z" },
          ],
        };
      }
      return undefined;
    });

    const res = await invoke(listEndorsements, ownerRequest({}));

    const select = db.queries.find((q) => q.table === "endorsements");
    expect(select?.columns).not.toMatch(/\btoken\b/);
    expect(select?.filters).toEqual({ individual_profile_id: "ip_1" });
    expect(JSON.stringify(res.body)).not.toContain(TOKEN);
    const items = (res.body as { data: Array<{ id: string; verified: boolean }> }).data;
    expect(items.map((e) => [e.id, e.verified])).toEqual([
      ["e1", true],
      ["e2", false],
      ["e3", false],
    ]);
  });
});

describe("public endorsement form", () => {
  beforeEach(() => {
    db.respond((q) => {
      if (q.table === "endorsements" && q.op === "select") {
        return {
          data: {
            id: "end_1",
            dimension: "TypeScript",
            endorser_name: "Ref Name",
            endorser_email: "ref@acme.com",
            status: "PENDING",
            expires_at: new Date(Date.now() + 86_400_000).toISOString(),
            individual_profile_id: "ip_1",
          },
        };
      }
      if (q.table === "endorsements" && q.op === "update") {
        return { data: { id: "end_1", dimension: "TypeScript", rating: 5, comment: null } };
      }
      if (q.table === "individual_profiles") return { data: { profile_id: OWNER_ID } };
      if (q.table === "profiles") return { data: { full_name: "Owner" } };
      return undefined;
    });
  });

  it("keeps the endorser identity carried by the token, whatever the form sends", async () => {
    const res = await invoke(submitEndorsement, {
      params: { token: TOKEN },
      body: { rating: 5, endorser_email: "someone-else@evil.example", endorser_name: "" },
    });

    expect(res.status).toBe(200);
    const update = payloadOf("endorsements", "update");
    expect(update).not.toHaveProperty("endorser_email");
    expect(update?.endorser_name).toBe("Ref Name");
    expect(update?.status).toBe("SUBMITTED");
  });

  it("refuses a submission made from the candidate's own session", async () => {
    mockCallerId.mockResolvedValue(OWNER_ID);

    const res = await invoke(submitEndorsement, { params: { token: TOKEN }, body: { rating: 5 } });

    expect(res.status).toBe(403);
    expect(payloadOf("endorsements", "update")).toBeUndefined();
  });

  it("does not show the form to the candidate who requested it", async () => {
    mockCallerId.mockResolvedValue(OWNER_ID);

    const res = await invoke(getEndorsementByToken, { params: { token: TOKEN } });

    expect(res.status).toBe(403);
  });

  it("still serves the form to an anonymous endorser", async () => {
    const res = await invoke(getEndorsementByToken, { params: { token: TOKEN } });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: expect.objectContaining({ id: "end_1", dimension: "TypeScript", requester_name: "Owner" }),
    });
  });
});
