import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { spawnSync } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseDebateMarkdown } from '../server/debateParser';
import { parseStatusMarkdown } from '../server/statusParser';
import { loadTaskBySlug } from '../server/tasksService';
import { InspectorPanel } from '../src/components/InspectorPanel';
import { LiveStatusHud } from '../src/components/LiveStatusHud';
import { buildDemoTaskSnapshot } from '../src/demo/demoScenarios';
import {
  CAMERA_PRESETS,
  OFFICE_ROOMS,
  ROLE_STATIONS,
} from '../src/scene/officeLayout';
import { deriveExtendedStaff } from '../src/scene/staffRoster';
import type {
  AgentRoleId,
  DocumentKey,
  TaskSnapshot,
} from '../src/types/office';

type LocalCoreDocKey =
  | 'status'
  | 'brd'
  | 'debate_log'
  | 'tech_spec'
  | 'dev_handoff'
  | 'review_report'
  | 'test_report'
  | 'escalation_report';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const VISUALIZER_ROOT = path.resolve(__dirname, '..');
const STAGING_HOOK = path.join(
  REPO_ROOT,
  '.agents',
  'hooks-staging',
  'check-task-flag.cjs'
);
const GLOBAL_PLUGIN_DIR =
  'C:\\Users\\admin\\.gemini\\config\\plugins\\ai-company';
const GLOBAL_HOOK = path.join(
  GLOBAL_PLUGIN_DIR,
  'hooks',
  'check-task-flag.cjs'
);

const tempDirs: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function readUtf8(filePath: string): string {
  return fsSync.readFileSync(filePath, 'utf8');
}

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

function runHook(
  hookPath: string,
  stdinPayload: string
): { status: number | null; stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, [hookPath], {
    input: stdinPayload,
    encoding: 'utf8',
    timeout: 5000,
  });
  return {
    status: res.status,
    stdout: (res.stdout ?? '').trim(),
    stderr: (res.stderr ?? '').trim(),
  };
}

class HookExitSignal extends Error {
  code: number;
  constructor(code: number) {
    super(`HOOK_EXIT_${code}`);
    this.code = code;
  }
}

function runHookInVm(
  hookSource: string,
  stdinPayload: string
): { status: number; stdout: string } {
  let stdout = '';
  let exitCode = 0;
  let exited = false;
  const mockFs = {
    readFileSync: (fd: unknown) => {
      if (fd === 0) return stdinPayload;
      throw new Error(`Unexpected fd: ${String(fd)}`);
    },
  };
  const sandbox = {
    require: (id: string) => {
      if (id === 'node:fs' || id === 'fs') return mockFs;
      throw new Error(`Unexpected require: ${id}`);
    },
    process: {
      stdout: {
        write: (chunk: string) => {
          if (!exited) {
            stdout += String(chunk);
          }
          return true;
        },
      },
      exit: (code = 0) => {
        if (!exited) {
          exitCode = code;
          exited = true;
        }
        throw new HookExitSignal(code);
      },
    },
  };
  try {
    vm.runInNewContext(hookSource, sandbox);
  } catch (err) {
    if (!(err instanceof HookExitSignal)) {
      throw err;
    }
  }
  return { status: exitCode, stdout: stdout.trim() };
}

function makeCoreTask(overrides: Partial<TaskSnapshot> = {}): TaskSnapshot {
  const emptyCoreDoc = (key: LocalCoreDocKey, fileName: string) => ({
    key: key as DocumentKey,
    fileName,
    exists: false,
    content: '',
    updatedAt: null,
  });

  const coreDocs = {
    status: {
      key: 'status' as DocumentKey,
      fileName: 'status.md',
      exists: true,
      content: '- **Task:** `Sample`\n- **Trạng thái hiện tại:** `DEV`\n',
      updatedAt: '2026-12-18T10:00:00.000Z',
    },
    brd: emptyCoreDoc('brd', '01-brd.md'),
    debate_log: emptyCoreDoc('debate_log', '01b-debate-log.md'),
    tech_spec: emptyCoreDoc('tech_spec', '02-tech-spec.md'),
    dev_handoff: emptyCoreDoc('dev_handoff', '02b-dev-handoff.md'),
    review_report: emptyCoreDoc('review_report', '03-review-report.md'),
    test_report: emptyCoreDoc('test_report', '04-test-report.md'),
    escalation_report: emptyCoreDoc(
      'escalation_report',
      '05-escalation-report.md'
    ),
  };

  return {
    slug: '2026-12-18-v2-sample',
    title: 'Công ty Toàn năng v2 Sample',
    flow: 'Full Flow',
    stage: 'DEV',
    gate1Approved: true,
    gate2Approved: true,
    loopCount: 0,
    maxLoops: 3,
    activeRole: 'dev',
    isReworkActive: false,
    loopLogs: [
      { loop: '1/3', reviewerResult: '-', testerResult: '-', note: '-' },
      { loop: '2/3', reviewerResult: '-', testerResult: '-', note: '-' },
      { loop: '3/3', reviewerResult: '-', testerResult: '-', note: '-' },
    ],
    debateMessages: [],
    debateParticipants: [],
    debateResolved: false,
    documents: coreDocs as unknown as TaskSnapshot['documents'],
    activities: [],
    parseWarnings: [],
    updatedAt: '2026-12-18T10:00:00.000Z',
    contentHash: 'v2-hash-1',
    ...overrides,
  };
}

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

