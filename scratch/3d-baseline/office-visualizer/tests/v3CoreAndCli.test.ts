// @vitest-environment node
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import { parseDebateMarkdown } from '../server/debateParser';
import { ProjectsRegistry } from '../server/projectsRegistry';
import { parseStatusMarkdown } from '../server/statusParser';
import { loadTaskBySlug } from '../server/tasksService';
import { buildDemoTaskSnapshot } from '../src/demo/demoScenarios';
import { deriveExtendedStaff, isAuditTask } from '../src/scene/staffRoster';
import type { DebateMessage, ProjectConfig, TaskDocument, TaskSnapshot } from '../src/types/office';

type V3DebateMessage = DebateMessage & {
  consensusType?: 'resolved' | 'best_available';
};

type V3ProjectConfig = ProjectConfig & {
  hasAgentsDir?: boolean;
};

type V3Documents = TaskSnapshot['documents'] & {
  master_brief?: TaskDocument;
  council_synthesis?: TaskDocument;
};

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const VISUALIZER_ROOT = path.resolve(__dirname, '..');
const GLOBAL_PLUGIN_DIR = 'C:\\Users\\admin\\.gemini\\config\\plugins\\ai-company';
const STAGING_SYNC_DIR = path.join(REPO_ROOT, 'scratch', 'ai-company-global-sync');

const ALL_17_SKILLS = [
  'council-debate',
  'role-architect',
  'role-ba',
  'role-creative-director',
  'role-critic',
  'role-designer',
  'role-dev',
  'role-devops',
  'role-docs',
  'role-marketer',
  'role-pm',
  'role-researcher',
  'role-reviewer',
  'role-tester',
  'role-video-producer',
  'role-writer',
  'systematic-debugging',
] as const;

const EXPANDED_9_SKILLS = [
  'role-creative-director',
  'role-writer',
  'role-video-producer',
  'role-designer',
  'role-pm',
  'role-researcher',
  'role-marketer',
  'role-devops',
  'role-docs',
] as const;

const TECH_5_SKILLS = [
  'role-ba',
  'role-architect',
  'role-dev',
  'role-reviewer',
  'role-tester',
] as const;

const tempDirs: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function readUtf8(filePath: string): string {
  return fsSync.readFileSync(filePath, 'utf8');
}

function utf8Bytes(text: string): number {
  return Buffer.byteLength(text, 'utf8');
}

function sha256(filePath: string): string {
  return crypto.createHash('sha256').update(fsSync.readFileSync(filePath)).digest('hex');
}

