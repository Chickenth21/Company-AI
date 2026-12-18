import { vi } from 'vitest';
import type { CoreDocumentKey, DocumentKey, TaskDocument, TaskSnapshot, TasksPayload } from '../../src/types/office';

export function makeDoc(
  key: string,
  fileName: string,
  exists = false,
  content = '',
  updatedAt: string | null = exists ? '2026-12-18T12:00:00.000Z' : null
): TaskDocument {
  return { key: key as DocumentKey, fileName, exists, content, updatedAt };
}

export function makeTask(overrides: Partial<TaskSnapshot> = {}): TaskSnapshot {
  const empty = (key: CoreDocumentKey, fileName: string) => makeDoc(key, fileName, false, '', null);
  return {
    slug: '2026-12-18-sample',
    title: 'Sample Task',
    flow: 'Full Flow',
    stage: 'DEV',
    gate1Approved: true,
    gate2Approved: true,
    loopCount: 0,
    maxLoops: 3,
    activeRole: 'dev',
    isReworkActive: false,
    loopLogs: [
      { loop: '1/3', reviewerResult: '-', testerResult: '-', note: '-' },
      { loop: '2/3', reviewerResult: '-', testerResult: '-', note: '-' },
      { loop: '3/3', reviewerResult: '-', testerResult: '-', note: '-' },
    ],
    debateMessages: [],
    debateParticipants: ['ba', 'architect'],
    debateResolved: true,
    documents: {
      status: makeDoc('status', 'status.md', true, '- **Task:** `Sample`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `DEV`\n- **Vòng kiểm định:** `0/3`\n'),
      brd: empty('brd', '01-brd.md'),
      debate_log: empty('debate_log', '01b-debate-log.md'),
      tech_spec: empty('tech_spec', '02-tech-spec.md'),
      dev_handoff: empty('dev_handoff', '02b-dev-handoff.md'),
      review_report: empty('review_report', '03-review-report.md'),
      test_report: empty('test_report', '04-test-report.md'),
      escalation_report: empty('escalation_report', '05-escalation-report.md'),
    },
    activities: [],
    parseWarnings: [],
    updatedAt: '2026-12-18T12:00:00.000Z',
    contentHash: 'hash-sample',
    ...overrides,
  };
}

export function makeJsonResponse(data: unknown, ok = true): Response {
  return { ok, json: async () => data } as Response;
}

type ListenerFn = (event: MessageEvent<string>) => void;

export class MockEventSource {
  static instances: MockEventSource[] = [];
  readonly url: string;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  private listeners = new Map<string, Set<ListenerFn>>();

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, fn: EventListener): void {
    const set = this.listeners.get(type) ?? new Set<ListenerFn>();
    set.add(fn as ListenerFn);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, fn: EventListener): void {
    this.listeners.get(type)?.delete(fn as ListenerFn);
  }

  close(): void {
    this.closed = true;
  }

  emitSnapshot(payload: TasksPayload): void {
    const evt = new MessageEvent<string>('snapshot', { data: JSON.stringify(payload) });
    for (const fn of this.listeners.get('snapshot') ?? []) {
      fn(evt);
    }
  }

  triggerError(): void {
    this.onerror?.();
  }
}

export function createMockWebGLRendererClass() {
  return class MockWebGLRenderer {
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
        ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    }
  };
}

export function createMockOrbitControlsClass() {
  return class MockOrbitControls {
    enableDamping = false;
    dampingFactor = 0;
    maxPolarAngle = 0;
    minDistance = 0;
    maxDistance = 0;
    target = {
      x: 0, y: 0, z: 0,
      set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; },
      lerp(v: { x: number; y: number; z: number }, alpha: number) {
        this.x += (v.x - this.x) * alpha; this.y += (v.y - this.y) * alpha; this.z += (v.z - this.z) * alpha;
      },
      distanceTo(v: { x: number; y: number; z: number }) {
        return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z);
      },
    };
    addEventListener = vi.fn();
    removeEventListener = vi.fn();
    update = vi.fn();
    dispose = vi.fn();
  };
}

export function makePointerLikeEvent(type: string, clientX: number, clientY: number): Event {
  return new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY });
}

export function createMockContainer(width = 800, height = 600): HTMLDivElement {
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientWidth', { value: width, configurable: true });
  Object.defineProperty(container, 'clientHeight', { value: height, configurable: true });
  document.body.appendChild(container);
  return container;
}

export function stubRafQueue(rafQueue: { callbacks: Map<number, FrameRequestCallback>; nextId: number }): void {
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
}

export function stepRafQueue(
  rafQueue: { callbacks: Map<number, FrameRequestCallback> },
  nowMs: number,
  count = 1
): void {
  vi.spyOn(performance, 'now').mockReturnValue(nowMs);
  for (let i = 0; i < count; i += 1) {
    const pending = Array.from(rafQueue.callbacks.entries());
    rafQueue.callbacks.clear();
    for (const [, cb] of pending) cb(nowMs);
  }
}
