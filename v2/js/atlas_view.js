import { Raycaster, Vector3 } from 'three';

const $ = id => document.getElementById(id);
const compact = window.matchMedia('(max-width: 1099px)');
let openSheet = null;

export function setSheet(name = null) {
  const previous = openSheet;
  openSheet = compact.matches ? name : null;
  for (const key of ['controls', 'inspector']) {
    const panel = $(key + '-pane');
    const expanded = key === openSheet;
    panel.classList.toggle('is-open', expanded);
    panel.inert = compact.matches && !expanded;
    $('open-' + key).setAttribute('aria-expanded', String(expanded));
    if (expanded) panel.scrollTop = 0;
  }
  $('sheet-backdrop').hidden = !openSheet;
  document.querySelector('.center-stage').inert = Boolean(openSheet);
  document.querySelector('.topbar').inert = Boolean(openSheet);
  if (openSheet) $(openSheet + '-pane').querySelector('[data-close-sheet]').focus();
  else if (previous && compact.matches) $('open-' + previous).focus({ preventScroll: true });
}

function bindPanels() {
  const menu = document.querySelector('.app-menu');
  setSheet();
  compact.addEventListener('change', () => setSheet());
  for (const key of ['controls', 'inspector']) $('open-' + key).onclick = () => setSheet(key);
  document.querySelectorAll('[data-close-sheet], #sheet-backdrop').forEach(el => el.onclick = () => setSheet());
  document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.open = false; });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (openSheet) setSheet();
    if (menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
    $('search-dropdown').hidden = true;
  });
}

