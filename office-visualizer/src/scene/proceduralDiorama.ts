import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { AgentRoleId } from '../types/office';
import type { CampusPropKind } from './campusLayout';

export interface AvatarBuildConfig {
  roleId: AgentRoleId;
  accentHex: string;
  hairColor: string;
  skinColor: string;
  hairStyle: number;
  hasHeadphones?: boolean;
  hasGlasses?: boolean;
  hasTie?: boolean;
}

export interface BuiltAvatarRig {
  avatarGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
}

export interface BuiltStationDesk {
  deskRoot: THREE.Group;
  screenMaterials: THREE.MeshStandardMaterial[];
  lampShadeMaterial: THREE.MeshStandardMaterial;
  ringMesh: THREE.Mesh;
  ringMaterial: THREE.MeshBasicMaterial;
}

type CanvasPainter = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
type Vec3 = [number, number, number];

const MONITOR_PALETTES: ReadonlyArray<[string, string, string]> = [
  ['#0f172a', '#14b8a6', '#f59e0b'], ['#0f172a', '#3b82f6', '#93c5fd'],
  ['#1e1b4b', '#a855f7', '#38bdf8'], ['#0b1120', '#38bdf8', '#22c55e'],
  ['#064e3b', '#34d399', '#fbbf24'], ['#2e1065', '#f472b6', '#a78bfa'],
  ['#022c22', '#10b981', '#fde047'], ['#082f49', '#0ea5e9', '#f97316'],
];
const TERRAZZO_CHIPS = ['#c4b5fd', '#fbcfe8', '#a5f3fc', '#cbd5e1', '#ddd6fe'];
const BOARD_SWATCHES = ['#7c3aed', '#ec4899', '#38bdf8', '#f59e0b'];

function isHeadlessCanvas(): boolean {
  return (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) || typeof document === 'undefined';
}

