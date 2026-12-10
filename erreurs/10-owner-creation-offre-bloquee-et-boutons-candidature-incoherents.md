# 10 — Création d'offre bloquée et états incohérents sur la fiche candidature (`ApplicationPanel`)

## Problème (symptômes exacts)
Sur `/fr/company/recruitment/applications/[id]` (ex. candidature au statut `VALIDATED`) :
1. Le bouton **« Créer une offre »** est inaccessible : aucun bloc de décision (`DecisionMaker` / `DecisionRatifier`) ne s'affiche, empêchant la création d'offre depuis une candidature validée.
2. Le bouton **« Valider la candidature »** reste affiché et cliquable alors que la candidature est déjà au statut `VALIDATED`.
3. En l'absence de rapport IA sur une candidature déjà `FINISHED` ou `VALIDATED`, un faux indicateur animé affiche en boucle **« L'IA analyse la candidature… (Durée estimée : 1 à 3 min) »**.
4. Les composants de décision affichent d'anciens libellés hors périmètre (« Recommandation du recruteur », « Ratification directeur », « Décision du manager »).

## Étapes pour reproduire
1. Se connecter en tant qu'Owner sur `http://localhost:3000/fr`.
2. Ouvrir une candidature au statut `VALIDATED` (sans recommandation préalable) via `/fr/company/recruitment/applications/[id]`.
3. Constater l'absence du bloc décision / création d'offre, la présence du bouton « Valider la candidature » et du bandeau « L'IA analyse la candidature… ».

## Cause racine
- `FrontEnd/src/components/ApplicationPanel.tsx` (ligne 633-634) : le composant `DecisionRecommender` a été supprimé lors de la simplification des rôles, mais `<DecisionMaker>` restait conditionné par `decisionState.recommendations.length > 0`. Comme aucune recommandation n'est plus créée (bien que `Backend/src/modules/decisions/decisions.controller.ts` autorise déjà de décider sans recommandation), tout le flux `Décision -> Ratification -> Créer une offre` était inatteignable.
- `ApplicationPanel.tsx` (ligne 1142) : le bouton `Validate application` était rendu pour tout statut non terminal sans vérifier `app.status !== "VALIDATED"`.
- `ApplicationPanel.tsx` (ligne 561) : le bandeau d'analyse IA en cours s'affichait pour tout statut différent de `REJECTED` / `STOPPED` / `HIRED`, y compris `FINISHED` et `VALIDATED`.

## Correction appliquée
- **`FrontEnd/src/components/ApplicationPanel.tsx`** :
  - Suppression du verrou `decisionState.recommendations.length > 0` sur `<DecisionMaker>` (et masquage uniquement pour `REJECTED`, `STOPPED`, `HIRED`).
  - Masquage du bouton `Validate application` lorsque `app.status === "VALIDATED"`.
  - Limitation du spinner « L'IA analyse la candidature… » aux statuts `PENDING` et `ANALYSING`, avec affichage d'un message neutre (`application.detail.aiNotAvailable`) pour `FINISHED` et `VALIDATED` sans rapport.
- **`FrontEnd/src/components/DecisionMaker.tsx`**, **`FrontEnd/src/components/DecisionRatifier.tsx`**, **`FrontEnd/src/i18n/locales/fr.json`**, **`FrontEnd/src/i18n/locales/en.json`** :
  - Remplacement des libellés résiduels par « Recommandation RH : », « Validation de la décision » et « Décision proposée : ».

```tsx
{!decisionState.decision && !["REJECTED", "STOPPED", "HIRED"].includes(app.status) && (
    <DecisionMaker ... />
)}
```

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : succès (23 tests, 4439 clés i18n).
- Rejeu dans le navigateur Owner sur la fiche candidature validée (Phase 1 reprise + Phase 3).

## Statut
**Corrigé**.
