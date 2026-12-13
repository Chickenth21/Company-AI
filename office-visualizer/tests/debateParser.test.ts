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

  it('AC-06: giữ sub-bullet thụt lề đa dòng, chuẩn hóa indent, bắt **[ĐÃ CHỐT]** & dòng độc lập [ĐÃ CHỐT] không tạo card rỗng', () => {
    const raw = `## Lượt 1
- **[BA]** \`Đề xuất\`: Khởi tạo \`01-brd.md\` cho 4 nhóm lỗi:
    - Issue #1: lỗi tạo tài sản
    - **Architect:** nhắc kiểm tra thêm \`kpi.test.js\`

    - Điểm bổ sung sau dòng trống
- **[Architect]** \`Phản biện\`: Thống nhất xử lý \`buildingcare.api\` và \`buildingcareweb\`.

## Lượt 2
- **[Architect]** \`Chốt\`: Đồng thuận phương án xử lý:
  - Không đổi DB schema. **[ĐÃ CHỐT]**
### **[ĐÃ CHỐT]**
`;
    const parsed = parseDebateMarkdown(raw);
    expect(parsed.messages).toHaveLength(3);
    expect(parsed.participants).toEqual(['ba', 'architect']);
    expect(parsed.resolved).toBe(true);
    expect(parsed.messages[0].content).toContain('- Issue #1: lỗi tạo tài sản');
    expect(parsed.messages[0].content).toContain(
      '- **Architect:** nhắc kiểm tra thêm `kpi.test.js`'
    );
    expect(parsed.messages[0].content).toContain('- Điểm bổ sung sau dòng trống');
    // Chuẩn hóa indent để react-markdown không hiểu nhầm thành code block 4 spaces
    expect(parsed.messages[0].content).not.toMatch(/^ {4}- Issue #1/m);
    expect(parsed.messages[2].isConsensus).toBe(true);
    expect(parsed.messages[2].content).toContain('- Không đổi DB schema.');
    expect(parsed.messages[2].content).not.toContain('[ĐÃ CHỐT]');

    // Dòng **[ĐÃ CHỐT]** độc lập đứng cuối lượt 2 không tạo card rác
    const standalone = parseDebateMarkdown(
      '## Lượt 1\n- **[BA]** `Đề xuất`: Phương án A.\n- **[Architect]** `Chốt`: Thống nhất triển khai.\n**[ĐÃ CHỐT]**\n'
    );
    expect(standalone.messages).toHaveLength(2);
    expect(standalone.resolved).toBe(true);
    expect(standalone.messages[1].isConsensus).toBe(true);
  });

  it('BDC bugfix: nhận diện dòng kết luận `- **[ĐÃ CHỐT]** <tóm tắt>`, blockquote `> **[ĐÃ CHỐT]**: ...` và heading `## Kết luận [ĐÃ CHỐT]`', () => {
    const bdcLike = `## Lượt 2
- **[BA]** \`Chốt\`: Thống nhất toàn bộ 4 nhóm lỗi UAT.
- **[ĐÃ CHỐT]** Chuyển pha \`ARCHITECT\` để xuất \`02-tech-spec.md\`.
`;
    const parsedBdc = parseDebateMarkdown(bdcLike);
    expect(parsedBdc.messages).toHaveLength(1);
    expect(parsedBdc.resolved).toBe(true);
    expect(parsedBdc.messages[0].isConsensus).toBe(true);

    const quoteAndHeading = `## Lượt 2
- **[BA]** \`Đề xuất\`: Giữ nguyên API.
- **[Architect]** \`Chốt\`: Đồng ý triển khai.
> **[ĐÃ CHỐT]**: Thống nhất triển khai.
## Kết luận [ĐÃ CHỐT]
`;
    const parsedQuote = parseDebateMarkdown(quoteAndHeading);
    expect(parsedQuote.messages).toHaveLength(2);
    expect(parsedQuote.resolved).toBe(true);
    expect(parsedQuote.messages[1].isConsensus).toBe(true);

    // Chặn chốt giả khi [ĐÃ CHỐT] nằm giữa câu trong sub-bullet
    const midSubBullet = `## Lượt 1
- **[BA]** \`Đề xuất\`: Kế hoạch:
  - Lưu ý cần gắn nhãn [ĐÃ CHỐT] ở cuối.
`;
    const parsedMid = parseDebateMarkdown(midSubBullet);
    expect(parsedMid.resolved).toBe(false);
    expect(parsedMid.messages[0].isConsensus).toBe(false);
  });

  it('AUD-03 & EC-02: giữ nguyên speakerLabel Architect A/B, Dev 1..3, Reviewer ①②③ và không cắt nhầm dấu : trong URL/Windows path', () => {
    const raw = `## Lượt 1
- **[Architect A]** \`Phương án A\`: Thiết kế tách module staffRoster.
- **[architect b]** \`Phương án B\`: Đề xuất chia 3 lát cắt song song.
- **[Dev 1]** \`Triển khai\`: Hoàn thiện slice server.
- **dev 2:** \`Triển khai\`: Hoàn thiện slice 3D.
- **[Developer 3]** \`Triển khai\`: Hoàn thiện slice UI.
- **[Reviewer ①]** \`Spec & AC\`: Đạt AC-01 và AC-02.
- **[Góc 2]** \`Bảo mật\`: Không đụng Vùng Cấm.
- **reviewer 3:** \`Hiệu năng\`: Shared pool ổn định.
- **[BA]:** Xem https://a.b/docs và D:\\CongTyAI\\src\\app.ts nhé.
- **[BA]** \`Chốt\`: Thống nhất phương án A. [ĐÃ CHỐT]
`;
    const parsed = parseDebateMarkdown(raw);
    expect(parsed.messages).toHaveLength(10);
    expect(parsed.resolved).toBe(true);
    expect(parsed.participants).toEqual(['architect', 'dev', 'reviewer', 'ba']);

    expect(parsed.messages[0]).toMatchObject({
      role: 'architect',
      speakerLabel: 'Architect A',
    });
    expect(parsed.messages[1]).toMatchObject({
      role: 'architect',
      speakerLabel: 'Architect B',
    });
    expect(parsed.messages[2]).toMatchObject({
      role: 'dev',
      speakerLabel: 'Dev 1',
    });
    expect(parsed.messages[3]).toMatchObject({
      role: 'dev',
      speakerLabel: 'Dev 2',
    });
    expect(parsed.messages[4]).toMatchObject({
      role: 'dev',
      speakerLabel: 'Dev 3',
    });
    expect(parsed.messages[5]).toMatchObject({
      role: 'reviewer',
      speakerLabel: 'Reviewer ①',
    });
    expect(parsed.messages[6]).toMatchObject({
      role: 'reviewer',
      speakerLabel: 'Reviewer ②',
    });
    expect(parsed.messages[7]).toMatchObject({
      role: 'reviewer',
      speakerLabel: 'Reviewer ③',
    });

    // Không cắt nhầm ':' trong URL hoặc đường dẫn Windows khi nhãn kết thúc bằng ':'
    expect(parsed.messages[8]).toMatchObject({
      role: 'ba',
      kind: 'Trao đổi',
    });
    expect(parsed.messages[8].content).toContain('https://a.b/docs');
    expect(parsed.messages[8].content).toContain('D:\\CongTyAI\\src\\app.ts');

    // Nhãn gốc không có hậu tố phụ -> không gán speakerLabel giả
    expect((parsed.messages[9] as { speakerLabel?: string }).speakerLabel).toBeUndefined();
  });
});
