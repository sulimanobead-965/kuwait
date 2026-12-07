// قطع اللعب الكويتية: صقر، بوم (نوخذة)، محارة ولؤلؤة (غوّاص)، دلّة (قهوجي)، جمل (راعي بل)، قرقور وسمكة (حدّاق)
// مجسّمات معدنية فضية على قاعدة بلون اللاعب — كلها مبنية بالكود.
import * as THREE from "./vendor/three.module.min.js?v=75";

let silver, pearlMat, sailMat, goldMat;
export function initTokenMaterials(envMap) {
  silver = new THREE.MeshStandardMaterial({ color: "#eef1f5", metalness: 0.75, roughness: 0.28, envMap, envMapIntensity: 2.2 });
  pearlMat = new THREE.MeshStandardMaterial({ color: "#fffaf0", metalness: 0.1, roughness: 0.15, envMap, envMapIntensity: 1.5 });
  goldMat = new THREE.MeshStandardMaterial({ color: "#ffd36a", metalness: 0.85, roughness: 0.25, envMap, envMapIntensity: 2 });
  sailMat = new THREE.MeshStandardMaterial({ color: "#eef0f2", metalness: 0.6, roughness: 0.3, envMap, side: THREE.DoubleSide });
}
const mesh = (geo, mat = silver) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; };
const ell = (rx, ry, rz, seg = 20) => { const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)); g.scale(rx, ry, rz); return g; };
const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

