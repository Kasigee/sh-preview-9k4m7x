/**
 * Genesis Blood Intelligence — Phone Edition controller.
 * Reuses ../../labs/js/blood_engine.js, ../../labs/js/blood_viz.js,
 * and ../labs/data/blood_knowledge.json cleanly on a mobile PWA shell.
 */

import { evaluatePanel, parseLabInputText, convertValue, getReferenceBand } from "../../labs/js/blood_engine.js";
import {
  computeSpectrumGeometry,
  renderSpectrumSVG,
  renderSpectrumScaleHTML,
  renderSpectrumFlagHTML,
  renderSpectrumLegendHTML,
  renderSystemsConstellationSVG,
} from "../../labs/js/blood_viz.js";

const LS_THEME = "thp-v2-theme";
const LS_UNITS = "thp-labs-units";
const SS_USER = "gbi-user-panel";
const SS_PERSONA = "gbi-persona";
const SS_UNLOCKED = "gbi-unlocked-snapshots";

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
const ENCRYPTED_PERSONAL_SNAPSHOTS = {"v":1,"alg":"AES-256-GCM","kdf":"PBKDF2-SHA256","iter":600000,"salt":"y/cFj1IXOihgTZxgAMf/CQ==","iv":"VZ1fQ27ircfVFAYa","ct":"BFnGKXILZaG4TTFpGFWihLfSz/hp8+sOkww/uhsh8UFqCmg80KRDs9qUY3WusV39fwudR8hCiePPc4kwlq44FB4uMhOl1f8nvWg2zyT37m5Fi0DZpZJNt4n1IucpaKWmVGwIH+SIV7ZDk6UCaaHwHi02gvkcZYsonuFzYmP/HttuhhX0XPcxYFO/CoksUSeosIW/7YLllmCNDHAetcvKSbZPIcZcE6JGL6eXhkdUwyxe78mbI11bwB6M7evzfeXsNwODmdCvBJpdP729kjzsEAXwjKDjhyyLgLc1BTqJaR+9yIJKWkEIhtV4SrNafIjd7qgwF/L0OfEQ8/BDmPzh8Ms1R7cUTKrPsEyirP8ga+s7PDkajGgxOz0iTr6kdI2/g6wX8qEKwwRRpRCzPaiXNcahcq2PAkIuOSqwdDP3yG1eqJekdBHLCk4vdQoyuV0mrvQ1Y3S+wpSRxYP6qtwTObkHS71DVGISZ5cQY9uJalaZbKg7cvaP4uKtZ6MUJHcIqSzGoJUq9TzvGgT113xYyIHgsNBwhxsrflSIa/9GPD0FWAA3/uFkbkkmO4HwtnRJKseg+5lAg7vnHzmAF08lWIInDfKDJByPFpB+xGOOlFwkbFizJ3djckqvCoxdI1dGiESx8kEUvojlJBN78rWHuFACyaZCd8/4sjDcOMX3XGt6RyMTZMKp5DT3NQTEZCCfXDkYE7mfvUbwDdXKFr1tVR+DXVlJZv1TzjrchYc73KN+4fuiPnvPku6kHkO3IMMnKmqnLCoMr8Jvasr440O+VWFUo5XLgtmjhgGGkoOeOOAThFOmwNQE5m5eBGICr1bPV9BAZF6uCCFx9KP/0dCYsCp1Vly40F1VMNbUIgkN9Oni7Ah+MkIsFs8Xpyl8L/M7AWFv1rSDdSpiHKZsS6eB4Z7mEOAO9sIb3Kt9pXSfP11EEnXM2VxrHMpHvG4pcpGLmNBSGAB1eVzKW+89V2/PH4WzMgXX0hEgvsL556TbquPbT3FdnfsvgBdNlpmhv1iiSu85GVn1ATaZOEl0MX+YYDmjeOLF6jdnQKKzZrcL7jPFojPQnCWKFho33PkEE7KhMwTOQo6P/QLab101I/EBGO/e2H8RD4mbGMjKyYr6F/JNWgPmghc6n8XR8Zw="};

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

const SOURCE_INFO = {
  REACTOME: "Reactome",
  OPEN_TARGETS: "Open Targets",
  CHEMBL: "ChEMBL",
  UNIPROT_SWISSPROT: "UniProt",
  RCSB_PDB: "RCSB PDB",
  NIH_HRA_ASCTB: "NIH HRA ASCT+B",
  NIH_HRA_3D: "NIH HRA 3D",
  HUMAN_PROTEIN_ATLAS: "Human Protein Atlas",
  BODYPARTS3D_DBCLS: "BodyParts3D",
  HUMAN_PHYSIOLOGY_V1: "Genesis physiology base",
  CLINICAL_REFERENCE_GUIDANCE: "Clinical reference guidance",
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
  [/\bfavorabl/g, "favourabl"], [/\bcolor/g, "colour"], [/\bliter\b/g, "litre"],
  [/\bug\/(d?L)\b/g, "µg/$1"], [/\bumol\/L\b/g, "µmol/L"], [/mL\/min\/1\.73m2\b/g, "mL/min/1.73m²"],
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
const sentenceList = (items) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const sexLabel = (sex) => (sex === "female" ? "Female" : sex === "male" ? "Male" : "Sex not set");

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

const state = {
  knowledge: null,
  byCode: {},
  units: "si",
  personaId: null,
  userSnapshotId: null,
  userPanel: null,
  report: null,
  evalByCode: {},
  searchText: new Map(),
  pane: "summary",
  filter: "all",
  system: "all",
  search: "",
  sheet: { open: false, code: null, tab: "overview" },
  input: { tab: "upload", upload: null, paste: null, manualCanon: {}, sex: "female", age: "" },
};

// ─── Web Crypto Lock/Unlock ────────────────────────────────────────────────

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
  if (!parsed?.latest?.values || !parsed?.aug05?.values) throw new Error("Invalid decrypted data.");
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
    if (parsed?.latest?.values && parsed?.aug05?.values) PERSONAL_SNAPSHOTS = parsed;
  } catch (_) {}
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
  if ($("#mob-manual-fields")?.children.length) refreshManualUnits();
}

