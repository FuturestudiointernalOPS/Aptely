import { useWorkspace } from "@/lib/workspace";

/** Company pages that only some roles may open (same rules as the sidebar entries). */
export type RestrictedCompanyPage = "team" | "permissions" | "interviews" | "applications" | "roles";

// Only two company roles exist: Owner (OWNER + ADMIN) and HR (HR_LEAD).
const OWNER_LEVEL = ["OWNER", "ADMIN"];
const ALL_COMPANY_ROLES = ["OWNER", "ADMIN", "HR_LEAD"];

const RULES: Record<RestrictedCompanyPage, { roles: string[] }> = {
  team: { roles: ALL_COMPANY_ROLES },
  // Role permissions are configured by the Owner only.
  permissions: { roles: OWNER_LEVEL },
  interviews: { roles: ALL_COMPANY_ROLES },
  applications: { roles: ALL_COMPANY_ROLES },
  roles: { roles: ALL_COMPANY_ROLES },
};

/** "loading" until the workspace is known, so a page never flashes "denied" then opens. */
export function useCompanyPageAccess(page: RestrictedCompanyPage): "loading" | "allowed" | "denied" {
  const { active, loading } = useWorkspace();
  if (loading) return "loading";
  if (active.kind !== "institution") return "denied";

  const { role_specialization: role, status } = active.membership;
  const effectiveRole = role ?? (status === "OWNER" ? "OWNER" : status === "ADMIN" ? "ADMIN" : null);
  return effectiveRole && RULES[page].roles.includes(effectiveRole) ? "allowed" : "denied";
}
