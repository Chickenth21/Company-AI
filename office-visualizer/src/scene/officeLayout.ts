import type {
  AgentRoleId,
  AgentVisualState,
  CameraPresetId,
  DepartmentRoomId,
  DocumentKey,
  TaskSnapshot,
  WorkflowStage,
} from '../types/office';

export interface OfficeRoomMeta {
  id: DepartmentRoomId;
  name: string;
  subtitle: string;
  accentHex: string;
  floorHex: string;
  center3D: [number, number];
  size3D: [number, number];
  badge3D: [number, number, number];
  bounds2D: { left: number; top: number; width: number; height: number };
  roles: AgentRoleId[];
}

export const OFFICE_ROOMS: ReadonlyArray<OfficeRoomMeta> = [
  {
    id: 'executive',
    name: 'Phòng Giám Đốc',
    subtitle: 'Điều hành & Duyệt Gate',
    accentHex: '#0f766e',
    floorHex: '#eadcc9',
    center3D: [0, -4.8],
    size3D: [10.0, 5.4],
    badge3D: [0, 0.12, -2.25],
    bounds2D: { left: 26, top: 3, width: 43, height: 27 },
    roles: ['ceo'],
  },
  {
    id: 'meeting_room',
    name: 'Phòng Họp',
    subtitle: 'Thảo luận & Phản biện',
    accentHex: '#7c3aed',
    floorHex: '#f3efff',
    center3D: [7.9, -4.8],
    size3D: [5.2, 5.4],
    badge3D: [7.9, 0.12, -2.25],
    bounds2D: { left: 71, top: 3, width: 26, height: 27 },
    roles: [],
  },
  {
    id: 'product_arch',
    name: 'Phòng BA & Kiến Trúc',
    subtitle: 'Phân tích & Thiết kế',
    accentHex: '#4f46e5',
    floorHex: '#edf4fc',
    center3D: [-7.05, 3.5],
    size3D: [7.1, 7.8],
    badge3D: [-7.05, 0.12, 7.15],
    bounds2D: { left: 3, top: 34, width: 30, height: 63 },
    roles: ['ba', 'architect'],
  },
  {
    id: 'engineering',
    name: 'Phòng Phát Triển',
    subtitle: 'Lập trình & Tích hợp',
    accentHex: '#0284c7',
    floorHex: '#e9eff7',
    center3D: [0, 3.5],
    size3D: [6.6, 7.8],
    badge3D: [0, 0.12, 7.15],
    bounds2D: { left: 35, top: 34, width: 30, height: 63 },
    roles: ['dev'],
  },
  {
    id: 'qa_review',
    name: 'Phòng Kiểm Định',
    subtitle: 'Soi diff & Kiểm thử AC',
    accentHex: '#059669',
    floorHex: '#eef7f2',
    center3D: [7.05, 3.5],
    size3D: [7.1, 7.8],
    badge3D: [7.05, 0.12, 7.15],
    bounds2D: { left: 67, top: 34, width: 30, height: 63 },
    roles: ['reviewer', 'tester'],
  },
];

export interface RoleStationMeta {
  id: AgentRoleId;
  roomId: DepartmentRoomId;
  presetKey: CameraPresetId;
  shortLabel: string;
  title: string;
  subtitle: string;
  accentHex: string;
  position3D: [number, number, number];
  position2D: { x: number; y: number };
}

export const ROLE_STATIONS: ReadonlyArray<RoleStationMeta> = [
  {
    id: 'ceo',
    roomId: 'executive',
    presetKey: 6,
    shortLabel: 'Giám đốc',
    title: 'Giám Đốc (CEO)',
    subtitle: 'Giao đề bài & Duyệt Gate',
    accentHex: '#0f766e',
    position3D: [0, 0, -4.7],
    position2D: { x: 47, y: 19 },
  },
  {
    id: 'ba',
    roomId: 'product_arch',
    presetKey: 1,
    shortLabel: 'BA',
    title: 'Business Analyst',
    subtitle: 'Phân tích & 01-brd.md',
    accentHex: '#2563eb',
    position3D: [-7.1, 0, 1.6],
    position2D: { x: 18, y: 52 },
  },
  {
    id: 'architect',
    roomId: 'product_arch',
    presetKey: 2,
    shortLabel: 'Architect',
    title: 'System Architect',
    subtitle: 'Thiết kế & 02-tech-spec.md',
    accentHex: '#7c3aed',
    position3D: [-7.1, 0, 5.1],
    position2D: { x: 18, y: 80 },
  },
  {
    id: 'dev',
    roomId: 'engineering',
    presetKey: 3,
    shortLabel: 'Dev',
    title: 'Full-stack Dev',
    subtitle: 'Triển khai & 02b-dev-handoff.md',
    accentHex: '#0284c7',
    position3D: [0, 0, 3.2],
    position2D: { x: 50, y: 66 },
  },
  {
    id: 'reviewer',
    roomId: 'qa_review',
    presetKey: 4,
    shortLabel: 'Reviewer',
    title: 'Code Reviewer',
    subtitle: 'Soi git diff & 03-review-report.md',
    accentHex: '#d97706',
    position3D: [7.1, 0, 1.6],
    position2D: { x: 82, y: 52 },
  },
  {
    id: 'tester',
    roomId: 'qa_review',
    presetKey: 5,
    shortLabel: 'Tester',
    title: 'Tester (QA/QC)',
    subtitle: 'Kiểm thử AC & 04-test-report.md',
    accentHex: '#059669',
    position3D: [7.1, 0, 5.1],
    position2D: { x: 82, y: 80 },
  },
];

