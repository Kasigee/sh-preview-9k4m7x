// Genesis Blood Intelligence — 100% Local In-Browser PDF Pathology Interpreter
// Uses self-hosted PDF.js (v2/app/vendor/pdfjs/) lazily when a PDF is selected.
// Reconstructs coordinate-aligned AU/US pathology tables (Laverty/Healius, NSW Health,
// Vively, DHM, ACL, My Health Record) without uploading a single byte off-device.

import { parseLabInputText, extractCollectionDate } from "./blood_engine.js?v=2.4.0";

const MAX_PDF_PAGES = 40;
let pdfjsPromise = null;

async function loadPdfJs() {
  if (!pdfjsPromise) {
    const modUrl = new URL("../../vendor/pdfjs/pdf.min.mjs", import.meta.url).href;
    const workerUrl = new URL("../../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
    pdfjsPromise = import(modUrl).then((lib) => {
      if (lib.GlobalWorkerOptions) {
        lib.GlobalWorkerOptions.workerSrc = workerUrl;
      }
      return lib;
    });
  }
  return pdfjsPromise;
}

/**
 * Extract positioned text items from a PDF File, ArrayBuffer, or Uint8Array.
 * Returns normalized top-down coordinates `{ text, x, y, width, height }` per page.
 */
export async function extractPdfPages(fileOrBytes, { maxPages = MAX_PDF_PAGES } = {}) {
  const bytes =
    fileOrBytes instanceof Uint8Array
      ? fileOrBytes
      : fileOrBytes instanceof ArrayBuffer
        ? new Uint8Array(fileOrBytes)
        : new Uint8Array(await fileOrBytes.arrayBuffer());

  const pdfjs = await loadPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: bytes,
    useSystemFonts: true,
    isEvalSupported: false,
    disableFontFace: true,
  });
  const doc = await loadingTask.promise;
  const pageCount = doc.numPages || 0;
  const limit = Math.min(pageCount, Math.max(1, maxPages));
  const pages = [];
  let totalTextChars = 0;

  try {
    for (let i = 1; i <= limit; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: 1.0 });
      const content = await page.getTextContent();
      const items = [];
      for (const it of content.items || []) {
        const raw = typeof it.str === "string" ? it.str : "";
        const text = raw.replace(/\u00A0/g, " ").trim();
        if (!text) continue;
        const tr = Array.isArray(it.transform) ? it.transform : [1, 0, 0, 1, 0, 0];
        const x = Number(tr[4]) || 0;
        const y = viewport.height - (Number(tr[5]) || 0);
        const width = Math.max(0, Number(it.width) || 0);
        const height = Math.max(1, Number(it.height) || Math.abs(Number(tr[3])) || 9);
        items.push({ text, x, y, width, height });
        totalTextChars += text.length;
      }
      pages.push({ pageNumber: i, width: viewport.width, height: viewport.height, items });
    }
  } finally {
    try {
      await doc.destroy();
    } catch (_) {
      /* ignore cleanup errors */
    }
  }

  return { pages, pageCount, totalTextChars };
}

// ─── Coordinate-Aware Row & Column Reconstruction (Pure JS, Unit-Testable) ──

