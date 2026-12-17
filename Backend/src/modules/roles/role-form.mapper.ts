type UnknownRecord = Record<string, unknown>;
type ApplicationFormField = {
  id: string;
  type: string;
  label: string;
  required: boolean;
};

function firstNonEmptyString(source: UnknownRecord | undefined, keys: string[]): string | null {
  if (!source) return null;

  for (const key of keys) {
    const value = source[key];
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length > 0) return trimmed;
    }
  }

  return null;
}

function asRecord(value: unknown): UnknownRecord | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return value as UnknownRecord;
}

function pickNestedString(source: UnknownRecord | undefined, parents: string[], keys: string[]): string | null {
  if (!source) return null;

  for (const parentKey of parents) {
    const parent = asRecord(source[parentKey]);
    const found = firstNonEmptyString(parent, keys);
    if (found) return found;
  }

  return null;
}

function normalizeEndDate(input: string | null): string | null {
  if (!input) return null;
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed.getTime() <= 0) return null;

  return input;
}

function buildLocation(fullForm?: UnknownRecord): string | null {
  if (!fullForm) return null;

  const directLocation = firstNonEmptyString(fullForm, ["localisation", "location"]);
  if (directLocation) return directLocation;

  const country = firstNonEmptyString(fullForm, ["country"])
    ?? pickNestedString(fullForm, ["identity", "location"], ["country"]);
  const city = firstNonEmptyString(fullForm, ["city"])
    ?? pickNestedString(fullForm, ["identity", "location"], ["city"]);

  // Filter generic "other" placeholder values — only show meaningful location strings
  const isOther = (v: string) => ["other", "autre", "other - other"].includes(v.toLowerCase().trim());
  const cleanCountry = country && !isOther(country) ? country : null;
  const cleanCity = city && !isOther(city) ? city : null;
  if (cleanCountry && cleanCity) return `${cleanCountry} - ${cleanCity}`;
  return cleanCountry ?? cleanCity ?? null;
}

function buildApplicationForm(fullForm?: UnknownRecord): ApplicationFormField[] | null {
  if (!fullForm) return null;

  const customQuestionsRaw =
    firstNonEmptyString(fullForm, ["customFormQuestions"])
    ?? pickNestedString(fullForm, ["ai", "form"], ["customFormQuestions", "questionsText"])
    ?? "";

  const fromText = customQuestionsRaw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((label, index) => ({
      id: `custom_idx_${index}`,
      type: "textarea",
      label,
      required: true,
    }));

  if (fromText.length > 0) return fromText;

  const questions = fullForm.questions;
  if (Array.isArray(questions)) {
    const normalized = questions
      .map((question, index) => {
        if (!question || typeof question !== "object") return null;
        const questionRecord = question as UnknownRecord;
        const label = firstNonEmptyString(questionRecord, ["label", "question", "text"]);
        if (!label) return null;

        return {
          id: typeof questionRecord.id === "string" ? questionRecord.id : `custom_idx_${index}`,
          type: typeof questionRecord.type === "string" ? questionRecord.type : "textarea",
          label,
          required: Boolean(questionRecord.required ?? true),
        };
      })
      .filter((item): item is ApplicationFormField => item !== null);

    return normalized.length > 0 ? normalized : null;
  }

  return null;
}

export type PublicOfferSkill = {
  name: string;
  importance: string | null;
};

export type PublicOfferSalaryRange = {
  min: string;
  max: string;
  currency: string;
};

