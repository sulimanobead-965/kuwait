// Player buildings and landmarks as small isometric "diorama" models: cream walls, teal glass,
// wooden pergolas, palms and planters on a paved tile. Each model is merged into one mesh per material.
import * as THREE from "./vendor/three.module.min.js?v=71";
import { MAT } from "./scenery.js?v=71";

const BASE = 0.12;                  // height of the paved tile; buildings stand on it
let M = null;
function mats() {
  if (M) return M;
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
  const [c, x] = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; return [c, c.getContext("2d")]; })();
  x.fillStyle = "#cbb999"; x.fillRect(0, 0, 256, 256);
  const tones = ["#ecdfc7", "#e4d4b8", "#f1e7d3", "#dccaab", "#e8dac0"];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = tones[(i * 7 + j * 3 + ((i * j) % 5)) % tones.length]; x.fillRect(i * 32 + 1.5, j * 32 + 1.5, 29, 29); }
  const pav = new THREE.CanvasTexture(c); pav.colorSpace = THREE.SRGBColorSpace; pav.anisotropy = 8;
  M = {
    paver: std("#ffffff", { map: pav, roughness: 0.9 }),
    slab: std("#d6c4a4", { roughness: 0.9 }),
    wall: std("#e8d8bb"),
    roof: std("#efe2ca"),
    trim: std("#f5ecdb", { roughness: 0.6 }),
    glass: std("#3d8c9b", { roughness: 0.12, metalness: 0.35 }),
    dark: std("#26313c", { roughness: 0.25, metalness: 0.3 }),
    wood: std("#9a5631", { roughness: 0.7 }),
    shade: std("#6b4a35", { roughness: 0.9 }),
    terra: std("#c8653b"),
    navy: std("#2f4c72"),
    pot: std("#b8693e"),
    leaf: std("#5f8f34", { roughness: 0.85, flatShading: true }),
    leafDark: std("#4d7d2c", { roughness: 0.85, flatShading: true }),
    trunk: std("#8b6a46", { roughness: 0.9 }),
    frond: std("#4f8a36", { roughness: 0.8, side: THREE.DoubleSide }),
    pool: std("#4aa3c4", { roughness: 0.15, metalness: 0.2 }),
    water: std("#2fb6c2", { roughness: 0.2, metalness: 0.1 }),
    rail: std("#6a5a4a", { roughness: 0.6 }),
    mosaic: std("#2f80c0", { roughness: 0.3, metalness: 0.35 }),
  };
  return M;
}

// collects transformed geometries per material, then merges them
class Kit {
  constructor() { this.parts = new Map(); this.extra = {}; }
  add(geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, "YXZ")), new THREE.Vector3(1, 1, 1));
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g); return this;
  }
  // box standing on y (its bottom), centred on x/z
  box(w, h, d, mat, x = 0, y = 0, z = 0, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, ry); }
  cyl(rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 28) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y + h / 2, z); }
  build(color) {
    const g = new THREE.Group();
    for (const [mat, list] of this.parts) {
      let n = 0; for (const p of list) n += p.attributes.position.count;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
      for (const p of list) {
        const c = p.attributes.position.count;
        pos.set(p.attributes.position.array, o * 3);
        if (!p.attributes.normal) p.computeVertexNormals();
        nor.set(p.attributes.normal.array, o * 3);
        if (p.attributes.uv) uv.set(p.attributes.uv.array, o * 2);
        o += c;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mat !== M.water; mesh.receiveShadow = true; g.add(mesh);
    }
    return g;
  }
}