export const ROLE_BY_ID: Record<AgentRoleId, RoleStationMeta> =
  ROLE_STATIONS.reduce(
    (acc, station) => {
      acc[station.id] = station;
      return acc;
    },
    {} as Record<AgentRoleId, RoleStationMeta>
  );

export const VISUAL_STATE_COLORS: Record<
  AgentVisualState,
  { color: string; label: string }
> = {
  idle: { color: '#94a3b8', label: 'Đang chờ' },
  meeting: { color: '#7c3aed', label: 'Đang họp' },
  working: { color: '#2563eb', label: 'Đang làm việc' },
  waiting_gate: { color: '#f59e0b', label: 'Chờ Giám đốc duyệt' },
  rework: { color: '#ea580c', label: 'Đang sửa lỗi' },
  escalated: { color: '#dc2626', label: 'Ngắt mạch 3/3' },
  done: { color: '#16a34a', label: 'Hoàn tất PASS' },
};

export const STAGE_LABELS: Record<WorkflowStage, string> = {
  IDLE: 'Sẵn sàng',
  BA: 'Phân tích BRD',
  DEBATE: 'Họp phản biện',
  WAIT_GATE_1: 'Chờ duyệt Gate 1',
  ARCHITECT: 'Thiết kế Tech Spec',
  WAIT_GATE_2: 'Chờ duyệt Gate 2',
  DEV: 'Đang lập trình',
  REVIEW: 'Kiểm duyệt code',
  TEST: 'Kiểm thử QA',
  DONE: 'Hoàn tất PASS',
  ESCALATED: 'Ngắt mạch 3/3',
};

