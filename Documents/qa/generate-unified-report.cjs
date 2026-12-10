/**
 * Aptely — Unified QA & Fixes report (FR + EN)
 *
 * Usage: node Documents/qa/generate-unified-report.cjs
 *
 * Outputs:
 *   Documents/qa/Aptely_Rapport_Complet_FR.pdf
 *   Documents/qa/Aptely_Full_Report_EN.pdf
 */

const PDFDocument = require("../../Backend/node_modules/pdfkit");
const fs = require("fs");
const path = require("path");
const DATA = require("./unified-report-data.cjs");

const qaDir = __dirname;

const COLORS = {
  accent: "#FF6B00",
  headerBg: "#0F1219",
  text: "#1A1D27",
  muted: "#5B6472",
  border: "#E5E7EB",
  surface: "#F8F9FB",
  white: "#FFFFFF",
  ok: "#059669",
  okBg: "#ECFDF5",
  ko: "#DC2626",
  koBg: "#FEF2F2",
  skip: "#D97706",
  skipBg: "#FFFBEB",
  critical: "#DC2626",
  criticalBg: "#FEF2F2",
  high: "#FF6B00",
  highBg: "#FFF7ED",
  medium: "#D97706",
  mediumBg: "#FFFBEB",
  low: "#6B7280",
  lowBg: "#F3F4F6",
  tool: "#6366F1",
  toolBg: "#EEF2FF",
  p0: "#DC2626",
  p1: "#FF6B00",
};

const MARGIN = 44;
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const CONTENT_W = PAGE_W - MARGIN * 2;
const FOOTER_ZONE = 40;

function L(obj, lang) {
  if (obj == null) return "";
  if (typeof obj === "string" || typeof obj === "number") return String(obj);
  if (Array.isArray(obj)) return obj.map((x) => L(x, lang));
  if (obj.fr !== undefined || obj.en !== undefined) return obj[lang] ?? obj.fr ?? obj.en ?? "";
  return obj;
}

function setFill(doc, hex) {
  doc.fillColor(hex);
}
function setStroke(doc, hex) {
  doc.strokeColor(hex);
}

function sevStyle(sev) {
  const u = String(sev || "").toUpperCase();
  if (u === "CRITICAL" || u === "CRITIQUE") return { fg: COLORS.critical, bg: COLORS.criticalBg };
  if (u === "HIGH" || u === "ÉLEVÉ" || u === "ELEVE") return { fg: COLORS.high, bg: COLORS.highBg };
  if (u === "MEDIUM" || u === "MOYEN") return { fg: COLORS.medium, bg: COLORS.mediumBg };
  if (u === "LOW" || u === "FAIBLE") return { fg: COLORS.low, bg: COLORS.lowBg };
  if (u === "TOOL" || u === "OUTIL") return { fg: COLORS.tool, bg: COLORS.toolBg };
  if (u === "OK" || u === "FIXED") return { fg: COLORS.ok, bg: COLORS.okBg };
  if (u === "KO" || u === "OPEN") return { fg: COLORS.ko, bg: COLORS.koBg };
  if (u === "SKIP") return { fg: COLORS.skip, bg: COLORS.skipBg };
  if (u === "P0") return { fg: COLORS.white, bg: COLORS.p0 };
  if (u === "P1") return { fg: COLORS.white, bg: COLORS.p1 };
  return { fg: COLORS.muted, bg: COLORS.surface };
}

function drawBadge(doc, text, x, y, opts = {}) {
  const label = String(text || "—").toUpperCase();
  const { fg, bg } = sevStyle(label);
  doc.font("Helvetica-Bold").fontSize(opts.fontSize || 7.5);
  const padX = opts.padX ?? 6;
  const padY = opts.padY ?? 2.5;
  const tw = doc.widthOfString(label);
  const w = tw + padX * 2;
  const h = (opts.fontSize || 7.5) + padY * 2 + 1;
  setFill(doc, bg);
  doc.roundedRect(x, y, w, h, 3).fill();
  setFill(doc, fg);
  doc.text(label, x + padX, y + padY, { lineBreak: false });
  doc.x = MARGIN;
  doc.y = y;
  return { w, h };
}

