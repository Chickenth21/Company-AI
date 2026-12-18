import type { AgentRoleId, TaskSnapshot } from '../types/office';

export type OrgDepartmentId = 'Tech' | 'Creative' | 'Business' | 'Mixed';

export interface OrgDepartmentMeta {
  id: OrgDepartmentId;
  label: string;
  shortLabel: string;
  description: string;
  accentHex: string;
}

export interface OrgMemberMeta {
  id: string;
  label: string;
  roleSkill: string;
  department: OrgDepartmentId;
  baseRole: AgentRoleId;
  description: string;
  deliverables: string[];
  aliases: string[];
}

export const ORG_DEPARTMENTS: ReadonlyArray<OrgDepartmentMeta> = [
  {
    id: 'Tech',
    label: 'Khối Tech (Cốt lõi & On-Demand)',
    shortLabel: 'Tech',
    description: 'Phân tích BRD, kiến trúc, lập trình, review 3 góc, Test-First & vận hành.',
    accentHex: '#2563eb',
  },
  {
    id: 'Creative',
    label: 'Khối Creative',
    shortLabel: 'Creative',
    description: 'Định hướng sáng tạo, kịch bản, video storyboard, thiết kế & kiểm duyệt Rubric.',
    accentHex: '#7c3aed',
  },
  {
    id: 'Business',
    label: 'Khối Business & Marketing',
    shortLabel: 'Business',
    description: 'Chiến lược sản phẩm, KPI, nghiên cứu thị trường thực chứng & GTM.',
    accentHex: '#059669',
  },
  {
    id: 'Mixed',
    label: 'Liên phòng ban (Mixed / Hội đồng)',
    shortLabel: 'Mixed',
    description: 'Điều phối hội đồng đa góc #council và nguồn sự thật chung 00-master-brief.md.',
    accentHex: '#d97706',
  },
];

