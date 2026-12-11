# Erreur 2 : l'inscription échoue en 500 (« Failed to create OTP »), migrations 140 à 144 absentes

**Date :** 2026-12-03
**Statut (mise à jour du 11/12/2026) :** **Corrigé, à vérifier.** Les migrations 140 à 145 ont été appliquées sur la base de staging le 11/12/2026 vers 15h20 (plus aucune colonne manquante). Reste à confirmer par une inscription réelle. Voir aussi `44-check-rouge-outillage-et-migrations-vague-0.md` et `49-actions-manuelles-supabase-jwt-redirect-buckets-cron.md` (production).
**Statut initial :** NON corrigé : une action de votre part était nécessaire
**Fichier fourni :** `erreurs/appliquer-migrations-140-a-144.sql`

## Ce que vous verrez après la correction n°1

L'inscription n'est plus bloquée par un 404, mais le Backend répond désormais :
`500 {"error":"Failed to create OTP"}`. L'écran affichera ce texte (ou un message générique).

## Le problème, expliqué simplement

Le code du Backend (récent) attend que la base de données ait certaines colonnes et fonctions. La
base Supabase de staging, elle, a une structure plus ancienne. Un peu comme un formulaire papier à
jour, mais un classeur dont les tiroirs n'ont pas été refaits.

Une « migration » est un fichier qui met la structure de la base à jour. Le repo en contient 148,
mais les 5 dernières (140 à 144) n'ont **pas été appliquées** à la base de staging.

## Preuves (vérifié sur la vraie base avec la clé de service, sans afficher de clé)

| Élément attendu par le code | Migration | Résultat |
|---|---|---|
| colonne `email_otps.attempts` | 140 | **absente** |
| colonne `email_otps.code_salt` | 141 | **absente** |
| fonction `record_otp_failed_attempt` | 142 | non testée directement (même lot) |
| fonction `purge_email_otps()` | 143 | **absente** |
| colonnes `institution_invitations.token_hash` et `expires_at` | 144 | **absentes** |
| colonne `sorted_talents.role_id` | 137 | présente |
| colonne `roles.share_link_rotated_at` | 139 | présente |

Log du Backend au moment de l'erreur :
`Failed to insert OTP ... : Could not find the 'code_salt' column of 'email_otps' in the schema cache`

La migration 144 concerne le hachage des tokens d'invitation (voir l'explication générale du
projet). Sans elle, **l'invitation de membres ne fonctionnera pas non plus** : le code lit des
colonnes qui n'existent pas.

## Pourquoi je ne l'ai pas corrigé moi-même

- Modifier la structure d'une base **partagée** (staging) n'est pas une opération à faire sans votre
  accord explicite.
- Techniquement, je n'ai pas non plus de moyen de le faire : `Backend/.env` ne contient aucune URL
  de connexion directe à la base (pas de `DATABASE_URL`), et la clé de service ne permet que des
  appels API, pas de modification de structure. Le CLI `supabase` n'est pas installé non plus.
- Je n'ai pas voulu « contourner » le problème en retirant le sel (`code_salt`) du code : c'est une
  protection de sécurité des codes de vérification.

## Ce qu'il faut faire (2 minutes)

1. Ouvrez votre projet Supabase (celui d'`SUPABASE_URL` dans `Backend/.env`) puis **SQL Editor**.
2. Ouvrez le fichier `erreurs/appliquer-migrations-140-a-144.sql`, copiez tout, collez, **Run**.
   Il s'agit exactement des 5 fichiers `Backend/supabase/migrations/140_…` à `144_…`, mis bout à bout.
3. À lancer **une seule fois** : la migration 140 crée une contrainte qui ferait échouer un second
   lancement.
4. Vérifiez : aucun redémarrage n'est nécessaire, refaites simplement l'inscription sur
   http://localhost:3000/register.

Avertissement : la migration 141 annule les codes d'inscription encore valides. Les utilisateurs
concernés devront simplement demander un nouveau code.

## Lire le code de vérification (l'email n'est pas envoyé)

`Backend/.env` contient `EMAIL_LOG_ONLY=true` : aucun email n'est envoyé. Le Backend écrit un aperçu
du message dans ses logs. Le code à 6 chiffres devrait s'y trouver :

```bash
grep -a "LOG_ONLY" /tmp/aptely-backend.log | tail -5
```

(Ou regardez directement le terminal où tourne `npm run dev` du Backend.) Je n'ai pas pu vérifier que
le code figure bien dans les 240 premiers caractères de l'aperçu, car l'étape précédente échoue
avant l'envoi.

## Prévention

Avant de lancer le projet sur une base existante, comparer les migrations du repo à celles
appliquées. Ce problème rejoint l'opportunité O-018 du document `Aptely_Improvement_Opportunities.md`
(discipline sur les migrations).
