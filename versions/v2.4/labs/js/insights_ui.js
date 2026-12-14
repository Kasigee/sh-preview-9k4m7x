// Genesis Blood Intelligence: account, connected watches and ages. Shared by the desktop and phone apps.
// Everything stays in this tab: watch data in sessionStorage; the Google profile and settings in localStorage.
import { signInEnabled, getAccount, renderGoogleButton, signOutGoogle } from "./account.js?v=2.4.0";
import { DEVICES, importWearableFiles, summariseWearables, aroundDraw, latestVo2 } from "./wearables.js?v=2.4.0";
import { ageClocks, AGE_EXTRAS, FITNESS_NORMS } from "./ages.js?v=2.4.0";
import { PANEL_CONTEXT_EVENTS } from "./blood_engine.js?v=2.4.0";

const SS_WEARABLES = "gbi-wearables";
const SS_AGE_EXTRAS = "gbi-age-extras";
const LS_NORMS = "gbi-fitness-norms";

/** "friend" (default) or "hunt": which population Fitness age compares with. A per-device setting. */
export function fitnessNorms() {
  try {
    return window.localStorage.getItem(LS_NORMS) === "hunt" ? "hunt" : "friend";
  } catch (_) {
    return "friend";
  }
}
function setFitnessNorms(v) {
  try {
    if (v === "hunt") window.localStorage.setItem(LS_NORMS, "hunt");
    else window.localStorage.removeItem(LS_NORMS);
  } catch (_) {
    /* storage blocked: the choice lasts until the page reloads */
  }
}
const SOURCE_IDS = new Set([...DEVICES.map((d) => d.id), "manual"]);

export function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
const esc = escapeHtml;

function session() {
  try {
    return window.sessionStorage;
  } catch (_) {
    return null;
  }
}
function readJson(key) {
  try {
    const v = JSON.parse(session()?.getItem(key) || "null");
    return v && typeof v === "object" ? v : null;
  } catch (_) {
    return null;
  }
}
function writeJson(key, val) {
  try {
    if (val === null) session()?.removeItem(key);
    else session()?.setItem(key, JSON.stringify(val));
    return true;
  } catch (_) {
    return false;
  }
}

export function loadWearables() {
  const sources = {};
  for (const [id, s] of Object.entries(readJson(SS_WEARABLES)?.sources || {})) {
    if (SOURCE_IDS.has(id) && s && s.daily && typeof s.daily === "object") {
      sources[id] = { ...s, workouts: Array.isArray(s.workouts) ? s.workouts : [] };
    }
  }
  return { sources };
}

// ─── Formatting ──────────────────────────────────────────────────────────────

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDate = (iso) => {
  const [, m, d] = String(iso).split("-").map(Number);
  return m ? `${d} ${MONTHS[m - 1]}` : "";
};
const longDate = (iso) => (iso ? `${shortDate(iso)} ${String(iso).slice(0, 4)}` : "");
const fmtNum = (v, digits = 0) =>
  Number(v).toLocaleString("en-AU", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = (v, digits = 0) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmtNum(Math.abs(v), digits)}`;
const fmtAge = (r) => (!r ? "—" : r.bound === "below" ? "under 25" : r.bound === "above" ? `over ${r.age}` : fmtNum(r.age, 0));
const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t === "dark" || (t !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
};
const eventLabel = (id) => PANEL_CONTEXT_EVENTS.find((e) => e.id === id)?.label || id;

function versusAge(est, age) {
  if (!age || !Number.isFinite(est)) return "";
  const d = Math.round(est - age);
  if (d === 0) return "About your calendar age";
  return `${Math.abs(d)} ${Math.abs(d) === 1 ? "year" : "years"} ${d < 0 ? "below" : "above"} your calendar age`;
}

// ─── Icons ───────────────────────────────────────────────────────────────────

const CLOSE_SVG = `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg>`;
const LOCK_SVG = `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>`;
const PERSON_SVG = `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="5.5" r="2.75"/><path d="M2.75 14c.6-2.9 2.7-4.5 5.25-4.5s4.65 1.6 5.25 4.5"/></svg>`;

// ─── Ages and watch section ──────────────────────────────────────────────────

const HOW_HTML = `<div class="ins-how-body">
  <p><strong>Fitness age</strong> is the age at which your VO₂ max would be typical for your sex. By default it compares you with US adults in the FRIEND registry's treadmill tests (Kaminsky and colleagues, Mayo Clinic Proceedings, 2022). In <button type="button" class="ins-link" data-open-devices>Settings</button> you can switch to healthy Norwegian adults from the HUNT study (Loe and colleagues, PLoS One, 2013). They are fitter, so the same VO₂ max gives an older fitness age. Watch estimates differ from a lab test by about 13% on average, so the range matters more than the single number.</p>
  <p><strong>Blood age</strong> is Levine's Phenotypic Age (Aging, 2018): nine routine blood results and your age, weighted by how strongly each predicted mortality in a large US population survey. It assumes a fasting draw. One test is a snapshot, trends across draws mean more, and recent illness or hard training can move it.</p>
  <p><strong>Epigenetic age</strong> comes from DNA methylation clocks such as GrimAge or DunedinPACE, which need a separate saliva or blood test.</p>
  <p>These are research measures for tracking change over time, not a diagnosis.</p>
