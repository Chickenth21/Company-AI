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

const VALID_STAGES: ReadonlySet<WorkflowStage> = new Set<WorkflowStage>([
  'BA',
  'DEBATE',
  'WAIT_GATE_1',
  'ARCHITECT',
  'WAIT_GATE_2',
  'DEV',
  'REVIEW',
  'TEST',
  'DONE',
  'ESCALATED',
  'IDLE',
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
const ALT_TASK_FIELD_RE =
  /^\s*-\s*\*\*(?:Tiêu đề|Yêu cầu|Tên tác vụ|Tên task):?\*\*\s*:?\s*(.+)$/im;
const SLUG_FIELD_RE = /^\s*-\s*\*\*(?:Slug):?\*\*\s*:?\s*(.+)$/im;
const DEPARTMENT_FIELD_RE =
  /^\s*-\s*\*\*(?:Khối\s*\/\s*Đội\s*hình|Khối|Phòng\s*ban|Department):?\*\*\s*:?\s*(.+)$/im;
const FLOW_FIELD_RE = /^\s*-\s*\*\*(?:Luồng):?\*\*\s*:?\s*(.+)$/im;
const TASK_TYPE_FIELD_RE =
  /^\s*-\s*\*\*(?:Loại tác vụ|Loại luồng):?\*\*\s*:?\s*(.+)$/im;
const STAGE_FIELD_RE =
  /^\s*-\s*\*\*(?:Trạng thái hiện tại):?\*\*\s*:?\s*(.+)$/im;
const GATE1_FIELD_RE =
  /^\s*-\s*\*\*(?:Gate 1 \(BRD\)):?\*\*\s*:?\s*(.+)$/im;
const GATE2_FIELD_RE =
  /^\s*-\s*\*\*(?:Gate 2 \(Tech Spec\)):?\*\*\s*:?\s*(.+)$/im;
const LOOP_FIELD_RE = /^\s*-\s*\*\*(?:Vòng kiểm định):?\*\*\s*:?\s*(.+)$/im;
const HEADING_TASK_RE =
  /^\s*#\s*(?:Task\s*Status|Trạng\s*Thái\s*Task|Task)\s*[:—-]\s*(.+)$/im;
const PLACEHOLDER_ANGLE_RE = /^<[^>]*>$/;
const AUDIT_VALUE_RE = /(review|audit|kiểm toán)/i;
const LOOP_NUM_RE = /(-?\d+)\s*\/\s*3/;
const AUTO_CONSENSUS_RE = /tự chốt|ba\s*[↔⇄-]+\s*architect/i;
const AUTO_RUN_RE = /auto-run|fast track/i;

function stripHtmlComments(raw: string): string {
  return raw.replace(/<!--[\s\S]*?-->/g, '');
}

function cleanFieldValue(raw: string): string {
  return raw.trim().replace(/^`+|`+$/g, '').trim();
}

function extractFieldWithRegex(content: string, regex: RegExp): string | null {
  const match = content.match(regex);
  if (!match || !match[1]) {
    return null;
  }
  const value = cleanFieldValue(match[1]);
  return value.length > 0 ? value : null;
}

function extractStageToken(rawStage: string): string {
  const firstToken = rawStage
    .trim()
    .split(/[\s(]/)[0]
    ?.replace(/^`+|`+$/g, '')
    .trim();
  return (firstToken || rawStage.trim()).toUpperCase();
}

function parseLoopTable(content: string): LoopLogEntry[] {
  const rows: LoopLogEntry[] = [];
  const lines = content.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cells = trimmed
      .split('|')
      .slice(1, -1)
      .map((cell) => cleanFieldValue(cell));

    if (cells.length < 4) continue;
    const loopCell = cells[0];
    if (/^[123]\/3$/.test(loopCell)) {
      rows.push({
        loop: loopCell,
        reviewerResult: cells[1] || '-',
        testerResult: cells[2] || '-',
        note: cells[3] || '-',
      });
    }
  }

  return ['1/3', '2/3', '3/3'].map((loopLabel) => {
    const existing = rows.find((r) => r.loop === loopLabel);
    return (
      existing ?? {
        loop: loopLabel,
        reviewerResult: '-',
        testerResult: '-',
        note: '-',
      }
    );
  });
}

function inferReworkSource(
  loopCount: number,
  loopLogs: LoopLogEntry[]
): AgentRoleId {
  if (loopCount <= 0) {
    return 'ceo';
  }
  const activeLog = loopLogs[Math.min(loopCount - 1, 2)];
  if (activeLog) {
    if (activeLog.testerResult.toUpperCase().includes('FAIL')) {
      return 'tester';
    }
    if (activeLog.reviewerResult.toUpperCase().includes('FAIL')) {
      return 'reviewer';
    }
  }
  return 'reviewer';
}

function inferEscalationSource(loopLogs: LoopLogEntry[]): AgentRoleId {
  const thirdLoop = loopLogs[2];
  if (thirdLoop) {
    if (thirdLoop.testerResult.toUpperCase().includes('FAIL')) {
      return 'tester';
    }
    if (thirdLoop.reviewerResult.toUpperCase().includes('FAIL')) {
      return 'reviewer';
    }
  }
  return 'tester';
}

export function deriveWorkflowVisuals(
  stage: WorkflowStage,
  loopCount: number,
  loopLogs: LoopLogEntry[],
  options: {
    flow?: 'Full Flow' | 'Fast Track';
    gate2Approved?: boolean;
    isAudit?: boolean;
  } = {}
): {
  activeRole: AgentRoleId;
  handoffFrom?: AgentRoleId;
  handoffTo?: AgentRoleId;
  handoffType?: HandoffType;
  isReworkActive: boolean;
} {
  const flow = options.flow ?? 'Full Flow';
  const isAudit = Boolean(options.isAudit);

  switch (stage) {
    case 'BA':
      return {
        activeRole: 'ba',
        handoffFrom: 'ceo',
        handoffTo: 'ba',
        handoffType: 'forward',
        isReworkActive: false,
      };
    case 'DEBATE':
      return {
        activeRole: 'ba',
        handoffFrom: 'ba',
        handoffTo: 'architect',
        handoffType: 'forward',
        isReworkActive: false,
      };
    case 'WAIT_GATE_1':
      return {
        activeRole: 'ceo',
        handoffFrom: 'ba',
        handoffTo: 'ceo',
        handoffType: 'gate',
        isReworkActive: false,
      };
    case 'ARCHITECT':
      return {
        activeRole: 'architect',
        handoffFrom: 'ba',
        handoffTo: 'architect',
        handoffType: 'forward',
        isReworkActive: false,
      };
    case 'WAIT_GATE_2':
      return {
        activeRole: 'ceo',
        handoffFrom: 'architect',
        handoffTo: 'ceo',
        handoffType: 'gate',
        isReworkActive: false,
      };
    case 'DEV': {
      const currentLog =
        loopCount > 0 ? loopLogs[Math.min(loopCount - 1, 2)] : undefined;
      const hasFailInLogs =
        loopCount >= 1 &&
        Boolean(
          currentLog &&
            (currentLog.reviewerResult.toUpperCase().includes('FAIL') ||
              currentLog.testerResult.toUpperCase().includes('FAIL'))
        );

      if (hasFailInLogs) {
        return {
          activeRole: 'dev',
          handoffFrom: inferReworkSource(loopCount, loopLogs),
          handoffTo: 'dev',
          handoffType: 'rework',
          isReworkActive: true,
        };
      }
      return {
        activeRole: 'dev',
        handoffFrom: flow === 'Fast Track' ? 'ceo' : 'architect',
        handoffTo: 'dev',
        handoffType: 'forward',
        isReworkActive: false,
      };
    }
    case 'REVIEW':
      return {
        activeRole: 'reviewer',
        handoffFrom: isAudit ? 'architect' : 'dev',
        handoffTo: 'reviewer',
        handoffType: 'forward',
        isReworkActive: false,
      };
    case 'TEST':
      return {
        activeRole: 'tester',
        handoffFrom: flow === 'Fast Track' ? 'dev' : 'reviewer',
        handoffTo: 'tester',
        handoffType: 'forward',
        isReworkActive: false,
      };
    case 'DONE':
      return {
        activeRole: 'ceo',
        handoffFrom:
          flow === 'Fast Track'
            ? 'tester'
            : isAudit
              ? 'reviewer'
              : 'tester',
        handoffTo: 'ceo',
        handoffType: 'forward',
        isReworkActive: false,
      };
    case 'ESCALATED':
      return {
        activeRole: 'ceo',
        handoffFrom: inferEscalationSource(loopLogs),
        handoffTo: 'ceo',
        handoffType: 'escalated',
        isReworkActive: true,
      };
    case 'IDLE':
    default:
      return {
        activeRole: 'ceo',
        isReworkActive: false,
      };
  }
}

/**
 * Phân tích nội dung file status.md theo cấu trúc chuẩn của Công ty AI.
 * Luôn trả về dữ liệu an toàn kèm parseWarnings nếu thiếu trường hoặc sai định dạng.
 */
export function parseStatusMarkdown(
  rawContent: string,
  fallbackSlug: string
): ParsedStatusResult {
  const parseWarnings: string[] = [];
  const cleaned = stripHtmlComments(rawContent);

  const directTaskField = extractFieldWithRegex(cleaned, TASK_FIELD_RE);
  const altTaskField = extractFieldWithRegex(cleaned, ALT_TASK_FIELD_RE);
  const headingTaskMatch = cleaned.match(HEADING_TASK_RE);
  const headingTask = headingTaskMatch?.[1]
    ? cleanFieldValue(headingTaskMatch[1])
    : null;

  const resolvedTitle = directTaskField ?? altTaskField ?? headingTask;
  const title =
    resolvedTitle && resolvedTitle.length > 0 ? resolvedTitle : fallbackSlug;
  if (!resolvedTitle) {
    parseWarnings.push('Thiếu trường Task trong status.md, dùng slug thay thế.');
  }

  const slug = extractFieldWithRegex(cleaned, SLUG_FIELD_RE) ?? fallbackSlug;
  const rawDepartment = extractFieldWithRegex(cleaned, DEPARTMENT_FIELD_RE);
  const department =
    rawDepartment && !PLACEHOLDER_ANGLE_RE.test(rawDepartment)
      ? rawDepartment
      : undefined;
  const rawFlow = extractFieldWithRegex(cleaned, FLOW_FIELD_RE);
  const rawTaskType = extractFieldWithRegex(cleaned, TASK_TYPE_FIELD_RE);
  const combinedFlow = rawFlow ?? rawTaskType;
  const flow: 'Full Flow' | 'Fast Track' =
    combinedFlow && combinedFlow.toLowerCase().includes('fast')
      ? 'Fast Track'
      : 'Full Flow';
  const isAudit = Boolean(
    (rawFlow && AUDIT_VALUE_RE.test(rawFlow)) ||
      (rawTaskType && AUDIT_VALUE_RE.test(rawTaskType))
  );

  const rawStage = extractFieldWithRegex(cleaned, STAGE_FIELD_RE);
  let stage: WorkflowStage = 'IDLE';
  if (rawStage) {
    const token = extractStageToken(rawStage);
    if (VALID_STAGES.has(token as WorkflowStage)) {
      stage = token as WorkflowStage;
    } else {
      parseWarnings.push(
        `Trạng thái "${rawStage}" không hợp lệ, tạm đặt IDLE.`
      );
    }
  } else {
    parseWarnings.push('Thiếu trường Trạng thái hiện tại, tạm đặt IDLE.');
  }

  const rawGate1 = extractFieldWithRegex(cleaned, GATE1_FIELD_RE) ?? '';
  const rawGate2 = extractFieldWithRegex(cleaned, GATE2_FIELD_RE) ?? '';
  const gate1Approved = rawGate1.toLowerCase().includes('đã duyệt');
  const gate2Approved = rawGate2.toLowerCase().includes('đã duyệt');

  const rawLoop = extractFieldWithRegex(cleaned, LOOP_FIELD_RE);
  let loopCount = 0;
  if (rawLoop) {
    const loopMatch = rawLoop.match(LOOP_NUM_RE);
    if (loopMatch) {
      const parsedNum = Number.parseInt(loopMatch[1], 10);
      if (parsedNum < 0 || parsedNum > 3) {
        parseWarnings.push(
          `Số vòng kiểm định (${parsedNum}/3) vượt ngưỡng 0..3, đã tự động giới hạn.`
        );
      }
      loopCount = Math.max(0, Math.min(3, parsedNum));
    } else {
      parseWarnings.push('Định dạng Vòng kiểm định không chuẩn, tạm đặt 0/3.');
    }
  } else {
    parseWarnings.push('Thiếu trường Vòng kiểm định, tạm đặt 0/3.');
  }

  const loopLogs = parseLoopTable(cleaned);
  const visuals = deriveWorkflowVisuals(stage, loopCount, loopLogs, {
    flow,
    gate2Approved,
    isAudit,
  });

  return {
    title,
    slug,
    flow,
    ...(department ? { department } : {}),
    isAudit,
    stage,
    gate1Approved,
    gate1Note: rawGate1,
    gate2Approved,
    gate2Note: rawGate2,
    loopCount,
    maxLoops: 3,
    ...visuals,
    loopLogs,
    parseWarnings,
  };
}

const DOC_ACTIVITY_META: Array<{
  key: DocumentKey;
  role: AgentRoleId;
  summary: string;
}> = [
  { key: 'master_brief', role: 'ba', summary: 'Đã xuất bản 00-master-brief.md' },
  { key: 'brd', role: 'ba', summary: 'BA đã xuất bản 01-brd.md' },
  {
    key: 'council_synthesis',
    role: 'architect',
    summary: 'Hội đồng đã xuất bản 01c-council-synthesis.md',
  },
  {
    key: 'tech_spec',
    role: 'architect',
    summary: 'Architect đã xuất bản 02-tech-spec.md',
  },
  {
    key: 'dev_handoff',
    role: 'dev',
    summary: 'Dev đã cập nhật bàn giao 02b-dev-handoff.md',
  },
  {
    key: 'review_report',
    role: 'reviewer',
    summary: 'Code Reviewer đã xuất 03-review-report.md',
  },
  {
    key: 'test_report',
    role: 'tester',
    summary: 'Tester đã xuất 04-test-report.md',
  },
  {
    key: 'escalation_report',
    role: 'ceo',
    summary: 'Ngắt mạch vòng 3/3 — Đã tạo 05-escalation-report.md',
  },
];

export function buildActivityEvents(
  parsed: ParsedStatusResult,
  documents: TaskSnapshot['documents'] | Partial<Record<DocumentKey, TaskDocument>>,
  fallbackTimestamp: string
): ActivityEvent[] {
  const events: ActivityEvent[] = [];

  for (const item of DOC_ACTIVITY_META) {
    const doc = documents[item.key];
    if (doc && doc.exists) {
      events.push({
        id: `doc-${item.key}`,
        timestamp: doc.updatedAt ?? fallbackTimestamp,
        role: item.role,
        summary: item.summary,
        level: item.key === 'escalation_report' ? 'error' : 'info',
      });
    }
  }

  if (parsed.gate1Approved) {
    const isAutoConsensus = AUTO_CONSENSUS_RE.test(parsed.gate1Note);
    const gate1Ts =
      documents.brd?.updatedAt ??
      documents.debate_log?.updatedAt ??
      fallbackTimestamp;
    events.push({
      id: 'gate-1-approved',
      timestamp: gate1Ts,
      role: isAutoConsensus ? 'architect' : 'ceo',
      summary: isAutoConsensus
        ? 'BA ↔ Architect đã tự chốt đồng thuận Gate 1 (BRD)'
        : 'Giám đốc đã duyệt Gate 1 (BRD)',
      level: 'success',
    });
  }

  if (parsed.gate2Approved) {
    const isAutoRun = AUTO_RUN_RE.test(parsed.gate2Note);
    const gate2Ts = documents.tech_spec?.updatedAt ?? fallbackTimestamp;
    events.push({
      id: 'gate-2-approved',
      timestamp: gate2Ts,
      role: isAutoRun ? 'architect' : 'ceo',
      summary: isAutoRun
        ? 'Cổng An Toàn tự duyệt Auto-Run Gate 2 (Tech Spec)'
        : 'Giám đốc đã duyệt Gate 2 (Tech Spec)',
      level: 'success',
    });
  }

  const reviewTs = documents.review_report?.updatedAt ?? fallbackTimestamp;
  const testTs = documents.test_report?.updatedAt ?? fallbackTimestamp;

  for (const entry of parsed.loopLogs) {
    if (entry.reviewerResult !== '-') {
      const isFail = entry.reviewerResult.toUpperCase().includes('FAIL');
      events.push({
        id: `loop-${entry.loop}-review`,
        timestamp: reviewTs,
        role: 'reviewer',
        summary: `Vòng ${entry.loop} — Code Reviewer: ${entry.reviewerResult}`,
        level: isFail ? 'warning' : 'success',
      });
    }
    if (entry.testerResult !== '-') {
      const isFail = entry.testerResult.toUpperCase().includes('FAIL');
      events.push({
        id: `loop-${entry.loop}-test`,
        timestamp: testTs,
        role: 'tester',
        summary: `Vòng ${entry.loop} — Tester: ${entry.testerResult}`,
        level: isFail ? 'warning' : 'success',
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
          : parsed.stage === 'WAIT_GATE_1' ||
              parsed.stage === 'WAIT_GATE_2' ||
              parsed.isReworkActive
            ? 'warning'
            : 'info',
  });

  return events.sort((a, b) =>
    b.timestamp > a.timestamp ? 1 : b.timestamp < a.timestamp ? -1 : 0
  );
}
