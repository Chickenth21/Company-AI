// @vitest-environment node
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ALL_17_SKILLS,
  EXPANDED_9_SKILLS,
  LOCKED_SECTION_6_CRITIC,
  LOCKED_SECTION_6_REVIEWER,
  LOCKED_SECTION_6_TESTER,
  NONCODE_GATE_PATH,
  REPO_ROOT,
  STAGING_SYNC_DIR,
  TECH_5_SKILLS,
  VISUALIZER_ROOT,
  assertStaticLockedVisualizerFiles,
  assertZeroExternalDeps,
  cleanupTempDirs,
  extractSection6,
  makeTempDir,
  normalizeNewlines,
  readUtf8,
  runNodeScript,
  sha256,
  utf8Bytes,
} from './helpers/governanceFixtures';

const SIGNATURE_DOMAIN_KEYWORDS: Record<(typeof ALL_17_SKILLS)[number], RegExp[]> = {
  'role-researcher': [/Decision-Backwards/i, /Tier\s*1/i, /Triangulation/i, /Disconfirming|phản chứng/i, /Confidence/i, /So What/i],
  'role-marketer': [/\bICP\b/i, /\bAARRR\b/i, /\bCAC\b/i, /\bLTV\b/i, /Experiment Card|\bMDE\b/i, /Objection/i],
  'role-pm': [/\bJTBD\b/i, /\bRICE\b/i, /Cost[- ]of[- ]Delay/i, /Guardrail/i, /Opportunity-Solution Tree|\bRAT\b/i],
  'role-creative-director': [/3-Territory|3\s*vùng/i, /Emotional Arc/i, /Visual Language/i, /Anti-AI-Slop/i],
  'role-writer': [/\bPAS\b/i, /\bAIDA\b/i, /StoryBrand|3-Act/i, /\bWPM\b/i, /Show Don't Tell/i, /Hook Variants|biến thể Hook/i],
  'role-video-producer': [/Retention Curve/i, /Pattern Interrupt/i, /J-cut|L-cut/i, /-14\s*LUFS/i, /Safe-Zone/i],
  'role-designer': [/8pt\s*Grid/i, /Focus-Visible/i, /reduced-motion/i, /WCAG\s*AA|4\.5:1/i, /Hick|Fitts/i],
  'role-critic': [/Sub-Rubric/i, /AI-Slop/i, /Severity Calibration|Blocker.*Major.*Minor/i],
  'role-devops': [/\bSLI\b/i, /\bSLO\b/i, /Error Budget/i, /Four Golden Signals/i, /non-root/i, /\bRTO\b.*\bRPO\b|\bRTO\/RPO\b/i],
  'role-docs': [/Di[áa]taxis/i, /Tutorial/i, /How-to/i, /Reference/i, /Explanation/i, /Troubleshooting/i],
  'role-ba': [/State Transition/i, /\bNFR\b/i, /7-Axis|7\s*trục biên/i, /\bMECE\b/i],
  'role-architect': [/\bADR\b/i, /\bFMEA\b/i, /\bSTRIDE\b/i, /Backward-Compat|tương thích ngược/i, /Complexity Budget/i],
  'role-dev': [/Trust Boundary/i, /Object\.hasOwn/i, /dispose/i, /Minimal Diff/i, /silent catch/i],
  'role-reviewer': [/\bOWASP\b/i, /\bTOCTOU\b/i, /Mock Compat|contract/i, /Remount/i, /Complexity/i],
  'role-tester': [/Equivalence Partitioning/i, /Boundary Value Analysis/i, /State-Transition|Pairwise/i, /Mutation|Tautological/i],
  'systematic-debugging': [/Competing Hypotheses/i, /git bisect|Binary/i, /\bMRE\b/i, /Blast Radius/i],
  'council-debate': [/Steelman/i, /Weighted Decision Matrix/i, /Pre-Mortem/i, /Reversal Trigger/i],
};

type EvaluateFn = (raw: string, options?: { filePath?: string; role?: string; strict?: boolean }) => Record<string, unknown>;
const tempDirs: string[] = [];

function countMarkdownTableDataRows(sectionText: string): number {
  let dataRows = 0;
  let seenSeparator = false;
  for (const rawLine of normalizeNewlines(sectionText).split('\n')) {
    const line = rawLine.trim();
    if (!line.startsWith('|')) { seenSeparator = false; continue; }
    if (/^\|[\s|:-]+\|$/.test(line)) { seenSeparator = true; continue; }
    if (seenSeparator && line.split('|').slice(1, -1).map((c) => c.trim()).filter(Boolean).length >= 2) dataRows += 1;
  }
  return dataRows;
}

function extractSectionByLetter(content: string, letter: 'A' | 'B' | 'C'): string {
  const normalized = normalizeNewlines(content);
  const match = new RegExp(`^##\\s*${letter}\\b[^\\n]*$`, 'im').exec(normalized);
  if (!match || match.index === undefined) return '';
  const start = match.index;
  const rest = normalized.slice(start + match[0].length);
  const nextHeading = /^##\s+/m.exec(rest);
  return nextHeading?.index !== undefined ? normalized.slice(start, start + match[0].length + nextHeading.index) : normalized.slice(start);
}

function evalOutcome(result: Record<string, unknown>): { ok: boolean; errors: string[] } {
  const errors = Array.isArray(result.errors) ? result.errors.map(String) : [];
  if (typeof result.ok === 'boolean') return { ok: result.ok, errors };
  if (typeof result.passed === 'boolean') return { ok: result.passed, errors };
  if (typeof result.valid === 'boolean') return { ok: result.valid, errors };
  return { ok: errors.length === 0, errors };
}

const SENIOR_DELIVERABLES: Record<string, string> = {
  research: [
    '# Báo Cáo Nghiên Cứu Thị Trường Quy Trình AI Doanh Nghiệp 2026',
    '## 1. Câu Hỏi Quyết Định & Phân Cấp Nguồn',
    '- Câu hỏi trọng tâm: Doanh nghiệp SME có sẵn sàng trả phí cho công cụ điều phối AI tự kiểm định hay không?',
    '- [Fact] Tier 1: 72% đội kỹ thuật ưu tiên quy trình kiểm định tự động trước khi merge ([Báo cáo DevOps 2026](https://example.com/devops-2026)).',
    '- [Fact] Tier 1: Chi phí sửa lỗi ở production cao gấp 6.4 lần so với phát hiện sớm ở khâu QA (Nguồn: Khảo sát 180 CTO Q4/2026).',
    '- [Suy luận] Tích hợp cổng kiểm định tự động giúp rút ngắn thời gian review thủ công và nâng độ tin cậy phát hành.',
    '## 2. Bằng Chứng Phản Chứng (Disconfirming Evidence) & Confidence',
    '- Phản chứng: 28% nhóm nhỏ dưới 5 người e ngại cấu hình phức tạp nếu gate chặn sai (Confidence: High).',
    '- Khoảng trống dữ liệu: Chưa có số liệu retention sau 90 ngày tại thị trường Đông Nam Á.',
    '## 3. So What & Hàm Ý Hành Động',
    '| Phát hiện | Nguồn | Hàm ý quyết định |',
    '| :--- | :--- | :--- |',
    '| 72% ưu tiên gate tự động | Tier 1 Report | Giữ chế độ strict làm tùy chọn opt-in theo role |',
    '| 28% lo ngại cấu hình rườm rà | Khảo sát CTO | Cung cấp preset mặc định 0-dep dễ dùng |',
  ].join('\n'),
  marketing: [
    '# Chiến Dịch Tăng Trưởng Sản Phẩm Kiểm Định AI Q1',
    '## 1. Định Vị ICP & Toán Đơn Vị (Unit Economics)',
    '- KPI chính: Đạt 1,200 lượt đăng ký dùng thử với tỷ lệ chuyển đổi CVR 14% trong 60 ngày.',
    '- Chỉ số kinh tế: CAC mục tiêu $45, LTV dự kiến $320 (tỷ lệ LTV/CAC 7.1x), ROAS 4.2x và thời gian hoàn vốn Payback 2.5 tháng.',
    '- CTA: Đăng ký kích hoạt bộ kiểm định miễn phí ngay hôm nay.',
    '## 2. Thử Nghiệm AARRR & Experiment Card',
    '- Giả thuyết A/B: Bổ sung minh họa lỗi thực tế trên landing page giúp tăng CVR thêm MDE +20% (điểm ICE 8.5).',
    '- Ngưỡng dừng (Kill/Scale): Dừng biến thể nếu CTR dưới 1.8% sau 2,000 lượt hiển thị; scale nếu CAC dưới $40.',
    '| Kênh AARRR | Mục tiêu lưu lượng | Ngân sách & CAC kỳ vọng |',
    '| :--- | :--- | :--- |',
    '| Technical Blog SEO | 12,000 lượt truy cập | $1,500 (CAC $28) |',
    '| LinkedIn DevLead Ads | 6,500 lượt nhấp | $3,000 (CAC $48) |',
  ].join('\n'),
  pm: [
    '# PRD: Cổng Kiểm Định Chuyên Sâu Cho Agent Sản Phẩm',
    '## 1. Problem & Jobs-To-Be-Done (JTBD)',
    '- Khi trưởng nhóm sản phẩm nhận báo cáo tự động từ AI, họ muốn phát hiện ngay tài liệu hời hợt để không tốn thời gian đọc lại và chỉnh sửa thủ công.',
    '- Độ ưu tiên RICE: Reach 400, Impact 3, Confidence 80%, Effort 2 tuần -> RICE = 480 (hạng P0).',
    '## 2. Out of Scope (Ngoài Phạm Vi)',
    '- Không tích hợp API trả phí bên ngoài và không thay đổi giao diện dashboard hiện tại trong pha này.',
    '## 3. Bộ Ba Chỉ Số (North Star & Guardrail)',
    '- North Star: Tỷ lệ tài liệu đạt chuẩn Senior ngay vòng 1 tăng từ 42% (Baseline) lên 85% (Mục tiêu).',
    '- Guardrail: Thời gian chạy cổng kiểm định trung bình giữ dưới 200ms và tỷ lệ báo lỗi giả dưới 3%.',
  ].join('\n'),
  design: [
    '# Design Spec: Bảng Điều Khiển Chất Lượng Deliverable',
    '## 1. Hệ Lưới 8pt Grid & Phân Cấp Thị Giác (Hierarchy)',
    '- Áp dụng hệ lưới 8pt Grid chuẩn hóa khoảng cách 8px, 16px, 24px cùng Focal Point tại thẻ trạng thái Pass/Fail chính giữa.',
    '- Breakpoint responsive: Desktop 1280px (12 cột), Tablet 768px (8 cột), Mobile 375px (4 cột).',
    '## 2. Độ Tương Phản WCAG AA & 8 Trạng Thái Tương Tác',
    '- Toàn bộ chữ nội dung trên nền sáng đạt tỷ lệ tương phản WCAG AA tối thiểu 4.5:1 (màu chữ chính #0F172A trên nền #FFFFFF).',
    '- Các trạng thái bắt buộc: Default, Hover, Focus-Visible (viền 2px), Disabled, Loading, Empty và Error kèm thông điệp khắc phục.',
  ].join('\n'),
  video: [
    '# Kịch Bản & Storyboard Video: Nâng Chuẩn Senior Trong 45 Giây',
    '## 1. Thông Số Kỹ Thuật & Âm Thanh',
    '- Khung hình Safe-Zone: 9:16 dọc (chừa lề trên 14%, lề dưới 20% cho UI mạng xã hội).',
    '- Âm thanh chuẩn phát hành: Tổng thể -14 LUFS, giọng đọc VO -6dB, nhạc nền BGM ducking -18dB kèm SFX chuyển cảnh.',
    '- Nhịp giữ chân: Chèn Pattern Interrupt mỗi 3-5 giây để tránh tụt retention.',
    '## 2. Shot List Chi Tiết',
    '| Timecode | Góc máy (Shot) | Hình ảnh & Hành động | Âm thanh (VO / SFX) |',
    '| :--- | :--- | :--- | :--- |',
    '| 00:00-00:04 | ECU | Cận cảnh màn hình báo FAIL đỏ rực | SFX whoosh + VO: Báo cáo hời hợt đang đốt thời gian của bạn |',
    '| 00:04-00:12 | MS | Nhân vật bật strict gate thấy kết quả xanh | VO nhịp 140 WPM + BGM nâng tông nhẹ |',
  ].join('\n'),
  writer: [
    '# Bài Viết Ra Mắt Chuẩn Kiểm Định Chuyên Gia',
    '## 1. Cấu Trúc PAS & Biến Thể Hook',
    '- Hook chính: Tại sao 70% tài liệu AI trông có vẻ dài nhưng lại vô dụng khi đưa vào triển khai thật?',
    '- Biến thể Hook 2: Đừng để vài dòng từ khóa đẹp mắt đánh lừa quy trình nghiệm thu của đội ngũ.',
    '- Framework áp dụng: PAS (Problem - Agitate - Solve) với nhịp đọc chuẩn 135 WPM (khoảng 135 từ/phút, thời lượng đọc 45 giây).',
    '## 2. Nội Dung Triển Khai & Payoff CTA',
    '- Thay vì liệt kê sáo rỗng, mỗi đoạn văn phải gắn với hành động cụ thể, số liệu kiểm chứng và ví dụ trực quan cho người đọc.',
    '- CTA chốt bài: Tải ngay checklist kiểm tra 6 bước để loại bỏ bản thảo đối phó trước khi gửi cho khách hàng.',
  ].join('\n'),
};

afterEach(() => cleanupTempDirs(tempDirs));

describe('Kiểm Toán & Nâng Cấp Chuẩn Chuyên Gia 17 Agent (AC-01..AC-06)', () => {
  it('AC-01: Hồ sơ kiểm toán .agents/qa/agent-competency-audit.md đủ 17/17 agent, sạch placeholder và thang điểm /10', () => {
    const auditPath = path.join(REPO_ROOT, '.agents', 'qa', 'agent-competency-audit.md');
    expect(fsSync.existsSync(auditPath)).toBe(true);
    const content = readUtf8(auditPath);
    expect(content).not.toMatch(/\b(?:TBD|TODO|FIXME)\b/);
    expect(content).toContain('/10');
    for (const pat of [/PML/, /ĐSĐR/, /CLHH/, /TKQA/, /PHLK/]) expect(content).toMatch(pat);
    for (const skill of ALL_17_SKILLS) expect(content, `Thiếu ${skill} trong agent-competency-audit.md`).toContain(skill);
  });

  it('AC-02: Tầng 1 SKILL.md (17/17 tham chiếu playbook, 9 skill 2400–3800B, giữ nguyên văn ## 6 & cấm role-devops)', () => {
    for (const skill of ALL_17_SKILLS) {
      const skillPath = path.join(REPO_ROOT, '.agents', 'skills', skill, 'SKILL.md');
      expect(fsSync.existsSync(skillPath), `Thiếu ${skillPath}`).toBe(true);
      expect(readUtf8(skillPath), `${skill}/SKILL.md chưa tham chiếu references/playbook.md`).toContain('references/playbook.md');
    }
    for (const skill of EXPANDED_9_SKILLS) {
      const src = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', skill, 'SKILL.md'));
      const bytes = utf8Bytes(src);
      expect(bytes, `${skill} bytes=${bytes} ngoài [2400, 3800]`).toBeGreaterThanOrEqual(2400);
      expect(bytes, `${skill} bytes=${bytes} ngoài [2400, 3800]`).toBeLessThanOrEqual(3800);
      expect(src).toMatch(/Output Template|Định Dạng Output|Mẫu Output/i);
      expect(src).toMatch(/Handoff|Bàn Giao|role-critic|noncode-gate|verify-task-gate/i);
      expect(src).toMatch(/Điều Cấm|Cấm|CẤM/i);
    }

    expect(extractSection6(readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-reviewer', 'SKILL.md')))).toBe(LOCKED_SECTION_6_REVIEWER);
    expect(extractSection6(readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-tester', 'SKILL.md')))).toBe(LOCKED_SECTION_6_TESTER);
    expect(extractSection6(readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-critic', 'SKILL.md')))).toBe(LOCKED_SECTION_6_CRITIC);

    const devopsSrc = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-devops', 'SKILL.md'));
    for (const pat of [/build production|npm run build/i, /deploy/i, /git commit|git push|git merge/i, /\.env/]) expect(devopsSrc).toMatch(pat);

    for (const techSkill of TECH_5_SKILLS) {
      const src = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', techSkill, 'SKILL.md'));
      expect(src).toMatch(/No-Bug-Twice|Regression\s*TC|regression-tc\.md/i);
      expect(src).toMatch(/3\s*lượt|BEST AVAILABLE 3\/3/i);
      expect(src).toMatch(/doall-playbook\.md|verify-task-gate\.mjs|Pre-Flight|Test-First/i);
    }

    const councilSrc = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'council-debate', 'SKILL.md'));
    expect(utf8Bytes(councilSrc)).toBeGreaterThan(1500);
    for (const pat of [/Diverge/i, /Red-Team|Pre-Mortem/i, /Mitigate/i, /Clean Synthesis/i]) expect(councilSrc).toMatch(pat);
    expect(councilSrc).toContain('01c-council-synthesis.md');
    expect(councilSrc).toContain('[CHỐT TẠM — BEST AVAILABLE 3/3]');
  });

  it('AC-03: Tầng 2 (17/17 references/playbook.md >= 1,800B, sạch placeholder, đủ 3 phần A/B/C & từ khóa đặc thù từng nghề)', () => {
    for (const skill of ALL_17_SKILLS) {
      const playbookPath = path.join(REPO_ROOT, '.agents', 'skills', skill, 'references', 'playbook.md');
      expect(fsSync.existsSync(playbookPath), `Thiếu ${playbookPath}`).toBe(true);
      const content = readUtf8(playbookPath);
      const bytes = utf8Bytes(content);
      expect(bytes, `${skill}/references/playbook.md (${bytes}B) < 1800B`).toBeGreaterThanOrEqual(1800);
      expect(content, `${skill}/references/playbook.md còn placeholder`).not.toMatch(/\b(?:TBD|TODO|FIXME)\b/);

      const [secA, secB, secC] = (['A', 'B', 'C'] as const).map((l) => extractSectionByLetter(content, l));
      expect(secA.length, `${skill} thiếu mục ## A`).toBeGreaterThan(50);
      expect(secB.length, `${skill} thiếu mục ## B`).toBeGreaterThan(50);
      expect(secC.length, `${skill} thiếu mục ## C`).toBeGreaterThan(50);

      const tableRows = countMarkdownTableDataRows(secB);
      expect(tableRows, `${skill} mục ## B cần >= 3 hàng dữ liệu (hiện có ${tableRows})`).toBeGreaterThanOrEqual(3);
      const checkboxes = secC.match(/^\s*-\s*\[[ xX]\]\s+\S/gm) ?? [];
      expect(checkboxes.length, `${skill} mục ## C cần >= 6 checkbox (hiện có ${checkboxes.length})`).toBeGreaterThanOrEqual(6);
      for (const kwRegex of SIGNATURE_DOMAIN_KEYWORDS[skill]) {
        expect(content, `${skill}/references/playbook.md thiếu từ khóa chuyên môn ${kwRegex}`).toMatch(kwRegex);
      }
    }
  });

  it('AC-04: noncode-gate.mjs (0-dep, mặc định tương thích ngược, --strict & --role 6 nghề, bypass fence, --task & invalid role)', async () => {
    expect(fsSync.existsSync(NONCODE_GATE_PATH)).toBe(true);
    assertZeroExternalDeps(NONCODE_GATE_PATH);
    const mod = (await import(/* @vite-ignore */ NONCODE_GATE_PATH)) as Record<string, unknown>;
    expect(mod.VALID_ROLES).toEqual(['research', 'marketing', 'pm', 'design', 'video', 'writer']);
    for (const fnName of ['stripNonProse', 'extractMeaningfulTables', 'inferRole', 'evaluateDeliverable']) {
      expect(typeof mod[fnName]).toBe('function');
    }
    const stripNonProse = mod.stripNonProse as (md: string) => string;
    const extractMeaningfulTables = mod.extractMeaningfulTables as (prose: string) => unknown[];
    const inferRole = mod.inferRole as (fp: string, prose: string) => string;
    const evaluateDeliverable = mod.evaluateDeliverable as EvaluateFn;

    const stripped = stripNonProse('# Tiêu đề thật\n<!-- [Fact] hidden comment -->\n````markdown\n```\n[Fact] code block bypass\n```\n````\n~~~text\nTODO inside tilde fence\n~~~\nNội dung prose sạch.');
    expect(stripped).toContain('Nội dung prose sạch.');
    expect(stripped).not.toContain('hidden comment');
    expect(stripped).not.toContain('code block bypass');
    expect(stripped).not.toContain('TODO inside tilde fence');

    expect(extractMeaningfulTables('| Cột 1 | Cột 2 |\n| :--- | :--- |\n| | |\n| `TBD` | **N/A** |\n| --- | ... |\n| Kênh SEO | 1,200 leads/tháng |').length).toBe(1);
    expect(extractMeaningfulTables('| A | B |\n| :--- | :--- |\n| | |\n| TBD | N/A |').length).toBe(0);

    expect(inferRole('video-kich-ban.md', '# Kịch bản Video')).toBe('video');
    expect(inferRole('article-copy.md', '# Bài viết Copywriting')).toBe('writer');
    expect(inferRole('market-research.md', '# Báo cáo')).toBe('research');

    const legacyResearch = '# Báo cáo Nghiên cứu\n## Dữ kiện\n- [Fact] 80% người dùng mobile (Nguồn: Report 2026).\n- [Suy luận] Ưu tiên dọc.\n';
    expect(evalOutcome(evaluateDeliverable(legacyResearch, { filePath: 'research-ok.md' })).ok).toBe(true);

    const researchBypass = '# Báo cáo Nghiên cứu\nĐoạn văn ngắn mở đầu chưa đủ chiều sâu chuyên môn nghiên cứu thực tế.\n```markdown\n- [Fact] 80% dùng mobile (https://example.com)\n- [Fact] 60% trả phí (Nguồn: Khảo sát 2026)\n- [Suy luận] Tỷ lệ chuyển đổi tăng.\n- Phản chứng: Confidence High. So What: Triển khai ngay.\n```';
    expect(evalOutcome(evaluateDeliverable(researchBypass, { strict: true, role: 'research' })).ok).toBe(false);

    const shallowCases: Record<string, string> = {
      research: '# Nghiên cứu\n- [Fact] Số liệu đơn lẻ.\n- [Suy luận] Kết luận vội.\n',
      marketing: '# Kế hoạch Marketing\n- KPI: 500 leads.\n- CTA: Đăng ký ngay.\n',
      pm: '# PRD Tính năng\nNgười dùng cần báo cáo nhanh hơn trong quy trình làm việc hàng ngày.\n',
      design: '# UI Design\nGiao diện gồm một nút bấm màu xanh ở giữa màn hình chính của trang web.\n',
      video: '# Shot List Video\n| Timecode | Shot | Hình ảnh | Âm thanh |\n| :--- | :--- | :--- | :--- |\n| | | | |\n',
      writer: '# Kịch bản Copy\nSản phẩm này rất tuyệt vời và hữu ích cho mọi người dùng hiện nay trên toàn quốc.\n',
    };
    for (const [role, content] of Object.entries(shallowCases)) {
      expect(evalOutcome(evaluateDeliverable(content, { strict: true, role })).ok, `Shallow ${role} phải FAIL ở --strict`).toBe(false);
    }
    for (const role of ['research', 'marketing', 'pm', 'design', 'video', 'writer']) {
      const res = evaluateDeliverable(SENIOR_DELIVERABLES[role], { strict: true, role });
      expect(evalOutcome(res).ok, `Senior ${role} bị FAIL: ${evalOutcome(res).errors.join(' | ')}`).toBe(true);
    }

    const tmpDir = await makeTempDir(tempDirs, 'noncode-strict-');
    const shallowFile = path.join(tmpDir, 'research-shallow.md');
    await fs.writeFile(shallowFile, shallowCases.research, 'utf8');

    const invalidRoleCli = runNodeScript(NONCODE_GATE_PATH, ['--strict', '--role', 'unknown-role', '--file', shallowFile]);
    expect(invalidRoleCli.status).toBe(1);
    expect(`${invalidRoleCli.stderr}\n${invalidRoleCli.stdout}`).toMatch(/research.*marketing/i);
    expect(runNodeScript(NONCODE_GATE_PATH, ['--strict', '--role', 'research', '--file', shallowFile]).status).toBe(1);

    const taskDir = path.join(tmpDir, 'task-strict');
    await fs.mkdir(taskDir, { recursive: true });
    for (const sysFile of ['status.md', '00-master-brief.md', '01-brd.md', '01b-debate-log.md', '01c-council-synthesis.md', '02-tech-spec.md', '02b-dev-handoff.md', '03-review-report.md', '04-test-report.md', '05-escalation-report.md']) {
      await fs.writeFile(path.join(taskDir, sysFile), '# System File\nTBD placeholder\n', 'utf8');
    }
    await fs.writeFile(path.join(taskDir, 'research-deliverable.md'), SENIOR_DELIVERABLES.research, 'utf8');
    await fs.writeFile(
      path.join(taskDir, '03-critic-report.md'),
      '# Critic Report — Vòng 1/3\n- **Kết luận:** `PASS`\n## Rubric 5 Tiêu Chí\n1. Nhất quán Brand/Story Bible: PASS\n2. Độ rõ ràng thông điệp & Hook: PASS\n3. Tính chính xác sự thật/Fact: PASS\n4. Khả thi triển khai/CTA: PASS\n5. Tuân thủ phạm vi/Brief: PASS\n## Dẫn Chứng\n- Mục 1: Đủ 2 nguồn Tier 1 có link thực.\n- Mục 2: Có bằng chứng phản chứng và Confidence High.\n- Mục 3: Bảng So What rõ quyết định sản phẩm.\n',
      'utf8'
    );
    const taskStrictCli = runNodeScript(NONCODE_GATE_PATH, ['--strict', '--task', taskDir]);
    expect(taskStrictCli.status, taskStrictCli.stderr).toBe(0);

    const legacyOkFile = path.join(tmpDir, 'research-ok.md');
    await fs.writeFile(legacyOkFile, legacyResearch, 'utf8');
    expect(runNodeScript(NONCODE_GATE_PATH, ['--file', legacyOkFile]).status).toBe(0);
  });

  it('AC-05: Đồng bộ 34/34 files SHA256 giữa .agents/skills/ và scratch/ai-company-global-sync/skills/ (plugin.json = 2.1.0)', () => {
    const pluginJsonPath = path.join(STAGING_SYNC_DIR, 'plugin.json');
    expect(fsSync.existsSync(pluginJsonPath)).toBe(true);
    expect((JSON.parse(readUtf8(pluginJsonPath)) as { version?: string }).version).toBe('2.1.0');

    for (const skill of ALL_17_SKILLS) {
      const wsSkill = path.join(REPO_ROOT, '.agents', 'skills', skill, 'SKILL.md');
      const syncSkill = path.join(STAGING_SYNC_DIR, 'skills', skill, 'SKILL.md');
      const wsPlaybook = path.join(REPO_ROOT, '.agents', 'skills', skill, 'references', 'playbook.md');
      const syncPlaybook = path.join(STAGING_SYNC_DIR, 'skills', skill, 'references', 'playbook.md');
      for (const p of [wsSkill, syncSkill, wsPlaybook, syncPlaybook]) expect(fsSync.existsSync(p), `Thiếu ${p}`).toBe(true);
      expect(sha256(syncSkill), `SHA256 mismatch SKILL.md cho ${skill}`).toBe(sha256(wsSkill));
      expect(sha256(syncPlaybook), `SHA256 mismatch playbook.md cho ${skill}`).toBe(sha256(wsPlaybook));
    }
  });

  it('AC-06: Khóa tĩnh Vùng Cấm (officeLayout.ts, tokens.css, package.json, AGENTS.md <= 10,500B)', () => {
    const officeLayout = readUtf8(path.join(VISUALIZER_ROOT, 'src', 'scene', 'officeLayout.ts'));
    expect(officeLayout).toContain('OFFICE_ROOMS');
    expect(officeLayout).toContain("id: 'executive'");
    expect(officeLayout).toContain("roles: ['ba', 'architect']");
    assertStaticLockedVisualizerFiles();
    expect(utf8Bytes(readUtf8(path.join(REPO_ROOT, 'AGENTS.md')))).toBeLessThanOrEqual(10500);
  });
});
