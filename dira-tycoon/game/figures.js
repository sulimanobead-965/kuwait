// 3D toy figures of the playing characters (falconer, coffee man, grandmother...) — all built in code.
// Each figure faces +z, stands on y = 0 and is about 1.25 units tall.
import * as THREE from "./vendor/three.module.min.js?v=76";

const mats = {};
const M = (color, o = {}) => { const k = color + JSON.stringify(o); return mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...o })); };
let ENV = null;
export function initFigureEnv(env) { ENV = env; }
const GOLD = () => M("#e9b949", { metalness: 0.85, roughness: 0.28, envMap: ENV, envMapIntensity: 1.6 });
const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; return m; };
const ell = (rx, ry, rz, seg = 20) => { const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75)); g.scale(rx, ry, rz); return g; };
const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
// a limb between two points
function limb(a, b, r, mat) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  const m = mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, L - r), 4, 10), mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}
function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
let shemaghTex, saduTex;
const shemagh = () => shemaghTex || (shemaghTex = (() => { const t = canvasTex(64, 64, (x, w) => { x.fillStyle = "#fff"; x.fillRect(0, 0, w, w); x.fillStyle = "#c8202c"; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0) x.fillRect(i * 8 + 1, j * 8 + 1, 6, 6); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); return t; })());
const sadu = () => saduTex || (saduTex = canvasTex(64, 96, (x, w, h) => {
  const band = ["#b3122a", "#1d1d1d", "#f2e6cf", "#b3122a", "#e0a32e", "#1d1d1d", "#b3122a"];
  band.forEach((c, i) => { x.fillStyle = c; x.fillRect(0, i * h / band.length, w, h / band.length + 1); });
  x.fillStyle = "#f2e6cf"; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(i * 8, 44); x.lineTo(i * 8 + 4, 38); x.lineTo(i * 8 + 8, 44); x.lineTo(i * 8 + 4, 50); x.fill(); }
}));

