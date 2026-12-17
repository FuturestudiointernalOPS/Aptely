import { apiFetch, isApiSuccess } from "@/lib/apiHelper";
import { API, mkApiPath } from "@/lib/routes";

const authMePasswordApi = mkApiPath(`${API.auth}/me/password`);

export type ChangePasswordResult = "ok" | "sessionExpired" | "failed";

/** Changes the password (current one required); the backend revokes the other sessions. */
export async function changeMyPassword(
  currentPassword: string,
  newPassword: string,
): Promise<ChangePasswordResult> {
  const res = await apiFetch(authMePasswordApi, "HR", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  if (isApiSuccess(res)) return "ok";
  if (res && typeof res === "object" && "isAuthError" in res) return "sessionExpired";
  return "failed";
}
