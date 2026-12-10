import { changeMyPassword } from "@/lib/api.auth";
import { apiFetch } from "@/lib/apiHelper";

vi.mock("@/lib/apiHelper", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/apiHelper")>();
  return { ...actual, apiFetch: vi.fn() };
});

describe("changeMyPassword", () => {
  it("posts the current and new passwords to the backend", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ message: "Password updated successfully" });

    await expect(changeMyPassword("old-password", "new-password")).resolves.toBe("ok");
    expect(apiFetch).toHaveBeenCalledWith("/auth/me/password", "HR", {
      method: "POST",
      body: JSON.stringify({ currentPassword: "old-password", newPassword: "new-password" }),
    });
  });

  it("treats the truthy 401 object of apiFetch as an expired session, not a success", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ status: 401, error: "expired", isAuthError: true });
    await expect(changeMyPassword("a", "b")).resolves.toBe("sessionExpired");
  });

  it("reports a failure for a refused change (wrong current password, 403, network)", async () => {
    vi.mocked(apiFetch).mockResolvedValue(null);
    await expect(changeMyPassword("a", "b")).resolves.toBe("failed");
    vi.mocked(apiFetch).mockResolvedValue({ status: 403, error: "no", isPermissionError: true });
    await expect(changeMyPassword("a", "b")).resolves.toBe("failed");
  });
});
