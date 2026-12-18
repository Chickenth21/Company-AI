// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildActivityEvents,
  parseStatusMarkdown,
} from '../server/statusParser';
import type {
  CoreDocumentKey,
  DocumentKey,
  TaskDocument,
} from '../src/types/office';

describe('parseStatusMarkdown', () => {
  it('phân tích chính xác status.md chuẩn ở WAIT_GATE_2', () => {
    const raw = `# Trạng Thái Task
- **Task:** \`3D Office Visualizer\`
- **Slug:** \`2026-12-06-3d-office\`
- **Luồng:** \`Full Flow\`
- **Trạng thái hiện tại:** \`WAIT_GATE_2\` <!-- comment -->
- **Gate 1 (BRD):** \`Đã duyệt\`
- **Gate 2 (Tech Spec):** \`Chưa duyệt\`
- **Vòng kiểm định:** \`0/3\`

| Vòng | Kết quả Code Reviewer | Kết quả Tester | Ghi chú |
| :---: | :---: | :---: | :--- |
| 1/3 | - | - | - |
`;
    const parsed = parseStatusMarkdown(raw, 'fallback');
    expect(parsed.title).toBe('3D Office Visualizer');
    expect(parsed.stage).toBe('WAIT_GATE_2');
    expect(parsed.gate1Approved).toBe(true);
    expect(parsed.gate2Approved).toBe(false);
    expect(parsed.loopCount).toBe(0);
    expect(parsed.activeRole).toBe('ceo');
    expect(parsed.handoffFrom).toBe('architect');
    expect(parsed.handoffTo).toBe('ceo');
    expect(parsed.handoffType).toBe('gate');
    expect(parsed.loopLogs).toHaveLength(3);
    expect(parsed.parseWarnings).toHaveLength(0);
  });

  it('suy diễn đúng luồng rework từ Tester khi DEV ở vòng 2/3 có FAIL', () => {
    const raw = `
- **Task:** \`Thanh toán\`
- **Trạng thái hiện tại:** \`DEV\`
- **Gate 1 (BRD):** \`Đã duyệt\`
- **Gate 2 (Tech Spec):** \`Đã duyệt\`
- **Vòng kiểm định:** \`2/3\`

| Vòng | Kết quả Code Reviewer | Kết quả Tester | Ghi chú |
| :---: | :---: | :---: | :--- |
| 1/3 | FAIL | - | Thiếu validate |
| 2/3 | PASS | FAIL (1 Blocker) | Trả về Dev |
`;
    const parsed = parseStatusMarkdown(raw, 'payment');
    expect(parsed.isReworkActive).toBe(true);
    expect(parsed.handoffFrom).toBe('tester');
    expect(parsed.handoffTo).toBe('dev');
    expect(parsed.handoffType).toBe('rework');
  });

  it('xử lý an toàn file thiếu trường và clamp số vòng vượt quá 3', () => {
    const raw = `
- **Trạng thái hiện tại:** \`INVALID_STAGE\`
- **Vòng kiểm định:** \`9/3\`
`;
    const parsed = parseStatusMarkdown(raw, 'broken-task');
    expect(parsed.title).toBe('broken-task');
    expect(parsed.stage).toBe('IDLE');
    expect(parsed.loopCount).toBe(3);
    expect(parsed.parseWarnings.length).toBeGreaterThanOrEqual(3);
  });

  it('nhận diện trạng thái ESCALATED vòng 3/3', () => {
    const raw = `
- **Task:** \`Task khó\`
- **Trạng thái hiện tại:** \`ESCALATED\`
- **Vòng kiểm định:** \`3/3\`

| Vòng | Kết quả Code Reviewer | Kết quả Tester | Ghi chú |
| :---: | :---: | :---: | :--- |
| 3/3 | PASS | FAIL | Hết vòng 3 |
`;
    const parsed = parseStatusMarkdown(raw, 'hard-task');
    expect(parsed.stage).toBe('ESCALATED');
    expect(parsed.activeRole).toBe('ceo');
    expect(parsed.handoffFrom).toBe('tester');
    expect(parsed.handoffType).toBe('escalated');
  });

  it('nhận diện tên task từ heading `# Task Status: ...` mà không báo thiếu trường Task', () => {
    const raw = `# Task Status: 2026-12-06-full-codebase-audit

- **Loại tác vụ:** \`Review / Audit\`
- **Trạng thái hiện tại:** \`DONE\`
- **Vòng kiểm định:** \`1/3\`
`;
    const parsed = parseStatusMarkdown(raw, '2026-12-06-full-codebase-audit');
    expect(parsed.title).toBe('2026-12-06-full-codebase-audit');
    expect(parsed.stage).toBe('DONE');
    expect(parsed.loopCount).toBe(1);
    expect(parsed.parseWarnings).toHaveLength(0);
  });

  it('BUG-11 & BUG-17: khớp `**Label**:`, tách token `DEV (vòng 1/3)`, Fast Track & timestamp từng tài liệu trong buildActivityEvents', () => {
    const raw = `
- **Task**: \`Sửa lỗi nhanh\`
- **Luồng**: \`Fast Track\`
- **Trạng thái hiện tại**: \`DEV (vòng 1/3)\`
- **Gate 1 (BRD)**: \`Đã duyệt (Tự chốt BA ↔ Architect)\`
- **Gate 2 (Tech Spec)**: \`Đã duyệt (Auto-Run)\`
- **Vòng kiểm định**: \`1/3\`
`;
    const parsed = parseStatusMarkdown(raw, 'fast-fix');
    expect(parsed.title).toBe('Sửa lỗi nhanh');
    expect(parsed.flow).toBe('Fast Track');
    expect(parsed.stage).toBe('DEV');
    expect(parsed.loopCount).toBe(1);
    expect(parsed.handoffFrom).toBe('ceo');
    expect(parsed.handoffTo).toBe('dev');

    const mkDoc = (
      key: DocumentKey,
      fileName: string,
      exists: boolean,
      updatedAt: string | null
    ): TaskDocument => ({
      key,
      fileName,
      exists,
      content: '',
      updatedAt,
    });
    const docs: Record<CoreDocumentKey, TaskDocument> = {
      status: mkDoc('status', 'status.md', true, '2026-12-06T12:05:00.000Z'),
      brd: mkDoc('brd', '01-brd.md', true, '2026-12-06T12:01:00.000Z'),
      debate_log: mkDoc('debate_log', '01b-debate-log.md', false, null),
      tech_spec: mkDoc('tech_spec', '02-tech-spec.md', true, '2026-12-06T12:02:00.000Z'),
      dev_handoff: mkDoc('dev_handoff', '02b-dev-handoff.md', false, null),
      review_report: mkDoc('review_report', '03-review-report.md', false, null),
      test_report: mkDoc('test_report', '04-test-report.md', false, null),
      escalation_report: mkDoc('escalation_report', '05-escalation-report.md', false, null),
    };

    const events = buildActivityEvents(parsed, docs, '2026-12-06T12:00:00.000Z');
    const gate1Evt = events.find((e) => e.id === 'gate-1-approved');
    const gate2Evt = events.find((e) => e.id === 'gate-2-approved');
    expect(gate1Evt?.timestamp).toBe('2026-12-06T12:01:00.000Z');
    expect(gate1Evt?.summary).toContain('tự chốt đồng thuận');
    expect(gate2Evt?.timestamp).toBe('2026-12-06T12:02:00.000Z');
    expect(gate2Evt?.summary).toContain('Auto-Run');
  });

  it('BUG-11: luồng Review / Audit DONE báo Reviewer hoàn tất thay vì Tester', () => {
    const raw = `
- **Task:** \`Audit Core\`
- **Loại tác vụ:** \`Review / Audit\`
- **Trạng thái hiện tại:** \`DONE\`
- **Vòng kiểm định:** \`1/3\`
`;
    const parsed = parseStatusMarkdown(raw, 'audit-core');
    expect(parsed.isAudit).toBe(true);
    expect(parsed.handoffFrom).toBe('reviewer');
    expect(parsed.handoffTo).toBe('ceo');
  });

  it('AUD-01: Fast Track ở TEST nối dev -> tester và DONE nối tester -> ceo không còn chuỗi Dev đã tự kiểm tra', () => {
    const mkDoc = (
      key: DocumentKey,
      fileName: string,
      exists: boolean,
      updatedAt: string | null
    ): TaskDocument => ({
      key,
      fileName,
      exists,
      content: '',
      updatedAt,
    });
    const docs: Record<CoreDocumentKey, TaskDocument> = {
      status: mkDoc('status', 'status.md', true, '2026-12-14T10:05:00.000Z'),
      brd: mkDoc('brd', '01-brd.md', false, null),
      debate_log: mkDoc('debate_log', '01b-debate-log.md', false, null),
      tech_spec: mkDoc('tech_spec', '02-tech-spec.md', false, null),
      dev_handoff: mkDoc('dev_handoff', '02b-dev-handoff.md', true, '2026-12-14T10:02:00.000Z'),
      review_report: mkDoc('review_report', '03-review-report.md', false, null),
      test_report: mkDoc('test_report', '04-test-report.md', true, '2026-12-14T10:04:00.000Z'),
      escalation_report: mkDoc('escalation_report', '05-escalation-report.md', false, null),
    };

    const fastTestRaw = `
- **Task:** \`Sửa nút bấm\`
- **Luồng:** \`Fast Track\`
- **Trạng thái hiện tại:** \`TEST\`
- **Vòng kiểm định:** \`1/3\`
`;
    const parsedTest = parseStatusMarkdown(fastTestRaw, 'fast-test');
    expect(parsedTest.flow).toBe('Fast Track');
    expect(parsedTest.stage).toBe('TEST');
    expect(parsedTest.activeRole).toBe('tester');
    expect(parsedTest.handoffFrom).toBe('dev');
    expect(parsedTest.handoffTo).toBe('tester');
    expect(parsedTest.handoffType).toBe('forward');

    const fastDoneRaw = `
- **Task:** \`Sửa nút bấm\`
- **Luồng:** \`Fast Track\`
- **Trạng thái hiện tại:** \`DONE\`
- **Vòng kiểm định:** \`1/3\`
`;
    const parsedDone = parseStatusMarkdown(fastDoneRaw, 'fast-done');
    expect(parsedDone.flow).toBe('Fast Track');
    expect(parsedDone.stage).toBe('DONE');
    expect(parsedDone.activeRole).toBe('ceo');
    expect(parsedDone.handoffFrom).toBe('tester');
    expect(parsedDone.handoffTo).toBe('ceo');
    expect(parsedDone.handoffType).toBe('forward');

    const events = buildActivityEvents(parsedDone, docs, '2026-12-14T10:05:00.000Z');
    const doneEvt = events.find((e) => e.id === 'stage-DONE');
    expect(doneEvt).toBeDefined();
    expect(doneEvt?.summary).not.toContain('Dev đã tự kiểm tra');
    expect(doneEvt?.summary).toContain('Tester');

    // Regression: Full Flow vẫn giữ reviewer -> tester ở TEST và tester -> ceo ở DONE
    const fullTest = parseStatusMarkdown(
      '- **Task:** `Full`\n- **Luồng:** `Full Flow`\n- **Trạng thái hiện tại:** `TEST`\n- **Vòng kiểm định:** `1/3`\n',
      'full-test'
    );
    expect(fullTest.handoffFrom).toBe('reviewer');
    expect(fullTest.handoffTo).toBe('tester');
  });
});
