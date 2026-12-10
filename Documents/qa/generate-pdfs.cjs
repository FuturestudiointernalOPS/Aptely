/**
 * Aptely QA — PDF generator (branded A4 reports)
 *
 * Usage: node Documents/qa/generate-pdfs.cjs
 *
 * Reads QA_*.md, renders professional PDFs via Backend pdfkit.
 * Does not invent content — only layouts what is in the Markdown.
 */

const PDFDocument = require("../../Backend/node_modules/pdfkit");
const fs = require("fs");
const path = require("path");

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
  fixed: "#059669",
  fixedBg: "#ECFDF5",
  open: "#DC2626",
  openBg: "#FEF2F2",
  p0: "#DC2626",
  p1: "#FF6B00",
  p2: "#6B7280",
};

const FILES = [
  "QA_Manager_hiring-manager.md",
  "QA_Recruiter_recruiter.md",
  "QA_Candidate_candidate.md",
  "QA_Member_member.md",
];

const MARGIN = 44;
const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const CONTENT_W = PAGE_W - MARGIN * 2;

// ─── Markdown helpers ────────────────────────────────────────────────────────

function stripInline(s) {
  return String(s || "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[→⟶➡]/g, "->")
    .replace(/[←⟵⬅]/g, "<-")
    .replace(/[—–]/g, "-")
    .replace(/[«»]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function parseTable(block) {
  const lines = block
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("|"));
  if (lines.length < 2) return { headers: [], rows: [] };

  const splitRow = (line) =>
    line
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((c) => stripInline(c.trim()));

  const headers = splitRow(lines[0]);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    if (/^\|?\s*:?-{2,}/.test(lines[i])) continue; // separator
    const cells = splitRow(lines[i]);
    if (cells.every((c) => !c)) continue;
    rows.push(cells);
  }
  return { headers, rows };
}

function parseMd(md) {
  const titleMatch = md.match(/^#\s+(.+)$/m);
  const title = stripInline(titleMatch ? titleMatch[1] : "QA Smoke Report");

  const sections = {};
  const parts = md.split(/^##\s+/m).slice(1);
  for (const part of parts) {
    const nl = part.indexOf("\n");
    const heading = stripInline(nl === -1 ? part : part.slice(0, nl));
    const body = nl === -1 ? "" : part.slice(nl + 1).trim();
    sections[heading] = body;
  }

  const metaKey = Object.keys(sections).find((k) => /m[ée]tadonn[ée]es/i.test(k));
  const checkKey = Object.keys(sections).find((k) => /checklist/i.test(k));
  const bugsKey = Object.keys(sections).find((k) => /bugs/i.test(k));
  const conclKey = Object.keys(sections).find((k) => /conclusion/i.test(k));

  const metaTable = metaKey ? parseTable(sections[metaKey]) : { headers: [], rows: [] };
  const meta = {};
  for (const row of metaTable.rows) {
    if (row[0] && row[1] !== undefined) meta[row[0]] = row[1];
  }

  const checkTable = checkKey ? parseTable(sections[checkKey]) : { headers: [], rows: [] };
  const checklist = checkTable.rows.map((r) => ({
    url: r[0] || "",
    result: (r[1] || "").toUpperCase(),
    note: r[2] || "",
  }));

  const bugsBody = bugsKey ? sections[bugsKey] : "";
  let bugs = [];
  let bugsEmptyNote = null;
  if (bugsBody && /\|/.test(bugsBody)) {
    const bugTable = parseTable(bugsBody);
    bugs = bugTable.rows.map((r) => ({
      id: r[0] || "",
      severity: (r[1] || "").toUpperCase(),
      page: r[2] || "",
      steps: r[3] || "",
      expectedVsActual: r[4] || "",
      status: (r[5] || "").toUpperCase(),
      fix: r[6] || "",
    }));
  } else if (bugsBody) {
    bugsEmptyNote = stripInline(bugsBody.split("\n").filter(Boolean)[0] || bugsBody);
  }

  const conclBody = conclKey ? sections[conclKey] : "";
  const found = Number((conclBody.match(/trouv[ée]s?\s*:\s*\*\*(\d+)\*\*/i) || [])[1] || 0);
  const fixed = Number((conclBody.match(/fix[ée]s?\s*:\s*\*\*(\d+)\*\*/i) || [])[1] || 0);
  const open = Number((conclBody.match(/ouverts?\s*:\s*\*\*(\d+)\*\*/i) || [])[1] || 0);

  return {
    title,
    meta,
    checklist,
    bugs,
    bugsEmptyNote,
    conclusion: { found, fixed, open },
  };
}

// ─── Drawing helpers ─────────────────────────────────────────────────────────

function setFill(doc, hex) {
  doc.fillColor(hex);
}

function setStroke(doc, hex) {
  doc.strokeColor(hex);
}

function badgeStyle(label) {
  const u = String(label).toUpperCase();
  if (u === "OK" || u === "FIXED") return { fg: COLORS.ok, bg: COLORS.okBg };
  if (u === "KO" || u === "OPEN") return { fg: COLORS.ko, bg: COLORS.koBg };
  if (u === "SKIP") return { fg: COLORS.skip, bg: COLORS.skipBg };
  if (u === "P0") return { fg: COLORS.white, bg: COLORS.p0 };
  if (u === "P1") return { fg: COLORS.white, bg: COLORS.p1 };
  if (u === "P2") return { fg: COLORS.white, bg: COLORS.p2 };
  return { fg: COLORS.muted, bg: COLORS.surface };
}

function drawBadge(doc, text, x, y, opts = {}) {
  const label = String(text || "—").toUpperCase();
  const { fg, bg } = badgeStyle(label);
  doc.font("Helvetica-Bold").fontSize(opts.fontSize || 8);
  const padX = opts.padX ?? 7;
  const padY = opts.padY ?? 3;
  const tw = doc.widthOfString(label);
  const w = tw + padX * 2;
  const h = (opts.fontSize || 8) + padY * 2 + 1;
  setFill(doc, bg);
  doc.roundedRect(x, y, w, h, 3).fill();
  setFill(doc, fg);
  doc.text(label, x + padX, y + padY, { lineBreak: false, continued: false });
  doc.x = MARGIN;
  doc.y = y; // prevent flow side-effects
  return { w, h };
}

/** Draw wrapped text at absolute (x,y); never auto-paginates. Returns height used. */
function atText(doc, str, x, y, width, fontSize, font, color, maxLines) {
  const raw = String(str || "—");
  doc.font(font || "Helvetica").fontSize(fontSize || 9);
  setFill(doc, color || COLORS.text);
  const lineH = (fontSize || 9) * 1.25;
  const maxH = (maxLines || 6) * lineH;
  // Measure and clamp so pdfkit won't overflow the page
  let text = raw;
  let h = doc.heightOfString(text, { width });
  if (h > maxH) {
    // binary-ish truncate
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
  const limit = PAGE_H - MARGIN - 36;
  if (state.y + needed > limit) {
    doc.addPage();
    state.y = MARGIN + 8;
  }
}

function finalizeFooters(doc) {
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    setStroke(doc, COLORS.border);
    doc
      .moveTo(MARGIN, PAGE_H - 32)
      .lineTo(PAGE_W - MARGIN, PAGE_H - 32)
      .stroke();
    setFill(doc, COLORS.muted);
    doc.font("Helvetica").fontSize(8);
    doc.text("Aptely QA · confidentiel interne", MARGIN, PAGE_H - 24, {
      width: CONTENT_W / 2,
      lineBreak: false,
    });
    doc.text(`Page ${i + 1} / ${range.count}`, MARGIN, PAGE_H - 24, {
      width: CONTENT_W,
      align: "right",
      lineBreak: false,
    });
  }
}

function sectionTitle(doc, state, label) {
  ensureSpace(doc, state, 36);
  setFill(doc, COLORS.accent);
  doc.rect(MARGIN, state.y + 2, 3, 14).fill();
  atText(doc, label, MARGIN + 12, state.y, CONTENT_W - 16, 12, "Helvetica-Bold", COLORS.text, 1);
  state.y += 22;
}

function drawHeader(doc, state, data) {
  const h = 118;
  setFill(doc, COLORS.headerBg);
  doc.rect(0, 0, PAGE_W, h).fill();
  setFill(doc, COLORS.accent);
  doc.rect(0, h - 3, PAGE_W, 3).fill();

  setFill(doc, COLORS.accent);
  doc.font("Helvetica-Bold").fontSize(11).text("APTELY", MARGIN, 22, { characterSpacing: 2 });

  setFill(doc, COLORS.white);
  doc.font("Helvetica-Bold").fontSize(20).text("QA Smoke Report", MARGIN, 42);

  const role = data.meta["Rôle"] || data.meta["Role"] || "—";
  const email = data.meta["Email"] || "—";
  setFill(doc, "#A8B0BD");
  doc.font("Helvetica").fontSize(10).text(role, MARGIN, 70);
  doc.font("Helvetica").fontSize(9).text(email, MARGIN, 86);

  const date = data.meta["Date"] || "";
  const url = data.meta["URL de base"] || data.meta["URL"] || "";
  setFill(doc, "#A8B0BD");
  doc.font("Helvetica").fontSize(8);
  if (date) doc.text(date, MARGIN, 70, { width: CONTENT_W, align: "right", lineBreak: false });
  if (url) doc.text(url, MARGIN, 86, { width: CONTENT_W, align: "right", lineBreak: false });

  state.y = h + 22;
}

function drawMetaCards(doc, state, meta) {
  sectionTitle(doc, state, "Métadonnées");

  const entries = Object.entries(meta);
  if (!entries.length) {
    setFill(doc, COLORS.muted);
    doc.font("Helvetica").fontSize(9).text("—", MARGIN, state.y);
    state.y += 20;
    return;
  }

  const colW = (CONTENT_W - 12) / 2;
  const rowH = 38;
  let col = 0;
  let rowY = state.y;

  for (const [k, v] of entries) {
    ensureSpace(doc, state, rowH + 8);
    if (state.y !== rowY && col === 0) rowY = state.y;

    const x = MARGIN + col * (colW + 12);
    setFill(doc, COLORS.surface);
    setStroke(doc, COLORS.border);
    doc.roundedRect(x, rowY, colW, rowH - 4, 4).fillAndStroke();

    setFill(doc, COLORS.muted);
    doc.font("Helvetica").fontSize(7.5).text(k.toUpperCase(), x + 10, rowY + 7, {
      width: colW - 20,
      lineBreak: false,
    });
    setFill(doc, COLORS.text);
    doc.font("Helvetica-Bold").fontSize(9).text(v, x + 10, rowY + 19, {
      width: colW - 20,
      height: 14,
      ellipsis: true,
      lineBreak: false,
    });

    col += 1;
    if (col >= 2) {
      col = 0;
      rowY += rowH;
      state.y = rowY;
    }
  }
  if (col !== 0) state.y = rowY + rowH;
  state.y += 8;
}

function drawChecklist(doc, state, checklist) {
  sectionTitle(doc, state, "Checklist pages");

  const cols = [
    { key: "url", label: "URL", w: 175 },
    { key: "result", label: "Résultat", w: 62 },
    { key: "note", label: "Note", w: CONTENT_W - 175 - 62 },
  ];

  ensureSpace(doc, state, 28);
  setFill(doc, COLORS.headerBg);
  doc.roundedRect(MARGIN, state.y, CONTENT_W, 22, 3).fill();
  let x = MARGIN + 8;
  for (const c of cols) {
    atText(doc, c.label.toUpperCase(), x, state.y + 7, c.w - 8, 8, "Helvetica-Bold", COLORS.white, 1);
    x += c.w;
  }
  state.y += 26;

  checklist.forEach((row, idx) => {
    const noteText = row.note || "—";
    doc.font("Helvetica").fontSize(8);
    const noteH = Math.min(28, Math.max(12, doc.heightOfString(noteText, { width: cols[2].w - 12 })));
    const rowH = Math.max(26, noteH + 12);
    ensureSpace(doc, state, rowH + 4);

    if (idx % 2 === 0) {
      setFill(doc, COLORS.surface);
      doc.rect(MARGIN, state.y, CONTENT_W, rowH).fill();
    }

    atText(doc, row.url, MARGIN + 8, state.y + 7, cols[0].w - 12, 7.5, "Helvetica", COLORS.text, 2);
    drawBadge(doc, row.result || "—", MARGIN + cols[0].w + 6, state.y + 6);
    atText(
      doc,
      noteText,
      MARGIN + cols[0].w + cols[1].w + 4,
      state.y + 7,
      cols[2].w - 12,
      8,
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

  state.y += 14;
}

function drawBugs(doc, state, bugs, emptyNote) {
  sectionTitle(doc, state, "Bugs");

  if (!bugs.length) {
    ensureSpace(doc, state, 40);
    setFill(doc, COLORS.okBg);
    setStroke(doc, COLORS.ok);
    doc.roundedRect(MARGIN, state.y, CONTENT_W, 34, 4).fillAndStroke();
    atText(
      doc,
      emptyNote || "Aucun bug P0/P1 trouvé sur ce parcours.",
      MARGIN + 12,
      state.y + 12,
      CONTENT_W - 24,
      9,
      "Helvetica",
      COLORS.ok,
      2
    );
    state.y += 48;
    return;
  }

  const innerW = CONTENT_W - 28;
  const maxFieldLines = 3;

  for (const bug of bugs) {
    doc.font("Helvetica").fontSize(8.5);
    const fieldH = (v) =>
      11 + Math.min(maxFieldLines * 8.5 * 1.25, doc.heightOfString(v || "—", { width: innerW })) + 8;
    const cardH = 12 + 44 + fieldH(bug.steps) + fieldH(bug.expectedVsActual) + fieldH(bug.fix) + 8;

    ensureSpace(doc, state, Math.min(cardH, PAGE_H - MARGIN * 2 - 40));
    const startY = state.y;

    setFill(doc, COLORS.white);
    setStroke(doc, COLORS.border);
    doc.lineWidth(1);
    doc.roundedRect(MARGIN, startY, CONTENT_W, cardH, 5).fillAndStroke();
    setFill(doc, COLORS.accent);
    doc.rect(MARGIN, startY, 3, cardH).fill();

    let y = startY + 12;

    doc.font("Helvetica-Bold").fontSize(11);
    setFill(doc, COLORS.text);
    doc.text(bug.id || "BUG", MARGIN + 12, y, { lineBreak: false });
    doc.x = MARGIN;
    doc.y = y;
    let bx = MARGIN + 12 + doc.widthOfString(bug.id || "BUG") + 10;
    const b1 = drawBadge(doc, bug.severity || "—", bx, y - 1);
    bx += b1.w + 6;
    drawBadge(doc, bug.status || "—", bx, y - 1);
    y += 18;

    atText(doc, `Page · ${bug.page || "—"}`, MARGIN + 12, y, innerW, 8, "Helvetica", COLORS.muted, 1);
    y += 16;

    const field = (label, value) => {
      atText(doc, label.toUpperCase(), MARGIN + 12, y, innerW, 7, "Helvetica-Bold", COLORS.muted, 1);
      y += 11;
      const h = atText(doc, value || "—", MARGIN + 12, y, innerW, 8.5, "Helvetica", COLORS.text, maxFieldLines);
      y += h + 8;
    };

    field("Steps", bug.steps);
    field("Attendu vs obtenu", bug.expectedVsActual);
    field("Fix / raison", bug.fix);

    state.y = startY + cardH + 12;
  }
}

function drawConclusion(doc, state, conclusion) {
  sectionTitle(doc, state, "Conclusion");
  ensureSpace(doc, state, 90);

  const items = [
    { label: "Trouvés", value: conclusion.found, color: COLORS.accent },
    { label: "Fixés", value: conclusion.fixed, color: COLORS.ok },
    { label: "Ouverts", value: conclusion.open, color: conclusion.open > 0 ? COLORS.ko : COLORS.muted },
  ];
  const gap = 12;
  const cardW = (CONTENT_W - gap * 2) / 3;
  const cardH = 72;

  items.forEach((item, i) => {
    const x = MARGIN + i * (cardW + gap);
    setFill(doc, COLORS.surface);
    setStroke(doc, COLORS.border);
    doc.roundedRect(x, state.y, cardW, cardH, 6).fillAndStroke();
    setFill(doc, item.color);
    doc.rect(x, state.y, cardW, 4).fill();

    setFill(doc, COLORS.muted);
    doc.font("Helvetica").fontSize(8);
    doc.text(item.label.toUpperCase(), x, state.y + 16, {
      width: cardW,
      align: "center",
      lineBreak: false,
    });
    setFill(doc, COLORS.text);
    doc.font("Helvetica-Bold").fontSize(28);
    doc.text(String(item.value), x, state.y + 32, {
      width: cardW,
      align: "center",
      lineBreak: false,
    });
    doc.x = MARGIN;
    doc.y = state.y;
  });

  state.y += cardH + 16;
}

// ─── Main render ─────────────────────────────────────────────────────────────

async function renderPdf(mdFile) {
  const mdPath = path.join(qaDir, mdFile);
  const pdfPath = path.join(qaDir, mdFile.replace(/\.md$/, ".pdf"));
  const data = parseMd(fs.readFileSync(mdPath, "utf8"));

  // margin:0 — we manage gutters ourselves; default margins were pushing
  // footer text past the bottom and spawning blank pages.
  const doc = new PDFDocument({
    margin: 0,
    size: "A4",
    bufferPages: true,
    info: {
      Title: data.title,
      Author: "Aptely QA",
      Subject: "QA Smoke Report",
    },
  });
  const stream = fs.createWriteStream(pdfPath);
  doc.pipe(stream);

  const state = { y: MARGIN };

  drawHeader(doc, state, data);
  drawMetaCards(doc, state, data.meta);
  drawChecklist(doc, state, data.checklist);
  drawBugs(doc, state, data.bugs, data.bugsEmptyNote);
  drawConclusion(doc, state, data.conclusion);

  finalizeFooters(doc);
  doc.end();

  await new Promise((res, rej) => {
    stream.on("finish", res);
    stream.on("error", rej);
  });

  console.log(
    `✓ ${path.basename(pdfPath)}  (${(fs.statSync(pdfPath).size / 1024).toFixed(1)} KB)  — ` +
      `${data.checklist.length} pages · ${data.bugs.length} bugs · ` +
      `${data.conclusion.found}/${data.conclusion.fixed}/${data.conclusion.open}`
  );
}

async function run() {
  console.log("Aptely QA PDF generator\n");
  for (const file of FILES) {
    await renderPdf(file);
  }
  console.log("\nDone. Regenerate with: node Documents/qa/generate-pdfs.cjs");
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
