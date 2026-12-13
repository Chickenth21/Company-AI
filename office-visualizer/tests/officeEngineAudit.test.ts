// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ThreeTypes from 'three';
import type { TaskSnapshot } from '../src/types/office';

const rafQueue = vi.hoisted(() => ({
  callbacks: new Map<number, FrameRequestCallback>(),
  nextId: 1,
}));

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof ThreeTypes>('three');
  class MockWebGLRenderer {
    readonly domElement: HTMLCanvasElement;
    readonly shadowMap = { enabled: false, type: 0 };
    toneMapping = 0;
    toneMappingExposure = 1;
    readonly dispose = vi.fn();
    readonly forceContextLoss = vi.fn();
    readonly render = vi.fn();
    readonly setPixelRatio = vi.fn();
    readonly setSize = vi.fn();

    constructor() {
      this.domElement = document.createElement('canvas');
      this.domElement.getBoundingClientRect = () =>
        ({
          left: 0,
          top: 0,
          width: 800,
          height: 600,
          right: 800,
          bottom: 600,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        }) as DOMRect;
    }
  }
  return {
    ...actual,
    WebGLRenderer: MockWebGLRenderer,
  };
});

vi.mock('three/examples/jsm/controls/OrbitControls.js', () => {
  return {
    OrbitControls: class MockOrbitControls {
      enableDamping = false;
      dampingFactor = 0;
      maxPolarAngle = 0;
      minDistance = 0;
      maxDistance = 0;
      target = {
        x: 0,
        y: 0,
        z: 0,
        set(x: number, y: number, z: number) {
          this.x = x;
          this.y = y;
          this.z = z;
        },
        lerp(v: { x: number; y: number; z: number }, alpha: number) {
          this.x += (v.x - this.x) * alpha;
          this.y += (v.y - this.y) * alpha;
          this.z += (v.z - this.z) * alpha;
        },
        distanceTo(v: { x: number; y: number; z: number }) {
          return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z);
        },
      };
      addEventListener = vi.fn();
      removeEventListener = vi.fn();
      update = vi.fn();
      dispose = vi.fn();
    },
  };
});

import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { OfficeEngine } from '../src/scene/OfficeEngine';

function makeDoc(
  key: TaskSnapshot['documents']['status']['key'],
  fileName: string,
  exists = false,
  content = ''
) {
  return { key, fileName, exists, content, updatedAt: null };
}

function makeTask(overrides: Partial<TaskSnapshot> = {}): TaskSnapshot {
  return {
    slug: '2026-12-14-3d-audit',
    title: '3D Audit',
    flow: 'Full Flow',
    stage: 'DEV',
    gate1Approved: true,
    gate2Approved: true,
    loopCount: 0,
    maxLoops: 3,
    activeRole: 'dev',
    isReworkActive: false,
    loopLogs: [],
    debateMessages: [],
    debateParticipants: ['ba', 'architect'],
    debateResolved: true,
    documents: {
      status: makeDoc('status', 'status.md', true, '- **Luồng:** `Full Flow`\n'),
      brd: makeDoc('brd', '01-brd.md', true, '# BRD'),
      debate_log: makeDoc('debate_log', '01b-debate-log.md', false, ''),
      tech_spec: makeDoc('tech_spec', '02-tech-spec.md', false, ''),
      dev_handoff: makeDoc('dev_handoff', '02b-dev-handoff.md', false, ''),
      review_report: makeDoc('review_report', '03-review-report.md', false, ''),
      test_report: makeDoc('test_report', '04-test-report.md', false, ''),
      escalation_report: makeDoc('escalation_report', '05-escalation-report.md', false, ''),
    },
    activities: [],
    parseWarnings: [],
    updatedAt: '2026-12-14T10:00:00.000Z',
    contentHash: 'hash-3d',
    ...overrides,
  };
}

function makePointerLikeEvent(type: string, clientX: number, clientY: number): Event {
  const evt = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX,
    clientY,
  });
  return evt;
}

