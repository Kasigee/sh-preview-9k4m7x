// ============================================================================
// Genesis Foundation Labs — Open Anatomy & Movement Library Controller (v2.3)
// ============================================================================
import { MOVEMENTS, JOINT_TYPES, MUSCLE_DETAILS, MUSCLE_ATTACHMENTS, evalTorqueFraction } from './anatomy_data.js?v=2.4.0';
import { AnatomyScene } from './anatomy_scene.js?v=2.4.0';

const prettyName = (slug) => String(slug || '')
  .replace(/-/g, ' ')
  .replace(/\b\w/g, (c) => c.toUpperCase())
  .replace(/\b(Of|And|The)\b/g, c => c.toLowerCase());

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------------------------------------------------------------------------
// Theme Toggle (modern-web-guidance: dark-mode-toggle two-state <meta> model)
// ---------------------------------------------------------------------------
function initColorSchemeToggle(onSchemeChanged) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const btn = document.getElementById('theme-toggle-btn');

  const getSystemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;
  const getEffectiveDark = () => {
    const c = (meta.content || 'light dark').trim();
    if (c === 'dark') return true;
    if (c === 'light') return false;
    return getSystemDark();
  };
  const syncLabel = () => {
    const isDark = getEffectiveDark();
    btn.textContent = isDark ? 'Light mode' : 'Dark mode';
    btn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
    if (onSchemeChanged) onSchemeChanged();
  };

  btn.addEventListener('click', () => {
    const target = getEffectiveDark() ? 'light' : 'dark';
    const sysScheme = getSystemDark() ? 'dark' : 'light';
    try {
      if (target === sysScheme) {
        localStorage.removeItem('color-scheme');
        meta.content = 'light dark';
      } else {
        localStorage.setItem('color-scheme', target);
        meta.content = target;
      }
    } catch (_) {
      meta.content = target;
    }
    syncLabel();
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme') {
      meta.content = (e.newValue === 'light' || e.newValue === 'dark') ? e.newValue : 'light dark';
      syncLabel();
    }
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => syncLabel());
  syncLabel();
}

// ---------------------------------------------------------------------------
// Light-Dismiss Dialog Fallback (Safari fallback per modern-web-guidance)
// ---------------------------------------------------------------------------
function wireLightDismissFallback(dialog) {
  if (!dialog || ('closedBy' in HTMLDialogElement.prototype)) return;
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside = (
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width
    );
    if (!inside) dialog.close();
  });
}

// ---------------------------------------------------------------------------
// State & Initialization
// ---------------------------------------------------------------------------
const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let activeMove = MOVEMENTS[0];
let isPlaying = !prefersReduced;
let animPhase = 0;
let manualU = 0.0;
let scene = null;
let dirFilterKind = 'all';

let leverClassActive = 3;
let leverForceU = 0.55;
let archTensionU = 0.35;

async function init() {
  const viewport = document.getElementById('anatomy-viewport');
  const tip = document.getElementById('viewport-hover-tip');
  const loadEl = document.getElementById('viewport-loading');
  const loadTxt = document.getElementById('viewport-loading-text');

  scene = new AnatomyScene(viewport, {
    calloutLayer: document.getElementById('attachment-callouts'),
    onProgress: (label, pct) => {
      loadTxt.textContent = `Loading ${label} · ${pct}%`;
    },
    onHover: (info) => {
      if (!info) { tip.hidden = true; return; }
      tip.hidden = false;

      const att = info.kind === 'muscle' ? MUSCLE_ATTACHMENTS[info.name] : null;
      const attHint = att ? `<br/><span class="mono" style="opacity:.82;font-size:10px">I · ${esc(att.insertion.label)}</span>` : '';
      tip.innerHTML = `<strong>${esc(prettyName(info.name))}</strong> <span class="mono" style="opacity:.75">(${esc(info.kind)})</span>${attHint}`;
      tip.style.left = Math.max(4, Math.min(viewport.clientWidth - tip.offsetWidth - 6, info.x + 14)) + 'px';
      tip.style.top = Math.max(4, Math.min(viewport.clientHeight - tip.offsetHeight - 6, info.y + 14)) + 'px';
    },
    onSelect: (info) => {
      if (scene.options.isolatedHighlight) return;
      document.getElementById('picked-readout').textContent = `Selected ${info.kind}: ${prettyName(info.name)}`;
      if (info.kind === 'muscle') {
        if (info.fromCallout && scene && scene.focusedMuscle === info.name) {
          clearFocusedMuscle();
        } else {
          inspectMuscleHead(info.name);
        }
      }
    },
    onReady: ({ boneCount, muscleCount, manifest }) => {
      loadEl.hidden = true;
      window.__anatomyScene = scene;
      window.__anatomyApp = { selectMovement, inspectMuscleHead, clearFocusedMuscle };
      const total = boneCount + muscleCount;
      document.getElementById('mesh-stats-badge').textContent =
        `BodyParts3D · ${boneCount} skeletal parts and ${muscleCount} muscle meshes${manifest?.muscles?.groupCount ? ' in ' + manifest.muscles.groupCount + ' groups' : ''}`;
      document.getElementById('tab-dir-btn').textContent = `Directory · ${total}`;
      const btnAll = document.getElementById('dir-btn-all');
      const btnMusc = document.getElementById('dir-btn-muscle');
      const btnBone = document.getElementById('dir-btn-bone');
      if (btnAll) btnAll.textContent = `All (${total})`;
      if (btnMusc) btnMusc.textContent = `Muscle Heads (${muscleCount})`;
      if (btnBone) btnBone.textContent = `Skeletal Parts (${boneCount})`;

      renderDirectory();
      const params = new URLSearchParams(window.location.search);
      const reqMove = MOVEMENTS.find(m => m.id === params.get('move')) || MOVEMENTS[0];
      selectMovement(reqMove.id, true);
    },
  });

  initColorSchemeToggle(() => {
    if (scene) scene.applyTheme();
    drawTorqueCurveCanvas(manualU);
    drawLeverSvg();
    drawFootArchSvg();
  });

  bindTabs();
  renderMovementRail();
  bindPlaybackControls();
  renderJointsGallery();
  bindLeverAndArchLab();
  bindModalsAndShareCard();

  document.getElementById('fm-clear-btn').addEventListener('click', () => clearFocusedMuscle());

  let prev = performance.now();
  const tick = (now) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (document.getElementById('tab-panel-lab').hidden) {
      if (!prefersReduced && !document.getElementById('tab-panel-foundations').hidden) animateJointCards(now * 0.001);
      return;
    }
    if (isPlaying && !scene.options.isolatedHighlight) {
      animPhase += dt * 1.55;
      const u = 0.5 - 0.5 * Math.cos(animPhase);
      manualU = u;
      scene.setContraction(u);
      updateLiveKinematicsUI(u);
    }
    scene.renderFrame(dt, now * 0.001);

  };
  requestAnimationFrame(tick);

  try {
    await scene.loadModels('../assets/models/anatomy/');
  } catch (err) {
    console.error('Could not load movement library', err);
    loadEl.querySelector('.spinner').hidden = true;
    loadTxt.textContent = 'The anatomy files could not load. Check your connection and try again.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn btn-accent';
    retry.textContent = 'Reload movement library';
    retry.onclick = () => location.reload();
    loadEl.appendChild(retry);
  }
}

