#!/usr/bin/env python3
"""Generate FR PDF: task dispatch for role simplification (2 tracks)."""

from pathlib import Path

from fpdf import FPDF

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "Aptely_Role_Simplification_Task_Dispatch.pdf"
FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")

C_INK = (28, 35, 45)
C_MUTED = (95, 105, 120)
C_ACCENT = (15, 118, 110)
C_ACCENT_DARK = (13, 90, 85)
C_ACCENT_SOFT = (232, 245, 243)
C_A = (15, 118, 110)          # Track A teal
C_A_SOFT = (232, 245, 243)
C_B = (30, 64, 175)           # Track B indigo
C_B_SOFT = (238, 242, 255)
C_WARN = (180, 83, 9)
C_WARN_SOFT = (255, 247, 237)
C_DANGER = (153, 27, 27)
C_DANGER_SOFT = (254, 242, 242)
C_OK = (4, 120, 87)
C_OK_SOFT = (236, 253, 245)
C_ROW = (248, 250, 252)
C_LINE = (220, 226, 232)
C_WHITE = (255, 255, 255)
C_COVER = (15, 55, 58)


class PDF(FPDF):
    def __init__(self):
        super().__init__(orientation="P", unit="mm", format="A4")
        self.alias_nb_pages()
        self.set_auto_page_break(auto=True, margin=18)
        self.set_margins(14, 16, 14)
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
        self.cell(0, 5, "Aptely — Dispatch des tâches · Simplification des rôles")
        self.set_font("DejaVu", "B", 7.5)
        self.set_text_color(*C_ACCENT)
        self.set_xy(self.w - self.r_margin - 22, 6)
        self.cell(22, 5, "2 pistes", align="R")
        self.set_draw_color(*C_LINE)
        self.set_y(12)
        self.line(self.l_margin, 12, self.w - self.r_margin, 12)
        self.set_y(15)

    def footer(self):
        if self.page_no() == 1:
            return
        self.set_y(-14)
        self.set_draw_color(*C_LINE)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.set_y(-11)
        self.set_font("DejaVu", "", 7)
        self.set_text_color(*C_MUTED)
        self.cell(
            0,
            6,
            f"Go reçu · Pas de collapse DB · Page {self.page_no()}/{{nb}}",
            align="C",
        )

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
        self.rect(0, 0, 210, 100, "F")
        self.set_fill_color(*C_ACCENT)
        self.rect(0, 100, 210, 4, "F")

        self.set_xy(18, 26)
        self.set_font("DejaVu", "B", 9)
        self.set_text_color(120, 210, 200)
        self.cell(0, 6, "PLAN D'EXÉCUTION · 2 DÉVELOPPEURS")

        self.set_xy(18, 40)
        self.set_font("DejaVu", "B", 24)
        self.set_text_color(*C_WHITE)
        self.multi_cell(174, 10, "Dispatch des tâches")

        self.set_xy(18, 68)
        self.set_font("DejaVu", "", 12)
        self.set_text_color(190, 210, 208)
        self.multi_cell(174, 7, "Simplification des rôles · Piste A (Backend) × Piste B (Frontend)")

        # Two track cards
        y = 118
        w = (self.epw - 8) / 2
        for i, (title, subtitle, color, soft, lots) in enumerate(
            [
                (
                    "PISTE A — Toi",
                    "Backend · RBAC · API · Sécurité",
                    C_A,
                    C_A_SOFT,
                    "Lots A1 → A3",
                ),
                (
                    "PISTE B — Binôme",
                    "Frontend · UX personas · Dashboards",
                    C_B,
                    C_B_SOFT,
                    "Lots B1 → B4",
                ),
            ]
        ):
            x = self.l_margin + i * (w + 8)
            self.set_fill_color(*soft)
            self.set_draw_color(*color)
            self.rounded_rect(x, y, w, 42, 3, "DF")
            self.set_fill_color(*color)
            self.rect(x, y, 3, 42, "F")
            self.set_xy(x + 8, y + 6)
            self.set_font("DejaVu", "B", 11)
            self.set_text_color(*color)
            self.cell(0, 6, title)
            self.set_xy(x + 8, y + 16)
            self.set_font("DejaVu", "", 8.5)
            self.set_text_color(*C_INK)
            self.multi_cell(w - 14, 5, subtitle)
            self.set_xy(x + 8, y + 30)
            self.set_font("DejaVu", "B", 8)
            self.set_text_color(*C_MUTED)
            self.cell(0, 5, lots)

        self.set_xy(18, 175)
        self.set_font("DejaVu", "B", 9)
        self.set_text_color(*C_ACCENT_DARK)
        self.cell(0, 6, "Rappel — option retenue")
        self.set_xy(18, 183)
        self.set_font("DejaVu", "", 9)
        self.set_text_color(*C_INK)
        self.multi_cell(
            174,
            5,
            "Personas UX (Owner / HR / Interviewer) sur le RBAC existant. "
            "Pas de suppression / rename de rôles DB. Feature flag off jusqu’à QA.",
        )

        meta = [
            ("Date", "2026-11-20"),
            ("Statut", "Go reçu — exécution"),
            ("Effort", "~12–25 j-h total"),
            ("Source", "Decision Brief + plan 2 pistes"),
        ]
        yy = 210
        cw = (self.epw - 6) / 2
        for i, (lab, val) in enumerate(meta):
            col, row = i % 2, i // 2
            x = self.l_margin + col * (cw + 6)
            y2 = yy + row * 24
            self.set_fill_color(*C_ROW)
            self.set_draw_color(*C_LINE)
            self.rounded_rect(x, y2, cw, 20, 2, "DF")
            self.set_xy(x + 4, y2 + 3)
            self.set_font("DejaVu", "B", 7)
            self.set_text_color(*C_ACCENT)
            self.cell(0, 4, lab.upper())
            self.set_xy(x + 4, y2 + 10)
            self.set_font("DejaVu", "", 9)
            self.set_text_color(*C_INK)
            self.cell(0, 5, val)

        self.set_xy(18, 275)
        self.set_font("DejaVu", "B", 13)
        self.set_text_color(*C_COVER)
        self.cell(40, 8, "Aptely")

    def h2(self, text):
        self.ln(3)
        self._rx()
        y = self.get_y()
        self.set_fill_color(*C_ACCENT)
        self.rect(self.l_margin, y + 1, 2.2, 6, "F")
        self.set_x(self.l_margin + 5)
        self.set_font("DejaVu", "B", 11.5)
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
        self.set_font("DejaVu", "", 8.7)
        self.set_text_color(*C_INK)
        self.multi_cell(self.epw - 5, 5, text)

    def callout(self, title, text, kind="info"):
        if kind == "ok":
            bg, fg = C_OK_SOFT, C_OK
        elif kind == "warn":
            bg, fg = C_WARN_SOFT, C_WARN
        elif kind == "danger":
            bg, fg = C_DANGER_SOFT, C_DANGER
        else:
            bg, fg = C_ACCENT_SOFT, C_ACCENT_DARK
        self.ln(1)
        self._rx()
        self.set_font("DejaVu", "", 8.7)
        lines = self.multi_cell(self.epw - 10, 4.6, text, dry_run=True, output="LINES")
        box_h = 4 + 6 + 4.6 * len(lines) + 3
        if self.get_y() + box_h > self.h - 20:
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
        self.set_font("DejaVu", "", 8.7)
        self.set_text_color(*C_INK)
        self.multi_cell(self.epw - 10, 4.6, text)
        self.set_y(y + box_h + 2)

    def track_banner(self, title, subtitle, color, soft):
        self.ln(2)
        self._rx()
        y = self.get_y()
        self.set_fill_color(*color)
        self.rounded_rect(self.l_margin, y, self.epw, 14, 2, "F")
        self.set_xy(self.l_margin + 4, y + 2)
        self.set_font("DejaVu", "B", 11)
        self.set_text_color(*C_WHITE)
        self.cell(0, 5, title)
        self.set_xy(self.l_margin + 4, y + 7.5)
        self.set_font("DejaVu", "", 8)
        self.set_text_color(220, 230, 235)
        self.cell(0, 4, subtitle)
        self.set_y(y + 16)

    def lot(self, code, title, days, items, color):
        self.ln(1.5)
        self._rx()
        y = self.get_y()
        # estimate height
        self.set_font("DejaVu", "", 8.5)
        h_items = sum(max(5, 4.5 * len(self.multi_cell(self.epw - 14, 4.5, it, dry_run=True, output="LINES"))) for it in items)
        box_h = 10 + h_items + 3
        if y + box_h > self.h - 20:
            self.add_page()
            y = self.get_y()
        self.set_fill_color(*C_ROW)
        self.set_draw_color(*C_LINE)
        self.rounded_rect(self.l_margin, y, self.epw, box_h, 2, "DF")
        self.set_fill_color(*color)
        self.rect(self.l_margin, y, 3, box_h, "F")
        self.set_xy(self.l_margin + 6, y + 2)
        self.set_font("DejaVu", "B", 9)
        self.set_text_color(*color)
        self.cell(20, 5, code)
        self.set_font("DejaVu", "B", 9)
        self.set_text_color(*C_INK)
        self.cell(120, 5, title)
        self.set_font("DejaVu", "", 8)
        self.set_text_color(*C_MUTED)
        self.cell(0, 5, days, align="R")
        self.set_y(y + 9)
        for it in items:
            self.set_x(self.l_margin + 6)
            self.set_fill_color(*color)
            yy = self.get_y()
            self.ellipse(self.l_margin + 7, yy + 1.5, 1.4, 1.4, "F")
            self.set_x(self.l_margin + 11)
            self.set_font("DejaVu", "", 8.4)
            self.set_text_color(*C_INK)
            self.multi_cell(self.epw - 16, 4.5, it)
        self.set_y(y + box_h + 1)

    def table(self, headers, rows, col_widths, header_color=C_COVER):
        self._rx()
        self.set_font("DejaVu", "B", 7.5)
        self.set_fill_color(*header_color)
        self.set_text_color(*C_WHITE)
        for i, h in enumerate(headers):
            self.cell(col_widths[i], 6.5, f"  {h}", fill=True)
        self.ln()
        self.set_font("DejaVu", "", 7.3)
        fill = False
        for row in rows:
            heights = []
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
                self.set_font("DejaVu", "", 7.3)
            x0, y0 = self.l_margin, self.get_y()
            self.set_fill_color(*(C_ROW if fill else C_WHITE))
            self.set_draw_color(*C_LINE)
            for i, cell in enumerate(row):
                self.set_xy(x0 + sum(col_widths[:i]), y0)
                self.rect(x0 + sum(col_widths[:i]), y0, col_widths[i], row_h, "DF")
                self.set_xy(x0 + sum(col_widths[:i]) + 1, y0 + 0.8)
                self.set_text_color(*C_INK)
                self.multi_cell(col_widths[i] - 2, 3.8, cell)
            self.set_xy(x0, y0 + row_h)
            fill = not fill
        self.ln(2)

    def numbered(self, n, text, color=C_ACCENT):
        self._rx()
        y = self.get_y()
        soft = C_A_SOFT if color == C_A else (C_B_SOFT if color == C_B else C_ACCENT_SOFT)
        self.set_fill_color(*soft)
        self.set_draw_color(*color)
        self.rounded_rect(self.l_margin, y, 7, 6.2, 1.2, "DF")
        self.set_xy(self.l_margin, y + 0.6)
        self.set_font("DejaVu", "B", 7.5)
        self.set_text_color(*color)
        self.cell(7, 5, str(n), align="C")
        self.set_xy(self.l_margin + 9, y + 0.5)
        self.set_font("DejaVu", "", 8.6)
        self.set_text_color(*C_INK)
        self.multi_cell(self.epw - 9, 5, text)
        self.ln(0.8)