function restoreUserPanel() {
  restoreUnlockedSnapshots();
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
  } catch (_) {}
  if (PERSONAL_SNAPSHOTS?.latest) loadUserSnapshot("latest");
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

function lockPersonalPanel() {
  if (!ENCRYPTED_PERSONAL_SNAPSHOTS) return;
  PERSONAL_SNAPSHOTS = null;
  state.userPanel = null;
  state.userSnapshotId = null;
  state.input.manualCanon = {};
  if ($("#mob-manual-fields")?.children.length) refreshManualUnits();
  store("session", SS_UNLOCKED, null);
  store("session", SS_USER, null);
  buildPersonaChips();
  selectPersona(state.knowledge?.sample_personas?.[0]?.id || "ENDURANCE_ATHLETE");
}

// ─── Theme, Units & Panels ─────────────────────────────────────────────────

function toggleTheme() {
  const cur = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  store("local", LS_THEME, next);
}

function syncUnitUI() {
  document.documentElement.dataset.units = state.units;
  $("#mob-unit-toggle").textContent = state.units.toUpperCase();
}

function setUnits(u) {
  const next = u === "us" ? "us" : "si";
  if (next === state.units) return;
  state.units = next;
  store("local", LS_UNITS, next);
  syncUnitUI();
  if (state.knowledge) {
    render();
    refreshManualUnits();
    if (state.input.paste) renderPreview(state.input.paste.parse);
  }
}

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

function selectPersona(id) {
  if (id === "user" && !state.userPanel) {
    if (hasEncryptedLocked()) openUnlock();
    else setPane("add");
    return;
  }
  if (id !== "user" && !personaById(id)) return;
  state.personaId = id;
  store("session", SS_PERSONA, id);
  render();
}

function setPane(name) {
  if (!PANE_TITLES[name]) return;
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
  $("#screen").scrollTop = 0;
}

// ─── Render Views ──────────────────────────────────────────────────────────

