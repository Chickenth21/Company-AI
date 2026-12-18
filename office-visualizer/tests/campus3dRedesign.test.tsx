// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render as renderUi, screen, within } from '@testing-library/react';
import fsSync from 'node:fs';
import path from 'node:path';
import type * as ThreeTypes from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const rafQueue = vi.hoisted(() => ({ callbacks: new Map<number, FrameRequestCallback>(), nextId: 1 }));

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof ThreeTypes>('three');
  const { createMockWebGLRendererClass } = await import('./helpers/taskFixtures');
  return { ...actual, WebGLRenderer: createMockWebGLRendererClass() };
});

vi.mock('three/examples/jsm/controls/OrbitControls.js', async () => {
  const { createMockOrbitControlsClass } = await import('./helpers/taskFixtures');
  return { OrbitControls: createMockOrbitControlsClass() };
});

import * as THREE from 'three';
import { App } from '../src/App';
import { OfficeView2D } from '../src/components/OfficeView2D';
import { ORG_ROSTER } from '../src/data/orgRoster';
import { OfficeEngine } from '../src/scene/OfficeEngine';
import { CAMERA_PRESETS, MEETING_SEATS, OFFICE_ROOMS, ROLE_STATIONS } from '../src/scene/officeLayout';
import type { DebateMessage, TaskSnapshot } from '../src/types/office';
import {
  createMockContainer,
  makeDoc,
  makePointerLikeEvent,
  makeTask as makeBaseTask,
  stepRafQueue,
  stubRafQueue,
} from './helpers/taskFixtures';

const VISUALIZER_ROOT = path.resolve(__dirname, '..');
const CAMPUS_LAYOUT_FILE = path.join(VISUALIZER_ROOT, 'src', 'scene', 'campusLayout.ts');
const PROCEDURAL_DIORAMA_FILE = path.join(VISUALIZER_ROOT, 'src', 'scene', 'proceduralDiorama.ts');

interface CampusLayoutModuleLike {
  CAMPUS_WING_ROOMS?: readonly { id: string; name: string; department?: string }[];
  CAMPUS_ROLE_STATIONS?: readonly { id: string; roomId?: string; baseRole?: string; position3D: readonly [number, number, number] }[];
  getCampusCameraForMember?: (memberId: string) => { position: [number, number, number]; target: [number, number, number] };
}

interface ProceduralPoolLike {
  textures?: Record<string, unknown>;
  geos?: Record<string, unknown>;
  hairGeos?: unknown[];
  buildErgonomicChair?: () => unknown;
  buildStationDesk?: (...args: unknown[]) => unknown;
  buildAvatarMeshes?: (...args: unknown[]) => unknown;
  buildServerRack42U?: () => unknown;
  buildSoftboxTripod?: () => unknown;
  buildEasel?: () => unknown;
  dispose?: () => void;
}

interface EngineInternalLike {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: { render: ReturnType<typeof vi.fn>; domElement: HTMLCanvasElement };
  controls: { removeEventListener: ReturnType<typeof vi.fn> };
  clickableMeshes: THREE.Object3D[];
  clock: THREE.Clock;
  stations: Map<string, { visualState: string; avatarGroup: THREE.Group; tagElement?: HTMLButtonElement }>;
  subAvatars: Map<string, { visualState: string; avatarGroup: THREE.Group }>;
  campusStations?: Map<string, { visualState: string; avatarGroup?: THREE.Group; tagElement?: HTMLButtonElement }>;
}

const makeTask = (overrides: Partial<TaskSnapshot> = {}) =>
  makeBaseTask({ slug: '2026-12-18-campus-redesign', title: '3D Campus Redesign', department: 'Mixed', loopLogs: [], contentHash: 'campus-hash-1', ...overrides });

const makeDebateMsg = (id: string, role: DebateMessage['role'], speakerLabel: string): DebateMessage => ({
  id, round: 1, role, speakerLabel, kind: 'Đề xuất', content: `Ý kiến của ${speakerLabel}`, isConsensus: false,
});

function collectSceneTextures(scene: THREE.Scene): Set<THREE.Texture> {
  const found = new Set<THREE.Texture>();
  const keys = ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'bumpMap', 'normalMap'] as const;
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      if (!mat) continue;
      const rec = mat as unknown as Record<string, unknown>;
      for (const k of keys) if (rec[k] instanceof THREE.Texture) found.add(rec[k] as THREE.Texture);
    }
  });
  return found;
}