</div>`;

function ageRow(state, label, value, detail) {
  return `<div class="age-row" data-state="${state}"><span class="age-label">${label}</span><span class="age-value">${value}</span><div class="age-detail">${detail}</div></div>`;
}

function fitnessRow(c, age) {
  if (c.state !== "ready") {
    return ageRow(
      c.state,
      "Fitness age",
      "—",
      `Needs a VO₂ max. Type the one your watch shows, or connect a watch.
      <form class="age-form" data-vo2-form novalidate>
        <label><span>VO₂ max</span><input class="input" type="number" name="vo2" inputmode="decimal" step="0.1" min="10" max="95" required></label>
        <span class="age-unit">mL/kg/min</span>
        <button type="submit" class="btn ins-btn">Use</button>
        <button type="button" class="ins-link" data-open-devices>Connect a watch</button>
        <p class="age-form-error" role="alert"></p>
      </form>`
    );
  }
  const { result, low, high, vo2 } = c;
  const n = FITNESS_NORMS[c.norms] || FITNESS_NORMS.friend;
  const range = `${fmtAge(low) === fmtAge(high) ? "" : ` · likely ${fmtAge(low)} to ${fmtAge(high)} allowing for watch error`} · compared with ${n.who} (${n.label})`;
  const vs = result.bound ? "" : versusAge(result.age, age);
  const change = vo2.sourceId === "manual" ? ` <button type="button" class="ins-link" data-clear-vo2>Change</button>` : "";
  return ageRow(
    "ready",
    "Fitness age",
    esc(fmtAge(result)),
    `VO₂ max ${fmtNum(vo2.value, 1)} mL/kg/min · ${esc(vo2.sourceLabel)}, ${shortDate(vo2.lastDate)}${range}${change}${vs ? `<span class="age-sub">${vs}</span>` : ""}`
  );
}

function bloodRow(c, age, extras) {
  if (c.state === "ready") {
    const vs = versusAge(c.value, age);
    return ageRow("ready", "Blood age", fmtNum(c.value, 0), `PhenoAge from nine blood results and your age${vs ? `<span class="age-sub">${vs}</span>` : ""}`);
  }
  if (c.state === "needs-panel") {
    return ageRow(c.state, "Blood age", "—", `Needs ${esc(c.missing.join(", "))} in this panel.`);
  }
  if (c.state === "needs-age") {
    return ageRow(c.state, "Blood age", "—", "Needs your age. Add it when you enter labs.");
  }
  if (c.state === "non-fasted") {
    return ageRow(c.state, "Blood age", "—", "Not worked out for a non-fasted draw, because glucose runs higher after eating.");
  }
  const wanted = AGE_EXTRAS.filter((e) => c.missing.includes(e.key));
  const fields = AGE_EXTRAS.map((e) => {
    const v = Number(extras[e.key]) > 0 ? ` value="${esc(extras[e.key])}"` : "";
    return `<label><span>${esc(e.label)} <span class="age-unit">${esc(e.unit)}</span></span><input class="input" type="number" name="${e.key}" inputmode="decimal" step="any" min="${e.min}" max="${e.max}"${v} required></label>`;
  }).join("");
  return ageRow(
    c.state,
    "Blood age",
    "—",
    `Needs ${esc(wanted.map((e) => e.label).join(", "))} from the same blood test. They are printed on most full blood count and liver function reports.
    <form class="age-form" data-age-extras novalidate>${fields}<button type="submit" class="btn ins-btn">Work out</button><p class="age-form-error" role="alert"></p></form>`
  );
}

function agesHTML({ age, clocks }, extras) {
  const rows = [
    ageRow(age ? "ready" : "needs-age", "Calendar age", age ? fmtNum(age, 0) : "—", age ? "From your profile" : "Add your age when you enter labs."),
  ];
  for (const c of clocks) {
    if (c.id === "fitness") rows.push(fitnessRow(c, age));
    else if (c.id === "blood") rows.push(bloodRow(c, age, extras));
    else rows.push(ageRow("locked", "Epigenetic age", "—", "Needs a DNA methylation test. Importing those results is not part of this preview yet."));
  }
  return `<div class="ins">
    <div class="ins-head"><h2 class="ins-title">Ages</h2><p class="ins-meta">Each one appears as you add measurements</p></div>
    <div class="age-rows">${rows.join("")}</div>
    <details class="disclosure ins-how"><summary>How these are worked out</summary>${HOW_HTML}</details>
  </div>`;
}

function sparkSVG(values) {
  const pts = values.map((v, i) => [i, v]).filter(([, v]) => typeof v === "number");
  if (pts.length < 2) return "";
  const vs = pts.map(([, v]) => v);
  const lo = Math.min(...vs);
  const span = Math.max(...vs) - lo || 1;
  const n = values.length - 1 || 1;
  const d = pts
    .map(([i, v], k) => `${k ? "L" : "M"}${((i / n) * 84).toFixed(1)} ${(18 - ((v - lo) / span) * 16).toFixed(1)}`)
    .join("");
  return `<svg class="spark" viewBox="0 0 84 20" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
}

