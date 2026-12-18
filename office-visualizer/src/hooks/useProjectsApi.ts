import { type MutableRefObject, useCallback } from 'react';
import type { ProjectsPayload } from '../types/office';

export interface ProjectActionResult {
  ok: boolean;
  error?: string;
}

export async function fetchJsonOrNull<T>(
  url: string,
  init?: RequestInit
): Promise<T | null> {
  try {
    const res = await fetch(url, init);
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

interface UseProjectsApiDeps {
  activeProjectIdRef: MutableRefObject<string | null>;
  requestSeqRef: MutableRefObject<number>;
  projectActionSeqRef: MutableRefObject<number>;
  fetchAbortRef: MutableRefObject<AbortController | null>;
  resetForProjectSwitch: (nextProjectId: string | null) => void;
  applyProjectsPayload: (payload: ProjectsPayload, allowProjectSwitch?: boolean) => void;
  refreshLiveNow: (expectedProjectId?: string | null) => Promise<void>;
}

export function useProjectsApi({
  activeProjectIdRef,
  requestSeqRef,
  projectActionSeqRef,
  fetchAbortRef,
  resetForProjectSwitch,
  applyProjectsPayload,
  refreshLiveNow,
}: UseProjectsApiDeps) {
  const runProjectMutation = useCallback(
    async (
      url: string,
      init: RequestInit,
      fallbackError: string,
      alwaysReset: boolean
    ): Promise<ProjectActionResult> => {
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
        const res = await fetch(url, init);
        const data = (await res.json()) as ProjectsPayload & { error?: string };
        if (myActionSeq !== projectActionSeqRef.current) return { ok: true };
        if (!res.ok) return { ok: false, error: data.error ?? fallbackError };
        if (alwaysReset || activeProjectIdRef.current !== data.activeProjectId) {
          resetForProjectSwitch(data.activeProjectId);
        }
        applyProjectsPayload(data);
        await refreshLiveNow(data.activeProjectId);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Lỗi kết nối tới server Vite.' };
      }
    },
    [
      activeProjectIdRef,
      applyProjectsPayload,
      fetchAbortRef,
      projectActionSeqRef,
      refreshLiveNow,
      requestSeqRef,
      resetForProjectSwitch,
    ]
  );

  const selectProject = useCallback(
    (id: string) =>
      runProjectMutation(
        '/api/projects/select',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id }),
        },
        'Không thể chuyển dự án.',
        true
      ),
    [runProjectMutation]
  );

  const addProject = useCallback(
    (input: { name?: string; path: string }) =>
      runProjectMutation(
        '/api/projects',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
        'Không thể thêm dự án mới.',
        true
      ),
    [runProjectMutation]
  );

  const removeProject = useCallback(
    (id: string) =>
      runProjectMutation(
        `/api/projects/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        'Không thể xóa dự án.',
        false
      ),
    [runProjectMutation]
  );

  return { selectProject, addProject, removeProject };
}