const VALUE_TOKEN_RE = /^(?:[<>]=?\s*)?[-−–—]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/;
const FLAG_TOKEN_RE = /^(?:\([HLhl*]+\)|[HL]|C\d+|O\d+|\*)$/;
// Before finding a value cell, only skip parenthesised ref ranges "(< 3)" / "(130-180)" or
// explicit hyphenated ranges "130-180" so unparenthesised censored results like "<5" or ">90"
// are recognised as patient values first.
const PRE_VAL_REF_RE = /^(?:\(\s*(?:[<>]=?\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?)\s*\)|\(\s*\d+(?:\.\d+)?\s*[-–—]|\(\s*[<>]=?|\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?)$/;
const REF_RANGE_RE = /^(?:\(?\s*(?:[<>]=?\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?)\s*\)?|\(\s*\d+(?:\.\d+)?\s*[-–—]|\(\s*[<>]=?)$/;
const UNIT_LIKE_RE = /^(?:mmol\/l|mmol\/|umol\/l|µmol\/l|μmol\/l|nmol\/l|pmol\/l|g\/l|g\/dl|ug\/l|µg\/l|μg\/l|mcg\/l|mg\/l|mg\/dl|ng\/l|ng\/ml|pg\/ml|pg|u\/l|iu\/l|miu\/l|mu\/l|uiu\/ml|fl|%|x?10[\^*e]?9\/l|x?10[\^*e]?9\/?|x?10[\^*e]?12\/l|x?10[\^*e]?12\/?|\/l|ml\/min(?:\/1\.73(?:m2|m\^2|sqm)?)?|mmol\/mol|k\/ul)$/i;
const DATE_CELL_RE = /^(?:\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}[\s\-]+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s\-]+\d{2,4})$/i;

function isNonResultCommentaryLine(text) {
  const s = String(text || "").trim();
  if (!s) return true;
  // Pipe-delimited target / risk tertile tables (e.g. | TOTAL CHOLESTEROL | <4.0 |)
  if (s.startsWith("|") || (s.match(/\|/g) || []).length >= 2) return true;
  // Sex-specific reference threshold commentary (e.g. Male =<19 ng/L, Female =<11 ng/L)
  if (/^(?:male|female|men|women)\s*(?:=<|<=|>=|<|>|=)/i.test(s)) return true;
  // Narrative interpretation, notes, and clinical commentary
  if (
    /\b(?:clinical\s+notes?|please\s+note|recommend|tertiles?|cut[- ]?off|myocardial\s+injury|should\s+prompt|suggests\s+moderate|calculated\s+by|interpreted\s+with|at[- ]risk\s+patients|difficult\s+to\s+interpret|likely\s+to\s+indicate|normal\s+insulin\s+sensitivity|mild\s+insulin\s+resistance|nvdpa\s+target|99th\s+percentile|inquiries:|pathologist|reporting\s+physician|comment\b)/i.test(
      s
    )
  ) {
    return true;
  }
  // Long English sentences with 7+ alphabetic words are prose, not biomarker table rows
  const alphaWords = (s.match(/\b[A-Za-z]{3,}\b/g) || []).length;
  if (alphaWords >= 7 && !/\b(?:collected|collection\s*date|date\s*collected)\b/i.test(s)) {
    return true;
  }
  return false;
}

function detectLabSource(allText) {
  const checks = [
    ["Vively / Laverty Pathology", /vively/i],
    ["Laverty Pathology", /laverty\s+pathology|laverty|healius/i],
    ["NSW Health Pathology", /nsw\s+health\s+pathology|armidale\s+hospital\s+pathology|sydpath|healthscope/i],
    ["Douglass Hanly Moir", /douglass\s+hanly\s+moir|\bdhm\b/i],
    ["Australian Clinical Labs", /australian\s+clinical\s+labs|clinical\s+labs/i],
    ["Sullivan Nicolaides", /sullivan\s+nicolaides/i],
    ["4Cyte Pathology", /4cyte/i],
    ["QML / Dorevitch", /\bqml\b|dorevitch/i],
    ["My Health Record", /my\s+health\s+record/i],
  ];
  for (const [label, re] of checks) {
    if (re.test(allText)) return label;
  }
  return "PDF report";
}

function detectNonBloodHint(allText) {
  if (/\b(?:electrocardiogram\s+report|beatbox|12[- ]lead\s+ecg|sinus\s+rhythm|qtc\s+interval)\b/i.test(allText)) {
    return "This PDF looks like an ECG / cardiac tracing report rather than a blood pathology panel.";
  }
  if (/\b(?:i-med\s+radiology|radiology\s+report|ultrasound|echocardiogra|ct\s+scan|mri\s+of|x-ray\s+report|nuclear\s+medicine|imaging\s+report)\b/i.test(allText)) {
    return "This PDF looks like a radiology or imaging report rather than a blood pathology panel.";
  }
  return "";
}

function groupPageItemsIntoRows(items, yTol = 3.6) {
  if (!Array.isArray(items) || !items.length) return [];
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];
  for (const it of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(it.y - last.y) <= yTol) {
      last.items.push(it);
      // Keep running mean Y so slight 0.3pt baseline jitter stays anchored
      last.y = (last.y * (last.items.length - 1) + it.y) / last.items.length;
    } else {
      rows.push({ y: it.y, items: [it] });
    }
  }
  for (const r of rows) {
    r.items.sort((a, b) => a.x - b.x);
  }
  return rows;
}