// ---------------------------------------------------------------- body parts
const SKIN = "#e7b083", SKIN_OLD = "#d79f78";
function base(o) {   // robe/abaya + head + face; returns {g, head}
  const g = new THREE.Group();
  const robe = mesh(lathe([[0, 0], [0.3, 0], [0.31, 0.04], [0.27, 0.28], [0.22, 0.56], [0.2, 0.68], [0.13, 0.76], [0, 0.78]]), M(o.robe, o.robeOpt));
  g.add(robe);
  if (o.hem) { const h = mesh(new THREE.TorusGeometry(0.3, 0.018, 6, 32), o.hem === "gold" ? GOLD() : M(o.hem)); h.rotation.x = Math.PI / 2; h.position.y = 0.05; g.add(h); }
  const skin = M(o.skin || SKIN);
  const head = at(mesh(new THREE.SphereGeometry(0.22, 28, 20), skin), 0, 0.98, 0); g.add(head);
  for (const s of [-1, 1]) {
    const eye = at(mesh(new THREE.SphereGeometry(0.03, 12, 8), M("#1a120c", { roughness: 0.2 })), s * 0.075, 1.0, 0.195); g.add(eye);
    const hl = at(new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), M("#ffffff", { emissive: "#ffffff" })), s * 0.075 + 0.01, 1.012, 0.222); g.add(hl);
    const brow = at(mesh(new THREE.BoxGeometry(0.07, 0.014, 0.02), M(o.brow || "#2b1d14")), s * 0.078, 1.055, 0.198); brow.rotation.z = -s * 0.12; g.add(brow);
    const cheek = at(new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), M("#e98a7a", { transparent: true, opacity: 0.45 })), s * 0.12, 0.95, 0.19); cheek.lookAt(s * 0.4, 0.95, 1); g.add(cheek);
  }
  g.add(at(mesh(ell(0.03, 0.035, 0.03, 10), skin), 0, 0.965, 0.215));                       // nose
  const smile = at(mesh(new THREE.TorusGeometry(0.045, 0.009, 6, 14, Math.PI), M("#7a2e22")), 0, 0.925, 0.2); smile.rotation.z = Math.PI; g.add(smile);
  if (o.beard) {
    const b = at(mesh(ell(0.15, 0.075, 0.08), M(o.beard, { roughness: 0.9 })), 0, 0.84, 0.135); g.add(b);
    for (const s of [-1, 1]) { const sb = at(mesh(ell(0.04, 0.09, 0.06), M(o.beard, { roughness: 0.9 })), s * 0.17, 0.9, 0.085); sb.rotation.z = s * 0.3; g.add(sb); }
    for (const s of [-1, 1]) { const mu = at(mesh(ell(0.04, 0.013, 0.02), M(o.beard)), s * 0.035, 0.946, 0.205); mu.rotation.z = s * 0.25; g.add(mu); }
    smile.position.set(0, 0.918, 0.212);
  }
  return { g, head };
}
function ghutra(g, color = "#ffffff", egal = true, tex = null) {
  const mat = tex ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide }) : M(color, { side: THREE.DoubleSide, roughness: 0.7 });
  g.add(at(mesh(new THREE.SphereGeometry(0.236, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), mat), 0, 0.99, 0));
  const drape = at(mesh(new THREE.CylinderGeometry(0.236, 0.31, 0.44, 28, 1, true, Math.PI * 0.3, Math.PI * 1.4), mat), 0, 0.79, -0.01); g.add(drape);
  if (egal) for (const y of [1.1, 1.135]) { const r = at(mesh(new THREE.TorusGeometry(0.205, 0.022, 8, 28), M("#151515")), 0, y, -0.01); r.rotation.x = Math.PI / 2 + 0.12; g.add(r); }
}
function hijab(g, color = "#17171a") {
  const mat = M(color, { side: THREE.DoubleSide, roughness: 0.75 });
  // a hood around the face: open at the front (+z)
  g.add(at(mesh(new THREE.SphereGeometry(0.25, 28, 20, Math.PI / 2 + 1.0, Math.PI * 2 - 2.0, 0, Math.PI * 0.8), mat), 0, 0.99, -0.005));
  const band = at(mesh(new THREE.TorusGeometry(0.235, 0.03, 8, 28, Math.PI * 1.1), mat), 0, 0.99, 0.02); band.rotation.set(0, 0, -0.05 * Math.PI); band.rotation.x = -0.25; g.add(band);
  g.add(at(mesh(new THREE.SphereGeometry(0.252, 28, 10, 0, Math.PI * 2, 0, Math.PI * 0.2), mat), 0, 0.99, 0));
  g.add(at(mesh(new THREE.CylinderGeometry(0.17, 0.3, 0.22, 28), mat), 0, 0.74, 0));
}
function turban(g) {
  const w = M("#f4f1ea", { roughness: 0.8 });
  g.add(at(mesh(new THREE.SphereGeometry(0.23, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), w), 0, 1.02, 0));
  for (let i = 0; i < 3; i++) { const t = at(mesh(new THREE.TorusGeometry(0.21 - i * 0.025, 0.04, 8, 28), w), 0, 1.08 + i * 0.05, 0); t.rotation.x = Math.PI / 2 + 0.1; g.add(t); }
}
function bisht(g, color) {   // open cloak over the shoulders
  g.add(at(mesh(new THREE.CylinderGeometry(0.2, 0.33, 0.66, 28, 1, true, Math.PI * 0.18, Math.PI * 1.64), M(color, { side: THREE.DoubleSide })), 0, 0.42, 0));
  for (const s of [-1, 1]) { const e = at(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), GOLD()), s * 0.1, 0.43, 0.25); e.rotation.x = -0.25; e.rotation.z = s * 0.12; g.add(e); }
}
// arms: pose "down" | "front" | "up" | "cup" (forearm raised in front); returns the hand position
const HAND = { down: [0.31, 0.36, 0.05], front: [0.13, 0.5, 0.27], up: [0.36, 0.92, 0.12], cup: [0.2, 0.6, 0.25] };
function arm(g, side, pose, sleeve, skin = SKIN) {
  const S = new THREE.Vector3(side * 0.22, 0.66, 0), h = HAND[pose], H = new THREE.Vector3(side * h[0], h[1], h[2]);
  g.add(limb(S, H, 0.062, M(sleeve)));
  g.add(at(mesh(new THREE.SphereGeometry(0.06, 14, 10), M(skin)), H.x, H.y, H.z));
  return H;
}