function falcon() {
  const g = new THREE.Group();
  const post = mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.5, 10)); post.position.y = 0.25; g.add(post);
  const perch = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 10)); perch.rotation.z = Math.PI / 2; perch.position.y = 0.52; g.add(perch);
  const body = mesh(ell(0.2, 0.34, 0.18)); body.position.set(0, 0.86, 0); body.rotation.z = -0.15; g.add(body);
  const head = mesh(ell(0.13, 0.13, 0.13)); head.position.set(0.06, 1.24, 0); g.add(head);
  const beak = mesh(new THREE.ConeGeometry(0.045, 0.14, 8)); beak.rotation.z = -Math.PI / 2 - 0.6; beak.position.set(0.2, 1.2, 0); g.add(beak);
  for (const s of [-1, 1]) { const w = mesh(ell(0.08, 0.32, 0.16)); w.position.set(-0.05, 0.86, s * 0.17); w.rotation.set(s * 0.25, 0, -0.25); g.add(w); }
  const tail = mesh(new THREE.BoxGeometry(0.08, 0.26, 0.14)); tail.position.set(-0.12, 0.55, 0); tail.rotation.z = 0.35; g.add(tail);
  const hood = mesh(ell(0.135, 0.07, 0.135)); hood.position.set(0.05, 1.33, 0); g.add(hood);
  return g;
}
function dhow() {
  const g = new THREE.Group();
  const s = new THREE.Shape(); // side profile of a boom: raked bow, high stern
  s.moveTo(-0.75, 0.42); s.lineTo(-0.55, 0.05); s.quadraticCurveTo(0, -0.05, 0.5, 0.06); s.lineTo(0.85, 0.5); s.lineTo(0.62, 0.32); s.lineTo(-0.5, 0.3); s.lineTo(-0.62, 0.48); s.closePath();
  const hull = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }); hull.translate(0, 0.05, -0.18);
  g.add(mesh(hull));
  const mast = mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.25, 8)); mast.position.set(0.05, 0.95, 0); mast.rotation.z = -0.12; g.add(mast);
  const sail = new THREE.Shape(); sail.moveTo(-0.55, 0.45); sail.lineTo(0.62, 1.55); sail.quadraticCurveTo(0.35, 0.8, 0.28, 0.42); sail.closePath();
  const sm = mesh(new THREE.ShapeGeometry(sail), sailMat); sm.position.z = 0.04; g.add(sm);
  const yard = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 6)); yard.position.set(0.03, 1.0, 0.04); yard.rotation.z = -0.82; g.add(yard);
  return g;
}
function pearl() {
  const g = new THREE.Group();
  const shellG = () => { const geo = new THREE.SphereGeometry(0.42, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); geo.scale(1, 0.38, 0.9); return geo; };
  const bottom = mesh(shellG()); bottom.rotation.x = Math.PI; bottom.position.y = 0.2; g.add(bottom);
  const top = mesh(shellG()); top.position.set(0, 0.24, -0.3); top.rotation.x = -1.0; g.add(top);
  for (let k = -3; k <= 3; k++) { const rib = mesh(new THREE.TorusGeometry(0.42, 0.012, 4, 24, Math.PI / 2.2)); rib.position.set(0, 0.24, -0.3); rib.rotation.set(-1.0 - Math.PI / 2, k * 0.17, Math.PI / 2 - 0.7); rib.scale.set(1, 0.9, 0.38); g.add(rib); }
  const p = mesh(new THREE.SphereGeometry(0.17, 24, 16), pearlMat); p.position.set(0, 0.36, 0.05); g.add(p);
  const stand = mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.12, 16)); stand.position.y = 0.06; g.add(stand);
  return g;
}
function dallah() {
  const g = new THREE.Group();
  g.add(mesh(lathe([[0, 0], [0.32, 0], [0.34, 0.04], [0.3, 0.08], [0.33, 0.3], [0.3, 0.46], [0.16, 0.6], [0.12, 0.72], [0.15, 0.82], [0.2, 0.88], [0.18, 0.92]])));
  const lid = mesh(lathe([[0, 0.92], [0.18, 0.92], [0.14, 1.04], [0.06, 1.12], [0, 1.14]])); g.add(lid);
  const fin = mesh(new THREE.SphereGeometry(0.06, 12, 8)); fin.position.y = 1.2; g.add(fin);
  const fin2 = mesh(new THREE.ConeGeometry(0.035, 0.12, 8)); fin2.position.y = 1.3; g.add(fin2);
  const spout = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.22, 0.45, 0), new THREE.Vector3(0.42, 0.62, 0), new THREE.Vector3(0.5, 0.86, 0), new THREE.Vector3(0.66, 1.0, 0)]), 16, 0.045, 8);
  g.add(mesh(spout));
  const handle = mesh(new THREE.TorusGeometry(0.26, 0.03, 8, 20, Math.PI * 1.1)); handle.position.set(-0.22, 0.62, 0); handle.rotation.z = Math.PI / 2 + 0.15; g.add(handle);
  return g;
}
function camel() {
  const g = new THREE.Group();
  const body = mesh(ell(0.42, 0.2, 0.18)); body.position.set(0, 0.72, 0); g.add(body);
  const hump = mesh(ell(0.2, 0.22, 0.15)); hump.position.set(-0.04, 0.9, 0); g.add(hump);
  const neck = mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.5, 10)); neck.position.set(0.48, 0.92, 0); neck.rotation.z = -0.6; g.add(neck);
  const head = mesh(ell(0.16, 0.08, 0.08)); head.position.set(0.66, 1.12, 0); head.rotation.z = -0.2; g.add(head);
  for (const [x, z] of [[0.28, 0.1], [0.28, -0.1], [-0.3, 0.1], [-0.3, -0.1]]) { const l = mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.6, 8)); l.position.set(x, 0.32, z); g.add(l); }
  const tail = mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.28, 6)); tail.position.set(-0.44, 0.6, 0); tail.rotation.z = 0.3; g.add(tail);
  return g;
}
function qarqoor() {
  const g = new THREE.Group();
  const dome = lathe([[0.02, 0.9], [0.22, 0.86], [0.42, 0.62], [0.48, 0.3], [0.42, 0.05], [0.36, 0]], 16);
  g.add(mesh(dome, new THREE.MeshStandardMaterial({ color: "#d9dde3", metalness: 0.9, roughness: 0.3, envMap: silver.envMap, wireframe: true })));
  const rim = mesh(new THREE.TorusGeometry(0.4, 0.035, 8, 24)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.04; g.add(rim);
  const ring2 = mesh(new THREE.TorusGeometry(0.46, 0.025, 8, 24)); ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.4; g.add(ring2);
  const fish = new THREE.Group();
  const fb = mesh(ell(0.26, 0.11, 0.06)); fish.add(fb);
  const ft = mesh(new THREE.ConeGeometry(0.1, 0.16, 4)); ft.rotation.z = Math.PI / 2; ft.position.x = -0.3; ft.scale.z = 0.4; fish.add(ft);
  fish.position.set(0, 1.0, 0); fish.rotation.z = 0.2; g.add(fish);
  return g;
}
function tajra() { // gold key leaning on a rising bar chart
  const g = new THREE.Group();
  [0.3, 0.55, 0.85].forEach((h, k) => { const b = mesh(new THREE.BoxGeometry(0.18, h, 0.18)); b.position.set(-0.28 + k * 0.24, h / 2, -0.08); g.add(b); });
  const key = new THREE.Group();
  const bow = mesh(new THREE.TorusGeometry(0.16, 0.05, 10, 24), goldMat); bow.position.y = 1.02; key.add(bow);
  const shaft = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.78, 10), goldMat); shaft.position.y = 0.48; key.add(shaft);
  for (const [y, w] of [[0.16, 0.18], [0.3, 0.13]]) { const t = mesh(new THREE.BoxGeometry(w, 0.07, 0.06), goldMat); t.position.set(w / 2, y, 0); key.add(t); }
  key.position.set(0.12, 0, 0.16); key.rotation.z = -0.18; g.add(key);
  return g;
}
function jadda() { // mabkhara (incense burner) with a curl of smoke
  const g = new THREE.Group();
  const base = mesh(new THREE.BoxGeometry(0.46, 0.12, 0.46)); base.position.y = 0.06; g.add(base);
  g.add(mesh(lathe([[0, 0.12], [0.16, 0.12], [0.1, 0.3], [0.09, 0.5], [0.14, 0.56], [0.2, 0.62]])));
  const bowl = mesh(lathe([[0, 0.6], [0.3, 0.62], [0.36, 0.78], [0.32, 0.84], [0.26, 0.8], [0, 0.8]])); g.add(bowl);
  const coal = mesh(new THREE.SphereGeometry(0.12, 14, 10), new THREE.MeshStandardMaterial({ color: "#3a2a20", emissive: "#ff6a2a", emissiveIntensity: 0.6, roughness: 0.8 })); coal.position.y = 0.84; coal.scale.y = 0.6; g.add(coal);
  const smoke = new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, roughness: 1 });
  [[0, 1.02, 0.1], [0.08, 1.2, 0.08], [-0.02, 1.38, 0.065], [0.06, 1.52, 0.05]].forEach(([x, y, r]) => { const p = mesh(new THREE.SphereGeometry(r, 12, 8), smoke); p.position.set(x, y, 0); p.castShadow = false; g.add(p); });
  return g;
}
function sadu() { // a small Al Sadu loom with a patterned weave
  const g = new THREE.Group();
  for (const x of [-0.36, 0.36]) { const p = mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.1, 8)); p.position.set(x, 0.55, 0); g.add(p); }
  const bar = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.86, 8)); bar.rotation.z = Math.PI / 2; bar.position.y = 1.08; g.add(bar);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.86), new THREE.MeshStandardMaterial({ map: saduTex(), roughness: 0.9, side: THREE.DoubleSide }));
  cloth.position.set(0, 0.62, 0); cloth.castShadow = true; g.add(cloth);
  return g;
}
let _sadu;
function saduTex() {
  if (_sadu) return _sadu;
  const c = document.createElement("canvas"); c.width = 64; c.height = 96; const x = c.getContext("2d");
  const rows = ["#b3202a", "#1b1b1b", "#f3ead8", "#b3202a", "#1b1b1b", "#f3ead8"];
  rows.forEach((col, i) => { x.fillStyle = col; x.fillRect(0, i * 16, 64, 16); });
  x.fillStyle = "#f3ead8"; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(8 + k * 16, 24); x.lineTo(16 + k * 16, 16); x.lineTo(24 + k * 16, 24); x.lineTo(16 + k * 16, 32); x.fill(); }
  x.fillStyle = "#b3202a"; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(8 + k * 16, 72); x.lineTo(16 + k * 16, 64); x.lineTo(24 + k * 16, 72); x.lineTo(16 + k * 16, 80); x.fill(); }
  _sadu = new THREE.CanvasTexture(c); _sadu.colorSpace = THREE.SRGBColorSpace; return _sadu;
}
function muhandisa() { // safety helmet on top of a mini skyscraper
  const g = new THREE.Group();
  g.add(mesh(lathe([[0, 0], [0.24, 0], [0.22, 0.5], [0.16, 0.8], [0.1, 0.95], [0, 0.98]], 6)));
  const roll = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 12), new THREE.MeshStandardMaterial({ color: "#e9f0ff", roughness: 0.6 })); roll.rotation.z = Math.PI / 2; roll.position.set(0, 0.1, 0.3); g.add(roll);
  const helm = new THREE.MeshStandardMaterial({ color: "#ffcc1a", metalness: 0.2, roughness: 0.35, envMap: silver.envMap });
  const dome = mesh(new THREE.SphereGeometry(0.28, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), helm); dome.position.y = 1.0; g.add(dome);
  const brim = mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.035, 24), helm); brim.position.y = 1.0; brim.scale.z = 0.85; g.add(brim);
  const ridge = mesh(new THREE.BoxGeometry(0.06, 0.08, 0.5), helm); ridge.position.y = 1.25; g.add(ridge);
  return g;
}
const BUILD = { falcon, dhow, pearl, dallah, camel, qarqoor, tajra, jadda, sadu, muhandisa };

