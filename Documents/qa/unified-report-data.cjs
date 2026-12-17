/**
 * Structured bilingual content for the unified Aptely report.
 * Sources: Rapport de correctifs + 4 QA smoke PDFs / MD (2026-10-22).
 */

function t(fr, en) {
  return { fr, en };
}

const SEV = {
  CRITICAL: t("CRITIQUE", "CRITICAL"),
  HIGH: t("ÉLEVÉ", "HIGH"),
  MEDIUM: t("MOYEN", "MEDIUM"),
  LOW: t("FAIBLE", "LOW"),
  TOOL: t("OUTIL", "TOOL"),
};

module.exports = {
  meta: {
    date: "2026-10-22",
    env: t("Local staging Supabase", "Local staging Supabase"),
    baseUrl: "http://localhost:3000",
    apiHealth: "http://localhost:4000/health = OK",
    confidential: t(
      "Aptely · Rapport interne · Confidentiel",
      "Aptely · Internal report · Confidential"
    ),
  },

  cover: {
    brand: "APTELY",
    title: t("Rapport complet QA & correctifs", "Full QA & Fixes Report"),
    subtitle: t(
      "Synthèse des correctifs plateforme + smoke tests des 4 comptes démo",
      "Platform fixes summary + smoke tests for the four demo accounts"
    ),
  },

  toc: {
    title: t("Sommaire", "Contents"),
    items: [
      t("1. Vue d'ensemble", "1. Overview"),
      t("2. Rapport de correctifs", "2. Fixes report"),
      t("3. Smoke QA — Manager", "3. QA smoke — Manager"),
      t("4. Smoke QA — Recruteur", "4. QA smoke — Recruiter"),
      t("5. Smoke QA — Candidat", "5. QA smoke — Candidate"),
      t("6. Smoke QA — Membre", "6. QA smoke — Member"),
      t("7. Totaux & prochaines étapes", "7. Totals & next steps"),
    ],
  },

  overview: {
    title: t("1. Vue d'ensemble", "1. Overview"),
    intro: t(
      "Ce document regroupe (A) le rapport de correctifs plateforme (session, sécurité multi-tenant, IA, rôles) et (B) les résultats du smoke test des comptes démo Manager, Recruteur, Candidat et Membre, réalisé le 22 octobre 2026.",
      "This document combines (A) the platform fixes report (session, multi-tenant security, AI, roles) and (B) smoke-test results for the Manager, Recruiter, Candidate and Member demo accounts, run on 22 October 2026."
    ),
    legend: t(
      "Sévérités correctifs : CRITIQUE = faille / perte d'accès · ÉLEVÉ = fonction cassée · MOYEN = parcours bloqué · FAIBLE = confort. QA smoke : P0/P1 uniquement.",
      "Fix severities: CRITICAL = security / access loss · HIGH = broken feature · MEDIUM = blocked journey · LOW = comfort. QA smoke: P0/P1 only."
    ),
    stats: [
      {
        label: t("Parties correctifs", "Fix parts"),
        value: "6",
      },
      {
        label: t("Rôles smoke-testés", "Roles smoke-tested"),
        value: "4",
      },
      {
        label: t("Bugs QA trouvés / fixés", "QA bugs found / fixed"),
        value: "3 / 3",
      },
      {
        label: t("Bugs QA ouverts", "QA bugs open"),
        value: "0",
      },
    ],
  },

  fixes: {
    title: t("2. Rapport de correctifs", "2. Fixes report"),
    summaryTitle: t("Synthèse par partie", "Summary by part"),
    parts: [
      {
        n: 1,
        title: t("Session et connexion", "Session & login"),
        blurb: t(
          "Retour forcé à la page de connexion, puis connexion impossible pendant ~15 min.",
          "Forced return to the login page, then login impossible for ~15 minutes."
        ),
        items: [
          {
            sev: "CRITICAL",
            title: t(
              "Limite de 100 requêtes / 15 min / IP sur toute l'API, connexion comprise",
              "100 requests / 15 min / IP limit across the whole API, including login"
            ),
            detail: t(
              "Un chargement dashboard fait ~15 requêtes ; les notifications pollent toutes les 30 s. À la limite, /auth/me recevait 429 et renvoyait vers /login. En prod, tous les appels Next partageaient la même IP.",
              "A dashboard load makes ~15 requests; notifications poll every 30s. Once limited, /auth/me returned 429 and redirected to /login. In production all Next server calls shared one IP."
            ),
            fix: t(
              "Compteur par utilisateur authentifié (JWT), 1500 req / 15 min. /auth/me et /auth/refresh exclus. Login/refresh ne comptent que les échecs. Fichiers : rateLimiter.middleware.ts, env.ts, auth.router.ts",
              "Per authenticated user counter (JWT), 1500 req / 15 min. /auth/me and /auth/refresh excluded. Login/refresh only count failures. Files: rateLimiter.middleware.ts, env.ts, auth.router.ts"
            ),
          },
          {
            sev: "HIGH",
            title: t(
              "Tokens Supabase ES256 impossibles à vérifier localement",
              "Supabase ES256 tokens could not be verified locally"
            ),
            detail: t(
              "Supabase signe en ES256 alors que le backend ne savait vérifier que HS256 → retombée sur la limite par IP.",
              "Supabase signs with ES256 while the backend only verified HS256 → fell back to the IP rate limit."
            ),
            fix: t(
              "Vérification ES256 via JWKS (cache + refresh à la rotation). HS256 en temps constant. 4 tests unitaires. Fichiers : auth.middleware.ts, tests/unit/jwt-es256.test.ts",
              "ES256 verification via JWKS (cache + refresh on rotation). Constant-time HS256. 4 unit tests. Files: auth.middleware.ts, tests/unit/jwt-es256.test.ts"
            ),
          },
          {
            sev: "HIGH",
            title: t(
              "Une erreur passagère détruisait une session encore valide",
              "A transient error destroyed a still-valid session"
            ),
            detail: t(
              "Toute erreur sur /auth/me (429, 500…) effaçait les cookies ; le refresh effaçait aussi le refresh token pour tout échec backend.",
              "Any /auth/me error (429, 500…) cleared cookies; refresh also cleared the refresh token on any backend failure."
            ),
            fix: t(
              "Session effacée seulement sur vraie 401 ; refresh token seulement si backend le rejette (400/401). Retry sur refresh planifié. Fichiers : auth.tsx, api/auth/refresh/route.ts",
              "Session cleared only on real 401; refresh token only if backend rejects it (400/401). Retry on scheduled refresh. Files: auth.tsx, api/auth/refresh/route.ts"
            ),
          },
          {
            sev: "MEDIUM",
            title: t(
              "Le tableau de bord ne renouvelait jamais le token",
              "Dashboard never renewed the access token"
            ),
            detail: t(
              "Page SSR redirigeait vers login dès l'expiration du token d'accès (1 h), même avec refresh token valide.",
              "SSR page redirected to login as soon as the 1h access token expired, even with a valid refresh token."
            ),
            fix: t(
              "Composant SessionRecovery renouvelle côté client et recharge ; message d'erreur si échec. Fichiers : dashboard/page.tsx, SessionRecovery.tsx",
              "SessionRecovery renews client-side and reloads; shows an error on failure. Files: dashboard/page.tsx, SessionRecovery.tsx"
            ),
          },
          {
            sev: "TOOL",
            title: t(
              "« Cannot reach the server » après modif des traductions (outil, pas bug produit)",
              "“Cannot reach the server” after i18n edits (tooling, not a product bug)"
            ),
            detail: t(
              "Next 16.2.2 + Turbopack : modifier fr.json/en.json à chaud casse /api (réponse vide).",
              "Next 16.2.2 + Turbopack: hot-editing fr.json/en.json breaks /api (empty responses)."
            ),
            fix: t(
              "Redémarrer npm run dev après modification des traductions.",
              "Restart npm run dev after translation file changes."
            ),
          },
        ],
      },
      {
        n: 2,
        title: t("Propriétaire", "Owner"),
        blurb: t(
          "Accès possible aux données d'une autre entreprise, refus affichés comme succès, pages vides, membres incohérents.",
          "Possible access to another company’s data, denials shown as success, empty pages, inconsistent member management."
        ),
        items: [
          {
            sev: "CRITICAL",
            title: t(
              "Droits vérifiés sur une entreprise, données lues/écrites dans une autre",
              "Permissions checked on one company, data read/written on another"
            ),
            detail: t(
              "requirePermission utilisait X-Workspace-Id ; les contrôleurs lisaient req.user.institutionId → cross-tenant possible.",
              "requirePermission used X-Workspace-Id; controllers used req.user.institutionId → possible cross-tenant access."
            ),
            fix: t(
              "authGuard fixe un seul espace vérifié par requête ; permissions/contrôleurs/webhooks l'utilisent. Fichiers : auth.middleware.ts, permissions.middleware.ts, institution.service.ts, webhooks.controller.ts",
              "authGuard resolves one verified workspace per request; permissions/controllers/webhooks use it. Files: auth.middleware.ts, permissions.middleware.ts, institution.service.ts, webhooks.controller.ts"
            ),
          },
          {
            sev: "CRITICAL",
            title: t(
              "Documents d'onboarding modifiables par n'importe quelle entreprise",
              "Onboarding documents editable by any company"
            ),
            detail: t(
              "Appartenir à une entreprise suffisait pour finaliser le document d'un autre candidat.",
              "Belonging to any company was enough to finalize another candidate’s document."
            ),
            fix: t(
              "Seuls l'auteur ou un membre de l'entreprise propriétaire peuvent finaliser ; chemin = celui délivré à l'envoi. Fichier : onboarding.controller.ts",
              "Only the uploader or a member of the owning company can finalize; path must match the one issued at upload. File: onboarding.controller.ts"
            ),
          },
          {
            sev: "HIGH",
            title: t(
              "Actions refusées affichées comme réussies",
              "Denied actions shown as successful"
            ),
            detail: t(
              "apiFetch renvoyait un objet d'erreur truthy → !!res = succès pour retirer/suspendre/changer rôle/permissions.",
              "apiFetch returned a truthy error object → !!res treated denials as success for remove/suspend/role/permissions."
            ),
            fix: t(
              "Helper isApiSuccess sur 24 fonctions. Fichiers : apiHelper.ts, api.core.ts, api.owner.ts, api.interviews.ts",
              "isApiSuccess helper across 24 functions. Files: apiHelper.ts, api.core.ts, api.owner.ts, api.interviews.ts"
            ),
          },
          {
            sev: "HIGH",
            title: t(
              "Pages Organisation, Webhooks et Congés toujours vides",
              "Organization, Webhooks and Leave pages always empty"
            ),
            detail: t(
              "Double unwrap de la réponse API ; secret webhook jamais affiché.",
              "API response unwrapped twice; webhook secret never shown."
            ),
            fix: t(
              "Lecture correcte des listes et du secret. Fichiers : organization/page.tsx, webhooks/page.tsx, leave/page.tsx",
              "Correct list/secret reading. Files: organization/page.tsx, webhooks/page.tsx, leave/page.tsx"
            ),
          },
          {
            sev: "HIGH",
            title: t(
              "Changer le rôle d'un membre levait sa suspension",
              "Changing a member’s role lifted their suspension"
            ),
            detail: t(
              "Suspension non conservée lors des changements de rôle / suppression de rôle custom.",
              "Suspension not preserved on role changes / custom role deletion."
            ),
            fix: t(
              "Suspension conservée ; admin réactivé garde ADMIN. Fichiers : institution.controller.ts, settings/hr/page.tsx",
              "Suspension preserved; reactivated admin keeps ADMIN. Files: institution.controller.ts, settings/hr/page.tsx"
            ),
          },
          {
            sev: "MEDIUM",
            title: t(
              "Page Équipe limitée aux 20 premiers membres",
              "Team page limited to the first 20 members"
            ),
            detail: t(
              "Au-delà de 20, l'utilisateur courant pouvait manquer → boutons de gestion absents.",
              "Beyond 20, the current user could be missing → management buttons disappeared."
            ),
            fix: t(
              "getHRMembers charge toutes les pages.",
              "getHRMembers loads all pages."
            ),
          },
          {
            sev: "MEDIUM",
            title: t(
              "Dashboard affichait l'ancien espace après changement",
              "Dashboard showed the previous workspace after switching"
            ),
            detail: t(
              "Espace actif non synchronisé correctement vers SSR.",
              "Active workspace not correctly synced to SSR."
            ),
            fix: t(
              "Cookie d'espace actif + vérif membership backend. Fichiers : apiServer.ts, workspace.tsx, auth.tsx",
              "Active-workspace cookie + backend membership check. Files: apiServer.ts, workspace.tsx, auth.tsx"
            ),
          },
          {
            sev: "LOW",
            title: t("Corrections diverses propriétaire", "Misc owner fixes"),
            detail: t(
              "Demandes PENDING hors sélecteur ; dates correctes ; acceptation → rôle Membre ; pas d'écrasement d'institution principale.",
              "PENDING join requests out of switcher; correct dates; accept → Member role; no overwrite of primary institution."
            ),
            fix: t("Divers correctifs UX / état.", "Various UX / state fixes."),
          },
        ],
      },
      {
        n: 3,
        title: t("Analyse IA", "AI analysis"),
        blurb: t(
          "« Échec IA » dès qu'un candidat joignait un PowerPoint.",
          "“AI failure” as soon as a candidate attached a PowerPoint."
        ),
        items: [
          {
            sev: "HIGH",
            title: t(
              "« Échec IA » pour Demo Candidate (fiche Data Engineer)",
              "“AI failure” for Demo Candidate (Data Engineer role)"
            ),
            detail: t(
              "Seul PDF/DOCX correctement lus ; un .pptx (5,4 Mo) envoyait ~5,2M caractères binaires à Gemini → score 0 / Échec IA.",
              "Only PDF/DOCX read correctly; a 5.4MB .pptx sent ~5.2M binary chars to Gemini → score 0 / AI failure."
            ),
            fix: t(
              "Seuls PDF, DOCX et texte ; autres formats ignorés (log). Limite 30k car./doc. Fichier : matching.service.ts. À faire : relancer l'analyse du candidat.",
              "Only PDF, DOCX and text; other formats ignored (logged). 30k chars/doc cap. File: matching.service.ts. Todo: re-run that candidate’s analysis."
            ),
          },
        ],
      },
      {
        n: 4,
        title: t("Administrateur", "Administrator"),
        blurb: t(
          "Un admin pouvait fabriquer une invitation Owner et réécrire ses droits ; ne pouvait pas modifier l'entreprise.",
          "An admin could craft an Owner invite and rewrite their rights; could not edit the company."
        ),
        items: [
          {
            sev: "CRITICAL",
            title: t(
              "Un admin pouvait fabriquer un lien d'invitation « Propriétaire »",
              "An admin could craft an “Owner” invitation link"
            ),
            detail: t(
              "Création de lien sans vérif de rôle/rang ; OWNER possible via API.",
              "Link creation without role/rank checks; OWNER possible via API."
            ),
            fix: t(
              "Rôles prévus seulement (jamais OWNER) ; rang strictement inférieur ; même règle à la régénération. Aucun lien de ce type en base.",
              "Allowed roles only (never OWNER); strictly lower rank; same on regenerate. No such links found in DB."
            ),
          },
          {
            sev: "CRITICAL",
            title: t(
              "Un admin pouvait réécrire les permissions du rôle ADMIN",
              "An admin could rewrite ADMIN role permissions"
            ),
            detail: t(
              "Configuration possible de rôles de rang égal/supérieur.",
              "Could configure equal/higher-rank roles."
            ),
            fix: t(
              "Uniquement rangs strictement inférieurs ; lecture seule sinon ; plafond des rôles custom. Fichiers : institution.controller.ts, permissions/page.tsx",
              "Strictly lower ranks only; otherwise read-only; custom role rank capped. Files: institution.controller.ts, permissions/page.tsx"
            ),
          },
          {
            sev: "HIGH",
            title: t(
              "L'admin ne pouvait pas modifier les infos de l'entreprise",
              "Admin could not edit company information"
            ),
            detail: t(
              "Backend exigeait propriétaire alors que settings.edit est accordé aux admins ; UI cachait formulaire/invitation.",
              "Backend required owner while settings.edit is granted to admins; UI hid form/invite."
            ),
            fix: t(
              "Permissions réelles (settings.edit, members.invite) y compris logo. Fichiers : institution.controller.ts, settings/settings/page.tsx",
              "Real permissions (settings.edit, members.invite) including logo. Files: institution.controller.ts, settings/settings/page.tsx"
            ),
          },
          {
            sev: "HIGH",
            title: t(
              "Un admin arrivé par invitation avait le statut « membre »",
              "An invited admin got “member” status"
            ),
            detail: t(
              "Ne pouvait ni traiter les demandes ni gérer les invitations.",
              "Could neither process join requests nor manage invitations."
            ),
            fix: t(
              "Le statut suit le rôle de l'invitation.",
              "Status follows the invitation role."
            ),
          },
          {
            sev: "MEDIUM",
            title: t("Autres corrections admin", "Other admin fixes"),
            detail: t(
              "Invitation filtrée par rang ; refus ≠ succès ; pagination membres ; boutons custom role masqués hors rang.",
              "Invite filtered by rank; denials ≠ success; member pagination; custom-role buttons hidden out of rank."
            ),
            fix: t("Divers correctifs UI/API.", "Various UI/API fixes."),
          },
        ],
      },
      {
        n: 5,
        title: t("Responsable RH", "HR lead"),
        blurb: t(
          "Boutons proposés puis refusés sans message ; rôle des décideurs jamais enregistré.",
          "Buttons offered then silently denied; decision-maker roles never stored."
        ),
        items: [
          {
            sev: "MEDIUM",
            title: t(
              "Boutons des fiches de poste non conditionnés",
              "Job-post buttons not permission-gated"
            ),
            detail: t(
              "Supprimer proposé sans droit → refus silencieux.",
              "Delete offered without permission → silent denial."
            ),
            fix: t(
              "Boutons alignés sur roles.create/update/delete + message d'échec. Fichier : RolesClient.tsx",
              "Buttons follow roles.create/update/delete + failure toast. File: RolesClient.tsx"
            ),
          },
          {
            sev: "MEDIUM",
            title: t(
              "Boutons d'invitation visibles pour tous les rôles",
              "Invite buttons visible for every role"
            ),
            detail: t(
              "Inviter / Copier lien / Copier code → 403 à chaque clic.",
              "Invite / Copy link / Copy code → 403 on every click."
            ),
            fix: t(
              "Visibles seulement avec members.invite.",
              "Visible only with members.invite."
            ),
          },
          {
            sev: "HIGH",
            title: t(
              "Rôle des décideurs jamais enregistré",
              "Decision-maker roles never persisted"
            ),
            detail: t(
              "decided_by_role / ratified_by_role lus dans un champ vide ; décision finale sans rôle.",
              "decided_by_role / ratified_by_role read from an empty field; final decision stored no role."
            ),
            fix: t(
              "Rôle lu depuis l'adhésion. Fichier : decisions.controller.ts",
              "Role read from membership. File: decisions.controller.ts"
            ),
          },
          {
            sev: "LOW",
            title: t(
              "« Votre rôle actuel : Membre » incorrect sur Permissions",
              "Incorrect “Your current role: Member” on Permissions"
            ),
            detail: t(
              "Affichage du mauvais libellé de rôle.",
              "Wrong role label displayed."
            ),
            fix: t(
              "Affiche le vrai rôle / libellé custom.",
              "Shows real role / custom label."
            ),
          },
        ],
      },
      {
        n: 6,
        title: t("RH", "HR"),
        blurb: t(
          "Création et édition de fiches ouvertes puis refusées à l'enregistrement.",
          "Job-post create/edit opened then denied on save."
        ),
        items: [
          {
            sev: "MEDIUM",
            title: t(
              "Création / édition de fiche ouvertes puis refusées",
              "Job-post create/edit opened then denied"
            ),
            detail: t(
              "Long formulaire puis refus à l'enregistrement.",
              "Long form then denial on save."
            ),
            fix: t(
              "Page create : « Création non autorisée » ; éditeur masqué sans update ; bouton créer sur candidatures gaté. Fichiers : roles/create, roles/[id], applications/page.tsx",
              "Create page: “Creation not allowed”; editor hidden without update; create button gated on applications. Files: roles/create, roles/[id], applications/page.tsx"
            ),
          },
        ],
      },
    ],
    verification: {
      title: t("Vérifications effectuées", "Verification performed"),
      items: [
        t(
          "Sur l'état final : typecheck, lint, knip, i18n (4386 clés), tests backend (10 dont 4 nouveaux), tests front (21) — OK.",
          "Final state: typecheck, lint, knip, i18n (4386 keys), backend tests (10 incl. 4 new), front tests (21) — OK."
        ),
        t(
          "Chaque commit vérifié isolément (typecheck + traductions).",
          "Each commit checked in isolation (typecheck + translations)."
        ),
        t(
          "Checks directs : rate-limit headers, lecture seule DB (IA / invitations), JWKS ES256 réel, serveur front de contrôle Turbopack.",
          "Direct checks: rate-limit headers, read-only DB (AI / invites), real ES256 JWKS, clean front server for Turbopack isolation."
        ),
        t(
          "Non testé dans ce rapport de correctifs : parcours navigateur par rôle + appel Gemini réel (couvert ensuite par le smoke QA ci-dessous).",
          "Not covered in the fixes report itself: per-role browser journeys + real Gemini call (covered later by the QA smoke below)."
        ),
      ],
    },
    knownOpen: {
      title: t("Points connus non traités", "Known open items"),
      items: [
        t(
          "Doublon middleware.ts / src/proxy.ts — seule la gestion de langue de middleware.ts s'exécute.",
          "Duplicate middleware.ts / src/proxy.ts — only middleware.ts locale handling runs."
        ),
        t(
          "admin.signOut(token) déconnecte sur tous les appareils.",
          "admin.signOut(token) signs the user out on all devices."
        ),
        t(
          "Liens email + cookies SameSite=Strict → SSR peut renvoyer à la connexion.",
          "Email links + SameSite=Strict cookies → SSR may bounce to login."
        ),
        t(
          "IA sans fallback ; « Échec IA » confondu avec score 0 %.",
          "AI has no fallback; “AI failure” confused with a real 0% score."
        ),
        t(
          "PPTX ignorés par l'analyse (extraction XML possible).",
          "PPTX ignored by analysis (XML extraction possible)."
        ),
        t(
          "Un admin peut accorder une permission qu'il n'a pas si sa matrice a été réduite.",
          "An admin can grant a permission they lack if their matrix was reduced."
        ),
        t(
          "Trafic anonyme via proxy Next partage l'IP du serveur pour le rate-limit.",
          "Anonymous traffic via Next proxy shares the Next server IP for rate-limiting."
        ),
        t(
          "Page Organisation : fenêtre fermée sans message si création échoue.",
          "Organization page: modal closes with no message when creation fails."
        ),
      ],
    },
    postUpdate: {
      title: t("À faire après mise à jour", "After deploy"),
      items: [
        t("Redémarrer le serveur front (incident Turbopack).", "Restart the front server (Turbopack incident)."),
        t("Relancer l'analyse IA de « Demo Candidate ».", "Re-run AI analysis for “Demo Candidate”."),
        t("Tester le parcours de chaque rôle dans le navigateur (fait — voir parties 3–6).", "Test each role journey in the browser (done — see parts 3–6)."),
      ],
    },
  },

  qa: {
    title: t("Smoke QA — comptes démo", "QA smoke — demo accounts"),
    intro: t(
      "Smoke test des parcours critiques uniquement (P0/P1). Date : 2026-10-22. Environnement : Front localhost:3000 · API localhost:4000 (health OK).",
      "Critical-path smoke only (P0/P1). Date: 2026-10-22. Environment: Front localhost:3000 · API localhost:4000 (health OK)."
    ),
    globalTable: {
      headers: t(
        ["Rôle", "Email", "Pages", "Trouvés", "Fixés", "Ouverts"],
        ["Role", "Email", "Pages", "Found", "Fixed", "Open"]
      ),
      rows: [
        ["Manager", "hiring-manager@aptely.demo", "11", "2", "2", "0"],
        ["Recruiter", "recruiter@aptely.demo", "7", "0", "0", "0"],
        ["Candidate", "candidate@aptely.demo", "10", "0", "0", "0"],
        ["Member", "member@aptely.demo", "8", "1", "1", "0"],
      ],
    },
    roles: [
      {
        key: "manager",
        title: t("3. Smoke QA — Manager", "3. QA smoke — Manager"),
        role: t("Manager recruteur (HIRING_MANAGER)", "Hiring manager (HIRING_MANAGER)"),
        email: "hiring-manager@aptely.demo",
        duration: t(
          "~12 min + revalidation ~4 min",
          "~12 min + revalidation ~4 min"
        ),
        checklist: [
          { url: "/en/login", result: "OK", note: t("Login -> /en/company/dashboard", "Login -> /en/company/dashboard") },
          { url: "/en/company/dashboard", result: "OK", note: t("Dashboard charge ; badge HIRING MANAGER", "Dashboard loads; HIRING MANAGER badge") },
          { url: "/en/company/recruitment/roles", result: "OK", note: t("4 job posts listés après hydrate", "4 job posts listed after hydrate") },
          { url: "/en/company/recruitment/roles/{id}", result: "OK", note: t("Ouverture rôle Architect", "Opened Architect role detail") },
          { url: "/en/company/recruitment/applications", result: "SKIP", note: t("No applications found — TOTAL 0", "No applications found — TOTAL 0") },
          { url: "/en/company/recruitment/interviews", result: "OK", note: t("3 entretiens / scorecards", "3 interviews / scorecards") },
          { url: "/en/company/recruitment/offers", result: "OK", note: t("0 offres ; overlay console apiFetch (dev)", "0 offers; apiFetch console overlay (dev)") },
          { url: "/en/company/settings/organization", result: "OK", note: t("Organisation / départements", "Organization / departments") },
          { url: "/en/company/settings/teams", result: "OK", note: t("Find Your Team (empty browse)", "Find Your Team (empty browse)") },
          { url: "/en/company/analytics", result: "OK", note: t("OK après BUG-003", "OK after BUG-003") },
          { url: "Logout", result: "OK", note: t("Clear session -> /en/login", "Clear session -> /en/login") },
        ],
        bugs: [
          {
            id: "BUG-001",
            severity: "P1",
            status: "FIXED",
            page: "Sidebar /company/*",
            steps: t(
              "Login HM -> land dashboard avant hydrate memberships",
              "Login as HM -> land on dashboard before memberships hydrate"
            ),
            expected: t(
              "Sidebar company + badge HM vs sidebar CANDIDAT intermittente",
              "Company sidebar + HM badge vs intermittent CANDIDATE sidebar"
            ),
            fix: t(
              "workspace.tsx : garder mode institution pendant loading / échec + retry fetch",
              "workspace.tsx: keep institution mode while loading / on failure + retry fetch"
            ),
          },
          {
            id: "BUG-003",
            severity: "P1",
            status: "FIXED",
            page: "/company/analytics",
            steps: t("Login HM -> analytics", "Login as HM -> analytics"),
            expected: t(
              "Page analytics vs ERROR 500 .map undefined",
              "Analytics page vs ERROR 500 .map on undefined"
            ),
            fix: t(
              "analytics/page.tsx : byDepartment?.map / monthlyHires?.map + averageDays null-safe",
              "analytics/page.tsx: byDepartment?.map / monthlyHires?.map + null-safe averageDays"
            ),
          },
        ],
        totals: { found: 2, fixed: 2, open: 0 },
      },
      {
        key: "recruiter",
        title: t("4. Smoke QA — Recruteur", "4. QA smoke — Recruiter"),
        role: t("Recruteur (RECRUITER)", "Recruiter (RECRUITER)"),
        email: "recruiter@aptely.demo",
        duration: "~10 min",
        checklist: [
          { url: "/en/login", result: "OK", note: t("Login OK (AUTH_RATE_LIMIT temporaire QA)", "Login OK (temporary QA AUTH_RATE_LIMIT bump)") },
          { url: "/en/company/dashboard", result: "OK", note: t("Badge RECRUITER, sidebar company", "RECRUITER badge, company sidebar") },
          { url: "/en/company/recruitment/roles", result: "OK", note: t("4 job post sheets", "4 job post sheets") },
          { url: "/en/company/recruitment/applications", result: "OK", note: t("TOTAL 0 — empty state OK", "TOTAL 0 — empty state OK") },
          { url: "/en/company/recruitment/interviews", result: "OK", note: t("0 interviews", "0 interviews") },
          { url: "/en/company/calendar", result: "OK", note: t("Calendrier OK ; Cal.com non connecté", "Calendar OK; Cal.com not connected") },
          { url: "/en/company/recruitment/cv-studio", result: "OK", note: t("CV Studio accessible", "CV Studio accessible") },
          { url: "Logout", result: "OK", note: "—" },
        ],
        bugs: [],
        bugsEmpty: t(
          "Aucun bug P0/P1 trouvé sur ce parcours.",
          "No P0/P1 bugs found on this journey."
        ),
        totals: { found: 0, fixed: 0, open: 0 },
      },
      {
        key: "candidate",
        title: t("5. Smoke QA — Candidat", "5. QA smoke — Candidate"),
        role: t("Candidat", "Candidate"),
        email: "candidate@aptely.demo",
        duration: t("~10 min + logout revalidation ~1 min", "~10 min + logout revalidation ~1 min"),
        checklist: [
          { url: "/en/login", result: "OK", note: t("Redirect -> /en/candidate/dashboard", "Redirect -> /en/candidate/dashboard") },
          { url: "/en/candidate/dashboard", result: "OK", note: t("3 candidatures, sidebar candidat", "3 applications, candidate sidebar") },
          { url: "/en/candidate/profile", result: "OK", note: t("Capability record (0% completeness)", "Capability record (0% completeness)") },
          { url: "/en/candidate/vault", result: "OK", note: t("Proofs empty state OK", "Proofs empty state OK") },
          { url: "/en/candidate/opportunities", result: "OK", note: t("Browse jobs OK", "Browse jobs OK") },
          { url: "/en/candidate/prep", result: "OK", note: t("Interview Prep Centre OK", "Interview Prep Centre OK") },
          { url: "/en/candidate/offers", result: "OK", note: t("Offer hub empty OK", "Offer hub empty OK") },
          { url: "/en/candidate/messages", result: "OK", note: t("Messages empty OK", "Messages empty OK") },
          { url: "/en/company/recruitment/roles/create", result: "OK", note: t("Bloqué -> access-status", "Blocked -> access-status") },
          { url: "Logout", result: "OK", note: t("Logout -> /en/login", "Logout -> /en/login") },
        ],
        bugs: [],
        bugsEmpty: t(
          "Aucun bug P0/P1 trouvé sur ce parcours.",
          "No P0/P1 bugs found on this journey."
        ),
        totals: { found: 0, fixed: 0, open: 0 },
      },
      {
        key: "member",
        title: t("6. Smoke QA — Membre", "6. QA smoke — Member"),
        role: t("Employé / Member (MEMBER)", "Employee / Member (MEMBER)"),
        email: "member@aptely.demo",
        duration: t("~12 min + revalidation authz/logout ~2 min", "~12 min + authz/logout revalidation ~2 min"),
        checklist: [
          { url: "/en/login", result: "OK", note: t("-> /en/company/dashboard", "-> /en/company/dashboard") },
          { url: "/en/company/dashboard", result: "OK", note: t("Badge MEMBER ; sidebar limitée (pas Recruitment)", "MEMBER badge; limited sidebar (no Recruitment)") },
          { url: "/en/company/calendar", result: "OK", note: t("Calendar OK ; Cal.com non connecté", "Calendar OK; Cal.com not connected") },
          { url: "/en/company/employees", result: "OK", note: t("Permission denied: employees.view (attendu)", "Permission denied: employees.view (expected)") },
          { url: "/en/company/employees/leave", result: "SKIP", note: t("Non retesté (même pattern perms)", "Not retested (same perms pattern)") },
          { url: "/en/company/recruitment/roles/create", result: "OK", note: t("Après fix : redirect /roles (BUG-002)", "After fix: redirect /roles (BUG-002)") },
          { url: "/en/company/settings/permissions", result: "OK", note: t("Permissions Matrix read-only", "Permissions Matrix read-only") },
          { url: "Logout", result: "OK", note: t("Logout -> /en/login", "Logout -> /en/login") },
        ],
        bugs: [
          {
            id: "BUG-002",
            severity: "P1",
            status: "FIXED",
            page: "/company/recruitment/roles/create",
            steps: t(
              "Login member -> ouvrir URL create",
              "Login as member -> open create URL"
            ),
            expected: t(
              "Bloqué (pas roles.create) vs formulaire create affiché",
              "Blocked (no roles.create) vs full create form shown"
            ),
            fix: t(
              "Front: hasPermission('roles.create') ; Backend: requirePermission('roles.create') sur POST /roles",
              "Front: hasPermission('roles.create'); Backend: requirePermission('roles.create') on POST /roles"
            ),
          },
        ],
        totals: { found: 1, fixed: 1, open: 0 },
      },
    ],
  },

  finale: {
    title: t("7. Totaux & prochaines étapes", "7. Totals & next steps"),
    qaTotals: {
      found: 3,
      fixed: 3,
      open: 0,
    },
    labels: {
      found: t("Trouvés", "Found"),
      fixed: t("Fixés", "Fixed"),
      open: t("Ouverts", "Open"),
    },
    notesTitle: t("Notes", "Notes"),
    notes: [
      t(
        "AUTH_RATE_LIMIT local temporairement relevé pour enchaîner 4 logins (QA only) — à signaler / revert équipe.",
        "Local AUTH_RATE_LIMIT temporarily raised to chain 4 logins (QA only) — flag / revert with the team."
      ),
      t(
        "Overlay Next « issues » sur console.error apiFetch en dev : non bloquant.",
        "Next “issues” overlay on apiFetch console.error in dev: non-blocking."
      ),
      t(
        "Manager applications (+1) SKIP motivé (0 candidatures démo).",
        "Manager applications (+1) SKIP justified (0 demo applications)."
      ),
    ],
    closing: t(
      "Fin du rapport — Aptely QA & correctifs · 2026-10-22",
      "End of report — Aptely QA & fixes · 2026-10-22"
    ),
  },
};
