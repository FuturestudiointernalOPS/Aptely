import { render, screen } from "@testing-library/react";
import HREmployeesPage from "./page";

const apiFetch = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/fr/company/employees",
}));

vi.mock("@/lib/apiHelper", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/apiHelper")>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

vi.mock("@/lib/workspace", () => ({
  useWorkspace: () => ({ hasPermission: () => false }),
}));

vi.mock("./OrgChart", () => ({ OrgChart: () => null }));

describe("HREmployeesPage", () => {
  beforeEach(() => apiFetch.mockReset());

  it("shows access denied instead of « 0 employés » when the API answers 403", async () => {
    apiFetch.mockResolvedValue({ status: 403, error: "Forbidden", isPermissionError: true });
    render(<HREmployeesPage />);

    expect(await screen.findByText(/Accès refusé|Access denied/)).toBeInTheDocument();
    expect(screen.queryByText(/0 employé/)).not.toBeInTheDocument();
  });
});