// Display a leader only when the corresponding model is visible in an
// unmodified reference view. Anchor each dot to the visible model surface.
const landmarks = {
  hra: {
  front: [
    ['Brain', 'brain', 'Allen_middle_frontal_gyrus_R', 0.115, 1],
    ['Lungs', 'lung', 'VH_M_right_anterior_bronchopulmonary_segment', 0.204, -1],
    ['Heart', 'heart', 'VH_M_heart_left_ventricle', 0.255, 1],
    ['Liver', 'liver', 'VH_M_right_anteroinferior_segment', 0.332, -1],
    ['Pelvis', 'pelvis', 'VH_M_ilium_compact_bone_L', 0.424, 1],
    ['Right femur', 'knee_right', 'VH_M_femur_R', 0.68, -1],
    ['Left tibia', 'knee_left', 'VH_M_tibia_L', 0.765, 1],
  ],
  back: [
    ['Brain', 'brain', 'Allen_occipital_pole_R', 0.128, -1],
    ['Spinal cord', 'spinal_cord', 'VH_M_sixth_thoracic_spinal_cord_segment', 0.21, 1],
    ['Spleen', 'spleen', 'VH_M_diaphragmatic_surface_of_spleen', 0.285, -1],
    ['Right kidney', 'kidney_right', 'VH_M_kidney_capsule_R', 0.34, 1],
    ['Pelvis', 'pelvis', 'VH_M_ilium_compact_bone_L', 0.43, -1],
    ['Right femur', 'knee_right', 'VH_M_femur_R', 0.65, 1],
    ['Left tibia', 'knee_left', 'VH_M_tibia_L', 0.785, -1],
  ],
  },
  heart: {
    front: [
      ['Right atrium', 'heart', 'VH_M_right_cardiac_atrium', 0.323, -1],
      ['Right ventricle', 'heart', 'VH_M_heart_right_ventricle', 0.69, -1],
      ['Left ventricle', 'heart', 'VH_M_heart_left_ventricle', 0.585, 1],
    ],
    back: [
      ['Left atrium', 'heart', 'VH_M_left_cardiac_atrium', 0.285, -1],
      ['Right atrium', 'heart', 'VH_M_right_cardiac_atrium', 0.334, 1],
      ['Left ventricle', 'heart', 'VH_M_heart_left_ventricle', 0.674, -1],
    ],
  },
  bone: {
    front: [
      ['Frontal bone', 'bp3d_skeleton_full', 'frontal-bone', 0.14, 1],
      ['Clavicle', 'bp3d_skeleton_full', 'right-clavicle', 0.2, -1],
      ['Humerus', 'bp3d_skeleton_full', 'left-humerus', 0.31, 1],
      ['Ulna', 'bp3d_skeleton_full', 'right-ulna', 0.43, -1],
      ['Hip bone', 'bp3d_skeleton_full', 'left-hip-bone', 0.53, 1],
      ['Femur', 'bp3d_skeleton_full', 'right-femur', 0.65, -1],
      ['Patella', 'bp3d_skeleton_full', 'left-patella', 0.735, 1],
      ['Tibia', 'bp3d_skeleton_full', 'right-tibia', 0.82, -1],
    ],
    back: [
      ['Occipital bone', 'bp3d_skeleton_full', 'occipital-bone', 0.14, -1],
      ['Scapula', 'bp3d_skeleton_full', 'right-scapula', 0.195, 1],
      ['Humerus', 'bp3d_skeleton_full', 'left-humerus', 0.29, -1],
      ['Ulna', 'bp3d_skeleton_full', 'right-ulna', 0.42, 1],
      ['Sacrum', 'bp3d_skeleton_full', 'sacrum', 0.465, -1],
      ['Femur', 'bp3d_skeleton_full', 'right-femur', 0.65, 1],
      ['Fibula', 'bp3d_skeleton_full', 'left-fibula', 0.78, -1],
    ],
  },
  muscle: {
    front: [
      ['Frontalis', 'bp3d_muscles_full', 'left-frontalis', 0.127, 1],
      ['Pectoralis major', 'bp3d_muscles_full', 'sternocostal-part-of-right-pectoralis-major', 0.197, -1],
      ['Deltoid', 'bp3d_muscles_full', 'acromial-part-of-left-deltoid', 0.245, 1],
      ['Biceps brachii', 'bp3d_muscles_full', 'long-head-of-right-biceps-brachii', 0.317, -1],
      ['External oblique', 'bp3d_muscles_full', 'left-external-oblique', 0.392, 1],
      ['Rectus femoris', 'bp3d_muscles_full', 'right-rectus-femoris', 0.602, -1],
      ['Vastus lateralis', 'bp3d_muscles_full', 'left-vastus-lateralis', 0.67, 1],
      ['Tibialis anterior', 'bp3d_muscles_full', 'right-tibialis-anterior', 0.8, -1],
    ],
    back: [
      ['Trapezius', 'bp3d_muscles_full', 'transverse-part-of-left-trapezius', 0.17, -1],
      ['Triceps brachii', 'bp3d_muscles_full', 'long-head-of-right-triceps-brachii', 0.266, 1],
      ['Latissimus dorsi', 'bp3d_muscles_full', 'left-latissimus-dorsi', 0.337, -1],
      ['Gluteus maximus', 'bp3d_muscles_full', 'right-gluteus-maximus', 0.501, 1],
      ['Biceps femoris', 'bp3d_muscles_full', 'long-head-of-left-biceps-femoris', 0.62, -1],
      ['Gastrocnemius', 'bp3d_muscles_full', 'medial-head-of-right-gastrocnemius', 0.76, 1],
    ],
  },
};

