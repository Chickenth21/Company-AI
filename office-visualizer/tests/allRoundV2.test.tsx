import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { spawnSync } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseDebateMarkdown } from '../server/debateParser';
import { parseStatusMarkdown } from '../server/statusParser';
import { loadTaskBySlug } from '../server/tasksService';
import { InspectorPanel } from '../src/components/InspectorPanel';
import { LiveStatusHud } from '../src/components/LiveStatusHud';
import { buildDemoTaskSnapshot } from '../src/demo/demoScenarios';
import { CAMERA_PRESETS, OFFICE_ROOMS, ROLE_STATIONS } from '../src/scene/officeLayout';
import { deriveExtendedStaff } from '../src/scene/staffRoster';
import type { AgentRoleId, DocumentKey, TaskSnapshot } from '../src/types/office';
import {
  GLOBAL_PLUGIN_DIR,
  REPO_ROOT,
  TECH_5_SKILLS,
  VISUALIZER_ROOT,
  assertAgentsCoreKeywords,
  cleanupTempDirs,
  makeTempDir,
  readUtf8,
  runHookInVm,
  utf8Bytes,
} from './helpers/governanceFixtures';
import { makeDoc, makeTask } from './helpers/taskFixtures';

const STAGING_HOOK = path.join(REPO_ROOT, '.agents', 'hooks-staging', 'check-task-flag.cjs');
const GLOBAL_HOOK = path.join(GLOBAL_PLUGIN_DIR, 'hooks', 'check-task-flag.cjs');
const tempDirs: string[] = [];

function runHook(hookPath: string, stdinPayload: string) {
  const res = spawnSync(process.execPath, [hookPath], { input: stdinPayload, encoding: 'utf8', timeout: 5000 });
  return { status: res.status, stdout: (res.stdout ?? '').trim(), stderr: (res.stderr ?? '').trim() };
}

function makeCoreTask(overrides: Partial<TaskSnapshot> = {}): TaskSnapshot {
  return makeTask({
    slug: '2026-12-18-v2-sample',
    title: 'Công ty Toàn năng v2 Sample',
    debateParticipants: [],
    debateResolved: false,
    updatedAt: '2026-12-18T10:00:00.000Z',
    contentHash: 'v2-hash-1',
    documents: {
      ...makeTask().documents,
      status: makeDoc('status', 'status.md', true, '- **Task:** `Sample`\n- **Trạng thái hiện tại:** `DEV`\n', '2026-12-18T10:00:00.000Z'),
    },
    ...overrides,
  });
}

const INSPECTOR_BASE_PROPS = {
  selectedRole: 'architect' as const,
  onSelectDocKey: vi.fn(),
  onChangeTab: vi.fn(),
  meetingRoles: [] as AgentRoleId[],
  replayPhase: 'idle' as const,
  replayIndex: 0,
  replayPaused: false,
  onStartReplay: vi.fn(),
  onToggleReplayPause: vi.fn(),
  onStopReplay: vi.fn(),
  collapsed: false,
  onToggleCollapse: vi.fn(),
};

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await cleanupTempDirs(tempDirs);
});

