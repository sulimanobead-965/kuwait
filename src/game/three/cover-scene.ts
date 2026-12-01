/**
 * The animated cover of the game: a small Kuwait City diorama — Kuwait Towers,
 * Liberation Tower, the Grand Mosque, Seif Palace, Al Hamra and a few towers —
 * on a round island ringed by a beach and a gently moving sea, with cars on the
 * ring road, a dhow sailing round and gulls overhead. The camera opens close on
 * the towers' spheres and pulls back in a slow arc to reveal the city (the
 * hook), then keeps orbiting. `frame(t)` draws the scene at time t (seconds),
 * so the same code runs live or frame by frame for a recording.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createBuildingObject, setModelPolish } from "./models.ts";
import { cityMaterials } from "./palette.ts";
import { carGeometry, palmGeometry } from "./scenery.ts";
import type { Kind } from "../catalog.ts";

const ISLAND = 7.2;
const ROAD = 6.1;

const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

function roundSlab(r: number, h: number, tint: string, segs = 64) {
  const g = new THREE.CylinderGeometry(r, r * 1.01, h, segs);
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: tint, roughness: 0.85 }));
}

function dhow() {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: "#8a5a32", roughness: 0.7 });
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.9, 14, 1, false, Math.PI / 2, Math.PI), wood);
  hull.rotation.z = Math.PI / 2;
  hull.scale.set(1, 1, 1);
  hull.position.y = 0.22;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.04, 0.6), new THREE.MeshStandardMaterial({ color: "#c49a64" }));
  deck.position.y = 0.22;
  const prow = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.6, 6), wood);
  prow.rotation.z = -Math.PI / 2.6;
  prow.position.set(1.1, 0.38, 0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.9, 6), wood);
  mast.position.set(0.1, 1.15, 0);
  const sailShape = new THREE.Shape();
  sailShape.moveTo(-0.9, 0);
  sailShape.quadraticCurveTo(0.1, 0.2, 0.75, 1.7);
  sailShape.lineTo(0.55, 0);
  sailShape.closePath();
  const sail = new THREE.Mesh(
    new THREE.ShapeGeometry(sailShape, 8),
    new THREE.MeshStandardMaterial({ color: "#f6efe0", side: THREE.DoubleSide, roughness: 0.9 }),
  );
  sail.position.set(0.05, 0.35, 0.03);
  const flag = new THREE.Group();
  ["#1f8a3c", "#ffffff", "#c8102e"].forEach((c, i) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.06), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    s.position.set(0.15, -i * 0.06, 0);
    flag.add(s);
  });
  flag.position.set(-0.85, 0.75, 0);
  group.add(hull, deck, prow, mast, sail, flag);
  group.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  return group;
}

function gull() {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([0, 0, 0, -0.35, 0.08, -0.08, -0.05, 0, 0.06, 0, 0, 0, 0.35, 0.08, -0.08, 0.05, 0, 0.06], 3),
  );
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide }));
}

export function createCover(canvas: HTMLCanvasElement, opts: { pixelRatio?: number } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(opts.pixelRatio ?? Math.min(2, window.devicePixelRatio || 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#10294d");
  scene.fog = new THREE.Fog("#10294d", 26, 60);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.25;

  const sun = new THREE.DirectionalLight("#ffd9a8", 2.6);
  sun.position.set(9, 14, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0006;
  scene.add(sun, new THREE.HemisphereLight("#bfe3ff", "#b89a6a", 1.25));

  // Sea: a wide disc whose surface swells, light at the beach, deep further out.
  const seaGeo = new THREE.RingGeometry(0.01, 60, 96, 48);
  seaGeo.rotateX(-Math.PI / 2);
  const seaColors = new Float32Array(seaGeo.attributes.position!.count * 3);
  const near = new THREE.Color("#3fd0d4"),
    far = new THREE.Color("#0d3f78"),
    tmp = new THREE.Color();
  const sp = seaGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i += 1) {
    const d = Math.hypot(sp.getX(i), sp.getZ(i));
    tmp.copy(near).lerp(far, Math.min(1, Math.max(0, (d - ISLAND) / 14)));
    seaColors.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  seaGeo.setAttribute("color", new THREE.BufferAttribute(seaColors, 3));
  const sea = new THREE.Mesh(
    seaGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.35, transparent: true, opacity: 0.96 }),
  );
  sea.receiveShadow = true;
  const seaBase = Float32Array.from(sp.array as Float32Array);
  scene.add(sea);
  // White foam ring at the beach.
  const foam = new THREE.Mesh(
    new THREE.RingGeometry(ISLAND + 0.55, ISLAND + 0.95, 96),
    new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55 }),
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.y = 0.02;
  scene.add(foam);

  // Island: beach, stone rim, lawn, a paved ring road.
  const beach = roundSlab(ISLAND + 0.7, 0.5, "#e8d1a0");
  beach.position.y = -0.15;
  const rim = roundSlab(ISLAND, 0.5, "#cdb68c");
  rim.position.y = 0.05;
  const lawn = roundSlab(ISLAND - 0.08, 0.06, "#5d9b48");
  lawn.position.y = 0.33;
  const road = new THREE.Mesh(
    new THREE.RingGeometry(ROAD - 0.42, ROAD + 0.42, 96),
    new THREE.MeshStandardMaterial({ color: "#454b52", roughness: 0.9 }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.365;
  const dash = new THREE.Mesh(
    new THREE.RingGeometry(ROAD - 0.02, ROAD + 0.02, 96),
    new THREE.MeshBasicMaterial({ color: "#f3e7c4" }),
  );
  dash.rotation.x = -Math.PI / 2;
  dash.position.y = 0.37;
  const plaza = roundSlab(1.6, 0.04, "#e6dcc6");
  plaza.position.y = 0.37;
  for (const m of [beach, rim, lawn, road, plaza]) m.receiveShadow = true;
  scene.add(beach, rim, lawn, road, dash, plaza);

  // Buildings: the polished style (rounded edges, baked shading) for the cover.
  setModelPolish(true);
  const mats = cityMaterials();
  mats.windows.color.set("#ffcf7a");
  mats.windows.emissive.set("#ff9f3a");
  mats.windows.emissiveIntensity = 0.7;
  mats.glass.roughness = 0.1;
  mats.glass.metalness = 0.55;
  const city = new THREE.Group();
  city.position.y = 0.36;
  const place = (kind: Kind, x: number, z: number, level = 3, scale = 1, ry = 0) => {
    const { object } = createBuildingObject(kind, level, 0, mats);
    object.position.set(x, 0, z);
    object.scale.setScalar(scale);
    object.rotation.y = ry;
    object.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
    });
    city.add(object);
  };
  // Low buildings in front (toward the camera), towers behind.
  place("kuwait", 0, 0.4, 3, 1.25);
  place("mosque", 3.0, 1.7, 3, 1.05, -0.3);
  place("palace", -1.2, 3.7, 3, 1.0, 0.2);
  place("modern", 1.9, 3.9, 3, 0.8);
  place("villa", -3.6, 2.2, 3, 0.8);
  place("liberation", -3.0, -1.1, 3, 1.05);
  place("shop", -4.5, 0.9, 5, 0.75);
  place("tower", 4.4, -1.5, 5, 0.8);
  place("hamra", 0.9, -3.9, 3, 0.95);
  place("tijaria", -1.1, -4.3, 3, 0.9);
  place("nbk", 2.9, -3.5, 3, 0.85);
  place("apartments", -3.4, -3.6, 5, 0.85);
  scene.add(city);
  setModelPolish(false);

  // Palms round the road.
  const palms = new THREE.InstancedMesh(palmGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true }), 40);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 40; i += 1) {
    const a = (i / 40) * Math.PI * 2;
    const r = i % 2 ? ROAD + 0.75 : ROAD - 0.75;
    m4.compose(
      new THREE.Vector3(Math.cos(a) * r, 0.36, Math.sin(a) * r),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a * 3),
      new THREE.Vector3().setScalar(0.75 + (i % 3) * 0.08),
    );
    palms.setMatrixAt(i, m4);
  }
  palms.castShadow = true;
  scene.add(palms);

  // Cars on the ring road, both ways.
  const paints = ["#ffffff", "#d0302c", "#f0b92a", "#c4cad0", "#2f6fc0", "#ffffff", "#2b2f33", "#d0302c"];
  const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.2 });
  const cars = [carGeometry("sedan"), carGeometry("suv")].map((g) => {
    const mesh = new THREE.InstancedMesh(g, carMat, 8);
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  });
  const col = new THREE.Color();
  for (let i = 0; i < 16; i += 1) cars[i % 2]!.setColorAt(i >> 1, col.set(paints[i % paints.length]!));

  const boat = dhow();
  boat.scale.setScalar(0.9);
  scene.add(boat);
  const gulls = Array.from({ length: 6 }, () => {
    const g = gull();
    scene.add(g);
    return g;
  });

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const q = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    pos = new THREE.Vector3();

  function resize(w: number, h: number) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Keep the island in frame on a tall phone screen.
    camera.fov = w / h < 0.8 ? 52 : 40;
    camera.updateProjectionMatrix();
  }

  function frame(t: number) {
    // Sea swell.
    for (let i = 0; i < sp.count; i += 1) {
      const x = seaBase[i * 3]!,
        z = seaBase[i * 3 + 2]!;
      sp.setY(i, 0.06 * Math.sin(x * 0.6 + t * 1.4) + 0.05 * Math.sin(z * 0.8 - t * 1.1));
    }
    sp.needsUpdate = true;
    seaGeo.computeVertexNormals();
    (foam.material as THREE.MeshBasicMaterial).opacity = 0.4 + 0.2 * Math.sin(t * 2);
    foam.scale.setScalar(1 + 0.012 * Math.sin(t * 1.6));
    // Cars.
    for (let i = 0; i < 16; i += 1) {
      const dir = i % 4 < 2 ? 1 : -1;
      const a = (i / 16) * Math.PI * 2 + dir * t * 0.22;
      const r = ROAD + dir * 0.2;
      pos.set(Math.cos(a) * r, 0.37, Math.sin(a) * r);
      q.setFromAxisAngle(up, -a + (dir > 0 ? Math.PI : 0));
      m4.compose(pos, q, new THREE.Vector3(1.6, 1.6, 1.6));
      cars[i % 2]!.setMatrixAt(i >> 1, m4);
    }
    for (const c of cars) c.instanceMatrix.needsUpdate = true;
    // Dhow sailing round, bobbing.
    const ba = t * 0.12 + 1;
    boat.position.set(Math.cos(ba) * (ISLAND + 3.2), 0.02 + 0.05 * Math.sin(t * 2.1), Math.sin(ba) * (ISLAND + 3.2));
    boat.rotation.set(0.04 * Math.sin(t * 1.7), -ba - Math.PI, 0.05 * Math.sin(t * 2.1));
    // Gulls circling above the towers.
    gulls.forEach((g, i) => {
      const a = t * 0.5 + i * 1.1;
      const r = 3.5 + (i % 3);
      g.position.set(Math.cos(a) * r, 6.5 + i * 0.35 + 0.2 * Math.sin(t * 3 + i), Math.sin(a) * r);
      g.rotation.set(0, -a, 0);
      g.scale.set(1, 1 + 0.6 * Math.sin(t * 9 + i), 1);
    });
    // Camera: the hook. Open close on the towers' spheres, pull back and rise
    // in an arc to reveal the island, then orbit slowly.
    const k = ease(t / 4.2);
    const yaw = 0.55 + t * 0.09 + (1 - k) * 0.5;
    const dist = 3.2 + k * 16.5;
    const height = 3.2 + k * 9.5;
    const look = new THREE.Vector3(0, 3.4 - k * 2.2, 0);
    camera.position.set(Math.sin(yaw) * dist, height, Math.cos(yaw) * dist);
    camera.lookAt(look);
    renderer.render(scene, camera);
  }

  function dispose() {
    renderer.dispose();
    pmrem.dispose();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
    });
  }

  return { frame, resize, dispose };
}
