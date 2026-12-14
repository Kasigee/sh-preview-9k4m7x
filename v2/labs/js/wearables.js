// Genesis Blood Intelligence: watch and ring imports.
// Reads exports from Apple Health, Garmin (.FIT), Oura, WHOOP and other daily CSVs in the browser.
// Files are streamed, reduced to daily values and returned; nothing is uploaded.

export const WEARABLE_METRICS = [
  { key: "rhr", label: "Resting heart rate", unit: "bpm", digits: 0, steady: 1 },
  { key: "hrv", label: "Heart rate variability", unit: "ms", digits: 0, steady: 2 },
  { key: "sleep", label: "Sleep", unit: "h", digits: 1, steady: 0.25 },
  { key: "steps", label: "Steps", unit: "a day", digits: 0, steady: 400 },
  { key: "vo2", label: "VO₂ max", unit: "mL/kg/min", digits: 1, steady: 0.5, latestOnly: true },
  // Devices report skin temperature differently (absolute or deviation), so only the change is shown.
  { key: "temp", label: "Skin temperature", unit: "°C", digits: 1, steady: 0.1, changeOnly: true },
  { key: "resp", label: "Breathing rate", unit: "/min", digits: 1, steady: 0.3 },
];

export const DEVICES = [
  {
    id: "apple", label: "Apple Watch", via: "Apple Health export", accept: ".zip,.xml",
    provides: "Resting heart rate, HRV, sleep, steps, VO₂ max and workouts",
    how: "On your iPhone open Health, tap your picture, then Export All Health Data. Save export.zip to Files and choose it here. A large export can take a minute to read.",
  },
  {
    id: "garmin", label: "Garmin", via: ".FIT activity files", accept: ".fit,.zip", multiple: true,
    provides: "Workouts with duration and distance",
    how: "In Garmin Connect on the web, open an activity, choose the gear menu, then Export Original. Choose one or more of the downloaded files. Your watch's VO₂ max can be typed in next to Fitness age.",
  },
  {
    id: "oura", label: "Oura Ring", via: "CSV export", accept: ".csv,.txt,.zip",
    provides: "Resting heart rate, HRV, sleep, temperature, breathing rate and steps",
    how: "Export your daily data from Oura on the web as a CSV file, then choose it here.",
  },
  {
    id: "whoop", label: "WHOOP", via: "Data export", accept: ".csv,.txt,.zip",
    provides: "Resting heart rate, HRV, sleep, skin temperature and breathing rate",
    how: "Request a data export in the WHOOP app (App Settings, then Data Export). Choose the emailed zip, or physiological_cycles.csv from it.",
  },
  {
    id: "other", label: "Fitbit, Samsung, Polar or other", via: "Daily CSV", accept: ".csv,.txt,.zip",
    provides: "Any of resting heart rate, HRV, sleep, steps and VO₂ max",
    how: "Export daily stats as a CSV with a date column. Columns named like resting heart rate, HRV, sleep, steps or VO₂ max are matched automatically.",
  },
];

const KEEP_DAYS = 400;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SUM_METRICS = new Set(["steps", "sleep"]);
const PLAUSIBLE = {
  rhr: [25, 150], hrv: [3, 300], sleep: [0.5, 20], steps: [0, 150000], vo2: [10, 95], temp: [-10, 45], resp: [4, 40],
};
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const plausible = (key, v) => isNum(v) && v >= PLAUSIBLE[key][0] && v <= PLAUSIBLE[key][1];

export function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
const localIso = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

// ─── Daily accumulator ───────────────────────────────────────────────────────

function makeAccumulator() {
  const avg = new Map(); // "date\tkey" -> [sum, n]
  const sums = new Map(); // "date\tkey" -> Map(source -> total)
  return {
    add(date, key, value, source = "") {
      if (!DATE_RE.test(date) || !isNum(value)) return;
      const k = `${date}\t${key}`;
      if (SUM_METRICS.has(key)) {
        let bySource = sums.get(k);
        if (!bySource) sums.set(k, (bySource = new Map()));
        bySource.set(source, (bySource.get(source) || 0) + value);
      } else {
        const a = avg.get(k) || [0, 0];
        a[0] += value;
        a[1] += 1;
        avg.set(k, a);
      }
    },
    daily() {
      const out = {};
      for (const [k, [s, n]] of avg) {
        const [d, key] = k.split("\t");
        if (plausible(key, s / n)) (out[d] ||= {})[key] = s / n;
      }
      // A phone and a watch both count steps and sleep: keep the largest single source, never the sum of both.
      for (const [k, bySource] of sums) {
        const [d, key] = k.split("\t");
        const v = Math.max(...bySource.values());
        if (plausible(key, v)) (out[d] ||= {})[key] = v;
      }
      return out;
    },
  };
}