// ---------------------------------------------------------------- props
function tile(k, w = 2.5, d = 2.5) {
  const m = mats();
  k.box(w, BASE - 0.01, d, m.slab, 0, 0, 0);
  const top = new THREE.PlaneGeometry(w - 0.04, d - 0.04); top.rotateX(-Math.PI / 2);
  k.add(top, m.paver, 0, BASE, 0);
}
function bush(k, x, y, z, r = 0.09, dark = false) {
  const m = mats(); k.add(new THREE.IcosahedronGeometry(r, 0), dark ? m.leafDark : m.leaf, x, y + r * 0.7, z, x * 7 + z * 3);
}
function planter(k, x, z, w = 0.36, d = 0.14, ry = 0) {
  const m = mats(); const y = BASE;
  k.box(w, 0.08, d, m.trim, x, y, z, ry);
  const n = Math.max(1, Math.round(w / 0.13)), ca = Math.cos(ry), sa = Math.sin(ry);
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * w - w / 2; bush(k, x + u * ca, y + 0.07, z - u * sa, 0.065, i % 2 === 1); }
}
function pot(k, x, y, z, s = 1) {
  const m = mats(); k.cyl(0.06 * s, 0.045 * s, 0.11 * s, m.pot, x, y, z, 12); bush(k, x, y + 0.1 * s, z, 0.06 * s);
}
function palm(k, x, z, h = 1.0, y = BASE, dir = 0.6, lean = 0.12) {
  const m = mats(); const segs = 7, dx = Math.cos(dir), dz = Math.sin(dir);
  let tx = x, tz = z;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs, off0 = lean * h * t0 * t0, off1 = lean * h * t1 * t1;
    const r0 = 0.045 - 0.018 * t0, r1 = 0.045 - 0.018 * t1, sh = h / segs;
    const g = new THREE.CylinderGeometry(r1, r0 * 1.08, sh * 1.03, 7);
    const ang = Math.atan2(off1 - off0, sh);
    g.rotateX(ang); g.rotateY(-dir + Math.PI / 2);
    k.add(g, m.trunk, x + dx * (off0 + off1) / 2, y + sh * (i + 0.5), z + dz * (off0 + off1) / 2);
    tx = x + dx * off1; tz = z + dz * off1;
  }
  const top = y + h;
  for (let i = 0; i < 9; i++) {
    const f = new THREE.PlaneGeometry(0.16, 0.62 * (0.85 + (i % 3) * 0.08), 2, 6); const p = f.attributes.position;
    for (let v = 0; v < p.count; v++) { const yy = p.getY(v) / (0.62) + 0.5, w = Math.sin(Math.PI * Math.min(1, yy * 1.05 + 0.05)); p.setX(v, p.getX(v) * w); p.setY(v, yy * 0.62); p.setZ(v, -yy * yy * 0.42); }
    f.computeVertexNormals();
    f.rotateX(-Math.PI / 2 + 0.5); f.rotateY((i / 9) * Math.PI * 2 + (i % 2) * 0.2);
    k.add(f, m.frond, tx, top, tz);
  }
  for (let i = 0; i < 3; i++) k.add(new THREE.SphereGeometry(0.03, 6, 4), m.shade, tx + Math.cos(i * 2.1) * 0.04, top - 0.03, tz + Math.sin(i * 2.1) * 0.04);
}
// glass windows with a light frame on all four walls of a w×d block; y = sill height
function windows(k, cx, cz, w, d, y, wh, opts = {}) {
  const m = mats(); const ww = opts.ww || 0.16, gap = opts.gap || 0.32, skip = opts.skip || [];
  for (let s = 0; s < 4; s++) {
    if (skip.includes(s)) continue;
    const a = s * Math.PI / 2, len = s % 2 ? d : w, half = s % 2 ? w / 2 : d / 2;
    const n = Math.max(1, Math.floor((len - 0.1) / gap));
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) * (len / n) - len / 2;
      const px = cx + Math.cos(a) * u + Math.sin(a) * (half + 0.006), pz = cz - Math.sin(a) * u + Math.cos(a) * (half + 0.006);
      k.add(new THREE.BoxGeometry(ww + 0.04, wh + 0.04, 0.02), m.trim, px, y + wh / 2, pz, a);
      k.add(new THREE.BoxGeometry(ww, wh, 0.03), m.glass, px, y + wh / 2, pz, a);
      if (wh > 0.2) k.add(new THREE.BoxGeometry(0.012, wh, 0.036), m.trim, px, y + wh / 2, pz, a);
    }
  }
}
// flat roof slab with a slightly larger lip
function slab(k, w, d, y, x = 0, z = 0, mat) { const m = mats(); k.box(w + 0.06, 0.06, d + 0.06, mat || m.roof, x, y, z); }

