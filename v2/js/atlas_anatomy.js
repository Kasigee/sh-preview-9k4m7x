// The source bundle deliberately stays intact. Geometry identity is (organ, node),
// not an ontology identifier. Some IDs describe a parent or an entire system.
// The display corrections below apply only to the pinned releases. See ANATOMY_CHECKS.md.
export const KNEES = ['knee_left', 'knee_right'];
export const KIDNEYS = ['kidney_left', 'kidney_right'];

// Use the native, unwarped pair that already powers the movement library.
// Do not merge the BP3D skeleton with HRA long bones, pelvis, discs or skin.
export function referenceModels(atlas, native) {
  return atlas.map(o => {
    if (!o.key.startsWith('bp3d_')) return { ...o, family: 'hra' };
    const partSet = o.layer === 'musculature' ? native.muscles : native.skeleton;
    const nodes = partSet.parts.map(p => ({
      node_name: p.id, has_mesh: true, pref_label: p.label,
      ontology_id: p.fma?.replace(/^FMA(?=\d)/, 'FMA:') || null,
      triangle_count: p.triangles, bbox_min: p.bboxMin, bbox_max: p.bboxMax, center: p.centroid,
      side: p.side, group: p.group,
    }));
    return {
      key: o.key, label: o.label, family: 'bp3d', organ_system_id: o.organ_system_id,
      layer: o.layer, primary_ontology_id: o.primary_ontology_id,
      priority: o.priority, glb_rel_url: 'assets/models/anatomy/' + partSet.file,
      nodes, center: [0, 0, 0], version: native.source.version, license: native.source.license,
    };
  });
}

const organTitles = {
  lung: 'Lungs', main_bronchus: 'Main bronchi', intervertebral_disk: 'Intervertebral discs',
  bp3d_skeleton_full: 'Skeleton', bp3d_muscles_full: 'Skeletal muscles',
  blood_vasculature: 'Blood vessels', lymph_node: 'Lymph nodes',
  adipose: 'Abdominal fat', prostate: 'Prostate and ducts',
};
const fixes = {
  blood_vasculature: ['v1.3', {
    VH_M_left_renal_artery: ['Right renal artery', 'UBERON:0001185', 'The vessel runs to the right kidney. The source sides are reversed.'],
    VH_M_right_renal_artery: ['Left renal artery', 'UBERON:0001186', 'The vessel runs to the left kidney. The source sides are reversed.'],
    VH_M_superior_mesenteric_vein: ['Superior mesenteric vein', null, 'The mesh is in the venous tree. Its source term refers to an artery.'],
    VH_M_superior_rectal_vein: ['Superior rectal vein', null, 'The mesh is in the venous tree. Its source term refers to an artery.'],
  }],
  heart: ['v1.3', {
    VH_M_papillary_muscle_of_heart_anterior: ['Anterior papillary muscle', null, 'The source chamber label conflicts with the location beside the right ventricular wall.'],
    VH_M_heart_left_ventricle: ['Left ventricle', 'UBERON:0002084'],
    VH_M_heart_right_ventricle: ['Right ventricle', 'UBERON:0002080'],
    VH_M_left_cardiac_atrium: ['Left atrium', 'UBERON:0002079'],
    VH_M_right_cardiac_atrium: ['Right atrium', 'UBERON:0002078'],
  }],
  lung: ['v1.4', {
    VH_M_right_anterior_basal_bronchus: ['Right anterior basal segmental bronchus', null, 'The source term describes a posterior bronchus. The mesh lies in the anterior basal region.'],
    VH_M_right_apical_bronchus: ['Right apical segmental bronchus', null, 'The source term also identifies a separate superior segmental bronchus. This branch enters the apical region.'],
    VH_M_left_posetrior_basal_bronchopulmonary_segment: ['Left posterior basal bronchopulmonary segment', null, 'The source term points to a bronchus. A separate mesh models that bronchus.'],
  }],
  prostate: ['v1.2', {
    VH_M_vas_deferens_L: ['Right vas deferens', null, 'Side follows the position in the body. The source suffix is reversed.'],
    VH_M_vas_deferens_R: ['Left vas deferens', null, 'Side follows the position in the body. The source suffix is reversed.'],
  }],
  thymus: ['v1.3', {
    VH_M_thymus_lobe_L: ['Thymic lobe A', null, 'The lobes overlap and the source side labels are uncertain.'],
    VH_M_thymus_lobe_R: ['Thymic lobe B', null, 'The lobes overlap and the source side labels are uncertain.'],
  }],
};