function atText(doc, str, x, y, width, fontSize, font, color, maxLines) {
  const raw = String(str || "—");
  doc.font(font || "Helvetica").fontSize(fontSize || 9);
  setFill(doc, color || COLORS.text);
  const lineH = (fontSize || 9) * 1.28;
  const maxH = (maxLines || 8) * lineH;
  let text = raw;
  let h = doc.heightOfString(text, { width });
  if (h > maxH) {
    let lo = 0;
    let hi = text.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const candidate = text.slice(0, mid).trimEnd() + "…";
      if (doc.heightOfString(candidate, { width }) <= maxH) lo = mid + 1;
      else hi = mid;
    }
    text = text.slice(0, Math.max(0, lo - 1)).trimEnd() + "…";
    h = doc.heightOfString(text, { width });
  }
  doc.text(text, x, y, {
    width,
    height: Math.ceil(h) + 1,
    ellipsis: true,
    lineBreak: true,
  });
  doc.x = MARGIN;
  doc.y = y;
  return Math.ceil(h);
}

function ensureSpace(doc, state, needed) {
  const limit = PAGE_H - MARGIN - FOOTER_ZONE;
  if (state.y + needed > limit) {
    doc.addPage();
    state.y = MARGIN + 6;
  }
}

function finalizeFooters(doc, lang) {
  const confidential = L(DATA.meta.confidential, lang);
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    setStroke(doc, COLORS.border);
    doc
      .moveTo(MARGIN, PAGE_H - 30)
      .lineTo(PAGE_W - MARGIN, PAGE_H - 30)
      .stroke();
    setFill(doc, COLORS.muted);
    doc.font("Helvetica").fontSize(7.5);
    doc.text(confidential, MARGIN, PAGE_H - 22, {
      width: CONTENT_W / 2,
      lineBreak: false,
    });
    doc.text(`${i + 1} / ${range.count}`, MARGIN, PAGE_H - 22, {
      width: CONTENT_W,
      align: "right",
      lineBreak: false,
    });
  }
}

function sectionTitle(doc, state, label) {
  ensureSpace(doc, state, 34);
  setFill(doc, COLORS.accent);
  doc.rect(MARGIN, state.y + 2, 3, 14).fill();
  atText(doc, label, MARGIN + 12, state.y, CONTENT_W - 16, 12, "Helvetica-Bold", COLORS.text, 1);
  state.y += 22;
}

function subsectionTitle(doc, state, label) {
  ensureSpace(doc, state, 28);
  atText(doc, label, MARGIN, state.y, CONTENT_W, 10.5, "Helvetica-Bold", COLORS.text, 2);
  state.y += 16;
}

function bodyText(doc, state, text, opts = {}) {
  const fs = opts.fontSize || 9;
  const maxLines = opts.maxLines || 12;
  doc.font("Helvetica").fontSize(fs);
  const h = Math.min(
    maxLines * fs * 1.28,
    doc.heightOfString(String(text || ""), { width: CONTENT_W })
  );
  ensureSpace(doc, state, h + 10);
  const used = atText(
    doc,
    text,
    MARGIN,
    state.y,
    CONTENT_W,
    fs,
    "Helvetica",
    opts.color || COLORS.text,
    maxLines
  );
  state.y += used + (opts.gap ?? 10);
}

function bulletList(doc, state, items, lang) {
  for (const item of items) {
    const text = L(item, lang);
    doc.font("Helvetica").fontSize(8.5);
    const h = Math.min(60, doc.heightOfString(text, { width: CONTENT_W - 16 }));
    ensureSpace(doc, state, h + 8);
    setFill(doc, COLORS.accent);
    doc.circle(MARGIN + 4, state.y + 5, 2).fill();
    const used = atText(doc, text, MARGIN + 14, state.y, CONTENT_W - 14, 8.5, "Helvetica", COLORS.text, 5);
    state.y += used + 6;
  }
  state.y += 4;
}

