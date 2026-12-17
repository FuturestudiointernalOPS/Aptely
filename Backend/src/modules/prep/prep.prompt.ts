import { deriveRoleFieldsFromFullForm } from "@/modules/roles/role-form.mapper";

export type PrepLocale = "fr" | "en";

// Bump whenever the prompt changes: stored briefs carry this version and older ones are regenerated.
export const PREP_PROMPT_VERSION = 2;

export interface PublicRoleContext {
  title: string;
  description: string | null;
  location: string | null;
  type: string | null;
}

type HeaderBag = Record<string, string | string[] | undefined>;

function firstHeader(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value ?? "").toString().trim().toLowerCase();
}

export function resolvePrepLocale(headers: HeaderBag): PrepLocale {
  const explicit = firstHeader(headers["x-locale"]);
  if (explicit === "en" || explicit === "fr") return explicit;
  const accept = firstHeader(headers["accept-language"]);
  if (accept.startsWith("en")) return "en";
  return "fr";
}

// Same fields as the public offer DTO (roles.public.controller getPublicRole): never the internal Role DNA.
export function extractPublicRoleContext(fullForm: Record<string, unknown>): PublicRoleContext {
  const derived = deriveRoleFieldsFromFullForm(fullForm);
  return {
    title: derived.title,
    description: derived.description,
    location: derived.location,
    type: derived.type,
  };
}

export function isPrepBriefCurrent(row: { brief?: unknown } | null | undefined, locale: PrepLocale): boolean {
  const brief = row?.brief;
  if (!brief || typeof brief !== "object") return false;
  const meta = brief as { prompt_version?: unknown; locale?: unknown };
  return meta.prompt_version === PREP_PROMPT_VERSION && meta.locale === locale;
}

export function buildPrepPrompt(ctx: {
  role: PublicRoleContext;
  institutionName: string;
  profile: Record<string, unknown>;
  skillProofs: unknown[];
  workEvidence: unknown[];
  locale: PrepLocale;
}): string {
  const languageRules = ctx.locale === "fr"
    ? `- Write every text value in French.
- Address the candidate directly in the second person using the formal "vous" (never "tu", never the third person).`
    : `- Write every text value in English.
- Address the candidate directly in the second person ("you"), never in the third person.`;

  const publicOffer = {
    title: ctx.role.title,
    company: ctx.institutionName,
    location: ctx.role.location,
    contract_type: ctx.role.type,
    description: ctx.role.description,
  };

  return `You are an expert career coach helping a candidate prepare for a job interview.

PUBLIC JOB OFFER (the only information available about the role):
${JSON.stringify(publicOffer, null, 2).substring(0, 4000)}

CANDIDATE PROFILE:
${JSON.stringify({ headline: ctx.profile.headline, bio: ctx.profile.bio, skills: ctx.profile.skills, experience: ctx.profile.experience, education: ctx.profile.education, certifications: ctx.profile.certifications, languages: ctx.profile.languages }, null, 2).substring(0, 4000)}

CANDIDATE SKILL PROOFS (verified evidence):
${JSON.stringify(ctx.skillProofs, null, 2).substring(0, 2000)}

CANDIDATE WORK EVIDENCE:
${JSON.stringify(ctx.workEvidence, null, 2).substring(0, 2000)}

RULES:
${languageRules}
- Base everything about the role only on the public job offer above. Do not invent requirements, evaluation criteria, salary or responsibilities that are not stated in it; when the offer is vague, say so and stay general.

Generate a personalized interview preparation guide. Return ONLY valid JSON with this exact schema:
{
  "overview": "2-3 sentence summary of the role and key success factors",
  "strengths": ["3-5 specific strengths the candidate has for THIS role"],
  "gaps": ["2-4 areas the candidate should prepare or study before the interview"],
  "action_items": ["3-5 concrete preparation steps the candidate should take"],
  "questions": [
    {
      "question": "Likely interview question text",
      "category": "technical|behavioral|situational|culture",
      "guidance": "How to approach this question and what to emphasize based on the candidate profile"
    }
  ]
}

Keep the "category" values exactly as listed (in English). Generate 8-10 questions. Focus on the skills and responsibilities stated in the public job offer. Make guidance specific to this candidate's actual background.`;
}
