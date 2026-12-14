/**
 * Genesis Blood Intelligence — SVG graphics (pure functions, no DOM).
 * ===================================================================
 * Contract: ../DESIGN_SPEC.md §7. Every function returns a markup string.
 *  - No colours, no inline styles (except `--x` on HTML flag/ticks), no <text>/<circle>/<path>.
 *  - viewBox="0 0 100 H" + preserveAspectRatio="none": x is percent of range, y is CSS px,
 *    so only <rect> and vertical <line> elements are emitted.
 *
 * Exports:
 *  - computeSpectrumGeometry(band, value, opts)                   → bands, edges, marker x, prev x, labRef
 *  - renderSpectrumSVG(band, value, opts)                         → <svg class="spectrum …">
 *  - renderSpectrumScaleHTML(geometry, fmt)                       → <div class="spectrum-scale">
 *  - renderSpectrumFlagHTML(geometry, label)                      → <span class="spectrum-flag">
 *  - renderSpectrumLegendHTML(geometry)                           → <div class="spectrum-legend">
 *  - renderSpectrumRangeSummaryHTML(geom, displayBand, fmt, u, s) → <div class="spectrum-range-summary">
 *  - renderBalanceBarSVG(counts)                                  → <svg class="balance-bar">
 *  - renderSystemsConstellationSVG(balances, opts)                → the nine `.system-pill` cells of #systems-strip
 *  - statusToBandKind(status)
 */

const SIZES = {
  // Dedicated lanes prevent overlap between band/.spx-delta, marker halo, error whisker, and lab bracket.
  row: { cls: "spectrum", h: 24, bandY: 7, bandH: 6, markY1: 2, markY2: 16, errY: 20, errCap: 2 },
  lg: { cls: "spectrum spectrum-lg", h: 44, bandY: 12, bandH: 11, markY1: 4, markY2: 26, errY: 31, errCap: 2, refY: 39, refCap: 2 },
};

const KIND_SEVERITY = {
  crit_lo: "critical",
  attn_lo: "attention",
  watch_lo: "watch",
  opt: "optimal",
  watch_hi: "watch",
  attn_hi: "attention",
  crit_hi: "critical",
};

const STATUS_KIND = {
  critical_low: "crit_lo",
  low: "attn_lo",
  borderline_low: "watch_lo",
  optimal: "opt",
  borderline_high: "watch_hi",
  high: "attn_hi",
  critical_high: "crit_hi",
};

const SEVERITY_ORDER = ["optimal", "watch", "attention", "critical"];
const MIN_OUTER = 8; // outer bands at least 8 units wide
const MIN_INNER = 6; // inner bands at least 6 units wide
const MIN_TICK_GAP = 9;
const MIN_DELTA_BAR = 1.5;

const KIND_ZONE_ANCHOR = {
  opt: "Inside optimal range",
  watch_lo: "Below optimal, within standard lab range",
  watch_hi: "Above optimal, within standard lab range",
  attn_lo: "Below standard lab range — worth discussing with your GP",
  attn_hi: "Above standard lab range — worth discussing with your GP",
  crit_lo: "Critically below reference range — prompt medical review recommended",
  crit_hi: "Critically above reference range — prompt medical review recommended",
};

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const isNum = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const r2 = (v) => Math.round(v * 100) / 100;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function statusToBandKind(status) {
  return STATUS_KIND[status] || null;
}

/** Mirror of the engine's evaluateMarker thresholds, used only when no status is supplied. */
function classifyKind(v, b) {
  if (isNum(b.critical_low) && v <= b.critical_low) return "crit_lo";
  if (isNum(b.lab_min) && v < b.lab_min) return "attn_lo";
  if (isNum(b.optimal_min) && v < b.optimal_min) return "watch_lo";
  if (isNum(b.critical_high) && v >= b.critical_high) return "crit_hi";
  if (isNum(b.lab_max) && v > b.lab_max) return "attn_hi";
  if (isNum(b.optimal_max) && v > b.optimal_max) return "watch_hi";
  return "opt";
}

