// ============================================================================
// Genesis Foundation Labs — v2.3 Musculoskeletal Kinematics, Thoracic-Cage
// Wrapping Barrier, Volume-Conserving Skinning & X-Ray Attachment Engine
// ============================================================================
// Loads unwarped BodyParts3D v3.0 assets (242 skeletal parts + 428 individual
// FMA muscle/head meshes), drives a 36-segment parent-child skeletal tree with
// bilateral mesh-measured joint axes & coupled motion laws, and deforms every
// bridging muscle with:
//   1. Mode 1 (hostSeg >= 0): Host-shaft localized joint-band LBS + axial
//      fiber-glide along host bone (0 mm bone pin drift, 0 mm MTJ stitch,
//      zero circular arc swing!)
//   2. Mode 2 (hostSeg < 0): Frame-invariant Anchor-Translation + End-Conformant
//      LBS in proximal origin frame (eliminates broad-sheet lever-arm ballooning
//      on pectoralis major, latissimus dorsi & gluteus maximus while preserving
//      smooth axial wrapping on rotator cuff / supinator / pronators!)
//   3. Watertight Per-Segment Int8 Bone-SDF + Analytical 18-Slice Thoracic
//      Ribcage Outer Barrier (zero chest/back ribcage cavity tunneling!) +
//      Tangential Laplacian Relaxation + Post-Laplacian Thorax Re-Clamp
//   4. Exact Signed-Volume Newton Conservation (V_live / V_rest ≈ 1.00)
//   5. Per-Muscle X-Ray Bony Landmark Pins, Tendon Footprint Rings & Live
//      3D-to-2D Projected Callout Labels (never buried behind opaque bellies!)
// ============================================================================

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { modelScene, modelJson, modelBytes } from '../../js/model_loader.js?v=2.4.0';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MUSCLE_ATTACHMENTS, SKINNING_POINTS } from './anatomy_data.js?v=2.4.0';

// Exact 18-slice Thoracic Ribcage Outer Barrier measured from BodyParts3D ribs/sternum/T1–T12
// Rows: [y, cz, rx, rz, archMinX] in thorax local meters (subcostal arch open anteriorly below y=0.34)
export const THORAX_BARRIER_SLICES = [
  [0.205, -0.0053, 0.1180, 0.0565, 0.082],
  [0.225, -0.0034, 0.1220, 0.0665, 0.074],
  [0.245,  0.0003, 0.1220, 0.0725, 0.065],
  [0.265,  0.0004, 0.1235, 0.0785, 0.056],
  [0.285,  0.0007, 0.1240, 0.0830, 0.047],
  [0.305,  0.0006, 0.1255, 0.0870, 0.038],
  [0.325,  0.0004, 0.1275, 0.0905, 0.024],
  [0.345, -0.0016, 0.1305, 0.0940, 0.000],
  [0.365, -0.0019, 0.1295, 0.0950, 0.000],
  [0.385, -0.0032, 0.1285, 0.0950, 0.000],
  [0.405, -0.0059, 0.1265, 0.0928, 0.000],
  [0.425, -0.0095, 0.1220, 0.0890, 0.000],
  [0.445, -0.0123, 0.1180, 0.0870, 0.000],
  [0.465, -0.0118, 0.1145, 0.0805, 0.000],
  [0.485, -0.0121, 0.1065, 0.0760, 0.000],
  [0.505, -0.0168, 0.1005, 0.0640, 0.000],
  [0.525, -0.0212, 0.0900, 0.0545, 0.000],
  [0.545, -0.0364, 0.0755, 0.0315, 0.000],
];

export const INTERNAL_THORAX_KEYWORDS = [
  'diaphragm', 'intercostal', 'subcostal', 'subclavius', 'transversus-thoracis',
  'psoas', 'quadratus-lumborum', 'longus-colli', 'longus-capitis',
  'multifidus', 'rotatores', 'semispinalis', 'spinalis',
];

export function sampleThoraxBarrier(lx, ly, lz, outGrad) {
  const slices = THORAX_BARRIER_SLICES;
  const yLo = slices[0][0];
  const yHi = slices[slices.length - 1][0];
  if (ly < yLo - 0.005 || ly > yHi + 0.005) {
    if (outGrad) { outGrad[0] = 0; outGrad[1] = 1; outGrad[2] = 0; }
    return 1.0;
  }
  const yy = ly < yLo ? yLo : (ly > yHi ? yHi : ly);
  const fi = (yy - yLo) / 0.020;
  const i0 = Math.max(0, Math.min(slices.length - 2, Math.floor(fi)));
  const t = Math.max(0, Math.min(1, fi - i0));
  const a = slices[i0];
  const b = slices[i0 + 1];
  const cz = a[1] + (b[1] - a[1]) * t;
  const rx = a[2] + (b[2] - a[2]) * t;
  const rz = a[3] + (b[3] - a[3]) * t;
  const archX = a[4] + (b[4] - a[4]) * t;

  const dx = lx;
  const dz = lz - cz;
  const r = Math.hypot(dx / rx, dz / rz);
  const rMin = rx < rz ? rx : rz;
  const sdEll = (r - 1.0) * rMin;

  const inArch = archX > 0.002 && dz > 0.15 * rz && Math.abs(dx) < archX;
  const sdEff = inArch ? Math.max(sdEll, 0.02) : sdEll;

  const dCap = Math.max(yLo - ly, ly - yHi);
  const sdFinal = dCap > 0.0 ? Math.hypot(Math.max(0.0, sdEff), dCap) : Math.max(sdEff, dCap);

  if (outGrad) {
    const gx = dx / (rx * rx);
    const gz = dz / (rz * rz);
    const gl = Math.hypot(gx, gz);
    if (gl > 1e-6) {
      outGrad[0] = gx / gl;
      outGrad[1] = 0.0;
      outGrad[2] = gz / gl;
    } else {
      outGrad[0] = dx < 0 ? -1.0 : 1.0;
      outGrad[1] = 0.0;
      outGrad[2] = 0.0;
    }
  }
  return sdFinal;
}

// Reusable scratch math objects (zero per-frame GC churn)
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q0 = new THREE.Quaternion();
const _m0 = new THREE.Matrix4();
const _m1 = new THREE.Matrix4();
const _axis = new THREE.Vector3();
const _piv = new THREE.Vector3();

const _cRelaxed = new THREE.Color(0xb03a32);
const _cContracted = new THREE.Color(0xf04c38);
const _cStabilizer = new THREE.Color(0xd98c14);
const _cTendon = new THREE.Color(0xe7dfc8);
const _cAntagonist = new THREE.Color(0x18a999);
const _cTemp = new THREE.Color();

function makeRigidAboutPivot(outMat, pivotArr, axisArr, rad, transArr = null) {
  _piv.set(pivotArr[0], pivotArr[1], pivotArr[2]);
  _axis.set(axisArr[0], axisArr[1], axisArr[2]).normalize();
  _q0.setFromAxisAngle(_axis, rad);
  outMat.makeRotationFromQuaternion(_q0);
  _v0.copy(_piv).applyQuaternion(_q0);
  let tx = _piv.x - _v0.x;
  let ty = _piv.y - _v0.y;
  let tz = _piv.z - _v0.z;
  if (transArr) {
    tx += transArr[0];
    ty += transArr[1];
    tz += transArr[2];
  }
  const e = outMat.elements;
  e[12] = tx; e[13] = ty; e[14] = tz;
  return outMat;
}

function matrixToDualQuat(mat, outReal, outDual) {
  _q0.setFromRotationMatrix(mat);
  _q0.normalize();
  const rx = _q0.x, ry = _q0.y, rz = _q0.z, rw = _q0.w;
  const e = mat.elements;
  const tx = e[12], ty = e[13], tz = e[14];
  outReal[0] = rx; outReal[1] = ry; outReal[2] = rz; outReal[3] = rw;
  outDual[0] = 0.5 * ( tx * rw + ty * rz - tz * ry);
  outDual[1] = 0.5 * (-tx * rz + ty * rw + tz * rx);
  outDual[2] = 0.5 * ( tx * ry - ty * rx + tz * rw);
  outDual[3] = 0.5 * (-tx * rx - ty * ry - tz * rz);
}

