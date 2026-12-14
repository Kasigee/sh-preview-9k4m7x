# Genesis Blood Intelligence · design spec

Contract between `css/labs.css` (done, do not restyle) and the page you are building
(`index.html`, `js/*.js`, including `blood_viz.js`). If you use the element IDs, class names
and `data-*` attributes below exactly, the page is styled. You should not need to write any CSS.
If something seems to need new CSS, it is probably a markup mismatch; check here first.

The stylesheet was rendered against this exact markup in headless Edge: light and dark,
1280 px, 800 px and 390 px, drawer open, both modals open, and the brief printed to PDF from
dark mode. Hover and keyboard focus states were not visually checked.

Contents: 1 Direction · 2 Files and head · 3 Tokens · 4 Vocabulary · 5 Page skeleton ·
6 Components · 7 `blood_viz.js` SVG contract · 8 Behaviour and accessibility · 9 Responsive ·
10 Print · 11 Copy rules · 12 Icons · 13 Acceptance checklist

---

## 1. Direction

**Genesis, December 2026.** The desktop layout retains Pete’s Genesis design, with an ink
sidebar from 1200 px, Jost headings and Inter text. The phone layout keeps its bottom navigation.
Both use the same report summary, sample profile chooser, illustrated welcome and anatomy links.
A segment in the dial represents one reported value. Each status button opens that exact group.
The GP review queue can combine statuses. Urgent notices precede the summary.

The anatomy link shows related structures. On the three hormone results, the Biology panel
distinguishes the producing gland from the regulatory anatomy available in the atlas. Kidney
function links open both kidneys. See `../../ANATOMY_CHECKS.md` for the model limitations.

A Swiss medical monograph, not a dashboard. Porcelain paper, deep ink, hairline rules, one
restrained teal. The page is a ruled document: sections are separated by rules and whitespace,
tables are ruled ribbons, and only three things sit on a white "surface": pattern cards, the
clinical notice, and overlays.

Signature element: the **spectrum track**. A thin ruled band per marker where every reference
zone is drawn pale and only the zone the value falls in is drawn at full strength, with an ink
index mark at the value. Reading down the list, the column of solid segments is the status
summary. Nothing else on the page competes with it.

Rules that hold everywhere:

- Colour means status and nothing else. Teal is for the primary action, links and focus.
- Status is never colour alone. Every status has a glyph shape (circle, diamond, triangle) and a text label.
- Numbers are Geist with tabular figures. Geist Mono is for units, identifiers and metadata only.
- No gradients, glows, blur, glass, emoji, decorative icons, stat boxes with trend arrows, or shadows on in-page elements. Only the drawer and modals carry a soft shadow.
- Detail is collapsed until asked for: `<details>` in cards, tabs in the drawer.

## 2. Files and head

```
v2/app/labs/
  index.html            you
  css/labs.css          done
  fonts/fonts.css       vendored Geist 400-700, Geist Mono 400-500 (do not edit)
  js/…                  you
../assets/brand/        logo-wordmark-light.png, logo-wordmark-dark.png (578×87), favicon-32.png, apple-touch-icon.png
```

`labs.css` starts with `@import url("../fonts/fonts.css")`, which resolves to
`labs/fonts/fonts.css`, whose own `url("geist-…woff2")` paths resolve inside `labs/fonts/`.
Verified loading: Geist 400/500/600 and Geist Mono 400/500 (700 is available but unused).
Do not add any other `@font-face` or web font (the one exception is Jost and Inter in `css/genesis.css`, see section 1). The preload line below is optional.

```html
<!DOCTYPE html>
<html lang="en-AU" data-units="si">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#f6f7f5">
  <title>Genesis Blood Intelligence</title>
  <link rel="icon" type="image/png" sizes="32x32" href="../assets/brand/favicon-32.png">
  <link rel="apple-touch-icon" href="../assets/brand/apple-touch-icon.png">
  <link rel="preload" href="./fonts/geist-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
  <!-- before the stylesheet, so there is no theme flash. Same key as the 3D Atlas (js/main.js). -->
  <script>try { const t = localStorage.getItem('thp-v2-theme'); if (t) document.documentElement.dataset.theme = t; } catch (_) {}</script>
  <link rel="stylesheet" href="./css/labs.css">
</head>
```

With no `data-theme` the page follows the OS setting. The toggle writes `data-theme="light"` or
`"dark"` on `<html>` and saves it under `thp-v2-theme`, so the choice carries to and from the Atlas.

## 3. Tokens

All colour lives in custom properties on `:root`. Never write a colour in markup, inline styles
or SVG attributes; use the classes in section 7 so both themes and print work.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--page` | `#f6f7f5` | `#0e1317` | page ground |
| `--surface` | `#ffffff` | `#151b21` | cards, drawer, modals, row hover |
| `--sunken` | `#eceeeb` | `#1c242b` | segmented track, metric pills |
| `--ink` | `#101418` | `#eef2f1` | primary text, marker line |
| `--ink-2` | `#454e55` | `#aab5ba` | secondary text |
| `--ink-3` | `#5c666d` | `#8d989f` | tertiary text, units |
| `--rule` / `--rule-strong` | `#d5dbd7` / `#aeb8b4` | `#242d34` / `#3a464f` | hairlines |
| `--field-border` | `#7f8a8f` | `#6a7780` | input borders (3:1) |
| `--accent` | `#0f8e80` | `#18a999` | focus ring and graphics only |
| `--link`, `--btn-fill` | `#0a6f63` | `#4cc5b6`, `#18a999` | teal text, primary button |
| `--optimal` / `-bg` / `-fill` | `#1b6a54` / `#e3eee8` / `#4a977e` | `#78cbae` / `#173029` / `#3f9f83` | sage |
| `--watch` / `-bg` / `-fill` | `#7d540c` / `#f4ead5` / `#b98628` | `#e3b869` / `#342a14` / `#b98b37` | ochre |
| `--attention` / `-bg` / `-fill` | `#9c3628` / `#f5e3de` / `#c05c48` | `#f19482` / `#3b211d` / `#cf6652` | terracotta |
| `--critical-banner` | `#8c1c24` | `#9e2028` | critical banner and critical pill only |

`#0f8e80` is 4.0:1 on white, so it is not used for text or as a fill behind white text in light
mode; `--link` and `--btn-fill` are the darker `#0a6f63` (6.1:1).

Measured contrast (WCAG 2.x). Text pairs need 4.5, graphics 3.0. All pass.