/** Map a numeric reading onto the piecewise-linear spectrum bands (clamped to 1.5..98.5). */
function valueToTrackX(v, bands, thresholds, status = null) {
  const kind = (status && STATUS_KIND[status]) || classifyKind(v, thresholds);
  let idx = bands.findIndex((b) => b.kind === kind);
  if (idx === -1) {
    // Zone not drawn (degenerate range): fall back to position.
    idx = bands.findIndex((b, i) => i === bands.length - 1 || v < bands[i + 1].from);
  }
  if (idx === -1) idx = bands.length - 1;
  const b = bands[idx];
  const t = b.to > b.from ? clamp((v - b.from) / (b.to - b.from), 0, 1) : 0.5;
  return { idx, x: r2(clamp(b.x + t * b.w, 1.5, 98.5)) };
}

/** Locate the exact x coordinate of a band threshold on the piecewise-linear track (0..100). */
function edgeXForValue(val, bands) {
  for (const b of bands) {
    if (Math.abs(b.from - val) <= 1e-9) return b.x;
  }
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    if (val <= b.to || i === bands.length - 1) {
      const t = b.to > b.from ? clamp((val - b.from) / (b.to - b.from), 0, 1) : 0;
      return r2(clamp(b.x + t * b.w, 0, 100));
    }
  }
  return 0;
}

/**
 * Pure geometry for a spectrum track. `band` and `value` must be in the same unit system
 * (pass the display band and display value so the scale ticks read in active units).
 * opts.status: engine status (`low`, `borderline_high`, …) — preferred source of the active band.
 * opts.previousValue / opts.previousStatus: optional baseline reading mapped on the same scale.
 */
