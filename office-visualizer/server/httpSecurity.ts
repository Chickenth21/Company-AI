import type { IncomingMessage, ServerResponse } from 'node:http';

export const MAX_JSON_BODY_BYTES = 16 * 1024;
export const ALLOWED_ORIGIN_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  if (res.writableEnded || res.destroyed) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export function safeDecodeURIComponent(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

function isLocalUrl(rawUrl: string, allowHttpOnly: boolean, requireRootPath: boolean): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.username !== '' || parsed.password !== '') return false;
    if (allowHttpOnly && parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (requireRootPath && (parsed.pathname !== '/' || parsed.search !== '' || parsed.hash !== '')) return false;
    return ALLOWED_ORIGIN_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isAllowedLocalOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  return !origin || isLocalUrl(origin, true, false);
}

export function isAllowedLocalHost(req: IncomingMessage): boolean {
  if (typeof req.headers.host !== 'string') return false;
  const host = req.headers.host.trim();
  return Boolean(host) && !/[@/?#\\\s]/.test(host) && isLocalUrl(`http://${host}`, false, true);
}

export function hasJsonContentType(req: IncomingMessage): boolean {
  const ct = req.headers['content-type'];
  return Boolean(ct && ct.toLowerCase().includes('application/json'));
}

export async function readJsonBody(
  req: IncomingMessage
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  return new Promise((resolve) => {
    let totalBytes = 0;
    const chunks: Buffer[] = [];
    let settled = false;
    const finish = (r: { ok: true; data: Record<string, unknown> } | { ok: false; status: number; error: string }) => {
      if (!settled) { settled = true; resolve(r); }
    };

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        chunks.length = 0;
        req.resume();
        finish({ ok: false, status: 413, error: 'Dữ liệu gửi lên vượt quá giới hạn 16KB.' });
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return finish({ ok: true, data: {} });
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return finish({ ok: false, status: 400, error: 'Payload JSON không hợp lệ.' });
        }
        finish({ ok: true, data: parsed as Record<string, unknown> });
      } catch {
        finish({ ok: false, status: 400, error: 'Không thể phân tích cú pháp JSON.' });
      }
    });

    req.on('error', () => finish({ ok: false, status: 400, error: 'Lỗi đọc dữ liệu yêu cầu.' }));
  });
}