function drawCover(doc, state, lang) {
  // Full-bleed dark hero
  setFill(doc, COLORS.headerBg);
  doc.rect(0, 0, PAGE_W, PAGE_H).fill();

  // Accent band
  setFill(doc, COLORS.accent);
  doc.rect(0, 0, 8, PAGE_H).fill();
  doc.rect(0, 210, PAGE_W, 3).fill();

  setFill(doc, COLORS.accent);
  doc.font("Helvetica-Bold").fontSize(14).text(DATA.cover.brand, MARGIN + 12, 80, {
    characterSpacing: 4,
  });

  setFill(doc, COLORS.white);
  doc.font("Helvetica-Bold").fontSize(28);
  const title = L(DATA.cover.title, lang);
  doc.text(title, MARGIN + 12, 120, { width: CONTENT_W - 20 });

  setFill(doc, "#A8B0BD");
  doc.font("Helvetica").fontSize(11);
  doc.text(L(DATA.cover.subtitle, lang), MARGIN + 12, 230, { width: CONTENT_W - 20 });

  // Meta strip
  const metaY = 310;
  const metas = [
    { k: lang === "fr" ? "DATE" : "DATE", v: DATA.meta.date },
    { k: lang === "fr" ? "ENVIRONNEMENT" : "ENVIRONMENT", v: L(DATA.meta.env, lang) },
    { k: "URL", v: DATA.meta.baseUrl },
    { k: "API", v: DATA.meta.apiHealth },
  ];

  metas.forEach((m, i) => {
    const y = metaY + i * 36;
    setFill(doc, "#1C2230");
    doc.roundedRect(MARGIN + 12, y, CONTENT_W - 24, 30, 4).fill();
    setFill(doc, COLORS.accent);
    doc.font("Helvetica-Bold").fontSize(7).text(m.k, MARGIN + 24, y + 6);
    setFill(doc, COLORS.white);
    doc.font("Helvetica").fontSize(9).text(m.v, MARGIN + 24, y + 16, {
      width: CONTENT_W - 48,
      ellipsis: true,
      lineBreak: false,
    });
  });

  setFill(doc, "#6B7280");
  doc.font("Helvetica").fontSize(8);
  doc.text(L(DATA.meta.confidential, lang), MARGIN + 12, PAGE_H - 60, {
    width: CONTENT_W,
  });
  doc.text(lang === "fr" ? "Version française" : "English version", MARGIN + 12, PAGE_H - 44);

  doc.addPage();
  state.y = MARGIN;
}

function drawToc(doc, state, lang) {
  sectionTitle(doc, state, L(DATA.toc.title, lang));
  L(DATA.toc.items, lang).forEach((item, i) => {
    ensureSpace(doc, state, 26);
    const y = state.y;
    setFill(doc, i % 2 === 0 ? COLORS.surface : COLORS.white);
    doc.roundedRect(MARGIN, y, CONTENT_W, 22, 3).fill();
    setFill(doc, COLORS.accent);
    doc.font("Helvetica-Bold").fontSize(9).text(String(i + 1).padStart(2, "0"), MARGIN + 10, y + 6);
    setFill(doc, COLORS.text);
    doc.font("Helvetica").fontSize(9.5).text(item.replace(/^\d+\.\s*/, ""), MARGIN + 40, y + 6, {
      width: CONTENT_W - 50,
      lineBreak: false,
    });
    state.y += 26;
  });
  state.y += 12;
}

function drawOverview(doc, state, lang) {
  sectionTitle(doc, state, L(DATA.overview.title, lang));
  bodyText(doc, state, L(DATA.overview.intro, lang), { fontSize: 9.5, maxLines: 8 });
  bodyText(doc, state, L(DATA.overview.legend, lang), {
    fontSize: 8,
    color: COLORS.muted,
    maxLines: 4,
  });

  const stats = DATA.overview.stats;
  const gap = 10;
  const cardW = (CONTENT_W - gap * 3) / 4;
  ensureSpace(doc, state, 70);
  stats.forEach((s, i) => {
    const x = MARGIN + i * (cardW + gap);
    setFill(doc, COLORS.surface);
    setStroke(doc, COLORS.border);
    doc.roundedRect(x, state.y, cardW, 58, 5).fillAndStroke();
    setFill(doc, COLORS.accent);
    doc.font("Helvetica-Bold").fontSize(18).text(s.value, x + 8, state.y + 12, {
      width: cardW - 16,
      align: "center",
    });
    setFill(doc, COLORS.muted);
    doc.font("Helvetica").fontSize(7);
    doc.text(L(s.label, lang), x + 6, state.y + 38, {
      width: cardW - 12,
      align: "center",
      lineBreak: false,
    });
  });
  state.y += 72;
}

