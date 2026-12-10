/**
 * Aptely Partie 2 E2E Report PDF
 * Usage: node Documents/qa-partie2/generate-report-pdf.cjs
 */
const PDFDocument = require("../../Backend/node_modules/pdfkit");
const fs = require("fs");
const path = require("path");

const OUT = path.join(__dirname, "APTELY_Partie2_E2E_Talent_Securite_REPORT.pdf");
const C = {
  accent: "#FF6B00", dark: "#0F1219", soft: "#1C2230", text: "#1A1D27",
  muted: "#5B6472", border: "#E5E7EB", surface: "#F8F9FB", white: "#FFFFFF",
  ok: "#059669", okBg: "#ECFDF5", ko: "#DC2626", koBg: "#FEF2F2",
  skip: "#D97706", skipBg: "#FFFBEB", fixed: "#059669", open: "#DC2626",
};
const M = 44, W = 595.28, H = 841.89, CW = W - M * 2;

function fill(d, h) { d.fillColor(h); }
function stroke(d, h) { d.strokeColor(h); }
function badge(doc, label, x, y) {
  const u = String(label).toUpperCase();
  let fg = C.muted, bg = C.surface;
  if (["PASS", "FIXED", "OK"].includes(u)) { fg = C.ok; bg = C.okBg; }
  else if (["FAIL", "OPEN", "CRITICAL"].includes(u)) { fg = C.ko; bg = C.koBg; }
  else if (["BLOCKED", "NEEDS INVESTIGATION", "HIGH", "MEDIUM"].includes(u)) { fg = C.skip; bg = C.skipBg; }
  else if (u === "NOT IMPLEMENTED") { fg = C.muted; bg = C.surface; }
  doc.font("Helvetica-Bold").fontSize(7);
  const tw = doc.widthOfString(u), w = tw + 12, h = 14;
  fill(doc, bg); doc.roundedRect(x, y, w, h, 3).fill();
  fill(doc, fg); doc.text(u, x + 6, y + 3, { lineBreak: false });
  doc.x = M; doc.y = y;
  return { w, h };
}
function at(doc, str, x, y, width, size, font, color, maxLines) {
  doc.font(font || "Helvetica").fontSize(size || 9); fill(doc, color || C.text);
  const lineH = (size || 9) * 1.28, maxH = (maxLines || 6) * lineH;
  let text = String(str || "—");
  let h = doc.heightOfString(text, { width });
  if (h > maxH) {
    let lo = 0, hi = text.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const c = text.slice(0, mid).trimEnd() + "…";
      if (doc.heightOfString(c, { width }) <= maxH) lo = mid + 1; else hi = mid;
    }
    text = text.slice(0, Math.max(0, lo - 1)).trimEnd() + "…";
    h = doc.heightOfString(text, { width });
  }
  doc.text(text, x, y, { width, height: Math.ceil(h) + 1, ellipsis: true, lineBreak: true });
  doc.x = M; doc.y = y;
  return Math.ceil(h);
}
function ensure(doc, state, need) {
  if (state.y + need > H - M - 36) { doc.addPage(); state.y = M + 4; }
}
function section(doc, state, title) {
  ensure(doc, state, 28);
  fill(doc, C.accent); doc.rect(M, state.y + 2, 3, 14).fill();
  at(doc, title, M + 12, state.y, CW - 16, 12, "Helvetica-Bold", C.text, 1);
  state.y += 22;
}
function body(doc, state, text, opts = {}) {
  doc.font("Helvetica").fontSize(opts.size || 9);
  const h = Math.min((opts.max || 8) * 12, doc.heightOfString(text, { width: CW }));
  ensure(doc, state, h + 8);
  state.y += at(doc, text, M, state.y, CW, opts.size || 9, "Helvetica", opts.color || C.text, opts.max || 8) + 8;
}
function bullet(doc, state, items) {
  for (const it of items) {
    ensure(doc, state, 20);
    fill(doc, C.accent); doc.circle(M + 3, state.y + 5, 2).fill();
    state.y += at(doc, it, M + 12, state.y, CW - 12, 8.5, "Helvetica", C.text, 3) + 5;
  }
  state.y += 4;
}
function footers(doc) {
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    stroke(doc, C.border);
    doc.moveTo(M, H - 28).lineTo(W - M, H - 28).stroke();
    fill(doc, C.muted); doc.font("Helvetica").fontSize(7.5);
    doc.text("Aptely · Partie 2 E2E · Confidential", M, H - 20, { width: CW / 2, lineBreak: false });
    doc.text(`${i + 1} / ${range.count}`, M, H - 20, { width: CW, align: "right", lineBreak: false });
  }
}

