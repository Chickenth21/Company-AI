import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { FloatingCameraDock } from '../src/components/FloatingCameraDock';
import { LiveStatusHud } from '../src/components/LiveStatusHud';
import { PipelineBar } from '../src/components/PipelineBar';
import { TopBar } from '../src/components/TopBar';
import type { TaskSnapshot } from '../src/types/office';
import { MockEventSource, makeDoc, makeJsonResponse, makeTask as makeBaseTask } from './helpers/taskFixtures';

const makeTask = (overrides: Partial<TaskSnapshot> = {}) =>
  makeBaseTask({
    slug: '2026-12-06-rt-task',
    title: 'Realtime Task',
    stage: 'BA',
    gate1Approved: false,
    gate2Approved: false,
    activeRole: 'ba',
    handoffFrom: 'ceo',
    handoffTo: 'ba',
    handoffType: 'forward',
    loopLogs: [],
    debateParticipants: [],
    debateResolved: false,
    updatedAt: '2026-12-06T12:00:00.000Z',
    contentHash: 'hash-init',
    documents: { ...makeBaseTask().documents, status: makeDoc('status', 'status.md', false, '', null) },
    ...overrides,
  });

describe('UI Redesign & Realtime Agents (AC-01..AC-05)', () => {
  afterEach(() => {
    MockEventSource.instances = [];
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('AC-01: TopBar không chứa nút camera; FloatingCameraDock chứa đủ preset 0..6 & nút điều khiển ở 3D và ẩn ở 2D', () => {
    const { container } = render(
      <TopBar
        dataMode="demo" onChangeDataMode={vi.fn()} viewMode="3d" onChangeViewMode={vi.fn()}
        liveTasks={[]} selectedTaskSlug={null} onSelectTaskSlug={vi.fn()} connectionStatus="connected" lastSyncAt="2026-12-06T12:00:00.000Z"
      />
    );
    const header = container.querySelector('header.top-bar') as HTMLElement;
    expect(header).toBeInTheDocument();
    expect(within(header).queryByRole('button', { name: /Phòng Họp/i })).toBeNull();
    expect(within(header).queryByRole('button', { name: /Auto-Follow/i })).toBeNull();
    expect(within(header).queryByRole('button', { name: /Reset/i })).toBeNull();

    const onSelectPreset = vi.fn();
    render(
      <FloatingCameraDock
        cameraPreset={0} onSelectCameraPreset={onSelectPreset} autoFollow={true}
        onToggleAutoFollow={vi.fn()} onFocusMeetingRoom={vi.fn()} onResetCamera={vi.fn()}
      />
    );
    const dock = screen.getByTestId('floating-camera-dock');
    for (const name of ['0', '6', /Phòng Họp/i, /Auto-Follow/i, /Reset/i]) {
      expect(within(dock).getByRole('button', { name })).toBeInTheDocument();
    }
    fireEvent.click(within(dock).getByRole('button', { name: '3' }));
    expect(onSelectPreset).toHaveBeenCalledWith(3);

    cleanup();
    render(<App initialViewMode="2d" initialDataMode="demo" />);
    expect(screen.queryByTestId('floating-camera-dock')).not.toBeInTheDocument();
  });

  it('AC-02 & AC-05: LiveStatusHud hiển thị mm:ss đếm từng giây khi chạy và dừng lại khi DONE', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T12:00:00.000Z'));

    const { rerender } = render(
      <LiveStatusHud task={makeTask({ stage: 'DEV', activeRole: 'dev' })} dataMode="live" stageStartedAt="2026-12-06T12:00:00.000Z" replayPhase="idle" />
    );
    expect(screen.getByTestId('live-status-hud')).toHaveTextContent('Đang lập trình');
    expect(screen.getByTestId('hud-phase-timer')).toHaveTextContent('00:00');

    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.getByTestId('hud-phase-timer')).toHaveTextContent('00:05');

    rerender(<LiveStatusHud task={makeTask({ stage: 'DONE', activeRole: 'ceo', loopCount: 1 })} dataMode="live" stageStartedAt="2026-12-06T12:00:00.000Z" replayPhase="idle" />);
    expect(screen.getByTestId('hud-phase-timer')).toHaveTextContent('00:05');
    act(() => { vi.advanceTimersByTime(4000); });
    expect(screen.getByTestId('hud-phase-timer')).toHaveTextContent('00:05');
  });

  it('AC-04 & AC-05: Live Mode ở DEBATE tự hiện câu nói mới nhất, hiện Toast chuyển pha tự tắt 3.5s và nhường quyền Replay', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('EventSource', MockEventSource);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));

    render(<App initialViewMode="2d" initialDataMode="live" />);
    const source = MockEventSource.instances[0];
    expect(source).toBeDefined();

    const msg1 = { id: 'debate-1-1', round: 1, role: 'ba' as const, kind: 'Đề xuất', content: 'BA đề xuất tách Floating Camera Dock', isConsensus: false };
    act(() => source.emitSnapshot({
      tasks: [makeTask({ stage: 'DEBATE', activeRole: 'ba', debateParticipants: ['ba', 'architect'], debateMessages: [msg1], contentHash: 'h1' })],
      serverTime: '2026-12-06T12:00:01.000Z',
    }));
    expect(screen.queryByTestId('live-toast')).not.toBeInTheDocument();
    expect(screen.getByText('BA đề xuất tách Floating Camera Dock')).toBeInTheDocument();

    const msg2 = { id: 'debate-1-2', round: 1, role: 'architect' as const, kind: 'Phản biện', content: 'Architect chốt cô lập timer để giữ 60fps', isConsensus: false };
    act(() => source.emitSnapshot({
      tasks: [makeTask({ stage: 'DEBATE', activeRole: 'architect', debateParticipants: ['ba', 'architect'], debateMessages: [msg1, msg2], contentHash: 'h2' })],
      serverTime: '2026-12-06T12:00:03.000Z',
    }));
    expect(screen.getByText('Architect chốt cô lập timer để giữ 60fps')).toBeInTheDocument();
    expect(screen.getByTestId('live-toast')).toHaveTextContent('Architect (Phòng Họp)');

    act(() => { vi.advanceTimersByTime(3600); });
    expect(screen.queryByTestId('live-toast')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Phòng Họp \(2\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Phát lại cuộc họp/i }));
    expect(screen.getByTestId('live-status-hud')).toHaveTextContent('REPLAY');
  });

  it('AC-03: EventSource tự kết nối lại theo backoff 1s khi gặp lỗi', () => {
    vi.useFakeTimers();
    vi.stubGlobal('EventSource', MockEventSource);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));

    render(<App initialViewMode="2d" initialDataMode="live" />);
    expect(MockEventSource.instances).toHaveLength(1);

    act(() => { MockEventSource.instances[0].triggerError(); });
    expect(screen.getByTestId('sync-indicator')).toHaveTextContent('Mất kết nối');
    expect(MockEventSource.instances[0].closed).toBe(true);

    act(() => { vi.advanceTimersByTime(1000); });
    expect(MockEventSource.instances).toHaveLength(2);
  });

  it('BUG-05 & IMP-03: Replay chạy trọn chu kỳ entering -> speaking -> returning -> idle khi DEBATE, và chặn phím tắt 0-6 khi mở Modal', async () => {
    vi.useFakeTimers();
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);
    vi.stubGlobal('fetch', vi.fn((url: string) =>
      url === '/api/projects'
        ? Promise.resolve(makeJsonResponse({
            activeProjectId: 'default',
            projects: [{ id: 'default', name: 'Công Ty AI', projectPath: 'D:\\CongTyAI', tasksRoot: 'D:\\CongTyAI\\.agents\\tasks', isDefault: true }],
          }))
        : Promise.resolve({ ok: false })
    ));

    const { container } = render(<App initialViewMode="2d" initialDataMode="live" />);
    const sse = MockEventSource.instances[0];
    act(() => sse.emitSnapshot({
      projectId: 'default',
      tasks: [makeTask({
        stage: 'DEBATE', activeRole: 'ba', debateParticipants: ['ba', 'architect'], debateResolved: true, contentHash: 'h-replay',
        debateMessages: [
          { id: 'r1', round: 1, role: 'ba', kind: 'Đề xuất', content: 'Đề xuất chốt vòng 1', isConsensus: false },
          { id: 'r2', round: 2, role: 'architect', kind: 'Chốt', content: 'Đã chốt vòng 2', isConsensus: true },
        ],
      })],
      serverTime: '2026-12-06T12:00:00.000Z',
    }));

    fireEvent.click(screen.getByRole('tab', { name: /Phòng Họp \(2\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Phát lại cuộc họp/i }));
    expect(screen.getByText('Đang đi bộ vào Phòng Họp...')).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(2200); });
    expect(screen.getByText('Lượt 1/2')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(2800); });
    expect(screen.getByText('Lượt 2/2')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(2800); });
    expect(screen.getByText('Đã chốt — Đang đi về bàn...')).toBeInTheDocument();
    expect(screen.queryByTestId('meeting-room-grid-2d')).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(2200); });
    expect(screen.queryByText('REPLAY')).not.toBeInTheDocument();

    const selectedBeforeModal = container.querySelector('.station-card-2d.selected')?.getAttribute('data-role');
    fireEvent.click(screen.getByTestId('manage-projects-btn'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: '3' });
    expect(container.querySelector('.station-card-2d.selected')?.getAttribute('data-role')).toBe(selectedBeforeModal);
  });

  it('IMP-02 & IMP-04: PipelineBar đánh dấu skipped cho bước bỏ qua trên Fast Track và Review Audit', () => {
    const baseDocs = { ...makeTask().documents, status: makeDoc('status', 'status.md', true, '', null) };
    const pipeProps = {
      dataMode: 'live' as const, demoScenarioId: 'pass-flow' as const, onChangeDemoScenario: vi.fn(),
      demoStepIndex: 0, demoTotalSteps: 1, demoPlaying: false, onToggleDemoPlaying: vi.fn(),
      onStepDemoNext: vi.fn(), onResetDemo: vi.fn(), onFocusStep: vi.fn(), onOpenMeetingChat: vi.fn(),
    };

    const { rerender } = render(<PipelineBar task={makeTask({ flow: 'Fast Track', stage: 'DONE', documents: baseDocs })} {...pipeProps} />);
    expect(screen.getByRole('navigation', { name: 'Tiến độ quy trình' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'BA (Bỏ qua)' })).toHaveClass('skipped');
    expect(screen.getByRole('button', { name: 'Architect (Bỏ qua)' })).toHaveClass('skipped');
    expect(screen.getByRole('button', { name: 'Dev' })).toHaveClass('completed');

    rerender(
      <PipelineBar
        task={makeTask({
          flow: 'Full Flow', stage: 'DONE',
          documents: { ...baseDocs, brd: makeDoc('brd', '01-brd.md', true, '', null), tech_spec: makeDoc('tech_spec', '02-tech-spec.md', true, '', null), review_report: makeDoc('review_report', '03-review-report.md', true, '', null) },
        })}
        {...pipeProps}
      />
    );
    expect(screen.getByRole('button', { name: 'Dev (Bỏ qua)' })).toHaveClass('skipped');
    expect(screen.getByRole('button', { name: 'Test (Bỏ qua)' })).toHaveClass('skipped');
    expect(screen.getByRole('button', { name: 'Review' })).toHaveClass('completed');
  });
});
