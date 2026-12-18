import type {
  ActivityEvent,
  AgentRoleId,
  DocumentKey,
  HandoffType,
  LoopLogEntry,
  TaskDocument,
  TaskSnapshot,
  WorkflowStage,
} from '../src/types/office';
import {
  cleanFieldValue,
  compareDescIso,
  extractFieldWithRegex,
  hasFailToken,
  splitLines,
  stripHtmlComments,
} from './markdownUtils';

const VALID_STAGES: ReadonlySet<WorkflowStage> = new Set([
  'BA', 'DEBATE', 'WAIT_GATE_1', 'ARCHITECT', 'WAIT_GATE_2',
  'DEV', 'REVIEW', 'TEST', 'DONE', 'ESCALATED', 'IDLE',
]);

export interface ParsedStatusResult {
  title: string;
  slug: string;
  flow: 'Full Flow' | 'Fast Track';
  department?: string;
  isAudit: boolean;
  stage: WorkflowStage;
  gate1Approved: boolean;
  gate1Note: string;
  gate2Approved: boolean;
  gate2Note: string;
  loopCount: number;
  maxLoops: 3;
  activeRole: AgentRoleId;
  handoffFrom?: AgentRoleId;
  handoffTo?: AgentRoleId;
  handoffType?: HandoffType;
  isReworkActive: boolean;
  loopLogs: LoopLogEntry[];
  parseWarnings: string[];
}

const TASK_FIELD_RE = /^\s*-\s*\*\*(?:Task):?\*\*\s*:?\s*(.+)$/im;
const ALT_TASK_FIELD_RE = /^\s*-\s*\*\*(?:Tiêu đề|Yêu cầu|Tên tác vụ|Tên task):?\*\*\s*:?\s*(.+)$/im;
const SLUG_FIELD_RE = /^\s*-\s*\*\*(?:Slug):?\*\*\s*:?\s*(.+)$/im;
const DEPARTMENT_FIELD_RE = /^\s*-\s*\*\*(?:Khối\s*\/\s*Đội\s*hình|Khối|Phòng\s*ban|Department):?\*\*\s*:?\s*(.+)$/im;
const FLOW_FIELD_RE = /^\s*-\s*\*\*(?:Luồng):?\*\*\s*:?\s*(.+)$/im;
const TASK_TYPE_FIELD_RE = /^\s*-\s*\*\*(?:Loại tác vụ|Loại luồng):?\*\*\s*:?\s*(.+)$/im;
const STAGE_FIELD_RE = /^\s*-\s*\*\*(?:Trạng thái hiện tại):?\*\*\s*:?\s*(.+)$/im;
const GATE1_FIELD_RE = /^\s*-\s*\*\*(?:Gate 1 \(BRD\)):?\*\*\s*:?\s*(.+)$/im;
const GATE2_FIELD_RE = /^\s*-\s*\*\*(?:Gate 2 \(Tech Spec\)):?\*\*\s*:?\s*(.+)$/im;
const LOOP_FIELD_RE = /^\s*-\s*\*\*(?:Vòng kiểm định):?\*\*\s*:?\s*(.+)$/im;
const HEADING_TASK_RE = /^\s*#\s*(?:Task\s*Status|Trạng\s*Thái\s*Task|Task)\s*[:—-]\s*(.+)$/im;
const PLACEHOLDER_ANGLE_RE = /^<[^>]*>$/;
const AUDIT_VALUE_RE = /(review|audit|kiểm toán)/i;
const LOOP_NUM_RE = /(-?\d+)\s*\/\s*3/;
const AUTO_CONSENSUS_RE = /tự chốt|ba\s*[↔⇄-]+\s*architect/i;
const AUTO_RUN_RE = /auto-run|fast track/i;

interface VisualState {
  activeRole: AgentRoleId;
  handoffFrom?: AgentRoleId;
  handoffTo?: AgentRoleId;
  handoffType?: HandoffType;
  isReworkActive: boolean;
}

const vis = (
  activeRole: AgentRoleId,
  handoffFrom?: AgentRoleId,
  handoffTo?: AgentRoleId,
  handoffType?: HandoffType,
  isReworkActive = false
): VisualState => ({
  activeRole,
  ...(handoffFrom ? { handoffFrom } : {}),
  ...(handoffTo ? { handoffTo } : {}),
  ...(handoffType ? { handoffType } : {}),
  isReworkActive,
});

