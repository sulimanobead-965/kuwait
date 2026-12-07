// قطع اللعب الكويتية: صقر، بوم (نوخذة)، محارة ولؤلؤة (غوّاص)، دلّة (قهوجي)، جمل (راعي بل)، قرقور وسمكة (حدّاق)
// مجسّمات معدنية فضية على قاعدة بلون اللاعب — كلها مبنية بالكود.
import * as THREE from "./vendor/three.module.min.js?v=78";

let silver, pearlMat, sailMat, goldMat, nacreMat, ENV;
export function initTokenMaterials(envMap) {
  ENV = envMap;
  silver = new THREE.MeshPhysicalMaterial({ color: "#eef1f6", metalness: 0.92, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.15, envMap, envMapIntensity: 2.4 });
  pearlMat = new THREE.MeshPhysicalMaterial({ color: "#fffaf3", metalness: 0, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 1, iridescenceIOR: 1.5, iridescenceThicknessRange: [200, 600], sheen: 0.6, sheenColor: new THREE.Color("#ffd9ef"), envMap, envMapIntensity: 1.6 });
  nacreMat = new THREE.MeshPhysicalMaterial({ color: "#f2ecf4", metalness: 0.2, roughness: 0.15, iridescence: 1, iridescenceThicknessRange: [150, 500], envMap, envMapIntensity: 1.8, side: THREE.DoubleSide });
  goldMat = new THREE.MeshPhysicalMaterial({ color: "#ffcf5c", metalness: 0.95, roughness: 0.22, clearcoat: 0.5, envMap, envMapIntensity: 2.2 });
  sailMat = new THREE.MeshPhysicalMaterial({ color: "#f1f2f4", metalness: 0.55, roughness: 0.32, envMap, envMapIntensity: 1.8, side: THREE.DoubleSide });
}
const mesh = (geo, mat = silver) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m; };
const ell = (rx, ry, rz, seg = 28) => { const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)); g.scale(rx, ry, rz); return g; };
const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const tube = (pts, r, seg = 24, mat = silver) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 10), mat);
const put = (m, x, y, z = 0) => { m.position.set(x, y, z); return m; };
const extrude = (shape, depth, bevel = 0.012) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 16 }); g.translate(0, 0, -depth / 2); return g; };
// a cylinder between two points
function rod(a, b, r1, r2 = r1, mat = silver) {
  const d = new THREE.Vector3().subVectors(b, a), m = mesh(new THREE.CylinderGeometry(r2, r1, d.length(), 14), mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m;
}

function falcon() {   // a hooded falcon on its cushioned perch (wakr)
  const g = new THREE.Group();
  g.add(mesh(lathe([[0, 0], [0.22, 0], [0.23, 0.025], [0.18, 0.05], [0.09, 0.08], [0.055, 0.13], [0.045, 0.38], [0.06, 0.41], [0.1, 0.43], [0, 0.43]])));
  g.add(put(mesh(lathe([[0, 0], [0.15, 0], [0.165, 0.03], [0.15, 0.065], [0, 0.075]])), 0, 0.43));      // padded cushion
  for (const k of [-1, 0, 1]) g.add(put(mesh(new THREE.SphereGeometry(0.012, 8, 6), goldMat), 0.14 * Math.cos(k * 0.5), 0.47, 0.14 * Math.sin(k * 0.5)));
  const bird = new THREE.Group(); bird.position.set(0, 0.5, 0); g.add(bird);
  const body = mesh(lathe([[0, 0], [0.07, 0.02], [0.14, 0.09], [0.175, 0.2], [0.17, 0.32], [0.13, 0.43], [0.07, 0.5], [0, 0.52]])); body.scale.set(1, 1, 0.82); body.rotation.z = -0.22; body.position.set(-0.02, 0.04, 0); bird.add(body);
  const head = put(mesh(new THREE.SphereGeometry(0.1, 28, 20)), 0.09, 0.56); bird.add(head);
  const hood = mesh(new THREE.SphereGeometry(0.106, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), goldMat); hood.position.set(0.085, 0.565, 0); hood.rotation.z = -0.35; bird.add(hood);
  bird.add(put(mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.05, 10), goldMat), 0.06, 0.67));
  bird.add(put(mesh(new THREE.SphereGeometry(0.028, 12, 10), goldMat), 0.055, 0.7));
  const beak = tube([V(0.17, 0.56), V(0.215, 0.55), V(0.225, 0.52), V(0.21, 0.5)], 0.016, 12); bird.add(beak);
  bird.add(put(mesh(new THREE.SphereGeometry(0.024, 10, 8)), 0.175, 0.555));
  // wings: feathered silhouettes folded along the body
  const w = new THREE.Shape(); w.moveTo(0, 0); w.bezierCurveTo(0.06, 0.1, 0.2, 0.12, 0.34, 0.06);
  [[0.4, 0.0], [0.36, -0.02], [0.42, -0.05], [0.37, -0.06], [0.42, -0.09]].forEach(([x, y]) => w.lineTo(x, y));
  w.bezierCurveTo(0.25, -0.1, 0.1, -0.08, 0, 0);
  for (const s of [-1, 1]) { const m = mesh(extrude(w, 0.02, 0.01)); m.rotation.set(0, s > 0 ? 0 : Math.PI, -Math.PI / 2 - 0.25); m.position.set(0.04, 0.46, s * 0.14); m.rotation.y += s * -0.12; bird.add(m); }
  // tail fan
  for (let k = -2; k <= 2; k++) { const t = mesh(ell(0.03, 0.13, 0.012, 12)); t.position.set(-0.11, -0.04, k * 0.022); t.rotation.set(k * 0.12, 0, 0.35); bird.add(t); }
  for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) bird.add(rod(V(0.06, 0.0, s * 0.05), V(0.1 + k * 0.012, -0.04, s * 0.05 + k * 0.02), 0.01, 0.006));
  return g;
}

