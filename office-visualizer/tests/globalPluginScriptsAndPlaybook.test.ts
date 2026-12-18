// @vitest-environment node
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ALL_17_SKILLS,
  EXPANDED_9_SKILLS,
  FALLBACK_16_SKILLS,
  FALLBACK_8_PLAYBOOKS,
  GLOBAL_PLUGIN_DIR,
  LOCKED_SECTION_6_CRITIC,
  LOCKED_SECTION_6_REVIEWER,
  LOCKED_SECTION_6_TESTER,
  REPO_ROOT,
  STAGING_SYNC_DIR,
  VISUALIZER_ROOT,
  assertZeroExternalDeps,
  cleanupTempDirs,
  extractSection6,
  makeTempDir,
  readUtf8,
  runHookInVm,
  runNodeScript,
  sha256,
  shouldVerifyInstalledGlobalPlugin,
  utf8Bytes,
} from './helpers/governanceFixtures';

const tempDirs: string[] = [];
afterEach(() => cleanupTempDirs(tempDirs));

describe('Global Plugin Scripts & Playbook Packaging + Fallback (AC-01..AC-05)', () => {
  it('AC-01: Đóng gói scripts/noncode-gate.mjs, scripts/verify-task-gate.mjs, workflows/doall-playbook.md (SHA256 1:1, 0-dep, plugin.json 2.1.0)', () => {
    const pluginJsonPath = path.join(STAGING_SYNC_DIR, 'plugin.json');
    expect(fsSync.existsSync(pluginJsonPath)).toBe(true);
    expect((JSON.parse(readUtf8(pluginJsonPath)) as { version?: string }).version).toBe('2.1.0');

    const artifacts = [
      { rel: ['scripts', 'noncode-gate.mjs'], ws: ['.agents', 'scripts', 'noncode-gate.mjs'], isScript: true },
      { rel: ['scripts', 'verify-task-gate.mjs'], ws: ['.agents', 'scripts', 'verify-task-gate.mjs'], isScript: true },
      { rel: ['workflows', 'doall-playbook.md'], ws: ['.agents', 'workflows', 'doall-playbook.md'], isScript: false },
    ];
    const verifyGlobal = shouldVerifyInstalledGlobalPlugin();
    for (const item of artifacts) {
      const src = path.join(REPO_ROOT, ...item.ws);
      const sync = path.join(STAGING_SYNC_DIR, ...item.rel);
      const global = path.join(GLOBAL_PLUGIN_DIR, ...item.rel);
      expect(fsSync.existsSync(src), `Thiếu file nguồn ${src}`).toBe(true);
      expect(fsSync.existsSync(sync), `Thiếu bản đóng gói staging ${sync}`).toBe(true);
      expect(sha256(sync), `SHA256 mismatch tại ${sync}`).toBe(sha256(src));
      if (item.isScript) assertZeroExternalDeps(sync);
      if (verifyGlobal) {
        expect(fsSync.existsSync(global), `Thiếu bản cài Global ${global}`).toBe(true);
        expect(sha256(global), `SHA256 mismatch tại ${global}`).toBe(sha256(src));
      }
    }
  });

  it('AC-02: Chạy bản Global Plugin từ repo ngoài trong os.tmpdir() (không .agents/scripts, AGENTS.md, .git, node_modules) cho cả PASS & FAIL', async () => {
    const syncVerifyGate = path.join(STAGING_SYNC_DIR, 'scripts', 'verify-task-gate.mjs');
    const syncNoncodeGate = path.join(STAGING_SYNC_DIR, 'scripts', 'noncode-gate.mjs');
    expect(fsSync.existsSync(syncVerifyGate)).toBe(true);
    expect(fsSync.existsSync(syncNoncodeGate)).toBe(true);

    const extRepo = await makeTempDir(tempDirs, 'ext-repo-global-plugin-');
    const validTaskDir = path.join(extRepo, 'sample-task');
    await fs.mkdir(validTaskDir, { recursive: true });
    await fs.writeFile(
      path.join(validTaskDir, 'status.md'),
      '# Trạng Thái Task\n- **Task:** `External Repo Gate Smoke`\n- **Slug:** `sample-task`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `DONE`\n- **Vòng kiểm định:** `1/3`\n',
      'utf8'
    );
    await fs.writeFile(path.join(validTaskDir, '01b-debate-log.md'), '## Lượt 1\n- **[BA]** `Đề xuất`: A\n- **[Architect]** `Chốt` [ĐÃ CHỐT]: Thống nhất.\n', 'utf8');
    await fs.writeFile(
      path.join(validTaskDir, '04-test-report.md'),
      '## 0. Test Plan (Viết trước khi Dev code)\n| TC | AC | Loại | Cách kiểm chứng (lệnh) | Kết quả mong đợi |\n| :--- | :--- | :--- | :--- | :--- |\n| TC-01 | AC-01 | Happy | `npm test` | PASS |\n\n# Test Report — Vòng 1/3\n- **Kết luận:** `PASS`\n- **Lệnh Test Đã Chạy:** `npm test`\n- **Exit Code:** `0`\n',
      'utf8'
    );
    const verifyPass = runNodeScript(syncVerifyGate, ['--task', validTaskDir], { cwd: extRepo });
    expect(verifyPass.status, verifyPass.stderr || verifyPass.stdout).toBe(0);

    const invalidTaskDir = path.join(extRepo, 'bad-task');
    await fs.mkdir(invalidTaskDir, { recursive: true });
    await fs.writeFile(path.join(invalidTaskDir, 'status.md'), '- **Task:** `Bad`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `DONE`\n- **Vòng kiểm định:** `1/3`\n', 'utf8');
    await fs.writeFile(path.join(invalidTaskDir, '01b-debate-log.md'), '## Lượt 1\n- **[BA]** `Chốt` [ĐÃ CHỐT]: OK\n', 'utf8');
    await fs.writeFile(path.join(invalidTaskDir, '04-test-report.md'), '# Test Report — Vòng 1/3\n- **Kết luận:** `PASS`\n- **Lệnh Test Đã Chạy:** `npm test`\n', 'utf8');
    expect(runNodeScript(syncVerifyGate, ['--task', invalidTaskDir], { cwd: extRepo }).status).toBe(1);

    const researchPassFile = path.join(extRepo, 'research-senior.md');
    await fs.writeFile(
      researchPassFile,
      [
        '# Báo Cáo Nghiên Cứu Ngoại Vi',
        '## 1. Câu Hỏi Quyết Định & Nguồn Tier 1',
        '- [Fact] Tier 1: 72% đội ngũ ưu tiên kiểm định tự động (https://example.com/report-2026).',
        '- [Fact] Tier 1: Chi phí sửa muộn cao gấp 6.4 lần (Nguồn: Khảo sát CTO 2026).',
        '- [Suy luận] Giữ CLI gate 0-dep giúp mọi dự án chạy ổn định.',
        '## 2. Phản Chứng & Confidence',
        '- Phản chứng: 28% nhóm nhỏ lo cấu hình phức tạp (Confidence: High).',
        '## 3. So What',
        '| Phát hiện | Nguồn | Hành động |',
        '| :--- | :--- | :--- |',
        '| 72% cần gate tự động | Tier 1 | Cung cấp Global fallback 0-dep |',
      ].join('\n'),
      'utf8'
    );
    const ncPass = runNodeScript(syncNoncodeGate, ['--strict', '--role', 'research', '--file', researchPassFile], { cwd: extRepo });
    expect(ncPass.status, ncPass.stderr || ncPass.stdout).toBe(0);

    const researchFailFile = path.join(extRepo, 'research-shallow.md');
    await fs.writeFile(researchFailFile, '# Báo Cáo Nghiên Cứu\n## Dữ kiện\n- Số liệu sẽ cập nhật TBD.\n', 'utf8');
    expect(runNodeScript(syncNoncodeGate, ['--strict', '--role', 'research', '--file', researchFailFile], { cwd: extRepo }).status).toBe(1);
  });

  it('AC-03: Global rules/AGENTS.md (<=8000B), README.md (bảng fallback 2 OS), doall-playbook.md & hook check-task-flag.cjs', () => {
    const syncAgentsPath = path.join(STAGING_SYNC_DIR, 'rules', 'AGENTS.md');
    const syncReadmePath = path.join(STAGING_SYNC_DIR, 'README.md');
    const wsDoallPath = path.join(REPO_ROOT, '.agents', 'workflows', 'doall-playbook.md');
    const wsHookPath = path.join(REPO_ROOT, '.agents', 'hooks-staging', 'check-task-flag.cjs');
    const syncHookPath = path.join(STAGING_SYNC_DIR, 'hooks', 'check-task-flag.cjs');

    const glAgents = readUtf8(syncAgentsPath);
    expect(utf8Bytes(glAgents)).toBeLessThanOrEqual(8000);
    expect(glAgents).toContain('Ưu tiên bản Workspace');
    expect(glAgents).toContain('~/.gemini/config/plugins/ai-company/');
    expect(glAgents).toContain('"$env:USERPROFILE\\.gemini\\config\\plugins\\ai-company\\');

    const glReadme = readUtf8(syncReadmePath);
    for (const p of ['scripts/noncode-gate.mjs', 'scripts/verify-task-gate.mjs', 'workflows/doall-playbook.md']) {
      expect(glReadme).toContain(`~/.gemini/config/plugins/ai-company/${p}`);
      expect(glReadme).toContain(`"$env:USERPROFILE\\.gemini\\config\\plugins\\ai-company\\${p.replace('/', '\\')}"`);
    }
    expect(readUtf8(wsDoallPath)).toMatch(/~\/\.gemini\/config\/plugins\/ai-company\/scripts\/verify-task-gate\.mjs|Global Plugin/i);

    expect(sha256(syncHookPath)).toBe(sha256(wsHookPath));
    const hookSrc = readUtf8(wsHookPath);
    expect(hookSrc).toMatch(/MAX_STDIN_BYTES\s*=\s*65536/);

    for (const input of ['#doall kiểm tra kiến trúc', '#doall #council đánh giá phương án']) {
      const res = runHookInVm(hookSrc, JSON.stringify({ invocationNum: 1, lastUserInput: input }));
      expect(res.status).toBe(0);
      expect(res.parsedMessage).toContain('doall-playbook.md');
      expect(res.parsedMessage).toMatch(/Global Plugin|~\/\.gemini\/config\/plugins\/ai-company/i);
    }
    for (const input of ['#do #council thiết kế', '#do sửa lỗi nhỏ']) {
      const res = runHookInVm(hookSrc, JSON.stringify({ invocationNum: 1, lastUserInput: input }));
      expect(res.status).toBe(0);
      expect(res.parsedMessage).not.toContain('#doall');
    }

    const resOversized = runHookInVm(hookSrc, JSON.stringify({ invocationNum: 1, lastUserInput: `#doall ${'a'.repeat(65600)}` }));
    expect(resOversized.status).toBe(0);
    expect(resOversized.stdout).toBe('{}');

    if (shouldVerifyInstalledGlobalPlugin()) {
      expect(sha256(path.join(GLOBAL_PLUGIN_DIR, 'rules', 'AGENTS.md'))).toBe(sha256(syncAgentsPath));
      expect(sha256(path.join(GLOBAL_PLUGIN_DIR, 'README.md'))).toBe(sha256(syncReadmePath));
      expect(sha256(path.join(GLOBAL_PLUGIN_DIR, 'hooks', 'check-task-flag.cjs'))).toBe(sha256(wsHookPath));
    }
  });

  it('AC-04: 16 SKILL.md & 8 playbooks nêu fallback Global Plugin, 34/34 SHA256 sync, ngân sách byte [2400, 3800] & khóa nguyên văn ## 6', () => {
    const fallbackPattern = /~\/\.gemini\/config\/plugins\/ai-company|Global Plugin/i;
    for (const s of FALLBACK_16_SKILLS) {
      expect(readUtf8(path.join(REPO_ROOT, '.agents', 'skills', s, 'SKILL.md')), `${s}/SKILL.md chưa nêu quy tắc fallback sang Global Plugin`).toMatch(fallbackPattern);
    }
    for (const s of FALLBACK_8_PLAYBOOKS) {
      expect(readUtf8(path.join(REPO_ROOT, '.agents', 'skills', s, 'references', 'playbook.md')), `${s}/references/playbook.md chưa nêu quy tắc fallback`).toMatch(fallbackPattern);
    }
    for (const s of EXPANDED_9_SKILLS) {
      const bytes = utf8Bytes(readUtf8(path.join(REPO_ROOT, '.agents', 'skills', s, 'SKILL.md')));
      expect(bytes, `${s} bytes=${bytes} ngoài [2400, 3800]`).toBeGreaterThanOrEqual(2400);
      expect(bytes, `${s} bytes=${bytes} ngoài [2400, 3800]`).toBeLessThanOrEqual(3800);
    }

    expect(extractSection6(readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-reviewer', 'SKILL.md')))).toBe(LOCKED_SECTION_6_REVIEWER);
    expect(extractSection6(readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-tester', 'SKILL.md')))).toBe(LOCKED_SECTION_6_TESTER);
    expect(extractSection6(readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-critic', 'SKILL.md')))).toBe(LOCKED_SECTION_6_CRITIC);

    const verifyGlobal = shouldVerifyInstalledGlobalPlugin();
    for (const s of ALL_17_SKILLS) {
      const wsSkill = path.join(REPO_ROOT, '.agents', 'skills', s, 'SKILL.md');
      const syncSkill = path.join(STAGING_SYNC_DIR, 'skills', s, 'SKILL.md');
      const wsPlaybook = path.join(REPO_ROOT, '.agents', 'skills', s, 'references', 'playbook.md');
      const syncPlaybook = path.join(STAGING_SYNC_DIR, 'skills', s, 'references', 'playbook.md');
      expect(utf8Bytes(readUtf8(wsPlaybook))).toBeGreaterThanOrEqual(1800);
      expect(sha256(syncSkill), `SHA256 mismatch SKILL.md (${s})`).toBe(sha256(wsSkill));
      expect(sha256(syncPlaybook), `SHA256 mismatch playbook.md (${s})`).toBe(sha256(wsPlaybook));
      if (verifyGlobal) {
        expect(sha256(path.join(GLOBAL_PLUGIN_DIR, 'skills', s, 'SKILL.md')), `Global SHA256 mismatch SKILL.md (${s})`).toBe(sha256(wsSkill));
        expect(sha256(path.join(GLOBAL_PLUGIN_DIR, 'skills', s, 'references', 'playbook.md')), `Global SHA256 mismatch playbook.md (${s})`).toBe(sha256(wsPlaybook));
      }
    }
  });

  it('AC-05 (Static Forbidden Zones): AGENTS.md <= 10500B, package.json nguyên vẹn, scripts nguồn 0-dep', () => {
    expect(utf8Bytes(readUtf8(path.join(REPO_ROOT, 'AGENTS.md')))).toBeLessThanOrEqual(10500);
    const pkg = JSON.parse(readUtf8(path.join(VISUALIZER_ROOT, 'package.json'))) as { dependencies: Record<string, string> };
    expect(Object.keys(pkg.dependencies).sort()).toEqual(['lucide-react', 'react', 'react-dom', 'react-markdown', 'remark-gfm', 'three']);
    assertZeroExternalDeps(path.join(REPO_ROOT, '.agents', 'scripts', 'noncode-gate.mjs'));
    assertZeroExternalDeps(path.join(REPO_ROOT, '.agents', 'scripts', 'verify-task-gate.mjs'));
  });
});
