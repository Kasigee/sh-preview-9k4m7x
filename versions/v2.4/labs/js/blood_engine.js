/**
 * Genesis Blood Intelligence — Pure-JS Clinical Lab Analysis Engine
 * =================================================================
 * Zero-dependency ES module compatible with modern browsers and Node.js.
 * Canonical storage & evaluation unit system: SI ("si").
 *
 * Exports:
 *  - convertValue(code, val, fromUnitSystem, toUnitSystem, meta)
 *  - formatValue(val, decimals)
 *  - formatBandRange(band, markerDef, unitSystem, opts)
 *  - formatDerivedIndexValue(indexObj, unitSystem)
 *  - getReferenceBand(meta, sex)
 *  - evaluateMarker(meta, canonicalVal, sex)
 *  - computeDerivedIndices(canonicalValues, profile)
 *  - getDerivedIndexDetail(indexObj, evalByCode, unitSystem)
 *  - detectCrossMarkerPatterns(evaluatedMarkers, derivedIndices)
 *  - evaluatePanel(rawCanonicalPanel, profile, knowledge, displayUnitSystem)
 *  - comparePanels(currentReport, previousReport, knowledge)
 *  - prioritizeMarkers(evaluatedMarkers, comparison)
 *  - parseLabInputText(rawText, knowledge)
 *  - buildClinicianBriefMarkdown(report, profile, unitSystem)
 */

const SEVERITY_RANK = {
  critical: 3,
  attention: 2,
  watch: 1,
  optimal: 0,
};

const CRITICAL_PRIORITY_ORDER = [
  "HS_CTNI",
  "NT_PROBNP",
  "HEMOGLOBIN",
  "EGFR",
  "CREATININE",
  "CYSTATIN_C",
  "FASTING_GLUCOSE",
  "PLATELETS",
  "WBC",
  "CK_MM",
  "ALT",
  "AST",
  "CORTISOL_AM",
  "TSH",
  "FREE_T4",
  "TRIGLYCERIDES",
  "APOB",
  "LDL_C",
];

const DEFAULT_DISCLAIMER =
  "Genesis Blood Intelligence is an educational physiology and lab-literacy tool. " +
  "It does not provide a medical diagnosis, prescription, or emergency triage. " +
  "Always interpret blood results with a qualified clinician who knows your symptoms, " +
  "medical history, and your reporting laboratory's specific reference intervals.";

function normalizeSex(sex) {
  const s = String(sex || "").trim().toLowerCase();
  if (s === "f" || s === "female" || s === "woman") return "female";
  if (s === "m" || s === "male" || s === "man") return "male";
  return "default";
}

function parseValidAge(rawAge) {
  if (
    rawAge === null ||
    rawAge === undefined ||
    typeof rawAge === "boolean" ||
    String(rawAge).trim() === ""
  ) {
    return null;
  }
  const n = Number(rawAge);
  if (!Number.isFinite(n) || n < 18 || n > 110) return null;
  return n;
}

function normalizeUnitSystem(sys) {
  const s = String(sys || "si").trim().toLowerCase();
  return s === "us" || s === "conventional" ? "us" : "si";
}

function roundTo(val, decimals = 2) {
  if (!Number.isFinite(val)) return null;
  const p = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * p) / p;
}

function resolveMeta(code, metaOrKnowledge) {
  if (!metaOrKnowledge) return null;
  if (metaOrKnowledge.conversion && metaOrKnowledge.si && metaOrKnowledge.us) {
    return metaOrKnowledge;
  }
  if (Array.isArray(metaOrKnowledge.biomarkers)) {
    return metaOrKnowledge.biomarkers.find((b) => b.code === code) || null;
  }
  return null;
}

/**
 * Convert a biomarker value between SI ("si") and US conventional ("us") unit systems.
 */
export function convertValue(code, val, fromUnitSystem, toUnitSystem, meta) {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  if (!Number.isFinite(num)) return null;

  const from = normalizeUnitSystem(fromUnitSystem);
  const to = normalizeUnitSystem(toUnitSystem);
  if (from === to) return num;

  const resolved = resolveMeta(code, meta);
  if (!resolved || !resolved.conversion) return num;

  if (from === "si" && to === "us") {
    return num * Number(resolved.conversion.si_to_us_factor ?? 1);
  }
  if (from === "us" && to === "si") {
    return num * Number(resolved.conversion.us_to_si_factor ?? 1);
  }
  return num;
}

/**
 * Format a numeric value cleanly for display.
 */
export function formatValue(val, decimals = 1) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) {
    return "—";
  }
  const d = Number.isInteger(decimals) && decimals >= 0 ? decimals : 1;
  return Number(val).toFixed(d);
}

/**
 * Format a reference or optimal band cleanly, handling one-sided clinical bands
 * (e.g. "< 3.0" instead of "0.0–3.0" for hs-CRP, "> 90" for eGFR).
 *
 * Accepts either a canonical SI band or an already-converted displayBand; auto-detects
 * whether conversion to `unitSystem` is required (or honours `opts.alreadyConverted`).
 *
 * @param {object} band - Reference band with lab_min/lab_max/optimal_min/optimal_max
 * @param {object|null} markerDef - Catalog metadata or evaluatedMarker (for decimals/unit/conversion)
 * @param {string} unitSystem - "si" | "us"
 * @param {string|object} opts - "lab" | "optimal" or { kind, includeUnit, words, separator, decimals, unit, alreadyConverted }
 */
export function formatBandRange(band, markerDef = null, unitSystem = "si", opts = {}) {
  if (!band || typeof band !== "object") return "—";
  const o = typeof opts === "string" ? { kind: opts } : opts || {};
  const kind = o.kind === "optimal" ? "optimal" : "lab";
  const includeUnit = Boolean(o.includeUnit);
  const words = Boolean(o.words);
  const sep = o.separator !== undefined ? o.separator : words ? " to " : "–";
  const toSys = normalizeUnitSystem(unitSystem || markerDef?.displayUnitSystem || "si");

  let workBand = band;
  if (o.alreadyConverted === false && markerDef) {
    workBand = convertBand(markerDef, band, "si", toSys);
  } else if (o.alreadyConverted !== true && markerDef) {
    if (band === markerDef.displayBand) {
      const fromSys = normalizeUnitSystem(markerDef.displayUnitSystem || "si");
      if (fromSys !== toSys) workBand = convertBand(markerDef, band, fromSys, toSys);
    } else if (
      band === markerDef.band ||
      (markerDef.ranges && Object.values(markerDef.ranges).includes(band))
    ) {
      if (toSys !== "si") workBand = convertBand(markerDef, band, "si", toSys);
    }
  }

  const unitMeta = markerDef ? (toSys === "us" ? markerDef.us : markerDef.si) : null;
  const decimals = Number.isInteger(o.decimals)
    ? o.decimals
    : unitMeta?.decimals ?? markerDef?.displayDecimals ?? 1;
  const unit = o.unit !== undefined ? o.unit : unitMeta?.unit ?? markerDef?.displayUnit ?? "";

  const isFiniteNum = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
  const loRaw = kind === "optimal" ? workBand.optimal_min : workBand.lab_min;
  const hiRaw = kind === "optimal" ? workBand.optimal_max : workBand.lab_max;
  const lo = isFiniteNum(loRaw) ? Number(loRaw) : null;
  const hi = isFiniteNum(hiRaw) ? Number(hiRaw) : null;

  const critLoNull = !isFiniteNum(workBand.critical_low);
  const critHiNull = !isFiniteNum(workBand.critical_high);
  const labMaxAtScaleMax =
    isFiniteNum(workBand.scale_max) &&
    isFiniteNum(workBand.lab_max) &&
    Number(workBand.lab_max) >= Number(workBand.scale_max) - 1e-9;

  const isLowerOpen = critLoNull && (lo === null || lo <= 0);
  const isUpperOpen = critHiNull && (hi === null || labMaxAtScaleMax);

  let text = "—";
  if (isLowerOpen && hi !== null) {
    text = `${words ? "below " : "< "}${formatValue(hi, decimals)}`;
  } else if (isUpperOpen && lo !== null) {
    text = `${words ? "above " : "> "}${formatValue(lo, decimals)}`;
  } else if (lo !== null && hi !== null) {
    text = `${formatValue(lo, decimals)}${sep}${formatValue(hi, decimals)}`;
  } else if (hi !== null) {
    text = `${words ? "below " : "< "}${formatValue(hi, decimals)}`;
  } else if (lo !== null) {
    text = `${words ? "above " : "> "}${formatValue(lo, decimals)}`;
  }

  if (includeUnit && unit && text !== "—") {
    return `${text} ${unit}`;
  }
  return text;
}

/**
 * Return the sex-aware reference band (in canonical SI units) for a biomarker.
 */
export function getReferenceBand(meta, sex = "default") {
  if (!meta || !meta.ranges) return null;
  const key = normalizeSex(sex);
  return meta.ranges[key] || meta.ranges.default;
}

function convertBand(meta, band, fromSys, toSys) {
  if (!band) return null;
  const conv = (v) =>
    v === null || v === undefined ? null : convertValue(meta.code, v, fromSys, toSys, meta);
  return {
    critical_low: conv(band.critical_low),
    lab_min: conv(band.lab_min),
    optimal_min: conv(band.optimal_min),
    optimal_max: conv(band.optimal_max),
    lab_max: conv(band.lab_max),
    critical_high: conv(band.critical_high),
    scale_min: conv(band.scale_min),
    scale_max: conv(band.scale_max),
  };
}

function pickInterpretation(meta, status) {
  const map = meta.interpretations || {};
  if (map[status]) return map[status];
  if (status === "critical_low") return map.low || map.borderline_low || map.optimal || null;
  if (status === "borderline_low") return map.low || map.optimal || null;
  if (status === "borderline_high") return map.high || map.optimal || null;
  if (status === "critical_high") return map.high || map.borderline_high || map.optimal || null;
  return map.optimal || null;
}

