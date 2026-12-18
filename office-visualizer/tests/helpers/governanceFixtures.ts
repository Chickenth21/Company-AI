import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { expect } from 'vitest';

export const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
export const VISUALIZER_ROOT = path.resolve(__dirname, '..', '..');
export const STAGING_SYNC_DIR = path.join(REPO_ROOT, 'scratch', 'ai-company-global-sync');
export const GLOBAL_PLUGIN_DIR = 'C:\\Users\\admin\\.gemini\\config\\plugins\\ai-company';
export const NONCODE_GATE_PATH = path.join(REPO_ROOT, '.agents', 'scripts', 'noncode-gate.mjs');
export const VERIFY_GATE_PATH = path.join(REPO_ROOT, '.agents', 'scripts', 'verify-task-gate.mjs');

export const ALL_17_SKILLS = [
  'council-debate', 'role-architect', 'role-ba', 'role-creative-director', 'role-critic',
  'role-designer', 'role-dev', 'role-devops', 'role-docs', 'role-marketer', 'role-pm',
  'role-researcher', 'role-reviewer', 'role-tester', 'role-video-producer', 'role-writer',
  'systematic-debugging',
] as const;

export const FALLBACK_16_SKILLS = ALL_17_SKILLS.filter((s) => s !== 'systematic-debugging');

export const FALLBACK_8_PLAYBOOKS = [
  'council-debate', 'role-critic', 'role-designer', 'role-marketer',
  'role-pm', 'role-researcher', 'role-video-producer', 'role-writer',
] as const;

export const EXPANDED_9_SKILLS = [
  'role-creative-director', 'role-writer', 'role-video-producer', 'role-designer',
  'role-pm', 'role-researcher', 'role-marketer', 'role-devops', 'role-docs',
] as const;

export const TECH_5_SKILLS = [
  'role-ba', 'role-architect', 'role-dev', 'role-reviewer', 'role-tester',
] as const;

export const LOCKED_SECTION_6_REVIEWER = `## 6. Mẫu Prompt Điều Phối Cố Định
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

export const LOCKED_SECTION_6_TESTER = `## 6. Mẫu Prompt Điều Phối Cố Định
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

export const LOCKED_SECTION_6_CRITIC = `## 6. Mẫu Prompt Điều Phối Cố Định
> Điều phối **bắt buộc copy nguyên văn** mẫu dưới, chỉ thay \`<task-slug>\` và \`<deliverable-files>\`. **CẤM** chèn lời giải thích hay tự khen của tác giả vào prompt (**Context Sạch**).

\`\`\`text
Bạn là \`role-critic\` cho task \`.agents/tasks/<task-slug>/\`. Đọc \`role-critic/SKILL.md\`, \`AGENTS.md\`, \`.agents/lessons.md\` (nếu có), \`00-master-brief.md\` (hoặc \`01-brd.md\`), \`brand-bible.md\`/\`story-bible.md\` (nếu có) và đọc trực tiếp các file sản phẩm \`<deliverable-files>\`. TUYỆT ĐỐI giữ Context Sạch, không đọc lời biện hộ ngoài bản thảo của tác giả. Chấm đủ Rubric 5 tiêu chí (PASS/FAIL), nêu ≥ 3 dẫn chứng theo Cảnh/Mục (không bịa lỗi), xuất \`03-critic-report.md\`, kiểm chứng bằng \`node .agents/scripts/noncode-gate.mjs\` và cập nhật \`status.md\` (DONE / DEV / ESCALATED nếu hết vòng 3/3).
\`\`\``;

