# Erreur 3 : au lancement, base inaccessible puis port 3000 occupé

**Date :** 2026-12-03
**Statut :** corrigé (contournement d'environnement, aucun code du projet modifié)

## Problème A : `"db":"error"` et `fetch failed` au démarrage du Backend

- **Symptôme :** `/health` répondait `{"status":"degraded","db":"error"}` et les logs affichaient
  `[STORAGE] Warning: Could not list buckets: fetch failed`.
- **Cause :** le Backend était lancé dans un environnement qui bloque les connexions sortantes. Il
  ne pouvait donc pas joindre Supabase.
- **Solution :** relancer le Backend avec l'accès réseau complet.
  `/health` répond ensuite `{"status":"ok","db":"ok"}`.
- **Chez vous :** ce problème n'existe pas sur votre machine normale (pas de restriction réseau).

## Problème B : le FrontEnd ne répondait pas (port 3000 bloqué)

- **Symptôme :** `curl http://localhost:3000` échouait alors que Next affichait « Ready ». Le journal
  disait : `Another next dev server is already running (PID 115105)`.
- **Cause :** un ancien serveur Next était resté actif. Ma première commande d'arrêt ne tuait que le
  processus parent (`next dev`), pas le processus fils qui tenait le port.
- **Solution :** `pkill -f "next"` (qui arrête tous les processus dont la commande contient
  `next`), puis nouveau `npm run dev`.
- **Chez vous :** si vous voyez « Another next dev server is already running », faites
  `pkill -f next` puis relancez.

## Problème C : réponses vides sur `/api` après une modification à chaud

Voir la fin du fichier `01-inscription-echoue-appel-api-redirige-vers-404.md`. Redémarrer le serveur
Next règle ce cas.

## Non corrigé, signalé

`npm test` dans `Backend/` échoue avec `cross-env: Permission denied` sur cette machine (le fichier
`node_modules/cross-env/dist/bin/cross-env.js` n'est pas exécutable). Je n'ai pas modifié
`node_modules`. Contournement ou réparation : `chmod +x Backend/node_modules/cross-env/dist/bin/cross-env.js`
ou réinstaller avec `npm ci`.
