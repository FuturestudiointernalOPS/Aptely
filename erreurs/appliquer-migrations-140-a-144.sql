-- =============================================================================
-- Migrations 140 a 144, concatenees dans l'ordre, pour la base Supabase de staging.
-- A coller dans Supabase > SQL Editor puis Run.
-- Contenu identique aux fichiers de Backend/supabase/migrations/, sauf :
--   - le tout est dans une transaction (tout ou rien) ;
--   - la contrainte de 140 est ajoutee seulement si absente (script rejouable).
-- Effet de bord attendu (141) : les codes OTP d'inscription en cours sont
-- invalides ; les utilisateurs concernes redemandent simplement un code.
-- La requete de verification en fin de script doit renvoyer 0 ligne.
-- =============================================================================

BEGIN;

-- ##### 140_email_otps_attempt_limit.sql #####
-- =============================================================================
-- 140_email_otps_attempt_limit.sql
-- Track failed verification attempts on signup OTP codes.
-- The application caps this at 3; once reached the code is invalidated and the
-- user must request a new one.
-- =============================================================================

ALTER TABLE email_otps
  ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'email_otps_attempts_non_negative'
  ) THEN
    ALTER TABLE email_otps
      ADD CONSTRAINT email_otps_attempts_non_negative CHECK (attempts >= 0);
  END IF;
END;
$$;

-- ##### 141_email_otps_code_salt.sql #####
-- =============================================================================
-- 141_email_otps_code_salt.sql
-- Per-code salt for signup OTP hashes.
-- The stored value is now SHA-256 of "<salt>:<code>" instead of a bare SHA-256
-- of the code, so an attacker who reads the table cannot brute-force the small
-- 6-digit space offline without the secret salt.
-- =============================================================================

ALTER TABLE email_otps
  ADD COLUMN IF NOT EXISTS code_salt TEXT;

-- Legacy codes were hashed without a salt and cannot be verified under the new
-- scheme; burn any still-outstanding ones so users simply re-request a code.
UPDATE email_otps
  SET used_at = NOW()
  WHERE purpose = 'REGISTER' AND used_at IS NULL;

-- Backfill the remaining (already used/expired) rows so the column can be NOT NULL.
UPDATE email_otps
  SET code_salt = gen_random_uuid()::text
  WHERE code_salt IS NULL;

ALTER TABLE email_otps
  ALTER COLUMN code_salt SET NOT NULL;

COMMENT ON COLUMN email_otps.code_salt IS 'Per-code salt; code_hash is SHA-256 of "<salt>:<code>".';

-- ##### 142_email_otp_atomic_attempts.sql #####
-- =============================================================================
-- 142_email_otp_atomic_attempts.sql
-- Atomically record a failed signup-OTP attempt.
-- The app previously read the counter and wrote it back in two steps, so two
-- concurrent wrong guesses could both read the same value and lose an attempt
-- (letting a caller exceed the intended cap). This does the increment and the
-- lock in a single statement, serialized by the row lock.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.record_otp_failed_attempt(
  p_otp_id uuid,
  p_max_attempts integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_attempts integer;
BEGIN
  UPDATE email_otps
  SET attempts = attempts + 1,
      used_at  = CASE WHEN attempts + 1 >= p_max_attempts THEN NOW() ELSE used_at END
  WHERE id = p_otp_id
    AND used_at IS NULL
  RETURNING attempts INTO v_attempts;

  -- NULL when no row matched: the code was already consumed or locked.
  RETURN v_attempts;
END;
$$;

COMMENT ON FUNCTION public.record_otp_failed_attempt(uuid, integer)
  IS 'Atomically increments the failed-attempt counter of an OTP and locks it once the cap is reached.';

GRANT EXECUTE ON FUNCTION public.record_otp_failed_attempt(uuid, integer) TO service_role;

-- ##### 143_email_otp_purge.sql #####
-- =============================================================================
-- 143_email_otp_purge.sql
-- Housekeeping for signup OTP codes.
-- Codes only live ~10 minutes and are single-use; keep the table small and avoid
-- storing stale secrets. The original table comment mentioned a cleanup job that
-- was never implemented — this provides it.
-- =============================================================================

-- Helps the cleanup scan find old rows without touching the lookup index.
CREATE INDEX IF NOT EXISTS idx_email_otps_expires_at ON email_otps(expires_at);

CREATE OR REPLACE FUNCTION public.purge_email_otps()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted integer;
BEGIN
  -- Only remove rows that are comfortably past use: the 1-hour grace window
  -- keeps the anti-abuse request history (last hour) intact.
  WITH removed AS (
    DELETE FROM email_otps
    WHERE expires_at < NOW() - INTERVAL '1 hour'
       OR used_at    < NOW() - INTERVAL '1 hour'
    RETURNING 1
  )
  SELECT count(*) INTO v_deleted FROM removed;

  RETURN v_deleted;
END;
$$;

COMMENT ON FUNCTION public.purge_email_otps()
  IS 'Deletes expired/used OTP codes older than 1 hour. Returns the number removed.';

GRANT EXECUTE ON FUNCTION public.purge_email_otps() TO service_role;

-- Best-effort hourly schedule when pg_cron is available (Supabase). If the
-- extension is absent, this is a no-op and the app-side purge still runs.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'purge-email-otps') THEN
      PERFORM cron.schedule('purge-email-otps', '0 * * * *', 'SELECT public.purge_email_otps();');
    END IF;
  END IF;
END;
$$;

-- ##### 144_invitation_token_hash_expires.sql #####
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

COMMIT;

-- ##### Verification : doit renvoyer 0 ligne #####
SELECT expected.table_name, expected.column_name
FROM (VALUES
  ('email_otps', 'attempts'),
  ('email_otps', 'code_salt'),
  ('institution_invitations', 'token_hash'),
  ('institution_invitations', 'expires_at')
) AS expected(table_name, column_name)
WHERE NOT EXISTS (
  SELECT 1 FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = expected.table_name
    AND c.column_name = expected.column_name
);