function capitalise(name) {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function isVenous(name) {
  return /vein|venous|vena_cava|coronary_sinus/i.test(name);
}

function describeNode(organ, node) {
  const key = organ.key;
  const name = node.node_name;
  const fix = fixes[key];
  if (fix && organ.version === fix[0] && fix[1][name]) return fix[1][name];

  let label = node.pref_label || name.replace(/^(?:Allen_|VH_M_)/, '').replaceAll('_', ' ');
  let id = node.ontology_id;
  if (key === 'brain' && organ.version === 'v1.4' && /^Allen_.+_[LR]$/.test(name)) {
    // All 141 homologous pairs run counter to the body's +X = subject left.
    // Indicate halves of midline structures without calling them paired organs.
    const left = name.endsWith('_R');
    label = label.replace(/^(left|right) /i, '').replace(/ [LR]$/, '');
    if (name.startsWith('Allen_putamen_')) id = left ? 'UBERON:0008884' : 'UBERON:0008885';
    const side = left ? 'left' : 'right';
    if (name.startsWith('Allen_frontal_pole_')) {
      return [`Unverified brain region · ${side}`, null, 'The source calls this the frontal pole but its position is posterior. The label needs review.'];
    }
    return [`${capitalise(label)} · ${side} side`, id,
      'Side follows the displayed body. The Allen file uses the opposite side suffix throughout.'];
  }
  if (key.startsWith('bp3d_')) return [capitalise(label), id];
  if (key === 'pelvis' && /^VH_M_(ilium|ischium|pubis)_/.test(name)) {
    const [, , region, tissue] = name.split('_');
    label = region + ' · ' + tissue + ' bone';
  }
  if (key === 'lung' && name.startsWith('VH_M_hilum_')) {
    const part = name.split('_')[3];
    label = 'lung hilum' + (part.length > 1 ? ' · ' + part + ' part' : '');
  }
  if (key === 'adipose') {
    if (name.includes('LUQ')) label += ' · left upper quadrant';
    if (name.includes('RUQ')) label += ' · right upper quadrant';
    if (name.includes('umbilicus')) label += ' · umbilical region';
  }
  if (KNEES.includes(key)) {
    if (name.includes('meniscus')) label = 'knee meniscus';
    const part = name.match(/_(frontal|inf|sup)(?:_[LR])?$/)?.[1];
    if (part) label += ' · ' + ({ frontal: 'frontal', inf: 'inferior', sup: 'superior' })[part];
  }
  if (key === 'intervertebral_disk' && organ.version === 'v1.0') {
    // Source nucleus labels use a different vertebral numbering convention.
    // Describe the disc it occupies only if its position agrees with the shell.
    const shells = organ.nodes.filter(n => n.has_mesh && n.node_name.startsWith('VH_M_intervertebral_disk'))
      .sort((a, b) => b.center[1] - a.center[1]);
    const levels = 'C2 C3 C4 C5 C6 C7 T1 T2 T3 T4 T5 T6 T7 T8 T9 T10 T11 T12 L1 L2 L3 L4 L5'.split(' ');
    const i = shells.findIndex(n => Math.abs(n.center[1] - node.center[1]) < 0.003);
    if (i >= 0 && shells.length === 22) {
      const level = levels[i] + '–' + levels[i + 1];
      if (name.includes('nucleus_pulposus')) {
        return ['Nucleus pulposus · ' + level, null, 'Level follows the surrounding disc in this model. The original nucleus labels use a different numbering convention.'];
      }
      return ['Intervertebral disc · ' + level, id];
    }
  }
  const side = name.match(/(?:^|[_-])(left|right|L|R)(?=[_-]|$)/)?.[1];
  if (side && !/\b(left|right)\b/i.test(label)) {
    label = label.replace(/ [LR](?= |$)/g, '');
    label = (side === 'L' || side === 'left' ? 'Left ' : 'Right ') + label.charAt(0).toLowerCase() + label.slice(1);
  }
  if (/^VH_M_renal_(papilla|pyramid)_[LR]_[a-z]$/.test(name)) label += ' ' + name.slice(-1).toUpperCase();
  return [capitalise(label), id];
}

function makeEntry(group, node = null) {
  const [title, id, note] = node
    ? describeNode(group, node)
    : [organTitles[group.key] || capitalise(group.label), group.primary_ontology_id];
  return {
    title, id, note, family: group.family, keys: [group.key], system: group.organ_system_id,
    nodeName: node?.node_name || null, source: node, layer: group.key === 'adipose' ? 'adipose' : group.layer,
  };
}

export function buildAnatomy(manifests) {
  const organs = new Map();
  const entries = [];
  for (const group of manifests) {
    const organ = makeEntry(group);
    const nodes = new Map();
    const byTitle = new Map();
    for (const node of group.nodes) {
      if (!node.has_mesh) continue;
      // The same vertices also occur in the dedicated renal pelvis assets.
      if (group.key.startsWith('ureter_') && /^VH_M_renal_pelvis_[LR]$/.test(node.node_name)) continue;
      const entry = makeEntry(group, node);
      nodes.set(entry.nodeName, entry);
      if (!byTitle.has(entry.title)) byTitle.set(entry.title, []);
      byTitle.get(entry.title).push(entry);
    }
    for (const matches of byTitle.values()) {
      if (matches.length > 1) matches.forEach((m, i) => { m.title += ` · ${i + 1}`; });
    }
    organs.set(group.key, { group, organ, nodes });
    entries.push(organ, ...nodes.values());
  }

  const kidneys = { ...organs.get('kidney_left').organ, title: 'Kidneys', keys: KIDNEYS, id: 'UBERON:0002113' };
  const knees = { ...organs.get('knee_left').organ, title: 'Knees', keys: KNEES, id: null };
  const byId = new Map([['UBERON:0002113', kidneys], ['UBERON:0002048', organs.get('lung').organ]]);
  // A single ontology ID is not enough to pick one of many sides or regions.
  // Resolve an ambiguous term to all matching parts, never an arbitrary mesh.
  for (const { organ, nodes } of organs.values()) {
    for (const item of nodes.values()) {
      if (!item.id || item.id === organ.id) continue;
      const other = byId.get(item.id);
      // When an FMA term is represented in both specimens, retain the
      // original HRA deep link. A search still offers both labelled models.
      if (other && other.family !== item.family) continue;
      if (!other) byId.set(item.id, item);
      else {
        const parts = [...(other.parts || [other]), item];
        byId.set(item.id, {
          ...item, source: null, nodeName: null, parts,
          keys: [...new Set(parts.flatMap(p => p.keys))],
          title: capitalise(item.title.replace(/\s· .+$/, '').replace(/^(?:left|right) /i, '').replace(/ [A-Z]$/, '')) + ' (group)',
        });
      }
    }
  }
  for (const { organ } of organs.values()) if (organ.id) byId.set(organ.id, organ);
  const searchEntries = [kidneys, knees, ...entries].filter(e => !e.nodeName || e.title !== organs.get(e.keys[0]).organ.title);
  function search(query, family = 'hra') {
    const q = query.toLowerCase().trim();
    const terms = q.split(/\s+/);
    return searchEntries.map(item => {
      const name = item.title.toLowerCase();
      const id = item.id?.toLowerCase() || '';
      const parent = organs.get(item.keys[0]).organ;
      const corpus = [name, id, parent.title, ...item.keys].join(' ').toLowerCase().replaceAll('_', ' ');
      const rank = name === q || id === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2
        : terms.every(t => corpus.includes(t)) ? 3 : 4;
      return { item, rank };
    }).filter(hit => hit.rank < 4).sort((a, b) => a.rank - b.rank ||
      Number(!!a.item.nodeName) - Number(!!b.item.nodeName) ||
      Number(b.item.family === family) - Number(a.item.family === family) || a.item.title.length - b.item.title.length)
      .map(hit => hit.item);
  }
  return { organs, kidneys, knees, byId, search };
}

export function matchesEntry(entry, key, name) {
  if (!entry) return false;
  if (entry.parts) return entry.parts.some(p => matchesEntry(p, key, name));
  return entry.keys.includes(key) && (!entry.nodeName || entry.nodeName === name);
}
