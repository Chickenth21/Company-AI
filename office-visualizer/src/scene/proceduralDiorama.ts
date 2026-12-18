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

function isHeadlessCanvas(): boolean {
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    return true;
  }
  return typeof document === 'undefined';
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = Number.parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  if (Number.isNaN(num)) return [200, 210, 224];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function createFallbackDataTexture(
  hex: string,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const [r, g, b] = hexToRgb(hex);
  const data = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i += 1) {
    const offset = i * 4;
    const delta = (i % 2 === 0 ? 6 : -6);
    data[offset] = Math.max(0, Math.min(255, r + delta));
    data[offset + 1] = Math.max(0, Math.min(255, g + delta));
    data[offset + 2] = Math.max(0, Math.min(255, b + delta));
    data[offset + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, 4, 4, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeProceduralCanvasTexture(
  width: number,
  height: number,
  fallbackHex: string,
  repeatX: number,
  repeatY: number,
  painter: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.Texture {
  if (isHeadlessCanvas()) {
    return createFallbackDataTexture(fallbackHex, repeatX, repeatY);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return createFallbackDataTexture(fallbackHex, repeatX, repeatY);
  }
  painter(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawWoodFloor(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#e5cfa8';
  ctx.fillRect(0, 0, w, h);
  const rows = 8;
  const rowH = h / rows;
  for (let r = 0; r < rows; r += 1) {
    ctx.fillStyle = r % 2 === 0 ? '#dfc59a' : '#e8d4b2';
    ctx.fillRect(0, r * rowH, w, rowH - 2);
    ctx.fillStyle = '#c5a574';
    ctx.fillRect(0, (r + 1) * rowH - 2, w, 2);
    const offset = (r % 2) * (w / 4);
    ctx.fillRect((w / 2 + offset) % w, r * rowH, 2, rowH);
  }
}

function drawTerrazzoFloor(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#f3effa';
  ctx.fillRect(0, 0, w, h);
  const chips = ['#c4b5fd', '#fbcfe8', '#a5f3fc', '#cbd5e1', '#ddd6fe'];
  for (let i = 0; i < 64; i += 1) {
    ctx.fillStyle = chips[i % chips.length];
    const cx = ((i * 37) % (w - 16)) + 8;
    const cy = ((i * 53) % (h - 16)) + 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 2 + (i % 4), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCarpetGrid(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#e3f4ec';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#c6e5d6';
  ctx.lineWidth = 2;
  const step = w / 4;
  for (let x = 0; x <= w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

function drawTechOpsFloor(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#dbeafe';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 2;
  const step = w / 4;
  for (let gx = 0; gx < 4; gx += 1) {
    for (let gy = 0; gy < 4; gy += 1) {
      ctx.strokeRect(gx * step + 1, gy * step + 1, step - 2, step - 2);
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(gx * step + 6, gy * step + 6, 3, 3);
    }
  }
}

function drawMonitorAtlas(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cellW = w / 4;
  const cellH = h / 2;
  const palettes = [
    ['#0f172a', '#14b8a6', '#f59e0b'], // 0: ceo
    ['#0f172a', '#3b82f6', '#93c5fd'], // 1: ba/pm
    ['#1e1b4b', '#a855f7', '#38bdf8'], // 2: architect
    ['#0b1120', '#38bdf8', '#22c55e'], // 3: dev/code
    ['#064e3b', '#34d399', '#fbbf24'], // 4: qa/critic
    ['#2e1065', '#f472b6', '#a78bfa'], // 5: creative
    ['#022c22', '#10b981', '#fde047'], // 6: business/kpi
    ['#082f49', '#0ea5e9', '#f97316'], // 7: ops/debug
  ];

  for (let i = 0; i < 8; i += 1) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x0 = col * cellW;
    const y0 = row * cellH;
    const [bg, c1, c2] = palettes[i];

    ctx.fillStyle = bg;
    ctx.fillRect(x0, y0, cellW, cellH);

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x0 + 6, y0 + 6, cellW - 12, 12);

    for (let k = 0; k < 5; k += 1) {
      ctx.fillStyle = k % 2 === 0 ? c1 : c2;
      const barW = 28 + ((i * 19 + k * 23) % (cellW - 50));
      ctx.fillRect(x0 + 10, y0 + 26 + k * 17, barW, 8);
    }
  }
}

function drawHqSign(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CÔNG TY AI • ARCHITECTURAL HQ', w / 2, h / 2);
}

function drawBoardsAtlas(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const half = w / 2;
  ctx.fillStyle = '#faf5ff';
  ctx.fillRect(0, 0, half, h);
  const swatches = ['#7c3aed', '#ec4899', '#38bdf8', '#f59e0b'];
  swatches.forEach((hex, idx) => {
    ctx.fillStyle = hex;
    ctx.fillRect(20 + idx * 54, 24, 42, 42);
  });
  ctx.fillStyle = '#ddd6fe';
  ctx.fillRect(20, 86, half - 40, 130);

  ctx.fillStyle = '#ecfdf5';
  ctx.fillRect(half, 0, half, h);
  [110, 85, 62, 44].forEach((bw, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#059669' : '#0284c7';
    ctx.fillRect(half + (half - bw * 1.6) / 2, 26 + idx * 48, bw * 1.6, 30);
  });
}

function createUvPlaneGeo(
  width: number,
  height: number,
  uMin: number,
  vMin: number,
  uMax: number,
  vMax: number
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, uMin + u * (uMax - uMin), vMin + v * (vMax - vMin));
  }
  uv.needsUpdate = true;
  return geo;
}

export function createProceduralDioramaPool() {
  const textures = {
    woodFloorTex: makeProceduralCanvasTexture(256, 256, '#e5cfa8', 3, 2, drawWoodFloor),
    terrazzoFloorTex: makeProceduralCanvasTexture(256, 256, '#f3effa', 3, 3, drawTerrazzoFloor),
    carpetGridTex: makeProceduralCanvasTexture(256, 256, '#e3f4ec', 3, 2, drawCarpetGrid),
    techOpsFloorTex: makeProceduralCanvasTexture(256, 256, '#dbeafe', 3, 2, drawTechOpsFloor),
    monitorAtlasTex: makeProceduralCanvasTexture(512, 256, '#0f172a', 1, 1, drawMonitorAtlas),
    hqSignTex: makeProceduralCanvasTexture(512, 128, '#0f172a', 1, 1, drawHqSign),
    boardsAtlasTex: makeProceduralCanvasTexture(512, 256, '#f8fafc', 1, 1, drawBoardsAtlas),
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

  const mats = {
    rugMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 }),
    deskLightMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 }),
    deskWoodMat: new THREE.MeshStandardMaterial({ color: '#c2834d', roughness: 0.58 }),
    deskLegMat: new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.35, roughness: 0.45 }),
    bezelMat: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38 }),
    chairMat: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 }),
    pantsMat: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.72 }),
    shoeMat: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 }),
    collarMat: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 }),
    eyeMat: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 }),
    blushMat: new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.8 }),
    glassFrameMat: new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.5, roughness: 0.3 }),
    tieMat: new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.45 }),
    headphoneBandMat: new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.4 }),
    headphoneCupMat: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 }),
    rackMat: new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.45, roughness: 0.4 }),
    rackGlassMat: new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.18, roughness: 0.15 }),
    rackLedMat: new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: new THREE.Color('#22c55e'), emissiveIntensity: 0.9 }),
    softboxMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: new THREE.Color('#fef3c7'), emissiveIntensity: 0.7 }),
    easelWoodMat: new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72 }),
    podiumMat: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.52 }),
    boardTexMat: new THREE.MeshStandardMaterial({ map: textures.boardsAtlasTex, roughness: 0.4 }),
  };

  const screenGeoCache = new Map<number, THREE.PlaneGeometry>();
  const skinMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const hairMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const extraGeometries = new Set<THREE.BufferGeometry>();
  const extraMaterials = new Set<THREE.Material>();
  const ownedTextures = new Set<THREE.Texture>(Object.values(textures));
  const ownedGeometries = new Set<THREE.BufferGeometry>([
    ...Object.values(geos).flatMap((g) => (Array.isArray(g) ? g : [g])),
    ...hairGeos,
  ]);
  const ownedMaterials = new Set<THREE.Material>(Object.values(mats));

  let disposed = false;

  const getAtlasScreenGeo = (cellIndex: number): THREE.PlaneGeometry => {
    const idx = ((cellIndex % 8) + 8) % 8;
    const cached = screenGeoCache.get(idx);
    if (cached) return cached;
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const uMin = col * 0.25;
    const uMax = (col + 1) * 0.25;
    const vMax = 1 - row * 0.5;
    const vMin = vMax - 0.5;
    const geo = createUvPlaneGeo(0.62, 0.36, uMin, vMin, uMax, vMax);
    screenGeoCache.set(idx, geo);
    ownedGeometries.add(geo);
    return geo;
  };

  const buildErgonomicChair = (): THREE.Group => {
    const chair = new THREE.Group();
    const seat = new THREE.Mesh(geos.chairSeatGeo, mats.chairMat);
    seat.position.set(0, 0.47, 0);
    seat.castShadow = true;
    chair.add(seat);

    const back = new THREE.Mesh(geos.chairBackGeo, mats.chairMat);
    back.position.set(0, 0.77, -0.25);
    back.castShadow = true;
    chair.add(back);

    for (const ax of [-0.29, 0.29]) {
      const arm = new THREE.Mesh(geos.chairArmGeo, mats.deskLegMat);
      arm.position.set(ax, 0.62, 0.02);
      chair.add(arm);
    }

    const stem = new THREE.Mesh(geos.chairStemGeo, mats.deskLegMat);
    stem.position.set(0, 0.24, 0);
    chair.add(stem);

    for (const angle of [0, Math.PI / 2]) {
      const bar = new THREE.Mesh(geos.chairBaseBarGeo, mats.deskLegMat);
      bar.position.set(0, 0.04, 0);
      bar.rotation.y = angle;
      chair.add(bar);
    }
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

    const rug = new THREE.Mesh(geos.rugGeo, mats.rugMat);
    rug.position.set(0, 0.045, -0.05);
    rug.receiveShadow = true;
    deskRoot.add(rug);

    const ringMaterial = new THREE.MeshBasicMaterial({
      color: '#94a3b8',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    });
    extraMaterials.add(ringMaterial);
    const ringMesh = new THREE.Mesh(geos.ringGeo, ringMaterial);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(0, 0.068, -0.05);
    deskRoot.add(ringMesh);

    const lampShadeMaterial = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: new THREE.Color('#94a3b8'),
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    extraMaterials.add(lampShadeMaterial);

    if (propKind === 'podium') {
      const podium = new THREE.Mesh(geos.podiumBodyGeo, mats.podiumMat);
      podium.position.set(0, 0.53, 0.16);
      podium.castShadow = true;
      deskRoot.add(podium);

      const mic = new THREE.Mesh(geos.podiumMicGeo, mats.bezelMat);
      mic.position.set(0, 1.15, 0.12);
      mic.rotation.x = 0.25;
      deskRoot.add(mic);

      const tabletMat = new THREE.MeshStandardMaterial({
        map: textures.monitorAtlasTex,
        color: '#ffffff',
        emissive: new THREE.Color('#d97706'),
        emissiveIntensity: 0.3,
        roughness: 0.25,
      });
      extraMaterials.add(tabletMat);
      screenMaterials.push(tabletMat);

      const tablet = new THREE.Mesh(getAtlasScreenGeo(cellIndex), tabletMat);
      tablet.scale.set(0.7, 0.7, 1);
      tablet.rotation.x = -Math.PI / 3;
      tablet.position.set(0, 1.09, 0.2);
      deskRoot.add(tablet);

      return { deskRoot, screenMaterials, lampShadeMaterial, ringMesh, ringMaterial };
    }

    const isCore = propKind === 'core_ceo' || propKind === 'core_dev' || propKind === 'core_std';
    const topGeo = isCore ? geos.deskTopGeo : geos.compactDeskTopGeo;
    const deskTop = new THREE.Mesh(
      topGeo,
      propKind === 'core_ceo' ? mats.deskWoodMat : mats.deskLightMat
    );
    deskTop.position.set(0, 0.76, 0.26);
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    deskRoot.add(deskTop);

    const legX = isCore ? 0.9 : 0.75;
    for (const lx of [-legX, legX]) {
      for (const lz of [-0.1, 0.58]) {
        const leg = new THREE.Mesh(geos.deskLegGeo, mats.deskLegMat);
        leg.position.set(lx, 0.36, lz);
        leg.castShadow = true;
        deskRoot.add(leg);
      }
    }

    const monitorConfigs = dualMonitor
      ? [
          { x: -0.54, z: 0.42, ry: -0.32 },
          { x: 0.54, z: 0.42, ry: 0.32 },
        ]
      : [{ x: 0.42, z: 0.42, ry: 0.26 }];

    const screenGeo = getAtlasScreenGeo(cellIndex);
    for (const cfg of monitorConfigs) {
      const monitorGroup = new THREE.Group();
      monitorGroup.position.set(cfg.x, 0.8, cfg.z);
      monitorGroup.rotation.y = cfg.ry;

      const stand = new THREE.Mesh(geos.monitorStandGeo, mats.deskLegMat);
      stand.position.set(0, 0.1, 0);
      monitorGroup.add(stand);

      const bezel = new THREE.Mesh(geos.monitorBezelGeo, mats.bezelMat);
      bezel.position.set(0, 0.34, 0);
      bezel.castShadow = true;
      monitorGroup.add(bezel);

      const screenMat = new THREE.MeshStandardMaterial({
        map: textures.monitorAtlasTex,
        color: '#ffffff',
        emissive: new THREE.Color('#94a3b8'),
        emissiveIntensity: 0.28,
        roughness: 0.22,
      });
      extraMaterials.add(screenMat);
      screenMaterials.push(screenMat);

      const frontScreen = new THREE.Mesh(screenGeo, screenMat);
      frontScreen.position.set(0, 0.34, 0.028);
      monitorGroup.add(frontScreen);

      const backLed = new THREE.Mesh(geos.monitorLedGeo, screenMat);
      backLed.position.set(0, 0.34, -0.028);
      monitorGroup.add(backLed);

      deskRoot.add(monitorGroup);
    }

    const keyboard = new THREE.Mesh(geos.keyboardGeo, mats.bezelMat);
    keyboard.position.set(0, 0.815, 0.14);
    deskRoot.add(keyboard);

    const lampBase = new THREE.Mesh(geos.lampBaseGeo, mats.deskLegMat);
    lampBase.position.set(-0.66, 0.82, 0.38);
    deskRoot.add(lampBase);
    const lampStem = new THREE.Mesh(geos.lampStemGeo, mats.deskLegMat);
    lampStem.position.set(-0.66, 0.95, 0.38);
    deskRoot.add(lampStem);
    const lampOrb = new THREE.Mesh(geos.lampOrbGeo, lampShadeMaterial);
    lampOrb.position.set(-0.66, 1.09, 0.38);
    deskRoot.add(lampOrb);

    const mugMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.4 });
    extraMaterials.add(mugMat);
    const mug = new THREE.Mesh(geos.mugGeo, mugMat);
    mug.position.set(-0.34, 0.86, 0.16);
    deskRoot.add(mug);

    if (propKind === 'design_desk' || propKind === 'director_desk') {
      const tablet = new THREE.Mesh(geos.propTabletGeo, mats.bezelMat);
      tablet.position.set(-0.1, 0.82, 0.32);
      deskRoot.add(tablet);
    } else if (propKind === 'docs_desk' || propKind === 'writer_desk' || propKind === 'research_desk') {
      const book = new THREE.Mesh(geos.propBookGeo, mugMat);
      book.position.set(-0.46, 0.84, 0.38);
      deskRoot.add(book);
    }

    const chair = buildErgonomicChair();
    chair.position.set(0, 0, -0.48);
    deskRoot.add(chair);

    return { deskRoot, screenMaterials, lampShadeMaterial, ringMesh, ringMaterial };
  };

  const getCachedSkinMat = (hex: string): THREE.MeshStandardMaterial => {
    const key = hex.trim().toLowerCase();
    const cached = skinMatCache.get(key);
    if (cached) return cached;
    const mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65 });
    skinMatCache.set(key, mat);
    extraMaterials.add(mat);
    return mat;
  };

  const getCachedHairMat = (hex: string): THREE.MeshStandardMaterial => {
    const key = hex.trim().toLowerCase();
    const cached = hairMatCache.get(key);
    if (cached) return cached;
    const mat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.72 });
    hairMatCache.set(key, mat);
    extraMaterials.add(mat);
    return mat;
  };

  const buildAvatarMeshes = (cfg: AvatarBuildConfig): BuiltAvatarRig => {
    const avatarGroup = new THREE.Group();
    const outfitMat = new THREE.MeshStandardMaterial({ color: cfg.accentHex, roughness: 0.58 });
    const skinMat = getCachedSkinMat(cfg.skinColor);
    const hairMat = getCachedHairMat(cfg.hairColor);
    extraMaterials.add(outfitMat);

    const torso = new THREE.Mesh(geos.avatarTorsoGeo, outfitMat);
    torso.position.set(0, 0.34, 0);
    torso.castShadow = true;
    avatarGroup.add(torso);

    const collar = new THREE.Mesh(geos.avatarCollarGeo, mats.collarMat);
    collar.position.set(0, 0.525, 0);
    avatarGroup.add(collar);

    const neck = new THREE.Mesh(geos.avatarNeckGeo, skinMat);
    neck.position.set(0, 0.57, 0);
    avatarGroup.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.79, 0.01);

    const head = new THREE.Mesh(geos.avatarHeadGeo, skinMat);
    head.castShadow = true;
    headGroup.add(head);

    const styleIdx = ((cfg.hairStyle % hairGeos.length) + hairGeos.length) % hairGeos.length;
    if (styleIdx === 3) {
      const cap = new THREE.Mesh(hairGeos[0], hairMat);
      cap.rotation.x = -0.25;
      cap.position.set(0, 0.02, -0.02);
      headGroup.add(cap);
      const bun = new THREE.Mesh(hairGeos[3], hairMat);
      bun.position.set(0, 0.25, -0.06);
      headGroup.add(bun);
    } else {
      const hair = new THREE.Mesh(hairGeos[styleIdx], hairMat);
      if (styleIdx === 2) {
        hair.position.set(0, 0.22, -0.02);
      } else if (styleIdx === 5) {
        hair.position.set(0.02, 0.2, -0.01);
        hair.rotation.z = -0.18;
      } else {
        hair.rotation.x = -0.25;
        hair.position.set(0, 0.03, -0.02);
      }
      headGroup.add(hair);
    }

    for (const ex of [-0.078, 0.078]) {
      const eye = new THREE.Mesh(geos.avatarEyeGeo, mats.eyeMat);
      eye.position.set(ex, 0.01, 0.215);
      headGroup.add(eye);

      const blush = new THREE.Mesh(geos.avatarBlushGeo, mats.blushMat);
      blush.scale.set(1.2, 0.7, 0.4);
      blush.position.set(ex * 1.45, -0.045, 0.205);
      headGroup.add(blush);
    }

    if (cfg.hasHeadphones) {
      const band = new THREE.Mesh(geos.headphoneBandGeo, mats.headphoneBandMat);
      band.position.set(0, 0.03, 0);
      headGroup.add(band);
      for (const sx of [-0.245, 0.245]) {
        const cup = new THREE.Mesh(geos.headphoneCupGeo, mats.headphoneCupMat);
        cup.rotation.z = Math.PI / 2;
        cup.position.set(sx, 0, 0);
        headGroup.add(cup);
      }
    }
    if (cfg.hasGlasses) {
      for (const gx of [-0.078, 0.078]) {
        const lens = new THREE.Mesh(geos.glassLensGeo, mats.glassFrameMat);
        lens.position.set(gx, 0.012, 0.228);
        headGroup.add(lens);
      }
    }
    if (cfg.hasTie) {
      const tie = new THREE.Mesh(geos.tieGeo, mats.tieMat);
      tie.position.set(0, 0.36, 0.18);
      avatarGroup.add(tie);
    }

    avatarGroup.add(headGroup);

    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.22, 0.46, 0.02);
    const leftArm = new THREE.Mesh(geos.avatarArmGeo, outfitMat);
    leftArm.position.set(0, -0.12, 0.08);
    leftArm.rotation.x = -Math.PI / 3.2;
    leftArm.castShadow = true;
    leftArmPivot.add(leftArm);
    avatarGroup.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.22, 0.46, 0.02);
    const rightArm = new THREE.Mesh(geos.avatarArmGeo, outfitMat);
    rightArm.position.set(0, -0.12, 0.08);
    rightArm.rotation.x = -Math.PI / 3.2;
    rightArm.castShadow = true;
    rightArmPivot.add(rightArm);
    avatarGroup.add(rightArmPivot);

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.09, 0.14, 0);
    const leftLeg = new THREE.Mesh(geos.avatarLegGeo, mats.pantsMat);
    leftLeg.position.set(0, -0.1, 0);
    leftLeg.castShadow = true;
    leftLegPivot.add(leftLeg);
    const leftShoe = new THREE.Mesh(geos.avatarShoeGeo, mats.shoeMat);
    leftShoe.position.set(0, -0.22, 0.04);
    leftLegPivot.add(leftShoe);
    avatarGroup.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.09, 0.14, 0);
    const rightLeg = new THREE.Mesh(geos.avatarLegGeo, mats.pantsMat);
    rightLeg.position.set(0, -0.1, 0);
    rightLeg.castShadow = true;
    rightLegPivot.add(rightLeg);
    const rightShoe = new THREE.Mesh(geos.avatarShoeGeo, mats.shoeMat);
    rightShoe.position.set(0, -0.22, 0.04);
    rightLegPivot.add(rightShoe);
    avatarGroup.add(rightLegPivot);

    return {
      avatarGroup,
      headGroup,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
    };
  };

  const buildServerRack42U = (): THREE.Group => {
    const rack = new THREE.Group();
    const body = new THREE.Mesh(geos.rackBodyGeo, mats.rackMat);
    body.position.set(0, 1.04, 0);
    body.castShadow = true;
    rack.add(body);

    const glass = new THREE.Mesh(geos.rackGlassGeo, mats.rackGlassMat);
    glass.position.set(0, 1.04, 0.365);
    rack.add(glass);

    const ledCount = 16;
    const ledInst = new THREE.InstancedMesh(geos.rackLedGeo, mats.rackLedMat, ledCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < ledCount; i += 1) {
      const row = Math.floor(i / 2);
      const col = i % 2;
      dummy.position.set(-0.18 + col * 0.36, 0.34 + row * 0.2, 0.372);
      dummy.updateMatrix();
      ledInst.setMatrixAt(i, dummy.matrix);
    }
    ledInst.instanceMatrix.needsUpdate = true;
    rack.add(ledInst);
    return rack;
  };

  const buildSoftboxTripod = (): THREE.Group => {
    const grp = new THREE.Group();
    const pole = new THREE.Mesh(geos.tripodPoleGeo, mats.deskLegMat);
    pole.position.set(0, 1.02, 0);
    grp.add(pole);

    for (let i = 0; i < 3; i += 1) {
      const leg = new THREE.Mesh(geos.tripodLegGeo, mats.deskLegMat);
      const angle = (i * Math.PI * 2) / 3;
      leg.position.set(Math.cos(angle) * 0.24, 0.42, Math.sin(angle) * 0.24);
      leg.rotation.z = Math.cos(angle) * 0.4;
      leg.rotation.x = -Math.sin(angle) * 0.4;
      grp.add(leg);
    }

    const hood = new THREE.Mesh(geos.softboxHoodGeo, mats.bezelMat);
    hood.position.set(0, 1.72, 0.08);
    hood.rotation.x = 0.22;
    grp.add(hood);

    const face = new THREE.Mesh(geos.softboxFaceGeo, mats.softboxMat);
    face.position.set(0, 1.69, 0.215);
    face.rotation.x = 0.22;
    grp.add(face);
    return grp;
  };

  const buildEasel = (): THREE.Group => {
    const grp = new THREE.Group();
    for (const [lx, lz, rz, rx] of [
      [-0.24, 0.14, -0.14, -0.12],
      [0.24, 0.14, 0.14, -0.12],
      [0, -0.26, 0, 0.28],
    ]) {
      const leg = new THREE.Mesh(geos.easelLegGeo, mats.easelWoodMat);
      leg.position.set(lx, 0.72, lz);
      leg.rotation.set(rx, 0, rz);
      grp.add(leg);
    }
    const board = new THREE.Mesh(geos.easelBoardGeo, mats.deskLightMat);
    board.position.set(0, 1.05, 0.06);
    board.rotation.x = -0.14;
    grp.add(board);

    const artGeo = createUvPlaneGeo(0.68, 0.48, 0, 0, 0.5, 1);
    extraGeometries.add(artGeo);
    const art = new THREE.Mesh(artGeo, mats.boardTexMat);
    art.position.set(0, 1.05, 0.085);
    art.rotation.x = -0.14;
    grp.add(art);
    return grp;
  };

  const buildWallBoard = (
    variant: 'moodboard' | 'kpi',
    width = 2.6,
    height = 1.25
  ): THREE.Group => {
    const grp = new THREE.Group();
    const frameGeo = new RoundedBoxGeometry(width + 0.16, height + 0.16, 0.06, 2, 0.02);
    extraGeometries.add(frameGeo);
    const frame = new THREE.Mesh(frameGeo, mats.bezelMat);
    grp.add(frame);

    const [uMin, uMax] = variant === 'moodboard' ? [0, 0.5] : [0.5, 1];
    const faceGeo = createUvPlaneGeo(width, height, uMin, 0, uMax, 1);
    extraGeometries.add(faceGeo);
    const face = new THREE.Mesh(faceGeo, mats.boardTexMat);
    face.position.set(0, 0, 0.035);
    grp.add(face);
    return grp;
  };

  const owns = (item: THREE.BufferGeometry | THREE.Material | THREE.Texture): boolean => {
    if (item instanceof THREE.Texture) return ownedTextures.has(item);
    if (item instanceof THREE.BufferGeometry) {
      return ownedGeometries.has(item) || extraGeometries.has(item);
    }
    return ownedMaterials.has(item) || extraMaterials.has(item);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const tex of ownedTextures) tex.dispose();
    for (const geo of ownedGeometries) geo.dispose();
    for (const geo of extraGeometries) geo.dispose();
    for (const mat of ownedMaterials) mat.dispose();
    for (const mat of extraMaterials) mat.dispose();
    ownedTextures.clear();
    ownedGeometries.clear();
    extraGeometries.clear();
    ownedMaterials.clear();
    extraMaterials.clear();
    screenGeoCache.clear();
    skinMatCache.clear();
    hairMatCache.clear();
  };

  return {
    textures,
    geos,
    mats,
    hairGeos,
    getAtlasScreenGeo,
    buildErgonomicChair,
    buildStationDesk,
    buildAvatarMeshes,
    buildServerRack42U,
    buildSoftboxTripod,
    buildEasel,
    buildWallBoard,
    owns,
    dispose,
  };
}

export type ProceduralDioramaPool = ReturnType<typeof createProceduralDioramaPool>;
