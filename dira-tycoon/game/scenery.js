// المشهد البصري: الأرض والبحر والطرق والمدينة والنخيل والقوارب — كلها مولّدة بالكود.
import * as THREE from "./vendor/three.module.min.js?v=64";

export const TOP = 0.25;            // height of plot surface
const SEA = 0, KW = 1, NB = 2;      // mask classes: sea, Kuwait land, neighbouring land

// ---------------------------------------------------------------- helpers
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
function tex(c, repeat = false) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
function merge(geoms) {
  const pos = [], nor = [];
  for (const g of geoms) { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

// ---------------------------------------------------------------- textures
export function skyTexture() {
  const [c, x] = canvas(2, 256); const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#7cbfe3"); g.addColorStop(0.55, "#bfe0ee"); g.addColorStop(1, "#f3ead8");
  x.fillStyle = g; x.fillRect(0, 0, 2, 256); return tex(c);
}
export function sandTexture() {
  const [c, x] = canvas(256, 256); const r = rng(7);
  x.fillStyle = "#e6cc9c"; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) { const v = r(); x.fillStyle = v < 0.5 ? `rgba(196,160,104,${0.08 + r() * 0.12})` : `rgba(255,244,214,${0.1 + r() * 0.15})`; x.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2); }
  for (let i = 0; i < 14; i++) { x.strokeStyle = `rgba(200,165,110,${0.06 + r() * 0.06})`; x.lineWidth = 6 + r() * 10; x.beginPath(); const y = r() * 256; x.moveTo(-10, y); x.bezierCurveTo(80, y + 30 * (r() - 0.5), 170, y + 30 * (r() - 0.5), 270, y); x.stroke(); }
  return tex(c, true);
}
// Realistic desert sand: multi-octave value noise, wind ripples, gravel; returns colour map + matching normal map.
export function realSandTexture(N = 1024) {
  const r = rng(21), G = 64, grid = new Float32Array(G * G).map(() => r());
  const vn = (x, y, f) => { x *= f / N * G; y *= f / N * G; const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const g = (a, b) => grid[((b % G + G) % G) * G + ((a % G + G) % G)], sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (g(xi, yi) * (1 - sx) + g(xi + 1, yi) * sx) * (1 - sy) + (g(xi, yi + 1) * (1 - sx) + g(xi + 1, yi + 1) * sx) * sy; };
  const hgt = new Float32Array(N * N), [c, x] = canvas(N, N), img = x.createImageData(N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) {
    const big = vn(i, y, 1) * 0.55 + vn(i, y, 2) * 0.3 + vn(i, y, 4) * 0.15, mid = vn(i + 300, y, 8), fine = vn(i, y + 500, 32);
    const warp = vn(i + 99, y + 77, 3) * 40, rip = Math.sin((y + warp + i * 0.5) * 2 * Math.PI * 58 / N) * 0.5 + 0.5;
    const h = big * 0.6 + rip * 0.18 * (0.4 + mid) + fine * 0.12; hgt[y * N + i] = h;
    const t = big, grain = (r() - 0.5) * 18, peb = r() < 0.004 ? -40 - r() * 40 : 0;
    const cr = 214 + (t - 0.5) * 46 + rip * 8 + grain + peb, cg = 192 + (t - 0.5) * 40 + rip * 7 + grain + peb, cb = 150 + (t - 0.5) * 30 + rip * 5 + grain * 0.8 + peb;
    const k = (y * N + i) * 4; d[k] = cr; d[k + 1] = cg; d[k + 2] = cb; d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const [nc, nx] = canvas(N, N), ni = nx.createImageData(N, N), nd = ni.data, at = (a, b) => hgt[((b + N) % N) * N + ((a + N) % N)];
  for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) {
    const dx = (at(i + 1, y) - at(i - 1, y)) * 6, dy = (at(i, y + 1) - at(i, y - 1)) * 6, l = Math.hypot(dx, dy, 1), k = (y * N + i) * 4;
    nd[k] = (-dx / l * 0.5 + 0.5) * 255; nd[k + 1] = (dy / l * 0.5 + 0.5) * 255; nd[k + 2] = (1 / l * 0.5 + 0.5) * 255; nd[k + 3] = 255;
  }
  nx.putImageData(ni, 0, 0);
  const map = tex(c, true), normal = new THREE.CanvasTexture(nc); normal.wrapS = normal.wrapT = THREE.RepeatWrapping; normal.anisotropy = 8;
  return { map, normal };
}
function windowTexture(floors, cols, wall, win, lit = 0.15, band = null) {
  const [c, x] = canvas(128, 256); const r = rng(floors * 31 + cols);
  x.fillStyle = wall; x.fillRect(0, 0, 128, 256);
  const fh = 256 / floors, cw = 128 / cols;
  for (let f = 0; f < floors; f++) {
    if (band) { x.fillStyle = band; x.fillRect(0, f * fh + fh * 0.8, 128, fh * 0.14); }
    for (let k = 0; k < cols; k++) {
      x.fillStyle = r() < lit ? "#f6e7b8" : win;
      x.fillRect(k * cw + cw * 0.18, f * fh + fh * 0.2, cw * 0.64, fh * 0.52);
      x.fillStyle = "rgba(255,255,255,0.35)"; x.fillRect(k * cw + cw * 0.18, f * fh + fh * 0.2, cw * 0.64, fh * 0.08);
    }
  }
  x.fillStyle = "rgba(0,0,0,0.10)"; x.fillRect(0, 252, 128, 4);
  return tex(c);
}
function mosaicTexture() {
  const [c, x] = canvas(256, 128); x.fillStyle = "#1d5fa8"; x.fillRect(0, 0, 256, 128); const r = rng(3);
  for (let i = 0; i < 900; i++) { x.fillStyle = ["#4fa3d9", "#2bb3a0", "#e8f2f8", "#123f78"][Math.floor(r() * 4)]; x.beginPath(); x.arc(r() * 256, r() * 128, 2 + r() * 2.5, 0, 7); x.fill(); }
  return tex(c);
}

