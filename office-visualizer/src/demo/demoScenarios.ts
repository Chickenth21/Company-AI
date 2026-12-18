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

function emptyLogs(): LoopLogEntry[] {
  return [
    { loop: '1/3', reviewerResult: '-', testerResult: '-', note: '-' },
    { loop: '2/3', reviewerResult: '-', testerResult: '-', note: '-' },
    { loop: '3/3', reviewerResult: '-', testerResult: '-', note: '-' },
  ];
}

const DEMO_DEBATE_PASS: DebateMessage[] = [
  {
    id: 'dp-1',
    round: 1,
    role: 'ba',
    kind: 'Đề xuất',
    content:
      'Cần trang Báo cáo Doanh thu có biểu đồ 12 tháng, lọc theo dự án và xuất CSV.',
    isConsensus: false,
  },
  {
    id: 'dp-2',
    round: 1,
    role: 'architect',
    kind: 'Phản biện',
    content:
      'Không sửa shared DataTable (Vùng Cấm); sẽ bọc component mới và tính tổng ở server để tránh lag trình duyệt.',
    isConsensus: false,
  },
  {
    id: 'dp-3',
    round: 2,
    role: 'ba',
    kind: 'Chốt',
    content: 'Đồng ý phương án bọc component mới và phân trang dữ liệu CSV.',
    isConsensus: true,
  },
];

const DEMO_DEBATE_ESCALATED: DebateMessage[] = [
  {
    id: 'de-1',
    round: 1,
    role: 'ba',
    kind: 'Đề xuất',
    content:
      'Tích hợp VNPAY đảm bảo chống ghi trùng giao dịch khi IPN gọi lại nhiều lần.',
    isConsensus: false,
  },
  {
    id: 'de-2',
    round: 1,
    role: 'architect',
    kind: 'Phản biện',
    content:
      'DB schema đang là Vùng Cấm nên không thêm được unique constraint; tạm dùng khóa in-memory tại controller.',
    isConsensus: false,
  },
  {
    id: 'de-3',
    round: 2,
    role: 'ba',
    kind: 'Chốt',
    content: 'Tạm chốt thử nghiệm khóa service; nếu Tester báo lỗi đồng thời sẽ trình Giám đốc.',
    isConsensus: true,
  },
];

