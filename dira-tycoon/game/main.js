import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { Game, GOV, LEVELS, CFG } from "./logic.js";

const $ = (s) => document.querySelector(s);
const PLAYER_COLORS = ["#e63946", "#1d8cf8", "#f4a100", "#2ec4b6", "#9b5de5", "#ff6fb5"];
const S = 0.1;                    // map pixels -> world units
let W = 2464, H = 2360;
const toWorld = (x, y) => [x * S - (W * S) / 2, y * S - (H * S) / 2];

// ---------------------------------------------------------------- scene
const canvas = $("#scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "default" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
// Warm architectural visualization with improved color, reflections and ambient depth.
scene.background = new THREE.Color("#b1d9e1");
scene.fog = new THREE.Fog("#b1d9e1", 285, 580);
const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 2000);
camera.position.set(40, 150, 150);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(40, 0, 0);
controls.enableDamping = true;
controls.screenSpacePanning = false;
controls.maxPolarAngle = 1.25;
controls.minDistance = 6; controls.maxDistance = 330;
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };

scene.add(new THREE.HemisphereLight("#fff3db", "#38627b", 1.65));
const sun = new THREE.DirectionalLight("#fff1d6", 2.2);
sun.position.set(-120, 200, -60);
sun.shadow.bias = -0.00015;
sun.shadow.normalBias = 0.025;
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -150, right: 150, top: 150, bottom: -150, near: 10, far: 500 });
scene.add(sun);

// sea (large) + base image (neighbouring land and coastline)
const sea = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: "#1f86ad", roughness: 0.35, metalness: 0.1 }));
sea.rotation.x = -Math.PI / 2; sea.position.y = -0.25; sea.receiveShadow = true;
scene.add(sea);

const plotGroup = new THREE.Group(), bldGroup = new THREE.Group(), tokenGroup = new THREE.Group(), labelGroup = new THREE.Group();
scene.add(plotGroup, bldGroup, tokenGroup, labelGroup);

// ---------------------------------------------------------------- state
let data, game, meshes = {}, outlines = {}, buildings = {}, labels = {}, tokens = [], selected = null, busy = false;
const tmpColor = new THREE.Color();

function govTint(gov) { return new THREE.Color(GOV[gov].color).lerp(new THREE.Color("#efe2c4"), 0.55); }

function buildPlots() {
  for (const p of data.plots) {
    const shapes = p.polys.map((poly) => new THREE.Shape(poly.map(([x, y]) => { const [wx, wz] = toWorld(x, y); return new THREE.Vector2(wx, -wz); })));
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: 0.6, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: govTint(p.gov), roughness: 0.9, metalness: 0 });
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true; m.userData.id = p.id;
    plotGroup.add(m); meshes[p.id] = m;
    // top outline
    const g = new THREE.Group();
    for (const poly of p.polys) {
      const pts = poly.map(([x, y]) => { const [wx, wz] = toWorld(x, y); return new THREE.Vector3(wx, 0.62, wz); });
      pts.push(pts[0].clone());
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55 })));
    }
    plotGroup.add(g); outlines[p.id] = g;
    const [ax, az] = toWorld(...p.anchor);
    p.world = new THREE.Vector3(ax, 0.6, az);
    p.size = Math.sqrt(p.area) * S;
    labels[p.id] = makeLabel(p.name);
    labels[p.id].position.set(ax, 2.2, az);
    labelGroup.add(labels[p.id]);
  }
  addLandmarks();
}

function makeLabel(text) {
  const c = document.createElement("canvas"); const ctx = c.getContext("2d");
  const font = "700 44px Tajawal, 'Segoe UI', Tahoma, sans-serif";
  ctx.font = font; const w = Math.ceil(ctx.measureText(text).width) + 36;
  c.width = w; c.height = 64; ctx.font = font; ctx.direction = "rtl";
  ctx.fillStyle = "rgba(255,255,255,0.88)"; ctx.beginPath(); ctx.roundRect(2, 6, w - 4, 52, 26); ctx.fill();
  ctx.fillStyle = "#2b2620"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, w / 2, 34);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.userData.aspect = w / 64; s.renderOrder = 10;
  return s;
}