function drawFixItem(doc, state, item, lang) {
  const title = L(item.title, lang);
  const detail = L(item.detail, lang);
  const fix = L(item.fix, lang);

  const SEV = {
    CRITICAL: { fr: "CRITIQUE", en: "CRITICAL" },
    HIGH: { fr: "ÉLEVÉ", en: "HIGH" },
    MEDIUM: { fr: "MOYEN", en: "MEDIUM" },
    LOW: { fr: "FAIBLE", en: "LOW" },
    TOOL: { fr: "OUTIL", en: "TOOL" },
  };
  const badge = SEV[item.sev] ? L(SEV[item.sev], lang) : item.sev;

  doc.font("Helvetica-Bold").fontSize(9);
  const titleH = Math.min(36, doc.heightOfString(title, { width: CONTENT_W - 90 }));
  doc.font("Helvetica").fontSize(8);
  const detailH = Math.min(48, doc.heightOfString(detail, { width: CONTENT_W - 28 }));
  const fixH = Math.min(48, doc.heightOfString(fix, { width: CONTENT_W - 28 }));
  const cardH = 14 + titleH + 8 + 12 + detailH + 8 + 12 + fixH + 14;

  ensureSpace(doc, state, Math.min(cardH, 220));

  const startY = state.y;
  setFill(doc, COLORS.white);
  setStroke(doc, COLORS.border);
  doc.roundedRect(MARGIN, startY, CONTENT_W, cardH, 5).fillAndStroke();
  const { fg, bg } = sevStyle(item.sev);
  setFill(doc, fg);
  doc.rect(MARGIN, startY, 3, cardH).fill();

  let y = startY + 10;
  drawBadge(doc, badge, MARGIN + 12, y);
  atText(doc, title, MARGIN + 12 + 72, y, CONTENT_W - 100, 9, "Helvetica-Bold", COLORS.text, 3);
  y += titleH + 8;

  atText(
    doc,
    lang === "fr" ? "CONTEXTE" : "CONTEXT",
    MARGIN + 12,
    y,
    CONTENT_W - 24,
    7,
    "Helvetica-Bold",
    COLORS.muted,
    1
  );
  y += 11;
  y += atText(doc, detail, MARGIN + 12, y, CONTENT_W - 28, 8, "Helvetica", COLORS.text, 4) + 8;

  atText(
    doc,
    lang === "fr" ? "CORRECTIF" : "FIX",
    MARGIN + 12,
    y,
    CONTENT_W - 24,
    7,
    "Helvetica-Bold",
    COLORS.muted,
    1
  );
  y += 11;
  atText(doc, fix, MARGIN + 12, y, CONTENT_W - 28, 8, "Helvetica", COLORS.text, 4);

  state.y = startY + cardH + 10;
}

function drawFixes(doc, state, lang) {
  sectionTitle(doc, state, L(DATA.fixes.title, lang));
  subsectionTitle(doc, state, L(DATA.fixes.summaryTitle, lang));

  // Part summary cards
  for (const part of DATA.fixes.parts) {
    ensureSpace(doc, state, 48);
    setFill(doc, COLORS.surface);
    setStroke(doc, COLORS.border);
    doc.roundedRect(MARGIN, state.y, CONTENT_W, 42, 4).fillAndStroke();
    setFill(doc, COLORS.accent);
    doc.font("Helvetica-Bold").fontSize(14).text(String(part.n), MARGIN + 12, state.y + 12);
    setFill(doc, COLORS.text);
    doc.font("Helvetica-Bold").fontSize(10).text(L(part.title, lang), MARGIN + 36, state.y + 8, {
      width: CONTENT_W - 48,
      lineBreak: false,
    });
    setFill(doc, COLORS.muted);
    doc.font("Helvetica").fontSize(8).text(L(part.blurb, lang), MARGIN + 36, state.y + 22, {
      width: CONTENT_W - 48,
      height: 16,
      ellipsis: true,
    });
    state.y += 50;
  }

  state.y += 6;

  for (const part of DATA.fixes.parts) {
    ensureSpace(doc, state, 40);
    setFill(doc, COLORS.headerBg);
    doc.roundedRect(MARGIN, state.y, CONTENT_W, 28, 4).fill();
    setFill(doc, COLORS.accent);
    doc.rect(MARGIN, state.y, 4, 28).fill();
    setFill(doc, COLORS.white);
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(`${part.n}. ${L(part.title, lang)}`, MARGIN + 14, state.y + 8, {
        width: CONTENT_W - 28,
        lineBreak: false,
      });
    state.y += 36;
    bodyText(doc, state, L(part.blurb, lang), { fontSize: 8.5, color: COLORS.muted, maxLines: 3, gap: 8 });

    for (const item of part.items) {
      drawFixItem(doc, state, item, lang);
    }
  }

  // Verification
  subsectionTitle(doc, state, L(DATA.fixes.verification.title, lang));
  bulletList(doc, state, DATA.fixes.verification.items, lang);

  subsectionTitle(doc, state, L(DATA.fixes.knownOpen.title, lang));
  bulletList(doc, state, DATA.fixes.knownOpen.items, lang);

  subsectionTitle(doc, state, L(DATA.fixes.postUpdate.title, lang));
  bulletList(doc, state, DATA.fixes.postUpdate.items, lang);
}

