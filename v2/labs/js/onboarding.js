// Genesis Blood Intelligence — Craig's Onboarding (Screens 0–7) & Validated Other Tests
// Shared module for Desktop (/labs/) and Phone PWA (/labs-mobile/).
// Everything stays local in the browser: onboarding preferences in localStorage; other test readings in sessionStorage.

import {
  PANEL_CONTEXT_EVENTS,
  CYCLE_PHASE_OPTIONS,
  parseLabInputText,
  extractCollectionDate,
  formatBandRange,
} from "./blood_engine.js?v=2.4.0";
import { signInEnabled, getAccount, renderGoogleButton } from "./account.js?v=2.4.0";
import { importWearableFiles } from "./wearables.js?v=2.4.0";
import { parseLabPdfFile } from "./pdf_parser.js?v=2.4.0";

const LS_ONBOARDING = "gbi-onboarding-v1";
const SS_OTHER_TESTS = "gbi-other-tests";
const SS_WEARABLES = "gbi-wearables";

export const CONSTELLATION_NODES = [
  { id: "ferritin", label: "Ferritin", source: "blood test", x: 44, y: 74, dx: 0, dy: -13, anchor: "start", primary: true,
    note: "Iron stores — links directly to haemoglobin oxygen carrying and VO₂max endurance capacity." },
  { id: "hb", label: "Haemoglobin", source: "blood test", x: 122, y: 34, dx: 0, dy: -12, anchor: "middle", primary: false,
    note: "Red blood cell oxygen transport — paired with ferritin and aerobic capacity." },
  { id: "vo2", label: "VO₂max", source: "fitness test or watch", x: 176, y: 102, dx: 0, dy: -14, anchor: "middle", primary: true,
    note: "Cardiorespiratory fitness — one of the strongest validated longevity predictors alongside blood pressure and lipids." },
  { id: "rhr", label: "Resting heart rate", source: "watch", x: 256, y: 46, dx: 0, dy: -12, anchor: "middle", primary: false,
    note: "Autonomic baseline — tracks recovery, training load, and illness shifts between blood draws." },
  { id: "steps", label: "Steps", source: "watch", x: 326, y: 82, dx: -4, dy: -12, anchor: "end", primary: false,
    note: "Daily movement volume — supports insulin sensitivity, HbA1c, and cardiovascular health." },
  { id: "waist", label: "Waist", source: "tape measure", x: 290, y: 162, dx: 0, dy: 18, anchor: "middle", primary: false,
    note: "Central adiposity — complements HbA1c, triglycerides, and DXA body composition." },
  { id: "hba1c", label: "HbA1c", source: "blood test", x: 210, y: 196, dx: 0, dy: 16, anchor: "middle", primary: false,
    note: "3-month average blood glucose — links to daily steps, strength, and waist circumference." },
  { id: "ldl", label: "LDL cholesterol", source: "blood test", x: 112, y: 184, dx: 0, dy: 18, anchor: "middle", primary: false,
    note: "Atherogenic lipid particle burden — interpreted alongside ApoB, blood pressure, and HbA1c." },
  { id: "bp", label: "Blood pressure", source: "home cuff", x: 40, y: 162, dx: 0, dy: 18, anchor: "start", primary: false,
    note: "Arterial load — validated cardiovascular measure paired with lipids and kidney filtration." },
  { id: "grip", label: "Grip strength", source: "fitness test", x: 100, y: 122, dx: 0, dy: 18, anchor: "middle", primary: false,
    note: "Muscular strength proxy — validated predictor of functional ageing alongside sit-to-stand and VO₂max." },
  { id: "vitd", label: "Vitamin D", source: "blood test", x: 230, y: 134, dx: 8, dy: 16, anchor: "start", primary: false,
    note: "Bone, immune, and seasonal baseline — often dips in winter and spring." },
];

export const CONSTELLATION_EDGES = [
  ["ferritin", "hb"], ["ferritin", "vo2"], ["ferritin", "grip"],
  ["hb", "vo2"], ["vo2", "rhr"], ["vo2", "steps"], ["vo2", "grip"], ["vo2", "vitd"],
  ["rhr", "steps"], ["steps", "waist"], ["waist", "hba1c"],
  ["hba1c", "ldl"], ["hba1c", "vitd"], ["ldl", "bp"], ["bp", "grip"], ["grip", "ldl"],
];

export const VALIDATED_MEASURES_INTRO = [
  { num: "01", title: "Blood tests", sub: "Cholesterol, blood sugar, iron, kidney, liver" },
  { num: "02", title: "Blood pressure", sub: "At home or in clinic" },
  { num: "03", title: "Cardio fitness", sub: "VO₂max, ideally lab-tested" },
  { num: "04", title: "Strength", sub: "Grip and sit-to-stand" },
  { num: "05", title: "Body composition", sub: "Waist and DXA scan" },
];

export const CRAIG_GOALS = [
  { id: "longevity", title: "Live longer in good health", sub: "Heart, metabolic and key blood markers", lens: "longevity" },
  { id: "strength_fitness", title: "Get fitter and stronger", sub: "Fitness testing, strength and body composition", lens: "endurance" },
  { id: "heart_metabolic", title: "Heart and metabolic health", sub: "Cholesterol, blood sugar, blood pressure", lens: "cardiometabolic" },
  { id: "sport_recovery", title: "Sport performance and recovery", sub: "Iron, VO₂max, strength", lens: "energy_iron" },
  { id: "explain_test", title: "Understand a recent blood test", sub: "Just explain my results", lens: "all" },
];

export const CRAIG_APPS = [
  { id: "apple", deviceId: "apple", code: "AH", name: "Apple Health", sub: "iPhone and Apple Watch", accept: ".zip,.xml", defaultOn: true },
  { id: "health_connect", deviceId: "other", code: "HC", name: "Health Connect", sub: "Android: Samsung, Google Pixel, Fitbit", accept: ".csv,.txt,.zip", defaultOn: false },
  { id: "garmin", deviceId: "garmin", code: "G", name: "Garmin", sub: "Watches and bike computers", accept: ".fit,.zip", multiple: true, defaultOn: false },
  { id: "oura", deviceId: "oura", code: "O", name: "Oura", sub: "Ring", accept: ".csv,.txt,.zip", defaultOn: false },
  { id: "whoop", deviceId: "whoop", code: "W", name: "WHOOP", sub: "Strap", accept: ".csv,.txt,.zip", defaultOn: false },
  { id: "strava", deviceId: "garmin", code: "S", name: "Strava", sub: "Runs, rides and workouts", accept: ".fit,.csv,.zip", multiple: true, defaultOn: false },
  { id: "polar", deviceId: "other", code: "P", name: "Polar", sub: "Watches and chest straps", accept: ".csv,.txt,.zip", defaultOn: false },
];

export const GP_TEST_CHECKLIST = [
  "Full Blood Count (FBC) — haemoglobin, platelets, white cells, MCV",
  "Iron studies — ferritin, serum iron, transferrin saturation",
  "Lipids — total cholesterol, LDL-C, HDL-C, triglycerides (and ApoB / Lp(a) if discussed with your GP)",
  "Metabolic — fasting glucose, HbA1c, fasting insulin (if relevant)",
  "Kidney & Liver — eGFR, creatinine, ALT, AST, GGT, albumin",
  "Micronutrients & Thyroid — vitamin D, B12, folate, TSH",
];

const AU_SAMPLE_REPORT = `Collected: 2026-12-02
Haemoglobin 138 g/L
Ferritin 22 ug/L
Vitamin D 48
LDL Cholesterol 2.7 mmol/L
HDL Cholesterol 1.5 mmol/L
Triglycerides 1.1 mmol/L
HbA1c 5.2 %
Fasting Glucose 5.0 mmol/L
ALT 24 U/L
AST 22 U/L
Creatinine 78 umol/L
eGFR 92 mL/min/1.73m2
hs-CRP 0.8 mg/L`;

const LEGAL_SUMMARIES = {
  terms: "Genesis Blood Intelligence is an educational lab-literacy and health-tracking preview. It explains reference intervals and biological variation in plain English, and does not provide medical advice, diagnosis, or treatment. Always review findings with your GP.",
  privacy: "In this static preview, your blood results, watch files, and notes stay strictly inside your browser on this device. Nothing is uploaded to a Genesis server. Session results clear when you close the tab or tap Lock.",
  data: "You own every number you enter. You can export your Doctor Brief, clear your context notes, or lock and wipe session data at any time. No health data is ever sold or shared with advertisers.",
  research: "If Genesis launches university-partnered observational studies in future, participation will always be opt-in, ethics-committee approved, and separately consented before any de-identified data leaves your device.",
};

