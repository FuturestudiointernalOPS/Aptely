/**
 * S11 / P7 / N3 — POST /auth/me/password: requires the current password, updates it
 * through the admin API, revokes the other sessions and never leaks Supabase messages.
 */
const mockSignInWithPassword = jest.fn();
const mockUpdateUserById = jest.fn();
const mockSignOut = jest.fn();
const mockGetUserById = jest.fn();

jest.mock("@/config/supabase", () => ({
  supabaseAdmin: {
    auth: {
      admin: {
        updateUserById: (...args: unknown[]) => mockUpdateUserById(...args),
        signOut: (...args: unknown[]) => mockSignOut(...args),
        getUserById: (...args: unknown[]) => mockGetUserById(...args),
      },
    },
  },
  createUserClient: () => ({
    auth: { signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args) },
  }),
  createAuthenticatedClient: jest.fn(),
}));

import type { Request, RequestHandler, Response } from "express";
import * as authMiddleware from "@/middleware/auth.middleware";
import { changeMyPassword } from "@/modules/auth/auth.controller";
import { changePasswordSchema } from "@/modules/auth/auth.schema";

const ACCESS_TOKEN = "header.payload.signature";

function invoke(handler: RequestHandler, body: Record<string, unknown>, email = "jane@test.dev") {
  return new Promise<{ status: number; body?: unknown; error?: { statusCode?: number; message?: string } }>(
    (resolve) => {
      let status = 200;
      const res = {
        status(code: number) {
          status = code;
          return res;
        },
        json(payload: unknown) {
          resolve({ status, body: payload });
          return res;
        },
      };
      const req = {
        body,
        headers: { authorization: `Bearer ${ACCESS_TOKEN}` },
        user: { id: "user-1", email, isSuperAdmin: false },
      };
      handler(req as unknown as Request, res as unknown as Response, (err?: unknown) => {
        const error = err as { statusCode?: number; message?: string } | undefined;
        resolve({ status: error?.statusCode ?? 500, error });
      });
    }
  );
}

const input = { currentPassword: "old-password-1", newPassword: "new-password-1" };

let revokeSpy: jest.SpyInstance;

beforeEach(() => {
  mockSignInWithPassword.mockResolvedValue({ data: { user: { id: "user-1" }, session: {} }, error: null });
  mockUpdateUserById.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
  mockSignOut.mockResolvedValue({ data: null, error: null });
  mockGetUserById.mockResolvedValue({ data: { user: { id: "user-1", email: "jane@test.dev" } }, error: null });
  revokeSpy = jest.spyOn(authMiddleware, "revokeAuthSession").mockImplementation(() => undefined);
});

afterEach(() => revokeSpy.mockRestore());

describe("changeMyPassword", () => {
  it("rejects a wrong current password without touching the account", async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: "Invalid login credentials" },
    });

    const result = await invoke(changeMyPassword, input);

    expect(result.status).toBe(400);
    expect(result.error?.message).toBe("Current password is incorrect");
    expect(mockSignInWithPassword).toHaveBeenCalledWith({ email: "jane@test.dev", password: "old-password-1" });
    expect(mockUpdateUserById).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(revokeSpy).not.toHaveBeenCalled();
  });

  it("updates the password, revokes the other sessions and invalidates the cache", async () => {
    const result = await invoke(changeMyPassword, input);

    expect(result.status).toBe(200);
    expect(mockUpdateUserById).toHaveBeenCalledWith("user-1", { password: "new-password-1" });
    expect(mockSignOut).toHaveBeenCalledWith(ACCESS_TOKEN, "others");
    expect(revokeSpy).toHaveBeenCalledWith(ACCESS_TOKEN, "others");
  });

  it("looks the email up when the token does not carry it", async () => {
    const result = await invoke(changeMyPassword, input, "");

    expect(result.status).toBe(200);
    expect(mockGetUserById).toHaveBeenCalledWith("user-1");
    expect(mockSignInWithPassword).toHaveBeenCalledWith({ email: "jane@test.dev", password: "old-password-1" });
  });

  it("never returns the raw Supabase message when the update fails", async () => {
    mockUpdateUserById.mockResolvedValue({
      data: { user: null },
      error: { message: "Password is known to be weak and easy to guess" },
    });

    const result = await invoke(changeMyPassword, input);

    expect(result.status).toBe(400);
    expect(result.error?.message).toBe("Failed to update password");
    expect(mockSignOut).not.toHaveBeenCalled();
  });
});

describe("changePasswordSchema", () => {
  it("applies the signup password policy and requires a different password", () => {
    expect(changePasswordSchema.safeParse(input).success).toBe(true);
    expect(changePasswordSchema.safeParse({ ...input, newPassword: "short" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...input, newPassword: "x".repeat(73) }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ ...input, currentPassword: "" }).success).toBe(false);
    expect(
      changePasswordSchema.safeParse({ currentPassword: "same-password", newPassword: "same-password" }).success
    ).toBe(false);
  });
});
