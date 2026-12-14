// @vitest-environment node
import { spawnSync } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseDebateMarkdown } from '../server/debateParser';
import * as tasksServiceMod from '../server/tasksService';
import {
  clearTasksServiceCache,
  loadAllTasks,
  loadTaskBySlug,
  tasksDirectoryExists,
} from '../server/tasksService';
import * as tasksVitePluginMod from '../server/tasksVitePlugin';
import {
  createTasksVitePlugin,
  type TasksPluginOptions,
} from '../server/tasksVitePlugin';

const tasksServiceExt = tasksServiceMod as typeof tasksServiceMod & {
  MAX_TASK_CACHE_ENTRIES?: number;
  getTasksServiceCacheSize?: () => number;
};

const tasksVitePluginExt = tasksVitePluginMod as typeof tasksVitePluginMod & {
  MAX_SSE_CLIENTS?: number;
};

const REPO_ROOT = path.resolve(__dirname, '..', '..');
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
const activeServers: ViteDevServer[] = [];
const openSockets: Array<{ destroy: () => void }> = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function createMinimalTask(
  tasksRoot: string,
  slug: string,
  stage = 'DEV',
  brdContent = '# BRD'
): Promise<string> {
  const taskDir = path.join(tasksRoot, slug);
  await fs.mkdir(taskDir, { recursive: true });
  await fs.writeFile(
    path.join(taskDir, 'status.md'),
    `- **Task:** \`${slug}\`\n- **Luồng:** \`Full Flow\`\n- **Trạng thái hiện tại:** \`${stage}\`\n- **Vòng kiểm định:** \`0/3\`\n`,
    'utf8'
  );
  await fs.writeFile(path.join(taskDir, '01-brd.md'), brdContent, 'utf8');
  return taskDir;
}

function sendRawHttpRequest(
  port: number,
  rawRequest: string
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1');
    openSockets.push(socket);
    let raw = '';
    socket.on('connect', () => {
      socket.write(rawRequest);
    });
    socket.on('data', (chunk: Buffer) => {
      raw += chunk.toString('utf8');
    });
    socket.on('end', () => {
      const [headerPart = '', ...bodyParts] = raw.split('\r\n\r\n');
      const statusLine = headerPart.split('\r\n')[0] ?? '';
      const match = statusLine.match(/^HTTP\/\d+\.\d+\s+(\d+)/);
      resolve({
        status: match ? Number(match[1]) : 0,
        body: bodyParts.join('\r\n\r\n'),
      });
    });
    socket.on('error', reject);
  });
}

function httpGet(
  port: number,
  reqPath: string,
  headers?: Record<string, string>
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      `http://127.0.0.1:${port}${reqPath}`,
      { method: 'GET', headers },
      (res) => {
        let body = '';
        res.on('data', (chunk: Buffer) => {
          body += chunk.toString('utf8');
        });
        res.on('end', () => {
          resolve({ status: res.statusCode ?? 0, body });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

function openSseConnection(
  port: number,
  headers?: Record<string, string>
): Promise<{
  status: number;
  close: () => void;
}> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      `http://127.0.0.1:${port}/api/tasks/stream`,
      { method: 'GET', headers },
      (res) => {
        res.on('error', () => {
          // Bỏ qua lỗi khi test chủ động hủy socket
        });
        resolve({
          status: res.statusCode ?? 0,
          close: () => {
            req.destroy();
          },
        });
      }
    );
    openSockets.push(req);
    req.on('error', (err) => {
      if ((err as NodeJS.ErrnoException).code === 'ECONNRESET') {
        return;
      }
      reject(err);
    });
    req.end();
  });
}

function runHook(
  hookPath: string,
  rawInput: string
): { status: number | null; stdout: string } {
  const res = spawnSync('node', [hookPath], {
    input: rawInput,
    encoding: 'utf8',
  });
  return { status: res.status, stdout: res.stdout.trim() };
}

