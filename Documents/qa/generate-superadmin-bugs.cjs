/**
 * Aptely — Super Admin QA: bugs found & fixed
 * Usage: node Documents/qa/generate-superadmin-bugs.cjs
 * Output: Documents/qa/Aptely_SuperAdmin_Bugs_Fixes.pdf
 */

const PDFDocument = require("../../Backend/node_modules/pdfkit");
const fs = require("fs");
const path = require("path");

const OUT = path.join(__dirname, "Aptely_SuperAdmin_Bugs_Fixes.pdf");

const C = {
  accent: "#FF6B00",
  dark: "#0F1219",
  soft: "#1C2230",
  text: "#1A1D27",
  muted: "#5B6472",
  border: "#E5E7EB",
  surface: "#F8F9FB",
  white: "#FFFFFF",
  ok: "#059669",
  okBg: "#ECFDF5",
  critical: "#DC2626",
  criticalBg: "#FEF2F2",
  high: "#EA580C",
  highBg: "#FFF7ED",
  medium: "#D97706",
  mediumBg: "#FFFBEB",
  low: "#6B7280",
  lowBg: "#F3F4F6",
};

const M = 44;
const W = 595.28;
const H = 841.89;
const CW = W - M * 2;

const BUGS = [
  {
    id: "SA-001",
    sev: "CRITICAL",
    status: "FIXED",
    title: "Dashboard admin : 0 fiches de poste / 0 entreprises actives malgré des données réelles",
    page: "/admin (métriques + funnel + activité)",
    steps:
      "Login super admin → Overview. Constat : 8 candidatures, 1 entreprise, mais 0 Job postings et 0 Active companies. Le funnel recrutement était faux.",
    cause:
      "admin.controller getMetrics / getActivity / getInstitutionById interrogeaient la table job_positions (titres org-chart RH). Les fiches de recrutement et le lien applications → institution passent par roles (role_id).",
    fix:
      "Remplacement de job_positions par roles pour le funnel, l'activité « job posted », les entreprises actives 30j, le détail entreprise, et le join offers → applications → roles.institution_id. Vérifié : 4 Job postings, 1 Active company, funnel Applications 8 / Interviews 7.",
    files: "Backend/src/modules/admin/admin.controller.ts",
  },
  {
    id: "SA-002",
    sev: "HIGH",
    status: "FIXED",
    title: "Statut Suspendu jamais affiché après suspension d'un utilisateur",
    page: "/admin/users",
    steps:
      "Liste utilisateurs : tous « Active ». L'UI lit banned_until, mais GET /admin/users ne renvoyait que les colonnes profiles (sans ban Auth).",
    cause:
      "La suspension passe par supabase.auth.admin.updateUserById (ban_duration). Ce champ n'existe pas sur profiles → le front ne pouvait jamais basculer vers Suspended / Réactiver.",
    fix:
      "Enrichissement de chaque ligne avec auth.admin.getUserById → banned_until. getUserById enrichit aussi le profil détail.",
    files: "Backend/src/modules/admin/admin.controller.ts (listUsers, getUserById)",
  },
  {
    id: "SA-003",
    sev: "HIGH",
    status: "FIXED",
    title: "Détail utilisateur 500 si plusieurs memberships institution",
    page: "/admin/users/:id (drawer)",
    steps:
      "Ouverture du drawer utilisateur. .maybeSingle() sur institution_members échoue (PGRST116) dès qu'un user a >1 adhésion → erreur 500 possible.",
    cause:
      "PostgREST maybeSingle exige 0 ou 1 ligne. Les comptes multi-espaces cassent l'endpoint entier.",
    fix:
      "Select limit 5 ordonné par joined_at, puis choix du membership ACTIVE (fallback : premier).",
    files: "Backend/src/modules/admin/admin.controller.ts (getUserById)",
  },
  {
    id: "SA-004",
    sev: "MEDIUM",
    status: "FIXED",
    title: "Dates toujours formatées en fr-FR sur l'UI admin anglaise",
    page: "/admin/users, /admin/institutions",
    steps:
      "Locale URL /en/admin : libellés EN mais dates type 20/10/2026 via toLocaleDateString(\"fr-FR\").",
    cause:
      "Locale de date en dur, indépendante de getClientLocale().",
    fix:
      "Helper dateLocale(locale) → en-US / fr-FR appliqué aux listes et drawers Users & Companies.",
    files: "FrontEnd/src/app/admin/users/page.tsx, institutions/page.tsx",
  },
  {
    id: "SA-005",
    sev: "LOW",
    status: "FIXED",
    title: "Libellés d'activité / unités de temps non localisés",
    page: "/admin Overview → Recent activity + PMF",
    steps:
      "Feed affiché « Candidature #… » / « Offre acceptée » et suffixe « j » même en anglais ; seuil « ≤ 21j ».",
    cause:
      "Labels générés côté backend en français ; suffixe jours hardcodé « j » dans le front.",
    fix:
      "Backend : labels neutres EN. Front : localisation du libellé selon type d'événement + d/j selon locale.",
    files: "admin.controller.ts (activity), FrontEnd/src/app/admin/page.tsx",
  },
];

