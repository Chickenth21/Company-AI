// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import {
  act,
  cleanup,
  fireEvent,
  render as renderUi,
  renderHook,
  screen,
  within,
} from '@testing-library/react';
import fsSync from 'node:fs';
import path from 'node:path';
import type * as THREE from 'three';
import { InspectorPanel } from '../src/components/InspectorPanel';
import { LiveStatusHud } from '../src/components/LiveStatusHud';
import { OfficeView2D } from '../src/components/OfficeView2D';
import { PipelineBar } from '../src/components/PipelineBar';
import { ProjectModal } from '../src/components/ProjectModal';
import { useTasksData } from '../src/hooks/useTasksData';
import { OfficeEngine } from '../src/scene/OfficeEngine';
import type {
  CoreDocumentKey,
  DebateMessage,
  DocumentKey,
  ProjectConfig,
  TaskDocument,
  TaskSnapshot,
  TasksPayload,
} from '../src/types/office';

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof THREE>('three');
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

type V3DebateMessage = DebateMessage & {
  consensusType?: 'resolved' | 'best_available';
};

type V3ProjectConfig = ProjectConfig & {
  hasAgentsDir?: boolean;
};

type V3Documents = TaskSnapshot['documents'] & {
  master_brief?: TaskDocument;
  council_synthesis?: TaskDocument;
};

const rafQueue = {
  callbacks: new Map<number, FrameRequestCallback>(),
  nextId: 1,
};

const VISUALIZER_ROOT = path.resolve(__dirname, '..');

function makeDoc(
  key: string,
  fileName: string,
  exists = false,
  content = ''
): TaskDocument {
  return {
    key: key as DocumentKey,
    fileName,
    exists,
    content,
    updatedAt: exists ? '2026-12-18T12:00:00.000Z' : null,
  };
}

function makeTask(overrides: Partial<TaskSnapshot> = {}): TaskSnapshot {
  const empty = (key: CoreDocumentKey, fileName: string) =>
    makeDoc(key, fileName, false, '');

  return {
    slug: '2026-12-18-v3-ui-sample',
    title: 'Nâng Cấp v3 UI Sample',
    flow: 'Full Flow',
    department: 'Mixed',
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
    debateResolved: false,
    documents: {
      status: makeDoc(
        'status',
        'status.md',
        true,
        '- **Task:** `Sample`\n- **Luồng:** `Full Flow`\n- **Khối / Đội hình:** `Mixed`\n- **Trạng thái hiện tại:** `DEV`\n- **Vòng kiểm định:** `0/3`\n'
      ),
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
    contentHash: 'v3-ui-hash-1',
    ...overrides,
  };
}

class MockEventSource {
  static instances: MockEventSource[] = [];
  readonly url: string;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  private listeners = new Map<string, Set<(e: MessageEvent<string>) => void>>();

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, fn: EventListener): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(fn as (e: MessageEvent<string>) => void);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, fn: EventListener): void {
    this.listeners.get(type)?.delete(fn as (e: MessageEvent<string>) => void);
  }

  close(): void {
    this.closed = true;
  }

  emitSnapshot(payload: TasksPayload): void {
    const evt = new MessageEvent<string>('snapshot', {
      data: JSON.stringify(payload),
    });
    for (const fn of this.listeners.get('snapshot') ?? []) {
      fn(evt);
    }
  }
}

function makeJsonResponse(data: unknown, ok = true): Response {
  return {
    ok,
    json: async () => data,
  } as Response;
}

function stepRaf(nowMs: number, count = 1): void {
  vi.spyOn(performance, 'now').mockReturnValue(nowMs);
  for (let i = 0; i < count; i++) {
    const pending = Array.from(rafQueue.callbacks.entries());
    rafQueue.callbacks.clear();
    for (const [, cb] of pending) {
      cb(nowMs);
    }
  }
}

