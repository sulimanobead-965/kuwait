import * as THREE from "./vendor/three.module.min.js?v=89";
import { OrbitControls } from "./vendor/OrbitControls.js?v=89";
import { Game, GOV, LEVELS, CFG, TOKENS, RULES, DEALS } from "./logic.js?v=89";
import { sfx, setMusic, setSfx, audio, unlockAudio } from "./sound.js?v=89";
import { makeToken, initTokenMaterials } from "./tokens.js?v=89";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js?v=89";
import { icon } from "./icons.js?v=89";
import { hostRoom, joinRoom } from "./net.js?v=89";
// theme class is set in index.html before this module runs (glass by default)
document.querySelectorAll("[data-ic]").forEach((el) => { el.outerHTML = icon(el.dataset.ic, +(el.dataset.s || 32)); });
import { dioramaKuwaitTowers } from "./diorama.js?v=89";
import { landmarkIcon } from "./landmarks.js?v=89";
import { startTour, tourSeen } from "./tutorial.js?v=89";
import { CATALOG, thumbURL, validModel, randomModel, loadCatalog, catalogBuilding } from "./catalog.js?v=89";
import { TOP, initMaterials, Mask, groundTexture, realSandTexture, skyTexture, buildScenery, kuwaitTowers, playerBuilding, flag, makeBoats, applyWater, makeMarinas, loadModels, setPlotScenery, ribbonGeometry, lotSpot, edgeDist, BILL } from "./scenery.js?v=89";

const $ = (s) => document.querySelector(s);
const PLAYER_COLORS = ["#e63946", "#1d8cf8", "#f4a100", "#2ec4b6", "#9b5de5", "#ff6fb5"];
const S = 0.1;                    // map pixels -> world units
let W = 2464, H = 2360;
const toWorld = (x, y) => [x * S - (W * S) / 2, y * S - (H * S) / 2];

// ---------------------------------------------------------------- scene
const canvas = $("#scene");
const MOBILE = Math.min(innerWidth, innerHeight) < 700 || /iPhone|iPad|Android/i.test(navigator.userAgent);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !MOBILE, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 2));
const pmrem = new THREE.PMREMGenerator(renderer);
initTokenMaterials(pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); window.diraFail && diraFail("نفدت ذاكرة الرسومات في الجهاز. أعد تحميل الصفحة."); });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = skyTexture();
scene.fog = new THREE.Fog("#dbe9ea", 200, 560);
const camera = new THREE.PerspectiveCamera(34, 1, 2, 1400);   // near 2: enough depth precision for the thin road / beach layers on phones
camera.position.set(60, 95, 105);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(60, 0, 0);
controls.enableDamping = true;
controls.screenSpacePanning = false;
controls.maxPolarAngle = 1.12;
controls.minDistance = 6; controls.maxDistance = 330;
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };

scene.add(new THREE.HemisphereLight("#fff8ec", "#c7b28c", 1.05));
const sun = new THREE.DirectionalLight("#fff0d2", 2.7);
const SUN_OFF = new THREE.Vector3(-55, 110, -35);
sun.castShadow = true;
sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 10, far: 300 });
scene.add(sun, sun.target);

// sea (large) + base image (neighbouring land and coastline)
const sea = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: "#125c8a", roughness: 0.18, metalness: 0.1 }));
sea.rotation.x = -Math.PI / 2; sea.position.y = -0.25; sea.receiveShadow = true;
scene.add(sea);

const plotGroup = new THREE.Group(), bldGroup = new THREE.Group(), tokenGroup = new THREE.Group(), labelGroup = new THREE.Group();
scene.add(plotGroup, bldGroup, tokenGroup, labelGroup);

// ---------------------------------------------------------------- state
let data, game, meshes = {}, outlines = {}, buildings = {}, labels = {}, tokens = [], selected = null, busy = false;
const tmpColor = new THREE.Color();

function govTint(gov) { return new THREE.Color("#ffffff").lerp(new THREE.Color(GOV[gov].color), 0.05); }
let sideMat, boats, waterU, flags = {}, borders = {}, emblems = [];

// realistic sand (wind ripples, gravel, relief) on every plot, lightly tinted by governorate
let realSand = null;
function plotMat(p) {
  return new THREE.MeshStandardMaterial({ color: govTint(p.gov), map: realSand.map, ...(MOBILE ? {} : { normalMap: realSand.normal, normalScale: new THREE.Vector2(0.9, 0.9) }), roughness: 0.97, metalness: 0 });
}
function buildPlots() {
  for (const p of data.plots) {
    const shapes = p.polys.map((poly) => new THREE.Shape(poly.map(([x, y]) => { const [wx, wz] = toWorld(x, y); return new THREE.Vector2(wx, -wz); })));
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: TOP, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = plotMat(p);
    const m = new THREE.Mesh(geo, [mat, sideMat]);
    m.receiveShadow = true; m.userData.id = p.id;
    plotGroup.add(m); meshes[p.id] = m;
    // top outline
    const g = new THREE.Group();
    for (const poly of p.polys) {
      const pts = poly.map(([x, y]) => { const [wx, wz] = toWorld(x, y); return new THREE.Vector3(wx, TOP + 0.04, wz); });
      pts.push(pts[0].clone());
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0 })));
    }
    plotGroup.add(g); outlines[p.id] = g;
    const [ax, az] = toWorld(...p.anchor);
    p.world = new THREE.Vector3(ax, TOP, az);
    p.size = Math.sqrt(p.area) * S;
    { const [lx, ly, d] = lotSpot(p.polys), [wx, wz] = toWorld(lx, ly); p.lot = new THREE.Vector3(wx, TOP, wz); p.fit = Math.max(0, d * S - 0.22); }   // free radius inside the border road
    labels[p.id] = makeLabel(window.diraTr ? window.diraTr(p.name) : p.name);
    labels[p.id].position.set(ax, 2.2, az);
    labelGroup.add(labels[p.id]);
  }
  addLandmarks();
}

// language switch: redraw the map names in the chosen language
addEventListener("diralang", () => {
  if (!data) return;
  for (const p of data.plots) {
    const old = labels[p.id]; if (!old) continue;
    const n = makeLabel(window.diraTr(p.name));
    old.material.map.dispose(); old.material.map = n.material.map; old.material.needsUpdate = true;
    old.userData.aspect = n.userData.aspect; n.material.dispose();
  }
});
function makeLabel(text, fill = "#ffffff") {   // map-style name: white letters with a dark halo, no box
  const c = document.createElement("canvas"); const ctx = c.getContext("2d");
  const font = "800 46px Tajawal, 'Segoe UI', Tahoma, sans-serif";
  ctx.font = font; const w = Math.ceil(ctx.measureText(text).width) + 28;
  c.width = w; c.height = 72; ctx.font = font; ctx.direction = window.diraLang === "en" ? "ltr" : "rtl"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineJoin = "round"; ctx.miterLimit = 2;
  ctx.strokeStyle = "rgba(20,24,28,0.55)"; ctx.lineWidth = 13; ctx.strokeText(text, w / 2, 38);
  ctx.strokeStyle = "rgba(20,24,28,0.9)"; ctx.lineWidth = 7; ctx.strokeText(text, w / 2, 38);
  ctx.fillStyle = fill; ctx.fillText(text, w / 2, 38);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
  s.userData.aspect = w / 72; s.renderOrder = 10;
  return s;
}

// ---------------------------------------------------------------- models
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
function box(w, h, d, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.y = h / 2; m.castShadow = m.receiveShadow = true; return m; }
// a spot inside the area, clear of the border roads, the building lot and the name label
function landmarkSpot(p) {
  const pts = p.polys.flat(), xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), n = 36;
  const [lx, ly] = lotSpot(p.polys), lotR = Math.min(p.fit, 2.4) / S, R = 8;   // icon radius ~0.8 world units at scale 1
  const tx = p.anchor[0], ty = p.anchor[1] + 6;                        // just in front of (below) the name label
  const cand = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * j / n;
    if (!pointIn(p.polys, x, y)) continue;
    const e = edgeDist(p.polys, x, y) - 3.5, room = Math.min(e, Math.hypot(x - lx, y - ly) - lotR);
    if (e > 0) cand.push([x, y, room, Math.hypot(x - tx, y - ty), e]);
  }
  // prefer clear of the building lot; tiny areas fall back to just clear of the roads
  for (const [sc, k] of [[1.8, 2], [1.5, 2], [1.2, 2], [1, 2], [0.75, 2], [0.55, 2], [0.4, 2], [0.5, 4], [0.4, 4]]) {
    const ok = cand.filter((c) => c[k] >= R * sc); if (!ok.length) continue;
    const c = ok.reduce((m, c) => (c[3] < m[3] ? c : m));
    const [wx, wz] = toWorld(c[0], c[1]);
    return { pos: new THREE.Vector3(wx, TOP, wz), scale: sc };
  }
  return null;
}
function pointIn(polys, x, y) {
  let c = false;
  for (const poly of polys) for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
  }
  return c;
}
function addLandmarks() {
  for (const p of data.plots) {
    if (!p.landmark || p.id === "C02") continue;   // Liberation Tower model removed (the area keeps its landmark info)
    if (p.id === "C01") { const o = dioramaKuwaitTowers(); o.scale.setScalar(Math.min(0.85, Math.max(0.55, p.fit / 1.05))); o.position.copy(p.lot); bldGroup.add(o); continue; }
    const o = landmarkIcon(p.id), at = o && landmarkSpot(p); if (!at) continue;
    o.position.copy(at.pos); o.scale.setScalar(at.scale); o.rotation.y = 0.5; o.name = "lm_" + p.id;
    o.traverse((m) => { m.matrixAutoUpdate = !!m.userData.spin; if (!m.userData.spin) m.updateMatrix(); });
    bldGroup.add(o);
  }
}

// a lit plaza in the owner's colour with gold lights, the building on it, and a floating emblem
function playerLot(level, color, model) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 2.8), M("#f4ead8", { roughness: 0.8 })); base.position.y = 0.04; base.receiveShadow = true; g.add(base);
  const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.4 });
  for (const [x, z, w, d] of [[0, 1.4, 2.9, 0.12], [0, -1.4, 2.9, 0.12], [1.4, 0, 0.12, 2.9], [-1.4, 0, 0.12, 2.9]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), glow); b.position.set(x, 0.07, z); g.add(b); }
  const gold = new THREE.MeshStandardMaterial({ color: "#ffd45a", emissive: "#ffb800", emissiveIntensity: 1.2 });
  for (let k = 0; k < 12; k++) { const t = (k / 12) * 4, side = Math.floor(t), f = t - side - 0.5; const [x, z] = [[f * 2.8, 1.4], [1.4, -f * 2.8], [-f * 2.8, -1.4], [-1.4, f * 2.8]][side]; const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), gold); s.position.set(x, 0.2, z); g.add(s); }
  const bld = catalogBuilding(level, color, model); bld.position.y = 0.08; g.add(bld);
  const box3 = new THREE.Box3().setFromObject(bld); const h = box3.max.y - box3.min.y;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.2 }));
  gem.position.y = h + 1.1; gem.scale.y = 1.4; gem.userData.baseY = gem.position.y; g.add(gem); g.userData.gem = gem;
  const stars = makeLabel("★".repeat(level), "#ffd447"); stars.scale.set(0.5 * stars.userData.aspect, 0.5, 1); stars.position.y = h + 1.9; g.add(stars);
  return g;
}
function refreshBuilding(id) {
  const p = game.P(id); noteChange(id);
  if (buildings[id]) { bldGroup.remove(buildings[id]); buildings[id] = null; }
  const built = p.level > 0 && p.owner != null;
  setPlotScenery(id, !built);                       // clear the generic city on a player's lot
  if (built) {
    const m = playerLot(p.level, PLAYER_COLORS[p.owner], p.model);
    const sc = Math.min(1.25, Math.max(0.3, p.fit / Math.SQRT2 / 1.45));   // the 2.9-wide lot stays inside the area at any heading
    m.scale.setScalar(sc); m.position.copy(p.lot);
    bldGroup.add(m); buildings[id] = m;
  }
  emblems = Object.values(buildings).filter(Boolean).map((b) => b.userData.gem);
  game.players.forEach((pl, i) => { if (pl.pos === id && tokens[i]) { const y = tokens[i].position.y; tokens[i].position.copy(tokenSpot(i, id)).setY(y); } });   // step aside for a new building
}
// owner outline drawn just inside the area (past the sidewalk), so the colour never spills onto the street or the neighbour
function plotBorder(p, color) {
  const line = [], glow = [];
  for (const poly of p.polys) {
    const pts = poly.map(([x, y]) => toWorld(x, y)); let area = 0;
    for (let i = 0; i < pts.length; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length]; area += x1 * z2 - x2 * z1; }
    const sg = area > 0 ? 1 : -1;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], L = Math.hypot(bx - ax, bz - az); if (L < 1e-4) continue;
      const nx = (-(bz - az) / L) * sg, nz = ((bx - ax) / L) * sg;
      const off = (d) => [ax + nx * d, az + nz * d, bx + nx * d, bz + nz * d];
      line.push(off(0.38)); glow.push(off(0.62));
    }
  }
  const g = new THREE.Group();
  const halo = new THREE.Mesh(ribbonGeometry(glow, 0.3, TOP + 0.012), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false }));
  const edge = new THREE.Mesh(ribbonGeometry(line, 0.18, TOP + 0.016), new THREE.MeshBasicMaterial({ color }));
  g.add(halo, edge); return g;
}
// sounds for changes seen on any device (host, guest or single device)
const seen = { owner: {}, level: {} }; let quiet = true;
function noteChange(id) {
  const p = game.P(id), o = seen.owner[id], l = seen.level[id];
  seen.owner[id] = p.owner; seen.level[id] = p.level;
  if (quiet || o === undefined) return;
  if (p.owner != null && o !== p.owner) sfx(o != null ? "steal" : "buy");
  else if (p.level > (l || 0)) sfx("build");
  else if (p.level < (l || 0) && p.owner != null) sfx("sell");
}
function refreshOwner(id) {
  const p = game.P(id), mat = meshes[id].material[0]; noteChange(id);
  if (labels[id]) labels[id].material.opacity = p.inactive ? 0.3 : 1;
  if (p.inactive) mat.color.set("#5d6a72");
  else if (p.owner == null) mat.color.copy(govTint(p.gov));
  else mat.color.set("#ffffff").lerp(new THREE.Color(PLAYER_COLORS[p.owner]), 0.85).lerp(new THREE.Color("#8d949b"), p.mortgaged ? 0.6 : 0);
  if (flags[id]) { bldGroup.remove(flags[id]); flags[id] = null; }
  if (borders[id]) { bldGroup.remove(borders[id]); borders[id] = null; }
  if (p.owner != null) { borders[id] = plotBorder(p, p.mortgaged ? "#8d949b" : PLAYER_COLORS[p.owner]); bldGroup.add(borders[id]); }
  if (p.owner != null) {
    const f = flag(PLAYER_COLORS[p.owner]); f.position.copy(p.world); f.position.x += 0.9; f.position.z -= 0.6;
    f.scale.setScalar(Math.min(1, Math.max(0.6, p.size / 3))); bldGroup.add(f); flags[id] = f;
  }
}

