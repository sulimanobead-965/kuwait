import { premiumPalm } from "./premium-palm";
import { premiumModel } from "./premium-model";
import { kenneyModel } from "./kenney-model.ts";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Kind } from "@/game/catalog";
import type { CityMaterials } from "./palette.ts";
import { PALETTE as P } from "./palette.ts";
import { vehiclePieces } from "./vehicle-geo.ts";

type Geo = THREE.BufferGeometry;
export type ModelBucket = "opaque" | "metal" | "glass" | "windows";
export type ModelParts = Record<ModelBucket, Geo[]>;
export type BuildingModel = { opaque: Geo; metal: Geo; glass: Geo; windows: Geo };

function emptyParts(): ModelParts {
  return { opaque: [], metal: [], glass: [], windows: [] };
}

function color(g: Geo, value: string) {
  const c = new THREE.Color(value);
  const array = new Float32Array(g.attributes.position!.count * 3);
  for (let i = 0; i < array.length; i += 3) {
    array[i] = c.r;
    array[i + 1] = c.g;
    array[i + 2] = c.b;
  }
  // BufferGeometry requires the same channels across every batched primitive.
  // These models are solid-color meshes, so unused UVs are deterministic zeros.
  if (!g.attributes.uv)
    g.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position!.count * 2), 2),
    );
  g.setAttribute("color", new THREE.BufferAttribute(array, 3));
  return g;
}

function place(g: Geo, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0, rz = 0) {
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

function box(
  p: ModelParts,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tint: string = P.limestone,
  bucket: ModelBucket = "opaque",
) {
  const small = Math.min(w, h, d);
  const geo =
    roundNow && small > 0.02
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(0.03, small * 0.22))
      : new THREE.BoxGeometry(w, h, d);
  p[bucket].push(color(place(geo, x, y, z), tint));
}

/**
 * "Polished" style: rounded box edges and ambient occlusion baked into the
 * vertex colours (corners, ground contact and recesses darken), close up only.
 */
let polish = false;
let roundNow = false;
export function setModelPolish(on: boolean) {
  if (polish === on) return;
  polish = on;
  cache.clear();
  heights.clear();
}

/** Darken vertices that are hemmed in by the model's own geometry or the ground. */
function bakeOcclusion(geos: Geo[]) {
  const box3 = new THREE.Box3();
  for (const g of geos) {
    if (!g.attributes.position?.count) continue;
    g.computeBoundingBox();
    box3.union(g.boundingBox!);
  }
  if (box3.isEmpty()) return;
  const V = 0.035;
  const min = box3.min.clone().subScalar(0.2);
  const size = box3.getSize(new THREE.Vector3()).addScalar(0.4);
  const nx = Math.ceil(size.x / V),
    ny = Math.ceil(size.y / V),
    nz = Math.ceil(size.z / V);
  const grid = new Uint8Array(nx * ny * nz);
  const cell = (x: number, y: number, z: number) => {
    const i = Math.floor((x - min.x) / V),
      j = Math.floor((y - min.y) / V),
      k = Math.floor((z - min.z) / V);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return -1;
    return (j * nz + k) * nx + i;
  };
  // Mark the cells every surface passes through.
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    q = new THREE.Vector3();
  for (const g of geos) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const idx = g.index;
    const tris = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < tris; t += 1) {
      const ia = idx ? idx.getX(t * 3) : t * 3,
        ib = idx ? idx.getX(t * 3 + 1) : t * 3 + 1,
        ic = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.fromBufferAttribute(pos, ia);
      b.fromBufferAttribute(pos, ib);
      c.fromBufferAttribute(pos, ic);
      const n = Math.min(40, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / (V * 0.7)) + 1);
      for (let u = 0; u <= n; u += 1)
        for (let v = 0; u + v <= n; v += 1) {
          q.copy(a)
            .multiplyScalar(1 - (u + v) / n)
            .addScaledVector(b, u / n)
            .addScaledVector(c, v / n);
          const k = cell(q.x, q.y, q.z);
          if (k >= 0) grid[k] = 1;
        }
    }
  }
  // Sample a hemisphere of directions around each vertex normal.
  const dirs: THREE.Vector3[] = [];
  for (let i = 0; i < 14; i += 1) {
    const y = 1 - (i + 0.5) / 14;
    const r = Math.sqrt(1 - y * y),
      phi = i * 2.399963;
    dirs.push(new THREE.Vector3(Math.cos(phi) * r, y, Math.sin(phi) * r));
  }
  const steps = [0.07, 0.13, 0.21, 0.32];
  const nrm = new THREE.Vector3(),
    tan = new THREE.Vector3(),
    bit = new THREE.Vector3(),
    d = new THREE.Vector3();
  for (const g of geos) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const nor = g.attributes.normal as THREE.BufferAttribute | undefined;
    const col = g.attributes.color as THREE.BufferAttribute | undefined;
    if (!nor || !col) continue;
    for (let i = 0; i < pos.count; i += 1) {
      a.fromBufferAttribute(pos, i);
      nrm.fromBufferAttribute(nor, i).normalize();
      tan.set(Math.abs(nrm.y) < 0.9 ? 0 : 1, Math.abs(nrm.y) < 0.9 ? 1 : 0, 0).cross(nrm).normalize();
      bit.crossVectors(nrm, tan);
      let blocked = 0;
      for (const s of dirs) {
        d.set(0, 0, 0).addScaledVector(tan, s.x).addScaledVector(nrm, s.y).addScaledVector(bit, s.z);
        for (let k = 0; k < steps.length; k += 1) {
          q.copy(a).addScaledVector(nrm, V * 1.2).addScaledVector(d, steps[k]!);
          const ci = cell(q.x, q.y, q.z);
          if (q.y < 0.005 || (ci >= 0 && grid[ci])) {
            blocked += 1 - k * 0.18;
            break;
          }
        }
      }
      const ao = 1 - Math.min(1, blocked / dirs.length) * 0.95;
      col.setXYZ(i, col.getX(i) * ao, col.getY(i) * ao, col.getZ(i) * ao);
    }
    col.needsUpdate = true;
  }
}

function cyl(
  p: ModelParts,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  tint: string = P.limestone,
  rb = r,
  segments = 12,
  bucket: ModelBucket = "opaque",
) {
  p[bucket].push(color(place(new THREE.CylinderGeometry(r, rb, h, segments), x, y, z), tint));
}

function ball(
  p: ModelParts,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  tint: string,
  detail: number,
  bucket: ModelBucket = "opaque",
) {
  p[bucket].push(
    color(
      place(
        new THREE.SphereGeometry(1, detail === 0 ? 12 : 8, detail === 0 ? 8 : 5),
        x,
        y,
        z,
        rx,
        ry,
        rz,
      ),
      tint,
    ),
  );
}

function cone(
  p: ModelParts,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  tint: string,
  detail = 8,
) {
  p[bucketWith(tint)].push(color(place(new THREE.ConeGeometry(r, h, detail), x, y, z), tint));
}

function bucketWith(tint: string): ModelBucket {
  return tint === P.gold ? "metal" : "opaque";
}

function arch(p: ModelParts, x: number, y: number, z: number, w: number, h: number, ry = 0) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h * 0.08);
  shape.quadraticCurveTo(w / 2, h * 0.33, 0, h / 2);
  shape.quadraticCurveTo(-w / 2, h * 0.33, -w / 2, h * 0.08);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.035,
    bevelEnabled: false,
    curveSegments: 4,
  });
  geo.rotateY(ry);
  geo.translate(x, y, z);
  p.windows.push(color(geo, P.glass));
}

function window(p: ModelParts, x: number, y: number, z: number, w = 0.16, h = 0.23, ry = 0) {
  const geo = new THREE.BoxGeometry(w, h, 0.035);
  geo.rotateY(ry);
  geo.translate(x, y, z);
  p.windows.push(color(geo, P.gold));
}

function fourWindows(p: ModelParts, y: number, w: number, d: number, cols: number, height = 0.2) {
  for (let i = 0; i < cols; i += 1) {
    const t = (i + 1) / (cols + 1) - 0.5;
    window(p, t * w, y, d / 2 + 0.022, Math.min(0.16, w / (cols * 2)), height);
    window(p, t * w, y, -d / 2 - 0.022, Math.min(0.16, w / (cols * 2)), height);
    window(p, w / 2 + 0.022, y, t * d, Math.min(0.16, d / (cols * 2)), height, Math.PI / 2);
    window(p, -w / 2 - 0.022, y, t * d, Math.min(0.16, d / (cols * 2)), height, Math.PI / 2);
  }
}

function parapet(p: ModelParts, w: number, d: number, y: number, tint: string = P.paleStone) {
  box(p, 0, y, d / 2, w, 0.1, 0.09, tint);
  box(p, 0, y, -d / 2, w, 0.1, 0.09, tint);
  box(p, w / 2, y, 0, 0.09, 0.1, d, tint);
  box(p, -w / 2, y, 0, 0.09, 0.1, d, tint);
}

function villa(p: ModelParts, detail: number) {
  // Traditional Kuwaiti courtyard house: open centre, four low wings, dark wood,
  // carved lattice wind tower and the characteristic crenellated roofline.
  const wall = P.plaster;
  box(p, 0, 0.055, 0, 2.02, 0.11, 1.94, P.sand);
  box(p, 0, 0.115, 0.04, 0.98, 0.035, 1.23, P.paleStone);
  box(p, 0, 0.63, -0.66, 1.96, 1.02, 0.52, wall);
  box(p, -0.77, 0.51, 0.1, 0.42, 0.78, 1.0, wall);
  box(p, 0.77, 0.51, 0.1, 0.42, 0.78, 1.0, wall);
  // Entrance pieces leave a real opening rather than a solid rectangular cube.
  for (const x of [-0.6, 0.6]) box(p, x, 0.49, 0.72, 0.76, 0.74, 0.43, wall);
  box(p, 0, 0.94, 0.72, 0.46, 0.35, 0.43, wall);
  box(p, 0, 0.12, 0.01, 0.41, 0.055, 0.41, P.limestone);
  box(p, 0, 0.154, 0.01, 0.36, 0.025, 0.105, P.blue, "glass");
  box(p, 0, 0.154, 0.01, 0.105, 0.025, 0.36, P.blue, "glass");
  const courtyardPalm = (scale: number) => {
    cyl(p, 0.29, 0.14 + scale * 0.32, 0.24, 0.025 * scale, 0.64 * scale, P.trunk, 0.046 * scale, 7);
    for (let i = 0; i < 7; i += 1) {
      const a = (i * Math.PI * 2) / 7;
      box(
        p,
        0.29 + Math.cos(a) * 0.13,
        0.79,
        0.24 + Math.sin(a) * 0.13,
        0.25 * scale,
        0.065,
        0.082,
        i % 2 ? P.leaf : P.leafLight,
      );
    }
  };
  courtyardPalm(0.8);
  woodDoor(p, 0, 0.51, 0.942, 0.37, 0.69);
  for (const x of [-0.25, 0.25]) {
    cyl(p, x, 0.46, 0.996, 0.032, 0.66, P.paleStone, 0.033, 8);
    box(p, x, 0.58, 0.956, 0.065, 0.13, 0.073, P.gold, "windows");
  }
  box(p, 0, 0.81, 0.98, 0.65, 0.095, 0.17, wall);
  for (const x of [-0.64, 0.64]) woodDoor(p, x, 0.55, 0.942, 0.18, 0.32);
  for (const z of [-0.22, 0.22]) {
    const side = new THREE.BoxGeometry(0.035, 0.25, 0.19);
    p.opaque.push(color(place(side, -0.987, 0.55, z), P.wood));
    for (let n = 0; n < 3; n += 1) box(p, -1.009, 0.46 + n * 0.085, z, 0.022, 0.021, 0.22, P.trunk);
    for (const n of [-0.055, 0.055]) box(p, -1.011, 0.55, z + n, 0.024, 0.27, 0.018, P.trunk);
  }
  for (const z of [-0.78, -0.57])
    for (const x of [-0.62, 0.03, 0.64]) woodDoor(p, x, 0.75, z, 0.2, 0.29);
  if (detail < 2) {
    parapet(p, 1.96, 0.57, 1.25, P.plaster);
    for (const side of [-0.77, 0.77]) {
      box(p, side, 1.0, 0.6, 0.45, 0.1, 0.09, P.plaster);
      box(p, side, 1.0, -0.4, 0.45, 0.1, 0.09, P.plaster);
      box(p, side - 0.225, 1.0, 0.1, 0.09, 0.1, 1.0, P.plaster);
      box(p, side + 0.225, 1.0, 0.1, 0.09, 0.1, 1.0, P.plaster);
    }
    toothParapet(p, -0.98, 0.1, 1.065, 0.09, 0.95, 0);
    toothParapet(p, 0.98, 0.1, 1.065, 0.09, 0.95, 0);
    box(p, -0.6, 0.88, 0.72, 0.76, 0.07, 0.43, wall);
    box(p, 0.6, 0.88, 0.72, 0.76, 0.07, 0.43, wall);
    toothParapet(p, -0.6, 0.94, 0.94, 0.75, 0.08, 0);
    toothParapet(p, 0.6, 0.94, 0.94, 0.75, 0.08, 0);
    // Raised mashrabiya wind tower, screened on two visible facades.
    box(p, -0.46, 1.38, -0.65, 0.42, 0.43, 0.38, wall);
    box(p, -0.46, 1.42, -0.445, 0.29, 0.27, 0.035, P.wood);
    box(p, -0.235, 1.42, -0.65, 0.035, 0.27, 0.29, P.wood);
    for (const n of [-0.1, 0, 0.1]) {
      box(p, -0.46 + n, 1.42, -0.419, 0.018, 0.29, 0.021, P.trunk);
      box(p, -0.21, 1.42, -0.65 + n, 0.021, 0.29, 0.018, P.trunk);
    }
    toothParapet(p, -0.46, -0.65, 1.63, 0.48, 0.44, 0);
    box(p, 0.49, 1.2, -0.64, 0.3, 0.035, 0.26, P.pavement);
    box(p, 0.49, 1.245, -0.64, 0.2, 0.06, 0.17, P.paleStone);
    box(p, 1.02, 0.09, 0.4, 0.28, 0.12, 0.57, P.sand);
    ball(p, 1.05, 0.25, 0.54, 0.15, 0.22, 0.18, P.leaf, detail);
  }
}

function woodDoor(p: ModelParts, x: number, y: number, z: number, w: number, h: number) {
  box(p, x, y, z, w + 0.06, h + 0.06, 0.043, P.paleStone);
  box(p, x, y, z + 0.027, w, h, 0.039, P.wood);
  for (const shift of [-w * 0.24, w * 0.24])
    box(p, x + shift, y, z + 0.051, 0.022, h * 0.94, 0.02, P.trunk);
  box(p, x, y + h * 0.22, z + 0.055, w, 0.028, 0.02, P.trunk);
}

function toothParapet(
  p: ModelParts,
  x: number,
  z: number,
  y: number,
  w: number,
  d: number,
  detail: number,
) {
  box(p, x, y - 0.095, z, w, 0.11, d, P.plaster);
  const count = Math.max(1, Math.ceil(w / (detail === 0 ? 0.17 : 0.27)));
  for (let i = 0; i < count; i += 1) {
    const xx = x - w / 2 + ((i + 0.5) * w) / count;
    box(p, xx, y, z, (w / count) * 0.58, 0.12, Math.max(d, 0.065), P.plaster);
  }
}

function modern(p: ModelParts, detail: number) {
  // Modern Kuwaiti villa from the reference: recessed volumes, balcony glazing,
  // offset parapets and a timber front door, not a teal slab.
  box(p, 0, 0.07, 0, 1.98, 0.14, 1.78, P.pavement);
  box(p, -0.24, 0.58, -0.2, 1.18, 1.0, 1.24, P.plaster);
  box(p, -0.27, 1.22, -0.26, 1.29, 0.31, 1.19, P.plaster);
  box(p, 0.59, 0.6, 0.16, 0.62, 0.98, 0.94, P.dark);
  box(p, 0.59, 1.21, 0.1, 0.65, 0.18, 1.03, P.plaster);
  box(p, 0.25, 1.45, -0.16, 1.45, 0.13, 1.51, P.dark);
  box(p, 0.5, 0.99, 0.39, 0.89, 0.095, 0.53, P.plaster);
  box(p, 0.51, 0.57, 0.635, 0.73, 0.64, 0.036, P.glass, "glass");
  box(p, 0.51, 0.57, 0.66, 0.041, 0.68, 0.05, P.black);
  box(p, -0.39, 0.47, 0.441, 0.3, 0.65, 0.058, P.trunk);
  for (const n of [-0.08, 0.08]) box(p, -0.39 + n, 0.47, 0.476, 0.025, 0.55, 0.025, P.wood);
  box(p, -0.4, 1.19, 0.347, 0.7, 0.19, 0.037, P.glass, "glass");
  box(p, 0.64, 1.18, 0.632, 0.53, 0.04, 0.04, P.gold, "windows");
  box(p, -0.21, 1.027, 0.4, 1.21, 0.04, 0.04, P.gold, "windows");
  box(p, 0.68, 0.5, 0.64, 0.07, 0.14, 0.055, P.gold, "windows");
  if (detail < 2) {
    box(p, 0.48, 1.101, 0.635, 0.87, 0.22, 0.024, P.glass, "glass");
    box(p, 0.924, 1.101, 0.403, 0.024, 0.22, 0.46, P.glass, "glass");
    for (const x of [0.048, 0.48, 0.922])
      box(p, x, 1.1, 0.647, 0.025, 0.275, 0.028, P.dark, "metal");
    box(p, 0.49, 1.235, 0.649, 0.93, 0.03, 0.032, P.dark, "metal");
    box(p, -0.74, 0.51, 0.32, 0.041, 0.63, 1.01, P.black);
    for (let i = 0; i < 5; i += 1)
      box(p, -0.772, 0.51, -0.065 + i * 0.18, 0.028, 0.57, 0.047, P.dark);
    box(p, -0.78, 0.88, -0.02, 0.12, 0.95, 0.99, P.plaster);
    parapet(p, 1.41, 1.46, 1.535, P.plaster);
    box(p, -0.29, 1.585, -0.55, 0.39, 0.25, 0.32, P.paleStone);
    box(p, -0.29, 1.73, -0.55, 0.46, 0.045, 0.39, P.dark);
    if (detail === 0) {
      for (let i = 0; i < 4; i += 1)
        box(p, -0.41 + i * 0.08, 1.76, -0.55, 0.023, 0.023, 0.26, P.silver, "metal");
      for (const x of [-0.12, 0.81]) box(p, x, 0.55, 0.7, 0.07, 0.17, 0.07, P.gold, "windows");
    }
  }
}

