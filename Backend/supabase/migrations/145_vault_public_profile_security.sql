-- =============================================================================
-- 145_vault_public_profile_security.sql
-- Pourquoi : audit du 10/12/2026 (P3, P8, P9).
--   * profile_export_tokens.include_cv : le CV n'apparaît sur le profil public
--     que si le candidat l'a choisi (opt-in). Faux par défaut, y compris pour
--     les liens déjà partagés : ils cessent d'exposer le CV.
--   * endorsements.email_sent_at : date d'envoi de l'email qui contient le lien
--     de recommandation. Le jeton n'est plus jamais renvoyé au candidat : une
--     recommandation soumise dont l'email a été envoyé vient donc du titulaire
--     de l'adresse, condition du badge « Vérifié ». Les demandes antérieures
--     restent à NULL (leur jeton a pu être vu par le candidat).
--   * Policies RLS de endorsements retirées : « owner_all » laissait le candidat
--     lire le jeton ou passer sa ligne en SUBMITTED via l'API Supabase (clé anon +
--     son JWT), donc fabriquer un badge « Vérifié » ; « hr_read » laissait tout
--     compte RH lire les recommandations de toutes les entreprises. Le frontend
--     n'accède jamais à cette table directement : seul le backend (service role,
--     qui contourne la RLS) la lit et l'écrit. RLS reste activée, donc sans policy
--     anon/authenticated n'ont plus aucun accès.
-- Additive et idempotente. À appliquer AVANT de déployer le code qui lit ces
-- colonnes (sinon erreurs 500 « column … does not exist »).
-- =============================================================================

ALTER TABLE profile_export_tokens
  ADD COLUMN IF NOT EXISTS include_cv BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE endorsements
  ADD COLUMN IF NOT EXISTS email_sent_at TIMESTAMPTZ;

ALTER TABLE endorsements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "endorsements_owner_all" ON endorsements;
DROP POLICY IF EXISTS "endorsements_hr_read" ON endorsements;
