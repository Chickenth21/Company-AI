// @vitest-environment node
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createProjectsRegistry,
  resolveProjectPaths,
} from '../server/projectsRegistry';
import { createTasksVitePlugin } from '../server/tasksVitePlugin';
import type { ProjectsPayload, TasksPayload } from '../src/types/office';

const tempDirs: string[] = [];
const activeServers: ViteDevServer[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function httpRequest(
  port: number,
  reqPath: string,
  method = 'GET',
  body?: unknown,
  customHeaders?: Record<string, string>,
  rawBody?: string
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const bodyStr =
      rawBody !== undefined
        ? rawBody
        : body !== undefined
          ? JSON.stringify(body)
          : undefined;
    const headers: Record<string, string | number> = {
      ...(customHeaders ?? {}),
    };
    if (bodyStr !== undefined) {
      if (!headers['Content-Type'] && !headers['content-type']) {
        headers['Content-Type'] = 'application/json';
      }
      headers['Content-Length'] = Buffer.byteLength(bodyStr);
    }

    const req = http.request(
      `http://127.0.0.1:${port}${reqPath}`,
      {
        method,
        headers: Object.keys(headers).length > 0 ? headers : undefined,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk: Buffer) => {
          data += chunk.toString('utf8');
        });
        res.on('end', () => {
          resolve({ status: res.statusCode ?? 0, body: data });
        });
      }
    );
    req.on('error', reject);
    if (bodyStr !== undefined) {
      req.write(bodyStr);
    }
    req.end();
  });
}

