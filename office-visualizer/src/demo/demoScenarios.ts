import type {
  ActivityEvent,
  AgentRoleId,
  DebateMessage,
  DemoScenarioId,
  DocumentKey,
  HandoffType,
  LoopLogEntry,
  TaskDocument,
  TaskSnapshot,
  WorkflowStage,
} from '../types/office';

export interface DemoStepConfig {
  id: string;
  label: string;
  stage: WorkflowStage;
  gate1Approved: boolean;
  gate2Approved: boolean;
  loopCount: number;
  activeRole: AgentRoleId;
  handoffFrom?: AgentRoleId;
  handoffTo?: AgentRoleId;
  handoffType?: HandoffType;
  isReworkActive: boolean;
  loopLogs: LoopLogEntry[];
  availableDocs: DocumentKey[];
  summary: string;
}

export interface DemoScenarioDefinition {
  id: DemoScenarioId;
  name: string;
  description: string;
  slug: string;
  title: string;
  steps: DemoStepConfig[];
}

type LoopTuple = [reviewerResult: string, testerResult: string, note: string];
const EMPTY_ROW: LoopTuple = ['-', '-', '-'];

function logs(l1: LoopTuple = EMPTY_ROW, l2: LoopTuple = EMPTY_ROW, l3: LoopTuple = EMPTY_ROW): LoopLogEntry[] {
  return [
    { loop: '1/3', reviewerResult: l1[0], testerResult: l1[1], note: l1[2] },
    { loop: '2/3', reviewerResult: l2[0], testerResult: l2[1], note: l2[2] },
    { loop: '3/3', reviewerResult: l3[0], testerResult: l3[1], note: l3[2] },
  ];
}

interface StepInput {
  id: string;
  label: string;
  stage: WorkflowStage;
  activeRole: AgentRoleId;
  from: AgentRoleId;
  to: AgentRoleId;
  docs: DocumentKey[];
  summary: string;
  loopCount?: number;
  gate1?: boolean;
  gate2?: boolean;
  handoffType?: HandoffType;
  rework?: boolean;
  loopLogs?: LoopLogEntry[];
}

function step(s: StepInput): DemoStepConfig {
  return {
    id: s.id,
    label: s.label,
    stage: s.stage,
    gate1Approved: s.gate1 ?? true,
    gate2Approved: s.gate2 ?? true,
    loopCount: s.loopCount ?? 0,
    activeRole: s.activeRole,
    handoffFrom: s.from,
    handoffTo: s.to,
    handoffType: s.handoffType ?? 'forward',
    isReworkActive: s.rework ?? false,
    loopLogs: s.loopLogs ?? logs(),
    availableDocs: s.docs,
    summary: s.summary,
  };
}

function debateMsg(
  id: string,
  round: number,
  role: 'ba' | 'architect',
  kind: DebateMessage['kind'],
  content: string,
  isConsensus = false
): DebateMessage {
  return { id, round, role, kind, content, isConsensus };
}

const DEMO_DEBATE_PASS: DebateMessage[] = [
  debateMsg('dp-1', 1, 'ba', 'Đề xuất', 'Cần trang Báo cáo Doanh thu có biểu đồ 12 tháng, lọc theo dự án và xuất CSV.'),
  debateMsg(
    'dp-2',
    1,
    'architect',
    'Phản biện',
    'Không sửa shared DataTable (Vùng Cấm); sẽ bọc component mới và tính tổng ở server để tránh lag trình duyệt.'
  ),
  debateMsg('dp-3', 2, 'ba', 'Chốt', 'Đồng ý phương án bọc component mới và phân trang dữ liệu CSV.', true),
];

const DEMO_DEBATE_ESCALATED: DebateMessage[] = [
  debateMsg('de-1', 1, 'ba', 'Đề xuất', 'Tích hợp VNPAY đảm bảo chống ghi trùng giao dịch khi IPN gọi lại nhiều lần.'),
  debateMsg(
    'de-2',
    1,
    'architect',
    'Phản biện',
    'DB schema đang là Vùng Cấm nên không thêm được unique constraint; tạm dùng khóa in-memory tại controller.'
  ),
  debateMsg(
    'de-3',
    2,
    'ba',
    'Chốt',
    'Tạm chốt thử nghiệm khóa service; nếu Tester báo lỗi đồng thời sẽ trình Giám đốc.',
    true
  ),
];