function rowToCells(rowItems, colGap = 5.5) {
  const cells = [];
  for (const it of rowItems) {
    const prev = cells[cells.length - 1];
    if (prev) {
      const gap = it.x - prev.xEnd;
      if (gap < colGap) {
        const sep = gap > 1.2 || (/[A-Za-z0-9)\]]$/.test(prev.text) && /^[A-Za-z0-9(\[]/.test(it.text)) ? " " : "";
        prev.text = `${prev.text}${sep}${it.text}`.replace(/\s+/g, " ").trim();
        prev.xEnd = Math.max(prev.xEnd, it.x + (it.width || it.text.length * 4.5));
        continue;
      }
    }
    cells.push({
      x: it.x,
      xEnd: it.x + (it.width || it.text.length * 4.5),
      text: it.text.trim(),
    });
  }
  return cells;
}

function repairWrappedCells(cellRows) {
  // Merge wrapped unit continuations like ["mmol/"] + next row at same x ["L"],
  // or split unit tokens within a row like ["x10^9", "/L"] -> ["x10^9/L"].
  for (let i = 0; i < cellRows.length; i++) {
    const row = cellRows[i];
    // Inline split unit merge: "x10^9" + "/L" or "10*9" + "/L" or "(<" + "3)"
    const merged = [];
    for (let j = 0; j < row.length; j++) {
      const c = { ...row[j] };
      const nxt = row[j + 1];
      if (nxt && /^(?:x?10[\^*]?(?:9|12))$/i.test(c.text) && /^\/l(?:\s+|$)/i.test(nxt.text)) {
        const rest = nxt.text.replace(/^\/l\s*/i, "").trim();
        c.text = `${c.text}/L`;
        if (!rest) {
          c.xEnd = nxt.xEnd;
          j++;
        } else {
          row[j + 1] = { ...nxt, text: rest };
        }
      } else if (nxt && /^\([<>]=?$/.test(c.text) && /^\d+(?:\.\d+)?\)$/.test(nxt.text)) {
        c.text = `${c.text} ${nxt.text}`;
        c.xEnd = nxt.xEnd;
        j++;
      } else if (nxt && /^[<>]=?$/.test(c.text) && /^\d+(?:\.\d+)?$/.test(nxt.text) && nxt.x - c.xEnd < 14) {
        c.text = `${c.text}${nxt.text}`;
        c.xEnd = nxt.xEnd;
        j++;
      }
      merged.push(c);
    }
    cellRows[i] = merged;

    // Cross-row wrapped unit merge: e.g. "mmol/" or "x10*9/" + "L", or "mL/min/1.7" + "3m2"
    if (i + 1 < cellRows.length) {
      const nextRow = cellRows[i + 1];
      for (const c of cellRows[i]) {
        if (/(?:mmol|umol|nmol|pmol|x?10[\^*]?(?:9|12))\/$/i.test(c.text)) {
          const cont = nextRow.find((nc) => Math.abs(nc.x - c.x) < 16 && /^l$/i.test(nc.text));
          if (cont) {
            c.text = `${c.text}L`;
            cont._consumed = true;
          } else {
            // Even without next-line L, normalize trailing slash on known AU SI units
            c.text = `${c.text}L`;
          }
        } else if (/ml\/min\/1\.7$/i.test(c.text)) {
          const cont = nextRow.find((nc) => Math.abs(nc.x - c.x) < 20 && /^3(?:m2|m²|sqm)?$/i.test(nc.text));
          if (cont) {
            c.text = `${c.text}${cont.text}`;
            cont._consumed = true;
          } else {
            c.text = "mL/min/1.73m2";
          }
        }
      }
      cellRows[i + 1] = nextRow.filter((nc) => !nc._consumed);
    }
  }
  return cellRows.filter((r) => r.length > 0);
}

