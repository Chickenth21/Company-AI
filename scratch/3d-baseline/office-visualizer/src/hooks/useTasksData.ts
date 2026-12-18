import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEMO_SCENARIOS,
  buildDemoTaskSnapshot,
} from '../demo/demoScenarios';
import { ROLE_BY_ID, STAGE_LABELS } from '../scene/officeLayout';
import { deriveExtendedStaff } from '../scene/staffRoster';
import type {
  AgentRoleId,
  ConnectionStatus,
  DataMode,
  DemoScenarioId,
  LiveToastEvent,
  ProjectConfig,
  ProjectsPayload,
  TaskSnapshot,
  TasksPayload,
  WorkflowStage,
} from '../types/office';

const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000] as const;
const TOAST_AUTO_DISMISS_MS = 3500;
const FOCUS_DEBOUNCE_MS = 150;
const STAGE_STARTED_STORAGE_PREFIX = 'ai-office:stage-started:';

function readStageStartedAt(storageKey: string): string | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const ms = Date.parse(raw);
    if (Number.isNaN(ms) || ms > Date.now()) return null;
    return raw;
  } catch {
    return null;
  }
}

function writeStageStartedAt(storageKey: string, value: string): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(storageKey, value);
  } catch {
    // Bỏ qua khi sessionStorage bị chặn hoặc đầy
  }
}

export interface ProjectActionResult {
  ok: boolean;
  error?: string;
}

export interface UseTasksDataResult {
  dataMode: DataMode;
  setDataMode: (mode: DataMode) => void;
  liveTasks: TaskSnapshot[];
  selectedTaskSlug: string | null;
  setSelectedTaskSlug: (slug: string) => void;
  activeTask: TaskSnapshot | null;
  connectionStatus: ConnectionStatus;
  lastSyncAt: string | null;
  stageStartedAt: string | null;
  liveToast: LiveToastEvent | null;
  dismissToast: () => void;
  projects: ProjectConfig[];
  activeProjectId: string | null;
  selectProject: (id: string) => Promise<ProjectActionResult>;
  addProject: (input: {
    name?: string;
    path: string;
  }) => Promise<ProjectActionResult>;
  removeProject: (id: string) => Promise<ProjectActionResult>;
  demoScenarioId: DemoScenarioId;
  setDemoScenarioId: (id: DemoScenarioId) => void;
  demoStepIndex: number;
  demoTotalSteps: number;
  demoPlaying: boolean;
  setDemoPlaying: (playing: boolean) => void;
  stepDemoNext: () => void;
  resetDemo: () => void;
}

