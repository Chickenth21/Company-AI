import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useTasksData } from '../src/hooks/useTasksData';
import type { TaskSnapshot, TasksPayload } from '../src/types/office';

type ListenerFn = (event: MessageEvent<string>) => void;

class MockEventSource {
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
    const evt = new MessageEvent<string>('snapshot', {
      data: JSON.stringify(payload),
    });
    for (const fn of this.listeners.get('snapshot') ?? []) {
      fn(evt);
    }
  }
}

function makeTask(slug: string, title: string): TaskSnapshot {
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

function makeResponse(data: unknown, ok = true): Response {
  return {
    ok,
    json: async () => data,
  } as Response;
}

describe('useTasksData (Race Guard, Backoff & Coalescing — BUG-02, PERF-07)', () => {
  afterEach(() => {
    MockEventSource.instances = [];
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('BUG-02: response /api/tasks trễ của dự án cũ KHÔNG được ghi đè state sau khi selectProject sang dự án mới', async () => {
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);

    let resolveSlowMountTasks: ((res: Response) => void) | null = null;
    let firstTasksCall = true;
    const taskA = makeTask('2026-12-06-proj-a', 'Task Dự Án A');
    const taskB = makeTask('2026-12-06-proj-b', 'Task Dự Án B');

    const fetchMock = vi.fn((url: string) => {
      if (url === '/api/tasks' && firstTasksCall) {
        firstTasksCall = false;
        return new Promise<Response>((resolve) => {
          resolveSlowMountTasks = resolve;
        });
      }
      if (url === '/api/projects') {
        return Promise.resolve(
          makeResponse({
            activeProjectId: 'default',
            projects: [
              {
                id: 'default',
                name: 'Dự án A',
                projectPath: 'D:\\A',
                tasksRoot: 'D:\\A\\.agents\\tasks',
                isDefault: true,
              },
              {
                id: 'proj-b',
                name: 'Dự án B',
                projectPath: 'D:\\B',
                tasksRoot: 'D:\\B\\.agents\\tasks',
              },
            ],
          })
        );
      }
      if (url === '/api/projects/select') {
        return Promise.resolve(
          makeResponse({
            activeProjectId: 'proj-b',
            projects: [
              {
                id: 'default',
                name: 'Dự án A',
                projectPath: 'D:\\A',
                tasksRoot: 'D:\\A\\.agents\\tasks',
                isDefault: true,
              },
              {
                id: 'proj-b',
                name: 'Dự án B',
                projectPath: 'D:\\B',
                tasksRoot: 'D:\\B\\.agents\\tasks',
              },
            ],
          })
        );
      }
      if (url === '/api/tasks') {
        return Promise.resolve(
          makeResponse({
            projectId: 'proj-b',
            tasks: [taskB],
            serverTime: '2026-12-06T12:01:00.000Z',
          } satisfies TasksPayload)
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useTasksData('live'));

    await act(async () => {
      await Promise.resolve();
    });

    await act(async () => {
      const res = await result.current.selectProject('proj-b');
      expect(res.ok).toBe(true);
    });

    expect(result.current.activeProjectId).toBe('proj-b');
    expect(result.current.liveTasks.map((t) => t.title)).toEqual([
      'Task Dự Án B',
    ]);

    // Response chậm của Dự án A trả về SAU khi đã chuyển sang B -> phải bị bỏ qua
    await act(async () => {
      resolveSlowMountTasks?.(
        makeResponse({
          projectId: 'default',
          tasks: [taskA],
          serverTime: '2026-12-06T12:00:00.000Z',
        } satisfies TasksPayload)
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(result.current.activeProjectId).toBe('proj-b');
    expect(result.current.liveTasks.map((t) => t.title)).toEqual([
      'Task Dự Án B',
    ]);
  });

  it('PERF-07: focus + visibilitychange xảy ra gần nhau được gộp thành 1 lần fetchSnapshot', async () => {
    vi.useFakeTimers();
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);

    const fetchMock = vi.fn((url: string) => {
      if (url === '/api/tasks') {
        return Promise.resolve(
          makeResponse({
            projectId: 'default',
            tasks: [],
            serverTime: '2026-12-06T12:00:00.000Z',
          } satisfies TasksPayload)
        );
      }
      if (url === '/api/projects') {
        return Promise.resolve(
          makeResponse({
            activeProjectId: 'default',
            projects: [],
          })
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderHook(() => useTasksData('live'));

    await act(async () => {
      await Promise.resolve();
    });

    const baselineTasksCalls = fetchMock.mock.calls.filter(
      (call) => call[0] === '/api/tasks'
    ).length;

    act(() => {
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
      vi.advanceTimersByTime(160);
    });

    await act(async () => {
      await Promise.resolve();
    });

    const afterFocusTasksCalls = fetchMock.mock.calls.filter(
      (call) => call[0] === '/api/tasks'
    ).length;
    expect(afterFocusTasksCalls - baselineTasksCalls).toBe(1);
  });

  it('PERF-07: onopen rồi onerror khi chưa có snapshot vẫn tăng backoff (1s -> 2s), nhận snapshot mới reset về 1s', () => {
    vi.useFakeTimers();
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse({}, false))
    );

    renderHook(() => useTasksData('live'));
    expect(MockEventSource.instances).toHaveLength(1);

    // Lần 1: onopen rồi rớt ngay trước khi có dữ liệu -> chờ 1000ms
    act(() => {
      MockEventSource.instances[0].onopen?.();
      MockEventSource.instances[0].onerror?.();
    });
    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(MockEventSource.instances).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(MockEventSource.instances).toHaveLength(2);

    // Lần 2: onopen rồi rớt tiếp -> phải tăng backoff lên 2000ms (không bị reset bởi onopen)
    act(() => {
      MockEventSource.instances[1].onopen?.();
      MockEventSource.instances[1].onerror?.();
    });
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(MockEventSource.instances).toHaveLength(2);
    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(MockEventSource.instances).toHaveLength(3);

    // Lần 3: nhận được snapshot -> reset retryAttempt về 0 -> rớt sau đó reconnect sau 1000ms
    act(() => {
      MockEventSource.instances[2].emitSnapshot({
        projectId: 'default',
        tasks: [],
        serverTime: '2026-12-06T12:02:00.000Z',
      });
      MockEventSource.instances[2].onerror?.();
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(MockEventSource.instances).toHaveLength(4);
  });

  it('CR-01 / BUG-02: selectProject A trả chậm hơn selectProject B bị loại bỏ nhờ projectActionSeqRef', async () => {
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);

    let resolveSelectA: ((res: Response) => void) | null = null;
    const taskA = makeTask('2026-12-06-a', 'Task Dự Án A');
    const taskB = makeTask('2026-12-06-b', 'Task Dự Án B');
    let currentServerProject = 'default';

    const projectsList = [
      {
        id: 'default',
        name: 'Default',
        projectPath: 'D:\\Default',
        tasksRoot: 'D:\\Default\\.agents\\tasks',
        isDefault: true,
      },
      {
        id: 'proj-a',
        name: 'Dự án A',
        projectPath: 'D:\\A',
        tasksRoot: 'D:\\A\\.agents\\tasks',
      },
      {
        id: 'proj-b',
        name: 'Dự án B',
        projectPath: 'D:\\B',
        tasksRoot: 'D:\\B\\.agents\\tasks',
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url === '/api/projects') {
          return Promise.resolve(
            makeResponse({
              activeProjectId: currentServerProject,
              projects: projectsList,
            })
          );
        }
        if (url === '/api/tasks') {
          return Promise.resolve(
            makeResponse({
              projectId: currentServerProject,
              tasks:
                currentServerProject === 'proj-b'
                  ? [taskB]
                  : currentServerProject === 'proj-a'
                    ? [taskA]
                    : [],
              serverTime: '2026-12-06T12:00:00.000Z',
            } satisfies TasksPayload)
          );
        }
        if (url === '/api/projects/select') {
          const body = JSON.parse(String(init?.body ?? '{}')) as { id?: string };
          if (body.id === 'proj-a') {
            return new Promise<Response>((resolve) => {
              resolveSelectA = resolve;
            });
          }
          currentServerProject = 'proj-b';
          return Promise.resolve(
            makeResponse({
              activeProjectId: 'proj-b',
              projects: projectsList,
            })
          );
        }
        return Promise.reject(new Error(`Unexpected URL: ${url}`));
      })
    );

    const { result } = renderHook(() => useTasksData('live'));
    await act(async () => {
      await Promise.resolve();
    });

    // Bấm chọn A (đang treo), ngay sau đó bấm chọn B (hoàn tất trước)
    let promiseA: Promise<unknown> | null = null;
    act(() => {
      promiseA = result.current.selectProject('proj-a');
    });
    await act(async () => {
      await result.current.selectProject('proj-b');
    });

    expect(result.current.activeProjectId).toBe('proj-b');
    expect(result.current.liveTasks.map((t) => t.title)).toEqual([
      'Task Dự Án B',
    ]);

    // Response A hoàn tất trễ -> KHÔNG được ghi đè activeProjectId về proj-a
    await act(async () => {
      resolveSelectA?.(
        makeResponse({
          activeProjectId: 'proj-a',
          projects: projectsList,
        })
      );
      await promiseA;
      await Promise.resolve();
    });

    expect(result.current.activeProjectId).toBe('proj-b');
    expect(result.current.liveTasks.map((t) => t.title)).toEqual([
      'Task Dự Án B',
    ]);
  });

  it('tự động chuyển sang task mới nhất khi xuất hiện task mới hoặc task DONE chạy lại, không giật khi người dùng chủ động xem task cũ và không báo toast giả lúc khởi tạo', async () => {
    MockEventSource.instances = [];
    vi.stubGlobal('EventSource', MockEventSource);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(makeResponse({}, false))
    );

    const taskOldDone: TaskSnapshot = {
      ...makeTask('2026-12-06-old', 'Task Cũ'),
      stage: 'DONE',
      activeRole: 'ceo',
    };
    const taskNew: TaskSnapshot = {
      ...makeTask('2026-12-06-new', 'Task Mới Tạo'),
      stage: 'BA',
      activeRole: 'ba',
    };

    const { result } = renderHook(() => useTasksData('live'));
    const sse = MockEventSource.instances[0];
    expect(sse).toBeDefined();

    // 1. Lần tải đầu chỉ có taskOldDone -> chọn taskOldDone và KHÔNG nổ toast "Task mới"
    act(() => {
      sse.emitSnapshot({
        projectId: 'default',
        tasks: [taskOldDone],
        serverTime: '2026-12-06T12:00:00.000Z',
      });
    });
    expect(result.current.selectedTaskSlug).toBe('2026-12-06-old');
    expect(result.current.activeTask?.slug).toBe('2026-12-06-old');
    expect(result.current.liveToast).toBeNull();

    // 2. Có task mới (sắp mới nhất ở vị trí 0) -> tự động chuyển ngay sang taskNew + hiện toast "Task mới:"
    act(() => {
      sse.emitSnapshot({
        projectId: 'default',
        tasks: [taskNew, taskOldDone],
        serverTime: '2026-12-06T12:01:00.000Z',
      });
    });
    expect(result.current.selectedTaskSlug).toBe('2026-12-06-new');
    expect(result.current.activeTask?.slug).toBe('2026-12-06-new');
    expect(result.current.liveToast?.message).toBe('Task mới: Task Mới Tạo');

    // 3. Người dùng tự chọn lại taskOldDone trong khi taskNew tiếp tục chạy (BA -> DEV) -> KHÔNG bị giật khỏi taskOldDone
    act(() => {
      result.current.setSelectedTaskSlug('2026-12-06-old');
    });
    expect(result.current.selectedTaskSlug).toBe('2026-12-06-old');

    act(() => {
      sse.emitSnapshot({
        projectId: 'default',
        tasks: [
          { ...taskNew, stage: 'DEV', activeRole: 'dev', contentHash: 'h-new-2' },
          taskOldDone,
        ],
        serverTime: '2026-12-06T12:02:00.000Z',
      });
    });
    expect(result.current.selectedTaskSlug).toBe('2026-12-06-old');

    // 4. Đưa taskNew sang DONE, rồi cho taskNew chạy lại (DONE -> DEV) -> tự chuyển sang taskNew
    act(() => {
      sse.emitSnapshot({
        projectId: 'default',
        tasks: [
          { ...taskNew, stage: 'DONE', activeRole: 'ceo', contentHash: 'h-new-done' },
          taskOldDone,
        ],
        serverTime: '2026-12-06T12:03:00.000Z',
      });
    });
    expect(result.current.selectedTaskSlug).toBe('2026-12-06-old');

    act(() => {
      sse.emitSnapshot({
        projectId: 'default',
        tasks: [
          { ...taskNew, stage: 'DEV', activeRole: 'dev', contentHash: 'h-new-resume' },
          taskOldDone,
        ],
        serverTime: '2026-12-06T12:04:00.000Z',
      });
    });
    expect(result.current.selectedTaskSlug).toBe('2026-12-06-new');
    expect(result.current.activeTask?.slug).toBe('2026-12-06-new');
    expect(result.current.liveToast?.message).toBe('Tiếp tục task: Task Mới Tạo');

    await act(async () => {
      await Promise.resolve();
    });
  });
});