// ---------------------------------------------------------------- models
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
function box(w, h, d, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.y = h / 2; m.castShadow = m.receiveShadow = true; return m; }

function kuwaitTowers() {
  const g = new THREE.Group(); const white = M("#f4f1ea"), blue = M("#2d6fb5", { metalness: 0.4, roughness: 0.3 });
  const add = (x, h, spheres) => {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, h, 16), white); shaft.position.set(x, h / 2, 0); shaft.castShadow = true; g.add(shaft);
    for (const [y, r] of spheres) { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), blue); s.position.set(x, y, 0); s.castShadow = true; g.add(s); }
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 1.2, 8), white); tip.position.set(x, h + 0.6, 0); g.add(tip);
  };
  add(0, 6, [[3.4, 0.9], [4.9, 0.55]]); add(1.1, 4.6, [[3.3, 0.6]]); add(-0.8, 3, []);
  // Sculpted observation spheres with metallic rings.
  for (const [x, y, rad] of [[0, 3.4, 0.94], [0, 4.9, 0.59], [1.1, 3.3, 0.65]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad * 1.02, 0.06, 8, 32), M("#e5d0a0", { metalness: 0.82, roughness: 0.24 }));
    ring.position.set(x, y, 0); ring.rotation.x = Math.PI / 2; g.add(ring);
  }
  return g;
}
function liberationTower() {
  const g = new THREE.Group(); const m = M("#d9d4c8");
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 6.5, 12), m); s.position.y = 3.25; s.castShadow = true; g.add(s);
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.4, 0.6, 16), M("#8aa1b5", { metalness: 0.5 })); pod.position.y = 5; g.add(pod);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 1.6, 8), m); tip.position.y = 7.3; g.add(tip);
  return g;
}
function hamraTower() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.53, 0.84, 8.4, 4), M("#a4c8d0", { metalness: 0.62, roughness: 0.16 }));
  body.position.y = 4.2; body.rotation.y = Math.PI / 4; body.castShadow = true; g.add(body);
  const curve = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.18, 8.6, 8), M("#efe0bc", { metalness: 0.38 }));
  curve.position.set(0.42, 4.3, 0.2); curve.rotation.z = 0.11; g.add(curve);
  return g;
}
function marker() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.3, 16), M("#c9a44c", { metalness: 0.6, roughness: 0.3 }));
  base.position.y = 0.15; g.add(base);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), M("#ffd166", { emissive: "#7a5200", metalness: 0.5 }));
  star.position.y = 1; star.userData.spin = true; g.add(star);
  return g;
}
function addLandmarks() {
  for (const p of data.plots) {
    if (!p.landmark) continue;
    let o;
    if (p.id === "C01") o = kuwaitTowers();
    else if (p.id === "C02") o = liberationTower();
    else if (/الحمراء|al.?hamra/i.test(p.landmark || "")) o = hamraTower();
    else o = marker();
    o.position.copy(p.world); o.position.x += 0.6;
    if (p.id === "C01" || p.id === "C02") o.scale.setScalar(0.8);
    if (/الحمراء|al.?hamra/i.test(p.landmark || "")) o.scale.setScalar(0.65);
    bldGroup.add(o);
  }
}

