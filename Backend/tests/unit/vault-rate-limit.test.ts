import express, { NextFunction, Request, Response } from "express";
import type { AddressInfo } from "net";
import type { Server } from "http";
import vaultRouter from "@/modules/vault/vault.router";

jest.mock("@/middleware/auth.middleware", () => ({
  authGuard: (req: Request & { user?: unknown }, _res: Response, next: NextFunction) => {
    req.user = { id: String(req.headers["x-test-user"]), email: "", isSuperAdmin: false };
    next();
  },
  requirePersonalWorkspace: (_req: Request, _res: Response, next: NextFunction) => next(),
}));

jest.mock("@/modules/vault/vault.controller", () => {
  const created = (_req: Request, res: Response) => {
    res.status(201).json({ data: { id: "end_1" } });
  };
  return {
    uploadVaultFile: created,
    listSkillProofs: created,
    addSkillProof: created,
    deleteSkillProof: created,
    listWorkEvidence: created,
    addWorkEvidence: created,
    deleteWorkEvidence: created,
    getCompletionScore: created,
    listSkillBadges: created,
    requestEndorsement: created,
    listEndorsements: created,
    deleteEndorsement: created,
    getEndorsementByToken: created,
    submitEndorsement: created,
    listReferences: created,
    addReference: created,
    deleteReference: created,
  };
});

describe("POST /vault/me/endorsements/request rate limit", () => {
  let server: Server;
  let baseUrl: string;

  beforeAll((done) => {
    const app = express();
    app.use(express.json());
    app.use("/vault", vaultRouter);
    server = app.listen(0, "127.0.0.1", () => {
      baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      done();
    });
  });

  afterAll((done) => {
    server.close(() => done());
  });

  const requestAs = (userId: string) =>
    fetch(`${baseUrl}/vault/me/endorsements/request`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": userId },
      body: JSON.stringify({ endorser_email: "ref@acme.com", dimension: "TypeScript" }),
    });

  it("caps the number of endorsement emails a single user can trigger", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) statuses.push((await requestAs("user_a")).status);

    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(201));
    expect(statuses[10]).toBe(429);
  });

  it("counts each user separately", async () => {
    expect((await requestAs("user_b")).status).toBe(201);
  });
});
