#!/usr/bin/env python3
"""Generate attractive English PDF from Aptely_Improvement_Opportunities.md content."""

from pathlib import Path

from fpdf import FPDF

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "Aptely_Improvement_Opportunities_EN.pdf"
FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")

C_INK = (28, 35, 45)
C_MUTED = (95, 105, 120)
C_ACCENT = (15, 118, 110)
C_ACCENT_DARK = (13, 90, 85)
C_ACCENT_SOFT = (232, 245, 243)
C_COVER = (15, 55, 58)
C_WHITE = (255, 255, 255)
C_LINE = (220, 226, 232)
C_ROW = (248, 250, 252)
C_P0 = (153, 27, 27)
C_P0_SOFT = (254, 242, 242)
C_P1 = (180, 83, 9)
C_P1_SOFT = (255, 247, 237)
C_P2 = (30, 64, 175)
C_P2_SOFT = (238, 242, 255)
C_P3 = (95, 105, 120)
C_P3_SOFT = (243, 244, 246)
C_OK = (4, 120, 87)
C_OK_SOFT = (236, 253, 245)
C_DANGER = (153, 27, 27)
C_DANGER_SOFT = (254, 242, 242)

OPPS = [
    {
        "id": "O-001",
        "title": "Make vault-proofs private (signed URLs) — F-B06",
        "domain": "Security",
        "priority": "P0",
        "effort": "M",
        "why": "Bucket is public=true with open SELECT. Vault proofs (PDF/images) use getPublicUrl — any leaked URL is readable without auth. INSERT allows any authenticated user without folder constraint.",
        "proof": "054_vault_storage_bucket.sql · storage.service.ts PUBLIC_BUCKETS · vault.controller.ts getPublicUrl",
        "how": [
            "Migration: set bucket public=false; ownership-based SELECT policy",
            "Harden INSERT: require current-profile folder prefix",
            "Replace getPublicUrl with createSignedUrl; remove vault-proofs from PUBLIC_BUCKETS",
            "QA: signed URL OK; raw public URL → 403/404",
        ],
        "files": "New migration · storage.service.ts · vault.controller.ts",
        "done": "Bucket private; no vault getPublicUrl; upload+signed-read test green",
    },
    {
        "id": "O-002",
        "title": "Stop persisting invite tokens in plaintext",
        "domain": "Security",
        "priority": "P1",
        "effort": "M",
        "why": "Hash + expires_at exist, but plaintext token is still stored. A DB leak exposes every active invite.",
        "proof": "institution.service.ts inviteTokenPersistFields writes token + token_hash; legacy .eq('token') fallback",
        "how": [
            "New invites: persist only token_hash + expires_at; return plaintext once in API response",
            "Keep plaintext read fallback until backfill/rotation",
            "Rotate legacy cleartext invites",
            "Document FE contract (join URL from create response only)",
        ],
        "files": "institution.service.ts · institution.controller.ts · optional nullable token migration",
        "done": "New rows without usable plaintext; hash join OK; invite-token tests updated",
    },
    {
        "id": "O-003",
        "title": "Gate PUT /permissions/:role with members.roles",
        "domain": "Security / Backend",
        "priority": "P1",
        "effort": "S",
        "why": "Write still uses hrGuard=applications.view while controller re-checks members.roles — fragile surface and inconsistent errors.",
        "proof": "institution.router.ts put …hrGuard; hrGuard=applications.view; controller checkPermission members.roles",
        "how": [
            "Replace hrGuard with authGuard + requirePermission('members.roles')",
            "Add route test: Recruiter → 403, OWNER → 200",
        ],
        "files": "institution.router.ts · Backend tests",
        "done": "Route middleware = members.roles; 403/200 test green",
    },
    {
        "id": "O-004",
        "title": "Track B — Consume /institution/me/profile (UX personas)",
        "domain": "Product / FrontEnd",
        "priority": "P1",
        "effort": "L",
        "why": "Backend persona contract exists; FE still hard-codes role lists in Sidebar/dashboard — UX simplification not shipped.",
        "proof": "GET /me/profile + resolvePersona on BE; workspace.tsx ROLE_RANK mirror; no me/profile fetch; FULL_HR / LAYOUTS on FE",
        "how": [
            "Add institutionMeProfileApi + WorkspaceProvider fetch",
            "usePersona() + ROLE_PERSONAS_V1 flag (default off)",
            "Map LAYOUTS → 3 variants; align Sidebar / BottomTabBar / companyAccess",
            "CUSTOM stays hasPermission-gated",
        ],
        "files": "workspace.tsx · routes.ts · dashboard/page.tsx · Sidebar.tsx · companyAccess.ts",
        "done": "Flag on → 3 experiences; flag off → current; CUSTOM unchanged",
    },
    {
        "id": "O-005",
        "title": "Build workspace switcher UI",
        "domain": "Product / FrontEnd",
        "priority": "P1",
        "effort": "M",
        "why": "Multi-membership + switchTo + X-Workspace-Id exist; only workspaces/new calls switchTo. Multi-company users cannot switch.",
        "proof": "workspace.tsx switchTo/memberships; sole caller workspaces/new; TopBar has no workspace menu",
        "how": [
            "WorkspaceSwitcher dropdown on memberships + switchTo(null) for personal",
            "Show only if memberships.length > 1 (or PO rule)",
            "Place in TopBar; fr/en i18n",
        ],
        "files": "TopBar.tsx · new component · workspace.tsx",
        "done": "A↔B switch updates perms/data; hidden for single membership",
    },
    {
        "id": "O-006",
        "title": "Complete permissions editor (19 → 25)",
        "domain": "Product / FrontEnd",
        "priority": "P1",
        "effort": "S",
        "why": "ALL_PERMISSIONS includes goals/retention/learning/compensation; UI omits them — custom roles cannot grant Phase-4 perms.",
        "proof": "permissions.middleware.ts ALL_PERMISSIONS; permissions/page.tsx PERMISSION_GROUPS stops at payroll",
        "how": [
            "Add Performance & HR group to PERMISSION_GROUPS",
            "Verify save/load round-trip for new keys",
            "Optional: Owner-only page access",
        ],
        "files": "FrontEnd/.../settings/permissions/page.tsx",
        "done": "25 editable keys; save/reload OK",
    },
    {
        "id": "O-007",
        "title": "Single source of truth for candidate profile % (INV-004)",
        "domain": "Product / FrontEnd",
        "priority": "P1",
        "effort": "S–M",
        "why": "Local computeProfileScore vs /vault/me/score disagree — trust issue for candidates.",
        "proof": "Documents/qa/ISSUES_INVENTORY.md INV-004; profile page vs vault score API",
        "how": [
            "Pick vault API as single source",
            "Replace local formula everywhere",
            "Unit test parity across surfaces",
        ],
        "files": "candidate/profile · candidate dashboard · vault module",
        "done": "Same % on profile = dashboard = API",
    },
    {
        "id": "O-008",
        "title": "Extend CI: run on dev + FrontEnd build",
        "domain": "DX / CI",
        "priority": "P1",
        "effort": "S",
        "why": "Push CI only on main/master; FE job has no build step — Next build breaks slip through.",
        "proof": ".github/workflows/ci.yml push branches [main, master]; FE job lacks npm run build",
        "how": [
            "Add dev to push branches",
            "Add FE build step (dummy NEXT_PUBLIC_* if needed)",
        ],
        "files": ".github/workflows/ci.yml",
        "done": "Push to dev runs CI; FE build fails on broken imports",
    },
    {
        "id": "O-009",
        "title": "Broaden backend tests beyond pure units",
        "domain": "Quality / Backend",
        "priority": "P1",
        "effort": "L",
        "why": "Only 4 unit files (RBAC, invite-token, jwt, helpers). No route-level coverage for critical gates.",
        "proof": "Backend/tests/unit/*.test.ts (4); test:integration script exists but thin suite",
        "how": [
            "Add 5–8 targeted integration tests: members.view, permissions PUT, me/profile, multi-join, expired invite",
            "Keep unit RBAC as fast net",
            "Wire integration job in CI (nightly if slow)",
        ],
        "files": "Backend/tests/ · institution routers",
        "done": "≥5 critical route scenarios green in CI",
    },
    {
        "id": "O-010",
        "title": "Structured logging (pino) — reduce console.*",
        "domain": "DX / Backend",
        "priority": "P2",
        "effort": "M",
        "why": "pino only in cv-studio; rest uses console — weaker ops/Sentry signal.",
        "proof": "cv-studio uses pino; many console.* in institution/email/individuals; Sentry in app.ts",
        "how": [
            "Add utils/logger.ts (pino + redaction)",
            "Migrate auth, institution, email, vault first",
            "Sentry breadcrumbs from logger",
        ],
        "files": "New logger · critical modules",
        "done": "auth/institution/email without raw console.log; consistent levels",
    },
    {
        "id": "O-011",
        "title": "Sync OpenAPI with live endpoints (/me/profile)",
        "domain": "DX / CI",
        "priority": "P2",
        "effort": "S",
        "why": "openapi.yaml documents /me/permissions but not /me/profile — Track B contract undiscoverable.",
        "proof": "openapi.yaml /institution/me* without /profile; live route GET /me/profile",
        "how": [
            "Add path + persona response schema",
            "Later: CI drift check router vs OpenAPI",
        ],
        "files": "Backend/src/openapi.yaml",
        "done": "Swagger shows /institution/me/profile with JSON contract",
    },
    {
        "id": "O-012",
        "title": "Remove ghost de/pt locales from Next config",
        "domain": "FrontEnd / DX",
        "priority": "P2",
        "effort": "S",
        "why": "SUPPORTED_LOCALES is fr|en and de.json/pt.json missing, but next.config still rewrites de/pt.",
        "proof": "i18n.ts SUPPORTED_LOCALES; next.config locales fr,en,de,pt; no de/pt JSON files",
        "how": [
            "Align Next config to fr|en OR ship de/pt + i18n check",
            "Prefer removing de/pt until supported",
        ],
        "files": "next.config.mjs · middleware.ts",
        "done": "Single locale source of truth",
    },
    {
        "id": "O-013",
        "title": "Product decision: Phase 4 nav (INV-006)",
        "domain": "Product",
        "priority": "P2",
        "effort": "S–M",
        "why": "Employees/payroll/goals pages exist; nav often hard-disabled or modules inactive — demo/QA confusion.",
        "proof": "ISSUES_INVENTORY INV-006; Sidebar module gates; /institution/me/modules",
        "how": [
            "Decide: nav = hasModule && hasPermission OR modules off until GA",
            "Document in PRODUCT.md",
            "Demo seed: activate intended modules",
        ],
        "files": "Sidebar.tsx · institution_modules · PRODUCT.md",
        "done": "Nav behavior matches written rule + demo seed",
    },
    {
        "id": "O-014",
        "title": "Email health / dead-letter queue (INV-002)",
        "domain": "Backend / Ops",
        "priority": "P2",
        "effort": "M",
        "why": "Invalid Resend keys saturated email_queue. Health exposes email status but dead-letter policy is unclear.",
        "proof": "email.service.ts queue; /health email; QA INV-002",
        "how": [
            "Cap retries; mark dead quickly on Resend 401",
            "Admin metric or log for dead-letter",
            "Document RESEND_API_KEY in Backend README",
        ],
        "files": "email.service.ts · ops docs",
        "done": "Auth fail → immediate dead; health reflects state",
    },
    {
        "id": "O-015",
        "title": "Deduplicate FrontEnd ROLE_RANK",
        "domain": "DX / FrontEnd",
        "priority": "P2",
        "effort": "S",
        "why": "Manual mirror of backend ranks in workspace.tsx will drift again.",
        "proof": "workspace.tsx ROLE_RANK; BE exports ROLE_RANK/roleRank; /me/profile returns rank",
        "how": [
            "Use profile.rank from /me/profile for UI comparisons",
            "Stop editing a local rank table",
        ],
        "files": "workspace.tsx · team/permissions UI",
        "done": "No hard-coded rank table driving UI decisions",
    },
    {
        "id": "O-016",
        "title": "Reduce catch-all hrGuard (applications.view)",
        "domain": "Backend / Security",
        "priority": "P2",
        "effort": "M–L",
        "why": "Many institution routes still behind applications.view — inconsistent 403/200 for non-recruitment members.",
        "proof": "institution.router.ts hrGuard on leave, get /, personal-settings, invitations list; stale comment",
        "how": [
            "Inventory route → minimal real permission",
            "Replace progressively (e.g. personal-settings → auth only)",
            "Per-route tests",
        ],
        "files": "institution.router.ts",
        "done": "Documented route/permission table; stale comment gone",
    },
    {
        "id": "O-017",
        "title": "Monorepo DX (docs / root scripts)",
        "domain": "DX / CI",
        "priority": "P3",
        "effort": "S",
        "why": "Root orchestrates checks but root lockfile is nearly empty — onboarding friction.",
        "proof": "Root package.json check:*; tiny package-lock.json; Backend/FrontEnd isolated",
        "how": [
            "Document npm --prefix … ci + npm run check",
            "Optional workspaces later (Docker risk)",
        ],
        "files": "Root README · package.json",
        "done": "Getting started in <10 commands",
    },
    {
        "id": "O-018",
        "title": "Legacy migration discipline (table name / RLS patterns)",
        "domain": "DB / RLS",
        "priority": "P3",
        "effort": "S",
        "why": "Old migrations typo institution_memberships; BE uses supabaseAdmin — new migrations must not copy bad patterns.",
        "proof": "Historical 078 memberships typo; widespread supabaseAdmin + RLS as backstop",
        "how": [
            "PR checklist: real table names; no memberships typo",
            "Doc: app = authz source; RLS = safety net",
            "Do not rewrite 148 files",
        ],
        "files": "migrations/ · DB.md / CONTRIBUTING",
        "done": "Doc + template; optional CI rg on new files",
    },
]