// a player's character: their round portrait badge standing on a short silver post (turned to face the camera every frame)
const texCache = {};
function character(kind, color) {
  const g = new THREE.Group();
  const post = mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.42, 12)); post.position.y = 0.21; g.add(post);
  const tex = texCache[kind] || (texCache[kind] = new THREE.TextureLoader().load(`game/assets/chars/${kind}.jpg`));
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const face = new THREE.Group(); face.position.y = 0.42 + 0.78; g.add(face); g.userData.face = face;
  const R = 0.7;
  const pic = new THREE.Mesh(new THREE.CircleGeometry(R, 40), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); face.add(pic);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.03, 0.07, 10, 48), new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.35, emissive: color, emissiveIntensity: 0.25 })); face.add(rim);
  const rim2 = new THREE.Mesh(new THREE.TorusGeometry(R + 0.12, 0.025, 8, 48), goldMat.clone()); face.add(rim2);
  // drawn above the area-name labels (renderOrder 10) so the piece is never hidden
  rim2.renderOrder = 20; rim.renderOrder = 21; pic.renderOrder = 22;
  for (const m of [pic, rim, rim2]) { m.material.depthTest = false; m.material.transparent = true; }
  return g;
}

// A complete piece: coloured base + silver figure; ~1.6 units tall.
export function makeToken(kind, color) {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.35, emissive: color, emissiveIntensity: 0.15 });
  const base = mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.14, 32), baseMat); base.position.y = 0.07; g.add(base);
  const rim = mesh(new THREE.TorusGeometry(0.5, 0.035, 8, 32), silver); rim.rotation.x = Math.PI / 2; rim.position.y = 0.14; g.add(rim);
  const isChar = kind in BUILD;
  const fig = isChar ? character(kind, color) : falcon(); fig.position.y = 0.14; g.add(fig);
  if (isChar) { g.userData.face = fig.userData.face; g.userData.pinY = 3; }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.9, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring); g.userData.ring = ring;
  const pin = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 4), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.4 }));
  pin.rotation.x = Math.PI; pin.position.y = 2.5; g.add(pin); g.userData.pin = pin;
  g.userData.fig = fig;
  return g;
}
