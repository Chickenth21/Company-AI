import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEMO_SCENARIOS, buildDemoTaskSnapshot } from '../demo/demoScenarios';
import type {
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
import {
  type LiveSnapCursor,
  STAGE_STARTED_STORAGE_PREFIX,
  buildActiveTaskToast,
  buildTaskSyncToast,
  resolveStageStartedAt,
} from './tasksToastHelpers';
import {
  type ProjectActionResult,
  fetchJsonOrNull,
  useProjectsApi,
} from './useProjectsApi';

export type { ProjectActionResult };

const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000] as const;
const TOAST_AUTO_DISMISS_MS = 3500;
const FOCUS_DEBOUNCE_MS = 150;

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
  addProject: (input: { name?: string; path: string }) => Promise<ProjectActionResult>;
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
  const prevLiveSnapRef = useRef<LiveSnapCursor | null>(null);

  const abortInflightFetch = useCallback(() => {
    if (fetchAbortRef.current) {
      fetchAbortRef.current.abort();
      fetchAbortRef.current = null;
    }
  }, []);

  const resetForProjectSwitch = useCallback(
    (nextProjectId: string | null) => {
      requestSeqRef.current += 1;
      abortInflightFetch();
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
    },
    [abortInflightFetch]
  );

  const syncProjectSwitch = useCallback(
    (projectId: string | undefined, allowSwitch: boolean, syncState: boolean) => {
      if (!projectId) return;
      if (allowSwitch && activeProjectIdRef.current !== null && activeProjectIdRef.current !== projectId) {
        resetForProjectSwitch(projectId);
        if (syncState) setActiveProjectId(projectId);
      } else if (activeProjectIdRef.current === null) {
        activeProjectIdRef.current = projectId;
        if (syncState) setActiveProjectId(projectId);
      }
    },
    [resetForProjectSwitch]
  );

  const handleSelectTaskSlug = useCallback((slug: string) => {
    selectedTaskSlugRef.current = slug;
    setSelectedTaskSlug(slug);
  }, []);

  const dismissToast = useCallback(() => setLiveToast(null), []);

  const applyProjectsPayload = useCallback(
    (payload: ProjectsPayload, allowProjectSwitch = true): void => {
      if (!payload || !Array.isArray(payload.projects)) return;
      syncProjectSwitch(payload.activeProjectId, allowProjectSwitch, false);
      setProjects(payload.projects);
      if (payload.activeProjectId) setActiveProjectId(payload.activeProjectId);
    },
    [syncProjectSwitch]
  );

  const applyTasksPayload = useCallback(
    (payload: TasksPayload, expectedProjectId?: string | null): void => {
      if (expectedProjectId && payload.projectId && payload.projectId !== expectedProjectId) return;
      syncProjectSwitch(payload.projectId, true, true);

      const projectKey = payload.projectId ?? activeProjectIdRef.current ?? 'default';
      const payloadSig = `${projectKey}::${payload.tasks.map((t) => `${t.slug}:${t.contentHash}`).join('|')}`;
      if (lastPayloadSigRef.current === payloadSig && knownTaskStagesRef.current !== null) {
        setLastSyncAt(payload.serverTime ?? new Date().toISOString());
        setConnectionStatus('connected');
        return;
      }
      lastPayloadSigRef.current = payloadSig;

      const prevMap = knownTaskStagesRef.current;
      knownTaskStagesRef.current = new Map(payload.tasks.map((t) => [t.slug, t.stage]));
      setLiveTasks(payload.tasks);
      setLastSyncAt(payload.serverTime ?? new Date().toISOString());
      setConnectionStatus('connected');

      if (prevMap !== null) {
        const alert = buildTaskSyncToast(prevMap, payload.tasks, selectedTaskSlugRef.current);
        if (alert) {
          selectedTaskSlugRef.current = alert.slug;
          setSelectedTaskSlug(alert.slug);
          setLiveToast(alert.toast);
          return;
        }
      }

      setSelectedTaskSlug((prev) => {
        const nextSlug = prev && payload.tasks.some((t) => t.slug === prev) ? prev : (payload.tasks[0]?.slug ?? null);
        selectedTaskSlugRef.current = nextSlug;
        return nextSlug;
      });
    },
    [syncProjectSwitch]
  );

  const runLiveFetch = useCallback(
    async (expectedProjectId?: string | null, guardCancelled?: () => boolean, onNoTasks?: () => void): Promise<void> => {
      if (typeof fetch !== 'function' || guardCancelled?.()) return;
      const mySeq = ++requestSeqRef.current;
      const capturedProjectId = activeProjectIdRef.current;
      abortInflightFetch();
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      fetchAbortRef.current = controller;
      const init = controller ? { signal: controller.signal } : undefined;

      try {
        const [tasksPayload, projectsPayload] = await Promise.all([
          fetchJsonOrNull<TasksPayload>('/api/tasks', init),
          fetchJsonOrNull<ProjectsPayload>('/api/projects', init),
        ]);
        if (guardCancelled?.() || mySeq !== requestSeqRef.current) return;
        if (!expectedProjectId && capturedProjectId !== null && activeProjectIdRef.current !== capturedProjectId) return;
        if (projectsPayload && (!expectedProjectId || projectsPayload.activeProjectId === expectedProjectId)) {
          applyProjectsPayload(projectsPayload, !expectedProjectId);
        }
        if (tasksPayload) applyTasksPayload(tasksPayload, expectedProjectId);
        else onNoTasks?.();
      } finally {
        if (fetchAbortRef.current === controller) fetchAbortRef.current = null;
      }
    },
    [abortInflightFetch, applyProjectsPayload, applyTasksPayload]
  );

  const refreshLiveNow = useCallback(
    (expectedProjectId?: string | null) => runLiveFetch(expectedProjectId),
    [runLiveFetch]
  );

  // Đồng bộ Live Mode qua SSE (auto-reconnect backoff) + fetch khi mount & focus tab
  useEffect(() => {
    if (dataMode !== 'live') return undefined;

    let cancelled = false;
    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let focusDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;

    setConnectionStatus('connecting');

    const fetchSnapshot = (): void => {
      void runLiveFetch(undefined, () => cancelled, () => {
        if (!source) setConnectionStatus('disconnected');
      });
    };

    const scheduleCoalescedFetch = (): void => {
      if (cancelled || focusDebounceTimer !== null) return;
      focusDebounceTimer = setTimeout(() => {
        focusDebounceTimer = null;
        if (!cancelled) fetchSnapshot();
      }, FOCUS_DEBOUNCE_MS);
    };

    const handleSnapshot = (event: MessageEvent<string>): void => {
      try {
        retryAttempt = 0;
        const parsed = JSON.parse(event.data) as TasksPayload;
        if (!cancelled) {
          requestSeqRef.current += 1;
          abortInflightFetch();
          applyTasksPayload(parsed);
        }
      } catch { /* Bỏ qua payload lỗi định dạng */ }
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
      } catch { /* Bỏ qua payload lỗi định dạng */ }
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
      if (cancelled || reconnectTimer !== null || typeof EventSource === 'undefined') return;
      const delay = RECONNECT_DELAYS_MS[Math.min(retryAttempt, RECONNECT_DELAYS_MS.length - 1)];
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
      if (cancelled || typeof EventSource === 'undefined') return;
      closeSource();
      source = new EventSource('/api/tasks/stream');
      source.addEventListener('snapshot', handleSnapshot as EventListener);
      source.addEventListener('projects', handleProjects as EventListener);
      source.addEventListener('heartbeat', handleHeartbeat as EventListener);
      source.onopen = () => { if (!cancelled) setConnectionStatus('connected'); };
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

    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'visible') scheduleCoalescedFetch();
    };
    if (typeof window !== 'undefined') window.addEventListener('focus', scheduleCoalescedFetch);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      knownTaskStagesRef.current = null;
      if (reconnectTimer !== null) clearTimeout(reconnectTimer);
      if (focusDebounceTimer !== null) clearTimeout(focusDebounceTimer);
      abortInflightFetch();
      closeSource();
      if (typeof window !== 'undefined') window.removeEventListener('focus', scheduleCoalescedFetch);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [abortInflightFetch, applyProjectsPayload, applyTasksPayload, dataMode, runLiveFetch]);

  const { selectProject, addProject, removeProject } = useProjectsApi({
    activeProjectIdRef,
    requestSeqRef,
    projectActionSeqRef,
    fetchAbortRef,
    resetForProjectSwitch,
    applyProjectsPayload,
    refreshLiveNow,
  });

  const demoTotalSteps = DEMO_SCENARIOS[demoScenarioId].steps.length;

  useEffect(() => {
    if (demoPlaying && (dataMode !== 'demo' || demoStepIndex >= demoTotalSteps - 1)) {
      setDemoPlaying(false);
    }
  }, [dataMode, demoPlaying, demoStepIndex, demoTotalSteps]);

  useEffect(() => {
    if (dataMode !== 'demo' || !demoPlaying) return undefined;
    const timer = setInterval(() => {
      setDemoStepIndex((prev) => Math.min(prev + 1, demoTotalSteps - 1));
    }, 2200);
    return () => clearInterval(timer);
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
    if (dataMode === 'demo') return buildDemoTaskSnapshot(demoScenarioId, demoStepIndex);
    if (liveTasks.length === 0) return null;
    return liveTasks.find((task) => task.slug === selectedTaskSlug) ?? liveTasks[0];
  }, [dataMode, demoScenarioId, demoStepIndex, liveTasks, selectedTaskSlug]);

  useEffect(() => {
    if (!activeTask) {
      stageAnchorRef.current = null;
      setStageStartedAt(null);
      return;
    }
    const projectScope = dataMode === 'live' ? activeProjectId ?? 'default' : 'demo';
    const nextKey = `${dataMode}:${projectScope}:${activeTask.slug}:${activeTask.stage}`;
    if (stageAnchorRef.current?.key === nextKey) return;

    const isSameTaskTransition = Boolean(
      stageAnchorRef.current?.key.startsWith(`${dataMode}:${projectScope}:${activeTask.slug}:`)
    );
    const startedAt = resolveStageStartedAt(
      `${STAGE_STARTED_STORAGE_PREFIX}${nextKey}`,
      dataMode,
      activeTask,
      isSameTaskTransition
    );
    stageAnchorRef.current = { key: nextKey, slug: activeTask.slug, startedAt };
    setStageStartedAt(startedAt);
  }, [activeTask, activeProjectId, dataMode]);

  useEffect(() => {
    if (dataMode !== 'live' || !activeTask) {
      prevLiveSnapRef.current = null;
      setLiveToast(null);
      return;
    }
    const prev = prevLiveSnapRef.current;
    if (prev && prev.slug === activeTask.slug) {
      const nextToast = buildActiveTaskToast(prev, activeTask);
      if (nextToast) setLiveToast(nextToast);
    }
    prevLiveSnapRef.current = {
      slug: activeTask.slug,
      stage: activeTask.stage,
      activeRole: activeTask.activeRole,
      debateCount: activeTask.debateMessages.length,
    };
  }, [activeTask, dataMode]);

  useEffect(() => {
    if (!liveToast) return undefined;
    const timer = setTimeout(() => setLiveToast(null), TOAST_AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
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
