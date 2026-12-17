# 31 — Formulaire de candidature `/apply/[shareLink]` : pré-remplissage profil inopérant et questions obligatoires étape 7 non validées

## Problème (symptômes exacts)
1. Pour un candidat ayant déjà rempli son profil et enregistré son CV sur `/fr/candidate/profile`, l'ouverture de `/fr/apply/<shareLink>` n'affiche ni le CV enregistré, ni le LinkedIn, ni le poste principal/localisation pré-remplis.
2. À l'étape 7 (« Questions personnalisées »), les champs marqués obligatoires (`*`) peuvent être soumis vides sans aucun message de validation client.
3. À l'étape 1, le bandeau d'erreur « Veuillez télécharger votre CV avant de continuer » reste affiché après sélection d'un fichier tant qu'on ne clique pas sur Suivant.
4. Sur la page de présentation du poste, le badge du type de contrat affiche `"Full-time"` en anglais au lieu de `"Temps plein"`.

## Étapes pour reproduire
1. Remplir `/fr/candidate/profile` (titre, ville, LinkedIn, CV) et enregistrer.
2. Ouvrir `/fr/apply/role-HI4ZrHXB` connecté en candidat : les champs et le CV restent vides.
3. Aller jusqu'à l'étape 7 avec des questions marquées `*`, laisser les réponses vides et cliquer sur « Envoyer la candidature finale » : la requête `POST` part quand même.

## Cause racine
- `FrontEnd/src/app/apply/[shareLink]/page.tsx` vérifiait `me?.role === "CANDIDATE"` avant d'appeler `/individuals/me`, mais `GET /auth/me` ne renvoie pas de propriété `role` (`{ id, email, fullName, institutionId, ... }`). La condition était donc toujours fausse et `GET /individuals/me` n'était jamais appelé. De plus, le champ API est `fullName` (camelCase) et non `full_name`.
- `handleSubmit` ne validait pas `roleApplicationForm` pour les questions avec `required === true`.
- L'input fichier CV ne réinitialisait pas `error` sur `onChange`, et `typeLabel` ne mappait que `FULL_TIME` (et non `"Full-time"`).

## Correction appliquée
- **`FrontEnd/src/app/apply/[shareLink]/page.tsx`** :
  - Détection du profil personnel via `!meObj.institutionId && !meObj.isSuperAdmin` (avec fallback `user`) et lecture de `fullName` + pré-remplissage des champs de profil (`linkedin`, `primaryRole`, `city`, `cv_url`, `skills`, `experience`).
  - Validation des questions obligatoires de `roleApplicationForm` dans `handleSubmit` avec le message `apply.public.error.customRequired`.
  - Réinitialisation de l'erreur lors de la sélection d'un fichier CV (`setError(null)`).
  - Mapping des valeurs `"Full-time"`, `"Part-time"`, `"Contract"`, `"Freelance"`, `"Internship"`, `"Trial-to-hire"` dans `typeLabel`.

## Vérification
- `cd FrontEnd && npx tsc --noEmit && npx vitest run && npm run i18n:check` : succès.
- Rejeu navigateur sur `/fr/apply/<shareLink>` avec le compte candidat.

## Statut
**Corrigé**.
