/**
 * Pure access rules shared by the edge middleware (session presence) and the client
 * layouts (role checks). No React, no browser APIs: safe to import from middleware.ts.
 */

import { getLocaleFromPathname, localizePath, removeLocalePrefix, DEFAULT_LOCALE } from "@/lib/i18n";
import {
  ROUTES,
  createAuthRedirect,
  interviewBookPrefix,
  offerSignHRPrefix,
} from "@/lib/routes";

/** httpOnly cookies set by /api/auth/* on the frontend domain; either one means a session may exist. */
export const SESSION_COOKIE_NAMES = ["hr_access_token", "hr_refresh_token"] as const;

const PROTECTED_PREFIXES = ["/company", "/candidate", "/admin"];

// Token pages e-mailed to people who have no account (referees, candidates).
const PUBLIC_TOKEN_PREFIXES = [ROUTES.candidate.endorse, offerSignHRPrefix, interviewBookPrefix];

/** Pages reachable by a signed-in user who does not belong to any company yet. */
const COMPANY_SETUP_PREFIXES = [
  ROUTES.company.settings.onboarding,
  ROUTES.company.settings.create,
  ROUTES.company.settings.join,
  ROUTES.company.settings.accessStatus,
  ROUTES.company.settings.waitingApproval,
];

function startsWithSegment(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/** `path` without locale prefix. True for the signed-in spaces, except public token pages. */
export function isProtectedAppPath(path: string): boolean {
  if (PUBLIC_TOKEN_PREFIXES.some((p) => startsWithSegment(path, p))) return false;
  return PROTECTED_PREFIXES.some((p) => startsWithSegment(path, p));
}

/** Localized login URL that sends the user back to `returnTo` (path + query) after signing in. */
export function loginRedirectPath(returnTo: string): string {
  const locale = getLocaleFromPathname(returnTo) ?? DEFAULT_LOCALE;
  return localizePath(createAuthRedirect(returnTo), locale);
}

export type AuthGuardAction = { type: "allow" } | { type: "redirect"; location: string };

/**
 * Middleware decision from cookie presence only (the token is never decoded here).
 * Session cookies are SameSite=Strict: a cross-site navigation (link in an e-mail)
 * does not carry them even for a signed-in user, so it is left to the client guard.
 */
export function resolveAuthGuard({
  pathname,
  search = "",
  hasSessionCookie,
  secFetchSite,
}: {
  pathname: string;
  search?: string;
  hasSessionCookie: boolean;
  secFetchSite?: string | null;
}): AuthGuardAction {
  if (hasSessionCookie) return { type: "allow" };
  if (!isProtectedAppPath(removeLocalePrefix(pathname))) return { type: "allow" };
  if (secFetchSite === "cross-site") return { type: "allow" };
  return { type: "redirect", location: loginRedirectPath(`${pathname}${search}`) };
}

export type SpaceAccess = "loading" | "allowed" | "denied";

/** Company space: any company membership is enough here; finer role rules stay in RequireCompanyAccess. */
export function resolveCompanySpaceAccess({
  path,
  workspaceLoading,
  activeKind,
}: {
  path: string;
  workspaceLoading: boolean;
  activeKind: "personal" | "institution";
}): SpaceAccess {
  if (!isProtectedAppPath(path)) return "allowed";
  if (COMPANY_SETUP_PREFIXES.some((p) => startsWithSegment(path, p))) return "allowed";
  if (workspaceLoading) return "loading";
  return activeKind === "institution" ? "allowed" : "denied";
}

export type AdminAccess = "allowed" | "login" | "denied" | "error";

/** Admin space, from the apiFetch result of the super-admin stats probe. */
export function resolveAdminAccess(res: unknown): AdminAccess {
  if (res === null || res === undefined) return "error";
  if (typeof res === "object" && "isAuthError" in res) return "login";
  if (typeof res === "object" && "isPermissionError" in res) return "denied";
  return "allowed";
}

/** Where a user lands from an "access denied" screen. */
export function homePathFor({
  isSuperAdmin,
  hasCompany,
}: {
  isSuperAdmin?: boolean;
  hasCompany: boolean;
}): string {
  if (hasCompany) return ROUTES.company.dashboard;
  if (isSuperAdmin) return ROUTES.admin.root;
  return ROUTES.candidate.dashboard;
}
