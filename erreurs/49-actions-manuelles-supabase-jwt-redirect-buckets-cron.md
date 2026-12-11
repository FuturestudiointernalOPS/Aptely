# 49 — Actions manuelles restantes côté Supabase et infrastructure

**Date :** 2026-12-11
**IDs de l'audit liés :** S2 (décision n°8), A1-02 / A1-03 (migrations), P3 / S8 (buckets), Vague 3 (bucket `vault-proofs` public)
**Statut :** **À faire par vous (action manuelle)**. Aucune de ces actions ne peut être faite depuis le code.

> Aucune valeur secrète (mot de passe, clé, URL de connexion) ne doit être recopiée dans ce dépôt. Les noms de variables cités ci-dessous sont des noms, pas des valeurs.

## Déjà fait
- **Migrations 140 à 145 appliquées sur la base de staging le 11/12/2026 vers 15h20.** Vérifié : plus aucune colonne manquante. La 145 ajoute `profile_export_tokens.include_cv`, `endorsements.email_sent_at` et retire les policies RLS `endorsements_owner_all` et `endorsements_hr_read`.
- Au démarrage, le backend journalise désormais toute colonne attendue manquante (`[schema-check]`, voir fiche 44). Si cette ligne apparaît, une migration manque.

## À faire

| # | Action | Où | Pourquoi | Lien |
|---|---|---|---|---|
| 1 | Régler la durée du JWT à **900 s** (15 min) | Dashboard Supabase > Authentication > JWT expiry | Le backend vérifie les jetons localement : un jeton volé reste valide jusqu'à son expiration. La révocation en mémoire (Vague 1) dure 1 h (`REVOCATION_TTL_MS` dans `Backend/src/middleware/auth.middleware.ts`) : elle doit rester plus longue que la durée du JWT. | Fiche 40, décision n°8 |
| 2 | **Faire tourner le mot de passe de la base** | Dashboard Supabase > Database settings | Le mot de passe a circulé pendant l'application manuelle des migrations. Mettre à jour ensuite les environnements qui l'utilisent, sans jamais le committer. | — |
| 3 | Ajouter les **Redirect URLs** `/auth/callback` et `/reset-password` (pour chaque domaine : local, staging, prod, et leurs variantes `/fr` / `/en` si le flux les utilise) | Dashboard Supabase > Authentication > URL Configuration | Sans elles, la connexion Google et le lien « mot de passe oublié » renvoient vers une URL refusée. | — |
| 4 | Vérifier les buckets **`logos`** et **`vault-proofs`** (existence, visibilité) | Dashboard Supabase > Storage | `Backend/src/services/storage.service.ts:20` les déclare **publics** (`PUBLIC_BUCKETS`) et ne les crée que s'ils manquent. Un bucket public sert ses fichiers à quiconque connaît l'URL : acceptable pour `logos`, discutable pour `vault-proofs` (preuves du candidat, sujet reporté en Vague 3, fiche 58). | Fiches 42, 58 |
| 5 | Planifier le **cron des rappels d'entretien** | `pg_cron` (Supabase) ou planificateur externe | La route `POST /interviews/send-reminders` (`Backend/src/modules/interviews/interviews.router.ts:68-72`) envoie les rappels 48 h / 2 h, mais seulement si quelqu'un l'appelle. Elle est protégée par le secret `CRON_SECRET` (variable d'environnement du backend, voir `Backend/src/config/env.ts:30-31`). Sans cron, aucun rappel ne part. | — |
| 6 | Appliquer les migrations 140 à 145 sur la **production** avant d'y déployer le code de Vague 1 | SQL Editor Supabase (prod) | Sinon erreurs 500 « column … does not exist » (fiches 02, 11, 44). | Fiche 44 |
| 7 | Tester réellement une **inscription** et une **invitation RH** sur staging | Navigateur | Les fiches 02 et 11 sont « Corrigé, à vérifier » tant que ce test n'est pas fait. | Fiches 02, 11 |
| 8 | Nettoyer les données de test créées par l'audit | Supabase staging | Audit du 10/12 : `reports/audit-parcours-2026-12-10/RAPPORT.md`, annexe D. Test de fumée du 11/12 : liste dans la fiche 59. **Nettoyage manuel uniquement**, ne pas automatiser. | Fiche 59 |
