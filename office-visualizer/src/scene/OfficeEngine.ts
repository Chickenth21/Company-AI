import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import type {
  AgentRoleId,
  CameraPresetId,
  TaskSnapshot,
} from '../types/office';
import {
  animateAvatarPose,
  applyStationStatusGlow,
  createCampusStations,
  createCoreStations,
  createSubAvatars,
  type CampusStationObjects,
  type StationObjects,
  type SubAvatarObjects,
} from './avatarFactory';
import {
  CAMPUS_CAMERA_ZONES,
  CAMPUS_ROLE_STATIONS,
  deriveCampusMemberState,
  deriveSafeActiveOrgMemberIds,
  getCampusCameraForMember,
  type CampusZoneId,
} from './campusLayout';
import { buildOfficeEnvironmentScene } from './environmentBuilder';
import {
  CAMERA_PRESETS,
  MEETING_CAMERA_TARGET,
  MEETING_CENTER_3D,
  MEETING_SEATS,
  ROLE_BY_ID,
  ROLE_STATIONS,
  VISUAL_STATE_COLORS,
  getRoleVisualState,
  getSpeechBubbleText,
  getWalkingWaypoints,
} from './officeLayout';
import {
  createProceduralDioramaPool,
  type ProceduralDioramaPool,
} from './proceduralDiorama';
import { deriveExtendedStaff } from './staffRoster';

interface OfficeEngineOptions {
  container: HTMLElement;
  onSelectRole: (roleId: AgentRoleId) => void;
  onSelectMember?: (memberId: string, baseRole: AgentRoleId) => void;
  onUserCameraControl: () => void;
}

const WALK_SPEED = 4.2;
const HOVER_RAYCAST_THROTTLE_MS = 32;
const IDLE_COOLDOWN_MS = 1200;
const IDLE_RENDER_INTERVAL_MS = 200;
const CAM_EPSILON = 1e-3;

export class OfficeEngine {
  private readonly container: HTMLElement;
  private readonly onSelectRole: (roleId: AgentRoleId) => void;
  private readonly onSelectMember?: (memberId: string, baseRole: AgentRoleId) => void;
  private readonly onUserCameraControl: () => void;

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly labelRenderer: CSS2DRenderer;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private readonly stations = new Map<AgentRoleId, StationObjects>();
  private readonly subAvatars = new Map<string, SubAvatarObjects>();
  private readonly campusStations = new Map<string, CampusStationObjects>();
  private readonly baseClickableMeshes: THREE.Object3D[] = [];
  private readonly clickableMeshes: THREE.Object3D[] = [];
  private readonly dioramaPool: ProceduralDioramaPool;
  private readonly meetingLampMat: THREE.MeshStandardMaterial | null = null;
  private readonly envGeometries: Set<THREE.BufferGeometry>;
  private readonly envMaterials: Set<THREE.Material>;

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
    this.onSelectMember = options.onSelectMember;
    this.onUserCameraControl = options.onUserCameraControl;
    this.dioramaPool = createProceduralDioramaPool();

    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#e7eef7');
    this.scene.fog = new THREE.Fog('#e7eef7', 42, 92);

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

    const env = buildOfficeEnvironmentScene(this.scene, this.dioramaPool);
    this.meetingLampMat = env.meetingLampMat;
    this.envGeometries = env.envGeometries;
    this.envMaterials = env.envMaterials;

    createCoreStations({
      scene: this.scene,
      dioramaPool: this.dioramaPool,
      onSelectRole: this.onSelectRole,
      stations: this.stations,
      baseClickableMeshes: this.baseClickableMeshes,
      clickableMeshes: this.clickableMeshes,
    });
    createSubAvatars({
      scene: this.scene,
      dioramaPool: this.dioramaPool,
      onSelectRole: this.onSelectRole,
      subAvatars: this.subAvatars,
    });
    createCampusStations({
      scene: this.scene,
      dioramaPool: this.dioramaPool,
      onSelectRole: this.onSelectRole,
      onSelectMember: this.onSelectMember,
      campusStations: this.campusStations,
      baseClickableMeshes: this.baseClickableMeshes,
      clickableMeshes: this.clickableMeshes,
    });

