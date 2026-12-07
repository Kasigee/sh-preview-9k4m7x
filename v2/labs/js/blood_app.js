/**
 * Genesis Blood Intelligence — page controller.
 * =============================================
 * Boots from ./data/blood_knowledge.json, evaluates panels with blood_engine.js, draws graphics
 * with blood_viz.js, and renders into the markup contract in ../DESIGN_SPEC.md.
 * Everything runs locally: after the knowledge file loads, the only requests are the optional
 * same-origin sample CSV (on click) and links the user opens.
 */

import {
  evaluatePanel,
  evaluateMarker,
  getReferenceBand,
  parseLabInputText,
  convertValue,
  comparePanels,
  prioritizeMarkers,
  getDerivedIndexDetail,
  formatBandRange,
  formatDerivedIndexValue,
} from "./blood_engine.js";
import {
  computeSpectrumGeometry,
  renderSpectrumSVG,
  renderSpectrumScaleHTML,
  renderSpectrumFlagHTML,
  renderSpectrumLegendHTML,
  renderSpectrumRangeSummaryHTML,
  renderSystemsConstellationSVG,
} from "./blood_viz.js";

// ─── Constants ──────────────────────────────────────────────────────────────

const LS_THEME = "thp-v2-theme";
const LS_UNITS = "thp-labs-units";
const SS_USER = "gbi-user-panel";
const SS_USER_BASELINE = "gbi-user-baseline";
const SS_PERSONA = "gbi-persona";
const SS_UNLOCKED = "gbi-unlocked-snapshots";
const SS_PINS = "gbi-pinned-questions";
const SS_EXCLUDED = "gbi-excluded-questions";
const SS_GP_NOTE = "gbi-gp-note";

const SYSTEM_ORDER = [
  "cardiovascular_lipids",
  "metabolic_glycemic",
  "iron_hematology",
  "inflammation",
  "kidney_renal",
  "liver_hepatobiliary",
  "thyroid_stress",
  "muscle_bone_micro",
];

const SYSTEM_NAMES = {
  cardiovascular_lipids: "Heart and lipids",
  metabolic_glycemic: "Metabolic",
  iron_hematology: "Iron and blood",
  inflammation: "Inflammation",
  kidney_renal: "Kidney",
  liver_hepatobiliary: "Liver",
  thyroid_stress: "Thyroid and stress",
  muscle_bone_micro: "Muscle, bone and micronutrients",
};

// Compact cell labels for the 9-column systems strip (prevents 3-line wrapping).
const SYSTEM_STRIP_NAMES = {
  cardiovascular_lipids: "Heart & lipids",
  metabolic_glycemic: "Metabolic",
  iron_hematology: "Iron & blood",
  inflammation: "Inflammation",
  kidney_renal: "Kidney",
  liver_hepatobiliary: "Liver",
  thyroid_stress: "Thyroid & stress",
  muscle_bone_micro: "Muscle & vitamins",
};

// Shorter nouns for the generated headline (kept under ~60 characters).
const HEADLINE_NAMES = {
  cardiovascular_lipids: "Lipids",
  metabolic_glycemic: "Blood sugar",
  iron_hematology: "Iron and blood",
  inflammation: "Inflammation",
  kidney_renal: "Kidney function",
  liver_hepatobiliary: "Liver enzymes",
  thyroid_stress: "Thyroid and stress",
  muscle_bone_micro: "Muscle and vitamins",
};

const PERSONA_LABELS = {
  ENDURANCE_ATHLETE: "Endurance athlete",
  CARDIOMETABOLIC_DRIFT: "Cardiometabolic drift",
  OPTIMAL_BASELINE: "Balanced baseline",
  CLINICAL_SAFETY_DEMO: "Urgent review demo",
};

const PERSONA_CONTEXT = {
  ENDURANCE_ATHLETE: "Heavy training block",
  CARDIOMETABOLIC_DRIFT: "Annual screening",
  OPTIMAL_BASELINE: "Routine baseline",
  CLINICAL_SAFETY_DEMO: "Synthetic demo",
};

let PERSONAL_SNAPSHOTS = null;
const ENCRYPTED_PERSONAL_SNAPSHOTS = {"v":1,"alg":"AES-256-GCM","kdf":"PBKDF2-SHA256","iter":600000,"salt":"OvAvp1IOtucaoO/csa5Whg==","iv":"ku0hGtQ1WFxY4+1y","ct":"WGQ84RhCubXV1n+XNldp7mjiriJxwNgMA/ZCoBBR4H2CCnlmEAZ0CZHrsr9EFJF6Buo+fhDYycKr1Y2rQN/hu1zAEedSIsYX6OMk7Cvm7XGSkG5PgfAFNr2JX8HFg+Mm9SMjx+c5yN4k83nMcAqnNRodxqctydOG2wifBVy/8ErPQGEZGwD4GpGnzBak95x5VXNu7khfRjgmS3e9uWkCHYR09/jQ8U5K9VAyd0Z2gqiauPHGdx4zl9/p6LpZujtAfwc8t7TijfOEkk4bAUeFa1EZtAiB7VlKuwsng5tYp8ADCGE/7NUfPT8i+rseZHvuk+xhEasaVLjUUh4Wyn1Bh5B/DoodrfXBdfT3GxgoKcYBz+NapIte535wCk9lbsAcp9vttFkTEtTOG7WRQT4sCqs3HRQNT03Wh4NyXTN5omoAUEfUtw0JwxygEhcGTFjgzOj1DZiVv+XvK6mRWkkk628d0v9zYdfF+0oXLOQ/rjrJlRfwtHZPV4DiaD5T9D5aYHFBqdiJH7q4/Cir5CyK6lb+JDLS/lXp7sbuDHF8I0jIgrPk4r2/ksw6To82zG4PNhJS/p62MoBd36GKorCfDGbrrbrY2UEHNtra7vEiMyh+yHbcHhZ4nwzHH2akggv35bxohf4zvx5kjHzPLYeS6GgqMQ+7dKIfj4tB2gZdm1O8oHRRPZyQPKj1N2chaMwSv6J68xq3woYit44OuN8bdQGvVUXq+qlJbVnr+4NoOl5mkVfZGjlOewkoNSyuw7fm/gLLOz1quJKgPY5+uk9OdxNWFEehkU0a7oYuNSyidehqVR829ZGjsU3Ihnvj1Nv+06MNcQnuQTWbP/eg5phGEBqe1KNtUm7+5C+wiMvVD4YiWFSMVl5Tpy8xNV4jZbizIVJ5h5wvQZrehmk6WTFRZLpHoKqMGutz3cX8d3Ox1WPF4Kgt17WGp3Psp86ElhQBR00VcE59BntZ2jnlgPgKm6q7raUzmWfbgPKIVj1aUwen0CioLfOW3pJZRgkb1W/PQ7G1/DjE/MNNn1zzbWXwkNK2Mlbd03EZDRnzcTgSrouCDRI5vhNhx1EY2LpnxC8x9DDSb/rfqBq62lVJFaJanY7rjEgzDYQI9VKM/JhZJUcjGlkK8isPtm06jVs="};

const PATTERN_TITLES = {
  URGENT_CARDIORENAL_ANEMIA_SYNDROME: "Heart, kidney and blood results are in urgent ranges together",
  IRON_RESTRICTED_OXYGEN_TRANSPORT: "Iron stores look low alongside haemoglobin or red-cell size",
  CARDIOMETABOLIC_APOB_INSULIN_AXIS: "Raised lipids are travelling with higher blood sugar or insulin",
  MUSCLE_STRAIN_VS_LIVER_SIGNAL: "Muscle enzymes are up while the liver-specific enzyme stays calm",
  HEPATIC_METABOLIC_STRESS: "Two liver enzymes are raised together",
  RENAL_FILTRATION_STRESS: "Several kidney filtration markers agree on lower clearance",
  CREATININE_MUSCLE_DISCORDANCE: "Creatinine is up, but cystatin C is reassuring",
  THYROID_LIPID_COUPLING: "Thyroid signalling may be lifting cholesterol",
  ALLOSTATIC_RECOVERY_STRAIN: "Muscle and stress markers point to training load",
  MICRONUTRIENT_ERYTHROPOIESIS_WATCH: "Lower B12 or folate alongside red-cell changes",
  BALANCED_MULTI_SYSTEM_HOMEOSTASIS: "Every measured system sits in balance",
};

const ATLAS_ORGAN_NAMES = {
  blood_vasculature: "blood vessels",
  heart: "the heart",
  pancreas: "the pancreas",
  spleen: "the spleen",
  lymph_node: "lymph nodes",
  kidney_left: "the kidneys",
  kidney_right: "the kidneys",
  liver: "the liver",
  brain: "the brain",
  bp3d_muscles_full: "the muscles",
  bp3d_skeleton_full: "the skeleton",
  small_intestine: "the small intestine",
};

const ORGAN_SYSTEM_NAMES = {
  "SYS:CARDIOVASCULAR": "Cardiovascular",
  "SYS:ENDOCRINE": "Endocrine",
  "SYS:IMMUNE": "Immune and blood",
  "SYS:HEMATO_IMMUNE": "Blood and immune",
  "SYS:RENAL": "Kidney",
  "SYS:HEPATOBILIARY": "Liver and bile ducts",
  "SYS:NERVOUS": "Nervous",
  "SYS:MUSCULOSKELETAL": "Muscle and bone",
  "SYS:RESPIRATORY": "Lungs",
  "SYS:GASTROINTESTINAL": "Gut",
  "SYS:REPRODUCTIVE": "Reproductive",
  "SYS:INTEGUMENTARY": "Skin",
};

const SOURCE_INFO = {
  REACTOME: { name: "Reactome", href: "https://reactome.org/" },
  OPEN_TARGETS: { name: "Open Targets", href: "https://platform.opentargets.org/" },
  CHEMBL: { name: "ChEMBL", href: "https://www.ebi.ac.uk/chembl/" },
  UNIPROT_SWISSPROT: { name: "UniProt", href: "https://www.uniprot.org/" },
  RCSB_PDB: { name: "RCSB PDB", href: "https://www.rcsb.org/" },
  NIH_HRA_ASCTB: { name: "NIH HRA ASCT+B", href: "https://humanatlas.io/" },
  NIH_HRA_3D: { name: "NIH HRA 3D organs", href: "https://humanatlas.io/" },
  HUMAN_PROTEIN_ATLAS: { name: "Human Protein Atlas", href: "https://www.proteinatlas.org/" },
  BODYPARTS3D_DBCLS: { name: "BodyParts3D", href: "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/" },
  HUMAN_PHYSIOLOGY_V1: { name: "Genesis physiology base", href: null },
  CLINICAL_REFERENCE_GUIDANCE: { name: "Clinical reference guidance", href: null },
};

const SEV_RANK = { critical: 3, attention: 2, watch: 1, optimal: 0, unknown: -1 };
const REVIEW = new Set(["watch", "attention", "critical"]);
const PILL = { optimal: "Optimal", watch: "Watch", attention: "Attention", critical: "Critical", unknown: "Not measured" };
const DIRECTION = {
  critical_low: "Critical low",
  low: "Low",
  borderline_low: "Borderline low",
  optimal: "Optimal",
  borderline_high: "Borderline high",
  high: "High",
  critical_high: "Critical high",
};
const DRAWER_STATUS = {
  critical_low: "Critical · far below reference",
  low: "Attention · below reference",
  borderline_low: "Watch · below optimal",
  optimal: "Optimal · in optimal range",
  borderline_high: "Watch · above optimal",
  high: "Attention · above reference",
  critical_high: "Critical · far above reference",
};

const FACTOR_RULES = [
  ["Hydration", /hydrat|fluid|haemoconcentrat|hemoconcentrat|plasma volume/i],
  ["Recent heavy training", /exercis|training|exertion|workout|marathon|endurance|strenuous|athlet/i],
  ["Fasting", /fasting|fasted|\bmeal|food|postprandial|eating/i],
  ["Time of day", /morning|time of day|circadian|diurnal|evening|night|\bam\b|timing/i],
  ["Biotin supplements", /biotin/i],
  ["Acute illness", /infection|illness|inflamm|surgery|acute|fever|injury|trauma/i],
];

const AU_EXAMPLE = [
  "QUEENSLAND PATHOLOGY · CUMULATIVE REPORT",
  "Collected: 02/12/2026 08:10   Fasting: Yes",
  "S-Ferritin            22    ug/L      (30-500)   L",
  "Haemoglobin          132    g/L       (130-180)",
  "Fasting Glucose      5.8    mmol/L    (3.6-6.0)",
  "HbA1c                 42    mmol/mol  (<48)",
  "eGFR                 >90    mL/min/1.73m2",
  "ApoB                1.15    g/L       (<1.0)     H",
  "hs-CRP               2.4    mg/L      (<5)",
  "Comment: Sample mildly haemolysed.",
].join("\n");

const DEFAULT_QUESTIONS = [
  "How do these results compare with my earlier tests?",
  "What retest interval makes sense for my age, history and family history?",
  "Are any extra baseline tests, such as Lp(a), ApoB or cystatin C, worth adding next time?",
];

// ─── Small helpers ──────────────────────────────────────────────────────────

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
const esc = escapeHtml;

const AU_RULES = [
  [/\bHemoglobin/g, "Haemoglobin"], [/\bhemoglobin/g, "haemoglobin"],
  [/\bAnemi/g, "Anaemi"], [/\banemi/g, "anaemi"],
  [/\bHematolog/g, "Haematolog"], [/\bhematolog/g, "haematolog"],
  [/\bhemolys/g, "haemolys"], [/\bHemolys/g, "Haemolys"],
  [/\bGlycemic/g, "Glycaemic"], [/\bglycemi/g, "glycaemi"],
  [/inemia\b/g, "inaemia"], [/idemia\b/g, "idaemia"], [/olemia\b/g, "olaemia"],
  [/\bischemi/g, "ischaemi"], [/\bIschemi/g, "Ischaemi"],
  [/\bfiber\b/g, "fibre"], [/\bFiber\b/g, "Fibre"],
  [/\bfavorabl/g, "favourabl"], [/\bcolor/g, "colour"], [/\bliter\b/g, "litre"],
  [/\bedema\b/g, "oedema"],
  [/\bug\/(d?L)\b/g, "µg/$1"], [/\bumol\/L\b/g, "µmol/L"], [/mL\/min\/1\.73m2\b/g, "mL/min/1.73m²"],
  [/×\s*10\^9\/L\b/g, "×10⁹/L"], [/\b10\^9\/L\b/g, "×10⁹/L"],
];
function au(text) {
  let s = String(text ?? "");
  for (const [re, rep] of AU_RULES) s = s.replace(re, rep);
  return s;
}