function apartments(p: ModelParts, detail: number, level: number) {
  const floors = detail === 2 ? 3 : Math.min(4, level + 1);
  const h = floors * 0.48;
  const w = 1.44,
    d = 1.14;
  box(p, 0, 0.065, 0, 1.92, 0.13, 1.76, P.pavement);
  box(p, 0, h / 2 + 0.16, -0.05, w, h, d, P.limestone);
  for (const x of [-0.69, 0.69])
    for (const z of [-0.56, 0.46]) box(p, x, h / 2 + 0.16, z, 0.14, h + 0.09, 0.14, P.plaster);
  for (let f = 0; f < floors; f += 1) {
    const y = 0.29 + f * 0.48;
    box(p, 0, y, -0.05, 1.55, 0.075, 1.27, P.plaster);
    if (detail < 2)
      for (const x of [-0.36, 0.36]) {
        box(p, x, y + 0.25, 0.537, 0.34, 0.28, 0.044, P.glass, "glass");
        box(p, x, y + 0.09, 0.594, 0.49, 0.07, 0.19, P.plaster);
        box(p, x, y + 0.215, 0.684, 0.46, 0.035, 0.032, P.white, "metal");
        for (const dx of [-0.21, 0, 0.21])
          box(p, x + dx, y + 0.148, 0.682, 0.027, 0.18, 0.031, P.white, "metal");
        box(p, x, y + 0.25, 0.568, 0.025, 0.28, 0.026, P.white);
      }
    for (const z of [-0.32, 0.09]) {
      box(p, 0.744, y + 0.24, z, 0.035, 0.22, 0.28, P.glass, "glass");
      box(p, 0.769, y + 0.24, z, 0.03, 0.255, 0.32, P.plaster);
      box(p, 0.793, y + 0.24, z, 0.021, 0.2, 0.25, P.glass, "glass");
    }
  }
  const roof = 0.17 + h;
  parapet(p, 1.47, 1.23, roof + 0.13, P.plaster);
  if (detail === 0) {
    // The signature rooftop tank and mechanical dish distinguish a Kuwait apartment.
    for (const x of [0.32, 0.58])
      for (const z of [-0.39, -0.11])
        box(p, x, roof + 0.13, z, 0.035, 0.25, 0.035, P.dark, "metal");
    cyl(p, 0.45, roof + 0.39, -0.25, 0.32, 0.46, P.white, 0.28, 16);
    cyl(p, 0.45, roof + 0.28, -0.25, 0.324, 0.07, P.paleStone, 0.324, 16);
    cyl(p, -0.37, roof + 0.17, -0.23, 0.04, 0.3, P.dark, 0.04, 8);
    const dish = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.32);
    dish.scale(0.28, 0.1, 0.28);
    dish.rotateX(-0.62);
    dish.translate(-0.37, roof + 0.34, -0.23);
    p.metal.push(color(dish, P.paleStone));
    box(p, 0.49, roof + 0.12, 0.31, 0.35, 0.15, 0.22, P.pavement);
  }
}

function shop(p: ModelParts, detail: number) {
  box(p, 0, 0.12, 0, 1.65, 0.24, 1.28, P.sand);
  box(p, 0, 0.52, -0.12, 1.42, 0.8, 0.88, P.paleStone);
  box(p, 0, 0.47, 0.34, 1.26, 0.52, 0.04, P.glass, "glass");
  box(p, 0, 0.89, 0.41, 1.51, 0.18, 0.24, P.gulf);
  box(p, 0, 0.97, -0.1, 1.55, 0.1, 1.04, P.plaster);
  if (detail === 0) {
    for (let i = 0; i < 6; i += 1)
      box(p, -0.6 + i * 0.24, 0.79, 0.5, 0.11, 0.33, 0.34, i % 2 ? P.white : P.gold);
    for (const x of [-0.44, 0, 0.44]) window(p, x, 0.49, 0.38, 0.26, 0.36);
    box(p, -0.43, 0.43, -0.594, 0.35, 0.48, 0.03, P.dark);
    cyl(p, 0.46, 1.1, -0.1, 0.17, 0.2, P.dark, 0.17, 10, "metal");
  }
}

function tower(p: ModelParts, detail: number, level: number) {
  // Office reference: pale structural grid around blue windows, and a real
  // mechanical roof. It should not read as another pointed dark teal tower.
  const h = detail === 2 ? 2.65 : 2.45 + level * 0.27;
  const w = 1.15,
    d = 0.98,
    y = h / 2 + 0.2;
  box(p, 0, 0.11, 0, 1.84, 0.22, 1.57, P.pavement);
  box(p, 0, y, -0.02, w, h, d, P.glass, "glass");
  const floors = detail === 0 ? 7 : 4;
  for (let f = 0; f <= floors; f += 1)
    box(p, 0, 0.23 + (f * h) / floors, -0.02, 1.35, 0.065, 1.15, P.plaster);
  for (const x of [-0.57, -0.18, 0.18, 0.57])
    for (const z of [-0.49, 0.49]) box(p, x, y, z, 0.065, h, 0.064, P.plaster);
  for (const z of [-0.29, 0, 0.29])
    for (const x of [-0.61, 0.61]) box(p, x, y, z, 0.068, h, 0.065, P.plaster);
  const roof = h + 0.2;
  box(p, 0, roof + 0.05, 0, 1.43, 0.1, 1.24, P.plaster);
  box(p, 0, roof + 0.111, 0, 1.22, 0.034, 1.03, P.asphalt);
  parapet(p, 1.43, 1.24, roof + 0.18, P.limestone);
  cyl(p, -0.26, roof + 0.135, -0.02, 0.34, 0.016, P.gold, 0.34, 24);
  if (detail === 0) {
    box(p, -0.26, roof + 0.151, -0.02, 0.052, 0.017, 0.27, P.white);
    box(p, -0.205, roof + 0.151, -0.15, 0.16, 0.017, 0.042, P.white);
    box(p, -0.205, roof + 0.151, 0.11, 0.16, 0.017, 0.042, P.white);
    box(p, -0.134, roof + 0.151, -0.02, 0.042, 0.017, 0.25, P.white);
    box(p, 0.39, roof + 0.19, -0.3, 0.31, 0.16, 0.23, P.dark);
    for (const x of [-0.38, -0.16, 0.06])
      cyl(p, x, roof + 0.23, 0.33, 0.055, 0.22, P.paleStone, 0.055, 8, "metal");
  }
}

function power(p: ModelParts, detail: number) {
  box(p, 0, 0.1, 0, 1.8, 0.2, 1.6, P.pavement);
  box(p, -0.28, 0.39, 0.15, 0.84, 0.58, 1, P.dark);
  for (const x of [-0.5, 0.27]) {
    cyl(p, x, 0.7, -0.15, 0.18, 1, P.paleStone, 0.23, 12, "metal");
    cyl(p, x, 1.3, -0.15, 0.15, 0.3, P.dark, 0.15, 10);
    if (detail === 0) cyl(p, x, 1.48, -0.15, 0.19, 0.07, P.gulf, 0.19, 10, "metal");
  }
  if (detail < 2) {
    for (const x of [0.44, 0.68]) {
      box(p, x, 0.34, 0.49, 0.13, 0.5, 0.14, P.paleStone);
      for (let i = 0; i < (detail === 0 ? 4 : 1); i += 1)
        box(p, x, 0.18 + i * 0.1, 0.49, 0.3, 0.026, 0.22, P.gulf, "metal");
    }
    box(p, 0, 0.55, -0.69, 1.63, 0.05, 0.04, P.gold, "metal");
  }
}

function water(p: ModelParts, detail: number) {
  box(p, 0, 0.1, 0, 1.82, 0.2, 1.46, P.pavement);
  for (const x of [-0.46, 0, 0.46]) {
    cyl(p, x, 0.58, 0, 0.2, 0.9, P.white, 0.2, detail === 0 ? 16 : 10, "metal");
    cone(p, x, 1.13, 0, 0.22, 0.2, P.gulf, 10);
    if (detail === 0) {
      cyl(p, x, 0.76, 0, 0.211, 0.05, P.gulf, 0.211, 12, "metal");
      cyl(p, x, 0.47, 0, 0.211, 0.05, P.gulf, 0.211, 12, "metal");
    }
  }
  box(p, 0, 0.32, 0.47, 1.45, 0.36, 0.26, P.glass, "glass");
  if (detail === 0) {
    const pipe = new THREE.TorusGeometry(0.29, 0.045, 6, 12, Math.PI);
    pipe.rotateX(Math.PI / 2);
    p.metal.push(color(place(pipe, 0, 0.28, 0.59), P.gulf));
  }
}

function civic(p: ModelParts, kind: "police" | "clinic" | "school" | "fire", detail: number) {
  const colorByKind =
    kind === "police" ? P.blue : kind === "clinic" ? P.gulf : kind === "school" ? P.gold : P.red;
  box(p, 0, 0.09, 0, 1.67, 0.18, 1.4, P.sand);
  box(p, 0, 0.46, 0, 1.42, 0.74, 1.08, P.plaster);
  box(p, 0, 0.86, 0, 1.58, 0.12, 1.22, colorByKind);
  if (kind === "fire") {
    box(p, 0, 0.4, 0.557, 0.83, 0.54, 0.04, P.dark);
    box(p, -0.59, 0.66, 0.561, 0.1, 0.19, 0.04, P.gold);
    if (detail === 0) box(p, 0.4, 0.4, 0.58, 0.25, 0.51, 0.05, P.red);
  } else {
    box(p, 0, 0.39, 0.568, 0.23, 0.45, 0.04, P.dark);
    for (const x of [-0.48, 0.48]) window(p, x, 0.51, 0.568, 0.25, 0.27);
  }
  if (detail === 0) {
    if (kind === "clinic") {
      box(p, 0, 0.73, 0.574, 0.34, 0.09, 0.055, P.white);
      box(p, 0, 0.73, 0.576, 0.09, 0.27, 0.055, P.white);
    }
    if (kind === "police") {
      ball(p, 0, 0.76, 0.568, 0.09, 0.1, 0.025, P.blue, 0, "metal");
      box(p, 0.59, 1.07, -0.3, 0.025, 0.34, 0.025, P.paleStone, "metal");
    }
    fourWindows(p, 0.57, 1.12, 1.08, 1, 0.21);
    box(p, -0.42, 0.29, 0.7, 0.42, 0.08, 0.12, P.trunk);
  }
}

/** A framed, lit window on a wall facing angle `a` (0 = +z, π/2 = +x). */
function framedWindow(p: ModelParts, x: number, y: number, z: number, w: number, h: number, a = 0) {
  const g = (gw: number, gh: number, gd: number, off: number, tint: string, bucket: ModelBucket) => {
    const geo = new THREE.BoxGeometry(gw, gh, gd);
    geo.translate(0, 0, off);
    geo.rotateY(a);
    geo.translate(x, y, z);
    p[bucket].push(color(geo, tint));
  };
  g(w + 0.04, h + 0.04, 0.02, 0.0, "#8a7b66", "opaque");
  g(w, h, 0.02, 0.008, P.gold, "windows");
  g(0.012, h, 0.012, 0.022, "#6d604f", "opaque");
  g(w + 0.06, 0.025, 0.05, -0.0 + 0.02, "#d9ccb2", "opaque");
  // the sill sits under the window
  const sill = new THREE.BoxGeometry(w + 0.06, 0.02, 0.05);
  sill.translate(0, -h / 2 - 0.02, 0.02);
  sill.rotateY(a);
  sill.translate(x, y, z);
  p.opaque.push(color(sill, "#d9ccb2"));
  p.opaque.splice(p.opaque.length - 2, 1);
}

function police(p: ModelParts, detail: number) {
  // Police station: a two-storey stone building on a darker base course with
  // framed lit windows, a blue roof slab with a POLICE fascia and an emblem,
  // a yellow awning over a glass entrance, a one-storey side wing, rooftop
  // plant, a car park with marked bays and patrol cars, hedges, palms, lamps.
  const stone = "#e9dfcb",
    base = "#bfae8f",
    blue = "#24508e";
  box(p, 0, 0.055, 0, 1.9, 0.11, 1.9, P.sand);
  // Car park with white bay lines, kerbed by hedges.
  box(p, 0, 0.115, 0.55, 1.84, 0.012, 0.74, "#5a6068");
  if (detail < 2) for (const x of [-0.9, -0.3, 0.3, 0.9]) box(p, x * 0.98, 0.123, 0.5, 0.02, 0.004, 0.5, P.white);
  box(p, 0, 0.12, 0.13, 1.84, 0.03, 0.1, P.paleStone);
  // Main block.
  const bx = -0.15,
    bz = -0.35,
    bw = 1.3,
    bd = 0.8,
    fz = bz + bd / 2;
  box(p, bx, 0.2, bz, bw + 0.02, 0.16, bd + 0.02, base);
  box(p, bx, 0.6, bz, bw, 0.66, bd, stone);
  box(p, bx, 0.6, bz, bw + 0.03, 0.03, bd + 0.03, "#d6c9ae");
  // Roof slab and fascia.
  box(p, bx, 0.96, bz, bw + 0.12, 0.07, bd + 0.12, blue);
  box(p, bx, 1.0, bz, bw + 0.02, 0.02, bd + 0.02, "#d8dde2");
  for (const y of [0.42, 0.76])
    for (const x of [-0.5, -0.3, 0.3, 0.5]) framedWindow(p, bx + x, y, fz + 0.01, 0.13, 0.17);
  if (detail === 0)
    for (const y of [0.42, 0.76]) for (const z of [-0.2, 0.1]) framedWindow(p, bx + bw / 2 + 0.01, y, bz + z, 0.13, 0.17, Math.PI / 2);
  // Entrance: glass doors, yellow awning, POLICE sign, emblem.
  box(p, bx, 0.36, fz + 0.012, 0.3, 0.36, 0.02, "#3c7fa0", "glass");
  box(p, bx, 0.36, fz + 0.02, 0.012, 0.36, 0.012, P.silver, "metal");
  const awn = new THREE.BoxGeometry(0.46, 0.025, 0.2);
  awn.rotateX(0.28);
  awn.translate(bx, 0.58, fz + 0.1);
  p.opaque.push(color(awn, "#f0b92a"));
  box(p, bx, 0.86, fz + 0.03, 0.62, 0.13, 0.03, blue);
  if (detail === 0) letters(p, "POLICE", bx, 0.86, fz + 0.05, 0.13, P.white);
  faceDisc(p, bx, 1.1, fz - 0.02, 0.075, Math.PI / 2, "#d8dde2", 16, "metal");
  faceDisc(p, bx, 1.1, fz - 0.008, 0.05, Math.PI / 2, blue, 16);
  box(p, bx, 1.06, fz - 0.03, 0.04, 0.12, 0.04, "#d8dde2");
  // Side wing.
  const wx = bx + bw / 2 + 0.27;
  box(p, wx, 0.2, bz + 0.05, 0.56, 0.16, 0.66, base);
  box(p, wx, 0.4, bz + 0.05, 0.54, 0.26, 0.64, stone);
  box(p, wx, 0.56, bz + 0.05, 0.6, 0.05, 0.7, blue);
  for (const x of [-0.12, 0.12]) framedWindow(p, wx + x, 0.4, bz + 0.38, 0.14, 0.15);
  if (detail === 0) framedWindow(p, wx + 0.28, 0.4, bz + 0.05, 0.16, 0.15, Math.PI / 2);
  // Rooftop plant and mast.
  if (detail < 2) {
    box(p, bx - 0.35, 1.06, bz - 0.15, 0.22, 0.1, 0.16, "#c9cfd3", "metal");
    box(p, bx + 0.3, 1.05, bz - 0.2, 0.16, 0.08, 0.16, "#c9cfd3", "metal");
    cyl(p, bx + 0.5, 1.25, bz - 0.25, 0.006, 0.5, P.silver, 0.01, 4, "metal");
  }
  // Patrol cars in the bays.
  const cars = detail === 0 ? [-0.6, 0, 0.6] : detail === 1 ? [-0.6, 0.6] : [];
  for (const x of cars) vehicle(p, x, 0.52, 0.125, 0, "#f4f4f4", detail, "police");
  if (detail < 2) flag(p, -0.92, -0.05, 0.11, 1.0);
  if (detail === 0) {
    for (const [x, z] of [[-0.88, -0.85], [0.88, -0.85]] as const) palm(p, x, z, 0.42);
    // Hedges along the front kerb.
    for (const x of [-0.7, 0.7]) box(p, x, 0.17, 0.94, 0.42, 0.1, 0.08, "#4e8c3e");
    lamp(p, -0.92, 0.92, 0.11);
    lamp(p, 0.92, 0.92, 0.11);
  }
}

function fireStation(p: ModelParts, detail: number) {
  // Fire station: white building with a red top, a FIRE sign, two red garage
  // doors with fire engines in front, a hose tower, flag and palms.
  const red = "#c8322e";
  box(p, 0, 0.055, 0, 1.9, 0.11, 1.9, P.sand);
  box(p, 0, 0.12, 0.05, 1.82, 0.03, 1.66, P.paleStone);
  const bz = -0.3,
    fz = bz + 0.47;
  box(p, -0.08, 0.5, bz, 1.4, 0.72, 0.94, "#f6f1e8");
  box(p, -0.08, 0.9, bz, 1.48, 0.08, 1.02, red);
  box(p, -0.08, 0.95, bz, 1.34, 0.03, 0.88, P.paleStone);
  box(p, -0.08, 0.76, fz + 0.012, 1.4, 0.18, 0.025, red);
  if (detail === 0) letters(p, "FIRE", -0.08, 0.76, fz + 0.03, 0.16, P.white);
  for (const x of [-0.42, 0.26]) {
    box(p, x, 0.37, fz + 0.01, 0.52, 0.46, 0.02, red);
    if (detail === 0) for (let i = 1; i < 5; i += 1) box(p, x, 0.14 + i * 0.092, fz + 0.022, 0.5, 0.012, 0.01, "#8e1f1c");
    box(p, x, 0.61, fz + 0.015, 0.56, 0.03, 0.02, P.white);
  }
  // Hose tower.
  box(p, 0.78, 0.66, bz - 0.12, 0.28, 1.08, 0.28, "#f6f1e8");
  box(p, 0.78, 1.22, bz - 0.12, 0.32, 0.05, 0.32, red);
  if (detail === 0) for (const y of [0.55, 0.85]) window(p, 0.78, y, bz + 0.03, 0.08, 0.14);
  ball(p, 0.78, 1.28, bz - 0.12, 0.04, 0.04, 0.04, "#e23b2e", 1);
  const engines = detail === 2 ? [] : [-0.42, 0.26];
  for (const x of engines) vehicle(p, x, 0.66, 0.135, 0, red, detail, "fire");
  if (detail < 2) flag(p, 0.84, 0.55, 0.13, 0.95);
  if (detail === 0) {
    palm(p, -0.88, 0.82, 0.36);
    palm(p, -0.88, -0.84, 0.36);
    lamp(p, 0.92, 0.92);
  }
}

function school(p: ModelParts, detail: number) {
  // School: a two-storey cream building with a yellow roof band and rows of
  // windows, a SCHOOL sign, flags at the entrance, a ball court and palms.
  const yellow = "#e0b23a";
  box(p, 0, 0.055, 0, 1.9, 0.11, 1.9, P.sand);
  box(p, -0.5, 0.12, 0.45, 0.9, 0.03, 0.9, P.paleStone);
  const bz = -0.35,
    fz = bz + 0.4;
  box(p, 0, 0.48, bz, 1.66, 0.7, 0.8, "#f2e3c0");
  box(p, 0, 0.86, bz, 1.74, 0.07, 0.88, yellow);
  box(p, 0, 0.91, bz, 1.6, 0.03, 0.74, P.paleStone);
  for (const y of [0.34, 0.62])
    for (const x of [-0.68, -0.48, -0.28, 0.28, 0.48, 0.68]) window(p, x, y, fz + 0.012, 0.12, 0.16);
  if (detail === 0) for (const z of [-0.2, 0.0, 0.2]) for (const y of [0.34, 0.62]) window(p, 0.842, y, bz + z, 0.12, 0.16, Math.PI / 2);
  // Entrance porch and sign.
  box(p, 0, 0.5, fz + 0.12, 0.42, 0.04, 0.24, yellow);
  for (const x of [-0.18, 0.18]) cyl(p, x, 0.31, fz + 0.21, 0.015, 0.36, P.white, 0.015, 6);
  box(p, 0, 0.27, fz + 0.005, 0.22, 0.3, 0.02, P.glass, "glass");
  box(p, 0, 0.72, fz + 0.012, 0.62, 0.14, 0.025, P.white);
  if (detail === 0) letters(p, "SCHOOL", 0, 0.72, fz + 0.03, 0.13, "#2a3b4c");
  if (detail < 2) {
    flag(p, -0.5, fz + 0.3, 0.13, 0.8);
    flag(p, -0.78, fz + 0.3, 0.13, 0.8);
  }
  // Ball court.
  box(p, 0.46, 0.115, 0.58, 0.72, 0.02, 0.5, "#c8643c");
  if (detail < 2) {
    for (const z of [0.36, 0.8]) box(p, 0.46, 0.127, z, 0.68, 0.004, 0.012, P.white);
    for (const x of [0.13, 0.46, 0.79]) box(p, x, 0.127, 0.58, 0.012, 0.004, 0.46, P.white);
    cyl(p, 0.46, 0.127, 0.58, 0.08, 0.004, P.white, 0.08, 12);
    cyl(p, 0.46, 0.13, 0.58, 0.07, 0.006, "#c8643c", 0.07, 12);
    for (const x of [0.16, 0.76]) {
      cyl(p, x, 0.3, 0.58, 0.01, 0.36, P.silver, 0.01, 6, "metal");
      box(p, x, 0.46, 0.58, 0.02, 0.1, 0.14, P.white);
    }
  }
  if (detail === 0) {
    palm(p, -0.86, 0.86, 0.38);
    palm(p, -0.88, -0.84, 0.36);
    lamp(p, -0.55, 0.92);
  }
}

