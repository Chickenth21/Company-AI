import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InspectorPanel } from '../src/components/InspectorPanel';
import { App } from '../src/App';
import type { TaskSnapshot, TasksPayload } from '../src/types/office';

function makeMockTask(overrides: Partial<TaskSnapshot> = {}): TaskSnapshot {
  const emptyDoc = (key: TaskSnapshot['documents']['status']['key'], fileName: string) => ({
    key,
    fileName,
    exists: false,
    content: '',
    updatedAt: null,
  });

  return {
    slug: '2026-12-06-sample',
    title: 'Tính năng mẫu',
    flow: 'Full Flow',
    stage: 'WAIT_GATE_1',
    gate1Approved: false,
    gate2Approved: false,
    loopCount: 0,
    maxLoops: 3,
    activeRole: 'ceo',
    handoffFrom: 'ba',
    handoffTo: 'ceo',
    handoffType: 'gate',
    isReworkActive: false,
    loopLogs: [
      { loop: '1/3', reviewerResult: '-', testerResult: '-', note: '-' },
      { loop: '2/3', reviewerResult: '-', testerResult: '-', note: '-' },
      { loop: '3/3', reviewerResult: '-', testerResult: '-', note: '-' },
    ],
    documents: {
      status: {
        key: 'status',
        fileName: 'status.md',
        exists: true,
        content: '# Trạng thái',
        updatedAt: '2026-12-06T11:00:00.000Z',
      },
      brd: {
        key: 'brd',
        fileName: '01-brd.md',
        exists: true,
        content: '# BRD Mẫu',
        updatedAt: '2026-12-06T11:00:00.000Z',
      },
      debate_log: emptyDoc('debate_log', '01b-debate-log.md'),
      tech_spec: emptyDoc('tech_spec', '02-tech-spec.md'),
      dev_handoff: emptyDoc('dev_handoff', '02b-dev-handoff.md'),
      review_report: emptyDoc('review_report', '03-review-report.md'),
      test_report: emptyDoc('test_report', '04-test-report.md'),
      escalation_report: emptyDoc(
        'escalation_report',
        '05-escalation-report.md'
      ),
    },
    debateMessages: [],
    debateParticipants: [],
    debateResolved: false,
    activities: [],
    parseWarnings: [],
    updatedAt: '2026-12-06T11:00:00.000Z',
    contentHash: 'hash-1',
    ...overrides,
  };
}