// ---------------------------------------------------------------- level 1: Kuwaiti villa
function villa(k, color) {
  const m = mats(); const y0 = BASE;
  k.box(1.5, 0.62, 1.15, m.wall, 0, y0, -0.05);
  slab(k, 1.5, 1.15, y0 + 0.62, 0, -0.05);
  k.box(1.25, 0.55, 0.85, m.wall, -0.08, y0 + 0.68, -0.15);
  slab(k, 1.25, 0.85, y0 + 1.23, -0.08, -0.15);
  k.box(0.5, 0.2, 0.4, m.wall, -0.1, y0 + 1.29, -0.2); slab(k, 0.5, 0.4, y0 + 1.49, -0.1, -0.2);
  // terrace parapet on the lower roof
  k.box(1.5, 0.08, 0.04, m.trim, 0, y0 + 0.68, 0.51);
  windows(k, 0, -0.05, 1.5, 1.15, y0 + 0.14, 0.34, { skip: [0], gap: 0.36 });
  windows(k, -0.08, -0.15, 1.25, 0.85, y0 + 0.8, 0.3, { skip: [0], gap: 0.36 });
  // front: door, windows, mashrabiya
  const fz = 0.525;
  k.box(0.2, 0.42, 0.03, m.wood, 0.0, y0, fz); k.box(0.24, 0.03, 0.04, m.trim, 0, y0 + 0.42, fz);
  for (const x of [-0.5, -0.27, 0.27]) { k.box(0.17, 0.34, 0.02, m.trim, x, y0 + 0.14, fz); k.box(0.13, 0.3, 0.03, m.glass, x, y0 + 0.16, fz); }
  const mz = 0.28;
  k.box(0.3, 0.38, 0.03, m.wood, -0.08, y0 + 0.78, mz);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) k.box(0.04, 0.04, 0.02, m.shade, -0.08 - 0.105 + i * 0.07, y0 + 0.81 + j * 0.065, mz + 0.012);
  for (const x of [-0.5, 0.35]) { k.box(0.17, 0.3, 0.02, m.trim, x, y0 + 0.8, mz); k.box(0.13, 0.26, 0.03, m.glass, x, y0 + 0.82, mz); }
  // pergola over the side terrace
  const px = 0.62, pz = 0.78;
  for (const [dx, dz] of [[-0.22, -0.2], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]]) k.box(0.04, 0.5, 0.04, m.wood, px + dx, y0, pz + dz);
  for (let i = 0; i < 6; i++) k.box(0.5, 0.03, 0.035, m.wood, px, y0 + 0.5, pz - 0.22 + i * 0.088);
  k.box(0.03, 0.04, 0.48, m.wood, px - 0.22, y0 + 0.47, pz); k.box(0.03, 0.04, 0.48, m.wood, px + 0.22, y0 + 0.47, pz);
  // steps, planters, palm, accent mat in the owner's colour
  k.box(0.32, 0.04, 0.12, m.trim, 0, y0, fz + 0.08);
  k.box(0.3, 0.012, 0.18, k.extra.accent, 0, y0 + 0.04, fz + 0.2);
  planter(k, -0.55, 0.85); planter(k, -0.62, -0.95, 0.5); pot(k, 0.27, y0, 0.65);
  palm(k, -0.62, 0.32, 0.6, y0 + 0.68, 0.4, 0.1);
  palm(k, 0.95, -0.85, 0.85, y0, 2.4);
}

