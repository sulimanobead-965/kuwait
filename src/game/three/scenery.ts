import * as THREE from "three";
import { vehiclePieces, type VehicleStyle } from "./vehicle-geo.ts";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { COLS, LAND, ROWS } from "../../game/land.ts";
import { CAMERA_PITCH_DEGREES, CELL_SIZE, LAND_HEIGHT, cellWorld } from "./camera.ts";
import { PALETTE as P } from "./palette.ts";
import { roadIsSchematic, type Sim } from "../sim.ts";
import { roadMarkingsAt } from "./road-markings.ts";
import { beachHeight, coastAt, coastField, COAST_SOLID } from "./coast.ts";
import { districtById, sectorAt } from "../districts.ts";
import { lonLatToCell, PLACES, type Place } from "../places.ts";
import { getLang, t } from "../../i18n/index.ts";

function tint(geo: THREE.BufferGeometry, color: string) {
  const c = new THREE.Color(color);
  const colors = new Float32Array(geo.attributes.position!.count * 3);
  for (let i = 0; i < colors.length; i += 3) {
    colors[i] = c.r;
    colors[i + 1] = c.g;
    colors[i + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

function box(
  list: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
) {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(x, y, z);
  list.push(tint(geo, color));
}

function merge(list: THREE.BufferGeometry[]) {
  const geo = list.length
    ? (mergeGeometries(list, false) ?? new THREE.BoxGeometry(0, 0, 0))
    : new THREE.BoxGeometry(0, 0, 0);
  for (const g of list) g.dispose();
  geo.computeBoundingSphere();
  return geo;
}

/** Axis-aligned boxes collected as plain numbers and written straight into one geometry. */
type BoxBatch = number[];
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const batchColors = new Map<string, THREE.Color>();

function addBox(
  batch: BoxBatch,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: string,
) {
  let tone = batchColors.get(color);
  if (!tone) batchColors.set(color, (tone = new THREE.Color(color)));
  batch.push(x, y, z, w, h, d, tone.r, tone.g, tone.b);
}

/**
 * Same geometry as merging one tinted BoxGeometry per entry (position, normal, uv,
 * color and index), without allocating thousands of intermediate geometries.
 */
function buildBoxes(batch: BoxBatch) {
  const count = batch.length / 9;
  if (!count) {
    const empty = new THREE.BoxGeometry(0, 0, 0);
    empty.computeBoundingSphere();
    return empty;
  }
  const unitPos = UNIT_BOX.getAttribute("position").array as Float32Array;
  const unitNormal = UNIT_BOX.getAttribute("normal").array as Float32Array;
  const unitUv = UNIT_BOX.getAttribute("uv").array as Float32Array;
  const unitIndex = UNIT_BOX.index!.array;
  const verts = unitPos.length / 3;
  const position = new Float32Array(count * verts * 3);
  const normal = new Float32Array(count * verts * 3);
  const uv = new Float32Array(count * verts * 2);
  const color = new Float32Array(count * verts * 3);
  const index = new Uint32Array(count * unitIndex.length);
  for (let b = 0; b < count; b += 1) {
    const o = b * 9;
    const x = batch[o]!,
      y = batch[o + 1]!,
      z = batch[o + 2]!,
      w = batch[o + 3]!,
      h = batch[o + 4]!,
      d = batch[o + 5]!;
    const cr = batch[o + 6]!,
      cg = batch[o + 7]!,
      cb = batch[o + 8]!;
    const v0 = b * verts;
    for (let v = 0; v < verts; v += 1) {
      const i3 = (v0 + v) * 3;
      position[i3] = unitPos[v * 3]! * w + x;
      position[i3 + 1] = unitPos[v * 3 + 1]! * h + y;
      position[i3 + 2] = unitPos[v * 3 + 2]! * d + z;
      color[i3] = cr;
      color[i3 + 1] = cg;
      color[i3 + 2] = cb;
    }
    normal.set(unitNormal, v0 * 3);
    uv.set(unitUv, v0 * 2);
    const i0 = b * unitIndex.length;
    for (let k = 0; k < unitIndex.length; k += 1) index[i0 + k] = unitIndex[k]! + v0;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  return geo;
}

/** Terrain is split into squares of this many cells, so off-screen land is skipped. */
const TERRAIN_CHUNK = 64;

/** The beach surface of one terrain chunk: a grid of shared corners per coast cell. */
class Beach {
  pos: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.col), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((this.pos.length / 3) * 2), 2));
    geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(this.idx), 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }
}

/** Desert sand, warm and slightly varied (the shader adds the fine detail). */
const DESERT_TONES = ["#d6b17a", "#d2ac74", "#d9b680", "#cfa86f"];

/**
 * A tileable desert sand texture (the same recipe as Dira Tycoon's ground):
 * layered value noise for broad tone, wind ripples bent by noise, fine grain and
 * the odd pebble. Made once on a canvas; the terrain samples it in world space.
 */
let sandTex: THREE.Texture | null = null;
function sandTexture(N = 512) {
  if (sandTex) return sandTex;
  let seed = 21;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const G = 64;
  const grid = new Float32Array(G * G).map(() => rnd());
  const vn = (x: number, y: number, f: number) => {
    x *= (f / N) * G;
    y *= (f / N) * G;
    const xi = Math.floor(x),
      yi = Math.floor(y),
      fx = x - xi,
      fy = y - yi;
    const g = (a: number, b: number) => grid[(((b % G) + G) % G) * G + (((a % G) + G) % G)]!;
    const sx = fx * fx * (3 - 2 * fx),
      sy = fy * fy * (3 - 2 * fy);
    return (g(xi, yi) * (1 - sx) + g(xi + 1, yi) * sx) * (1 - sy) + (g(xi, yi + 1) * (1 - sx) + g(xi + 1, yi + 1) * sx) * sy;
  };
  const cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const cx = cv.getContext("2d")!;
  const img = cx.createImageData(N, N),
    d = img.data;
  for (let y = 0; y < N; y += 1)
    for (let i = 0; i < N; i += 1) {
      const big = vn(i, y, 1) * 0.55 + vn(i, y, 2) * 0.3 + vn(i, y, 4) * 0.15;
      const mid = vn(i + 300, y, 8);
      const warp = vn(i + 99, y + 77, 3) * 40;
      const rip = Math.sin(((y + warp + i * 0.5) * 2 * Math.PI * 29) / N) * 0.5 + 0.5;
      const grain = (rnd() - 0.5) * 18;
      const peb = rnd() < 0.004 ? -40 - rnd() * 40 : 0;
      const k = (y * N + i) * 4;
      const t = big - 0.5,
        rr = rip * (0.4 + mid);
      d[k] = 214 + t * 46 + rr * 9 + grain + peb;
      d[k + 1] = 192 + t * 40 + rr * 8 + grain + peb;
      d[k + 2] = 150 + t * 30 + rr * 6 + grain * 0.8 + peb;
      d[k + 3] = 255;
    }
  cx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  sandTex = tex;
  return tex;
}

