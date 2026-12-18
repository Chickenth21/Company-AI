import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  CSS2DObject,
  CSS2DRenderer,
} from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type {
  AgentRoleId,
  AgentVisualState,
  CameraPresetId,
  TaskSnapshot,
} from '../types/office';
import {
  CAMPUS_CAMERA_ZONES,
  CAMPUS_ROLE_STATIONS,
  CAMPUS_WING_ROOMS,
  type CampusRoleStationMeta,
  type CampusZoneId,
  type DeskPropKind,
  deriveCampusMemberState,
  getCampusCameraForMember,
  safeDeriveActiveOrgMemberIds,
} from './campusLayout';
import {
  CAMERA_PRESETS,
  MEETING_CAMERA_TARGET,
  MEETING_CENTER_3D,
  MEETING_SEATS,
  OFFICE_ROOMS,
  ROLE_BY_ID,
  ROLE_STATIONS,
  VISUAL_STATE_COLORS,
  getRoleVisualState,
  getSpeechBubbleText,
  getWalkingWaypoints,
} from './officeLayout';
import {
  type ProceduralDioramaPool,
  createProceduralDioramaPool,
} from './proceduralDiorama';
import { deriveExtendedStaff } from './staffRoster';

type AvatarLocation =
  | 'home'
  | 'walking_to_meeting'
  | 'in_meeting'
  | 'walking_home';

interface StationObjects {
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

interface CampusStationObjects {
  id: string;
  meta: CampusRoleStationMeta;
  deskRoot: THREE.Group;
  avatarGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  screenMaterials: THREE.MeshStandardMaterial[];
  lampShadeMaterial: THREE.MeshStandardMaterial;
  ringMaterial: THREE.MeshBasicMaterial;
  ringMesh: THREE.Mesh;
  tagElement: HTMLButtonElement;
  bubbleElement: HTMLButtonElement;
  tagClickHandler: (e: Event) => void;
  bubbleClickHandler: (e: Event) => void;
  visualState: AgentVisualState;
  baseY: number;
}

interface SubAvatarObjects {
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

const SUB_AVATAR_CONFIGS: ReadonlyArray<{
  id: string;
  baseRole: AgentRoleId;
  label: string;
  accentHex: string;
  homePos: [number, number, number];
  meetingPos?: [number, number, number];
  hairStyle: number;
}> = [
  {
    id: 'architect-a',
    baseRole: 'architect',
    label: 'Architect A',
    accentHex: '#7c3aed',
    homePos: [-8.35, 0.42, 4.75],
    meetingPos: [8.75, 0.42, -6.75],
    hairStyle: 2,
  },
  {
    id: 'architect-b',
    baseRole: 'architect',
    label: 'Architect B',
    accentHex: '#6d28d9',
    homePos: [-5.85, 0.42, 4.75],
    meetingPos: [9.9, 0.42, -4.9],
    hairStyle: 3,
  },
  {
    id: 'dev-1',
    baseRole: 'dev',
    label: 'Dev 1',
    accentHex: '#0284c7',
    homePos: [-1.65, 0.42, 2.85],
    hairStyle: 0,
  },
  {
    id: 'dev-2',
    baseRole: 'dev',
    label: 'Dev 2',
    accentHex: '#0369a1',
    homePos: [0, 0.42, 4.65],
    hairStyle: 1,
  },
  {
    id: 'dev-3',
    baseRole: 'dev',
    label: 'Dev 3',
    accentHex: '#0ea5e9',
    homePos: [1.65, 0.42, 2.85],
    hairStyle: 4,
  },
  {
    id: 'reviewer-1',
    baseRole: 'reviewer',
    label: 'Reviewer ①',
    accentHex: '#d97706',
    homePos: [5.75, 0.42, 1.3],
    hairStyle: 0,
  },
  {
    id: 'reviewer-2',
    baseRole: 'reviewer',
    label: 'Reviewer ②',
    accentHex: '#b45309',
    homePos: [8.45, 0.42, 1.3],
    hairStyle: 3,
  },
  {
    id: 'reviewer-3',
    baseRole: 'reviewer',
    label: 'Reviewer ③',
    accentHex: '#f59e0b',
    homePos: [7.1, 0.42, 2.95],
    hairStyle: 1,
  },
];

interface OfficeEngineOptions {
  container: HTMLElement;
  onSelectRole: (roleId: AgentRoleId) => void;
  onUserCameraControl: () => void;
  onSelectMember?: (memberId: string, baseRole: AgentRoleId) => void;
}

const CORE_ROLE_VISUAL: Record<
  AgentRoleId,
  {
    hairHex: string;
    skinHex: string;
    hairStyle: number;
    screenCell: number;
    propKind: DeskPropKind;
  }
> = {
  ceo: {
    hairHex: '#334155',
    skinHex: '#fed7aa',
    hairStyle: 0,
    screenCell: 0,
    propKind: 'ceo',
  },
  ba: {
    hairHex: '#451a03',
    skinHex: '#fde68a',
    hairStyle: 3,
    screenCell: 1,
    propKind: 'ba',
  },
  architect: {
    hairHex: '#1e293b',
    skinHex: '#fed7aa',
    hairStyle: 2,
    screenCell: 2,
    propKind: 'architect',
  },
  dev: {
    hairHex: '#0f172a',
    skinHex: '#fde68a',
    hairStyle: 1,
    screenCell: 3,
    propKind: 'dev',
  },
  reviewer: {
    hairHex: '#78350f',
    skinHex: '#fed7aa',
    hairStyle: 4,
    screenCell: 4,
    propKind: 'reviewer',
  },
  tester: {
    hairHex: '#3b0764',
    skinHex: '#fde68a',
    hairStyle: 5,
    screenCell: 4,
    propKind: 'tester',
  },
};

const WALK_SPEED = 4.2;
const HOVER_RAYCAST_THROTTLE_MS = 32;
const IDLE_COOLDOWN_MS = 1200;
const IDLE_RENDER_INTERVAL_MS = 200;
const CAM_EPSILON = 1e-3;

export class OfficeEngine {
  private readonly container: HTMLElement;
  private readonly onSelectRole: (roleId: AgentRoleId) => void;
  private readonly onUserCameraControl: () => void;
  private readonly onSelectMember?: (
    memberId: string,
    baseRole: AgentRoleId
  ) => void;

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly labelRenderer: CSS2DRenderer;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private readonly dioramaPool: ProceduralDioramaPool;
  private readonly stations = new Map<AgentRoleId, StationObjects>();
  private readonly campusStations = new Map<string, CampusStationObjects>();
  private readonly subAvatars = new Map<string, SubAvatarObjects>();
  private readonly baseClickableMeshes: THREE.Object3D[] = [];
  private readonly clickableMeshes: THREE.Object3D[] = [];
  private meetingLampMat: THREE.MeshStandardMaterial | null = null;

