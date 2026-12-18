import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { DeskPropKind } from './campusLayout';

export interface ProceduralTextures {
  woodFloorTex: THREE.Texture;
  terrazzoFloorTex: THREE.Texture;
  carpetGridTex: THREE.Texture;
  techOpsFloorTex: THREE.Texture;
  monitorAtlasTex: THREE.Texture;
  hqSignTex: THREE.Texture;
  boardsAtlasTex: THREE.Texture;
}

export interface ProceduralAvatarConfig {
  roleId: string;
  accentHex: string;
  hairHex: string;
  skinHex: string;
  hairStyle: number;
  includeHeadphones?: boolean;
  hasGlasses?: boolean;
  hasTie?: boolean;
  hasBadge?: boolean;
}

export interface BuiltAvatarMeshes {
  avatarGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
}

export interface BuiltDeskResult {
  deskGroup: THREE.Group;
  screenMaterials: THREE.MeshStandardMaterial[];
  lampShadeMaterial: THREE.MeshStandardMaterial;
}

export interface ProceduralDioramaPool {
  textures: ProceduralTextures;
  geos: Record<string, THREE.BufferGeometry | THREE.BufferGeometry[]> & {
    hairGeos: THREE.BufferGeometry[];
  };
  hairGeos: THREE.BufferGeometry[];
  mats: Record<string, THREE.Material>;
  getAtlasScreenGeo: (cellIndex: number, w?: number, h?: number) => THREE.BufferGeometry;
  buildErgonomicChair: () => THREE.Group;
  buildStationDesk: (
    propKind: DeskPropKind,
    accentHex: string,
    cellIndex: number
  ) => BuiltDeskResult;
  buildAvatarMeshes: (cfg: ProceduralAvatarConfig) => BuiltAvatarMeshes;
  buildServerRack42U: () => THREE.Group;
  buildSoftboxTripod: () => THREE.Group;
  buildEasel: () => THREE.Group;
  buildWallBoard: (
    kind: 'kpi' | 'moodboard' | 'strategy' | 'kanban' | 'qa',
    width: number,
    height: number
  ) => THREE.Group;
  ownsResource: (
    resource: THREE.BufferGeometry | THREE.Material | THREE.Texture
  ) => boolean;
  dispose: () => void;
}

function isJsdomEnvironment(): boolean {
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
    return true;
  }
  return typeof document === 'undefined';
}

function createDataFallbackTexture(
  r = 228,
  g = 234,
  b = 242,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const data = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, 4, 4, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function createProceduralTexture(
  width: number,
  height: number,
  repeatX: number,
  repeatY: number,
  fallbackRgb: [number, number, number],
  drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.Texture {
  if (isJsdomEnvironment()) {
    return createDataFallbackTexture(
      fallbackRgb[0],
      fallbackRgb[1],
      fallbackRgb[2],
      repeatX,
      repeatY
    );
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return createDataFallbackTexture(
      fallbackRgb[0],
      fallbackRgb[1],
      fallbackRgb[2],
      repeatX,
      repeatY
    );
  }

  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function drawWoodFloor(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#e6cfb4';
  ctx.fillRect(0, 0, w, h);

  const plankCount = 8;
  const plankH = h / plankCount;
  const tones = ['#e8d1b5', '#dec2a2', '#edd8be', '#d8ba97'];

  for (let row = 0; row < plankCount; row += 1) {
    const y = row * plankH;
    ctx.fillStyle = tones[row % tones.length];
    ctx.fillRect(0, y, w, plankH - 1.5);

    ctx.strokeStyle = 'rgba(120, 72, 32, 0.14)';
    ctx.lineWidth = 1;
    for (let g = 1; g <= 3; g += 1) {
      ctx.beginPath();
      ctx.moveTo(0, y + (plankH * g) / 4);
      ctx.bezierCurveTo(
        w * 0.3,
        y + (plankH * g) / 4 + 2,
        w * 0.7,
        y + (plankH * g) / 4 - 2,
        w,
        y + (plankH * g) / 4
      );
      ctx.stroke();
    }

    const offset = (row % 2) * (w * 0.5) + ((row * 37) % 40);
    ctx.strokeStyle = 'rgba(92, 54, 24, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(offset % w, y);
    ctx.lineTo(offset % w, y + plankH);
    ctx.moveTo(0, y + plankH - 0.8);
    ctx.lineTo(w, y + plankH - 0.8);
    ctx.stroke();
  }
}

function drawTerrazzoFloor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): void {
  ctx.fillStyle = '#f3f5f8';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 4; i += 1) {
    const pos = (i * w) / 4;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, h);
    ctx.moveTo(0, pos);
    ctx.lineTo(w, pos);
    ctx.stroke();
  }

  const chipColors = ['#0f766e', '#d97706', '#64748b', '#94a3b8', '#7c3aed'];
  for (let i = 0; i < 110; i += 1) {
    const cx = ((i * 53 + 19) % 247) * (w / 256);
    const cy = ((i * 89 + 31) % 247) * (h / 256);
    const sz = 2 + (i % 4);
    ctx.fillStyle = chipColors[i % chipColors.length];
    ctx.globalAlpha = 0.26;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + sz, cy + 1);
    ctx.lineTo(cx + sz * 0.5, cy + sz);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCarpetGrid(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#eef3f9';
  ctx.fillRect(0, 0, w, h);

  const tiles = 4;
  const tileW = w / tiles;
  for (let r = 0; r < tiles; r += 1) {
    for (let c = 0; c < tiles; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#eef4fb' : '#e5edf7';
      ctx.fillRect(c * tileW + 1, r * tileW + 1, tileW - 2, tileW - 2);
    }
  }

  ctx.strokeStyle = 'rgba(100, 116, 139, 0.16)';
  ctx.lineWidth = 1;
  for (let i = 0; i < w; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
  }
}

function drawTechOpsFloor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): void {
  ctx.fillStyle = '#dce8f5';
  ctx.fillRect(0, 0, w, h);

  const tiles = 4;
  const tileW = w / tiles;
  for (let r = 0; r < tiles; r += 1) {
    for (let c = 0; c < tiles; c += 1) {
      const x = c * tileW;
      const y = r * tileW;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#e2edf8' : '#d5e4f3';
      ctx.fillRect(x + 2, y + 2, tileW - 4, tileW - 4);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 1, y + 1, tileW - 2, tileW - 2);

      ctx.fillStyle = '#38bdf8';
      for (const sx of [x + 6, x + tileW - 8]) {
        for (const sy of [y + 6, y + tileW - 8]) {
          ctx.fillRect(sx, sy, 2.5, 2.5);
        }
      }
    }
  }
}