// ---------------------------------------------------------------- level 2: arcade building with shops
function arcadeWall(w, h, n, r, depth) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0);
  const step = w / n, sh = h - r - 0.1;
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + step * (i + 0.5);
    s.lineTo(cx - r, 0); s.lineTo(cx - r, sh); s.absarc(cx, sh, r, Math.PI, 0, true); s.lineTo(cx + r, 0);
  }
  s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 });
}
function arcade(k, color) {
  const m = mats(); const y0 = BASE, W = 1.9, D = 1.35, H = 0.72;
  // back block + arcade front wall with a shaded gallery behind it
  k.box(W, H, D - 0.3, m.wall, 0, y0, -0.15);
  k.box(W - 0.06, H - 0.04, 0.28, m.shade, 0, y0, D / 2 - 0.17);
  k.add(arcadeWall(W, H, 4, 0.17, 0.08), m.wall, 0, y0, D / 2 - 0.08);
  k.box(0.06, H, 0.3, m.wall, -W / 2 + 0.03, y0, D / 2 - 0.17); k.box(0.06, H, 0.3, m.wall, W / 2 - 0.03, y0, D / 2 - 0.17);
  // side windows
  windows(k, 0, -0.15, W, D - 0.3, y0 + 0.2, 0.3, { skip: [0], gap: 0.38 });
  // awnings (owner colour alternating with navy / terracotta)
  const aw = [k.extra.accent, m.navy, m.terra, k.extra.accent];
  for (let i = 0; i < 4; i++) {
    const cx = -W / 2 + (W / 4) * (i + 0.5);
    k.add(new THREE.BoxGeometry(0.36, 0.02, 0.2), aw[i], cx, y0 + 0.5, D / 2 + 0.07, 0, 0.45);
    k.box(0.36, 0.05, 0.015, aw[i], cx, y0 + 0.42, D / 2 + 0.16);
    pot(k, cx - 0.11, y0, D / 2 + 0.2, 1.1);
    k.cyl(0.05, 0.06, 0.1, m.pot, cx + 0.1, y0, D / 2 + 0.22, 10);
    k.add(new THREE.SphereGeometry(0.05, 8, 6), m.terra, cx + 0.1, y0 + 0.12, D / 2 + 0.22);
  }
  // cornice with dentils
  slab(k, W, D, y0 + H);
  for (let i = 0; i < 22; i++) k.box(0.035, 0.05, 0.035, m.trim, -W / 2 + 0.05 + i * ((W - 0.1) / 21), y0 + H - 0.05, D / 2 + 0.035);
  // upper floor with wooden shutters
  const uy = y0 + H + 0.06;
  k.box(1.45, 0.5, 0.95, m.wall, 0, uy, -0.15); slab(k, 1.45, 0.95, uy + 0.5, 0, -0.15);
  for (let i = 0; i < 5; i++) k.box(0.13, 0.22, 0.03, m.wood, -0.48 + i * 0.24, uy + 0.14, 0.33);
  windows(k, 0, -0.15, 1.45, 0.95, uy + 0.14, 0.22, { skip: [0], gap: 0.34 });
  // rooftop pavilion
  const ry = uy + 0.56;
  for (const [dx, dz] of [[-0.18, -0.12], [0.18, -0.12], [-0.18, -0.42], [0.18, -0.42]]) k.box(0.05, 0.3, 0.05, m.wall, dx, ry, dz);
  k.box(0.44, 0.06, 0.38, m.roof, 0, ry + 0.3, -0.27);
  k.box(0.44, 0.08, 0.04, m.trim, 0, ry, 0.33);
  planter(k, -0.9, 0.9, 0.4, 0.13); planter(k, 0.9, 0.9, 0.4, 0.13);
}