function hullGeo() {   // a boom's hull lofted from round sections: low transom stern, sharp raked bow
  const N = 30, M = 16, pos = [], idx = [], sec = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = -0.66 + u * 1.42;
    const beam = 0.21 * Math.pow(Math.sin(Math.PI * (0.2 + u * 0.8)), 0.65) + 0.001;
    const sheer = 0.34 + 0.16 * Math.pow(1 - u, 3) + 0.2 * Math.pow(u, 5), keel = 0.03 + 0.24 * Math.pow(u, 4);
    const row = [];
    for (let j = 0; j <= M; j++) { const a = Math.PI * j / M; row.push(pos.length / 3); pos.push(x, keel + (sheer - keel) * (1 - Math.sin(a)), -Math.cos(a) * beam); }
    sec.push({ x, beam, sheer, row });
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = sec[i].row[j], b = sec[i + 1].row[j], c = sec[i + 1].row[j + 1], d = sec[i].row[j + 1]; idx.push(a, b, d, b, c, d); }
  // deck and transom
  const deck = []; for (const s of sec) { deck.push(pos.length / 3); pos.push(s.x, s.sheer - 0.025, -s.beam * 0.96); deck.push(pos.length / 3); pos.push(s.x, s.sheer - 0.025, s.beam * 0.96); }
  for (let i = 0; i < N; i++) { const a = deck[i * 2], b = deck[i * 2 + 1], c = deck[i * 2 + 3], d = deck[i * 2 + 2]; idx.push(a, d, b, b, d, c); }
  const r0 = sec[0].row; for (let j = 1; j < M; j++) idx.push(r0[0], r0[j + 1], r0[j]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return { geo, sec };
}
function dhow() {
  const g = new THREE.Group(), { geo, sec } = hullGeo();
  const hull = mesh(geo, new THREE.MeshPhysicalMaterial({ color: "#eef1f6", metalness: 0.92, roughness: 0.22, clearcoat: 0.6, envMap: ENV, envMapIntensity: 2.4, side: THREE.DoubleSide })); g.add(hull);
  for (const s of [-1, 1]) { g.add(tube(sec.map((q) => V(q.x, q.sheer, s * q.beam)), 0.014, 40)); g.add(tube(sec.map((q) => V(q.x, q.sheer - 0.09 - 0.02 * Math.sin(Math.PI * (q.x + 0.66) / 1.42), s * q.beam * 0.97)), 0.008, 40, goldMat)); }
  const castle = mesh(new THREE.BoxGeometry(0.24, 0.1, 0.26)); castle.position.set(-0.52, 0.53, 0); g.add(castle);
  for (const z of [-0.12, 0.12]) for (let k = 0; k < 4; k++) g.add(rod(V(-0.62 + k * 0.07, 0.58, z), V(-0.62 + k * 0.07, 0.66, z), 0.008));
  for (const z of [-0.12, 0.12]) g.add(rod(V(-0.64, 0.66, z), V(-0.41, 0.66, z), 0.01));
  const mt = V(0.1, 1.62, 0); g.add(rod(V(0.02, 0.3, 0), mt, 0.035, 0.02));
  g.add(put(mesh(new THREE.SphereGeometry(0.03, 12, 8), goldMat), mt.x, mt.y + 0.02));
  // lateen yard and billowing sail
  const A = V(0.66, 0.6, 0.05), B = V(-0.52, 1.7, 0.05), C = V(-0.36, 0.56, 0.05);
  g.add(rod(V(0.74, 0.53, 0.05), V(-0.6, 1.77, 0.05), 0.016, 0.01));
  const n = 12, sp = [], si = [], vid = (i, j) => i * (n + 1) - (i * (i - 1)) / 2 + j;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const s = i / n, t = j / n, p = A.clone().addScaledVector(V().subVectors(B, A), s).addScaledVector(V().subVectors(C, A), t); p.z += 0.16 * 27 * s * t * (1 - s - t) / 4 + 0.02; sp.push(p.x, p.y, p.z); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) { si.push(vid(i, j), vid(i + 1, j), vid(i, j + 1)); if (j < n - i - 1) si.push(vid(i + 1, j), vid(i + 1, j + 1), vid(i, j + 1)); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si); sg.computeVertexNormals();
  g.add(mesh(sg, sailMat));
  g.add(rod(mt, V(0.74, 0.55, 0), 0.005)); g.add(rod(mt, V(-0.6, 0.58, 0), 0.005));
  const flag = mesh(new THREE.PlaneGeometry(0.16, 0.08), new THREE.MeshPhysicalMaterial({ color: "#ffcf5c", metalness: 0.9, roughness: 0.3, envMap: ENV, side: THREE.DoubleSide })); flag.position.set(-0.66, 1.84, 0.05); flag.rotation.z = -0.3; g.add(flag);
  g.scale.setScalar(0.92); return g;
}

