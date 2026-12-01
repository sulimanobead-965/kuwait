/**
 * A smooth coastline. The map is land and water squares; blurring that map gives a
 * field f (1 on land, 0 at sea) whose 0.5 contour is a smooth, flowing shore. The
 * beach surface, the sea's foam and the highways' ends all follow this field
 * instead of the square cell edges.
 */
import { COLS, LAND, ROWS } from "../land.ts";

let field: Float32Array | null = null;

/** Land blurred twice with a 3×3 kernel (cells; land of any country counts). */
export function coastField(): Float32Array {
  if (field) return field;
  let a: Float32Array = new Float32Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r += 1) for (let c = 0; c < COLS; c += 1) a[r * COLS + c] = LAND[r]?.[c] ? 1 : 0;
  const k = [1, 2, 1];
  for (let pass = 0; pass < 2; pass += 1) {
    const b = new Float32Array(COLS * ROWS);
    for (let r = 0; r < ROWS; r += 1)
      for (let c = 0; c < COLS; c += 1) {
        let sum = 0,
          w = 0;
        for (let dr = -1; dr <= 1; dr += 1)
          for (let dc = -1; dc <= 1; dc += 1) {
            const cc = Math.min(COLS - 1, Math.max(0, c + dc)),
              rr = Math.min(ROWS - 1, Math.max(0, r + dr));
            const kw = k[dc + 1]! * k[dr + 1]!;
            sum += a[rr * COLS + cc]! * kw;
            w += kw;
          }
        b[r * COLS + c] = sum / w;
      }
    a = b;
  }
  field = a;
  return a;
}

/** The field at a point in cell coordinates (cell centres are whole numbers). */
export function coastAt(c: number, r: number) {
  const f = coastField();
  const x = Math.min(COLS - 1.001, Math.max(0, c)),
    y = Math.min(ROWS - 1.001, Math.max(0, r));
  const c0 = Math.floor(x),
    r0 = Math.floor(y);
  const tx = x - c0,
    ty = y - r0;
  const i = r0 * COLS + c0;
  const top = f[i]! * (1 - tx) + f[i + 1]! * tx;
  const bottom = f[i + COLS]! * (1 - tx) + f[i + COLS + 1]! * tx;
  return top * (1 - ty) + bottom * ty;
}

/** Land squares near the sea are drawn by the smooth beach instead of as boxes. */
export const COAST_SOLID = 0.985;

/** Ground height on the beach from the field: flat land on top, a slope into the sea. */
export const LAND_TOP = 0.22;
const BEACH_BOTTOM = -0.36;
export function beachHeight(f: number) {
  const t = Math.min(1, Math.max(0, (f - 0.28) / 0.3));
  return BEACH_BOTTOM + (LAND_TOP - BEACH_BOTTOM) * t * t * (3 - 2 * t);
}

/** Where the beach meets the sea surface (y = -0.19). */
export const SHORE_F = 0.385;