function prettyUnit(u) {
  return String(u || "")
    .replace(/^10\^9\/L$/, "×10⁹/L")
    .replace(/^K\/uL$/, "×10³/µL")
    .replace(/\bug\//g, "µg/")
    .replace(/\bumol\//g, "µmol/")
    .replace(/\buIU\//g, "µIU/")
    .replace(/m2$/, "m²");
}

const UNIT_SPEECH = {
  "g/L": "grams per litre", "g/dL": "grams per decilitre", "mg/dL": "milligrams per decilitre",
  "mg/L": "milligrams per litre", "mmol/L": "millimoles per litre", "µmol/L": "micromoles per litre",
  "nmol/L": "nanomoles per litre", "pmol/L": "picomoles per litre", "ng/L": "nanograms per litre",
  "ng/mL": "nanograms per millilitre", "ng/dL": "nanograms per decilitre", "pg/mL": "picograms per millilitre",
  "µg/L": "micrograms per litre", "µg/dL": "micrograms per decilitre", "%": "percent",
  "mIU/L": "milli-units per litre", "µIU/mL": "micro-units per millilitre", "U/L": "units per litre",
  "fL": "femtolitres", "×10⁹/L": "billion per litre", "×10³/µL": "thousand per microlitre",
  "mL/min/1.73m²": "millilitres per minute per 1.73 square metres",
};
const speakUnit = (pretty) => UNIT_SPEECH[pretty] || pretty;

const isNum = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const fmt = (v, d = 1) => (isNum(v) ? Number(v).toFixed(Math.max(0, d | 0)) : "–");
const fmtTrim = (v, d = 2) => (isNum(v) ? String(Number(Number(v).toFixed(Math.max(0, d | 0)))) : "–");
const plural = (n, one, many = one + "s") => (n === 1 ? one : many);
const sevOf = (m) => (m && SEV_RANK[m.severity] !== undefined ? m.severity : "unknown");
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function debounce(fn, ms) {
  let t = 0;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

function storage(kind) {
  try {
    return kind === "session" ? window.sessionStorage : window.localStorage;
  } catch (_) {
    return null;
  }
}
function store(kind, key, val) {
  try {
    const s = storage(kind);
    if (!s) return;
    if (val === null || val === undefined) s.removeItem(key);
    else s.setItem(key, val);
  } catch (_) { /* storage blocked */ }
}
function load(kind, key) {
  try {
    return storage(kind)?.getItem(key) ?? null;
  } catch (_) {
    return null;
  }
}
function loadJson(kind, key, fallback = {}) {
  try {
    const raw = load(kind, key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

function sentenceList(items) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
const capFirst = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function snapshotKeys() {
  return PERSONAL_SNAPSHOTS && typeof PERSONAL_SNAPSHOTS === "object" ? Object.keys(PERSONAL_SNAPSHOTS) : [];
}

function snapshotShortLabel(snap, key) {
  const base = String(snap?.label || key || "").split("(")[0].trim();
  if (!base) return String(key || "Snapshot");
  const noYear = base.replace(/\b20\d{2}\b/g, "").replace(/\s+/g, " ").trim();
  const compact = noYear.replace(/\s+baseline$/i, "").trim();
  return compact || noYear || base;
}

function deltaTone(delta) {
  if (!delta) return "neutral";
  if (delta.transition === "entered_optimal" || delta.transition === "improved") return "good";
  if (delta.transition === "shifted_critical") return "critical";
  if (delta.transition === "shifted_attention") return "warn";
  if (delta.transition === "shifted_watch") return "watch";
  return "neutral";
}

// ─── State ──────────────────────────────────────────────────────────────────

const state = {
  knowledge: null,
  byCode: {},
  units: "si",
  personaId: null,
  userSnapshotId: null,
  userPanel: null,
  userBaseline: null,
  compare: true,
  report: null,
  baselineReport: null,
  baselineLabel: null,
  comparison: null,
  priority: { ranked: [], topPriorities: [] },
  evalByCode: {},
  searchText: new Map(),
  filter: "all",
  system: "all",
  sort: "system",
  search: "",
  openIndexId: null,
  pinnedByPanel: {},
  excludedByPanel: {},
  gpNoteByPanel: {},
  drawer: { open: false, code: null, tab: "overview", trigger: null },
  input: { tab: "upload", upload: null, paste: null, manualCanon: {}, sex: "female", age: "" },
};

// ─── Theme and units ────────────────────────────────────────────────────────

function effectiveTheme() {
  const t = document.documentElement.dataset.theme;
  if (t === "light" || t === "dark") return t;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
function syncThemeButton() {
  const btn = $("#theme-toggle");
  const dark = effectiveTheme() === "dark";
  if (btn) {
    btn.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    btn.setAttribute("aria-pressed", String(dark));
  }
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", dark ? "#0e1317" : "#f6f7f5");
}
function initTheme() {
  const saved = load("local", LS_THEME);
  if (saved === "light" || saved === "dark") document.documentElement.dataset.theme = saved;
  syncThemeButton();
  $("#theme-toggle").addEventListener("click", () => {
    const next = effectiveTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    store("local", LS_THEME, next);
    syncThemeButton();
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", syncThemeButton);
}

function syncUnitButtons() {
  document.documentElement.dataset.units = state.units;
  for (const b of $$("#unit-toggle button[data-units]")) {
    b.setAttribute("aria-pressed", String(b.dataset.units === state.units));
  }
}
function setUnits(u) {
  const next = u === "us" ? "us" : "si";
  if (next === state.units) return;
  state.units = next;
  store("local", LS_UNITS, next);
  syncUnitButtons();
  if (state.knowledge) {
    render();
    refreshManualUnits();
    if (state.input.paste) renderPreview(state.input.paste.parse);
  }
}

// ─── Panels, baselines and evaluation ───────────────────────────────────────

function personaById(id) {
  return (state.knowledge?.sample_personas || []).find((p) => p.id === id) || null;
}

function currentPanel() {
  if (state.personaId === "user" && state.userPanel) {
    return {
      id: "user",
      values: state.userPanel.values,
      profile: state.userPanel.profile,
      context: state.userPanel.profile?.context || "Your results",
    };
  }
  const p = personaById(state.personaId) || state.knowledge.sample_personas[0];
  return {
    id: p.id,
    values: p.values || {},
    profile: p.profile || {},
    context: PERSONA_CONTEXT[p.id] || String(p.profile?.context || "Sample panel").split(/[(,·]/)[0].trim(),
  };
}

function currentPanelKey() {
  return state.personaId === "user" ? `user:${state.userSnapshotId || "custom"}` : String(state.personaId || "default");
}

function activeBaseline(panel) {
  if (!panel || panel.id !== "user") return null;
  const keys = snapshotKeys();
  if (state.userSnapshotId && PERSONAL_SNAPSHOTS?.[state.userSnapshotId]) {
    if (state.userSnapshotId === keys[0] && keys.length > 1) {
      const prevKey = keys[1];
      const prevSnap = PERSONAL_SNAPSHOTS[prevKey];
      if (prevSnap?.values && Object.keys(prevSnap.values).length) {
        return {
          key: prevKey,
          label: snapshotShortLabel(prevSnap, prevKey),
          values: prevSnap.values,
          profile: prevSnap.profile || panel.profile,
        };
      }
    }
    return null;
  }
  if (state.userBaseline?.values && Object.keys(state.userBaseline.values).length) {
    return {
      key: "saved",
      label: state.userBaseline.label || "Previous panel",
      values: state.userBaseline.values,
      profile: state.userBaseline.profile || panel.profile,
    };
  }
  return null;
}

function hasEncryptedLocked() {
  return !PERSONAL_SNAPSHOTS && !!ENCRYPTED_PERSONAL_SNAPSHOTS;
}

function b64ToBytes(b64) {
  const bin = atob(String(b64 || ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function decryptPersonalSnapshots(passphrase) {
  if (!ENCRYPTED_PERSONAL_SNAPSHOTS) throw new Error("No locked panel found.");
  if (!globalThis.crypto?.subtle) throw new Error("Browser Web Crypto (HTTPS) is required to unlock.");
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: b64ToBytes(ENCRYPTED_PERSONAL_SNAPSHOTS.salt),
      iterations: Number(ENCRYPTED_PERSONAL_SNAPSHOTS.iter) || 600000,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b64ToBytes(ENCRYPTED_PERSONAL_SNAPSHOTS.iv) },
    aesKey,
    b64ToBytes(ENCRYPTED_PERSONAL_SNAPSHOTS.ct)
  );
  const jsonStr = new TextDecoder().decode(plainBuf);
  const parsed = JSON.parse(jsonStr);
  const keys = parsed && typeof parsed === "object" ? Object.keys(parsed) : [];
  if (!keys.length || !parsed[keys[0]]?.values) throw new Error("Decrypted payload invalid.");
  PERSONAL_SNAPSHOTS = parsed;
  store("session", SS_UNLOCKED, jsonStr);
  return parsed;
}

function restoreUnlockedSnapshots() {
  if (PERSONAL_SNAPSHOTS || !ENCRYPTED_PERSONAL_SNAPSHOTS) return;
  try {
    const raw = load("session", SS_UNLOCKED);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const keys = parsed && typeof parsed === "object" ? Object.keys(parsed) : [];
    if (keys.length && parsed[keys[0]]?.values) PERSONAL_SNAPSHOTS = parsed;
  } catch (_) { /* ignore corrupt session data */ }
}

function loadUserSnapshot(snapId) {
  const snap = PERSONAL_SNAPSHOTS?.[snapId];
  if (!snap) return;
  state.userSnapshotId = snapId;
  state.userPanel = {
    values: { ...snap.values },
    profile: { ...snap.profile },
    snapshotId: snapId,
  };
  state.input.sex = snap.profile.sex === "male" ? "male" : "female";
  state.input.age = isNum(snap.profile.age) ? String(snap.profile.age) : "";
  state.input.manualCanon = { ...snap.values };
  if ($("#manual-fields")?.children.length) refreshManualUnits();
}

function sexLabel(sex) {
  return sex === "female" ? "Female" : sex === "male" ? "Male" : "Sex not set";
}

// ─── Pinned questions & GP note helpers ─────────────────────────────────────

function getPinnedQuestions() {
  const list = state.pinnedByPanel[currentPanelKey()];
  return Array.isArray(list) ? list : [];
}

function getExcludedQuestions() {
  const list = state.excludedByPanel[currentPanelKey()];
  return Array.isArray(list) ? list : [];
}

function getGpNote() {
  return String(state.gpNoteByPanel[currentPanelKey()] || "");
}

function setGpNote(text) {
  const key = currentPanelKey();
  const clean = String(text || "").slice(0, 200);
  if (clean.trim()) state.gpNoteByPanel[key] = clean;
  else delete state.gpNoteByPanel[key];
  store("session", SS_GP_NOTE, JSON.stringify(state.gpNoteByPanel));
}

function togglePinQuestion(qText, forceChecked = null) {
  const key = currentPanelKey();
  const q = String(qText || "").trim();
  if (!q) return false;
  const cur = new Set(getPinnedQuestions());
  const excl = new Set(getExcludedQuestions());
  const next = forceChecked === null ? !cur.has(q) : Boolean(forceChecked);
  if (next) {
    cur.add(q);
    excl.delete(q);
  } else {
    cur.delete(q);
  }
  state.pinnedByPanel[key] = [...cur];
  state.excludedByPanel[key] = [...excl];
  store("session", SS_PINS, JSON.stringify(state.pinnedByPanel));
  store("session", SS_EXCLUDED, JSON.stringify(state.excludedByPanel));
  syncBriefBadge();
  return next;
}

function toggleBriefQuestionInclusion(qText, include) {
  const key = currentPanelKey();
  const q = String(qText || "").trim();
  if (!q) return;
  const pinned = new Set(getPinnedQuestions());
  const excl = new Set(getExcludedQuestions());
  if (include) {
    excl.delete(q);
    if (!pinned.has(q)) pinned.add(q);
  } else {
    pinned.delete(q);
    excl.add(q);
  }
  state.pinnedByPanel[key] = [...pinned];
  state.excludedByPanel[key] = [...excl];
  store("session", SS_PINS, JSON.stringify(state.pinnedByPanel));
  store("session", SS_EXCLUDED, JSON.stringify(state.excludedByPanel));
  syncBriefBadge();
}

function syncBriefBadge() {
  const btn = $("#open-brief");
  if (!btn) return;
  const n = getPinnedQuestions().length;
  btn.innerHTML = n > 0 ? `Doctor Brief<span class="count" aria-label="${n} pinned">${n}</span>` : "Doctor Brief";
}

// ─── Main render ────────────────────────────────────────────────────────────

function render() {
  const panel = currentPanel();
  state.report = evaluatePanel(panel.values, panel.profile, state.knowledge, state.units);
  state.evalByCode = Object.fromEntries(state.report.evaluatedMarkers.map((m) => [m.code, m]));

  const base = activeBaseline(panel);
  state.baselineLabel = base?.label || null;
  if (base && state.compare) {
    state.baselineReport = evaluatePanel(base.values, base.profile || panel.profile, state.knowledge, state.units);
    state.comparison = comparePanels(state.report, state.baselineReport, state.knowledge);
  } else {
    state.baselineReport = null;
    state.comparison = null;
  }
  if (!state.comparison?.hasComparison && state.sort === "changed") {
    state.sort = "system";
  }

  state.priority = prioritizeMarkers(
    state.report.evaluatedMarkers,
    state.comparison?.hasComparison ? state.comparison : null
  );

  renderPersonaBar(panel, base);
  renderSynthesis();
  renderCritical();
  renderTriageStrip();
  renderSystems();
  renderPatterns();
  renderIndices();
  renderSortControls();
  renderMarkers();
  applyFilters();
  syncBriefBadge();
  rebuildBrief();

  if (state.drawer.open) {
    if (state.evalByCode[state.drawer.code]) {
      ensureVisible(state.drawer.code);
      fillDrawer();
      markCurrentRow();
    } else {
      closeDrawer();
    }
  }
}

// ─── Synthesis band ─────────────────────────────────────────────────────────

function buildPersonaChips() {
  const host = $("#persona-switch");
  const personas = state.knowledge.sample_personas || [];
  const chips = personas.map((p) => {
    const label = PERSONA_LABELS[p.id] || String(p.title || p.id).split("·")[0].trim();
    return `<button type="button" class="chip" data-persona="${esc(p.id)}" aria-pressed="false" title="${esc(au(p.title || ""))}">${esc(label)}</button>`;
  });
  const locked = hasEncryptedLocked() && !state.userPanel;
  const ownLabel = locked
    ? `<svg class="chip-lock-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>Founder Panel`
    : "Your Panel";
  const ownChip = `<button type="button" class="chip chip-own" data-persona="user" aria-pressed="false"${state.userPanel ? ' data-loaded="true"' : ""}>${ownLabel}</button>`;
  if (state.userPanel || locked) chips.unshift(ownChip);
  else chips.push(ownChip);
  host.innerHTML = chips.join("");
}

function syncPersonaChips() {
  for (const c of $$("#persona-switch .chip")) {
    c.setAttribute("aria-pressed", String(c.dataset.persona === state.personaId));
    if (c.dataset.persona === "user") {
      if (state.userPanel) c.dataset.loaded = "true";
      else c.removeAttribute("data-loaded");
    }
  }
}

function renderPersonaBar(panel, base) {
  syncPersonaChips();
  const snapBar = $("#user-snapshot-switch");
  const keys = snapshotKeys();
  const showSnap = panel.id === "user" && keys.length > 0 && !!(state.userSnapshotId && PERSONAL_SNAPSHOTS?.[state.userSnapshotId]);
  if (snapBar) {
    snapBar.hidden = !showSnap;
    if (showSnap) {
      snapBar.innerHTML = keys
        .map((k) => {
          const snap = PERSONAL_SNAPSHOTS[k];
          const shortLbl = snapshotShortLabel(snap, k);
          const fullLbl = snap?.label || k;
          return `<button type="button" data-snapshot="${esc(k)}" aria-pressed="${k === state.userSnapshotId}" title="${esc(fullLbl)}">${esc(shortLbl)}</button>`;
        })
        .join("");
    }
  }
  const cmpBtn = $("#compare-toggle");
  if (cmpBtn) {
    cmpBtn.hidden = !base;
    if (base) {
      cmpBtn.setAttribute("aria-pressed", String(state.compare));
      const tip = `Compare with ${base.label}`;
      cmpBtn.setAttribute("title", tip);
      cmpBtn.setAttribute("aria-label", state.compare ? `${tip} (active)` : tip);
    }
  }
  const lockBtn = $("#lock-user-panel");
  if (lockBtn) {
    lockBtn.hidden = !(panel.id === "user" && !!ENCRYPTED_PERSONAL_SNAPSHOTS && !!PERSONAL_SNAPSHOTS);
  }
  const p = panel.profile || {};
  const facts = [sexLabel(p.sex), isNum(p.age) ? `${Number(p.age)} y` : "Age not set"];
  if (panel.id === "user") {
    const n = Object.keys(panel.values || {}).length;
    facts.push(`${n} ${plural(n, "result")}`);
    // Avoid duplicating the snapshot label when the snapshot switch is already visible.
    if (!showSnap && panel.context && panel.context !== "Your results") facts.push(panel.context);
  } else {
    facts.push(panel.context);
  }
  $("#persona-context").innerHTML = facts.map((f) => `<span>${esc(f)}</span>`).join("");
}

function reviewSystems(sev) {
  return state.report.systemBalances.filter((b) => b.status === sev).map((b) => b.id);
}

function generateHeadline() {
  const sc = state.report.summaryCounts;
  if (!sc.total) return "No results to read yet.";
  if (sc.critical > 0) {
    return sc.critical === 1
      ? "One result needs prompt medical review."
      : `${sc.critical} results need prompt medical review.`;
  }
  if (sc.watch + sc.attention === 0) return "Every measured marker is in its optimal range.";
  const share = sc.optimal / sc.total;
  const lead = share >= 0.7 ? "Mostly in balance." : share >= 0.45 ? "A mixed picture." : "Several results sit outside range.";
  const attn = reviewSystems("attention");
  const watch = reviewSystems("watch");
  const pool = attn.length ? attn : watch;
  const tail = attn.length ? "worth a conversation" : "worth watching";
  const names = pool.map((id) => HEADLINE_NAMES[id] || SYSTEM_NAMES[id] || id);
  const candidates = [];
  if (names.length === 1) candidates.push(`${lead} ${names[0]} is ${tail}.`);
  if (names.length === 2) candidates.push(`${lead} ${names[0]} and ${names[1].toLowerCase()} are ${tail}.`);
  if (names.length >= 1) candidates.push(`${lead} ${names.length} ${plural(names.length, "system")} ${names.length === 1 ? "is" : "are"} ${tail}.`);
  candidates.push(lead);
  return candidates.find((c) => c.length <= 60) || lead;
}

function renderSynthesis() {
  const sc = state.report.summaryCounts;
  $("#synthesis-headline").textContent = generateHeadline();
  const tallies = [];
  if (sc.optimal) tallies.push(["optimal", sc.optimal, "balanced", "optimal"]);
  if (sc.watch) tallies.push(["watch", sc.watch, "worth watching", "attention"]);
  if (sc.attention) tallies.push(["attention", sc.attention, "flagged for clinician review", "attention"]);
  if (sc.critical) tallies.push(["critical", sc.critical, sc.critical === 1 ? "needs prompt review" : "need prompt review", "attention"]);
  $("#synthesis-line").innerHTML = tallies
    .map(
      ([s, n, t, filter]) =>
        `<button type="button" class="tally tally-btn" data-status="${s}" data-tally-filter="${filter}"><b>${n}</b> ${esc(t)}</button>`
    )
    .join("");
}

function markerChip(code) {
  const m = state.evalByCode[code];
  if (!m) {
    const meta = state.byCode[code];
    return meta ? `<span class="marker-chip">${esc(au(meta.short_name || meta.name))}</span>` : "";
  }
  return `<button type="button" class="marker-chip" data-marker="${esc(m.code)}" data-status="${sevOf(m)}">${esc(au(m.short_name || m.name))} <b>${esc(m.displayFormatted)}</b></button>`;
}

function renderCritical() {
  const alerts = state.report.criticalAlerts || [];
  const banner = $("#critical-alert");
  if (!alerts.length) {
    banner.hidden = true;
    $("#critical-links").innerHTML = "";
    return;
  }
  const n = alerts.length;
  $("#critical-title").textContent =
    n === 1
      ? "One result is in a range that needs prompt medical review"
      : `${n} results are in a range that needs prompt medical review`;
  const named = alerts.slice(0, 3).map((a) => {
    const m = state.evalByCode[a.code];
    return `${au(a.name)} is ${m ? `${m.displayFormatted} ${prettyUnit(m.displayUnit)}` : a.displayFormatted}`;
  });
  let lead = sentenceList(named);
  if (n > 3) lead += `, plus ${n - 3} more`;
  $("#critical-body").textContent =
    `${capFirst(lead)}. Contact your doctor or an urgent care service today. If you feel unwell, call 000.`;
  $("#critical-links").innerHTML = alerts.map((a) => markerChip(a.code)).join("");
  banner.hidden = false;
}

function renderTriageStrip() {
  const host = $("#triage-strip");
  const sc = state.report.summaryCounts;
  if (!host || !sc.total) {
    if (host) {
      host.hidden = true;
      host.innerHTML = "";
    }
    return;
  }

  const comp = state.comparison?.hasComparison ? state.comparison : null;
  const parts = [];

  if (comp) {
    const notable = (comp.summary.changed || []).slice(0, 4);
    const chips = notable
      .map((d) => {
        const tone = deltaTone(d);
        const arrow = d.direction === "up" ? "↑" : d.direction === "down" ? "↓" : "";
        return (
          `<button type="button" class="delta-chip" data-marker="${esc(d.code)}" data-tone="${tone}">` +
          `${esc(au(d.short_name || d.name))} <b>${esc(d.prevFormatted)}→${esc(d.currentFormatted)}${arrow ? ` ${arrow}` : ""}</b></button>`
        );
      })
      .join("");
    parts.push(
      `<div class="triage-delta-bar">` +
        `<p class="triage-delta-text"><strong>Since ${esc(state.baselineLabel || "baseline")}:</strong>${esc(au(comp.summary.headline))}</p>` +
        (chips ? `<div class="triage-delta-chips">${chips}</div>` : "") +
      `</div>`
    );
  }

  const top = (state.priority.topPriorities || []).slice(0, 3);
  const reviewTotal = sc.watch + sc.attention + sc.critical;

  if (top.length > 0) {
    parts.push(
      `<div class="triage-head">` +
        `<span class="triage-head-title">Start here · top ${top.length} ${plural(top.length, "marker")} to review</span>` +
        (reviewTotal > top.length
          ? `<button type="button" class="link-reset" data-tally-filter="attention">View all ${reviewTotal} flagged</button>`
          : `<span>Select any marker to open its dossier</span>`) +
      `</div>`
    );
    const cards = top
      .map((m) => {
        const sev = sevOf(m);
        const unit = prettyUnit(m.displayUnit);
        const delta = comp ? comp.byCode[m.code] : null;
        const specOpts = { status: m.status };
        if (delta && delta.direction !== "flat" && isNum(delta.prevValue)) {
          specOpts.previousValue = delta.prevValue;
          specOpts.previousStatus = delta.prevStatus;
        }
        const deltaHtml =
          delta && delta.transition !== "new"
            ? `<span class="marker-delta" data-tone="${deltaTone(delta)}">${esc(
                delta.direction === "flat" ? "Steady" : `${delta.displayDeltaText} from ${delta.prevFormatted}`
              )}</span>`
            : "";
        return (
          `<button type="button" class="triage-card" data-marker="${esc(m.code)}" data-status="${sev}" aria-haspopup="dialog" aria-controls="marker-drawer">` +
            `<div class="triage-card-top"><span class="triage-card-name">${esc(au(m.name))}</span><span class="status-pill" data-status="${sev}">${PILL[sev]}</span></div>` +
            `<div class="triage-card-reading"><span class="triage-card-val">${esc(m.displayFormatted)}</span><span class="triage-card-unit">${esc(unit)}</span>${deltaHtml}</div>` +
            `<span class="spectrum-slot" aria-hidden="true">${renderSpectrumSVG(m.displayBand, m.displayValue, specOpts)}</span>` +
            `<span class="triage-card-note">${esc(au(m.plainZoneNote || ""))}</span>` +
          `</button>`
        );
      })
      .join("");
    parts.push(`<div class="triage-grid" data-count="${top.length}">${cards}</div>`);
  } else {
    parts.push(
      `<div class="triage-calm">` +
        `<span class="triage-calm-msg"><span class="status-dot" data-status="optimal"></span>` +
        `<span><strong>Every measured marker sits inside its optimal range.</strong> Export a GP summary or save this snapshot as your baseline.</span></span>` +
        `<button type="button" class="btn btn-quiet-sm" data-open-brief>Open Doctor Brief</button>` +
      `</div>`
    );
  }

  host.innerHTML = parts.join("");
  host.hidden = false;
}

function renderSystems() {
  const balances = SYSTEM_ORDER.map((id) => state.report.systemBalances.find((b) => b.id === id)).filter(Boolean);
  const strip = $("#systems-strip");
  if (state.system !== "all") {
    const b = balances.find((x) => x.id === state.system);
    if (!b || !b.evaluatedCount) state.system = "all";
  }
  strip.innerHTML = renderSystemsConstellationSVG(balances, { names: SYSTEM_STRIP_NAMES, active: state.system });
}

// ─── Patterns and derived indices ───────────────────────────────────────────

function patternSystemsLabel(codes) {
  const ids = [...new Set(codes.map((c) => state.byCode[c]?.system_group_id).filter(Boolean))];
  if (ids.length === 1) return ids[0] === "muscle_bone_micro" ? "Muscle and micronutrients" : SYSTEM_NAMES[ids[0]] || ids[0];
  return ids.length ? `Across ${ids.length} systems` : "Across systems";
}

function renderPatterns() {
  const all = state.report.patterns || [];
  const shown = all.slice(0, 3);
  const block = $("#patterns-block");
  const section = $("#patterns");
  const list = $("#pattern-list");
  const meta = $("#patterns-meta");

  if (!shown.length) {
    if (block) block.hidden = true;
    section?.classList.add("is-patterns-empty");
    list.innerHTML = "";
    meta.textContent = "";
    return;
  }

  if (block) block.hidden = false;
  section?.classList.remove("is-patterns-empty");
  meta.textContent =
    all.length > 3
      ? `${all.length} connections found · showing the 3 most important`
      : `${all.length} ${plural(all.length, "connection")} found in this panel`;

  list.innerHTML = shown
    .map((p) => {
      const sev = SEV_RANK[p.severity] !== undefined ? p.severity : "unknown";
      const codes = (p.markers || []).filter((c) => state.evalByCode[c]);
      const title = PATTERN_TITLES[p.id] || capFirst(String(p.title || "").toLowerCase());
      const steps = Array.isArray(p.mechanismSteps) && p.mechanismSteps.length ? p.mechanismSteps : null;
      const mechHtml = steps
        ? `<ol class="pattern-steps">${steps.map((s) => `<li>${esc(au(s))}</li>`).join("")}</ol>`
        : p.mechanism
          ? `<p>${esc(au(p.mechanism))}</p>`
          : "";
      const readings = codes
        .map((c) => {
          const m = state.evalByCode[c];
          return `<li><strong>${esc(au(m.name))}.</strong> ${esc(m.displayFormatted)} ${esc(prettyUnit(m.displayUnit))}, ${esc(DIRECTION[m.status].toLowerCase())}.</li>`;
        })
        .join("");
      return (
        `<article class="pattern-card" data-pattern="${esc(p.id)}" data-status="${sev}">` +
        `<div class="pattern-meta"><span>${esc(patternSystemsLabel(codes))} · ${codes.length} ${plural(codes.length, "marker")}</span><span class="status-pill" data-status="${sev}">${PILL[sev]}</span></div>` +
        `<h3 class="pattern-title">${esc(title)}</h3>` +
        `<p class="pattern-summary">${esc(au(p.summary))}</p>` +
        `<div class="marker-links">${codes.map(markerChip).join("")}</div>` +
        `<details class="pattern-mechanism disclosure"><summary>How these connect</summary><div class="mechanism-body">` +
        mechHtml +
        (readings ? `<ul class="plain-list">${readings}</ul>` : "") +
        (p.clinicianAction ? `<p><strong>Worth raising with your GP.</strong> ${esc(au(p.clinicianAction))}</p>` : "") +
        `</div></details></article>`
      );
    })
    .join("");
}

function indexCells() {
  const byId = Object.fromEntries((state.report.derivedIndices || []).map((d) => [d.id, d]));
  const us = state.units === "us";
  const cells = [];

  const addCell = (id, name, idx, opts) => {
    if (!idx) {
      cells.push({ id, name, idx: null, status: "unknown", value: "–", unit: "", note: opts.missing });
      return;
    }
    const sev = SEV_RANK[idx.severity] !== undefined ? idx.severity : "unknown";
    const f = formatDerivedIndexValue(idx, state.units);
    cells.push({
      id,
      name,
      idx,
      status: sev,
      value: opts.value ? opts.value(idx, f) : f.formatted,
      unit: opts.unit !== undefined ? opts.unit : "",
      note: sev === "optimal" ? opts.what : opts.threshold || `Optimal ${f.optimalRange}`,
      ref: f.optimalRange,
      direction: DIRECTION[idx.status] || PILL[sev],
    });
  };

  addCell("HOMA_IR", "HOMA-IR", byId.HOMA_IR, {
    missing: "Needs fasting glucose and insulin",
    what: "Insulin resistance estimate",
    threshold: "Optimal below 1.9",
  });
  addCell("TYG_INDEX", "TyG index", byId.TYG_INDEX, {
    missing: "Needs triglycerides and fasting glucose",
    what: "Triglyceride and glucose estimate",
    threshold: "Optimal below 8.5",
  });
  addCell("TG_HDL_RATIO", "TG / HDL", byId.TG_HDL_RATIO, {
    missing: "Needs triglycerides and HDL",
    what: us ? "Lipid particle size proxy" : "Lipid particle size proxy (molar)",
    threshold: us ? "Optimal below 2.0" : "Optimal below 0.87 (molar)",
  });
  addCell("AST_ALT_RATIO", "AST / ALT", byId.AST_ALT_RATIO, {
    missing: "Needs AST and ALT",
    what: "Liver and muscle enzyme ratio",
    threshold: "Usual range 0.7 to 1.4",
  });

  const egfrIdx = byId.CKD_EPI_2021_EGFR;
  const measured = state.evalByCode.EGFR;
  if (egfrIdx) {
    addCell("CKD_EPI_2021_EGFR", "eGFR (CKD-EPI 2021)", egfrIdx, {
      what: "Kidney filtration estimate",
      threshold: "Optimal 90 and above",
      unit: "mL/min/1.73m²",
      value: (d) => fmt(d.value, 0),
    });
  } else if (measured) {
    const sev = sevOf(measured);
    cells.push({
      id: "CKD_EPI_2021_EGFR",
      name: "eGFR (CKD-EPI 2021)",
      idx: null,
      measuredFallback: measured,
      status: sev,
      value: measured.displayFormatted,
      unit: "mL/min/1.73m²",
      note: "As reported by your lab",
      ref: "90 and above",
      direction: DIRECTION[measured.status],
    });
  } else {
    const p = state.report.profile || {};
    const needs = [];
    if (!state.evalByCode.CREATININE) needs.push("creatinine");
    if (!isNum(p.age)) needs.push("age");
    if (p.sex !== "male" && p.sex !== "female") needs.push("sex");
    addCell("CKD_EPI_2021_EGFR", "eGFR (CKD-EPI 2021)", null, {
      missing: `Needs ${sentenceList(needs.length ? needs : ["creatinine"])}`,
    });
  }
  return cells;
}

function renderIndices() {
  const cells = indexCells();
  const ribbon = $("#indices-ribbon");
  ribbon.innerHTML = cells
    .map((c) => {
      const open = state.openIndexId === c.id;
      return (
        `<button type="button" class="index-cell" data-index-id="${esc(c.id)}" data-status="${c.status}" aria-expanded="${open}" aria-controls="index-detail">` +
        `<span class="index-name"><span class="status-dot" data-status="${c.status}"></span>${esc(c.name)}</span>` +
        `<span class="index-value">${esc(c.value)}${c.unit && c.status !== "unknown" ? `<small>${esc(c.unit)}</small>` : ""}</span>` +
        `<span class="index-note">${esc(c.note)}</span>` +
        `</button>`
      );
    })
    .join("");
  renderIndexDetail(cells);
}

function renderIndexDetail(cells) {
  const host = $("#index-detail");
  if (!host) return;
  if (!state.openIndexId) {
    host.hidden = true;
    host.innerHTML = "";
    return;
  }
  const active = (cells || indexCells()).find((c) => c.id === state.openIndexId);
  if (!active) {
    state.openIndexId = null;
    host.hidden = true;
    host.innerHTML = "";
    return;
  }

  const detail = getDerivedIndexDetail(active.idx || active.id, state.evalByCode, state.units);
  const sev = active.status;
  const valStr = active.measuredFallback
    ? `${active.value} ${active.unit}`.trim()
    : detail.available
      ? `${active.value}${active.unit ? ` ${active.unit}` : detail.unit ? ` ${detail.unit}` : ""}`
      : "Not calculated";
  const interp = active.measuredFallback
    ? `Lab-reported eGFR is ${active.value} ${active.unit}. Enter age, sex and serum creatinine to compute the race-free CKD-EPI 2021 estimate alongside it.`
    : detail.interpretation;

  const inputChips = (detail.inputs || [])
    .map((inp) => (inp.present ? markerChip(inp.code) : `<span class="marker-chip">${esc(au(inp.short_name || inp.name))} <b>not measured</b></span>`))
    .join("");

  host.innerHTML =
    `<div class="index-detail-head">` +
      `<div class="index-detail-title">` +
        `<h3>${esc(au(detail.name))}</h3>` +
        `<span class="index-detail-val">${esc(valStr)}</span>` +
        `<span class="status-pill" data-status="${sev}">${PILL[sev] || "Not measured"}</span>` +
      `</div>` +
      `<button type="button" class="icon-btn" id="close-index-detail" aria-label="Close index detail">` +
        `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg>` +
      `</button>` +
    `</div>` +
    `<div class="index-detail-grid">` +
      `<div>` +
        `<p class="index-detail-prose">${esc(au(interp))}</p>` +
        `<p class="index-detail-prose"><strong>Why clinicians look at this:</strong> ${esc(au(detail.whyItMatters))}</p>` +
      `</div>` +
      `<div class="index-detail-meta">` +
        (detail.formula ? `<div class="index-meta-row"><span class="index-meta-label">Formula</span><code class="index-formula">${esc(au(detail.formula))}</code></div>` : "") +
        `<div class="index-meta-row"><span class="index-meta-label">Optimal target</span><span>${esc(au(detail.optimalRange || "–"))}</span></div>` +
      `</div>` +
    `</div>` +
    `<div class="index-detail-inputs">` +
      `<span class="index-detail-inputs-label">Input markers</span>` +
      `<div class="marker-links">${inputChips}</div>` +
    `</div>`;
  host.hidden = false;
}

// ─── Marker rows, sorting and filtering ─────────────────────────────────────

function renderSortControls() {
  const hasComp = !!state.comparison?.hasComparison;
  const changedBtn = $('#marker-sort button[data-sort="changed"]');
  if (changedBtn) changedBtn.hidden = !hasComp;
  for (const b of $$("#marker-sort button[data-sort]")) {
    b.setAttribute("aria-pressed", String(b.dataset.sort === state.sort));
  }
}

function rowHTML(m, showSystemPrefix = false) {
  const sev = sevOf(m);
  const unit = prettyUnit(m.displayUnit);
  const name = au(m.name);
  const delta = state.comparison?.hasComparison ? state.comparison.byCode[m.code] : null;
  const specOpts = { status: m.status };
  if (delta && delta.direction !== "flat" && isNum(delta.prevValue)) {
    specOpts.previousValue = delta.prevValue;
    specOpts.previousStatus = delta.prevStatus;
  }

  let deltaHtml = "";
  let deltaSpeech = "";
  if (delta) {
    if (delta.transition === "new") {
      deltaHtml = `<span class="marker-delta" data-tone="neutral">New</span>`;
      deltaSpeech = " Newly measured.";
    } else if (delta.direction === "flat") {
      deltaHtml = `<span class="marker-delta" data-tone="neutral">Steady</span>`;
      deltaSpeech = " Steady since baseline.";
    } else {
      deltaHtml = `<span class="marker-delta" data-tone="${deltaTone(delta)}">${esc(delta.displayDeltaText)} from ${esc(delta.prevFormatted)}</span>`;
      deltaSpeech = ` Changed from ${delta.prevFormatted}.`;
    }
  }

  const subParts = [];
  if (showSystemPrefix) subParts.push(SYSTEM_STRIP_NAMES[m.system_group_id] || SYSTEM_NAMES[m.system_group_id] || "");
  if (m.plain_subtitle) subParts.push(au(m.plain_subtitle));
  const subText = subParts.filter(Boolean).join(" · ");

  const label = `${name}, ${m.displayFormatted} ${speakUnit(unit)}, ${PILL[sev].toLowerCase()}.${deltaSpeech} Open dossier.`;
  return (
    `<li><button type="button" class="marker-row" data-marker="${esc(m.code)}" data-status="${sev}" data-system="${esc(m.system_group_id)}" aria-haspopup="dialog" aria-controls="marker-drawer" aria-label="${esc(label)}">` +
    `<span class="marker-id"><span class="marker-name">${esc(name)}</span><span class="marker-sub">${esc(subText)}</span></span>` +
    `<span class="marker-reading"><span class="marker-reading-main"><span class="marker-value">${esc(m.displayFormatted)}</span><span class="marker-unit">${esc(unit)}</span></span>${deltaHtml}</span>` +
    `<span class="spectrum-slot" aria-hidden="true">${renderSpectrumSVG(m.displayBand, m.displayValue, specOpts)}</span>` +
    `<span class="status-pill" data-status="${sev}">${PILL[sev]}</span>` +
    `<span class="marker-cue" aria-hidden="true"><span>Inspect</span><svg class="icon" viewBox="0 0 16 16"><path d="M3 8h10M9 4l4 4-4 4"/></svg></span>` +
    `</button></li>`
  );
}

function sortedByChange(ms) {
  const comp = state.comparison;
  if (!comp?.hasComparison) return ms.slice();
  const changedOrder = new Map((comp.summary.changed || []).map((d, i) => [d.code, i]));
  return ms.slice().sort((a, b) => {
    const ia = changedOrder.has(a.code) ? changedOrder.get(a.code) : 1000;
    const ib = changedOrder.has(b.code) ? changedOrder.get(b.code) : 1000;
    if (ia !== ib) return ia - ib;
    const da = comp.byCode[a.code];
    const db = comp.byCode[b.code];
    const pa = Math.abs(da?.pctDelta || 0);
    const pb = Math.abs(db?.pctDelta || 0);
    if (pb !== pa) return pb - pa;
    return SEV_RANK[sevOf(b)] - SEV_RANK[sevOf(a)];
  });
}

function renderMarkers() {
  const ms = state.report.evaluatedMarkers;
  state.searchText = new Map();
  for (const m of ms) {
    const meta = state.byCode[m.code] || {};
    state.searchText.set(
      m.code,
      [m.name, au(m.name), m.short_name, m.plain_subtitle, ...(meta.aliases || []), SYSTEM_NAMES[m.system_group_id], m.system_group_label]
        .filter(Boolean)
        .join(" | ")
        .toLowerCase()
    );
  }

  if (state.sort === "priority") {
    const ordered = state.priority.ranked.length ? state.priority.ranked : ms;
    const review = ordered.filter((m) => REVIEW.has(sevOf(m))).length;
    const meta = `${ordered.length} ${plural(ordered.length, "marker")} · ${review ? `${review} to review` : "all balanced"}`;
    $("#marker-groups").innerHTML =
      `<section class="system-group" id="group-priority" data-system="all">` +
      `<header class="group-head"><h3>Sorted by priority</h3><span class="group-meta">${esc(meta)}</span></header>` +
      `<ul class="marker-list">${ordered.map((m) => rowHTML(m, true)).join("")}</ul></section>`;
  } else if (state.sort === "changed" && state.comparison?.hasComparison) {
    const ordered = sortedByChange(ms);
    const nChanged = (state.comparison.summary.changed || []).length;
    const meta = `${nChanged} shifted · ${ordered.length} measured`;
    $("#marker-groups").innerHTML =
      `<section class="system-group" id="group-changed" data-system="all">` +
      `<header class="group-head"><h3>Sorted by change since ${esc(state.baselineLabel || "baseline")}</h3><span class="group-meta">${esc(meta)}</span></header>` +
      `<ul class="marker-list">${ordered.map((m) => rowHTML(m, true)).join("")}</ul></section>`;
  } else {
    const groups = SYSTEM_ORDER.map((id) => [id, ms.filter((m) => m.system_group_id === id)]).filter(([, l]) => l.length);
    const other = ms.filter((m) => !SYSTEM_ORDER.includes(m.system_group_id));
    if (other.length) groups.push(["other", other]);
    $("#marker-groups").innerHTML = groups
      .map(([id, list]) => {
        const review = list.filter((m) => REVIEW.has(sevOf(m))).length;
        const meta = `${list.length} ${plural(list.length, "marker")} · ${review ? `${review} to review` : "all balanced"}`;
        return (
          `<section class="system-group" id="group-${esc(id)}" data-system="${esc(id)}">` +
          `<header class="group-head"><h3>${esc(SYSTEM_NAMES[id] || "Other markers")}</h3><span class="group-meta">${esc(meta)}</span></header>` +
          `<ul class="marker-list">${list.map((m) => rowHTML(m, false)).join("")}</ul></section>`
        );
      })
      .join("");
  }
}

function renderMarkersMeta(visible, total) {
  const host = $("#markers-meta");
  if (!host) return;
  const hasFilter = state.system !== "all" || state.filter !== "all" || !!state.search.trim();
  const sortLabel =
    state.sort === "priority"
      ? "sorted by priority"
      : state.sort === "changed" && state.comparison?.hasComparison
        ? `sorted by change since ${state.baselineLabel || "baseline"}`
        : "grouped by body system";
  const parts = [];
  if (state.system !== "all") {
    parts.push(`<span class="active-filter-badge">${esc(SYSTEM_NAMES[state.system] || state.system)}</span>`);
  }
  if (hasFilter) {
    parts.push(`<span>Showing ${visible} of ${total} · ${esc(sortLabel)}</span>`);
    parts.push(`<button type="button" class="link-reset" data-reset-filters>Reset filters</button>`);
  } else {
    parts.push(`<span>${total} measured · ${esc(sortLabel)}</span>`);
  }
  host.innerHTML = parts.join("");
}

function resetFilters() {
  state.filter = "all";
  state.system = "all";
  state.search = "";
  const searchEl = $("#marker-search");
  if (searchEl) searchEl.value = "";
  applyFilters();
}

function applyFilters() {
  const q = state.search.trim().toLowerCase();
  const searchWrap = $("#marker-search-wrap");
  if (searchWrap) searchWrap.dataset.hasValue = q ? "true" : "false";

  const counts = { all: 0, attention: 0, optimal: 0 };
  let visible = 0;
  let total = 0;
  for (const row of $$("#marker-groups .marker-row")) {
    total++;
    const li = row.parentElement;
    const sev = row.dataset.status;
    const inScope =
      (state.system === "all" || row.dataset.system === state.system) &&
      (!q || (state.searchText.get(row.dataset.marker) || "").includes(q));
    if (inScope) {
      counts.all++;
      if (REVIEW.has(sev)) counts.attention++;
      if (sev === "optimal") counts.optimal++;
    }
    const passes =
      state.filter === "all" || (state.filter === "attention" ? REVIEW.has(sev) : sev === "optimal");
    li.hidden = !(inScope && passes);
    if (!li.hidden) visible++;
  }
  for (const g of $$("#marker-groups .system-group")) {
    g.hidden = !g.querySelector("li:not([hidden])");
  }
  for (const b of $$("#marker-filter button[data-filter]")) {
    b.setAttribute("aria-pressed", String(b.dataset.filter === state.filter));
    const c = b.querySelector(".count");
    if (c) c.textContent = String(counts[b.dataset.filter] ?? 0);
  }
  for (const p of $$("#systems-strip .system-pill")) {
    p.setAttribute("aria-pressed", String(p.dataset.system === state.system));
  }
  renderMarkersMeta(visible, total);
  const empty = $("#marker-empty");
  empty.hidden = visible > 0;
  const emptyText = $("#marker-empty-text");
  if (emptyText) emptyText.textContent = q ? "No markers match that search." : "No markers match this filter.";
  if (state.drawer.open) updateDrawerNav();
}

function visibleRows() {
  return $$("#marker-groups .marker-row").filter((r) => !r.parentElement.hidden && !r.closest(".system-group").hidden);
}
const rowFor = (code) => $(`#marker-groups .marker-row[data-marker="${CSS.escape(code)}"]`);

function ensureVisible(code) {
  const row = rowFor(code);
  if (row && (row.parentElement.hidden || row.closest(".system-group").hidden)) {
    resetFilters();
  }
}

// ─── Drawer ─────────────────────────────────────────────────────────────────

function factorName(sentence) {
  let best = null;
  let bestAt = Infinity;
  for (const [name, re] of FACTOR_RULES) {
    const m = re.exec(sentence);
    if (m && m.index < bestAt) {
      best = name;
      bestAt = m.index;
    }
  }
  return best;
}

function overviewPanel(m, meta) {
  const interp = m.interpretation || {};
  const sev = sevOf(m);
  const flagged = REVIEW.has(sev);

  const reading = [interp.headline ? `${au(interp.headline).replace(/[.\s]+$/, "")}.` : "", au(interp.meaning || "")]
    .filter(Boolean)
    .join(" ");
  const takeawayHtml = `<div class="dossier-block"><p class="interpretation">${esc(reading || "No interpretation is available for this result.")}</p></div>`;

  const measuresHtml = meta.what_it_measures
    ? `<div class="dossier-block"><h4 class="block-title">What it measures</h4><p class="prose">${esc(au(meta.what_it_measures))}</p></div>`
    : "";

  const factors = interp.possible_factors || [];
  const factorsHtml = factors.length
    ? `<div class="dossier-block"><h4 class="block-title">${m.status === "optimal" ? "What may be supporting this" : "What this may mean"}</h4><ul class="plain-list">${factors
        .map((f) => `<li>${esc(au(f))}</li>`)
        .join("")}</ul></div>`
    : "";

  const pre = m.pre_analytical_factors || [];
  let worryHtml = "";
  if (pre.length) {
    const grouped = new Map();
    const extra = [];
    for (const s of pre) {
      const n = factorName(s);
      if (n) grouped.set(n, [...(grouped.get(n) || []), s]);
      else extra.push(s);
    }
    const items = FACTOR_RULES.filter(([n]) => grouped.has(n)).map(([n]) => [n, grouped.get(n).join(" ")]);
    if (extra.length) items.push(["Also worth knowing", extra.join(" ")]);
    worryHtml =
      `<div class="dossier-block"><div class="worry-card" id="worry-card"><h4 class="worry-title">Before you worry</h4>` +
      `<p class="worry-intro">Results shift for ordinary reasons. Check these before reading too much into one number.</p>` +
      `<ul class="factor-list">${items
        .map(([n, note]) => `<li class="factor"><span class="factor-name">${esc(n)}</span><span class="factor-note">${esc(au(note))}</span></li>`)
        .join("")}</ul></div></div>`;
  }

  // Flagged results elevate calm reassurance ("Before you worry") above possible causes.
  if (flagged) {
    return [takeawayHtml, worryHtml, factorsHtml, measuresHtml].filter(Boolean).join("");
  }
  return [takeawayHtml, measuresHtml, factorsHtml, worryHtml].filter(Boolean).join("");
}

const extLink = (href, text, cls = "tag") =>
  `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`;

const ORGAN_LABELS = {
  spleen: "Spleen",
  heart: "Heart",
  liver: "Liver",
  kidney: "Kidney",
  kidney_l: "Kidney",
  kidney_r: "Kidney",
  kidney_left: "Kidney",
  kidney_right: "Kidney",
  pancreas: "Pancreas",
  blood_vasculature: "Blood vasculature",
  brain: "Brain",
  muscles_full: "Skeletal muscle",
  skeleton_full: "Skeleton",
  lymph_node: "Lymph node",
  small_intestine: "Small intestine",
};
const normOrganKey = (key) =>
  String(key || "")
    .toLowerCase()
    .replace(/^(?:3d[-_](?:vh|allen)[-_][mf][-_]|bp3d[-_](?:vh[-_][mf][-_])?)/, "")
    .replace(/-/g, "_");
function organLabel(key) {
  const k = normOrganKey(key);
  return ORGAN_LABELS[k] || (k ? capFirst(k.replace(/_/g, " ")) : "");
}
function atlasOrganPhrase(key) {
  return ATLAS_ORGAN_NAMES[key] || ATLAS_ORGAN_NAMES[normOrganKey(key)] || (organLabel(key) ? organLabel(key).toLowerCase() : "this system");
}

const isOrganScope = (x) => x && x.match_scope === "organ_system";
function scopeNote(list) {
  const organ = list.filter(isOrganScope).length;
  if (!organ) return "";
  return organ === list.length
    ? "Mined for the organ system as a whole, not for this marker alone."
    : "Items marked organ level are mined for the organ system as a whole, not for this marker alone.";
}
const organBadge = (x, list) =>
  isOrganScope(x) && list.some((y) => !isOrganScope(y)) ? `<span class="evidence-id">organ level</span>` : "";

function fmtFdr(fdr) {
  const v = Number(fdr);
  if (v === 0) return "FDR < 1e-16";
  return `FDR ${v.toExponential(1)}`;
}

function biologyPanel(m, meta) {
  const bio = meta.mined_biology || {};
  const parts = [];
  const kv = [];
  const organ = organLabel(meta.atlas_organ_key) || ORGAN_SYSTEM_NAMES[meta.organ_system_id] || "";
  if (organ || meta.uberon_id) {
    kv.push(
      `<dt>Organ</dt><dd>${esc(organ)}${
        meta.uberon_id
          ? ` ${extLink(`https://www.ebi.ac.uk/ols4/ontologies/uberon/classes?obo_id=${encodeURIComponent(meta.uberon_id)}`, meta.uberon_id)}`
          : ""
      }</dd>`
    );
  }
  if (bio.gene_symbol) kv.push(`<dt>Gene</dt><dd>${esc(bio.gene_symbol)}</dd>`);
  if (bio.protein_name || bio.uniprot_id) {
    kv.push(
      `<dt>Protein</dt><dd>${esc(capFirst(bio.protein_name || ""))}${
        bio.uniprot_id ? ` ${extLink(`https://www.uniprot.org/uniprotkb/${encodeURIComponent(bio.uniprot_id)}`, `UniProt ${bio.uniprot_id}`)}` : ""
      }</dd>`
    );
  }
  const pdb = (bio.pdb_structures || []).filter((s) => s.pdb_id && s.match_scope === "gene_direct");
  if (pdb.length) {
    kv.push(
      `<dt>Structure</dt><dd>${pdb
        .slice(0, 3)
        .map((s) => extLink(`https://www.rcsb.org/structure/${encodeURIComponent(s.pdb_id)}`, `PDB ${s.pdb_id}`))
        .join(" ")}</dd>`
    );
  }
  let prose = bio.protein_summary ? String(bio.protein_summary).trim().split(/(?<=\.)\s+/).slice(0, 2).join(" ").trim() : "";
  if (prose && !/[.!?]$/.test(prose)) prose += ".";
  if (kv.length || prose) {
    parts.push(
      `<div class="dossier-block">${kv.length ? `<dl class="kv">${kv.join("")}</dl>` : ""}${prose ? `<p class="prose">${esc(au(prose))}</p>` : ""}</div>`
    );
  }
  const rx = (bio.reactome_pathways || []).filter((p) => p.name).slice(0, 5);
  if (rx.length) {
    parts.push(
      `<div class="dossier-block"><h4 class="block-title">Reactome pathways</h4>` +
        (scopeNote(rx) ? `<p class="block-note">${esc(scopeNote(rx))}</p>` : "") +
        `<ul class="evidence-list">${rx
          .map(
            (p) =>
              `<li><span class="evidence-name">${esc(p.name)}${p.st_id ? `<span class="evidence-id">${esc(p.st_id)}</span>` : ""}${organBadge(p, rx)}</span>` +
              (isNum(p.fdr) ? `<span class="metric-pill">${esc(fmtFdr(p.fdr))}</span>` : "") +
              `</li>`
          )
          .join("")}</ul></div>`
    );
  }
  const ot = (bio.open_targets_diseases || [])
    .filter((d) => d.name)
    .sort((a, b) => Number(isOrganScope(a)) - Number(isOrganScope(b)))
    .slice(0, 5);
  if (ot.length) {
    parts.push(
      `<div class="dossier-block"><h4 class="block-title">Open Targets disease associations</h4>` +
        `<p class="block-note">${esc(`Population biology link, not a diagnosis.${scopeNote(ot) ? ` ${scopeNote(ot)}` : ""}`)}</p>` +
        `<ul class="evidence-list">${ot
          .map(
            (d) =>
              `<li><span class="evidence-name">${esc(capFirst(au(d.name)))}${organBadge(d, ot)}</span>${
                isNum(d.overall_score) ? `<span class="metric-pill">score ${fmt(d.overall_score, 2)}</span>` : ""
              }</li>`
          )
          .join("")}</ul></div>`
    );
  }
  const drugs = bio.chembl_drugs || [];
  if (drugs.length) {
    const classesOf = (list) =>
      [...new Set(list.map((d) => d.mechanism_summary || d.name).filter(Boolean))].slice(0, 8);
    const tagRow = (list) =>
      `<div class="tag-row">${classesOf(list).map((c) => `<span class="tag">${esc(capFirst(String(c).toLowerCase()))}</span>`).join("")}</div>`;
    const direct = drugs.filter((d) => !isOrganScope(d));
    const organLevel = drugs.filter(isOrganScope);
    let body;
    if (direct.length && organLevel.length) {
      body = tagRow(direct) + `<p class="block-note">${esc(scopeNote(drugs))}</p>` + tagRow(organLevel);
    } else {
      body = (scopeNote(drugs) ? `<p class="block-note">${esc(scopeNote(drugs))}</p>` : "") + tagRow(drugs);
    }
    parts.push(`<div class="dossier-block"><h4 class="block-title">ChEMBL drug classes</h4>${body}</div>`);
  }
  const cascade = (bio.dysfunction_cascades || [])[0];
  const axis = (bio.inter_organ_axes || [])[0];
  const organPhrase = atlasOrganPhrase(meta.atlas_organ_key);
  const atlasHref = `../?${new URLSearchParams({ sys: meta.organ_system_id || "", struct: meta.uberon_id || "" }).toString()}`;
  const cta =
    `<a class="btn btn-primary btn-block cta-atlas" id="atlas-cta" href="${esc(atlasHref)}">Explore ${esc(organPhrase)} in 3D Atlas ` +
    `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg></a>`;
  let card = "";
  if (cascade || axis) {
    const steps = cascade
      ? [
          ["Trigger.", cascade.molecular_trigger],
          ["In the cell.", cascade.cellular_dysfunction],
          ["In the organ.", cascade.organ_hemodynamic_defect],
          ["What people notice.", cascade.clinical_manifestation],
        ].filter(([, t]) => t)
      : [];
    const axisTags = axis
      ? [ORGAN_SYSTEM_NAMES[axis.source_organ_system_id], ORGAN_SYSTEM_NAMES[axis.target_organ_system_id]].filter(Boolean)
      : [];
    card =
      `<div class="cascade-card"><h4 class="block-title">Dysfunction cascade</h4>` +
      (cascade?.name ? `<p class="block-note">${esc(au(cascade.name))}. A textbook example from this organ system, not a reading of your result.</p>` : "") +
      (steps.length ? `<ol class="cascade">${steps.map(([l, t]) => `<li><strong>${esc(l)}</strong> ${esc(au(t))}</li>`).join("")}</ol>` : "") +
      (axisTags.length >= 2
        ? `<div class="axis"><span class="axis-label">Inter-organ axis</span>${axisTags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>`
        : "") +
      `</div>`;
  }
  parts.push(`<div class="dossier-block">${card}${cta}</div>`);
  return parts.join("");
}

function clinicianPanel(m) {
  const parts = [];
  const qs = m.clinician_questions || [];
  const pinned = new Set(getPinnedQuestions());
  if (qs.length) {
    parts.push(
      `<div class="dossier-block"><h4 class="block-title">Questions for your GP</h4>` +
        `<p class="block-note">Pin any question to prioritise it on your 1-page Doctor Brief.</p>` +
        `<ol class="question-list">${qs
          .map((q) => {
            const qText = au(q);
            const isPinned = pinned.has(qText);
            return (
              `<li><label class="q-pin">` +
                `<span class="q-pin-text">${esc(qText)}</span>` +
                `<span class="q-pin-control">` +
                  `<input type="checkbox" class="q-pin-input" data-pin-question="${esc(qText)}"${isPinned ? " checked" : ""}>` +
                  `<span>${isPinned ? "In Brief" : "Include in Brief"}</span>` +
                `</span>` +
              `</label></li>`
            );
          })
          .join("")}</ol></div>`
    );
  }
  const paired = (m.paired_followup_tests || []).filter((c) => state.byCode[c] && c !== m.code);
  if (paired.length) {
    parts.push(
      `<div class="dossier-block"><h4 class="block-title">Commonly paired follow-up labs</h4><div class="marker-links">${paired
        .map(markerChip)
        .join("")}</div></div>`
    );
  }
  const levers = m.lifestyle_levers || [];
  if (levers.length) {
    parts.push(
      `<div class="dossier-block"><h4 class="block-title">Modifiable levers</h4><ul class="lever-list">${levers
        .map((l) => `<li><span class="lever-note">${esc(au(l))}</span></li>`)
        .join("")}</ul></div>`
    );
  }
  return parts.join("") || `<div class="dossier-block"><p class="prose">No clinician notes are available for this marker.</p></div>`;
}

function sourcesPanel(m, meta) {
  const bio = meta.mined_biology || {};
  const used = new Set(["CLINICAL_REFERENCE_GUIDANCE"]);
  if ((bio.reactome_pathways || []).length) used.add("REACTOME");
  if ((bio.open_targets_diseases || []).length) used.add("OPEN_TARGETS");
  if ((bio.chembl_drugs || []).length) used.add("CHEMBL");
  if ((bio.pdb_structures || []).some((s) => s.match_scope === "gene_direct")) used.add("RCSB_PDB");
  if (bio.uniprot_id || bio.protein_name) used.add("UNIPROT_SWISSPROT");
  if (meta.uberon_id) used.add("NIH_HRA_ASCTB");
  if ((bio.dysfunction_cascades || []).length || (bio.inter_organ_axes || []).length || bio.v1_clinical_record) used.add("HUMAN_PHYSIOLOGY_V1");
  const badges = (state.knowledge.provenance_sources || [])
    .filter((s) => used.has(s.source_id))
    .map((s) => {
      const info = SOURCE_INFO[s.source_id] || { name: s.name, href: null };
      const mined = s.ingested_at ? ` · mined ${String(s.ingested_at).slice(0, 7)}` : "";
      const metaTxt = `${s.version_or_release || ""}${mined}`.replace(/^ · /, "");
      const inner = `<span class="source-name">${esc(info.name)}</span><span class="source-meta">${esc(metaTxt)}</span>`;
      return info.href
        ? `<a class="source-badge" href="${esc(info.href)}" target="_blank" rel="noopener">${inner}</a>`
        : `<span class="source-badge">${inner}</span>`;
    });
  return (
    `<div class="dossier-block"><h4 class="block-title">Where this comes from</h4><div class="provenance">${badges.join("")}</div></div>` +
    `<div class="dossier-block"><h4 class="block-title">Clinical notice</h4><div class="disclaimer">` +
    `<p>${esc(au(state.knowledge.disclaimer || ""))}</p>` +
    `<p>Ranges shown are typical adult values for the selected sex. Your laboratory's printed reference interval takes precedence. If a result is flagged as critical, contact your doctor or an urgent care service today; if you feel unwell, call 000.</p>` +
    `</div></div>`
  );
}

function renderDrawerDelta(delta, unit) {
  const box = $("#drawer-delta");
  if (!box) return;
  if (!delta) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }
  const title = `Change since ${state.baselineLabel || "baseline"}`;
  if (delta.transition === "new") {
    box.innerHTML =
      `<div class="drawer-delta-head"><span class="drawer-delta-title">${esc(title)}</span>` +
      `<span class="drawer-delta-figures">New in this panel</span></div>` +
      `<p class="drawer-delta-line">${esc(au(delta.summaryLine))}</p>`;
    box.hidden = false;
    return;
  }
  const pct =
    isNum(delta.pctDelta) && delta.direction !== "flat"
      ? `<span class="drawer-delta-pct" data-tone="${deltaTone(delta)}">${delta.pctDelta > 0 ? "+" : ""}${delta.pctDelta}%</span>`
      : `<span class="drawer-delta-pct">Steady</span>`;
  box.innerHTML =
    `<div class="drawer-delta-head">` +
      `<span class="drawer-delta-title">${esc(title)}</span>` +
      `<span class="drawer-delta-figures">${esc(delta.prevFormatted)} → ${esc(delta.currentFormatted)} ${esc(unit)}${pct}</span>` +
    `</div>` +
    `<p class="drawer-delta-line">${esc(au(delta.summaryLine))}</p>`;
  box.hidden = false;
}

function fillDrawer() {
  const code = state.drawer.code;
  const m = state.evalByCode[code];
  const meta = state.byCode[code];
  if (!m || !meta) return;
  const sev = sevOf(m);
  const unit = prettyUnit(m.displayUnit);
  const drawer = $("#marker-drawer");
  drawer.dataset.status = sev;
  $("#drawer-system").textContent = SYSTEM_NAMES[m.system_group_id] || m.system_group_label || "";
  $("#drawer-title").textContent = au(m.name);
  $("#drawer-sub").textContent = au(m.plain_subtitle || "");
  $("#drawer-value").textContent = m.displayFormatted;
  $("#drawer-unit").textContent = unit;
  const pill = $("#drawer-status");
  pill.dataset.status = sev;
  pill.textContent = DRAWER_STATUS[m.status] || PILL[sev];

  const siVal = fmt(m.canonicalValue, meta.si.decimals);
  const usVal = fmt(convertValue(code, m.canonicalValue, "si", "us", meta), meta.us.decimals);
  $("#drawer-equiv").innerHTML =
    `<span data-units="si"><i>SI</i>${esc(siVal)} ${esc(prettyUnit(meta.si.unit))}</span>` +
    `<span data-units="us"><i>US</i>${esc(usVal)} ${esc(prettyUnit(meta.us.unit))}</span>`;

  const delta = state.comparison?.hasComparison ? state.comparison.byCode[code] : null;
  const geomOpts = { status: m.status };
  if (delta && delta.direction !== "flat" && isNum(delta.prevValue)) {
    geomOpts.previousValue = delta.prevValue;
    geomOpts.previousStatus = delta.prevStatus;
  }
  const geom = computeSpectrumGeometry(m.displayBand, m.displayValue, geomOpts);
  const dec = m.displayDecimals ?? 1;
  $("#drawer-spectrum").innerHTML =
    renderSpectrumFlagHTML(geom, m.displayFormatted) +
    renderSpectrumSVG(m.displayBand, m.displayValue, { size: "lg", ...geomOpts, geometry: geom }) +
    renderSpectrumScaleHTML(geom, (v) => fmtTrim(v, dec)) +
    renderSpectrumLegendHTML(geom) +
    renderSpectrumRangeSummaryHTML(geom, m.displayBand, (v) => fmtTrim(v, dec), unit, m.status);

  renderDrawerDelta(delta, unit);

  $("#panel-overview").innerHTML = overviewPanel(m, meta);
  $("#panel-biology").innerHTML = biologyPanel(m, meta);
  $("#panel-clinician").innerHTML = clinicianPanel(m);
  $("#panel-sources").innerHTML = sourcesPanel(m, meta);
  selectTab($("#drawer-tabs"), state.drawer.tab, false);
  updateDrawerNav();
}

function updateDrawerNav() {
  const rows = visibleRows();
  const i = rows.findIndex((r) => r.dataset.marker === state.drawer.code);
  $("#drawer-position").textContent = i >= 0 ? `${i + 1} of ${rows.length}` : "";
  $("#drawer-prev").disabled = i <= 0;
  $("#drawer-next").disabled = i < 0 || i >= rows.length - 1;
}

function markCurrentRow() {
  for (const r of $$("#marker-groups .marker-row[aria-current]")) r.removeAttribute("aria-current");
  const row = rowFor(state.drawer.code);
  if (row) row.setAttribute("aria-current", "true");
}

function hashFor(code) {
  return `#marker=${String(code).toLowerCase()}`;
}
function codeFromHash() {
  const m = /^#marker=([A-Za-z0-9_\-]+)/.exec(location.hash || "");
  if (!m) return null;
  const want = m[1].toUpperCase().replace(/-/g, "_");
  return state.evalByCode[want] ? want : null;
}

function openDrawer(code, trigger) {
  if (!state.evalByCode[code]) return;
  const wasOpen = state.drawer.open;
  ensureVisible(code);
  state.drawer.code = code;
  state.drawer.trigger = rowFor(code) || trigger || state.drawer.trigger;
  fillDrawer();
  markCurrentRow();
  const drawer = $("#marker-drawer");
  $("#drawer-scroll").scrollTop = 0;
  if (!wasOpen) {
    state.drawer.open = true;
    state.pushedDrawerHistory = false;
    drawer.classList.add("is-open");
    $("#drawer-backdrop").classList.add("is-open");
    document.body.classList.add("has-overlay");
    drawer.removeAttribute("inert");
    drawer.setAttribute("aria-hidden", "false");
    drawer.focus({ preventScroll: true });
  }
  if (location.hash !== hashFor(code)) {
    if (wasOpen) history.replaceState(null, "", hashFor(code));
    else {
      location.hash = hashFor(code);
      state.pushedDrawerHistory = true;
    }
  }
}

function closeDrawer(opts = {}) {
  if (!state.drawer.open) return;
  state.drawer.open = false;
  const drawer = $("#marker-drawer");
  drawer.classList.remove("is-open");
  $("#drawer-backdrop").classList.remove("is-open");
  document.body.classList.remove("has-overlay");
  drawer.setAttribute("inert", "");
  drawer.setAttribute("aria-hidden", "true");
  for (const r of $$("#marker-groups .marker-row[aria-current]")) r.removeAttribute("aria-current");
  if (!opts.fromHash && /^#marker=/.test(location.hash)) {
    if (state.pushedDrawerHistory) history.back();
    else history.replaceState(null, "", location.pathname + location.search);
  }
  state.pushedDrawerHistory = false;
  const target = rowFor(state.drawer.code) || (state.drawer.trigger?.isConnected ? state.drawer.trigger : null);
  if (target && !opts.noFocus) target.focus({ preventScroll: false });
}

function stepDrawer(dir) {
  const rows = visibleRows();
  const i = rows.findIndex((r) => r.dataset.marker === state.drawer.code);
  const next = rows[i + dir];
  if (i < 0 || !next) return;
  openDrawer(next.dataset.marker, next);
  next.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
}

function focusables(root) {
  return $$(
    'a[href], button:not([disabled]), summary, input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])',
    root
  ).filter((el) => el.tabIndex >= 0 && !el.closest("[hidden]") && el.getClientRects().length > 0);
}

function onDrawerKeydown(e) {
  if (!state.drawer.open) return;
  if (document.querySelector("dialog[open]")) return;
  const drawer = $("#marker-drawer");
  if (e.key === "Escape") {
    e.preventDefault();
    closeDrawer();
    return;
  }
  if (e.key === "Tab") {
    const f = focusables(drawer);
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    const active = document.activeElement;
    if (!drawer.contains(active)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && (active === first || active === drawer)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
    return;
  }
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const t = e.target;
    if (t.closest?.('[role="tablist"]') || t.matches?.("input, textarea, select, [contenteditable]")) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    stepDrawer(e.key === "ArrowLeft" ? -1 : 1);
  }
}

function onGlobalKeydown(e) {
  if (state.drawer.open || document.querySelector("dialog[open]")) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const active = document.activeElement;
  const search = $("#marker-search");

  if (e.key === "Escape" && active === search) {
    if (search.value) {
      e.preventDefault();
      search.value = "";
      state.search = "";
      applyFilters();
    } else {
      search.blur();
    }
    return;
  }

  const inField = active?.matches?.("input, textarea, select, [contenteditable]");
  if (inField) return;

  if (e.key === "/") {
    e.preventDefault();
    search?.focus();
    search?.select?.();
    return;
  }

  if (e.key === "j" || e.key === "J" || e.key === "k" || e.key === "K") {
    const rows = visibleRows();
    if (!rows.length) return;
    const idx = rows.indexOf(active);
    const dir = e.key === "j" || e.key === "J" ? 1 : -1;
    const next = idx < 0 ? (dir > 0 ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, idx + dir));
    e.preventDefault();
    rows[next].focus();
    rows[next].scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  }
}

// ─── Tabs (drawer and input modal) ──────────────────────────────────────────

function selectTab(tablist, name, focus) {
  const tabs = $$('[role="tab"]', tablist);
  const tab = tabs.find((t) => t.dataset.tab === name) || tabs[0];
  const scope = tablist.parentElement;
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
  }
  for (const p of $$('[role="tabpanel"][data-tab]', scope.closest("aside, dialog") || scope)) {
    p.hidden = p.dataset.tab !== tab.dataset.tab;
  }
  if (focus) tab.focus();
  if (tablist.id === "drawer-tabs" && state.drawer.open) tab.scrollIntoView({ inline: "nearest", block: "nearest" });
  return tab.dataset.tab;
}

function initTabs(tablist, onChange) {
  tablist.addEventListener("click", (e) => {
    const t = e.target.closest('[role="tab"]');
    if (!t) return;
    onChange(selectTab(tablist, t.dataset.tab, false));
  });
  tablist.addEventListener("keydown", (e) => {
    const tabs = $$('[role="tab"]', tablist);
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let j = null;
    if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = tabs.length - 1;
    if (j === null) return;
    e.preventDefault();
    e.stopPropagation();
    onChange(selectTab(tablist, tabs[j].dataset.tab, true));
  });
}

// ─── Doctor brief ───────────────────────────────────────────────────────────

function refText(m) {
  return formatBandRange(m.displayBand, m, state.units, {
    kind: "lab",
    decimals: m.displayDecimals,
    alreadyConverted: true,
  });
}

// One A4 page at the print stylesheet's 10 pt: rough heights in CSS px, checked against PDFs.
const BRIEF_PAGE_BUDGET = 920;
function estimateBrief({ summary, gpNote, flagged, more, indices, questions }) {
  const lines = (s, perLine) => Math.max(1, Math.ceil(String(s).length / perLine));
  let h = 62 + 59; // head + disclaimer
  h += 45 + 21 * lines(summary, 90) + (gpNote ? 28 + 18 * lines(gpNote, 86) : 0);
  h += 45 + (flagged ? 33 + 30 * flagged : 22) + (more ? 22 : 0);
  h += 45 + (indices ? 33 + 30 * indices : 22);
  h += 45 + questions.reduce((a, q) => a + (String(q).length > 88 ? 50 : 30), 0);
  return h;
}

function sortFlagged(list) {
  const order = Object.fromEntries(state.knowledge.biomarkers.map((b, i) => [b.code, i]));
  return list
    .filter((m) => REVIEW.has(sevOf(m)))
    .sort((a, b) => SEV_RANK[sevOf(b)] - SEV_RANK[sevOf(a)] || order[a.code] - order[b.code]);
}

function briefQuestionCandidates(flagged) {
  const pinned = getPinnedQuestions();
  const suggested = [];
  const seen = new Set(pinned);
  const pools = flagged.map((m) => (m.clinician_questions || []).slice());
  for (let round = 0; suggested.length < 8 && pools.some((q) => q.length); round++) {
    for (const pool of pools) {
      const rawQ = pool.shift();
      const q = rawQ ? au(rawQ) : "";
      if (q && !seen.has(q)) {
        seen.add(q);
        suggested.push(q);
        if (suggested.length >= 8) break;
      }
    }
  }
  if (!pinned.length && !suggested.length) {
    for (const dq of DEFAULT_QUESTIONS) {
      if (!seen.has(dq)) {
        seen.add(dq);
        suggested.push(dq);
      }
    }
  }
  return { pinned, suggested, all: [...pinned, ...suggested] };
}

function briefModel() {
  const r = state.report;
  const panel = currentPanel();
  const p = r.profile || {};
  const sc = r.summaryCounts;
  const flagged = sortFlagged(r.evaluatedMarkers);
  const date = new Date().toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
  const metaParts = [`Prepared ${date}`, `${sexLabel(p.sex)}${isNum(p.age) ? `, ${p.age} y` : ""}`, `${state.units === "us" ? "US" : "SI"} units`];
  if (panel.context) metaParts.push(panel.id === "user" && panel.context === "Your results" ? "patient-entered results" : panel.id === "user" ? panel.context : `sample profile: ${panel.context.toLowerCase()}`);

  const sentences = [];
  if (sc.critical) {
    const crit = (r.criticalAlerts || []).slice(0, 3).map((a) => {
      const m = state.evalByCode[a.code];
      return `${au(a.short_name || a.name)} ${m.displayFormatted} ${prettyUnit(m.displayUnit)}`;
    });
    if (sc.critical > 3) crit.push(`${sc.critical - 3} more`);
    sentences.push(`${sc.critical} ${plural(sc.critical, "result is", "results are")} in a range that needs prompt review: ${sentenceList(crit)}.`);
  }
  const counts = [`${sc.optimal} in the optimal range`];
  if (sc.watch) counts.push(`${sc.watch} worth watching`);
  if (sc.attention) counts.push(`${sc.attention} outside the reference interval`);
  if (sc.critical) counts.push(`${sc.critical} in an urgent range`);
  sentences.push(`${sc.total} ${plural(sc.total, "marker")} measured: ${sentenceList(counts)}.`);
  if (state.comparison?.hasComparison && state.comparison.summary.headline) {
    sentences.push(`Since ${state.baselineLabel || "baseline"}: ${au(state.comparison.summary.headline)}.`);
  }
  const pats = (r.patterns || []).filter((x) => x.severity !== "optimal").slice(0, 3);
  if (pats.length) {
    sentences.push(`Patterns noted: ${pats.map((x) => (PATTERN_TITLES[x.id] || x.title).toLowerCase()).join("; ")}.`);
  }

  const cand = briefQuestionCandidates(flagged);
  const excluded = new Set(getExcludedQuestions());
  const activeQuestions = cand.all.filter((q) => !excluded.has(q));
  const questions = activeQuestions.length ? activeQuestions : DEFAULT_QUESTIONS.slice();

  const indices = (r.derivedIndices || [])
    .filter((d) => d.id !== "APOB_LDL_CONCORDANCE" || d.severity !== "optimal")
    .map((d) => {
      const f = formatDerivedIndexValue(d, state.units);
      return {
        name: d.short_name || d.name,
        result: d.id === "TG_HDL_RATIO" && state.units === "si"
          ? `${f.formatted} (molar)`
          : `${f.formatted}${d.id === "CKD_EPI_2021_EGFR" ? " mL/min/1.73m²" : ""}`,
        ref: f.optimalRange,
        status: SEV_RANK[d.severity] !== undefined ? d.severity : "unknown",
        label: DIRECTION[d.status] || "–",
      };
    });

  const gpNote = getGpNote().trim();
  let shownFlagged = flagged.slice(0, 12);
  let shownIdx = indices.slice();
  let shownQ = questions.slice(0, 6);
  const summaryText = sentences.join(" ");
  const est = () =>
    estimateBrief({
      summary: summaryText,
      gpNote,
      flagged: shownFlagged.length,
      more: flagged.length - shownFlagged.length,
      indices: shownIdx.length,
      questions: shownQ,
    });
  while (est() > BRIEF_PAGE_BUDGET && shownQ.length > 3) shownQ.pop();
  while (est() > BRIEF_PAGE_BUDGET && shownIdx.some((i) => i.status === "optimal")) {
    shownIdx.splice(shownIdx.map((i) => i.status).lastIndexOf("optimal"), 1);
  }
  while (est() > BRIEF_PAGE_BUDGET && shownFlagged.length > 6) shownFlagged.pop();
  while (est() > BRIEF_PAGE_BUDGET && shownQ.length > 2) shownQ.pop();

  return {
    meta: metaParts.join(" · "),
    summary: summaryText,
    gpNote,
    flagged: shownFlagged,
    more: Math.max(0, flagged.length - shownFlagged.length),
    indices: shownIdx,
    questions: shownQ,
    candidates: cand,
    excluded,
    disclaimer: `${au(state.knowledge.disclaimer || "")} Prepared locally with Genesis Blood Intelligence. Check every value against the original laboratory report.`,
  };
}

function renderBriefCustomiser(b) {
  const noteInput = $("#brief-gp-note");
  if (noteInput && document.activeElement !== noteInput) {
    noteInput.value = getGpNote();
  }
  const summaryEl = $("#brief-q-summary");
  const listEl = $("#brief-q-list");
  if (!listEl || !summaryEl) return;
  const pinnedSet = new Set(b.candidates.pinned);
  const includedSet = new Set(b.questions);
  summaryEl.textContent = `Customise questions (${b.questions.length} included${b.candidates.pinned.length ? ` · ${b.candidates.pinned.length} pinned` : ""})`;
  listEl.innerHTML = b.candidates.all
    .map((q) => {
      const checked = !b.excluded.has(q) && (pinnedSet.has(q) || includedSet.has(q));
      const tag = pinnedSet.has(q) ? `<span class="brief-q-tag">Pinned</span>` : "";
      return (
        `<label class="brief-q-opt">` +
          `<input type="checkbox" data-brief-q="${esc(q)}"${checked ? " checked" : ""}>` +
          `<span>${esc(q)}</span>${tag}` +
        `</label>`
      );
    })
    .join("");
}

function rebuildBrief() {
  if (!state.report) return;
  const b = briefModel();
  renderBriefCustomiser(b);
  const row = (name, result, ref, status, label) =>
    `<tr><td>${esc(name)}</td><td class="num">${esc(result)}</td><td class="num">${esc(ref)}</td>` +
    `<td><span class="brief-status" data-status="${status}"><span class="status-dot" data-status="${status}"></span>${esc(label)}</span></td></tr>`;
  const head = `<thead><tr><th>Marker</th><th>Result</th><th>Reference</th><th>Status</th></tr></thead>`;
  const flaggedHTML = b.flagged.length
    ? `<table class="brief-table">${head}<tbody>${b.flagged
        .map((m) => row(au(m.name), `${m.displayFormatted} ${prettyUnit(m.displayUnit)}`, refText(m), sevOf(m), DIRECTION[m.status]))
        .join("")}</tbody></table>${b.more ? `<p>Plus ${b.more} more ${plural(b.more, "marker")} outside the optimal range.</p>` : ""}`
    : `<p>No measured marker falls outside its optimal range.</p>`;
  const indicesHTML = b.indices.length
    ? `<table class="brief-table">${head}<tbody>${b.indices.map((i) => row(i.name, i.result, i.ref, i.status, i.label)).join("")}</tbody></table>`
    : `<p>No derived indices could be calculated from this panel.</p>`;
  const noteHTML = b.gpNote ? `<p class="brief-gp-note"><strong>Patient context:</strong> ${esc(b.gpNote)}</p>` : "";
  $("#brief-sheet").innerHTML =
    `<header class="brief-head"><div><h1 class="brief-title">Blood panel summary for clinical review</h1>` +
    `<p class="brief-meta" id="brief-meta">${esc(b.meta)}</p></div>` +
    `<img class="brief-logo brand-wordmark-light" src="../assets/brand/logo-wordmark-light.png" alt="Genesis">` +
    `<img class="brief-logo brand-wordmark-dark" src="../assets/brand/logo-wordmark-dark.png" alt=""></header>` +
    `<section class="brief-section" id="brief-summary"><h2>Summary</h2><p>${esc(b.summary)}</p>${noteHTML}</section>` +
    `<section class="brief-section" id="brief-flagged"><h2>Flagged findings</h2>${flaggedHTML}</section>` +
    `<section class="brief-section" id="brief-indices"><h2>Derived indices</h2>${indicesHTML}</section>` +
    `<section class="brief-section" id="brief-questions"><h2>Questions I would like to discuss</h2><ol class="brief-questions">${b.questions
      .map((q) => `<li>${esc(q)}</li>`)
      .join("")}</ol></section>` +
    `<footer class="brief-disclaimer" id="brief-disclaimer">${esc(b.disclaimer)}</footer>`;
}

function briefPlainText() {
  const b = briefModel();
  const lines = ["Blood panel summary for clinical review", b.meta, "", "Summary", b.summary];
  if (b.gpNote) lines.push(`Patient context: ${b.gpNote}`);
  lines.push("", "Flagged findings");
  if (b.flagged.length) {
    for (const m of b.flagged) {
      lines.push(`- ${au(m.name)}: ${m.displayFormatted} ${prettyUnit(m.displayUnit)} (reference ${refText(m)}) · ${DIRECTION[m.status]}`);
    }
    if (b.more) lines.push(`- Plus ${b.more} more`);
  } else {
    lines.push("- None outside the optimal range");
  }
  lines.push("", "Derived indices");
  if (b.indices.length) for (const i of b.indices) lines.push(`- ${i.name}: ${i.result} (reference ${i.ref}) · ${i.label}`);
  else lines.push("- None calculated");
  lines.push("", "Questions I would like to discuss");
  b.questions.forEach((q, i) => lines.push(`${i + 1}. ${q}`));
  lines.push("", b.disclaimer);
  return lines.join("\n");
}

// ─── Input modal ────────────────────────────────────────────────────────────

function setStatus(el, text, kind) {
  text = text || "";
  el.textContent = text;
  if (kind) el.dataset.state = kind;
  else el.removeAttribute("data-state");
}

function updateManualFieldHint(field, code) {
  const meta = state.byCode[code];
  if (!field || !meta) return;
  const band = getReferenceBand(meta, state.input.sex);
  const optText = band
    ? formatBandRange(band, meta, state.units, { kind: "optimal", alreadyConverted: false })
    : "–";
  const optEl = field.querySelector(".manual-opt");
  if (optEl) optEl.textContent = `opt ${optText}`;
  const dot = field.querySelector(".manual-dot");
  const canon = state.input.manualCanon[code];
  if (isNum(canon)) {
    const ev = evaluateMarker(meta, Number(canon), state.input.sex);
    field.dataset.entered = "true";
    if (dot) dot.dataset.status = sevOf(ev);
  } else {
    field.removeAttribute("data-entered");
    if (dot) dot.dataset.status = "unknown";
  }
}

function buildManualFields() {
  const k = state.knowledge;
  const groups = SYSTEM_ORDER.map((id) => {
    const grp = (k.system_groups || []).find((g) => g.id === id);
    const codes = grp?.marker_codes?.length ? grp.marker_codes : k.biomarkers.filter((b) => b.system_group_id === id).map((b) => b.code);
    return [id, codes.filter((c) => state.byCode[c])];
  }).filter(([, c]) => c.length);
  $("#manual-fields").innerHTML = groups
    .map(
      ([id, codes]) =>
        `<fieldset class="manual-group" data-system="${esc(id)}"><legend>${esc(SYSTEM_NAMES[id])}</legend><div class="manual-grid">${codes
          .map((c) => {
            const meta = state.byCode[c];
            const search = [meta.name, au(meta.name), meta.short_name, ...(meta.aliases || []), SYSTEM_NAMES[id]]
              .filter(Boolean)
              .join(" ")
              .toLowerCase();
            return (
              `<label class="manual-field" data-marker="${esc(c)}" data-search="${esc(search)}">` +
              `<span class="manual-label-wrap">` +
                `<span class="manual-name-row"><span class="status-dot manual-dot" data-status="unknown" aria-hidden="true"></span><span class="manual-name">${esc(au(meta.name))}</span></span>` +
                `<span class="manual-opt"></span>` +
              `</span>` +
              `<input type="number" inputmode="decimal" step="any" min="0" name="${esc(c.toLowerCase())}" data-marker="${esc(c)}">` +
              `<span class="manual-unit">${esc(prettyUnit(meta[state.units].unit))}</span></label>`
            );
          })
          .join("")}</div></fieldset>`
    )
    .join("");
  refreshManualUnits();
}

function refreshManualUnits() {
  for (const input of $$("#manual-fields input[data-marker]")) {
    const code = input.dataset.marker;
    const meta = state.byCode[code];
    const field = input.closest(".manual-field");
    const unitEl = field?.querySelector(".manual-unit");
    if (unitEl) unitEl.textContent = prettyUnit(meta[state.units].unit);
    const canon = state.input.manualCanon[code];
    input.value = isNum(canon) ? fmtTrim(convertValue(code, canon, "si", state.units, meta), meta[state.units].decimals + 1) : "";
    updateManualFieldHint(field, code);
  }
}

function refreshManualHints() {
  for (const field of $$("#manual-fields .manual-field[data-marker]")) {
    updateManualFieldHint(field, field.dataset.marker);
  }
}

function filterManualFields(query) {
  const q = String(query || "").trim().toLowerCase();
  for (const field of $$("#manual-fields .manual-field")) {
    field.hidden = !!q && !(field.dataset.search || "").includes(q);
  }
  for (const grp of $$("#manual-fields .manual-group")) {
    grp.hidden = !grp.querySelector(".manual-field:not([hidden])");
  }
}

function mergeIntoManual(values) {
  for (const [code, v] of Object.entries(values || {})) {
    if (state.byCode[code] && isNum(v)) state.input.manualCanon[code] = Number(v);
  }
  refreshManualUnits();
}

function activeSourceValues() {
  const t = state.input.tab;
  if (t === "upload") return state.input.upload?.parse?.values || {};
  if (t === "paste") return state.input.paste?.parse?.values || {};
  return state.input.manualCanon;
}

function ageProblem() {
  const a = String(state.input.age ?? "").trim();
  if (!a) return null;
  const n = Number(a);
  return Number.isFinite(n) && n >= 18 && n <= 110 ? null : "Age must be a number from 18 to 110.";
}

function updateApplyState() {
  const n = Object.keys(activeSourceValues()).length;
  const ageErr = ageProblem();
  const btn = $("#apply-labs");
  btn.disabled = n === 0 || !!ageErr;
  const status = $("#input-status");
  if (ageErr) setStatus(status, ageErr, "error");
  else if (n) setStatus(status, `${n} ${plural(n, "marker")} ready to analyse`, "ok");
  else setStatus(status, "", null);
}

function handleUploadText(text, name) {
  const parse = parseLabInputText(String(text || ""), state.knowledge);
  state.input.upload = { parse, name };
  const n = parse.detected.length;
  const st = $("#upload-status");
  if (n) {
    const skipped = parse.unrecognized.length;
    setStatus(st, `${name} · ${n} ${plural(n, "marker")} read${skipped ? ` · ${skipped} ${plural(skipped, "line")} skipped` : ""}`, "ok");
    mergeIntoManual(parse.values);
  } else {
    setStatus(st, `No markers found in ${name}. Use columns named Biomarker, Value and Unit, or a JSON object of marker names and values.`, "error");
  }
  updateApplyState();
}

async function readFile(file) {
  if (!file) return;
  if (file.size > 2_000_000) {
    setStatus($("#upload-status"), `${file.name} is larger than 2 MB. Export only the results table as CSV or JSON.`, "error");
    return;
  }
  try {
    handleUploadText(await file.text(), file.name);
  } catch (_) {
    setStatus($("#upload-status"), `${file.name} could not be read. Try saving it again as CSV or JSON.`, "error");
  }
}

function previewUnmatchedReason(item) {
  if (!item || typeof item !== "object") return "Not recognised";
  if (item.kind === "unsupported_unit") {
    const m = /\(expected [^)]+\)/.exec(String(item.hint || ""));
    return m ? `Unsupported unit ${m[0]}` : "Unsupported unit";
  }
  if (item.kind === "censored_limit") return "Censored limit · read on lab report";
  if (item.kind === "missing_value") return au(item.hint || "No numeric result found");
  return "Not in catalogue";
}

function renderPreview(parse) {
  const list = $("#preview-list");
  const detected = parse?.detected || [];
  const detailed = Array.isArray(parse?.unrecognizedDetailed)
    ? parse.unrecognizedDetailed
    : (parse?.unrecognized || []).map((line) => ({ line, kind: "unknown", hint: "" }));
  const skippedHeaders = detailed.filter((u) => u.kind === "header_or_note");
  const unmatched = detailed.filter((u) => u.kind !== "header_or_note");

  const rows = detected.map((d) => {
    const meta = state.byCode[d.code];
    const dispUnit = meta[state.units].unit;
    const dispVal = convertValue(d.code, d.canonicalValue, "si", state.units, meta);
    const raw = `${d.qualifier || ""}${d.rawValue}${d.rawUnit ? ` ${d.rawUnit}` : ""}`;
    const norm = (u) => String(u || "").toLowerCase().replace(/µ|μ/g, "u").replace(/²/g, "2").replace(/\s+/g, "");
    const same = d.rawUnit ? norm(d.rawUnit) === norm(dispUnit) : !d.converted && state.units === "si";
    const st = same ? "ok" : "converted";
    const inferredBadge = d.confidence === "unit_inferred" ? `<span class="preview-badge">assumed unit — check</span>` : "";
    return (
      `<li class="preview-row" data-state="${st}"><span class="preview-name">${esc(au(meta.name))}${inferredBadge}</span>` +
      `<span class="preview-raw">${esc(raw)}</span><span class="preview-arrow">${same ? "=" : "→"}</span>` +
      `<span class="preview-value">${esc(fmt(dispVal, meta[state.units].decimals))} ${esc(prettyUnit(dispUnit))}</span></li>`
    );
  });

  for (const item of unmatched.slice(0, 6)) {
    const line = String(item.line || "");
    const short = line.length > 60 ? `${line.slice(0, 57)}…` : line;
    rows.push(
      `<li class="preview-row" data-state="unmatched"><span class="preview-name">${esc(short)}</span>` +
        `<span class="preview-raw"></span><span class="preview-arrow"></span><span class="preview-value">${esc(previewUnmatchedReason(item))}</span></li>`
    );
  }
  if (unmatched.length > 6) {
    rows.push(
      `<li class="preview-row" data-state="unmatched"><span class="preview-name">${unmatched.length - 6} more ${plural(unmatched.length - 6, "line")}</span>` +
        `<span class="preview-raw"></span><span class="preview-arrow"></span><span class="preview-value">not recognised</span></li>`
    );
  }

  list.innerHTML = rows.join("");
  $("#parse-count").textContent = String(detected.length);

  const skipBox = $("#preview-skipped");
  if (skipBox) {
    skipBox.hidden = skippedHeaders.length === 0;
    const skipSummary = $("#preview-skipped-summary");
    if (skipSummary) {
      skipSummary.textContent = `Skipped headers and notes (${skippedHeaders.length})`;
    }
    const skipList = $("#preview-skipped-list");
    if (skipList) {
      skipList.innerHTML = skippedHeaders
        .slice(0, 12)
        .map((u) => {
          const text = String(u.line || "");
          const clipped = text.length > 72 ? `${text.slice(0, 69)}…` : text;
          return `<li>${esc(clipped)}</li>`;
        })
        .join("");
    }
  }

  $("#preview-empty").hidden = rows.length > 0 || skippedHeaders.length > 0;
}

function parsePaste() {
  const text = $("#paste-text").value;
  const st = $("#paste-status");
  if (!text.trim()) {
    state.input.paste = null;
    renderPreview(null);
    setStatus(st, "", null);
    updateApplyState();
    return;
  }
  const parse = parseLabInputText(text, state.knowledge);
  state.input.paste = { parse };
  renderPreview(parse);
  const detailed = Array.isArray(parse.unrecognizedDetailed) ? parse.unrecognizedDetailed : [];
  const headersCount = detailed.filter((u) => u.kind === "header_or_note").length;
  const otherUnrec = parse.unrecognized.length - headersCount;
  const n = parse.detected.length;
  if (n) {
    const bits = [`${n} ${plural(n, "marker")} recognised`];
    if (headersCount) bits.push(`${headersCount} ${plural(headersCount, "note")} skipped`);
    if (otherUnrec > 0) bits.push(`${otherUnrec} to check`);
    setStatus(st, bits.join(" · "), "ok");
    mergeIntoManual(parse.values);
  } else {
    setStatus(st, "No markers recognised. Each line needs a marker name followed by a number, for example: Ferritin 45 ug/L.", "error");
  }
  updateApplyState();
}

function setSex(sex) {
  state.input.sex = sex === "male" ? "male" : "female";
  for (const b of $$("#profile-sex [role='radio']")) {
    const on = b.dataset.sex === state.input.sex;
    b.setAttribute("aria-checked", String(on));
    b.tabIndex = on ? 0 : -1;
  }
  if ($("#manual-fields")?.children.length) refreshManualHints();
}

function openInput(tab) {
  const dlg = $("#input-modal");
  const prof = state.userPanel?.profile;
  if (prof) {
    setSex(prof.sex);
    state.input.age = isNum(prof.age) ? String(prof.age) : "";
  } else {
    setSex(state.input.sex);
  }
  if (!Object.keys(state.input.manualCanon).length && state.userPanel?.values) {
    mergeIntoManual(state.userPanel.values);
  }
  $("#profile-age").value = state.input.age;
  const keepWrap = $("#keep-baseline-wrap");
  if (keepWrap) {
    keepWrap.hidden = !(state.userPanel && Object.keys(state.userPanel.values || {}).length > 0);
  }
  const mf = $("#manual-filter");
  if (mf && mf.value) {
    mf.value = "";
    filterManualFields("");
  }
  if (tab) state.input.tab = selectTab($("#input-tabs"), tab, false);
  updateApplyState();
  if (!dlg.open) dlg.showModal();
}

function applyLabs() {
  const vals = activeSourceValues();
  const n = Object.keys(vals).length;
  if (!n) {
    setStatus($("#input-status"), "No markers recognised yet. Add at least one marker name with a number.", "error");
    return;
  }
  if (ageProblem()) return updateApplyState();

  const keepBox = $("#keep-baseline");
  if (keepBox?.checked && state.userPanel && Object.keys(state.userPanel.values || {}).length) {
    const prevLabel =
      state.userSnapshotId && PERSONAL_SNAPSHOTS?.[state.userSnapshotId]
        ? snapshotShortLabel(PERSONAL_SNAPSHOTS[state.userSnapshotId], state.userSnapshotId)
        : state.userPanel.profile?.context || "Previous panel";
    state.userBaseline = {
      label: prevLabel,
      values: { ...state.userPanel.values },
      profile: { ...state.userPanel.profile },
    };
    store("session", SS_USER_BASELINE, JSON.stringify(state.userBaseline));
    state.compare = true;
  }

  const age = String(state.input.age || "").trim();
  state.userSnapshotId = null;
  state.userPanel = {
    values: { ...vals },
    profile: { sex: state.input.sex, age: age ? Number(age) : null, context: "" },
  };
  store("session", SS_USER, JSON.stringify(state.userPanel));
  $("#input-modal").close();
  selectPersona("user");
}

// ─── Persona selection ──────────────────────────────────────────────────────

function openUnlock() {
  const dlg = $("#unlock-modal");
  if (!dlg) return;
  const input = $("#unlock-passphrase");
  if (input) input.value = "";
  const st = $("#unlock-status");
  if (st) setStatus(st, "", null);
  if (!dlg.open) dlg.showModal();
  input?.focus();
}

function lockPersonalPanel() {
  if (!ENCRYPTED_PERSONAL_SNAPSHOTS) return;
  PERSONAL_SNAPSHOTS = null;
  state.userPanel = null;
  state.userSnapshotId = null;
  state.userBaseline = null;
  state.input.manualCanon = {};
  if ($("#manual-fields")?.children.length) refreshManualUnits();
  store("session", SS_UNLOCKED, null);
  store("session", SS_USER, null);
  store("session", SS_USER_BASELINE, null);
  const firstSample = state.knowledge?.sample_personas?.[0]?.id || "ENDURANCE_ATHLETE";
  buildPersonaChips();
  selectPersona(firstSample);
}

function selectPersona(id) {
  if (id === "user" && !state.userPanel) {
    if (hasEncryptedLocked()) openUnlock();
    else openInput();
    return;
  }
  if (id !== "user" && !personaById(id)) return;
  state.personaId = id;
  state.openIndexId = null;
  store("session", SS_PERSONA, id);
  render();
}

// ─── Wiring ─────────────────────────────────────────────────────────────────

function wireDialogs() {
  for (const dlg of $$("dialog.modal")) {
    dlg.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) {
        dlg.close();
        return;
      }
      if (e.target === dlg) {
        const r = dlg.getBoundingClientRect();
        const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        if (!inside) dlg.close();
      }
    });
  }
}

function wire() {
  $("#unit-toggle").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-units]");
    if (b) setUnits(b.dataset.units);
  });

  $("#persona-switch").addEventListener("click", (e) => {
    const c = e.target.closest(".chip[data-persona]");
    if (c) selectPersona(c.dataset.persona);
  });

  $("#user-snapshot-switch")?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-snapshot]");
    if (!b || !PERSONAL_SNAPSHOTS?.[b.dataset.snapshot]) return;
    loadUserSnapshot(b.dataset.snapshot);
    store("session", SS_USER, JSON.stringify(state.userPanel));
    selectPersona("user");
  });

  $("#compare-toggle")?.addEventListener("click", () => {
    state.compare = !state.compare;
    render();
  });

  $("#lock-user-panel")?.addEventListener("click", () => {
    lockPersonalPanel();
  });

  $("#unlock-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = $("#unlock-passphrase");
    const st = $("#unlock-status");
    const btn = $("#unlock-submit");
    const pass = String(input?.value || "");
    if (!pass) {
      if (st) setStatus(st, "Enter the passphrase to unlock.", "error");
      return;
    }
    if (btn) btn.disabled = true;
    if (st) setStatus(st, "Decrypting locally…", null);
    try {
      await decryptPersonalSnapshots(pass);
      const firstKey = snapshotKeys()[0];
      if (firstKey) loadUserSnapshot(firstKey);
      store("session", SS_USER, JSON.stringify(state.userPanel));
      $("#unlock-modal")?.close();
      if (input) input.value = "";
      if (st) setStatus(st, "", null);
      buildPersonaChips();
      selectPersona("user");
    } catch (_) {
      if (st) setStatus(st, "Incorrect passphrase. Please try again.", "error");
      input?.select();
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $("#unlock-own-labs")?.addEventListener("click", () => {
    $("#unlock-modal")?.close();
    openInput();
  });

  // Clickable tally shortcuts in #synthesis-line and #triage-strip
  document.addEventListener("click", (e) => {
    const tallyBtn = e.target.closest("[data-tally-filter]");
    if (tallyBtn) {
      state.filter = tallyBtn.dataset.tallyFilter === "optimal" ? "optimal" : "attention";
      state.system = "all";
      state.search = "";
      const s = $("#marker-search");
      if (s) s.value = "";
      applyFilters();
      $("#markers")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
      return;
    }
    if (e.target.closest("[data-reset-filters]") || e.target.closest("#empty-reset-filters")) {
      resetFilters();
      return;
    }
    if (e.target.closest("[data-open-brief]")) {
      rebuildBrief();
      const dlg = $("#brief-modal");
      if (dlg && !dlg.open) dlg.showModal();
    }
  });

  // Triage cards & delta chips open dossier directly
  $("#triage-strip")?.addEventListener("click", (e) => {
    const card = e.target.closest("[data-marker]");
    if (card) openDrawer(card.dataset.marker, card);
  });

  $("#systems-strip").addEventListener("click", (e) => {
    const p = e.target.closest(".system-pill[data-system]");
    if (!p || p.disabled) return;
    const id = p.dataset.system;
    state.system = id === "all" || id === state.system ? "all" : id;
    applyFilters();
    if (state.system !== "all") {
      $("#markers").scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
    }
  });

  // Interactive derived indices ribbon & detail panel
  $("#indices-ribbon")?.addEventListener("click", (e) => {
    const cell = e.target.closest(".index-cell[data-index-id]");
    if (!cell) return;
    const id = cell.dataset.indexId;
    state.openIndexId = state.openIndexId === id ? null : id;
    renderIndices();
  });

  $("#index-detail")?.addEventListener("click", (e) => {
    if (e.target.closest("#close-index-detail")) {
      state.openIndexId = null;
      renderIndices();
    }
  });

  $("#marker-filter").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-filter]");
    if (!b) return;
    state.filter = b.dataset.filter;
    applyFilters();
  });

  $("#marker-sort")?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-sort]");
    if (!b || b.hidden) return;
    const next = b.dataset.sort;
    if (next === state.sort) return;
    state.sort = next;
    renderSortControls();
    renderMarkers();
    applyFilters();
    if (state.drawer.open) markCurrentRow();
  });

  const search = $("#marker-search");
  search.addEventListener("input", () => {
    state.search = search.value;
    applyFilters();
  });

  $("#marker-groups").addEventListener("click", (e) => {
    const row = e.target.closest(".marker-row");
    if (row) openDrawer(row.dataset.marker, row);
  });

  // Marker chips anywhere (patterns, critical banner, derived index detail, drawer follow-ups).
  document.addEventListener("click", (e) => {
    const chip = e.target.closest("button.marker-chip[data-marker]");
    if (!chip) return;
    const inDrawer = !!chip.closest("#marker-drawer");
    openDrawer(chip.dataset.marker, inDrawer ? state.drawer.trigger : chip);
    if (inDrawer) $("#marker-drawer").focus({ preventScroll: true });
  });

  // Interactive QPL question pinning inside drawer Tab 3
  $("#panel-clinician")?.addEventListener("change", (e) => {
    const cb = e.target.closest("input[data-pin-question]");
    if (!cb) return;
    const pinned = togglePinQuestion(cb.dataset.pinQuestion, cb.checked);
    const labelSpan = cb.parentElement?.querySelector("span");
    if (labelSpan) labelSpan.textContent = pinned ? "In Brief" : "Include in Brief";
    rebuildBrief();
  });

  $("#drawer-prev").addEventListener("click", () => stepDrawer(-1));
  $("#drawer-next").addEventListener("click", () => stepDrawer(1));
  $("#drawer-close").addEventListener("click", () => closeDrawer());
  $("#drawer-backdrop").addEventListener("click", () => closeDrawer());
  document.addEventListener("keydown", onDrawerKeydown);
  document.addEventListener("keydown", onGlobalKeydown);
  initTabs($("#drawer-tabs"), (tab) => {
    state.drawer.tab = tab;
  });

  window.addEventListener("hashchange", () => {
    const code = codeFromHash();
    if (code) {
      if (!state.drawer.open || state.drawer.code !== code) openDrawer(code, rowFor(code));
    } else if (state.drawer.open) {
      closeDrawer({ fromHash: true });
    }
  });

  // Input modal
  $("#open-input").addEventListener("click", () => openInput());
  initTabs($("#input-tabs"), (tab) => {
    state.input.tab = tab;
    updateApplyState();
  });
  $("#file-input").addEventListener("change", (e) => {
    readFile(e.target.files?.[0]);
    e.target.value = "";
  });
  const dz = $("#dropzone");
  dz.addEventListener("dragover", (e) => {
    e.preventDefault();
    dz.classList.add("is-dragover");
  });
  dz.addEventListener("dragleave", () => dz.classList.remove("is-dragover"));
  dz.addEventListener("drop", (e) => {
    e.preventDefault();
    dz.classList.remove("is-dragover");
    readFile(e.dataTransfer?.files?.[0]);
  });
  $("#load-sample-csv").addEventListener("click", async () => {
    const st = $("#upload-status");
    setStatus(st, "Loading sample…", null);
    try {
      const res = await fetch("../assets/samples/blood_panel_sample.csv", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      handleUploadText(await res.text(), "blood_panel_sample.csv");
    } catch (_) {
      setStatus(st, "The sample file could not be loaded. Try the paste tab's AU example instead.", "error");
    }
  });
  const paste = $("#paste-text");
  const debounced = debounce(parsePaste, 150);
  paste.addEventListener("input", debounced);
  $("#paste-clipboard")?.addEventListener("click", async () => {
    const st = $("#paste-status");
    try {
      if (!navigator.clipboard?.readText) throw new Error("unavailable");
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        setStatus(st, "Clipboard is empty. Copy your pathology results text first.", "error");
        return;
      }
      paste.value = clip;
      parsePaste();
    } catch (_) {
      setStatus(st, "Clipboard access was blocked. Click in the text box and press Ctrl+V or Cmd+V.", "error");
      paste.focus();
    }
  });
  $("#load-au-example").addEventListener("click", () => {
    paste.value = AU_EXAMPLE;
    parsePaste();
  });
  $("#manual-filter")?.addEventListener("input", (e) => {
    filterManualFields(e.target.value);
  });
  $("#manual-fields").addEventListener("input", (e) => {
    const input = e.target.closest("input[data-marker]");
    if (!input) return;
    const code = input.dataset.marker;
    const raw = input.value.trim();
    if (raw === "" || !Number.isFinite(Number(raw)) || Number(raw) < 0) delete state.input.manualCanon[code];
    else state.input.manualCanon[code] = convertValue(code, Number(raw), state.units, "si", state.byCode[code]);
    updateManualFieldHint(input.closest(".manual-field"), code);
    updateApplyState();
  });
  const sexGroup = $("#profile-sex");
  sexGroup.addEventListener("click", (e) => {
    const b = e.target.closest("[role='radio']");
    if (b) setSex(b.dataset.sex);
  });
  sexGroup.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    setSex(state.input.sex === "female" ? "male" : "female");
    $(`#profile-sex [data-sex="${state.input.sex}"]`).focus();
  });
  $("#profile-age").addEventListener("input", (e) => {
    state.input.age = e.target.value;
    updateApplyState();
  });
  $("#apply-labs").addEventListener("click", applyLabs);

  // Doctor brief
  $("#open-brief").addEventListener("click", () => {
    rebuildBrief();
    const dlg = $("#brief-modal");
    if (!dlg.open) dlg.showModal();
  });
  $("#brief-gp-note")?.addEventListener("input", (e) => {
    setGpNote(e.target.value);
    rebuildBrief();
  });
  $("#brief-q-list")?.addEventListener("change", (e) => {
    const cb = e.target.closest("input[data-brief-q]");
    if (!cb) return;
    toggleBriefQuestionInclusion(cb.dataset.briefQ, cb.checked);
    rebuildBrief();
    if (state.drawer.open && state.evalByCode[state.drawer.code]) {
      $("#panel-clinician").innerHTML = clinicianPanel(state.evalByCode[state.drawer.code]);
    }
  });
  $("#print-brief").addEventListener("click", () => {
    rebuildBrief();
    window.print();
  });
  $("#copy-brief").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(briefPlainText());
      btn.textContent = "Copied";
    } catch (_) {
      btn.textContent = "Copy not available";
    }
    setTimeout(() => (btn.textContent = "Copy text"), 1800);
  });
  window.addEventListener("beforeprint", rebuildBrief);

  wireDialogs();
}

