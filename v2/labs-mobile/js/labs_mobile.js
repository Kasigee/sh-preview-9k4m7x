/**
 * Genesis Blood Intelligence — Phone Edition controller.
 * Reuses ../../labs/js/blood_engine.js, ../../labs/js/blood_viz.js,
 * and ../labs/data/blood_knowledge.json cleanly on a mobile PWA shell.
 */

import {
  evaluatePanel,
  evaluateMarker,
  parseLabInputText,
  convertValue,
  getReferenceBand,
  comparePanels,
  getChangedMarkers,
  prioritizeMarkers,
  getDerivedIndexDetail,
  formatBandRange,
  formatDerivedIndexValue,
  getBiomarkerUncertainty,
  PANEL_CONTEXT_EVENTS,
  CYCLE_PHASE_OPTIONS,
  GOAL_PROFILES,
  getContextNotesForMarker,
  getDerivedIndexContextCaveat,
  isValidIsoDate,
  extractCollectionDate,
  formatRecencyLabel,
} from "../../labs/js/blood_engine.js";
import {
  computeSpectrumGeometry,
  renderSpectrumSVG,
  renderSpectrumScaleHTML,
  renderSpectrumFlagHTML,
  renderSpectrumLegendHTML,
  renderSpectrumRangeSummaryHTML,
  renderSystemsConstellationSVG,
  renderChangeBreakdownBarSVG,
} from "../../labs/js/blood_viz.js";
import { mountInsights } from "../../labs/js/insights_ui.js";
import { getAccount } from "../../labs/js/account.js";
import {
  mountOnboarding,
  loadOtherTests,
  formatOtherTestChips,
  computeTestsDueSummary,
  formatHomeGreeting,
  shouldAutoOpenOnboarding,
} from "../../labs/js/onboarding.js";

let insights = null; // account, watches and ages; mounted in boot()
let onboarding = null; // Craig's intro/onboarding + validated other tests; mounted in boot()

const LS_THEME = "thp-v2-theme";
const LS_UNITS = "thp-labs-units";
const SS_USER = "gbi-user-panel";
const SS_USER_BASELINE = "gbi-user-baseline";
const SS_PERSONA = "gbi-persona";
const SS_UNLOCKED = "gbi-unlocked-snapshots";
const SS_PINS = "gbi-pinned-questions";
const SS_NOTES = "gbi-gp-note";
const SS_NOTES_LEGACY = "gbi-brief-notes";
const SS_CONTEXT = "gbi-panel-context";

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const THEME_COLOR_LIGHT = "#f6f7f5";
const THEME_COLOR_DARK = "#101312";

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
  ENDURANCE_ATHLETE: "Endurance",
  CARDIOMETABOLIC_DRIFT: "Cardiometabolic",
  OPTIMAL_BASELINE: "Balanced",
  CLINICAL_SAFETY_DEMO: "Urgent demo",
};

const PERSONA_CONTEXT = {
  ENDURANCE_ATHLETE: "Heavy training block",
  CARDIOMETABOLIC_DRIFT: "Annual screening",
  OPTIMAL_BASELINE: "Routine baseline",
  CLINICAL_SAFETY_DEMO: "Synthetic demo",
};

let PERSONAL_SNAPSHOTS = null;
const ENCRYPTED_PERSONAL_SNAPSHOTS = {"v":1,"alg":"AES-256-GCM","kdf":"PBKDF2-SHA256","iter":600000,"salt":"Y+ZCMgYOl0/tRd5kU6GUIQ==","iv":"bnydlhAh8Bh3vl3x","ct":"dvak0Ba/orKvRLizEs8U5ZqARQjplCj3r/ojcF2QEHjKQhj1pvPmMLzOyOGIhzv1+A7VCC4S0gT6Z1ZFddwDJ+u9NUiNpF1iB7sqOaDwffLd4YpxtdiwxQ+aGwfnurS+hTBWWmH67iM/jq3ujKAveopbadhU3ibkXyasRUV8d/A5cZrNAYtvgBTClNIl5HVESqQykKhM5w0LqMKWjkPQqCyI7ZClGIFM8iksfYSO1A3iWqNImP/BoEARdOGXseusdMQUaAZYYQoeV3wTB6VIqwxDIjUCZ+wo4fDEpwyL1Wjs768mkmJC8kv0pgNrMDm+7DxXWTHlycLk6hrwNC4TQnWKHMsTkKUA8+jGTKIX0uyRbxgX+3ud6iyQkVoJV332XmlHsOo8nVLTJv6ILNcSEBg2hprEBGpR2rp3Ef2pt6c/aJnJiKTtGft6MxJ3JrmdSzM1us15jFlhZWACKhnk8r3HibHH5l1uc72yjh0+fjTsXPHq/SN0G4u/+bhZQ8XT/8bi3EFAt26XqX6NYANMxjfqWd2dozphxkPInGTOOvFWNFCvkozIT44OW1xEw5knNlz4g8nUuD9B+04xTBujLjDNBn+ErPl2z0R3D3mLUuorqgK9rULiR5SYQ5iCgd8rKBfXWg0sLEzsSwRXk6Qx1IK/TqtmQiGPAaLH6POMcfDe4vRceZTAzmIpfqdjWgULuv4dcJYUgbB3LyLyj2riO6fUNAmOl+/V3lOGMOqOf66qDCjbTehlJxVyQkRn2p9olypT3+YR6R0M8HG8q+HNURHpKhDSIMi5ShP0K52Hm1YHu5fzWDJAVQXyr04YMZ70hEBseyFH3nCWvZO6RP5SKxr6w8CnUCo+9tb4ic7bScD9QUtZOil7fKGGcIWUNcNyBsEAR2/UCwN00+Ky6VwfSmMIkSW/58HxJfWJF/Dne1ib3EBIACQaDkRZ8e/GUV9fZxnlFYSIUDGBQc7F03V2exjbOi7aEudEc2sP0O17zJmCU4+Jywzfp+n1RAtzqE2Iv/R2nOyVVhnOvhotBcnIrCnxZe3qhojBmqF4qxq0GpFrIRFD6DEGjxTao/BhwK3Y+CivQaT+GueL5LDLvOKmOV5Yl8btHgVRBNWhbiVORBITQSi+Bm84P+yD44E="};

