# Décisions produit — corrections de l'audit (10/12/2026)

Décisions prises par le product owner avant les corrections. Les sous-agents doivent s'y conformer.

| # | Sujet | Décision |
|---|---|---|
| 1 | Badges du Vault (P8) | **Déclaré** (1 preuve) / **Documenté** (2+ preuves ou un fichier) / **Vérifié** (au moins 1 recommandation d'un référent dont l'email est confirmé). Le profil public ne doit plus titrer « Compétences vérifiées » pour des badges Déclaré/Documenté. |
| 2 | CV sur le profil public (P3) | **Opt-in** : masqué par défaut, le candidat coche « Inclure mon CV ». |
| 3 | Salaire dans l'offre publique (A1-10) | **Opt-in** : l'entreprise choisit d'afficher la fourchette. |
| 4 | Modules RH vides (A1-11) | **Ajout manuel + import CSV des salariés.** |
| 5 | `compensation.manage` pour le rôle RH (S13) | **Retirée** des permissions par défaut du rôle RH ; l'Owner peut l'accorder dans la matrice. |
| 6 | Page `/tarifs` (A1-13) | **Pas de prix** ; répondre clairement à la FAQ « engagement » et indiquer « tarif sur devis ». |
| 7 | RGPD candidat (P6) | **Maintenant** : export JSON des données + désactivation du profil public. Consentements fins plus tard. |
| 8 | Durée de vie du jeton d'accès (S2) | **15 minutes**, réglée dans le dashboard Supabase (Auth > JWT expiry) — action manuelle. Côté code : invalidation du cache utilisateur au logout. |
