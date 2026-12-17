import { deriveRoleFieldsFromFullForm, isRoleOpenForApplications } from "@/modules/roles/role-form.mapper";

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