function splitSideBySideRow(cells) {
  // Laverty FBC puts two biomarkers on one row:
  // [Hb, 148, g/L, (130-180),  WBC, 6.1, x10^9/L, (4.0-11.0)]
  // Split right after a reference range cell when followed by a fresh alphabetic marker cell + numeric cell.
  for (let i = 1; i < cells.length - 1; i++) {
    if (REF_RANGE_RE.test(cells[i].text)) {
      const rest = cells.slice(i + 1);
      const hasAlphaLead = /^[A-Za-z][A-Za-z0-9\s\-()/]{1,}$/.test(rest[0]?.text || "") && !FLAG_TOKEN_RE.test(rest[0].text) && !DATE_CELL_RE.test(rest[0].text) && !UNIT_LIKE_RE.test(rest[0].text);
      const hasNumAfter = rest.slice(1).some((c) => VALUE_TOKEN_RE.test(c.text));
      if (hasAlphaLead && hasNumAfter) {
        return [cells.slice(0, i + 1), ...splitSideBySideRow(rest)];
      }
    }
  }
  return [cells];
}

function normalizeTableRow(cells) {
  const joined = cells.map((c) => c.text).join(" ").replace(/\s+/g, " ").trim();
  if (!joined) return "";
  if (isNonResultCommentaryLine(joined)) return "";

  // Preserve collection / header date lines verbatim for extractCollectionDate()
  if (/\b(?:collected|collect(?:ion)?\s*date|date\s*collected|sample\s*date|specimen\s*date|draw\s*date)\b/i.test(joined)) {
    return joined;
  }

  // Handle single-string rows where tight font spacing kept columns merged, e.g.:
  // "Troponin I <10 <16 ng/L" or "Platelet count 145 (L) 150-400 10*9/L"
  const inlineTable = joined.match(
    /^([A-Za-z][A-Za-z0-9\s\-()/.,]{1,50}?)\s+([<>]=?\s*\d+(?:\.\d+)?)\s+(?:(?:\([HLhl*]+\)|[HL]|C\d+)\s+)?(?:\(?\s*(?:[<>]=?\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?)\s*\)?)\s+([a-zA-Zµμ%/^0-9.*-]+(?:\/[a-zA-Z0-9.^2-]+)*)$/
  );
  if (inlineTable && UNIT_LIKE_RE.test(inlineTable[3])) {
    return `${inlineTable[1].trim()}  ${inlineTable[2].replace(/\s+/g, "")}  ${inlineTable[3]}`;
  }

  if (cells.length < 2) return joined;

  // Classify each cell in the row to handle ALL 3 AU lab column orders cleanly:
  //   1. Standard Laverty/Vively: [Name] [Value] [Unit] [(Ref)] [Flag/Date]
  //   2. NSW Health 4-col:        [Name] [Value] [(H)/(L)/C1] [RefRange] [Unit]
  //   3. Laverty inline-ref:      [Name] [(< 3)] [Unit] [Value]
  const nameParts = [];
  let valText = "";
  let unitText = "";

  // Find first value cell (ignoring parenthesised ref ranges like "(< 3)" or "(130-180)",
  // hyphenated ranges "130-180", and dates, while keeping unparenthesised censored results like "<5" or ">90")
  let valIdx = -1;
  for (let i = 1; i < cells.length; i++) {
    const t = cells[i].text.trim();
    if (DATE_CELL_RE.test(t) || PRE_VAL_REF_RE.test(t) || FLAG_TOKEN_RE.test(t) || UNIT_LIKE_RE.test(t)) continue;
    if (VALUE_TOKEN_RE.test(t)) {
      valIdx = i;
      valText = t;
      break;
    }
    // Check merged "148 (L)" or ">90 C1"
    const mergedVal = t.match(/^([<>]=?\s*\d+(?:\.\d+)?)\s+(?:\([HLhl*]+\)|[HL]|C\d+)$/);
    if (mergedVal) {
      valIdx = i;
      valText = mergedVal[1].replace(/\s+/g, "");
      break;
    }
  }

  if (valIdx === -1) return joined;

  // Name parts: everything before valIdx that is NOT a ref range, unit, flag, or date
  for (let i = 0; i < valIdx; i++) {
    const t = cells[i].text.trim();
    if (REF_RANGE_RE.test(t) || FLAG_TOKEN_RE.test(t) || DATE_CELL_RE.test(t)) continue;
    if (UNIT_LIKE_RE.test(t)) {
      if (!unitText) unitText = t;
      continue;
    }
    nameParts.push(t);
  }

  // Unit search after valIdx (skipping intervening flags & reference range columns like NSW Health x490 -> x523!)
  if (!unitText) {
    for (let i = valIdx + 1; i < cells.length; i++) {
      const t = cells[i].text.trim();
      if (DATE_CELL_RE.test(t) || FLAG_TOKEN_RE.test(t) || REF_RANGE_RE.test(t)) continue;
      if (UNIT_LIKE_RE.test(t)) {
        unitText = t;
        break;
      }
      // Handle ref range + unit merged in one cell (e.g. "130-180 g/L", "<16 ng/L", ">90 mL/min/1.73", "150-400 10*9/L")
      const refUnit = t.match(/^(?:\(?\s*(?:[<>]=?\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*[-–—]\s*\d+(?:\.\d+)?)\s*\)?)\s+([^\s]+)$/);
      if (refUnit && UNIT_LIKE_RE.test(refUnit[1])) {
        unitText = refUnit[1];
        break;
      }
      // Handle e.g. "mL/min/1.73sqM" or "10*9/L" even with minor suffix
      const uMatch = t.match(/^(mL\/min\/1\.73(?:sqM|m2|m\^2)?|x?10[\^*]?(?:9|12)\/L|[a-zA-Zµμ]+\/[a-zA-Z0-9.^]+|%)$/i);
      if (uMatch) {
        unitText = uMatch[1];
        break;
      }
    }
  }

  const name = nameParts.join(" ").trim();
  if (!name) return joined;
  return [name, valText, unitText].filter(Boolean).join("  ");
}