export function computeSpectrumGeometry(band, value, opts = {}) {
  if (!band) return null;
  const n = (k) => (isNum(band[k]) ? Number(band[k]) : null);
  let optMin = n("optimal_min");
  let optMax = n("optimal_max");
  let labMin = n("lab_min");
  let labMax = n("lab_max");
  const critLo = n("critical_low");
  const critHi = n("critical_high");
  if (optMin === null) optMin = labMin;
  if (optMax === null) optMax = labMax;
  if (labMin === null) labMin = optMin;
  if (labMax === null) labMax = optMax;
  if (optMin === null || optMax === null) return null;

  // Segments in order; -Inf / +Inf are open ends. Blood analytes are non-negative: floor at 0.
  const NEG = -Infinity;
  const POS = Infinity;
  const raw = [
    ["crit_lo", NEG, critLo],
    ["attn_lo", critLo ?? NEG, labMin],
    ["watch_lo", labMin, optMin],
    ["opt", optMin, optMax],
    ["watch_hi", optMax, labMax],
    ["attn_hi", labMax, critHi ?? POS],
    ["crit_hi", critHi, POS],
  ];
  const segs = [];
  for (const [kind, from, to] of raw) {
    if (from === null || to === null) continue;
    if (to !== POS && to <= 0) continue; // entirely below the physical floor
    if (from !== NEG && to !== POS && to <= from) continue; // zero-width zone
    const f = from === NEG ? NEG : Math.max(from, 0);
    if (segs.length && segs[segs.length - 1].to !== POS && f !== NEG && f < segs[segs.length - 1].to) continue;
    segs.push({ kind, from: f, to });
  }
  if (!segs.length) return null;
  const edges = segs.slice(1).map((s) => s.from);

  // Displayed range. Open outer zones run to the marker's authored scale (or 25 % of the inner
  // span past the outermost edge), floored at 0.
  const sMin = n("scale_min");
  const sMax = n("scale_max");
  const firstEdge = edges.length ? edges[0] : optMin;
  const lastEdge = edges.length ? edges[edges.length - 1] : optMax;
  const inner = Math.max(lastEdge - firstEdge, Math.abs(lastEdge) * 0.25, 1e-6);
  const first = segs[0];
  const last = segs[segs.length - 1];
  if (first.from === NEG) first.from = Math.max(0, sMin !== null && sMin < firstEdge ? sMin : firstEdge - inner * 0.25);
  if (last.to === POS) last.to = sMax !== null && sMax > lastEdge ? sMax : lastEdge + inner * 0.25;
  // An open-ended top zone with no authored scale beyond it gets a "1000+" end label, not an invented number.
  const hiOpen = segs.length > 1 && !(sMax !== null && sMax > lastEdge) && last.kind.endsWith("_hi");
  if (!(last.to > first.from)) last.to = first.from + Math.max(1, Math.abs(first.from));
  const lo = first.from;
  const hi = last.to;

  // Piecewise-linear layout: each zone's width is its share of the authored scale window
  // [scale_min, scale_max], with outer zones at least 8 units and inner zones at least 6, so
  // thresholds far outside the usual range (e.g. critical ferritin) stay legible. Within a zone
  // the mapping is linear, and every tick sits exactly on its zone boundary.
  let cMin = sMin !== null ? Math.max(lo, sMin) : lo;
  let cMax = sMax !== null ? Math.min(hi, sMax) : hi;
  if (!(cMax > cMin)) {
    cMin = lo;
    cMax = hi;
  }
  const weights = segs.map((s) => Math.max(0, Math.min(s.to, cMax) - Math.max(s.from, cMin)));
  const mins = segs.map((_, i) => (i === 0 || i === segs.length - 1 ? MIN_OUTER : MIN_INNER));
  const widths = fitWidths(weights, mins);

  let cursor = 0;
  const bands = segs.map((s, i) => {
    const x = r2(cursor);
    const w = i === segs.length - 1 ? r2(100 - x) : r2(widths[i]);
    cursor = x + w;
    return { kind: s.kind, severity: KIND_SEVERITY[s.kind], from: s.from, to: s.to, x, w };
  });

  const thresholds = {
    critical_low: critLo,
    lab_min: labMin,
    optimal_min: optMin,
    optimal_max: optMax,
    lab_max: labMax,
    critical_high: critHi,
  };

  let activeIndex = -1;
  let markerX = null;
  const hasValue = isNum(value);
  if (hasValue) {
    const mapped = valueToTrackX(Number(value), bands, thresholds, opts.status || null);
    activeIndex = mapped.idx;
    markerX = mapped.x;
  }

  let prevActiveIndex = -1;
  let prevX = null;
  const hasPrevious = isNum(opts.previousValue);
  if (hasPrevious) {
    const mappedPrev = valueToTrackX(Number(opts.previousValue), bands, thresholds, opts.previousStatus || null);
    prevActiveIndex = mappedPrev.idx;
    prevX = mappedPrev.x;
  }

  // Optional single-reading biological/analytical uncertainty whisker (errorLow..errorHigh).
  let hasError = false;
  let errLowX = null;
  let errHighX = null;
  const rawErrLow = isNum(opts.errorLow)
    ? Math.max(0, Number(opts.errorLow))
    : hasValue && isNum(opts.errorHalfWidth) && Number(opts.errorHalfWidth) > 0
      ? Math.max(0, Number(value) - Number(opts.errorHalfWidth))
      : null;
  const rawErrHigh = isNum(opts.errorHigh)
    ? Number(opts.errorHigh)
    : hasValue && isNum(opts.errorHalfWidth) && Number(opts.errorHalfWidth) > 0
      ? Number(value) + Number(opts.errorHalfWidth)
      : null;
  if (hasValue && rawErrLow !== null && rawErrHigh !== null && rawErrHigh > rawErrLow) {
    const exLo = r2(clamp(edgeXForValue(rawErrLow, bands), 1.5, 98.5));
    const exHi = r2(clamp(edgeXForValue(rawErrHigh, bands), 1.5, 98.5));
    if (exHi - exLo >= 1.2) {
      hasError = true;
      errLowX = exLo;
      errHighX = exHi;
    }
  }

  // Standard lab reference bracket geometry (used in size: "lg" to anchor lab bounds visually).
  const hasMinEdge = labMin !== null && labMin > lo + 1e-9 && labMin < hi - 1e-9;
  const hasMaxEdge = labMax !== null && labMax < hi - 1e-9 && labMax > lo + 1e-9;
  const labMinX = hasMinEdge ? edgeXForValue(labMin, bands) : 0;
  const labMaxX = hasMaxEdge ? edgeXForValue(labMax, bands) : 100;
  const labRef = {
    minVal: labMin,
    maxVal: labMax,
    minX: labMinX,
    maxX: labMaxX,
    hasMinEdge,
    hasMaxEdge,
    hasBracket: (hasMinEdge || hasMaxEdge) && labMaxX > labMinX,
  };

  return {
    lo,
    hi,
    hiOpen,
    bands,
    edges: bands.slice(1).map((b) => ({ value: b.from, x: b.x })),
    activeIndex,
    activeSeverity: activeIndex >= 0 ? bands[activeIndex].severity : "unknown",
    markerX,
    hasValue,
    hasPrevious,
    prevX,
    prevActiveIndex,
    prevSeverity: prevActiveIndex >= 0 ? bands[prevActiveIndex].severity : null,
    hasError,
    errLowX,
    errHighX,
    labRef,
  };
}