// ---------------------------------------------------------------------------
// Primary Navigation Tabs
// ---------------------------------------------------------------------------
function bindTabs() {
  const btns = document.querySelectorAll('.tab-btn[data-tab]');
  const panels = ['lab', 'foundations', 'directory'];
  window.switchAnatomyTab = (target) => {
    btns.forEach(b => {
      b.setAttribute('aria-selected', String(b.dataset.tab === target));
      b.tabIndex = b.dataset.tab === target ? 0 : -1;
    });
    panels.forEach(p => {
      document.getElementById(`tab-panel-${p}`).hidden = (p !== target);
    });
    if (target === 'lab' && scene) requestAnimationFrame(() => scene.resize());
    if (target === 'foundations') {
      drawLeverSvg();
      drawFootArchSvg();
      animateJointCards(0);
    }
  };
  btns.forEach((b, i) => {
    b.setAttribute('aria-controls', 'tab-panel-' + b.dataset.tab);
    b.tabIndex = i ? -1 : 0;
    b.addEventListener('click', () => window.switchAnatomyTab(b.dataset.tab));
    b.addEventListener('keydown', e => {
      const idx = { ArrowRight:i+1, ArrowLeft:i-1, Home:0, End:btns.length-1 }[e.key];
      if (idx == null) return;
      e.preventDefault();
      const next = btns[(idx + btns.length) % btns.length];
      next.focus();
      next.click();
    });
  });
}

// ---------------------------------------------------------------------------
// Left Movement Rail, Per-Head Attachment Focus & Right Inspector
// ---------------------------------------------------------------------------
function renderMovementRail() {
  const host = document.getElementById('movement-rail-list');
  const regions = [...new Set(MOVEMENTS.map(m => m.region))];
  const choice = document.getElementById('movement-choice');
  choice.innerHTML = '<option value="" disabled>Choose a movement</option>' + regions.map(reg => `<optgroup label="${esc(reg)}">${
    MOVEMENTS.filter(m => m.region === reg).map(m => `<option value="${esc(m.id)}">${esc(m.title)}</option>`).join('')
  }</optgroup>`).join('');
  choice.addEventListener('change', () => selectMovement(choice.value));
  host.innerHTML = regions.map(reg => {
    const items = MOVEMENTS.filter(m => m.region === reg);
    return `
      <div class="region-group-title">${esc(reg)}</div>
      ${items.map(m => `
        <button type="button" class="move-btn" data-move-id="${esc(m.id)}" aria-pressed="false">
          <strong>${esc(m.title)}</strong>
          <span>${esc(m.agonists.slice(0, 2).map(prettyName).join(' · '))}</span>
        </button>
      `).join('')}
    `;
  }).join('');

  host.querySelectorAll('.move-btn').forEach(btn => {
    btn.addEventListener('click', () => selectMovement(btn.dataset.moveId, true));
  });
}

function updateDiagram() {
  const iso = scene.options.isolatedHighlight;
  const hasPins = scene.options.showVectors && !iso;
  const slug = scene.focusedMuscle || scene.primaryPinMuscle(activeMove);
  const showSet = scene.options.showAllPins && !scene.focusedMuscle;
  const att = MUSCLE_ATTACHMENTS[slug];
  const labelled = hasPins && !showSet && att?.origin.pos && att?.insertion.pos;
  document.getElementById('stage-tag').textContent = iso ? 'Structure study · ' + iso.kind :
    labelled ? activeMove.title + ' · Attachments' : activeMove.region + ' · ' + activeMove.plane;
  document.getElementById('pin-source').textContent = iso ? prettyName(iso.name) :
    labelled || scene.focusedMuscle ? prettyName(slug) : activeMove.title;
  document.getElementById('diagram-note').textContent = !hasPins ? 'Drag to rotate. Scroll or pinch to zoom. Select a muscle to inspect it.' :
    (!labelled && !showSet) ? 'No paired bony landmarks are mapped for this structure.' :
    'Pins show representative sites through tissue. The ring marks the modelled joint axis.';
  document.getElementById('tog-all-pins').disabled = !hasPins || Boolean(scene.focusedMuscle);
  document.getElementById('tog-force-lines').disabled = !hasPins;
  document.querySelectorAll('.hud-legend span').forEach((el,i) => {
    el.hidden = [false, !scene.options.showStabilizers, !scene.options.showAntagonists, !hasPins, !hasPins][i];
  });
  document.getElementById('movement-info').hidden = Boolean(iso);
  document.getElementById('study-info').hidden = !iso;
  document.querySelector('.controls-bar').hidden = Boolean(iso);
  document.querySelector('.return-bar').hidden = !iso;
  document.getElementById('movement-key').hidden = Boolean(iso);
}

function clearFocusedMuscle() {
  document.getElementById('focused-muscle-card').hidden = true;
  document.querySelectorAll('.muscle-chip, .oi-card').forEach(c => c.classList.remove('active'));
  if (scene) scene.setFocusedMuscle(null);
  document.getElementById('picked-readout').textContent = activeMove.romNote || '';
  updateDiagram();
}