function clinic(p: ModelParts, detail: number) {
  // Clinic: a white two-wing building with green trim, a glass entrance under a
  // canopy, a green cross sign, an ambulance at the door, palms and a lamp.
  const green = "#2f9a5a";
  box(p, 0, 0.055, 0, 1.9, 0.11, 1.9, P.sand);
  box(p, 0.1, 0.12, 0.45, 1.6, 0.03, 0.9, P.paleStone);
  const bz = -0.3,
    fz = bz + 0.42;
  box(p, 0, 0.48, bz, 1.5, 0.7, 0.84, "#f7f5ef");
  box(p, 0, 0.86, bz, 1.56, 0.06, 0.9, green);
  box(p, 0, 0.9, bz, 1.44, 0.03, 0.78, P.paleStone);
  box(p, 0, 0.3, bz, 1.52, 0.03, 0.86, green);
  for (const y of [0.42, 0.66])
    for (const x of [-0.6, -0.38, 0.38, 0.6]) window(p, x, y, fz + 0.012, 0.15, 0.15);
  if (detail === 0) for (const z of [-0.2, 0.1]) for (const y of [0.42, 0.66]) window(p, 0.762, y, bz + z, 0.15, 0.15, Math.PI / 2);
  // Entrance.
  box(p, 0, 0.55, fz + 0.15, 0.5, 0.04, 0.3, "#f7f5ef");
  box(p, 0, 0.575, fz + 0.15, 0.52, 0.015, 0.32, green);
  for (const x of [-0.22, 0.22]) cyl(p, x, 0.34, fz + 0.27, 0.016, 0.42, P.white, 0.016, 6);
  box(p, 0, 0.33, fz + 0.005, 0.32, 0.42, 0.02, P.glass, "glass");
  // Green cross on a white disc above the door.
  box(p, 0, 0.73, fz + 0.012, 0.22, 0.22, 0.02, P.white);
  box(p, 0, 0.73, fz + 0.026, 0.16, 0.05, 0.012, green);
  box(p, 0, 0.73, fz + 0.026, 0.05, 0.16, 0.012, green);
  if (detail < 2) vehicle(p, 0.6, 0.55, 0.135, -0.4, "#f6f6f6", detail, "ambulance");
  if (detail === 0) {
    palm(p, -0.86, 0.84, 0.38);
    palm(p, -0.88, -0.86, 0.36);
    lamp(p, -0.55, 0.9, 0.11);
    box(p, -0.5, 0.15, 0.55, 0.5, 0.05, 0.3, "#5d9b48");
  }
}

/** A small airliner: white fuselage with a blue stripe and tail, swept wings, two engines. Nose toward +x. */
function airliner(p: ModelParts, x: number, y: number, z: number, s: number, detail: number) {
  const segs = detail === 0 ? 14 : 8;
  const body = new THREE.CylinderGeometry(0.085 * s, 0.085 * s, 1.0 * s, segs);
  body.rotateZ(Math.PI / 2);
  body.translate(x, y, z);
  push(p, body, P.white);
  const nose = new THREE.SphereGeometry(0.085 * s, segs, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  nose.scale(1, 1.8, 1);
  nose.rotateZ(-Math.PI / 2);
  nose.translate(x + 0.5 * s, y, z);
  push(p, nose, P.white);
  const tail = new THREE.ConeGeometry(0.085 * s, 0.28 * s, segs);
  tail.rotateZ(Math.PI / 2);
  tail.translate(x - 0.64 * s, y + 0.02 * s, z);
  push(p, tail, P.white);
  if (detail < 2) {
    box(p, x, y, z + 0.084 * s, 0.95 * s, 0.025 * s, 0.006, "#2f6fc0");
    box(p, x, y, z - 0.084 * s, 0.95 * s, 0.025 * s, 0.006, "#2f6fc0");
    for (const sz of [-1, 1]) box(p, x + 0.42 * s, y + 0.03 * s, z + sz * 0.06 * s, 0.06 * s, 0.03 * s, 0.03 * s, P.dark, "glass");
  }
  // Wings and tailplane, swept back.
  for (const sz of [-1, 1]) {
    frustum(p, x - 0.02 * s, y - 0.03 * s, z + sz * 0.28 * s, 0.24 * s, 0.4 * s, 0.1 * s, 0.4 * s, 0.018 * s, "#dfe5ea", -sz * 0.35);
    frustum(p, x - 0.62 * s, y + 0.02 * s, z + sz * 0.1 * s, 0.12 * s, 0.16 * s, 0.06 * s, 0.16 * s, 0.012 * s, "#dfe5ea", -sz * 0.35);
  }
  // Engines under the wings, along the fuselage.
  for (const sz of [-1, 1]) {
    const eng = new THREE.CylinderGeometry(0.035 * s, 0.03 * s, 0.15 * s, 10);
    eng.rotateZ(Math.PI / 2);
    eng.translate(x + 0.05 * s, y - 0.07 * s, z + sz * 0.22 * s);
    push(p, eng, "#c9d0d6");
  }
  // Fin.
  frustum(p, x - 0.66 * s, y + 0.05 * s, z, 0.24 * s, 0.014 * s, 0.1 * s, 0.014 * s, 0.22 * s, "#2f6fc0");
  // Landing gear.
  if (detail < 2) for (const gx of [0.35, -0.05]) box(p, x + gx * s, y - 0.1 * s, z, 0.03 * s, 0.1 * s, 0.03 * s, P.dark);
}

function terminal(p: ModelParts, detail: number) {
  // Airport terminal: a glass hall under a curved silver roof, a control tower
  // and an airliner parked on the apron with a jet bridge.
  box(p, 0, 0.05, 0, 2.08, 0.1, 2.08, P.pavement);
  box(p, 0, 0.105, 0.55, 2.08, 0.012, 0.9, "#4a5057");
  if (detail < 2) for (const x of [-0.6, 0.0, 0.6]) box(p, x, 0.113, 0.55, 0.3, 0.004, 0.02, "#f0c93a");
  const bz = -0.45;
  box(p, 0, 0.36, bz, 1.9, 0.52, 0.9, P.white);
  box(p, 0, 0.38, bz + 0.452, 1.84, 0.42, 0.02, "#4f9bc0", "glass");
  if (detail === 0) for (let i = 0; i < 12; i += 1) box(p, -0.88 + i * 0.16, 0.38, bz + 0.465, 0.012, 0.42, 0.012, P.silver, "metal");
  // Curved roof: a shallow vault along the hall.
  const roof = new THREE.CylinderGeometry(0.62, 0.62, 2.04, detail === 0 ? 18 : 10, 1, false, Math.PI / 2 - 0.85, 1.7);
  roof.rotateZ(Math.PI / 2);
  roof.scale(1, 0.5, 1);
  roof.translate(0, 0.62 - 0.62 * Math.sin(Math.PI / 2 - 0.85) * 0.5, bz);
  push(p, roof, "#d9e0e6", "metal");
  // Control tower.
  const tx = 0.78,
    tz = bz - 0.2;
  cyl(p, tx, 0.7, tz, 0.07, 1.2, P.white, 0.1, 10);
  cyl(p, tx, 1.36, tz, 0.17, 0.16, "#3f7fa8", 0.12, 12, "glass");
  cyl(p, tx, 1.46, tz, 0.19, 0.04, P.white, 0.19, 12);
  cyl(p, tx, 1.58, tz, 0.006, 0.2, P.silver, 0.01, 6, "metal");
  // Jet bridge and the airliner.
  box(p, -0.35, 0.36, bz + 0.62, 0.1, 0.1, 0.36, "#c9d0d6", "metal");
  if (detail < 2) cyl(p, -0.35, 0.22, bz + 0.78, 0.02, 0.24, P.dark, 0.02, 6);
  airliner(p, -0.05, 0.28, 0.62, 1.15, detail);
}

function port(p: ModelParts, detail: number) {
  const start = { opaque: p.opaque.length, metal: p.metal.length, glass: p.glass.length, windows: p.windows.length };
  portParts(p, detail);
  // Turn it round so the basin and ship face the viewer.
  for (const k of ["opaque", "metal", "glass", "windows"] as const)
    for (const g of p[k].slice(start[k])) g.rotateY(Math.PI);
}

function portParts(p: ModelParts, detail: number) {
  // Container port: a quay beside a dock basin with a cargo ship, two gantry
  // cranes (yellow and red), stacks of coloured containers and a warehouse.
  box(p, 0, 0.06, 0.2, 2.06, 0.12, 1.66, P.paleStone);
  box(p, 0, 0.04, -0.83, 2.06, 0.08, 0.4, "#2f86b8", "glass");
  box(p, 0, 0.13, -0.6, 2.06, 0.02, 0.06, P.gold);
  const colors = ["#d0302c", "#2f6fc0", "#2f9a5a", "#f0b92a", "#e8823a", "#f4f4f4"];
  const rows = detail === 0 ? 3 : 2;
  for (let i = 0; i < rows; i += 1)
    for (let j = 0; j < 3; j += 1)
      for (let k = 0; k < ((i + j) % 3) + 1; k += 1)
        box(p, -0.62 + j * 0.4, 0.21 + k * 0.17, 0.0 + i * 0.25, 0.36, 0.16, 0.22, colors[(i * 3 + j + k) % colors.length]!);
  box(p, 0.65, 0.34, 0.6, 0.62, 0.44, 0.6, P.silver, "metal");
  box(p, 0.65, 0.59, 0.6, 0.66, 0.05, 0.64, P.blue, "metal");
  // Cargo ship in the basin.
  const hull = new THREE.CylinderGeometry(0.17, 0.17, 1.7, detail === 0 ? 12 : 8, 1, false, Math.PI / 2, Math.PI);
  hull.rotateZ(Math.PI / 2);
  hull.scale(1, 0.9, 1);
  hull.translate(-0.05, 0.2, -0.86);
  push(p, hull, "#1f2f4a");
  box(p, -0.05, 0.12, -0.86, 1.62, 0.04, 0.3, "#b8322c");
  box(p, -0.05, 0.205, -0.86, 1.66, 0.02, 0.32, "#d8dde2");
  box(p, -0.82, 0.32, -0.86, 0.2, 0.22, 0.26, P.white);
  box(p, -0.8, 0.46, -0.86, 0.14, 0.06, 0.28, P.white);
  if (detail < 2) box(p, -0.71, 0.36, -0.86, 0.012, 0.05, 0.22, P.dark, "glass");
  for (let j = 0; j < (detail === 0 ? 6 : 3); j += 1)
    for (let k = 0; k < 2; k += 1)
      box(p, -0.52 + j * (detail === 0 ? 0.22 : 0.44), 0.27 + k * 0.1, -0.86, 0.2, 0.09, 0.26, colors[(j + k * 2) % colors.length]!);
  // Gantry cranes straddling the quay edge.
  for (const [cx, tint] of [
    [-0.35, "#f0b92a"],
    [0.45, "#d0302c"],
  ] as const) {
    for (const dx of [-0.16, 0.16])
      for (const z of [-0.5, -0.1]) box(p, cx + dx, 0.72, z, 0.05, 1.2, 0.05, tint, "metal");
    box(p, cx, 1.34, -0.3, 0.4, 0.06, 0.5, tint, "metal");
    box(p, cx, 1.4, -0.75, 0.08, 0.05, 1.1, tint, "metal");
    box(p, cx, 1.3, -0.9, 0.14, 0.1, 0.14, P.dark, "metal");
    if (detail < 2) cyl(p, cx, 1.05, -0.9, 0.004, 0.45, P.dark, 0.004, 4, "metal");
  }
}

function refinery(p: ModelParts, detail: number) {
  // Oil refinery: silver columns with dark rings, white storage tanks with a
  // blue band, a pipe rack, and a flare stack with a burning flame.
  box(p, 0, 0.05, 0, 2.06, 0.1, 2.06, P.pavement);
  for (const [x, z, r, h] of [
    [-0.55, -0.5, 0.15, 1.9],
    [-0.2, -0.55, 0.11, 1.5],
    [0.1, -0.5, 0.09, 1.2],
  ] as const) {
    cyl(p, x, 0.1 + h / 2, z, r, h, "#d6dbdf", r, 14, "metal");
    cyl(p, x, 0.12 + h, z, r * 0.6, 0.08, "#d6dbdf", r, 14, "metal");
    if (detail < 2)
      for (let y = 0.4; y < h; y += 0.35) cyl(p, x, 0.1 + y, z, r + 0.02, 0.03, P.dark, r + 0.02, 12, "metal");
    if (detail === 0) cyl(p, x + r + 0.03, 0.1 + h / 2, z, 0.012, h, "#8c9398", 0.012, 5, "metal");
  }
  for (const [x, z] of [
    [0.45, 0.4],
    [-0.05, 0.5],
    [0.55, -0.15],
  ] as const) {
    cyl(p, x, 0.3, z, 0.27, 0.4, P.white, 0.27, detail === 0 ? 20 : 10, "metal");
    cyl(p, x, 0.38, z, 0.275, 0.06, "#2f6fc0", 0.275, detail === 0 ? 20 : 10, "metal");
    lathe(p, x, 0.5, z, domeProfile(0.27, 0.06, 4), P.white, detail === 0 ? 20 : 10, "metal");
  }
  box(p, -0.25, 0.55, 0.05, 1.1, 0.05, 0.08, P.gold, "metal");
  box(p, -0.25, 0.45, 0.13, 1.1, 0.04, 0.04, P.dark, "metal");
  for (const x of [-0.75, -0.25, 0.25]) box(p, x, 0.32, 0.05, 0.04, 0.46, 0.06, P.dark, "metal");
  // Flare stack with a layered flame.
  cyl(p, -0.82, 1.15, 0.72, 0.04, 2.1, "#c8322e", 0.06, 8, "metal");
  if (detail < 2) for (const y of [0.6, 1.2, 1.8]) cyl(p, -0.82, y, 0.72, 0.05, 0.05, P.white, 0.05, 8);
  cone(p, -0.82, 2.36, 0.72, 0.09, 0.34, "#f08a24", 8);
  cone(p, -0.82, 2.33, 0.72, 0.055, 0.24, "#ffd24a", 8);
}

function park(p: ModelParts, detail: number) {
  box(p, 0, 0.04, 0, 1.8, 0.08, 1.75, P.leaf);
  box(p, 0, 0.091, 0, 0.22, 0.025, 1.75, P.sand);
  box(p, 0, 0.092, 0, 1.8, 0.025, 0.22, P.sand);
  if (detail === 0) {
    for (const [x, z] of [
      [-0.62, -0.57],
      [0.56, 0.5],
    ])
      palm(p, Number(x), Number(z), 0.95);
    cyl(p, 0.52, 0.18, -0.5, 0.3, 0.24, P.paleStone, 0.3, 12);
    cyl(p, 0.52, 0.32, -0.5, 0.24, 0.06, P.glass, 0.24, 12, "glass");
    for (const z of [-0.55, 0.57]) {
      box(p, -0.55, 0.24, z, 0.47, 0.09, 0.15, P.trunk);
      box(p, -0.55, 0.36, z - 0.06, 0.47, 0.19, 0.045, P.trunk);
    }
  }
}

function lathe(
  p: ModelParts,
  x: number,
  y: number,
  z: number,
  profile: [number, number][],
  tint: string,
  segments: number,
  bucket: ModelBucket = "opaque",
) {
  const g = new THREE.LatheGeometry(
    profile.map(([r, h]) => new THREE.Vector2(Math.max(0.0005, r), h)),
    segments,
  );
  g.translate(x, y, z);
  push(p, g, tint, bucket);
}

/** A dome's outline from base to tip: `point` sharpens the top, `bulge` swells it into an onion. */
function domeProfile(r: number, h: number, steps: number, point = 0, bulge = 0): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * (Math.PI / 2);
    const rr = r * Math.pow(Math.cos(a), 1 + point) * (1 + bulge * Math.sin(a * 2));
    out.push([rr, h * Math.sin(a)]);
  }
  return out;
}

/** A box whose top is smaller than its base (shafts, minarets, fins). */
function frustum(
  p: ModelParts,
  x: number,
  y0: number,
  z: number,
  w0: number,
  d0: number,
  w1: number,
  d1: number,
  h: number,
  tint: string,
  ry = 0,
  bucket: ModelBucket = "opaque",
) {
  const pts: THREE.Vector3[] = [];
  for (const [w, d, y] of [
    [w0, d0, 0],
    [w1, d1, h],
  ] as const)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) pts.push(new THREE.Vector3((sx * w) / 2, y, (sz * d) / 2));
  const g = new ConvexGeometry(pts);
  if (ry) g.rotateY(ry);
  g.translate(x, y0, z);
  push(p, g, tint, bucket);
}

/** A smooth sphere for the large landmark domes and spheres. */
function orb(p: ModelParts, x: number, y: number, z: number, rx: number, ry: number, rz: number, tint: string, ws: number, hs: number, bucket: ModelBucket = "opaque") {
  p[bucket].push(color(place(new THREE.SphereGeometry(1, ws, hs), x, y, z, rx, ry, rz), tint));
}

/** A disc standing on a wall, facing outward along angle `a` (0 = +x). */
function faceDisc(p: ModelParts, x: number, y: number, z: number, r: number, a: number, tint: string, segs = 12, bucket: ModelBucket = "opaque") {
  const g = new THREE.CylinderGeometry(r, r, 0.02, segs);
  g.rotateZ(Math.PI / 2);
  g.rotateY(-a);
  g.translate(x, y, z);
  p[bucket].push(color(g, tint));
}

function palm(p: ModelParts, x: number, z: number, scale: number) {
  if (roundNow) { p.opaque.push(premiumPalm(x,z,scale)); return; }
  cyl(p,x,scale*0.53,z,0.035*scale,scale,P.trunk,0.073*scale,9);
  for(let j=1;j<9;j++) cyl(p,x,scale*j/9,z,(0.065-j*0.003)*scale,0.018*scale,P.wood,(0.065-j*0.003)*scale,8);
  for(let i=0;i<10;i++){
    const a=i*Math.PI*2/10;
    const pos:number[]=[],idx:number[]=[];
    for(let j=0;j<=8;j++){
      const t=j/8, reach=t*0.52*scale;
      const y=scale*(1.03+0.27*Math.sin(t*Math.PI)-0.19*t);
      const w=scale*0.085*Math.sin(Math.PI*t);
      for(const side of [-1,0,1]) pos.push(x+Math.cos(a)*reach-Math.sin(a)*w*side,y-Math.abs(side)*w*0.35,z+Math.sin(a)*reach+Math.cos(a)*w*side);
      if(j<8) for(let k=0;k<2;k++){const n=j*3+k;idx.push(n,n+3,n+1,n+1,n+3,n+4,n+1,n+3,n,n+4,n+3,n+1);}
    }
    const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();push(p,g,i%2?P.leaf:P.leafLight);
  }
}

