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

interface OfficeEngineOptions {
  container: HTMLElement;
  onSelectRole: (roleId: AgentRoleId) => void;
  onUserCameraControl: () => void;
}

const HAIR_COLORS: Record<AgentRoleId, string> = {
  ceo: '#334155',
  ba: '#451a03',
  architect: '#1e293b',
  dev: '#0f172a',
  reviewer: '#78350f',
  tester: '#3b0764',
};

const SKIN_COLORS: Record<AgentRoleId, string> = {
  ceo: '#fed7aa',
  ba: '#fde68a',
  architect: '#fed7aa',
  dev: '#fde68a',
  reviewer: '#fed7aa',
  tester: '#fde68a',
};

const WALK_SPEED = 4.2;
const HOVER_RAYCAST_THROTTLE_MS = 32;

export class OfficeEngine {
  private readonly container: HTMLElement;
  private readonly onSelectRole: (roleId: AgentRoleId) => void;
  private readonly onUserCameraControl: () => void;

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly labelRenderer: CSS2DRenderer;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private readonly stations = new Map<AgentRoleId, StationObjects>();
  private readonly clickableMeshes: THREE.Object3D[] = [];
  private meetingLampMat: THREE.MeshStandardMaterial | null = null;

  // Shared materials & geometries pool để giảm draw calls / VRAM
  private readonly sharedGlassFrameMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    metalness: 0.4,
    roughness: 0.45,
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
  private readonly sharedCanopyMainGeo = new THREE.SphereGeometry(0.42, 18, 14);
  private readonly sharedCanopyTopGeo = new THREE.SphereGeometry(0.28, 16, 12);

  private resizeObserver: ResizeObserver | null = null;
  private animationFrameId: number | null = null;
  private clock = new THREE.Clock();
  private elapsedTime = 0;

  private selectedRole: AgentRoleId = 'ceo';
  private speakerRole: AgentRoleId | null = null;
  private lastTaskSlug: string | null = null;
  private lastAutoFollowKey: string | null = null;

  private cachedRect: DOMRect | null = null;
  private lastHoverRaycastAt = 0;
  private lastCamSignature = '';
  private labelsDirty = true;

  private cameraTargetPos: THREE.Vector3 | null = null;
  private cameraTargetLook: THREE.Vector3 | null = null;
  private pointerDownPos: { x: number; y: number } | null = null;
  private disposed = false;

  constructor(options: OfficeEngineOptions) {
    this.container = options.container;
    this.onSelectRole = options.onSelectRole;
    this.onUserCameraControl = options.onUserCameraControl;

    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#e7eef7');
    this.scene.fog = new THREE.Fog('#e7eef7', 28, 56);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 120);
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
    this.controls.maxDistance = 32;
    this.controls.target.set(...initialPreset.target);

    this.controls.addEventListener('start', this.handleControlsStart);