    this.cachedRect = this.renderer.domElement.getBoundingClientRect();

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerleave', this.handlePointerLeave);
    this.renderer.domElement.addEventListener('pointercancel', this.handlePointerCancel);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: true });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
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

  private updatePointerFromEvent(event: PointerEvent): boolean {
    const rect = this.cachedRect ?? this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    return true;
  }

  private raycastClickableMeshes(): THREE.Intersection[] {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets = this.clickableMeshes.filter((obj) => obj.visible);
    return this.raycaster.intersectObjects(targets, true);
  }

  private syncClickableMeshes(): void {
    this.clickableMeshes.length = 0;
    this.clickableMeshes.push(...this.baseClickableMeshes);
    for (const sub of this.subAvatars.values()) {
      if (sub.avatarGroup.visible) this.clickableMeshes.push(sub.avatarGroup);
    }
  }

  private handlePointerUp = (event: PointerEvent): void => {
    if (!this.pointerDownPos) return;
    const dist = Math.hypot(
      event.clientX - this.pointerDownPos.x,
      event.clientY - this.pointerDownPos.y
    );
    this.pointerDownPos = null;
    if (dist > 6 || !this.updatePointerFromEvent(event)) return;

    const hits = this.raycastClickableMeshes();
    if (hits.length > 0) {
      const sel = this.findSelectionFromObject(hits[0].object);
      if (sel) {
        if (sel.memberId && this.onSelectMember) {
          this.onSelectMember(sel.memberId, sel.roleId);
        } else {
          this.onSelectRole(sel.roleId);
        }
      }
    }
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (this.pointerDownPos !== null) return;
    const now = performance.now();
    if (now - this.lastHoverRaycastAt < HOVER_RAYCAST_THROTTLE_MS) return;
    this.lastHoverRaycastAt = now;
    if (!this.updatePointerFromEvent(event)) return;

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

  private findSelectionFromObject(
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

  private placeAtMeetingSeat(obj: StationObjects): void {
    const seat = MEETING_SEATS[obj.roleId].seatPos;
    obj.location = 'in_meeting';
    obj.avatarGroup.position.set(seat[0], obj.baseY, seat[2]);
    obj.avatarGroup.rotation.y = Math.atan2(
      MEETING_CENTER_3D[0] - seat[0],
      MEETING_CENTER_3D[2] - seat[2]
    );
  }

  private placeAtHomeDesk(obj: StationObjects): void {
    const station = ROLE_BY_ID[obj.roleId];
    obj.location = 'home';
    obj.avatarGroup.position.set(
      station.position3D[0],
      obj.baseY,
      station.position3D[2] - 0.48
    );
    obj.avatarGroup.rotation.y = 0;
  }

  public updateSceneState(options: {
    snapshot?: TaskSnapshot | null;
    task?: TaskSnapshot | null;
    selectedRole: AgentRoleId;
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
    this.speakerRole = options.speakerRole;
    this.labelsDirty = true;
    this.markInteraction();

    const meetingSet = new Set(options.meetingRoles);
    const roster = deriveExtendedStaff(
      snapshot,
      options.meetingRoles,
      Boolean(options.overrideMeetingRoles)
    );
    const activeOrgIds = deriveSafeActiveOrgMemberIds(snapshot);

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
        if (shouldMeet) this.placeAtMeetingSeat(obj);
        else this.placeAtHomeDesk(obj);
      } else if (shouldMeet && (obj.location === 'home' || obj.location === 'walking_home')) {
        if (obj.location === 'home') {
          obj.waypoints = getWalkingWaypoints(station.id, true).map((p) => new THREE.Vector3(...p));
        } else {
          obj.waypoints = obj.waypoints
            .slice(0, Math.min(obj.waypointIndex, obj.waypoints.length - 1) + 1)
            .reverse();
        }
        obj.waypointIndex = 1;
        obj.location = 'walking_to_meeting';
      } else if (!shouldMeet && (obj.location === 'in_meeting' || obj.location === 'walking_to_meeting')) {
        if (obj.location === 'in_meeting') {
          obj.waypoints = getWalkingWaypoints(station.id, false).map((p) => new THREE.Vector3(...p));
        } else {
          obj.waypoints = obj.waypoints
            .slice(0, Math.min(obj.waypointIndex, obj.waypoints.length - 1) + 1)
            .reverse();
        }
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
      let bubbleText = getSpeechBubbleText(
        snapshot,
        station.id,
        options.speakerRole,
        options.speakerText
      );
      if (station.id === 'tester' && roster.isTestFirstActive && !bubbleText) {
        bubbleText = 'Đang viết Test Plan (Test-First)...';
      }

      applyStationStatusGlow(obj, state, bubbleText, 0.9);
      obj.tagElement.classList.toggle('selected', station.id === options.selectedRole);
    }

    const activeMemberById = new Map(roster.allExtendedMembers.map((m) => [m.id, m]));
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
      sub.tagElement.classList.toggle('selected', sub.baseRole === options.selectedRole);
      sub.ringMaterial.color.set(VISUAL_STATE_COLORS[member.state].color);

      const archInMeeting =
        sub.baseRole === 'architect' && Boolean(sub.meetingPos) && meetingSet.has('architect');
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

    for (const stationMeta of CAMPUS_ROLE_STATIONS) {
      const cs = this.campusStations.get(stationMeta.id);
      if (!cs) continue;
      const state = deriveCampusMemberState(
        snapshot,
        stationMeta,
        activeOrgIds,
        options.meetingRoles,
        Boolean(options.overrideMeetingRoles)
      );
      cs.visualState = state;
      const bubbleText =
        state === 'idle'
          ? null
          : state === 'meeting'
            ? 'Đang tham gia thảo luận...'
            : VISUAL_STATE_COLORS[state].label;
      applyStationStatusGlow(cs, state, bubbleText, 0.85);
    }

    this.syncClickableMeshes();

    if (!autoFollow) {
      this.lastAutoFollowKey = null;
    } else if (snapshot) {
      const nextFollowKey = `${snapshot.slug}:${snapshot.activeRole}:${meetingSet.size > 0 ? 'meet' : 'desk'}`;
      if (nextFollowKey !== this.lastAutoFollowKey) {
        this.lastAutoFollowKey = nextFollowKey;
        if (meetingSet.size > 0) this.focusMeetingRoom();
        else this.focusPreset(ROLE_BY_ID[snapshot.activeRole]?.presetKey ?? 0);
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
    this.focusCameraTarget(MEETING_CAMERA_TARGET.position, MEETING_CAMERA_TARGET.target);
  }

  public focusCampusZone(zoneId: CampusZoneId): void {
    const zone = CAMPUS_CAMERA_ZONES.find((z) => z.id === zoneId) ?? CAMPUS_CAMERA_ZONES[0];
    this.focusCameraTarget(zone.position, zone.target);
  }

  public focusMember(memberId: string): void {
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
      if (obj.location === 'walking_to_meeting') this.placeAtMeetingSeat(obj);
      else this.placeAtHomeDesk(obj);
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
      if (obj.visualState !== 'idle') hasActiveVisualState = true;
      if (obj.location === 'walking_to_meeting' || obj.location === 'walking_home') {
        anyWalking = true;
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
    if (!hasActiveVisualState) {
      for (const cs of this.campusStations.values()) {
        if (cs.visualState !== 'idle') {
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
      if (obj.location === 'walking_to_meeting' || obj.location === 'walking_home') {
        this.stepWalking(obj, delta);
      } else {
        animateAvatarPose(obj, state, elapsed, {
          variant: 'core',
          inMeeting: obj.location === 'in_meeting',
          isSpeaking: this.speakerRole === roleId,
        });
      }
      const ringScale = state !== 'idle' || isSelected ? 1 + Math.sin(elapsed * 3.5) * 0.04 : 1;
      obj.ringMesh.scale.set(ringScale, ringScale, 1);
      obj.ringMaterial.opacity = state !== 'idle' ? 0.88 : isSelected ? 0.68 : 0.35;
    }

    for (const sub of this.subAvatars.values()) {
      if (!sub.avatarGroup.visible) continue;
      animateAvatarPose(sub, sub.visualState, elapsed, { variant: 'sub' });
      sub.ringMaterial.opacity = sub.visualState !== 'idle' ? 0.82 : 0.32;
    }

    for (const cs of this.campusStations.values()) {
      animateAvatarPose(cs, cs.visualState, elapsed, { variant: 'campus' });
      cs.ringMaterial.opacity = cs.visualState !== 'idle' ? 0.85 : 0.32;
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
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }

    for (const obj of this.stations.values()) {
      obj.tagElement.removeEventListener('click', obj.tagClickHandler);
      obj.bubbleElement.removeEventListener('click', obj.bubbleClickHandler);
    }
    this.stations.clear();
    for (const sub of this.subAvatars.values()) {
      sub.tagElement.removeEventListener('click', sub.tagClickHandler);
    }
    this.subAvatars.clear();
    for (const cs of this.campusStations.values()) {
      cs.tagElement.removeEventListener('click', cs.tagClickHandler);
      cs.bubbleElement.removeEventListener('click', cs.bubbleClickHandler);
    }
    this.campusStations.clear();
    this.baseClickableMeshes.length = 0;
    this.clickableMeshes.length = 0;

    this.controls.removeEventListener('start', this.handleControlsStart);
    this.controls.removeEventListener('change', this.handleControlsChange);
    this.controls.removeEventListener('end', this.handleControlsEnd);
    this.controls.dispose();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    dom.removeEventListener('pointercancel', this.handlePointerCancel);
    dom.removeEventListener('wheel', this.handleWheel);

    const geometries = new Set<THREE.BufferGeometry>(this.envGeometries);
    const materials = new Set<THREE.Material>(this.envMaterials);
    const textures = new Set<THREE.Texture>();

    const collectMat = (mat: THREE.Material | undefined): void => {
      if (!mat) return;
      if (!this.dioramaPool.owns(mat)) materials.add(mat);
      const rec = mat as unknown as Record<string, unknown>;
      for (const key of ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'alphaMap']) {
        const val = rec[key];
        if (val instanceof THREE.Texture && !this.dioramaPool.owns(val)) {
          textures.add(val);
        }
      }
    };

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
      if (obj instanceof THREE.Mesh) {
        if (!this.dioramaPool.owns(obj.geometry)) geometries.add(obj.geometry);
        if (Array.isArray(obj.material)) obj.material.forEach(collectMat);
        else collectMat(obj.material);
      } else if (obj instanceof THREE.Light) {
        obj.shadow?.map?.dispose();
      }
    });

    this.dioramaPool.dispose();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    this.envGeometries.clear();
    this.envMaterials.clear();
    this.scene.clear();

    if (dom.parentNode === this.container) this.container.removeChild(dom);
    if (this.labelRenderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.labelRenderer.domElement);
    }

    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
