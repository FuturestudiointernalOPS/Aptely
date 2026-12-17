# 42 — Vault et profil public : CV exposé, lien non révocable, auto-recommandation, badges trompeurs, RGPD

**Date :** 2026-12-11 (constats de l'audit du 10/12/2026)
**IDs de l'audit :** P3, P4, P5, P6, P8, P9, N4, S8, S9, S10
**Statut :** **Corrigé, à vérifier** (commit `e205d32`, Vague 1, agent 1C ; migration 145 appliquée sur staging le 11/12/2026). Hors périmètre : P17 (fiche 54), consentements fins RGPD (fiche 58), bucket `vault-proofs` (fiche 49).
**Solution :** [`solutions/42-vault-profil-public-badges-recommandations-rgpd.md`](../solutions/42-vault-profil-public-badges-recommandations-rgpd.md)

> Numéros de ligne au moment de l'audit (commit `89fa6df`).

## Problème 1 — Le profil « public » sert le CV complet, sans moyen de couper le lien (P3, P4, P5, S8)

### Symptôme observé
- Ouvert sans être connecté, `/fr/public/profile/<jeton>` affiche « Voir le CV » : le PDF complet du candidat s'ouvre (URL signée du bucket `application-documents`).
- La page `/candidate/export` promettait pourtant un profil sans coordonnées.
- Le lien vaut 7 jours et ne peut pas être désactivé ; un UUID est visible dans l'URL du CV.

### Cause
- `Backend/src/modules/individuals/individuals.controller.ts:456-480` renvoyait toujours `cv_url` (URL signée 1 h, repli sur `links.cv`).
- Jeton valable 7 jours (`:11`) ; le routeur n'exposait que `POST /me/export` (`individuals.router.ts:46`) : **aucune route de révocation**.
- L'upsert sur `individual_profile_id` (`:401-406`) ne régénérait pas le jeton.
- L'UUID venait du chemin de stockage `cv_path` ; un `console.log` journalisait des identifiants (`:446`).

## Problème 2 — Le candidat peut s'auto-recommander (P9, S9)

### Symptôme
Le candidat de démo a pu ouvrir sa propre page de recommandation (`GET /vault/endorse/<jeton>` → 200 dans les logs) : il pouvait la remplir lui-même.

### Cause
- `Backend/src/modules/vault/vault.controller.ts:384-386` : `listEndorsements` renvoyait le `token` au candidat (et le front affichait un bouton « Copier le lien »).
- `submitEndorsement` (`:471-501`) est public, sans vérification d'identité ; `endorser_name` était réécrit librement (`:489`).
- Rien n'interdisait `endorser_email` = email du candidat (`:300-312`).
- En plus (trouvé en revue de sécurité) : les policies RLS `endorsements_owner_all` et `endorsements_hr_read` permettaient, via l'API Supabase directe, au candidat de lire son jeton ou de passer sa ligne en `SUBMITTED`, et à tout compte RH de lire les recommandations de toutes les entreprises.

## Problème 3 — Injection HTML dans l'email de recommandation (N4, S10)

### Symptôme
Aucun visible : un texte contenant du HTML dans le champ « dimension » est envoyé tel quel, depuis le domaine Aptely, à **n'importe quelle** adresse. Vecteur d'hameçonnage.

### Cause
`vault.controller.ts:341-342` interpolait `body.dimension` (200 caractères libres, `vault.schema.ts:36`), `endorser_name` et `full_name` dans le HTML envoyé par Resend, sans échappement ni limite de débit.

## Problème 4 — Badge « Testé » avec un simple lien `example.com` (P8)

### Symptôme
Un lien `example.com` ajouté comme preuve donne le badge « Testé » ; le profil public titre « Compétences vérifiées ».

### Cause
`FrontEnd/src/app/candidate/vault/page.tsx:895-928` calculait le palier en comptant les preuves (1 = Testé, 2+ = Validé, fichier = Expert), sans aucune vérification côté backend (`vault.controller.ts:100-127`).

## Problème 5 — Ni export RGPD ni désactivation du profil public (P6)

### Symptôme
`/candidate/settings` ne propose que nom, email, mot de passe et suppression du compte.

### Cause
Fonctionnalité absente (articles 15 et 20 du RGPD : accès et portabilité).

## Statut détaillé
| Point | Statut |
|---|---|
| CV en opt-in, lien révocable et régénéré, CV servi par jeton (P3, P4, P5, S8) | Corrigé, à vérifier |
| Jeton de recommandation caché, auto-recommandation refusée, policies RLS retirées (P9, S9) | Corrigé, à vérifier |
| Échappement HTML + limite de 10 demandes/heure (N4, S10) | Corrigé, à vérifier |
| Badges Déclaré / Documenté / Vérifié (P8, décision n°1) | Corrigé, à vérifier |
| Export JSON + désactivation du profil public (P6, décision n°7) | Corrigé, à vérifier |
| Consentements fins (P6, suite) | Reporté (fiche 58) |