// ---------------------------------------------------------------- props
function bird() {
  const g = new THREE.Group(), br = M("#8a5a33"), dk = M("#5a3a22");
  g.add(at(mesh(ell(0.08, 0.13, 0.08), br), 0, 0.12, 0));
  g.add(at(mesh(new THREE.SphereGeometry(0.06, 14, 10), br), 0, 0.27, 0.02));
  g.add(at(mesh(ell(0.05, 0.035, 0.055), M("#7a2e1e")), 0, 0.31, 0.02));                     // hood
  const bk = at(mesh(new THREE.ConeGeometry(0.02, 0.06, 8), M("#e0b43a")), 0, 0.26, 0.085); bk.rotation.x = Math.PI / 2 + 0.5; g.add(bk);
  for (const s of [-1, 1]) { const w = at(mesh(ell(0.035, 0.12, 0.07), dk), s * 0.075, 0.12, -0.01); w.rotation.z = s * 0.15; g.add(w); }
  const t = at(mesh(new THREE.BoxGeometry(0.06, 0.1, 0.03), dk), 0, 0.0, -0.05); t.rotation.x = 0.4; g.add(t);
  return g;
}
function dallahPot() {
  const g = new THREE.Group(), gold = GOLD();
  g.add(mesh(lathe([[0, 0], [0.07, 0], [0.075, 0.03], [0.06, 0.09], [0.035, 0.12], [0.03, 0.16], [0.05, 0.19], [0.0, 0.2]], 18), gold));
  const sp = at(mesh(new THREE.CylinderGeometry(0.008, 0.018, 0.13, 8), gold), 0, 0.12, 0.08); sp.rotation.x = 0.9; g.add(sp);
  const hd = at(mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 14, Math.PI * 1.2), gold), 0, 0.1, -0.06); hd.rotation.y = Math.PI / 2; g.add(hd);
  return g;
}
function oyster() {
  const g = new THREE.Group(), sh = M("#9b8c7c", { roughness: 0.8 }), inn = M("#f4e9f2", { roughness: 0.25, metalness: 0.2 });
  g.add(mesh(ell(0.1, 0.025, 0.08), sh));
  const top = at(mesh(ell(0.1, 0.025, 0.08), sh), 0, 0.04, -0.05); top.rotation.x = -0.9; g.add(top);
  g.add(at(mesh(ell(0.085, 0.01, 0.065), inn), 0, 0.02, 0));
  g.add(at(mesh(new THREE.SphereGeometry(0.03, 16, 12), M("#fffaf2", { roughness: 0.1, metalness: 0.1, envMap: ENV })), 0, 0.045, 0.01));
  return g;
}
function trap() {   // qarqoor: dome-shaped wire fish trap
  const g = new THREE.Group();
  g.add(mesh(lathe([[0.17, 0], [0.18, 0.06], [0.15, 0.15], [0.09, 0.21], [0, 0.23]], 14), M("#b9a37a", { wireframe: true })));
  g.add(at(mesh(new THREE.TorusGeometry(0.17, 0.012, 6, 24), M("#8a6a3a")), 0, 0, 0)).rotation.x = Math.PI / 2;
  const f = at(mesh(ell(0.07, 0.03, 0.02), M("#7fa3b8", { metalness: 0.4, roughness: 0.3 })), 0, 0.07, 0); g.add(f);
  return g;
}
function camelMini() {
  const g = new THREE.Group(), c = M("#c89a62"), d = M("#a5774a");
  g.add(at(mesh(ell(0.2, 0.13, 0.11), c), 0, 0.42, 0));
  g.add(at(mesh(ell(0.09, 0.09, 0.08), c), -0.02, 0.56, 0));
  for (const [x, z] of [[-0.13, -0.06], [-0.13, 0.06], [0.13, -0.06], [0.13, 0.06]]) g.add(limb(new THREE.Vector3(x, 0.38, z), new THREE.Vector3(x, 0.02, z), 0.028, d));
  g.add(limb(new THREE.Vector3(0.17, 0.45, 0), new THREE.Vector3(0.24, 0.72, 0), 0.04, c));
  const h = at(mesh(ell(0.1, 0.055, 0.06), c), 0.3, 0.76, 0); h.rotation.z = -0.25; g.add(h);
  for (const s of [-1, 1]) g.add(at(mesh(new THREE.SphereGeometry(0.012, 6, 4), M("#111")), 0.31, 0.79, s * 0.05));
  return g;
}
function tablet() { const g = new THREE.Group(); g.add(mesh(new THREE.BoxGeometry(0.2, 0.15, 0.015), M("#2a2d33"))); g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.12), M("#7fd3ff", { emissive: "#3aa6d8", emissiveIntensity: 0.6 })), 0, 0, 0.009)); return g; }
function burner() {   // mabkhara with smoke
  const g = new THREE.Group(), gold = GOLD();
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.05, 4), gold));
  g.add(at(mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.07, 4), gold), 0, 0.06, 0));
  const smoke = M("#ffffff", { transparent: true, opacity: 0.55 });
  [[0, 0.14, 0.03], [0.02, 0.2, 0.05], [-0.01, 0.26, 0.06]].forEach(([x, y, r]) => g.add(at(new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), smoke), x, y, 0)));
  return g;
}
function hardHat(g) {
  const y = M("#ffcc1a", { roughness: 0.35 });
  g.add(at(mesh(new THREE.SphereGeometry(0.255, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), y), 0, 1.1, -0.01));
  const br = at(mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.022, 28), y), 0, 1.1, 0.0); br.rotation.x = -0.08; g.add(br);
  g.add(at(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.46), y), 0, 1.34, -0.01));
}

