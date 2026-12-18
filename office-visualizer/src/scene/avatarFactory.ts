import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type {
  AgentRoleId,
  AgentVisualState,
  TaskSnapshot,
} from '../types/office';
import { CAMPUS_ROLE_STATIONS } from './campusLayout';
import { ROLE_STATIONS, VISUAL_STATE_COLORS } from './officeLayout';
import type { ProceduralDioramaPool } from './proceduralDiorama';

export type AvatarLocation =
  | 'home'
  | 'walking_to_meeting'
  | 'in_meeting'
  | 'walking_home';

export interface StationObjects {
  roleId: AgentRoleId;
  deskRoot: THREE.Group;
  avatarGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  screenMaterials: THREE.MeshStandardMaterial[];
  lampShadeMaterial: THREE.MeshStandardMaterial;
  ringMaterial: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
  bubbleElement: HTMLButtonElement;
  tagElement: HTMLButtonElement;
  tagClickHandler: (e: Event) => void;
  bubbleClickHandler: (e: Event) => void;
  visualState: AgentVisualState;
  location: AvatarLocation;
  waypoints: THREE.Vector3[];
  waypointIndex: number;
  baseY: number;
}

export interface SubAvatarObjects {
  id: string;
  baseRole: AgentRoleId;
  label: string;
  avatarGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  ringMaterial: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
  tagElement: HTMLButtonElement;
  tagObj: CSS2DObject;
  tagClickHandler: (e: Event) => void;
  homePos: [number, number, number];
  meetingPos?: [number, number, number];
  visualState: AgentVisualState;
  inMeeting: boolean;
  baseY: number;
}

export interface CampusStationObjects {
  id: string;
  baseRole: AgentRoleId;
  deskRoot: THREE.Group;
  avatarGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  screenMaterials: THREE.MeshStandardMaterial[];
  lampShadeMaterial: THREE.MeshStandardMaterial;
  ringMaterial: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
  bubbleElement: HTMLButtonElement;
  tagElement: HTMLButtonElement;
  tagClickHandler: (e: Event) => void;
  bubbleClickHandler: (e: Event) => void;
  visualState: AgentVisualState;
  baseY: number;
}

export const SUB_AVATAR_CONFIGS: ReadonlyArray<{
  id: string;
  baseRole: AgentRoleId;
  label: string;
  accentHex: string;
  homePos: [number, number, number];
  meetingPos?: [number, number, number];
}> = [
  {
    id: 'architect-a',
    baseRole: 'architect',
    label: 'Architect A',
    accentHex: '#7c3aed',
    homePos: [-8.35, 0.42, 4.75],
    meetingPos: [8.75, 0.42, -6.75],
  },
  {
    id: 'architect-b',
    baseRole: 'architect',
    label: 'Architect B',
    accentHex: '#6d28d9',
    homePos: [-5.85, 0.42, 4.75],
    meetingPos: [9.9, 0.42, -4.9],
  },
  {
    id: 'dev-1',
    baseRole: 'dev',
    label: 'Dev 1',
    accentHex: '#0284c7',
    homePos: [-1.65, 0.42, 2.85],
  },
  {
    id: 'dev-2',
    baseRole: 'dev',
    label: 'Dev 2',
    accentHex: '#0369a1',
    homePos: [0, 0.42, 4.65],
  },
  {
    id: 'dev-3',
    baseRole: 'dev',
    label: 'Dev 3',
    accentHex: '#0ea5e9',
    homePos: [1.65, 0.42, 2.85],
  },
  {
    id: 'reviewer-1',
    baseRole: 'reviewer',
    label: 'Reviewer ①',
    accentHex: '#d97706',
    homePos: [5.75, 0.42, 1.3],
  },
  {
    id: 'reviewer-2',
    baseRole: 'reviewer',
    label: 'Reviewer ②',
    accentHex: '#b45309',
    homePos: [8.45, 0.42, 1.3],
  },
  {
    id: 'reviewer-3',
    baseRole: 'reviewer',
    label: 'Reviewer ③',
    accentHex: '#f59e0b',
    homePos: [7.1, 0.42, 2.95],
  },
];