function shellGeo(upper) {   // a ribbed, scalloped oyster half-shell
  const geo = new THREE.SphereGeometry(0.42, 64, 14, 0, Math.PI * 2, upper ? 0 : Math.PI / 2, Math.PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), rib = 1 + 0.05 * Math.abs(Math.sin(a * 9)); p.setX(i, x * rib); p.setZ(i, z * rib); }
  geo.scale(1, 0.34, 0.92); geo.computeVertexNormals(); return geo;
}
function pearl() {
  const g = new THREE.Group();
  g.add(mesh(lathe([[0, 0], [0.2, 0], [0.21, 0.03], [0.12, 0.06], [0.09, 0.12], [0.16, 0.16], [0, 0.16]])));
  const bot = new THREE.Group(); bot.position.y = 0.3; g.add(bot);
  bot.add(mesh(shellGeo(false))); const inner = mesh(new THREE.SphereGeometry(0.38, 48, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), nacreMat); inner.scale.set(1, 0.28, 0.9); inner.position.y = 0.012; bot.add(inner);
  const top = new THREE.Group(); top.position.set(0, 0.31, -0.36); top.rotation.x = -1.05; g.add(top);
  const ts = mesh(shellGeo(true)); ts.position.z = 0.36; top.add(ts);
  const ti = mesh(new THREE.SphereGeometry(0.38, 48, 10, 0, Math.PI * 2, 0, Math.PI / 2), nacreMat); ti.scale.set(1, 0.28, 0.9); ti.position.set(0, -0.012, 0.36); top.add(ti);
  g.add(put(mesh(new THREE.SphereGeometry(0.16, 40, 28), pearlMat), 0, 0.43, 0.04));
  return g;
}

