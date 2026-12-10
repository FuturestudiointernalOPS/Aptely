/**
 * S2 — authGuard verifies access tokens locally and caches users, so a session revoked
 * at logout / password change stayed usable until the JWT expired.
 */
jest.mock("@/config/supabase", () => {
  const chain = (table: string) => {
    const result = () =>
      Promise.resolve(
        table === "profiles" ? { data: { institution_id: null }, error: null } : { data: null, error: null }
      );
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "order", "limit"]) builder[method] = () => builder;
    builder.single = result;
    builder.maybeSingle = result;
    return builder;
  };
  return {
    supabaseAdmin: { from: chain, auth: { getUser: jest.fn() } },
    createAuthenticatedClient: jest.fn(() => ({})),
    createUserClient: jest.fn(),
  };
});

import crypto from "crypto";
import type { Response } from "express";
import { env } from "@/config/env";
import { authGuard, revokeAuthSession, type AuthenticatedRequest } from "@/middleware/auth.middleware";

function sign(payload: Record<string, unknown>): string {
  const h = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const s = crypto.createHmac("sha256", env.SUPABASE_JWT_SECRET).update(`${h}.${p}`).digest("base64url");
  return `${h}.${p}.${s}`;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

function token(userId: string, sessionId: string, iat = nowSeconds() - 60): string {
  return sign({ sub: userId, email: `${userId}@test.dev`, session_id: sessionId, iat, exp: iat + 3600 });
}

async function guard(bearer: string): Promise<number> {
  const req = { headers: { authorization: `Bearer ${bearer}` } } as unknown as AuthenticatedRequest;
  let status = 200;
  const res = {
    status(code: number) {
      status = code;
      return res;
    },
    json: () => res,
  } as unknown as Response;
  let passed = false;
  await authGuard(req, res, () => {
    passed = true;
  });
  return passed ? 200 : status;
}

beforeAll(() => jest.spyOn(console, "error").mockImplementation(() => undefined));

describe("revokeAuthSession", () => {
  it("rejects every token of the user after a global logout, but not a later login", async () => {
    const current = token("user-global", "s-1");
    const other = token("user-global", "s-2");
    expect(await guard(current)).toBe(200);
    expect(await guard(other)).toBe(200);

    revokeAuthSession(current, "global");

    expect(await guard(current)).toBe(401);
    expect(await guard(other)).toBe(401);
    expect(await guard(token("user-global", "s-3", nowSeconds() + 1))).toBe(200);
  });

  it("keeps the current session but rejects the others after a password change", async () => {
    const current = token("user-others", "s-current");
    const other = token("user-others", "s-other");
    expect(await guard(other)).toBe(200);

    revokeAuthSession(current, "others");

    expect(await guard(current)).toBe(200);
    expect(await guard(other)).toBe(401);
  });

  it("does not affect other users", async () => {
    revokeAuthSession(token("user-a", "s-a"), "global");
    expect(await guard(token("user-b", "s-b"))).toBe(200);
  });

  it("ignores malformed tokens", () => {
    expect(() => revokeAuthSession("not-a-jwt", "global")).not.toThrow();
  });
});