| Pair | Light | Dark |
|---|---|---|
| ink on page / surface | 17.2 / 18.5 | 16.6 / 15.4 |
| ink-2 on page / surface / sunken | 7.9 / 8.5 / 7.3 | 8.9 / 8.3 / 7.5 |
| ink-3 on page / surface / sunken | 5.5 / 5.9 / 5.0 | 6.3 / 5.9 / 5.3 |
| link on surface / page | 6.1 / 5.6 | 8.2 / 8.9 |
| primary button text on fill | 6.1 | 5.8 |
| optimal text on its tint / page | 5.5 / 6.0 | 7.3 / 9.7 |
| watch text on its tint / page | 5.6 / 6.2 | 7.6 / 10.1 |
| attention text on its tint / page | 5.7 / 6.6 | 6.5 / 8.3 |
| critical banner text on banner | 9.1 | 7.8 |
| band fills on page (optimal / watch / attention) | 3.3 / 3.0 / 4.0 | 5.8 / 6.1 / 5.1 |
| input border on surface | 3.5 | 3.8 |
| focus ring on page | 3.8 | 6.4 |

The pale (inactive) spectrum bands are below 3:1 by design. They are context; the active band,
the ink marker, the status pill and the value carry the information.

Type: body 15/1.55 Geist 400. Headline `clamp(28px, 3.5vw, 42px)` 600. Section h2 21. Group h3 15.
Marker value 18/500 tabular. Units and metadata 11.5 to 12 Geist Mono. Radii: 4 tags, 6 controls,
8 cards, 10 modal, 999 pills. Page measure 1120 px, gutter 32 / 20 / 16.

## 4. Vocabulary

**Attributes**

| Attribute | On | Values |
|---|---|---|
| `data-theme` | `<html>` | `light`, `dark`, or absent (follow OS) |
| `data-units` | `<html>`; unit buttons; `.unit-equiv > span` | `si`, `us` |
| `data-status` | rows, pills, chips, system pills, pattern cards, index cells, drawer, tallies, `.status-dot`, `.bal-seg`, `.brief-status` | `optimal`, `watch`, `attention`, `critical`, `unknown` |
| `data-band` | `.spx-band`, `.legend-item` | same five values |
| `data-system` | system pills, `.system-group`, `.marker-row`, `.manual-group` | `all` (pill only), `cardiovascular_lipids`, `metabolic_glycemic`, `iron_hematology`, `inflammation`, `kidney_renal`, `liver_hepatobiliary`, `thyroid_stress`, `muscle_bone_micro` |
| `data-tab` | `[role="tab"]` and its `.tab-panel` | drawer: `overview`, `biology`, `clinician`, `sources`. Input modal: `upload`, `paste`, `manual` |
| `data-marker` | `.marker-row`, `button.marker-chip`, manual inputs | marker key |
| `data-filter` | `#marker-filter` buttons | `all`, `attention`, `optimal` |
| `data-persona` | `.chip` in `#persona-switch` | profile key, or `user` |
| `data-state` | `.status-line`; `.preview-row` | `ok`, `error`; `ok`, `converted`, `unmatched` |
| `data-loaded` | `.chip-own` | `true` once the user's panel exists (border goes solid) |
| `data-close` | any button inside a modal | closes that dialog |

**Status mapping.** `optimal` = in the optimal band. `watch` = borderline or sub-optimal but inside
the lab reference interval. `attention` = outside the reference interval. `critical` = triage
threshold crossed (also un-hides the banner). `unknown` = no value or no range for this sex/age.
The "Needs attention" filter means `watch`, `attention` and `critical`.

Short system names for the UI: Heart and lipids · Metabolic · Iron and blood · Inflammation ·
Kidney · Liver · Thyroid and stress · Muscle, bone and micronutrients.

**State hooks you toggle from JS**

| Hook | Where | Meaning |
|---|---|---|
| `.is-open` | `#marker-drawer`, `#drawer-backdrop` | drawer visible |
| `.has-overlay` | `<body>` | scroll lock while the drawer is open |
| `.is-active` | `.spx-band` | band containing the value |
| `.is-dragover` | `#dropzone` | file is being dragged over |
| `.is-start`, `.is-end` | `.spectrum-scale span` | first / last tick: align to the edge instead of centring |
| `aria-pressed` | chips, segmented buttons, system pills, theme toggle | selected |
| `aria-checked` | `role="radio"` buttons in `#profile-sex` | selected |
| `aria-selected` | `[role="tab"]` | active tab |
| `aria-current="true"` | `.marker-row` | row whose dossier is open |
| `hidden` | anything | removed. `[hidden]` is `display:none !important` |

## 5. Page skeleton

Order of `<body>` children is fixed. `#brief-modal` **must be a direct child of `<body>`** (print
depends on it). Repeating parts are shown once, then referred to in section 6.