const DOC_SETS: Record<string, DocumentKey[]> = {
  s1: ['brd'],
  s2: ['brd', 'debate_log'],
  s3: ['brd', 'debate_log', 'tech_spec'],
  s4: ['brd', 'debate_log', 'tech_spec', 'dev_handoff'],
  s5: ['brd', 'debate_log', 'tech_spec', 'dev_handoff', 'review_report'],
  s6: ['brd', 'debate_log', 'tech_spec', 'dev_handoff', 'review_report', 'test_report'],
  s7: ['brd', 'debate_log', 'tech_spec', 'dev_handoff', 'review_report', 'test_report', 'escalation_report'],
};

function makeDocs(scenarioId: DemoScenarioId, currentStep: DemoStepConfig): Record<DocumentKey, TaskDocument> {
  const isEscalated = scenarioId === 'escalated-loop3';
  const available = new Set(currentStep.availableDocs);
  const now = '2026-12-06T11:30:00.000Z';
  const loopNum = Math.max(1, currentStep.loopCount);

  const statusText = [
    `# Trạng Thái Task (Mô Phỏng)`,
    ``,
    `- **Task:** \`${isEscalated ? 'Tích hợp cổng thanh toán VNPAY' : 'Xây dựng trang Báo cáo Doanh thu'}\``,
    `- **Slug:** \`${isEscalated ? 'demo-vnpay-escalated' : 'demo-revenue-report'}\``,
    `- **Luồng:** \`Full Flow\``,
    `- **Trạng thái hiện tại:** \`${currentStep.stage}\``,
    `- **Gate 1 (BRD):** \`${currentStep.gate1Approved ? 'Đã duyệt (Tự chốt BA ↔ Architect)' : 'Chưa duyệt'}\``,
    `- **Gate 2 (Tech Spec):** \`${currentStep.gate2Approved ? 'Đã duyệt' : 'Chưa duyệt'}\``,
    `- **Vòng kiểm định:** \`${currentStep.loopCount}/3\``,
    ``,
    `## Nhật Ký Vòng Lặp Kiểm Định`,
    ``,
    `| Vòng | Kết quả Code Reviewer | Kết quả Tester | Ghi chú |`,
    `| :---: | :---: | :---: | :--- |`,
    ...currentStep.loopLogs.map((r) => `| ${r.loop} | ${r.reviewerResult} | ${r.testerResult} | ${r.note} |`),
  ].join('\n');

  const debateList = isEscalated ? DEMO_DEBATE_ESCALATED : DEMO_DEBATE_PASS;
  const debateText = debateList
    .map(
      (m) =>
        `## Lượt ${m.round}\n- **[${m.role === 'ba' ? 'BA' : 'Architect'}]** \`${m.kind}\`${m.isConsensus ? ' [ĐÃ CHỐT]' : ''}: ${m.content}`
    )
    .join('\n\n');

  const contents: Record<DocumentKey, { fileName: string; content: string }> = {
    status: { fileName: 'status.md', content: statusText },
    master_brief: {
      fileName: '00-master-brief.md',
      content: `# Master Brief Liên Phòng Ban (Mô Phỏng)\n\n- **Mục tiêu:** Phối hợp Tech, Creative & Business hoàn thành \`${isEscalated ? 'Cổng thanh toán VNPAY' : 'Báo cáo Doanh thu'}\`.`,
    },
    brd: {
      fileName: '01-brd.md',
      content: isEscalated
        ? `# BRD: Tích hợp cổng thanh toán VNPAY\n\n## 1. Mục Tiêu\n- Cho phép thanh toán hóa đơn trực tuyến qua VNPAY và đối soát giao dịch.\n\n## 2. Acceptance Criteria\n- **AC-01:** Tạo chữ ký HMAC-SHA512 chuẩn VNPAY.\n- **AC-02:** Xử lý IPN callback idempotent, không ghi trùng giao dịch.`
        : `# BRD: Xây dựng trang Báo cáo Doanh thu\n\n## 1. Mục Tiêu\n- Hiển thị tổng doanh thu theo tháng, lọc theo dự án và xuất CSV.\n\n## 2. Acceptance Criteria\n- **AC-01:** Hiển thị đúng tổng doanh thu và biểu đồ 12 tháng.\n- **AC-02:** Xuất CSV giữ nguyên bộ lọc đang chọn.`,
    },
    debate_log: { fileName: '01b-debate-log.md', content: `# Nhật Ký Phản Biện Phòng Họp\n\n${debateText}` },
    council_synthesis: {
      fileName: '01c-council-synthesis.md',
      content: `# Council Synthesis (Mô Phỏng)\n\n- **Mức đồng thuận:** \`[ĐÃ CHỐT]\`\n\n## 1. Quyết Định Cuối\n- Áp dụng phương án an toàn, không chạm Vùng Cấm.`,
    },
    tech_spec: {
      fileName: '02-tech-spec.md',
      content: isEscalated
        ? `# Tech Spec: Tích hợp VNPAY\n\n## 1. Danh sách file\n- \`src/modules/payment/vnpay.service.ts\`\n- \`src/modules/payment/vnpay.controller.ts\``
        : `# Tech Spec: Trang Báo cáo Doanh thu\n\n## 1. Danh sách file\n- \`src/pages/RevenueReportPage.tsx\`\n- \`src/services/revenueApi.ts\``,
    },
    dev_handoff: {
      fileName: '02b-dev-handoff.md',
      content: `# Dev Handoff — Vòng ${loopNum}/3\n\n## 1. Thay đổi chính\n- ${currentStep.summary}`,
    },
    review_report: {
      fileName: '03-review-report.md',
      content:
        isEscalated && currentStep.loopCount === 1
          ? `# Code Review Report — Vòng 1/3\n\n- **Kết luận:** \`FAIL\`\n\n| Mã | Mức độ | Vị trí | Mô tả |\n| :--- | :--- | :--- | :--- |\n| CR-01 | Blocker | \`vnpay.service.ts:42\` | Thiếu kiểm tra chữ ký checksum. |`
          : `# Code Review Report — Vòng ${loopNum}/3\n\n- **Kết luận:** \`PASS\``,
    },
    test_report: {
      fileName: '04-test-report.md',
      content: isEscalated
        ? `# Test Report — Vòng ${loopNum}/3\n\n- **Kết luận:** \`FAIL\`\n\n- **BUG-01 (Blocker — AC-02):** Ghi trùng giao dịch khi IPN gọi song song.`
        : `# Test Report — Vòng 1/3\n\n- **Kết luận:** \`PASS\``,
    },
    escalation_report: {
      fileName: '05-escalation-report.md',
      content: `# Báo Cáo Leo Thang (Ngắt Mạch Vòng 3/3)\n\n- **Trạng thái:** \`ESCALATED\` — Chạm giới hạn tối đa **3/3 vòng kiểm định**.\n\n## Đề xuất trình Giám đốc\n1. Mở khóa Vùng Cấm thêm \`unique(transaction_ref)\` ở migration DB.`,
    },
  };

  const result = {} as Record<DocumentKey, TaskDocument>;
  (Object.keys(contents) as DocumentKey[]).forEach((key) => {
    const exists = key === 'status' || available.has(key);
    result[key] = {
      key,
      fileName: contents[key].fileName,
      exists,
      content: exists ? contents[key].content : '',
      updatedAt: exists ? now : null,
    };
  });
  return result;
}