function dallah() {
  const g = new THREE.Group();
  g.add(mesh(lathe([[0, 0], [0.3, 0], [0.33, 0.02], [0.33, 0.05], [0.29, 0.08], [0.31, 0.2], [0.33, 0.32], [0.3, 0.44], [0.2, 0.55], [0.13, 0.63], [0.11, 0.72], [0.13, 0.8], [0.19, 0.86], [0.2, 0.9], [0.17, 0.92]], 56)));
  for (const [y, r] of [[0.08, 0.3], [0.33, 0.335], [0.73, 0.115]]) { const t = mesh(new THREE.TorusGeometry(r, 0.014, 8, 56), goldMat); t.rotation.x = Math.PI / 2; t.position.y = y; g.add(t); }
  g.add(mesh(lathe([[0, 0.92], [0.18, 0.92], [0.17, 0.96], [0.13, 1.04], [0.07, 1.1], [0.05, 1.14], [0, 1.15]], 48)));
  g.add(put(mesh(new THREE.SphereGeometry(0.055, 20, 14), goldMat), 0, 1.2));
  g.add(put(mesh(lathe([[0, 0], [0.035, 0.02], [0.02, 0.08], [0.008, 0.16], [0, 0.18]], 20), goldMat), 0, 1.24));
  // the long beak spout
  const sp = new THREE.CatmullRomCurve3([V(0.26, 0.4), V(0.42, 0.58), V(0.47, 0.82), V(0.56, 0.98), V(0.7, 1.06)]);
  const spg = new THREE.TubeGeometry(sp, 32, 1, 12), pp = spg.attributes.position;
  // taper the spout from 0.07 at the body to 0.03 at the lip
  const tmp = new THREE.TubeGeometry(sp, 32, 0.001, 12), cp = tmp.attributes.position;
  for (let i = 0; i < pp.count; i++) { const t = Math.floor(i / 13) / 32, r = 0.07 - 0.04 * t; pp.setXYZ(i, cp.getX(i) + (pp.getX(i) - cp.getX(i)) * r, cp.getY(i) + (pp.getY(i) - cp.getY(i)) * r, cp.getZ(i) + (pp.getZ(i) - cp.getZ(i)) * r); }
  spg.computeVertexNormals(); g.add(mesh(spg));
  g.add(tube([V(-0.24, 0.42), V(-0.38, 0.56), V(-0.36, 0.8), V(-0.2, 0.88), V(-0.15, 0.86)], 0.026, 32));
  g.add(put(mesh(new THREE.SphereGeometry(0.035, 12, 10), goldMat), -0.24, 0.42));
  return g;
}

