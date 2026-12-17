/**
 * RBAC tests — simplified role model.
 *
 * Aptely only keeps four roles: Super-admin (platform), Owner, HR and Candidate.
 * Inside a company that means two stored roles — OWNER / ADMIN (both "Owner") and HR_LEAD ("HR").
 * Legacy values (STANDARD_HR, RECRUITER, HIRING_MANAGER, MEMBER, CUSTOM, ACTIVE) may still be in
 * the database: normalizeRole() must fold them into HR without any data migration.
 */
import {
  ALL_PERMISSIONS,
  DEFAULT_PERMISSIONS,
  SPECIALIZATION_TO_PERSONA,
  computeEffectivePermissions,
  expandAliases,
  memberHasPermission,
  normalizeRole,
  requirePermissionOrPersonalWorkspace,
  resolvePersona,
  roleRank,
  type InstitutionPermission,
  type MembershipPermissionRow,
} from "@/middleware/permissions.middleware";
import type { Request, Response } from "express";
import type { AuthenticatedRequest } from "@/middleware/auth.middleware";

const LEGACY_ROLES = [
  "STANDARD_HR",
  "RECRUITER",
  "HIRING_MANAGER",
  "MEMBER",
  "CUSTOM",
  "ACTIVE",
] as const;

function membership(role: string, status = "ACTIVE"): MembershipPermissionRow {
  return {
    status: role === "OWNER" || role === "ADMIN" ? role : status,
    role_specialization: role,
    custom_role_id: null,
  };
}

describe("normalizeRole", () => {
  it("keeps the product roles", () => {
    expect(normalizeRole("OWNER")).toBe("OWNER");
    expect(normalizeRole("ADMIN")).toBe("ADMIN");
    expect(normalizeRole("HR_LEAD")).toBe("HR_LEAD");
  });

  it.each(LEGACY_ROLES)("folds legacy role %s into HR", (role) => {
    expect(normalizeRole(role)).toBe("HR_LEAD");
  });

  it("folds unknown / empty values into HR", () => {
    expect(normalizeRole("SOMETHING_NEW")).toBe("HR_LEAD");
    expect(normalizeRole(null)).toBe("HR_LEAD");
    expect(normalizeRole(undefined)).toBe("HR_LEAD");
  });

  it("leaves lifecycle states untouched", () => {
    expect(normalizeRole("PENDING")).toBe("PENDING");
    expect(normalizeRole("SUSPENDED")).toBe("SUSPENDED");
  });
});

describe("ROLE_RANK / roleRank", () => {
  it("orders Owner > ADMIN (owner-level) > HR", () => {
    expect(roleRank("OWNER")).toBeGreaterThan(roleRank("ADMIN"));
    expect(roleRank("ADMIN")).toBeGreaterThan(roleRank("HR_LEAD"));
  });

  it.each(LEGACY_ROLES)("legacy role %s ranks like HR", (role) => {
    expect(roleRank(role)).toBe(roleRank("HR_LEAD"));
  });

  it("treats PENDING / SUSPENDED as zero authority", () => {
    expect(roleRank("PENDING")).toBe(0);
    expect(roleRank("SUSPENDED")).toBe(0);
  });
});

describe("expandAliases — members.manage", () => {
  it("expands members.manage into granular members.*", () => {
    const expanded = expandAliases(new Set(["members.manage", "applications.view"]));
    expect(expanded.has("members.view")).toBe(true);
    expect(expanded.has("members.invite")).toBe(true);
    expect(expanded.has("members.remove")).toBe(true);
    expect(expanded.has("members.roles")).toBe(true);
    expect(expanded.has("applications.view")).toBe(true);
  });

  it("is a no-op when members.manage is absent", () => {
    const expanded = expandAliases(new Set(["members.view"]));
    expect(expanded.has("members.invite")).toBe(false);
  });
});