describe('3D Campus Redesign (8 Phòng / 18 Vị Trí — AC-01..AC-08 & 10 Bẫy Baseline)', () => {
  let container: HTMLDivElement;
  let engine: OfficeEngine | null = null;

  beforeEach(() => {
    stubRafQueue(rafQueue);
    container = createMockContainer();
    sessionStorage.clear();
  });

  afterEach(() => {
    engine?.dispose();
    engine = null;
    container.remove();
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('AC-01 & Bẫy #5 (R-05): đủ 8 phòng & 18 vị trí phủ 100% ceo + 17 ORG_ROSTER và council-debate tách ghế họp >= 1.1m', async () => {
    expect(fsSync.existsSync(CAMPUS_LAYOUT_FILE)).toBe(true);
    expect(fsSync.existsSync(PROCEDURAL_DIORAMA_FILE)).toBe(true);

    const campusMod = (await import('../src/scene/campusLayout')) as CampusLayoutModuleLike;
    const wingRooms = campusMod.CAMPUS_WING_ROOMS ?? [];
    const wingStations = campusMod.CAMPUS_ROLE_STATIONS ?? [];

    expect(wingRooms).toHaveLength(3);
    expect(OFFICE_ROOMS.length + wingRooms.length).toBe(8);
    expect(wingStations).toHaveLength(12);
    expect(ROLE_STATIONS.length + wingStations.length).toBe(18);

    const actualWingIds = wingStations.map((s) => s.id);
    expect(new Set(actualWingIds).size).toBe(12);
    for (const id of ['council-debate', 'pm', 'researcher', 'marketer', 'creative-director', 'writer', 'designer', 'video-producer', 'critic', 'devops', 'docs', 'systematic-debugging']) {
      expect(actualWingIds).toContain(id);
    }

    const all18Ids = new Set([...ROLE_STATIONS.map((s) => s.id), ...actualWingIds]);
    expect(all18Ids.size).toBe(18);
    expect(all18Ids.has('ceo')).toBe(true);
    for (const member of ORG_ROSTER) expect(all18Ids.has(member.id)).toBe(true);

    const councilStation = wingStations.find((s) => s.id === 'council-debate');
    expect(councilStation).toBeDefined();
    if (councilStation) {
      const [cx, , cz] = councilStation.position3D;
      for (const seat of Object.values(MEETING_SEATS)) {
        expect(Math.hypot(cx - seat.seatPos[0], cz - seat.seatPos[2])).toBeGreaterThanOrEqual(1.1);
      }
      expect(Math.hypot(cx - 8.75, cz - -6.75)).toBeGreaterThanOrEqual(1.1);
      expect(Math.hypot(cx - 9.9, cz - -4.9)).toBeGreaterThanOrEqual(1.1);
    }

    expect(typeof campusMod.getCampusCameraForMember).toBe('function');
    if (campusMod.getCampusCameraForMember) {
      const fallbackCam = campusMod.getCampusCameraForMember('unknown-role');
      expect(fallbackCam.position).toHaveLength(3);
      expect(fallbackCam.target).toHaveLength(3);
    }
  });

  it('AC-02 & Bẫy #1/#3/#9: 0 package mới, >=6 textures, InstancedMesh, 1 DirectionalLight castShadow, 6 kiểu tóc, server rack/softbox/easel, R-08 & jsdom DataTexture sạch stderr', async () => {
    const pkgJson = JSON.parse(fsSync.readFileSync(path.join(VISUALIZER_ROOT, 'package.json'), 'utf8')) as { dependencies?: Record<string, string> };
    expect(Object.keys(pkgJson.dependencies ?? {}).sort()).toEqual(['lucide-react', 'react', 'react-dom', 'react-markdown', 'remark-gfm', 'three']);

    expect(fsSync.existsSync(PROCEDURAL_DIORAMA_FILE)).toBe(true);
    const consoleErrSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const dioramaMod = (await import('../src/scene/proceduralDiorama')) as { createProceduralDioramaPool?: () => ProceduralPoolLike };
    expect(typeof dioramaMod.createProceduralDioramaPool).toBe('function');
    if (dioramaMod.createProceduralDioramaPool) {
      const pool = dioramaMod.createProceduralDioramaPool();
      expect(Object.values(pool.textures ?? {}).filter((t) => t instanceof THREE.Texture).length).toBeGreaterThanOrEqual(6);
      const hairGeos = Array.isArray(pool.hairGeos) ? pool.hairGeos : Array.isArray(pool.geos?.hairGeos) ? pool.geos.hairGeos : [];
      expect(hairGeos.length).toBeGreaterThanOrEqual(6);
      for (const fn of ['buildServerRack42U', 'buildSoftboxTripod', 'buildEasel', 'buildErgonomicChair', 'buildStationDesk', 'buildAvatarMeshes', 'dispose'] as const) {
        expect(typeof pool[fn]).toBe('function');
      }
      pool.dispose?.();
    }

    engine = new OfficeEngine({ container, onSelectRole: vi.fn(), onUserCameraControl: vi.fn() });
    const internal = engine as unknown as EngineInternalLike;
    expect(consoleErrSpy).not.toHaveBeenCalled();
    expect(collectSceneTextures(internal.scene).size).toBeGreaterThanOrEqual(6);

    const instancedMeshes: THREE.InstancedMesh[] = [];
    const shadowLights: THREE.DirectionalLight[] = [];
    let collarMeshCount = 0;
    internal.scene.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) instancedMeshes.push(obj);
      if (obj instanceof THREE.DirectionalLight && obj.castShadow) shadowLights.push(obj);
      if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.CylinderGeometry && Math.abs(obj.geometry.parameters.radiusTop - 0.088) < 0.005) collarMeshCount += 1;
    });
    expect(instancedMeshes.length).toBeGreaterThanOrEqual(1);
    expect(shadowLights).toHaveLength(1);
    expect(collarMeshCount).toBeGreaterThanOrEqual(1);

    const devGroups: THREE.Group[] = [];
    const mainDev = internal.stations.get('dev')?.avatarGroup;
    if (mainDev) devGroups.push(mainDev);
    for (const id of ['dev-1', 'dev-2', 'dev-3']) {
      const sub = internal.subAvatars.get(id)?.avatarGroup;
      if (sub) devGroups.push(sub);
    }
    expect(devGroups).toHaveLength(4);
    const bandGeos = new Set<THREE.BufferGeometry>();
    const cupGeos = new Set<THREE.BufferGeometry>();
    for (const grp of devGroups) {
      grp.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        if (obj.geometry instanceof THREE.TorusGeometry) bandGeos.add(obj.geometry);
        else if (obj.geometry instanceof THREE.CylinderGeometry && Math.abs(obj.geometry.parameters.radiusTop - 0.07) < 0.001) cupGeos.add(obj.geometry);
      });
    }
    expect(bandGeos.size).toBe(1);
    expect(cupGeos.size).toBe(1);
  });

  it('AC-03 & Bẫy #4 (AUD-06): đồng bộ realtime 12 campusStations qua deriveActiveOrgMemberIds và reset về idle khi IDLE/null', () => {
    engine = new OfficeEngine({ container, onSelectRole: vi.fn(), onUserCameraControl: vi.fn() });
    const internal = engine as unknown as EngineInternalLike;

    expect(internal.campusStations).toBeDefined();
    expect(internal.campusStations?.size).toBe(12);
    for (const st of internal.campusStations?.values() ?? []) {
      expect(st.tagElement?.textContent ?? '').not.toMatch(/Architect A|Dev 1|Reviewer ①/);
    }

    engine.updateSceneState({ task: null, selectedRole: 'ceo', meetingRoles: [], speakerRole: null, speakerText: null });
    for (const st of internal.stations.values()) expect(st.visualState).toBe('idle');
    for (const st of internal.campusStations?.values() ?? []) expect(st.visualState).toBe('idle');
    for (const sub of internal.subAvatars.values()) expect(sub.avatarGroup.visible).toBe(false);

    engine.updateSceneState({
      task: makeTask({
        stage: 'DEBATE', department: 'Creative', activeRole: 'architect',
        debateMessages: [
          makeDebateMsg('c1', 'architect', 'Creative Director'), makeDebateMsg('c2', 'dev', 'Writer'),
          makeDebateMsg('c3', 'dev', 'Video Producer'), makeDebateMsg('c4', 'dev', 'Designer'), makeDebateMsg('c5', 'reviewer', 'Critic'),
        ],
      }),
      selectedRole: 'architect', meetingRoles: ['ba', 'architect'], speakerRole: null, speakerText: null,
    });
    for (const id of ['creative-director', 'writer', 'video-producer', 'designer', 'critic']) {
      expect(internal.campusStations?.get(id)?.visualState).not.toBe('idle');
    }
    expect(internal.campusStations?.get('pm')?.visualState).toBe('idle');
    expect(internal.campusStations?.get('devops')?.visualState).toBe('idle');

    engine.updateSceneState({
      task: makeTask({
        slug: '2026-12-18-business', stage: 'BA', department: 'Business', activeRole: 'ba',
        debateMessages: [makeDebateMsg('b1', 'ba', 'PM'), makeDebateMsg('b2', 'ba', 'Market Researcher'), makeDebateMsg('b3', 'dev', 'Growth Marketer')],
      }),
      selectedRole: 'ba', meetingRoles: [], speakerRole: null, speakerText: null,
    });
    for (const id of ['pm', 'researcher', 'marketer']) expect(internal.campusStations?.get(id)?.visualState).not.toBe('idle');

    const opsTask = makeTask({
      slug: '2026-12-18-ops', stage: 'DEV', department: 'Tech', activeRole: 'dev',
      debateMessages: [makeDebateMsg('t1', 'dev', 'DevOps'), makeDebateMsg('t2', 'dev', 'Docs'), makeDebateMsg('t3', 'dev', 'Systematic Debugging')],
    });
    opsTask.documents.council_synthesis = makeDoc('council_synthesis', '01c-council-synthesis.md', true, '# Council Synthesis\n');
    engine.updateSceneState({ task: opsTask, selectedRole: 'dev', meetingRoles: [], speakerRole: null, speakerText: null });
    for (const id of ['council-debate', 'devops', 'docs', 'systematic-debugging']) expect(internal.campusStations?.get(id)?.visualState).not.toBe('idle');

    engine.updateSceneState({ task: makeTask({ slug: '2026-12-18-idle', stage: 'IDLE' }), selectedRole: 'ceo', meetingRoles: [], speakerRole: null, speakerText: null });
    for (const st of internal.stations.values()) expect(st.visualState).toBe('idle');
    for (const st of internal.campusStations?.values() ?? []) expect(st.visualState).toBe('idle');
  });

  it('AC-04: FloatingCameraDock giữ nguyên preset 0..6/Phòng Họp/Auto-Follow/Reset và có campus-zone-group chuyển khu vực', () => {
    renderUi(<App initialViewMode="3d" initialDataMode="demo" />);
    for (let i = 0; i <= 6; i += 1) expect(screen.getByTitle(new RegExp(`Phím tắt ${i}:`, 'i'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Phòng Họp/i })).toBeInTheDocument();
    const autoFollowBtn = screen.getByRole('button', { name: /Auto-Follow/i });
    expect(autoFollowBtn).toBeInTheDocument();
    expect(autoFollowBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Reset/i })).toBeInTheDocument();

    const zoneButtons = within(screen.getByTestId('campus-zone-group')).getAllByRole('button');
    expect(zoneButtons.length).toBeGreaterThanOrEqual(4);
    const targetZoneBtn = zoneButtons.find((btn) => /Sáng tạo|Kinh doanh|Vận hành/i.test(btn.textContent ?? '')) ?? zoneButtons[zoneButtons.length - 1];
    fireEvent.click(targetZoneBtn);
    expect(autoFollowBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it('AC-05: OrgDirectoryModal "Xem trạm" đóng modal, cập nhật InspectorPanel theo baseRole, mở lại phím 0-6 và trả camera riêng từng thành viên', async () => {
    expect(fsSync.existsSync(CAMPUS_LAYOUT_FILE)).toBe(true);
    const campusMod = (await import('../src/scene/campusLayout')) as CampusLayoutModuleLike;
    expect(typeof campusMod.getCampusCameraForMember).toBe('function');
    if (campusMod.getCampusCameraForMember) {
      const marketerCam = campusMod.getCampusCameraForMember('marketer');
      const videoCam = campusMod.getCampusCameraForMember('video-producer');
      const devCorePos = CAMERA_PRESETS[3].position;
      expect(marketerCam.position).not.toEqual(devCorePos);
      expect(videoCam.position).not.toEqual(devCorePos);
      expect(marketerCam.position).not.toEqual(videoCam.position);
    }

    renderUi(<App initialViewMode="3d" initialDataMode="demo" />);
    fireEvent.click(screen.getByTestId('org-directory-btn'));
    const marketerCard = within(screen.getByTestId('org-directory-modal')).getByText(/Growth Marketer/i).closest('article');
    expect(marketerCard).not.toBeNull();
    fireEvent.click(within(marketerCard as HTMLElement).getByRole('button', { name: /Xem trạm/i }));

    expect(screen.queryByTestId('org-directory-modal')).toBeNull();
    expect(document.querySelector('.inspector-panel')?.textContent ?? '').toContain('Full-stack Dev');

    const preset1Btn = screen.getByTitle(/Phím tắt 1:/i);
    fireEvent.keyDown(window, { key: '1' });
    expect(preset1Btn).toHaveAttribute('aria-pressed', 'true');
  });

  it('AC-06 & Bẫy #6/#8: OfficeView2D hiển thị đủ 8 phòng & 18 vị trí (12 .campus-member-card-2d) với 0 <svg>/0 <line>, giữ 2 Đang họp & 6 meeting grid', () => {
    const { container, rerender } = renderUi(<OfficeView2D task={null} selectedRole="ceo" meetingRoles={['ba', 'architect']} onSelectRole={vi.fn()} />);
    expect(container.querySelectorAll('svg')).toHaveLength(0);
    expect(container.querySelectorAll('line')).toHaveLength(0);
    for (const roomName of ['Phòng Giám Đốc', 'Phòng Họp', 'Phòng BA & Kiến Trúc', 'Phòng Phát Triển', 'Phòng Kiểm Định']) {
      expect(screen.getByText(roomName)).toBeInTheDocument();
    }
    expect(container.querySelectorAll('.room-zone-2d').length).toBeGreaterThanOrEqual(8);
    expect(container.querySelectorAll('.station-card-2d')).toHaveLength(6);
    const campusCardsIdle = container.querySelectorAll('.campus-member-card-2d');
    expect(campusCardsIdle).toHaveLength(12);
    expect(Array.from(campusCardsIdle).every((el) => /Trực chiến/i.test(el.textContent ?? ''))).toBe(true);
    expect(screen.getAllByText('Đang họp')).toHaveLength(2);

    const activeTask = makeTask({
      stage: 'DEBATE', department: 'Creative',
      debateMessages: [makeDebateMsg('m1', 'architect', 'Creative Director'), makeDebateMsg('m2', 'dev', 'Writer')],
    });
    activeTask.documents.council_synthesis = makeDoc('council_synthesis', '01c-council-synthesis.md', true, '# Council\n');
    rerender(<OfficeView2D task={activeTask} selectedRole="architect" meetingRoles={['ba', 'architect']} onSelectRole={vi.fn()} />);
    const campusCardsActive = container.querySelectorAll('.campus-member-card-2d');
    expect(campusCardsActive).toHaveLength(12);
    expect(Array.from(campusCardsActive).some((el) => /Đang tham gia/i.test(el.textContent ?? ''))).toBe(true);

    rerender(<OfficeView2D task={null} selectedRole="ceo" meetingRoles={['ceo', 'ba', 'architect', 'dev', 'reviewer', 'tester']} onSelectRole={vi.fn()} />);
    expect(screen.getByTestId('meeting-room-grid-2d').querySelectorAll('.station-card-2d.in-meeting')).toHaveLength(6);
  });

  it('AC-07 & Bẫy #2/#10: giữ Idle Throttle <= 2 render sau 1200ms, raycast R-01 không che, và dispose() sạch texture/InstancedMesh/shadow.map/scene', () => {
    let nowMs = 100;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    const onSelectRole = vi.fn();
    engine = new OfficeEngine({ container, onSelectRole, onUserCameraControl: vi.fn() });
    const internal = engine as unknown as EngineInternalLike;
    vi.spyOn(internal.clock, 'getDelta').mockReturnValue(0.025);

    engine.updateSceneState({ task: null, selectedRole: 'ceo', meetingRoles: [], speakerRole: null, speakerText: null });
    stepRafQueue(rafQueue, 200, 2);
    expect(internal.clickableMeshes.every((obj) => obj.visible)).toBe(true);

    nowMs = 2000;
    internal.renderer.render.mockClear();
    for (let i = 0; i < 8; i += 1) {
      nowMs += 25;
      stepRafQueue(rafQueue, nowMs, 1);
    }
    expect(internal.renderer.render.mock.calls.length).toBeLessThanOrEqual(2);

    engine.updateSceneState({ task: makeTask({ stage: 'BA', activeRole: 'ba' }), selectedRole: 'ba', meetingRoles: [], speakerRole: null, speakerText: null });
    internal.scene.updateMatrixWorld(true);
    internal.camera.updateMatrixWorld(true);

    const ndc = new THREE.Vector3(8.45, 0.85, 1.3).project(internal.camera);
    const clientX = ((ndc.x + 1) / 2) * 800;
    const clientY = ((-ndc.y + 1) / 2) * 600;
    const canvas = internal.renderer.domElement;

    vi.spyOn(performance, 'now').mockReturnValue(2500);
    canvas.dispatchEvent(makePointerLikeEvent('pointermove', clientX, clientY));
    expect(canvas.style.cursor).toBe('grab');
    canvas.dispatchEvent(makePointerLikeEvent('pointerdown', clientX, clientY));
    canvas.dispatchEvent(makePointerLikeEvent('pointerup', clientX, clientY));
    expect(onSelectRole).not.toHaveBeenCalled();

    const parallelReview = makeTask({ stage: 'REVIEW', activeRole: 'reviewer' });
    parallelReview.documents.review_report = makeDoc('review_report', '03-review-report.md', true, '- **Chế độ:** `3 góc song song`\n');
    engine.updateSceneState({ task: parallelReview, selectedRole: 'ba', meetingRoles: [], speakerRole: null, speakerText: null });
    internal.scene.updateMatrixWorld(true);

    vi.spyOn(performance, 'now').mockReturnValue(2600);
    canvas.dispatchEvent(makePointerLikeEvent('pointermove', clientX, clientY));
    expect(canvas.style.cursor).toBe('pointer');
    canvas.dispatchEvent(makePointerLikeEvent('pointerdown', clientX, clientY));
    canvas.dispatchEvent(makePointerLikeEvent('pointerup', clientX, clientY));
    expect(onSelectRole).toHaveBeenCalledWith('reviewer');

    const textureSpies = Array.from(collectSceneTextures(internal.scene)).map((tex) => vi.spyOn(tex, 'dispose'));
    expect(textureSpies.length).toBeGreaterThanOrEqual(6);

    const instancedSpies: Array<ReturnType<typeof vi.spyOn>> = [];
    const shadowDisposeSpy = vi.fn();
    internal.scene.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) instancedSpies.push(vi.spyOn(obj, 'dispose'));
      if (obj instanceof THREE.DirectionalLight && obj.castShadow) {
        (obj.shadow as unknown as { map: { dispose: () => void } }).map = { dispose: shadowDisposeSpy };
      }
    });
    expect(instancedSpies.length).toBeGreaterThanOrEqual(1);

    engine.dispose();
    engine = null;
    expect(shadowDisposeSpy).toHaveBeenCalledTimes(1);
    for (const spy of textureSpies) expect(spy).toHaveBeenCalled();
    for (const spy of instancedSpies) expect(spy).toHaveBeenCalled();
    const removedEvents = internal.controls.removeEventListener.mock.calls.map((c) => c[0]);
    expect(removedEvents).toContain('start');
    expect(removedEvents).toContain('change');
    expect(removedEvents).toContain('end');
    expect(internal.scene.children).toHaveLength(0);
  });

  it('AC-08 & Bẫy #7: bảo toàn officeLayout.ts (5 phòng/6 trạm), tokens.css sạch, và OfficeViewport3D dùng optional chaining', () => {
    expect(OFFICE_ROOMS).toHaveLength(5);
    expect(ROLE_STATIONS).toHaveLength(6);
    expect(fsSync.readFileSync(path.join(VISUALIZER_ROOT, 'src', 'styles', 'tokens.css'), 'utf8')).not.toMatch(/campus|department|backdrop-filter/i);
    expect(fsSync.readFileSync(path.join(VISUALIZER_ROOT, 'src', 'components', 'OfficeViewport3D.tsx'), 'utf8')).toMatch(/engineRef\.current\?\.(focusCampusZone|focusMember|focusCameraTarget)\?\./);
  });
});
