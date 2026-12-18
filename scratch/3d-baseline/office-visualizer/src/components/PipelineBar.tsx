import {
  AlertOctagon,
  Check,
  CheckCircle2,
  ClipboardCopy,
  FileText,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  StepForward,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DEMO_SCENARIOS } from '../demo/demoScenarios';
import { getGateCopyCommand } from '../scene/officeLayout';
import { deriveExtendedStaff } from '../scene/staffRoster';
import type {
  AgentRoleId,
  DataMode,
  DemoScenarioId,
  DocumentKey,
  TaskSnapshot,
  WorkflowStage,
} from '../types/office';

interface PipelineBarProps {
  task: TaskSnapshot | null;
  dataMode: DataMode;
  demoScenarioId: DemoScenarioId;
  onChangeDemoScenario: (id: DemoScenarioId) => void;
  demoStepIndex: number;
  demoTotalSteps: number;
  demoPlaying: boolean;
  onToggleDemoPlaying: () => void;
  onStepDemoNext: () => void;
  onResetDemo: () => void;
  onFocusStep: (role: AgentRoleId, docKey: DocumentKey) => void;
  onOpenMeetingChat: () => void;
}

const PIPELINE_STEPS: ReadonlyArray<{
  stage: WorkflowStage;
  label: string;
  role: AgentRoleId;
  docKey: DocumentKey;
}> = [
  { stage: 'BA', label: 'BA', role: 'ba', docKey: 'brd' },
  { stage: 'DEBATE', label: 'Họp', role: 'ba', docKey: 'debate_log' },
  { stage: 'WAIT_GATE_1', label: 'Gate 1', role: 'ceo', docKey: 'brd' },
  {
    stage: 'ARCHITECT',
    label: 'Architect',
    role: 'architect',
    docKey: 'tech_spec',
  },
  {
    stage: 'WAIT_GATE_2',
    label: 'Gate 2',
    role: 'ceo',
    docKey: 'tech_spec',
  },
  { stage: 'DEV', label: 'Dev', role: 'dev', docKey: 'dev_handoff' },
  {
    stage: 'REVIEW',
    label: 'Review',
    role: 'reviewer',
    docKey: 'review_report',
  },
  { stage: 'TEST', label: 'Test', role: 'tester', docKey: 'test_report' },
  { stage: 'DONE', label: 'Done', role: 'ceo', docKey: 'status' },
];

const STAGE_ORDER: Record<WorkflowStage, number> = {
  IDLE: -1,
  BA: 0,
  DEBATE: 1,
  WAIT_GATE_1: 2,
  ARCHITECT: 3,
  WAIT_GATE_2: 4,
  DEV: 5,
  REVIEW: 6,
  TEST: 7,
  DONE: 8,
  ESCALATED: 7,
};

