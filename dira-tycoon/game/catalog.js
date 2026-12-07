// Building catalogue: the models players choose from when they build. All are generated in code
// (kuwait.js: Kuwaiti villas, apartment blocks, towers and big facilities; d1..d4 are the hand-made dioramas).
import * as THREE from "./vendor/three.module.min.js?v=73";
import { dioramaBuilding, dioramaTile, TILE_TOP } from "./diorama.js?v=73";
import { KW, kuwaitBuilding } from "./kuwait.js?v=73";

// ids: "k" + level + variant (k10 = first villa), per building level (1 houses, 2 apartment block, 3 tower, 4 big facility)
export const CATALOG = Object.fromEntries([1, 2, 3, 4].map((l) => [l, ["d" + l, ...KW[l].map((_, i) => "k" + l + i)]]));
export const CAT_SRC = () => "Tycoon";
export const thumbURL = (id) => `game/assets/catalog/thumbs/${id}.jpg?v=73`;
export const validModel = (id, level) => typeof id === "string" && (CATALOG[level] || []).includes(id);
export const randomModel = (level) => { const l = CATALOG[level] || []; return l[Math.floor(Math.random() * l.length)] || null; };
export const catalogReady = () => true;
export const loadCatalog = () => Promise.resolve(true);

const MAXH = [0, 1.7, 3.2, 6.2, 6.6];
// the building shown on a lot: a chosen model on a paved tile, or the level's diorama
export function catalogBuilding(level, color, id) {
  if (typeof id === "string" && id[0] === "m") id = "k" + level + (+id.slice(1) % KW[level].length);   // models from older saves
  if (!id || id[0] !== "k") return dioramaBuilding(id && id[0] === "d" ? +id[1] : level, color);
  const g = dioramaTile(color), b = kuwaitBuilding(+id[1], +id.slice(2), color);
  const h = new THREE.Box3().setFromObject(b).max.y || 1;
  b.scale.setScalar(Math.min(1, MAXH[+id[1]] / h)); b.position.y = TILE_TOP;
  g.add(b); return g;
}