// ─── Zip (export.zip, WHOOP zip, Garmin "Export Original") ──────────────────

async function readBytes(blob, start, end) {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

export async function zipEntries(file) {
  const tailLen = Math.min(file.size, 65557);
  const tail = await readBytes(file, file.size - tailLen, file.size);
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("That file is not a zip archive.");
  const count = tail.getUint16(eocd + 10, true);
  const cdSize = tail.getUint32(eocd + 12, true);
  const cdOffset = tail.getUint32(eocd + 16, true);
  // shortcut: no ZIP64 end record; archives over 4 GB need unzipping first (export.xml can then be chosen directly)
  if (count === 0xffff || cdOffset === 0xffffffff) throw new Error("This archive is over 4 GB. Unzip it and choose export.xml instead.");
  const cd = await readBytes(file, cdOffset, cdOffset + cdSize);
  const entries = [];
  for (let p = 0, n = 0; n < count && p + 46 <= cd.byteLength; n++) {
    if (cd.getUint32(p, true) !== 0x02014b50) break;
    const method = cd.getUint16(p + 10, true);
    let compSize = cd.getUint32(p + 20, true);
    const uncompSize = cd.getUint32(p + 24, true);
    const nameLen = cd.getUint16(p + 28, true);
    const extraLen = cd.getUint16(p + 30, true);
    const commentLen = cd.getUint16(p + 32, true);
    let localOffset = cd.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen));
    // ZIP64 extra field (id 0x0001) holds the real sizes when the 32-bit fields are saturated.
    for (let x = p + 46 + nameLen, end = x + extraLen; x + 4 <= end; ) {
      const id = cd.getUint16(x, true);
      const size = cd.getUint16(x + 2, true);
      if (id === 0x0001) {
        let q = x + 4;
        if (uncompSize === 0xffffffff) q += 8;
        if (compSize === 0xffffffff) { compSize = Number(cd.getBigUint64(q, true)); q += 8; }
        if (localOffset === 0xffffffff) localOffset = Number(cd.getBigUint64(q, true));
      }
      x += 4 + size;
    }
    entries.push({ name, method, compSize, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function zipEntryStream(file, entry, onBytes) {
  const head = await readBytes(file, entry.localOffset, entry.localOffset + 30);
  if (head.getUint32(0, true) !== 0x04034b50) throw new Error("The zip archive looks damaged.");
  const start = entry.localOffset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const raw = countBytes(file.slice(start, start + entry.compSize).stream(), onBytes);
  if (entry.method === 0) return raw;
  if (entry.method === 8) return raw.pipeThrough(new DecompressionStream("deflate-raw"));
  throw new Error(`Unsupported zip compression in ${entry.name}.`);
}

function countBytes(stream, onBytes) {
  if (!onBytes) return stream;
  return stream.pipeThrough(new TransformStream({ transform(chunk, ctl) { onBytes(chunk.byteLength); ctl.enqueue(chunk); } }));
}

// ─── Apple Health export.xml (streamed: exports run to gigabytes) ───────────

const APPLE_TYPES = {
  HKQuantityTypeIdentifierRestingHeartRate: "rhr",
  HKQuantityTypeIdentifierHeartRateVariabilitySDNN: "hrv",
  HKQuantityTypeIdentifierVO2Max: "vo2",
  HKQuantityTypeIdentifierStepCount: "steps",
  HKQuantityTypeIdentifierRespiratoryRate: "resp",
  HKQuantityTypeIdentifierAppleSleepingWristTemperature: "temp",
  HKCategoryTypeIdentifierSleepAnalysis: "sleep",
};
const TAG_RE = /<(Record|Workout)\s([^>]*)>/g;
const ATTR_RE = /(\w+)="([^"]*)"/g;
const appleTime = (s) => Date.parse(String(s).replace(" ", "T").replace(/ ([+-]\d\d)(\d\d)$/, "$1:$2"));

function attrsOf(body) {
  const a = {};
  for (const m of body.matchAll(ATTR_RE)) a[m[1]] = m[2];
  return a;
}

const prettySport = (raw) => {
  const words = String(raw || "").replace(/^HKWorkoutActivityType/, "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Workout";
};

function scanAppleTags(text, acc, workouts) {
  for (const m of text.matchAll(TAG_RE)) {
    const body = m[2];
    if (m[1] === "Workout") {
      const a = attrsOf(body);
      const dur = Number(a.duration);
      const unit = a.durationUnit;
      const min = unit === "s" ? dur / 60 : unit === "hr" || unit === "h" ? dur * 60 : dur;
      if (DATE_RE.test(String(a.startDate).slice(0, 10)) && isNum(min) && min > 0) {
        workouts.push({ date: a.startDate.slice(0, 10), sport: prettySport(a.workoutActivityType), min: Math.round(min) });
      }
      continue;
    }
    const t = body.indexOf('type="');
    if (t < 0) continue;
    const key = APPLE_TYPES[body.slice(t + 6, body.indexOf('"', t + 6))];
    if (!key) continue;
    const a = attrsOf(body);
    if (key === "sleep") {
      if (!String(a.value).startsWith("HKCategoryValueSleepAnalysisAsleep")) continue;
      const hours = (appleTime(a.endDate) - appleTime(a.startDate)) / 3.6e6;
      // Sleep counts towards the morning it ends on, the day a blood draw would follow.
      if (hours > 0 && hours < 24) acc.add(String(a.endDate).slice(0, 10), "sleep", hours, a.sourceName);
      continue;
    }
    let v = Number(a.value);
    if (key === "temp" && a.unit === "degF") v = ((v - 32) * 5) / 9;
    acc.add(String(a.startDate).slice(0, 10), key, v, a.sourceName);
  }
}

export async function parseAppleHealthStream(byteStream) {
  const acc = makeAccumulator();
  const workouts = [];
  const reader = byteStream.pipeThrough(new TextDecoderStream()).getReader();
  let carry = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const text = carry + value;
    const cut = text.lastIndexOf(">") + 1;
    carry = text.slice(cut);
    if (cut) scanAppleTags(text.slice(0, cut), acc, workouts);
    if (carry.length > 1e6) carry = ""; // no Health record tag is this long; drop it rather than grow
  }
  return { daily: acc.daily(), workouts, hrvMethod: "SDNN" };
}

// ─── Garmin .FIT activities ──────────────────────────────────────────────────

async function parseFitBuffer(buf) {
  const { parseFitArrayBuffer } = await import("../../js/fit_parser_client.js?v=2.4.0");
  const fit = parseFitArrayBuffer(buf);
  const ts = fit.records.find((r) => r.unix_ts)?.unix_ts;
  if (!ts) throw new Error("No timestamps in that .FIT file.");
  const sport = String(fit.summary.sport || "workout");
  return {
    date: localIso(new Date(ts * 1000)),
    sport: sport.charAt(0).toUpperCase() + sport.slice(1),
    min: Math.round(fit.summary.duration_min),
    ...(fit.summary.distance_km > 0 ? { km: fit.summary.distance_km } : {}),
  };
}

// ─── Daily CSV (Oura, WHOOP, Fitbit, Samsung, Polar, hand-made) ─────────────

const CSV_RULES = [
  { key: "rhr", re: /resting.?(heart.?rate|hr)\b|^rhr\b/, not: /zone|max|recovery/ },
  { key: "hrv", re: /heart.?rate.?variability|\bhrv\b|rmssd|sdnn/, not: /score|status|balance/ },
  {
    key: "sleep",
    re: /(total|asleep|time).{0,12}sleep|sleep.{0,12}(duration|time|hours|minutes)|minutes.?asleep|hours.?asleep|asleep.?duration/,
    not: /light|deep|\brem\b|awake|sws|in.?bed|bedtime|onset|latency|score|efficiency|debt|need|performance|consistency|goal|start|end/,
  },
  { key: "steps", re: /\bsteps?\b/, not: /goal/ },
  { key: "vo2", re: /vo2|vo₂|cardio.?capacity/ },
  { key: "temp", re: /temp/, not: /trend/ },
  { key: "resp", re: /respiratory|breath/, not: /score/ },
];
const DATE_HEADER = /^(date|day|summary.?date|calendar.?date|cycle.?start.?time|start.?time|start.?date|timestamp|time|datetime)$/;

function splitCsvLine(line, delim) {
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c !== '"') cur += c;
      else if (line[i + 1] === '"') { cur += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === delim) { out.push(cur.trim()); cur = ""; }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}

