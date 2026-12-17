/**
 * Matching engine status flow: a failed scoring must put the application back to PENDING
 * (no score 0), FINISHED + match_score is only written once match_results is stored, and a
 * run requested while another is in progress for the same role is replayed afterwards.
 */
type Op = { method: string; args: unknown[] };
type Call = { table: string; ops: Op[] };
type Result = { data: unknown; error: unknown };

const calls: Call[] = [];
let handler: (table: string, ops: Op[]) => Result | Promise<Result> = () => ({ data: null, error: null });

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
  b.then = (resolve: (v: Result) => unknown, reject: (e: unknown) => unknown) =>
    Promise.resolve()
      .then(() => handler(table, call.ops))
      .then(resolve, reject);
  return b;
}

jest.mock("@/config/supabase", () => ({
  supabaseAdmin: {
    from: (table: string) => mockBuilder(table),
    storage: { from: () => ({ createSignedUrl: async () => ({ data: null }) }) },
  },
}));

const mockGenerateContent = jest.fn();
jest.mock("@google/generative-ai", () => ({
  GoogleGenerativeAI: jest.fn().mockImplementation(() => ({
    getGenerativeModel: () => ({ generateContent: mockGenerateContent }),
  })),
}));

import { runMatching } from "@/modules/matching/matching.service";

const ROLE = { id: "role-1", institution_id: "inst-1", role_dna: { full_form_json: { title: "Backend Engineer" } } };
const APP = { id: "app-1", candidate_id: "cand-1", dna_snapshot: {}, answers: null };

function applicationUpdates(): Array<Record<string, unknown>> {
  return calls
    .filter((c) => c.table === "applications")
    .flatMap((c) => c.ops.filter((o) => o.method === "update").map((o) => o.args[0] as Record<string, unknown>));
}

function baseHandler(overrides: Partial<Record<string, (ops: Op[]) => Result | Promise<Result>>> = {}) {
  return (table: string, ops: Op[]): Result | Promise<Result> => {
    const override = overrides[table];
    if (override) return override(ops);
    if (table === "roles") return { data: ROLE, error: null };
    if (table === "applications" && ops.some((o) => o.method === "select")) return { data: [APP], error: null };
    if (table === "application_documents") return { data: [], error: null };
    return { data: null, error: null };
  };
}

async function flush(times = 20): Promise<void> {
  for (let i = 0; i < times; i++) await new Promise((r) => setImmediate(r));
}

beforeEach(() => {
  calls.length = 0;
  mockGenerateContent.mockReset();
  mockGenerateContent.mockResolvedValue({ response: { text: () => JSON.stringify({ finalScore: 0.8 }) } });
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => jest.restoreAllMocks());

describe("runMatching", () => {
  it("puts the application back to PENDING without a score when scoring fails", async () => {
    handler = baseHandler({
      application_documents: () => {
        throw new Error("storage down");
      },
    });

    const results = await runMatching("role-1");

    expect(results).toEqual([]);
    const updates = applicationUpdates();
    expect(updates).toEqual([{ status: "PENDING" }]);
    expect(updates.some((u) => u.status === "FINISHED" || "match_score" in u)).toBe(false);
    expect(calls.some((c) => c.table === "match_results" || c.table === "sorted_talents")).toBe(false);
  });

  it("writes FINISHED + match_score only after match_results is stored", async () => {
    handler = baseHandler();

    const results = await runMatching("role-1");

    expect(results).toHaveLength(1);
    const matchIdx = calls.findIndex((c) => c.table === "match_results");
    const finishedIdx = calls.findIndex(
      (c) => c.table === "applications" && c.ops.some((o) => o.method === "update" && (o.args[0] as { status?: string }).status === "FINISHED")
    );
    expect(matchIdx).toBeGreaterThanOrEqual(0);
    expect(finishedIdx).toBeGreaterThan(matchIdx);
    expect(applicationUpdates()).toEqual([{ status: "FINISHED", match_score: 0.8 }]);
  });

  it("reverts to PENDING when match_results cannot be stored", async () => {
    handler = baseHandler({ match_results: () => ({ data: null, error: { message: "boom" } }) });

    await runMatching("role-1");

    expect(applicationUpdates()).toEqual([{ status: "PENDING" }]);
  });

  it("replays a run requested while another one is in progress for the same role", async () => {
    let releaseFirst: () => void = () => undefined;
    const firstRoleLoad = new Promise<void>((r) => (releaseFirst = r));
    let roleLoads = 0;
    handler = baseHandler({
      roles: async () => {
        roleLoads++;
        if (roleLoads === 1) await firstRoleLoad;
        return { data: ROLE, error: null };
      },
    });

    const first = runMatching("role-1");
    await flush();
    await expect(runMatching("role-1")).resolves.toEqual([]);
    expect(roleLoads).toBe(1);

    releaseFirst();
    await first;
    await flush();

    expect(roleLoads).toBe(2);
  });
});