```html
<body>
<a class="skip-link" href="#main">Skip to results</a>

<header class="topbar" id="topbar">
  <div class="wrap topbar-inner">
    <a class="brand" href="./" aria-label="Genesis Blood Intelligence">
      <img class="brand-wordmark brand-wordmark-light" src="../assets/brand/logo-wordmark-light.png" width="578" height="87" alt="Genesis">
      <img class="brand-wordmark brand-wordmark-dark" src="../assets/brand/logo-wordmark-dark.png" width="578" height="87" alt="Genesis">
      <span class="brand-label">Blood Intelligence</span>
    </a>
    <div class="topbar-actions">
      <div class="segmented" id="unit-toggle" role="group" aria-label="Unit system">
        <button type="button" data-units="si" aria-pressed="true">SI<span class="seg-detail"> · AU/UK</span></button>
        <button type="button" data-units="us" aria-pressed="false">US</button>
      </div>
      <a class="link-quiet" id="atlas-link" href="../">3D Atlas</a>
      <button type="button" class="btn" id="open-brief">Doctor Brief</button>
      <!-- one wrapping span: .btn is a flex row and would space bare text nodes apart -->
      <button type="button" class="btn btn-primary" id="open-input"><span>Enter<span class="btn-detail"> / Upload</span> Labs</span></button>
      <button type="button" class="icon-btn" id="theme-toggle" aria-label="Switch to dark theme">
        <svg class="icon icon-moon" viewBox="0 0 16 16" aria-hidden="true">…</svg>
        <svg class="icon icon-sun" viewBox="0 0 16 16" aria-hidden="true">…</svg>
      </button>
    </div>
  </div>
</header>

<main id="main" class="wrap">

  <!-- 2. Synthesis band -->
  <section class="synthesis" id="synthesis" aria-labelledby="synthesis-headline">
    <div class="persona-bar">
      <div class="persona-switch" id="persona-switch" role="group" aria-label="Sample profiles">
        <button type="button" class="chip" data-persona="…" aria-pressed="true">Endurance athlete</button>
        <!-- three more sample chips -->
        <button type="button" class="chip chip-own" data-persona="user" aria-pressed="false">Your Panel</button>
      </div>
      <p class="persona-context" id="persona-context"><span>Female</span><span>34 y</span><span>Fasting sample</span></p>
    </div>

    <h1 class="headline" id="synthesis-headline">Mostly in balance. Iron and lipids are worth a conversation.</h1>
    <p class="synthesis-line" id="synthesis-line">
      <span class="tally" data-status="optimal"><b>14</b> balanced</span>
      <span class="tally" data-status="watch"><b>4</b> worth watching</span>
      <span class="tally" data-status="attention"><b>2</b> flagged for clinician review</span>
    </p>

    <div class="critical-alert-banner" id="critical-alert" role="alert" hidden>
      <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">…alert…</svg>
      <p class="critical-title">One result is in a range that needs prompt medical review</p>
      <p class="critical-body">Potassium is 6.4 mmol/L. Contact your doctor or an urgent care service today. If you feel unwell, call 000.</p>
      <div class="marker-links"><button type="button" class="marker-chip" data-marker="potassium" data-status="critical">Potassium <b>6.4</b></button></div>
    </div>

    <details class="clinical-notice disclosure" id="clinical-notice">
      <summary><span class="notice-label">Clinical notice</span><span class="notice-summary">Educational reading of your results. It does not diagnose, and it does not replace your doctor.</span></summary>
      <div class="notice-body"><p>…</p></div>
    </details>

    <nav class="systems-strip" id="systems-strip" aria-label="Body systems">
      <button type="button" class="system-pill system-pill-all" data-system="all" aria-pressed="true">
        <span class="system-name">All systems</span>
        <svg class="balance-bar" …>…</svg>
        <span class="system-count">20 markers</span>
      </button>
      <button type="button" class="system-pill" data-system="iron_hematology" data-status="attention" aria-pressed="false">
        <span class="system-name">Iron and blood</span>
        <svg class="balance-bar" …>…</svg>
        <span class="system-count"><b>2</b> of 3 to review</span>   <!-- or: All 2 balanced -->
      </button>
      <!-- eight system pills in total, in the order of section 4 -->
    </nav>
  </section>

  <!-- 3. Patterns and derived indices -->
  <section class="section" id="patterns" aria-labelledby="patterns-title">
    <header class="section-head"><h2 id="patterns-title">Patterns across markers</h2><p class="section-meta">3 connections found in this panel</p></header>
    <div class="pattern-grid" id="pattern-list">
      <article class="pattern-card" data-pattern="…" data-status="attention">
        <div class="pattern-meta"><span>Iron and blood · 3 markers</span><span class="status-pill" data-status="attention">Attention</span></div>
        <h3 class="pattern-title">Iron stores look low while haemoglobin holds</h3>
        <p class="pattern-summary">One or two sentences.</p>
        <div class="marker-links">
          <button type="button" class="marker-chip" data-marker="ferritin" data-status="attention">Ferritin <b>18</b></button>
        </div>
        <details class="pattern-mechanism disclosure">
          <summary>How these connect</summary>
          <div class="mechanism-body"><p>…</p></div>
        </details>
      </article>
    </div>
    <dl class="indices" id="indices-ribbon">
      <div class="index-cell" data-index="homa_ir" data-status="optimal">
        <dt class="index-name"><span class="status-dot" data-status="optimal"></span>HOMA-IR</dt>
        <dd class="index-value">1.4</dd>                       <!-- unit, if any: <small>mL/min/1.73m²</small> -->
        <dd class="index-note">Insulin resistance estimate</dd>
      </div>
      <!-- tyg, tg_hdl, ast_alt, egfr -->
    </dl>
  </section>

  <!-- 4. Marker rows -->
  <section class="section" id="markers" aria-labelledby="markers-title">
    <header class="section-head"><h2 id="markers-title">Every marker</h2><p class="section-meta" id="markers-meta">20 measured · grouped by body system</p></header>
    <div class="marker-toolbar" id="marker-toolbar">
      <div class="segmented" id="marker-filter" role="group" aria-label="Filter markers">
        <button type="button" data-filter="all" aria-pressed="true">All<span class="count">20</span></button>
        <button type="button" data-filter="attention" aria-pressed="false">Needs attention<span class="count">6</span></button>
        <button type="button" data-filter="optimal" aria-pressed="false">Optimal<span class="count">14</span></button>
      </div>
      <label class="search-field"><span class="sr-only">Search markers</span>
        <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">…search…</svg>
        <input type="search" id="marker-search" placeholder="Search markers" autocomplete="off">
      </label>
    </div>
    <div id="marker-groups">
      <section class="system-group" id="group-iron_hematology" data-system="iron_hematology">
        <header class="group-head"><h3>Iron and blood</h3><span class="group-meta">3 markers · 2 to review</span></header>
        <ul class="marker-list">
          <li>
            <button type="button" class="marker-row" data-marker="ferritin" data-status="attention" data-system="iron_hematology"
                    aria-haspopup="dialog" aria-controls="marker-drawer">
              <span class="marker-id"><span class="marker-name">Ferritin</span><span class="marker-sub">Stored iron reserve</span></span>
              <span class="marker-reading"><span class="marker-value">18</span><span class="marker-unit">µg/L</span></span>
              <span class="spectrum-slot" aria-hidden="true"><svg class="spectrum" …>…</svg></span>
              <span class="status-pill" data-status="attention">Attention</span>
              <span class="marker-cue" aria-hidden="true"><span>Inspect</span><svg class="icon" viewBox="0 0 16 16">…arrow-right…</svg></span>
            </button>
          </li>
        </ul>
      </section>
    </div>
    <p class="empty-state" id="marker-empty" hidden>No markers match that search.</p>
  </section>

  <footer class="page-foot"><p>…short disclaimer…</p></footer>
</main>

<!-- 5. Dossier drawer. No `hidden` attribute on these two: visibility is the .is-open class. -->
<div class="drawer-backdrop" id="drawer-backdrop"></div>
<aside class="drawer" id="marker-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title"
       aria-hidden="true" inert tabindex="-1" data-status="attention">
  <div class="drawer-bar">
    <button type="button" class="icon-btn" id="drawer-prev" aria-label="Previous marker">…chevron-left…</button>
    <button type="button" class="icon-btn" id="drawer-next" aria-label="Next marker">…chevron-right…</button>
    <span class="drawer-position" id="drawer-position">3 of 20</span>
    <button type="button" class="icon-btn drawer-close" id="drawer-close" aria-label="Close"><kbd>Esc</kbd>…close…</button>
  </div>
  <div class="drawer-scroll" id="drawer-scroll">
    <header class="drawer-summary">
      <p class="drawer-system" id="drawer-system">Iron and blood</p>
      <h2 class="drawer-title" id="drawer-title">Ferritin</h2>
      <p class="drawer-sub" id="drawer-sub">Stored iron reserve</p>
      <div class="drawer-reading">
        <span class="drawer-value" id="drawer-value">18</span><span class="drawer-unit" id="drawer-unit">µg/L</span>
        <span class="status-pill status-pill-lg" id="drawer-status" data-status="attention">Attention · below reference</span>
      </div>
      <span class="unit-equiv" id="drawer-equiv">
        <span data-units="si"><i>SI</i>18 µg/L</span><span data-units="us"><i>US</i>18 ng/mL</span>
      </span>
      <div class="spectrum-zoom" id="drawer-spectrum">
        <span class="spectrum-flag" style="--x:7">18</span>
        <svg class="spectrum spectrum-lg" …>…</svg>
        <div class="spectrum-scale"><span class="is-start" style="--x:0">0</span><span style="--x:12">30</span><span style="--x:62">150</span><span style="--x:80">200</span></div>
        <div class="spectrum-legend">
          <span class="legend-item" data-band="optimal">Optimal</span>
          <span class="legend-item" data-band="watch">Watch</span>
          <span class="legend-item" data-band="attention">Attention</span>
        </div>
      </div>
    </header>

    <div class="tabs" role="tablist" id="drawer-tabs" aria-label="Dossier sections">
      <button type="button" role="tab" id="tab-overview"  data-tab="overview"  aria-controls="panel-overview"  aria-selected="true">Overview</button>
      <button type="button" role="tab" id="tab-biology"   data-tab="biology"   aria-controls="panel-biology"   aria-selected="false" tabindex="-1">Biology and evidence</button>
      <button type="button" role="tab" id="tab-clinician" data-tab="clinician" aria-controls="panel-clinician" aria-selected="false" tabindex="-1">Clinician questions</button>
      <button type="button" role="tab" id="tab-sources"   data-tab="sources"   aria-controls="panel-sources"   aria-selected="false" tabindex="-1">Sources</button>
    </div>
    <section class="tab-panel" role="tabpanel" id="panel-overview"  data-tab="overview"  aria-labelledby="tab-overview">…6.6…</section>
    <section class="tab-panel" role="tabpanel" id="panel-biology"   data-tab="biology"   aria-labelledby="tab-biology" hidden>…</section>
    <section class="tab-panel" role="tabpanel" id="panel-clinician" data-tab="clinician" aria-labelledby="tab-clinician" hidden>…</section>
    <section class="tab-panel" role="tabpanel" id="panel-sources"   data-tab="sources"   aria-labelledby="tab-sources" hidden>…</section>
  </div>
</aside>

<!-- 6. Input modal -->
<dialog class="modal" id="input-modal" aria-labelledby="input-title">
  <header class="modal-head">
    <h2 id="input-title">Enter or upload lab results</h2>
    <button type="button" class="icon-btn" data-close aria-label="Close">…close…</button>
  </header>
  <p class="privacy-banner" id="privacy-banner">
    <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">…lock…</svg>
    <span><strong>Runs 100% locally in your browser.</strong> Your pathology data never leaves your device.</span>
  </p>
  <div class="tabs" role="tablist" id="input-tabs" aria-label="Ways to add results">
    <button type="button" role="tab" id="input-tab-upload" data-tab="upload" aria-controls="input-panel-upload" aria-selected="true">Upload CSV / JSON</button>
    <button type="button" role="tab" id="input-tab-paste"  data-tab="paste"  aria-controls="input-panel-paste"  aria-selected="false" tabindex="-1">Paste report text</button>
    <button type="button" role="tab" id="input-tab-manual" data-tab="manual" aria-controls="input-panel-manual" aria-selected="false" tabindex="-1">Manual entry and profile</button>
  </div>
  <div class="modal-body">
    <section class="tab-panel" role="tabpanel" id="input-panel-upload" data-tab="upload" aria-labelledby="input-tab-upload">…6.7…</section>
    <section class="tab-panel" role="tabpanel" id="input-panel-paste"  data-tab="paste"  aria-labelledby="input-tab-paste" hidden>…</section>
    <section class="tab-panel" role="tabpanel" id="input-panel-manual" data-tab="manual" aria-labelledby="input-tab-manual" hidden>…</section>
  </div>
  <footer class="modal-foot">
    <span class="status-line" id="input-status" role="status"></span>
    <button type="button" class="btn" data-close>Cancel</button>
    <button type="button" class="btn btn-primary" id="apply-labs">Analyse panel</button>
  </footer>
</dialog>

<!-- 7. Doctor brief. Direct child of <body>. -->
<dialog class="modal modal-wide" id="brief-modal" aria-labelledby="brief-title">
  <header class="modal-head">
    <h2 id="brief-title">Doctor visit brief</h2>
    <button type="button" class="btn" id="copy-brief">Copy text</button>
    <button type="button" class="btn btn-primary" id="print-brief">Print or save PDF</button>
    <button type="button" class="icon-btn" data-close aria-label="Close">…close…</button>
  </header>
  <div class="modal-body">
    <article class="brief" id="brief-sheet">…6.8…</article>
  </div>
</dialog>

<script type="module" src="./js/…"></script>
</body>
```