describe('Công Ty AI Toàn Năng v2 — Test-First Suite (AC-01 .. AC-08)', () => {
  it('AC-01: AGENTS.md (< 16,384 bytes UTF-8) giữ lõi quy trình và bổ sung COO Auto-Router, Trần 3 lượt, #council, Regression TC', () => {
    const wsAgentsPath = path.join(REPO_ROOT, 'AGENTS.md');
    expect(fsSync.existsSync(wsAgentsPath)).toBe(true);
    const wsContent = readUtf8(wsAgentsPath);

    const assertAgentsV2 = (content: string) => {
      // Boundary: < 16,384 bytes UTF-8
      expect(utf8ByteLength(content)).toBeLessThan(16384);

      // Regression: giữ nguyên lõi quy trình hiện hành
      expect(content).toMatch(/#doall|#taskall/i);
      expect(content).toMatch(/#do\b|#task\b/i);
      expect(content).toMatch(/Hard Gate/i);
      expect(content).toMatch(/Context Sạch|Role Isolation/i);
      expect(content).toMatch(/3 góc/i);
      expect(content).toMatch(/Test-First/i);
      expect(content).toMatch(/3 vòng|Vòng Lặp Kiểm Định/i);
      expect(content).toMatch(/Iron Law/i);
      expect(content).toMatch(/Chống Ngụy Biện/i);
      expect(content).toMatch(/scratch\//i);
      expect(content).toMatch(/numstat/i);
      expect(content).toMatch(/git status -u/);

      // V2 Foundation: COO Auto-Router (4 Khối + 00-master-brief.md + Cấp 0/1/2)
      expect(content).toMatch(/COO Auto-Router/i);
      expect(content).toMatch(/4\s*Khối/i);
      expect(content).toMatch(/00-master-brief\.md/);
      expect(content).toMatch(/Cấp\s*0/i);
      expect(content).toMatch(/Cấp\s*1/i);
      expect(content).toMatch(/Cấp\s*2/i);

      // Trần 3 lượt + Best-Available Execution
      expect(content).toMatch(/3\s*lượt/i);
      expect(content).toContain('[CHỐT TẠM — BEST AVAILABLE 3/3]');

      // Cờ #council + Mandatory Regression TC (No-Bug-Twice)
      expect(content).toMatch(/#council\b/i);
      expect(content).toMatch(/No-Bug-Twice|Regression\s*TC/i);
      expect(content).toMatch(/regression-tc\.md/);
    };

    assertAgentsV2(wsContent);

    // Kiểm tra bản Global mirror nếu có staging sync hoặc không ở trong staging mode
    const scratchGlobalAgents = path.join(
      REPO_ROOT,
      'scratch',
      'ai-company-global-sync',
      'rules',
      'AGENTS.md'
    );
    if (fsSync.existsSync(scratchGlobalAgents)) {
      assertAgentsV2(readUtf8(scratchGlobalAgents));
    } else if (
      !fsSync.existsSync(STAGING_HOOK) &&
      fsSync.existsSync(GLOBAL_PLUGIN_DIR)
    ) {
      const globalAgentsPath = path.join(
        GLOBAL_PLUGIN_DIR,
        'rules',
        'AGENTS.md'
      );
      expect(fsSync.existsSync(globalAgentsPath)).toBe(true);
      assertAgentsV2(readUtf8(globalAgentsPath));
    }
  });

  it('AC-02: council-debate, context templates, regression-tc.md và 5 Tech skills giữ Mẫu Prompt Điều Phối + thêm No-Bug-Twice & 3 lượt', () => {
    const councilSkillPath = path.join(
      REPO_ROOT,
      '.agents',
      'skills',
      'council-debate',
      'SKILL.md'
    );
    const brandBiblePath = path.join(
      REPO_ROOT,
      '.agents',
      'context',
      '_template',
      'brand-bible.md'
    );
    const storyBiblePath = path.join(
      REPO_ROOT,
      '.agents',
      'context',
      '_template',
      'story-bible.md'
    );
    const regressionTcPath = path.join(
      REPO_ROOT,
      '.agents',
      'qa',
      'regression-tc.md'
    );

    expect(fsSync.existsSync(councilSkillPath)).toBe(true);
    expect(fsSync.existsSync(brandBiblePath)).toBe(true);
    expect(fsSync.existsSync(storyBiblePath)).toBe(true);
    expect(fsSync.existsSync(regressionTcPath)).toBe(true);

    const councilContent = readUtf8(councilSkillPath);
    expect(councilContent).toMatch(/^---\s*[\r\n]+name:\s*council-debate/m);
    expect(councilContent).toMatch(/Diverge/i);
    expect(councilContent).toMatch(/Red-Team|Pre-Mortem/i);
    expect(councilContent).toMatch(/Mitigate/i);
    expect(councilContent).toMatch(/Clean Synthesis/i);
    expect(councilContent).toMatch(/3\s*lượt/i);
    expect(councilContent).toContain('01c-council-synthesis.md');
    expect(councilContent).toContain('[CHỐT TẠM — BEST AVAILABLE 3/3]');

    expect(readUtf8(brandBiblePath).trim().length).toBeGreaterThan(40);
    expect(readUtf8(storyBiblePath).trim().length).toBeGreaterThan(40);
    expect(readUtf8(regressionTcPath)).toMatch(/No-Bug-Twice|Regression/i);

    const techRoles = [
      'role-ba',
      'role-architect',
      'role-dev',
      'role-reviewer',
      'role-tester',
    ] as const;

    for (const roleDir of techRoles) {
      const skillPath = path.join(
        REPO_ROOT,
        '.agents',
        'skills',
        roleDir,
        'SKILL.md'
      );
      expect(fsSync.existsSync(skillPath)).toBe(true);
      const skillContent = readUtf8(skillPath);
      expect(skillContent).toMatch(/No-Bug-Twice|Regression\s*TC|regression-tc\.md/i);
      expect(skillContent).toMatch(/3\s*lượt|BEST AVAILABLE 3\/3/i);
    }

    // Regression: role-reviewer & role-tester giữ nguyên văn Mẫu Prompt Điều Phối Cố Định
    const revContent = readUtf8(
      path.join(REPO_ROOT, '.agents', 'skills', 'role-reviewer', 'SKILL.md')
    );
    expect(revContent).toContain('## 6. Mẫu Prompt Điều Phối Cố Định');
    expect(revContent).toContain('TUYỆT ĐỐI CẤM đọc `02b-dev-handoff.md`');
    expect(revContent).toContain('`git status -u`/`git diff`');

    const testerContent = readUtf8(
      path.join(REPO_ROOT, '.agents', 'skills', 'role-tester', 'SKILL.md')
    );
    expect(testerContent).toContain('## 6. Mẫu Prompt Điều Phối Cố Định');
    expect(testerContent).toContain(
      'TUYỆT ĐỐI CẤM đọc `02b-dev-handoff.md` và `03-review-report.md`'
    );
    expect(testerContent).toContain('`git status -u`/`git diff`');
  });

  it('AC-03: Hook check-task-flag.cjs nhận diện #council, giữ precedence #doall/#do/#council, chặn boundary xấu và fail-open', () => {
    const hookPath = fsSync.existsSync(STAGING_HOOK)
      ? STAGING_HOOK
      : GLOBAL_HOOK;
    expect(fsSync.existsSync(hookPath)).toBe(true);
    const hookSource = readUtf8(hookPath);

    // Real CLI smoke check (1 process spawn; các case còn lại chạy qua VM để tránh nghẽn timeout song song trên Windows)
    const cliCouncil = runHook(
      hookPath,
      JSON.stringify({
        invocationNum: 1,
        lastUserInput: '#council phân tích rủi ro kiến trúc',
      })
    );
    expect(cliCouncil.status).toBe(0);
    expect(cliCouncil.stdout).toContain('#council');

    const parseMsg = (text: string): string => {
      const res = runHookInVm(
        hookSource,
        JSON.stringify({ invocationNum: 1, lastUserInput: text })
      );
      expect(res.status).toBe(0);
      const parsed = JSON.parse(res.stdout) as {
        injectSteps?: Array<{ systemMessage?: { systemMessage?: string } }>;
      };
      return parsed.injectSteps?.[0]?.systemMessage?.systemMessage ?? '';
    };

    const expectFailOpen = (rawInput: string) => {
      const res = runHookInVm(hookSource, rawInput);
      expect(res.status).toBe(0);
      expect(res.stdout).toBe('{}');
    };

    // Happy & boundary cho #council
    for (const input of [
      '#council phân tích rủi ro kiến trúc',
      '(#council) đánh giá phương án',
      '[#council] quyết định chiến lược',
      'chạy `#council` ngay',
      '"#council" họp hội đồng.',
    ]) {
      const msg = parseMsg(input);
      expect(msg.length).toBeGreaterThan(0);
      expect(msg).toMatch(/#council/i);
      expect(msg).toMatch(/council-debate|01c-council-synthesis\.md|Hội đồng/i);
    }

    // EC-01: Precedence khi kết hợp cờ
    const doAllCouncilMsg = parseMsg('#doall #council thiết kế hệ thống');
    expect(doAllCouncilMsg).toContain('#doall');
    expect(doAllCouncilMsg).toMatch(/#council/i);

    const doCouncilMsg = parseMsg('#do #council đánh giá phương án');
    expect(doCouncilMsg).toContain('#do/#task');
    expect(doCouncilMsg).toMatch(/#council/i);
    expect(doCouncilMsg).not.toContain('#doall');

    // Regression: #doall và #do đơn lẻ vẫn hoạt động đúng contract cũ
    const doAllOnlyMsg = parseMsg('#doall tối ưu module');
    expect(doAllOnlyMsg).toContain('#doall');

    const doOnlyMsg = parseMsg('#do sửa bug nhỏ');
    expect(doOnlyMsg).toContain('#do/#task');
    expect(doOnlyMsg).not.toContain('#doall');

    // Negative boundaries
    expectFailOpen(
      JSON.stringify({ invocationNum: 1, lastUserInput: 'abc#council test' })
    );
    expectFailOpen(
      JSON.stringify({
        invocationNum: 1,
        lastUserInput: 'không chạy #council-test nhé',
      })
    );
    expectFailOpen(
      JSON.stringify({
        invocationNum: 1,
        lastUserInput: 'xem https://x.com/#council trang này',
      })
    );
    expectFailOpen(
      JSON.stringify({
        invocationNum: 1,
        lastUserInput: 'màu #fff hoặc #council123',
      })
    );

    // Fail-open khi invocationNum !== 1 hoặc JSON lỗi
    expectFailOpen(
      JSON.stringify({ invocationNum: 2, lastUserInput: '#council lặp lại' })
    );
    expectFailOpen('');
    expectFailOpen('{invalid-json');
    expectFailOpen(JSON.stringify({ invocationNum: 1 }));
  });

  it('AC-04: Đủ 10 skill mới (role-devops có lệnh cấm an toàn), README.md v2 và _template/status.md có trường Khối / Đội hình', () => {
    const newRoles = [
      'role-creative-director',
      'role-writer',
      'role-video-producer',
      'role-designer',
      'role-critic',
      'role-pm',
      'role-researcher',
      'role-marketer',
      'role-devops',
      'role-docs',
    ] as const;

    for (const roleName of newRoles) {
      const skillPath = path.join(
        REPO_ROOT,
        '.agents',
        'skills',
        roleName,
        'SKILL.md'
      );
      expect(fsSync.existsSync(skillPath)).toBe(true);
      const content = readUtf8(skillPath);
      expect(content).toMatch(
        new RegExp(`^---\\s*[\\r\\n]+name:\\s*${roleName}\\b`, 'm')
      );
      expect(content).toMatch(/^description:/m);
      expect(content).toMatch(/Điều Cấm|Cấm|CẤM/i);
    }

    // Kiểm tra bảo hộ an toàn cho role-devops
    const devopsContent = readUtf8(
      path.join(REPO_ROOT, '.agents', 'skills', 'role-devops', 'SKILL.md')
    );
    expect(devopsContent).toMatch(/build production|npm run build/i);
    expect(devopsContent).toMatch(/deploy/i);
    expect(devopsContent).toMatch(/git commit|git push|git merge/i);
    expect(devopsContent).toMatch(/\.env/);

    // README.md cập nhật v2
    const readmePath = path.join(REPO_ROOT, 'README.md');
    expect(fsSync.existsSync(readmePath)).toBe(true);
    const readmeContent = readUtf8(readmePath);
    expect(readmeContent).toMatch(/Toàn năng v2|4 Khối/i);
    expect(readmeContent).toMatch(/#council/i);
    expect(readmeContent).toMatch(/role-creative-director|Creative Director/i);
    expect(readmeContent).toMatch(/role-devops|DevOps/i);

    // _template/status.md có dòng tùy chọn - **Khối / Đội hình:** và parse sạch
    const templateStatusPath = path.join(
      REPO_ROOT,
      '.agents',
      'tasks',
      '_template',
      'status.md'
    );
    const templateStatus = readUtf8(templateStatusPath);
    expect(templateStatus).toMatch(/-\s*\*\*Khối\s*\/\s*Đội\s*hình:\*\*/i);

    const parsedTemplate = parseStatusMarkdown(
      templateStatus,
      '2026-12-18-template-check'
    ) as ReturnType<typeof parseStatusMarkdown> & { department?: string };
    expect(parsedTemplate.parseWarnings).toHaveLength(0);
    // Placeholder <...> trong template không được xem là department thật
    expect(parsedTemplate.department).toBeUndefined();
  });

  it('AC-05: Bảo toàn test nền Visualizer — 5 phòng, 6 vai trò, 7 camera presets, không thêm package, không sửa tokens.css', () => {
    expect(OFFICE_ROOMS).toHaveLength(5);
    expect(ROLE_STATIONS).toHaveLength(6);
    expect(ROLE_STATIONS.map((r) => r.id)).toEqual([
      'ceo',
      'ba',
      'architect',
      'dev',
      'reviewer',
      'tester',
    ]);
    expect(Object.keys(CAMERA_PRESETS).map(Number)).toEqual([
      0, 1, 2, 3, 4, 5, 6,
    ]);

    const pkg = JSON.parse(
      readUtf8(path.join(VISUALIZER_ROOT, 'package.json'))
    ) as { dependencies: Record<string, string> };
    expect(Object.keys(pkg.dependencies).sort()).toEqual([
      'lucide-react',
      'react',
      'react-dom',
      'react-markdown',
      'remark-gfm',
      'three',
    ]);

    const tokensCss = readUtf8(
      path.join(VISUALIZER_ROOT, 'src', 'styles', 'tokens.css')
    );
    expect(tokensCss).not.toMatch(/department|council/i);
  });

  it('AC-06: Tích hợp council_synthesis (01c-council-synthesis.md) trên tasksService, demoScenarios và InspectorPanel (tương thích ngược task cũ)', async () => {
    const tasksRoot = await makeTempDir('v2-council-tasks-');

    // Task mới có 01c-council-synthesis.md
    const newTaskDir = path.join(tasksRoot, '2026-12-18-council-yes');
    await fs.mkdir(newTaskDir, { recursive: true });
    await fs.writeFile(
      path.join(newTaskDir, 'status.md'),
      '- **Task:** `Council Task`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `ARCHITECT`\n- **Vòng kiểm định:** `0/3`\n',
      'utf8'
    );
    await fs.writeFile(path.join(newTaskDir, '01-brd.md'), '# BRD', 'utf8');
    await fs.writeFile(
      path.join(newTaskDir, '01b-debate-log.md'),
      '## Lượt 1\n- **[Góc A]** `Đề xuất`: Phương án A.\n- **[Moderator]** `Chốt` [ĐÃ CHỐT]: Thống nhất.\n',
      'utf8'
    );
    await fs.writeFile(
      path.join(newTaskDir, '01c-council-synthesis.md'),
      '# Council Synthesis\n\n## Quyết Định Cuối\nChọn giải pháp tối ưu.\n',
      'utf8'
    );

    const loadedWithCouncil = (await loadTaskBySlug(
      tasksRoot,
      '2026-12-18-council-yes'
    )) as
      | (TaskSnapshot & {
          documents: TaskSnapshot['documents'] & {
            council_synthesis?: {
              key: string;
              fileName: string;
              exists: boolean;
              content: string;
            };
          };
        })
      | null;

    expect(loadedWithCouncil).not.toBeNull();
    expect(loadedWithCouncil?.parseWarnings).toHaveLength(0);
    expect(loadedWithCouncil?.documents.council_synthesis).toMatchObject({
      key: 'council_synthesis',
      fileName: '01c-council-synthesis.md',
      exists: true,
    });
    expect(loadedWithCouncil?.documents.council_synthesis?.content).toContain(
      'Council Synthesis'
    );

    // Task cũ không có 01c-council-synthesis.md → exists: false, 0 warnings
    const oldTaskDir = path.join(tasksRoot, '2026-12-18-council-no');
    await fs.mkdir(oldTaskDir, { recursive: true });
    await fs.writeFile(
      path.join(oldTaskDir, 'status.md'),
      '- **Task:** `Legacy Task`\n- **Luồng:** `Fast Track`\n- **Trạng thái hiện tại:** `DONE`\n- **Vòng kiểm định:** `1/3`\n',
      'utf8'
    );

    const loadedLegacy = (await loadTaskBySlug(
      tasksRoot,
      '2026-12-18-council-no'
    )) as
      | (TaskSnapshot & {
          documents: TaskSnapshot['documents'] & {
            council_synthesis?: {
              key: string;
              fileName: string;
              exists: boolean;
              content: string;
            };
          };
        })
      | null;

    expect(loadedLegacy).not.toBeNull();
    expect(loadedLegacy?.parseWarnings).toHaveLength(0);
    expect(loadedLegacy?.documents.council_synthesis).toMatchObject({
      key: 'council_synthesis',
      fileName: '01c-council-synthesis.md',
      exists: false,
      content: '',
    });

    // Demo scenarios phải có council_synthesis
    const demoSnapshot = buildDemoTaskSnapshot('pass-flow', 1) as TaskSnapshot & {
      documents: TaskSnapshot['documents'] & {
        council_synthesis?: { key: string; fileName: string };
      };
    };
    expect(demoSnapshot.documents.council_synthesis).toBeDefined();
    expect(demoSnapshot.documents.council_synthesis?.fileName).toBe(
      '01c-council-synthesis.md'
    );

    // InspectorPanel hiển thị tab 01c-council và render Markdown
    const onSelectDocKey = vi.fn();
    render(
      <InspectorPanel
        task={loadedWithCouncil as TaskSnapshot}
        selectedRole="architect"
        selectedDocKey={'council_synthesis' as unknown as DocumentKey}
        onSelectDocKey={onSelectDocKey}
        activeTab="docs"
        onChangeTab={vi.fn()}
        meetingRoles={[]}
        replayPhase="idle"
        replayIndex={0}
        replayPaused={false}
        onStartReplay={vi.fn()}
        onToggleReplayPause={vi.fn()}
        onStopReplay={vi.fn()}
        collapsed={false}
        onToggleCollapse={vi.fn()}
      />
    );

    const councilTab = screen.getByRole('button', { name: '01c-council' });
    expect(councilTab).toBeInTheDocument();
    fireEvent.click(councilTab);
    expect(onSelectDocKey).toHaveBeenCalledWith('council_synthesis');
    expect(screen.getByText('Council Synthesis')).toBeInTheDocument();

    // Legacy mock task thiếu hẳn key council_synthesis trong documents không được crash
    cleanup();
    const legacyMock = makeCoreTask();
    render(
      <InspectorPanel
        task={legacyMock}
        selectedRole="architect"
        selectedDocKey={'council_synthesis' as unknown as DocumentKey}
        onSelectDocKey={vi.fn()}
        activeTab="docs"
        onChangeTab={vi.fn()}
        meetingRoles={[]}
        replayPhase="idle"
        replayIndex={0}
        replayPaused={false}
        onStartReplay={vi.fn()}
        onToggleReplayPause={vi.fn()}
        onStopReplay={vi.fn()}
        collapsed={false}
        onToggleCollapse={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: '01c-council' })).toBeInTheDocument();
  });

  it('AC-07: debateParser ánh xạ đủ 14 nhãn mới + alias + EC-05 path/URL, xử lý [CHỐT TẠM — BEST AVAILABLE 3/3], không làm lệch staffRoster', () => {
    const raw14Roles = `# Hội Đồng & Đa Khối
## Lượt 1
- **[Creative Director]** \`Định hướng\`: Chốt concept hình ảnh.
- **[Writer]** \`Kịch bản\`: Viết lời thoại cảnh 1.
- **[Video Producer]** \`Sản xuất\`: Render storyboard 16:9.
- **[Designer]** \`UI\`: Thiết kế layout poster.
- **[Critic]** \`Phản biện\`: Chưa rõ điểm nhấn cảm xúc.
- **[PM]** \`Mục tiêu\`: Giữ SLA phản hồi dưới 200ms.
- **[Researcher]** \`Dữ liệu\`: Phân tích 3 đối thủ chính.
- **[Marketer]** \`Kênh\`: Đề xuất funnel TikTok + Search.
- **[DevOps]** \`CI/CD\`: Xem log tại C:\\logs\\ci.log và https://ci.local:8080/job
- **[Docs]** \`Tài liệu\`: Cập nhật hướng dẫn sử dụng v2.
- **[Góc A]** \`Phương án A\`: Dùng cache cục bộ.
- **[Góc B]** \`Phương án B\`: Dùng queue bất đồng bộ.
- **[Risk Auditor]** \`Rủi ro\`: Kiểm tra trần bộ nhớ.
- **[Moderator]** \`Tổng hợp\`: Điều phối phiên họp.
`;

    const parsed14 = parseDebateMarkdown(raw14Roles);
    expect(parsed14.resolved).toBe(false);
    expect(parsed14.messages).toHaveLength(14);

    const expected14: Array<[AgentRoleId, string]> = [
      ['architect', 'Creative Director'],
      ['dev', 'Writer'],
      ['dev', 'Video Producer'],
      ['dev', 'Designer'],
      ['reviewer', 'Critic'],
      ['ba', 'PM'],
      ['ba', 'Researcher'],
      ['dev', 'Marketer'],
      ['dev', 'DevOps'],
      ['dev', 'Docs'],
      ['architect', 'Góc A'],
      ['architect', 'Góc B'],
      ['reviewer', 'Risk Auditor'],
      ['ba', 'Moderator'],
    ];

    expected14.forEach(([role, speakerLabel], idx) => {
      expect(parsed14.messages[idx]).toMatchObject({
        role,
        speakerLabel,
        isConsensus: false,
      });
    });

    // EC-05: Windows path & URL có dấu ':' không bị cắt nhầm thành kind
    expect(parsed14.messages[8].kind).toBe('CI/CD');
    expect(parsed14.messages[8].content).toContain('C:\\logs\\ci.log');
    expect(parsed14.messages[8].content).toContain('https://ci.local:8080/job');

    // Alias kiểm tra thêm (Red-Team, COO, Chủ trì, Giám đốc Sáng tạo, Biên kịch, Thiết kế, SRE, Technical Writer)
    const parsedAliases = parseDebateMarkdown(`## Lượt 1
- **[Giám đốc Sáng tạo]** \`Ý tưởng\`: Mở màn.
- **[Biên kịch]** \`Thoại\`: Câu mở.
- **[Thiết kế]** \`Banner\`: Màu sáng.
- **[Product Manager]** \`Scope\`: Giai đoạn 1.
- **[Market Researcher]** \`Insight\`: Gen Z.
- **[Growth Marketer]** \`KPI\`: CTR 3%.
- **[SRE]** \`Alert\`: CPU < 70%.
- **[Technical Writer]** \`Changelog\`: Thêm mục v2.
- **[Red-Team]** \`Tấn công\`: Giả lập lỗi mạng.
- **[COO]** \`Điều phối\`: Chuyển bước 2.
`);
    expect(parsedAliases.messages.map((m) => [m.role, m.speakerLabel])).toEqual([
      ['architect', 'Creative Director'],
      ['dev', 'Writer'],
      ['dev', 'Designer'],
      ['ba', 'PM'],
      ['ba', 'Researcher'],
      ['dev', 'Marketer'],
      ['dev', 'DevOps'],
      ['dev', 'Docs'],
      ['reviewer', 'Red-Team'],
      ['ba', 'COO'],
    ]);

    // [CHỐT TẠM — BEST AVAILABLE 3/3] — các biến thể hợp lệ
    const endTokenParsed = parseDebateMarkdown(`## Lượt 3
- **[Moderator]** \`Chốt\`: Áp dụng phương án A kèm monitor. **[CHỐT TẠM — BEST AVAILABLE 3/3]**
`);
    expect(endTokenParsed.resolved).toBe(true);
    expect(endTokenParsed.messages[0].isConsensus).toBe(true);
    expect(endTokenParsed.messages[0].content).not.toContain(
      'BEST AVAILABLE 3/3'
    );

    const hyphenHeadingParsed = parseDebateMarkdown(`## Lượt 3
- **[Góc A]** \`Đề xuất\`: Giữ schema hiện tại.
### \`[CHỐT TẠM - BEST AVAILABLE 3/3]\`!
`);
    expect(hyphenHeadingParsed.resolved).toBe(true);
    expect(hyphenHeadingParsed.messages[0].isConsensus).toBe(true);

    const metaPrefixParsed = parseDebateMarkdown(`## Lượt 3
- **[Chủ trì]** [CHỐT TẠM — BEST AVAILABLE 3/3] \`Quyết định\`: Chạy thử nghiệm.
`);
    expect(metaPrefixParsed.resolved).toBe(true);
    expect(metaPrefixParsed.messages[0].speakerLabel).toBe('Chủ trì');
    expect(metaPrefixParsed.messages[0].isConsensus).toBe(true);

    // EC-03 Negative: token nằm giữa câu mô tả thường KHÔNG kích hoạt consensus
    const midSentenceParsed = parseDebateMarkdown(`## Lượt 1
- **[Critic]** \`Lưu ý\`: Quy trình chỉ dùng [CHỐT TẠM — BEST AVAILABLE 3/3] khi chạm lượt 3, chưa chốt ở lượt 1.
`);
    expect(midSentenceParsed.resolved).toBe(false);
    expect(midSentenceParsed.messages[0].isConsensus).toBe(false);

    // Regression staffRoster.ts: 14 nhãn mới KHÔNG được kích hoạt nhầm isDoAll / isParallelReview / devs
    const taskWithNewSpeakers = makeCoreTask({
      flow: 'Full Flow',
      stage: 'DEBATE',
      debateMessages: parsed14.messages,
      debateParticipants: parsed14.participants,
    });
    const roster = deriveExtendedStaff(taskWithNewSpeakers);
    expect(roster.isDoAll).toBe(false);
    expect(roster.isParallelReview).toBe(false);
    expect(roster.devs).toHaveLength(0);
    expect(roster.architects).toHaveLength(0);
    expect(roster.reviewers).toHaveLength(0);

    // Regression: nhãn #doall thật vẫn kích hoạt đúng
    const realDoAllTask = makeCoreTask({
      flow: 'Full Flow',
      stage: 'REVIEW',
      debateMessages: [
        {
          id: 'd1',
          round: 1,
          role: 'architect',
          speakerLabel: 'Architect A',
          kind: 'Phương án',
          content: 'A',
          isConsensus: false,
        },
        {
          id: 'd2',
          round: 1,
          role: 'dev',
          speakerLabel: 'Dev 1',
          kind: 'Thực thi',
          content: 'Done',
          isConsensus: false,
        },
        {
          id: 'd3',
          round: 1,
          role: 'reviewer',
          speakerLabel: 'Reviewer ①',
          kind: 'Review',
          content: 'Pass',
          isConsensus: false,
        },
      ],
    });
    const realRoster = deriveExtendedStaff(realDoAllTask);
    expect(realRoster.isDoAll).toBe(true);
    expect(realRoster.isParallelReview).toBe(true);
    expect(realRoster.devs.length).toBeGreaterThanOrEqual(2);

    // InspectorPanel tab chat hiển thị speakerLabel mới
    render(
      <InspectorPanel
        task={taskWithNewSpeakers}
        selectedRole="ba"
        selectedDocKey="debate_log"
        onSelectDocKey={vi.fn()}
        activeTab="chat"
        onChangeTab={vi.fn()}
        meetingRoles={['ba', 'architect']}
        replayPhase="idle"
        replayIndex={0}
        replayPaused={false}
        onStartReplay={vi.fn()}
        onToggleReplayPause={vi.fn()}
        onStopReplay={vi.fn()}
        collapsed={false}
        onToggleCollapse={vi.fn()}
      />
    );
    expect(screen.getAllByText('Creative Director').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Risk Auditor').length).toBeGreaterThan(0);
  });

  it('AC-08: statusParser, TaskSnapshot và LiveStatusHud hỗ trợ trường tùy chọn department và bỏ qua khi thiếu/rỗng', async () => {
    const statusWithDept = `# Trạng Thái Task
- **Task:** \`Chiến dịch Ra mắt v2\`
- **Slug:** \`2026-12-18-campaign\`
- **Luồng:** \`Full Flow\`
- **Khối / Đội hình:** \`Creative\`
- **Trạng thái hiện tại:** \`DEV\`
- **Gate 1 (BRD):** \`Đã duyệt\`
- **Gate 2 (Tech Spec):** \`Đã duyệt\`
- **Vòng kiểm định:** \`0/3\`
`;
    const parsedWithDept = parseStatusMarkdown(
      statusWithDept,
      '2026-12-18-campaign'
    ) as ReturnType<typeof parseStatusMarkdown> & { department?: string };
    expect(parsedWithDept.department).toBe('Creative');
    expect(parsedWithDept.parseWarnings).toHaveLength(0);

    // Boundary: thiếu trường, rỗng, hoặc placeholder <...>
    const legacyStatus = `# Trạng Thái Task
- **Task:** \`Legacy\`
- **Luồng:** \`Fast Track\`
- **Trạng thái hiện tại:** \`DONE\`
- **Vòng kiểm định:** \`1/3\`
`;
    const parsedLegacy = parseStatusMarkdown(
      legacyStatus,
      'legacy'
    ) as ReturnType<typeof parseStatusMarkdown> & { department?: string };
    expect(parsedLegacy.department).toBeUndefined();
    expect(parsedLegacy.parseWarnings).toHaveLength(0);

    const placeholderStatus = `- **Task:** \`Placeholder\`\n- **Khối / Đội hình:** \`<Tech | Creative | Business | Mixed>\`\n- **Trạng thái hiện tại:** \`BA\`\n- **Vòng kiểm định:** \`0/3\`\n`;
    const parsedPlaceholder = parseStatusMarkdown(
      placeholderStatus,
      'placeholder'
    ) as ReturnType<typeof parseStatusMarkdown> & { department?: string };
    expect(parsedPlaceholder.department).toBeUndefined();
    expect(parsedPlaceholder.parseWarnings).toHaveLength(0);

    // loadTaskBySlug truyền department vào TaskSnapshot
    const tasksRoot = await makeTempDir('v2-dept-tasks-');
    const deptDir = path.join(tasksRoot, '2026-12-18-dept-yes');
    await fs.mkdir(deptDir, { recursive: true });
    await fs.writeFile(path.join(deptDir, 'status.md'), statusWithDept, 'utf8');

    const loadedTask = (await loadTaskBySlug(
      tasksRoot,
      '2026-12-18-dept-yes'
    )) as (TaskSnapshot & { department?: string }) | null;
    expect(loadedTask).not.toBeNull();
    expect(loadedTask?.department).toBe('Creative');

    // LiveStatusHud hiển thị badge department khi có giá trị
    render(
      <LiveStatusHud
        task={loadedTask as TaskSnapshot}
        dataMode="live"
        stageStartedAt="2026-12-18T10:00:00.000Z"
        replayPhase="idle"
      />
    );
    const deptBadge = screen.getByTestId('hud-department-badge');
    expect(deptBadge).toHaveTextContent('Creative');

    // Negative: LiveStatusHud không render badge rỗng khi thiếu department
    cleanup();
    const taskWithoutDept = makeCoreTask();
    render(
      <LiveStatusHud
        task={taskWithoutDept}
        dataMode="live"
        stageStartedAt="2026-12-18T10:00:00.000Z"
        replayPhase="idle"
      />
    );
    expect(screen.queryByTestId('hud-department-badge')).toBeNull();
  });
});
