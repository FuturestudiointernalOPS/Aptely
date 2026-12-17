import { act, fireEvent, render, screen } from "@testing-library/react";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";
import { changeMyPassword } from "@/lib/api.auth";

vi.mock("next/navigation", () => ({ usePathname: () => "/fr/candidate/settings" }));
vi.mock("@/lib/api.auth", () => ({ changeMyPassword: vi.fn() }));

function fill(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function submit() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /Changer le mot de passe|Change password/i }));
  });
}

describe("ChangePasswordForm", () => {
  it("requires the current password and sends it with the new one", async () => {
    vi.mocked(changeMyPassword).mockResolvedValue("ok");
    render(<ChangePasswordForm />);

    fill(/Mot de passe actuel|Current password/i, "old-password");
    fill(/Nouveau mot de passe|New password/i, "new-password");
    fill(/Confirmer le mot de passe|Confirm password/i, "new-password");
    await submit();

    expect(changeMyPassword).toHaveBeenCalledWith("old-password", "new-password");
    expect(screen.getByText(/Mot de passe mis à jour|Password updated/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Mot de passe actuel|Current password/i)).toHaveValue("");
  });

  it("shows a translated error instead of a raw message when the change is refused", async () => {
    vi.mocked(changeMyPassword).mockResolvedValue("failed");
    render(<ChangePasswordForm />);

    fill(/Mot de passe actuel|Current password/i, "wrong-password");
    fill(/Nouveau mot de passe|New password/i, "new-password");
    fill(/Confirmer le mot de passe|Confirm password/i, "new-password");
    await submit();

    expect(screen.getByText(/mot de passe actuel est incorrect|current password is incorrect/i)).toBeInTheDocument();
  });

  it("does not call the backend when the confirmation does not match", async () => {
    vi.mocked(changeMyPassword).mockClear();
    render(<ChangePasswordForm />);

    fill(/Mot de passe actuel|Current password/i, "old-password");
    fill(/Nouveau mot de passe|New password/i, "new-password");
    fill(/Confirmer le mot de passe|Confirm password/i, "other-password");
    await submit();

    expect(changeMyPassword).not.toHaveBeenCalled();
    expect(screen.getByText(/ne correspondent pas|do not match/i)).toBeInTheDocument();
  });
});