function parseStrictFiniteNumber(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw === "string") {
    const t = raw.trim();
    if (!t) return NaN;
    const n = Number(t);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

function sanitizeQualifier(q) {
  return q === ">" || q === ">=" || q === "<" || q === "<=" ? q : null;
}

/**
 * Evaluate a single biomarker value (in canonical SI units) against its sex-aware reference band.
 */
export function evaluateMarker(meta, canonicalVal, sex = "default") {
  if (!meta) throw new Error("evaluateMarker requires biomarker metadata");
  const val = parseStrictFiniteNumber(canonicalVal);
  if (!Number.isFinite(val) || val < 0) {
    throw new RangeError(`Invalid non-negative numeric value for ${meta.code}: ${canonicalVal}`);
  }

  const band = getReferenceBand(meta, sex);
  let status = "optimal";
  let severity = "optimal";
  let label = "Optimal";

  if (band.critical_low !== null && band.critical_low !== undefined && val <= band.critical_low) {
    status = "critical_low";
    severity = "critical";
    label = "Critical Low";
  } else if (val < band.lab_min) {
    status = "low";
    severity = "attention";
    label = "Low";
  } else if (val < band.optimal_min) {
    status = "borderline_low";
    severity = "watch";
    label = "Borderline Low";
  } else if (band.critical_high !== null && band.critical_high !== undefined && val >= band.critical_high) {
    status = "critical_high";
    severity = "critical";
    label = "Critical High";
  } else if (val > band.lab_max) {
    status = "high";
    severity = "attention";
    label = "High";
  } else if (val > band.optimal_max) {
    status = "borderline_high";
    severity = "watch";
    label = "Borderline High";
  }

  const span = band.scale_max - band.scale_min;
  const rawRatio = span > 0 ? (val - band.scale_min) / span : 0.5;
  const ratioOnScale = Math.max(0, Math.min(1, roundTo(rawRatio, 4)));

  const interpretation = pickInterpretation(meta, status);

  return {
    code: meta.code,
    name: meta.name,
    short_name: meta.short_name,
    plain_subtitle: meta.plain_subtitle,
    system_group_id: meta.system_group_id,
    system_group_label: meta.system_group_label,
    organ_system_id: meta.organ_system_id,
    uberon_id: meta.uberon_id,
    atlas_organ_key: meta.atlas_organ_key,
    canonicalValue: val,
    canonicalUnit: meta.si.unit,
    si: meta.si,
    us: meta.us,
    conversion: meta.conversion,
    status,
    severity,
    label,
    band,
    interpretation,
    clinician_questions: meta.clinician_questions || [],
    pre_analytical_factors: meta.pre_analytical_factors || [],
    paired_followup_tests: meta.paired_followup_tests || [],
    lifestyle_levers: meta.lifestyle_levers || [],
    ratioOnScale,
  };
}

/**
 * Compute derived clinical indices from canonical SI values and user profile.
 * Canonical units expected:
 *   FASTING_GLUCOSE (mmol/L), FASTING_INSULIN (mIU/L = uIU/mL),
 *   TRIGLYCERIDES (mmol/L), HDL_C (mmol/L), LDL_C (mmol/L), APOB (g/L),
 *   AST (U/L), ALT (U/L), CK_MM (U/L), CREATININE (umol/L).
 */
export function computeDerivedIndices(canonicalValues = {}, profile = {}, panelContext = null) {
  const vals = canonicalValues || {};
  const indices = [];
  const isNonFasted = Boolean(
    panelContext && Array.isArray(panelContext.events) && panelContext.events.includes("non_fasted")
  );
  const applyNonFastedGuard = (idx) => {
    if (!isNonFasted) return idx;
    return {
      ...idx,
      uninterpretable: true,
      uninterpretableReason: "non_fasted",
      status: "uninterpretable",
      severity: "unknown",
      label: "Not graded (non-fasted)",
      interpretation:
        "Not interpretable on a non-fasted draw — requires an 8–12 hour fasted morning sample. Underlying measured glucose, insulin, and triglyceride alerts remain active.",
    };
  };

  const hasPos = (k) => Number.isFinite(Number(vals[k])) && Number(vals[k]) > 0;
  const num = (k) => Number(vals[k]);

  // 1. HOMA-IR = (glucose_mgdl * insulin_uIU) / 405
  if (hasPos("FASTING_GLUCOSE") && hasPos("FASTING_INSULIN")) {
    const glucoseMgDl = num("FASTING_GLUCOSE") * 18.0182;
    const insulin = num("FASTING_INSULIN");
    const homaIr = roundTo((glucoseMgDl * insulin) / 405.0, 2);
    let status = "optimal";
    let severity = "optimal";
    let summary = "Reflects strong basal insulin sensitivity.";
    if (homaIr >= 2.9) {
      status = "high";
      severity = "attention";
      summary = "Consistent with meaningful basal insulin resistance; discuss paired metabolic review with a GP.";
    } else if (homaIr >= 1.9) {
      status = "borderline_high";
      severity = "watch";
      summary = "Suggests early compensatory insulin demand before fasting glucose rises sharply.";
    }
    indices.push(applyNonFastedGuard({
      id: "HOMA_IR",
      name: "HOMA-IR (Insulin Resistance Index)",
      short_name: "HOMA-IR",
      value: homaIr,
      decimals: 2,
      unit: "index",
      optimalRange: "< 1.9",
      status,
      severity,
      formula: "(Fasting Glucose [mg/dL] × Fasting Insulin [uIU/mL]) ÷ 405",
      inputsUsed: ["FASTING_GLUCOSE", "FASTING_INSULIN"],
      interpretation: summary,
    }));
  }

  // 2. TyG Index = ln(TG_mgdl * glucose_mgdl / 2)
  if (hasPos("TRIGLYCERIDES") && hasPos("FASTING_GLUCOSE")) {
    const tgMgDl = num("TRIGLYCERIDES") * 88.57;
    const glucoseMgDl = num("FASTING_GLUCOSE") * 18.0182;
    const tyg = roundTo(Math.log((tgMgDl * glucoseMgDl) / 2.0), 2);
    let status = "optimal";
    let severity = "optimal";
    let summary = "Low triglyceride-glucose insulin resistance surrogate.";
    if (tyg >= 8.8) {
      status = "high";
      severity = "attention";
      summary = "Elevated TyG index strongly correlates with hepatic insulin resistance and remnant lipoproteins.";
    } else if (tyg >= 8.5) {
      status = "borderline_high";
      severity = "watch";
      summary = "Mildly elevated TyG index indicating early triglyceride-glucose metabolic drift.";
    }
    indices.push(applyNonFastedGuard({
      id: "TYG_INDEX",
      name: "TyG Index (Triglyceride-Glucose)",
      short_name: "TyG Index",
      value: tyg,
      decimals: 2,
      unit: "log-index",
      optimalRange: "< 8.5",
      status,
      severity,
      formula: "ln((Triglycerides [mg/dL] × Fasting Glucose [mg/dL]) ÷ 2)",
      inputsUsed: ["TRIGLYCERIDES", "FASTING_GLUCOSE"],
      interpretation: summary,
    }));
  }

  // 3. TG / HDL-C Ratio (reported in conventional mg/dL ratio + SI molar ratio)
  if (hasPos("TRIGLYCERIDES") && hasPos("HDL_C")) {
    const tgMgDl = num("TRIGLYCERIDES") * 88.57;
    const hdlMgDl = num("HDL_C") * 38.67;
    const ratioConv = roundTo(tgMgDl / hdlMgDl, 2);
    const ratioMolar = roundTo(num("TRIGLYCERIDES") / num("HDL_C"), 2);
    let status = "optimal";
    let severity = "optimal";
    let summary = "Favorable triglyceride-to-HDL balance consistent with larger, less atherogenic LDL particles.";
    if (ratioConv >= 3.0) {
      status = "high";
      severity = "attention";
      summary = "Elevated TG/HDL ratio often accompanies insulin resistance and higher small dense LDL particle numbers.";
    } else if (ratioConv >= 2.0) {
      status = "borderline_high";
      severity = "watch";
      summary = "Intermediate TG/HDL ratio; worth tracking alongside ApoB and fasting insulin.";
    }
    indices.push(applyNonFastedGuard({
      id: "TG_HDL_RATIO",
      name: "TG / HDL-C Ratio",
      short_name: "TG/HDL",
      value: ratioConv,
      molarValue: ratioMolar,
      decimals: 2,
      unit: "mg/dL ratio",
      optimalRange: "< 2.0 (SI molar < 0.87)",
      status,
      severity,
      formula: "Triglycerides [mg/dL] ÷ HDL-C [mg/dL]",
      inputsUsed: ["TRIGLYCERIDES", "HDL_C"],
      interpretation: summary,
    }));
  }

  // 4. ApoB / LDL-C Concordance Ratio
  if (hasPos("APOB") && hasPos("LDL_C")) {
    const apobMgDl = num("APOB") * 100.0;
    const ldlMgDl = num("LDL_C") * 38.67;
    const ratio = roundTo(apobMgDl / ldlMgDl, 2);
    let status = "optimal";
    let severity = "optimal";
    let summary = "ApoB and LDL-C are concordant (typical cholesterol content per LDL particle).";
    if (ratio > 0.90) {
      status = "borderline_high";
      severity = "watch";
      summary =
        "Discordantly high ApoB relative to LDL-C suggests more numerous, smaller cholesterol-depleted atherogenic particles — ApoB is the clearer risk gauge here.";
    } else if (ratio < 0.60) {
      status = "optimal";
      severity = "optimal";
      summary = "Lower ApoB per unit LDL-C suggests relatively larger, cholesterol-rich LDL particles.";
    }
    indices.push({
      id: "APOB_LDL_CONCORDANCE",
      name: "ApoB / LDL-C Concordance",
      short_name: "ApoB/LDL-C",
      value: ratio,
      decimals: 2,
      unit: "mg/dL ratio",
      optimalRange: "0.60 – 0.85 (concordant)",
      status,
      severity,
      formula: "ApoB [mg/dL] ÷ LDL-C [mg/dL]",
      inputsUsed: ["APOB", "LDL_C"],
      interpretation: summary,
    });
  }

  // 5. AST / ALT (De Ritis Ratio)
  if (hasPos("AST") && hasPos("ALT")) {
    const ast = num("AST");
    const alt = num("ALT");
    const ck = hasPos("CK_MM") ? num("CK_MM") : null;
    const ratio = roundTo(ast / alt, 2);
    let status = "optimal";
    let severity = "optimal";
    let summary = "Transaminases are calm; AST/ALT ratio is interpreted primarily when either enzyme is elevated.";

    if (ast > 30 && alt <= 35 && ck !== null && ck >= 300) {
      status = "borderline_high";
      severity = "watch";
      summary =
        "AST exceeds ALT alongside elevated CK and calm ALT — commonly seen after recent intense exercise or eccentric muscle turnover rather than hepatocellular liver injury; a doctor can confirm.";
    } else if ((ast > 40 || alt > 40) && ratio >= 2.0) {
      status = "high";
      severity = "attention";
      summary =
        "AST/ALT >= 2.0 with elevated transaminases warrants clinician review (evaluates muscle, alcohol, or advanced hepatic patterns).";
    } else if (alt > 40 && ratio < 1.0) {
      status = "borderline_high";
      severity = "watch";
      summary = "ALT-predominant elevation (AST/ALT < 1.0) is a recognised pattern seen in metabolic fatty liver (MASLD).";
    }
    indices.push({
      id: "AST_ALT_RATIO",
      name: "AST / ALT (De Ritis Ratio)",
      short_name: "AST/ALT",
      value: ratio,
      decimals: 2,
      unit: "ratio",
      optimalRange: "0.7 – 1.4 (when transaminases normal)",
      status,
      severity,
      formula: "AST [U/L] ÷ ALT [U/L]",
      inputsUsed: ck !== null ? ["AST", "ALT", "CK_MM"] : ["AST", "ALT"],
      interpretation: summary,
    });
  }

  // 6. 2021 CKD-EPI Creatinine (Race-Free) eGFR (requires BOTH valid age 18..110 and explicit male/female sex)
  if (hasPos("CREATININE")) {
    const age = parseValidAge(profile?.age);
    const sexNorm = normalizeSex(profile?.sex);
    if (age !== null && (sexNorm === "male" || sexNorm === "female")) {
      const isFemale = sexNorm === "female";

      const scrMgDl = num("CREATININE") / 88.42;
      const kappa = isFemale ? 0.7 : 0.9;
      const alpha = isFemale ? -0.241 : -0.302;
      const sexMult = isFemale ? 1.012 : 1.0;

      const egfr =
        142.0 *
        Math.pow(Math.min(scrMgDl / kappa, 1.0), alpha) *
        Math.pow(Math.max(scrMgDl / kappa, 1.0), -1.2) *
        Math.pow(0.9938, age) *
        sexMult;

      const roundedEgfr = roundTo(egfr, 1);
      let status = "optimal";
      let severity = "optimal";
      let summary = "Estimated filtration falls in KDIGO G1 (>=90 mL/min/1.73m²).";
      if (roundedEgfr < 30) {
        status = "critical_low";
        severity = "critical";
        summary = "Estimated filtration falls below 30 mL/min/1.73m² (KDIGO G4–G5 range) — urgent clinician review advised.";
      } else if (roundedEgfr < 60) {
        status = "low";
        severity = "attention";
        summary = "Estimated filtration falls below 60 mL/min/1.73m² (KDIGO G3 range) — verify with repeat testing, Cystatin C, and urine uACR.";
      } else if (roundedEgfr < 90) {
        status = "borderline_low";
        severity = "watch";
        summary = "Mildly lower creatinine-based estimate (60–89); Cystatin C helps separate muscle mass effects from true filtration changes.";
      }

      indices.push({
        id: "CKD_EPI_2021_EGFR",
        name: "CKD-EPI 2021 eGFR (Race-Free)",
        short_name: "CKD-EPI eGFR",
        value: roundedEgfr,
        decimals: 1,
        unit: "mL/min/1.73m2",
        optimalRange: ">= 90",
        status,
        severity,
        formula: "142 × min(Scr/κ, 1)^α × max(Scr/κ, 1)^(-1.200) × 0.9938^age × (1.012 if female)",
        inputsUsed: ["CREATININE"],
        assumptions: { age, sex: sexNorm },
        interpretation: summary,
      });
    }
  }

  return indices;
}

const DERIVED_INDEX_METADATA = {
  HOMA_IR: {
    name: "HOMA-IR (Insulin Resistance Index)",
    short_name: "HOMA-IR",
    requiredInputs: ["FASTING_GLUCOSE", "FASTING_INSULIN"],
    formula: "(Fasting Glucose [mg/dL] × Fasting Insulin [µIU/mL]) ÷ 405",
    optimalRange: "< 1.9",
    unit: "index",
    decimals: 2,
    whyItMatters:
      "Combines fasting glucose and fasting insulin to estimate how much insulin the pancreas needs to keep baseline blood sugar steady, often shifting years before glucose or HbA1c rise.",
  },
  TYG_INDEX: {
    name: "TyG Index (Triglyceride-Glucose)",
    short_name: "TyG Index",
    requiredInputs: ["TRIGLYCERIDES", "FASTING_GLUCOSE"],
    formula: "ln((Triglycerides [mg/dL] × Fasting Glucose [mg/dL]) ÷ 2)",
    optimalRange: "< 8.5",
    unit: "log-index",
    decimals: 2,
    whyItMatters:
      "Uses two routine fasting tests to estimate hepatic insulin sensitivity and triglyceride-rich remnant lipoprotein turnover without requiring a fasting insulin assay.",
  },
  TG_HDL_RATIO: {
    name: "TG / HDL-C Ratio",
    short_name: "TG/HDL",
    requiredInputs: ["TRIGLYCERIDES", "HDL_C"],
    formula: "Triglycerides [mg/dL] ÷ HDL-C [mg/dL]",
    formulaSi: "Triglycerides [mmol/L] ÷ HDL-C [mmol/L]",
    optimalRange: "< 2.0",
    optimalRangeSi: "< 0.87 (molar)",
    unit: "mg/dL ratio",
    unitSi: "molar ratio",
    decimals: 2,
    whyItMatters:
      "Summarises the balance between triglyceride-rich lipoproteins and HDL cholesterol; higher ratios often accompany smaller, denser LDL particles and higher basal insulin demand.",
  },
  APOB_LDL_CONCORDANCE: {
    name: "ApoB / LDL-C Concordance",
    short_name: "ApoB/LDL-C",
    requiredInputs: ["APOB", "LDL_C"],
    formula: "ApoB [mg/dL] ÷ LDL-C [mg/dL]",
    optimalRange: "0.60 – 0.85 (concordant)",
    unit: "mg/dL ratio",
    decimals: 2,
    whyItMatters:
      "Checks whether atherogenic particle count (ApoB) and cholesterol mass (LDL-C) agree; a higher ratio points toward more numerous, cholesterol-depleted particles.",
  },
  AST_ALT_RATIO: {
    name: "AST / ALT (De Ritis Ratio)",
    short_name: "AST/ALT",
    requiredInputs: ["AST", "ALT"],
    optionalInputs: ["CK_MM"],
    formula: "AST [U/L] ÷ ALT [U/L]",
    optimalRange: "0.7 – 1.4 (when transaminases normal)",
    unit: "ratio",
    decimals: 2,
    whyItMatters:
      "Compares two overlapping enzymes to help separate skeletal muscle turnover (which lifts AST and CK while leaving ALT calm) from liver-centred enzyme patterns.",
  },
  CKD_EPI_2021_EGFR: {
    name: "CKD-EPI 2021 eGFR (Race-Free)",
    short_name: "CKD-EPI eGFR",
    requiredInputs: ["CREATININE"],
    requiresProfile: true,
    formula: "142 × min(Scr/κ, 1)^α × max(Scr/κ, 1)^(-1.200) × 0.9938^age × (1.012 if female)",
    optimalRange: ">= 90 mL/min/1.73m²",
    unit: "mL/min/1.73m²",
    decimals: 1,
    whyItMatters:
      "Estimates kidney glomerular filtration from serum creatinine, age, and sex using the race-free 2021 equation; pairing with Cystatin C helps distinguish muscle mass from filtration.",
  },
};

const INPUT_FALLBACK_NAMES = {
  FASTING_GLUCOSE: { name: "Fasting Glucose", short_name: "Glucose" },
  FASTING_INSULIN: { name: "Fasting Insulin", short_name: "Insulin" },
  TRIGLYCERIDES: { name: "Triglycerides", short_name: "Triglycerides" },
  HDL_C: { name: "HDL Cholesterol", short_name: "HDL-C" },
  LDL_C: { name: "LDL Cholesterol", short_name: "LDL-C" },
  APOB: { name: "Apolipoprotein B", short_name: "ApoB" },
  AST: { name: "AST", short_name: "AST" },
  ALT: { name: "ALT", short_name: "ALT" },
  CK_MM: { name: "Creatine Kinase", short_name: "CK" },
  CREATININE: { name: "Serum Creatinine", short_name: "Creatinine" },
};

/**
 * Format a derived index value and optimal target cleanly for the active unit system.
 * Eliminates the SI/US TG/HDL ratio mismatch by using `molarValue` and `< 0.87` in SI mode.
 */
export function formatDerivedIndexValue(indexObj, unitSystem = "si") {
  const dispSys = normalizeUnitSystem(unitSystem);
  if (!indexObj || typeof indexObj !== "object") {
    return { value: null, formatted: "—", unit: "", optimalRange: "—" };
  }
  const spec = DERIVED_INDEX_METADATA[indexObj.id] || null;
  const decimals = Number.isInteger(indexObj.decimals) ? indexObj.decimals : spec?.decimals ?? 2;

  if (indexObj.id === "TG_HDL_RATIO" && dispSys === "si" && Number.isFinite(Number(indexObj.molarValue))) {
    const val = Number(indexObj.molarValue);
    return {
      value: val,
      formatted: formatValue(val, decimals),
      unit: spec?.unitSi || "molar ratio",
      optimalRange: spec?.optimalRangeSi || "< 0.87 (molar)",
    };
  }
  if (indexObj.id === "TG_HDL_RATIO" && dispSys === "us") {
    const val = Number.isFinite(Number(indexObj.value)) ? Number(indexObj.value) : null;
    return {
      value: val,
      formatted: formatValue(val, decimals),
      unit: spec?.unit || "mg/dL ratio",
      optimalRange: spec?.optimalRange || "< 2.0",
    };
  }

  const val = Number.isFinite(Number(indexObj.value)) ? Number(indexObj.value) : null;
  const unit =
    indexObj.id === "CKD_EPI_2021_EGFR"
      ? "mL/min/1.73m²"
      : indexObj.unit || spec?.unit || "";
  return {
    value: val,
    formatted: formatValue(val, decimals),
    unit,
    optimalRange: indexObj.optimalRange || spec?.optimalRange || "—",
  };
}

/**
 * Package full interactive explainer metadata for a derived clinical index,
 * including unit-aware formula/value (SI molarValue for TG_HDL_RATIO), calm context,
 * and input marker chips (cleanly handling missing inputs or uncomputed index IDs).
 *
 * @param {object|string} indexObj - Derived index object from report.derivedIndices OR an index ID string
 * @param {object|Array} evalByCode - Map of { [code]: evaluatedMarker } or evaluatedMarkers array
 * @param {string} unitSystem - "si" | "us"
 */
export function getDerivedIndexDetail(indexObj, evalByCode = {}, unitSystem = "si") {
  const dispSys = normalizeUnitSystem(unitSystem);
  const byCode = Array.isArray(evalByCode)
    ? Object.fromEntries(evalByCode.map((m) => [m.code, m]))
    : evalByCode || {};

  const obj = typeof indexObj === "string" ? { id: indexObj } : indexObj || {};
  const id = obj.id || "";
  const spec = DERIVED_INDEX_METADATA[id] || null;
  const available = Number.isFinite(Number(obj.value));

  const requiredCodes =
    Array.isArray(obj.inputsUsed) && obj.inputsUsed.length > 0
      ? obj.inputsUsed
      : spec?.requiredInputs || [];
  const allCodes = [...new Set([...requiredCodes, ...(spec?.optionalInputs || []).filter((c) => byCode[c])])];

  const inputs = allCodes.map((code) => {
    const ev = byCode[code];
    if (!ev) {
      const fb = INPUT_FALLBACK_NAMES[code] || { name: code, short_name: code };
      return {
        code,
        name: fb.name,
        short_name: fb.short_name,
        formatted: "Not measured",
        status: "unmeasured",
        severity: "unmeasured",
        present: false,
      };
    }
    const unitInfo = dispSys === "us" ? ev.us : ev.si;
    const dec = unitInfo?.decimals ?? ev.displayDecimals ?? 1;
    const unitLabel = unitInfo?.unit ?? ev.displayUnit ?? ev.canonicalUnit ?? "";
    let formattedVal;
    if (normalizeUnitSystem(ev.displayUnitSystem || "si") === dispSys && ev.displayFormatted) {
      formattedVal = `${ev.displayFormatted} ${ev.displayUnit || unitLabel}`.trim();
    } else {
      const converted = convertValue(ev.code, ev.canonicalValue, "si", dispSys, ev);
      formattedVal = `${formatValue(converted, dec)} ${unitLabel}`.trim();
    }
    return {
      code: ev.code,
      name: ev.name || code,
      short_name: ev.short_name || ev.name || code,
      formatted: formattedVal,
      status: ev.status || "optimal",
      severity: ev.severity || "optimal",
      present: true,
    };
  });

  const missingInputs = inputs.filter((i) => !i.present).map((i) => i.name);
  if (spec?.requiresProfile && !available && missingInputs.length === 0) {
    missingInputs.push("Age (18–110) and sex");
  }

  const fmtIdx = available
    ? formatDerivedIndexValue(obj, dispSys)
    : {
        value: null,
        formatted: "—",
        unit: id === "TG_HDL_RATIO" && dispSys === "si" ? spec?.unitSi || "molar ratio" : spec?.unit || "",
        optimalRange:
          id === "TG_HDL_RATIO" && dispSys === "si"
            ? spec?.optimalRangeSi || "< 0.87 (molar)"
            : spec?.optimalRange || obj.optimalRange || "—",
      };

  const formula =
    id === "TG_HDL_RATIO" && dispSys === "si"
      ? spec?.formulaSi || "Triglycerides [mmol/L] ÷ HDL-C [mmol/L]"
      : obj.formula || spec?.formula || "";

  let interpretation = obj.interpretation || "";
  if (!available) {
    if (spec?.requiresProfile && inputs.some((i) => i.present)) {
      interpretation = "Requires serum Creatinine alongside your age (18–110) and sex to calculate.";
    } else if (missingInputs.length > 0) {
      interpretation = `Requires ${missingInputs.join(" and ")} to calculate.`;
    } else {
      interpretation = "Required panel inputs were not measured in this snapshot.";
    }
  } else if (id === "TG_HDL_RATIO" && dispSys === "si" && !interpretation) {
    interpretation = "Molar triglyceride-to-HDL balance.";
  }

  return {
    id,
    name: obj.name || spec?.name || id,
    short_name: obj.short_name || spec?.short_name || id,
    available,
    uninterpretable: Boolean(obj.uninterpretable),
    uninterpretableReason: obj.uninterpretableReason || null,
    label: obj.label || null,
    value: fmtIdx.value,
    formattedValue: fmtIdx.formatted,
    unit: fmtIdx.unit,
    status: available ? obj.status || "optimal" : "unmeasured",
    severity: available ? obj.severity || "optimal" : "unmeasured",
    formula,
    optimalRange: fmtIdx.optimalRange,
    interpretation,
    whyItMatters:
      spec?.whyItMatters ||
      "Combines paired blood markers to give physiological context beyond a single reading.",
    inputs,
    missingInputs,
  };
}

/**
 * Detect multi-marker clinical physiology patterns across evaluated biomarkers & derived indices.
 */
export function detectCrossMarkerPatterns(evaluatedMarkers = [], derivedIndices = []) {
  const byCode = Object.fromEntries((evaluatedMarkers || []).map((m) => [m.code, m]));
  const byIdx = Object.fromEntries((derivedIndices || []).map((d) => [d.id, d]));
  const patterns = [];

  const isLow = (c) => byCode[c] && ["critical_low", "low", "borderline_low"].includes(byCode[c].status);
  const isStrictLow = (c) => byCode[c] && ["critical_low", "low"].includes(byCode[c].status);
  const isHigh = (c) => byCode[c] && ["critical_high", "high", "borderline_high"].includes(byCode[c].status);
  const isStrictHigh = (c) => byCode[c] && ["critical_high", "high"].includes(byCode[c].status);
  const isCrit = (c) => byCode[c] && byCode[c].severity === "critical";

  // 1. Urgent Cardiorenal / Severe Hematologic Red-Flag Convergence
  const critMarkers = evaluatedMarkers.filter((m) => m.severity === "critical");
  if (critMarkers.length > 0) {
    const hasCardiac = isCrit("NT_PROBNP") || isCrit("HS_CTNI");
    const hasRenal = isCrit("EGFR") || isCrit("CREATININE") || isCrit("CYSTATIN_C");
    const hasAnemia = isCrit("HEMOGLOBIN");

    if ((hasCardiac && hasRenal) || (hasCardiac && hasAnemia) || (hasRenal && hasAnemia)) {
      patterns.push({
        id: "URGENT_CARDIORENAL_ANEMIA_SYNDROME",
        title: "Cardiorenal & Oxygen-Delivery Critical Convergence",
        severity: "critical",
        markers: critMarkers.map((m) => m.code),
        summary:
          "Multiple critical markers across heart wall stress/injury, kidney filtration, and/or severe anemia appear simultaneously. " +
          "These organs tightly amplify each other (reduced oxygen delivery and fluid retention raise cardiac strain) and warrant immediate clinician evaluation.",
        mechanism:
          "Heart, kidneys, and red blood cells form a coupled hemodynamic loop: low hemoglobin raises cardiac output demand, impaired renal filtration retains fluid and raises filling pressure, and elevated venous pressure further slows glomerular flow.",
        mechanismSteps: [
          "Lower haemoglobin reduces blood oxygen delivery, increasing resting cardiac workload.",
          "Reduced kidney filtration retains fluid and raises ventricular filling pressure.",
          "Higher venous pressure feeds back to slow glomerular flow, amplifying strain across all three systems.",
        ],
        clinicianAction:
          "Seek prompt medical evaluation (or emergency care immediately if experiencing chest pain, shortness of breath, dizziness, or swelling).",
      });
    }
  }

  // 2. Iron-Restricted Oxygen Transport
  if (isLow("FERRITIN") && (isLow("HEMOGLOBIN") || isLow("MCV"))) {
    const involved = ["FERRITIN", "HEMOGLOBIN", "MCV"].filter((c) => byCode[c] && isLow(c));
    patterns.push({
      id: "IRON_RESTRICTED_OXYGEN_TRANSPORT",
      title: "Iron-Restricted Oxygen Transport",
      severity: isCrit("HEMOGLOBIN") || isCrit("FERRITIN") ? "critical" : isStrictLow("FERRITIN") ? "attention" : "watch",
      markers: involved,
      summary:
        "Depleted iron storage (Ferritin) paired with lower Hemoglobin or smaller red cells (MCV) limits red-cell oxygen delivery and aerobic ceiling.",
      mechanism:
        "Iron stored in ferritin supplies heme synthesis for developing red blood cells in bone marrow; as iron reserves fall, new red cells shrink (lower MCV) and carry less oxygen-binding hemoglobin.",
      mechanismSteps: [
        "Depleted ferritin reserves limit iron available to bone marrow for haem synthesis.",
        "Developing red blood cells mature smaller (lower MCV) with less oxygen-carrying haemoglobin.",
        "Lower red-cell oxygen transport narrows aerobic ceiling and recovery capacity.",
      ],
      clinicianAction:
        "Discuss full iron studies (transferrin saturation), underlying iron-loss or absorption causes, and supervised repletion with your GP.",
    });
  }

  // 3. Cardiometabolic & ApoB–Insulin Resistance Axis
  const lipidFlags = ["APOB", "LDL_C", "TRIGLYCERIDES"].filter((c) => isStrictHigh(c));
  if (isStrictLow("HDL_C")) lipidFlags.push("HDL_C");
  const glycemicFlags = ["HBA1C", "FASTING_GLUCOSE", "FASTING_INSULIN"].filter((c) => isStrictHigh(c));
  const homaHigh = byIdx.HOMA_IR && !byIdx.HOMA_IR.uninterpretable && byIdx.HOMA_IR.value >= 2.5;
  const tygHigh = byIdx.TYG_INDEX && !byIdx.TYG_INDEX.uninterpretable && byIdx.TYG_INDEX.value >= 8.7;

  if (lipidFlags.length > 0 && (glycemicFlags.length > 0 || homaHigh || tygHigh)) {
    const involved = [...new Set([...lipidFlags, ...glycemicFlags, ...(isHigh("HS_CRP") ? ["HS_CRP"] : [])])];
    patterns.push({
      id: "CARDIOMETABOLIC_APOB_INSULIN_AXIS",
      title: "Cardiometabolic ApoB & Insulin-Resistance Axis",
      severity: "attention",
      markers: involved,
      summary:
        "Elevated atherogenic lipoproteins (ApoB, triglycerides, or low HDL) are converging with elevated insulin demand or glycemic drift — a recognised metabolic pattern that responds well to early clinical and lifestyle support.",
      mechanism:
        "When liver and muscle cells resist insulin signaling, the liver exports more triglyceride-rich VLDL particles (raising ApoB and lowering HDL-C via CETP exchange) while basal insulin and blood glucose drift upward.",
      mechanismSteps: [
        "Reduced insulin sensitivity in liver and muscle lifts basal insulin demand and fasting glucose.",
        "Higher insulin tone drives hepatic export of triglyceride-rich VLDL particles, raising ApoB.",
        "Lipid exchange between VLDL and HDL lowers HDL-C and increases cholesterol-depleted LDL particles.",
      ],
      clinicianAction:
        "Review global cardiovascular risk, ApoB targets, blood pressure, and metabolic levers (resistance + aerobic training, refined-carb reduction) with your GP.",
    });
  }

  // 4. Acute Muscle Strain vs Liver Signal (High CK + elevated AST with normal ALT)
  if (
    byCode.CK_MM &&
    byCode.CK_MM.canonicalValue >= 260 &&
    byCode.AST &&
    isHigh("AST") &&
    byCode.ALT &&
    !isStrictHigh("ALT") &&
    (!byCode.GGT || !isStrictHigh("GGT"))
  ) {
    patterns.push({
      id: "MUSCLE_STRAIN_VS_LIVER_SIGNAL",
      title: "Skeletal Muscle Load Signal (Liver-Specific ALT Calm)",
      severity: "watch",
      markers: ["CK_MM", "AST", "ALT", ...(byCode.GGT ? ["GGT"] : [])],
      summary:
        "Elevated Creatine Kinase (CK) and AST alongside calm liver-specific ALT (and GGT) commonly occur after recent intense exercise or eccentric muscle turnover when liver-specific ALT stays calm; a doctor can confirm.",
      mechanism:
        "Skeletal muscle fibers hold abundant Creatine Kinase and AST but very little ALT or GGT; mechanical micro-trauma from hard training leaks CK and AST into circulation while liver-specific enzymes stay quiet.",
      mechanismSteps: [
        "Eccentric or high-volume training causes temporary microscopic turnover in skeletal muscle fibres.",
        "Muscle cells release Creatine Kinase (CK) and AST into circulation.",
        "Liver-specific ALT (and GGT) remain calm, pointing toward muscle load rather than liver cell stress.",
      ],
      clinicianAction:
        "Confirm by scheduling a repeat liver/CK draw after 4–5 days of lighter recovery before pursuing a liver workup.",
    });
  }

  // 5. Hepatic Metabolic Stress (ALT + GGT/AST elevated together)
  if (isStrictHigh("ALT") && (isStrictHigh("GGT") || isStrictHigh("AST"))) {
    const involved = ["ALT", "GGT", "AST"].filter((c) => isHigh(c));
    if (isStrictHigh("TRIGLYCERIDES")) involved.push("TRIGLYCERIDES");
    patterns.push({
      id: "HEPATIC_METABOLIC_STRESS",
      title: "Hepatic Metabolic & Biliary Enzyme Load",
      severity: isCrit("ALT") || isCrit("AST") || isCrit("GGT") ? "critical" : "attention",
      markers: involved,
      summary:
        "Co-elevated ALT and GGT/AST indicate hepatocellular or biliary stress (commonly metabolic fatty liver, alcohol, or medication exposure rather than isolated exercise).",
      mechanism:
        "ALT is concentrated inside liver cells and GGT lines hepatobiliary membranes; when they rise together, they point to shared hepatic lipid load, oxidative demand, or biliary irritation rather than skeletal muscle release.",
      mechanismSteps: [
        "Hepatic lipid load, oxidative demand, or biliary irritation stresses liver cells.",
        "Liver-enriched ALT and biliary membrane GGT (or AST) rise together in circulation.",
        "Co-elevation separates hepatic workload from isolated post-exercise skeletal muscle release.",
      ],
      clinicianAction:
        "Discuss medication/supplement review, alcohol habits, metabolic liver screening, and repeat LFTs with your clinician.",
    });
  }

  // 6. Renal Filtration Stress OR Creatinine-Cystatin C Muscular Discordance
  if (
    (isStrictLow("EGFR") && (isStrictHigh("CREATININE") || isStrictHigh("CYSTATIN_C"))) ||
    (isStrictHigh("CREATININE") && isStrictHigh("CYSTATIN_C"))
  ) {
    const involved = ["EGFR", "CREATININE", "CYSTATIN_C"].filter((c) => byCode[c]);
    patterns.push({
      id: "RENAL_FILTRATION_STRESS",
      title: "Convergent Renal Filtration Stress",
      severity: isCrit("EGFR") || isCrit("CREATININE") || isCrit("CYSTATIN_C") ? "critical" : "attention",
      markers: involved,
      summary:
        "Multiple kidney filtration indicators agree on reduced glomerular clearance, warranting prompt verification of hydration, medications (e.g., NSAIDs), blood pressure, and urine albumin (uACR).",
      mechanism:
        "Creatinine and cystatin C are cleared through independent metabolic sources but share the same renal glomerular filter; rising levels of both alongside reduced eGFR converge on lower nephron filtration.",
      mechanismSteps: [
        "Creatinine (from muscle turnover) and Cystatin C (from all nucleated cells) are produced independently.",
        "Both rely on the kidney's glomerular filter for steady clearance.",
        "Concordant elevation alongside reduced eGFR points toward lower filtration rather than a muscle-mass artefact.",
      ],
      clinicianAction:
        "Review repeat kidney function, urine uACR, and renal-cleared medications promptly with your physician.",
    });
  } else if (isHigh("CREATININE") && byCode.CYSTATIN_C && byCode.CYSTATIN_C.status === "optimal") {
    patterns.push({
      id: "CREATININE_MUSCLE_DISCORDANCE",
      title: "Muscle / Creatine Artifact Reassurance (Normal Cystatin C)",
      severity: "watch",
      markers: ["CREATININE", "CYSTATIN_C"],
      summary:
        "Serum Creatinine sits toward the upper end while muscle-independent Cystatin C is cleanly optimal — suggesting higher muscle mass, training, or creatine supplementation rather than kidney decline.",
      mechanism:
        "Creatinine tracks skeletal muscle phosphocreatine turnover and dietary creatine, whereas cystatin C is produced steadily by all nucleated cells and reflects glomerular filtration independently of muscle mass.",
      mechanismSteps: [
        "Higher lean muscle mass, hard training, or dietary creatine increases daily creatinine turnover.",
        "Cystatin C is released steadily by all nucleated cells, independent of muscle mass.",
        "An optimal Cystatin C alongside upper-range Creatinine suggests healthy filtration with higher muscle turnover.",
      ],
      clinicianAction:
        "Share your Cystatin C result with your GP to contextualize creatinine-based eGFR.",
    });
  }

  // 7. Thyroid–Lipid Coupling
  if ((isStrictHigh("TSH") || isStrictLow("FREE_T4")) && (isHigh("APOB") || isHigh("LDL_C"))) {
    const involved = ["TSH", "FREE_T4", "APOB", "LDL_C"].filter(
      (c) => byCode[c] && (isHigh(c) || isLow(c))
    );
    patterns.push({
      id: "THYROID_LIPID_COUPLING",
      title: "Thyroid–Cholesterol Clearance Coupling",
      severity: "attention",
      markers: involved,
      summary:
        "Sluggish thyroid signaling (elevated TSH or low Free T4) directly downregulates hepatic LDL receptors, raising circulating LDL-C and ApoB.",
      mechanism:
        "Thyroid hormone promotes hepatic LDL-receptor gene expression; when thyroid tone slows, fewer liver receptors clear ApoB and LDL-C particles from the bloodstream.",
      mechanismSteps: [
        "Thyroid hormone supports transcription of hepatic LDL-receptor genes.",
        "Sluggish thyroid signalling (higher TSH or lower Free T4) reduces liver LDL-receptor density.",
        "Fewer active liver receptors slow clearance of circulating LDL-C and ApoB particles.",
      ],
      clinicianAction:
        "Evaluate and stabilize thyroid status with your doctor before finalizing long-term cholesterol decisions.",
    });
  }

  // 8. Endurance / Allostatic Recovery Load
  if (
    byCode.CK_MM &&
    isHigh("CK_MM") &&
    ((byCode.CORTISOL_AM && isHigh("CORTISOL_AM")) || (byCode.HS_CRP && isHigh("HS_CRP")))
  ) {
    const involved = ["CK_MM", "CORTISOL_AM", "HS_CRP", "VITAMIN_D"].filter(
      (c) => byCode[c] && (isHigh(c) || isLow(c))
    );
    patterns.push({
      id: "ALLOSTATIC_RECOVERY_STRAIN",
      title: "Training Load & Allostatic Recovery Strain",
      severity: "watch",
      markers: involved,
      summary:
        "Paired elevations in muscle CK, morning cortisol, and/or hs-CRP point toward accumulated physical training load or short recovery relative to recent physiological demand.",
      mechanism:
        "Sustained heavy mechanical load releases skeletal muscle CK and stimulates IL-6 signaling (raising hs-CRP), while cumulative energy or sleep debt lifts morning HPA-axis cortisol output.",
      mechanismSteps: [
        "Heavy mechanical training releases skeletal muscle CK and triggers transient IL-6 signalling (raising hs-CRP).",
        "Cumulative energy or sleep debt elevates morning HPA-axis cortisol output.",
        "Together these markers reflect recent recovery load rather than a resting baseline.",
      ],
      clinicianAction:
        "Consider a deload week, carbohydrate/protein refueling, sleep protection, and retesting after 48–72 hours of easy rest.",
    });
  }

  // 9. One-Carbon Micronutrient & Red-Cell Maturation Watch
  if ((isLow("VITAMIN_B12") || isLow("FOLATE")) && (isHigh("MCV") || isLow("HEMOGLOBIN"))) {
    const involved = ["VITAMIN_B12", "FOLATE", "MCV", "HEMOGLOBIN"].filter(
      (c) => byCode[c] && (isLow(c) || isHigh(c))
    );
    patterns.push({
      id: "MICRONUTRIENT_ERYTHROPOIESIS_WATCH",
      title: "B12 / Folate Red-Cell Maturation Watch",
      severity: isStrictLow("VITAMIN_B12") || isStrictLow("FOLATE") ? "attention" : "watch",
      markers: involved,
      summary:
        "Lower Vitamin B12 or Folate alongside larger red cells (MCV) or lower Hemoglobin suggests suboptimal DNA synthesis during red-cell maturation.",
      mechanism:
        "Vitamin B12 and folate act together in one-carbon thymidine synthesis required for marrow cell division; when either runs low, red-cell precursors divide more slowly and enter blood larger (higher MCV).",
      mechanismSteps: [
        "Vitamin B12 and folate cooperate in one-carbon thymidine synthesis for marrow DNA replication.",
        "Lower reserves slow red-cell precursor division while cell volume continues growing.",
        "Mature red cells enter circulation larger (higher MCV) and sometimes fewer in number (lower haemoglobin).",
      ],
      clinicianAction:
        "Ask your GP about Active B12, absorption factors, and confirming B12 before starting standalone folic acid.",
    });
  }

  // 10. Balanced Multi-System Homeostasis
  const total = evaluatedMarkers.length;
  const optimalCount = evaluatedMarkers.filter((m) => m.severity === "optimal").length;
  const attentionCount = evaluatedMarkers.filter((m) => m.severity === "attention").length;
  if (total >= 6 && critMarkers.length === 0 && attentionCount === 0 && optimalCount / total >= 0.85) {
    patterns.push({
      id: "BALANCED_MULTI_SYSTEM_HOMEOSTASIS",
      title: "Balanced Multi-System Homeostasis",
      severity: "optimal",
      markers: evaluatedMarkers.slice(0, 6).map((m) => m.code),
      summary:
        `${optimalCount} of ${total} measured markers sit comfortably inside sex-specific optimal zones with zero clinical red flags, reflecting calm cardiometabolic, hematologic, renal, and hepatic balance.`,
      mechanism:
        "Atherogenic lipid clearance, pancreatic insulin tone, iron-supported oxygen delivery, and renal-hepatic filtration are all operating in coordinated physiological equilibrium.",
      mechanismSteps: [
        "Atherogenic particle clearance and pancreatic insulin demand sit in calm metabolic equilibrium.",
        "Iron reserves support steady marrow red-cell oxygen transport.",
        "Renal filtration, hepatic enzymes, and thyroid tone show no active compensatory strain.",
      ],
      clinicianAction:
        "Save this panel as your personal longitudinal baseline for future routine checkups.",
    });
  }

  // Sort patterns by severity descending
  patterns.sort((a, b) => (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0));
  return patterns;
}

/**
 * Evaluate a full canonical SI panel and return a comprehensive normalized report.
 */
export function evaluatePanel(
  rawCanonicalPanel = {},
  profile = {},
  knowledge,
  displayUnitSystem = "si",
  panelContext = null
) {
  if (!knowledge || !Array.isArray(knowledge.biomarkers)) {
    throw new Error("evaluatePanel requires blood_knowledge.json object");
  }

  const dispSys = normalizeUnitSystem(displayUnitSystem);
  const canonSys = normalizeUnitSystem(knowledge.canonical_unit_system || "si");
  const sex = normalizeSex(profile?.sex);
  const age = parseValidAge(profile?.age);
  const cleanProfile = {
    age,
    sex: sex === "default" ? "unspecified" : sex,
    context: profile?.context || "",
  };

  const catalogByCode = Object.fromEntries(knowledge.biomarkers.map((b) => [b.code, b]));
  const canonicalClean = {};
  const evaluatedMarkers = [];

  const qualMap = profile?.qualifiers && typeof profile.qualifiers === "object" ? profile.qualifiers : {};

  for (const meta of knowledge.biomarkers) {
    const cVal = parseStrictFiniteNumber(rawCanonicalPanel[meta.code]);
    if (!Number.isFinite(cVal) || cVal < 0) {
      continue;
    }
    canonicalClean[meta.code] = cVal;
    const ev = evaluateMarker(meta, cVal, sex);
    const dispMeta = dispSys === "us" ? meta.us : meta.si;
    const dispVal = convertValue(meta.code, cVal, canonSys, dispSys, meta);
    const dispBand = convertBand(meta, ev.band, canonSys, dispSys);
    const qualifier = sanitizeQualifier(qualMap[meta.code]);

    evaluatedMarkers.push({
      ...ev,
      qualifier,
      displayUnitSystem: dispSys,
      displayValue: roundTo(dispVal, dispMeta.decimals + 1),
      displayUnit: dispMeta.unit,
      displayDecimals: dispMeta.decimals,
      displayFormatted: `${qualifier || ""}${formatValue(dispVal, dispMeta.decimals)}`,
      displayBand: dispBand,
    });
  }

  const summaryCounts = {
    total: evaluatedMarkers.length,
    optimal: evaluatedMarkers.filter((m) => m.severity === "optimal").length,
    watch: evaluatedMarkers.filter((m) => m.severity === "watch").length,
    attention: evaluatedMarkers.filter((m) => m.severity === "attention").length,
    critical: evaluatedMarkers.filter((m) => m.severity === "critical").length,
  };

  // Critical red-flag guardrail alerts
  const criticalAlerts = evaluatedMarkers
    .filter((m) => m.severity === "critical")
    .sort((a, b) => {
      const ia = CRITICAL_PRIORITY_ORDER.indexOf(a.code);
      const ib = CRITICAL_PRIORITY_ORDER.indexOf(b.code);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    })
    .map((m) => ({
      code: m.code,
      name: m.name,
      short_name: m.short_name,
      status: m.status,
      label: m.label,
      displayFormatted: `${m.displayFormatted} ${m.displayUnit}`,
      headline: m.interpretation?.headline || `${m.name} is outside critical safety thresholds`,
      meaning: m.interpretation?.meaning || "Warrants prompt review by a qualified clinician.",
      system_group_id: m.system_group_id,
      atlas_organ_key: m.atlas_organ_key,
    }));

  // System balances across all 8 groups
  const systemBalances = (knowledge.system_groups || []).map((grp) => {
    const grpMarkers = evaluatedMarkers.filter((m) => m.system_group_id === grp.id);
    const totalInGroup = (grp.marker_codes || []).length;
    const opt = grpMarkers.filter((m) => m.severity === "optimal").length;
    const watch = grpMarkers.filter((m) => m.severity === "watch").length;
    const attn = grpMarkers.filter((m) => m.severity === "attention").length;
    const crit = grpMarkers.filter((m) => m.severity === "critical").length;

    let status = "unmeasured";
    let balanceScore = null;
    if (grpMarkers.length > 0) {
      if (crit > 0) status = "critical";
      else if (attn > 0) status = "attention";
      else if (watch > 0) status = "watch";
      else status = "optimal";

      const penalty = crit * 42 + attn * 24 + watch * 10;
      balanceScore = Math.max(15, Math.min(100, Math.round(100 - penalty / Math.sqrt(grpMarkers.length))));
    }

    return {
      id: grp.id,
      label: grp.label,
      short_label: grp.short_label,
      organ_system_id: grp.organ_system_id,
      atlas_organ_key: grp.atlas_organ_key,
      color_hex: grp.color_hex,
      evaluatedCount: grpMarkers.length,
      totalMarkersInGroup: totalInGroup,
      optimalCount: opt,
      watchCount: watch,
      attentionCount: attn,
      criticalCount: crit,
      status,
      balanceScore,
      markerCodes: grpMarkers.map((m) => m.code),
    };
  });

  const derivedIndices = computeDerivedIndices(canonicalClean, cleanProfile, panelContext);
  const patterns = detectCrossMarkerPatterns(evaluatedMarkers, derivedIndices);

  return {
    canonicalUnitSystem: canonSys,
    displayUnitSystem: dispSys,
    profile: cleanProfile,
    summaryCounts,
    criticalAlerts,
    systemBalances,
    patterns,
    evaluatedMarkers,
    derivedIndices,
    disclaimer: knowledge.disclaimer || DEFAULT_DISCLAIMER,
    _catalogIndexSize: Object.keys(catalogByCode).length,
  };
}

// ─── BIOLOGICAL & ANALYTICAL VARIATION (EFLM BVD / LOG-NORMAL RCV) ──────────
// Estimates for stable adult outpatient baselines derived from the EFLM
// Biological Variation Database (cvI = median intra-individual biological CV%)
// paired with routine automated central-laboratory analytical imprecision (cvA%).
// Limitations: actual analytical CV varies by assay/platform and analyte level;
// estimates do not apply to acute hospital presentations or short-interval serial
// testing (e.g. acute coronary syndrome or 48h acute kidney injury checks).
//
// Formula (Fokkema/Fraser log-normal RCV, Clin Chem):
//   cvTotal = sqrt(cvI^2 + cvA^2) / 100
//   sigmaLog = sqrt(ln(1 + cvTotal^2))
//   rcvLog = 1.96 * sqrt(2) * sigmaLog   (two-sided 95% symmetric log-space RCV)
//   rcvUpPct = (exp(+rcvLog) - 1) * 100
//   rcvDownPct = (1 - exp(-rcvLog)) * 100
const BIOMARKER_VARIATION_CV = {
  APOB:            { cvI: 6.1,  cvA: 2.5, basis: "EFLM BVD / routine immunoturbidimetric assay" },
  LDL_C:           { cvI: 7.8,  cvA: 2.5, basis: "EFLM BVD / enzymatic or Friedewald-Sampson" },
  HDL_C:           { cvI: 5.8,  cvA: 2.5, basis: "EFLM BVD / homogeneous enzymatic assay" },
  TRIGLYCERIDES:   { cvI: 19.0, cvA: 3.0, basis: "EFLM BVD / fasted enzymatic glycerol-blanked" },
  LPA:             { cvI: 9.5,  cvA: 3.5, basis: "EFLM BVD / molar isoform-insensitive assay" },
  NT_PROBNP:       { cvI: 24.0, cvA: 5.0, basis: "EFLM BVD / outpatient electrochemiluminescence" },
  HS_CTNI:         { cvI: 13.0, cvA: 5.0, basis: "EFLM BVD / healthy baseline hs-cTnI (not ACS rule-out)" },
  HBA1C:           { cvI: 1.6,  cvA: 1.5, basis: "EFLM BVD / NGSP-certified HPLC/immunoassay" },
  FASTING_GLUCOSE: { cvI: 4.9,  cvA: 2.0, basis: "EFLM BVD / hexokinase plasma glucose" },
  FASTING_INSULIN: { cvI: 20.0, cvA: 4.5, basis: "EFLM BVD / fasted chemiluminescent immunoassay" },
  FERRITIN:        { cvI: 12.8, cvA: 3.5, basis: "EFLM BVD / routine ferritin immunoassay" },
  HEMOGLOBIN:      { cvI: 2.7,  cvA: 1.2, basis: "EFLM BVD / automated haematology analyser" },
  WBC:             { cvI: 10.8, cvA: 2.5, basis: "EFLM BVD / automated haematology analyser" },
  MCV:             { cvI: 1.1,  cvA: 0.8, basis: "EFLM BVD / automated haematology analyser" },
  PLATELETS:       { cvI: 7.2,  cvA: 2.5, basis: "EFLM BVD / automated impedance/optical count" },
  HS_CRP:          { cvI: 30.0, cvA: 4.5, basis: "EFLM BVD / high-sensitivity turbidimetric CRP" },
  EGFR:            { cvI: 5.2,  cvA: 2.0, basis: "Derived from IDMS-traceable creatinine EFLM BVD" },
  CREATININE:      { cvI: 4.5,  cvA: 2.0, basis: "EFLM BVD / enzymatic IDMS-traceable assay" },
  CYSTATIN_C:      { cvI: 4.0,  cvA: 2.0, basis: "EFLM BVD / IFCC-standardised nephelometry" },
  ALT:             { cvI: 15.0, cvA: 3.5, basis: "EFLM BVD / IFCC enzymatic assay" },
  AST:             { cvI: 9.8,  cvA: 3.0, basis: "EFLM BVD / IFCC enzymatic assay" },
  GGT:             { cvI: 11.8, cvA: 3.0, basis: "EFLM BVD / IFCC enzymatic assay" },
  ALBUMIN:         { cvI: 2.6,  cvA: 1.5, basis: "EFLM BVD / bromocresol green/purple assay" },
  TSH:             { cvI: 17.7, cvA: 3.5, basis: "EFLM BVD / morning third-generation immunoassay" },
  FREE_T4:         { cvI: 4.9,  cvA: 2.5, basis: "EFLM BVD / chemiluminescent immunoassay" },
  CORTISOL_AM:     { cvI: 20.5, cvA: 4.0, basis: "EFLM BVD / morning serum cortisol immunoassay" },
  CK_MM:           { cvI: 21.5, cvA: 3.5, basis: "EFLM BVD / rested IFCC creatine kinase" },
  VITAMIN_D:       { cvI: 10.5, cvA: 4.0, basis: "EFLM BVD / 25(OH)D LC-MS/MS or immunoassay" },
  VITAMIN_B12:     { cvI: 10.0, cvA: 3.5, basis: "EFLM BVD / total serum cobalamin immunoassay" },
  FOLATE:          { cvI: 15.5, cvA: 4.5, basis: "EFLM BVD / serum folate immunoassay" },
};

/**
 * Return estimated single-draw biological + analytical variation (`measureErrPct`)
 * and log-normal directional 95% Reference Change Value (`rcvUpPct`, `rcvDownPct`, `rcvLog`)
 * for a biomarker. Full precision is retained on `low`/`high` for geometry mapping.
 */
export function getBiomarkerUncertainty(code, value = null, opts = {}) {
  const cv = BIOMARKER_VARIATION_CV[code] || { cvI: 8.0, cvA: 3.0, basis: "General outpatient estimate" };
  const combinedPct = Math.hypot(cv.cvI, cv.cvA);
  const cvDec = combinedPct / 100;
  const sigmaLog = Math.sqrt(Math.log(1 + cvDec * cvDec));
  const rcvLog = 1.96 * Math.SQRT2 * sigmaLog;
  const measureErrPct = roundTo(combinedPct, 1);
  const rcvUpPct = roundTo((Math.exp(rcvLog) - 1) * 100, 1);
  const rcvDownPct = roundTo((1 - Math.exp(-rcvLog)) * 100, 1);
  // Symmetric summary RCV (mean of directional up/down bounds for compact display; comparisons use exact rcvLog)
  const rcvPct = roundTo(2.77 * combinedPct, 1);

  const hasVal =
    value !== null &&
    value !== undefined &&
    value !== "" &&
    Number.isFinite(Number(value)) &&
    Number(value) > 0;
  const v = hasVal ? Number(value) : null;
  const dec = Number.isInteger(opts.decimals) ? opts.decimals : 1;
  const unit = opts.unit || "";

  let absErr = null;
  let low = null;
  let high = null;
  let formattedErr = "";
  let label = `Single-test variation ±${Math.round(measureErrPct)}% (estimated)`;

  if (hasVal) {
    // Retain full floating-point precision for track geometry; round only for display text.
    absErr = v * cvDec;
    low = Math.max(0, v - absErr);
    high = v + absErr;
    let errStr = formatValue(absErr, dec);
    if (Number(errStr) === 0 && absErr > 0) errStr = formatValue(absErr, dec + 1);
    formattedErr = `±${errStr}${unit ? ` ${unit}` : ""}`;
    label = `Single-test variation ${formattedErr} (±${Math.round(measureErrPct)}% est.)`;
  }

  return {
    code,
    cvI: cv.cvI,
    cvA: cv.cvA,
    basis: cv.basis || "Outpatient EFLM BVD estimate",
    measureErrPct,
    rcvPct,
    rcvUpPct,
    rcvDownPct,
    rcvLog,
    rcvThresholdText: `+${Math.round(rcvUpPct)}% / −${Math.round(rcvDownPct)}%`,
    absErr,
    low,
    high,
    formattedErr,
    label,
  };
}

// ─── PANEL CONTEXT EVENTS, CYCLE PHASES & GOAL FOCUS LENSES ──────────────────

export const PANEL_CONTEXT_EVENTS = [
  { id: "hard_training", label: "Hard training / race (<72h)" },
  { id: "recent_illness", label: "Recent illness / viral" },
  { id: "non_fasted", label: "Non-fasted draw" },
  { id: "poor_sleep_travel", label: "Poor sleep / travel" },
  { id: "new_protocol", label: "New supplement / diet" },
  { id: "med_change", label: "Medication change" },
];

export const CYCLE_PHASE_OPTIONS = [
  { id: "none", label: "Not specified" },
  { id: "menstrual", label: "Menstrual (Days 1–5)" },
  { id: "follicular", label: "Follicular (Days 6–13)" },
  { id: "ovulatory", label: "Ovulatory (Days 14–16)" },
  { id: "mid_luteal", label: "Mid-luteal (Days 17–28)" },
  { id: "hormonal_contraception", label: "Hormonal contraception" },
  { id: "post_menopause", label: "Post-menopause" },
];

export const GOAL_PROFILES = [
  { id: "all", label: "Balanced view", markers: [] },
  {
    id: "longevity",
    label: "Longevity",
    markers: ["APOB", "LPA", "HBA1C", "FASTING_INSULIN", "HS_CRP", "CYSTATIN_C", "EGFR", "ALT", "GGT", "NT_PROBNP", "HS_CTNI"],
  },
  {
    id: "cardiometabolic",
    label: "Cardiometabolic",
    markers: ["APOB", "LDL_C", "HDL_C", "TRIGLYCERIDES", "LPA", "HBA1C", "FASTING_GLUCOSE", "FASTING_INSULIN", "HS_CRP", "ALT", "GGT"],
  },
  {
    id: "endurance",
    label: "Endurance & recovery",
    markers: ["FERRITIN", "HEMOGLOBIN", "MCV", "CK_MM", "HS_CRP", "CORTISOL_AM", "VITAMIN_D", "VITAMIN_B12", "FOLATE", "TSH", "ALT", "AST"],
  },
];

const EVENT_MARKER_NOTES = {
  hard_training: {
    markers: ["CK_MM", "ALT", "AST", "HS_CRP", "CREATININE", "FERRITIN", "WBC"],
    note: "Strenuous exercise or racing within 48–72 hours can transiently raise muscle enzymes (CK, AST, ALT), creatinine, hs-CRP, ferritin, or white cells without necessarily reflecting resting organ injury.",
  },
  recent_illness: {
    markers: ["HS_CRP", "WBC", "PLATELETS", "FERRITIN", "ALT", "AST", "LDL_C", "HDL_C"],
    note: "A recent viral or inflammatory illness can transiently shift hs-CRP, white cells, platelets, ferritin (an acute-phase protein), liver enzymes, and lipids for 2–4 weeks.",
  },
  non_fasted: {
    markers: ["TRIGLYCERIDES", "FASTING_GLUCOSE", "FASTING_INSULIN", "LDL_C"],
    note: "A non-fasted sample commonly elevates triglycerides, glucose, and insulin, and can alter calculated LDL-C; a morning 8–12 hour fasted draw gives a cleaner baseline.",
  },
  poor_sleep_travel: {
    markers: ["CORTISOL_AM", "FASTING_GLUCOSE", "FASTING_INSULIN", "HS_CRP", "TSH"],
    note: "Short sleep, jet lag, or circadian phase shift can acutely raise morning cortisol, fasting glucose, insulin demand, and mild inflammatory markers.",
  },
  new_protocol: {
    markers: ["VITAMIN_D", "VITAMIN_B12", "FOLATE", "FERRITIN", "LDL_C", "APOB", "TRIGLYCERIDES", "ALT", "GGT", "HS_CTNI", "TSH", "FREE_T4"],
    note: "Recent dietary shifts or new supplements can move nutrient reserves, lipids, or liver enzymes, and high-dose biotin can interfere with some immunoassay platforms — mention them to your GP.",
  },
  med_change: {
    markers: ["LDL_C", "APOB", "TRIGLYCERIDES", "ALT", "AST", "CREATININE", "EGFR", "TSH", "FREE_T4", "PLATELETS", "HBA1C", "FASTING_GLUCOSE"],
    note: "Recent prescription or dosage changes affect markers on different schedules — some renal or electrolyte checks are reviewed within 1–2 weeks, whereas lipid, thyroid, or HbA1c shifts take longer; follow your prescriber's monitoring plan.",
  },
};

const HARD_TRAINING_TROPONIN_NOTE =
  "Prolonged or intense exercise can sometimes affect high-sensitivity troponin, but its clinical significance always depends on symptoms, draw timing, and assay — never assume an elevated troponin is benign without prompt medical assessment.";

const CYCLE_PHASE_MARKER_NOTES = {
  menstrual: {
    markers: ["FERRITIN", "HEMOGLOBIN", "HS_CRP", "LDL_C", "APOB"],
    note: "Menstrual phase (Days 1–5): transient hs-CRP elevation and lower iron/ferritin stores are common during menses, and LDL-C/ApoB tend to sit slightly higher than in mid-luteal phase.",
  },
  follicular: {
    markers: ["LDL_C", "APOB", "TRIGLYCERIDES", "FASTING_INSULIN", "FERRITIN"],
    note: "Follicular phase (Days 6–13): baseline insulin sensitivity is typically favourable, while lipids sit near baseline before the mid-cycle oestrogen peak.",
  },
  ovulatory: {
    markers: ["HS_CRP", "LDL_C", "APOB", "WBC"],
    note: "Ovulatory window (Days 14–16): rising oestrogen can modestly lower LDL-C/ApoB, while periovulatory follicular signalling can produce mild transient shifts in inflammatory or white-cell counts.",
  },
  mid_luteal: {
    markers: ["FASTING_INSULIN", "FASTING_GLUCOSE", "LDL_C", "APOB", "TRIGLYCERIDES", "HS_CRP", "CORTISOL_AM"],
    note: "Mid-luteal phase (Days 17–28): higher progesterone can mildly reduce insulin sensitivity and shift morning cortisol/hs-CRP, while luteal oestrogen tends to nudge LDL-C and ApoB slightly lower (~5–8%).",
  },
  hormonal_contraception: {
    markers: ["HS_CRP", "TRIGLYCERIDES", "HDL_C", "CORTISOL_AM", "VITAMIN_B12", "FOLATE", "FREE_T4"],
    note: "Combined hormonal contraception commonly raises binding globulins (which can elevate total morning cortisol), may mildly raise hs-CRP or triglycerides, and can alter folate/B12 status.",
  },
  post_menopause: {
    markers: ["LDL_C", "APOB", "LPA", "TRIGLYCERIDES", "HBA1C", "FERRITIN", "VITAMIN_D"],
    note: "Post-menopause: lower endogenous oestrogen commonly shifts ApoB, LDL-C, Lp(a), and ferritin upward compared with pre-menopausal baselines — worth tracking longitudinally with your GP.",
  },
};

/**
 * Return calm, non-diagnostic contextual notes for a specific biomarker based on
 * user-tagged draw events and optional menstrual cycle phase. Never suppresses flags.
 */
export function getContextNotesForMarker(code, panelContext = null) {
  if (!panelContext || typeof panelContext !== "object") return [];
  const notes = [];
  const events = Array.isArray(panelContext.events) ? panelContext.events : [];
  for (const evId of events) {
    if (evId === "hard_training" && code === "HS_CTNI") {
      const def = PANEL_CONTEXT_EVENTS.find((e) => e.id === evId);
      notes.push({
        kind: "event",
        id: evId,
        label: def ? def.label : evId,
        note: HARD_TRAINING_TROPONIN_NOTE,
      });
      continue;
    }
    const rule = EVENT_MARKER_NOTES[evId];
    if (rule && rule.markers.includes(code)) {
      const def = PANEL_CONTEXT_EVENTS.find((e) => e.id === evId);
      notes.push({
        kind: "event",
        id: evId,
        label: def ? def.label : evId,
        note: rule.note,
      });
    }
  }
  const phase = panelContext.cyclePhase;
  if (phase && phase !== "none") {
    const rule = CYCLE_PHASE_MARKER_NOTES[phase];
    if (rule && rule.markers.includes(code)) {
      const def = CYCLE_PHASE_OPTIONS.find((c) => c.id === phase);
      notes.push({
        kind: "cycle",
        id: phase,
        label: def ? `Cycle context · ${def.label}` : phase,
        note: rule.note,
      });
    }
  }
  return notes;
}

/**
 * Return a concise caveat for derived indices affected by panel context (e.g. non-fasted HOMA-IR/TyG).
 */
export function getDerivedIndexContextCaveat(indexId, panelContext = null) {
  if (!panelContext || typeof panelContext !== "object") return "";
  const events = Array.isArray(panelContext.events) ? panelContext.events : [];
  if (events.includes("non_fasted") && (indexId === "HOMA_IR" || indexId === "TYG_INDEX" || indexId === "TG_HDL_RATIO")) {
    return "Tagged as non-fasted: glucose, insulin, and triglyceride ratios are calibrated for an 8–12 hour fasted morning draw.";
  }
  if (events.includes("hard_training") && (indexId === "AST_ALT_RATIO" || indexId === "CKD_EPI_2021_EGFR")) {
    return "Tagged as recent hard training (<72h): skeletal muscle turnover can transiently shift AST, ALT, and creatinine-based eGFR.";
  }
  if (panelContext.cyclePhase === "mid_luteal" && (indexId === "HOMA_IR" || indexId === "TYG_INDEX")) {
    return "Tagged as mid-luteal phase: progesterone can mildly reduce insulin sensitivity compared with early follicular draws.";
  }
  return "";
}

/**
 * Validate an ISO YYYY-MM-DD calendar date strictly (rejects impossible dates like 2026-02-31).
 */
export function isValidIsoDate(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/**
 * Extract a validated collection / draw date (`YYYY-MM-DD`) from pasted lab text,
 * strictly preferring labelled collection fields and ignoring DOB / birth-date lines.
 */
export function extractCollectionDate(rawText) {
  if (!rawText || typeof rawText !== "string") return "";
  const monthMap = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
    sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
  };
  const toIso = (y, mo, d) => {
    const s = `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    return isValidIsoDate(s) ? s : "";
  };
  const expandYear = (yRaw) => {
    const s = String(yRaw).trim();
    const n = Number(s);
    if (s.length === 4) return n;
    if (s.length === 2) return n >= 50 ? 1900 + n : 2000 + n;
    return 0;
  };
  const parseDateFragment = (frag) => {
    const candidates = [];
    for (const m of frag.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
      const iso = toIso(Number(m[1]), Number(m[2]), Number(m[3]));
      if (iso) candidates.push({ idx: m.index, iso });
    }
    for (const m of frag.matchAll(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4}|\d{2})\b/g)) {
      // AU/UK DD/MM/YYYY default; flip only if second slot > 12
      const a = Number(m[1]);
      const b = Number(m[2]);
      const y = expandYear(m[3]);
      const iso = b > 12 ? toIso(y, a, b) : toIso(y, b, a);
      if (iso) candidates.push({ idx: m.index, iso });
    }
    for (const m of frag.matchAll(/\b(\d{1,2})[\s\-]+([A-Za-z]{3,9})[\s\-]+(\d{4}|\d{2})\b/g)) {
      if (monthMap[m[2].toLowerCase()]) {
        const iso = toIso(expandYear(m[3]), monthMap[m[2].toLowerCase()], Number(m[1]));
        if (iso) candidates.push({ idx: m.index, iso });
      }
    }
    for (const m of frag.matchAll(/\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})\b/g)) {
      if (monthMap[m[1].toLowerCase()]) {
        const iso = toIso(Number(m[3]), monthMap[m[1].toLowerCase()], Number(m[2]));
        if (iso) candidates.push({ idx: m.index, iso });
      }
    }
    if (!candidates.length) return "";
    // Prefer the valid date nearest to the collection label
    candidates.sort((x, y) => x.idx - y.idx);
    return candidates[0].iso;
  };

  const lines = rawText.replace(/\r\n/g, "\n").split("\n").slice(0, 60);
  const labelRe = /\b(?:collected|collect(?:ion)?\s*date|sample\s*date|specimen\s*date|draw\s*date|date\s*collected|taken|test\s*date)\b/i;
  const dobRe = /\b(?:dob|d\.o\.b|date\s*of\s*birth|born|birth\s*date)\b/i;

  for (const line of lines) {
    if (dobRe.test(line) && !labelRe.test(line)) continue;
    if (labelRe.test(line)) {
      const idx = line.search(labelRe);
      let tail = line.slice(idx);
      // Never cross into a DOB field placed later on the same line
      const dobCut = tail.search(dobRe);
      if (dobCut > 0) tail = tail.slice(0, dobCut);
      const hit = parseDateFragment(tail);
      if (hit) return hit;
    }
  }
  return "";
}

/**
 * Format a validated ISO draw date (`YYYY-MM-DD`) into calm relative/readable recency text
 * using the user's local calendar day. Rejects invalid calendar dates cleanly.
 */
export function formatRecencyLabel(dateStr, nowDate = null) {
  if (!dateStr || typeof dateStr !== "string") return "";
  const trimmed = dateStr.trim();
  const isoHead = trimmed.slice(0, 10);
  if (!isValidIsoDate(isoHead)) return "";
  const y = Number(isoHead.slice(0, 4));
  const mo = Number(isoHead.slice(5, 7)) - 1;
  const d = Number(isoHead.slice(8, 10));
  const dtUtc = Date.UTC(y, mo, d);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const formatted = `${d} ${months[mo]} ${y}`;
  const ref = nowDate instanceof Date ? nowDate : new Date();
  // Use local calendar day so midnight+1h in AU/NZ does not lag behind UTC by a day.
  const refLocalDayUtc = Date.UTC(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const diffDays = Math.round((refLocalDayUtc - dtUtc) / 86400000);
  if (diffDays === 0) return `${formatted} · today`;
  if (diffDays === 1) return `${formatted} · yesterday`;
  if (diffDays > 1 && diffDays < 30) return `${formatted} · ${diffDays}d ago`;
  if (diffDays >= 30 && diffDays < 365) {
    const mos = Math.round(diffDays / 30);
    return `${formatted} · ${mos} mo ago`;
  }
  if (diffDays >= 365) {
    const yrs = Math.round(diffDays / 365);
    return `${formatted} · ${yrs} yr ago`;
  }
  return formatted;
}

// ─── LONGITUDINAL COMPARISON & TRIAGE PRIORITISATION ────────────────────────

const TRANSITION_WORSENED_RANK = {
  shifted_critical: 3,
  shifted_attention: 2,
  shifted_watch: 1,
};

function distanceToOptimalBand(val, band) {
  if (!band || !Number.isFinite(val)) return 0;
  if (Number.isFinite(band.optimal_min) && val < band.optimal_min) {
    return band.optimal_min - val;
  }
  if (Number.isFinite(band.optimal_max) && val > band.optimal_max) {
    return val - band.optimal_max;
  }
  return 0;
}

function zonePhraseForStatus(status) {
  switch (status) {
    case "optimal":
      return "the optimal range";
    case "borderline_low":
      return "below optimal, within standard lab range";
    case "borderline_high":
      return "above optimal, within standard lab range";
    case "low":
      return "below standard lab range";
    case "high":
      return "above standard lab range";
    case "critical_low":
      return "below critical safety thresholds";
    case "critical_high":
      return "above critical safety thresholds";
    default:
      return "outside the optimal range";
  }
}

function plainZoneNoteForStatus(status) {
  switch (status) {
    case "optimal":
      return "Inside optimal range";
    case "borderline_low":
      return "Below optimal, within standard lab range";
    case "borderline_high":
      return "Above optimal, within standard lab range";
    case "low":
      return "Below standard lab range — worth discussing with your GP";
    case "high":
      return "Above standard lab range — worth discussing with your GP";
    case "critical_low":
      return "Critically below reference range — prompt medical review recommended";
    case "critical_high":
      return "Critically above reference range — prompt medical review recommended";
    default:
      return "Reference context unavailable";
  }
}

function formatShortNameList(items, limit = 3) {
  const names = items.map((x) => x.short_name || x.name || x.code);
  if (names.length <= limit) return names.join(", ");
  return `${names.slice(0, limit).join(", ")} +${names.length - limit}`;
}

/**
 * Acute clinical analyte delta safeguards (in canonical SI units).
 * These deltas MUST NEVER be dismissed as "Within error" when draw timing/assay is unknown.
 * Uses small floating-point tolerances (1e-3 absolute, 1e-4 relative) so SI<->US conversion
 * reciprocal rounding never drops an exact threshold like +26 umol/L to 25.99997.
 */
function checkAcuteDeltaSafeguard(code, prevSi, curSi, curSev, prevSev = 0) {
  if (!Number.isFinite(prevSi) || !Number.isFinite(curSi) || prevSi < 0 || curSi < 0) {
    return { flagged: false, note: "" };
  }
  const diff = curSi - prevSi;
  const ratio = prevSi > 0 ? curSi / prevSi : null;

  if (code === "CREATININE" && (diff >= 26 - 1e-3 || (ratio !== null && ratio >= 1.5 - 1e-4))) {
    return {
      flagged: true,
      note: "Creatinine rose by ≥26 µmol/L (48-hour threshold) or ≥1.5× baseline (7-day threshold) — would meet NICE NG148 acute kidney injury screening criteria if drawn within those windows; confirm draw timing with your clinician.",
    };
  }
  if (
    code === "HS_CTNI" &&
    (curSev >= 2 || prevSev >= 2) &&
    (Math.abs(diff) >= 5 - 1e-3 || (prevSi > 0 && Math.abs(diff / prevSi) >= 0.2 - 1e-4))
  ) {
    return {
      flagged: true,
      note: "Serial high-sensitivity troponin change above reference requires clinical timing, symptom, and assay correlation — never treat as routine biological variation.",
    };
  }
  if (code === "NT_PROBNP" && prevSi > 0 && diff / prevSi >= 0.3 - 1e-4) {
    return {
      flagged: true,
      note: "NT-proBNP rose by ≥30% from baseline — warrants clinical correlation rather than treating as routine variation.",
    };
  }
  if (code === "EGFR" && diff <= -5 + 1e-3) {
    return {
      flagged: true,
      note: "Estimated filtration (eGFR) dropped by ≥5 mL/min/1.73m² — review draw timing, hydration, and trend with your GP.",
    };
  }
  if (code === "HEMOGLOBIN" && diff <= -10 + 1e-3) {
    return {
      flagged: true,
      note: "Haemoglobin fell by ≥10 g/L — worth prompt clinician review even if still inside the reference interval.",
    };
  }
  if (code === "PLATELETS" && diff <= -20 + 1e-3) {
    return {
      flagged: true,
      note: "Platelets dropped by ≥20 ×10⁹/L — worth discussing trend and repeat timing with your GP.",
    };
  }
  return { flagged: false, note: "" };
}

/**
 * Single authoritative list of meaningfully changed markers for both Desktop and Mobile
 * filter pills, counts, sorting, and navigation queues.
 */
export function getChangedMarkers(comparison) {
  if (!comparison || !comparison.hasComparison || !comparison.summary) return [];
  return Array.isArray(comparison.summary.meaningfulChanged)
    ? comparison.summary.meaningfulChanged
    : [];
}

/**
 * Compare a current evaluated panel against a previous baseline report.
 * Computes unit-consistent longitudinal deltas, symmetric log-normal RCV variation
 * checks, acute clinical safeguards, and a unified headline/breakdown classification.
 */
export function comparePanels(currentReport, previousReport, knowledge = null) {
  const empty = {
    hasComparison: false,
    byCode: {},
    summary: {
      improved: [],
      enteredOptimal: [],
      meaningfulImproved: [],
      shiftedWorse: [],
      stillCritical: [],
      changed: [],
      stableOptimalCount: 0,
      stableFlaggedCount: 0,
      withinError: [],
      withinErrorCount: 0,
      meaningfulChanged: [],
      changeBreakdown: {
        improvedCount: 0,
        shiftedWorseCount: 0,
        stillCriticalCount: 0,
        withinErrorCount: 0,
        inRangeShiftCount: 0,
        totalCompared: 0,
      },
      newCount: 0,
      totalCompared: 0,
      headline: "",
    },
  };

  if (
    !currentReport ||
    !previousReport ||
    !Array.isArray(currentReport.evaluatedMarkers) ||
    !Array.isArray(previousReport.evaluatedMarkers) ||
    currentReport.evaluatedMarkers.length === 0 ||
    previousReport.evaluatedMarkers.length === 0
  ) {
    return empty;
  }

  const curDispSys = normalizeUnitSystem(currentReport.displayUnitSystem || "si");
  const curCanonSys = normalizeUnitSystem(currentReport.canonicalUnitSystem || "si");
  const prevCanonSys = normalizeUnitSystem(previousReport.canonicalUnitSystem || "si");
  const prevByCode = Object.fromEntries(previousReport.evaluatedMarkers.map((m) => [m.code, m]));

  const byCode = {};
  const enteredOptimal = [];
  const improved = [];
  const meaningfulImproved = [];
  const shiftedWorse = [];
  const stillCritical = [];
  const changed = [];
  const withinErrorList = [];
  const meaningfulChanged = [];
  let stableOptimalCount = 0;
  let stableFlaggedCount = 0;
  const inRangeShifted = [];
  let improvedBucketCount = 0;
  let shiftedWorseBucketCount = 0;
  let stillCriticalBucketCount = 0;
  let withinErrorBucketCount = 0;
  let inRangeShiftBucketCount = 0;
  let newCount = 0;
  let totalCompared = 0;

  for (const cur of currentReport.evaluatedMarkers) {
    const code = cur.code;
    const prev = prevByCode[code];
    const meta = resolveMeta(code, knowledge) || cur;
    const unitInfo = curDispSys === "us" ? meta.us : meta.si;
    const dec = Number.isInteger(cur.displayDecimals)
      ? cur.displayDecimals
      : unitInfo?.decimals ?? 1;
    const unitLabel = cur.displayUnit || unitInfo?.unit || cur.canonicalUnit || "";
    const curCanonical = Number(cur.canonicalValue);
    if (!Number.isFinite(curCanonical) || curCanonical < 0) continue;
    const curExactDisp = convertValue(code, curCanonical, curCanonSys, curDispSys, meta);
    const curQual = sanitizeQualifier(cur.qualifier);
    const curFormatted = cur.displayFormatted || `${curQual || ""}${formatValue(curExactDisp, dec)}`;
    const shortName = cur.short_name || cur.name || code;

    if (!prev || !Number.isFinite(Number(prev.canonicalValue)) || Number(prev.canonicalValue) < 0) {
      const unc = getBiomarkerUncertainty(code, curExactDisp, { decimals: dec, unit: unitLabel });
      newCount += 1;
      byCode[code] = {
        code,
        name: cur.name,
        short_name: shortName,
        prevValue: null,
        prevCanonicalValue: null,
        prevFormatted: null,
        prevStatus: null,
        prevSeverity: null,
        prevLabel: null,
        currentValue: roundTo(curExactDisp, dec + 1),
        currentFormatted: curFormatted,
        unit: unitLabel,
        absDelta: null,
        pctDelta: null,
        displayDeltaText: "New",
        direction: "flat",
        transition: "new",
        movedTowardOptimal: false,
        withinError: false,
        acuteDeltaFlag: false,
        acuteNote: "",
        barTone: "none",
        rcvPct: unc.rcvPct,
        rcvUpPct: unc.rcvUpPct,
        rcvDownPct: unc.rcvDownPct,
        rcvThresholdText: unc.rcvThresholdText,
        measureErrPct: unc.measureErrPct,
        variationRatio: null,
        variationLabel: "Newly measured",
        summaryLine: `Newly measured in this panel at ${curFormatted} ${unitLabel}.`.trim(),
      };
      continue;
    }

    totalCompared += 1;
    // Normalize previous canonical value into current report's canonical system AND into SI for safeguards.
    const prevRawCanon = Number(prev.canonicalValue);
    const prevCanonicalInCurSys =
      prevCanonSys === curCanonSys
        ? prevRawCanon
        : convertValue(code, prevRawCanon, prevCanonSys, curCanonSys, meta);
    const prevSi = prevCanonSys === "si" ? prevRawCanon : convertValue(code, prevRawCanon, prevCanonSys, "si", meta);
    const curSi = curCanonSys === "si" ? curCanonical : convertValue(code, curCanonical, curCanonSys, "si", meta);

    const prevQual = sanitizeQualifier(prev.qualifier);
    const prevExactDisp = convertValue(code, prevCanonicalInCurSys, curCanonSys, curDispSys, meta);
    const prevValue = roundTo(prevExactDisp, dec + 1);
    const prevFormatted = `${prevQual || ""}${formatValue(prevExactDisp, dec)}`;
    const rawDispDiff = curExactDisp - prevExactDisp;
    const absDelta = roundTo(rawDispDiff, dec + 1);
    const canonDiff = curCanonical - prevCanonicalInCurSys;

    const bothPositive = prevCanonicalInCurSys > 0 && curCanonical > 0;
    const pctDelta =
      prevCanonicalInCurSys > 0
        ? roundTo((canonDiff / prevCanonicalInCurSys) * 100, 1)
        : curCanonical === 0
          ? 0
          : null;

    const sameZone = cur.status === prev.status;
    const absPct = pctDelta !== null ? Math.abs(pctDelta) : null;

    const curSev = SEVERITY_RANK[cur.severity] ?? 0;
    const prevSev = SEVERITY_RANK[prev.severity] ?? 0;
    const curDist = distanceToOptimalBand(curCanonical, cur.band);
    const prevDist = distanceToOptimalBand(prevCanonicalInCurSys, cur.band);
    const movedFurtherOut = curSev >= 1 && curDist > prevDist + 1e-9;
    const movedCloserIn = curSev >= 1 && curDist < prevDist - 1e-9;

    // Reporting-limit compatibility check: e.g. baseline eGFR 110 vs new "eGFR >90" is compatible
    // with an unchanged reading of 110 and MUST NOT fabricate a false acute decline.
    const censoredCompatible =
      sameZone &&
      ((curQual && (curQual === ">" || curQual === ">=") && prevCanonicalInCurSys >= curCanonical - 1e-9) ||
        (curQual && (curQual === "<" || curQual === "<=") && prevCanonicalInCurSys <= curCanonical + 1e-9) ||
        (prevQual && (prevQual === ">" || prevQual === ">=") && curCanonical >= prevCanonicalInCurSys - 1e-9) ||
        (prevQual && (prevQual === "<" || prevQual === "<=") && curCanonical <= prevCanonicalInCurSys + 1e-9));

    const unc = getBiomarkerUncertainty(code, curExactDisp, { decimals: dec, unit: unitLabel });
    const acute = censoredCompatible
      ? { flagged: false, note: "" }
      : checkAcuteDeltaSafeguard(code, prevSi, curSi, curSev, prevSev);

    // Clinical safety rules on flatness and withinError:
    // 1. Zone crossings NEVER withinError.
    // 2. Critical markers NEVER withinError.
    // 3. Acute clinical analyte safeguards (NICE AKI creatinine, serial troponin, etc.) NEVER flat or withinError.
    // 4. An already out-of-range (attention/critical) marker moving FURTHER away from optimal is NEVER flat or withinError
    //    (even < 2%, e.g. Ferritin 500 -> 501) when draw timing and assay imprecision are unknown.
    const attentionWorsening = !censoredCompatible && curSev >= 2 && movedFurtherOut;
    const isNoiseFlat =
      censoredCompatible ||
      canonDiff === 0 ||
      (sameZone && !acute.flagged && !attentionWorsening && absPct !== null && absPct < 2);
    const direction = isNoiseFlat ? "flat" : canonDiff > 0 ? "up" : "down";

    // Symmetric log-normal RCV ratio (requires both measurements > 0; omits ratio on zero baseline)
    const logAbsDiff = bothPositive ? Math.abs(Math.log(curCanonical / prevCanonicalInCurSys)) : null;
    const variationRatio =
      censoredCompatible || canonDiff === 0
        ? 0
        : logAbsDiff !== null && unc.rcvLog > 0
          ? roundTo(logAbsDiff / unc.rcvLog, 2)
          : null;
    const belowLogRcv = censoredCompatible || canonDiff === 0 || (logAbsDiff !== null && logAbsDiff < unc.rcvLog);

    const withinError =
      censoredCompatible ||
      (sameZone &&
        cur.severity !== "critical" &&
        prev.severity !== "critical" &&
        !acute.flagged &&
        !attentionWorsening &&
        belowLogRcv);

    let displayDeltaText = censoredCompatible ? "Compatible" : "Steady";
    if (!censoredCompatible && direction !== "flat") {
      const mag = Math.abs(rawDispDiff);
      let magStr = formatValue(mag, dec);
      if (Number(magStr) === 0 && mag > 0) {
        magStr = formatValue(mag, dec + 1);
      }
      displayDeltaText = `${direction === "up" ? "↑" : "↓"}${magStr}`;
    }

    let transition;
    let movedTowardOptimal = false;

    if (cur.severity === "critical" && prev.severity === "critical") {
      // Separate current critical severity from longitudinal direction:
      // identical or slightly improved critical stays `still_critical` (never falsely counted as worsening!).
      if (movedFurtherOut && (direction !== "flat" || acute.flagged)) {
        transition = "shifted_critical";
        movedTowardOptimal = false;
      } else {
        transition = "still_critical";
        movedTowardOptimal = !isNoiseFlat && movedCloserIn;
      }
    } else if (curSev === 0 && prevSev > 0) {
      transition = "entered_optimal";
      movedTowardOptimal = true;
    } else if (curSev === 0 && prevSev === 0) {
      if (acute.flagged) {
        transition = code === "CREATININE" || code === "HS_CTNI" ? "shifted_attention" : "shifted_watch";
        movedTowardOptimal = false;
      } else {
        transition = "stable_optimal";
        movedTowardOptimal = false;
      }
    } else if (curSev > prevSev) {
      movedTowardOptimal = false;
      if (cur.severity === "critical") transition = "shifted_critical";
      else if (cur.severity === "attention") transition = "shifted_attention";
      else transition = "shifted_watch";
    } else if (curSev < prevSev) {
      transition = "improved";
      movedTowardOptimal = true;
    } else {
      // Same non-optimal, non-critical severity tier (watch or attention).
      // Any meaningful (beyond-RCV, cross-zone, acute, or out-of-range worsening) shift must be
      // classified into shifted_watch / shifted_attention so headline and breakdown counts stay 100% identical.
      if ((!isNoiseFlat || !belowLogRcv) && movedCloserIn && sameZone) {
        transition = "improved";
        movedTowardOptimal = true;
      } else if (
        !sameZone ||
        acute.flagged ||
        attentionWorsening ||
        (!belowLogRcv && !movedCloserIn && direction !== "flat")
      ) {
        transition = cur.severity === "attention" ? "shifted_attention" : "shifted_watch";
        movedTowardOptimal = false;
      } else {
        transition = "stable_flagged";
        movedTowardOptimal = false;
      }
    }

    let variationLabel = "Above typical variation";
    if (censoredCompatible) {
      variationLabel = "Compatible with reporting limit";
    } else if (transition === "still_critical") {
      variationLabel = direction === "flat" ? "Unchanged · still critical" : "Still critical";
    } else if (acute.flagged) {
      variationLabel = "Clinically notable shift";
    } else if (!sameZone) {
      variationLabel = "Zone shift";
    } else if (withinError) {
      variationLabel = "Within error";
    } else if (attentionWorsening && belowLogRcv) {
      variationLabel = "Worsening out-of-range shift";
    } else if (prevCanonicalInCurSys === 0 && curCanonical > 0) {
      variationLabel = "Absolute shift (zero baseline)";
    } else if (prevCanonicalInCurSys > 0 && curCanonical === 0) {
      variationLabel = "Absolute shift (dropped to zero)";
    } else if (variationRatio === null) {
      variationLabel = "Absolute shift";
    }

    // Visual bar tone decoupled cleanly from raw severity
    let barTone = "none";
    if (!withinError && transition !== "still_critical") {
      if (transition === "entered_optimal" || transition === "improved") {
        barTone = "improved";
      } else if (
        transition === "shifted_critical" ||
        transition === "shifted_attention" ||
        transition === "shifted_watch" ||
        (transition === "stable_flagged" && !movedTowardOptimal && direction !== "flat")
      ) {
        barTone =
          transition === "shifted_critical"
            ? "critical"
            : transition === "shifted_watch" || cur.severity === "watch"
              ? "watch"
              : "attention";
      } else if (direction !== "flat") {
        barTone = "in_range";
      }
    }

    // Non-arbitrary bar magnitude (0..100): RCV ratio when both values > 0, else reference-span proportion
    let barMagnitudePct = 0;
    if (barTone !== "none") {
      if (variationRatio !== null) {
        barMagnitudePct = Math.round(Math.min(1, Math.max(0.08, Number(variationRatio) / 2)) * 100);
      } else {
        const refSpan =
          cur.band && Number.isFinite(cur.band.lab_max) && Number.isFinite(cur.band.lab_min) && cur.band.lab_max > cur.band.lab_min
            ? cur.band.lab_max - cur.band.lab_min
            : cur.band && Number.isFinite(cur.band.optimal_max) && cur.band.optimal_max > 0
              ? cur.band.optimal_max
              : 1;
        barMagnitudePct = Math.round(Math.min(1, Math.max(0.12, Math.abs(canonDiff) / refSpan)) * 100);
      }
    }

    const prevZone = zonePhraseForStatus(prev.status);
    const curZone = zonePhraseForStatus(cur.status);
    let summaryLine = "";
    if (censoredCompatible) {
      summaryLine = `${shortName} (${curFormatted} vs ${prevFormatted} ${unitLabel}) is compatible with an unchanged result within the laboratory's reporting limit.`;
    } else if (transition === "still_critical") {
      summaryLine =
        direction === "flat"
          ? `Remains ${curZone} at ${curFormatted} ${unitLabel} (unchanged from ${prevFormatted}) — prompt medical review recommended.`
          : `Moved from ${prevFormatted} to ${curFormatted} ${unitLabel}, remaining ${curZone} — prompt medical review recommended.`;
    } else if (transition === "entered_optimal") {
      summaryLine = `${shortName} moved from ${prevZone} (${prevFormatted}) into the optimal range (${curFormatted} ${unitLabel}).`;
    } else if (transition === "improved") {
      if (curSev < prevSev) {
        summaryLine = `${shortName} moved closer to optimal, from ${prevFormatted} to ${curFormatted} ${unitLabel} (${prevZone} to ${curZone}).`;
      } else if (withinError) {
        summaryLine = `${shortName} shifted from ${prevFormatted} to ${curFormatted} ${unitLabel} (${curZone}) — within typical single-draw variation (${unc.rcvThresholdText}).`;
      } else {
        summaryLine = `${shortName} shifted closer to optimal, from ${prevFormatted} to ${curFormatted} ${unitLabel}.`;
      }
    } else if (transition === "shifted_critical") {
      summaryLine = `${shortName} shifted from ${prevFormatted} to ${curFormatted} ${unitLabel} (now ${curZone}); prompt medical review is recommended.`;
    } else if (transition === "shifted_attention") {
      summaryLine = acute.flagged
        ? `${shortName} changed from ${prevFormatted} to ${curFormatted} ${unitLabel} (${displayDeltaText}). ${acute.note}`
        : `${shortName} shifted from ${prevFormatted} to ${curFormatted} ${unitLabel} (${curZone}); worth discussing with your GP.`;
    } else if (transition === "shifted_watch") {
      summaryLine = acute.flagged
        ? `${shortName} changed from ${prevFormatted} to ${curFormatted} ${unitLabel} (${displayDeltaText}). ${acute.note}`
        : `${shortName} shifted from ${prevFormatted} to ${curFormatted} ${unitLabel} (now ${curZone}).`;
    } else if (transition === "stable_optimal") {
      summaryLine =
        direction === "flat"
          ? `Held steady in the optimal range (${prevFormatted} to ${curFormatted} ${unitLabel}).`
          : `Shifted from ${prevFormatted} to ${curFormatted} ${unitLabel}, remaining comfortably in the optimal range.`;
    } else {
      summaryLine =
        direction === "flat"
          ? `Held steady at ${curFormatted} ${unitLabel} (${curZone}).`
          : `Moved from ${prevFormatted} to ${curFormatted} ${unitLabel}, remaining ${curZone}.`;
    }

    const entry = {
      code,
      name: cur.name,
      short_name: shortName,
      prevValue,
      prevCanonicalValue: prevCanonicalInCurSys,
      prevFormatted,
      prevStatus: prev.status,
      prevSeverity: prev.severity,
      prevLabel: prev.label,
      currentValue: roundTo(curExactDisp, dec + 1),
      currentFormatted: curFormatted,
      unit: unitLabel,
      absDelta,
      pctDelta,
      displayDeltaText,
      direction,
      transition,
      movedTowardOptimal,
      withinError,
      acuteDeltaFlag: acute.flagged,
      acuteNote: acute.note,
      barTone,
      barMagnitudePct,
      rcvPct: unc.rcvPct,
      rcvUpPct: unc.rcvUpPct,
      rcvDownPct: unc.rcvDownPct,
      rcvThresholdText: unc.rcvThresholdText,
      measureErrPct: unc.measureErrPct,
      variationRatio,
      variationLabel,
      summaryLine: summaryLine.replace(/\s+\./g, ".").trim(),
    };

    byCode[code] = entry;

    if (transition === "entered_optimal") {
      enteredOptimal.push(entry);
      meaningfulImproved.push(entry);
    } else if (transition === "improved") {
      improved.push(entry);
      if (!withinError) meaningfulImproved.push(entry);
    } else if (transition === "still_critical") {
      stillCritical.push(entry);
    } else if (
      transition === "shifted_watch" ||
      transition === "shifted_attention" ||
      transition === "shifted_critical"
    ) {
      shiftedWorse.push(entry);
    } else if (transition === "stable_optimal") {
      stableOptimalCount += 1;
    } else if (transition === "stable_flagged") {
      stableFlaggedCount += 1;
    }

    // Mutually exclusive, exhaustive partition of totalCompared (sums to totalCompared ALWAYS)
    if (transition === "still_critical") {
      stillCriticalBucketCount += 1;
    } else if (withinError) {
      withinErrorList.push(entry);
      withinErrorBucketCount += 1;
    } else {
      meaningfulChanged.push(entry);
      if (transition === "entered_optimal" || transition === "improved") {
        improvedBucketCount += 1;
      } else if (
        transition === "shifted_watch" ||
        transition === "shifted_attention" ||
        transition === "shifted_critical" ||
        transition === "stable_flagged"
      ) {
        shiftedWorseBucketCount += 1;
      } else {
        inRangeShifted.push(entry);
        inRangeShiftBucketCount += 1;
      }
    }

    if (direction !== "flat" || !sameZone) {
      changed.push(entry);
    }
  }

  // Sort adverse shifts worst-first, then largest variationRatio / pctDelta
  shiftedWorse.sort((a, b) => {
    const rDiff = (TRANSITION_WORSENED_RANK[b.transition] || 0) - (TRANSITION_WORSENED_RANK[a.transition] || 0);
    if (rDiff !== 0) return rDiff;
    return (b.variationRatio || 0) - (a.variationRatio || 0) || Math.abs(b.pctDelta || 0) - Math.abs(a.pctDelta || 0);
  });

  improved.sort((a, b) => Math.abs(b.pctDelta || 0) - Math.abs(a.pctDelta || 0));
  enteredOptimal.sort((a, b) => Math.abs(b.pctDelta || 0) - Math.abs(a.pctDelta || 0));
  meaningfulImproved.sort((a, b) => (b.variationRatio || 0) - (a.variationRatio || 0));

  const changePriority = (e) => {
    if (e.transition === "shifted_critical") return 6;
    if (e.acuteDeltaFlag) return 5;
    if (e.transition === "shifted_attention") return 4;
    if (e.transition === "shifted_watch") return 3;
    if (e.transition === "entered_optimal") return 2;
    if (e.transition === "improved") return 1;
    return 0;
  };
  changed.sort((a, b) => {
    const pDiff = changePriority(b) - changePriority(a);
    if (pDiff !== 0) return pDiff;
    return Math.abs(b.pctDelta || 0) - Math.abs(a.pctDelta || 0);
  });
  meaningfulChanged.sort((a, b) => {
    const pDiff = changePriority(b) - changePriority(a);
    if (pDiff !== 0) return pDiff;
    return (b.variationRatio || 0) - (a.variationRatio || 0);
  });

  // Unified headline driven from the EXACT same RCV-aware buckets as changeBreakdown (zero contradiction!)
  const improvedNonEnter = meaningfulImproved.filter((e) => e.transition !== "entered_optimal");
  let headline = "";
  if (totalCompared === 0) {
    headline = "No overlapping markers between these two panels.";
  } else if (
    enteredOptimal.length === 0 &&
    improvedNonEnter.length === 0 &&
    shiftedWorse.length === 0 &&
    stillCritical.length === 0 &&
    inRangeShifted.length === 0 &&
    stableOptimalCount === totalCompared
  ) {
    headline = `All ${totalCompared} compared markers held steady in the optimal range.`;
  } else {
    const clauses = [];
    if (stillCritical.length > 0) {
      clauses.push(`${stillCritical.length} still critical (${formatShortNameList(stillCritical)})`);
    }
    if (enteredOptimal.length > 0) {
      clauses.push(`${enteredOptimal.length} entered optimal (${formatShortNameList(enteredOptimal)})`);
    }
    if (improvedNonEnter.length > 0) {
      clauses.push(`${improvedNonEnter.length} improved (${formatShortNameList(improvedNonEnter)})`);
    }
    if (shiftedWorse.length > 0) {
      clauses.push(`${shiftedWorse.length} shifted for review (${formatShortNameList(shiftedWorse)})`);
    }
    if (inRangeShifted.length > 0) {
      clauses.push(
        `${inRangeShifted.length} in-range ${inRangeShifted.length === 1 ? "shift" : "shifts"} (${formatShortNameList(inRangeShifted)})`
      );
    }
    const steadyOptimalCount = Math.max(0, stableOptimalCount - inRangeShifted.length);
    if (withinErrorBucketCount > 0 && clauses.length > 0) {
      clauses.push(
        steadyOptimalCount > 0
          ? `${withinErrorBucketCount} within error (${steadyOptimalCount} held optimal)`
          : `${withinErrorBucketCount} within error`
      );
    } else if (steadyOptimalCount > 0 && clauses.length > 0) {
      clauses.push(`${steadyOptimalCount} held optimal`);
    }
    if (clauses.length === 0) {
      headline =
        withinErrorBucketCount === totalCompared
          ? `All ${totalCompared} compared markers stayed within typical single-draw variation.`
          : `${totalCompared} compared markers remained steady.`;
    } else {
      headline = clauses.join(" · ");
    }
  }

  return {
    hasComparison: totalCompared > 0,
    byCode,
    summary: {
      improved,
      enteredOptimal,
      meaningfulImproved,
      shiftedWorse,
      stillCritical,
      changed,
      stableOptimalCount,
      stableFlaggedCount,
      withinError: withinErrorList,
      withinErrorCount: withinErrorBucketCount,
      meaningfulChanged,
      changeBreakdown: {
        improvedCount: improvedBucketCount,
        shiftedWorseCount: shiftedWorseBucketCount,
        stillCriticalCount: stillCriticalBucketCount,
        withinErrorCount: withinErrorBucketCount,
        inRangeShiftCount: inRangeShiftBucketCount,
        totalCompared,
      },
      newCount,
      totalCompared,
      headline,
    },
  };
}