function camel() {
  const g = new THREE.Group(), c = new THREE.Group(); c.position.x = -0.16; c.scale.setScalar(0.9); g.add(c);
  c.add(put(mesh(ell(0.37, 0.18, 0.17)), 0, 0.72)); c.add(put(mesh(ell(0.17, 0.2, 0.155)), 0.25, 0.72)); c.add(put(mesh(ell(0.16, 0.17, 0.16)), -0.24, 0.73));
  c.add(put(mesh(ell(0.19, 0.19, 0.13)), -0.02, 0.88));
  // saddle blanket over the hump
  const bl = mesh(new THREE.SphereGeometry(0.2, 32, 12, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.25), goldMat); bl.scale.set(1.1, 1.05, 0.9); bl.position.set(-0.02, 0.86, 0); c.add(bl);
  // curved neck as a chain of tapering spheres
  const nk = new THREE.CatmullRomCurve3([V(0.34, 0.76), V(0.5, 0.86), V(0.56, 1.02), V(0.62, 1.12)]);
  { const ng = new THREE.TubeGeometry(nk, 24, 1, 16), tp = new THREE.TubeGeometry(nk, 24, 0.001, 16), P = ng.attributes.position, C = tp.attributes.position;
    for (let i = 0; i < P.count; i++) { const r = 0.095 - 0.04 * Math.floor(i / 17) / 24; for (const ax of ["X", "Y", "Z"]) P["set" + ax](i, C["get" + ax](i) + (P["get" + ax](i) - C["get" + ax](i)) * r); }
    ng.computeVertexNormals(); c.add(mesh(ng)); c.add(put(mesh(new THREE.SphereGeometry(0.095, 18, 14)), 0.34, 0.76)); }
  const head = put(mesh(ell(0.12, 0.068, 0.068)), 0.7, 1.14); head.rotation.z = -0.15; c.add(head);
  c.add(put(mesh(ell(0.07, 0.05, 0.058)), 0.8, 1.115));
  for (const s of [-1, 1]) { const e = mesh(new THREE.ConeGeometry(0.02, 0.06, 8)); e.position.set(0.64, 1.2, s * 0.05); e.rotation.x = s * 0.5; c.add(e); c.add(put(mesh(new THREE.SphereGeometry(0.014, 8, 6), goldMat), 0.72, 1.16, s * 0.062)); }
  for (const [x, z, th] of [[0.25, 0.08, 0.06], [0.25, -0.08, 0.06], [-0.25, 0.08, 0.075], [-0.25, -0.08, 0.075]]) {
    c.add(put(mesh(ell(th + 0.02, 0.12, th)), x, 0.6, z));
    c.add(rod(V(x, 0.58, z), V(x + 0.01, 0.33, z), th * 0.6, 0.034)); c.add(put(mesh(new THREE.SphereGeometry(0.042, 12, 10)), x + 0.01, 0.33, z));
    c.add(rod(V(x + 0.01, 0.33, z), V(x, 0.05, z), 0.03, 0.026)); c.add(put(mesh(ell(0.055, 0.028, 0.045, 14)), x + 0.015, 0.03, z));
  }
  c.add(tube([V(-0.4, 0.78), V(-0.46, 0.66), V(-0.44, 0.52)], 0.014, 12));
  return g;
}

function qarqoor() {   // dome-shaped wire fish trap with a fish on top
  const g = new THREE.Group(), prof = new THREE.SplineCurve([new THREE.Vector2(0.42, 0.02), new THREE.Vector2(0.47, 0.24), new THREE.Vector2(0.43, 0.48), new THREE.Vector2(0.31, 0.7), new THREE.Vector2(0.13, 0.84), new THREE.Vector2(0.0, 0.87)]);
  for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, pts = prof.getPoints(16).map((p) => V(p.x * Math.cos(a), p.y, p.x * Math.sin(a))); g.add(tube(pts, 0.008, 24)); }
  for (const t of [0, 0.22, 0.42, 0.6, 0.76]) { const p = prof.getPoint(t), h = mesh(new THREE.TorusGeometry(p.x, t === 0 ? 0.03 : 0.01, 8, 56)); h.rotation.x = Math.PI / 2; h.position.y = p.y; g.add(h); }
  // funnel mouth on the side
  const mouth = mesh(new THREE.TorusGeometry(0.11, 0.016, 8, 28)); mouth.position.set(0, 0.3, 0.45); g.add(mouth);
  const fish = new THREE.Group(); fish.position.set(0, 0.98, 0); fish.rotation.z = 0.12; g.add(fish);
  const fb = mesh(lathe([[0, -0.3], [0.05, -0.24], [0.1, -0.1], [0.11, 0.03], [0.08, 0.16], [0.04, 0.24], [0, 0.27]], 32)); fb.rotation.z = Math.PI / 2; fb.scale.set(1, 1, 0.42); fish.add(fb);
  const tail = new THREE.Shape(); tail.moveTo(0, 0); tail.quadraticCurveTo(-0.1, 0.14, -0.16, 0.16); tail.quadraticCurveTo(-0.1, 0, -0.16, -0.16); tail.quadraticCurveTo(-0.1, -0.14, 0, 0);
  fish.add(put(mesh(extrude(tail, 0.012, 0.006)), -0.27, 0));
  const fin = new THREE.Shape(); fin.moveTo(-0.1, 0); fin.quadraticCurveTo(-0.02, 0.12, 0.08, 0.02); fin.lineTo(0.08, 0); fin.closePath();
  fish.add(put(mesh(extrude(fin, 0.01, 0.005)), 0, 0.09));
  for (const s of [-1, 1]) fish.add(put(mesh(new THREE.SphereGeometry(0.018, 10, 8), goldMat), 0.17, 0.025, s * 0.04));
  return g;
}

