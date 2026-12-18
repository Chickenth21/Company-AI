// @vitest-environment node
import { spawnSync } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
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
import {
  ALL_17_SKILLS,
  EXPANDED_9_SKILLS,
  GLOBAL_PLUGIN_DIR,
  NONCODE_GATE_PATH,
  REPO_ROOT,
  STAGING_SYNC_DIR,
  TECH_5_SKILLS,
  VERIFY_GATE_PATH,
  assertAgentsCoreKeywords,
  assertStaticLockedVisualizerFiles,
  assertZeroExternalDeps,
  cleanupTempDirs,
  makeTempDir,
  readUtf8,
  runNodeScript,
  sha256,
  utf8Bytes,
} from './helpers/governanceFixtures';

type V3DebateMessage = DebateMessage & { consensusType?: 'resolved' | 'best_available' };
type V3ProjectConfig = ProjectConfig & { hasAgentsDir?: boolean };
type V3Documents = TaskSnapshot['documents'] & { master_brief?: TaskDocument; council_synthesis?: TaskDocument };

const tempDirs: string[] = [];

class HookExitSignal extends Error {
  code: number;
  constructor(code: number) {
    super(`HOOK_EXIT_${code}`);
    this.code = code;
  }
}

function runHookInVmFallback(hookSource: string, stdinPayload: string): { status: number; stdout: string } {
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
      stdout: { write: (chunk: string) => { if (!exited) stdout += String(chunk); return true; } },
      exit: (code = 0) => { if (!exited) { exitCode = code; exited = true; } throw new HookExitSignal(code); },
    },
  };
  try {
    vm.runInNewContext(hookSource, sandbox);
  } catch (err) {
    if (!(err instanceof HookExitSignal)) throw err;
  }
  return { status: exitCode, stdout: stdout.trim() };
}

afterEach(() => cleanupTempDirs(tempDirs));