function fill(doc, hex) {
  doc.fillColor(hex);
}
function stroke(doc, hex) {
  doc.strokeColor(hex);
}

function sevColors(sev) {
  const u = String(sev).toUpperCase();
  if (u === "CRITICAL") return { fg: C.critical, bg: C.criticalBg };
  if (u === "HIGH") return { fg: C.high, bg: C.highBg };
  if (u === "MEDIUM") return { fg: C.medium, bg: C.mediumBg };
  return { fg: C.low, bg: C.lowBg };
}

function badge(doc, label, x, y) {
  const text = String(label).toUpperCase();
  const { fg, bg } =
    text === "FIXED" ? { fg: C.ok, bg: C.okBg } : sevColors(text);
  doc.font("Helvetica-Bold").fontSize(7);
  const padX = 6;
  const padY = 2.5;
  const tw = doc.widthOfString(text);
  const w = tw + padX * 2;
  const h = 7 + padY * 2 + 1;
  fill(doc, bg);
  doc.roundedRect(x, y, w, h, 3).fill();
  fill(doc, fg);
  doc.text(text, x + padX, y + padY, { lineBreak: false });
  doc.x = M;
  doc.y = y;
  return { w, h };
}

function at(doc, str, x, y, width, size, font, color, maxLines) {
  const raw = String(str || "—");
  doc.font(font || "Helvetica").fontSize(size || 9);
  fill(doc, color || C.text);
  const lineH = (size || 9) * 1.28;
  const maxH = (maxLines || 8) * lineH;
  let text = raw;
  let h = doc.heightOfString(text, { width });
  if (h > maxH) {
    let lo = 0;
    let hi = text.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const cand = text.slice(0, mid).trimEnd() + "…";
      if (doc.heightOfString(cand, { width }) <= maxH) lo = mid + 1;
      else hi = mid;
    }
    text = text.slice(0, Math.max(0, lo - 1)).trimEnd() + "…";
    h = doc.heightOfString(text, { width });
  }
  doc.text(text, x, y, { width, height: Math.ceil(h) + 1, ellipsis: true, lineBreak: true });
  doc.x = M;
  doc.y = y;
  return Math.ceil(h);
}

function ensure(doc, state, need) {
  if (state.y + need > H - M - 36) {
    doc.addPage();
    state.y = M + 4;
  }
}

function footers(doc) {
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    stroke(doc, C.border);
    doc.moveTo(M, H - 28).lineTo(W - M, H - 28).stroke();
    fill(doc, C.muted);
    doc.font("Helvetica").fontSize(7.5);
    doc.text("Aptely · Super Admin QA · Confidentiel", M, H - 20, {
      width: CW / 2,
      lineBreak: false,
    });
    doc.text(`${i + 1} / ${range.count}`, M, H - 20, {
      width: CW,
      align: "right",
      lineBreak: false,
    });
  }
}

