import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import type { ProjectsPayload, TaskSnapshot, TasksPayload } from '../src/types/office';

function makeTask(
  slug: string,
  title: string,
  stage: TaskSnapshot['stage']
): TaskSnapshot {
  const emptyDoc = (
    key: TaskSnapshot['documents']['status']['key'],
    fileName: string
  ) => ({
    key,
    fileName,
    exists: false,
    content: '',
    updatedAt: null,
  });

  return {
    slug,
    title,
    flow: 'Full Flow',
    stage,
    gate1Approved: false,
    gate2Approved: false,
    loopCount: 0,
    maxLoops: 3,
    activeRole: stage === 'DEV' ? 'dev' : 'ba',
    isReworkActive: false,
    loopLogs: [],
    debateMessages: [],
    debateParticipants: [],
    debateResolved: false,
    documents: {
      status: emptyDoc('status', 'status.md'),
      brd: emptyDoc('brd', '01-brd.md'),
      debate_log: emptyDoc('debate_log', '01b-debate-log.md'),
      tech_spec: emptyDoc('tech_spec', '02-tech-spec.md'),
      dev_handoff: emptyDoc('dev_handoff', '02b-dev-handoff.md'),
      review_report: emptyDoc('review_report', '03-review-report.md'),
      test_report: emptyDoc('test_report', '04-test-report.md'),
      escalation_report: emptyDoc('escalation_report', '05-escalation-report.md'),
    },
    activities: [],
    parseWarnings: [],
    updatedAt: '2026-12-06T12:00:00.000Z',
    contentHash: `hash-${slug}`,
  };
}

describe('Multi-Project Switcher & Modal UI (AC-02..AC-06)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('AC-02..AC-06: Thêm dự án, báo lỗi đường dẫn sai, chuyển dự án reset HUD không toast giả, và xóa dự án trong Modal', async () => {
    let currentProjectsPayload: ProjectsPayload = {
      activeProjectId: 'default',
      projects: [
        {
          id: 'default',
          name: 'Công Ty AI',
          projectPath: 'D:\\Công Ty AI',
          tasksRoot: 'D:\\Công Ty AI\\.agents\\tasks',
          isDefault: true,
        },
      ],
    };

    let currentTasksPayload: TasksPayload = {
      projectId: 'default',
      tasks: [makeTask('2026-12-06-task-a', 'Task Dự Án A', 'BA')],
      serverTime: '2026-12-06T12:00:00.000Z',
    };

    const fetchMock = vi.fn(
      async (url: string | URL | Request, init?: RequestInit) => {
        const pathUrl = typeof url === 'string' ? url : url.toString();
        const method = init?.method ?? 'GET';

        if (pathUrl === '/api/projects' && method === 'GET') {
          return new Response(JSON.stringify(currentProjectsPayload), {
            status: 200,
          });
        }
        if (pathUrl === '/api/tasks' && method === 'GET') {
          return new Response(JSON.stringify(currentTasksPayload), {
            status: 200,
          });
        }
        if (pathUrl === '/api/projects' && method === 'POST') {
          const parsed = JSON.parse(String(init?.body ?? '{}')) as {
            name?: string;
            path?: string;
          };
          if (!parsed.path || parsed.path.includes('khong-ton-tai')) {
            return new Response(
              JSON.stringify({
                error: 'Không tìm thấy thư mục tại đường dẫn đã nhập.',
              }),
              { status: 400 }
            );
          }
          const newProj = {
            id: 'du-an-b',
            name: parsed.name || 'DuAnB',
            projectPath: parsed.path,
            tasksRoot: `${parsed.path}\\.agents\\tasks`,
            isDefault: false,
          };
          currentProjectsPayload = {
            activeProjectId: 'du-an-b',
            projects: [...currentProjectsPayload.projects, newProj],
          };
          currentTasksPayload = {
            projectId: 'du-an-b',
            tasks: [makeTask('2026-12-06-task-b', 'Task Dự Án B', 'DEV')],
            serverTime: '2026-12-06T12:01:00.000Z',
          };
          return new Response(
            JSON.stringify({ project: newProj, ...currentProjectsPayload }),
            { status: 201 }
          );
        }
        if (pathUrl === '/api/projects/du-an-b' && method === 'DELETE') {
          currentProjectsPayload = {
            activeProjectId: 'default',
            projects: currentProjectsPayload.projects.filter(
              (p) => p.id !== 'du-an-b'
            ),
          };
          currentTasksPayload = {
            projectId: 'default',
            tasks: [makeTask('2026-12-06-task-a', 'Task Dự Án A', 'BA')],
            serverTime: '2026-12-06T12:02:00.000Z',
          };
          return new Response(JSON.stringify(currentProjectsPayload), {
            status: 200,
          });
        }
        return new Response(JSON.stringify({ error: 'Not Found' }), {
          status: 404,
        });
      }
    );

    vi.stubGlobal('fetch', fetchMock);

    render(<App initialViewMode="2d" initialDataMode="live" />);

    expect(
      await screen.findByTestId('live-status-hud')
    ).toHaveTextContent('Task Dự Án A');

    // Mở Modal quản lý dự án từ TopBar
    fireEvent.click(screen.getByTestId('manage-projects-btn'));
    const modal = await screen.findByTestId('project-modal');

    // Thử đường dẫn sai -> hiển thị lỗi tiếng Việt rõ ràng
    fireEvent.change(within(modal).getByLabelText('Đường dẫn thư mục dự án'), {
      target: { value: 'D:\\khong-ton-tai' },
    });
    fireEvent.click(
      within(modal).getByRole('button', { name: /Thêm & Theo dõi/i })
    );
    expect(
      await screen.findByTestId('project-modal-error')
    ).toHaveTextContent('Không tìm thấy thư mục');

    // Nhập đường dẫn hợp lệ -> đóng modal, chuyển sang Dự án B và KHÔNG bắn toast giả
    fireEvent.change(within(modal).getByLabelText('Tên dự án'), {
      target: { value: 'Dự Án B' },
    });
    fireEvent.change(within(modal).getByLabelText('Đường dẫn thư mục dự án'), {
      target: { value: 'D:\\DuAnB' },
    });
    fireEvent.click(
      within(modal).getByRole('button', { name: /Thêm & Theo dõi/i })
    );

    await waitFor(() => {
      expect(screen.queryByTestId('project-modal')).not.toBeInTheDocument();
    });
    expect(
      await screen.findByTestId('live-status-hud')
    ).toHaveTextContent('Task Dự Án B');
    expect(screen.queryByTestId('live-toast')).not.toBeInTheDocument();

    // Mở lại Modal và xóa Dự án B -> quay về Dự án A mặc định
    fireEvent.click(screen.getByTestId('manage-projects-btn'));
    const modal2 = await screen.findByTestId('project-modal');
    expect(within(modal2).getByTestId('project-list')).toHaveTextContent(
      'Dự Án B'
    );
    fireEvent.click(
      within(modal2).getByRole('button', { name: /Xóa dự án Dự Án B/i })
    );

    await waitFor(() => {
      expect(screen.getByTestId('live-status-hud')).toHaveTextContent(
        'Task Dự Án A'
      );
    });
  });
});