function tajra() { // gold key beside a rising bar chart with a trend arrow
  const g = new THREE.Group(), rr = (w, h) => { const s = new THREE.Shape(), r = 0.03; s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h - r); s.quadraticCurveTo(-w / 2, h, -w / 2 + r, h); s.lineTo(w / 2 - r, h); s.quadraticCurveTo(w / 2, h, w / 2, h - r); s.lineTo(w / 2, 0); s.closePath(); return s; };
  const tops = [];
  [0.3, 0.52, 0.8].forEach((h, k) => { const b = mesh(extrude(rr(0.16, h), 0.16)); b.position.set(-0.3 + k * 0.22, 0, -0.1); g.add(b); tops.push(V(-0.3 + k * 0.22, h + 0.14, 0)); });
  g.add(tube([V(-0.42, 0.34), ...tops, V(0.04, 1.06)], 0.022, 32, goldMat));
  const ah = mesh(new THREE.ConeGeometry(0.06, 0.14, 16), goldMat); ah.position.set(0.08, 1.12, 0); ah.rotation.z = -0.75; g.add(ah);
  const key = new THREE.Group(); key.position.set(0.24, 0, 0.14); key.rotation.z = -0.12; g.add(key);
  key.add(put(mesh(new THREE.TorusGeometry(0.11, 0.035, 14, 36), goldMat), 0, 0.92));
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; key.add(put(mesh(new THREE.TorusGeometry(0.05, 0.02, 10, 20), goldMat), Math.cos(a) * 0.13, 0.92 + Math.sin(a) * 0.13)); }
  key.add(put(mesh(new THREE.SphereGeometry(0.035, 14, 10), goldMat), 0, 0.92));
  key.add(put(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.74, 16), goldMat), 0, 0.46));
  { const t = put(mesh(new THREE.TorusGeometry(0.045, 0.015, 8, 20), goldMat), 0, 0.78); t.rotation.x = Math.PI / 2; key.add(t); }
  for (const [y, w] of [[0.12, 0.16], [0.24, 0.12]]) key.add(put(mesh(new THREE.BoxGeometry(w, 0.06, 0.05), goldMat), w / 2, y));
  return g;
}

