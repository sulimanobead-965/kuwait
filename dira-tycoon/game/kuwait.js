// Kuwaiti-style buildings, generated in code: villas, apartment blocks, city towers and big facilities.
// Each model fits a 2.0 x 2.0 footprint, stands on y = 0, faces +z, and takes the owner's colour as an accent.
import * as THREE from "./vendor/three.module.min.js?v=73";

let P = null;
function palette() {
  if (P) return P;
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
  // window strip texture: dark glass panes with light frames, tiles per floor
  const c = document.createElement("canvas"); c.width = 64; c.height = 64; const x = c.getContext("2d");
  x.fillStyle = "#eef1f2"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#2c5566"; x.fillRect(6, 10, 52, 40);
  x.fillStyle = "rgba(255,255,255,0.18)"; x.fillRect(6, 10, 52, 12); x.fillStyle = "#eef1f2"; x.fillRect(31, 10, 2, 40);
  const win = new THREE.CanvasTexture(c); win.colorSpace = THREE.SRGBColorSpace; win.wrapS = win.wrapT = THREE.RepeatWrapping;
  // glass curtain wall texture for towers
  const c2 = document.createElement("canvas"); c2.width = 64; c2.height = 128; const y = c2.getContext("2d");
  const gr = y.createLinearGradient(0, 0, 64, 128); gr.addColorStop(0, "#9cc6d8"); gr.addColorStop(1, "#3f7896"); y.fillStyle = gr; y.fillRect(0, 0, 64, 128);
  y.fillStyle = "rgba(230,240,245,0.85)"; for (let k = 0; k < 4; k++) y.fillRect(0, k * 32, 64, 2); for (let k = 0; k < 2; k++) y.fillRect(k * 32, 0, 1.5, 128);
  const curtain = new THREE.CanvasTexture(c2); curtain.colorSpace = THREE.SRGBColorSpace; curtain.wrapS = curtain.wrapT = THREE.RepeatWrapping;
  // mashrabiya lattice
  const c3 = document.createElement("canvas"); c3.width = c3.height = 64; const z = c3.getContext("2d");
  z.fillStyle = "#6e4528"; z.fillRect(0, 0, 64, 64); z.fillStyle = "#c79a64";
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { z.beginPath(); z.arc(8 + i * 16, 8 + j * 16, 5, 0, Math.PI * 2); z.fill(); }
  const lattice = new THREE.CanvasTexture(c3); lattice.colorSpace = THREE.SRGBColorSpace; lattice.wrapS = lattice.wrapT = THREE.RepeatWrapping;
  P = {
    std, win, curtain, lattice,
    walls: ["#efe3cc", "#e6d3b1", "#f5f0e7", "#dcc49c", "#eadbc6", "#d9b98c"].map((c) => std(c)),
    white: std("#f7f5ef"), stone: std("#d8c3a0", { roughness: 0.9 }), mud: std("#c9a272", { roughness: 0.95 }),
    trim: std("#fbf8f1", { roughness: 0.6 }), wood: std("#8a5a3b"), woodDark: std("#5e3b25"),
    glass: std("#2f5d6b", { roughness: 0.12, metalness: 0.4 }), glassLt: std("#7fb6c9", { roughness: 0.1, metalness: 0.45 }),
    steel: std("#9aa3ab", { metalness: 0.5, roughness: 0.4 }), ac: std("#d9dcdc"), tank: std("#ffffff", { roughness: 0.5 }),
    tankBlue: std("#3d7fb5"), green: std("#2e8b57"), dome: std("#e2b54b", { metalness: 0.6, roughness: 0.3 }), domeTeal: std("#3aa39a", { metalness: 0.3, roughness: 0.35 }),
    pave: std("#cbbfa9", { roughness: 0.9 }), dark: std("#3b4248"), sand: std("#e0c9a0"),
  };
  return P;
}
const texMat = (tex, rx, ry, base = "#ffffff", o = {}) => { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return palette().std(base, { map: t, ...o }); };