function section(doc, state, title) {
  ensure(doc, state, 30);
  fill(doc, C.accent);
  doc.rect(M, state.y + 2, 3, 14).fill();
  at(doc, title, M + 12, state.y, CW - 16, 12, "Helvetica-Bold", C.text, 1);
  state.y += 22;
}

function drawCover(doc, state) {
  fill(doc, C.dark);
  doc.rect(0, 0, W, H).fill();
  fill(doc, C.accent);
  doc.rect(0, 0, 8, H).fill();
  doc.rect(0, 195, W, 3).fill();

  fill(doc, C.accent);
  doc.font("Helvetica-Bold").fontSize(13).text("APTELY", M + 14, 70, { characterSpacing: 3.5 });

  fill(doc, C.white);
  doc.font("Helvetica-Bold").fontSize(28);
  doc.text("Super Admin QA", M + 14, 108, { width: CW - 20 });
  doc.font("Helvetica").fontSize(14);
  fill(doc, "#A8B0BD");
  doc.text("Bugs constatés & correctifs", M + 14, 150, { width: CW - 20 });

  fill(doc, "#A8B0BD");
  doc.font("Helvetica").fontSize(10);
  doc.text(
    "Parcours plateforme /admin avec le compte super admin. Uniquement les défauts reproduits et corrigés dans cette session.",
    M + 14,
    220,
    { width: CW - 28 }
  );

  const pills = [
    { k: "COMPTE", v: "gclud79@gmail.com (super admin)" },
    { k: "DATE", v: "2026-10-23" },
    { k: "BUGS TROUVÉS", v: String(BUGS.length) },
    { k: "BUGS CORRIGÉS", v: String(BUGS.filter((b) => b.status === "FIXED").length) },
    { k: "OUVERTS", v: "0" },
  ];
  pills.forEach((p, i) => {
    const y = 300 + i * 40;
    fill(doc, C.soft);
    doc.roundedRect(M + 14, y, CW - 28, 32, 5).fill();
    fill(doc, C.accent);
    doc.font("Helvetica-Bold").fontSize(7).text(p.k, M + 26, y + 6);
    fill(doc, C.white);
    doc.font("Helvetica").fontSize(10).text(p.v, M + 26, y + 16, {
      width: CW - 52,
      lineBreak: false,
    });
  });

  fill(doc, "#6B7280");
  doc.font("Helvetica").fontSize(8);
  doc.text("Rapport interne · Version française", M + 14, H - 52);

  doc.addPage();
  state.y = M;
}

function drawSummary(doc, state) {
  section(doc, state, "Synthèse");
  const cards = [
    { label: "Trouvés", value: String(BUGS.length), color: C.high },
    { label: "Corrigés", value: String(BUGS.filter((b) => b.status === "FIXED").length), color: C.ok },
    { label: "Critiques / Élevés", value: String(BUGS.filter((b) => b.sev === "CRITICAL" || b.sev === "HIGH").length), color: C.critical },
    { label: "Ouverts", value: "0", color: C.ok },
  ];
  ensure(doc, state, 70);
  const gap = 10;
  const cw = (CW - gap * 3) / 4;
  cards.forEach((c, i) => {
    const x = M + i * (cw + gap);
    fill(doc, C.surface);
    stroke(doc, C.border);
    doc.roundedRect(x, state.y, cw, 58, 5).fillAndStroke();
    fill(doc, c.color);
    doc.rect(x, state.y, cw, 3).fill();
    fill(doc, c.color);
    doc.font("Helvetica-Bold").fontSize(20).text(c.value, x, state.y + 14, { width: cw, align: "center" });
    fill(doc, C.muted);
    doc.font("Helvetica").fontSize(7).text(c.label, x + 4, state.y + 40, {
      width: cw - 8,
      align: "center",
      lineBreak: false,
    });
  });
  state.y += 72;

  at(
    doc,
    "Environnement : Front http://localhost:3000 · API http://localhost:4000. Pages couvertes : /admin, /admin/users, /admin/institutions.",
    M,
    state.y,
    CW,
    8.5,
    "Helvetica",
    C.muted,
    3
  );
  state.y += 28;
}