function buildDistanceToOptimalText(marker) {
  if (!marker) return "";
  if (marker.status === "optimal") return "Within optimal range";

  const useDisplay =
    marker.displayBand &&
    marker.displayValue !== null &&
    marker.displayValue !== undefined &&
    Number.isFinite(Number(marker.displayValue));
  const band = useDisplay ? marker.displayBand : marker.band;
  const val = useDisplay ? Number(marker.displayValue) : Number(marker.canonicalValue);
  const dec = useDisplay ? marker.displayDecimals ?? 1 : marker.si?.decimals ?? 1;
  const unit = useDisplay ? marker.displayUnit || "" : marker.canonicalUnit || "";
  if (!band || !Number.isFinite(val)) return "";

  const isLowStatus =
    marker.status === "borderline_low" || marker.status === "low" || marker.status === "critical_low";
  const isHighStatus =
    marker.status === "borderline_high" || marker.status === "high" || marker.status === "critical_high";

  if (isLowStatus && Number.isFinite(Number(band.optimal_min))) {
    const diff = Number(band.optimal_min) - val;
    if (diff <= 0) return "At the lower optimal edge";
    const formatted = formatValue(diff, dec);
    if (Number(formatted) === 0) return "Just below optimal";
    return `${formatted}${unit ? ` ${unit}` : ""} below optimal`;
  }
  if (isHighStatus && Number.isFinite(Number(band.optimal_max))) {
    const diff = val - Number(band.optimal_max);
    if (diff <= 0) return "At the upper optimal edge";
    const formatted = formatValue(diff, dec);
    if (Number(formatted) === 0) return "Just above optimal";
    return `${formatted}${unit ? ` ${unit}` : ""} above optimal`;
  }
  return "Within optimal range";
}

