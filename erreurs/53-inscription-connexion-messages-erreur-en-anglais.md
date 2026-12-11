# 53 — Inscription et connexion : messages d'erreur serveur affichés bruts en anglais

**Date :** 2026-12-11 (constat de l'audit du 10/12/2026)
**IDs de l'audit :** A1-02 (partie message), §4 « Traductions manquantes »
**Statut :** **Reporté**

> Numéros de ligne au moment de l'audit (commit `89fa6df`).

## Symptôme observé
Sur `/fr`, l'utilisateur voit « Failed to create OTP », « Invalid email address », « Invalid email or password ».

## Cause
- Le front relaie tel quel le champ `error` renvoyé par le backend : `FrontEnd/src/lib/auth.tsx:204` (connexion) ; même schéma sur les écrans d'inscription.
- Le backend renvoie des messages techniques en anglais (`Backend/src/modules/auth/auth.controller.ts`, par exemple `:73`, `:139` pour l'OTP).

## Piste
Faire correspondre côté front les statuts / messages connus à des clés i18n (`t()`), avec un message générique localisé par défaut. Ne pas traduire côté backend (les messages servent aussi aux logs et aux tests).

## Statut
**Reporté.** Note : le message « Current password is incorrect » de la nouvelle route `POST /auth/me/password` (fiche 40) suit la même logique et devrait être vérifié au passage.
