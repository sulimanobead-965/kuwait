/**
 * The Sharq waterfront of a new game: the coastal road (Arabian Gulf Street) that
 * follows the shore in smooth curves, a red-tiled corniche between it and the sea,
 * gardens in between, and marinas with yachts. Worked out from the smooth coastline
 * (three/coast.ts) by walking along the shore both ways from Kuwait Towers, so it is
 * the same every time and needs nothing saved beyond "this city has it".
 */
import { COLS, LAND, ROWS } from "./land";
import { coastAt } from "./three/coast";
import { lonLatToCell } from "./places";

export type Pt = [number, number];
export type Marina = { at: Pt; out: Pt; along: Pt };
export type WaterfrontPlan = {
  /** The coastal road's centre line (cell coordinates). */
  road: Pt[];
  /** The corniche's centre line, nearer the sea (same length as `road`). */
  walk: Pt[];
  marinas: Marina[];
  /** Grid cells of the road (laid as real road), and cells kept free of buildings. */
  roadCells: string[];
  reserved: string[];
  /** Where the towers stand. */
  towers: Pt;
};

/** Contour of the land field the corniche runs along (just inland of the beach). */
const WALK_F = 0.72;
/** How far inland of the corniche the road runs (cells). */
const ROAD_IN = 1.7;
const STEP = 0.5;
const STEPS = 70;

const grad = (c: number, r: number): Pt => {
  const e = 0.35;
  const gx = coastAt(c + e, r) - coastAt(c - e, r),
    gy = coastAt(c, r + e) - coastAt(c, r - e);
  const len = Math.hypot(gx, gy) || 1;
  return [gx / len, gy / len];
};

/** Move a point onto the contour f = target along the field's slope. */
export function snap(p: Pt, target: number): Pt {
  let [c, r] = p;
  for (let i = 0; i < 12; i += 1) {
    const f = coastAt(c, r);
    if (Math.abs(f - target) < 0.004) break;
    const [gx, gy] = grad(c, r);
    const step = Math.max(-0.6, Math.min(0.6, (target - f) * 3));
    c += gx * step;
    r += gy * step;
  }
  return [c, r];
}

/** Walk along the shore contour from a start point, one way. */
export function walk(start: Pt, dir: 1 | -1): Pt[] {
  const out: Pt[] = [];
  let p = start;
  let prev: Pt | null = null;
  for (let i = 0; i < STEPS; i += 1) {
    const [gx, gy] = grad(p[0], p[1]);
    // Along the contour: perpendicular to the slope, keeping the same heading.
    let tx = -gy * dir,
      ty = gx * dir;
    if (prev) {
      const hx = p[0] - prev[0],
        hy = p[1] - prev[1];
      if (tx * hx + ty * hy < 0) {
        tx = -tx;
        ty = -ty;
      }
    }
    const next = snap([p[0] + tx * STEP, p[1] + ty * STEP], WALK_F);
    if (next[0] < 2 || next[1] < 2 || next[0] > COLS - 3 || next[1] > ROWS - 3) break;
    // Stop at a sharp turn (an inlet or a pier on the map).
    if (prev) {
      const a = Math.atan2(p[1] - prev[1], p[0] - prev[0]),
        b = Math.atan2(next[1] - p[1], next[0] - p[0]);
      let d = Math.abs(a - b);
      d = Math.min(d, Math.PI * 2 - d);
      if (d > 1.45) break;
    }
    out.push(next);
    prev = p;
    p = next;
  }
  return out;
}

function smooth(pts: Pt[], radius: number, passes: number) {
  let cur = pts;
  for (let k = 0; k < passes; k += 1)
    cur = cur.map((_, i) => {
      let sc = 0,
        sr = 0,
        n = 0;
      for (let j = Math.max(0, i - radius); j <= Math.min(cur.length - 1, i + radius); j += 1) {
        sc += cur[j]![0];
        sr += cur[j]![1];
        n += 1;
      }
      return [sc / n, sr / n] as Pt;
    });
  return cur;
}

let cached: WaterfrontPlan | null = null;