/**
 * Rank evaluated markers by clinical severity tier, normalised excursion beyond
 * optimal and standard lab edges, and adverse longitudinal transition (when provided).
 * Attaches calm Zikmund-Fisher zone context (`plainZoneNote`) and `distanceToOptimalText`.
 */
export function prioritizeMarkers(evaluatedMarkers = [], comparison = null, opts = {}) {
  if (!Array.isArray(evaluatedMarkers) || evaluatedMarkers.length === 0) {
    return { ranked: [], topPriorities: [] };
  }

  const goalId = opts && typeof opts.goal === "string" ? opts.goal : "all";
  const goalDef = GOAL_PROFILES.find((g) => g.id === goalId) || GOAL_PROFILES[0];
  const goalSet = new Set(goalDef.markers || []);

  const deltaByCode =
    comparison && comparison.byCode && typeof comparison.byCode === "object"
      ? comparison.byCode
      : comparison && typeof comparison === "object"
        ? comparison
        : {};

  const scored = evaluatedMarkers.map((m, originalIndex) => {
    const sevRank = SEVERITY_RANK[m.severity] ?? 0;
    let score = sevRank * 100;
    const goalMatch = goalSet.size > 0 && goalSet.has(m.code);
    // Goal focus is strictly a within-tier tie-breaker (+8 << 100 tier gap):
    // clinical severity always outranks personal goal preference.
    if (goalMatch) score += 8;

    const band = m.band;
    const val = Number(m.canonicalValue);
    if (band && Number.isFinite(val) && sevRank > 0) {
      const optSpan = Math.max(
        (band.optimal_max ?? 0) - (band.optimal_min ?? 0),
        Math.abs(band.optimal_max ?? 0) * 0.25,
        1e-6
      );
      const labSpan = Math.max((band.lab_max ?? 0) - (band.lab_min ?? 0), optSpan, 1e-6);

      const distOpt = distanceToOptimalBand(val, band);
      score += Math.min(2, distOpt / optSpan) * 10;

      const distLab =
        Number.isFinite(band.lab_min) && val < band.lab_min
          ? band.lab_min - val
          : Number.isFinite(band.lab_max) && val > band.lab_max
            ? val - band.lab_max
            : 0;
      score += Math.min(2.5, distLab / labSpan) * 10;
    }

    if (m.severity === "critical") {
      const ci = CRITICAL_PRIORITY_ORDER.indexOf(m.code);
      if (ci !== -1) {
        score += (CRITICAL_PRIORITY_ORDER.length - ci) * 0.5;
      }
    }

    const delta = deltaByCode[m.code] || null;
    if (delta) {
      if (delta.transition === "shifted_critical") score += 25;
      else if (delta.transition === "shifted_attention") score += 20;
      else if (delta.transition === "shifted_watch") score += 15;
      else if (delta.transition === "stable_flagged" && !delta.movedTowardOptimal && delta.direction !== "flat") {
        score += 6;
      } else if (delta.transition === "improved") {
        score -= 8;
      } else if (delta.transition === "entered_optimal") {
        score += 5;
      }
    }

    return {
      ...m,
      triageScore: roundTo(score, 1),
      plainZoneNote: plainZoneNoteForStatus(m.status),
      distanceToOptimalText: buildDistanceToOptimalText(m),
      delta,
      goalMatch,
      _originalIndex: originalIndex,
    };
  });

  scored.sort((a, b) => {
    if (b.triageScore !== a.triageScore) return b.triageScore - a.triageScore;
    return a._originalIndex - b._originalIndex;
  });

  const ranked = scored.map(({ _originalIndex, ...rest }) => rest);
  const topPriorities = ranked.filter((m) => m.severity !== "optimal").slice(0, 4);
  return { ranked, topPriorities };
}