function drawChecklistTable(doc, state, checklist, lang) {
  const cols = [
    { key: "url", label: "URL", w: 170 },
    { key: "result", label: lang === "fr" ? "Résultat" : "Result", w: 58 },
    { key: "note", label: "Note", w: CONTENT_W - 170 - 58 },
  ];

  ensureSpace(doc, state, 28);
  setFill(doc, COLORS.headerBg);
  doc.roundedRect(MARGIN, state.y, CONTENT_W, 20, 3).fill();
  let x = MARGIN + 8;
  for (const c of cols) {
    atText(doc, c.label.toUpperCase(), x, state.y + 6, c.w - 8, 7.5, "Helvetica-Bold", COLORS.white, 1);
    x += c.w;
  }
  state.y += 24;

  checklist.forEach((row, idx) => {
    const noteText = L(row.note, lang) || "—";
    doc.font("Helvetica").fontSize(7.5);
    const noteH = Math.min(26, Math.max(11, doc.heightOfString(noteText, { width: cols[2].w - 12 })));
    const rowH = Math.max(24, noteH + 10);
    ensureSpace(doc, state, rowH + 2);

    if (idx % 2 === 0) {
      setFill(doc, COLORS.surface);
      doc.rect(MARGIN, state.y, CONTENT_W, rowH).fill();
    }

    atText(doc, row.url, MARGIN + 8, state.y + 6, cols[0].w - 12, 7, "Helvetica", COLORS.text, 2);
    drawBadge(doc, row.result || "—", MARGIN + cols[0].w + 6, state.y + 5);
    atText(
      doc,
      noteText,
      MARGIN + cols[0].w + cols[1].w + 4,
      state.y + 6,
      cols[2].w - 12,
      7.5,
      "Helvetica",
      COLORS.muted,
      2
    );

    setStroke(doc, COLORS.border);
    doc
      .moveTo(MARGIN, state.y + rowH)
      .lineTo(PAGE_W - MARGIN, state.y + rowH)
      .stroke();
    state.y += rowH;
  });
  state.y += 12;
}