/** Rounded-corner slab outline. */
function roundedRect(w: number, d: number, r: number) {
  const s = new THREE.Shape();
  const x = w / 2,
    y = d / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r);
  s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y);
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r);
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** The display base under a featured building: a stone slab with rounded corners and a lawn on top (top at 0.105). */
function plinth(p: ModelParts, detail: number, w = 2.04, d = 2.04, r = 0.3) {
  const seg = detail === 0 ? 5 : detail === 1 ? 3 : 1;
  const slab = (ww: number, dd: number, rr: number, y: number, h: number, tint: string) => {
    const g = new THREE.ExtrudeGeometry(roundedRect(ww, dd, rr), { depth: h, bevelEnabled: false, curveSegments: seg });
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    push(p, g, tint);
  };
  slab(w, d, r, 0, 0.08, "#cdb68c");
  slab(w - 0.06, d - 0.06, r - 0.03, 0.08, 0.025, "#5d9b48");
}

/** A street lamp with a warm head. */
function lamp(p: ModelParts, x: number, z: number, y0 = 0.1, h = 0.42) {
  cyl(p, x, y0 + h / 2, z, 0.01, h, P.dark, 0.014, 6, "metal");
  ball(p, x, y0 + h + 0.02, z, 0.035, 0.035, 0.035, "#ffd98a", 1);
}

/** Kuwait's flag on a pole. */
function flag(p: ModelParts, x: number, z: number, y0: number, h: number) {
  cyl(p, x, y0 + h / 2, z, 0.01, h, P.silver, 0.014, 6, "metal");
  const top = y0 + h - 0.03;
  ["#1f8a3c", "#ffffff", "#c8102e"].forEach((c, i) => box(p, x + 0.12, top - 0.025 - i * 0.05, z, 0.2, 0.05, 0.01, c));
  box(p, x + 0.035, top - 0.075, z, 0.05, 0.15, 0.012, P.black);
}

const FONT: Record<string, string[]> = {
  P: ["111", "101", "111", "100", "100"],
  O: ["111", "101", "101", "101", "111"],
  L: ["100", "100", "100", "100", "111"],
  I: ["111", "010", "010", "010", "111"],
  C: ["111", "100", "100", "100", "111"],
  E: ["111", "100", "110", "100", "111"],
  F: ["111", "100", "110", "100", "100"],
  R: ["110", "101", "110", "101", "101"],
  S: ["111", "100", "111", "001", "111"],
  H: ["101", "101", "111", "101", "101"],
};
/** Block letters on a sign board facing +z (board height h, centred at cx, cy; letters stand at z). */
function letters(p: ModelParts, text: string, cx: number, cy: number, z: number, h: number, tint: string) {
  const px = h / 7;
  const width = (text.length * 4 - 1) * px;
  [...text].forEach((ch, li) =>
    FONT[ch]?.forEach((row, r) =>
      [...row].forEach((bit, c) => {
        if (bit === "1") box(p, cx - width / 2 + (li * 4 + c + 0.5) * px, cy + (2 - r) * px, z, px * 0.92, px * 0.92, 0.012, tint);
      }),
    ),
  );
}

/** A small parked vehicle: car, police car or fire engine, at ground y0, turned by ry. */
function vehicle(p: ModelParts, x: number, z: number, y0: number, ry: number, body: string, detail: number, kind: "car" | "police" | "fire" | "ambulance" = "car") {
  const b = (lx: number, ly: number, lz: number, w: number, h: number, d: number, tint: string, bucket: ModelBucket = "opaque") => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(lx, y0 + ly, lz);
    g.rotateY(ry);
    g.translate(x, 0, z);
    p[bucket].push(color(g, tint));
  };
  const fire = kind === "fire" || kind === "ambulance";
  const L = fire ? 0.74 : 0.56,
    W = fire ? 0.3 : 0.27;
  if (fire) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) b(sx * (W / 2 - 0.02), 0.045, sz * (L / 2 - 0.1), 0.05, 0.09, 0.11, P.black);
    b(0, 0.15, -0.05, W, 0.18, L - 0.16, body);
    b(0, 0.13, L / 2 - 0.08, W, 0.14, 0.16, body);
    b(0, 0.22, L / 2 - 0.08, W - 0.02, 0.06, 0.15, P.glass, "glass");
    if (kind === "ambulance") {
      b(0, 0.15, -0.05, W + 0.006, 0.04, L - 0.18, "#d0302c");
      b(0, 0.27, L / 2 - 0.06, 0.1, 0.03, 0.04, "#2f6fe0");
      return;
    }
    if (detail === 0) {
      for (const t of [-0.2, -0.08, 0.04]) b(0, 0.275, t, 0.12, 0.012, 0.015, P.silver, "metal");
      b(0, 0.12, -0.05, W + 0.005, 0.02, L - 0.2, "#f2f2f2");
    }
    b(0, 0.27, L / 2 - 0.06, 0.1, 0.03, 0.04, "#3b7bd6");
    return;
  }
  for (const g of vehiclePieces(body, "sedan", detail === 0)) {
    g.rotateY(ry);
    g.translate(x, y0, z);
    p.opaque.push(g);
  }
  if (kind === "police") {
    b(0, 0.12, 0, 0.306, 0.03, 0.36, "#1f4fa0");
    b(-0.04, 0.29, -0.03, 0.07, 0.025, 0.05, "#d8262e");
    b(0.04, 0.29, -0.03, 0.07, 0.025, 0.05, "#2f6fe0");
  }
}

/** Kuwait Towers' sphere skin: steel discs in blues, row by row. */
const KT_DISCS = ["#2a6fc0", "#4a8fd8", "#173f7a", "#6aaee6", "#1f5aa8", "#9cc8ee"];
function sequins(p: ModelParts, cx: number, cy: number, cz: number, r: number, ry: number, detail: number, band: boolean) {
  if (detail === 2) return;
  const rows = detail === 0 ? 10 : 6;
  const up = new THREE.Vector3(0, 1, 0);
  const segs = detail === 0 ? 7 : 5;
  const size = r * (detail === 0 ? 0.1 : 0.15);
  let k = 0;
  for (let i = 0; i < rows; i += 1) {
    const lat = -1.25 + (2.5 * (i + 0.5)) / rows;
    // Leave the glass band (restaurant / viewing deck) clear.
    if (band && lat > -0.42 && lat < 0.08) continue;
    const ring = Math.cos(lat);
    const n = Math.max(5, Math.round((2 * Math.PI * ring * r) / (size * 2.35)));
    for (let j = 0; j < n; j += 1) {
      const a = ((j + (i % 2) * 0.5) / n) * Math.PI * 2;
      const nrm = new THREE.Vector3(ring * Math.cos(a), Math.sin(lat), ring * Math.sin(a));
      const g = new THREE.CylinderGeometry(size, size, r * 0.04, segs);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, nrm));
      g.translate(cx + nrm.x * r, cy + nrm.y * ry, cz + nrm.z * r);
      p.metal.push(color(g, KT_DISCS[(k * 5 + i * 3) % KT_DISCS.length]!));
      k += 1;
    }
  }
}

function kuwait(p: ModelParts, detail: number) {
  // Kuwait Towers: three slender white shafts; the tallest carries the large
  // sphere and the viewing sphere, the second a water sphere, the third is a
  // needle of lights. The spheres are skinned with blue-green steel discs.
  const seg = detail === 0 ? 20 : detail === 1 ? 12 : 8;
  // Round plaza: paving, a lawn ring with palms, a stone plinth.
  plinth(p, detail);
  cyl(p, 0, 0.12, 0, 0.82, 0.03, P.paleStone, 0.82, seg + 8);
  cyl(p, 0, 0.13, 0, 0.72, 0.03, "#6aac52", 0.72, seg + 8);
  cyl(p, 0, 0.17, 0, 0.5, 0.1, P.white, 0.53, seg + 8);
  if (detail === 0) {
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      palm(p, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.36);
    }
    for (const [x, z] of [[-0.86, 0.86], [0.86, 0.86], [0.86, -0.86], [-0.86, -0.86]] as const) lamp(p, x, z);
  }
  const towers = [
    {
      x: -0.26,
      z: 0.08,
      top: 3.25,
      needle: 0.75,
      r: 0.115,
      spheres: [
        [1.7, 0.42, 1],
        [2.62, 0.26, 1],
      ],
    },
    { x: 0.3, z: -0.12, top: 2.55, needle: 0.42, r: 0.105, spheres: [[1.86, 0.34, 0]] },
    { x: 0.52, z: 0.4, top: 2.05, needle: 0.3, r: 0.07, spheres: [] },
  ];
  for (const t of towers) {
    const base = 0.21;
    cyl(p, t.x, base + (t.top - base) / 2, t.z, t.r * 0.36, t.top - base, P.white, t.r, seg);
    // Needle and its collar.
    cyl(p, t.x, t.top + t.needle / 2, t.z, 0.006, t.needle, P.silver, t.r * 0.33, 8, "metal");
    cyl(p, t.x, t.top + 0.02, t.z, t.r * 0.5, 0.05, P.silver, t.r * 0.42, 8, "metal");
    for (const [at, radius, band] of t.spheres) {
      const ws = detail === 0 ? 28 : detail === 1 ? 16 : 10;
      orb(p, t.x, at!, t.z, radius! * 0.97, radius! * 1.02, radius! * 0.97, "#1b4f96", ws, Math.round(ws * 0.66), "metal");
      if (band) {
        const y = at! - radius! * 0.17;
        cyl(p, t.x, y, t.z, radius! * 0.985, radius! * 0.3, "#3d8796", radius! * 0.94, ws, "glass");
        if (detail < 2)
          for (const dy of [-0.15, 0.15])
            cyl(p, t.x, y + dy * radius!, t.z, radius! * 1.0, 0.018, P.silver, radius! * 1.0, ws, "metal");
      }
      sequins(p, t.x, at!, t.z, radius!, radius! * 1.02, detail, !!band);
      // Lights on the sphere at night: a ring of lit windows under the band.
      if (band && detail === 0) cyl(p, t.x, at! - radius! * 0.17, t.z, radius! * 0.99, 0.03, P.gold, radius! * 0.95, ws, "windows");
    }
    // The third tower's rings of lamps.
    if (!t.spheres.length && detail < 2)
      for (let i = 1; i <= (detail === 0 ? 6 : 3); i += 1) {
        const y = base + ((t.top - base) * i) / (detail === 0 ? 7 : 4);
        const rr = t.r * (1 - 0.64 * ((y - base) / (t.top - base))) + 0.02;
        cyl(p, t.x, y, t.z, rr, 0.025, P.gold, rr, 8, "windows");
      }
  }
}

function mosque(p: ModelParts, detail: number) {
  // A Kuwaiti grand mosque: a limestone prayer hall with a crenellated top, an
  // arcaded portico, a pointed teal dome on a windowed drum with a gold finial,
  // four small corner domes and a square minaret with two balconies.
  const seg = detail === 0 ? 20 : detail === 1 ? 12 : 8;
  const hx = -0.05,
    hz = -0.15,
    hw = 1.3,
    hd = 1.15;
  plinth(p, detail);
  box(p, 0, 0.065, 0, 1.78, 0.13, 1.68, P.pavement);
  box(p, hx, 0.5, hz, hw, 0.76, hd, P.plaster);
  if (detail === 0) {
    for (const [x, z] of [[-0.86, 0.86], [0.2, 0.92], [-0.9, -0.8]] as const) palm(p, x, z, 0.36);
    for (const [x, z] of [[-0.55, 0.88], [0.55, 0.88], [0.9, 0.3]] as const) lamp(p, x, z, 0.13);
  }
  box(p, hx, 0.9, hz, hw + 0.06, 0.05, hd + 0.06, P.paleStone);
  toothParapet(p, hx, hz + hd / 2, 1.0, hw, 0.05, detail);
  toothParapet(p, hx, hz - hd / 2, 1.0, hw, 0.05, detail);
  // Portico: a roof on columns along the front.
  const fz = hz + hd / 2;
  box(p, hx, 0.66, fz + 0.16, hw, 0.06, 0.32, P.paleStone);
  const cols = detail === 0 ? 7 : 4;
  for (let i = 0; i < cols; i += 1) {
    const x = hx - hw / 2 + 0.06 + (i * (hw - 0.12)) / (cols - 1);
    cyl(p, x, 0.39, fz + 0.29, 0.03, 0.5, P.white, 0.035, 8);
  }
  if (detail < 2) {
    for (const x of [-0.45, -0.15, 0.15, 0.45]) arch(p, hx + x * 0.95, 0.42, fz, 0.17, 0.4);
    for (const z of [-0.45, -0.1, 0.25]) arch(p, hx + hw / 2, 0.47, hz + z * 0.85, 0.17, 0.4, Math.PI / 2);
  }
  // Drum, dome and finial.
  const dy = 1.0;
  cyl(p, hx, dy + 0.1, hz, 0.4, 0.2, P.limestone, 0.42, seg);
  if (detail === 0)
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      window(p, hx + Math.cos(a) * 0.405, dy + 0.1, hz + Math.sin(a) * 0.405, 0.07, 0.11, Math.PI / 2 - a);
    }
  cyl(p, hx, dy + 0.21, hz, 0.42, 0.035, P.gold, 0.42, seg, "metal");
  lathe(p, hx, dy + 0.22, hz, domeProfile(0.41, 0.5, detail === 0 ? 12 : 7, 0.35), "#2b5ea8", seg);
  if (detail === 0)
    for (const t of [0.3, 0.58]) {
      const r = 0.41 * Math.pow(Math.cos(t * (Math.PI / 2)), 1.35);
      cyl(p, hx, dy + 0.22 + 0.5 * Math.sin(t * (Math.PI / 2)), hz, r + 0.006, 0.025, P.gold, r + 0.006, seg, "metal");
    }
  cyl(p, hx, dy + 0.83, hz, 0.012, 0.22, P.gold, 0.02, 6, "metal");
  ball(p, hx, dy + 0.78, hz, 0.04, 0.04, 0.04, P.gold, 0, "metal");
  if (detail < 2) {
    const moon = new THREE.TorusGeometry(0.05, 0.011, 4, 10, Math.PI * 1.35);
    moon.rotateZ(-Math.PI * 0.18);
    moon.translate(hx, dy + 0.97, hz);
    p.metal.push(color(moon, P.gold));
  }
  // Small domes on the corners of the hall.
  if (detail < 2)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x = hx + sx * (hw / 2 - 0.14),
          z = hz + sz * (hd / 2 - 0.14);
        cyl(p, x, 0.97, z, 0.1, 0.08, P.limestone, 0.1, 10);
        lathe(p, x, 1.01, z, domeProfile(0.1, 0.12, 5, 0.35), "#2b5ea8", 10);
      }
  // Minaret.
  const mx = 0.72,
    mz = -0.66;
  frustum(p, mx, 0.12, mz, 0.22, 0.22, 0.17, 0.17, 1.55, P.limestone);
  for (const [y, w] of [
    [1.0, 0.27],
    [1.68, 0.26],
  ] as const) {
    box(p, mx, y, mz, w, 0.05, w, P.paleStone);
    if (detail === 0) box(p, mx, y + 0.06, mz, w - 0.02, 0.06, w - 0.02, P.white);
  }
  if (detail === 0)
    for (const y of [0.5, 0.78, 1.3, 1.5]) {
      const half = (0.22 - ((y - 0.12) / 1.55) * 0.05) / 2;
      window(p, mx, y, mz + half + 0.012, 0.05, 0.12);
      window(p, mx + half + 0.012, y, mz, 0.05, 0.12, Math.PI / 2);
    }
  cyl(p, mx, 1.87, mz, 0.065, 0.32, P.plaster, 0.075, 8);
  cyl(p, mx, 2.04, mz, 0.1, 0.035, P.paleStone, 0.1, 8);
  lathe(p, mx, 2.05, mz, domeProfile(0.075, 0.13, 5, 0.4), "#2b5ea8", 8);
  cyl(p, mx, 2.26, mz, 0.008, 0.14, P.gold, 0.014, 6, "metal");
  ball(p, mx, 2.2, mz, 0.022, 0.022, 0.022, P.gold, 1, "metal");
}

function liberation(p: ModelParts, detail: number) {
  // Liberation Tower: a ribbed concrete shaft that tapers to a glass viewing
  // pod, then a slimmer stem and a long spire, over an arcaded podium.
  const seg = detail === 0 ? 18 : detail === 1 ? 12 : 8;
  plinth(p, detail);
  box(p, 0, 0.065, 0, 1.6, 0.13, 1.6, P.pavement);
  box(p, 0, 0.23, 0, 1.3, 0.26, 1.3, P.limestone);
  if (detail === 0) for (const [x, z] of [[-0.9, 0.3], [0.3, 0.9], [0.9, -0.3]] as const) lamp(p, x, z);
  box(p, 0, 0.38, 0, 1.38, 0.04, 1.38, P.paleStone);
  if (detail < 2)
    for (const t of [-0.4, 0, 0.4]) {
      arch(p, t, 0.22, 0.651, 0.2, 0.22);
      arch(p, 0.651, 0.22, t, 0.2, 0.22, Math.PI / 2);
    }
  if (detail === 0)
    for (const [x, z] of [
      [-0.85, 0.85],
      [0.85, 0.85],
      [0.85, -0.85],
      [-0.85, -0.85],
    ] as const)
      palm(p, x, z, 0.38);
  const b = 0.4,
    top = 3.05;
  // Octagonal core with a cross of tapering fins.
  cyl(p, 0, b + (top - b) / 2, 0, 0.1, top - b, P.paleStone, 0.19, 8);
  for (const ry of [Math.PI / 4, -Math.PI / 4]) frustum(p, 0, b, 0, 0.1, 0.66, 0.06, 0.28, top - b, P.limestone, ry);
  if (detail === 0)
    for (let i = 1; i < 8; i += 1) {
      const y = b + ((top - b) * i) / 8;
      const r = 0.19 - 0.09 * ((y - b) / (top - b)) + 0.004;
      cyl(p, 0, y, 0, r, 0.025, P.gold, r, 8, "windows");
    }
  // Viewing pod.
  cyl(p, 0, top + 0.02, 0, 0.31, 0.08, P.silver, 0.14, seg, "metal");
  cyl(p, 0, top + 0.22, 0, 0.3, 0.34, "#2c6f86", 0.3, seg, "glass");
  for (const y of [top + 0.07, top + 0.22, top + 0.38])
    cyl(p, 0, y, 0, 0.32, 0.03, y === top + 0.22 ? P.dark : P.silver, 0.32, seg, "metal");
  if (detail === 0) cyl(p, 0, top + 0.14, 0, 0.305, 0.05, P.gold, 0.305, seg, "windows");
  cyl(p, 0, top + 0.43, 0, 0.14, 0.07, P.paleStone, 0.3, seg);
  // Stem, a small ring deck and the spire.
  cyl(p, 0, top + 0.66, 0, 0.055, 0.4, P.paleStone, 0.11, 8);
  cyl(p, 0, top + 0.86, 0, 0.11, 0.035, P.silver, 0.11, seg, "metal");
  cyl(p, 0, top + 1.3, 0, 0.008, 0.88, P.silver, 0.04, 8, "metal");
  if (detail < 2) ball(p, 0, top + 1.75, 0, 0.025, 0.025, 0.025, P.red, 1);
}