describe('Công Ty AI Toàn Năng v2 — Test-First Suite (AC-01 .. AC-08)', () => {
  it('AC-01: AGENTS.md (< 16,384 bytes UTF-8) giữ lõi quy trình và bổ sung COO Auto-Router, Trần 3 lượt, #council, Regression TC', () => {
    const wsAgentsPath = path.join(REPO_ROOT, 'AGENTS.md');
    expect(fsSync.existsSync(wsAgentsPath)).toBe(true);
    const assertAgentsV2 = (content: string) => {
      expect(utf8Bytes(content)).toBeLessThan(16384);
      assertAgentsCoreKeywords(content);
    };
    assertAgentsV2(readUtf8(wsAgentsPath));

    const scratchGlobalAgents = path.join(REPO_ROOT, 'scratch', 'ai-company-global-sync', 'rules', 'AGENTS.md');
    if (fsSync.existsSync(scratchGlobalAgents)) {
      assertAgentsV2(readUtf8(scratchGlobalAgents));
    } else if (!fsSync.existsSync(STAGING_HOOK) && fsSync.existsSync(GLOBAL_PLUGIN_DIR)) {
      const globalAgentsPath = path.join(GLOBAL_PLUGIN_DIR, 'rules', 'AGENTS.md');
      expect(fsSync.existsSync(globalAgentsPath)).toBe(true);
      assertAgentsV2(readUtf8(globalAgentsPath));
    }
  });

  it('AC-02: council-debate, context templates, regression-tc.md và 5 Tech skills giữ Mẫu Prompt Điều Phối + thêm No-Bug-Twice & 3 lượt', () => {
    const councilSkillPath = path.join(REPO_ROOT, '.agents', 'skills', 'council-debate', 'SKILL.md');
    const brandBiblePath = path.join(REPO_ROOT, '.agents', 'context', '_template', 'brand-bible.md');
    const storyBiblePath = path.join(REPO_ROOT, '.agents', 'context', '_template', 'story-bible.md');
    const regressionTcPath = path.join(REPO_ROOT, '.agents', 'qa', 'regression-tc.md');
    for (const p of [councilSkillPath, brandBiblePath, storyBiblePath, regressionTcPath]) expect(fsSync.existsSync(p)).toBe(true);

    const councilContent = readUtf8(councilSkillPath);
    expect(councilContent).toMatch(/^---\s*[\r\n]+name:\s*council-debate/m);
    for (const pat of [/Diverge/i, /Red-Team|Pre-Mortem/i, /Mitigate/i, /Clean Synthesis/i, /3\s*lượt/i]) expect(councilContent).toMatch(pat);
    expect(councilContent).toContain('01c-council-synthesis.md');
    expect(councilContent).toContain('[CHỐT TẠM — BEST AVAILABLE 3/3]');

    expect(readUtf8(brandBiblePath).trim().length).toBeGreaterThan(40);
    expect(readUtf8(storyBiblePath).trim().length).toBeGreaterThan(40);
    expect(readUtf8(regressionTcPath)).toMatch(/No-Bug-Twice|Regression/i);

    for (const roleDir of TECH_5_SKILLS) {
      const skillPath = path.join(REPO_ROOT, '.agents', 'skills', roleDir, 'SKILL.md');
      expect(fsSync.existsSync(skillPath)).toBe(true);
      const skillContent = readUtf8(skillPath);
      expect(skillContent).toMatch(/No-Bug-Twice|Regression\s*TC|regression-tc\.md/i);
      expect(skillContent).toMatch(/3\s*lượt|BEST AVAILABLE 3\/3/i);
    }

    const revContent = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-reviewer', 'SKILL.md'));
    expect(revContent).toContain('## 6. Mẫu Prompt Điều Phối Cố Định');
    expect(revContent).toContain('TUYỆT ĐỐI CẤM đọc `02b-dev-handoff.md`');
    expect(revContent).toContain('`git status -u`/`git diff`');

    const testerContent = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-tester', 'SKILL.md'));
    expect(testerContent).toContain('## 6. Mẫu Prompt Điều Phối Cố Định');
    expect(testerContent).toContain('TUYỆT ĐỐI CẤM đọc `02b-dev-handoff.md` và `03-review-report.md`');
    expect(testerContent).toContain('`git status -u`/`git diff`');
  });

  it('AC-03: Hook check-task-flag.cjs nhận diện #council, giữ precedence #doall/#do/#council, chặn boundary xấu và fail-open', () => {
    const hookPath = fsSync.existsSync(STAGING_HOOK) ? STAGING_HOOK : GLOBAL_HOOK;
    expect(fsSync.existsSync(hookPath)).toBe(true);
    const hookSource = readUtf8(hookPath);

    const cliCouncil = runHook(hookPath, JSON.stringify({ invocationNum: 1, lastUserInput: '#council phân tích rủi ro kiến trúc' }));
    expect(cliCouncil.status).toBe(0);
    expect(cliCouncil.stdout).toContain('#council');

    const parseMsg = (text: string): string => {
      const res = runHookInVm(hookSource, JSON.stringify({ invocationNum: 1, lastUserInput: text }));
      expect(res.status).toBe(0);
      return res.parsedMessage;
    };
    const expectFailOpen = (rawInput: string) => {
      const res = runHookInVm(hookSource, rawInput);
      expect(res.status).toBe(0);
      expect(res.stdout).toBe('{}');
    };

    for (const input of ['#council phân tích rủi ro kiến trúc', '(#council) đánh giá phương án', '[#council] quyết định chiến lược', 'chạy `#council` ngay', '"#council" họp hội đồng.']) {
      const msg = parseMsg(input);
      expect(msg.length).toBeGreaterThan(0);
      expect(msg).toMatch(/#council/i);
      expect(msg).toMatch(/council-debate|01c-council-synthesis\.md|Hội đồng/i);
    }

    const doAllCouncilMsg = parseMsg('#doall #council thiết kế hệ thống');
    expect(doAllCouncilMsg).toContain('#doall');
    expect(doAllCouncilMsg).toMatch(/#council/i);

    const doCouncilMsg = parseMsg('#do #council đánh giá phương án');
    expect(doCouncilMsg).toContain('#do/#task');
    expect(doCouncilMsg).toMatch(/#council/i);
    expect(doCouncilMsg).not.toContain('#doall');

    expect(parseMsg('#doall tối ưu module')).toContain('#doall');
    const doOnlyMsg = parseMsg('#do sửa bug nhỏ');
    expect(doOnlyMsg).toContain('#do/#task');
    expect(doOnlyMsg).not.toContain('#doall');

    for (const bad of [
      JSON.stringify({ invocationNum: 1, lastUserInput: 'abc#council test' }),
      JSON.stringify({ invocationNum: 1, lastUserInput: 'không chạy #council-test nhé' }),
      JSON.stringify({ invocationNum: 1, lastUserInput: 'xem https://x.com/#council trang này' }),
      JSON.stringify({ invocationNum: 1, lastUserInput: 'màu #fff hoặc #council123' }),
      JSON.stringify({ invocationNum: 2, lastUserInput: '#council lặp lại' }),
      '', '{invalid-json', JSON.stringify({ invocationNum: 1 }),
    ]) {
      expectFailOpen(bad);
    }
  });

  it('AC-04: Đủ 10 skill mới (role-devops có lệnh cấm an toàn), README.md v2 và _template/status.md có trường Khối / Đội hình', () => {
    const newRoles = ['role-creative-director', 'role-writer', 'role-video-producer', 'role-designer', 'role-critic', 'role-pm', 'role-researcher', 'role-marketer', 'role-devops', 'role-docs'] as const;
    for (const roleName of newRoles) {
      const skillPath = path.join(REPO_ROOT, '.agents', 'skills', roleName, 'SKILL.md');
      expect(fsSync.existsSync(skillPath)).toBe(true);
      const content = readUtf8(skillPath);
      expect(content).toMatch(new RegExp(`^---\\s*[\\r\\n]+name:\\s*${roleName}\\b`, 'm'));
      expect(content).toMatch(/^description:/m);
      expect(content).toMatch(/Điều Cấm|Cấm|CẤM/i);
    }

    const devopsContent = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-devops', 'SKILL.md'));
    for (const pat of [/build production|npm run build/i, /deploy/i, /git commit|git push|git merge/i, /\.env/]) expect(devopsContent).toMatch(pat);

    const readmePath = path.join(REPO_ROOT, 'README.md');
    expect(fsSync.existsSync(readmePath)).toBe(true);
    const readmeContent = readUtf8(readmePath);
    for (const pat of [/Toàn năng v2|4 Khối/i, /#council/i, /role-creative-director|Creative Director/i, /role-devops|DevOps/i]) expect(readmeContent).toMatch(pat);

    const templateStatus = readUtf8(path.join(REPO_ROOT, '.agents', 'tasks', '_template', 'status.md'));
    expect(templateStatus).toMatch(/-\s*\*\*Khối\s*\/\s*Đội\s*hình:\*\*/i);
    const parsedTemplate = parseStatusMarkdown(templateStatus, '2026-12-18-template-check') as ReturnType<typeof parseStatusMarkdown> & { department?: string };
    expect(parsedTemplate.parseWarnings).toHaveLength(0);
    expect(parsedTemplate.department).toBeUndefined();
  });

  it('AC-05: Bảo toàn test nền Visualizer — 5 phòng, 6 vai trò, 7 camera presets, không thêm package, không sửa tokens.css', () => {
    expect(OFFICE_ROOMS).toHaveLength(5);
    expect(ROLE_STATIONS).toHaveLength(6);
    expect(ROLE_STATIONS.map((r) => r.id)).toEqual(['ceo', 'ba', 'architect', 'dev', 'reviewer', 'tester']);
    expect(Object.keys(CAMERA_PRESETS).map(Number)).toEqual([0, 1, 2, 3, 4, 5, 6]);

    const pkg = JSON.parse(readUtf8(path.join(VISUALIZER_ROOT, 'package.json'))) as { dependencies: Record<string, string> };
    expect(Object.keys(pkg.dependencies).sort()).toEqual(['lucide-react', 'react', 'react-dom', 'react-markdown', 'remark-gfm', 'three']);
    expect(readUtf8(path.join(VISUALIZER_ROOT, 'src', 'styles', 'tokens.css'))).not.toMatch(/department|council/i);
  });

  it('AC-06: Tích hợp council_synthesis (01c-council-synthesis.md) trên tasksService, demoScenarios và InspectorPanel (tương thích ngược task cũ)', async () => {
    const tasksRoot = await makeTempDir(tempDirs, 'v2-council-tasks-');
    const newTaskDir = path.join(tasksRoot, '2026-12-18-council-yes');
    await fs.mkdir(newTaskDir, { recursive: true });
    await fs.writeFile(path.join(newTaskDir, 'status.md'), '- **Task:** `Council Task`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `ARCHITECT`\n- **Vòng kiểm định:** `0/3`\n', 'utf8');
    await fs.writeFile(path.join(newTaskDir, '01-brd.md'), '# BRD', 'utf8');
    await fs.writeFile(path.join(newTaskDir, '01b-debate-log.md'), '## Lượt 1\n- **[Góc A]** `Đề xuất`: Phương án A.\n- **[Moderator]** `Chốt` [ĐÃ CHỐT]: Thống nhất.\n', 'utf8');
    await fs.writeFile(path.join(newTaskDir, '01c-council-synthesis.md'), '# Council Synthesis\n\n## Quyết Định Cuối\nChọn giải pháp tối ưu.\n', 'utf8');

    const loadedWithCouncil = (await loadTaskBySlug(tasksRoot, '2026-12-18-council-yes')) as TaskSnapshot & { documents: TaskSnapshot['documents'] & { council_synthesis?: { key: string; fileName: string; exists: boolean; content: string } } } | null;
    expect(loadedWithCouncil).not.toBeNull();
    expect(loadedWithCouncil?.parseWarnings).toHaveLength(0);
    expect(loadedWithCouncil?.documents.council_synthesis).toMatchObject({ key: 'council_synthesis', fileName: '01c-council-synthesis.md', exists: true });
    expect(loadedWithCouncil?.documents.council_synthesis?.content).toContain('Council Synthesis');

    const oldTaskDir = path.join(tasksRoot, '2026-12-18-council-no');
    await fs.mkdir(oldTaskDir, { recursive: true });
    await fs.writeFile(path.join(oldTaskDir, 'status.md'), '- **Task:** `Legacy Task`\n- **Luồng:** `Fast Track`\n- **Trạng thái hiện tại:** `DONE`\n- **Vòng kiểm định:** `1/3`\n', 'utf8');

    const loadedLegacy = (await loadTaskBySlug(tasksRoot, '2026-12-18-council-no')) as typeof loadedWithCouncil;
    expect(loadedLegacy).not.toBeNull();
    expect(loadedLegacy?.parseWarnings).toHaveLength(0);
    expect(loadedLegacy?.documents.council_synthesis).toMatchObject({ key: 'council_synthesis', fileName: '01c-council-synthesis.md', exists: false, content: '' });

    const demoSnapshot = buildDemoTaskSnapshot('pass-flow', 1) as TaskSnapshot & { documents: TaskSnapshot['documents'] & { council_synthesis?: { key: string; fileName: string } } };
    expect(demoSnapshot.documents.council_synthesis).toBeDefined();
    expect(demoSnapshot.documents.council_synthesis?.fileName).toBe('01c-council-synthesis.md');

    const onSelectDocKey = vi.fn();
    render(<InspectorPanel {...INSPECTOR_BASE_PROPS} task={loadedWithCouncil as TaskSnapshot} selectedDocKey={'council_synthesis' as unknown as DocumentKey} onSelectDocKey={onSelectDocKey} activeTab="docs" />);
    const councilTab = screen.getByRole('button', { name: '01c-council' });
    expect(councilTab).toBeInTheDocument();
    fireEvent.click(councilTab);
    expect(onSelectDocKey).toHaveBeenCalledWith('council_synthesis');
    expect(screen.getByText('Council Synthesis')).toBeInTheDocument();

    cleanup();
    render(<InspectorPanel {...INSPECTOR_BASE_PROPS} task={makeCoreTask()} selectedDocKey={'council_synthesis' as unknown as DocumentKey} activeTab="docs" />);
    expect(screen.getByRole('button', { name: '01c-council' })).toBeInTheDocument();
  });

  it('AC-07: debateParser ánh xạ đủ 14 nhãn mới + alias + EC-05 path/URL, xử lý [CHỐT TẠM — BEST AVAILABLE 3/3], không làm lệch staffRoster', () => {
    const parsed14 = parseDebateMarkdown([
      '# Hội Đồng & Đa Khối', '## Lượt 1',
      '- **[Creative Director]** `Định hướng`: Chốt concept hình ảnh.',
      '- **[Writer]** `Kịch bản`: Viết lời thoại cảnh 1.',
      '- **[Video Producer]** `Sản xuất`: Render storyboard 16:9.',
      '- **[Designer]** `UI`: Thiết kế layout poster.',
      '- **[Critic]** `Phản biện`: Chưa rõ điểm nhấn cảm xúc.',
      '- **[PM]** `Mục tiêu`: Giữ SLA phản hồi dưới 200ms.',
      '- **[Researcher]** `Dữ liệu`: Phân tích 3 đối thủ chính.',
      '- **[Marketer]** `Kênh`: Đề xuất funnel TikTok + Search.',
      '- **[DevOps]** `CI/CD`: Xem log tại C:\\logs\\ci.log và https://ci.local:8080/job',
      '- **[Docs]** `Tài liệu`: Cập nhật hướng dẫn sử dụng v2.',
      '- **[Góc A]** `Phương án A`: Dùng cache cục bộ.',
      '- **[Góc B]** `Phương án B`: Dùng queue bất đồng bộ.',
      '- **[Risk Auditor]** `Rủi ro`: Kiểm tra trần bộ nhớ.',
      '- **[Moderator]** `Tổng hợp`: Điều phối phiên họp.',
    ].join('\n'));
    expect(parsed14.resolved).toBe(false);
    expect(parsed14.messages).toHaveLength(14);

    const expected14: Array<[AgentRoleId, string]> = [
      ['architect', 'Creative Director'], ['dev', 'Writer'], ['dev', 'Video Producer'], ['dev', 'Designer'],
      ['reviewer', 'Critic'], ['ba', 'PM'], ['ba', 'Researcher'], ['dev', 'Marketer'],
      ['dev', 'DevOps'], ['dev', 'Docs'], ['architect', 'Góc A'], ['architect', 'Góc B'],
      ['reviewer', 'Risk Auditor'], ['ba', 'Moderator'],
    ];
    expected14.forEach(([role, speakerLabel], idx) => expect(parsed14.messages[idx]).toMatchObject({ role, speakerLabel, isConsensus: false }));

    expect(parsed14.messages[8].kind).toBe('CI/CD');
    expect(parsed14.messages[8].content).toContain('C:\\logs\\ci.log');
    expect(parsed14.messages[8].content).toContain('https://ci.local:8080/job');

    const parsedAliases = parseDebateMarkdown(
      '## Lượt 1\n- **[Giám đốc Sáng tạo]** `Ý tưởng`: Mở màn.\n- **[Biên kịch]** `Thoại`: Câu mở.\n- **[Thiết kế]** `Banner`: Màu sáng.\n- **[Product Manager]** `Scope`: Giai đoạn 1.\n- **[Market Researcher]** `Insight`: Gen Z.\n- **[Growth Marketer]** `KPI`: CTR 3%.\n- **[SRE]** `Alert`: CPU < 70%.\n- **[Technical Writer]** `Changelog`: Thêm mục v2.\n- **[Red-Team]** `Tấn công`: Giả lập lỗi mạng.\n- **[COO]** `Điều phối`: Chuyển bước 2.\n'
    );
    expect(parsedAliases.messages.map((m) => [m.role, m.speakerLabel])).toEqual([
      ['architect', 'Creative Director'], ['dev', 'Writer'], ['dev', 'Designer'], ['ba', 'PM'], ['ba', 'Researcher'],
      ['dev', 'Marketer'], ['dev', 'DevOps'], ['dev', 'Docs'], ['reviewer', 'Red-Team'], ['ba', 'COO'],
    ]);

    const endTokenParsed = parseDebateMarkdown('## Lượt 3\n- **[Moderator]** `Chốt`: Áp dụng phương án A kèm monitor. **[CHỐT TẠM — BEST AVAILABLE 3/3]**\n');
    expect(endTokenParsed.resolved).toBe(true);
    expect(endTokenParsed.messages[0].isConsensus).toBe(true);
    expect(endTokenParsed.messages[0].content).not.toContain('BEST AVAILABLE 3/3');

    const hyphenHeadingParsed = parseDebateMarkdown('## Lượt 3\n- **[Góc A]** `Đề xuất`: Giữ schema hiện tại.\n### `[CHỐT TẠM - BEST AVAILABLE 3/3]`!\n');
    expect(hyphenHeadingParsed.resolved).toBe(true);
    expect(hyphenHeadingParsed.messages[0].isConsensus).toBe(true);

    const metaPrefixParsed = parseDebateMarkdown('## Lượt 3\n- **[Chủ trì]** [CHỐT TẠM — BEST AVAILABLE 3/3] `Quyết định`: Chạy thử nghiệm.\n');
    expect(metaPrefixParsed.resolved).toBe(true);
    expect(metaPrefixParsed.messages[0].speakerLabel).toBe('Chủ trì');
    expect(metaPrefixParsed.messages[0].isConsensus).toBe(true);

    const midSentenceParsed = parseDebateMarkdown('## Lượt 1\n- **[Critic]** `Lưu ý`: Quy trình chỉ dùng [CHỐT TẠM — BEST AVAILABLE 3/3] khi chạm lượt 3, chưa chốt ở lượt 1.\n');
    expect(midSentenceParsed.resolved).toBe(false);
    expect(midSentenceParsed.messages[0].isConsensus).toBe(false);

    const taskWithNewSpeakers = makeCoreTask({ flow: 'Full Flow', stage: 'DEBATE', debateMessages: parsed14.messages, debateParticipants: parsed14.participants });
    const roster = deriveExtendedStaff(taskWithNewSpeakers);
    expect(roster.isDoAll).toBe(false);
    expect(roster.isParallelReview).toBe(false);
    expect(roster.devs).toHaveLength(0);
    expect(roster.architects).toHaveLength(0);
    expect(roster.reviewers).toHaveLength(0);

    const realDoAllTask = makeCoreTask({
      flow: 'Full Flow',
      stage: 'REVIEW',
      debateMessages: [
        { id: 'd1', round: 1, role: 'architect', speakerLabel: 'Architect A', kind: 'Phương án', content: 'A', isConsensus: false },
        { id: 'd2', round: 1, role: 'dev', speakerLabel: 'Dev 1', kind: 'Thực thi', content: 'Done', isConsensus: false },
        { id: 'd3', round: 1, role: 'reviewer', speakerLabel: 'Reviewer ①', kind: 'Review', content: 'Pass', isConsensus: false },
      ],
    });
    const realRoster = deriveExtendedStaff(realDoAllTask);
    expect(realRoster.isDoAll).toBe(true);
    expect(realRoster.isParallelReview).toBe(true);
    expect(realRoster.devs.length).toBeGreaterThanOrEqual(2);

    render(<InspectorPanel {...INSPECTOR_BASE_PROPS} task={taskWithNewSpeakers} selectedRole="ba" selectedDocKey="debate_log" activeTab="chat" meetingRoles={['ba', 'architect']} />);
    expect(screen.getAllByText('Creative Director').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Risk Auditor').length).toBeGreaterThan(0);
  });

  it('AC-08: statusParser, TaskSnapshot và LiveStatusHud hỗ trợ trường tùy chọn department và bỏ qua khi thiếu/rỗng', async () => {
    const statusWithDept = '# Trạng Thái Task\n- **Task:** `Chiến dịch Ra mắt v2`\n- **Slug:** `2026-12-18-campaign`\n- **Luồng:** `Full Flow`\n- **Khối / Đội hình:** `Creative`\n- **Trạng thái hiện tại:** `DEV`\n- **Gate 1 (BRD):** `Đã duyệt`\n- **Gate 2 (Tech Spec):** `Đã duyệt`\n- **Vòng kiểm định:** `0/3`\n';
    const parsedWithDept = parseStatusMarkdown(statusWithDept, '2026-12-18-campaign') as ReturnType<typeof parseStatusMarkdown> & { department?: string };
    expect(parsedWithDept.department).toBe('Creative');
    expect(parsedWithDept.parseWarnings).toHaveLength(0);

    const parsedLegacy = parseStatusMarkdown('# Trạng Thái Task\n- **Task:** `Legacy`\n- **Luồng:** `Fast Track`\n- **Trạng thái hiện tại:** `DONE`\n- **Vòng kiểm định:** `1/3`\n', 'legacy') as typeof parsedWithDept;
    expect(parsedLegacy.department).toBeUndefined();
    expect(parsedLegacy.parseWarnings).toHaveLength(0);

    const parsedPlaceholder = parseStatusMarkdown('- **Task:** `Placeholder`\n- **Khối / Đội hình:** `<Tech | Creative | Business | Mixed>`\n- **Trạng thái hiện tại:** `BA`\n- **Vòng kiểm định:** `0/3`\n', 'placeholder') as typeof parsedWithDept;
    expect(parsedPlaceholder.department).toBeUndefined();
    expect(parsedPlaceholder.parseWarnings).toHaveLength(0);

    const tasksRoot = await makeTempDir(tempDirs, 'v2-dept-tasks-');
    const deptDir = path.join(tasksRoot, '2026-12-18-dept-yes');
    await fs.mkdir(deptDir, { recursive: true });
    await fs.writeFile(path.join(deptDir, 'status.md'), statusWithDept, 'utf8');

    const loadedTask = (await loadTaskBySlug(tasksRoot, '2026-12-18-dept-yes')) as (TaskSnapshot & { department?: string }) | null;
    expect(loadedTask).not.toBeNull();
    expect(loadedTask?.department).toBe('Creative');

    render(<LiveStatusHud task={loadedTask as TaskSnapshot} dataMode="live" stageStartedAt="2026-12-18T10:00:00.000Z" replayPhase="idle" />);
    expect(screen.getByTestId('hud-department-badge')).toHaveTextContent('Creative');

    cleanup();
    render(<LiveStatusHud task={makeCoreTask()} dataMode="live" stageStartedAt="2026-12-18T10:00:00.000Z" replayPhase="idle" />);
    expect(screen.queryByTestId('hud-department-badge')).toBeNull();
  });
});