function drawQaBugs(doc, state, bugs, emptyNote, lang) {
  subsectionTitle(doc, state, lang === "fr" ? "Bugs" : "Bugs");

  if (!bugs.length) {
    ensureSpace(doc, state, 40);
    setFill(doc, COLORS.okBg);
    setStroke(doc, COLORS.ok);
    doc.roundedRect(MARGIN, state.y, CONTENT_W, 32, 4).fillAndStroke();
    atText(
      doc,
      L(emptyNote, lang) || (lang === "fr" ? "Aucun bug P0/P1." : "No P0/P1 bugs."),
      MARGIN + 12,
      state.y + 10,
      CONTENT_W - 24,
      9,
      "Helvetica",
      COLORS.ok,
      2
    );
    state.y += 44;
    return;
  }

  for (const bug of bugs) {
    const steps = L(bug.steps, lang);
    const expected = L(bug.expected, lang);
    const fix = L(bug.fix, lang);
    doc.font("Helvetica").fontSize(8);
    const h1 = Math.min(36, doc.heightOfString(steps, { width: CONTENT_W - 28 }));
    const h2 = Math.min(36, doc.heightOfString(expected, { width: CONTENT_W - 28 }));
    const h3 = Math.min(36, doc.heightOfString(fix, { width: CONTENT_W - 28 }));
    const cardH = 14 + 28 + 12 + h1 + 12 + h2 + 12 + h3 + 18;

    ensureSpace(doc, state, Math.min(cardH, 200));
    const startY = state.y;
    setFill(doc, COLORS.white);
    setStroke(doc, COLORS.border);
    doc.roundedRect(MARGIN, startY, CONTENT_W, cardH, 5).fillAndStroke();
    setFill(doc, COLORS.accent);
    doc.rect(MARGIN, startY, 3, cardH).fill();

    let y = startY + 12;
    doc.font("Helvetica-Bold").fontSize(11);
    setFill(doc, COLORS.text);
    doc.text(bug.id, MARGIN + 12, y, { lineBreak: false });
    let bx = MARGIN + 12 + doc.widthOfString(bug.id) + 10;
    const b1 = drawBadge(doc, bug.severity, bx, y - 1);
    bx += b1.w + 6;
    drawBadge(doc, bug.status, bx, y - 1);
    y += 18;
    atText(doc, `Page · ${bug.page}`, MARGIN + 12, y, CONTENT_W - 24, 8, "Helvetica", COLORS.muted, 1);
    y += 14;

    const field = (label, value) => {
      atText(doc, label, MARGIN + 12, y, CONTENT_W - 24, 7, "Helvetica-Bold", COLORS.muted, 1);
      y += 11;
      y += atText(doc, value, MARGIN + 12, y, CONTENT_W - 28, 8, "Helvetica", COLORS.text, 3) + 8;
    };
    field(lang === "fr" ? "ÉTAPES" : "STEPS", steps);
    field(lang === "fr" ? "ATTENDU VS OBTENU" : "EXPECTED VS ACTUAL", expected);
    field(lang === "fr" ? "CORRECTIF" : "FIX", fix);

    state.y = startY + cardH + 10;
  }
}

function drawQaSection(doc, state, lang) {
  sectionTitle(doc, state, L(DATA.qa.title, lang));
  bodyText(doc, state, L(DATA.qa.intro, lang), { fontSize: 9, maxLines: 4 });

  // Global summary table
  const headers = L(DATA.qa.globalTable.headers, lang);
  const colWs = [90, 160, 50, 55, 55, 55];
  ensureSpace(doc, state, 28);
  setFill(doc, COLORS.headerBg);
  doc.roundedRect(MARGIN, state.y, CONTENT_W, 20, 3).fill();
  let x = MARGIN + 6;
  headers.forEach((h, i) => {
    atText(doc, h.toUpperCase(), x, state.y + 6, colWs[i] - 4, 7, "Helvetica-Bold", COLORS.white, 1);
    x += colWs[i];
  });
  state.y += 24;

  DATA.qa.globalTable.rows.forEach((row, idx) => {
    ensureSpace(doc, state, 22);
    if (idx % 2 === 0) {
      setFill(doc, COLORS.surface);
      doc.rect(MARGIN, state.y, CONTENT_W, 20).fill();
    }
    x = MARGIN + 6;
    row.forEach((cell, i) => {
      atText(
        doc,
        cell,
        x,
        state.y + 5,
        colWs[i] - 4,
        8,
        i === 0 ? "Helvetica-Bold" : "Helvetica",
        COLORS.text,
        1
      );
      x += colWs[i];
    });
    state.y += 20;
  });
  state.y += 16;

  for (const role of DATA.qa.roles) {
    ensureSpace(doc, state, 50);
    setFill(doc, COLORS.headerBg);
    doc.roundedRect(MARGIN, state.y, CONTENT_W, 36, 4).fill();
    setFill(doc, COLORS.accent);
    doc.rect(MARGIN, state.y, 4, 36).fill();
    setFill(doc, COLORS.white);
    doc.font("Helvetica-Bold").fontSize(12).text(L(role.title, lang), MARGIN + 14, state.y + 6, {
      width: CONTENT_W - 28,
      lineBreak: false,
    });
    setFill(doc, "#A8B0BD");
    doc
      .font("Helvetica")
      .fontSize(8)
      .text(`${L(role.role, lang)}  ·  ${role.email}  ·  ${L(role.duration, lang)}`, MARGIN + 14, state.y + 22, {
        width: CONTENT_W - 28,
        lineBreak: false,
      });
    state.y += 46;

    subsectionTitle(doc, state, lang === "fr" ? "Checklist pages" : "Page checklist");
    drawChecklistTable(doc, state, role.checklist, lang);
    drawQaBugs(doc, state, role.bugs, role.bugsEmpty, lang);

    // Role totals
    ensureSpace(doc, state, 36);
    const t = role.totals;
    const labels = [
      `${L(DATA.finale.labels.found, lang)}: ${t.found}`,
      `${L(DATA.finale.labels.fixed, lang)}: ${t.fixed}`,
      `${L(DATA.finale.labels.open, lang)}: ${t.open}`,
    ];
    labels.forEach((lab, i) => {
      const bx = MARGIN + i * ((CONTENT_W - 16) / 3 + 8);
      const bw = (CONTENT_W - 16) / 3;
      setFill(doc, i === 2 && t.open === 0 ? COLORS.okBg : COLORS.surface);
      doc.roundedRect(bx, state.y, bw, 26, 3).fill();
      atText(doc, lab, bx + 8, state.y + 8, bw - 16, 9, "Helvetica-Bold", COLORS.text, 1);
    });
    state.y += 40;
  }
}

