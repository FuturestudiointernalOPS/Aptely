import {
  hashInviteToken,
  inviteExpiresAt,
  inviteTokenPersistFields,
  INVITE_TTL_DAYS,
} from "@/modules/institution/institution.service";

describe("invite token security helpers", () => {
  it("hashes tokens with stable sha256 hex", () => {
    const a = hashInviteToken("abc");
    const b = hashInviteToken("abc");
    const c = hashInviteToken("xyz");
    expect(a).toBe(b);
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(a).not.toBe(c);
  });

  it("sets expires_at ~ INVITE_TTL_DAYS ahead", () => {
    const from = new Date("2026-01-01T00:00:00.000Z");
    const expires = new Date(inviteExpiresAt(from));
    const diffDays = (expires.getTime() - from.getTime()) / (24 * 60 * 60 * 1000);
    expect(diffDays).toBe(INVITE_TTL_DAYS);
  });

  it("persist fields include token, hash, and expires_at", () => {
    const fields = inviteTokenPersistFields("plain-token-value");
    expect(fields.token).toBe("plain-token-value");
    expect(fields.token_hash).toBe(hashInviteToken("plain-token-value"));
    expect(Date.parse(fields.expires_at)).not.toBeNaN();
  });
});