export const HAIR_COLORS: Record<AgentRoleId, string> = {
  ceo: '#334155',
  ba: '#451a03',
  architect: '#1e293b',
  dev: '#0f172a',
  reviewer: '#78350f',
  tester: '#3b0764',
};

export const SKIN_COLORS: Record<AgentRoleId, string> = {
  ceo: '#fed7aa',
  ba: '#fde68a',
  architect: '#fed7aa',
  dev: '#fde68a',
  reviewer: '#fed7aa',
  tester: '#fde68a',
};

export const CORE_MONITOR_CELL: Record<AgentRoleId, number> = {
  ceo: 0,
  ba: 1,
  architect: 2,
  dev: 3,
  reviewer: 4,
  tester: 4,
};

export const CORE_HAIR_STYLE: Record<AgentRoleId, number> = {
  ceo: 0,
  ba: 3,
  architect: 1,
  dev: 2,
  reviewer: 4,
  tester: 5,
};

function createButtonLabel(
  className: string,
  text: string,
  onClick: (e: Event) => void,
  position: [number, number, number],
  parent: THREE.Object3D
): { element: HTMLButtonElement; obj: CSS2DObject } {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  element.textContent = text;
  element.addEventListener('click', onClick);
  const obj = new CSS2DObject(element);
  obj.position.set(...position);
  parent.add(obj);
  return { element, obj };
}

export function createCoreStations(params: {
  scene: THREE.Scene;
  dioramaPool: ProceduralDioramaPool;
  onSelectRole: (roleId: AgentRoleId) => void;
  stations: Map<AgentRoleId, StationObjects>;
  baseClickableMeshes: THREE.Object3D[];
  clickableMeshes: THREE.Object3D[];
}): void {
  const { scene, dioramaPool, onSelectRole, stations, baseClickableMeshes, clickableMeshes } = params;
  for (const station of ROLE_STATIONS) {
    const deskKind =
      station.id === 'ceo' ? 'core_ceo' : station.id === 'dev' ? 'core_dev' : 'core_std';
    const builtDesk = dioramaPool.buildStationDesk(
      deskKind,
      station.accentHex,
      CORE_MONITOR_CELL[station.id],
      station.id === 'dev'
    );
    builtDesk.deskRoot.position.set(...station.position3D);
    builtDesk.deskRoot.userData = { roleId: station.id };

    const clickHandler = (e: Event): void => {
      e.stopPropagation();
      onSelectRole(station.id);
    };
    const tag = createButtonLabel(
      'office-role-tag',
      station.shortLabel,
      clickHandler,
      [0, 0.14, 1.05],
      builtDesk.deskRoot
    );

    scene.add(builtDesk.deskRoot);
    baseClickableMeshes.push(builtDesk.deskRoot);
    clickableMeshes.push(builtDesk.deskRoot);

    const avatar = dioramaPool.buildAvatarMeshes({
      roleId: station.id,
      accentHex: station.accentHex,
      hairColor: HAIR_COLORS[station.id],
      skinColor: SKIN_COLORS[station.id],
      hairStyle: CORE_HAIR_STYLE[station.id],
      hasHeadphones: station.id === 'dev',
      hasGlasses: station.id === 'architect' || station.id === 'reviewer',
      hasTie: station.id === 'ceo',
    });
    avatar.avatarGroup.position.set(
      station.position3D[0],
      0.48,
      station.position3D[2] - 0.48
    );
    avatar.avatarGroup.userData = { roleId: station.id };

    const bubble = createButtonLabel(
      'office-speech-bubble hidden',
      '',
      clickHandler,
      [0, 1.55, 0],
      avatar.avatarGroup
    );

    scene.add(avatar.avatarGroup);
    baseClickableMeshes.push(avatar.avatarGroup);
    clickableMeshes.push(avatar.avatarGroup);

    stations.set(station.id, {
      roleId: station.id,
      deskRoot: builtDesk.deskRoot,
      ...avatar,
      screenMaterials: builtDesk.screenMaterials,
      lampShadeMaterial: builtDesk.lampShadeMaterial,
      ringMaterial: builtDesk.ringMaterial,
      ringMesh: builtDesk.ringMesh,
      bubbleElement: bubble.element,
      tagElement: tag.element,
      tagClickHandler: clickHandler,
      bubbleClickHandler: clickHandler,
      visualState: 'idle',
      location: 'home',
      waypoints: [],
      waypointIndex: 0,
      baseY: 0.48,
    });
  }
}

