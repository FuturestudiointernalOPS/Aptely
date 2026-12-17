# 50 — Candidature envoyée : aucune confirmation à l'écran ni email au candidat

**Date :** 2026-12-11 (constat de l'audit du 10/12/2026)
**IDs de l'audit :** P12
**Statut :** **Reporté**

## Symptôme observé
Après l'envoi de la candidature (réponse `202`), le candidat revient silencieusement au dashboard : pas d'écran « Candidature envoyée », pas d'email d'accusé de réception.

## Cause
**Non localisée** : l'audit l'a classée NON VÉRIFIABLE (pas de navigateur authentifié pour l'agent technique). Points de départ :
- envoi : `FrontEnd/src/app/apply/[shareLink]/page.tsx` (fin du formulaire en 7 étapes) ;
- backend : `Backend/src/modules/applications/applications.public.controller.ts` (insertion vers `:322`, notifications internes vers `:399`, qui sont d'ailleurs en anglais : `"${fullName} applied for ${roleTitle}"`).

## Précision apportée par le test de fumée du 11/12/2026
Le test navigateur l'a noté « échec », mais c'est un problème d'UX : un écran de confirmation **existe** (`FrontEnd/src/app/apply/[shareLink]/page.tsx:402-428`), mais il ne reste affiché que **3 secondes** avant la redirection automatique vers le dashboard (`page.tsx:215-220`). C'est trop bref pour être lu ; il n'y a ni confirmation persistante (sur le dashboard par exemple) ni email.

## Piste
Écran de confirmation (poste, entreprise, prochaine étape) + email d'accusé de réception localisé, envoyé **après** la réponse au client (voir le piège documenté dans `erreurs/30`).

## Statut
**Reporté.** La correction du lien de candidature (fiche 46, commit `b037848`) est faite ; ce sujet touche le même fichier `apply/[shareLink]/page.tsx`.
