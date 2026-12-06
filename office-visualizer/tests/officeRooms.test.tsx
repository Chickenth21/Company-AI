import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OfficeView2D } from '../src/components/OfficeView2D';
import {
  CAMERA_PRESETS,
  MEETING_CENTER_3D,
  OFFICE_ROOMS,
  ROLE_STATIONS,
  getWalkingWaypoints,
} from '../src/scene/officeLayout';
import type { TaskSnapshot } from '../src/types/office';

function segmentIntersectsAabb2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dz = bz - az;

  const checks: Array<[number, number]> = [
    [-dx, ax - minX],
    [dx, maxX - ax],
    [-dz, az - minZ],
    [dz, maxZ - az],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function segmentIntersectsCircle2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  radius: number
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) {
    return (ax - cx) ** 2 + (az - cz) ** 2 < radius * radius;
  }
  const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / lenSq));
  const px = ax + t * dx;
  const pz = az + t * dz;
  return (px - cx) ** 2 + (pz - cz) ** 2 < radius * radius;
}

describe('5 Phòng Văn Phòng (Gồm Phòng Họp), Không Dây Nối & 2D Lite', () => {
  it('định nghĩa đủ 5 phòng (kèm meeting_room) và ánh xạ đúng 6 vai trò cùng 7 camera preset', () => {
    expect(OFFICE_ROOMS.map((r) => r.id)).toEqual([
      'executive',
      'meeting_room',
      'product_arch',
      'engineering',
      'qa_review',
    ]);

    const roomIds = new Set(OFFICE_ROOMS.map((r) => r.id));
    for (const station of ROLE_STATIONS) {
      expect(roomIds.has(station.roomId)).toBe(true);
    }

    expect(ROLE_STATIONS.map((s) => s.id)).toEqual([
      'ceo',
      'ba',
      'architect',
      'dev',
      'reviewer',
      'tester',
    ]);
    expect(Object.keys(CAMERA_PRESETS)).toEqual([
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
    ]);
  });

  it('BUG-03: toàn bộ 6 vai trò đi tới Phòng Họp và về bàn KHÔNG xuyên bàn CEO hay mặt bàn họp tròn', () => {
    for (const station of ROLE_STATIONS) {
      for (const toMeeting of [true, false]) {
        const points = getWalkingWaypoints(station.id, toMeeting);
        expect(points.length).toBeGreaterThanOrEqual(4);
        for (let i = 0; i < points.length - 1; i += 1) {
          const [ax, , az] = points[i];
          const [bx, , bz] = points[i + 1];
          // Bàn làm việc CEO: x in [-1.075, 1.075], z in [-4.92, -3.96]
          expect(
            segmentIntersectsAabb2D(ax, az, bx, bz, -1.075, 1.075, -4.92, -3.96)
          ).toBe(false);
          // Bàn họp tròn tâm [7.9, -4.9], bán kính bàn 1.02
          expect(
            segmentIntersectsCircle2D(
              ax,
              az,
              bx,
              bz,
              MEETING_CENTER_3D[0],
              MEETING_CENTER_3D[2],
              1.02
            )
          ).toBe(false);
        }
      }
    }
  });

  it('AC-01 & AC-02: OfficeView2D hiển thị đủ 5 phòng, KHÔNG có dây nối <svg> và chuyển vai sang Đang họp', () => {
    const onSelectRole = vi.fn();
    const { container } = render(
      <OfficeView2D
        task={null}
        selectedRole="ceo"
        meetingRoles={['ba', 'architect']}
        speakerRole="ba"
        speakerText="Đề xuất thêm Phòng Họp"
        onSelectRole={onSelectRole}
      />
    );

    expect(screen.getByText('Phòng Giám Đốc')).toBeInTheDocument();
    expect(screen.getByText('Phòng Họp')).toBeInTheDocument();
    expect(screen.getByText('Phòng BA & Kiến Trúc')).toBeInTheDocument();
    expect(screen.getByText('Phòng Phát Triển')).toBeInTheDocument();
    expect(screen.getByText('Phòng Kiểm Định')).toBeInTheDocument();

    // AC-01: Tuyệt đối không còn dây nối SVG trong 2D Lite
    expect(container.querySelectorAll('svg')).toHaveLength(0);
    expect(container.querySelectorAll('line')).toHaveLength(0);

    // AC-02: BA và Architect mang trạng thái Đang họp + nằm gọn trong lưới Phòng Họp
    expect(screen.getAllByText('Đang họp')).toHaveLength(2);
    expect(screen.getByTestId('meeting-room-grid-2d')).toBeInTheDocument();
    expect(screen.getByText('Đề xuất thêm Phòng Họp')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Triển khai & 02b-dev-handoff\.md/i })
    );
    expect(onSelectRole).toHaveBeenCalledWith('dev');
  });

  it('BUG-05 & BUG-09: OfficeView2D xếp đủ 6 thẻ họp gọn trong meeting-room-grid-2d và tôn trọng overrideMeetingRoles', () => {
    const { container, rerender } = render(
      <OfficeView2D
        task={null}
        selectedRole="ceo"
        meetingRoles={['ceo', 'ba', 'architect', 'dev', 'reviewer', 'tester']}
        speakerRole={null}
        speakerText={null}
        onSelectRole={vi.fn()}
      />
    );

    const grid = screen.getByTestId('meeting-room-grid-2d');
    expect(grid.querySelectorAll('.station-card-2d.in-meeting')).toHaveLength(6);
    expect(
      container.querySelector('.room-zone-2d[data-room="meeting_room"]')
    ).toContainElement(grid);

    // Khi task đang DEBATE nhưng overrideMeetingRoles=true & meetingRoles=[] (pha returning), thẻ phải rời phòng họp
    const debateTask = {
      slug: '2026-12-06-debate',
      title: 'Debate',
      flow: 'Full Flow',
      stage: 'DEBATE',
      gate1Approved: false,
      gate2Approved: false,
      loopCount: 0,
      maxLoops: 3,
      activeRole: 'ba',
      isReworkActive: false,
      loopLogs: [],
      debateMessages: [],
      debateParticipants: ['ba', 'architect'],
      debateResolved: false,
      activities: [],
      parseWarnings: [],
      updatedAt: '2026-12-06T12:00:00.000Z',
      contentHash: 'h',
    } as unknown as TaskSnapshot;
    rerender(
      <OfficeView2D
        task={debateTask}
        selectedRole="ceo"
        meetingRoles={[]}
        overrideMeetingRoles={true}
        speakerRole={null}
        speakerText={null}
        onSelectRole={vi.fn()}
      />
    );
    expect(screen.queryByTestId('meeting-room-grid-2d')).not.toBeInTheDocument();
  });
});