// ---------------------------------------------------------------- level 3: round stepped glass tower
function roundTower(k) {
  const m = mats(); const y0 = BASE;
  // podium lobby
  k.box(1.3, 0.42, 0.9, m.wall, 0, y0, 0.15);
  k.box(1.1, 0.3, 0.03, m.glass, 0, y0 + 0.04, 0.61);
  for (let i = 0; i < 6; i++) k.box(0.02, 0.3, 0.04, m.trim, -0.55 + i * 0.22, y0 + 0.04, 0.62);
  slab(k, 1.3, 0.9, y0 + 0.42, 0, 0.15);
  k.box(0.6, 0.04, 0.2, m.trim, 0, y0, 0.74); k.box(0.5, 0.04, 0.12, m.trim, 0, y0 + 0.04, 0.72);
  // three tiers
  const tiers = [[0.78, 1.5], [0.66, 1.35], [0.52, 1.1]];
  let y = y0 + 0.42, cz = -0.12;
  for (const [r, h] of tiers) {
    k.cyl(r, r, h, m.glass, 0, y, cz, 40);
    const floors = Math.round(h / 0.27);
    for (let f = 0; f <= floors; f++) k.cyl(r + 0.02, r + 0.02, 0.035, m.trim, 0, y + (f / floors) * h - 0.017, cz, 40);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; k.add(new THREE.BoxGeometry(0.03, h, 0.03), m.trim, Math.cos(a) * (r + 0.008), y + h / 2, cz + Math.sin(a) * (r + 0.008)); }
    k.cyl(r + 0.08, r + 0.08, 0.07, m.roof, 0, y + h, cz, 40);
    y += h + 0.07;
  }
  // roof garden + railing
  k.cyl(0.36, 0.36, 0.12, m.wall, 0, y, cz, 24);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; bush(k, Math.cos(a) * 0.4, y, cz + Math.sin(a) * 0.4, 0.05); }
  for (let i = 0; i < 4; i++) k.box(0.025, 0.25, 0.025, m.wall, -0.15 + i * 0.1, y + 0.12, cz - 0.15);
  k.box(0.34, 0.025, 0.06, m.wall, 0, y + 0.37, cz - 0.15);
  k.box(0.4, 0.015, 0.4, k.extra.accent, 0, y + 0.12, cz + 0.05);
  palm(k, -0.85, 0.55, 1.05, y0, 2.6); palm(k, 0.85, 0.65, 0.85, y0, 0.4);
  planter(k, -0.5, 0.95, 0.45); planter(k, 0.6, 0.95, 0.35); planter(k, -0.95, -0.7, 0.14, 0.4);
}