function inspectMuscleHead(slug) {
  const card = document.getElementById('focused-muscle-card');
  const det = MUSCLE_DETAILS[slug];
  const att = MUSCLE_ATTACHMENTS[slug];


  document.getElementById('fm-name').textContent = prettyName(slug);
  const pinsEl = document.getElementById('fm-pins');
  if (pinsEl) {
    pinsEl.innerHTML = att
      ? `<span class="oi-pill o">O · ${esc(att.origin.label)}</span><span class="oi-pill i">I · ${esc(att.insertion.label)}</span>`
      : '';
  }
  for (const key of ['origin', 'insertion', 'nerve', 'action']) {
    document.getElementById('fm-' + key).textContent = det?.[key] || att?.[key]?.label || 'Not documented for this muscle';
  }
  card.hidden = false;

  document.querySelectorAll('.muscle-chip, .oi-card').forEach(c => {
    c.classList.toggle('active', c.dataset.inspectMuscle === slug);
  });
  if (scene && !scene.options.isolatedHighlight) {
    scene.setFocusedMuscle(slug);
    updateDiagram();
  }
}

function selectMovement(moveId, flyCam = true) {
  const m = MOVEMENTS.find(x => x.id === moveId) || MOVEMENTS[0];
  activeMove = m;
  document.getElementById('movement-choice').value = m.id;
  document.getElementById('focused-muscle-card').hidden = true;
  document.querySelector('.inspector-col').scrollTop = 0;
  document.querySelectorAll('.move-btn').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.moveId === m.id));
  });

  try {
    const u = new URL(window.location.href);
    u.searchParams.set('move', m.id);
    window.history.replaceState({}, '', u.toString());
  } catch (_) {}

  document.getElementById('ins-region').textContent = `${m.region} · ${m.plane}`;
  document.getElementById('ins-title').textContent = m.title;
  document.getElementById('ins-sub').textContent = m.subtitle;
  document.getElementById('ins-origin').textContent = m.originLabel;
  document.getElementById('ins-insertion').textContent = m.insertionLabel;
  document.getElementById('ins-joint').textContent = `${m.jointName} — ${m.jointType}`;
  document.getElementById('ins-lever').textContent = m.leverClass;
  document.getElementById('ins-nerve').textContent = m.nerve;
  document.getElementById('ins-note').textContent = m.biomechanicsNote;
  document.getElementById('ins-cue').textContent = m.cue;
  document.getElementById('kpi-rom-note').textContent = `${m.romDeg[0]}° → ${m.romDeg[1]}°`;
  document.getElementById('picked-readout').textContent = m.romNote || 'Drag to orbit · Scroll to zoom · Click any bone or muscle head';

  const makeChips = (list, cls) => (list || []).map(slug =>
    `<button type="button" class="muscle-chip ${cls}" data-inspect-muscle="${esc(slug)}">${esc(prettyName(slug))}</button>`
  ).join('');
  document.getElementById('ins-agonists').innerHTML = makeChips(m.agonists, 'ag');
  const stabWrap = document.getElementById('ins-stab-wrap');
  if (m.stabilizers && m.stabilizers.length) {
    stabWrap.hidden = false;
    document.getElementById('ins-stabilizers').innerHTML = makeChips(m.stabilizers, 'stab');
  } else {
    stabWrap.hidden = true;
  }
  document.getElementById('ins-antagonists').innerHTML = makeChips(m.antagonists, 'ant');

  // Render per-muscle Origin & Insertion landmark cards (agonists + key stabilizers)
  const cardsHost = document.getElementById('ins-attachment-cards');
  if (cardsHost) {
    const movingSegs = new Set(m.movingSegments || []);
    const cardItems = [
      ...(m.agonists || []).map(slug => ({ slug, role: 'Agonist', cls: 'ag' })),
      ...(m.stabilizers || []).map(slug => ({ slug, role: 'Stabilizer', cls: 'stab' })),
    ];
    cardsHost.innerHTML = cardItems.map(({ slug, role, cls }) => {
      const att = MUSCLE_ATTACHMENTS[slug];
      const det = MUSCLE_DETAILS[slug];
      const oLbl = att ? att.origin.label : (det ? det.origin : 'Proximal anchor');
      const iLbl = att ? att.insertion.label : (det ? det.insertion : 'Distal attachment');
      const oBone = att ? prettyName(att.origin.bone) : '';
      const iBone = att ? prettyName(att.insertion.bone) : '';
      const iMoves = att && movingSegs.has(att.insertion.seg);
      return `
        <button type="button" class="oi-card" data-inspect-muscle="${esc(slug)}">
          <div class="oi-card-head">
            <span>${esc(prettyName(slug))}</span>
            <span class="oi-role ${cls}">${esc(role)}</span>
          </div>
          <div class="oi-row"><span class="oi-badge o">O</span><span><strong>${esc(oLbl)}</strong>${oBone ? ` <span class="oi-bone">· ${esc(oBone)}</span>` : ''}</span></div>
          <div class="oi-row"><span class="oi-badge i">I</span><span><strong>${esc(iLbl)}</strong>${iBone ? ` <span class="oi-bone">· ${esc(iBone)}${iMoves ? ' ↻' : ''}</span>` : ''}</span></div>
        </button>
      `;
    }).join('');
  }

  document.querySelectorAll('[data-inspect-muscle]').forEach(ch => {
    ch.addEventListener('click', () => {
      const slug = ch.dataset.inspectMuscle;
      if (scene && scene.focusedMuscle === slug) {
        clearFocusedMuscle();
      } else {
        inspectMuscleHead(slug);
      }
    });
  });

  const srcUl = document.getElementById('ins-sources');
  srcUl.innerHTML = (m.sources || []).map(s => `<li>${esc(s)}</li>`).join('');

  animPhase = 0;
  manualU = 0;
  if (scene) scene.setMovement(m, flyCam);
  updateDiagram();
  updateLiveKinematicsUI(0);
}

function updateLiveKinematicsUI(u) {
  const m = activeMove;
  if (!m) return;
  const pct = Math.round(u * 100);
  const angle = Math.round(m.romDeg[0] + (m.romDeg[1] - m.romDeg[0]) * u);
  const tFrac = evalTorqueFraction(m.torqueCurve, angle);
  const torque = Math.round(m.peakTorqueNm * tFrac);
  const tel = (scene && scene.lastTelemetry) || { agonistStrainPct: 0, agonistBulgePct: 0, antagonistStrainPct: 0 };

  const slider = document.getElementById('contraction-slider');
  if (document.activeElement !== slider) slider.value = String(pct);
  document.getElementById('contraction-pct').textContent = `${pct}%`;
  document.getElementById('kpi-angle').textContent = `${angle}°`;
  document.getElementById('kpi-torque').textContent = `${torque} N·m`;

  const bulgeEl = document.getElementById('kpi-bulge');
  if (bulgeEl) bulgeEl.textContent = `+${tel.agonistBulgePct}% Ø`;
  const agEl = document.getElementById('kpi-ag-strain');
  if (agEl) {
    const dL = -tel.agonistStrainPct;
    agEl.textContent = `${dL > 0 ? '+' : ''}${dL}%`;
  }
  const antEl = document.getElementById('kpi-ant-strain');
  if (antEl) {
    const dLAnt = -tel.antagonistStrainPct;
    antEl.textContent = `${dLAnt > 0 ? '+' : ''}${dLAnt}%`;
  }
  drawTorqueCurveCanvas(u);
}

