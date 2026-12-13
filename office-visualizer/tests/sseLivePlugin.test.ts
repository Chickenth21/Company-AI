// @vitest-environment node
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';
import {
  POLL_FALLBACK_MS,
  WATCH_DEBOUNCE_MS,
  createTasksVitePlugin,
} from '../server/tasksVitePlugin';
import {
  ROLE_STATIONS,
  CAMERA_PRESETS,
  getRoleVisualState,
  getSpeechBubbleText,
} from '../src/scene/officeLayout';
import type { TasksPayload } from '../src/types/office';

const tempDirs: string[] = [];
const activeServers: ViteDevServer[] = [];

async function makeTempTasksRoot(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-office-sse-'));
  tempDirs.push(dir);
  return dir;
}

function httpRequest(
  port: number,
  reqPath: string,
  method = 'GET'
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      `http://127.0.0.1:${port}${reqPath}`,
      { method },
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

afterEach(async () => {
  await Promise.all(activeServers.splice(0).map((s) => s.close()));
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

describe('AC-01, AC-02, AC-03: Layout mapping & Live SSE file-change detection', () => {
  it('AC-01 & AC-02: ánh xạ đủ 5 nhân sự + Giám đốc, 7 camera preset (0..6) và Speech Bubble theo trạng thái', () => {
    expect(WATCH_DEBOUNCE_MS).toBe(80);
    expect(POLL_FALLBACK_MS).toBe(1000);
    const ids = ROLE_STATIONS.map((s) => s.id);
    expect(ids).toEqual(['ceo', 'ba', 'architect', 'dev', 'reviewer', 'tester']);
    expect(Object.keys(CAMERA_PRESETS)).toEqual(['0', '1', '2', '3', '4', '5', '6']);

    const mockTask = {
      slug: 't1',
      title: 'T1',
      flow: 'Full Flow' as const,
      stage: 'TEST' as const,
      gate1Approved: true,
      gate2Approved: true,
      loopCount: 2,
      maxLoops: 3 as const,
      activeRole: 'tester' as const,
      handoffFrom: 'reviewer' as const,
      handoffTo: 'tester' as const,
      handoffType: 'forward' as const,
      isReworkActive: false,
      loopLogs: [],
      debateMessages: [],
      debateParticipants: [],
      debateResolved: false,
      documents: {} as never,
      activities: [],
      parseWarnings: [],
      updatedAt: '2026-12-06T00:00:00Z',
      contentHash: 'h',
    };

    expect(getRoleVisualState(mockTask, 'tester')).toBe('working');
    expect(getRoleVisualState(mockTask, 'ba')).toBe('idle');
    expect(getSpeechBubbleText(mockTask, 'tester')).toContain('2/3');
  });

  it('AC-03 & Read-Only API: phát hiện thay đổi file trên đĩa qua SSE, chặn POST (405) và _template (400)', async () => {
    const tasksRoot = await makeTempTasksRoot();
    await fs.mkdir(path.join(tasksRoot, '_template'));
    const taskDir = path.join(tasksRoot, '2026-12-06-live-check');
    await fs.mkdir(taskDir);
    const statusPath = path.join(taskDir, 'status.md');
    await fs.writeFile(
      statusPath,
      '- **Task:** `Live Check`\n- **Trạng thái hiện tại:** `BA`\n- **Vòng kiểm định:** `0/3`\n'
    );

    const server = await createServer({
      configFile: false,
      root: os.tmpdir(),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
      plugins: [createTasksVitePlugin(tasksRoot)],
    });
    activeServers.push(server);
    await server.listen();

    const address = server.httpServer?.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    expect(port).toBeGreaterThan(0);

    const postRes = await httpRequest(port, '/api/tasks', 'POST');
    expect(postRes.status).toBe(405);

    const tmplRes = await httpRequest(port, '/api/tasks/_template', 'GET');
    expect(tmplRes.status).toBe(400);

    const snapshots: TasksPayload[] = [];

    await new Promise<void>((resolve, reject) => {
      let buffer = '';
      let updatedTriggered = false;
      const timeout = setTimeout(() => {
        req.destroy();
        reject(new Error('SSE update timeout'));
      }, 6000);

      const req = http.get(`http://127.0.0.1:${port}/api/tasks/stream`, (res) => {
        expect(res.statusCode).toBe(200);
        res.on('data', (chunk: Buffer) => {
          buffer += chunk.toString('utf8');
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            if (!frame.includes('event: snapshot')) continue;
            const dataLine = frame
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!dataLine) continue;
            const payload = JSON.parse(
              dataLine.slice('data: '.length)
            ) as TasksPayload;
            snapshots.push(payload);

            if (snapshots.length === 1 && !updatedTriggered) {
              updatedTriggered = true;
              expect(payload.tasks[0]?.stage).toBe('BA');
              void fs.writeFile(
                statusPath,
                '- **Task:** `Live Check`\n- **Trạng thái hiện tại:** `WAIT_GATE_1`\n- **Vòng kiểm định:** `0/3`\n'
              );
            } else if (
              snapshots.some((p) => p.tasks[0]?.stage === 'WAIT_GATE_1')
            ) {
              clearTimeout(timeout);
              req.destroy();
              resolve();
            }
          }
        });
      });

      req.on('error', (err: NodeJS.ErrnoException) => {
        if (err.code !== 'ECONNRESET') {
          clearTimeout(timeout);
          reject(err);
        }
      });
    });

    expect(snapshots.length).toBeGreaterThanOrEqual(2);
    expect(snapshots[snapshots.length - 1].tasks[0]?.stage).toBe('WAIT_GATE_1');
  });

  it('AUD-17: server.close() đóng sạch kết nối SSE đang mở và kết thúc ngay', async () => {
    const tasksRoot = await makeTempTasksRoot();
    const taskDir = path.join(tasksRoot, '2026-12-14-sse-close');
    await fs.mkdir(taskDir);
    await fs.writeFile(
      path.join(taskDir, 'status.md'),
      '- **Task:** `SSE Close`\n- **Trạng thái hiện tại:** `BA`\n- **Vòng kiểm định:** `0/3`\n'
    );

    const server = await createServer({
      configFile: false,
      root: os.tmpdir(),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
      plugins: [createTasksVitePlugin(tasksRoot)],
    });
    activeServers.push(server);
    await server.listen();

    const address = server.httpServer?.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    expect(port).toBeGreaterThan(0);

    const reqHolder: { current: http.ClientRequest | null } = { current: null };
    let streamEnded = false;

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reqHolder.current?.destroy();
        reject(new Error('Initial SSE snapshot timeout'));
      }, 3000);

      const req = http.get(`http://127.0.0.1:${port}/api/tasks/stream`, (res) => {
        expect(res.statusCode).toBe(200);
        let buffer = '';
        res.on('end', () => {
          streamEnded = true;
        });
        res.on('close', () => {
          streamEnded = true;
        });
        res.on('data', (chunk: Buffer) => {
          buffer += chunk.toString('utf8');
          if (buffer.includes('event: snapshot')) {
            clearTimeout(timeout);
            resolve();
          }
        });
      });
      reqHolder.current = req;
      req.on('error', () => {
        // Bỏ qua lỗi socket khi server đóng
      });
    });

    // Giữ kết nối SSE đang mở rồi gọi server.close() -> phải đóng kết nối SSE và thoát trong <= 1500ms
    const closeOutcome = await Promise.race([
      server.close().then(() => 'closed' as const),
      new Promise<'timeout'>((resolve) =>
        setTimeout(() => resolve('timeout'), 1500)
      ),
    ]);

    // Xóa khỏi activeServers nếu đã đóng xong để afterEach không đóng lại
    if (closeOutcome === 'closed') {
      const idx = activeServers.indexOf(server);
      if (idx !== -1) activeServers.splice(idx, 1);
    }
    reqHolder.current?.destroy();

    expect(closeOutcome).toBe('closed');
    expect(streamEnded).toBe(true);
  });

  it('R-04: response SSE /api/tasks/stream có header X-Content-Type-Options: nosniff', async () => {
    const tasksRoot = await makeTempTasksRoot();
    const server = await createServer({
      configFile: false,
      root: os.tmpdir(),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
      plugins: [createTasksVitePlugin(tasksRoot)],
    });
    activeServers.push(server);
    await server.listen();

    const address = server.httpServer?.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    expect(port).toBeGreaterThan(0);

    const headerValue = await new Promise<string | string[] | undefined>(
      (resolve, reject) => {
        const timeout = setTimeout(() => {
          req.destroy();
          reject(new Error('SSE header check timeout'));
        }, 3000);

        const req = http.get(
          `http://127.0.0.1:${port}/api/tasks/stream`,
          (res) => {
            expect(res.statusCode).toBe(200);
            clearTimeout(timeout);
            const nosniff = res.headers['x-content-type-options'];
            req.destroy();
            resolve(nosniff);
          }
        );
        req.on('error', (err: NodeJS.ErrnoException) => {
          if (err.code !== 'ECONNRESET') {
            clearTimeout(timeout);
            reject(err);
          }
        });
      }
    );

    expect(headerValue).toBe('nosniff');
  });
});