describe('App UI Flows (2D Lite, Demo Mode, Gate Copy, Escalation, Empty State)', () => {
  const writeTextMock = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: { writeText: writeTextMock },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    writeTextMock.mockReset();
  });

  it('AC-08 & AC-07: khi .agents/tasks/ rỗng vẫn hiển thị an toàn và chuyển được sang Demo Mode', async () => {
    const emptyPayload: TasksPayload = {
      tasks: [],
      serverTime: '2026-12-06T11:00:00.000Z',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => emptyPayload,
      })
    );

    render(<App initialViewMode="2d" initialDataMode="live" />);

    expect(await screen.findByTestId('empty-live-banner')).toBeInTheDocument();
    expect(screen.getByTestId('office-view-2d')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Bật Demo Mode' }));
    expect(screen.getByTestId('demo-mode-banner')).toHaveTextContent(
      'CHẾ ĐỘ MÔ PHỎNG'
    );
    expect(screen.getByTestId('demo-controls')).toBeInTheDocument();
  });

  it('AC-04, AC-05, AC-09, AC-10: hiển thị nút Sao chép lệnh duyệt Gate, trạng thái đồng bộ, bảng vòng lặp và báo thiếu tài liệu', async () => {
    const payload: TasksPayload = {
      tasks: [makeMockTask({ stage: 'WAIT_GATE_1' })],
      serverTime: '2026-12-06T11:15:00.000Z',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => payload,
      })
    );

    render(<App initialViewMode="2d" initialDataMode="live" />);

    const gateBanner = await screen.findByTestId('gate-banner');
    expect(gateBanner).toHaveTextContent('Chờ Giám đốc duyệt Gate 1');

    expect(screen.getByTestId('sync-indicator')).toHaveTextContent(
      'Đang đồng bộ'
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Sao chép lệnh duyệt Gate/i })
    );
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        'Duyệt Gate 1. Chuyển sang Architect thiết kế Tech Spec.'
      );
    });

    // Nhấn vào bàn Architect trong 2D Lite (chưa có 02-tech-spec.md) -> báo gọn gàng không crash
    fireEvent.click(
      screen.getByRole('button', { name: /Thiết kế & 02-tech-spec\.md/i })
    );
    expect(screen.getByTestId('markdown-viewer')).toHaveTextContent(
      'Tài liệu chưa được tạo'
    );

    // Chuyển tab sang Nhật ký
    fireEvent.click(screen.getByRole('tab', { name: /Nhật ký/i }));
    expect(screen.getByTestId('loop-log-table')).toHaveTextContent('1/3');
  });

  it('AC-04 & AC-05: Tab Phòng Họp hiển thị chat theo vai trò, badge ĐÃ CHỐT và nút Phát lại cuộc họp', async () => {
    render(<App initialViewMode="2d" initialDataMode="demo" />);

    // Tiến 1 bước sang pha DEBATE để có nhật ký hội thoại 01b-debate-log.md
    fireEvent.click(screen.getByRole('button', { name: /Bước kế/i }));
    fireEvent.click(screen.getByRole('tab', { name: /Phòng Họp \(3\)/i }));
    const chatList = await screen.findByTestId('debate-chat-list');
    expect(chatList).toHaveTextContent('ĐÃ CHỐT');
    expect(chatList).toHaveTextContent('BA');
    expect(chatList).toHaveTextContent('Architect');
    // Kiểm tra .debate-msg-content render qua ReactMarkdown (<p>)
    expect(chatList.querySelector('.debate-msg-content p')).not.toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: /Phát lại cuộc họp/i })
    );
    expect(
      screen.getByRole('button', { name: /Tạm dừng/i })
    ).toBeInTheDocument();
  });

  it('AC-06: hiển thị cảnh báo đỏ ngắt mạch ESCALATED vòng 3/3 và mở 05-escalation-report.md', async () => {
    render(<App initialViewMode="2d" initialDataMode="demo" />);

    const scenarioSelect = screen.getByLabelText('Kịch bản mô phỏng');
    fireEvent.change(scenarioSelect, { target: { value: 'escalated-loop3' } });

    const nextBtn = screen.getByRole('button', { name: /Bước kế/i });
    for (let i = 0; i < 7; i += 1) {
      fireEvent.click(nextBtn);
    }

    const escBanner = await screen.findByTestId('escalated-banner');
    expect(escBanner).toHaveTextContent('NGẮT MẠCH VÒNG 3/3');

    fireEvent.click(
      screen.getByRole('button', { name: /Mở 05-escalation-report\.md/i })
    );
    expect(screen.getByTestId('markdown-viewer')).toHaveTextContent(
      'Ngắt Mạch Vòng 3/3'
    );
  });

  it('AC-07: tab Phòng Họp render Markdown (code inline, strong, danh sách sub-bullet) không để lộ backtick thô', () => {
    const emptyDoc = (
      key:
        | 'status'
        | 'brd'
        | 'debate_log'
        | 'tech_spec'
        | 'dev_handoff'
        | 'review_report'
        | 'test_report'
        | 'escalation_report',
      fileName: string
    ) => ({
      key,
      fileName,
      exists: false,
      content: '',
      updatedAt: null,
    });

    const task = {
      slug: '2026-12-07-bdc-md',
      title: 'Kiểm tra Markdown Phòng Họp',
      flow: 'Full Flow' as const,
      stage: 'ARCHITECT' as const,
      gate1Approved: false,
      gate2Approved: false,
      loopCount: 0,
      maxLoops: 3 as const,
      activeRole: 'architect' as const,
      isReworkActive: false,
      loopLogs: [],
      debateParticipants: ['ba' as const, 'architect' as const],
      debateResolved: false,
      debateMessages: [
        {
          id: 'm1',
          round: 1,
          role: 'architect' as const,
          kind: 'Phản biện',
          content:
            'Đã kiểm tra **ưu tiên** trong `kpi.test.js`:\n- Ý 1: Giữ nguyên API\n- Ý 2: Không đổi schema',
          isConsensus: false,
        },
      ],
      documents: {
        status: emptyDoc('status', 'status.md'),
        brd: emptyDoc('brd', '01-brd.md'),
        debate_log: emptyDoc('debate_log', '01b-debate-log.md'),
        tech_spec: emptyDoc('tech_spec', '02-tech-spec.md'),
        dev_handoff: emptyDoc('dev_handoff', '02b-dev-handoff.md'),
        review_report: emptyDoc('review_report', '03-review-report.md'),
        test_report: emptyDoc('test_report', '04-test-report.md'),
        escalation_report: emptyDoc(
          'escalation_report',
          '05-escalation-report.md'
        ),
      },
      activities: [],
      parseWarnings: [],
      updatedAt: '2026-12-07T04:00:00.000Z',
      contentHash: 'h-md',
    };

    render(
      <InspectorPanel
        task={task}
        selectedRole="architect"
        selectedDocKey="tech_spec"
        onSelectDocKey={vi.fn()}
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

    const chatList = screen.getByTestId('debate-chat-list');
    expect(chatList.querySelector('.debate-msg-content code')).toHaveTextContent(
      'kpi.test.js'
    );
    expect(
      chatList.querySelector('.debate-msg-content strong')
    ).toHaveTextContent('ưu tiên');
    expect(chatList.querySelectorAll('.debate-msg-content li')).toHaveLength(2);
    expect(chatList).not.toHaveTextContent('`kpi.test.js`');
  });
});