export function createSubAvatars(params: {
  scene: THREE.Scene;
  dioramaPool: ProceduralDioramaPool;
  onSelectRole: (roleId: AgentRoleId) => void;
  subAvatars: Map<string, SubAvatarObjects>;
}): void {
  const { scene, dioramaPool, onSelectRole, subAvatars } = params;
  for (const cfg of SUB_AVATAR_CONFIGS) {
    const built = dioramaPool.buildAvatarMeshes({
      roleId: cfg.baseRole,
      accentHex: cfg.accentHex,
      hairColor: HAIR_COLORS[cfg.baseRole],
      skinColor: SKIN_COLORS[cfg.baseRole],
      hairStyle: CORE_HAIR_STYLE[cfg.baseRole],
      hasHeadphones: cfg.baseRole === 'dev',
      hasGlasses: cfg.baseRole === 'architect' || cfg.baseRole === 'reviewer',
    });
    built.avatarGroup.scale.setScalar(0.82);
    built.avatarGroup.position.set(...cfg.homePos);
    built.avatarGroup.userData = { roleId: cfg.baseRole };
    built.avatarGroup.visible = false;

    const ringMaterial = new THREE.MeshBasicMaterial({
      color: '#94a3b8',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
    });
    const ringMesh = new THREE.Mesh(dioramaPool.geos.subRingGeo, ringMaterial);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(0, -0.42, 0);
    built.avatarGroup.add(ringMesh);

    const tagClickHandler = (e: Event): void => {
      e.stopPropagation();
      onSelectRole(cfg.baseRole);
    };
    const tag = createButtonLabel(
      'office-subrole-tag',
      cfg.label,
      tagClickHandler,
      [0, 1.32, 0],
      built.avatarGroup
    );
    tag.element.style.display = 'none';
    tag.obj.visible = false;

    scene.add(built.avatarGroup);
    subAvatars.set(cfg.id, {
      id: cfg.id,
      baseRole: cfg.baseRole,
      label: cfg.label,
      ...built,
      ringMaterial,
      ringMesh,
      tagElement: tag.element,
      tagObj: tag.obj,
      tagClickHandler,
      homePos: cfg.homePos,
      meetingPos: cfg.meetingPos,
      visualState: 'idle',
      inMeeting: false,
      baseY: cfg.homePos[1],
    });
  }
}