function drawMonitorAtlas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): void {
  const cellW = w / 4;
  const cellH = h / 2;

  const drawCell = (idx: number, paint: (x: number, y: number) => void) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const x = col * cellW;
    const y = row * cellH;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cellW, cellH);
    ctx.clip();
    paint(x, y);
    ctx.restore();
  };

  // 0: CEO Dashboard
  drawCell(0, (x, y) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x, y, cellW, cellH);
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(x + 8, y + 8, cellW - 16, 18);
    ctx.fillStyle = '#14b8a6';
    ctx.fillRect(x + 10, y + 36, 46, 36);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x + 64, y + 36, 54, 36);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x + 10, y + 82, cellW - 20, 32);
  });

  // 1: BA / PM BRD Checklist
  drawCell(1, (x, y) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x, y, cellW, cellH);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(x + 8, y + 8, cellW - 16, 18);
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#16a34a' : '#2563eb';
      ctx.fillRect(x + 12, y + 36 + i * 20, 10, 10);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(x + 28, y + 38 + i * 20, cellW - 42, 6);
    }
  });

  // 2: Architect System Diagram
  drawCell(2, (x, y) => {
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(x, y, cellW, cellH);
    ctx.strokeStyle = '#a78bfa';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 14, y + 20, 38, 28);
    ctx.strokeRect(x + 74, y + 20, 38, 28);
    ctx.strokeRect(x + 44, y + 76, 44, 30);
    ctx.beginPath();
    ctx.moveTo(x + 33, y + 48);
    ctx.lineTo(x + 60, y + 76);
    ctx.moveTo(x + 93, y + 48);
    ctx.lineTo(x + 70, y + 76);
    ctx.stroke();
  });

  // 3: Dev Code IDE
  drawCell(3, (x, y) => {
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(x, y, cellW, cellH);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, y, 22, cellH);
    const codeCols = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#f472b6'];
    for (let i = 0; i < 9; i += 1) {
      ctx.fillStyle = codeCols[i % codeCols.length];
      ctx.fillRect(x + 30 + (i % 3) * 10, y + 12 + i * 12, 40 + (i % 4) * 12, 5);
    }
  });

  // 4: QA / Reviewer Diff & Checks
  drawCell(4, (x, y) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x, y, cellW, cellH);
    ctx.fillStyle = '#14532d';
    ctx.fillRect(x + 10, y + 16, cellW - 20, 22);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(x + 10, y + 44, cellW - 20, 18);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(x + 10, y + 72, cellW - 20, 38);
  });

  // 5: Creative Studio Artboard
  drawCell(5, (x, y) => {
    ctx.fillStyle = '#2e1065';
    ctx.fillRect(x, y, cellW, cellH);
    ctx.fillStyle = '#f472b6';
    ctx.fillRect(x + 12, y + 16, 48, 48);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(x + 92, y + 44, 22, 0, Math.PI * 2);
    ctx.fill();
    const swatches = ['#f59e0b', '#ec4899', '#8b5cf6', '#10b981'];
    swatches.forEach((hex, idx) => {
      ctx.fillStyle = hex;
      ctx.fillRect(x + 12 + idx * 26, y + 82, 20, 24);
    });
  });

  // 6: Business KPI Funnel
  drawCell(6, (x, y) => {
    ctx.fillStyle = '#ecfdf5';
    ctx.fillRect(x, y, cellW, cellH);
    const bars = [42, 68, 54, 86, 98];
    bars.forEach((bh, idx) => {
      ctx.fillStyle = idx === 4 ? '#059669' : '#34d399';
      ctx.fillRect(x + 14 + idx * 21, y + cellH - 16 - bh * 0.85, 14, bh * 0.85);
    });
  });

  // 7: Tech Ops Telemetry
  drawCell(7, (x, y) => {
    ctx.fillStyle = '#020617';
    ctx.fillRect(x, y, cellW, cellH);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 10; i += 1) {
      const px = x + 10 + (i * (cellW - 20)) / 10;
      const py = y + 42 + (i % 2 === 0 ? -14 : 14);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(x + 12, y + 76, cellW - 24, 12);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(x + 12, y + 96, cellW - 44, 12);
  });
}

function drawHqSign(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(24, 28, 10, h - 56);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CÔNG TY AI • ARCHITECTURAL HQ', w / 2 + 6, h / 2 - 8);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 14px "Segoe UI", sans-serif';
  ctx.fillText('4 KHỐI PHÒNG BAN • 8 PHÒNG • 18 VỊ TRÍ REALTIME', w / 2 + 6, h / 2 + 24);
}

