/**
 * In-memory stand-in for the service-role Supabase client, wired in with
 *   jest.mock("@/config/supabase", () => jest.requireActual("./support/fake-supabase").supabaseModule);
 *
 * Filters (eq / neq / in / is / lt) are really applied, including dotted paths into
 * embedded rows with `!inner` semantics (`.eq("applications.roles.institution_id", id)`),
 * so handlers run against two companies' data instead of canned responses.
 * Embedded relations are either stored inline in a row or computed by `embeds`.
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { AppError } from "@/middleware/error.middleware";

export type Row = Record<string, unknown>;
type Tables = Record<string, Row[]>;
type Embeds = Record<string, Record<string, (row: Row, db: FakeSupabase) => unknown>>;
type QueryResult = { data: unknown; error: { message: string } | null; count: number | null };
type Mutation = { table: string; op: "insert" | "update" | "delete"; rows: Row[] };

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function valuesAt(value: unknown, path: string[]): unknown[] {
  if (path.length === 0) return [value];
  if (Array.isArray(value)) return value.flatMap((item) => valuesAt(item, path));
  if (value === null || typeof value !== "object") return [];
  return valuesAt((value as Row)[path[0]], path.slice(1));
}

function oneRow(result: QueryResult, strict: boolean): QueryResult {
  const rows = (result.data as Row[] | null) ?? [];
  if (rows.length === 1) return { data: rows[0], error: null, count: null };
  if (rows.length === 0 && !strict) return { data: null, error: null, count: null };
  return { data: null, error: { message: `expected a single row, got ${rows.length}` }, count: null };
}

class FakeQuery {
  private op: "select" | "insert" | "update" | "delete" = "select";
  private payload: Row | Row[] = {};
  private returning = false;
  private readonly filters: Array<(row: Row) => boolean> = [];
  private sort: { column: string; ascending: boolean } | null = null;
  private max: number | null = null;

  constructor(
    private readonly db: FakeSupabase,
    private readonly table: string
  ) {}

  select(): this {
    if (this.op !== "select") this.returning = true;
    return this;
  }

  insert(payload: Row | Row[]): this {
    this.op = "insert";
    this.payload = payload;
    return this;
  }

  update(payload: Row): this {
    this.op = "update";
    this.payload = payload;
    return this;
  }

  delete(): this {
    this.op = "delete";
    return this;
  }

  eq(column: string, value: unknown): this {
    return this.where(column, (v) => v === value);
  }

  neq(column: string, value: unknown): this {
    return this.where(column, (v) => v !== value, "every");
  }

  in(column: string, values: unknown[]): this {
    return this.where(column, (v) => values.includes(v));
  }

  is(column: string, value: unknown): this {
    return this.where(column, (v) => (v ?? null) === value, "every");
  }

  lt(column: string, value: number): this {
    return this.where(column, (v) => typeof v === "number" && v < value);
  }

  order(column: string, options: { ascending?: boolean } = {}): this {
    this.sort = { column, ascending: options.ascending ?? true };
    return this;
  }

  limit(count: number): this {
    this.max = count;
    return this;
  }

  single(): Promise<QueryResult> {
    return this.run().then((result) => oneRow(result, true));
  }

  maybeSingle(): Promise<QueryResult> {
    return this.run().then((result) => oneRow(result, false));
  }

  then<A = QueryResult, B = never>(
    onfulfilled?: ((value: QueryResult) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null
  ): Promise<A | B> {
    return this.run().then(onfulfilled, onrejected);
  }

  private where(column: string, test: (value: unknown) => boolean, mode: "some" | "every" = "some"): this {
    const path = column.split(".");
    this.filters.push((row) => {
      const values = valuesAt(row, path);
      return mode === "some" ? values.some(test) : values.every(test);
    });
    return this;
  }

  private async run(): Promise<QueryResult> {
    const stored = this.db.rows(this.table);

    if (this.op === "insert") {
      const rows = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((row) => ({ ...row }));
      stored.push(...rows);
      this.db.mutations.push({ table: this.table, op: "insert", rows: clone(rows) });
      return { data: this.returning ? clone(rows) : null, error: null, count: null };
    }

    const matched = stored.filter((row) => {
      const view = this.db.materialise(this.table, row);
      return this.filters.every((filter) => filter(view));
    });

    if (this.op === "update") {
      for (const row of matched) Object.assign(row, this.payload);
      this.db.mutations.push({ table: this.table, op: "update", rows: clone(matched) });
      return { data: this.returning ? clone(matched) : null, error: null, count: null };
    }

    if (this.op === "delete") {
      for (const row of matched) stored.splice(stored.indexOf(row), 1);
      this.db.mutations.push({ table: this.table, op: "delete", rows: clone(matched) });
      return { data: this.returning ? clone(matched) : null, error: null, count: null };
    }

    let rows = matched.map((row) => this.db.materialise(this.table, row));
    if (this.sort) {
      const { column, ascending } = this.sort;
      rows = [...rows].sort((a, b) => {
        const x = a[column] as string | number | null | undefined;
        const y = b[column] as string | number | null | undefined;
        if (x == null) return y == null ? 0 : 1;
        if (y == null) return -1;
        return (x < y ? -1 : x > y ? 1 : 0) * (ascending ? 1 : -1);
      });
    }
    if (this.max !== null) rows = rows.slice(0, this.max);
    return { data: clone(rows), error: null, count: rows.length };
  }
}

export class FakeSupabase {
  private tables: Tables = {};
  private embeds: Embeds = {};
  private tokens = new Map<string, { id: string; email: string }>();
  readonly mutations: Mutation[] = [];

  readonly client = {
    from: (table: string) => new FakeQuery(this, table),
    auth: {
      getUser: async (token: string) => {
        const user = this.tokens.get(token);
        return user
          ? { data: { user }, error: null }
          : { data: { user: null }, error: { message: "Invalid token" } };
      },
    },
  };

  reset(
    tables: Tables,
    options: { embeds?: Embeds; tokens?: Record<string, { id: string; email: string }> } = {}
  ): void {
    this.tables = clone(tables);
    this.embeds = options.embeds ?? {};
    this.tokens = new Map(Object.entries(options.tokens ?? {}));
    this.mutations.length = 0;
  }

  rows(table: string): Row[] {
    return (this.tables[table] ??= []);
  }

  row(table: string, id: string): Row | undefined {
    return this.rows(table).find((row) => row.id === id);
  }

  mutationsOf(table: string): Mutation[] {
    return this.mutations.filter((mutation) => mutation.table === table);
  }

  materialise(table: string, row: Row): Row {
    const view: Row = { ...row };
    for (const [field, resolve] of Object.entries(this.embeds[table] ?? {})) {
      view[field] = resolve(row, this);
    }
    return view;
  }
}

export const fakeSupabase = new FakeSupabase();

export const supabaseModule = {
  supabaseAdmin: fakeSupabase.client,
  createAuthenticatedClient: () => fakeSupabase.client,
  createUserClient: () => fakeSupabase.client,
};

export type HandlerResult = { status: number; body: unknown };

/**
 * Runs a middleware/handler chain the way the Express router does and resolves with
 * the HTTP outcome (AppError → its status, as the global errorHandler would answer).
 */
export function runHandlers(handlers: RequestHandler[], req: Row): Promise<HandlerResult> {
  const request = { params: {}, query: {}, body: {}, headers: {}, ...req } as unknown as Request;
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      status(code: number) {
        res.statusCode = code;
        return res;
      },
      json(body: unknown) {
        resolve({ status: res.statusCode, body });
        return res;
      },
    };
    const step = (index: number): void => {
      const next: NextFunction = (err?: unknown) => {
        if (err instanceof AppError) resolve({ status: err.statusCode, body: { error: err.message } });
        else if (err) reject(err);
        else if (index + 1 < handlers.length) step(index + 1);
        else reject(new Error("next() called by the last handler"));
      };
      void handlers[index](request, res as unknown as Response, next);
    };
    step(0);
  });
}
