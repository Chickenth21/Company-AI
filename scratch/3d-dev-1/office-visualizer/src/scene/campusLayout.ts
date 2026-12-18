import type { OrgDepartmentId } from '../data/orgRoster';
import { deriveActiveOrgMemberIds } from '../data/orgRoster';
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

export type FloorTextureKind = 'wood' | 'terrazzo' | 'carpet' | 'tech_ops';

export type DeskPropKind =
  | 'ceo'
  | 'ba'
  | 'architect'
  | 'dev'
  | 'reviewer'
  | 'tester'
  | 'podium'
  | 'creative_dir'
  | 'writer'
  | 'designer'
  | 'video'
  | 'critic'
  | 'pm'
  | 'researcher'
  | 'marketer'
  | 'devops'
  | 'docs'
  | 'debug';

export interface CampusWingRoomMeta {
  id: CampusWingRoomId;
  name: string;
  subtitle: string;
  department: OrgDepartmentId;
  accentHex: string;
  floorHex: string;
  floorKind: FloorTextureKind;
  center3D: [number, number];
  size3D: [number, number];
  badge3D: [number, number, number];
  roles: string[];
}

export interface CampusRoleStationMeta {
  id: string;
  roomId: DepartmentRoomId | CampusWingRoomId;
  baseRole: AgentRoleId;
  department: OrgDepartmentId;
  shortLabel: string;
  title: string;
  subtitle: string;
  accentHex: string;
  position3D: [number, number, number];
  chairOffsetZ: number;
  facingAngle: number;
  hairStyle: 0 | 1 | 2 | 3 | 4 | 5;
  hairHex: string;
  skinHex: string;
  propKind: DeskPropKind;
  screenCell: number;
}

export interface CampusCameraTarget {
  position: [number, number, number];
  target: [number, number, number];
}

export interface CampusCameraZoneMeta extends CampusCameraTarget {
  id: CampusZoneId;
  label: string;
  shortLabel: string;
}

export const CAMPUS_WING_ROOMS: ReadonlyArray<CampusWingRoomMeta> = [
  {
    id: 'creative_studio',
    name: 'Studio Sáng Tạo',
    subtitle: 'Ý tưởng, Kịch bản, Thiết kế & Video',
    department: 'Creative',
    accentHex: '#7c3aed',
    floorHex: '#f5f3ff',
    floorKind: 'wood',
    center3D: [-14.3, -1.2],
    size3D: [6.2, 12.4],
    badge3D: [-14.3, 0.14, 4.7],
    roles: [
      'creative-director',
      'writer',
      'designer',
      'video-producer',
      'critic',
    ],
  },
  {
    id: 'business_hub',
    name: 'Phòng Kinh Doanh & Marketing',
    subtitle: 'Sản phẩm, Nghiên cứu & Tăng trưởng',
    department: 'Business',
    accentHex: '#059669',
    floorHex: '#ecfdf5',
    floorKind: 'terrazzo',
    center3D: [-5.6, -11.2],
    size3D: [10.4, 5.8],
    badge3D: [-5.6, 0.14, -8.5],
    roles: ['pm', 'researcher', 'marketer'],
  },
  {
    id: 'tech_ops_lab',
    name: 'Trung Tâm Vận Hành & Debug',
    subtitle: 'DevOps, Tài liệu & Điều tra lỗi',
    department: 'Tech',
    accentHex: '#0284c7',
    floorHex: '#e0f2fe',
    floorKind: 'tech_ops',
    center3D: [5.4, -11.2],
    size3D: [9.8, 5.8],
    badge3D: [5.4, 0.14, -8.5],
    roles: ['devops', 'docs', 'systematic-debugging'],
  },
];