function watchRowHTML(r) {
  const label = r.key === "hrv" && r.hrvMethod ? `${r.label} (${r.hrvMethod})` : r.label;
  const unit = r.unit === "a day" ? "" : ` ${r.unit}`;
  const steady = r.delta !== null && Math.abs(r.delta) < r.steady;
  let change;
  if (r.latestOnly) change = `latest, ${shortDate(r.lastDate)}`;
  else if (r.delta === null) change = "building a baseline";
  else if (r.changeOnly) change = "against your usual";
  else if (steady) change = "steady against your usual";
  else change = `${signed(r.delta, r.digits)}${unit} against your usual`;
  let value;
  if (!r.changeOnly) value = `${fmtNum(r.value, r.digits)}<span class="watch-unit">${esc(unit || " a day")}</span>`;
  else if (r.delta === null) value = "—";
  else if (steady) value = "steady";
  else value = `${signed(r.delta, r.digits)}<span class="watch-unit">${esc(unit)}</span>`;
  return `<div class="watch-row"><span class="watch-label">${esc(label)}</span><span class="watch-value">${value}</span><span class="watch-change">${change}</span>${sparkSVG(r.spark)}</div>`;
}

const DRAW_NOTES = {
  hard_training: "Hard exercise can raise CK, AST and ALT for several days, and creatinine briefly.",
  recent_illness: "A recent infection can raise CRP and white cells.",
  poor_sleep_travel: "Short sleep can nudge fasting glucose and insulin up.",
};