WAVES = {
    "This week": [
        "O-001 vault private (P0) — absolute priority",
        "Quick wins: O-003, O-006, O-008, O-011, O-012",
        "Kick off Track B: O-004 (flag + profile fetch) + O-005 switcher skeleton",
    ],
    "This month": [
        "Finish Track B (O-004 dashboard/nav, O-005, O-015)",
        "O-002 plaintext invites off",
        "O-007 single profile score · O-009 top 5 integration tests",
        "O-013 / O-014 product decision + email dead-letter",
    ],
    "Later": [
        "O-010 global pino logger",
        "O-016 systematic hrGuard review",
        "O-017 / O-018 monorepo DX + migration discipline",
        "Observability (FE Sentry, email queue metrics)",
    ],
}

OUT_OF_SCOPE = [
    ("Collapse DB to 3 roles", "Breaks customs, invites, ranks, history — product forbid"),
    ("Rename/drop role_specialization enum", "Destructive migration across FE/BE"),
    ("Merge permission tables / drop customs", "Enterprise flexibility"),
    ("Trigger 069_drop_profiles_role", "Legacy still written; deferred plan"),
    ("Rewrite all RLS to replace app authz", "Huge cost; harden app + targeted nets (vault)"),
    ("Ship full de/pt i18n now", "4400+ keys — align config first (O-012)"),
    ("Turborepo/Nx immediately", "Low gain vs Docker/CI risk — docs first"),
]