## 6. Components

### 6.1 Topbar

Sticky, 56 px, solid page colour, one hairline underneath. The wordmark is 15 px tall. "Blood
Intelligence" is the only tracked uppercase label in the product; it echoes the "Foundation Labs"
line of the brand sheet. Do not add other uppercase eyebrow labels anywhere.

`.btn` (36 px, hairline), `.btn-primary` (teal fill), `.icon-btn` (36 px square, no border),
`.link-quiet`, `.segmented` (pill group; pressed button is ink on paper). Use them as-is in
modals too.

### 6.2 Synthesis band

- **Personas.** Four `.chip` samples plus `.chip-own`. Until the user has loaded results,
  "Your Panel" has a dashed border and clicking it opens the input modal. After a successful
  load set `data-loaded="true"` and select it.
- **Context readout.** `.persona-context` spans are joined with a middle dot by CSS. Keep to
  three short facts (sex, age, sample state).
- **Headline.** One or two short sentences, generated from the tallies. Max width 24ch, so keep
  it under about 60 characters. Sentence case, full stop.
- **Synthesis line.** Three `.tally` spans; omit a tally whose count is zero.
- **Critical banner.** `hidden` unless at least one marker is `critical`. It is the only place
  the deep crimson fill appears, apart from the critical status pill. Give the plain action
  first, then the marker chips.
- **Clinical notice.** Always present, closed by default, `<details>`. One-line summary, full
  text inside.
- **Systems strip.** Nine cells in a ruled row: "All systems" plus the eight systems. A cell is
  a toggle: pressing a system sets it `aria-pressed="true"` (all others false), filters the
  marker list to that group and scrolls to `#markers`; pressing "All systems" resets. A system
  with no markers in the panel is rendered `disabled` with "Not measured" as its count.
  `data-status` on the cell is the worst status in that system and colours the count number.

