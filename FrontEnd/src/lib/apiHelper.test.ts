import { apiCall, apiFetch, isApiSuccess } from "@/lib/apiHelper";
import { authMeApi } from "@/lib/routes";

function mockFetch(status: number, body: unknown) {
  return vi.fn().mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

describe("apiFetch error contract", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps returning the truthy permission object on 403 (existing callers rely on it)", async () => {
    vi.stubGlobal("fetch", mockFetch(403, { error: "Forbidden" }));
    const res = await apiFetch(authMeApi, "none");
    expect(res).toMatchObject({ status: 403, isPermissionError: true });
    expect(isApiSuccess(res)).toBe(false);
  });
});

describe("apiCall", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("throws on a 403 instead of returning the permission object as a success", async () => {
    vi.stubGlobal("fetch", mockFetch(403, { error: "Only the owner can do this" }));
    await expect(apiCall(authMeApi)).rejects.toThrow("Only the owner can do this");
  });

  it("throws on a 401", async () => {
    vi.stubGlobal("fetch", mockFetch(401, { error: "expired" }));
    await expect(apiCall(authMeApi)).rejects.toThrow();
  });

  it("returns the unwrapped data on success", async () => {
    vi.stubGlobal("fetch", mockFetch(200, { data: { institutionId: "i1" } }));
    await expect(apiCall(authMeApi)).resolves.toEqual({ institutionId: "i1" });
  });
});