// ---------------------------------------------------------------- the characters
const WHITE = "#f7f5f0";
const BUILD = {
  falcon() { const { g } = base({ robe: WHITE, beard: "#2b1d14" }); ghutra(g); arm(g, 1, "down", WHITE); const H = arm(g, -1, "up", WHITE); g.add(at(mesh(new THREE.SphereGeometry(0.065, 12, 8), M("#6b4325")), H.x, H.y, H.z)); const b = bird(); b.position.set(H.x, H.y + 0.04, H.z); g.add(b); return g; },
  dhow() { const { g } = base({ robe: "#efe6d2", beard: "#f2f2f2", brow: "#e8e8e8", skin: SKIN_OLD }); bisht(g, "#5b3b22"); turban(g); arm(g, 1, "down", "#efe6d2", SKIN_OLD); const H = arm(g, -1, "cup", "#efe6d2", SKIN_OLD); const t = at(mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.32, 12), GOLD()), H.x + 0.02, H.y + 0.06, H.z + 0.06); t.rotation.x = 1.1; t.rotation.z = 0.3; g.add(t); return g; },
  pearl() { const { g } = base({ robe: "#2f4b7a" }); g.add(at(mesh(new THREE.SphereGeometry(0.232, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), M("#2a1a10", { roughness: 0.8 })), 0, 0.985, -0.01)); for (const s of [-1, 0, 1]) g.add(at(mesh(ell(0.05, 0.035, 0.04), M("#2a1a10", { roughness: 0.8 })), s * 0.07, 1.165, 0.15)); arm(g, 1, "front", "#2f4b7a"); arm(g, -1, "front", "#2f4b7a"); const o = oyster(); o.position.set(0, 0.55, 0.3); g.add(o); return g; },
  dallah() { const { g } = base({ robe: WHITE, beard: "#2b1d14" }); ghutra(g); const H = arm(g, -1, "cup", WHITE); const d = dallahPot(); d.position.set(H.x, H.y - 0.02, H.z + 0.04); g.add(d); const H2 = arm(g, 1, "cup", WHITE); g.add(at(mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.04, 12), M("#ffffff")), H2.x, H2.y + 0.06, H2.z)); return g; },
  camel() { const g = new THREE.Group(); const { g: m } = base({ robe: "#e9dcc4", beard: "#2b1d14" }); ghutra(m, null, true, shemagh()); arm(m, -1, "down", "#e9dcc4"); arm(m, 1, "front", "#e9dcc4"); m.position.x = -0.12; g.add(m); const c = camelMini(); c.scale.setScalar(1.35); c.position.set(0.2, 0, -0.2); c.rotation.y = -0.35; g.add(c); return g; },
  qarqoor() { const { g } = base({ robe: "#3b6fa6", beard: "#f2f2f2", brow: "#e8e8e8", skin: SKIN_OLD }); ghutra(g); arm(g, 1, "front", "#3b6fa6", SKIN_OLD); arm(g, -1, "front", "#3b6fa6", SKIN_OLD); const t = trap(); t.position.set(0, 0.47, 0.3); g.add(t); return g; },
  tajra() { const { g } = base({ robe: "#141417", hem: "gold" }); hijab(g); arm(g, 1, "down", "#141417"); const H = arm(g, -1, "cup", "#141417"); const t = tablet(); t.position.set(H.x + 0.04, H.y + 0.05, H.z + 0.03); t.rotation.x = -0.3; g.add(t); return g; },
  jadda() { const { g } = base({ robe: "#1b1b1e", skin: SKIN_OLD, brow: "#9a9a9a", hem: "#7a5c2a" }); hijab(g, "#1b1b1e"); arm(g, 1, "front", "#1b1b1e", SKIN_OLD); arm(g, -1, "front", "#1b1b1e", SKIN_OLD); const b = burner(); b.position.set(0, 0.52, 0.3); g.add(b); g.scale.set(1, 0.95, 1); return g; },
  sadu() { const { g } = base({ robe: "#2a1e1e" }); hijab(g); arm(g, 1, "front", "#2a1e1e"); arm(g, -1, "front", "#2a1e1e"); const r = at(mesh(new THREE.PlaneGeometry(0.34, 0.46), new THREE.MeshStandardMaterial({ map: sadu(), roughness: 0.9, side: THREE.DoubleSide })), 0, 0.32, 0.33); g.add(r); return g; },
  muhandisa() { const { g } = base({ robe: "#c9b48e" }); hijab(g, "#2a3550"); hardHat(g); arm(g, 1, "down", "#c9b48e"); const H = arm(g, -1, "cup", "#c9b48e"); const p = at(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 14), M("#3f7fd0")), H.x, H.y, H.z + 0.02); p.rotation.z = Math.PI / 2 - 0.4; g.add(p); return g; },
};
export const hasFigure = (kind) => kind in BUILD;
export function figure(kind) {
  const g = (BUILD[kind] || BUILD.falcon)();
  // drawn after the area-name labels so a piece is never hidden behind its area's name
  g.traverse((o) => { if (o.isMesh) { o.renderOrder = 20; o.material.transparent = true; } });
  return g;
}