function palace(p: ModelParts, detail: number) {
  // Seif Palace: a cream arcaded wing with blue-tiled trim and crenellations,
  // and the clock tower with blue tiles, four clock faces and a gold dome.
  const seg = detail === 0 ? 16 : 10;
  const cream = "#f1e6cf",
    tile = "#2f69a3";
  plinth(p, detail);
  box(p, 0, 0.065, -0.1, 1.86, 0.13, 1.5, P.pavement);
  box(p, 0, 0.13, 0.6, 1.7, 0.02, 0.42, "#6aac52");
  if (detail === 0) for (const [x, z] of [[-0.9, 0.86], [0.9, 0.86], [-0.15, 0.88], [0.15, 0.88]] as const) lamp(p, x, z);
  box(p, 0, 0.14, 0.6, 0.26, 0.02, 0.44, P.paleStone);
  const W = 1.76,
    D = 0.84,
    z0 = -0.32;
  const front = z0 + D / 2;
  box(p, 0, 0.43, z0, W, 0.62, D, cream);
  box(p, 0, 0.75, z0, W + 0.02, 0.03, D + 0.02, P.paleStone);
  for (const s of [-1, 1]) {
    box(p, 0, 0.775, z0 + s * (D / 2 + 0.01), W + 0.04, 0.05, 0.05, tile);
    box(p, s * (W / 2 + 0.01), 0.775, z0, 0.05, 0.05, D + 0.04, tile);
  }
  toothParapet(p, 0, front, 0.86, W, 0.05, detail);
  toothParapet(p, 0, z0 - D / 2, 0.86, W, 0.05, detail);
  // Colonnade along the front of the wing.
  box(p, 0, 0.66, front + 0.12, W, 0.05, 0.24, P.paleStone);
  box(p, 0, 0.695, front + 0.235, W, 0.02, 0.02, tile);
  const cols = detail === 0 ? 11 : 6;
  for (let i = 0; i < cols; i += 1) cyl(p, -W / 2 + 0.05 + (i * (W - 0.1)) / (cols - 1), 0.39, front + 0.22, 0.024, 0.5, P.white, 0.028, 6);
  if (detail < 2) {
    for (let i = 0; i < 6; i += 1) {
      const x = -0.75 + i * 0.3;
      if (Math.abs(x) > 0.2) arch(p, x, 0.43, front, 0.13, 0.34);
    }
    for (const z of [-0.2, 0.15]) arch(p, W / 2, 0.45, z0 + z, 0.13, 0.32, Math.PI / 2);
  }
  // Corner turrets.
  for (const sx of [-1, 1]) {
    cyl(p, sx * (W / 2), 0.5, z0 - D / 2 + 0.02, 0.1, 0.84, cream, 0.11, 10);
    cyl(p, sx * (W / 2), 0.93, z0 - D / 2 + 0.02, 0.12, 0.04, tile, 0.12, 10);
  }
  // Clock tower.
  const tz = 0.2;
  box(p, 0, 0.56, tz, 0.42, 0.88, 0.42, cream);
  box(p, 0, 1.02, tz, 0.45, 0.05, 0.45, P.paleStone);
  if (detail < 2) {
    arch(p, 0, 0.33, tz + 0.21, 0.17, 0.32);
    arch(p, 0.21, 0.33, tz, 0.17, 0.32, Math.PI / 2);
  }
  box(p, 0, 1.26, tz, 0.38, 0.44, 0.38, tile);
  if (detail === 0)
    for (const y of [1.08, 1.44]) box(p, 0, y, tz, 0.39, 0.018, 0.39, P.gold, "metal");
  // Clock faces with hands.
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const cx = Math.cos(a) * 0.195,
      cz = tz + Math.sin(a) * 0.195;
    faceDisc(p, cx, 1.27, cz, 0.12, a, P.white, detail === 0 ? 16 : 8);
    faceDisc(p, cx - Math.cos(a) * 0.008, 1.27, cz - Math.sin(a) * 0.008, 0.135, a, P.gold, detail === 0 ? 16 : 8, "metal");
    if (detail < 2) {
      const ox = Math.cos(a) * 0.015,
        oz = Math.sin(a) * 0.015;
      const hand = (len: number, rot: number) => {
        const g = new THREE.BoxGeometry(0.012, len, 0.012);
        g.translate(0, len / 2, 0);
        g.rotateZ(rot);
        g.rotateY(Math.PI / 2 - a);
        g.translate(cx + ox, 1.27, cz + oz);
        p.opaque.push(color(g, P.black));
      };
      hand(0.09, 0.4);
      hand(0.06, -1.9);
    }
  }
  box(p, 0, 1.5, tz, 0.46, 0.06, 0.46, P.gold, "metal");
  cyl(p, 0, 1.58, tz, 0.16, 0.1, cream, 0.17, seg);
  lathe(p, 0, 1.63, tz, domeProfile(0.17, 0.32, detail === 0 ? 10 : 6, 0.5, 0.18), P.gold, seg, "metal");
  cyl(p, 0, 2.02, tz, 0.008, 0.16, P.gold, 0.016, 6, "metal");
  ball(p, 0, 1.97, tz, 0.025, 0.025, 0.025, P.gold, 1, "metal");
  if (detail === 0)
    for (const [x, z] of [
      [-0.7, 0.6],
      [-0.42, 0.75],
      [0.42, 0.75],
      [0.7, 0.6],
    ] as const)
      palm(p, x, z, 0.36);
}

export interface BoubyanProfile {
  radius: number;
  depth: number;
  x: number;
  y: number;
}
export function boubyanProfile(t: number, angle = 0): BoubyanProfile {
  const crown = Math.pow(Math.max(0, (t - 0.66) / 0.34), 1.4);
  return {
    radius: 0.63 - 0.14 * t,
    depth: 0.47 - 0.1 * t,
    x: Math.cos(angle) * (0.63 - 0.14 * t) - 0.04 + 0.18 * t,
    y: 0.54 + 3.65 * t + 0.52 * crown * (0.5 - 0.5 * Math.cos(angle)),
  };
}

function boubyan(p: ModelParts, detail: number) {
  // Volumetric interpretation of the original curved Boubyan reference.
  const segments = detail === 0 ? 32 : detail === 1 ? 20 : 12;
  const levels = detail === 0 ? 12 : detail === 1 ? 7 : 3;
  const point = (t: number, a: number) => {
    const sample = boubyanProfile(t, a);
    return new THREE.Vector3(sample.x, sample.y, Math.sin(a) * sample.depth);
  };

  const shell = (bucket: ModelBucket, tint: string) => {
    const verts: THREE.Vector3[] = [],
      indices: number[] = [];
    for (let f = 0; f < levels; f += 1)
      for (let i = 0; i < segments; i += 1) {
        const a = (i * Math.PI * 2) / segments,
          b = ((i + 1) * Math.PI * 2) / segments;
        const n = verts.length;
        verts.push(
          point(f / levels, a),
          point(f / levels, b),
          point((f + 1) / levels, a),
          point((f + 1) / levels, b),
        );
        indices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        verts.flatMap((v) => v.toArray()),
        3,
      ),
    );
    geo.setIndex(indices);
    geo.computeVertexNormals();
    p[bucket].push(color(geo, tint));
  };
  const cap = (
    capPoint: (a: number) => THREE.Vector3,
    center: THREE.Vector3,
    upward: boolean,
    tint: string,
  ) => {
    const verts: number[] = [],
      indices: number[] = [];
    for (let i = 0; i < segments; i += 1) {
      verts.push(
        ...capPoint((i * Math.PI * 2) / segments).toArray(),
        ...capPoint(((i + 1) * Math.PI * 2) / segments).toArray(),
        ...center.toArray(),
      );
      indices.push(...(upward ? [i * 3, i * 3 + 2, i * 3 + 1] : [i * 3, i * 3 + 1, i * 3 + 2]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    p.metal.push(color(g, tint));
  };
  shell("glass", P.boubyanGlass);
  const center = point(1, 0).add(point(1, Math.PI)).multiplyScalar(0.5);
  cap((a) => point(1, a), center, true, P.silver);
  cap((a) => point(0, a), new THREE.Vector3(-0.04, 0.54, 0), false, P.silver);
  box(p, 0, 0.19, 0, 1.94, 0.38, 1.59, P.paleStone);
  box(p, 0, 0.42, 0, 1.76, 0.14, 1.39, P.silver, "metal");
  box(p, -0.2, 0.32, 0.817, 0.62, 0.17, 0.033, P.glass, "glass");
  const fins = detail === 0 ? 28 : detail === 1 ? 16 : 8;
  for (let i = 0; i < fins; i += 1) {
    const a = (i * Math.PI * 2) / fins;
    const offset = new THREE.Vector3(Math.cos(a) * 0.026, 0, Math.sin(a) * 0.026);
    const bottom = point(0, a).add(offset),
      top = point(1, a).add(offset);
    const mid = bottom.clone().lerp(top, 0.5);
    const g = new THREE.BoxGeometry(0.023, top.distanceTo(bottom), 0.036);
    g.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        top.clone().sub(bottom).normalize(),
      ),
    );
    g.translate(mid.x, mid.y, mid.z);
    p.metal.push(color(g, P.silver));
  }
  for (const t of [0.54, 0.88]) {
    const g = new THREE.BoxGeometry(0.045, 0.05, 0.045);
    for (let i = 0; i < segments; i++) {
      const at = point(t, (i * Math.PI * 2) / segments);
      const band = g.clone();
      band.translate(at.x, at.y, at.z);
      p.metal.push(color(band, P.dark));
    }
    g.dispose();
  }
  if (detail < 2) {
    const front = point(0.94, Math.PI * 0.5);
    for (const x of [-0.065, 0.065]) {
      const arc = new THREE.TorusGeometry(0.065, 0.021, 4, 10, Math.PI * 1.28);
      arc.rotateZ(x > 0 ? 0.7 : -2.0);
      arc.translate(front.x + x, front.y - 0.17, front.z + 0.073);
      p.opaque.push(color(arc, P.red));
    }
    box(p, front.x, front.y - 0.3, front.z + 0.073, 0.27, 0.024, 0.018, P.white);
    for (const x of [-0.54, -0.2, 0.24, 0.56]) box(p, x, 0.49, -0.34, 0.19, 0.12, 0.22, P.dark);
  }
}

function push(p: ModelParts, g: Geo, tint: string, bucket: ModelBucket = "opaque") {
  if (!g.index) {
    const count = g.attributes.position!.count;
    g.setIndex(Array.from({ length: count }, (_, i) => i));
  }
  p[bucket].push(color(g, tint));
}

/** Open-ended ring with its outside (or inside) facing the viewer, scaled into an oval. */
function ring(
  p: ModelParts,
  profile: [number, number][],
  tint: string,
  segments: number,
  oval: number,
  bucket: ModelBucket = "opaque",
) {
  const g = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
  g.scale(1, 1, oval);
  g.computeVertexNormals();
  push(p, g, tint, bucket);
}

function storeyBand(p: ModelParts, x: number, y: number, z: number, w: number, d: number) {
  // Night-lit ribbon windows on the two camera-facing facades.
  box(p, x, y, z + d / 2 + 0.012, w * 0.86, 0.07, 0.02, P.gold, "windows");
  box(p, x + w / 2 + 0.012, y, z, 0.02, 0.07, d * 0.86, P.gold, "windows");
}

function residentialSkyscraper(p: ModelParts, detail: number, level: number) {
  // Levels 4–5: a limestone-framed residential tower with continuous balconies.
  const floors = level >= 5 ? 14 : 11;
  const fh = 0.3;
  const base = 0.62;
  const w = 1.02,
    d = 0.9;
  const top = base + floors * fh;
  box(p, 0, 0.065, 0, 1.92, 0.13, 1.76, P.pavement);
  box(p, 0, 0.36, -0.02, 1.52, 0.46, 1.34, P.limestone);
  box(p, 0, 0.31, 0.66, 1.3, 0.3, 0.035, P.glass, "glass");
  box(p, 0.77, 0.31, -0.02, 0.035, 0.3, 1.1, P.glass, "glass");
  box(p, 0, 0.6, -0.02, 1.6, 0.05, 1.42, P.plaster);
  box(p, 0, (base + top) / 2, -0.05, w, top - base, d, P.glass, "glass");
  for (const x of [-w / 2, w / 2])
    for (const z of [-0.05 - d / 2, -0.05 + d / 2])
      box(p, x, (base + top) / 2, z, 0.17, top - base, 0.17, P.limestone);
  box(p, 0, (base + top) / 2, -0.05 + d / 2 + 0.01, 0.12, top - base, 0.06, P.limestone);
  box(p, w / 2 + 0.01, (base + top) / 2, -0.05, 0.06, top - base, 0.12, P.limestone);
  const step = detail === 2 ? 3 : 1;
  for (let f = 1; f <= floors; f += step) {
    const y = base + f * fh - 0.02;
    box(p, 0, y, -0.05, w + 0.14, 0.045, d + 0.14, P.plaster);
    if (detail === 0 && f % 2 === 0) storeyBand(p, -0.25, y - 0.15, -0.05, 0.36, d - 0.02);
    if (detail < 2) {
      box(p, 0, y + 0.07, -0.05 + d / 2 + 0.065, w + 0.1, 0.012, 0.012, P.white, "metal");
      box(p, w / 2 + 0.065, y + 0.07, -0.05, 0.012, 0.012, d + 0.1, P.white, "metal");
    }
  }
  if (level >= 5) {
    // Setback penthouse, open crown frame and a slim spire.
    const sw = 0.72,
      sd = 0.62,
      sh = 0.62;
    box(p, 0, top + sh / 2, -0.05, sw, sh, sd, P.glass, "glass");
    box(p, 0, top + 0.03, -0.05, w + 0.06, 0.06, d + 0.06, P.limestone);
    box(p, 0, top + sh + 0.03, -0.05, sw + 0.08, 0.06, sd + 0.08, P.limestone);
    for (const x of [-sw / 2, sw / 2])
      for (const z of [-0.05 - sd / 2, -0.05 + sd / 2])
        box(p, x, top + sh + 0.26, z, 0.07, 0.46, 0.07, P.limestone);
    box(p, 0, top + sh + 0.5, -0.05, sw + 0.08, 0.06, sd + 0.08, P.gold, "metal");
    cyl(p, 0, top + sh + 0.86, -0.05, 0.012, 0.72, P.silver, 0.04, 6, "metal");
    if (detail === 0) storeyBand(p, 0, top + 0.32, -0.05, sw, sd);
  } else {
    parapet(p, w + 0.06, d + 0.06, top + 0.05, P.limestone);
    if (detail === 0) {
      cyl(p, 0.2, top + 0.2, -0.2, 0.17, 0.32, P.white, 0.15, 12);
      box(p, -0.22, top + 0.12, 0.05, 0.3, 0.16, 0.24, P.pavement);
    }
  }
}

function retailSkyscraper(p: ModelParts, detail: number, level: number) {
  // Levels 4–5: a round blue-glass commercial tower on the souq-style shop podium.
  const floors = level >= 5 ? 13 : 10;
  const fh = 0.3;
  const base = 0.72;
  const top = base + floors * fh;
  const seg = detail === 0 ? 20 : detail === 1 ? 14 : 10;
  box(p, 0, 0.1, 0, 1.86, 0.2, 1.62, P.sand);
  box(p, 0, 0.44, -0.06, 1.6, 0.56, 1.32, P.paleStone);
  box(p, 0, 0.38, 0.61, 1.38, 0.38, 0.04, P.glass, "glass");
  box(p, 0.81, 0.38, -0.06, 0.04, 0.38, 1.12, P.glass, "glass");
  box(p, 0, 0.66, 0.66, 1.68, 0.12, 0.18, P.gulf);
  box(p, 0.86, 0.66, -0.06, 0.18, 0.12, 1.42, P.gulf);
  box(p, 0, 0.73, -0.06, 1.66, 0.06, 1.38, P.plaster);
  const g = new THREE.CylinderGeometry(0.52, 0.56, top - base, seg, 1);
  g.scale(1, 1, 0.86);
  g.translate(0, (base + top) / 2, -0.08);
  push(p, g, P.boubyanGlass, "glass");
  const step = detail === 2 ? 4 : 2;
  for (let f = 0; f <= floors; f += step) {
    const r = 0.565 - (0.04 * f) / floors;
    const band = new THREE.CylinderGeometry(r, r, 0.05, seg, 1);
    band.scale(1, 1, 0.86);
    band.translate(0, base + f * fh, -0.08);
    push(p, band, P.silver, "metal");
  }
  if (detail === 0)
    for (let f = 1; f < floors; f += 2) {
      const lit = new THREE.CylinderGeometry(0.55, 0.55, 0.06, seg, 1, true, 0, Math.PI / 2);
      lit.scale(1, 1, 0.86);
      lit.translate(0, base + f * fh + 0.15, -0.08);
      push(p, lit, P.gold, "windows");
    }
  if (detail < 2)
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      box(
        p,
        Math.sin(a) * 0.53,
        (base + top) / 2,
        -0.08 + Math.cos(a) * 0.46,
        0.04,
        top - base,
        0.04,
        P.silver,
        "metal",
      );
    }
  if (level >= 5) {
    // Tapered gold crown and a needle spire.
    const crown = new THREE.CylinderGeometry(0.2, 0.52, 0.55, seg, 1);
    crown.scale(1, 1, 0.86);
    crown.translate(0, top + 0.275, -0.08);
    push(p, crown, P.boubyanGlass, "glass");
    const lip = new THREE.CylinderGeometry(0.54, 0.54, 0.07, seg, 1);
    lip.scale(1, 1, 0.86);
    lip.translate(0, top + 0.02, -0.08);
    push(p, lip, P.gold, "metal");
    cyl(p, 0, top + 0.6, -0.08, 0.21, 0.08, P.gold, 0.21, seg, "metal");
    cyl(p, 0, top + 1.05, -0.08, 0.012, 0.86, P.silver, 0.05, 6, "metal");
  } else {
    const cap = new THREE.CylinderGeometry(0.5, 0.5, 0.08, seg, 1);
    cap.scale(1, 1, 0.86);
    cap.translate(0, top + 0.04, -0.08);
    push(p, cap, P.plaster);
    if (detail === 0) cyl(p, 0.1, top + 0.18, -0.1, 0.16, 0.2, P.dark, 0.16, 10, "metal");
  }
}

function officeSkyscraper(p: ModelParts, detail: number, level: number) {
  // Levels 4–5: a stepped dark-glass office tower with silver mullions.
  const tiers =
    level >= 5
      ? [
          { w: 1.2, d: 1.04, h: 2.3 },
          { w: 0.96, d: 0.84, h: 1.6 },
          { w: 0.7, d: 0.62, h: 0.95 },
        ]
      : [
          { w: 1.2, d: 1.04, h: 2.45 },
          { w: 0.94, d: 0.82, h: 1.3 },
        ];
  box(p, 0, 0.11, 0, 1.86, 0.22, 1.62, P.pavement);
  box(p, 0, 0.36, -0.02, 1.4, 0.3, 1.24, P.plaster);
  box(p, 0, 0.34, 0.6, 1.1, 0.22, 0.035, P.glass, "glass");
  let y = 0.5;
  for (const t of tiers) {
    box(p, 0, y + t.h / 2, -0.02, t.w, t.h, t.d, P.deepGlass, "glass");
    const cols = detail === 2 ? 1 : 3;
    for (let i = 0; i <= cols + 1; i += 1) {
      const u = -0.5 + i / (cols + 1);
      box(p, u * t.w, y + t.h / 2, -0.02 + t.d / 2 + 0.012, 0.035, t.h, 0.03, P.silver, "metal");
      box(p, t.w / 2 + 0.012, y + t.h / 2, -0.02 + u * t.d, 0.03, t.h, 0.035, P.silver, "metal");
    }
    const bands = detail === 0 ? Math.round(t.h / 0.42) : detail === 1 ? 2 : 0;
    for (let b = 1; b <= bands; b += 1) {
      const by = y + (b * t.h) / (bands + 1);
      box(p, 0, by, -0.02, t.w + 0.03, 0.035, t.d + 0.03, P.silver, "metal");
      if (detail === 0) storeyBand(p, 0, by + 0.12, -0.02, t.w - 0.08, t.d - 0.02);
    }
    y += t.h;
    box(p, 0, y + 0.04, -0.02, t.w + 0.06, 0.08, t.d + 0.06, P.plaster);
    y += 0.08;
  }
  const last = tiers[tiers.length - 1]!;
  if (level >= 5) {
    // Pyramidal crown with a lit band and a tall mast: the city's showpiece office.
    const cap = new THREE.ConeGeometry(Math.hypot(last.w, last.d) / 2, 0.75, 4, 1);
    cap.rotateY(Math.PI / 4);
    cap.scale(1, 1, last.d / last.w);
    cap.translate(0, y + 0.375, -0.02);
    push(p, cap, P.deepGlass, "glass");
    box(p, 0, y + 0.03, -0.02, last.w + 0.02, 0.06, last.d + 0.02, P.gold, "metal");
    cyl(p, 0, y + 1.25, -0.02, 0.014, 1.15, P.silver, 0.05, 6, "metal");
    if (detail < 2) ball(p, 0, y + 1.84, -0.02, 0.04, 0.04, 0.04, P.red, detail, "metal");
  } else {
    parapet(p, last.w + 0.06, last.d + 0.06, y + 0.05, P.plaster);
    box(p, 0, y + 0.04, -0.02, last.w - 0.1, 0.03, last.d - 0.1, P.asphalt);
    cyl(p, -0.12, y + 0.06, -0.02, 0.26, 0.016, P.gold, 0.26, 20);
    if (detail === 0) {
      box(p, 0.25, y + 0.15, -0.25, 0.22, 0.16, 0.18, P.dark);
      cyl(p, 0.3, y + 0.42, 0.22, 0.012, 0.6, P.silver, 0.03, 6, "metal");
    }
  }
}