function buildPersonaChips() {
  const host = $("#mob-persona-switch");
  const personas = state.knowledge.sample_personas || [];
  const chips = personas.map((p) => {
    const label = PERSONA_LABELS[p.id] || p.id;
    return `<button type="button" class="chip" data-persona="${esc(p.id)}" aria-pressed="false">${esc(label)}</button>`;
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

function markerChip(code) {
  const m = state.evalByCode[code];
  if (!m) {
    const meta = state.byCode[code];
    return meta ? `<span class="marker-chip">${esc(au(meta.short_name || meta.name))}</span>` : "";
  }
  return `<button type="button" class="marker-chip" data-marker="${esc(m.code)}" data-status="${sevOf(m)}">${esc(au(m.short_name || m.name))} <b>${esc(m.displayFormatted)}</b></button>`;
}

function renderHeaderAndBar(panel) {
  for (const c of $$("#mob-persona-switch .chip")) {
    c.setAttribute("aria-pressed", String(c.dataset.persona === state.personaId));
    if (c.dataset.persona === "user") {
      if (state.userPanel) c.dataset.loaded = "true";
      else c.removeAttribute("data-loaded");
    }
  }
  const snapBar = $("#mob-snapshot-bar");
  const showSnap = panel.id === "user" && !!(state.userSnapshotId && PERSONAL_SNAPSHOTS?.[state.userSnapshotId]);
  snapBar.hidden = !showSnap;
  if (showSnap) {
    for (const b of $$("#mob-snapshot-switch button[data-snapshot]")) {
      b.setAttribute("aria-pressed", String(b.dataset.snapshot === state.userSnapshotId));
    }
    $("#mob-snapshot-context").textContent = panel.context;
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
  $("#mob-headline").textContent = generateHeadline();
  const tallies = [];
  if (sc.optimal) tallies.push(["optimal", sc.optimal, "optimal"]);
  if (sc.watch) tallies.push(["watch", sc.watch, "watch"]);
  if (sc.attention) tallies.push(["attention", sc.attention, "attention"]);
  if (sc.critical) tallies.push(["critical", sc.critical, "critical"]);
  $("#mob-tallies").innerHTML = tallies.map(([s, n, l]) => `<span class="tally" data-status="${s}"><b>${n}</b> ${l}</span>`).join("");

  const alerts = state.report.criticalAlerts || [];
  const critBanner = $("#mob-critical");
  if (!alerts.length) {
    critBanner.hidden = true;
  } else {
    critBanner.hidden = false;
    $("#mob-critical-title").textContent = alerts.length === 1 ? "One result needs prompt review" : `${alerts.length} results need prompt review`;
    $("#mob-critical-body").textContent = "Contact your doctor or urgent care today. If unwell, call 000.";
    $("#mob-critical-links").innerHTML = alerts.map((a) => markerChip(a.code)).join("");
  }

  const flagged = [...state.report.evaluatedMarkers]
    .filter((m) => REVIEW.has(sevOf(m)))
    .sort((a, b) => SEV_RANK[sevOf(b)] - SEV_RANK[sevOf(a)]);
  const revSec = $("#mob-review-section");
  if (!flagged.length) {
    revSec.hidden = true;
  } else {
    revSec.hidden = false;
    $("#mob-review-meta").textContent = `${flagged.length} to inspect`;
    $("#mob-review-list").innerHTML = flagged
      .map((m) => {
        const sev = sevOf(m);
        const unit = prettyUnit(m.displayUnit);
        return (
          `<button type="button" class="review-card" data-marker="${esc(m.code)}" data-status="${sev}">` +
          `<div class="review-top"><span class="review-name">${esc(au(m.short_name || m.name))}</span>` +
          `<span class="review-val">${esc(m.displayFormatted)}<small>${esc(unit)}</small></span></div>` +
          `<div class="review-sub"><span>${esc(DIRECTION[m.status] || PILL[sev])}</span><span class="status-pill" data-status="${sev}">${PILL[sev]}</span></div>` +
          `<span aria-hidden="true">${renderSpectrumSVG(m.displayBand, m.displayValue, { status: m.status })}</span>` +
          `</button>`
        );
      })
      .join("");
  }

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
        return (
          `<article class="pattern-card" data-status="${sev}">` +
          `<div class="pattern-meta"><span>${codes.length} ${plural(codes.length, "marker")}</span><span class="status-pill" data-status="${sev}">${PILL[sev]}</span></div>` +
          `<h4 class="pattern-title">${esc(title)}</h4>` +
          `<p class="pattern-summary">${esc(au(p.summary))}</p>` +
          `<div class="marker-links">${codes.map(markerChip).join("")}</div>` +
          `<details class="pattern-mechanism disclosure"><summary>How these connect</summary><div class="mechanism-body">` +
          (p.mechanism ? `<p>${esc(au(p.mechanism))}</p>` : "") +
          (p.clinicianAction ? `<p><strong>Discuss with GP:</strong> ${esc(au(p.clinicianAction))}</p>` : "") +
          `</div></details></article>`
        );
      })
      .join("");
  }

  const byId = Object.fromEntries((state.report.derivedIndices || []).map((d) => [d.id, d]));
  const us = state.units === "us";
  const cells = [
    ["HOMA-IR", byId.HOMA_IR, (d) => fmt(d.value, 2), "", "Insulin sensitivity"],
    ["TyG index", byId.TYG_INDEX, (d) => fmt(d.value, 2), "", "Triglyceride-glucose"],
    ["TG / HDL", byId.TG_HDL_RATIO, (d) => (us || !isNum(d.molarValue) ? fmt(d.value, 2) : fmt(d.molarValue, 2)), us ? "" : "molar", "Particle balance"],
    ["AST / ALT", byId.AST_ALT_RATIO, (d) => fmt(d.value, 2), "", "Liver/muscle ratio"],
    ["CKD-EPI eGFR", byId.CKD_EPI_2021_EGFR, (d) => fmt(d.value, 0), "mL/min", "Filtration estimate"],
  ];
  $("#mob-indices-grid").innerHTML = cells
    .map(([name, idx, valFn, unit, desc]) => {
      if (!idx) {
        return `<div class="index-cell" data-status="unknown"><dt class="index-name">${esc(name)}</dt><dd class="index-value">–</dd><dd class="index-note">Not enough inputs</dd></div>`;
      }
      const sev = SEV_RANK[idx.severity] !== undefined ? idx.severity : "unknown";
      return (
        `<div class="index-cell" data-status="${sev}">` +
        `<dt class="index-name"><span class="status-dot" data-status="${sev}"></span>${esc(name)}</dt>` +
        `<dd class="index-value">${esc(valFn(idx))}${unit ? `<small>${esc(unit)}</small>` : ""}</dd>` +
        `<dd class="index-note">${esc(desc)} · ${esc(PILL[sev])}</dd></div>`
      );
    })
    .join("");
}

function renderSystemsPane() {
  const balances = SYSTEM_ORDER.map((id) => state.report.systemBalances.find((b) => b.id === id)).filter(Boolean);
  if (state.system !== "all") {
    const b = balances.find((x) => x.id === state.system);
    if (!b || !b.evaluatedCount) state.system = "all";
  }
  $("#mob-systems-strip").innerHTML = renderSystemsConstellationSVG(balances, { names: SYSTEM_NAMES, active: state.system });
}

function renderMarkersPane() {
  const ms = state.report.evaluatedMarkers;
  state.searchText = new Map();
  for (const m of ms) {
    const meta = state.byCode[m.code] || {};
    state.searchText.set(m.code, [m.name, au(m.name), m.short_name, m.plain_subtitle, ...(meta.aliases || []), SYSTEM_NAMES[m.system_group_id]].filter(Boolean).join(" | ").toLowerCase());
  }
  const groups = SYSTEM_ORDER.map((id) => [id, ms.filter((m) => m.system_group_id === id)]).filter(([, l]) => l.length);
  $("#mob-marker-groups").innerHTML = groups
    .map(([id, list]) => {
      const review = list.filter((m) => REVIEW.has(sevOf(m))).length;
      const rows = list
        .map((m) => {
          const sev = sevOf(m);
          const unit = prettyUnit(m.displayUnit);
          return (
            `<li><button type="button" class="marker-row" data-marker="${esc(m.code)}" data-status="${sev}" data-system="${esc(m.system_group_id)}">` +
            `<span class="marker-row-top"><span class="marker-name">${esc(au(m.name))}</span>` +
            `<span class="marker-reading">${esc(m.displayFormatted)}<small>${esc(unit)}</small></span></span>` +
            `<span class="marker-row-bot"><span aria-hidden="true" style="flex:1">${renderSpectrumSVG(m.displayBand, m.displayValue, { status: m.status })}</span>` +
            `<span class="status-pill" data-status="${sev}">${PILL[sev]}</span></span>` +
            `</button></li>`
          );
        })
        .join("");
      return (
        `<section class="system-group" data-system="${esc(id)}">` +
        `<header class="group-head"><h3>${esc(SYSTEM_NAMES[id])}</h3><span class="group-meta">${list.length} · ${review ? `${review} review` : "all balanced"}</span></header>` +
        `<ul class="marker-list">${rows}</ul></section>`
      );
    })
    .join("");
  applyFilters();
}

function applyFilters() {
  const q = state.search.trim().toLowerCase();
  let shown = 0;
  for (const row of $$("#mob-marker-groups .marker-row")) {
    const m = state.evalByCode[row.dataset.marker];
    const sev = sevOf(m);
    const okF = state.filter === "all" || (state.filter === "attention" ? REVIEW.has(sev) : sev === "optimal");
    const okS = state.system === "all" || row.dataset.system === state.system;
    const okQ = !q || (state.searchText.get(row.dataset.marker) || "").includes(q);
    const vis = okF && okS && okQ;
    row.parentElement.hidden = !vis;
    if (vis) shown++;
  }
  for (const grp of $$("#mob-marker-groups .system-group")) {
    grp.hidden = $$("li", grp).every((li) => li.hidden);
  }
  $("#mob-marker-empty").hidden = shown > 0;
  for (const b of $$("#mob-filter button[data-filter]")) b.setAttribute("aria-pressed", String(b.dataset.filter === state.filter));
  const sysBtn = $("#mob-sys-clear");
  if (state.system === "all") sysBtn.hidden = true;
  else {
    sysBtn.hidden = false;
    sysBtn.textContent = `${SYSTEM_NAMES[state.system] || state.system} ×`;
  }
}

function refText(m) {
  const b = m.displayBand || {};
  const d = m.displayDecimals ?? 1;
  if (isNum(b.lab_min) && isNum(b.lab_max)) return `${fmt(b.lab_min, d)}–${fmt(b.lab_max, d)}`;
  if (isNum(b.lab_max)) return `< ${fmt(b.lab_max, d)}`;
  if (isNum(b.lab_min)) return `> ${fmt(b.lab_min, d)}`;
  return "–";
}

function briefModel() {
  const r = state.report;
  const p = r.profile || {};
  const sc = r.summaryCounts;
  const flagged = [...r.evaluatedMarkers].filter((m) => REVIEW.has(sevOf(m))).sort((a, b) => SEV_RANK[sevOf(b)] - SEV_RANK[sevOf(a)]);
  const date = new Date().toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });
  const meta = `${date} · ${sexLabel(p.sex)}${isNum(p.age) ? `, ${p.age} y` : ""} · ${state.units.toUpperCase()} units`;
  const summary = `${sc.total} markers evaluated: ${sc.optimal} optimal, ${sc.watch} worth watching, ${sc.attention} flagged for review, ${sc.critical} urgent.`;
  const qs = [];
  const seen = new Set();
  for (const m of flagged) {
    for (const q of m.clinician_questions || []) {
      if (!seen.has(q) && qs.length < 5) {
        seen.add(q);
        qs.push(au(q));
      }
    }
  }
  if (!qs.length) qs.push(...DEFAULT_QUESTIONS);
  const disclaimer = `${au(state.knowledge.disclaimer || "")} Prepared locally with Genesis Blood Intelligence Phone App.`;
  return { meta, summary, flagged, indices: r.derivedIndices || [], questions: qs, disclaimer };
}

