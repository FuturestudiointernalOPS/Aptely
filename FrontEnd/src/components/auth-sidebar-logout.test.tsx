import { act, fireEvent, render, screen } from "@testing-library/react";
import Sidebar from "@/components/Sidebar";

let resolveLogout: () => void = () => {};
const logout = vi.fn(
  () =>
    new Promise<void>((resolve) => {
      resolveLogout = resolve;
    }),
);

vi.mock("next/navigation", () => ({ usePathname: () => "/fr/candidate/dashboard" }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ logout, user: { email: "jane@test.dev" } }) }));
vi.mock("@/lib/theme", () => ({ useTheme: () => ({ theme: "dark", setTheme: vi.fn() }) }));
vi.mock("@/lib/workspace", () => ({
  useWorkspace: () => ({
    active: { kind: "personal" },
    isPersonal: true,
    hasModule: () => false,
    hasPermission: () => false,
    roleResolved: true,
  }),
}));

describe("Sidebar logout", () => {
  const originalLocation = window.location;
  const replace = vi.fn();

  beforeEach(() => {
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...originalLocation, replace },
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
  });

  it("navigates to the login page only once logout has finished", async () => {
    render(<Sidebar isCollapsed={false} setIsCollapsed={vi.fn()} isMobileOpen={false} setIsMobileOpen={vi.fn()} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Déconnexion|Logout/i }));
    });
    expect(logout).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();

    await act(async () => {
      resolveLogout();
    });
    expect(replace).toHaveBeenCalledWith("/fr/login");
  });
});