describe("DEFAULT_PERMISSIONS matrix", () => {
  it("only defines OWNER, ADMIN and HR_LEAD", () => {
    expect(Object.keys(DEFAULT_PERMISSIONS).sort()).toEqual(["ADMIN", "HR_LEAD", "OWNER"]);
  });

  it("OWNER and ADMIN include the members.manage umbrella", () => {
    expect(DEFAULT_PERMISSIONS.OWNER).toContain("members.manage");
    expect(DEFAULT_PERMISSIONS.ADMIN).toContain("members.manage");
  });

  it("HR runs the full recruitment pipeline", () => {
    expect(DEFAULT_PERMISSIONS.HR_LEAD).toEqual(
      expect.arrayContaining([
        "applications.view",
        "applications.decide",
        "interviews.manage",
        "offers.manage",
        "roles.create",
        "roles.update",
        "onboarding.manage",
        "communications.send",
      ])
    );
  });

  it("HR cannot administer the company (settings, payroll, member roles)", () => {
    expect(DEFAULT_PERMISSIONS.HR_LEAD).not.toContain("settings.edit");
    expect(DEFAULT_PERMISSIONS.HR_LEAD).not.toContain("payroll.manage");
    expect(DEFAULT_PERMISSIONS.HR_LEAD).not.toContain("members.manage");
    expect(DEFAULT_PERMISSIONS.HR_LEAD).not.toContain("roles.delete");
  });

  it("HR does not get compensation.manage by default (decision #5)", () => {
    expect(DEFAULT_PERMISSIONS.HR_LEAD).not.toContain("compensation.manage");
    expect(DEFAULT_PERMISSIONS.OWNER).toContain("compensation.manage");
    expect(DEFAULT_PERMISSIONS.ADMIN).toContain("compensation.manage");
  });
});

describe("computeEffectivePermissions", () => {
  it("OWNER bypasses to ALL_PERMISSIONS regardless of DB rows", () => {
    const perms = computeEffectivePermissions(membership("OWNER", "OWNER"), [
      { permission: "applications.view", granted: false },
    ]);
    expect(perms).toEqual(ALL_PERMISSIONS);
    expect(memberHasPermission(membership("OWNER", "OWNER"), null, "payroll.manage")).toBe(true);
  });

  it("ADMIN is owner-level: ALL_PERMISSIONS, not configurable", () => {
    const perms = computeEffectivePermissions(membership("ADMIN", "ADMIN"), [
      { permission: "applications.view", granted: false },
    ]);
    expect(perms).toEqual(ALL_PERMISSIONS);
    expect(perms).toContain("members.invite");
    expect(perms).toContain("payroll.manage");
  });

  it("HR uses the HR defaults when there are no DB overrides", () => {
    const perms = computeEffectivePermissions(membership("HR_LEAD"), null);
    expect(new Set(perms)).toEqual(expandAliases(new Set(DEFAULT_PERMISSIONS.HR_LEAD)));
  });

  it.each(LEGACY_ROLES)("legacy role %s gets exactly the HR permissions", (role) => {
    const legacy = computeEffectivePermissions(membership(role), null);
    const hr = computeEffectivePermissions(membership("HR_LEAD"), null);
    expect(new Set(legacy)).toEqual(new Set(hr));
  });

  it("legacy HR roles honour the HR_LEAD override rows", () => {
    const perms = computeEffectivePermissions(membership("RECRUITER"), [
      { permission: "interviews.manage", granted: true },
      { permission: "applications.view", granted: false },
    ]);
    expect(perms).toEqual(["interviews.manage"]);
  });

  it("PENDING membership yields no permissions, even with an ADMIN specialization", () => {
    const perms = computeEffectivePermissions(
      { status: "PENDING", role_specialization: "ADMIN", custom_role_id: null },
      null
    );
    expect(perms).toEqual([]);
  });

  it("SUSPENDED ADMIN / HR yield no permissions", () => {
    for (const role of ["ADMIN", "HR_LEAD", "RECRUITER"]) {
      const row = { status: "SUSPENDED", role_specialization: role, custom_role_id: null };
      expect(computeEffectivePermissions(row, null)).toEqual([]);
      expect(memberHasPermission(row, null, "applications.view")).toBe(false);
    }
  });

  it("DB override with members.manage expands aliases", () => {
    const perms = computeEffectivePermissions(membership("HR_LEAD"), [
      { permission: "members.manage", granted: true },
    ]);
    expect(perms).toEqual(
      expect.arrayContaining([
        "members.manage",
        "members.view",
        "members.invite",
        "members.remove",
        "members.roles",
      ])
    );
  });
});

