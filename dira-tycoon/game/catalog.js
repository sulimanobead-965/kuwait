// Building catalogue: the models players choose from when they build (CC0 packs, see assets/catalog/LICENSE.txt).
import * as THREE from "./vendor/three.module.min.js?v=54";
import { dioramaBuilding, dioramaTile, TILE_TOP } from "./diorama.js?v=54";

const r = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => "m" + (a + i));
// ids per building level (1 houses, 2 apartment block, 3 tower, 4 mall / big facility); d1..d4 are the hand-made dioramas
export const CATALOG = {
  1: ["d1", ...r(10, 30), ...r(75, 78)],
  2: ["d2", ...r(1, 8), ...r(31, 44), ...r(79, 92)],
  3: ["d3", ...r(45, 51), ...r(93, 100)],
  4: ["d4", ...r(52, 71), "m9", ...r(72, 74)],
};
export const CAT_SRC = (id) => {
  const n = +id.slice(1); if (id[0] === "d") return "Tycoon";
  return n <= 9 ? "KayKit" : n <= 30 ? "Kenney" : n <= 51 ? "Kenney" : n <= 74 ? "Kenney" : "Quaternius";
};
export const thumbURL = (id) => `game/assets/catalog/thumbs/${id}.jpg?v=54`;
export const validModel = (id, level) => typeof id === "string" && (CATALOG[level] || []).includes(id);
export const randomModel = (level) => { const l = CATALOG[level] || []; return l[Math.floor(Math.random() * l.length)] || null; };

let LIB = null, loading = null;
export const catalogReady = () => !!LIB;
export function loadCatalog(base = "game/assets/catalog/") {
  if (loading) return loading;
  loading = (async () => {
    const meta = await (await fetch(base + "catalog.json?v=54")).json();
    const bin = await (await fetch(base + "catalog.bin?v=54")).arrayBuffer();
    const mats = {};
    for (const [kit, file] of Object.entries(meta.kits)) {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 });
      if (file) { const t = await new THREE.TextureLoader().loadAsync(base + file + "?v=54"); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.magFilter = THREE.NearestFilter; m.map = t; }
      mats[kit] = m;
    }
    const lib = {};
    for (const [id, d] of Object.entries(meta.models)) {
      const q = new Uint16Array(bin, d.pos, d.v * 3), pos = new Float32Array(d.v * 3), [sx, sy, sz] = d.size.map((x) => x || 1);
      for (let i = 0; i < d.v; i++) { pos[i * 3] = (q[i * 3] / 65535 - 0.5) * sx; pos[i * 3 + 1] = (q[i * 3 + 1] / 65535) * sy; pos[i * 3 + 2] = (q[i * 3 + 2] / 65535 - 0.5) * sz; }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(bin, d.nor, d.v * 3), 3, true));
      if (d.uv >= 0) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(bin, d.uv, d.v * 2), 2));
      g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(bin, d.col, d.v * 3), 3, true));
      g.setIndex(new THREE.BufferAttribute(d.idx32 ? new Uint32Array(bin, d.idx, d.i) : new Uint16Array(bin, d.idx, d.i), 1));
      lib[id] = { geo: g, mat: mats[d.kit], size: d.size };
    }
    LIB = lib; return lib;
  })().catch((e) => { console.warn("catalog", e); loading = null; throw e; });
  return loading;
}

const MAXH = [0, 1.7, 3.2, 6.2, 6.6];
// the building shown on a lot: a chosen catalogue model on a paved tile, or the level's diorama
export function catalogBuilding(level, color, id) {
  const m = id && id[0] === "m" && LIB && LIB[id];
  if (!m) return dioramaBuilding(id && id[0] === "d" ? +id[1] : level, color);
  const g = dioramaTile(color);
  const mesh = new THREE.Mesh(m.geo, m.mat); mesh.castShadow = mesh.receiveShadow = true;
  const foot = Math.max(m.size[0], m.size[2]) || 1;
  const s = Math.min(2.0 / foot, MAXH[level] / (m.size[1] || 1));
  mesh.scale.setScalar(s); mesh.position.y = TILE_TOP;
  g.add(mesh); return g;
}
