/**
 * The Sharq waterfront in 3D (plan: ../waterfront.ts): a red-tiled corniche with
 * pale stone edges, gardens between it and the coastal road, a round tiled plaza
 * with lawns around Kuwait Towers, marinas with piers and moored yachts, a ship at
 * anchor and a speedboat that runs along the coast trailing a white wake.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Pt, WaterfrontPlan } from "../waterfront.ts";
import { CELL_SIZE, cellWorld } from "./camera.ts";
import { LAND_TOP } from "./coast.ts";

const TILE_A = "#c25b43";
const TILE_B = "#d27258";
const STONE = "#e9dfca";
const LAWN = "#6aa24c";
const LAWN_DARK = "#5b9142";
const BED = "#d8668a";
const PIER = "#d6c7a6";
const POST = "#5b4632";
const WHITE = "#f6f6f2";
const NAVY = "#1c3b5a";
const TEAK = "#b98a58";

/** Flat triangles and boxes with vertex colours, merged into one geometry. */
class Builder {
  pos: number[] = [];
  col: number[] = [];
  boxes: THREE.BufferGeometry[] = [];
  private c = new THREE.Color();
  tri(a: Pt, b: Pt, d: Pt, y: number, color: string) {
    this.c.set(color);
    const cross = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    for (const p of cross > 0 ? [a, d, b] : [a, b, d]) {
      this.pos.push(p[0], y, p[1]);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }
  quad(a: Pt, b: Pt, c: Pt, d: Pt, y: number, color: string) {
    this.tri(a, b, c, y, color);
    this.tri(a, c, d, y, color);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, yaw = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (yaw) g.rotateY(yaw);
    g.translate(x, y, z);
    this.c.set(color);
    const n = g.getAttribute("position").count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) col.set([this.c.r, this.c.g, this.c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.boxes.push(g.toNonIndexed());
    g.dispose();
  }
  build() {
    const flat = new THREE.BufferGeometry();
    flat.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    const normal = new Float32Array(this.pos.length);
    for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
    flat.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    flat.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.col), 3));
    const parts = [flat, ...this.boxes].map((g) => {
      if (g.getAttribute("uv")) g.deleteAttribute("uv");
      return g;
    });
    const geo = mergeGeometries(parts, false) ?? flat;
    for (const g of parts) if (g !== geo) g.dispose();
    geo.computeBoundingSphere();
    return geo;
  }
}

const world = (p: Pt): Pt => {
  const w = cellWorld(p[0], p[1]);
  return [w.x, w.z];
};

/** A small motor yacht, bow along +x, hull bottom at y = 0. */
function yacht(b: Builder, x: number, y: number, z: number, yaw: number, scale = 1) {
  const s = scale;
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  const at = (lx: number, lz: number): [number, number] => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
  const put = (lx: number, ly: number, lz: number, w: number, h: number, d: number, color: string) => {
    const [px, pz] = at(lx * s, lz * s);
    b.box(px, y + ly * s, pz, w * s, h * s, d * s, color, yaw);
  };
  put(0, 0.09, 0, 0.95, 0.18, 0.34, WHITE);
  put(0.55, 0.11, 0, 0.22, 0.14, 0.22, WHITE);
  put(0.66, 0.12, 0, 0.1, 0.1, 0.12, WHITE);
  put(0, 0.04, 0, 0.97, 0.03, 0.36, NAVY);
  put(-0.05, 0.25, 0, 0.5, 0.14, 0.26, WHITE);
  put(-0.05, 0.25, 0, 0.52, 0.05, 0.27, NAVY);
  put(-0.38, 0.19, 0, 0.18, 0.02, 0.3, TEAK);
  put(0.0, 0.34, 0, 0.26, 0.05, 0.2, WHITE);
}

/** A larger cruise ship at anchor, bow along +x. */
function ship(b: Builder, x: number, y: number, z: number, yaw: number) {
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  const put = (lx: number, ly: number, lz: number, w: number, h: number, d: number, color: string) =>
    b.box(x + lx * cos + lz * sin, y + ly, z - lx * sin + lz * cos, w, h, d, color, yaw);
  put(0, 0.12, 0, 3.6, 0.24, 0.9, NAVY);
  put(1.95, 0.14, 0, 0.5, 0.22, 0.6, NAVY);
  put(0, 0.36, 0, 3.4, 0.24, 0.86, WHITE);
  put(-0.2, 0.58, 0, 2.6, 0.2, 0.78, WHITE);
  put(-0.2, 0.58, 0, 2.62, 0.06, 0.8, NAVY);
  put(-0.4, 0.78, 0, 1.8, 0.2, 0.7, WHITE);
  put(-0.4, 0.78, 0, 1.82, 0.05, 0.72, NAVY);
  put(-0.9, 1.0, 0, 0.32, 0.3, 0.3, "#c0392b");
  put(-0.9, 1.17, 0, 0.34, 0.06, 0.32, "#1b1b1b");
}