export function useTasksData(initialMode: DataMode = 'live'): UseTasksDataResult {
  const [dataMode, setDataMode] = useState<DataMode>(initialMode);
  const [liveTasks, setLiveTasks] = useState<TaskSnapshot[]>([]);
  const [selectedTaskSlug, setSelectedTaskSlug] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('connecting');
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [stageStartedAt, setStageStartedAt] = useState<string | null>(null);
  const [liveToast, setLiveToast] = useState<LiveToastEvent | null>(null);

  const [projects, setProjects] = useState<ProjectConfig[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  const [demoScenarioId, setDemoScenarioIdState] =
    useState<DemoScenarioId>('pass-flow');
  const [demoStepIndex, setDemoStepIndex] = useState<number>(0);
  const [demoPlaying, setDemoPlaying] = useState<boolean>(false);

  const activeProjectIdRef = useRef<string | null>(null);
  const requestSeqRef = useRef<number>(0);
  const projectActionSeqRef = useRef<number>(0);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const lastPayloadSigRef = useRef<string | null>(null);
  const knownTaskStagesRef = useRef<Map<string, WorkflowStage> | null>(null);
  const selectedTaskSlugRef = useRef<string | null>(null);
  selectedTaskSlugRef.current = selectedTaskSlug;
  const stageAnchorRef = useRef<{
    key: string;
    slug: string;
    startedAt: string;
  } | null>(null);
  const prevLiveSnapRef = useRef<{
    slug: string;
    stage: WorkflowStage;
    activeRole: AgentRoleId;
    debateCount: number;
  } | null>(null);

  const resetForProjectSwitch = useCallback((nextProjectId: string | null) => {
    requestSeqRef.current += 1;
    if (fetchAbortRef.current) {
      fetchAbortRef.current.abort();
      fetchAbortRef.current = null;
    }
    activeProjectIdRef.current = nextProjectId;
    lastPayloadSigRef.current = null;
    prevLiveSnapRef.current = null;
    stageAnchorRef.current = null;
    knownTaskStagesRef.current = null;
    selectedTaskSlugRef.current = null;
    setLiveToast(null);
    setStageStartedAt(null);
    setLiveTasks([]);
    setSelectedTaskSlug(null);
  }, []);

  const handleSelectTaskSlug = useCallback((slug: string) => {
    selectedTaskSlugRef.current = slug;
    setSelectedTaskSlug(slug);
  }, []);

  const dismissToast = useCallback(() => {
    setLiveToast(null);
  }, []);

  const applyProjectsPayload = useCallback(
    (payload: ProjectsPayload, allowProjectSwitch = true): void => {
      if (!payload || !Array.isArray(payload.projects)) return;
      if (
        allowProjectSwitch &&
        activeProjectIdRef.current !== null &&
        payload.activeProjectId &&
        activeProjectIdRef.current !== payload.activeProjectId
      ) {
        resetForProjectSwitch(payload.activeProjectId);
      } else if (payload.activeProjectId && activeProjectIdRef.current === null) {
        activeProjectIdRef.current = payload.activeProjectId;
      }
      setProjects(payload.projects);
      if (payload.activeProjectId) {
        setActiveProjectId(payload.activeProjectId);
      }
    },
    [resetForProjectSwitch]
  );

  const applyTasksPayload = useCallback(
    (payload: TasksPayload, expectedProjectId?: string | null): void => {
      if (
        expectedProjectId &&
        payload.projectId &&
        payload.projectId !== expectedProjectId
      ) {
        return;
      }
      if (
        payload.projectId &&
        activeProjectIdRef.current !== null &&
        activeProjectIdRef.current !== payload.projectId
      ) {
        resetForProjectSwitch(payload.projectId);
        setActiveProjectId(payload.projectId);
      } else if (payload.projectId && activeProjectIdRef.current === null) {
        activeProjectIdRef.current = payload.projectId;
        setActiveProjectId(payload.projectId);
      }

      const projectKey = payload.projectId ?? activeProjectIdRef.current ?? 'default';
      const payloadSig = `${projectKey}::${payload.tasks.map((t) => `${t.slug}:${t.contentHash}`).join('|')}`;
      if (
        lastPayloadSigRef.current === payloadSig &&
        knownTaskStagesRef.current !== null
      ) {
        setLastSyncAt(payload.serverTime ?? new Date().toISOString());
        setConnectionStatus('connected');
        return;
      }
      lastPayloadSigRef.current = payloadSig;

      const prevMap = knownTaskStagesRef.current;
      const nextMap = new Map<string, WorkflowStage>(
        payload.tasks.map((t) => [t.slug, t.stage])
      );
      knownTaskStagesRef.current = nextMap;

      setLiveTasks(payload.tasks);
      setLastSyncAt(payload.serverTime ?? new Date().toISOString());
      setConnectionStatus('connected');

      if (prevMap !== null) {
        const newestNewTask = payload.tasks.find((t) => !prevMap.has(t.slug));
        if (newestNewTask) {
          selectedTaskSlugRef.current = newestNewTask.slug;
          setSelectedTaskSlug(newestNewTask.slug);
          setLiveToast({
            id: `toast-${Date.now()}-new-task-${newestNewTask.slug}`,
            message: `Task mới: ${newestNewTask.title}`,
            role: newestNewTask.activeRole,
            level: 'info',
          });
          return;
        }

        const wokenTask = payload.tasks.find((t) => {
          const prevStage = prevMap.get(t.slug);
          return (
            (prevStage === 'DONE' || prevStage === 'IDLE') &&
            t.stage !== 'DONE' &&
            t.stage !== 'IDLE'
          );
        });
        if (wokenTask && selectedTaskSlugRef.current !== wokenTask.slug) {
          selectedTaskSlugRef.current = wokenTask.slug;
          setSelectedTaskSlug(wokenTask.slug);
          setLiveToast({
            id: `toast-${Date.now()}-resume-task-${wokenTask.slug}`,
            message: `Tiếp tục task: ${wokenTask.title}`,
            role: wokenTask.activeRole,
            level: 'info',
          });
          return;
        }
      }

      setSelectedTaskSlug((prev) => {
        if (prev && payload.tasks.some((t) => t.slug === prev)) {
          selectedTaskSlugRef.current = prev;
          return prev;
        }
        const nextSlug = payload.tasks[0]?.slug ?? null;
        selectedTaskSlugRef.current = nextSlug;
        return nextSlug;
      });
    },
    [resetForProjectSwitch]
  );

  const refreshLiveNow = useCallback(
    async (expectedProjectId?: string | null): Promise<void> => {
      if (typeof fetch !== 'function') return;
      const mySeq = ++requestSeqRef.current;
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
      }
      const controller =
        typeof AbortController !== 'undefined' ? new AbortController() : null;
      fetchAbortRef.current = controller;

      try {
        const init = controller ? { signal: controller.signal } : undefined;
        const [tasksRes, projectsRes] = await Promise.all([
          fetch('/api/tasks', init),
          fetch('/api/projects', init).catch(() => null),
        ]);
        if (mySeq !== requestSeqRef.current) return;

        if (projectsRes && projectsRes.ok) {
          const projPayload = (await projectsRes.json()) as ProjectsPayload;
          if (mySeq !== requestSeqRef.current) return;
          if (
            !expectedProjectId ||
            projPayload.activeProjectId === expectedProjectId
          ) {
            applyProjectsPayload(projPayload, !expectedProjectId);
          }
        }
        if (tasksRes && tasksRes.ok) {
          const tasksPayload = (await tasksRes.json()) as TasksPayload;
          if (mySeq !== requestSeqRef.current) return;
          applyTasksPayload(tasksPayload, expectedProjectId);
        }
      } catch {
        // Bỏ qua AbortError hoặc lỗi mạng tạm thời
      } finally {
        if (fetchAbortRef.current === controller) {
          fetchAbortRef.current = null;
        }
      }
    },
    [applyProjectsPayload, applyTasksPayload]
  );

  // Đồng bộ Live Mode qua SSE (auto-reconnect backoff) + fetch khi mount & focus tab
  useEffect(() => {
    if (dataMode !== 'live') {
      return undefined;
    }

    let cancelled = false;
    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let focusDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;

    setConnectionStatus('connecting');

    const fetchSnapshot = (): void => {
      if (typeof fetch !== 'function' || cancelled) return;
      const mySeq = ++requestSeqRef.current;
      const capturedProjectId = activeProjectIdRef.current;

      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
      }
      const controller =
        typeof AbortController !== 'undefined' ? new AbortController() : null;
      fetchAbortRef.current = controller;
      const init = controller ? { signal: controller.signal } : undefined;

      void Promise.all([
        fetch('/api/tasks', init)
          .then((res) => (res.ok ? (res.json() as Promise<TasksPayload>) : null))
          .catch(() => null),
        fetch('/api/projects', init)
          .then((res) =>
            res.ok ? (res.json() as Promise<ProjectsPayload>) : null
          )
          .catch(() => null),
      ]).then(([tasksPayload, projectsPayload]) => {
        if (fetchAbortRef.current === controller) {
          fetchAbortRef.current = null;
        }
        if (cancelled || mySeq !== requestSeqRef.current) return;

        // Nếu dự án hiện tại vừa bị đổi trong lúc fetch cũ đang bay thì hủy kết quả cũ
        if (
          capturedProjectId !== null &&
          activeProjectIdRef.current !== capturedProjectId
        ) {
          return;
        }

        if (projectsPayload) {
          applyProjectsPayload(projectsPayload);
        }
        if (tasksPayload) {
          applyTasksPayload(tasksPayload);
        } else if (!source) {
          setConnectionStatus('disconnected');
        }
      });
    };

    const scheduleCoalescedFetch = (): void => {
      if (cancelled || focusDebounceTimer !== null) return;
      focusDebounceTimer = setTimeout(() => {
        focusDebounceTimer = null;
        if (!cancelled) {
          fetchSnapshot();
        }
      }, FOCUS_DEBOUNCE_MS);
    };

    const handleSnapshot = (event: MessageEvent<string>): void => {
      try {
        retryAttempt = 0;
        const parsed = JSON.parse(event.data) as TasksPayload;
        if (!cancelled) {
          requestSeqRef.current += 1;
          if (fetchAbortRef.current) {
            fetchAbortRef.current.abort();
            fetchAbortRef.current = null;
          }
          applyTasksPayload(parsed);
        }
      } catch {
        // Bỏ qua payload lỗi định dạng
      }
    };

    const handleProjects = (event: MessageEvent<string>): void => {
      try {
        const parsed = JSON.parse(event.data) as ProjectsPayload;
        if (!cancelled) {
          if (
            activeProjectIdRef.current !== null &&
            parsed.activeProjectId &&
            parsed.activeProjectId !== activeProjectIdRef.current
          ) {
            requestSeqRef.current += 1;
          }
          applyProjectsPayload(parsed);
        }
      } catch {
        // Bỏ qua payload lỗi định dạng
      }
    };

    const handleHeartbeat = (): void => {
      if (!cancelled) {
        retryAttempt = 0;
        setConnectionStatus('connected');
        setLastSyncAt(new Date().toISOString());
      }
    };

    const closeSource = (): void => {
      if (!source) return;
      source.removeEventListener('snapshot', handleSnapshot as EventListener);
      source.removeEventListener('projects', handleProjects as EventListener);
      source.removeEventListener('heartbeat', handleHeartbeat as EventListener);
      source.onopen = null;
      source.onerror = null;
      source.close();
      source = null;
    };

    const scheduleReconnect = (): void => {
      if (
        cancelled ||
        reconnectTimer !== null ||
        typeof EventSource === 'undefined'
      ) {
        return;
      }
      const delay =
        RECONNECT_DELAYS_MS[
          Math.min(retryAttempt, RECONNECT_DELAYS_MS.length - 1)
        ];
      retryAttempt += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!cancelled) {
          setConnectionStatus('connecting');
          fetchSnapshot();
          connectStream();
        }
      }, delay);
    };

    const connectStream = (): void => {
      if (cancelled || typeof EventSource === 'undefined') {
        return;
      }
      closeSource();
      source = new EventSource('/api/tasks/stream');
      source.addEventListener('snapshot', handleSnapshot as EventListener);
      source.addEventListener('projects', handleProjects as EventListener);
      source.addEventListener('heartbeat', handleHeartbeat as EventListener);
      // Không reset retryAttempt tại onopen để backoff hoạt động đúng nếu stream rớt ngay
      source.onopen = () => {
        if (!cancelled) {
          setConnectionStatus('connected');
        }
      };
      source.onerror = () => {
        if (!cancelled) {
          setConnectionStatus('disconnected');
          closeSource();
          scheduleReconnect();
        }
      };
    };

    fetchSnapshot();
    connectStream();

    const handleWindowFocus = (): void => {
      scheduleCoalescedFetch();
    };

    const handleVisibilityChange = (): void => {
      if (document.visibilityState === 'visible') {
        scheduleCoalescedFetch();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleWindowFocus);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      cancelled = true;
      knownTaskStagesRef.current = null;
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (focusDebounceTimer !== null) {
        clearTimeout(focusDebounceTimer);
        focusDebounceTimer = null;
      }
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
        fetchAbortRef.current = null;
      }
      closeSource();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleWindowFocus);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [dataMode, applyProjectsPayload, applyTasksPayload]);

  const selectProject = useCallback(
    async (id: string): Promise<ProjectActionResult> => {
      if (typeof fetch !== 'function') {
        return { ok: false, error: 'Trình duyệt không hỗ trợ fetch.' };
      }
      const myActionSeq = ++projectActionSeqRef.current;
      requestSeqRef.current += 1;
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
        fetchAbortRef.current = null;
      }
      try {
        const res = await fetch('/api/projects/select', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        });
        const data = (await res.json()) as ProjectsPayload & { error?: string };
        if (myActionSeq !== projectActionSeqRef.current) {
          return { ok: true };
        }
        if (!res.ok) {
          return {
            ok: false,
            error: data.error ?? 'Không thể chuyển dự án.',
          };
        }
        resetForProjectSwitch(data.activeProjectId);
        applyProjectsPayload(data);
        await refreshLiveNow(data.activeProjectId);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Lỗi kết nối tới server Vite.' };
      }
    },
    [applyProjectsPayload, refreshLiveNow, resetForProjectSwitch]
  );

  const addProject = useCallback(
    async (input: { name?: string; path: string }): Promise<ProjectActionResult> => {
      if (typeof fetch !== 'function') {
        return { ok: false, error: 'Trình duyệt không hỗ trợ fetch.' };
      }
      const myActionSeq = ++projectActionSeqRef.current;
      requestSeqRef.current += 1;
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
        fetchAbortRef.current = null;
      }
      try {
        const res = await fetch('/api/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        const data = (await res.json()) as ProjectsPayload & { error?: string };
        if (myActionSeq !== projectActionSeqRef.current) {
          return { ok: true };
        }
        if (!res.ok) {
          return {
            ok: false,
            error: data.error ?? 'Không thể thêm dự án mới.',
          };
        }
        resetForProjectSwitch(data.activeProjectId);
        applyProjectsPayload(data);
        await refreshLiveNow(data.activeProjectId);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Lỗi kết nối tới server Vite.' };
      }
    },
    [applyProjectsPayload, refreshLiveNow, resetForProjectSwitch]
  );

  const removeProject = useCallback(
    async (id: string): Promise<ProjectActionResult> => {
      if (typeof fetch !== 'function') {
        return { ok: false, error: 'Trình duyệt không hỗ trợ fetch.' };
      }
      const myActionSeq = ++projectActionSeqRef.current;
      requestSeqRef.current += 1;
      if (fetchAbortRef.current) {
        fetchAbortRef.current.abort();
        fetchAbortRef.current = null;
      }
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
        const data = (await res.json()) as ProjectsPayload & { error?: string };
        if (myActionSeq !== projectActionSeqRef.current) {
          return { ok: true };
        }
        if (!res.ok) {
          return {
            ok: false,
            error: data.error ?? 'Không thể xóa dự án.',
          };
        }
        if (activeProjectIdRef.current !== data.activeProjectId) {
          resetForProjectSwitch(data.activeProjectId);
        }
        applyProjectsPayload(data);
        await refreshLiveNow(data.activeProjectId);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Lỗi kết nối tới server Vite.' };
      }
    },
    [applyProjectsPayload, refreshLiveNow, resetForProjectSwitch]
  );

  const demoTotalSteps = DEMO_SCENARIOS[demoScenarioId].steps.length;

  // Khi rời Demo Mode hoặc chạm bước cuối, dừng bộ đếm thuần khiết ngoài state updater
  useEffect(() => {
    if (dataMode !== 'demo' && demoPlaying) {
      setDemoPlaying(false);
    }
  }, [dataMode, demoPlaying]);

  useEffect(() => {
    if (dataMode === 'demo' && demoPlaying && demoStepIndex >= demoTotalSteps - 1) {
      setDemoPlaying(false);
    }
  }, [dataMode, demoPlaying, demoStepIndex, demoTotalSteps]);

  useEffect(() => {
    if (dataMode !== 'demo' || !demoPlaying) {
      return undefined;
    }

    const timer = setInterval(() => {
      setDemoStepIndex((prev) => Math.min(prev + 1, demoTotalSteps - 1));
    }, 2200);

    return () => {
      clearInterval(timer);
    };
  }, [dataMode, demoPlaying, demoTotalSteps]);

  const setDemoScenarioId = useCallback((id: DemoScenarioId) => {
    setDemoScenarioIdState(id);
    setDemoStepIndex(0);
    setDemoPlaying(false);
  }, []);

  const stepDemoNext = useCallback(() => {
    setDemoStepIndex((prev) => Math.min(prev + 1, demoTotalSteps - 1));
  }, [demoTotalSteps]);

  const resetDemo = useCallback(() => {
    setDemoStepIndex(0);
    setDemoPlaying(false);
  }, []);

  const activeTask = useMemo<TaskSnapshot | null>(() => {
    if (dataMode === 'demo') {
      return buildDemoTaskSnapshot(demoScenarioId, demoStepIndex);
    }
    if (liveTasks.length === 0) {
      return null;
    }
    return (
      liveTasks.find((task) => task.slug === selectedTaskSlug) ?? liveTasks[0]
    );
  }, [dataMode, demoScenarioId, demoStepIndex, liveTasks, selectedTaskSlug]);

  // Neo mốc bắt đầu pha hiện tại (không reset khi sửa file trong cùng pha)
  useEffect(() => {
    if (!activeTask) {
      stageAnchorRef.current = null;
      setStageStartedAt(null);
      return;
    }

    const projectScope = dataMode === 'live' ? activeProjectId ?? 'default' : 'demo';
    const nextKey = `${dataMode}:${projectScope}:${activeTask.slug}:${activeTask.stage}`;
    const storageKey = `${STAGE_STARTED_STORAGE_PREFIX}${nextKey}`;
    const prevAnchor = stageAnchorRef.current;

    if (prevAnchor && prevAnchor.key === nextKey) {
      return;
    }

    const persistedStartedAt = readStageStartedAt(storageKey);
    let startedAt = persistedStartedAt ?? new Date().toISOString();
    const isSameTaskTransition = Boolean(
      prevAnchor &&
        prevAnchor.key.startsWith(`${dataMode}:${projectScope}:${activeTask.slug}:`)
    );

    if (
      !persistedStartedAt &&
      !isSameTaskTransition &&
      dataMode === 'live' &&
      activeTask.updatedAt
    ) {
      const parsedMs = Date.parse(activeTask.updatedAt);
      if (!Number.isNaN(parsedMs) && parsedMs <= Date.now()) {
        startedAt = new Date(parsedMs).toISOString();
      }
    }

    writeStageStartedAt(storageKey, startedAt);
    stageAnchorRef.current = {
      key: nextKey,
      slug: activeTask.slug,
      startedAt,
    };
    setStageStartedAt(startedAt);
  }, [activeTask, activeProjectId, dataMode]);

  // Phát Live Toast khi ở Live Mode có chuyển pha / đổi nhân sự / tin nhắn họp mới
  useEffect(() => {
    if (dataMode !== 'live' || !activeTask) {
      prevLiveSnapRef.current = null;
      setLiveToast(null);
      return;
    }

    const debateCount = activeTask.debateMessages.length;
    const prev = prevLiveSnapRef.current;

    if (prev && prev.slug === activeTask.slug) {
      const stageLabel = STAGE_LABELS[activeTask.stage] ?? activeTask.stage;
      const roleLabel =
        ROLE_BY_ID[activeTask.activeRole]?.shortLabel ?? activeTask.activeRole;

      if (prev.stage !== activeTask.stage) {
        let message = `${roleLabel} → Chuyển sang pha ${stageLabel}`;
        let level: LiveToastEvent['level'] = 'info';

        if (activeTask.stage === 'DEBATE') {
          const roster = deriveExtendedStaff(activeTask);
          message = roster.isDoAll
            ? 'BA, Architect A & Architect B vào Phòng Họp phản biện'
            : 'BA & Architect vào Phòng Họp phản biện';
        } else if (activeTask.stage === 'DONE') {
          if (activeTask.flow === 'Fast Track') {
            message = 'Hoàn tất Fast Track — Tester đã kiểm thử nghiệm thu';
          } else {
            const roster = deriveExtendedStaff(activeTask);
            if (roster.isAudit) {
              message = 'Hoàn tất Review / Audit tổng hợp';
            } else {
              message = `Hoàn tất tác vụ — PASS vòng ${activeTask.loopCount}/${activeTask.maxLoops}`;
            }
          }
          level = 'success';
        } else if (activeTask.stage === 'ESCALATED') {
          message = `Ngắt mạch vòng ${activeTask.loopCount}/${activeTask.maxLoops} — Cần Giám đốc quyết định`;
          level = 'error';
        } else if (
          activeTask.stage === 'WAIT_GATE_1' ||
          activeTask.stage === 'WAIT_GATE_2' ||
          activeTask.isReworkActive
        ) {
          level = 'warning';
        }

        setLiveToast({
          id: `toast-${Date.now()}-${activeTask.stage}`,
          message,
          role: activeTask.activeRole,
          level,
        });
      } else if (debateCount > prev.debateCount) {
        const latestMsg = activeTask.debateMessages[debateCount - 1];
        if (latestMsg) {
          const speakerLabel =
            latestMsg.speakerLabel ??
            ROLE_BY_ID[latestMsg.role]?.shortLabel ??
            latestMsg.role;
          const snippet =
            latestMsg.content.length > 72
              ? `${latestMsg.content.slice(0, 69)}...`
              : latestMsg.content;
          setLiveToast({
            id: `toast-${Date.now()}-debate-${debateCount}`,
            message: `${speakerLabel} (Phòng Họp): ${snippet}`,
            role: latestMsg.role,
            level: latestMsg.isConsensus ? 'success' : 'info',
          });
        }
      } else if (prev.activeRole !== activeTask.activeRole) {
        setLiveToast({
          id: `toast-${Date.now()}-role-${activeTask.activeRole}`,
          message: `Chuyển lượt xử lý sang ${roleLabel}`,
          role: activeTask.activeRole,
          level: 'info',
        });
      }
    }

    prevLiveSnapRef.current = {
      slug: activeTask.slug,
      stage: activeTask.stage,
      activeRole: activeTask.activeRole,
      debateCount,
    };
  }, [activeTask, dataMode]);

  useEffect(() => {
    if (!liveToast) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setLiveToast(null);
    }, TOAST_AUTO_DISMISS_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [liveToast]);

  return {
    dataMode,
    setDataMode,
    liveTasks,
    selectedTaskSlug,
    setSelectedTaskSlug: handleSelectTaskSlug,
    activeTask,
    connectionStatus,
    lastSyncAt,
    stageStartedAt,
    liveToast,
    dismissToast,
    projects,
    activeProjectId,
    selectProject,
    addProject,
    removeProject,
    demoScenarioId,
    setDemoScenarioId,
    demoStepIndex,
    demoTotalSteps,
    demoPlaying,
    setDemoPlaying,
    stepDemoNext,
    resetDemo,
  };
}
