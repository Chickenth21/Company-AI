import { Clock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { normalizeDepartment } from '../data/orgRoster';
import {
  ROLE_BY_ID,
  STAGE_LABELS,
  VISUAL_STATE_COLORS,
  getRoleVisualState,
} from '../scene/officeLayout';
import { deriveExtendedStaff } from '../scene/staffRoster';
import type { AgentRoleId, DataMode, TaskSnapshot } from '../types/office';
import type { ReplayPhase } from './InspectorPanel';

interface LiveStatusHudProps {
  task: TaskSnapshot | null;
  dataMode: DataMode;
  stageStartedAt: string | null;
  replayPhase: ReplayPhase;
}

function formatDurationMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function LiveStatusHud({
  task,
  dataMode,
  stageStartedAt,
  replayPhase,
}: LiveStatusHudProps) {
  const isRunning = Boolean(
    task &&
      task.stage !== 'DONE' &&
      task.stage !== 'ESCALATED' &&
      task.stage !== 'IDLE' &&
      stageStartedAt
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Cô lập timer 1s ngay trong component lá để không re-render cây App/WebGL
  useEffect(() => {
    setNowMs(Date.now());
    if (!isRunning) {
      return undefined;
    }

    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [isRunning, stageStartedAt, task?.stage]);

  const startMs = stageStartedAt ? Date.parse(stageStartedAt) : NaN;
  const elapsedSec =
    !task || task.stage === 'IDLE' || Number.isNaN(startMs)
      ? 0
      : Math.max(0, Math.floor((nowMs - startMs) / 1000));

  const stage = task?.stage ?? 'IDLE';
  const stageLabel = STAGE_LABELS[stage] ?? stage;
  const activeRole = task?.activeRole ?? 'ceo';
  const debateRoles = useMemo<ReadonlyArray<AgentRoleId>>(
    () =>
      stage === 'DEBATE'
        ? (task?.debateParticipants ?? (['ba', 'architect'] as AgentRoleId[]))
        : [],
    [stage, task?.debateParticipants]
  );
  const roster = useMemo(
    () => deriveExtendedStaff(task, debateRoles),
    [task, debateRoles]
  );
  const visualState = getRoleVisualState(
    task,
    activeRole,
    debateRoles
  );
  const stateColor = VISUAL_STATE_COLORS[visualState].color;

  let actorSummary = 'Đang chờ nhiệm vụ mới';
  if (task) {
    if (stage === 'DEBATE') {
      const uniqueSpeakers: string[] = [];
      for (const msg of task.debateMessages) {
        const label =
          msg.speakerLabel ?? ROLE_BY_ID[msg.role]?.shortLabel ?? msg.role;
        if (!uniqueSpeakers.includes(label)) {
          uniqueSpeakers.push(label);
        }
      }
      if (uniqueSpeakers.length > 0) {
        const formatted =
          uniqueSpeakers.length === 1
            ? uniqueSpeakers[0]
            : `${uniqueSpeakers.slice(0, -1).join(', ')} & ${uniqueSpeakers[uniqueSpeakers.length - 1]}`;
        actorSummary = `${formatted} đang thảo luận`;
      } else if (roster.isDoAll && roster.architects.length > 0) {
        const hasBa =
          task.debateParticipants.length === 0 ||
          task.debateParticipants.includes('ba');
        const archNames = roster.architects.map((a) => a.label).join(' & ');
        actorSummary = hasBa
          ? `BA, ${archNames} đang thảo luận`
          : `${archNames} đang thảo luận`;
      } else {
        const participants =
          task.debateParticipants.length > 0
            ? task.debateParticipants
            : (['ba', 'architect'] as const);
        const names = participants
          .map((roleId) => ROLE_BY_ID[roleId]?.shortLabel ?? roleId)
          .join(' & ');
        actorSummary = `${names} đang thảo luận`;
      }
    } else if (stage === 'ARCHITECT') {
      const archActor =
        roster.architects.length > 0
          ? roster.architects.map((a) => a.label).join(' & ')
          : ROLE_BY_ID[activeRole]?.shortLabel ?? activeRole;
      actorSummary = roster.isTestFirstActive
        ? `${archActor} • Tester (Test-First)`
        : archActor;
    } else if (stage === 'DEV' && roster.devs.length > 0) {
      actorSummary = roster.devs.map((d) => d.label).join(', ');
    } else if (stage === 'REVIEW' && roster.reviewers.length > 0) {
      actorSummary = roster.reviewers.map((r) => r.label).join(', ');
    } else {
      actorSummary = ROLE_BY_ID[activeRole]?.shortLabel ?? activeRole;
    }
  }

  return (
    <section
      className="live-status-hud"
      data-testid="live-status-hud"
      aria-label="Tóm tắt trạng thái thời gian thực"
    >
      <div className="hud-top-row">
        <span
          className={`hud-live-dot ${isRunning ? 'pulsing' : ''}`}
          style={{ backgroundColor: stateColor }}
        />
        <span className="hud-stage-badge" data-state={visualState}>
          {stageLabel}
        </span>
        <span className={`hud-mode-tag mode-${dataMode}`}>
          {dataMode === 'live' ? 'LIVE' : 'DEMO'}
        </span>
        {task?.department && (
          <span
            className="hud-mode-tag hud-department-badge"
            data-testid="hud-department-badge"
            data-department={normalizeDepartment(task.department)}
            title={task.department}
          >
            {task.department}
          </span>
        )}
        <span className="hud-timer" data-testid="hud-phase-timer">
          <Clock size={12} />
          <span>{formatDurationMmSs(elapsedSec)}</span>
        </span>
      </div>

      <div className="hud-bottom-row">
        <span className="hud-task-title" title={task?.title ?? 'Chờ tác vụ'}>
          {task?.title ?? 'Chưa có task hoạt động'}
        </span>
        <span className="hud-meta-sep" aria-hidden="true">
          •
        </span>
        <span className="hud-actor">{actorSummary}</span>
        {task && (
          <>
            <span className="hud-meta-sep" aria-hidden="true">
              •
            </span>
            <span className="hud-loop-tag">
              Vòng {task.loopCount}/{task.maxLoops}
            </span>
          </>
        )}
        {replayPhase !== 'idle' && (
          <span className="hud-replay-tag">REPLAY</span>
        )}
      </div>
    </section>
  );
}