function renderBriefPane() {
  const b = briefModel();
  const rows = b.flagged
    .map(
      (m) =>
        `<tr><td>${esc(au(m.short_name || m.name))}</td><td class="num">${esc(m.displayFormatted)} ${esc(prettyUnit(m.displayUnit))}</td>` +
        `<td class="num">${esc(refText(m))}</td><td><span class="status-pill" data-status="${sevOf(m)}">${PILL[sevOf(m)]}</span></td></tr>`
    )
    .join("");
  const idxRows = b.indices
    .map((i) => `<tr><td>${esc(i.short_name || i.name)}</td><td class="num">${esc(fmt(i.value, i.decimals ?? 2))}</td><td><span class="status-pill" data-status="${i.severity}">${PILL[i.severity] || i.status}</span></td></tr>`)
    .join("");
  $("#mob-brief-sheet").innerHTML =
    `<header><h2 class="brief-title">Doctor visit brief</h2><p class="brief-meta">${esc(b.meta)}</p></header>` +
    `<div class="brief-section"><h3>Summary</h3><p class="prose">${esc(b.summary)}</p></div>` +
    `<div class="brief-section"><h3>Flagged markers</h3>${b.flagged.length ? `<table class="brief-table"><thead><tr><th>Marker</th><th>Result</th><th>Ref</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="prose">All measured markers sit in optimal ranges.</p>`}</div>` +
    (idxRows ? `<div class="brief-section"><h3>Derived indices</h3><table class="brief-table"><thead><tr><th>Index</th><th>Value</th><th>Status</th></tr></thead><tbody>${idxRows}</tbody></table></div>` : "") +
    `<div class="brief-section"><h3>Questions to discuss</h3><ol class="brief-questions">${b.questions.map((q) => `<li>${esc(q)}</li>`).join("")}</ol></div>` +
    `<footer class="brief-disclaimer">${esc(b.disclaimer)}</footer>`;
}