// download with byte progress (0..1); falls back to a plain read when streaming is unavailable
async function fetchBytes(url, onProgress) {
  const r = await fetch(url);
  const total = +r.headers.get("content-length") || 0;
  if (!r.body || !r.body.getReader || !total) { const b = await r.arrayBuffer(); onProgress(1); return b; }
  const reader = r.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onProgress(Math.min(1, got / total)); }
  const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  onProgress(1); return out.buffer;
}
// ---------------------------------------------------------------- Kenney model library (CC0, packed by tools/pack_models.mjs)
export let LIB = null;
export async function loadModels(base, onProgress = () => {}) {
  const meta = await (await fetch(base + "models.json?v=64")).json();
  const bin = await fetchBytes(base + "models.bin?v=64", onProgress);
  const mats = {};
  for (const [kit, file] of Object.entries(meta.kits)) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 });
    if (file) { const t = await new THREE.TextureLoader().loadAsync(base + file + "?v=64"); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.magFilter = THREE.NearestFilter; m.map = t; }
    mats[kit] = m;
  }
  const lib = {};
  for (const [name, d] of Object.entries(meta.models)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(bin, d.pos, d.v * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(bin, d.nor, d.v * 3), 3, true));
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(bin, d.uv, d.v * 2), 2));
    g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(bin, d.col, d.v * 3), 3, true));
    g.setIndex(new THREE.BufferAttribute(d.idx32 ? new Uint32Array(bin, d.idx, d.i) : new Uint16Array(bin, d.idx, d.i), 1));
    lib[name] = { geo: g, mat: mats[d.kit], size: d.size };
  }
  LIB = lib;
  return lib;
}
const names = (prefix, letters) => letters.split("").map((c) => prefix + c);
const SETS = {
  apt: names("building-", "abcdefghijklmn"),
  aptLow: names("low-detail-building-", "abcdefghijlm"),
  glass: names("building-skyscraper-", "abcde"),
  tower: names("low-detail-building-", "abcdefghijlm"),
  ware: names("building-", "abcdefgopqrst"),
  wareLow: names("building-", "dgops"),
  tank: ["detail-tank", "detail-tank-large"],
  container: ["shipping-container-a", "shipping-container-b", "shipping-container-c"],
  shrub: ["rock_smallA", "rock_smallB", "rock_smallC", "rock_smallD", "rock_smallE", "rock_smallFlatA", "rock_smallFlatC", "plant_bush", "plant_bushSmall", "plant_bushLarge", "plant_bushDetailed", "rock_smallFlatA", "cactus_short"],
  yacht: ["boat-speed-a", "boat-speed-b", "boat-speed-c", "boat-speed-d", "boat-speed-e", "boat-fishing-small", "boat-sail-a"],
  ship: ["ship-cargo-a", "ship-cargo-b", "ship-large", "ship-ocean-liner-small", "boat-tug-a", "boat-sail-b"],
};
// a single model instance as a normal mesh (for player buildings, boats, marinas)
export function modelMesh(name, scaleTo, by = "foot") {
  const m = LIB[name]; const mesh = new THREE.Mesh(m.geo, m.mat);
  const s = by === "height" ? scaleTo / m.size[1] : scaleTo / Math.max(m.size[0], m.size[2]);
  mesh.scale.setScalar(s); mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// ---------------------------------------------------------------- materials (shared with main.js)
export const MAT = {};
export function initMaterials() {
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.75, ...o });
  MAT.villaWall = std({ map: windowTexture(2, 3, "#f4ecdc", "#7d8f9e") });
  MAT.villaRoof = std({ color: "#efe6d4" });
  MAT.aptWall = std({ map: windowTexture(8, 5, "#ece2cf", "#6f8597", 0.15, "#fbf6ec") });
  MAT.aptRoof = std({ color: "#dcd2c0" });
  MAT.towerWall = std({ map: windowTexture(18, 6, "#eef1f3", "#6f9cc4", 0.2, "#ffffff"), roughness: 0.4, metalness: 0.1 });
  MAT.glass = std({ map: windowTexture(20, 5, "#5f9cc8", "#bfe0f4", 0.05), roughness: 0.2, metalness: 0.15 });
  MAT.warehouse = std({ color: "#c9c6bf" });
  MAT.roofTop = std({ color: "#b8b2a6" });
  MAT.asphalt = std({ color: "#5c6067", roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  MAT.marking = std({ color: "#f2eee2", roughness: 0.9 });   // 1.5 cm above the asphalt; no offset so roundabout islands stay on top
  MAT.corniche = std({ color: "#e9b8a2", roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  MAT.grass = std({ color: "#7fbf4d", roughness: 0.95 });
  MAT.grassDark = std({ color: "#5fa53d", roughness: 0.95 });
  MAT.trunk = std({ color: "#8a6a45" });
  MAT.frond = std({ color: "#4f9a3a", roughness: 0.8, side: THREE.DoubleSide });
  MAT.shrub = std({ color: "#8a9a55" });
  MAT.steel = std({ color: "#5d5f63", metalness: 0.5, roughness: 0.5 });
  MAT.tank = std({ color: "#f1f1ef", metalness: 0.2, roughness: 0.4 });
  MAT.white = std({ color: "#f7f4ee" });
  MAT.mosaic = std({ map: mosaicTexture(), roughness: 0.3, metalness: 0.35 });
  MAT.plaza = std({ color: "#e4b9a6", roughness: 0.9 });
  MAT.hull = std({ color: "#fbfbfb", roughness: 0.35 });
  MAT.sidewalk = std({ color: "#d8d1c3", roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  MAT.beach = std({ color: "#f4e6c4", roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  MAT.ac = std({ color: "#c9ccd0", roughness: 0.6 });
  MAT.deck = std({ color: "#c9a27a", roughness: 0.85 });
  MAT.wake = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.5, depthWrite: false });
  return MAT;
}

// ---------------------------------------------------------------- land / sea mask from the base map image
export class Mask {
  constructor(img, W, H) {
    this.f = 2; this.w = Math.round(W / 2); this.h = Math.round(H / 2);
    const [c, x] = canvas(this.w, this.h); x.drawImage(img, 0, 0, this.w, this.h);
    const d = x.getImageData(0, 0, this.w, this.h).data;
    this.cls = new Uint8Array(this.w * this.h);
    for (let i = 0; i < this.cls.length; i++) {
      const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
      this.cls[i] = b > r + 25 ? SEA : Math.abs(r - 222) + Math.abs(g - 192) + Math.abs(b - 140) < 70 ? KW : NB;
    }
  }
  at(px, py) { const x = clamp(Math.round(px / this.f), 0, this.w - 1), y = clamp(Math.round(py / this.f), 0, this.h - 1); return this.cls[y * this.w + x]; }
  isSea(px, py) { return this.at(px, py) === SEA; }
}
function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += src[y * w + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { tmp[y * w + x] = s / (2 * r + 1); s += src[y * w + clamp(x + r + 1, 0, w - 1)] - src[y * w + clamp(x - r, 0, w - 1)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s / (2 * r + 1); s += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x]; } }
  return out;
}
// Ground texture: turquoise shallows + foam near shore, deep blue offshore, sandy neighbouring land.
export function groundTexture(mask) {
  const { w, h, cls } = mask;
  let land = new Float32Array(w * h); for (let i = 0; i < land.length; i++) land[i] = cls[i] === SEA ? 0 : 1;
  let near = land; for (let k = 0; k < 3; k++) near = boxBlur(near, w, h, 7);
  let wide = land; for (let k = 0; k < 2; k++) wide = boxBlur(wide, w, h, 26);
  const [c, x] = canvas(w, h); const img = x.createImageData(w, h); const d = img.data; const r = rng(11);
  const deep = [18, 92, 138], mid = [28, 140, 178], shallow = [62, 196, 205], foam = [236, 246, 240];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < w * h; i++) {
    let col;
    if (cls[i] === SEA) {
      const n = near[i], wd = wide[i];
      col = mix(deep, mid, clamp(wd * 2.2, 0, 1));
      col = mix(col, shallow, clamp((n - 0.04) * 3.2, 0, 1));
      if (n > 0.36) col = mix(col, foam, clamp((n - 0.36) * 4, 0, 0.85));
    } else {
      const v = (r() - 0.5) * 14;
      col = cls[i] === KW ? [232 + v, 207 + v, 158 + v] : [222 + v, 200 + v, 160 + v];
    }
    d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  // water info: R = sea, G = closeness to shore (for animated foam)
  const [wc, wx] = canvas(w, h); const wimg = wx.createImageData(w, h); const wd = wimg.data;
  for (let i = 0; i < w * h; i++) { const sea = cls[i] === SEA; wd[i * 4] = sea ? 255 : 0; wd[i * 4 + 1] = sea ? Math.round(near[i] * 255) : 0; wd[i * 4 + 3] = 255; }
  wx.putImageData(wimg, 0, 0);
  const water = new THREE.CanvasTexture(wc); water.colorSpace = THREE.NoColorSpace;
  return { map: tex(c), water };
}

// Animated water on the ground material: rippling normals, glossy sea, moving shore foam.
export function applyWater(material, water) {
  const uniforms = { uTime: { value: 0 }, uWater: { value: water } };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = "uniform float uTime;\nuniform sampler2D uWater;\n" + sh.fragmentShader
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec4 wInfo = texture2D(uWater, vMapUv);
        float isSea = wInfo.r;
        float band = smoothstep(0.22, 0.40, wInfo.g) * (1.0 - smoothstep(0.55, 0.75, wInfo.g));
        float surf = 0.5 + 0.5 * sin(wInfo.g * 70.0 - uTime * 1.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.99, 0.98), isSea * band * surf * 0.55);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.16, isSea);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec2 wp = vMapUv * vec2(900.0, 860.0);
        vec3 wn = vec3(sin(wp.x * 0.9 + uTime * 1.3) + sin(wp.x * 0.37 + wp.y * 0.61 - uTime * 0.9),
                       0.0,
                       cos(wp.y * 0.83 - uTime * 1.1) + cos(wp.x * 0.52 - wp.y * 0.29 + uTime * 0.7));
        normal = normalize(normal + (viewMatrix * vec4(wn * 0.07 * isSea, 0.0)).xyz);`);
  };
  material.customProgramCacheKey = () => "dira-water";
  return uniforms;
}

// ---------------------------------------------------------------- geometry builders
export function ribbonGeometry(segs, width, y) {
  const pos = [];
  for (const [ax, az, bx, bz] of segs) {
    let dx = bx - ax, dz = bz - az; const L = Math.hypot(dx, dz); if (L < 1e-4) continue;
    dx /= L; dz /= L; const nx = -dz * width / 2, nz = dx * width / 2, ex = dx * width / 2, ez = dz * width / 2;
    const p1 = [ax - ex + nx, y, az - ez + nz], p2 = [ax - ex - nx, y, az - ez - nz], p3 = [bx + ex - nx, y, bz + ez - nz], p4 = [bx + ex + nx, y, bz + ez + nz];
    pos.push(...p1, ...p3, ...p2, ...p1, ...p4, ...p3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  // make sure normals point up
  const n = g.attributes.normal.array; for (let i = 1; i < n.length; i += 3) if (n[i] < 0) { n[i - 1] *= -1; n[i] *= -1; n[i + 1] *= -1; }
  return g;
}
// ---------------------------------------------------------------- plant sprites (painted palm / sidr / arfaj)
// Instanced quads that always turn to face the camera around the vertical axis; shadows use the same silhouette.
export const BILL = { value: new THREE.Vector3(1, 0, 0) };
const BILL_VS = `
  vec4 bc = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float bsx = length(instanceMatrix[0].xyz), bsy = length(instanceMatrix[1].xyz);
  float bfl = instanceMatrix[0].z < 0.0 ? -1.0 : 1.0;
  vec3 br = normalize(vec3(uBill.x, 0.0, uBill.z) + vec3(1e-5, 0.0, 0.0));
  vec3 bw = bc.xyz + br * transformed.x * bsx * bfl + vec3(0.0, transformed.y * bsy, 0.0);
  vec4 mvPosition = viewMatrix * vec4(bw, 1.0);
  gl_Position = projectionMatrix * mvPosition;`;
function billboard(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBill = BILL;
    sh.vertexShader = "uniform vec3 uBill;\n" + sh.vertexShader.replace("#include <project_vertex>", BILL_VS)
      .replace("#include <defaultnormal_vertex>", "#include <defaultnormal_vertex>\n  transformedNormal = normalize(vec3(0.0, 0.55, 1.0));");
  };
  return mat;
}
const SPRITE = {};
function spriteMat(name) {
  if (SPRITE[name]) return SPRITE[name];
  const t = new THREE.TextureLoader().load(new URL(`./assets/plants/${name}.png`, import.meta.url).href);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const mat = billboard(new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: "#ffffff", emissiveIntensity: 0.45, alphaTest: 0.5, side: THREE.DoubleSide }));
  const depth = billboard(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: 0.5, side: THREE.DoubleSide }));
  return (SPRITE[name] = { mat, depth });
}
const quadG = new THREE.PlaneGeometry(1, 1); quadG.translate(0, 0.5, 0);
function palmGeometries() {
  const trunk = new THREE.CylinderGeometry(0.035, 0.06, 1, 6); trunk.translate(0, 0.5, 0);
  const fronds = [];
  for (let i = 0; i < 7; i++) {
    const f = new THREE.PlaneGeometry(0.16, 0.62, 1, 3);
    const p = f.attributes.position; for (let k = 0; k < p.count; k++) { const yy = p.getY(k) + 0.31; p.setY(k, yy); p.setZ(k, -yy * yy * 0.55); }
    f.rotateX(-Math.PI / 2 + 0.55); f.rotateY((i / 7) * Math.PI * 2); f.translate(0, 1, 0);
    fronds.push(f);
  }
  return [trunk, merge(fronds)];
}
function pumpjackGeometry() {
  const base = new THREE.BoxGeometry(0.5, 0.08, 0.18); base.translate(0, 0.04, 0);
  const post = new THREE.BoxGeometry(0.06, 0.45, 0.06); post.translate(0, 0.27, 0);
  const beam = new THREE.BoxGeometry(0.7, 0.06, 0.06); beam.rotateZ(0.18); beam.translate(0, 0.5, 0);
  const head = new THREE.BoxGeometry(0.1, 0.22, 0.08); head.translate(0.36, 0.5, 0);
  return merge([base, post, beam, head]);
}

// ---------------------------------------------------------------- polygon tests (map pixel space)
function inside(polys, x, y) {
  for (const poly of polys) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    if (c) return true;
  }
  return false;
}
// the roomiest spot of an area: the inside point farthest from its borders (grid search + refinement)
export function lotSpot(polys) {
  const pts = polys.flat(), xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), best = [0, 0, -1];
  for (let pass = 0; pass < 3; pass++) {
    const n = 20, sx = (x1 - x0) / n, sy = (y1 - y0) / n;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const x = x0 + i * sx, y = y0 + j * sy; if (!inside(polys, x, y)) continue;
      const d = edgeDist(polys, x, y); if (d > best[2]) best = [x, y, d];
    }
    x0 = best[0] - sx * 2; x1 = best[0] + sx * 2; y0 = best[1] - sy * 2; y1 = best[1] + sy * 2;
  }
  return best;
}
export function edgeDist(polys, x, y) {
  let m = Infinity;
  for (const poly of polys) for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i]; const dx = bx - ax, dy = by - ay; const L = dx * dx + dy * dy || 1;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / L, 0, 1); m = Math.min(m, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return m;
}

// ---------------------------------------------------------------- scenery build
// which instances belong to which plot, so a player's construction can clear the generic city there
const REG = new Map();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function reg(pid, mesh, i) { if (pid == null) return; if (!REG.has(pid)) REG.set(pid, []); const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); REG.get(pid).push({ mesh, i, m }); }
export function setPlotScenery(pid, visible) {
  for (const r of REG.get(pid) || []) { r.mesh.setMatrixAt(r.i, visible ? r.m : ZERO); r.mesh.instanceMatrix.needsUpdate = true; }
}
// direction of the longest border edge (map pixels) — the city grid follows it
function mainAngle(polys) {
  let best = 0, ang = 0;
  for (const poly of polys) for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > best) { best = L; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
  return ang;
}
const URBAN = new Set(["سكني", "تجاري", "ساحلي", "حكومي", "تعليمي", "معلم", "شركة", "صناعي"]);
export function buildScenery(data, mask, toWorld, S, density = 1, keep = () => true) {
  const root = new THREE.Group();
  const roadSegs = [], cornicheSegs = [];
  const vbucket = new Map();
  // roads along plot borders; coastal borders become a corniche walkway; national borders get nothing
  for (const p of data.plots) for (const poly of p.polys) for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
    const c1 = mask.at(mx + nx * 10, my + ny * 10), c2 = mask.at(mx - nx * 10, my - ny * 10);
    const [ax, az] = toWorld(a[0], a[1]), [bx, bz] = toWorld(b[0], b[1]);
    if (c1 === SEA || c2 === SEA) cornicheSegs.push([ax, az, bx, bz]);
    else if (c1 === KW && c2 === KW) roadSegs.push([ax, az, bx, bz]);
    const k = Math.round(a[0] / 9) + "," + Math.round(a[1] / 9);
    if (!vbucket.has(k)) vbucket.set(k, { x: a[0], y: a[1], ids: new Set() }); vbucket.get(k).ids.add(p.id);
  }
  // prefer the single shared road network computed from the plot raster (map/roads.py)
  let netJunctions = null;
  if (data.net) {
    const segsOf = (lines) => { const out = []; for (const l of lines) for (let i = 0; i + 1 < l.length; i++) out.push([...toWorld(l[i][0], l[i][1]), ...toWorld(l[i + 1][0], l[i + 1][1])]); return out; };
    roadSegs.length = 0; roadSegs.push(...segsOf(data.net.roads));
    cornicheSegs.length = 0; cornicheSegs.push(...segsOf(data.net.coast));
    netJunctions = data.net.junctions.map(([x, y]) => ({ x, y }));
  }
  const walk = new THREE.Mesh(ribbonGeometry(roadSegs, 0.5, TOP + 0.02), MAT.sidewalk); walk.receiveShadow = true;
  const beach = new THREE.Mesh(ribbonGeometry(cornicheSegs, 1.5, TOP + 0.01), MAT.beach); beach.receiveShadow = true;
  root.add(walk, beach);
  const roads = new THREE.Mesh(ribbonGeometry(roadSegs, 0.32, TOP + 0.03), MAT.asphalt); roads.receiveShadow = true;
  const marks = new THREE.Mesh(ribbonGeometry(roadSegs, 0.04, TOP + 0.045), MAT.marking);
  const corn = new THREE.Mesh(ribbonGeometry(cornicheSegs, 0.55, TOP + 0.038), MAT.corniche); corn.receiveShadow = true;
  root.add(roads, marks, corn);

  // roundabouts where 3+ areas meet
  const JR = rng(9); const junctions = netJunctions || [...vbucket.values()].filter((v) => v.ids.size >= 3 && mask.at(v.x, v.y) === KW && JR() < 0.45);
  const ringG = new THREE.CylinderGeometry(0.46, 0.46, 0.05, 24), islandG = new THREE.CylinderGeometry(0.26, 0.26, 0.06, 24);
  const ringMat = MAT.asphalt.clone(); ringMat.polygonOffset = false;
  const ring = new THREE.InstancedMesh(ringG, ringMat, junctions.length), island = new THREE.InstancedMesh(islandG, MAT.grass, junctions.length);
  const m4 = new THREE.Matrix4();
  junctions.forEach((j, i) => { const [x, z] = toWorld(j.x, j.y); m4.makeTranslation(x, TOP + 0.026, z); ring.setMatrixAt(i, m4); m4.makeTranslation(x, TOP + 0.05, z); island.setMatrixAt(i, m4); });
  island.receiveShadow = true; root.add(ring, island);

  // collect instances
  const I = { villa: [], apt: [], tower: [], glass: [], ware: [], palm: [], park: [], shrub: [], pump: [], tank: [], farm: [], container: [] };
  const R = rng(2026);
  for (const p of data.plots) {
    const xs = p.polys.flat().map((q) => q[0]), ys = p.polys.flat().map((q) => q[1]);
    const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
    const urban = URBAN.has(p.type) && p.area < 45000;
    const placed = [], dim = Math.sqrt(p.area);
    const anchorEx = Math.min(24, dim * 0.3), ks = Math.min(1, dim / 40);
    const tryPlace = (minEdge, minGap, tries = 40) => {
      minEdge *= ks; minGap *= ks;
      for (let t = 0; t < tries; t++) {
        const x = bx0 + R() * (bx1 - bx0), y = by0 + R() * (by1 - by0);
        if (!inside(p.polys, x, y) || mask.at(x, y) !== KW) continue;
        if (Math.hypot(x - p.anchor[0], y - p.anchor[1]) < anchorEx) continue;
        if (edgeDist(p.polys, x, y) < minEdge) continue;
        if (placed.some((q) => Math.hypot(q[0] - x, q[1] - y) < minGap)) continue;
        placed.push([x, y]); return [x, y];
      }
      return null;
    };
    const kept = keep(p), BLD = [I.villa, I.apt, I.tower, I.glass, I.ware, I.tank, I.container];
    // the map starts empty: generic buildings only on the plots kept (government / education); players build the rest
    const put = (arr, x, y, sx, sy, sz, rot = R() * Math.PI) => { if (!kept && BLD.includes(arr)) return; const [wx, wz] = toWorld(x, y); arr.push([wx, wz, sx, sy, sz, rot, undefined, p.id]); };
    if (urban) {
      // orderly blocks: a grid aligned with the area's main street, inner streets every 4th row,
      // every lot kept clear of the border roads
      const th = mainAngle(p.polys), ux = Math.cos(th), uy = Math.sin(th), vx = -uy, vy = ux, rot0 = -th;
      const kind = p.type === "صناعي" || p.type === "شركة" ? "ind" : p.type === "تجاري" || (p.gov === "capital" && p.area < 2600) ? "com" : "res";
      let L = Math.min(kind === "ind" ? 15 : kind === "com" ? 11 : 9.5, Math.max(6, dim / 4.2));
      const cx = p.anchor[0], cy = p.anchor[1], n = Math.ceil(Math.hypot(bx1 - bx0, by1 - by0) / L) + 1;
      const lots = [];
      for (let j = -n; j <= n; j++) {
        if (dim > 90 && ((j % 4) + 4) % 4 === 3) continue;          // inner street row (big areas only)
        for (let i = -n; i <= n; i++) {
          const x = cx + (i + 0.5) * L * ux + (j + 0.5) * L * vx, y = cy + (i + 0.5) * L * uy + (j + 0.5) * L * vy;
          if (!inside(p.polys, x, y) || mask.at(x, y) !== KW) continue;
          if (Math.hypot(x - cx, y - cy) < L * 0.5) continue;                          // keep the label/car spot free
          if (edgeDist(p.polys, x, y) < L * 0.42 + 2.6) continue;                     // clear of roads and sidewalks
          lots.push({ x, y, i, j });
        }
      }
      const fw = L * S;                                               // lot size in world units
      let parkAt = lots.length > 14 ? Math.floor(R() * lots.length) : -1;
      lots.forEach((lot, k) => {
        if (R() > Math.max(density, 0.75)) return;
        const { x, y, j } = lot, r = R(), rot = rot0 + (R() < 0.5 ? 0 : Math.PI);
        if (k === parkAt) { put(I.park, x, y, fw * 0.48, 1, fw * 0.48, 0); for (let q = 0; q < 4; q++) { const a2 = rot0 + q * Math.PI / 2 + Math.PI / 4; put(I.palm, x + Math.cos(a2) * L * 0.42, y + Math.sin(a2) * L * 0.42, 1, 0.9 + R() * 0.3, 1); } return; }
        if (kind === "ind") {
          if (p.type === "شركة" && LIB && r < 0.3) { for (let q = 0; q < 3; q++) for (let w = 0; w < 2; w++) put(I.container, x + (q - 1) * 4.2 * ux + (w - 0.5) * 6 * vx, y + (q - 1) * 4.2 * uy + (w - 0.5) * 6 * vy, fw * 0.32, 1, fw * 0.32, rot0 + Math.PI / 2); }
          else if (r < 0.8) put(I.ware, x, y, fw * 0.82, 0.4 + R() * 0.3, fw * 0.7, rot);
          else put(I.tank, x, y, fw * 0.45, 0.4, fw * 0.45, 0);
        } else if (kind === "com") {
          if (r < 0.3) put(I.glass, x, y, fw * 0.72, 1.8 + R() * 2.6, fw * 0.72, rot);
          else if (r < 0.6) put(I.tower, x, y, fw * 0.72, 1.6 + R() * 2.2, fw * 0.72, rot);
          else put(I.apt, x, y, fw * 0.82, 0.9 + R() * 0.8, fw * 0.75, rot);
        } else {
          if (r < 0.16) put(I.apt, x, y, fw * 0.85, 0.8 + R() * 0.7, fw * 0.75, rot);
          else put(I.villa, x, y, fw * (0.62 + R() * 0.12), 0.3 + R() * 0.2, fw * (0.6 + R() * 0.12), rot);
        }
        // palms line the inner streets
        if (dim > 90 && ((j % 4) + 4) % 4 === 2 && R() < 0.8 * Math.max(density, 0.6)) put(I.palm, x + 0.5 * L * vx, y + 0.5 * L * vy, 1, 0.8 + R() * 0.4, 1);
        else if (R() < (kind === "res" ? 0.3 : 0.15) * Math.max(density, 0.6)) put(I.palm, x + 0.42 * L * ux, y + 0.42 * L * uy, 1, 0.7 + R() * 0.3, 1);
      });
    } else {
      const big = (p.area / 1000) * density;
      if (p.type === "نفط") for (let k = 0; k < clamp(Math.round(big / 5), 4, 26); k++) { const c = tryPlace(12, 30); if (c) put(R() < 0.8 ? I.pump : I.tank, c[0], c[1], ...(R() < 0.8 ? [1, 1, 1] : [0.6, 0.5, 0.6])); }
      if (p.type === "زراعي") for (let k = 0; k < clamp(Math.round(big / 3), 6, 40); k++) { const c = tryPlace(12, 26); if (!c) continue; put(I.farm, c[0], c[1], 1.6 + R() * 1.4, 1, 1.2 + R() * 1, R() * 0.4); for (let q = 0; q < 3; q++) put(I.palm, c[0] + (q - 1) * 6, c[1] - 12, 1, 0.8 + R() * 0.4, 1); }
      if (p.type === "ساحلي" || p.type === "سكني") for (let k = 0; k < clamp(Math.round(big / 2), 6, 50); k++) { const c = tryPlace(6, 12); if (c) { put(I.villa, c[0], c[1], 0.5, 0.35, 0.5); if (R() < 0.7) put(I.palm, c[0] + 4, c[1], 1, 0.9, 1); } }
      for (let k = 0; k < clamp(Math.round(big / 3), 6, 60); k++) { const c = tryPlace(4, 10, 15); if (c) put(I.shrub, c[0], c[1], 0.25 + R() * 0.3, 0.15 + R() * 0.15, 0.25 + R() * 0.3); }
    }
  }

  // rooftop details: AC units and water tanks on homes, crowns / setbacks / antennas on towers
  Object.assign(I, { ac: [], roofTank: [], crown: [], antenna: [], towerUp: [], glassUp: [] });
  const off = (a, ox, oz) => { const c = Math.cos(a[5]), s2 = Math.sin(a[5]); return [a[0] + ox * c + oz * s2, a[1] - ox * s2 + oz * c]; };
  for (const a of LIB ? I.villa : [...I.villa, ...I.apt]) {
    const top = TOP + a[3];
    if (R() < 0.7) { const [x, z] = off(a, a[2] * 0.22, a[4] * 0.2); I.ac.push([x, z, 0.12, 0.08, 0.12, a[5], top, a[7]]); }
    if (R() < 0.6) { const [x, z] = off(a, -a[2] * 0.25, -a[4] * 0.18); I.roofTank.push([x, z, 0.06, 0.12, 0.06, 0, top, a[7]]); }
  }
  if (!LIB) for (const [list, up] of [[I.tower, I.towerUp], [I.glass, I.glassUp]]) for (const a of list) {
    let top = TOP + a[3];
    if (R() < 0.4) { const h = a[3] * 0.35; up.push([a[0], a[1], a[2] * 0.68, h, a[4] * 0.68, a[5], top, a[7]]); top += h; }
    I.crown.push([a[0], a[1], a[2] * 0.5, 0.18, a[4] * 0.5, a[5], top, a[7]]);
    if (R() < 0.35) I.antenna.push([a[0], a[1], 1, 0.7, 1, 0, top + 0.18, a[7]]);
  }

  // instanced meshes
  const q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  const inst = (geo, mat, list, y = TOP, shadow = true, colorFn = null) => {
    if (!list.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, z, sx, sy, sz, rot, yy, pid], i) => { e.set(0, rot, 0); q.setFromEuler(e); m.setMatrixAt(i, m4.compose(ps.set(x, yy ?? y, z), q, sc.set(sx, sy, sz))); if (colorFn) m.setColorAt(i, colorFn(i)); reg(pid, m, i); });
    m.castShadow = shadow; m.receiveShadow = true; root.add(m); return m;
  };
  const unitBox = new THREE.BoxGeometry(1, 1, 1); unitBox.translate(0, 0.5, 0);
  const tint = (cols) => { const r = rng(5); const c = new THREE.Color(); return () => c.set(cols[Math.floor(r() * cols.length)]); };
  inst(unitBox, [MAT.villaWall, MAT.villaWall, MAT.villaRoof, MAT.villaRoof, MAT.villaWall, MAT.villaWall], I.villa, TOP, true, tint(["#ffffff", "#fff6e6", "#f6ead2", "#fdf1dc"]));
  // Kenney models: one InstancedMesh per model variant, scaled to the slot's footprint or height
  const instModels = (set, list, mode, mul = 1, shadow = true) => {
    const groups = new Map(); const r = rng(list.length * 13 + set.length);
    for (const a of list) { const n = set[Math.floor(r() * set.length)]; if (!groups.has(n)) groups.set(n, []); groups.get(n).push(a); }
    for (const [n, items] of groups) {
      const md = LIB[n]; if (!md) continue;
      const foot = Math.max(md.size[0], md.size[2]);
      const m = new THREE.InstancedMesh(md.geo, md.mat, items.length);
      items.forEach((a, i) => {
        const s = (mode === "height" ? Math.min(a[3] / md.size[1], (a[2] * 1.15) / foot) : a[2] / foot) * mul;
        e.set(0, a[5], 0); q.setFromEuler(e); m.setMatrixAt(i, m4.compose(ps.set(a[0], a[6] ?? TOP, a[1]), q, sc.set(s, s, s)));
        reg(a[7], m, i);
      });
      m.castShadow = shadow; m.receiveShadow = true; root.add(m);
    }
  };
  const sprites = (name, list, aspect, hMul) => {
    const sp = spriteMat(name);
    const m = inst(quadG, sp.mat, list.map((a) => { const h = a[3] * hMul; return [a[0], a[1], h * aspect, h, 1, a[5], a[6], a[7]]; }), TOP, density >= 1);   // phones: no plant shadows
    if (m) { m.customDepthMaterial = sp.depth; m.receiveShadow = false; m.frustumCulled = false; }
  };
  if (LIB) {
    const mobile = density < 1;
    instModels(mobile ? SETS.aptLow : SETS.apt, I.apt, "foot", 1, !mobile);
    instModels(SETS.tower, I.tower, "height", 0.85);
    instModels(SETS.glass, I.glass, "height", 0.9);
    instModels(mobile ? SETS.wareLow : SETS.ware, I.ware, "foot", 1, !mobile);
    instModels(SETS.tank, I.tank, "foot", 1);
    instModels(SETS.container, I.container, "foot", 1, false);
    const SR = rng(17), rocks = [], bushes = [];
    for (const a of I.shrub) { const k = SR(); if (k < 0.55) { if (density >= 1 || k < 0.3) bushes.push(a); } else rocks.push(a); }   // fewer bushes on phones
    instModels(SETS.shrub.filter((n) => n.startsWith("rock")), rocks, "foot", 0.9, false);
    sprites("arfaj", bushes.map((a) => [a[0], a[1], 1, a[2] * 1.5, 1, a[5], a[6], a[7]]), 384 / 291, 1);
  } else {
    inst(unitBox, [MAT.aptWall, MAT.aptWall, MAT.aptRoof, MAT.aptRoof, MAT.aptWall, MAT.aptWall], I.apt, TOP, true, tint(["#ffffff", "#f8eedd", "#efe4cf"]));
    inst(unitBox, [MAT.towerWall, MAT.towerWall, MAT.roofTop, MAT.roofTop, MAT.towerWall, MAT.towerWall], I.tower);
    inst(unitBox, [MAT.glass, MAT.glass, MAT.roofTop, MAT.roofTop, MAT.glass, MAT.glass], I.glass);
    inst(unitBox, MAT.warehouse, I.ware);
  }
  inst(unitBox, [MAT.towerWall, MAT.towerWall, MAT.roofTop, MAT.roofTop, MAT.towerWall, MAT.towerWall], I.towerUp);
  inst(unitBox, [MAT.glass, MAT.glass, MAT.roofTop, MAT.roofTop, MAT.glass, MAT.glass], I.glassUp);
  inst(unitBox, MAT.roofTop, I.crown);
  inst(unitBox, MAT.ac, I.ac, TOP, false);
  const rtG = new THREE.CylinderGeometry(1, 1, 1, 10); rtG.translate(0, 0.5, 0); inst(rtG, MAT.tank, I.roofTank, TOP, false);
  const antG = new THREE.CylinderGeometry(0.012, 0.02, 1, 5); antG.translate(0, 0.5, 0); inst(antG, MAT.steel, I.antenna, TOP, false);
  const PR = rng(31), palms = [], sidrs = [];
  for (const a of I.palm) (PR() < 0.22 ? sidrs : palms).push(a);
  sprites("palm", palms, 338 / 512, 1.75);
  sprites("sidr", sidrs, 512 / 436, 1.25);
  inst(new THREE.CylinderGeometry(1, 1, 0.04, 20), MAT.grass, I.park, TOP + 0.02, false);
  if (!LIB) inst(new THREE.IcosahedronGeometry(1, 0), MAT.shrub, I.shrub, TOP + 0.05);
  inst(pumpjackGeometry(), MAT.steel, I.pump);
  const tankG = new THREE.CylinderGeometry(0.5, 0.5, 1, 16); tankG.translate(0, 0.5, 0); if (!LIB) inst(tankG, MAT.tank, I.tank);
  const farmG = new THREE.BoxGeometry(1, 0.03, 1); inst(farmG, MAT.grassDark, I.farm, TOP + 0.015, false);
  return root;
}

// ---------------------------------------------------------------- landmarks
export function kuwaitTowers() {
  const g = new THREE.Group();
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.06, 40), MAT.plaza); plaza.position.y = 0.03; plaza.receiveShadow = true; g.add(plaza);
  const lawn = new THREE.Mesh(new THREE.RingGeometry(1.3, 2.0, 40), MAT.grass); lawn.rotation.x = -Math.PI / 2; lawn.position.y = 0.07; g.add(lawn);
  const add = (x, z, h, spheres) => {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, h, 20), MAT.white); shaft.position.set(x, h / 2, z); shaft.castShadow = true; g.add(shaft);
    for (const [y, r] of spheres) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), MAT.mosaic); s.position.set(x, y, z); s.castShadow = true; g.add(s); }
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 1.4, 10), MAT.white); tip.position.set(x, h + 0.7, z); tip.castShadow = true; g.add(tip);
  };
  add(0, 0, 6.2, [[3.5, 0.85], [5.0, 0.5]]); add(1.0, 0.35, 4.6, [[3.3, 0.58]]); add(-0.7, 0.5, 3.4, []);
  return g;
}
export function liberationTower() {
  const g = new THREE.Group();
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.38, 7, 12), MAT.towerWall); s.position.y = 3.5; s.castShadow = true; g.add(s);
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.42, 0.7, 20), MAT.glass); pod.position.y = 5.4; pod.castShadow = true; g.add(pod);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 2, 8), MAT.white); tip.position.y = 7.9; g.add(tip);
  return g;
}

// ---------------------------------------------------------------- player buildings
export function playerBuilding(level, color) {
  if (LIB && level >= 2) {
    const g = new THREE.Group(); const accent = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 2.0), accent); pad.position.y = 0.03; pad.receiveShadow = true; g.add(pad);
    if (level === 2) g.add(modelMesh("building-f", 1.7));
    if (level === 3) g.add(modelMesh("building-skyscraper-c", 5.2, "height"));
    if (level === 4) { const a = modelMesh("building-c", 2.0); a.position.x = -0.2; g.add(a); const t = modelMesh("building-skyscraper-e", 6.2, "height"); t.position.set(0.55, 0, 0.45); g.add(t); }
    return g;
  }
  const g = new THREE.Group(); const accent = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
  const b = (w, h, d, mats, x = 0, z = 0, y = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  const walls = (wall, roof) => [wall, wall, roof, roof, wall, wall];
  if (level === 1) {
    for (const [x, z] of [[-0.45, -0.35], [0.45, -0.3], [0, 0.45]]) { b(0.6, 0.45, 0.6, walls(MAT.villaWall, MAT.villaRoof), x, z); b(0.62, 0.06, 0.62, accent, x, z, 0.45); }
    b(1.6, 0.03, 1.6, MAT.grass, 0, 0, 0);
  } else if (level === 2) {
    b(1.0, 2.0, 0.85, walls(MAT.aptWall, MAT.aptRoof)); b(1.02, 0.1, 0.87, accent, 0, 0, 2.0);
    b(0.5, 1.2, 0.5, walls(MAT.aptWall, MAT.aptRoof), 0.75, 0.2);
  } else if (level === 3) {
    b(1.5, 0.5, 1.5, walls(MAT.aptWall, MAT.aptRoof));
    b(0.8, 4.6, 0.8, walls(MAT.towerWall, MAT.roofTop), 0, 0, 0.5);
    b(0.6, 0.5, 0.6, accent, 0, 0, 5.1);
  } else if (level === 4) {
    b(2.4, 0.9, 1.8, walls(MAT.warehouse, MAT.roofTop));
    b(2.42, 0.14, 1.82, accent, 0, 0, 0.9);
    b(0.7, 5.4, 0.7, walls(MAT.glass, MAT.roofTop), 0.6, 0.2, 0.9);
    b(0.55, 3.8, 0.55, walls(MAT.towerWall, MAT.roofTop), -0.6, -0.1, 0.9);
  }
  return g;
}
export function flag(color) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 6), MAT.white); pole.position.y = 0.7; g.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide })); cloth.position.set(0.26, 1.22, 0); cloth.castShadow = true; g.add(cloth);
  g.userData.cloth = cloth;
  return g;
}

// ---------------------------------------------------------------- boats
export function makeBoats(mask, toWorld) {
  const group = new THREE.Group(), boats = [];
  const routes = [ // [cx, cy, rx, ry] ellipses in map pixels
    [1700, 1040, 90, 28], [2120, 1010, 70, 40], [2330, 1250, 60, 110], [2200, 1500, 50, 120], [1980, 700, 40, 120],
  ];
  for (const [cx, cy, rx, ry] of routes) {
    const ok = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; return mask.isSea(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry); }).every(Boolean);
    if (!ok) continue;
    const b = new THREE.Group();
    if (LIB) {
      const big = rx > 70 || ry > 70, set = big ? SETS.ship : SETS.yacht, n = set[Math.floor(Math.random() * set.length)];
      const mdl = modelMesh(n, big ? 2.2 : 1.0, "foot"); mdl.rotation.y = Math.PI / 2; b.add(mdl);
      const wake = new THREE.Mesh(new THREE.PlaneGeometry(big ? 3 : 1.8, big ? 0.6 : 0.35), MAT.wake); wake.rotation.x = -Math.PI / 2; wake.position.set(big ? -2.4 : -1.4, 0.02, 0); b.add(wake);
      group.add(b); boats.push({ b, cx, cy, rx, ry, phase: Math.random() * 6.28, speed: (big ? 0.025 : 0.05) + Math.random() * 0.03 });
      continue;
    }
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.0, 0.32, 1.5, 4, 1), MAT.hull); hull.rotation.z = Math.PI / 2; hull.rotation.x = Math.PI / 4; hull.scale.set(1, 1, 0.45); hull.position.y = 0.05; hull.castShadow = true; b.add(hull);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.3), MAT.white); cabin.position.set(-0.1, 0.25, 0); b.add(cabin);
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.5), MAT.wake); wake.rotation.x = -Math.PI / 2; wake.position.set(-1.7, -0.12, 0); b.add(wake);
    group.add(b); boats.push({ b, cx, cy, rx, ry, phase: Math.random() * 6.28, speed: 0.05 + Math.random() * 0.04 });
  }
  const update = (t) => {
    for (const o of boats) {
      const a = o.phase + t * o.speed, a2 = a + 0.02;
      const [x, z] = toWorld(o.cx + Math.cos(a) * o.rx, o.cy + Math.sin(a) * o.ry);
      const [x2, z2] = toWorld(o.cx + Math.cos(a2) * o.rx, o.cy + Math.sin(a2) * o.ry);
      o.b.position.set(x, 0.0 + Math.sin(t * 2 + o.phase) * 0.03, z);
      o.b.rotation.y = Math.atan2(-(z2 - z), x2 - x);
    }
  };
  return { group, update };
}

// ---------------------------------------------------------------- marinas: piers with moored yachts
export function makeMarinas(data, mask, toWorld, ids = ["H03", "C02", "A01", "A19", "M03"]) {
  const g = new THREE.Group(); const R = rng(77);
  for (const id of ids) {
    const p = data.plots.find((q) => q.id === id); if (!p) continue;
    // nearest sea direction from the plot anchor
    let best = null;
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
      for (let d = 4; d < 140; d += 2) if (mask.isSea(p.anchor[0] + dx * d, p.anchor[1] + dy * d)) { if (!best || d < best.d) best = { d, dx, dy }; break; }
    }
    if (!best) continue;
    const sx = p.anchor[0] + best.dx * (best.d - 4), sy = p.anchor[1] + best.dy * (best.d - 4);
    // keep the pier only if its whole length is over water
    if (![10, 18, 26, 34].every((t) => mask.isSea(sx + best.dx * t, sy + best.dy * t))) continue;
    const [x0, z0] = toWorld(sx, sy), [x1, z1] = toWorld(sx + best.dx * 36, sy + best.dy * 36);
    const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(-(z1 - z0), x1 - x0);
    const m = new THREE.Group(); m.position.set(x0, 0, z0); m.rotation.y = ang;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.32), MAT.deck); deck.position.set(len / 2, TOP - 0.05, 0); deck.castShadow = deck.receiveShadow = true; m.add(deck);
    for (let f = 1; f <= 3; f++) {
      const fx = (len * f) / 4;
      for (const side of [-1, 1]) {
        const finger = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.9), MAT.deck); finger.position.set(fx, TOP - 0.06, side * 0.6); finger.receiveShadow = true; m.add(finger);
        if (R() < 0.85 && LIB) {
          const n = SETS.yacht[Math.floor(R() * 5)]; const y = modelMesh(n, 0.75, "foot");
          y.position.set(fx + 0.32, -0.02, side * 0.62); m.add(y);
        } else if (R() < 0.85) {
          const y = new THREE.Group();
          const hull = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.2, 0.95, 4), MAT.hull); hull.rotation.z = Math.PI / 2; hull.rotation.x = Math.PI / 4; hull.scale.set(1, 1, 0.45); hull.castShadow = true; y.add(hull);
          const cab = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.2), MAT.white); cab.position.set(-0.06, 0.14, 0); y.add(cab);
          y.rotation.y = Math.PI / 2; y.position.set(fx + 0.32, 0.02, side * 0.62); m.add(y);
        }
      }
    }
    g.add(m);
  }
  return g;
}
