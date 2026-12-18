import { deriveActiveOrgMemberIds, type OrgDepartmentId } from '../data/orgRoster';
import type {
  AgentRoleId,
  AgentVisualState,
  DepartmentRoomId,
  TaskSnapshot,
} from '../types/office';
import { CAMERA_PRESETS, ROLE_BY_ID } from './officeLayout';

export type CampusZoneId =
  | 'central'
  | 'creative_studio'
  | 'business_hub'
  | 'tech_ops_lab';

export type CampusWingRoomId = Exclude<CampusZoneId, 'central'>;

export type CampusFloorStyle = 'wood' | 'terrazzo' | 'carpet' | 'tech_ops';

export type CampusPropKind =
  | 'podium'
  | 'director_desk'
  | 'writer_desk'
  | 'design_desk'
  | 'video_desk'
  | 'critic_desk'
  | 'kpi_desk'
  | 'research_desk'
  | 'ops_desk'
  | 'docs_desk'
  | 'debug_desk';

export interface CampusWingRoomMeta {
  id: CampusWingRoomId;
  name: string;
  subtitle: string;
  department: OrgDepartmentId;
  accentHex: string;
  floorHex: string;
  floorStyle: CampusFloorStyle;
  center3D: [number, number];
  size3D: [number, number];
  badge3D: [number, number, number];
}

export interface CampusRoleStationMeta {
  id: string;
  roomId: DepartmentRoomId | CampusWingRoomId;
  department: OrgDepartmentId;
  baseRole: AgentRoleId;
  shortLabel: string;
  title: string;
  subtitle: string;
  accentHex: string;
  hairColor: string;
  skinColor: string;
  hairStyle: number;
  monitorCell: number;
  propKind: CampusPropKind;
  position3D: [number, number, number];
  rotationY?: number;
}

