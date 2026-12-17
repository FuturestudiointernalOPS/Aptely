-- =============================================================================
-- 147_show_salary_on_public_offer.sql
-- Pourquoi : décision produit n°3 — la fourchette salariale sur l'offre publique est opt-in.
-- Rétrocompat : défaut false (aucun salaire affiché tant que l'entreprise ne coche pas).
-- =============================================================================

ALTER TABLE public.roles
  ADD COLUMN IF NOT EXISTS show_salary_on_public_offer BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.roles.show_salary_on_public_offer IS
  'When true, GET /roles/public/:shareLink may expose salary range from role_dna.full_form_json.';