export function waterfrontPlan(): WaterfrontPlan {
  if (cached) return cached;
  const kt = lonLatToCell(47.9993, 29.3894);
  const start = snap([kt.c, kt.r], WALK_F);
  const back = walk(start, -1).reverse();
  const fwd = walk(start, 1);
  let walkLine = smooth([...back, start, ...fwd], 2, 2);
  // The road: inland of the corniche, smoothed harder so it curves gently.
  let road = walkLine.map((p) => {
    const [gx, gy] = grad(p[0], p[1]);
    return [p[0] + gx * ROAD_IN, p[1] + gy * ROAD_IN] as Pt;
  });
  road = smooth(road, 4, 3);
  // Where smoothing pulled the road toward the water (a narrow cape), push it back
  // onto firm land, then ease it once more.
  const firm = (q: Pt) => (coastAt(q[0], q[1]) >= 0.95 ? q : snap(q, 0.96));
  road = smooth(road.map(firm), 1, 1).map(firm);
  // Keep only where the road stands on firm land and the corniche on the shore.
  const ok = road.map((p, i) => coastAt(p[0], p[1]) >= 0.93 && coastAt(walkLine[i]![0], walkLine[i]![1]) >= 0.5);
  let a = Math.floor(ok.length / 2),
    b = a;
  while (a > 0 && ok[a - 1]) a -= 1;
  while (b < ok.length - 1 && ok[b + 1]) b += 1;
  road = road.slice(a, b + 1);
  walkLine = walkLine.slice(a, b + 1);
  // Marinas: piers out into open water at three points along the corniche.
  const marinas: Marina[] = [];
  for (const frac of [0.14, 0.3, 0.7, 0.86]) {
    const i = Math.floor(walkLine.length * frac);
    const p = walkLine[i];
    if (!p) continue;
    const [gx, gy] = grad(p[0], p[1]);
    const out: Pt = [-gx, -gy];
    if (coastAt(p[0] + out[0] * 2.2, p[1] + out[1] * 2.2) > 0.25) continue;
    marinas.push({ at: p, out, along: [-out[1], out[0]] });
  }
  // Cells: the road as real road; the strip from the road to the sea kept open.
  const roadCells = new Set<string>();
  const reserved = new Set<string>();
  const put = (set: Set<string>, c: number, r: number) => {
    const cc = Math.round(c),
      rr = Math.round(r);
    if (LAND[rr]?.[cc]) set.add(`${cc},${rr}`);
  };
  for (let i = 0; i + 1 < road.length; i += 1) {
    const [c0, r0] = road[i]!,
      [c1, r1] = road[i + 1]!;
    const n = Math.max(1, Math.ceil(Math.hypot(c1 - c0, r1 - r0) * 3));
    let last: [number, number] | null = null;
    for (let k = 0; k <= n; k += 1) {
      const c = Math.round(c0 + ((c1 - c0) * k) / n),
        r = Math.round(r0 + ((r1 - r0) * k) / n);
      // 4-connected, like every road in the game.
      if (last && last[0] !== c && last[1] !== r) put(roadCells, c, last[1]);
      put(roadCells, c, r);
      last = [c, r];
    }
  }
  for (let i = 0; i < road.length; i += 1) {
    const [rc, rr] = road[i]!,
      [wc, wr] = walkLine[i]!;
    for (let t = 0.25; t <= 1.4; t += 0.2) put(reserved, rc + (wc - rc) * t, rr + (wr - rr) * t);
  }
  for (const k of roadCells) reserved.delete(k);
  cached = {
    road,
    walk: walkLine,
    marinas,
    roadCells: [...roadCells],
    reserved: [...reserved],
    towers: [kt.c, kt.r],
  };
  return cached;
}

const reservedSets = new WeakMap<object, Set<string>>();
/** Cells of the corniche and its gardens (no buildings there). */
export function waterfrontReserved(): Set<string> {
  const key = waterfrontPlan();
  let set = reservedSets.get(key);
  if (!set) reservedSets.set(key, (set = new Set(key.reserved)));
  return set;
}
