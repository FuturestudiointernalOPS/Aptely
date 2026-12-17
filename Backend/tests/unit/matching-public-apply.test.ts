/**
 * A public application must be created as ANALYSING: the background runMatching only picks
 * up ANALYSING applications, so a PENDING one would never be scored.
 */
type Op = { method: string; args: unknown[] };
type Call = { table: string; ops: Op[] };

const calls: Call[] = [];

function mockBuilder(table: string) {
  const call: Call = { table, ops: [] };
  calls.push(call);
  const b: Record<string, unknown> = {};
  for (const m of ["select", "insert", "update", "upsert", "delete", "eq", "in", "ilike", "limit", "order", "single", "maybeSingle"]) {
    b[m] = (...args: unknown[]) => {
      call.ops.push({ method: m, args });
      return b;
    };
  }
  b.then = (resolve: (v: unknown) => unknown) => {
    const has = (m: string) => call.ops.some((o) => o.method === m);
    let data: unknown = null;
    if (table === "roles") data = { id: "role-1", status: "ACTIVE", institution_id: null, share_link: "role-abc" };
    if (table === "applications" && has("insert")) data = { id: "app-1" };
    return Promise.resolve({ data, error: null }).then(resolve);
  };
  return b;
}

jest.mock("@/config/supabase", () => ({ supabaseAdmin: { from: (table: string) => mockBuilder(table) } }));
jest.mock("@/services/storage.service", () => ({
  uploadFile: jest.fn(),
  buildStoragePath: jest.fn(),
  STORAGE_BUCKETS: { DOCUMENTS: "documents" },
}));
jest.mock("@/modules/notifications/notifications.service", () => ({
  createNotification: jest.fn(),
  NOTIF_LINKS: {},
  NOTIF_TITLES: {},
}));
const mockRunMatching = jest.fn().mockResolvedValue([]);
jest.mock("@/modules/matching/matching.service", () => ({ runMatching: (...args: unknown[]) => mockRunMatching(...args) }));

import type { Request, Response } from "express";
import { applyPublic } from "@/modules/applications/applications.public.controller";

beforeEach(() => {
  jest.spyOn(console, "log").mockImplementation(() => undefined);
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => jest.restoreAllMocks());

it("inserts the public application as ANALYSING and launches matching", async () => {
  const json = jest.fn();
  const res = { status: jest.fn().mockReturnThis(), json } as unknown as Response;
  const next = jest.fn();
  const req = {
    params: { shareLink: "role-abc" },
    body: { fullName: "Ada Lovelace" },
    headers: {},
    user: { id: "cand-1", email: "ada@example.com" },
  } as unknown as Request;

  applyPublic(req, res, next);
  for (let i = 0; i < 30 && mockRunMatching.mock.calls.length === 0; i++) {
    await new Promise((r) => setImmediate(r));
  }

  expect(next).not.toHaveBeenCalled();
  const insert = calls
    .filter((c) => c.table === "applications")
    .flatMap((c) => c.ops)
    .find((o) => o.method === "insert");
  expect(insert?.args[0]).toMatchObject({ role_id: "role-1", status: "ANALYSING", candidate_id: "cand-1" });
  expect(res.status).toHaveBeenCalledWith(202);
  expect(json).toHaveBeenCalledWith(expect.objectContaining({ status: "ANALYSING" }));
  expect(mockRunMatching).toHaveBeenCalledWith("role-1", 10, "fr");
});
