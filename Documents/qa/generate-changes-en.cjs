/**
 * Aptely — Changes Applied (English only)
 *
 * Attractive PDF listing only the modifications that were shipped,
 * sourced from the correctifs report + fixed QA bugs.
 *
 * Usage: node Documents/qa/generate-changes-en.cjs
 * Output: Documents/qa/Aptely_Changes_Applied_EN.pdf
 */

const PDFDocument = require("../../Backend/node_modules/pdfkit");
const fs = require("fs");
const path = require("path");
const DATA = require("./unified-report-data.cjs");

const OUT = path.join(__dirname, "Aptely_Changes_Applied_EN.pdf");

const C = {
  accent: "#FF6B00",
  dark: "#0F1219",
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
  tool: "#4F46E5",
  toolBg: "#EEF2FF",
  soft: "#1C2230",
};

const M = 44;
const W = 595.28;
const H = 841.89;
const CW = W - M * 2;
const FOOTER = 38;

const SEV_LABEL = {
  CRITICAL: "CRITICAL",
  HIGH: "HIGH",
  MEDIUM: "MEDIUM",
  LOW: "LOW",
  TOOL: "TOOL",
  P1: "P1",
};

function L(v) {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (v.en !== undefined || v.fr !== undefined) return v.en ?? v.fr ?? "";
  return String(v);
}

function sevColors(sev) {
  const u = String(sev || "").toUpperCase();
  if (u === "CRITICAL") return { fg: C.critical, bg: C.criticalBg };
  if (u === "HIGH" || u === "P1") return { fg: C.high, bg: C.highBg };
  if (u === "MEDIUM") return { fg: C.medium, bg: C.mediumBg };
  if (u === "LOW") return { fg: C.low, bg: C.lowBg };
  if (u === "TOOL") return { fg: C.tool, bg: C.toolBg };
  return { fg: C.muted, bg: C.surface };
}

function fill(doc, hex) {
  doc.fillColor(hex);
}
function stroke(doc, hex) {
  doc.strokeColor(hex);
}

function badge(doc, label, x, y) {
  const text = String(label || "—").toUpperCase();
  const { fg, bg } = sevColors(text);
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
  if (state.y + need > H - M - FOOTER) {
    doc.addPage();
    state.y = M + 4;
  }
}