function makeDocs(
  scenarioId: DemoScenarioId,
  step: DemoStepConfig
): Record<DocumentKey, TaskDocument> {
  const isEscalated = scenarioId === 'escalated-loop3';
  const available = new Set(step.availableDocs);
  const now = '2026-12-06T11:30:00.000Z';

  const statusText = [
    `# Trạng Thái Task (Mô Phỏng)`,
    ``,
    `- **Task:** \`${isEscalated ? 'Tích hợp cổng thanh toán VNPAY' : 'Xây dựng trang Báo cáo Doanh thu'}\``,
    `- **Slug:** \`${isEscalated ? 'demo-vnpay-escalated' : 'demo-revenue-report'}\``,
    `- **Luồng:** \`Full Flow\``,
    `- **Trạng thái hiện tại:** \`${step.stage}\``,
    `- **Gate 1 (BRD):** \`${step.gate1Approved ? 'Đã duyệt (Tự chốt BA ↔ Architect)' : 'Chưa duyệt'}\``,
    `- **Gate 2 (Tech Spec):** \`${step.gate2Approved ? 'Đã duyệt' : 'Chưa duyệt'}\``,
    `- **Vòng kiểm định:** \`${step.loopCount}/3\``,
    ``,
    `## Nhật Ký Vòng Lặp Kiểm Định`,
    ``,
    `| Vòng | Kết quả Code Reviewer | Kết quả Tester | Ghi chú |`,
    `| :---: | :---: | :---: | :--- |`,
    ...step.loopLogs.map(
      (r) => `| ${r.loop} | ${r.reviewerResult} | ${r.testerResult} | ${r.note} |`
    ),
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
    debate_log: {
      fileName: '01b-debate-log.md',
      content: `# Nhật Ký Phản Biện Phòng Họp\n\n${debateText}`,
    },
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
      content: `# Dev Handoff — Vòng ${Math.max(1, step.loopCount)}/3\n\n## 1. Thay đổi chính\n- ${step.summary}`,
    },
    review_report: {
      fileName: '03-review-report.md',
      content:
        isEscalated && step.loopCount === 1
          ? `# Code Review Report — Vòng 1/3\n\n- **Kết luận:** \`FAIL\`\n\n| Mã | Mức độ | Vị trí | Mô tả |\n| :--- | :--- | :--- | :--- |\n| CR-01 | Blocker | \`vnpay.service.ts:42\` | Thiếu kiểm tra chữ ký checksum. |`
          : `# Code Review Report — Vòng ${Math.max(1, step.loopCount)}/3\n\n- **Kết luận:** \`PASS\``,
    },
    test_report: {
      fileName: '04-test-report.md',
      content: isEscalated
        ? `# Test Report — Vòng ${Math.max(1, step.loopCount)}/3\n\n- **Kết luận:** \`FAIL\`\n\n- **BUG-01 (Blocker — AC-02):** Ghi trùng giao dịch khi IPN gọi song song.`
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
      {
        id: 'p1',
        label: 'BA phân tích yêu cầu',
        stage: 'BA',
        gate1Approved: false,
        gate2Approved: false,
        loopCount: 0,
        activeRole: 'ba',
        handoffFrom: 'ceo',
        handoffTo: 'ba',
        handoffType: 'forward',
        isReworkActive: false,
        loopLogs: emptyLogs(),
        availableDocs: ['brd'],
        summary: 'BA thu thập đề bài và chuẩn hóa Acceptance Criteria AC-01, AC-02.',
      },
      {
        id: 'p2',
        label: 'BA & Architect vào Phòng Họp phản biện',
        stage: 'DEBATE',
        gate1Approved: false,
        gate2Approved: false,
        loopCount: 0,
        activeRole: 'ba',
        handoffFrom: 'ba',
        handoffTo: 'architect',
        handoffType: 'forward',
        isReworkActive: false,
        loopLogs: emptyLogs(),
        availableDocs: ['brd', 'debate_log'],
        summary: 'BA và Architect đi bộ vào Phòng Họp thảo luận, phản biện & chốt đồng thuận.',
      },
      {
        id: 'p3',
        label: 'Architect thiết kế Tech Spec',
        stage: 'ARCHITECT',
        gate1Approved: true,
        gate2Approved: false,
        loopCount: 0,
        activeRole: 'architect',
        handoffFrom: 'ba',
        handoffTo: 'architect',
        handoffType: 'forward',
        isReworkActive: false,
        loopLogs: emptyLogs(),
        availableDocs: ['brd', 'debate_log', 'tech_spec'],
        summary: 'Architect về bàn xuất bản 02-tech-spec.md sau khi chốt với BA.',
      },
      {
        id: 'p4',
        label: 'Chờ duyệt Gate 2',
        stage: 'WAIT_GATE_2',
        gate1Approved: true,
        gate2Approved: false,
        loopCount: 0,
        activeRole: 'ceo',
        handoffFrom: 'architect',
        handoffTo: 'ceo',
        handoffType: 'gate',
        isReworkActive: false,
        loopLogs: emptyLogs(),
        availableDocs: ['brd', 'debate_log', 'tech_spec'],
        summary: 'Trình Bản Chốt Cuối lên Giám đốc duyệt Gate 2.',
      },
      {
        id: 'p5',
        label: 'Dev triển khai code',
        stage: 'DEV',
        gate1Approved: true,
        gate2Approved: true,
        loopCount: 0,
        activeRole: 'dev',
        handoffFrom: 'architect',
        handoffTo: 'dev',
        handoffType: 'forward',
        isReworkActive: false,
        loopLogs: emptyLogs(),
        availableDocs: ['brd', 'debate_log', 'tech_spec', 'dev_handoff'],
        summary: 'Dev triển khai trang Báo cáo Doanh thu và chạy unit test.',
      },
      {
        id: 'p6',
        label: 'Code Reviewer soi diff (1/3)',
        stage: 'REVIEW',
        gate1Approved: true,
        gate2Approved: true,
        loopCount: 1,
        activeRole: 'reviewer',
        handoffFrom: 'dev',
        handoffTo: 'reviewer',
        handoffType: 'forward',
        isReworkActive: false,
        loopLogs: [
          {
            loop: '1/3',
            reviewerResult: 'PASS',
            testerResult: '-',
            note: '0 Blocker, 0 Major',
          },
          { loop: '2/3', reviewerResult: '-', testerResult: '-', note: '-' },
          { loop: '3/3', reviewerResult: '-', testerResult: '-', note: '-' },
        ],
        availableDocs: [
          'brd',
          'debate_log',
          'tech_spec',
          'dev_handoff',
          'review_report',
        ],
        summary: 'Code Reviewer kiểm tra git diff đạt chuẩn và bàn giao Tester.',
      },
      {
        id: 'p7',
        label: 'Tester kiểm thử AC (1/3)',
        stage: 'TEST',
        gate1Approved: true,
        gate2Approved: true,
        loopCount: 1,
        activeRole: 'tester',
        handoffFrom: 'reviewer',
        handoffTo: 'tester',
        handoffType: 'forward',
        isReworkActive: false,
        loopLogs: [
          {
            loop: '1/3',
            reviewerResult: 'PASS',
            testerResult: 'PASS',
            note: 'Đạt 100% AC-01, AC-02',
          },
          { loop: '2/3', reviewerResult: '-', testerResult: '-', note: '-' },
          { loop: '3/3', reviewerResult: '-', testerResult: '-', note: '-' },
        ],
        availableDocs: [
          'brd',
          'debate_log',
          'tech_spec',
          'dev_handoff',
          'review_report',
          'test_report',
        ],
        summary: 'Tester kiểm thử độc lập đạt 100% Acceptance Criteria.',
      },
      {
        id: 'p8',
        label: 'Hoàn tất nghiệm thu (DONE)',
        stage: 'DONE',
        gate1Approved: true,
        gate2Approved: true,
        loopCount: 1,
        activeRole: 'ceo',
        handoffFrom: 'tester',
        handoffTo: 'ceo',
        handoffType: 'forward',
        isReworkActive: false,
        loopLogs: [
          {
            loop: '1/3',
            reviewerResult: 'PASS',
            testerResult: 'PASS',
            note: 'Nghiệm thu hoàn tất',
          },
          { loop: '2/3', reviewerResult: '-', testerResult: '-', note: '-' },
          { loop: '3/3', reviewerResult: '-', testerResult: '-', note: '-' },
        ],
        availableDocs: [
          'brd',
          'debate_log',
          'tech_spec',
          'dev_handoff',
          'review_report',
          'test_report',
        ],
        summary: 'Bàn giao kết quả PASS tại Vòng 1/3 cho Giám đốc.',
      },
    ],
  },
  'escalated-loop3': {
    id: 'escalated-loop3',
    name: 'Lặp lỗi & Ngắt mạch Vòng 3/3',
    description:
      'Mô phỏng họp phản biện, vòng lặp trả lỗi về Dev và ngắt mạch Escalated tại 3/3.',
    slug: 'demo-vnpay-escalated',
    title: '[Demo] Tích hợp thanh toán VNPAY',
    steps: [
      {
        id: 'e1',
        label: 'BA & Architect vào Phòng Họp',
        stage: 'DEBATE',
        gate1Approved: false,
        gate2Approved: false,
        loopCount: 0,
        activeRole: 'ba',
        handoffFrom: 'ba',
        handoffTo: 'architect',
        handoffType: 'forward',
        isReworkActive: false,
        loopLogs: emptyLogs(),
        availableDocs: ['brd', 'debate_log'],
        summary: 'BA & Architect họp phản biện về khóa transaction khi DB là Vùng Cấm.',
      },
      {
        id: 'e2',
        label: 'Chờ duyệt Gate 2',
        stage: 'WAIT_GATE_2',
        gate1Approved: true,
        gate2Approved: false,
        loopCount: 0,
        activeRole: 'ceo',
        handoffFrom: 'architect',
        handoffTo: 'ceo',
        handoffType: 'gate',
        isReworkActive: false,
        loopLogs: emptyLogs(),
        availableDocs: ['brd', 'debate_log', 'tech_spec'],
        summary: 'Architect trình Tech Spec, chờ duyệt Gate 2.',
      },
      {
        id: 'e3',
        label: 'Dev bàn giao lần 1 → Reviewer (1/3)',
        stage: 'REVIEW',
        gate1Approved: true,
        gate2Approved: true,
        loopCount: 1,
        activeRole: 'reviewer',
        handoffFrom: 'dev',
        handoffTo: 'reviewer',
        handoffType: 'forward',
        isReworkActive: false,
        loopLogs: [
          {
            loop: '1/3',
            reviewerResult: 'FAIL (1 Blocker)',
            testerResult: '-',
            note: 'Thiếu kiểm tra checksum',
          },
          { loop: '2/3', reviewerResult: '-', testerResult: '-', note: '-' },
          { loop: '3/3', reviewerResult: '-', testerResult: '-', note: '-' },
        ],
        availableDocs: [
          'brd',
          'debate_log',
          'tech_spec',
          'dev_handoff',
          'review_report',
        ],
        summary: 'Code Reviewer phát hiện Blocker thiếu verify checksum ở Vòng 1/3.',
      },
      {
        id: 'e4',
        label: 'Trả về Dev sửa Vòng 1/3',
        stage: 'DEV',
        gate1Approved: true,
        gate2Approved: true,
        loopCount: 1,
        activeRole: 'dev',
        handoffFrom: 'reviewer',
        handoffTo: 'dev',
        handoffType: 'rework',
        isReworkActive: true,
        loopLogs: [
          {
            loop: '1/3',
            reviewerResult: 'FAIL (1 Blocker)',
            testerResult: '-',
            note: 'Trả về Dev sửa',
          },
          { loop: '2/3', reviewerResult: '-', testerResult: '-', note: '-' },
          { loop: '3/3', reviewerResult: '-', testerResult: '-', note: '-' },
        ],
        availableDocs: [
          'brd',
          'debate_log',
          'tech_spec',
          'dev_handoff',
          'review_report',
        ],
        summary: 'Dev sửa lỗi checksum theo 03-review-report.md (Vòng 1/3).',
      },
      {
        id: 'e5',
        label: 'Vòng 2/3: Reviewer PASS → Tester FAIL',
        stage: 'TEST',
        gate1Approved: true,
        gate2Approved: true,
        loopCount: 2,
        activeRole: 'tester',
        handoffFrom: 'reviewer',
        handoffTo: 'tester',
        handoffType: 'forward',
        isReworkActive: false,
        loopLogs: [
          {
            loop: '1/3',
            reviewerResult: 'FAIL',
            testerResult: '-',
            note: 'Trả về Dev',
          },
          {
            loop: '2/3',
            reviewerResult: 'PASS',
            testerResult: 'FAIL (1 Blocker)',
            note: 'Trùng IPN race condition',
          },
          { loop: '3/3', reviewerResult: '-', testerResult: '-', note: '-' },
        ],
        availableDocs: [
          'brd',
          'debate_log',
          'tech_spec',
          'dev_handoff',
          'review_report',
          'test_report',
        ],
        summary: 'Tester phát hiện BUG-01 ghi trùng giao dịch khi IPN gọi song song.',
      },
      {
        id: 'e6',
        label: 'Trả về Dev sửa Vòng 2/3',
        stage: 'DEV',
        gate1Approved: true,
        gate2Approved: true,
        loopCount: 2,
        activeRole: 'dev',
        handoffFrom: 'tester',
        handoffTo: 'dev',
        handoffType: 'rework',
        isReworkActive: true,
        loopLogs: [
          {
            loop: '1/3',
            reviewerResult: 'FAIL',
            testerResult: '-',
            note: 'Trả về Dev',
          },
          {
            loop: '2/3',
            reviewerResult: 'PASS',
            testerResult: 'FAIL (1 Blocker)',
            note: 'Trả về Dev sửa',
          },
          { loop: '3/3', reviewerResult: '-', testerResult: '-', note: '-' },
        ],
        availableDocs: [
          'brd',
          'debate_log',
          'tech_spec',
          'dev_handoff',
          'review_report',
          'test_report',
        ],
        summary: 'Dev thử thêm mutex memory nhưng không thể sửa schema DB (Vùng Cấm).',
      },
      {
        id: 'e7',
        label: 'Vòng 3/3: Tester vẫn FAIL',
        stage: 'TEST',
        gate1Approved: true,
        gate2Approved: true,
        loopCount: 3,
        activeRole: 'tester',
        handoffFrom: 'reviewer',
        handoffTo: 'tester',
        handoffType: 'forward',
        isReworkActive: false,
        loopLogs: [
          {
            loop: '1/3',
            reviewerResult: 'FAIL',
            testerResult: '-',
            note: 'Trả về Dev',
          },
          {
            loop: '2/3',
            reviewerResult: 'PASS',
            testerResult: 'FAIL',
            note: 'Trả về Dev',
          },
          {
            loop: '3/3',
            reviewerResult: 'PASS',
            testerResult: 'FAIL (1 Blocker)',
            note: 'Chạm giới hạn 3/3 -> Ngắt mạch',
          },
        ],
        availableDocs: [
          'brd',
          'debate_log',
          'tech_spec',
          'dev_handoff',
          'review_report',
          'test_report',
        ],
        summary: 'Vòng cuối 3/3 vẫn FAIL khi chạy test đa luồng đồng thời.',
      },
      {
        id: 'e8',
        label: 'ESCALATED — Ngắt mạch báo Giám đốc',
        stage: 'ESCALATED',
        gate1Approved: true,
        gate2Approved: true,
        loopCount: 3,
        activeRole: 'ceo',
        handoffFrom: 'tester',
        handoffTo: 'ceo',
        handoffType: 'escalated',
        isReworkActive: true,
        loopLogs: [
          {
            loop: '1/3',
            reviewerResult: 'FAIL',
            testerResult: '-',
            note: 'Trả về Dev',
          },
          {
            loop: '2/3',
            reviewerResult: 'PASS',
            testerResult: 'FAIL',
            note: 'Trả về Dev',
          },
          {
            loop: '3/3',
            reviewerResult: 'PASS',
            testerResult: 'FAIL (1 Blocker)',
            note: 'ESCALATED — Chờ Giám đốc',
          },
        ],
        availableDocs: [
          'brd',
          'debate_log',
          'tech_spec',
          'dev_handoff',
          'review_report',
          'test_report',
          'escalation_report',
        ],
        summary: 'Kích hoạt ngắt mạch Vòng 3/3, lập 05-escalation-report.md trình Giám đốc.',
      },
    ],
  },
};