function configureTex<T extends THREE.Texture>(tex: T, rx: number, ry: number): T {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFallbackDataTexture(hex: string, rx = 1, ry = 1): THREE.DataTexture {
  const clean = hex.replace('#', '');
  const num = Number.parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  const [r, g, b] = Number.isNaN(num) ? [200, 210, 224] : [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  const data = new Uint8Array(64);
  for (let i = 0; i < 16; i += 1) {
    const o = i * 4;
    const d = i % 2 === 0 ? 6 : -6;
    data[o] = Math.max(0, Math.min(255, r + d));
    data[o + 1] = Math.max(0, Math.min(255, g + d));
    data[o + 2] = Math.max(0, Math.min(255, b + d));
    data[o + 3] = 255;
  }
  return configureTex(new THREE.DataTexture(data, 4, 4, THREE.RGBAFormat), rx, ry);
}

const fillRect = (ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

function makeTex(w: number, h: number, hex: string, rx: number, ry: number, painter: CanvasPainter): THREE.Texture {
  if (isHeadlessCanvas()) return createFallbackDataTexture(hex, rx, ry);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return createFallbackDataTexture(hex, rx, ry);
  painter(ctx, w, h);
  return configureTex(new THREE.CanvasTexture(canvas), rx, ry);
}

const PAINTERS: Record<string, CanvasPainter> = {
  wood(ctx, w, h) {
    fillRect(ctx, '#e5cfa8', 0, 0, w, h);
    const rowH = h / 8;
    for (let r = 0; r < 8; r += 1) {
      fillRect(ctx, r % 2 === 0 ? '#dfc59a' : '#e8d4b2', 0, r * rowH, w, rowH - 2);
      fillRect(ctx, '#c5a574', 0, (r + 1) * rowH - 2, w, 2);
      ctx.fillRect((w / 2 + (r % 2) * (w / 4)) % w, r * rowH, 2, rowH);
    }
  },
  terrazzo(ctx, w, h) {
    fillRect(ctx, '#f3effa', 0, 0, w, h);
    for (let i = 0; i < 64; i += 1) {
      ctx.fillStyle = TERRAZZO_CHIPS[i % TERRAZZO_CHIPS.length];
      ctx.beginPath();
      ctx.arc(((i * 37) % (w - 16)) + 8, ((i * 53) % (h - 16)) + 8, 2 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }
  },
  carpet(ctx, w, h) {
    fillRect(ctx, '#e3f4ec', 0, 0, w, h);
    ctx.strokeStyle = '#c6e5d6';
    ctx.lineWidth = 2;
    for (let i = 0; i <= w; i += w / 4) {
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i, h);
      ctx.moveTo(0, i); ctx.lineTo(w, i);
      ctx.stroke();
    }
  },
  techOps(ctx, w, h) {
    fillRect(ctx, '#dbeafe', 0, 0, w, h);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 2;
    const step = w / 4;
    for (let gx = 0; gx < 4; gx += 1) {
      for (let gy = 0; gy < 4; gy += 1) {
        ctx.strokeRect(gx * step + 1, gy * step + 1, step - 2, step - 2);
        fillRect(ctx, '#60a5fa', gx * step + 6, gy * step + 6, 3, 3);
      }
    }
  },
  monitor(ctx, w, h) {
    const cw = w / 4;
    const ch = h / 2;
    MONITOR_PALETTES.forEach(([bg, c1, c2], i) => {
      const x0 = (i % 4) * cw;
      const y0 = Math.floor(i / 4) * ch;
      fillRect(ctx, bg, x0, y0, cw, ch);
      fillRect(ctx, 'rgba(255,255,255,0.08)', x0 + 6, y0 + 6, cw - 12, 12);
      for (let k = 0; k < 5; k += 1) fillRect(ctx, k % 2 === 0 ? c1 : c2, x0 + 10, y0 + 26 + k * 17, 28 + ((i * 19 + k * 23) % (cw - 50)), 8);
    });
  },
  hq(ctx, w, h) {
    fillRect(ctx, '#0f172a', 0, 0, w, h);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CÔNG TY AI • ARCHITECTURAL HQ', w / 2, h / 2);
  },
  boards(ctx, w, h) {
    const half = w / 2;
    fillRect(ctx, '#faf5ff', 0, 0, half, h);
    BOARD_SWATCHES.forEach((hex, idx) => fillRect(ctx, hex, 20 + idx * 54, 24, 42, 42));
    fillRect(ctx, '#ddd6fe', 20, 86, half - 40, 130);
    fillRect(ctx, '#ecfdf5', half, 0, half, h);
    [110, 85, 62, 44].forEach((bw, idx) => fillRect(ctx, idx % 2 === 0 ? '#059669' : '#0284c7', half + (half - bw * 1.6) / 2, 26 + idx * 48, bw * 1.6, 30));
  },
};

function createUvPlaneGeo(w: number, h: number, u0: number, v0: number, u1: number, v1: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  uv.needsUpdate = true;
  return geo;
}

export function createProceduralDioramaPool() {
  const textures = {
    woodFloorTex: makeTex(256, 256, '#e5cfa8', 3, 2, PAINTERS.wood),
    terrazzoFloorTex: makeTex(256, 256, '#f3effa', 3, 3, PAINTERS.terrazzo),
    carpetGridTex: makeTex(256, 256, '#e3f4ec', 3, 2, PAINTERS.carpet),
    techOpsFloorTex: makeTex(256, 256, '#dbeafe', 3, 2, PAINTERS.techOps),
    monitorAtlasTex: makeTex(512, 256, '#0f172a', 1, 1, PAINTERS.monitor),
    hqSignTex: makeTex(512, 128, '#0f172a', 1, 1, PAINTERS.hq),
    boardsAtlasTex: makeTex(512, 256, '#f8fafc', 1, 1, PAINTERS.boards),
  };

  const hairGeos: THREE.BufferGeometry[] = [
    new THREE.SphereGeometry(0.242, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
    new RoundedBoxGeometry(0.49, 0.2, 0.48, 2, 0.08),
    new THREE.ConeGeometry(0.22, 0.22, 7),
    new THREE.SphereGeometry(0.115, 14, 12),
    new THREE.SphereGeometry(0.25, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    new THREE.CylinderGeometry(0.25, 0.21, 0.085, 16),
  ];

  const geos = {
    rugGeo: new THREE.CylinderGeometry(1.42, 1.45, 0.03, 32),
    ringGeo: new THREE.RingGeometry(1.22, 1.38, 36),
    subRingGeo: new THREE.RingGeometry(0.42, 0.52, 24),
    deskTopGeo: new RoundedBoxGeometry(2.15, 0.09, 0.96, 3, 0.035),
    compactDeskTopGeo: new RoundedBoxGeometry(1.82, 0.085, 0.86, 3, 0.03),
    deskLegGeo: new THREE.CylinderGeometry(0.04, 0.04, 0.72, 12),
    monitorStandGeo: new THREE.CylinderGeometry(0.035, 0.05, 0.2, 12),
    monitorBezelGeo: new RoundedBoxGeometry(0.7, 0.44, 0.05, 2, 0.02),
    monitorLedGeo: new RoundedBoxGeometry(0.42, 0.06, 0.02, 2, 0.01),
    keyboardGeo: new RoundedBoxGeometry(0.46, 0.02, 0.16, 2, 0.008),
    lampBaseGeo: new THREE.CylinderGeometry(0.09, 0.11, 0.04, 16),
    lampStemGeo: new THREE.CylinderGeometry(0.02, 0.02, 0.26, 10),
    lampOrbGeo: new THREE.SphereGeometry(0.11, 16, 14),
    mugGeo: new THREE.CylinderGeometry(0.055, 0.05, 0.11, 14),
    chairSeatGeo: new RoundedBoxGeometry(0.56, 0.085, 0.52, 3, 0.04),
    chairBackGeo: new RoundedBoxGeometry(0.52, 0.54, 0.085, 3, 0.04),
    chairStemGeo: new THREE.CylinderGeometry(0.045, 0.045, 0.4, 12),
    chairArmGeo: new RoundedBoxGeometry(0.06, 0.04, 0.34, 2, 0.015),
    chairBaseBarGeo: new RoundedBoxGeometry(0.54, 0.035, 0.055, 2, 0.012),
    avatarTorsoGeo: new THREE.CapsuleGeometry(0.185, 0.28, 10, 18),
    avatarCollarGeo: new THREE.CylinderGeometry(0.088, 0.125, 0.055, 16),
    avatarNeckGeo: new THREE.CylinderGeometry(0.065, 0.075, 0.1, 14),
    avatarHeadGeo: new THREE.SphereGeometry(0.23, 24, 18),
    avatarEyeGeo: new THREE.SphereGeometry(0.026, 12, 12),
    avatarBlushGeo: new THREE.SphereGeometry(0.032, 10, 10),
    avatarArmGeo: new THREE.CapsuleGeometry(0.058, 0.21, 8, 12),
    avatarLegGeo: new THREE.CapsuleGeometry(0.055, 0.14, 8, 12),
    avatarShoeGeo: new RoundedBoxGeometry(0.12, 0.075, 0.21, 2, 0.025),
    glassLensGeo: new THREE.TorusGeometry(0.05, 0.008, 8, 18),
    tieGeo: new THREE.CapsuleGeometry(0.032, 0.16, 6, 10),
    headphoneBandGeo: new THREE.TorusGeometry(0.245, 0.022, 10, 24, Math.PI),
    headphoneCupGeo: new THREE.CylinderGeometry(0.07, 0.07, 0.05, 16),
    rackBodyGeo: new RoundedBoxGeometry(0.82, 2.08, 0.72, 2, 0.04),
    rackGlassGeo: new THREE.PlaneGeometry(0.68, 1.84),
    rackLedGeo: new THREE.BoxGeometry(0.06, 0.024, 0.02),
    tripodLegGeo: new THREE.CylinderGeometry(0.018, 0.018, 1.05, 8),
    tripodPoleGeo: new THREE.CylinderGeometry(0.022, 0.026, 1.35, 10),
    softboxHoodGeo: new RoundedBoxGeometry(0.54, 0.42, 0.26, 2, 0.03),
    softboxFaceGeo: new THREE.PlaneGeometry(0.48, 0.36),
    easelLegGeo: new THREE.CylinderGeometry(0.024, 0.024, 1.45, 8),
    easelBoardGeo: new RoundedBoxGeometry(0.76, 0.58, 0.04, 2, 0.015),
    podiumBodyGeo: new RoundedBoxGeometry(0.68, 1.06, 0.52, 2, 0.04),
    podiumMicGeo: new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8),
    propBookGeo: new RoundedBoxGeometry(0.24, 0.07, 0.18, 2, 0.012),
    propTabletGeo: new RoundedBoxGeometry(0.32, 0.02, 0.22, 2, 0.008),
    hairGeos,
  };

  const stdMat = (color: string, roughness: number, extra?: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });

  const mats = {
    rugMat: stdMat('#ffffff', 0.92), deskLightMat: stdMat('#f8fafc', 0.55), deskWoodMat: stdMat('#c2834d', 0.58),
    deskLegMat: stdMat('#64748b', 0.45, { metalness: 0.35 }), bezelMat: stdMat('#1e293b', 0.38),
    chairMat: stdMat('#334155', 0.65), pantsMat: stdMat('#334155', 0.72), shoeMat: stdMat('#0f172a', 0.5),
    collarMat: stdMat('#ffffff', 0.55), eyeMat: stdMat('#0f172a', 0.2), blushMat: stdMat('#fb7185', 0.8),
    glassFrameMat: stdMat('#334155', 0.3, { metalness: 0.5 }), tieMat: stdMat('#f59e0b', 0.45),
    headphoneBandMat: stdMat('#0ea5e9', 0.4), headphoneCupMat: stdMat('#1e293b', 0.4),
    rackMat: stdMat('#0f172a', 0.4, { metalness: 0.45 }),
    rackGlassMat: stdMat('#38bdf8', 0.15, { transparent: true, opacity: 0.18 }),
    rackLedMat: stdMat('#38bdf8', 0.5, { emissive: new THREE.Color('#22c55e'), emissiveIntensity: 0.9 }),
    softboxMat: stdMat('#f8fafc', 0.5, { emissive: new THREE.Color('#fef3c7'), emissiveIntensity: 0.7 }),
    easelWoodMat: stdMat('#b45309', 0.72), podiumMat: stdMat('#334155', 0.52),
    boardTexMat: new THREE.MeshStandardMaterial({ map: textures.boardsAtlasTex, roughness: 0.4 }),
  };

  const screenGeoCache = new Map<number, THREE.PlaneGeometry>();
  const colorMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const extraGeos = new Set<THREE.BufferGeometry>();
  const extraMats = new Set<THREE.Material>();
  const ownedTex = new Set<THREE.Texture>(Object.values(textures));
  const ownedGeos = new Set<THREE.BufferGeometry>([...Object.values(geos).flatMap((g) => (Array.isArray(g) ? g : [g])), ...hairGeos]);
  const ownedMats = new Set<THREE.Material>(Object.values(mats));
  let disposed = false;

  const trackMat = <T extends THREE.Material>(m: T): T => (extraMats.add(m), m);
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => (extraGeos.add(g), g);
  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: Vec3,
    opts?: { rot?: Vec3; scale?: Vec3; cast?: boolean; receive?: boolean }
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    if (opts?.rot) mesh.rotation.set(...opts.rot);
    if (opts?.scale) mesh.scale.set(...opts.scale);
    if (opts?.cast) mesh.castShadow = true;
    if (opts?.receive) mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const getCachedColorMat = (prefix: 'skin' | 'hair', hex: string, roughness: number): THREE.MeshStandardMaterial => {
    const key = `${prefix}:${hex.trim().toLowerCase()}`;
    return colorMatCache.get(key) ?? (colorMatCache.set(key, trackMat(stdMat(hex, roughness))).get(key) as THREE.MeshStandardMaterial);
  };

  const makeScreenMat = (emissiveHex: string, emissiveIntensity: number, roughness: number): THREE.MeshStandardMaterial =>
    trackMat(new THREE.MeshStandardMaterial({ map: textures.monitorAtlasTex, color: '#ffffff', emissive: new THREE.Color(emissiveHex), emissiveIntensity, roughness }));

  const getAtlasScreenGeo = (cellIndex: number): THREE.PlaneGeometry => {
    const idx = ((cellIndex % 8) + 8) % 8;
    const cached = screenGeoCache.get(idx);
    if (cached) return cached;
    const col = idx % 4;
    const vMax = 1 - Math.floor(idx / 4) * 0.5;
    const geo = createUvPlaneGeo(0.62, 0.36, col * 0.25, vMax - 0.5, (col + 1) * 0.25, vMax);
    screenGeoCache.set(idx, geo);
    ownedGeos.add(geo);
    return geo;
  };

  const buildErgonomicChair = (): THREE.Group => {
    const chair = new THREE.Group();
    addMesh(chair, geos.chairSeatGeo, mats.chairMat, [0, 0.47, 0], { cast: true });
    addMesh(chair, geos.chairBackGeo, mats.chairMat, [0, 0.77, -0.25], { cast: true });
    for (const ax of [-0.29, 0.29]) addMesh(chair, geos.chairArmGeo, mats.deskLegMat, [ax, 0.62, 0.02]);
    addMesh(chair, geos.chairStemGeo, mats.deskLegMat, [0, 0.24, 0]);
    for (const ry of [0, Math.PI / 2]) addMesh(chair, geos.chairBaseBarGeo, mats.deskLegMat, [0, 0.04, 0], { rot: [0, ry, 0] });
    return chair;
  };

  const buildStationDesk = (
    propKind: CampusPropKind | 'core_ceo' | 'core_dev' | 'core_std',
    accentHex: string,
    cellIndex: number,
    dualMonitor = false
  ): BuiltStationDesk => {
    const deskRoot = new THREE.Group();
    const screenMaterials: THREE.MeshStandardMaterial[] = [];
    addMesh(deskRoot, geos.rugGeo, mats.rugMat, [0, 0.045, -0.05], { receive: true });
    const ringMaterial = trackMat(new THREE.MeshBasicMaterial({ color: '#94a3b8', side: THREE.DoubleSide, transparent: true, opacity: 0.78 }));
    const lampShadeMaterial = trackMat(stdMat('#f8fafc', 0.35, { emissive: new THREE.Color('#94a3b8'), emissiveIntensity: 0.35 }));
    const ringMesh = addMesh(deskRoot, geos.ringGeo, ringMaterial, [0, 0.068, -0.05], { rot: [-Math.PI / 2, 0, 0] });

    if (propKind === 'podium') {
      addMesh(deskRoot, geos.podiumBodyGeo, mats.podiumMat, [0, 0.53, 0.16], { cast: true });
      addMesh(deskRoot, geos.podiumMicGeo, mats.bezelMat, [0, 1.15, 0.12], { rot: [0.25, 0, 0] });
      const tabletMat = makeScreenMat('#d97706', 0.3, 0.25);
      screenMaterials.push(tabletMat);
      addMesh(deskRoot, getAtlasScreenGeo(cellIndex), tabletMat, [0, 1.09, 0.2], { rot: [-Math.PI / 3, 0, 0], scale: [0.7, 0.7, 1] });
      return { deskRoot, screenMaterials, lampShadeMaterial, ringMesh, ringMaterial };
    }

    const isCore = propKind === 'core_ceo' || propKind === 'core_dev' || propKind === 'core_std';
    addMesh(deskRoot, isCore ? geos.deskTopGeo : geos.compactDeskTopGeo, propKind === 'core_ceo' ? mats.deskWoodMat : mats.deskLightMat, [0, 0.76, 0.26], { cast: true, receive: true });
    const legX = isCore ? 0.9 : 0.75;
    for (const lx of [-legX, legX]) {
      for (const lz of [-0.1, 0.58]) addMesh(deskRoot, geos.deskLegGeo, mats.deskLegMat, [lx, 0.36, lz], { cast: true });
    }

    const screenGeo = getAtlasScreenGeo(cellIndex);
    for (const cfg of dualMonitor ? [{ x: -0.54, ry: -0.32 }, { x: 0.54, ry: 0.32 }] : [{ x: 0.42, ry: 0.26 }]) {
      const mGrp = new THREE.Group();
      mGrp.position.set(cfg.x, 0.8, 0.42);
      mGrp.rotation.y = cfg.ry;
      addMesh(mGrp, geos.monitorStandGeo, mats.deskLegMat, [0, 0.1, 0]);
      addMesh(mGrp, geos.monitorBezelGeo, mats.bezelMat, [0, 0.34, 0], { cast: true });
      const screenMat = makeScreenMat('#94a3b8', 0.28, 0.22);
      screenMaterials.push(screenMat);
      addMesh(mGrp, screenGeo, screenMat, [0, 0.34, 0.028]);
      addMesh(mGrp, geos.monitorLedGeo, screenMat, [0, 0.34, -0.028]);
      deskRoot.add(mGrp);
    }

    addMesh(deskRoot, geos.keyboardGeo, mats.bezelMat, [0, 0.815, 0.14]);
    addMesh(deskRoot, geos.lampBaseGeo, mats.deskLegMat, [-0.66, 0.82, 0.38]);
    addMesh(deskRoot, geos.lampStemGeo, mats.deskLegMat, [-0.66, 0.95, 0.38]);
    addMesh(deskRoot, geos.lampOrbGeo, lampShadeMaterial, [-0.66, 1.09, 0.38]);
    const mugMat = trackMat(stdMat(accentHex, 0.4));
    addMesh(deskRoot, geos.mugGeo, mugMat, [-0.34, 0.86, 0.16]);

    if (propKind === 'design_desk' || propKind === 'director_desk') addMesh(deskRoot, geos.propTabletGeo, mats.bezelMat, [-0.1, 0.82, 0.32]);
    else if (propKind === 'docs_desk' || propKind === 'writer_desk' || propKind === 'research_desk') addMesh(deskRoot, geos.propBookGeo, mugMat, [-0.46, 0.84, 0.38]);

    const chair = buildErgonomicChair();
    chair.position.set(0, 0, -0.48);
    deskRoot.add(chair);
    return { deskRoot, screenMaterials, lampShadeMaterial, ringMesh, ringMaterial };
  };

  const buildAvatarMeshes = (cfg: AvatarBuildConfig): BuiltAvatarRig => {
    const avatarGroup = new THREE.Group();
    const outfitMat = trackMat(stdMat(cfg.accentHex, 0.58));
    const skinMat = getCachedColorMat('skin', cfg.skinColor, 0.65);
    const hairMat = getCachedColorMat('hair', cfg.hairColor, 0.72);

    addMesh(avatarGroup, geos.avatarTorsoGeo, outfitMat, [0, 0.34, 0], { cast: true });
    addMesh(avatarGroup, geos.avatarCollarGeo, mats.collarMat, [0, 0.525, 0]);
    addMesh(avatarGroup, geos.avatarNeckGeo, skinMat, [0, 0.57, 0]);
    if (cfg.hasTie) addMesh(avatarGroup, geos.tieGeo, mats.tieMat, [0, 0.36, 0.18]);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.79, 0.01);
    addMesh(headGroup, geos.avatarHeadGeo, skinMat, [0, 0, 0], { cast: true });

    const styleIdx = ((cfg.hairStyle % hairGeos.length) + hairGeos.length) % hairGeos.length;
    if (styleIdx === 3) {
      addMesh(headGroup, hairGeos[0], hairMat, [0, 0.02, -0.02], { rot: [-0.25, 0, 0] });
      addMesh(headGroup, hairGeos[3], hairMat, [0, 0.25, -0.06]);
    } else if (styleIdx === 2) addMesh(headGroup, hairGeos[2], hairMat, [0, 0.22, -0.02]);
    else if (styleIdx === 5) addMesh(headGroup, hairGeos[5], hairMat, [0.02, 0.2, -0.01], { rot: [0, 0, -0.18] });
    else addMesh(headGroup, hairGeos[styleIdx], hairMat, [0, 0.03, -0.02], { rot: [-0.25, 0, 0] });

    for (const ex of [-0.078, 0.078]) {
      addMesh(headGroup, geos.avatarEyeGeo, mats.eyeMat, [ex, 0.01, 0.215]);
      addMesh(headGroup, geos.avatarBlushGeo, mats.blushMat, [ex * 1.45, -0.045, 0.205], { scale: [1.2, 0.7, 0.4] });
    }
    if (cfg.hasHeadphones) {
      addMesh(headGroup, geos.headphoneBandGeo, mats.headphoneBandMat, [0, 0.03, 0]);
      for (const sx of [-0.245, 0.245]) addMesh(headGroup, geos.headphoneCupGeo, mats.headphoneCupMat, [sx, 0, 0], { rot: [0, 0, Math.PI / 2] });
    }
    if (cfg.hasGlasses) {
      for (const gx of [-0.078, 0.078]) addMesh(headGroup, geos.glassLensGeo, mats.glassFrameMat, [gx, 0.012, 0.228]);
    }
    avatarGroup.add(headGroup);

    const makeLimb = (pivotPos: Vec3, geo: THREE.BufferGeometry, mat: THREE.Material, pos: Vec3, rot?: Vec3, shoePos?: Vec3): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(...pivotPos);
      addMesh(pivot, geo, mat, pos, { rot, cast: true });
      if (shoePos) addMesh(pivot, geos.avatarShoeGeo, mats.shoeMat, shoePos);
      avatarGroup.add(pivot);
      return pivot;
    };

    return {
      avatarGroup, headGroup,
      leftArmPivot: makeLimb([-0.22, 0.46, 0.02], geos.avatarArmGeo, outfitMat, [0, -0.12, 0.08], [-Math.PI / 3.2, 0, 0]),
      rightArmPivot: makeLimb([0.22, 0.46, 0.02], geos.avatarArmGeo, outfitMat, [0, -0.12, 0.08], [-Math.PI / 3.2, 0, 0]),
      leftLegPivot: makeLimb([-0.09, 0.14, 0], geos.avatarLegGeo, mats.pantsMat, [0, -0.1, 0], undefined, [0, -0.22, 0.04]),
      rightLegPivot: makeLimb([0.09, 0.14, 0], geos.avatarLegGeo, mats.pantsMat, [0, -0.1, 0], undefined, [0, -0.22, 0.04]),
    };
  };

  const buildServerRack42U = (): THREE.Group => {
    const rack = new THREE.Group();
    addMesh(rack, geos.rackBodyGeo, mats.rackMat, [0, 1.04, 0], { cast: true });
    addMesh(rack, geos.rackGlassGeo, mats.rackGlassMat, [0, 1.04, 0.365]);
    const ledInst = new THREE.InstancedMesh(geos.rackLedGeo, mats.rackLedMat, 16);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 16; i += 1) {
      dummy.position.set(-0.18 + (i % 2) * 0.36, 0.34 + Math.floor(i / 2) * 0.2, 0.372);
      dummy.updateMatrix();
      ledInst.setMatrixAt(i, dummy.matrix);
    }
    ledInst.instanceMatrix.needsUpdate = true;
    rack.add(ledInst);
    return rack;
  };

  const buildSoftboxTripod = (): THREE.Group => {
    const grp = new THREE.Group();
    addMesh(grp, geos.tripodPoleGeo, mats.deskLegMat, [0, 1.02, 0]);
    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI * 2) / 3;
      addMesh(grp, geos.tripodLegGeo, mats.deskLegMat, [Math.cos(a) * 0.24, 0.42, Math.sin(a) * 0.24], { rot: [-Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4] });
    }
    addMesh(grp, geos.softboxHoodGeo, mats.bezelMat, [0, 1.72, 0.08], { rot: [0.22, 0, 0] });
    addMesh(grp, geos.softboxFaceGeo, mats.softboxMat, [0, 1.69, 0.215], { rot: [0.22, 0, 0] });
    return grp;
  };

  const buildEasel = (): THREE.Group => {
    const grp = new THREE.Group();
    for (const [lx, lz, rz, rx] of [[-0.24, 0.14, -0.14, -0.12], [0.24, 0.14, 0.14, -0.12], [0, -0.26, 0, 0.28]]) {
      addMesh(grp, geos.easelLegGeo, mats.easelWoodMat, [lx, 0.72, lz], { rot: [rx, 0, rz] });
    }
    addMesh(grp, geos.easelBoardGeo, mats.deskLightMat, [0, 1.05, 0.06], { rot: [-0.14, 0, 0] });
    addMesh(grp, trackGeo(createUvPlaneGeo(0.68, 0.48, 0, 0, 0.5, 1)), mats.boardTexMat, [0, 1.05, 0.085], { rot: [-0.14, 0, 0] });
    return grp;
  };

  const buildWallBoard = (variant: 'moodboard' | 'kpi', width = 2.6, height = 1.25): THREE.Group => {
    const grp = new THREE.Group();
    const [uMin, uMax] = variant === 'moodboard' ? [0, 0.5] : [0.5, 1];
    addMesh(grp, trackGeo(new RoundedBoxGeometry(width + 0.16, height + 0.16, 0.06, 2, 0.02)), mats.bezelMat, [0, 0, 0]);
    addMesh(grp, trackGeo(createUvPlaneGeo(width, height, uMin, 0, uMax, 1)), mats.boardTexMat, [0, 0, 0.035]);
    return grp;
  };

  const owns = (item: THREE.BufferGeometry | THREE.Material | THREE.Texture): boolean =>
    item instanceof THREE.Texture
      ? ownedTex.has(item)
      : item instanceof THREE.BufferGeometry
        ? ownedGeos.has(item) || extraGeos.has(item)
        : ownedMats.has(item) || extraMats.has(item);

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const set of [ownedTex, ownedGeos, extraGeos, ownedMats, extraMats]) {
      for (const item of set) item.dispose();
      set.clear();
    }
    screenGeoCache.clear();
    colorMatCache.clear();
  };

  return {
    textures, geos, mats, hairGeos, getAtlasScreenGeo, buildErgonomicChair, buildStationDesk,
    buildAvatarMeshes, buildServerRack42U, buildSoftboxTripod, buildEasel, buildWallBoard, owns, dispose,
  };
}

export type ProceduralDioramaPool = ReturnType<typeof createProceduralDioramaPool>;