/**
 * Reconstruct clean pathology lines from extracted PDF pages.
 * Exported as a pure function so unit tests can exercise synthetic PDF coordinate fixtures directly.
 */
export function reconstructPdfLines(pages = []) {
  const outLines = [];
  const rawAll = [];
  for (const page of pages) {
    const rows = groupPageItemsIntoRows(page.items || []);
    let cellRows = rows.map((r) => rowToCells(r.items));
    cellRows = repairWrappedCells(cellRows);
    for (const cells of cellRows) {
      rawAll.push(cells.map((c) => c.text).join(" "));
      for (const subCells of splitSideBySideRow(cells)) {
        const norm = normalizeTableRow(subCells);
        if (norm) outLines.push(norm);
      }
    }
  }
  return {
    lines: outLines,
    structuredText: outLines.join("\n"),
    rawText: rawAll.join("\n"),
  };
}

function extractPdfDate(rawText, structuredText) {
  // 1. Standard labelled collection date extractor (handles DD/MM/YYYY, DD/MM/YY, DD-MMM-YY, ISO, ignores DOB)
  const d1 = extractCollectionDate(structuredText) || extractCollectionDate(rawText);
  if (d1) return d1;

  // 2. NSW Health Pathology header puts a standalone collection timestamp like "12-Aug-26 3:14 PM"
  // near the top of page 1 (above "Ref. Interval & Units") without the word "Collected" on that exact line.
  const headLines = rawText.split("\n").slice(0, 35);
  const dobRe = /\b(?:dob|d\.o\.b|date\s*of\s*birth|born|birth)\b/i;
  for (const ln of headLines) {
    if (dobRe.test(ln)) continue;
    const m = ln.match(/\b(\d{1,2})-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)-(\d{2}|\d{4})\b/i);
    if (m) {
      const synthetic = `Collected: ${m[0]}`;
      const hit = extractCollectionDate(synthetic);
      if (hit) return hit;
    }
  }
  return "";
}