function chalet(p: ModelParts, detail: number) {
  // Beach chalet: low white villa, pergola terrace, turquoise pool, umbrella and palm.
  box(p, 0, 0.04, 0, 2.06, 0.08, 2.0, P.sand);
  box(p, 0.08, 0.1, 0.12, 1.84, 0.05, 1.7, P.paleStone);
  // Villa wraps the back corner; glass faces the pool and the sea.
  box(p, -0.32, 0.43, -0.48, 1.32, 0.62, 0.78, P.white);
  box(p, -0.66, 0.43, 0.2, 0.64, 0.62, 0.62, P.white);
  box(p, -0.32, 0.765, -0.48, 1.4, 0.05, 0.86, P.plaster);
  box(p, -0.66, 0.765, 0.2, 0.72, 0.05, 0.7, P.plaster);
  box(p, -0.2, 0.39, -0.083, 0.96, 0.48, 0.03, P.glass, "glass");
  box(p, -0.333, 0.39, 0.22, 0.03, 0.48, 0.5, P.glass, "glass");
  box(p, -0.5, 1.0, -0.6, 0.72, 0.42, 0.5, P.white);
  box(p, -0.5, 1.23, -0.6, 0.8, 0.045, 0.58, P.plaster);
  box(p, -0.32, 1.0, -0.344, 0.32, 0.3, 0.025, P.glass, "glass");
  box(p, -0.14, 1.0, -0.6, 0.025, 0.3, 0.32, P.glass, "glass");
  if (detail < 2) {
    // Roof terrace railing and timber pergola over the pool deck.
    box(p, -0.32, 0.84, -0.06, 1.38, 0.1, 0.03, P.white);
    box(p, 0.36, 0.84, -0.48, 0.03, 0.1, 0.84, P.white);
    for (const x of [0.42, 0.9])
      for (const z of [-0.22, -0.8]) cyl(p, x, 0.42, z, 0.022, 0.6, P.wood, 0.022, 6);
    for (const z of [-0.22, -0.8]) box(p, 0.66, 0.73, z, 0.56, 0.035, 0.035, P.wood);
    const slats = detail === 0 ? 7 : 3;
    for (let i = 0; i < slats; i += 1)
      box(p, 0.42 + (i * 0.48) / (slats - 1), 0.765, -0.51, 0.03, 0.03, 0.66, P.wood);
    box(p, 0.66, 0.16, -0.51, 0.4, 0.07, 0.42, P.canvas);
    box(p, 0.66, 0.22, -0.7, 0.4, 0.1, 0.05, P.red);
    box(p, 0.66, 0.17, -0.47, 0.16, 0.04, 0.12, P.wood);
    window(p, -0.66, 0.42, 0.524, 0.3, 0.36);
    box(p, -0.66, 0.25, 0.56, 0.24, 0.02, 0.1, P.wood);
  }
  // Pool with white coping.
  box(p, 0.42, 0.135, 0.42, 0.98, 0.04, 0.78, P.white);
  box(p, 0.42, 0.158, 0.42, 0.86, 0.02, 0.66, P.pool, "glass");
  if (detail < 2) {
    // Umbrella and loungers.
    cyl(p, -0.26, 0.38, 0.62, 0.012, 0.52, P.wood, 0.012, 5);
    cone(p, -0.26, 0.66, 0.62, 0.3, 0.12, P.red, detail === 0 ? 10 : 6);
    for (const x of [-0.12, -0.42]) {
      box(p, x, 0.16, 0.86, 0.14, 0.04, 0.3, P.white);
      box(p, x, 0.2, 0.75, 0.14, 0.08, 0.04, P.white);
    }
    palm(p, 0.86, -0.62, 0.78);
  }
  if (detail === 0) {
    palm(p, -0.88, 0.82, 0.6);
    box(p, 0.42, 0.17, 0.82, 0.06, 0.06, 0.06, P.gold, "windows");
    box(p, 0.93, 0.13, 0.42, 0.04, 0.03, 0.2, P.silver, "metal");
    ball(p, 0.75, 0.16, 0.9, 0.06, 0.06, 0.06, P.leafLight, detail);
  }
}

function hamra(p: ModelParts, detail: number) {
  // Al Hamra Tower: limestone-clad tower whose shell is carved away in a twisting
  // cut, exposing the glass core, with a sloping, sculpted crown.
  const cx = -0.08,
    cz = -0.08;
  plinth(p, detail);
  box(p, 0, 0.08, 0, 1.84, 0.16, 1.76, P.pavement);
  box(p, -0.08, 0.36, -0.12, 1.6, 0.42, 1.44, P.limestone);
  if (detail === 0) {
    for (const [x, z] of [[-0.88, 0.88], [0.88, 0.88]] as const) palm(p, x, z, 0.36);
    for (const [x, z] of [[0.9, 0.3], [-0.3, 0.92]] as const) lamp(p, x, z, 0.16);
  }
  box(p, -0.08, 0.31, 0.605, 1.3, 0.28, 0.035, P.glass, "glass");
  box(p, 0.725, 0.31, -0.12, 0.035, 0.28, 1.1, P.glass, "glass");
  box(p, -0.08, 0.6, -0.12, 1.66, 0.06, 1.5, P.paleStone);
  const base = 0.62,
    height = 5.6;
  const slices = detail === 0 ? 24 : detail === 1 ? 12 : 6;
  const seg = detail === 0 ? 20 : detail === 1 ? 14 : 8;
  const radius = (t: number) => 0.6 - 0.06 * t + 0.04 * Math.pow(t, 3);
  const oval = 0.84;
  const shell = (
    y: number,
    h: number,
    rTop: number,
    rBottom: number,
    start: number,
    len: number,
  ) => {
    const g = new THREE.CylinderGeometry(
      rTop,
      rBottom,
      h,
      Math.max(3, Math.round((seg * len) / (Math.PI * 2))),
      1,
      false,
      start,
      len,
    );
    g.scale(1, 1, oval);
    g.translate(cx, y, cz);
    push(p, g, P.limestone);
  };
  // Glass core visible through the carved cut.
  const coreTop = height;
  const core = new THREE.CylinderGeometry(0.4, 0.44, coreTop, seg, 1);
  core.scale(1, 1, oval);
  core.translate(cx, base + coreTop / 2, cz);
  push(p, core, P.deepGlass, "glass");
  if (detail < 2) {
    const floors = detail === 0 ? 20 : 8;
    for (let f = 1; f < floors; f += 1) {
      const y = base + (f / floors) * coreTop;
      const r = 0.412 + 0.04 * (1 - f / floors);
      const line = new THREE.CylinderGeometry(r, r, 0.03, seg, 1, true);
      line.scale(1, 1, oval);
      line.translate(cx, y, cz);
      push(p, line, P.gold, "windows");
    }
  }
  const dh = height / slices;
  let topCentre = 0;
  for (let i = 0; i < slices; i += 1) {
    const t0 = i / slices,
      t1 = (i + 1) / slices,
      t = (t0 + t1) / 2;
    // The cut faces the camera at the base and twists around the corner as it rises.
    const centre = -0.2 + 1.9 * t;
    const width = 0.8 + 0.9 * t;
    topCentre = centre;
    shell(
      base + t * height,
      dh + 0.003,
      radius(t1),
      radius(t0),
      centre + width / 2,
      Math.PI * 2 - width,
    );
  }
  // Sloping crown: a stone cap whose top is cut on a steep plane, rising at the
  // back, giving Al Hamra's angled summit; the cut face is glazed.
  const back = topCentre + Math.PI;
  const r1 = radius(1);
  const top = base + height;
  const rise = 1.0;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < seg; i += 1) {
    const a = (i / seg) * Math.PI * 2;
    const x = cx + Math.sin(a) * r1,
      z = cz + Math.cos(a) * r1 * oval;
    pts.push(new THREE.Vector3(x, top - 0.02, z));
    pts.push(new THREE.Vector3(x, top + 0.12 + rise * (0.5 + 0.5 * Math.cos(a - back)), z));
  }
  const crown = new ConvexGeometry(pts);
  push(p, crown, P.limestone);
  const ccol = crown.attributes.color!;
  const cpos = crown.attributes.position!;
  const glassTint = new THREE.Color(P.deepGlass);
  const va = new THREE.Vector3(),
    vb = new THREE.Vector3(),
    vc = new THREE.Vector3();
  for (let f = 0; f < cpos.count / 3; f += 1) {
    va.fromBufferAttribute(cpos, f * 3);
    vb.fromBufferAttribute(cpos, f * 3 + 1);
    vc.fromBufferAttribute(cpos, f * 3 + 2);
    const n = vb.sub(va).cross(vc.sub(va)).normalize();
    if (n.y > 0.3)
      for (let k = 0; k < 3; k += 1) ccol.setXYZ(f * 3 + k, glassTint.r, glassTint.g, glassTint.b);
  }
  if (detail < 2) {
    // Mast rising from the high back edge of the crown.
    const lip = new THREE.Vector3(Math.sin(back) * r1, 0, Math.cos(back) * r1 * oval);
    cyl(
      p,
      cx + lip.x * 0.8,
      top + rise + 0.5,
      cz + lip.z * 0.8,
      0.012,
      0.8,
      P.silver,
      0.035,
      6,
      "metal",
    );
  }
  if (detail === 0) {
    // Plaza: palms and a water feature in front of the entrance.
    palm(p, 0.78, 0.78, 0.6);
    palm(p, -0.85, 0.82, 0.55);
    box(p, 0.15, 0.17, 0.8, 0.6, 0.03, 0.18, P.pool, "glass");
  }
}

function avenues(p: ModelParts, detail: number) {
  // The Avenues: a vast low mall whose galleria streets are covered by glass
  // barrel vaults meeting under a glazed central dome.
  plinth(p, detail, 2.12, 2.12, 0.3);
  box(p, 0, 0.06, 0, 2.02, 0.12, 2.02, P.pavement);
  const gap = 0.36;
  const half = 1.0;
  const q = (half - gap / 2) / 2 + gap / 2;
  const s = half - gap / 2;
  const blocks = [
    { x: -q, z: -q, h: 0.62, tint: P.limestone },
    { x: -q, z: q, h: 0.48, tint: P.plaster },
    { x: q, z: -q, h: 0.48, tint: P.plaster },
    { x: q, z: q, h: 0.5, tint: P.white },
  ];
  for (const b of blocks) {
    box(p, b.x, 0.1 + b.h / 2, b.z, s, b.h, s, b.tint);
    box(p, b.x, 0.1 + b.h + 0.03, b.z, s + 0.04, 0.06, s + 0.04, P.paleStone);
    if (detail === 0) {
      box(p, b.x - 0.12, 0.1 + b.h + 0.12, b.z - 0.1, 0.26, 0.12, 0.18, P.silver, "metal");
      box(p, b.x + 0.16, 0.1 + b.h + 0.1, b.z + 0.12, 0.14, 0.08, 0.14, P.pavement);
    }
  }
  // Galleria floor between the blocks.
  box(p, 0, 0.12, 0, gap, 0.04, 2.0, P.paleStone);
  box(p, 0, 0.121, 0, 2.0, 0.04, gap, P.paleStone);
  const seg = detail === 0 ? 10 : 6;
  const vaultY = 0.58;
  for (const alongX of [true, false])
    for (const side of [-1, 1]) {
      const len = s;
      const g = new THREE.CylinderGeometry(
        gap / 2 + 0.02,
        gap / 2 + 0.02,
        len,
        seg,
        1,
        false,
        -Math.PI / 2,
        Math.PI,
      );
      g.rotateX(-Math.PI / 2);
      if (alongX) g.rotateY(Math.PI / 2);
      const off = side * (gap / 2 + len / 2);
      g.translate(alongX ? off : 0, vaultY, alongX ? 0 : off);
      push(p, g, P.skylight, "glass");
      // Walls carrying the vault above the shop roofs (clerestory).
      for (const w of [-1, 1]) {
        const wall = new THREE.BoxGeometry(alongX ? len : 0.04, vaultY - 0.12, alongX ? 0.04 : len);
        wall.translate(
          alongX ? off : (w * (gap + 0.04)) / 2,
          0.12 + (vaultY - 0.12) / 2,
          alongX ? (w * (gap + 0.04)) / 2 : off,
        );
        push(p, wall, P.paleStone);
      }
      if (detail < 2) {
        const ribs = detail === 0 ? 5 : 2;
        for (let i = 0; i <= ribs; i += 1) {
          const at = off - len / 2 + (i * len) / ribs;
          const rib = new THREE.TorusGeometry(gap / 2 + 0.025, 0.012, 4, seg, Math.PI);
          if (alongX) rib.rotateY(Math.PI / 2);
          rib.translate(alongX ? at : 0, vaultY, alongX ? 0 : at);
          push(p, rib, P.white);
        }
      }
    }
  // Central glazed dome on a drum.
  cyl(p, 0, vaultY + 0.02, 0, gap * 0.78, 0.16, P.white, gap * 0.78, 16);
  const dome = new THREE.SphereGeometry(
    gap * 0.74,
    detail === 0 ? 16 : 10,
    6,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  dome.scale(1, 0.8, 1);
  dome.translate(0, vaultY + 0.1, 0);
  push(p, dome, P.skylight, "glass");
  ball(p, 0, vaultY + 0.38, 0, 0.03, 0.03, 0.03, P.gold, 1, "metal");
  // Grand entrances with canopies and signage on the camera-facing facades.
  for (const [x, z, ry] of [
    [0, 1.02, 0],
    [1.02, 0, Math.PI / 2],
  ] as const) {
    const ent = new THREE.BoxGeometry(gap + 0.06, 0.36, 0.05);
    ent.rotateY(ry);
    ent.translate(x, 0.3, z);
    push(p, ent, P.glass, "glass");
    const cano = new THREE.BoxGeometry(gap + 0.3, 0.04, 0.22);
    cano.rotateY(ry);
    cano.translate(x * 1.02, 0.5, z * 1.02);
    push(p, cano, P.white);
    const sign = new THREE.BoxGeometry(gap - 0.04, 0.07, 0.03);
    sign.rotateY(ry);
    sign.translate(x * 1.005, 0.56, z * 1.005);
    push(p, sign, P.gold, "windows");
  }
  if (detail < 2) {
    // Shopfront glazing along the outer facades.
    for (const c of [-q, q]) {
      box(p, c, 0.26, 1.004, s * 0.82, 0.18, 0.02, P.glass, "glass");
      box(p, 1.004, 0.26, c, 0.02, 0.18, s * 0.82, P.glass, "glass");
      box(p, c, 0.4, 1.012, s * 0.86, 0.03, 0.06, P.gulf);
      box(p, 1.012, 0.4, c, 0.06, 0.03, s * 0.86, P.gulf);
    }
  }
  if (detail === 0)
    for (const [x, z] of [
      [-0.95, 1.0],
      [1.0, -0.95],
      [0.98, 0.98],
    ] as const)
      palm(p, x, z, 0.45);
}

function opera(p: ModelParts, detail: number) {
  // Sheikh Jaber Al-Ahmad Cultural Centre: angular faceted volumes clad in a
  // white geometric lattice, raised on glass lobbies around a reflecting pool.
  box(p, 0, 0.06, 0, 2.0, 0.12, 1.96, P.pavement);
  box(p, 0.4, 0.13, 0.42, 0.66, 0.03, 0.52, P.pool, "glass");
  const all = [
    { x: -0.32, z: -0.3, w: 1.08, d: 0.84, h: 1.35, tilt: 0.42, rot: 0.15 },
    { x: 0.5, z: -0.42, w: 0.72, d: 0.62, h: 1.0, tilt: -0.38, rot: 0.6 },
    { x: -0.42, z: 0.52, w: 0.72, d: 0.56, h: 0.8, tilt: 0.36, rot: -0.3 },
    { x: 0.66, z: 0.68, w: 0.44, d: 0.4, h: 0.55, tilt: -0.3, rot: 0.4 },
  ];
  const volumes = detail === 2 ? all.slice(0, 3) : all;
  const lobby = 0.15;
  const view = new THREE.Vector3(1, 0.9, 1).normalize();
  for (const v of volumes) {
    box(p, v.x, 0.12 + lobby / 2, v.z, v.w * 0.62, lobby, v.d * 0.62, P.glass, "glass");
    const y0 = 0.12 + lobby;
    // Cut-crystal volume: a pentagon waist that flares out, then a sharply
    // tilted roof.
    const pts: THREE.Vector3[] = [];
    const ring = (n: number, sx: number, sz: number, y: number, slope: number, rot: number) => {
      for (let i = 0; i < n; i += 1) {
        const a = v.rot + rot + (i / n) * Math.PI * 2;
        const px = Math.cos(a) * sx,
          pz = Math.sin(a) * sz;
        pts.push(new THREE.Vector3(v.x + px, y + slope * (px / sx), v.z + pz));
      }
    };
    ring(4, v.w * 0.4, v.d * 0.4, y0, 0, 0);
    ring(5, v.w * 0.52, v.d * 0.52, y0 + v.h * 0.36, 0, Math.PI / 5);
    ring(3, v.w * 0.32, v.d * 0.3, y0 + v.h * 0.8, v.h * v.tilt * 0.6, 0.3);
    const hull = new ConvexGeometry(pts);
    const faces = hull.attributes.position!.count / 3;
    push(p, hull, P.white);
    const col = hull.attributes.color!;
    const pos = hull.attributes.position!;
    const tints = [
      new THREE.Color(P.white),
      new THREE.Color(P.plaster),
      new THREE.Color("#e9ecea"),
    ];
    const a = new THREE.Vector3(),
      b = new THREE.Vector3(),
      c = new THREE.Vector3();
    const seen = new Set<string>();
    for (let f = 0; f < faces; f += 1) {
      const tint = tints[f % 3]!;
      for (let k = 0; k < 3; k += 1) col.setXYZ(f * 3 + k, tint.r, tint.g, tint.b);
      if (detail === 2) continue;
      a.fromBufferAttribute(pos, f * 3);
      b.fromBufferAttribute(pos, f * 3 + 1);
      c.fromBufferAttribute(pos, f * 3 + 2);
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      if (normal.dot(view) < 0.05) continue;
      // Lattice: ribs on the facet edges plus, at full detail, a rib from each
      // corner to the opposite edge, breaking every facet into a triangle mesh.
      const edges: [THREE.Vector3, THREE.Vector3][] = [
        [a, b],
        [b, c],
        [c, a],
      ];
      if (detail === 0) {
        const centre = a.clone().add(b).add(c).divideScalar(3);
        edges.push([a.clone(), centre], [b.clone(), centre.clone()], [c.clone(), centre.clone()]);
      }
      for (const [u, w] of edges) {
        const key = [u, w]
          .map((q) =>
            q
              .toArray()
              .map((n) => n.toFixed(3))
              .join(","),
          )
          .sort()
          .join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        const rib = new THREE.BoxGeometry(0.016, u.distanceTo(w), 0.016);
        rib.applyQuaternion(
          new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            w.clone().sub(u).normalize(),
          ),
        );
        const mid = u.clone().lerp(w, 0.5).addScaledVector(normal, 0.006);
        rib.translate(mid.x, mid.y, mid.z);
        push(p, rib, P.silver);
      }
    }
  }
  if (detail < 2) {
    // Glass bridges linking the halls and lit plaza lamps.
    box(p, 0.12, 0.4, -0.38, 0.3, 0.1, 0.12, P.glass, "glass");
    box(p, -0.38, 0.36, 0.14, 0.12, 0.1, 0.28, P.glass, "glass");
    for (const [x, z] of [
      [0.24, 0.0],
      [0.0, 0.68],
      [0.86, 0.1],
    ] as const) {
      box(p, x, 0.21, z, 0.012, 0.18, 0.012, P.dark, "metal");
      box(p, x, 0.31, z, 0.04, 0.04, 0.04, P.gold, "windows");
    }
  }
  if (detail === 0) {
    palm(p, 0.9, -0.88, 0.5);
    palm(p, 0.08, 0.9, 0.45);
    palm(p, -0.9, 0.05, 0.45);
  }
}