const DEFECTS = [
  { id: "P2-S5-01", sev: "CRITICAL", st: "FIXED", title: "GET /applications 500 (overall_score)", fix: "final_score in applications.controller.ts" },
  { id: "P2-S5-02", sev: "HIGH", st: "FIXED", title: "HR UI always TOTAL 0 (unwrap)", fix: "getAllApplications unwrap {data,meta}" },
  { id: "P2-S7-01", sev: "CRITICAL", st: "FIXED", title: "MEMBER saw all applications", fix: "DEFAULT_PERMISSIONS MEMBER/ACTIVE → []" },
  { id: "P2-S7-02", sev: "HIGH", st: "FIXED", title: "Cross-org deep-link UI shell on 403", fix: "ApplicationPanel isApiSuccess gate" },
  { id: "P2-S1-01", sev: "MEDIUM", st: "OPEN", title: "SA drawer 0 job postings", fix: "—" },
  { id: "P2-S3-01", sev: "MEDIUM", st: "OPEN", title: "Completeness % mismatch 45 vs 25", fix: "—" },
  { id: "P2-S2-01", sev: "LOW", st: "OPEN", title: "HM interviews assigned empty", fix: "—" },
];

async function main() {
  const doc = new PDFDocument({
    size: "A4", margins: { top: 0, bottom: 0, left: 0, right: 0 }, bufferPages: true,
    info: { Title: "Aptely Partie 2 E2E Talent + Security", Author: "Aptely", CreationDate: new Date("2026-10-23") },
  });
  const stream = fs.createWriteStream(OUT);
  doc.pipe(stream);
  const state = { y: M };

  // Cover
  fill(doc, C.dark); doc.rect(0, 0, W, H).fill();
  fill(doc, C.accent); doc.rect(0, 0, 8, H).fill(); doc.rect(0, 200, W, 3).fill();
  fill(doc, C.accent); doc.font("Helvetica-Bold").fontSize(13).text("APTELY", M + 14, 70, { characterSpacing: 3 });
  fill(doc, C.white); doc.font("Helvetica-Bold").fontSize(26).text("Partie 2 — E2E Report", M + 14, 110, { width: CW - 20 });
  fill(doc, "#A8B0BD"); doc.font("Helvetica").fontSize(12).text("Talent + Security · Registration & Recruitment", M + 14, 160);
  const pills = [
    ["OVERALL", "Pass partial"],
    ["SCENARIOS", "S1–S7 + gaps Pass"],
    ["FIXED", "5 Critical/High"],
    ["OPEN", "3"],
    ["DATE", "2026-10-23"],
  ];
  pills.forEach((p, i) => {
    const y = 280 + i * 38;
    fill(doc, C.soft); doc.roundedRect(M + 14, y, CW - 28, 30, 4).fill();
    fill(doc, C.accent); doc.font("Helvetica-Bold").fontSize(7).text(p[0], M + 26, y + 5);
    fill(doc, C.white); doc.font("Helvetica").fontSize(10).text(p[1], M + 26, y + 15);
  });
  doc.addPage(); state.y = M;

  section(doc, state, "A. Overall Result");
  body(doc, state, "Pass partiel. Gaps retestés: nouvelle candidature+CV Pass, isolation 2 orgs Pass, invite activation Pass. 5 bugs Critical/High FIXED dont P2-S7-02 UI cross-org.");

  section(doc, state, "B. Successful Tests");
  bullet(doc, state, [
    "Super Admin: enterprises + users",
    "HR: published jobs; Talent Opportunities",
    "New Architect apply + CV (API FormData) → PENDING + application_documents",
    "Candidate dashboard TOTAL 5 (Architect + Org B role)",
    "Org B created; API isolation + deep-link 403/404",
    "Invite create→join→MEMBER visible in Team (Org B OWNER)",
    "MEMBER apps 403; cross-org UI Access denied after fix",
  ]);

  section(doc, state, "C. Failed Tests");
  bullet(doc, state, [
    "P2-S1-01 SA drawer job postings = 0",
    "P2-S3-01 Completeness % 45 vs 25",
    "P2-S2-01 Interviews assigned list empty vs dashboard 3",
  ]);

  section(doc, state, "D. Blocked Tests");
  bullet(doc, state, [
    "None remaining for the three prior gaps (apply/CV, 2-org, invite).",
    "Browser MCP still cannot drive native file picker for pure UI CV upload (API path used).",
  ]);

  section(doc, state, "E. Missing Features");
  bullet(doc, state, [
    "Named “meetings” module → use Interviews + Calendar",
    "Separate Enterprise login → company workspace (by design)",
    "Demo HM lacks members.invite (RBAC) — invite validated via Org B OWNER",
  ]);

  section(doc, state, "F. Data Relationship Issues");
  bullet(doc, state, [
    "Admin drawer roles vs company roles mismatch",
    "Talent completeness calculators diverge",
    "Org B Applications UI TOTAL 0 vs API count 1 (investigate)",
  ]);

  section(doc, state, "G. Permission and Security Issues");
  bullet(doc, state, [
    "P2-S7-01 CRITICAL FIXED — MEMBER applications.view",
    "P2-S7-02 HIGH FIXED — ApplicationPanel treated 403 as app payload",
    "Cross-enterprise isolation Pass (Org A vs Org B)",
  ]);

  section(doc, state, "H. Application Routing Issues");
  bullet(doc, state, [
    "P2-S5-01 FIXED — listApplications 500 wrong column",
    "P2-S5-02 FIXED — front unwrap empty list",
    "P2-S7-02 FIXED — detail page must use isApiSuccess",
  ]);

  section(doc, state, "I. Recommended Fixes");
  bullet(doc, state, [
    "Done: applications API + unwrap + MEMBER perms + cross-org UI",
    "Next: fix SA institution roles query/data",
    "Next: unify profile completeness scoring",
    "Optional: Demo role with members.invite for invite tests on Aptely Demo",
  ]);

  section(doc, state, "Defect Log");
  for (const d of DEFECTS) {
    ensure(doc, state, 52);
    const y0 = state.y;
    fill(doc, C.white); stroke(doc, C.border);
    doc.roundedRect(M, y0, CW, 46, 4).fillAndStroke();
    fill(doc, d.st === "FIXED" ? C.ok : C.ko); doc.rect(M, y0, 3, 46).fill();
    let y = y0 + 8;
    doc.font("Helvetica-Bold").fontSize(10); fill(doc, C.text);
    doc.text(d.id, M + 12, y, { lineBreak: false });
    let bx = M + 12 + doc.widthOfString(d.id) + 8;
    bx += badge(doc, d.sev, bx, y - 1).w + 4;
    badge(doc, d.st, bx, y - 1);
    y += 16;
    at(doc, d.title, M + 12, y, CW - 24, 8.5, "Helvetica", C.text, 1);
    y += 12;
    at(doc, `Fix · ${d.fix}`, M + 12, y, CW - 24, 7.5, "Helvetica", C.muted, 1);
    state.y = y0 + 52;
  }

  section(doc, state, "Code files modified");
  bullet(doc, state, [
    "Backend/.../applications.controller.ts",
    "FrontEnd/src/lib/api.core.ts",
    "Backend/.../permissions.middleware.ts",
    "FrontEnd/src/components/ApplicationPanel.tsx",
  ]);

  ensure(doc, state, 48);
  fill(doc, C.dark); doc.roundedRect(M, state.y, CW, 40, 5).fill();
  fill(doc, C.accent); doc.rect(M, state.y, 4, 40).fill();
  fill(doc, C.white); doc.font("Helvetica").fontSize(9)
    .text("End of Partie 2 E2E report — 2026-10-23", M + 16, state.y + 14, { width: CW - 28 });

  footers(doc);
  doc.end();
  await new Promise((res, rej) => { stream.on("finish", res); stream.on("error", rej); });
  console.log("Generated:", OUT);
}
main().catch((e) => { console.error(e); process.exit(1); });