export function buildDemoTaskSnapshot(
  scenarioId: DemoScenarioId,
  stepIndex: number
): TaskSnapshot {
  const scenario = DEMO_SCENARIOS[scenarioId];
  const clampedIndex = Math.max(
    0,
    Math.min(stepIndex, scenario.steps.length - 1)
  );
  const step = scenario.steps[clampedIndex];
  const docs = makeDocs(scenarioId, step);
  const debateMessages =
    step.availableDocs.includes('debate_log')
      ? scenarioId === 'escalated-loop3'
        ? DEMO_DEBATE_ESCALATED
        : DEMO_DEBATE_PASS
      : [];

  const activities: ActivityEvent[] = scenario.steps
    .slice(0, clampedIndex + 1)
    .reverse()
    .map((s, idx) => ({
      id: `${scenarioId}-${s.id}`,
      timestamp: new Date(
        Date.UTC(2026, 11, 6, 11, 30 + clampedIndex - idx, 0)
      ).toISOString(),
      role: s.activeRole,
      summary: s.summary,
      level:
        s.stage === 'ESCALATED'
          ? 'error'
          : s.stage === 'DONE'
            ? 'success'
            : s.isReworkActive ||
                s.stage === 'WAIT_GATE_1' ||
                s.stage === 'WAIT_GATE_2'
              ? 'warning'
              : 'info',
    }));

  return {
    slug: scenario.slug,
    title: scenario.title,
    flow: 'Full Flow',
    stage: step.stage,
    gate1Approved: step.gate1Approved,
    gate2Approved: step.gate2Approved,
    loopCount: step.loopCount,
    maxLoops: 3,
    activeRole: step.activeRole,
    handoffFrom: step.handoffFrom,
    handoffTo: step.handoffTo,
    handoffType: step.handoffType,
    isReworkActive: step.isReworkActive,
    loopLogs: step.loopLogs,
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