function carModel(color) {
  const g = new THREE.Group(); const body = M(color, { metalness: 0.3, roughness: 0.35 });
  const b = box(1.1, 0.35, 0.6, body); b.position.y = 0.3; g.add(b);
  const c = box(0.6, 0.3, 0.52, M("#20303c", { metalness: 0.5, roughness: 0.2 })); c.position.set(-0.08, 0.62, 0); g.add(c);
  for (const [x, z] of [[-0.35, -0.3], [0.35, -0.3], [-0.35, 0.3], [0.35, 0.3]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 12), M("#111")); w.rotation.x = Math.PI / 2; w.position.set(x, 0.14, z); g.add(w);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring); g.userData.ring = ring;
  const pin = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 4), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }));
  pin.rotation.x = Math.PI; pin.position.y = 3.2; g.add(pin); g.userData.pin = pin;
  return g;
}
function tokenSpot(pi, id) {
  // stand on the area's deepest inner point (never on the border road); several players fan out within the free radius
  const p = game.P(id), n = game.players.length, a = (pi / n) * Math.PI * 2 + 0.6;
  const r = n > 1 || p.level > 0 ? Math.max(0, Math.min(p.level > 0 ? 1.6 : 0.9, p.fit - 0.45)) : 0;   // step aside from a building
  return p.lot.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
}
function placeTokens() {
  tokenGroup.clear(); tokens = [];
  game.players.forEach((pl, i) => {
    const t = makeToken(pl.token, PLAYER_COLORS[i]); t.position.copy(tokenSpot(i, pl.pos));
    const sc = Math.min(1, Math.max(0.8, game.P(pl.pos).size / 3)); t.scale.setScalar(sc);
    tokenGroup.add(t); tokens.push(t);
  });
}
function animateMove(pi, from, to) {
  return new Promise((res) => {
    const t = tokens[pi]; const a = t.position.clone(), b = tokenSpot(pi, to);
    const sc0 = t.scale.x, sc1 = Math.min(1, Math.max(0.8, game.P(to).size / 3));
    t.lookAt(b.x, t.position.y, b.z); t.rotateY(-Math.PI / 2);
    const dur = animateMove.fast ? 260 : 420, t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      t.position.lerpVectors(a, b, e); t.position.y = TOP + Math.sin(k * Math.PI) * 1.2;
      t.scale.setScalar(sc0 + (sc1 - sc0) * e);
      if (k < 1) requestAnimationFrame(step); else { t.position.y = TOP; res(); }
    };
    requestAnimationFrame(step);
    if (follow) flyTo(b, null, dur);
  });
}
async function animatePath(pi, path) { for (let k = 1; k < path.length; k++) await animateMove(pi, path[k - 1], path[k]); }

// ---------------------------------------------------------------- camera
let follow = true, fly = null;
function flyTo(target, dist = null, dur = 900) {
  const off = camera.position.clone().sub(controls.target);
  if (dist) off.setLength(dist);
  fly = { t0: performance.now(), dur, fromT: controls.target.clone(), toT: target.clone().setY(0), fromP: camera.position.clone(), off };
}
function updateFly(now) {
  if (!fly) return;
  const k = Math.min(1, (now - fly.t0) / fly.dur), e = 1 - Math.pow(1 - k, 3);
  controls.target.lerpVectors(fly.fromT, fly.toT, e);
  const toP = fly.toT.clone().add(fly.off);
  camera.position.lerpVectors(fly.fromP, toP, e);
  if (k >= 1) fly = null;
}

// ---------------------------------------------------------------- picking
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let downAt = null;
canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener("pointerup", (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) return;
  const r = canvas.getBoundingClientRect();
  mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects(plotGroup.children.filter((o) => o.isMesh))[0];
  if (hit) select(hit.object.userData.id);
});

function select(id) {
  selected = id; viewMode = false; if (id) $("#log").classList.remove("open");
  renderPanel(); highlight();
  if (id && isHuman()) sendView(id);
}
// ---------- everyone watches the current player: their opened area, the button they pressed, the camera
let viewMode = false;
const spectating = () => game && !game.winner && !isHuman();
function sendView(id, act = null) {
  if (!NET || !NET.link || !game) return;
  if (isHost()) NET.link.broadcast({ t: "view", id, act, seat: game.turn }); else if (isGuest()) NET.link.send({ t: "view", id, act });
}
function showView(id, act) {
  if (!game || !game.P(id) || !spectating()) return;
  if (!$("#deals").hidden || !$("#trade")?.hidden) return;          // don't yank a player out of their own window
  selected = id; viewMode = true; renderPanel(); highlight();
  if (follow) flyTo(game.P(id).world);
  if (act) { const b = $(`#panel button[data-act="${act}"]`); if (b) { b.classList.add("hot"); setTimeout(() => b.classList.remove("hot"), 1600); } }
}
let flash = null, cands = new Set();
function highlight() {
  const pl = game.cur();
  for (const [id, m] of Object.entries(meshes)) {
    const on = id === flash, c = cands.has(id);
    const e = on ? 0.75 : id === selected ? 0.35 : c ? 0.12 : 0;
    m.material[0].emissive.set(on ? "#ffc61a" : id === selected ? "#ffffff" : PLAYER_COLORS[pl.idx]); m.material[0].emissiveIntensity = e;
    outlines[id].children.forEach((l) => { l.material.color.set(on ? "#ffc61a" : c ? PLAYER_COLORS[pl.idx] : "#ffd166"); l.material.opacity = on || c || id === selected ? 1 : 0; });
  }
  tokens.forEach((t, i) => { t.userData.ring.material.opacity = i === game.turn ? 0.9 : 0; });
}

// ---------------------------------------------------------------- UI
// ---------------------------------------------------------------- online
let NET = null;                 // { role: "host"|"guest", link, seat?, seats? }
let hostBusy = false, fxRunning = 0, fxChain = Promise.resolve();
const isGuest = () => NET && NET.role === "guest";
const isHost = () => NET && NET.role === "host";
const isMine = (pi) => { const p = game.players[pi]; if (!p || p.out) return false; if (!NET) return !p.ai; if (isGuest()) return pi === NET.seat; return !p.ai && !p.remote; };
const isHuman = () => game && !game.winner && isMine(game.turn);
const isBusy = () => busy || (isGuest() && (hostBusy || fxRunning > 0));
const fmt = (n) => Math.round(n).toLocaleString("en-US");