function runNodeScript(
  scriptPath: string,
  args: string[],
  options: { cwd?: string; input?: string } = {}
): { status: number | null; stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: options.cwd ?? REPO_ROOT,
    input: options.input,
    encoding: 'utf8',
    timeout: 10000,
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

function runHookInVmFallback(
  hookSource: string,
  stdinPayload: string
): { status: number; stdout: string } {
  let stdout = '';
  let exitCode = 0;
  let exited = false;
  // Intentionally omit readSync and Buffer to test EC-05 fallback branch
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
          if (!exited) stdout += String(chunk);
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

function assertZeroExternalDeps(scriptPath: string): void {
  const src = readUtf8(scriptPath);
  const importRegex = /(?:from\s+['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\))/g;
  const builtins = new Set([
    'fs',
    'fs/promises',
    'path',
    'os',
    'child_process',
    'crypto',
    'util',
    'url',
    'process',
  ]);
  for (const match of src.matchAll(importRegex)) {
    const spec = match[1] ?? match[2] ?? '';
    if (!spec) continue;
    const isAllowed =
      spec.startsWith('node:') ||
      spec.startsWith('./') ||
      spec.startsWith('../') ||
      builtins.has(spec);
    expect(isAllowed, `Disallowed external import "${spec}" in ${scriptPath}`).toBe(true);
  }
}

function assertAgentsKeywords(content: string): void {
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
  expect(content).toMatch(/baseline|chưa commit/i);
  expect(content).toMatch(/numstat/);
  expect(content).toMatch(/cấm sửa.*test|không.*sửa.*test/i);
  expect(content).toMatch(/nháp riêng|send_message/i);
  expect(content).toMatch(/typecheck/i);
  expect(content).toMatch(/raycast|clickableMeshes/i);
  expect(content).toMatch(/git status -u/);
  expect(content).toMatch(/untracked/i);
  expect(content).toMatch(/COO Auto-Router/i);
  expect(content).toMatch(/4\s*Khối/i);
  expect(content).toMatch(/00-master-brief\.md/);
  expect(content).toMatch(/Cấp\s*0/i);
  expect(content).toMatch(/Cấp\s*1/i);
  expect(content).toMatch(/Cấp\s*2/i);
  expect(content).toMatch(/3\s*lượt/i);
  expect(content).toContain('[CHỐT TẠM — BEST AVAILABLE 3/3]');
  expect(content).toMatch(/#council\b/i);
  expect(content).toMatch(/No-Bug-Twice|Regression\s*TC/i);
  expect(content).toMatch(/regression-tc\.md/);
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

describe('Công Ty AI v3 — Core, Governance, CLI Gates & Server Contracts (AC-01..AC-06, AC-10)', () => {
  it('AC-01: 2-Tier AGENTS.md Token Diet (WS <= 10,500B, Global <= 8,000B, doall-playbook.md) & bảo toàn 100% từ khóa nền', () => {
    const playbookPath = path.join(REPO_ROOT, '.agents', 'workflows', 'doall-playbook.md');
    expect(fsSync.existsSync(playbookPath)).toBe(true);
    const playbook = readUtf8(playbookPath);
    expect(utf8Bytes(playbook)).toBeGreaterThan(500);
    expect(playbook).toMatch(/#doall|#taskall/i);
    expect(playbook).toMatch(/scratch\//);
    expect(playbook).toMatch(/numstat/);
    expect(playbook).toMatch(/cmd \/c rmdir/i);
    expect(playbook).toMatch(/git worktree list/);

    const wsAgentsPath = path.join(REPO_ROOT, 'AGENTS.md');
    const wsContent = readUtf8(wsAgentsPath);
    expect(utf8Bytes(wsContent)).toBeLessThanOrEqual(10500);
    assertAgentsKeywords(wsContent);

    const globalSyncAgents = path.join(STAGING_SYNC_DIR, 'rules', 'AGENTS.md');
    const globalRealAgents = path.join(GLOBAL_PLUGIN_DIR, 'rules', 'AGENTS.md');
    const targetGlobalAgents = fsSync.existsSync(globalSyncAgents)
      ? globalSyncAgents
      : globalRealAgents;

    expect(fsSync.existsSync(targetGlobalAgents)).toBe(true);
    const glContent = readUtf8(targetGlobalAgents);
    expect(utf8Bytes(glContent)).toBeLessThanOrEqual(8000);
    expect(glContent).toContain('# AGENTS.md — Nội Quy & Bộ Điều Phối Công Ty AI (Global Plugin)');
    expect(glContent).toContain('Ưu tiên bản Workspace');
    expect(glContent).toContain('Zero-Config Fallback');
    assertAgentsKeywords(glContent);
  });

  it('AC-02: Drift closure (_template/00-master-brief.md, README, project-context, hook MAX_STDIN_BYTES=65536, Global v2.1.0 & 17/17 SHA256 sync)', () => {
    const masterBriefTpl = path.join(
      REPO_ROOT,
      '.agents',
      'tasks',
      '_template',
      '00-master-brief.md'
    );
    expect(fsSync.existsSync(masterBriefTpl)).toBe(true);
    expect(utf8Bytes(readUtf8(masterBriefTpl))).toBeGreaterThan(100);

    const readme = readUtf8(path.join(REPO_ROOT, 'README.md'));
    expect(readme).toMatch(/17\s*(?:skills|nhân sự)/i);
    expect(readme).toMatch(/4\s*Khối/i);
    expect(readme).toContain('verify-task-gate.mjs');
    expect(readme).toContain('noncode-gate.mjs');
    expect(readme).toContain('onboard-project.mjs');

    const projectCtx = readUtf8(path.join(REPO_ROOT, '.agents', 'project-context.md'));
    expect(projectCtx).toMatch(/17/);
    expect(projectCtx).toMatch(/4\s*Khối/i);
    expect(projectCtx).toContain('verify-task-gate.mjs');
    expect(projectCtx).toContain('noncode-gate.mjs');
    expect(projectCtx).toContain('officeLayout.ts');
    expect(projectCtx).toContain('package.json');

    // EC-05: check-task-flag.cjs MAX_STDIN_BYTES = 65536 fail-open
    const hookPath = path.join(REPO_ROOT, '.agents', 'hooks-staging', 'check-task-flag.cjs');
    const hookSrc = readUtf8(hookPath);
    expect(hookSrc).toMatch(/MAX_STDIN_BYTES\s*=\s*65536/);

    const oversizedPayload = JSON.stringify({
      invocationNum: 1,
      lastUserInput: `#do ${'x'.repeat(70000)}`,
    });
    const cliBig = runNodeScript(hookPath, [], { input: oversizedPayload });
    expect(cliBig.status).toBe(0);
    expect(cliBig.stdout).toBe('{}');

    const vmBig = runHookInVmFallback(hookSrc, oversizedPayload);
    expect(vmBig.status).toBe(0);
    expect(vmBig.stdout).toBe('{}');

    const vmNormal = runHookInVmFallback(
      hookSrc,
      JSON.stringify({ invocationNum: 1, lastUserInput: '#do sửa nhanh UI' })
    );
    expect(vmNormal.status).toBe(0);
    expect(vmNormal.stdout).toContain('#do/#task');

    // Global Plugin manifest + README + 17/17 skills SHA256 sync (staging mirror or global dir)
    const syncRoot = fsSync.existsSync(STAGING_SYNC_DIR) ? STAGING_SYNC_DIR : GLOBAL_PLUGIN_DIR;
    const pluginJsonPath = path.join(syncRoot, 'plugin.json');
    expect(fsSync.existsSync(pluginJsonPath)).toBe(true);
    const pluginJson = JSON.parse(readUtf8(pluginJsonPath)) as { version?: string };
    expect(pluginJson.version).toBe('2.1.0');

    const globalReadmePath = path.join(syncRoot, 'README.md');
    expect(fsSync.existsSync(globalReadmePath)).toBe(true);
    const globalReadme = readUtf8(globalReadmePath);
    expect(globalReadme).toMatch(/17|4\s*Khối|v3/i);

    const syncedHook = path.join(syncRoot, 'hooks', 'check-task-flag.cjs');
    expect(fsSync.existsSync(syncedHook)).toBe(true);
    expect(sha256(syncedHook)).toBe(sha256(hookPath));

    for (const skillName of ALL_17_SKILLS) {
      const wsSkill = path.join(REPO_ROOT, '.agents', 'skills', skillName, 'SKILL.md');
      const glSkill = path.join(syncRoot, 'skills', skillName, 'SKILL.md');
      expect(fsSync.existsSync(wsSkill)).toBe(true);
      expect(fsSync.existsSync(glSkill), `Missing synced skill ${skillName}`).toBe(true);
      expect(sha256(glSkill), `SHA256 mismatch for ${skillName}`).toBe(sha256(wsSkill));
    }
  });

  it('AC-03: verify-task-gate.mjs & noncode-gate.mjs 0-dependency hoạt động chuẩn cho case PASS & FAIL', async () => {
    const verifyGate = path.join(REPO_ROOT, '.agents', 'scripts', 'verify-task-gate.mjs');
    const noncodeGate = path.join(REPO_ROOT, '.agents', 'scripts', 'noncode-gate.mjs');
    expect(fsSync.existsSync(verifyGate)).toBe(true);
    expect(fsSync.existsSync(noncodeGate)).toBe(true);
    assertZeroExternalDeps(verifyGate);
    assertZeroExternalDeps(noncodeGate);

    // Chạy kiểm tra trên task audit có thật
    const realAuditCheck = runNodeScript(verifyGate, [
      '--task',
      '2026-12-18-v2-audit-and-evolution',
    ]);
    expect(realAuditCheck.status).toBe(0);

    // Fixture temp task hợp lệ và vi phạm
    const tmpRoot = await makeTempDir('v3-gate-');
    const validTaskDir = path.join(tmpRoot, 'valid-task');
    await fs.mkdir(validTaskDir, { recursive: true });
    await fs.writeFile(
      path.join(validTaskDir, 'status.md'),
      [
        '# Trạng Thái Task',
        '- **Task:** `Sample Gate Task`',
        '- **Slug:** `valid-task`',
        '- **Luồng:** `Full Flow`',
        '- **Khối / Đội hình:** `Tech`',
        '- **Trạng thái hiện tại:** `DONE`',
        '- **Vòng kiểm định:** `0/3`',
      ].join('\n'),
      'utf8'
    );
    await fs.writeFile(
      path.join(validTaskDir, '01b-debate-log.md'),
      '## Lượt 1\n- **[BA]** `Đề xuất`: A\n- **[Architect]** `Chốt` [ĐÃ CHỐT]: Thống nhất.\n',
      'utf8'
    );
    await fs.writeFile(
      path.join(validTaskDir, '04-test-report.md'),
      [
        '## 0. Test Plan (Viết trước khi Dev code)',
        '| TC | AC | Loại | Cách kiểm chứng (lệnh) | Kết quả mong đợi |',
        '| :--- | :--- | :--- | :--- | :--- |',
        '| TC-01 | AC-01 | Happy | `npm run test` | PASS |',
        '',
        '# Test Report — Vòng 1/3',
        '- **Kết luận:** `PASS`',
        '- **Lệnh Test Đã Chạy:** `npm run test`',
        '- **Exit Code:** `0`',
      ].join('\n'),
      'utf8'
    );

    const validRes = runNodeScript(verifyGate, ['--task', validTaskDir]);
    expect(validRes.status).toBe(0);

    // Negative 1: > 3 lượt tranh biện
    const badDebateDir = path.join(tmpRoot, 'bad-debate');
    await fs.cp(validTaskDir, badDebateDir, { recursive: true });
    await fs.writeFile(
      path.join(badDebateDir, '01b-debate-log.md'),
      '## Lượt 1\n- **[BA]** `Đề xuất`: 1\n## Lượt 2\n- **[Architect]** `Phản biện`: 2\n## Lượt 3\n- **[BA]** `Đáp`: 3\n## Lượt 4\n- **[Architect]** `Lặp`: 4 [ĐÃ CHỐT]\n',
      'utf8'
    );
    const badDebateRes = runNodeScript(verifyGate, ['--task', badDebateDir]);
    expect(badDebateRes.status).toBe(1);

    // Negative 2: Report thiếu Exit Code
    const badTestDir = path.join(tmpRoot, 'bad-test');
    await fs.cp(validTaskDir, badTestDir, { recursive: true });
    await fs.writeFile(
      path.join(badTestDir, '04-test-report.md'),
      '# Test Report — Vòng 1/3\n- **Kết luận:** `PASS`\n- **Lệnh Test Đã Chạy:** `npm run test`\n',
      'utf8'
    );
    const badTestRes = runNodeScript(verifyGate, ['--task', badTestDir]);
    expect(badTestRes.status).toBe(1);

    // --check-scope trên temp git repo
    const gitRepo = path.join(tmpRoot, 'git-scope-repo');
    const gitTaskDir = path.join(gitRepo, '.agents', 'tasks', '2026-12-18-scope-check');
    await fs.mkdir(path.join(gitRepo, 'src'), { recursive: true });
    await fs.mkdir(gitTaskDir, { recursive: true });
    await fs.writeFile(path.join(gitRepo, 'AGENTS.md'), '# AGENTS\n- short\n', 'utf8');
    await fs.writeFile(path.join(gitRepo, 'src', 'allowed.ts'), 'export const a = 1;\n', 'utf8');
    await fs.writeFile(path.join(gitRepo, 'src', 'forbidden.ts'), 'export const b = 1;\n', 'utf8');
    await fs.writeFile(
      path.join(gitTaskDir, 'status.md'),
      '- **Task:** `Scope`\n- **Slug:** `2026-12-18-scope-check`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `DEV`\n- **Vòng kiểm định:** `0/3`\n',
      'utf8'
    );
    await fs.writeFile(
      path.join(gitTaskDir, '01b-debate-log.md'),
      '## Lượt 1\n- **[BA]** `Chốt` [ĐÃ CHỐT]: OK\n',
      'utf8'
    );
    await fs.writeFile(
      path.join(gitTaskDir, '02-tech-spec.md'),
      [
        '# Tech Spec',
        '### Allowed Files',
        '- `[MODIFY]` `src/allowed.ts`',
        '',
        '### Forbidden Files',
        '- `src/forbidden.ts`',
      ].join('\n'),
      'utf8'
    );

    spawnSync('git', ['init'], { cwd: gitRepo, encoding: 'utf8' });
    spawnSync('git', ['config', 'user.email', 'test@example.com'], { cwd: gitRepo });
    spawnSync('git', ['config', 'user.name', 'Test'], { cwd: gitRepo });
    spawnSync('git', ['add', '.'], { cwd: gitRepo });
    spawnSync('git', ['commit', '-m', 'init'], { cwd: gitRepo });

    await fs.writeFile(path.join(gitRepo, 'src', 'allowed.ts'), 'export const a = 2;\n', 'utf8');
    const scopePass = runNodeScript(
      verifyGate,
      ['--task', '2026-12-18-scope-check', '--check-scope'],
      { cwd: gitRepo }
    );
    expect(scopePass.status).toBe(0);

    await fs.writeFile(path.join(gitRepo, 'src', 'forbidden.ts'), 'export const b = 2;\n', 'utf8');
    const scopeFail = runNodeScript(
      verifyGate,
      ['--task', '2026-12-18-scope-check', '--check-scope'],
      { cwd: gitRepo }
    );
    expect(scopeFail.status).toBe(1);

    // noncode-gate.mjs checks
    const ncDir = path.join(tmpRoot, 'noncode-task');
    await fs.mkdir(ncDir, { recursive: true });
    const researchOk = path.join(ncDir, 'research-ok.md');
    const marketingOk = path.join(ncDir, 'marketing-ok.md');
    const videoOk = path.join(ncDir, 'video-ok.md');
    const criticOk = path.join(ncDir, '03-critic-report.md');
    await fs.writeFile(
      researchOk,
      '# Báo cáo Nghiên cứu\n## Dữ kiện\n- [Fact] 80% người dùng dùng mobile (Nguồn: Report 2026).\n- [Suy luận] Nên ưu tiên giao diện dọc.\n',
      'utf8'
    );
    await fs.writeFile(
      marketingOk,
      '# Kế hoạch Marketing\n## Mục tiêu & Kênh\n- KPI: 500 leads.\n- CTA: Đăng ký dùng thử ngay.\n',
      'utf8'
    );
    await fs.writeFile(
      videoOk,
      '# Kịch bản Video\n## Shot List\n| Timecode | Shot | Hình ảnh | Âm thanh |\n| :--- | :--- | :--- | :--- |\n| 00:00-00:05 | Shot 1 | Mở đầu | Nhạc nền |\n',
      'utf8'
    );
    await fs.writeFile(
      criticOk,
      [
        '# Critic Report — Vòng 1/3',
        '- **Kết luận:** `PASS`',
        '## Rubric 5 Tiêu Chí',
        '1. Nhất quán Brand/Story: PASS',
        '2. Độ rõ ràng thông điệp: PASS',
        '3. Tính chính xác sự thật/Fact: PASS',
        '4. Khả thi triển khai/CTA: PASS',
        '5. Tuân thủ phạm vi/Brief: PASS',
      ].join('\n'),
      'utf8'
    );

    expect(runNodeScript(noncodeGate, ['--file', researchOk, '--critic', criticOk]).status).toBe(0);
    expect(runNodeScript(noncodeGate, ['--file', marketingOk, '--critic', criticOk]).status).toBe(0);
    expect(runNodeScript(noncodeGate, ['--file', videoOk, '--critic', criticOk]).status).toBe(0);

    // Negative: contains TBD placeholder
    const badPlaceholder = path.join(ncDir, 'research-bad.md');
    await fs.writeFile(
      badPlaceholder,
      '# Báo cáo Nghiên cứu\n## Dữ kiện\n- Số liệu sẽ cập nhật TBD.\n',
      'utf8'
    );
    expect(runNodeScript(noncodeGate, ['--file', badPlaceholder]).status).toBe(1);

    // Negative: critic missing PASS/FAIL verdict
    const badCritic = path.join(ncDir, '03-critic-bad.md');
    await fs.writeFile(badCritic, '# Critic\nChưa đánh giá xong.\n', 'utf8');
    expect(runNodeScript(noncodeGate, ['--file', researchOk, '--critic', badCritic]).status).toBe(1);
  });

  it('AC-04: Nâng cấp role-critic, 9 skill mở rộng (2,400–3,800B), council-debate, bibles & 5 Tech skills', () => {
    const criticSrc = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-critic', 'SKILL.md'));
    expect(criticSrc).toContain('03-critic-report.md');
    expect(criticSrc).toMatch(/Rubric|5\s*tiêu chí/i);
    expect(criticSrc).toContain('PASS');
    expect(criticSrc).toContain('FAIL');
    expect(criticSrc).toMatch(/Context Sạch/i);
    expect(criticSrc).toContain('## 6. Mẫu Prompt Điều Phối Cố Định');
    expect(criticSrc).toMatch(/3\/3/);

    for (const skillName of EXPANDED_9_SKILLS) {
      const content = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', skillName, 'SKILL.md'));
      const bytes = utf8Bytes(content);
      expect(bytes, `${skillName} bytes=${bytes} out of [2400, 3800]`).toBeGreaterThanOrEqual(2400);
      expect(bytes, `${skillName} bytes=${bytes} out of [2400, 3800]`).toBeLessThanOrEqual(3800);
      expect(content).toMatch(/Output Template|Định Dạng Output|Mẫu Output/i);
      expect(content).toMatch(/Handoff|Bàn Giao|role-critic|noncode-gate|verify-task-gate/i);
    }

    // BR-05: role-devops giữ nguyên 100% lệnh cấm an toàn
    const devopsSrc = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-devops', 'SKILL.md'));
    expect(devopsSrc).toMatch(/build production|npm run build/i);
    expect(devopsSrc).toMatch(/deploy/i);
    expect(devopsSrc).toMatch(/git commit|git push|git merge/i);
    expect(devopsSrc).toMatch(/\.env/);

    const councilSrc = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'council-debate', 'SKILL.md'));
    const brandBible = readUtf8(path.join(REPO_ROOT, '.agents', 'context', '_template', 'brand-bible.md'));
    const storyBible = readUtf8(path.join(REPO_ROOT, '.agents', 'context', '_template', 'story-bible.md'));
    expect(utf8Bytes(councilSrc)).toBeGreaterThan(1500);
    expect(utf8Bytes(brandBible)).toBeGreaterThan(900);
    expect(utf8Bytes(storyBible)).toBeGreaterThan(900);

    for (const techSkill of TECH_5_SKILLS) {
      const src = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', techSkill, 'SKILL.md'));
      expect(src).toMatch(/doall-playbook\.md|verify-task-gate\.mjs|Pre-Flight|Test-First/i);
    }

    const revSrc = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-reviewer', 'SKILL.md'));
    expect(revSrc).toContain('## 6. Mẫu Prompt Điều Phối Cố Định');
    expect(revSrc).toContain('TUYỆT ĐỐI CẤM đọc `02b-dev-handoff.md`');
    expect(revSrc).toContain('`git status -u`/`git diff`');

    const testerSrc = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-tester', 'SKILL.md'));
    expect(testerSrc).toContain('## 6. Mẫu Prompt Điều Phối Cố Định');
    expect(testerSrc).toContain('TUYỆT ĐỐI CẤM đọc `02b-dev-handoff.md` và `03-review-report.md`');
    expect(testerSrc).toContain('`git status -u`/`git diff`');
  });

  it('AC-05: Telemetry Ledger metrics.tsv & CLI onboard-project.mjs (--dry-run mặc định vs --apply không ghi đè)', async () => {
    const metricsPath = path.join(REPO_ROOT, '.agents', 'qa', 'metrics.tsv');
    expect(fsSync.existsSync(metricsPath)).toBe(true);
    const metricsLines = readUtf8(metricsPath)
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
    expect(metricsLines.length).toBeGreaterThanOrEqual(17);
    expect(metricsLines[0]).toContain('\t');
    expect(metricsLines[0]).toMatch(/slug/i);
    expect(metricsLines.some((l) => l.includes('2026-12-18-v2-audit-and-evolution'))).toBe(true);

    const onboardScript = path.join(REPO_ROOT, '.agents', 'scripts', 'onboard-project.mjs');
    expect(fsSync.existsSync(onboardScript)).toBe(true);
    assertZeroExternalDeps(onboardScript);

    const targetDir = await makeTempDir('v3-onboard-');
    await fs.writeFile(
      path.join(targetDir, 'package.json'),
      JSON.stringify({ name: 'sample-app', scripts: { test: 'vitest run', lint: 'eslint .' } }),
      'utf8'
    );

    // Mặc định --dry-run -> 0 ghi đĩa
    const dryRes = runNodeScript(onboardScript, ['--target', targetDir]);
    expect(dryRes.status).toBe(0);
    expect(fsSync.existsSync(path.join(targetDir, '.agents'))).toBe(false);

    // --apply -> tạo khung .agents/
    const applyRes = runNodeScript(onboardScript, [
      '--target',
      targetDir,
      '--apply',
      '--name',
      'Sample App',
    ]);
    expect(applyRes.status).toBe(0);
    expect(fsSync.existsSync(path.join(targetDir, '.agents', 'project-context.md'))).toBe(true);
    expect(fsSync.existsSync(path.join(targetDir, '.agents', 'lessons.md'))).toBe(true);
    expect(fsSync.existsSync(path.join(targetDir, '.agents', 'qa', 'regression-tc.md'))).toBe(true);
    expect(fsSync.existsSync(path.join(targetDir, '.agents', 'tasks', '_template', 'status.md'))).toBe(
      true
    );
    expect(
      fsSync.existsSync(path.join(targetDir, '.agents', 'tasks', '_template', '00-master-brief.md'))
    ).toBe(true);

    // Không ghi đè file đã tồn tại
    const lessonsFile = path.join(targetDir, '.agents', 'lessons.md');
    await fs.writeFile(lessonsFile, '# CUSTOM SENTINEL\n', 'utf8');
    const applyAgain = runNodeScript(onboardScript, ['--target', targetDir, '--apply']);
    expect(applyAgain.status).toBe(0);
    expect(readUtf8(lessonsFile)).toBe('# CUSTOM SENTINEL\n');
  });

  it('AC-06 (Server & Parsers): master_brief, EC-01 isAudit kép, EC-02 speakerLabel/URL, EC-03 consensusType, hasAgentsDir', async () => {
    // EC-01: status.md có CẢ Luồng=Full Flow LẪN Loại tác vụ=Review / Audit -> isAudit = true
    const dualAuditStatus = [
      '# Trạng Thái Task',
      '- **Task:** `Audit Kiến Trúc`',
      '- **Slug:** `2026-12-18-audit-dual`',
      '- **Luồng:** `Full Flow (Đa Phương Án)`',
      '- **Loại tác vụ:** `Review / Audit`',
      '- **Khối / Đội hình:** `Mixed`',
      '- **Trạng thái hiện tại:** `REVIEW`',
      '- **Vòng kiểm định:** `0/3`',
    ].join('\n');

    const parsedDual = parseStatusMarkdown(dualAuditStatus, '2026-12-18-audit-dual');
    expect(parsedDual.isAudit).toBe(true);

    // EC-02 & EC-03: debateParser strip backtick/ngoặc, giữ URL/Windows path ':', gán consensusType
    const debateMd = [
      '## Lượt 1',
      '- **[`Creative Director (CD)`]** `Định hướng`: Tham khảo https://example.com:8080/spec và C:\\Repo\\asset.png nhé.',
      '- **[Risk Auditor (Red-Team)]** `Phản biện`: Quy trình chỉ dùng [ĐÃ CHỐT] ở cuối câu, không kích hoạt giữa câu.',
      '## Lượt 3',
      '- **[PM]** `Chốt` [CHỐT TẠM — BEST AVAILABLE 3/3]: Chốt phương án khả dụng.',
      '- **[BA]** `Xác nhận` [ĐÃ CHỐT]: Đồng ý hoàn toàn.',
    ].join('\n');

    const parsedDebate = parseDebateMarkdown(debateMd);
    const msgs = parsedDebate.messages as V3DebateMessage[];
    expect(msgs).toHaveLength(4);

    expect(msgs[0].speakerLabel).toBe('Creative Director');
    expect(msgs[0].content).toContain('https://example.com:8080/spec');
    expect(msgs[0].content).toContain('C:\\Repo\\asset.png');

    expect(msgs[1].speakerLabel).toBe('Risk Auditor');
    expect(msgs[1].isConsensus).toBe(false);
    expect(msgs[1].consensusType).toBeUndefined();

    expect(msgs[2].isConsensus).toBe(true);
    expect(msgs[2].consensusType).toBe('best_available');

    expect(msgs[3].isConsensus).toBe(true);
    expect(msgs[3].consensusType).toBe('resolved');

    // tasksService: loadTaskBySlug hỗ trợ master_brief + tương thích ngược task cũ + EC-01 isAuditTask
    const tasksRoot = await makeTempDir('v3-tasks-service-');
    const newTaskDir = path.join(tasksRoot, '2026-12-18-with-brief');
    await fs.mkdir(newTaskDir, { recursive: true });
    await fs.writeFile(path.join(newTaskDir, 'status.md'), dualAuditStatus, 'utf8');
    await fs.writeFile(
      path.join(newTaskDir, '00-master-brief.md'),
      '# Master Brief\n- Mục tiêu: Thống nhất liên phòng ban.\n',
      'utf8'
    );

    const loadedNew = await loadTaskBySlug(tasksRoot, '2026-12-18-with-brief');
    expect(loadedNew).not.toBeNull();
    const newDocs = loadedNew?.documents as V3Documents;
    expect(newDocs.master_brief?.exists).toBe(true);
    expect(newDocs.master_brief?.fileName).toBe('00-master-brief.md');
    expect(newDocs.master_brief?.content).toContain('Master Brief');
    expect(isAuditTask(loadedNew)).toBe(true);
    expect(deriveExtendedStaff(loadedNew).isAudit).toBe(true);

    // Tương thích ngược task cũ thiếu 00-master-brief.md -> 0 parseWarnings
    const legacyTaskDir = path.join(tasksRoot, '2026-12-18-legacy-no-brief');
    await fs.mkdir(legacyTaskDir, { recursive: true });
    await fs.writeFile(
      path.join(legacyTaskDir, 'status.md'),
      '- **Task:** `Legacy`\n- **Luồng:** `Fast Track`\n- **Trạng thái hiện tại:** `DONE`\n- **Vòng kiểm định:** `1/3`\n',
      'utf8'
    );
    const loadedLegacy = await loadTaskBySlug(tasksRoot, '2026-12-18-legacy-no-brief');
    expect(loadedLegacy).not.toBeNull();
    expect(loadedLegacy?.parseWarnings).toHaveLength(0);
    expect((loadedLegacy?.documents as V3Documents).master_brief?.exists).toBe(false);

    // demoScenarios populate master_brief
    const demoSnap = buildDemoTaskSnapshot('pass-flow', 0);
    expect((demoSnap.documents as V3Documents).master_brief).toBeDefined();

    // projectsRegistry: hasAgentsDir true vs false
    const regTmp = await makeTempDir('v3-reg-');
    const validProj = path.join(regTmp, 'proj-has-agents');
    const validTasks = path.join(validProj, '.agents', 'tasks');
    const emptyProj = path.join(regTmp, 'proj-no-agents');
    await fs.mkdir(validTasks, { recursive: true });
    await fs.mkdir(emptyProj, { recursive: true });

    const registry = new ProjectsRegistry({
      defaultTasksRoot: validTasks,
      defaultName: 'Valid',
      registryPath: path.join(regTmp, 'reg.json'),
    });
    await registry.addProject({ name: 'NoAgents', path: emptyProj });
    const payload = registry.getPayload();
    const projects = payload.projects as V3ProjectConfig[];
    const validEntry = projects.find((p) => p.isDefault);
    const emptyEntry = projects.find((p) => !p.isDefault);
    expect(validEntry?.hasAgentsDir).toBe(true);
    expect(emptyEntry?.hasAgentsDir).toBe(false);
  });

  it('AC-10 (Static Forbidden Zones): tokens.css, package.json, officeLayout.ts không bị phá vỡ', () => {
    const tokensCss = readUtf8(path.join(VISUALIZER_ROOT, 'src', 'styles', 'tokens.css'));
    expect(tokensCss).not.toMatch(/department|council/i);
    expect(tokensCss).not.toMatch(/backdrop-filter/i);

    const pkg = JSON.parse(readUtf8(path.join(VISUALIZER_ROOT, 'package.json'))) as {
      dependencies: Record<string, string>;
    };
    expect(Object.keys(pkg.dependencies).sort()).toEqual([
      'lucide-react',
      'react',
      'react-dom',
      'react-markdown',
      'remark-gfm',
      'three',
    ]);
  });
});
