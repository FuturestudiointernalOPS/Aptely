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

## Piste
Écran de confirmation (poste, entreprise, prochaine étape) + email d'accusé de réception localisé, envoyé **après** la réponse au client (voir le piège documenté dans `erreurs/30`).

## Statut
**Reporté.** À traiter après la correction du lien de candidature (fiche 46), qui touche le même fichier.