const bMats = [M("#f1e6d0"), M("#e8dcc4"), M("#dcd7cf"), M("#cfe0ea", { metalness: 0.3, roughness: 0.25 })];
const glass = M("#6fa5bc", { metalness: 0.55, roughness: 0.12 });
function buildingModel(level, color) {
  const g = new THREE.Group(); const accent = M(color);
  if (level === 1) {
    for (const [x, z] of [[-0.35, -0.3], [0.35, -0.25], [0, 0.35]]) { const h = box(0.45, 0.4, 0.45, bMats[0]); h.position.x = x; h.position.z = z; g.add(h); const r = box(0.47, 0.06, 0.47, accent); r.position.set(x, 0.43, z); g.add(r); }
  } else if (level === 2) {
    const b = box(0.8, 1.6, 0.7, bMats[1]); g.add(b);
    const r = box(0.82, 0.08, 0.72, accent); r.position.y = 1.62; g.add(r);
  } else if (level === 3) {
    const b = box(0.7, 3.6, 0.7, glass); g.add(b);
    const c = box(0.5, 0.6, 0.5, accent); c.position.y = 3.6 + 0.3; g.add(c);
    const base = box(1.2, 0.5, 1.2, bMats[2]); g.add(base);
  } else if (level === 4) {
    const base = box(1.8, 0.8, 1.4, bMats[2]); g.add(base);
    const t = box(0.6, 4.6, 0.6, glass); t.position.x = 0.4; g.add(t);
    const t2 = box(0.45, 3.2, 0.45, glass); t2.position.x = -0.5; t2.position.z = 0.2; g.add(t2);
    const band = box(1.82, 0.1, 1.42, accent); band.position.y = 0.82; g.add(band);
  }
  // Rooftop architectural details make upgraded properties legible from above.
  if (level >= 2) {
    const crown = box(level === 4 ? 0.5 : 0.34, 0.12, 0.34, M("#e7cb91", { metalness: 0.65 }));
    crown.position.set(level === 4 ? 0.4 : 0, level === 4 ? 4.73 : level === 3 ? 4.25 : 1.74, 0);
    g.add(crown);
  }
  return g;
}
function refreshBuilding(id) {
  const p = game.P(id);
  if (buildings[id]) { bldGroup.remove(buildings[id]); buildings[id] = null; }
  if (p.level > 0 && p.owner != null) {
    const m = buildingModel(p.level, PLAYER_COLORS[p.owner]);
    const sc = Math.min(1, Math.max(0.55, p.size / 3));
    m.scale.setScalar(sc);
    m.position.copy(p.world); m.position.x -= 0.5 * sc; m.position.z += 0.3 * sc;
    bldGroup.add(m); buildings[id] = m;
  }
}
function refreshOwner(id) {
  const p = game.P(id), mat = meshes[id].material;
  if (p.owner == null) mat.color.copy(govTint(p.gov));
  else mat.color.set(PLAYER_COLORS[p.owner]).lerp(new THREE.Color("#ffffff"), 0.25);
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
  return g;
}
function tokenSpot(pi, id) {
  const p = game.P(id); const a = (pi / game.players.length) * Math.PI * 2;
  const r = Math.min(0.9, p.size * 0.18);
  return p.world.clone().add(new THREE.Vector3(Math.cos(a) * r + 0.4, 0, Math.sin(a) * r + 0.6));
}
function placeTokens() {
  tokenGroup.clear(); tokens = [];
  game.players.forEach((pl, i) => {
    const t = carModel(PLAYER_COLORS[i]); t.position.copy(tokenSpot(i, pl.pos));
    const sc = Math.min(1, Math.max(0.6, game.P(pl.pos).size / 3)); t.scale.setScalar(sc);
    tokenGroup.add(t); tokens.push(t);
  });
}
function animateMove(pi, from, to) {
  return new Promise((res) => {
    const t = tokens[pi]; const a = t.position.clone(), b = tokenSpot(pi, to);
    const sc0 = t.scale.x, sc1 = Math.min(1, Math.max(0.6, game.P(to).size / 3));
    t.lookAt(b.x, t.position.y, b.z); t.rotateY(-Math.PI / 2);
    const dur = 650, t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      t.position.lerpVectors(a, b, e); t.position.y = 0.6 + Math.sin(k * Math.PI) * 1.2;
      t.scale.setScalar(sc0 + (sc1 - sc0) * e);
      if (k < 1) requestAnimationFrame(step); else { t.position.y = 0.6; res(); }
    };
    requestAnimationFrame(step);
    if (follow) flyTo(b, null, 650);
  });
}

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
  if (!game) return;
  selected = id; renderPanel(); highlight();
}
function highlight() {
  const pl = game.cur(); const reach = new Set(isHuman() ? game.P(pl.pos).n.filter((n) => game.canMove(n)) : []);
  for (const [id, m] of Object.entries(meshes)) {
    const e = id === selected ? 0.35 : reach.has(id) ? 0.18 : 0;
    m.material.emissive.set(id === selected ? "#ffffff" : PLAYER_COLORS[pl.idx]); m.material.emissiveIntensity = e;
    outlines[id].children.forEach((l) => { l.material.color.set(reach.has(id) ? PLAYER_COLORS[pl.idx] : id === selected ? "#ffd166" : "#ffffff"); l.material.opacity = reach.has(id) || id === selected ? 1 : 0.55; });
  }
  tokens.forEach((t, i) => { t.userData.ring.material.opacity = i === game.turn ? 0.9 : 0; });
}