function drawTorqueCurveCanvas(u) {
  const cvs = document.getElementById('torque-curve-canvas');
  const m = activeMove;
  if (!cvs || !m || !m.torqueCurve) return;
  const ctx = cvs.getContext('2d');
  const W = cvs.width, H = cvs.height;
  ctx.clearRect(0, 0, W, H);

  const aMin = Math.min(m.romDeg[0], m.romDeg[1]);
  const aMax = Math.max(m.romDeg[0], m.romDeg[1]);
  const span = Math.max(1, aMax - aMin);
  const padL = 8, padR = 8, padT = 8, padB = 14;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toX = (deg) => padL + ((deg - aMin) / span) * plotW;
  const toY = (frac) => padT + (1 - frac) * plotH;

  // Baseline grid
  ctx.strokeStyle = 'rgba(130, 145, 152, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, padT + plotH);
  ctx.lineTo(W - padR, padT + plotH);
  ctx.stroke();

  // Reference isometric torque-angle curve
  ctx.beginPath();
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const deg = aMin + (span * i) / steps;
    const f = evalTorqueFraction(m.torqueCurve, deg);
    const x = toX(deg), y = toY(f);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = '#18a999';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Live dot at current joint angle
  const curDeg = m.romDeg[0] + (m.romDeg[1] - m.romDeg[0]) * u;
  const curF = evalTorqueFraction(m.torqueCurve, curDeg);
  const dx = toX(curDeg), dy = toY(curF);
  ctx.fillStyle = '#d6453a';
  ctx.beginPath();
  ctx.arc(dx, dy, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#8b99a0';
  ctx.font = '10px monospace';
  ctx.fillText(`${aMin}°`, padL, H - 2);
  ctx.fillText(`${aMax}°`, W - padR - 26, H - 2);
}

function updatePlayBtn() {
  const btn = document.getElementById('play-pause-btn');
  btn.textContent = isPlaying ? 'Pause' : 'Play';
  btn.setAttribute('aria-pressed', String(isPlaying));
}

function bindPlaybackControls() {
  const playBtn = document.getElementById('play-pause-btn');
  const slider = document.getElementById('contraction-slider');
  updatePlayBtn();

  playBtn.addEventListener('click', () => {
    if (scene.options.isolatedHighlight) selectMovement(activeMove.id);
    isPlaying = !isPlaying;
    updatePlayBtn();
  });

  slider.addEventListener('input', () => {
    if (scene.options.isolatedHighlight) selectMovement(activeMove.id);
    isPlaying = false;
    updatePlayBtn();
    manualU = Number(slider.value) / 100;
    animPhase = Math.acos(1 - 2 * manualU);
    scene.setContraction(manualU);
    updateLiveKinematicsUI(manualU);
  });

  document.getElementById('reset-cam-btn').addEventListener('click', () => scene.resetCamera());

  const bindToggle = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', () => {
      const next = el.getAttribute('aria-pressed') !== 'true';
      el.setAttribute('aria-pressed', String(next));
      scene.setOptions({ [key]: next });
      updateDiagram();
      updateLiveKinematicsUI(manualU);
    });
  };
  bindToggle('tog-stabilizers', 'showStabilizers');
  bindToggle('tog-antagonists', 'showAntagonists');
  const layers = document.querySelector('.diagram-menu');
  document.addEventListener('pointerdown', e => {
    if (!layers.contains(e.target)) layers.open = false;
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && layers.open) {
      layers.open = false;
      layers.querySelector('summary').focus();
    }
  });
  document.getElementById('resume-motion').addEventListener('click', () => selectMovement(activeMove.id));
  document.getElementById('back-to-directory').addEventListener('click', () => window.switchAnatomyTab('directory'));
  bindToggle('tog-vectors', 'showVectors');
  bindToggle('tog-all-pins', 'showAllPins');
  bindToggle('tog-force-lines', 'showForceLines');
  bindToggle('tog-xray', 'showXrayMuscles');
  bindToggle('tog-ghost', 'showAllMusclesGhost');
}

