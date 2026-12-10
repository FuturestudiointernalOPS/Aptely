-- =============================================================================
-- 144_invitation_token_hash_expires.sql
-- Invite security: store SHA-256(token) + expires_at (default 30 days).
-- Plaintext `token` is retained for admin listing / reusable invite codes (FE).
-- Join paths look up by token_hash first; expiry is enforced in application code.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE institution_invitations
  ADD COLUMN IF NOT EXISTS token_hash TEXT,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

-- Backfill hash + expiry for existing rows (30 days from created_at).
UPDATE institution_invitations
SET
  token_hash = encode(digest(token, 'sha256'), 'hex'),
  expires_at = COALESCE(expires_at, created_at + INTERVAL '30 days')
WHERE token_hash IS NULL OR expires_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_inst_invitations_token_hash
  ON institution_invitations(token_hash)
  WHERE revoked_at IS NULL AND token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_inst_invitations_expires_at
  ON institution_invitations(expires_at)
  WHERE revoked_at IS NULL;