/** Distribute 100 units proportionally to weights while honouring per-zone minimum widths. */
function fitWidths(weights, mins) {
  const n = weights.length;
  const fixed = new Array(n).fill(false);
  const widths = new Array(n).fill(0);
  for (let iter = 0; iter <= n; iter++) {
    let freeW = 0;
    let freeCount = 0;
    let room = 100;
    for (let i = 0; i < n; i++) {
      if (fixed[i]) room -= mins[i];
      else {
        freeW += weights[i];
        freeCount++;
      }
    }
    for (let i = 0; i < n; i++) {
      if (fixed[i]) widths[i] = mins[i];
      else widths[i] = freeW > 0 ? (room * weights[i]) / freeW : room / Math.max(1, freeCount);
    }
    let changed = false;
    for (let i = 0; i < n; i++) {
      if (!fixed[i] && widths[i] < mins[i]) {
        fixed[i] = true;
        changed = true;
      }
    }
    if (!changed || freeCount === 0) break;
  }
  return widths;
}

/** Spectrum SVG. opts.size: "row" (default, 24 px) or "lg" (drawer, 44 px). */
export function renderSpectrumSVG(band, value, opts = {}) {
  const isLg = opts.size === "lg";
  const sz = SIZES[isLg ? "lg" : "row"];
  const wantsErr = isNum(opts.errorLow) || isNum(opts.errorHigh) || isNum(opts.errorHalfWidth);
  const geom =
    opts.geometry &&
    (!isNum(opts.previousValue) || opts.geometry.hasPrevious) &&
    (!wantsErr || opts.geometry.hasError)
      ? opts.geometry
      : computeSpectrumGeometry(band, value, opts);
  const open = `<svg class="${sz.cls}" viewBox="0 0 100 ${sz.h}" preserveAspectRatio="none" aria-hidden="true" focusable="false">`;
  const track = `<rect class="spx-track" x="0" y="${sz.bandY}" width="100" height="${sz.bandH}"/>`;
  if (!geom) return `${open}${track}</svg>`;
  const parts = [open, track];
  geom.bands.forEach((b, i) => {
    const cls = i === geom.activeIndex ? "spx-band is-active" : "spx-band";
    parts.push(`<rect class="${cls}" data-band="${b.severity}" x="${b.x}" y="${sz.bandY}" width="${b.w}" height="${sz.bandH}"/>`);
  });
  for (const e of geom.edges) {
    parts.push(`<line class="spx-gap" x1="${e.x}" x2="${e.x}" y1="${sz.bandY}" y2="${sz.bandY + sz.bandH}"/>`);
  }
  if (isLg && geom.labRef && geom.labRef.hasBracket) {
    const { minX, maxX, hasMinEdge, hasMaxEdge } = geom.labRef;
    const ry = sz.refY;
    const rc = sz.refCap;
    parts.push(`<line class="spx-ref" x1="${minX}" x2="${maxX}" y1="${ry}" y2="${ry}"/>`);
    if (hasMinEdge) {
      parts.push(`<line class="spx-ref spx-ref-tick" x1="${minX}" x2="${minX}" y1="${ry - rc}" y2="${ry + rc}"/>`);
    }
    if (hasMaxEdge) {
      parts.push(`<line class="spx-ref spx-ref-tick" x1="${maxX}" x2="${maxX}" y1="${ry - rc}" y2="${ry + rc}"/>`);
    }
  }
  if (geom.hasPrevious && geom.prevX !== null) {
    const px = geom.prevX;
    if (geom.hasValue && geom.markerX !== null && Math.abs(geom.markerX - px) >= MIN_DELTA_BAR) {
      const dx = r2(Math.min(px, geom.markerX));
      const dw = r2(Math.abs(geom.markerX - px));
      const dy = r2(sz.bandY + sz.bandH / 2 - 1);
      parts.push(`<rect class="spx-delta" x="${dx}" y="${dy}" width="${dw}" height="2"/>`);
    }
    const py1 = sz.markY1 + 2;
    const py2 = sz.markY2 - 2;
    parts.push(`<line class="spx-prev-halo" x1="${px}" x2="${px}" y1="${py1}" y2="${py2}"/>`);
    parts.push(`<line class="spx-prev" x1="${px}" x2="${px}" y1="${py1}" y2="${py2}"/>`);
  }
  if (geom.hasError && geom.errLowX !== null && geom.errHighX !== null) {
    const ey = sz.errY;
    const ec = sz.errCap;
    parts.push(`<line class="spx-err" x1="${geom.errLowX}" x2="${geom.errHighX}" y1="${ey}" y2="${ey}"/>`);
    parts.push(`<line class="spx-err spx-err-cap" x1="${geom.errLowX}" x2="${geom.errLowX}" y1="${r2(ey - ec)}" y2="${r2(ey + ec)}"/>`);
    parts.push(`<line class="spx-err spx-err-cap" x1="${geom.errHighX}" x2="${geom.errHighX}" y1="${r2(ey - ec)}" y2="${r2(ey + ec)}"/>`);
  }
  if (geom.hasValue && geom.markerX !== null) {
    const x = geom.markerX;
    parts.push(`<line class="spx-marker-halo" x1="${x}" x2="${x}" y1="${sz.markY1}" y2="${sz.markY2}"/>`);
    parts.push(`<line class="spx-marker" x1="${x}" x2="${x}" y1="${sz.markY1}" y2="${sz.markY2}"/>`);
  }
  parts.push("</svg>");
  return parts.join("");
}