  private readonly sharedGlassFrameMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    metalness: 0.42,
    roughness: 0.44,
  });
  private readonly sharedGlassMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.24,
    roughness: 0.15,
    metalness: 0.1,
  });
  private readonly sharedPotMat = new THREE.MeshStandardMaterial({
    color: '#c26d3a',
    roughness: 0.78,
  });
  private readonly sharedCanopyMainMat = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    roughness: 0.68,
  });
  private readonly sharedCanopyTopMat = new THREE.MeshStandardMaterial({
    color: '#4ade80',
    roughness: 0.65,
  });
  private readonly sharedPotGeo = new THREE.CylinderGeometry(0.28, 0.21, 0.42, 16);
  private readonly sharedCanopyMainGeo = new THREE.DodecahedronGeometry(0.42, 1);
  private readonly sharedCanopyTopGeo = new THREE.DodecahedronGeometry(0.28, 1);

  private readonly sharedRugGeo = new THREE.CylinderGeometry(1.38, 1.42, 0.03, 32);
  private readonly sharedRugMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.92,
  });
  private readonly sharedRingGeo = new THREE.RingGeometry(1.18, 1.34, 36);
  private readonly sharedCampusRingGeo = new THREE.RingGeometry(0.92, 1.06, 32);
  private readonly sharedSubRingGeo = new THREE.RingGeometry(0.42, 0.52, 24);

  private resizeObserver: ResizeObserver | null = null;
  private animationFrameId: number | null = null;
  private clock = new THREE.Clock();
  private elapsedTime = 0;

  private selectedRole: AgentRoleId = 'ceo';
  private selectedMemberId: string | null = null;
  private speakerRole: AgentRoleId | null = null;
  private lastTaskSlug: string | null = null;
  private lastAutoFollowKey: string | null = null;

  private cachedRect: DOMRect | null = null;
  private lastHoverRaycastAt = 0;
  private lastCamX = Number.NaN;
  private lastCamY = Number.NaN;
  private lastCamZ = Number.NaN;
  private lastTargetX = Number.NaN;
  private lastTargetY = Number.NaN;
  private lastTargetZ = Number.NaN;
  private lastInteractionAt = performance.now();
  private lastRenderAt = 0;
  private forceRenderNextFrame = true;
  private labelsDirty = true;

  private cameraTargetPos: THREE.Vector3 | null = null;
  private cameraTargetLook: THREE.Vector3 | null = null;
  private pointerDownPos: { x: number; y: number } | null = null;
  private disposed = false;

  constructor(options: OfficeEngineOptions) {
    this.container = options.container;
    this.onSelectRole = options.onSelectRole;
    this.onUserCameraControl = options.onUserCameraControl;
    this.onSelectMember = options.onSelectMember;

    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#e7eef7');
    this.scene.fog = new THREE.Fog('#e7eef7', 42, 90);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 160);
    const initialPreset = CAMERA_PRESETS[0];
    this.camera.position.set(...initialPreset.position);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(width, height);
    this.labelRenderer.domElement.className = 'office-css2d-layer';
    this.container.appendChild(this.labelRenderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2.15;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 46;
    this.controls.target.set(...initialPreset.target);

    this.controls.addEventListener('start', this.handleControlsStart);
    this.controls.addEventListener('change', this.handleControlsChange);
    this.controls.addEventListener('end', this.handleControlsEnd);

    this.dioramaPool = createProceduralDioramaPool();

    this.buildLights();
    this.buildOfficeEnvironment();
    this.buildStations();
    this.buildCampusStations();
    this.buildSubAvatars();

    this.cachedRect = this.renderer.domElement.getBoundingClientRect();

    this.renderer.domElement.addEventListener(
      'pointerdown',
      this.handlePointerDown
    );
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener(
      'pointermove',
      this.handlePointerMove
    );
    this.renderer.domElement.addEventListener(
      'pointerleave',
      this.handlePointerLeave
    );
    this.renderer.domElement.addEventListener(
      'pointercancel',
      this.handlePointerCancel
    );
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, {
      passive: true,
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.handleResize();
      });
      this.resizeObserver.observe(this.container);
    }

    this.animate();
  }

  private markInteraction(): void {
    this.lastInteractionAt = performance.now();
    this.forceRenderNextFrame = true;
  }

  private handleVisibilityChange = (): void => {
    if (this.disposed) return;
    if (document.hidden) {
      if (this.animationFrameId !== null) {
        cancelAnimationFrame(this.animationFrameId);
        this.animationFrameId = null;
      }
    } else if (this.animationFrameId === null) {
      this.clock.getDelta();
      this.labelsDirty = true;
      this.markInteraction();
      this.animate();
    }
  };

  private handleControlsStart = (): void => {
    this.cameraTargetPos = null;
    this.cameraTargetLook = null;
    this.markInteraction();
    this.onUserCameraControl();
  };

  private handleControlsChange = (): void => {
    this.markInteraction();
  };

  private handleControlsEnd = (): void => {
    this.markInteraction();
  };

  private handleWheel = (): void => {
    this.markInteraction();
  };

  private handlePointerDown = (event: PointerEvent): void => {
    this.pointerDownPos = { x: event.clientX, y: event.clientY };
    this.markInteraction();
  };

  private raycastClickableMeshes(): THREE.Intersection[] {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets = this.clickableMeshes.filter((obj) => obj.visible);
    return this.raycaster.intersectObjects(targets, true);
  }

  private syncClickableMeshes(): void {
    this.clickableMeshes.length = 0;
    this.clickableMeshes.push(...this.baseClickableMeshes);
    for (const sub of this.subAvatars.values()) {
      if (sub.avatarGroup.visible) {
        this.clickableMeshes.push(sub.avatarGroup);
      }
    }
  }

  private handlePointerUp = (event: PointerEvent): void => {
    if (!this.pointerDownPos) return;
    const dist = Math.hypot(
      event.clientX - this.pointerDownPos.x,
      event.clientY - this.pointerDownPos.y
    );
    this.pointerDownPos = null;
    if (dist > 6) return;

    const rect =
      this.cachedRect ?? this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    const hits = this.raycastClickableMeshes();
    if (hits.length > 0) {
      const hitTarget = this.findHitTargetFromObject(hits[0].object);
      if (hitTarget) {
        if (hitTarget.memberId && this.onSelectMember) {
          this.onSelectMember(hitTarget.memberId, hitTarget.roleId);
        } else {
          this.onSelectRole(hitTarget.roleId);
        }
      }
    }
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (this.pointerDownPos !== null) return;
    const now = performance.now();
    if (now - this.lastHoverRaycastAt < HOVER_RAYCAST_THROTTLE_MS) return;
    this.lastHoverRaycastAt = now;

    const rect =
      this.cachedRect ?? this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    const hits = this.raycastClickableMeshes();
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private handlePointerLeave = (): void => {
    this.pointerDownPos = null;
    this.renderer.domElement.style.cursor = 'default';
  };

  private handlePointerCancel = (): void => {
    this.pointerDownPos = null;
    this.renderer.domElement.style.cursor = 'default';
  };

  private findHitTargetFromObject(
    obj: THREE.Object3D
  ): { roleId: AgentRoleId; memberId?: string } | null {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData?.roleId) {
        return {
          roleId: cur.userData.roleId as AgentRoleId,
          memberId: cur.userData.memberId as string | undefined,
        };
      }
      cur = cur.parent;
    }
    return null;
  }

  private buildLights(): void {
    const hemi = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.18);
    hemi.position.set(0, 20, 0);
    this.scene.add(hemi);

    // AUD-07: DUY NHẤT 1 DirectionalLight castShadow = true phủ toàn Campus
    const keyLight = new THREE.DirectionalLight('#fff9f0', 1.25);
    keyLight.position.set(12, 22, 14);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 64;
    keyLight.shadow.camera.left = -20;
    keyLight.shadow.camera.right = 20;
    keyLight.shadow.camera.top = 16;
    keyLight.shadow.camera.bottom = -16;
    keyLight.shadow.bias = -0.0006;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#dbeafe', 0.48);
    rimLight.position.set(-16, 11, -14);
    rimLight.castShadow = false;
    this.scene.add(rimLight);
  }

  private addGlassPartition(
    x: number,
    z: number,
    width: number,
    depth: number,
    height = 1.65
  ): void {
    const panel = new THREE.Mesh(
      new RoundedBoxGeometry(width, height, depth, 2, 0.02),
      this.sharedGlassMat
    );
    panel.position.set(x, height / 2 + 0.04, z);
    this.scene.add(panel);

    const bottomRail = new THREE.Mesh(
      new RoundedBoxGeometry(width + 0.04, 0.08, depth + 0.04, 2, 0.02),
      this.sharedGlassFrameMat
    );
    bottomRail.position.set(x, 0.06, z);
    this.scene.add(bottomRail);

    const topRail = new THREE.Mesh(
      new RoundedBoxGeometry(width + 0.04, 0.06, depth + 0.04, 2, 0.02),
      this.sharedGlassFrameMat
    );
    topRail.position.set(x, height + 0.05, z);
    this.scene.add(topRail);

    // Khung mullions đứng mảnh cho cảm giác kiến trúc
    const span = Math.max(width, depth);
    if (span >= 2.2) {
      const mullionGeo = new RoundedBoxGeometry(0.05, height, 0.05, 1, 0.01);
      const count = Math.floor(span / 1.8);
      for (let i = 1; i <= count; i += 1) {
        const offset = -span / 2 + (span * i) / (count + 1);
        const mullion = new THREE.Mesh(mullionGeo, this.sharedGlassFrameMat);
        if (width >= depth) {
          mullion.position.set(x + offset, height / 2 + 0.04, z);
        } else {
          mullion.position.set(x, height / 2 + 0.04, z + offset);
        }
        this.scene.add(mullion);
      }
    }
  }

  private addRoundedPlant(x: number, z: number, scale = 1): void {
    const pot = new THREE.Mesh(this.sharedPotGeo, this.sharedPotMat);
    pot.scale.setScalar(scale);
    pot.position.set(x, 0.21 * scale, z);
    pot.castShadow = true;
    pot.receiveShadow = true;
    this.scene.add(pot);

    const mainCanopy = new THREE.Mesh(
      this.sharedCanopyMainGeo,
      this.sharedCanopyMainMat
    );
    mainCanopy.scale.setScalar(scale);
    mainCanopy.position.set(x, 0.68 * scale, z);
    mainCanopy.castShadow = true;
    this.scene.add(mainCanopy);

    const topCanopy = new THREE.Mesh(
      this.sharedCanopyTopGeo,
      this.sharedCanopyTopMat
    );
    topCanopy.scale.setScalar(scale);
    topCanopy.position.set(x + 0.14 * scale, 0.96 * scale, z - 0.08 * scale);
    topCanopy.castShadow = true;
    this.scene.add(topCanopy);
  }

  private getFloorMaterialForRoom(
    kind: 'wood' | 'terrazzo' | 'carpet' | 'tech_ops',
    tintHex: string
  ): THREE.MeshStandardMaterial {
    const texMap = {
      wood: this.dioramaPool.textures.woodFloorTex,
      terrazzo: this.dioramaPool.textures.terrazzoFloorTex,
      carpet: this.dioramaPool.textures.carpetGridTex,
      tech_ops: this.dioramaPool.textures.techOpsFloorTex,
    };
    return new THREE.MeshStandardMaterial({
      map: texMap[kind],
      color: tintHex,
      roughness: kind === 'terrazzo' ? 0.62 : 0.85,
      metalness: kind === 'tech_ops' ? 0.12 : 0.02,
    });
  }

  private buildOfficeEnvironment(): void {
    const { textures } = this.dioramaPool;

    // 1. Hệ bệ sàn Cutaway Diorama hình chữ L (Trung tâm + Cánh Bắc + Cánh Tây)
    const slabMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.9,
      metalness: 0.04,
    });
    const plinthTrimMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.72,
      metalness: 0.2,
    });

    const centralSlab = new THREE.Mesh(
      new RoundedBoxGeometry(22.4, 0.45, 16.4, 3, 0.12),
      slabMat
    );
    centralSlab.position.set(0, -0.225, 0.1);
    centralSlab.receiveShadow = true;
    this.scene.add(centralSlab);

    const centralPlinth = new THREE.Mesh(
      new RoundedBoxGeometry(22.6, 0.16, 16.6, 2, 0.05),
      plinthTrimMat
    );
    centralPlinth.position.set(0, -0.44, 0.1);
    this.scene.add(centralPlinth);

    const northWingSlab = new THREE.Mesh(
      new RoundedBoxGeometry(22.2, 0.45, 6.4, 3, 0.12),
      slabMat
    );
    northWingSlab.position.set(0, -0.225, -11.3);
    northWingSlab.receiveShadow = true;
    this.scene.add(northWingSlab);

    const northPlinth = new THREE.Mesh(
      new RoundedBoxGeometry(22.4, 0.16, 6.6, 2, 0.05),
      plinthTrimMat
    );
    northPlinth.position.set(0, -0.44, -11.3);
    this.scene.add(northPlinth);

    const westWingSlab = new THREE.Mesh(
      new RoundedBoxGeometry(6.8, 0.45, 13.0, 3, 0.12),
      slabMat
    );
    westWingSlab.position.set(-14.3, -0.225, -1.2);
    westWingSlab.receiveShadow = true;
    this.scene.add(westWingSlab);

    const westPlinth = new THREE.Mesh(
      new RoundedBoxGeometry(7.0, 0.16, 13.2, 2, 0.05),
      plinthTrimMat
    );
    westPlinth.position.set(-14.3, -0.44, -1.2);
    this.scene.add(westPlinth);

    // Sàn hành lang kết nối trung tâm & các cánh mở rộng
    const hallwayMat = new THREE.MeshStandardMaterial({
      map: textures.terrazzoFloorTex,
      color: '#e2e8f0',
      roughness: 0.82,
    });
    const hallwayFloor = new THREE.Mesh(
      new RoundedBoxGeometry(21.2, 0.05, 1.85, 2, 0.04),
      hallwayMat
    );
    hallwayFloor.position.set(0, 0.025, -1.25);
    hallwayFloor.receiveShadow = true;
    this.scene.add(hallwayFloor);

    const westBridge = new THREE.Mesh(
      new RoundedBoxGeometry(1.4, 0.05, 2.6, 2, 0.03),
      hallwayMat
    );
    westBridge.position.set(-11.0, 0.025, -1.25);
    westBridge.receiveShadow = true;
    this.scene.add(westBridge);

    // 2. Tường hậu Diorama phía Bắc (z = -14.35) & phía Tây (x = -17.55)
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.85,
    });
    const northBackWall = new THREE.Mesh(
      new RoundedBoxGeometry(28.8, 3.25, 0.28, 2, 0.06),
      wallMat
    );
    northBackWall.position.set(-3.2, 1.62, -14.35);
    northBackWall.receiveShadow = true;
    this.scene.add(northBackWall);

    const westBackWall = new THREE.Mesh(
      new RoundedBoxGeometry(0.28, 3.05, 13.0, 2, 0.06),
      wallMat
    );
    westBackWall.position.set(-17.55, 1.52, -1.2);
    westBackWall.receiveShadow = true;
    this.scene.add(westBackWall);

    // InstancedMesh lam gỗ ốp tường kiến trúc (tường Bắc + tường Tây)
    const slatGeo = new RoundedBoxGeometry(0.11, 2.75, 0.07, 1, 0.015);
    const slatMat = new THREE.MeshStandardMaterial({
      color: '#b47844',
      roughness: 0.65,
    });
    const northSlatPositions: number[] = [];
    for (let sx = -10.4; sx <= 10.4; sx += 0.36) {
      if (Math.abs(sx) < 3.1) continue; // chừa khung biển HQ ở giữa
      northSlatPositions.push(sx);
    }
    const northSlats = new THREE.InstancedMesh(
      slatGeo,
      slatMat,
      northSlatPositions.length
    );
    const slatDummy = new THREE.Object3D();
    northSlatPositions.forEach((sx, idx) => {
      slatDummy.position.set(sx, 1.5, -14.18);
      slatDummy.rotation.set(0, 0, 0);
      slatDummy.updateMatrix();
      northSlats.setMatrixAt(idx, slatDummy.matrix);
    });
    northSlats.instanceMatrix.needsUpdate = true;
    this.scene.add(northSlats);

    // Hệ cửa sổ khung mảnh trên tường hậu Bắc & tường Tây
    for (const wx of [-7.4, 7.2]) {
      const winFrame = new THREE.Mesh(
        new RoundedBoxGeometry(2.8, 1.35, 0.1, 2, 0.02),
        this.sharedGlassFrameMat
      );
      winFrame.position.set(wx, 1.85, -14.15);
      this.scene.add(winFrame);

      const winPane = new THREE.Mesh(
        new THREE.PlaneGeometry(2.58, 1.15),
        this.sharedGlassMat
      );
      winPane.position.set(wx, 1.85, -14.08);
      this.scene.add(winPane);
    }

    // Biển hiệu HQ nổi bật tại trung tâm tường hậu
    const hqSignFrame = new THREE.Mesh(
      new RoundedBoxGeometry(5.6, 1.35, 0.12, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 })
    );
    hqSignFrame.position.set(0, 2.2, -14.12);
    this.scene.add(hqSignFrame);

    const hqSignFace = new THREE.Mesh(
      new THREE.PlaneGeometry(5.35, 1.18),
      new THREE.MeshStandardMaterial({
        map: textures.hqSignTex,
        roughness: 0.35,
      })
    );
    hqSignFace.position.set(0, 2.2, -14.04);
    this.scene.add(hqSignFace);

    // 3. Hạ vách hậu vùng lõi z = -7.8 thành vách kính mullions cao 1.45m (chừa cửa sang 2 cánh Bắc)
    this.addGlassPartition(-9.2, -7.8, 2.6, 0.07, 1.45);
    this.addGlassPartition(-1.2, -7.8, 5.2, 0.07, 1.45);
    this.addGlassPartition(2.8, -7.8, 1.8, 0.07, 1.45);
    this.addGlassPartition(8.8, -7.8, 3.2, 0.07, 1.45);

    // 4. 5 Phòng lõi (kế thừa 100% OFFICE_ROOMS từ officeLayout.ts) với 4 texture sàn
    const coreFloorKinds: Record<
      string,
      'wood' | 'terrazzo' | 'carpet' | 'tech_ops'
    > = {
      executive: 'wood',
      meeting_room: 'terrazzo',
      product_arch: 'carpet',
      engineering: 'carpet',
      qa_review: 'carpet',
    };

    for (const room of OFFICE_ROOMS) {
      const floorKind = coreFloorKinds[room.id] ?? 'carpet';
      const roomFloor = new THREE.Mesh(
        new RoundedBoxGeometry(room.size3D[0], 0.06, room.size3D[1], 3, 0.06),
        this.getFloorMaterialForRoom(floorKind, room.floorHex)
      );
      roomFloor.position.set(room.center3D[0], 0.03, room.center3D[1]);
      roomFloor.receiveShadow = true;
      this.scene.add(roomFloor);

      const roomBadge = document.createElement('div');
      roomBadge.className = 'office-room-badge';
      roomBadge.textContent = room.name;
      roomBadge.style.borderColor = room.accentHex;
      const roomObj = new CSS2DObject(roomBadge);
      roomObj.position.set(...room.badge3D);
      this.scene.add(roomObj);
    }

    // 5. 3 Phòng cánh mở rộng (CAMPUS_WING_ROOMS)
    for (const wing of CAMPUS_WING_ROOMS) {
      const wingFloor = new THREE.Mesh(
        new RoundedBoxGeometry(wing.size3D[0], 0.06, wing.size3D[1], 3, 0.06),
        this.getFloorMaterialForRoom(wing.floorKind, wing.floorHex)
      );
      wingFloor.position.set(wing.center3D[0], 0.03, wing.center3D[1]);
      wingFloor.receiveShadow = true;
      this.scene.add(wingFloor);

      const wingBadge = document.createElement('div');
      wingBadge.className = 'office-room-badge';
      wingBadge.dataset.department = wing.department;
      wingBadge.textContent = wing.name;
      wingBadge.style.borderColor = wing.accentHex;
      const badgeObj = new CSS2DObject(wingBadge);
      badgeObj.position.set(...wing.badge3D);
      this.scene.add(badgeObj);
    }

    // Vách kính giữa 2 cánh Bắc (x = 0) & cánh Tây (x = -11.05 chừa lối đi)
    this.addGlassPartition(0, -11.2, 0.07, 5.4, 1.55);
    this.addGlassPartition(-11.05, -5.2, 0.07, 4.4, 1.55);
    this.addGlassPartition(-11.05, 2.4, 0.07, 4.4, 1.55);

    // Vách kính ngăn 3 phòng dưới theo chiều dọc
    this.addGlassPartition(-3.4, 3.5, 0.07, 7.4, 1.55);
    this.addGlassPartition(3.4, 3.5, 0.07, 7.4, 1.55);

    // Vách kính dọc hành lang z = -0.4 (chừa cửa tại x = -5.8, x = 0, x = 5.8)
    this.addGlassPartition(-8.6, -0.4, 3.8, 0.07, 1.45);
    this.addGlassPartition(-4.1, -0.4, 1.4, 0.07, 1.45);
    this.addGlassPartition(-2.1, -0.4, 2.2, 0.07, 1.45);
    this.addGlassPartition(2.1, -0.4, 2.2, 0.07, 1.45);
    this.addGlassPartition(4.1, -0.4, 1.4, 0.07, 1.45);
    this.addGlassPartition(8.6, -0.4, 3.8, 0.07, 1.45);

    // Vách kính Phòng Giám Đốc & Phòng Họp
    this.addGlassPartition(-3.0, -2.1, 3.8, 0.07, 1.55);
    this.addGlassPartition(3.0, -2.1, 3.8, 0.07, 1.55);
    this.addGlassPartition(-5.0, -4.85, 0.07, 5.4, 1.55);
    this.addGlassPartition(5.0, -4.85, 0.07, 5.4, 1.55);
    this.addGlassPartition(5.8, -2.1, 1.3, 0.07, 1.55);
    this.addGlassPartition(9.95, -2.1, 1.1, 0.07, 1.55);
    this.addGlassPartition(10.5, -4.85, 0.07, 5.4, 1.55);

    // 6. Nội thất Phòng Họp (7.9, -4.9)
    const meetTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1.02, 1.02, 0.09, 32),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42 })
    );
    meetTop.position.set(MEETING_CENTER_3D[0], 0.72, MEETING_CENTER_3D[2]);
    meetTop.castShadow = true;
    meetTop.receiveShadow = true;
    this.scene.add(meetTop);

    const meetPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.4, 0.7, 20),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.5 })
    );
    meetPedestal.position.set(MEETING_CENTER_3D[0], 0.35, MEETING_CENTER_3D[2]);
    this.scene.add(meetPedestal);

    this.meetingLampMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      emissive: new THREE.Color('#94a3b8'),
      emissiveIntensity: 0.25,
      roughness: 0.3,
    });
    const meetOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 18, 14),
      this.meetingLampMat
    );
    meetOrb.position.set(MEETING_CENTER_3D[0], 0.88, MEETING_CENTER_3D[2]);
    this.scene.add(meetOrb);

    const meetChairMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.65,
    });
    for (const station of ROLE_STATIONS) {
      const seat = MEETING_SEATS[station.id].seatPos;
      const chair = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.25, 0.42, 18),
        meetChairMat
      );
      chair.position.set(seat[0], 0.22, seat[2]);
      chair.castShadow = true;
      this.scene.add(chair);
    }

    // 7. Đạo cụ chuyên biệt từng phòng & 3 cánh mở rộng
    // 2 Tủ Server Rack 42U (InstancedMesh LED) tại Tech Ops Lab
    const rack1 = this.dioramaPool.buildServerRack42U();
    rack1.position.set(1.15, 0.05, -13.2);
    this.scene.add(rack1);

    const rack2 = this.dioramaPool.buildServerRack42U();
    rack2.position.set(9.45, 0.05, -13.2);
    this.scene.add(rack2);

    // Đèn Softbox & Tripod + Giá vẽ + Bảng Moodboard tại Studio Sáng Tạo
    const softbox = this.dioramaPool.buildSoftboxTripod();
    softbox.position.set(-16.5, 0.05, 3.6);
    softbox.rotation.y = 0.65;
    this.scene.add(softbox);

    const easel = this.dioramaPool.buildEasel();
    easel.position.set(-11.8, 0.05, -0.3);
    easel.rotation.y = -0.55;
    this.scene.add(easel);

    const moodboard = this.dioramaPool.buildWallBoard('moodboard', 2.4, 1.2);
    moodboard.position.set(-17.32, 1.55, -2.0);
    moodboard.rotation.y = Math.PI / 2;
    this.scene.add(moodboard);

    // Bảng KPI Funnel tại Phòng Kinh Doanh & Marketing
    const kpiBoard = this.dioramaPool.buildWallBoard('kpi', 3.0, 1.3);
    kpiBoard.position.set(-5.6, 1.65, -14.08);
    this.scene.add(kpiBoard);

    // Bảng chiến lược CEO & Kệ sách
    const ceoBoard = this.dioramaPool.buildWallBoard('strategy', 3.2, 1.25);
    ceoBoard.position.set(0, 1.45, -7.65);
    this.scene.add(ceoBoard);

    const shelfFrame = new THREE.Mesh(
      new RoundedBoxGeometry(1.8, 1.5, 0.45, 2, 0.04),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.72 })
    );
    shelfFrame.position.set(-3.7, 0.78, -7.3);
    shelfFrame.castShadow = true;
    this.scene.add(shelfFrame);

    // Bảng Kanban BA & Kiến trúc
    const kanbanBoard = new THREE.Mesh(
      new RoundedBoxGeometry(0.1, 1.3, 2.5, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45 })
    );
    kanbanBoard.position.set(-10.45, 1.4, 3.3);
    this.scene.add(kanbanBoard);

    ['#60a5fa', '#fbbf24', '#a78bfa'].forEach((hex, idx) => {
      const note = new THREE.Mesh(
        new RoundedBoxGeometry(0.05, 0.45, 0.52, 2, 0.015),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5 })
      );
      note.position.set(-10.38, 1.45, 2.5 + idx * 0.78);
      this.scene.add(note);
    });

    // Thùng PC Phòng Phát Triển
    const pcTower = new THREE.Mesh(
      new RoundedBoxGeometry(0.42, 0.75, 0.62, 3, 0.06),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45 })
    );
    pcTower.position.set(2.4, 0.42, 3.3);
    pcTower.castShadow = true;
    this.scene.add(pcTower);

    const pcLed = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.58, 12),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: new THREE.Color('#38bdf8'),
        emissiveIntensity: 1.1,
      })
    );
    pcLed.position.set(2.2, 0.42, 3.6);
    this.scene.add(pcLed);

    // Bảng Checklist QA Phòng Kiểm Định
    const qaBoard = new THREE.Mesh(
      new RoundedBoxGeometry(0.1, 1.3, 2.5, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45 })
    );
    qaBoard.position.set(10.45, 1.4, 3.3);
    this.scene.add(qaBoard);

    ['#22c55e', '#22c55e', '#f59e0b'].forEach((hex, idx) => {
      const strip = new THREE.Mesh(
        new RoundedBoxGeometry(0.05, 0.22, 1.6, 2, 0.015),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5 })
      );
      strip.position.set(10.38, 1.7 - idx * 0.34, 3.3);
      this.scene.add(strip);
    });

    // Sofa tiếp khách góc trên-trái phòng Giám đốc
    const sofaMat = new THREE.MeshStandardMaterial({
      color: '#0d9488',
      roughness: 0.75,
    });
    const sofaSeat = new THREE.Mesh(
      new RoundedBoxGeometry(2.4, 0.42, 0.95, 3, 0.1),
      sofaMat
    );
    sofaSeat.position.set(-7.9, 0.25, -5.9);
    sofaSeat.castShadow = true;
    this.scene.add(sofaSeat);

    const sofaBack = new THREE.Mesh(
      new RoundedBoxGeometry(2.4, 0.58, 0.28, 3, 0.08),
      sofaMat
    );
    sofaBack.position.set(-7.9, 0.58, -6.28);
    sofaBack.castShadow = true;
    this.scene.add(sofaBack);

    const coffeeTable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.65, 0.08, 24),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.55 })
    );
    coffeeTable.position.set(-7.9, 0.38, -4.5);
    coffeeTable.castShadow = true;
    this.scene.add(coffeeTable);

    // Cây xanh trang trí toàn Campus
    this.addRoundedPlant(-9.8, -6.7, 1.05);
    this.addRoundedPlant(9.8, -6.7, 0.95);
    this.addRoundedPlant(-9.8, 6.7, 0.9);
    this.addRoundedPlant(9.8, 6.7, 0.9);
    this.addRoundedPlant(-2.6, 6.7, 0.85);
    this.addRoundedPlant(-16.6, -6.5, 0.95);
    this.addRoundedPlant(-10.1, -13.2, 0.88);
  }

  private buildStations(): void {
    for (const station of ROLE_STATIONS) {
      const visualMeta = CORE_ROLE_VISUAL[station.id];
      const deskRoot = new THREE.Group();
      deskRoot.position.set(...station.position3D);
      deskRoot.userData = { roleId: station.id };

      const rug = new THREE.Mesh(this.sharedRugGeo, this.sharedRugMat);
      rug.position.set(0, 0.045, -0.05);
      rug.receiveShadow = true;
      deskRoot.add(rug);

      const ringMaterial = new THREE.MeshBasicMaterial({
        color: '#94a3b8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      });
      const ringMesh = new THREE.Mesh(this.sharedRingGeo, ringMaterial);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(0, 0.068, -0.05);
      deskRoot.add(ringMesh);

      const builtDesk = this.dioramaPool.buildStationDesk(
        visualMeta.propKind,
        station.accentHex,
        visualMeta.screenCell
      );
      deskRoot.add(builtDesk.deskGroup);

      const tagElement = document.createElement('button');
      tagElement.type = 'button';
      tagElement.className = 'office-role-tag';
      tagElement.textContent = station.shortLabel;
      const tagClickHandler = (e: Event): void => {
        e.stopPropagation();
        this.onSelectRole(station.id);
      };
      tagElement.addEventListener('click', tagClickHandler);
      const tagObj = new CSS2DObject(tagElement);
      tagObj.position.set(0, 0.14, 1.05);
      deskRoot.add(tagObj);

      this.scene.add(deskRoot);
      this.baseClickableMeshes.push(deskRoot);
      this.clickableMeshes.push(deskRoot);

      const avatar = this.dioramaPool.buildAvatarMeshes({
        roleId: station.id,
        accentHex: station.accentHex,
        hairHex: visualMeta.hairHex,
        skinHex: visualMeta.skinHex,
        hairStyle: visualMeta.hairStyle,
        includeHeadphones: station.id === 'dev',
        hasGlasses: station.id === 'architect' || station.id === 'reviewer',
        hasTie: station.id === 'ceo',
      });
      avatar.avatarGroup.position.set(
        station.position3D[0],
        0.48,
        station.position3D[2] - 0.48
      );
      avatar.avatarGroup.userData = { roleId: station.id };

      const bubbleElement = document.createElement('button');
      bubbleElement.type = 'button';
      bubbleElement.className = 'office-speech-bubble hidden';
      const bubbleClickHandler = (e: Event): void => {
        e.stopPropagation();
        this.onSelectRole(station.id);
      };
      bubbleElement.addEventListener('click', bubbleClickHandler);
      const bubbleObj = new CSS2DObject(bubbleElement);
      bubbleObj.position.set(0, 1.55, 0);
      avatar.avatarGroup.add(bubbleObj);

      this.scene.add(avatar.avatarGroup);
      this.baseClickableMeshes.push(avatar.avatarGroup);
      this.clickableMeshes.push(avatar.avatarGroup);

      this.stations.set(station.id, {
        roleId: station.id,
        deskRoot,
        avatarGroup: avatar.avatarGroup,
        headGroup: avatar.headGroup,
        leftArmPivot: avatar.leftArmPivot,
        rightArmPivot: avatar.rightArmPivot,
        leftLegPivot: avatar.leftLegPivot,
        rightLegPivot: avatar.rightLegPivot,
        screenMaterials: builtDesk.screenMaterials,
        lampShadeMaterial: builtDesk.lampShadeMaterial,
        ringMaterial,
        ringMesh,
        bubbleElement,
        tagElement,
        tagClickHandler,
        bubbleClickHandler,
        visualState: 'idle',
        location: 'home',
        waypoints: [],
        waypointIndex: 0,
        baseY: 0.48,
      });
    }
  }

  private buildCampusStations(): void {
    for (const station of CAMPUS_ROLE_STATIONS) {
      const deskRoot = new THREE.Group();
      deskRoot.position.set(...station.position3D);
      deskRoot.rotation.y = station.facingAngle;
      deskRoot.userData = { roleId: station.baseRole, memberId: station.id };

      const ringMaterial = new THREE.MeshBasicMaterial({
        color: '#94a3b8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      });
      const ringMesh = new THREE.Mesh(this.sharedCampusRingGeo, ringMaterial);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(0, 0.068, -0.05);
      deskRoot.add(ringMesh);

      const builtDesk = this.dioramaPool.buildStationDesk(
        station.propKind,
        station.accentHex,
        station.screenCell
      );
      deskRoot.add(builtDesk.deskGroup);

      // Bẫy #4 (AUD-06): nhãn riêng .office-campus-tag, không trùng Architect A|Dev 1|Reviewer ①
      const tagElement = document.createElement('button');
      tagElement.type = 'button';
      tagElement.className = 'office-campus-tag';
      tagElement.dataset.department = station.department;
      tagElement.dataset.member = station.id;
      tagElement.dataset.state = 'idle';
      tagElement.textContent = station.shortLabel;
      const handleSelect = (e: Event): void => {
        e.stopPropagation();
        if (this.onSelectMember) {
          this.onSelectMember(station.id, station.baseRole);
        } else {
          this.onSelectRole(station.baseRole);
        }
      };
      tagElement.addEventListener('click', handleSelect);
      const tagObj = new CSS2DObject(tagElement);
      tagObj.position.set(0, 0.14, 0.92);
      deskRoot.add(tagObj);

      this.scene.add(deskRoot);
      this.baseClickableMeshes.push(deskRoot);
      this.clickableMeshes.push(deskRoot);

      const avatar = this.dioramaPool.buildAvatarMeshes({
        roleId: station.id,
        accentHex: station.accentHex,
        hairHex: station.hairHex,
        skinHex: station.skinHex,
        hairStyle: station.hairStyle,
        includeHeadphones: false,
        hasGlasses:
          station.id === 'critic' ||
          station.id === 'researcher' ||
          station.id === 'docs',
        hasTie: station.id === 'pm' || station.id === 'council-debate',
      });
      const baseY = station.id === 'council-debate' ? 0.42 : 0.48;
      const cosF = Math.cos(station.facingAngle);
      const sinF = Math.sin(station.facingAngle);
      const localZ = station.chairOffsetZ;
      avatar.avatarGroup.position.set(
        station.position3D[0] + sinF * localZ,
        baseY,
        station.position3D[2] + cosF * localZ
      );
      avatar.avatarGroup.rotation.y = station.facingAngle;
      avatar.avatarGroup.userData = {
        roleId: station.baseRole,
        memberId: station.id,
      };

      const bubbleElement = document.createElement('button');
      bubbleElement.type = 'button';
      bubbleElement.className = 'office-speech-bubble hidden';
      bubbleElement.addEventListener('click', handleSelect);
      const bubbleObj = new CSS2DObject(bubbleElement);
      bubbleObj.position.set(0, 1.5, 0);
      avatar.avatarGroup.add(bubbleObj);

      this.scene.add(avatar.avatarGroup);
      this.baseClickableMeshes.push(avatar.avatarGroup);
      this.clickableMeshes.push(avatar.avatarGroup);

      this.campusStations.set(station.id, {
        id: station.id,
        meta: station,
        deskRoot,
        avatarGroup: avatar.avatarGroup,
        headGroup: avatar.headGroup,
        leftArmPivot: avatar.leftArmPivot,
        rightArmPivot: avatar.rightArmPivot,
        screenMaterials: builtDesk.screenMaterials,
        lampShadeMaterial: builtDesk.lampShadeMaterial,
        ringMaterial,
        ringMesh,
        tagElement,
        bubbleElement,
        tagClickHandler: handleSelect,
        bubbleClickHandler: handleSelect,
        visualState: 'idle',
        baseY,
      });
    }
  }

  private buildSubAvatars(): void {
    for (const cfg of SUB_AVATAR_CONFIGS) {
      const roleVisual = CORE_ROLE_VISUAL[cfg.baseRole];
      const built = this.dioramaPool.buildAvatarMeshes({
        roleId: cfg.id,
        accentHex: cfg.accentHex,
        hairHex: roleVisual.hairHex,
        skinHex: roleVisual.skinHex,
        hairStyle: cfg.hairStyle,
        includeHeadphones: cfg.baseRole === 'dev',
        hasGlasses:
          cfg.baseRole === 'architect' || cfg.baseRole === 'reviewer',
      });
      built.avatarGroup.scale.setScalar(0.82);
      built.avatarGroup.position.set(...cfg.homePos);
      built.avatarGroup.visible = false;
      built.avatarGroup.userData = { roleId: cfg.baseRole };

      const ringMaterial = new THREE.MeshBasicMaterial({
        color: '#94a3b8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      });
      const ringMesh = new THREE.Mesh(this.sharedSubRingGeo, ringMaterial);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(0, -0.42, 0);
      built.avatarGroup.add(ringMesh);

      const tagElement = document.createElement('button');
      tagElement.type = 'button';
      tagElement.className = 'office-subrole-tag';
      tagElement.textContent = cfg.label;
      tagElement.style.display = 'none';
      const tagClickHandler = (e: Event): void => {
        e.stopPropagation();
        this.onSelectRole(cfg.baseRole);
      };
      tagElement.addEventListener('click', tagClickHandler);
      const tagObj = new CSS2DObject(tagElement);
      tagObj.position.set(0, 1.32, 0);
      tagObj.visible = false;
      built.avatarGroup.add(tagObj);

      this.scene.add(built.avatarGroup);

      this.subAvatars.set(cfg.id, {
        id: cfg.id,
        baseRole: cfg.baseRole,
        label: cfg.label,
        avatarGroup: built.avatarGroup,
        headGroup: built.headGroup,
        leftArmPivot: built.leftArmPivot,
        rightArmPivot: built.rightArmPivot,
        leftLegPivot: built.leftLegPivot,
        rightLegPivot: built.rightLegPivot,
        ringMaterial,
        ringMesh,
        tagElement,
        tagObj,
        tagClickHandler,
        homePos: cfg.homePos,
        meetingPos: cfg.meetingPos,
        visualState: 'idle',
        inMeeting: false,
        baseY: cfg.homePos[1],
      });
    }
  }

  public updateSceneState(options: {
    snapshot?: TaskSnapshot | null;
    task?: TaskSnapshot | null;
    selectedRole: AgentRoleId;
    selectedMemberId?: string | null;
    autoFollow?: boolean;
    meetingRoles: AgentRoleId[];
    overrideMeetingRoles?: boolean;
    speakerRole: AgentRoleId | null;
    speakerText: string | null;
  }): void {
    const snapshot = options.snapshot ?? options.task ?? null;
    const autoFollow = Boolean(options.autoFollow);
    const nextSlug = snapshot?.slug ?? null;
    const taskChanged = nextSlug !== this.lastTaskSlug;
    this.lastTaskSlug = nextSlug;

    this.selectedRole = options.selectedRole;
    this.selectedMemberId = options.selectedMemberId ?? null;
    this.speakerRole = options.speakerRole;
    this.labelsDirty = true;
    this.markInteraction();

    const meetingSet = new Set(options.meetingRoles);
    const roster = deriveExtendedStaff(
      snapshot,
      options.meetingRoles,
      Boolean(options.overrideMeetingRoles)
    );
    if (this.meetingLampMat) {
      const hasMeeting = meetingSet.size > 0;
      this.meetingLampMat.emissive.set(hasMeeting ? '#7c3aed' : '#94a3b8');
      this.meetingLampMat.emissiveIntensity = hasMeeting ? 1.15 : 0.25;
    }

    for (const station of ROLE_STATIONS) {
      const obj = this.stations.get(station.id);
      if (!obj) continue;

      const shouldMeet = meetingSet.has(station.id);
      if (taskChanged) {
        obj.waypoints = [];
        obj.waypointIndex = 0;
        if (shouldMeet) {
          const seat = MEETING_SEATS[station.id].seatPos;
          obj.location = 'in_meeting';
          obj.avatarGroup.position.set(seat[0], obj.baseY, seat[2]);
          obj.avatarGroup.rotation.y = Math.atan2(
            MEETING_CENTER_3D[0] - seat[0],
            MEETING_CENTER_3D[2] - seat[2]
          );
        } else {
          obj.location = 'home';
          obj.avatarGroup.position.set(
            station.position3D[0],
            obj.baseY,
            station.position3D[2] - 0.48
          );
          obj.avatarGroup.rotation.y = 0;
        }
      } else if (shouldMeet && obj.location === 'home') {
        const pts = getWalkingWaypoints(station.id, true);
        obj.waypoints = pts.map((p) => new THREE.Vector3(...p));
        obj.waypointIndex = 1;
        obj.location = 'walking_to_meeting';
      } else if (shouldMeet && obj.location === 'walking_home') {
        const traversed = obj.waypoints.slice(
          0,
          Math.min(obj.waypointIndex, obj.waypoints.length - 1) + 1
        );
        obj.waypoints = traversed.reverse();
        obj.waypointIndex = 1;
        obj.location = 'walking_to_meeting';
      } else if (!shouldMeet && obj.location === 'in_meeting') {
        const pts = getWalkingWaypoints(station.id, false);
        obj.waypoints = pts.map((p) => new THREE.Vector3(...p));
        obj.waypointIndex = 1;
        obj.location = 'walking_home';
      } else if (!shouldMeet && obj.location === 'walking_to_meeting') {
        const traversed = obj.waypoints.slice(
          0,
          Math.min(obj.waypointIndex, obj.waypoints.length - 1) + 1
        );
        obj.waypoints = traversed.reverse();
        obj.waypointIndex = 1;
        obj.location = 'walking_home';
      }

      let state = getRoleVisualState(
        snapshot,
        station.id,
        options.meetingRoles,
        Boolean(options.overrideMeetingRoles)
      );
      if (station.id === 'tester' && roster.isTestFirstActive && state === 'idle') {
        state = 'working';
      }
      obj.visualState = state;
      const stateMeta = VISUAL_STATE_COLORS[state];
      let bubbleText = getSpeechBubbleText(
        snapshot,
        station.id,
        options.speakerRole,
        options.speakerText
      );
      if (station.id === 'tester' && roster.isTestFirstActive && !bubbleText) {
        bubbleText = 'Đang viết Test Plan (Test-First)...';
      }

      obj.ringMaterial.color.set(stateMeta.color);
      obj.lampShadeMaterial.emissive.set(stateMeta.color);
      obj.lampShadeMaterial.emissiveIntensity = state === 'idle' ? 0.2 : 0.9;

      for (const mat of obj.screenMaterials) {
        mat.emissive.set(stateMeta.color);
        mat.emissiveIntensity = state === 'idle' ? 0.16 : 0.55;
      }

      obj.tagElement.classList.toggle(
        'selected',
        station.id === options.selectedRole
      );
      obj.tagElement.dataset.state = state;

      if (bubbleText) {
        obj.bubbleElement.textContent = bubbleText;
        obj.bubbleElement.dataset.state = state;
        obj.bubbleElement.classList.remove('hidden');
      } else {
        obj.bubbleElement.textContent = '';
        obj.bubbleElement.classList.add('hidden');
      }
    }

    // Đồng bộ 12 vị trí mở rộng qua safeDeriveActiveOrgMemberIds
    const activeOrgIds = safeDeriveActiveOrgMemberIds(snapshot);
    for (const cStation of this.campusStations.values()) {
      const state = deriveCampusMemberState(snapshot, cStation.meta, activeOrgIds);
      cStation.visualState = state;
      const stateMeta = VISUAL_STATE_COLORS[state];

      cStation.ringMaterial.color.set(stateMeta.color);
      cStation.lampShadeMaterial.emissive.set(stateMeta.color);
      cStation.lampShadeMaterial.emissiveIntensity =
        state === 'idle' ? 0.2 : 0.85;
      for (const mat of cStation.screenMaterials) {
        mat.emissive.set(stateMeta.color);
        mat.emissiveIntensity = state === 'idle' ? 0.16 : 0.52;
      }

      cStation.tagElement.dataset.state = state;
      cStation.tagElement.classList.toggle(
        'selected',
        cStation.id === this.selectedMemberId
      );

      if (state !== 'idle') {
        cStation.bubbleElement.textContent =
          state === 'meeting'
            ? 'Đang tham gia thảo luận...'
            : `${cStation.meta.shortLabel}: ${stateMeta.label}`;
        cStation.bubbleElement.dataset.state = state;
        cStation.bubbleElement.classList.remove('hidden');
      } else {
        cStation.bubbleElement.textContent = '';
        cStation.bubbleElement.classList.add('hidden');
      }
    }

    const activeMemberById = new Map(
      roster.allExtendedMembers.map((member) => [member.id, member])
    );
    for (const sub of this.subAvatars.values()) {
      const member = activeMemberById.get(sub.id);
      if (!member) {
        sub.avatarGroup.visible = false;
        sub.tagObj.visible = false;
        sub.tagElement.style.display = 'none';
        sub.visualState = 'idle';
        sub.inMeeting = false;
        continue;
      }

      sub.avatarGroup.visible = true;
      sub.tagObj.visible = true;
      sub.tagElement.style.display = '';
      sub.visualState = member.state;
      sub.tagElement.dataset.state = member.state;
      sub.tagElement.classList.toggle(
        'selected',
        sub.baseRole === options.selectedRole
      );
      sub.ringMaterial.color.set(VISUAL_STATE_COLORS[member.state].color);

      const archInMeeting =
        sub.baseRole === 'architect' &&
        Boolean(sub.meetingPos) &&
        meetingSet.has('architect');
      sub.inMeeting = archInMeeting;

      if (archInMeeting && sub.meetingPos) {
        sub.avatarGroup.position.set(...sub.meetingPos);
        sub.avatarGroup.rotation.y = Math.atan2(
          MEETING_CENTER_3D[0] - sub.meetingPos[0],
          MEETING_CENTER_3D[2] - sub.meetingPos[2]
        );
      } else {
        sub.avatarGroup.position.set(...sub.homePos);
        sub.avatarGroup.rotation.y = 0;
      }
    }
    this.syncClickableMeshes();

    if (!autoFollow) {
      this.lastAutoFollowKey = null;
    } else if (snapshot) {
      const nextFollowKey = `${snapshot.slug}:${snapshot.activeRole}:${meetingSet.size > 0 ? 'meet' : 'desk'}`;
      if (nextFollowKey !== this.lastAutoFollowKey) {
        this.lastAutoFollowKey = nextFollowKey;
        if (meetingSet.size > 0) {
          this.focusMeetingRoom();
        } else {
          const preset = ROLE_BY_ID[snapshot.activeRole]?.presetKey ?? 0;
          this.focusPreset(preset);
        }
      }
    }
  }

  public focusCameraTarget(
    position: [number, number, number],
    target: [number, number, number]
  ): void {
    this.cameraTargetPos = new THREE.Vector3(...position);
    this.cameraTargetLook = new THREE.Vector3(...target);
    this.markInteraction();
  }

  public focusPreset(presetId: CameraPresetId): void {
    const preset = CAMERA_PRESETS[presetId] ?? CAMERA_PRESETS[0];
    this.focusCameraTarget(preset.position, preset.target);
  }

  public focusMeetingRoom(): void {
    this.focusCameraTarget(
      MEETING_CAMERA_TARGET.position,
      MEETING_CAMERA_TARGET.target
    );
  }

  public focusCampusZone(zoneId: CampusZoneId): void {
    const zone = CAMPUS_CAMERA_ZONES[zoneId] ?? CAMPUS_CAMERA_ZONES.central;
    this.focusCameraTarget(zone.position, zone.target);
  }

  public focusMember(memberId: string): void {
    this.selectedMemberId = memberId;
    const cam = getCampusCameraForMember(memberId);
    this.focusCameraTarget(cam.position, cam.target);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.labelRenderer.setSize(width, height);
    this.cachedRect = this.renderer.domElement.getBoundingClientRect();
    this.labelsDirty = true;
    this.markInteraction();
  }

  private stepWalking(obj: StationObjects, delta: number): void {
    const target = obj.waypoints[obj.waypointIndex];
    if (!target) {
      if (obj.location === 'walking_to_meeting') {
        obj.location = 'in_meeting';
        const seat = MEETING_SEATS[obj.roleId].seatPos;
        obj.avatarGroup.position.set(seat[0], obj.baseY, seat[2]);
        obj.avatarGroup.rotation.y = Math.atan2(
          MEETING_CENTER_3D[0] - seat[0],
          MEETING_CENTER_3D[2] - seat[2]
        );
      } else {
        obj.location = 'home';
        const station = ROLE_BY_ID[obj.roleId];
        obj.avatarGroup.position.set(
          station.position3D[0],
          obj.baseY,
          station.position3D[2] - 0.48
        );
        obj.avatarGroup.rotation.y = 0;
      }
      obj.leftLegPivot.rotation.x = 0;
      obj.rightLegPivot.rotation.x = 0;
      return;
    }

    const dx = target.x - obj.avatarGroup.position.x;
    const dz = target.z - obj.avatarGroup.position.z;
    const dist = Math.hypot(dx, dz);
    const stepDist = WALK_SPEED * delta;

    if (dist <= stepDist) {
      obj.avatarGroup.position.x = target.x;
      obj.avatarGroup.position.z = target.z;
      obj.waypointIndex += 1;
    } else {
      obj.avatarGroup.position.x += (dx / dist) * stepDist;
      obj.avatarGroup.position.z += (dz / dist) * stepDist;
      obj.avatarGroup.rotation.y = Math.atan2(dx, dz);
    }

    const walkPhase = this.elapsedTime * 11;
    obj.avatarGroup.position.y = 0.22 + Math.abs(Math.sin(walkPhase)) * 0.04;
    obj.leftLegPivot.rotation.x = Math.sin(walkPhase) * 0.55;
    obj.rightLegPivot.rotation.x = -Math.sin(walkPhase) * 0.55;
    obj.leftArmPivot.rotation.x = -Math.sin(walkPhase) * 0.45;
    obj.rightArmPivot.rotation.x = Math.sin(walkPhase) * 0.45;
    obj.headGroup.rotation.y = 0;
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.animationFrameId = requestAnimationFrame(this.animate);

    const delta = Math.min(this.clock.getDelta(), 0.05);
    this.elapsedTime += delta;
    const elapsed = this.elapsedTime;

    let anyWalking = false;
    let hasActiveVisualState = false;
    for (const obj of this.stations.values()) {
      if (obj.visualState !== 'idle') {
        hasActiveVisualState = true;
      }
      if (
        obj.location === 'walking_to_meeting' ||
        obj.location === 'walking_home'
      ) {
        anyWalking = true;
      }
    }
    if (!hasActiveVisualState) {
      for (const cStation of this.campusStations.values()) {
        if (cStation.visualState !== 'idle') {
          hasActiveVisualState = true;
          break;
        }
      }
    }
    if (!hasActiveVisualState) {
      for (const sub of this.subAvatars.values()) {
        if (sub.avatarGroup.visible && sub.visualState !== 'idle') {
          hasActiveVisualState = true;
          break;
        }
      }
    }

    const now = performance.now();
    const isIdleScene =
      this.cameraTargetPos === null &&
      this.cameraTargetLook === null &&
      !anyWalking &&
      !hasActiveVisualState &&
      !this.labelsDirty &&
      !this.forceRenderNextFrame;

    if (
      isIdleScene &&
      now - this.lastInteractionAt > IDLE_COOLDOWN_MS &&
      now - this.lastRenderAt < IDLE_RENDER_INTERVAL_MS
    ) {
      return;
    }

    if (this.cameraTargetPos && this.cameraTargetLook) {
      const alpha = 1 - Math.exp(-5 * delta);
      this.camera.position.lerp(this.cameraTargetPos, alpha);
      this.controls.target.lerp(this.cameraTargetLook, alpha);
      if (
        this.camera.position.distanceTo(this.cameraTargetPos) < 0.04 &&
        this.controls.target.distanceTo(this.cameraTargetLook) < 0.04
      ) {
        this.cameraTargetPos = null;
        this.cameraTargetLook = null;
      }
    }

    for (const [roleId, obj] of this.stations.entries()) {
      const state = obj.visualState;
      const isSelected = roleId === this.selectedRole;

      if (
        obj.location === 'walking_to_meeting' ||
        obj.location === 'walking_home'
      ) {
        this.stepWalking(obj, delta);
      } else if (obj.location === 'in_meeting') {
        const isSpeaking = this.speakerRole === roleId;
        obj.leftLegPivot.rotation.x = 0;
        obj.rightLegPivot.rotation.x = 0;
        if (isSpeaking) {
          obj.avatarGroup.position.y =
            obj.baseY + Math.abs(Math.sin(elapsed * 5)) * 0.04;
          obj.leftArmPivot.rotation.x = -0.5 + Math.sin(elapsed * 8) * 0.25;
          obj.rightArmPivot.rotation.x = -0.5 - Math.sin(elapsed * 8) * 0.25;
          obj.headGroup.rotation.y = Math.sin(elapsed * 3.2) * 0.16;
        } else {
          obj.avatarGroup.position.y =
            obj.baseY + Math.sin(elapsed * 1.8) * 0.01;
          obj.leftArmPivot.rotation.x = 0;
          obj.rightArmPivot.rotation.x = 0;
          obj.headGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.08;
        }
      } else {
        obj.leftLegPivot.rotation.x = 0;
        obj.rightLegPivot.rotation.x = 0;
        if (state === 'working' || state === 'rework') {
          obj.avatarGroup.position.y =
            obj.baseY + Math.sin(elapsed * 5.2) * 0.025;
          obj.leftArmPivot.rotation.x = Math.sin(elapsed * 14) * 0.2;
          obj.rightArmPivot.rotation.x = Math.cos(elapsed * 14) * 0.2;
          obj.headGroup.rotation.y = Math.sin(elapsed * 2.4) * 0.14;
        } else if (state === 'waiting_gate' || state === 'escalated') {
          const pulseSpeed = state === 'escalated' ? 8 : 4;
          obj.avatarGroup.position.y =
            obj.baseY + Math.abs(Math.sin(elapsed * pulseSpeed)) * 0.07;
          obj.leftArmPivot.rotation.x = -0.75 + Math.sin(elapsed * 6) * 0.15;
          obj.rightArmPivot.rotation.x = -0.75 - Math.sin(elapsed * 6) * 0.15;
          obj.headGroup.rotation.y = Math.sin(elapsed * 3) * 0.2;
        } else if (state === 'done') {
          obj.avatarGroup.position.y =
            obj.baseY + Math.abs(Math.sin(elapsed * 3.5)) * 0.06;
          obj.leftArmPivot.rotation.x = -1.2;
          obj.rightArmPivot.rotation.x = -1.2;
          obj.headGroup.rotation.y = 0;
        } else {
          obj.avatarGroup.position.y =
            obj.baseY + Math.sin(elapsed * 1.5) * 0.01;
          obj.leftArmPivot.rotation.x = 0;
          obj.rightArmPivot.rotation.x = 0;
          obj.headGroup.rotation.y = Math.sin(elapsed * 0.8) * 0.05;
        }
      }

      const ringScale =
        state !== 'idle' || isSelected
          ? 1 + Math.sin(elapsed * 3.5) * 0.04
          : 1;
      obj.ringMesh.scale.set(ringScale, ringScale, 1);
      obj.ringMaterial.opacity =
        state !== 'idle' ? 0.88 : isSelected ? 0.68 : 0.35;
    }

    for (const cStation of this.campusStations.values()) {
      const state = cStation.visualState;
      const isSelected = cStation.id === this.selectedMemberId;
      if (state === 'working' || state === 'rework') {
        cStation.avatarGroup.position.y =
          cStation.baseY + Math.sin(elapsed * 5.0) * 0.022;
        cStation.leftArmPivot.rotation.x = Math.sin(elapsed * 13) * 0.18;
        cStation.rightArmPivot.rotation.x = Math.cos(elapsed * 13) * 0.18;
        cStation.headGroup.rotation.y = Math.sin(elapsed * 2.2) * 0.12;
      } else if (state === 'meeting') {
        cStation.avatarGroup.position.y =
          cStation.baseY + Math.sin(elapsed * 2.4) * 0.015;
        cStation.leftArmPivot.rotation.x = -0.35 + Math.sin(elapsed * 5) * 0.15;
        cStation.rightArmPivot.rotation.x = -0.35 - Math.sin(elapsed * 5) * 0.15;
        cStation.headGroup.rotation.y = Math.sin(elapsed * 1.8) * 0.12;
      } else if (state === 'done') {
        cStation.avatarGroup.position.y =
          cStation.baseY + Math.abs(Math.sin(elapsed * 3.5)) * 0.05;
        cStation.leftArmPivot.rotation.x = -1.1;
        cStation.rightArmPivot.rotation.x = -1.1;
      } else {
        cStation.avatarGroup.position.y =
          cStation.baseY + Math.sin(elapsed * 1.4) * 0.008;
        cStation.leftArmPivot.rotation.x = 0;
        cStation.rightArmPivot.rotation.x = 0;
        cStation.headGroup.rotation.y = 0;
      }
      cStation.ringMaterial.opacity =
        state !== 'idle' ? 0.85 : isSelected ? 0.65 : 0.3;
    }

    for (const sub of this.subAvatars.values()) {
      if (!sub.avatarGroup.visible) continue;
      if (sub.visualState === 'working' || sub.visualState === 'rework') {
        sub.avatarGroup.position.y =
          sub.baseY + Math.sin(elapsed * 5.2) * 0.02;
        sub.leftArmPivot.rotation.x = Math.sin(elapsed * 14) * 0.18;
        sub.rightArmPivot.rotation.x = Math.cos(elapsed * 14) * 0.18;
        sub.headGroup.rotation.y = Math.sin(elapsed * 2.2) * 0.12;
      } else if (sub.visualState === 'meeting') {
        sub.avatarGroup.position.y =
          sub.baseY + Math.sin(elapsed * 2.0) * 0.012;
        sub.leftArmPivot.rotation.x = 0;
        sub.rightArmPivot.rotation.x = 0;
        sub.headGroup.rotation.y = Math.sin(elapsed * 1.4) * 0.1;
      } else {
        sub.avatarGroup.position.y =
          sub.baseY + Math.sin(elapsed * 1.5) * 0.008;
        sub.leftArmPivot.rotation.x = 0;
        sub.rightArmPivot.rotation.x = 0;
        sub.headGroup.rotation.y = 0;
      }
      sub.ringMaterial.opacity = sub.visualState !== 'idle' ? 0.82 : 0.32;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.lastRenderAt = now;
    this.forceRenderNextFrame = false;

    const camMoved =
      Math.abs(this.camera.position.x - this.lastCamX) > CAM_EPSILON ||
      Math.abs(this.camera.position.y - this.lastCamY) > CAM_EPSILON ||
      Math.abs(this.camera.position.z - this.lastCamZ) > CAM_EPSILON ||
      Math.abs(this.controls.target.x - this.lastTargetX) > CAM_EPSILON ||
      Math.abs(this.controls.target.y - this.lastTargetY) > CAM_EPSILON ||
      Math.abs(this.controls.target.z - this.lastTargetZ) > CAM_EPSILON;
    if (this.labelsDirty || anyWalking || camMoved) {
      this.lastCamX = this.camera.position.x;
      this.lastCamY = this.camera.position.y;
      this.lastCamZ = this.camera.position.z;
      this.lastTargetX = this.controls.target.x;
      this.lastTargetY = this.controls.target.y;
      this.lastTargetZ = this.controls.target.z;
      this.labelsDirty = false;
      this.labelRenderer.render(this.scene, this.camera);
    }
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (typeof document !== 'undefined') {
      document.removeEventListener(
        'visibilitychange',
        this.handleVisibilityChange
      );
    }

    for (const obj of this.stations.values()) {
      obj.tagElement.removeEventListener('click', obj.tagClickHandler);
      obj.bubbleElement.removeEventListener('click', obj.bubbleClickHandler);
    }
    this.stations.clear();

    for (const cStation of this.campusStations.values()) {
      cStation.tagElement.removeEventListener('click', cStation.tagClickHandler);
      cStation.bubbleElement.removeEventListener(
        'click',
        cStation.bubbleClickHandler
      );
    }
    this.campusStations.clear();

    for (const sub of this.subAvatars.values()) {
      sub.tagElement.removeEventListener('click', sub.tagClickHandler);
    }
    this.subAvatars.clear();
    this.baseClickableMeshes.length = 0;
    this.clickableMeshes.length = 0;

    this.controls.removeEventListener('start', this.handleControlsStart);
    this.controls.removeEventListener('change', this.handleControlsChange);
    this.controls.removeEventListener('end', this.handleControlsEnd);
    this.controls.dispose();

    this.renderer.domElement.removeEventListener(
      'pointerdown',
      this.handlePointerDown
    );
    this.renderer.domElement.removeEventListener(
      'pointerup',
      this.handlePointerUp
    );
    this.renderer.domElement.removeEventListener(
      'pointermove',
      this.handlePointerMove
    );
    this.renderer.domElement.removeEventListener(
      'pointerleave',
      this.handlePointerLeave
    );
    this.renderer.domElement.removeEventListener(
      'pointercancel',
      this.handlePointerCancel
    );
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);

    const geometries = new Set<THREE.BufferGeometry>([
      this.sharedPotGeo,
      this.sharedCanopyMainGeo,
      this.sharedCanopyTopGeo,
      this.sharedRugGeo,
      this.sharedRingGeo,
      this.sharedCampusRingGeo,
      this.sharedSubRingGeo,
    ]);
    const materials = new Set<THREE.Material>([
      this.sharedGlassFrameMat,
      this.sharedGlassMat,
      this.sharedPotMat,
      this.sharedCanopyMainMat,
      this.sharedCanopyTopMat,
      this.sharedRugMat,
    ]);
    const textures = new Set<THREE.Texture>();
    const textureKeys = [
      'map',
      'emissiveMap',
      'roughnessMap',
      'metalnessMap',
      'alphaMap',
      'bumpMap',
      'normalMap',
    ] as const;

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        obj.dispose();
      }
      if (obj instanceof THREE.Mesh) {
        geometries.add(obj.geometry);
        const matList = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];
        for (const m of matList) {
          if (!m) continue;
          materials.add(m);
          const rec = m as unknown as Record<string, unknown>;
          for (const key of textureKeys) {
            const val = rec[key];
            if (val instanceof THREE.Texture) {
              textures.add(val);
            }
          }
        }
      } else if (obj instanceof THREE.Light) {
        obj.shadow?.map?.dispose();
      }
    });

    this.dioramaPool.dispose();
    textures.forEach((t) => {
      if (!this.dioramaPool.ownsResource(t)) t.dispose();
    });
    geometries.forEach((g) => {
      if (!this.dioramaPool.ownsResource(g)) g.dispose();
    });
    materials.forEach((m) => {
      if (!this.dioramaPool.ownsResource(m)) m.dispose();
    });
    this.scene.clear();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    if (this.labelRenderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.labelRenderer.domElement);
    }

    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