// ---------------------------------------------------------------------------
// Tab 2: Corrected Biomechanical Levers, Foot Arch Windlass & 6 Synovial Joints
// ---------------------------------------------------------------------------
function bindLeverAndArchLab() {
  document.querySelectorAll('[data-lever-class]').forEach(btn => {
    btn.addEventListener('click', () => {
      leverClassActive = Number(btn.dataset.leverClass);
      document.querySelectorAll('[data-lever-class]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      drawLeverSvg();
    });
  });
  document.getElementById('lever-slider').addEventListener('input', (e) => {
    leverForceU = Number(e.target.value) / 100;
    drawLeverSvg();
  });
  document.getElementById('arch-slider').addEventListener('input', (e) => {
    archTensionU = Number(e.target.value) / 100;
    drawFootArchSvg();
  });
  drawLeverSvg();
  drawFootArchSvg();
}

function drawLeverSvg() {
  const svg = document.getElementById('lever-svg');
  const note = document.getElementById('lever-caption');
  const tilt = (leverForceU - 0.35) * 26;
  const configs = {
    1: {
      title: 'Class 1 · Effort — Fulcrum — Load (Triceps Extension / Atlanto-Occipital Neck)',
      fulcrumX: 112, effortX: 82, loadX: 306,
      ma: 'Illustrative schematic (real triceps at hand ≈ 0.08–0.10×)',
      desc: 'Fulcrum sits between Effort and Load (like a seesaw). Triceps pulls on the olecranon ~2.5 cm behind the elbow axis while a hand load sits ~30 cm anteriorly—favoring rapid forearm velocity over force multiplication. (Atlanto-occipital neck nodding has MA closer to ~0.7–1.0×.)',
    },
    2: {
      title: 'Class 2 Schematic vs. Standing Calf-Raise Reality (Moments about the Ankle Joint)',
      fulcrumX: 72, loadX: 224, effortX: 294,
      ma: 'About ankle axis: MA ≈ 0.35 (Achilles tension T ≈ 2.8× BW!)',
      desc: 'Textbooks often call a standing calf raise a "Class 2 force multiplier" about the toes, but the calf muscle actually acts across the ankle joint! Taking moments about the ankle axis with forefoot lever d_L ≈ 14 cm and Achilles lever d_E ≈ 5 cm gives T = W · (14 / 5) ≈ 2.8× body weight—requiring enormous tendon force (open-chain plantarflexion is a Class 1 lever).',
    },
    3: {
      title: 'Class 3 · Fulcrum — Effort — Load (Biceps Curl)',
      fulcrumX: 70, effortX: 108, loadX: 304,
      ma: 'Illustrative schematic (real biceps at hand ≈ 0.12–0.15×)',
      desc: 'Most limb joints operate as Class 3 levers: Effort inserts ~4–5 cm from the fulcrum while the hand load sits ~32 cm away, trading mechanical advantage (requiring ~7× the hand load in muscle force) for wide arc and rapid hand speed.',
    },
  };
  const cfg = configs[leverClassActive];
  note.innerHTML = `<strong>${cfg.title}</strong><br/><span class="mono" style="font-size:11.5px;color:var(--accent)">${cfg.ma}</span><br/>${cfg.desc}`;

  const pivotY = 128;
  svg.innerHTML = `
    <g transform="rotate(${-tilt.toFixed(1)} ${cfg.fulcrumX} ${pivotY})">
      <rect x="52" y="${pivotY - 8}" width="268" height="16" rx="8" fill="#dfd9cb" stroke="#7c878d" stroke-width="1.6"/>
      <circle cx="${cfg.effortX}" cy="${pivotY}" r="6" fill="#d6453a"/>
      <line x1="${cfg.effortX}" y1="${pivotY - 12}" x2="${cfg.effortX}" y2="${pivotY - 52}" stroke="#d6453a" stroke-width="3.2" stroke-linecap="round"/>
      <polygon points="${cfg.effortX},${pivotY - 62} ${cfg.effortX - 7},${pivotY - 48} ${cfg.effortX + 7},${pivotY - 48}" fill="#d6453a"/>
      <text x="${cfg.effortX}" y="${pivotY - 68}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#d6453a">MUSCLE EFFORT</text>

      <circle cx="${cfg.loadX}" cy="${pivotY}" r="6" fill="#4f6d7a"/>
      <line x1="${cfg.loadX}" y1="${pivotY + 12}" x2="${cfg.loadX}" y2="${pivotY + 46}" stroke="#4f6d7a" stroke-width="2.6" stroke-dasharray="4 3"/>
      <rect x="${cfg.loadX - 20}" y="${pivotY + 46}" width="40" height="22" rx="5" fill="#4f6d7a"/>
      <text x="${cfg.loadX}" y="${pivotY + 61}" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">LOAD</text>
    </g>
    <polygon points="${cfg.fulcrumX},${pivotY + 7} ${cfg.fulcrumX - 13},${pivotY + 34} ${cfg.fulcrumX + 13},${pivotY + 34}" fill="#18a999"/>
    <circle cx="${cfg.fulcrumX}" cy="${pivotY}" r="5.5" fill="#101418" stroke="#18a999" stroke-width="2.5"/>
    <text x="${cfg.fulcrumX}" y="${pivotY + 49}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#18a999">${leverClassActive === 2 ? 'MTP / FOREFOOT' : 'JOINT FULCRUM'}</text>
    <text x="185" y="205" text-anchor="middle" font-size="9.5" fill="#8b99a0">Schematic geometry (not drawn to 1:1 anatomical scale)</text>
  `;
}

function drawFootArchSvg() {
  const svg = document.getElementById('arch-svg');
  // True Windlass mechanism: plantar fascia originates on calcaneus, wraps UNDER the 1st metatarsal head
  // drum and inserts onto the plantar base of the proximal phalanx of the hallux!
  const lift = archTensionU * 18;
  const toeDeg = archTensionU * 45;
  const toeRad = (toeDeg * Math.PI) / 180;
  const talusY = 72 - lift;
  const navY = 88 - lift * 0.92;
  const cunY = 104 - lift * 0.65;
  const heelX = 56, heelY = 148;
  const mtpX = 264, mtpY = 148;
  // Base of proximal phalanx rotates upward around the 1st metatarsal head drum!
  const phalBaseX = mtpX + 16 * Math.cos(-toeRad) + 4;
  const phalBaseY = mtpY + 16 * Math.sin(-toeRad) + 5;

  svg.innerHTML = `
    <line x1="20" y1="164" x2="350" y2="164" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.5"/>

    <!-- Calcaneus -->
    <polygon points="${heelX - 14},${heelY + 8} ${heelX + 34},${heelY + 6} ${heelX + 38},${talusY + 26} ${heelX - 8},${talusY + 30}" fill="#e6dfd0" stroke="#7c878d" stroke-width="1.4"/>
    <text x="${heelX + 12}" y="${heelY - 12}" text-anchor="middle" font-size="9" fill="#101418" font-weight="600">Calcaneus</text>

    <!-- Talus -->
    <polygon points="${heelX + 32},${talusY + 24} ${heelX + 78},${talusY + 10} ${heelX + 84},${talusY - 14} ${heelX + 42},${talusY - 12}" fill="#d6453a" fill-opacity="0.84" stroke="#992a22" stroke-width="1.4"/>
    <text x="${heelX + 60}" y="${talusY + 6}" text-anchor="middle" font-size="9.5" fill="#fff" font-weight="700">Talus</text>

    <!-- Navicular -->
    <polygon points="${heelX + 80},${navY + 14} ${heelX + 114},${navY + 19} ${heelX + 120},${navY - 5} ${heelX + 85},${navY - 9}" fill="#e6dfd0" stroke="#7c878d" stroke-width="1.4"/>
    <text x="${heelX + 100}" y="${navY + 7}" text-anchor="middle" font-size="8.5" fill="#101418" font-weight="600">Navic.</text>

    <!-- Medial / Intermediate / Lateral Cuneiforms (restored!) -->
    <polygon points="${heelX + 116},${cunY + 14} ${heelX + 150},${cunY + 19} ${heelX + 154},${cunY - 4} ${heelX + 122},${cunY - 8}" fill="#d8e3df" stroke="#5c7672" stroke-width="1.4"/>
    <text x="${heelX + 135}" y="${cunY + 8}" text-anchor="middle" font-size="8.2" fill="#101418" font-weight="700">Cuneif.</text>

    <!-- 1st Metatarsal + MTP Head Drum -->
    <polygon points="${heelX + 152},${cunY + 16} ${mtpX - 4},${mtpY + 6} ${mtpX},${mtpY - 12} ${heelX + 156},${cunY - 2}" fill="#e6dfd0" stroke="#7c878d" stroke-width="1.4"/>
    <circle cx="${mtpX}" cy="${mtpY - 2}" r="9" fill="#dfd8c8" stroke="#7c878d" stroke-width="1.4"/>
    <text x="${(heelX + 154 + mtpX) / 2 - 4}" y="${(cunY + mtpY) / 2 - 3}" text-anchor="middle" font-size="8.8" fill="#101418" font-weight="600">MT 1–3</text>

    <!-- Hallux (Big Toe Proximal Phalanx) rotating up around 1st MT Head -->
    <g transform="rotate(${-toeDeg.toFixed(1)} ${mtpX + 2} ${mtpY - 2})">
      <rect x="${mtpX + 8}" y="${mtpY - 10}" width="54" height="15" rx="7" fill="#18a999" stroke="#0d6e63" stroke-width="1.4"/>
      <text x="${mtpX + 35}" y="${mtpY + 1}" text-anchor="middle" font-size="9" fill="#061816" font-weight="700">Hallux</text>
    </g>

    <!-- Plantar Fascia routed UNDER 1st Metatarsal Head onto Proximal Phalanx (True Windlass!) -->
    <path d="M ${heelX + 12} ${heelY + 6} L ${mtpX} ${mtpY + 8} Q ${mtpX + 11} ${mtpY + 8} ${phalBaseX.toFixed(1)} ${phalBaseY.toFixed(1)}"
          fill="none" stroke="#18a999" stroke-width="${(2.6 + archTensionU * 3.0).toFixed(1)}" stroke-linecap="round" stroke-dasharray="6 3"/>
    <circle cx="${phalBaseX.toFixed(1)}" cy="${phalBaseY.toFixed(1)}" r="3.4" fill="#ff4d42"/>
    <text x="178" y="182" text-anchor="middle" font-size="10" font-weight="700" fill="#18a999">PLANTAR FASCIA WINDS UNDER 1ST MT HEAD → PROXIMAL PHALANX (${Math.round(archTensionU * 100)}%)</text>

    <!-- Achilles Pull Arrow -->
    <line x1="${heelX - 8}" y1="${heelY - 14}" x2="${heelX - 8}" y2="24" stroke="#d6453a" stroke-width="3" stroke-linecap="round"/>
    <polygon points="${heelX - 8},14 ${heelX - 14},27 ${heelX - 2},27" fill="#d6453a"/>
    <text x="${heelX + 42}" y="27" font-size="10" font-weight="700" fill="#d6453a">ACHILLES TENDON</text>
  `;
}

function renderJointsGallery() {
  const host = document.getElementById('joints-gallery');
  host.innerHTML = JOINT_TYPES.map(j => `
    <article class="joint-card">
      <div class="joint-svg-box">
        <svg id="joint-svg-${esc(j.id)}" viewBox="0 0 220 130" width="220" height="130" role="img" aria-label="${esc(j.name)} kinematic diagram"></svg>
      </div>
      <div>
        <div class="eyebrow">${esc(j.dof)}</div>
        <h3 style="font-size:16px;margin-top:3px">${esc(j.name)}</h3>
        <p style="font-size:12.6px;color:var(--ink-2);margin-top:5px">${esc(j.mechanics)}</p>
        <p class="mono" style="font-size:11px;color:var(--ink-3);margin-top:6px">Examples: ${esc(j.examples)}</p>
      </div>
      <div style="margin-top:auto">
        <button type="button" class="btn" data-jump-move="${esc(j.moveId)}" style="width:100%">${esc(j.moveLabel || 'Explore Live in 3D →')}</button>
      </div>
    </article>
  `).join('');

  host.querySelectorAll('[data-jump-move]').forEach(btn => {
    btn.addEventListener('click', () => {
      window.switchAnatomyTab('lab');
      selectMovement(btn.dataset.jumpMove, true);
    });
  });
  animateJointCards(0);
}

function animateJointCards(t) {
  const s = prefersReduced ? 0.45 : Math.sin(t * 2.0);
  const c = prefersReduced ? 0.35 : Math.cos(t * 1.6);
  const setSvg = (id, html) => { const el = document.getElementById(`joint-svg-${id}`); if (el) el.innerHTML = html; };

  setSvg('hinge', `
    <rect x="42" y="55" width="66" height="22" rx="6" fill="#dfd9cb" stroke="#7c878d" stroke-width="1.6"/>
    <g transform="rotate(${(-42 + s * 42).toFixed(1)} 108 66)">
      <rect x="108" y="55" width="72" height="22" rx="6" fill="#d6453a" fill-opacity="0.86" stroke="#9b2b22" stroke-width="1.5"/>
    </g>
    <circle cx="108" cy="66" r="14" fill="#18a999" stroke="#101418" stroke-width="2"/>
    <circle cx="108" cy="66" r="4" fill="#101418"/>
  `);
  setSvg('ball-socket', `
    <path d="M 80 34 A 34 34 0 1 0 80 96 L 80 82 A 20 20 0 1 1 80 48 Z" fill="#dfd9cb" stroke="#7c878d" stroke-width="1.6"/>
    <g transform="rotate(${(s * 36).toFixed(1)} 88 65)">
      <circle cx="88" cy="65" r="18" fill="#18a999" stroke="#0d6e63" stroke-width="1.6"/>
      <rect x="102" y="56" width="76" height="18" rx="7" fill="#d6453a" fill-opacity="0.88" stroke="#9b2b22" stroke-width="1.5"/>
    </g>
    <ellipse cx="176" cy="65" rx="14" ry="28" fill="none" stroke="#18a999" stroke-dasharray="3 3" stroke-width="1.4"/>
  `);
  const px = (s * 24).toFixed(1);
  setSvg('pivot', `
    <rect x="98" y="18" width="24" height="92" rx="8" fill="#dfd9cb" stroke="#7c878d" stroke-width="1.6"/>
    <ellipse cx="110" cy="66" rx="44" ry="16" fill="#d6453a" fill-opacity="0.78" stroke="#9b2b22" stroke-width="1.6"/>
    <ellipse cx="110" cy="66" rx="16" ry="7" fill="#101418" fill-opacity="0.22"/>
    <circle cx="${(110 + Number(px)).toFixed(1)}" cy="78" r="6" fill="#18a999"/>
    <path d="M 62 42 Q 110 24 158 42" fill="none" stroke="#18a999" stroke-width="2" stroke-dasharray="4 3"/>
  `);
  setSvg('ellipsoid', `
    <path d="M 68 88 Q 110 112 152 88 L 152 108 L 68 108 Z" fill="#dfd9cb" stroke="#7c878d" stroke-width="1.6"/>
    <g transform="rotate(${(s * 24).toFixed(1)} 110 82) translate(${(c * 8).toFixed(1)}, 0)">
      <ellipse cx="110" cy="68" rx="34" ry="20" fill="#d6453a" fill-opacity="0.85" stroke="#9b2b22" stroke-width="1.6"/>
      <rect x="98" y="18" width="24" height="36" rx="6" fill="#e6dfd0" stroke="#7c878d" stroke-width="1.5"/>
    </g>
    <path d="M 74 28 Q 110 14 146 28" fill="none" stroke="#18a999" stroke-width="2" stroke-dasharray="4 3"/>
  `);
  setSvg('saddle', `
    <path d="M 60 88 Q 110 62 160 88 L 160 112 L 60 112 Z" fill="#dfd9cb" stroke="#7c878d" stroke-width="1.6"/>
    <g transform="rotate(${(s * 20).toFixed(1)} 110 74) translate(0, ${(c * 4).toFixed(1)})">
      <path d="M 72 34 L 148 34 L 148 64 Q 110 90 72 64 Z" fill="#18a999" fill-opacity="0.85" stroke="#0d6e63" stroke-width="1.6"/>
    </g>
  `);
  const gx = (s * 22).toFixed(1);
  setSvg('plane', `
    <rect x="46" y="72" width="128" height="28" rx="6" fill="#dfd9cb" stroke="#7c878d" stroke-width="1.6"/>
    <rect x="${(66 + Number(gx)).toFixed(1)}" y="38" width="88" height="28" rx="6" fill="#d6453a" fill-opacity="0.86" stroke="#9b2b22" stroke-width="1.6"/>
    <line x1="56" y1="24" x2="164" y2="24" stroke="#18a999" stroke-width="2" stroke-dasharray="4 3"/>
  `);
}

// ---------------------------------------------------------------------------
// Tab 3: Complete Unwarped Directory (242 Skeletal Parts + 428 Muscle Heads)
// ---------------------------------------------------------------------------
function renderDirectory() {
  const host = document.getElementById('directory-grid');
  const q = (document.getElementById('dir-search').value || '').trim().toLowerCase();
  const items = [];
  if (dirFilterKind === 'all' || dirFilterKind === 'muscle') {
    for (const m of scene.allMuscleNames) items.push({ kind: 'muscle', name: m });
  }
  if (dirFilterKind === 'all' || dirFilterKind === 'bone') {
    for (const b of scene.allBoneNames) items.push({ kind: 'bone', name: b });
  }
  const filtered = q ? items.filter(it => it.name.includes(q) || prettyName(it.name).toLowerCase().includes(q)) : items;
  document.getElementById('dir-count').textContent =
    `${filtered.length} matching structure${filtered.length === 1 ? '' : 's'}`;

  host.innerHTML = filtered.map(it => `
    <button type="button" class="dir-item" data-iso-kind="${esc(it.kind)}" data-iso-name="${esc(it.name)}">
      <span style="font-size:12.4px;font-weight:500">${esc(prettyName(it.name))}</span>
      <span class="dir-badge" style="color:${it.kind === 'muscle' ? 'var(--muscle)' : 'var(--accent)'}">${esc(it.kind)}</span>
    </button>
  `).join('');

  host.querySelectorAll('.dir-item').forEach(btn => {
    btn.addEventListener('click', () => {
      isPlaying = false;
      updatePlayBtn();
      window.switchAnatomyTab('lab');
      const { isoKind, isoName } = btn.dataset;
      scene.focusSingleStructure(isoKind, isoName);
      document.getElementById('study-kind').textContent = isoKind === 'muscle' ? 'Muscle or tendon' : 'Skeletal structure';
      document.getElementById('study-name').textContent = prettyName(isoName);
      const info = MUSCLE_DETAILS[isoName];
      const att = MUSCLE_ATTACHMENTS[isoName];
      document.getElementById('study-details').innerHTML = ['origin','insertion','nerve','action'].map(key => {
        const description = info?.[key] || att?.[key]?.label;
        return description ? `<strong>${prettyName(key)}</strong> ${esc(description)}` : '';
      }).join('');
      document.querySelector('.inspector-col').scrollTop = 0;
      document.querySelectorAll('.move-btn').forEach(b => b.setAttribute('aria-pressed', 'false'));
      document.getElementById('movement-choice').value = '';
      updateDiagram();
      window.scrollTo(0, 0);
      document.getElementById('reset-cam-btn').focus({ preventScroll:true });
    });
  });
}

document.getElementById('dir-search').addEventListener('input', () => renderDirectory());
document.querySelectorAll('[data-dir-filter]').forEach(btn => {
  btn.addEventListener('click', () => {
    dirFilterKind = btn.dataset.dirFilter;
    document.querySelectorAll('[data-dir-filter]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    renderDirectory();
  });
});

// ---------------------------------------------------------------------------
// 1-Click Branded Social Card Export (Includes Required CC BY-SA 2.1 JP Credit!)
// ---------------------------------------------------------------------------
function bindModalsAndShareCard() {
  const waitlistDialog = document.getElementById('waitlist-dialog');
  const shareDialog = document.getElementById('share-dialog');
  wireLightDismissFallback(waitlistDialog);
  wireLightDismissFallback(shareDialog);

  document.querySelectorAll('[data-open-waitlist]').forEach(b => {
    b.addEventListener('click', () => waitlistDialog.showModal());
  });

  document.getElementById('waitlist-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('waitlist-email').value.trim();
    const role = document.getElementById('waitlist-role').value;
    try {
      const existing = JSON.parse(localStorage.getItem('gfl-waitlist-entries') || '[]');
      existing.push({ email, role, ts: new Date().toISOString(), move: activeMove.id });
      localStorage.setItem('gfl-waitlist-entries', JSON.stringify(existing));
      document.getElementById('waitlist-status').textContent = 'Saved on this device. This preview does not send registration emails.';
      document.getElementById('waitlist-email').value = '';
    } catch {
      document.getElementById('waitlist-status').textContent = 'This browser could not save the entry.';
    }
  });

  document.getElementById('copy-move-link-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(window.location.href);
      btn.textContent = 'Link copied';
      setTimeout(() => { btn.textContent = 'Copy link'; }, 1800);
    } catch {
      window.prompt('Copy movement link', window.location.href);
    }
  });

  document.getElementById('export-card-btn').addEventListener('click', async (e) => {
    const button = e.currentTarget;
    button.disabled = true;
    try {
      await document.fonts.ready;
      const { url, description } = renderBrandedSocialCard();
      const preview = document.getElementById('share-card-preview');
      preview.src = document.getElementById('share-card-download').href = url;
      preview.alt = description;
      document.getElementById('share-card-download').download = `genesis-anatomy-${activeMove.id}.png`;
      shareDialog.showModal();
    } finally {
      button.disabled = false;
    }
  });
}

