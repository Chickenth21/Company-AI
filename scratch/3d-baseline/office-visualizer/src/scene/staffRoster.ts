import type {
  AgentRoleId,
  AgentVisualState,
  TaskSnapshot,
} from '../types/office';
import { getRoleVisualState } from './officeLayout';

export interface ExtendedStaffMember {
  id: string;
  baseRole: AgentRoleId;
  label: string;
  shortTag: string;
  state: AgentVisualState;
}

export interface TaskStaffRoster {
  isDoAll: boolean;
  isAudit: boolean;
  isParallelReview: boolean;
  isTestFirstActive: boolean;
  hasTestPlan: boolean;
  architects: ExtendedStaffMember[];
  devs: ExtendedStaffMember[];
  reviewers: ExtendedStaffMember[];
  membersByBaseRole: Partial<Record<AgentRoleId, ExtendedStaffMember[]>>;
  allExtendedMembers: ExtendedStaffMember[];
}

const FLOW_FIELD_RE = /^\s*-\s*\*\*Luồng:?\*\*\s*:?\s*(.+)$/im;
const TASK_TYPE_FIELD_RE =
  /^\s*-\s*\*\*(?:Loại tác vụ|Loại luồng):?\*\*\s*:?\s*(.+)$/im;
const COMBINED_FLOW_RE =
  /^\s*-\s*\*\*(?:Luồng|Loại tác vụ|Loại luồng):?\*\*\s*:?\s*(.+)$/im;
