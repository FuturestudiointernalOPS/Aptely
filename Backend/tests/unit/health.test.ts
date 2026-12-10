/**
 * GET /health is public (deployment probes): it must answer with a minimal status and
 * never expose configuration such as the email delivery mode or sender address.
 */
jest.mock("@sentry/node", () => ({ init: jest.fn(), setupExpressErrorHandler: jest.fn() }));
jest.mock("@/config/supabase", () => jest.requireActual("./support/fake-supabase").supabaseModule);

import type { Server } from "http";
import type { AddressInfo } from "net";
import app from "@/app";
import { fakeSupabase } from "./support/fake-supabase";

describe("GET /health", () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", () => resolve()));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  beforeEach(() => fakeSupabase.reset({ institutions: [{ id: "inst-a" }] }));

  it("returns only the probe status, without any configuration detail", async () => {
    const res = await fetch(`${baseUrl}/health`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", db: "ok", timestamp: expect.any(String) });
  });
});