// ─── INPUT PARSER (CSV, TSV, JSON, Australian & US Pasted Pathology) ────────

// Additional Australian pathology / My Health Record aliases kept in engine code
// so blood_knowledge.json provenance stays untouched while both paste and PDF imports improve.
const EXTRA_AU_ALIASES = {
  PLATELETS: ["plat", "platelet count", "platelets count"],
  WBC: ["wcc", "white cell count", "white blood cell count"],
  MCV: ["mean cell volume", "mean corpuscular volume"],
  RDW: ["red cell distribution width"],
  EGFR: ["gfr estimated", "estimated gfr", "egfr (ckd-epi)", "egfr ckd-epi"],
  HBA1C: ["hb a1c", "hba1c- ngsp", "hba1c-ngsp", "hba1c (ngsp)", "hba1c- ifcc", "hba1c-ifcc", "si hb a1c"],
  HS_CTNI: ["troponin i hs-beckman", "troponin i (hs beckman)", "troponin i", "hs-troponin i", "troponin i hs"],
  HS_CRP: ["hscrp", "ultra sensitive crp", "c-reactive protein", "c-reactive"],
  TRIGLYCERIDES: ["triglyceride"],
  FASTING_GLUCOSE: ["serum glucose", "plasma glucose"],
};

function buildAliasLookup(knowledge) {
  const entries = [];
  const exactMap = new Map();
  for (const meta of knowledge.biomarkers || []) {
    const exactNames = new Set(
      [
        meta.code.toLowerCase(),
        meta.code.toLowerCase().replace(/_/g, " "),
        meta.name.toLowerCase(),
        meta.short_name.toLowerCase(),
      ].map((s) => s.trim())
    );
    const allNames = new Set([
      ...exactNames,
      ...(meta.aliases || []).map((a) => a.toLowerCase().trim()),
      ...(EXTRA_AU_ALIASES[meta.code] || []),
    ]);
    for (const alias of allNames) {
      if (!alias) continue;
      const isExact = exactNames.has(alias);
      entries.push({ alias, meta, isExact });
    }
  }
  // Longest alias first prevents short tokens like "cr" matching inside "creatinine" or "hscrp"
  entries.sort((a, b) => b.alias.length - a.alias.length);
  for (const e of entries) {
    if (!exactMap.has(e.alias) || e.isExact) {
      exactMap.set(e.alias, { meta: e.meta, isExact: e.isExact });
    }
  }
  return { entries, exactMap };
}