const PATTERN_TITLES = {
  URGENT_CARDIORENAL_ANEMIA_SYNDROME: "Heart, kidney and blood results sit in urgent ranges together",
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

const PANE_TITLES = {
  summary: "Summary",
  systems: "Body systems",
  markers: "Every marker",
  add: "Add labs",
  brief: "Doctor brief",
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

const FACTOR_RULES = [
  ["Hydration", /hydrat|fluid|haemoconcentrat|hemoconcentrat|plasma volume/i],
  ["Recent heavy training", /exercis|training|exertion|workout|marathon|endurance|strenuous|athlet/i],
  ["Fasting", /fasting|fasted|\bmeal|food|postprandial|eating/i],
  ["Time of day", /morning|time of day|circadian|diurnal|evening|night|\bam\b|timing/i],
  ["Biotin supplements", /biotin/i],
  ["Acute illness", /infection|illness|inflamm|surgery|acute|fever|injury|trauma/i],
];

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

const INDEX_SPECS = [
  { id: "HOMA_IR", label: "HOMA-IR", desc: "Insulin sensitivity" },
  { id: "TYG_INDEX", label: "TyG index", desc: "Triglyceride-glucose" },
  { id: "TG_HDL_RATIO", label: "TG / HDL", desc: "Particle balance" },
  { id: "AST_ALT_RATIO", label: "AST / ALT", desc: "Liver/muscle ratio" },
  { id: "CKD_EPI_2021_EGFR", label: "CKD-EPI eGFR", desc: "Filtration estimate" },
];

const AU_EXAMPLE = [
  "LAVERTY PATHOLOGY · CUMULATIVE SUMMARY",
  "Hb                   143    g/L       (130-180)",
  "Plat                 170    x10^9/L   (150-400)",
  "S-Ferritin            79    ug/L      (30-400)",
  "hsCRP               3.18    mg/L      (<4.0)",
  "ALT                   44    U/L       (<41)      H",
  "AST                   39    U/L       (<36)      H",
  "Troponin I            <3    ng/L      (<26)",
].join("\n");

const DEFAULT_QUESTIONS = [
  "How do these results compare with my earlier tests?",
  "What retest interval makes sense for my age, training load and history?",
  "Are extra baseline markers such as ApoB, Lp(a) or cystatin C worth adding next time?",
];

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
const au = (text) => AU_RULES.reduce((s, [re, rep]) => s.replace(re, rep), String(text ?? ""));

function prettyUnit(u) {
  return String(u || "")
    .replace(/^10\^9\/L$/, "×10⁹/L")
    .replace(/^K\/uL$/, "×10³/µL")
    .replace(/\bug\//g, "µg/")
    .replace(/\bumol\//g, "µmol/")
    .replace(/\buIU\//g, "µIU/")
    .replace(/m2$/, "m²");
}

const isNum = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const fmt = (v, d = 1) => (isNum(v) ? Number(v).toFixed(Math.max(0, d | 0)) : "–");
const fmtTrim = (v, d = 2) => (isNum(v) ? String(Number(Number(v).toFixed(Math.max(0, d | 0)))) : "–");
const plural = (n, one, many = one + "s") => (n === 1 ? one : many);
const sevOf = (m) => (m && SEV_RANK[m.severity] !== undefined ? m.severity : "unknown");
const capFirst = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const sexLabel = (sex) => (sex === "female" ? "Female" : sex === "male" ? "Male" : "Sex not set");
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const haptic = (ms = 8) => {
  try {
    if (!reducedMotion() && typeof navigator !== "undefined" && navigator.userActivation?.hasBeenActive) {
      navigator.vibrate?.(ms);
    }
  } catch (_) {}
};

function store(kind, key, val) {
  try {
    const s = kind === "session" ? window.sessionStorage : window.localStorage;
    if (!s) return;
    if (val === null || val === undefined) s.removeItem(key);
    else s.setItem(key, val);
  } catch (_) {}
}
function load(kind, key) {
  try {
    const s = kind === "session" ? window.sessionStorage : window.localStorage;
    return s?.getItem(key) ?? null;
  } catch (_) {
    return null;
  }
}

function loadJson(kind, key, fallback) {
  try {
    const raw = load(kind, key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

const VALID_EVENT_IDS = new Set(PANEL_CONTEXT_EVENTS.map((e) => e.id));
const VALID_CYCLE_IDS = new Set(CYCLE_PHASE_OPTIONS.map((c) => c.id));
const VALID_GOAL_IDS = new Set(GOAL_PROFILES.map((g) => g.id));
function normalizeIsoDate(raw) {
  const s = String(raw || "").trim();
  return isValidIsoDate(s) ? s : "";
}

function inferDateHintFromLabel(label) {
  const s = String(label || "");
  const iso = extractCollectionDate(s);
  if (iso) return { iso, label: "" };
  const mY = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(20\d{2})\b/i.exec(s);
  if (mY) return { iso: "", label: `${capFirst(mY[1].slice(0, 3).toLowerCase())} ${mY[2]}` };
  const mD = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2})\b/i.exec(s);
  if (mD) return { iso: "", label: `${capFirst(mD[1].slice(0, 3).toLowerCase())} ${String(Number(mD[2])).padStart(2, "0")}` };
  return { iso: "", label: "" };
}

function formatBriefDate(iso) {
  if (!isValidIsoDate(iso)) return "";
  const [y, mo, d] = iso.split("-").map(Number);
  return new Date(y, mo - 1, d).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
}

function makeDrawId() {
  return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const state = {
  knowledge: null,
  byCode: {},
  units: "si",
  personaId: null,
  userSnapshotId: null,
  userPanel: null,
  userBaseline: null,
  compare: true,
  baselineLabel: "",
  report: null,
  prevReport: null,
  comparison: null,
  evalByCode: {},
  searchText: new Map(),
  selectedIndexId: null,
  pane: "summary",
  paneScroll: { summary: 0, systems: 0, markers: 0, add: 0, brief: 0 },
  filter: "all",
  sort: "system",
  system: "all",
  search: "",
  manualSearch: "",
  pinnedByPanel: {},
  notesByPanel: {},
  contextByPanel: {},
  lockEpoch: 0,
  uploadEpoch: 0,
  sheet: { open: false, code: null, tab: "overview", queue: [], queueLabel: "Marker dossier", trigger: null },
  input: {
    tab: "upload",
    upload: null,
    paste: null,
    manualCanon: {},
    manualQualifiers: {},
    sex: "female",
    age: "",
    dateByTab: { upload: "", paste: "", manual: "" },
    manualDateByTab: { upload: false, paste: false, manual: false },
  },
};

// ─── Web Crypto Lock/Unlock ────────────────────────────────────────────────

function hasEncryptedLocked() {
  return !PERSONAL_SNAPSHOTS && !!ENCRYPTED_PERSONAL_SNAPSHOTS;
}

function snapshotKeys() {
  return PERSONAL_SNAPSHOTS && typeof PERSONAL_SNAPSHOTS === "object" ? Object.keys(PERSONAL_SNAPSHOTS) : [];
}

function shortSnapshotLabel(snap, id) {
  const raw = String(snap?.label || snap?.profile?.context || id || "").trim();
  const base = raw.split("(")[0].trim();
  return base || String(id || "Snapshot");
}

function b64ToBytes(b64) {
  const bin = atob(String(b64 || ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function decryptPersonalSnapshots(passphrase) {
  if (!ENCRYPTED_PERSONAL_SNAPSHOTS) throw new Error("No locked panel configured.");
  if (!globalThis.crypto?.subtle) throw new Error("HTTPS Web Crypto is required to unlock.");
  const keyMaterial = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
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
  if (!keys.length || !parsed[keys[0]]?.values) throw new Error("Invalid decrypted data.");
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
  } catch (_) {}
}

function loadUserSnapshot(snapId) {
  const snap = PERSONAL_SNAPSHOTS?.[snapId];
  if (!snap) return;
  const drawDate = normalizeIsoDate(snap.drawDate || snap.date || snap.profile?.drawDate || snap.profile?.date || "");
  const source = typeof (snap.source || snap.profile?.source) === "string" ? (snap.source || snap.profile?.source) : "";
  state.userSnapshotId = snapId;
  state.userPanel = {
    values: { ...snap.values },
    profile: { ...snap.profile, ...(drawDate ? { drawDate } : {}), ...(source ? { source } : {}) },
    snapshotId: snapId,
  };
  state.input.sex = snap.profile.sex === "male" ? "male" : "female";
  state.input.age = isNum(snap.profile.age) ? String(snap.profile.age) : "";
  state.input.dateByTab.manual = drawDate;
  state.input.manualDateByTab.manual = false;
  state.input.manualCanon = { ...snap.values };
  state.input.manualQualifiers = {};
  syncProfileInputs();
  if ($("#mob-manual-fields")?.children.length) refreshManualUnits();
}

function parseStoredMarkerValue(v) {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v === "string") {
    const t = v.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  return null;
}

function cleanStoredQualifiers(raw) {
  if (!raw || typeof raw !== "object") return {};
  const out = {};
  for (const [k, q] of Object.entries(raw)) {
    if (state.byCode[k] && (q === ">" || q === ">=" || q === "<" || q === "<=")) out[k] = q;
  }
  return out;
}

function restoreUserPanel() {
  restoreUnlockedSnapshots();
  state.pinnedByPanel = loadJson("session", SS_PINS, {});
  const legacyNotes = loadJson("session", SS_NOTES_LEGACY, {});
  const sharedNotes = loadJson("session", SS_NOTES, {});
  state.notesByPanel = { ...legacyNotes, ...sharedNotes };
  if (Object.keys(legacyNotes).length > 0) {
    store("session", SS_NOTES, JSON.stringify(state.notesByPanel));
    try {
      sessionStorage.removeItem(SS_NOTES_LEGACY);
    } catch (_) {
      /* ignore private mode */
    }
  }
  state.contextByPanel = loadJson("session", SS_CONTEXT, {});

  const savedBase = loadJson("session", SS_USER_BASELINE, null);
  if (savedBase?.values && typeof savedBase.values === "object" && Object.keys(savedBase.values).length) {
    const cleanBase = {};
    for (const [k, v] of Object.entries(savedBase.values)) {
      const n = parseStoredMarkerValue(v);
      if (state.byCode[k] && n !== null) cleanBase[k] = n;
    }
    if (Object.keys(cleanBase).length) {
      const baseQuals = cleanStoredQualifiers(savedBase.profile?.qualifiers);
      state.userBaseline = {
        values: cleanBase,
        profile: {
          ...(savedBase.profile || {}),
          ...(Object.keys(baseQuals).length ? { qualifiers: baseQuals } : {}),
        },
        label: typeof savedBase.label === "string" && savedBase.label ? savedBase.label : "saved baseline",
        ...(typeof savedBase.backfillNote === "string" && savedBase.backfillNote ? { backfillNote: savedBase.backfillNote } : {}),
      };
    }
  }

  try {
    const raw = load("session", SS_USER);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && p.values && typeof p.values === "object" && Object.keys(p.values).length) {
        const values = {};
        for (const [k, v] of Object.entries(p.values)) {
          const n = parseStoredMarkerValue(v);
          if (state.byCode[k] && n !== null) values[k] = n;
        }
        if (Object.keys(values).length) {
          state.userSnapshotId = p.snapshotId && PERSONAL_SNAPSHOTS?.[p.snapshotId] ? p.snapshotId : null;
          const drawDate = normalizeIsoDate(p.profile?.drawDate || p.profile?.date || "");
          const source = typeof p.profile?.source === "string" ? p.profile.source : "";
          const quals = cleanStoredQualifiers(p.profile?.qualifiers);
          state.userPanel = {
            drawId: typeof p.drawId === "string" && p.drawId ? p.drawId : "current",
            values,
            profile: {
              sex: p.profile?.sex === "male" ? "male" : "female",
              age: isNum(p.profile?.age) ? Number(p.profile.age) : null,
              context: typeof p.profile?.context === "string" ? p.profile.context : "",
              drawDate,
              source,
              ...(Object.keys(quals).length ? { qualifiers: quals } : {}),
            },
            snapshotId: state.userSnapshotId,
          };
          state.input.sex = state.userPanel.profile.sex;
          state.input.age = isNum(state.userPanel.profile.age) ? String(state.userPanel.profile.age) : "";
          state.input.dateByTab.manual = drawDate;
          state.input.manualDateByTab.manual = false;
          state.input.manualCanon = { ...values };
          state.input.manualQualifiers = { ...quals };
          return;
        }
      }
    }
  } catch (_) {}

  const keys = snapshotKeys();
  if (keys.length) loadUserSnapshot(keys[0]);
}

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

function purgePersonalSessionContext() {
  for (const map of [state.contextByPanel, state.notesByPanel, state.pinnedByPanel]) {
    for (const k of Object.keys(map || {})) {
      if (k.startsWith("user:")) delete map[k];
    }
  }
  store("session", SS_CONTEXT, JSON.stringify(state.contextByPanel));
  store("session", SS_NOTES, JSON.stringify(state.notesByPanel));
  store("session", SS_PINS, JSON.stringify(state.pinnedByPanel));
  // Also scrub any personal entries stored under legacy or companion Desktop keys in this tab
  for (const extraKey of [SS_NOTES_LEGACY, "gbi-excluded-questions"]) {
    try {
      const obj = loadJson("session", extraKey, null);
      if (obj && typeof obj === "object") {
        let changed = false;
        for (const k of Object.keys(obj)) {
          if (k.startsWith("user:")) {
            delete obj[k];
            changed = true;
          }
        }
        if (changed) store("session", extraKey, JSON.stringify(obj));
      }
    } catch (_) {}
  }
  insights?.purge();
  onboarding?.purge();
}

// force: signing out clears the personal panel even when no encrypted snapshots ship.
function lockPersonalPanel(force = false) {
  if (!ENCRYPTED_PERSONAL_SNAPSHOTS && !force) return;
  state.lockEpoch += 1;
  state.uploadEpoch += 1;
  PERSONAL_SNAPSHOTS = null;
  state.userPanel = null;
  state.userSnapshotId = null;
  state.userBaseline = null;
  state.input.manualCanon = {};
  state.input.manualQualifiers = {};
  state.input.dateByTab = { upload: "", paste: "", manual: "" };
  state.input.manualDateByTab = { upload: false, paste: false, manual: false };
  state.input.upload = null;
  state.input.paste = null;
  const dateEl = $("#mob-profile-date");
  if (dateEl) dateEl.value = "";
  const pasteEl = $("#mob-paste-text");
  if (pasteEl) pasteEl.value = "";
  const fileEl = $("#mob-file-input");
  if (fileEl) fileEl.value = "";
  if ($("#mob-upload-status")) setStatus($("#mob-upload-status"), "", null);
  if ($("#mob-paste-status")) setStatus($("#mob-paste-status"), "", null);
  renderUploadPreview(null);
  renderPreviewInto(null, pastePreviewEls());
  if ($("#mob-manual-fields")?.children.length) refreshManualUnits();
  updateApplyState();
  purgePersonalSessionContext();
  store("session", SS_UNLOCKED, null);
  store("session", SS_USER, null);
  store("session", SS_USER_BASELINE, null);
  buildPersonaChips();
  selectPersona(state.knowledge?.sample_personas?.[0]?.id || "ENDURANCE_ATHLETE");
}

// ─── Theme, Units, Storage Keys & Panels ───────────────────────────────────

function activeTheme() {
  const t = document.documentElement.dataset.theme;
  if (t === "dark" || t === "light") return t;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function syncThemeMeta() {
  const dark = activeTheme() === "dark";
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", dark ? THEME_COLOR_DARK : THEME_COLOR_LIGHT);
}

function toggleTheme() {
  const next = activeTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  store("local", LS_THEME, next);
  syncThemeMeta();
  haptic(6);
}

function syncUnitUI() {
  document.documentElement.dataset.units = state.units;
  const face = $("#mob-unit-toggle .pill-face") || $("#mob-unit-toggle");
  if (face) face.textContent = state.units.toUpperCase();
}

function setUnits(u) {
  const next = u === "us" ? "us" : "si";
  if (next === state.units) return;
  state.units = next;
  store("local", LS_UNITS, next);
  syncUnitUI();
  haptic(6);
  if (state.knowledge) {
    render();
    refreshManualUnits();
    if (state.input.paste) renderPreviewInto(state.input.paste.parse, pastePreviewEls());
    if (state.input.upload) renderUploadPreview(state.input.upload.parse);
  }
}

function personaById(id) {
  return (state.knowledge?.sample_personas || []).find((p) => p.id === id) || null;
}

function currentPanelKey() {
  if (state.personaId === "user") {
    return state.userSnapshotId ? `user:${state.userSnapshotId}` : `user:custom:${state.userPanel?.drawId || "current"}`;
  }
  return state.personaId || "default";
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

function resolveBaselinePanel(panel) {
  if (panel.id !== "user") return null;
  const keys = snapshotKeys();
  if (state.userSnapshotId && PERSONAL_SNAPSHOTS?.[state.userSnapshotId]) {
    if (keys.length >= 2 && state.userSnapshotId === keys[0]) {
      const baseKey = keys[1];
      const baseSnap = PERSONAL_SNAPSHOTS[baseKey];
      if (baseSnap?.values) {
        return {
          values: baseSnap.values,
          profile: baseSnap.profile || panel.profile,
          label: shortSnapshotLabel(baseSnap, baseKey),
        };
      }
    }
    return null;
  }
  if (state.userBaseline?.values && Object.keys(state.userBaseline.values).length) {
    return state.userBaseline;
  }
  return null;
}

function selectPersona(id) {
  if (id === "user" && !state.userPanel) {
    if (hasEncryptedLocked()) openUnlock();
    else setPane("add");
    return;
  }
  if (id !== "user" && !personaById(id)) return;
  state.personaId = id;
  state.selectedIndexId = null;
  store("session", SS_PERSONA, id);
  render();
}

function setPane(name, opts = {}) {
  if (!PANE_TITLES[name]) return;
  const scr = $("#screen");
  if (name === state.pane && !opts.force) {
    scr.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
    state.paneScroll[name] = 0;
    return;
  }
  state.paneScroll[state.pane] = scr.scrollTop;
  state.pane = name;
  $("#pane-title").textContent = PANE_TITLES[name];
  for (const el of $$("#screen > .pane")) {
    const on = el.dataset.pane === name;
    el.classList.toggle("active", on);
    el.hidden = !on;
  }
  for (const b of $$("#mob-tabbar button[data-pane]")) {
    b.setAttribute("aria-selected", String(b.dataset.pane === name));
  }
  if (name === "add") {
    syncSaveBaselineToggle();
    updateApplyState();
  }
  if (name === "brief") syncGpNoteInput();
  scr.scrollTop = opts.scrollTop !== undefined ? opts.scrollTop : state.paneScroll[name] || 0;
  requestAnimationFrame(() => {
    syncScrollFade($("#mob-persona-switch"));
    syncScrollFade($("#mob-delta-strip"));
  });
}

// ─── Pinned Questions & GP Note State ──────────────────────────────────────

function getPanelPins() {
  const key = currentPanelKey();
  const list = state.pinnedByPanel[key];
  return Array.isArray(list) ? list : [];
}

function setPanelPins(list) {
  const key = currentPanelKey();
  state.pinnedByPanel[key] = list;
  store("session", SS_PINS, JSON.stringify(state.pinnedByPanel));
  syncBriefBadge();
  renderBriefPane();
  syncSheetPinButton();
}

function isQuestionPinned(markerCode, questionText) {
  return getPanelPins().some((p) => p.code === markerCode && p.question === questionText);
}

function togglePinQuestion(markerCode, questionText) {
  const pins = [...getPanelPins()];
  const idx = pins.findIndex((p) => p.code === markerCode && p.question === questionText);
  if (idx >= 0) pins.splice(idx, 1);
  else pins.push({ code: markerCode, question: questionText });
  setPanelPins(pins);
  haptic(8);
  return idx < 0;
}

function isMarkerPinned(code) {
  return getPanelPins().some((p) => p.code === code);
}

function togglePinMarkerPrimary(code) {
  const m = state.evalByCode[code];
  if (!m) return;
  const pins = getPanelPins();
  if (pins.some((p) => p.code === code)) {
    setPanelPins(pins.filter((p) => p.code !== code));
    haptic(8);
    return;
  }
  const firstQ = (m.clinician_questions || [])[0];
  const qText = firstQ
    ? au(firstQ)
    : `Review ${au(m.short_name || m.name)} (${m.displayFormatted} ${prettyUnit(m.displayUnit)}) with my GP.`;
  setPanelPins([...pins, { code, question: qText }]);
  haptic(8);
}

function getPanelNote() {
  const val = state.notesByPanel[currentPanelKey()];
  return typeof val === "string" ? val : "";
}

function setPanelNote(text) {
  state.notesByPanel[currentPanelKey()] = String(text || "").slice(0, 200);
  store("session", SS_NOTES, JSON.stringify(state.notesByPanel));
  syncGpNoteStateLabel();
  renderBriefPane();
}

function syncGpNoteStateLabel() {
  const el = $("#mob-gp-note-state");
  if (!el) return;
  el.textContent = getPanelNote().trim() ? "Added" : "Optional";
}

function syncGpNoteInput() {
  const ta = $("#mob-brief-note");
  if (ta && ta.value !== getPanelNote()) ta.value = getPanelNote();
  syncGpNoteStateLabel();
}

function syncBriefBadge() {
  const badge = $("#mob-brief-badge");
  if (!badge || !state.report) return;
  const sc = state.report.summaryCounts || {};
  const flagged = (sc.watch || 0) + (sc.attention || 0) + (sc.critical || 0);
  const pinned = getPanelPins().length;
  const count = flagged + pinned;
  if (!count) {
    badge.hidden = true;
    badge.textContent = "";
    return;
  }
  badge.hidden = false;
  const labelNum = count > 99 ? "99+" : String(count);
  badge.innerHTML = `${labelNum}<span class="sr-only"> items for Doctor Brief</span>`;
  badge.dataset.pinned = String(pinned > 0);
}

// ─── Scroll Fade Helper ────────────────────────────────────────────────────

function syncScrollFade(el) {
  if (!el) return;
  const hasRight = el.scrollWidth - el.clientWidth - el.scrollLeft > 2;
  el.classList.toggle("has-overflow-right", hasRight);
}

function resolvePanelMeta(panel = currentPanel()) {
  const prof = panel.profile || {};
  if (panel.id === "user") {
    const snap = state.userSnapshotId ? PERSONAL_SNAPSHOTS?.[state.userSnapshotId] : null;
    const rawDate = normalizeIsoDate(
      prof.drawDate ||
        prof.date ||
        snap?.drawDate ||
        snap?.date ||
        snap?.profile?.drawDate ||
        snap?.profile?.date ||
        ""
    );
    const hinted = rawDate ? { iso: rawDate, label: "" } : inferDateHintFromLabel(snap?.label || panel.context);
    const date = hinted.iso || "";
    const recency = date ? formatRecencyLabel(date) : hinted.label;
    const source =
      prof.source ||
      snap?.source ||
      snap?.profile?.source ||
      (snap ? "Saved snapshot" : "Local entry");
    const measuredLine = ["Measured", recency, source].filter(Boolean).join(" · ");
    return { date, recency, source, measuredLine, inferred: !rawDate };
  }
  const rawDate = normalizeIsoDate(prof.drawDate || prof.date || "");
  const source = prof.source || "Sample profile";
  const recency = rawDate ? formatRecencyLabel(rawDate) : "";
  const measuredLine = ["Measured", recency, source].filter(Boolean).join(" · ");
  return { date: rawDate, recency, source, measuredLine };
}

function getPanelContext(key = currentPanelKey()) {
  const raw = state.contextByPanel[key];
  const events = Array.isArray(raw?.events) ? [...new Set(raw.events.filter((id) => VALID_EVENT_IDS.has(id)))] : [];
  const cyclePhase = VALID_CYCLE_IDS.has(raw?.cyclePhase) ? raw.cyclePhase : "none";
  const goal = VALID_GOAL_IDS.has(raw?.goal) ? raw.goal : "all";
  // Unified `note` schema shared with Desktop (migrating legacy `customNote` seamlessly)
  const rawNote = typeof raw?.note === "string" ? raw.note : typeof raw?.customNote === "string" ? raw.customNote : "";
  const note = rawNote.slice(0, 160);
  return { events, cyclePhase, goal, note };
}

function effectivePanelContext(panel = currentPanel(), key = currentPanelKey()) {
  const ctx = getPanelContext(key);
  return panel?.profile?.sex === "female" ? ctx : { ...ctx, cyclePhase: "none" };
}

function goalLabelFor(goalId) {
  return GOAL_PROFILES.find((g) => g.id === goalId)?.label || "Balanced view";
}

function buildContextControls() {
  const goalHost = $("#mob-goal-chips");
  if (goalHost) {
    goalHost.innerHTML = GOAL_PROFILES.map(
      (g) =>
        `<button type="button" class="ctx-chip" data-goal-id="${esc(g.id)}" aria-pressed="${g.id === "all"}">` +
        `<span class="ctx-chip-face">${esc(g.label)}</span></button>`
    ).join("");
  }
  const eventHost = $("#mob-event-chips");
  if (eventHost) {
    eventHost.innerHTML = PANEL_CONTEXT_EVENTS.map(
      (ev) =>
        `<button type="button" class="ctx-chip" data-event-id="${esc(ev.id)}" aria-pressed="false">` +
        `<span class="ctx-chip-face">${esc(ev.label)}</span></button>`
    ).join("");
  }
  const cycleSel = $("#mob-cycle-phase");
  if (cycleSel) {
    cycleSel.innerHTML = CYCLE_PHASE_OPTIONS.map(
      (c) => `<option value="${esc(c.id)}">${esc(c.label)}</option>`
    ).join("");
  }
}

function syncContextUI(opts = {}) {
  const panel = currentPanel();
  const isFemale = panel?.profile?.sex === "female";
  const ctx = effectivePanelContext(panel);
  for (const b of $$("#mob-goal-chips button[data-goal-id]")) {
    b.setAttribute("aria-pressed", String(b.dataset.goalId === ctx.goal));
  }
  for (const b of $$("#mob-event-chips button[data-event-id]")) {
    b.setAttribute("aria-pressed", String(ctx.events.includes(b.dataset.eventId)));
  }
  const cycleWrap = $("#mob-cycle-wrap");
  if (cycleWrap) cycleWrap.hidden = !isFemale;
  const cycleSel = $("#mob-cycle-phase");
  if (cycleSel && cycleSel.value !== ctx.cyclePhase) cycleSel.value = ctx.cyclePhase;
  const noteInput = $("#mob-context-note");
  if (noteInput && !opts.preserveInput && noteInput.value !== ctx.note) {
    noteInput.value = ctx.note;
  }

  const noteTrim = ctx.note.trim();
  const tagCount = ctx.events.length + (isFemale && ctx.cyclePhase !== "none" ? 1 : 0) + (noteTrim ? 1 : 0);
  const gLabel = goalLabelFor(ctx.goal);
  const stateEl = $("#mob-context-state");
  if (stateEl) {
    if (tagCount > 0 && ctx.goal !== "all") {
      stateEl.textContent = `${tagCount} ${plural(tagCount, "tag")} · ${gLabel}`;
    } else if (tagCount > 0) {
      stateEl.textContent = `${tagCount} ${plural(tagCount, "tag")} active`;
    } else {
      stateEl.textContent = gLabel;
    }
  }

  const actionsEl = $("#mob-context-actions");
  if (actionsEl) actionsEl.hidden = !(tagCount > 0 || ctx.goal !== "all");

  const pillsEl = $("#mob-context-active-pills");
  if (pillsEl) {
    const pills = [];
    if (ctx.goal !== "all") {
      pills.push(`<span class="active-ctx-pill" data-kind="goal">Focus: ${esc(gLabel)}</span>`);
    }
    for (const evId of ctx.events) {
      const def = PANEL_CONTEXT_EVENTS.find((e) => e.id === evId);
      if (def) pills.push(`<span class="active-ctx-pill" data-kind="event">${esc(def.label)}</span>`);
    }
    if (isFemale && ctx.cyclePhase !== "none") {
      const def = CYCLE_PHASE_OPTIONS.find((c) => c.id === ctx.cyclePhase);
      if (def) pills.push(`<span class="active-ctx-pill" data-kind="cycle">Cycle: ${esc(def.label)}</span>`);
    }
    if (noteTrim) {
      pills.push(`<span class="active-ctx-pill" data-kind="note" title="${esc(noteTrim)}">${esc(noteTrim)}</span>`);
    }
    pillsEl.hidden = pills.length === 0;
    pillsEl.innerHTML = pills.join("");
  }
}

function setPanelContext(patch, opts = {}) {
  const key = currentPanelKey();
  const cur = getPanelContext(key);
  const next = { ...cur, ...patch };
  const clean = {
    events: Array.isArray(next.events) ? [...new Set(next.events.filter((id) => VALID_EVENT_IDS.has(id)))] : [],
    cyclePhase: VALID_CYCLE_IDS.has(next.cyclePhase) ? next.cyclePhase : "none",
    goal: VALID_GOAL_IDS.has(next.goal) ? next.goal : "all",
    note: typeof (next.note ?? next.customNote) === "string" ? String(next.note ?? next.customNote).slice(0, 160) : "",
  };
  const empty = !clean.events.length && clean.cyclePhase === "none" && clean.goal === "all" && !clean.note.trim();
  if (empty) delete state.contextByPanel[key];
  else state.contextByPanel[key] = clean;
  store("session", SS_CONTEXT, JSON.stringify(state.contextByPanel));

  const eventsChanged = JSON.stringify(cur.events) !== JSON.stringify(clean.events);
  if (eventsChanged && state.knowledge) {
    // Re-evaluate derived indices (e.g. non-fasted HOMA-IR / TyG / TG/HDL gating) cleanly
    render();
    return;
  }

  syncContextUI({ preserveInput: Boolean(opts.preserveInput) });
  if (state.report) {
    renderReviewSection();
    renderDerivedIndices();
    renderMarkersPane();
    renderBriefPane();
    if (state.sheet.open && state.evalByCode[state.sheet.code]) fillSheet();
  }
}

// ─── Delta & Uncertainty Presentation Helpers ──────────────────────────────

function buildSpectrumOpts(m, delta) {
  const dec = m.displayDecimals ?? 1;
  const unc = getBiomarkerUncertainty(m.code, m.displayValue, {
    decimals: dec,
    unit: prettyUnit(m.displayUnit),
  });
  const spxOpts = { status: m.status };
  if (isNum(unc.low) && isNum(unc.high) && unc.high > unc.low) {
    spxOpts.errorLow = unc.low;
    spxOpts.errorHigh = unc.high;
  }
  if (delta && delta.direction !== "flat" && isNum(delta.prevValue)) {
    spxOpts.previousValue = delta.prevValue;
    spxOpts.previousStatus = delta.prevStatus;
  }
  return { spxOpts, unc };
}

function deltaTone(delta) {
  if (!delta) return "neutral";
  if (delta.transition === "still_critical") return "critical";
  if (delta.withinError) return "neutral";
  if (delta.transition === "entered_optimal" || delta.transition === "improved") return "positive";
  if (delta.transition === "shifted_watch") return "watch";
  if (delta.transition === "shifted_attention") return "attention";
  if (delta.transition === "shifted_critical") return "critical";
  return "neutral";
}

function deltaBadgeHTML(delta) {
  if (!delta) return "";
  if (delta.transition === "new") return `<span class="delta-badge" data-tone="neutral">New</span>`;
  if (delta.transition === "still_critical") {
    const txt = delta.direction === "flat" ? "Still critical" : `${delta.displayDeltaText} · Still critical`;
    return `<span class="delta-badge" data-tone="critical">${esc(txt)}</span>`;
  }
  if (delta.withinError) {
    const label = delta.direction === "flat" ? "Within error" : `${delta.displayDeltaText} · Within error`;
    return `<span class="delta-badge is-within-error" data-tone="neutral">${esc(label)}</span>`;
  }
  if (delta.direction === "flat") return `<span class="delta-badge" data-tone="neutral">Steady</span>`;
  return `<span class="delta-badge" data-tone="${deltaTone(delta)}">${esc(delta.displayDeltaText)} from ${esc(delta.prevFormatted)}</span>`;
}

// ─── Render Views ──────────────────────────────────────────────────────────

function buildPersonaChips() {
  const host = $("#mob-persona-switch");
  const personas = state.knowledge.sample_personas || [];
  const chips = personas.map((p) => {
    const label = PERSONA_LABELS[p.id] || p.id;
    return `<button type="button" class="chip" data-persona="${esc(p.id)}" aria-pressed="false"><span class="chip-face">${esc(label)}</span></button>`;
  });
  const locked = hasEncryptedLocked() && !state.userPanel;
  const ownLabel = locked
    ? `<svg class="chip-lock-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>Founder Panel`
    : "Your Panel";
  const ownChip = `<button type="button" class="chip chip-own" data-persona="user" aria-pressed="false"${state.userPanel ? ' data-loaded="true"' : ""}><span class="chip-face">${ownLabel}</span></button>`;
  if (state.userPanel || locked) chips.unshift(ownChip);
  else chips.push(ownChip);
  host.innerHTML = chips.join("");
  requestAnimationFrame(() => syncScrollFade(host));
}

function generateHeadline() {
  const sc = state.report.summaryCounts;
  if (!sc.total) return "No results to read yet.";
  if (sc.critical > 0) return sc.critical === 1 ? "One result needs prompt review." : `${sc.critical} results need prompt review.`;
  if (sc.watch + sc.attention === 0) return "Every measured marker sits in range.";
  const share = sc.optimal / sc.total;
  const lead = share >= 0.7 ? "Mostly in balance." : share >= 0.45 ? "A mixed picture." : "Several results sit outside range.";
  const attn = state.report.systemBalances.filter((b) => b.status === "attention").map((b) => HEADLINE_NAMES[b.id] || SYSTEM_NAMES[b.id]);
  const watch = state.report.systemBalances.filter((b) => b.status === "watch").map((b) => HEADLINE_NAMES[b.id] || SYSTEM_NAMES[b.id]);
  const pool = attn.length ? attn : watch;
  const tail = attn.length ? "worth a GP chat" : "worth watching";
  if (pool.length === 1) return `${lead} ${pool[0]} is ${tail}.`;
  return pool.length ? `${lead} ${pool.length} ${plural(pool.length, "system")} ${tail}.` : lead;
}

function markerChip(code, extraAttrs = "") {
  const m = state.evalByCode[code];
  if (!m) {
    const meta = state.byCode[code];
    return meta ? `<span class="marker-chip is-missing">${esc(au(meta.short_name || meta.name))}</span>` : "";
  }
  return `<button type="button" class="marker-chip" data-marker="${esc(m.code)}" data-status="${sevOf(m)}"${extraAttrs}>${esc(au(m.short_name || m.name))} <b>${esc(m.displayFormatted)}</b></button>`;
}

function renderHeaderAndBar(panel, baseline) {
  for (const c of $$("#mob-persona-switch .chip")) {
    c.setAttribute("aria-pressed", String(c.dataset.persona === state.personaId));
    if (c.dataset.persona === "user") {
      if (state.userPanel) c.dataset.loaded = "true";
      else c.removeAttribute("data-loaded");
    }
  }

  const snapBar = $("#mob-snapshot-bar");
  const snapSwitch = $("#mob-snapshot-switch");
  const compareBtn = $("#mob-compare-toggle");
  const ctxEl = $("#mob-snapshot-context");

  const keys = snapshotKeys();
  const showSnapSwitch = panel.id === "user" && !!(state.userSnapshotId && PERSONAL_SNAPSHOTS?.[state.userSnapshotId] && keys.length >= 2);
  const canCompare = !!baseline;
  snapBar.hidden = !(showSnapSwitch || canCompare);

  if (showSnapSwitch) {
    snapSwitch.hidden = false;
    snapSwitch.innerHTML = keys
      .map((k) => {
        const label = shortSnapshotLabel(PERSONAL_SNAPSHOTS[k], k);
        const pressed = k === state.userSnapshotId;
        return `<button type="button" data-snapshot="${esc(k)}" aria-pressed="${pressed}">${esc(label)}</button>`;
      })
      .join("");
  } else {
    snapSwitch.hidden = true;
    snapSwitch.innerHTML = "";
  }

  if (canCompare) {
    compareBtn.hidden = false;
    compareBtn.setAttribute("aria-pressed", String(state.compare));
  } else {
    compareBtn.hidden = true;
  }

  if (!snapBar.hidden) {
    const ctxParts = [];
    if (showSnapSwitch && panel.context) {
      const paren = /\(([^)]+)\)/.exec(panel.context);
      if (paren?.[1]) ctxParts.push(capFirst(paren[1].trim()));
    } else if (panel.context && panel.context !== "Your results") {
      ctxParts.push(panel.context);
    }
    if (canCompare && state.compare) ctxParts.push(`Comparing vs ${baseline.label}`);
    ctxEl.textContent = ctxParts.join(" · ");
    ctxEl.hidden = !ctxParts.length;
  }

  const lockBtn = $("#mob-lock-btn");
  lockBtn.hidden = !(panel.id === "user" && !!ENCRYPTED_PERSONAL_SNAPSHOTS && !!PERSONAL_SNAPSHOTS);

  const p = panel.profile || {};
  const n = state.report.summaryCounts.total;
  const subParts = [sexLabel(p.sex), isNum(p.age) ? `${Number(p.age)} y` : "Age unset", `${n} results`];
  $("#app-sub").textContent = subParts.join(" · ");
}

function renderSummary() {
  const sc = state.report.summaryCounts;
  const panel = currentPanel();
  const meta = resolvePanelMeta(panel);

  // Greeting header (Craig's Home screen)
  const { dateLine, greeting } = formatHomeGreeting({ account: getAccount() });
  const dateEl = $("#mob-greeting-date");
  const nameEl = $("#mob-greeting-name");
  if (dateEl) dateEl.textContent = dateLine;
  if (nameEl) nameEl.textContent = greeting;

  // Emerald-obsidian Hero Card
  const kickerEl = $("#mob-hero-kicker");
  if (kickerEl) {
    const labelPart = meta.briefDate
      ? `YOUR ${meta.briefDate.toUpperCase()} REPORT`
      : panel.id === "user"
        ? "YOUR PANEL"
        : (PERSONA_LABELS[panel.id] || panel.title || "SAMPLE PANEL").toUpperCase();
    kickerEl.textContent = `${labelPart} · ${sc.total} ${plural(sc.total, "RESULT").toUpperCase()}`;
  }
  $("#mob-headline").textContent = generateHeadline();

  const tallies = [];
  if (sc.optimal) tallies.push(["optimal", sc.optimal, "in range", "optimal"]);
  if (sc.watch) tallies.push(["watch", sc.watch, "to watch", "attention"]);
  if (sc.attention) tallies.push(["attention", sc.attention, "to discuss", "attention"]);
  if (sc.critical) tallies.push(["critical", sc.critical, "prompt review", "attention"]);
  $("#mob-tallies").innerHTML = tallies
    .map(
      ([s, n, l, filterTarget]) =>
        `<button type="button" class="tally cg-hero-pill" data-status="${s}" data-tally-filter="${filterTarget}" aria-label="View ${n} ${l} markers"><span class="cg-pill-dot" aria-hidden="true"></span><b>${n}</b> ${l}</button>`
    )
    .join("");

  // 2-Column KPI Tiles: GP brief & Tests due
  const toRaise = (sc.critical || 0) + (sc.attention || 0) + (sc.watch || 0);
  const briefNum = $("#mob-kpi-brief-num");
  const briefDesc = $("#mob-kpi-brief-desc");
  if (briefNum) briefNum.textContent = String(toRaise);
  if (briefDesc) {
    briefDesc.textContent = toRaise
      ? `${plural(toRaise, "result")} to raise. Brief is ready.`
      : "All balanced. One-page brief is ready.";
  }

  const otherTests = loadOtherTests();
  const due = computeTestsDueSummary({ drawDate: meta.date || "", otherTests });
  const testsNum = $("#mob-kpi-tests-num");
  const testsDesc = $("#mob-kpi-tests-desc");
  if (testsNum) testsNum.textContent = String(due.count);
  if (testsDesc) testsDesc.textContent = due.detail;

  const chips = formatOtherTestChips(otherTests);
  const chipsEl = $("#mob-other-tests-chips");
  const subEl = $("#mob-other-tests-sub");
  if (chipsEl && subEl) {
    if (chips.length) {
      subEl.textContent = "Tap to update BP, VO₂max, grip, waist or DXA";
      chipsEl.innerHTML = chips.map((c) => `<span class="cg-other-chip">${esc(c)}</span>`).join("");
      chipsEl.hidden = false;
    } else {
      subEl.textContent = "Blood pressure, VO₂max, grip, waist or DXA";
      chipsEl.innerHTML = "";
      chipsEl.hidden = true;
    }
  }

  const alerts = state.report.criticalAlerts || [];
  const critBanner = $("#mob-critical");
  if (!alerts.length) {
    critBanner.hidden = true;
  } else {
    critBanner.hidden = false;
    $("#mob-critical-title").textContent = alerts.length === 1 ? "One result needs prompt review" : `${alerts.length} results need prompt review`;
    $("#mob-critical-body").textContent = "Contact your doctor or urgent care today. If unwell, call 000.";
    $("#mob-critical-links").innerHTML = alerts.map((a) => markerChip(a.code, ' data-queue="critical"')).join("");
  }

  // Longitudinal "Changed since baseline" card
  const deltaSec = $("#mob-delta-section");
  const comp = state.comparison;
  if (!comp?.hasComparison) {
    deltaSec.hidden = true;
  } else {
    deltaSec.hidden = false;
    $("#mob-delta-meta").textContent = state.baselineLabel ? `vs ${state.baselineLabel}` : "vs baseline";
    const backfillEl = $("#mob-delta-backfill");
    if (backfillEl) {
      const bfNote = !state.userSnapshotId && state.userBaseline?.backfillNote ? state.userBaseline.backfillNote : "";
      backfillEl.textContent = bfNote;
      backfillEl.hidden = !bfNote;
    }
    $("#mob-delta-headline").textContent = au(comp.summary.headline || "");

    const bd = comp.summary.changeBreakdown || {
      improvedCount: 0,
      shiftedWorseCount: 0,
      stillCriticalCount: 0,
      withinErrorCount: 0,
      inRangeShiftCount: 0,
      totalCompared: comp.summary.totalCompared || 0,
    };
    const changedList = getChangedMarkers(comp);
    const hasOnlyWatchAdverse =
      (bd.shiftedWorseCount || 0) > 0 &&
      changedList
        .filter((d) => d.barTone === "watch" || d.barTone === "attention" || d.barTone === "critical")
        .every((d) => d.barTone === "watch");
    const breakdownEl = $("#mob-delta-breakdown");
    if (breakdownEl) {
      const countItems = [
        `<span class="delta-count" data-chg="improved"><b>${bd.improvedCount || 0}</b> improved</span>`,
      ];
      if ((bd.stillCriticalCount || 0) > 0) {
        countItems.push(`<span class="delta-count" data-chg="critical"><b>${bd.stillCriticalCount}</b> still critical</span>`);
      }
      countItems.push(
        `<span class="delta-count" data-chg="${hasOnlyWatchAdverse ? "watch" : "attention"}"><b>${bd.shiftedWorseCount || 0}</b> shifted for review</span>`
      );
      if ((bd.inRangeShiftCount || 0) > 0) {
        countItems.push(`<span class="delta-count" data-chg="in_range"><b>${bd.inRangeShiftCount}</b> in-range</span>`);
      }
      countItems.push(
        `<span class="delta-count" data-chg="within_error"><b>${bd.withinErrorCount || 0}</b> within error</span>`
      );
      breakdownEl.innerHTML =
        renderChangeBreakdownBarSVG(bd) +
        `<div class="delta-counts">${countItems.join("")}</div>`;
    }
    const rcvNoteEl = $("#mob-delta-rcv-note");
    if (rcvNoteEl) {
      rcvNoteEl.textContent =
        "Within error means a same-zone shift smaller than estimated biological and lab variation (excluding acute clinical thresholds).";
    }

    const divWrap = $("#mob-delta-div-bars");
    const barItems = changedList.filter((d) => d.barTone && d.barTone !== "none").slice(0, 6);
    if (divWrap) {
      if (!barItems.length) {
        divWrap.hidden = true;
        divWrap.innerHTML = "";
      } else {
        const divRows = barItems
          .map((d) => {
            const isAdverse = d.barTone === "watch" || d.barTone === "attention" || d.barTone === "critical";
            const tone =
              d.barTone === "improved"
                ? "good"
                : d.barTone === "watch"
                  ? "watch"
                  : d.barTone === "attention"
                    ? "warn"
                    : d.barTone === "critical"
                      ? "critical"
                      : "in_range";
            const wPct = isNum(d.barMagnitudePct)
              ? Math.max(0, Math.min(100, Math.round(Number(d.barMagnitudePct))))
              : isNum(d.variationRatio)
                ? Math.round(Math.min(1, Math.max(0.08, Number(d.variationRatio) / 2)) * 100)
                : 25;
            const valBadge = isNum(d.pctDelta) ? `${d.pctDelta > 0 ? "+" : ""}${Math.round(d.pctDelta)}%` : d.displayDeltaText;
            const leftBar = isAdverse ? `<span class="div-fill" data-tone="${tone}" style="--w:${wPct}%"></span>` : "";
            const rightBar = !isAdverse ? `<span class="div-fill" data-tone="${tone}" style="--w:${wPct}%"></span>` : "";
            const dirWords = isAdverse
              ? "moved away from optimal"
              : d.barTone === "improved"
                ? "moved toward optimal"
                : "shifted within optimal range";
            const zeroNote = d.variationRatio === null ? " Relative variation ratio omitted for zero value." : "";
            const ariaDesc = `${au(d.short_name || d.name)}: ${dirWords}, ${d.prevFormatted} to ${d.currentFormatted} ${prettyUnit(d.unit) || ""} (${valBadge}).${zeroNote} Open dossier.`;
            return (
              `<button type="button" class="div-bar-row" data-marker="${esc(d.code)}" data-queue="changed" data-tone="${tone}" aria-label="${esc(ariaDesc)}">` +
              `<span class="div-name">${esc(au(d.short_name || d.name))}</span>` +
              `<span class="div-track" aria-hidden="true">` +
              `<span class="div-half div-half-left">${leftBar}</span>` +
              `<span class="div-half div-half-right">${rightBar}</span>` +
              `</span>` +
              `<span class="div-vals">${esc(d.prevFormatted)}→${esc(d.currentFormatted)}<b>${esc(valBadge)}</b></span>` +
              `</button>`
            );
          })
          .join("");
        divWrap.hidden = false;
        divWrap.innerHTML =
          `<div class="div-bars-key" aria-hidden="true"><span>← away from optimal</span><span>toward optimal →</span></div>` +
          `<div class="div-bars" role="group" aria-label="Meaningful shifts since baseline">${divRows}</div>`;
      }
    }

    const strip = $("#mob-delta-strip");
    const meaningfulCodes = new Set(changedList.map((d) => d.code));
    const otherChanged = (comp.summary.changed || []).filter((d) => !meaningfulCodes.has(d.code));
    const orderedChips = [...changedList, ...otherChanged];
    if (!orderedChips.length) {
      strip.hidden = true;
      strip.innerHTML = "";
    } else {
      strip.hidden = false;
      strip.innerHTML = orderedChips
        .map((d) => {
          const tone = deltaTone(d);
          const unit = prettyUnit(d.unit);
          const dirText =
            d.transition === "still_critical"
              ? d.direction === "flat"
                ? "Still critical"
                : `${d.displayDeltaText} · Still critical`
              : d.withinError
                ? `${d.displayDeltaText} · Within error`
                : d.transition === "entered_optimal"
                  ? `${d.displayDeltaText} · Optimal`
                  : d.displayDeltaText;
          return (
            `<button type="button" class="delta-chip" role="listitem" data-marker="${esc(d.code)}" data-queue="changed" data-tone="${tone}"${d.withinError ? ' data-within-error="true"' : ""}>` +
            `<span class="delta-chip-top"><span class="delta-chip-name">${esc(au(d.short_name || d.name))}</span>` +
            `<span class="delta-chip-dir">${esc(dirText)}</span></span>` +
            `<span class="delta-chip-vals">${esc(d.prevFormatted)} → <b>${esc(d.currentFormatted)}</b>${unit ? ` ${esc(unit)}` : ""}</span>` +
            `</button>`
          );
        })
        .join("");
      requestAnimationFrame(() => syncScrollFade(strip));
    }
  }

  // Needs review first (prioritised with optional goal focus)
  renderReviewSection();

  // Cross-marker patterns
  const pats = (state.report.patterns || []).slice(0, 3);
  const patSec = $("#mob-patterns-section");
  if (!pats.length) {
    patSec.hidden = true;
  } else {
    patSec.hidden = false;
    $("#mob-patterns-meta").textContent = `${pats.length} ${plural(pats.length, "connection")}`;
    $("#mob-pattern-list").innerHTML = pats
      .map((p) => {
        const sev = SEV_RANK[p.severity] !== undefined ? p.severity : "unknown";
        const codes = (p.markers || []).filter((c) => state.evalByCode[c]);
        const title = PATTERN_TITLES[p.id] || capFirst(String(p.title || "").toLowerCase());
        const steps = Array.isArray(p.mechanismSteps) && p.mechanismSteps.length ? p.mechanismSteps : null;
        return (
          `<article class="pattern-card" data-pattern-id="${esc(p.id)}" data-status="${sev}">` +
          `<div class="pattern-meta"><span>${codes.length} ${plural(codes.length, "marker")}</span><span class="status-pill" data-status="${sev}">${PILL[sev]}</span></div>` +
          `<h4 class="pattern-title">${esc(title)}</h4>` +
          `<p class="pattern-summary">${esc(au(p.summary))}</p>` +
          `<div class="marker-links">${codes.map((c) => markerChip(c, ` data-queue="pattern" data-pattern-id="${esc(p.id)}"`)).join("")}</div>` +
          `<details class="pattern-mechanism disclosure"><summary>How these connect</summary><div class="mechanism-body">` +
          (steps
            ? `<ol class="mech-steps">${steps.map((s) => `<li>${esc(au(s))}</li>`).join("")}</ol>`
            : p.mechanism
              ? `<p>${esc(au(p.mechanism))}</p>`
              : "") +
          (p.clinicianAction ? `<p><strong>Discuss with GP:</strong> ${esc(au(p.clinicianAction))}</p>` : "") +
          `</div></details></article>`
        );
      })
      .join("");
  }

  // Interactive derived indices grid
  renderDerivedIndices();
}

function renderReviewSection() {
  const comp = state.comparison;
  const ctx = effectivePanelContext();
  const goalLabel = goalLabelFor(ctx.goal);
  const prioritized = prioritizeMarkers(state.report.evaluatedMarkers, comp, { goal: ctx.goal });
  const flagged = prioritized.ranked.filter((m) => REVIEW.has(sevOf(m)));
  const revSec = $("#mob-review-section");
  if (!flagged.length) {
    revSec.hidden = true;
  } else {
    revSec.hidden = false;
    $("#mob-review-meta").textContent =
      ctx.goal !== "all" ? `${flagged.length} to inspect · ${goalLabel}` : `${flagged.length} to inspect`;
    $("#mob-review-list").innerHTML = flagged
      .map((m) => {
        const sev = sevOf(m);
        const unit = prettyUnit(m.displayUnit);
        const delta = comp?.hasComparison ? comp.byCode[m.code] : null;
        const { spxOpts } = buildSpectrumOpts(m, delta);
        const goalTag = ctx.goal !== "all" && m.goalMatch ? `<span class="goal-match-tag">${esc(goalLabel)}</span>` : "";
        const labRange = m.displayBand ? ` · lab range ${formatBandRange(m.displayBand, m.displayDecimals ?? 1)}` : "";
        const noteText = delta && !delta.withinError && delta.prevFormatted
          ? `${DIRECTION[m.status] || PILL[sev]}, ${delta.direction === "down" ? "down" : delta.direction === "up" ? "up" : "changed"} from ${delta.prevFormatted} (${state.baselineLabel || "baseline"}).`
          : m.plainZoneNote || (DIRECTION[m.status] || "");
        const cardPill = sev === "attention" ? "Discuss with GP" : PILL[sev];
        return (
          `<button type="button" class="review-card" data-marker="${esc(m.code)}" data-queue="review" data-status="${sev}">` +
          `<div class="review-top"><span class="review-name">${esc(au(m.short_name || m.name))}</span>` +
          `<span class="status-pill" data-status="${sev}">${cardPill}</span></div>` +
          `<div class="review-reading-row"><span class="review-val">${esc(m.displayFormatted)}</span>` +
          `<span class="review-range">${esc(unit)}${esc(labRange)}</span></div>` +
          `<span aria-hidden="true">${renderSpectrumSVG(m.displayBand, m.displayValue, spxOpts)}</span>` +
          `<div class="review-sub"><span class="review-sub-left">${goalTag}${delta ? deltaBadgeHTML(delta) : ""}</span></div>` +
          (noteText ? `<p class="review-note">${esc(au(noteText))}</p>` : "") +
          `</button>`
        );
      })
      .join("");
  }
}

function renderDerivedIndices() {
  const byId = Object.fromEntries((state.report.derivedIndices || []).map((d) => [d.id, d]));
  const grid = $("#mob-indices-grid");

  grid.innerHTML = INDEX_SPECS.map((spec) => {
    const idx = byId[spec.id] || null;
    const expanded = state.selectedIndexId === spec.id;
    if (idx) {
      const formatted = formatDerivedIndexValue(idx, state.units);
      const sev = idx.uninterpretable ? "unknown" : SEV_RANK[idx.severity] !== undefined ? idx.severity : "unknown";
      let shortUnit = "";
      if (spec.id === "TG_HDL_RATIO") shortUnit = state.units === "si" ? "molar" : "ratio";
      else if (spec.id === "CKD_EPI_2021_EGFR") shortUnit = "mL/min";
      const noteText = idx.uninterpretable ? "Not graded · non-fasted" : `${spec.desc} · ${PILL[sev]}`;
      return (
        `<button type="button" class="index-cell" role="listitem" data-index-id="${esc(spec.id)}" data-status="${sev}" aria-expanded="${expanded}">` +
        `<span class="index-name"><span class="status-dot" data-status="${sev}"></span>${esc(spec.label)}</span>` +
        `<span class="index-value">${esc(formatted.formatted)}${shortUnit ? `<small>${esc(shortUnit)}</small>` : ""}</span>` +
        `<span class="index-note">${esc(noteText)}</span></button>`
      );
    }
    if (spec.id === "CKD_EPI_2021_EGFR" && state.evalByCode.EGFR) {
      const m = state.evalByCode.EGFR;
      const sev = sevOf(m);
      return (
        `<button type="button" class="index-cell" role="listitem" data-index-id="${esc(spec.id)}" data-status="${sev}" aria-expanded="${expanded}">` +
        `<span class="index-name"><span class="status-dot" data-status="${sev}"></span>${esc(spec.label)}</span>` +
        `<span class="index-value">${esc(m.displayFormatted)}<small>mL/min</small></span>` +
        `<span class="index-note">Lab reported · ${esc(PILL[sev])}</span></button>`
      );
    }
    return (
      `<button type="button" class="index-cell" role="listitem" data-index-id="${esc(spec.id)}" data-status="unknown" aria-expanded="${expanded}">` +
      `<span class="index-name"><span class="status-dot" data-status="unknown"></span>${esc(spec.label)}</span>` +
      `<span class="index-value">–</span>` +
      `<span class="index-note">Tap to see inputs needed</span></button>`
    );
  }).join("");

  renderDerivedIndexDetail(byId);
}

function syncDerivedIndexExpanded() {
  for (const cell of $$("#mob-indices-grid .index-cell[data-index-id]")) {
    cell.setAttribute("aria-expanded", String(cell.dataset.indexId === state.selectedIndexId));
  }
  const byId = Object.fromEntries((state.report?.derivedIndices || []).map((d) => [d.id, d]));
  renderDerivedIndexDetail(byId);
}

function renderDerivedIndexDetail(byId) {
  const card = $("#mob-index-detail");
  if (!state.selectedIndexId) {
    card.hidden = true;
    card.innerHTML = "";
    return;
  }
  const idx = byId[state.selectedIndexId] || state.selectedIndexId;
  const detail = getDerivedIndexDetail(idx, state.evalByCode, state.units);
  const sev = detail.uninterpretable ? "unknown" : SEV_RANK[detail.severity] !== undefined ? detail.severity : "unknown";
  const valueLine = detail.available
    ? `${detail.formattedValue}${detail.unit ? ` ${prettyUnit(detail.unit)}` : ""}`
    : "Not calculated";
  const statusSuffix = !detail.available ? "" : detail.uninterpretable ? " · Not graded (non-fasted)" : ` · ${PILL[sev]}`;

  const inputChips = (detail.inputs || [])
    .map((inp) => {
      if (inp.present && state.evalByCode[inp.code]) {
        return markerChip(inp.code, ` data-queue="index" data-index-id="${esc(detail.id)}"`);
      }
      return `<span class="marker-chip is-missing">${esc(au(inp.short_name || inp.name))} · missing</span>`;
    })
    .join("");
  const contextCaveat = getDerivedIndexContextCaveat(detail.id, effectivePanelContext());

  card.hidden = false;
  card.innerHTML =
    `<div class="index-detail-head">` +
    `<div><h4 class="index-detail-title">${esc(au(detail.name))}</h4>` +
    `<p class="index-detail-sub">${esc(valueLine)}${esc(statusSuffix)}</p></div>` +
    `<button type="button" class="icon-btn" id="mob-index-close" aria-label="Close index detail"><svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg></button>` +
    `</div>` +
    (contextCaveat ? `<p class="index-context-caveat"><strong>Panel context:</strong> ${esc(au(contextCaveat))}</p>` : "") +
    `<p class="prose">${esc(au(detail.whyItMatters))}</p>` +
    (detail.interpretation ? `<p class="prose">${esc(au(detail.interpretation))}</p>` : "") +
    `<dl class="index-detail-kv">` +
    (detail.formula ? `<dt>Formula</dt><dd>${esc(au(detail.formula))}</dd>` : "") +
    (detail.optimalRange ? `<dt>Optimal</dt><dd>${esc(au(detail.optimalRange))}</dd>` : "") +
    `</dl>` +
    (inputChips ? `<div class="marker-links">${inputChips}</div>` : "");
}

function renderSystemsPane() {
  const balances = SYSTEM_ORDER.map((id) => state.report.systemBalances.find((b) => b.id === id)).filter(Boolean);
  if (state.system !== "all") {
    const b = balances.find((x) => x.id === state.system);
    if (!b || !b.evaluatedCount) state.system = "all";
  }
  $("#mob-systems-strip").innerHTML = renderSystemsConstellationSVG(balances, { names: SYSTEM_NAMES, active: state.system });
}

function markerRowHTML(m, opts = {}) {
  const sev = sevOf(m);
  const unit = prettyUnit(m.displayUnit);
  const comp = state.comparison;
  const delta = comp?.hasComparison ? comp.byCode[m.code] : null;
  const { spxOpts } = buildSpectrumOpts(m, delta);
  const midLeft = opts.showDistance && sev !== "optimal" && m.distanceToOptimalText
    ? au(m.distanceToOptimalText)
    : opts.showSystem
      ? SYSTEM_NAMES[m.system_group_id] || ""
      : "";
  const goalTag = opts.goalLabel && m.goalMatch ? `<span class="goal-match-tag">${esc(opts.goalLabel)}</span>` : "";
  const showMid = Boolean(midLeft || goalTag || delta);
  return (
    `<li><button type="button" class="marker-row" data-marker="${esc(m.code)}" data-queue="markers" data-status="${sev}" data-system="${esc(m.system_group_id)}">` +
    `<span class="marker-row-top"><span class="marker-name">${esc(au(m.name))}</span>` +
    `<span class="marker-reading-wrap"><span class="marker-reading">${esc(m.displayFormatted)}<small>${esc(unit)}</small></span></span></span>` +
    (showMid
      ? `<span class="marker-row-mid"><span class="marker-row-mid-left">${midLeft ? `<span>${esc(midLeft)}</span>` : ""}${goalTag}</span>${delta ? deltaBadgeHTML(delta) : ""}</span>`
      : "") +
    `<span class="marker-row-bot"><span class="spectrum-wrap" aria-hidden="true">${renderSpectrumSVG(m.displayBand, m.displayValue, spxOpts)}</span>` +
    `<span class="status-pill" data-status="${sev}">${PILL[sev]}</span></span>` +
    `</button></li>`
  );
}

function renderMarkersPane() {
  const ms = state.report.evaluatedMarkers;
  const comp = state.comparison;
  const hasComp = !!comp?.hasComparison;
  const ctx = effectivePanelContext();
  const goalLabel = ctx.goal !== "all" ? goalLabelFor(ctx.goal) : "";

  const changedFilterBtn = $('#mob-filter button[data-filter="changed"]');
  if (changedFilterBtn) changedFilterBtn.hidden = !hasComp;
  if (!hasComp && state.filter === "changed") state.filter = "all";

  const changedSortBtn = $('#mob-sort button[data-sort="changed"]');
  if (changedSortBtn) changedSortBtn.hidden = !hasComp;
  if (!hasComp && state.sort === "changed") state.sort = "system";
  for (const b of $$("#mob-sort button[data-sort]")) {
    b.setAttribute("aria-pressed", String(b.dataset.sort === state.sort));
  }

  state.searchText = new Map();
  for (const m of ms) {
    const meta = state.byCode[m.code] || {};
    state.searchText.set(
      m.code,
      [m.name, au(m.name), m.short_name, m.plain_subtitle, ...(meta.aliases || []), SYSTEM_NAMES[m.system_group_id]]
        .filter(Boolean)
        .join(" | ")
        .toLowerCase()
    );
  }

  const host = $("#mob-marker-groups");
  if (state.sort === "priority") {
    const ranked = prioritizeMarkers(ms, comp, { goal: ctx.goal }).ranked;
    const review = ranked.filter((m) => REVIEW.has(sevOf(m))).length;
    host.innerHTML =
      `<section class="system-group" data-system="all">` +
      `<header class="group-head"><h3>Ranked by priority</h3><span class="group-meta">${ranked.length} · ${review ? `${review} review` : "all balanced"}${goalLabel ? ` · ${esc(goalLabel)}` : ""}</span></header>` +
      `<ul class="marker-list">${ranked.map((m) => markerRowHTML(m, { showDistance: true, showSystem: true, goalLabel })).join("")}</ul></section>`;
  } else if (state.sort === "changed" && hasComp) {
    const rankChange = (m) => {
      const d = comp.byCode[m.code];
      if (!d) return -1;
      const tier =
        d.transition === "shifted_critical"
          ? 7
          : d.transition === "still_critical"
            ? 6.5
            : d.transition === "shifted_attention"
              ? 6
              : d.transition === "shifted_watch"
                ? 5
                : d.transition === "entered_optimal"
                  ? 4
                  : !d.withinError && d.transition === "improved"
                    ? 3
                    : !d.withinError && d.direction !== "flat"
                      ? 2
                      : d.direction !== "flat"
                        ? 1
                        : 0;
      return tier * 1000 + Math.abs(d.pctDelta || 0);
    };
    const ordered = [...ms].sort((a, b) => rankChange(b) - rankChange(a));
    const nChanged = getChangedMarkers(comp).length;
    host.innerHTML =
      `<section class="system-group" id="mob-group-changed" data-system="all">` +
      `<header class="group-head"><h3>Sorted by change</h3><span class="group-meta">${nChanged} meaningfully changed · vs ${esc(state.baselineLabel || "baseline")}</span></header>` +
      `<ul class="marker-list">${ordered.map((m) => markerRowHTML(m, { showSystem: true })).join("")}</ul></section>`;
  } else {
    const groups = SYSTEM_ORDER.map((id) => [id, ms.filter((m) => m.system_group_id === id)]).filter(([, l]) => l.length);
    host.innerHTML = groups
      .map(([id, list]) => {
        const review = list.filter((m) => REVIEW.has(sevOf(m))).length;
        return (
          `<section class="system-group" data-system="${esc(id)}">` +
          `<header class="group-head"><h3>${esc(SYSTEM_NAMES[id])}</h3><span class="group-meta">${list.length} · ${review ? `${review} review` : "all balanced"}</span></header>` +
          `<ul class="marker-list">${list.map((m) => markerRowHTML(m)).join("")}</ul></section>`
        );
      })
      .join("");
  }

  applyFilters();
}

function applyFilters() {
  const q = state.search.trim().toLowerCase();
  const clearBtn = $("#mob-search-clear");
  if (clearBtn) clearBtn.hidden = !state.search.length;

  const comp = state.comparison;
  const hasComp = !!comp?.hasComparison;
  const changedSet = hasComp ? new Set(getChangedMarkers(comp).map((x) => x.code)) : new Set();

  const counts = { all: 0, attention: 0, changed: 0, optimal: 0 };
  let shown = 0;
  for (const row of $$("#mob-marker-groups .marker-row")) {
    const code = row.dataset.marker;
    const m = state.evalByCode[code];
    const sev = sevOf(m);
    const isChanged = changedSet.has(code);
    const okS = state.system === "all" || row.dataset.system === state.system;
    const okQ = !q || (state.searchText.get(code) || "").includes(q);
    if (okS && okQ) {
      counts.all++;
      if (REVIEW.has(sev)) counts.attention++;
      if (isChanged) counts.changed++;
      if (sev === "optimal") counts.optimal++;
    }
    const okF =
      state.filter === "all" ||
      (state.filter === "attention"
        ? REVIEW.has(sev)
        : state.filter === "changed"
          ? isChanged
          : sev === "optimal");
    const vis = okF && okS && okQ;
    row.parentElement.hidden = !vis;
    if (vis) shown++;
  }
  for (const grp of $$("#mob-marker-groups .system-group")) {
    grp.hidden = $$("li", grp).every((li) => li.hidden);
  }
  $("#mob-marker-empty").hidden = shown > 0;
  const emptyText = $("#mob-marker-empty-text");
  if (emptyText) emptyText.textContent = q ? "No markers match that search." : "No markers match that filter.";

  for (const b of $$("#mob-filter button[data-filter]")) {
    b.setAttribute("aria-pressed", String(b.dataset.filter === state.filter));
    const c = b.querySelector(".seg-count");
    if (c) c.textContent = String(counts[b.dataset.filter] ?? 0);
  }
  const chgMeta = $("#mob-group-changed .group-meta");
  if (chgMeta && hasComp) {
    const scoped = state.system !== "all" || Boolean(q);
    chgMeta.textContent = scoped
      ? `${counts.changed} matching changed · ${changedSet.size} total`
      : `${counts.changed} meaningfully changed · vs ${state.baselineLabel || "baseline"}`;
  }
  const sysBtn = $("#mob-sys-clear");
  if (state.system === "all") sysBtn.hidden = true;
  else {
    sysBtn.hidden = false;
    sysBtn.textContent = `${SYSTEM_NAMES[state.system] || state.system} ×`;
  }
}

// ─── Doctor Brief ──────────────────────────────────────────────────────────

const MOB_BRIEF_PAGE_BUDGET = 42;

function estimateMobBrief(m) {
  let u = 11 + Math.ceil((m.summary || "").length / 95);
  if (m.contextTags?.length) u += 1.6;
  if (m.combinedNotes) u += 1.2 + Math.ceil(m.combinedNotes.length / 88);
  u += m.flagged ? 2 + m.flagged * 1.45 + (m.more ? 1.1 : 0) : 1.5;
  u += m.indices ? 2 + m.indices * 1.45 : 1.0;
  for (const q of m.questions) u += Math.max(1.2, Math.ceil((q.text || "").length / 82) * 1.15);
  return u;
}

function briefModel() {
  const r = state.report;
  const p = r.profile || {};
  const sc = r.summaryCounts;
  const ctx = effectivePanelContext();
  const panelMeta = resolvePanelMeta();
  const flaggedAll = prioritizeMarkers(r.evaluatedMarkers, state.comparison, { goal: ctx.goal }).ranked.filter((m) =>
    REVIEW.has(sevOf(m))
  );
  const preparedDate = new Date().toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
  const metaParts = [
    `${sexLabel(p.sex)}${isNum(p.age) ? `, ${p.age} y` : ""}`,
    `${state.units.toUpperCase()} units`,
    `Prepared ${preparedDate}`,
  ];
  const meta = metaParts.join(" · ");
  const measuredLine = panelMeta.measuredLine || "";
  const summary = `${sc.total} markers evaluated: ${sc.optimal} optimal, ${sc.watch} worth watching, ${sc.attention} flagged for review, ${sc.critical} urgent.`;
  const note = getPanelNote().trim();

  const contextTags = [];
  for (const evId of ctx.events) {
    const def = PANEL_CONTEXT_EVENTS.find((e) => e.id === evId);
    if (def) contextTags.push(def.label);
  }
  if (p.sex === "female" && ctx.cyclePhase !== "none") {
    const def = CYCLE_PHASE_OPTIONS.find((c) => c.id === ctx.cyclePhase);
    if (def) contextTags.push(`Cycle: ${def.label}`);
  }
  const contextCustomNote = ctx.note.trim();
  const combinedNotes = [contextCustomNote, note && note !== contextCustomNote ? note : ""].filter(Boolean).join("\n");

  // Merge user-pinned questions first, then top suggested questions
  const pins = getPanelPins();
  const questionsAll = [];
  const seen = new Set();
  for (const pin of pins) {
    const clean = au(pin.question);
    if (!seen.has(clean)) {
      seen.add(clean);
      questionsAll.push({ text: clean, pinned: true, code: pin.code, rawQuestion: pin.question });
    }
  }
  const targetMin = Math.max(5, questionsAll.length);
  for (const m of flaggedAll) {
    for (const q of m.clinician_questions || []) {
      const clean = au(q);
      if (!seen.has(clean) && questionsAll.length < targetMin) {
        seen.add(clean);
        questionsAll.push({ text: clean, pinned: false, code: m.code, rawQuestion: q });
      }
    }
  }
  if (!questionsAll.length) {
    for (const q of DEFAULT_QUESTIONS) questionsAll.push({ text: q, pinned: false, code: null, rawQuestion: q });
  }

  const indicesAll = (r.derivedIndices || [])
    .filter((i) => i.id !== "APOB_LDL_CONCORDANCE" || i.severity !== "optimal")
    .map((i) => {
      const f = formatDerivedIndexValue(i, state.units);
      const shortUnit = i.id === "TG_HDL_RATIO" ? (state.units === "si" ? "molar" : "ratio") : i.id === "CKD_EPI_2021_EGFR" ? "mL/min" : "";
      const briefTarget = i.uninterpretable
        ? "Requires 8–12h fasted draw"
        : String(f.optimalRange || "–")
            .replace(/\s*\([^)]*\)/g, "")
            .replace(/\s*mL\/min\/1\.73m²/gi, "")
            .replace(/\s+–\s+/g, "–")
            .trim();
      const sev = i.uninterpretable ? "unknown" : SEV_RANK[i.severity] !== undefined ? i.severity : "unknown";
      return {
        ...i,
        severity: sev,
        statusLabel: i.uninterpretable ? "Not graded (non-fasted)" : PILL[sev] || i.status,
        formattedValue: f.formatted,
        displayUnit: shortUnit,
        optimalRange: i.uninterpretable ? "Requires 8–12h fasted draw" : f.optimalRange,
        briefTarget: briefTarget || "–",
      };
    });

  // Apply 1-page A4 print budget trimming cleanly (mirroring Desktop Doctor Brief)
  let shownFlagged = flaggedAll.slice(0, 12);
  let shownIndices = indicesAll.slice();
  let omittedOptimalIndices = 0;
  let shownQuestions = questionsAll.slice(0, 6);
  const est = () =>
    estimateMobBrief({
      summary,
      contextTags,
      combinedNotes,
      flagged: shownFlagged.length,
      more: flaggedAll.length - shownFlagged.length,
      indices: shownIndices.length,
      questions: shownQuestions,
    });
  while (est() > MOB_BRIEF_PAGE_BUDGET && shownQuestions.length > 3 && !shownQuestions[shownQuestions.length - 1].pinned) {
    shownQuestions.pop();
  }
  while (est() > MOB_BRIEF_PAGE_BUDGET && shownIndices.some((i) => i.severity === "optimal")) {
    const lastOpt = shownIndices.map((i) => i.severity).lastIndexOf("optimal");
    shownIndices.splice(lastOpt, 1);
    omittedOptimalIndices += 1;
  }
  while (est() > MOB_BRIEF_PAGE_BUDGET && shownFlagged.length > 6) {
    shownFlagged.pop();
  }
  while (est() > MOB_BRIEF_PAGE_BUDGET && shownQuestions.length > 2 && !shownQuestions[shownQuestions.length - 1].pinned) {
    shownQuestions.pop();
  }

  const disclaimer = `${au(state.knowledge.disclaimer || "")} Prepared locally with Genesis Blood Intelligence Phone App.`;
  return {
    meta,
    measuredLine,
    panelMeta,
    summary,
    note,
    contextTags,
    contextCustomNote,
    flagged: shownFlagged,
    moreFlagged: Math.max(0, flaggedAll.length - shownFlagged.length),
    indices: shownIndices,
    omittedOptimalIndices,
    questions: shownQuestions,
    comparison: state.comparison,
    disclaimer,
  };
}

function renderBriefPane() {
  const b = briefModel();
  const comp = b.comparison;

  const rows = b.flagged
    .map((m) => {
      const refStr = formatBandRange(m.displayBand, m, state.units, { kind: "lab" });
      const delta = comp?.hasComparison ? comp.byCode[m.code] : null;
      const deltaSub =
        delta && delta.direction !== "flat" && delta.prevFormatted
          ? `<span class="brief-delta">${esc(delta.displayDeltaText)} ${delta.withinError ? "(within error)" : `(was ${esc(delta.prevFormatted)})`}</span>`
          : "";
      return (
        `<tr>` +
        `<td class="marker-col">${esc(au(m.short_name || m.name))}</td>` +
        `<td class="num">${esc(m.displayFormatted)} ${esc(prettyUnit(m.displayUnit))}${deltaSub}</td>` +
        `<td class="num ref-col">${esc(refStr)}</td>` +
        `<td><span class="status-pill" data-status="${sevOf(m)}">${PILL[sevOf(m)]}</span></td>` +
        `</tr>`
      );
    })
    .join("");

  const idxRows = b.indices
    .map(
      (i) =>
        `<tr>` +
        `<td class="marker-col">${esc(i.short_name || i.name)}</td>` +
        `<td class="num">${esc(i.formattedValue)}${i.displayUnit ? ` ${esc(i.displayUnit)}` : ""}</td>` +
        `<td class="num ref-col">${esc(au(i.briefTarget || "–"))}</td>` +
        `<td><span class="status-pill" data-status="${i.severity}">${esc(i.statusLabel)}</span></td>` +
        `</tr>`
    )
    .join("");

  const qHtml = b.questions
    .map(
      (q) =>
        `<li><div class="brief-q-item"><span>${q.pinned ? `<span class="brief-q-pin">Pinned</span>` : ""}${esc(q.text)}</span>` +
        (q.pinned
          ? `<button type="button" class="brief-q-remove no-print" data-unpin-code="${esc(q.code || "")}" data-unpin-q="${esc(q.rawQuestion)}" aria-label="Unpin question">×</button>`
          : "") +
        `</div></li>`
    )
    .join("");

  const combinedNotes = [b.contextCustomNote, b.note && b.note !== b.contextCustomNote ? b.note : ""].filter(Boolean).join("\n");
  const hasContextBlock = b.contextTags.length > 0 || Boolean(combinedNotes);
  const contextBlockHtml = hasContextBlock
    ? `<div class="brief-section"><h3>Context for my GP</h3>` +
      (b.contextTags.length
        ? `<div class="brief-context-tags">${b.contextTags.map((t) => `<span class="brief-ctx-tag">${esc(t)}</span>`).join("")}</div>`
        : "") +
      (combinedNotes ? `<p class="brief-note-box">${esc(combinedNotes)}</p>` : "") +
      `</div>`
    : "";

  $("#mob-brief-sheet").innerHTML =
    `<header><h2 class="brief-title">Doctor visit brief</h2><p class="brief-meta">${esc(b.meta)}</p>${b.measuredLine ? `<p class="brief-measured">${esc(b.measuredLine)}</p>` : ""}</header>` +
    contextBlockHtml +
    `<div class="brief-section"><h3>Summary</h3><p class="prose">${esc(b.summary)}</p>` +
    (comp?.hasComparison && comp.summary.headline
      ? `<p class="prose" style="margin-top:6px"><strong>Since ${esc(state.baselineLabel || "baseline")}:</strong> ${esc(au(comp.summary.headline))}</p>`
      : "") +
    `</div>` +
    `<div class="brief-section"><h3>Flagged markers</h3>${
      b.flagged.length
        ? `<div class="brief-table-wrap"><table class="brief-table"><thead><tr><th>Marker</th><th>Result</th><th>Ref</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div>` +
          (b.moreFlagged ? `<p class="prose" style="margin-top:4px">Plus ${b.moreFlagged} more ${plural(b.moreFlagged, "marker")} outside the optimal range.</p>` : "")
        : `<p class="prose">All measured markers sit in optimal ranges.</p>`
    }</div>` +
    (idxRows || b.omittedOptimalIndices
      ? `<div class="brief-section"><h3>Derived indices</h3>${
          idxRows
            ? `<div class="brief-table-wrap"><table class="brief-table"><thead><tr><th>Index</th><th>Value</th><th>Target</th><th>Status</th></tr></thead><tbody>${idxRows}</tbody></table></div>`
            : ""
        }${
          b.omittedOptimalIndices
            ? `<p class="prose" style="margin-top:4px">${b.omittedOptimalIndices} derived ${plural(b.omittedOptimalIndices, "index", "indices")} in optimal range omitted for 1-page fit.</p>`
            : ""
        }</div>`
      : "") +
    `<div class="brief-section"><h3>Questions to discuss</h3><ol class="brief-questions">${qHtml}</ol></div>` +
    `<footer class="brief-disclaimer">${esc(b.disclaimer)}</footer>`;
}

function buildBriefPlainText() {
  const b = briefModel();
  const comp = b.comparison;
  const lines = ["Genesis Blood Intelligence — Doctor Visit Brief", b.meta, ...(b.measuredLine ? [b.measuredLine] : []), ""];
  if (b.contextTags.length || b.contextCustomNote || b.note) {
    lines.push("Context for my GP:");
    if (b.contextTags.length) lines.push(`Tags: ${b.contextTags.join(" · ")}`);
    if (b.contextCustomNote) lines.push(b.contextCustomNote);
    if (b.note && b.note !== b.contextCustomNote) lines.push(b.note);
    lines.push("");
  }
  lines.push("Summary:", b.summary);
  if (comp?.hasComparison && comp.summary.headline) {
    lines.push(`Since ${state.baselineLabel || "baseline"}: ${au(comp.summary.headline)}`);
  }
  lines.push("");
  if (b.flagged.length) {
    lines.push("Flagged markers:");
    for (const m of b.flagged) {
      const refStr = formatBandRange(m.displayBand, m, state.units, { kind: "lab" });
      const delta = comp?.hasComparison ? comp.byCode[m.code] : null;
      const deltaPart =
        delta && delta.direction !== "flat" && delta.prevFormatted
          ? delta.withinError
            ? ` (${delta.displayDeltaText}, within error)`
            : ` (${delta.displayDeltaText} from ${delta.prevFormatted})`
          : "";
      lines.push(
        `- ${au(m.name)}: ${m.displayFormatted} ${prettyUnit(m.displayUnit)}${deltaPart} | Ref: ${refStr} | ${PILL[sevOf(m)]}`
      );
    }
    lines.push("");
  } else {
    lines.push("Flagged markers: None (all measured markers sit in optimal ranges).", "");
  }
  if (b.indices.length) {
    lines.push("Derived indices:");
    for (const i of b.indices) {
      const unitPart = i.displayUnit ? ` ${i.displayUnit}` : "";
      lines.push(`- ${i.short_name || i.name}: ${i.formattedValue}${unitPart} (Target: ${au(i.optimalRange || "–")}) | ${i.statusLabel}`);
    }
    lines.push("");
  }
  lines.push("Questions to discuss:");
  b.questions.forEach((q, idx) => {
    lines.push(`${idx + 1}. ${q.pinned ? "[Pinned] " : ""}${q.text}`);
  });
  lines.push("", b.disclaimer);
  return lines.join("\n");
}

function render() {
  const panel = currentPanel();
  const panelCtx = effectivePanelContext(panel);
  state.report = evaluatePanel(panel.values, panel.profile, state.knowledge, state.units, panelCtx);
  state.evalByCode = Object.fromEntries(state.report.evaluatedMarkers.map((m) => [m.code, m]));

  const baseline = resolveBaselinePanel(panel);
  if (baseline && state.compare) {
    state.baselineLabel = baseline.label || "baseline";
    state.prevReport = evaluatePanel(baseline.values, baseline.profile || panel.profile, state.knowledge, state.units);
    state.comparison = comparePanels(state.report, state.prevReport, state.knowledge);
  } else {
    state.baselineLabel = "";
    state.prevReport = null;
    state.comparison = null;
  }
  if (!state.comparison?.hasComparison) {
    if (state.filter === "changed") state.filter = "all";
    if (state.sort === "changed") state.sort = "system";
  }

  syncContextUI();
  renderHeaderAndBar(panel, baseline);
  renderSummary();
  const meta = resolvePanelMeta(panel);
  insights?.renderSection($("#mob-insights"), {
    isUser: panel.id === "user",
    panel,
    key: currentPanelKey(),
    drawDate: meta.inferred ? "" : meta.date, // a month guessed from a label is too loose for the 3-day window
    events: panelCtx.events,
  });
  renderSystemsPane();
  renderMarkersPane();
  syncGpNoteInput();
  renderBriefPane();
  syncBriefBadge();
  syncSaveBaselineToggle();

  if (state.sheet.open) {
    if (state.evalByCode[state.sheet.code]) {
      state.sheet.queue = state.sheet.queue.filter((c) => !!state.evalByCode[c]);
      if (!state.sheet.queue.includes(state.sheet.code)) state.sheet.queue = [state.sheet.code];
      fillSheet();
    } else {
      closeSheet({ noFocus: true });
    }
  }
}

// ─── Dossier Panel Renderers (Desktop Content Parity) ──────────────────────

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

function worryCardHTML(m) {
  const pre = m.pre_analytical_factors || [];
  if (!pre.length) return "";
  const grouped = new Map();
  const extra = [];
  for (const s of pre) {
    const n = factorName(s);
    if (n) grouped.set(n, [...(grouped.get(n) || []), s]);
    else extra.push(s);
  }
  const items = FACTOR_RULES.filter(([n]) => grouped.has(n)).map(([n]) => [n, grouped.get(n).join(" ")]);
  if (extra.length) items.push(["Also worth knowing", extra.join(" ")]);
  return (
    `<div class="dossier-block"><div class="worry-card"><h3 class="worry-title">Before you worry</h3>` +
    `<p class="worry-intro">Results shift for ordinary reasons. Check these before reading too much into one number.</p>` +
    `<ul class="factor-list">${items
      .map(([n, note]) => `<li class="factor"><span class="factor-name">${esc(n)}</span><span>${esc(au(note))}</span></li>`)
      .join("")}</ul></div></div>`
  );
}

function panelContextCardHTML(m, ctx) {
  const notes = getContextNotesForMarker(m.code, ctx);
  if (!notes.length) return "";
  return (
    `<div class="dossier-block"><div class="context-card"><h3 class="context-card-title">Panel context</h3>` +
    `<p class="context-card-intro">Context you tagged for this panel. Helpful background for your GP — it does not replace reviewing flagged results.</p>` +
    `<ul class="factor-list">${notes
      .map((item) => `<li class="factor"><span class="factor-name">${esc(au(item.label))}</span><span>${esc(au(item.note))}</span></li>`)
      .join("")}</ul></div></div>`
  );
}

function overviewPanelHTML(m, meta) {
  const interp = m.interpretation || {};
  const parts = [];
  const reading = [interp.headline ? `${au(interp.headline).replace(/[.\s]+$/, "")}.` : "", au(interp.meaning || "")]
    .filter(Boolean)
    .join(" ");
  parts.push(`<div class="dossier-block"><p class="interpretation">${esc(reading || "No interpretation is available for this result.")}</p></div>`);

  const ctxCardHtml = panelContextCardHTML(m, effectivePanelContext());
  const worryHtml = worryCardHTML(m);
  const flagged = REVIEW.has(sevOf(m));

  // Elevate Panel context and "Before you worry" ABOVE possible causes on flagged markers
  if (flagged) {
    if (ctxCardHtml) parts.push(ctxCardHtml);
    if (worryHtml) parts.push(worryHtml);
  }

  if (interp.possible_factors?.length) {
    const heading = m.status === "optimal" ? "What may be supporting this" : "What this may mean";
    parts.push(
      `<div class="dossier-block"><h3 class="block-title">${heading}</h3><ul class="plain-list">${interp.possible_factors
        .map((f) => `<li>${esc(au(f))}</li>`)
        .join("")}</ul></div>`
    );
  }

  if (meta.what_it_measures) {
    parts.push(`<div class="dossier-block"><h3 class="block-title">What it measures</h3><p class="prose">${esc(au(meta.what_it_measures))}</p></div>`);
  }

  if (!flagged) {
    if (ctxCardHtml) parts.push(ctxCardHtml);
    if (worryHtml) parts.push(worryHtml);
  }
  return parts.join("");
}

const extLink = (href, text, cls = "tag") =>
  `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`;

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

function biologyPanelHTML(m, meta) {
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
      `<div class="dossier-block">${kv.length ? `<dl class="kv">${kv.join("")}</dl>` : ""}${
        prose ? `<p class="prose" style="margin-top:8px">${esc(au(prose))}</p>` : ""
      }</div>`
    );
  }

  const rx = (bio.reactome_pathways || []).filter((p) => p.name).slice(0, 5);
  if (rx.length) {
    parts.push(
      `<div class="dossier-block"><h3 class="block-title">Reactome pathways</h3>` +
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
      `<div class="dossier-block"><h3 class="block-title">Open Targets disease associations</h3>` +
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
    const classesOf = (list) => [...new Set(list.map((d) => d.mechanism_summary || d.name).filter(Boolean))].slice(0, 8);
    const tagRow = (list) =>
      `<div class="tag-row">${classesOf(list).map((c) => `<span class="tag">${esc(capFirst(String(c).toLowerCase()))}</span>`).join("")}</div>`;
    const direct = drugs.filter((d) => !isOrganScope(d));
    const organLevel = drugs.filter(isOrganScope);
    let body;
    if (direct.length && organLevel.length) {
      body = tagRow(direct) + `<p class="block-note" style="margin-top:8px">${esc(scopeNote(drugs))}</p>` + tagRow(organLevel);
    } else {
      body = (scopeNote(drugs) ? `<p class="block-note">${esc(scopeNote(drugs))}</p>` : "") + tagRow(drugs);
    }
    parts.push(`<div class="dossier-block"><h3 class="block-title">ChEMBL drug classes</h3>${body}</div>`);
  }

  const cascade = (bio.dysfunction_cascades || [])[0];
  const axis = (bio.inter_organ_axes || [])[0];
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
      `<div class="cascade-card"><h3 class="block-title">Dysfunction cascade</h3>` +
      (cascade?.name ? `<p class="block-note">${esc(au(cascade.name))}. A textbook example from this organ system, not a reading of your result.</p>` : "") +
      (steps.length ? `<ol class="cascade">${steps.map(([l, t]) => `<li><strong>${esc(l)}</strong> ${esc(au(t))}</li>`).join("")}</ol>` : "") +
      (axisTags.length >= 2
        ? `<div class="axis"><span class="axis-label">Inter-organ axis</span>${axisTags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>`
        : "") +
      `</div>`;
  }

  const organPhrase = atlasOrganPhrase(meta.atlas_organ_key);
  const atlasHref = `../?${new URLSearchParams({ sys: meta.organ_system_id || "", struct: meta.uberon_id || "" }).toString()}`;
  const cta =
    `<a class="btn btn-primary btn-block cta-atlas" href="${esc(atlasHref)}">Explore ${esc(organPhrase)} in 3D Atlas ` +
    `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg></a>`;
  parts.push(`<div class="dossier-block">${card}${cta}</div>`);
  return parts.join("");
}

function clinicianPanelHTML(m) {
  const parts = [];
  const qs = m.clinician_questions || [];
  if (qs.length) {
    parts.push(
      `<div class="dossier-block"><h3 class="block-title">Questions for your GP</h3>` +
        `<p class="block-note">Tap any question to pin it directly to your Doctor Brief.</p>` +
        `<div class="q-pin-list">${qs
          .map((rawQ) => {
            const q = au(rawQ);
            const pinned = isQuestionPinned(m.code, q);
            return (
              `<label class="q-pin-row" data-pinned="${pinned}">` +
              `<input type="checkbox" class="q-pin-check" data-pin-marker="${esc(m.code)}" data-pin-q="${esc(q)}"${pinned ? " checked" : ""}>` +
              `<span class="q-pin-text">${esc(q)}</span>` +
              `<span class="q-pin-tag">${pinned ? "Pinned" : "Pin"}</span>` +
              `</label>`
            );
          })
          .join("")}</div></div>`
    );
  }
  const paired = (m.paired_followup_tests || []).filter((c) => state.byCode[c] && c !== m.code);
  if (paired.length) {
    parts.push(
      `<div class="dossier-block"><h3 class="block-title">Commonly paired follow-up labs</h3><div class="marker-links">${paired
        .map((c) => markerChip(c, ' data-queue="paired"'))
        .join("")}</div></div>`
    );
  }
  if (m.lifestyle_levers?.length) {
    parts.push(
      `<div class="dossier-block"><h3 class="block-title">Modifiable levers</h3><ul class="plain-list">${m.lifestyle_levers
        .map((l) => `<li>${esc(au(l))}</li>`)
        .join("")}</ul></div>`
    );
  }
  return parts.join("") || `<div class="dossier-block"><p class="prose">No clinician notes are available for this marker.</p></div>`;
}

function sourcesPanelHTML(m, meta) {
  const bio = meta.mined_biology || {};
  const used = new Set(["CLINICAL_REFERENCE_GUIDANCE"]);
  if ((bio.reactome_pathways || []).length) used.add("REACTOME");
  if ((bio.open_targets_diseases || []).length) used.add("OPEN_TARGETS");
  if ((bio.chembl_drugs || []).length) used.add("CHEMBL");
  if ((bio.pdb_structures || []).some((s) => s.match_scope === "gene_direct")) used.add("RCSB_PDB");
  if (bio.uniprot_id || bio.protein_name) used.add("UNIPROT_SWISSPROT");
  if (meta.uberon_id) used.add("NIH_HRA_ASCTB");
  if ((bio.dysfunction_cascades || []).length || (bio.inter_organ_axes || []).length || bio.v1_clinical_record) {
    used.add("HUMAN_PHYSIOLOGY_V1");
  }
  const badges = (state.knowledge.provenance_sources || [])
    .filter((s) => used.has(s.source_id))
    .map((s) => {
      const info = SOURCE_INFO[s.source_id] || { name: s.name, href: null };
      const mined = s.ingested_at ? ` · mined ${String(s.ingested_at).slice(0, 7)}` : "";
      const metaTxt = `${s.version_or_release || ""}${mined}`.replace(/^ · /, "");
      const inner = `<span class="source-name">${esc(info.name)}</span>${metaTxt ? `<span class="source-meta">${esc(metaTxt)}</span>` : ""}`;
      return info.href
        ? `<a class="source-badge" href="${esc(info.href)}" target="_blank" rel="noopener">${inner}</a>`
        : `<span class="source-badge">${inner}</span>`;
    })
    .join("");
  return (
    `<div class="dossier-block"><h3 class="block-title">Sources cited for this marker</h3><div class="provenance">${badges}</div></div>` +
    `<div class="dossier-block"><h3 class="block-title">Clinical notice</h3>` +
    `<p class="prose">${esc(au(state.knowledge.disclaimer || ""))}</p>` +
    `<p class="prose" style="margin-top:8px">Ranges shown are typical adult values for the selected sex. Your laboratory's own reference interval takes precedence.</p></div>`
  );
}

// ─── Bottom Sheet Dossier ──────────────────────────────────────────────────

function syncSheetPinButton() {
  const pinBtn = $("#sheet-pin");
  if (!pinBtn || !state.sheet.code) return;
  const pinned = isMarkerPinned(state.sheet.code);
  pinBtn.setAttribute("aria-pressed", String(pinned));
  pinBtn.textContent = pinned ? "Pinned ✓" : "Pin to Brief";
}

function fillSheet() {
  const m = state.evalByCode[state.sheet.code];
  const meta = state.byCode[state.sheet.code];
  if (!m || !meta) return;
  const sev = sevOf(m);
  $("#marker-sheet").dataset.status = sev;
  $("#sheet-queue-label").textContent = state.sheet.queueLabel || "Marker dossier";
  $("#sheet-system").textContent = SYSTEM_NAMES[m.system_group_id] || "";
  $("#sheet-title").textContent = au(m.name);
  $("#sheet-sub").textContent = au(m.plain_subtitle || "");
  $("#sheet-value").textContent = m.displayFormatted;
  $("#sheet-unit").textContent = prettyUnit(m.displayUnit);
  const pill = $("#sheet-status");
  pill.dataset.status = sev;
  pill.textContent = PILL[sev];

  const qPrefix = m.qualifier || "";
  const siVal = `${qPrefix}${fmt(m.canonicalValue, meta.si.decimals)}`;
  const usVal = `${qPrefix}${fmt(convertValue(m.code, m.canonicalValue, "si", "us", meta), meta.us.decimals)}`;
  $("#sheet-equiv").innerHTML =
    `<span data-units="si"><i>SI</i>${esc(siVal)} ${esc(prettyUnit(meta.si.unit))}</span>` +
    `<span data-units="us"><i>US</i>${esc(usVal)} ${esc(prettyUnit(meta.us.unit))}</span>`;

  const measuredEl = $("#sheet-measured");
  const panelMeta = resolvePanelMeta();
  if (measuredEl) {
    measuredEl.textContent = panelMeta.measuredLine;
    measuredEl.hidden = !panelMeta.measuredLine;
  }

  const delta = state.comparison?.hasComparison ? state.comparison.byCode[m.code] : null;
  const { spxOpts, unc } = buildSpectrumOpts(m, delta);

  const geom = computeSpectrumGeometry(m.displayBand, m.displayValue, spxOpts);
  const dec = m.displayDecimals ?? 1;
  const varHtml = unc?.formattedErr
    ? `<p class="sheet-variation">Single-test variation ${esc(unc.formattedErr)} (±${Math.round(unc.measureErrPct)}% est. biological &amp; lab range)</p>`
    : unc?.label
      ? `<p class="sheet-variation">${esc(unc.label)}</p>`
      : "";
  $("#sheet-spectrum").innerHTML =
    renderSpectrumFlagHTML(geom, m.displayFormatted) +
    renderSpectrumSVG(m.displayBand, m.displayValue, { size: "lg", geometry: geom, ...spxOpts }) +
    renderSpectrumScaleHTML(geom, (v) => fmtTrim(v, dec)) +
    renderSpectrumLegendHTML(geom) +
    renderSpectrumRangeSummaryHTML(geom, m.displayBand, (v) => fmtTrim(v, dec), prettyUnit(m.displayUnit), m.status) +
    varHtml;

  // Longitudinal "Since baseline" block
  const deltaBox = $("#sheet-delta-box");
  if (delta) {
    const unit = prettyUnit(delta.unit);
    const pctPart = isNum(delta.pctDelta) && delta.direction !== "flat" ? ` (${delta.pctDelta > 0 ? "+" : ""}${delta.pctDelta}%)` : "";
    const valsLine =
      delta.transition === "new"
        ? `New in this panel`
        : `${delta.prevFormatted} → ${delta.currentFormatted}${unit ? ` ${unit}` : ""} · ${delta.displayDeltaText}${pctPart}`;
    const rcvTag = delta.withinError
      ? `<span class="delta-rcv-tag" data-kind="within_error">Within typical variation</span>`
      : delta.variationLabel && delta.transition !== "new"
        ? `<span class="delta-rcv-tag" data-kind="meaningful">${esc(delta.variationLabel)}</span>`
        : "";
    const threshTxt = delta.rcvThresholdText || (isNum(delta.rcvPct) ? `±${Math.round(delta.rcvPct)}%` : "");
    let rcvDetail = "";
    if (delta.acuteDeltaFlag && delta.acuteNote) {
      rcvDetail = `<p class="sheet-delta-rcv">${esc(au(delta.acuteNote))}</p>`;
    } else if (delta.withinError && threshTxt) {
      rcvDetail = `<p class="sheet-delta-rcv">Within estimated single-draw variation (change needed to be meaningful: ${esc(threshTxt)}).</p>`;
    } else if (delta.variationLabel === "Worsening out-of-range shift" && threshTxt) {
      rcvDetail = `<p class="sheet-delta-rcv">Already out of range and moving further away from optimal — kept visible for review even below the two-draw variation threshold (${esc(threshTxt)}).</p>`;
    } else if (delta.variationLabel === "Above typical variation" && threshTxt) {
      rcvDetail = `<p class="sheet-delta-rcv">Exceeds estimated change needed to be meaningful (${esc(threshTxt)}).</p>`;
    } else if (delta.variationLabel === "Absolute shift (zero baseline)") {
      rcvDetail = `<p class="sheet-delta-rcv">Percentage reference-change threshold omitted when baseline is 0; evaluate absolute shift directly.</p>`;
    } else if (delta.variationLabel === "Absolute shift (dropped to zero)") {
      rcvDetail = `<p class="sheet-delta-rcv">Percentage reference-change threshold omitted when reading drops to 0; evaluate absolute shift directly.</p>`;
    }
    deltaBox.hidden = false;
    deltaBox.innerHTML =
      `<div class="sheet-delta-top">` +
      `<span class="sheet-delta-label">Since ${esc(state.baselineLabel || "baseline")}</span>` +
      `<span class="sheet-delta-vals">${esc(valsLine)}</span>` +
      `</div>` +
      (rcvTag ? `<div class="sheet-delta-meta">${rcvTag}</div>` : "") +
      `<p class="sheet-delta-summary">${esc(au(delta.summaryLine || ""))}</p>` +
      rcvDetail;
  } else {
    deltaBox.hidden = true;
    deltaBox.innerHTML = "";
  }

  const tab = state.sheet.tab;
  for (const b of $$("#sheet-tabs [data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));

  let html = "";
  if (tab === "overview") html = overviewPanelHTML(m, meta);
  else if (tab === "biology") html = biologyPanelHTML(m, meta);
  else if (tab === "clinician") html = clinicianPanelHTML(m);
  else html = sourcesPanelHTML(m, meta);
  $("#sheet-panel").innerHTML = html;

  const queue = state.sheet.queue.length ? state.sheet.queue : [m.code];
  const idx = queue.indexOf(m.code);
  $("#sheet-pos").textContent = idx >= 0 ? `${idx + 1} / ${queue.length}` : "";
  $("#sheet-prev").disabled = idx <= 0;
  $("#sheet-next").disabled = idx < 0 || idx >= queue.length - 1;
  syncSheetPinButton();
}

function queueForTrigger(trig, code) {
  const qKind = trig?.dataset?.queue || "";
  if (qKind === "review") {
    return {
      queue: $$("#mob-review-list .review-card").map((el) => el.dataset.marker).filter((c) => state.evalByCode[c]),
      label: "Needs review",
    };
  }
  if (qKind === "changed") {
    return {
      queue: $$("#mob-delta-strip .delta-chip").map((el) => el.dataset.marker).filter((c) => state.evalByCode[c]),
      label: "Changed since baseline",
    };
  }
  if (qKind === "pattern") {
    const card = trig.closest(".pattern-card");
    const codes = card ? $$("[data-marker]", card).map((el) => el.dataset.marker).filter((c) => state.evalByCode[c]) : [code];
    return { queue: [...new Set(codes)], label: "Pattern markers" };
  }
  if (qKind === "critical") {
    const codes = $$("#mob-critical-links [data-marker]").map((el) => el.dataset.marker).filter((c) => state.evalByCode[c]);
    return { queue: [...new Set(codes)], label: "Urgent review" };
  }
  if (qKind === "index") {
    const codes = $$("#mob-index-detail [data-marker]").map((el) => el.dataset.marker).filter((c) => state.evalByCode[c]);
    return { queue: [...new Set(codes)], label: "Index inputs" };
  }
  if (qKind === "paired") {
    if (state.sheet.queue.includes(code)) return { queue: state.sheet.queue, label: state.sheet.queueLabel };
    const parent = trig.closest(".marker-links");
    const codes = parent ? $$("[data-marker]", parent).map((el) => el.dataset.marker).filter((c) => state.evalByCode[c]) : [code];
    return { queue: [...new Set(codes)], label: "Paired follow-up labs" };
  }
  const visible = $$("#mob-marker-groups .marker-row")
    .filter((r) => !r.parentElement.hidden && !r.closest(".system-group")?.hidden)
    .map((r) => r.dataset.marker)
    .filter((c) => state.evalByCode[c]);
  if (visible.includes(code)) return { queue: visible, label: "Every marker" };
  return { queue: state.report.evaluatedMarkers.map((m) => m.code), label: "All markers" };
}

function openSheet(code, opts = {}) {
  if (!state.evalByCode[code]) return;
  const wasOpen = state.sheet.open;
  if (!wasOpen) state.sheet.trigger = opts.trigger || document.activeElement;
  if (Array.isArray(opts.queue) && opts.queue.length) {
    state.sheet.queue = opts.queue.filter((c) => !!state.evalByCode[c]);
    state.sheet.queueLabel = opts.queueLabel || state.sheet.queueLabel;
  } else if (!wasOpen || opts.trigger) {
    const resolved = queueForTrigger(opts.trigger, code);
    state.sheet.queue = resolved.queue.includes(code) ? resolved.queue : [code];
    state.sheet.queueLabel = resolved.label;
  }
  if (!state.sheet.queue.includes(code)) state.sheet.queue = [code];

  state.sheet.code = code;
  state.sheet.open = true;
  fillSheet();
  $("#sheet-scroll").scrollTop = 0;

  const s = $("#marker-sheet");
  const bd = $("#sheet-backdrop");
  s.classList.remove("is-dragging");
  s.style.transform = "";
  bd.style.opacity = "";
  s.classList.add("is-open");
  bd.classList.add("is-open");
  s.removeAttribute("inert");
  s.setAttribute("aria-hidden", "false");
  if (!wasOpen) s.focus({ preventScroll: true });
}

function closeSheet(opts = {}) {
  if (!state.sheet.open) return;
  state.sheet.open = false;
  const s = $("#marker-sheet");
  const bd = $("#sheet-backdrop");
  s.classList.remove("is-dragging");
  s.style.transform = "";
  bd.style.opacity = "";
  s.classList.remove("is-open");
  bd.classList.remove("is-open");
  s.setAttribute("inert", "");
  s.setAttribute("aria-hidden", "true");
  if (!opts.noFocus && state.sheet.trigger?.isConnected) {
    state.sheet.trigger.focus({ preventScroll: true });
  }
}

function stepSheet(dir) {
  const queue = state.sheet.queue;
  const i = queue.indexOf(state.sheet.code);
  const next = queue[i + dir];
  if (i < 0 || !next) return;
  haptic(6);
  openSheet(next, { queue, queueLabel: state.sheet.queueLabel });
}

function focusables(root) {
  return $$(
    'a[href], button:not([disabled]), summary, input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])',
    root
  ).filter((el) => el.tabIndex >= 0 && !el.closest("[hidden]") && el.getClientRects().length > 0);
}

function onSheetKeydown(e) {
  if (!state.sheet.open) return;
  if (document.querySelector("dialog[open]")) return;
  const sheet = $("#marker-sheet");
  if (e.key === "Escape") {
    e.preventDefault();
    closeSheet();
    return;
  }
  if (e.key === "Tab") {
    const list = focusables(sheet);
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    const active = document.activeElement;
    if (!sheet.contains(active)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && (active === first || active === sheet)) {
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
    if (t.closest?.('[role="tablist"]') || t.matches?.("input, textarea, select")) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    stepSheet(e.key === "ArrowLeft" ? -1 : 1);
  }
}

function wireSheetGestures() {
  const dragZone = $("#sheet-drag-zone");
  const sheet = $("#marker-sheet");
  const backdrop = $("#sheet-backdrop");
  if (dragZone && sheet && backdrop) {
    let activeId = null;
    let startY = 0;
    let startT = 0;
    let lastY = 0;
    let lastT = 0;
    let moved = false;

    const finishDrag = (e, cancelled) => {
      if (activeId === null || (e && e.pointerId !== activeId)) return;
      try {
        dragZone.releasePointerCapture(activeId);
      } catch (_) {}
      activeId = null;
      const dy = e ? Math.max(0, e.clientY - startY) : 0;
      const now = performance.now();
      const instVel = e ? (e.clientY - lastY) / Math.max(1, now - lastT) : 0;
      const avgVel = dy / Math.max(1, now - startT);
      sheet.classList.remove("is-dragging");
      sheet.style.transform = "";
      backdrop.style.opacity = "";
      if (!cancelled && moved && (dy > 90 || (dy > 35 && Math.max(instVel, avgVel) > 0.55))) {
        closeSheet();
      }
      moved = false;
    };

    dragZone.addEventListener("pointerdown", (e) => {
      if (!state.sheet.open) return;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (e.target.closest("button, a, input")) return;
      activeId = e.pointerId;
      startY = lastY = e.clientY;
      startT = lastT = performance.now();
      moved = false;
      try {
        dragZone.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    dragZone.addEventListener("pointermove", (e) => {
      if (activeId === null || e.pointerId !== activeId) return;
      const dy = Math.max(0, e.clientY - startY);
      if (dy > 4) moved = true;
      if (!moved) return;
      sheet.classList.add("is-dragging");
      sheet.style.transform = `translateY(${dy}px)`;
      backdrop.style.opacity = String(Math.max(0.15, 1 - dy / 420));
      lastY = e.clientY;
      lastT = performance.now();
    });

    dragZone.addEventListener("pointerup", (e) => finishDrag(e, false));
    dragZone.addEventListener("pointercancel", (e) => finishDrag(e, true));
  }

  // Horizontal swipe on .sheet-summary for stepping Prev/Next without hijacking vertical scroll
  const summary = $("#sheet-summary");
  if (summary) {
    let sx = 0;
    let sy = 0;
    let tracking = false;
    summary.addEventListener("pointerdown", (e) => {
      if (!state.sheet.open) return;
      if (e.target.closest("button, a, input")) return;
      sx = e.clientX;
      sy = e.clientY;
      tracking = true;
    });
    summary.addEventListener("pointerup", (e) => {
      if (!tracking) return;
      tracking = false;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (Math.abs(dx) > 55 && Math.abs(dx) > 2 * Math.abs(dy)) {
        stepSheet(dx < 0 ? 1 : -1);
      }
    });
    summary.addEventListener("pointercancel", () => {
      tracking = false;
    });
  }
}

// ─── Input Controls (Add Labs) ─────────────────────────────────────────────

function setStatus(el, txt, kind) {
  if (!el) return;
  el.textContent = txt || "";
  if (kind) el.dataset.state = kind;
  else el.removeAttribute("data-state");
}

function validateAge() {
  const raw = String(state.input.age || "").trim();
  const input = $("#mob-profile-age");
  const errEl = $("#mob-age-error");
  if (!raw) {
    input?.removeAttribute("aria-invalid");
    if (errEl) {
      errEl.hidden = true;
      errEl.textContent = "";
    }
    return { valid: true, value: null };
  }
  const n = Number(raw);
  const ok = Number.isInteger(n) && n >= 18 && n <= 110;
  if (!ok) {
    input?.setAttribute("aria-invalid", "true");
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = "Enter an adult age between 18 and 110, or leave blank.";
    }
    return { valid: false, value: null };
  }
  input?.removeAttribute("aria-invalid");
  if (errEl) {
    errEl.hidden = true;
    errEl.textContent = "";
  }
  return { valid: true, value: n };
}

function setSex(sex) {
  state.input.sex = sex === "male" ? "male" : "female";
  for (const b of $$("#mob-profile-sex [role='radio']")) {
    b.setAttribute("aria-checked", String(b.dataset.sex === state.input.sex));
  }
  refreshManualHintsAndDots();
}

function syncMobDateField() {
  const dateEl = $("#mob-profile-date");
  if (dateEl) dateEl.value = state.input.dateByTab[state.input.tab] || "";
}

function syncProfileInputs() {
  for (const b of $$("#mob-profile-sex [role='radio']")) {
    b.setAttribute("aria-checked", String(b.dataset.sex === state.input.sex));
  }
  const ageEl = $("#mob-profile-age");
  if (ageEl) ageEl.value = state.input.age;
  syncMobDateField();
  validateAge();
}

function syncSaveBaselineToggle() {
  const wrap = $("#mob-save-baseline-wrap");
  if (!wrap) return;
  wrap.hidden = !(state.userPanel && Object.keys(state.userPanel.values || {}).length > 0);
}

function buildManualFields() {
  const groups = SYSTEM_ORDER.map((id) => [id, state.knowledge.biomarkers.filter((b) => b.system_group_id === id)]).filter(([, list]) => list.length);
  $("#mob-manual-fields").innerHTML = groups
    .map(
      ([id, list]) =>
        `<fieldset class="manual-group" data-group="${esc(id)}"><legend>${esc(SYSTEM_NAMES[id])}</legend>` +
        list
          .map(
            (meta) =>
              `<label class="manual-field" data-search="${esc([meta.name, au(meta.name), meta.short_name, ...(meta.aliases || [])].join(" ").toLowerCase())}">` +
              `<span class="manual-label-col">` +
              `<span class="manual-name-row"><span class="status-dot" data-dot-for="${esc(meta.code)}" data-status="unknown"></span><span>${esc(au(meta.short_name || meta.name))}</span></span>` +
              `<span class="manual-hint" data-hint-for="${esc(meta.code)}"></span>` +
              `</span>` +
              `<input type="number" inputmode="decimal" step="any" min="0" data-marker="${esc(meta.code)}">` +
              `<span class="manual-unit">${esc(prettyUnit(meta[state.units].unit))}</span></label>`
          )
          .join("") +
        `</fieldset>`
    )
    .join("");
  syncProfileInputs();
  refreshManualUnits();
}

function updateManualDot(code) {
  const dot = $(`[data-dot-for="${CSS.escape(code)}"]`, $("#mob-manual-fields"));
  if (!dot) return;
  const canon = state.input.manualCanon[code];
  const meta = state.byCode[code];
  if (!meta || !isNum(canon) || Number(canon) < 0) {
    dot.dataset.status = "unknown";
    return;
  }
  const ev = evaluateMarker(meta, Number(canon), state.input.sex);
  dot.dataset.status = sevOf(ev);
}

function refreshManualHintsAndDots() {
  const host = $("#mob-manual-fields");
  if (!host || !host.children.length) return;
  for (const input of $$("input[data-marker]", host)) {
    const code = input.dataset.marker;
    const meta = state.byCode[code];
    if (!meta) continue;
    const band = getReferenceBand(meta, state.input.sex);
    const optStr = formatBandRange(band, meta, state.units, { kind: "optimal" });
    const hint = $(`[data-hint-for="${CSS.escape(code)}"]`, host);
    if (hint) hint.textContent = `opt ${optStr}`;
    updateManualDot(code);
  }
}

function refreshManualUnits() {
  const host = $("#mob-manual-fields");
  if (!host || !host.children.length) return;
  for (const input of $$("input[data-marker]", host)) {
    const code = input.dataset.marker;
    const meta = state.byCode[code];
    if (!meta) continue;
    const unitEl = input.parentElement.querySelector(".manual-unit");
    if (unitEl) unitEl.textContent = prettyUnit(meta[state.units].unit);
    const canon = state.input.manualCanon[code];
    input.value = isNum(canon) ? fmtTrim(convertValue(code, canon, "si", state.units, meta), meta[state.units].decimals + 1) : "";
  }
  refreshManualHintsAndDots();
}

function filterManualFields() {
  const q = state.manualSearch.trim().toLowerCase();
  const host = $("#mob-manual-fields");
  if (!host) return;
  for (const field of $$(".manual-field", host)) {
    field.hidden = Boolean(q && !(field.dataset.search || "").includes(q));
  }
  for (const grp of $$(".manual-group", host)) {
    grp.hidden = $$(".manual-field", grp).every((f) => f.hidden);
  }
}

function activeInputValues() {
  if (state.input.tab === "upload") return state.input.upload?.parse?.values || {};
  if (state.input.tab === "paste") return state.input.paste?.parse?.values || {};
  return state.input.manualCanon;
}

function updateApplyState() {
  const n = Object.keys(activeInputValues()).length;
  const ageOk = validateAge().valid;
  $("#mob-apply-labs").disabled = n === 0 || !ageOk;
  const footer = $("#mob-add-footer");
  if (footer) footer.classList.toggle("is-sticky", n > 0);
  if (!ageOk) {
    setStatus($("#mob-input-status"), "Fix age (18–110) before analysing", "error");
  } else {
    setStatus($("#mob-input-status"), n ? `${n} ${plural(n, "marker")} ready` : "", n ? "ok" : null);
  }
}

function pastePreviewEls() {
  return {
    listEl: $("#mob-preview-list"),
    countEl: $("#mob-parse-count"),
    emptyEl: $("#mob-preview-empty"),
    extrasEl: $("#mob-preview-extras"),
  };
}

function renderPreviewInto(parse, els) {
  const det = parse?.detected || [];
  els.listEl.innerHTML = det
    .map((d) => {
      const meta = state.byCode[d.code];
      if (!meta) return "";
      const u = meta[state.units].unit;
      const v = convertValue(d.code, d.canonicalValue, "si", state.units, meta);
      const dispStr = `${fmt(v, meta[state.units].decimals)} ${prettyUnit(u)}`;
      const badges = [];
      if (d.converted) {
        const rawStr = `${d.qualifier || ""}${d.rawValue}${d.rawUnit ? ` ${prettyUnit(d.rawUnit)}` : ""}`;
        badges.push(`<span class="preview-badge">${esc(rawStr)} → ${esc(dispStr)}</span>`);
      }
      if (d.confidence === "unit_inferred") {
        badges.push(`<span class="preview-badge" data-kind="inferred">unit inferred — verify</span>`);
      }
      return (
        `<li>` +
        `<div class="preview-row-main"><span>${esc(au(meta.name))}</span><strong class="mono">${esc(dispStr)}</strong></div>` +
        (badges.length ? `<div class="preview-row-meta">${badges.join("")}</div>` : "") +
        `</li>`
      );
    })
    .join("");
  if (els.countEl) els.countEl.textContent = String(det.length);
  if (els.emptyEl) els.emptyEl.hidden = det.length > 0;

  if (els.extrasEl) {
    const detailed = parse?.unrecognizedDetailed || [];
    const skipped = detailed.filter((u) => u.kind === "header_or_note");
    const issues = detailed.filter((u) => u.kind !== "header_or_note");
    const extraParts = [];
    if (issues.length) {
      extraParts.push(
        `<div class="preview-unparsed"><div class="preview-unparsed-title">Could not parse (${issues.length})</div>` +
          `<ul class="preview-unparsed-list">${issues
            .map(
              (u) =>
                `<li class="preview-unparsed-item"><span class="preview-unparsed-line">${esc(u.line)}</span>` +
                `<span class="preview-unparsed-hint">${esc(au(u.hint || ""))}</span></li>`
            )
            .join("")}</ul></div>`
      );
    }
    if (skipped.length) {
      extraParts.push(
        `<details class="preview-skipped disclosure"><summary>Skipped headers &amp; notes (${skipped.length})</summary>` +
          `<ul class="preview-skipped-list">${skipped.map((u) => `<li>${esc(u.line)}</li>`).join("")}</ul></details>`
      );
    }
    els.extrasEl.innerHTML = extraParts.join("");
  }
}

function renderUploadPreview(parse) {
  const wrap = $("#mob-upload-preview");
  if (!wrap) return;
  const listEl = $("#mob-upload-list");
  const countEl = $("#mob-upload-count");
  const extrasEl = $("#mob-upload-extras");
  if (!parse || (!parse.detected?.length && !parse.unrecognizedDetailed?.length)) {
    if (listEl) listEl.innerHTML = "";
    if (countEl) countEl.textContent = "0";
    if (extrasEl) extrasEl.innerHTML = "";
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  renderPreviewInto(parse, {
    listEl,
    countEl,
    emptyEl: null,
    extrasEl,
  });
}

function mergeIntoMobManual(values, qualifiers = null) {
  for (const [code, v] of Object.entries(values || {})) {
    if (state.byCode[code] && isNum(v) && Number(v) >= 0) {
      state.input.manualCanon[code] = Number(v);
      const q = qualifiers?.[code];
      if (q === ">" || q === ">=" || q === "<" || q === "<=") state.input.manualQualifiers[code] = q;
      else delete state.input.manualQualifiers[code];
    }
  }
  refreshManualUnits();
}

async function handleUploadedFile(file) {
  const statusEl = $("#mob-upload-status");
  if (!file) return;
  if (file.size > MAX_UPLOAD_BYTES) {
    setStatus(statusEl, "File exceeds 2 MB limit. Upload a plain CSV, TSV, TXT, or JSON lab file.", "error");
    return;
  }
  const uEpoch = ++state.uploadEpoch;
  const lEpoch = state.lockEpoch;
  try {
    const text = await file.text();
    if (uEpoch !== state.uploadEpoch || lEpoch !== state.lockEpoch) return;
    const parse = parseLabInputText(text, state.knowledge);
    const inferred = normalizeIsoDate(extractCollectionDate(text));
    state.input.upload = { parse, name: file.name, detectedDate: inferred };
    if (inferred) {
      state.input.dateByTab.upload = inferred;
      state.input.manualDateByTab.upload = false;
    } else if (!state.input.manualDateByTab.upload) {
      state.input.dateByTab.upload = "";
    }
    syncMobDateField();
    setStatus(statusEl, `${file.name} · ${parse.detected.length} ${plural(parse.detected.length, "marker")} read`, parse.detected.length ? "ok" : "error");
    renderUploadPreview(parse);
    mergeIntoMobManual(parse.values, parse.qualifiers);
    updateApplyState();
  } catch (_) {
    if (uEpoch !== state.uploadEpoch || lEpoch !== state.lockEpoch) return;
    setStatus(statusEl, "Could not read that file. Please try another CSV or JSON export.", "error");
  }
}

// ─── Event Wiring ──────────────────────────────────────────────────────────

function wire() {
  try {
    const u = new URL("./", location.href);
    if (hasEncryptedLocked()) u.searchParams.set("unlock", "1");
    $("#phone-share-url").textContent = u.toString();
  } catch (_) {}

  try {
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncThemeMeta);
  } catch (_) {}

  $("#copy-phone-url")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText($("#phone-share-url").textContent);
      btn.textContent = "Copied";
    } catch (_) {
      btn.textContent = "Copy failed";
    }
    setTimeout(() => (btn.textContent = "Copy link"), 1800);
  });

  $("#mob-theme-toggle").addEventListener("click", toggleTheme);
  $("#notes-theme-btn")?.addEventListener("click", toggleTheme);
  $("#mob-unit-toggle").addEventListener("click", () => setUnits(state.units === "si" ? "us" : "si"));
  $("#notes-unit-btn")?.addEventListener("click", () => setUnits(state.units === "si" ? "us" : "si"));
  $("#mob-lock-btn").addEventListener("click", () => lockPersonalPanel());

  $("#mob-tabbar").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-pane]");
    if (!b) return;
    haptic(6);
    setPane(b.dataset.pane);
  });

  // Scroll fade cues
  $("#mob-persona-switch").addEventListener("scroll", (e) => syncScrollFade(e.currentTarget), { passive: true });
  $("#mob-delta-strip").addEventListener("scroll", (e) => syncScrollFade(e.currentTarget), { passive: true });
  window.addEventListener("resize", () => {
    syncScrollFade($("#mob-persona-switch"));
    syncScrollFade($("#mob-delta-strip"));
  });

  $("#mob-persona-switch").addEventListener("click", (e) => {
    const c = e.target.closest(".chip[data-persona]");
    if (c) {
      haptic(6);
      selectPersona(c.dataset.persona);
    }
  });

  $("#mob-snapshot-switch").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-snapshot]");
    if (!b || !PERSONAL_SNAPSHOTS?.[b.dataset.snapshot]) return;
    haptic(6);
    loadUserSnapshot(b.dataset.snapshot);
    store("session", SS_USER, JSON.stringify(state.userPanel));
    selectPersona("user");
  });

  $("#mob-compare-toggle").addEventListener("click", () => {
    state.compare = !state.compare;
    if (!state.compare && state.filter === "changed") state.filter = "all";
    haptic(8);
    render();
  });

  // Context & focus disclosure controls
  $("#mob-goal-chips")?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-goal-id]");
    if (!btn) return;
    haptic(6);
    setPanelContext({ goal: btn.dataset.goalId });
  });
  $("#mob-event-chips")?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-event-id]");
    if (!btn) return;
    const id = btn.dataset.eventId;
    const cur = getPanelContext();
    const next = cur.events.includes(id) ? cur.events.filter((x) => x !== id) : [...cur.events, id];
    haptic(6);
    setPanelContext({ events: next });
  });
  $("#mob-cycle-phase")?.addEventListener("change", (e) => {
    haptic(6);
    setPanelContext({ cyclePhase: e.target.value });
  });
  $("#mob-context-note")?.addEventListener("input", (e) => {
    setPanelContext({ note: e.target.value }, { preserveInput: true });
  });
  $("#mob-context-clear")?.addEventListener("click", () => {
    haptic(8);
    setPanelContext({ events: [], cyclePhase: "none", goal: "all", note: "" });
  });

  // Craig's Home Hero CTA, KPI tiles, Other Tests, and Intro replay
  $("#mob-hero-all-btn")?.addEventListener("click", () => {
    state.filter = "all";
    state.system = "all";
    applyFilters();
    haptic(6);
    setPane("markers", { scrollTop: 0 });
  });
  $("#mob-kpi-brief")?.addEventListener("click", () => {
    haptic(6);
    setPane("brief", { scrollTop: 0 });
  });
  $("#mob-kpi-tests")?.addEventListener("click", () => {
    haptic(6);
    onboarding?.openOtherTests();
  });
  $("#mob-other-tests-card")?.addEventListener("click", () => {
    haptic(6);
    onboarding?.openOtherTests();
  });
  $("#mob-intro-btn")?.addEventListener("click", () => {
    haptic(6);
    onboarding?.open(0);
  });
  $("#notes-intro-btn")?.addEventListener("click", () => {
    onboarding?.open(0);
  });

  // Tappable tallies -> jump straight to filtered Markers pane
  $("#mob-tallies").addEventListener("click", (e) => {
    const btn = e.target.closest("button.tally[data-tally-filter]");
    if (!btn) return;
    state.filter = btn.dataset.tallyFilter === "optimal" ? "optimal" : "attention";
    state.system = "all";
    state.search = "";
    const searchEl = $("#mob-search");
    if (searchEl) searchEl.value = "";
    applyFilters();
    haptic(8);
    setPane("markers", { scrollTop: 0 });
  });

  // Interactive Derived Indices tap-to-explain
  $("#mob-indices-grid").addEventListener("click", (e) => {
    const cell = e.target.closest("button.index-cell[data-index-id]");
    if (!cell) return;
    const id = cell.dataset.indexId;
    state.selectedIndexId = state.selectedIndexId === id ? null : id;
    haptic(6);
    syncDerivedIndexExpanded();
    if (state.selectedIndexId) {
      $("#mob-index-detail")?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
    }
  });

  $("#mob-index-detail").addEventListener("click", (e) => {
    if (e.target.closest("#mob-index-close")) {
      state.selectedIndexId = null;
      syncDerivedIndexExpanded();
    }
  });

  $("#mob-systems-strip").addEventListener("click", (e) => {
    const p = e.target.closest(".system-pill[data-system]");
    if (!p || p.disabled) return;
    state.system = p.dataset.system === "all" ? "all" : p.dataset.system;
    applyFilters();
    haptic(6);
    setPane("markers", { scrollTop: 0 });
  });

  $("#mob-sys-clear").addEventListener("click", () => {
    state.system = "all";
    applyFilters();
  });

  $("#mob-filter").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-filter]");
    if (b && !b.hidden) {
      state.filter = b.dataset.filter;
      applyFilters();
    }
  });

  $("#mob-sort").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-sort]");
    if (!b || b.hidden) return;
    state.sort = b.dataset.sort;
    haptic(6);
    renderMarkersPane();
  });

  $("#mob-search").addEventListener("input", (e) => {
    state.search = e.target.value;
    applyFilters();
  });

  $("#mob-search-clear").addEventListener("click", () => {
    state.search = "";
    const inp = $("#mob-search");
    if (inp) {
      inp.value = "";
      inp.focus();
    }
    applyFilters();
  });

  $("#mob-reset-filters").addEventListener("click", () => {
    state.filter = "all";
    state.system = "all";
    state.search = "";
    const inp = $("#mob-search");
    if (inp) inp.value = "";
    applyFilters();
  });

  // Open sheet from any marker trigger
  document.addEventListener("click", (e) => {
    const trig = e.target.closest("[data-marker]");
    if (!trig || trig.tagName === "INPUT") return;
    if (state.evalByCode[trig.dataset.marker]) {
      openSheet(trig.dataset.marker, { trigger: trig });
    }
  });

  // Sheet controls & gestures
  $("#sheet-close").addEventListener("click", () => closeSheet());
  $("#sheet-backdrop").addEventListener("click", () => closeSheet());
  $("#sheet-prev").addEventListener("click", () => stepSheet(-1));
  $("#sheet-next").addEventListener("click", () => stepSheet(1));
  $("#sheet-pin").addEventListener("click", () => {
    if (!state.sheet.code) return;
    togglePinMarkerPrimary(state.sheet.code);
    if (state.sheet.tab === "clinician") fillSheet();
  });
  $("#sheet-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]");
    if (b) {
      state.sheet.tab = b.dataset.tab;
      fillSheet();
    }
  });
  $("#sheet-panel").addEventListener("change", (e) => {
    const cb = e.target.closest(".q-pin-check[data-pin-marker]");
    if (!cb) return;
    const pinned = togglePinQuestion(cb.dataset.pinMarker, cb.dataset.pinQ);
    const row = cb.closest(".q-pin-row");
    if (row) {
      row.dataset.pinned = String(pinned);
      const tag = row.querySelector(".q-pin-tag");
      if (tag) tag.textContent = pinned ? "Pinned" : "Pin";
    }
  });

  document.addEventListener("keydown", onSheetKeydown);
  wireSheetGestures();

  // Input tabs & dropzone
  $("#mob-input-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]");
    if (!b) return;
    state.input.tab = b.dataset.tab;
    for (const t of $$("#mob-input-tabs button[data-tab]")) t.setAttribute("aria-selected", String(t === b));
    for (const p of $$("#pane-add .input-panel")) p.hidden = p.dataset.panel !== state.input.tab;
    syncMobDateField();
    updateApplyState();
  });

  const dz = $("#mob-dropzone");
  if (dz) {
    const prevent = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };
    dz.addEventListener("dragenter", (e) => {
      prevent(e);
      dz.classList.add("is-dragover");
    });
    dz.addEventListener("dragover", (e) => {
      prevent(e);
      dz.classList.add("is-dragover");
    });
    dz.addEventListener("dragleave", (e) => {
      prevent(e);
      if (!dz.contains(e.relatedTarget)) dz.classList.remove("is-dragover");
    });
    dz.addEventListener("drop", (e) => {
      prevent(e);
      dz.classList.remove("is-dragover");
      const file = e.dataTransfer?.files?.[0];
      if (file) handleUploadedFile(file);
    });
  }

  $("#mob-file-input").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) handleUploadedFile(file);
  });

  $("#mob-load-sample-csv").addEventListener("click", async () => {
    const statusEl = $("#mob-upload-status");
    const uEpoch = ++state.uploadEpoch;
    const lEpoch = state.lockEpoch;
    setStatus(statusEl, "Loading sample CSV…", null);
    try {
      const res = await fetch("../assets/samples/blood_panel_sample.csv", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (uEpoch !== state.uploadEpoch || lEpoch !== state.lockEpoch) return;
      const parse = parseLabInputText(text, state.knowledge);
      const inferred = normalizeIsoDate(extractCollectionDate(text));
      state.input.upload = { parse, name: "blood_panel_sample.csv", detectedDate: inferred };
      state.input.dateByTab.upload = inferred || "";
      state.input.manualDateByTab.upload = false;
      syncMobDateField();
      setStatus(statusEl, `Sample loaded · ${parse.detected.length} markers`, "ok");
      renderUploadPreview(parse);
      mergeIntoMobManual(parse.values, parse.qualifiers);
      updateApplyState();
    } catch (_) {
      if (uEpoch !== state.uploadEpoch || lEpoch !== state.lockEpoch) return;
      setStatus(statusEl, "Could not load sample CSV. Try uploading a local file instead.", "error");
    }
  });

  const handlePaste = () => {
    const txt = $("#mob-paste-text").value;
    if (!txt.trim()) {
      state.input.paste = null;
      if (!state.input.manualDateByTab.paste) state.input.dateByTab.paste = "";
      syncMobDateField();
      renderPreviewInto(null, pastePreviewEls());
      setStatus($("#mob-paste-status"), "", null);
      return updateApplyState();
    }
    const parse = parseLabInputText(txt, state.knowledge);
    const inferred = normalizeIsoDate(extractCollectionDate(txt));
    state.input.paste = { parse, detectedDate: inferred };
    if (inferred) {
      state.input.dateByTab.paste = inferred;
      state.input.manualDateByTab.paste = false;
    } else if (!state.input.manualDateByTab.paste) {
      state.input.dateByTab.paste = "";
    }
    syncMobDateField();
    renderPreviewInto(parse, pastePreviewEls());
    setStatus($("#mob-paste-status"), `${parse.detected.length} ${plural(parse.detected.length, "marker")} recognised`, parse.detected.length ? "ok" : "error");
    mergeIntoMobManual(parse.values, parse.qualifiers);
    updateApplyState();
  };
  $("#mob-paste-text").addEventListener("input", handlePaste);

  $("#mob-paste-clipboard").addEventListener("click", async () => {
    const statusEl = $("#mob-paste-status");
    if (!navigator.clipboard?.readText) {
      setStatus(statusEl, "Clipboard reading is unavailable here — tap the box and paste manually.", "error");
      return;
    }
    const lEpoch = state.lockEpoch;
    try {
      const text = await navigator.clipboard.readText();
      if (lEpoch !== state.lockEpoch) return;
      if (!text.trim()) {
        setStatus(statusEl, "Clipboard is empty.", "error");
        return;
      }
      $("#mob-paste-text").value = text;
      handlePaste();
      haptic(8);
    } catch (_) {
      if (lEpoch !== state.lockEpoch) return;
      setStatus(statusEl, "Clipboard permission denied — tap the box and paste manually.", "error");
    }
  });

  $("#mob-load-au-example").addEventListener("click", () => {
    $("#mob-paste-text").value = AU_EXAMPLE;
    handlePaste();
  });

  $("#mob-profile-sex").addEventListener("click", (e) => {
    const b = e.target.closest("[role='radio']");
    if (b) setSex(b.dataset.sex);
  });
  $("#mob-profile-age").addEventListener("input", (e) => {
    state.input.age = e.target.value;
    updateApplyState();
  });
  const mobDateEl = $("#mob-profile-date");
  const onMobDateChange = (e) => {
    const val = normalizeIsoDate(e.target.value);
    state.input.dateByTab[state.input.tab] = val;
    state.input.manualDateByTab[state.input.tab] = Boolean(val);
  };
  mobDateEl?.addEventListener("input", onMobDateChange);
  mobDateEl?.addEventListener("change", onMobDateChange);
  $("#mob-manual-filter").addEventListener("input", (e) => {
    state.manualSearch = e.target.value;
    filterManualFields();
  });
  $("#mob-manual-fields").addEventListener("input", (e) => {
    const inp = e.target.closest("input[data-marker]");
    if (!inp) return;
    const code = inp.dataset.marker;
    const raw = inp.value.trim();
    if (raw === "" || !Number.isFinite(Number(raw)) || Number(raw) < 0) delete state.input.manualCanon[code];
    else state.input.manualCanon[code] = convertValue(code, Number(raw), state.units, "si", state.byCode[code]);
    delete state.input.manualQualifiers[code];
    updateManualDot(code);
    updateApplyState();
  });

  function commitIncomingUserPanel({ vals, qualifiers = {}, drawDate = "", sex = state.input.sex, age = null, source = "Pasted report", saveBase = false, goal = null }) {
    const incomingPanel = {
      drawId: makeDrawId(),
      values: { ...vals },
      profile: {
        sex: sex === "male" ? "male" : "female",
        age,
        drawDate: normalizeIsoDate(drawDate),
        source,
        context: "",
        ...(Object.keys(qualifiers).length ? { qualifiers: { ...qualifiers } } : {}),
      },
    };
    const normDrawDate = incomingPanel.profile.drawDate;
    const hasExisting = Boolean(state.userPanel?.values && Object.keys(state.userPanel.values).length > 0);
    if (saveBase && hasExisting) {
      const existingMeta = resolvePanelMeta({
        id: "user",
        values: state.userPanel.values,
        profile: state.userPanel.profile || {},
        context: state.userPanel.profile?.context || "Your results",
      });
      const existingDate = normalizeIsoDate(existingMeta.date || state.userPanel.profile?.drawDate || "");
      const prevLabel =
        state.userSnapshotId && PERSONAL_SNAPSHOTS?.[state.userSnapshotId]
          ? shortSnapshotLabel(PERSONAL_SNAPSHOTS[state.userSnapshotId], state.userSnapshotId)
          : existingDate
            ? formatBriefDate(existingDate)
            : state.userPanel.profile?.context || "Previous panel";

      if (normDrawDate && existingDate && normDrawDate < existingDate) {
        const olderLabel = formatBriefDate(normDrawDate);
        const newerLabel = formatBriefDate(existingDate);
        state.userBaseline = {
          values: { ...incomingPanel.values },
          profile: { ...incomingPanel.profile },
          label: olderLabel,
          backfillNote: `Backfilled ${olderLabel} as earlier baseline · comparing ${newerLabel} against ${olderLabel}.`,
        };
        state.userSnapshotId = null;
        state.userPanel = {
          drawId: state.userPanel.drawId || makeDrawId(),
          values: { ...state.userPanel.values },
          profile: { ...state.userPanel.profile, drawDate: existingDate },
        };
        store("session", SS_USER_BASELINE, JSON.stringify(state.userBaseline));
        store("session", SS_USER, JSON.stringify(state.userPanel));
        state.compare = true;
        buildPersonaChips();
        selectPersona("user");
        return;
      }

      state.userBaseline = {
        values: { ...state.userPanel.values },
        profile: { ...(state.userPanel.profile || {}), ...(existingDate ? { drawDate: existingDate } : {}) },
        label: prevLabel,
      };
      store("session", SS_USER_BASELINE, JSON.stringify(state.userBaseline));
      state.compare = true;
    } else if (!saveBase) {
      state.userBaseline = null;
      store("session", SS_USER_BASELINE, null);
    }

    state.userSnapshotId = null;
    state.userPanel = incomingPanel;
    store("session", SS_USER, JSON.stringify(state.userPanel));
    buildPersonaChips();
    selectPersona("user");
    if (goal && VALID_GOAL_IDS.has(goal)) setPanelContext({ goal });
  }

  $("#mob-apply-labs").addEventListener("click", () => {
    const vals = activeInputValues();
    if (!Object.keys(vals).length) return;
    const ageCheck = validateAge();
    if (!ageCheck.valid) return;

    const sourceLabel =
      state.input.tab === "upload"
        ? /\.json$/i.test(state.input.upload?.name || "")
          ? "JSON upload"
          : "CSV upload"
        : state.input.tab === "paste"
          ? "Pasted report"
          : "Manual entry";
    const drawDate = normalizeIsoDate(state.input.dateByTab[state.input.tab] || "");
    const manualQuals = {};
    for (const [k, q] of Object.entries(state.input.manualQualifiers || {})) {
      if (vals[k] !== undefined && (q === ">" || q === ">=" || q === "<" || q === "<=")) manualQuals[k] = q;
    }
    const sourceQualifiers =
      state.input.tab === "upload"
        ? { ...(state.input.upload?.parse?.qualifiers || {}) }
        : state.input.tab === "paste"
          ? { ...(state.input.paste?.parse?.qualifiers || {}) }
          : manualQuals;
    const saveBase = Boolean($("#mob-save-baseline")?.checked);
    commitIncomingUserPanel({
      vals,
      qualifiers: sourceQualifiers,
      drawDate,
      sex: state.input.sex,
      age: ageCheck.value,
      source: sourceLabel,
      saveBase,
    });
    state.input.dateByTab[state.input.tab] = "";
    state.input.manualDateByTab[state.input.tab] = false;
    syncMobDateField();
    haptic(10);
    setPane("summary", { scrollTop: 0 });
  });

  state._commitIncomingUserPanel = commitIncomingUserPanel;

  // Doctor Brief actions
  $("#mob-share-brief").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const text = buildBriefPlainText();
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Genesis Blood Intelligence — Doctor Brief", text });
        haptic(8);
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = "Copied";
      haptic(8);
    } catch (_) {
      btn.textContent = "Share unavailable";
    }
    setTimeout(() => (btn.textContent = "Share brief"), 1800);
  });

  $("#mob-copy-brief").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const text = buildBriefPlainText();
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = "Copied";
      haptic(8);
    } catch (_) {
      btn.textContent = "Copy failed";
    }
    setTimeout(() => (btn.textContent = "Copy text"), 1800);
  });

  $("#mob-print-brief").addEventListener("click", () => window.print());
  window.addEventListener("beforeprint", () => {
    if (state.report) renderBriefPane();
  });

  $("#mob-brief-note").addEventListener("input", (e) => {
    setPanelNote(e.target.value);
  });

  $("#mob-brief-sheet").addEventListener("click", (e) => {
    const unpin = e.target.closest("button[data-unpin-q]");
    if (!unpin) return;
    togglePinQuestion(unpin.dataset.unpinCode, unpin.dataset.unpinQ);
  });

  // Unlock modal wiring
  $("#unlock-modal")?.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]") || e.target === e.currentTarget) e.currentTarget.close();
  });
  $("#unlock-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = $("#unlock-passphrase");
    const st = $("#unlock-status");
    const btn = $("#unlock-submit");
    const pass = String(input?.value || "");
    if (!pass) return setStatus(st, "Enter the passphrase to unlock.", "error");
    btn.disabled = true;
    setStatus(st, "Decrypting locally…", null);
    try {
      await decryptPersonalSnapshots(pass);
      const keys = snapshotKeys();
      if (keys.length) loadUserSnapshot(keys[0]);
      store("session", SS_USER, JSON.stringify(state.userPanel));
      $("#unlock-modal")?.close();
      if (input) input.value = "";
      setStatus(st, "", null);
      buildPersonaChips();
      selectPersona("user");
    } catch (_) {
      setStatus(st, "Incorrect passphrase. Please try again.", "error");
      input?.select();
    } finally {
      btn.disabled = false;
    }
  });
  $("#unlock-own-labs")?.addEventListener("click", () => {
    $("#unlock-modal")?.close();
    setPane("add");
  });
}