function hitRank(d) {
  // Prefer explicit non-converted SI matches > explicit converted matches > unit-inferred matches.
  if (d.confidence === "exact" && !d.converted) return 5;
  if (d.confidence === "alias" && !d.converted) return 4;
  if (d.confidence === "exact" && d.converted) return 3;
  if (d.confidence === "alias" && d.converted) return 2;
  return 1;
}

/**
 * Parse extracted PDF pages into canonical SI biomarker values, reusing blood_engine.js safety rules
 * and deduplicating multi-page summary/detail repeats cleanly.
 */
export function parsePdfLabDocument(pages, knowledge, { pageCount = pages.length, totalTextChars = null } = {}) {
  const chars =
    totalTextChars !== null
      ? totalTextChars
      : pages.reduce((acc, p) => acc + (p.items || []).reduce((s, it) => s + String(it.text || "").length, 0), 0);

  const isLikelyScanned = pageCount > 0 && chars < 20;
  if (isLikelyScanned) {
    return {
      values: {},
      qualifiers: {},
      detected: [],
      unrecognized: [],
      unrecognizedDetailed: [],
      drawDate: "",
      pageCount,
      totalTextChars: chars,
      isLikelyScanned: true,
      nonBloodHint: "",
      labSource: "PDF report",
      duplicateCount: 0,
      rawStructuredText: "",
    };
  }

  const { structuredText, rawText } = reconstructPdfLines(pages);
  const labSource = detectLabSource(rawText);
  const drawDate = extractPdfDate(rawText, structuredText);
  const parsed = parseLabInputText(structuredText, knowledge);

  // Deduplicate repeated markers across multi-page reports (e.g. Vively summary + Laverty text report)
  const bestByCode = new Map();
  let duplicateCount = 0;
  for (const hit of parsed.detected) {
    const prev = bestByCode.get(hit.code);
    if (!prev) {
      bestByCode.set(hit.code, hit);
    } else {
      duplicateCount += 1;
      if (hitRank(hit) > hitRank(prev)) {
        bestByCode.set(hit.code, hit);
      }
    }
  }

  const dedupDetected = [...bestByCode.values()];
  const dedupValues = {};
  const dedupQualifiers = {};
  for (const d of dedupDetected) {
    dedupValues[d.code] = d.canonicalValue;
    if (d.qualifier) dedupQualifiers[d.code] = d.qualifier;
  }

  const nonBloodHint = dedupDetected.length === 0 ? detectNonBloodHint(rawText) : "";

  // On full multi-page PDF reports, address/patient lines ("unknown") and section headings
  // ("missing_value") are expected noise, not broken readings. Keep only genuine rejected
  // numeric warnings (invalid_value, unsupported_unit, censored_limit) for markers not already
  // cleanly parsed from the report.
  const detectedNames = dedupDetected.map((d) => String(d.name || "").toLowerCase()).filter(Boolean);
  const pdfWarnings = (parsed.unrecognizedDetailed || []).filter((u) => {
    if (u.kind !== "invalid_value" && u.kind !== "unsupported_unit" && u.kind !== "censored_limit") {
      return false;
    }
    const hintLow = String(u.hint || "").toLowerCase();
    // Skip duplicate warning if that exact marker was cleanly parsed from another table in the PDF
    if (detectedNames.some((nm) => nm.length >= 4 && hintLow.includes(nm))) {
      return false;
    }
    return true;
  });

  return {
    values: dedupValues,
    qualifiers: dedupQualifiers,
    detected: dedupDetected,
    unrecognized: pdfWarnings.map((u) => u.line),
    unrecognizedDetailed: pdfWarnings,
    drawDate,
    pageCount,
    totalTextChars: chars,
    isLikelyScanned: false,
    nonBloodHint,
    labSource,
    duplicateCount,
    rawStructuredText: structuredText,
  };
}

/**
 * Convenience end-to-end entry point for browser File objects or raw PDF byte arrays.
 */
export async function parseLabPdfFile(fileOrBytes, knowledge) {
  const { pages, pageCount, totalTextChars } = await extractPdfPages(fileOrBytes);
  return parsePdfLabDocument(pages, knowledge, { pageCount, totalTextChars });
}