class B {
  constructor(color) { this.g = new THREE.Group(); this.p = palette(); this.accent = this.p.std(color, { roughness: 0.55 }); }
  box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; this.g.add(m); return m; }
  cyl(r0, r1, h, mat, x = 0, y = 0, z = 0, n = 20) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), mat); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; this.g.add(m); return m; }
  mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; this.g.add(m); return m; }
  dome(r, mat, x, y, z, flat = 1) { const m = this.mesh(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat, x, y, z); m.scale.y = flat; return m; }
  // a wall with a band of windows on every floor (texture repeats per floor)
  facade(w, h, d, wall, floors, x = 0, y = 0, z = 0, cols = null) {
    this.box(w, h, d, wall, x, y, z);
    const fh = h / floors, n = cols || Math.max(1, Math.round(w / 0.32)), nd = cols || Math.max(1, Math.round(d / 0.32));
    this.box(w * 0.92, h * 0.98, 0.01, texMat(this.p.win, n, floors), x, y, z + d / 2 + 0.002);
    this.box(0.01, h * 0.98, d * 0.9, texMat(this.p.win, nd, floors), x + w / 2 + 0.002, y, z);
    this.box(0.01, h * 0.98, d * 0.9, texMat(this.p.win, nd, floors), x - w / 2 - 0.002, y, z);
    this.box(w * 0.92, h * 0.98, 0.01, texMat(this.p.win, n, floors), x, y, z - d / 2 - 0.002);
    for (let k = 1; k < floors; k++) this.box(w + 0.03, 0.025, d + 0.03, this.p.trim, x, y + k * fh - 0.012, z);
  }
  parapet(w, d, y, x = 0, z = 0, mat = this.p.trim, h = 0.08) {
    for (const [ww, dd, xx, zz] of [[w, 0.04, 0, d / 2 - 0.02], [w, 0.04, 0, -d / 2 + 0.02], [0.04, d, w / 2 - 0.02, 0], [0.04, d, -w / 2 + 0.02, 0]]) this.box(ww, h, dd, mat, x + xx, y, z + zz);
  }
  crenels(w, d, y, x = 0, z = 0, mat = this.p.mud, s = 0.07) {   // traditional stepped/triangular merlons
    const row = (len, fx) => { const n = Math.floor(len / (s * 2)); for (let k = 0; k < n; k++) fx(-len / 2 + s + k * s * 2); };
    const tri = (px, pz, ry) => { const m = this.mesh(new THREE.ConeGeometry(s * 0.7, s * 1.4, 4), mat, px, y + s * 0.7, pz); m.rotation.y = ry + Math.PI / 4; };
    row(w, (t) => { tri(x + t, z + d / 2, 0); tri(x + t, z - d / 2, 0); }); row(d, (t) => { tri(x + w / 2, z + t, 0); tri(x - w / 2, z + t, 0); });
  }
  roofKit(w, d, y, x = 0, z = 0, n = 2) {   // AC units and water tanks, the classic Kuwaiti rooftop
    for (let k = 0; k < n; k++) this.box(0.14, 0.1, 0.12, this.p.ac, x - w / 2 + 0.15 + k * 0.2, y, z - d / 2 + 0.14);
    this.cyl(0.07, 0.07, 0.14, this.p.tank, x + w / 2 - 0.14, y, z - d / 2 + 0.14, 12);
    if (n > 2) this.cyl(0.07, 0.07, 0.14, this.p.tankBlue, x + w / 2 - 0.32, y, z - d / 2 + 0.14, 12);
  }
  fenceGate(w, d, wall, h = 0.22) {   // boundary wall with the gate in the owner's colour
    const t = 0.05;
    this.box(w, h, t, wall, 0, 0, -d / 2); this.box(t, h, d, wall, -w / 2, 0, 0); this.box(t, h, d, wall, w / 2, 0, 0);
    this.box(w * 0.32, h, t, wall, -w / 2 + w * 0.16, 0, d / 2); this.box(w * 0.32, h, t, wall, w / 2 - w * 0.16, 0, d / 2);
    this.box(w * 0.36, h * 0.85, t * 0.6, this.accent, 0, 0, d / 2);
    for (const s of [-1, 1]) this.box(0.08, h + 0.06, 0.08, this.p.trim, s * w * 0.18, 0, d / 2);
  }
  arches(w, y, z, n, h, mat = this.p.trim, x0 = 0) {   // arcade: piers with round arches
    const sp = w / n;
    for (let k = 0; k <= n; k++) this.box(0.06, h, 0.06, mat, x0 - w / 2 + k * sp, y, z);
    for (let k = 0; k < n; k++) { const a = this.mesh(new THREE.TorusGeometry(sp / 2 - 0.03, 0.025, 6, 16, Math.PI), mat, x0 - w / 2 + sp * (k + 0.5), y + h - sp / 2 + 0.03, z); }
    this.box(w + 0.06, 0.06, 0.08, mat, x0, y + h, z);
  }
}