const CYCLE_PILLS = [
  { id: "none", label: "Not applicable" },
  { id: "menstrual", label: "Period (days 1–5)" },
  { id: "follicular", label: "Days 6–14" },
  { id: "mid_luteal", label: "Days 15–28" },
  { id: "hormonal_contraception", label: "Hormonal contraception" },
  { id: "post_menopause", label: "Post-menopause" },
];

const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function au(s) {
  return String(s ?? "")
    .replace(/\bHemoglobin\b/g, "Haemoglobin")
    .replace(/\bhemoglobin\b/g, "haemoglobin")
    .replace(/\bAnemia\b/g, "Anaemia")
    .replace(/\banemia\b/g, "anaemia");
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
const esc = escapeHtml;

function getStorage(kind) {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch (_) {
    return null;
  }
}

export function mapCraigGoalsToLens(goalIds) {
  const list = Array.isArray(goalIds) ? goalIds : [];
  if (!list.length || (list.length === 1 && list[0] === "explain_test")) return "all";
  for (const id of list) {
    const def = CRAIG_GOALS.find((g) => g.id === id);
    if (def && def.lens !== "all") return def.lens;
  }
  return "all";
}

export function loadOnboardingPrefs() {
  const fallback = {
    completed: false,
    dismissed: false,
    displayName: "",
    agreedTerms: false,
    researchOptIn: false,
    studyContactOptIn: false,
    goals: ["longevity", "strength_fitness"],
    preferredApps: ["apple"],
  };
  try {
    const raw = getStorage("local")?.getItem(LS_ONBOARDING);
    if (!raw) return fallback;
    const p = JSON.parse(raw);
    if (!p || typeof p !== "object") return fallback;
    const validGoalSet = new Set(CRAIG_GOALS.map((g) => g.id));
    const validAppSet = new Set(CRAIG_APPS.map((a) => a.id));
    return {
      completed: Boolean(p.completed),
      dismissed: Boolean(p.dismissed),
      displayName: typeof p.displayName === "string" ? p.displayName.slice(0, 40) : "",
      agreedTerms: Boolean(p.agreedTerms),
      researchOptIn: Boolean(p.researchOptIn),
      studyContactOptIn: Boolean(p.studyContactOptIn),
      goals: Array.isArray(p.goals) ? p.goals.filter((g) => validGoalSet.has(g)) : fallback.goals,
      preferredApps: Array.isArray(p.preferredApps) ? p.preferredApps.filter((a) => validAppSet.has(a)) : fallback.preferredApps,
    };
  } catch (_) {
    return fallback;
  }
}

export function saveOnboardingPrefs(patch) {
  const next = { ...loadOnboardingPrefs(), ...(patch || {}) };
  try {
    getStorage("local")?.setItem(LS_ONBOARDING, JSON.stringify(next));
  } catch (_) {
    /* private mode */
  }
  return next;
}

export function shouldAutoOpenOnboarding({ hasUserPanel = false, search = "" } = {}) {
  const params = new URLSearchParams(String(search || ""));
  if (params.get("intro") === "1" || params.get("onboarding") === "1") return true;
  if (params.get("unlock") === "1" || params.get("skipIntro") === "1") return false;
  if (hasUserPanel) return false;
  const prefs = loadOnboardingPrefs();
  return !prefs.completed && !prefs.dismissed;
}

function validIso(v) {
  const s = String(v || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? s : "";
}

function numInRange(v, min, max) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 10) / 10 : NaN;
}

export function validateOtherTestInput(raw = {}) {
  const errors = [];
  const clean = {};

  const sys = numInRange(raw.bpSys, 70, 240);
  const dia = numInRange(raw.bpDia, 40, 150);
  if (Number.isNaN(sys)) errors.push("Systolic BP should be between 70 and 240 mmHg.");
  if (Number.isNaN(dia)) errors.push("Diastolic BP should be between 40 and 150 mmHg.");
  if (sys !== null && dia !== null && !Number.isNaN(sys) && !Number.isNaN(dia)) {
    if (dia >= sys) errors.push("Diastolic BP should be lower than systolic BP.");
    else {
      clean.bpSys = Math.round(sys);
      clean.bpDia = Math.round(dia);
      clean.bpContext = raw.bpContext === "clinic" ? "clinic" : "home";
    }
  } else if ((sys !== null) !== (dia !== null) && !Number.isNaN(sys) && !Number.isNaN(dia)) {
    errors.push("Enter both systolic and diastolic blood pressure readings.");
  }

  const vo2 = numInRange(raw.vo2, 10, 95);
  if (Number.isNaN(vo2)) errors.push("VO₂max should be between 10 and 95 mL/kg/min.");
  else if (vo2 !== null) {
    clean.vo2 = vo2;
    clean.vo2Source = raw.vo2Source === "lab" ? "lab" : "watch";
  }

  const grip = numInRange(raw.gripKg, 5, 120);
  if (Number.isNaN(grip)) errors.push("Grip strength should be between 5 and 120 kg.");
  else if (grip !== null) clean.gripKg = grip;

  const sts = numInRange(raw.sitToStandSec, 2, 60);
  if (Number.isNaN(sts)) errors.push("5× sit-to-stand should be between 2 and 60 seconds.");
  else if (sts !== null) clean.sitToStandSec = sts;

  const waist = numInRange(raw.waistCm, 45, 200);
  if (Number.isNaN(waist)) errors.push("Waist circumference should be between 45 and 200 cm.");
  else if (waist !== null) clean.waistCm = waist;

  const dxaBf = numInRange(raw.dxaBodyFatPct, 3, 65);
  if (Number.isNaN(dxaBf)) errors.push("DXA body fat should be between 3 and 65%.");
  else if (dxaBf !== null) clean.dxaBodyFatPct = dxaBf;

  const dxaDate = validIso(raw.dxaDate);
  if (raw.dxaDate && !dxaDate) errors.push("Enter a valid DXA scan date.");
  else if (dxaDate) clean.dxaDate = dxaDate;

  return { ok: errors.length === 0, errors, data: clean };
}

