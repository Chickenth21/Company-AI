// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render as renderUi, renderHook, screen } from '@testing-library/react';
import * as THREE from 'three';
import type * as ThreeTypes from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InspectorPanel } from '../src/components/InspectorPanel';
import { PipelineBar } from '../src/components/PipelineBar';
import { useTasksData } from '../src/hooks/useTasksData';
import { OfficeEngine } from '../src/scene/OfficeEngine';
import { MEETING_SEATS } from '../src/scene/officeLayout';
import * as staffRosterMod from '../src/scene/staffRoster';
import { deriveExtendedStaff, isAuditTask } from '../src/scene/staffRoster';
import type { AgentRoleId, TaskSnapshot } from '../src/types/office';
import {
  MockEventSource,
  createMockContainer,
  makeDoc,
  makeJsonResponse,
  makeTask as makeBaseTask,
} from './helpers/taskFixtures';

vi.mock('../src/scene/staffRoster', async (importOriginal) => {
  const actual = await importOriginal<typeof staffRosterMod>();
  return { ...actual, deriveExtendedStaff: vi.fn(actual.deriveExtendedStaff), isAuditTask: vi.fn(actual.isAuditTask) };
});

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof ThreeTypes>('three');
  const { createMockWebGLRendererClass } = await import('./helpers/taskFixtures');
  return { ...actual, WebGLRenderer: createMockWebGLRendererClass() };
});

vi.mock('three/examples/jsm/controls/OrbitControls.js', async () => {
  const { createMockOrbitControlsClass } = await import('./helpers/taskFixtures');
  return { OrbitControls: createMockOrbitControlsClass() };
});

const makeTask = (overrides: Partial<TaskSnapshot> = {}) =>
  makeBaseTask({
    slug: '2026-12-14-close-gaps-ui',
    title: 'Close Gaps UI',
    loopLogs: [],
    updatedAt: '2026-12-14T10:00:00.000Z',
    contentHash: 'hash-ui',
    documents: {
      ...makeBaseTask().documents,
      status: makeDoc('status', 'status.md', true, '- **Task:** `Close Gaps UI`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `DEV`\n- **Vòng kiểm định:** `0/3`\n', null),
      brd: makeDoc('brd', '01-brd.md', true, '# BRD', null),
    },
    ...overrides,
  });

let activeEngine: OfficeEngine | null = null;
let activeContainer: HTMLDivElement | null = null;

