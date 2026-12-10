import { findMissingColumns, type SchemaProbeClient } from "@/services/schema-check.service";

type ProbeError = { code?: string; message: string } | null;

function fakeClient(existing: Record<string, string[]>, failure?: ProbeError): SchemaProbeClient {
  return {
    from: (table: string) => ({
      select: (columns: string) => ({
        limit: async () => {
          if (failure) return { error: failure };
          const missing = columns.split(",").find((c) => !(existing[table] ?? []).includes(c));
          return {
            error: missing
              ? { code: "42703", message: `column ${table}.${missing} does not exist` }
              : null,
          };
        },
      }),
    }),
  };
}

const expected = {
  email_otps: ["attempts", "code_salt"],
  institution_invitations: ["token_hash", "expires_at"],
};

describe("findMissingColumns", () => {
  it("reports nothing when every expected column exists", async () => {
    const client = fakeClient({
      email_otps: ["attempts", "code_salt"],
      institution_invitations: ["token_hash", "expires_at"],
    });
    await expect(findMissingColumns(client, expected)).resolves.toEqual({
      missing: [],
      unchecked: [],
    });
  });

  it("lists each missing column individually", async () => {
    const client = fakeClient({
      email_otps: ["attempts"],
      institution_invitations: [],
    });
    await expect(findMissingColumns(client, expected)).resolves.toEqual({
      missing: [
        "email_otps.code_salt",
        "institution_invitations.token_hash",
        "institution_invitations.expires_at",
      ],
      unchecked: [],
    });
  });

  it("does not claim columns are missing when the probe itself fails", async () => {
    const client = fakeClient({}, { message: "fetch failed" });
    await expect(findMissingColumns(client, expected)).resolves.toEqual({
      missing: [],
      unchecked: ["email_otps", "institution_invitations"],
    });
  });
});
