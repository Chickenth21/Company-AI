// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  DEMO_SCENARIOS,
  buildDemoTaskSnapshot,
} from '../src/demo/demoScenarios';

describe('demoScenarios', () => {
  it('kịch bản pass-flow đi đủ từ BA qua Phòng Họp DEBATE, Architect, Gate 2, Reviewer, Tester tới DONE ở vòng 1/3', () => {
    const steps = DEMO_SCENARIOS['pass-flow'].steps;
    expect(steps[0].stage).toBe('BA');
    expect(steps[1].stage).toBe('DEBATE');
    expect(steps[3].stage).toBe('WAIT_GATE_2');
    const last = buildDemoTaskSnapshot('pass-flow', steps.length - 1);
    expect(last.stage).toBe('DONE');
    expect(last.loopCount).toBe(1);
    expect(last.documents.test_report.exists).toBe(true);
    expect(last.debateMessages.length).toBeGreaterThanOrEqual(3);
  });

  it('kịch bản escalated-loop3 mô phỏng lặp lỗi và ngắt mạch ở vòng 3/3 kèm 05-escalation-report.md', () => {
    const steps = DEMO_SCENARIOS['escalated-loop3'].steps;
    const reworkSteps = steps.filter((s) => s.isReworkActive);
    expect(reworkSteps.length).toBeGreaterThanOrEqual(2);

    const last = buildDemoTaskSnapshot('escalated-loop3', steps.length - 1);
    expect(last.stage).toBe('ESCALATED');
    expect(last.loopCount).toBe(3);
    expect(last.activeRole).toBe('ceo');
    expect(last.documents.escalation_report.exists).toBe(true);
    expect(last.documents.escalation_report.content).toContain('ESCALATED');
  });
});
