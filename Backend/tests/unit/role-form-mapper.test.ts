import {
  derivePublicOfferFieldsFromFullForm,
  deriveRoleFieldsFromFullForm,
  isRoleOpenForApplications,
} from "@/modules/roles/role-form.mapper";

describe("isRoleOpenForApplications", () => {
  it("is open for ACTIVE roles with no end date", () => {
    expect(isRoleOpenForApplications("ACTIVE", null)).toBe(true);
  });

  it("is closed when status is not ACTIVE", () => {
    expect(isRoleOpenForApplications("CLOSED", null)).toBe(false);
    expect(isRoleOpenForApplications("DRAFT", "2099-01-01")).toBe(false);
  });

  it("is closed when the end date is in the past", () => {
    expect(isRoleOpenForApplications("ACTIVE", "2020-01-01")).toBe(false);
  });

  it("is open when the end date is today or in the future", () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(isRoleOpenForApplications("ACTIVE", today)).toBe(true);
    expect(isRoleOpenForApplications("ACTIVE", "2099-12-31")).toBe(true);
  });
});

describe("deriveRoleFieldsFromFullForm — description", () => {
  it("prefers the real description over the 90-day mission", () => {
    const derived = deriveRoleFieldsFromFullForm({
      title: "Backend Engineer",
      description: "Rejoignez notre équipe plateforme.",
      mission90Day: "Livrer la nouvelle API de facturation.",
    });
    expect(derived.description).toBe("Rejoignez notre équipe plateforme.");
  });

  it("falls back to the 90-day mission when no description is set", () => {
    const derived = deriveRoleFieldsFromFullForm({
      title: "Backend Engineer",
      description: "   ",
      mission90Day: "Livrer la nouvelle API de facturation.",
    });
    expect(derived.description).toBe("Livrer la nouvelle API de facturation.");
  });

  it("reads a nested description before a nested mission", () => {
    const derived = deriveRoleFieldsFromFullForm({
      context: { description: "Contexte du poste", mission90Day: "Mission" },
    });
    expect(derived.description).toBe("Contexte du poste");
  });

  it("returns null when nothing describes the role", () => {
    expect(deriveRoleFieldsFromFullForm({ title: "X" }).description).toBeNull();
  });
});

describe("derivePublicOfferFieldsFromFullForm", () => {
  it("exposes skills, work mode and salary range without internal JSON", () => {
    const fields = derivePublicOfferFieldsFromFullForm({
      skills: [
        { name: "TypeScript", importance: "Core" },
        { name: "  ", importance: "Nice" },
      ],
      remoteRule: "Hybrid (1-2 days/wk)",
      salaryMin: "50000",
      salaryMax: "65000",
      salaryCurrency: "EUR",
      success6Month: "Ship billing API",
      teamSize: "8",
      reportingTo: "CTO",
    });

    expect(fields.skills).toEqual([{ name: "TypeScript", importance: "Core" }]);
    expect(fields.work_mode).toBe("Hybrid (1-2 days/wk)");
    expect(fields.salary_range).toEqual({ min: "50000", max: "65000", currency: "EUR" });
    expect(fields.success_6_months).toBe("Ship billing API");
    expect(fields.team_size).toBe("8");
    expect(fields.reporting_to).toBe("CTO");
  });

  it("resolves custom remote rules", () => {
    const fields = derivePublicOfferFieldsFromFullForm({
      remoteRule: "other",
      remoteRuleOther: "3 days remote in France only",
    });
    expect(fields.work_mode).toBe("3 days remote in France only");
  });
});