// A projected vertex can be behind a different surface, especially on the
// anterior heart. Find a clear patch of the named structure using the same
// depth ordering as picking. Omit the label if no such patch is visible.
const probe = new Raycaster();
function visibleAnchor(mesh, label, camera, candidates, width, height) {
  const box = mesh.geometry.boundingBox;
  const wanted = label.model === 'hra' && !label.key.startsWith('knee_')
    ? hit => hit.userData.organKey === label.key : hit => hit === mesh;
  function test(v) {
    probe.setFromCamera(v, camera);
    const hit = probe.intersectObjects(candidates, false)[0];
    return hit && wanted(hit.object) ? hit.point : null;
  }
  const target = new Vector3();
  const cardiac = label.model === 'heart';
  const steps = cardiac ? 9 : 7;
  const hits = new Map();
  // Start inside the silhouette. A vertex on its outline can be a valid
  // triangle hit yet visually point at the background after subpixel rounding.
  const samples = [];
  for (let j = 0; j < steps; j++) for (let i = 0; i < steps; i++) {
    const u = (i + 0.5) / steps, v = (j + 0.5) / steps;
    samples.push({ i, j, u, v, distance:Math.hypot(u - 0.5, v - 0.5) });
  }
  samples.sort((a,b) => a.distance - b.distance);
  for (const {i,j,u,v} of samples) {
    target.set(box.min.x + u * (box.max.x - box.min.x),
               box.min.y + v * (box.max.y - box.min.y),
               (box.max.z + box.min.z) / 2);
    const point = test(target.applyMatrix4(mesh.matrixWorld).project(camera));
    if (!point) continue;
    if (!cardiac) {
      if (test({ x:target.x - 1.5/width, y:target.y }) && test({ x:target.x + 1.5/width, y:target.y }) &&
          test({ x:target.x, y:target.y - 1.5/height }) && test({ x:target.x, y:target.y + 1.5/height })) return point;
    } else {
      hits.set(j * 100 + i, point);
    }
  }
  let best = null, max = -Infinity;
  for (const [index, point] of hits) {
    let score = 0;
    for (const neighbour of hits.keys()) {
      const d = Math.hypot((index % 100) - (neighbour % 100), Math.floor(index / 100) - Math.floor(neighbour / 100));
      score += 1 / (1 + d ** 2);
    }
    if (score > max) { max = score; best = point; }
  }
  return best;
}

// Camera target-plane length only. A perspective image has no single scale
// at every depth. Both reference families use metres in this renderer.
function updateScale(engine, camera, target) {
  const scale = $('focus-scale');
  const height = engine.container.clientHeight;
  scale.hidden = !height || !engine.selection || engine.explodeFactor > 0 || engine.clipAxis !== 'off'
    || !!engine._camTween || !$('load-status-badge').classList.contains('is-ready') || !$('empty-layers').hidden;
  if (scale.hidden) return;
  const mmPerPx = 2000 * camera.position.distanceTo(target) / (height * camera.projectionMatrix.elements[5]);
  const max = mmPerPx * Math.min(100, engine.container.clientWidth * 0.27);
  const unit = 10 ** Math.floor(Math.log10(max));
  const mm = Number(((max / unit >= 5 ? 5 : max / unit >= 2 ? 2 : 1) * unit).toPrecision(5));
  const text = (mm >= 100 ? mm / 10 + ' cm' : mm + ' mm') + ' at focus';
  if (scale.firstElementChild.textContent !== text) scale.firstElementChild.textContent = text;
  scale.lastElementChild.style.width = mm / mmPerPx + 'px';
}

// Use measured hit areas, including the invisible padding on touch buttons.
// Keep leaders in their assigned order when two labels share a margin.
function placeLandmark(button, edge, row, pointX, tx, w, h, occupied) {
  const width = button.offsetWidth, height = button.offsetHeight;
  if (edge * (tx - pointX) < width / 2 + 10 || tx - width / 2 < 4 || tx + width / 2 > w - 4) return null;
  const left = tx - width / 2, right = tx + width / 2;
  const ideal = h * row;
  let top = Math.max(4, ideal - height / 2);
  const blockers = occupied.filter(q => left < q.right + 4 && right > q.left - 4).sort((a,b) => a.top - b.top);
  for (const q of blockers) {
    if (top + height < q.top - 3) break;
    top = Math.max(top, q.bottom + 4);
  }
  const ty = top + height / 2;
  if (top + height > h - 4 || ty - ideal > Math.max(36, h * 0.09)) return null;
  occupied.push({top, left, right, bottom:top + height});
  button.style.left = tx + 'px';
  button.style.top = ty + 'px';
  return { ty, end:tx - edge * (width / 2 + 5) };
}