function mubarakiya(p: ModelParts, detail: number) {
  // Souq Al-Mubarakiya: low clay-and-stone shops with arcades, covered alleys
  // under timber and palm-frond roofs, cloth awnings, lanterns and goods.
  box(p, 0, 0.05, 0, 2.0, 0.1, 1.96, P.pavement);
  const h = 0.48;
  const alley = 0.3;
  const blocks = [
    { x: -0.55, z: -0.55, w: 0.78, d: 0.74, h: 0.56, tint: P.clay },
    { x: 0.55, z: -0.55, w: 0.78, d: 0.74, h: 0.48, tint: P.limestone },
    { x: -0.55, z: 0.55, w: 0.78, d: 0.7, h: 0.48, tint: P.limestone },
    { x: 0.55, z: 0.55, w: 0.78, d: 0.7, h: 0.42, tint: P.clay },
  ];
  for (const b of blocks) {
    box(p, b.x, 0.1 + b.h / 2, b.z, b.w, b.h, b.d, b.tint);
    box(p, b.x, 0.1 + b.h + 0.025, b.z, b.w + 0.03, 0.05, b.d + 0.03, P.paleStone);
    if (detail < 2) {
      // Arcades of pointed arches on every facade the camera sees.
      const n = detail === 0 ? 3 : 2;
      for (let i = 0; i < n; i += 1) {
        const t = (i + 0.5) / n - 0.5;
        arch(p, b.x + t * b.w, 0.27, b.z + b.d / 2 - 0.005, 0.17, 0.28);
        arch(p, b.x + b.w / 2 - 0.03, 0.27, b.z + t * b.d, 0.17, 0.28, Math.PI / 2);
      }
      for (let i = 0; i <= n; i += 1) {
        const t = i / n - 0.5;
        box(p, b.x + t * b.w, 0.25, b.z + b.d / 2 + 0.025, 0.05, 0.3, 0.05, P.paleStone);
        box(p, b.x + b.w / 2 + 0.025, 0.25, b.z + t * b.d, 0.05, 0.3, 0.05, P.paleStone);
      }
    }
    if (detail === 0) {
      // Low roof parapet and wooden mashrabiya windows above the arcade.
      box(p, b.x, 0.1 + b.h + 0.08, b.z + b.d / 2, b.w + 0.03, 0.07, 0.04, P.paleStone);
      box(p, b.x + b.w / 2, 0.1 + b.h + 0.08, b.z, 0.04, 0.07, b.d + 0.03, P.paleStone);
      box(p, b.x, 0.1 + b.h - 0.07, b.z + b.d / 2 + 0.015, 0.2, 0.08, 0.03, P.wood);
      box(p, b.x + b.w / 2 + 0.015, 0.1 + b.h - 0.07, b.z, 0.03, 0.08, 0.2, P.wood);
      box(p, b.x - 0.18, 0.1 + b.h + 0.1, b.z - 0.16, 0.14, 0.15, 0.14, P.paleStone);
      box(p, b.x - 0.18, 0.1 + b.h + 0.12, b.z - 0.088, 0.09, 0.07, 0.02, P.wood);
    }
  }
  // Covered alleys: raised timber roofs with palm-frond panels over the lanes.
  const roofY = 0.1 + h + 0.1;
  for (const alongX of [true, false]) {
    const g = new THREE.BoxGeometry(
      alongX ? 1.96 : alley + 0.06,
      0.03,
      alongX ? alley + 0.06 : 1.96,
    );
    g.translate(0, roofY + (alongX ? 0 : 0.012), 0);
    push(p, g, P.canvas);
  }
  const beams = detail === 0 ? 8 : detail === 1 ? 5 : 3;
  for (let i = 0; i < beams; i += 1) {
    const t = ((i + 0.5) / beams - 0.5) * 1.9;
    if (Math.abs(t) < alley / 2 + 0.03) continue;
    box(p, 0, roofY + 0.03, t, alley + 0.1, 0.03, 0.035, P.wood);
    box(p, t, roofY + 0.04, 0, 0.035, 0.03, alley + 0.1, P.wood);
  }
  // Timber posts carrying the alley roof at the open ends.
  for (const e of [-0.97, 0.97])
    for (const w of [-1, 1]) {
      box(p, e, roofY / 2 + 0.05, (w * alley) / 2, 0.04, roofY - 0.1, 0.04, P.wood);
      box(p, (w * alley) / 2, roofY / 2 + 0.05, e, 0.04, roofY - 0.1, 0.04, P.wood);
    }
  // Gateway on the front alley: a stone arch crowned with crenellations.
  box(p, 0, 0.47, 1.0, alley + 0.26, 0.74, 0.1, P.limestone);
  box(p, 0, 0.36, 1.052, alley - 0.04, 0.46, 0.012, P.dark);
  arch(p, 0, 0.36, 1.052, alley - 0.04, 0.48);
  if (detail < 2) toothParapet(p, 0, 1.0, 0.92, alley + 0.26, 0.1, 0);
  if (detail < 2) {
    // Cloth awnings over the shopfronts and lanterns along the lanes.
    const awn = [P.red, P.gulf, P.gold, P.red];
    blocks.forEach((b, i) => {
      box(p, b.x, 0.45, b.z + b.d / 2 + 0.08, b.w * 0.9, 0.022, 0.14, awn[i]!);
      box(p, b.x + b.w / 2 + 0.08, 0.45, b.z, 0.14, 0.022, b.d * 0.9, awn[(i + 1) % 4]!);
    });
    const lamps = detail === 0 ? 5 : 3;
    for (let i = 0; i < lamps; i += 1) {
      const t = ((i + 0.5) / lamps - 0.5) * 1.7;
      if (Math.abs(t) < 0.1) continue;
      box(p, 0, roofY - 0.12, t, 0.045, 0.06, 0.045, P.gold, "windows");
      box(p, t, roofY - 0.12, 0, 0.045, 0.06, 0.045, P.gold, "windows");
    }
  }
  if (detail === 0) {
    // Sacks and crates of spices, dates and fabric spilling into the lanes.
    const goods = [P.red, P.gold, P.sand, P.trunk, P.leafLight, P.red, P.gold];
    goods.forEach((g, i) => {
      const side = i % 2 ? 1 : -1;
      const t = -0.8 + i * 0.27;
      if (i < 4) box(p, t, 0.15, side * 0.09, 0.08, 0.09, 0.08, g);
      else box(p, side * 0.09, 0.15, t, 0.08, 0.09, 0.08, g);
    });
    ball(p, 0.09, 0.16, 0.6, 0.06, 0.05, 0.06, P.gold, detail);
    ball(p, -0.09, 0.16, -0.4, 0.06, 0.05, 0.06, P.red, detail);
  }
}

function stadium(p: ModelParts, detail: number) {
  // Jaber Al-Ahmad International Stadium: oval bowl wrapped in white fins,
  // two seating tiers, ring roof canopy and a floodlit green pitch.
  const seg = detail === 0 ? 40 : detail === 1 ? 28 : 18;
  const oval = 0.8;
  const base = new THREE.CylinderGeometry(1.06, 1.06, 0.14, seg, 1);
  base.scale(1, 1, oval);
  base.translate(0, 0.07, 0);
  plinth(p, detail, 2.12, 1.74, 0.5);
  push(p, base, P.pavement);
  // Outer facade: profile listed bottom → top so the faces point outward.
  ring(
    p,
    [
      [0.99, 0.1],
      [1.01, 0.3],
      [0.99, 0.5],
    ],
    P.white,
    seg,
    oval,
  );
  // Seating tiers: listed top → bottom so the faces point in toward the pitch.
  ring(
    p,
    [
      [0.99, 0.5],
      [0.86, 0.34],
    ],
    P.red,
    seg,
    oval,
  );
  ring(
    p,
    [
      [0.86, 0.34],
      [0.83, 0.32],
    ],
    P.white,
    seg,
    oval,
  );
  ring(
    p,
    [
      [0.83, 0.32],
      [0.7, 0.15],
    ],
    P.blue,
    seg,
    oval,
  );
  // Running track and pitch.
  const track = new THREE.CylinderGeometry(0.71, 0.71, 0.04, seg, 1);
  track.scale(1, 1, oval);
  track.translate(0, 0.13, 0);
  push(p, track, P.track);
  box(p, 0, 0.155, 0, 0.9, 0.02, 0.54, P.pitch);
  if (detail < 2) {
    for (let i = 0; i < 6; i += 1)
      if (i % 2) box(p, -0.375 + i * 0.15, 0.166, 0, 0.15, 0.004, 0.54, P.leafLight);
    box(p, 0, 0.168, 0, 0.012, 0.004, 0.54, P.white);
    const lines = [
      [0, 0.27, 0.9, 0.012],
      [0, -0.27, 0.9, 0.012],
      [0.45, 0, 0.012, 0.54],
      [-0.45, 0, 0.012, 0.54],
    ] as const;
    for (const [x, z, w, d] of lines) box(p, x, 0.168, z, w, 0.004, d, P.white);
    const centre = new THREE.TorusGeometry(0.08, 0.006, 3, 16);
    centre.rotateX(Math.PI / 2);
    centre.translate(0, 0.168, 0);
    push(p, centre, P.white);
    for (const x of [-0.45, 0.45]) box(p, x, 0.2, 0, 0.012, 0.06, 0.12, P.white);
  }
  // Ring roof canopy: listed outer → inner so its top faces upward.
  ring(
    p,
    [
      [1.05, 0.56],
      [0.9, 0.62],
    ],
    P.white,
    seg,
    oval,
  );
  ring(
    p,
    [
      [0.9, 0.62],
      [0.9, 0.59],
      [1.05, 0.53],
    ],
    P.paleStone,
    seg,
    oval,
  );
  const ribs = detail === 0 ? 28 : detail === 1 ? 14 : 0;
  for (let i = 0; i < ribs; i += 1) {
    const a = (i / ribs) * Math.PI * 2;
    // Facade fin plus a radial roof truss for each structural bay.
    const fin = new THREE.BoxGeometry(0.03, 0.44, 0.05);
    fin.rotateY(a);
    fin.translate(Math.sin(a) * 1.02, 0.32, Math.cos(a) * 1.02 * oval);
    push(p, fin, P.white);
    const from = new THREE.Vector3(Math.sin(a) * 1.05, 0.58, Math.cos(a) * 1.05 * oval);
    const to = new THREE.Vector3(Math.sin(a) * 0.9, 0.645, Math.cos(a) * 0.9 * oval);
    const truss = new THREE.BoxGeometry(0.02, from.distanceTo(to), 0.02);
    truss.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        to.clone().sub(from).normalize(),
      ),
    );
    const mid = from.clone().lerp(to, 0.5);
    truss.translate(mid.x, mid.y, mid.z);
    push(p, truss, P.silver, "metal");
  }
  if (detail < 2) {
    // Floodlight strips under the roof's inner edge.
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const g = new THREE.BoxGeometry(0.16, 0.03, 0.03);
      g.rotateY(a + Math.PI / 2);
      g.translate(Math.sin(a) * 0.9, 0.58, Math.cos(a) * 0.9 * oval);
      push(p, g, P.gold, "windows");
    }
  }
}

function factory(p: ModelParts, detail: number) {
  // Sawtooth-roof factory hall, office block, chimney and a loading yard.
  box(p, 0, 0.05, 0, 2.0, 0.1, 1.9, P.pavement);
  box(p, -0.15, 0.42, -0.2, 1.5, 0.64, 1.1, P.paleStone);
  const teeth = detail === 0 ? 4 : 2;
  for (let i = 0; i < teeth; i += 1) {
    const x = -0.8 + (i + 0.5) * (1.3 / teeth);
    box(p, x, 0.82, -0.2, 1.3 / teeth - 0.04, 0.16, 1.1, P.silver, "metal");
    box(p, x + 0.12, 0.84, -0.2, 0.05, 0.14, 1.04, P.skylight, "glass");
  }
  box(p, 0.72, 0.36, 0.45, 0.46, 0.52, 0.5, P.plaster);
  box(p, 0.72, 0.4, 0.705, 0.36, 0.2, 0.02, P.glass, "glass");
  cyl(p, -0.72, 1.0, 0.55, 0.11, 1.8, P.red, 0.14, 10);
  cyl(p, -0.72, 1.86, 0.55, 0.115, 0.12, P.white, 0.115, 10);
  box(p, -0.15, 0.3, 0.355, 0.5, 0.42, 0.02, P.dark);
  if (detail < 2) {
    for (const x of [0.1, 0.42]) box(p, x, 0.2, 0.7, 0.26, 0.2, 0.18, P.blue, "metal");
    box(p, 0.25, 0.32, 0.7, 0.2, 0.06, 0.18, P.gold, "metal");
  }
}

function runway(p: ModelParts, detail: number) {
  // Dark asphalt strip with a white centre line and edge lights.
  box(p, 0, 0.03, 0, 2.08, 0.06, 2.08, P.asphalt);
  for (const x of [-0.7, 0, 0.7]) box(p, x, 0.065, 0, 0.36, 0.01, 0.08, P.white);
  for (const z of [-0.92, 0.92]) box(p, 0, 0.065, z, 2.08, 0.01, 0.04, P.white);
  if (detail === 0)
    for (const x of [-0.8, 0, 0.8])
      for (const z of [-0.98, 0.98]) box(p, x, 0.09, z, 0.05, 0.05, 0.05, P.gold, "metal");
}

function rail(p: ModelParts, detail: number) {
  // Gravel bed, sleepers and two steel rails running along the line.
  box(p, 0, 0.04, 0, 2.08, 0.08, 1.0, P.sand);
  const sleepers = detail === 0 ? 7 : 4;
  for (let i = 0; i < sleepers; i += 1)
    box(p, -0.9 + (i * 1.8) / (sleepers - 1), 0.09, 0, 0.1, 0.03, 0.8, P.wood);
  for (const z of [-0.25, 0.25]) box(p, 0, 0.12, z, 2.08, 0.04, 0.05, P.silver, "metal");
}

function station(p: ModelParts, detail: number) {
  // Platform beside the track with a canopy and a station hall.
  rail(p, detail);
  box(p, 0, 0.12, 0.72, 2.0, 0.16, 0.55, P.paleStone);
  for (const x of [-0.8, 0, 0.8]) box(p, x, 0.45, 0.72, 0.05, 0.5, 0.05, P.dark, "metal");
  box(p, 0, 0.72, 0.72, 2.08, 0.05, 0.62, P.gulf, "metal");
  box(p, 0, 0.4, -0.75, 1.4, 0.6, 0.5, P.plaster);
  box(p, 0, 0.42, -0.49, 1.2, 0.3, 0.02, P.glass, "glass");
  if (detail < 2) {
    // A train waiting at the platform.
    box(p, -0.1, 0.32, 0, 1.7, 0.36, 0.42, P.white, "metal");
    box(p, -0.1, 0.36, 0.215, 1.5, 0.12, 0.01, P.glass, "glass");
    box(p, -0.1, 0.22, 0.215, 1.7, 0.04, 0.01, P.red);
  }
}

function nbk(p: ModelParts, detail: number) {
  // NBK Tower: a curved glass sail that tapers to a point, framed by pale stone
  // edges, over a low podium with palms.
  box(p, 0, 0.08, 0, 1.94, 0.16, 1.86, P.pavement);
  box(p, 0.08, 0.3, 0.12, 1.5, 0.3, 1.24, P.white);
  box(p, 0.08, 0.3, 0.745, 1.3, 0.2, 0.02, P.glass, "glass");
  if (detail < 2) for (const [x, z] of [[-0.75, 0.75], [-0.45, 0.82], [0.75, 0.8], [-0.8, 0.4]] as const) palm(p, x, z, 0.42);
  const base = 0.45,
    height = 6.4;
  const slices = detail === 0 ? 30 : detail === 1 ? 15 : 8;
  const seg = detail === 0 ? 22 : 12;
  const width = (t: number) => 0.06 + 0.58 * (1 - Math.pow(t, 2.4)) * (1 + 0.12 * Math.sin(t * Math.PI));
  const lean = (t: number) => -0.28 * t * t;
  const depth = 0.58;
  const dh = height / slices;
  for (let i = 0; i < slices; i += 1) {
    const t0 = i / slices,
      t1 = (i + 1) / slices,
      tm = (t0 + t1) / 2;
    const y = base + (i + 0.5) * dh;
    const g = new THREE.CylinderGeometry(width(t1), width(t0), dh * 1.01, seg, 1);
    g.scale(1, 1, depth);
    g.translate(0, y, lean(tm));
    push(p, g, "#8cc0d2", "glass");
    // Pale stone edges along both tips of the sail.
    const w = width(tm);
    for (const side of [-1, 1]) box(p, side * w * 0.97, y, lean(tm), 0.06, dh * 1.02, 0.12, P.limestone);
    if (detail === 0 && i % 2 === 0) {
      const ring = new THREE.CylinderGeometry(width(t0) * 1.005, width(t0) * 1.005, 0.02, seg, 1, true);
      ring.scale(1, 1, depth);
      ring.translate(0, base + i * dh, lean(t0));
      push(p, ring, P.silver, "windows");
    }
  }
  cone(p, 0, base + height + 0.12, lean(1), 0.06, 0.26, P.limestone, 8);
}