const AUDIT_VALUE_RE = /(review|audit|kiểm toán)/i;
const TEST_PLAN_HEADING_RE = /^\s*#{1,6}\s*0\.\s*Test\s*Plan\b/im;
const ALLOWED_FILES_HEADING_RE = /^\s*#{1,6}\s*Allowed\s+Files\b/i;
const ANY_HEADING_RE = /^\s*#{1,6}\s+/;
const FILE_BULLET_RE = /^\s*(?:[-*+]|\d+\.)\s+\S/;
const DOALL_FLOW_RE = /(?:đa\s*phương\s*án|#?doall|#?taskall)/i;
const ARCHITECT_AB_RE = /\barchitect\s+[ab]\b/i;
const ARCHITECT_LABEL_RE = /^Architect\s+[AB]$/i;
const PARALLEL_REVIEW_RE =
  /chế\s*độ[\s:*`]*3\s*góc|3\s*góc\s*song\s*song|góc\s*[①②③123]|reviewer\s*[①②③123]/i;
const REVIEWER_LABEL_RE = /^Reviewer\s*[①②③123]$/i;
const DEV_SLOT_RE = /\bdev(?:eloper)?\s*[123①②③](?!\w)/i;
const DEV_LABEL_RE = /^Dev\s*[123]$/i;
const DEV3_SLOT_RE = /\bdev(?:eloper)?\s*[3③](?!\w)/i;

function stripHtmlComments(raw: string): string {
  return raw.replace(/<!--[\s\S]*?-->/g, '');
}

/**
 * Kiểm tra task có thuộc luồng Review / Audit hay không, kể cả khi chưa tạo 03-review-report.md.
 */
export function isAuditTask(task: TaskSnapshot | null): boolean {
  if (!task) return false;
  const statusContent = stripHtmlComments(task.documents?.status?.content ?? '');
  const flowMatch = statusContent.match(FLOW_FIELD_RE);
  if (flowMatch?.[1] && AUDIT_VALUE_RE.test(flowMatch[1])) {
    return true;
  }
  const typeMatch = statusContent.match(TASK_TYPE_FIELD_RE);
  if (typeMatch?.[1] && AUDIT_VALUE_RE.test(typeMatch[1])) {
    return true;
  }
  return Boolean(
    task.documents?.review_report?.exists &&
      !task.documents?.dev_handoff?.exists &&
      !task.documents?.test_report?.exists
  );
}

/**
 * Đếm số dòng file liệt kê dưới heading `### Allowed Files` tới heading kế tiếp.
 */
export function countAllowedFilesInSpec(specContent: string): number {
  if (!specContent) return 0;
  const lines = specContent.split(/\r?\n/);
  let inAllowedSection = false;
  let count = 0;

  for (const line of lines) {
    if (!inAllowedSection) {
      if (ALLOWED_FILES_HEADING_RE.test(line)) {
        inAllowedSection = true;
      }
      continue;
    }

    if (ANY_HEADING_RE.test(line)) {
      break;
    }

    if (FILE_BULLET_RE.test(line)) {
      count += 1;
    }
  }

  return count;
}

/**
 * Suy diễn danh sách nhân sự mở rộng (#doall, Review 3 góc, Tester Test-First)
 * thuần khiết từ TaskSnapshot.documents và debateMessages, bảo toàn task cũ.
 */
export function deriveExtendedStaff(
  task: TaskSnapshot | null,
  meetingRoles: ReadonlyArray<AgentRoleId> = [],
  overrideMeetingRoles = false
): TaskStaffRoster {
  if (!task) {
    return {
      isDoAll: false,
      isAudit: false,
      isParallelReview: false,
      isTestFirstActive: false,
      hasTestPlan: false,
      architects: [],
      devs: [],
      reviewers: [],
      membersByBaseRole: {},
      allExtendedMembers: [],
    };
  }

  const statusContent = stripHtmlComments(task.documents?.status?.content ?? '');
  const debateContent = stripHtmlComments(task.documents?.debate_log?.content ?? '');
  const specContent = stripHtmlComments(task.documents?.tech_spec?.content ?? '');
  const reviewContent = stripHtmlComments(task.documents?.review_report?.content ?? '');
  const testContent = stripHtmlComments(task.documents?.test_report?.content ?? '');

  const flowValue = statusContent.match(COMBINED_FLOW_RE)?.[1] ?? '';
  const isAudit = isAuditTask(task);

  const hasTestPlan = TEST_PLAN_HEADING_RE.test(testContent);
  const isTestFirstActive = task.stage === 'ARCHITECT' && hasTestPlan;

  const isDoAll =
    DOALL_FLOW_RE.test(flowValue) ||
    ARCHITECT_AB_RE.test(debateContent) ||
    ARCHITECT_AB_RE.test(specContent) ||
    Boolean(
      task.debateMessages?.some(
        (m) =>
          m.role === 'architect' &&
          Boolean(m.speakerLabel && ARCHITECT_LABEL_RE.test(m.speakerLabel))
      )
    );

  const isParallelReview =
    PARALLEL_REVIEW_RE.test(reviewContent) ||
    Boolean(
      task.debateMessages?.some(
        (m) =>
          m.role === 'reviewer' &&
          Boolean(m.speakerLabel && REVIEWER_LABEL_RE.test(m.speakerLabel))
      )
    ) ||
    (!isAudit &&
      task.flow === 'Full Flow' &&
      (task.stage === 'REVIEW' || isDoAll) &&
      countAllowedFilesInSpec(specContent) >= 4);

  const baseArchState = getRoleVisualState(
    task,
    'architect',
    meetingRoles,
    overrideMeetingRoles
  );
  const archState: AgentVisualState = overrideMeetingRoles
    ? meetingRoles.includes('architect')
      ? 'meeting'
      : 'idle'
    : task.stage === 'ARCHITECT'
      ? 'working'
      : task.stage === 'DEBATE' && !meetingRoles.includes('architect')
        ? 'idle'
        : baseArchState;

  const architects: ExtendedStaffMember[] = isDoAll
    ? [
        {
          id: 'architect-a',
          baseRole: 'architect',
          label: 'Architect A',
          shortTag: 'A',
          state: archState,
        },
        {
          id: 'architect-b',
          baseRole: 'architect',
          label: 'Architect B',
          shortTag: 'B',
          state: archState,
        },
      ]
    : [];

  const hasExplicitDevs =
    DEV_SLOT_RE.test(specContent) ||
    DEV_SLOT_RE.test(debateContent) ||
    Boolean(
      task.debateMessages?.some(
        (m) =>
          m.role === 'dev' &&
          Boolean(m.speakerLabel && DEV_LABEL_RE.test(m.speakerLabel))
      )
    );
  const devState = getRoleVisualState(
    task,
    'dev',
    meetingRoles,
    overrideMeetingRoles
  );

  let devs: ExtendedStaffMember[] = [];
  if (isDoAll || hasExplicitDevs) {
    const hasDev3 =
      isDoAll ||
      DEV3_SLOT_RE.test(specContent) ||
      DEV3_SLOT_RE.test(debateContent) ||
      Boolean(
        task.debateMessages?.some((m) => m.speakerLabel === 'Dev 3')
      );
    const devSlots = hasDev3 ? ([1, 2, 3] as const) : ([1, 2] as const);
    devs = devSlots.map((n) => ({
      id: `dev-${n}`,
      baseRole: 'dev' as const,
      label: `Dev ${n}`,
      shortTag: String(n),
      state: devState,
    }));
  }

  const revState = getRoleVisualState(
    task,
    'reviewer',
    meetingRoles,
    overrideMeetingRoles
  );
  const reviewers: ExtendedStaffMember[] = isParallelReview
    ? [
        {
          id: 'reviewer-1',
          baseRole: 'reviewer',
          label: 'Reviewer ①',
          shortTag: '①',
          state: revState,
        },
        {
          id: 'reviewer-2',
          baseRole: 'reviewer',
          label: 'Reviewer ②',
          shortTag: '②',
          state: revState,
        },
        {
          id: 'reviewer-3',
          baseRole: 'reviewer',
          label: 'Reviewer ③',
          shortTag: '③',
          state: revState,
        },
      ]
    : [];

  const membersByBaseRole: Partial<Record<AgentRoleId, ExtendedStaffMember[]>> =
    {};
  if (architects.length > 0) membersByBaseRole.architect = architects;
  if (devs.length > 0) membersByBaseRole.dev = devs;
  if (reviewers.length > 0) membersByBaseRole.reviewer = reviewers;

  return {
    isDoAll,
    isAudit,
    isParallelReview,
    isTestFirstActive,
    hasTestPlan,
    architects,
    devs,
    reviewers,
    membersByBaseRole,
    allExtendedMembers: [...architects, ...devs, ...reviewers],
  };
}
