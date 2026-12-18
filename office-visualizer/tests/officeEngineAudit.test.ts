// @vitest-environment jsdom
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
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { OfficeEngine } from '../src/scene/OfficeEngine';
import type { TaskSnapshot } from '../src/types/office';
import { createMockContainer, makeDoc, makePointerLikeEvent, makeTask as makeBaseTask, stubRafQueue } from './helpers/taskFixtures';

const makeTask = (overrides: Partial<TaskSnapshot> = {}) =>
  makeBaseTask({
    slug: '2026-12-14-3d-audit',
    title: '3D Audit',
    loopLogs: [],
    updatedAt: '2026-12-14T10:00:00.000Z',
    contentHash: 'hash-3d',
    documents: {
      ...makeBaseTask().documents,
      status: makeDoc('status', 'status.md', true, '- **Luồng:** `Full Flow`\n', null),
      brd: makeDoc('brd', '01-brd.md', true, '# BRD', null),
    },
    ...overrides,
  });

describe('OfficeEngine Audit Regression (AUD-05, AUD-06, AUD-07, AUD-15)', () => {
  let container: HTMLDivElement;
  let engine: OfficeEngine | null = null;

  beforeEach(() => {
    stubRafQueue(rafQueue);
    container = createMockContainer();
  });

  afterEach(() => {
    engine?.dispose();
    engine = null;
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('AUD-05: OfficeEngine reset pointerDownPos khi pointerleave/pointercancel để không liệt hover raycast', () => {
    engine = new OfficeEngine({ container, onSelectRole: vi.fn(), onUserCameraControl: vi.fn() });
    const engineInternal = engine as unknown as { renderer: { domElement: HTMLCanvasElement }; raycaster: THREE.Raycaster };
    const canvas = engineInternal.renderer.domElement;
    const raySpy = vi.spyOn(engineInternal.raycaster, 'intersectObjects');
    let nowMs = 100;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    canvas.dispatchEvent(makePointerLikeEvent('pointerdown', 100, 100));
    canvas.dispatchEvent(makePointerLikeEvent('pointermove', 120, 120));
    expect(raySpy).not.toHaveBeenCalled();

    canvas.dispatchEvent(makePointerLikeEvent('pointerleave', 0, 0));
    nowMs += 50;
    canvas.dispatchEvent(makePointerLikeEvent('pointermove', 200, 200));
    expect(raySpy).toHaveBeenCalledTimes(1);

    canvas.dispatchEvent(makePointerLikeEvent('pointerdown', 100, 100));
    canvas.dispatchEvent(new Event('pointercancel', { bubbles: true }));
    nowMs += 50;
    canvas.dispatchEvent(makePointerLikeEvent('pointermove', 220, 220));
    expect(raySpy).toHaveBeenCalledTimes(2);
  });

  it('AUD-06 & AUD-07: OfficeEngine dùng shared pool, giải phóng shadow.map + scene.clear() khi dispose() và bật/tắt sub-avatar đúng', () => {
    engine = new OfficeEngine({ container, onSelectRole: vi.fn(), onUserCameraControl: vi.fn() });
    const { scene } = engine as unknown as { scene: THREE.Scene };

    engine.updateSceneState({ task: makeTask(), selectedRole: 'dev', meetingRoles: [], speakerRole: null, speakerText: null });
    const labelButtonsIdle = Array.from(container.querySelectorAll('button')).map((b) => b.textContent ?? '');
    expect(labelButtonsIdle.some((t) => /Architect A|Dev 1|Reviewer ①/.test(t))).toBe(false);

    const doAllTask = makeTask({ stage: 'DEV', activeRole: 'dev' });
    doAllTask.documents.status = makeDoc('status', 'status.md', true, '- **Luồng:** `Full Flow (Đa Phương Án)`\n');
    doAllTask.documents.tech_spec = makeDoc('tech_spec', '02-tech-spec.md', true, '### Allowed Files\n1. `a.ts`\n2. `b.ts`\n3. `c.ts`\n4. `d.ts`\n\nDev 1, Dev 2, Dev 3\n');
    doAllTask.documents.debate_log = makeDoc('debate_log', '01b-debate-log.md', true, '- **[Architect A]** `Đề xuất`: A\n- **[Architect B]** `Đề xuất`: B\n');
    doAllTask.documents.review_report = makeDoc('review_report', '03-review-report.md', true, 'Chế độ: 3 góc song song\nReviewer ①, Reviewer ②, Reviewer ③\n');
    doAllTask.documents.test_report = makeDoc('test_report', '04-test-report.md', true, '## 0. Test Plan (Viết trước khi Dev code)\n');
    engine.updateSceneState({ task: doAllTask, selectedRole: 'dev', meetingRoles: [], speakerRole: null, speakerText: null });

    const findSubAvatarLabels = (): CSS2DObject[] => {
      const found: CSS2DObject[] = [];
      scene.traverse((obj) => {
        if (obj instanceof CSS2DObject && /Architect [AB]|Dev [123]|Reviewer [①②③]/.test(obj.element?.textContent ?? '')) found.push(obj);
      });
      return found;
    };
    const isEffectivelyVisible = (obj: THREE.Object3D): boolean => {
      for (let cur: THREE.Object3D | null = obj; cur; cur = cur.parent) if (!cur.visible) return false;
      return true;
    };

    const subLabels = findSubAvatarLabels();
    expect(subLabels.length).toBeGreaterThanOrEqual(8);
    expect(subLabels.some((n) => isEffectivelyVisible(n))).toBe(true);

    engine.updateSceneState({ task: makeTask({ slug: 'single-again' }), selectedRole: 'dev', meetingRoles: [], speakerRole: null, speakerText: null });
    expect(findSubAvatarLabels().every((n) => !isEffectivelyVisible(n))).toBe(true);

    const meshGeometries = new Set<THREE.BufferGeometry>();
    let meshCount = 0;
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) { meshCount += 1; meshGeometries.add(obj.geometry); }
    });
    expect(meshCount).toBeGreaterThan(meshGeometries.size);

    const shadowDisposeSpy = vi.fn();
    let attachedShadowLight = false;
    scene.traverse((obj) => {
      if (obj instanceof THREE.DirectionalLight && obj.castShadow) {
        (obj.shadow as unknown as { map: { dispose: () => void } }).map = { dispose: shadowDisposeSpy };
        attachedShadowLight = true;
      }
    });
    expect(attachedShadowLight).toBe(true);

    engine.dispose();
    engine = null;
    expect(shadowDisposeSpy).toHaveBeenCalledTimes(1);
    expect(scene.children).toHaveLength(0);
  });

  it('AUD-15: Camera lerp theo delta ổn định độc lập FPS', () => {
    const runFrames = (deltas: number[]): number => {
      const localContainer = createMockContainer();
      const eng = new OfficeEngine({ container: localContainer, onSelectRole: vi.fn(), onUserCameraControl: vi.fn() });
      const internal = eng as unknown as { camera: THREE.PerspectiveCamera; clock: THREE.Clock };
      const getDeltaSpy = vi.spyOn(internal.clock, 'getDelta');
      eng.focusPreset(1);
      for (const dt of deltas) {
        getDeltaSpy.mockReturnValueOnce(dt);
        const pending = Array.from(rafQueue.callbacks.entries());
        rafQueue.callbacks.clear();
        for (const [, cb] of pending) cb(performance.now());
      }
      const xAfter = internal.camera.position.x;
      eng.dispose();
      localContainer.remove();
      return xAfter;
    };
    expect(Math.abs(runFrames([0.015, 0.015]) - runFrames([0.03]))).toBeLessThan(0.01);
  });

  it('R-01: sub-avatar ẩn (visible=false) không được bắt hover/click raycast ở task đơn, chỉ bắt khi visible=true', () => {
    const onSelectRole = vi.fn();
    engine = new OfficeEngine({ container, onSelectRole, onUserCameraControl: vi.fn() });
    const internal = engine as unknown as {
      renderer: { domElement: HTMLCanvasElement };
      camera: THREE.PerspectiveCamera;
      scene: THREE.Scene;
      clickableMeshes: THREE.Object3D[];
    };
    const canvas = internal.renderer.domElement;

    engine.updateSceneState({ task: makeTask({ stage: 'BA', activeRole: 'ba' }), selectedRole: 'ba', meetingRoles: [], speakerRole: null, speakerText: null });
    internal.scene.updateMatrixWorld(true);
    internal.camera.updateMatrixWorld(true);
    expect(internal.clickableMeshes.every((obj) => obj.visible)).toBe(true);

    const ndc = new THREE.Vector3(8.45, 0.85, 1.3).project(internal.camera);
    const clientX = ((ndc.x + 1) / 2) * 800;
    const clientY = ((-ndc.y + 1) / 2) * 600;

    vi.spyOn(performance, 'now').mockReturnValue(500);
    canvas.dispatchEvent(makePointerLikeEvent('pointermove', clientX, clientY));
    expect(canvas.style.cursor).toBe('grab');
    canvas.dispatchEvent(makePointerLikeEvent('pointerdown', clientX, clientY));
    canvas.dispatchEvent(makePointerLikeEvent('pointerup', clientX, clientY));
    expect(onSelectRole).not.toHaveBeenCalled();

    const parallelReviewTask = makeTask({ stage: 'REVIEW', activeRole: 'reviewer' });
    parallelReviewTask.documents.review_report = makeDoc('review_report', '03-review-report.md', true, '- **Chế độ:** `3 góc song song`\n');
    engine.updateSceneState({ task: parallelReviewTask, selectedRole: 'ba', meetingRoles: [], speakerRole: null, speakerText: null });
    internal.scene.updateMatrixWorld(true);

    vi.spyOn(performance, 'now').mockReturnValue(600);
    canvas.dispatchEvent(makePointerLikeEvent('pointermove', clientX, clientY));
    expect(canvas.style.cursor).toBe('pointer');
    canvas.dispatchEvent(makePointerLikeEvent('pointerdown', clientX, clientY));
    canvas.dispatchEvent(makePointerLikeEvent('pointerup', clientX, clientY));
    expect(onSelectRole).toHaveBeenCalledWith('reviewer');
  });
});
