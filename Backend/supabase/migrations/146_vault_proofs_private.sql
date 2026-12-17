-- =============================================================================
-- 146_vault_proofs_private.sql
-- Pourquoi : le bucket vault-proofs était public ; toute personne disposant de
-- l'URL pouvait lire les preuves des candidats. Le backend sert désormais des
-- URL signées. Idempotent.
-- =============================================================================

UPDATE storage.buckets
SET public = false
WHERE id = 'vault-proofs' AND public = true;
