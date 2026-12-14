import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin, ViteDevServer } from 'vite';
import { createProjectsRegistry } from './projectsRegistry';
import {
  computePayloadHash,
  isValidTaskSlug,
  loadAllTasks,
  loadTaskBySlug,
  tasksDirectoryExists,
} from './tasksService';

export const WATCH_DEBOUNCE_MS = 80;
export const POLL_FALLBACK_MS = 1000;
export const POLL_WATCHER_ACTIVE_MS = 5000;
export const MAX_SSE_CLIENTS = 32;
const MAX_JSON_BODY_BYTES = 16 * 1024;
const ALLOWED_ORIGIN_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export interface TasksPluginOptions {
  registryPath?: string;
  defaultName?: string;
  forceDefaultActive?: boolean;
  maxSseClients?: number;
}

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  if (res.writableEnded || res.destroyed) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function safeDecodeURIComponent(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function isAllowedLocalOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    return (
      parsed.username === '' &&
      parsed.password === '' &&
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      ALLOWED_ORIGIN_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

function isAllowedLocalHost(req: IncomingMessage): boolean {
  if (typeof req.headers.host !== 'string') return false;
  const host = req.headers.host.trim();
  if (!host || /[@/?#\\\s]/.test(host)) return false;
  try {
    const parsed = new URL(`http://${host}`);
    return (
      parsed.username === '' &&
      parsed.password === '' &&
      parsed.pathname === '/' &&
      parsed.search === '' &&
      parsed.hash === '' &&
      ALLOWED_ORIGIN_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

function hasJsonContentType(req: IncomingMessage): boolean {
  const ct = req.headers['content-type'];
  if (!ct) return false;
  return ct.toLowerCase().includes('application/json');
}

async function readJsonBody(
  req: IncomingMessage
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number; error: string }
> {
  return new Promise((resolve) => {
    let totalBytes = 0;
    const chunks: Buffer[] = [];
    let settled = false;

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        settled = true;
        chunks.length = 0;
        req.resume();
        resolve({
          ok: false,
          status: 413,
          error: 'Dữ liệu gửi lên vượt quá giới hạn 16KB.',
        });
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({ ok: true, data: {} });
        return;
      }
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          resolve({
            ok: false,
            status: 400,
            error: 'Payload JSON không hợp lệ.',
          });
          return;
        }
        resolve({ ok: true, data: parsed as Record<string, unknown> });
      } catch {
        resolve({
          ok: false,
          status: 400,
          error: 'Không thể phân tích cú pháp JSON.',
        });
      }
    });

    req.on('error', () => {
      if (!settled) {
        settled = true;
        resolve({
          ok: false,
          status: 400,
          error: 'Lỗi đọc dữ liệu yêu cầu.',
        });
      }
    });
  });
}

export function createTasksVitePlugin(
  tasksRoot: string,
  options: TasksPluginOptions = {}
): Plugin {
  return {
    name: 'ai-company-tasks-readonly-api',
    configureServer(server: ViteDevServer) {
      const registry = createProjectsRegistry({
        defaultTasksRoot: tasksRoot,
        defaultName: options.defaultName,
        registryPath: options.registryPath,
        forceDefaultActive: options.forceDefaultActive,
      });

      const sseClients = new Set<{
        res: ServerResponse;
        lastHash: string;
        cleanup: () => void;
      }>();

      let activeProject = registry.getActiveProject();
      let activeTasksRoot = activeProject.tasksRoot;
      let activeProjectId = activeProject.id;

      let watcher: fs.FSWatcher | null = null;
      let debounceTimer: ReturnType<typeof setTimeout> | null = null;
      let pollTimer: ReturnType<typeof setInterval> | null = null;
      let isScanning = false;
      let rescanQueued = false;
      let closed = false;
      let lastPollScanAt = Date.now();

      const safeWriteSse = (
        client: { res: ServerResponse; cleanup: () => void },
        dataLine: string
      ): boolean => {
        if (client.res.writableEnded || client.res.destroyed) {
          client.cleanup();
          sseClients.delete(client as never);
          return false;
        }
        try {
          client.res.write(dataLine);
          return true;
        } catch {
          client.cleanup();
          sseClients.delete(client as never);
          return false;
        }
      };

      const broadcastProjects = (): void => {
        if (closed || sseClients.size === 0) return;
        const dataLine = `event: projects\ndata: ${JSON.stringify(registry.getPayload())}\n\n`;
        for (const client of Array.from(sseClients)) {
          safeWriteSse(client, dataLine);
        }
      };

      const broadcastIfChanged = async (): Promise<void> => {
        if (closed || sseClients.size === 0) return;
        if (isScanning) {
          rescanQueued = true;
          return;
        }

        const scanTasksRoot = activeTasksRoot;
        const scanProjectId = activeProjectId;
        isScanning = true;
        try {
          const payload = await loadAllTasks(scanTasksRoot, scanProjectId);
          if (closed || scanProjectId !== activeProjectId) {
            return;
          }
          const hash = computePayloadHash(payload);

          // Lazy serialize: chỉ JSON.stringify khi có ít nhất 1 client cần snapshot mới
          let dataLine: string | null = null;
          for (const client of Array.from(sseClients)) {
            if (client.lastHash !== hash) {
              if (dataLine === null) {
                dataLine = `event: snapshot\ndata: ${JSON.stringify(payload)}\n\n`;
              }
              if (safeWriteSse(client, dataLine)) {
                client.lastHash = hash;
              }
            }
          }
        } catch {
          // Bỏ qua lỗi tạm thời khi file đang được ghi trên đĩa
        } finally {
          lastPollScanAt = Date.now();
          isScanning = false;
          if (rescanQueued && !closed) {
            rescanQueued = false;
            void broadcastIfChanged();
          }
        }
      };

      const scheduleBroadcast = (): void => {
        if (closed) return;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          debounceTimer = null;
          void broadcastIfChanged();
        }, WATCH_DEBOUNCE_MS);
      };

      const ensureWatcher = (): void => {
        if (closed || watcher) return;
        try {
          if (fs.existsSync(activeTasksRoot)) {
            watcher = fs.watch(activeTasksRoot, { recursive: true }, () => {
              scheduleBroadcast();
            });
            watcher.on('error', () => {
              watcher?.close();
              watcher = null;
            });
          }
        } catch {
          watcher = null;
        }
      };

      const hotSwapActiveProject = (): void => {
        if (debounceTimer) {
          clearTimeout(debounceTimer);
          debounceTimer = null;
        }
        if (watcher) {
          watcher.close();
          watcher = null;
        }
        activeProject = registry.getActiveProject();
        activeTasksRoot = activeProject.tasksRoot;
        activeProjectId = activeProject.id;
        rescanQueued = false;

        for (const client of sseClients) {
          client.lastHash = '';
        }

        ensureWatcher();
        broadcastProjects();
        if (isScanning) {
          rescanQueued = true;
        } else {
          void broadcastIfChanged();
        }
      };

      ensureWatcher();

      pollTimer = setInterval(() => {
        ensureWatcher();
        if (sseClients.size === 0) return;
        // Khi fs.watch đang chạy, chỉ quét lưới an toàn mỗi 5000ms để giảm Disk I/O lúc rảnh
        if (watcher !== null) {
          if (Date.now() - lastPollScanAt < POLL_WATCHER_ACTIVE_MS) {
            return;
          }
        }
        void broadcastIfChanged();
      }, POLL_FALLBACK_MS);

      const teardown = (): void => {
        if (closed) return;
        closed = true;
        if (debounceTimer) {
          clearTimeout(debounceTimer);
          debounceTimer = null;
        }
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        if (watcher) {
          watcher.close();
          watcher = null;
        }
        for (const client of sseClients) {
          client.cleanup();
          if (!client.res.writableEnded && !client.res.destroyed) {
            try {
              client.res.end();
            } catch {
              // Bỏ qua lỗi socket khi đóng server
            }
          }
        }
        sseClients.clear();
      };

      const origServerClose = server.close.bind(server);
      server.close = async () => {
        teardown();
        await new Promise((resolve) => setTimeout(resolve, 15));
        return origServerClose();
      };
      server.httpServer?.once('close', teardown);

      server.middlewares.use(
        (req: IncomingMessage, res: ServerResponse, next: () => void) => {
          const rawUrl = req.url ?? '/';
          const pathname = rawUrl.split('?')[0];

          if (!pathname.startsWith('/api/')) {
            next();
            return;
          }

          if (!isAllowedLocalHost(req)) {
            sendJson(res, 403, {
              error: 'Từ chối Host header không thuộc localhost.',
            });
            return;
          }

          if (!isAllowedLocalOrigin(req)) {
            sendJson(res, 403, {
              error: 'Từ chối yêu cầu từ nguồn (Origin) bên ngoài.',
            });
            return;
          }

          // Quản lý danh sách dự án theo dõi (/api/projects*) — chỉ cho phép Origin cục bộ
          if (pathname === '/api/projects') {
            if (req.method === 'GET') {
              sendJson(res, 200, registry.getPayload());
              return;
            }
            if (req.method === 'POST') {
              if (!hasJsonContentType(req)) {
                sendJson(res, 415, {
                  error: 'Content-Type bắt buộc là application/json.',
                });
                return;
              }
              void readJsonBody(req)
                .then(async (bodyResult) => {
                  if (!bodyResult.ok) {
                    sendJson(res, bodyResult.status, {
                      error: bodyResult.error,
                    });
                    return;
                  }
                  const inputPath =
                    typeof bodyResult.data.path === 'string'
                      ? bodyResult.data.path
                      : '';
                  const inputName =
                    typeof bodyResult.data.name === 'string'
                      ? bodyResult.data.name
                      : undefined;
                  const added = await registry.addProject({
                    name: inputName,
                    path: inputPath,
                  });
                  if (!added.ok) {
                    sendJson(res, added.status, { error: added.error });
                    return;
                  }
                  hotSwapActiveProject();
                  sendJson(res, 201, {
                    project: added.project,
                    ...added.payload,
                  });
                })
                .catch(() => {
                  sendJson(res, 500, {
                    error: 'Lỗi máy chủ khi thêm dự án.',
                  });
                });
              return;
            }
            sendJson(res, 405, { error: 'Phương thức không được hỗ trợ.' });
            return;
          }

          if (pathname === '/api/projects/select') {
            if (req.method !== 'POST') {
              sendJson(res, 405, { error: 'Chỉ hỗ trợ POST cho /select.' });
              return;
            }
            if (!hasJsonContentType(req)) {
              sendJson(res, 415, {
                error: 'Content-Type bắt buộc là application/json.',
              });
              return;
            }
            void readJsonBody(req)
              .then((bodyResult) => {
                if (!bodyResult.ok) {
                  sendJson(res, bodyResult.status, { error: bodyResult.error });
                  return;
                }
                const projectId =
                  typeof bodyResult.data.id === 'string'
                    ? bodyResult.data.id
                    : '';
                if (!projectId) {
                  sendJson(res, 400, { error: 'Thiếu mã dự án (id).' });
                  return;
                }
                const selected = registry.selectProject(projectId);
                if (!selected.ok) {
                  sendJson(res, selected.status, { error: selected.error });
                  return;
                }
                hotSwapActiveProject();
                sendJson(res, 200, selected.payload);
              })
              .catch(() => {
                sendJson(res, 500, {
                  error: 'Lỗi máy chủ khi chuyển dự án.',
                });
              });
            return;
          }

          if (pathname.startsWith('/api/projects/')) {
            if (req.method !== 'DELETE') {
              sendJson(res, 405, { error: 'Chỉ hỗ trợ DELETE theo mã dự án.' });
              return;
            }
            const rawId = safeDecodeURIComponent(
              pathname.slice('/api/projects/'.length)
            );
            if (rawId === null) {
              sendJson(res, 400, { error: 'Mã dự án (URL) không hợp lệ.' });
              return;
            }
            const removed = registry.removeProject(rawId);
            if (!removed.ok) {
              sendJson(res, removed.status, { error: removed.error });
              return;
            }
            hotSwapActiveProject();
            sendJson(res, 200, removed.payload);
            return;
          }

          // Các endpoint /api/tasks* và /api/health giữ nguyên Read-Only 100% (chỉ GET)
          if (req.method !== 'GET') {
            sendJson(res, 405, {
              error: 'Read-only API: chỉ hỗ trợ phương thức GET.',
            });
            return;
          }

          if (pathname === '/api/health') {
            void tasksDirectoryExists(activeTasksRoot)
              .then((tasksDirExists) => {
                sendJson(res, 200, {
                  ok: true,
                  activeProjectId,
                  tasksDirExists,
                  timestamp: new Date().toISOString(),
                });
              })
              .catch(() => {
                sendJson(res, 500, { error: 'Lỗi kiểm tra trạng thái.' });
              });
            return;
          }

          if (pathname === '/api/tasks') {
            void loadAllTasks(activeTasksRoot, activeProjectId)
              .then((payload) => {
                sendJson(res, 200, payload);
              })
              .catch(() => {
                sendJson(res, 500, {
                  error: 'Lỗi đọc danh sách task.',
                });
              });
            return;
          }

          if (pathname === '/api/tasks/stream') {
            const maxClients = options.maxSseClients ?? MAX_SSE_CLIENTS;
            if (sseClients.size >= maxClients) {
              sendJson(res, 429, {
                error: 'Quá nhiều kết nối SSE đồng thời.',
              });
              return;
            }

            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Cache-Control', 'no-cache, no-transform');
            res.setHeader('Connection', 'keep-alive');
            res.flushHeaders?.();

            let cleanedUp = false;
            const heartbeatTimer = setInterval(() => {
              safeWriteSse(
                client,
                `event: heartbeat\ndata: ${JSON.stringify({ timestamp: new Date().toISOString() })}\n\n`
              );
            }, 15000);

            const client = {
              res,
              lastHash: '',
              cleanup: () => {
                if (cleanedUp) return;
                cleanedUp = true;
                clearInterval(heartbeatTimer);
              },
            };

            const detachClient = (): void => {
              client.cleanup();
              sseClients.delete(client);
            };

            sseClients.add(client);
            safeWriteSse(
              client,
              `event: projects\ndata: ${JSON.stringify(registry.getPayload())}\n\n`
            );
            ensureWatcher();
            void broadcastIfChanged();

            req.on('close', detachClient);
            res.on('close', detachClient);
            res.on('error', detachClient);
            return;
          }

          if (pathname.startsWith('/api/tasks/')) {
            const rawSlug = safeDecodeURIComponent(
              pathname.slice('/api/tasks/'.length)
            );
            if (rawSlug === null || !isValidTaskSlug(rawSlug)) {
              sendJson(res, 400, {
                error: 'Slug không hợp lệ hoặc bị chặn (_template).',
              });
              return;
            }

            void loadTaskBySlug(activeTasksRoot, rawSlug)
              .then((task) => {
                if (!task) {
                  sendJson(res, 404, { error: 'Không tìm thấy task.' });
                  return;
                }
                sendJson(res, 200, task);
              })
              .catch(() => {
                sendJson(res, 500, { error: 'Lỗi đọc chi tiết task.' });
              });
            return;
          }

          sendJson(res, 404, { error: 'Endpoint không tồn tại.' });
        }
      );
    },
  };
}
