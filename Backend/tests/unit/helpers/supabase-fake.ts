import type { Request, RequestHandler, Response } from "express";

/**
 * Minimal stand-in for `supabaseAdmin`: records every query (table, operation, eq
 * filters, payload) and answers through a responder set by the test.
 */
export type QueryOp = "select" | "insert" | "update" | "upsert" | "delete";

export interface RecordedQuery {
  table: string;
  op: QueryOp;
  columns?: string;
  payload?: unknown;
  options?: unknown;
  filters: Record<string, unknown>;
}

export interface QueryResult {
  data?: unknown;
  error?: unknown;
  count?: number | null;
}

export type QueryResponder = (q: RecordedQuery) => QueryResult | undefined;

export function createSupabaseFake() {
  const queries: RecordedQuery[] = [];
  let responder: QueryResponder = () => undefined;
  const storage = {
    download: jest.fn(),
    createSignedUrl: jest.fn(),
    upload: jest.fn(),
    getPublicUrl: jest.fn(),
  };

  const from = (table: string) => {
    const query: RecordedQuery = { table, op: "select", filters: {} };
    const run = () => {
      queries.push(query);
      const result = responder(query) ?? {};
      return Promise.resolve({
        data: result.data ?? null,
        error: result.error ?? null,
        count: result.count ?? null,
      });
    };
    const builder = {
      select: (columns?: string) => {
        query.columns = columns;
        return builder;
      },
      insert: (payload: unknown) => {
        query.op = "insert";
        query.payload = payload;
        return builder;
      },
      update: (payload: unknown) => {
        query.op = "update";
        query.payload = payload;
        return builder;
      },
      upsert: (payload: unknown, options?: unknown) => {
        query.op = "upsert";
        query.payload = payload;
        query.options = options;
        return builder;
      },
      delete: () => {
        query.op = "delete";
        return builder;
      },
      eq: (column: string, value: unknown) => {
        query.filters[column] = value;
        return builder;
      },
      in: (column: string, value: unknown) => {
        query.filters[column] = value;
        return builder;
      },
      order: () => builder,
      limit: () => builder,
      single: () => run(),
      maybeSingle: () => run(),
      then: <T>(onFulfilled: (value: unknown) => T, onRejected?: (reason: unknown) => T) =>
        run().then(onFulfilled, onRejected),
    };
    return builder;
  };

  return {
    client: { from, storage: { from: () => storage } },
    storage,
    queries,
    respond(fn: QueryResponder) {
      responder = fn;
    },
    reset() {
      queries.length = 0;
      responder = () => undefined;
      Object.values(storage).forEach((fn) => fn.mockReset());
    },
  };
}

export type SupabaseFake = ReturnType<typeof createSupabaseFake>;

export interface InvokeResult {
  status: number;
  body: unknown;
  headers: Record<string, unknown>;
  error?: unknown;
}

/** Runs an asyncHandler-wrapped controller and resolves once it answers or calls next(err). */
export function invoke(handler: RequestHandler, req: Record<string, unknown>): Promise<InvokeResult> {
  return new Promise((resolve) => {
    const headers: Record<string, unknown> = {};
    let status = 200;
    const res = {
      status(code: number) {
        status = code;
        return res;
      },
      setHeader(name: string, value: unknown) {
        headers[name.toLowerCase()] = value;
        return res;
      },
      type(value: string) {
        headers["content-type"] = value;
        return res;
      },
      json(body: unknown) {
        resolve({ status, body, headers });
        return res;
      },
      send(body: unknown) {
        resolve({ status, body, headers });
        return res;
      },
    };
    const next = (err?: unknown) => {
      const statusCode = (err as { statusCode?: number } | undefined)?.statusCode;
      resolve({ status: statusCode ?? 500, body: undefined, headers, error: err });
    };
    handler(
      { params: {}, body: {}, headers: {}, query: {}, ...req } as unknown as Request,
      res as unknown as Response,
      next
    );
  });
}