// ---------------------------------------------------------------- UI
const isHuman = () => game && !game.cur().ai && !game.winner;
const fmt = (n) => Math.round(n).toLocaleString("ar-KW");

function renderHUD() {
  $("#round").textContent = `الجولة ${game.round} من ${game.rounds}`;
  $("#event").textContent = `${game.event.title}${game.event.text ? " — " + game.event.text : ""}`;
  $("#players").innerHTML = game.players.map((p, i) => `
    <div class="pl ${i === game.turn ? "on" : ""} ${p.out ? "out" : ""}" style="--c:${PLAYER_COLORS[i]}">
      <span class="dot"></span><b>${p.name}</b>${p.ai ? '<small>🤖</small>' : ""}
      <span class="cash">${fmt(p.cash)}</span><small class="worth">ثروة ${fmt(game.worth(i))}</small>
    </div>`).join("");
  const pl = game.cur();
  $("#ap").innerHTML = Array.from({ length: CFG.ap }, (_, i) => `<i class="${i < pl.ap ? "on" : ""}"></i>`).join("");
  $("#turnname").textContent = pl.name; $("#turnname").style.color = PLAYER_COLORS[pl.idx];
  $("#endturn").disabled = !isHuman();
}
function renderPanel() {
  const el = $("#panel");
  if (!selected) { el.hidden = true; return; }
  const p = game.P(selected), pl = game.cur(); el.hidden = false;
  const owner = p.owner == null ? (p.buyable ? "متاحة للبيع" : "حكومية") : game.players[p.owner].name;
  const btn = (act, label, ok, why) => `<button data-act="${act}" ${ok ? "" : "disabled"} title="${why || ""}">${label}${!ok && why ? `<small>${why}</small>` : ""}</button>`;
  let actions = "";
  if (isHuman()) {
    const near = game.P(pl.pos).n.includes(p.id);
    if (near) { const c = game.moveCost(pl.pos, p.id); actions += btn("move", `انتقل هنا (${isFinite(c) ? c : "—"} نقطة)`, game.canMove(p.id), !isFinite(c) ? "الجسر مغلق" : "لا توجد نقاط"); }
    if (p.owner == null && p.buyable) actions += btn("buy", `اشترِ بـ ${fmt(p.price)}`, game.canBuy(p.id), game.buyReason(p.id));
    if (p.owner === pl.idx && p.level < 4) actions += btn("build", `ابنِ ${LEVELS[p.level + 1]} بـ ${fmt(game.buildCost(p))}`, game.canBuild(p.id), game.buildReason(p.id));
    if (p.owner != null && p.owner !== pl.idx && p.level === 0 && pl.pos === p.id) actions += btn("takeover", `استحواذ بـ ${fmt(game.takeoverPrice(p))} (2 نقطة)`, game.canTakeover(p.id), "تحتاج نقطتين ومالاً كافياً");
  }
  el.innerHTML = `
    <button class="x" data-act="close" aria-label="إغلاق">✕</button>
    <div class="nm">${p.name}</div>
    <div class="tags"><span style="background:${GOV[p.gov].color}">${GOV[p.gov].name}</span><span>${p.type}</span>${p.landmark ? `<span>⭐ ${p.landmark}</span>` : ""}</div>
    <dl>
      <dt>المالك</dt><dd>${p.owner != null ? `<i class="dot" style="background:${PLAYER_COLORS[p.owner]}"></i>` : ""}${owner}</dd>
      <dt>السعر</dt><dd>${fmt(p.price)} ألف د.ك</dd>
      <dt>المبنى</dt><dd>${LEVELS[p.level]}</dd>
      <dt>رسوم المرور</dt><dd>${p.owner != null ? fmt(game.toll(p)) : "—"}</dd>
      <dt>الدخل / جولة</dt><dd>${p.owner != null ? fmt(game.income(p)) : fmt(Math.round(p.price * 0.05)) + " (لو اشتريتها)"}</dd>
    </dl>
    <div class="acts">${actions}</div>`;
}
$("#panel").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const act = b.dataset.act;
  if (act === "close") { selected = null; renderPanel(); highlight(); return; }
  if (!isHuman() || busy) return;
  doAction(act, selected);
});
async function doAction(type, id) {
  busy = true;
  if (type === "move") { const from = game.cur().pos; if (game.move(id)) await animateMove(game.turn, from, id); }
  else game[type](id);
  busy = false; refreshAll();
}
$("#endturn").addEventListener("click", () => { if (isHuman() && !busy) { game.endTurn(); afterTurn(); } });
$("#home").addEventListener("click", () => flyTo(game.P(game.cur().pos).world, 45));
$("#follow").addEventListener("click", (e) => { follow = !follow; e.currentTarget.classList.toggle("on", follow); });
$("#logbtn").addEventListener("click", () => $("#log").classList.toggle("open"));