// ---------------------------------------------------------------- level 1: villas
const VILLAS = [
  (b) => {   // modern cube villa: two floors, vertical fins, car shade, boundary wall
    const p = b.p; b.fenceGate(2.0, 2.0, p.walls[0]);
    b.facade(1.2, 1.0, 1.0, p.walls[2], 2, -0.15, 0, -0.2);
    for (let k = 0; k < 5; k++) b.box(0.03, 0.9, 0.06, p.wood, -0.55 + k * 0.1, 0.05, 0.33);
    b.box(1.24, 0.05, 1.04, p.trim, -0.15, 1.0, -0.2); b.parapet(1.2, 1.0, 1.05, -0.15, -0.2);
    b.roofKit(1.2, 1.0, 1.05, -0.15, -0.2, 3);
    b.box(0.55, 0.03, 0.6, b.accent, 0.62, 0.5, 0.45); for (const [x, z] of [[0.38, 0.2], [0.86, 0.2], [0.38, 0.72], [0.86, 0.72]]) b.box(0.03, 0.5, 0.03, p.steel, x, 0, z);
  },
  (b) => {   // traditional: mud walls, triangular merlons, wooden door, wind tower
    const p = b.p; b.fenceGate(2.0, 2.0, p.mud);
    b.box(1.3, 0.8, 1.1, p.mud, 0, 0, -0.2); b.crenels(1.3, 1.1, 0.8, 0, -0.2);
    b.box(0.26, 0.42, 0.02, p.woodDark, 0, 0, 0.36); b.mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 16, 1, false, -Math.PI / 2, Math.PI), p.woodDark, 0, 0.42, 0.36).rotation.x = Math.PI / 2;
    for (const x of [-0.42, 0.42]) b.box(0.16, 0.2, 0.02, p.wood, x, 0.4, 0.36);
    b.box(0.3, 0.55, 0.3, p.mud, 0.4, 0.8, -0.5); b.crenels(0.3, 0.3, 1.35, 0.4, -0.5, p.mud, 0.05);
    for (const s of [-1, 1]) b.box(0.02, 0.35, 0.22, p.woodDark, 0.4 + s * 0.15, 0.95, -0.5);
  },
  (b) => {   // white villa with an arcade and blue shutters
    const p = b.p; b.fenceGate(2.0, 2.0, p.white);
    b.box(1.5, 0.55, 1.0, p.white, 0, 0, -0.3); b.box(1.0, 0.5, 0.8, p.white, -0.25, 0.55, -0.4);
    b.arches(1.5, 0, 0.27, 4, 0.5); b.box(1.5, 0.04, 0.3, p.trim, 0, 0.5, 0.12);
    for (const x of [-0.55, -0.25, 0.05]) { b.box(0.14, 0.22, 0.02, p.glass, x, 0.68, 0.01); b.box(0.05, 0.22, 0.02, b.accent, x - 0.1, 0.68, 0.01); b.box(0.05, 0.22, 0.02, b.accent, x + 0.1, 0.68, 0.01); }
    b.parapet(1.0, 0.8, 1.05, -0.25, -0.4); b.roofKit(1.0, 0.8, 1.05, -0.25, -0.4);
  },
  (b) => {   // contemporary: cantilevered upper floor, glass ground floor, wood strip
    const p = b.p; b.fenceGate(2.0, 2.0, p.walls[1]);
    b.box(1.0, 0.45, 0.9, p.glassLt, -0.2, 0, -0.25); b.box(1.5, 0.5, 1.0, p.white, 0.05, 0.45, -0.15);
    b.box(1.2, 0.3, 0.01, p.glass, 0.05, 0.55, 0.355); b.box(0.2, 0.5, 0.02, p.wood, -0.6, 0.45, 0.36);
    b.parapet(1.5, 1.0, 0.95, 0.05, -0.15); b.roofKit(1.5, 1.0, 0.95, 0.05, -0.15);
    b.box(0.7, 0.02, 0.5, p.pave, 0.55, 0, 0.5); b.box(0.5, 0.03, 0.4, p.std("#5fb7d4", { roughness: 0.1 }), 0.55, 0.01, 0.5);
  },
  (b) => {   // villa with a domed entrance and mashrabiya bay windows
    const p = b.p; b.fenceGate(2.0, 2.0, p.walls[3]);
    b.facade(1.4, 0.95, 1.0, p.walls[1], 2, 0, 0, -0.3);
    b.box(0.4, 0.5, 0.3, p.walls[1], 0, 0, 0.3); b.dome(0.17, p.domeTeal, 0, 0.5, 0.3);
    const lat = texMat(p.lattice, 2, 3); for (const x of [-0.45, 0.45]) b.box(0.3, 0.38, 0.12, lat, x, 0.5, 0.26);
    b.parapet(1.4, 1.0, 0.95, 0, -0.3); b.crenels(1.4, 1.0, 0.95, 0, -0.3, p.walls[1], 0.05); b.roofKit(1.4, 1.0, 1.0, 0, -0.3, 3);
  },
  (b) => {   // twin duplex houses sharing a wall
    const p = b.p; b.fenceGate(2.0, 2.0, p.walls[4]);
    for (const s of [-1, 1]) { b.facade(0.8, 0.95, 1.0, s < 0 ? p.walls[0] : p.walls[5], 2, s * 0.42, 0, -0.25); b.box(0.84, 0.04, 1.04, p.trim, s * 0.42, 0.95, -0.25); b.box(0.2, 0.32, 0.02, b.accent, s * 0.42, 0, 0.26); b.roofKit(0.8, 1.0, 0.99, s * 0.42, -0.25); }
  },
  (b) => {   // beige villa with a roof terrace pergola and stair room (mulhaq)
    const p = b.p; b.fenceGate(2.0, 2.0, p.walls[0]);
    b.facade(1.5, 0.95, 1.1, p.walls[3], 2, 0, 0, -0.25);
    b.box(0.4, 0.35, 0.4, p.walls[3], -0.5, 0.95, -0.5); b.parapet(1.5, 1.1, 0.95, 0, -0.25);
    for (let k = 0; k < 6; k++) b.box(0.04, 0.03, 0.6, p.wood, 0.05 + k * 0.1, 1.3, -0.1); for (const [x, z] of [[0.05, 0.15], [0.55, 0.15], [0.05, -0.35], [0.55, -0.35]]) b.box(0.03, 0.35, 0.03, p.wood, x, 0.95, z);
    b.box(0.6, 0.03, 0.5, b.accent, 0.3, 1.32, -0.1);
  },
  (b) => {   // corner villa: L-shape, stone base, balcony
    const p = b.p; b.fenceGate(2.0, 2.0, p.stone);
    b.facade(1.4, 1.0, 0.6, p.walls[2], 2, 0, 0, -0.55); b.facade(0.6, 1.0, 0.9, p.walls[2], 2, -0.4, 0, 0.05);
    b.box(1.42, 0.3, 0.62, p.stone, 0, 0, -0.55); b.box(0.62, 0.3, 0.92, p.stone, -0.4, 0, 0.05);
    b.box(0.6, 0.04, 0.3, p.trim, 0.3, 0.5, -0.1); b.box(0.6, 0.14, 0.02, p.steel, 0.3, 0.54, 0.05);
    b.parapet(1.4, 0.6, 1.0, 0, -0.55); b.roofKit(1.4, 0.6, 1.0, 0, -0.55, 3);
  },
];