export const CAMPUS_ROLE_STATIONS: ReadonlyArray<CampusRoleStationMeta> = [
  {
    id: 'council-debate',
    roomId: 'meeting_room',
    baseRole: 'ba',
    department: 'Mixed',
    shortLabel: 'Hội đồng',
    title: 'Council Debate',
    subtitle: '01c-council-synthesis.md',
    accentHex: '#d97706',
    position3D: [5.95, 0, -6.65],
    chairOffsetZ: -0.34,
    facingAngle: 0.45,
    hairStyle: 0,
    hairHex: '#1e293b',
    skinHex: '#fed7aa',
    propKind: 'podium',
    screenCell: 1,
  },
  {
    id: 'creative-director',
    roomId: 'creative_studio',
    baseRole: 'architect',
    department: 'Creative',
    shortLabel: 'Creative Dir',
    title: 'Creative Director',
    subtitle: 'brand-bible.md',
    accentHex: '#7c3aed',
    position3D: [-14.3, 0, -5.6],
    chairOffsetZ: -0.48,
    facingAngle: 0,
    hairStyle: 5,
    hairHex: '#3b0764',
    skinHex: '#fde68a',
    propKind: 'creative_dir',
    screenCell: 5,
  },
  {
    id: 'writer',
    roomId: 'creative_studio',
    baseRole: 'dev',
    department: 'Creative',
    shortLabel: 'Writer',
    title: 'Writer / Scriptwriter',
    subtitle: 'script-copy.md',
    accentHex: '#8b5cf6',
    position3D: [-15.7, 0, -2.0],
    chairOffsetZ: -0.48,
    facingAngle: 0,
    hairStyle: 1,
    hairHex: '#451a03',
    skinHex: '#fed7aa',
    propKind: 'writer',
    screenCell: 5,
  },
  {
    id: 'designer',
    roomId: 'creative_studio',
    baseRole: 'dev',
    department: 'Creative',
    shortLabel: 'Designer',
    title: 'UI/UX & Visual Designer',
    subtitle: 'design-spec.md',
    accentHex: '#a855f7',
    position3D: [-12.85, 0, -2.0],
    chairOffsetZ: -0.48,
    facingAngle: 0,
    hairStyle: 4,
    hairHex: '#78350f',
    skinHex: '#fde68a',
    propKind: 'designer',
    screenCell: 5,
  },
  {
    id: 'video-producer',
    roomId: 'creative_studio',
    baseRole: 'dev',
    department: 'Creative',
    shortLabel: 'Video Prod',
    title: 'Video Producer',
    subtitle: 'video-storyboard.md',
    accentHex: '#9333ea',
    position3D: [-15.7, 0, 2.2],
    chairOffsetZ: -0.48,
    facingAngle: 0,
    hairStyle: 2,
    hairHex: '#0f172a',
    skinHex: '#fed7aa',
    propKind: 'video',
    screenCell: 5,
  },
  {
    id: 'critic',
    roomId: 'creative_studio',
    baseRole: 'reviewer',
    department: 'Creative',
    shortLabel: 'Critic QA',
    title: 'Creative Critic (QA)',
    subtitle: '03-critic-report.md',
    accentHex: '#c026d3',
    position3D: [-12.85, 0, 2.2],
    chairOffsetZ: -0.48,
    facingAngle: 0,
    hairStyle: 3,
    hairHex: '#334155',
    skinHex: '#fde68a',
    propKind: 'critic',
    screenCell: 4,
  },
  {
    id: 'pm',
    roomId: 'business_hub',
    baseRole: 'ba',
    department: 'Business',
    shortLabel: 'PM',
    title: 'Product Manager (PM)',
    subtitle: '00-master-brief.md',
    accentHex: '#059669',
    position3D: [-9.0, 0, -11.6],
    chairOffsetZ: -0.48,
    facingAngle: 0,
    hairStyle: 3,
    hairHex: '#1e293b',
    skinHex: '#fed7aa',
    propKind: 'pm',
    screenCell: 6,
  },
  {
    id: 'researcher',
    roomId: 'business_hub',
    baseRole: 'ba',
    department: 'Business',
    shortLabel: 'Researcher',
    title: 'Market Researcher',
    subtitle: 'research-report.md',
    accentHex: '#10b981',
    position3D: [-5.6, 0, -11.6],
    chairOffsetZ: -0.48,
    facingAngle: 0,
    hairStyle: 4,
    hairHex: '#451a03',
    skinHex: '#fde68a',
    propKind: 'researcher',
    screenCell: 6,
  },
  {
    id: 'marketer',
    roomId: 'business_hub',
    baseRole: 'dev',
    department: 'Business',
    shortLabel: 'Marketer',
    title: 'Growth Marketer',
    subtitle: 'marketing-plan.md',
    accentHex: '#0d9488',
    position3D: [-2.2, 0, -11.6],
    chairOffsetZ: -0.48,
    facingAngle: 0,
    hairStyle: 1,
    hairHex: '#78350f',
    skinHex: '#fed7aa',
    propKind: 'marketer',
    screenCell: 6,
  },
  {
    id: 'devops',
    roomId: 'tech_ops_lab',
    baseRole: 'dev',
    department: 'Tech',
    shortLabel: 'DevOps',
    title: 'DevOps / SRE',
    subtitle: 'CI/CD & Runbook',
    accentHex: '#0284c7',
    position3D: [2.2, 0, -11.6],
    chairOffsetZ: -0.48,
    facingAngle: 0,
    hairStyle: 2,
    hairHex: '#0f172a',
    skinHex: '#fde68a',
    propKind: 'devops',
    screenCell: 7,
  },
  {
    id: 'docs',
    roomId: 'tech_ops_lab',
    baseRole: 'dev',
    department: 'Tech',
    shortLabel: 'Docs',
    title: 'Docs / Technical Writer',
    subtitle: 'README & API Docs',
    accentHex: '#0ea5e9',
    position3D: [5.4, 0, -11.6],
    chairOffsetZ: -0.48,
    facingAngle: 0,
    hairStyle: 0,
    hairHex: '#334155',
    skinHex: '#fed7aa',
    propKind: 'docs',
    screenCell: 7,
  },
  {
    id: 'systematic-debugging',
    roomId: 'tech_ops_lab',
    baseRole: 'dev',
    department: 'Tech',
    shortLabel: 'Debug Lab',
    title: 'Systematic Debugging',
    subtitle: 'Root-cause 4 pha',
    accentHex: '#0369a1',
    position3D: [8.4, 0, -11.6],
    chairOffsetZ: -0.48,
    facingAngle: 0,
    hairStyle: 5,
    hairHex: '#1e293b',
    skinHex: '#fde68a',
    propKind: 'debug',
    screenCell: 7,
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

export const CAMPUS_CAMERA_ZONES: Record<CampusZoneId, CampusCameraZoneMeta> = {
  central: {
    id: 'central',
    label: 'Khu Trung Tâm',
    shortLabel: 'Trung tâm',
    position: [...CAMERA_PRESETS[0].position],
    target: [...CAMERA_PRESETS[0].target],
  },
  creative_studio: {
    id: 'creative_studio',
    label: 'Studio Sáng Tạo (Creative)',
    shortLabel: 'Sáng tạo',
    position: [-14.3, 6.8, 9.5],
    target: [-14.3, 0.8, -1.2],
  },
  business_hub: {
    id: 'business_hub',
    label: 'Phòng Kinh Doanh & Marketing',
    shortLabel: 'Kinh doanh',
    position: [-5.6, 5.8, -3.2],
    target: [-5.6, 0.8, -11.2],
  },
  tech_ops_lab: {
    id: 'tech_ops_lab',
    label: 'Trung Tâm Vận Hành & Debug',
    shortLabel: 'Vận hành',
    position: [5.4, 5.8, -3.2],
    target: [5.4, 0.8, -11.2],
  },
};

export function getCampusCameraForMember(memberId: string): CampusCameraTarget {
  const wingStation = CAMPUS_STATION_BY_ID[memberId];
  if (wingStation) {
    const [x, , z] = wingStation.position3D;
    if (memberId === 'council-debate') {
      return {
        position: [x + 0.8, 4.3, z + 4.9],
        target: [x, 1.0, z],
      };
    }
    return {
      position: [x, 4.2, z + 4.6],
      target: [x, 1.0, z],
    };
  }

  if (memberId in ROLE_BY_ID) {
    const core = ROLE_BY_ID[memberId as AgentRoleId];
    const preset = CAMERA_PRESETS[core.presetKey] ?? CAMERA_PRESETS[0];
    return {
      position: [...preset.position],
      target: [...preset.target],
    };
  }

  return {
    position: [...CAMERA_PRESETS[0].position],
    target: [...CAMERA_PRESETS[0].target],
  };
}

export function safeDeriveActiveOrgMemberIds(
  task: TaskSnapshot | null
): Set<string> {
  if (!task || task.stage === 'IDLE') {
    return new Set<string>();
  }
  const safeTask: TaskSnapshot = task.documents
    ? task
    : { ...task, documents: {} as TaskSnapshot['documents'] };
  const ids = deriveActiveOrgMemberIds(safeTask);

  const normalizedLabels = (safeTask.debateMessages ?? []).map((msg) =>
    (msg.speakerLabel ?? '').trim().toLowerCase()
  );
  if (normalizedLabels.length > 0) {
    for (const station of CAMPUS_ROLE_STATIONS) {
      if (ids.has(station.id)) continue;
      const spaceName = station.id.replace(/-/g, ' ');
      if (normalizedLabels.some((lbl) => lbl.includes(spaceName))) {
        ids.add(station.id);
      }
    }
  }
  return ids;
}

export function deriveCampusMemberState(
  task: TaskSnapshot | null,
  station: CampusRoleStationMeta,
  activeIds?: Set<string>
): AgentVisualState {
  if (!task || task.stage === 'IDLE') {
    return 'idle';
  }

  const resolvedIds = activeIds ?? safeDeriveActiveOrgMemberIds(task);
  if (!resolvedIds.has(station.id)) {
    return 'idle';
  }

  if (task.stage === 'DEBATE') {
    return 'meeting';
  }
  if (task.stage === 'DONE') {
    return 'done';
  }
  if (task.stage === 'ESCALATED') {
    return 'escalated';
  }
  if (task.stage === 'WAIT_GATE_1' || task.stage === 'WAIT_GATE_2') {
    return 'waiting_gate';
  }
  if (task.stage === 'DEV' && task.isReworkActive) {
    return 'rework';
  }
  return 'working';
}