// ─── Boot ───────────────────────────────────────────────────────────────────

function restoreUserPanel() {
  restoreUnlockedSnapshots();
  state.pinnedByPanel = loadJson("session", SS_PINS, {});
  state.excludedByPanel = loadJson("session", SS_EXCLUDED, {});
  state.gpNoteByPanel = loadJson("session", SS_GP_NOTE, {});
  const savedBase = loadJson("session", SS_USER_BASELINE, null);
  if (savedBase?.values && typeof savedBase.values === "object") {
    const values = {};
    for (const [k, v] of Object.entries(savedBase.values)) if (state.byCode[k] && isNum(v)) values[k] = Number(v);
    if (Object.keys(values).length) {
      state.userBaseline = {
        label: typeof savedBase.label === "string" && savedBase.label ? savedBase.label : "Previous panel",
        values,
        profile: savedBase.profile || {},
      };
    }
  }
  try {
    const raw = load("session", SS_USER);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && p.values && typeof p.values === "object" && Object.keys(p.values).length) {
        const values = {};
        for (const [k, v] of Object.entries(p.values)) if (state.byCode[k] && isNum(v)) values[k] = Number(v);
        if (Object.keys(values).length) {
          state.userSnapshotId = p.snapshotId && PERSONAL_SNAPSHOTS?.[p.snapshotId] ? p.snapshotId : null;
          state.userPanel = {
            values,
            profile: {
              sex: p.profile?.sex === "male" ? "male" : "female",
              age: isNum(p.profile?.age) ? Number(p.profile.age) : null,
              context: typeof p.profile?.context === "string" ? p.profile.context : "",
            },
            snapshotId: state.userSnapshotId,
          };
          state.input.manualCanon = { ...values };
          return;
        }
      }
    }
  } catch (_) { /* ignore corrupt session data */ }
  const firstKey = snapshotKeys()[0];
  if (firstKey) loadUserSnapshot(firstKey);
}