// ---------------------------------------------------------------- level 2: apartment blocks
const APTS = [
  (b) => {   // classic Kuwaiti block: balconies, facade AC units, shops with awnings
    const p = b.p; const W = 1.6, D = 1.3, F = 6, H = 2.7;
    b.box(W, 0.4, D, p.walls[1], 0, 0, 0); for (let k = 0; k < 4; k++) b.box(0.32, 0.25, 0.02, p.glassLt, -0.6 + k * 0.4, 0.05, D / 2 + 0.01);
    for (let k = 0; k < 4; k++) { const a = b.box(0.34, 0.03, 0.18, b.accent, -0.6 + k * 0.4, 0.33, D / 2 + 0.08); a.rotation.x = 0.35; }
    b.facade(W, H - 0.4, D, p.walls[0], F - 1, 0, 0.4, 0);
    for (let f = 0; f < F - 1; f++) for (let k = 0; k < 3; k++) { const y = 0.4 + f * ((H - 0.4) / (F - 1)); b.box(0.36, 0.03, 0.14, p.trim, -0.5 + k * 0.5, y, D / 2 + 0.07); b.box(0.36, 0.1, 0.015, p.steel, -0.5 + k * 0.5, y + 0.03, D / 2 + 0.14); b.box(0.1, 0.08, 0.06, p.ac, -0.3 + k * 0.5, y + 0.2, D / 2 + 0.03); }
    b.parapet(W, D, H); b.roofKit(W, D, H, 0, 0, 4);
  },
  (b) => {   // twin blocks with a central glass stair core
    const p = b.p;
    for (const s of [-1, 1]) { b.facade(0.7, 2.6, 1.3, p.walls[s < 0 ? 2 : 4], 6, s * 0.47, 0, 0); b.parapet(0.7, 1.3, 2.6, s * 0.47); b.roofKit(0.7, 1.3, 2.6, s * 0.47, 0); }
    b.box(0.24, 2.85, 0.5, p.glassLt, 0, 0, 0.2); b.box(0.28, 0.06, 0.54, b.accent, 0, 2.85, 0.2);
  },
  (b) => {   // stone-clad modern block with vertical fins
    const p = b.p; b.facade(1.5, 2.9, 1.3, p.stone, 7, 0, 0, 0);
    for (let k = 0; k < 9; k++) b.box(0.035, 2.8, 0.08, p.trim, -0.7 + k * 0.175, 0.05, 0.69);
    b.box(1.54, 0.06, 1.34, b.accent, 0, 2.9, 0); b.roofKit(1.5, 1.3, 2.96, 0, 0, 3);
  },
  (b) => {   // rounded-corner block
    const p = b.p; b.facade(1.2, 2.5, 1.3, p.walls[5], 6, -0.2, 0, 0);
    const r = b.cyl(0.45, 0.45, 2.5, p.walls[5], 0.4, 0, 0.2, 24);
    for (let f = 1; f < 6; f++) b.cyl(0.48, 0.48, 0.03, p.trim, 0.4, f * 2.5 / 6, 0.2, 24);
    b.cyl(0.455, 0.455, 2.4, texMat(p.win, 6, 6), 0.4, 0.05, 0.2, 24).material.side = THREE.FrontSide;
    b.box(1.24, 0.06, 1.34, b.accent, -0.2, 2.5, 0); b.roofKit(1.2, 1.3, 2.56, -0.2, 0);
  },
  (b) => {   // courtyard building with arcades below
    const p = b.p; b.facade(1.7, 2.2, 0.55, p.walls[0], 5, 0, 0, -0.55); for (const s of [-1, 1]) b.facade(0.45, 2.2, 0.75, p.walls[0], 5, s * 0.62, 0, 0.1);
    b.arches(1.7, 0, 0.5, 5, 0.42, p.trim); b.box(0.8, 0.02, 0.6, p.pave, 0, 0, 0.15); b.cyl(0.1, 0.12, 0.08, b.accent, 0, 0, 0.15, 12);
    b.parapet(1.7, 0.55, 2.2, 0, -0.55); b.roofKit(1.7, 0.55, 2.2, 0, -0.55, 3);
  },
  (b) => {   // mixed-use with a mashrabiya screen facade
    const p = b.p; b.facade(1.6, 2.8, 1.2, p.walls[3], 7, 0, 0, 0);
    b.box(1.0, 2.2, 0.06, texMat(p.lattice, 5, 11), 0.15, 0.5, 0.63); b.box(1.6, 0.5, 0.02, p.glassLt, 0, 0, 0.61);
    b.box(1.64, 0.06, 1.24, b.accent, 0, 0.5, 0); b.parapet(1.6, 1.2, 2.8); b.roofKit(1.6, 1.2, 2.8, 0, 0, 4);
  },
];