/** A rectangular prism that twists and narrows as it rises, with smooth sides. */
function twistPrism(
  p: ModelParts,
  base: number,
  height: number,
  levels: number,
  size: (t: number) => [number, number],
  twist: (t: number) => number,
  tint: string,
  bucket: ModelBucket,
  cap = true,
) {
  const pos: number[] = [],
    idx: number[] = [];
  const corner = (t: number, k: number) => {
    const [w, d] = size(t);
    const cx = (k === 0 || k === 3 ? 1 : -1) * (w / 2),
      cz = (k < 2 ? 1 : -1) * (d / 2);
    const a = twist(t),
      c = Math.cos(a),
      s = Math.sin(a);
    return [cx * c + cz * s, base + height * t, -cx * s + cz * c] as const;
  };
  for (let side = 0; side < 4; side += 1) {
    const start = pos.length / 3;
    for (let i = 0; i <= levels; i += 1)
      for (const k of [side, (side + 1) % 4]) pos.push(...corner(i / levels, k));
    for (let i = 0; i < levels; i += 1) {
      const n = start + i * 2;
      idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  if (cap) {
    const start = pos.length / 3;
    for (let k = 0; k < 4; k += 1) pos.push(...corner(1, k));
    idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  // Face every triangle outward (away from the axis, or up for the cap).
  for (let i = 0; i < idx.length; i += 3) {
    const v = (j: number) => new THREE.Vector3(pos[idx[j]! * 3]!, pos[idx[j]! * 3 + 1]!, pos[idx[j]! * 3 + 2]!);
    const A = v(i),
      B = v(i + 1),
      C = v(i + 2);
    const nrm = B.clone().sub(A).cross(C.clone().sub(A));
    const mid = A.add(B).add(C).divideScalar(3);
    const out = cap && i >= idx.length - 6 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(mid.x, 0, mid.z);
    if (nrm.dot(out) < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  push(p, g, tint, bucket);
}

function tijaria(p: ModelParts, detail: number) {
  // Al Tijaria Tower: dark blue glass that twists smoothly as it rises, with
  // silver floor lines, on a pale podium, topped by a slanted crown and a mast.
  box(p, 0, 0.08, 0, 1.94, 0.16, 1.86, P.pavement);
  box(p, 0, 0.36, 0, 1.4, 0.42, 1.3, P.plaster);
  box(p, 0, 0.32, 0.655, 1.1, 0.24, 0.02, P.glass, "glass");
  if (detail < 2) for (const [x, z] of [[-0.8, 0.78], [0.8, 0.78], [0.82, -0.6]] as const) palm(p, x, z, 0.4);
  const base = 0.57,
    height = 5.2;
  const size = (t: number): [number, number] => {
    const w = 0.66 - 0.16 * t;
    return [w * 1.25, w * 0.95];
  };
  const twist = (t: number) => t * Math.PI * 0.55;
  twistPrism(p, base, height, detail === 0 ? 24 : detail === 1 ? 12 : 6, size, twist, "#1f4a85", "glass");
  // Silver edges up the four corners and floor lines.
  if (detail < 2) {
    const lines = detail === 0 ? 16 : 6;
    for (let i = 1; i < lines; i += 1) {
      const t = i / lines;
      const [w, d] = size(t);
      twistPrism(p, base + height * t, 0.02, 1, () => [w + 0.012, d + 0.012], () => twist(t), P.silver, "windows", false);
    }
  }
  // Slanted crown.
  const crown = new THREE.BoxGeometry(0.62, 0.5, 0.48);
  crown.rotateZ(0.5);
  crown.rotateY(Math.PI * 0.55);
  crown.translate(0, base + height + 0.08, 0);
  push(p, crown, "#1f4a85", "glass");
  cyl(p, 0.05, base + height + 0.75, 0, 0.018, 1.0, P.silver, 0.025, 6, "metal");
  box(p, 0.05, base + height + 1.05, 0, 0.36, 0.025, 0.025, P.silver, "metal");
}

function shaheed(p: ModelParts, detail: number) {
  // Al Shaheed Park: lawns crossed by paths, a lake, rainbow flower beds, the
  // green-roofed Habitat museum, the round Remembrance museum and palm rows.
  box(p, 0, 0.05, 0, 2.06, 0.1, 2.06, P.leaf);
  box(p, 0, 0.105, 0.05, 2.0, 0.012, 0.12, P.paleStone);
  box(p, -0.05, 0.105, 0, 0.12, 0.012, 2.0, P.paleStone);
  // Lake.
  box(p, -0.55, 0.108, 0.52, 0.74, 0.02, 0.6, P.pool, "glass");
  box(p, -0.55, 0.104, 0.52, 0.82, 0.016, 0.68, P.paleStone);
  // Green garden beds.
  box(p, 0.55, 0.12, -0.52, 0.6, 0.03, 0.66, P.leafLight);
  // Habitat museum with a green roof.
  box(p, 0.55, 0.2, 0.52, 0.66, 0.2, 0.56, P.limestone);
  box(p, 0.55, 0.31, 0.52, 0.7, 0.03, 0.6, P.leafLight);
  box(p, 0.55, 0.2, 0.805, 0.5, 0.1, 0.012, P.glass, "glass");
  // The white shell dome by the park, low and wide, over a dark glass base.
  ball(p, 0.02, 0.1, -0.02, 0.48, 0.34, 0.36, P.white, detail);
  cyl(p, 0.02, 0.13, -0.02, 0.44, 0.06, P.deepGlass, 0.44, detail === 0 ? 24 : 12, "glass");
  // Remembrance museum: a low round drum.
  cyl(p, -0.55, 0.2, -0.52, 0.27, 0.2, P.white, 0.29, detail === 0 ? 20 : 10);
  cyl(p, -0.55, 0.315, -0.52, 0.29, 0.03, P.leafLight, 0.29, detail === 0 ? 20 : 10);
  if (detail < 2) {
    // Red jogging track along the edge.
    box(p, 0, 0.112, -0.95, 1.9, 0.014, 0.06, P.track);
    box(p, 0.95, 0.112, 0, 0.06, 0.014, 1.9, P.track);
    for (const [x, z] of [[-0.95, -0.15], [-0.95, 0.2], [0.15, 0.95], [-0.25, 0.95], [0.15, -0.15], [-0.3, -0.2]] as const)
      palm(p, x, z, 0.38);
  }
}


// Architectural detailing pass: real geometry, batched with the existing models.
function architecturalDetail(p: ModelParts, kind: Kind, detail: number) {
  if (detail > 1) return;
  if (kind === "villa" || kind === "modern" || kind === "apartments") {
    for (const x of [-0.82, 0.82]) {
      box(p,x,0.13,0.78,0.25,0.12,0.25,P.limestone);
      ball(p,x,0.29,0.78,0.12,0.15,0.12,P.leaf,detail);
    }
    if (kind === "villa") {
      for (const x of [-0.6,0.6]) {
        arch(p,x,0.59,0.958,0.26,0.37);
        box(p,x,0.37,0.98,0.33,0.045,0.12,P.paleStone);
      }
    }
    if (kind === "modern") {
      for (let i=0;i<5;i++) box(p,-0.67+i*0.12,0.76,0.45,0.035,0.45,0.055,P.wood);
      box(p,0,0.16,0.91,0.58,0.06,0.15,P.paleStone);
    }
  }
  if (kind === "shop" || kind === "police" || kind === "clinic" || kind === "school" || kind === "fire") {
    for (const x of [-0.7,0.7]) {
      box(p,x,0.13,0.65,0.18,0.13,0.18,P.paleStone);
      ball(p,x,0.26,0.65,0.085,0.13,0.085,P.leaf,detail);
    }
  }
  if (kind === "power" || kind === "water" || kind === "factory" || kind === "refinery") {
    for (const x of [-0.7,0.7]) {
      box(p,x,0.15,0.63,0.15,0.15,0.15,P.dark);
      box(p,x,0.26,0.63,0.055,0.13,0.055,P.gold,"metal");
    }
  }
}

const cache = new Map<string, BuildingModel>();

/** 0 = close-up … 2 = far; 3 = the whole country in view: one block per building. */
export type Detail = 0 | 1 | 2 | 3;

const BLOCK_TINT: Partial<Record<Kind, string>> = {
  villa: P.sand,
  modern: P.plaster,
  apartments: P.paleStone,
  shop: P.blue,
  tower: P.deepGlass,
  park: P.leaf,
  shaheed: P.leaf,
  chalet: P.white,
  power: P.silver,
  water: P.gulf,
  factory: P.silver,
  port: P.gold,
  refinery: P.silver,
  runway: P.asphalt,
  rail: P.wood,
  terminal: P.white,
  station: P.gulf,
};

/** The far model: a single box the size of the detailed one, in the kind's colour. */
function blockModel(kind: Kind, level: number, p: ModelParts) {
  const near = buildingModel(kind, level, 2);
  const bounds = new THREE.Box3();
  for (const bucket of ["opaque", "metal", "glass", "windows"] as const) {
    const geo = near[bucket];
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingBox!.isEmpty()) bounds.union(geo.boundingBox!);
  }
  if (bounds.isEmpty()) return;
  const size = bounds.getSize(new THREE.Vector3());
  const mid = bounds.getCenter(new THREE.Vector3());
  const tall = (level >= 4 && kind !== "villa") || kind === "tower";
  box(p, mid.x, size.y / 2, mid.z, Math.min(size.x, 2.08), Math.max(0.06, size.y), Math.min(size.z, 2.08),
    BLOCK_TINT[kind] ?? (tall ? P.deepGlass : P.limestone));
}

/** Kinds drawn from the imported premium meshes; the rest use the procedural models. */
let PREMIUM_KINDS = new Set<string>();
export function setPremiumKinds(kinds: string[] | "all") {
  PREMIUM_KINDS = new Set(kinds === "all" ? ["ALL"] : kinds);
  cache.clear();
  heights.clear();
}

/** Ordinary zones (homes, shops, offices, industry) use the Kenney city kit. */
let KENNEY = true;
export function setKenneyBuildings(on: boolean) {
  KENNEY = on;
  cache.clear();
  heights.clear();
}

export function buildingModel(kind: Kind, level: number, detail: Detail): BuildingModel {
  const key = `${kind}:${level}:${detail}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const replacement = PREMIUM_KINDS.has("ALL") || PREMIUM_KINDS.has(kind) ? premiumModel(kind, level, detail) : undefined;
  if (replacement) { cache.set(key, replacement); return replacement; }
  const kit = KENNEY ? kenneyModel(kind, level, detail) : undefined;
  if (kit) { cache.set(key, kit); return kit; }
  const p = emptyParts();
  roundNow = polish && detail === 0;
  if (detail === 3) blockModel(kind, level, p);
  else switch (kind) {
    case "villa":
      villa(p, detail);
      break;
    case "modern":
      modern(p, detail);
      break;
    case "apartments":
      if (level >= 4) residentialSkyscraper(p, detail, level);
      else apartments(p, detail, level);
      break;
    case "shop":
      if (level >= 4) retailSkyscraper(p, detail, level);
      else shop(p, detail);
      break;
    case "tower":
      if (level >= 4) officeSkyscraper(p, detail, level);
      else tower(p, detail, level);
      break;
    case "power":
      power(p, detail);
      break;
    case "water":
      water(p, detail);
      break;
    case "police":
      police(p, detail);
      break;
    case "fire":
      fireStation(p, detail);
      break;
    case "school":
      school(p, detail);
      break;
    case "clinic":
      clinic(p, detail);
      break;
    case "park":
      park(p, detail);
      break;
    case "kuwait":
      kuwait(p, detail);
      break;
    case "mosque":
      mosque(p, detail);
      break;
    case "liberation":
      liberation(p, detail);
      break;
    case "palace":
      palace(p, detail);
      break;
    case "boubyan":
      boubyan(p, detail);
      break;
    case "chalet":
      chalet(p, detail);
      break;
    case "hamra":
      hamra(p, detail);
      break;
    case "avenues":
      avenues(p, detail);
      break;
    case "opera":
      opera(p, detail);
      break;
    case "mubarakiya":
      mubarakiya(p, detail);
      break;
    case "stadium":
      stadium(p, detail);
      break;
    case "factory":
      factory(p, detail);
      break;
    case "port":
      port(p, detail);
      break;
    case "refinery":
      refinery(p, detail);
      break;
    case "nbk":
      nbk(p, detail);
      break;
    case "tijaria":
      tijaria(p, detail);
      break;
    case "shaheed":
      shaheed(p, detail);
      break;
    case "runway":
      runway(p, detail);
      break;
    case "terminal":
      terminal(p, detail);
      break;
    case "rail":
      rail(p, detail);
      break;
    case "station":
      station(p, detail);
      break;
  }
  architecturalDetail(p, kind, detail);
  if (detail < 2 && ["kuwait","liberation","mosque","palace","hamra","opera","nbk","tijaria","avenues","mubarakiya"].includes(kind)) {
    for (const x of [-0.86,0.86]) {
      box(p,x,0.12,0.94,0.19,0.08,0.16,P.paleStone);
      box(p,x,0.17,0.94,0.14,0.025,0.11,P.leaf);
      lamp(p,x,0.94,0.18,0.24);
    }
    for(let i=0;i<5;i++) box(p,-0.36+i*0.18,0.12,0.94,0.15,0.025,0.13,i%2?P.limestone:P.paleStone);
  }
  const merge = (list: Geo[]) => {
    // Mixed indexed/non-indexed parts (e.g. extruded arches beside boxes) cannot
    // be merged, so give every part an index first.
    for (const item of list)
      if (!item.index)
        item.setIndex(Array.from({ length: item.attributes.position!.count }, (_, i) => i));
    const geo =
      mergeGeometries(list.length ? list : [new THREE.BoxGeometry(0, 0, 0)], false) ??
      new THREE.BoxGeometry(0, 0, 0);
    for (const item of list) item.dispose();
    // A few legacy open decorative prisms are non-indexed. Normalize indices
    // when the merged model is created, including their empty-bucket sentinel.
    const index: number[] = [];
    const count = geo.attributes.position?.count ?? 0;
    for (let i = 0; i < count; i += 1) index.push(i);
    if (!geo.index && count % 3 === 0) geo.setIndex(index);
    geo.computeBoundingSphere();
    return geo;
  };
  roundNow = false;
  const model = {
    opaque: merge(p.opaque),
    metal: merge(p.metal),
    glass: merge(p.glass),
    windows: merge(p.windows),
  };
  if (polish && detail < 2) bakeOcclusion([model.opaque, model.metal, model.glass]);
  cache.set(key, model);
  return model;
}

export function createBuildingObject(
  kind: Kind,
  level: number,
  detail: Detail,
  materials: CityMaterials,
) {
  const model = buildingModel(kind, level, detail);
  const object = new THREE.Group();
  object.name = `building-${kind}`;
  const meshes: THREE.Mesh[] = [];
  for (const bucket of ["opaque", "metal", "glass", "windows"] as const) {
    const mesh = new THREE.Mesh(model[bucket], materials[bucket]);
    mesh.castShadow = bucket !== "windows";
    mesh.receiveShadow = bucket === "opaque";
    object.add(mesh);
    meshes.push(mesh);
  }
  return { object, meshes };
}

export function modelTriangles(kind: Kind, detail: Detail) {
  const model = buildingModel(kind, 1, detail);
  return Object.values(model).reduce(
    (n, g) => n + (g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3),
    0,
  );
}

export function modelVertices(kind: Kind, detail: Detail) {
  const model = buildingModel(kind, 1, detail);
  return Object.values(model).reduce((n, g) => n + g.attributes.position!.count, 0);
}

const heights = new Map<string, number>();

/** Top of a model above its base (world units), cached per kind/level/detail. */
export function modelHeight(kind: Kind, level: number, detail: Detail) {
  const key = `${kind}:${level}:${detail}`;
  let top = heights.get(key);
  if (top === undefined) {
    top = 0;
    const model = buildingModel(kind, level, detail);
    for (const bucket of ["opaque", "metal", "glass", "windows"] as const) {
      const geo = model[bucket];
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (!geo.boundingBox!.isEmpty()) top = Math.max(top, geo.boundingBox!.max.y);
    }
    heights.set(key, top);
  }
  return top;
}

/** Anything a batch can hold: it is told which slot it occupies. */
export type BatchItem = { slot: number };

/**
 * Every building of one model (kind, level, detail) drawn as instances: one
 * InstancedMesh per material bucket, all sharing a single matrix buffer. Adding and
 * removing are O(1) (swap with the last slot); only written slots are re-uploaded.
 */
export class BuildingBatch<T extends BatchItem> {
  readonly meshes: THREE.InstancedMesh[] = [];
  readonly items: T[] = [];
  private matrices: THREE.InstancedBufferAttribute;
  private dirtyFrom = Infinity;
  private dirtyTo = -1;

  constructor(
    readonly key: string,
    model: BuildingModel,
    materials: CityMaterials,
    parent: THREE.Object3D,
    readonly detail: Detail,
    capacity = 8,
  ) {
    this.matrices = this.allocate(capacity);
    for (const bucket of ["opaque", "metal", "glass", "windows"] as const) {
      const geo = model[bucket];
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      // Empty buckets are a zero-size placeholder box: never worth a draw call.
      if (!geo.boundingSphere || geo.boundingSphere.radius === 0) continue;
      const mesh = new THREE.InstancedMesh(geo, materials[bucket], 0);
      mesh.instanceMatrix = this.matrices;
      mesh.name = `buildings-${key}-${bucket}`;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      mesh.castShadow = bucket !== "windows";
      mesh.receiveShadow = bucket === "opaque";
      mesh.userData.castShadow = mesh.castShadow;
      parent.add(mesh);
      this.meshes.push(mesh);
    }
  }

  private allocate(capacity: number) {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 16), 16);
    attribute.setUsage(THREE.DynamicDrawUsage);
    return attribute;
  }

  get count() {
    return this.items.length;
  }

  /** Appends an item; the caller writes its matrix right after. */
  add(item: T) {
    const slot = this.items.length;
    if (slot * 16 >= this.matrices.array.length) {
      const grown = this.allocate(Math.max(16, slot * 2));
      (grown.array as Float32Array).set(this.matrices.array as Float32Array);
      for (const mesh of this.meshes) {
        // Frees the old GPU buffer; the renderer re-registers the mesh on next use.
        mesh.dispose();
        mesh.instanceMatrix = grown;
      }
      this.matrices = grown;
      this.dirtyFrom = 0;
      this.dirtyTo = Math.max(this.dirtyTo, slot);
    }
    this.items.push(item);
    item.slot = slot;
    this.updateCount();
  }

  /** Removes the item in `slot`, moving the last item into the gap. */
  remove(slot: number) {
    const last = this.items.length - 1;
    if (slot < 0 || slot > last) return;
    if (slot !== last) {
      const moved = this.items[last]!;
      this.items[slot] = moved;
      moved.slot = slot;
      const array = this.matrices.array as Float32Array;
      array.copyWithin(slot * 16, last * 16, last * 16 + 16);
      this.markDirty(slot);
    }
    this.items.pop();
    this.updateCount();
  }

  /** Base at (x, y, z), turned `angle` around Y, scaled `spread` across and `rise` up. */
  write(
    slot: number,
    x: number,
    y: number,
    z: number,
    angle: number,
    spread: number,
    rise: number,
  ) {
    const e = this.matrices.array as Float32Array;
    const o = slot * 16;
    const cos = Math.cos(angle) * spread;
    const sin = Math.sin(angle) * spread;
    e[o] = cos;
    e[o + 1] = 0;
    e[o + 2] = -sin;
    e[o + 3] = 0;
    e[o + 4] = 0;
    e[o + 5] = rise;
    e[o + 6] = 0;
    e[o + 7] = 0;
    e[o + 8] = sin;
    e[o + 9] = 0;
    e[o + 10] = cos;
    e[o + 11] = 0;
    e[o + 12] = x;
    e[o + 13] = y;
    e[o + 14] = z;
    e[o + 15] = 1;
    this.markDirty(slot);
  }

  private markDirty(slot: number) {
    if (slot < this.dirtyFrom) this.dirtyFrom = slot;
    if (slot > this.dirtyTo) this.dirtyTo = slot;
  }

  get dirty() {
    return this.dirtyTo >= 0;
  }

  /** Uploads the written slots (one contiguous range) once per frame. */
  flush() {
    if (this.dirtyTo < 0) return;
    const from = this.dirtyFrom;
    const to = Math.min(this.dirtyTo, this.items.length - 1);
    this.dirtyFrom = Infinity;
    this.dirtyTo = -1;
    if (to < from) return;
    this.matrices.clearUpdateRanges();
    this.matrices.addUpdateRange(from * 16, (to - from + 1) * 16);
    this.matrices.needsUpdate = true;
  }

  /** Far-detail batches may skip the shadow pass when nothing they hold can reach it. */
  setShadows(cast: boolean) {
    for (const mesh of this.meshes) mesh.castShadow = cast && Boolean(mesh.userData.castShadow);
  }

  private updateCount() {
    const count = this.items.length;
    for (const mesh of this.meshes) {
      mesh.count = count;
      mesh.visible = count > 0;
    }
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.removeFromParent();
      mesh.dispose();
    }
    this.meshes.length = 0;
    this.items.length = 0;
  }
}