export function createLandmarks(engine, select) {
  const host = $('landmarks');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  host.appendChild(svg);
  const labels = [];
  for (const [model, views] of Object.entries(landmarks)) for (const [side, list] of Object.entries(views)) {
    for (const [title, key, name, row, edge] of list) {
      const button = document.createElement('button');
      button.type = 'button';
      button.hidden = true;
      button.textContent = title;
      button.className = edge > 0 ? 'at-end' : 'at-start';
      const entry = engine.anatomy.organs.get(key);
      button.onclick = () => select(model !== 'hra' || key.startsWith('knee_') ? entry.nodes.get(name) : entry.organ);
      const line = document.createElementNS(svg.namespaceURI, 'path');
      const dot = document.createElementNS(svg.namespaceURI, 'circle');
      dot.setAttribute('r', 2.8);
      svg.append(line, dot);
      host.appendChild(button);
      labels.push({ button, line, dot, key, name, row, edge, side, model });
    }
  }

  return (camera, target) => {
    const direction = camera.position.clone().sub(target).normalize();
    const side = direction.z > 0.998 ? 'front' : direction.z < -0.998 ? 'back'
      : direction.x > 0.998 ? 'left' : direction.x < -0.998 ? 'right' : 'oblique';
    $('camera-side').value = side;
    updateScale(engine, camera, target);
    const lr = $('side-labels');
    lr.hidden = !['front', 'back'].includes(side);
    lr.firstElementChild.textContent = side === 'front' ? 'R' : 'L';
    lr.lastElementChild.textContent = side === 'front' ? 'L' : 'R';
    const body = !engine.selection && engine.activeSystemFilter === 'WHOLE_BODY' && engine.preset === 'whole_body';
    const heart = engine.selection === engine.anatomy.organs.get('heart').organ && host.parentElement.clientWidth >= 560;
    const allow = (body || heart) && !lr.hidden && !engine.explodeFactor && engine.clipAxis === 'off'
      && engine.autoFrame && !engine._camTween;
    $('label-toggle').disabled = !allow;
    host.hidden = !allow || engine.organGroups.size + engine.failed.size < engine.anatomy.organs.size || $('label-toggle').getAttribute('aria-pressed') !== 'true';
    if (host.hidden) return;
    const {width:w, height:h, top, left} = host.getBoundingClientRect();
    const occupied = [];
    for (const el of host.parentElement.querySelectorAll('.view-orientation, #reset-view, #isolate, #focus-scale, .stage-tools, #side-labels span, #load-status-badge')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) occupied.push({ left:r.left-left, top:r.top-top, right:r.right-left, bottom:r.bottom-top });
    }
    const model = heart ? 'heart' : engine.family === 'hra' ? 'hra' : engine.layers.musculature ? 'muscle' : 'bone';
    const candidates = engine.meshes.filter(m => m.visible && m.userData.pickable && engine.organGroups.get(m.userData.organKey)?.visible);
    const cacheKey = [model, side, w, h, ...Object.values(engine.layers), engine.isolated, ...camera.matrixWorld.elements.map(n => n.toFixed(5))].join('|');
    for (const label of labels) {
      const { button, dot, line, row, edge, key, name } = label;
      const mesh = engine.meshByKey.get(`${key}/${name}`);
      const show = label.model === model && label.side === side && mesh?.visible && engine.organGroups.get(key).visible;
      button.hidden = !show;
      line.style.display = dot.style.display = show ? '' : 'none';
      if (!show) continue;
      if (label.cacheKey !== cacheKey) {
        label.cacheKey = cacheKey;
        label.anchor = visibleAnchor(mesh, label, camera, candidates, w, h);
      }
      if (!label.anchor) {
        button.hidden = true;
        dot.style.display = line.style.display = 'none';
        continue;
      }
      const p = label.anchor.clone().project(camera);
      const x = (p.x + 1) * w / 2, y = (1 - p.y) * h / 2;
      const tx = w / 2 + edge * (heart ? w * 0.364 : Math.min(w * 0.333, h * 0.39));
      // Keep compact labels out of the hands, which extend into the margins.
      const crowded = w < 530 && ((row > 0.395 && row < 0.56)
        || (row > 0.29 && row < 0.36 && model === 'hra' && h > w * 1.3));
      const placement = !crowded && placeLandmark(button, edge, row, x, tx, w, h, occupied);
      if (!placement) {
        button.hidden = true;
        dot.style.display = line.style.display = 'none';
        continue;
      }
      const {ty, end} = placement;
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', y);
      line.setAttribute('d', `M ${x} ${y} L ${x + (end - x) * 0.42} ${ty} H ${end}`);
    }
  };
}