export function createWaterfrontScene(plan: WaterfrontPlan) {
  const b = new Builder();
  const road = plan.road.map(world);
  const walk = plan.walk.map(world);
  const PW = CELL_SIZE * 0.78;
  const yWalk = LAND_TOP + 0.016;
  // Seaward direction at each point: from the road to the corniche.
  const sea = walk.map((p, i): Pt => {
    const dx = p[0] - road[i]![0],
      dz = p[1] - road[i]![1];
    const len = Math.hypot(dx, dz) || 1;
    return [dx / len, dz / len];
  });
  const off = (p: Pt, n: Pt, d: number): Pt => [p[0] + n[0] * d, p[1] + n[1] * d];
  // Corniche: red tiles in a checker along its length, pale stone edges.
  for (let i = 0; i + 1 < walk.length; i += 1) {
    const a = walk[i]!,
      c = walk[i + 1]!;
    const na = sea[i]!,
      nc = sea[i + 1]!;
    const pieces = 3;
    for (let k = 0; k < pieces; k += 1) {
      const t0 = k / pieces,
        t1 = (k + 1) / pieces;
      const p0: Pt = [a[0] + (c[0] - a[0]) * t0, a[1] + (c[1] - a[1]) * t0];
      const p1: Pt = [a[0] + (c[0] - a[0]) * t1, a[1] + (c[1] - a[1]) * t1];
      const n0: Pt = [na[0] + (nc[0] - na[0]) * t0, na[1] + (nc[1] - na[1]) * t0];
      const n1: Pt = [na[0] + (nc[0] - na[0]) * t1, na[1] + (nc[1] - na[1]) * t1];
      for (let row = 0; row < 2; row += 1) {
        const d0 = -PW / 2 + (row * PW) / 2,
          d1 = d0 + PW / 2;
        const color = (i * pieces + k + row) % 2 ? TILE_A : TILE_B;
        b.quad(off(p0, n0, d0), off(p1, n1, d0), off(p1, n1, d1), off(p0, n0, d1), yWalk, color);
      }
    }
    // Stone kerb on the sea side and the garden side.
    b.quad(off(a, na, PW / 2), off(c, nc, PW / 2), off(c, nc, PW / 2 + 0.14), off(a, na, PW / 2 + 0.14), yWalk + 0.01, STONE);
    b.quad(off(a, na, -PW / 2 - 0.1), off(c, nc, -PW / 2 - 0.1), off(c, nc, -PW / 2), off(a, na, -PW / 2), yWalk + 0.01, STONE);
    // Gardens between the road and the corniche.
    const roadEdge = CELL_SIZE * 0.72;
    const ra = off(road[i]!, na, roadEdge),
      rc = off(road[i + 1]!, nc, roadEdge);
    const wa = off(a, na, -PW / 2 - 0.1),
      wc = off(c, nc, -PW / 2 - 0.1);
    const gap = (wa[0] - ra[0]) * na[0] + (wa[1] - ra[1]) * na[1];
    if (gap > 0.15) b.quad(ra, rc, wc, wa, LAND_TOP + 0.012, i % 4 < 2 ? LAWN : LAWN_DARK);
    // Flower beds now and then.
    if (gap > 0.9 && i % 5 === 2) {
      const m: Pt = [(ra[0] + wa[0]) / 2, (ra[1] + wa[1]) / 2];
      const r = Math.min(0.35, gap / 3);
      for (let s = 0; s < 10; s += 1) {
        const a0 = (s / 10) * Math.PI * 2,
          a1 = ((s + 1) / 10) * Math.PI * 2;
        b.tri(m, [m[0] + Math.cos(a0) * r, m[1] + Math.sin(a0) * r], [m[0] + Math.cos(a1) * r, m[1] + Math.sin(a1) * r], LAND_TOP + 0.02, BED);
      }
    }
  }
  // Kuwait Towers: a round tiled plaza with a lawn ring.
  const t = world([Math.round(plan.towers[0]), Math.round(plan.towers[1])]);
  const ring = (r0: number, r1: number, y: number, colorA: string, colorB: string, n = 36) => {
    for (let s = 0; s < n; s += 1) {
      const a0 = (s / n) * Math.PI * 2,
        a1 = ((s + 1) / n) * Math.PI * 2;
      const p = (r: number, a: number): Pt => [t[0] + Math.cos(a) * r, t[1] + Math.sin(a) * r];
      b.quad(p(r0, a0), p(r1, a0), p(r1, a1), p(r0, a1), y, s % 2 ? colorA : colorB);
    }
  };
  ring(CELL_SIZE * 0.55, CELL_SIZE * 1.05, LAND_TOP + 0.02, TILE_A, TILE_B);
  ring(CELL_SIZE * 1.05, CELL_SIZE * 1.4, LAND_TOP + 0.018, LAWN, LAWN_DARK);
  ring(CELL_SIZE * 1.4, CELL_SIZE * 1.5, LAND_TOP + 0.02, STONE, STONE);
  // Marinas: a pier out to sea with a T head and finger piers, yachts alongside.
  const moored: { x: number; z: number; yaw: number }[] = [];
  for (const m of plan.marinas) {
    const base = world(m.at);
    const out: Pt = [m.out[0], m.out[1]];
    const along: Pt = [m.along[0], m.along[1]];
    const L = CELL_SIZE * 2.6;
    const yaw = -Math.atan2(out[1], out[0]);
    const start = off(base, out, PW / 2);
    const mid = off(start, out, L / 2);
    b.box(mid[0], 0.07, mid[1], L, 0.06, 0.34, PIER, yaw);
    const head = off(start, out, L);
    b.box(head[0], 0.07, head[1], 0.34, 0.06, 2.4, PIER, yaw);
    for (let k = 1; k <= 3; k += 1) {
      const at = off(start, out, (L * k) / 4);
      for (const side of [-1, 1]) {
        const f = off(at, along, side * 0.55);
        b.box(f[0], 0.07, f[1], 0.18, 0.06, 0.8, PIER, yaw);
        // A yacht in each berth.
        const y = off(off(at, out, 0.42), along, side * 0.6);
        moored.push({ x: y[0], z: y[1], yaw: -Math.atan2(along[1] * side, along[0] * side) });
      }
      const p = off(start, out, (L * k) / 4);
      b.box(p[0], -0.15, p[1], 0.08, 0.5, 0.08, POST);
    }
    // Two larger yachts on the outer side of the T.
    for (const side of [-1, 1]) {
      const y = off(off(head, out, 0.45), along, side * 0.8);
      moored.push({ x: y[0], z: y[1], yaw: -Math.atan2(along[1], along[0]) });
    }
  }
  moored.forEach((y, i) => yacht(b, y.x, -0.2, y.z, y.yaw, i % 3 === 2 ? 1.4 : 1.1));
  // A cruise ship at anchor off the middle of the coast.
  const mid = Math.floor(walk.length * 0.4);
  if (walk[mid]) {
    const s = off(walk[mid]!, sea[mid]!, CELL_SIZE * 6);
    ship(b, s[0], -0.2, s[1], -Math.atan2(-sea[mid]![0], sea[mid]![1]));
  }
  const group = new THREE.Group();
  group.name = "waterfront";
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(b.build(), material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  group.add(mesh);
  // A speedboat running back and forth along the coast, with a white wake.
  const boat = new Builder();
  yacht(boat, 0, 0, 0, 0, 1.1);
  const boatMesh = new THREE.Mesh(boat.build(), material);
  boatMesh.castShadow = true;
  const wakeGeo = new THREE.BufferGeometry();
  wakeGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, -4, 0, -0.9, -4, 0, 0.9]), 3));
  const wake = new THREE.Mesh(wakeGeo, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  wake.position.y = 0.0;
  const speed = new THREE.Group();
  speed.add(boatMesh, wake);
  group.add(speed);
  // Its route: a line offshore, parallel to the corniche.
  const route = walk.map((p, i) => off(p, sea[i]!, CELL_SIZE * 3.2));
  const lengths: number[] = [0];
  for (let i = 1; i < route.length; i += 1)
    lengths.push(lengths[i - 1]! + Math.hypot(route[i]![0] - route[i - 1]![0], route[i]![1] - route[i - 1]![1]));
  const total = lengths[lengths.length - 1] || 1;
  return {
    group,
    update(time: number) {
      if (route.length < 2) return;
      // There and back: ping-pong along the route.
      const run = (time * 2.2) % (total * 2);
      const back = run > total;
      const d = back ? total * 2 - run : run;
      let i = 1;
      while (i < lengths.length - 1 && lengths[i]! < d) i += 1;
      const a = route[i - 1]!,
        c = route[i]!;
      const seg = lengths[i]! - lengths[i - 1]! || 1;
      const f = (d - lengths[i - 1]!) / seg;
      speed.position.set(a[0] + (c[0] - a[0]) * f, -0.2 + Math.sin(time * 3) * 0.02, a[1] + (c[1] - a[1]) * f);
      const dx = (c[0] - a[0]) * (back ? -1 : 1),
        dz = (c[1] - a[1]) * (back ? -1 : 1);
      speed.rotation.y = -Math.atan2(dz, dx);
    },
    dispose() {
      mesh.geometry.dispose();
      boatMesh.geometry.dispose();
      wakeGeo.dispose();
      material.dispose();
      (wake.material as THREE.Material).dispose();
    },
  };
}
