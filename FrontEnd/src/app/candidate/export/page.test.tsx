import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ExportPage from "./page";

const apiFetchMock = vi.fn();

vi.mock("@/lib/apiHelper", async () => {
  const actual = await vi.importActual<typeof import("@/lib/apiHelper")>("@/lib/apiHelper");
  return {
    isApiSuccess: actual.isApiSuccess,
    apiFetch: (...args: unknown[]) => apiFetchMock(...args),
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ user: { id: "user-1" }, loading: false }),
}));

vi.mock("@/lib/workspace", () => ({
  useWorkspace: () => ({ isPersonal: true }),
}));

const ACTIVE_LINK = {
  active: true,
  token: "a".repeat(48),
  share_url: "https://app.example/public/profile/aaa",
  expires_at: "2026-12-17T10:00:00.000Z",
  include_cv: false,
};

function methodsCalled() {
  return apiFetchMock.mock.calls.map(([, , options]) => (options as RequestInit | undefined)?.method ?? "GET");
}

describe("candidate export page", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it("shows the current link without regenerating it on every visit", async () => {
    apiFetchMock.mockResolvedValueOnce(ACTIVE_LINK);

    render(<ExportPage />);

    expect(await screen.findByText(/public\/profile\/a{48}/)).toBeInTheDocument();
    expect(methodsCalled()).toEqual(["GET"]);
  });

  it("revokes the public link", async () => {
    apiFetchMock.mockResolvedValueOnce(ACTIVE_LINK).mockResolvedValueOnce({ active: false });

    render(<ExportPage />);
    await userEvent.click(await screen.findByRole("button", { name: /désactiver le lien|disable link/i }));

    await waitFor(() => expect(screen.queryByText(/public\/profile\/a{48}/)).not.toBeInTheDocument());
    expect(methodsCalled()).toEqual(["GET", "DELETE"]);
  });

  it("keeps the link and reports an error when the revocation is refused", async () => {
    apiFetchMock.mockResolvedValueOnce(ACTIVE_LINK).mockResolvedValueOnce({ isAuthError: true });

    render(<ExportPage />);
    await userEvent.click(await screen.findByRole("button", { name: /désactiver le lien|disable link/i }));

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/public\/profile\/a{48}/)).toBeInTheDocument();
  });

  it("leaves the CV out by default and saves the opt-in", async () => {
    apiFetchMock
      .mockResolvedValueOnce(ACTIVE_LINK)
      .mockResolvedValueOnce({ ...ACTIVE_LINK, include_cv: true });

    render(<ExportPage />);
    const checkbox = await screen.findByRole("checkbox", { name: /cv/i });
    expect(checkbox).not.toBeChecked();

    await userEvent.click(checkbox);

    await waitFor(() => expect(checkbox).toBeChecked());
    const [, , options] = apiFetchMock.mock.calls[1];
    expect((options as RequestInit).method).toBe("PATCH");
    expect(JSON.parse((options as RequestInit).body as string)).toEqual({ include_cv: true });
  });

  it("offers to create a link when none is active", async () => {
    apiFetchMock.mockResolvedValueOnce({ active: false }).mockResolvedValueOnce(ACTIVE_LINK);

    render(<ExportPage />);
    await userEvent.click(await screen.findByRole("button", { name: /créer un lien public|create a public link/i }));

    expect(await screen.findByText(/public\/profile\/a{48}/)).toBeInTheDocument();
    expect(methodsCalled()).toEqual(["GET", "POST"]);
  });

  it("downloads the candidate's data as JSON", async () => {
    const createObjectURL = vi.fn(() => "blob:export");
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    apiFetchMock
      .mockResolvedValueOnce({ active: false })
      .mockResolvedValueOnce({ account: { email: "jane@example.com" }, applications: [] });

    render(<ExportPage />);
    await userEvent.click(await screen.findByRole("button", { name: /télécharger mes données|download my data/i }));

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1));
    expect(String(apiFetchMock.mock.calls[1][0])).toMatch(/\/individuals\/me\/data-export$/);
    expect(click).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:export");
    click.mockRestore();
  });
});
