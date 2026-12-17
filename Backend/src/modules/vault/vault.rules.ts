export type SkillBadgeLevel = "DECLARED" | "DOCUMENTED" | "VERIFIED";

export interface SkillBadge {
  skill_name: string;
  level: SkillBadgeLevel;
  proof_count: number;
  verified_endorsements: number;
}

interface ProofForBadge {
  skill_name: string;
  proof_type: string;
}

interface EndorsementForBadge {
  dimension: string;
  status: string;
  email_sent_at?: string | null;
}

const LEVEL_RANK: Record<SkillBadgeLevel, number> = { VERIFIED: 0, DOCUMENTED: 1, DECLARED: 2 };

/** Lowercase, trim and drop "+tag" so me+ref@x.com is recognised as me@x.com. */
export function normalizeEmail(email: string): string {
  const [local = "", domain = ""] = email.trim().toLowerCase().split("@");
  return `${local.split("+")[0]}@${domain}`;
}

/**
 * Submitted through a link that was emailed to the endorser and never shown to the
 * candidate: only the owner of that inbox could have filled it in.
 */
export function isVerifiedEndorsement(e: { status: string; email_sent_at?: string | null }): boolean {
  return e.status === "SUBMITTED" && Boolean(e.email_sent_at);
}

const skillKey = (name: string) => name.trim().toLowerCase();

/**
 * Déclaré = 1 proof · Documenté = 2+ proofs or a file · Vérifié = at least one verified
 * endorsement whose dimension names the skill.
 */
export function computeSkillBadges(
  proofs: ProofForBadge[],
  endorsements: EndorsementForBadge[]
): SkillBadge[] {
  const skills = new Map<string, { name: string; proofs: number; hasFile: boolean; verified: number }>();
  const entry = (name: string) => {
    const key = skillKey(name);
    let current = skills.get(key);
    if (!current) {
      current = { name: name.trim(), proofs: 0, hasFile: false, verified: 0 };
      skills.set(key, current);
    }
    return current;
  };

  for (const proof of proofs) {
    if (!proof.skill_name?.trim()) continue;
    const skill = entry(proof.skill_name);
    skill.proofs += 1;
    if (proof.proof_type === "FILE") skill.hasFile = true;
  }
  for (const endorsement of endorsements) {
    if (!endorsement.dimension?.trim() || !isVerifiedEndorsement(endorsement)) continue;
    entry(endorsement.dimension).verified += 1;
  }

  return [...skills.values()]
    .map((s): SkillBadge => ({
      skill_name: s.name,
      level: s.verified > 0 ? "VERIFIED" : s.proofs >= 2 || s.hasFile ? "DOCUMENTED" : "DECLARED",
      proof_count: s.proofs,
      verified_endorsements: s.verified,
    }))
    .sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || a.skill_name.localeCompare(b.skill_name));
}