export interface CampusCameraTarget {
  id: CampusZoneId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMPUS_WING_ROOMS: ReadonlyArray<CampusWingRoomMeta> = [
  {
    id: 'creative_studio',
    name: 'Studio Sáng Tạo',
    subtitle: 'Creative Director • Writer • Designer • Video • Critic',
    department: 'Creative',
    accentHex: '#7c3aed',
    floorHex: '#f5f3ff',
    floorStyle: 'terrazzo',
    center3D: [-14.3, -1.2],
    size3D: [6.2, 12.4],
    badge3D: [-14.3, 0.12, 4.75],
  },
  {
    id: 'business_hub',
    name: 'Phòng Kinh Doanh & Marketing',
    subtitle: 'PM • Market Researcher • Growth Marketer',
    department: 'Business',
    accentHex: '#059669',
    floorHex: '#ecfdf5',
    floorStyle: 'carpet',
    center3D: [-5.6, -11.2],
    size3D: [10.4, 5.8],
    badge3D: [-5.6, 0.12, -8.55],
  },
  {
    id: 'tech_ops_lab',
    name: 'Trung Tâm Vận Hành & Debug',
    subtitle: 'DevOps / SRE • Docs • Systematic Debugging',
    department: 'Tech',
    accentHex: '#0284c7',
    floorHex: '#e0f2fe',
    floorStyle: 'tech_ops',
    center3D: [5.4, -11.2],
    size3D: [9.8, 5.8],
    badge3D: [5.4, 0.12, -8.55],
  },
];

export const CAMPUS_ROLE_STATIONS: ReadonlyArray<CampusRoleStationMeta> = [
  {
    id: 'council-debate',
    roomId: 'meeting_room',
    department: 'Mixed',
    baseRole: 'ba',
    shortLabel: 'Hội Đồng',
    title: 'Council Debate (#council)',
    subtitle: '01c-council-synthesis.md',
    accentHex: '#d97706',
    hairColor: '#1e293b',
    skinColor: '#fed7aa',
    hairStyle: 3,
    monitorCell: 2,
    propKind: 'podium',
    position3D: [5.95, 0, -6.65],
    rotationY: 0.72,
  },
  {
    id: 'creative-director',
    roomId: 'creative_studio',
    department: 'Creative',
    baseRole: 'architect',
    shortLabel: 'Creative Dir.',
    title: 'Creative Director',
    subtitle: 'creative-brief.md & brand-bible.md',
    accentHex: '#7c3aed',
    hairColor: '#312e81',
    skinColor: '#fed7aa',
    hairStyle: 5,
    monitorCell: 5,
    propKind: 'director_desk',
    position3D: [-14.3, 0, -5.6],
  },
  {
    id: 'writer',
    roomId: 'creative_studio',
    department: 'Creative',
    baseRole: 'dev',
    shortLabel: 'Writer',
    title: 'Writer / Scriptwriter',
    subtitle: 'script-copy.md & story-bible.md',
    accentHex: '#9333ea',
    hairColor: '#451a03',
    skinColor: '#fde68a',
    hairStyle: 1,
    monitorCell: 5,
    propKind: 'writer_desk',
    position3D: [-15.7, 0, -2.0],
  },
  {
    id: 'designer',
    roomId: 'creative_studio',
    department: 'Creative',
    baseRole: 'dev',
    shortLabel: 'Designer',
    title: 'UI/UX & Visual Designer',
    subtitle: 'design-spec.md & WCAG AA',
    accentHex: '#a855f7',
    hairColor: '#3b0764',
    skinColor: '#fed7aa',
    hairStyle: 4,
    monitorCell: 5,
    propKind: 'design_desk',
    position3D: [-12.85, 0, -2.0],
  },
  {
    id: 'video-producer',
    roomId: 'creative_studio',
    department: 'Creative',
    baseRole: 'dev',
    shortLabel: 'Video Prod.',
    title: 'Video Producer',
    subtitle: 'video-storyboard.md & Shot List',
    accentHex: '#c026d3',
    hairColor: '#0f172a',
    skinColor: '#fde68a',
    hairStyle: 2,
    monitorCell: 5,
    propKind: 'video_desk',
    position3D: [-15.7, 0, 2.2],
  },
  {
    id: 'critic',
    roomId: 'creative_studio',
    department: 'Creative',
    baseRole: 'reviewer',
    shortLabel: 'Critic QA',
    title: 'Creative Critic (QA)',
    subtitle: 'Rubric 5 tiêu chí (Non-Code)',
    accentHex: '#db2777',
    hairColor: '#78350f',
    skinColor: '#fed7aa',
    hairStyle: 0,
    monitorCell: 4,
    propKind: 'critic_desk',
    position3D: [-12.85, 0, 2.2],
  },
  {
    id: 'pm',
    roomId: 'business_hub',
    department: 'Business',
    baseRole: 'ba',
    shortLabel: 'PM',
    title: 'Product Manager (PM)',
    subtitle: '00-master-brief.md & KPI',
    accentHex: '#059669',
    hairColor: '#1e293b',
    skinColor: '#fde68a',
    hairStyle: 0,
    monitorCell: 1,
    propKind: 'kpi_desk',
    position3D: [-9.0, 0, -11.6],
  },
  {
    id: 'researcher',
    roomId: 'business_hub',
    department: 'Business',
    baseRole: 'ba',
    shortLabel: 'Researcher',
    title: 'Market Researcher',
    subtitle: 'research-report.md ([Fact])',
    accentHex: '#10b981',
    hairColor: '#451a03',
    skinColor: '#fed7aa',
    hairStyle: 3,
    monitorCell: 6,
    propKind: 'research_desk',
    position3D: [-5.6, 0, -11.6],
  },
  {
    id: 'marketer',
    roomId: 'business_hub',
    department: 'Business',
    baseRole: 'dev',
    shortLabel: 'Marketer',
    title: 'Growth Marketer',
    subtitle: 'marketing-plan.md & Funnel',
    accentHex: '#0d9488',
    hairColor: '#334155',
    skinColor: '#fde68a',
    hairStyle: 4,
    monitorCell: 6,
    propKind: 'kpi_desk',
    position3D: [-2.2, 0, -11.6],
  },
  {
    id: 'devops',
    roomId: 'tech_ops_lab',
    department: 'Tech',
    baseRole: 'dev',
    shortLabel: 'DevOps',
    title: 'DevOps / SRE',
    subtitle: 'CI/CD & Observability',
    accentHex: '#0284c7',
    hairColor: '#0f172a',
    skinColor: '#fed7aa',
    hairStyle: 2,
    monitorCell: 7,
    propKind: 'ops_desk',
    position3D: [2.2, 0, -11.6],
  },
  {
    id: 'docs',
    roomId: 'tech_ops_lab',
    department: 'Tech',
    baseRole: 'dev',
    shortLabel: 'Docs',
    title: 'Docs / Technical Writer',
    subtitle: 'README & API Reference',
    accentHex: '#0369a1',
    hairColor: '#78350f',
    skinColor: '#fde68a',
    hairStyle: 1,
    monitorCell: 3,
    propKind: 'docs_desk',
    position3D: [5.4, 0, -11.6],
  },
  {
    id: 'systematic-debugging',
    roomId: 'tech_ops_lab',
    department: 'Tech',
    baseRole: 'dev',
    shortLabel: 'Sys. Debug',
    title: 'Systematic Debugging',
    subtitle: 'Root-cause 4 Pha',
    accentHex: '#0ea5e9',
    hairColor: '#1e293b',
    skinColor: '#fed7aa',
    hairStyle: 5,
    monitorCell: 7,
    propKind: 'debug_desk',
    position3D: [8.4, 0, -11.6],
  },
];

export const CAMPUS_CAMERA_ZONES: ReadonlyArray<CampusCameraTarget> = [
  {
    id: 'central',
    label: 'Trung tâm',
    position: [...CAMERA_PRESETS[0].position],
    target: [...CAMERA_PRESETS[0].target],
  },
  {
    id: 'creative_studio',
    label: 'Sáng tạo',
    position: [-14.3, 6.2, 6.4],
    target: [-14.3, 0.8, -1.2],
  },
  {
    id: 'business_hub',
    label: 'Kinh doanh',
    position: [-5.6, 5.4, -4.4],
    target: [-5.6, 0.8, -11.2],
  },
  {
    id: 'tech_ops_lab',
    label: 'Vận hành',
    position: [5.4, 5.4, -4.4],
    target: [5.4, 0.8, -11.2],
  },
];

export const CAMPUS_STATION_BY_ID: Record<string, CampusRoleStationMeta> =
  CAMPUS_ROLE_STATIONS.reduce(
    (acc, station) => {
      acc[station.id] = station;
      return acc;
    },
    {} as Record<string, CampusRoleStationMeta>
  );

export function getCampusCameraForMember(memberId: string): {
  position: [number, number, number];
  target: [number, number, number];
} {
  const coreStation = ROLE_BY_ID[memberId as AgentRoleId];
  if (coreStation) {
    const preset = CAMERA_PRESETS[coreStation.presetKey] ?? CAMERA_PRESETS[0];
    return {
      position: [...preset.position],
      target: [...preset.target],
    };
  }

  const campusStation = Object.hasOwn(CAMPUS_STATION_BY_ID, memberId)
    ? CAMPUS_STATION_BY_ID[memberId]
    : undefined;
  if (campusStation) {
    const [x, y, z] = campusStation.position3D;
    return {
      position: [x, 4.1, z + 4.4],
      target: [x, y + 0.95, z],
    };
  }

  return {
    position: [...CAMERA_PRESETS[0].position],
    target: [...CAMERA_PRESETS[0].target],
  };
}

export function getCampusZoneForMember(memberId: string): CampusZoneId {
  if (Object.hasOwn(CAMPUS_STATION_BY_ID, memberId)) {
    const roomId = CAMPUS_STATION_BY_ID[memberId].roomId;
    if (
      roomId === 'creative_studio' ||
      roomId === 'business_hub' ||
      roomId === 'tech_ops_lab'
    ) {
      return roomId;
    }
  }
  return 'central';
}

export function deriveSafeActiveOrgMemberIds(
  task: TaskSnapshot | null
): Set<string> {
  if (!task || task.stage === 'IDLE') {
    return new Set<string>();
  }
  const safeTask: TaskSnapshot = {
    ...task,
    documents: task.documents ?? ({} as TaskSnapshot['documents']),
    debateMessages: Array.isArray(task.debateMessages)
      ? task.debateMessages
      : [],
    debateParticipants: Array.isArray(task.debateParticipants)
      ? task.debateParticipants
      : [],
  };
  const active = deriveActiveOrgMemberIds(safeTask);
  for (const msg of safeTask.debateMessages) {
    const raw = (msg.speakerLabel ?? msg.role).trim().toLowerCase();
    const slugified = raw.replace(/[\s_]+/g, '-');
    if (Object.hasOwn(CAMPUS_STATION_BY_ID, slugified)) {
      active.add(slugified);
    }
  }
  return active;
}

export function deriveCampusMemberState(
  task: TaskSnapshot | null,
  station: CampusRoleStationMeta,
  activeMemberIds?: Set<string>,
  meetingRoles: ReadonlyArray<AgentRoleId> = [],
  overrideMeetingRoles = false
): AgentVisualState {
  if (!task || task.stage === 'IDLE') {
    return 'idle';
  }

  const activeSet = activeMemberIds ?? deriveSafeActiveOrgMemberIds(task);
  if (!activeSet.has(station.id)) {
    return 'idle';
  }

  if (task.stage === 'DONE') {
    return 'done';
  }
  if (task.stage === 'ESCALATED') {
    return 'escalated';
  }
  if (task.stage === 'DEBATE') {
    if (overrideMeetingRoles && !meetingRoles.includes(station.baseRole)) {
      return 'idle';
    }
    return 'meeting';
  }
  return 'working';
}