export const DEMO_SCENARIOS: Record<DemoScenarioId, DemoScenarioDefinition> = {
  'pass-flow': {
    id: 'pass-flow',
    name: 'Luồng chuẩn PASS (Họp -> Làm -> PASS)',
    description: 'BA & Architect đi bộ vào Phòng Họp chốt, rồi về bàn triển khai PASS 1/3.',
    slug: 'demo-revenue-report',
    title: '[Demo] Trang Báo cáo Doanh thu',
    steps: [
      step({
        id: 'p1', label: 'BA phân tích yêu cầu', stage: 'BA', activeRole: 'ba', from: 'ceo', to: 'ba',
        gate1: false, gate2: false, docs: DOC_SETS.s1,
        summary: 'BA thu thập đề bài và chuẩn hóa Acceptance Criteria AC-01, AC-02.',
      }),
      step({
        id: 'p2', label: 'BA & Architect vào Phòng Họp phản biện', stage: 'DEBATE', activeRole: 'ba',
        from: 'ba', to: 'architect', gate1: false, gate2: false, docs: DOC_SETS.s2,
        summary: 'BA và Architect đi bộ vào Phòng Họp thảo luận, phản biện & chốt đồng thuận.',
      }),
      step({
        id: 'p3', label: 'Architect thiết kế Tech Spec', stage: 'ARCHITECT', activeRole: 'architect',
        from: 'ba', to: 'architect', gate2: false, docs: DOC_SETS.s3,
        summary: 'Architect về bàn xuất bản 02-tech-spec.md sau khi chốt với BA.',
      }),
      step({
        id: 'p4', label: 'Chờ duyệt Gate 2', stage: 'WAIT_GATE_2', activeRole: 'ceo',
        from: 'architect', to: 'ceo', gate2: false, handoffType: 'gate', docs: DOC_SETS.s3,
        summary: 'Trình Bản Chốt Cuối lên Giám đốc duyệt Gate 2.',
      }),
      step({
        id: 'p5', label: 'Dev triển khai code', stage: 'DEV', activeRole: 'dev',
        from: 'architect', to: 'dev', docs: DOC_SETS.s4,
        summary: 'Dev triển khai trang Báo cáo Doanh thu và chạy unit test.',
      }),
      step({
        id: 'p6', label: 'Code Reviewer soi diff (1/3)', stage: 'REVIEW', activeRole: 'reviewer',
        from: 'dev', to: 'reviewer', loopCount: 1, docs: DOC_SETS.s5,
        loopLogs: logs(['PASS', '-', '0 Blocker, 0 Major']),
        summary: 'Code Reviewer kiểm tra git diff đạt chuẩn và bàn giao Tester.',
      }),
      step({
        id: 'p7', label: 'Tester kiểm thử AC (1/3)', stage: 'TEST', activeRole: 'tester',
        from: 'reviewer', to: 'tester', loopCount: 1, docs: DOC_SETS.s6,
        loopLogs: logs(['PASS', 'PASS', 'Đạt 100% AC-01, AC-02']),
        summary: 'Tester kiểm thử độc lập đạt 100% Acceptance Criteria.',
      }),
      step({
        id: 'p8', label: 'Hoàn tất nghiệm thu (DONE)', stage: 'DONE', activeRole: 'ceo',
        from: 'tester', to: 'ceo', loopCount: 1, docs: DOC_SETS.s6,
        loopLogs: logs(['PASS', 'PASS', 'Nghiệm thu hoàn tất']),
        summary: 'Bàn giao kết quả PASS tại Vòng 1/3 cho Giám đốc.',
      }),
    ],
  },
  'escalated-loop3': {
    id: 'escalated-loop3',
    name: 'Lặp lỗi & Ngắt mạch Vòng 3/3',
    description: 'Mô phỏng họp phản biện, vòng lặp trả lỗi về Dev và ngắt mạch Escalated tại 3/3.',
    slug: 'demo-vnpay-escalated',
    title: '[Demo] Tích hợp thanh toán VNPAY',
    steps: [
      step({
        id: 'e1', label: 'BA & Architect vào Phòng Họp', stage: 'DEBATE', activeRole: 'ba',
        from: 'ba', to: 'architect', gate1: false, gate2: false, docs: DOC_SETS.s2,
        summary: 'BA & Architect họp phản biện về khóa transaction khi DB là Vùng Cấm.',
      }),
      step({
        id: 'e2', label: 'Chờ duyệt Gate 2', stage: 'WAIT_GATE_2', activeRole: 'ceo',
        from: 'architect', to: 'ceo', gate2: false, handoffType: 'gate', docs: DOC_SETS.s3,
        summary: 'Architect trình Tech Spec, chờ duyệt Gate 2.',
      }),
      step({
        id: 'e3', label: 'Dev bàn giao lần 1 → Reviewer (1/3)', stage: 'REVIEW', activeRole: 'reviewer',
        from: 'dev', to: 'reviewer', loopCount: 1, docs: DOC_SETS.s5,
        loopLogs: logs(['FAIL (1 Blocker)', '-', 'Thiếu kiểm tra checksum']),
        summary: 'Code Reviewer phát hiện Blocker thiếu verify checksum ở Vòng 1/3.',
      }),
      step({
        id: 'e4', label: 'Trả về Dev sửa Vòng 1/3', stage: 'DEV', activeRole: 'dev',
        from: 'reviewer', to: 'dev', loopCount: 1, handoffType: 'rework', rework: true, docs: DOC_SETS.s5,
        loopLogs: logs(['FAIL (1 Blocker)', '-', 'Trả về Dev sửa']),
        summary: 'Dev sửa lỗi checksum theo 03-review-report.md (Vòng 1/3).',
      }),
      step({
        id: 'e5', label: 'Vòng 2/3: Reviewer PASS → Tester FAIL', stage: 'TEST', activeRole: 'tester',
        from: 'reviewer', to: 'tester', loopCount: 2, docs: DOC_SETS.s6,
        loopLogs: logs(['FAIL', '-', 'Trả về Dev'], ['PASS', 'FAIL (1 Blocker)', 'Trùng IPN race condition']),
        summary: 'Tester phát hiện BUG-01 ghi trùng giao dịch khi IPN gọi song song.',
      }),
      step({
        id: 'e6', label: 'Trả về Dev sửa Vòng 2/3', stage: 'DEV', activeRole: 'dev',
        from: 'tester', to: 'dev', loopCount: 2, handoffType: 'rework', rework: true, docs: DOC_SETS.s6,
        loopLogs: logs(['FAIL', '-', 'Trả về Dev'], ['PASS', 'FAIL (1 Blocker)', 'Trả về Dev sửa']),
        summary: 'Dev thử thêm mutex memory nhưng không thể sửa schema DB (Vùng Cấm).',
      }),
      step({
        id: 'e7', label: 'Vòng 3/3: Tester vẫn FAIL', stage: 'TEST', activeRole: 'tester',
        from: 'reviewer', to: 'tester', loopCount: 3, docs: DOC_SETS.s6,
        loopLogs: logs(
          ['FAIL', '-', 'Trả về Dev'],
          ['PASS', 'FAIL', 'Trả về Dev'],
          ['PASS', 'FAIL (1 Blocker)', 'Chạm giới hạn 3/3 -> Ngắt mạch']
        ),
        summary: 'Vòng cuối 3/3 vẫn FAIL khi chạy test đa luồng đồng thời.',
      }),
      step({
        id: 'e8', label: 'ESCALATED — Ngắt mạch báo Giám đốc', stage: 'ESCALATED', activeRole: 'ceo',
        from: 'tester', to: 'ceo', loopCount: 3, handoffType: 'escalated', rework: true, docs: DOC_SETS.s7,
        loopLogs: logs(
          ['FAIL', '-', 'Trả về Dev'],
          ['PASS', 'FAIL', 'Trả về Dev'],
          ['PASS', 'FAIL (1 Blocker)', 'ESCALATED — Chờ Giám đốc']
        ),
        summary: 'Kích hoạt ngắt mạch Vòng 3/3, lập 05-escalation-report.md trình Giám đốc.',
      }),
    ],
  },
};