function renderHUD() {
  { const w = $("#watching"); if (w) w.hidden = true; }
  if (game.event && !game.winner && showEvent.r !== game.round) { const first = showEvent.r == null; showEvent.r = game.round; if (!first || game.round > 1) setTimeout(() => showEvent(game.event, game.round), 400); }
  $("#round").innerHTML = `الجولة <span class="num">${game.round}/${game.rounds}</span>`;
  // vertical stack of round avatars at the screen edge: colour ring + tab with total wealth; tap for details
  $("#players").innerHTML = game.players.map((p, i) => {
    const me = NET ? isMine(i) : !p.ai && game.players.filter((q) => !q.ai).length === 1;
    return `<button type="button" class="pl ${i === game.turn ? "on" : ""} ${p.out ? "out" : ""}" data-i="${i}" style="--c:${PLAYER_COLORS[i]}" aria-label="${p.name}">
      <span class="tab"><span class="num">${fmt(game.worth(i))}</span></span>
      <span class="av">${icon(p.token, 30)}${p.ai ? `<span class="tag bot">${icon("robot", 16)}</span>` : me ? `<span class="tag you">أنت</span>` : ""}${p.skip ? `<span class="tag jail">⛔</span>` : ""}</span>
    </button>`;
  }).join("");
  if (pcard.open) renderPlayerCard(pcard.i);
  const pl = game.cur();
  $("#ap").innerHTML = lastRoll && lastRoll.p === pl.idx ? `${icon("pin", 22)}<span>${game.P(lastRoll.target).name}</span>` : `<i class="av">${icon(pl.token, 64)}</i><span>${TOKENS[pl.token] || ""}</span>`;
  $("#turnname").textContent = pl.name; $("#turnname").style.color = PLAYER_COLORS[pl.idx];
  const L = game.rules.actionLimit;
  if (L && isHuman() && pl.rolled) $("#ap").innerHTML += `<span class="acts" title="الأفعال المتبقية">⚡ ${game.actsLeft()}/${L}</span>`;
  const mine = handOwner(); const hn = mine != null ? game.players[mine].hand.length : 0;
  $("#cardsbtn").hidden = !game.rules.deals || mine == null; $("#handN").textContent = hn; $("#handN").hidden = !hn;
  if (renderHUD.turn !== game.turn) { renderHUD.turn = game.turn; if (isHuman() && !game.winner) sfx("turn"); }
  tokens.forEach((t, i) => { t.visible = !game.players[i].out; });
  const canRoll = isHuman() && !pl.rolled && !isBusy();
  $("#roll").hidden = !(isHuman() && !pl.rolled); $("#roll").disabled = !canRoll;
  $("#endturn").hidden = !$("#roll").hidden; $("#endturn").disabled = !isHuman() || isBusy();
}
// player details card (tap an avatar)
const pcard = { open: false, i: 0 };
function renderPlayerCard(i) {
  const p = game.players[i], mine = game.owned(i), assets = game.worth(i) - p.cash;
  const levels = mine.reduce((s, q) => s + q.level, 0);
  const govs = Object.keys(GOV).filter((g) => game.govPlots[g].some((id) => game.P(id).owner === i));
  $("#pcard").style.setProperty("--c", PLAYER_COLORS[i]);
  $("#pcard").innerHTML = `
    <div class="pc-head"><span class="av">${icon(p.token, 40)}</span><div><b>${p.name}</b><small>${TOKENS[p.token] || ""}${p.ai ? " · كمبيوتر" : ""}${p.out ? " · خرج" : ""}</small></div><button class="x" type="button" aria-label="إغلاق">${icon("close", 16)}</button></div>
    <div class="pc-sum"><div><small>الثروة</small><b class="num">${fmt(game.worth(i))}</b></div><div><small>النقد</small><b class="num">${fmt(p.cash)}</b></div><div><small>الأصول</small><b class="num">${fmt(assets)}</b></div></div>
    <div class="pc-meta">${mine.length} منطقة · ${levels} مستوى بناء${govs.length ? ` · ${govs.map((g) => (game.ownsGov(i, g) ? "★ " : "") + GOV[g].name).join("، ")}` : ""}</div>
    <ul class="pc-list">${mine.length ? mine.sort((a, b) => game.plotValue(b) - game.plotValue(a)).map((q) => `<li data-id="${q.id}"><span class="dot" style="background:${GOV[q.gov].color}"></span>${q.name}<small>${LEVELS[q.level]}${q.mortgaged ? " · مرهونة" : ""}</small><b class="num">${fmt(game.plotValue(q))}</b></li>`).join("") : `<li class="empty">لا يملك مناطق بعد</li>`}</ul>`;
  $("#pcard").hidden = false;
}
$("#players").addEventListener("click", (e) => {
  const b = e.target.closest(".pl"); if (!b || !game) return;
  const i = +b.dataset.i;
  if (pcard.open && pcard.i === i) { pcard.open = false; $("#pcard").hidden = true; return; }
  pcard.open = true; pcard.i = i; renderPlayerCard(i);
});
$("#pcard").addEventListener("click", (e) => {
  if (e.target.closest(".x")) { pcard.open = false; $("#pcard").hidden = true; return; }
  const li = e.target.closest("li[data-id]"); if (li) { const p = game.P(li.dataset.id); flyTo(p.world, 40); select(p.id); }
});
function renderPanel() {
  const el = $("#panel");
  if (!selected) { el.hidden = true; return; }
  const p = game.P(selected), pl = game.cur(); el.hidden = false;
  const owner = p.owner == null ? (p.buyable ? "متاحة للبيع" : "حكومية") : game.players[p.owner].name;
  const ICON = { buy: "coin", build: "crane", takeover: "bolt", auction: "bell", mortgage: "scroll", unmortgage: "scroll", sellBuilding: "cash", tradeAsk: "move" };
  const btn = (act, label, ok, why) => `<button data-act="${act}" ${ok && !(viewMode && spectating()) ? "" : "disabled"} title="${why || ""}">${icon(ICON[act], 32)}<span>${label}${!ok && why ? `<small>${why}</small>` : ""}</span></button>`;
  let actions = "";
  const watch = viewMode && spectating();
  if (isHuman() || watch) {
    if (p.owner == null && p.buyable) actions += btn("buy", `اشترِ بـ ${fmt(p.price)}`, game.canBuy(p.id), game.buyReason(p.id));
    if (p.owner == null && p.buyable && pl.landed === p.id) actions += btn("auction", "اطرحها للمزاد", true, "");
    if (p.owner === pl.idx && p.level < 4) actions += btn("build", `ابنِ ${LEVELS[p.level + 1]} بـ ${fmt(game.buildCost(p))}`, game.canBuild(p.id), game.buildReason(p.id));
    if (p.owner != null && p.owner !== pl.idx && p.level === 0 && pl.pos === p.id) actions += btn("takeover", `استحواذ بـ ${fmt(game.takeoverPrice(p))}`, game.canTakeover(p.id), "المال لا يكفي");
    if (p.owner === pl.idx && p.level > 0) actions += btn("sellBuilding", `بِع ${LEVELS[p.level]} بـ ${fmt(Math.round(game.buildCost(p) / 2))}`, true, "");
    if (p.owner === pl.idx && !p.mortgaged) actions += btn("mortgage", `ارهنها بـ ${fmt(game.mortgageValue(p))}`, game.canMortgage(p.id), "بِع المباني أولاً");
    if (p.owner === pl.idx && p.mortgaged) actions += btn("unmortgage", `فك الرهن بـ ${fmt(game.unmortgageCost(p))}`, game.canUnmortgage(p.id), "المال لا يكفي");
    if (p.owner != null && p.owner !== pl.idx && !game.players[p.owner].out) actions += btn("tradeAsk", `اعرض صفقة على ${game.players[p.owner].name}`, p.level === 0, "لا يمكن تبادل منطقة عليها مبانٍ");
  }
  el.innerHTML = `
    <div class="head">${icon(p.level > 0 ? "city" : "house", 34)}<div class="nm">${p.name}</div>${watch ? "" : `<button class="x" data-act="close" aria-label="إغلاق">${icon("close", 18)}</button>`}</div>
    <div class="tags"><span style="background:${GOV[p.gov].color}">${GOV[p.gov].name}</span><span>${p.type}</span>${p.landmark ? `<span>⭐ ${p.landmark}</span>` : ""}</div>${p.landmark || p.art ? `<img class="lmart" src="game/assets/landmarks/${p.id}.jpg?v=89" alt="${p.landmark || p.name}" onerror="this.remove()">` : ""}
    <dl>
      <dt>${icon("user", 20)}المالك</dt><dd>${p.owner != null ? `<i class="dot" style="background:${PLAYER_COLORS[p.owner]}"></i>` : ""}${owner}</dd>
      <dt>${icon("coin", 20)}السعر</dt><dd><span class="num">${fmt(p.price)}</span> ألف د.ك</dd>
      <dt>${icon("crane", 20)}المبنى</dt><dd>${LEVELS[p.level]}${p.mortgaged ? " — 🔒 مرهونة" : ""}</dd>
      <dt>${icon("move", 20)}رسوم المرور</dt><dd><span class="num">${p.owner != null ? fmt(game.toll(p)) : "—"}</span></dd>
      <dt>${icon("cash", 20)}الدخل / جولة</dt><dd><span class="num">${p.owner != null ? fmt(game.income(p)) : fmt(Math.round(p.price * 0.05))}</span>${p.owner != null ? "" : " (لو اشتريتها)"}</dd>
    </dl>
    <div class="acts">${actions}</div>`;
}
$("#panel").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const act = b.dataset.act;
  if (act === "close") { selected = null; renderPanel(); highlight(); return; }
  if (!isHuman() || isBusy()) return;
  sendView(selected, act);
  if (act === "tradeAsk") { openTrade(selected); return; }
  if (act === "build") { openPicker(selected); return; }
  if (isGuest()) { NET.link.send({ t: "act", type: act, id: selected }); return; }
  doAction(act, selected);
});
async function doAction(type, id, model) {
  if (type === "auction") { await runAuction(id); refreshAll(); return; }
  if (type === "tradeAsk") { openTrade(id); return; }
  busy = true;
  if (type === "build") game.build(id, validModel(model, game.P(id).level + 1) ? model : null); else game[type](id);
  busy = false; refreshAll();
}
// ---------- building picker: the player chooses the shape of what they build
let pickFor = null;
function openPicker(id) {
  const p = game.P(id); if (!game.canBuild(id)) return;
  const lvl = p.level + 1; pickFor = id;
  $("#pickTitle").textContent = `اختر شكل ${LEVELS[lvl]} في ${p.name}`;
  $("#pickSub").textContent = `${CATALOG[lvl].length} تصميماً · التكلفة ${fmt(game.buildCost(p))}`;
  $("#pickGrid").innerHTML = CATALOG[lvl].map((m) => `<button type="button" data-m="${m}"><img loading="lazy" src="${thumbURL(m)}" alt=""></button>`).join("");
  $("#picker").hidden = false; sfx("click");
}
$("#picker").addEventListener("click", (e) => {
  if (e.target.closest("#pickClose") || e.target.id === "picker") { $("#picker").hidden = true; pickFor = null; return; }
  const b = e.target.closest("button[data-m]"); if (!b || pickFor == null) return;
  const id = pickFor, model = b.dataset.m; $("#picker").hidden = true; pickFor = null;
  if (!isHuman() || isBusy()) return;
  if (isGuest()) { NET.link.send({ t: "act", type: "build", id, model }); return; }
  doAction("build", id, model);
});
$("#endturn").addEventListener("click", () => endTurnClick(false));
$("#mTour").addEventListener("click", () => { $("#gmenu").hidden = true; startTour(); });
function endTurnClick(auto) {
  if (!isHuman() || isBusy() || !game.cur().rolled) return;
  const pi = game.turn, over = game.rules.deals ? game.players[pi].hand.length - game.handMax() : 0;
  if (over > 0 && !auto) { dealPick = { mode: "discard", need: over, sel: [] }; renderDeals(); $("#deals").hidden = false; return; }
  $("#deals").hidden = true; dealPick = null;
  if (isGuest()) { NET.link.send({ t: "end" }); return; }
  endTurnFlow();
}
async function endTurnFlow() {
  const pend = game.pendingAuction(); if (pend) await runAuction(pend);   // unbought area goes to auction
  selected = null; game.endTurn(); afterTurn();
}

// ---------------------------------------------------------------- open auction
let auctionHuman = null;
let lastAuctionId = null;
function renderAuction() {
  const a = game.auction; if (!a) { lastAuctionId = null; return; }
  if (lastAuctionId !== a.id) { lastAuctionId = a.id; sfx("gavel"); }
  const p = game.P(a.id), who = game.auctionBidder(), wp = game.players[who];
  const human = isMine(who);
  const steps = [1, 2, 5].map((k) => a.step * k).filter((v) => a.bid + v <= wp.cash);
  if (!steps.includes(auctionInc)) auctionInc = steps[0] || 0;
  const tag = (q) => q.idx === who ? `<span class="tag au-now">${human ? "دورك" : "يزايد…"}</span>` : q.idx === a.leader ? `<span class="tag au-lead">الأعلى</span>` : !a.active.includes(q.idx) ? `<span class="tag au-gone">انسحب</span>` : `<span class="tag">ينتظر</span>`;
  $("#auction .body").innerHTML = `<div class="au-hd"><span class="au-tile">${icon("house", 30)}</span><div class="au-t"><small>مزاد</small><b>${p.name}</b></div><div class="au-orig">السعر الأصلي<b class="num">${fmt(p.price)}</b></div></div>
    <div class="au-price"><span>${a.leader != null ? "أعلى عرض الآن" : "ما فيه عروض بعد"}</span><b class="num">${fmt(a.bid)}</b></div>
    <div class="au-who">${game.players.filter((q) => !q.out).map((q) => `<div class="au-p ${q.idx === who ? "au-now" : ""} ${q.idx === a.leader ? "au-lead" : ""} ${a.active.includes(q.idx) ? "" : "au-gone"}" style="--c:${PLAYER_COLORS[q.idx]}"><span class="au-av">${q.idx === a.leader ? '<i class="crown">👑</i>' : ""}${icon(q.token, 52)}</span><em>${isMine(q.idx) && !isGuest() && game.players.filter((z) => !z.ai && !z.remote).length === 1 ? "أنت" : q.name}</em>${tag(q)}</div>`).join("")}</div>
    ${human ? `<div class="au-inc">${[1, 2, 5].map((k) => a.step * k).map((v) => `<button type="button" data-inc="${v}" class="${v === auctionInc ? "on" : ""}" ${a.bid + v > wp.cash ? "disabled" : ""}>+<span class="num">${fmt(v)}</span></button>`).join("")}</div>
    <div class="au-go">${steps.length ? `<button type="button" class="au-bid" data-raise="${auctionInc}">زايد إلى <span class="num">${fmt(a.bid + auctionInc)}</span></button>` : `<button type="button" class="au-bid" disabled>رصيدك ما يكفي</button>`}<button type="button" class="au-pass" data-pass="1">انسحب</button></div>
    <p class="au-cash">رصيدك <b class="num">${fmt(wp.cash)}</b></p>` : `<p class="au-wait">الدور على <b style="color:${PLAYER_COLORS[who]}">${wp.name}</b> …</p>`}`;
}
let auctionInc = 0;
$("#auction").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b || b.disabled) return;
  if (b.dataset.inc) { auctionInc = +b.dataset.inc; renderAuction(); return; }
  if (!b.dataset.raise && !b.dataset.pass) return;
  const a = b.dataset.raise ? { type: "raise", amount: +b.dataset.raise } : { type: "pass" };
  if (isGuest()) { NET.link.send({ t: "bid", a }); for (const q of document.querySelectorAll("#auction .au-inc,#auction .au-go")) q.remove(); return; }
  if (!auctionHuman) return;
  const r = auctionHuman; auctionHuman = null; r(a);
});
// host: wait for a remote player's answer (bid / trade reply)
const pending = {};
function waitRemote(kind, seat, ms, fallback) {
  return new Promise((res) => {
    const done = (v) => { clearTimeout(t); if (pending[kind] && pending[kind].seat === seat) delete pending[kind]; res(v); };
    const t = setTimeout(() => done(fallback), ms);
    pending[kind] = { seat, done, fallback };
  });
}
async function runAuction(id) {
  busy = true; refreshAll();
  if (!game.startAuction(id)) { busy = false; return; }
  $("#auction").hidden = false;
  while (game.auction) {
    renderAuction();
    const who = game.players[game.auctionBidder()];
    const act = who.ai ? (await wait(650), game.auction && game.aiAuction()) : who.remote ? await waitRemote("bid", who.idx, 45000, { type: "pass" }) : await new Promise((r) => { auctionHuman = r; });
    if (!game.auction || game.winner) break;                 // game ended while waiting
    if (act.type === "raise") { if (!game.auctionRaise(act.amount)) game.auctionPass(); } else game.auctionPass();
    renderHUD();
  }
  $("#auction").hidden = true; busy = false; refreshAll();
}

