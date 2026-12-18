import '@testing-library/jest-dom/vitest';
import fs from 'node:fs';
import path from 'node:path';
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InspectorPanel } from '../src/components/InspectorPanel';
import { LiveStatusHud } from '../src/components/LiveStatusHud';
import { OfficeView2D } from '../src/components/OfficeView2D';
import { PipelineBar } from '../src/components/PipelineBar';
import { useTasksData } from '../src/hooks/useTasksData';
import { countAllowedFilesInSpec, deriveExtendedStaff, isAuditTask } from '../src/scene/staffRoster';
import type { TaskSnapshot } from '../src/types/office';
import { MockEventSource, makeDoc, makeJsonResponse, makeTask as makeBaseTask } from './helpers/taskFixtures';

const makeTask = (overrides: Partial<TaskSnapshot> = {}) =>
  makeBaseTask({
    slug: '2026-12-14-sample',
    title: 'Sample Task',
    loopCount: 1,
    loopLogs: [],
    updatedAt: '2026-12-14T10:00:00.000Z',
    documents: {
      ...makeBaseTask().documents,
      status: makeDoc('status', 'status.md', true, '- **Task:** `Sample`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `DEV`\n- **Vòng kiểm định:** `1/3`\n', null),
      brd: makeDoc('brd', '01-brd.md', true, '# BRD', null),
    },
    ...overrides,
  });

function makeDoAllTask(stage: TaskSnapshot['stage'] = 'ARCHITECT'): TaskSnapshot {
  const base = makeTask({
    slug: '2026-12-14-doall-sample',
    title: 'DoAll Audit',
    stage,
    activeRole: stage === 'DEBATE' ? 'ba' : stage === 'ARCHITECT' ? 'architect' : stage === 'REVIEW' ? 'reviewer' : 'dev',
    debateParticipants: ['ba', 'architect'],
  });
  base.documents.status = makeDoc('status', 'status.md', true, `- **Task:** \`DoAll Audit\`\n- **Luồng:** \`Full Flow (Đa Phương Án)\`\n- **Trạng thái hiện tại:** \`${stage}\`\n- **Vòng kiểm định:** \`0/3\`\n`, null);
  base.documents.debate_log = makeDoc('debate_log', '01b-debate-log.md', true, '## Lượt 1\n- **[Architect A]** `Phương án A`: Tách pure helper.\n- **[Architect B]** `Phương án B`: Chia 3 lát cắt.\n', null);
  base.documents.tech_spec = makeDoc('tech_spec', '02-tech-spec.md', true, '### Allowed Files\n1. `a.ts`\n2. `b.ts`\n3. `c.ts`\n4. `d.ts`\n5. `e.ts`\n### Forbidden Files\n- `x.ts`\n\nDev 1, Dev 2, Dev 3 song song.\n', null);
  base.documents.review_report = makeDoc('review_report', '03-review-report.md', stage === 'REVIEW' || stage === 'TEST' || stage === 'DONE', 'Chế độ: 3 góc song song\n- Reviewer ①\n- Reviewer ②\n- Reviewer ③\n', null);
  base.documents.test_report = makeDoc('test_report', '04-test-report.md', true, '## 0. Test Plan (Viết trước khi Dev code)\n| TC | AC |\n', null);
  return base;
}