// ---------------------------------------------------------------- level 4: terraced tower on a dark podium (mall)
function terraceTower(k) {
  const m = mats(); const y0 = BASE;
  k.box(2.0, 0.5, 1.7, m.dark, 0, y0, -0.05);
  // front colonnade
  k.box(1.9, 0.07, 0.45, m.trim, 0, y0 + 0.5, 0.75);
  for (let i = 0; i < 9; i++) k.box(0.06, 0.5, 0.06, m.wall, -0.88 + i * 0.22, y0, 0.93);
  k.box(1.9, 0.1, 0.05, m.trim, 0, y0 + 0.48, 0.95);
  for (let i = 0; i < 3; i++) k.box(0.8 - i * 0.1, 0.035, 0.08, m.trim, 0, y0 + i * 0.035, 1.02 + 0.08 - i * 0.07);
  k.box(1.98, 0.08, 1.68, m.roof, 0, y0 + 0.5, -0.05);
  // stepped glass rings, each with a planted terrace and a slight lean back
  let y = y0 + 0.58, r = 0.92;
  for (let i = 0; i < 8; i++) {
    const h = 0.4, cz = -0.12 - i * 0.045, ri = r - 0.08;
    k.cyl(ri, ri, h, m.glass, 0, y, cz, 40);
    for (let j = 0; j < 18; j++) { const a = (j / 18) * Math.PI * 2; k.add(new THREE.BoxGeometry(0.025, h, 0.025), m.trim, Math.cos(a) * (ri + 0.005), y + h / 2, cz + Math.sin(a) * (ri + 0.005)); }
    k.cyl(r, r, 0.07, m.wall, 0, y + h, cz, 40);
    const nb = Math.round(r * 14);
    for (let j = 0; j < nb; j++) { const a = (j / nb) * Math.PI * 2 + i; if (Math.sin(a) < -0.2 && i < 7) continue; bush(k, Math.cos(a) * (r - 0.06), y + h + 0.04, cz + Math.sin(a) * (r - 0.06), 0.075, j % 3 === 0); }
    y += h + 0.07; r -= 0.065;
  }
  // rooftop pool
  const cz = -0.12 - 8 * 0.045;
  k.cyl(r + 0.06, r + 0.06, 0.08, m.wall, 0, y, cz, 40);
  k.cyl(r - 0.06, r - 0.06, 0.09, m.pool, 0, y + 0.005, cz, 40);
  k.cyl(r + 0.07, r + 0.07, 0.03, k.extra.accent, 0, y - 0.03, cz, 40);
  palm(k, -0.9, 0.55, 1.0, y0 + 0.58, 2.6, 0.1); palm(k, 0.75, 0.55, 0.9, y0 + 0.58, 0.5, 0.1);
  planter(k, -1.0, 1.05, 0.35); planter(k, 1.0, 1.05, 0.35);
}

export function dioramaBuilding(level, color) {
  mats();
  const k = new Kit(); k.extra.accent = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
  tile(k);
  if (level <= 1) villa(k, color);
  else if (level === 2) arcade(k, color);
  else if (level === 3) roundTower(k);
  else terraceTower(k);
  return k.build();
}

