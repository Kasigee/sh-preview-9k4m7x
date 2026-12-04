/**
 * Genesis Blood Intelligence — Pure-JS Clinical Lab Analysis Engine
 * =================================================================
 * Zero-dependency ES module compatible with modern browsers and Node.js.
 * Canonical storage & evaluation unit system: SI ("si").
 *
 * Exports:
 *  - convertValue(code, val, fromUnitSystem, toUnitSystem, meta)
 *  - formatValue(val, decimals)
 *  - getReferenceBand(meta, sex)
 *  - evaluateMarker(meta, canonicalVal, sex)
 *  - computeDerivedIndices(canonicalValues, profile)
 *  - detectCrossMarkerPatterns(evaluatedMarkers, derivedIndices)
 *  - evaluatePanel(rawCanonicalPanel, profile, knowledge, displayUnitSystem)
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

/**
 * Evaluate a single biomarker value (in canonical SI units) against its sex-aware reference band.
 */
export function evaluateMarker(meta, canonicalVal, sex = "default") {
  if (!meta) throw new Error("evaluateMarker requires biomarker metadata");
  const val = Number(canonicalVal);
  if (!Number.isFinite(val)) {
    throw new Error(`Invalid numeric value for ${meta.code}: ${canonicalVal}`);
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
export function computeDerivedIndices(canonicalValues = {}, profile = {}) {
  const vals = canonicalValues || {};
  const indices = [];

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
    indices.push({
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
    });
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
    indices.push({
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
    });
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
    indices.push({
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
    });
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
      clinicianAction:
        "Discuss full iron studies (transferrin saturation), underlying iron-loss or absorption causes, and supervised repletion with your GP.",
    });
  }

  // 3. Cardiometabolic & ApoB–Insulin Resistance Axis
  const lipidFlags = ["APOB", "LDL_C", "TRIGLYCERIDES"].filter((c) => isStrictHigh(c));
  if (isStrictLow("HDL_C")) lipidFlags.push("HDL_C");
  const glycemicFlags = ["HBA1C", "FASTING_GLUCOSE", "FASTING_INSULIN"].filter((c) => isStrictHigh(c));
  const homaHigh = byIdx.HOMA_IR && byIdx.HOMA_IR.value >= 2.5;
  const tygHigh = byIdx.TYG_INDEX && byIdx.TYG_INDEX.value >= 8.7;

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
export function evaluatePanel(rawCanonicalPanel = {}, profile = {}, knowledge, displayUnitSystem = "si") {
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

  for (const meta of knowledge.biomarkers) {
    const raw = rawCanonicalPanel[meta.code];
    if (
      raw === null ||
      raw === undefined ||
      typeof raw === "boolean" ||
      String(raw).trim() === "" ||
      !Number.isFinite(Number(raw))
    ) {
      continue;
    }
    const cVal = Number(raw);
    canonicalClean[meta.code] = cVal;
    const ev = evaluateMarker(meta, cVal, sex);
    const dispMeta = dispSys === "us" ? meta.us : meta.si;
    const dispVal = convertValue(meta.code, cVal, canonSys, dispSys, meta);
    const dispBand = convertBand(meta, ev.band, canonSys, dispSys);

    evaluatedMarkers.push({
      ...ev,
      displayUnitSystem: dispSys,
      displayValue: roundTo(dispVal, dispMeta.decimals + 1),
      displayUnit: dispMeta.unit,
      displayDecimals: dispMeta.decimals,
      displayFormatted: formatValue(dispVal, dispMeta.decimals),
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

  const derivedIndices = computeDerivedIndices(canonicalClean, cleanProfile);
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

// ─── INPUT PARSER (CSV, TSV, JSON, Australian & US Pasted Pathology) ────────

function buildAliasLookup(knowledge) {
  const entries = [];
  for (const meta of knowledge.biomarkers || []) {
    const names = new Set([
      meta.code.toLowerCase(),
      meta.code.toLowerCase().replace(/_/g, " "),
      meta.name.toLowerCase(),
      meta.short_name.toLowerCase(),
      ...(meta.aliases || []).map((a) => a.toLowerCase()),
    ]);
    for (const alias of names) {
      entries.push({ alias: alias.trim(), meta });
    }
  }
  // Longest alias first prevents short tokens like "cr" matching inside "creatinine" or "hscrp"
  entries.sort((a, b) => b.alias.length - a.alias.length);
  const exactMap = new Map(entries.map((e) => [e.alias, e.meta]));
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
      return { value: roundTo(val * 10, 1), converted: true, note: "assumed g/dL -> g/L" };
    }
    if (code === "ALBUMIN" && val >= 1.5 && val <= 6.5) {
      return { value: roundTo(val * 10, 1), converted: true, note: "assumed g/dL -> g/L" };
    }
    if (code === "FASTING_GLUCOSE" && val >= 35) {
      return { value: roundTo(val / 18.0182, 2), converted: true, note: "assumed mg/dL -> mmol/L" };
    }
    if (code === "APOB" && val >= 15) {
      return { value: roundTo(val / 100, 2), converted: true, note: "assumed mg/dL -> g/L" };
    }
    if ((code === "LDL_C" || code === "HDL_C") && val >= 15) {
      return { value: roundTo(val / 38.67, 2), converted: true, note: "assumed mg/dL -> mmol/L" };
    }
    if (code === "TRIGLYCERIDES" && val >= 20) {
      return { value: roundTo(val / 88.57, 2), converted: true, note: "assumed mg/dL -> mmol/L" };
    }
    if (code === "CREATININE" && val > 0 && val < 15) {
      return { value: roundTo(val * 88.42, 0), converted: true, note: "assumed mg/dL -> umol/L" };
    }
    if (code === "HBA1C" && val >= 20) {
      return { value: roundTo(val / 10.929 + 2.15, 1), converted: true, note: "assumed IFCC mmol/mol -> %" };
    }
    return { value: val, converted: false, note: "canonical SI" };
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
    (siU === "ml/min/1.73m2" && (u === "ml/min/1.73m2" || u === "ml/min/1.73m^2" || u === "ml/min")) ||
    (siU === "miu/l" && (u === "miu/l" || u === "mu/l" || u === "uiu/ml" || u === "uu/ml")) ||
    (siU === "10^9/l" &&
      (u === "10^9/l" || u === "x10^9/l" || u === "x109/l" || u === "10*9/l" || u === "g/l"));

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
  const openUpper = bands.every((b) => b.critical_high === null || b.critical_high === undefined);

  if (qualifier === "<" || qualifier === "<=") {
    if (canonicalVal <= minOptimalMax && (openLower || canonicalVal >= maxOptimalMin)) {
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
    const m = trimmed.match(/^([<>]=?)?\s*(-?\d+(?:\.\d+)?)$/);
    if (!m) return { valid: false };
    const num = Number(m[2]);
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

function matchMarkerByName(rawName, lookup) {
  const cleaned = String(rawName || "")
    .trim()
    .toLowerCase()
    .replace(/^[sbpf]-/i, "") // Australian pathology prefixes: S-Ferritin, B-Haemoglobin
    .replace(/\s*\((?:h|l|high|low|fasting|serum|plasma|blood)\)\s*/gi, " ")
    .replace(/[:\-–—|]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return null;
  if (lookup.exactMap.has(cleaned)) return lookup.exactMap.get(cleaned);

  // Also try raw lowercase without prefix strip (e.g. "s-ferritin")
  const rawLow = String(rawName || "").trim().toLowerCase();
  if (lookup.exactMap.has(rawLow)) return lookup.exactMap.get(rawLow);

  // Word-boundary scan (longest alias first)
  for (const { alias, meta } of lookup.entries) {
    if (alias.length < 3) continue;
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
    if (re.test(cleaned)) return meta;
  }
  return null;
}

function parseFreeTextLine(line, lookup) {
  const trimmed = line.trim();
  if (!trimmed || /^#/.test(trimmed)) return null;

  // Locate earliest match of any alias in the line (preferring earliest position, then longest alias)
  const lower = trimmed.toLowerCase();
  let best = null;
  for (const { alias, meta } of lookup.entries) {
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
      best = { alias, meta, idx, end };
    }
  }

  if (!best) return null;

  // Look in the remainder after the matched marker name for the result number + optional unit
  const tail = trimmed.slice(best.end);
  // Strip optional short non-numeric parenthetical qualifier (e.g., "(hs)", "(B)", "(Serum)", "(H)") and separators
  const valMatch = tail.match(
    /^[\s:=–—\-|]*(?:\([^0-9)]{1,20}\)|\b(?:HIGH|LOW|H|L)\b)?[\s:=–—\-|]*(?:\([HLhl*]+\))?[\s:=–—\-|]*([<>]=?)?\s*(-?\d+(?:\.\d+)?)\s*(?:(?:\([HLhl*]+\)|\*)\s*)?([a-zA-Zµμ%/^0-9.*-]+(?:\/[a-zA-Z0-9.^2-]+)*)?/
  );
  if (!valMatch) return null;

  const qualifier = valMatch[1] || null;
  const rawVal = Number(valMatch[2]);
  if (!Number.isFinite(rawVal)) return null;

  let rawUnit = (valMatch[3] || "").trim();
  // Clean trailing punctuation or reference brackets accidentally attached
  rawUnit = rawUnit.replace(/[,;:)(\]]+$/g, "");
  // Ignore flag words mistaken as units (e.g., "H", "L", "High", "Low", "Ref", "Normal")
  if (/^(?:h|l|high|low|normal|ref|range|optimal|flagged)$/i.test(rawUnit)) {
    rawUnit = "";
  }

  const norm = normalizeToCanonicalSI(best.meta, rawVal, rawUnit);
  if (norm.rejected) {
    return { rejected: true, reason: norm.reason, line: `${trimmed} (unsupported unit)` };
  }
  const qualCheck = evaluateQualifierSafety(best.meta, norm.value, qualifier);
  if (!qualCheck.accepted) {
    return { rejected: true, reason: qualCheck.reason, line: `${trimmed} (${qualCheck.reason})` };
  }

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
    line: trimmed,
  };
}

/**
 * Parse CSV, TSV, JSON, or messy Australian/US pasted pathology text into canonical SI values.
 */
export function parseLabInputText(rawText, knowledge) {
  const values = {};
  const detected = [];
  const unrecognized = [];

  if (!rawText || typeof rawText !== "string" || !rawText.trim()) {
    return { values, detected, unrecognized };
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
            unrecognized.push(String(item));
            continue;
          }
          const rawName = item.biomarker || item.name || item.code || item.test || item.marker || "";
          const meta = matchMarkerByName(rawName, lookup);
          const cell = parseRawNumericCell(item.value !== undefined ? item.value : item.result);
          if (!meta || !cell.valid) {
            unrecognized.push(JSON.stringify(item));
            continue;
          }
          const rawUnit = item.unit || item.units || "";
          const norm = normalizeToCanonicalSI(meta, cell.value, rawUnit);
          if (norm.rejected) {
            unrecognized.push(`${rawName || meta.code} ${cell.value} ${rawUnit} (unsupported unit)`);
            continue;
          }
          const qualCheck = evaluateQualifierSafety(meta, norm.value, cell.qualifier);
          if (!qualCheck.accepted) {
            unrecognized.push(`${rawName || meta.code} ${cell.qualifier}${cell.value} ${rawUnit} (${qualCheck.reason})`.trim());
            continue;
          }
          values[meta.code] = norm.value;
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
            line: JSON.stringify(item),
          });
        }
        return { values, detected, unrecognized };
      }

      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          const meta = matchMarkerByName(k, lookup);
          if (!meta) {
            unrecognized.push(`${k}: ${JSON.stringify(v)}`);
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
            unrecognized.push(`${k}: ${JSON.stringify(v)}`);
            continue;
          }
          const norm = normalizeToCanonicalSI(meta, cell.value, rawUnit);
          if (norm.rejected) {
            unrecognized.push(`${k} ${cell.value} ${rawUnit} (unsupported unit)`);
            continue;
          }
          const qualCheck = evaluateQualifierSafety(meta, norm.value, cell.qualifier);
          if (!qualCheck.accepted) {
            unrecognized.push(`${k} ${cell.qualifier}${cell.value} ${rawUnit} (${qualCheck.reason})`.trim());
            continue;
          }
          values[meta.code] = norm.value;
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
            line: `${k}: ${JSON.stringify(v)}`,
          });
        }
        return { values, detected, unrecognized };
      }
    } catch {
      // Fall through to line-based parser if malformed JSON
    }
  }

  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { values, detected, unrecognized };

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
        const rawName = cols[nameIdx] || "";
        const valCell = (cols[valIdx] || "").trim();
        const rawUnit = unitIdx !== -1 ? (cols[unitIdx] || "").trim() : "";

        const meta = matchMarkerByName(rawName, lookup);
        const mNum = valCell.match(/^([<>]=?)?\s*(-?\d+(?:\.\d+)?)$/);
        if (!meta || !mNum) {
          unrecognized.push(lines[i]);
          continue;
        }
        const qualifier = mNum[1] || null;
        const rawVal = Number(mNum[2]);
        const norm = normalizeToCanonicalSI(meta, rawVal, rawUnit);
        if (norm.rejected) {
          unrecognized.push(`${rawName} ${valCell} ${rawUnit} (unsupported unit)`.trim());
          continue;
        }
        const qualCheck = evaluateQualifierSafety(meta, norm.value, qualifier);
        if (!qualCheck.accepted) {
          unrecognized.push(`${rawName} ${valCell} ${rawUnit} (${qualCheck.reason})`.trim());
          continue;
        }
        values[meta.code] = norm.value;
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
          line: lines[i],
        });
      }
      return { values, detected, unrecognized };
    }
  }

  // 3. Free-text Australian / US pathology line-by-line parser
  for (const line of lines) {
    const hit = parseFreeTextLine(line, lookup);
    if (hit && !hit.rejected) {
      values[hit.code] = hit.canonicalValue;
      detected.push(hit);
    } else if (hit && hit.rejected) {
      unrecognized.push(hit.line);
    } else {
      unrecognized.push(line);
    }
  }

  return { values, detected, unrecognized };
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
        ? `${formatValue(dispBand.optimal_min, dec)}–${formatValue(dispBand.optimal_max, dec)} ${uLabel}`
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
      lines.push(
        `- **${idx.name}:** ${formatValue(idx.value, idx.decimals)} ${idx.unit} _(target ${idx.optimalRange})_ — ${idx.interpretation}`
      );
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