afterEach(async () => {
  await Promise.all(activeServers.splice(0).map((s) => s.close()));
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

describe('Multi-Project Registry & Hot-Swap Watcher (AC-03..AC-06)', () => {
  it('AC-03 & AC-04: resolveProjectPaths & ProjectsRegistry lưu bền vững, nhận diện cả gốc dự án lẫn .agents/tasks', async () => {
    const projectA = await makeTempDir('proj-a-');
    const projectB = await makeTempDir('proj-b-');
    await fs.mkdir(path.join(projectB, '.agents', 'tasks'), { recursive: true });
    const registryDir = await makeTempDir('reg-');
    const registryPath = path.join(registryDir, 'registry.json');

    const badRelative = await resolveProjectPaths('relative/folder');
    expect(badRelative.ok).toBe(false);

    const resolvedB = await resolveProjectPaths(
      path.join(projectB, '.agents', 'tasks')
    );
    expect(resolvedB.ok).toBe(true);
    if (resolvedB.ok) {
      expect(resolvedB.projectPath).toBe(path.resolve(projectB));
      expect(resolvedB.tasksRoot).toBe(
        path.resolve(projectB, '.agents', 'tasks')
      );
    }

    const reg1 = createProjectsRegistry({
      defaultTasksRoot: path.join(projectA, '.agents', 'tasks'),
      defaultName: 'Dự án A',
      registryPath,
    });
    const added = await reg1.addProject({ name: 'Dự án B', path: projectB });
    expect(added.ok).toBe(true);
    expect(added.ok && added.payload.activeProjectId).not.toBe('default');

    // Khởi tạo lại registry từ file -> giữ nguyên Dự án B & trạng thái active
    const reg2 = createProjectsRegistry({
      defaultTasksRoot: path.join(projectA, '.agents', 'tasks'),
      defaultName: 'Dự án A',
      registryPath,
    });
    const payload2 = reg2.getPayload();
    expect(payload2.projects).toHaveLength(2);
    expect(payload2.activeProjectId).toBe(
      added.ok ? added.project.id : 'unexpected'
    );
  });

  it('AC-03..AC-06: API /api/projects thêm/chuyển/xóa an toàn, giữ /api/tasks POST=405, không xóa file trên đĩa', async () => {
    const projectA = await makeTempDir('srv-a-');
    const tasksA = path.join(projectA, '.agents', 'tasks');
    await fs.mkdir(path.join(tasksA, '2026-12-06-task-a'), { recursive: true });
    await fs.writeFile(
      path.join(tasksA, '2026-12-06-task-a', 'status.md'),
      '- **Task:** `Task Dự Án A`\n- **Trạng thái hiện tại:** `DEV`\n- **Vòng kiểm định:** `0/3`\n'
    );

    const projectB = await makeTempDir('srv-b-');
    const tasksB = path.join(projectB, '.agents', 'tasks');
    const taskBFile = path.join(tasksB, '2026-12-06-task-b', 'status.md');
    await fs.mkdir(path.dirname(taskBFile), { recursive: true });
    await fs.writeFile(
      taskBFile,
      '- **Task:** `Task Dự Án B`\n- **Trạng thái hiện tại:** `REVIEW`\n- **Vòng kiểm định:** `1/3`\n'
    );

    const projectEmpty = await makeTempDir('srv-empty-');

    const server = await createServer({
      configFile: false,
      root: os.tmpdir(),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
      plugins: [createTasksVitePlugin(tasksA, { defaultName: 'Dự án A' })],
    });
    activeServers.push(server);
    await server.listen();

    const address = server.httpServer?.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    expect(port).toBeGreaterThan(0);

    // Giữ nguyên /api/tasks POST -> 405
    const postTasks = await httpRequest(port, '/api/tasks', 'POST', {});
    expect(postTasks.status).toBe(405);

    // Từ chối đường dẫn không tồn tại -> 400 + tiếng Việt rõ ràng
    const badAdd = await httpRequest(port, '/api/projects', 'POST', {
      name: 'Invalid',
      path: path.join(projectA, 'does-not-exist'),
    });
    expect(badAdd.status).toBe(400);
    expect(badAdd.body).toContain('Không tìm thấy thư mục');

    // Chấp nhận cả thư mục hợp lệ chưa có .agents/tasks/
    const emptyAdd = await httpRequest(port, '/api/projects', 'POST', {
      name: 'Dự án Rỗng',
      path: projectEmpty,
    });
    expect(emptyAdd.status).toBe(201);
    const emptyTasksRes = await httpRequest(port, '/api/tasks', 'GET');
    const emptyTasksPayload = JSON.parse(emptyTasksRes.body) as TasksPayload;
    expect(emptyTasksPayload.tasks).toEqual([]);

    // Thêm Dự án B và kiểm tra hot-swap trả đúng task B
    const addB = await httpRequest(port, '/api/projects', 'POST', {
      name: 'Dự án B',
      path: projectB,
    });
    expect(addB.status).toBe(201);
    const addedPayload = JSON.parse(addB.body) as ProjectsPayload & {
      project: { id: string };
    };
    const bId = addedPayload.project.id;

    const tasksAfterB = await httpRequest(port, '/api/tasks', 'GET');
    const tasksBPayload = JSON.parse(tasksAfterB.body) as TasksPayload;
    expect(tasksBPayload.projectId).toBe(bId);
    expect(tasksBPayload.tasks[0]?.title).toBe('Task Dự Án B');

    // Chặn xóa default -> 400
    const delDefault = await httpRequest(port, '/api/projects/default', 'DELETE');
    expect(delDefault.status).toBe(400);

    // Xóa Dự án B: fallback về default và GIỮ NGUYÊN file trên đĩa của Dự án B
    const delB = await httpRequest(port, `/api/projects/${bId}`, 'DELETE');
    expect(delB.status).toBe(200);
    const delPayload = JSON.parse(delB.body) as ProjectsPayload;
    expect(delPayload.activeProjectId).toBe('default');

    const diskContent = await fs.readFile(taskBFile, 'utf8');
    expect(diskContent).toContain('Task Dự Án B');

    const tasksAfterFallback = await httpRequest(port, '/api/tasks', 'GET');
    const tasksAPayload = JSON.parse(tasksAfterFallback.body) as TasksPayload;
    expect(tasksAPayload.projectId).toBe('default');
    expect(tasksAPayload.tasks[0]?.title).toBe('Task Dự Án A');
  });

  it('BUG-01 & BUG-10: chặn %ZZ (400), cross-origin (403), sai Content-Type (415), body >16KB (413) & /select 404/200', async () => {
    const projectA = await makeTempDir('sec-a-');
    const projectB = await makeTempDir('sec-b-');
    const tasksA = path.join(projectA, '.agents', 'tasks');
    await fs.mkdir(tasksA, { recursive: true });
    await fs.mkdir(path.join(projectB, '.agents', 'tasks'), {
      recursive: true,
    });

    const server = await createServer({
      configFile: false,
      root: os.tmpdir(),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
      plugins: [createTasksVitePlugin(tasksA, { defaultName: 'Dự án A' })],
    });
    activeServers.push(server);
    await server.listen();

    const address = server.httpServer?.address();
    const port = typeof address === 'object' && address ? address.port : 0;

    // BUG-01: URI malformation trả 400 JSON thay vì throw
    expect((await httpRequest(port, '/api/tasks/%ZZ', 'GET')).status).toBe(400);
    expect((await httpRequest(port, '/api/projects/%ZZ', 'DELETE')).status).toBe(
      400
    );

    // BUG-10: CSRF Origin ngoài localhost -> 403
    const badOrigin = await httpRequest(
      port,
      '/api/projects',
      'POST',
      { name: 'Evil', path: projectB },
      { Origin: 'https://evil.example' }
    );
    expect(badOrigin.status).toBe(403);

    // BUG-10: Sai Content-Type -> 415
    const badMime = await httpRequest(
      port,
      '/api/projects',
      'POST',
      undefined,
      { 'Content-Type': 'text/plain' },
      JSON.stringify({ name: 'Plain', path: projectB })
    );
    expect(badMime.status).toBe(415);

    // Body > 16KB -> 413
    const oversized = await httpRequest(
      port,
      '/api/projects',
      'POST',
      undefined,
      { 'Content-Type': 'application/json' },
      JSON.stringify({ name: 'Big', path: 'X'.repeat(17 * 1024) })
    );
    expect(oversized.status).toBe(413);

    // POST /api/projects/select không tồn tại -> 404; hợp lệ -> 200
    const missingSelect = await httpRequest(
      port,
      '/api/projects/select',
      'POST',
      { id: 'does-not-exist' }
    );
    expect(missingSelect.status).toBe(404);

    const addedB = await httpRequest(port, '/api/projects', 'POST', {
      name: 'Dự án B',
      path: projectB,
    });
    expect(addedB.status).toBe(201);
    const bId = (
      JSON.parse(addedB.body) as { project: { id: string } }
    ).project.id;

    expect(
      (
        await httpRequest(port, '/api/projects/select', 'POST', {
          id: 'default',
        })
      ).status
    ).toBe(200);
    const reselectB = await httpRequest(port, '/api/projects/select', 'POST', {
      id: bId,
    });
    expect(reselectB.status).toBe(200);
    expect(
      (JSON.parse(reselectB.body) as ProjectsPayload).activeProjectId
    ).toBe(bId);
  });

  it('AUD-16: chặn Host header ngoài localhost (403) và gắn X-Content-Type-Options nosniff', async () => {
    const projectA = await makeTempDir('host-sec-');
    const tasksA = path.join(projectA, '.agents', 'tasks');
    await fs.mkdir(tasksA, { recursive: true });

    const server = await createServer({
      configFile: false,
      root: os.tmpdir(),
      logLevel: 'silent',
      server: { port: 0, host: '127.0.0.1' },
      plugins: [createTasksVitePlugin(tasksA, { defaultName: 'Dự án A' })],
    });
    activeServers.push(server);
    await server.listen();

    const address = server.httpServer?.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    expect(port).toBeGreaterThan(0);

    const requestWithHeaders = (
      reqPath: string,
      customHeaders?: Record<string, string>
    ): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> =>
      new Promise((resolve, reject) => {
        const req = http.request(
          `http://127.0.0.1:${port}${reqPath}`,
          { method: 'GET', headers: customHeaders },
          (res) => {
            let data = '';
            res.on('data', (chunk: Buffer) => {
              data += chunk.toString('utf8');
            });
            res.on('end', () => {
              resolve({
                status: res.statusCode ?? 0,
                headers: res.headers,
                body: data,
              });
            });
          }
        );
        req.on('error', reject);
        req.end();
      });

    // Host hợp lệ -> 200 kèm X-Content-Type-Options: nosniff
    const okRes = await requestWithHeaders('/api/tasks', {
      Host: `localhost:${port}`,
    });
    expect(okRes.status).toBe(200);
    expect(okRes.headers['x-content-type-options']).toBe('nosniff');

    // Host ngoài localhost (DNS rebinding) -> 403 JSON kèm nosniff
    const evilHost = await requestWithHeaders('/api/tasks', {
      Host: `evil.attacker.com:${port}`,
    });
    expect(evilHost.status).toBe(403);
    expect(evilHost.headers['x-content-type-options']).toBe('nosniff');

    const ipHost = await requestWithHeaders('/api/projects', {
      Host: `192.168.1.50:${port}`,
    });
    expect(ipHost.status).toBe(403);

    // Error JSON response cũng gắn nosniff
    const badUri = await requestWithHeaders('/api/tasks/%ZZ', {
      Host: `127.0.0.1:${port}`,
    });
    expect(badUri.status).toBe(400);
    expect(badUri.headers['x-content-type-options']).toBe('nosniff');
  });
});
