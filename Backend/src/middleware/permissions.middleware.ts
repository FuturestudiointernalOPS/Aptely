import { Response, NextFunction } from "express";
import { supabaseAdmin } from "@/config/supabase";
import { AppError } from "@/middleware/error.middleware";
import { asyncHandler } from "@/utils/helpers";
import {
  isPersonalWorkspaceRequest,
  type AuthenticatedRequest,
} from "@/middleware/auth.middleware";

export type InstitutionPermission =
  | "roles.create"
  | "roles.update"
  | "roles.delete"
  | "applications.view"
  | "applications.decide"
  | "offers.manage"
  | "communications.send"
  | "analytics.view"
  | "interviews.manage"
  | "onboarding.manage"
  // Members — granular (members.manage kept as an umbrella alias, see expandAliases)
  | "members.manage"
  | "members.view"
  | "members.invite"
  | "members.remove"
  | "members.roles"
  // Institution settings
  | "settings.edit"
  // Modules à venir
  | "employees.view"
  | "employees.manage"
  | "payroll.view"
  | "payroll.manage"
  // Phase 4 — Staff Management
  | "goals.view"
  | "goals.manage"
  | "retention.view"
  | "learning.manage"
  | "compensation.manage";

/** Full ordered list of assignable permissions (source of truth for the UI editor). */
export const ALL_PERMISSIONS: InstitutionPermission[] = [
  "roles.create", "roles.update", "roles.delete",
  "applications.view", "applications.decide",
  "interviews.manage", "offers.manage", "onboarding.manage",
  "communications.send", "analytics.view",
  "members.view", "members.invite", "members.remove", "members.roles",
  "settings.edit",
  "employees.view", "employees.manage",
  "payroll.view", "payroll.manage",
  "goals.view", "goals.manage",
  "retention.view",
  "learning.manage",
  "compensation.manage",
];

/**
 * Product roles inside a company (workspace) — the ONLY ones Aptely exposes:
 *   OWNER    → "Owner"   (the creator; transferable, never assignable directly)
 *   ADMIN    → "Owner"   (owner-level: all permissions; stored as ADMIN for compatibility)
 *   HR_LEAD  → "HR"      (every other active member, see normalizeRole)
 * Super-admin (platform) and candidate (personal workspace) live outside this model.
 *
 * Legacy values (STANDARD_HR, RECRUITER, HIRING_MANAGER, MEMBER, CUSTOM, ACTIVE) may still sit in
 * the database. They are NOT migrated: normalizeRole() folds them into HR at read time, so no
 * destructive migration is required and the change is reversible.
 */
export type ProductRole = "OWNER" | "ADMIN" | "HR_LEAD";

/**
 * Fold any stored role (role_specialization or legacy status) into the product roles.
 * PENDING / SUSPENDED are lifecycle states, not roles, and are returned unchanged.
 */
export function normalizeRole(role?: string | null): ProductRole | "PENDING" | "SUSPENDED" {
  if (role === "OWNER") return "OWNER";
  if (role === "ADMIN") return "ADMIN";
  if (role === "PENDING" || role === "SUSPENDED") return role;
  return "HR_LEAD";
}

/**
 * Role authority ranks. A member can only manage (change role / suspend / remove)
 * another member of STRICTLY lower rank, and can only assign a role of strictly
 * lower rank than their own. OWNER is assigned only through transfer-ownership.
 *
 * Single source of truth — do not duplicate in institution.service / controllers.
 */
export const ROLE_RANK: Record<string, number> = {
  OWNER: 100,
  ADMIN: 80,
  HR_LEAD: 60,
  PENDING: 0,
  SUSPENDED: 0,
};

/** Rank of a stored role or legacy status, after folding it into the product roles. */
export function roleRank(role?: string | null): number {
  if (!role) return 0;
  return ROLE_RANK[normalizeRole(role)];
}

/** members.manage is a legacy umbrella → expands to every granular members.* permission. */
export function expandAliases(perms: Set<string>): Set<string> {
  if (perms.has("members.manage")) {
    perms.add("members.view");
    perms.add("members.invite");
    perms.add("members.remove");
    perms.add("members.roles");
  }
  return perms;
}

// ─── Shared membership → effective permissions (source of truth) ─────────────

export type MembershipPermissionRow = {
  status: string;
  role_specialization?: string | null;
  custom_role_id?: string | null;
};