// ---------------------------------------------------------------- trades
let tradeCtx = null;
function openTrade(getPlot) {
  const me = game.cur(), p = game.P(getPlot), them = game.players[p.owner];
  tradeCtx = { from: me.idx, to: them.idx, getPlot };
  const mine = game.owned(me.idx).filter((q) => !q.level);
  $("#trade .body").innerHTML = `${icon("move", 52)}<h2>صفقة مع ${them.name}</h2>
    <p class="sub">تطلب منه <b>${p.name}</b> (السعر <span class="num">${fmt(p.price)}</span>)</p>
    <label>تدفع له نقداً <input id="tgCash" type="number" min="0" step="10" value="${Math.min(me.cash, Math.round(p.price * 1.2))}" max="${me.cash}"></label>
    <label>وتعطيه منطقة <select id="tgPlot"><option value="">— لا شيء —</option>${mine.map((q) => `<option value="${q.id}">${q.name} (${fmt(q.price)})</option>`).join("")}</select></label>
    <label>ويدفع لك نقداً <input id="ttCash" type="number" min="0" step="10" value="0" max="${them.cash}"></label>
    <div class="bidbtns"><button class="btn-play end" id="tsend">أرسل العرض</button><button class="btn-play" id="tcancel">إلغاء</button></div>`;
  $("#trade").hidden = false;
  $("#tcancel").onclick = () => { $("#trade").hidden = true; };
  $("#tsend").onclick = () => {
    const o = { ...tradeCtx, giveCash: Math.max(0, Math.round(+$("#tgCash").value || 0)), givePlot: $("#tgPlot").value || null, getCash: Math.max(0, Math.round(+$("#ttCash").value || 0)) };
    if (!game.tradeOk(o)) { addLog("العرض غير صالح: تأكد من المبالغ والمناطق."); return; }
    $("#trade").hidden = true;
    if (isGuest()) { NET.link.send({ t: "trade", o }); addLog("📨 أُرسل العرض…"); return; }
    processTrade(o);
  };
}
function tradeText(o) {
  const part = (c, id) => [c ? fmt(c) : "", id ? game.P(id).name : ""].filter(Boolean).join(" + ") || "لا شيء";
  return `<b>${game.players[o.from].name}</b> يعطيك ${part(o.giveCash, o.givePlot)} مقابل ${part(o.getCash, o.getPlot)}.`;
}
function showAsk(o, cb) {
  $("#ask .body").innerHTML = `${icon("move", 52)}<h2>${game.players[o.to].name}، عندك عرض</h2><p>${tradeText(o)}</p>`;
  $("#ask").hidden = false;
  $("#askyes").onclick = () => { $("#ask").hidden = true; cb(true); };
  $("#askno").onclick = () => { $("#ask").hidden = true; cb(false); };
}
async function processTrade(o) {
  if (!game.tradeOk(o)) return;
  const B = game.players[o.to];
  if (B.ai) {
    if (game.aiAcceptTrade(o)) game.trade(o);
    else { const gap = game.tradeGap(o); game.say(`❌ ${B.name} رفض العرض${gap ? ` — يريد نحو ${fmt(gap)} إضافية` : ""}.`); }
    refreshAll(); return;
  }
  busy = true; refreshAll();
  const yes = B.remote ? (NET.link.send(B.remote, { t: "ask", o }), await waitRemote("ask", B.idx, 60000, false)) : await new Promise((r) => showAsk(o, r));
  busy = false;
  if (yes && game.tradeOk(o)) game.trade(o); else game.say(`❌ ${B.name} رفض العرض.`);
  refreshAll();
}
$("#roll").addEventListener("click", () => {
  if (!isHuman() || isBusy() || game.cur().rolled) return;
  if (isGuest()) NET.link.send({ t: "roll" }); else doRoll(false);
});

// ---------------------------------------------------------------- electronic draw: dice → roulette → move
let lastRoll = null;
// Card draw: three face-down cards (character art + logo); the player taps one and it flips to show the drawn area.
// The target is already decided by game.roll(); other devices / AI pick a card automatically.
async function drawNames(list, target, pi, fast) {
  const box = $("#pick"), pl = game.players[pi], me = isMine(pi) && !fast;
  $("#toast").classList.remove("show"); $("#log").classList.remove("open");
  cands = new Set(list); highlight();
  const pts = list.map((id) => game.P(id).world); const mid = pts.reduce((a, b) => a.clone().add(b), new THREE.Vector3()).multiplyScalar(1 / pts.length);
  if (follow) flyTo(mid, Math.max(45, Math.min(80, 30 + list.length * 1.2)), 600);
  const rest = list.filter((id) => id !== target).sort(() => Math.random() - 0.5);
  const others = [rest[0] ?? target, rest[1] ?? rest[0] ?? target];
  box.innerHTML = `<div class="pk-who">${icon(pl.token, 34)}<span>قرعة ${pl.name}</span></div>
    <div class="pk-row">${[0, 1, 2].map((i) => `<button type="button" class="pk-c" style="--d:${i * 90}ms" aria-label="بطاقة ${i + 1}"><i class="pk-in"><i class="pk-b"></i><i class="pk-f"></i></i></button>`).join("")}</div>
    <div class="pk-hint">${me ? "اختر بطاقة 👆" : `${pl.name} يختار بطاقة…`}</div>`;
  box.classList.toggle("me", me); box.classList.remove("done"); box.hidden = false; sfx("deal");
  const cards = [...box.querySelectorAll(".pk-c")];
  const idx = await new Promise((res) => {
    let t; const go = (i) => { clearTimeout(t); cards.forEach((c) => (c.onclick = null)); res(i); };
    if (me) { cards.forEach((c, i) => (c.onclick = () => go(i))); t = setTimeout(() => go(1), 15000); }
    else t = setTimeout(() => go(Math.floor(Math.random() * 3)), fast ? 500 : 1200);
  });
  const face = (id) => { const p = game.P(id), g = GOV[p.gov];
    return `<i class="pk-band" style="background:${g.color}"></i><span class="pk-pin">📍</span><b>${p.name}</b><em style="background:${g.color}">${g.name}</em>`; };
  const ids = [...others]; ids.splice(idx, 0, target);
  cards.forEach((c, i) => (c.querySelector(".pk-f").innerHTML = face(ids[i])));
  const ch = cards[idx], r = ch.getBoundingClientRect(), row = box.querySelector(".pk-row").getBoundingClientRect();
  ch.style.setProperty("--tx", `${row.left + row.width / 2 - (r.left + r.width / 2)}px`);
  box.classList.add("done"); ch.classList.add("pick"); sfx("card");
  flash = target; highlight();
  await wait(fast ? 350 : 650); sfx("land");
  cards.forEach((c, i) => { if (i !== idx) c.classList.add("peek"); });
  for (let k = 0; k < 3; k++) { flash = null; highlight(); await wait(110); flash = target; highlight(); await wait(170); }
  await wait(fast ? 250 : 800);
  box.hidden = true; box.innerHTML = ""; flash = null; cands = new Set(); highlight();
}
function showCard(c, fast) {
  sfx("card");
  return new Promise((res) => {
    $("#cardm .body").innerHTML = `<img class="luckart" src="game/assets/cards/luck.jpg" alt=""><h2>بطاقة حظ</h2><h3>${c.title}</h3><p>${c.text}</p>`;
    $("#cardm").hidden = false;
    const done = () => { $("#cardm").hidden = true; res(); };
    $("#cardok").onclick = done; if (fast) setTimeout(done, 1800);
  });
}
async function doRoll(fast) {
  busy = true; selected = null; renderPanel(); renderHUD();
  const pi = game.turn, r = game.roll(); if (!r) { busy = false; return; }
  lastRoll = { p: pi, target: r.target };
  fx({ fx: "roll", pi, cands: r.cands, target: r.target, path: r.path, fast });
  await drawNames(r.cands, r.target, pi, fast);
  animateMove.fast = fast; await animatePath(pi, r.path); animateMove.fast = false;
  const card = game.land(r.target);
  if (card) {
    fx({ fx: "card", pi, card });
    await showCard(card, fast || !isMine(pi));
    if (card.goto) { fx({ fx: "move", pi, from: r.target, to: card.goto }); await animateMove(pi, r.target, card.goto); }
  }
  busy = false;
  refreshAll();
  if (isMine(game.turn)) select(game.cur().pos);
}
const fx = (msg) => { if (isHost()) NET.link.broadcast({ t: "fx", ...msg }); };
$("#home").addEventListener("click", () => flyTo(game.P(game.players[isGuest() ? NET.seat : game.turn].pos).world, 45));
// ---------------------------------------------------------------- live chat (online games)
const chat = { unread: 0 };
function chatOpen() { return !$("#chat").hidden; }
function setUnread(n) { chat.unread = n; const b = $("#chatUnread"); b.hidden = !n; b.textContent = n > 9 ? "9+" : n; }
function showChat(seat, text) {
  const p = game && game.players[seat]; if (!p || typeof text !== "string") return;
  text = text.trim().slice(0, 200); if (!text) return;
  const list = $("#chatList"), e = list.querySelector(".empty"); if (e) e.remove();
  const li = document.createElement("li"); li.className = isMine(seat) || (isGuest() && seat === NET.seat) ? "me" : "";
  li.style.setProperty("--c", PLAYER_COLORS[seat]);
  const who = document.createElement("b"); who.textContent = p.name; const t = document.createElement("span"); t.textContent = text;
  li.append(who, t); list.append(li); while (list.children.length > 80) list.firstChild.remove();
  list.scrollTop = list.scrollHeight;
  if (!chatOpen() && !li.className) {
    setUnread(chat.unread + 1);
    const btn = $("#chatbtn"); btn.classList.remove("ping"); void btn.offsetWidth; btn.classList.add("ping");
    sfx("pop"); $("#toast").textContent = `💬 ${p.name}: ${text}`; $("#toast").classList.add("show");
    clearTimeout(addLog.t); addLog.t = setTimeout(() => $("#toast").classList.remove("show"), 3200);
  }
}
function mySeat() { return isGuest() ? NET.seat : game.players.findIndex((p, i) => isMine(i)); }
$("#chatbtn").addEventListener("click", () => {
  const open = $("#chat").hidden; $("#chat").hidden = !open;
  if (open) { setUnread(0); if (selected) { selected = null; renderPanel(); highlight(); } const l = $("#chatList"); l.scrollTop = l.scrollHeight; setTimeout(() => $("#chatIn").focus(), 50); }
});
$("#chatClose").addEventListener("click", () => { $("#chat").hidden = true; });
$("#chatForm").addEventListener("submit", (e) => {
  e.preventDefault(); const text = $("#chatIn").value.trim().slice(0, 200); if (!text || !NET || !game) return;
  $("#chatIn").value = "";
  if (isGuest()) { NET.link.send({ t: "chat", text }); return; }
  const seat = mySeat(); showChat(seat, text); NET.link.broadcast({ t: "chat", seat, text });
});

// ---------------------------------------------------------------- end-of-turn timer: 30 s idle after playing ends the turn
const TURN_IDLE = 30; let idle = 0;
["pointerdown", "keydown"].forEach((ev) => addEventListener(ev, () => { idle = 0; }, { capture: true, passive: true }));
setInterval(() => {
  const btn = $("#endturn"), cd = $("#endCd");
  const waiting = game && !game.winner && isHuman() && game.cur().rolled && !btn.hidden && !btn.disabled
    && $("#cardm").hidden && $("#auction").hidden && $("#ask").hidden && $("#trade").hidden && $("#gmenu").hidden && !(dealPick && dealPick.mode !== "discard" && !$("#deals").hidden);
  const ring = $("#endRing");
  if (!waiting) { idle = 0; cd.hidden = true; if (ring) ring.style.strokeDashoffset = 0; btn.classList.remove("hurry"); return; }
  idle++; const left = Math.max(0, TURN_IDLE - idle);
  if (ring) ring.style.strokeDashoffset = (292.2 * (1 - left / TURN_IDLE)).toFixed(1);   // the ring runs down with the idle timer
  cd.hidden = false; cd.textContent = left; btn.classList.toggle("hurry", left <= 10); if (left && left <= 5) sfx("hurry");
  if (left === 0) { idle = 0; cd.hidden = true; endTurnClick(true); }
}, 1000);