function drawBoardsAtlas(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Left half (0..w/2): Moodboard; Right half (w/2..w): KPI Funnel
  ctx.fillStyle = '#faf5ff';
  ctx.fillRect(0, 0, w / 2, h);
  ctx.fillStyle = '#7c3aed';
  ctx.fillRect(14, 14, w / 2 - 28, 28);
  const cards = ['#f472b6', '#c084fc', '#38bdf8', '#fbbf24', '#34d399', '#fb7185'];
  cards.forEach((hex, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    ctx.fillStyle = hex;
    ctx.fillRect(20 + col * 74, 58 + row * 86, 62, 72);
  });

  ctx.fillStyle = '#f0fdf4';
  ctx.fillRect(w / 2, 0, w / 2, h);
  ctx.fillStyle = '#059669';
  ctx.fillRect(w / 2 + 14, 14, w / 2 - 28, 28);
  const funnelWidths = [180, 142, 106, 72];
  funnelWidths.forEach((fw, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#10b981' : '#059669';
    ctx.fillRect(w / 2 + (w / 4 - fw / 2), 62 + idx * 44, fw, 32);
  });
}

function setUvForGridCell(
  geo: THREE.PlaneGeometry,
  cellIndex: number,
  cols: number,
  rows: number
): THREE.PlaneGeometry {
  const col = cellIndex % cols;
  const row = Math.floor(cellIndex / cols);
  const padX = 0.008;
  const padY = 0.012;
  const u0 = col / cols + padX;
  const u1 = (col + 1) / cols - padX;
  const v1 = 1 - row / rows - padY;
  const v0 = 1 - (row + 1) / rows + padY;

  const uv = geo.attributes.uv;
  uv.setXY(0, u0, v1);
  uv.setXY(1, u1, v1);
  uv.setXY(2, u0, v0);
  uv.setXY(3, u1, v0);
  uv.needsUpdate = true;
  return geo;
}