const STATIC_STAGE_VISUALS: Partial<Record<WorkflowStage, VisualState>> = {
  BA: vis('ba', 'ceo', 'ba', 'forward'),
  DEBATE: vis('ba', 'ba', 'architect', 'forward'),
  WAIT_GATE_1: vis('ceo', 'ba', 'ceo', 'gate'),
  ARCHITECT: vis('architect', 'ba', 'architect', 'forward'),
  WAIT_GATE_2: vis('ceo', 'architect', 'ceo', 'gate'),
  IDLE: vis('ceo'),
};

function parseLoopTable(content: string): LoopLogEntry[] {
  const rows: LoopLogEntry[] = [];
  for (const line of splitLines(content)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cells = trimmed.split('|').slice(1, -1).map(cleanFieldValue);
    if (cells.length >= 4 && /^[123]\/3$/.test(cells[0])) {
      rows.push({
        loop: cells[0],
        reviewerResult: cells[1] || '-',
        testerResult: cells[2] || '-',
        note: cells[3] || '-',
      });
    }
  }
  return ['1/3', '2/3', '3/3'].map(
    (loop) => rows.find((r) => r.loop === loop) ?? { loop, reviewerResult: '-', testerResult: '-', note: '-' }
  );
}

function inferFailSource(log: LoopLogEntry | undefined, fallback: AgentRoleId): AgentRoleId {
  if (!log) return fallback;
  if (hasFailToken(log.testerResult)) return 'tester';
  if (hasFailToken(log.reviewerResult)) return 'reviewer';
  return fallback;
}

export function deriveWorkflowVisuals(
  stage: WorkflowStage,
  loopCount: number,
  loopLogs: LoopLogEntry[],
  options: { flow?: 'Full Flow' | 'Fast Track'; gate2Approved?: boolean; isAudit?: boolean } = {}
): VisualState {
  const staticVisual = STATIC_STAGE_VISUALS[stage];
  if (staticVisual) return { ...staticVisual };

  const flow = options.flow ?? 'Full Flow';
  const isAudit = Boolean(options.isAudit);

  if (stage === 'DEV') {
    const activeLog = loopCount > 0 ? loopLogs[Math.min(loopCount - 1, 2)] : undefined;
    const hasFail =
      loopCount >= 1 &&
      Boolean(activeLog && (hasFailToken(activeLog.reviewerResult) || hasFailToken(activeLog.testerResult)));
    if (hasFail) return vis('dev', inferFailSource(activeLog, 'reviewer'), 'dev', 'rework', true);
    return vis('dev', flow === 'Fast Track' ? 'ceo' : 'architect', 'dev', 'forward');
  }
  if (stage === 'REVIEW') return vis('reviewer', isAudit ? 'architect' : 'dev', 'reviewer', 'forward');
  if (stage === 'TEST') return vis('tester', flow === 'Fast Track' ? 'dev' : 'reviewer', 'tester', 'forward');
  if (stage === 'DONE') return vis('ceo', flow === 'Fast Track' ? 'tester' : isAudit ? 'reviewer' : 'tester', 'ceo', 'forward');
  if (stage === 'ESCALATED') return vis('ceo', inferFailSource(loopLogs[2], 'tester'), 'ceo', 'escalated', true);
  return vis('ceo');
}

