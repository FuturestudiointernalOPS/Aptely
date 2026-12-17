import { render, screen } from "@testing-library/react";
import CompanyLayout from "./layout";

let pathname = "/fr/company/employees";
let workspace: { loading: boolean; active: { kind: "personal" | "institution" } } = {
  loading: false,
  active: { kind: "personal" },
};
let user: { email: string; isSuperAdmin?: boolean } | null = { email: "c@x.io" };

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
}));

vi.mock("@/lib/workspace", () => ({
  useWorkspace: () => workspace,
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ user, loading: false }),
}));

function renderLayout() {
  return render(<CompanyLayout><p>company content</p></CompanyLayout>);
}

describe("CompanyLayout", () => {
  beforeEach(() => {
    pathname = "/fr/company/employees";
    workspace = { loading: false, active: { kind: "personal" } };
    user = { email: "c@x.io" };
    window.history.pushState({}, "", pathname);
  });

  it("shows access denied to a candidate, with a link to the candidate space", () => {
    renderLayout();
    expect(screen.getByText(/Accès refusé|Access denied/)).toBeInTheDocument();
    expect(screen.queryByText("company content")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Aller à mon espace|Go to my space/ })).toHaveAttribute(
      "href",
      "/fr/candidate/dashboard",
    );
  });

  it("points a super admin without company to the admin space", () => {
    user = { email: "a@x.io", isSuperAdmin: true };
    renderLayout();
    expect(screen.getByRole("link", { name: /Aller à mon espace|Go to my space/ })).toHaveAttribute("href", "/fr/admin");
  });

  it("renders the page for a company member", () => {
    workspace = { loading: false, active: { kind: "institution" } };
    renderLayout();
    expect(screen.getByText("company content")).toBeInTheDocument();
  });

  it("renders nothing role-specific while the workspace loads", () => {
    workspace = { loading: true, active: { kind: "personal" } };
    renderLayout();
    expect(screen.queryByText("company content")).not.toBeInTheDocument();
    expect(screen.queryByText(/Accès refusé|Access denied/)).not.toBeInTheDocument();
  });

  it("keeps the page mounted when the workspace reloads later (token rotation)", () => {
    workspace = { loading: false, active: { kind: "institution" } };
    const { rerender } = renderLayout();
    workspace = { loading: true, active: { kind: "institution" } };
    rerender(<CompanyLayout><p>company content</p></CompanyLayout>);
    expect(screen.getByText("company content")).toBeInTheDocument();
  });

  it.each(["/fr/company/settings/onboarding", "/en/company/recruitment/offers/sign/tok"])(
    "keeps %s open to users without a company",
    (p) => {
      pathname = p;
      renderLayout();
      expect(screen.getByText("company content")).toBeInTheDocument();
    },
  );
});
