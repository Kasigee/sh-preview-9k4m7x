// Genesis Blood Intelligence: age estimates that unlock as more measurements arrive.
// Blood age: Levine et al. 2018 Phenotypic Age (Aging 10:573-591, Table 1 and Supplement Table S1).
// Fitness age: the age at which a VO2 max is typical for the same sex, interpolated between decade midpoints.
// Default norms: FRIEND registry 2022, US treadmill tests (Kaminsky et al., Mayo Clin Proc 97:285-293, Table 3).
// Alternative: HUNT 3 Fitness Study, healthy Norwegian adults (Loe et al., PLoS One 2013;8:e64319, Table 2). HUNT
// reports means, not medians; its VO2 max values are near normally distributed, so the two are close.

// 50th-percentile VO2 max (mL/kg/min) for ages 20-29 ... 80-89, plotted at 25 ... 85.
export const FRIEND_MEDIAN_VO2 = {
  male: [46.5, 39.7, 35.3, 29.2, 24.6, 20.6, 17.6],
  female: [36.6, 28.3, 25.7, 22.9, 19.6, 17.2, 15.4],
};
// Mean VO2 max (mL/kg/min) for ages 20-29 ... 60-69 and 70+, plotted at 25 ... 65 and 75.
export const HUNT_MEAN_VO2 = {
  male: [54.4, 49.1, 47.2, 42.6, 39.2, 35.3],
  female: [43.0, 40.0, 38.4, 34.4, 31.1, 28.3],
};
export const FITNESS_NORMS = {
  friend: { label: "FRIEND", who: "US adults", table: FRIEND_MEDIAN_VO2 },
  hunt: { label: "HUNT", who: "Norwegian adults", table: HUNT_MEAN_VO2 },
};

// Watch VO2 max differs from a lab test by about 13% on average (Lambe et al. 2025, PLoS One; Caserman et al. 2024).
export const WATCH_VO2_ERROR = 0.13;

/** { age, bound } where bound is "below" (fitter than the youngest group) or "above" (less fit than the oldest group). */
export function fitnessAge(vo2, sex, norms = "friend") {
  const med = (FITNESS_NORMS[norms] || FITNESS_NORMS.friend).table[sex === "female" ? "female" : "male"];
  if (!(vo2 > 0)) return null;
  if (vo2 >= med[0]) return { age: 25, bound: "below" };
  if (vo2 <= med[med.length - 1]) return { age: 25 + 10 * (med.length - 1), bound: "above" };
  for (let i = 0; i < med.length - 1; i++) {
    if (vo2 <= med[i] && vo2 >= med[i + 1]) {
      return { age: 25 + 10 * i + (10 * (med[i] - vo2)) / (med[i] - med[i + 1]), bound: "" };
    }
  }
  return null;
}

const G = 0.0076927;
// Levine's PhenoAge = 141.50225 + ln(-0.00553 ln(1 - M)) / 0.090165 with M = 1 - exp(-e^xb (e^(120G) - 1) / G).
// ln(1 - M) is exactly -e^xb (e^(120G) - 1) / G, so this closed form is identical and never overflows.
const PHENO_K = Math.log((0.00553 * (Math.exp(120 * G) - 1)) / G);

/** Inputs in SI: albumin g/L, creatinine umol/L, glucose mmol/L, crpMgL mg/L, lymphPct %, mcv fL, rdw %, alp U/L, wbc 10^9/L, age years. */
export function phenoAge(x) {
  const xb =
    -19.9067 -
    0.0336 * x.albumin +
    0.0095 * x.creatinine +
    0.1953 * x.glucose +
    0.0954 * Math.log(Math.max(x.crpMgL, 0.1) / 10) - // the model takes ln(CRP in mg/dL)
    0.012 * x.lymphPct +
    0.0268 * x.mcv +
    0.3306 * x.rdw +
    0.00188 * x.alp +
    0.0554 * x.wbc +
    0.0804 * x.age;
  return 141.50225 + (PHENO_K + xb) / 0.090165;
}

export const PHENO_PANEL = [
  ["ALBUMIN", "albumin"],
  ["CREATININE", "creatinine"],
  ["FASTING_GLUCOSE", "fasting glucose"],
  ["HS_CRP", "hs-CRP"],
  ["MCV", "MCV"],
  ["WBC", "white cell count"],
];

// Routine values PhenoAge needs that are not in the 30-marker library: typed in once per blood test.
export const AGE_EXTRAS = [
  { key: "rdw", label: "RDW", unit: "%", where: "full blood count", min: 9, max: 30 },
  { key: "lymph", label: "Lymphocytes", unit: "×10⁹/L or %", where: "full blood count", min: 0.1, max: 90 },
  { key: "alp", label: "ALP", unit: "U/L", where: "liver function tests", min: 10, max: 1000 },
];

/** Lymphocytes arrive as an absolute count (Australian reports) or a percentage; counts over 10 or above the WBC are percentages. */
export function lymphocytePercent(lymph, wbc) {
  return lymph > 10 || lymph > wbc ? lymph : (lymph / wbc) * 100;
}

/**
 * The clocks for one panel. Each is { id, state, ... }: "ready" carries numbers; other states say what is missing.
 * values are canonical SI marker values; vo2 is { value, sourceLabel, lastDate } or null.
 */
export function ageClocks({ values = {}, profile = {}, extras = {}, vo2 = null, nonFasted = false, norms = "friend" }) {
  const age = Number(profile.age) > 0 ? Number(profile.age) : null;
  const sex = profile.sex === "female" ? "female" : "male";
  const clocks = [];

  if (vo2?.value > 0) {
    clocks.push({
      id: "fitness",
      state: "ready",
      result: fitnessAge(vo2.value, sex, norms),
      // A higher VO2 max means a younger fitness age, so the high estimate gives the low end.
      low: fitnessAge(vo2.value * (1 + WATCH_VO2_ERROR), sex, norms),
      high: fitnessAge(vo2.value * (1 - WATCH_VO2_ERROR), sex, norms),
      vo2,
      sex,
      norms: FITNESS_NORMS[norms] ? norms : "friend",
    });
  } else {
    clocks.push({ id: "fitness", state: "needs-vo2" });
  }

  const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
  const missingPanel = PHENO_PANEL.filter(([code]) => num(values[code]) === null).map(([, label]) => label);
  const missingExtras = AGE_EXTRAS.filter((e) => num(extras[e.key]) === null).map((e) => e.key);
  if (missingPanel.length) clocks.push({ id: "blood", state: "needs-panel", missing: missingPanel });
  else if (!age) clocks.push({ id: "blood", state: "needs-age" });
  else if (missingExtras.length) clocks.push({ id: "blood", state: "needs-extras", missing: missingExtras });
  else if (nonFasted) clocks.push({ id: "blood", state: "non-fasted" });
  else {
    const wbc = num(values.WBC);
    const value = phenoAge({
      albumin: num(values.ALBUMIN),
      creatinine: num(values.CREATININE),
      glucose: num(values.FASTING_GLUCOSE),
      crpMgL: num(values.HS_CRP),
      lymphPct: lymphocytePercent(num(extras.lymph), wbc),
      mcv: num(values.MCV),
      rdw: num(extras.rdw),
      alp: num(extras.alp),
      wbc,
      age,
    });
    clocks.push({ id: "blood", state: "ready", value });
  }

  clocks.push({ id: "epigenetic", state: "locked" });
  return { age, sex, clocks };
}
