# Consignes communes aux agents de correction

Dépôt : `/home/joakh/Documents/FUTURE_STUDIO/BEST_VERSION` (branche `fix/audit-2026-12-10`).
Lis d'abord `AGENTS.md`, `FrontEnd/AGENTS.md`, `Backend/AGENTS.md` et les règles `.cursor/rules/*.mdc`.
Source de vérité des constats : `reports/audit-parcours-2026-12-10/RAPPORT.md` (et `PARTIE_A_audit_technique.md`).
Décisions produit : `reports/audit-parcours-2026-12-10/DECISIONS.md`.

## Interdits absolus
- Ne lis, n'affiche, ne copie jamais le contenu d'un fichier `.env*` ni aucun secret.
- Aucun `git commit`, `git push`, `git stash`, `git checkout`, `git reset` : l'orchestrateur commite.
- N'applique aucune migration sur une base distante. Une nouvelle migration est seulement **écrite** dans `Backend/supabase/migrations/` (numéro donné par l'orchestrateur).
- Ne supprime aucune donnée. N'envoie aucune requête qui écrit sur la base de staging.
- N'arrête pas et ne relance pas les serveurs de dev (backend :4000, frontend :3000). Pas de `next build`.
- Ne modifie **que** les fichiers de ta liste (plus les nouveaux fichiers de test / modules qui y sont rattachés). Si une correction exige un autre fichier, ne le touche pas : décris le changement dans ton rapport.
- `FrontEnd/src/i18n/locales/fr.json` et `en.json` sont réservés : n'y écris pas. Utilise `t(locale, "cle", "Texte FR de repli")` avec de nouvelles clés et liste-les dans ton rapport (clé, FR, EN) ; l'orchestrateur les ajoutera.

## Méthode obligatoire pour chaque constat
1. Confirmer le bug en lisant le code (ne fais pas confiance aveuglément au rapport ; s'il est faux, dis-le).
2. Écrire d'abord un test de régression qui échoue (Backend : Jest dans `Backend/tests/unit/` ; FrontEnd : Vitest `*.test.ts(x)` à côté du code). Si un test est vraiment impossible, explique pourquoi.
3. Correctif minimal, dans le style du code existant (pas de refactor opportuniste, pas de commentaires superflus).
4. Vérifier : `cd Backend && npm run lint && npm run type-check && npx jest --forceExit` et/ou `cd FrontEnd && npm run lint && npm run type-check && npm test`.
   D'autres agents modifient d'autres fichiers en parallèle : une erreur dans un fichier **hors de ta liste** n'est pas de ton ressort, signale-la seulement.
5. Rapport.

## Rapport final (ta réponse)
Pour chaque ID : statut (✅ corrigé / 🟡 partiel / ❌ non corrigé / faux positif), cause confirmée (fichier:ligne), correctif, test ajouté (chemin + nom), résultat des commandes de vérification.
Puis : liste exhaustive des fichiers modifiés/créés ; clés i18n à ajouter (clé | FR | EN) ; changements nécessaires hors de ta liste ; actions manuelles éventuelles.