export function createCampusStations(params: {
  scene: THREE.Scene;
  dioramaPool: ProceduralDioramaPool;
  onSelectRole: (roleId: AgentRoleId) => void;
  onSelectMember?: (memberId: string, baseRole: AgentRoleId) => void;
  campusStations: Map<string, CampusStationObjects>;
  baseClickableMeshes: THREE.Object3D[];
  clickableMeshes: THREE.Object3D[];
}): void {
  const {
    scene,
    dioramaPool,
    onSelectRole,
    onSelectMember,
    campusStations,
    baseClickableMeshes,
    clickableMeshes,
  } = params;
  for (const station of CAMPUS_ROLE_STATIONS) {
    const builtDesk = dioramaPool.buildStationDesk(
      station.propKind,
      station.accentHex,
      station.monitorCell,
      false
    );
    builtDesk.deskRoot.position.set(...station.position3D);
    if (station.rotationY) builtDesk.deskRoot.rotation.y = station.rotationY;
    builtDesk.deskRoot.userData = { roleId: station.baseRole, memberId: station.id };

    const selectThisMember = (e: Event): void => {
      e.stopPropagation();
      if (onSelectMember) onSelectMember(station.id, station.baseRole);
      else onSelectRole(station.baseRole);
    };
    const tag = createButtonLabel(
      'office-campus-tag',
      station.shortLabel,
      selectThisMember,
      [0, 0.14, 0.96],
      builtDesk.deskRoot
    );
    tag.element.dataset.department = station.department;
    tag.element.dataset.state = 'idle';

    scene.add(builtDesk.deskRoot);
    baseClickableMeshes.push(builtDesk.deskRoot);
    clickableMeshes.push(builtDesk.deskRoot);

    const avatar = dioramaPool.buildAvatarMeshes({
      roleId: station.baseRole,
      accentHex: station.accentHex,
      hairColor: station.hairColor,
      skinColor: station.skinColor,
      hairStyle: station.hairStyle,
      hasGlasses: station.baseRole === 'reviewer' || station.baseRole === 'architect',
    });
    const offsetZ = station.propKind === 'podium' ? -0.36 : -0.48;
    const ry = station.rotationY ?? 0;
    avatar.avatarGroup.position.set(
      station.position3D[0] - Math.sin(ry) * Math.abs(offsetZ),
      0.48,
      station.position3D[2] + Math.cos(ry) * offsetZ
    );
    if (station.rotationY) avatar.avatarGroup.rotation.y = station.rotationY;
    avatar.avatarGroup.userData = { roleId: station.baseRole, memberId: station.id };

    const bubble = createButtonLabel(
      'office-speech-bubble hidden',
      '',
      selectThisMember,
      [0, 1.5, 0],
      avatar.avatarGroup
    );

    scene.add(avatar.avatarGroup);
    baseClickableMeshes.push(avatar.avatarGroup);
    clickableMeshes.push(avatar.avatarGroup);

    campusStations.set(station.id, {
      id: station.id,
      baseRole: station.baseRole,
      deskRoot: builtDesk.deskRoot,
      avatarGroup: avatar.avatarGroup,
      headGroup: avatar.headGroup,
      leftArmPivot: avatar.leftArmPivot,
      rightArmPivot: avatar.rightArmPivot,
      screenMaterials: builtDesk.screenMaterials,
      lampShadeMaterial: builtDesk.lampShadeMaterial,
      ringMaterial: builtDesk.ringMaterial,
      ringMesh: builtDesk.ringMesh,
      bubbleElement: bubble.element,
      tagElement: tag.element,
      tagClickHandler: selectThisMember,
      bubbleClickHandler: selectThisMember,
      visualState: 'idle',
      baseY: 0.48,
    });
  }
}

export function applyStationStatusGlow(
  station: {
    ringMaterial: THREE.MeshBasicMaterial;
    lampShadeMaterial: THREE.MeshStandardMaterial;
    screenMaterials: THREE.MeshStandardMaterial[];
    tagElement: HTMLButtonElement;
    bubbleElement: HTMLButtonElement;
  },
  state: AgentVisualState,
  bubbleText: string | null,
  lampActiveIntensity = 0.9
): void {
  const stateMeta = VISUAL_STATE_COLORS[state];
  station.ringMaterial.color.set(stateMeta.color);
  station.lampShadeMaterial.emissive.set(stateMeta.color);
  station.lampShadeMaterial.emissiveIntensity = state === 'idle' ? 0.2 : lampActiveIntensity;
  for (const mat of station.screenMaterials) {
    mat.emissive.set(stateMeta.color);
    mat.emissiveIntensity = state === 'idle' ? 0.22 : 0.72;
  }
  station.tagElement.dataset.state = state;
  if (bubbleText) {
    station.bubbleElement.textContent = bubbleText;
    station.bubbleElement.dataset.state = state;
    station.bubbleElement.classList.remove('hidden');
  } else {
    station.bubbleElement.textContent = '';
    station.bubbleElement.classList.add('hidden');
  }
}