function drawBug(doc, state, bug) {
  doc.font("Helvetica-Bold").fontSize(10);
  const titleH = Math.min(36, doc.heightOfString(bug.title, { width: CW - 28 }));
  doc.font("Helvetica").fontSize(8);
  const stepsH = Math.min(40, doc.heightOfString(bug.steps, { width: CW - 28 }));
  const causeH = Math.min(44, doc.heightOfString(bug.cause, { width: CW - 28 }));
  const fixH = Math.min(52, doc.heightOfString(bug.fix, { width: CW - 28 }));
  const cardH = 14 + 22 + titleH + 14 + 11 + stepsH + 8 + 11 + causeH + 8 + 11 + fixH + 18 + 12;

  ensure(doc, state, Math.min(cardH, 260));
  const y0 = state.y;
  const { fg } = sevColors(bug.sev);

  fill(doc, C.white);
  stroke(doc, C.border);
  doc.roundedRect(M, y0, CW, cardH, 5).fillAndStroke();
  fill(doc, fg);
  doc.rect(M, y0, 3, cardH).fill();

  let y = y0 + 12;
  doc.font("Helvetica-Bold").fontSize(12);
  fill(doc, C.text);
  doc.text(bug.id, M + 12, y, { lineBreak: false });
  let bx = M + 12 + doc.widthOfString(bug.id) + 10;
  const b1 = badge(doc, bug.sev, bx, y);
  bx += b1.w + 6;
  badge(doc, bug.status, bx, y);
  y += 20;

  y += at(doc, bug.title, M + 12, y, CW - 28, 10, "Helvetica-Bold", C.text, 3) + 6;
  at(doc, `Page · ${bug.page}`, M + 12, y, CW - 28, 8, "Helvetica", C.muted, 1);
  y += 14;

  const field = (label, value, maxL) => {
    at(doc, label, M + 12, y, CW - 24, 7, "Helvetica-Bold", C.muted, 1);
    y += 11;
    y += at(doc, value, M + 12, y, CW - 28, 8, "Helvetica", C.text, maxL) + 8;
  };

  field("REPRODUCTION", bug.steps, 4);
  field("CAUSE", bug.cause, 5);
  field("CORRECTIF", bug.fix, 6);
  at(doc, `Fichiers · ${bug.files}`, M + 12, y, CW - 28, 7.5, "Helvetica", C.muted, 2);

  state.y = y0 + cardH + 12;
}

async function main() {
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    bufferPages: true,
    autoFirstPage: true,
    info: {
      Title: "Aptely — Super Admin QA Bugs & Fixes",
      Author: "Aptely",
      Subject: "Bugs super admin constatés et corrigés",
      CreationDate: new Date("2026-10-23"),
    },
  });

  const stream = fs.createWriteStream(OUT);
  doc.pipe(stream);
  const state = { y: M };

  drawCover(doc, state);
  drawSummary(doc, state);
  section(doc, state, "Détail des bugs");
  for (const bug of BUGS) drawBug(doc, state, bug);

  ensure(doc, state, 56);
  fill(doc, C.dark);
  doc.roundedRect(M, state.y, CW, 44, 5).fill();
  fill(doc, C.accent);
  doc.rect(M, state.y, 4, 44).fill();
  fill(doc, C.white);
  doc.font("Helvetica").fontSize(9).text(
    `Fin du rapport — ${BUGS.length} bugs documentés, ${BUGS.length} corrigés · 2026-10-23`,
    M + 16,
    state.y + 16,
    { width: CW - 28 }
  );

  footers(doc);
  doc.end();

  await new Promise((resolve, reject) => {
    stream.on("finish", resolve);
    stream.on("error", reject);
  });
  console.log("Generated:", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
