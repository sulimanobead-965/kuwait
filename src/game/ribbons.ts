/**
 * The smooth roads (free-zone highways and a new game's coastal road) are drawn as
 * ribbons over the grid. The grid cells they cover must not also carry grid roads or
 * buildings, and new blocks keep a little distance, or the city looks tangled: two
 * roads side by side, buildings standing on the asphalt.
 */
import { highwayPaths } from "./districts";
import { waterfrontPlan } from "./waterfront";

/** Half the ribbon's width in cells (three/scenery.ts HIGHWAY_WIDTH = 1.35 cells), plus kerb. */
const HALF = 0.675 + 0.06;

type Pt = readonly [number, number];

let trimmed: Pt[][] | null = null;
/** Highways with the stretches past the coastal road cut off (they end at it, not in the sea). */
export function highwaysTrimmed(): Pt[][] {
  if (trimmed) return trimmed;
  const plan = waterfrontPlan();
  const walk = plan.walk;
  // The coastal road and the corniche between it and the sea.
  const seaSide = (c: number, r: number) => {
    let best = Infinity,
      bi = 0;
    walk.forEach(([wc, wr], i) => {
      const d = Math.hypot(c - wc, r - wr);
      if (d < best) {
        best = d;
        bi = i;
      }
    });
    if (best > 3) return false;
    // Nearer the corniche than the road is: past the road, toward the sea.
    const [rc, rr] = plan.road[bi]!;
    return Math.hypot(c - wc0(bi), r - wr0(bi)) < Math.hypot(rc - wc0(bi), rr - wr0(bi)) + 0.2 || best < 1.2;
  };
  const wc0 = (i: number) => walk[i]![0],
    wr0 = (i: number) => walk[i]![1];
  const out: Pt[][] = [];
  for (const path of highwayPaths()) {
    // Resample, then keep the parts on the city side of the coastal road.
    const dense: [number, number][] = [];
    for (let i = 0; i + 1 < path.length; i += 1) {
      const [c0, r0] = path[i]!,
        [c1, r1] = path[i + 1]!;
      const n = Math.max(1, Math.ceil(Math.hypot(c1 - c0, r1 - r0) / 0.5));
      for (let k = 0; k < n; k += 1) dense.push([c0 + ((c1 - c0) * k) / n, r0 + ((r1 - r0) * k) / n]);
    }
    dense.push([...path[path.length - 1]!] as [number, number]);
    let cur: [number, number][] = [];
    for (const p of dense) {
      if (!seaSide(p[0], p[1])) cur.push(p);
      else {
        if (cur.length > 2) out.push(cur);
        cur = [];
      }
    }
    if (cur.length > 2) out.push(cur);
  }
  trimmed = out;
  return out;
}

export function ribbonPaths(
  district: string | null | undefined,
  waterfront: boolean | undefined,
  highways = true,
): Pt[][] {
  if (district !== "free") return [];
  if (!highways) return waterfront ? [waterfrontPlan().road] : [];
  return waterfront ? [...highwaysTrimmed(), waterfrontPlan().road] : highwayPaths();
}

const memo = new Map<string, { core: Set<string>; near: Set<string> }>();

/**
 * `core`: cells the ribbon's asphalt reaches (no grid road drawn, no building).
 * `near`: core plus a cell's margin (new blocks and their streets stay out).
 */
let last: { district: unknown; wf: boolean; hw: boolean; out: { core: Set<string>; near: Set<string> } } | null = null;
export function ribbonFootprint(district: string | null | undefined, waterfront: boolean | undefined, highways = true) {
  // Called for every candidate lot: answer the common repeat without building a key.
  if (last && last.district === district && last.wf === !!waterfront && last.hw === highways) return last.out;
  const r = footprintOf(district, waterfront, highways);
  last = { district, wf: !!waterfront, hw: highways, out: r };
  return r;
}

function footprintOf(district: string | null | undefined, waterfront: boolean | undefined, highways: boolean) {
  const key = `${district}|${!!waterfront}|${highways}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const core = new Set<string>();
  const near = new Set<string>();
  const CORE = HALF + 0.35,
    NEAR = HALF + 1.4;
  for (const path of ribbonPaths(district, waterfront, highways))
    for (let i = 0; i + 1 < path.length; i += 1) {
      const [ac, ar] = path[i]!,
        [bc, br] = path[i + 1]!;
      const dc = bc - ac,
        dr = br - ar,
        len2 = dc * dc + dr * dr || 1;
      const c0 = Math.floor(Math.min(ac, bc) - NEAR),
        c1 = Math.ceil(Math.max(ac, bc) + NEAR),
        r0 = Math.floor(Math.min(ar, br) - NEAR),
        r1 = Math.ceil(Math.max(ar, br) + NEAR);
      for (let r = r0; r <= r1; r += 1)
        for (let c = c0; c <= c1; c += 1) {
          const t = Math.max(0, Math.min(1, ((c - ac) * dc + (r - ar) * dr) / len2));
          const d = Math.hypot(c - (ac + dc * t), r - (ar + dr * t));
          if (d < NEAR) near.add(`${c},${r}`);
          if (d < CORE) core.add(`${c},${r}`);
        }
    }
  const out = { core, near };
  memo.set(key, out);
  return out;
}