/**
 * HTML scale under the drawer spectrum: start tick, one per band boundary, end tick.
 * fmt(number) → string in active units. Ticks closer than 9 units to a neighbour are dropped.
 */
export function renderSpectrumScaleHTML(geom, fmt = (v) => String(v)) {
  if (!geom) return `<div class="spectrum-scale"></div>`;
  const kept = [];
  let last = 0;
  for (const e of geom.edges) {
    if (e.x - last >= MIN_TICK_GAP && 100 - e.x >= MIN_TICK_GAP) {
      kept.push(e);
      last = e.x;
    }
  }
  const endLabel = geom.hiOpen && geom.edges.length ? `${fmt(geom.edges[geom.edges.length - 1].value)}+` : fmt(geom.hi);
  const tick = (cls, x, label) => `<span${cls ? ` class="${cls}"` : ""} style="--x:${r2(x)}">${escapeHtml(label)}</span>`;
  const out = [tick("is-start", 0, fmt(geom.lo)), ...kept.map((e) => tick("", e.x, fmt(e.value))), tick("is-end", 100, endLabel)];
  return `<div class="spectrum-scale">${out.join("")}</div>`;
}

/** Value flag above the drawer marker; --x clamped to 6..94. */
export function renderSpectrumFlagHTML(geom, label) {
  if (!geom || !geom.hasValue) return "";
  const x = r2(clamp(geom.markerX, 6, 94));
  return `<span class="spectrum-flag" style="--x:${x}">${escapeHtml(label)}</span>`;
}

/** Legend listing the zone types drawn on this spectrum (plus optional variation/baseline keys). */
export function renderSpectrumLegendHTML(geom, opts = {}) {
  if (!geom) return "";
  const present = new Set(geom.bands.map((b) => b.severity));
  const label = { optimal: "Optimal", watch: "Watch", attention: "Attention", critical: "Critical" };
  const items = SEVERITY_ORDER.filter((s) => present.has(s)).map(
    (s) => `<span class="legend-item" data-band="${s}">${label[s]}</span>`
  );
  if (opts.showError !== false && geom.hasError) {
    items.push(`<span class="legend-item legend-item-err">Estimated variation</span>`);
  }
  if (opts.showPrevious !== false && geom.hasPrevious) {
    items.push(`<span class="legend-item legend-item-prev">Baseline</span>`);
  }
  return `<div class="spectrum-legend">${items.join("")}</div>`;
}