class PDF(FPDF):
    def __init__(self):
        super().__init__(orientation="P", unit="mm", format="A4")
        self.alias_nb_pages()
        self.set_auto_page_break(auto=True, margin=16)
        self.set_margins(14, 14, 14)
        self.add_font("DejaVu", "", str(FONT_DIR / "DejaVuSans.ttf"))
        self.add_font("DejaVu", "B", str(FONT_DIR / "DejaVuSans-Bold.ttf"))

    def header(self):
        if self.page_no() == 1:
            return
        self.set_fill_color(*C_ACCENT)
        self.rect(0, 0, 210, 3, "F")
        self.set_y(6)
        self.set_font("DejaVu", "", 7.5)
        self.set_text_color(*C_MUTED)
        self.cell(0, 5, "Aptely — Improvement Opportunities")
        self.set_font("DejaVu", "B", 7.5)
        self.set_text_color(*C_ACCENT)
        self.set_xy(self.w - self.r_margin - 16, 6)
        self.cell(16, 5, "EN", align="R")
        self.set_draw_color(*C_LINE)
        self.line(self.l_margin, 12, self.w - self.r_margin, 12)
        self.set_y(15)

    def footer(self):
        if self.page_no() == 1:
            return
        self.set_y(-12)
        self.set_draw_color(*C_LINE)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.set_y(-10)
        self.set_font("DejaVu", "", 7)
        self.set_text_color(*C_MUTED)
        self.cell(0, 6, f"Read-only audit · No code changes  ·  Page {self.page_no()}/{{nb}}", align="C")

    def _rx(self):
        self.set_x(self.l_margin)

    def rounded_rect(self, x, y, w, h, r, style=""):
        try:
            super().rounded_rect(x, y, w, h, r, style=style)
        except Exception:
            self.rect(x, y, w, h, style)

    def cover(self):
        self.add_page()
        self.set_fill_color(*C_COVER)
        self.rect(0, 0, 210, 108, "F")
        self.set_fill_color(*C_ACCENT)
        self.rect(0, 108, 210, 4, "F")

        self.set_xy(18, 28)
        self.set_font("DejaVu", "B", 9)
        self.set_text_color(120, 210, 200)
        self.cell(0, 6, "TECHNICAL AUDIT · ACTIONABLE BACKLOG")

        self.set_xy(18, 44)
        self.set_font("DejaVu", "B", 26)
        self.set_text_color(*C_WHITE)
        self.multi_cell(174, 11, "Improvement Opportunities")

        self.set_xy(18, 78)
        self.set_font("DejaVu", "", 11)
        self.set_text_color(190, 210, 208)
        self.multi_cell(174, 6, "Backend · FrontEnd · Supabase · CI  ·  18 opportunities ranked by impact")

        # Meta cards
        meta = [
            ("Date", "2026-11-27"),
            ("Method", "Static repo exploration"),
            ("Scope", "BE + FE + migrations + CI"),
            ("Constraint", "UX personas on RBAC — no DB role collapse"),
        ]
        y = 126
        cw = (self.epw - 6) / 2
        for i, (lab, val) in enumerate(meta):
            col, row = i % 2, i // 2
            x = self.l_margin + col * (cw + 6)
            yy = y + row * 26
            self.set_fill_color(*C_ROW)
            self.set_draw_color(*C_LINE)
            self.rounded_rect(x, yy, cw, 22, 2, "DF")
            self.set_xy(x + 4, yy + 4)
            self.set_font("DejaVu", "B", 7)
            self.set_text_color(*C_ACCENT)
            self.cell(0, 4, lab.upper())
            self.set_xy(x + 4, yy + 11)
            self.set_font("DejaVu", "", 8.5)
            self.set_text_color(*C_INK)
            self.multi_cell(cw - 8, 4.5, val)

        # Priority chips
        self.set_xy(18, 190)
        self.set_font("DejaVu", "B", 9)
        self.set_text_color(*C_INK)
        self.cell(0, 6, "Priority mix")
        chips = [("P0 ×1", C_P0, C_P0_SOFT), ("P1 ×8", C_P1, C_P1_SOFT), ("P2 ×7", C_P2, C_P2_SOFT), ("P3 ×2", C_P3, C_P3_SOFT)]
        x = self.l_margin
        for label, fg, bg in chips:
            self.set_fill_color(*bg)
            self.set_draw_color(*fg)
            self.rounded_rect(x, 198, 28, 10, 2, "DF")
            self.set_xy(x, 199.5)
            self.set_font("DejaVu", "B", 8)
            self.set_text_color(*fg)
            self.cell(28, 7, label, align="C")
            x += 32

        self.set_xy(18, 220)
        self.set_font("DejaVu", "", 8.5)
        self.set_text_color(*C_MUTED)
        self.multi_cell(
            174,
            5,
            "Source: Aptely_Improvement_Opportunities.md  ·  Product constraints honored: "
            "personas above RBAC; no custom-role breakage; no permission-table merge; "
            "no 069_drop_profiles_role.",
        )

        self.set_xy(18, 270)
        self.set_font("DejaVu", "B", 14)
        self.set_text_color(*C_COVER)
        self.cell(40, 8, "Aptely")

    def h2(self, text):
        self.ln(2)
        self._rx()
        y = self.get_y()
        self.set_fill_color(*C_ACCENT)
        self.rect(self.l_margin, y + 1, 2.2, 6, "F")
        self.set_x(self.l_margin + 5)
        self.set_font("DejaVu", "B", 12)
        self.set_text_color(*C_INK)
        self.multi_cell(self.epw - 5, 7, text)
        self.ln(1)

    def body(self, text):
        self._rx()
        self.set_font("DejaVu", "", 9)
        self.set_text_color(*C_INK)
        self.multi_cell(0, 5, text)
        self.ln(1)

    def bullet(self, text, color=C_ACCENT):
        self._rx()
        y = self.get_y()
        self.set_fill_color(*color)
        self.ellipse(self.l_margin + 1.2, y + 1.8, 1.6, 1.6, "F")
        self.set_x(self.l_margin + 5)
        self.set_font("DejaVu", "", 8.6)
        self.set_text_color(*C_INK)
        self.multi_cell(self.epw - 5, 4.8, text)

    def callout(self, title, text, kind="info"):
        if kind == "ok":
            bg, fg = C_OK_SOFT, C_OK
        elif kind == "danger":
            bg, fg = C_DANGER_SOFT, C_DANGER
        else:
            bg, fg = C_ACCENT_SOFT, C_ACCENT_DARK
        self.ln(1)
        self._rx()
        self.set_font("DejaVu", "", 8.6)
        lines = self.multi_cell(self.epw - 10, 4.6, text, dry_run=True, output="LINES")
        box_h = 4 + 6 + 4.6 * len(lines) + 3
        if self.get_y() + box_h > self.h - 18:
            self.add_page()
        y = self.get_y()
        self.set_fill_color(*bg)
        self.set_draw_color(*fg)
        self.rounded_rect(self.l_margin, y, self.epw, box_h, 2.5, "DF")
        self.set_fill_color(*fg)
        self.rect(self.l_margin, y, 2.2, box_h, "F")
        self.set_xy(self.l_margin + 6, y + 3)
        self.set_font("DejaVu", "B", 8.5)
        self.set_text_color(*fg)
        self.cell(0, 5, title)
        self.set_xy(self.l_margin + 6, y + 9)
        self.set_font("DejaVu", "", 8.6)
        self.set_text_color(*C_INK)
        self.multi_cell(self.epw - 10, 4.6, text)
        self.set_y(y + box_h + 2)

    def table(self, headers, rows, col_widths, header_color=C_COVER):
        self._rx()
        self.set_font("DejaVu", "B", 7.5)
        self.set_fill_color(*header_color)
        self.set_text_color(*C_WHITE)
        for i, h in enumerate(headers):
            self.cell(col_widths[i], 6.5, f"  {h}", fill=True)
        self.ln()
        fill = False
        for row in rows:
            heights = []
            self.set_font("DejaVu", "", 7.2)
            for i, cell in enumerate(row):
                lines = self.multi_cell(col_widths[i] - 2, 3.8, cell, dry_run=True, output="LINES")
                heights.append(max(5.2, 3.8 * len(lines) + 1.2))
            row_h = max(heights)
            if self.get_y() + row_h > self.h - 18:
                self.add_page()
                self._rx()
                self.set_font("DejaVu", "B", 7.5)
                self.set_fill_color(*header_color)
                self.set_text_color(*C_WHITE)
                for i, h in enumerate(headers):
                    self.cell(col_widths[i], 6.5, f"  {h}", fill=True)
                self.ln()
            x0, y0 = self.l_margin, self.get_y()
            # tint P0/P1 first column
            bg = C_ROW if fill else C_WHITE
            if row and row[0].startswith("P0"):
                bg = C_P0_SOFT
            elif row and row[0].startswith("P1"):
                bg = C_P1_SOFT
            self.set_fill_color(*bg)
            self.set_draw_color(*C_LINE)
            for i, cell in enumerate(row):
                self.set_xy(x0 + sum(col_widths[:i]), y0)
                self.rect(x0 + sum(col_widths[:i]), y0, col_widths[i], row_h, "DF")
                self.set_xy(x0 + sum(col_widths[:i]) + 1, y0 + 0.8)
                if i == 0 and cell.startswith("P"):
                    self.set_font("DejaVu", "B", 7.2)
                    if cell.startswith("P0"):
                        self.set_text_color(*C_P0)
                    elif cell.startswith("P1"):
                        self.set_text_color(*C_P1)
                    else:
                        self.set_text_color(*C_INK)
                else:
                    self.set_font("DejaVu", "", 7.2)
                    self.set_text_color(*C_INK)
                self.multi_cell(col_widths[i] - 2, 3.8, cell)
            self.set_xy(x0, y0 + row_h)
            fill = not fill
        self.ln(2)

    def prio_colors(self, p):
        return {
            "P0": (C_P0, C_P0_SOFT),
            "P1": (C_P1, C_P1_SOFT),
            "P2": (C_P2, C_P2_SOFT),
            "P3": (C_P3, C_P3_SOFT),
        }.get(p, (C_MUTED, C_ROW))

    def opp_card(self, o):
        fg, soft = self.prio_colors(o["priority"])
        # Estimate height
        self.set_font("DejaVu", "", 8)
        why_lines = self.multi_cell(self.epw - 12, 4.2, o["why"], dry_run=True, output="LINES")
        how_h = sum(
            max(4.2, 4.0 * len(self.multi_cell(self.epw - 16, 4.0, step, dry_run=True, output="LINES")))
            for step in o["how"]
        )
        proof_lines = self.multi_cell(self.epw - 12, 4.0, o["proof"], dry_run=True, output="LINES")
        files_lines = self.multi_cell(self.epw - 12, 4.0, o["files"], dry_run=True, output="LINES")
        done_lines = self.multi_cell(self.epw - 12, 4.0, o["done"], dry_run=True, output="LINES")
        box_h = 14 + 4.2 * len(why_lines) + 6 + how_h + 4.0 * (len(proof_lines) + len(files_lines) + len(done_lines)) + 22
        if self.get_y() + min(box_h, 60) > self.h - 18:
            self.add_page()

        y = self.get_y()
        self.set_fill_color(*soft)
        self.set_draw_color(*fg)
        # Draw header bar first, then body as we go — use open card style
        self.rounded_rect(self.l_margin, y, self.epw, 11, 2, "DF")
        self.set_fill_color(*fg)
        self.rect(self.l_margin, y, 3, 11, "F")

        self.set_xy(self.l_margin + 6, y + 2.5)
        self.set_font("DejaVu", "B", 9)
        self.set_text_color(*fg)
        self.cell(18, 6, o["id"])
        self.set_text_color(*C_INK)
        self.set_font("DejaVu", "B", 8.5)
        title_w = self.epw - 70
        self.cell(title_w, 6, o["title"][:72] + ("…" if len(o["title"]) > 72 else ""))

        # badges
        self.set_xy(self.w - self.r_margin - 42, y + 2.5)
        self.set_font("DejaVu", "B", 7)
        self.set_text_color(*fg)
        self.cell(20, 6, o["priority"], align="C")
        self.set_text_color(*C_MUTED)
        self.cell(18, 6, f"Effort {o['effort']}", align="R")

        self.set_y(y + 13)
        self._rx()
        self.set_font("DejaVu", "B", 7.5)
        self.set_text_color(*C_MUTED)
        self.cell(0, 4, f"Domain · {o['domain']}")
        self.ln(5)

        self._rx()
        self.set_font("DejaVu", "B", 8)
        self.set_text_color(*C_ACCENT_DARK)
        self.cell(0, 4, "Why")
        self.ln(4)
        self._rx()
        self.set_font("DejaVu", "", 8)
        self.set_text_color(*C_INK)
        self.multi_cell(0, 4.2, o["why"])

        self._rx()
        self.set_font("DejaVu", "B", 8)
        self.set_text_color(*C_ACCENT_DARK)
        self.cell(0, 4, "Evidence")
        self.ln(4)
        self._rx()
        self.set_font("DejaVu", "", 7.5)
        self.set_text_color(*C_MUTED)
        self.multi_cell(0, 4.0, o["proof"])

        self._rx()
        self.set_font("DejaVu", "B", 8)
        self.set_text_color(*C_ACCENT_DARK)
        self.cell(0, 4, "How")
        self.ln(4)
        for i, step in enumerate(o["how"], 1):
            self._rx()
            self.set_font("DejaVu", "B", 7.5)
            self.set_text_color(*fg)
            self.cell(6, 4, f"{i}.")
            self.set_font("DejaVu", "", 8)
            self.set_text_color(*C_INK)
            self.multi_cell(self.epw - 6, 4.0, step)

        self._rx()
        self.set_font("DejaVu", "B", 8)
        self.set_text_color(*C_ACCENT_DARK)
        self.cell(0, 4, "Files")
        self.ln(4)
        self._rx()
        self.set_font("DejaVu", "", 7.5)
        self.set_text_color(*C_MUTED)
        self.multi_cell(0, 4.0, o["files"])

        self._rx()
        self.set_font("DejaVu", "B", 8)
        self.set_text_color(*C_OK)
        self.cell(0, 4, "Done when")
        self.ln(4)
        self._rx()
        self.set_font("DejaVu", "", 8)
        self.set_text_color(*C_INK)
        self.multi_cell(0, 4.0, o["done"])
        self.ln(3)
        # separator
        self.set_draw_color(*C_LINE)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.ln(3)


