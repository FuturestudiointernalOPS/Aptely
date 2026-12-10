import { render, screen, waitFor } from "@testing-library/react";
import AppShell from "./AppShell";

const replace = vi.fn();
const refreshHrSessionIfPossible = vi.fn();
let pathname = "/fr/company/dashboard";
let auth: { user: { email: string } | null; loading: boolean } = { user: null, loading: false };

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => pathname,
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => auth }));
vi.mock("@/lib/apiHelper", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/apiHelper")>()),
  refreshHrSessionIfPossible: () => refreshHrSessionIfPossible(),
}));
vi.mock("@/components/Sidebar", () => ({ default: () => null }));
vi.mock("@/components/TopBar", () => ({ default: () => null }));
vi.mock("@/components/BottomTabBar", () => ({ default: () => null }));
vi.mock("@/components/LocaleThemeBar", () => ({ default: () => null }));

const shell = () => <AppShell><p>page content</p></AppShell>;

describe("AppShell session guard", () => {
  beforeEach(() => {
    replace.mockReset();
    refreshHrSessionIfPossible.mockReset();
    pathname = "/fr/company/dashboard";
    auth = { user: null, loading: false };
    window.history.pushState({}, "", pathname);
    window.sessionStorage.clear();
  });

  it("sends a signed-out visitor of a protected page to the login page instead of rendering it", async () => {
    refreshHrSessionIfPossible.mockResolvedValue(null);
    render(shell());

    expect(screen.queryByText("page content")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/fr/login?redirect=%2Ffr%2Fcompany%2Fdashboard"),
    );
  });

  it("goes straight to the login page after a logout, without trying to revive the session", async () => {
    auth = { user: { email: "a@x.io" }, loading: false };
    const { rerender } = render(shell());
    expect(screen.getByText("page content")).toBeInTheDocument();

    auth = { user: null, loading: false };
    rerender(shell());

    expect(screen.queryByText("page content")).not.toBeInTheDocument();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/fr/login"));
    expect(refreshHrSessionIfPossible).not.toHaveBeenCalled();
  });

  it.each(["/fr/login", "/fr/apply/abc", "/fr/candidate/endorse/tok", "/fr"])(
    "renders public page %s without a session",
    (p) => {
      pathname = p;
      render(shell());
      expect(screen.getByText("page content")).toBeInTheDocument();
      expect(replace).not.toHaveBeenCalled();
    },
  );
});