// ---------------------------------------------------------------- level 3: city towers
const TOWERS = [
  (b) => {   // sculpted twisting tower (Kuwait City skyline)
    const p = b.p, n = 18, H = 6.0, gl = texMat(p.curtain, 2, 2);
    for (let k = 0; k < n; k++) { const s = 1 - k / n * 0.35; const m = b.box(0.95 * s, H / n * 0.96, 0.95 * s, k % 2 ? gl : p.glassLt, 0, k * H / n, 0); m.rotation.y = k * 0.05; }
    b.box(0.9, H * 0.96, 0.12, p.stone, 0.05, 0, -0.42).rotation.y = 0.2;
    b.box(0.12, 0.5, 0.12, b.accent, 0, H, 0);
  },
  (b) => {   // curved facade tower with fins
    const p = b.p, H = 5.8;
    const sh = new THREE.Shape(); sh.moveTo(-0.6, -0.4); sh.lineTo(0.6, -0.4); sh.quadraticCurveTo(0.7, 0.5, 0, 0.55); sh.quadraticCurveTo(-0.7, 0.5, -0.6, -0.4);
    const g = new THREE.ExtrudeGeometry(sh, { depth: H, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
    b.mesh(g, texMat(p.curtain, 4, 12), 0, 0, 0);
    for (let k = 0; k < 7; k++) b.box(0.03, H, 0.06, p.trim, -0.45 + k * 0.15, 0, 0.5 - Math.abs(k - 3) * 0.02);
    b.box(1.0, 0.25, 0.7, b.accent, 0, H, 0.05);
  },
  (b) => {   // square glass tower with a stone frame and crown
    const p = b.p, H = 5.6; b.box(1.0, H, 1.0, texMat(p.curtain, 3, 14), 0, 0, 0);
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) b.box(0.1, H + 0.1, 0.1, p.stone, x, 0, z);
    for (let k = 1; k < 6; k++) b.box(1.04, 0.04, 1.04, p.stone, 0, k * H / 6, 0);
    b.box(0.7, 0.35, 0.7, p.stone, 0, H, 0); b.cyl(0.02, 0.02, 0.6, p.steel, 0, H + 0.35, 0, 6); b.box(0.72, 0.05, 0.72, b.accent, 0, H + 0.3, 0);
  },
  (b) => {   // stepped stone tower with glass bands
    const p = b.p; let y = 0;
    for (const [w, h] of [[1.5, 1.6], [1.2, 1.6], [0.9, 1.5], [0.6, 1.0]]) { b.facade(w, h, w, p.walls[1], Math.round(h / 0.3), 0, y, 0); b.box(w + 0.06, 0.05, w + 0.06, b.accent, 0, y + h, 0); y += h + 0.05; }
    b.cyl(0.02, 0.03, 0.5, p.steel, 0, y, 0, 6);
  },
  (b) => {   // twin towers joined by a sky bridge
    const p = b.p, gl = texMat(p.curtain, 2, 12);
    for (const s of [-1, 1]) { b.box(0.62, 5.4, 0.8, gl, s * 0.5, 0, 0); b.box(0.66, 0.06, 0.84, p.trim, s * 0.5, 5.4, 0); b.box(0.06, 5.4, 0.84, p.stone, s * 0.5 + s * 0.3, 0, 0); }
    b.box(0.5, 0.3, 0.4, b.accent, 0, 3.6, 0); b.box(0.5, 0.04, 0.42, p.trim, 0, 3.9, 0);
  },
  (b) => {   // cylindrical glass tower with ring crown
    const p = b.p, H = 5.6; b.cyl(0.55, 0.6, H, texMat(p.curtain, 8, 14), 0, 0, 0, 32);
    for (let k = 1; k < 6; k++) b.cyl(0.6, 0.6, 0.035, p.trim, 0, k * H / 6, 0, 32);
    b.mesh(new THREE.TorusGeometry(0.5, 0.05, 8, 32).rotateX(Math.PI / 2), b.accent, 0, H + 0.2, 0); for (let k = 0; k < 4; k++) b.box(0.04, 0.25, 0.04, p.steel, Math.cos(k * Math.PI / 2) * 0.5, H, Math.sin(k * Math.PI / 2) * 0.5);
  },
];

// ---------------------------------------------------------------- level 4: big facilities
const BIG = [
  (b) => {   // mall: long building, glass vault skylight, entrance portal
    const p = b.p; b.box(2.0, 0.9, 1.4, p.walls[0], 0, 0, -0.1);
    const v = b.mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.8, 20, 1, false, 0, Math.PI), texMat(p.curtain, 6, 2), 0, 0.9, -0.1); v.rotation.z = Math.PI / 2;
    b.box(0.7, 1.15, 0.2, p.white, 0, 0, 0.65); b.box(0.5, 0.7, 0.02, p.glassLt, 0, 0, 0.76); b.box(0.72, 0.1, 0.22, b.accent, 0, 1.0, 0.65);
    for (let k = 0; k < 6; k++) b.box(0.2, 0.08, 0.14, p.ac, -0.85 + k * 0.17 + (k > 2 ? 1.0 : 0), 0.9, -0.65);
  },
  (b) => {   // co-op society (jameya): wide store, coloured sign band, parking shades
    const p = b.p; b.box(1.8, 0.7, 1.0, p.white, 0, 0, -0.45); b.box(1.82, 0.18, 1.02, b.accent, 0, 0.55, -0.45);
    b.box(1.4, 0.4, 0.02, p.glassLt, 0, 0.05, 0.06); b.box(1.8, 0.04, 0.3, p.trim, 0, 0.45, 0.2);
    for (const x of [-0.6, 0, 0.6]) { b.box(0.5, 0.03, 0.4, p.std("#dfe6ea"), x, 0.32, 0.65); b.box(0.03, 0.32, 0.03, p.steel, x, 0, 0.5); }
    b.roofKit(1.8, 1.0, 0.7, 0, -0.45, 4);
  },
  (b) => {   // grand mosque: central dome, two minarets, arcaded courtyard
    const p = b.p; b.box(1.3, 0.7, 1.1, p.white, 0, 0, -0.3); b.cyl(0.42, 0.42, 0.25, p.white, 0, 0.7, -0.3, 24); b.dome(0.42, p.domeTeal, 0, 0.95, -0.3, 1.1);
    b.cyl(0.015, 0.015, 0.2, p.dome, 0, 1.4, -0.3, 6);
    for (const s of [-1, 1]) { b.cyl(0.08, 0.1, 2.0, p.white, s * 0.8, 0, 0.45, 12); b.cyl(0.13, 0.13, 0.06, p.trim, s * 0.8, 1.4, 0.45, 12); b.mesh(new THREE.ConeGeometry(0.08, 0.3, 12), p.domeTeal, s * 0.8, 2.15, 0.45); }
    b.arches(1.3, 0, 0.3, 5, 0.45); b.box(1.3, 0.02, 0.5, p.pave, 0, 0, 0.55); b.box(0.5, 0.3, 0.04, b.accent, 0, 0.4, 0.24);
  },
  (b) => {   // souq: arcaded market streets with wind towers
    const p = b.p; b.box(2.0, 0.6, 0.6, p.sand, 0, 0, -0.6); b.box(2.0, 0.6, 0.6, p.sand, 0, 0, 0.4);
    b.arches(2.0, 0, 0.71, 6, 0.5, p.mud); b.arches(2.0, 0, -0.29, 6, 0.5, p.mud);
    b.box(2.0, 0.04, 0.4, texMat(p.lattice, 8, 2), 0, 0.6, -0.1); b.crenels(2.0, 0.6, 0.6, 0, -0.6); b.crenels(2.0, 0.6, 0.6, 0, 0.4);
    for (const x of [-0.6, 0.6]) { b.box(0.25, 0.5, 0.25, p.mud, x, 0.6, -0.6); b.box(0.27, 0.05, 0.27, b.accent, x, 1.1, -0.6); }
  },
  (b) => {   // stadium: oval bowl with a white canopy
    const p = b.p; const bowl = b.mesh(new THREE.CylinderGeometry(1.0, 0.8, 0.6, 40, 1, true), p.walls[2], 0, 0.3, 0); bowl.scale.z = 0.75; bowl.material = p.walls[2].clone(); bowl.material.side = THREE.DoubleSide;
    const pitch = b.mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.02, 32), p.green, 0, 0.02, 0); pitch.scale.z = 0.7;
    const seats = b.mesh(new THREE.CylinderGeometry(0.95, 0.75, 0.5, 40, 1, true), b.accent, 0, 0.3, 0); seats.scale.z = 0.73; seats.material = b.accent.clone(); seats.material.side = THREE.BackSide;
    const roof = b.mesh(new THREE.TorusGeometry(0.92, 0.1, 6, 40), p.white, 0, 0.66, 0); roof.rotation.x = Math.PI / 2; roof.scale.y = 0.75;
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4; b.cyl(0.03, 0.03, 1.1, p.steel, Math.cos(a) * 0.95, 0, Math.sin(a) * 0.72, 6); }
  },
  (b) => {   // cultural centre: faceted gem-like halls with a lattice skin
    const p = b.p, skin = p.std("#f1ebdf", { flatShading: true, roughness: 0.6 });
    for (const [x, z, r, h] of [[-0.45, -0.3, 0.55, 1.1], [0.45, -0.2, 0.5, 0.95], [0.0, 0.45, 0.45, 0.8]]) {
      const m = b.mesh(new THREE.DodecahedronGeometry(r, 0), skin, x, h * 0.45, z); m.scale.y = h / r * 0.55; m.rotation.y = x * 2;
      const w = b.mesh(new THREE.DodecahedronGeometry(r * 1.01, 0), p.std("#c9a46e", { wireframe: true }), x, h * 0.45, z); w.scale.copy(m.scale); w.rotation.copy(m.rotation); w.castShadow = false;
    }
    b.box(1.9, 0.08, 1.6, p.pave, 0, 0, 0); b.box(0.6, 0.06, 0.08, b.accent, 0, 0.08, 0.78);
  },
];