def build():
    pdf = PDF()
    pdf.cover()

    pdf.add_page()
    pdf.h2("1. Executive summary")
    pdf.body(
        "Backend RBAC foundations are in place (single source of truth, GET /institution/me/profile, "
        "invite hash+expiry, /members → members.view). Highest remaining upside: vault storage security, "
        "FrontEnd persona consumption, permission-gate/UI alignment, and CI/test safety net."
    )
    pdf.table(
        ["Priority", "Domain", "Effort", "Impact"],
        [
            ["P0", "Security — public vault-proofs bucket", "M", "Candidate proof leakage"],
            ["P1", "Product — FE personas (/me/profile)", "M–L", "Unlocks UX simplification"],
            ["P1", "Product — workspace switcher", "M", "Multi-company unusable in UI"],
            ["P1", "Security/DX — plaintext invites + OpenAPI", "S–M", "Leak surface + API drift"],
            ["P1", "Quality — CI on dev + FE build + integration tests", "M", "Regressions slip through"],
            ["P1", "Product — permissions editor 19/25", "S", "Customs/Phase 4 not configurable"],
            ["P2", "DX — FE ROLE_RANK dup; console vs pino", "S–M", "Drift + ops"],
            ["P2", "Product — dual profile score; Phase 4 nav", "S–M", "Trust / product clarity"],
        ],
        [18, 78, 22, 64],
    )

    pdf.callout(
        "Product constraints (do not violate)",
        "UX personas (Owner / HR / Interviewer) sit above existing RBAC. Do not collapse/rename DB roles, "
        "break institution_custom_roles, merge permission tables, or trigger 069_drop_profiles_role.",
        kind="danger",
    )

    pdf.h2("2. Quick wins (≤ 1 day combined)")
    for i, t in enumerate(
        [
            "O-003 — PUT permissions → members.roles",
            "O-006 — Permissions editor 19→25",
            "O-012 — Align Next locales to fr|en",
            "O-011 — OpenAPI /me/profile",
            "O-008 — CI on dev + FE build",
            "O-015 — FE uses profile.rank",
        ],
        1,
    ):
        pdf.bullet(f"{i}. {t}")

    pdf.h2("3. Workstreams")
    pdf.table(
        ["Workstream", "IDs", "Goal"],
        [
            ["Harden storage & invites", "O-001, O-002", "No public proofs / cleartext invites"],
            ["Ship UX simplification (Track B)", "O-004, O-005, O-006, O-015", "Personas + switcher + full matrix"],
            ["Quality & CI net", "O-008, O-009, O-011", "Catch regressions before prod"],
            ["Fine-grained institution authz", "O-003, O-016", "Gates = real permissions"],
            ["Candidate / Phase 4 coherence", "O-007, O-013, O-014", "Fewer QA inventory gaps"],
            ["Ops / DX", "O-010, O-017, O-018", "Logs, onboarding, safe migrations"],
        ],
        [55, 48, 79],
    )

    pdf.add_page()
    pdf.h2("4. Opportunities catalog")
    pdf.body("Each item is actionable, evidence-backed, and sized. Implement in priority order unless blocked.")

    for o in OPPS:
        pdf.opp_card(o)

    pdf.add_page()
    pdf.h2("5. Proposed roadmap")
    for wave, items in WAVES.items():
        pdf.ln(1)
        y = pdf.get_y()
        pdf.set_fill_color(*C_COVER)
        pdf.rounded_rect(pdf.l_margin, y, pdf.epw, 8, 1.5, "F")
        pdf.set_xy(pdf.l_margin + 3, y + 1.5)
        pdf.set_font("DejaVu", "B", 9)
        pdf.set_text_color(*C_WHITE)
        pdf.cell(0, 5, wave)
        pdf.set_y(y + 10)
        for item in items:
            pdf.bullet(item)

    pdf.h2("6. Out of scope (for now)")
    pdf.table(
        ["Temptation", "Why not now"],
        [[a, b] for a, b in OUT_OF_SCOPE],
        [70, 112],
        header_color=C_DANGER,
    )

    pdf.h2("7. Audit notes")
    pdf.bullet("INV-001 (Recruiter empty dashboard): hr-dashboard.router.ts already gates on applications.view — re-validate runtime before re-planning.")
    pdf.bullet("Track A delivered on BE: RBAC unification, /me/profile, unit tests, invite hash+expiry, /members → members.view.")
    pdf.bullet("Strongest residuals: FE Track B + public vault bucket.")
    pdf.bullet("148 migrations: do not mass-clean; discipline on new ones only.")

    pdf.callout(
        "Source of truth",
        "Full French write-up with DoD/risk detail: Aptely_Improvement_Opportunities.md. "
        "This PDF is the English executive + delivery companion.",
        kind="ok",
    )

    pdf.output(str(OUT))
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    build()