function drawHTML(a, events) {
  const items = [];
  if (a.workouts.length) {
    const list = a.workouts.map((w) => `${esc(w.sport)} ${w.min} min (${shortDate(w.date)})`).join(", ");
    items.push(`Workouts in the three days before: ${list}`);
  }
  for (const f of a.findings) items.push(esc(f.text));
  if (!items.length) items.push("Nothing unusual in the three days before this draw.");
  const suggest = a.suggest.filter((id) => !events.includes(id));
  return `<div class="draw-window">
    <p class="draw-title">Around your ${esc(longDate(a.drawDate))} draw</p>
    <ul class="draw-list">${items.map((t) => `<li>${t}</li>`).join("")}</ul>
    ${suggest.length ? `<p class="draw-notes">${suggest.map((id) => DRAW_NOTES[id]).join(" ")}</p>
    <div class="draw-actions">${suggest.map((id) => `<button type="button" class="btn ins-btn" data-add-context="${esc(id)}">Add “${esc(eventLabel(id))}” to context</button>`).join("")}</div>` : ""}
  </div>`;
}

function watchHTML(rows, around, events) {
  if (!rows.length && !around) return "";
  const sources = [...new Set(rows.map((r) => r.sourceLabel))].join(", ");
  const last = rows.map((r) => r.lastDate).sort().pop();
  const meta = rows.length ? `${esc(sources)} to ${esc(shortDate(last))} · last 7 days against the 28 before` : "";
  return `<div class="ins ins-watch">
    <div class="ins-head"><h2 class="ins-title">Your watch</h2><p class="ins-meta">${meta}</p></div>
    ${around ? drawHTML(around, events) : ""}
    ${rows.length ? `<div class="watch-rows">${rows.map(watchRowHTML).join("")}</div>` : ""}
  </div>`;
}

// ─── Account and devices dialog ──────────────────────────────────────────────

function deviceRowHTML(d) {
  return `<li class="device" data-device="${d.id}">
    <div class="device-main">
      <div class="device-text">
        <p class="device-name">${esc(d.label)}<span class="device-via">${esc(d.via)}</span></p>
        <p class="device-provides">${esc(d.provides)}</p>
      </div>
      <button type="button" class="btn device-import" data-import="${d.id}" aria-label="Import ${esc(d.label)} data">Import</button>
      <input type="file" class="sr-only" tabindex="-1" aria-hidden="true" data-file="${d.id}" accept="${esc(d.accept)}"${d.multiple ? " multiple" : ""}>
    </div>
    <details class="disclosure device-how"><summary>How to export</summary><p>${esc(d.how)}</p></details>
    <div class="device-status" data-status-for="${d.id}" role="status"></div>
  </li>`;
}

function dialogHTML() {
  return `<header class="modal-head">
    <h2 id="account-title">${signInEnabled() ? "Account and devices" : "Devices and settings"}</h2>
    <button type="button" class="icon-btn" data-close aria-label="Close">${CLOSE_SVG}</button>
  </header>
  <p class="privacy-banner">${LOCK_SVG}<span><strong>Read on this device.</strong> Watch exports are reduced to daily values in this tab, never uploaded, and cleared when the tab closes.</span></p>
  <div class="modal-body acct-body">
    ${signInEnabled() ? `<section class="acct-block" aria-labelledby="acct-who-title"><h3 class="acct-h" id="acct-who-title">Account</h3><div id="acct-who"></div></section>` : ""}
    <section class="acct-block" aria-labelledby="acct-dev-title">
      <h3 class="acct-h" id="acct-dev-title">Watches and rings</h3>
      <ul class="device-list">${DEVICES.map(deviceRowHTML).join("")}</ul>
      <p class="acct-fine">Live sync with Garmin Connect, Oura or WHOOP is not part of this preview, so each one reads an export you download. Your watch data shows next to Your Panel.</p>
    </section>
    <section class="acct-block" aria-labelledby="acct-set-title">
      <h3 class="acct-h" id="acct-set-title">Settings</h3>
      <fieldset class="acct-setting">
        <legend>Fitness age compares you with</legend>
        <label><input type="radio" name="norms" value="friend"> <span>US adults, FRIEND registry <span class="acct-fine">(default)</span></span></label>
        <label><input type="radio" name="norms" value="hunt"> <span>Norwegian adults, HUNT study <span class="acct-fine">(a fitter group, so older fitness ages)</span></span></label>
      </fieldset>
    </section>
  </div>`;
}

