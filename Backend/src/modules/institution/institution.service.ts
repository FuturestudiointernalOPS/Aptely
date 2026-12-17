import crypto from "crypto";
import { createAuthenticatedClient, supabaseAdmin } from "@/config/supabase";
import { AppError } from "@/middleware/error.middleware";
import {
  effectiveRoleKey,
  loadEffectivePermissions,
  roleRank,
} from "@/middleware/permissions.middleware";
import type { AuthenticatedRequest } from "@/middleware/auth.middleware";

export type DB = ReturnType<typeof createAuthenticatedClient>;

export type MembershipStatus = "OWNER" | "ADMIN" | "ACTIVE" | "PENDING" | "SUSPENDED";

export const DEFAULT_PERSONAL_SETTINGS = {
  timezone: "UTC",
  language: "fr",
  emailNotifications: true,
  inAppNotifications: true,
  interviewReminders: true,
  defaultInterviewDuration: 60,
  interviewBufferMinutes: 15,
  workdayStart: "09:00",
  workdayEnd: "18:00",
};

// ─── Invite token security (hash + expiry) ───────────────────────────────────
/** Align with invite rotation window — product default. */
export const INVITE_TTL_DAYS = 30;

export function hashInviteToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

export function inviteExpiresAt(from: Date = new Date()): string {
  return new Date(from.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/** Fields to persist alongside a newly generated plaintext token. */
export function inviteTokenPersistFields(token: string): {
  token: string;
  token_hash: string;
  expires_at: string;
} {
  return {
    token,
    token_hash: hashInviteToken(token),
    expires_at: inviteExpiresAt(),
  };
}

export type ActiveInvitation = {
  id: string;
  institution_id: string;
  token: string;
  token_hash?: string | null;
  expires_at?: string | null;
  role_specialization: string | null;
  job_position_id: string | null;
  custom_label: string | null;
  created_at?: string;
};

function isInviteExpired(expiresAt: string | null | undefined): boolean {
  if (!expiresAt) return false; // legacy rows without expiry remain valid until rotated
  return new Date(expiresAt).getTime() < Date.now();
}

/**
 * Resolve an active (non-revoked, non-expired) invitation by plaintext token.
 * Prefer token_hash lookup; fall back to plaintext token for pre-migration rows.
 */
export async function findActiveInvitationByToken(
  token: string
): Promise<ActiveInvitation | null> {
  if (!token) return null;
  const tokenHash = hashInviteToken(token);

  const { data: byHash } = await supabaseAdmin
    .from("institution_invitations")
    .select(
      "id, institution_id, token, token_hash, expires_at, role_specialization, job_position_id, custom_label, created_at"
    )
    .eq("token_hash", tokenHash)
    .is("revoked_at", null)
    .maybeSingle();

  if (byHash) {
    if (isInviteExpired(byHash.expires_at as string | null)) return null;
    return byHash as ActiveInvitation;
  }

  const { data: byToken } = await supabaseAdmin
    .from("institution_invitations")
    .select(
      "id, institution_id, token, token_hash, expires_at, role_specialization, job_position_id, custom_label, created_at"
    )
    .eq("token", token)
    .is("revoked_at", null)
    .maybeSingle();

  if (!byToken) return null;
  if (isInviteExpired(byToken.expires_at as string | null)) return null;
  return byToken as ActiveInvitation;
}

// ─── Membership Helpers ──────────────────────────────────────────────────────

export async function getMembershipStatus(userId: string, institutionId: string, db: DB): Promise<MembershipStatus | null> {
  const { data, error } = await db
    .from("institution_members")
    .select("status")
    .eq("user_id", userId)
    .eq("institution_id", institutionId)
    .maybeSingle();

  if (error) throw new AppError(500, "Failed to load institution membership");
  if (!data?.status) return null;

  return data.status as MembershipStatus;
}

export async function assertOwner(userId: string, institutionId: string, db: DB): Promise<"OWNER"> {
  const status = await getMembershipStatus(userId, institutionId, db);
  if (status !== "OWNER") {
    throw new AppError(403, "Only institution owners can perform this action");
  }
  return "OWNER";
}

export async function assertManager(userId: string, institutionId: string, db: DB): Promise<"OWNER" | "ADMIN"> {
  const status = await getMembershipStatus(userId, institutionId, db);
  if (status !== "OWNER" && status !== "ADMIN") {
    throw new AppError(403, "Only institution managers can perform this action");
  }
  return status;
}

// ─── Permission Check (thin throw wrapper over shared RBAC resolver) ─────────

export async function checkPermission(
  userId: string,
  institutionId: string,
  permission: string,
  db: DB
): Promise<void> {
  const { membership, permissions } = await loadEffectivePermissions(userId, institutionId, db);

  if (!membership) {
    throw new AppError(403, "Access denied: not a member of this institution");
  }

  const role = effectiveRoleKey(membership);
  if (role === "OWNER") return;

  if (membership.status === "SUSPENDED" || membership.status === "PENDING") {
    throw new AppError(403, "Access denied: not an active member");
  }

  if (!permissions.includes(permission as (typeof permissions)[number])) {
    throw new AppError(
      403,
      `Permission denied: your role (${role}) does not have access to "${permission}"`
    );
  }
}

// ─── Rank Authority ──────────────────────────────────────────────────────────

export async function countOwners(institutionId: string, db: DB): Promise<number> {
  const { count, error } = await db
    .from("institution_members")
    .select("id", { count: "exact", head: true })
    .eq("institution_id", institutionId)
    .eq("status", "OWNER");

  if (error) throw new AppError(500, "Failed to verify institution ownership");
  return count ?? 0;
}

export async function getEffectiveRole(
  userId: string,
  institutionId: string,
  db: DB
): Promise<{ role: string; status: string; customRoleId: string | null } | null> {
  const { data } = await db
    .from("institution_members")
    .select("status, role_specialization, custom_role_id")
    .eq("user_id", userId)
    .eq("institution_id", institutionId)
    .maybeSingle();
  if (!data?.status) return null;
  return {
    role: (data.role_specialization as string | null) ?? (data.status as string),
    status: data.status as string,
    customRoleId: (data.custom_role_id as string | null) ?? null,
  };
}

// customRoleId / institutionId / db are kept for call-site compatibility: custom roles no
// longer exist, so the rank only depends on the (normalized) role.
export async function rankOf(
  role: string,
  _customRoleId: string | null,
  _institutionId: string,
  _db: DB
): Promise<number> {
  return roleRank(role);
}

export async function assertRankAuthority(
  actorUserId: string,
  targetUserId: string,
  institutionId: string,
  db: DB,
  newRole?: string,
  newCustomRoleId?: string | null
): Promise<void> {
  const actor = await getEffectiveRole(actorUserId, institutionId, db);
  if (!actor) throw new AppError(403, "You are not a member of this institution");
  const target = await getEffectiveRole(targetUserId, institutionId, db);
  if (!target) throw new AppError(404, "Membership not found");

  const actorRank = await rankOf(actor.role, actor.customRoleId, institutionId, db);
  const targetRank = await rankOf(target.role, target.customRoleId, institutionId, db);
  if (actorRank <= targetRank) {
    throw new AppError(403, "You cannot manage a member of equal or higher rank");
  }
  if (newRole) {
    const newRank = await rankOf(newRole, newCustomRoleId ?? null, institutionId, db);
    if (actorRank <= newRank) {
      throw new AppError(403, "You cannot assign a role at or above your own rank");
    }
  }
}

// ─── Request Helpers ─────────────────────────────────────────────────────────

// authGuard has already validated X-Workspace-Id and folded it into req.user.
export function resolveInstitutionId(req: AuthenticatedRequest): string | null {
  return (
    req.workspace?.institutionId
    ?? req.user!.activeInstitutionId
    ?? req.user!.institutionId
    ?? null
  );
}