export type RolePermissionRow = {
  permission: string;
  granted: boolean;
};

/** Prefer role_specialization (post-refactor); fall back to legacy status. */
export function effectiveRoleKey(membership: MembershipPermissionRow): string {
  return (membership.role_specialization as string | null) ?? membership.status;
}

/**
 * Key used in institution_role_permissions: the normalized product role
 * (OWNER / ADMIN / HR_LEAD). Custom roles no longer exist.
 */
export function permissionLookupKey(role: string, _customRoleId?: string | null): string {
  return normalizeRole(role);
}

/**
 * Pure resolution of the granted permission set for a membership.
 * OWNER and ADMIN (both shown as "Owner") → every assignable permission;
 * PENDING/SUSPENDED → none;
 * HR (every other role) → explicit DB grants for HR_LEAD if present, otherwise the HR defaults.
 */
export function computeEffectivePermissions(
  membership: MembershipPermissionRow,
  customRows?: RolePermissionRow[] | null
): InstitutionPermission[] {
  const role = normalizeRole(effectiveRoleKey(membership));

  // OWNER always has all permissions — no override possible.
  if (role === "OWNER") return [...ALL_PERMISSIONS];

  // Suspended/pending members have no permissions regardless of role (an ADMIN included).
  if (
    role === "PENDING" ||
    role === "SUSPENDED" ||
    membership.status === "SUSPENDED" ||
    membership.status === "PENDING"
  ) {
    return [];
  }

  // ADMIN is owner-level: every permission, not configurable.
  if (role === "ADMIN") return [...ALL_PERMISSIONS];

  const granted: Set<string> =
    customRows && customRows.length > 0
      ? new Set(customRows.filter((p) => p.granted).map((p) => p.permission as string))
      : new Set<string>(DEFAULT_PERMISSIONS.HR_LEAD);

  return Array.from(expandAliases(granted)) as InstitutionPermission[];
}

export function memberHasPermission(
  membership: MembershipPermissionRow,
  customRows: RolePermissionRow[] | null | undefined,
  permission: string
): boolean {
  return computeEffectivePermissions(membership, customRows).includes(
    permission as InstitutionPermission
  );
}

// ─── Personas ────────────────────────────────────────────────────────────────
// Aptely exposes two company personas: "owner" (OWNER + ADMIN) and "hr" (everyone else).
// Super-admin and candidate are outside the institution model.

export type InstitutionPersona = "owner" | "hr";

/** Built-in specialization → persona. Anything not listed is "hr" (see normalizeRole). */
export const SPECIALIZATION_TO_PERSONA: Record<string, InstitutionPersona> = {
  OWNER: "owner",
  ADMIN: "owner",
  HR_LEAD: "hr",
};

/** Persona of a stored role: owner-level roles → "owner", every other role → "hr". */
export function resolvePersona(
  roleSpecialization: string | null | undefined,
  _permissions: readonly string[] = []
): InstitutionPersona {
  const role = normalizeRole(roleSpecialization);
  return role === "OWNER" || role === "ADMIN" ? "owner" : "hr";
}

// Default permissions per product role — used when no custom config is set.
// Only OWNER, ADMIN (owner-level) and HR_LEAD (= "HR") exist; every legacy role resolves to
// HR_LEAD through normalizeRole(), so this table is the single place HR rights are defined.
// HR_LEAD is a superset of what the former STANDARD_HR / RECRUITER / HIRING_MANAGER had.
export const DEFAULT_PERMISSIONS: Record<string, InstitutionPermission[]> = {
  OWNER: [
    "roles.create", "roles.update", "roles.delete",
    "applications.view", "applications.decide",
    "offers.manage", "communications.send",
    "analytics.view", "members.manage",
    "interviews.manage", "onboarding.manage",
    "settings.edit",
    "employees.view", "employees.manage",
    "payroll.view", "payroll.manage",
    "goals.view", "goals.manage",
    "retention.view", "learning.manage", "compensation.manage",
  ],
  ADMIN: [
    "roles.create", "roles.update", "roles.delete",
    "applications.view", "applications.decide",
    "offers.manage", "communications.send",
    "analytics.view", "members.manage",
    "interviews.manage", "onboarding.manage",
    "settings.edit",
    "employees.view", "employees.manage",
    "payroll.view", "payroll.manage",
    "goals.view", "goals.manage",
    "retention.view", "learning.manage", "compensation.manage",
  ],
  // Decision #5 (audit 2026-12-10): HR must not manage compensation/salaries by default.
  HR_LEAD: [
    "roles.create", "roles.update",
    "applications.view", "applications.decide",
    "offers.manage", "communications.send",
    "analytics.view",
    "interviews.manage", "onboarding.manage",
    "members.view", "employees.view", "employees.manage",
    "goals.view", "goals.manage",
    "retention.view", "learning.manage",
  ],
};