describe('Công Ty AI v3 — Core, Governance, CLI Gates & Server Contracts (AC-01..AC-06, AC-10)', () => {
  it('AC-01: 2-Tier AGENTS.md Token Diet (WS <= 10,500B, Global <= 8,000B, doall-playbook.md) & bảo toàn 100% từ khóa nền', () => {
    const playbookPath = path.join(REPO_ROOT, '.agents', 'workflows', 'doall-playbook.md');
    expect(fsSync.existsSync(playbookPath)).toBe(true);
    const playbook = readUtf8(playbookPath);
    expect(utf8Bytes(playbook)).toBeGreaterThan(500);
    for (const pat of [/#doall|#taskall/i, /scratch\//, /numstat/, /cmd \/c rmdir/i, /git worktree list/]) expect(playbook).toMatch(pat);

    const wsContent = readUtf8(path.join(REPO_ROOT, 'AGENTS.md'));
    expect(utf8Bytes(wsContent)).toBeLessThanOrEqual(10500);
    assertAgentsCoreKeywords(wsContent, true);

    const globalSyncAgents = path.join(STAGING_SYNC_DIR, 'rules', 'AGENTS.md');
    const targetGlobalAgents = fsSync.existsSync(globalSyncAgents) ? globalSyncAgents : path.join(GLOBAL_PLUGIN_DIR, 'rules', 'AGENTS.md');
    expect(fsSync.existsSync(targetGlobalAgents)).toBe(true);
    const glContent = readUtf8(targetGlobalAgents);
    expect(utf8Bytes(glContent)).toBeLessThanOrEqual(8000);
    expect(glContent).toContain('# AGENTS.md — Nội Quy & Bộ Điều Phối Công Ty AI (Global Plugin)');
    expect(glContent).toContain('Ưu tiên bản Workspace');
    expect(glContent).toContain('Zero-Config Fallback');
    assertAgentsCoreKeywords(glContent, true);
  });

  it('AC-02: Drift closure (_template/00-master-brief.md, README, project-context, hook MAX_STDIN_BYTES=65536, Global v2.1.0 & 17/17 SHA256 sync)', () => {
    const masterBriefTpl = path.join(REPO_ROOT, '.agents', 'tasks', '_template', '00-master-brief.md');
    expect(fsSync.existsSync(masterBriefTpl)).toBe(true);
    expect(utf8Bytes(readUtf8(masterBriefTpl))).toBeGreaterThan(100);

    const readme = readUtf8(path.join(REPO_ROOT, 'README.md'));
    expect(readme).toMatch(/17\s*(?:skills|nhân sự)/i);
    expect(readme).toMatch(/4\s*Khối/i);
    for (const s of ['verify-task-gate.mjs', 'noncode-gate.mjs', 'onboard-project.mjs']) expect(readme).toContain(s);

    const projectCtx = readUtf8(path.join(REPO_ROOT, '.agents', 'project-context.md'));
    expect(projectCtx).toMatch(/17/);
    expect(projectCtx).toMatch(/4\s*Khối/i);
    for (const s of ['verify-task-gate.mjs', 'noncode-gate.mjs', 'officeLayout.ts', 'package.json']) expect(projectCtx).toContain(s);

    const hookPath = path.join(REPO_ROOT, '.agents', 'hooks-staging', 'check-task-flag.cjs');
    const hookSrc = readUtf8(hookPath);
    expect(hookSrc).toMatch(/MAX_STDIN_BYTES\s*=\s*65536/);

    const oversizedPayload = JSON.stringify({ invocationNum: 1, lastUserInput: `#do ${'x'.repeat(70000)}` });
    const cliBig = runNodeScript(hookPath, [], { input: oversizedPayload });
    expect(cliBig.status).toBe(0);
    expect(cliBig.stdout).toBe('{}');

    const vmBig = runHookInVmFallback(hookSrc, oversizedPayload);
    expect(vmBig.status).toBe(0);
    expect(vmBig.stdout).toBe('{}');

    const vmNormal = runHookInVmFallback(hookSrc, JSON.stringify({ invocationNum: 1, lastUserInput: '#do sửa nhanh UI' }));
    expect(vmNormal.status).toBe(0);
    expect(vmNormal.stdout).toContain('#do/#task');

    const syncRoot = fsSync.existsSync(STAGING_SYNC_DIR) ? STAGING_SYNC_DIR : GLOBAL_PLUGIN_DIR;
    const pluginJsonPath = path.join(syncRoot, 'plugin.json');
    expect(fsSync.existsSync(pluginJsonPath)).toBe(true);
    expect((JSON.parse(readUtf8(pluginJsonPath)) as { version?: string }).version).toBe('2.1.0');

    const globalReadmePath = path.join(syncRoot, 'README.md');
    expect(fsSync.existsSync(globalReadmePath)).toBe(true);
    expect(readUtf8(globalReadmePath)).toMatch(/17|4\s*Khối|v3/i);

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
    expect(fsSync.existsSync(VERIFY_GATE_PATH)).toBe(true);
    expect(fsSync.existsSync(NONCODE_GATE_PATH)).toBe(true);
    assertZeroExternalDeps(VERIFY_GATE_PATH, true);
    assertZeroExternalDeps(NONCODE_GATE_PATH, true);
    expect(runNodeScript(VERIFY_GATE_PATH, ['--task', '2026-12-18-v2-audit-and-evolution']).status).toBe(0);

    const tmpRoot = await makeTempDir(tempDirs, 'v3-gate-');
    const validTaskDir = path.join(tmpRoot, 'valid-task');
    await fs.mkdir(validTaskDir, { recursive: true });
    await fs.writeFile(
      path.join(validTaskDir, 'status.md'),
      '# Trạng Thái Task\n- **Task:** `Sample Gate Task`\n- **Slug:** `valid-task`\n- **Luồng:** `Full Flow`\n- **Khối / Đội hình:** `Tech`\n- **Trạng thái hiện tại:** `DONE`\n- **Vòng kiểm định:** `0/3`\n',
      'utf8'
    );
    await fs.writeFile(path.join(validTaskDir, '01b-debate-log.md'), '## Lượt 1\n- **[BA]** `Đề xuất`: A\n- **[Architect]** `Chốt` [ĐÃ CHỐT]: Thống nhất.\n', 'utf8');
    await fs.writeFile(
      path.join(validTaskDir, '04-test-report.md'),
      '## 0. Test Plan (Viết trước khi Dev code)\n| TC | AC | Loại | Cách kiểm chứng (lệnh) | Kết quả mong đợi |\n| :--- | :--- | :--- | :--- | :--- |\n| TC-01 | AC-01 | Happy | `npm run test` | PASS |\n\n# Test Report — Vòng 1/3\n- **Kết luận:** `PASS`\n- **Lệnh Test Đã Chạy:** `npm run test`\n- **Exit Code:** `0`\n',
      'utf8'
    );
    expect(runNodeScript(VERIFY_GATE_PATH, ['--task', validTaskDir]).status).toBe(0);

    const badDebateDir = path.join(tmpRoot, 'bad-debate');
    await fs.cp(validTaskDir, badDebateDir, { recursive: true });
    await fs.writeFile(path.join(badDebateDir, '01b-debate-log.md'), '## Lượt 1\n- **[BA]** `Đề xuất`: 1\n## Lượt 2\n- **[Architect]** `Phản biện`: 2\n## Lượt 3\n- **[BA]** `Đáp`: 3\n## Lượt 4\n- **[Architect]** `Lặp`: 4 [ĐÃ CHỐT]\n', 'utf8');
    expect(runNodeScript(VERIFY_GATE_PATH, ['--task', badDebateDir]).status).toBe(1);

    const badTestDir = path.join(tmpRoot, 'bad-test');
    await fs.cp(validTaskDir, badTestDir, { recursive: true });
    await fs.writeFile(path.join(badTestDir, '04-test-report.md'), '# Test Report — Vòng 1/3\n- **Kết luận:** `PASS`\n- **Lệnh Test Đã Chạy:** `npm run test`\n', 'utf8');
    expect(runNodeScript(VERIFY_GATE_PATH, ['--task', badTestDir]).status).toBe(1);

    const gitRepo = path.join(tmpRoot, 'git-scope-repo');
    const gitTaskDir = path.join(gitRepo, '.agents', 'tasks', '2026-12-18-scope-check');
    await fs.mkdir(path.join(gitRepo, 'src'), { recursive: true });
    await fs.mkdir(gitTaskDir, { recursive: true });
    await fs.writeFile(path.join(gitRepo, 'AGENTS.md'), '# AGENTS\n- short\n', 'utf8');
    await fs.writeFile(path.join(gitRepo, 'src', 'allowed.ts'), 'export const a = 1;\n', 'utf8');
    await fs.writeFile(path.join(gitRepo, 'src', 'forbidden.ts'), 'export const b = 1;\n', 'utf8');
    await fs.writeFile(path.join(gitTaskDir, 'status.md'), '- **Task:** `Scope`\n- **Slug:** `2026-12-18-scope-check`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `DEV`\n- **Vòng kiểm định:** `0/3`\n', 'utf8');
    await fs.writeFile(path.join(gitTaskDir, '01b-debate-log.md'), '## Lượt 1\n- **[BA]** `Chốt` [ĐÃ CHỐT]: OK\n', 'utf8');
    await fs.writeFile(path.join(gitTaskDir, '02-tech-spec.md'), '# Tech Spec\n### Allowed Files\n- `[MODIFY]` `src/allowed.ts`\n\n### Forbidden Files\n- `src/forbidden.ts`\n', 'utf8');

    spawnSync('git', ['init'], { cwd: gitRepo, encoding: 'utf8' });
    spawnSync('git', ['config', 'user.email', 'test@example.com'], { cwd: gitRepo });
    spawnSync('git', ['config', 'user.name', 'Test'], { cwd: gitRepo });
    spawnSync('git', ['add', '.'], { cwd: gitRepo });
    spawnSync('git', ['commit', '-m', 'init'], { cwd: gitRepo });

    await fs.writeFile(path.join(gitRepo, 'src', 'allowed.ts'), 'export const a = 2;\n', 'utf8');
    expect(runNodeScript(VERIFY_GATE_PATH, ['--task', '2026-12-18-scope-check', '--check-scope'], { cwd: gitRepo }).status).toBe(0);

    await fs.writeFile(path.join(gitRepo, 'src', 'forbidden.ts'), 'export const b = 2;\n', 'utf8');
    expect(runNodeScript(VERIFY_GATE_PATH, ['--task', '2026-12-18-scope-check', '--check-scope'], { cwd: gitRepo }).status).toBe(1);

    const ncDir = path.join(tmpRoot, 'noncode-task');
    await fs.mkdir(ncDir, { recursive: true });
    const [researchOk, marketingOk, videoOk, criticOk] = ['research-ok.md', 'marketing-ok.md', 'video-ok.md', '03-critic-report.md'].map((f) => path.join(ncDir, f));
    await fs.writeFile(researchOk, '# Báo cáo Nghiên cứu\n## Dữ kiện\n- [Fact] 80% người dùng dùng mobile (Nguồn: Report 2026).\n- [Suy luận] Nên ưu tiên giao diện dọc.\n', 'utf8');
    await fs.writeFile(marketingOk, '# Kế hoạch Marketing\n## Mục tiêu & Kênh\n- KPI: 500 leads.\n- CTA: Đăng ký dùng thử ngay.\n', 'utf8');
    await fs.writeFile(videoOk, '# Kịch bản Video\n## Shot List\n| Timecode | Shot | Hình ảnh | Âm thanh |\n| :--- | :--- | :--- | :--- |\n| 00:00-00:05 | Shot 1 | Mở đầu | Nhạc nền |\n', 'utf8');
    await fs.writeFile(criticOk, '# Critic Report — Vòng 1/3\n- **Kết luận:** `PASS`\n## Rubric 5 Tiêu Chí\n1. Nhất quán Brand/Story: PASS\n2. Độ rõ ràng thông điệp: PASS\n3. Tính chính xác sự thật/Fact: PASS\n4. Khả thi triển khai/CTA: PASS\n5. Tuân thủ phạm vi/Brief: PASS\n', 'utf8');

    for (const f of [researchOk, marketingOk, videoOk]) {
      expect(runNodeScript(NONCODE_GATE_PATH, ['--file', f, '--critic', criticOk]).status).toBe(0);
    }

    const badPlaceholder = path.join(ncDir, 'research-bad.md');
    await fs.writeFile(badPlaceholder, '# Báo cáo Nghiên cứu\n## Dữ kiện\n- Số liệu sẽ cập nhật TBD.\n', 'utf8');
    expect(runNodeScript(NONCODE_GATE_PATH, ['--file', badPlaceholder]).status).toBe(1);

    const badCritic = path.join(ncDir, '03-critic-bad.md');
    await fs.writeFile(badCritic, '# Critic\nChưa đánh giá xong.\n', 'utf8');
    expect(runNodeScript(NONCODE_GATE_PATH, ['--file', researchOk, '--critic', badCritic]).status).toBe(1);
  });

  it('AC-04: Nâng cấp role-critic, 9 skill mở rộng (2,400–3,800B), council-debate, bibles & 5 Tech skills', () => {
    const criticSrc = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-critic', 'SKILL.md'));
    for (const s of ['03-critic-report.md', 'PASS', 'FAIL', '## 6. Mẫu Prompt Điều Phối Cố Định']) expect(criticSrc).toContain(s);
    for (const p of [/Rubric|5\s*tiêu chí/i, /Context Sạch/i, /3\/3/]) expect(criticSrc).toMatch(p);

    for (const skillName of EXPANDED_9_SKILLS) {
      const content = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', skillName, 'SKILL.md'));
      const bytes = utf8Bytes(content);
      expect(bytes, `${skillName} bytes=${bytes} out of [2400, 3800]`).toBeGreaterThanOrEqual(2400);
      expect(bytes, `${skillName} bytes=${bytes} out of [2400, 3800]`).toBeLessThanOrEqual(3800);
      expect(content).toMatch(/Output Template|Định Dạng Output|Mẫu Output/i);
      expect(content).toMatch(/Handoff|Bàn Giao|role-critic|noncode-gate|verify-task-gate/i);
    }

    const devopsSrc = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-devops', 'SKILL.md'));
    for (const pat of [/build production|npm run build/i, /deploy/i, /git commit|git push|git merge/i, /\.env/]) expect(devopsSrc).toMatch(pat);

    expect(utf8Bytes(readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'council-debate', 'SKILL.md')))).toBeGreaterThan(1500);
    expect(utf8Bytes(readUtf8(path.join(REPO_ROOT, '.agents', 'context', '_template', 'brand-bible.md')))).toBeGreaterThan(900);
    expect(utf8Bytes(readUtf8(path.join(REPO_ROOT, '.agents', 'context', '_template', 'story-bible.md')))).toBeGreaterThan(900);

    for (const techSkill of TECH_5_SKILLS) {
      expect(readUtf8(path.join(REPO_ROOT, '.agents', 'skills', techSkill, 'SKILL.md'))).toMatch(/doall-playbook\.md|verify-task-gate\.mjs|Pre-Flight|Test-First/i);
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
    const metricsLines = readUtf8(metricsPath).split(/\r?\n/).filter((l) => l.trim().length > 0);
    expect(metricsLines.length).toBeGreaterThanOrEqual(17);
    expect(metricsLines[0]).toContain('\t');
    expect(metricsLines[0]).toMatch(/slug/i);
    expect(metricsLines.some((l) => l.includes('2026-12-18-v2-audit-and-evolution'))).toBe(true);

    const onboardScript = path.join(REPO_ROOT, '.agents', 'scripts', 'onboard-project.mjs');
    expect(fsSync.existsSync(onboardScript)).toBe(true);
    assertZeroExternalDeps(onboardScript, true);

    const targetDir = await makeTempDir(tempDirs, 'v3-onboard-');
    await fs.writeFile(path.join(targetDir, 'package.json'), JSON.stringify({ name: 'sample-app', scripts: { test: 'vitest run', lint: 'eslint .' } }), 'utf8');

    expect(runNodeScript(onboardScript, ['--target', targetDir]).status).toBe(0);
    expect(fsSync.existsSync(path.join(targetDir, '.agents'))).toBe(false);

    expect(runNodeScript(onboardScript, ['--target', targetDir, '--apply', '--name', 'Sample App']).status).toBe(0);
    for (const rel of [
      ['.agents', 'project-context.md'],
      ['.agents', 'lessons.md'],
      ['.agents', 'qa', 'regression-tc.md'],
      ['.agents', 'tasks', '_template', 'status.md'],
      ['.agents', 'tasks', '_template', '00-master-brief.md'],
    ]) {
      expect(fsSync.existsSync(path.join(targetDir, ...rel))).toBe(true);
    }

    const lessonsFile = path.join(targetDir, '.agents', 'lessons.md');
    await fs.writeFile(lessonsFile, '# CUSTOM SENTINEL\n', 'utf8');
    expect(runNodeScript(onboardScript, ['--target', targetDir, '--apply']).status).toBe(0);
    expect(readUtf8(lessonsFile)).toBe('# CUSTOM SENTINEL\n');
  });

  it('AC-06 (Server & Parsers): master_brief, EC-01 isAudit kép, EC-02 speakerLabel/URL, EC-03 consensusType, hasAgentsDir', async () => {
    const dualAuditStatus = '# Trạng Thái Task\n- **Task:** `Audit Kiến Trúc`\n- **Slug:** `2026-12-18-audit-dual`\n- **Luồng:** `Full Flow (Đa Phương Án)`\n- **Loại tác vụ:** `Review / Audit`\n- **Khối / Đội hình:** `Mixed`\n- **Trạng thái hiện tại:** `REVIEW`\n- **Vòng kiểm định:** `0/3`\n';
    expect(parseStatusMarkdown(dualAuditStatus, '2026-12-18-audit-dual').isAudit).toBe(true);

    const parsedDebate = parseDebateMarkdown([
      '## Lượt 1',
      '- **[`Creative Director (CD)`]** `Định hướng`: Tham khảo https://example.com:8080/spec và C:\\Repo\\asset.png nhé.',
      '- **[Risk Auditor (Red-Team)]** `Phản biện`: Quy trình chỉ dùng [ĐÃ CHỐT] ở cuối câu, không kích hoạt giữa câu.',
      '## Lượt 3',
      '- **[PM]** `Chốt` [CHỐT TẠM — BEST AVAILABLE 3/3]: Chốt phương án khả dụng.',
      '- **[BA]** `Xác nhận` [ĐÃ CHỐT]: Đồng ý hoàn toàn.',
    ].join('\n'));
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

    const tasksRoot = await makeTempDir(tempDirs, 'v3-tasks-service-');
    const newTaskDir = path.join(tasksRoot, '2026-12-18-with-brief');
    await fs.mkdir(newTaskDir, { recursive: true });
    await fs.writeFile(path.join(newTaskDir, 'status.md'), dualAuditStatus, 'utf8');
    await fs.writeFile(path.join(newTaskDir, '00-master-brief.md'), '# Master Brief\n- Mục tiêu: Thống nhất liên phòng ban.\n', 'utf8');

    const loadedNew = await loadTaskBySlug(tasksRoot, '2026-12-18-with-brief');
    expect(loadedNew).not.toBeNull();
    const newDocs = loadedNew?.documents as V3Documents;
    expect(newDocs.master_brief?.exists).toBe(true);
    expect(newDocs.master_brief?.fileName).toBe('00-master-brief.md');
    expect(newDocs.master_brief?.content).toContain('Master Brief');
    expect(isAuditTask(loadedNew)).toBe(true);
    expect(deriveExtendedStaff(loadedNew).isAudit).toBe(true);

    const legacyTaskDir = path.join(tasksRoot, '2026-12-18-legacy-no-brief');
    await fs.mkdir(legacyTaskDir, { recursive: true });
    await fs.writeFile(path.join(legacyTaskDir, 'status.md'), '- **Task:** `Legacy`\n- **Luồng:** `Fast Track`\n- **Trạng thái hiện tại:** `DONE`\n- **Vòng kiểm định:** `1/3`\n', 'utf8');
    const loadedLegacy = await loadTaskBySlug(tasksRoot, '2026-12-18-legacy-no-brief');
    expect(loadedLegacy).not.toBeNull();
    expect(loadedLegacy?.parseWarnings).toHaveLength(0);
    expect((loadedLegacy?.documents as V3Documents).master_brief?.exists).toBe(false);

    expect((buildDemoTaskSnapshot('pass-flow', 0).documents as V3Documents).master_brief).toBeDefined();

    const regTmp = await makeTempDir(tempDirs, 'v3-reg-');
    const validProj = path.join(regTmp, 'proj-has-agents');
    const emptyProj = path.join(regTmp, 'proj-no-agents');
    await fs.mkdir(path.join(validProj, '.agents', 'tasks'), { recursive: true });
    await fs.mkdir(emptyProj, { recursive: true });

    const registry = new ProjectsRegistry({ defaultTasksRoot: path.join(validProj, '.agents', 'tasks'), defaultName: 'Valid', registryPath: path.join(regTmp, 'reg.json') });
    await registry.addProject({ name: 'NoAgents', path: emptyProj });
    const projects = registry.getPayload().projects as V3ProjectConfig[];
    expect(projects.find((p) => p.isDefault)?.hasAgentsDir).toBe(true);
    expect(projects.find((p) => !p.isDefault)?.hasAgentsDir).toBe(false);
  });

  it('AC-10 (Static Forbidden Zones): tokens.css, package.json, officeLayout.ts không bị phá vỡ', () => {
    assertStaticLockedVisualizerFiles();
  });
});