/**
 * Wire the account button and dialog once. Returns { open, renderSection, purge }.
 * hooks: onDataChange() re-renders the page; onSignOut() clears the app's own personal panel;
 * addContextEvent(id) adds a draw-context tag to the current panel.
 */
export function mountInsights({ accountButton, onDataChange, onSignOut, addContextEvent } = {}) {
  let dlg = null;
  let purgeEpoch = 0;
  const notes = {};
  let panelKey = "";

  function setDeviceStatus(el, html, kind = "") {
    if (!el) return;
    el.innerHTML = html;
    if (kind) el.dataset.kind = kind;
    else delete el.dataset.kind;
  }

  function renderDevices() {
    if (!dlg) return;
    const { sources } = loadWearables();
    for (const d of DEVICES) {
      const el = dlg.querySelector(`[data-status-for="${d.id}"]`);
      const s = sources[d.id];
      if (!s) {
        setDeviceStatus(el, notes[d.id] ? esc(notes[d.id]) : "", notes[d.id] ? "error" : "");
        continue;
      }
      const from = s.from?.slice(0, 4) === s.to?.slice(0, 4) ? shortDate(s.from) : longDate(s.from);
      const span = !s.from || !s.to ? "" : s.from === s.to ? `, ${longDate(s.to)}` : `, ${from} to ${longDate(s.to)}`;
      const nWork = s.workouts.length ? ` · ${s.workouts.length} ${s.workouts.length === 1 ? "workout" : "workouts"}` : "";
      const days = s.days ? `${s.days} ${s.days === 1 ? "day" : "days"}` : "Workouts only";
      const extra = notes[d.id] ? ` · ${esc(notes[d.id])}` : "";
      setDeviceStatus(el, `<span>Connected · ${days}${esc(span)}${nWork}${extra}</span> <button type="button" class="ins-link" data-remove="${d.id}">Remove</button>`, "ok");
    }
  }

  function paintAccountButton() {
    if (!accountButton) return;
    const acct = signInEnabled() ? getAccount() : null;
    const first = acct ? acct.givenName || acct.name.split(" ")[0] : "";
    const label = acct ? first : signInEnabled() ? "Sign in" : "Devices";
    const face = acct?.picture
      ? `<img class="account-avatar" src="${esc(acct.picture)}" alt="" width="22" height="22" referrerpolicy="no-referrer">`
      : acct
        ? `<span class="account-initial" aria-hidden="true">${esc(first.charAt(0).toUpperCase() || "?")}</span>`
        : PERSON_SVG;
    accountButton.innerHTML = `${face}<span class="account-label">${esc(label)}</span>`;
    accountButton.setAttribute(
      "aria-label",
      acct ? `${first}: account and devices` : signInEnabled() ? "Sign in and connect a watch" : "Devices: connect a watch"
    );
    accountButton.dataset.signedIn = acct ? "true" : "false";
  }

  function renderAccount() {
    const host = dlg?.querySelector("#acct-who");
    if (!host) return;
    const acct = getAccount();
    if (acct) {
      const first = acct.givenName || acct.name.split(" ")[0];
      const face = acct.picture
        ? `<img class="account-avatar" src="${esc(acct.picture)}" alt="" width="36" height="36" referrerpolicy="no-referrer">`
        : `<span class="account-initial" aria-hidden="true">${esc(first.charAt(0).toUpperCase() || "?")}</span>`;
      host.innerHTML = `<div class="acct-who">${face}<div class="acct-who-text"><p class="acct-name">${esc(acct.name)}</p><p class="acct-email">${esc(acct.email)}</p></div><button type="button" class="btn" data-sign-out>Sign out</button></div>
        <p class="acct-fine">Signing out clears this tab's results, watch data and notes.</p>`;
      return;
    }
    host.innerHTML = `<p class="acct-lede">Sign in so this device knows it is you. Google confirms who you are; your results and watch data are not sent to Google or anyone else.</p>
      <div class="gsi-host" id="gsi-host"></div><p class="status-line acct-status" id="gsi-status" role="status">Loading Google sign-in…</p>`;
    const gsi = host.querySelector("#gsi-host");
    const status = host.querySelector("#gsi-status");
    renderGoogleButton(gsi, {
      dark: isDark(),
      width: Math.round(Math.min(320, Math.max(220, gsi.clientWidth || 280))),
      onSignedIn: () => {
        paintAccountButton();
        renderAccount();
        onDataChange?.();
      },
      onError: (err) => {
        status.textContent = err.message;
      },
    })
      .then(() => {
        status.textContent = "";
      })
      .catch((err) => {
        status.textContent = err.message;
      });
  }

  async function importInto(id, files) {
    const device = DEVICES.find((d) => d.id === id);
    const el = dlg.querySelector(`[data-status-for="${id}"]`);
    const epoch = purgeEpoch;
    let shown = -1;
    delete notes[id];
    // The picker filter is only a hint; a Garmin file chosen under Oura would be saved with the wrong label.
    const exts = device.accept.split(",");
    const wrong = files.find((f) => !exts.some((x) => f.name.toLowerCase().endsWith(x)));
    if (wrong) {
      setDeviceStatus(el, esc(`${wrong.name} can't be read here. Choose a ${exts.slice(0, -1).join(", ")}${exts.length > 1 ? " or " : ""}${exts.at(-1)} file.`), "error");
      return;
    }
    setDeviceStatus(el, "Reading…");
    try {
      const res = await importWearableFiles(files, {
        onProgress: (f) => {
          const p = Math.floor(f * 10) * 10; // a live region: announce every 10%, not every 1%
          if (p !== shown && epoch === purgeEpoch) {
            shown = p;
            setDeviceStatus(el, `Reading… ${p}%`);
          }
        },
      });
      if (epoch !== purgeEpoch) return; // locked or signed out while reading
      const data = loadWearables();
      data.sources[id] = {
        label: device.label, importedAt: Date.now(), daily: res.daily, workouts: res.workouts,
        hrvMethod: res.hrvMethod, from: res.from, to: res.to, days: res.days,
      };
      if (!writeJson(SS_WEARABLES, data)) throw new Error("This browser could not keep that much data for the session. Try a shorter export.");
      if (res.skipped.length) notes[id] = `skipped ${res.skipped.length} ${res.skipped.length === 1 ? "file" : "files"} with no daily data`;
      renderDevices();
      onDataChange?.();
    } catch (err) {
      if (epoch === purgeEpoch) setDeviceStatus(el, esc(err?.message || "That file could not be read."), "error");
    }
  }

  function removeSource(id) {
    const data = loadWearables();
    delete data.sources[id];
    delete notes[id];
    writeJson(SS_WEARABLES, data);
    renderDevices();
    onDataChange?.();
  }

  function purge() {
    purgeEpoch += 1;
    for (const k of Object.keys(notes)) delete notes[k];
    writeJson(SS_WEARABLES, null);
    writeJson(SS_AGE_EXTRAS, null);
    renderDevices();
  }

  function signOut() {
    signOutGoogle();
    purge();
    onSignOut?.();
    paintAccountButton();
    renderAccount();
    onDataChange?.();
  }

  function ensureDialog() {
    if (dlg) return dlg;
    dlg = document.createElement("dialog");
    dlg.className = "modal insights-modal";
    dlg.id = "account-modal";
    dlg.setAttribute("aria-labelledby", "account-title");
    dlg.innerHTML = dialogHTML();
    document.body.append(dlg);
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) {
        // a click on the backdrop lands on the dialog itself, outside its box
        const r = dlg.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
      }
      if (e.target.closest("[data-close]")) dlg.close();
      const imp = e.target.closest("[data-import]");
      if (imp) dlg.querySelector(`input[data-file="${imp.dataset.import}"]`)?.click();
      const rm = e.target.closest("[data-remove]");
      if (rm) removeSource(rm.dataset.remove);
      if (e.target.closest("[data-sign-out]")) signOut();
    });
    dlg.addEventListener("change", (e) => {
      if (e.target.name === "norms") {
        setFitnessNorms(e.target.value);
        onDataChange?.();
        return;
      }
      const input = e.target.closest("input[data-file]");
      if (!input?.files?.length) return;
      const files = [...input.files];
      input.value = "";
      importInto(input.dataset.file, files);
    });
    return dlg;
  }

  function open() {
    ensureDialog();
    renderDevices();
    const radio = dlg.querySelector(`input[name="norms"][value="${fitnessNorms()}"]`);
    if (radio) radio.checked = true;
    if (!dlg.open) dlg.showModal();
    renderAccount();
  }

  function onSectionSubmit(e) {
    const form = e.target;
    if (!form.matches("[data-vo2-form], [data-age-extras]")) return;
    e.preventDefault();
    const err = form.querySelector(".age-form-error");
    if (form.matches("[data-vo2-form]")) {
      const v = Number(form.elements.vo2.value);
      if (!(v >= 10 && v <= 95)) {
        err.textContent = "Enter a VO₂ max between 10 and 95 mL/kg/min.";
        return;
      }
      const data = loadWearables();
      const today = new Date();
      const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      data.sources.manual = { label: "Entered by you", importedAt: Date.now(), daily: { [iso]: { vo2: Math.round(v * 10) / 10 } }, workouts: [] };
      writeJson(SS_WEARABLES, data);
      onDataChange?.();
      return;
    }
    const next = {};
    for (const x of AGE_EXTRAS) {
      const v = Number(form.elements[x.key]?.value);
      if (!(v >= x.min && v <= x.max)) {
        err.textContent = `Check ${x.label}: expected between ${x.min} and ${x.max} ${x.unit}.`;
        form.elements[x.key]?.focus();
        return;
      }
      next[x.key] = v;
    }
    const all = readJson(SS_AGE_EXTRAS) || {};
    all[panelKey] = next;
    writeJson(SS_AGE_EXTRAS, all);
    onDataChange?.();
  }

  function onSectionClick(e) {
    if (e.target.closest("[data-open-devices]")) open();
    const add = e.target.closest("[data-add-context]");
    if (add) addContextEvent?.(add.dataset.addContext);
    if (e.target.closest("[data-clear-vo2]")) {
      const data = loadWearables();
      delete data.sources.manual;
      writeJson(SS_WEARABLES, data);
      onDataChange?.();
    }
  }

  /** Fill host with Ages and Your watch for the user's own panel; hide it for sample profiles. */
  function renderSection(host, { isUser, panel, key, drawDate = "", events = [] } = {}) {
    if (!host) return;
    if (!isUser || !panel) {
      host.hidden = true;
      host.replaceChildren();
      return;
    }
    panelKey = key || "user";
    if (!host.dataset.wired) {
      host.dataset.wired = "true";
      host.addEventListener("submit", onSectionSubmit);
      host.addEventListener("click", onSectionClick);
    }
    const { sources } = loadWearables();
    const vo2Row = latestVo2(sources);
    const vo2 = vo2Row ? { value: vo2Row.value, sourceLabel: vo2Row.sourceLabel, sourceId: vo2Row.sourceId, lastDate: vo2Row.lastDate } : null;
    const extras = readJson(SS_AGE_EXTRAS)?.[panelKey] || {};
    const ages = ageClocks({ values: panel.values || {}, profile: panel.profile || {}, extras, vo2, nonFasted: events.includes("non_fasted"), norms: fitnessNorms() });
    const { manual: _typed, ...watches } = sources; // a typed-in VO2 max feeds Fitness age only
    host.innerHTML = `<div class="ins-wrap">${agesHTML(ages, extras)}${watchHTML(summariseWearables(watches), aroundDraw(watches, drawDate), events)}</div>`;
    host.hidden = false;
  }

  accountButton?.addEventListener("click", open);
  paintAccountButton();
  return { open, renderSection, purge };
}