function jadda() { // square Kuwaiti mabkhara with gold studs and a curl of smoke
  const g = new THREE.Group(), sq = (rb, rt, h, y) => { const m = mesh(new THREE.CylinderGeometry(rt, rb, h, 4, 1)); m.rotation.y = Math.PI / 4; m.position.y = y; return m; };
  g.add(sq(0.33, 0.31, 0.06, 0.03)); g.add(sq(0.27, 0.25, 0.07, 0.095)); g.add(sq(0.12, 0.09, 0.26, 0.26)); g.add(sq(0.14, 0.14, 0.04, 0.41));
  g.add(sq(0.16, 0.35, 0.22, 0.54)); g.add(sq(0.36, 0.36, 0.035, 0.665));
  for (let f = 0; f < 4; f++) { const a = f * Math.PI / 2, cx = Math.sin(a), cz = Math.cos(a);
    for (const o of [-0.1, 0, 0.1]) g.add(put(mesh(new THREE.SphereGeometry(0.02, 10, 8), goldMat), cx * 0.19 + cz * o, 0.1, cz * 0.19 - cx * o));
    const gem = mesh(new THREE.OctahedronGeometry(0.035), goldMat); gem.position.set(cx * 0.19, 0.54, cz * 0.19); g.add(gem); }
  const coal = mesh(new THREE.SphereGeometry(0.11, 18, 12), new THREE.MeshStandardMaterial({ color: "#3a2a20", emissive: "#ff6a2a", emissiveIntensity: 0.7, roughness: 0.8 })); coal.position.y = 0.69; coal.scale.y = 0.55; g.add(coal);
  const smoke = new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.5, roughness: 1, depthWrite: false });
  for (let k = 0; k < 9; k++) { const t = k / 8, p = put(new THREE.Mesh(new THREE.SphereGeometry(0.075 - 0.04 * t, 14, 10), smoke), Math.sin(t * 5) * 0.07, 0.78 + t * 0.62, Math.cos(t * 5) * 0.04); g.add(p); }
  return g;
}