/**
 * Load membership + role-permission rows, then resolve the effective set.
 * Shared by middleware (boolean) and institution.service (throwing) checkPermission.
 */
export async function loadEffectivePermissions(
  userId: string,
  institutionId: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- supabaseAdmin | authenticated client
  db: { from: (table: string) => any } = supabaseAdmin
): Promise<{
  membership: MembershipPermissionRow | null;
  permissions: InstitutionPermission[];
}> {
  const { data: membership } = await db
    .from("institution_members")
    .select("status, role_specialization, custom_role_id")
    .eq("user_id", userId)
    .eq("institution_id", institutionId)
    .maybeSingle();

  if (!membership) {
    return { membership: null, permissions: [] };
  }

  const row = membership as MembershipPermissionRow;
  const role = effectiveRoleKey(row);

  if (role === "OWNER") {
    return { membership: row, permissions: computeEffectivePermissions(row, null) };
  }
  if (row.status === "SUSPENDED" || row.status === "PENDING") {
    return { membership: row, permissions: [] };
  }

  // ADMIN is owner-level and not configurable: no need to read overrides.
  if (normalizeRole(role) === "ADMIN") {
    return { membership: row, permissions: computeEffectivePermissions(row, null) };
  }

  const lookupRole = permissionLookupKey(role);
  const { data: custom } = await db
    .from("institution_role_permissions")
    .select("permission, granted")
    .eq("institution_id", institutionId)
    .eq("role", lookupRole);

  return {
    membership: row,
    permissions: computeEffectivePermissions(row, (custom as RolePermissionRow[] | null) ?? null),
  };
}

export async function checkPermission(
  userId: string,
  institutionId: string,
  permission: InstitutionPermission
): Promise<boolean> {
  const { membership, permissions } = await loadEffectivePermissions(
    userId,
    institutionId,
    supabaseAdmin
  );
  if (!membership) return false;
  return permissions.includes(permission);
}

// Express middleware factory
export function requirePermission(permission: InstitutionPermission) {
  return asyncHandler(async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const user = req.user!;

    // authGuard already resolved the request's workspace (X-Workspace-Id validated
    // against memberships) into user.institutionId / activeInstitutionId. Check the
    // permission on that same institution the controllers will read and write —
    // never on the raw header, or a permission held in one workspace would unlock
    // data in another.
    const institutionId =
      req.workspace?.institutionId
      ?? user.activeInstitutionId
      ?? user.institutionId
      ?? null;

    if (!institutionId) throw new AppError(403, "You are not linked to any institution");

    const allowed = await checkPermission(user.id, institutionId, permission);
    if (!allowed) {
      throw new AppError(403, `Permission denied: ${permission}`);
    }
    next();
  });
}

/**
 * HR permission gate, OR pass-through for personal workspace.
 * Controllers must still enforce ownership (e.g. candidate_id === user.id).
 * Used so talents can call GET /applications/:id without applications.view.
 */
export function requirePermissionOrPersonalWorkspace(permission: InstitutionPermission) {
  return asyncHandler(async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (isPersonalWorkspaceRequest(req)) {
      // authGuard falls back to the JWT institution for a personal or empty X-Workspace-Id:
      // drop it, or a handler could act on that company with the permission skipped here.
      req.user = { ...req.user!, institutionId: undefined, activeInstitutionId: null };
      next();
      return;
    }

    const user = req.user!;
    const institutionId =
      req.workspace?.institutionId
      ?? user.activeInstitutionId
      ?? user.institutionId
      ?? null;

    if (!institutionId) throw new AppError(403, "You are not linked to any institution");

    const allowed = await checkPermission(user.id, institutionId, permission);
    if (!allowed) {
      throw new AppError(403, `Permission denied: ${permission}`);
    }
    next();
  });
}