describe('OfficeEngine Audit Regression (AUD-05, AUD-06, AUD-07, AUD-15)', () => {
  let container: HTMLDivElement;
  let engine: OfficeEngine | null = null;

  beforeEach(() => {
    rafQueue.callbacks.clear();
    rafQueue.nextId = 1;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      const id = rafQueue.nextId++;
      rafQueue.callbacks.set(id, cb);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      rafQueue.callbacks.delete(id);
    });
    container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 800, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 600, configurable: true });
    document.body.appendChild(container);
  });

  afterEach(() => {
    engine?.dispose();
    engine = null;
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('AUD-05: OfficeEngine reset pointerDownPos khi pointerleave/pointercancel để không liệt hover raycast', () => {
    engine = new OfficeEngine({
      container,
      onSelectRole: vi.fn(),
      onUserCameraControl: vi.fn(),
    });

    const engineInternal = engine as unknown as {
      renderer: { domElement: HTMLCanvasElement };
      raycaster: THREE.Raycaster;
    };
    const canvas = engineInternal.renderer.domElement;
    const raySpy = vi.spyOn(engineInternal.raycaster, 'intersectObjects');
    let nowMs = 100;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    // 1. Nhấn chuột xuống và kéo rời canvas (pointerleave) -> pointerDownPos phải bị reset
    canvas.dispatchEvent(makePointerLikeEvent('pointerdown', 100, 100));
    canvas.dispatchEvent(makePointerLikeEvent('pointermove', 120, 120));
    expect(raySpy).not.toHaveBeenCalled();

    canvas.dispatchEvent(makePointerLikeEvent('pointerleave', 0, 0));
    nowMs += 50;
    canvas.dispatchEvent(makePointerLikeEvent('pointermove', 200, 200));
    expect(raySpy).toHaveBeenCalledTimes(1);

    // 2. Nhấn chuột xuống rồi bị pointercancel -> pointerDownPos cũng phải bị reset
    canvas.dispatchEvent(makePointerLikeEvent('pointerdown', 100, 100));
    canvas.dispatchEvent(new Event('pointercancel', { bubbles: true }));
    nowMs += 50;
    canvas.dispatchEvent(makePointerLikeEvent('pointermove', 220, 220));
    expect(raySpy).toHaveBeenCalledTimes(2);
  });

  it('AUD-06 & AUD-07: OfficeEngine dùng shared pool, giải phóng shadow.map + scene.clear() khi dispose() và bật/tắt sub-avatar đúng', () => {
    engine = new OfficeEngine({
      container,
      onSelectRole: vi.fn(),
      onUserCameraControl: vi.fn(),
    });

    const engineInternal = engine as unknown as {
      scene: THREE.Scene;
    };
    const scene = engineInternal.scene;

    // Task đơn -> các sub-avatar ẩn mặc định (visible = false)
    engine.updateSceneState({
      task: makeTask(),
      selectedRole: 'dev',
      meetingRoles: [],
      speakerRole: null,
      speakerText: null,
    });

    const labelButtonsIdle = Array.from(container.querySelectorAll('button')).map(
      (b) => b.textContent ?? ''
    );
    expect(labelButtonsIdle.some((t) => /Architect A|Dev 1|Reviewer ①/.test(t))).toBe(
      false
    );

    // Task #doall + Review 3 góc -> bật các sub-avatar tương ứng
    const doAllTask = makeTask({
      stage: 'DEV',
      activeRole: 'dev',
    });
    doAllTask.documents.status = makeDoc(
      'status',
      'status.md',
      true,
      '- **Luồng:** `Full Flow (Đa Phương Án)`\n'
    );
    doAllTask.documents.tech_spec = makeDoc(
      'tech_spec',
      '02-tech-spec.md',
      true,
      '### Allowed Files\n1. `a.ts`\n2. `b.ts`\n3. `c.ts`\n4. `d.ts`\n\nDev 1, Dev 2, Dev 3\n'
    );
    doAllTask.documents.debate_log = makeDoc(
      'debate_log',
      '01b-debate-log.md',
      true,
      '- **[Architect A]** `Đề xuất`: A\n- **[Architect B]** `Đề xuất`: B\n'
    );
    doAllTask.documents.review_report = makeDoc(
      'review_report',
      '03-review-report.md',
      true,
      'Chế độ: 3 góc song song\nReviewer ①, Reviewer ②, Reviewer ③\n'
    );
    doAllTask.documents.test_report = makeDoc(
      'test_report',
      '04-test-report.md',
      true,
      '## 0. Test Plan (Viết trước khi Dev code)\n'
    );

    engine.updateSceneState({
      task: doAllTask,
      selectedRole: 'dev',
      meetingRoles: [],
      speakerRole: null,
      speakerText: null,
    });

    const findSubAvatarLabels = (): CSS2DObject[] => {
      const found: CSS2DObject[] = [];
      scene.traverse((obj) => {
        if (obj instanceof CSS2DObject) {
          const text = obj.element?.textContent ?? '';
          if (/Architect [AB]|Dev [123]|Reviewer [①②③]/.test(text)) {
            found.push(obj);
          }
        }
      });
      return found;
    };

    const isEffectivelyVisible = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    };

    const subLabels = findSubAvatarLabels();
    expect(subLabels.length).toBeGreaterThanOrEqual(8);
    expect(subLabels.some((n) => isEffectivelyVisible(n))).toBe(true);

    // Chuyển lại task đơn -> sub-avatars phải tắt visible = false
    engine.updateSceneState({
      task: makeTask({ slug: 'single-again' }),
      selectedRole: 'dev',
      meetingRoles: [],
      speakerRole: null,
      speakerText: null,
    });
    expect(findSubAvatarLabels().every((n) => !isEffectivelyVisible(n))).toBe(true);

    // Kiểm tra shared pool: số lượng Geometry riêng biệt giữa các avatar & vách kính được tái sử dụng (ít hơn tổng số Mesh)
    const meshGeometries = new Set<THREE.BufferGeometry>();
    let meshCount = 0;
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        meshCount += 1;
        meshGeometries.add(obj.geometry);
      }
    });
    expect(meshCount).toBeGreaterThan(meshGeometries.size);

    // AUD-07: Gắn spy lên DirectionalLight shadow.map -> dispose() phải giải phóng shadow.map và gọi scene.clear()
    const shadowDisposeSpy = vi.fn();
    let attachedShadowLight = false;
    scene.traverse((obj) => {
      if (obj instanceof THREE.DirectionalLight && obj.castShadow) {
        (obj.shadow as unknown as { map: { dispose: () => void } }).map = {
          dispose: shadowDisposeSpy,
        };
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
      const localContainer = document.createElement('div');
      Object.defineProperty(localContainer, 'clientWidth', { value: 800 });
      Object.defineProperty(localContainer, 'clientHeight', { value: 600 });
      document.body.appendChild(localContainer);

      const eng = new OfficeEngine({
        container: localContainer,
        onSelectRole: vi.fn(),
        onUserCameraControl: vi.fn(),
      });
      const internal = eng as unknown as {
        camera: THREE.PerspectiveCamera;
        clock: THREE.Clock;
      };
      const getDeltaSpy = vi.spyOn(internal.clock, 'getDelta');

      eng.focusPreset(1);
      for (const dt of deltas) {
        getDeltaSpy.mockReturnValueOnce(dt);
        const pending = Array.from(rafQueue.callbacks.entries());
        rafQueue.callbacks.clear();
        for (const [, cb] of pending) {
          cb(performance.now());
        }
      }
      const xAfter = internal.camera.position.x;
      eng.dispose();
      localContainer.remove();
      return xAfter;
    };

    // 2 frame 15ms phải cho kết quả xấp xỉ 1 frame 30ms (độc lập FPS nhờ 1 - exp(-k * delta))
    const xTwoSmallFrames = runFrames([0.015, 0.015]);
    const xOneLargeFrame = runFrames([0.03]);
    expect(Math.abs(xTwoSmallFrames - xOneLargeFrame)).toBeLessThan(0.01);
  });

  it('R-01: sub-avatar ẩn (visible=false) không được bắt hover/click raycast ở task đơn, chỉ bắt khi visible=true', () => {
    const onSelectRole = vi.fn();
    engine = new OfficeEngine({
      container,
      onSelectRole,
      onUserCameraControl: vi.fn(),
    });

    const engineInternal = engine as unknown as {
      renderer: { domElement: HTMLCanvasElement };
      camera: THREE.PerspectiveCamera;
      scene: THREE.Scene;
      clickableMeshes: THREE.Object3D[];
    };
    const canvas = engineInternal.renderer.domElement;

    // Task đơn -> các sub-avatar bị ẩn (visible = false) và không có mesh ẩn trong clickableMeshes
    engine.updateSceneState({
      task: makeTask({ stage: 'BA', activeRole: 'ba' }),
      selectedRole: 'ba',
      meetingRoles: [],
      speakerRole: null,
      speakerText: null,
    });
    engineInternal.scene.updateMatrixWorld(true);
    engineInternal.camera.updateMatrixWorld(true);

    expect(engineInternal.clickableMeshes.every((obj) => obj.visible)).toBe(true);

    // Chiếu vị trí tâm sub-avatar Reviewer ② ([8.45, 0.85, 1.3] — không bị bàn gốc che) lên canvas 800x600
    const ndc = new THREE.Vector3(8.45, 0.85, 1.3).project(engineInternal.camera);
    const clientX = ((ndc.x + 1) / 2) * 800;
    const clientY = ((-ndc.y + 1) / 2) * 600;

    vi.spyOn(performance, 'now').mockReturnValue(500);
    canvas.dispatchEvent(makePointerLikeEvent('pointermove', clientX, clientY));
    expect(canvas.style.cursor).toBe('grab');

    canvas.dispatchEvent(makePointerLikeEvent('pointerdown', clientX, clientY));
    canvas.dispatchEvent(makePointerLikeEvent('pointerup', clientX, clientY));
    expect(onSelectRole).not.toHaveBeenCalled();

    // Bật Review 3 góc -> sub-avatar Reviewer ② hiện (visible = true) -> cùng tọa độ phải bắt được hover & click
    const parallelReviewTask = makeTask({ stage: 'REVIEW', activeRole: 'reviewer' });
    parallelReviewTask.documents.review_report = makeDoc(
      'review_report',
      '03-review-report.md',
      true,
      '- **Chế độ:** `3 góc song song`\n'
    );
    engine.updateSceneState({
      task: parallelReviewTask,
      selectedRole: 'ba',
      meetingRoles: [],
      speakerRole: null,
      speakerText: null,
    });
    engineInternal.scene.updateMatrixWorld(true);

    vi.spyOn(performance, 'now').mockReturnValue(600);
    canvas.dispatchEvent(makePointerLikeEvent('pointermove', clientX, clientY));
    expect(canvas.style.cursor).toBe('pointer');

    canvas.dispatchEvent(makePointerLikeEvent('pointerdown', clientX, clientY));
    canvas.dispatchEvent(makePointerLikeEvent('pointerup', clientX, clientY));
    expect(onSelectRole).toHaveBeenCalledWith('reviewer');
  });
});