    this.buildLights();
    this.buildOfficeEnvironment();
    this.buildStations();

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
      this.animate();
    }
  };

  private handleControlsStart = (): void => {
    this.cameraTargetPos = null;
    this.cameraTargetLook = null;
    this.onUserCameraControl();
  };

  private handlePointerDown = (event: PointerEvent): void => {
    this.pointerDownPos = { x: event.clientX, y: event.clientY };
  };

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

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickableMeshes, true);
    if (hits.length > 0) {
      const roleId = this.findRoleIdFromObject(hits[0].object);
      if (roleId) {
        this.onSelectRole(roleId);
      }
    }
  };

  private handlePointerMove = (event: PointerEvent): void => {
    // Bỏ raycast khi đang kéo camera hoặc trong khoảng throttle 32ms để tránh reflow/CPU thừa
    if (this.pointerDownPos !== null) return;
    const now = performance.now();
    if (now - this.lastHoverRaycastAt < HOVER_RAYCAST_THROTTLE_MS) return;
    this.lastHoverRaycastAt = now;

    const rect =
      this.cachedRect ?? this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickableMeshes, true);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private handlePointerLeave = (): void => {
    this.renderer.domElement.style.cursor = 'default';
  };

  private findRoleIdFromObject(obj: THREE.Object3D): AgentRoleId | null {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData?.roleId) {
        return cur.userData.roleId as AgentRoleId;
      }
      cur = cur.parent;
    }
    return null;
  }

  private buildLights(): void {
    const hemi = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.15);
    hemi.position.set(0, 16, 0);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff9f0', 1.25);
    keyLight.position.set(11, 18, 12);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 48;
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.0006;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#dbeafe', 0.45);
    rimLight.position.set(-12, 9, -10);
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

  private buildOfficeEnvironment(): void {
    // Bệ sàn tổng thể bo góc mềm mại (Cutaway Diorama)
    const baseSlab = new THREE.Mesh(
      new RoundedBoxGeometry(22.4, 0.45, 16.4, 3, 0.12),
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        roughness: 0.9,
        metalness: 0.04,
      })
    );
    baseSlab.position.set(0, -0.225, 0.1);
    baseSlab.receiveShadow = true;
    this.scene.add(baseSlab);

    // Sàn hành lang kết nối (z = -1.25) giữa khu trên và 3 phòng dưới
    const hallwayFloor = new THREE.Mesh(
      new RoundedBoxGeometry(21.2, 0.05, 1.85, 2, 0.04),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85 })
    );
    hallwayFloor.position.set(0, 0.025, -1.25);
    hallwayFloor.receiveShadow = true;
    this.scene.add(hallwayFloor);

    // Tường hậu phía sau
    const backWall = new THREE.Mesh(
      new RoundedBoxGeometry(22.2, 3.1, 0.26, 2, 0.06),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.85 })
    );
    backWall.position.set(0, 1.55, -7.75);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    // 5 Phòng (Giám đốc, Phòng Họp, BA & Kiến trúc, Phát triển, Kiểm định)
    for (const room of OFFICE_ROOMS) {
      const roomFloor = new THREE.Mesh(
        new RoundedBoxGeometry(room.size3D[0], 0.06, room.size3D[1], 3, 0.06),
        new THREE.MeshStandardMaterial({
          color: room.floorHex,
          roughness: 0.88,
        })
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

    // Vách kính ngăn 3 phòng dưới theo chiều dọc
    this.addGlassPartition(-3.4, 3.5, 0.07, 7.4, 1.65);
    this.addGlassPartition(3.4, 3.5, 0.07, 7.4, 1.65);

    // Vách kính dọc hành lang z = -0.4 (chừa cửa tại x = -5.8, x = 0, x = 5.8)
    this.addGlassPartition(-8.6, -0.4, 3.8, 0.07, 1.45);
    this.addGlassPartition(-4.1, -0.4, 1.4, 0.07, 1.45);
    this.addGlassPartition(-2.1, -0.4, 2.2, 0.07, 1.45);
    this.addGlassPartition(2.1, -0.4, 2.2, 0.07, 1.45);
    this.addGlassPartition(4.1, -0.4, 1.4, 0.07, 1.45);
    this.addGlassPartition(8.6, -0.4, 3.8, 0.07, 1.45);

    // Vách kính Phòng Giám Đốc (z = -2.1 chừa cửa x = 0; hai bên x = -5.0 & x = 5.0)
    this.addGlassPartition(-3.0, -2.1, 3.8, 0.07, 1.65);
    this.addGlassPartition(3.0, -2.1, 3.8, 0.07, 1.65);
    this.addGlassPartition(-5.0, -4.85, 0.07, 5.4, 1.65);
    this.addGlassPartition(5.0, -4.85, 0.07, 5.4, 1.65);

    // Vách kính Phòng Họp bên phải (z = -2.1 chừa cửa rộng 2.8m tại x = 7.9; vách phải x = 10.5)
    this.addGlassPartition(5.8, -2.1, 1.3, 0.07, 1.65);
    this.addGlassPartition(9.95, -2.1, 1.1, 0.07, 1.65);
    this.addGlassPartition(10.5, -4.85, 0.07, 5.4, 1.65);

    // Nội thất Phòng Họp (7.9, -4.9): bàn họp tròn + đèn giữa bàn + 6 ghế + bảng họp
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

    // 6 ghế bo tròn quanh bàn Phòng Họp khớp đúng MEETING_SEATS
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

    const meetBoard = new THREE.Mesh(
      new RoundedBoxGeometry(2.6, 1.25, 0.08, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: '#4c1d95', roughness: 0.5 })
    );
    meetBoard.position.set(7.9, 1.85, -7.55);
    this.scene.add(meetBoard);

    const meetBoardFace = new THREE.Mesh(
      new RoundedBoxGeometry(2.4, 1.05, 0.04, 2, 0.02),
      new THREE.MeshStandardMaterial({ color: '#faf5ff', roughness: 0.35 })
    );
    meetBoardFace.position.set(7.9, 1.85, -7.49);
    this.scene.add(meetBoardFace);

    // Đạo cụ Phòng Giám Đốc: Bảng chiến lược + Kệ sách
    const ceoBoard = new THREE.Mesh(
      new RoundedBoxGeometry(3.8, 1.4, 0.09, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55 })
    );
    ceoBoard.position.set(0, 1.85, -7.55);
    this.scene.add(ceoBoard);

    const ceoBoardFace = new THREE.Mesh(
      new RoundedBoxGeometry(3.55, 1.18, 0.04, 2, 0.02),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 })
    );
    ceoBoardFace.position.set(0, 1.85, -7.49);
    this.scene.add(ceoBoardFace);

    const shelfFrame = new THREE.Mesh(
      new RoundedBoxGeometry(1.8, 1.6, 0.45, 2, 0.04),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.72 })
    );
    shelfFrame.position.set(-3.7, 0.8, -7.3);
    shelfFrame.castShadow = true;
    this.scene.add(shelfFrame);

    // Đạo cụ Phòng BA & Kiến Trúc: Bảng Kanban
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

    // Đạo cụ Phòng Phát Triển: Thùng PC bo tròn có LED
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

    // Đạo cụ Phòng Kiểm Định: Bảng Checklist QA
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

    // Sảnh tiếp khách góc trên-trái: Sofa bo tròn + bàn trà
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

    // Cây xanh trang trí
    this.addRoundedPlant(-9.8, -6.7, 1.1);
    this.addRoundedPlant(9.8, -6.7, 1.0);
    this.addRoundedPlant(-9.8, 6.7, 0.95);
    this.addRoundedPlant(9.8, 6.7, 0.95);
    this.addRoundedPlant(-2.6, 6.7, 0.85);
  }

  private buildRoundedAvatar(
    roleId: AgentRoleId,
    accentHex: string
  ): {
    avatarGroup: THREE.Group;
    headGroup: THREE.Group;
    leftArmPivot: THREE.Group;
    rightArmPivot: THREE.Group;
    leftLegPivot: THREE.Group;
    rightLegPivot: THREE.Group;
  } {
    const avatarGroup = new THREE.Group();
    const station = ROLE_BY_ID[roleId];
    avatarGroup.position.set(
      station.position3D[0],
      0.48,
      station.position3D[2] - 0.48
    );
    avatarGroup.userData = { roleId };

    const outfitMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.58,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.72,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: SKIN_COLORS[roleId],
      roughness: 0.65,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: HAIR_COLORS[roleId],
      roughness: 0.72,
    });

    // Thân bo tròn (CapsuleGeometry)
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.185, 0.28, 10, 18),
      outfitMat
    );
    torso.position.set(0, 0.34, 0);
    torso.castShadow = true;
    avatarGroup.add(torso);

    // Cổ bo tròn
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.075, 0.1, 14),
      skinMat
    );
    neck.position.set(0, 0.57, 0);
    avatarGroup.add(neck);

    // Đầu bo tròn + mặt hướng +z
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.79, 0.01);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 24, 18),
      skinMat
    );
    head.castShadow = true;
    headGroup.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.242, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat
    );
    hair.rotation.x = -0.25;
    hair.position.set(0, 0.02, -0.02);
    headGroup.add(hair);

    const eyeMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.2,
    });
    const blushMat = new THREE.MeshStandardMaterial({
      color: '#fb7185',
      roughness: 0.8,
    });
    for (const ex of [-0.078, 0.078]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), eyeMat);
      eye.position.set(ex, 0.01, 0.215);
      headGroup.add(eye);

      const blush = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 10, 10),
        blushMat
      );
      blush.scale.set(1.2, 0.7, 0.4);
      blush.position.set(ex * 1.45, -0.045, 0.205);
      headGroup.add(blush);
    }

    if (roleId === 'dev') {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.245, 0.022, 10, 24, Math.PI),
        new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.4 })
      );
      band.position.set(0, 0.03, 0);
      headGroup.add(band);

      const earCupMat = new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.4,
      });
      for (const sx of [-0.245, 0.245]) {
        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.07, 0.05, 16),
          earCupMat
        );
        cup.rotation.z = Math.PI / 2;
        cup.position.set(sx, 0, 0);
        headGroup.add(cup);
      }
    } else if (roleId === 'architect' || roleId === 'reviewer') {
      const glassFrameMat = new THREE.MeshStandardMaterial({
        color: '#334155',
        metalness: 0.5,
        roughness: 0.3,
      });
      for (const gx of [-0.078, 0.078]) {
        const lens = new THREE.Mesh(
          new THREE.TorusGeometry(0.05, 0.008, 8, 18),
          glassFrameMat
        );
        lens.position.set(gx, 0.012, 0.228);
        headGroup.add(lens);
      }
    } else if (roleId === 'ceo') {
      const tie = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.032, 0.16, 6, 10),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.45 })
      );
      tie.position.set(0, 0.36, 0.18);
      avatarGroup.add(tie);
    }

    avatarGroup.add(headGroup);

    // Khớp tay trái / phải
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.22, 0.46, 0.02);
    const leftArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.058, 0.21, 8, 12),
      outfitMat
    );
    leftArm.position.set(0, -0.12, 0.08);
    leftArm.rotation.x = -Math.PI / 3.2;
    leftArm.castShadow = true;
    leftArmPivot.add(leftArm);
    avatarGroup.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.22, 0.46, 0.02);
    const rightArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.058, 0.21, 8, 12),
      outfitMat
    );
    rightArm.position.set(0, -0.12, 0.08);
    rightArm.rotation.x = -Math.PI / 3.2;
    rightArm.castShadow = true;
    rightArmPivot.add(rightArm);
    avatarGroup.add(rightArmPivot);

    // Khớp chân trái / phải cho hoạt ảnh bước đi tự nhiên
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.09, 0.14, 0);
    const leftLeg = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.055, 0.14, 8, 12),
      pantsMat
    );
    leftLeg.position.set(0, -0.1, 0);
    leftLeg.castShadow = true;
    leftLegPivot.add(leftLeg);
    avatarGroup.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.09, 0.14, 0);
    const rightLeg = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.055, 0.14, 8, 12),
      pantsMat
    );
    rightLeg.position.set(0, -0.1, 0);
    rightLeg.castShadow = true;
    rightLegPivot.add(rightLeg);
    avatarGroup.add(rightLegPivot);

    return {
      avatarGroup,
      headGroup,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
    };
  }

  private buildStations(): void {
    for (const station of ROLE_STATIONS) {
      const deskRoot = new THREE.Group();
      deskRoot.position.set(...station.position3D);
      deskRoot.userData = { roleId: station.id };

      const rug = new THREE.Mesh(
        new THREE.CylinderGeometry(1.42, 1.45, 0.03, 32),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 })
      );
      rug.position.set(0, 0.045, -0.05);
      rug.receiveShadow = true;
      deskRoot.add(rug);

      const ringMaterial = new THREE.MeshBasicMaterial({
        color: '#94a3b8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      });
      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(1.22, 1.38, 36),
        ringMaterial
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(0, 0.068, -0.05);
      deskRoot.add(ringMesh);

      const deskTop = new THREE.Mesh(
        new RoundedBoxGeometry(2.15, 0.09, 0.96, 3, 0.035),
        new THREE.MeshStandardMaterial({
          color: station.id === 'ceo' ? '#c2834d' : '#f8fafc',
          roughness: 0.55,
        })
      );
      deskTop.position.set(0, 0.76, 0.26);
      deskTop.castShadow = true;
      deskTop.receiveShadow = true;
      deskRoot.add(deskTop);

      const legMat = new THREE.MeshStandardMaterial({
        color: '#64748b',
        metalness: 0.35,
        roughness: 0.45,
      });
      for (const lx of [-0.9, 0.9]) {
        for (const lz of [-0.1, 0.6]) {
          const leg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.04, 0.04, 0.72, 12),
            legMat
          );
          leg.position.set(lx, 0.36, lz);
          leg.castShadow = true;
          deskRoot.add(leg);
        }
      }

      const screenMaterials: THREE.MeshStandardMaterial[] = [];
      const monitorConfigs: Array<{
        x: number;
        z: number;
        ry: number;
        w: number;
        h: number;
      }> =
        station.id === 'dev'
          ? [
              { x: -0.58, z: 0.42, ry: -0.35, w: 0.66, h: 0.42 },
              { x: 0.58, z: 0.42, ry: 0.35, w: 0.66, h: 0.42 },
            ]
          : [{ x: 0.55, z: 0.42, ry: 0.3, w: 0.72, h: 0.44 }];

      for (const cfg of monitorConfigs) {
        const monitorGroup = new THREE.Group();
        monitorGroup.position.set(cfg.x, 0.8, cfg.z);
        monitorGroup.rotation.y = cfg.ry;

        const stand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.05, 0.2, 12),
          legMat
        );
        stand.position.set(0, 0.1, 0);
        monitorGroup.add(stand);

        const bezel = new THREE.Mesh(
          new RoundedBoxGeometry(cfg.w, cfg.h, 0.05, 2, 0.02),
          new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38 })
        );
        bezel.position.set(0, 0.34, 0);
        bezel.castShadow = true;
        monitorGroup.add(bezel);

        const screenMat = new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          emissive: new THREE.Color('#94a3b8'),
          emissiveIntensity: 0.45,
          roughness: 0.22,
        });
        screenMaterials.push(screenMat);

        const frontScreen = new THREE.Mesh(
          new THREE.PlaneGeometry(cfg.w - 0.08, cfg.h - 0.08),
          screenMat
        );
        frontScreen.position.set(0, 0.34, 0.028);
        monitorGroup.add(frontScreen);

        const backLedStrip = new THREE.Mesh(
          new RoundedBoxGeometry(cfg.w * 0.6, 0.06, 0.02, 2, 0.01),
          screenMat
        );
        backLedStrip.position.set(0, 0.34, -0.028);
        monitorGroup.add(backLedStrip);

        deskRoot.add(monitorGroup);
      }

      const lampBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.11, 0.04, 16),
        legMat
      );
      lampBase.position.set(-0.76, 0.82, 0.38);
      deskRoot.add(lampBase);

      const lampStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.26, 10),
        legMat
      );
      lampStem.position.set(-0.76, 0.95, 0.38);
      deskRoot.add(lampStem);

      const lampShadeMaterial = new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: new THREE.Color('#94a3b8'),
        emissiveIntensity: 0.35,
        roughness: 0.35,
      });
      const lampOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 16, 14),
        lampShadeMaterial
      );
      lampOrb.position.set(-0.76, 1.09, 0.38);
      deskRoot.add(lampOrb);

      const mug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.05, 0.11, 14),
        new THREE.MeshStandardMaterial({ color: station.accentHex, roughness: 0.4 })
      );
      mug.position.set(-0.35, 0.86, 0.16);
      deskRoot.add(mug);

      const chairMat = new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.65,
      });
      const chairSeat = new THREE.Mesh(
        new RoundedBoxGeometry(0.58, 0.09, 0.54, 3, 0.04),
        chairMat
      );
      chairSeat.position.set(0, 0.47, -0.48);
      chairSeat.castShadow = true;
      deskRoot.add(chairSeat);

      const chairBack = new THREE.Mesh(
        new RoundedBoxGeometry(0.54, 0.56, 0.09, 3, 0.04),
        chairMat
      );
      chairBack.position.set(0, 0.78, -0.74);
      chairBack.castShadow = true;
      deskRoot.add(chairBack);

      const chairStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.42, 12),
        legMat
      );
      chairStem.position.set(0, 0.24, -0.48);
      deskRoot.add(chairStem);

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
      this.clickableMeshes.push(deskRoot);

      // Nhân vật ở world-space để đi bộ tự do vào Phòng Họp
      const avatar = this.buildRoundedAvatar(station.id, station.accentHex);

      // Speech Bubble gắn trực tiếp trên đầu nhân vật để di chuyển theo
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
        screenMaterials,
        lampShadeMaterial,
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

  public updateSceneState(options: {
    snapshot: TaskSnapshot | null;
    selectedRole: AgentRoleId;
    autoFollow: boolean;
    meetingRoles: AgentRoleId[];
    overrideMeetingRoles?: boolean;
    speakerRole: AgentRoleId | null;
    speakerText: string | null;
  }): void {
    const nextSlug = options.snapshot?.slug ?? null;
    const taskChanged = nextSlug !== this.lastTaskSlug;
    this.lastTaskSlug = nextSlug;

    this.selectedRole = options.selectedRole;
    this.speakerRole = options.speakerRole;
    this.labelsDirty = true;

    const meetingSet = new Set(options.meetingRoles);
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
        // Khi chuyển task/dự án mới, đặt nhân vật ngay đúng vị trí mới tránh đi xuyên chéo phòng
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
        // Đảo ngược ngay chặng đường đã đi về để không cắt xuyên vách kính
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

      const state = getRoleVisualState(
        options.snapshot,
        station.id,
        options.meetingRoles,
        Boolean(options.overrideMeetingRoles)
      );
      obj.visualState = state;
      const stateMeta = VISUAL_STATE_COLORS[state];
      const bubbleText = getSpeechBubbleText(
        options.snapshot,
        station.id,
        options.speakerRole,
        options.speakerText
      );

      obj.ringMaterial.color.set(stateMeta.color);
      obj.lampShadeMaterial.emissive.set(stateMeta.color);
      obj.lampShadeMaterial.emissiveIntensity = state === 'idle' ? 0.2 : 0.9;

      for (const mat of obj.screenMaterials) {
        mat.emissive.set(stateMeta.color);
        mat.emissiveIntensity = state === 'idle' ? 0.22 : 0.92;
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

    if (!options.autoFollow) {
      this.lastAutoFollowKey = null;
    } else if (options.snapshot) {
      const nextFollowKey = `${options.snapshot.slug}:${options.snapshot.activeRole}:${meetingSet.size > 0 ? 'meet' : 'desk'}`;
      if (nextFollowKey !== this.lastAutoFollowKey) {
        this.lastAutoFollowKey = nextFollowKey;
        if (meetingSet.size > 0) {
          this.focusMeetingRoom();
        } else {
          const preset =
            ROLE_BY_ID[options.snapshot.activeRole]?.presetKey ?? 0;
          this.focusPreset(preset);
        }
      }
    }
  }

  public focusPreset(presetId: CameraPresetId): void {
    const preset = CAMERA_PRESETS[presetId] ?? CAMERA_PRESETS[0];
    this.cameraTargetPos = new THREE.Vector3(...preset.position);
    this.cameraTargetLook = new THREE.Vector3(...preset.target);
  }

  public focusMeetingRoom(): void {
    this.cameraTargetPos = new THREE.Vector3(...MEETING_CAMERA_TARGET.position);
    this.cameraTargetLook = new THREE.Vector3(...MEETING_CAMERA_TARGET.target);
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

    // Dáng đi bộ chạm sàn y = 0.22 + nhún nhẹ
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

    if (this.cameraTargetPos && this.cameraTargetLook) {
      this.camera.position.lerp(this.cameraTargetPos, 0.08);
      this.controls.target.lerp(this.cameraTargetLook, 0.08);
      if (
        this.camera.position.distanceTo(this.cameraTargetPos) < 0.04 &&
        this.controls.target.distanceTo(this.cameraTargetLook) < 0.04
      ) {
        this.cameraTargetPos = null;
        this.cameraTargetLook = null;
      }
    }

    let anyWalking = false;
    for (const [roleId, obj] of this.stations.entries()) {
      const state = obj.visualState;
      const isSelected = roleId === this.selectedRole;

      if (
        obj.location === 'walking_to_meeting' ||
        obj.location === 'walking_home'
      ) {
        anyWalking = true;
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

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    const camSig = `${this.camera.position.x.toFixed(3)},${this.camera.position.y.toFixed(3)},${this.camera.position.z.toFixed(3)}:${this.controls.target.x.toFixed(3)},${this.controls.target.y.toFixed(3)},${this.controls.target.z.toFixed(3)}`;
    if (this.labelsDirty || anyWalking || camSig !== this.lastCamSignature) {
      this.lastCamSignature = camSig;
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
    this.clickableMeshes.length = 0;

    this.controls.removeEventListener('start', this.handleControlsStart);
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

    const geometries = new Set<THREE.BufferGeometry>([
      this.sharedPotGeo,
      this.sharedCanopyMainGeo,
      this.sharedCanopyTopGeo,
    ]);
    const materials = new Set<THREE.Material>([
      this.sharedGlassFrameMat,
      this.sharedGlassMat,
      this.sharedPotMat,
      this.sharedCanopyMainMat,
      this.sharedCanopyTopMat,
    ]);

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        geometries.add(obj.geometry);
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => materials.add(m));
        } else {
          materials.add(obj.material);
        }
      }
    });

    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());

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