// ---------------------------------------------------------------- withdraw / end the game
// one "exit" button: a guest leaves alone (withdraws); the host or a single device ends the game for everyone
let confirmExit = false;
function openMenu() {
  if (!game || game.winner) return;
  confirmExit = false;
  $("#mExit").textContent = "الخروج من اللعبة";
  $("#gmenuNote").textContent = isGuest()
    ? "ستخرج من اللعبة وتعود أملاكك إلى السوق، ويكمل باقي اللاعبين."
    : isHost() ? "ستنتهي اللعبة عند جميع اللاعبين، ويفوز صاحب أعلى ثروة." : "ستنتهي اللعبة الآن، ويفوز صاحب أعلى ثروة.";
  renderControls();
  $("#gmenu").hidden = false;
}
function renderControls() {
  $("#tMusic").setAttribute("aria-pressed", audio.music); $("#tSfx").setAttribute("aria-pressed", audio.sfx);
  const r = game.rules, govs = r.govs.length === 6 ? "كل المحافظات" : r.govs.map((g) => GOV[g].name).join("، ");
  $("#ruleSum").innerHTML = `<b>قوانين هذه اللعبة</b><ul>
    <li>المحافظات: ${govs}</li><li>راتب الجولة: ${r.salary ? fmt(r.salary) : "بدون"}</li>
    <li>أملاك المفلس: ${r.toCreditor ? "تذهب للدائن" : "تعود للسوق"}</li>
    <li>بطاقات الصفقات: ${r.deals ? (r.draw2 ? "مفعّلة، بطاقتان كل دور" : "مفعّلة، بالصدفة") : "موقوفة"}</li><li>الأفعال في كل دور: ${r.actionLimit ? r.actionLimit : "بلا حد"}</li>
    <li>بطاقات البداية: ${r.deals ? r.startCards : "—"} · توزيع المناطق: ${r.startPlots ? r.startPlots + "%" : "بدون"}</li></ul>`;
}
$("#tMusic").onclick = () => { setMusic(!audio.music); renderControls(); };
$("#tSfx").onclick = () => { setSfx(!audio.sfx); renderControls(); sfx("click"); };
$("#menu").addEventListener("click", openMenu);

// ---------------------------------------------------------------- rules on the setup screen
const RULE_KEY = "tycoon.rules";
function loadRules() { try { return { ...RULES, ...JSON.parse(localStorage.getItem(RULE_KEY) || "{}") }; } catch (_) { return { ...RULES }; } }
function readRules() {
  const govs = [...document.querySelectorAll("#govChips .gv.on")].map((b) => b.dataset.g).filter((g) => g !== "all");
  const r = { govs: govs.length ? govs : [...RULES.govs], salary: +$("#rSalary").value, toCreditor: $("#rCreditor").value === "1", deals: $("#rDeals").value === "1", draw2: $("#rDraw").value === "1", actionLimit: +$("#rActs").value, startCards: +$("#rCards").value, startPlots: +$("#rPlots").value };
  try { localStorage.setItem(RULE_KEY, JSON.stringify(r)); } catch (_) {}
  return r;
}
{
  const r = loadRules();
  $("#govChips").innerHTML = `<button type="button" class="gv all" data-g="all">الكل</button>` +
    Object.keys(GOV).map((g) => `<button type="button" class="gv ${r.govs.includes(g) ? "on" : ""}" data-g="${g}" style="--c:${GOV[g].color}">${GOV[g].name}</button>`).join("");
  const syncAll = () => { const all = [...document.querySelectorAll("#govChips .gv:not(.all)")]; $("#govChips .all").classList.toggle("on", all.every((b) => b.classList.contains("on"))); };
  $("#govChips").addEventListener("click", (e) => {
    const b = e.target.closest(".gv"); if (!b) return;
    const all = [...document.querySelectorAll("#govChips .gv:not(.all)")];
    if (b.dataset.g === "all") { all.forEach((x) => x.classList.add("on")); }
    else { b.classList.toggle("on"); if (!all.some((x) => x.classList.contains("on"))) b.classList.add("on"); }   // at least one
    syncAll(); readRules(); sfx("click");
  });
  syncAll();
  $("#rSalary").value = String(r.salary); $("#rCreditor").value = r.toCreditor ? "1" : "0"; $("#rDeals").value = r.deals ? "1" : "0"; $("#rDraw").value = r.draw2 ? "1" : "0"; $("#rCards").value = String(r.startCards ?? 3); $("#rPlots").value = String(r.startPlots || 0); $("#rActs").value = String(r.actionLimit);
  ["#rSalary", "#rCreditor", "#rDeals", "#rDraw", "#rActs", "#rCards", "#rPlots"].forEach((q) => $(q).addEventListener("change", readRules));
}

// ---------------------------------------------------------------- deal cards in hand
function handOwner() {   // whose hand this device shows
  if (!game) return null;
  if (isGuest()) return NET.seat;
  if (isMine(game.turn)) return game.turn;
  const i = game.players.findIndex((p, k) => isMine(k)); return i < 0 ? null : i;
}
let dealPick = null;   // { card, step, args } | { mode: "rent", ... } | { mode: "discard", need, sel }
const val = (c) => `<span class="val num">${fmt(DEALS[c].v)}</span>`;
function renderDeals() {
  const pi = handOwner(); if (pi == null) { $("#deals").hidden = true; return; }
  const pl = game.players[pi], myTurn = game.turn === pi && !isBusy() && !game.winner;
  const body = $("#dealsBody"), nm = (id) => game.P(id).name, who = (i) => game.players[i].name;
  if (dealPick && dealPick.mode === "discard") {
    const n = dealPick.need, sel = dealPick.sel;
    body.innerHTML = `<h2>تخلّص من ${n} ${n === 1 ? "بطاقة" : "بطاقات"}</h2><p class="sub">الحد الأقصى ${game.handMax()} بطاقات في نهاية الدور. اختر ما تتخلص منه.</p>
      <div class="hand">${pl.hand.map((c, k) => `<button type="button" class="dcard pick d-${c} ${sel.includes(k) ? "on" : ""}" data-sel="${k}">${val(c)}<b>${DEALS[c].title}</b><p>${DEALS[c].text}</p><i class="ck">${sel.includes(k) ? "✓" : ""}</i></button>`).join("")}</div>
      <div class="menubtns"><button class="btn-play end" data-discard ${sel.length === n ? "" : "disabled"}>تخلّص وأنهِ الدور</button><button class="ghost" data-close>رجوع</button></div>`;
    return;
  }
  if (dealPick && dealPick.mode === "rent") {
    const r = dealPick, govs = game.rentGovs(pi), canDouble = pl.hand.includes("double") && game.actsLeft(pi) >= 2;
    if (!govs.includes(r.gov)) r.gov = govs[0];
    const others = game.players.filter((q) => !q.out && q.idx !== pi);
    if (r.to !== "all" && !others.some((q) => q.idx === r.to)) r.to = "all";
    const amt = game.rentAmount(pi, r.gov) * (r.double && canDouble ? 2 : 1), payers = r.to === "all" ? others.length : 1;
    body.innerHTML = `<h2>${DEALS.rent.title}</h2><p class="sub">من أي محافظة تحصّل الإيجار؟</p>
      <div class="opts">${govs.map((g) => `<button class="opt ${g === r.gov ? "on" : ""}" data-gov="${g}" style="--c:${GOV[g].color}"><span class="dot"></span>${GOV[g].name}<small>${game.owned(pi).filter((p) => p.gov === g).length} مناطق · ${fmt(game.rentAmount(pi, g))}</small></button>`).join("")}</div>
      <p class="sub">من يدفع؟</p>
      <div class="seg"><button class="${r.to === "all" ? "on" : ""}" data-to="all">كل اللاعبين</button>${others.map((q) => `<button class="${r.to === q.idx ? "on" : ""}" data-to="${q.idx}">${q.name}</button>`).join("")}</div>
      ${pl.hand.includes("double") ? `<button class="chk ${r.double && canDouble ? "on" : ""}" data-double ${canDouble ? "" : "disabled"}><i>${r.double && canDouble ? "✓" : ""}</i>أضف «ضاعف الإيجار» ×2<small>${canDouble ? "فعل إضافي" : "يحتاج فعلين"}</small></button>` : ""}
      <div class="total num">${fmt(amt)} × ${payers} ${payers === 1 ? "لاعب" : "لاعبين"}<small>كل لاعب يدفع ${fmt(amt)}${r.double && canDouble ? " · يُحسب فعلين" : ""}</small></div>
      <div class="menubtns"><button class="btn-play" data-rent>حصّل الإيجار</button><button class="ghost" data-back>رجوع</button></div>`;
    return;
  }
  if (dealPick) {
    const { card } = dealPick, D = DEALS[card]; let opts = "";
    if (card === "debt") opts = game.players.filter((q) => !q.out && q.idx !== pi).map((q) => `<button class="opt" data-k="to" data-v="${q.idx}" style="--c:${PLAYER_COLORS[q.idx]}"><span class="dot"></span>${q.name}<small>${fmt(q.cash)}</small></button>`).join("");
    if (card === "sly" || (card === "forced" && dealPick.step === 0)) opts = game.stealable(pi).map((id) => `<button class="opt" data-k="id" data-v="${id}" style="--c:${PLAYER_COLORS[game.P(id).owner]}"><span class="dot"></span>${nm(id)}<small>${who(game.P(id).owner)} · ${fmt(game.P(id).price)}</small></button>`).join("");
    if (card === "forced" && dealPick.step === 1) opts = game.owned(pi).filter((p) => p.level === 0).map((p) => `<button class="opt" data-k="mine" data-v="${p.id}" style="--c:${GOV[p.gov].color}"><span class="dot"></span>${p.name}<small>${fmt(p.price)}</small></button>`).join("");
    if (card === "breaker") opts = game.fullGovsOfOthers(pi).map((x) => `<button class="opt" data-k="gov" data-v="${x.gov}" style="--c:${GOV[x.gov].color}"><span class="dot"></span>${GOV[x.gov].name}<small>${who(x.owner)}</small></button>`).join("");
    const q = card === "debt" ? "من تريد أن يدفع لك 100؟" : card === "breaker" ? "أي محافظة تخطف؟" : card === "forced" && dealPick.step === 1 ? "أي منطقة من مناطقك تعطيه؟" : "أي منطقة تأخذ؟";
    body.innerHTML = `<h2>${D.title}</h2><p class="sub">${q}</p><div class="opts">${opts || "<p class='sub'>لا يوجد خيار متاح</p>"}</div><div class="menubtns"><button class="ghost" data-back>رجوع</button></div>`;
    return;
  }
  const L = game.rules.actionLimit, left = game.actsLeft(pi);
  body.innerHTML = `<h2>بطاقاتي <small class="num">(${pl.hand.length} من ${game.handMax()})</small></h2>
    <p class="sub">${myTurn ? `العب البطاقة، أو أودِعها لتأخذ قيمتها نقداً.${L ? ` كل بطاقة تُحسب فعلاً (باقي ${left}).` : ""}` : "تستطيع اللعب والإيداع في دورك فقط."}</p>
    <div class="hand">${pl.hand.length ? pl.hand.map((c) => { const ok = myTurn && game.canPlay(pi, c), bk = myTurn && game.canBank(pi, c); return `<div class="dcard d-${c}">${val(c)}<b>${DEALS[c].title}</b><p>${DEALS[c].text}</p><span class="btns">${c !== "no" && c !== "double" ? `<button class="bp" data-play="${c}" ${ok ? "" : "disabled"}>العب</button>` : ""}<button class="bk" data-bank="${c}" ${bk ? "" : "disabled"}>أودِع <span class="num">${fmt(DEALS[c].v)}</span></button></span></div>`; }).join("") : `<p class="sub">لا تملك بطاقات الآن.</p>`}</div>
    <h3 class="others">بطاقات اللاعبين</h3>
    <ul class="counts">${game.players.filter((q) => q.idx !== pi).map((q) => `<li style="--c:${PLAYER_COLORS[q.idx]}" class="${q.out ? "out" : ""}"><span class="tk">${icon(q.token, 22)}</span><span>${q.name}${q.ai ? " · كمبيوتر" : ""}</span><b class="num">🎴 ${q.out ? "—" : q.hand.length}</b></li>`).join("")}</ul>
    <div class="menubtns"><button class="ghost" data-close>إغلاق</button></div>`;
}
function sendDeal(msg) {
  const pi = handOwner(); dealPick = null; $("#deals").hidden = true;
  if (isGuest()) { NET.link.send(msg); return; }
  if (msg.t === "card") game.playCard(pi, msg.card, msg.args);
  if (msg.t === "bank") game.bankCard(pi, msg.card);
  refreshAll();
}
const playDeal = (card, args) => sendDeal({ t: "card", card, args });
$("#cardsbtn").addEventListener("click", () => { dealPick = null; renderDeals(); $("#deals").hidden = false; sfx("click"); });
$("#deals").addEventListener("click", (e) => {
  const T = (q) => e.target.closest(q);
  if (e.target === $("#deals") || T("[data-close]")) { $("#deals").hidden = true; dealPick = null; return; }
  if (T("[data-back]")) { dealPick = null; renderDeals(); return; }
  if (dealPick && dealPick.mode === "discard") {
    const b = T("[data-sel]");
    if (b) { const k = +b.dataset.sel, s = dealPick.sel, at = s.indexOf(k); if (at >= 0) s.splice(at, 1); else { s.push(k); if (s.length > dealPick.need) s.shift(); } renderDeals(); return; }
    if (T("[data-discard]") && dealPick.sel.length === dealPick.need) {
      const pi = handOwner(), cards = dealPick.sel.map((k) => game.players[pi].hand[k]);
      dealPick = null; $("#deals").hidden = true;
      if (isGuest()) NET.link.send({ t: "discard", cards }); else game.discard(pi, cards);
      endTurnClick(true);
    }
    return;
  }
  if (dealPick && dealPick.mode === "rent") {
    const g = T("[data-gov]"), to = T("[data-to]");
    if (g) { dealPick.gov = g.dataset.gov; renderDeals(); return; }
    if (to) { dealPick.to = to.dataset.to === "all" ? "all" : +to.dataset.to; renderDeals(); return; }
    if (T("[data-double]") && !T("[data-double]").disabled) { dealPick.double = !dealPick.double; renderDeals(); return; }
    if (T("[data-rent]")) playDeal("rent", { gov: dealPick.gov, to: dealPick.to, double: !!dealPick.double });
    return;
  }
  const bk = T("[data-bank]"); if (bk && !bk.disabled) { sendDeal({ t: "bank", card: bk.dataset.bank }); return; }
  const pb = T("[data-play]");
  if (pb && !pb.disabled) {
    const card = pb.dataset.play;
    if (card === "birthday") { playDeal(card, {}); return; }
    if (card === "rent") { dealPick = { mode: "rent", card, gov: null, to: "all", double: false }; renderDeals(); return; }
    dealPick = { card, step: 0, args: {} }; renderDeals(); return;
  }
  const o = T(".opt");
  if (o && dealPick) {
    const v = o.dataset.k === "to" ? +o.dataset.v : o.dataset.v; dealPick.args[o.dataset.k] = v;
    if (dealPick.card === "forced" && dealPick.step === 0) { dealPick.step = 1; renderDeals(); return; }
    playDeal(dealPick.card, dealPick.args);
  }
});
// the two cards drawn at the start of a turn
// the card just played, who played it, at whom, and what happened — shown on every screen
function showPlayed(d) {
  if (!game || !d || !DEALS[d.card]) return;
  const P = game.players, av = (i, big) => `<div class="pl${big ? " big" : ""}"><span class="av" style="--pc:${PLAYER_COLORS[i]}">${icon(P[i].token, big ? 30 : 22)}</span><b>${P[i].name}</b></div>`;
  const card = (c, cls = "") => `<div class="fc d-${c} ${cls}">${DEALS[c].v ? `<i class="val">${DEALS[c].v}</i>` : ""}<b>${DEALS[c].title}</b><span>${DEALS[c].text}</span></div>`;
  const targets = [...d.hit, ...d.blocked];
  let html = `<div class="row">${av(d.pi, true)}<span class="ar">←</span>${card(d.card)}${d.double ? card("double", "sm2") : ""}${targets.length ? `<span class="ar">←</span><div class="tg">${targets.map((i) => av(i, targets.length === 1)).join("")}</div>` : ""}</div>`;
  const name = (i) => P[i].name, title = DEALS[d.card].title;
  let msg = d.msg || `${name(d.pi)} لعب «${title}»`;
  if (d.blocked.length && !d.hit.length) msg = `${d.blocked.map(name).join(" و")} ردّ «${title}» بـ «لا شكراً» 🛡️`;
  html += `<div class="msg">${msg}${d.blocked.length && d.hit.length ? `<small>🛡️ ردّها بـ«لا شكراً»: ${d.blocked.map(name).join("، ")}</small>` : `<small>بطاقة ${title}</small>`}</div>`;
  if (d.blocked.length) html = html.replace('<div class="msg">', `<div class="nos">${d.blocked.map(() => card("no", "sm")).join("")}</div><div class="msg">`);
  const box = $("#played"); box.innerHTML = html; box.hidden = false;
  box.classList.remove("go"); void box.offsetWidth; box.classList.add("go");
  clearTimeout(showPlayed.t); showPlayed.t = setTimeout(() => { box.hidden = true; }, 3400);
}
function showEvent(e, round) {
  if (!e || !e.title) return;
  const box = $("#evbox");
  box.innerHTML = `<div class="evc"><div class="art" style="background-image:url(game/assets/events/${e.id}.jpg)"></div><div class="tx"><span class="rd">📢 الجولة ${round}</span><b>${e.title}</b>${e.text ? `<p>${e.text}</p>` : ""}</div></div>`;
  box.hidden = false; box.classList.remove("go", "out"); void box.offsetWidth; box.classList.add("go");
  sfx("deal");
  const close = () => { clearTimeout(showEvent.t); box.classList.add("out"); setTimeout(() => { box.hidden = true; }, 300); };
  box.onclick = close; clearTimeout(showEvent.t); showEvent.t = setTimeout(close, 4200);
}
function showDrawn(d) {
  sfx("deal");
  const box = $("#drawn"), mine = handOwner() === d.pi;
  if (!mine) return;
  box.innerHTML = d.cards.map((c, k) => `<div class="fc d-${c} r${k}">${val(c)}<b>${DEALS[c].title}</b><span>${DEALS[c].text}</span></div>`).join("") +
    `<div class="fmsg">🎴 سحبت بطاقتين — عندك الآن ${game.players[d.pi].hand.length} بطاقات</div>`;
  box.hidden = false; box.classList.remove("go"); void box.offsetWidth; box.classList.add("go");
  clearTimeout(showDrawn.t); showDrawn.t = setTimeout(() => { box.hidden = true; }, 2600);
}
$("#mCancel").onclick = () => { $("#gmenu").hidden = true; };
$("#mExit").onclick = () => {
  if (!confirmExit) { confirmExit = true; $("#mExit").textContent = "اضغط مرة ثانية للتأكيد"; return; }
  $("#gmenu").hidden = true;
  if (isGuest()) {
    NET.link.send({ t: "resign" });
    setTimeout(() => { try { NET.link.close(); } catch (_) {} location.href = location.pathname; }, 400);
    return;
  }
  endGameNow();
};
// end immediately, even mid-turn: close any open auction / pending answers first
function endGameNow() {
  if (!game || game.winner) return;
  if (auctionHuman) { const r = auctionHuman; auctionHuman = null; r({ type: "pass" }); }
  for (const k of Object.keys(pending)) pending[k].done(pending[k].fallback);
  game.auction = null; $("#auction").hidden = true; $("#ask").hidden = true; $("#cardm").hidden = true;
  game.endNow(); refreshAll();
}
function doResign(seat) {
  const turnBefore = game.turn;
  if (!game.resign(seat)) return;
  selected = null;
  if (!game.winner && game.turn !== turnBefore) afterTurn(); else refreshAll();
}

