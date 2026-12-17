import { API, individualPublicProfileApi, mkApiPath, type ApiPath } from "@/lib/routes";

export type SkillBadgeLevel = "DECLARED" | "DOCUMENTED" | "VERIFIED";

export interface SkillBadge {
  skill_name: string;
  level: SkillBadgeLevel;
  proof_count: number;
  verified_endorsements: number;
}

export interface PublicProfileLink {
  active: boolean;
  token?: string;
  share_url?: string;
  expires_at?: string;
  include_cv?: boolean;
}

export const vaultMyBadgesApi: ApiPath = mkApiPath(`${API.vault}/me/badges`);

export const individualsMyDataExportApi: ApiPath = mkApiPath(`${API.individuals}/me/data-export`);

/** Browser URL of the opted-in CV, served by the backend through the public token via the Next.js proxy. */
export const publicProfileCvHref = (token: string): string =>
  `/api/backend${individualPublicProfileApi(token)}/cv`;

export const SKILL_BADGE_LABELS: Record<SkillBadgeLevel, { key: string; fallback: string }> = {
  DECLARED: { key: "individual.vault.badge.declared", fallback: "Déclaré" },
  DOCUMENTED: { key: "individual.vault.badge.documented", fallback: "Documenté" },
  VERIFIED: { key: "individual.vault.badge.verified", fallback: "Vérifié" },
};

export const SKILL_BADGE_CLASSES: Record<SkillBadgeLevel, string> = {
  DECLARED: "bg-[var(--bg-raised)] text-[var(--text-muted)] border border-[var(--border)]",
  DOCUMENTED: "bg-amber-400/10 text-amber-400 border border-amber-400/20",
  VERIFIED: "bg-emerald-400/10 text-emerald-400 border border-emerald-400/20",
};