describe('Staff Visibility & Audit Regression (AC-01, AC-02, AUD-02, AUD-04, AUD-11, AUD-12, AUD-18)', () => {
  afterEach(() => {
    MockEventSource.instances = [];
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('AC-01 & EC-01/EC-03/EC-04: staffRoster suy diễn đúng nhân sự mở rộng (#doall, Review 3 góc, Test-First) và bảo toàn task cũ', () => {
    const doAllArch = makeDoAllTask('ARCHITECT');
    const rosterArch = deriveExtendedStaff(doAllArch);
    expect(rosterArch.isDoAll).toBe(true);
    expect(rosterArch.isAudit).toBe(false);
    expect(rosterArch.hasTestPlan).toBe(true);
    expect(rosterArch.isTestFirstActive).toBe(true);
    expect(rosterArch.architects).toHaveLength(2);
    expect(JSON.stringify(rosterArch.architects)).toContain('Architect A');
    expect(JSON.stringify(rosterArch.architects)).toContain('Architect B');
    expect(rosterArch.devs).toHaveLength(3);
    expect(JSON.stringify(rosterArch.devs)).toContain('Dev 1');
    expect(JSON.stringify(rosterArch.devs)).toContain('Dev 3');
    expect(rosterArch.reviewers).toHaveLength(3);
    expect(JSON.stringify(rosterArch.reviewers)).toContain('Reviewer ①');
    expect(JSON.stringify(rosterArch.reviewers)).toContain('Reviewer ③');

    const rosterDev = deriveExtendedStaff(makeDoAllTask('DEV'));
    expect(rosterDev.hasTestPlan).toBe(true);
    expect(rosterDev.isTestFirstActive).toBe(false);

    expect(countAllowedFilesInSpec(doAllArch.documents.tech_spec.content)).toBe(5);
    expect(countAllowedFilesInSpec('### Allowed Files\n1. `a.ts`\n2. `b.ts`\n### Forbidden Files\n- `z.ts`')).toBe(2);

    const reviewNoReportManyFiles = makeTask({ stage: 'REVIEW', activeRole: 'reviewer' });
    reviewNoReportManyFiles.documents.tech_spec = makeDoc('tech_spec', '02-tech-spec.md', true, '### Allowed Files\n1. `f1.ts`\n2. `f2.ts`\n3. `f3.ts`\n4. `f4.ts`\n### Forbidden Files\n');
    expect(deriveExtendedStaff(reviewNoReportManyFiles).isParallelReview).toBe(true);

    const reviewNoReportFewFiles = makeTask({ stage: 'REVIEW', activeRole: 'reviewer' });
    reviewNoReportFewFiles.documents.tech_spec = makeDoc('tech_spec', '02-tech-spec.md', true, '### Allowed Files\n1. `f1.ts`\n2. `f2.ts`\n### Forbidden Files\n');
    expect(deriveExtendedStaff(reviewNoReportFewFiles).isParallelReview).toBe(false);

    const auditBeforeReport = makeTask({ stage: 'REVIEW', activeRole: 'reviewer' });
    auditBeforeReport.documents.status = makeDoc('status', 'status.md', true, '- **Task:** `Audit`\n- **Luồng:** `Review / Audit`\n- **Trạng thái hiện tại:** `REVIEW`\n');
    expect(isAuditTask(auditBeforeReport)).toBe(true);
    expect(isAuditTask(doAllArch)).toBe(false);

    const legacyBroken = makeTask({ documents: {} as never });
    expect(() => deriveExtendedStaff(legacyBroken)).not.toThrow();
    const legacyRoster = deriveExtendedStaff(legacyBroken);
    expect(legacyRoster.isDoAll).toBe(false);
    expect(legacyRoster.isParallelReview).toBe(false);
    expect(legacyRoster.isTestFirstActive).toBe(false);
  });

  it('AC-02: OfficeView2D hiển thị Architect A/B, Dev 1..3, Reviewer ①②③ và Tester Test-First mà không vỡ selector cũ hay sinh SVG', () => {
    const onSelectRole = vi.fn();
    const { container, rerender } = render(<OfficeView2D task={makeDoAllTask('ARCHITECT')} selectedRole="architect" meetingRoles={[]} onSelectRole={onSelectRole} />);
    expect(container.querySelectorAll('svg')).toHaveLength(0);
    expect(screen.getByText(/Architect A/)).toBeInTheDocument();
    expect(screen.getByText(/Architect B/)).toBeInTheDocument();
    expect(screen.getByText(/Test-First/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Triển khai & 02b-dev-handoff\.md/i }));
    expect(onSelectRole).toHaveBeenCalledWith('dev');

    rerender(<OfficeView2D task={makeDoAllTask('REVIEW')} selectedRole="reviewer" meetingRoles={[]} onSelectRole={onSelectRole} />);
    for (const label of [/Dev 1/, /Dev 2/, /Dev 3/, /Reviewer ①/, /Reviewer ②/, /Reviewer ③/]) expect(screen.getByText(label)).toBeInTheDocument();

    rerender(<OfficeView2D task={makeTask({ stage: 'DEV' })} selectedRole="dev" meetingRoles={[]} onSelectRole={onSelectRole} />);
    expect(screen.queryByText(/Architect A/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Dev 1/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Reviewer ①/)).not.toBeInTheDocument();
  });

  it('AUD-02 & AUD-04: PipelineBar đánh dấu Review (Bỏ qua) cho Fast Track và ẩn Dev/Test cho Audit ngay từ pha REVIEW', () => {
    const fastDone = makeTask({ flow: 'Fast Track', stage: 'DONE', activeRole: 'ceo', gate1Approved: false, gate2Approved: false });
    const baseProps = {
      dataMode: 'live' as const, demoScenarioId: 'pass-flow' as const, onChangeDemoScenario: vi.fn(),
      demoStepIndex: 0, demoTotalSteps: 1, demoPlaying: false, onToggleDemoPlaying: vi.fn(),
      onStepDemoNext: vi.fn(), onResetDemo: vi.fn(), onFocusStep: vi.fn(), onOpenMeetingChat: vi.fn(),
    };

    const { rerender } = render(<PipelineBar task={fastDone} {...baseProps} />);
    const skippedReview = screen.getByRole('button', { name: 'Review (Bỏ qua)' });
    expect(skippedReview).toHaveClass('skipped');
    expect(skippedReview).not.toHaveClass('completed');

    const auditReview = makeTask({ stage: 'REVIEW', activeRole: 'reviewer' });
    auditReview.documents.status = makeDoc('status', 'status.md', true, '- **Task:** `Audit Repo`\n- **Luồng:** `Review / Audit`\n- **Trạng thái hiện tại:** `REVIEW`\n');
    rerender(<PipelineBar task={auditReview} {...baseProps} />);
    expect(screen.getByRole('button', { name: 'Dev (Bỏ qua)' })).toHaveClass('skipped');

    rerender(<PipelineBar task={{ ...auditReview, stage: 'DONE', activeRole: 'ceo' }} {...baseProps} />);
    expect(screen.getByRole('button', { name: 'Dev (Bỏ qua)' })).toHaveClass('skipped');
    expect(screen.getByRole('button', { name: 'Test (Bỏ qua)' })).toHaveClass('skipped');

    const { container } = render(<PipelineBar task={makeDoAllTask('ARCHITECT')} {...baseProps} />);
    expect(container.textContent).toMatch(/A\/B|Test-First/i);
  });

  it('AUD-12 & AUD-18: InspectorPanel reset roleFilter khi đổi task, lọc chat theo speaker và giữ markdown an toàn', () => {
    const taskA = makeTask({
      slug: 'task-a', title: 'Task A',
      activities: [
        { id: 'a1', timestamp: '2026-12-14T10:00:00Z', role: 'ba', summary: 'Hoạt động BA', level: 'info' },
        { id: 'a2', timestamp: '2026-12-14T10:01:00Z', role: 'dev', summary: 'Hoạt động Dev', level: 'info' },
      ],
      debateMessages: [
        { id: 'm1', round: 1, role: 'architect', speakerLabel: 'Architect A', kind: 'Phương án A', content: 'Đề xuất A', isConsensus: false },
        { id: 'm2', round: 1, role: 'dev', speakerLabel: 'Dev 1', kind: 'Triển khai', content: 'Nhận slice 1', isConsensus: false },
      ],
    });
    const taskB = makeTask({
      slug: 'task-b', title: 'Task B',
      activities: [{ id: 'b1', timestamp: '2026-12-14T11:00:00Z', role: 'ba', summary: 'BA ở Task B', level: 'info' }],
    });

    const baseInspectorProps = {
      selectedRole: 'architect' as const, selectedDocKey: 'tech_spec' as const, onSelectDocKey: vi.fn(), onChangeTab: vi.fn(),
      meetingRoles: [], replayPhase: 'idle' as const, replayIndex: 0, replayPaused: false,
      onStartReplay: vi.fn(), onToggleReplayPause: vi.fn(), onStopReplay: vi.fn(), collapsed: false, onToggleCollapse: vi.fn(),
    };

    const { rerender } = render(<InspectorPanel task={taskA} activeTab="logs" {...baseInspectorProps} />);
    const roleSelect = screen.getByLabelText('Lọc hoạt động theo vai trò') as HTMLSelectElement;
    fireEvent.change(roleSelect, { target: { value: 'dev' } });
    expect(roleSelect.value).toBe('dev');
    expect(screen.queryByText('Hoạt động BA')).not.toBeInTheDocument();

    rerender(<InspectorPanel task={taskB} activeTab="logs" {...baseInspectorProps} />);
    expect((screen.getByLabelText('Lọc hoạt động theo vai trò') as HTMLSelectElement).value).toBe('all');
    expect(screen.getByText('BA ở Task B')).toBeInTheDocument();

    rerender(<InspectorPanel task={taskA} activeTab="chat" {...baseInspectorProps} />);
    const chatList = screen.getByTestId('debate-chat-list');
    expect(chatList).toHaveTextContent('Architect A');
    expect(chatList).toHaveTextContent('Dev 1');

    const speakerSelect = (chatList.closest('.inspector-chat-body') as HTMLElement).querySelector('select');
    expect(speakerSelect).not.toBeNull();
    if (speakerSelect) {
      const targetOption = Array.from(speakerSelect.options).find((opt) => opt.textContent?.includes('Architect A'));
      expect(targetOption).toBeDefined();
      if (targetOption) {
        fireEvent.change(speakerSelect, { target: { value: targetOption.value } });
        expect(within(chatList).getByText('Đề xuất A')).toBeInTheDocument();
        expect(within(chatList).queryByText('Nhận slice 1')).not.toBeInTheDocument();
      }
    }

    const appCss = fs.readFileSync(path.resolve(__dirname, '../src/styles/app.css'), 'utf8');
    expect(appCss).toMatch(/\.markdown-content[\s\S]*overflow-wrap:\s*anywhere/);
    expect(appCss).toMatch(/\.markdown-content\s+pre[\s\S]*overflow-x:\s*auto/);
  });

  it('AC-02: LiveStatusHud hiển thị đúng nhân sự mở rộng ở DEBATE #doall và Tester Test-First ở ARCHITECT', () => {
    const { rerender } = render(<LiveStatusHud task={makeDoAllTask('DEBATE')} dataMode="live" stageStartedAt="2026-12-14T10:00:00.000Z" replayPhase="idle" />);
    const hud = screen.getByTestId('live-status-hud');
    expect(hud).toHaveTextContent(/Architect A/);
    expect(hud).toHaveTextContent(/Architect B/);

    rerender(<LiveStatusHud task={makeDoAllTask('ARCHITECT')} dataMode="live" stageStartedAt="2026-12-14T10:01:00.000Z" replayPhase="idle" />);
    expect(hud).toHaveTextContent(/Tester|Test-First/i);
  });

  it('AUD-11: LiveToast hiển thị đúng thông điệp Fast Track DONE và DEBATE #doall', async () => {
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeJsonResponse({}, false)));

    const { result } = renderHook(() => useTasksData('live'));
    const sse = MockEventSource.instances[0];
    expect(sse).toBeDefined();

    const fastDev = makeTask({ slug: '2026-12-14-fast', title: 'Fast Fix', flow: 'Fast Track', stage: 'DEV', activeRole: 'dev', loopCount: 1, contentHash: 'h1' });
    act(() => sse.emitSnapshot({ projectId: 'default', tasks: [fastDev], serverTime: '2026-12-14T10:00:00.000Z' }));
    act(() => sse.emitSnapshot({ projectId: 'default', tasks: [{ ...fastDev, stage: 'DONE', activeRole: 'ceo', contentHash: 'h2' }], serverTime: '2026-12-14T10:01:00.000Z' }));
    expect(result.current.liveToast?.level).toBe('success');
    expect(result.current.liveToast?.message).not.toContain('PASS vòng');
    expect(result.current.liveToast?.message).toMatch(/Fast Track/i);

    act(() => sse.emitSnapshot({ projectId: 'default', tasks: [{ ...makeDoAllTask('BA'), slug: '2026-12-14-doall-toast', contentHash: 'd1' }], serverTime: '2026-12-14T10:02:00.000Z' }));
    act(() => sse.emitSnapshot({ projectId: 'default', tasks: [{ ...makeDoAllTask('DEBATE'), slug: '2026-12-14-doall-toast', contentHash: 'd2' }], serverTime: '2026-12-14T10:03:00.000Z' }));
    expect(result.current.liveToast?.message).toMatch(/Architect A.*Architect B|Architect A/);

    await act(async () => { await Promise.resolve(); });
  });

  it('R-02: task #do Full Flow thường có debate log nhắc Phương án A/B KHÔNG nhận là #doall; Luồng Đa Phương Án hoặc speaker [Architect A]/[Architect B] thì có', () => {
    const normalFullFlow = makeTask({ slug: '2026-12-14-normal-do', stage: 'DEV', activeRole: 'dev' });
    normalFullFlow.documents.status = makeDoc('status', 'status.md', true, '- **Task:** `Normal Full Flow`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `DEV`\n');
    normalFullFlow.documents.debate_log = makeDoc('debate_log', '01b-debate-log.md', true, '## Lượt 1\n- **[BA]** `Đề xuất`: So sánh Phương án A và Phương án B.\n- **[Architect]** `Chốt`: Chọn Phương án A. [ĐÃ CHỐT]\n');
    const normalRoster = deriveExtendedStaff(normalFullFlow);
    expect(normalRoster.isDoAll).toBe(false);
    expect(normalRoster.architects).toHaveLength(0);
    expect(normalRoster.devs).toHaveLength(0);

    const doAllFlowTask = makeTask({ slug: '2026-12-14-doall-flow', stage: 'ARCHITECT' });
    doAllFlowTask.documents.status = makeDoc('status', 'status.md', true, '- **Luồng:** `Full Flow (Đa Phương Án)`\n- **Trạng thái hiện tại:** `ARCHITECT`\n');
    const flowRoster = deriveExtendedStaff(doAllFlowTask);
    expect(flowRoster.isDoAll).toBe(true);
    expect(flowRoster.architects).toHaveLength(2);
    expect(flowRoster.devs).toHaveLength(3);

    const speakerDoAllTask = makeTask({
      slug: '2026-12-14-speaker-doall', stage: 'DEBATE',
      debateMessages: [{ id: 'm-arch-a', round: 1, role: 'architect', speakerLabel: 'Architect A', kind: 'Đề xuất', content: 'Thiết kế A', isConsensus: false }],
    });
    expect(deriveExtendedStaff(speakerDoAllTask).isDoAll).toBe(true);
  });

  it('R-03: nhận diện đúng 3 góc song song từ dòng Chế độ `3 góc song song` và không tự bật 3 góc cho task Audit có >= 4 Allowed Files', () => {
    const parallelReviewTask = makeTask({ slug: '2026-12-14-r03-3angle', stage: 'REVIEW', activeRole: 'reviewer' });
    parallelReviewTask.documents.review_report = makeDoc('review_report', '03-review-report.md', true, '# Code Review Report\n- **Kết luận chung:** `PASS`\n- **Chế độ:** `3 góc song song`\n');
    const parallelRoster = deriveExtendedStaff(parallelReviewTask);
    expect(parallelRoster.isParallelReview).toBe(true);
    expect(parallelRoster.reviewers).toHaveLength(3);

    const auditManyFiles = makeTask({ slug: '2026-12-14-r03-audit', stage: 'REVIEW', activeRole: 'reviewer' });
    auditManyFiles.documents.status = makeDoc('status', 'status.md', true, '- **Luồng:** `Review / Audit`\n- **Trạng thái hiện tại:** `REVIEW`\n');
    auditManyFiles.documents.tech_spec = makeDoc('tech_spec', '02-tech-spec.md', true, '### Allowed Files\n1. `a.ts`\n2. `b.ts`\n3. `c.ts`\n4. `d.ts`\n### Forbidden Files\n');
    const auditRoster = deriveExtendedStaff(auditManyFiles);
    expect(auditRoster.isAudit).toBe(true);
    expect(auditRoster.isParallelReview).toBe(false);
    expect(auditRoster.reviewers).toHaveLength(0);
  });
});