export function createProceduralDioramaPool(): ProceduralDioramaPool {
  const woodFloorTex = createProceduralTexture(
    256,
    256,
    3,
    3,
    [228, 204, 174],
    drawWoodFloor
  );
  const terrazzoFloorTex = createProceduralTexture(
    256,
    256,
    3,
    3,
    [241, 245, 249],
    drawTerrazzoFloor
  );
  const carpetGridTex = createProceduralTexture(
    256,
    256,
    3,
    3,
    [232, 239, 248],
    drawCarpetGrid
  );
  const techOpsFloorTex = createProceduralTexture(
    256,
    256,
    3,
    2,
    [216, 230, 244],
    drawTechOpsFloor
  );
  const monitorAtlasTex = createProceduralTexture(
    512,
    256,
    1,
    1,
    [56, 189, 248],
    drawMonitorAtlas
  );
  const hqSignTex = createProceduralTexture(
    512,
    128,
    1,
    1,
    [15, 23, 42],
    drawHqSign
  );
  const boardsAtlasTex = createProceduralTexture(
    512,
    256,
    1,
    1,
    [248, 250, 252],
    drawBoardsAtlas
  );

  const textures: ProceduralTextures = {
    woodFloorTex,
    terrazzoFloorTex,
    carpetGridTex,
    techOpsFloorTex,
    monitorAtlasTex,
    hqSignTex,
    boardsAtlasTex,
  };

  // Shared Geometries
  const deskLegGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.72, 12);
  const deskCrossbarGeo = new RoundedBoxGeometry(1.75, 0.04, 0.04, 2, 0.01);
  const chairSeatGeo = new RoundedBoxGeometry(0.56, 0.09, 0.52, 3, 0.04);
  const chairBackGeo = new RoundedBoxGeometry(0.52, 0.58, 0.08, 3, 0.04);
  const chairArmGeo = new RoundedBoxGeometry(0.07, 0.05, 0.34, 2, 0.02);
  const chairArmPostGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8);
  const chairStemGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.34, 12);
  const chairStarArmGeo = new RoundedBoxGeometry(0.32, 0.04, 0.05, 2, 0.015);
  const chairCasterGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10);

  const lampBaseGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.04, 16);
  const lampStemGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.26, 10);
  const lampOrbGeo = new THREE.SphereGeometry(0.11, 16, 14);
  const mugGeo = new THREE.CylinderGeometry(0.055, 0.05, 0.11, 14);
  const keyboardGeo = new RoundedBoxGeometry(0.46, 0.025, 0.16, 2, 0.008);
  const mouseGeo = new RoundedBoxGeometry(0.075, 0.025, 0.11, 2, 0.012);
  const propBoxGeo = new RoundedBoxGeometry(0.24, 0.04, 0.18, 2, 0.01);
  const monitorStandGeo = new THREE.CylinderGeometry(0.035, 0.05, 0.2, 12);
  const monitorBezelGeo = new RoundedBoxGeometry(0.7, 0.44, 0.05, 2, 0.02);
  const dualBezelGeo = new RoundedBoxGeometry(0.62, 0.4, 0.05, 2, 0.02);
  const monitorBackStripGeo = new RoundedBoxGeometry(0.42, 0.05, 0.02, 2, 0.01);

  const avatarTorsoGeo = new THREE.CapsuleGeometry(0.185, 0.28, 10, 18);
  const avatarNeckGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.1, 14);
  const avatarCollarGeo = new THREE.CylinderGeometry(0.088, 0.125, 0.055, 16);
  const avatarHeadGeo = new THREE.SphereGeometry(0.23, 24, 18);
  const avatarEyeGeo = new THREE.SphereGeometry(0.026, 12, 12);
  const avatarBlushGeo = new THREE.SphereGeometry(0.032, 10, 10);
  const avatarArmGeo = new THREE.CapsuleGeometry(0.058, 0.21, 8, 12);
  const avatarLegGeo = new THREE.CapsuleGeometry(0.055, 0.14, 8, 12);
  const avatarShoeGeo = new RoundedBoxGeometry(0.11, 0.065, 0.19, 2, 0.02);
  const glassLensGeo = new THREE.TorusGeometry(0.05, 0.008, 8, 18);
  const tieGeo = new THREE.CapsuleGeometry(0.03, 0.16, 6, 10);

  // KHÓA R-08: Đúng 1 TorusGeometry + 1 CylinderGeometry(radiusTop=0.07) cho nhóm dev & dev-1..3
  const sharedHeadphoneBandGeo = new THREE.TorusGeometry(
    0.245,
    0.022,
    10,
    24,
    Math.PI
  );
  const sharedHeadphoneCupGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.05, 16);

  // 6 kiểu tóc đa dạng (hairGeos.length >= 6)
  const hairGeos: THREE.BufferGeometry[] = [
    // 0: Rẽ ngôi cổ điển
    new THREE.SphereGeometry(0.242, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
    // 1: Tóc bob vuông
    new RoundedBoxGeometry(0.49, 0.28, 0.44, 3, 0.11),
    // 2: Tóc spiky dựng
    new THREE.DodecahedronGeometry(0.255, 0),
    // 3: Tóc búi cao (kèm búi phụ)
    new THREE.SphereGeometry(0.245, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6),
    // 4: Tóc xoăn sóng / ôm đầu (không dùng TorusGeometry để bảo toàn khóa R-08)
    new THREE.IcosahedronGeometry(0.248, 1),
    // 5: Mũ beret / tóc lệch nghệ sĩ
    new THREE.CylinderGeometry(0.24, 0.21, 0.09, 18),
  ];
  const hairBunGeo = new THREE.SphereGeometry(0.105, 14, 12);

  // Server rack, softbox, easel, wallboard shared geos
  const rackBodyGeo = new RoundedBoxGeometry(0.78, 2.1, 0.84, 3, 0.04);
  const rackBladeGeo = new RoundedBoxGeometry(0.66, 0.14, 0.05, 2, 0.01);
  const rackLedGeo = new THREE.BoxGeometry(0.045, 0.032, 0.02);
  const tripodLegGeo = new THREE.CylinderGeometry(0.02, 0.025, 0.85, 8);
  const tripodPoleGeo = new THREE.CylinderGeometry(0.022, 0.026, 1.45, 10);
  const softboxHoodGeo = new RoundedBoxGeometry(0.55, 0.42, 0.28, 2, 0.03);
  const softboxFaceGeo = new THREE.PlaneGeometry(0.48, 0.36);
  const easelLegGeo = new THREE.CylinderGeometry(0.025, 0.028, 1.68, 8);
  const easelCanvasGeo = new RoundedBoxGeometry(0.84, 0.68, 0.045, 2, 0.015);
  const easelArtGeo = new THREE.PlaneGeometry(0.76, 0.6);

  const atlasScreenGeoCache = new Map<string, THREE.BufferGeometry>();
  const extraGeos: THREE.BufferGeometry[] = [];
  const extraMats: THREE.Material[] = [];

  // Shared Materials
  const metalFrameMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    metalness: 0.42,
    roughness: 0.4,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.48,
    roughness: 0.38,
  });
  const chairMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.62,
  });
  const whiteSurfaceMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.52,
  });
  const walnutSurfaceMat = new THREE.MeshStandardMaterial({
    color: '#b47844',
    roughness: 0.5,
  });
  const avatarPantsMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.72,
  });
  const avatarShoeMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.55,
  });
  const avatarCollarMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.65,
  });
  const avatarEyeMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.2,
  });
  const avatarBlushMat = new THREE.MeshStandardMaterial({
    color: '#fb7185',
    roughness: 0.8,
  });
  const glassFrameAvatarMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.5,
    roughness: 0.3,
  });
  const sharedHeadphoneBandMat = new THREE.MeshStandardMaterial({
    color: '#0ea5e9',
    roughness: 0.4,
  });
  const sharedHeadphoneCupMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.4,
  });
  const tieMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    roughness: 0.45,
  });
  const softboxDiffuserMat = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    emissive: new THREE.Color('#fde68a'),
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const rackLedMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: new THREE.Color('#06b6d4'),
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });
  const woodEaselMat = new THREE.MeshStandardMaterial({
    color: '#a16207',
    roughness: 0.68,
  });
  const boardsAtlasMat = new THREE.MeshStandardMaterial({
    map: boardsAtlasTex,
    roughness: 0.45,
  });

  const mats: Record<string, THREE.Material> = {
    metalFrameMat,
    darkMetalMat,
    chairMat,
    whiteSurfaceMat,
    walnutSurfaceMat,
    avatarPantsMat,
    avatarShoeMat,
    avatarCollarMat,
    avatarEyeMat,
    avatarBlushMat,
    glassFrameAvatarMat,
    sharedHeadphoneBandMat,
    sharedHeadphoneCupMat,
    tieMat,
    softboxDiffuserMat,
    rackLedMat,
    woodEaselMat,
    boardsAtlasMat,
  };

  function getAtlasScreenGeo(
    cellIndex: number,
    w = 0.62,
    h = 0.36
  ): THREE.BufferGeometry {
    const key = `${cellIndex}:${w.toFixed(2)}:${h.toFixed(2)}`;
    const existing = atlasScreenGeoCache.get(key);
    if (existing) return existing;

    const geo = new THREE.PlaneGeometry(w, h);
    setUvForGridCell(geo, ((cellIndex % 8) + 8) % 8, 4, 2);
    atlasScreenGeoCache.set(key, geo);
    return geo;
  }

  function buildErgonomicChair(): THREE.Group {
    const chair = new THREE.Group();

    const seat = new THREE.Mesh(chairSeatGeo, chairMat);
    seat.position.set(0, 0.46, 0);
    seat.castShadow = true;
    chair.add(seat);

    const back = new THREE.Mesh(chairBackGeo, chairMat);
    back.position.set(0, 0.78, -0.25);
    back.rotation.x = -0.08;
    back.castShadow = true;
    chair.add(back);

    for (const ax of [-0.3, 0.3]) {
      const post = new THREE.Mesh(chairArmPostGeo, metalFrameMat);
      post.position.set(ax, 0.54, -0.02);
      chair.add(post);

      const arm = new THREE.Mesh(chairArmGeo, chairMat);
      arm.position.set(ax, 0.65, 0.02);
      chair.add(arm);
    }

    const stem = new THREE.Mesh(chairStemGeo, metalFrameMat);
    stem.position.set(0, 0.25, 0);
    chair.add(stem);

    for (let i = 0; i < 5; i += 1) {
      const angle = (i * Math.PI * 2) / 5;
      const starArm = new THREE.Mesh(chairStarArmGeo, metalFrameMat);
      starArm.position.set(
        Math.cos(angle) * 0.14,
        0.075,
        Math.sin(angle) * 0.14
      );
      starArm.rotation.y = -angle;
      chair.add(starArm);

      const caster = new THREE.Mesh(chairCasterGeo, darkMetalMat);
      caster.position.set(
        Math.cos(angle) * 0.27,
        0.035,
        Math.sin(angle) * 0.27
      );
      chair.add(caster);
    }

    return chair;
  }

  function buildStationDesk(
    propKind: DeskPropKind,
    accentHex: string,
    cellIndex: number
  ): BuiltDeskResult {
    const deskGroup = new THREE.Group();
    const screenMaterials: THREE.MeshStandardMaterial[] = [];

    const lampShadeMaterial = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: new THREE.Color('#94a3b8'),
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    extraMats.push(lampShadeMaterial);

    if (propKind === 'podium') {
      // Bục phát biểu Hội Đồng nhỏ gọn tại [5.95, 0, -6.65]
      const podiumBaseGeo = new RoundedBoxGeometry(0.68, 0.08, 0.56, 2, 0.02);
      const podiumBodyGeo = new RoundedBoxGeometry(0.56, 0.96, 0.44, 2, 0.03);
      const podiumTopGeo = new RoundedBoxGeometry(0.66, 0.07, 0.5, 2, 0.02);
      extraGeos.push(podiumBaseGeo, podiumBodyGeo, podiumTopGeo);

      const base = new THREE.Mesh(podiumBaseGeo, darkMetalMat);
      base.position.set(0, 0.04, 0.18);
      deskGroup.add(base);

      const body = new THREE.Mesh(podiumBodyGeo, walnutSurfaceMat);
      body.position.set(0, 0.54, 0.18);
      body.castShadow = true;
      deskGroup.add(body);

      const top = new THREE.Mesh(podiumTopGeo, whiteSurfaceMat);
      top.position.set(0, 1.04, 0.18);
      top.rotation.x = 0.14;
      top.castShadow = true;
      deskGroup.add(top);

      const screenMat = new THREE.MeshStandardMaterial({
        map: monitorAtlasTex,
        color: '#ffffff',
        emissive: new THREE.Color('#94a3b8'),
        emissiveIntensity: 0.35,
        roughness: 0.25,
      });
      extraMats.push(screenMat);
      screenMaterials.push(screenMat);

      const tablet = new THREE.Mesh(
        getAtlasScreenGeo(cellIndex, 0.36, 0.22),
        screenMat
      );
      tablet.position.set(0, 1.1, 0.18);
      tablet.rotation.x = -Math.PI / 2 + 0.25;
      deskGroup.add(tablet);

      return { deskGroup, screenMaterials, lampShadeMaterial };
    }

    const isCeo = propKind === 'ceo';
    const topW = isCeo ? 2.15 : 1.98;
    const topD = isCeo ? 0.96 : 0.92;
    const topGeo = new RoundedBoxGeometry(topW, 0.085, topD, 3, 0.035);
    extraGeos.push(topGeo);

    const deskTop = new THREE.Mesh(
      topGeo,
      isCeo ? walnutSurfaceMat : whiteSurfaceMat
    );
    deskTop.position.set(0, 0.76, 0.26);
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);

    // Bẫy #5: Bàn CEO chữ L quay sang TRÁI (x < 0) tuyệt đối tránh đường đi x = 1.55
    if (isCeo) {
      const sideWingGeo = new RoundedBoxGeometry(0.68, 0.08, 0.88, 3, 0.03);
      extraGeos.push(sideWingGeo);
      const sideWing = new THREE.Mesh(sideWingGeo, walnutSurfaceMat);
      sideWing.position.set(-0.78, 0.75, -0.35);
      sideWing.castShadow = true;
      sideWing.receiveShadow = true;
      deskGroup.add(sideWing);
    }

    const legX = isCeo ? 0.9 : 0.84;
    for (const lx of [-legX, legX]) {
      for (const lz of [-0.08, 0.58]) {
        const leg = new THREE.Mesh(deskLegGeo, metalFrameMat);
        leg.position.set(lx, 0.36, lz);
        leg.castShadow = true;
        deskGroup.add(leg);
      }
    }
    const crossbar = new THREE.Mesh(deskCrossbarGeo, metalFrameMat);
    crossbar.position.set(0, 0.26, 0.56);
    deskGroup.add(crossbar);

    // Monitors with procedural atlas UV
    const isDual =
      propKind === 'dev' ||
      propKind === 'devops' ||
      propKind === 'debug' ||
      propKind === 'video' ||
      propKind === 'architect';

    const monitorConfigs = isDual
      ? [
          { x: -0.48, z: 0.44, ry: -0.28, w: 0.62, h: 0.4 },
          { x: 0.48, z: 0.44, ry: 0.28, w: 0.62, h: 0.4 },
        ]
      : [{ x: 0.42, z: 0.44, ry: 0.22, w: 0.7, h: 0.44 }];

    for (const cfg of monitorConfigs) {
      const monitorGroup = new THREE.Group();
      monitorGroup.position.set(cfg.x, 0.8, cfg.z);
      monitorGroup.rotation.y = cfg.ry;

      const stand = new THREE.Mesh(monitorStandGeo, metalFrameMat);
      stand.position.set(0, 0.1, 0);
      monitorGroup.add(stand);

      const bezel = new THREE.Mesh(
        isDual ? dualBezelGeo : monitorBezelGeo,
        darkMetalMat
      );
      bezel.position.set(0, 0.34, 0);
      bezel.castShadow = true;
      monitorGroup.add(bezel);

      const screenMat = new THREE.MeshStandardMaterial({
        map: monitorAtlasTex,
        color: '#ffffff',
        emissive: new THREE.Color('#94a3b8'),
        emissiveIntensity: 0.32,
        roughness: 0.22,
      });
      extraMats.push(screenMat);
      screenMaterials.push(screenMat);

      const frontScreen = new THREE.Mesh(
        getAtlasScreenGeo(cellIndex, cfg.w - 0.07, cfg.h - 0.07),
        screenMat
      );
      frontScreen.position.set(0, 0.34, 0.028);
      monitorGroup.add(frontScreen);

      const backLedStrip = new THREE.Mesh(monitorBackStripGeo, screenMat);
      backLedStrip.position.set(0, 0.34, -0.028);
      monitorGroup.add(backLedStrip);

      deskGroup.add(monitorGroup);
    }

    // Keyboard & Mouse
    const kb = new THREE.Mesh(keyboardGeo, darkMetalMat);
    kb.position.set(0.05, 0.815, 0.12);
    deskGroup.add(kb);

    const mouse = new THREE.Mesh(mouseGeo, metalFrameMat);
    mouse.position.set(0.38, 0.815, 0.12);
    deskGroup.add(mouse);

    // Desk Lamp
    const lampBase = new THREE.Mesh(lampBaseGeo, metalFrameMat);
    lampBase.position.set(-0.72, 0.82, 0.42);
    deskGroup.add(lampBase);

    const lampStem = new THREE.Mesh(lampStemGeo, metalFrameMat);
    lampStem.position.set(-0.72, 0.95, 0.42);
    deskGroup.add(lampStem);

    const lampOrb = new THREE.Mesh(lampOrbGeo, lampShadeMaterial);
    lampOrb.position.set(-0.72, 1.09, 0.42);
    deskGroup.add(lampOrb);

    // Accent Mug + Role Prop
    const mugMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.42,
    });
    extraMats.push(mugMat);

    const mug = new THREE.Mesh(mugGeo, mugMat);
    mug.position.set(-0.42, 0.86, 0.16);
    deskGroup.add(mug);

    const accentPropMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.48,
    });
    extraMats.push(accentPropMat);
    const propNotebook = new THREE.Mesh(propBoxGeo, accentPropMat);
    propNotebook.position.set(-0.56, 0.825, -0.02);
    propNotebook.rotation.y = 0.18;
    deskGroup.add(propNotebook);

    const chair = buildErgonomicChair();
    chair.position.set(0, 0, -0.48);
    deskGroup.add(chair);

    return { deskGroup, screenMaterials, lampShadeMaterial };
  }

  function buildAvatarMeshes(cfg: ProceduralAvatarConfig): BuiltAvatarMeshes {
    const avatarGroup = new THREE.Group();

    const outfitMat = new THREE.MeshStandardMaterial({
      color: cfg.accentHex,
      roughness: 0.56,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: cfg.skinHex,
      roughness: 0.65,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: cfg.hairHex,
      roughness: 0.72,
    });
    extraMats.push(outfitMat, skinMat, hairMat);

    const torso = new THREE.Mesh(avatarTorsoGeo, outfitMat);
    torso.position.set(0, 0.34, 0);
    torso.castShadow = true;
    avatarGroup.add(torso);

    const collar = new THREE.Mesh(avatarCollarGeo, avatarCollarMat);
    collar.position.set(0, 0.515, 0.01);
    avatarGroup.add(collar);

    const neck = new THREE.Mesh(avatarNeckGeo, skinMat);
    neck.position.set(0, 0.57, 0);
    avatarGroup.add(neck);

    if (cfg.hasTie) {
      const tie = new THREE.Mesh(tieGeo, tieMat);
      tie.position.set(0, 0.36, 0.18);
      avatarGroup.add(tie);
    }

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.79, 0.01);

    const head = new THREE.Mesh(avatarHeadGeo, skinMat);
    head.castShadow = true;
    headGroup.add(head);

    const styleIdx = ((cfg.hairStyle % hairGeos.length) + hairGeos.length) % hairGeos.length;
    const hair = new THREE.Mesh(hairGeos[styleIdx], hairMat);
    if (styleIdx === 0) {
      hair.rotation.x = -0.25;
      hair.position.set(0, 0.02, -0.02);
    } else if (styleIdx === 1) {
      hair.position.set(0, 0.03, -0.04);
    } else if (styleIdx === 2) {
      hair.position.set(0, 0.09, -0.02);
    } else if (styleIdx === 3) {
      hair.rotation.x = -0.2;
      hair.position.set(0, 0.02, -0.02);
      const bun = new THREE.Mesh(hairBunGeo, hairMat);
      bun.position.set(0, 0.25, -0.09);
      headGroup.add(bun);
    } else if (styleIdx === 4) {
      hair.position.set(0, 0.04, -0.03);
      hair.scale.set(1.04, 0.96, 1.02);
    } else {
      // Beret / stylized tilted cap
      hair.position.set(0.03, 0.21, -0.02);
      hair.rotation.z = -0.22;
      hair.rotation.x = -0.1;
    }
    headGroup.add(hair);

    for (const ex of [-0.078, 0.078]) {
      const eye = new THREE.Mesh(avatarEyeGeo, avatarEyeMat);
      eye.position.set(ex, 0.01, 0.215);
      headGroup.add(eye);

      const blush = new THREE.Mesh(avatarBlushGeo, avatarBlushMat);
      blush.scale.set(1.2, 0.7, 0.4);
      blush.position.set(ex * 1.45, -0.045, 0.205);
      headGroup.add(blush);
    }

    if (cfg.includeHeadphones) {
      const band = new THREE.Mesh(sharedHeadphoneBandGeo, sharedHeadphoneBandMat);
      band.position.set(0, 0.03, 0);
      headGroup.add(band);

      for (const sx of [-0.245, 0.245]) {
        const cup = new THREE.Mesh(sharedHeadphoneCupGeo, sharedHeadphoneCupMat);
        cup.rotation.z = Math.PI / 2;
        cup.position.set(sx, 0, 0);
        headGroup.add(cup);
      }
    } else if (cfg.hasGlasses) {
      for (const gx of [-0.078, 0.078]) {
        const lens = new THREE.Mesh(glassLensGeo, glassFrameAvatarMat);
        lens.position.set(gx, 0.012, 0.228);
        headGroup.add(lens);
      }
    }

    avatarGroup.add(headGroup);

    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.22, 0.46, 0.02);
    const leftArm = new THREE.Mesh(avatarArmGeo, outfitMat);
    leftArm.position.set(0, -0.12, 0.08);
    leftArm.rotation.x = -Math.PI / 3.2;
    leftArm.castShadow = true;
    leftArmPivot.add(leftArm);
    avatarGroup.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.22, 0.46, 0.02);
    const rightArm = new THREE.Mesh(avatarArmGeo, outfitMat);
    rightArm.position.set(0, -0.12, 0.08);
    rightArm.rotation.x = -Math.PI / 3.2;
    rightArm.castShadow = true;
    rightArmPivot.add(rightArm);
    avatarGroup.add(rightArmPivot);

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.09, 0.14, 0);
    const leftLeg = new THREE.Mesh(avatarLegGeo, avatarPantsMat);
    leftLeg.position.set(0, -0.1, 0);
    leftLeg.castShadow = true;
    leftLegPivot.add(leftLeg);
    const leftShoe = new THREE.Mesh(avatarShoeGeo, avatarShoeMat);
    leftShoe.position.set(0, -0.22, 0.035);
    leftShoe.castShadow = true;
    leftLegPivot.add(leftShoe);
    avatarGroup.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.09, 0.14, 0);
    const rightLeg = new THREE.Mesh(avatarLegGeo, avatarPantsMat);
    rightLeg.position.set(0, -0.1, 0);
    rightLeg.castShadow = true;
    rightLegPivot.add(rightLeg);
    const rightShoe = new THREE.Mesh(avatarShoeGeo, avatarShoeMat);
    rightShoe.position.set(0, -0.22, 0.035);
    rightShoe.castShadow = true;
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
  }

  function buildServerRack42U(): THREE.Group {
    const rack = new THREE.Group();
    const cabinet = new THREE.Mesh(rackBodyGeo, darkMetalMat);
    cabinet.position.set(0, 1.05, 0);
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    rack.add(cabinet);

    for (let u = 0; u < 8; u += 1) {
      const blade = new THREE.Mesh(rackBladeGeo, metalFrameMat);
      blade.position.set(0, 0.34 + u * 0.21, 0.41);
      rack.add(blade);
    }

    // InstancedMesh cho 16 dải đèn LED server rack 42U
    const leds = new THREE.InstancedMesh(rackLedGeo, rackLedMat, 16);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 16; i += 1) {
      const row = Math.floor(i / 2);
      const col = i % 2;
      dummy.position.set(col === 0 ? -0.24 : -0.16, 0.34 + row * 0.21, 0.445);
      dummy.updateMatrix();
      leds.setMatrixAt(i, dummy.matrix);
    }
    leds.instanceMatrix.needsUpdate = true;
    rack.add(leds);

    return rack;
  }

  function buildSoftboxTripod(): THREE.Group {
    const group = new THREE.Group();

    for (let i = 0; i < 3; i += 1) {
      const angle = (i * Math.PI * 2) / 3;
      const leg = new THREE.Mesh(tripodLegGeo, metalFrameMat);
      leg.position.set(Math.cos(angle) * 0.22, 0.38, Math.sin(angle) * 0.22);
      leg.rotation.z = Math.cos(angle) * 0.46;
      leg.rotation.x = -Math.sin(angle) * 0.46;
      leg.castShadow = true;
      group.add(leg);
    }

    const pole = new THREE.Mesh(tripodPoleGeo, metalFrameMat);
    pole.position.set(0, 1.05, 0);
    pole.castShadow = true;
    group.add(pole);

    const hood = new THREE.Mesh(softboxHoodGeo, darkMetalMat);
    hood.position.set(0, 1.78, 0.08);
    hood.rotation.x = 0.22;
    hood.castShadow = true;
    group.add(hood);

    const face = new THREE.Mesh(softboxFaceGeo, softboxDiffuserMat);
    face.position.set(0, 1.75, 0.225);
    face.rotation.x = 0.22;
    group.add(face);

    return group;
  }

  function buildEasel(): THREE.Group {
    const easel = new THREE.Group();

    const leftLeg = new THREE.Mesh(easelLegGeo, woodEaselMat);
    leftLeg.position.set(-0.28, 0.8, 0.08);
    leftLeg.rotation.z = -0.18;
    leftLeg.rotation.x = -0.1;
    leftLeg.castShadow = true;
    easel.add(leftLeg);

    const rightLeg = new THREE.Mesh(easelLegGeo, woodEaselMat);
    rightLeg.position.set(0.28, 0.8, 0.08);
    rightLeg.rotation.z = 0.18;
    rightLeg.rotation.x = -0.1;
    rightLeg.castShadow = true;
    easel.add(rightLeg);

    const backLeg = new THREE.Mesh(easelLegGeo, woodEaselMat);
    backLeg.position.set(0, 0.78, -0.34);
    backLeg.rotation.x = 0.34;
    easel.add(backLeg);

    const canvasFrame = new THREE.Mesh(easelCanvasGeo, whiteSurfaceMat);
    canvasFrame.position.set(0, 1.18, 0.06);
    canvasFrame.rotation.x = -0.14;
    canvasFrame.castShadow = true;
    easel.add(canvasFrame);

    const artGeo = easelArtGeo.clone();
    const uv = artGeo.attributes.uv;
    uv.setXY(0, 0.02, 0.96);
    uv.setXY(1, 0.48, 0.96);
    uv.setXY(2, 0.02, 0.04);
    uv.setXY(3, 0.48, 0.04);
    uv.needsUpdate = true;
    extraGeos.push(artGeo);

    const artwork = new THREE.Mesh(artGeo, boardsAtlasMat);
    artwork.position.set(0, 1.18, 0.086);
    artwork.rotation.x = -0.14;
    easel.add(artwork);

    return easel;
  }

  function buildWallBoard(
    kind: 'kpi' | 'moodboard' | 'strategy' | 'kanban' | 'qa',
    width: number,
    height: number
  ): THREE.Group {
    const board = new THREE.Group();
    const frameGeo = new RoundedBoxGeometry(width, height, 0.08, 2, 0.025);
    const faceGeo = new THREE.PlaneGeometry(width - 0.16, height - 0.16);
    extraGeos.push(frameGeo, faceGeo);

    const frameColor =
      kind === 'kpi'
        ? '#065f46'
        : kind === 'moodboard'
          ? '#5b21b6'
          : kind === 'qa'
            ? '#047857'
            : '#334155';
    const frameMat = new THREE.MeshStandardMaterial({
      color: frameColor,
      roughness: 0.5,
    });
    extraMats.push(frameMat);

    const frame = new THREE.Mesh(frameGeo, frameMat);
    board.add(frame);

    const uv = faceGeo.attributes.uv;
    if (kind === 'moodboard') {
      uv.setXY(0, 0.01, 0.98);
      uv.setXY(1, 0.49, 0.98);
      uv.setXY(2, 0.01, 0.02);
      uv.setXY(3, 0.49, 0.02);
    } else {
      uv.setXY(0, 0.51, 0.98);
      uv.setXY(1, 0.99, 0.98);
      uv.setXY(2, 0.51, 0.02);
      uv.setXY(3, 0.99, 0.02);
    }
    uv.needsUpdate = true;

    const face = new THREE.Mesh(faceGeo, boardsAtlasMat);
    face.position.set(0, 0, 0.045);
    board.add(face);

    return board;
  }

  const geos: ProceduralDioramaPool['geos'] = {
    hairGeos,
    deskLegGeo,
    deskCrossbarGeo,
    chairSeatGeo,
    chairBackGeo,
    chairArmGeo,
    chairArmPostGeo,
    chairStemGeo,
    chairStarArmGeo,
    chairCasterGeo,
    lampBaseGeo,
    lampStemGeo,
    lampOrbGeo,
    mugGeo,
    keyboardGeo,
    mouseGeo,
    propBoxGeo,
    monitorStandGeo,
    monitorBezelGeo,
    dualBezelGeo,
    monitorBackStripGeo,
    avatarTorsoGeo,
    avatarNeckGeo,
    avatarCollarGeo,
    avatarHeadGeo,
    avatarEyeGeo,
    avatarBlushGeo,
    avatarArmGeo,
    avatarLegGeo,
    avatarShoeGeo,
    glassLensGeo,
    tieGeo,
    sharedHeadphoneBandGeo,
    sharedHeadphoneCupGeo,
    hairBunGeo,
    rackBodyGeo,
    rackBladeGeo,
    rackLedGeo,
    tripodLegGeo,
    tripodPoleGeo,
    softboxHoodGeo,
    softboxFaceGeo,
    easelLegGeo,
    easelCanvasGeo,
    easelArtGeo,
  };

  const ownedResources = new Set<
    THREE.BufferGeometry | THREE.Material | THREE.Texture
  >();
  let poolDisposed = false;

  function collectAllPoolResources(): void {
    Object.values(textures).forEach((tex) => ownedResources.add(tex));
    Object.values(geos).forEach((item) => {
      if (Array.isArray(item)) {
        item.forEach((g) => ownedResources.add(g));
      } else {
        ownedResources.add(item);
      }
    });
    atlasScreenGeoCache.forEach((g) => ownedResources.add(g));
    extraGeos.forEach((g) => ownedResources.add(g));
    Object.values(mats).forEach((m) => ownedResources.add(m));
    extraMats.forEach((m) => ownedResources.add(m));
  }

  function ownsResource(
    resource: THREE.BufferGeometry | THREE.Material | THREE.Texture
  ): boolean {
    collectAllPoolResources();
    return ownedResources.has(resource);
  }

  function dispose(): void {
    if (poolDisposed) return;
    poolDisposed = true;
    collectAllPoolResources();
    ownedResources.forEach((res) => res.dispose());
    atlasScreenGeoCache.clear();
  }

  return {
    textures,
    geos,
    hairGeos,
    mats,
    getAtlasScreenGeo,
    buildErgonomicChair,
    buildStationDesk,
    buildAvatarMeshes,
    buildServerRack42U,
    buildSoftboxTripod,
    buildEasel,
    buildWallBoard,
    ownsResource,
    dispose,
  };
}
