// @vitest-environment node
import { NextRequest } from "next/server";
import { config as proxyConfig, proxy } from "./proxy";
import { config as middlewareConfig } from "../middleware";

function request(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(new URL(path, "http://localhost:3000"), { headers });
}

describe("proxy / middleware entry", () => {
  it("uses the same matcher as middleware.ts", () => {
    expect(proxyConfig).toEqual(middlewareConfig);
  });

  it("redirects a protected page without session cookie to the localized login", () => {
    const res = proxy(request("/fr/company/dashboard"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/fr/login?redirect=%2Ffr%2Fcompany%2Fdashboard");
  });

  it("lets a signed-in user through", () => {
    const res = proxy(request("/fr/company/dashboard", { cookie: "hr_refresh_token=abc" }));
    expect(res.headers.get("location")).toBeNull();
  });

  it("still adds the locale prefix first", () => {
    const res = proxy(request("/company/dashboard", { "accept-language": "fr" }));
    expect(res.headers.get("location")).toBe("http://localhost:3000/fr/company/dashboard");
  });

  it.each(["/fr", "/fr/login", "/fr/tarifs", "/fr/apply/abc", "/fr/public/profile/jane"])(
    "keeps public page %s open",
    (path) => {
      expect(proxy(request(path)).headers.get("location")).toBeNull();
    },
  );
});
