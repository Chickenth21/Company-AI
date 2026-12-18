// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render as renderUi, renderHook, screen, within } from '@testing-library/react';
import fsSync from 'node:fs';
import path from 'node:path';
import type * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof THREE>('three');
  const { createMockWebGLRendererClass } = await import('./helpers/taskFixtures');
  return { ...actual, WebGLRenderer: createMockWebGLRendererClass() };
});

vi.mock('three/examples/jsm/controls/OrbitControls.js', async () => {
  const { createMockOrbitControlsClass } = await import('./helpers/taskFixtures');
  return { OrbitControls: createMockOrbitControlsClass() };
});

import { InspectorPanel } from '../src/components/InspectorPanel';
import { LiveStatusHud } from '../src/components/LiveStatusHud';
import { OfficeView2D } from '../src/components/OfficeView2D';
import { PipelineBar } from '../src/components/PipelineBar';
import { ProjectModal } from '../src/components/ProjectModal';
import { useTasksData } from '../src/hooks/useTasksData';
import { OfficeEngine } from '../src/scene/OfficeEngine';
import type { DebateMessage, DocumentKey, ProjectConfig, TaskDocument, TaskSnapshot, TasksPayload } from '../src/types/office';
import {
  MockEventSource,
  createMockContainer,
  makeDoc,
  makeJsonResponse,
  makeTask as makeBaseTask,
  stepRafQueue,
  stubRafQueue,
} from './helpers/taskFixtures';

type V3DebateMessage = DebateMessage & { consensusType?: 'resolved' | 'best_available' };
type V3ProjectConfig = ProjectConfig & { hasAgentsDir?: boolean };
type V3Documents = TaskSnapshot['documents'] & { master_brief?: TaskDocument; council_synthesis?: TaskDocument };

const rafQueue = { callbacks: new Map<number, FrameRequestCallback>(), nextId: 1 };
const VISUALIZER_ROOT = path.resolve(__dirname, '..');

const makeTask = (overrides: Partial<TaskSnapshot> = {}) =>
  makeBaseTask({
    slug: '2026-12-18-v3-ui-sample',
    title: 'Nâng Cấp v3 UI Sample',
    department: 'Mixed',
    debateResolved: false,
    contentHash: 'v3-ui-hash-1',
    documents: {
      ...makeBaseTask().documents,
      status: makeDoc('status', 'status.md', true, '- **Task:** `Sample`\n- **Luồng:** `Full Flow`\n- **Khối / Đội hình:** `Mixed`\n- **Trạng thái hiện tại:** `DEV`\n- **Vòng kiểm định:** `0/3`\n'),
    },
    ...overrides,
  });

