// Small stylised landmark icons, one per famous place (port, oil field, souq, palace...).
// Each fits in roughly a 1.4 x 1.4 footprint, sits at y = 0 and faces +z.
import * as THREE from "./vendor/three.module.min.js?v=74";

const mats = {};
const mat = (color, o = {}) => (mats[color + JSON.stringify(o)] ||= new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o }));
function part(g, geo, color, x = 0, y = 0, z = 0, o) {
  const m = new THREE.Mesh(geo, mat(color, o)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m;
}
const box = (g, w, h, d, c, x = 0, y = 0, z = 0, o) => part(g, new THREE.BoxGeometry(w, h, d), c, x, y + h / 2, z, o);
const cyl = (g, r0, r1, h, c, x = 0, y = 0, z = 0, n = 14, o) => part(g, new THREE.CylinderGeometry(r0, r1, h, n), c, x, y + h / 2, z, o);
const dome = (g, r, c, x = 0, y = 0, z = 0, o) => part(g, new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), c, x, y, z, o);
const pad = (g, r = 0.72, c = "#e9dcc2") => { const m = part(g, new THREE.CylinderGeometry(r, r + 0.04, 0.06, 28), c, 0, 0.03); m.castShadow = false; };

const SEA = "#2f8fbf", WHITE = "#f6f1e6", SAND = "#e2cfa6", STEEL = "#8d97a3", RED = "#c8453b", GOLD = "#e0b13c";