// ---------------------------------------------------------------- Kuwait Towers on a seafront island
// Kuwait Towers, modelled on a photo: thick white shafts ending in long needles, turquoise
// diamond-pattern disc skin, a flange and restaurant glass on the big sphere, a glass band on the upper one.
let KT = null;
function towerMats() {
  if (KT) return KT;
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const x = c.getContext("2d");
  x.fillStyle = "#3d8f9e"; x.fillRect(0, 0, 1024, 512);
  const pal = ["#1a6f88", "#22849c", "#2e9bb0", "#41adbd", "#5cbfc8", "#86d0d3"];
  let sd = 5; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const cols = 96, rows = 48, dx = 1024 / cols, dy = 512 / rows;
  const tri = (v, p) => Math.abs(((v % p) + p) % p - p / 2) / (p / 2);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const cx = (i + (j % 2) * 0.5) * dx, cy = (j + 0.5) * dy, d = (tri(i + j, 10) + tri(i - j + 400, 10)) / 2;
    const k = Math.max(0, Math.min(pal.length - 1, Math.floor(d * (pal.length - 0.01) + (R() - 0.5) * 1.2)));
    x.fillStyle = pal[k]; x.beginPath(); x.arc(cx, cy, dx * 0.52, 0, Math.PI * 2); x.fill();
    x.fillStyle = "rgba(255,255,255,0.18)"; x.beginPath(); x.arc(cx - dx * 0.1, cy - dy * 0.12, dx * 0.15, 0, Math.PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });
  return (KT = {
    concrete: std("#ffffff", { emissive: "#e8e4dc", emissiveIntensity: 0.3 }), white: std("#ffffff", { roughness: 0.4, emissive: "#e8e4dc", emissiveIntensity: 0.3 }),
    skin: std("#ffffff", { map: t, emissiveMap: t, emissive: "#ffffff", emissiveIntensity: 0.3, roughness: 0.3, metalness: 0.35 }), glass: std("#24333f", { roughness: 0.05, metalness: 0.8 }),
    rose: std("#d9a7a0", { roughness: 0.92 }), step: std("#b7bcbe", { roughness: 0.9 }), stepDark: std("#9aa0a3", { roughness: 0.9 }), pad: std("#c9c4ba", { roughness: 0.8 }),
  });
}
export function dioramaKuwaitTowers() {
  const m = towerMats(), g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, shadow = true) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; g.add(o); return o; };
  const disc = (r0, r1, h, mat, x, y, z, n = 64) => add(new THREE.CylinderGeometry(r0, r1, h, n), mat, x, y + h / 2, z, false);
  const lathe = (prof, x, z, y0) => add(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 32), m.concrete, x, y0, z);
  // plaza: grey steps and rose paving (Ras Ajuza)
  disc(1.08, 1.12, 0.06, m.stepDark, 0, 0, 0); disc(1.0, 1.03, 0.06, m.step, 0, 0.05, 0); disc(0.93, 0.93, 0.06, m.rose, 0, 0.1, 0);
  const y0 = 0.16, T1 = [0.38, -0.12], T2 = [-0.55, 0.32], T3 = [-0.38, -0.62];
  for (const [x, z] of [T1, T2, T3]) disc(0.22, 0.24, 0.02, m.pad, x, y0, z, 32);
  // main tower (187 m): big sphere, restaurant flange + glass, upper observation sphere, needle
  lathe([[0.25, 0], [0.22, 0.3], [0.215, 2.2], [0.18, 2.5], [0.14, 3.3], [0.13, 4.1], [0.11, 4.75], [0.085, 5.0], [0.045, 5.6], [0.001, 6.25]], T1[0], T1[1], y0);
  const R1 = 0.66, c1 = y0 + 2.82; add(new THREE.SphereGeometry(R1, 48, 32), m.skin, T1[0], c1, T1[1]);
  const ry = R1 * 0.42, rr = Math.sqrt(R1 * R1 - ry * ry), gy = ry - 0.12, gr = Math.sqrt(R1 * R1 - gy * gy) + 0.012;
  add(new THREE.CylinderGeometry(rr * 1.13, rr * 1.13, 0.04, 48), m.white, T1[0], c1 + ry, T1[1]);
  add(new THREE.CylinderGeometry(gr, gr, 0.12, 48), m.glass, T1[0], c1 + ry - 0.06, T1[1]);
  const R2 = 0.33, c2 = y0 + 4.42; add(new THREE.SphereGeometry(R2, 40, 24), m.skin, T1[0], c2, T1[1]);
  add(new THREE.CylinderGeometry(R2 * 1.015, R2 * 1.015, R2 * 0.36, 40, 1, true), m.glass, T1[0], c2, T1[1]);
  for (const dy of [-0.19, 0.19]) add(new THREE.TorusGeometry(R2 * 1.02, 0.01, 6, 40).rotateX(Math.PI / 2), m.white, T1[0], c2 + R2 * dy, T1[1], false);
  // second tower (147 m): one sphere
  lathe([[0.19, 0], [0.17, 0.3], [0.165, 1.9], [0.11, 2.6], [0.09, 3.3], [0.055, 4.1], [0.001, 4.9]], T2[0], T2[1], y0);
  add(new THREE.SphereGeometry(0.46, 48, 32), m.skin, T2[0], y0 + 2.3, T2[1]);
  // lighting tower (113 m): plain needle
  lathe([[0.14, 0], [0.12, 0.4], [0.09, 1.6], [0.055, 2.8], [0.001, 3.8]], T3[0], T3[1], y0);
  return g;
}

// paved tile with a few planters, used under catalogue models
export function dioramaTile(color) {
  mats(); const k = new Kit(); k.extra.accent = new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
  tile(k); planter(k, -0.95, 1.05, 0.4); planter(k, 0.95, 1.05, 0.4);
  k.box(2.5, 0.02, 0.08, k.extra.accent, 0, BASE - 0.02, 1.25);
  return k.build();
}
export const TILE_TOP = BASE;