export function buildDemoTaskSnapshot(scenarioId: DemoScenarioId, stepIndex: number): TaskSnapshot {
  const scenario = DEMO_SCENARIOS[scenarioId];
  const clampedIndex = Math.max(0, Math.min(stepIndex, scenario.steps.length - 1));
  const currentStep = scenario.steps[clampedIndex];
  const docs = makeDocs(scenarioId, currentStep);
  const debateMessages = currentStep.availableDocs.includes('debate_log')
    ? scenarioId === 'escalated-loop3'
      ? DEMO_DEBATE_ESCALATED
      : DEMO_DEBATE_PASS
    : [];

  const activities: ActivityEvent[] = scenario.steps
    .slice(0, clampedIndex + 1)
    .reverse()
    .map((s, idx) => ({
      id: `${scenarioId}-${s.id}`,
      timestamp: new Date(Date.UTC(2026, 11, 6, 11, 30 + clampedIndex - idx, 0)).toISOString(),
      role: s.activeRole,
      summary: s.summary,
      level:
        s.stage === 'ESCALATED'
          ? 'error'
          : s.stage === 'DONE'
            ? 'success'
            : s.isReworkActive || s.stage === 'WAIT_GATE_1' || s.stage === 'WAIT_GATE_2'
              ? 'warning'
              : 'info',
    }));

  return {
    slug: scenario.slug,
    title: scenario.title,
    flow: 'Full Flow',
    stage: currentStep.stage,
    gate1Approved: currentStep.gate1Approved,
    gate2Approved: currentStep.gate2Approved,
    loopCount: currentStep.loopCount,
    maxLoops: 3,
    activeRole: currentStep.activeRole,
    handoffFrom: currentStep.handoffFrom,
    handoffTo: currentStep.handoffTo,
    handoffType: currentStep.handoffType,
    isReworkActive: currentStep.isReworkActive,
    loopLogs: currentStep.loopLogs,
    debateMessages,
    debateParticipants: debateMessages.length > 0 ? ['ba', 'architect'] : [],
    debateResolved: debateMessages.some((m) => m.isConsensus),
    documents: docs,
    activities,
    parseWarnings: [],
    updatedAt: '2026-12-06T11:30:00.000Z',
    contentHash: `demo-${scenarioId}-${clampedIndex}`,
  };
}