export function animateAvatarPose(
  rig: {
    avatarGroup: THREE.Group;
    headGroup: THREE.Group;
    leftArmPivot: THREE.Group;
    rightArmPivot: THREE.Group;
    leftLegPivot?: THREE.Group;
    rightLegPivot?: THREE.Group;
    baseY: number;
  },
  state: AgentVisualState,
  elapsed: number,
  options?: { variant?: 'core' | 'sub' | 'campus'; inMeeting?: boolean; isSpeaking?: boolean }
): void {
  const variant = options?.variant ?? 'core';
  if (rig.leftLegPivot) rig.leftLegPivot.rotation.x = 0;
  if (rig.rightLegPivot) rig.rightLegPivot.rotation.x = 0;

  if (variant === 'core' && options?.inMeeting) {
    if (options.isSpeaking) {
      rig.avatarGroup.position.y = rig.baseY + Math.abs(Math.sin(elapsed * 5)) * 0.04;
      rig.leftArmPivot.rotation.x = -0.5 + Math.sin(elapsed * 8) * 0.25;
      rig.rightArmPivot.rotation.x = -0.5 - Math.sin(elapsed * 8) * 0.25;
      rig.headGroup.rotation.y = Math.sin(elapsed * 3.2) * 0.16;
    } else {
      rig.avatarGroup.position.y = rig.baseY + Math.sin(elapsed * 1.8) * 0.01;
      rig.leftArmPivot.rotation.x = 0;
      rig.rightArmPivot.rotation.x = 0;
      rig.headGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.08;
    }
    return;
  }

  if (variant === 'sub') {
    if (state === 'working' || state === 'rework') {
      rig.avatarGroup.position.y = rig.baseY + Math.sin(elapsed * 5.2) * 0.02;
      rig.leftArmPivot.rotation.x = Math.sin(elapsed * 14) * 0.18;
      rig.rightArmPivot.rotation.x = Math.cos(elapsed * 14) * 0.18;
      rig.headGroup.rotation.y = Math.sin(elapsed * 2.2) * 0.12;
    } else if (state === 'meeting') {
      rig.avatarGroup.position.y = rig.baseY + Math.sin(elapsed * 2.0) * 0.012;
      rig.leftArmPivot.rotation.x = 0;
      rig.rightArmPivot.rotation.x = 0;
      rig.headGroup.rotation.y = Math.sin(elapsed * 1.4) * 0.1;
    } else {
      rig.avatarGroup.position.y = rig.baseY + Math.sin(elapsed * 1.5) * 0.008;
      rig.leftArmPivot.rotation.x = 0;
      rig.rightArmPivot.rotation.x = 0;
      rig.headGroup.rotation.y = 0;
    }
    return;
  }

  if (variant === 'campus' && (state === 'working' || state === 'meeting')) {
    rig.avatarGroup.position.y = rig.baseY + Math.sin(elapsed * 4.5) * 0.02;
    rig.leftArmPivot.rotation.x = Math.sin(elapsed * 11) * 0.16;
    rig.rightArmPivot.rotation.x = Math.cos(elapsed * 11) * 0.16;
    rig.headGroup.rotation.y = Math.sin(elapsed * 2.0) * 0.12;
    return;
  }

  if (state === 'working' || state === 'rework') {
    rig.avatarGroup.position.y = rig.baseY + Math.sin(elapsed * 5.2) * 0.025;
    rig.leftArmPivot.rotation.x = Math.sin(elapsed * 14) * 0.2;
    rig.rightArmPivot.rotation.x = Math.cos(elapsed * 14) * 0.2;
    rig.headGroup.rotation.y = Math.sin(elapsed * 2.4) * 0.14;
  } else if (state === 'waiting_gate' || state === 'escalated') {
    const pulseSpeed = state === 'escalated' ? 8 : 4;
    rig.avatarGroup.position.y = rig.baseY + Math.abs(Math.sin(elapsed * pulseSpeed)) * 0.07;
    rig.leftArmPivot.rotation.x = -0.75 + Math.sin(elapsed * 6) * 0.15;
    rig.rightArmPivot.rotation.x = -0.75 - Math.sin(elapsed * 6) * 0.15;
    rig.headGroup.rotation.y = Math.sin(elapsed * 3) * 0.2;
  } else if (state === 'done') {
    rig.avatarGroup.position.y = rig.baseY + Math.abs(Math.sin(elapsed * 3.5)) * 0.06;
    rig.leftArmPivot.rotation.x = -1.2;
    rig.rightArmPivot.rotation.x = -1.2;
    rig.headGroup.rotation.y = 0;
  } else {
    rig.avatarGroup.position.y = rig.baseY + Math.sin(elapsed * (variant === 'campus' ? 1.4 : 1.5)) * (variant === 'campus' ? 0.008 : 0.01);
    rig.leftArmPivot.rotation.x = 0;
    rig.rightArmPivot.rotation.x = 0;
    rig.headGroup.rotation.y = variant === 'campus' ? 0 : Math.sin(elapsed * 0.8) * 0.05;
  }
}

export type { TaskSnapshot };