describe('Công Ty AI v3 — UI Components, Org Directory, Hooks & 3D Idle Engine (AC-06..AC-10)', () => {
  beforeEach(() => {
    stubRafQueue(rafQueue);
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
    expect(fsSync.existsSync(path.join(VISUALIZER_ROOT, 'src', 'data', 'orgRoster.ts'))).toBe(true);
    expect(fsSync.existsSync(path.join(VISUALIZER_ROOT, 'src', 'components', 'OrgDirectoryModal.tsx'))).toBe(true);

    const { App } = await import('../src/App');
    renderUi(<App initialViewMode="3d" initialDataMode="demo" />);

    const orgBtn = screen.getByTestId('org-directory-btn');
    expect(orgBtn).toHaveTextContent(/Đội ngũ\s*\(17\)/i);

    fireEvent.click(orgBtn);
    const modal = screen.getByTestId('org-directory-modal');
    expect(modal).toHaveAttribute('role', 'dialog');
    expect(modal).toHaveAttribute('aria-modal', 'true');
    for (const label of [/Creative Director/i, /Marketer/i, /DevOps/i, /Critic/i]) {
      expect(within(modal).getByText(label)).toBeInTheDocument();
    }

    fireEvent.click(within(modal).getByRole('button', { name: /Creative/i }));
    expect(within(modal).getByText(/Creative Director/i)).toBeInTheDocument();
    expect(within(modal).queryByText(/DevOps/i)).toBeNull();

    const preset1Btn = screen.getByTitle(/Phím tắt 1:/i);
    expect(preset1Btn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.keyDown(window, { key: '1' });
    expect(preset1Btn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('org-directory-modal')).toBeNull();
    fireEvent.keyDown(window, { key: '1' });
    expect(preset1Btn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(orgBtn);
    expect(screen.getByTestId('org-directory-modal')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('close-org-directory-btn'));
    expect(screen.queryByTestId('org-directory-modal')).toBeNull();
  });

  it('AC-07 (LiveStatusHud, OfficeView2D, ProjectModal): speakerLabel ở DEBATE, data-department, 2D 0-<svg>/pulse & CLI onboarding copy', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: writeTextMock } });

    const debateMsgs: V3DebateMessage[] = [
      { id: 'm1', round: 1, role: 'ba', speakerLabel: 'PM', kind: 'Đề xuất', content: 'Mở chiến dịch Q4.', isConsensus: false },
      { id: 'm2', round: 1, role: 'architect', speakerLabel: 'Creative Director', kind: 'Định hướng', content: 'Concept Glassmorphic.', isConsensus: false },
      { id: 'm3', round: 2, role: 'reviewer', speakerLabel: 'Risk Auditor', kind: 'Phản biện', content: 'Kiểm soát ngân sách.', isConsensus: false },
    ];
    const debateTask = makeTask({ stage: 'DEBATE', department: 'Creative', activeRole: 'ba', debateParticipants: ['ba', 'architect', 'reviewer'], debateMessages: debateMsgs });

    renderUi(<LiveStatusHud task={debateTask} dataMode="live" stageStartedAt="2026-12-18T12:00:00.000Z" replayPhase="idle" />);
    expect(screen.getByTestId('hud-department-badge')).toHaveAttribute('data-department', 'Creative');
    const actorText = document.querySelector('.hud-actor')?.textContent ?? '';
    for (const label of ['PM', 'Creative Director', 'Risk Auditor']) expect(actorText).toContain(label);

    cleanup();
    const { container } = renderUi(<OfficeView2D task={debateTask} selectedRole="ba" meetingRoles={['ba', 'architect', 'reviewer']} onSelectRole={vi.fn()} />);
    expect(container.querySelectorAll('svg')).toHaveLength(0);
    expect(screen.getByTestId('office-2d-dept-badge')).toHaveTextContent(/Creative/i);
    expect(container.querySelector('.station-card-2d.is-active-pulse')).not.toBeNull();
    expect(container.textContent ?? '').toContain('Creative Director');

    cleanup();
    const projects: V3ProjectConfig[] = [
      { id: 'default', name: 'Công Ty AI', projectPath: 'D:\\CongTyAI', tasksRoot: 'D:\\CongTyAI\\.agents\\tasks', isDefault: true, hasAgentsDir: true },
      { id: 'proj-new', name: 'Repo Mới', projectPath: 'D:\\RepoMoi', tasksRoot: 'D:\\RepoMoi\\.agents\\tasks', hasAgentsDir: false },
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
    expect(statuses.some((el) => /Chưa khởi tạo \.agents\/tasks\//i.test(el.textContent ?? ''))).toBe(true);
    expect(screen.getAllByTestId('project-onboard-cli').some((el) => (el.textContent ?? '').includes('onboard-project.mjs'))).toBe(true);

    const copyBtns = screen.getAllByTestId('copy-onboard-cmd-btn');
    await act(async () => {
      fireEvent.click(copyBtns[copyBtns.length - 1]);
      await Promise.resolve();
    });
    expect(writeTextMock).toHaveBeenCalledWith('node .agents/scripts/onboard-project.mjs --target "D:\\RepoMoi" --apply');
  });

  it('AC-08 (InspectorPanel, PipelineBar & app.css): 00-brief, speaker filter chips, consensus badges, Audit/Council badges & Glassmorphic CSS', () => {
    const msgs: V3DebateMessage[] = [
      { id: 'c1', round: 1, role: 'ba', speakerLabel: 'PM', kind: 'Đề xuất', content: 'Ý kiến PM.', isConsensus: false },
      { id: 'c2', round: 2, role: 'architect', speakerLabel: 'Creative Director', kind: 'Chốt', content: 'Chốt thiết kế.', isConsensus: true, consensusType: 'resolved' },
      { id: 'c3', round: 3, role: 'reviewer', speakerLabel: 'Risk Auditor', kind: 'Chốt tạm', content: 'Chốt phương án khả dụng.', isConsensus: true, consensusType: 'best_available' },
    ];
    const docs = makeTask().documents as V3Documents;
    docs.master_brief = makeDoc('master_brief', '00-master-brief.md', true, '# Master Brief v3\nMục tiêu thống nhất.');
    docs.council_synthesis = makeDoc('council_synthesis', '01c-council-synthesis.md', true, '# Council Synthesis\nKết luận hội đồng.');
    docs.status = makeDoc('status', 'status.md', true, '- **Task:** `Audit`\n- **Luồng:** `Full Flow`\n- **Loại tác vụ:** `Review / Audit`\n- **Trạng thái hiện tại:** `REVIEW`\n- **Vòng kiểm định:** `0/3`\n');

    const task = makeTask({ stage: 'REVIEW', activeRole: 'reviewer', debateMessages: msgs, documents: docs });
    const inspectorProps = {
      task, selectedRole: 'reviewer' as const, selectedDocKey: 'master_brief' as DocumentKey, onSelectDocKey: vi.fn(),
      onChangeTab: vi.fn(), meetingRoles: [], replayPhase: 'idle' as const, replayIndex: 0, replayPaused: false,
      onStartReplay: vi.fn(), onToggleReplayPause: vi.fn(), onStopReplay: vi.fn(), collapsed: false, onToggleCollapse: vi.fn(),
    };
    const { rerender } = renderUi(<InspectorPanel {...inspectorProps} activeTab="docs" />);
    expect(screen.getByRole('button', { name: '00-brief' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '01c-council' })).toBeInTheDocument();
    expect(screen.getByTestId('markdown-viewer')).toHaveTextContent('Master Brief v3');

    rerender(<InspectorPanel {...inspectorProps} activeTab="chat" />);
    expect(screen.getByTestId('consensus-resolved-badge')).toHaveTextContent('ĐÃ CHỐT');
    expect(screen.getByTestId('consensus-best-available-badge')).toHaveTextContent('CHỐT TẠM 3/3');

    fireEvent.click(within(screen.getByTestId('chat-speaker-chips')).getByRole('button', { name: /^PM$/i }));
    expect(screen.getByText('Ý kiến PM.')).toBeInTheDocument();
    expect(screen.queryByText('Chốt thiết kế.')).toBeNull();

    cleanup();
    renderUi(
      <PipelineBar
        task={task} dataMode="live" demoScenarioId="pass-flow" onChangeDemoScenario={vi.fn()}
        demoStepIndex={0} demoTotalSteps={1} demoPlaying={false} onToggleDemoPlaying={vi.fn()}
        onStepDemoNext={vi.fn()} onResetDemo={vi.fn()} onFocusStep={vi.fn()} onOpenMeetingChat={vi.fn()}
      />
    );
    expect(screen.getByTestId('pipeline-audit-badge')).toHaveTextContent(/Audit/i);
    expect(screen.getByTestId('pipeline-council-badge')).toHaveTextContent(/#council|Hội đồng/i);
    expect(screen.getByRole('button', { name: 'Dev (Bỏ qua)' })).toHaveClass('skipped');

    const appCss = fsSync.readFileSync(path.join(VISUALIZER_ROOT, 'src', 'styles', 'app.css'), 'utf8');
    const tokensCss = fsSync.readFileSync(path.join(VISUALIZER_ROOT, 'src', 'styles', 'tokens.css'), 'utf8');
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
      projects: [{ id: 'default', name: 'Default', projectPath: 'D:\\Default', tasksRoot: 'D:\\Default\\.agents\\tasks', isDefault: true }],
      activeProjectId: 'default',
    };
    const tasksPayload: TasksPayload = { projectId: 'default', tasks: [task], serverTime: '2026-12-18T12:00:00.000Z' };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => makeJsonResponse(url === '/api/projects' ? projectsPayload : tasksPayload)));

    const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const { result, unmount } = renderHook(() => useTasksData('live'));
    await flush();
    expect(result.current.stageStartedAt).not.toBeNull();

    const savedKeys = Object.keys(sessionStorage).filter((k) => k.startsWith('ai-office:stage-started:'));
    expect(savedKeys.length).toBeGreaterThan(0);

    const knownPastIso = new Date(Date.now() - 45_000).toISOString();
    sessionStorage.setItem(savedKeys[0], knownPastIso);
    unmount();

    const hook2 = renderHook(() => useTasksData('live'));
    await flush();
    expect(hook2.result.current.stageStartedAt).toBe(knownPastIso);

    const futureIso = new Date(Date.now() + 3_600_000).toISOString();
    sessionStorage.setItem(savedKeys[0], futureIso);
    hook2.unmount();

    const hook3 = renderHook(() => useTasksData('live'));
    await flush();
    expect(hook3.result.current.stageStartedAt).not.toBe(futureIso);

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    act(() => MockEventSource.instances[MockEventSource.instances.length - 1]?.emitSnapshot(tasksPayload));
    expect(hook3.result.current.activeTask?.slug).toBe('2026-12-18-persist');

    const prevTasksRef = hook3.result.current.liveTasks;
    act(() => MockEventSource.instances[MockEventSource.instances.length - 1]?.emitSnapshot(tasksPayload));
    expect(hook3.result.current.liveTasks).toBe(prevTasksRef);
  });

  it('AC-09 (OfficeEngine Idle Throttle & Dispose): giảm render khi idle >1200ms, wake tức thì khi tương tác, giữ raycast & dispose sạch listener', () => {
    const container = createMockContainer();
    let nowMs = 100;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

    const engine = new OfficeEngine({ container, onSelectRole: vi.fn(), onUserCameraControl: vi.fn() });
    const internal = engine as unknown as {
      renderer: { render: ReturnType<typeof vi.fn>; domElement: HTMLCanvasElement };
      controls: { removeEventListener: ReturnType<typeof vi.fn> };
      clickableMeshes: THREE.Object3D[];
      clock: THREE.Clock;
      scene: THREE.Scene;
    };
    vi.spyOn(internal.clock, 'getDelta').mockReturnValue(0.025);

    engine.updateSceneState({ task: null, selectedRole: 'ceo', meetingRoles: [], speakerRole: null, speakerText: null });
    stepRafQueue(rafQueue, 200, 2);
    expect(internal.clickableMeshes.length).toBeGreaterThan(0);
    expect(internal.clickableMeshes.every((obj) => obj.visible)).toBe(true);

    nowMs = 2000;
    internal.renderer.render.mockClear();
    for (let i = 0; i < 8; i++) {
      nowMs += 25;
      stepRafQueue(rafQueue, nowMs, 1);
    }
    expect(internal.renderer.render.mock.calls.length).toBeLessThanOrEqual(2);

    const countBeforeWake = internal.renderer.render.mock.calls.length;
    internal.renderer.domElement.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 }));
    stepRafQueue(rafQueue, nowMs + 10, 1);
    expect(internal.renderer.render.mock.calls.length).toBe(countBeforeWake + 1);

    engine.dispose();
    const removedEvents = internal.controls.removeEventListener.mock.calls.map((c) => c[0]);
    expect(removedEvents).toContain('start');
    expect(removedEvents).toContain('change');
    expect(removedEvents).toContain('end');
    expect(internal.scene.children).toHaveLength(0);
    container.remove();
  });
});