export function createTerrain() {
  // Per chunk: land boxes inland, and the smooth beach surface along the coast.
  const chunks = new Map<number, { tiles: BoxBatch; beach: Beach }>();
  const chunkOf = (c: number, r: number) => {
    const id = Math.floor(r / TERRAIN_CHUNK) * 1000 + Math.floor(c / TERRAIN_CHUNK);
    let ch = chunks.get(id);
    if (!ch) chunks.set(id, (ch = { tiles: [], beach: new Beach() }));
    return ch;
  };
  const F = coastField();
  const solid = (c: number, r: number) => F[r * COLS + c]! >= COAST_SOLID;
  for (let r = 0; r < ROWS; r += 1) {
    let c = 0;
    while (c < COLS) {
      // Land near the sea is drawn by the beach surface below.
      if (!LAND[r]![c] || !solid(c, r)) {
        c += 1;
        continue;
      }
      const start = c;
      const kind = LAND[r]![c];
      const block = Math.floor(start / TERRAIN_CHUNK);
      const { tiles } = chunkOf(start, r);
      // A run stops at the edge of its chunk.
      while (c < COLS && LAND[r]![c] === kind && solid(c, r) && Math.floor(c / TERRAIN_CHUNK) === block) c += 1;
      const a = cellWorld(start, r);
      const b = cellWorld(c - 1, r);
      const width = b.x - a.x + CELL_SIZE * 0.997;
      addBox(
        tiles,
        (a.x + b.x) / 2,
        LAND_HEIGHT / 2 - 0.08,
        a.z,
        width,
        LAND_HEIGHT,
        CELL_SIZE * 0.997,
        // Land across the border is a darker, greyer desert; one even sand tone here
        // (stripes by row looked artificial; the shader adds patches and pebbles).
        kind === 2
          ? (start + r) % 2 === 0
            ? "#b3a588"
            : "#afa184"
          : DESERT_TONES[0]!,
      );
    }
  }
  // The beach: a smooth surface over every cell where land meets sea, its height and
  // colour from the blurred land field (dry sand on top, wet sand down the slope).
  const SUB = 2;
  const dry = new THREE.Color("#e8d2a0"),
    wet = new THREE.Color("#c7a56d"),
    desert = new THREE.Color(DESERT_TONES[0]!),
    tmp = new THREE.Color();
  const colorAt = (f: number) => {
    if (f >= 0.8) return tmp.copy(desert);
    if (f >= 0.6) return tmp.copy(dry).lerp(desert, (f - 0.6) / 0.2);
    if (f >= 0.45) return tmp.copy(dry);
    return tmp.copy(wet).lerp(dry, Math.max(0, (f - 0.3) / 0.15));
  };
  for (let r = 0; r < ROWS; r += 1)
    for (let c = 0; c < COLS; c += 1) {
      const f0 = F[r * COLS + c]!;
      if (f0 >= COAST_SOLID && LAND[r]![c]) continue;
      // Deep under the water line: nothing to see.
      if (f0 < 0.12 && coastAt(c - 0.5, r - 0.5) < 0.2 && coastAt(c + 0.5, r + 0.5) < 0.2 && coastAt(c + 0.5, r - 0.5) < 0.2 && coastAt(c - 0.5, r + 0.5) < 0.2) continue;
      const { beach } = chunkOf(c, r);
      const base = beach.pos.length / 3;
      for (let j = 0; j <= SUB; j += 1)
        for (let i = 0; i <= SUB; i += 1) {
          const cc = c - 0.5 + i / SUB,
            rr = r - 0.5 + j / SUB;
          const f = coastAt(cc, rr);
          const at = cellWorld(cc, rr);
          const col = colorAt(f);
          beach.pos.push(at.x, beachHeight(f), at.z);
          beach.col.push(col.r, col.g, col.b);
        }
      for (let j = 0; j < SUB; j += 1)
        for (let i = 0; i < SUB; i += 1) {
          const v = base + j * (SUB + 1) + i;
          // Counter-clockwise seen from above (+z is "down" the rows).
          beach.idx.push(v, v + SUB + 1, v + 1, v + 1, v + SUB + 1, v + SUB + 2);
        }
    }
  const group = new THREE.Group();
  // Flat, matte ground: Lambert shading looks the same here and is much cheaper per
  // pixel than the physically based material, and land fills most of the screen.
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  // Natural desert on the tops: soft lighter and darker patches, scattered pebbles,
  // and now and then a low green shrub, all from the world position (no texture).
  const sand = typeof document !== "undefined" ? sandTexture() : null;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSand = { value: sand };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLandW;\nvarying float vLandUp;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvLandW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvLandUp = normal.y;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vLandW;
        varying float vLandUp;
        uniform sampler2D uSand;
        float landHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5453); }
        float landNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(landHash(i), landHash(i + vec2(1.0, 0.0)), u.x), mix(landHash(i + vec2(0.0, 1.0)), landHash(i + vec2(1.0, 1.0)), u.x), u.y);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        if (vLandUp > 0.5) {
          vec2 p = vLandW.xz;
          // Real sand: the texture at two scales (so it never visibly repeats),
          // normalised by its mean colour so the land keeps its own tone.
          vec3 sA = texture2D(uSand, p * 0.022).rgb;
          vec3 sB = texture2D(uSand, p * 0.0061 + 0.37).rgb;
          vec3 sandC = mix(sA, sB, 0.45) / vec3(0.84, 0.753, 0.588);
          diffuseColor.rgb *= sandC;
          // Very broad, gentle changes of tone across the country.
          float n1 = landNoise(p * 0.012);
          diffuseColor.rgb *= 0.95 + 0.1 * n1;
        }`,
      );
  };
  // Separate meshes per chunk: the camera only draws the chunks it can see, and
  // the shadow pass only those near the player. The low shore walls cast no shadow
  // worth its cost.
  for (const { tiles, beach } of chunks.values()) {
    if (tiles.length) {
      const land = new THREE.Mesh(buildBoxes(tiles), material);
      land.receiveShadow = true;
      land.name = "land";
      group.add(land);
    }
    if (beach.pos.length) {
      const geo = beach.build();
      const shore = new THREE.Mesh(geo, material);
      shore.receiveShadow = true;
      shore.name = "shore";
      group.add(shore);
    }
  }
  return { group, material };
}

/** Soft pastel per numbered parcel so neighboring sectors read apart on sand. */
const PARCEL_TINTS = ["#8fc7b4", "#e3a98b", "#a7b5e0", "#d9c86f", "#c49ccc", "#86b9d6", "#b9cf8c", "#e3a0ad"];

function parcelTint(number: number) {
  return PARCEL_TINTS[(number - 1 + PARCEL_TINTS.length * 8) % PARCEL_TINTS.length]!;
}

/** Every land cell's four grid edges for one district, built once and then sliced. */
const gridCache = new Map<
  string,
  { keys: string[]; positions: Float32Array; colors: Float32Array }
>();

function gridTemplate(district: Sim["district"]) {
  const id = district ?? "";
  const cached = gridCache.get(id);
  if (cached) return cached;
  const keys: string[] = [];
  for (let r = 0; r < ROWS; r += 1)
    for (let c = 0; c < COLS; c += 1)
      if (LAND[r]![c] === 1 && !roadIsSchematic(district, `${c},${r}`)) keys.push(`${c},${r}`);
  // 4 edges × 2 vertices per cell.
  const positions = new Float32Array(keys.length * 24);
  const colors = new Float32Array(keys.length * 32);
  const half = CELL_SIZE / 2;
  const y = LAND_HEIGHT + 0.015;
  const base = new THREE.Color(P.dark);
  const edge = new THREE.Color();
  let p = 0,
    q = 0;
  for (const key of keys) {
    const [c, r] = key.split(",").map(Number) as [number, number];
    const { x, z } = cellWorld(c, r);
    const own = sectorAt(district ?? null, key);
    if (own !== undefined) edge.set(parcelTint(own)).multiplyScalar(0.45);
    const sides = [
      [x - half, z - half, x + half, z - half, 0, -1],
      [x + half, z - half, x + half, z + half, 1, 0],
      [x + half, z + half, x - half, z + half, 0, 1],
      [x - half, z + half, x - half, z - half, -1, 0],
    ] as const;
    for (const [x0, z0, x1, z1, dc, dr] of sides) {
      // Parcel borders are drawn darker and in the parcel's own hue.
      const border = own !== undefined && sectorAt(district ?? null, `${c + dc},${r + dr}`) !== own;
      const color = border ? edge : base;
      const alpha = border ? 0.55 : 0.17;
      positions.set([x0, y, z0, x1, y, z1], p);
      colors.set([color.r, color.g, color.b, alpha, color.r, color.g, color.b, alpha], q);
      p += 6;
      q += 8;
    }
  }
  const template = { keys, positions, colors };
  gridCache.set(id, template);
  return template;
}

/**
 * Tile outlines for every open land cell. The per-district template is computed once;
 * later calls (every road change while a tool is active) only copy the cells that are
 * not in `avoid`, which keeps the ~32k-cell free zone cheap to refresh.
 */
export function createGrid(
  avoid: ReadonlySet<string> = new Set(),
  district: Sim["district"] = null,
  /** Only cells within `radius` of this cell (the whole country is too many lines). */
  around?: { c: number; r: number; radius: number },
) {
  const template = gridTemplate(district);
  const kept: number[] = [];
  for (let i = 0; i < template.keys.length; i += 1) {
    if (around) {
      const key = template.keys[i]!;
      const comma = key.indexOf(",");
      const c = +key.slice(0, comma),
        r = +key.slice(comma + 1);
      if (Math.abs(c - around.c) > around.radius || Math.abs(r - around.r) > around.radius) continue;
    }
    if (!avoid.has(template.keys[i]!)) kept.push(i);
  }
  const positions = new Float32Array(kept.length * 24);
  const colors = new Float32Array(kept.length * 32);
  // Copy runs of consecutive kept cells in one go.
  let out = 0;
  for (let k = 0; k < kept.length;) {
    let end = k + 1;
    while (end < kept.length && kept[end] === kept[end - 1]! + 1) end += 1;
    const from = kept[k]!,
      count = end - k;
    positions.set(template.positions.subarray(from * 24, (from + count) * 24), out * 24);
    colors.set(template.colors.subarray(from * 32, (from + count) * 32), out * 32);
    out += count;
    k = end;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 4));
  const material = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
  return new THREE.LineSegments(geometry, material);
}

/**
 * Always-visible parcel wash: a faint pastel fill per numbered sector and a thin,
 * slightly stronger strip along each parcel's outer edge. Null outside planned districts.
 */
export function createParcels(avoid: ReadonlySet<string>, district: Sim["district"] = null) {
  const sectors = districtById(district)?.sectors;
  if (!sectors?.length) return null;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const y = LAND_HEIGHT + 0.006;
  const half = CELL_SIZE / 2;
  const strip = 0.16;
  const color = new THREE.Color();
  const quad = (x0: number, z0: number, x1: number, z1: number, alpha: number) => {
    const i = positions.length / 3;
    positions.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
    for (let k = 0; k < 4; k += 1) colors.push(color.r, color.g, color.b, alpha);
    indices.push(i, i + 2, i + 1, i, i + 3, i + 2);
  };
  for (const sector of sectors) {
    for (const { c, r } of sector.cells) {
      const key = `${c},${r}`;
      if (avoid.has(key) || roadIsSchematic(district, key) || !LAND[r]?.[c]) continue;
      const { x, z } = cellWorld(c, r);
      color.set(parcelTint(sector.number));
      quad(x - half, z - half, x + half, z + half, 0.3);
      color.multiplyScalar(0.55);
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        if (sectorAt(district ?? null, `${c + dc},${r + dr}`) === sector.number) continue;
        if (dc === 1) quad(x + half - strip, z - half, x + half, z + half, 0.6);
        if (dc === -1) quad(x - half, z - half, x - half + strip, z + half, 0.6);
        if (dr === 1) quad(x - half, z + half - strip, x + half, z + half, 0.6);
        if (dr === -1) quad(x - half, z - half, x + half, z - half + strip, 0.6);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  // Lit like the sand underneath, so the wash dims with the day-night cycle.
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  return mesh;
}
/**
 * Asphalt, paint and street lamps for `roadKeys`. `all` is every road on the map
 * (defaults to `roadKeys`): markings and lamps look at neighbors, so a chunk of the
 * network is drawn exactly as it would be as part of the whole.
 */
/** Road surface top, kerbs and the curve sizes (fractions of a cell). */
const ROAD_TOP = LAND_HEIGHT + 0.013;
const KERB = "#d8d2c4";
const KERB_W = 0.09;
const FILLET = 0.5;
const ARC_STEPS = 8;

/** Flat triangles (road curves and kerbs), written as one indexed geometry. */
class Surface {
  pos: number[] = [];
  col: number[] = [];
  tri(a: [number, number], b: [number, number], c: [number, number], y: number, color: string) {
    let tone = batchColors.get(color);
    if (!tone) batchColors.set(color, (tone = new THREE.Color(color)));
    // Keep every face pointing up (counter-clockwise seen from above).
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const pts = cross > 0 ? [a, c, b] : [a, b, c];
    for (const p of pts) {
      this.pos.push(p[0], y, p[1]);
      this.col.push(tone.r, tone.g, tone.b);
    }
  }
  /** A sloped quad with its own heights and colours at each corner (upward facing). */
  quad(...q: { x: number; y: number; z: number; col: THREE.Color }[]) {
    const [a, b, c, d] = q as [typeof q[0], typeof q[0], typeof q[0], typeof q[0]];
    for (const [p, r, t] of [
      [a, b, c],
      [a, c, d],
    ] as const) {
      const cross = (r.x - p.x) * (t.z - p.z) - (r.z - p.z) * (t.x - p.x);
      const tri = cross > 0 ? [p, t, r] : [p, r, t];
      for (const v of tri) {
        this.pos.push(v.x, v.y, v.z);
        this.col.push(v.col.r, v.col.g, v.col.b);
      }
    }
  }
  /** A ribbon along a polyline, from each point to its offset point. */
  ribbon(inner: [number, number][], outer: [number, number][], y: number, color: string) {
    for (let i = 0; i + 1 < inner.length; i += 1) {
      this.tri(inner[i]!, outer[i]!, outer[i + 1]!, y, color);
      this.tri(inner[i]!, outer[i + 1]!, inner[i + 1]!, y, color);
    }
  }
  build() {
    const n = this.pos.length / 3;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    const normal = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) normal[i * 3 + 1] = 1;
    geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.col), 3));
    geo.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1));
    return geo;
  }
}

/**
 * Roads that look like real streets: a turn is drawn as a smooth curve (its outer
 * corner rounded off, the inner corner filled with a small curve on open land), so a
 * staircase of cells reads as one curving road; light kerbs line the edges.
 * `occupied` (building lots) keeps the inner curves off built land.
 */
export function createRoads(
  roadKeys: readonly string[],
  all?: ReadonlySet<string>,
  occupied?: { has(key: string): boolean },
  /** Cells under the smooth highways (createHighways), not drawn here. */
  highways?: ReadonlySet<string>,
) {
  const asphalt: BoxBatch = [];
  const markings: BoxBatch = [];
  const lights: BoxBatch = [];
  /** Lamp posts: hidden with the paint and lamps when zoomed far out. */
  const posts: BoxBatch = [];
  const curves = new Surface();
  const roads = all ?? new Set(roadKeys);
  const isRoad = (c: number, r: number) => roads.has(`${c},${r}`);
  // Cells under a smooth highway: the ribbon covers them (side streets end at its edge).
  const hidden = (c: number, r: number) => !!highways?.has(`${c},${r}`);
  /** A turn: exactly two road neighbours, at a right angle (on land). */
  const turnOf = (c: number, r: number) => {
    if (LAND[r]?.[c] !== 1) return null;
    const n: [number, number][] = [];
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const)
      if (isRoad(c + dc, r + dr)) n.push([dc, dr]);
    if (n.length !== 2) return null;
    const [a, b] = n as [[number, number], [number, number]];
    if (a[0] === -b[0] && a[1] === -b[1]) return null;
    return { a, b };
  };
  const half = CELL_SIZE / 2;
  const turns = new Set<string>();
  for (const key of roadKeys) {
    const comma = key.indexOf(",");
    const c = +key.slice(0, comma),
      r = +key.slice(comma + 1);
    if (hidden(c, r)) continue;
    const turn = turnOf(c, r);
    if (!turn) continue;
    turns.add(key);
    const { x, z } = cellWorld(c, r);
    const { a, b } = turn;
    // The inner corner, where the two connected sides meet.
    const ix = x + (a[0] + b[0]) * half,
      iz = z + (a[1] + b[1]) * half;
    // A diagonal: a staircase of turns (the next cell turns back the other way).
    const stepBack = (d: [number, number], e: [number, number]) => {
      const n = turnOf(c + d[0], r + d[1]);
      if (!n) return false;
      const want = (v: [number, number]) =>
        (n.a[0] === v[0] && n.a[1] === v[1]) || (n.b[0] === v[0] && n.b[1] === v[1]);
      return want([-d[0], -d[1]]) && want([-e[0], -e[1]]);
    };
    const diagonal = stepBack(a, b) || stepBack(b, a);
    // Outer edge: a quarter circle round the inner corner (a real turn), or a straight
    // 45° cut (a diagonal road).
    const arc = (radius: number): [number, number][] =>
      diagonal
        ? [
            [ix - radius * a[0], iz - radius * a[1]],
            [ix - radius * b[0], iz - radius * b[1]],
          ]
        : Array.from({ length: ARC_STEPS + 1 }, (_, k) => {
            const th = (k / ARC_STEPS) * (Math.PI / 2);
            return [ix - radius * (Math.cos(th) * a[0] + Math.sin(th) * b[0]), iz - radius * (Math.cos(th) * a[1] + Math.sin(th) * b[1])];
          });
    const outer = arc(CELL_SIZE);
    for (let k = 0; k + 1 < outer.length; k += 1) curves.tri([ix, iz], outer[k]!, outer[k + 1]!, ROAD_TOP, P.asphalt);
    if (!diagonal) curves.ribbon(arc(CELL_SIZE - KERB_W), outer, ROAD_TOP + 0.004, KERB);
    // Inner edge: fill the open diagonal cell's corner with a small curve.
    const dc = c + a[0] + b[0],
      dr = r + a[1] + b[1];
    if (LAND[dr]?.[dc] === 1 && !isRoad(dc, dr) && !occupied?.has(`${dc},${dr}`)) {
      // (A diagonal needs no fill: its 45° cuts already make one straight road.)
      if (!diagonal) {
        const f = CELL_SIZE * FILLET;
        const qx = ix + f * (a[0] + b[0]),
          qz = iz + f * (a[1] + b[1]);
        const fillet: [number, number][] = Array.from({ length: ARC_STEPS + 1 }, (_, k) => {
          const ph = (k / ARC_STEPS) * (Math.PI / 2);
          return [qx - f * (Math.cos(ph) * b[0] + Math.sin(ph) * a[0]), qz - f * (Math.cos(ph) * b[1] + Math.sin(ph) * a[1])];
        });
        for (let k = 0; k < ARC_STEPS; k += 1) curves.tri([ix, iz], fillet[k]!, fillet[k + 1]!, ROAD_TOP, P.asphalt);
        const out = fillet.map(([px, pz]): [number, number] => {
          const ddx = qx - px,
            ddz = qz - pz,
            len = Math.hypot(ddx, ddz) || 1;
          return [px + (ddx / len) * KERB_W, pz + (ddz / len) * KERB_W];
        });
        curves.ribbon(fillet, out, ROAD_TOP + 0.004, KERB);
      }
    }
  }
  // Continuous asphalt: one slab per run of road along a row (a whole street is one
  // box, not one per cell); turns are drawn as curves above.
  const rows = new Map<number, number[]>();
  /** Kerb cells per side and line: "x±1:c" (east/west sides) or "z±1:r" (north/south). */
  const kerbRuns = new Map<string, number[]>();
  for (const key of roadKeys) {
    if (turns.has(key)) continue;
    const comma = key.indexOf(",");
    const c = +key.slice(0, comma),
      r = +key.slice(comma + 1);
    if (hidden(c, r)) continue;
    // Kerbs along the sides that open onto land (merged into runs below).
    if (LAND[r]?.[c] === 1)
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        if (isRoad(c + dc, r + dr) || LAND[r + dr]?.[c + dc] !== 1) continue;
        const k = dc ? `x${dc}:${c}` : `z${dr}:${r}`;
        let run = kerbRuns.get(k);
        if (!run) kerbRuns.set(k, (run = []));
        run.push(dc ? r : c);
      }
    let list = rows.get(r);
    if (!list) rows.set(r, (list = []));
    list.push(c);
  }
  for (const [r, cs] of rows) {
    cs.sort((a, b) => a - b);
    for (let i = 0; i < cs.length; ) {
      let j = i;
      while (j + 1 < cs.length && cs[j + 1] === cs[j]! + 1) j += 1;
      const a = cellWorld(cs[i]!, r),
        b = cellWorld(cs[j]!, r);
      addBox(asphalt, (a.x + b.x) / 2, LAND_HEIGHT + 0.005, a.z, CELL_SIZE * (j - i + 1), 0.016, CELL_SIZE, P.asphalt);
      i = j + 1;
    }
  }
  // One flat strip per straight run of kerb (a whole street side is two triangles).
  for (const [k, list] of kerbRuns) {
    const alongZ = k[0] === "x";
    const side = Number(k.slice(1, k.indexOf(":")));
    const line = Number(k.slice(k.indexOf(":") + 1));
    list.sort((p, q) => p - q);
    for (let i = 0; i < list.length; ) {
      let j = i;
      while (j + 1 < list.length && list[j + 1] === list[j]! + 1) j += 1;
      const a = alongZ ? cellWorld(line, list[i]!) : cellWorld(list[i]!, line);
      const b = alongZ ? cellWorld(line, list[j]!) : cellWorld(list[j]!, line);
      if (alongZ) {
        const x1 = a.x + side * half,
          x0 = x1 - side * KERB_W;
        curves.ribbon([[x0, a.z - half], [x0, b.z + half]], [[x1, a.z - half], [x1, b.z + half]], ROAD_TOP + 0.004, KERB);
      } else {
        const z1 = a.z + side * half,
          z0 = z1 - side * KERB_W;
        curves.ribbon([[a.x - half, z0], [b.x + half, z0]], [[a.x - half, z1], [b.x + half, z1]], ROAD_TOP + 0.004, KERB);
      }
      i = j + 1;
    }
  }
  for (const key of [...roadKeys].sort()) {
    const [c, r] = key.split(",").map(Number);
    if (hidden(c!, r!)) continue;
    const { x, z } = cellWorld(c!, r!);
    if (LAND[r!]?.[c!] === 0) {
      // A bridge over the sea: concrete deck, piers down into the water, and railings
      // along the sides that do not continue the bridge.
      addBox(asphalt, x, LAND_HEIGHT - 0.09, z, CELL_SIZE, 0.18, CELL_SIZE, P.paleStone);
      if ((c! + r!) % 2 === 0) addBox(asphalt, x, LAND_HEIGHT / 2 - 0.35, z, 0.42, LAND_HEIGHT + 0.6, 0.42, P.paleStone);
      const along = (dc: number, dr: number) => roads.has(`${c! + dc},${r! + dr}`) || (LAND[r! + dr]?.[c! + dc] ?? 0) !== 0;
      const rail = (dx: number, dz: number, w: number, d: number) =>
        addBox(asphalt, x + dx, LAND_HEIGHT + 0.12, z + dz, w, 0.2, d, P.white);
      const edge = CELL_SIZE / 2 - 0.05;
      if (!along(0, -1)) rail(0, -edge, CELL_SIZE, 0.08);
      if (!along(0, 1)) rail(0, edge, CELL_SIZE, 0.08);
      if (!along(-1, 0)) rail(-edge, 0, 0.08, CELL_SIZE);
      if (!along(1, 0)) rail(edge, 0, 0.08, CELL_SIZE);
    }
    for (const mark of roadMarkingsAt(roads, c!, r!)) {
      const along = mark.axis === "x";
      const xShift = mark.type === "stop" ? mark.dc * CELL_SIZE * 0.35 : 0;
      const zShift = mark.type === "stop" ? mark.dr * CELL_SIZE * 0.35 : 0;
      const length = mark.type === "dash" ? CELL_SIZE * 0.27 : CELL_SIZE * 0.31;
      addBox(markings, x + xShift, LAND_HEIGHT + 0.016, z + zShift,
        along ? length : 0.052, 0.005, along ? 0.052 : length, "#e3d8ba");
    }
    const horizontal = roads.has(`${c + 1},${r}`) || roads.has(`${c - 1},${r}`);
    const vertical = roads.has(`${c},${r - 1}`) || roads.has(`${c},${r + 1}`);
    if ((c! + r!) % 4 === 0 && (horizontal || vertical) && !turns.has(key)) {
      const lx = x + (horizontal ? 0 : CELL_SIZE * 0.405);
      const lz = z + (horizontal ? -CELL_SIZE * 0.45 : 0);
      addBox(posts, lx, LAND_HEIGHT + 0.463, lz, 0.042, 0.9, 0.042, P.dark);
      const armX = lx + (horizontal ? 0 : -0.08);
      const armZ = lz + (horizontal ? 0.08 : 0);
      addBox(
        posts,
        armX,
        LAND_HEIGHT + 0.89,
        armZ,
        horizontal ? 0.045 : 0.21,
        0.05,
        horizontal ? 0.21 : 0.045,
        P.dark,
      );
      addBox(
        lights,
        armX,
        LAND_HEIGHT + 0.865,
        armZ,
        horizontal ? 0.07 : 0.14,
        0.026,
        horizontal ? 0.14 : 0.07,
        P.gold,
      );
    }
  }
  const details = buildBoxes(posts);
  // Merge only the parts that have something in them (an empty batch has no colours).
  const parts = [asphalt.length ? buildBoxes(asphalt) : null, curves.pos.length ? curves.build() : null].filter(
    (g): g is THREE.BufferGeometry => g !== null,
  );
  const surface = parts.length === 0 ? buildBoxes(asphalt) : parts.length === 1 ? parts[0]! : mergeGeometries(parts, false)!;
  surface.computeBoundingSphere();
  return {
    asphalt: surface,
    markings: buildBoxes(markings),
    details,
    lights: buildBoxes(lights),
  };
}

/** Width of a highway ribbon (world units). */
export const HIGHWAY_WIDTH = CELL_SIZE * 1.35;

/**
 * Highways along their smooth lines (cell coordinates): a wide asphalt ribbon with
 * light kerbs, white edge lines and a dashed centre line, a little above the grid
 * roads so side streets join under it.
 */
export function createHighways(input: readonly (readonly [number, number])[][]) {
  const surf = new Surface();
  const W = HIGHWAY_WIDTH;
  // Keep only stretches whose whole width (and kerbs) stands on firm land.
  const half = (W / 2 + 0.3) / CELL_SIZE;
  const onLand = (path: readonly (readonly [number, number])[], i: number) => {
    const [c, r] = path[i]!;
    const a = path[Math.max(0, i - 1)]!,
      b = path[Math.min(path.length - 1, i + 1)]!;
    let dc = b[0] - a[0],
      dr = b[1] - a[1];
    const len = Math.hypot(dc, dr) || 1;
    dc /= len;
    dr /= len;
    return coastAt(c, r) >= 0.7 && coastAt(c - dr * half, r + dc * half) >= 0.62 && coastAt(c + dr * half, r - dc * half) >= 0.62;
  };
  const paths: (readonly [number, number])[][] = [];
  for (const path of input) {
    // Resample long straight runs so the land check sees the whole length.
    const dense: [number, number][] = [];
    for (let i = 0; i + 1 < path.length; i += 1) {
      const [c0, r0] = path[i]!,
        [c1, r1] = path[i + 1]!;
      const n = Math.max(1, Math.ceil(Math.hypot(c1 - c0, r1 - r0) / 0.5));
      for (let k = 0; k < n; k += 1) dense.push([c0 + ((c1 - c0) * k) / n, r0 + ((r1 - r0) * k) / n]);
    }
    dense.push([...path[path.length - 1]!] as [number, number]);
    // Straight stretches need only their ends.
    const thin = (pts: [number, number][]) => {
      const res: [number, number][] = [pts[0]!];
      for (let i = 1; i + 1 < pts.length; i += 1) {
        const a = res[res.length - 1]!,
          b = pts[i]!,
          c = pts[i + 1]!;
        const turn = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]));
        if (Math.min(turn, Math.PI * 2 - turn) > 0.035 || Math.hypot(b[0] - a[0], b[1] - a[1]) > 40) res.push(b);
      }
      res.push(pts[pts.length - 1]!);
      return res;
    };
    let cur: [number, number][] = [];
    for (let i = 0; i < dense.length; i += 1) {
      if (onLand(dense, i)) cur.push(dense[i]!);
      else {
        if (cur.length > 2) paths.push(thin(cur));
        cur = [];
      }
    }
    if (cur.length > 2) paths.push(thin(cur));
  }
  const y = ROAD_TOP + 0.003;
  const offset = (pts: { x: number; z: number }[], d: number): [number, number][] =>
    pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)]!,
        b = pts[Math.min(pts.length - 1, i + 1)]!;
      let dx = b.x - a.x,
        dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      return [p.x - dz * d, p.z + dx * d];
    });
  // Every road's segments in world space, to find where two highways cross.
  const world = paths.map((path) => path.map(([c, r]) => cellWorld(c, r)));
  const reach = W / 2 + KERB_W + 0.05;
  const insideOther = (x: number, z: number, self: number) => {
    for (let j = 0; j < world.length; j += 1) {
      if (j === self) continue;
      const q = world[j]!;
      for (let i = 0; i + 1 < q.length; i += 1) {
        const a = q[i]!,
          b = q[i + 1]!;
        const dx = b.x - a.x,
          dz = b.z - a.z;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)) < reach) return true;
      }
    }
    return false;
  };
  const STEP = CELL_SIZE * 0.25;
  world.forEach((pts, self) => {
    if (pts.length < 2) return;
    const left = offset(pts, W / 2),
      right = offset(pts, -W / 2);
    surf.ribbon(left, right, y, P.asphalt);
    // Fine points along the road; kerbs, edge lines and dashes stop where another
    // highway crosses, so the junction reads as one open patch of asphalt.
    const fine: { x: number; z: number }[] = [];
    for (let i = 0; i + 1 < pts.length; i += 1) {
      const a = pts[i]!,
        b = pts[i + 1]!;
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / STEP));
      for (let k = 0; k < n; k += 1) fine.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
    }
    fine.push(pts[pts.length - 1]!);
    const open = fine.map((p) => !insideOther(p.x, p.z, self));
    const runs: { x: number; z: number }[][] = [];
    let cur: { x: number; z: number }[] = [];
    fine.forEach((p, i) => {
      if (open[i]) cur.push(p);
      else {
        if (cur.length > 1) runs.push(cur);
        cur = [];
      }
    });
    if (cur.length > 1) runs.push(cur);
    const e = W / 2 - 0.12;
    for (const run of runs) {
      const l = offset(run, W / 2),
        r = offset(run, -W / 2);
      // Kerbs on both sides, then white edge lines.
      surf.ribbon(offset(run, W / 2 + KERB_W), l, y + 0.004, KERB);
      surf.ribbon(r, offset(run, -W / 2 - KERB_W), y + 0.004, KERB);
      surf.ribbon(offset(run, e), offset(run, e - 0.05), y + 0.005, "#efece2");
      surf.ribbon(offset(run, -e + 0.05), offset(run, -e), y + 0.005, "#efece2");
    }
    // Dashed centre line: one dash every other fine step, only on open road.
    for (let i = 0; i + 1 < fine.length; i += 1) {
      if (i % 4 > 1 || !open[i] || !open[i + 1]) continue;
      const a = fine[i]!,
        b = fine[i + 1]!;
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const ux = (b.x - a.x) / len,
        uz = (b.z - a.z) / len;
      surf.ribbon([[a.x - uz * 0.03, a.z + ux * 0.03], [b.x - uz * 0.03, b.z + ux * 0.03]], [[a.x + uz * 0.03, a.z - ux * 0.03], [b.x + uz * 0.03, b.z - ux * 0.03]], y + 0.005, "#efece2");
    }
  });
  const geo = surf.build();
  geo.computeBoundingSphere();
  return geo;
}

export function palmGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.035, 0.065, 1.25, 6);
  trunk.translate(0, 0.625, 0);
  parts.push(tint(trunk, P.trunk));
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    const leaf = new THREE.ConeGeometry(0.13, 0.75, 4);
    leaf.rotateZ(Math.PI / 2.5);
    leaf.rotateY(-angle);
    leaf.translate(Math.cos(angle) * 0.26, 1.29, Math.sin(angle) * 0.26);
    parts.push(tint(leaf, i % 2 ? P.leaf : P.leafLight));
  }
  return merge(parts);
}

export function carGeometry(style: VehicleStyle = "sedan") {
  // White paint: each car's instance colour tints it.
  return merge(vehiclePieces("#ffffff", style));
}

export function createDistrictNumbers(district: import("../districts.ts").District) {
  const group = new THREE.Group();
  const textures: THREE.Texture[] = [];
  for (const sector of district.sectors) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    ctx.beginPath();
    ctx.arc(64, 64, 47, 0, Math.PI * 2);
    ctx.fillStyle = "#eadcbf";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#4f735e";
    ctx.stroke();
    ctx.fillStyle = "#173c40";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = 'bold 64px "Noto Kufi Arabic", sans-serif';
    // Arabic-Indic digits in Arabic, Western digits in English.
    ctx.fillText(
      getLang() === "ar"
        ? String(sector.number).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]!)
        : String(sector.number),
      64,
      63,
    );
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    textures.push(map);
    const at = cellWorld(sector.x, sector.y);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    label.rotation.x = -Math.PI / 2;
    label.position.set(at.x, LAND_HEIGHT + 0.05, at.z);
    group.add(label);
  }
  group.userData.textures = textures;
  return group;
}
export function disposeDistrictNumbers(group: THREE.Group) {
  const textures = group.userData.textures as THREE.Texture[] | undefined;
  if (textures) for (const texture of textures) texture.dispose();
  group.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose();
      (node.material as THREE.Material).dispose();
    }
  });
}

/** View height where area names start to appear, and where they are fully opaque. */
const PLACE_FADE_START = 52;
const PLACE_FADE_END = 78;

/**
 * Area names (places.ts, in the current language) as camera-facing sprites over the
 * terrain. They keep a constant on-screen size and fade in only when the camera is
 * zoomed out far enough to read the map as a whole; `updatePlaceLabels` drives both
 * every frame. A language switch rebuilds the group (see `CityWorld.setLang`).
 */
export function createPlaceLabels() {
  const group = new THREE.Group();
  group.name = "place-labels";
  const items: { sprite: THREE.Sprite; material: THREE.SpriteMaterial; size: number }[] = [];
  const rtl = getLang() === "ar";
  const draw = (canvas: HTMLCanvasElement, place: Place) => {
    const name = t(place.name);
    const px = place.major ? 64 : 48;
    const font = `bold ${px}px "Noto Kufi Arabic", "Noto Sans Arabic", sans-serif`;
    const ctx = canvas.getContext("2d")!;
    ctx.font = font;
    const width = Math.ceil(ctx.measureText(name).width + px * 1.6);
    canvas.width = Math.min(1024, width);
    canvas.height = Math.ceil(px * 2.1);
    const water = place.name === "جون الكويت";
    // A navy pill with a light rim and white text (water names: a pale sea pill).
    const pad = px * 0.18;
    const w = canvas.width - pad * 2,
      h = canvas.height - pad * 2,
      r = h / 2;
    ctx.beginPath();
    ctx.moveTo(pad + r, pad);
    ctx.lineTo(pad + w - r, pad);
    ctx.arc(pad + w - r, pad + r, r, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(pad + r, pad + h);
    ctx.arc(pad + r, pad + r, r, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, pad, 0, pad + h);
    if (water) {
      g.addColorStop(0, "rgba(230, 246, 252, 0.92)");
      g.addColorStop(1, "rgba(180, 222, 240, 0.92)");
    } else {
      g.addColorStop(0, "rgba(28, 82, 150, 0.95)");
      g.addColorStop(1, "rgba(8, 30, 62, 0.95)");
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = px * 0.09;
    ctx.strokeStyle = water ? "rgba(20, 90, 120, 0.8)" : "rgba(175, 214, 247, 0.9)";
    ctx.stroke();
    ctx.font = font;
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = water ? "#0e4a5e" : "#ffffff";
    ctx.shadowColor = water ? "transparent" : "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = px * 0.08;
    ctx.shadowOffsetY = px * 0.04;
    ctx.fillText(name, canvas.width / 2, canvas.height / 2 + px * 0.06);
    ctx.shadowColor = "transparent";
  };
  const canvases: [HTMLCanvasElement, Place, THREE.CanvasTexture, THREE.Sprite][] = [];
  for (const place of PLACES) {
    const canvas = document.createElement("canvas");
    draw(canvas, place);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({
      map,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      fog: false,
      opacity: 0,
    });
    const sprite = new THREE.Sprite(material);
    const cell = lonLatToCell(place.lon, place.lat);
    const at = cellWorld(cell.c, cell.r);
    sprite.position.set(at.x, LAND_HEIGHT + 3, at.z);
    sprite.renderOrder = 20;
    sprite.userData.aspect = canvas.width / canvas.height;
    group.add(sprite);
    items.push({ sprite, material, size: place.major ? 0.05 : 0.036 });
    canvases.push([canvas, place, map, sprite]);
  }
  // Redraw once the Arabic web font is ready, so the first frame's fallback face is replaced.
  void document.fonts?.ready.then(() => {
    for (const [canvas, place, map, sprite] of canvases) {
      draw(canvas, place);
      map.needsUpdate = true;
      sprite.userData.aspect = canvas.width / canvas.height;
    }
  });
  group.userData.items = items;
  group.visible = false;
  return group;
}

export function updatePlaceLabels(group: THREE.Group, viewHeight: number, yawDegrees = 45) {
  const t = THREE.MathUtils.smoothstep(viewHeight, PLACE_FADE_START, PLACE_FADE_END);
  group.visible = t > 0.01;
  if (!group.visible) return;
  const items = group.userData.items as {
    sprite: THREE.Sprite;
    material: THREE.SpriteMaterial;
    size: number;
  }[];
  // Declutter in screen space for the current heading: labels are
  // listed by priority, and one that would overlap an earlier shown label is hidden
  // until the player zooms in far enough for both to fit.
  const sinPitch = Math.sin(THREE.MathUtils.degToRad(CAMERA_PITCH_DEGREES));
  const yaw = THREE.MathUtils.degToRad(yawDegrees);
  const cosYaw = Math.cos(yaw),
    sinYaw = Math.sin(yaw);
  const shown: { x: number; y: number; w: number; h: number }[] = [];
  for (const { sprite, material, size } of items) {
    material.opacity = t;
    const h = viewHeight * size;
    const w = h * (sprite.userData.aspect as number);
    sprite.scale.set(w, h, 1);
    const x = sprite.position.x * cosYaw - sprite.position.z * sinYaw;
    const y = (sprite.position.x * sinYaw + sprite.position.z * cosYaw) * sinPitch;
    sprite.visible = !shown.some(
      (o) => Math.abs(o.x - x) < (o.w + w) * 0.5 && Math.abs(o.y - y) < (o.h + h) * 0.45,
    );
    if (sprite.visible) shown.push({ x, y, w, h });
  }
}

export function disposePlaceLabels(group: THREE.Group) {
  group.traverse((node) => {
    if (node instanceof THREE.Sprite) {
      node.material.map?.dispose();
      node.material.dispose();
    }
  });
}