async function boot() {
  syncThemeMeta();
  const savedU = load("local", LS_UNITS);
  state.units = savedU === "us" ? "us" : document.documentElement.dataset.units === "us" ? "us" : "si";
  syncUnitUI();
  wire();
  insights = mountInsights({
    accountButton: $("#mob-account-btn"),
    onDataChange: () => state.knowledge && render(),
    onSignOut: () => state.knowledge && lockPersonalPanel(true),
    addContextEvent: (id) => setPanelContext({ events: [...getPanelContext().events, id] }),
  });

  try {
    const res = await fetch("../labs/data/blood_knowledge.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.knowledge = await res.json();
  } catch (err) {
    $("#mob-headline").textContent = "Could not load marker library.";
    console.error("[Genesis Phone App] boot error", err);
    return;
  }
  state.byCode = Object.fromEntries((state.knowledge.biomarkers || []).map((b) => [b.code, b]));
  restoreUserPanel();

  const params = new URLSearchParams(location.search);
  const want = params.get("persona") || load("session", SS_PERSONA);
  const firstSample = state.knowledge.sample_personas?.[0]?.id || null;
  if (want === "user" && state.userPanel) state.personaId = "user";
  else if (want && personaById(want.toUpperCase())) state.personaId = want.toUpperCase();
  else if (state.userPanel) state.personaId = "user";
  else state.personaId = firstSample;

  buildPersonaChips();
  buildContextControls();
  buildManualFields();
  render();
  updateApplyState();

  onboarding = mountOnboarding({
    host: $("#phone"),
    contained: true,
    getKnowledge: () => state.knowledge,
    getProfile: () => currentPanel()?.profile || {},
    getUnits: () => state.units,
    onApplyResults: ({ values, qualifiers, drawDate, sex, age, source, goal }) => {
      state._commitIncomingUserPanel?.({
        vals: values,
        qualifiers,
        drawDate,
        sex,
        age,
        source,
        saveBase: Boolean(state.userPanel?.values && Object.keys(state.userPanel.values).length > 0),
        goal,
      });
    },
    onOpenManual: () => {
      setPane("add", { scrollTop: 0 });
      const tab = $('#mob-input-tabs button[data-tab="manual"]');
      tab?.click();
    },
    onSaveContext: (patch) => {
      setPanelContext(patch);
    },
    onSaveOtherTests: () => {
      if (state.knowledge) render();
    },
    onWearablesChanged: () => {
      if (state.knowledge) render();
    },
    onComplete: () => {
      if (state.knowledge) render();
      setPane("summary", { scrollTop: 0 });
    },
    onSkip: () => {
      if (state.knowledge) render();
    },
  });

  if (params.get("unlock") === "1" && hasEncryptedLocked()) {
    openUnlock();
  } else if (shouldAutoOpenOnboarding({ hasUserPanel: Boolean(state.userPanel), search: location.search })) {
    onboarding.open(0);
  }
}

boot();