function matricesNearlyEqual(a, b) {
  const ea = a.elements, eb = b.elements;
  for (let i = 0; i < 16; i++) {
    if (Math.abs(ea[i] - eb[i]) > 1e-5) return false;
  }
  return true;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function buildVertexAdjacency(vertCount, indexArr) {
  const sets = new Array(vertCount);
  for (let i = 0; i < vertCount; i++) sets[i] = [];
  if (indexArr) {
    for (let t = 0; t < indexArr.length; t += 3) {
      const a = indexArr[t], b = indexArr[t + 1], c = indexArr[t + 2];
      if (!sets[a].includes(b)) sets[a].push(b);
      if (!sets[a].includes(c)) sets[a].push(c);
      if (!sets[b].includes(a)) sets[b].push(a);
      if (!sets[b].includes(c)) sets[b].push(c);
      if (!sets[c].includes(a)) sets[c].push(a);
      if (!sets[c].includes(b)) sets[c].push(b);
    }
  }
  const offsets = new Int32Array(vertCount + 1);
  let total = 0;
  for (let i = 0; i < vertCount; i++) {
    offsets[i] = total;
    total += sets[i].length;
  }
  offsets[vertCount] = total;
  const neighbors = new Int32Array(total);
  let ptr = 0;
  for (let i = 0; i < vertCount; i++) {
    const row = sets[i];
    for (let j = 0; j < row.length; j++) neighbors[ptr++] = row[j];
  }
  return { offsets, neighbors };
}

export class AnatomyScene {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.onHover = callbacks.onHover || (() => {});
    this.onSelect = callbacks.onSelect || (() => {});
    this.onReady = callbacks.onReady || (() => {});
    this.onProgress = callbacks.onProgress || (() => {});

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.01, 20);
    this.camera.position.set(-0.74, 0.28, 0.36);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xfffdf9, 0x30363c, 0.96);
    const key = new THREE.DirectionalLight(0xfffcf5, 1.52);
    key.position.set(1.6, 2.3, 2.5);
    const rim = new THREE.DirectionalLight(0xcbe8e4, 0.80);
    rim.position.set(-2.0, 0.9, -1.8);
    this.scene.add(hemi, key, rim);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.045;
    this.controls.maxDistance = 8;
    this.autoFrame = true;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.controls.addEventListener('start', () => {
      this.autoFrame = false;
      this._camTween = null;
      this.onHover(null);
    });

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.skeletonGroup = new THREE.Group();
    this.musclesGroup = new THREE.Group();
    this.overlayGroup = new THREE.Group();
    this.root.add(this.skeletonGroup, this.musclesGroup, this.overlayGroup);

    this.floorDisc = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.246, 64),
      new THREE.MeshBasicMaterial({ color: 0x8b959a, side: THREE.DoubleSide, transparent: true, opacity: 0.3 })
    );
    this.floorDisc.rotation.x = -Math.PI / 2;
    this.floorDisc.position.y = -0.828;
    this.scene.add(this.floorDisc);

    // Registries
    this.manifest = null;
    this.kin = null;
    this.skinStride = 12;
    this.sdfBytes = null;
    this.skinBytes = null;
    this.sdfBySegIdx = [];
    this.segCount = 0;
    this.segMatrices = [];
    this.segInvMatrices = [];
    this.segDqReal = [];
    this.segDqDual = [];
    this.segParent = [];
    // Scratch relative transform arrays for Mode 2 (reused every frame, zero GC!)
    this._relMats = [];
    this._relAnchorDisp = [];
    this._relAnchorPos = [];
    this._relActive = [];

    this.boneNodes = new Map();
    this.muscleNodes = new Map();
    this.boneToSegIdx = new Map();
    this.segNameToIdx = new Map();
    this.thoraxSegIdx = -1;
    this.pickables = [];
    this.allBoneNames = [];
    this.allMuscleNames = [];
    this._deformedMuscles = new Set();
    this._startChordLengths = new Map();
    this._agonistConcentricScale = new Map();
    this._activePinWorld = [];
    this._calloutLayer = callbacks.calloutLayer || container.querySelector('#attachment-callouts') || null;
    this._calloutPool = [];

    // Active movement & view state
    this.activeMove = null;
    this.focusedMuscle = null;
    this.contraction = 0.0;
    this.lastTelemetry = { agonistStrainPct: 0, agonistBulgePct: 0, antagonistStrainPct: 0 };
    this.options = {
      showStabilizers: true,
      showAntagonists: true,
      showAllMusclesGhost: false,
      showVectors: true,
      showAllPins: false,
      showForceLines: false,
      showXrayMuscles: false,
      isolatedHighlight: null,
    };

    this._buildOverlayPrimitives();
    this._buildCalloutPool();
    this._camTween = null;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this._downXY = { x: 0, y: 0 };
    this._bindPointer();

    this.applyTheme();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(this.container);
    }
  }

  _buildOverlayPrimitives() {
    this.fulcrumRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.036, 0.0026, 12, 48),
      new THREE.MeshStandardMaterial({
        color: 0x18a999,
        emissive: 0x118578,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.85,
        roughness: 0.25,
      })
    );
    this.fulcrumRing.material.depthTest = false;
    this.fulcrumRing.material.depthWrite = false;
    this.fulcrumRing.renderOrder = 8;
    this.fulcrumDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.0068, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0x18a999, emissive: 0x18a999, emissiveIntensity: 0.8 })
    );
    this.fulcrumDot.renderOrder = 8;
    this.overlayGroup.add(this.fulcrumRing, this.fulcrumDot);

    this.pinPool = [];
    const oPinGeo = new THREE.SphereGeometry(0.0072, 16, 16);
    const iPinGeo = new THREE.SphereGeometry(0.0078, 16, 16);
    const oXrayGeo = new THREE.SphereGeometry(0.0086, 14, 14);
    const iXrayGeo = new THREE.SphereGeometry(0.0094, 14, 14);
    const oRingGeo = new THREE.TorusGeometry(0.0112, 0.0015, 8, 28);
    const iRingGeo = new THREE.TorusGeometry(0.0132, 0.0019, 8, 28);

    const oMat = new THREE.MeshStandardMaterial({ color: 0xf5c542, emissive: 0xb87409, emissiveIntensity: 0.78, roughness: 0.22 });
    const iMat = new THREE.MeshStandardMaterial({ color: 0xff453a, emissive: 0xb81a14, emissiveIntensity: 0.90, roughness: 0.20 });

    this._pinMats = {
      oXrayAg: new THREE.MeshBasicMaterial({ color: 0xf5c542, transparent: true, opacity: 0.44, depthTest: false, depthWrite: false }),
      iXrayAg: new THREE.MeshBasicMaterial({ color: 0xff4d42, transparent: true, opacity: 0.58, depthTest: false, depthWrite: false }),
      oXrayStab: new THREE.MeshBasicMaterial({ color: 0xe6b647, transparent: true, opacity: 0.28, depthTest: false, depthWrite: false }),
      iXrayStab: new THREE.MeshBasicMaterial({ color: 0xff7b54, transparent: true, opacity: 0.36, depthTest: false, depthWrite: false }),
      oRingAg: new THREE.MeshBasicMaterial({ color: 0xffd15c, transparent: true, opacity: 0.78, depthTest: false, depthWrite: false }),
      iRingAg: new THREE.MeshBasicMaterial({ color: 0xff5a4f, transparent: true, opacity: 0.92, depthTest: false, depthWrite: false }),
      oRingStab: new THREE.MeshBasicMaterial({ color: 0xe0b34c, transparent: true, opacity: 0.48, depthTest: false, depthWrite: false }),
      iRingStab: new THREE.MeshBasicMaterial({ color: 0xff8a5c, transparent: true, opacity: 0.62, depthTest: false, depthWrite: false }),
      lineAg: new THREE.LineBasicMaterial({ color: 0xff6b5e, transparent: true, opacity: 0.62, depthTest: false, depthWrite: false }),
      lineStab: new THREE.LineBasicMaterial({ color: 0xe5a43b, transparent: true, opacity: 0.36, depthTest: false, depthWrite: false }),
      lineFoc: new THREE.LineBasicMaterial({ color: 0xff8072, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }),
    };

    const beadGeo = new THREE.SphereGeometry(0.0040, 10, 10);
    const beadMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.92, depthTest: false, depthWrite: false });

    for (let k = 0; k < 24; k++) {
      const oPin = new THREE.Mesh(oPinGeo, oMat);
      const iPin = new THREE.Mesh(iPinGeo, iMat);
      const oXray = new THREE.Mesh(oXrayGeo, this._pinMats.oXrayAg);
      const iXray = new THREE.Mesh(iXrayGeo, this._pinMats.iXrayAg);
      const oRing = new THREE.Mesh(oRingGeo, this._pinMats.oRingAg);
      const iRing = new THREE.Mesh(iRingGeo, this._pinMats.iRingAg);
      oXray.renderOrder = 10;
      iXray.renderOrder = 10;
      oRing.renderOrder = 11;
      iRing.renderOrder = 11;

      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(lineGeo, this._pinMats.lineAg);
      line.renderOrder = 9;

      const beads = [];
      for (let b = 0; b < 3; b++) {
        const bm = new THREE.Mesh(beadGeo, beadMat);
        bm.renderOrder = 12;
        bm.visible = false;
        this.overlayGroup.add(bm);
        beads.push(bm);
      }
      oPin.visible = false;
      iPin.visible = false;
      oXray.visible = false;
      iXray.visible = false;
      oRing.visible = false;
      iRing.visible = false;
      line.visible = false;
      this.overlayGroup.add(oPin, iPin, oXray, iXray, oRing, iRing, line);
      this.pinPool.push({ oPin, iPin, oXray, iXray, oRing, iRing, line, lineGeo, beads });
    }
    this.overlayGroup.visible = false;
  }

  _buildCalloutPool() {
    if (!this._calloutLayer) return;
    this._calloutLayer.innerHTML = '';
    this._calloutPool = [];
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'callout-svg');
    svg.setAttribute('aria-hidden', 'true');
    this._calloutLayer.appendChild(svg);
    this._calloutSvg = svg;

    for (let i = 0; i < 12; i++) {
      const line = document.createElementNS(svgNS, 'line');
      line.setAttribute('class', 'callout-leader');
      line.style.display = 'none';
      svg.appendChild(line);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'callout-pill';
      btn.hidden = true;
      const tag = document.createElement('span');
      tag.className = 'cp-tag';
      const txt = document.createElement('span');
      txt.className = 'cp-text';
      btn.append(tag, txt);
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const slug = btn.dataset.slug;
        if (slug) this.onSelect({ kind: 'muscle', name: slug, fromCallout: true });
      });
      this._calloutLayer.appendChild(btn);
      this._calloutPool.push({ el: btn, tag, txt, line, lastKey: '' });
    }
  }

  applyTheme() {
    this.scene.background = new THREE.Color(0x10282a);
    if (this.floorDisc) this.floorDisc.material.color.setHex(0x3b5857);
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.autoFrame && this._motionEnvelope) this._fitMotion(false);
  }

  async loadModels(baseAssetsUrl = '../assets/models/anatomy/') {
    const loader = new GLTFLoader();
    const loadGlb = (url, label) => modelScene(loader, url, pct => this.onProgress(label, pct));

    this.onProgress('Skeleton & Kinematics', 5);
    const [skelScene, muscScene, manifest, kin, sdfBuf, skinBuf] = await Promise.all([
      loadGlb(`${baseAssetsUrl}bp3d-anatomy-skeleton.glb`, 'Skeleton (242 parts)'),
      loadGlb(`${baseAssetsUrl}bp3d-anatomy-muscles.glb`, 'Muscles (428 heads)'),
      modelJson(`${baseAssetsUrl}anatomy_manifest.json`),
      modelJson(`${baseAssetsUrl}anatomy_kinematics.json`),
      modelBytes(`${baseAssetsUrl}anatomy_bone_sdfs.bin`),
      modelBytes(`${baseAssetsUrl}anatomy_skin_weights.bin`),
    ]);

    this.manifest = manifest;
    this.kin = kin;
    this.skinStride = kin.skinVertStride || 12;
    this.sdfBytes = new Int8Array(sdfBuf);
    this.skinBytes = new Uint8Array(skinBuf);

    this.segCount = kin.segments.length;
    this.segMatrices = [];
    this.segInvMatrices = [];
    this.segDqReal = [];
    this.segDqDual = [];
    this.segParent = [];
    this.sdfBySegIdx = new Array(this.segCount).fill(null);
    this._relMats = [];
    this._relAnchorDisp = [];
    this._relAnchorPos = [];
    this._relActive = new Uint8Array(this.segCount);

    for (const seg of kin.segments) {
      this.segNameToIdx.set(seg.name, seg.index);
      if (seg.name === 'thorax') this.thoraxSegIdx = seg.index;
      this.segMatrices.push(new THREE.Matrix4());
      this.segInvMatrices.push(new THREE.Matrix4());
      this.segDqReal.push(new Float32Array([0, 0, 0, 1]));
      this.segDqDual.push(new Float32Array([0, 0, 0, 0]));
      this.segParent.push(seg.parent);
      this._relMats.push(new THREE.Matrix4());
      this._relAnchorDisp.push(new Float32Array(3));
      this._relAnchorPos.push(new Float32Array(3));
      for (const bn of seg.bones) {
        this.boneToSegIdx.set(bn, seg.index);
      }
      const sm = kin.boneSdfs[seg.name];
      if (sm) {
        this.sdfBySegIdx[seg.index] = {
          nx: sm.dims[0], ny: sm.dims[1], nz: sm.dims[2],
          minX: sm.min[0], minY: sm.min[1], minZ: sm.min[2],
          maxX: sm.max[0], maxY: sm.max[1], maxZ: sm.max[2],
          invStep: 1.0 / sm.step,
          step: sm.step,
          scaleM: sm.scaleM,
          offset: sm.byteOffset,
        };
      }
    }

    this._indexBones(skelScene);
    this._indexMuscles(muscScene);

    this.skeletonGroup.add(skelScene);
    this.musclesGroup.add(muscScene);

    this.onReady({
      boneCount: this.allBoneNames.length,
      muscleCount: this.allMuscleNames.length,
      manifest: this.manifest,
      kin: this.kin,
    });
  }

  _indexBones(sceneObj) {
    const byName = new Map();
    sceneObj.traverse((obj) => {
      if (!obj.isMesh) return;
      const nm = obj.name || (obj.parent && obj.parent.name) || 'bone';
      const isDisc = nm.startsWith('intervertebral-disc-');
      const isCart = nm.includes('costal-cartilage');
      obj.material = new THREE.MeshPhysicalMaterial({
        color: isDisc ? 0x9fb5be : (isCart ? 0xd2dcd8 : 0xe6e0d2),
        roughness: isDisc ? 0.45 : 0.54,
        metalness: 0.02,
        clearcoat: 0.08,
        transparent: false,
        opacity: 1.0,
      });
      obj.userData = { kind: 'bone', name: nm, isDisc, isCart };
      this.pickables.push(obj);

      obj.matrixAutoUpdate = true;
      if (!byName.has(nm)) {
        byName.set(nm, {
          name: nm,
          obj,
          segIdx: this.boneToSegIdx.get(nm) ?? 0,
          baseColor: isDisc ? 0x9fb5be : (isCart ? 0xd2dcd8 : 0xe6e0d2),
          meshes: [],
        });
      }
      byName.get(nm).meshes.push(obj);
    });
    this.boneNodes = byName;
    this.allBoneNames = [...byName.keys()].sort();
  }

  _indexMuscles(sceneObj) {
    const byName = new Map();
    const muscKinMap = (this.kin && this.kin.muscles) || {};
    sceneObj.traverse((obj) => {
      if (!obj.isMesh) return;
      const nm = obj.name || (obj.parent && obj.parent.name) || 'muscle';

      const geom = obj.geometry.clone();
      const srcPos = geom.attributes.position;
      const count = srcPos.count;
      const posArr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        posArr[i * 3] = srcPos.getX(i);
        posArr[i * 3 + 1] = srcPos.getY(i);
        posArr[i * 3 + 2] = srcPos.getZ(i);
      }
      const dynPos = new THREE.BufferAttribute(posArr, 3);
      dynPos.setUsage(THREE.DynamicDrawUsage);
      geom.setAttribute('position', dynPos);

      if (geom.attributes.normal) {
        const srcNorm = geom.attributes.normal;
        const normArr = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          normArr[i * 3] = srcNorm.getX(i);
          normArr[i * 3 + 1] = srcNorm.getY(i);
          normArr[i * 3 + 2] = srcNorm.getZ(i);
        }
        const dynNorm = new THREE.BufferAttribute(normArr, 3);
        dynNorm.setUsage(THREE.DynamicDrawUsage);
        geom.setAttribute('normal', dynNorm);
      } else {
        geom.computeVertexNormals();
      }

      obj.geometry = geom;
      obj.frustumCulled = false;
      obj.material = new THREE.MeshPhysicalMaterial({
        color: 0xb6453c,
        roughness: 0.42,
        metalness: 0.02,
        clearcoat: 0.24,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
      });

      const km = muscKinMap[nm] || null;
      const isSkinned = Boolean(km && km.mode === 'skinned');
      const idxArr = geom.index ? geom.index.array : null;
      let fiberSpan = 0.20;
      if (isSkinned && km.hostFiberAxis) {
        const ax = km.hostFiberAxis;
        let pMin = Infinity, pMax = -Infinity;
        for (let i = 0; i < count; i++) {
          const p = posArr[i * 3] * ax[0] + posArr[i * 3 + 1] * ax[1] + posArr[i * 3 + 2] * ax[2];
          if (p < pMin) pMin = p;
          if (p > pMax) pMax = p;
        }
        fiberSpan = Math.max(0.06, pMax - pMin);
      }
      const isInternalThorax = INTERNAL_THORAX_KEYWORDS.some((kw) => nm.includes(kw));
      const useThoraxBarrier = Boolean(
        isSkinned &&
        this.thoraxSegIdx >= 0 &&
        km.collideSegs &&
        km.collideSegs.includes(this.thoraxSegIdx) &&
        !isInternalThorax
      );
      let restThoraxSd = null;
      if (useThoraxBarrier) {
        restThoraxSd = new Float32Array(count);
        for (let i = 0; i < count; i++) {
          restThoraxSd[i] = sampleThoraxBarrier(posArr[i * 3], posArr[i * 3 + 1], posArr[i * 3 + 2], null);
        }
      }
      obj.userData = {
        kind: 'muscle',
        name: nm,
        origPos: new Float32Array(posArr),
        origNorm: new Float32Array(geom.attributes.normal.array),
        fiberSpan,
        useThoraxBarrier,
        restThoraxSd,
        adj: isSkinned ? buildVertexAdjacency(count, idxArr) : null,
        sdfFlags: isSkinned ? new Uint8Array(count) : null,
        dispBuf: isSkinned ? new Float32Array(count * 3) : null,
        smoothBuf: isSkinned ? new Float32Array(count * 3) : null,
        localEpsBuf: isSkinned ? new Float32Array(count) : null,
      };
      this.pickables.push(obj);

      if (!byName.has(nm)) {
        byName.set(nm, {
          name: nm,
          obj,
          kinMeta: km,
          meshes: [],
        });
      }
      byName.get(nm).meshes.push(obj);
    });
    this.muscleNodes = byName;
    this.allMuscleNames = [...byName.keys()].sort();
  }

  _restoreAllRestGeometry() {
    for (const rec of this.boneNodes.values()) {
      rec.obj.position.set(0, 0, 0);
      rec.obj.quaternion.identity();
      rec.obj.scale.set(1, 1, 1);
      rec.obj.updateMatrix();
    }
    for (const mName of this._deformedMuscles) {
      const rec = this.muscleNodes.get(mName);
      if (!rec) continue;
      rec.obj.position.set(0, 0, 0);
      rec.obj.quaternion.identity();
      rec.obj.scale.set(1, 1, 1);
      rec.obj.updateMatrix();
      for (const mesh of rec.meshes) {
        const posAttr = mesh.geometry.attributes.position;
        const normAttr = mesh.geometry.attributes.normal;
        posAttr.array.set(mesh.userData.origPos);
        normAttr.array.set(mesh.userData.origNorm);
        posAttr.needsUpdate = true;
        normAttr.needsUpdate = true;
        mesh.geometry.boundingBox = mesh.geometry.boundingSphere = null;
      }
    }
    this._deformedMuscles.clear();
  }

  _measureChordLength(slug, km) {
    const att = slug ? this._getAttachmentPair(slug, true) : null;
    if (att) {
      _v0.set(att.oPos[0], att.oPos[1], att.oPos[2]).applyMatrix4(this.segMatrices[att.oSegIdx]);
      _v1.set(att.iPos[0], att.iPos[1], att.iPos[2]).applyMatrix4(this.segMatrices[att.iSegIdx]);
      return Math.max(0.015, _v0.distanceTo(_v1));
    }
    if (!km || !km.originAnchor || !km.insertionAnchor) return 0.1;
    const oA = km.originAnchor, iA = km.insertionAnchor;
    _v0.set(oA.pos[0], oA.pos[1], oA.pos[2]).applyMatrix4(this.segMatrices[oA.segIdx]);
    _v1.set(iA.pos[0], iA.pos[1], iA.pos[2]).applyMatrix4(this.segMatrices[iA.segIdx]);
    return Math.max(0.015, _v0.distanceTo(_v1));
  }

  setMovement(move, flyCamera = true) {
    this._restoreAllRestGeometry();
    this.activeMove = move;
    this.focusedMuscle = null;
    this.options.isolatedHighlight = null;
    this._startChordLengths.clear();
    this._agonistConcentricScale.clear();
    if (!move || !this.kin) return;

    // Cache u=0 & u=1 chord lengths so ΔL telemetry and concentric series-elastic contraction scale are exact!
    this.computeSegmentTransforms(move, 0.0);
    const tracked = [...(move.agonists || []), ...(move.antagonists || [])];
    for (const slug of tracked) {
      const km = this.kin.muscles[slug];
      if (km) this._startChordLengths.set(slug, this._measureChordLength(slug, km));
    }
    this.computeSegmentTransforms(move, 1.0);
    for (const slug of (move.agonists || [])) {
      const km = this.kin.muscles[slug];
      if (!km || slug.includes('tendon')) continue;
      const L0 = this._startChordLengths.get(slug) || 0.1;
      const L1 = this._measureChordLength(slug, km);
      const sf = (L0 - L1) / Math.max(0.02, L0);
      if (sf > 0.025) {
        this._agonistConcentricScale.set(slug, Math.min(1.0, Math.max(0.40, sf / 0.14)));
      }
    }

    this.applyVisualStyling();
    this.setContraction(0.0);

    this._motionEnvelope = this._sampleMotion(move);
    if (flyCamera) this.resetCamera();
  }

  // Use one camera for the whole movement. Fit the swept limb bounds plus
  // attachment sites so the joint doesn't chase the moving hand or foot.
  _sampleMotion(move) {
    const points = [];
    const moving = new Set(move.movingSegments);
    // Opposition is meaningful relative to the other fingers.
    if (move.id === 'thumb-opposition') moving.add('hand_r');
    const compound = move.id.startsWith('compound-');
    const corners = [];
    for (const part of this.manifest.skeleton.parts) {
      const seg = this.boneToSegIdx.get(part.id);
      if (seg === undefined || (!compound && !moving.has(this.kin.segments[seg].name))) continue;
      const a = part.bboxMin, b = part.bboxMax;
      for (const x of [a[0], b[0]]) for (const y of [a[1], b[1]]) for (const z of [a[2], b[2]]) {
        corners.push([seg, new THREE.Vector3(x, y, z)]);
      }
    }
    const include = new Set(move.agonists);
    if (this.focusedMuscle) include.add(this.focusedMuscle);
    else if (this.options.showVectors && this.options.showAllPins && this.options.showStabilizers) {
      for (const slug of move.stabilizers) include.add(slug);
    }
    for (const slug of include) {
      const pair = this._getAttachmentPair(slug);
      if (pair) {
        corners.push([pair.oSegIdx, new THREE.Vector3(...pair.oPos)]);
        corners.push([pair.iSegIdx, new THREE.Vector3(...pair.iPos)]);
      }
    }
    for (let frame = 0; frame <= 8; frame++) {
      this.computeSegmentTransforms(move, frame / 8);
      for (const [seg, p] of corners) points.push(p.clone().applyMatrix4(this.segMatrices[seg]));
    }
    this.computeSegmentTransforms(move, this.contraction);
    const out = new THREE.Vector3(...move.camPos).sub(new THREE.Vector3(...move.camTarget)).normalize();
    return { points, out };
  }

  _fitMotion(animate) {
    const { points, out } = this._motionEnvelope;
    if (!points.length) return;
    const right = new THREE.Vector3().crossVectors(this.camera.up, out).normalize();
    const up = new THREE.Vector3().crossVectors(out, right);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const kx = tan * this.camera.aspect * 0.84, ky = tan * 0.84;
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    let zMin = Infinity, zMax = -Infinity;
    for (const point of points) {
      const x = right.dot(point), y = up.dot(point), z = out.dot(point);
      xMin = Math.min(xMin, x - z * kx);
      xMax = Math.max(xMax, x + z * kx);
      yMin = Math.min(yMin, y - z * ky);
      yMax = Math.max(yMax, y + z * ky);
      zMin = Math.min(zMin, z);
      zMax = Math.max(zMax, z);
    }
    const target = right.multiplyScalar((xMax + xMin) / 2).addScaledVector(up, (yMax + yMin) / 2);
    const depth = Math.max((xMax - xMin) / (2 * kx), (yMax - yMin) / (2 * ky), zMax + 0.055);
    const pos = target.clone().addScaledVector(out, depth);
    target.addScaledVector(out, (zMin + zMax) / 2);
    this.flyTo(pos, target, animate);
  }

  setFocusedMuscle(slug) {
    this.focusedMuscle = slug || null;
    this._refreshDisplay(true);
  }

  setOptions(partial) {
    Object.assign(this.options, partial);
    const reframe = ['showAllPins', 'showStabilizers', 'showVectors'].some(key => key in partial);
    this._refreshDisplay(reframe);
  }

  _refreshDisplay(reframe) {
    this.applyVisualStyling();
    this.setContraction(this.contraction);
    if (reframe && this.activeMove && !this.options.isolatedHighlight) {
      // Keep a manually rotated camera in place. Fit view will also use
      // the updated envelope if the user is studying an opposing muscle.
      this._motionEnvelope = this._sampleMotion(this.activeMove);
      if (this.autoFrame) this._fitMotion(true);
    }
    this._updateAttachmentPins(performance.now() * 0.001);
    this._updateProjectedCallouts();
  }

  focusSingleStructure(kind, name) {
    this._restoreAllRestGeometry();
    this.options.isolatedHighlight = { kind, name };
    this._activePinWorld.length = 0;
    this.focusedMuscle = null;
    this.overlayGroup.visible = false;
    this.applyVisualStyling();

    const rec = kind === 'bone' ? this.boneNodes.get(name) : this.muscleNodes.get(name);
    if (!rec) return;
    const box = new THREE.Box3();
    rec.obj.updateWorldMatrix(true, true);
    for (const m of rec.meshes) box.expandByObject(m, true);
    const center = new THREE.Vector3();
    box.getCenter(center);
    const sideSign = center.x < 0 ? -1 : 1;
    const out = new THREE.Vector3(sideSign * 0.55, 0.16, 0.85).normalize();
    const points = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      points.push(new THREE.Vector3(x, y, z));
    }
    this._motionEnvelope = { points, out };
    this.resetCamera();
  }

  applyVisualStyling() {
    const move = this.activeMove;
    const iso = this.options.isolatedHighlight;

    if (iso) {
      for (const [bName, rec] of this.boneNodes.entries()) {
        const isHit = iso.kind === 'bone' && iso.name === bName;
        for (const m of rec.meshes) {
          m.visible = isHit;
          m.material.depthWrite = isHit;
          m.material.color.setHex(rec.baseColor);
          m.material.emissive.setHex(0x000000);
          m.material.emissiveIntensity = isHit ? 0.45 : 0;
          if (m.material.transparent !== !isHit) m.material.needsUpdate = true;
          m.material.transparent = !isHit;
          m.material.opacity = isHit ? 1.0 : 0.045;
        }
      }
      for (const [mName, rec] of this.muscleNodes.entries()) {
        const isHit = iso.kind === 'muscle' && iso.name === mName;
        for (const m of rec.meshes) {
          m.visible = isHit;
          m.material.color.setHex(isHit ? 0xd94538 : 0x996560);
          m.material.emissive.setHex(isHit ? 0x7c1d16 : 0x000000);
          m.material.emissiveIntensity = isHit ? 0.42 : 0;
          m.material.opacity = isHit ? 0.94 : 0.14;
          m.material.depthWrite = isHit;
        }
      }
      this._hideAllCallouts();
      return;
    }

    if (!move || !this.kin) return;
    const agSet = new Set(move.agonists || []);
    const stabSet = new Set(move.stabilizers || []);
    const antSet = new Set(move.antagonists || []);
    const anchorSegSet = new Set(move.anchorSegments || []);
    const movingSegSet = new Set(move.movingSegments || []);
    const segNames = this.kin.segments.map(s => s.name);
    const pair = this.focusedMuscle && this._getAttachmentPair(this.focusedMuscle);
    const focusSegments = new Set(pair ? [pair.oSegIdx, pair.iSegIdx] : []);
    // Keep the pelvis and neighbouring limbs out of a hand or foot study.
    const distal = ['thumb-opposition', 'wrist-flexion', 'forearm-pronation',
      'ankle-plantarflexion', 'ankle-dorsiflexion'].includes(move.id);

    for (const [, rec] of this.boneNodes.entries()) {
      const sName = segNames[rec.segIdx];
      const isMoving = movingSegSet.has(sName);
      const isAnchor = anchorSegSet.has(sName);
      for (const m of rec.meshes) {
        // THREE compiles a different shader for solid bone. Invalidate it
        // when switching to or from context, including after isolated study.
        const ghost = !isMoving && !isAnchor;
        if (m.material.transparent !== ghost) m.material.needsUpdate = true;
        m.material.transparent = ghost;
        m.material.depthWrite = !ghost;
        m.material.opacity = ghost ? 0.095 : 1;
        m.visible = !ghost || !distal || focusSegments.has(rec.segIdx);
        if (isMoving) {
          m.material.color.setHex(m.userData && m.userData.isDisc ? 0x9fb5be : 0xf3ede0);
          m.material.emissive.setHex(0x164a44);
          m.material.emissiveIntensity = 0.10;
        } else if (isAnchor) {
          m.material.color.setHex(rec.baseColor);
          m.material.emissive.setHex(0x000000);
          m.material.emissiveIntensity = 0;
        } else {
          m.material.color.setHex(0xd8d2c6);
          m.material.emissive.setHex(0x000000);
          m.material.emissiveIntensity = 0;
        }
      }
    }

    const foc = this.focusedMuscle;
    const xray = Boolean(this.options.showXrayMuscles);
    for (const [mName, rec] of this.muscleNodes.entries()) {
      const isAg = agSet.has(mName);
      const isStab = stabSet.has(mName);
      const isAnt = antSet.has(mName);
      const isTendon = mName.includes('tendon');
      const isFoc = foc && foc === mName;
      const dimOthers = Boolean(foc) && !isFoc;

      for (const m of rec.meshes) {
        if (isAg) {
          m.visible = true;
          m.material.color.copy(isTendon ? _cTendon : _cRelaxed);
          m.material.emissive.setHex(isTendon ? 0x6b6043 : 0x7c1a13);
          m.material.emissiveIntensity = isFoc ? 0.50 : 0.18;
          m.material.opacity = xray
            ? (dimOthers ? 0.12 : (isFoc ? 0.44 : 0.34))
            : (dimOthers ? 0.24 : 0.88);
          m.material.depthWrite = !xray && !dimOthers;
        } else if (isStab && (this.options.showStabilizers || isFoc)) {
          m.visible = true;
          m.material.color.copy(_cStabilizer);
          m.material.emissive.setHex(0x704505);
          m.material.emissiveIntensity = isFoc ? 0.50 : 0.16;
          m.material.opacity = xray
            ? (dimOthers ? 0.10 : (isFoc ? 0.38 : 0.24))
            : (dimOthers ? 0.20 : 0.70);
          m.material.depthWrite = !xray && !dimOthers;
        } else if (isAnt && (this.options.showAntagonists || isFoc)) {
          m.visible = true;
          m.material.color.copy(_cAntagonist);
          m.material.emissive.setHex(0x0a5a52);
          m.material.emissiveIntensity = isFoc ? 0.50 : 0.20;
          m.material.opacity = xray
            ? (dimOthers ? 0.08 : (isFoc ? 0.34 : 0.18))
            : (dimOthers ? 0.18 : 0.48);
          m.material.depthWrite = false;
        } else if (this.options.showAllMusclesGhost) {
          m.visible = true;
          m.material.color.setHex(0xa86b66);
          m.material.emissive.setHex(0x000000);
          m.material.emissiveIntensity = 0;
          m.material.opacity = xray ? 0.09 : 0.14;
          m.material.depthWrite = false;
        } else {
          m.visible = false;
        }
      }
    }

    this.overlayGroup.visible = this.options.showVectors;
    if (!this.options.showVectors) this._hideAllCallouts();
  }

  // -------------------------------------------------------------------------
  // Phase 2: Hierarchical 29-Segment Coupled Kinematics Solver
  // -------------------------------------------------------------------------
  _evalPatellaLocal(side, kneeDeg) {
    const pj = this.kin.joints[`patella_${side}`];
    const curve = pj.trackingCurve;
    const deg = Math.max(0, Math.min(curve[curve.length - 1].deg, kneeDeg));
    let i = 0;
    while (i < curve.length - 2 && curve[i + 1].deg < deg) i++;
    const a = curve[i], b = curve[i + 1];
    const t = (deg - a.deg) / Math.max(1e-6, b.deg - a.deg);
    const rotRad = THREE.MathUtils.degToRad(a.rotDeg + (b.rotDeg - a.rotDeg) * t);
    const tr = [
      a.trans[0] + (b.trans[0] - a.trans[0]) * t,
      a.trans[1] + (b.trans[1] - a.trans[1]) * t,
      a.trans[2] + (b.trans[2] - a.trans[2]) * t,
    ];
    return makeRigidAboutPivot(new THREE.Matrix4(), pj.pivot, pj.axis, rotRad, tr);
  }

  _evalKneeLocal(side, kneeDeg) {
    const kj = this.kin.joints[`knee_${side}`];
    const rad = THREE.MathUtils.degToRad(kneeDeg);
    const rb = kj.rollbackCoeffs;
    const tr = [
      0,
      rb[0] * Math.sin(rad) + rb[1] * (1 - Math.cos(rad)),
      rb[2] * Math.sin(rad) + rb[3] * (1 - Math.cos(rad)),
    ];
    return makeRigidAboutPivot(new THREE.Matrix4(), kj.pivot, kj.axis, rad, tr);
  }

  computeSegmentTransforms(move, u) {
    const J = this.kin.joints;
    const idx = {};
    for (const s of this.kin.segments) idx[s.name] = s.index;

    const locals = new Array(this.segCount);
    for (let i = 0; i < this.segCount; i++) locals[i] = new THREE.Matrix4();

    const prog = move.poseProgram;
    let closeChainSquat = false;

    if (prog.type === 'elbow_flexion') {
      const deg = prog.startDeltaDeg + (prog.endDeltaDeg - prog.startDeltaDeg) * u;
      makeRigidAboutPivot(locals[idx.ulna_r], J.elbow_r.pivot, J.elbow_r.axis, THREE.MathUtils.degToRad(deg));
    } else if (prog.type === 'forearm_pronation') {
      const deg = prog.startDeg + (prog.endDeg - prog.startDeg) * u;
      // FIXED v2.2: +deg around +Y pruj_r.axis rotates lateral (-X) radius anteriorly (+Z) & medially (+X) = TRUE PRONATION!
      makeRigidAboutPivot(locals[idx.radius_r], J.pruj_r.pivot, J.pruj_r.axis, THREE.MathUtils.degToRad(deg));
    } else if (prog.type === 'wrist_flexion') {
      const deg = prog.startDeg + (prog.endDeg - prog.startDeg) * u;
      makeRigidAboutPivot(locals[idx.hand_r], J.wrist_r.pivot, J.wrist_r.axis, THREE.MathUtils.degToRad(deg));
    } else if (prog.type === 'thumb_opposition') {
      const deg = prog.startDeg + (prog.endDeg - prog.startDeg) * u;
      makeRigidAboutPivot(locals[idx.thumb_r], J.cmc1_r.pivot, J.cmc1_r.axis, THREE.MathUtils.degToRad(deg));
    } else if (prog.type === 'shoulder_abduction') {
      const totalDeg = prog.startTotalDeg + (prog.endTotalDeg - prog.startTotalDeg) * u;
      const scapUpDeg = 0.30 * Math.max(0, totalDeg - 12.0);
      const clavElevDeg = 0.45 * scapUpDeg;
      const clavRetrDeg = 0.22 * scapUpDeg;
      const ghAbdDeg = totalDeg - scapUpDeg;
      const ghExtRotDeg = 28.0 * smoothstep(0.15, 0.90, u);

      const mClavE = makeRigidAboutPivot(new THREE.Matrix4(), J.sc_r.pivot, [0, 0, 1], THREE.MathUtils.degToRad(-clavElevDeg));
      const mClavR = makeRigidAboutPivot(new THREE.Matrix4(), J.sc_r.pivot, [0, 1, 0], THREE.MathUtils.degToRad(-clavRetrDeg));
      locals[idx.clavicle_r].multiplyMatrices(mClavR, mClavE);

      const mScapUp = makeRigidAboutPivot(new THREE.Matrix4(), J.ac_r.pivot, [0, 0, 1], THREE.MathUtils.degToRad(-(scapUpDeg - clavElevDeg)));
      const mScapTilt = makeRigidAboutPivot(new THREE.Matrix4(), J.ac_r.pivot, [1, 0, 0], THREE.MathUtils.degToRad(-0.22 * scapUpDeg));
      locals[idx.scapula_r].multiplyMatrices(locals[idx.clavicle_r], mScapUp).multiply(mScapTilt);

      const mGhAbd = makeRigidAboutPivot(new THREE.Matrix4(), J.gh_r.pivot, [0, 0, 1], THREE.MathUtils.degToRad(-ghAbdDeg));
      const mGhExt = makeRigidAboutPivot(new THREE.Matrix4(), J.gh_r.pivot, [0.17, 0.98, 0.04], THREE.MathUtils.degToRad(-ghExtRotDeg));
      locals[idx.humerus_r].multiplyMatrices(mGhAbd, mGhExt);
    } else if (prog.type === 'shoulder_horiz_adduction') {
      const abdDeg = prog.abductDeg;
      const horizDeg = prog.startHorizDeg + (prog.endHorizDeg - prog.startHorizDeg) * u;
      const scapUpDeg = 0.28 * Math.max(0, abdDeg - 12.0);
      const clavElevDeg = 0.45 * scapUpDeg;
      const scapProtDeg = -4.0 + 14.0 * u;

      const mClavE = makeRigidAboutPivot(new THREE.Matrix4(), J.sc_r.pivot, [0, 0, 1], THREE.MathUtils.degToRad(-clavElevDeg));
      const mClavP = makeRigidAboutPivot(new THREE.Matrix4(), J.sc_r.pivot, [0, 1, 0], THREE.MathUtils.degToRad(scapProtDeg));
      locals[idx.clavicle_r].multiplyMatrices(mClavP, mClavE);

      const mScapUp = makeRigidAboutPivot(new THREE.Matrix4(), J.ac_r.pivot, [0, 0, 1], THREE.MathUtils.degToRad(-(scapUpDeg - clavElevDeg)));
      locals[idx.scapula_r].multiplyMatrices(locals[idx.clavicle_r], mScapUp);

      // FIXED v2.2: Express thorax-vertical [0,1,0] inside scapula_r's tilted local frame (R_scap^T * [0,1,0])
      // so horizontal adduction sweeps purely horizontally in the transverse plane with zero downward dip!
      const se = locals[idx.scapula_r].elements;
      const worldYInScap = [se[1], se[5], se[9]];

      const ghAbdDeg = abdDeg - scapUpDeg;
      const mGhAbd = makeRigidAboutPivot(new THREE.Matrix4(), J.gh_r.pivot, [0, 0, 1], THREE.MathUtils.degToRad(-ghAbdDeg));
      const mGhExt = makeRigidAboutPivot(new THREE.Matrix4(), J.gh_r.pivot, [0.17, 0.98, 0.04], THREE.MathUtils.degToRad(-18.0));
      const mGhHoriz = makeRigidAboutPivot(new THREE.Matrix4(), J.gh_r.pivot, worldYInScap, THREE.MathUtils.degToRad(horizDeg - scapProtDeg * 0.4));
      locals[idx.humerus_r].multiplyMatrices(mGhHoriz, mGhAbd).multiply(mGhExt);
    } else if (prog.type === 'shoulder_extension_retraction') {
      const flexDeg = prog.startFlexDeg + (prog.endFlexDeg - prog.startFlexDeg) * u;
      // FIXED v2.3: Physiological retraction (11.5° max) + coupled 4.5° clavicular elevation clears 1st rib (0.0mm AC separation)
      const retractCap = Math.min(prog.retractDeg ?? 14.0, 11.5);
      const retrDeg = 3.0 - (retractCap + 3.0) * u;
      const clavElevDeg = 4.5 * u;
      const mClavE = makeRigidAboutPivot(new THREE.Matrix4(), J.sc_r.pivot, [0, 0, 1], THREE.MathUtils.degToRad(-clavElevDeg));
      const mClavR = makeRigidAboutPivot(new THREE.Matrix4(), J.sc_r.pivot, [0, 1, 0], THREE.MathUtils.degToRad(retrDeg));
      locals[idx.clavicle_r].multiplyMatrices(mClavR, mClavE);
      const mScapFollow = makeRigidAboutPivot(new THREE.Matrix4(), J.ac_r.pivot, [0, 1, 0], THREE.MathUtils.degToRad(-retrDeg * 0.48));
      const mScapElev = makeRigidAboutPivot(new THREE.Matrix4(), J.ac_r.pivot, [0, 0, 1], THREE.MathUtils.degToRad(clavElevDeg * 0.55));
      locals[idx.scapula_r].multiplyMatrices(locals[idx.clavicle_r], mScapFollow).multiply(mScapElev);
      makeRigidAboutPivot(locals[idx.humerus_r], J.gh_r.pivot, [1, 0, 0], THREE.MathUtils.degToRad(-flexDeg));
    } else if (prog.type === 'shoulder_external_rotation') {
      // Static 90° flexed elbow makes pure humeral axial spin unmistakable; -extDeg about +Y longAxis = true right ER!
      const extDeg = prog.startExtDeg + (prog.endExtDeg - prog.startExtDeg) * u;
      const longAx = J.gh_r.longAxis || [0.173, 0.985, 0.025];
      makeRigidAboutPivot(locals[idx.humerus_r], J.gh_r.pivot, longAx, THREE.MathUtils.degToRad(-extDeg));
      makeRigidAboutPivot(locals[idx.ulna_r], J.elbow_r.pivot, J.elbow_r.axis, THREE.MathUtils.degToRad(prog.elbowFlexDeltaDeg));
    } else if (prog.type === 'knee_flexion') {
      const deg = prog.startDeg + (prog.endDeg - prog.startDeg) * u;
      locals[idx.shank_r] = this._evalKneeLocal('r', deg);
      locals[idx.patella_r] = this._evalPatellaLocal('r', deg);
    } else if (prog.type === 'hip_extension') {
      const deg = prog.startDeg + (prog.endDeg - prog.startDeg) * u;
      makeRigidAboutPivot(locals[idx.femur_r], J.hip_r.pivot, J.hip_r.axis, THREE.MathUtils.degToRad(deg));
    } else if (prog.type === 'hip_abduction') {
      const deg = prog.startDeg + (prog.endDeg - prog.startDeg) * u;
      // Right-hand rule: -deg about +Z swings -Y femur laterally (-X) into true right hip abduction!
      makeRigidAboutPivot(locals[idx.femur_r], J.hip_r.pivot, [0, 0, 1], THREE.MathUtils.degToRad(-deg));
    } else if (prog.type === 'hip_flexion') {
      const hDeg = prog.startDeg + (prog.endDeg - prog.startDeg) * u;
      const kDeg = (prog.kneeFlexDeg || 0) * u;
      makeRigidAboutPivot(locals[idx.femur_r], J.hip_r.pivot, [1, 0, 0], THREE.MathUtils.degToRad(-hDeg));
      if (kDeg > 0.01) {
        locals[idx.shank_r] = this._evalKneeLocal('r', kDeg);
        locals[idx.patella_r] = this._evalPatellaLocal('r', kDeg);
      }
    } else if (prog.type === 'ankle_plantarflexion') {
      const deg = prog.startDeg + (prog.endDeg - prog.startDeg) * u;
      makeRigidAboutPivot(locals[idx.foot_r], J.ankle_r.pivot, J.ankle_r.axis, THREE.MathUtils.degToRad(deg));
    } else if (prog.type === 'lumbar_flexion') {
      const totalDeg = prog.startDeg + (prog.endDeg - prog.startDeg) * u;
      const levels = [
        ['lumbar_l5', 'l5_s1'],
        ['lumbar_l4', 'l4_l5'],
        ['lumbar_l3', 'l3_l4'],
        ['lumbar_l2', 'l2_l3'],
        ['lumbar_l1', 'l1_l2'],
        ['thorax', 't12_l1'],
      ];
      for (const [segNm, jid] of levels) {
        const j = J[jid];
        makeRigidAboutPivot(locals[idx[segNm]], j.pivot, j.axis, THREE.MathUtils.degToRad(totalDeg * j.flexShare));
      }
    } else if (prog.type === 'cervical_rotation') {
      // Right cervical rotation: -deg about +Y spins nose (+Z) toward subject's right (-X); 50% at C1-C2 pivot!
      const totalDeg = prog.startDeg + (prog.endDeg - prog.startDeg) * u;
      const levels = [
        ['cervical_c7', 'c7_t1'],
        ['cervical_c6', 'c6_c7'],
        ['cervical_c5', 'c5_c6'],
        ['cervical_c4', 'c4_c5'],
        ['cervical_c3', 'c3_c4'],
        ['cervical_c2', 'c2_c3'],
        ['head_c1', 'c1_c2'],
      ];
      for (const [segNm, jid] of levels) {
        const j = J[jid];
        const rad = THREE.MathUtils.degToRad(-totalDeg * j.rotShare);
        const tr = j.liftCoeff ? [0, j.liftCoeff * Math.abs(Math.sin(rad)), 0] : null;
        makeRigidAboutPivot(locals[idx[segNm]], j.pivot, j.axis, rad, tr);
      }
    } else if (prog.type === 'compound_squat') {
      closeChainSquat = true;
      const kDeg = prog.kneeDeg * u;
      const hDeg = prog.hipDeg * u;
      const aDeg = -prog.ankleDorsiDeg * u;
      const lDeg = prog.trunkLeanDeg * u;

      for (const s of ['r', 'l']) {
        makeRigidAboutPivot(locals[idx[`femur_${s}`]], J[`hip_${s}`].pivot, [1, 0, 0], THREE.MathUtils.degToRad(-hDeg));
        locals[idx[`shank_${s}`]] = this._evalKneeLocal(s, kDeg);
        locals[idx[`patella_${s}`]] = this._evalPatellaLocal(s, kDeg);
        // Closed-chain squat: subtalar pronation compensates talocrural obliquity -> pure sagittal dorsiflexion [1,0,0]!
        makeRigidAboutPivot(locals[idx[`foot_${s}`]], J[`ankle_${s}`].pivot, [1, 0, 0], THREE.MathUtils.degToRad(aDeg));
      }
      for (const [segNm, jid] of [['lumbar_l5', 'l5_s1'], ['lumbar_l4', 'l4_l5'], ['lumbar_l3', 'l3_l4'], ['lumbar_l2', 'l2_l3'], ['lumbar_l1', 'l1_l2'], ['thorax', 't12_l1']]) {
        const j = J[jid];
        makeRigidAboutPivot(locals[idx[segNm]], j.pivot, j.axis, THREE.MathUtils.degToRad(lDeg * j.flexShare));
      }
    } else if (prog.type === 'compound_overhead_press') {
      const totalDeg = prog.startTotalDeg + (prog.endTotalDeg - prog.startTotalDeg) * u;
      const elbowDeltaDeg = prog.startElbowDeltaDeg + (prog.endElbowDeltaDeg - prog.startElbowDeltaDeg) * u;
      const ghExtRotDeg = prog.startExtRotDeg + (prog.endExtRotDeg - prog.startExtRotDeg) * u;
      const scapUpDeg = 0.34 * Math.max(0, totalDeg - 12.0);
      const clavElevDeg = 0.45 * scapUpDeg;
      const clavRetrDeg = 0.22 * scapUpDeg;
      const ghAbdDeg = totalDeg - scapUpDeg;

      for (const [s, sgn] of [['r', 1], ['l', -1]]) {
        const mClavE = makeRigidAboutPivot(new THREE.Matrix4(), J[`sc_${s}`].pivot, [0, 0, 1], THREE.MathUtils.degToRad(-sgn * clavElevDeg));
        const mClavR = makeRigidAboutPivot(new THREE.Matrix4(), J[`sc_${s}`].pivot, [0, 1, 0], THREE.MathUtils.degToRad(-sgn * clavRetrDeg));
        locals[idx[`clavicle_${s}`]].multiplyMatrices(mClavR, mClavE);

        const mScapUp = makeRigidAboutPivot(new THREE.Matrix4(), J[`ac_${s}`].pivot, [0, 0, 1], THREE.MathUtils.degToRad(-sgn * (scapUpDeg - clavElevDeg)));
        const mScapTilt = makeRigidAboutPivot(new THREE.Matrix4(), J[`ac_${s}`].pivot, [1, 0, 0], THREE.MathUtils.degToRad(-0.22 * scapUpDeg));
        locals[idx[`scapula_${s}`]].multiplyMatrices(locals[idx[`clavicle_${s}`]], mScapUp).multiply(mScapTilt);

        const longAx = J[`gh_${s}`].longAxis || [sgn * 0.173, 0.985, 0.025];
        const mGhAbd = makeRigidAboutPivot(new THREE.Matrix4(), J[`gh_${s}`].pivot, [0, 0, 1], THREE.MathUtils.degToRad(-sgn * ghAbdDeg));
        const mGhExt = makeRigidAboutPivot(new THREE.Matrix4(), J[`gh_${s}`].pivot, longAx, THREE.MathUtils.degToRad(-sgn * ghExtRotDeg));
        locals[idx[`humerus_${s}`]].multiplyMatrices(mGhAbd, mGhExt);

        makeRigidAboutPivot(locals[idx[`ulna_${s}`]], J[`elbow_${s}`].pivot, J[`elbow_${s}`].axis, THREE.MathUtils.degToRad(elbowDeltaDeg));
      }
    } else if (prog.type === 'compound_romanian_deadlift') {
      closeChainSquat = true;
      const s = 1.0 - u; // u=0 bottom 70° hip hinge -> u=1 standing 0° lockout
      const hDeg = prog.hipDeg * s;
      const kDeg = prog.kneeDeg * s;
      const aDeg = -prog.ankleDorsiDeg * s;
      const armFlexDeg = (prog.armFlexDeg || 45) * s;

      for (const side of ['r', 'l']) {
        makeRigidAboutPivot(locals[idx[`femur_${side}`]], J[`hip_${side}`].pivot, [1, 0, 0], THREE.MathUtils.degToRad(-hDeg));
        locals[idx[`shank_${side}`]] = this._evalKneeLocal(side, kDeg);
        locals[idx[`patella_${side}`]] = this._evalPatellaLocal(side, kDeg);
        makeRigidAboutPivot(locals[idx[`foot_${side}`]], J[`ankle_${side}`].pivot, [1, 0, 0], THREE.MathUtils.degToRad(aDeg));
        makeRigidAboutPivot(locals[idx[`humerus_${side}`]], J[`gh_${side}`].pivot, [1, 0, 0], THREE.MathUtils.degToRad(-armFlexDeg));
      }
    }

    for (let i = 0; i < this.segCount; i++) {
      const p = this.segParent[i];
      if (p < 0) {
        this.segMatrices[i].copy(locals[i]);
      } else {
        this.segMatrices[i].multiplyMatrices(this.segMatrices[p], locals[i]);
      }
    }

    // FIXED v2.2 Closed-Chain Squat: pure sagittal X-pitch + Y/Z floor alignment (0° torso roll/yaw, BOTH feet flat!)
    if (closeChainSquat) {
      const er = this.segMatrices[idx.foot_r].elements;
      const el = this.segMatrices[idx.foot_l].elements;
      // Average foot +Z axis (column 2: [e8, e9, e10]) -> undo sagittal pitch cleanly!
      const fzY = 0.5 * (er[9] + el[9]);
      const fzZ = 0.5 * (er[10] + el[10]);
      const pitchUndo = Math.atan2(fzY, fzZ);

      const ar = J.ankle_r.pivot, al = J.ankle_l.pivot;
      const restMidY = 0.5 * (ar[1] + al[1]);
      const restMidZ = 0.5 * (ar[2] + al[2]);

      _m0.makeRotationX(pitchUndo);
      // Transform both ankle pivots through current foot matrices then pitchUndo to pin midpoint to restMidY/Z!
      _v0.set(ar[0], ar[1], ar[2]).applyMatrix4(this.segMatrices[idx.foot_r]).applyMatrix4(_m0);
      _v1.set(al[0], al[1], al[2]).applyMatrix4(this.segMatrices[idx.foot_l]).applyMatrix4(_m0);
      const curMidY = 0.5 * (_v0.y + _v1.y);
      const curMidZ = 0.5 * (_v0.z + _v1.z);
      _m0.elements[12] = 0;
      _m0.elements[13] = restMidY - curMidY;
      _m0.elements[14] = restMidZ - curMidZ;

      for (let i = 0; i < this.segCount; i++) {
        this.segMatrices[i].premultiply(_m0);
      }
    }

    for (let i = 0; i < this.segCount; i++) {
      this.segInvMatrices[i].copy(this.segMatrices[i]).invert();
      matrixToDualQuat(this.segMatrices[i], this.segDqReal[i], this.segDqDual[i]);
    }
  }

  // -------------------------------------------------------------------------
  // Phase 3: Trilinear Int8 Bone-SDF Query + Gradient
  // -------------------------------------------------------------------------
  _sampleBoneSdf(sdf, x, y, z, outGrad) {
    if (x < sdf.minX || x > sdf.maxX || y < sdf.minY || y > sdf.maxY || z < sdf.minZ || z > sdf.maxZ) {
      return 1.0;
    }
    const fx = (x - sdf.minX) * sdf.invStep;
    const fy = (y - sdf.minY) * sdf.invStep;
    const fz = (z - sdf.minZ) * sdf.invStep;
    const ix = Math.min(sdf.nx - 2, Math.max(0, Math.floor(fx)));
    const iy = Math.min(sdf.ny - 2, Math.max(0, Math.floor(fy)));
    const iz = Math.min(sdf.nz - 2, Math.max(0, Math.floor(fz)));
    const tx = fx - ix, ty = fy - iy, tz = fz - iz;

    const sy = sdf.nz;
    const sx = sdf.ny * sdf.nz;
    const base = sdf.offset + ix * sx + iy * sy + iz;
    const buf = this.sdfBytes;

    const c000 = buf[base];
    const c001 = buf[base + 1];
    const c010 = buf[base + sy];
    const c011 = buf[base + sy + 1];
    const c100 = buf[base + sx];
    const c101 = buf[base + sx + 1];
    const c110 = buf[base + sx + sy];
    const c111 = buf[base + sx + sy + 1];

    const ox = 1 - tx, oy = 1 - ty, oz = 1 - tz;
    const c00 = c000 * oz + c001 * tz;
    const c01 = c010 * oz + c011 * tz;
    const c10 = c100 * oz + c101 * tz;
    const c11 = c110 * oz + c111 * tz;
    const c0 = c00 * oy + c01 * ty;
    const c1 = c10 * oy + c11 * ty;
    const sd = (c0 * ox + c1 * tx) * sdf.scaleM;

    if (outGrad) {
      const gx = ((c10 - c00) * oy + (c11 - c01) * ty);
      const gy = ((c01 - c00) * ox + (c11 - c10) * tx);
      const gz = (((c001 - c000) * oy + (c011 - c010) * ty) * ox + ((c101 - c100) * oy + (c111 - c110) * ty) * tx);
      const gl = Math.hypot(gx, gy, gz);
      if (gl > 1e-6) {
        outGrad[0] = gx / gl;
        outGrad[1] = gy / gl;
        outGrad[2] = gz / gl;
      } else {
        outGrad[0] = 0; outGrad[1] = 1; outGrad[2] = 0;
      }
    }
    return sd;
  }

  // -------------------------------------------------------------------------
  // Main Contraction Update (60 fps)
  // -------------------------------------------------------------------------
  setContraction(u) {
    this.contraction = Math.max(0, Math.min(1, u));
    const move = this.activeMove;
    if (!move || !this.kin || this.options.isolatedHighlight) return this.lastTelemetry;

    this.computeSegmentTransforms(move, this.contraction);

    for (const rec of this.boneNodes.values()) {
      const mat = this.segMatrices[rec.segIdx];
      rec.obj.position.setFromMatrixPosition(mat);
      rec.obj.quaternion.setFromRotationMatrix(mat);
    }

    const agSet = new Set(move.agonists || []);
    const antSet = new Set(move.antagonists || []);

    let agStrainSum = 0, agStrainN = 0, agBulgeMax = 0;
    let antStrainSum = 0, antStrainN = 0;

    for (const [mName, rec] of this.muscleNodes.entries()) {
      const mesh0 = rec.meshes[0];
      if (!mesh0 || !mesh0.visible) continue;
      const km = rec.kinMeta;
      if (!km) continue;

      const isAg = agSet.has(mName);
      const isAnt = antSet.has(mName);
      const isTendon = mName.includes('tendon');

      // Fast path 1: Pure single-segment rigid rider
      if (km.mode === 'rigid') {
        const mat = this.segMatrices[km.primarySeg];
        rec.obj.position.setFromMatrixPosition(mat);
        rec.obj.quaternion.setFromRotationMatrix(mat);
        this._deformedMuscles.add(mName);
        continue;
      }

      const concScale = (isAg && !isTendon) ? (this._agonistConcentricScale.get(mName) || 0.0) : 0.0;
      const actLevel = concScale > 0.0 ? smoothstep(0.0, 1.0, this.contraction) * concScale : 0.0;

      // Fast path 2: Check ALL driverSegs (bypass only when active concentric series-elastic contraction applies!)
      const drv = km.driverSegs || km.attachedSegs;
      const refMat = this.segMatrices[drv[0]];
      let allSame = !(actLevel > 0.01 && (km.hostSeg ?? -1) >= 0 && km.hostFiberAxis && km.glideAnchors);
      if (allSame) {
        for (let k = 1; k < drv.length; k++) {
          if (!matricesNearlyEqual(refMat, this.segMatrices[drv[k]])) {
            allSame = false;
            break;
          }
        }
      }
      if (allSame) {
        rec.obj.position.setFromMatrixPosition(refMat);
        rec.obj.quaternion.setFromRotationMatrix(refMat);
        if (this._deformedMuscles.has(mName)) {
          const pa = mesh0.geometry.attributes.position;
          const na = mesh0.geometry.attributes.normal;
          pa.array.set(mesh0.userData.origPos);
          na.array.set(mesh0.userData.origNorm);
          pa.needsUpdate = true;
          na.needsUpdate = true;
          mesh0.geometry.boundingBox = mesh0.geometry.boundingSphere = null;
        }
        this._deformedMuscles.add(mName);
        if (isAg || isAnt) {
          const L0 = this._startChordLengths.get(mName) || this._measureChordLength(mName, km);
          const Lnow = this._measureChordLength(mName, km);
          const sRel = (L0 - Lnow) / Math.max(0.02, L0);
          if (isAg) {
            agStrainSum += sRel;
            agStrainN++;
            if (!isTendon && sRel > 0.005) {
              const rPct = Math.min(28, (1.0 / Math.sqrt(Math.max(0.5, 1.0 - Math.min(0.4, sRel))) - 1.0) * 100);
              agBulgeMax = Math.max(agBulgeMax, rPct);
            }
          } else {
            antStrainSum += sRel;
            antStrainN++;
          }
        }
        if (isAg && !isTendon) {
          _cTemp.copy(_cRelaxed).lerp(_cContracted, this.contraction);
          mesh0.material.color.copy(_cTemp);
          mesh0.material.emissiveIntensity = (this.focusedMuscle === mName ? 0.50 : 0.16) + 0.36 * this.contraction;
        }
        continue;
      }

      // Full v2.2 Path: Host-Guided / Anchor-Translation LBS + Bone-SDF Wrap + Exact Newton Volume Conservation!
      rec.obj.position.set(0, 0, 0);
      rec.obj.quaternion.identity();
      const stats = this._deformSkinnedMuscleV22(rec, km, isTendon, mName, actLevel);
      this._deformedMuscles.add(mName);

      if (isAg) {
        agStrainSum += stats.strainStart;
        agStrainN++;
        if (!isTendon) agBulgeMax = Math.max(agBulgeMax, stats.bulgePct);
      } else if (isAnt) {
        antStrainSum += stats.strainStart;
        antStrainN++;
      }

      if (isAg && !isTendon) {
        _cTemp.copy(_cRelaxed).lerp(_cContracted, this.contraction);
        mesh0.material.color.copy(_cTemp);
        mesh0.material.emissiveIntensity = (this.focusedMuscle === mName ? 0.50 : 0.16) + 0.36 * this.contraction;
      }
    }

    this.lastTelemetry = {
      agonistStrainPct: agStrainN ? Math.round((agStrainSum / agStrainN) * 100) : 0,
      agonistBulgePct: Math.round(agBulgeMax),
      antagonistStrainPct: antStrainN ? Math.round((antStrainSum / antStrainN) * 100) : 0,
    };

    this._updateAttachmentPins(performance.now() * 0.001);
    this._updateProjectedCallouts();
    return this.lastTelemetry;
  }

  _deformSkinnedMuscleV22(rec, km, isTendon, mName, actLevel = 0.0) {
    // Live chord length relative to movement start u=0 (for intuitive UI ΔL readout)
    const Lnow = this._measureChordLength(mName, km);
    const L0 = this._startChordLengths.get(mName) || Lnow;
    const strainStart = (L0 - Lnow) / Math.max(0.02, L0); // >0 = shortened vs u=0

    const mesh = rec.meshes[0];
    const posAttr = mesh.geometry.attributes.position;
    const normAttr = mesh.geometry.attributes.normal;
    const dst = posAttr.array;
    const src = mesh.userData.origPos;
    const sdfFlags = mesh.userData.sdfFlags;
    const dispBuf = mesh.userData.dispBuf;
    const smoothBuf = mesh.userData.smoothBuf;
    const localEpsBuf = mesh.userData.localEpsBuf;
    const adj = mesh.userData.adj;
    const idxArr = mesh.geometry.index ? mesh.geometry.index.array : null;

    const n = posAttr.count;
    const skin = this.skinBytes;
    const stride = this.skinStride;
    const baseSkinOff = km.skinOffset;
    const hostSeg = km.hostSeg ?? -1;
    let hasLocalEps = false;

    // -----------------------------------------------------------------------
    // PASS 1: Skinning (Mode 1 Host-Shaft Glide LBS vs Mode 2 Anchor-Trans LBS)
    // -----------------------------------------------------------------------
    if (hostSeg >= 0 && km.hostFiberAxis && km.glideAnchors) {
      // MODE 1: Host-Shaft Guided Joint-Localized LBS + Pulley-Arc Excursion + Hill Series-Elastic Belly Retraction
      const u = km.hostFiberAxis;
      const ux = u[0], uy = u[1], uz = u[2];
      const ga = km.glideAnchors;
      const hostInv = this.segInvMatrices[hostSeg];
      let sO = 0.0, sI = 0.0;
      const maxS = ga.maxSlide || 0.045;

      if (ga.proxScale > 0) {
        const pp = ga.proxPos;
        _v0.set(pp[0], pp[1], pp[2]).applyMatrix4(this.segMatrices[ga.proxSeg]).applyMatrix4(hostInv);
        const dx = _v0.x - pp[0], dy = _v0.y - pp[1], dz = _v0.z - pp[2];
        let dotO = dx * ux + dy * uy + dz * uz;
        if (dotO < 0) {
          const px_p = dx - dotO * ux, py_p = dy - dotO * uy, pz_p = dz - dotO * uz;
          const perp = Math.hypot(px_p, py_p, pz_p);
          dotO = -Math.hypot(-dotO, 0.75 * perp);
        }
        sO = Math.max(-maxS, Math.min(maxS, dotO * ga.proxScale));
      }
      if (ga.distScale > 0) {
        const dp = ga.distPos;
        _v0.set(dp[0], dp[1], dp[2]).applyMatrix4(this.segMatrices[ga.distSeg]).applyMatrix4(hostInv);
        const dx = _v0.x - dp[0], dy = _v0.y - dp[1], dz = _v0.z - dp[2];
        let dotI = dx * ux + dy * uy + dz * uz;
        // True pulley-wrap arc excursion when elongating around joint hinge (e.g. triceps/olecranon, quads/patella!)
        if (dotI > 0) {
          const px_p = dx - dotI * ux, py_p = dy - dotI * uy, pz_p = dz - dotI * uz;
          const perp = Math.hypot(px_p, py_p, pz_p);
          dotI = Math.hypot(dotI, 0.90 * perp);
        }
        sI = Math.max(-maxS, Math.min(maxS, dotI * ga.distScale));
      }

      const Lspan = mesh.userData.fiberSpan || 0.20;
      const epsKin = (sI - sO) / Lspan;
      const kinShortFrac = Math.max(0.0, -epsKin);
      const actRem = Math.max(0.25, Math.min(1.0, 1.0 - kinShortFrac / 0.18));
      const cRetract = (!isTendon && ga.distScale > 0 && actLevel > 0.01) ? (Math.min(0.026, 0.095 * Lspan) * actLevel * actRem) : 0.0;
      const trackEps = Boolean(!isTendon && localEpsBuf && (Math.abs(epsKin) > 0.008 || cRetract > 0.0005));
      hasLocalEps = trackEps;

      const mats = this.segMatrices;
      for (let i = 0; i < n; i++) {
        const off = baseSkinOff + i * stride;
        const s0 = skin[off], s1 = skin[off + 1], s2 = skin[off + 2], s3 = skin[off + 3];
        const w0 = skin[off + 4] * (1 / 255);
        const w1 = skin[off + 5] * (1 / 255);
        const w2 = skin[off + 6] * (1 / 255);
        const w3 = skin[off + 7] * (1 / 255);
        const f = skin[off + 11] * (1 / 255);

        let wHost = 0.0;
        if (s0 === hostSeg) wHost += w0;
        if (s1 === hostSeg) wHost += w1;
        if (s2 === hostSeg) wHost += w2;
        if (s3 === hostSeg) wHost += w3;

        let sAct = 0.0;
        let epsAct = 0.0;
        if (cRetract > 0.0) {
          const sinF = Math.sin(Math.PI * f);
          const sPow = Math.pow(Math.max(sinF, 0.0), 1.10);
          const taper = 1.0 - 0.15 * f;
          sAct = -cRetract * sPow * taper;
          if (trackEps) {
            const dsDf = -cRetract * (1.10 * Math.PI * Math.cos(Math.PI * f) * Math.pow(Math.max(sinF, 1e-4), 0.10) * taper - 0.15 * sPow);
            epsAct = Math.max(-0.45, Math.min(0.45, dsDf / Lspan));
          }
        }
        if (trackEps) {
          localEpsBuf[i] = wHost * (epsKin + epsAct);
        }

        const ix = i * 3;
        const vx = src[ix], vy = src[ix + 1], vz = src[ix + 2];
        const slide = wHost * ((1.0 - f) * sO + f * sI + sAct);
        const vsx = vx + slide * ux;
        const vsy = vy + slide * uy;
        const vsz = vz + slide * uz;

        let px = 0, py = 0, pz = 0;
        if (w0 > 0) {
          const e = mats[s0].elements;
          const ax = (s0 === hostSeg) ? vsx : vx, ay = (s0 === hostSeg) ? vsy : vy, az = (s0 === hostSeg) ? vsz : vz;
          px += w0 * (e[0] * ax + e[4] * ay + e[8] * az + e[12]);
          py += w0 * (e[1] * ax + e[5] * ay + e[9] * az + e[13]);
          pz += w0 * (e[2] * ax + e[6] * ay + e[10] * az + e[14]);
        }
        if (w1 > 0) {
          const e = mats[s1].elements;
          const ax = (s1 === hostSeg) ? vsx : vx, ay = (s1 === hostSeg) ? vsy : vy, az = (s1 === hostSeg) ? vsz : vz;
          px += w1 * (e[0] * ax + e[4] * ay + e[8] * az + e[12]);
          py += w1 * (e[1] * ax + e[5] * ay + e[9] * az + e[13]);
          pz += w1 * (e[2] * ax + e[6] * ay + e[10] * az + e[14]);
        }
        if (w2 > 0) {
          const e = mats[s2].elements;
          const ax = (s2 === hostSeg) ? vsx : vx, ay = (s2 === hostSeg) ? vsy : vy, az = (s2 === hostSeg) ? vsz : vz;
          px += w2 * (e[0] * ax + e[4] * ay + e[8] * az + e[12]);
          py += w2 * (e[1] * ax + e[5] * ay + e[9] * az + e[13]);
          pz += w2 * (e[2] * ax + e[6] * ay + e[10] * az + e[14]);
        }
        if (w3 > 0) {
          const e = mats[s3].elements;
          const ax = (s3 === hostSeg) ? vsx : vx, ay = (s3 === hostSeg) ? vsy : vy, az = (s3 === hostSeg) ? vsz : vz;
          px += w3 * (e[0] * ax + e[4] * ay + e[8] * az + e[12]);
          py += w3 * (e[1] * ax + e[5] * ay + e[9] * az + e[13]);
          pz += w3 * (e[2] * ax + e[6] * ay + e[10] * az + e[14]);
        }
        dst[ix] = px; dst[ix + 1] = py; dst[ix + 2] = pz;
      }

      // Continuum local-Poisson radial pre-conditioning (superficial belly thickens as it shortens; distal aponeurosis & stretched belly thin!)
      if (hasLocalEps) {
        mesh.geometry.computeVertexNormals();
        const liveN = normAttr.array;
        const he = mats[hostSeg].elements;
        const uwx = he[0] * ux + he[4] * uy + he[8] * uz;
        const uwy = he[1] * ux + he[5] * uy + he[9] * uz;
        const uwz = he[2] * ux + he[6] * uy + he[10] * uz;
        for (let i = 0; i < n; i++) {
          const eps = localEpsBuf[i];
          if (Math.abs(eps) < 0.005) continue;
          const off = baseSkinOff + i * stride;
          const bMask = skin[off + 9] * (1 / 255);
          if (bMask < 0.02) continue;
          const restSdRaw = skin[off + 8];
          const restSd = (restSdRaw > 127 ? restSdRaw - 256 : restSdRaw) * 0.00025;
          const hThick = skin[off + 10] * 0.00025;
          const superf = smoothstep(0.002, 0.012, restSd);
          const rawR = eps < 0
            ? (-1.35 * eps * (0.45 + 0.85 * superf))
            : (-1.10 * eps * (0.55 + 0.45 * superf));
          const rFac = Math.max(-0.48, Math.min(0.85, rawR)) * bMask * hThick;
          const ix = i * 3;
          let nx = liveN[ix], ny = liveN[ix + 1], nz = liveN[ix + 2];
          const nd = nx * uwx + ny * uwy + nz * uwz;
          let px_n = nx - nd * uwx, py_n = ny - nd * uwy, pz_n = nz - nd * uwz;
          const nl = Math.hypot(px_n, py_n, pz_n);
          if (nl > 1e-6) {
            const inv = 1.0 / nl;
            px_n *= inv; py_n *= inv; pz_n *= inv;
          } else {
            px_n = nx; py_n = ny; pz_n = nz;
          }
          dst[ix] += px_n * rFac;
          dst[ix + 1] += py_n * rFac;
          dst[ix + 2] += pz_n * rFac;
        }
      }
    } else if (km.useAnchorTrans) {
      // TIER 2: Wide Torso/Pelvis Fan Sheets (pec major, latissimus, glute max):
      // Frame-Invariant Anchor-Translation + End-Conformant LBS (zero 25 cm parachute ballooning!)
      const origSeg = km.origSeg ?? km.attachedSegs[0];
      const origMat = this.segMatrices[origSeg];
      const origInv = this.segInvMatrices[origSeg];
      const origE = origMat.elements;
      const attSegs = km.attachedSegs;
      const segAnchors = km.segAnchors;

      for (let k = 0; k < attSegs.length; k++) {
        const s = attSegs[k];
        this._relMats[s].multiplyMatrices(origInv, this.segMatrices[s]);
        const ap = segAnchors && segAnchors[k] ? segAnchors[k] : km.insertionAnchor.pos;
        const re = this._relMats[s].elements;
        const apx = ap[0], apy = ap[1], apz = ap[2];
        this._relAnchorPos[s][0] = apx;
        this._relAnchorPos[s][1] = apy;
        this._relAnchorPos[s][2] = apz;
        this._relAnchorDisp[s][0] = (re[0] * apx + re[4] * apy + re[8] * apz + re[12]) - apx;
        this._relAnchorDisp[s][1] = (re[1] * apx + re[5] * apy + re[9] * apz + re[13]) - apy;
        this._relAnchorDisp[s][2] = (re[2] * apx + re[6] * apy + re[10] * apz + re[14]) - apz;
      }

      const relMats = this._relMats;
      const relDisp = this._relAnchorDisp;

      for (let i = 0; i < n; i++) {
        const off = baseSkinOff + i * stride;
        const ix = i * 3;
        const vx = src[ix], vy = src[ix + 1], vz = src[ix + 2];
        let rx = 0, ry = 0, rz = 0;

        for (let slot = 0; slot < 4; slot++) {
          const wk = skin[off + 4 + slot] * (1 / 255);
          if (wk <= 0) continue;
          const sk = skin[off + slot];
          if (sk === origSeg) {
            rx += wk * vx; ry += wk * vy; rz += wk * vz;
          } else {
            const re = relMats[sk].elements;
            const qrx = re[0] * vx + re[4] * vy + re[8] * vz + re[12];
            const qry = re[1] * vx + re[5] * vy + re[9] * vz + re[13];
            const qrz = re[2] * vx + re[6] * vy + re[10] * vz + re[14];
            const ad = relDisp[sk];
            const alpha = smoothstep(0.55, 0.96, wk);
            const oma = 1.0 - alpha;
            rx += wk * (oma * (vx + ad[0]) + alpha * qrx);
            ry += wk * (oma * (vy + ad[1]) + alpha * qry);
            rz += wk * (oma * (vz + ad[2]) + alpha * qrz);
          }
        }

        dst[ix] = origE[0] * rx + origE[4] * ry + origE[8] * rz + origE[12];
        dst[ix + 1] = origE[1] * rx + origE[5] * ry + origE[9] * rz + origE[13];
        dst[ix + 2] = origE[2] * rx + origE[6] * ry + origE[10] * rz + origE[14];
      }
    } else {
      // TIER 3: Compact Joint-Crossing & Spinal Muscles (deltoid, rotator cuff, pronators, supinator,
      // anconeus, popliteus, thenars, serratus, rhomboids, erector spinae, adductors):
      // Exact ORTHOGONALIZED Dual-Quaternion Skinning (zero cos(theta/2)^2 crease volume collapse!)
      const dqR = this.segDqReal;
      const dqD = this.segDqDual;
      for (let i = 0; i < n; i++) {
        const off = baseSkinOff + i * stride;
        const s0 = skin[off], s1 = skin[off + 1], s2 = skin[off + 2], s3 = skin[off + 3];
        const w0 = skin[off + 4] * (1 / 255);
        const w1 = skin[off + 5] * (1 / 255);
        const w2 = skin[off + 6] * (1 / 255);
        const w3 = skin[off + 7] * (1 / 255);

        const r0 = dqR[s0], d0 = dqD[s0];
        let brx = r0[0] * w0, bry = r0[1] * w0, brz = r0[2] * w0, brw = r0[3] * w0;
        let bdx = d0[0] * w0, bdy = d0[1] * w0, bdz = d0[2] * w0, bdw = d0[3] * w0;

        if (w1 > 0) {
          const r = dqR[s1], d = dqD[s1];
          const sgn = (r0[0] * r[0] + r0[1] * r[1] + r0[2] * r[2] + r0[3] * r[3]) < 0 ? -w1 : w1;
          brx += r[0] * sgn; bry += r[1] * sgn; brz += r[2] * sgn; brw += r[3] * sgn;
          bdx += d[0] * sgn; bdy += d[1] * sgn; bdz += d[2] * sgn; bdw += d[3] * sgn;
        }
        if (w2 > 0) {
          const r = dqR[s2], d = dqD[s2];
          const sgn = (r0[0] * r[0] + r0[1] * r[1] + r0[2] * r[2] + r0[3] * r[3]) < 0 ? -w2 : w2;
          brx += r[0] * sgn; bry += r[1] * sgn; brz += r[2] * sgn; brw += r[3] * sgn;
          bdx += d[0] * sgn; bdy += d[1] * sgn; bdz += d[2] * sgn; bdw += d[3] * sgn;
        }
        if (w3 > 0) {
          const r = dqR[s3], d = dqD[s3];
          const sgn = (r0[0] * r[0] + r0[1] * r[1] + r0[2] * r[2] + r0[3] * r[3]) < 0 ? -w3 : w3;
          brx += r[0] * sgn; bry += r[1] * sgn; brz += r[2] * sgn; brw += r[3] * sgn;
          bdx += d[0] * sgn; bdy += d[1] * sgn; bdz += d[2] * sgn; bdw += d[3] * sgn;
        }

        const invLen = 1.0 / Math.max(1e-9, Math.hypot(brx, bry, brz, brw));
        brx *= invLen; bry *= invLen; brz *= invLen; brw *= invLen;
        bdx *= invLen; bdy *= invLen; bdz *= invLen; bdw *= invLen;
        // CRITICAL: Dual-quaternion orthogonality projection qD -= dot(qR, qD) * qR (zero drift!)
        const dqDot = brx * bdx + bry * bdy + brz * bdz + brw * bdw;
        bdx -= dqDot * brx; bdy -= dqDot * bry; bdz -= dqDot * brz; bdw -= dqDot * brw;

        const tx = 2.0 * (-bdw * brx + bdx * brw - bdy * brz + bdz * bry);
        const ty = 2.0 * (-bdw * bry + bdx * brz + bdy * brw - bdz * brx);
        const tz = 2.0 * (-bdw * brz - bdx * bry + bdy * brx + bdz * brw);

        const ix = i * 3;
        const vx = src[ix], vy = src[ix + 1], vz = src[ix + 2];
        const cx1 = bry * vz - brz * vy + brw * vx;
        const cy1 = brz * vx - brx * vz + brw * vy;
        const cz1 = brx * vy - bry * vx + brw * vz;
        dst[ix] = vx + 2.0 * (bry * cz1 - brz * cy1) + tx;
        dst[ix + 1] = vy + 2.0 * (brz * cx1 - brx * cz1) + ty;
        dst[ix + 2] = vz + 2.0 * (brx * cy1 - bry * cx1) + tz;
      }
    }

    // -----------------------------------------------------------------------
    // PASS 2: Watertight Per-Segment Bone-SDF + 18-Slice Thoracic Cage Barrier
    // -----------------------------------------------------------------------
    const colSegs = [];
    for (const sIdx of km.collideSegs) {
      if (this.sdfBySegIdx[sIdx]) colSegs.push(sIdx);
    }
    const thoraxIdx = this.thoraxSegIdx;
    const useThoraxBarrier = Boolean(mesh.userData.useThoraxBarrier && mesh.userData.restThoraxSd);
    const restThoraxSd = mesh.userData.restThoraxSd;
    const grad = [0, 0, 0];
    const gradB = [0, 0, 0];
    if (sdfFlags) sdfFlags.fill(0);
    let anySdfPush = false;

    const runSdfPass = (maxPasses, margin, thoraxOnly = false) => {
      for (let i = 0; i < n; i++) {
        const off = baseSkinOff + i * stride;
        const s0 = skin[off], s1 = skin[off + 1], s2 = skin[off + 2], s3 = skin[off + 3];
        const w0 = skin[off + 4] * (1 / 255);
        const w1 = skin[off + 5] * (1 / 255);
        const w2 = skin[off + 6] * (1 / 255);
        const w3 = skin[off + 7] * (1 / 255);
        const restSdRaw = skin[off + 8];
        const restSd = (restSdRaw > 127 ? restSdRaw - 256 : restSdRaw) * 0.00025;
        const bMask = skin[off + 9] * (1 / 255);
        const maxW = Math.max(w0, w1, w2, w3);
        // Smooth pin ramp (zero binary 0-to-8mm SDF step cliffs at tendon/bone borders!)
        const hostClear = (hostSeg >= 0) ? smoothstep(0.02, 0.22, bMask) : 0.0;
        const globalFree = (restSd <= 0.0028) ? Math.max(hostClear, 1.0 - smoothstep(0.88, 0.98, maxW)) : 1.0;
        // CRITICAL v2.3: Do NOT early-skip thorax barrier for cross-segment pinned verts (e.g. scapula/clavicle!)
        if (!useThoraxBarrier && globalFree < 0.01) continue;

        const targetSd = Math.max(Math.min(restSd, 0.0026), -0.0001);
        const targetThSd = useThoraxBarrier ? Math.min(restThoraxSd[i], 0.0025) : 0.0;
        const ix = i * 3;
        let px = dst[ix], py = dst[ix + 1], pz = dst[ix + 2];
        let pushed = false;

        for (let pass = 0; pass < maxPasses; pass++) {
          let moved = false;
          for (let c = 0; c < colSegs.length; c++) {
            const cs = colSegs[c];
            if (thoraxOnly && cs !== thoraxIdx) continue;
            const isThoraxBar = (cs === thoraxIdx && useThoraxBarrier);
            let wCs = 0.0;
            if (s0 === cs) wCs += w0;
            if (s1 === cs) wCs += w1;
            if (s2 === cs) wCs += w2;
            if (s3 === cs) wCs += w3;

            let csFree;
            if (isThoraxBar) {
              // Gate thorax barrier ONLY by w_thorax so clavicle/scapula/humerus verts always glide over ribcage!
              const fCs = 1.0 - smoothstep(0.84, 0.97, wCs);
              csFree = (restSd <= 0.0045) ? fCs : 1.0;
            } else {
              csFree = globalFree;
              if (restSd <= 0.0045) {
                const fCs = 1.0 - smoothstep(0.84, 0.97, wCs);
                const eff = (cs === hostSeg && hostSeg >= 0) ? Math.max(hostClear, fCs) : fCs;
                csFree = Math.min(csFree, eff);
              }
            }
            if (csFree < 0.01) continue;

            const invE = this.segInvMatrices[cs].elements;
            const lx = invE[0] * px + invE[4] * py + invE[8] * pz + invE[12];
            const ly = invE[1] * px + invE[5] * py + invE[9] * pz + invE[13];
            const lz = invE[2] * px + invE[6] * py + invE[10] * pz + invE[14];
            const sd = this._sampleBoneSdf(this.sdfBySegIdx[cs], lx, ly, lz, grad);

            if (isThoraxBar) {
              const sdB = sampleThoraxBarrier(lx, ly, lz, gradB);
              const penSdf = sd < targetSd ? (targetSd - sd) : 0.0;
              const penBar = sdB < targetThSd ? (targetThSd - sdB) : 0.0;
              const effPen = penBar > penSdf ? penBar : penSdf;
              if (effPen > 0.0) {
                const useBar = penBar > penSdf;
                const gx = useBar ? gradB[0] : grad[0];
                const gy = useBar ? gradB[1] : grad[1];
                const gz = useBar ? gradB[2] : grad[2];
                const push = (effPen + margin) * csFree;
                const nlx = lx + gx * push;
                const nly = ly + gy * push;
                const nlz = lz + gz * push;
                const fwdE = this.segMatrices[cs].elements;
                px = fwdE[0] * nlx + fwdE[4] * nly + fwdE[8] * nlz + fwdE[12];
                py = fwdE[1] * nlx + fwdE[5] * nly + fwdE[9] * nlz + fwdE[13];
                pz = fwdE[2] * nlx + fwdE[6] * nly + fwdE[10] * nlz + fwdE[14];
                moved = true;
                pushed = true;
              }
            } else if (sd < targetSd) {
              const push = ((targetSd - sd) + margin) * csFree;
              const nlx = lx + grad[0] * push;
              const nly = ly + grad[1] * push;
              const nlz = lz + grad[2] * push;
              const fwdE = this.segMatrices[cs].elements;
              px = fwdE[0] * nlx + fwdE[4] * nly + fwdE[8] * nlz + fwdE[12];
              py = fwdE[1] * nlx + fwdE[5] * nly + fwdE[9] * nlz + fwdE[13];
              pz = fwdE[2] * nlx + fwdE[6] * nly + fwdE[10] * nlz + fwdE[14];
              moved = true;
              pushed = true;
            }
          }
          if (!moved) break;
        }
        if (pushed) {
          dst[ix] = px; dst[ix + 1] = py; dst[ix + 2] = pz;
          if (sdfFlags) sdfFlags[i] = 1;
          anySdfPush = true;
        }
      }
    };

    if (colSegs.length > 0) runSdfPass(3, 0.00045, false);

    // -----------------------------------------------------------------------
    // PASS 3: Exact 3-Iteration Signed-Volume Newton Conservation (V_live/V_rest ≈ 1.00)
    // Stretched muscles visibly THIN; shortened muscles subtly ROUND without ballooning!
    // -----------------------------------------------------------------------
    let deltaTotal = 0.0;
    const vRest = km.restVolume || 0;
    if (vRest > 1e-6 && idxArr && dispBuf) {
      mesh.geometry.computeVertexNormals();
      const liveN = normAttr.array;

      for (let i = 0; i < n; i++) {
        const off = baseSkinOff + i * stride;
        const bMask = skin[off + 9] * (1 / 255);
        const hThick = skin[off + 10] * 0.00025;
        const sc = bMask * hThick;
        const ix = i * 3;
        dispBuf[ix] = liveN[ix] * sc;
        dispBuf[ix + 1] = liveN[ix + 1] * sc;
        dispBuf[ix + 2] = liveN[ix + 2] * sc;
      }

      const dMin = isTendon ? -0.10 : -0.62;
      const dMax = isTendon ? 0.06 : 1.05;
      const triLen = idxArr.length;

      for (let iter = 0; iter < 5; iter++) {
        let vol6 = 0.0;
        let dVol6 = 0.0;
        for (let t = 0; t < triLen; t += 3) {
          const ia = idxArr[t] * 3, ib = idxArr[t + 1] * 3, ic = idxArr[t + 2] * 3;
          const ax = dst[ia], ay = dst[ia + 1], az = dst[ia + 2];
          const bx = dst[ib], by = dst[ib + 1], bz = dst[ib + 2];
          const cx = dst[ic], cy = dst[ic + 1], cz = dst[ic + 2];

          const bcx = by * cz - bz * cy, bcy = bz * cx - bx * cz, bcz = bx * cy - by * cx;
          vol6 += ax * bcx + ay * bcy + az * bcz;

          const cax = cy * az - cz * ay, cay = cz * ax - cx * az, caz = cx * ay - cy * ax;
          const abx = ay * bz - az * by, aby = az * bx - ax * bz, abz = ax * by - ay * bx;

          dVol6 +=
            bcx * dispBuf[ia] + bcy * dispBuf[ia + 1] + bcz * dispBuf[ia + 2] +
            cax * dispBuf[ib] + cay * dispBuf[ib + 1] + caz * dispBuf[ib + 2] +
            abx * dispBuf[ic] + aby * dispBuf[ic + 1] + abz * dispBuf[ic + 2];
        }

        const vCur = vol6 / 6.0;
        const dV = dVol6 / 6.0;
        const err = vRest - vCur;
        if (Math.abs(err) <= 0.004 * vRest || dV <= 1e-9) break;

        const rawStep = Math.max(-0.38, Math.min(0.42, err / dV));
        const nextTotal = Math.max(dMin, Math.min(dMax, deltaTotal + rawStep));
        const step = nextTotal - deltaTotal;
        if (Math.abs(step) < 1e-4) break;
        deltaTotal = nextTotal;

        for (let i = 0; i < n; i++) {
          const ix = i * 3;
          dst[ix] += step * dispBuf[ix];
          dst[ix + 1] += step * dispBuf[ix + 1];
          dst[ix + 2] += step * dispBuf[ix + 2];
        }
      }

      // If volume conservation shifted the belly, run a fast SDF safety clamp
      if (Math.abs(deltaTotal) > 0.005 && colSegs.length > 0) {
        runSdfPass(2, 0.00035, false);
      }
    }

    // -----------------------------------------------------------------------
    // PASS 4: 1-Pass Tangential Laplacian Relaxation + Thorax-Only Re-Clamp
    // -----------------------------------------------------------------------
    if (anySdfPush && adj && smoothBuf) {
      smoothBuf.set(dst);
      const offsets = adj.offsets;
      const neighbors = adj.neighbors;
      const lam = 0.34;
      for (let i = 0; i < n; i++) {
        if (!sdfFlags[i]) continue;
        const bMask = skin[baseSkinOff + i * stride + 9] * (1 / 255);
        if (bMask < 0.08) continue;
        const st = offsets[i], en = offsets[i + 1];
        const deg = en - st;
        if (deg === 0) continue;
        let mx = 0, my = 0, mz = 0;
        for (let k = st; k < en; k++) {
          const j3 = neighbors[k] * 3;
          mx += smoothBuf[j3]; my += smoothBuf[j3 + 1]; mz += smoothBuf[j3 + 2];
        }
        const invDeg = 1.0 / deg;
        const ix = i * 3;
        const w = lam * bMask;
        dst[ix] = smoothBuf[ix] + w * (mx * invDeg - smoothBuf[ix]);
        dst[ix + 1] = smoothBuf[ix + 1] + w * (my * invDeg - smoothBuf[ix + 1]);
        dst[ix + 2] = smoothBuf[ix + 2] + w * (mz * invDeg - smoothBuf[ix + 2]);
      }
      // Thorax-only post-Laplacian safety clamp prevents smooth pull-back into ribcage cavity
      // while preserving exact non-thorax limb crease geometry!
      if (useThoraxBarrier) {
        runSdfPass(1, 0.00030, true);
      }
    }

    posAttr.needsUpdate = true;
    // Raycaster must use the deformed positions, including after a full sweep.
    mesh.geometry.boundingBox = mesh.geometry.boundingSphere = null;
    mesh.geometry.computeVertexNormals();

    // Real physiological radial diameter delta (%) when shortening relative to u=0
    const bulgePct = (!isTendon && strainStart > 0.005)
      ? Math.min(28, Math.max(0, (1.0 / Math.sqrt(Math.max(0.5, 1.0 - Math.min(0.4, strainStart))) - 1.0) * 100.0))
      : 0;

    return { strainStart, bulgePct };
  }

  // -------------------------------------------------------------------------
  // Dynamic Per-Muscle Origin (O) & Insertion (I) 3D Bone-Surface Landmarks
  // + X-Ray Halo / Footprint Rings + Live 3D-to-2D Projected Callout Labels
  // -------------------------------------------------------------------------
  primaryPinMuscle(move) {
    return move.agonists.find(slug => this._getAttachmentPair(slug));
  }

  _getAttachmentPair(slug, forSkinning = false) {
    const att = MUSCLE_ATTACHMENTS[slug];
    const controls = forSkinning ? SKINNING_POINTS[slug] : null;
    // Numerical skinning controls can lie on a neighbouring rigid segment.
    // They are never a substitute for anatomical landmarks in the viewer.
    if (!forSkinning && (!att?.origin.pos || !att?.insertion.pos)) return null;
    if (att && att.origin && att.insertion) {
      const oSegIdx = this.segNameToIdx.get(att.origin.seg);
      const iSegIdx = this.segNameToIdx.get(controls?.insertionSegment || att.insertion.seg);
      if (typeof oSegIdx === 'number' && typeof iSegIdx === 'number') {
        return {
          oPos: controls?.origin || att.origin.pos,
          oSegIdx,
          oBone: att.origin.bone,
          oLabel: att.origin.label,
          iPos: controls?.insertion || att.insertion.pos,
          iSegIdx,
          iBone: att.insertion.bone,
          iLabel: att.insertion.label,
        };
      }
    }
    const km = forSkinning && this.kin?.muscles?.[slug];
    if (km?.originAnchor && km?.insertionAnchor) {
      return {
        oPos: km.originAnchor.pos,
        oSegIdx: km.originAnchor.segIdx,
        oBone: km.originAnchor.bone,
        oLabel: String(km.originAnchor.bone || 'Origin').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        iPos: km.insertionAnchor.pos,
        iSegIdx: km.insertionAnchor.segIdx,
        iBone: km.insertionAnchor.bone,
        iLabel: String(km.insertionAnchor.bone || 'Insertion').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      };
    }
    return null;
  }

  _hideAllCallouts() {
    for (let i = 0; i < this._calloutPool.length; i++) {
      this._calloutPool[i].el.hidden = true;
      if (this._calloutPool[i].line) this._calloutPool[i].line.style.display = 'none';
    }
  }

  _updateAttachmentPins(timeSec) {
    const move = this.activeMove;
    this._activePinWorld.length = 0;
    if (!move || !this.kin || !this.options.showVectors || this.options.isolatedHighlight) {
      this.overlayGroup.visible = false;
      this._hideAllCallouts();
      return;
    }
    this.overlayGroup.visible = true;

    const pj = this.kin.joints[move.primaryJointId];
    let ringScale = 1.0;
    if (pj) {
      // FIXED v2.2: Use exact parentSegIdx from joint metadata (gh_r -> scapula_r, l3_l4 -> lumbar_l4!)
      let parentSegIdx = (typeof pj.parentSegIdx === 'number') ? pj.parentSegIdx : 0;
      if (typeof pj.parentSegIdx !== 'number') {
        const mvSegName = move.movingSegments && move.movingSegments[0];
        const segRec = this.kin.segments.find(s => s.name === mvSegName);
        if (segRec && segRec.parent >= 0) parentSegIdx = segRec.parent;
      }
      ringScale = (pj.ringRadius || 0.036) / 0.036;
      _v0.set(pj.pivot[0], pj.pivot[1], pj.pivot[2]).applyMatrix4(this.segMatrices[parentSegIdx]);
      this.fulcrumRing.position.copy(_v0);
      this.fulcrumDot.position.copy(_v0);
      this.fulcrumRing.scale.setScalar(ringScale);
      this.fulcrumDot.scale.setScalar(Math.max(0.45, ringScale));
      const axArr = move.fulcrumAxis || pj.axis || [0, 0, 1];
      _axis.set(axArr[0], axArr[1], axArr[2]).normalize();
      _q0.setFromRotationMatrix(this.segMatrices[parentSegIdx]);
      _axis.applyQuaternion(_q0).normalize();
      this.fulcrumRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _axis);
      this.fulcrumRing.visible = true;
      this.fulcrumDot.visible = true;
    } else {
      this.fulcrumRing.visible = false;
      this.fulcrumDot.visible = false;
    }

    const pinEntries = [];
    if (this.focusedMuscle) {
      pinEntries.push({ slug: this.focusedMuscle, role: 'focused' });
    } else if (!this.options.showAllPins) {
      const primary = this.primaryPinMuscle(move);
      if (primary) pinEntries.push({ slug: primary, role: 'agonist' });
    } else {
      for (const s of (move.agonists || [])) {
        if (pinEntries.length >= this.pinPool.length) break;
        pinEntries.push({ slug: s, role: 'agonist' });
      }
      if (this.options.showStabilizers) {
        for (const s of (move.stabilizers || [])) {
          if (pinEntries.length >= this.pinPool.length) break;
          pinEntries.push({ slug: s, role: 'stabilizer' });
        }
      }
    }

    const basePinScale = Math.max(0.44, Math.min(1.0, ringScale * 0.92));
    const beadScale = Math.max(0.44, basePinScale);
    const speed = 0.55 + this.contraction * 0.85;
    const camQ = this.camera.quaternion;
    const mats = this._pinMats;

    for (let k = 0; k < this.pinPool.length; k++) {
      const slot = this.pinPool[k];
      const entry = pinEntries[k];
      const att = entry ? this._getAttachmentPair(entry.slug) : null;
      if (!att) {
        slot.oPin.visible = false;
        slot.iPin.visible = false;
        slot.oXray.visible = false;
        slot.iXray.visible = false;
        slot.oRing.visible = false;
        slot.iRing.visible = false;
        slot.line.visible = false;
        for (const b of slot.beads) b.visible = false;
        continue;
      }

      const isFoc = entry.role === 'focused';
      const isStab = entry.role === 'stabilizer';
      const pinScale = isFoc
        ? basePinScale * 1.30
        : (isStab ? basePinScale * 0.72 : basePinScale * 0.92);
      const pulse = 1.0 + (isFoc ? 0.12 : 0.07) * Math.sin(timeSec * 3.6 + k * 0.7);

      _v0.set(att.oPos[0], att.oPos[1], att.oPos[2]).applyMatrix4(this.segMatrices[att.oSegIdx]);
      _v1.set(att.iPos[0], att.iPos[1], att.iPos[2]).applyMatrix4(this.segMatrices[att.iSegIdx]);

      slot.oPin.position.copy(_v0);
      slot.iPin.position.copy(_v1);
      slot.oXray.position.copy(_v0);
      slot.iXray.position.copy(_v1);
      slot.oRing.position.copy(_v0);
      slot.iRing.position.copy(_v1);

      slot.oPin.scale.setScalar(pinScale);
      slot.iPin.scale.setScalar(pinScale * 1.05);
      slot.oXray.scale.setScalar(pinScale);
      slot.iXray.scale.setScalar(pinScale * 1.06);
      slot.oRing.scale.setScalar(pinScale);
      slot.iRing.scale.setScalar(pinScale * pulse);
      slot.oRing.quaternion.copy(camQ);
      slot.iRing.quaternion.copy(camQ);

      slot.oXray.material = isStab ? mats.oXrayStab : mats.oXrayAg;
      slot.iXray.material = isStab ? mats.iXrayStab : mats.iXrayAg;
      slot.oRing.material = isStab ? mats.oRingStab : mats.oRingAg;
      slot.iRing.material = isStab ? mats.iRingStab : mats.iRingAg;
      slot.line.material = isFoc ? mats.lineFoc : (isStab ? mats.lineStab : mats.lineAg);

      slot.oPin.visible = true;
      slot.iPin.visible = true;
      slot.oXray.visible = true;
      slot.iXray.visible = true;
      slot.oRing.visible = true;
      slot.iRing.visible = true;

      const pa = slot.lineGeo.getAttribute('position');
      pa.setXYZ(0, _v0.x, _v0.y, _v0.z);
      pa.setXYZ(1, _v1.x, _v1.y, _v1.z);
      pa.needsUpdate = true;
      slot.line.visible = this.options.showForceLines;

      const showBeads = this.options.showForceLines && !this.reduced.matches && (!isStab || isFoc);
      for (let bi = 0; bi < slot.beads.length; bi++) {
        if (!showBeads) {
          slot.beads[bi].visible = false;
          continue;
        }
        const t = ((timeSec * speed + bi / slot.beads.length + k * 0.13) % 1);
        slot.beads[bi].position.lerpVectors(_v1, _v0, t);
        slot.beads[bi].scale.setScalar(isFoc ? beadScale * 1.2 : beadScale);
        slot.beads[bi].visible = true;
      }

      this._activePinWorld.push({
        slug: entry.slug,
        role: entry.role,
        ox: _v0.x, oy: _v0.y, oz: _v0.z,
        ix: _v1.x, iy: _v1.y, iz: _v1.z,
        oLabel: att.oLabel,
        iLabel: att.iLabel,
      });
    }
  }

  _measureCallout(slot, item, width) {
    const key = `${item.slug}|${item.kind}|${item.label}|${item.role}`;
    if (slot.lastKey !== key) {
      slot.lastKey = key;
      slot.el.dataset.slug = item.slug;
      slot.el.className = `callout-pill ${item.kind === 'I' ? 'is-insertion' : 'is-origin'}${item.role === 'focused' ? ' is-focused' : (item.role === 'stabilizer' ? ' is-stabilizer' : '')}`;
      slot.tag.textContent = item.kind;
      slot.txt.textContent = item.label;
      slot.el.setAttribute('aria-label', (item.kind === 'O' ? 'Origin of ' : 'Insertion of ') +
        item.slug.replace(/-/g, ' ') + ', ' + item.label);
      slot.el.title = (item.kind === 'O' ? 'Origin · ' : 'Insertion · ') + item.label;
      if (slot.line) {
        slot.line.setAttribute('class', `callout-leader ${item.kind === 'I' ? 'is-insertion' : 'is-origin'}`);
      }
    }
    slot.el.hidden = false;
    if (slot.el.style.width !== width + 'px') slot.el.style.width = width + 'px';
    return slot.el.getBoundingClientRect().height;
  }

  _updateProjectedCallouts() {
    if (!this._calloutLayer || this._calloutPool.length === 0) return;
    if (!this.activeMove || !this.options.showVectors || this.options.isolatedHighlight || this._activePinWorld.length === 0) {
      this._hideAllCallouts();
      return;
    }

    const w = this.container.clientWidth || 720;
    const h = this.container.clientHeight || 480;
    const topSafe = 8;
    const isFocused = Boolean(this.focusedMuscle);
    const candidates = [];

    for (let i = 0; i < this._activePinWorld.length; i++) {
      const p = this._activePinWorld[i];
      const basePrio = p.role === 'focused' ? 100 : (p.role === 'agonist' ? 80 : 60);
      // Insertion always prioritized above origin so bony insertions are unmistakable
      candidates.push({
        slug: p.slug,
        kind: 'I',
        label: p.iLabel,
        role: p.role,
        wx: p.ix, wy: p.iy, wz: p.iz,
        prio: basePrio,
      });
      candidates.push({
        slug: p.slug,
        kind: 'O',
        label: p.oLabel,
        role: p.role,
        wx: p.ox, wy: p.oy, wz: p.oz,
        prio: isFocused ? 95 : basePrio - 35,
      });
    }

    // Project to viewport coordinates and filter visible front-of-camera pins
    const projected = [];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      _v2.set(c.wx, c.wy, c.wz).project(this.camera);
      if (_v2.z < -1.0 || _v2.z > 1.0) continue;
      const sx = (_v2.x * 0.5 + 0.5) * w;
      const sy = (-_v2.y * 0.5 + 0.5) * h;
      if (sx < 14 || sx > w - 14 || sy < (isFocused ? 14 : topSafe) || sy > h - 18) continue;
      c.sx = sx;
      c.sy = sy;
      projected.push(c);
    }

    projected.sort((a, b) => b.prio - a.prio);

    // Deduplicate identical landmark labels near the same bone & avoid overlap
    const placed = [];
    const maxLabels = isFocused ? 2 : w < 510 ? 3 : 6;
    for (let i = 0; i < projected.length && placed.length < maxLabels; i++) {
      const c = projected[i];
      let dup = false;
      for (let j = 0; j < placed.length; j++) {
        const q = placed[j];
        if (q.kind === c.kind && q.label === c.label && Math.hypot(q.sx - c.sx, q.sy - c.sy) < 90) {
          dup = true;
          break;
        }
      }
      if (dup) continue;

      const maxW = Math.floor(w / 2) - 23;
      const estW = Math.min(maxW, 224, 42 + c.label.length * 6.3);
      // Use the real button. Long anatomical words, font metrics and the
      // bolder focused state can change wrapping by a full line.
      const height = this._measureCallout(this._calloutPool[placed.length], c, estW);
      // Put names in the margin with a leader back to each 3D point. Choose
      // the less obstructed side, then look for space above and below.
      const preferLeft = c.sx > w / 2;
      let chosen = null;
      for (const flipLeft of [preferLeft, !preferLeft]) {
        const baseX = flipLeft ? 10 : w - estW - 10;
        if (flipLeft ? c.sx < baseX + estW + 12 : c.sx > baseX - 12) continue;
        const ideal = c.sy - height / 2;
        const offsets = [0, -32, 32, -50, 50, -64, 64, -96, 96];
        for (const q of placed) offsets.push(q.by - height - 9 - ideal, q.by + q.bh + 9 - ideal);
        for (const offset of offsets.sort((a, b) => Math.abs(a) - Math.abs(b))) {
          const py = Math.round(Math.max(topSafe, Math.min(h - height - 6, ideal + offset)));
          const clashes = placed.some(q => baseX < q.bx + q.bw + 7 && baseX + estW + 7 > q.bx &&
            py < q.by + q.bh + 7 && py + height + 7 > q.by);
          if (clashes) continue;
          if (projected.length === 2 && projected.some(p => p.sx >= baseX - 7 && p.sx <= baseX + estW + 7 &&
            p.sy >= py - 7 && p.sy <= py + height + 7)) continue;
          chosen = { ...c, bx: baseX, by: py, bw: estW, bh: height, flipLeft };
          break;
        }
        if (chosen) break;
      }
      if (chosen) placed.push(chosen);
    }

    for (let i = 0; i < this._calloutPool.length; i++) {
      const slot = this._calloutPool[i];
      const item = placed[i];
      if (!item) {
        slot.el.hidden = true;
        if (slot.line) slot.line.style.display = 'none';
        continue;
      }
      slot.el.style.transform = `translate3d(${Math.round(item.bx)}px, ${Math.round(item.by)}px, 0)`;
      if (slot.line) {
        const anchorX = item.flipLeft ? item.bx + item.bw : item.bx;
        const anchorY = item.by + item.bh / 2;
        slot.line.style.display = '';
        slot.line.setAttribute('x1', item.sx.toFixed(1));
        slot.line.setAttribute('y1', item.sy.toFixed(1));
        slot.line.setAttribute('x2', anchorX.toFixed(1));
        slot.line.setAttribute('y2', anchorY.toFixed(1));
      }
    }
  }

  flyTo(targetCamPos, targetLookAt, animate = true) {
    if (!animate || this.reduced.matches) {
      this._camTween = null;
      this.camera.position.copy(targetCamPos);
      this.controls.target.copy(targetLookAt);
      this.controls.update();
      return;
    }
    this._camTween = {
      startPos: this.camera.position.clone(),
      endPos: targetCamPos.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: targetLookAt.clone(),
      t: 0,
      dur: 0.65,
    };
  }

  resetCamera() {
    this.autoFrame = true;
    if (this._motionEnvelope) this._fitMotion(true);
  }

  renderFrame(dt, timeSec) {
    if (this._camTween) {
      this._camTween.t = Math.min(1, this._camTween.t + dt / this._camTween.dur);
      const e = 1 - Math.pow(1 - this._camTween.t, 3);
      this.camera.position.lerpVectors(this._camTween.startPos, this._camTween.endPos, e);
      this.controls.target.lerpVectors(this._camTween.startTarget, this._camTween.endTarget, e);
      if (this._camTween.t >= 1) this._camTween = null;
    }
    this.controls.update();
    this.camera.updateMatrixWorld();
    if (this.activeMove && this.options.showVectors && !this.options.isolatedHighlight) {
      this._updateAttachmentPins(this.reduced.matches ? 0 : timeSec);
      this._updateProjectedCallouts();
    }
    this.renderer.render(this.scene, this.camera);
  }

  // Copy synchronously, before WebGL clears the drawing buffer. Project pins
  // through the same camera and the very same fit transform as the snapshot.
  drawMovementFrame(ctx, x, y, w, h, slug) {
    this.renderer.render(this.scene, this.camera);
    const canvas = this.renderer.domElement;
    const scale = Math.min(w / canvas.width, h / canvas.height);
    const dw = canvas.width * scale, dh = canvas.height * scale;
    const left = x + (w - dw) / 2, top = y + (h - dh) / 2;
    ctx.drawImage(canvas, left, top, dw, dh);

    const pin = this._activePinWorld.find(p => p.slug === slug);
    if (!pin || !this.options.showVectors) return [];
    const project = (a, b, c) => {
      const p = new THREE.Vector3(a, b, c).project(this.camera);
      if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) > 1) return null;
      return [left + (1 + p.x) * dw / 2, top + (1 - p.y) * dh / 2];
    };
    return [project(pin.ox, pin.oy, pin.oz), project(pin.ix, pin.iy, pin.iz)];
  }

  _bindPointer() {
    const dom = this.renderer.domElement;
    const hitAt = (ev) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const [visHit] = this.raycaster.intersectObjects(this.pickables.filter(m => m.visible && m.material.opacity > 0.1), false);
      return visHit ? { ...visHit.object.userData, x: ev.clientX - rect.left, y: ev.clientY - rect.top } : null;
    };

    dom.addEventListener('pointerdown', (ev) => {
      this._downXY = { x: ev.clientX, y: ev.clientY };
    });
    dom.addEventListener('pointermove', (ev) => {
      if (ev.buttons) return;
      this.onHover(hitAt(ev));
    });
    dom.addEventListener('pointerleave', () => this.onHover(null));
    dom.addEventListener('pointerup', (ev) => {
      const dist = Math.hypot(ev.clientX - this._downXY.x, ev.clientY - this._downXY.y);
      if (dist > 6) return;
      const hit = hitAt(ev);
      if (hit) this.onSelect(hit);
    });
  }
}