export function PipelineBar({
  task,
  dataMode,
  demoScenarioId,
  onChangeDemoScenario,
  demoStepIndex,
  demoTotalSteps,
  demoPlaying,
  onToggleDemoPlaying,
  onStepDemoNext,
  onResetDemo,
  onFocusStep,
  onOpenMeetingChat,
}: PipelineBarProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentStage = task?.stage ?? 'IDLE';
  const currentIdx = STAGE_ORDER[currentStage] ?? -1;
  const gateCommand = getGateCopyCommand(currentStage);
  const roster = useMemo(() => deriveExtendedStaff(task), [task]);
  const isAudit = roster.isAudit;
  const hasCouncil = Boolean(
    task?.documents?.council_synthesis?.exists ||
      task?.debateMessages?.some(
        (m) =>
          m.speakerLabel &&
          /góc\s*[ab]|risk auditor|red-team|moderator|coo|chủ trì/i.test(
            m.speakerLabel
          )
      )
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyGate = async (): Promise<void> => {
    if (!gateCommand) return;
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    try {
      await navigator.clipboard.writeText(gateCommand);
      setCopyError(false);
      setCopied(true);
      copyTimerRef.current = setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setCopied(false);
      setCopyError(true);
      copyTimerRef.current = setTimeout(() => {
        setCopyError(false);
        copyTimerRef.current = null;
      }, 3000);
    }
  };

  return (
    <footer className="pipeline-bar">
      {task && (currentStage === 'WAIT_GATE_1' || currentStage === 'WAIT_GATE_2') && (
        <div className="alert-banner alert-gate" data-testid="gate-banner">
          <div className="alert-banner-info">
            <ShieldAlert size={16} />
            <span>
              <strong>
                Chờ Giám đốc duyệt{' '}
                {currentStage === 'WAIT_GATE_1' ? 'Gate 1 (BRD)' : 'Gate 2 (Tech Spec)'}
              </strong>
              {' — '}
              Hãy xem tài liệu rồi dán lệnh duyệt vào chat.
            </span>
          </div>
          <div className="alert-banner-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                onFocusStep(
                  'ceo',
                  currentStage === 'WAIT_GATE_1' ? 'brd' : 'tech_spec'
                )
              }
            >
              <FileText size={14} />
              <span>
                Xem {currentStage === 'WAIT_GATE_1' ? '01-brd.md' : '02-tech-spec.md'}
              </span>
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => void handleCopyGate()}
            >
              {copied ? <Check size={14} /> : <ClipboardCopy size={14} />}
              <span>
                {copied
                  ? 'Đã sao chép lệnh duyệt!'
                  : copyError
                    ? 'Không sao chép được — hãy gõ "duyệt"'
                    : 'Sao chép lệnh duyệt Gate'}
              </span>
            </button>
          </div>
        </div>
      )}

      {task && currentStage === 'ESCALATED' && (
        <div
          className="alert-banner alert-escalated"
          data-testid="escalated-banner"
        >
          <div className="alert-banner-info">
            <AlertOctagon size={16} />
            <span>
              <strong>NGẮT MẠCH VÒNG 3/3 (ESCALATED)</strong> — Đã chạm giới
              hạn tối đa {task.loopCount}/{task.maxLoops} vòng kiểm định, cần
              Giám đốc quyết định.
            </span>
          </div>
          <div className="alert-banner-actions">
            <button
              type="button"
              className="btn-danger"
              onClick={() => onFocusStep('ceo', 'escalation_report')}
            >
              <FileText size={14} />
              <span>Mở 05-escalation-report.md</span>
            </button>
          </div>
        </div>
      )}

      <div className="pipeline-main-row">
        <div
          className="pipeline-steps"
          role="navigation"
          aria-label="Tiến độ quy trình"
        >
          {PIPELINE_STEPS.map((step, idx) => {
            const isCurrent =
              currentStage !== 'ESCALATED' && currentStage === step.stage;
            const isFastTrackSkipped =
              task?.flow === 'Fast Track' &&
              (step.stage === 'BA' ||
                step.stage === 'DEBATE' ||
                step.stage === 'WAIT_GATE_1' ||
                step.stage === 'ARCHITECT' ||
                step.stage === 'WAIT_GATE_2' ||
                step.stage === 'REVIEW');
            const isAuditSkipped =
              isAudit &&
              (step.stage === 'WAIT_GATE_1' ||
                step.stage === 'WAIT_GATE_2' ||
                step.stage === 'DEV' ||
                step.stage === 'TEST');
            const isEscalatedDone =
              currentStage === 'ESCALATED' && step.stage === 'DONE';
            const isSkipped =
              !isCurrent &&
              currentStage !== 'IDLE' &&
              (isFastTrackSkipped || isAuditSkipped || isEscalatedDone) &&
              (currentStage === 'DONE' || currentIdx > idx || isEscalatedDone);
            const isDone =
              !isSkipped &&
              (currentStage === 'DONE'
                ? idx <= 8
                : currentIdx > idx && currentStage !== 'IDLE');
            return (
              <button
                key={step.stage}
                type="button"
                aria-label={isSkipped ? `${step.label} (Bỏ qua)` : step.label}
                aria-current={isCurrent ? 'step' : undefined}
                className={`pipeline-step ${isCurrent ? 'current' : ''} ${isDone ? 'completed' : ''} ${isSkipped ? 'skipped' : ''}`}
                onClick={() =>
                  step.stage === 'DEBATE'
                    ? onOpenMeetingChat()
                    : onFocusStep(step.role, step.docKey)
                }
              >
                {isDone && !isCurrent && <CheckCircle2 size={12} />}
                <span>{step.label}</span>
              </button>
            );
          })}

          {task && (
            <span
              className={`loop-counter-pill ${task.isReworkActive ? 'rework' : ''} ${task.stage === 'ESCALATED' ? 'escalated' : ''}`}
              data-testid="loop-counter"
            >
              Vòng: {task.loopCount}/{task.maxLoops}
            </span>
          )}
          {roster.isDoAll && (
            <span className="pipeline-mode-badge" title="Chế độ Đa Phương Án">
              A/B • {roster.devs.length || 3} Dev
            </span>
          )}
          {roster.isTestFirstActive && (
            <span className="pipeline-mode-badge" title="Tester chuẩn bị Test Plan trước khi Dev code">
              Test-First
            </span>
          )}
          {roster.isParallelReview && (
            <span className="pipeline-mode-badge" title="Review 3 góc song song">
              3 góc
            </span>
          )}
          {isAudit && (
            <span
              className="pipeline-mode-badge badge-audit"
              data-testid="pipeline-audit-badge"
              title="Luồng kiểm toán Read-Only (bỏ qua Dev/Test)"
            >
              Audit Read-Only
            </span>
          )}
          {hasCouncil && (
            <span
              className="pipeline-mode-badge badge-council"
              data-testid="pipeline-council-badge"
              title="Phiên họp Hội đồng Đa góc (#council)"
            >
              Hội đồng #council
            </span>
          )}
        </div>

        {dataMode === 'demo' && (
          <div className="demo-controls" data-testid="demo-controls">
            <select
              aria-label="Kịch bản mô phỏng"
              className="demo-select"
              value={demoScenarioId}
              onChange={(e) =>
                onChangeDemoScenario(e.target.value as DemoScenarioId)
              }
            >
              {Object.values(DEMO_SCENARIOS).map((scenario) => (
                <option key={scenario.id} value={scenario.id}>
                  {scenario.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="action-btn"
              onClick={onToggleDemoPlaying}
            >
              {demoPlaying ? <Pause size={14} /> : <Play size={14} />}
              <span>{demoPlaying ? 'Tạm dừng' : 'Phát'}</span>
            </button>
            <button
              type="button"
              className="action-btn"
              onClick={onStepDemoNext}
              disabled={demoStepIndex >= demoTotalSteps - 1}
            >
              <StepForward size={14} />
              <span>Bước kế ({demoStepIndex + 1}/{demoTotalSteps})</span>
            </button>
            <button type="button" className="action-btn" onClick={onResetDemo}>
              <RotateCcw size={14} />
              <span>Đặt lại</span>
            </button>
          </div>
        )}
      </div>
    </footer>
  );
}