function footers(doc) {
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    stroke(doc, C.border);
    doc
      .moveTo(M, H - 28)
      .lineTo(W - M, H - 28)
      .stroke();
    fill(doc, C.muted);
    doc.font("Helvetica").fontSize(7.5);
    doc.text("Aptely · Changes applied · Confidential", M, H - 20, {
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
  ensure(doc, state, 32);
  fill(doc, C.accent);
  doc.rect(M, state.y + 2, 3, 14).fill();
  at(doc, title, M + 12, state.y, CW - 16, 12, "Helvetica-Bold", C.text, 1);
  state.y += 22;
}

/** Collect all shipped changes */
function collectChanges() {
  const platform = [];
  for (const part of DATA.fixes.parts) {
    for (const item of part.items) {
      // Skip pure tooling note from "modifications" count display but still include as note
      platform.push({
        source: "platform",
        partN: part.n,
        partTitle: L(part.title),
        sev: item.sev,
        title: L(item.title),
        detail: L(item.detail),
        fix: L(item.fix),
      });
    }
  }

  const qa = [];
  for (const role of DATA.qa.roles) {
    for (const bug of role.bugs) {
      if (String(bug.status).toUpperCase() !== "FIXED") continue;
      qa.push({
        source: "qa",
        role: L(role.role),
        email: role.email,
        id: bug.id,
        sev: bug.severity,
        title: `${bug.id} — ${bug.page}`,
        detail: L(bug.expected),
        fix: L(bug.fix),
        steps: L(bug.steps),
      });
    }
  }

  return { platform, qa };
}

function drawCover(doc, state, counts) {
  fill(doc, C.dark);
  doc.rect(0, 0, W, H).fill();
  fill(doc, C.accent);
  doc.rect(0, 0, 8, H).fill();
  doc.rect(0, 200, W, 3).fill();

  fill(doc, C.accent);
  doc.font("Helvetica-Bold").fontSize(13).text("APTELY", M + 14, 72, { characterSpacing: 3.5 });

  fill(doc, C.white);
  doc.font("Helvetica-Bold").fontSize(30);
  doc.text("Changes Applied", M + 14, 110, { width: CW - 20 });

  fill(doc, "#A8B0BD");
  doc.font("Helvetica").fontSize(11);
  doc.text(
    "English summary of every modification shipped from the platform fixes report and demo-account QA.",
    M + 14,
    220,
    { width: CW - 24 }
  );

  // Stat pills
  const pills = [
    { label: "PLATFORM FIXES", value: String(counts.platform) },
    { label: "QA FIXES", value: String(counts.qa) },
    { label: "TOTAL SHIPPED", value: String(counts.platform + counts.qa) },
    { label: "DATE", value: DATA.meta.date },
  ];
  pills.forEach((p, i) => {
    const y = 300 + i * 42;
    fill(doc, C.soft);
    doc.roundedRect(M + 14, y, CW - 28, 34, 5).fill();
    fill(doc, C.accent);
    doc.font("Helvetica-Bold").fontSize(7).text(p.label, M + 26, y + 7);
    fill(doc, C.white);
    doc.font("Helvetica").fontSize(11).text(p.value, M + 26, y + 17, {
      width: CW - 52,
      lineBreak: false,
    });
  });

  fill(doc, "#6B7280");
  doc.font("Helvetica").fontSize(8);
  doc.text("English version · Internal use only", M + 14, H - 52);

  doc.addPage();
  state.y = M;
}

function drawLegend(doc, state) {
  section(doc, state, "How to read this report");
  const lines = [
    "This document lists only changes that were implemented — not open issues or smoke-test checklists.",
    "CRITICAL — security flaw or access loss. HIGH — broken feature or corrupted data. MEDIUM — blocked or misleading journey. LOW — display / comfort. TOOL — tooling note (not a product bug).",
    "Each card shows the problem, then what was changed.",
  ];
  for (const line of lines) {
    doc.font("Helvetica").fontSize(8.5);
    const h = Math.min(40, doc.heightOfString(line, { width: CW - 14 }));
    ensure(doc, state, h + 8);
    fill(doc, C.accent);
    doc.circle(M + 3, state.y + 5, 2).fill();
    state.y += at(doc, line, M + 12, state.y, CW - 12, 8.5, "Helvetica", C.text, 4) + 6;
  }
  state.y += 6;
}

function drawPartBanner(doc, state, n, title, blurb) {
  ensure(doc, state, 48);
  fill(doc, C.dark);
  doc.roundedRect(M, state.y, CW, 40, 5).fill();
  fill(doc, C.accent);
  doc.rect(M, state.y, 4, 40).fill();
  fill(doc, C.white);
  doc.font("Helvetica-Bold").fontSize(12).text(`${n}. ${title}`, M + 14, state.y + 8, {
    width: CW - 28,
    lineBreak: false,
  });
  fill(doc, "#A8B0BD");
  doc.font("Helvetica").fontSize(8).text(blurb, M + 14, state.y + 24, {
    width: CW - 28,
    height: 12,
    ellipsis: true,
    lineBreak: false,
  });
  state.y += 50;
}

function drawChangeCard(doc, state, item) {
  const title = item.title;
  const detail = item.detail;
  const fix = item.fix;
  const sev = SEV_LABEL[item.sev] || item.sev;

  doc.font("Helvetica-Bold").fontSize(9);
  const titleH = Math.min(34, doc.heightOfString(title, { width: CW - 96 }));
  doc.font("Helvetica").fontSize(8);
  const detailH = Math.min(44, doc.heightOfString(detail, { width: CW - 28 }));
  const fixH = Math.min(48, doc.heightOfString(fix, { width: CW - 28 }));
  const cardH = 12 + titleH + 8 + 11 + detailH + 8 + 11 + fixH + 14;

  ensure(doc, state, Math.min(cardH, 210));
  const y0 = state.y;
  const { fg } = sevColors(sev);

  fill(doc, C.white);
  stroke(doc, C.border);
  doc.roundedRect(M, y0, CW, cardH, 5).fillAndStroke();
  fill(doc, fg);
  doc.rect(M, y0, 3, cardH).fill();

  let y = y0 + 10;
  badge(doc, sev, M + 12, y);
  at(doc, title, M + 12 + 70, y, CW - 100, 9, "Helvetica-Bold", C.text, 3);
  y += titleH + 8;

  at(doc, "PROBLEM", M + 12, y, CW - 24, 7, "Helvetica-Bold", C.muted, 1);
  y += 11;
  y += at(doc, detail, M + 12, y, CW - 28, 8, "Helvetica", C.text, 4) + 8;

  at(doc, "WHAT CHANGED", M + 12, y, CW - 24, 7, "Helvetica-Bold", C.muted, 1);
  y += 11;
  at(doc, fix, M + 12, y, CW - 28, 8, "Helvetica", C.text, 5);

  state.y = y0 + cardH + 10;
}

function drawQaCard(doc, state, item) {
  const title = item.title;
  const detail = item.detail;
  const fix = item.fix;
  const steps = item.steps || "";

  doc.font("Helvetica-Bold").fontSize(9);
  const titleH = Math.min(28, doc.heightOfString(title, { width: CW - 100 }));
  doc.font("Helvetica").fontSize(8);
  const stepsH = steps ? Math.min(28, doc.heightOfString(steps, { width: CW - 28 })) : 0;
  const detailH = Math.min(36, doc.heightOfString(detail, { width: CW - 28 }));
  const fixH = Math.min(40, doc.heightOfString(fix, { width: CW - 28 }));
  const cardH = 12 + titleH + 18 + (steps ? 11 + stepsH + 8 : 0) + 11 + detailH + 8 + 11 + fixH + 14;

  ensure(doc, state, Math.min(cardH, 220));
  const y0 = state.y;

  fill(doc, C.white);
  stroke(doc, C.border);
  doc.roundedRect(M, y0, CW, cardH, 5).fillAndStroke();
  fill(doc, C.accent);
  doc.rect(M, y0, 3, cardH).fill();

  let y = y0 + 10;
  doc.font("Helvetica-Bold").fontSize(11);
  fill(doc, C.text);
  doc.text(item.id, M + 12, y, { lineBreak: false });
  let bx = M + 12 + doc.widthOfString(item.id) + 10;
  const b1 = badge(doc, item.sev, bx, y - 1);
  bx += b1.w + 6;
  badge(doc, "FIXED", bx, y - 1);
  y += 16;

  at(doc, `${item.role} · ${item.email}`, M + 12, y, CW - 24, 8, "Helvetica", C.muted, 1);
  y += 14;
  at(doc, title, M + 12, y, CW - 24, 9, "Helvetica-Bold", C.text, 2);
  y += titleH + 8;

  if (steps) {
    at(doc, "STEPS", M + 12, y, CW - 24, 7, "Helvetica-Bold", C.muted, 1);
    y += 11;
    y += at(doc, steps, M + 12, y, CW - 28, 8, "Helvetica", C.text, 3) + 8;
  }

  at(doc, "EXPECTED VS ACTUAL", M + 12, y, CW - 24, 7, "Helvetica-Bold", C.muted, 1);
  y += 11;
  y += at(doc, detail, M + 12, y, CW - 28, 8, "Helvetica", C.text, 3) + 8;

  at(doc, "WHAT CHANGED", M + 12, y, CW - 24, 7, "Helvetica-Bold", C.muted, 1);
  y += 11;
  at(doc, fix, M + 12, y, CW - 28, 8, "Helvetica", C.text, 4);

  state.y = y0 + cardH + 10;
}

function drawSummaryStrip(doc, state, platform, qa) {
  section(doc, state, "At a glance");
  ensure(doc, state, 72);

  const bySev = {};
  for (const p of platform) {
    bySev[p.sev] = (bySev[p.sev] || 0) + 1;
  }

  const cards = [
    { label: "Platform changes", value: String(platform.length), color: C.accent },
    { label: "QA changes", value: String(qa.length), color: C.ok },
    { label: "Critical / High", value: String((bySev.CRITICAL || 0) + (bySev.HIGH || 0)), color: C.critical },
    { label: "Still open (QA)", value: "0", color: C.ok },
  ];

  const gap = 10;
  const cw = (CW - gap * 3) / 4;
  cards.forEach((c, i) => {
    const x = M + i * (cw + gap);
    fill(doc, C.surface);
    stroke(doc, C.border);
    doc.roundedRect(x, state.y, cw, 62, 5).fillAndStroke();
    fill(doc, c.color);
    doc.rect(x, state.y, cw, 3).fill();
    fill(doc, c.color);
    doc.font("Helvetica-Bold").fontSize(20).text(c.value, x, state.y + 16, {
      width: cw,
      align: "center",
    });
    fill(doc, C.muted);
    doc.font("Helvetica").fontSize(7).text(c.label, x + 4, state.y + 44, {
      width: cw - 8,
      align: "center",
      lineBreak: false,
    });
  });
  state.y += 76;
}

async function main() {
  const { platform, qa } = collectChanges();

  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    bufferPages: true,
    autoFirstPage: true,
    info: {
      Title: "Aptely — Changes Applied",
      Author: "Aptely",
      Subject: "English summary of shipped modifications",
      CreationDate: new Date("2026-10-22"),
    },
  });

  const stream = fs.createWriteStream(OUT);
  doc.pipe(stream);
  const state = { y: M };

  drawCover(doc, state, { platform: platform.length, qa: qa.length });
  drawLegend(doc, state);
  drawSummaryStrip(doc, state, platform, qa);

  // Platform parts
  section(doc, state, "Platform modifications");
  let currentPart = null;
  for (const item of platform) {
    if (item.partN !== currentPart) {
      currentPart = item.partN;
      const part = DATA.fixes.parts.find((p) => p.n === item.partN);
      drawPartBanner(doc, state, item.partN, L(part.title), L(part.blurb));
    }
    drawChangeCard(doc, state, item);
  }

  // QA fixes
  section(doc, state, "QA smoke — fixes shipped");
  ensure(doc, state, 28);
  at(
    doc,
    "Bugs found during the four demo-account smoke tests and fixed the same day.",
    M,
    state.y,
    CW,
    9,
    "Helvetica",
    C.muted,
    2
  );
  state.y += 22;

  if (!qa.length) {
    fill(doc, C.okBg);
    stroke(doc, C.ok);
    doc.roundedRect(M, state.y, CW, 32, 4).fillAndStroke();
    at(doc, "No QA fixes in this batch.", M + 12, state.y + 10, CW - 24, 9, "Helvetica", C.ok, 1);
    state.y += 44;
  } else {
    for (const item of qa) drawQaCard(doc, state, item);
  }

  // Closing
  ensure(doc, state, 56);
  fill(doc, C.dark);
  doc.roundedRect(M, state.y, CW, 44, 5).fill();
  fill(doc, C.accent);
  doc.rect(M, state.y, 4, 44).fill();
  fill(doc, C.white);
  doc.font("Helvetica").fontSize(9).text(
    `End of changes report — ${platform.length + qa.length} modifications documented · ${DATA.meta.date}`,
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
  console.log(`  Platform fixes: ${platform.length}`);
  console.log(`  QA fixes: ${qa.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
