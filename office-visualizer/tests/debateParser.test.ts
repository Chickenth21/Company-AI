// @vitest-environment node
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseDebateMarkdown } from '../server/debateParser';
import { loadTaskBySlug } from '../server/tasksService';
import { getWalkingWaypoints } from '../src/scene/officeLayout';

const tempDirs: string[] = [];

async function makeTempTasksRoot(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-office-debate-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true }))
  );
});

describe('debateParser, anti-self-debate & walking waypoints', () => {
  it('parseDebateMarkdown đọc chính xác lượt chat, vai trò và dấu [ĐÃ CHỐT]', () => {
    const raw = `# Nhật ký
## Lượt 1
- **[BA]** \`Đề xuất\`: Thêm Phòng Họp và Chat theo vai trò.
- **[Architect]** \`Phản biện\`: Dùng Waypoint Graph qua hành lang.
## Lượt 2
- **[Architect]** \`Chốt\` [ĐÃ CHỐT]: Thống nhất nhịp 2.8s/lượt.
`;
    const parsed = parseDebateMarkdown(raw);
    expect(parsed.messages).toHaveLength(3);
    expect(parsed.messages[0]).toMatchObject({
      round: 1,
      role: 'ba',
      kind: 'Đề xuất',
      isConsensus: false,
    });
    expect(parsed.messages[2]).toMatchObject({
      round: 2,
      role: 'architect',
      kind: 'Chốt',
      isConsensus: true,
    });
    expect(parsed.participants).toEqual(['ba', 'architect']);
    expect(parsed.resolved).toBe(true);
  });

  it('AC-06: tasksService cảnh báo nếu task Full Flow vào DEV mà thiếu >= 2 vai trò hoặc chưa [ĐÃ CHỐT]', async () => {
    const root = await makeTempTasksRoot();
    const taskDir = path.join(root, '2026-12-06-no-debate');
    await fs.mkdir(taskDir);
    await fs.writeFile(
      path.join(taskDir, 'status.md'),
      '- **Task:** `Test`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `DEV`\n- **Vòng kiểm định:** `0/3`'
    );
    await fs.writeFile(
      path.join(taskDir, '01b-debate-log.md'),
      '- **[BA]** `Đề xuất`: Tự biên tự diễn một mình.'
    );

    const snapshot = await loadTaskBySlug(root, '2026-12-06-no-debate');
    expect(snapshot).not.toBeNull();
    expect(
      snapshot!.parseWarnings.some((w) => w.includes('01b-debate-log.md'))
    ).toBe(true);
  });

  it('getWalkingWaypoints đi dọc hành lang z = -1.25 và đảo chiều chính xác khi về bàn', () => {
    const toMeeting = getWalkingWaypoints('ba', true);
    const toHome = getWalkingWaypoints('ba', false);
    expect(toMeeting.some((pt) => pt[2] === -1.25)).toBe(true);
    expect(toHome).toEqual([...toMeeting].reverse());
  });

  it('hỗ trợ định dạng không ngoặc vuông (**BA**, **Architect**) và `[ĐÃ CHỐT]` bọc backtick', () => {
    const raw = `# 01b — Nhật Ký Phản Biện Nội Bộ (\`BA ⇄ Architect\`)

## Lượt 1
- **BA** \`Đề xuất\`: Chia rà soát thành 4 nhóm theo kiến trúc.
- **Architect** \`Phản biện\`: Đồng ý chia 4 nhóm độc lập.

## Lượt 2
- **BA** \`Chốt\`: Thống nhất gắn mức độ Blocker / Major / Minor.
- **Architect** \`Xác nhận\`: \`[ĐÃ CHỐT]\` Chuyển giao cho 4 luồng kiểm toán.
`;
    const parsed = parseDebateMarkdown(raw);
    expect(parsed.messages).toHaveLength(4);
    expect(parsed.participants).toEqual(['ba', 'architect']);
    expect(parsed.resolved).toBe(true);
    expect(parsed.messages[3]).toMatchObject({
      round: 2,
      role: 'architect',
      kind: 'Xác nhận',
      isConsensus: true,
      content: 'Chuyển giao cho 4 luồng kiểm toán.',
    });
  });

  it('BUG-12: nhận diện `**BA:**`, `[ĐÃ CHỐT]` đặt trước kind, và KHÔNG kích hoạt chốt giả khi nhắc `[ĐÃ CHỐT]` giữa câu', () => {
    const raw = `## Lượt 1
- **BA:** \`Đề xuất\`: Cần kiểm tra thẻ [ĐÃ CHỐT] ở cuối lượt, không phải giữa câu.
- **Architect:** [ĐÃ CHỐT] \`Đồng thuận\`: Thống nhất phương án an toàn.
`;
    const parsed = parseDebateMarkdown(raw);
    expect(parsed.messages).toHaveLength(2);
    expect(parsed.messages[0]).toMatchObject({
      role: 'ba',
      kind: 'Đề xuất',
      isConsensus: false,
    });
    expect(parsed.messages[1]).toMatchObject({
      role: 'architect',
      kind: 'Đồng thuận',
      isConsensus: true,
      content: 'Thống nhất phương án an toàn.',
    });
    expect(parsed.resolved).toBe(true);

    const mentionOnly = parseDebateMarkdown(
      '## Lượt 1\n- **[BA]** `Thắc mắc`: Khi nào mới gắn nhãn [ĐÃ CHỐT] vậy Architect?\n'
    );
    expect(mentionOnly.messages[0]?.isConsensus).toBe(false);
    expect(mentionOnly.resolved).toBe(false);
  });
});