export function bindAtlasTools(engine, goTo, resetLayers) {
  bindPanels();
  const controls = $('controls-pane');
  const slider = $('clip-slider'), explode = $('explode-slider');
  const warning = $('clear-diagram');
  function updateSection(axis) {
    const off = axis === 'off';
    // Slicing an exploded assembly has no anatomical plane of reference.
    if (!off && engine.explodeFactor) setSeparation(0);
    slider.disabled = off;
    const position = engine.setClipping(axis, slider.valueAsNumber / 100);
    $('clip-val').textContent = off ? 'Off' : position + ' mm';
    slider.setAttribute('aria-valuetext', $('clip-val').textContent);
    warning.hidden = off;
    warning.textContent = `Section · ${position} mm ×`;
    controls.querySelectorAll('[data-axis]').forEach(b => {
      b.classList.toggle('active', b.dataset.axis === axis);
      b.setAttribute('aria-pressed', String(b.dataset.axis === axis));
    });
  }
  function setSeparation(amount) {
    if (amount && engine.clipAxis !== 'off') updateSection('off');
    explode.value = amount;
    $('explode-val').textContent = amount + '%';
    engine.setExplodeFactor(amount / 100);
    warning.hidden = !amount;
    warning.textContent = 'Separated models · restore ×';
  }
  function clearDiagram() {
    slider.value = 0;
    updateSection('off');
    setSeparation(0);
  }
  controls.querySelectorAll('[data-axis]').forEach(b => b.onclick = () => {
    slider.value = 0;
    updateSection(b.dataset.axis);
  });
  slider.oninput = () => updateSection(engine.clipAxis);
  explode.oninput = () => setSeparation(explode.valueAsNumber);
  warning.onclick = clearDiagram;
  $('reset-view').onclick = () => {
    clearDiagram();
    resetLayers();
    $('label-toggle').setAttribute('aria-pressed', 'true');
    goTo('whole_body');
  };
  $('label-toggle').onclick = e => {
    const btn = e.currentTarget;
    btn.setAttribute('aria-pressed', String(btn.getAttribute('aria-pressed') !== 'true'));
    engine.needsRender = true;
  };
  $('isolate').onclick = e => {
    engine.setIsolated(!engine.isolated);
    e.currentTarget.setAttribute('aria-pressed', String(engine.isolated));
    e.currentTarget.textContent = engine.isolated ? 'Show context' : 'Isolate';
  };
  $('phase-tint').onchange = e => {
    engine.phaseTint = e.target.checked;
    engine.updateVisibilityAndHighlighting();
  };
  $('camera-side').onchange = e => engine.orient(e.target.value);
  document.querySelectorAll('[data-zoom]').forEach(b => b.onclick = () => engine.zoom(Number(b.dataset.zoom)));
  $('reset-camera').onclick = () => {
    engine.autoFrame = true;
    engine.frame();
  };
  document.querySelectorAll('[data-cam]').forEach(b => b.onclick = () => {
    clearDiagram();
    goTo(b.dataset.cam);
  });

  const stage = document.querySelector('.center-stage');
  const expand = $('toggle-deck-size-btn');
  function toggleExpanded(value) {
    stage.classList.toggle('deck-expanded', value);
    expand.textContent = value ? 'Compact' : 'Expand';
    expand.setAttribute('aria-pressed', String(value));
  }
  function toggleTraces(show) {
    toggleExpanded(false);
    $('traces').hidden = !show;
    expand.hidden = !show;
    $('toggle-traces').setAttribute('aria-expanded', String(show));
  }
  $('toggle-traces').onclick = () => toggleTraces($('traces').hidden);
  expand.onclick = () => toggleExpanded(!stage.classList.contains('deck-expanded'));
  toggleTraces(!compact.matches && innerHeight > 690);
  return clearDiagram;
}