/**
 * Proportional change-breakdown bar (`improved / still critical / shifted for review / in-range / within error`).
 * Pure <rect>/<line> SVG, zero inline colour literals.
 */
export function renderChangeBreakdownBarSVG(breakdown = {}) {
  const segs = [
    ["improved", Math.max(0, Number(breakdown.improvedCount) || 0)],
    ["critical", Math.max(0, Number(breakdown.stillCriticalCount) || 0)],
    ["attention", Math.max(0, Number(breakdown.shiftedWorseCount) || 0)],
    ["in_range", Math.max(0, Number(breakdown.inRangeShiftCount) || 0)],
    ["within_error", Math.max(0, Number(breakdown.withinErrorCount) || 0)],
  ].filter(([, v]) => v > 0);
  const total = segs.reduce((acc, [, v]) => acc + v, 0);
  const parts = [
    `<svg class="change-bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true" focusable="false">`,
    `<rect class="bal-track" x="0" y="0" width="100" height="6"/>`,
  ];
  if (total > 0) {
    let x = 0;
    segs.forEach(([kind, val], i) => {
      const isLast = i === segs.length - 1;
      const w = isLast ? r2(100 - x) : r2((val / total) * 100);
      if (i > 0) parts.push(`<line class="spx-gap" x1="${r2(x)}" x2="${r2(x)}" y1="0" y2="6"/>`);
      parts.push(`<rect class="chg-seg" data-chg="${kind}" x="${r2(x)}" y="0" width="${w}" height="6"/>`);
      x = r2(x + w);
    });
  }
  parts.push("</svg>");
  return parts.join("");
}

/**
 * Calm Zikmund-Fisher anchor strip beneath the zoomed spectrum: always spells out
 * the Optimal target, Standard lab range (when distinct), and a plain-English zone
 * anchor so tight thresholds dropped from the scale axis (e.g. hs-CRP 1.0) stay explicit.
 */
export function renderSpectrumRangeSummaryHTML(geom, displayBand, fmt = (v) => String(v), unit = "", status = null) {
  if (!displayBand && !geom) return "";
  const b = displayBand || {};
  const critLoNull = !isNum(b.critical_low);
  const critHiNull = !isNum(b.critical_high);
  const upperOpenBand =
    critHiNull && isNum(b.scale_max) && isNum(b.lab_max) && Number(b.lab_max) >= Number(b.scale_max) - 1e-9;

  const fmtBand = (minRaw, maxRaw) => {
    const lo = isNum(minRaw) ? Number(minRaw) : null;
    const hi = isNum(maxRaw) ? Number(maxRaw) : null;
    if ((lo === null || (critLoNull && lo <= 0)) && hi !== null) return `< ${fmt(hi)}`;
    if (lo !== null && (hi === null || upperOpenBand)) return `> ${fmt(lo)}`;
    if (lo !== null && hi !== null) return `${fmt(lo)}–${fmt(hi)}`;
    if (hi !== null) return `< ${fmt(hi)}`;
    if (lo !== null) return `> ${fmt(lo)}`;
    return "";
  };

  const unitSuffix = unit ? ` ${unit}` : "";
  const optText = fmtBand(b.optimal_min, b.optimal_max);
  const labText = fmtBand(b.lab_min, b.lab_max);
  const labDistinct = Boolean(labText && labText !== optText);

  const activeKind =
    statusToBandKind(status) ||
    (geom && geom.activeIndex >= 0 && geom.bands?.[geom.activeIndex]?.kind) ||
    null;
  const zoneText = activeKind ? KIND_ZONE_ANCHOR[activeKind] || "" : "";
  const zoneSeverity = activeKind ? KIND_SEVERITY[activeKind] || "unknown" : "unknown";

  const items = [];
  if (optText) {
    items.push(
      `<span class="range-anchor range-anchor-opt">` +
        `<span class="range-anchor-label">Optimal</span> ` +
        `<span class="range-anchor-val">${escapeHtml(optText + unitSuffix)}</span>` +
      `</span>`
    );
  }
  if (labDistinct) {
    items.push(
      `<span class="range-anchor range-anchor-lab">` +
        `<span class="range-anchor-label">Standard lab</span> ` +
        `<span class="range-anchor-val">${escapeHtml(labText + unitSuffix)}</span>` +
      `</span>`
    );
  }
  if (zoneText) {
    items.push(
      `<span class="range-anchor range-anchor-zone" data-status="${escapeHtml(zoneSeverity)}">${escapeHtml(zoneText)}</span>`
    );
  }

  if (!items.length) return "";
  return `<div class="spectrum-range-summary">${items.join("")}</div>`;
}