function addLog(msg) {
  const li = document.createElement("li"); li.textContent = msg;
  $("#log ul").prepend(li); while ($("#log ul").children.length > 60) $("#log ul").lastChild.remove();
  if (!$("#pick").hidden) return;            // no toast on top of the draw box
  $("#toast").textContent = msg; $("#toast").classList.add("show");
  clearTimeout(addLog.t); addLog.t = setTimeout(() => $("#toast").classList.remove("show"), 2600);
}
function refreshAll() { renderHUD(); renderPanel(); highlight(); scheduleSync(); if (!$("#deals").hidden && !dealPick) renderDeals(); }

async function afterTurn() {
  refreshAll();
  const pl = game.cur();
  if (follow) flyTo(game.P(pl.pos).world, pl.ai ? null : 45);
  if (pl.ai && !game.winner) runAI();
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let aiRunning = false;
async function runAI() {
  if (aiRunning) return; aiRunning = true;
  busy = true;
  await wait(700);
  let guard = 0;
  while (!game.winner && guard++ < 12) {
    const a = game.aiStep(); if (!a) break;
    if (a.type === "roll") { await doRoll(true); busy = true; }
    else if (a.type === "card") { game.playCard(game.turn, a.card, a.args); await wait(900); }
    else if (a.type === "bank") { game.bankCard(game.turn, a.card); await wait(500); }
    else { showView(a.id, a.type); if (isHost()) NET.link.broadcast({ t: "view", id: a.id, act: a.type, seat: game.turn }); await wait(700);
      if (a.type === "build") game.build(a.id, randomModel(game.P(a.id).level + 1)); else game[a.type](a.id); if (follow) flyTo(game.P(a.id).world); await wait(650); }
    refreshAll();
  }
  const pend = !game.winner && game.pendingAuction(); if (pend) await runAuction(pend);
  busy = false; aiRunning = false;
  if (!game.winner) { game.endTurn(); afterTurn(); }
}

// ---------------------------------------------------------------- setup
const setupRows = $("#setup-rows");   // (legacy, unused)
const NAME_TOKEN = {};
// your character + the characters who play with you (each one a computer player or a friend on this device)
const setup = { me: "falcon", opp: [{ k: "muhandisa", ai: true }] };
const chCell = (k, extra = "") => `<span class="ch-pic">${icon(k, 84)}</span><span class="ch-nm">${TOKENS[k]}</span>${extra}`;
function renderSetup() {
  $("#meAv").innerHTML = icon(setup.me, 84); $("#meAv").style.setProperty("--c", PLAYER_COLORS[0]); $("#meName").textContent = TOKENS[setup.me];
  setup.opp = setup.opp.filter((o) => o.k !== setup.me);
  $("#oppGrid").innerHTML = Object.keys(TOKENS).filter((k) => k !== setup.me).map((k, n) => {
    const i = setup.opp.findIndex((o) => o.k === k), o = setup.opp[i];
    return `<button type="button" class="ch${o ? " on" : ""}" data-k="${k}" style="--c:${o ? PLAYER_COLORS[i + 1] : "#fff"};--d:${n * 25}ms" aria-pressed="${!!o}">${chCell(k, o ? `<span class="ch-ty" data-ty>${o.ai ? "كمبيوتر" : "صديق"}</span>` : "")}</button>`;
  }).join("");
  if (!$("#m-local").hidden) $("#start").disabled = !setup.opp.length;
}
$("#oppGrid").onclick = (e) => {
  const b = e.target.closest(".ch"); if (!b) return;
  const k = b.dataset.k, i = setup.opp.findIndex((o) => o.k === k);
  if (i >= 0 && e.target.closest("[data-ty]")) setup.opp[i].ai = !setup.opp[i].ai;   // tap the tag: computer ⇄ friend
  else if (i >= 0) setup.opp.splice(i, 1);
  else if (setup.opp.length < 5) setup.opp.push({ k, ai: true });
  sfx("click"); renderSetup();
};
$("#start").onclick = () => {
  if (mode === "host") { startOnline(); return; }
  const players = [{ name: TOKENS[setup.me], ai: false, token: setup.me }, ...setup.opp.map((o) => ({ name: TOKENS[o.k], ai: o.ai, token: o.k }))];
  startGame(players, +$("#rounds").value);
};

function startGame(players, rounds, rules = readRules()) {
  game = new Game(data, players, { rounds, rules });
  $("#chatbtn").hidden = !NET;
  quiet = true; for (const id of Object.keys(meshes)) { refreshOwner(id); refreshBuilding(id); } quiet = false;
  game.on((type, d) => {
    if (type === "log") { addLog(d); if (isHost()) NET.link.broadcast({ t: "log", msg: d }); }
    scheduleSync();
    if (type === "own") refreshOwner(d.id);
    if (type === "build") refreshBuilding(d.id);
    if (type === "win") showWin(d);
    if (type === "deal") sfx("deal");
    if (type === "bank") sfx("coin");
    if (type === "draw") showDrawn(d);
    if (isHost() && type === "draw") NET.link.broadcast({ t: "drawn", pi: d.pi, cards: d.cards });
    if (isHost() && type === "bank") NET.link.broadcast({ t: "sfx", name: "coin" });
    if (type === "dealBlock") sfx("block");
    if (isHost() && (type === "deal" || type === "dealBlock" || type === "dealPlay")) NET.link.broadcast({ t: "sfx", name: type === "deal" ? "deal" : type === "dealBlock" ? "block" : "card" });
    if (type === "dealPlay") sfx("card");
    if (type === "dealDone") { showPlayed(d); if (isHost()) NET.link.broadcast({ t: "played", ...d }); }
  });
  $("#log ul").innerHTML = ""; game.log.forEach((l) => addLog(l.msg)); lastRoll = null;
  placeTokens();
  $("#setup").hidden = true; $("#hud").hidden = false; if (!tourSeen()) setTimeout(startTour, 1800);
  selected = null;
  afterTurn();
}
function showWin(w) {
  const r = game.ranking(); sfx("win");
  clearTimeout(showEvent.t); $("#evbox").hidden = true;
  $("#win").hidden = false;
  const conf = Array.from({ length: 36 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${(i % 7) * 0.35}s;--t:${2.6 + (i % 5) * 0.4}s;--c:${["#ffd23f", "#ff5d73", "#3fd0c9", "#fff", "#ff8a4c"][i % 5]}"></i>`).join("");
  $("#win .body").innerHTML = `<div class="wtop"><div class="conf">${conf}</div><div class="wav" style="--c:${PLAYER_COLORS[w.player.idx]}"><span class="crown">👑</span>${icon(w.player.token, 120)}</div><h2>${w.player.name}</h2><p>${w.reason}</p></div><p class="sub">الترتيب حسب الثروة = النقد + قيمة الأراضي والمباني</p><ol>${r.map((x, k) => `<li style="--c:${PLAYER_COLORS[x.p.idx]}"><span class="rk">${k + 1}</span>${icon(x.p.token, 28)}${x.p.name}${x.p.resigned || x.w < 0 ? `<b>${x.p.resigned ? "انسحب" : "مفلس"}</b>` : `<span class="brk"><span class="num">${fmt(x.p.cash)}</span> نقد + <span class="num">${fmt(x.w - x.p.cash)}</span> أصول</span><b class="num">${fmt(x.w)}</b>`}</li>`).join("")}</ol>`;
}
$("#again").onclick = () => { if (NET) { location.href = location.pathname; return; } $("#win").hidden = true; $("#setup").hidden = false; $("#hud").hidden = true; };


// ---------------------------------------------------------------- online: host side
function snapshot() {
  return { t: "state", busy, turn: game.turn, round: game.round, rounds: game.rounds, event: game.event,
    auction: game.auction ? { ...game.auction, active: [...game.auction.active] } : null,
    winner: game.winner ? { p: game.winner.player.idx, reason: game.winner.reason } : null,
    players: game.players.map((p) => ({ name: p.name, token: p.token, ai: p.ai, remote: !!p.remote, cash: p.cash, pos: p.pos, rolled: p.rolled, skip: p.skip, out: p.out, landed: p.landed, hand: [...(p.hand || [])], acts: p.acts || 0 })),
    plots: game.ids.map((id) => { const p = game.plots[id]; return [id, p.owner, p.level, p.mortgaged ? 1 : 0, p.price, p.model || null]; }) };
}
let syncT = null;
function scheduleSync() {
  if (!isHost() || !game || syncT) return;
  syncT = setTimeout(() => { syncT = null; NET.link.broadcast(snapshot()); }, 40);
}
const hostQueue = [], ACTS = new Set(["buy", "build", "takeover", "mortgage", "unmortgage", "sellBuilding", "auction"]);
function onGuestMsg(peer, m) {
  if (!game) { lobbyMsg(peer, m); return; }
  const seat = game.players.findIndex((p) => p.remote === peer); if (seat < 0) return;
  if (m.t === "chat") { const text = String(m.text || "").slice(0, 200); showChat(seat, text); NET.link.broadcast({ t: "chat", seat, text }); return; }
  if (m.t === "view") { if (seat === game.turn && game.P(m.id)) { const act = typeof m.act === "string" ? m.act : null; showView(m.id, act); NET.link.broadcast({ t: "view", id: m.id, act, seat }); } return; }
  if (m.t === "bid" || m.t === "tradeReply") {
    const w = pending[m.t === "bid" ? "bid" : "ask"];
    if (w && w.seat === seat) w.done(m.t === "bid" ? m.a : !!m.yes);
    return;
  }
  hostQueue.push([seat, m]); drainQueue();
}
function hostResign(seat) { if (!game.winner) doResign(seat); }
function drainQueue() {
  while (!busy && hostQueue.length) {
    const [seat, m] = hostQueue.shift();
    if (m.t === "resign") { hostResign(seat); continue; }
    if (game.winner || game.turn !== seat) continue;
    const pl = game.cur();
    if (m.t === "roll" && !pl.rolled) doRoll(false);
    else if (m.t === "end" && pl.rolled) endTurnFlow();
    else if (m.t === "act" && ACTS.has(m.type) && (m.type !== "auction" || m.id === pl.landed)) doAction(m.type, m.id, m.model);
    else if (m.t === "trade" && m.o && m.o.from === seat) processTrade(m.o);
    else if (m.t === "card" && typeof m.card === "string") { game.playCard(seat, m.card, m.args || {}); refreshAll(); }
    else if (m.t === "bank" && typeof m.card === "string") { game.bankCard(seat, m.card); refreshAll(); }
    else if (m.t === "discard" && Array.isArray(m.cards)) { game.discard(seat, m.cards.filter((c) => typeof c === "string").slice(0, 20)); refreshAll(); }
  }
}
setInterval(() => {
  if (!isHost() || !game || game.winner) return;
  drainQueue();
  if (!busy && !aiRunning && game.cur().ai) runAI();            // e.g. a player who dropped mid-turn
}, 200);
function onGuestLeave(peer) {
  if (!game) { const i = NET.seats.findIndex((s) => s.remote === peer); if (i > 0) NET.seats.splice(i, 1); renderSeats(); return; }
  const p = game.players.find((q) => q.remote === peer); if (!p) return;
  p.remote = null; p.ai = true;
  game.say(`📴 انقطع اتصال ${p.name} — الكمبيوتر يكمل عنه.`);
  for (const k of Object.keys(pending)) if (pending[k].seat === p.idx) pending[k].done(pending[k].fallback);
  refreshAll();
}

// lobby (host)
function freeToken(want) {
  const used = NET.seats.map((s) => s.token), keys = Object.keys(TOKENS);
  return !used.includes(want) && keys.includes(want) ? want : keys.find((k) => !used.includes(k)) || keys[0];
}
function lobbyMsg(peer, m) {
  if (m.t !== "hello") return;
  if (NET.seats.length >= 6) { NET.link.send(peer, { t: "full" }); return; }
  NET.seats.push({ name: String(m.name || "لاعب").slice(0, 14), token: freeToken(m.token), ai: false, remote: peer });
  renderSeats();
}
function seatsHTML(seats, me, removable) {
  return seats.map((s, i) => `<div class="seat" style="--c:${PLAYER_COLORS[i]}">${icon(s.token, 30)}<span class="dot"></span>${s.name}${i === me ? " (أنت)" : ""}
    <small>${i === 0 ? "المضيف" : s.ai ? "🤖 كمبيوتر" : "📶 متصل"}</small>${removable && i > 0 ? `<button class="rm" data-i="${i}" aria-label="حذف">✕</button>` : ""}</div>`).join("");
}
function renderSeats() {
  $("#hSeats").innerHTML = seatsHTML(NET.seats, 0, true);
  $("#hSeats").querySelectorAll(".rm").forEach((b) => b.onclick = () => {
    const s = NET.seats[+b.dataset.i]; if (s.remote) NET.link.send(s.remote, { t: "kick" });
    NET.seats.splice(+b.dataset.i, 1); renderSeats();
  });
  $("#start").disabled = NET.seats.length < 2;
  $("#hStatus").textContent = NET.seats.length < 2 ? "بانتظار انضمام لاعب واحد على الأقل…" : `${NET.seats.length} لاعبين جاهزين — اضغط «ابدأ اللعب».`;
  NET.seats.forEach((s, i) => { if (s.remote) NET.link.send(s.remote, { t: "lobby", seats: NET.seats.map((q) => ({ name: q.name, token: q.token, ai: q.ai })), you: i }); });
}
async function createRoom() {
  const st = $("#hStatus"); st.classList.remove("err"); st.textContent = "جاري إنشاء رمز الدعوة…"; $("#hCreate").disabled = true;
  try {
    const link = await hostRoom({ onJoin: () => {}, onMsg: onGuestMsg, onLeave: onGuestLeave });
    const me = meRow("#m-host");
    NET = { role: "host", link, seats: [{ name: me.name, token: me.token, ai: false, remote: null }] };
    $("#hCreate").hidden = true; $("#m-host .me-row").hidden = true; $("#hRoom").hidden = false;
    $("#hCode").textContent = link.code;
    document.querySelectorAll(".tabs button").forEach((b) => b.disabled = b.dataset.mode !== "host");
    renderSeats();
  } catch (e) { st.classList.add("err"); st.textContent = e.message || String(e); $("#hCreate").disabled = false; }
}
function startOnline() {
  if (!NET || NET.seats.length < 2) return;
  const seats = NET.seats.map((s) => ({ ...s }));
  startGame(seats.map((s) => ({ name: s.name, token: s.token, ai: s.ai, remote: s.remote })), +$("#rounds").value, readRules());
  const pub = seats.map((s) => ({ name: s.name, token: s.token, ai: s.ai }));
  seats.forEach((s, i) => { if (s.remote) NET.link.send(s.remote, { t: "start", seat: i, rounds: game.rounds, rules: game.rules, players: pub, state: snapshot() }); });
}

// ---------------------------------------------------------------- online: guest side
async function joinGame() {
  const code = $("#jCode").value.trim().toUpperCase(), st = $("#jStatus");
  st.classList.remove("err");
  if (code.length !== 4) { st.classList.add("err"); st.textContent = "أدخل رمز الدعوة المكوّن من 4 خانات."; return; }
  st.textContent = "جاري الاتصال باللعبة…"; $("#jGo").disabled = true;
  try {
    const link = await joinRoom(code, { onMsg: onHostMsg, onClose: () => { $("#netlostMsg").textContent = "انقطع الاتصال بالمضيف."; $("#netlost").hidden = false; } });
    NET = { role: "guest", link, seat: null };
    const me = meRow("#m-join"); link.send({ t: "hello", name: me.name, token: me.token });
    st.textContent = `✅ انضممت للعبة ${code} — بانتظار المضيف ليبدأ اللعب…`;
    $("#jGo").hidden = true; $("#jCode").hidden = true; $("#m-join .me-row").hidden = true;
    document.querySelectorAll(".tabs button").forEach((b) => b.disabled = b.dataset.mode !== "join");
  } catch (e) { st.classList.add("err"); st.textContent = e.message || String(e); $("#jGo").disabled = false; }
}
function onHostMsg(m) {
  if (m.t === "lobby") { $("#jSeats").innerHTML = seatsHTML(m.seats, m.you, false); }
  else if (m.t === "full") { $("#jStatus").classList.add("err"); $("#jStatus").textContent = "اللعبة ممتلئة (6 لاعبين)."; }
  else if (m.t === "kick") { $("#netlostMsg").textContent = "أخرجك المضيف من اللعبة."; $("#netlost").hidden = false; }
  else if (m.t === "start") startGuest(m);
  else if (m.t === "state") { if (game && NET.seat != null) applyState(m); }
  else if (m.t === "log") addLog(m.msg);
  else if (m.t === "chat") showChat(m.seat, m.text);
  else if (m.t === "sfx") sfx(m.name);
  else if (m.t === "drawn") showDrawn(m);
  else if (m.t === "view") showView(m.id, m.act);
  else if (m.t === "played") showPlayed(m);
  else if (m.t === "fx") fxChain = fxChain.then(() => playFx(m)).catch(() => {});
  else if (m.t === "ask") showAsk(m.o, (yes) => NET.link.send({ t: "tradeReply", yes }));
}
function startGuest(m) {
  NET.seat = m.seat;
  game = new Game(data, m.players.map((p) => ({ ...p })), { rounds: m.rounds, rules: m.rules });
  $("#chatbtn").hidden = false;
  quiet = true; for (const id of Object.keys(meshes)) { refreshOwner(id); refreshBuilding(id); } quiet = false;
  $("#log ul").innerHTML = ""; lastRoll = null; fxChain = Promise.resolve(); fxRunning = 0;
  placeTokens();
  $("#setup").hidden = true; $("#hud").hidden = false; if (!tourSeen()) setTimeout(startTour, 1800); selected = null;
  applyState(m.state);
  flyTo(game.P(game.players[NET.seat].pos).world, 45);
  addLog(`🎮 بدأت اللعبة — أنت ${game.players[NET.seat].name}.`);
}
function applyState(s) {
  const prevTurn = game.turn;
  hostBusy = s.busy;
  game.turn = s.turn; game.round = s.round; game.rounds = s.rounds; game.event = s.event; game.auction = s.auction;
  s.players.forEach((q, i) => Object.assign(game.players[i], q));
  for (const [id, owner, level, mort, price, model] of s.plots) {
    const p = game.P(id), oc = p.owner !== owner || !!p.mortgaged !== !!mort, bc = oc || p.level !== level || (p.model || null) !== (model || null);
    p.owner = owner; p.level = level; p.mortgaged = !!mort; p.price = price; p.model = model || null;
    if (oc) refreshOwner(id); if (bc) refreshBuilding(id);
  }
  if (s.auction) { $("#auction").hidden = false; renderAuction(); } else $("#auction").hidden = true;
  if (s.winner && !game.winner) { game.winner = { player: game.players[s.winner.p], reason: s.winner.reason }; showWin(game.winner); }
  if (prevTurn !== s.turn) { selected = null; if (follow) flyTo(game.P(game.cur().pos).world, isHuman() ? 45 : null); }
  syncTokens(); refreshAll();
}
async function playFx(f) {
  fxRunning++; renderHUD();
  try {
    if (f.fx === "roll") {
      lastRoll = { p: f.pi, target: f.target }; selected = null; renderPanel();
      await drawNames(f.cands, f.target, f.pi, f.fast);
      animateMove.fast = f.fast; await animatePath(f.pi, f.path); animateMove.fast = false;
    } else if (f.fx === "card") await showCard(f.card, f.pi !== NET.seat);
    else if (f.fx === "move") await animateMove(f.pi, f.from, f.to);
  } finally {
    fxRunning--; syncTokens(); refreshAll();
    if (f.fx === "roll" && f.pi === NET.seat) select(f.target);
  }
}
function syncTokens() {
  if (fxRunning || !tokens.length) return;
  game.players.forEach((pl, i) => {
    const t = tokens[i]; if (!t) return;
    const want = tokenSpot(i, pl.pos);
    if (t.position.distanceTo(want) > 0.05) { t.position.copy(want); t.scale.setScalar(Math.min(1, Math.max(0.8, game.P(pl.pos).size / 3))); }
  });
}

// ---------------------------------------------------------------- setup screen: modes
let mode = "local";
function meRow(sel) { const r = $(sel + " .me-row"), token = r.querySelector(".tok").value; return { name: r.querySelector(".nm").value.trim() || TOKENS[token], token }; }
function fillMeRow(sel, tk) {
  const r = $(sel + " .me-row"), s = r.querySelector(".tok");
  s.innerHTML = Object.keys(TOKENS).map((k) => `<option value="${k}" ${k === tk ? "selected" : ""}>${TOKENS[k]}</option>`).join("");
  const ic = () => { r.querySelector(".tokic").innerHTML = icon(s.value, 36); r.querySelector(".nm").placeholder = TOKENS[s.value]; }; s.onchange = ic; ic();
}
fillMeRow("#m-host", "falcon"); fillMeRow("#m-join", "dhow");

// ---------------------------------------------------------------- character picker ("اختر شخصيتك")
function openCharPick(current, onPick) {
  const box = $("#charpick"), grid = box.querySelector(".cp-grid");
  let pick = current;
  grid.innerHTML = Object.keys(TOKENS).map((k, i) => `<button type="button" role="option" class="ch${k === pick ? " on" : ""}" data-k="${k}" style="--c:${PLAYER_COLORS[0]};--d:${i * 30}ms" aria-selected="${k === pick}">${chCell(k)}</button>`).join("");
  grid.onclick = (e) => { const b = e.target.closest(".ch"); if (!b) return; pick = b.dataset.k; sfx("click"); grid.querySelectorAll(".ch").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b); }); };
  box.querySelector(".cp-go").onclick = () => { box.hidden = true; if (pick) onPick(pick); };
  box.hidden = false;
}
function setTok(sel, k) { if (!sel || sel.value === k) return; sel.value = k; sel.dispatchEvent(new Event("change")); }
function pickMine() { openCharPick(setup.me, (k) => { setup.me = k; renderSetup(); setTok($("#m-host .tok"), k); setTok($("#m-join .tok"), k); }); }
const firstPick = pickMine;   // at the start, right after the splash
$("#meAv").onclick = $("#meChange").onclick = pickMine;
document.querySelectorAll(".me-row .tokic").forEach((ic) => ic.onclick = () => { const sel = ic.parentElement.querySelector(".tok"); openCharPick(sel.value, (k) => setTok(sel, k)); });
document.querySelectorAll("[data-go]").forEach((b) => b.onclick = () => setMode(b.dataset.go));
$("#rulesBtn").onclick = () => { $("#rulesSheet").hidden = false; sfx("click"); };
$("#rulesSheet").onclick = (e) => { if (e.target.id === "rulesSheet" || e.target.closest("[data-close]")) $("#rulesSheet").hidden = true; };
function setMode(m) {
  mode = m;
  document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.mode === m));
  $("#m-local").hidden = m !== "local"; $("#m-host").hidden = m !== "host"; $("#m-join").hidden = m !== "join";
  $("#start").hidden = m === "join"; $("#rounds").closest("label").hidden = m === "join";
  $("#start").disabled = m === "host" ? !(NET && NET.seats && NET.seats.length >= 2) : !setup.opp.length;
  document.querySelectorAll(".foot-row [data-go]").forEach((b) => b.hidden = m !== "local");
}
renderSetup();
document.querySelectorAll(".tabs button").forEach((b) => b.onclick = () => { if (!b.disabled) setMode(b.dataset.mode); });
$("#hCreate").onclick = createRoom;
$("#hAddAI").onclick = () => {
  if (NET.seats.length >= 6) return;
  const names = ["بو فهد", "أم سالم", "التاجر", "بو ناصر", "أم خالد"], used = NET.seats.map((s) => s.name);
  const nm = names.find((n) => !used.includes(n)) || "كمبيوتر", pref = NAME_TOKEN[nm];
  NET.seats.push({ name: nm, token: pref && !NET.seats.some((s) => s.token === pref) ? pref : freeToken(""), ai: true, remote: null }); renderSeats();
};
// preload the picture so sharing stays inside the tap (Safari requires it)
let shareFile = null;
fetch("game/assets/invite2.jpg").then((r) => r.blob()).then((b) => { shareFile = new File([b], "Tycoon.jpg", { type: "image/jpeg" }); }).catch(() => {});
$("#hShare").onclick = async () => {
  const th = document.body.classList.contains("t-clay") ? "&theme=clay" : document.body.classList.contains("t-glass") ? "" : "&theme=classic";
  const url = `${location.origin}${location.pathname}?room=${NET.link.code}&v=${window.DIRA_BUILD || ""}${th}`;
  const text = window.diraLang === "en" ? `I dare you to beat me at Tycoon 😏 — come in if you dare!\nInvite code: ${NET.link.code}` : `أتحداك تهزمني في Tycoon 😏، تجرأ وادخل!\nرمز الدعوة: ${NET.link.code}`;
  try {
    if (navigator.share) {
      // attach the game picture when the device can share files (iPhone/Android), else share the link (its preview shows the picture)
      const files = shareFile && navigator.canShare && navigator.canShare({ files: [shareFile] }) ? [shareFile] : null;
      await navigator.share(files ? { title: "Tycoon", text: `${text}\n${url}`, files } : { title: "Tycoon", text, url });
    } else { await navigator.clipboard.writeText(url); $("#hShare").textContent = "✅ نُسخ الرابط"; }
  }
  catch (_) { prompt(window.diraLang === "en" ? "Copy the invite link:" : "انسخ رابط الدعوة:", url); }
};
$("#jGo").onclick = joinGame;
$("#jCode").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
{ const q = new URLSearchParams(location.search).get("room"); if (q) { $("#jCode").value = q.toUpperCase().slice(0, 4); setMode("join"); } }

