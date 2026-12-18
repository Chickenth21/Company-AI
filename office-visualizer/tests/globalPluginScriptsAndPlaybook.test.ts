// @vitest-environment node
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const VISUALIZER_ROOT = path.resolve(__dirname, '..');
const STAGING_SYNC_DIR = path.join(REPO_ROOT, 'scratch', 'ai-company-global-sync');
const GLOBAL_PLUGIN_DIR = 'C:\\Users\\admin\\.gemini\\config\\plugins\\ai-company';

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

const FALLBACK_16_SKILLS = [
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
] as const;

const FALLBACK_8_PLAYBOOKS = [
  'council-debate',
  'role-critic',
  'role-designer',
  'role-marketer',
  'role-pm',
  'role-researcher',
  'role-video-producer',
  'role-writer',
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

const LOCKED_SECTION_6_REVIEWER = `## 6. Mẫu Prompt Điều Phối Cố Định
> Điều phối **bắt buộc copy nguyên văn** mẫu dưới, chỉ thay \`<task-slug>\`. **CẤM** chèn tóm tắt, lời giải thích hay "ghi chú" của Dev vào prompt.

**Mẫu 1 — Góc ① (Spec & AC Compliance):**
\`\`\`text
Bạn là \`role-reviewer\` (Góc ①: Spec & AC Compliance) cho task \`.agents/tasks/<task-slug>/\`. Đọc \`role-reviewer/SKILL.md\`, \`AGENTS.md\`, \`.agents/lessons.md\` (nếu có), \`01-brd.md\` (mục Scope & AC), \`02-tech-spec.md\`, và tự chạy \`git status -u\` / \`git diff\` (kèm đọc trực tiếp file untracked mới tạo). TUYỆT ĐỐI CẤM đọc \`02b-dev-handoff.md\` hoặc lời giải thích của Dev. Nhiệm vụ: đối chiếu từng \`AC-xx\`, kiểm tra phạm vi \`Allowed/Forbidden Files\` và cấu trúc hàm/API trong \`02-tech-spec.md\`. Phải chỉ ra ít nhất 3 rủi ro/vi phạm kèm \`file:dòng\` và mức độ (\`Blocker\`/\`Major\`/\`Minor\`); nếu code sạch không đủ 3 lỗi, KHÔNG bịa lỗi — hãy chứng minh từng \`AC-xx\` đạt chuẩn kèm \`file:dòng\` cụ thể. Không ghi file; trả kết quả có cấu trúc qua \`send_message\`.
\`\`\`

**Mẫu 2 — Góc ② (Bảo mật & Vùng Cấm):**
\`\`\`text
Bạn là \`role-reviewer\` (Góc ②: Bảo mật & Vùng Cấm) cho task \`.agents/tasks/<task-slug>/\`. Đọc \`role-reviewer/SKILL.md\`, \`AGENTS.md\`, \`.agents/project-context.md\` (nếu có), \`.agents/lessons.md\` (nếu có), \`02-tech-spec.md\` (Mục 3 & 4), và tự chạy \`git status -u\` / \`git diff\` (kèm đọc trực tiếp file untracked mới tạo). TUYỆT ĐỐI CẤM đọc \`02b-dev-handoff.md\`. Nhiệm vụ: rà soát Vùng Cấm, \`Forbidden Files\`, cài package trái phép, và rủi ro bảo mật (XSS, injection, path traversal, auth/Origin, nuốt lỗi, rò rỉ bí mật). Phải chỉ ra ít nhất 3 rủi ro/vi phạm kèm \`file:dòng\`; nếu an toàn hoàn toàn, chứng minh từng hạng mục bảo mật/Vùng Cấm đã kiểm tra kèm \`file:dòng\`. Không ghi file; trả kết quả có cấu trúc qua \`send_message\`.
\`\`\`

**Mẫu 3 — Góc ③ (Hiệu năng & Hồi quy):**
\`\`\`text
Bạn là \`role-reviewer\` (Góc ③: Hiệu năng & Hồi quy) cho task \`.agents/tasks/<task-slug>/\`. Đọc \`role-reviewer/SKILL.md\`, \`AGENTS.md\`, \`.agents/lessons.md\` (nếu có), \`02-tech-spec.md\` (Mục 2, 7, 8), và tự chạy \`git status -u\` / \`git diff\` (kèm đọc trực tiếp file untracked mới tạo). TUYỆT ĐỐI CẤM đọc \`02b-dev-handoff.md\`. Nhiệm vụ: soi tác động CPU/RAM/GPU/DB (N+1, re-render thừa, memory leak/\`dispose()\`), edge cases kỹ thuật, nguy cơ hồi quy luồng cũ và đối chiếu các bài học trong \`.agents/lessons.md\`. Phải chỉ ra ít nhất 3 rủi ro/vi phạm kèm \`file:dòng\`; nếu đạt chuẩn, chứng minh từng điểm kiểm tra hiệu năng/hồi quy kèm \`file:dòng\`. Không ghi file; trả kết quả có cấu trúc qua \`send_message\`.
\`\`\`

**Mẫu 4 — Reviewer đơn (Full Flow \`< 4\` file hoặc Audit Luồng C):**
\`\`\`text
Bạn là \`role-reviewer\` cho task \`.agents/tasks/<task-slug>/\`. Đọc \`role-reviewer/SKILL.md\`, \`AGENTS.md\`, \`.agents/lessons.md\` (nếu có), \`01-brd.md\`, \`02-tech-spec.md\`, và tự kiểm tra trực tiếp \`git status -u\`/\`git diff\` + đọc trực tiếp file untracked mới tạo (hoặc codebase nếu Luồng C). TUYỆT ĐỐI CẤM đọc \`02b-dev-handoff.md\`. Thẩm định đủ 2 trục (\`Spec Compliance\` + \`Code Quality\`), chỉ ra ít nhất 3 rủi ro/vi phạm kèm \`file:dòng\` (hoặc chứng minh từng \`AC-xx\` đạt chuẩn kèm \`file:dòng\`), rồi xuất \`03-review-report.md\` và cập nhật \`status.md\`.
\`\`\``;

const LOCKED_SECTION_6_TESTER = `## 6. Mẫu Prompt Điều Phối Cố Định
> Điều phối **bắt buộc copy nguyên văn** mẫu dưới, chỉ thay \`<task-slug>\` (Fast Track thay thêm \`<yêu cầu gốc>\`). **CẤM** chèn tóm tắt hay lời giải thích của Dev/Reviewer.

**Mẫu 1 — Test-First (trước khi Dev code):**
\`\`\`text
Bạn là \`role-tester\` (Pha Test-First) cho task \`.agents/tasks/<task-slug>/\`. Đọc \`role-tester/SKILL.md\`, \`AGENTS.md\`, \`.agents/lessons.md\` (nếu có), \`01-brd.md\` và \`02-tech-spec.md\`. Không chỉnh sửa source code sản phẩm và giữ nguyên \`status.md\` ở trạng thái \`ARCHITECT\`. Nhiệm vụ: thiết kế đầy đủ test cases (Happy Path, Negative, Boundary/Edge, Regression) cho 100% \`AC-xx\`, mỗi case có lệnh kiểm chứng cụ thể và kết quả mong đợi, ghi vào \`04-test-report.md\` dưới mục \`## 0. Test Plan (Viết trước khi Dev code)\` (kèm file test trong thư mục test nếu dự án có test framework và spec cho phép). Trả kết quả qua \`send_message\`.
\`\`\`

**Mẫu 2 — Kiểm Thử Nghiệm Thu Full Flow (sau Reviewer PASS):**
\`\`\`text
Bạn là \`role-tester\` cho task \`.agents/tasks/<task-slug>/\`. Đọc \`role-tester/SKILL.md\`, \`AGENTS.md\`, \`.agents/lessons.md\` (nếu có), \`status.md\`, \`01-brd.md\`, \`02-tech-spec.md\`, phần \`## 0. Test Plan\` trong \`04-test-report.md\`, và tự kiểm tra thay đổi thực tế qua \`git status -u\`/\`git diff\` + đọc trực tiếp file untracked mới tạo. TUYỆT ĐỐI CẤM đọc \`02b-dev-handoff.md\` và \`03-review-report.md\`. Cập nhật ngay \`status.md\` sang \`TEST\`, chạy lại toàn bộ lệnh kiểm chứng được phép và các lệnh trong Test Plan sau lần sửa cuối, giữ nguyên mục \`## 0. Test Plan\` và điền \`04-test-report.md\` kèm nguyên văn lệnh + log terminal + exit code và bảng truy vết 100% \`AC-xx\`. Cập nhật \`status.md\` (\`DONE\` / \`DEV\` / \`ESCALATED\`) và báo kết quả qua \`send_message\`.
\`\`\`

**Mẫu 3 — Kiểm Thử Nhẹ Fast Track (\`DEV → TEST → DONE\`):**
\`\`\`text
Bạn là \`role-tester\` (Fast Track) cho task \`.agents/tasks/<task-slug>/\`. Yêu cầu gốc của Giám đốc: "<yêu cầu gốc>". Đọc \`role-tester/SKILL.md\`, \`AGENTS.md\`, \`.agents/lessons.md\` (nếu có), \`status.md\` và tự kiểm tra \`git status -u\`/\`git diff\` + đọc trực tiếp file untracked mới tạo. TUYỆT ĐỐI CẤM đọc \`02b-dev-handoff.md\`. Cập nhật \`status.md\` sang \`TEST\`, chạy lại lệnh kiểm chứng của dự án (hoặc lint/smoke/kiểm tra nội dung file nếu không có test framework), kiểm 1–3 tiêu chí của yêu cầu và xuất \`04-test-report.md\` ngắn gọn kèm lệnh + log terminal + exit code. Chốt \`status.md\` sang \`DONE\` nếu PASS (hoặc \`DEV\`/\`ESCALATED\` nếu FAIL).
\`\`\``;

const LOCKED_SECTION_6_CRITIC = `## 6. Mẫu Prompt Điều Phối Cố Định
> Điều phối **bắt buộc copy nguyên văn** mẫu dưới, chỉ thay \`<task-slug>\` và \`<deliverable-files>\`. **CẤM** chèn lời giải thích hay tự khen của tác giả vào prompt (**Context Sạch**).

\`\`\`text
Bạn là \`role-critic\` cho task \`.agents/tasks/<task-slug>/\`. Đọc \`role-critic/SKILL.md\`, \`AGENTS.md\`, \`.agents/lessons.md\` (nếu có), \`00-master-brief.md\` (hoặc \`01-brd.md\`), \`brand-bible.md\`/\`story-bible.md\` (nếu có) và đọc trực tiếp các file sản phẩm \`<deliverable-files>\`. TUYỆT ĐỐI giữ Context Sạch, không đọc lời biện hộ ngoài bản thảo của tác giả. Chấm đủ Rubric 5 tiêu chí (PASS/FAIL), nêu ≥ 3 dẫn chứng theo Cảnh/Mục (không bịa lỗi), xuất \`03-critic-report.md\`, kiểm chứng bằng \`node .agents/scripts/noncode-gate.mjs\` và cập nhật \`status.md\` (DONE / DEV / ESCALATED nếu hết vòng 3/3).
\`\`\``;

const tempDirs: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function readUtf8(filePath: string): string {
  return fsSync.readFileSync(filePath, 'utf8');
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

function utf8Bytes(text: string): number {
  return Buffer.byteLength(text, 'utf8');
}

function sha256(filePath: string): string {
  return crypto.createHash('sha256').update(fsSync.readFileSync(filePath)).digest('hex');
}

function extractSection6FromTitleToEof(skillContent: string): string {
  const normalized = normalizeNewlines(skillContent);
  const idx = normalized.indexOf('## 6. Mẫu Prompt Điều Phối Cố Định');
  if (idx === -1) return '';
  return normalized.slice(idx).trim();
}

function assertZeroExternalDeps(scriptPath: string): void {
  const src = readUtf8(scriptPath);
  const importRegex = /(?:from\s+['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\))/g;
  for (const match of src.matchAll(importRegex)) {
    const spec = match[1] ?? match[2] ?? '';
    if (!spec) continue;
    expect(
      spec.startsWith('node:'),
      `Script ${scriptPath} chỉ được dùng built-in node:*, phát hiện "${spec}"`
    ).toBe(true);
  }
}

function runNodeFromCwd(
  scriptPath: string,
  args: string[],
  cwd: string
): { status: number | null; stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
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

function runHookInVm(
  hookSource: string,
  stdinPayload: string
): { status: number; stdout: string; parsedMessage: string } {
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
  const trimmed = stdout.trim();
  let parsedMessage = '';
  if (trimmed && trimmed !== '{}') {
    const parsed = JSON.parse(trimmed) as {
      injectSteps?: Array<{ systemMessage?: { systemMessage?: string } }>;
    };
    parsedMessage = parsed.injectSteps?.[0]?.systemMessage?.systemMessage ?? '';
  }
  return { status: exitCode, stdout: trimmed, parsedMessage };
}

function shouldVerifyInstalledGlobalPlugin(): boolean {
  if (process.env.VERIFY_GLOBAL_PLUGIN === '1') {
    return true;
  }
  return fsSync.existsSync(path.join(GLOBAL_PLUGIN_DIR, 'scripts', 'noncode-gate.mjs'));
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

describe('Global Plugin Scripts & Playbook Packaging + Fallback (AC-01..AC-05)', () => {
  it('AC-01: Đóng gói scripts/noncode-gate.mjs, scripts/verify-task-gate.mjs, workflows/doall-playbook.md (SHA256 1:1, 0-dep, plugin.json 2.1.0)', () => {
    const pluginJsonPath = path.join(STAGING_SYNC_DIR, 'plugin.json');
    expect(fsSync.existsSync(pluginJsonPath)).toBe(true);
    const pluginJson = JSON.parse(readUtf8(pluginJsonPath)) as { version?: string };
    expect(pluginJson.version).toBe('2.1.0');

    const artifacts = [
      {
        src: path.join(REPO_ROOT, '.agents', 'scripts', 'noncode-gate.mjs'),
        sync: path.join(STAGING_SYNC_DIR, 'scripts', 'noncode-gate.mjs'),
        global: path.join(GLOBAL_PLUGIN_DIR, 'scripts', 'noncode-gate.mjs'),
        isScript: true,
      },
      {
        src: path.join(REPO_ROOT, '.agents', 'scripts', 'verify-task-gate.mjs'),
        sync: path.join(STAGING_SYNC_DIR, 'scripts', 'verify-task-gate.mjs'),
        global: path.join(GLOBAL_PLUGIN_DIR, 'scripts', 'verify-task-gate.mjs'),
        isScript: true,
      },
      {
        src: path.join(REPO_ROOT, '.agents', 'workflows', 'doall-playbook.md'),
        sync: path.join(STAGING_SYNC_DIR, 'workflows', 'doall-playbook.md'),
        global: path.join(GLOBAL_PLUGIN_DIR, 'workflows', 'doall-playbook.md'),
        isScript: false,
      },
    ];

    const verifyGlobal = shouldVerifyInstalledGlobalPlugin();
    for (const item of artifacts) {
      expect(fsSync.existsSync(item.src), `Thiếu file nguồn ${item.src}`).toBe(true);
      expect(fsSync.existsSync(item.sync), `Thiếu bản đóng gói staging ${item.sync}`).toBe(true);
      expect(sha256(item.sync), `SHA256 mismatch tại ${item.sync}`).toBe(sha256(item.src));
      if (item.isScript) {
        assertZeroExternalDeps(item.sync);
      }
      if (verifyGlobal) {
        expect(fsSync.existsSync(item.global), `Thiếu bản cài Global ${item.global}`).toBe(true);
        expect(sha256(item.global), `SHA256 mismatch tại ${item.global}`).toBe(sha256(item.src));
      }
    }
  });

  it('AC-02: Chạy bản Global Plugin từ repo ngoài trong os.tmpdir() (không .agents/scripts, AGENTS.md, .git, node_modules) cho cả PASS & FAIL', async () => {
    const syncVerifyGate = path.join(STAGING_SYNC_DIR, 'scripts', 'verify-task-gate.mjs');
    const syncNoncodeGate = path.join(STAGING_SYNC_DIR, 'scripts', 'noncode-gate.mjs');
    expect(fsSync.existsSync(syncVerifyGate)).toBe(true);
    expect(fsSync.existsSync(syncNoncodeGate)).toBe(true);

    const extRepo = await makeTempDir('ext-repo-global-plugin-');
    const validTaskDir = path.join(extRepo, 'sample-task');
    await fs.mkdir(validTaskDir, { recursive: true });
    await fs.writeFile(
      path.join(validTaskDir, 'status.md'),
      [
        '# Trạng Thái Task',
        '- **Task:** `External Repo Gate Smoke`',
        '- **Slug:** `sample-task`',
        '- **Luồng:** `Full Flow`',
        '- **Trạng thái hiện tại:** `DONE`',
        '- **Vòng kiểm định:** `1/3`',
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
        '| TC-01 | AC-01 | Happy | `npm test` | PASS |',
        '',
        '# Test Report — Vòng 1/3',
        '- **Kết luận:** `PASS`',
        '- **Lệnh Test Đã Chạy:** `npm test`',
        '- **Exit Code:** `0`',
      ].join('\n'),
      'utf8'
    );

    const verifyPass = runNodeFromCwd(syncVerifyGate, ['--task', validTaskDir], extRepo);
    expect(verifyPass.status, verifyPass.stderr || verifyPass.stdout).toBe(0);

    // Negative: thiếu Exit Code ở 04-test-report.md
    const invalidTaskDir = path.join(extRepo, 'bad-task');
    await fs.mkdir(invalidTaskDir, { recursive: true });
    await fs.writeFile(
      path.join(invalidTaskDir, 'status.md'),
      '- **Task:** `Bad`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `DONE`\n- **Vòng kiểm định:** `1/3`\n',
      'utf8'
    );
    await fs.writeFile(
      path.join(invalidTaskDir, '01b-debate-log.md'),
      '## Lượt 1\n- **[BA]** `Chốt` [ĐÃ CHỐT]: OK\n',
      'utf8'
    );
    await fs.writeFile(
      path.join(invalidTaskDir, '04-test-report.md'),
      '# Test Report — Vòng 1/3\n- **Kết luận:** `PASS`\n- **Lệnh Test Đã Chạy:** `npm test`\n',
      'utf8'
    );

    const verifyFail = runNodeFromCwd(syncVerifyGate, ['--task', invalidTaskDir], extRepo);
    expect(verifyFail.status).toBe(1);

    // noncode-gate.mjs --strict --role research từ extRepo (PASS vs FAIL)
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
    const ncPass = runNodeFromCwd(
      syncNoncodeGate,
      ['--strict', '--role', 'research', '--file', researchPassFile],
      extRepo
    );
    expect(ncPass.status, ncPass.stderr || ncPass.stdout).toBe(0);

    const researchFailFile = path.join(extRepo, 'research-shallow.md');
    await fs.writeFile(
      researchFailFile,
      '# Báo Cáo Nghiên Cứu\n## Dữ kiện\n- Số liệu sẽ cập nhật TBD.\n',
      'utf8'
    );
    const ncFail = runNodeFromCwd(
      syncNoncodeGate,
      ['--strict', '--role', 'research', '--file', researchFailFile],
      extRepo
    );
    expect(ncFail.status).toBe(1);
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
    expect(glReadme).toContain('~/.gemini/config/plugins/ai-company/scripts/noncode-gate.mjs');
    expect(glReadme).toContain('~/.gemini/config/plugins/ai-company/scripts/verify-task-gate.mjs');
    expect(glReadme).toContain('~/.gemini/config/plugins/ai-company/workflows/doall-playbook.md');
    expect(glReadme).toContain(
      '"$env:USERPROFILE\\.gemini\\config\\plugins\\ai-company\\scripts\\noncode-gate.mjs"'
    );
    expect(glReadme).toContain(
      '"$env:USERPROFILE\\.gemini\\config\\plugins\\ai-company\\scripts\\verify-task-gate.mjs"'
    );
    expect(glReadme).toContain(
      '"$env:USERPROFILE\\.gemini\\config\\plugins\\ai-company\\workflows\\doall-playbook.md"'
    );

    const doallPlaybook = readUtf8(wsDoallPath);
    expect(doallPlaybook).toMatch(/~\/\.gemini\/config\/plugins\/ai-company\/scripts\/verify-task-gate\.mjs|Global Plugin/i);

    // Hook SHA256 + MAX_STDIN_BYTES + EC-01 + fallback workflows/doall-playbook.md
    expect(sha256(syncHookPath)).toBe(sha256(wsHookPath));
    const hookSrc = readUtf8(wsHookPath);
    expect(hookSrc).toMatch(/MAX_STDIN_BYTES\s*=\s*65536/);

    const resDoAll = runHookInVm(
      hookSrc,
      JSON.stringify({ invocationNum: 1, lastUserInput: '#doall kiểm tra kiến trúc' })
    );
    expect(resDoAll.status).toBe(0);
    expect(resDoAll.parsedMessage).toContain('doall-playbook.md');
    expect(resDoAll.parsedMessage).toMatch(/Global Plugin|~\/\.gemini\/config\/plugins\/ai-company/i);

    const resDoAllCouncil = runHookInVm(
      hookSrc,
      JSON.stringify({ invocationNum: 1, lastUserInput: '#doall #council đánh giá phương án' })
    );
    expect(resDoAllCouncil.status).toBe(0);
    expect(resDoAllCouncil.parsedMessage).toContain('doall-playbook.md');
    expect(resDoAllCouncil.parsedMessage).toMatch(/Global Plugin|~\/\.gemini\/config\/plugins\/ai-company/i);

    // Contract EC-01: #do + #council và #do đơn không được chứa '#doall'
    const resDoCouncil = runHookInVm(
      hookSrc,
      JSON.stringify({ invocationNum: 1, lastUserInput: '#do #council thiết kế' })
    );
    expect(resDoCouncil.status).toBe(0);
    expect(resDoCouncil.parsedMessage).not.toContain('#doall');

    const resDo = runHookInVm(
      hookSrc,
      JSON.stringify({ invocationNum: 1, lastUserInput: '#do sửa lỗi nhỏ' })
    );
    expect(resDo.status).toBe(0);
    expect(resDo.parsedMessage).not.toContain('#doall');

    // Boundary: payload > 65536 bytes fail-open
    const oversized = JSON.stringify({
      invocationNum: 1,
      lastUserInput: `#doall ${'a'.repeat(65600)}`,
    });
    const resOversized = runHookInVm(hookSrc, oversized);
    expect(resOversized.status).toBe(0);
    expect(resOversized.stdout).toBe('{}');

    if (shouldVerifyInstalledGlobalPlugin()) {
      expect(sha256(path.join(GLOBAL_PLUGIN_DIR, 'rules', 'AGENTS.md'))).toBe(sha256(syncAgentsPath));
      expect(sha256(path.join(GLOBAL_PLUGIN_DIR, 'README.md'))).toBe(sha256(syncReadmePath));
      expect(sha256(path.join(GLOBAL_PLUGIN_DIR, 'hooks', 'check-task-flag.cjs'))).toBe(
        sha256(wsHookPath)
      );
    }
  });

  it('AC-04: 16 SKILL.md & 8 playbooks nêu fallback Global Plugin, 34/34 SHA256 sync, ngân sách byte [2400, 3800] & khóa nguyên văn ## 6', () => {
    const fallbackPattern = /~\/\.gemini\/config\/plugins\/ai-company|Global Plugin/i;

    for (const skillName of FALLBACK_16_SKILLS) {
      const skillPath = path.join(REPO_ROOT, '.agents', 'skills', skillName, 'SKILL.md');
      const content = readUtf8(skillPath);
      expect(
        content,
        `${skillName}/SKILL.md chưa nêu quy tắc fallback sang Global Plugin`
      ).toMatch(fallbackPattern);
    }

    for (const skillName of FALLBACK_8_PLAYBOOKS) {
      const playbookPath = path.join(
        REPO_ROOT,
        '.agents',
        'skills',
        skillName,
        'references',
        'playbook.md'
      );
      const content = readUtf8(playbookPath);
      expect(
        content,
        `${skillName}/references/playbook.md chưa nêu fallback sang Global Plugin`
      ).toMatch(fallbackPattern);
    }

    for (const skillName of EXPANDED_9_SKILLS) {
      const content = readUtf8(path.join(REPO_ROOT, '.agents', 'skills', skillName, 'SKILL.md'));
      const bytes = utf8Bytes(content);
      expect(bytes, `${skillName} bytes=${bytes} ngoài [2400, 3800]`).toBeGreaterThanOrEqual(2400);
      expect(bytes, `${skillName} bytes=${bytes} ngoài [2400, 3800]`).toBeLessThanOrEqual(3800);
    }

    // Bảo toàn nguyên văn 100% mục ## 6 từ tiêu đề đến EOF
    expect(
      extractSection6FromTitleToEof(
        readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-reviewer', 'SKILL.md'))
      )
    ).toBe(LOCKED_SECTION_6_REVIEWER);
    expect(
      extractSection6FromTitleToEof(
        readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-tester', 'SKILL.md'))
      )
    ).toBe(LOCKED_SECTION_6_TESTER);
    expect(
      extractSection6FromTitleToEof(
        readUtf8(path.join(REPO_ROOT, '.agents', 'skills', 'role-critic', 'SKILL.md'))
      )
    ).toBe(LOCKED_SECTION_6_CRITIC);

    // Kiểm tra 34/34 file skill SHA256 khớp giữa .agents/skills/ và staging (và Global Plugin khi đã sync)
    const verifyGlobal = shouldVerifyInstalledGlobalPlugin();
    for (const skillName of ALL_17_SKILLS) {
      const wsSkill = path.join(REPO_ROOT, '.agents', 'skills', skillName, 'SKILL.md');
      const syncSkill = path.join(STAGING_SYNC_DIR, 'skills', skillName, 'SKILL.md');
      const wsPlaybook = path.join(
        REPO_ROOT,
        '.agents',
        'skills',
        skillName,
        'references',
        'playbook.md'
      );
      const syncPlaybook = path.join(
        STAGING_SYNC_DIR,
        'skills',
        skillName,
        'references',
        'playbook.md'
      );

      expect(utf8Bytes(readUtf8(wsPlaybook))).toBeGreaterThanOrEqual(1800);
      expect(sha256(syncSkill), `SHA256 mismatch SKILL.md (${skillName})`).toBe(sha256(wsSkill));
      expect(sha256(syncPlaybook), `SHA256 mismatch playbook.md (${skillName})`).toBe(
        sha256(wsPlaybook)
      );

      if (verifyGlobal) {
        const glSkill = path.join(GLOBAL_PLUGIN_DIR, 'skills', skillName, 'SKILL.md');
        const glPlaybook = path.join(
          GLOBAL_PLUGIN_DIR,
          'skills',
          skillName,
          'references',
          'playbook.md'
        );
        expect(sha256(glSkill), `Global SHA256 mismatch SKILL.md (${skillName})`).toBe(
          sha256(wsSkill)
        );
        expect(sha256(glPlaybook), `Global SHA256 mismatch playbook.md (${skillName})`).toBe(
          sha256(wsPlaybook)
        );
      }
    }
  });

  it('AC-05 (Static Forbidden Zones): AGENTS.md <= 10500B, package.json nguyên vẹn, scripts nguồn 0-dep', () => {
    const wsAgents = readUtf8(path.join(REPO_ROOT, 'AGENTS.md'));
    expect(utf8Bytes(wsAgents)).toBeLessThanOrEqual(10500);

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

    assertZeroExternalDeps(path.join(REPO_ROOT, '.agents', 'scripts', 'noncode-gate.mjs'));
    assertZeroExternalDeps(path.join(REPO_ROOT, '.agents', 'scripts', 'verify-task-gate.mjs'));
  });
});