afterEach(async () => {
  vi.restoreAllMocks();
  clearTasksServiceCache();
  for (const sock of openSockets.splice(0)) {
    try {
      sock.destroy();
    } catch {
      // ignore cleanup error
    }
  }
  await Promise.all(activeServers.splice(0).map((s) => s.close()));
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

describe('Close Gaps: Server, Parsers, Process & Hook (AC-01..AC-04, AC-08, CR2-01..03, CR3-04)', () => {
  it('AC-01: loadTaskBySlug và loadAllTasks từ chối junction/symlink thư mục task và symlink file whitelist', async () => {
    const root = await makeTempDir('ac01-root-');
    const outsideDir = await makeTempDir('ac01-outside-');

    await createMinimalTask(root, '2026-12-14-valid-task', 'DEV', '# Valid BRD');

    await fs.writeFile(
      path.join(outsideDir, 'status.md'),
      '- **Task:** `Outside Secret`\n- **Trạng thái hiện tại:** `DEV`\n',
      'utf8'
    );
    const outsideSecretFile = path.join(outsideDir, 'secret-brd.md');
    await fs.writeFile(outsideSecretFile, '# SECRET OUTSIDE CONTENT', 'utf8');

    // 1. Thư mục task là junction/symlink trỏ ra ngoài
    const junctionTaskDir = path.join(root, '2026-12-14-junction-task');
    await fs.symlink(outsideDir, junctionTaskDir, 'junction');

    // 2. File whitelist là symlink (trên Windows không Developer Mode, fallback sang spy fs.lstat nếu EPERM)
    const fileLinkSlug = '2026-12-14-file-symlink';
    const fileLinkTaskDir = await createMinimalTask(
      root,
      fileLinkSlug,
      'BA',
      '# Normal Fallback'
    );
    const brdPath = path.join(fileLinkTaskDir, '01-brd.md');
    let usedRealFileSymlink = false;
    try {
      await fs.rm(brdPath);
      await fs.symlink(outsideSecretFile, brdPath, 'file');
      usedRealFileSymlink = true;
    } catch {
      await fs.writeFile(brdPath, '# SECRET SHOULD NOT BE READ', 'utf8');
      const realLstat = fs.lstat.bind(fs);
      vi.spyOn(fs, 'lstat').mockImplementation(async (targetPath) => {
        if (path.resolve(String(targetPath)) === path.resolve(brdPath)) {
          return {
            isSymbolicLink: () => true,
            isFile: () => true,
            isDirectory: () => false,
            mtimeMs: Date.now(),
            size: 128,
          } as unknown as fsSync.Stats;
        }
        return realLstat(targetPath);
      });
    }

    // tasksDirectoryExists vẫn dùng fs.stat cho thư mục gốc (tránh gãy junction/os.tmpdir)
    const rootLinkParent = await makeTempDir('ac01-root-link-');
    const junctionedRoot = path.join(rootLinkParent, 'tasks-junction');
    await fs.symlink(root, junctionedRoot, 'junction');
    expect(await tasksDirectoryExists(junctionedRoot)).toBe(true);

    // Junction thư mục task bị từ chối ở cả loadTaskBySlug và loadAllTasks
    const loadedJunction = await loadTaskBySlug(root, '2026-12-14-junction-task');
    expect(loadedJunction).toBeNull();

    const allPayload = await loadAllTasks(root);
    const slugs = allPayload.tasks.map((t) => t.slug);
    expect(slugs).toContain('2026-12-14-valid-task');
    expect(slugs).not.toContain('2026-12-14-junction-task');

    // File whitelist symlink bị từ chối đọc nội dung
    const loadedFileLink = await loadTaskBySlug(root, fileLinkSlug);
    expect(loadedFileLink).not.toBeNull();
    expect(loadedFileLink?.documents.brd.exists).toBe(false);
    expect(loadedFileLink?.documents.brd.content).toBe('');
    if (usedRealFileSymlink) {
      expect(loadedFileLink?.documents.brd.content).not.toContain('SECRET');
    }
  });

  it('AC-02: taskSnapshotCache tự prune task đã xóa khi đổi/quét project và giới hạn <= MAX_TASK_CACHE_ENTRIES', async () => {
    expect(tasksServiceExt.MAX_TASK_CACHE_ENTRIES).toBe(200);
    expect(typeof tasksServiceExt.getTasksServiceCacheSize).toBe('function');
    const getCacheSize = tasksServiceExt.getTasksServiceCacheSize!;

    const rootA = await makeTempDir('ac02-proj-a-');
    const rootB = await makeTempDir('ac02-proj-b-');

    await createMinimalTask(rootA, '2026-12-14-a1');
    await createMinimalTask(rootA, '2026-12-14-a2');
    await createMinimalTask(rootB, '2026-12-14-b1');

    clearTasksServiceCache();
    expect(getCacheSize()).toBe(0);

    await loadAllTasks(rootA, 'proj-a');
    expect(getCacheSize()).toBe(2);

    // Đổi sang project B
    await loadAllTasks(rootB, 'proj-b');
    expect(getCacheSize()).toBe(3);

    // Xóa 1 task trong project A rồi quét lại project A -> phải prune entry đã xóa khỏi đĩa nhưng giữ project B
    await fs.rm(path.join(rootA, '2026-12-14-a1'), {
      recursive: true,
      force: true,
    });
    const reloadedA = await loadAllTasks(rootA, 'proj-a');
    expect(reloadedA.tasks.map((t) => t.slug)).toEqual(['2026-12-14-a2']);
    expect(getCacheSize()).toBe(2);

    // Xóa sạch rootA -> prune nốt entry còn lại của rootA, vẫn giữ rootB
    await fs.rm(rootA, { recursive: true, force: true });
    const missingA = await loadAllTasks(rootA, 'proj-a');
    expect(missingA.tasks).toEqual([]);
    expect(getCacheSize()).toBe(1);

    // Kiểm tra giới hạn trần LRU <= 200 entry (tạo thư mục song song, giảm I/O đĩa tránh nghẽn worker khác)
    const bulkRoot = await makeTempDir('ac02-bulk-');
    clearTasksServiceCache();
    const bulkSlugs = Array.from(
      { length: 205 },
      (_, idx) => `2026-12-14-bulk-${String(idx + 1).padStart(3, '0')}`
    );
    await Promise.all(
      bulkSlugs.map((slug) => fs.mkdir(path.join(bulkRoot, slug)))
    );
    for (let i = 0; i < 200; i += 1) {
      await loadTaskBySlug(bulkRoot, bulkSlugs[i]);
    }
    // Làm mới LRU cho bulk-001 trước khi chèn thêm 5 entry vượt trần
    await loadTaskBySlug(bulkRoot, bulkSlugs[0]);
    for (let i = 200; i < 205; i += 1) {
      await loadTaskBySlug(bulkRoot, bulkSlugs[i]);
    }
    expect(getCacheSize()).toBeLessThanOrEqual(200);
    expect(getCacheSize()).toBe(200);
  });

  it('CR3-04: debateParser giữ nguyên localhost:5173 trong content khi nhãn kết thúc bằng dấu hai chấm', () => {
    const md = [
      '## Lượt 1',
      '- **[BA]:** localhost:5173 đang chạy trên cổng mặc định.',
      '- **[Architect]:** http://127.0.0.1:3000/api và 127.0.0.1:8080/health đã sẵn sàng.',
      '- **[Dev]:** `Phản hồi`: localhost:5173 đã kết nối thành công.',
    ].join('\n');

    const parsed = parseDebateMarkdown(md);
    expect(parsed.messages).toHaveLength(3);

    expect(parsed.messages[0].role).toBe('ba');
    expect(parsed.messages[0].kind).toBe('Trao đổi');
    expect(parsed.messages[0].content).toBe(
      'localhost:5173 đang chạy trên cổng mặc định.'
    );

    expect(parsed.messages[1].role).toBe('architect');
    expect(parsed.messages[1].kind).toBe('Trao đổi');
    expect(parsed.messages[1].content).toContain('127.0.0.1:8080/health');

    expect(parsed.messages[2].role).toBe('dev');
    expect(parsed.messages[2].kind).toBe('Phản hồi');
    expect(parsed.messages[2].content).toBe(
      'localhost:5173 đã kết nối thành công.'
    );
  });

  it('R-06 & CR2-01: tasksVitePlugin chặn 403 khi thiếu Host, có userinfo @ hoặc path trong Host', async () => {
    const tasksRoot = await makeTempDir('cr201-tasks-');
    const registryDir = await makeTempDir('cr201-reg-');
    await createMinimalTask(tasksRoot, '2026-12-14-host-check');

    const server = await createServer({
      configFile: false,
      root: os.tmpdir(),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
      plugins: [
        createTasksVitePlugin(tasksRoot, {
          registryPath: path.join(registryDir, 'reg.json'),
          forceDefaultActive: true,
        }),
      ],
    });
    activeServers.push(server);
    await server.listen();

    const addr = server.httpServer?.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Server address invalid');
    }

    // 1. Thiếu Host header (HTTP/1.0 để đi qua llhttp tới middleware) & Host rỗng -> 403
    const noHostHttp10 = await sendRawHttpRequest(
      addr.port,
      'GET /api/tasks HTTP/1.0\r\nConnection: close\r\n\r\n'
    );
    expect(noHostHttp10.status).toBe(403);

    const emptyHostHttp11 = await sendRawHttpRequest(
      addr.port,
      'GET /api/tasks HTTP/1.1\r\nHost: \r\nConnection: close\r\n\r\n'
    );
    expect(emptyHostHttp11.status).toBe(403);

    // 2. Host chứa userinfo @ -> 403
    const userinfoHost = await sendRawHttpRequest(
      addr.port,
      'GET /api/tasks HTTP/1.1\r\nHost: evil.com@localhost:5173\r\nConnection: close\r\n\r\n'
    );
    expect(userinfoHost.status).toBe(403);

    // 3. Host chứa path hoặc query -> 403
    const pathHost = await sendRawHttpRequest(
      addr.port,
      'GET /api/tasks HTTP/1.1\r\nHost: localhost/evil\r\nConnection: close\r\n\r\n'
    );
    expect(pathHost.status).toBe(403);

    const queryHost = await sendRawHttpRequest(
      addr.port,
      'GET /api/tasks HTTP/1.1\r\nHost: localhost?x=1\r\nConnection: close\r\n\r\n'
    );
    expect(queryHost.status).toBe(403);

    // 4. Host hợp lệ localhost -> 200
    const validHost = await sendRawHttpRequest(
      addr.port,
      `GET /api/tasks HTTP/1.1\r\nHost: 127.0.0.1:${addr.port}\r\nConnection: close\r\n\r\n`
    );
    expect(validHost.status).toBe(200);
  });

  it('CR2-02: GET /api/tasks* và /api/tasks/stream chặn 403 Origin lạ nhưng vẫn cho qua request không có Origin', async () => {
    const tasksRoot = await makeTempDir('cr202-tasks-');
    const registryDir = await makeTempDir('cr202-reg-');
    await createMinimalTask(tasksRoot, '2026-12-14-origin-check');

    const server = await createServer({
      configFile: false,
      root: os.tmpdir(),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
      plugins: [
        createTasksVitePlugin(tasksRoot, {
          registryPath: path.join(registryDir, 'reg.json'),
          forceDefaultActive: true,
        }),
      ],
    });
    activeServers.push(server);
    await server.listen();

    const addr = server.httpServer?.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Server address invalid');
    }

    const evilOrigin = { Origin: 'https://evil.example' };
    const userinfoOrigin = { Origin: 'http://evil@localhost:5173' };

    expect((await httpGet(addr.port, '/api/tasks', evilOrigin)).status).toBe(403);
    expect(
      (await httpGet(addr.port, '/api/tasks/2026-12-14-origin-check', evilOrigin))
        .status
    ).toBe(403);
    expect(
      (await httpGet(addr.port, '/api/tasks/stream', evilOrigin)).status
    ).toBe(403);
    expect((await httpGet(addr.port, '/api/projects', evilOrigin)).status).toBe(
      403
    );
    expect(
      (await httpGet(addr.port, '/api/tasks', userinfoOrigin)).status
    ).toBe(403);

    // Không có Origin (curl / CLI nội bộ) vẫn hợp lệ 200
    expect((await httpGet(addr.port, '/api/tasks')).status).toBe(200);
    // Origin localhost hợp lệ vẫn 200
    expect(
      (
        await httpGet(addr.port, '/api/tasks', {
          Origin: 'http://localhost:5173',
        })
      ).status
    ).toBe(200);
  });

  it('CR2-03: /api/tasks/stream giới hạn số kết nối SSE đồng thời (429) và giải phóng slot khi client ngắt', async () => {
    expect(tasksVitePluginExt.MAX_SSE_CLIENTS).toBe(32);

    const tasksRoot = await makeTempDir('cr203-tasks-');
    const registryDir = await makeTempDir('cr203-reg-');
    await createMinimalTask(tasksRoot, '2026-12-14-sse-limit');

    const pluginOptions = {
      registryPath: path.join(registryDir, 'reg.json'),
      forceDefaultActive: true,
      maxSseClients: 2,
    } as TasksPluginOptions & { maxSseClients?: number };

    const server = await createServer({
      configFile: false,
      root: os.tmpdir(),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
      plugins: [createTasksVitePlugin(tasksRoot, pluginOptions)],
    });
    activeServers.push(server);
    await server.listen();

    const addr = server.httpServer?.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Server address invalid');
    }

    const sse1 = await openSseConnection(addr.port);
    const sse2 = await openSseConnection(addr.port);
    try {
      expect(sse1.status).toBe(200);
      expect(sse2.status).toBe(200);

      // Kết nối thứ 3 vượt ngưỡng 2 -> phải trả 429
      const overLimit = await httpGet(addr.port, '/api/tasks/stream');
      expect(overLimit.status).toBe(429);

      // Đóng 1 kết nối -> slot được giải phóng -> kết nối mới được 200
      sse1.close();
      await new Promise((r) => setTimeout(r, 80));

      const sse3 = await openSseConnection(addr.port);
      try {
        expect(sse3.status).toBe(200);
      } finally {
        sse3.close();
      }
    } finally {
      sse1.close();
      sse2.close();
    }
  });

  it('AC-03: AGENTS.md (<16384B) và 4 role skills đồng bộ đủ 8 quy tắc #doall (a)-(h) trên workspace và global plugin', () => {
    const readText = (p: string): string => fsSync.readFileSync(p, 'utf8');

    const wsAgentsPath = path.join(REPO_ROOT, 'AGENTS.md');
    const wsArchPath = path.join(
      REPO_ROOT,
      '.agents',
      'skills',
      'role-architect',
      'SKILL.md'
    );
    const wsDevPath = path.join(
      REPO_ROOT,
      '.agents',
      'skills',
      'role-dev',
      'SKILL.md'
    );
    const wsRevPath = path.join(
      REPO_ROOT,
      '.agents',
      'skills',
      'role-reviewer',
      'SKILL.md'
    );
    const wsTestPath = path.join(
      REPO_ROOT,
      '.agents',
      'skills',
      'role-tester',
      'SKILL.md'
    );

    const assertRuleSet = (
      agentsContent: string,
      archContent: string,
      devContent: string,
      revContent: string,
      testContent: string
    ) => {
      expect(Buffer.byteLength(agentsContent, 'utf8')).toBeLessThan(16384);

      // (a) Dev nhánh bàn giao patch + [CREATE] ra vị trí bền vững trước khi nhánh kết thúc
      expect(agentsContent).toMatch(/scratch\/|bền vững/i);
      expect(devContent).toMatch(/scratch\/|bền vững/i);
      expect(devContent).toMatch(/\[CREATE\]/);

      // (b) Trọng tài loại baseline chưa commit của workspace chính khỏi numstat & patch
      expect(agentsContent).toMatch(/baseline|chưa commit/i);
      expect(agentsContent).toMatch(/numstat/);

      // (c) Copy file test untracked vào nhánh Dev; Dev cấm sửa test nhưng phản biện qua điều phối
      expect(agentsContent).toMatch(/cấm sửa.*test|không.*sửa.*test/i);
      expect(devContent).toMatch(/phản biện/i);
      expect(testContent).toMatch(/phản biện/i);

      // (d) 2 Architect viết nháp riêng / send_message, Điều phối ghi tuần tự vào 01b-debate-log.md
      expect(agentsContent).toMatch(/nháp riêng|send_message/i);
      expect(archContent).toMatch(/nháp riêng|send_message/i);
      expect(archContent).toMatch(/01b-debate-log\.md/);

      // (e) Tester Test-First chạy typecheck / lint (chỉ RED ở runtime)
      expect(agentsContent).toMatch(/typecheck/i);
      expect(testContent).toMatch(/typecheck/i);
      expect(testContent).toMatch(/lint/i);

      // (f) Test raycast 3D khẳng định trực tiếp tập object + điểm chiếu không bị che
      expect(agentsContent).toMatch(/raycast|clickableMeshes/i);
      expect(testContent).toMatch(/clickableMeshes|tập object/i);
      expect(testContent).toMatch(/che/i);

      // (g) Mẫu Prompt Điều Phối Cố Định của Reviewer & Tester dùng git status -u và đọc file untracked
      expect(agentsContent).toMatch(/git status -u/);
      expect(agentsContent).toMatch(/untracked/i);
      expect(revContent).toMatch(/git status -u/);
      expect(revContent).toMatch(/untracked/i);
      expect(testContent).toMatch(/git status -u/);
      expect(testContent).toMatch(/untracked/i);
    };

    assertRuleSet(
      readText(wsAgentsPath),
      readText(wsArchPath),
      readText(wsDevPath),
      readText(wsRevPath),
      readText(wsTestPath)
    );

    // (h) Khi không ở trong nhánh staging (tức trước Dev hoặc sau khi Điều phối sync global plugin), kiểm tra luôn bản global
    if (!fsSync.existsSync(STAGING_HOOK) && fsSync.existsSync(GLOBAL_PLUGIN_DIR)) {
      const glAgents = readText(
        path.join(GLOBAL_PLUGIN_DIR, 'rules', 'AGENTS.md')
      );
      expect(glAgents).toContain(
        '# AGENTS.md — Nội Quy & Bộ Điều Phối Công Ty AI (Global Plugin)'
      );
      expect(glAgents).toContain('Ưu tiên bản Workspace');
      expect(glAgents).toContain('Zero-Config Fallback');

      assertRuleSet(
        glAgents,
        readText(path.join(GLOBAL_PLUGIN_DIR, 'skills', 'role-architect', 'SKILL.md')),
        readText(path.join(GLOBAL_PLUGIN_DIR, 'skills', 'role-dev', 'SKILL.md')),
        readText(path.join(GLOBAL_PLUGIN_DIR, 'skills', 'role-reviewer', 'SKILL.md')),
        readText(path.join(GLOBAL_PLUGIN_DIR, 'skills', 'role-tester', 'SKILL.md'))
      );
    }
  });

  it('AC-04: hook check-task-flag.cjs nhận diện đúng dấu câu/ngoặc/backtick, loại trừ URL/mã màu/từ ghép và fail-open khi invocationNum !== 1', () => {
    const hookPath = fsSync.existsSync(STAGING_HOOK)
      ? STAGING_HOOK
      : GLOBAL_HOOK;
    expect(fsSync.existsSync(hookPath)).toBe(true);

    const expectMatched = (text: string, expectedKind: 'doall' | 'do') => {
      const res = runHook(
        hookPath,
        JSON.stringify({ invocationNum: 1, lastUserInput: text })
      );
      expect(res.status).toBe(0);
      const parsed = JSON.parse(res.stdout) as {
        injectSteps?: Array<{ systemMessage?: { systemMessage?: string } }>;
      };
      const msg = parsed.injectSteps?.[0]?.systemMessage?.systemMessage ?? '';
      expect(msg.length).toBeGreaterThan(0);
      if (expectedKind === 'doall') {
        expect(msg).toContain('#doall');
      } else {
        expect(msg).toContain('#do/#task');
        expect(msg).not.toContain('#doall');
      }
    };

    const expectFailOpen = (rawInput: string) => {
      const res = runHook(hookPath, rawInput);
      expect(res.status).toBe(0);
      expect(res.stdout).toBe('{}');
    };

    // Happy & Boundary dấu câu / ngoặc / nháy / backtick
    expectMatched('"#doall" kiểm tra toàn bộ', 'doall');
    expectMatched('(#do) sửa bug nhỏ', 'do');
    expectMatched('[#task] tạo tài liệu', 'do');
    expectMatched('làm ngay #do.', 'do');
    expectMatched('chạy `#doall` ngay', 'doall');
    expectMatched('“#taskall” refactor module', 'doall');

    // Negative: từ ghép, hyphen, URL fragment, mã màu
    expectFailOpen(
      JSON.stringify({ invocationNum: 1, lastUserInput: 'abc#do test' })
    );
    expectFailOpen(
      JSON.stringify({ invocationNum: 1, lastUserInput: 'foo#doall test' })
    );
    expectFailOpen(
      JSON.stringify({
        invocationNum: 1,
        lastUserInput: 'không chạy #do-something nhé',
      })
    );
    expectFailOpen(
      JSON.stringify({
        invocationNum: 1,
        lastUserInput: 'xem https://example.com/#do trang này',
      })
    );
    expectFailOpen(
      JSON.stringify({
        invocationNum: 1,
        lastUserInput: 'màu nền #fff hoặc #do123',
      })
    );

    // Fail-open khi invocationNum !== 1, rỗng, lỗi JSON
    expectFailOpen(
      JSON.stringify({ invocationNum: 2, lastUserInput: '#doall lặp lại' })
    );
    expectFailOpen('');
    expectFailOpen('{invalid-json');
    expectFailOpen(JSON.stringify({ invocationNum: 1 }));
  });

  it('AC-08: .agents/lessons.md ghi nhận bài học mới về quy trình #doall và Hard Gate', () => {
    const lessonsPath = path.join(REPO_ROOT, '.agents', 'lessons.md');
    const content = fsSync.readFileSync(lessonsPath, 'utf8');
    const dataRows = content
      .split(/\r?\n/)
      .filter(
        (line) =>
          line.startsWith('|') &&
          !line.startsWith('| Lỗi |') &&
          !line.startsWith('| :---')
      );

    expect(dataRows.length).toBeGreaterThanOrEqual(5);
    expect(content).toMatch(
      /2026-12-14-doall-close-gaps|close-gaps|check-task-flag|MAX_SSE_CLIENTS/i
    );
  });
});