export interface CameraPresetTarget {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPresetTarget> = {
  0: {
    id: 0,
    label: '0: Toàn cảnh',
    position: [15.5, 13.8, 17.0],
    target: [0, 0.5, 0.5],
  },
  1: {
    id: 1,
    label: '1: BA',
    position: [-7.1, 4.2, 6.2],
    target: [-7.1, 1.0, 1.6],
  },
  2: {
    id: 2,
    label: '2: Architect',
    position: [-7.1, 4.2, 9.7],
    target: [-7.1, 1.0, 5.1],
  },
  3: {
    id: 3,
    label: '3: Dev',
    position: [0, 4.5, 8.2],
    target: [0, 1.0, 3.2],
  },
  4: {
    id: 4,
    label: '4: Reviewer',
    position: [7.1, 4.2, 6.2],
    target: [7.1, 1.0, 1.6],
  },
  5: {
    id: 5,
    label: '5: Tester',
    position: [7.1, 4.2, 9.7],
    target: [7.1, 1.0, 5.1],
  },
  6: {
    id: 6,
    label: '6: Giám đốc',
    position: [0, 4.6, 0.5],
    target: [0, 1.0, -4.7],
  },
};

export const MEETING_CAMERA_TARGET: {
  position: [number, number, number];
  target: [number, number, number];
} = {
  position: [7.9, 5.2, 1.0],
  target: [7.9, 0.9, -4.8],
};

export const MEETING_CENTER_3D: [number, number, number] = [7.9, 0, -4.9];

const SEAT_RADIUS = 1.48;
function seatOffset(angleRad: number): [number, number, number] {
  return [
    MEETING_CENTER_3D[0] + Math.cos(angleRad) * SEAT_RADIUS,
    0,
    MEETING_CENTER_3D[2] + Math.sin(angleRad) * SEAT_RADIUS,
  ];
}

export const MEETING_SEATS: Record<
  AgentRoleId,
  { seatPos: [number, number, number]; pos2D: { x: number; y: number } }
> = {
  ceo: { seatPos: seatOffset(-Math.PI / 2), pos2D: { x: 84, y: 12 } },
  ba: { seatPos: seatOffset(-Math.PI * 0.85), pos2D: { x: 77, y: 16 } },
  architect: { seatPos: seatOffset(-Math.PI * 0.15), pos2D: { x: 91, y: 16 } },
  dev: { seatPos: seatOffset(Math.PI * 0.15), pos2D: { x: 91, y: 24 } },
  reviewer: { seatPos: seatOffset(Math.PI * 0.85), pos2D: { x: 77, y: 24 } },
  tester: { seatPos: seatOffset(Math.PI / 2), pos2D: { x: 84, y: 25 } },
};

/**
 * Trả về danh sách điểm đi bộ qua hành lang (z = -1.25), né mặt bàn làm việc
 * và đi vòng chu vi bàn họp tròn, đảm bảo nhân vật không xuyên vật thể.
 */
export function getWalkingWaypoints(
  roleId: AgentRoleId,
  toMeeting: boolean
): Array<[number, number, number]> {
  const station = ROLE_BY_ID[roleId];
  const homeChair: [number, number, number] = [
    station.position3D[0],
    0,
    station.position3D[2] - 0.48,
  ];
  const meetingSeat = MEETING_SEATS[roleId].seatPos;

  let pathToRoomEntry: Array<[number, number, number]>;
  switch (roleId) {
    case 'ceo':
      // Né mặt bàn Giám Đốc (x: [-1.075, 1.075], z: [-4.92, -3.96]) qua cạnh phải x = 1.55
      pathToRoomEntry = [
        homeChair,
        [1.55, 0, homeChair[2]],
        [1.55, 0, -3.3],
        [0, 0, -2.1],
        [0, 0, -1.25],
        [7.9, 0, -1.25],
        [7.9, 0, -2.1],
        [7.9, 0, -3.1],
      ];
      break;
    case 'ba':
    case 'architect':
      pathToRoomEntry = [
        homeChair,
        [-5.45, 0, homeChair[2]],
        [-5.8, 0, -0.4],
        [-5.8, 0, -1.25],
        [7.9, 0, -1.25],
        [7.9, 0, -2.1],
        [7.9, 0, -3.1],
      ];
      break;
    case 'dev':
      pathToRoomEntry = [
        homeChair,
        [0, 0, -0.4],
        [0, 0, -1.25],
        [7.9, 0, -1.25],
        [7.9, 0, -2.1],
        [7.9, 0, -3.1],
      ];
      break;
    case 'reviewer':
    case 'tester':
    default:
      pathToRoomEntry = [
        homeChair,
        [5.45, 0, homeChair[2]],
        [5.8, 0, -0.4],
        [5.8, 0, -1.25],
        [7.9, 0, -1.25],
        [7.9, 0, -2.1],
        [7.9, 0, -3.1],
      ];
      break;
  }

  let meetingPerimeter: Array<[number, number, number]>;
  switch (roleId) {
    case 'ceo':
      // Vòng qua bên phải chu vi bàn họp tròn (tâm [7.9, -4.9], r = 1.02)
      meetingPerimeter = [
        [9.55, 0, -3.6],
        [9.55, 0, -6.25],
        meetingSeat,
      ];
      break;
    case 'architect':
      meetingPerimeter = [
        [9.55, 0, -3.6],
        [9.55, 0, -5.1],
        meetingSeat,
      ];
      break;
    case 'ba':
      meetingPerimeter = [
        [6.25, 0, -3.6],
        [6.25, 0, -5.1],
        meetingSeat,
      ];
      break;
    case 'dev':
      meetingPerimeter = [[9.45, 0, -3.6], meetingSeat];
      break;
    case 'reviewer':
      meetingPerimeter = [[6.35, 0, -3.6], meetingSeat];
      break;
    case 'tester':
    default:
      meetingPerimeter = [meetingSeat];
      break;
  }

  const fullPath = [...pathToRoomEntry, ...meetingPerimeter];
  return toMeeting ? fullPath : [...fullPath].reverse();
}

export function getRoleVisualState(
  task: TaskSnapshot | null,
  roleId: AgentRoleId,
  meetingRoles: ReadonlyArray<AgentRoleId> = [],
  overrideMeetingRoles = false
): AgentVisualState {
  if (meetingRoles.includes(roleId)) {
    return 'meeting';
  }
  if (!task || task.stage === 'IDLE') {
    return 'idle';
  }
  if (task.stage === 'DEBATE') {
    if (overrideMeetingRoles) {
      return 'idle';
    }
    const participants =
      task.debateParticipants.length > 0
        ? task.debateParticipants
        : (['ba', 'architect'] as AgentRoleId[]);
    return participants.includes(roleId) ? 'meeting' : 'idle';
  }
  if (task.stage === 'DONE') {
    return roleId === 'ceo' || roleId === 'tester' ? 'done' : 'idle';
  }
  if (task.stage === 'ESCALATED') {
    if (roleId === 'ceo') return 'escalated';
    if (roleId === task.handoffFrom) return 'escalated';
    return 'idle';
  }
  if (task.stage === 'WAIT_GATE_1' || task.stage === 'WAIT_GATE_2') {
    return roleId === 'ceo' ? 'waiting_gate' : 'idle';
  }
  if (task.stage === 'DEV' && task.isReworkActive) {
    return roleId === 'dev' ? 'rework' : 'idle';
  }
  if (task.activeRole === roleId) {
    return 'working';
  }
  return 'idle';
}

export function getSpeechBubbleText(
  task: TaskSnapshot | null,
  roleId: AgentRoleId,
  speakerRole: AgentRoleId | null = null,
  speakerText: string | null = null
): string | null {
  if (speakerRole === roleId && speakerText) {
    return speakerText.length > 95
      ? `${speakerText.slice(0, 92)}...`
      : speakerText;
  }

  if (!task || task.stage === 'IDLE') {
    return null;
  }

  switch (task.stage) {
    case 'BA':
      return roleId === 'ba' ? 'Đang phân tích yêu cầu & AC...' : null;
    case 'DEBATE': {
      const participants: AgentRoleId[] =
        task.debateParticipants.length > 0
          ? task.debateParticipants
          : ['ba', 'architect'];
      if (participants.includes(roleId)) {
        return 'Đang thảo luận tại Phòng Họp...';
      }
      return null;
    }
    case 'WAIT_GATE_1':
      if (roleId === 'ceo') return 'Chờ Giám đốc duyệt Gate 1';
      if (roleId === 'ba') return 'Đã nộp 01-brd.md';
      return null;
    case 'ARCHITECT':
      return roleId === 'architect' ? 'Đang thiết kế Tech Spec...' : null;
    case 'WAIT_GATE_2':
      if (roleId === 'ceo') return 'Chờ Giám đốc duyệt Gate 2';
      if (roleId === 'architect') return 'Đã nộp 02-tech-spec.md';
      return null;
    case 'DEV':
      if (roleId === 'dev') {
        return task.isReworkActive
          ? `Đang sửa lỗi (Vòng ${task.loopCount}/3)...`
          : 'Đang triển khai code...';
      }
      return null;
    case 'REVIEW':
      return roleId === 'reviewer'
        ? `Đang soi git diff (${task.loopCount}/3)...`
        : null;
    case 'TEST':
      return roleId === 'tester'
        ? `Đang kiểm thử AC (${task.loopCount}/3)...`
        : null;
    case 'DONE':
      if (roleId === 'ceo') return `Hoàn tất! PASS vòng ${task.loopCount}/3`;
      if (roleId === 'tester') return '100% AC đạt PASS';
      return null;
    case 'ESCALATED':
      if (roleId === 'ceo') return 'NGẮT MẠCH 3/3 — Cần quyết định!';
      if (roleId === task.handoffFrom) return 'Vòng 3/3 vẫn FAIL -> Leo thang';
      return null;
    default:
      return null;
  }
}

export function getDefaultDocForRole(
  roleId: AgentRoleId,
  task: TaskSnapshot | null
): DocumentKey {
  switch (roleId) {
    case 'ba':
      return 'brd';
    case 'architect':
      return 'tech_spec';
    case 'dev':
      return 'dev_handoff';
    case 'reviewer':
      return 'review_report';
    case 'tester':
      return 'test_report';
    case 'ceo':
    default:
      if (task?.stage === 'ESCALATED') return 'escalation_report';
      if (task?.stage === 'DEBATE') return 'debate_log';
      if (task?.stage === 'WAIT_GATE_1') return 'brd';
      if (task?.stage === 'WAIT_GATE_2') return 'tech_spec';
      return 'status';
  }
}

export function getGateCopyCommand(stage: WorkflowStage): string | null {
  if (stage === 'WAIT_GATE_1') {
    return 'Duyệt Gate 1. Chuyển sang Architect thiết kế Tech Spec.';
  }
  if (stage === 'WAIT_GATE_2') {
    return 'ok';
  }
  return null;
}