afterEach(() => {
  activeEngine?.dispose();
  activeEngine = null;
  activeContainer?.remove();
  activeContainer = null;
  MockEventSource.instances = [];
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Close Gaps: Roster, 3D Engine & UI/Hook (AC-05, AC-07, CR1-01..03, R-05, R-07..08, CR3-01..03)', () => {
  it('CR1-01 & CR1-02 (AC-05): staffRoster nhận diện Dev ①②③ và bỏ qua metadata trong comment HTML', () => {
    const devCircledTask = makeTask({ slug: 'cr1-01-circled' });
    devCircledTask.documents.tech_spec = makeDoc('tech_spec', '02-tech-spec.md', true, 'Phân công song song: Dev ① và Dev ② xử lý phần server.');
    expect(deriveExtendedStaff(devCircledTask).devs.map((d) => d.label)).toEqual(['Dev 1', 'Dev 2']);

    devCircledTask.documents.tech_spec = makeDoc('tech_spec', '02-tech-spec.md', true, 'Phân công song song: Dev ①, Dev ②, Dev ③.');
    expect(deriveExtendedStaff(devCircledTask).devs.map((d) => d.label)).toEqual(['Dev 1', 'Dev 2', 'Dev 3']);

    const boundaryFalseTask = makeTask({ slug: 'cr1-01-boundary' });
    boundaryFalseTask.documents.tech_spec = makeDoc('tech_spec', '02-tech-spec.md', true, 'Ghi chú ký hiệu Dev ①a và Dev 2b không phải slot hợp lệ.');
    expect(deriveExtendedStaff(boundaryFalseTask).devs).toHaveLength(0);

    const commentedTask = makeTask({ slug: 'cr1-02-html-comment', stage: 'DEV' });
    commentedTask.documents.status = makeDoc('status', 'status.md', true, '<!--\n- **Luồng:** Review / Audit\n-->\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `DEV`\n');
    commentedTask.documents.debate_log = makeDoc('debate_log', '01b-debate-log.md', true, '<!-- Mẫu ví dụ: Architect A, Architect B, Dev 1, Dev 2 -->\n- **[BA]** `Đề xuất`: Task đơn bình thường.\n');
    commentedTask.documents.dev_handoff = makeDoc('dev_handoff', '02b-dev-handoff.md', true, '# Dev Handoff');
    commentedTask.documents.review_report = makeDoc('review_report', '03-review-report.md', true, '<!-- Chế độ: 3 góc song song -->\n# Review đơn');
    commentedTask.documents.test_report = makeDoc('test_report', '04-test-report.md', true, '<!-- ## 0. Test Plan (ví dụ mẫu) -->\n# Test Report');

    expect(isAuditTask(commentedTask)).toBe(false);
    const commentedRoster = deriveExtendedStaff(commentedTask);
    expect(commentedRoster.isAudit).toBe(false);
    expect(commentedRoster.isDoAll).toBe(false);
    expect(commentedRoster.isParallelReview).toBe(false);
    expect(commentedRoster.hasTestPlan).toBe(false);
    expect(commentedRoster.architects).toHaveLength(0);
    expect(commentedRoster.devs).toHaveLength(0);
  });

  it('R-07 & CR1-03 (AC-05 roster): Architect A/B mang trạng thái meeting khi replay ở ARCHITECT và không họp sớm đầu DEBATE', () => {
    const doAllTask = makeTask({ slug: 'r07-cr103-roster', stage: 'ARCHITECT', activeRole: 'architect' });
    doAllTask.documents.status = makeDoc('status', 'status.md', true, '- **Luồng:** `Full Flow (Đa Phương Án)`\n- **Trạng thái hiện tại:** `ARCHITECT`\n');

    const normalArch = deriveExtendedStaff(doAllTask, [], false);
    expect(normalArch.architects).toHaveLength(2);
    expect(normalArch.architects.every((a) => a.state === 'working')).toBe(true);
    expect(deriveExtendedStaff(doAllTask, ['ba', 'architect'], true).architects.every((a) => a.state === 'meeting')).toBe(true);
    expect(deriveExtendedStaff(doAllTask, [], true).architects.every((a) => a.state === 'idle')).toBe(true);

    const debateTask = { ...doAllTask, stage: 'DEBATE' as const, activeRole: 'ba' as const };
    expect(deriveExtendedStaff(debateTask, [], false).architects.every((a) => a.state === 'idle')).toBe(true);
    expect(deriveExtendedStaff(debateTask, ['ba', 'architect'], false).architects.every((a) => a.state === 'meeting')).toBe(true);
  });

  it('CR1-03 & R-05 & R-08 (AC-07): OfficeEngine giữ Architect A/B tại bàn đầu DEBATE, tách ghế họp >=0.85 và chia sẻ pool tai nghe Dev', () => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    activeContainer = createMockContainer();
    activeEngine = new OfficeEngine({ container: activeContainer, onSelectRole: vi.fn(), onUserCameraControl: vi.fn() });

    const internal = activeEngine as unknown as {
      stations: Map<AgentRoleId, { avatarGroup: THREE.Group }>;
      subAvatars: Map<string, { id: string; baseRole: AgentRoleId; avatarGroup: THREE.Group; inMeeting: boolean; homePos: [number, number, number] }>;
      clickableMeshes: THREE.Object3D[];
    };

    const doAllDebate = makeTask({ slug: '3d-close-gaps', stage: 'DEBATE', activeRole: 'ba' });
    doAllDebate.documents.status = makeDoc('status', 'status.md', true, '- **Luồng:** `Full Flow (Đa Phương Án)`\n- **Trạng thái hiện tại:** `DEBATE`\n');

    activeEngine.updateSceneState({ task: doAllDebate, selectedRole: 'ba', meetingRoles: ['ba'], speakerRole: null, speakerText: null });
    expect(internal.clickableMeshes.every((obj) => obj.visible)).toBe(true);
    const archA = internal.subAvatars.get('architect-a');
    const archB = internal.subAvatars.get('architect-b');
    expect(archA).toBeDefined();
    expect(archB).toBeDefined();
    expect(archA?.inMeeting).toBe(false);
    expect(archB?.inMeeting).toBe(false);
    expect(archA?.avatarGroup.position.x).toBeCloseTo(archA!.homePos[0], 3);
    expect(archA?.avatarGroup.position.z).toBeCloseTo(archA!.homePos[2], 3);
    expect(archB?.avatarGroup.position.x).toBeCloseTo(archB!.homePos[0], 3);
    expect(archB?.avatarGroup.position.z).toBeCloseTo(archB!.homePos[2], 3);

    activeEngine.updateSceneState({ task: doAllDebate, selectedRole: 'architect', meetingRoles: ['ba', 'architect'], speakerRole: null, speakerText: null });
    expect(archA?.inMeeting).toBe(true);
    expect(archB?.inMeeting).toBe(true);
    const [posA, posB] = [archA!.avatarGroup.position, archB!.avatarGroup.position];
    for (const seat of Object.values(MEETING_SEATS)) {
      expect(Math.hypot(posA.x - seat.seatPos[0], posA.z - seat.seatPos[2])).toBeGreaterThanOrEqual(0.85);
      expect(Math.hypot(posB.x - seat.seatPos[0], posB.z - seat.seatPos[2])).toBeGreaterThanOrEqual(0.85);
    }
    expect(Math.hypot(posA.x - posB.x, posA.z - posB.z)).toBeGreaterThanOrEqual(0.85);
    expect(Math.hypot(posA.x - 9.8, posA.z - -6.7)).toBeGreaterThanOrEqual(0.85);
    expect(Math.hypot(posB.x - 9.8, posB.z - -6.7)).toBeGreaterThanOrEqual(0.85);

    const devGroups: THREE.Group[] = [];
    const mainDev = internal.stations.get('dev')?.avatarGroup;
    if (mainDev) devGroups.push(mainDev);
    for (const id of ['dev-1', 'dev-2', 'dev-3']) {
      const sub = internal.subAvatars.get(id)?.avatarGroup;
      if (sub) devGroups.push(sub);
    }
    expect(devGroups).toHaveLength(4);

    const [bandGeos, bandMats, cupGeos, cupMats] = [new Set<THREE.BufferGeometry>(), new Set<THREE.Material>(), new Set<THREE.BufferGeometry>(), new Set<THREE.Material>()];
    for (const group of devGroups) {
      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        if (obj.geometry instanceof THREE.TorusGeometry) { bandGeos.add(obj.geometry); bandMats.add(obj.material as THREE.Material); }
        else if (obj.geometry instanceof THREE.CylinderGeometry && Math.abs(obj.geometry.parameters.radiusTop - 0.07) < 0.001) {
          cupGeos.add(obj.geometry); cupMats.add(obj.material as THREE.Material);
        }
      });
    }
    expect(bandGeos.size).toBe(1);
    expect(bandMats.size).toBe(1);
    expect(cupGeos.size).toBe(1);
    expect(cupMats.size).toBe(1);

    const disposeSpies = [
      vi.spyOn(Array.from(bandGeos)[0], 'dispose'), vi.spyOn(Array.from(bandMats)[0], 'dispose'),
      vi.spyOn(Array.from(cupGeos)[0], 'dispose'), vi.spyOn(Array.from(cupMats)[0], 'dispose'),
    ];
    activeEngine.dispose();
    activeEngine = null;
    for (const spy of disposeSpies) expect(spy).toHaveBeenCalledTimes(1);
  });

  it('CR3-01 (AC-07): useTasksData không gọi deriveExtendedStaff khi đổi message/role cùng stage', async () => {
    const deriveSpy = vi.mocked(deriveExtendedStaff);
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeJsonResponse({}, false)));

    const { result } = renderHook(() => useTasksData('live'));
    const sse = MockEventSource.instances[0];
    expect(sse).toBeDefined();

    const baseDebate = makeTask({
      slug: '2026-12-14-cr301', stage: 'DEBATE', activeRole: 'ba', contentHash: 'h1',
      debateMessages: [{ id: 'm1', round: 1, role: 'ba', kind: 'Đề xuất', content: 'Ý kiến 1', isConsensus: false }],
    });
    act(() => sse.emitSnapshot({ projectId: 'default', tasks: [baseDebate], serverTime: '2026-12-14T10:00:00.000Z' }));
    deriveSpy!.mockClear();

    act(() =>
      sse.emitSnapshot({
        projectId: 'default',
        tasks: [{ ...baseDebate, activeRole: 'architect', contentHash: 'h2', debateMessages: [...baseDebate.debateMessages, { id: 'm2', round: 1, role: 'architect', kind: 'Phản biện', content: 'Ý kiến 2', isConsensus: false }] }],
        serverTime: '2026-12-14T10:01:00.000Z',
      })
    );
    expect(deriveSpy).not.toHaveBeenCalled();

    act(() => sse.emitSnapshot({ projectId: 'default', tasks: [{ ...baseDebate, stage: 'ARCHITECT', activeRole: 'architect', contentHash: 'h3' }], serverTime: '2026-12-14T10:02:00.000Z' }));
    expect(deriveSpy).not.toHaveBeenCalled();

    act(() => sse.emitSnapshot({ projectId: 'default', tasks: [{ ...baseDebate, stage: 'DEBATE', activeRole: 'ba', contentHash: 'h4' }], serverTime: '2026-12-14T10:03:00.000Z' }));
    expect(deriveSpy).toHaveBeenCalledTimes(1);
    expect(result.current.liveToast?.message).toContain('Phòng Họp');
    await act(async () => { await Promise.resolve(); });
  });

  it('CR3-02 (AC-07): PipelineBar dùng roster.isAudit không gọi trùng isAuditTask', () => {
    const auditSpy = vi.mocked(isAuditTask);
    const auditTask = makeTask({ slug: '2026-12-14-cr302-audit', stage: 'REVIEW', activeRole: 'reviewer' });
    auditTask.documents.status = makeDoc('status', 'status.md', true, '- **Luồng:** `Review / Audit`\n- **Trạng thái hiện tại:** `REVIEW`\n');
    auditSpy!.mockClear();

    renderUi(
      <PipelineBar
        task={auditTask} dataMode="live" demoScenarioId="pass-flow" onChangeDemoScenario={vi.fn()}
        demoStepIndex={0} demoTotalSteps={1} demoPlaying={false} onToggleDemoPlaying={vi.fn()}
        onStepDemoNext={vi.fn()} onResetDemo={vi.fn()} onFocusStep={vi.fn()} onOpenMeetingChat={vi.fn()}
      />
    );
    expect(auditSpy).not.toHaveBeenCalled();
  });

  it('CR3-03 (AC-07): InspectorPanel tự fallback speakerFilter về all khi người nói biến mất', () => {
    const taskWithArchA = makeTask({
      slug: '2026-12-14-cr303', stage: 'DEBATE', activeRole: 'ba',
      debateMessages: [
        { id: 'm1', round: 1, role: 'ba', speakerLabel: 'BA', kind: 'Đề xuất', content: 'Nội dung từ BA', isConsensus: false },
        { id: 'm2', round: 1, role: 'architect', speakerLabel: 'Architect A', kind: 'Phản biện', content: 'Nội dung từ Architect A', isConsensus: false },
      ],
    });
    const propsBase = {
      selectedRole: 'ba' as const, selectedDocKey: 'status' as const, onSelectDocKey: vi.fn(),
      activeTab: 'chat' as const, onChangeTab: vi.fn(), meetingRoles: ['ba'] as AgentRoleId[],
      replayPhase: 'idle' as const, replayIndex: 0, replayPaused: false,
      onStartReplay: vi.fn(), onToggleReplayPause: vi.fn(), onStopReplay: vi.fn(), collapsed: false, onToggleCollapse: vi.fn(),
    };

    const { rerender } = renderUi(<InspectorPanel {...propsBase} task={taskWithArchA} />);
    const select = screen.getByLabelText('Lọc tin nhắn theo người nói') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'Architect A' } });
    expect(select.value).toBe('Architect A');
    expect(screen.getByText('Nội dung từ Architect A')).toBeInTheDocument();
    expect(screen.queryByText('Nội dung từ BA')).not.toBeInTheDocument();

    rerender(<InspectorPanel {...propsBase} task={{ ...taskWithArchA, contentHash: 'hash-only-ba', debateMessages: [taskWithArchA.debateMessages[0]] }} />);
    expect((screen.getByLabelText('Lọc tin nhắn theo người nói') as HTMLSelectElement).value).toBe('all');
    expect(screen.getByText('Nội dung từ BA')).toBeInTheDocument();
  });
});
