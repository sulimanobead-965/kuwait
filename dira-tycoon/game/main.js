import * as THREE from "./vendor/three.module.min.js?v=8";
import { OrbitControls } from "./vendor/OrbitControls.js?v=8";
import { Game, GOV, LEVELS, CFG } from "./logic.js?v=8";
import { icon } from "./icons.js?v=8";
document.querySelectorAll("[data-ic]").forEach((el) => { el.outerHTML = icon(el.dataset.ic, +(el.dataset.s || 32)); });
import { TOP, initMaterials, Mask, groundTexture, sandTexture, skyTexture, buildScenery, kuwaitTowers, liberationTower, playerBuilding, flag, makeBoats, applyWater, makeMarinas, loadModels, setPlotScenery, ribbonGeometry } from "./scenery.js?v=8";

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
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); window.diraFail && diraFail("نفدت ذاكرة الرسومات في الجهاز. أعد تحميل الصفحة."); });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = skyTexture();
scene.fog = new THREE.Fog("#dbe9ea", 200, 560);
const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 2000);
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

function govTint(gov) { return new THREE.Color("#ffffff").lerp(new THREE.Color(GOV[gov].color), 0.08); }
let sandTex, sideMat, boats, waterU, flags = {}, borders = {}, emblems = [];

function buildPlots() {
  for (const p of data.plots) {
    const shapes = p.polys.map((poly) => new THREE.Shape(poly.map(([x, y]) => { const [wx, wz] = toWorld(x, y); return new THREE.Vector2(wx, -wz); })));
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: TOP, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: govTint(p.gov), map: sandTex, roughness: 0.95, metalness: 0 });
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
  ctx.fillStyle = "rgba(255,255,255,0.88)"; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(2, 6, w - 4, 52, 26); else ctx.rect(2, 6, w - 4, 52); ctx.fill();
  ctx.fillStyle = "#2b2620"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, w / 2, 34);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.userData.aspect = w / 64; s.renderOrder = 10;
  return s;
}

// ---------------------------------------------------------------- models
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
function box(w, h, d, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.y = h / 2; m.castShadow = m.receiveShadow = true; return m; }
function marker() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 0.2, 16), M("#c9a44c", { metalness: 0.6, roughness: 0.3 }));
  base.position.y = 0.1; g.add(base);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), M("#ffd166", { emissive: "#7a5200", metalness: 0.5 }));
  star.position.y = 0.9; star.userData.spin = true; g.add(star);
  return g;
}
function addLandmarks() {
  for (const p of data.plots) {
    if (!p.landmark) continue;
    const o = p.id === "C01" ? kuwaitTowers() : p.id === "C02" ? liberationTower() : marker();
    o.position.copy(p.world);
    if (p.id === "C01") { o.scale.setScalar(0.85); o.position.x += 0.4; }
    else if (p.id === "C02") { o.scale.setScalar(0.6); o.position.x += 0.9; }
    else o.position.x += 0.9;
    bldGroup.add(o);
  }
}

