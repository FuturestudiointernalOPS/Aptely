#!/usr/bin/env python3
"""Generate FR + EN Role Simplification decision briefs (attractive layout)."""

from pathlib import Path

from fpdf import FPDF

ROOT = Path(__file__).resolve().parents[1]
FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")

# Brand palette (teal / slate — not purple-on-white)
C_INK = (28, 35, 45)
C_MUTED = (95, 105, 120)
C_ACCENT = (15, 118, 110)       # teal
C_ACCENT_DARK = (13, 90, 85)
C_ACCENT_SOFT = (232, 245, 243)
C_WARN = (180, 83, 9)
C_WARN_SOFT = (255, 247, 237)
C_DANGER_SOFT = (254, 242, 242)
C_OK_SOFT = (236, 253, 245)
C_OK = (4, 120, 87)
C_ROW = (248, 250, 252)
C_LINE = (220, 226, 232)
C_WHITE = (255, 255, 255)
C_COVER = (15, 55, 58)


CONTENT = {
    "fr": {
        "out": ROOT / "Aptely_Role_Simplification_Decision_Brief.pdf",
        "lang_tag": "FR",
        "header": "Aptely — Brief décisionnel · Simplification des rôles",
        "footer": "Lecture seule — aucune modification code / schéma  ·  Page {n}/{total}",
        "cover_kicker": "DOCUMENT DÉCISIONNEL",
        "cover_title": "Simplification des rôles",
        "cover_subtitle": "Option retenue · Mapping · Plan d'avancée",
        "cover_meta": [
            ("Date", "2026-11-20"),
            ("Statut", "Pour décision produit / technique"),
            ("Sources", "Investigation chat + rapport technique (11 p.)"),
            ("Périmètre", "Backend · FrontEnd · migrations Supabase"),
        ],
        "verdict_title": "OPTION RETENUE",
        "verdict_body": (
            "Ne pas supprimer ni renommer les rôles en base. Implémenter Owner / HR / Interviewer "
            "comme couche de présentation (profils UX) au-dessus du RBAC existant "
            "(role_specialization + permissions + rang + rôles custom). "
            "C’est l’approche à moindre risque : elle simplifie l’expérience sans casser "
            "l’entreprise ni les données."
        ),
        "s1": "1. Comparaison des deux analyses",
        "s1_body": (
            "Les deux analyses convergent. Le PDF d’investigation est plus complet sur la cause racine, "
            "la sécurité, la QA et l’effort. La réponse chat est plus actionnable (mapping, phases, "
            "questions PO). Ce brief conserve le meilleur des deux."
        ),
        "cmp_headers": ["Critère", "PDF investigation", "Réponse chat", "Choix"],
        "cmp_rows": [
            ["Verdict", "Couche UX, pas collapse DB", "Personas sur RBAC", "Personas UX"],
            ["Cause", "4 taxonomies + perms hybrides", "Trop de rôles / dashboards", "PDF (cause racine)"],
            ["Dashboards", "1 page · 4 variantes", "~6 clés LAYOUTS", "4 variantes effectives"],
            ["Switcher", "Absent (infra seule)", "Toujours visible", "À créer si >1 entreprise"],
            ["Risques", "Tokens, API/UI, tests absents", "Accès, MEMBER, dual gating", "Union des deux"],
            ["Effort", "~12–25 j-h détaillé", "S/M/L ~12–21 j", "Grille PDF + priorités"],
        ],
        "s2": "2. État actuel (faits code)",
        "s2_1": "Quatre notions appelées « rôle »",
        "s2_1_items": [
            "profiles.role (HR | CANDIDATE) — legacy, non autoritatif",
            "tables roles / role_dna — fiches de poste, pas l’autorisation",
            "institution_members + permissions + customs — vrai RBAC",
            "super_admins / is_super_admin — hors institution (/admin)",
        ],
        "s2_2": "Spécialisations intégrées (8)",
        "s2_2_body": (
            "OWNER · ADMIN · HR_LEAD · HIRING_MANAGER · RECRUITER · STANDARD_HR · MEMBER · CUSTOM "
            "(059_role_specialization.sql). Rangs OWNER 100 → MEMBER 10. ~25 permissions "
            "(DEFAULT_PERMISSIONS ; DB remplace les défauts). OWNER = bypass. Backend autoritatif "
            "(requirePermission) ; frontend = gating UX."
        ),
        "s2_3": "Surfaces UI",
        "s2_3_items": [
            "/company/dashboard — page unique dynamique (LAYOUTS)",
            "/candidate/* et /admin/* — hors périmètre des 3 profils",
            "/company/interviewer — redirect vers entretiens",
            "Invitations : tokens role-scoped + join-request PENDING/ACCEPT",
            "Multi-entreprise : DB OK · switchTo + X-Workspace-Id OK · UI switcher absente · join 409 si déjà lié",
        ],
        "s3": "3. Mapping rôles → profils UX",
        "s3_body": (
            "Mapping additif : aucune ligne institution_members n’est réécrite. "
            "Les spécialisations restent la source d’accès ; les profils changent seulement l’expérience."
        ),
        "map_headers": ["Rôle actuel", "Rang", "Profil UX", "Note"],
        "map_rows": [
            ["OWNER", "100", "Owner", "Bypass ; transfert only"],
            ["ADMIN", "80", "Owner (défaut)", "PO : Owner ou HR ?"],
            ["HR_LEAD", "60", "Owner ou HR", "Décision PO"],
            ["STANDARD_HR", "40", "HR", "Pipeline + offers"],
            ["RECRUITER", "20", "HR (défaut)", "Dashboard interviewer, droits RH"],
            ["HIRING_MANAGER", "30", "Interviewer", "Interviews + decide"],
            ["MEMBER / ACTIVE", "10", "Employé (4e)", "Hors 3 profils marketing"],
            ["CUSTOM", "15/DB", "Dérivé perms", "Conserver (enterprise)"],
            ["PENDING / SUSPENDED", "0", "Lifecycle", "Orthogonal aux profils"],
        ],
        "s4": "4. Faisabilité",
        "feas_headers": ["Item", "Verdict", "Commentaire"],
        "feas_rows": [
            ["3 rôles visibles", "Oui via mapping", "Pas de collapse enum DB"],
            ["3 expériences dashboard", "Facile", "Option A : adapter LAYOUTS"],
            ["Invitation unique + rôle", "Partiel", "Trancher création vs acceptation"],
            ["Matrice = Owner only", "Facile (UI)", "Attention ADMIN / HR_LEAD"],
            ["Switcher si >1 entreprise", "À créer", "Infra présente"],
            ["Suppression rôles / customs", "Non", "Casse invites, RLS, historique"],
        ],
        "s5": "5. Plan d’avancée",
        "p1_title": "Phase 1 — Fondations · 3–8 j-h",
        "p1_items": [
            "Resolver de profil (owner | hr | interviewer | employee) — idéalement GET /institution/me/profile",
            "Aucune écriture sur institution_members",
            "Unifier checkPermission / ROLE_RANK (BE + FE)",
            "Matrice de tests rôle × permission × endpoint",
        ],
        "p2_title": "Phase 2 — Expérience · 5–12 j-h",
        "p2_items": [
            "Dashboard : 3 variantes dans /company/dashboard (Option A)",
            "Sidebar / BottomTabBar / companyAccess par profil + permissions",
            "Invites : libellés 3+1 mappés ; option avancée",
            "Permissions avancées Owner-only (UI) ; members.roles + rang côté API",
            "Créer switcher ; afficher si memberships.length > 1 ; corriger join 409",
            "Sécurité invites : hash tokens, expires_at, email d’approbation",
        ],
        "p3_title": "Phase 3 — Nettoyage · 3–6 j-h",
        "p3_items": [
            "Déprécier libellés UI, pas les valeurs DB",
            "Corriger GET /members gate, éditeur 19/25 permissions, irritants QA",
            "Observer avant toute refonte enum (non recommandée à court terme)",
        ],
        "effort": "Rollback additif (flag). Total indicatif ~12–25 j-homme.",
        "s6": "6. Risques",
        "risk_headers": ["Risque", "Sévérité", "Mitigation"],
        "risk_rows": [
            ["Remap naïf → perte / suroctroi", "Haute", "Mapping additif + tests"],
            ["Oublier MEMBER / employé", "Haute", "4e profil ou espace masqué"],
            ["RECRUITER ambigu", "Haute", "Décision PO avant Phase 2"],
            ["Tokens non hashés / sans expiration", "Haute", "Phase 2 sécurité"],
            ["API members visible Recruiter/HM", "Moyenne", "Aligner gate backend"],
            ["Dual gating FE (rôles vs CUSTOM)", "Moyenne", "Persona + hasPermission"],
            ["Suppression customs / enum", "Haute", "Interdit dans ce plan"],
            ["Join multi-entreprise 409", "Moyenne", "Corriger avec switcher"],
        ],
        "s7": "7. Décisions product owner (bloquantes)",
        "decisions": [
            "ADMIN et HR_LEAD → profil Owner ou HR ?",
            "RECRUITER → HR (recommandé) ou Interviewer ?",
            "MEMBER : 4e profil « Employé » ou hors produit recrutement ?",
            "Custom roles : restent configurables (Owner-only) ?",
            "Invitation : rôle à la création du lien (actuel) ou à l’acceptation ?",
            "Flux join-request + approbation : conserver, fusionner, ou supprimer ?",
            "« Permissions Owner-only » = retirer members.roles à ADMIN / HR_LEAD ?",
            "Switcher : entreprises seulement, ou aussi espace personnel / candidat ?",
            "Dashboards : 3 variantes (A) ou 3 routes (B) ? → recommandé A",
            "Super-admin et portal candidat : hors périmètre ? → oui",
        ],
        "s8": "8. Prochaines actions",
        "act_headers": ["#", "Action", "Owner", "Dép."],
        "act_rows": [
            ["1", "Trancher questions §7", "Product", "—"],
            ["2", "Spec resolver profil (API + mapping figé)", "Tech lead", "1"],
            ["3", "Spike Phase 1 : toPersona + tests RBAC", "Dev", "2"],
            ["4", "Prototype dashboard 3 profils (flag)", "Frontend", "3"],
            ["5", "Spec invite UX 3+1 + fix multi-join", "Product+Dev", "1"],
            ["6", "Switcher UI conditionnel (>1)", "Frontend", "3"],
            ["7", "Sécurité tokens + gate /members", "Backend", "∥"],
        ],
        "s9": "9. Conclusion",
        "s9_body": (
            "La bonne avancée n’est pas de « passer à 3 rôles en base », mais de présenter "
            "3 profils UX sur un RBAC déjà riche. Priorité : décisions PO → resolver + tests → "
            "dashboards / invites / switcher → nettoyage. Toute consolidation réelle du modèle "
            "de données reste hors scope jusqu’à observation post-Phase 2."
        ),
        "forbid_title": "INTERDICTIONS",
        "forbid_body": (
            "Ne pas supprimer / renommer les rôles DB · Ne pas casser les customs · "
            "Ne pas fusionner les tables de permissions · Ne pas déclencher 069_drop_profiles_role "
            "par effet de bord."
        ),
        "s10": "10. Références",
        "refs": [
            "permissions.middleware.ts — DEFAULT_PERMISSIONS, ROLE_RANK, requirePermission",
            "auth.middleware.ts — X-Workspace-Id, isolation",
            "institution.{router,controller,service}.ts",
            "workspace.tsx · companyAccess.ts · Sidebar.tsx · dashboard/page.tsx (LAYOUTS)",
            "Migrations 059, 095, 099, 100–102, 047, 111 · institution_members",
            "Source détaillée : Aptely_Role_Simplification_Technical_Investigation.pdf",
        ],
    },
    "en": {
        "out": ROOT / "Aptely_Role_Simplification_Decision_Brief_EN.pdf",
        "lang_tag": "EN",
        "header": "Aptely — Decision brief · Role simplification",
        "footer": "Read-only — no code / schema changes  ·  Page {n}/{total}",
        "cover_kicker": "DECISION BRIEF",
        "cover_title": "Role simplification",
        "cover_subtitle": "Chosen option · Mapping · Delivery plan",
        "cover_meta": [
            ("Date", "2026-11-20"),
            ("Status", "For product / technical decision"),
            ("Sources", "Chat investigation + technical report (11 pp.)"),
            ("Scope", "Backend · FrontEnd · Supabase migrations"),
        ],
        "verdict_title": "CHOSEN OPTION",
        "verdict_body": (
            "Do not delete or rename database roles. Implement Owner / HR / Interviewer as a "
            "presentation layer (UX personas) on top of the existing RBAC "
            "(role_specialization + permissions + rank + custom roles). "
            "This is the lowest-risk path: it simplifies the experience without breaking "
            "enterprise flexibility or data."
        ),
        "s1": "1. Comparison of the two analyses",
        "s1_body": (
            "Both analyses converge. The investigation PDF is stronger on root cause, security, "
            "QA, and effort. The chat report is more actionable (mapping, phases, PO questions). "
            "This brief keeps the best of both."
        ),
        "cmp_headers": ["Criterion", "Investigation PDF", "Chat report", "Choice"],
        "cmp_rows": [
            ["Verdict", "UX layer, not DB collapse", "Personas on RBAC", "UX personas"],
            ["Root cause", "4 taxonomies + hybrid perms", "Too many roles / dashboards", "PDF (root cause)"],
            ["Dashboards", "1 page · 4 variants", "~6 LAYOUTS keys", "4 effective variants"],
            ["Switcher", "Missing (infra only)", "Always visible", "Build if >1 company"],
            ["Risks", "Tokens, API/UI, no tests", "Access, MEMBER, dual gating", "Union of both"],
            ["Effort", "~12–25 pd detailed", "S/M/L ~12–21 d", "PDF grid + priorities"],
        ],
        "s2": "2. Current state (code facts)",
        "s2_1": "Four concepts all called “role”",
        "s2_1_items": [
            "profiles.role (HR | CANDIDATE) — legacy, non-authoritative",
            "roles / role_dna tables — job posts, not authorization",
            "institution_members + permissions + customs — real RBAC",
            "super_admins / is_super_admin — outside institutions (/admin)",
        ],
        "s2_2": "Built-in specializations (8)",
        "s2_2_body": (
            "OWNER · ADMIN · HR_LEAD · HIRING_MANAGER · RECRUITER · STANDARD_HR · MEMBER · CUSTOM "
            "(059_role_specialization.sql). Ranks OWNER 100 → MEMBER 10. ~25 permissions "
            "(DEFAULT_PERMISSIONS; DB overrides replace defaults). OWNER = hard bypass. "
            "Backend authoritative (requirePermission); frontend = UX gating only."
        ),
        "s2_3": "UI surfaces",
        "s2_3_items": [
            "/company/dashboard — single dynamic page (LAYOUTS)",
            "/candidate/* and /admin/* — out of scope for the 3 personas",
            "/company/interviewer — redirects to interviews",
            "Invites: role-scoped tokens + join-request PENDING/ACCEPT",
            "Multi-company: DB OK · switchTo + X-Workspace-Id OK · no switcher UI · join 409 if already linked",
        ],
        "s3": "3. Role → UX persona mapping",
        "s3_body": (
            "Additive mapping: no institution_members rows are rewritten. "
            "Specializations remain the source of access; personas only change the experience."
        ),
        "map_headers": ["Current role", "Rank", "UX persona", "Note"],
        "map_rows": [
            ["OWNER", "100", "Owner", "Bypass; transfer only"],
            ["ADMIN", "80", "Owner (default)", "PO: Owner or HR?"],
            ["HR_LEAD", "60", "Owner or HR", "PO decision"],
            ["STANDARD_HR", "40", "HR", "Pipeline + offers"],
            ["RECRUITER", "20", "HR (default)", "Interviewer dashboard, HR rights"],
            ["HIRING_MANAGER", "30", "Interviewer", "Interviews + decide"],
            ["MEMBER / ACTIVE", "10", "Employee (4th)", "Outside marketing 3 personas"],
            ["CUSTOM", "15/DB", "Derived from perms", "Keep for enterprise"],
            ["PENDING / SUSPENDED", "0", "Lifecycle", "Orthogonal to personas"],
        ],
        "s4": "4. Feasibility",
        "feas_headers": ["Item", "Verdict", "Comment"],
        "feas_rows": [
            ["3 visible roles", "Yes via mapping", "No DB enum collapse"],
            ["3 dashboard experiences", "Easy", "Option A: adapt LAYOUTS"],
            ["Single invite + role pick", "Partial", "Decide create-time vs accept-time"],
            ["Matrix = Owner only", "Easy (UI)", "Watch ADMIN / HR_LEAD"],
            ["Switcher if >1 company", "To build", "Infrastructure already there"],
            ["Delete roles / customs", "No", "Breaks invites, RLS, history"],
        ],
        "s5": "5. Delivery plan",
        "p1_title": "Phase 1 — Foundations · 3–8 pd",
        "p1_items": [
            "Persona resolver (owner | hr | interviewer | employee) — ideally GET /institution/me/profile",
            "No writes to institution_members",
            "Unify checkPermission / ROLE_RANK (BE + FE)",
            "Test matrix: role × permission × endpoint",
        ],
        "p2_title": "Phase 2 — Simplified experience · 5–12 pd",
        "p2_items": [
            "Dashboard: 3 variants in /company/dashboard (Option A)",
            "Sidebar / BottomTabBar / companyAccess by persona + permissions",
            "Invites: 3+1 labels mapped; advanced option",
            "Advanced permissions Owner-only (UI); keep members.roles + rank on API",
            "Build switcher; show if memberships.length > 1; fix join 409",
            "Invite security: hash tokens, expires_at, approval email",
        ],
        "p3_title": "Phase 3 — Cleanup · 3–6 pd",
        "p3_items": [
            "Deprecate UI labels, not DB values",
            "Fix GET /members gate, 19/25 permission editor, QA nav issues",
            "Observe before any enum rewrite (not recommended short-term)",
        ],
        "effort": "Additive rollback (feature flag). Indicative total ~12–25 person-days.",
        "s6": "6. Risks",
        "risk_headers": ["Risk", "Severity", "Mitigation"],
        "risk_rows": [
            ["Naive remap → access loss/over-grant", "High", "Additive mapping + tests"],
            ["Forgetting MEMBER / employee", "High", "4th persona or hidden space"],
            ["Ambiguous RECRUITER", "High", "PO decision before Phase 2"],
            ["Unhashed / non-expiring invite tokens", "High", "Phase 2 security"],
            ["Members API visible to Recruiter/HM", "Medium", "Align backend gate"],
            ["Dual FE gating (roles vs CUSTOM)", "Medium", "Persona + hasPermission"],
            ["Deleting customs / enum", "High", "Forbidden in this plan"],
            ["Multi-company join 409", "Medium", "Fix with switcher work"],
        ],
        "s7": "7. Product-owner decisions (blocking)",
        "decisions": [
            "ADMIN and HR_LEAD → Owner or HR persona?",
            "RECRUITER → HR (recommended) or Interviewer?",
            "MEMBER: 4th “Employee” persona or out of recruitment product?",
            "Custom roles: stay configurable (Owner-only)?",
            "Invite: role chosen at link creation (current) or at acceptance?",
            "Join-request + approval flow: keep, merge, or remove?",
            "“Owner-only permissions” = strip members.roles from ADMIN / HR_LEAD?",
            "Switcher: companies only, or personal/candidate workspace too?",
            "Dashboards: 3 variants (A) or 3 routes (B)? → recommend A",
            "Super-admin and candidate portal: out of scope? → yes",
        ],
        "s8": "8. Next actions",
        "act_headers": ["#", "Action", "Owner", "Dep."],
        "act_rows": [
            ["1", "Decide §7 questions", "Product", "—"],
            ["2", "Spec persona resolver (API + frozen mapping)", "Tech lead", "1"],
            ["3", "Phase 1 spike: toPersona + RBAC tests", "Dev", "2"],
            ["4", "Prototype 3-persona dashboard (flag)", "Frontend", "3"],
            ["5", "Invite UX 3+1 + multi-join fix", "Product+Dev", "1"],
            ["6", "Conditional switcher UI (>1)", "Frontend", "3"],
            ["7", "Token security + /members gate", "Backend", "∥"],
        ],
        "s9": "9. Conclusion",
        "s9_body": (
            "Progress means presenting 3 UX personas on an already rich RBAC — not collapsing "
            "to 3 database roles. Priority: PO decisions → resolver + tests → dashboards / invites / "
            "switcher → cleanup. Real data-model consolidation stays out of scope until after Phase 2 observation."
        ),
        "forbid_title": "DO NOT",
        "forbid_body": (
            "Do not delete / rename DB roles · Do not break custom roles · "
            "Do not merge permission tables · Do not trigger 069_drop_profiles_role as a side effect."
        ),
        "s10": "10. References",
        "refs": [
            "permissions.middleware.ts — DEFAULT_PERMISSIONS, ROLE_RANK, requirePermission",
            "auth.middleware.ts — X-Workspace-Id, isolation",
            "institution.{router,controller,service}.ts",
            "workspace.tsx · companyAccess.ts · Sidebar.tsx · dashboard/page.tsx (LAYOUTS)",
            "Migrations 059, 095, 099, 100–102, 047, 111 · institution_members",
            "Detailed source: Aptely_Role_Simplification_Technical_Investigation.pdf",
        ],
    },
}


