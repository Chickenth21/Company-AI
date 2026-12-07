// @vitest-environment node
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_MARKDOWN_READ_BYTES,
  clearTasksServiceCache,
  isValidTaskSlug,
  loadAllTasks,
  loadTaskBySlug,
  resolveSafeTaskDir,
} from '../server/tasksService';

const tempDirs: string[] = [];

async function makeTempTasksRoot(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-office-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  clearTasksServiceCache();
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

describe('tasksService (read-only & path safety)', () => {
  it('chặn _template và mọi slug path traversal', async () => {
    const root = await makeTempTasksRoot();
    expect(isValidTaskSlug('_template')).toBe(false);
    expect(isValidTaskSlug('../secret')).toBe(false);
    expect(isValidTaskSlug('a/b')).toBe(false);
    expect(resolveSafeTaskDir(root, '_template')).toBeNull();
    expect(resolveSafeTaskDir(root, '..\\windows')).toBeNull();
    expect(await loadTaskBySlug(root, '_template')).toBeNull();
  });

  it('trả về danh sách rỗng an toàn khi thư mục tasks chưa tồn tại hoặc chỉ có _template', async () => {
    const missingRoot = path.join(os.tmpdir(), 'khong-ton-tai-xyz-123');
    const missingPayload = await loadAllTasks(missingRoot);
    expect(missingPayload.tasks).toEqual([]);

    const root = await makeTempTasksRoot();
    await fs.mkdir(path.join(root, '_template'));
    await fs.writeFile(
      path.join(root, '_template', 'status.md'),
      '- **Task:** `Template`'
    );
    const onlyTemplatePayload = await loadAllTasks(root);
    expect(onlyTemplatePayload.tasks).toEqual([]);
  });

  it('đọc nhiều task, bỏ qua _template và sắp xếp task mới nhất lên đầu', async () => {
    const root = await makeTempTasksRoot();
    await fs.mkdir(path.join(root, '_template'));
    await fs.mkdir(path.join(root, '2026-12-01-old-task'));
    await fs.mkdir(path.join(root, '2026-12-06-new-task'));

    await fs.writeFile(
      path.join(root, '2026-12-01-old-task', 'status.md'),
      '- **Task:** `Task Cũ`\n- **Trạng thái hiện tại:** `DONE`\n- **Vòng kiểm định:** `1/3`'
    );
    const oldTime = new Date('2026-12-01T10:00:00.000Z');
    await fs.utimes(
      path.join(root, '2026-12-01-old-task', 'status.md'),
      oldTime,
      oldTime
    );

    await fs.writeFile(
      path.join(root, '2026-12-06-new-task', 'status.md'),
      '- **Task:** `Task Mới`\n- **Trạng thái hiện tại:** `REVIEW`\n- **Vòng kiểm định:** `2/3`'
    );
    await fs.writeFile(
      path.join(root, '2026-12-06-new-task', '01-brd.md'),
      '# BRD Mới'
    );

    const payload = await loadAllTasks(root);
    expect(payload.tasks).toHaveLength(2);
    expect(payload.tasks[0].slug).toBe('2026-12-06-new-task');
    expect(payload.tasks[0].documents.brd.exists).toBe(true);
    expect(payload.tasks[0].documents.tech_spec.exists).toBe(false);
    expect(payload.tasks[1].slug).toBe('2026-12-01-old-task');
  });

  it('PERF-01, PERF-05 & IMP-05: cap 256KB an toàn UTF-8, hit/invalidate cache theo stat và chỉ cảnh báo anti-self-debate từ WAIT_GATE_2 trở đi (không báo sai ở ARCHITECT)', async () => {
    const root = await makeTempTasksRoot();
    const slug = '2026-12-06-large-and-cached';
    const taskDir = path.join(root, slug);
    await fs.mkdir(taskDir, { recursive: true });
    await fs.writeFile(
      path.join(taskDir, 'status.md'),
      '- **Task:** `Cache & Cap`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `ARCHITECT`\n- **Vòng kiểm định:** `0/3`\n'
    );
    await fs.writeFile(
      path.join(taskDir, '01b-debate-log.md'),
      '## Lượt 1\n- **[BA]** `Đề xuất`: Chỉ 1 vai nói.\n'
    );
    // Tạo file > 256KB có ký tự đa byte (tiếng Việt) ngay ranh giới 256KB
    const repeated = 'Á'.repeat(MAX_MARKDOWN_READ_BYTES);
    await fs.writeFile(path.join(taskDir, '01-brd.md'), repeated, 'utf8');

    const first = await loadTaskBySlug(root, slug);
    expect(first).not.toBeNull();
    expect(first!.documents.brd.content).toContain('[...Nội dung vượt 256KB');
    expect(first!.documents.brd.content).not.toContain('\uFFFD');
    // Ở pha ARCHITECT đang thiết kế Tech Spec: không báo động giả "trước khi triển khai"
    expect(
      first!.parseWarnings.some((w) => w.includes('01b-debate-log.md'))
    ).toBe(false);

    // Lần 2 chưa đổi file -> trả cache cùng contentHash
    const second = await loadTaskBySlug(root, slug);
    expect(second?.contentHash).toBe(first?.contentHash);

    // Chuyển sang WAIT_GATE_2 khi vẫn thiếu đồng thuận -> phải cảnh báo
    const waitGateTime = new Date(Date.now() + 1000);
    await fs.writeFile(
      path.join(taskDir, 'status.md'),
      '- **Task:** `Cache & Cap`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `WAIT_GATE_2`\n- **Vòng kiểm định:** `0/3`\n'
    );
    await fs.utimes(path.join(taskDir, 'status.md'), waitGateTime, waitGateTime);
    const waitGateSnap = await loadTaskBySlug(root, slug);
    expect(waitGateSnap?.stage).toBe('WAIT_GATE_2');
    expect(
      waitGateSnap!.parseWarnings.some((w) => w.includes('01b-debate-log.md'))
    ).toBe(true);

    // Chỉnh status.md sang DONE -> cache vô hiệu hóa, phản ánh stage mới & vẫn giữ cảnh báo thiếu consensus
    const nextTime = new Date(Date.now() + 2000);
    await fs.writeFile(
      path.join(taskDir, 'status.md'),
      '- **Task:** `Cache & Cap`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `DONE`\n- **Vòng kiểm định:** `1/3`\n'
    );
    await fs.utimes(path.join(taskDir, 'status.md'), nextTime, nextTime);
    const third = await loadTaskBySlug(root, slug);
    expect(third?.stage).toBe('DONE');
    expect(third?.contentHash).not.toBe(first?.contentHash);
    expect(
      third!.parseWarnings.some((w) => w.includes('01b-debate-log.md'))
    ).toBe(true);
  });
});