function addLog(msg) {
  const li = document.createElement("li"); li.textContent = msg;
  $("#log ul").prepend(li); while ($("#log ul").children.length > 60) $("#log ul").lastChild.remove();
  $("#toast").textContent = msg; $("#toast").classList.add("show");
  clearTimeout(addLog.t); addLog.t = setTimeout(() => $("#toast").classList.remove("show"), 2600);
}
function refreshAll() { renderHUD(); renderPanel(); highlight(); }

async function afterTurn() {
  refreshAll();
  const pl = game.cur();
  if (follow) flyTo(game.P(pl.pos).world, pl.ai ? null : 45);
  if (pl.ai && !game.winner) runAI();
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function runAI() {
  busy = true;
  await wait(700);
  let guard = 0;
  while (!game.winner && guard++ < 12) {
    const a = game.aiStep(); if (!a) break;
    if (a.type === "move") { const from = game.cur().pos; game.move(a.id); await animateMove(game.turn, from, a.id); }
    else { game[a.type](a.id); if (follow) flyTo(game.P(a.id).world); await wait(650); }
    refreshAll();
  }
  busy = false;
  if (!game.winner) { game.endTurn(); afterTurn(); }
}

// ---------------------------------------------------------------- setup
const setupRows = $("#setup-rows");
const splash = $("#splash");
$("#enter-game").addEventListener("click", () => {
  if (!window.diraReady) return;
  splash.hidden = true;
  $("#setup").hidden = false;
  flyTo(new THREE.Vector3(0, 0, 0), 140, 1300);
});

function addRow(name, ai) {
  const i = setupRows.children.length; if (i >= 6) return;
  const row = document.createElement("div"); row.className = "srow"; row.style.setProperty("--c", PLAYER_COLORS[i]);
  row.innerHTML = `<span class="dot"></span><input value="${name}" maxlength="14" aria-label="اسم اللاعب">
    <select aria-label="نوع اللاعب"><option value="h" ${ai ? "" : "selected"}>لاعب حقيقي</option><option value="ai" ${ai ? "selected" : ""}>كمبيوتر</option></select>
    <button class="rm" aria-label="حذف">✕</button>`;
  row.querySelector(".rm").onclick = () => { if (setupRows.children.length > 2) { row.remove(); recolor(); } };
  setupRows.appendChild(row);
}
function recolor() { [...setupRows.children].forEach((r, i) => r.style.setProperty("--c", PLAYER_COLORS[i])); }
addRow("أنت", false); addRow("بو فهد", true); addRow("أم سالم", true); addRow("التاجر", true);
$("#addp").onclick = () => addRow(`لاعب ${setupRows.children.length + 1}`, true);
$("#start").onclick = () => {
  const players = [...setupRows.children].map((r) => ({ name: r.querySelector("input").value.trim() || "لاعب", ai: r.querySelector("select").value === "ai" }));
  startGame(players, +$("#rounds").value);
};

function startGame(players, rounds) {
  game = new Game(data, players, { rounds });
  for (const id of Object.keys(meshes)) { refreshOwner(id); refreshBuilding(id); }
  game.on((type, d) => {
    if (type === "log") addLog(d);
    if (type === "own") refreshOwner(d.id);
    if (type === "build") refreshBuilding(d.id);
    if (type === "win") showWin(d);
  });
  $("#log ul").innerHTML = ""; game.log.forEach((l) => addLog(l.msg));
  placeTokens();
  $("#setup").hidden = true; $("#hud").hidden = false;
  selected = null;
  afterTurn();
}
function showWin(w) {
  const r = game.ranking();
  $("#win").hidden = false;
  $("#win .body").innerHTML = `<h2>🏆 ${w.player.name}</h2><p>${w.reason}</p><ol>${r.map((x) => `<li style="--c:${PLAYER_COLORS[x.p.idx]}"><span class="dot"></span>${x.p.name}<b>${x.w < 0 ? "مفلس" : fmt(x.w)}</b></li>`).join("")}</ol>`;
}
$("#again").onclick = () => { $("#win").hidden = true; $("#setup").hidden = false; $("#hud").hidden = true; };

// ---------------------------------------------------------------- loop
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
const v = new THREE.Vector3();
function loop(now) {
  updateFly(now); controls.update();
  const dist = camera.position.distanceTo(controls.target);
  for (const p of data.plots) {
    const s = labels[p.id];
    const d = camera.position.distanceTo(v.copy(p.world));
    const show = p.size / d > 0.075 || (selected === p.id);
    s.visible = show;
    if (show) { const h = Math.max(0.55, d * 0.019); s.scale.set(h * s.userData.aspect, h, 1); s.position.y = 1.2 + h * 0.6; }
  }
  bldGroup.traverse((o) => { if (o.userData.spin) o.rotation.y = now / 700; });
  tokens.forEach((t, i) => { if (game && i === game.turn) t.userData.ring.rotation.z = now / 500; });
  sea.material.color.setHSL(0.54, 0.7, 0.4 + Math.sin(now / 2500) * 0.01);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// debugging/test hook
window.dira = { get game() { return game; }, select, doAction };

// ---------------------------------------------------------------- boot
(async () => {
  data = await (await fetch("map/plots.json")).json();
  W = data.width; H = data.height;
  const tex = await new THREE.TextureLoader().loadAsync("map/kuwait_base.png");
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const base = new THREE.Mesh(new THREE.PlaneGeometry(W * S, H * S), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  base.rotation.x = -Math.PI / 2; base.position.y = -0.05; base.receiveShadow = true; scene.add(base);
  buildPlots();
  resize(); requestAnimationFrame(loop);
  $("#loading").hidden = true;
  $("#enter-game").disabled = false;
  window.diraReady = true;
  $("#setup").hidden = !$("#splash").hidden;
})().catch((e) => { $("#loading").textContent = "تعذّر تحميل اللعبة: " + e.message; $("#loading").hidden = false; $("#splash").hidden = true; });