export const KW = { 1: VILLAS, 2: APTS, 3: TOWERS, 4: BIG };
export function kuwaitBuilding(level, variant, color = "#e63946") {
  const list = KW[level] || VILLAS, b = new B(color);
  list[((variant % list.length) + list.length) % list.length](b);
  return b.g;
}

// ---------------------------------------------------------------- baking for the city scenery
// Every mesh of a model is merged into at most three geometries (plain vertex-coloured, window texture,
// curtain-wall texture) so the city can draw hundreds of copies with a few InstancedMeshes.
const NEUTRAL = ["#b58a5a", "#8f9fa8", "#a7865f", "#7f9c8f", "#b99d72", "#9a8c7c"];
let BAKEMAT = null;
function bakeMats() {
  if (BAKEMAT) return BAKEMAT;
  const p = palette(), std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05, ...o });
  return (BAKEMAT = { plain: std({}), win: std({ map: p.win }), curtain: std({ map: p.curtain, roughness: 0.3, metalness: 0.3 }) });
}
export function bakeKuwait(level, variant, lite = true) {
  const p = palette(), b = new B(NEUTRAL[variant % NEUTRAL.length]);
  if (lite) b.fenceGate = () => {};
  const list = KW[level]; list[variant % list.length](b);
  b.g.updateMatrixWorld(true);
  const buckets = { plain: [], win: [], curtain: [] }, col = new THREE.Color();
  b.g.traverse((m) => {
    if (!m.isMesh || m.material.wireframe) return;
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    const n = g.attributes.position.count, map = m.material.map;
    const kind = map && map.image === p.win.image ? "win" : map && map.image === p.curtain.image ? "curtain" : "plain";
    col.copy(m.material.color); if (map && map.image === p.lattice.image) col.set("#8a5e3a");
    const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([col.r, col.g, col.b], i * 3);
    const uv = new Float32Array(n * 2);
    if (kind !== "plain" && g.attributes.uv) { const src = g.attributes.uv.array; for (let i = 0; i < n; i++) { uv[i * 2] = src[i * 2] * map.repeat.x; uv[i * 2 + 1] = src[i * 2 + 1] * map.repeat.y; } }
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", g.attributes.position); out.setAttribute("normal", g.attributes.normal);
    out.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); out.setAttribute("color", new THREE.BufferAttribute(c, 3));
    buckets[kind].push(out);
  });
  const box = new THREE.Box3().setFromObject(b.g), cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const mats = bakeMats(), parts = [];
  for (const [kind, geos] of Object.entries(buckets)) {
    if (!geos.length) continue;
    const total = geos.reduce((s, g) => s + g.attributes.position.count, 0), merged = new THREE.BufferGeometry();
    for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3]]) {
      const arr = new Float32Array(total * size); let o = 0;
      for (const g of geos) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
      merged.setAttribute(name, new THREE.BufferAttribute(arr, size));
    }
    merged.translate(-cx, 0, -cz); parts.push({ geo: merged, mat: mats[kind] });
  }
  const size = [box.max.x - box.min.x, box.max.y, box.max.z - box.min.z];
  return { parts, size };
}
