import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PublicApplyPage from "./page";

const apiFetchMock = vi.fn();
const authState: { user: Record<string, unknown> | null; loading: boolean } = { user: null, loading: false };

vi.mock("@/lib/apiHelper", async () => {
  const actual = await vi.importActual<typeof import("@/lib/apiHelper")>("@/lib/apiHelper");
  return {
    isApiSuccess: actual.isApiSuccess,
    apiFetch: (...args: unknown[]) => apiFetchMock(...args),
    apiSend: vi.fn(),
  };
});

vi.mock("next/navigation", () => ({
  useParams: () => ({ shareLink: "abc123" }),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => authState,
}));

const PUBLIC_ROLE = {
  id: "role-1",
  share_link: "abc123",
  status: "ACTIVE",
  is_open_for_applications: true,
  title: "Backend Engineer",
  description: "Rejoignez notre équipe plateforme.",
  location: "France - Paris",
  type: "FULL_TIME",
  application_form: null,
  institution: { name: "Acme", logo_url: null },
  skills: [{ name: "TypeScript", importance: "Core" }],
  work_mode: "Remote",
};

describe("public apply page", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    authState.user = null;
    authState.loading = false;
    window.history.pushState({}, "", "/fr/apply/abc123");
  });

  it("shows the job offer to a signed-out visitor without the account gate", async () => {
    apiFetchMock.mockResolvedValueOnce(PUBLIC_ROLE);

    render(<PublicApplyPage />);

    expect(await screen.findByRole("heading", { name: "Backend Engineer" })).toBeInTheDocument();
    expect(screen.getByText("Acme")).toBeInTheDocument();
    expect(screen.getByText("Rejoignez notre équipe plateforme.")).toBeInTheDocument();
    expect(screen.getByText("France - Paris")).toBeInTheDocument();
    expect(screen.getByText(/TypeScript/)).toBeInTheDocument();
    expect(screen.getAllByText(/télétravail|remote/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/50.?000|65.?000/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/vous devez avoir un compte|need an account/i)).not.toBeInTheDocument();
    expect(String(apiFetchMock.mock.calls[0][0])).toMatch(/abc123/);
  });

  it("shows the account gate with localized links only after clicking apply", async () => {
    apiFetchMock.mockResolvedValueOnce(PUBLIC_ROLE);

    render(<PublicApplyPage />);
    await userEvent.click(await screen.findByRole("button", { name: /postuler pour ce poste|apply for this role/i }));

    expect(await screen.findByText(/vous devez avoir un compte|need an account/i)).toBeInTheDocument();
    expect(screen.getByText("Acme")).toBeInTheDocument();
    const redirect = encodeURIComponent("/fr/apply/abc123");
    expect(screen.getByRole("link", { name: /créer un compte|create an account/i })).toHaveAttribute(
      "href",
      `/fr/register?redirect=${redirect}`,
    );
    expect(screen.getByRole("link", { name: /déjà un compte|already have an account/i })).toHaveAttribute(
      "href",
      `/fr/login?redirect=${redirect}`,
    );
  });

  it("shows salary range when the public API includes it", async () => {
    apiFetchMock.mockResolvedValueOnce({
      ...PUBLIC_ROLE,
      salary_range: { min: "50000", max: "65000", currency: "EUR" },
    });

    render(<PublicApplyPage />);

    expect(await screen.findByText(/50.?000/)).toBeInTheDocument();
    expect(screen.getByText(/65.?000/)).toBeInTheDocument();
  });

  it("opens the application form directly for a signed-in user", async () => {
    authState.user = { id: "user-1", email: "jane@example.com", fullName: "Jane" };
    apiFetchMock.mockImplementation((path: unknown) =>
      Promise.resolve(String(path).includes("abc123") ? PUBLIC_ROLE : null),
    );

    render(<PublicApplyPage />);
    await userEvent.click(await screen.findByRole("button", { name: /postuler pour ce poste|apply for this role/i }));

    expect(screen.queryByText(/vous devez avoir un compte|need an account/i)).not.toBeInTheDocument();
    expect(await screen.findByDisplayValue("jane@example.com")).toBeInTheDocument();
  });
});