// Fit complete text within its allocated rows. Avoid clipping a head, digit
// or side suffix: each can materially change the attachment being described.
function cardText(ctx, text, x, y, width, size, maxLines = 1, font = '500 Geist') {
  const [weight, family] = font.split(' ');
  let lines;
  do {
    ctx.font = `${weight} ${size}px ${family}, system-ui, sans-serif`;
    lines = [''];
    for (const word of text.split(' ')) {
      const line = lines.at(-1);
      const next = line ? line + ' ' + word : word;
      if (line && ctx.measureText(next).width > width) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    if (lines.length <= maxLines) break;
    size--;
  } while (size > 10);
  lines.forEach((line, index) => ctx.fillText(line, x, y + index * size * 1.09, width));
}

function renderBrandedSocialCard() {
  const cvs = document.createElement('canvas');
  cvs.width = 1200;
  cvs.height = 675;
  const ctx = cvs.getContext('2d');
  const move = activeMove;
  const slug = scene.focusedMuscle || scene.primaryPinMuscle(move);
  const sites = MUSCLE_ATTACHMENTS[slug];
  const role = move.agonists.includes(slug) ? 'Agonist' : move.stabilizers.includes(slug) ? 'Stabiliser' :
    move.antagonists.includes(slug) ? 'Antagonist' : 'Selected structure';
  const name = prettyName(slug);
  const ink = '#10282a', teal = '#006e62', muted = '#435f5f';
  const colours = ['#ffcf4d','#ff7768'];
  const x = 660, width = 493;
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, 1200, 675);
  const pins = scene.drawMovementFrame(ctx, 12, 30, 588, 575, slug);
  const paired = pins.length === 2 && pins.every(Boolean);
  if (paired) {
    const separation = Math.hypot(pins[1][0]-pins[0][0], pins[1][1]-pins[0][1]);
    const radius = Math.min(11, separation / 2.4);
    if (radius > 3) pins.forEach(([px,py], i) => {
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fillStyle = colours[i];
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = ink;
      ctx.stroke();
      if (radius >= 9) {
        ctx.fillStyle = ink;
        ctx.textAlign = 'center';
        ctx.font = '700 13px Geist, sans-serif';
        ctx.fillText(i ? 'I' : 'O', px, py + 4.5);
        ctx.textAlign = 'left';
      }
    });
  }

  // BodyParts3D attribution and licence travel with the exported PNG.
  ctx.fillStyle = '#b1ccc8';
  cardText(ctx, 'BodyParts3D v3.0 © DBCLS · Split, refined and articulated by Genesis Foundation Labs.', 30, 626, 554, 13);
  cardText(ctx, 'Model and card CC BY-SA 2.1 JP · creativecommons.org/licenses/by-sa/2.1/jp/', 30, 648, 554, 13);

  ctx.fillStyle = '#f6f8f5';
  ctx.fillRect(612, 0, 588, 675);
  ctx.fillStyle = teal;
  const index = String(MOVEMENTS.indexOf(move) + 1).padStart(2,'0');
  cardText(ctx, 'THE HUMAN PROJECT     /     MOVEMENT ' + index, x, 58, width, 15, 1, '600 Geist');
  ctx.fillStyle = ink;
  cardText(ctx, move.title, x, 124, width, 47, 2, '400 Jost');

  ctx.fillStyle = '#c5d9d3';
  ctx.fillRect(x, 208, width, 1);
  ctx.fillStyle = teal;
  cardText(ctx, role.toUpperCase(), x, 250, width, 15, 1, '600 Geist');
  ctx.fillStyle = ink;
  cardText(ctx, name, x, 287, width, 27, 2);
  const description = [move.title, role + ' · ' + name];
  if (sites) {
    [sites.origin, sites.insertion].forEach((site, i) => {
      const label = i === 0 ? 'Origin' : 'Insertion';
      const top = 379 + 103 * i;
      ctx.fillStyle = colours[i];
      ctx.beginPath();
      ctx.arc(x + 14, top - 6, 14, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.font = '700 17px Geist, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label[0], x + 14, top);
      ctx.textAlign = 'left';
      ctx.fillStyle = muted;
      const bone = site.bone ? '   /   ' + prettyName(site.bone) : '';
      cardText(ctx, label + bone, x + 43, top, width - 43, 17);
      ctx.fillStyle = ink;
      cardText(ctx, site.label, x + 43, top + 34, width - 43, 23);
      description.push(label + ' · ' + site.label + bone);
    });
  } else {
    ctx.fillStyle = muted;
    cardText(ctx, 'Attachment detail is unavailable for this structure.', x, 390, width, 22, 2);
  }
  const note = paired ? 'Pins show representative attachment sites through tissue.' :
    !sites?.origin.pos || !sites.insertion.pos ? 'No paired bone landmarks are mapped for this structure.' :
    'The current view does not show both attachment pins.';
  ctx.fillStyle = '#c5d9d3';
  ctx.fillRect(x, 564, width, 1);
  ctx.fillStyle = muted;
  cardText(ctx, note, x, 602, width, 16);
  cardText(ctx, 'Educational model  ·  Individual anatomy varies.', x, 630, width, 16);
  return { url:cvs.toDataURL('image/png'), description:description.join('. ') + '. ' + note };
}

init();