### 6.3 Pattern cards

Two or three cards, never more; if more rules fire, show the three highest severity. Card order:
meta line with status pill, title (a finding, not a category), one-paragraph summary, marker
chips, collapsed mechanism. `button.marker-chip[data-marker]` opens that marker's dossier.
If no cross-marker pattern fires, hide `#pattern-list` and keep the indices ribbon.

### 6.4 Derived indices ribbon

A `<dl>` of five cells: HOMA-IR, TyG index, TG / HDL, AST / ALT, eGFR (CKD-EPI 2021). Each cell:
name with status dot, value, one-line note (what it estimates, or the threshold, e.g. "Optimal
below 2.0"). If an input is missing, keep the cell, set `data-status="unknown"`, show an en dash
as the value and say what is missing in the note ("Needs fasting insulin"). No trend arrows, no
deltas, no sparkline.

### 6.5 Marker rows

One `<button class="marker-row">` per marker inside `ul.marker-list > li`. Five parts, always in
this order: `.marker-id`, `.marker-reading`, `.spectrum-slot`, `.status-pill`, `.marker-cue`.

- `.marker-sub` is four to six plain words: what the marker is, not what the result means.
- `.marker-value` is formatted in the active unit system, without trailing zeros beyond the
  marker's normal precision. `.marker-unit` is the unit string.
- Pill text is one or two words: Optimal, Watch, Attention, Critical, Not measured.
- Give each row an accessible name that reads well, for example
  `aria-label="Ferritin, 18 micrograms per litre, attention. Open dossier."`. The spectrum and
  cue are `aria-hidden`.
- Group heads stick under the topbar while their group scrolls.
- Filtering: set `hidden` on non-matching `<li>`; set `hidden` on a `.system-group` with no
  visible rows; show `#marker-empty` when nothing matches. Update the `.count` spans.
- Search matches name, subtitle, aliases and system name, case-insensitive, on `input`.

### 6.6 Dossier drawer

`.drawer-bar` stays fixed; everything else scrolls inside `.drawer-scroll`, with the tab strip
sticking to the top of that scroller. On open, scroll `.drawer-scroll` to the top and move focus
to the drawer. Prev/next walk the currently visible (filtered) rows in page order and wrap is
off: disable the button at either end.

Set `data-status` on `#marker-drawer` to the marker's status. The reading shows the value in the
active units; `.unit-equiv` always shows both, and CSS inks whichever matches
`<html data-units>`. When the two units are numerically identical, still show both.

Tab labels are short so four fit in 540 px: **Overview · Biology and evidence · Clinician
questions · Sources**. This is a deliberate shortening of the brief's longer names
("Overview & Meaning", "Biology & Mined Evidence", "Sources & Notice"), which overflow the sheet;
the strip scrolls sideways on narrow phones, so call `scrollIntoView({inline:'nearest'})` on the
selected tab.

Every panel is a stack of `.dossier-block` sections (hairline between them). Block heading is
`h4.block-title`.

**Tab 1, overview**

```html
<div class="dossier-block">
  <p class="interpretation">Band-specific reading in two or three sentences.</p>
</div>
<div class="dossier-block">
  <h4 class="block-title">What this may mean</h4>
  <ul class="plain-list">
    <li><strong>Dietary pattern.</strong> Non-diagnostic possibility, one sentence.</li>
  </ul>
</div>
<div class="dossier-block">
  <div class="worry-card" id="worry-card">
    <h4 class="worry-title">Before you worry</h4>
    <p class="worry-intro">Results shift for ordinary reasons. Check these before reading too much into one number.</p>
    <ul class="factor-list">
      <li class="factor"><span class="factor-name">Hydration</span><span class="factor-note">One line specific to this marker.</span></li>
      <!-- Recent heavy training · Fasting · Time of day · Biotin supplements · Acute illness -->
    </ul>
  </div>
</div>
```

Show only the pre-analytical factors that apply to the marker, in the order above. The card is
the one teal-tinted block in the drawer; do not tint anything else.

**Tab 2, biology and mined evidence**

```html
<div class="dossier-block">
  <dl class="kv">
    <dt>Organ system</dt><dd>Liver <span class="tag">UBERON:0002107</span></dd>
    <dt>Gene</dt><dd>LDLR <span class="tag">HGNC:6547</span></dd>
    <dt>Protein</dt><dd>LDL receptor <span class="tag">UniProt P01130</span></dd>
    <dt>Structure</dt><dd><span class="tag">PDB 1N7D</span></dd>
  </dl>
  <p class="prose">UniProt function summary, two sentences at most.</p>
</div>
<div class="dossier-block">
  <h4 class="block-title">Reactome pathways</h4>
  <ul class="evidence-list">
    <li><span class="evidence-name">LDL clearance<span class="evidence-id">R-HSA-8964038</span></span><span class="metric-pill">FDR 3.2e-9</span></li>
  </ul>
</div>
<div class="dossier-block">
  <h4 class="block-title">Open Targets disease associations</h4>
  <p class="block-note">Population biology link, not a diagnosis.</p>
  <ul class="evidence-list">
    <li><span class="evidence-name">Familial hypercholesterolaemia</span><span class="metric-pill">score 0.89</span></li>
  </ul>
</div>
<div class="dossier-block">
  <h4 class="block-title">ChEMBL drug classes</h4>
  <div class="tag-row"><span class="tag">Statins</span><span class="tag">PCSK9 inhibitors</span></div>
</div>
<div class="dossier-block">
  <div class="cascade-card">
    <h4 class="block-title">Dysfunction cascade</h4>
    <ol class="cascade"><li><strong>Fewer LDL receptors</strong> on liver cells slow clearance.</li></ol>
    <div class="axis"><span class="axis-label">Inter-organ axis</span><span class="tag">Liver</span><span class="tag">Blood</span><span class="tag">Artery wall</span></div>
  </div>
  <a class="btn btn-primary btn-block cta-atlas" id="atlas-cta" href="../?organ=…">Explore liver in 3D Atlas <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">…arrow-right…</svg></a>
</div>
```

FDR and score pills show the real mined number. If a value is not in the data, omit the pill;
never print a placeholder. A `.tag` may be an `<a>` to the source record (opens in a new tab,
`rel="noopener"`). Omit a whole block when its data is absent. The `.cascade` is a real sequence,
so it is numbered; `.axis` tags are joined by arrows in CSS.

**Tab 3, clinician questions**

```html
<div class="dossier-block">
  <h4 class="block-title">Questions for your GP</h4>
  <ol class="question-list"><li>Question written in the first person.</li></ol>
</div>
<div class="dossier-block">
  <h4 class="block-title">Commonly paired follow-up labs</h4>
  <div class="marker-links">
    <button type="button" class="marker-chip" data-marker="tsh" data-status="optimal">TSH <b>1.8</b></button>  <!-- in this panel: opens it -->
    <span class="marker-chip">ApoB</span>                                                                        <!-- not measured: plain, no glyph -->
  </div>
</div>
<div class="dossier-block">
  <h4 class="block-title">Modifiable levers</h4>
  <ul class="lever-list">
    <li><span class="lever-name">Soluble fibre</span><span class="lever-note">One line.</span><span class="tag">RCT evidence</span></li>
  </ul>
</div>
```

**Tab 4, sources and notice**

```html
<div class="dossier-block">
  <h4 class="block-title">Where this comes from</h4>
  <div class="provenance">
    <a class="source-badge" href="https://reactome.org/" target="_blank" rel="noopener"><span class="source-name">Reactome</span><span class="source-meta">v90 · mined 2026-11</span></a>
    <!-- Open Targets · ChEMBL · UniProt · HGNC · UBERON · RCSB PDB; version and mined date from the data file -->
  </div>
</div>
<div class="dossier-block">
  <h4 class="block-title">Clinical notice</h4>
  <div class="disclaimer"><p>Full disclaimer text.</p></div>
</div>
```

### 6.7 Input modal

Native `<dialog>` opened with `showModal()`. Privacy banner sits above the tabs and is visible on
every tab. Panels:

```html
<!-- upload -->
<label class="dropzone" id="dropzone">
  <svg class="icon" viewBox="0 0 16 16" aria-hidden="true">…upload…</svg>
  <span class="dropzone-title">Drop a CSV or JSON file here</span>
  <span class="dropzone-hint">or choose a file from your device</span>
  <input class="sr-only" type="file" id="file-input" accept=".csv,.json,text/csv,application/json">
</label>
<div class="panel-actions">
  <button type="button" class="btn" id="load-sample-csv">Load sample CSV</button>
  <span class="status-line" id="upload-status" role="status" data-state="ok">sample_panel.csv · 20 markers read</span>
</div>

<!-- paste -->
<label class="field-label" for="paste-text">Pathology report text</label>
<textarea class="textarea" id="paste-text" spellcheck="false" placeholder="Paste the results section of your report"></textarea>
<div class="panel-actions">
  <button type="button" class="btn" id="load-au-example">Load AU example</button>
  <span class="status-line" id="paste-status" role="status">2 of 3 lines recognised</span>
</div>
<div class="parse-preview" id="parse-preview" aria-live="polite">
  <h3 class="preview-title">Recognised markers<span class="count" id="parse-count">2</span></h3>
  <ul class="preview-list" id="preview-list">
    <li class="preview-row" data-state="ok"><span class="preview-name">Ferritin</span><span class="preview-raw">18 ug/L</span><span class="preview-arrow">=</span><span class="preview-value">18 µg/L</span></li>
    <li class="preview-row" data-state="converted"><span class="preview-name">Glucose</span><span class="preview-raw">92 mg/dL</span><span class="preview-arrow">→</span><span class="preview-value">5.1 mmol/L</span></li>
    <li class="preview-row" data-state="unmatched"><span class="preview-name">Comment: haemolysed</span><span class="preview-raw"></span><span class="preview-arrow"></span><span class="preview-value">not recognised</span></li>
  </ul>
  <p class="preview-empty" id="preview-empty" hidden>Nothing recognised yet.</p>
</div>

<!-- manual -->
<fieldset class="profile-fields">
  <legend>Profile</legend>
  <div>
    <span class="field-label" id="sex-label">Sex used for reference ranges</span>
    <div class="segmented" id="profile-sex" role="radiogroup" aria-labelledby="sex-label">
      <button type="button" role="radio" data-sex="female" aria-checked="true">Female</button>
      <button type="button" role="radio" data-sex="male" aria-checked="false">Male</button>
    </div>
  </div>
  <div><label class="field-label" for="profile-age">Age</label><input class="input" id="profile-age" type="number" inputmode="numeric" min="18" max="110"></div>
</fieldset>
<div id="manual-fields">
  <fieldset class="manual-group" data-system="cardiovascular_lipids">
    <legend>Heart and lipids</legend>
    <div class="manual-grid">
      <label class="manual-field"><span class="manual-name">LDL cholesterol</span>
        <input type="number" inputmode="decimal" step="any" min="0" name="ldl_c" data-marker="ldl_c">
        <span class="manual-unit">mmol/L</span></label>
    </div>
  </fieldset>
</div>
```

The paste preview updates live as the user types (debounce about 150 ms). `data-state="converted"`
marks a row whose unit was converted into the active system; the arrow turns teal. Manual fields
show the active unit system; switching units converts values already typed. `#apply-labs` is
`disabled` until at least one marker is recognised. Errors go in `#input-status` with
`data-state="error"`, in words that say what to fix.

### 6.8 Doctor brief

```html
<article class="brief" id="brief-sheet">
  <header class="brief-head">
    <div>
      <h1 class="brief-title">Blood panel summary for clinical review</h1>
      <p class="brief-meta" id="brief-meta">Prepared 4 Dec 2026 · Female, 34 y · SI units · fasting</p>
    </div>
    <img class="brief-logo brand-wordmark-light" src="../assets/brand/logo-wordmark-light.png" alt="Genesis">
    <img class="brief-logo brand-wordmark-dark" src="../assets/brand/logo-wordmark-dark.png" alt="">
  </header>
  <section class="brief-section" id="brief-summary"><h2>Summary</h2><p>…</p></section>
  <section class="brief-section" id="brief-flagged">
    <h2>Flagged findings</h2>
    <table class="brief-table">
      <thead><tr><th>Marker</th><th>Result</th><th>Reference</th><th>Status</th></tr></thead>
      <tbody>
        <tr><td>Ferritin</td><td class="num">18 µg/L</td><td class="num">30 to 200</td>
            <td><span class="brief-status" data-status="attention"><span class="status-dot" data-status="attention"></span>Low</span></td></tr>
      </tbody>
    </table>
  </section>
  <section class="brief-section" id="brief-indices"><h2>Derived indices</h2><table class="brief-table">…same four columns…</table></section>
  <section class="brief-section" id="brief-questions"><h2>Questions I would like to discuss</h2><ol class="brief-questions"><li>…</li></ol></section>
  <footer class="brief-disclaimer" id="brief-disclaimer">…</footer>
</article>
```

Both tables use the same four columns in the same order (the layout is fixed-width so they line
up). Status text must stand alone without colour: "Low", "Borderline high", "High", "Critical
high", "Optimal". Flagged findings lists `watch`, `attention` and `critical` markers, worst
first. Questions: at most six, taken from the flagged markers. Keep the whole brief to one A4
page: if flagged findings exceed twelve rows, list the twelve worst and add a "plus n more" line.

## 7. `blood_viz.js` SVG contract

Two pure functions that return SVG markup strings. No colours, no inline styles, no `<text>`,
no `<circle>`, no `<path>`.

**Coordinate system, both graphics.** `viewBox="0 0 100 H"` with `preserveAspectRatio="none"`.
x is the position in percent of the displayed range (0 to 100). y is in CSS pixels, because CSS
fixes the element height to H and stretches only the width. Strokes do not distort
(`vector-effect: non-scaling-stroke` is set in CSS). Because of the horizontal stretch, emit
only `<rect>` and vertical `<line>` elements.

### 7.1 Spectrum

| | Row | Drawer |
|---|---|---|
| Root | `<svg class="spectrum" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">` | `<svg class="spectrum spectrum-lg" viewBox="0 0 100 44" preserveAspectRatio="none" aria-hidden="true">` |
| CSS height | 24 px | 44 px |
| Track and bands | `y="9" height="6"` | `y="16" height="12"` |
| Marker line | `y1="3" y2="21"` | `y1="6" y2="38"` |

Children, in this paint order:

```html
<rect class="spx-track" x="0" y="9" width="100" height="6"/>
<rect class="spx-band" data-band="attention" x="0"  y="9" width="12" height="6"/>
<rect class="spx-band" data-band="watch"     x="12" y="9" width="14" height="6"/>
<rect class="spx-band is-active" data-band="optimal" x="26" y="9" width="36" height="6"/>
<rect class="spx-band" data-band="watch"     x="62" y="9" width="18" height="6"/>
<rect class="spx-band" data-band="attention" x="80" y="9" width="20" height="6"/>
<line class="spx-gap" x1="12" x2="12" y1="9" y2="15"/>   <!-- one per internal band boundary -->
<line class="spx-marker-halo" x1="41" x2="41" y1="3" y2="21"/>
<line class="spx-marker"      x1="41" x2="41" y1="3" y2="21"/>
```

- Bands are contiguous and together cover 0 to 100. Exactly one band has `is-active`: the one
  containing the value. Inactive bands are drawn at `--spx-rest` opacity by CSS.
- `.spx-gap` lines are painted in the background colour to separate bands with a 2 px gap that
  stays 2 px at any width. They read `--spx-gap`, which CSS sets from the row's `--row-bg`
  (so it follows hover) and from `--surface` in the drawer. Do not set it yourself.
- `.spx-marker-halo` is the same line, 6 px, in the background colour; it keeps the ink marker
  legible on any band. Always emit both, halo first.
- Optional, drawer only: `<line class="spx-ref" …>` is reserved for a horizontal lab
  reference-interval bracket at `y1="33" y2="33"` from the low to the high limit.
- Range mapping: map the displayed range `[min, max]` to 0..100 linearly, where the range runs
  from below the lowest band edge to above the highest (pad the outer bands so each is at least
  8 units wide). Clamp the marker x to 1.5..98.5 so an extreme value stays visible.
- No value: emit track and bands with no `is-active`, no gaps removed, no marker.

**Drawer extras are HTML, not SVG** (text would be stretched inside the SVG). Position with the
`--x` custom property, a unitless number 0..100, set inline:

```html
<span class="spectrum-flag" style="--x:41">4.8</span>             <!-- value flag above the marker; clamp --x to 6..94 -->
<div class="spectrum-scale">
  <span class="is-start" style="--x:0">3.0</span>                 <!-- left edge tick: add .is-start -->
  <span style="--x:26">3.9</span><span style="--x:62">5.4</span>  <!-- one tick per band boundary, in active units -->
  <span class="is-end" style="--x:100">7.0</span>                 <!-- right edge tick: add .is-end -->
</div>
```

Drop a tick if it would sit closer than 9 units to its neighbour. `--x` inline is the only
inline style allowed in the app.

### 7.2 System balance bar

```html
<svg class="balance-bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true">
  <rect class="bal-track" x="0" y="0" width="100" height="6"/>
  <rect class="bal-seg" data-status="optimal"   x="0"  y="0" width="50" height="6"/>
  <line class="spx-gap" x1="50" x2="50" y1="0" y2="6"/>
  <rect class="bal-seg" data-status="watch"     x="50" y="0" width="25" height="6"/>
  <line class="spx-gap" x1="75" x2="75" y1="0" y2="6"/>
  <rect class="bal-seg" data-status="attention" x="75" y="0" width="25" height="6"/>
</svg>
```

Segment width is that status's share of the system's measured markers. Order is always optimal,
watch, attention, critical. Skip zero-width segments and do not emit a gap line at x=100. A
system with nothing measured gets the track only. The bar is decorative (`aria-hidden`); the
`.system-count` text carries the same information.

### 7.3 Custom properties the graphics read

| Property | Set by | Meaning |
|---|---|---|
| `--st-fill` | CSS, from `data-band` / `data-status` | fill of a band or segment |
| `--spx-track` | CSS token | track behind the bands |
| `--spx-rest` | CSS token (0.30 light, 0.34 dark) | opacity of inactive bands |
| `--spx-gap` | CSS, from context | background colour for gaps and halo |
| `--row-bg` | CSS on `.marker-row` | row ground; changes on hover |
| `--x` | **JS, inline** on `.spectrum-flag` and `.spectrum-scale span` | horizontal position 0..100 |

## 8. Behaviour and accessibility

- **Theme.** `#theme-toggle` flips `data-theme`, saves `thp-v2-theme`, and updates its
  `aria-label` ("Switch to light theme" / "Switch to dark theme"). CSS swaps the sun and moon
  icons and the wordmark.
- **Units.** `#unit-toggle` sets `<html data-units>`, updates `aria-pressed`, re-renders values,
  scales and manual fields, and saves the choice. Default `si`.
- **Drawer open.** Add `.is-open` to `#marker-drawer` and `#drawer-backdrop`, add `.has-overlay`
  to `<body>`, remove `inert` and set `aria-hidden="false"` on the drawer, set
  `aria-current="true"` on the row, focus the drawer. Trap Tab inside it.
- **Drawer close.** `Esc`, `#drawer-close`, or a click on `#drawer-backdrop`. Reverse the above
  and return focus to the row that opened it. Left and right arrow keys step prev/next when
  focus is not in a tab strip or a text field. Never navigate or reload; reflect the open marker
  in `location.hash` (`#marker=ferritin`) so a dossier can be linked and Back closes it.
- **Tabs** (drawer and input modal). WAI-ARIA tabs: only the selected tab has `tabindex="0"`;
  Left/Right move and activate, Home/End jump. Switching sets `aria-selected` and toggles
  `hidden` on panels. Opening a different marker keeps the current tab.
- **Modals.** `dialog.showModal()` for `#open-input` and `#open-brief`; the browser provides
  focus trap, `Esc` and the backdrop. Close on `[data-close]` and on a click on the dialog
  element itself (the backdrop area). Put `autofocus` on the first tab of the input modal and on
  `#print-brief`, so the close button does not take the initial focus ring.
- **Brief.** Rebuild `#brief-sheet` whenever results, units or profile change, and again on the
  `beforeprint` event, so Ctrl+P from the main page prints a current brief even though the
  dialog is closed. `#print-brief` calls `window.print()`.
- **Focus.** Global ring is 2 px `--accent`, offset 2 px (inset on rows, tabs and system pills).
  Do not remove outlines. Everything interactive is a real `<button>`, `<a>`, `<summary>` or form
  control.
- **Live regions.** `#critical-alert` is `role="alert"`. Status lines are `role="status"`.
  `#parse-preview` is `aria-live="polite"`.
- **Motion.** Drawer slides 300 ms, backdrop fades 240 ms, hover 150 ms. All of it collapses
  under `prefers-reduced-motion`. Do not add entrance animations, counters or scroll effects.
- **Targets.** Controls are 36 px tall on desktop, chips and inputs grow to 36 to 44 px on
  phones. Inputs are 16 px on phones so iOS does not zoom.

## 9. Responsive rules

| Region | Desktop (> 960) | ≤ 960 px | ≤ 640 px |
|---|---|---|---|
| Gutter | 32 | 20 | 16 |
| Topbar | one 56 px row | brand label, " · AU/UK" and " / Upload" hidden | two 48 px rows; brand row scrolls away, action row (units, Doctor Brief, Enter Labs) stays stuck |
| Persona chips | wrap | wrap | one line, scrolls sideways |
| Synthesis line | one line | one line | stacked |
| Systems strip | 9 equal cells | "All systems" full-width row + 4 × 2 | "All systems" row + 2 × 4 |
| Pattern grid | up to 3 across | 2 across | 1 |
| Indices | 5 across | as many as fit at 168 px | 2 across |
| Marker row | name · value · spectrum · pill · "Inspect →" | name · value · pill · arrow, spectrum on its own line below | name + pill / value + arrow / spectrum |
| Drawer | 540 px right sheet, slides from the right | same | bottom sheet, `max-height: 92dvh`, 16 px top corners, grab handle, slides up |
| Modals | centred, 720 px (brief 860 px) | same | full-width bottom sheet, 94dvh max, footer buttons full width |
| Paste preview | name · raw · arrow · value | same | name · value |
| Brief table | 4 columns | 4 | Reference column hidden on screen (still printed) |

All of this is in the stylesheet and keyed on the classes and IDs above. The phone topbar
reorders by ID (`#atlas-link`, `#theme-toggle`, `#unit-toggle`, `#open-brief`, `#open-input`),
so keep those IDs and keep those five elements as direct children of `.topbar-actions`.

## 10. Print

`@media print` prints the doctor brief and nothing else, whether or not the dialog is open:

- every direct child of `<body>` except `#brief-modal` is removed;
- the dialog is laid out in normal flow, its header (title, Copy, Print, Close) hidden;
- tokens are forced to black on white regardless of theme; status is carried by the glyph shape
  and the bold status text, so it survives a monochrome printer;
- the light wordmark is always used;
- A4, 14 to 15 mm margins, 10 pt body; sections, table rows and questions do not split across pages.

Add class `no-print` to anything else inside the brief that should not print. Checked by
printing to PDF from dark mode with the modal open: one page, clean.

## 11. Copy rules

Australian English (haemoglobin, litre, colour). Plain words a patient would use. Sentence case
everywhere except the brand label. Calm and specific: say what the number is and what to do
about it, and never promise or diagnose ("may", "is linked with", "worth raising with your GP").
Route advice to "your doctor" or "your GP". No exclamation marks, no emoji, no zero-padded
numbers, no "unlock", "supercharge" or similar. Units: use `µg/L`, `mmol/L`, `mL/min/1.73m²`
with the correct characters.

## 12. Icons

Inline SVG only, 16 × 16, drawn by the `.icon` class (1.5 px stroke, `currentColor`, no fill).
Always `aria-hidden="true"`; the button carries the label.

```html
<!-- moon      --> <svg class="icon icon-moon" viewBox="0 0 16 16"><path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7Z"/></svg>
<!-- sun       --> <svg class="icon icon-sun" viewBox="0 0 16 16"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1"/></svg>
<!-- close     --> <svg class="icon" viewBox="0 0 16 16"><path d="m4 4 8 8M12 4l-8 8"/></svg>
<!-- chev-left --> <svg class="icon" viewBox="0 0 16 16"><path d="M10 3 5 8l5 5"/></svg>
<!-- chev-right--> <svg class="icon" viewBox="0 0 16 16"><path d="m6 3 5 5-5 5"/></svg>
<!-- arrow-right--> <svg class="icon" viewBox="0 0 16 16"><path d="M3 8h10M9 4l4 4-4 4"/></svg>
<!-- search    --> <svg class="icon" viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3.5 3.5"/></svg>
<!-- upload    --> <svg class="icon" viewBox="0 0 16 16"><path d="M8 11V2.5M4.5 6 8 2.5 11.5 6M2.5 10.5v2a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-2"/></svg>
<!-- lock      --> <svg class="icon" viewBox="0 0 16 16"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>
<!-- alert     --> <svg class="icon" viewBox="0 0 16 16"><path d="M8 2 14.5 13.5h-13ZM8 6.5v3.5M8 11.8v.2"/></svg>
```

Disclosure chevrons on `<details class="disclosure">` are drawn by CSS; do not add an icon.
The status glyphs are CSS too (`.status-dot`, and the `::before` of pills, chips and tallies).

## 13. Acceptance checklist

1. No `style=""` attributes except `--x` on spectrum flag and scale ticks. No colour literals in HTML, JS or SVG.
2. No extra stylesheet, `<style>` block or web font. Fonts come from `labs/fonts/` only.
3. Theme toggles with no flash on reload; choice is shared with the Atlas (`thp-v2-theme`).
4. With no critical marker, `#critical-alert` is `hidden`. With one, it shows and names the marker.
5. Every marker row opens the drawer by click, Enter and Space; Esc closes; focus returns to the row.
6. Drawer shows SI and US values together for every marker, in either unit mode.
7. Exactly one `.spx-band.is-active` per spectrum that has a value; marker line present.
8. At 390 px: no horizontal page scroll, action row stays stuck, drawer is a bottom sheet.
9. Ctrl+P from the main page (brief closed) and from the open brief both give one clean page.
10. Nothing is sent over the network after load: no analytics, no remote fonts, no API calls.