/** Phân tích nội dung file status.md theo cấu trúc chuẩn của Công ty AI. */
export function parseStatusMarkdown(rawContent: string, fallbackSlug: string): ParsedStatusResult {
  const parseWarnings: string[] = [];
  const cleaned = stripHtmlComments(rawContent);

  const headingTaskMatch = cleaned.match(HEADING_TASK_RE);
  const resolvedTitle =
    extractFieldWithRegex(cleaned, TASK_FIELD_RE) ??
    extractFieldWithRegex(cleaned, ALT_TASK_FIELD_RE) ??
    (headingTaskMatch?.[1] ? cleanFieldValue(headingTaskMatch[1]) : null);
  const title = resolvedTitle || fallbackSlug;
  if (!resolvedTitle) parseWarnings.push('Thiếu trường Task trong status.md, dùng slug thay thế.');

  const slug = extractFieldWithRegex(cleaned, SLUG_FIELD_RE) ?? fallbackSlug;
  const rawDepartment = extractFieldWithRegex(cleaned, DEPARTMENT_FIELD_RE);
  const department = rawDepartment && !PLACEHOLDER_ANGLE_RE.test(rawDepartment) ? rawDepartment : undefined;

  const rawFlow = extractFieldWithRegex(cleaned, FLOW_FIELD_RE);
  const rawTaskType = extractFieldWithRegex(cleaned, TASK_TYPE_FIELD_RE);
  const combinedFlow = rawFlow ?? rawTaskType;
  const flow: 'Full Flow' | 'Fast Track' =
    combinedFlow && combinedFlow.toLowerCase().includes('fast') ? 'Fast Track' : 'Full Flow';
  const isAudit = Boolean((rawFlow && AUDIT_VALUE_RE.test(rawFlow)) || (rawTaskType && AUDIT_VALUE_RE.test(rawTaskType)));

  const rawStage = extractFieldWithRegex(cleaned, STAGE_FIELD_RE);
  let stage: WorkflowStage = 'IDLE';
  if (rawStage) {
    const firstToken = rawStage.trim().split(/[\s(]/)[0]?.replace(/^`+|`+$/g, '').trim();
    const token = (firstToken || rawStage.trim()).toUpperCase();
    if (VALID_STAGES.has(token as WorkflowStage)) stage = token as WorkflowStage;
    else parseWarnings.push(`Trạng thái "${rawStage}" không hợp lệ, tạm đặt IDLE.`);
  } else {
    parseWarnings.push('Thiếu trường Trạng thái hiện tại, tạm đặt IDLE.');
  }

  const gate1Note = extractFieldWithRegex(cleaned, GATE1_FIELD_RE) ?? '';
  const gate2Note = extractFieldWithRegex(cleaned, GATE2_FIELD_RE) ?? '';
  const gate1Approved = gate1Note.toLowerCase().includes('đã duyệt');
  const gate2Approved = gate2Note.toLowerCase().includes('đã duyệt');

  const rawLoop = extractFieldWithRegex(cleaned, LOOP_FIELD_RE);
  let loopCount = 0;
  if (rawLoop) {
    const loopMatch = rawLoop.match(LOOP_NUM_RE);
    if (loopMatch) {
      const parsedNum = Number.parseInt(loopMatch[1], 10);
      if (parsedNum < 0 || parsedNum > 3) {
        parseWarnings.push(`Số vòng kiểm định (${parsedNum}/3) vượt ngưỡng 0..3, đã tự động giới hạn.`);
      }
      loopCount = Math.max(0, Math.min(3, parsedNum));
    } else {
      parseWarnings.push('Định dạng Vòng kiểm định không chuẩn, tạm đặt 0/3.');
    }
  } else {
    parseWarnings.push('Thiếu trường Vòng kiểm định, tạm đặt 0/3.');
  }

  const loopLogs = parseLoopTable(cleaned);
  const visuals = deriveWorkflowVisuals(stage, loopCount, loopLogs, { flow, gate2Approved, isAudit });

  return {
    title,
    slug,
    flow,
    ...(department ? { department } : {}),
    isAudit,
    stage,
    gate1Approved,
    gate1Note,
    gate2Approved,
    gate2Note,
    loopCount,
    maxLoops: 3,
    ...visuals,
    loopLogs,
    parseWarnings,
  };
}

const DOC_ACTIVITY_META: Array<[DocumentKey, AgentRoleId, string]> = [
  ['master_brief', 'ba', 'Đã xuất bản 00-master-brief.md'],
  ['brd', 'ba', 'BA đã xuất bản 01-brd.md'],
  ['council_synthesis', 'architect', 'Hội đồng đã xuất bản 01c-council-synthesis.md'],
  ['tech_spec', 'architect', 'Architect đã xuất bản 02-tech-spec.md'],
  ['dev_handoff', 'dev', 'Dev đã cập nhật bàn giao 02b-dev-handoff.md'],
  ['review_report', 'reviewer', 'Code Reviewer đã xuất 03-review-report.md'],
  ['test_report', 'tester', 'Tester đã xuất 04-test-report.md'],
  ['escalation_report', 'ceo', 'Ngắt mạch vòng 3/3 — Đã tạo 05-escalation-report.md'],
];

export function buildActivityEvents(
  parsed: ParsedStatusResult,
  documents: TaskSnapshot['documents'] | Partial<Record<DocumentKey, TaskDocument>>,
  fallbackTimestamp: string
): ActivityEvent[] {
  const events: ActivityEvent[] = [];

  for (const [key, role, summary] of DOC_ACTIVITY_META) {
    const doc = documents[key];
    if (doc?.exists) {
      events.push({
        id: `doc-${key}`,
        timestamp: doc.updatedAt ?? fallbackTimestamp,
        role,
        summary,
        level: key === 'escalation_report' ? 'error' : 'info',
      });
    }
  }

  if (parsed.gate1Approved) {
    const isAuto = AUTO_CONSENSUS_RE.test(parsed.gate1Note);
    events.push({
      id: 'gate-1-approved',
      timestamp: documents.brd?.updatedAt ?? documents.debate_log?.updatedAt ?? fallbackTimestamp,
      role: isAuto ? 'architect' : 'ceo',
      summary: isAuto ? 'BA ↔ Architect đã tự chốt đồng thuận Gate 1 (BRD)' : 'Giám đốc đã duyệt Gate 1 (BRD)',
      level: 'success',
    });
  }

  if (parsed.gate2Approved) {
    const isAuto = AUTO_RUN_RE.test(parsed.gate2Note);
    events.push({
      id: 'gate-2-approved',
      timestamp: documents.tech_spec?.updatedAt ?? fallbackTimestamp,
      role: isAuto ? 'architect' : 'ceo',
      summary: isAuto ? 'Cổng An Toàn tự duyệt Auto-Run Gate 2 (Tech Spec)' : 'Giám đốc đã duyệt Gate 2 (Tech Spec)',
      level: 'success',
    });
  }

  const reviewTs = documents.review_report?.updatedAt ?? fallbackTimestamp;
  const testTs = documents.test_report?.updatedAt ?? fallbackTimestamp;

  for (const entry of parsed.loopLogs) {
    if (entry.reviewerResult !== '-') {
      events.push({
        id: `loop-${entry.loop}-review`,
        timestamp: reviewTs,
        role: 'reviewer',
        summary: `Vòng ${entry.loop} — Code Reviewer: ${entry.reviewerResult}`,
        level: hasFailToken(entry.reviewerResult) ? 'warning' : 'success',
      });
    }
    if (entry.testerResult !== '-') {
      events.push({
        id: `loop-${entry.loop}-test`,
        timestamp: testTs,
        role: 'tester',
        summary: `Vòng ${entry.loop} — Tester: ${entry.testerResult}`,
        level: hasFailToken(entry.testerResult) ? 'warning' : 'success',
      });
    }
  }

  const doneSummary =
    parsed.flow === 'Fast Track'
      ? 'Hoàn tất Fast Track (Tester đã kiểm thử nghiệm thu)'
      : parsed.isAudit
        ? 'Hoàn tất Review / Audit tổng hợp'
        : `Hoàn tất nghiệm thu (PASS tại Vòng ${parsed.loopCount}/3)`;

  const stageLabel: Record<WorkflowStage, string> = {
    BA: 'BA đang phân tích yêu cầu nghiệp vụ',
    DEBATE: 'Đội ngũ đang họp phản biện tại Phòng Họp',
    WAIT_GATE_1: 'Đang dừng tại Gate 1 chờ Giám đốc duyệt BRD',
    ARCHITECT: 'Architect đang khảo sát và thiết kế kỹ thuật',
    WAIT_GATE_2: 'Đang dừng tại Gate 2 chờ Giám đốc duyệt Tech Spec',
    DEV: parsed.isReworkActive
      ? `Dev đang sửa lỗi theo phản hồi (Vòng ${parsed.loopCount}/3)`
      : 'Dev đang triển khai mã nguồn theo Tech Spec',
    REVIEW: `Code Reviewer đang kiểm duyệt (Vòng ${parsed.loopCount}/3)`,
    TEST: `Tester đang kiểm thử Acceptance Criteria (Vòng ${parsed.loopCount}/3)`,
    DONE: doneSummary,
    ESCALATED: 'NGẮT MẠCH VÒNG 3/3 — Chờ Giám đốc quyết định',
    IDLE: 'Văn phòng đang ở trạng thái chờ',
  };

  events.push({
    id: `stage-${parsed.stage}`,
    timestamp: fallbackTimestamp,
    role: parsed.activeRole,
    summary: stageLabel[parsed.stage],
    level:
      parsed.stage === 'ESCALATED'
        ? 'error'
        : parsed.stage === 'DONE'
          ? 'success'
          : parsed.stage === 'WAIT_GATE_1' || parsed.stage === 'WAIT_GATE_2' || parsed.isReworkActive
            ? 'warning'
            : 'info',
  });

  return events.sort((a, b) => compareDescIso(a.timestamp, b.timestamp));
}
