import {
  buildPrepPrompt,
  extractPublicRoleContext,
  isPrepBriefCurrent,
  resolvePrepLocale,
  PREP_PROMPT_VERSION,
} from "@/modules/prep/prep.prompt";

const fullForm = {
  name_role: "Développeur Backend Senior",
  description: "Vous rejoindrez l'équipe plateforme pour construire nos API.",
  location: "Paris",
  contractType: "CDI",
  scorecard: [{ criterion: "SECRET_SCORECARD_CRITERION", weight: 40 }],
  dealBreakers: ["SECRET_DEAL_BREAKER"],
  salaryRange: { min: 99999, max: 123456 },
  internalNotes: "SECRET_INTERNAL_NOTE",
  hiringManagerNotes: "SECRET_HM_NOTE",
};

function buildFor(locale: "fr" | "en") {
  return buildPrepPrompt({
    role: extractPublicRoleContext(fullForm),
    institutionName: "Acme",
    profile: { headline: "Ingénieure backend" },
    skillProofs: [],
    workEvidence: [],
    locale,
  });
}

describe("prep brief prompt", () => {
  it("only exposes public role fields to the model", () => {
    const prompt = buildFor("fr");

    expect(prompt).toContain("Développeur Backend Senior");
    expect(prompt).toContain("Vous rejoindrez l'équipe plateforme");
    expect(prompt).toContain("Paris");
    expect(prompt).toContain("CDI");

    for (const leaked of [
      "SECRET_SCORECARD_CRITERION",
      "SECRET_DEAL_BREAKER",
      "99999",
      "123456",
      "SECRET_INTERNAL_NOTE",
      "SECRET_HM_NOTE",
      "scorecard",
      "dealBreakers",
      "salaryRange",
      "ROLE DNA",
    ]) {
      expect(prompt).not.toContain(leaked);
    }
  });

  it("imposes French and formal address (vous) for fr locale", () => {
    const prompt = buildFor("fr");
    expect(prompt).toMatch(/French/);
    expect(prompt).toMatch(/"vous"/);
    expect(prompt).toMatch(/second person/i);
    expect(prompt).toMatch(/Do not invent/i);
  });

  it("imposes English for en locale", () => {
    const prompt = buildFor("en");
    expect(prompt).toMatch(/Write every text value in English/);
    expect(prompt).not.toMatch(/"vous"/);
  });
});

describe("resolvePrepLocale", () => {
  it("prefers x-locale, then Accept-Language, defaulting to fr", () => {
    expect(resolvePrepLocale({ "x-locale": "en" })).toBe("en");
    expect(resolvePrepLocale({ "x-locale": "fr", "accept-language": "en-US" })).toBe("fr");
    expect(resolvePrepLocale({ "accept-language": "en-US,en;q=0.9" })).toBe("en");
    expect(resolvePrepLocale({ "accept-language": "de-DE" })).toBe("fr");
    expect(resolvePrepLocale({})).toBe("fr");
  });
});

describe("isPrepBriefCurrent", () => {
  it("rejects briefs generated with the legacy prompt or another locale", () => {
    expect(isPrepBriefCurrent(null, "fr")).toBe(false);
    expect(isPrepBriefCurrent({ brief: { overview: "old" } }, "fr")).toBe(false);
    expect(isPrepBriefCurrent({ brief: { prompt_version: PREP_PROMPT_VERSION, locale: "en" } }, "fr")).toBe(false);
    expect(isPrepBriefCurrent({ brief: { prompt_version: PREP_PROMPT_VERSION, locale: "fr" } }, "fr")).toBe(true);
  });
});