async function boot() {
  const saved = load("local", LS_UNITS);
  state.units = saved === "us" ? "us" : document.documentElement.dataset.units === "us" ? "us" : "si";
  syncUnitButtons();
  initTheme();
  wire();

  try {
    const res = await fetch("./data/blood_knowledge.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.knowledge = await res.json();
    if (!Array.isArray(state.knowledge?.biomarkers) || !state.knowledge.biomarkers.length) throw new Error("empty knowledge");
  } catch (err) {
    $("#synthesis-headline").textContent = "The marker library could not be loaded.";
    $("#persona-context").innerHTML = "<span>Reload the page to try again</span>";
    console.error("[Genesis Blood Intelligence] knowledge load failed", err);
    return;
  }
  state.knowledge.sample_personas = Array.isArray(state.knowledge.sample_personas) ? state.knowledge.sample_personas : [];
  state.byCode = Object.fromEntries(state.knowledge.biomarkers.map((b) => [b.code, b]));
  restoreUserPanel();

  const params = new URLSearchParams(location.search);
  const want = params.get("persona") || load("session", SS_PERSONA);
  const firstSample = state.knowledge.sample_personas[0]?.id || null;
  if (want === "user" && state.userPanel) state.personaId = "user";
  else if (want && personaById(want.toUpperCase())) state.personaId = want.toUpperCase();
  else if (state.userPanel) state.personaId = "user";
  else state.personaId = firstSample;
  if (!state.personaId && !state.userPanel) {
    state.knowledge.sample_personas = [{ id: "EMPTY", title: "Empty", profile: {}, values: {} }];
    state.personaId = "EMPTY";
  }

  buildPersonaChips();
  buildManualFields();
  render();

  if (params.get("unlock") === "1" && hasEncryptedLocked()) openUnlock();

  const code = codeFromHash();
  if (code) openDrawer(code, rowFor(code));
}

boot();