function port() {        // container ship at a quay with a gantry crane
  const g = new THREE.Group(); pad(g, 0.75, "#cfd5da");
  part(g, new THREE.CylinderGeometry(0.62, 0.62, 0.03, 28, 1, false, 0, Math.PI), SEA, 0, 0.075, 0).castShadow = false;
  box(g, 1.15, 0.2, 0.34, "#2b4c6f", 0, 0.08, 0.28); box(g, 0.2, 0.26, 0.3, WHITE, -0.48, 0.28, 0.28);
  const cc = ["#d9534f", "#f0ad4e", "#3c8dbc", "#5cb85c", "#d9534f", "#3c8dbc"];
  cc.forEach((c, i) => box(g, 0.16, 0.12, 0.13, c, -0.25 + (i % 4) * 0.17, 0.28 + Math.floor(i / 4) * 0.12, 0.28 + (i % 2 ? 0.07 : -0.07)));
  for (const x of [-0.2, 0.25]) for (const z of [-0.35, 0.05]) box(g, 0.05, 0.85, 0.05, RED, x, 0.06, z);
  box(g, 0.6, 0.07, 0.12, RED, 0.02, 0.9, -0.15); box(g, 0.08, 0.07, 1.0, RED, 0.25, 0.9, 0.0); box(g, 0.08, 0.07, 1.0, RED, -0.2, 0.9, 0.0);
  return g;
}
function oil() {         // pumpjack beside a small tank
  const g = new THREE.Group(); pad(g, 0.7, "#d8c7a4");
  box(g, 0.9, 0.08, 0.26, "#555", 0, 0.06);
  for (const s of [-1, 1]) part(g, new THREE.BoxGeometry(0.05, 0.6, 0.05), "#444", 0, 0.42, s * 0.08).rotation.x = s * 0.18;
  const beam = box(g, 1.0, 0.08, 0.1, "#f0c419", 0, 0.68); beam.rotation.z = 0.16;
  const head = part(g, new THREE.CylinderGeometry(0.18, 0.18, 0.12, 16, 1, false, 0, Math.PI), "#f0c419", 0.5, 0.66, 0); head.rotation.set(Math.PI / 2, 0, -Math.PI / 2 + 0.16);
  box(g, 0.02, 0.6, 0.02, "#333", 0.56, 0.06);
  part(g, new THREE.CylinderGeometry(0.11, 0.11, 0.18, 12), RED, -0.42, 0.2, 0).rotation.x = Math.PI / 2;
  cyl(g, 0.2, 0.2, 0.36, WHITE, 0.25, 0.06, -0.4);
  return g;
}
function refinery() {    // tanks, a column and a flare stack
  const g = new THREE.Group(); pad(g, 0.75, "#d8c7a4");
  cyl(g, 0.24, 0.24, 0.32, WHITE, -0.35, 0.06, 0.25); cyl(g, 0.2, 0.2, 0.28, WHITE, 0.15, 0.06, 0.38);
  cyl(g, 0.1, 0.1, 1.0, STEEL, 0.25, 0.06, -0.15); for (let k = 1; k <= 4; k++) cyl(g, 0.13, 0.13, 0.03, "#666", 0.25, 0.06 + k * 0.22, -0.15);
  cyl(g, 0.04, 0.05, 1.25, RED, -0.3, 0.06, -0.3, 8);
  part(g, new THREE.ConeGeometry(0.08, 0.22, 8), "#ff9d2e", -0.3, 1.42, -0.3, { emissive: "#ff6a00", emissiveIntensity: 1.2 });
  return g;
}
function souq() {        // arched gate with striped awnings
  const g = new THREE.Group(); pad(g, 0.72, "#e6d2ab");
  box(g, 1.1, 0.62, 0.5, SAND, 0, 0.06, -0.1);
  box(g, 0.36, 0.42, 0.06, "#6b4a2b", 0, 0.06, 0.16);
  part(g, new THREE.CylinderGeometry(0.18, 0.18, 0.06, 16, 1, false, -Math.PI / 2, Math.PI), "#6b4a2b", 0, 0.48, 0.16).rotation.x = Math.PI / 2;
  for (const x of [-0.55, 0.55]) { cyl(g, 0.1, 0.1, 0.85, SAND, x, 0.06, -0.1, 10); dome(g, 0.1, "#c9a76b", x, 0.91, -0.1); }
  ["#c0392b", "#f1e3c6", "#c0392b", "#f1e3c6"].forEach((c, i) => { const a = box(g, 0.13, 0.03, 0.3, c, -0.4 + i * 0.13 + (i > 1 ? 0.28 : 0), 0.4, 0.28); a.rotation.x = 0.4; });
  for (let i = 0; i < 3; i++) box(g, 0.14, 0.12, 0.14, ["#b5651d", "#e0a030", "#8e5a2a"][i], -0.35 + i * 0.35, 0.06, 0.48);
  return g;
}
function palace(color = WHITE, domeC = "#3f7cc4") {   // walls, gate and a big dome
  const g = new THREE.Group(); pad(g, 0.78, "#e8dcc4");
  box(g, 1.2, 0.36, 0.8, color, 0, 0.06, -0.05);
  box(g, 0.5, 0.5, 0.5, color, 0, 0.42, -0.1); dome(g, 0.25, domeC, 0, 0.92, -0.1, { metalness: 0.3, roughness: 0.35 });
  for (const [x, z] of [[-0.6, -0.45], [0.6, -0.45], [-0.6, 0.35], [0.6, 0.35]]) { cyl(g, 0.09, 0.09, 0.6, color, x, 0.06, z, 10); dome(g, 0.09, GOLD, x, 0.66, z); }
  box(g, 0.24, 0.26, 0.04, "#6b4a2b", 0, 0.06, 0.36);
  return g;
}
function fort() {        // the Red Fort: crenellated red walls, corner towers
  const g = new THREE.Group(); pad(g, 0.78, "#e3cba6");
  const R = "#b5523b";
  for (const [x, z, w, d] of [[0, -0.5, 1.1, 0.1], [0, 0.5, 1.1, 0.1], [-0.55, 0, 0.1, 1.1], [0.55, 0, 0.1, 1.1]]) {
    box(g, w, 0.36, d, R, x, 0.06, z);
    const n = 5; for (let k = 0; k < n; k++) { const t = (k + 0.5) / n - 0.5; box(g, 0.08, 0.08, 0.08, R, x + (w > d ? t * w : 0), 0.42, z + (w > d ? 0 : t * d)); }
  }
  for (const [x, z] of [[-0.55, -0.5], [0.55, -0.5], [-0.55, 0.5], [0.55, 0.5]]) cyl(g, 0.15, 0.16, 0.56, R, x, 0.06, z, 12);
  box(g, 0.24, 0.3, 0.12, "#5a3020", 0, 0.06, 0.52);
  box(g, 0.4, 0.3, 0.4, "#c96a4f", 0, 0.06, -0.05);
  return g;
}
function boat(dhow = false) {   // sailing boat on a patch of water
  const g = new THREE.Group();
  const w = part(g, new THREE.CylinderGeometry(0.72, 0.72, 0.05, 28), SEA, 0, 0.03, 0, { roughness: 0.25 }); w.castShadow = false;
  const hull = part(g, new THREE.CylinderGeometry(0.16, 0.08, 0.95, 4, 1), dhow ? "#8a5a32" : WHITE, 0, 0.18, 0); hull.rotation.set(0, Math.PI / 4, Math.PI / 2); hull.scale.set(1, 1, 0.75);
  cyl(g, 0.025, 0.025, 1.0, "#5b4630", 0.05, 0.2, 0, 6);
  const sail = new THREE.Shape(); sail.moveTo(0, 0); sail.lineTo(dhow ? -0.5 : 0, 0.82); sail.lineTo(dhow ? 0.25 : -0.42, 0); sail.lineTo(0, 0);
  const s = part(g, new THREE.ShapeGeometry(sail), dhow ? "#f3e6c8" : "#ffffff", 0.06, 0.3, 0, { side: THREE.DoubleSide }); s.rotation.y = Math.PI / 2;
  if (!dhow) { const s2 = new THREE.Shape(); s2.moveTo(0, 0); s2.lineTo(0, 0.6); s2.lineTo(0.32, 0); s2.lineTo(0, 0); const t = part(g, new THREE.ShapeGeometry(s2), "#3c8dbc", 0.04, 0.3, 0, { side: THREE.DoubleSide }); t.rotation.y = Math.PI / 2; }
  return g;
}
function chalet() {      // beach chalet with umbrella
  const g = new THREE.Group(); pad(g, 0.72, "#f0deb4");
  part(g, new THREE.CylinderGeometry(0.72, 0.72, 0.035, 28, 1, false, 0, Math.PI), SEA, 0, 0.08, 0, { roughness: 0.25 }).castShadow = false;
  box(g, 0.6, 0.4, 0.38, WHITE, -0.1, 0.06, -0.35); box(g, 0.66, 0.05, 0.44, "#3c8dbc", -0.1, 0.46, -0.35);
  cyl(g, 0.02, 0.02, 0.55, "#777", 0.4, 0.06, -0.05, 6);
  part(g, new THREE.ConeGeometry(0.3, 0.14, 10), "#e74c3c", 0.4, 0.66, -0.05);
  box(g, 0.28, 0.04, 0.12, "#f39c12", 0.05, 0.06, -0.02);
  return g;
}
function windmill() {    // farm water-pump windmill and trough
  const g = new THREE.Group(); pad(g, 0.68, "#d8c39a");
  for (const [x, z] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) { const l = box(g, 0.035, 1.0, 0.035, STEEL, x * 0.7, 0.06, z * 0.7); l.rotation.set(-z * 0.25, 0, x * 0.25); }
  const hub = new THREE.Group(); hub.position.set(0, 1.08, 0.1); g.add(hub);
  for (let k = 0; k < 8; k++) { const b = part(hub, new THREE.BoxGeometry(0.06, 0.32, 0.015), k % 2 ? WHITE : RED, 0, 0, 0); b.geometry = b.geometry.clone().translate(0, 0.2, 0); b.rotation.z = (k / 8) * Math.PI * 2; }
  part(hub, new THREE.BoxGeometry(0.05, 0.05, 0.35), "#666", 0, 0, -0.15);
  hub.userData.spin = "z";
  box(g, 0.5, 0.12, 0.24, "#9aa4ad", 0.35, 0.06, 0.35); box(g, 0.44, 0.02, 0.18, SEA, 0.35, 0.17, 0.35);
  return g;
}
function plane() {       // airliner on a strip of apron
  const g = new THREE.Group(); pad(g, 0.78, "#b9bec4");
  box(g, 0.08, 0.005, 1.2, "#ffffff", 0, 0.06, 0);
  const body = part(g, new THREE.CylinderGeometry(0.09, 0.07, 1.1, 12), WHITE, 0, 0.32, 0); body.rotation.x = Math.PI / 2;
  part(g, new THREE.SphereGeometry(0.09, 12, 8), WHITE, 0, 0.32, 0.55);
  box(g, 1.1, 0.03, 0.22, "#dfe4ea", 0, 0.29, 0.02);
  box(g, 0.42, 0.025, 0.12, "#dfe4ea", 0, 0.33, -0.48); box(g, 0.025, 0.24, 0.16, "#1d6fb8", 0, 0.35, -0.48);
  for (const x of [-0.28, 0.28]) { const e = part(g, new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10), STEEL, x, 0.24, 0.08); e.rotation.x = Math.PI / 2; }
  for (const [x, z] of [[0, 0.4], [-0.12, 0], [0.12, 0]]) box(g, 0.03, 0.2, 0.03, "#555", x, 0.06, z);
  return g;
}
function fountain() {    // park fountain with arches
  const g = new THREE.Group(); pad(g, 0.75, "#e9e1d0");
  cyl(g, 0.55, 0.58, 0.12, "#d6cbb5", 0, 0.06, 0, 24); part(g, new THREE.CylinderGeometry(0.5, 0.5, 0.02, 24), SEA, 0, 0.19, 0, { roughness: 0.2 });
  cyl(g, 0.08, 0.1, 0.4, "#d6cbb5", 0, 0.06); cyl(g, 0.25, 0.2, 0.05, "#d6cbb5", 0, 0.46);
  part(g, new THREE.ConeGeometry(0.1, 0.35, 10), "#bfe6ff", 0, 0.68, 0, { transparent: true, opacity: 0.75, emissive: "#6ec6ff", emissiveIntensity: 0.3 });
  return g;
}
function pavilion() {    // exhibition hall: wide white shell
  const g = new THREE.Group(); pad(g, 0.78, "#e6e1d6");
  const sh = part(g, new THREE.SphereGeometry(0.62, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), WHITE, 0, 0.06, 0); sh.scale.set(1, 0.55, 0.8);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; box(g, 0.04, 0.5, 0.04, "#2a7fc1", Math.cos(a) * 0.66, 0.06, Math.sin(a) * 0.53); }
  box(g, 0.3, 0.2, 0.05, "#2a7fc1", 0, 0.06, 0.5);
  return g;
}
function university() {  // columns, pediment and a graduation cap
  const g = new THREE.Group(); pad(g, 0.75, "#e8e0cc");
  box(g, 1.1, 0.1, 0.7, "#d9d2c2", 0, 0.06); box(g, 1.0, 0.5, 0.35, "#efe9dc", 0, 0.16, -0.15);
  for (let k = 0; k < 5; k++) cyl(g, 0.045, 0.045, 0.5, WHITE, -0.4 + k * 0.2, 0.16, 0.18, 10);
  box(g, 1.06, 0.07, 0.5, WHITE, 0, 0.66, 0.0);
  const roof = part(g, new THREE.CylinderGeometry(0.3, 0.3, 1.06, 3), "#d0c6b0", 0, 0.73, 0); roof.rotation.set(0, 0, Math.PI / 2); roof.scale.set(0.6, 1, 0.85);
  box(g, 0.3, 0.03, 0.3, "#1b2a41", 0, 0.98, 0).rotation.y = Math.PI / 4; cyl(g, 0.08, 0.08, 0.08, "#1b2a41", 0, 0.9, 0);
  return g;
}
function mosque() {      // new town: dome and minaret
  const g = new THREE.Group(); pad(g, 0.72, "#e6dcc6");
  box(g, 0.75, 0.42, 0.7, WHITE, -0.1, 0.06); dome(g, 0.28, "#2e9c8f", -0.1, 0.48, 0, { metalness: 0.2, roughness: 0.4 });
  cyl(g, 0.08, 0.09, 1.1, WHITE, 0.45, 0.06, -0.2, 10); cyl(g, 0.11, 0.11, 0.05, "#d9cdb5", 0.45, 0.85, -0.2); part(g, new THREE.ConeGeometry(0.08, 0.22, 10), "#2e9c8f", 0.45, 1.27, -0.2);
  box(g, 0.22, 0.24, 0.04, "#6b4a2b", -0.1, 0.06, 0.36);
  return g;
}
function tallTower() {   // Silk City's mega tower
  const g = new THREE.Group(); pad(g, 0.7, "#dcd7cf");
  for (let k = 0; k < 4; k++) { const h = 0.55, r = 0.3 - k * 0.06; cyl(g, r - 0.02, r, h, k % 2 ? "#9fc3dd" : "#bcd6e8", 0, 0.06 + k * h, 0, 6, { metalness: 0.4, roughness: 0.2 }); }
  cyl(g, 0.01, 0.03, 0.5, STEEL, 0, 2.26, 0, 6);
  return g;
}
function border() {      // crossing: canopy, booth, barrier and flag
  const g = new THREE.Group(); pad(g, 0.75, "#c9c3b8");
  for (const x of [-0.5, 0.5]) box(g, 0.08, 0.6, 0.08, "#ddd", x, 0.06, 0);
  box(g, 1.2, 0.08, 0.5, "#1d6b3a", 0, 0.66, 0); box(g, 1.2, 0.04, 0.5, WHITE, 0, 0.62, 0);
  box(g, 0.22, 0.32, 0.22, WHITE, -0.25, 0.06, 0.05); box(g, 0.24, 0.04, 0.24, RED, -0.25, 0.38, 0.05);
  const bar = box(g, 0.55, 0.04, 0.04, RED, 0.15, 0.3, 0.32); bar.rotation.z = 0.0; box(g, 0.08, 0.3, 0.08, "#333", -0.1, 0.06, 0.32);
  cyl(g, 0.015, 0.015, 0.9, STEEL, 0.48, 0.06, 0.4, 6);
  [["#007a3d", 0.1], ["#ffffff", 0.0], ["#ce1126", -0.1]].forEach(([c, dy]) => box(g, 0.3, 0.07, 0.01, c, 0.64, 0.82 + dy, 0.4));
  box(g, 0.07, 0.21, 0.012, "#000", 0.52, 0.72, 0.4);
  return g;
}
function power() {       // power station: hall and striped chimneys
  const g = new THREE.Group(); pad(g, 0.75, "#cfc8bb");
  box(g, 0.9, 0.38, 0.5, "#cfd6dd", -0.1, 0.06, 0.15); box(g, 0.92, 0.04, 0.52, STEEL, -0.1, 0.44, 0.15);
  for (const x of [-0.25, 0.25]) for (let k = 0; k < 5; k++) cyl(g, 0.09 - k * 0.004, 0.1 - k * 0.004, 0.24, k % 2 ? WHITE : RED, x, 0.06 + k * 0.24, -0.3, 12);
  return g;
}
function marina() {      // yachts in a small marina
  const g = boat(false); g.children[0].scale.set(1, 1, 1);
  const b2 = boat(false); b2.children.shift(); b2.scale.setScalar(0.65); b2.position.set(0.35, 0, 0.3); g.add(b2);
  box(g, 1.0, 0.05, 0.12, "#a77b52", 0, 0.03, -0.45);
  return g;
}

const BUILD = {
  C03: souq, A12: souq,
  C07: fountain, C14: port, C27: port, A14: port, X18: port,
  C29: () => boat(true), H03: marina, A19: () => boat(false), A18: chalet,
  H08: () => palace(), J02: fort,
  H13: pavilion, F13: university, J13: mosque, X02: tallTower,
  A13: oil, X04: oil, X05: oil, X14: oil, X15: oil, A15: refinery,
  A20: windmill, J14: windmill, X01: plane, X11: border, X17: border, X16: power,
};
export function landmarkIcon(id) { const f = BUILD[id]; return f ? f() : null; }
