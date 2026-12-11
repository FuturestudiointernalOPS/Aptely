import { deriveRoleFieldsFromFullForm } from "@/modules/roles/role-form.mapper";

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