export async function makeTempDir(tempDirs: string[], prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

export async function cleanupTempDirs(tempDirs: string[]): Promise<void> {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
}

export function readUtf8(filePath: string): string {
  return fsSync.readFileSync(filePath, 'utf8');
}

export function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

export function utf8Bytes(text: string): number {
  return Buffer.byteLength(text, 'utf8');
}

export function sha256(filePath: string): string {
  return crypto.createHash('sha256').update(fsSync.readFileSync(filePath)).digest('hex');
}

export function extractSection6(skillContent: string): string {
  const normalized = normalizeNewlines(skillContent);
  const idx = normalized.indexOf('## 6. Mẫu Prompt Điều Phối Cố Định');
  return idx === -1 ? '' : normalized.slice(idx).trim();
}

export function assertZeroExternalDeps(scriptPath: string, allowBareBuiltins = false): void {
  const src = readUtf8(scriptPath);
  const builtins = new Set(['fs', 'fs/promises', 'path', 'os', 'child_process', 'crypto', 'util', 'url', 'process']);
  const importRegex = /(?:from\s+['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\))/g;
  for (const match of src.matchAll(importRegex)) {
    const spec = match[1] ?? match[2] ?? '';
    if (!spec) continue;
    const allowed = spec.startsWith('node:') || (allowBareBuiltins && (spec.startsWith('./') || spec.startsWith('../') || builtins.has(spec)));
    expect(allowed, `Script ${scriptPath} chỉ được dùng built-in node:*, phát hiện "${spec}"`).toBe(true);
  }
}

export function runNodeScript(
  scriptPath: string,
  args: string[],
  options: { cwd?: string; input?: string; timeout?: number } = {}
): { status: number | null; stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: options.cwd ?? REPO_ROOT,
    input: options.input,
    encoding: 'utf8',
    timeout: options.timeout ?? 10000,
  });
  return { status: res.status, stdout: (res.stdout ?? '').trim(), stderr: (res.stderr ?? '').trim() };
}

class HookExitSignal extends Error {
  code: number;
  constructor(code: number) {
    super(`HOOK_EXIT_${code}`);
    this.code = code;
  }
}

export function runHookInVm(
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
    if (!(err instanceof HookExitSignal)) throw err;
  }
  const trimmed = stdout.trim();
  let parsedMessage = '';
  if (trimmed && trimmed !== '{}') {
    const parsed = JSON.parse(trimmed) as { injectSteps?: Array<{ systemMessage?: { systemMessage?: string } }> };
    parsedMessage = parsed.injectSteps?.[0]?.systemMessage?.systemMessage ?? '';
  }
  return { status: exitCode, stdout: trimmed, parsedMessage };
}

export function shouldVerifyInstalledGlobalPlugin(): boolean {
  return process.env.VERIFY_GLOBAL_PLUGIN === '1' || fsSync.existsSync(path.join(GLOBAL_PLUGIN_DIR, 'scripts', 'noncode-gate.mjs'));
}

export function assertAgentsCoreKeywords(content: string, includeV3Extras = false): void {
  for (const pat of [
    /#doall|#taskall/i, /#do\b|#task\b/i, /Hard Gate/i, /Context Sạch|Role Isolation/i,
    /3 góc/i, /Test-First/i, /3 vòng|Vòng Lặp Kiểm Định/i, /Iron Law/i, /Chống Ngụy Biện/i,
    /scratch\//i, /numstat/i, /git status -u/, /COO Auto-Router/i, /4\s*Khối/i,
    /00-master-brief\.md/, /Cấp\s*0/i, /Cấp\s*1/i, /Cấp\s*2/i, /3\s*lượt/i,
    /#council\b/i, /No-Bug-Twice|Regression\s*TC/i, /regression-tc\.md/,
  ]) {
    expect(content).toMatch(pat);
  }
  expect(content).toContain('[CHỐT TẠM — BEST AVAILABLE 3/3]');
  if (includeV3Extras) {
    for (const pat of [
      /baseline|chưa commit/i, /cấm sửa.*test|không.*sửa.*test/i, /nháp riêng|send_message/i,
      /typecheck/i, /raycast|clickableMeshes/i, /untracked/i,
    ]) {
      expect(content).toMatch(pat);
    }
  }
}

export function assertStaticLockedVisualizerFiles(): void {
  const tokensCss = readUtf8(path.join(VISUALIZER_ROOT, 'src', 'styles', 'tokens.css'));
  expect(tokensCss).not.toMatch(/department|council/i);
  expect(tokensCss).not.toMatch(/backdrop-filter/i);
  const pkg = JSON.parse(readUtf8(path.join(VISUALIZER_ROOT, 'package.json'))) as { dependencies: Record<string, string> };
  expect(Object.keys(pkg.dependencies).sort()).toEqual(['lucide-react', 'react', 'react-dom', 'react-markdown', 'remark-gfm', 'three']);
}