class BriefPDF(FPDF):
    def __init__(self, lang: str):
        super().__init__(orientation="P", unit="mm", format="A4")
        self.lang = lang
        self.t = CONTENT[lang]
        self.alias_nb_pages()
        self.set_auto_page_break(auto=True, margin=18)
        self.set_margins(14, 16, 14)
        self.add_font("DejaVu", "", str(FONT_DIR / "DejaVuSans.ttf"))
        self.add_font("DejaVu", "B", str(FONT_DIR / "DejaVuSans-Bold.ttf"))
        self.add_font("DejaVu", "I", str(FONT_DIR / "DejaVuSans.ttf"))
        self._in_cover = False

    def header(self):
        if self._in_cover or self.page_no() == 1:
            return
        # Top accent bar
        self.set_fill_color(*C_ACCENT)
        self.rect(0, 0, 210, 3, "F")
        self.set_y(6)
        self.set_font("DejaVu", "", 7.5)
        self.set_text_color(*C_MUTED)
        self.cell(0, 5, self.t["header"], align="L")
        self.set_font("DejaVu", "B", 7.5)
        self.set_text_color(*C_ACCENT)
        self.set_xy(self.w - self.r_margin - 18, 6)
        self.cell(18, 5, self.t["lang_tag"], align="R")
        self.set_draw_color(*C_LINE)
        self.set_y(12)
        self.line(self.l_margin, 12, self.w - self.r_margin, 12)
        self.set_y(15)

    def footer(self):
        # Cover is always page 1 — keep it clean (no page chrome).
        if self.page_no() == 1:
            return
        self.set_y(-14)
        self.set_draw_color(*C_LINE)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.set_y(-11)
        self.set_font("DejaVu", "", 7)
        self.set_text_color(*C_MUTED)
        text = self.t["footer"].format(n=self.page_no(), total="{nb}")
        self.cell(0, 6, text, align="C")

    def _rx(self):
        self.set_x(self.l_margin)

    def cover(self):
        self._in_cover = True
        self.add_page()
        # Full-bleed cover band
        self.set_fill_color(*C_COVER)
        self.rect(0, 0, 210, 105, "F")
        # Accent stripe
        self.set_fill_color(*C_ACCENT)
        self.rect(0, 105, 210, 4, "F")

        self.set_xy(18, 28)
        self.set_font("DejaVu", "B", 9)
        self.set_text_color(*C_ACCENT)
        # light teal on dark
        self.set_text_color(120, 210, 200)
        self.cell(0, 6, self.t["cover_kicker"])

        self.set_xy(18, 42)
        self.set_font("DejaVu", "B", 26)
        self.set_text_color(*C_WHITE)
        self.multi_cell(170, 11, self.t["cover_title"])

        self.set_xy(18, 72)
        self.set_font("DejaVu", "", 12)
        self.set_text_color(190, 210, 208)
        self.multi_cell(170, 7, self.t["cover_subtitle"])

        # Meta cards
        y = 122
        card_w = (self.epw - 6) / 2
        for i, (label, value) in enumerate(self.t["cover_meta"]):
            col = i % 2
            row = i // 2
            x = self.l_margin + col * (card_w + 6)
            yy = y + row * 28
            self.set_fill_color(*C_ROW)
            self.set_draw_color(*C_LINE)
            self.rounded_rect(x, yy, card_w, 24, 2, "DF")
            self.set_xy(x + 4, yy + 4)
            self.set_font("DejaVu", "B", 7.5)
            self.set_text_color(*C_ACCENT)
            self.cell(card_w - 8, 5, label.upper())
            self.set_xy(x + 4, yy + 11)
            self.set_font("DejaVu", "", 9)
            self.set_text_color(*C_INK)
            self.multi_cell(card_w - 8, 5, value)

        # Bottom brand
        self.set_xy(18, 270)
        self.set_font("DejaVu", "B", 14)
        self.set_text_color(*C_COVER)
        self.cell(40, 8, "Aptely")
        self.set_font("DejaVu", "", 8)
        self.set_text_color(*C_MUTED)
        self.cell(0, 8, "  ·  Role architecture decision brief")

        self._in_cover = False

    def rounded_rect(self, x, y, w, h, r, style=""):
        # Simple rounded rect via fpdf helper if available, else plain rect
        try:
            self.set_xy(x, y)
            super().rounded_rect(x, y, w, h, r, style=style)
        except Exception:
            self.rect(x, y, w, h, style)

    def h2(self, text):
        self.ln(3)
        self._rx()
        # Accent bar beside title
        y = self.get_y()
        self.set_fill_color(*C_ACCENT)
        self.rect(self.l_margin, y + 1, 2.2, 6, "F")
        self.set_x(self.l_margin + 5)
        self.set_font("DejaVu", "B", 11.5)
        self.set_text_color(*C_INK)
        self.multi_cell(self.epw - 5, 7, text)
        self.ln(1.5)

    def h3(self, text):
        self.ln(1.5)
        self._rx()
        self.set_font("DejaVu", "B", 9.5)
        self.set_text_color(*C_ACCENT_DARK)
        self.multi_cell(0, 5.5, text)
        self.ln(0.5)

    def body(self, text):
        self._rx()
        self.set_font("DejaVu", "", 9)
        self.set_text_color(*C_INK)
        self.multi_cell(0, 5, text)
        self.ln(1)

    def bullet(self, text):
        self._rx()
        y = self.get_y()
        self.set_fill_color(*C_ACCENT)
        self.ellipse(self.l_margin + 1.2, y + 1.8, 1.6, 1.6, "F")
        self.set_x(self.l_margin + 5)
        self.set_font("DejaVu", "", 8.8)
        self.set_text_color(*C_INK)
        self.multi_cell(self.epw - 5, 5, text)

    def numbered(self, n, text):
        self._rx()
        y = self.get_y()
        self.set_fill_color(*C_ACCENT_SOFT)
        self.set_draw_color(*C_ACCENT)
        self.rounded_rect(self.l_margin, y, 7, 6.2, 1.2, "DF")
        self.set_xy(self.l_margin, y + 0.6)
        self.set_font("DejaVu", "B", 7.5)
        self.set_text_color(*C_ACCENT_DARK)
        self.cell(7, 5, str(n), align="C")
        self.set_xy(self.l_margin + 9, y + 0.5)
        self.set_font("DejaVu", "", 8.8)
        self.set_text_color(*C_INK)
        self.multi_cell(self.epw - 9, 5, text)
        self.ln(1)

    def callout(self, title, text, kind="info"):
        if kind == "ok":
            bg, fg = C_OK_SOFT, C_OK
        elif kind == "warn":
            bg, fg = C_WARN_SOFT, C_WARN
        elif kind == "danger":
            bg, fg = C_DANGER_SOFT, (153, 27, 27)
        else:
            bg, fg = C_ACCENT_SOFT, C_ACCENT_DARK

        self.ln(1)
        self._rx()
        # Measure
        self.set_font("DejaVu", "B", 8.5)
        title_h = 6
        self.set_font("DejaVu", "", 8.8)
        lines = self.multi_cell(self.epw - 8, 4.8, text, dry_run=True, output="LINES")
        body_h = 4.8 * len(lines)
        box_h = 4 + title_h + body_h + 4
        if self.get_y() + box_h > self.h - 20:
            self.add_page()
            self._rx()
        y = self.get_y()
        self.set_fill_color(*bg)
        self.set_draw_color(*fg)
        self.rounded_rect(self.l_margin, y, self.epw, box_h, 2.5, "DF")
        # Left accent
        self.set_fill_color(*fg)
        self.rect(self.l_margin, y, 2.2, box_h, "F")
        self.set_xy(self.l_margin + 6, y + 3)
        self.set_font("DejaVu", "B", 8.5)
        self.set_text_color(*fg)
        self.cell(0, 5, title)
        self.set_xy(self.l_margin + 6, y + 3 + title_h)
        self.set_font("DejaVu", "", 8.8)
        self.set_text_color(*C_INK)
        self.multi_cell(self.epw - 10, 4.8, text)
        self.set_y(y + box_h + 2)

    def phase_card(self, title, items):
        self.ln(1.5)
        self._rx()
        # Header strip
        y = self.get_y()
        self.set_fill_color(*C_COVER)
        self.rounded_rect(self.l_margin, y, self.epw, 8, 1.5, "F")
        self.set_xy(self.l_margin + 3, y + 1.5)
        self.set_font("DejaVu", "B", 8.5)
        self.set_text_color(*C_WHITE)
        self.cell(0, 5, title)
        self.set_y(y + 10)
        for item in items:
            self.bullet(item)
        self.ln(0.5)

    def table(self, headers, rows, col_widths=None, severity_col=None):
        self._rx()
        if col_widths is None:
            col_widths = [self.epw / len(headers)] * len(headers)

        # Header
        self.set_font("DejaVu", "B", 7.5)
        self.set_fill_color(*C_COVER)
        self.set_text_color(*C_WHITE)
        for i, h in enumerate(headers):
            self.cell(col_widths[i], 6.5, f"  {h}", border=0, fill=True)
        self.ln()

        self.set_font("DejaVu", "", 7.2)
        fill = False
        for row in rows:
            heights = []
            for i, cell in enumerate(row):
                lines = self.multi_cell(col_widths[i] - 2, 3.8, cell, dry_run=True, output="LINES")
                heights.append(max(5.2, 3.8 * len(lines) + 1.5))
            row_h = max(heights)
            if self.get_y() + row_h > self.h - 18:
                self.add_page()
                self._rx()
                self.set_font("DejaVu", "B", 7.5)
                self.set_fill_color(*C_COVER)
                self.set_text_color(*C_WHITE)
                for i, h in enumerate(headers):
                    self.cell(col_widths[i], 6.5, f"  {h}", border=0, fill=True)
                self.ln()
                self.set_font("DejaVu", "", 7.2)

            x0, y0 = self.l_margin, self.get_y()
            bg = C_ROW if fill else C_WHITE
            # Severity tint
            if severity_col is not None:
                sev = row[severity_col].lower()
                if sev in ("haute", "high"):
                    bg = C_DANGER_SOFT
                elif sev in ("moyenne", "medium"):
                    bg = C_WARN_SOFT

            self.set_fill_color(*bg)
            self.set_draw_color(*C_LINE)
            for i, cell in enumerate(row):
                self.set_xy(x0 + sum(col_widths[:i]), y0)
                self.rect(x0 + sum(col_widths[:i]), y0, col_widths[i], row_h, "DF")
                self.set_xy(x0 + sum(col_widths[:i]) + 1, y0 + 0.8)
                self.set_text_color(*C_INK)
                if severity_col is not None and i == severity_col:
                    sev = cell.lower()
                    if sev in ("haute", "high"):
                        self.set_text_color(153, 27, 27)
                        self.set_font("DejaVu", "B", 7.2)
                    elif sev in ("moyenne", "medium"):
                        self.set_text_color(*C_WARN)
                        self.set_font("DejaVu", "B", 7.2)
                    else:
                        self.set_font("DejaVu", "", 7.2)
                else:
                    self.set_font("DejaVu", "", 7.2)
                self.multi_cell(col_widths[i] - 2, 3.8, cell)
            self.set_xy(x0, y0 + row_h)
            fill = not fill
        self.ln(2.5)

    def build(self):
        t = self.t
        self.cover()
        self.add_page()

        self.callout(t["verdict_title"], t["verdict_body"], kind="ok")

        self.h2(t["s1"])
        self.body(t["s1_body"])
        self.table(t["cmp_headers"], t["cmp_rows"], col_widths=[28, 52, 52, 50])

        self.h2(t["s2"])
        self.h3(t["s2_1"])
        for item in t["s2_1_items"]:
            self.bullet(item)
        self.h3(t["s2_2"])
        self.body(t["s2_2_body"])
        self.h3(t["s2_3"])
        for item in t["s2_3_items"]:
            self.bullet(item)

        self.h2(t["s3"])
        self.body(t["s3_body"])
        self.table(t["map_headers"], t["map_rows"], col_widths=[40, 16, 42, 84])

        self.h2(t["s4"])
        self.table(t["feas_headers"], t["feas_rows"], col_widths=[55, 38, 89])

        self.add_page()
        self.h2(t["s5"])
        self.phase_card(t["p1_title"], t["p1_items"])
        self.phase_card(t["p2_title"], t["p2_items"])
        self.phase_card(t["p3_title"], t["p3_items"])
        self.body(t["effort"])

        self.h2(t["s6"])
        self.table(t["risk_headers"], t["risk_rows"], col_widths=[72, 22, 88], severity_col=1)

        self.h2(t["s7"])
        for i, d in enumerate(t["decisions"], 1):
            self.numbered(i, d)

        self.add_page()
        self.h2(t["s8"])
        self.table(t["act_headers"], t["act_rows"], col_widths=[10, 108, 32, 32])

        self.h2(t["s9"])
        self.body(t["s9_body"])
        self.callout(t["forbid_title"], t["forbid_body"], kind="danger")

        self.h2(t["s10"])
        for r in t["refs"]:
            self.bullet(r)

        out = t["out"]
        self.output(str(out))
        return out


def main():
    for lang in ("fr", "en"):
        path = BriefPDF(lang).build()
        print(f"Wrote {path}")


if __name__ == "__main__":
    main()