function normalizeSkillName(skill: unknown): string | null {
  if (typeof skill === "string") {
    const trimmed = skill.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (skill && typeof skill === "object" && !Array.isArray(skill)) {
    const record = skill as UnknownRecord;
    const name = firstNonEmptyString(record, ["name", "skillName", "label"]);
    return name;
  }
  return null;
}

function normalizeSkillImportance(skill: unknown): string | null {
  if (!skill || typeof skill !== "object" || Array.isArray(skill)) return null;
  const record = skill as UnknownRecord;
  const importance = firstNonEmptyString(record, ["importance", "priority", "level"]);
  return importance;
}

function buildWorkMode(fullForm?: UnknownRecord): string | null {
  if (!fullForm) return null;

  const remoteRule = firstNonEmptyString(fullForm, ["remoteRule", "remotePolicy", "workMode", "work_mode"]);
  if (!remoteRule) {
    return pickNestedString(fullForm, ["constraints", "identity"], ["remoteRule", "remotePolicy", "workMode"]);
  }
  if (remoteRule.toLowerCase() === "other") {
    const other =
      firstNonEmptyString(fullForm, ["remoteRuleOther", "remote_policy_other"])
      ?? pickNestedString(fullForm, ["constraints"], ["remoteRuleOther"]);
    return other ?? null;
  }
  return remoteRule;
}

function buildSalaryRange(fullForm?: UnknownRecord): PublicOfferSalaryRange | null {
  if (!fullForm) return null;

  const min =
    firstNonEmptyString(fullForm, ["salaryMin", "salary_min"])
    ?? pickNestedString(fullForm, ["constraints"], ["salaryMin", "salary_min"]);
  const max =
    firstNonEmptyString(fullForm, ["salaryMax", "salary_max"])
    ?? pickNestedString(fullForm, ["constraints"], ["salaryMax", "salary_max"]);
  if (!min || !max) return null;

  const currency =
    firstNonEmptyString(fullForm, ["salaryCurrency", "salary_currency"])
    ?? pickNestedString(fullForm, ["constraints"], ["salaryCurrency", "salary_currency"])
    ?? "EUR";

  return { min, max, currency };
}

function buildPublicSkills(fullForm?: UnknownRecord): PublicOfferSkill[] {
  if (!fullForm || !Array.isArray(fullForm.skills)) return [];

  return fullForm.skills
    .map((skill) => {
      const name = normalizeSkillName(skill);
      if (!name) return null;
      return {
        name,
        importance: normalizeSkillImportance(skill),
      };
    })
    .filter((item): item is PublicOfferSkill => item !== null);
}

/** Fields safe to expose on the public job offer (no internal Role DNA). */
export function derivePublicOfferFieldsFromFullForm(fullForm?: UnknownRecord): {
  skills: PublicOfferSkill[];
  work_mode: string | null;
  salary_range: PublicOfferSalaryRange | null;
  success_6_months: string | null;
  team_size: string | null;
  reporting_to: string | null;
} {
  const success6 =
    firstNonEmptyString(fullForm, ["success6Month", "success6Months", "success_6_months"])
    ?? pickNestedString(fullForm, ["mission", "context"], ["success6Month", "success6Months"]);
  const teamSize =
    firstNonEmptyString(fullForm, ["teamSize", "team_size"])
    ?? pickNestedString(fullForm, ["constraints", "teamContext"], ["teamSize", "team_size", "size"]);
  const reportingTo =
    firstNonEmptyString(fullForm, ["reportingTo", "reportsTo", "reporting_to"])
    ?? pickNestedString(fullForm, ["constraints", "teamContext"], ["reportingTo", "reportsTo"]);

  return {
    skills: buildPublicSkills(fullForm),
    work_mode: buildWorkMode(fullForm),
    salary_range: buildSalaryRange(fullForm),
    success_6_months: success6,
    team_size: teamSize,
    reporting_to: reportingTo,
  };
}

export function deriveRoleFieldsFromFullForm(fullForm?: UnknownRecord): {
  title: string;
  description: string | null;
  location: string | null;
  type: string | null;
  endDate: string | null;
  applicationForm: ApplicationFormField[] | null;
} {
  const title = (
    firstNonEmptyString(fullForm, ["name_role", "title", "roleTitle", "jobTitle", "positionTitle"])
    ?? pickNestedString(fullForm, ["identity", "role", "job"], ["title", "roleTitle", "jobTitle"])
  )
    ?? "Untitled Role";

  const description =
    firstNonEmptyString(fullForm, ["description", "mission90Day", "mission"])
    ?? pickNestedString(fullForm, ["mission", "context"], ["description", "summary", "mission90Day"]);
  const location = buildLocation(fullForm);
  const type =
    firstNonEmptyString(fullForm, ["type", "contractType", "employmentType"])
    ?? pickNestedString(fullForm, ["identity", "constraints"], ["type", "contractType", "employmentType"]);
  const rawEndDate =
    firstNonEmptyString(fullForm, ["end_date", "decisionTime", "endDate", "deadline"])
    ?? pickNestedString(fullForm, ["posture", "constraints", "timeline"], ["decisionTime", "endDate", "deadline"]);
  const endDate = normalizeEndDate(rawEndDate);
  const applicationForm = buildApplicationForm(fullForm);

  return {
    title,
    description,
    location,
    type,
    endDate,
    applicationForm,
  };
}

/** ACTIVE and (no end date, or end date still today inclusive). */
export function isRoleOpenForApplications(
  status: string | null | undefined,
  endDate: string | null | undefined,
): boolean {
  if (status !== "ACTIVE") return false;
  if (!endDate) return true;
  const end = new Date(endDate);
  if (Number.isNaN(end.getTime())) return true;
  const endOfDay = new Date(end);
  endOfDay.setHours(23, 59, 59, 999);
  return Date.now() <= endOfDay.getTime();
}