function render() {
  const panel = currentPanel();
  state.report = evaluatePanel(panel.values, panel.profile, state.knowledge, state.units);
  state.evalByCode = Object.fromEntries(state.report.evaluatedMarkers.map((m) => [m.code, m]));
  renderHeaderAndBar(panel);
  renderSummary();
  renderSystemsPane();
  renderMarkersPane();
  renderBriefPane();
  if (state.sheet.open && state.evalByCode[state.sheet.code]) fillSheet();
}

// ─── Bottom Sheet Dossier ──────────────────────────────────────────────────

function fillSheet() {
  const m = state.evalByCode[state.sheet.code];
  const meta = state.byCode[state.sheet.code];
  if (!m || !meta) return;
  const sev = sevOf(m);
  $("#marker-sheet").dataset.status = sev;
  $("#sheet-system").textContent = SYSTEM_NAMES[m.system_group_id] || "";
  $("#sheet-title").textContent = au(m.name);
  $("#sheet-sub").textContent = au(m.plain_subtitle || "");
  $("#sheet-value").textContent = m.displayFormatted;
  $("#sheet-unit").textContent = prettyUnit(m.displayUnit);
  const pill = $("#sheet-status");
  pill.dataset.status = sev;
  pill.textContent = PILL[sev];

  const siVal = fmt(m.canonicalValue, meta.si.decimals);
  const usVal = fmt(convertValue(m.code, m.canonicalValue, "si", "us", meta), meta.us.decimals);
  $("#sheet-equiv").innerHTML = `<span data-units="si"><i>SI</i>${esc(siVal)} ${esc(prettyUnit(meta.si.unit))}</span><span data-units="us"><i>US</i>${esc(usVal)} ${esc(prettyUnit(meta.us.unit))}</span>`;

  const geom = computeSpectrumGeometry(m.displayBand, m.displayValue, { status: m.status });
  const dec = m.displayDecimals ?? 1;
  $("#sheet-spectrum").innerHTML =
    renderSpectrumFlagHTML(geom, m.displayFormatted) +
    renderSpectrumSVG(m.displayBand, m.displayValue, { size: "lg", status: m.status, geometry: geom }) +
    renderSpectrumScaleHTML(geom, (v) => fmtTrim(v, dec)) +
    renderSpectrumLegendHTML(geom);

  const bio = meta.mined_biology || {};
  const interp = m.interpretation || {};
  const tab = state.sheet.tab;
  for (const b of $$("#sheet-tabs [data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));

  let html = "";
  if (tab === "overview") {
    const reading = [interp.headline ? `${au(interp.headline).replace(/[.\s]+$/, "")}.` : "", au(interp.meaning || "")].filter(Boolean).join(" ");
    html += `<div class="dossier-block"><p class="interpretation">${esc(reading)}</p></div>`;
    if (meta.what_it_measures) html += `<div class="dossier-block"><h3 class="block-title">What it measures</h3><p class="prose">${esc(au(meta.what_it_measures))}</p></div>`;
    if (interp.possible_factors?.length) {
      html += `<div class="dossier-block"><h3 class="block-title">${m.status === "optimal" ? "Supporting factors" : "What this may mean"}</h3><ul class="plain-list">${interp.possible_factors.map((f) => `<li>${esc(au(f))}</li>`).join("")}</ul></div>`;
    }
    if (m.pre_analytical_factors?.length) {
      html += `<div class="dossier-block"><div class="worry-card"><h3 class="block-title">Ordinary reasons results shift</h3><ul class="factor-list">${m.pre_analytical_factors.map((f) => `<li>${esc(au(f))}</li>`).join("")}</ul></div></div>`;
    }
  } else if (tab === "biology") {
    html += `<div class="dossier-block"><dl class="kv">${meta.uberon_id ? `<dt>UBERON</dt><dd>${esc(meta.uberon_id)}</dd>` : ""}${bio.gene_symbol ? `<dt>Gene</dt><dd>${esc(bio.gene_symbol)}</dd>` : ""}${bio.uniprot_id ? `<dt>UniProt</dt><dd>${esc(bio.uniprot_id)}</dd>` : ""}</dl>${bio.protein_summary ? `<p class="prose" style="margin-top:8px">${esc(au(bio.protein_summary))}</p>` : ""}</div>`;
    if (bio.reactome_pathways?.length) {
      html += `<div class="dossier-block"><h3 class="block-title">Reactome pathways</h3><ul class="plain-list">${bio.reactome_pathways.slice(0, 5).map((p) => `<li>${esc(p.name)} (${esc(p.st_id)})</li>`).join("")}</ul></div>`;
    }
    if (bio.open_targets_diseases?.length) {
      html += `<div class="dossier-block"><h3 class="block-title">Open Targets links</h3><ul class="plain-list">${bio.open_targets_diseases.slice(0, 4).map((d) => `<li>${esc(capFirst(au(d.name)))}</li>`).join("")}</ul></div>`;
    }
    const cas = (bio.dysfunction_cascades || [])[0];
    if (cas) {
      html += `<div class="dossier-block"><div class="cascade-card"><h3 class="block-title">${esc(au(cas.name || "Dysfunction cascade"))}</h3><ol class="cascade">${[cas.molecular_trigger, cas.cellular_dysfunction, cas.organ_hemodynamic_defect].filter(Boolean).map((s) => `<li>${esc(au(s))}</li>`).join("")}</ol></div></div>`;
    }
  } else if (tab === "clinician") {
    if (m.clinician_questions?.length) {
      html += `<div class="dossier-block"><h3 class="block-title">Questions for your GP</h3><ol class="question-list">${m.clinician_questions.map((q) => `<li>${esc(au(q))}</li>`).join("")}</ol></div>`;
    }
    const paired = (m.paired_followup_tests || []).filter((c) => state.byCode[c] && c !== m.code);
    if (paired.length) {
      html += `<div class="dossier-block"><h3 class="block-title">Paired follow-up labs</h3><div class="marker-links">${paired.map(markerChip).join("")}</div></div>`;
    }
    if (m.lifestyle_levers?.length) {
      html += `<div class="dossier-block"><h3 class="block-title">Modifiable levers</h3><ul class="plain-list">${m.lifestyle_levers.map((l) => `<li>${esc(au(l))}</li>`).join("")}</ul></div>`;
    }
  } else {
    const badges = (state.knowledge.provenance_sources || []).map((s) => `<span class="source-badge">${esc(SOURCE_INFO[s.source_id] || s.name)}</span>`).join("");
    html += `<div class="dossier-block"><h3 class="block-title">Data sources</h3><div class="provenance">${badges}</div></div>`;
    html += `<div class="dossier-block"><p class="prose">${esc(au(state.knowledge.disclaimer || ""))}</p></div>`;
  }
  $("#sheet-panel").innerHTML = html;

  const visibleCodes = $$("#mob-marker-groups .marker-row").filter((r) => !r.parentElement.hidden).map((r) => r.dataset.marker);
  const idx = visibleCodes.indexOf(m.code);
  $("#sheet-pos").textContent = idx >= 0 ? `${idx + 1} of ${visibleCodes.length}` : "";
  $("#sheet-prev").disabled = idx <= 0;
  $("#sheet-next").disabled = idx < 0 || idx >= visibleCodes.length - 1;
}

function openSheet(code) {
  if (!state.evalByCode[code]) return;
  state.sheet.code = code;
  state.sheet.open = true;
  fillSheet();
  $("#sheet-scroll").scrollTop = 0;
  const s = $("#marker-sheet");
  s.classList.add("is-open");
  $("#sheet-backdrop").classList.add("is-open");
  s.removeAttribute("inert");
  s.setAttribute("aria-hidden", "false");
}

function closeSheet() {
  if (!state.sheet.open) return;
  state.sheet.open = false;
  const s = $("#marker-sheet");
  s.classList.remove("is-open");
  $("#sheet-backdrop").classList.remove("is-open");
  s.setAttribute("inert", "");
  s.setAttribute("aria-hidden", "true");
}

// ─── Input Controls ────────────────────────────────────────────────────────

function setStatus(el, txt, kind) {
  el.textContent = txt || "";
  if (kind) el.dataset.state = kind;
  else el.removeAttribute("data-state");
}

function setSex(sex) {
  state.input.sex = sex === "male" ? "male" : "female";
  for (const b of $$("#mob-profile-sex [role='radio']")) b.setAttribute("aria-checked", String(b.dataset.sex === state.input.sex));
}

function buildManualFields() {
  const groups = SYSTEM_ORDER.map((id) => [id, state.knowledge.biomarkers.filter((b) => b.system_group_id === id)]).filter(([, list]) => list.length);
  $("#mob-manual-fields").innerHTML = groups
    .map(
      ([id, list]) =>
        `<fieldset class="manual-group"><legend>${esc(SYSTEM_NAMES[id])}</legend>` +
        list
          .map(
            (meta) =>
              `<label class="manual-field"><span>${esc(au(meta.short_name || meta.name))}</span>` +
              `<input type="number" inputmode="decimal" step="any" min="0" data-marker="${esc(meta.code)}">` +
              `<span class="manual-unit">${esc(prettyUnit(meta[state.units].unit))}</span></label>`
          )
          .join("") +
        `</fieldset>`
    )
    .join("");
  setSex(state.input.sex);
  $("#mob-profile-age").value = state.input.age;
  refreshManualUnits();
}

function refreshManualUnits() {
  for (const input of $$("#mob-manual-fields input[data-marker]")) {
    const code = input.dataset.marker;
    const meta = state.byCode[code];
    input.parentElement.querySelector(".manual-unit").textContent = prettyUnit(meta[state.units].unit);
    const canon = state.input.manualCanon[code];
    input.value = isNum(canon) ? fmtTrim(convertValue(code, canon, "si", state.units, meta), meta[state.units].decimals + 1) : "";
  }
}

function activeInputValues() {
  if (state.input.tab === "upload") return state.input.upload?.parse?.values || {};
  if (state.input.tab === "paste") return state.input.paste?.parse?.values || {};
  return state.input.manualCanon;
}

function updateApplyState() {
  const n = Object.keys(activeInputValues()).length;
  $("#mob-apply-labs").disabled = n === 0;
  setStatus($("#mob-input-status"), n ? `${n} ${plural(n, "marker")} ready` : "", n ? "ok" : null);
}

function renderPreview(parse) {
  const list = $("#mob-preview-list");
  const det = parse?.detected || [];
  list.innerHTML = det
    .map((d) => {
      const meta = state.byCode[d.code];
      const u = meta[state.units].unit;
      const v = convertValue(d.code, d.canonicalValue, "si", state.units, meta);
      return `<li><span>${esc(au(meta.name))}</span><strong class="mono">${esc(fmt(v, meta[state.units].decimals))} ${esc(prettyUnit(u))}</strong></li>`;
    })
    .join("");
  $("#mob-parse-count").textContent = String(det.length);
  $("#mob-preview-empty").hidden = det.length > 0;
}

function wire() {
  try {
    const u = new URL("./", location.href);
    if (hasEncryptedLocked()) u.searchParams.set("unlock", "1");
    $("#phone-share-url").textContent = u.toString();
  } catch (_) {}

  $("#copy-phone-url")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText($("#phone-share-url").textContent);
      btn.textContent = "Copied!";
    } catch (_) {
      btn.textContent = "Copy failed";
    }
    setTimeout(() => (btn.textContent = "Copy link"), 1800);
  });

  $("#mob-theme-toggle").addEventListener("click", toggleTheme);
  $("#notes-theme-btn")?.addEventListener("click", toggleTheme);
  $("#mob-unit-toggle").addEventListener("click", () => setUnits(state.units === "si" ? "us" : "si"));
  $("#notes-unit-btn")?.addEventListener("click", () => setUnits(state.units === "si" ? "us" : "si"));
  $("#mob-lock-btn").addEventListener("click", lockPersonalPanel);

  $("#mob-tabbar").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-pane]");
    if (b) setPane(b.dataset.pane);
  });

  $("#mob-persona-switch").addEventListener("click", (e) => {
    const c = e.target.closest(".chip[data-persona]");
    if (c) selectPersona(c.dataset.persona);
  });

  $("#mob-snapshot-switch").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-snapshot]");
    if (!b || !PERSONAL_SNAPSHOTS?.[b.dataset.snapshot]) return;
    loadUserSnapshot(b.dataset.snapshot);
    store("session", SS_USER, JSON.stringify(state.userPanel));
    selectPersona("user");
  });

  $("#mob-systems-strip").addEventListener("click", (e) => {
    const p = e.target.closest(".system-pill[data-system]");
    if (!p || p.disabled) return;
    state.system = p.dataset.system === "all" ? "all" : p.dataset.system;
    applyFilters();
    setPane("markers");
  });

  $("#mob-sys-clear").addEventListener("click", () => {
    state.system = "all";
    applyFilters();
  });

  $("#mob-filter").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-filter]");
    if (b) {
      state.filter = b.dataset.filter;
      applyFilters();
    }
  });

  $("#mob-search").addEventListener("input", (e) => {
    state.search = e.target.value;
    applyFilters();
  });

  document.addEventListener("click", (e) => {
    const trig = e.target.closest("[data-marker]");
    if (trig && state.evalByCode[trig.dataset.marker]) openSheet(trig.dataset.marker);
  });

  $("#sheet-close").addEventListener("click", closeSheet);
  $("#sheet-backdrop").addEventListener("click", closeSheet);
  $("#sheet-prev").addEventListener("click", () => {
    const codes = $$("#mob-marker-groups .marker-row").filter((r) => !r.parentElement.hidden).map((r) => r.dataset.marker);
    const i = codes.indexOf(state.sheet.code);
    if (i > 0) openSheet(codes[i - 1]);
  });
  $("#sheet-next").addEventListener("click", () => {
    const codes = $$("#mob-marker-groups .marker-row").filter((r) => !r.parentElement.hidden).map((r) => r.dataset.marker);
    const i = codes.indexOf(state.sheet.code);
    if (i >= 0 && i < codes.length - 1) openSheet(codes[i + 1]);
  });
  $("#sheet-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]");
    if (b) {
      state.sheet.tab = b.dataset.tab;
      fillSheet();
    }
  });

  // Input tabs
  $("#mob-input-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]");
    if (!b) return;
    state.input.tab = b.dataset.tab;
    for (const t of $$("#mob-input-tabs button[data-tab]")) t.setAttribute("aria-selected", String(t === b));
    for (const p of $$("#pane-add .input-panel")) p.hidden = p.dataset.panel !== state.input.tab;
    updateApplyState();
  });

  $("#mob-file-input").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const parse = parseLabInputText(await file.text(), state.knowledge);
    state.input.upload = { parse, name: file.name };
    setStatus($("#mob-upload-status"), `${file.name} · ${parse.detected.length} markers read`, parse.detected.length ? "ok" : "error");
    Object.assign(state.input.manualCanon, parse.values);
    refreshManualUnits();
    updateApplyState();
  });

  $("#mob-load-sample-csv").addEventListener("click", async () => {
    const res = await fetch("../assets/samples/blood_panel_sample.csv", { cache: "no-store" });
    const parse = parseLabInputText(await res.text(), state.knowledge);
    state.input.upload = { parse, name: "blood_panel_sample.csv" };
    setStatus($("#mob-upload-status"), `Sample loaded · ${parse.detected.length} markers`, "ok");
    Object.assign(state.input.manualCanon, parse.values);
    refreshManualUnits();
    updateApplyState();
  });

  const handlePaste = () => {
    const txt = $("#mob-paste-text").value;
    if (!txt.trim()) {
      state.input.paste = null;
      renderPreview(null);
      setStatus($("#mob-paste-status"), "", null);
      return updateApplyState();
    }
    const parse = parseLabInputText(txt, state.knowledge);
    state.input.paste = { parse };
    renderPreview(parse);
    setStatus($("#mob-paste-status"), `${parse.detected.length} markers recognised`, parse.detected.length ? "ok" : "error");
    Object.assign(state.input.manualCanon, parse.values);
    refreshManualUnits();
    updateApplyState();
  };
  $("#mob-paste-text").addEventListener("input", handlePaste);
  $("#mob-load-au-example").addEventListener("click", () => {
    $("#mob-paste-text").value = AU_EXAMPLE;
    handlePaste();
  });

  $("#mob-profile-sex").addEventListener("click", (e) => {
    const b = e.target.closest("[role='radio']");
    if (b) setSex(b.dataset.sex);
  });
  $("#mob-profile-age").addEventListener("input", (e) => (state.input.age = e.target.value));
  $("#mob-manual-fields").addEventListener("input", (e) => {
    const inp = e.target.closest("input[data-marker]");
    if (!inp) return;
    const code = inp.dataset.marker;
    const raw = inp.value.trim();
    if (raw === "" || !Number.isFinite(Number(raw)) || Number(raw) < 0) delete state.input.manualCanon[code];
    else state.input.manualCanon[code] = convertValue(code, Number(raw), state.units, "si", state.byCode[code]);
    updateApplyState();
  });

  $("#mob-apply-labs").addEventListener("click", () => {
    const vals = activeInputValues();
    if (!Object.keys(vals).length) return;
    const age = String(state.input.age || "").trim();
    state.userSnapshotId = null;
    state.userPanel = { values: { ...vals }, profile: { sex: state.input.sex, age: age ? Number(age) : null, context: "" } };
    store("session", SS_USER, JSON.stringify(state.userPanel));
    buildPersonaChips();
    selectPersona("user");
    setPane("summary");
  });

  $("#mob-copy-brief").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const b = briefModel();
    const lines = ["Doctor visit brief", b.meta, "", b.summary, "", ...b.flagged.map((m) => `- ${au(m.name)}: ${m.displayFormatted} ${prettyUnit(m.displayUnit)}`), "", ...b.questions, "", b.disclaimer];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      btn.textContent = "Copied!";
    } catch (_) {
      btn.textContent = "Copy failed";
    }
    setTimeout(() => (btn.textContent = "Copy text"), 1800);
  });
  $("#mob-print-brief").addEventListener("click", () => window.print());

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
      loadUserSnapshot("latest");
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
  const savedU = load("local", LS_UNITS);
  state.units = savedU === "us" ? "us" : document.documentElement.dataset.units === "us" ? "us" : "si";
  syncUnitUI();
  wire();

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
  buildManualFields();
  render();
  updateApplyState();

  if (params.get("unlock") === "1" && hasEncryptedLocked()) openUnlock();
}

boot();
