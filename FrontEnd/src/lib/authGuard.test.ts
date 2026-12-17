import {
  homePathFor,
  isProtectedAppPath,
  loginRedirectPath,
  resolveAdminAccess,
  resolveAuthGuard,
  resolveCompanySpaceAccess,
} from "@/lib/authGuard";

describe("isProtectedAppPath", () => {
  it.each(["/company/dashboard", "/company", "/candidate/vault", "/admin", "/admin/users"])(
    "protects %s",
    (path) => expect(isProtectedAppPath(path)).toBe(true),
  );

  it.each([
    "/",
    "/login",
    "/tarifs",
    "/apply/abc",
    "/public/profile/jane",
    "/companyfoo",
    "/candidate/endorse/tok123",
    "/company/recruitment/offers/sign/tok123",
    "/company/recruitment/interviews/book/tok123",
  ])("leaves %s public", (path) => expect(isProtectedAppPath(path)).toBe(false));
});

describe("resolveAuthGuard", () => {
  it("redirects a protected page without session cookie to the localized login with a return path", () => {
    expect(
      resolveAuthGuard({ pathname: "/fr/company/dashboard", search: "?tab=1", hasSessionCookie: false }),
    ).toEqual({ type: "redirect", location: "/fr/login?redirect=%2Ffr%2Fcompany%2Fdashboard%3Ftab%3D1" });
  });

  it("keeps the English locale on the login page", () => {
    expect(resolveAuthGuard({ pathname: "/en/admin", hasSessionCookie: false })).toEqual({
      type: "redirect",
      location: "/en/login?redirect=%2Fen%2Fadmin",
    });
  });

  it("lets a request with a session cookie through", () => {
    expect(resolveAuthGuard({ pathname: "/fr/candidate/vault", hasSessionCookie: true })).toEqual({ type: "allow" });
  });

  it.each(["/fr", "/fr/login", "/fr/tarifs", "/fr/apply/xyz", "/fr/public/profile/jane", "/en/candidate/endorse/t"])(
    "never redirects public page %s",
    (pathname) => expect(resolveAuthGuard({ pathname, hasSessionCookie: false })).toEqual({ type: "allow" }),
  );

  it("does not redirect cross-site navigations, which never carry the SameSite=Strict cookies", () => {
    expect(
      resolveAuthGuard({ pathname: "/fr/company/dashboard", hasSessionCookie: false, secFetchSite: "cross-site" }),
    ).toEqual({ type: "allow" });
  });

  it("still redirects same-origin and typed-URL navigations", () => {
    for (const secFetchSite of ["same-origin", "same-site", "none"]) {
      expect(
        resolveAuthGuard({ pathname: "/fr/company/dashboard", hasSessionCookie: false, secFetchSite }).type,
      ).toBe("redirect");
    }
  });
});

describe("loginRedirectPath", () => {
  it("defaults to French when the return path has no locale", () => {
    expect(loginRedirectPath("/company/employees")).toBe("/fr/login?redirect=%2Fcompany%2Femployees");
  });
});

describe("resolveCompanySpaceAccess", () => {
  it("waits for the workspace before deciding", () => {
    expect(
      resolveCompanySpaceAccess({ path: "/company/employees", workspaceLoading: true, activeKind: "personal" }),
    ).toBe("loading");
  });

  it("denies a candidate (personal workspace)", () => {
    expect(
      resolveCompanySpaceAccess({ path: "/company/employees", workspaceLoading: false, activeKind: "personal" }),
    ).toBe("denied");
  });

  it("allows a company member", () => {
    expect(
      resolveCompanySpaceAccess({ path: "/company/dashboard", workspaceLoading: false, activeKind: "institution" }),
    ).toBe("allowed");
  });

  it.each([
    "/company/settings/onboarding",
    "/company/settings/create",
    "/company/settings/join",
    "/company/settings/access-status",
    "/company/settings/waiting-approval",
    "/company/recruitment/offers/sign/tok",
    "/company/recruitment/interviews/book/tok",
  ])("lets a user without company open %s", (path) => {
    expect(resolveCompanySpaceAccess({ path, workspaceLoading: false, activeKind: "personal" })).toBe("allowed");
  });
});

describe("resolveAdminAccess", () => {
  it("treats the truthy 403 object of apiFetch as denied, not as stats", () => {
    expect(resolveAdminAccess({ status: 403, error: "Forbidden", isPermissionError: true })).toBe("denied");
  });

  it("sends a 401 to the login page", () => {
    expect(resolveAdminAccess({ status: 401, error: "x", isAuthError: true })).toBe("login");
  });

  it("reports null (network / 5xx) as an error", () => {
    expect(resolveAdminAccess(null)).toBe("error");
  });

  it("allows real stats", () => {
    expect(resolveAdminAccess({ totalUsers: 3, trends: { users: 1 } })).toBe("allowed");
  });
});

describe("homePathFor", () => {
  it("routes each user to their own space", () => {
    expect(homePathFor({ hasCompany: true })).toBe("/company/dashboard");
    expect(homePathFor({ hasCompany: false, isSuperAdmin: true })).toBe("/admin");
    expect(homePathFor({ hasCompany: false })).toBe("/candidate/dashboard");
  });
});