function normalizeUnitText(u) {
  return String(u || "")
    .trim()
    .toLowerCase()
    .replace(/µ|μ/g, "u")
    .replace(/²/g, "2")
    .replace(/×/g, "x")
    .replace(/\s+/g, "");
}

/**
 * Convert a parsed raw numeric value + raw unit string into canonical SI units.
 * Rejects any non-empty unit that does not match canonical SI, US conventional,
 * accepted equivalents, or explicit conversion rules for that biomarker.
 */
function normalizeToCanonicalSI(meta, rawValue, rawUnitStr) {
  const u = normalizeUnitText(rawUnitStr);
  const code = meta.code;
  let val = Number(rawValue);

  if (!u) {
    // Unambiguous unitless safety heuristics when user pastes bare numbers
    if (code === "HEMOGLOBIN" && val >= 5 && val <= 25) {
      return { value: roundTo(val * 10, 1), converted: true, unitInferred: true, note: "assumed g/dL -> g/L" };
    }
    if (code === "ALBUMIN" && val >= 1.5 && val <= 6.5) {
      return { value: roundTo(val * 10, 1), converted: true, unitInferred: true, note: "assumed g/dL -> g/L" };
    }
    if (code === "FASTING_GLUCOSE" && val >= 35) {
      return { value: roundTo(val / 18.0182, 2), converted: true, unitInferred: true, note: "assumed mg/dL -> mmol/L" };
    }
    if (code === "APOB" && val >= 15) {
      return { value: roundTo(val / 100, 2), converted: true, unitInferred: true, note: "assumed mg/dL -> g/L" };
    }
    if ((code === "LDL_C" || code === "HDL_C") && val >= 15) {
      return { value: roundTo(val / 38.67, 2), converted: true, unitInferred: true, note: "assumed mg/dL -> mmol/L" };
    }
    if (code === "TRIGLYCERIDES" && val >= 20) {
      return { value: roundTo(val / 88.57, 2), converted: true, unitInferred: true, note: "assumed mg/dL -> mmol/L" };
    }
    if (code === "CREATININE" && val > 0 && val < 15) {
      return { value: roundTo(val * 88.42, 0), converted: true, unitInferred: true, note: "assumed mg/dL -> umol/L" };
    }
    if (code === "HBA1C" && val >= 20) {
      return { value: roundTo(val / 10.929 + 2.15, 1), converted: true, unitInferred: true, note: "assumed IFCC mmol/mol -> %" };
    }
    return { value: val, converted: false, unitInferred: true, note: "canonical SI" };
  }

  // Special multi-unit conversions first
  if (code === "HBA1C" && (u === "mmol/mol" || u === "mmolmol")) {
    return { value: roundTo(val / 10.929 + 2.15, 1), converted: true, note: "IFCC mmol/mol -> NGSP %" };
  }
  if (code === "FASTING_INSULIN" && u === "pmol/l") {
    return { value: roundTo(val / 6.945, 1), converted: true, note: "pmol/L -> mIU/L" };
  }
  if (code === "HS_CRP" && u === "mg/dl") {
    return { value: roundTo(val * 10.0, 2), converted: true, note: "mg/dL -> mg/L" };
  }
  if (code === "LPA" && u === "mg/dl") {
    return { value: roundTo(val * 2.4, 0), converted: true, note: "approx mg/dL × 2.4 -> nmol/L" };
  }
  if ((code === "HS_CTNI" || code === "NT_PROBNP") && (u === "ng/ml" || u === "ug/l" || u === "mcg/l")) {
    return { value: roundTo(val * 1000.0, 1), converted: true, note: `${rawUnitStr} -> ng/L` };
  }

  // Check explicit canonical SI unit & exact dimensional equivalents
  const siU = normalizeUnitText(meta.si.unit);
  const usU = normalizeUnitText(meta.us.unit);

  const isExplicitSI =
    u === siU ||
    (siU === "umol/l" && (u === "umol/l" || u === "micromol/l")) ||
    (siU === "mmol/l" && u === "mmol/l") ||
    (siU === "nmol/l" && u === "nmol/l") ||
    (siU === "pmol/l" && u === "pmol/l") ||
    (siU === "g/l" && u === "g/l") ||
    (siU === "ug/l" && (u === "ug/l" || u === "mcg/l")) ||
    (siU === "ng/l" && u === "ng/l") ||
    (siU === "mg/l" && (u === "mg/l" || u === "ug/ml" || u === "mcg/ml")) ||
    (siU === "u/l" && (u === "u/l" || u === "iu/l")) ||
    (siU === "fl" && u === "fl") ||
    (siU === "%" && (u === "%" || u === "%ngsp")) ||
    (siU === "ml/min/1.73m2" &&
      (u === "ml/min/1.73m2" ||
        u === "ml/min/1.73m^2" ||
        u === "ml/min/1.73sqm" ||
        u === "ml/min/1.73" ||
        u === "ml/min")) ||
    (siU === "miu/l" && (u === "miu/l" || u === "mu/l" || u === "uiu/ml" || u === "uu/ml")) ||
    (siU === "10^9/l" &&
      (u === "10^9/l" ||
        u === "x10^9/l" ||
        u === "x109/l" ||
        u === "10*9/l" ||
        u === "x10*9/l" ||
        u === "10e9/l" ||
        u === "x10e9/l" ||
        u === "g/l"));

  if (isExplicitSI) {
    return { value: val, converted: false, note: "already SI" };
  }

  // Check explicit US conventional unit & exact dimensional equivalents
  const isExplicitUS =
    u === usU ||
    (usU === "mg/dl" && u === "mg/dl") ||
    (usU === "g/dl" && u === "g/dl") ||
    (usU === "ng/ml" && (u === "ng/ml" || u === "ug/l" || u === "mcg/l")) ||
    (usU === "ug/dl" && (u === "ug/dl" || u === "mcg/dl")) ||
    (usU === "pg/ml" && (u === "pg/ml" || u === "ng/l")) ||
    (usU === "ng/dl" && u === "ng/dl") ||
    (usU === "uiu/ml" && (u === "uiu/ml" || u === "uu/ml" || u === "miu/l" || u === "mu/l")) ||
    (usU === "k/ul" && (u === "k/ul" || u === "10^3/ul" || u === "x10^3/ul" || u === "thous/ul"));

  if (isExplicitUS) {
    const factor = Number(meta.conversion?.us_to_si_factor ?? 1);
    if (factor !== 1) {
      val = roundTo(val * factor, Math.max(meta.si.decimals + 1, 2));
      return { value: val, converted: true, note: `${rawUnitStr} -> ${meta.si.unit}` };
    }
    return { value: val, converted: false, note: "unit-invariant equivalent" };
  }

  return { rejected: true, reason: `Unsupported unit: ${rawUnitStr}` };
}