// ---------------------------------------------------------------- loop
function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;   // the canvas can reach below the window on iPhone home-screen apps
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
const v = new THREE.Vector3();
function loop(now) {
  updateFly(now); controls.update(); BILL.value.setFromMatrixColumn(camera.matrixWorld, 0);
  const dist = camera.position.distanceTo(controls.target);
  for (const p of data.plots) {
    const s = labels[p.id];
    const d = camera.position.distanceTo(v.copy(p.world));
    const show = p.size / d > 0.075 || (selected === p.id);
    s.visible = show;
    if (show) { const h = Math.max(0.34, d * 0.0165); s.scale.set(h * s.userData.aspect, h, 1); s.position.y = 1.2 + h * 0.6; }   // constant on-screen size, like a map app
  }
  bldGroup.traverse((o) => { if (o.userData.spin === "z") o.rotation.z = now / 500; else if (o.userData.spin) o.rotation.y = now / 700; });
  tokens.forEach((t, i) => { if (game && i === game.turn) t.userData.ring.rotation.z = now / 500; t.userData.pin.position.y = (t.userData.pinY || 2.5) + Math.sin(now / 350 + i) * 0.2; if (t.userData.face) { const f = t.userData.face, dx = camera.position.x - t.position.x, dz = camera.position.z - t.position.z; f.rotation.y = Math.atan2(dx, dz) - t.rotation.y; if (t.userData.lean) f.rotation.x = -Math.min(0.85, Math.max(0, Math.atan2(camera.position.y - t.position.y, Math.hypot(dx, dz)) * 0.8 - 0.1)); } t.userData.pin.rotation.y = now / 600; });
  { const tx = sun.shadow.camera.right * 2 / sun.shadow.mapSize.x, sx = Math.round(controls.target.x / tx) * tx, sz = Math.round(controls.target.z / tx) * tx;   // snap to shadow texels: no shimmering edges
    sun.target.position.set(sx, controls.target.y, sz); sun.position.copy(sun.target.position).add(SUN_OFF); sun.target.updateMatrixWorld(); }
  const sh = Math.min(150, Math.max(30, dist * 0.55)); const sc = sun.shadow.camera;
  if (Math.abs(sc.right - sh) > 2) { sc.left = -sh; sc.right = sh; sc.top = sh; sc.bottom = -sh; sc.updateProjectionMatrix(); }
  if (boats) boats.update(now / 1000);
  if (waterU) waterU.uTime.value = now / 1000;
  for (const gem of emblems) { gem.rotation.y = now / 600; gem.position.y = gem.userData.baseY + Math.sin(now / 400) * 0.15; }
  for (const f of Object.values(flags)) if (f) f.userData.cloth.rotation.y = Math.sin(now / 300 + f.position.x) * 0.25;
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// keep floating boxes clear of the top and bottom bars
{
  const root = document.documentElement;
  const ro = new ResizeObserver(() => {
    const top = document.querySelector(".top"), bar = document.querySelector(".bar");
    if (top) root.style.setProperty("--topH", Math.ceil(top.getBoundingClientRect().bottom) + "px");
    if (bar) root.style.setProperty("--barH", Math.ceil(innerHeight - bar.getBoundingClientRect().top) + "px");
  });
  ro.observe(document.querySelector(".top")); ro.observe(document.querySelector(".bar")); ro.observe(document.body);
}

// debugging/test hook
window.dira = { get game() { return game; }, get net() { return NET; }, select, doAction, scene, renderer, camera, controls, get tokens() { return tokens; } };

// ---------------------------------------------------------------- boot
const progress = (p) => window.diraProgress && window.diraProgress(p);
const nextFrame = () => new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 60); });
(async () => {
  progress(14);
  data = await (await fetch("map/plots.json?v=89")).json(); progress(18);
  try { data.net = await (await fetch("map/roads.json?v=89")).json(); } catch (e) { console.warn("roads.json missing", e); }
  W = data.width; H = data.height;
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("map image")); i.src = "map/kuwait_base.png"; });
  progress(24); initMaterials();
  try { await loadModels("game/assets/kenney/", (f) => progress(24 + f * 52)); } catch (e) { console.warn("models not loaded, using simple shapes", e); }
  // the building catalogue loads in the background; lots already built switch to their chosen shapes when it arrives
  loadCatalog().then(() => { if (game) for (const id of Object.keys(buildings)) if (buildings[id] && game.P(id).model) refreshBuilding(id); }).catch(() => {});
  realSand = realSandTexture(MOBILE ? 512 : 1024); realSand.map.repeat.set(0.08, 0.08); realSand.normal.repeat.set(0.08, 0.08);
  sideMat = new THREE.MeshStandardMaterial({ color: "#cdb083", roughness: 1 });
  progress(78); await nextFrame();
  const mask = new Mask(img, W, H);
  const gt = groundTexture(mask);
  const groundMat = new THREE.MeshStandardMaterial({ map: gt.map, roughness: 0.9, metalness: 0.05 });
  waterU = applyWater(groundMat, gt.water);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(W * S, H * S), groundMat);
  base.rotation.x = -Math.PI / 2; base.position.y = -0.02; base.receiveShadow = true; scene.add(base);
  progress(84); await nextFrame();
  buildPlots(); progress(90); await nextFrame();
  scene.add(buildScenery(data, mask, toWorld, S, MOBILE ? 0.55 : 1, (p) => p.type === "حكومي" || p.type === "تعليمي" || p.state));
  boats = makeBoats(mask, toWorld); scene.add(boats.group);
  scene.add(makeMarinas(data, mask, toWorld));
  progress(97); await nextFrame();
  resize(); requestAnimationFrame(loop);
  progress(100); await new Promise((r) => setTimeout(r, 350));
  $("#loading").hidden = true; $("#setup").hidden = false; window.diraReady = true;
})().catch((e) => { $("#loading").textContent = "تعذر تحميل اللعبة: " + e.message; });

// ---------------------------------------------------------------- splash
{
  const sp = document.getElementById("splash");
  const vid = sp.querySelector(".sp-vid");
  if (vid) { const on = () => { if (vid.currentTime > 0) vid.classList.add("on"); }; vid.addEventListener("timeupdate", on); on(); vid.play?.().catch(() => {}); }
  const go = () => { if (go.done) return; go.done = true; unlockAudio(); firstPick(); sp.classList.add("hide"); document.documentElement.classList.remove("splashing"); setTimeout(() => { if (vid) { vid.pause(); vid.removeAttribute("src"); vid.load(); } sp.remove(); }, 400); };
  document.getElementById("spGo").addEventListener("click", go);
  sp.addEventListener("click", (e) => { if (e.target === sp) go(); });
  addEventListener("keydown", function k(e) { if (e.key === "Enter" || e.key === " ") { go(); removeEventListener("keydown", k); } });
}
// test hook (only with ?dbg in the URL)
if (/[?&]dbg\b/.test(location.search)) window.__tycoon = { scene, renderer, refreshOwner, get game() { return game; }, showWin, showEvent, runAuction, refreshBuilding, openPicker, select, refreshAll, camera, controls, get data() { return data; } };
