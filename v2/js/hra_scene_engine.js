// Three.js reference body. Never mutate source vertex positions or scale neighbouring
// anatomical parts separately. Exploded view is explicitly a diagram mode.
import { matchesEntry, KNEES, isVenous } from './atlas_anatomy.js?v=2.4.0';
import * as THREE from 'three';
import { modelScene } from './model_loader.js?v=2.4.0';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const SYSTEM_PALETTE = {
  'SYS:CARDIOVASCULAR':  { color: 0xb8332c, roughness: 0.34, clearcoat: 0.45 },
  'SYS:RESPIRATORY':     { color: 0xc97f79, roughness: 0.52, clearcoat: 0.22 },
  'SYS:NERVOUS':         { color: 0xd8c3b8, roughness: 0.46, clearcoat: 0.28 },
  'SYS:RENAL':           { color: 0x8f4632, roughness: 0.32, clearcoat: 0.48 },
  'SYS:HEPATOBILIARY':   { color: 0x733224, roughness: 0.30, clearcoat: 0.52 },
  'SYS:GASTROINTESTINAL':{ color: 0xc98b70, roughness: 0.40, clearcoat: 0.35 },
  'SYS:ENDOCRINE':       { color: 0xd1a256, roughness: 0.44, clearcoat: 0.30 },
  'SYS:IMMUNE':          { color: 0x7d3545, roughness: 0.36, clearcoat: 0.38 },
  'SYS:MUSCULOSKELETAL': { color: 0xdcd6c8, roughness: 0.58, clearcoat: 0.12 },
  'SYS:INTEGUMENTARY':   { color: 0xc9a897, roughness: 0.65, clearcoat: 0.08 },
};

export class HraSceneEngine {
  constructor(canvasContainer, anatomy, callbacks = {}) {
    this.container = canvasContainer;
    this.anatomy = anatomy;
    this.onView = callbacks.onView || (() => {});
    this.failed = new Set();
    this.needsRender = true;
    this.autoFrame = true;
    this.preset = 'whole_body';
    this.family = 'hra';
    this.isolated = false;
    this.phaseTint = false;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.onSelectMesh = callbacks.onSelectMesh || (() => {});
    this.onHoverMesh = callbacks.onHoverMesh || (() => {});
    this.onLoadProgress = callbacks.onLoadProgress || (() => {});

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.001, 32);
    this.camera.position.set(0, 0, 3.4);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.93;
    this.renderer.localClippingEnabled = true;
    this.container.appendChild(this.renderer.domElement);

    // Subtle studio PBR environment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.46;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xfffaf5, 0x434c55, 0.6);
    const dirKey = new THREE.DirectionalLight(0xfff3db, 1.96);
    dirKey.position.set(-1.8, 2.4, 2.6);
    const dirRim = new THREE.DirectionalLight(0xb4fff3, 1.68);
    dirRim.position.set(2.2, 1.1, -1.8);
    this.scene.add(hemi, dirKey, dirRim);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = 0.022;
    this.controls.maxDistance = 12;
    this.controls.addEventListener('change', () => { this.needsRender = true; });
    this.controls.addEventListener('start', () => {
      this.autoFrame = false;
      this._camTween = null;
      this.onHoverMesh(null);
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => { this.needsRender = true; });

    this.bodyRoot = new THREE.Group();
    this.scene.add(this.bodyRoot);

    // Axis in the reference body's coordinates, in metres.
    this.clipAxis = 'off'; // 'off' | 'x' | 'y' | 'z'
    this.clipOffset = 0.0;
    this.clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0.0);

    // Layer visibility & dissection state
    this.layers = {
      skin: true,
      vasculature: true,
      skeleton: true,
      musculature: false,
      organs: true,
      serosa: false,
      adipose: false,
    };
    this.activeSystemFilter = 'WHOLE_BODY';
    this.selection = null;
    this.explodeFactor = 0.0; // 0..1

    // Registries populated as GLBs load
    this.organGroups = new Map();        // organKey -> THREE.Group
    this.meshes = [];
    this.meshByKey = new Map();
    this.phaseMeshes = [];

    // Camera fly-to tween state
    this._camTween = null;

    // Pointer / Raycaster interaction
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this._downPos = { x: 0, y: 0 };
    this._bindPointerEvents();

