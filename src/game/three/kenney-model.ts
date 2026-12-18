import * as THREE from "three";
import { KENNEY_BIN, KENNEY_META, KENNEY_PALETTE } from "./kenney-data.ts";

/**
 * Professional city buildings from Kenney's City Kit (CC0), used for the
 * ordinary growth zones (homes, shops, offices, industry). Each model is
 * centred on its plot, fitted to the plot footprint and stretched gently to
 * the height of its level, on a pale paved forecourt.
 */

type Pick = { name: string; height: number; turn?: number };

const PICKS: Record<string, Pick[]> = {
  apartments: [
    { name: "building-h", height: 1.9 },
    { name: "building-i", height: 2.3 },
    { name: "building-l", height: 2.8 },
    { name: "building-m", height: 4.3 },
    { name: "building-skyscraper-c", height: 6.4 },
  ],
  shop: [
    { name: "building-k", height: 1.35 },
    { name: "building-j", height: 1.55 },
    { name: "building-n", height: 2.0 },
    { name: "building-skyscraper-a", height: 4.0 },
    { name: "building-skyscraper-e", height: 6.0 },
  ],
  tower: [
    { name: "building-skyscraper-a", height: 3.4 },
    { name: "building-skyscraper-e", height: 4.0 },
    { name: "building-skyscraper-c", height: 4.6 },
    { name: "building-skyscraper-b", height: 5.6 },
    { name: "building-skyscraper-d", height: 7.4 },
  ],
  factory: [
    { name: "building-a", height: 1.5 },
    { name: "building-a", height: 1.6 },
    { name: "building-r", height: 1.6 },
    { name: "building-c", height: 1.7 },
    { name: "building-c", height: 1.8 },
  ],
};

/** Facade stone per zone, replacing the kit's charcoal panels. */
const TINT: Record<string, [number, number, number]> = {
  apartments: [224, 204, 170],
  shop: [212, 184, 150],
};

export const KENNEY_KINDS = Object.keys(PICKS);

let bytes: Uint8Array | null = null;
const decode = () => {
  if (bytes) return bytes;
  if (typeof atob === "function") {
    const s = atob(KENNEY_BIN);
    bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  } else bytes = new Uint8Array(Buffer.from(KENNEY_BIN, "base64"));
  return bytes;
};

const linear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
};

const empty = () => {
  const e = new THREE.BufferGeometry();
  e.setAttribute("position", new THREE.Float32BufferAttribute([], 3));
  e.setAttribute("normal", new THREE.Float32BufferAttribute([], 3));
  e.setAttribute("color", new THREE.Float32BufferAttribute([], 3));
  e.setAttribute("uv", new THREE.Float32BufferAttribute([], 2));
  e.setIndex([]);
  return e;
};

/** Paved forecourt under the building, with a slightly darker kerb edge. */
function forecourt(rich: boolean): { pos: number[]; col: number[]; idx: number[] } {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const box = (cx: number, y0: number, cz: number, w: number, h: number, d: number, rgb: number[]) => {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, y1 = y0 + h;
    const quads = [
      [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]],
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
      [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
    ];
    for (const q of quads) {
      const b = pos.length / 3;
      for (const v of q) { pos.push(...v); col.push(...rgb); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  };
  const sq = (v: number[]) => v.map((x) => x * x);
  if (rich) {
    // Planters with clipped shrubs and two street lamps along the front edge.
    for (const x of [-0.78, 0.78]) {
      box(x, 0.065, 0.8, 0.22, 0.07, 0.22, sq([0.78, 0.74, 0.66]));
      box(x, 0.135, 0.8, 0.16, 0.1, 0.16, sq([0.36, 0.55, 0.3]));
      box(x * 0.55, 0.065, 0.86, 0.025, 0.42, 0.025, sq([0.3, 0.32, 0.35]));
      box(x * 0.55, 0.47, 0.86, 0.07, 0.03, 0.07, sq([0.98, 0.94, 0.8]));
    }
  }
  const slab = (w: number, h: number, y0: number, rgb: number[]) => {
    const x = w / 2, z = w / 2, y1 = y0 + h;
    // top + four sides (no bottom)
    const quads = [
      [[-x, y1, -z], [-x, y1, z], [x, y1, z], [x, y1, -z]],
      [[-x, y0, z], [x, y0, z], [x, y1, z], [-x, y1, z]],
      [[x, y0, -z], [-x, y0, -z], [-x, y1, -z], [x, y1, -z]],
      [[x, y0, z], [x, y0, -z], [x, y1, -z], [x, y1, z]],
      [[-x, y0, -z], [-x, y0, z], [-x, y1, z], [-x, y1, -z]],
    ];
    for (const q of quads) {
      const b = pos.length / 3;
      for (const v of q) { pos.push(...v); col.push(...rgb); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  };
  slab(1.98, 0.045, 0, [0.62, 0.6, 0.56].map((v) => v * v));
  slab(1.86, 0.02, 0.045, [0.86, 0.83, 0.77].map((v) => v * v));
  return { pos, col, idx };
}

export function kenneyModel(kind: string, level: number, detail: number) {
  const picks = PICKS[kind];
  if (!picks || detail > 2) return undefined;
  const pick = picks[Math.max(0, Math.min(picks.length - 1, level - 1))]!;
  const m = KENNEY_META[pick.name];
  if (!m) return undefined;
  const b = decode();
  const pos = new Int16Array(b.buffer, b.byteOffset + m.p, m.v * 3);
  const idx = new Uint16Array(b.buffer, b.byteOffset + m.x, m.i);
  const col = new Uint8Array(b.buffer, b.byteOffset + m.c, m.v);
  const [sx, sy, sz] = m.s as [number, number, number];
  const fit = 1.78 / Math.max(sx, sz);
  // Stretch toward the level's height, but never distort more than ±35 %.
  const stretch = Math.max(0.75, Math.min(1.35, pick.height / (sy * fit)));
  const lift = 0.065;
  const base = forecourt(detail === 0);
  const count = m.v + base.pos.length / 3;
  const p = new Float32Array(count * 3), c = new Float32Array(count * 3);
  const tint = TINT[kind];
  for (let i = 0; i < m.v; i++) {
    p[i * 3] = (pos[i * 3]! / 4000) * fit;
    p[i * 3 + 1] = (pos[i * 3 + 1]! / 4000) * fit * stretch + lift;
    p[i * 3 + 2] = (pos[i * 3 + 2]! / 4000) * fit;
    const k = col[i]! * 3;
    let r = KENNEY_PALETTE[k]!, gr = KENNEY_PALETTE[k + 1]!, bl = KENNEY_PALETTE[k + 2]!;
    // The kit's charcoal facades become Gulf stone (keeps the kit's light/shade steps).
    if (tint && Math.max(r, gr, bl) < 96 && Math.max(r, gr, bl) - Math.min(r, gr, bl) < 26) {
      const f = 0.72 + (Math.max(r, gr, bl) / 96) * 0.28;
      r = tint[0] * f; gr = tint[1] * f; bl = tint[2] * f;
    }
    c[i * 3] = linear(r);
    c[i * 3 + 1] = linear(gr);
    c[i * 3 + 2] = linear(bl);
  }
  p.set(base.pos, m.v * 3);
  c.set(base.col, m.v * 3);
  const index = new Uint32Array(m.i + base.idx.length);
  index.set(idx);
  for (let i = 0; i < base.idx.length; i++) index[m.i + i] = base.idx[i]! + m.v;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return { opaque: g, metal: empty(), glass: empty(), windows: empty() };
}