describe("rank authority rules (pure)", () => {
  it("actor cannot manage equal or higher rank", () => {
    const canManage = (actor: string, target: string) => roleRank(actor) > roleRank(target);
    expect(canManage("OWNER", "ADMIN")).toBe(true);
    expect(canManage("OWNER", "HR_LEAD")).toBe(true);
    expect(canManage("ADMIN", "HR_LEAD")).toBe(true);
    expect(canManage("ADMIN", "ADMIN")).toBe(false);
    expect(canManage("HR_LEAD", "ADMIN")).toBe(false);
    expect(canManage("HR_LEAD", "HR_LEAD")).toBe(false);
    expect(canManage("HR_LEAD", "RECRUITER")).toBe(false);
  });
});

describe("requirePermissionOrPersonalWorkspace — personal workspace", () => {
  it.each(["individual", "personal", "null", ""])(
    "X-Workspace-Id %p: skips the permission and drops the company context authGuard kept",
    async (workspace) => {
      const req = {
        headers: { "x-workspace-id": workspace },
        user: { id: "hr-a", email: "hr-a@a.test", institutionId: "inst-a", activeInstitutionId: "inst-a", isSuperAdmin: false },
      } as unknown as AuthenticatedRequest;

      const err = await new Promise((resolve) => {
        void requirePermissionOrPersonalWorkspace("applications.view")(req as Request, {} as Response, resolve);
      });

      expect(err).toBeUndefined();
      expect(req.user).toMatchObject({ id: "hr-a", institutionId: undefined, activeInstitutionId: null });
    }
  );
});

describe("resolvePersona", () => {
  it.each([
    ["OWNER", "owner"],
    ["ADMIN", "owner"],
    ["HR_LEAD", "hr"],
  ])("%s → persona %s", (role, persona) => {
    expect(SPECIALIZATION_TO_PERSONA[role]).toBe(persona);
    expect(resolvePersona(role, DEFAULT_PERMISSIONS[role] ?? [])).toBe(persona);
  });

  it.each(LEGACY_ROLES)("legacy role %s → hr", (role) => {
    expect(resolvePersona(role, [])).toBe("hr");
  });
});

describe("GET /institution/me/profile contract shape (resolver)", () => {
  function buildProfilePayload(role: string, status: string, perms: InstitutionPermission[]) {
    const normalized = normalizeRole(role);
    return {
      persona: resolvePersona(normalized, perms),
      roleSpecialization: normalized,
      membershipStatus: status,
      rank: roleRank(normalized),
      permissions: perms,
      customRoleId: null as string | null,
    };
  }

  it("owner snapshot", () => {
    const payload = buildProfilePayload("OWNER", "OWNER", [...ALL_PERMISSIONS]);
    expect(payload).toMatchObject({
      persona: "owner",
      roleSpecialization: "OWNER",
      membershipStatus: "OWNER",
      rank: 100,
      customRoleId: null,
    });
    expect(payload.permissions.length).toBe(ALL_PERMISSIONS.length);
  });

  it("admin is reported as owner persona", () => {
    const perms = computeEffectivePermissions(membership("ADMIN", "ADMIN"), null);
    const payload = buildProfilePayload("ADMIN", "ADMIN", perms);
    expect(payload).toMatchObject({ persona: "owner", roleSpecialization: "ADMIN", rank: 80 });
  });

  it("a legacy HIRING_MANAGER is reported as HR", () => {
    const perms = computeEffectivePermissions(membership("HIRING_MANAGER"), null);
    const payload = buildProfilePayload("HIRING_MANAGER", "ACTIVE", perms);
    expect(payload).toMatchObject({
      persona: "hr",
      roleSpecialization: "HR_LEAD",
      membershipStatus: "ACTIVE",
      rank: 60,
    });
    expect(payload.permissions).toContain("interviews.manage");
    expect(payload.permissions).toContain("offers.manage");
  });
});