describe('Công Ty AI v3 — UI Components, Org Directory, Hooks & 3D Idle Engine (AC-06..AC-10)', () => {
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
    sessionStorage.clear();
  });

  afterEach(() => {
    MockEventSource.instances = [];
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('AC-07 (Org Directory & TopBar): nút Đội ngũ (17) mở OrgDirectoryModal với 4 Khối, lọc Khối, khóa phím 0-6 và đóng Esc', async () => {
    expect(
      fsSync.existsSync(path.join(VISUALIZER_ROOT, 'src', 'data', 'orgRoster.ts'))
    ).toBe(true);
    expect(
      fsSync.existsSync(path.join(VISUALIZER_ROOT, 'src', 'components', 'OrgDirectoryModal.tsx'))
    ).toBe(true);

    const { App } = await import('../src/App');
    renderUi(<App initialViewMode="3d" initialDataMode="demo" />);

    const orgBtn = screen.getByTestId('org-directory-btn');
    expect(orgBtn).toHaveTextContent(/Đội ngũ\s*\(17\)/i);

    fireEvent.click(orgBtn);
    const modal = screen.getByTestId('org-directory-modal');
    expect(modal).toHaveAttribute('role', 'dialog');
    expect(modal).toHaveAttribute('aria-modal', 'true');

    // Đủ 4 Khối & các nhân sự mở rộng trong danh mục 17 agent
    expect(within(modal).getByText(/Creative Director/i)).toBeInTheDocument();
    expect(within(modal).getByText(/Marketer/i)).toBeInTheDocument();
    expect(within(modal).getByText(/DevOps/i)).toBeInTheDocument();
    expect(within(modal).getByText(/Critic/i)).toBeInTheDocument();

    // Lọc theo Khối Creative -> giữ Creative Director, ẩn Marketer / DevOps
    const creativeFilter = within(modal).getByRole('button', { name: /Creative/i });
    fireEvent.click(creativeFilter);
    expect(within(modal).getByText(/Creative Director/i)).toBeInTheDocument();
    expect(within(modal).queryByText(/DevOps/i)).toBeNull();

    // Khóa phím tắt 0-6 khi OrgDirectoryModal đang mở
    const preset1Btn = screen.getByTitle(/Phím tắt 1:/i);
    expect(preset1Btn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.keyDown(window, { key: '1' });
    expect(preset1Btn).toHaveAttribute('aria-pressed', 'false');

    // Đóng bằng Esc rồi phím 1 hoạt động lại bình thường
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('org-directory-modal')).toBeNull();

    fireEvent.keyDown(window, { key: '1' });
    expect(preset1Btn).toHaveAttribute('aria-pressed', 'true');

    // Mở lại và đóng bằng close-org-directory-btn
    fireEvent.click(orgBtn);
    expect(screen.getByTestId('org-directory-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('close-org-directory-btn'));
    expect(screen.queryByTestId('org-directory-modal')).toBeNull();
  });

  it('AC-07 (LiveStatusHud, OfficeView2D, ProjectModal): speakerLabel ở DEBATE, data-department, 2D 0-<svg>/pulse & CLI onboarding copy', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: { writeText: writeTextMock },
    });

    const debateMsgs: V3DebateMessage[] = [
      {
        id: 'm1',
        round: 1,
        role: 'ba',
        speakerLabel: 'PM',
        kind: 'Đề xuất',
        content: 'Mở chiến dịch Q4.',
        isConsensus: false,
      },
      {
        id: 'm2',
        round: 1,
        role: 'architect',
        speakerLabel: 'Creative Director',
        kind: 'Định hướng',
        content: 'Concept Glassmorphic.',
        isConsensus: false,
      },
      {
        id: 'm3',
        round: 2,
        role: 'reviewer',
        speakerLabel: 'Risk Auditor',
        kind: 'Phản biện',
        content: 'Kiểm soát ngân sách.',
        isConsensus: false,
      },
    ];

    const debateTask = makeTask({
      stage: 'DEBATE',
      department: 'Creative',
      activeRole: 'ba',
      debateParticipants: ['ba', 'architect', 'reviewer'],
      debateMessages: debateMsgs,
    });

    renderUi(
      <LiveStatusHud
        task={debateTask}
        dataMode="live"
        stageStartedAt="2026-12-18T12:00:00.000Z"
        replayPhase="idle"
      />
    );
    const deptBadge = screen.getByTestId('hud-department-badge');
    expect(deptBadge).toHaveAttribute('data-department', 'Creative');
    const actorText = document.querySelector('.hud-actor')?.textContent ?? '';
    expect(actorText).toContain('PM');
    expect(actorText).toContain('Creative Director');
    expect(actorText).toContain('Risk Auditor');

    // OfficeView2D: 0 <svg>, office-2d-dept-badge, is-active-pulse & speaker chips
    cleanup();
    const { container } = renderUi(
      <OfficeView2D
        task={debateTask}
        selectedRole="ba"
        meetingRoles={['ba', 'architect', 'reviewer']}
        onSelectRole={vi.fn()}
      />
    );
    expect(container.querySelectorAll('svg')).toHaveLength(0);
    expect(screen.getByTestId('office-2d-dept-badge')).toHaveTextContent(/Creative/i);
    expect(container.querySelector('.station-card-2d.is-active-pulse')).not.toBeNull();
    const viewText = container.textContent ?? '';
    expect(viewText).toContain('Creative Director');

    // ProjectModal: hasAgentsDir true/false + copy-onboard-cmd-btn
    cleanup();
    const projects: V3ProjectConfig[] = [
      {
        id: 'default',
        name: 'Công Ty AI',
        projectPath: 'D:\\CongTyAI',
        tasksRoot: 'D:\\CongTyAI\\.agents\\tasks',
        isDefault: true,
        hasAgentsDir: true,
      },
      {
        id: 'proj-new',
        name: 'Repo Mới',
        projectPath: 'D:\\RepoMoi',
        tasksRoot: 'D:\\RepoMoi\\.agents\\tasks',
        hasAgentsDir: false,
      },
    ];

    renderUi(
      <ProjectModal
        open={true}
        projects={projects}
        activeProjectId="default"
        onClose={vi.fn()}
        onAddProject={vi.fn().mockResolvedValue({ ok: true })}
        onSelectProject={vi.fn().mockResolvedValue({ ok: true })}
        onRemoveProject={vi.fn().mockResolvedValue({ ok: true })}
      />
    );

    const statuses = screen.getAllByTestId('project-onboard-status');
    expect(statuses.some((el) => /Sẵn sàng/i.test(el.textContent ?? ''))).toBe(true);
    expect(
      statuses.some((el) => /Chưa khởi tạo \.agents\/tasks\//i.test(el.textContent ?? ''))
    ).toBe(true);

    const cliSnippets = screen.getAllByTestId('project-onboard-cli');
    expect(
      cliSnippets.some((el) =>
        (el.textContent ?? '').includes('onboard-project.mjs')
      )
    ).toBe(true);

    const copyBtns = screen.getAllByTestId('copy-onboard-cmd-btn');
    fireEvent.click(copyBtns[copyBtns.length - 1]);
    expect(writeTextMock).toHaveBeenCalledWith(
      'node .agents/scripts/onboard-project.mjs --target "D:\\RepoMoi" --apply'
    );
  });

  it('AC-08 (InspectorPanel, PipelineBar & app.css): 00-brief, speaker filter chips, consensus badges, Audit/Council badges & Glassmorphic CSS', () => {
    const msgs: V3DebateMessage[] = [
      {
        id: 'c1',
        round: 1,
        role: 'ba',
        speakerLabel: 'PM',
        kind: 'Đề xuất',
        content: 'Ý kiến PM.',
        isConsensus: false,
      },
      {
        id: 'c2',
        round: 2,
        role: 'architect',
        speakerLabel: 'Creative Director',
        kind: 'Chốt',
        content: 'Chốt thiết kế.',
        isConsensus: true,
        consensusType: 'resolved',
      },
      {
        id: 'c3',
        round: 3,
        role: 'reviewer',
        speakerLabel: 'Risk Auditor',
        kind: 'Chốt tạm',
        content: 'Chốt phương án khả dụng.',
        isConsensus: true,
        consensusType: 'best_available',
      },
    ];

    const docs = makeTask().documents as V3Documents;
    docs.master_brief = makeDoc(
      'master_brief',
      '00-master-brief.md',
      true,
      '# Master Brief v3\nMục tiêu thống nhất.'
    );
    docs.council_synthesis = makeDoc(
      'council_synthesis',
      '01c-council-synthesis.md',
      true,
      '# Council Synthesis\nKết luận hội đồng.'
    );
    docs.status = makeDoc(
      'status',
      'status.md',
      true,
      '- **Task:** `Audit`\n- **Luồng:** `Full Flow`\n- **Loại tác vụ:** `Review / Audit`\n- **Trạng thái hiện tại:** `REVIEW`\n- **Vòng kiểm định:** `0/3`\n'
    );

    const task = makeTask({
      stage: 'REVIEW',
      activeRole: 'reviewer',
      debateMessages: msgs,
      documents: docs,
    });

    const onSelectDocKey = vi.fn();
    const { rerender } = renderUi(
      <InspectorPanel
        task={task}
        selectedRole="reviewer"
        selectedDocKey={'master_brief' as DocumentKey}
        onSelectDocKey={onSelectDocKey}
        activeTab="docs"
        onChangeTab={vi.fn()}
        meetingRoles={[]}
        replayPhase="idle"
        replayIndex={0}
        replayPaused={false}
        onStartReplay={vi.fn()}
        onToggleReplayPause={vi.fn()}
        onStopReplay={vi.fn()}
        collapsed={false}
        onToggleCollapse={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: '00-brief' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '01c-council' })).toBeInTheDocument();
    expect(screen.getByTestId('markdown-viewer')).toHaveTextContent('Master Brief v3');

    rerender(
      <InspectorPanel
        task={task}
        selectedRole="reviewer"
        selectedDocKey={'master_brief' as DocumentKey}
        onSelectDocKey={onSelectDocKey}
        activeTab="chat"
        onChangeTab={vi.fn()}
        meetingRoles={[]}
        replayPhase="idle"
        replayIndex={0}
        replayPaused={false}
        onStartReplay={vi.fn()}
        onToggleReplayPause={vi.fn()}
        onStopReplay={vi.fn()}
        collapsed={false}
        onToggleCollapse={vi.fn()}
      />
    );

    expect(screen.getByTestId('consensus-resolved-badge')).toHaveTextContent('ĐÃ CHỐT');
    expect(screen.getByTestId('consensus-best-available-badge')).toHaveTextContent(
      'CHỐT TẠM 3/3'
    );

    const speakerChips = screen.getByTestId('chat-speaker-chips');
    const pmFilterBtn = within(speakerChips).getByRole('button', { name: /^PM$/i });
    fireEvent.click(pmFilterBtn);
    expect(screen.getByText('Ý kiến PM.')).toBeInTheDocument();
    expect(screen.queryByText('Chốt thiết kế.')).toBeNull();

    // PipelineBar: Audit Read-Only badge + Council badge + DEV/TEST bị gạch bỏ
    cleanup();
    renderUi(
      <PipelineBar
        task={task}
        dataMode="live"
        demoScenarioId="pass-flow"
        onChangeDemoScenario={vi.fn()}
        demoStepIndex={0}
        demoTotalSteps={1}
        demoPlaying={false}
        onToggleDemoPlaying={vi.fn()}
        onStepDemoNext={vi.fn()}
        onResetDemo={vi.fn()}
        onFocusStep={vi.fn()}
        onOpenMeetingChat={vi.fn()}
      />
    );
    expect(screen.getByTestId('pipeline-audit-badge')).toHaveTextContent(/Audit/i);
    expect(screen.getByTestId('pipeline-council-badge')).toHaveTextContent(/#council|Hội đồng/i);
    expect(screen.getByRole('button', { name: 'Dev (Bỏ qua)' })).toHaveClass('skipped');

    // app.css Glassmorphic & 4 Khối color-coding, tokens.css untouched
    const appCss = fsSync.readFileSync(
      path.join(VISUALIZER_ROOT, 'src', 'styles', 'app.css'),
      'utf8'
    );
    const tokensCss = fsSync.readFileSync(
      path.join(VISUALIZER_ROOT, 'src', 'styles', 'tokens.css'),
      'utf8'
    );
    expect(appCss).toMatch(/backdrop-filter\s*:/i);
    expect(appCss).toMatch(/data-department|Creative|Business/i);
    expect(tokensCss).not.toMatch(/department|council/i);
    expect(tokensCss).not.toMatch(/backdrop-filter/i);
  });

  it('AC-06 (useTasksData): EC-04 sessionStorage stageStartedAt persist, chặn timestamp tương lai/lỗi & dedupe payload SSE', async () => {
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);

    const task = makeTask({ slug: '2026-12-18-persist', stage: 'DEV', contentHash: 'h1' });
    const projectsPayload = {
      projects: [
        {
          id: 'default',
          name: 'Default',
          projectPath: 'D:\\Default',
          tasksRoot: 'D:\\Default\\.agents\\tasks',
          isDefault: true,
        },
      ],
      activeProjectId: 'default',
    };
    const tasksPayload: TasksPayload = {
      projectId: 'default',
      tasks: [task],
      serverTime: '2026-12-18T12:00:00.000Z',
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/projects') return makeJsonResponse(projectsPayload);
        return makeJsonResponse(tasksPayload);
      })
    );

    const { result, unmount } = renderHook(() => useTasksData('live'));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const firstStartedAt = result.current.stageStartedAt;
    expect(firstStartedAt).not.toBeNull();

    // Verify key saved in sessionStorage for stage DEV
    const savedKeys = Object.keys(sessionStorage).filter((k) =>
      k.startsWith('ai-office:stage-started:')
    );
    expect(savedKeys.length).toBeGreaterThan(0);

    // Override saved value to a known past timestamp and remount -> must restore it
    const knownPastIso = new Date(Date.now() - 45_000).toISOString();
    sessionStorage.setItem(savedKeys[0], knownPastIso);
    unmount();

    const hook2 = renderHook(() => useTasksData('live'));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(hook2.result.current.stageStartedAt).toBe(knownPastIso);

    // EC-04 Negative: future timestamp in sessionStorage is ignored
    const futureIso = new Date(Date.now() + 3_600_000).toISOString();
    sessionStorage.setItem(savedKeys[0], futureIso);
    hook2.unmount();

    const hook3 = renderHook(() => useTasksData('live'));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(hook3.result.current.stageStartedAt).not.toBe(futureIso);

    // EC-04 Negative: sessionStorage throwing SecurityError does not crash hook
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    act(() => {
      MockEventSource.instances[MockEventSource.instances.length - 1]?.emitSnapshot(
        tasksPayload
      );
    });
    expect(hook3.result.current.activeTask?.slug).toBe('2026-12-18-persist');

    // Dedupe SSE payload với cùng contentHash không thay reference liveTasks
    const prevTasksRef = hook3.result.current.liveTasks;
    act(() => {
      MockEventSource.instances[MockEventSource.instances.length - 1]?.emitSnapshot(
        tasksPayload
      );
    });
    expect(hook3.result.current.liveTasks).toBe(prevTasksRef);
  });

  it('AC-09 (OfficeEngine Idle Throttle & Dispose): giảm render khi idle >1200ms, wake tức thì khi tương tác, giữ raycast & dispose sạch listener', () => {
    const container = document.createElement('div');
    Object.defineProperty(container, 'clientWidth', { value: 800, configurable: true });
    Object.defineProperty(container, 'clientHeight', { value: 600, configurable: true });
    document.body.appendChild(container);

    let nowMs = 100;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    const engine = new OfficeEngine({
      container,
      onSelectRole: vi.fn(),
      onUserCameraControl: vi.fn(),
    });

    const internal = engine as unknown as {
      renderer: { render: ReturnType<typeof vi.fn>; domElement: HTMLCanvasElement };
      controls: { removeEventListener: ReturnType<typeof vi.fn> };
      clickableMeshes: THREE.Object3D[];
      clock: THREE.Clock;
      scene: THREE.Scene;
    };
    vi.spyOn(internal.clock, 'getDelta').mockReturnValue(0.025);

    // Chuyển về IDLE để !hasActiveVisualState, chạy 2 frame đầu để xóa labelsDirty
    engine.updateSceneState({
      task: null,
      selectedRole: 'ceo',
      meetingRoles: [],
      speakerRole: null,
      speakerText: null,
    });
    nowMs = 200;
    stepRaf(nowMs, 2);

    // Kiểm tra raycast contract: mọi clickableMeshes ở trạng thái idle đều visible
    expect(internal.clickableMeshes.length).toBeGreaterThan(0);
    expect(internal.clickableMeshes.every((obj) => obj.visible)).toBe(true);

    // Qua ngưỡng cooldown 1200ms -> chạy 8 frame liên tiếp mỗi 25ms (tổng 175ms < 200ms)
    nowMs = 2000;
    internal.renderer.render.mockClear();
    for (let i = 0; i < 8; i++) {
      nowMs += 25;
      stepRaf(nowMs, 1);
    }
    expect(internal.renderer.render.mock.calls.length).toBeLessThanOrEqual(2);

    // Wake tức thì khi tương tác (pointerdown hoặc focusPreset)
    const countBeforeWake = internal.renderer.render.mock.calls.length;
    internal.renderer.domElement.dispatchEvent(
      new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 })
    );
    nowMs += 10;
    stepRaf(nowMs, 1);
    expect(internal.renderer.render.mock.calls.length).toBe(countBeforeWake + 1);

    // Dispose gỡ đủ OrbitControls listeners ('start', 'change', 'end') và dừng rAF
    engine.dispose();
    const removedEvents = internal.controls.removeEventListener.mock.calls.map((c) => c[0]);
    expect(removedEvents).toContain('start');
    expect(removedEvents).toContain('change');
    expect(removedEvents).toContain('end');
    expect(internal.scene.children).toHaveLength(0);

    container.remove();
  });
});