/** System balance bar (§7.2). counts: { optimal, watch, attention, critical }. */
export function renderBalanceBarSVG(counts = {}) {
  const c = SEVERITY_ORDER.map((s) => [s, Math.max(0, Number(counts[s]) || 0)]);
  const total = c.reduce((a, [, v]) => a + v, 0);
  const parts = [
    `<svg class="balance-bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true" focusable="false">`,
    `<rect class="bal-track" x="0" y="0" width="100" height="6"/>`,
  ];
  if (total > 0) {
    let x = 0;
    const segs = c.filter(([, v]) => v > 0);
    segs.forEach(([s, v], i) => {
      const isLast = i === segs.length - 1;
      const w = isLast ? r2(100 - x) : r2((v / total) * 100);
      if (i > 0) parts.push(`<line class="spx-gap" x1="${r2(x)}" x2="${r2(x)}" y1="0" y2="6"/>`);
      parts.push(`<rect class="bal-seg" data-status="${s}" x="${r2(x)}" y="0" width="${w}" height="6"/>`);
      x = r2(x + w);
    });
  }
  parts.push("</svg>");
  return parts.join("");
}

/**
 * The nine cells of #systems-strip ("All systems" + one per body system), each with a balance bar.
 * balances: engine report.systemBalances. opts.names: { [systemId]: short UI name }.
 * opts.active: selected system id or "all".
 */
export function renderSystemsConstellationSVG(balances = [], opts = {}) {
  const names = opts.names || {};
  const active = opts.active || "all";
  const tot = { optimal: 0, watch: 0, attention: 0, critical: 0 };
  let measured = 0;
  for (const b of balances) {
    tot.optimal += b.optimalCount || 0;
    tot.watch += b.watchCount || 0;
    tot.attention += b.attentionCount || 0;
    tot.critical += b.criticalCount || 0;
    measured += b.evaluatedCount || 0;
  }
  const cells = [
    `<button type="button" class="system-pill system-pill-all" data-system="all" aria-pressed="${active === "all"}">` +
      `<span class="system-name">All systems</span>${renderBalanceBarSVG(tot)}` +
      `<span class="system-count">${measured} marker${measured === 1 ? "" : "s"}</span></button>`,
  ];
  for (const b of balances) {
    const name = escapeHtml(names[b.id] || b.short_label || b.label || b.id);
    const n = b.evaluatedCount || 0;
    if (n === 0) {
      cells.push(
        `<button type="button" class="system-pill" data-system="${escapeHtml(b.id)}" data-status="unknown" aria-pressed="false" disabled>` +
          `<span class="system-name">${name}</span>${renderBalanceBarSVG({})}<span class="system-count">Not measured</span></button>`
      );
      continue;
    }
    const review = (b.watchCount || 0) + (b.attentionCount || 0) + (b.criticalCount || 0);
    const status = SEVERITY_ORDER.includes(b.status) ? b.status : "unknown";
    const count = review === 0 ? `All ${n} balanced` : `<b>${review}</b> of ${n} to review`;
    cells.push(
      `<button type="button" class="system-pill" data-system="${escapeHtml(b.id)}" data-status="${status}" aria-pressed="${active === b.id}">` +
        `<span class="system-name">${name}</span>` +
        renderBalanceBarSVG({ optimal: b.optimalCount, watch: b.watchCount, attention: b.attentionCount, critical: b.criticalCount }) +
        `<span class="system-count">${count}</span></button>`
    );
  }
  return cells.join("");
}