// a lit plaza in the owner's colour with gold lights, the building on it, and a floating emblem
function playerLot(level, color) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 2.8), M("#f4ead8", { roughness: 0.8 })); base.position.y = 0.04; base.receiveShadow = true; g.add(base);
  const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.4 });
  for (const [x, z, w, d] of [[0, 1.4, 2.9, 0.12], [0, -1.4, 2.9, 0.12], [1.4, 0, 0.12, 2.9], [-1.4, 0, 0.12, 2.9]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), glow); b.position.set(x, 0.07, z); g.add(b); }
  const gold = new THREE.MeshStandardMaterial({ color: "#ffd45a", emissive: "#ffb800", emissiveIntensity: 1.2 });
  for (let k = 0; k < 12; k++) { const t = (k / 12) * 4, side = Math.floor(t), f = t - side - 0.5; const [x, z] = [[f * 2.8, 1.4], [1.4, -f * 2.8], [-f * 2.8, -1.4], [-1.4, f * 2.8]][side]; const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), gold); s.position.set(x, 0.2, z); g.add(s); }
  const bld = playerBuilding(level, color); bld.position.y = 0.08; g.add(bld);
  const box3 = new THREE.Box3().setFromObject(bld); const h = box3.max.y - box3.min.y;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.2 }));
  gem.position.y = h + 1.1; gem.scale.y = 1.4; gem.userData.baseY = gem.position.y; g.add(gem); g.userData.gem = gem;
  const stars = makeLabel("★".repeat(level)); stars.scale.set(0.5 * stars.userData.aspect, 0.5, 1); stars.position.y = h + 1.9; g.add(stars);
  return g;
}
function refreshBuilding(id) {
  const p = game.P(id);
  if (buildings[id]) { bldGroup.remove(buildings[id]); buildings[id] = null; }
  const built = p.level > 0 && p.owner != null;
  setPlotScenery(id, !built);                       // clear the generic city on a player's lot
  if (built) {
    const m = playerLot(p.level, PLAYER_COLORS[p.owner]);
    const sc = Math.min(1.25, Math.max(0.7, p.size / 2.6));
    m.scale.setScalar(sc); m.position.copy(p.world);
    bldGroup.add(m); buildings[id] = m;
  }
  emblems = Object.values(buildings).filter(Boolean).map((b) => b.userData.gem);
}
function plotBorder(p, color) {
  const segs = [];
  for (const poly of p.polys) for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; segs.push([...toWorld(a[0], a[1]), ...toWorld(b[0], b[1])]); }
  const g = new THREE.Group();
  const halo = new THREE.Mesh(ribbonGeometry(segs, 0.7, TOP + 0.03), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false }));
  const line = new THREE.Mesh(ribbonGeometry(segs, 0.2, TOP + 0.04), new THREE.MeshBasicMaterial({ color }));
  g.add(halo, line); return g;
}
function refreshOwner(id) {
  const p = game.P(id), mat = meshes[id].material[0];
  if (p.owner == null) mat.color.copy(govTint(p.gov));
  else mat.color.set("#ffffff").lerp(new THREE.Color(PLAYER_COLORS[p.owner]), 0.38);
  if (flags[id]) { bldGroup.remove(flags[id]); flags[id] = null; }
  if (borders[id]) { bldGroup.remove(borders[id]); borders[id] = null; }
  if (p.owner != null) { borders[id] = plotBorder(p, PLAYER_COLORS[p.owner]); bldGroup.add(borders[id]); }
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
  const p = game.P(id); const a = (pi / game.players.length) * Math.PI * 2;
  const r = Math.min(0.9, p.size * 0.18);
  return p.world.clone().add(new THREE.Vector3(Math.cos(a) * r + 0.4, 0, Math.sin(a) * r + 0.6));
}
function placeTokens() {
  tokenGroup.clear(); tokens = [];
  game.players.forEach((pl, i) => {
    const t = carModel(PLAYER_COLORS[i]); t.position.copy(tokenSpot(i, pl.pos));
    const sc = Math.min(1, Math.max(0.8, game.P(pl.pos).size / 3)); t.scale.setScalar(sc);
    tokenGroup.add(t); tokens.push(t);
  });
}
function animateMove(pi, from, to) {
  return new Promise((res) => {
    const t = tokens[pi]; const a = t.position.clone(), b = tokenSpot(pi, to);
    const sc0 = t.scale.x, sc1 = Math.min(1, Math.max(0.8, game.P(to).size / 3));
    t.lookAt(b.x, t.position.y, b.z); t.rotateY(-Math.PI / 2);
    const dur = 650, t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      t.position.lerpVectors(a, b, e); t.position.y = TOP + Math.sin(k * Math.PI) * 1.2;
      t.scale.setScalar(sc0 + (sc1 - sc0) * e);
      if (k < 1) requestAnimationFrame(step); else { t.position.y = TOP; res(); }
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
  selected = id; renderPanel(); highlight();
}
function highlight() {
  const pl = game.cur(); const reach = new Set(isHuman() ? game.P(pl.pos).n.filter((n) => game.canMove(n)) : []);
  for (const [id, m] of Object.entries(meshes)) {
    const e = id === selected ? 0.35 : reach.has(id) ? 0.18 : 0;
    m.material[0].emissive.set(id === selected ? "#ffffff" : PLAYER_COLORS[pl.idx]); m.material[0].emissiveIntensity = e;
    outlines[id].children.forEach((l) => { l.material.color.set(reach.has(id) ? PLAYER_COLORS[pl.idx] : id === selected ? "#ffd166" : "#ffffff"); l.material.opacity = reach.has(id) || id === selected ? 1 : 0; });
  }
  tokens.forEach((t, i) => { t.userData.ring.material.opacity = i === game.turn ? 0.9 : 0; });
}

// ---------------------------------------------------------------- UI
const isHuman = () => game && !game.cur().ai && !game.winner;
const fmt = (n) => Math.round(n).toLocaleString("en-US");

function renderHUD() {
  $("#round").innerHTML = `الجولة <span class="num">${game.round}/${game.rounds}</span>`;
  $("#event").textContent = `${game.event.title}${game.event.text ? " — " + game.event.text : ""}`;
  $("#players").innerHTML = game.players.map((p, i) => `
    <div class="pl ${i === game.turn ? "on" : ""} ${p.out ? "out" : ""}" style="--c:${PLAYER_COLORS[i]}">
      <span class="av">${icon(p.ai ? "robot" : "user", 28)}</span><span class="nm">${p.name}</span>
      <span class="res">${icon("coin", 22)}<span class="num">${fmt(p.cash)}</span></span>
      <span class="res w">${icon("city", 20)}<span class="num">${fmt(game.worth(i))}</span></span>
    </div>`).join("");
  const pl = game.cur();
  $("#ap").innerHTML = Array.from({ length: CFG.ap }, (_, i) => `<span class="${i < pl.ap ? "" : "off"}">${icon("bolt", 24)}</span>`).join("");
  $("#turnname").textContent = pl.name; $("#turnname").style.color = PLAYER_COLORS[pl.idx];
  $("#endturn").disabled = !isHuman();
}
function renderPanel() {
  const el = $("#panel");
  if (!selected) { el.hidden = true; return; }
  const p = game.P(selected), pl = game.cur(); el.hidden = false;
  const owner = p.owner == null ? (p.buyable ? "متاحة للبيع" : "حكومية") : game.players[p.owner].name;
  const ICON = { move: "move", buy: "coin", build: "crane", takeover: "bolt" };
  const btn = (act, label, ok, why) => `<button data-act="${act}" ${ok ? "" : "disabled"} title="${why || ""}">${icon(ICON[act], 32)}<span>${label}${!ok && why ? `<small>${why}</small>` : ""}</span></button>`;
  let actions = "";
  if (isHuman()) {
    const near = game.P(pl.pos).n.includes(p.id);
    if (near) { const c = game.moveCost(pl.pos, p.id); actions += btn("move", `انتقل هنا (${isFinite(c) ? c : "—"} نقطة)`, game.canMove(p.id), !isFinite(c) ? "الجسر مغلق" : "لا توجد نقاط"); }
    if (p.owner == null && p.buyable) actions += btn("buy", `اشترِ بـ ${fmt(p.price)}`, game.canBuy(p.id), game.buyReason(p.id));
    if (p.owner === pl.idx && p.level < 4) actions += btn("build", `ابنِ ${LEVELS[p.level + 1]} بـ ${fmt(game.buildCost(p))}`, game.canBuild(p.id), game.buildReason(p.id));
    if (p.owner != null && p.owner !== pl.idx && p.level === 0 && pl.pos === p.id) actions += btn("takeover", `استحواذ بـ ${fmt(game.takeoverPrice(p))} (2 نقطة)`, game.canTakeover(p.id), "تحتاج نقطتين ومالاً كافياً");
  }
  el.innerHTML = `
    <div class="head">${icon(p.level > 0 ? "city" : "house", 34)}<div class="nm">${p.name}</div><button class="x" data-act="close" aria-label="إغلاق">${icon("close", 18)}</button></div>
    <div class="tags"><span style="background:${GOV[p.gov].color}">${GOV[p.gov].name}</span><span>${p.type}</span>${p.landmark ? `<span>⭐ ${p.landmark}</span>` : ""}</div>
    <dl>
      <dt>${icon("user", 20)}المالك</dt><dd>${p.owner != null ? `<i class="dot" style="background:${PLAYER_COLORS[p.owner]}"></i>` : ""}${owner}</dd>
      <dt>${icon("coin", 20)}السعر</dt><dd><span class="num">${fmt(p.price)}</span> ألف د.ك</dd>
      <dt>${icon("crane", 20)}المبنى</dt><dd>${LEVELS[p.level]}</dd>
      <dt>${icon("move", 20)}رسوم المرور</dt><dd><span class="num">${p.owner != null ? fmt(game.toll(p)) : "—"}</span></dd>
      <dt>${icon("cash", 20)}الدخل / جولة</dt><dd><span class="num">${p.owner != null ? fmt(game.income(p)) : fmt(Math.round(p.price * 0.05))}</span>${p.owner != null ? "" : " (لو اشتريتها)"}</dd>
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
  $("#win .body").innerHTML = `${icon("trophy", 90)}<h2>${w.player.name}</h2><p>${w.reason}</p><ol>${r.map((x) => `<li style="--c:${PLAYER_COLORS[x.p.idx]}"><span class="dot"></span>${x.p.name}<b class="num">${x.w < 0 ? "مفلس" : fmt(x.w)}</b></li>`).join("")}</ol>`;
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
  tokens.forEach((t, i) => { if (game && i === game.turn) t.userData.ring.rotation.z = now / 500; t.userData.pin.position.y = 3.2 + Math.sin(now / 350 + i) * 0.25; t.userData.pin.rotation.y = now / 600; });
  sun.position.copy(controls.target).add(SUN_OFF); sun.target.position.copy(controls.target); sun.target.updateMatrixWorld();
  const sh = Math.min(150, Math.max(30, dist * 0.55)); const sc = sun.shadow.camera;
  if (Math.abs(sc.right - sh) > 2) { sc.left = -sh; sc.right = sh; sc.top = sh; sc.bottom = -sh; sc.updateProjectionMatrix(); }
  if (boats) boats.update(now / 1000);
  if (waterU) waterU.uTime.value = now / 1000;
  for (const gem of emblems) { gem.rotation.y = now / 600; gem.position.y = gem.userData.baseY + Math.sin(now / 400) * 0.15; }
  for (const f of Object.values(flags)) if (f) f.userData.cloth.rotation.y = Math.sin(now / 300 + f.position.x) * 0.25;
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// debugging/test hook
window.dira = { get game() { return game; }, select, doAction, scene, renderer };

// ---------------------------------------------------------------- boot
(async () => {
  data = await (await fetch("map/plots.json?v=8")).json();
  try { data.net = await (await fetch("map/roads.json?v=8")).json(); } catch (e) { console.warn("roads.json missing", e); }
  W = data.width; H = data.height;
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("map image")); i.src = "map/kuwait_base.png"; });
  initMaterials();
  try { await loadModels("game/assets/kenney/"); } catch (e) { console.warn("models not loaded, using simple shapes", e); }
  sandTex = sandTexture(); sandTex.repeat.set(0.18, 0.18);
  sideMat = new THREE.MeshStandardMaterial({ color: "#cdb083", roughness: 1 });
  const mask = new Mask(img, W, H);
  const gt = groundTexture(mask);
  const groundMat = new THREE.MeshStandardMaterial({ map: gt.map, roughness: 0.9, metalness: 0.05 });
  waterU = applyWater(groundMat, gt.water);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(W * S, H * S), groundMat);
  base.rotation.x = -Math.PI / 2; base.position.y = -0.02; base.receiveShadow = true; scene.add(base);
  buildPlots();
  scene.add(buildScenery(data, mask, toWorld, S, MOBILE ? 0.55 : 1));
  boats = makeBoats(mask, toWorld); scene.add(boats.group);
  scene.add(makeMarinas(data, mask, toWorld));
  resize(); requestAnimationFrame(loop);
  $("#loading").hidden = true; $("#setup").hidden = false; window.diraReady = true;
})().catch((e) => { $("#loading").textContent = "تعذر تحميل اللعبة: " + e.message; });