    this.resize();
    window.addEventListener('resize', () => this.resize());
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObs = new ResizeObserver(() => this.resize());
      this._resizeObs.observe(this.container);
    }
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return; // Hidden tab
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.autoFrame) this.frame(false);
    this.needsRender = true;
  }

  async loadAllHraOrgans(organManifests) {
    const loader = new GLTFLoader();
    // A Biology link should show its target before unrelated large models.
    const wanted = this.selection?.keys || [];
    const priority = o => wanted.includes(o.key) ? -1 : o.priority;
    const sorted = [...organManifests].sort((a, b) => priority(a) - priority(b));
    let completed = 0;
    const total = sorted.length;

    const loadOne = async orgMeta => {
      try {
        const scene = await modelScene(loader, orgMeta.glb_rel_url);
        this._registerLoadedOrgan(orgMeta, scene);
        if (this.autoFrame && this.selection?.keys.includes(orgMeta.key)) this.frame(false);
      } catch (err) {
        console.warn('GLB load warning:', orgMeta.key, err);
        this.failed.add(orgMeta.key);
      } finally {
        this.onLoadProgress(++completed, total, orgMeta);
      }
    };

    const concurrency = 4;
    let idx = 0;
    const workers = Array.from({ length: concurrency }, async () => {
      while (idx < sorted.length) {
        const cur = sorted[idx++];
        await loadOne(cur);
      }
    });
    await Promise.all(workers);
    this.updateVisibilityAndHighlighting();
    if (this.autoFrame) this.frame(false);
  }

  _registerLoadedOrgan(orgMeta, gltfScene) {
    const wrapper = new THREE.Group();
    wrapper.name = `organ_${orgMeta.key}`;
    wrapper.userData = {
      family: orgMeta.family,
      organKey: orgMeta.key,
      organSystemId: orgMeta.organ_system_id,
      layer: this.anatomy.organs.get(orgMeta.key).organ.layer,
      baseCenter: new THREE.Vector3(...orgMeta.center),
    };

    const { nodes, organ } = this.anatomy.organs.get(orgMeta.key);
    const pal = SYSTEM_PALETTE[orgMeta.organ_system_id] || SYSTEM_PALETTE['SYS:CARDIOVASCULAR'];
    const isSkin = orgMeta.key === 'skin';
    const isVasc = orgMeta.key === 'blood_vasculature';
    const isBone = orgMeta.layer === 'skeleton';
    const isMuscle = orgMeta.layer === 'musculature';

    const parts = [];
    gltfScene.traverse((obj) => {
      if (!obj.isMesh) return;
      // Walk up ancestors if mesh is an unnamed primitive child of a named glTF node
      let namedNode = obj;
      while (namedNode && !nodes.has(namedNode.name)) namedNode = namedNode.parent;
      const entry = nodes.get(namedNode?.name);
      if (!entry) {
        // The separately modelled renal pelvis occurs again inside each ureter GLB.
        obj.visible = false;
        if (!/^VH_M_renal_pelvis_[LR]$/.test(obj.name)) console.warn('Unknown mesh', orgMeta.key, obj.name);
        return;
      }
      let baseColor = pal.color;
      let roughness = pal.roughness;
      let clearcoat = pal.clearcoat;
      let transparent = false;
      let opacity = 1.0;

      const nmLower = entry.nodeName.toLowerCase();
      if (isSkin) {
        baseColor = 0x75b7bc;
        transparent = true;
        opacity = 0.28;
        roughness = 0.8;
        clearcoat = 0;
      } else if (orgMeta.key === 'adipose') {
        baseColor = 0xeab665;
      } else if (isVasc) {
        // Code vessel type, not oxygen saturation (including the pulmonary circuit).
        baseColor = isVenous(nmLower) ? 0x4574bc : 0xd83b32;
        roughness = 0.34;
        clearcoat = 0.32;
      } else if (isBone) {
        baseColor = (
          nmLower.includes('disk') || nmLower.includes('disc') ||
          nmLower.includes('cartilage') || nmLower.includes('meniscus')
        )
          ? 0x9eb8c4
          : 0xeadcc5;
        roughness = 0.65;
        clearcoat = 0.04;
      } else if (isMuscle) {
        const isTendinous = (
          nmLower.includes('tendon') || nmLower.includes('aponeurosis') ||
          nmLower.includes('tract') || nmLower.includes('retinaculum') ||
          nmLower.includes('linea-alba') || nmLower.includes('ligament')
        );
        const tone = [...nmLower.replace(/left|right/g, '')].reduce((total, ch) => total + ch.charCodeAt(0), 0);
        baseColor = isTendinous ? 0xdbc9ad : [0x982d28, 0xb43b32, 0xaa3a30, 0x933027, 0xad453a][tone % 5];
        roughness = isTendinous ? 0.58 : 0.66;
        clearcoat = 0.06;
      } else if (orgMeta.key === 'heart') {
        roughness = 0.54;
        clearcoat = 0.14;
        if (nmLower.includes('valve')) baseColor = 0xe8dfd1;
        else if (nmLower.includes('papillary')) baseColor = 0xa83b32;
        else if (nmLower.includes('right')) baseColor = 0x892c39;
        else baseColor = 0xab3028;
      } else if (orgMeta.key === 'brain') {
        const white = nmLower.includes('white_matter') || nmLower.includes('corpus_callosum');
        baseColor = white ? 0xead8c8 : 0xc7998a;
        roughness = 0.63;
        clearcoat = 0.08;
      } else if (orgMeta.key === 'trachea' || orgMeta.key === 'main_bronchus' || orgMeta.key === 'larynx') {
        baseColor = 0xd6c7be;
      }

      const mat = new THREE.MeshPhysicalMaterial({
        color: baseColor,
        roughness: Math.max(roughness, 0.45),
        metalness: 0,
        clearcoat: clearcoat * 0.66,
        clearcoatRoughness: 0.28,
        transparent,
        opacity,
        depthWrite: !transparent,
        side: isSkin ? THREE.FrontSide : THREE.DoubleSide,
        clippingPlanes: this.clipAxis === 'off' ? [] : [this.clipPlane],
      });

      if (isSkin) {
        // A light silhouette at grazing angles keeps the outline legible while
        // leaving the internal structures clear. Positions are untouched.
        mat.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
            float edge = 1.0 - abs(dot(normalize(vViewPosition), normal));
            diffuseColor.a *= 0.36 + 1.6 * edge * edge;
            #include <opaque_fragment>
          `);
        };
      }
      mat.forceSinglePass = true;
      obj.material = mat;
      obj.userData = {
        entry, organKey: orgMeta.key, organLabel: organ.title,
        organSystemId: orgMeta.organ_system_id, layer: organ.layer,
        nodeName: entry.nodeName, prefLabel: entry.title, ontologyId: entry.id,
        baseColorHex: baseColor, baseOpacity: opacity,
      };
      parts.push(obj);
      this.meshByKey.set(`${orgMeta.key}/${entry.nodeName}`, obj);
      if (orgMeta.key === 'heart' || orgMeta.key === 'lung') this.phaseMeshes.push(obj);
    });

    // A glTF mesh can parent other, separately selectable meshes (e.g. the
    // femur contains condyles). Preserve world matrices while making every
    // part independently visible and keeping its bounds local to that part.
    gltfScene.updateMatrixWorld(true);
    for (const part of parts) wrapper.attach(part);
    this.meshes.push(...parts);
    this.bodyRoot.add(wrapper);
    this.organGroups.set(orgMeta.key, wrapper);
    if (this.explodeFactor) this.setExplodeFactor(this.explodeFactor);
    this.updateVisibilityAndHighlighting();
  }

  _bindPointerEvents() {
    const dom = this.renderer.domElement;
    dom.setAttribute('aria-label', '3D anatomical reference. Drag to rotate, pinch or scroll to zoom. Use the labelled controls for keyboard navigation.');
    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary) { this._downPos = null; return; }
      this._downPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener('pointermove', (e) => {
      if (e.buttons || e.pointerType === 'touch' || this._camTween) return;
      if (this._hoverFrame) cancelAnimationFrame(this._hoverFrame);
      this._hoverFrame = requestAnimationFrame(() => {
        this._hoverFrame = null;
        this._handleHover(e);
      });
    });

    this._handleHover = (e) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const hit = this._raycastVisible();
      if (hit) {
        dom.style.cursor = 'pointer';
        this.onHoverMesh({
          x: e.clientX,
          y: e.clientY,
          ...hit.object.userData,
        });
      } else {
        dom.style.cursor = 'grab';
        this.onHoverMesh(null);
      }
    };

    dom.addEventListener('pointerleave', () => {
      cancelAnimationFrame(this._hoverFrame);
      this.onHoverMesh(null);
    });

    dom.addEventListener('pointerup', (e) => {
      if (!this._downPos || e.button !== 0 || !e.isPrimary) return;
      const dist = Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y);
      if (dist > 5) return; // orbit drag, not click
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const hit = this._raycastVisible();
      if (hit) {
        const ud = hit.object.userData;
        this.onHoverMesh(null);
        this.onSelectMesh(ud);
      }
    });
  }

  _raycastVisible() {
    if (!this.meshes.length) return null;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const candidates = this.meshes.filter(m => m.visible && this.organGroups.get(m.userData.organKey)?.visible && m.userData.pickable);
    const hits = this.raycaster.intersectObjects(candidates, false);
    if (!hits.length) return null;
    if (this.clipAxis !== 'off') {
      const valid = hits.find(h => this.clipPlane.distanceToPoint(h.point) >= 0);
      return valid || null;
    }
    return hits[0];
  }

  show({ system = 'WHOLE_BODY', preset = 'whole_body', selection = null } = {}) {
    if (selection) this.family = selection.family;
    this.activeSystemFilter = system;
    this.preset = preset;
    this.selection = selection;
    this.isolated = false;
    this.autoFrame = true;
    this.onHoverMesh(null);
    this.updateVisibilityAndHighlighting();
    this.frame(true, new THREE.Vector3(0, 0, 1));
  }

  setLayerVisible(layerName, visible) {
    this.layers[layerName] = Boolean(visible);
    this.updateVisibilityAndHighlighting();
  }

  setIsolated(isolated) {
    this.isolated = Boolean(isolated && (this.selection || this.activeSystemFilter !== 'WHOLE_BODY'));
    this.updateVisibilityAndHighlighting();
  }

  setExplodeFactor(val) {
    this.explodeFactor = Math.max(0, Math.min(1, Number(val) || 0));
    for (const grp of this.organGroups.values()) {
      const ud = grp.userData;
      if (ud.layer === 'skin') {
        grp.position.set(0, 0, 0);
        continue;
      }
      const c = ud.baseCenter.clone();
      // Diagram mode only. The reference layout is restored at zero.
      const radial = new THREE.Vector3(c.x * 1.9, (c.y - 0.30) * 0.40, c.z * 2.0);
      if (ud.layer === 'vasculature') radial.set(-0.52, 0, -0.06);
      else if (ud.layer === 'skeleton') radial.set(0.52, 0, -0.08);
      else if (ud.layer === 'musculature') radial.set(1.04, 0, -0.08);
      grp.position.copy(radial.multiplyScalar(this.explodeFactor));
    }
    this.bodyRoot.updateMatrixWorld(true);
    this.needsRender = true;
    if (this.autoFrame) this.frame(false);
  }

  setClipping(axis, fraction = 0) {
    const previous = this.clipAxis;
    this.clipAxis = ['x', 'y', 'z'].includes(axis) ? axis : 'off';
    this.clipOffset = 0;
    if (this.clipAxis !== 'off') {
      // A zero slider position bisects the current region rather than the
      // entire body. The readout still reports the reference-space offset.
      const box = this.viewBounds();
      const normal = new THREE.Vector3();
      normal[this.clipAxis] = -1;
      const min = box.min[axis], max = box.max[axis];
      this.clipOffset = THREE.MathUtils.lerp(min, max, (THREE.MathUtils.clamp(fraction, -1, 1) + 1) / 2);
      this.clipPlane.set(normal, this.clipOffset);
    }
    if (previous !== this.clipAxis) {
      const planes = this.clipAxis === 'off' ? [] : [this.clipPlane];
      for (const obj of this.meshes) {
        obj.material.clippingPlanes = planes;
        obj.material.needsUpdate = true;
      }
    }
    this.needsRender = true;
    return Number((this.clipOffset * 1000).toFixed(1));
  }

  get detailKnee() {
    return this.preset === 'knees' || this.selection?.keys.some(key => KNEES.includes(key));
  }

  updateVisibilityAndHighlighting() {
    const filtered = this.activeSystemFilter !== 'WHOLE_BODY';
    const focused = !!this.selection;
    const detail = !!this.detailKnee;
    for (const [key, group] of this.organGroups) {
      const { family, layer } = group.userData;
      // Keep complete skeletons independent. The HRA knee models include
      // the femur, patella, tibia and fibula, all also present in BP3D.
      group.visible = this.layers[layer] && family === this.family && (!detail || KNEES.includes(key));
    }
    for (const mesh of this.meshes) {
      const { organKey: key, organSystemId, layer, nodeName, baseOpacity, baseColorHex } = mesh.userData;
      const selected = matchesEntry(this.selection, key, nodeName);
      const sameGroup = this.selection?.keys.includes(key);
      const systemHit = organSystemId === this.activeSystemFilter;
      const context = focused ? !selected : filtered && !systemHit;
      const mat = mesh.material;
      mesh.visible = !context || !this.isolated;
      let opacity = baseOpacity;
      if (context) {
        // Keep a faint anatomical context without making the opposite side
        // pickable through a selected structure.
        const dense = key === 'brain' || key.startsWith('bp3d_');
        opacity = sameGroup ? (dense ? 0.048 : 0.075) : layer === 'skin' ? 0.06 : 0.018;
        if (detail && !sameGroup) mesh.visible = false;
      } else if (layer === 'skin') {
        opacity = selected || systemHit ? 0.72 : baseOpacity;
      }
      mesh.userData.pickable = !context && (layer !== 'skin' || selected || systemHit);
      // In focus views, draw the ghosted context first. Only the highlighted
      // surfaces write depth, so they still occlude each other normally. This
      // prevents stacks of translucent brain regions obscuring a deep nucleus.
      mesh.renderOrder = context ? 0 : layer === 'skin' ? 3 : 2;
      mat.color.setHex(context ? 0x709b9e : baseColorHex);
      mat.opacity = opacity;
      const blendedPass = focused || filtered || opacity < 1;
      if (mat.transparent !== blendedPass) mat.needsUpdate = true;
      mat.transparent = blendedPass;
      mat.depthWrite = opacity === 1;
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
    this.needsRender = true;
  }

  // The camera fits the projected extents of all eight box corners, including
  // depth. Width matters on phones and for a posterior or lateral view.
  viewBounds() {
    const box = new THREE.Box3();
    const include = (min, max) => box.set(new THREE.Vector3(...min), new THREE.Vector3(...max));
    const bounds = {
      whole_body: this.family === 'hra' ? [[-0.53, -0.917, -0.17], [0.53, 0.917, 0.17]]
        : [[-0.325, -0.825, -0.14], [0.325, 0.825, 0.14]],
      thorax: [[-0.21, 0.31, -0.13], [0.21, 0.65, 0.15]],
      head: [[-0.118, 0.64, -0.1], [0.118, 0.92, 0.145]],
      abdomen: [[-0.21, 0.0, -0.128], [0.21, 0.45, 0.16]],
      skull: [[-0.112, 0.57, -0.123], [0.112, 0.83, 0.113]],
      ribs: [[-0.218, 0.25, -0.148], [0.218, 0.584, 0.116]],
      hand: [[-0.335, -0.21, -0.075], [-0.192, 0.039, 0.086]],
      hips: [[-0.19, -0.119, -0.137], [0.19, 0.184, 0.105]],
      joints: [[-0.156, -0.541, -0.115], [0.156, -0.269, 0.078]],
    };
    if (this.selection && (!this.detailKnee || this.selection.nodeName || this.selection.parts)) {
      for (const mesh of this.meshes) {
        if (matchesEntry(this.selection, mesh.userData.organKey, mesh.userData.nodeName)) box.expandByObject(mesh);
      }
    } else if (this.detailKnee) {
      // The GLB includes the entire shaft of each bone. Frame just the joints.
      for (const key of this.selection?.keys || KNEES) {
        const group = this.organGroups.get(key);
        group?.traverse(obj => {
          if (obj.isMesh && !/^VH_M_(?:femur|fibula|tibia)_[LR]$/.test(obj.userData.nodeName)) box.expandByObject(obj);
        });
      }
      box.expandByScalar(0.035);
    } else if (this.preset === 'system' || this.explodeFactor > 0) {
      for (const group of this.organGroups.values()) {
        if (!group.visible) continue;
        if (this.preset === 'system' && group.userData.organSystemId !== this.activeSystemFilter) continue;
        box.expandByObject(group);
      }
    }
    if (box.isEmpty()) include(...(bounds[this.preset] || bounds.whole_body));
    return box;
  }

  frame(animate = true, direction = null) {
    const box = this.viewBounds();
    const center = box.getCenter(new THREE.Vector3());
    const out = direction || this.camera.position.clone().sub(this.controls.target).normalize();
    const right = new THREE.Vector3().crossVectors(this.camera.up, out).normalize();
    const up = new THREE.Vector3().crossVectors(out, right);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const padding = this.preset === 'whole_body' && !this.selection ? 1.055 : 1.13;
    let distance = this.controls.minDistance;
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const v = new THREE.Vector3(x, y, z).sub(center);
      const projected = Math.max(Math.abs(v.dot(right)) / this.camera.aspect, Math.abs(v.dot(up)));
      distance = Math.max(distance, v.dot(out) + projected * padding / tan);
    }
    const cardiacView = this.selection === this.anatomy.organs.get('heart').organ;
    // Reserve space beside a close-up for the label leaders on wide screens.
    if (cardiacView && this.camera.aspect >= 1.15 && this.container.clientWidth >= 560) {
      distance = Math.max(distance, box.getSize(new THREE.Vector3()).x * 1.14 / (tan * this.camera.aspect));
    }
    this.moveCamera(center, out, distance, animate);
  }

  orient(side) {
    const axes = { front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0] };
    const out = new THREE.Vector3(...axes[side]);
    if (this.autoFrame) this.frame(true, out);
    else this.moveCamera(this.controls.target.clone(), out, this.controls.getDistance(), true);
  }

  zoom(factor) {
    this.autoFrame = false;
    this._camTween = null;
    const out = this.camera.position.clone().sub(this.controls.target).normalize();
    this.moveCamera(this.controls.target.clone(), out, this.controls.getDistance() * factor, false);
  }

  moveCamera(center, out, distance, animate) {
    const start = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    const end = new THREE.Spherical().setFromVector3(out);
    // Orbit around the target, even when going from anterior to posterior.
    end.theta = start.theta + Math.atan2(Math.sin(end.theta - start.theta), Math.cos(end.theta - start.theta));
    end.radius = THREE.MathUtils.clamp(distance, this.controls.minDistance, this.controls.maxDistance);
    this._camTween = null;
    if (!animate || this.reducedMotion.matches) {
      this.controls.target.copy(center);
      this.camera.position.copy(out).multiplyScalar(end.radius).add(center);
      this.controls.update();
    } else {
      this._camTween = { t0: performance.now(), start, end, origin: this.controls.target.clone(), center };
    }
    this.needsRender = true;
  }

  // Lighting follows the simulated cardiac / respiratory cycles on request.
  // No independent deformation of chambers, valves, airways or muscle origins.
  updateBiomechanicsAndRender(snapshot) {
    if (this._camTween) {
      const { t0, start, end, origin, center } = this._camTween;
      const u = Math.min(1, (performance.now() - t0) / 540);
      const ease = u * u * (3 - 2 * u);
      const interpolate = field => THREE.MathUtils.lerp(start[field], end[field], ease);
      this.controls.target.lerpVectors(origin, center, ease);
      this.camera.position.setFromSphericalCoords(interpolate('radius'), interpolate('phi'), interpolate('theta')).add(this.controls.target);
      if (u >= 1) this._camTween = null;
      this.needsRender = true;
    }
    if (this.phaseTint && snapshot && this.family === 'hra') {
      for (const mesh of this.phaseMeshes) {
        const isHeart = mesh.userData.organKey === 'heart';
        const phase = isHeart ? Math.max(0, Math.sin(2 * Math.PI * snapshot.cyclePhi)) : Math.min(1, Math.max(0, snapshot.vAlv / 600));
        mesh.material.emissive.setHex(isHeart ? 0xff4724 : 0x86e8de);
        mesh.material.emissiveIntensity = (phase || 0) * (isHeart ? 0.28 : 0.16);
      }
      this.needsRender = true;
    }
    this.controls.update();
    if (!this.needsRender) return;
    this.needsRender = false;
    this.renderer.render(this.scene, this.camera);
    this.onView(this.camera, this.controls.target);
  }
}