/**
 * Guard against censored reporting limits (<X or >X) fabricating false-critical or unmeasurable scores.
 */
function evaluateQualifierSafety(meta, canonicalVal, qualifier) {
  if (!qualifier) return { accepted: true };
  const bands = Object.values(meta.ranges || {}).filter(Boolean);
  if (bands.length === 0) return { accepted: false, reason: "censored reporting limit" };

  const minOptimalMax = Math.min(...bands.map((b) => b.optimal_max));
  const maxOptimalMin = Math.max(...bands.map((b) => b.optimal_min));
  const openLower = bands.every(
    (b) => (b.critical_low === null || b.critical_low === undefined) && b.lab_min === 0
  );
  const openUpper = bands.every(
    (b) =>
      (b.critical_high === null || b.critical_high === undefined) &&
      Number.isFinite(b.lab_max) &&
      Number.isFinite(b.scale_max) &&
      b.lab_max >= b.scale_max
  );

  if (qualifier === "<" || qualifier === "<=") {
    // Strictly require an open lower bound (lab_min === 0, no critical_low) so two-sided markers
    // such as Hemoglobin <140 or Glucose <5 are never coerced to an optimal point value.
    if (openLower && canonicalVal <= minOptimalMax) {
      return { accepted: true };
    }
    return { accepted: false, reason: "censored reporting limit" };
  }

  if (qualifier === ">" || qualifier === ">=") {
    if (openUpper && canonicalVal >= maxOptimalMin) {
      return { accepted: true };
    }
    return { accepted: false, reason: "censored reporting limit" };
  }

  return { accepted: false, reason: "censored reporting limit" };
}

/**
 * Strictly parse a JSON value cell without coercing null, undefined, booleans, or empty strings to 0.
 * Supports thousands-grouped numbers (e.g. "1,200") and detects ASCII/Unicode minus signs cleanly.
 */
function parseRawNumericCell(raw) {
  if (raw === null || raw === undefined || typeof raw === "boolean") {
    return { valid: false };
  }
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? { valid: true, value: raw, qualifier: null } : { valid: false };
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return { valid: false };
    const m = trimmed.match(/^([<>]=?)?\s*([-−–—])?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)$/);
    if (!m) return { valid: false };
    const sign = m[2] ? -1 : 1;
    const num = sign * Number(m[3].replace(/,/g, ""));
    return Number.isFinite(num)
      ? { valid: true, value: num, qualifier: m[1] || null }
      : { valid: false };
  }
  return { valid: false };
}

function splitDelimitedLine(line, delim) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delim && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function matchMarkerDetailed(rawName, lookup) {
  const rawClean = String(rawName || "")
    .trim()
    .toLowerCase()
    .replace(/[:\-–—|]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const cleaned = rawClean
    .replace(/^[sbpf]-/i, "") // Australian pathology prefixes: S-Ferritin, B-Haemoglobin
    .replace(/\s*\((?:h|l|high|low|fasting|serum|plasma|blood)\)\s*/gi, " ")
    .replace(/[:\-–—|]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return null;
  if (lookup.exactMap.has(cleaned)) {
    const hit = lookup.exactMap.get(cleaned);
    return {
      meta: hit.meta,
      matchType: hit.isExact && rawClean === cleaned ? "exact" : "alias",
    };
  }

  // Also try raw lowercase without prefix strip (e.g. "s-ferritin")
  const rawLow = String(rawName || "").trim().toLowerCase();
  if (lookup.exactMap.has(rawLow)) {
    const hit = lookup.exactMap.get(rawLow);
    return {
      meta: hit.meta,
      matchType: hit.isExact ? "exact" : "alias",
    };
  }

  // Word-boundary scan (longest alias first)
  for (const { alias, meta } of lookup.entries) {
    if (alias.length < 3) continue;
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
    if (re.test(cleaned)) return { meta, matchType: "alias" };
  }
  return null;
}

function computeParseConfidence(matchType, norm) {
  if (norm?.unitInferred) return "unit_inferred";
  return matchType === "exact" ? "exact" : "alias";
}

function expectedUnitsHint(meta) {
  if (!meta?.si?.unit) return "";
  if (!meta?.us?.unit || meta.si.unit === meta.us.unit) return meta.si.unit;
  return `${meta.si.unit} or ${meta.us.unit}`;
}

function buildUnsupportedUnitHint(meta, rawUnit) {
  const expected = expectedUnitsHint(meta);
  return `Unrecognised unit "${rawUnit}" for ${meta.name}${expected ? ` (expected ${expected})` : ""}.`;
}

function buildCensoredLimitHint(qualifier, rawVal, rawUnit) {
  const reading = `${qualifier}${rawVal}${rawUnit ? ` ${rawUnit}` : ""}`;
  return `Censored reporting limit (${reading}) cannot be plotted on a single numeric band; review directly against your lab report.`;
}

function isExplicitHeaderOrNoteLine(line) {
  const s = String(line || "").trim();
  if (!s) return true;
  if (/^(?:#|\/\/|[-–—=_*•·]{2,})/.test(s)) return true;
  if (
    /^(?:patient|pathology|laboratory|lab\s|report|summary|collected|reported|requested|ordered|doctor|dr\.?\s|clinician|clinic|dob|date|specimen|sample|fasting|page\s+\d|end\s+of|note:|comment:|ref(?:erence)?\s*(?:interval|range)?:?|biochemistry|haematology|hematology|full\s+blood|lipid\s+(?:profile|panel|studies)|liver\s+function|kidney\s+function|thyroid\s+function|iron\s+studies|euc\b|lft\b|fbe\b|fbc\b)/i.test(
      s
    )
  ) {
    return true;
  }
  if (/^\d{1,2}\s+[a-z]{3,9}\s+\d{2,4}$/i.test(s) || /^\d{4}-\d{2}-\d{2}/.test(s)) {
    return true;
  }
  return false;
}

function isHeaderOrNoteLine(line) {
  const s = String(line || "").trim();
  if (isExplicitHeaderOrNoteLine(s)) return true;
  // Pure prose line with no numeric result anywhere
  if (!/\d/.test(s)) return true;
  return false;
}

function classifyUnrecognizedFreeLine(line, lookup) {
  const trimmed = String(line || "").trim();
  if (isExplicitHeaderOrNoteLine(trimmed)) {
    return {
      line: trimmed,
      kind: "header_or_note",
      hint: "Looks like a report heading, date, or lab note — safely skipped.",
    };
  }
  // Check if a known biomarker name appeared without a usable numeric reading
  const lower = trimmed.toLowerCase();
  for (const { alias, meta } of lookup.entries) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|[\\s,;|:/(\\[]|[sbpf]-)${escaped}(?=$|[\\s,;|:/()\\]\\-*])`, "i");
    if (re.test(lower)) {
      return {
        line: trimmed,
        kind: "missing_value",
        hint: `Recognised ${meta.name}, but no numeric result was found.`,
      };
    }
  }
  if (!/\d/.test(trimmed)) {
    return {
      line: trimmed,
      kind: "header_or_note",
      hint: "Looks like a report heading, date, or lab note — safely skipped.",
    };
  }
  return {
    line: trimmed,
    kind: "unknown",
    hint: "Not matched to one of the 30 biomarkers in the Genesis catalogue.",
  };
}

function parseFreeTextLine(line, lookup) {
  const trimmed = line.trim();
  if (!trimmed || /^#/.test(trimmed)) return null;

  // Locate earliest match of any alias in the line (preferring earliest position, then longest alias)
  const lower = trimmed.toLowerCase();
  let best = null;
  for (const { alias, meta, isExact } of lookup.entries) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|[\\s,;|:/(\\[]|[sbpf]-)${escaped}(?=$|[\\s,;|:/()\\]\\-*])`, "i");
    const m = re.exec(lower);
    if (!m) continue;
    // Compute start of the alias token itself
    const idx = lower.indexOf(alias, m.index);
    const end = idx + alias.length;
    if (
      !best ||
      idx < best.idx ||
      (idx === best.idx && alias.length > best.alias.length)
    ) {
      best = { alias, meta, idx, end, isExact };
    }
  }

  if (!best) return null;

  // Look in the remainder after the matched marker name for the result number + optional unit.
  // Preserve ASCII/Unicode minus/dash signs (even spaced, e.g. "Troponin –80" or "Troponin - 80")
  // so negative readings are strictly rejected, and parse thousands-grouped numbers ("1,200")
  // without silently truncating to the leading digit.
  const tail = trimmed.slice(best.end);
  const valMatch = tail.match(
    /^[\s:=|]*(?:\([^0-9)]{1,20}\)|\b(?:HIGH|LOW|H|L)\b)?[\s:=|]*(?:\([HLhl*]+\))?[\s:=|]*([<>]=?)?\s*([-−–—])?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?!\s*,[\s,]*\d)\s*(?:(?:\([HLhl*]+\)|\*)\s*)?([a-zA-Zµμ%/^0-9.*-]+(?:\/[a-zA-Z0-9.^2-]+)*)?/
  );
  if (!valMatch) return null;

  const qualifier = valMatch[1] || null;
  const sign = valMatch[2] ? -1 : 1;
  const rawVal = sign * Number(valMatch[3].replace(/,/g, ""));
  if (!Number.isFinite(rawVal)) return null;
  if (rawVal < 0) {
    return {
      rejected: true,
      kind: "invalid_value",
      reason: "negative concentration",
      hint: `Negative reading (${rawVal}) for ${best.meta.name} is physically impossible — verify the sign or unit.`,
      rawLine: trimmed,
      line: `${trimmed} (invalid negative value)`,
    };
  }

  let rawUnit = (valMatch[4] || "").trim();
  if (!rawUnit) {
    // Handle comma-separated unit tokens like "Troponin 1, ng/mL" without stealing a following marker name
    const afterNum = tail.slice(valMatch.index + valMatch[0].length);
    const commaUnitMatch = afterNum.match(/^\s*,\s*([a-zA-Zµμ%/^0-9.*-]+(?:\/[a-zA-Z0-9.^2-]+)*)/);
    if (commaUnitMatch) {
      const candidate = commaUnitMatch[1].replace(/[,;:)(\]]+$/g, "");
      if (candidate && !matchMarkerDetailed(candidate, lookup)) {
        rawUnit = candidate;
      }
    }
  }
  // Clean trailing punctuation or reference brackets accidentally attached
  rawUnit = rawUnit.replace(/[,;:)(\]]+$/g, "");
  // Ignore flag words mistaken as units (e.g., "H", "L", "High", "Low", "Ref", "Normal")
  if (/^(?:h|l|high|low|normal|ref|range|optimal|flagged)$/i.test(rawUnit)) {
    rawUnit = "";
  }

  const norm = normalizeToCanonicalSI(best.meta, rawVal, rawUnit);
  if (norm.rejected) {
    return {
      rejected: true,
      kind: "unsupported_unit",
      reason: norm.reason,
      hint: buildUnsupportedUnitHint(best.meta, rawUnit),
      rawLine: trimmed,
      line: `${trimmed} (unsupported unit)`,
    };
  }
  const qualCheck = evaluateQualifierSafety(best.meta, norm.value, qualifier);
  if (!qualCheck.accepted) {
    return {
      rejected: true,
      kind: "censored_limit",
      reason: qualCheck.reason,
      hint: buildCensoredLimitHint(qualifier, rawVal, rawUnit),
      rawLine: trimmed,
      line: `${trimmed} (${qualCheck.reason})`,
    };
  }

  const matchType = best.isExact && best.idx === 0 ? "exact" : "alias";
  return {
    code: best.meta.code,
    name: best.meta.name,
    rawValue: rawVal,
    qualifier,
    rawUnit: rawUnit || null,
    canonicalValue: norm.value,
    canonicalUnit: best.meta.si.unit,
    converted: norm.converted,
    conversionNote: norm.note,
    confidence: computeParseConfidence(matchType, norm),
    line: trimmed,
  };
}