export const ORG_ROSTER: ReadonlyArray<OrgMemberMeta> = [
  {
    id: 'ba',
    label: 'BA (Business Analyst)',
    roleSkill: 'role-ba',
    department: 'Tech',
    baseRole: 'ba',
    description: 'Phản biện nghiệp vụ, chốt giả định và viết 01-brd.md kèm Given-When-Then AC.',
    deliverables: ['01-brd.md', '01b-debate-log.md', 'status.md'],
    aliases: ['ba', 'business analyst'],
  },
  {
    id: 'architect',
    label: 'System Architect',
    roleSkill: 'role-architect',
    department: 'Tech',
    baseRole: 'architect',
    description: 'Thẩm định hiệu năng, khóa Allowed/Forbidden Files và xuất 02-tech-spec.md.',
    deliverables: ['02-tech-spec.md', '01b-debate-log.md'],
    aliases: ['architect', 'architect a', 'architect b'],
  },
  {
    id: 'dev',
    label: 'Full-stack Dev',
    roleSkill: 'role-dev',
    department: 'Tech',
    baseRole: 'dev',
    description: 'Triển khai mã nguồn đúng Scope Lock và khắc phục defect theo TDD.',
    deliverables: ['Source code', '02b-dev-handoff.md'],
    aliases: ['dev', 'developer', 'dev 1', 'dev 2', 'dev 3'],
  },
  {
    id: 'reviewer',
    label: 'Code Reviewer',
    roleSkill: 'role-reviewer',
    department: 'Tech',
    baseRole: 'reviewer',
    description: 'Kiểm duyệt đối kháng 3 góc trên git diff trong Context Sạch.',
    deliverables: ['03-review-report.md'],
    aliases: ['reviewer', 'code reviewer', 'reviewer ①', 'reviewer ②', 'reviewer ③'],
  },
  {
    id: 'tester',
    label: 'Tester (QA/QC)',
    roleSkill: 'role-tester',
    department: 'Tech',
    baseRole: 'tester',
    description: 'Thiết kế Test-First từ AC, chạy Pre-Flight & nghiệm thu kèm Exit Code.',
    deliverables: ['04-test-report.md', 'regression-tc.md'],
    aliases: ['tester', 'qa'],
  },
  {
    id: 'devops',
    label: 'DevOps / SRE',
    roleSkill: 'role-devops',
    department: 'Tech',
    baseRole: 'dev',
    description: 'Thiết kế CI/CD, observability & rollback runbook (cấm tự build/deploy/git write).',
    deliverables: ['CI/CD runbook', 'Infra checklist'],
    aliases: ['devops', 'sre'],
  },
  {
    id: 'docs',
    label: 'Docs / Technical Writer',
    roleSkill: 'role-docs',
    department: 'Tech',
    baseRole: 'dev',
    description: 'Đồng bộ README, tài liệu API & CLI khớp 100% mã nguồn thực tế.',
    deliverables: ['README.md', 'Runbook & API docs'],
    aliases: ['docs', 'technical writer'],
  },
  {
    id: 'systematic-debugging',
    label: 'Systematic Debugging',
    roleSkill: 'systematic-debugging',
    department: 'Tech',
    baseRole: 'dev',
    description: 'Điều tra gốc rễ 4 pha và dừng đặt lại kiến trúc sau 3 lần vá thất bại.',
    deliverables: ['Root-cause analysis'],
    aliases: ['systematic-debugging', 'debug'],
  },
  {
    id: 'creative-director',
    label: 'Creative Director',
    roleSkill: 'role-creative-director',
    department: 'Creative',
    baseRole: 'architect',
    description: 'Định hướng Big Idea, Brand Voice và giám sát chất lượng Khối Creative.',
    deliverables: ['creative-brief.md', 'brand-bible.md'],
    aliases: ['creative director', 'giám đốc sáng tạo'],
  },
  {
    id: 'writer',
    label: 'Writer / Scriptwriter',
    roleSkill: 'role-writer',
    department: 'Creative',
    baseRole: 'dev',
    description: 'Sáng tác kịch bản, lời thoại và copy đúng mạch truyện & Brand Voice.',
    deliverables: ['script-copy.md', 'story-bible.md'],
    aliases: ['writer', 'biên kịch', 'copywriter'],
  },
  {
    id: 'video-producer',
    label: 'Video Producer',
    roleSkill: 'role-video-producer',
    department: 'Creative',
    baseRole: 'dev',
    description: 'Thiết kế Storyboard & Shot List chuẩn Timecode, Safe-Zone và -14 LUFS.',
    deliverables: ['video-storyboard.md'],
    aliases: ['video producer'],
  },
  {
    id: 'designer',
    label: 'UI/UX & Visual Designer',
    roleSkill: 'role-designer',
    department: 'Creative',
    baseRole: 'dev',
    description: 'Đặc tả layout, hierarchy, asset và kiểm tra tương phản WCAG AA.',
    deliverables: ['design-spec.md'],
    aliases: ['designer', 'thiết kế'],
  },
  {
    id: 'critic',
    label: 'Creative Critic (QA)',
    roleSkill: 'role-critic',
    department: 'Creative',
    baseRole: 'reviewer',
    description: 'Kiểm duyệt đối kháng Creative/Non-Code theo Rubric 5 tiêu chí trong Context Sạch.',
    deliverables: ['Rubric 5 tiêu chí', 'Báo cáo kiểm duyệt'],
    aliases: ['critic'],
  },
  {
    id: 'pm',
    label: 'Product Manager (PM)',
    roleSkill: 'role-pm',
    department: 'Business',
    baseRole: 'ba',
    description: 'Định hình bài toán, ưu tiên P0/P1/P2, KPI và điều phối 00-master-brief.md.',
    deliverables: ['00-master-brief.md', 'pm-brief.md'],
    aliases: ['pm', 'product manager'],
  },
  {
    id: 'researcher',
    label: 'Market Researcher',
    roleSkill: 'role-researcher',
    department: 'Business',
    baseRole: 'ba',
    description: 'Khảo sát dữ liệu thực chứng tách bạch [Fact] có nguồn với [Suy luận].',
    deliverables: ['research-report.md'],
    aliases: ['researcher', 'market researcher'],
  },
  {
    id: 'marketer',
    label: 'Growth Marketer',
    roleSkill: 'role-marketer',
    department: 'Business',
    baseRole: 'dev',
    description: 'Thiết kế chiến lược GTM, phễu chuyển đổi, KPI/CTA và thử nghiệm A/B.',
    deliverables: ['marketing-plan.md'],
    aliases: ['marketer', 'growth marketer'],
  },
  {
    id: 'council-debate',
    label: 'Council Debate (Hội đồng #council)',
    roleSkill: 'council-debate',
    department: 'Mixed',
    baseRole: 'ba',
    description: 'Hội đồng Cấp 2 (Diverge -> Red-Team -> Mitigate -> Synthesis) trần cứng 3 lượt.',
    deliverables: ['01c-council-synthesis.md', '01b-debate-log.md'],
    aliases: ['moderator', 'coo', 'chủ trì', 'góc a', 'góc b', 'risk auditor', 'red-team'],
  },
];

export function normalizeDepartment(raw?: string): OrgDepartmentId {
  const val = (raw ?? '').trim().toLowerCase();
  if (val.includes('creative')) return 'Creative';
  if (val.includes('business') || val.includes('marketing')) return 'Business';
  if (val.includes('mixed') || val.includes('liên phòng ban')) return 'Mixed';
  return 'Tech';
}

const ORG_ALIAS_MATCHERS: ReadonlyArray<{
  id: string;
  aliases: ReadonlyArray<{ exact: string; pattern: RegExp }>;
}> = ORG_ROSTER.map((member) => ({
  id: member.id,
  aliases: member.aliases.map((alias) => {
    const exact = alias.toLowerCase();
    const escaped = exact.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return {
      exact,
      pattern: new RegExp(`(?:^|[^\\p{L}\\p{N}_])${escaped}(?=$|[^\\p{L}\\p{N}_])`, 'iu'),
    };
  }),
}));

export function deriveActiveOrgMemberIds(task: TaskSnapshot | null): Set<string> {
  const active = new Set<string>();
  if (!task || task.stage === 'IDLE') return active;

  active.add(task.activeRole);
  if (task.documents.council_synthesis?.exists) {
    active.add('council-debate');
  }
  for (const msg of task.debateMessages) {
    const label = (msg.speakerLabel ?? msg.role).trim().toLowerCase();
    for (const entry of ORG_ALIAS_MATCHERS) {
      if (
        entry.aliases.some(
          ({ exact, pattern }) => label === exact || pattern.test(label)
        )
      ) {
        active.add(entry.id);
      }
    }
  }
  return active;
}