function sadu() { // a small Al Sadu loom with a patterned weave and a ball of yarn
  const g = new THREE.Group(), post = [[0, 0], [0.05, 0], [0.04, 0.04], [0.035, 1.02], [0.05, 1.06], [0.04, 1.1], [0, 1.14]];
  for (const x of [-0.36, 0.36]) g.add(put(mesh(lathe(post, 20)), x, 0));
  for (const y of [0.14, 1.04]) { const b = mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.8, 16)); b.rotation.z = Math.PI / 2; b.position.y = y; g.add(b); }
  const geo = new THREE.PlaneGeometry(0.66, 0.86, 1, 16), p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.025 * Math.sin(p.getY(i) * 7));
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: saduTex(), roughness: 0.85, side: THREE.DoubleSide })); cloth.position.set(0, 0.59, 0); cloth.castShadow = true; g.add(cloth);
  const ball = put(mesh(new THREE.SphereGeometry(0.1, 24, 18), new THREE.MeshStandardMaterial({ color: "#b3202a", roughness: 0.85 })), 0.24, 0.1, 0.22); g.add(ball);
  for (let k = 0; k < 4; k++) { const w = mesh(new THREE.TorusGeometry(0.1, 0.006, 6, 32), new THREE.MeshStandardMaterial({ color: "#8a1520", roughness: 0.9 })); w.position.copy(ball.position); w.rotation.set(k * 0.8, k * 0.5, 0); g.add(w); }
  return g;
}
let _sadu;
function saduTex() {
  if (_sadu) return _sadu;
  const c = document.createElement("canvas"); c.width = 128; c.height = 192; const x = c.getContext("2d");
  const R = "#b3202a", K = "#1b1b1b", W = "#f3ead8", O = "#d98a2b";
  [[R, 0, 22], [K, 22, 8], [W, 30, 34], [K, 64, 8], [R, 72, 48], [K, 120, 8], [W, 128, 34], [K, 162, 8], [R, 170, 22]].forEach(([col, y, h]) => { x.fillStyle = col; x.fillRect(0, y, 128, h); });
  const dia = (cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(cx - r, cy); x.lineTo(cx, cy - r); x.lineTo(cx + r, cy); x.lineTo(cx, cy + r); x.fill(); };
  for (let k = 0; k < 8; k++) { dia(8 + k * 16, 47, 10, R); dia(8 + k * 16, 47, 4, K); dia(8 + k * 16, 145, 10, R); dia(8 + k * 16, 145, 4, K); }
  for (let k = 0; k < 4; k++) { dia(16 + k * 32, 96, 18, W); dia(16 + k * 32, 96, 10, O); dia(16 + k * 32, 96, 4, K); }
  for (let k = 0; k < 16; k++) { x.fillStyle = W; x.fillRect(k * 8, 10, 4, 4); x.fillRect(k * 8 + 4, 178, 4, 4); }
  _sadu = new THREE.CanvasTexture(c); _sadu.colorSpace = THREE.SRGBColorSpace; _sadu.anisotropy = 4; return _sadu;
}
function muhandisa() { // safety helmet on stacked blueprint rolls, with a set square
  const g = new THREE.Group(), paper = new THREE.MeshStandardMaterial({ color: "#3d7ad6", roughness: 0.55 }), end = new THREE.MeshStandardMaterial({ color: "#e9f0ff", roughness: 0.6 });
  for (const [x, y, z] of [[0, 0.075, 0.1], [0, 0.075, -0.06], [0, 0.205, 0.02]]) {
    const r = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.7, 24), paper); r.rotation.z = Math.PI / 2; r.position.set(x, y, z); g.add(r);
    for (const s of [-1, 1]) { const e = mesh(new THREE.CircleGeometry(0.07, 24), end); e.position.set(s * 0.351, y, z); e.rotation.y = s * Math.PI / 2; g.add(e); }
  }
  const tri = new THREE.Shape(); tri.moveTo(0, 0); tri.lineTo(0.5, 0); tri.lineTo(0, 0.7); tri.closePath();
  const hole = new THREE.Path(); hole.moveTo(0.08, 0.08); hole.lineTo(0.28, 0.08); hole.lineTo(0.08, 0.36); hole.closePath(); tri.holes.push(hole);
  const sq = mesh(extrude(tri, 0.02, 0.006), goldMat); sq.position.set(-0.2, 0.0, -0.22); g.add(sq);
  const hat = new THREE.Group(); hat.position.set(0.02, 0.27, 0.02); hat.rotation.set(0, 0.5, 0); g.add(hat);
  const helm = new THREE.MeshPhysicalMaterial({ color: "#ffc61a", metalness: 0.1, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMap: ENV, envMapIntensity: 1.2 });
  hat.add(put(mesh(new THREE.SphereGeometry(0.26, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), helm), 0, 0.05));
  const brim = mesh(lathe([[0.25, 0], [0.33, -0.005], [0.35, 0.01], [0.26, 0.03]], 48), helm); brim.position.y = 0.05; brim.scale.z = 0.9; hat.add(brim);
  const peak = mesh(ell(0.16, 0.02, 0.12), helm); peak.position.set(0, 0.055, 0.3); hat.add(peak);
  hat.add(put(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.44), helm), 0, 0.3));
  for (const s of [-1, 1]) { const r = mesh(new THREE.BoxGeometry(0.03, 0.035, 0.4), helm); r.position.set(s * 0.09, 0.27, 0); r.rotation.z = -s * 0.35; hat.add(r); }
  return g;
}
const BUILD = { falcon, dhow, pearl, dallah, camel, qarqoor, tajra, jadda, sadu, muhandisa };

// A complete piece: coloured base + silver figure; ~1.6 units tall.
export function makeToken(kind, color) {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.35, emissive: color, emissiveIntensity: 0.15 });
  g.add(mesh(lathe([[0, 0], [0.53, 0], [0.56, 0.02], [0.565, 0.06], [0.55, 0.11], [0.52, 0.14], [0, 0.14]], 56), baseMat));
  const rim = mesh(new THREE.TorusGeometry(0.5, 0.03, 12, 56), silver); rim.rotation.x = Math.PI / 2; rim.position.y = 0.14; g.add(rim);
  const fig = (BUILD[kind] || falcon)(); fig.position.y = 0.14; g.add(fig);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.9, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring); g.userData.ring = ring;
  const pin = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 4), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.4 }));
  pin.rotation.x = Math.PI; pin.position.y = 2.5; g.add(pin); g.userData.pin = pin;
  g.userData.fig = fig;
  return g;
}