function splitMultiMarkerFreeLine(line, lookup) {
  if (!/[,;]/.test(line)) return [line];
  const startsWithMarker = (frag) => {
    const clean = frag.trim().toLowerCase().replace(/^[sbpf]-/i, "");
    if (!clean || /^\d+(?:[.,]\d+)?(?:\s|$|[,;])/.test(clean)) return false;
    for (const { alias } of lookup.entries) {
      if (clean.startsWith(alias)) {
        const nextCh = clean[alias.length];
        if (!nextCh || /[\s:=|(\-]/.test(nextCh)) return true;
      }
    }
    return false;
  };
  const segs = [];
  let start = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "," || line[i] === ";") {
      const chunk = line.slice(start, i).trim();
      const rest = line.slice(i + 1);
      if (chunk && /\d/.test(chunk) && startsWithMarker(rest)) {
        segs.push(chunk);
        start = i + 1;
      }
    }
  }
  const tail = line.slice(start).trim();
  if (tail) segs.push(tail);
  return segs.length ? segs : [line];
}

/**
 * Parse CSV, TSV, JSON, or messy Australian/US pasted pathology text into canonical SI values.
 */
export function parseLabInputText(rawText, knowledge) {
  const values = {};
  const qualifiers = {};
  const detected = [];
  const unrecognized = [];
  const unrecognizedDetailed = [];

  if (!rawText || typeof rawText !== "string" || !rawText.trim()) {
    return { values, qualifiers, detected, unrecognized, unrecognizedDetailed };
  }

  const lookup = buildAliasLookup(knowledge);
  const text = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();

  // 1. JSON format
  if (text.startsWith("{") || text.startsWith("[")) {
    try {
      let parsed = JSON.parse(text);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        if (parsed.blood_panel && typeof parsed.blood_panel === "object") {
          parsed = parsed.blood_panel;
        } else if (parsed.values && typeof parsed.values === "object") {
          parsed = parsed.values;
        }
      }

      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || typeof item !== "object") {
            const lineStr = String(item);
            unrecognized.push(lineStr);
            unrecognizedDetailed.push({
              line: lineStr,
              kind: "unknown",
              hint: "Expected a JSON object with biomarker and value fields.",
            });
            continue;
          }
          const rawName = item.biomarker || item.name || item.code || item.test || item.marker || "";
          const matched = matchMarkerDetailed(rawName, lookup);
          const meta = matched ? matched.meta : null;
          const cell = parseRawNumericCell(item.value !== undefined ? item.value : item.result);
          if (!meta || !cell.valid) {
            const lineStr = JSON.stringify(item);
            unrecognized.push(lineStr);
            unrecognizedDetailed.push({
              line: lineStr,
              kind: meta && !cell.valid ? "missing_value" : "unknown",
              hint: meta
                ? `Recognised ${meta.name}, but no numeric result was found.`
                : "Not matched to one of the 30 biomarkers in the Genesis catalogue.",
            });
            continue;
          }
          if (cell.value < 0) {
            const lineStr = `${rawName || meta.code} ${cell.value} ${item.unit || item.units || ""}`.trim();
            unrecognized.push(`${lineStr} (invalid negative value)`);
            unrecognizedDetailed.push({
              line: lineStr,
              kind: "invalid_value",
              hint: `Negative reading (${cell.value}) for ${meta.name} is physically impossible — verify the sign or unit.`,
            });
            continue;
          }
          const rawUnit = item.unit || item.units || "";
          const norm = normalizeToCanonicalSI(meta, cell.value, rawUnit);
          if (norm.rejected) {
            unrecognized.push(`${rawName || meta.code} ${cell.value} ${rawUnit} (unsupported unit)`);
            unrecognizedDetailed.push({
              line: `${rawName || meta.code} ${cell.value} ${rawUnit}`.trim(),
              kind: "unsupported_unit",
              hint: buildUnsupportedUnitHint(meta, rawUnit),
            });
            continue;
          }
          const qualCheck = evaluateQualifierSafety(meta, norm.value, cell.qualifier);
          if (!qualCheck.accepted) {
            unrecognized.push(`${rawName || meta.code} ${cell.qualifier}${cell.value} ${rawUnit} (${qualCheck.reason})`.trim());
            unrecognizedDetailed.push({
              line: `${rawName || meta.code} ${cell.qualifier}${cell.value} ${rawUnit}`.trim(),
              kind: "censored_limit",
              hint: buildCensoredLimitHint(cell.qualifier, cell.value, rawUnit),
            });
            continue;
          }
          values[meta.code] = norm.value;
          if (cell.qualifier) qualifiers[meta.code] = cell.qualifier;
          else delete qualifiers[meta.code];
          detected.push({
            code: meta.code,
            name: meta.name,
            rawValue: cell.value,
            qualifier: cell.qualifier,
            rawUnit: rawUnit || null,
            canonicalValue: norm.value,
            canonicalUnit: meta.si.unit,
            converted: norm.converted,
            conversionNote: norm.note,
            confidence: computeParseConfidence(matched.matchType, norm),
            line: JSON.stringify(item),
          });
        }
        return { values, qualifiers, detected, unrecognized, unrecognizedDetailed };
      }

      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          const matched = matchMarkerDetailed(k, lookup);
          const meta = matched ? matched.meta : null;
          if (!meta) {
            const lineStr = `${k}: ${JSON.stringify(v)}`;
            unrecognized.push(lineStr);
            unrecognizedDetailed.push({
              line: lineStr,
              kind: "unknown",
              hint: "Not matched to one of the 30 biomarkers in the Genesis catalogue.",
            });
            continue;
          }
          let cell;
          let rawUnit = "";
          if (v && typeof v === "object") {
            cell = parseRawNumericCell(v.value !== undefined ? v.value : v.result);
            rawUnit = v.unit || v.units || "";
          } else {
            cell = parseRawNumericCell(v);
          }
          if (!cell.valid) {
            const lineStr = `${k}: ${JSON.stringify(v)}`;
            unrecognized.push(lineStr);
            unrecognizedDetailed.push({
              line: lineStr,
              kind: "missing_value",
              hint: `Recognised ${meta.name}, but no numeric result was found.`,
            });
            continue;
          }
          if (cell.value < 0) {
            const lineStr = `${k} ${cell.value} ${rawUnit}`.trim();
            unrecognized.push(`${lineStr} (invalid negative value)`);
            unrecognizedDetailed.push({
              line: lineStr,
              kind: "invalid_value",
              hint: `Negative reading (${cell.value}) for ${meta.name} is physically impossible — verify the sign or unit.`,
            });
            continue;
          }
          const norm = normalizeToCanonicalSI(meta, cell.value, rawUnit);
          if (norm.rejected) {
            unrecognized.push(`${k} ${cell.value} ${rawUnit} (unsupported unit)`);
            unrecognizedDetailed.push({
              line: `${k} ${cell.value} ${rawUnit}`.trim(),
              kind: "unsupported_unit",
              hint: buildUnsupportedUnitHint(meta, rawUnit),
            });
            continue;
          }
          const qualCheck = evaluateQualifierSafety(meta, norm.value, cell.qualifier);
          if (!qualCheck.accepted) {
            unrecognized.push(`${k} ${cell.qualifier}${cell.value} ${rawUnit} (${qualCheck.reason})`.trim());
            unrecognizedDetailed.push({
              line: `${k} ${cell.qualifier}${cell.value} ${rawUnit}`.trim(),
              kind: "censored_limit",
              hint: buildCensoredLimitHint(cell.qualifier, cell.value, rawUnit),
            });
            continue;
          }
          values[meta.code] = norm.value;
          if (cell.qualifier) qualifiers[meta.code] = cell.qualifier;
          else delete qualifiers[meta.code];
          detected.push({
            code: meta.code,
            name: meta.name,
            rawValue: cell.value,
            qualifier: cell.qualifier,
            rawUnit: rawUnit || null,
            canonicalValue: norm.value,
            canonicalUnit: meta.si.unit,
            converted: norm.converted,
            conversionNote: norm.note,
            confidence: computeParseConfidence(matched.matchType, norm),
            line: `${k}: ${JSON.stringify(v)}`,
          });
        }
        return { values, qualifiers, detected, unrecognized, unrecognizedDetailed };
      }
    } catch {
      // Fall through to line-based parser if malformed JSON
    }
  }

  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { values, qualifiers, detected, unrecognized, unrecognizedDetailed };

  // 2. Check for structured CSV or TSV with header row
  const firstLine = lines[0];
  const delim = firstLine.includes("\t") ? "\t" : firstLine.includes(",") ? "," : null;
  if (delim) {
    const headers = splitDelimitedLine(firstLine, delim).map((h) => h.toLowerCase());
    const nameIdx = headers.findIndex((h) =>
      /^(biomarker|test|analyte|marker|name|code|parameter|assay)$/i.test(h)
    );
    const valIdx = headers.findIndex((h) => /^(value|result|level|reading|measurement)$/i.test(h));
    const unitIdx = headers.findIndex((h) => /^(unit|units)$/i.test(h));

    if (nameIdx !== -1 && valIdx !== -1) {
      for (let i = 1; i < lines.length; i++) {
        const cols = splitDelimitedLine(lines[i], delim);
        // Reject CSV rows with unexpected extra non-empty columns (e.g. unquoted thousands comma "Troponin,1,200")
        if (delim === "," && cols.length > headers.length && cols.slice(headers.length).some((c) => c.trim() !== "")) {
          unrecognized.push(`${lines[i]} (malformed comma-separated value)`);
          unrecognizedDetailed.push({
            line: lines[i],
            kind: "invalid_value",
            hint: 'Extra comma in CSV row — quote thousands-separated numbers (e.g. "1,200") or remove the comma.',
          });
          continue;
        }
        const rawName = cols[nameIdx] || "";
        const valCell = (cols[valIdx] || "").trim();
        const rawUnit = unitIdx !== -1 ? (cols[unitIdx] || "").trim() : "";

        const matched = matchMarkerDetailed(rawName, lookup);
        const meta = matched ? matched.meta : null;
        const mNum = valCell.match(/^([<>]=?)?\s*([-−–—])?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)$/);
        if (!meta || !mNum) {
          unrecognized.push(lines[i]);
          if (meta && !mNum) {
            unrecognizedDetailed.push({
              line: lines[i],
              kind: "missing_value",
              hint: `Recognised ${meta.name}, but no numeric result was found.`,
            });
          } else if (isHeaderOrNoteLine(lines[i])) {
            unrecognizedDetailed.push({
              line: lines[i],
              kind: "header_or_note",
              hint: "Looks like a report heading, date, or lab note — safely skipped.",
            });
          } else {
            unrecognizedDetailed.push({
              line: lines[i],
              kind: "unknown",
              hint: "Not matched to one of the 30 biomarkers in the Genesis catalogue.",
            });
          }
          continue;
        }
        const qualifier = mNum[1] || null;
        const sign = mNum[2] ? -1 : 1;
        const rawVal = sign * Number(mNum[3].replace(/,/g, ""));
        if (rawVal < 0) {
          const lineStr = `${rawName} ${valCell} ${rawUnit}`.trim();
          unrecognized.push(`${lineStr} (invalid negative value)`);
          unrecognizedDetailed.push({
            line: lineStr,
            kind: "invalid_value",
            hint: `Negative reading (${rawVal}) for ${meta.name} is physically impossible — verify the sign or unit.`,
          });
          continue;
        }
        const norm = normalizeToCanonicalSI(meta, rawVal, rawUnit);
        if (norm.rejected) {
          unrecognized.push(`${rawName} ${valCell} ${rawUnit} (unsupported unit)`.trim());
          unrecognizedDetailed.push({
            line: `${rawName} ${valCell} ${rawUnit}`.trim(),
            kind: "unsupported_unit",
            hint: buildUnsupportedUnitHint(meta, rawUnit),
          });
          continue;
        }
        const qualCheck = evaluateQualifierSafety(meta, norm.value, qualifier);
        if (!qualCheck.accepted) {
          unrecognized.push(`${rawName} ${valCell} ${rawUnit} (${qualCheck.reason})`.trim());
          unrecognizedDetailed.push({
            line: `${rawName} ${valCell} ${rawUnit}`.trim(),
            kind: "censored_limit",
            hint: buildCensoredLimitHint(qualifier, rawVal, rawUnit),
          });
          continue;
        }
        values[meta.code] = norm.value;
        if (qualifier) qualifiers[meta.code] = qualifier;
        else delete qualifiers[meta.code];
        detected.push({
          code: meta.code,
          name: meta.name,
          rawValue: rawVal,
          qualifier,
          rawUnit: rawUnit || null,
          canonicalValue: norm.value,
          canonicalUnit: meta.si.unit,
          converted: norm.converted,
          conversionNote: norm.note,
          confidence: computeParseConfidence(matched.matchType, norm),
          line: lines[i],
        });
      }
      return { values, qualifiers, detected, unrecognized, unrecognizedDetailed };
    }
  }

  // 3. Free-text Australian / US pathology line-by-line parser (with multi-marker comma/semicolon splitting)
  for (const rawLine of lines) {
    for (const line of splitMultiMarkerFreeLine(rawLine, lookup)) {
      const hit = parseFreeTextLine(line, lookup);
      if (hit && !hit.rejected) {
        values[hit.code] = hit.canonicalValue;
        if (hit.qualifier) qualifiers[hit.code] = hit.qualifier;
        else delete qualifiers[hit.code];
        detected.push(hit);
      } else if (hit && hit.rejected) {
        unrecognized.push(hit.line);
        unrecognizedDetailed.push({
          line: hit.rawLine || hit.line,
          kind: hit.kind || "unknown",
          hint: hit.hint || hit.reason || "Could not parse this measurement.",
        });
      } else {
        unrecognized.push(line);
        unrecognizedDetailed.push(classifyUnrecognizedFreeLine(line, lookup));
      }
    }
  }

  return { values, qualifiers, detected, unrecognized, unrecognizedDetailed };
}

/**
 * Build a concise, non-diagnostic Markdown brief for a GP / clinician appointment.
 */
export function buildClinicianBriefMarkdown(report, profile = {}, unitSystem = "si") {
  if (!report) return "";
  const dispSys = normalizeUnitSystem(unitSystem || report.displayUnitSystem || "si");
  const prof = { ...(report.profile || {}), ...(profile || {}) };
  const ageStr = prof.age ? `${prof.age}y` : "Age unspecified";
  const sexStr = prof.sex && prof.sex !== "unspecified" ? prof.sex : "Sex unspecified";
  const dateStr = new Date().toISOString().slice(0, 10);

  const lines = [];
  lines.push("# Blood Panel Discussion Brief (Genesis Blood Intelligence)");
  lines.push(`**Profile:** ${ageStr} · ${sexStr}${prof.context ? ` · ${prof.context}` : ""}  `);
  lines.push(`**Units:** ${dispSys.toUpperCase()} · **Prepared:** ${dateStr}`);
  lines.push("");
  lines.push(`> **Educational Note (Non-Diagnostic):** ${report.disclaimer || DEFAULT_DISCLAIMER}`);
  lines.push("");

  // Urgent red-flag section
  if (report.criticalAlerts && report.criticalAlerts.length > 0) {
    lines.push("## Priority Items for Prompt Clinician Review");
    for (const alert of report.criticalAlerts) {
      lines.push(`- **${alert.name} (${alert.displayFormatted}) — ${alert.label}:** ${alert.headline}`);
    }
    lines.push("");
  }

  // Summary snapshot
  const sc = report.summaryCounts || {};
  lines.push("## Panel Snapshot");
  lines.push(
    `- **Markers evaluated:** ${sc.total || 0} (${sc.optimal || 0} optimal · ${sc.watch || 0} watch · ${sc.attention || 0} outside lab range · ${sc.critical || 0} critical)`
  );
  lines.push("");

  // Out-of-optimal markers table
  const flagged = (report.evaluatedMarkers || []).filter((m) => m.severity !== "optimal");
  if (flagged.length > 0) {
    lines.push("## Markers Outside Optimal Zone");
    lines.push("| Marker | Result | Optimal Band | Status |");
    lines.push("| --- | --- | --- | --- |");
    for (const m of flagged) {
      const unitInfo = dispSys === "us" ? m.us || { unit: m.displayUnit, decimals: m.displayDecimals } : m.si || { unit: m.canonicalUnit, decimals: 2 };
      const dispVal = convertValue(m.code, m.canonicalValue, report.canonicalUnitSystem || "si", dispSys, m);
      const dispBand = convertBand(m, m.band, report.canonicalUnitSystem || "si", dispSys);
      const dec = unitInfo?.decimals ?? 1;
      const uLabel = unitInfo?.unit || m.canonicalUnit;
      const valText = `${formatValue(dispVal, dec)} ${uLabel}`;
      const bandText = dispBand
        ? formatBandRange(dispBand, m, dispSys, {
            kind: "optimal",
            includeUnit: true,
            decimals: dec,
            unit: uLabel,
            alreadyConverted: true,
          })
        : "—";
      lines.push(`| ${m.name} | ${valText} | ${bandText} | ${m.label} |`);
    }
    lines.push("");
  } else {
    lines.push("## Markers Outside Optimal Zone");
    lines.push("All evaluated biomarkers sit comfortably within their sex-specific optimal zones.");
    lines.push("");
  }

  // Derived indices
  if (report.derivedIndices && report.derivedIndices.length > 0) {
    lines.push("## Derived Clinical Indices");
    for (const idx of report.derivedIndices) {
      const fmtIdx = formatDerivedIndexValue(idx, dispSys);
      if (idx.uninterpretable) {
        lines.push(
          `- **${idx.name}:** ${fmtIdx.formatted}${fmtIdx.unit ? ` ${fmtIdx.unit}` : ""} _(not graded — non-fasted draw)_ — ${idx.interpretation}`
        );
      } else {
        lines.push(
          `- **${idx.name}:** ${fmtIdx.formatted}${fmtIdx.unit ? ` ${fmtIdx.unit}` : ""} _(target ${fmtIdx.optimalRange})_ — ${idx.interpretation}`
        );
      }
    }
    lines.push("");
  }

  // Cross-marker patterns
  if (report.patterns && report.patterns.length > 0) {
    lines.push("## Cross-Marker Physiological Patterns");
    for (const p of report.patterns) {
      lines.push(`- **${p.title}** (${p.markers.join(", ")}): ${p.summary}`);
      if (p.clinicianAction) {
        lines.push(`  - _Next step:_ ${p.clinicianAction}`);
      }
    }
    lines.push("");
  }

  // Practical questions for the GP
  lines.push("## Suggested Questions for My Clinician");
  const questions = [];
  const seenQ = new Set();
  for (const m of flagged) {
    const qs = m.clinician_questions || [];
    for (const q of qs) {
      if (!seenQ.has(q)) {
        seenQ.add(q);
        questions.push(q);
      }
    }
  }
  if (questions.length === 0) {
    lines.push("- How do these results compare with my prior longitudinal baselines?");
    lines.push("- What screening interval makes sense given my age, symptoms, and family history?");
    lines.push("- Are any additional baseline tests (e.g., Lp(a), ApoB, Cystatin C, or uACR) worth adding next visit?");
  } else {
    for (const q of questions.slice(0, 6)) {
      lines.push(`- ${q}`);
    }
  }

  return lines.join("\n").trim() + "\n";
}