export function loadOtherTests() {
  try {
    const raw = getStorage("session")?.getItem(SS_OTHER_TESTS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const check = validateOtherTestInput(parsed);
    return check.ok ? check.data : {};
  } catch (_) {
    return {};
  }
}

function removeManualWearableVo2() {
  try {
    const ss = getStorage("session");
    const wRaw = ss?.getItem(SS_WEARABLES);
    if (!wRaw) return;
    const w = JSON.parse(wRaw);
    if (w?.sources && Object.prototype.hasOwnProperty.call(w.sources, "manual")) {
      delete w.sources.manual;
      if (Object.keys(w.sources).length) ss.setItem(SS_WEARABLES, JSON.stringify(w));
      else ss.removeItem(SS_WEARABLES);
    }
  } catch (_) {
    /* ignore */
  }
}

export function saveOtherTests(raw) {
  const check = validateOtherTestInput(raw);
  if (!check.ok) return check;
  try {
    if (Object.keys(check.data).length) {
      getStorage("session")?.setItem(SS_OTHER_TESTS, JSON.stringify(check.data));
    } else {
      getStorage("session")?.removeItem(SS_OTHER_TESTS);
    }
    // Sync entered VO2max directly into wearables manual source so ages.js Fitness Age updates live!
    if (typeof check.data.vo2 === "number") {
      const wRaw = getStorage("session")?.getItem(SS_WEARABLES);
      const w = wRaw ? JSON.parse(wRaw) : { sources: {} };
      w.sources = w.sources || {};
      const now = new Date();
      const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      w.sources.manual = {
        label: check.data.vo2Source === "lab" ? "Lab VO₂max test" : "Entered by you",
        importedAt: Date.now(),
        daily: { [iso]: { vo2: check.data.vo2 } },
        workouts: [],
      };
      getStorage("session")?.setItem(SS_WEARABLES, JSON.stringify(w));
    } else {
      removeManualWearableVo2();
    }
  } catch (_) {
    /* ignore storage blocked */
  }
  return check;
}

export function purgeOtherTests() {
  try {
    getStorage("session")?.removeItem(SS_OTHER_TESTS);
    removeManualWearableVo2();
  } catch (_) {
    /* ignore */
  }
}

export function formatOtherTestChips(tests = {}) {
  const chips = [];
  if (tests.bpSys && tests.bpDia) chips.push(`BP ${tests.bpSys}/${tests.bpDia}`);
  if (tests.vo2) chips.push(`VO₂max ${tests.vo2}${tests.vo2Source === "lab" ? " (lab)" : ""}`);
  if (tests.gripKg) chips.push(`Grip ${tests.gripKg} kg`);
  if (tests.sitToStandSec) chips.push(`5×STS ${tests.sitToStandSec}s`);
  if (tests.waistCm) chips.push(`Waist ${tests.waistCm} cm`);
  if (tests.dxaBodyFatPct) chips.push(`DXA ${tests.dxaBodyFatPct}%`);
  return chips;
}

export function computeTestsDueSummary({ drawDate = "", otherTests = {}, now = new Date() } = {}) {
  const items = [];
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const isoDraw = validIso(drawDate);
  let nextBloodText = "Add a blood draw date.";
  if (isoDraw) {
    const [y, m, d] = isoDraw.split("-").map(Number);
    const drawDt = new Date(y, m - 1, d);
    const nextDt = new Date(y, m - 1 + 6, d);
    const daysSince = Math.round((today - drawDt) / 86400000);
    nextBloodText = `Next blood test ${MONTHS_SHORT[nextDt.getMonth()]} ${nextDt.getFullYear()}.`;
    if (daysSince > 180) {
      items.push("Follow-up blood panel due");
    }
  }

  const hasDxa = Boolean(otherTests.dxaDate || otherTests.dxaBodyFatPct);
  if (!hasDxa) {
    items.push(otherTests.waistCm ? "Baseline DXA scan not added" : "Baseline DXA / waist not added");
  } else if (otherTests.dxaDate) {
    const [y, m, d] = otherTests.dxaDate.split("-").map(Number);
    const monthsOld = (today - new Date(y, m - 1, d)) / (86400000 * 30.4375);
    if (monthsOld >= 24) items.push("DXA scan overdue");
  }

  if (!otherTests.bpSys) items.push("Home blood pressure not added");
  if (!otherTests.vo2) items.push("VO₂max not added");

  const primaryLine = items.length ? `${items[0]}.` : "Core validated tests logged.";
  return {
    count: items.length,
    detail: `${primaryLine} ${nextBloodText}`.trim(),
    items,
  };
}

export function formatHomeGreeting({ account = null, prefs = null, now = new Date() } = {}) {
  const p = prefs || loadOnboardingPrefs();
  const dateLine = `${WEEKDAYS_LONG[now.getDay()]} ${now.getDate()} ${MONTHS_LONG[now.getMonth()]}`;
  const rawName = (account?.givenName || account?.name || p.displayName || "").trim();
  const first = rawName ? rawName.split(/\s+/)[0].slice(0, 24) : "";
  return {
    dateLine,
    greeting: first ? `Hi ${first}` : "Your Health",
  };
}

function formatLongDate(iso) {
  const s = validIso(iso);
  if (!s) return "";
  const [y, m, d] = s.split("-").map(Number);
  return `${d} ${MONTHS_LONG[m - 1]} ${y}`;
}

function formatShortDate(iso) {
  const s = validIso(iso);
  if (!s) return "";
  const [y, m, d] = s.split("-").map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
}

function isDarkTheme() {
  const t = document.documentElement.dataset.theme;
  return t === "dark" || (t !== "light" && window.matchMedia?.("(prefers-color-scheme: dark)")?.matches);
}

// ─── Interactive Onboarding & Other-Tests Controller ────────────────────────

export function mountOnboarding({
  host,
  contained = false,
  getKnowledge,
  getProfile,
  getUnits,
  onApplyResults,
  onOpenManual,
  onSaveContext,
  onSaveOtherTests,
  onWearablesChanged,
  onComplete,
  onSkip,
} = {}) {
  let overlay = null;
  let otherDlg = null;
  let restoreFocus = null;
  const inertSiblings = new Set();

  const st = {
    step: 0, // 0..7
    introSlide: 0, // 0..3
    activeNode: "ferritin",
    openDoc: null,
    prefs: loadOnboardingPrefs(),
    sex: "female",
    age: "",
    pasteOpen: false,
    checklistOpen: false,
    loadingPdf: false,
    pasteText: "",
    parseResult: null,
    editedValues: {},
    parseDate: "",
    parseSource: "Pasted report",
    showAllRows: false,
    savedCount: 0,
    appStatus: {},
    selectedEvents: [],
    cyclePhase: "none",
    contextNote: "",
    error: "",
  };

  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement("div");
    overlay.className = `ob-overlay${contained ? " is-phone-contained" : ""}`;
    overlay.id = "genesis-onboarding";
    overlay.tabIndex = -1;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Genesis onboarding");
    overlay.hidden = true;
    overlay.innerHTML = `<div class="ob-sheet"><div class="ob-scroll" id="ob-scroll"></div></div>`;
    (host || document.body).append(overlay);

    overlay.addEventListener("click", onOverlayClick);
    overlay.addEventListener("input", onOverlayInput);
    overlay.addEventListener("change", onOverlayChange);
    overlay.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        finishSkip();
      } else if ((e.key === " " || e.key === "Enter") && e.target.closest("[data-const-node]")) {
        e.preventDefault();
        e.target.closest("[data-const-node]").dispatchEvent(new MouseEvent("click", { bubbles:true }));
      }
    });
    return overlay;
  }

  function finishSkip() {
    st.prefs = saveOnboardingPrefs({ dismissed: true });
    close();
    onSkip?.();
  }

  function finishComplete() {
    st.prefs = saveOnboardingPrefs({ completed: true, dismissed: true });
    close();
    onComplete?.();
  }

  function renderConstellationSVG() {
    const active = CONSTELLATION_NODES.find((n) => n.id === st.activeNode) || CONSTELLATION_NODES[0];
    const linkedIds = new Set([active.id]);
    for (const [a, b] of CONSTELLATION_EDGES) {
      if (a === active.id) linkedIds.add(b);
      if (b === active.id) linkedIds.add(a);
    }
    const byId = Object.fromEntries(CONSTELLATION_NODES.map((n) => [n.id, n]));
    const edges = CONSTELLATION_EDGES.map(([a, b]) => {
      const na = byId[a];
      const nb = byId[b];
      const lit = a === active.id || b === active.id;
      return `<line class="ob-const-edge${lit ? " is-lit" : " is-dim"}" x1="${na.x}" y1="${na.y}" x2="${nb.x}" y2="${nb.y}"/>`;
    }).join("");

    const nodes = CONSTELLATION_NODES.map((n) => {
      const isAct = n.id === active.id;
      const isLnk = linkedIds.has(n.id) && !isAct;
      const cls = `ob-const-node${n.primary ? "" : " is-secondary"}${isAct ? " is-active" : ""}${isLnk ? " is-linked" : ""}`;
      const rHalo = isAct ? 15 : n.primary ? 11 : 8;
      const rDot = isAct ? 5.5 : n.primary ? 4.5 : 3.2;
      const lx = n.x + (n.dx || 0);
      const anchor = n.anchor || (n.x > 265 ? "end" : n.x < 65 ? "start" : "middle");
      const ly = n.y + (n.dy || -12);
      return `<g class="${cls}" data-const-node="${esc(n.id)}" role="button" tabindex="0" aria-label="${esc(n.label)}, from ${esc(n.source)}">` +
        `<circle class="ob-const-halo" cx="${n.x}" cy="${n.y}" r="${rHalo}"/>` +
        `<circle class="ob-const-dot" cx="${n.x}" cy="${n.y}" r="${rDot}"/>` +
        `<text class="ob-const-label" x="${lx}" y="${ly}" text-anchor="${anchor}">${esc(n.label)}</text>` +
      `</g>`;
    }).join("");

    const caption = `<strong>${esc(active.label)}</strong> (${esc(active.source)}): ${esc(active.note)}`;
    return {
      svg: `<svg class="ob-constellation-svg" viewBox="0 0 360 220" role="group" aria-label="Interactive health constellation. Tap a dot to see its links.">${edges}${nodes}</svg>`,
      caption,
    };
  }

  function step0HTML() {
    const i = st.introSlide;
    const slides = [
      ["Blood results", "in context.", "See your results together and add details from your watch or the days before your test."],
      ["What’s changed", "since last time?", "Compare two reports side by side. Open a marker to see its range, how much it changed and what that might mean."],
      ["What you can", "track.", ""],
      ["Take a summary", "to your GP.", "Your GP brief brings the results worth discussing onto one page. You decide when to print or share it."],
    ];
    const [title, accent, detail] = slides[i];
    const bars = slides.map((_, j) =>
      `<button type="button" class="ob-story-bar" data-intro-slide="${j}" data-state="${j<i ? "done" : j===i ? "active" : "todo"}" aria-current="${j===i ? "step" : "false"}" aria-label="Intro slide ${j+1} of ${slides.length}"><span class="ob-story-bar-fill"></span></button>`
    ).join("");
    const measures = i === 2 ? `<ol class="ob-measures-list">${VALIDATED_MEASURES_INTRO.map(m =>
      `<li><span class="ob-measure-num">${m.num}</span><div><span class="ob-measure-name">${esc(m.title)}</span><span class="ob-measure-sub">${esc(m.sub)}</span></div></li>`
    ).join("")}</ol>` : "";
    return `<div class="ob-intro" data-slide="${i}">
      <div class="ob-story-bars" role="group" aria-label="Intro progress">${bars}</div>
      <div class="ob-intro-top">
        <span class="ob-wordmark">GENESIS</span>
        <button type="button" class="ob-ghost-btn" data-ob-skip>Open app <span aria-hidden="true">↗</span></button>
      </div>
      <div class="ob-art" aria-hidden="true"></div>
      <div class="ob-intro-body">
        <h1 class="ob-intro-h1">${title}<br><span class="ob-mint">${accent}</span></h1>
        ${detail ? `<p class="ob-intro-copy">${detail}</p>` : ""}
        ${measures}
      </div>
      <div class="ob-intro-foot">
        <button type="button" class="ob-cta-mint" data-go-step="1">Get started</button>
        ${i === 3
          ? `<button type="button" class="ob-cta-dark-outline" data-intro-replay>Replay introduction</button>`
          : `<button type="button" class="ob-cta-dark-outline" data-intro-next>${i === 0 ? "Take a quick tour" : "Next"} <span aria-hidden="true">→</span></button>`}
        <p class="ob-disclaimer-dark">For education only. Genesis does not diagnose or replace your GP.</p>
      </div>
    </div>`;
  }

  function step1HTML() {
    const { svg, caption } = renderConstellationSVG();
    const acct = getAccount();
    const gisOn = signInEnabled();
    return `<div class="ob-signup-hero">
      <div class="ob-intro-top">
        <span class="ob-wordmark">GENESIS<span class="ob-wordmark-sub">FOUNDATION LABS</span></span>
        <button type="button" class="ob-ghost-btn" data-go-step="0">Intro</button>
      </div>
      <div class="ob-constellation-box">${svg}</div>
      <p class="ob-const-caption" id="ob-const-caption">${caption}</p>
      <div class="ob-step-inline">
        <span class="ob-step-segs" aria-hidden="true"><span class="ob-step-seg is-on"></span><span class="ob-step-seg"></span><span class="ob-step-seg"></span><span class="ob-step-seg"></span></span>
        <span class="ob-step-label-dark">Step 1 of 4</span>
      </div>
      <h1 class="ob-signup-h1">Your profile</h1>
      <p class="ob-signup-copy">Select a marker above to see where it comes from. Enter your details below to set up your report.</p>
    </div>
    <div class="ob-signup-lower">
      ${acct ? `<div class="ob-privacy-note"><svg viewBox="0 0 16 16"><circle cx="8" cy="5.5" r="2.75"/><path d="M2.75 14c.6-2.9 2.7-4.5 5.25-4.5s4.65 1.6 5.25 4.5"/></svg><span>Signed in with Google as <strong>${esc(acct.name)}</strong>.</span></div>` : ""}
      <div class="ob-profile-quick">
        <div class="ob-field-sm">
          <label for="ob-name">First name (optional)</label>
          <input class="ob-input" id="ob-name" type="text" maxlength="40" autocomplete="given-name" placeholder="e.g. Alex" value="${esc(st.prefs.displayName || acct?.givenName || "")}">
        </div>
        <div class="ob-field-sm">
          <label for="ob-sex">Sex (ranges)</label>
          <select class="ob-input" id="ob-sex">
            <option value="female"${st.sex === "female" ? " selected" : ""}>Female</option>
            <option value="male"${st.sex === "male" ? " selected" : ""}>Male</option>
          </select>
        </div>
        <div class="ob-field-sm">
          <label for="ob-age">Age</label>
          <input class="ob-input" id="ob-age" type="number" inputmode="numeric" min="18" max="110" placeholder="38" value="${esc(st.age)}">
        </div>
      </div>
      ${gisOn && !acct ? `<div class="ob-gis-host" id="ob-gis-host"></div>` : ""}
      <button type="button" class="ob-btn-primary" data-go-step="2">${acct ? "Continue as " + esc(acct.givenName || acct.name) : "Continue on this device"}</button>
      <button type="button" class="ob-link-center" data-ob-skip>Skip setup and <strong>open the app</strong></button>
      <div class="ob-privacy-note">
        <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>
        <span>Private by default. Everything stays in your browser on this device — you choose whether your data is ever shared, and you can change your mind at any time.</span>
      </div>
      <p class="ob-disclaimer">Educational only. Genesis does not diagnose and does not replace your GP.</p>
    </div>`;
  }

  function stepHeader(stepNum, total, backStep, customRight = "") {
    const pills = Array.from({ length: total }, (_, i) =>
      `<span class="ob-progress-pill${i + 1 <= stepNum ? " is-done" : ""}"></span>`
    ).join("");
    return `<div class="ob-topbar">
      <button type="button" class="ob-back-btn" data-go-step="${backStep}" aria-label="Back"><svg viewBox="0 0 20 20"><path d="M12.5 4.5 7 10l5.5 5.5"/></svg></button>
      ${total ? `<div class="ob-progress-pills" aria-hidden="true">${pills}</div>` : ""}
      <span class="ob-topbar-meta${customRight.startsWith("✓") ? " is-ok" : ""}">${esc(customRight || `${stepNum} of ${total}`)}</span>
    </div>`;
  }

  function step2HTML() {
    const topDocText = st.openDoc && st.openDoc !== "research" ? LEGAL_SUMMARIES[st.openDoc] || "" : "";
    const researchDocText = st.openDoc === "research" ? LEGAL_SUMMARIES.research || "" : "";
    return `<div class="ob-page">
      ${stepHeader(2, 4, 1)}
      <div>
        <h1 class="ob-page-h1">Your data, your choice</h1>
        <p class="ob-page-sub">The short version of how we handle your health information. The full summaries are linked below.</p>
      </div>
      <div class="ob-card">
        <ol class="ob-num-list">
          <li><span class="ob-num-badge">1</span><div><span class="ob-num-title">What we collect</span><span class="ob-num-desc">The results you add, your goal, and your age and sex so we can use the right reference ranges.</span></div></li>
          <li><span class="ob-num-badge">2</span><div><span class="ob-num-title">Where it lives</span><span class="ob-num-desc">Stays locally in your browser on this device. Nothing is uploaded to a server in this preview.</span></div></li>
          <li><span class="ob-num-badge">3</span><div><span class="ob-num-title">Who sees it</span><span class="ob-num-desc">Only you. A clinician sees it only if you choose to share your GP brief. We never sell your data.</span></div></li>
          <li><span class="ob-num-badge">4</span><div><span class="ob-num-title">Your control</span><span class="ob-num-desc">Export your brief, lock, or wipe everything at any time.</span></div></li>
        </ol>
      </div>
      <div class="ob-doc-pills">
        <button type="button" class="ob-doc-pill" data-open-doc="terms" aria-expanded="${st.openDoc === "terms"}">Terms of use</button>
        <button type="button" class="ob-doc-pill" data-open-doc="privacy" aria-expanded="${st.openDoc === "privacy"}">Privacy policy</button>
        <button type="button" class="ob-doc-pill" data-open-doc="data" aria-expanded="${st.openDoc === "data"}">Data agreement</button>
      </div>
      <div class="ob-doc-panel"${topDocText ? "" : " hidden"}>${esc(topDocText)}</div>
      <label class="ob-agree-box">
        <input type="checkbox" id="ob-agree-terms"${st.prefs.agreedTerms ? " checked" : ""}>
        <span>I'm 18 or over, and I understand this preview is educational only and does not replace my GP. <span class="ob-req-tag">(Required)</span></span>
      </label>
      <div class="ob-research-card">
        <div class="ob-research-head">
          <h2>Help our research</h2>
          <span class="ob-opt-pill">Optional</span>
        </div>
        <p class="ob-research-copy">We study, with universities, what actually improves health. Saying no doesn't change your app in any way.</p>
        <div class="ob-switch-row">
          <div>
            <span class="ob-switch-title">Use my de-identified data in approved research</span>
            <span class="ob-switch-desc">Your name and contact details are removed first. Each project is approved by a human research ethics committee.</span>
          </div>
          <button type="button" class="ob-switch" role="switch" data-pref-switch="researchOptIn" aria-checked="${st.prefs.researchOptIn}" aria-label="Use my de-identified data in approved research"></button>
        </div>
        <div class="ob-switch-row">
          <div>
            <span class="ob-switch-title">Contact me about future studies</span>
            <span class="ob-switch-desc">We will always ask before you join anything.</span>
          </div>
          <button type="button" class="ob-switch" role="switch" data-pref-switch="studyContactOptIn" aria-checked="${st.prefs.studyContactOptIn}" aria-label="Contact me about future studies"></button>
        </div>
        <button type="button" class="ob-ghost-btn" style="padding-left:0;text-align:left" data-open-doc="research" aria-expanded="${st.openDoc === "research"}">Read the research information sheet</button>
        <div class="ob-doc-panel is-dark" id="ob-research-doc"${researchDocText ? "" : " hidden"}>${esc(researchDocText)}</div>
      </div>
      <p class="ob-disclaimer">You can change any of these or clear your session data at any time in Settings.</p>
      <div class="ob-foot-stack">
        <button type="button" class="ob-btn-primary" id="ob-consent-continue" data-go-step="3"${st.prefs.agreedTerms ? "" : " disabled"}>Agree and continue</button>
      </div>
    </div>`;
  }

  function step3HTML() {
    const selected = new Set(st.prefs.goals || []);
    const cards = CRAIG_GOALS.map((g) => {
      const on = selected.has(g.id);
      return `<button type="button" class="ob-goal-card" data-goal-id="${esc(g.id)}" aria-pressed="${on}">
        <div><span class="ob-goal-title">${esc(g.title)}</span><span class="ob-goal-sub">${esc(g.sub)}</span></div>
        <span class="ob-goal-check" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5 6.5 11.5 12.5 4.5"/></svg></span>
      </button>`;
    }).join("");
    return `<div class="ob-page">
      ${stepHeader(3, 4, 2)}
      <div>
        <h1 class="ob-page-h1">What matters most to you?</h1>
        <p class="ob-page-sub">Pick one or more. This decides what you see first. You can change it later.</p>
      </div>
      <div class="ob-goal-list" role="group" aria-label="Health goals">${cards}</div>
      <div class="ob-foot-stack">
        <button type="button" class="ob-btn-primary" data-go-step="4">Continue</button>
        <button type="button" class="ob-link-center" data-go-step="4">Skip for now</button>
      </div>
    </div>`;
  }

  function step4HTML() {
    const checklist = GP_TEST_CHECKLIST.map((x) => `<li>${esc(x)}</li>`).join("");
    return `<div class="ob-page">
      ${stepHeader(4, 4, 3)}
      <div>
        <h1 class="ob-page-h1">Add your first results</h1>
        <p class="ob-page-sub">We read the numbers for you. You check them before anything is saved.</p>
      </div>
      <input type="file" id="ob-lab-file" accept=".pdf,.csv,.tsv,.txt,.json,application/pdf,text/csv,text/plain,application/json" hidden>
      <button type="button" class="ob-add-hero" data-ob-upload${st.loadingPdf ? " disabled" : ""}>
        <span class="ob-add-hero-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 16V5m0 0-4 4m4-4 4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg></span>
        <div>
          <span class="ob-add-hero-title">${st.loadingPdf ? "Reading PDF locally…" : "Upload your lab report"}</span>
          <span class="ob-quick-pill">Quickest</span>
          <span class="ob-add-hero-sub">PDF, CSV, TSV, JSON or text export from your lab or My Health Record.</span>
        </div>
      </button>
      ${st.error && !st.pasteOpen ? `<p class="ob-err-line" role="alert">${esc(st.error)}</p>` : ""}
      <div class="ob-add-list">
        <button type="button" class="ob-add-option" data-ob-toggle-paste>
          <span class="ob-add-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/></svg></span>
          <div><span class="ob-add-opt-title">Paste your pathology report</span><span class="ob-add-opt-sub">Copy text from a PDF, email or i-screen / lab portal</span></div>
        </button>
        <div class="ob-paste-drawer"${st.pasteOpen ? "" : " hidden"}>
          <textarea class="ob-textarea" id="ob-paste-area" placeholder="Paste lines like: Ferritin 22 ug/L, Vitamin D 48 nmol/L, LDL 2.7 mmol/L">${esc(st.pasteText)}</textarea>
          <div class="ob-inline-actions">
            <button type="button" class="ob-btn-sm is-accent" data-ob-parse-paste>Check values →</button>
            <button type="button" class="ob-btn-sm" data-ob-load-sample>Try AU example</button>
          </div>
          ${st.error ? `<p class="ob-err-line" role="alert">${esc(st.error)}</p>` : ""}
        </div>
        <button type="button" class="ob-add-option" data-ob-manual>
          <span class="ob-add-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></span>
          <div><span class="ob-add-opt-title">Type results by hand</span><span class="ob-add-opt-sub">Enter individual blood markers directly</span></div>
        </button>
        <button type="button" class="ob-add-option" data-ob-other-tests>
          <span class="ob-add-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span>
          <div><span class="ob-add-opt-title">Add other tests</span><span class="ob-add-opt-sub">Blood pressure, VO₂max, grip, waist or DXA</span></div>
        </button>
      </div>
      <div class="ob-amber-callout">
        <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="M8 5v3.5M8 11v.4"/></svg>
        <div>
          No results yet? Your GP can order a standard blood test, often bulk billed.
          <button type="button" class="ob-amber-link" data-ob-toggle-checklist>See what to ask for</button>
        </div>
      </div>
      <div class="ob-doc-panel"${st.checklistOpen ? "" : " hidden"}>
        <strong>Common preventive panel items to discuss with your GP:</strong>
        <ul style="margin:6px 0 0;padding-left:18px;display:grid;gap:4px">${checklist}</ul>
      </div>
      <div class="ob-foot-stack">
        <button type="button" class="ob-link-center" data-ob-skip>Skip for now — explore sample panel</button>
      </div>
    </div>`;
  }

  function step5HTML() {
    const knowledge = getKnowledge?.();
    const byCode = Object.fromEntries((knowledge?.biomarkers || []).map((b) => [b.code, b]));
    const detected = st.parseResult?.detected || [];
    const isUncertain = (d) => d.confidence === "unit_inferred" || Boolean(d.converted);
    const flagged = detected.filter(isUncertain);
    const unrecReal = (st.parseResult?.unrecognizedDetailed || []).filter((u) => u.kind !== "header_or_note");
    const checkCount = flagged.length + unrecReal.length;
    const datePhrase = st.parseDate ? ` from your ${formatLongDate(st.parseDate)} report` : "";

    // Sort any unit-inferred or converted rows first so the user checks them immediately
    const sorted = [...detected].sort((a, b) => (isUncertain(a) ? 0 : 1) - (isUncertain(b) ? 0 : 1));
    const visible = st.showAllRows ? sorted : sorted.slice(0, 5);
    const units = getUnits?.() || "si";

    const rowsHTML = visible.map((d) => {
      const meta = byCode[d.code];
      const band = meta?.ranges?.[st.sex] || meta?.ranges?.default || null;
      const labRange = band ? `Lab range ${formatBandRange(band, meta?.si?.decimals ?? 1)}` : "";
      const needsCheck = isUncertain(d);
      const val = st.editedValues[d.code] !== undefined ? st.editedValues[d.code] : d.canonicalValue;
      const unitLabel = meta?.si?.unit || d.canonicalUnit || "";
      const labelName = au(meta?.name || d.name || d.code);
      return `<li class="ob-check-row${needsCheck ? " is-needs-check" : ""}">
        <div>
          <span class="ob-check-name">${esc(labelName)}</span>
          <span class="ob-check-range">${esc(labRange)}${needsCheck ? " · check unit" : ""}${units === "us" ? " (stored in SI)" : ""}</span>
        </div>
        <div class="ob-check-val-wrap">
          <input class="ob-check-input" type="number" step="any" min="0" data-edit-code="${esc(d.code)}" aria-label="${esc(labelName)}" value="${esc(val)}">
          <span class="ob-check-unit">${esc(unitLabel)}</span>
          ${needsCheck ? "" : `<span class="ob-check-tick" aria-hidden="true">✓</span>`}
        </div>
      </li>`;
    }).join("");

    const showMoreBtn = sorted.length > 5 && !st.showAllRows
      ? `<button type="button" class="ob-show-all-btn" data-ob-show-all>Show all ${sorted.length} results</button>`
      : "";

    return `<div class="ob-page">
      ${stepHeader(0, 0, 4, "Your report")}
      <div>
        <h1 class="ob-page-h1">Check these values</h1>
        <p class="ob-page-sub">We found ${detected.length} ${detected.length === 1 ? "result" : "results"}${esc(datePhrase)}. Tap any value to fix it.</p>
      </div>
      ${checkCount > 0 ? `<div class="ob-amber-callout">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2 14.5 13.5h-13ZM8 6.5v3.5M8 11.8v.2"/></svg>
        <span>${checkCount} ${checkCount === 1 ? "value needed checking" : "values needed checking"}. Please review before saving.</span>
      </div>` : ""}
      <div class="ob-card">
        <ul class="ob-check-list">${rowsHTML}</ul>
        ${showMoreBtn}
      </div>
      ${st.error ? `<p class="ob-err-line" role="alert">${esc(st.error)}</p>` : ""}
      <div class="ob-foot-stack">
        <button type="button" class="ob-btn-primary" data-ob-confirm-save>Looks right, save my results</button>
        <button type="button" class="ob-link-center" data-go-step="4">Choose a different report</button>
      </div>
    </div>`;
  }

  function step6HTML() {
    const selected = new Set(st.prefs.preferredApps || []);
    const rows = CRAIG_APPS.map((a) => {
      const on = selected.has(a.id);
      const status = st.appStatus[a.id] || "";
      return `<li class="ob-app-row">
        <span class="ob-app-monogram" data-brand="${esc(a.id)}" aria-hidden="true">${esc(a.code)}</span>
        <div>
          <span class="ob-app-name">${esc(a.name)}</span>
          <span class="ob-app-sub">${esc(status || a.sub)}</span>
        </div>
        <div class="ob-app-right">
          ${on ? `<button type="button" class="ob-app-import-btn" data-ob-app-import="${esc(a.id)}">Import file</button>` : ""}
          <button type="button" class="ob-switch" role="switch" data-ob-app-switch="${esc(a.id)}" aria-checked="${on}" aria-label="Connect ${esc(a.name)}"></button>
        </div>
        <input type="file" data-ob-app-file="${esc(a.id)}" accept="${esc(a.accept)}"${a.multiple ? " multiple" : ""} hidden>
      </li>`;
    }).join("");

    const nApps = selected.size;
    const savedTag = st.savedCount ? `✓ ${st.savedCount} results saved` : "Optional";
    return `<div class="ob-page">
      ${stepHeader(0, 0, st.parseResult ? 5 : 4, savedTag)}
      <div>
        <h1 class="ob-page-h1">Connect your apps</h1>
        <p class="ob-page-sub">Add your watch or training app to keep resting heart rate, steps and fitness up to date between blood tests.</p>
      </div>
      <div class="ob-card">
        <ul class="ob-app-list">${rows}</ul>
      </div>
      <div class="ob-privacy-note">
        <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5"/><path d="M8 7.5v3.5M8 5v.4"/></svg>
        <span>We score resting heart rate, steps and VO₂max, which have good evidence. A watch VO₂max is shown as an estimate. Sleep and HRV are saved for draw context.</span>
      </div>
      <p class="ob-disclaimer">Export files are read locally in your browser. Change or disconnect any time in Devices &amp; Settings.</p>
      <div class="ob-foot-stack">
        <button type="button" class="ob-btn-primary" data-go-step="7">${nApps ? `Continue with ${nApps} ${nApps === 1 ? "app" : "apps"}` : "Continue"}</button>
        <button type="button" class="ob-link-center" data-go-step="7">Skip for now</button>
      </div>
    </div>`;
  }

  function step7HTML() {
    const evSet = new Set(st.selectedEvents);
    const evPills = PANEL_CONTEXT_EVENTS.map((ev) =>
      `<button type="button" class="ob-pill-toggle" data-ob-ev="${esc(ev.id)}" aria-pressed="${evSet.has(ev.id)}">${esc(ev.label)}</button>`
    ).join("");

    const showCycle = st.sex !== "male";
    const cyclePills = CYCLE_PILLS.map((c) => {
      const valid = c.id === "none" || CYCLE_PHASE_OPTIONS.some((o) => o.id === c.id);
      const id = valid ? c.id : "none";
      return `<button type="button" class="ob-pill-toggle" data-ob-cycle="${esc(id)}" aria-pressed="${st.cyclePhase === id}">${esc(c.label)}</button>`;
    }).join("");

    const dateTag = st.parseDate ? `Report from ${formatShortDate(st.parseDate)}` : "Draw context";
    return `<div class="ob-page">
      ${stepHeader(0, 0, 6, dateTag)}
      <div>
        <h1 class="ob-page-h1">Anything we should know about this test?</h1>
        <p class="ob-page-sub">Ordinary things shift some results, like hard training raising muscle enzymes. This adds context to your explanations and GP brief. It never changes your results.</p>
      </div>
      <div>
        <p class="ob-sec-label">In the few days before the test</p>
        <div class="ob-pill-grid" role="group" aria-label="Before the blood test">${evPills}</div>
      </div>
      ${showCycle ? `<div>
        <p class="ob-sec-label">Menstrual cycle <span>(optional)</span></p>
        <div class="ob-pill-grid" role="group" aria-label="Menstrual cycle">${cyclePills}</div>
      </div>` : ""}
      <div>
        <label class="ob-sec-label" for="ob-ctx-note" style="display:block">Anything else? <span>(optional)</span></label>
        <input class="ob-input" id="ob-ctx-note" type="text" maxlength="160" placeholder="e.g. training for a half marathon" value="${esc(st.contextNote)}">
      </div>
      <div class="ob-foot-stack">
        <button type="button" class="ob-btn-primary" data-ob-finish>See my results</button>
        <button type="button" class="ob-link-center" data-ob-finish-skip>Skip</button>
      </div>
    </div>`;
  }

  function renderStep({ resetScroll = true } = {}) {
    ensureOverlay();
    const scroller = overlay.querySelector("#ob-scroll");
    const prevScroll = scroller.scrollTop;
    const current = document.activeElement;
    const restore = !resetScroll && scroller.contains(current) && current !== scroller;
    const key = restore && (current.id ? "#" + CSS.escape(current.id) :
      ["data-const-node", "data-goal-id", "data-open-doc"].map(attr =>
        current.hasAttribute(attr) ? `[${attr}="${CSS.escape(current.getAttribute(attr))}"]` : "").find(Boolean));
    let html = "";
    if (st.step === 0) html = step0HTML();
    else if (st.step === 1) html = step1HTML();
    else if (st.step === 2) html = step2HTML();
    else if (st.step === 3) html = step3HTML();
    else if (st.step === 4) html = step4HTML();
    else if (st.step === 5) html = step5HTML();
    else if (st.step === 6) html = step6HTML();
    else html = step7HTML();

    scroller.innerHTML = html;
    scroller.scrollTop = resetScroll ? 0 : prevScroll;

    const nextFocus = (key && scroller.querySelector(key)) || overlay;
    if (!overlay.hidden && !overlay.contains(document.activeElement)) nextFocus.focus({preventScroll:true});
    if (st.step === 1 && signInEnabled() && !getAccount()) {
      const gisHost = scroller.querySelector("#ob-gis-host");
      if (gisHost) {
        renderGoogleButton(gisHost, {
          dark: isDarkTheme(),
          width: 320,
          onSignedIn: (profile) => {
            st.prefs = saveOnboardingPrefs({ displayName: profile.givenName || profile.name });
            renderStep({ resetScroll: false });
          },
          onError: () => {},
        }).catch(() => {});
      }
    }
  }

  function parseAndReview(rawText, sourceLabel) {
    const knowledge = getKnowledge?.();
    if (!knowledge) return;
    const res = parseLabInputText(rawText, knowledge);
    if (!res.detected.length) {
      st.error = "No markers recognised yet. Paste lines like 'Ferritin 22 ug/L' or tap Try AU example.";
      st.pasteOpen = true;
      renderStep({ resetScroll: false });
      return;
    }
    st.error = "";
    st.parseResult = res;
    st.parseSource = sourceLabel;
    st.parseDate = extractCollectionDate(rawText) || "";
    st.editedValues = { ...res.values };
    st.showAllRows = false;
    st.step = 5;
    renderStep();
  }

  function commitReviewedValues() {
    const values = {};
    const qualifiers = { ...(st.parseResult?.qualifiers || {}) };
    for (const d of st.parseResult?.detected || []) {
      const raw = st.editedValues[d.code];
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) {
        st.error = `Please enter a valid non-negative number for ${d.name || d.code}.`;
        renderStep({ resetScroll: false });
        return;
      }
      values[d.code] = n;
      if (n !== d.canonicalValue) delete qualifiers[d.code];
    }
    st.error = "";
    st.savedCount = Object.keys(values).length;
    const ageNum = st.age && Number(st.age) >= 18 && Number(st.age) <= 110 ? Number(st.age) : null;
    const goalLens = mapCraigGoalsToLens(st.prefs.goals);
    onApplyResults?.({
      values,
      qualifiers,
      drawDate: st.parseDate,
      sex: st.sex,
      age: ageNum,
      source: st.parseSource,
      goal: goalLens,
    });
    st.step = 6;
    renderStep();
  }

  async function handleAppFile(appId, fileList) {
    const appDef = CRAIG_APPS.find((a) => a.id === appId);
    if (!appDef || !fileList?.length) return;
    st.appStatus[appId] = "Reading export locally…";
    renderStep({ resetScroll: false });
    try {
      const res = await importWearableFiles(appDef.deviceId, [...fileList], {});
      const wRaw = getStorage("session")?.getItem(SS_WEARABLES);
      const w = wRaw ? JSON.parse(wRaw) : { sources: {} };
      w.sources = w.sources || {};
      w.sources[appDef.deviceId] = {
        label: appDef.name,
        importedAt: Date.now(),
        daily: res.daily,
        workouts: res.workouts,
      };
      getStorage("session")?.setItem(SS_WEARABLES, JSON.stringify(w));
      const dayCount = Object.keys(res.daily || {}).length;
      st.appStatus[appId] = dayCount ? `Connected · ${dayCount} days imported` : "Connected · workouts imported";
      onWearablesChanged?.();
    } catch (err) {
      st.appStatus[appId] = err?.message || "Could not read that export file.";
    }
    renderStep({ resetScroll: false });
  }

  function onOverlayClick(e) {
    const t = e.target;
    if (t === overlay && !contained) {
      finishSkip();
      return;
    }
    const slideBtn = t.closest("[data-intro-slide]");
    if (slideBtn) {
      st.introSlide = Number(slideBtn.dataset.introSlide) || 0;
      renderStep();
      return;
    }
    if (t.closest("[data-intro-next]")) {
      st.introSlide = Math.min(3, st.introSlide + 1);
      renderStep();
      return;
    }
    if (t.closest("[data-intro-replay]")) {
      st.introSlide = 0;
      renderStep();
      return;
    }
    const node = t.closest("[data-const-node]");
    if (node) {
      st.activeNode = node.dataset.constNode;
      renderStep({ resetScroll: false });
      return;
    }
    if (t.closest("[data-ob-skip]")) {
      finishSkip();
      return;
    }
    const go = t.closest("[data-go-step]");
    if (go) {
      const target = Number(go.dataset.goStep);
      if (target === 3 && !st.prefs.agreedTerms) return;
      st.error = "";
      st.openDoc = null;
      if (st.step === 3) {
        onSaveContext?.({ goal: mapCraigGoalsToLens(st.prefs.goals) });
      }
      st.step = target;
      renderStep();
      return;
    }
    const docBtn = t.closest("[data-open-doc]");
    if (docBtn) {
      const key = docBtn.dataset.openDoc;
      st.openDoc = st.openDoc === key ? null : key;
      renderStep({ resetScroll: false });
      if (st.openDoc === "research") {
        overlay.querySelector("#ob-research-doc")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
      return;
    }
    const prefSw = t.closest("[data-pref-switch]");
    if (prefSw) {
      const k = prefSw.dataset.prefSwitch;
      st.prefs = saveOnboardingPrefs({ [k]: !st.prefs[k] });
      prefSw.setAttribute("aria-checked", String(st.prefs[k]));
      return;
    }
    const goalBtn = t.closest("[data-goal-id]");
    if (goalBtn) {
      const id = goalBtn.dataset.goalId;
      const set = new Set(st.prefs.goals || []);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      st.prefs = saveOnboardingPrefs({ goals: [...set] });
      renderStep({ resetScroll: false });
      return;
    }
    if (t.closest("[data-ob-upload]")) {
      overlay.querySelector("#ob-lab-file")?.click();
      return;
    }
    if (t.closest("[data-ob-toggle-paste]")) {
      st.pasteOpen = !st.pasteOpen;
      st.error = "";
      renderStep({ resetScroll: false });
      return;
    }
    if (t.closest("[data-ob-load-sample]")) {
      st.pasteText = AU_SAMPLE_REPORT;
      parseAndReview(AU_SAMPLE_REPORT, "AU example report");
      return;
    }
    if (t.closest("[data-ob-parse-paste]")) {
      const txt = overlay.querySelector("#ob-paste-area")?.value || st.pasteText;
      st.pasteText = txt;
      parseAndReview(txt, "Pasted report");
      return;
    }
    if (t.closest("[data-ob-manual]")) {
      finishComplete();
      onOpenManual?.();
      return;
    }
    if (t.closest("[data-ob-other-tests]")) {
      openOtherTests();
      return;
    }
    if (t.closest("[data-ob-toggle-checklist]")) {
      st.checklistOpen = !st.checklistOpen;
      renderStep({ resetScroll: false });
      return;
    }
    if (t.closest("[data-ob-show-all]")) {
      st.showAllRows = true;
      renderStep({ resetScroll: false });
      return;
    }
    if (t.closest("[data-ob-confirm-save]")) {
      commitReviewedValues();
      return;
    }
    const appSw = t.closest("[data-ob-app-switch]");
    if (appSw) {
      const id = appSw.dataset.obAppSwitch;
      const set = new Set(st.prefs.preferredApps || []);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      st.prefs = saveOnboardingPrefs({ preferredApps: [...set] });
      renderStep({ resetScroll: false });
      return;
    }
    const appImp = t.closest("[data-ob-app-import]");
    if (appImp) {
      const id = appImp.dataset.obAppImport;
      overlay.querySelector(`input[data-ob-app-file="${id}"]`)?.click();
      return;
    }
    const evBtn = t.closest("[data-ob-ev]");
    if (evBtn) {
      const id = evBtn.dataset.obEv;
      const set = new Set(st.selectedEvents);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      st.selectedEvents = [...set];
      renderStep({ resetScroll: false });
      return;
    }
    const cycBtn = t.closest("[data-ob-cycle]");
    if (cycBtn) {
      st.cyclePhase = cycBtn.dataset.obCycle;
      renderStep({ resetScroll: false });
      return;
    }
    if (t.closest("[data-ob-finish]")) {
      onSaveContext?.({
        events: st.selectedEvents,
        cyclePhase: st.sex === "male" ? "none" : st.cyclePhase,
        goal: mapCraigGoalsToLens(st.prefs.goals),
        note: st.contextNote.trim().slice(0, 160),
      });
      finishComplete();
      return;
    }
    if (t.closest("[data-ob-finish-skip]")) {
      onSaveContext?.({ goal: mapCraigGoalsToLens(st.prefs.goals) });
      finishComplete();
    }
  }

  function onOverlayInput(e) {
    const el = e.target;
    if (el.id === "ob-name") {
      st.prefs = saveOnboardingPrefs({ displayName: el.value.slice(0, 40) });
    } else if (el.id === "ob-age") {
      st.age = el.value;
    } else if (el.id === "ob-paste-area") {
      st.pasteText = el.value;
    } else if (el.id === "ob-ctx-note") {
      st.contextNote = el.value.slice(0, 160);
    } else if (el.matches("[data-edit-code]")) {
      st.editedValues[el.dataset.editCode] = el.value;
    }
  }

  function onOverlayChange(e) {
    const el = e.target;
    if (el.id === "ob-sex") {
      st.sex = el.value === "male" ? "male" : "female";
      if (st.sex === "male") st.cyclePhase = "none";
    } else if (el.id === "ob-agree-terms") {
      st.prefs = saveOnboardingPrefs({ agreedTerms: el.checked });
      const btn = overlay.querySelector("#ob-consent-continue");
      if (btn) btn.disabled = !el.checked;
    } else if (el.id === "ob-lab-file" && el.files?.[0]) {
      const file = el.files[0];
      el.value = "";
      const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
      if (isPdf) {
        if (file.size > 25_000_000) {
          st.error = "PDF exceeds 25 MB limit. Try exporting just the pathology pages.";
          renderStep({ resetScroll: false });
          return;
        }
        const knowledge = getKnowledge?.();
        if (!knowledge) return;
        st.loadingPdf = true;
        st.error = "";
        st.pasteOpen = false;
        renderStep({ resetScroll: false });
        parseLabPdfFile(file, knowledge)
          .then((res) => {
            st.loadingPdf = false;
            if (res.isLikelyScanned) {
              st.error = "This PDF looks like a scanned image with no selectable text. Export a digital PDF from your lab or My Health Record, or type key values by hand.";
              renderStep({ resetScroll: false });
              return;
            }
            if (!res.detected.length) {
              st.error = res.nonBloodHint || "No blood biomarkers were recognised in that PDF. Try pasting key lines or typing by hand.";
              renderStep({ resetScroll: false });
              return;
            }
            st.error = "";
            st.parseResult = res;
            st.parseSource = "PDF upload";
            st.parseDate = res.drawDate || "";
            st.editedValues = { ...res.values };
            st.showAllRows = false;
            st.step = 5;
            renderStep();
          })
          .catch(() => {
            st.loadingPdf = false;
            st.error = "Could not read that PDF locally. Try exporting a digital PDF or pasting the text.";
            renderStep({ resetScroll: false });
          });
      } else {
        file.text().then((txt) => {
          const src = /\.json$/i.test(file.name) ? "JSON upload" : "CSV upload";
          parseAndReview(txt, src);
        }).catch(() => {
          st.error = "Could not read that file.";
          renderStep({ resetScroll: false });
        });
      }
    } else if (el.matches("input[data-ob-app-file]") && el.files?.length) {
      const id = el.dataset.obAppFile;
      const files = [...el.files];
      el.value = "";
      handleAppFile(id, files);
    }
  }

  // ─── Standalone Other Validated Tests Modal ────────────────────────────────
  function ensureOtherModal() {
    if (otherDlg) return otherDlg;
    otherDlg = document.createElement("dialog");
    otherDlg.className = "other-tests-modal";
    otherDlg.id = "other-tests-modal";
    otherDlg.setAttribute("aria-labelledby", "ot-title");
    otherDlg.innerHTML = `
      <header class="ot-head">
        <h2 id="ot-title">Other validated tests</h2>
        <button type="button" class="ob-back-btn" data-ot-close aria-label="Close">✕</button>
      </header>
      <form id="ot-form" novalidate>
        <div class="ot-body">
          <div class="ot-group">
            <span class="ot-group-title">Blood pressure (mmHg)</span>
            <span class="ot-group-hint">Seated home cuff or clinic reading</span>
            <div class="ot-row-2">
              <input class="ob-input" name="bpSys" type="number" inputmode="numeric" min="70" max="240" placeholder="Systolic (e.g. 118)">
              <input class="ob-input" name="bpDia" type="number" inputmode="numeric" min="40" max="150" placeholder="Diastolic (e.g. 76)">
            </div>
          </div>
          <div class="ot-group">
            <span class="ot-group-title">Cardio fitness — VO₂max (mL/kg/min)</span>
            <span class="ot-group-hint">Feeds Fitness age directly (FRIEND / HUNT norms)</span>
            <div class="ot-row-2">
              <input class="ob-input" name="vo2" type="number" inputmode="decimal" step="0.1" min="10" max="95" placeholder="e.g. 46.5">
              <select class="ob-input" name="vo2Source" aria-label="VO2max source">
                <option value="watch">Watch estimate</option>
                <option value="lab">Lab-tested</option>
              </select>
            </div>
          </div>
          <div class="ot-group">
            <span class="ot-group-title">Strength</span>
            <span class="ot-group-hint">Dominant hand grip (kg) &amp; 5× sit-to-stand (sec)</span>
            <div class="ot-row-2">
              <input class="ob-input" name="gripKg" type="number" inputmode="decimal" step="0.5" min="5" max="120" placeholder="Grip kg (e.g. 44)">
              <input class="ob-input" name="sitToStandSec" type="number" inputmode="decimal" step="0.1" min="2" max="60" placeholder="5× STS sec (e.g. 7.5)">
            </div>
          </div>
          <div class="ot-group">
            <span class="ot-group-title">Body composition</span>
            <span class="ot-group-hint">Waist (cm), DXA body fat (%) &amp; scan date</span>
            <div class="ot-row-2">
              <input class="ob-input" name="waistCm" type="number" inputmode="decimal" step="0.5" min="45" max="200" placeholder="Waist cm (e.g. 82)">
              <input class="ob-input" name="dxaBodyFatPct" type="number" inputmode="decimal" step="0.1" min="3" max="65" placeholder="DXA fat % (e.g. 18.5)">
            </div>
            <input class="ob-input" name="dxaDate" type="date" aria-label="Last DXA scan date">
          </div>
          <p class="ob-err-line" id="ot-error" role="alert" hidden></p>
          <p class="ob-disclaimer" style="text-align:left">Saved locally for this session only. Cleared when you close the tab or tap Lock.</p>
        </div>
        <footer class="ot-foot">
          <button type="button" class="ob-btn-sm" id="ot-clear">Clear</button>
          <div style="display:flex;gap:8px">
            <button type="button" class="ob-btn-sm" data-ot-close>Cancel</button>
            <button type="submit" class="ob-btn-sm is-accent">Save tests</button>
          </div>
        </footer>
      </form>`;
    document.body.append(otherDlg);

    otherDlg.addEventListener("click", (e) => {
      if (e.target.closest("[data-ot-close]") || e.target === otherDlg) otherDlg.close();
    });
    otherDlg.querySelector("#ot-clear").addEventListener("click", () => {
      purgeOtherTests();
      fillOtherForm({});
      otherDlg.close();
      onSaveOtherTests?.({});
    });
    otherDlg.querySelector("#ot-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const res = saveOtherTests(Object.fromEntries(fd.entries()));
      const errEl = otherDlg.querySelector("#ot-error");
      if (!res.ok) {
        errEl.textContent = res.errors[0];
        errEl.hidden = false;
        return;
      }
      errEl.hidden = true;
      otherDlg.close();
      onSaveOtherTests?.(res.data);
    });
    return otherDlg;
  }

  function fillOtherForm(cur) {
    const form = otherDlg?.querySelector("#ot-form");
    if (!form) return;
    for (const k of ["bpSys", "bpDia", "vo2", "gripKg", "sitToStandSec", "waistCm", "dxaBodyFatPct", "dxaDate"]) {
      if (form.elements[k]) form.elements[k].value = cur[k] !== undefined && cur[k] !== null ? String(cur[k]) : "";
    }
    if (form.elements.vo2Source) form.elements.vo2Source.value = cur.vo2Source === "lab" ? "lab" : "watch";
    const errEl = otherDlg.querySelector("#ot-error");
    if (errEl) errEl.hidden = true;
  }

  function openOtherTests() {
    ensureOtherModal();
    fillOtherForm(loadOtherTests());
    if (!otherDlg.open) otherDlg.showModal();
  }

  function open(startStep = 0) {
    const prof = getProfile?.() || {};
    st.sex = prof.sex === "male" ? "male" : "female";
    st.age = prof.age ? String(prof.age) : "";
    st.prefs = loadOnboardingPrefs();
    st.step = Math.max(0, Math.min(7, Number(startStep) || 0));
    st.introSlide = 0;
    st.error = "";
    st.openDoc = null;
    ensureOverlay();
    if (overlay.hidden) {
      restoreFocus = document.activeElement;
      // Limit inertness to the current app, including the simulated phone.
      for (const el of overlay.parentElement.children) {
        if (el === overlay || el.inert || !(el instanceof HTMLElement) || el.matches("script, style, link")) continue;
        inertSiblings.add(el);
        el.inert = true;
      }
    }
    overlay.hidden = false;
    renderStep();
  }

  function close() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    for (const el of inertSiblings) el.inert = false;
    inertSiblings.clear();
    if (restoreFocus?.isConnected) restoreFocus.focus({preventScroll:true});
    restoreFocus = null;
  }

  return {
    open,
    close,
    openOtherTests,
    isOpen: () => Boolean(overlay && !overlay.hidden),
    purge: () => {
      purgeOtherTests();
    },
  };
}