function drawFinale(doc, state, lang) {
  sectionTitle(doc, state, L(DATA.finale.title, lang));

  const t = DATA.finale.qaTotals;
  const cards = [
    { label: L(DATA.finale.labels.found, lang), value: String(t.found), color: COLORS.high },
    { label: L(DATA.finale.labels.fixed, lang), value: String(t.fixed), color: COLORS.ok },
    { label: L(DATA.finale.labels.open, lang), value: String(t.open), color: t.open === 0 ? COLORS.ok : COLORS.ko },
  ];
  ensureSpace(doc, state, 80);
  const gap = 12;
  const cw = (CONTENT_W - gap * 2) / 3;
  cards.forEach((c, i) => {
    const x = MARGIN + i * (cw + gap);
    setFill(doc, COLORS.surface);
    setStroke(doc, COLORS.border);
    doc.roundedRect(x, state.y, cw, 68, 6).fillAndStroke();
    setFill(doc, c.color);
    doc.rect(x, state.y, cw, 4).fill();
    setFill(doc, c.color);
    doc.font("Helvetica-Bold").fontSize(28).text(c.value, x, state.y + 18, {
      width: cw,
      align: "center",
    });
    setFill(doc, COLORS.muted);
    doc.font("Helvetica").fontSize(9).text(c.label, x, state.y + 50, {
      width: cw,
      align: "center",
    });
  });
  state.y += 84;

  subsectionTitle(doc, state, L(DATA.finale.notesTitle, lang));
  bulletList(doc, state, DATA.finale.notes, lang);

  ensureSpace(doc, state, 50);
  setFill(doc, COLORS.headerBg);
  doc.roundedRect(MARGIN, state.y, CONTENT_W, 40, 5).fill();
  setFill(doc, COLORS.accent);
  doc.rect(MARGIN, state.y, 4, 40).fill();
  setFill(doc, COLORS.white);
  doc.font("Helvetica").fontSize(9).text(L(DATA.finale.closing, lang), MARGIN + 16, state.y + 14, {
    width: CONTENT_W - 28,
  });
  state.y += 50;
}

function buildReport(lang) {
  const outName =
    lang === "fr" ? "Aptely_Rapport_Complet_FR.pdf" : "Aptely_Full_Report_EN.pdf";
  const outPath = path.join(qaDir, outName);

  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    bufferPages: true,
    autoFirstPage: true,
    info: {
      Title: L(DATA.cover.title, lang),
      Author: "Aptely",
      Subject: L(DATA.cover.subtitle, lang),
      CreationDate: new Date("2026-10-22"),
    },
  });

  const stream = fs.createWriteStream(outPath);
  doc.pipe(stream);

  const state = { y: MARGIN };

  drawCover(doc, state, lang);
  drawToc(doc, state, lang);
  drawOverview(doc, state, lang);
  drawFixes(doc, state, lang);
  drawQaSection(doc, state, lang);
  drawFinale(doc, state, lang);

  finalizeFooters(doc, lang);
  doc.end();

  return new Promise((resolve, reject) => {
    stream.on("finish", () => resolve(outPath));
    stream.on("error", reject);
  });
}

async function main() {
  const fr = await buildReport("fr");
  const en = await buildReport("en");
  console.log("Generated:");
  console.log(" ", fr);
  console.log(" ", en);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
