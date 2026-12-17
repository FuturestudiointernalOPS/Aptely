import {
  computeSkillBadges,
  isVerifiedEndorsement,
  normalizeEmail,
} from "@/modules/vault/vault.rules";

const SENT = "2026-12-01T10:00:00.000Z";

describe("computeSkillBadges", () => {
  it("rates a single link as Declared, never as tested or verified", () => {
    expect(computeSkillBadges([{ skill_name: "TypeScript", proof_type: "LINK" }], [])).toEqual([
      { skill_name: "TypeScript", level: "DECLARED", proof_count: 1, verified_endorsements: 0 },
    ]);
  });

  it("rates two proofs, or a single file, as Documented", () => {
    const badges = computeSkillBadges(
      [
        { skill_name: "Go", proof_type: "LINK" },
        { skill_name: "go ", proof_type: "LINK" },
        { skill_name: "Figma", proof_type: "FILE" },
      ],
      []
    );

    expect(badges).toEqual([
      { skill_name: "Figma", level: "DOCUMENTED", proof_count: 1, verified_endorsements: 0 },
      { skill_name: "Go", level: "DOCUMENTED", proof_count: 2, verified_endorsements: 0 },
    ]);
  });

  it("requires a submitted endorsement whose link was emailed to the endorser for Verified", () => {
    const proofs = [{ skill_name: "TypeScript", proof_type: "FILE" }];

    expect(computeSkillBadges(proofs, [{ dimension: "typescript", status: "SUBMITTED", email_sent_at: SENT }])[0])
      .toMatchObject({ level: "VERIFIED", verified_endorsements: 1 });
    expect(computeSkillBadges(proofs, [{ dimension: "TypeScript", status: "SUBMITTED", email_sent_at: null }])[0].level)
      .toBe("DOCUMENTED");
    expect(computeSkillBadges(proofs, [{ dimension: "TypeScript", status: "PENDING", email_sent_at: SENT }])[0].level)
      .toBe("DOCUMENTED");
    expect(computeSkillBadges(proofs, [{ dimension: "Communication", status: "SUBMITTED", email_sent_at: SENT }]))
      .toEqual([
        { skill_name: "Communication", level: "VERIFIED", proof_count: 0, verified_endorsements: 1 },
        { skill_name: "TypeScript", level: "DOCUMENTED", proof_count: 1, verified_endorsements: 0 },
      ]);
  });

  it("returns nothing without evidence", () => {
    expect(computeSkillBadges([], [{ dimension: "Go", status: "SUBMITTED", email_sent_at: null }])).toEqual([]);
  });
});

describe("isVerifiedEndorsement", () => {
  it("only trusts submissions made through an emailed link", () => {
    expect(isVerifiedEndorsement({ status: "SUBMITTED", email_sent_at: SENT })).toBe(true);
    expect(isVerifiedEndorsement({ status: "SUBMITTED", email_sent_at: null })).toBe(false);
    expect(isVerifiedEndorsement({ status: "SUBMITTED" })).toBe(false);
    expect(isVerifiedEndorsement({ status: "PENDING", email_sent_at: SENT })).toBe(false);
  });
});

describe("normalizeEmail", () => {
  it("ignores case, surrounding spaces and +tags", () => {
    expect(normalizeEmail("  Jane.Doe+ref@Example.COM ")).toBe("jane.doe@example.com");
    expect(normalizeEmail("jane@example.com")).toBe("jane@example.com");
  });
});
