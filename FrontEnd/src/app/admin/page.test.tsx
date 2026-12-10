import { render, screen, waitFor } from "@testing-library/react";
import AdminDashboard from "./page";

const apiFetch = vi.fn();

vi.mock("@/lib/apiHelper", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/apiHelper")>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

describe("AdminDashboard", () => {
  it("does not crash when every admin endpoint answers with the truthy 403 object", async () => {
    apiFetch.mockResolvedValue({ status: 403, error: "Forbidden", isPermissionError: true });
    render(<AdminDashboard />);

    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(3));
    expect(await screen.findByText(/Utilisateurs|Users/)).toBeInTheDocument();
  });
});
