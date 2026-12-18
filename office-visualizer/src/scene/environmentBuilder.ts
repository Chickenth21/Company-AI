import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import {
  CAMPUS_WING_ROOMS,
  type CampusFloorStyle,
} from './campusLayout';
import {
  MEETING_CENTER_3D,
  MEETING_SEATS,
  OFFICE_ROOMS,
  ROLE_STATIONS,
} from './officeLayout';
import type { ProceduralDioramaPool } from './proceduralDiorama';

export interface OfficeEnvironmentBuildResult {
  meetingLampMat: THREE.MeshStandardMaterial;
  envGeometries: Set<THREE.BufferGeometry>;
  envMaterials: Set<THREE.Material>;
}

const CORE_FLOOR_STYLES: Record<string, CampusFloorStyle> = {
  executive: 'wood',
  meeting_room: 'terrazzo',
  product_arch: 'terrazzo',
  engineering: 'tech_ops',
  qa_review: 'terrazzo',
};

const GLASS_PARTITIONS: ReadonlyArray<[number, number, number, number, number]> = [
  [-7.4, -7.65, 5.2, 0.07, 1.45],
  [0, -7.65, 5.4, 0.07, 1.45],
  [7.4, -7.65, 5.2, 0.07, 1.45],
  [-3.4, 3.5, 0.07, 7.4, 1.65],
  [3.4, 3.5, 0.07, 7.4, 1.65],
  [-8.6, -0.4, 3.8, 0.07, 1.45],
  [-4.1, -0.4, 1.4, 0.07, 1.45],
  [-2.1, -0.4, 2.2, 0.07, 1.45],
  [2.1, -0.4, 2.2, 0.07, 1.45],
  [4.1, -0.4, 1.4, 0.07, 1.45],
  [8.6, -0.4, 3.8, 0.07, 1.45],
  [-3.0, -2.1, 3.8, 0.07, 1.65],
  [3.0, -2.1, 3.8, 0.07, 1.65],
  [-5.0, -4.85, 0.07, 5.4, 1.65],
  [5.0, -4.85, 0.07, 5.4, 1.65],
  [5.8, -2.1, 1.3, 0.07, 1.65],
  [9.95, -2.1, 1.1, 0.07, 1.65],
  [10.5, -4.85, 0.07, 5.4, 1.65],
  [-11.0, -4.8, 0.07, 5.2, 1.5],
  [-11.0, 2.3, 0.07, 5.2, 1.5],
  [-0.1, -11.2, 0.07, 4.4, 1.45],
];

const PLANT_PLACEMENTS: ReadonlyArray<[number, number, number]> = [
  [-9.8, -6.7, 1.1],
  [9.8, -6.7, 1.0],
  [-9.8, 6.7, 0.95],
  [9.8, 6.7, 0.95],
  [-2.6, 6.7, 0.85],
  [-16.6, -6.5, 0.9],
];

