import { render, screen, waitFor } from "@testing-library/react";
import AdminLayout from "./layout";

const replace = vi.fn();
const apiFetch = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/fr/admin",
}));

vi.mock("@/lib/apiHelper", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/apiHelper")>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ user: { email: "c@x.io", institutionId: null, isSuperAdmin: false }, loading: false }),
}));

describe("AdminLayout guard", () => {
  beforeEach(() => {
    replace.mockReset();
    apiFetch.mockReset();
    window.history.pushState({}, "", "/fr/admin");
  });

  it("shows an access denied screen (not the admin shell) when the probe returns the truthy 403 object", async () => {
    apiFetch.mockResolvedValue({ status: 403, error: "Forbidden", isPermissionError: true });
    render(<AdminLayout><p>admin content</p></AdminLayout>);

    expect(await screen.findByText(/Accès refusé|Access denied/)).toBeInTheDocument();
    expect(screen.queryByText("admin content")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Aller à mon espace|Go to my space/ })).toHaveAttribute(
      "href",
      "/fr/candidate/dashboard",
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it("sends a 401 to the localized login page with a return path", async () => {
    apiFetch.mockResolvedValue({ status: 401, error: "x", isAuthError: true });
    render(<AdminLayout><p>admin content</p></AdminLayout>);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/fr/login?redirect=%2Ffr%2Fadmin"));
    expect(screen.queryByText("admin content")).not.toBeInTheDocument();
  });

  it("renders the admin space for a super admin", async () => {
    apiFetch.mockResolvedValue({ totalUsers: 1, trends: { users: 0 } });
    render(<AdminLayout><p>admin content</p></AdminLayout>);

    expect(await screen.findByText("admin content")).toBeInTheDocument();
  });
});
