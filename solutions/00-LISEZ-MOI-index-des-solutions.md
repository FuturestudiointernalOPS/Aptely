# Répertoire `solutions/` : index

Le dossier [`erreurs/`](../erreurs/00-LISEZ-MOI-index-des-erreurs.md) décrit **les problèmes** (symptôme, cause, statut).
Ce dossier décrit **les solutions** : ce qui a été changé, pourquoi ce choix, comment le vérifier, et ce qui reste à faire.
Une fiche `solutions/NN-…md` porte le même nom que la fiche `erreurs/NN-…md` correspondante.

Chaque fiche contient : le problème en une phrase, la cause racine, la solution apportée (quoi et pourquoi), les fichiers modifiés, le commit, comment vérifier (étapes manuelles et tests automatisés), les limites et suites.

Statuts : **Corrigé**, **Corrigé, à vérifier**, **En cours**, **À faire par vous (action manuelle)**, **Reporté**.

## Audit des parcours du 10/12/2026

Source : `reports/audit-parcours-2026-12-10/RAPPORT.md` et `DECISIONS.md`.

| Fiche erreurs | Fiche solution | Statut | Commit |
|---|---|---|---|
| `erreurs/02` — inscription 500, migrations 140-144 | [`44-check-rouge-outillage-et-migrations-vague-0.md`](44-check-rouge-outillage-et-migrations-vague-0.md) | Corrigé, à vérifier (migrations appliquées sur staging le 11/12/2026) | `59fe8d2` + action manuelle |
| `erreurs/11` — invitations 500, migration 144 | [`44-check-rouge-outillage-et-migrations-vague-0.md`](44-check-rouge-outillage-et-migrations-vague-0.md) | Corrigé, à vérifier (migrations appliquées sur staging le 11/12/2026) | `59fe8d2` + action manuelle |
| `erreurs/40` — sessions, déconnexion, mot de passe | [`40-securite-sessions-logout-et-mot-de-passe.md`](40-securite-sessions-logout-et-mot-de-passe.md) | Corrigé, à vérifier (déconnexion vérifiée en navigateur le 11/12) ; JWT 900 s : À faire par vous | `e205d32` |
| `erreurs/41` — isolation multi-entreprises | [`41-isolation-multi-entreprises-idor-et-fuites.md`](41-isolation-multi-entreprises-idor-et-fuites.md) | Corrigé (S13 : Reporté) | `e205d32` |
| `erreurs/42` — Vault, profil public, badges, RGPD | [`42-vault-profil-public-badges-recommandations-rgpd.md`](42-vault-profil-public-badges-recommandations-rgpd.md) | Corrigé, à vérifier | `e205d32` + migration 145 appliquée |
| `erreurs/43` — gardes front | [`43-gardes-front-acces-pages-protegees-et-apifetch.md`](43-gardes-front-acces-pages-protegees-et-apifetch.md) | Corrigé (redirections vérifiées en navigateur le 11/12) | `e205d32` |
| `erreurs/44` — check, outillage, migrations | [`44-check-rouge-outillage-et-migrations-vague-0.md`](44-check-rouge-outillage-et-migrations-vague-0.md) | Corrigé | `59fe8d2` |
| `erreurs/45` — matching IA | [`45-matching-candidature-jamais-analysee-et-score-sans-rapport.md`](45-matching-candidature-jamais-analysee-et-score-sans-rapport.md) | Corrigé (vérifié en navigateur le 11/12) | `a5b369e` |
| `erreurs/46` — lien de candidature | [`46-lien-candidature-offre-invisible-sans-compte-et-liens-sans-locale.md`](46-lien-candidature-offre-invisible-sans-compte-et-liens-sans-locale.md) | Corrigé (vérifié en navigateur le 11/12) ; P15 hors page de candidature : Reporté | `b037848` |
| `erreurs/47` — brief IA | [`47-brief-ia-candidat-divulgue-role-dna-interne.md`](47-brief-ia-candidat-divulgue-role-dna-interne.md) | Corrigé (vérifié en navigateur le 11/12) | `dd86c7d` |
| `erreurs/48` — bouton Publier, CDI | [`48-publication-offre-sans-bouton-publier-et-contrats-francais.md`](48-publication-offre-sans-bouton-publier-et-contrats-francais.md) | Corrigé (vérifié en navigateur le 11/12) | `2df145b` |
| `erreurs/49` — actions manuelles Supabase | — (liste d'actions, pas de code) | À faire par vous (action manuelle) | — |
| `erreurs/50` — confirmation de candidature | — | Reporté | — |
| `erreurs/51` — offre expirée ouverte | — | Reporté | — |
| `erreurs/52` — offre publique incomplète | — | Reporté | — |
| `erreurs/53` — messages d'erreur en anglais | — | Reporté | — |
| `erreurs/54` — validation des emails | — | Reporté | — |
| `erreurs/55` — « IA en attente », rapport contradictoire | — | Reporté | — |
| `erreurs/56` — score visible par le candidat | — | Reporté (décision produit) | — |
| `erreurs/57` — `apiFetch` sans `isApiSuccess` | — | Reporté | — |
| `erreurs/58` — Vague 3 | — | Reporté | — |
| `erreurs/59` — anomalies du test de fumée | — | Reporté | — |

La passation complète (lancement, état, actions restantes) est dans [`PASSATION.md`](PASSATION.md).

## Ordre de lecture conseillé
1. `44` : l'outillage et les migrations (prérequis à tout le reste).
2. `40` à `43` : la Vague 1, sécurité.
3. `45` à `48` : la Phase 2 (matching, lien de candidature, brief IA, publication).
4. `erreurs/49` : ce qui reste à faire à la main dans Supabase.

## Vérifier l'ensemble
```bash
npm run check              # racine : lint, type-check, knip, tests (backend puis frontend)
npm --prefix FrontEnd run build   # si le routing ou le middleware a changé
```