function csvNumber(s, delim) {
  let t = String(s || "").trim();
  if (!t || t === "-") return NaN;
  if (delim === ";") t = t.replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, "");
  return Number(t);
}

function csvDate(s, order) {
  let m = String(s).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) {
    const s2 = String(s).match(/(\d{1,2})[/.](\d{1,2})[/.](\d{4})/);
    if (!s2) return null;
    m = order === "mdy" ? [s2[0], s2[3], s2[1], s2[2]] : [s2[0], s2[3], s2[2], s2[1]];
  }
  const iso = `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;
  return DATE_RE.test(iso) && !Number.isNaN(Date.parse(iso)) ? iso : null;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

export function parseWearableCsv(text) {
  const lines = String(text).replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return null;
  const first = lines[0];
  const delim = [",", ";", "\t"].reduce((a, b) => (first.split(b).length > first.split(a).length ? b : a));
  const headers = splitCsvLine(first, delim).map((h) => h.toLowerCase().replace(/\s+/g, " ").trim());
  const bare = headers.map((h) => h.replace(/\s*\(.*?\)\s*/g, "").trim());
  let dateCol = bare.findIndex((h) => DATE_HEADER.test(h));
  const rows = lines.slice(1).map((l) => splitCsvLine(l, delim));
  if (dateCol < 0) dateCol = headers.findIndex((_, i) => rows.slice(0, 5).some((r) => csvDate(r[i] || "", "dmy")));
  if (dateCol < 0) return null;

  const cols = {};
  for (const rule of CSV_RULES) {
    const i = headers.findIndex((h, j) => j !== dateCol && rule.re.test(h) && !(rule.not && rule.not.test(h)) && !Object.values(cols).includes(j));
    if (i >= 0) cols[rule.key] = i;
  }
  if (!Object.keys(cols).length) return null;

  // Slash dates: a value over 12 in either position settles day/month order; otherwise assume Australian order.
  let order = "dmy";
  for (const r of rows.slice(0, 400)) {
    const m = String(r[dateCol] || "").match(/(\d{1,2})[/.](\d{1,2})[/.]\d{4}/);
    if (m && Number(m[2]) > 12) { order = "mdy"; break; }
    if (m && Number(m[1]) > 12) break;
  }

  let sleepScale = 1;
  if (cols.sleep !== undefined) {
    const h = headers[cols.sleep];
    if (/\(min\)|minutes|\bmins?\b/.test(h)) sleepScale = 1 / 60;
    else if (/\(s\)|seconds|\bsecs?\b/.test(h)) sleepScale = 1 / 3600;
    else if (!/\(h\)|hours|\bhrs?\b/.test(h)) {
      const med = median(rows.map((r) => csvNumber(r[cols.sleep], delim)).filter((v) => v > 0));
      sleepScale = med > 1440 ? 1 / 3600 : med > 24 ? 1 / 60 : 1;
    }
  }
  const fahrenheit = cols.temp !== undefined && /fahrenheit|°f|\(f\)/.test(headers[cols.temp]);

  const acc = makeAccumulator();
  for (const r of rows) {
    const date = csvDate(r[dateCol] || "", order);
    if (!date) continue;
    for (const [key, i] of Object.entries(cols)) {
      let v = csvNumber(r[i], delim);
      if (!isNum(v)) continue;
      if (key === "sleep") v *= sleepScale;
      if (key === "temp" && fahrenheit) v = Math.abs(v) < 10 ? (v * 5) / 9 : ((v - 32) * 5) / 9;
      acc.add(date, key, v);
    }
  }
  const hrvHead = cols.hrv !== undefined ? headers[cols.hrv] : "";
  return { daily: acc.daily(), workouts: [], hrvMethod: /sdnn/.test(hrvHead) ? "SDNN" : /rmssd/.test(hrvHead) ? "RMSSD" : "" };
}

// ─── Import entry point ──────────────────────────────────────────────────────

function mergeInto(target, part) {
  for (const [d, vals] of Object.entries(part.daily || {})) target.daily[d] = { ...(target.daily[d] || {}), ...vals };
  target.workouts.push(...(part.workouts || []));
  if (part.hrvMethod && !target.hrvMethod) target.hrvMethod = part.hrvMethod;
}

const ext = (name) => (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";

async function readEntryOrFile(file, onProgress) {
  const total = file.size || 1;
  let seen = 0;
  const onBytes = onProgress ? (n) => { seen += n; onProgress(Math.min(1, seen / total)); } : null;
  const out = { daily: {}, workouts: [], hrvMethod: "", read: [], skipped: [] };
  const kind = ext(file.name);

  if (kind === "zip") {
    const entries = await zipEntries(file);
    const healthXml = entries.find((e) => /(^|\/)export\.xml$/i.test(e.name));
    if (healthXml) {
      const totalComp = healthXml.compSize || 1;
      let seenComp = 0;
      const stream = await zipEntryStream(file, healthXml, onProgress ? (n) => { seenComp += n; onProgress(Math.min(1, seenComp / totalComp)); } : null);
      mergeInto(out, await parseAppleHealthStream(stream));
      out.read.push(healthXml.name);
      return out;
    }
    for (const e of entries) {
      const k = ext(e.name);
      if (k !== "fit" && k !== "csv") continue;
      try {
        const stream = await zipEntryStream(file, e);
        if (k === "fit") out.workouts.push(await parseFitBuffer(await new Response(stream).arrayBuffer()));
        else {
          const part = parseWearableCsv(await new Response(stream).text());
          if (!part) { out.skipped.push(e.name); continue; }
          mergeInto(out, part);
        }
        out.read.push(e.name);
      } catch (_) {
        out.skipped.push(e.name);
      }
    }
    onProgress?.(1);
    return out;
  }
  if (kind === "xml") {
    if (/export_cda/i.test(file.name)) throw new Error("That is the clinical-records file. Choose export.xml or export.zip instead.");
    mergeInto(out, await parseAppleHealthStream(countBytes(file.stream(), onBytes)));
    out.read.push(file.name);
    return out;
  }
  if (kind === "fit") {
    out.workouts.push(await parseFitBuffer(await file.arrayBuffer()));
    out.read.push(file.name);
    return out;
  }
  const part = parseWearableCsv(await file.text());
  if (!part) {
    out.skipped.push(file.name);
    return out;
  }
  mergeInto(out, part);
  out.read.push(file.name);
  return out;
}

/** Read one or more export files into { daily, workouts, hrvMethod, from, to, days, metrics }. Throws when nothing is usable. */
export async function importWearableFiles(files, { onProgress } = {}) {
  const list = [...files];
  const out = { daily: {}, workouts: [], hrvMethod: "", read: [], skipped: [] };
  for (let i = 0; i < list.length; i++) {
    const part = await readEntryOrFile(list[i], onProgress ? (f) => onProgress((i + f) / list.length) : null);
    mergeInto(out, part);
    out.read.push(...part.read);
    out.skipped.push(...part.skipped);
  }
  const dates = [...new Set([...Object.keys(out.daily), ...out.workouts.map((w) => w.date)])].sort();
  if (!dates.length) {
    throw new Error("No watch data was found in that file. Check it is the export described under How to export.");
  }
  const to = dates[dates.length - 1];
  const keepFrom = addDays(to, -KEEP_DAYS);
  const daily = {};
  for (const d of Object.keys(out.daily).sort()) if (d >= keepFrom) daily[d] = roundDay(out.daily[d]);
  const seen = new Set();
  const workouts = out.workouts
    .filter((w) => w.date >= keepFrom)
    .filter((w) => {
      const k = `${w.date}|${w.sport}|${w.min}`;
      return seen.has(k) ? false : seen.add(k);
    })
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const kept = [...new Set([...Object.keys(daily), ...workouts.map((w) => w.date)])].sort();
  const metrics = WEARABLE_METRICS.map((m) => m.key).filter((k) => Object.values(daily).some((v) => isNum(v[k])));
  return {
    daily, workouts, hrvMethod: out.hrvMethod, metrics,
    from: kept[0], to: kept[kept.length - 1], days: Object.keys(daily).length,
    read: out.read, skipped: out.skipped,
  };
}

function roundDay(vals) {
  const r = {};
  for (const [k, v] of Object.entries(vals)) r[k] = Math.round(v * 100) / 100;
  return r;
}

// ─── Summaries ───────────────────────────────────────────────────────────────

function rangeMean(daily, key, from, to) {
  let s = 0;
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const v = daily?.[d]?.[key];
    if (isNum(v)) { s += v; n++; }
  }
  return n ? { mean: s / n, n } : null;
}

function lastDateWith(daily, key, onOrBefore = "9999-12-31") {
  let best = "";
  for (const [d, v] of Object.entries(daily || {})) if (d <= onOrBefore && d > best && isNum(v[key])) best = d;
  return best;
}

/** Latest week against the 28 days before it, per metric, from whichever source has the freshest data. */
export function summariseWearables(sources) {
  const rows = [];
  for (const def of WEARABLE_METRICS) {
    let pick = null;
    for (const [id, src] of Object.entries(sources || {})) {
      const last = lastDateWith(src.daily, def.key);
      if (last && (!pick || last > pick.last || (last === pick.last && (src.importedAt || 0) > (pick.src.importedAt || 0)))) {
        pick = { id, src, last };
      }
    }
    if (!pick) continue;
    const { src, last } = pick;
    const recent = def.latestOnly ? { mean: src.daily[last][def.key], n: 1 } : rangeMean(src.daily, def.key, addDays(last, -6), last);
    const base = rangeMean(src.daily, def.key, addDays(last, -34), addDays(last, -7));
    const spark = [];
    for (let d = addDays(last, -41); d <= last; d = addDays(d, 1)) spark.push(src.daily[d]?.[def.key] ?? null);
    rows.push({
      ...def,
      sourceId: pick.id,
      sourceLabel: src.label || pick.id,
      lastDate: last,
      value: recent.mean,
      delta: base && base.n >= 7 && !def.latestOnly ? recent.mean - base.mean : null,
      hrvMethod: def.key === "hrv" ? src.hrvMethod || "" : "",
      spark,
    });
  }
  return rows;
}

export function latestVo2(sources) {
  return summariseWearables(sources).find((r) => r.key === "vo2") || null;
}

const DRAW_RULES = [
  { key: "rhr", test: (w, b) => w - b >= 5, text: (w, b) => `Resting heart rate ${Math.round(w - b)} bpm above your usual` },
  { key: "hrv", test: (w, b) => w <= b * 0.8, text: (w, b) => `HRV ${Math.round((1 - w / b) * 100)}% below your usual` },
  { key: "temp", test: (w, b) => w - b >= 0.5, text: (w, b) => `Skin temperature ${(w - b).toFixed(1)} °C above your usual` },
  { key: "resp", test: (w, b) => w - b >= 1, text: (w, b) => `Breathing rate ${(w - b).toFixed(1)} a minute above your usual` },
];

/** What the watch saw in the three days before a blood draw, against the four weeks before that. */
export function aroundDraw(sources, drawDate) {
  if (!DATE_RE.test(drawDate || "")) return null;
  const winFrom = addDays(drawDate, -3);
  const baseFrom = addDays(drawDate, -31);
  const baseTo = addDays(drawDate, -4);
  const findings = [];
  const flagged = new Set();
  let covered = false;
  for (const src of Object.values(sources || {})) {
    for (const rule of DRAW_RULES) {
      if (flagged.has(rule.key)) continue;
      const win = rangeMean(src.daily, rule.key, winFrom, drawDate);
      const base = rangeMean(src.daily, rule.key, baseFrom, baseTo);
      if (win) covered = true;
      if (win && base && base.n >= 7 && rule.test(win.mean, base.mean)) {
        findings.push({ key: rule.key, text: rule.text(win.mean, base.mean) });
        flagged.add(rule.key);
      }
    }
    const sleep = rangeMean(src.daily, "sleep", winFrom, drawDate);
    if (sleep) covered = true;
    if (sleep && sleep.mean < 6 && !flagged.has("sleep")) {
      findings.push({ key: "sleep", text: `Averaged ${sleep.mean.toFixed(1)} h of sleep` });
      flagged.add("sleep");
    }
  }
  const workouts = Object.values(sources || {})
    .flatMap((s) => s.workouts || [])
    .filter((w) => w.date >= winFrom && w.date < drawDate);
  if (workouts.length) covered = true;
  if (!covered) return null;
  const suggest = [];
  if (workouts.some((w) => w.min >= 45)) suggest.push("hard_training");
  if (flagged.has("rhr") && (flagged.has("temp") || flagged.has("resp"))) suggest.push("recent_illness");
  if (flagged.has("sleep")) suggest.push("poor_sleep_travel");
  return { drawDate, workouts, findings, suggest };
}