def build():
    pdf = PDF()
    pdf.cover()

    # Principle
    pdf.add_page()
    pdf.h2("1. Principe de répartition")
    pdf.table(
        ["", "Piste A — Toi", "Piste B — Binôme"],
        [
            ["Focus", "Backend · RBAC · sécurité · API", "Frontend · UX personas · dashboards · switcher"],
            ["Zone code", "Backend/src/** (+ migrations si besoin)", "FrontEnd/src/**"],
            ["Objectif", "Fondations solides + correctifs API", "Expérience 3 profils + invites UX"],
            ["Couleur", "Teal", "Indigo"],
        ],
        [32, 75, 75],
    )
    pdf.callout(
        "Règle d’or",
        "A ne touche pas Sidebar / dashboard / TopBar. B ne touche pas middleware permissions / routers "
        "(sauf consommer l’API). Une seule PR « contrat persona » (A) merge avant la PR dashboard (B).",
        kind="warn",
    )

    # Track A
    pdf.track_banner("PISTE A — Toi", "Backend · RBAC · API · Sécurité", C_A, C_A_SOFT)
    pdf.lot(
        "A1",
        "Unification RBAC",
        "2–3 j",
        [
            "Unifier les 2 checkPermission / ROLE_RANK (permissions.middleware.ts + institution.service.ts)",
            "Helper unique = source de vérité backend",
            "Exposer GET /institution/me/profile → { persona, roleSpecialization, permissions, rank }",
            "Mapping provisoire : Owner=OWNER+ADMIN · HR=HR_LEAD+STANDARD_HR+RECRUITER · Interviewer=HIRING_MANAGER · Employee=MEMBER/ACTIVE (+ CUSTOM dérivé)",
        ],
        C_A,
    )
    pdf.lot(
        "A2",
        "Tests RBAC",
        "1–2 j",
        [
            "Matrice tests : rôle × permission × endpoints critiques",
            "Couvrir OWNER bypass, CUSTOM, PENDING/SUSPENDED, rank authority",
        ],
        C_A,
    )
    pdf.lot(
        "A3",
        "Correctifs API / sécurité",
        "2–4 j",
        [
            "Aligner gate GET /institution/members (members.view, pas seulement applications.view)",
            "Fix join multi-entreprise (retirer le 409 « déjà lié » si membership OK)",
            "Invites : hash tokens + expires_at + email d’approbation manquant",
        ],
        C_A,
    )
    pdf.callout(
        "Livrables A",
        "☐ Endpoint /me/profile + mapping documenté   ☐ Tests RBAC verts   ☐ PR members gate + multi-join + invite security",
        kind="ok",
    )

    # Track B
    pdf.add_page()
    pdf.track_banner("PISTE B — Binôme", "Frontend · UX personas · Dashboards · Switcher", C_B, C_B_SOFT)
    pdf.lot(
        "B1",
        "Persona client",
        "1–2 j",
        [
            "Helper toPersona() / usePersona() branché sur /me/profile (fallback local tant que l’API n’est pas merge)",
            "Feature flag ROLE_PERSONAS_V1 (off par défaut)",
        ],
        C_B,
    )
    pdf.lot(
        "B2",
        "Dashboard + nav",
        "2–3 j",
        [
            "Réduire LAYOUTS → 3 variantes (Owner / HR / Interviewer) derrière le flag",
            "Aligner Sidebar, BottomTabBar, companyAccess sur personas",
            "CUSTOM : garder le gating par hasPermission",
        ],
        C_B,
    )
    pdf.lot(
        "B3",
        "Switcher + invites UX",
        "2–3 j",
        [
            "Créer le switcher workspace (infra switchTo déjà là)",
            "Afficher seulement si memberships.length > 1 (+ perso si décidé)",
            "Invites : libellés Owner / HR / Interviewer / Employé → spécialisations sous le capot",
            "Option « avancé » pour les sous-rôles si besoin",
        ],
        C_B,
    )
    pdf.lot(
        "B4",
        "Permissions UI",
        "0,5–1 j",
        [
            "Matrice permissions : visible Owner-only (selon go PO)",
            "Compléter l’éditeur 19 → 25 permissions (goals, retention, learning, compensation)",
        ],
        C_B,
    )
    pdf.callout(
        "Livrables B",
        "☐ Flag + 3 dashboards / nav   ☐ Switcher conditionnel   ☐ Invite UX 3+1   ☐ Permissions UI Owner-only + catalogue complet",
        kind="ok",
    )

    # Timeline
    pdf.h2("2. Calendrier & syncs")
    pdf.table(
        ["Jours", "Piste A", "Piste B", "Sync"],
        [
            ["J1–J2", "A1 API /me/profile", "B1 helper + flag (mock OK)", "Sync 1 — contrat JSON persona"],
            ["J2–J4", "A2 tests + début A3", "B2 dashboard / nav", "—"],
            ["J4–J6", "Fin A3", "B3 switcher + invites", "Sync 2 — intégration E2E"],
            ["J6–J7", "QA commune + polish", "B4 permissions UI", "Merge + test 4 profils"],
        ],
        [22, 48, 55, 57],
    )
    pdf.body(
        "Sync 1 (bloquant pour B2 « réel ») : contrat de /me/profile figé. "
        "Sync 2 : merge des 2 branches, test Owner / HR / Interviewer / MEMBER."
    )

    # Anti-collision
    pdf.h2("3. Règles anti-collision")
    for i, t in enumerate(
        [
            "A ne touche pas Sidebar / dashboard / TopBar (sauf bug API).",
            "B ne touche pas middleware permissions / routers (sauf consommer l’API).",
            "PR « contrat persona » (A) merge avant la PR dashboard (B).",
            "Feature flag off en prod jusqu’à QA OK.",
            "INTERDIT : rename/delete rôles DB, collapse enum, toucher customs destructivement.",
        ],
        1,
    ):
        pdf.numbered(i, t)

    # Checklist go
    pdf.h2("4. Checklist go PO (5 min à deux)")
    pdf.body("Si le go n’est pas écrit noir sur blanc, validez vite :")
    for i, t in enumerate(
        [
            "ADMIN → Owner ?",
            "RECRUITER → HR ?",
            "MEMBER = 4e profil Employé (masqué) ?",
            "Permissions avancées = Owner only ?",
            "Dashboard = 3 variantes (Option A), pas 3 routes ?",
        ],
        1,
    ):
        pdf.numbered(i, t, color=C_WARN)

    # Summary who does what
    pdf.h2("5. Récap qui fait quoi")
    pdf.table(
        ["Toi (A)", "Binôme (B)"],
        [
            ["API persona + RBAC + tests", "Flag + dashboard + nav"],
            ["Gate /members + multi-join", "Switcher workspace"],
            ["Sécurité invites (hash, expiry, email)", "UX invites 3+1"],
            ["Contrat JSON /me/profile", "Permissions UI Owner-only + 19→25"],
        ],
        [91, 91],
        header_color=C_COVER,
    )

    pdf.callout(
        "Interdictions (rappel brief)",
        "Ne pas supprimer / renommer les rôles DB · Ne pas casser les customs · "
        "Ne pas fusionner les tables de permissions · Ne pas déclencher 069_drop_profiles_role.",
        kind="danger",
    )

    pdf.h2("6. Références")
    pdf.bullet("Aptely_Role_Simplification_Decision_Brief.pdf — option retenue + plan")
    pdf.bullet("Aptely_Role_Simplification_Technical_Investigation.pdf — détail technique")
    pdf.bullet("Backend: permissions.middleware.ts · institution.* · auth.middleware.ts")
    pdf.bullet("Frontend: workspace.tsx · companyAccess.ts · Sidebar.tsx · dashboard/page.tsx")

    pdf.output(str(OUT))
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    build()
