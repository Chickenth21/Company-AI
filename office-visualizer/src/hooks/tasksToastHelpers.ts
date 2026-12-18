import { ROLE_BY_ID, STAGE_LABELS } from '../scene/officeLayout';
import { deriveExtendedStaff } from '../scene/staffRoster';
import type {
  AgentRoleId,
  DataMode,
  LiveToastEvent,
  TaskSnapshot,
  WorkflowStage,
} from '../types/office';

export const STAGE_STARTED_STORAGE_PREFIX = 'ai-office:stage-started:';

export interface LiveSnapCursor {
  slug: string;
  stage: WorkflowStage;
  activeRole: AgentRoleId;
  debateCount: number;
}

export function readStageStartedAt(storageKey: string): string | null {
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

export function writeStageStartedAt(storageKey: string, value: string): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(storageKey, value);
  } catch {
    // Bỏ qua khi sessionStorage bị chặn hoặc đầy
  }
}

export function resolveStageStartedAt(
  storageKey: string,
  dataMode: DataMode,
  activeTask: TaskSnapshot,
  isSameTaskTransition: boolean
): string {
  const persistedStartedAt = readStageStartedAt(storageKey);
  let startedAt = persistedStartedAt ?? new Date().toISOString();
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
  return startedAt;
}

export function buildTaskSyncToast(
  prevMap: Map<string, WorkflowStage>,
  tasks: TaskSnapshot[],
  selectedSlug: string | null
): { slug: string; toast: LiveToastEvent } | null {
  const newestNewTask = tasks.find((t) => !prevMap.has(t.slug));
  if (newestNewTask) {
    return {
      slug: newestNewTask.slug,
      toast: {
        id: `toast-${Date.now()}-new-task-${newestNewTask.slug}`,
        message: `Task mới: ${newestNewTask.title}`,
        role: newestNewTask.activeRole,
        level: 'info',
      },
    };
  }

  const wokenTask = tasks.find((t) => {
    const prevStage = prevMap.get(t.slug);
    return (
      (prevStage === 'DONE' || prevStage === 'IDLE') &&
      t.stage !== 'DONE' &&
      t.stage !== 'IDLE'
    );
  });
  if (wokenTask && selectedSlug !== wokenTask.slug) {
    return {
      slug: wokenTask.slug,
      toast: {
        id: `toast-${Date.now()}-resume-task-${wokenTask.slug}`,
        message: `Tiếp tục task: ${wokenTask.title}`,
        role: wokenTask.activeRole,
        level: 'info',
      },
    };
  }
  return null;
}

export function buildActiveTaskToast(
  prev: LiveSnapCursor,
  activeTask: TaskSnapshot
): LiveToastEvent | null {
  const debateCount = activeTask.debateMessages.length;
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
        message = roster.isAudit
          ? 'Hoàn tất Review / Audit tổng hợp'
          : `Hoàn tất tác vụ — PASS vòng ${activeTask.loopCount}/${activeTask.maxLoops}`;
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

    return {
      id: `toast-${Date.now()}-${activeTask.stage}`,
      message,
      role: activeTask.activeRole,
      level,
    };
  }

  if (debateCount > prev.debateCount) {
    const latestMsg = activeTask.debateMessages[debateCount - 1];
    if (!latestMsg) return null;
    const speakerLabel =
      latestMsg.speakerLabel ??
      ROLE_BY_ID[latestMsg.role]?.shortLabel ??
      latestMsg.role;
    const snippet =
      latestMsg.content.length > 72
        ? `${latestMsg.content.slice(0, 69)}...`
        : latestMsg.content;
    return {
      id: `toast-${Date.now()}-debate-${debateCount}`,
      message: `${speakerLabel} (Phòng Họp): ${snippet}`,
      role: latestMsg.role,
      level: latestMsg.isConsensus ? 'success' : 'info',
    };
  }

  if (prev.activeRole !== activeTask.activeRole) {
    return {
      id: `toast-${Date.now()}-role-${activeTask.activeRole}`,
      message: `Chuyển lượt xử lý sang ${roleLabel}`,
      role: activeTask.activeRole,
      level: 'info',
    };
  }

  return null;
}