export function buildOfficeEnvironmentScene(
  scene: THREE.Scene,
  dioramaPool: ProceduralDioramaPool
): OfficeEnvironmentBuildResult {
  const envGeometries = new Set<THREE.BufferGeometry>();
  const envMaterials = new Set<THREE.Material>();

  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    envGeometries.add(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    envMaterials.add(mat);
    return mat;
  };
  const addTrackedMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    opts?: { castShadow?: boolean; receiveShadow?: boolean; scale?: number }
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    if (opts?.scale !== undefined) mesh.scale.setScalar(opts.scale);
    if (opts?.castShadow !== undefined) mesh.castShadow = opts.castShadow;
    if (opts?.receiveShadow !== undefined) mesh.receiveShadow = opts.receiveShadow;
    scene.add(mesh);
    return mesh;
  };

  // Ánh sáng: đúng 1 DirectionalLight castShadow = true
  const hemi = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.15);
  hemi.position.set(0, 18, 0);
  scene.add(hemi);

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
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#dbeafe', 0.45);
  rimLight.position.set(-14, 10, -12);
  scene.add(rimLight);

  const glassFrameMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.4, roughness: 0.45 })
  );
  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.24,
      roughness: 0.15,
      metalness: 0.1,
    })
  );
  const potMat = trackMat(new THREE.MeshStandardMaterial({ color: '#c26d3a', roughness: 0.78 }));
  const canopyMainMat = trackMat(new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.68 }));
  const canopyTopMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.65 }));
  const potGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.21, 0.42, 16));
  const canopyMainGeo = trackGeo(new THREE.SphereGeometry(0.42, 18, 14));
  const canopyTopGeo = trackGeo(new THREE.SphereGeometry(0.28, 16, 12));

  const slabMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9, metalness: 0.04 })
  );
  const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.72 }));

  for (const [x, z, w, d] of [
    [0, 0.1, 22.4, 16.4],
    [-14.3, -1.2, 6.4, 12.6],
    [-0.2, -11.2, 21.6, 6.0],
  ]) {
    addTrackedMesh(trackGeo(new RoundedBoxGeometry(w, 0.45, d, 3, 0.12)), slabMat, [x, -0.225, z], {
      receiveShadow: true,
    });
    addTrackedMesh(
      trackGeo(new RoundedBoxGeometry(w + 0.16, 0.14, d + 0.16, 2, 0.05)),
      trimMat,
      [x, -0.44, z]
    );
  }

  addTrackedMesh(
    trackGeo(new RoundedBoxGeometry(21.2, 0.05, 1.85, 2, 0.04)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: dioramaPool.textures.woodFloorTex,
        color: '#f1f5f9',
        roughness: 0.85,
      })
    ),
    [0, 0.025, -1.25],
    { receiveShadow: true }
  );

  // Tường hậu Campus Bắc (northWall không castShadow) + Tường Tây Studio
  const wallMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.85 }));
  addTrackedMesh(trackGeo(new RoundedBoxGeometry(28.4, 3.1, 0.26, 2, 0.06)), wallMat, [-3.4, 1.55, -14.2], {
    castShadow: false,
    receiveShadow: true,
  });
  addTrackedMesh(trackGeo(new RoundedBoxGeometry(0.26, 2.8, 12.8, 2, 0.06)), wallMat, [-17.45, 1.4, -1.2], {
    receiveShadow: true,
  });

  // InstancedMesh lam gỗ ốp tường hậu
  const louverGeo = trackGeo(new RoundedBoxGeometry(0.14, 2.7, 0.08, 2, 0.02));
  const louverMat = trackMat(new THREE.MeshStandardMaterial({ color: '#b47844', roughness: 0.72 }));
  const louverInst = new THREE.InstancedMesh(louverGeo, louverMat, 18);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 18; i += 1) {
    dummy.position.set(-10.2 + i * 1.18, 1.5, -14.02);
    dummy.updateMatrix();
    louverInst.setMatrixAt(i, dummy.matrix);
  }
  louverInst.instanceMatrix.needsUpdate = true;
  scene.add(louverInst);

  // Biển hiệu HQ trên tường Bắc
  addTrackedMesh(
    trackGeo(new RoundedBoxGeometry(5.8, 1.38, 0.08, 2, 0.03)),
    dioramaPool.mats.bezelMat,
    [0, 2.35, -13.98]
  );
  addTrackedMesh(
    trackGeo(new THREE.PlaneGeometry(5.55, 1.18)),
    trackMat(new THREE.MeshStandardMaterial({ map: dioramaPool.textures.hqSignTex, roughness: 0.35 })),
    [0, 2.35, -13.93]
  );

  // 3 ô cửa sổ kính trang trí trên northWall (không castShadow)
  const northWindowFrameGeo = trackGeo(new RoundedBoxGeometry(2.4, 1.18, 0.08, 2, 0.02));
  const northWindowPaneGeo = trackGeo(new THREE.PlaneGeometry(2.22, 1.0));
  for (const wx of [-13.8, -9.2, 5.6]) {
    addTrackedMesh(northWindowFrameGeo, glassFrameMat, [wx, 2.05, -14.08], { castShadow: false });
    addTrackedMesh(northWindowPaneGeo, glassMat, [wx, 2.05, -14.035], { castShadow: false });
  }

  const getFloorTexture = (style: CampusFloorStyle): THREE.Texture => {
    const { textures } = dioramaPool;
    if (style === 'wood') return textures.woodFloorTex;
    if (style === 'carpet') return textures.carpetGridTex;
    if (style === 'tech_ops') return textures.techOpsFloorTex;
    return textures.terrazzoFloorTex;
  };

  const addRoomFloorAndBadge = (room: {
    name: string;
    accentHex: string;
    floorHex: string;
    center3D: [number, number];
    size3D: [number, number];
    badge3D: [number, number, number];
    floorStyle: CampusFloorStyle;
  }): void => {
    addTrackedMesh(
      trackGeo(new RoundedBoxGeometry(room.size3D[0], 0.06, room.size3D[1], 3, 0.06)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: getFloorTexture(room.floorStyle),
          color: room.floorHex,
          roughness: 0.85,
        })
      ),
      [room.center3D[0], 0.03, room.center3D[1]],
      { receiveShadow: true }
    );
    const badge = document.createElement('div');
    badge.className = 'office-room-badge';
    badge.textContent = room.name;
    badge.style.borderColor = room.accentHex;
    const obj = new CSS2DObject(badge);
    obj.position.set(...room.badge3D);
    scene.add(obj);
  };

  for (const room of OFFICE_ROOMS) {
    addRoomFloorAndBadge({
      ...room,
      floorStyle: CORE_FLOOR_STYLES[room.id] ?? 'terrazzo',
    });
  }
  for (const wing of CAMPUS_WING_ROOMS) {
    addRoomFloorAndBadge(wing);
  }

  for (const [x, z, width, depth, height] of GLASS_PARTITIONS) {
    addTrackedMesh(
      trackGeo(new RoundedBoxGeometry(width, height, depth, 2, 0.02)),
      glassMat,
      [x, height / 2 + 0.04, z]
    );
    addTrackedMesh(
      trackGeo(new RoundedBoxGeometry(width + 0.04, 0.08, depth + 0.04, 2, 0.02)),
      glassFrameMat,
      [x, 0.06, z]
    );
    addTrackedMesh(
      trackGeo(new RoundedBoxGeometry(width + 0.04, 0.06, depth + 0.04, 2, 0.02)),
      glassFrameMat,
      [x, height + 0.05, z]
    );
  }

  // Nội thất Phòng Họp (7.9, -4.9)
  addTrackedMesh(
    trackGeo(new THREE.CylinderGeometry(1.02, 1.02, 0.09, 32)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.42 })),
    [MEETING_CENTER_3D[0], 0.72, MEETING_CENTER_3D[2]],
    { castShadow: true, receiveShadow: true }
  );
  addTrackedMesh(
    trackGeo(new THREE.CylinderGeometry(0.16, 0.4, 0.7, 20)),
    dioramaPool.mats.deskLegMat,
    [MEETING_CENTER_3D[0], 0.35, MEETING_CENTER_3D[2]]
  );
  const meetingLampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      emissive: new THREE.Color('#94a3b8'),
      emissiveIntensity: 0.25,
      roughness: 0.3,
    })
  );
  addTrackedMesh(
    trackGeo(new THREE.SphereGeometry(0.14, 18, 14)),
    meetingLampMat,
    [MEETING_CENTER_3D[0], 0.88, MEETING_CENTER_3D[2]]
  );

  const meetChairGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.25, 0.42, 18));
  const meetChairMat = trackMat(new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.65 }));
  for (const station of ROLE_STATIONS) {
    const seat = MEETING_SEATS[station.id].seatPos;
    addTrackedMesh(meetChairGeo, meetChairMat, [seat[0], 0.22, seat[2]], { castShadow: true });
  }

  // Đạo cụ đặc thù các phòng & cánh mới
  const kpiBoard = dioramaPool.buildWallBoard('kpi', 2.8, 1.3);
  kpiBoard.position.set(-5.6, 1.75, -13.95);
  scene.add(kpiBoard);

  const moodBoard = dioramaPool.buildWallBoard('moodboard', 2.4, 1.2);
  moodBoard.position.set(-14.3, 1.55, -7.25);
  scene.add(moodBoard);

  const rackA = dioramaPool.buildServerRack42U();
  rackA.position.set(1.1, 0, -13.3);
  scene.add(rackA);

  const rackB = dioramaPool.buildServerRack42U();
  rackB.position.set(9.5, 0, -13.3);
  scene.add(rackB);

  const softbox = dioramaPool.buildSoftboxTripod();
  softbox.position.set(-16.6, 0, 3.6);
  softbox.rotation.y = 0.6;
  scene.add(softbox);

  const easel = dioramaPool.buildEasel();
  easel.position.set(-11.8, 0, -0.4);
  easel.rotation.y = -0.4;
  scene.add(easel);

  // Đạo cụ lõi: Kanban BA, PC LED Dev, QA Checklist, Sofa tiếp khách
  const boardGeo = trackGeo(new RoundedBoxGeometry(0.1, 1.3, 2.5, 2, 0.03));
  addTrackedMesh(boardGeo, dioramaPool.mats.deskLightMat, [-10.45, 1.4, 3.3]);
  addTrackedMesh(
    trackGeo(new RoundedBoxGeometry(0.42, 0.75, 0.62, 3, 0.06)),
    dioramaPool.mats.bezelMat,
    [2.4, 0.42, 3.3],
    { castShadow: true }
  );
  addTrackedMesh(boardGeo, dioramaPool.mats.deskLightMat, [10.45, 1.4, 3.3]);

  addTrackedMesh(
    trackGeo(new RoundedBoxGeometry(2.4, 0.42, 0.95, 3, 0.1)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.75 })),
    [-7.9, 0.25, -5.9],
    { castShadow: true }
  );
  addTrackedMesh(
    trackGeo(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 24)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.55 })),
    [-7.9, 0.38, -4.5],
    { castShadow: true }
  );

  for (const [px, pz, scale] of PLANT_PLACEMENTS) {
    addTrackedMesh(potGeo, potMat, [px, 0.21 * scale, pz], {
      scale,
      castShadow: true,
      receiveShadow: true,
    });
    addTrackedMesh(canopyMainGeo, canopyMainMat, [px, 0.68 * scale, pz], {
      scale,
      castShadow: true,
    });
    addTrackedMesh(
      canopyTopGeo,
      canopyTopMat,
      [px + 0.14 * scale, 0.96 * scale, pz - 0.08 * scale],
      { scale, castShadow: true }
    );
  }

  return { meetingLampMat, envGeometries, envMaterials };
}
