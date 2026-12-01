/**
 * A small sedan or SUV built from a few shaped pieces: a body with a sloped
 * bonnet and boot, a cabin with a glass band under a body-coloured roof, round
 * wheels with silver hubs, head and tail lights and dark bumpers. Front is +z,
 * wheels stand on y = 0. Every piece carries vertex colours and UVs and is
 * non-indexed, so the pieces merge with each other and with box parts.
 */
import * as THREE from "three";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";

export type VehicleStyle = "sedan" | "suv";

function finish(g: THREE.BufferGeometry, hex: string) {
  const geo = g.index ? g.toNonIndexed() : g;
  if (geo !== g) g.dispose();
  const c = new THREE.Color(hex);
  const n = geo.attributes.position!.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) colors.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (!geo.attributes.normal) geo.computeVertexNormals();
  return geo;
}

/** A solid made from two horizontal rectangles: [halfWidth, zBack, zFront] at y0 and y1. */
function slab(y0: number, b: [number, number, number], y1: number, t: [number, number, number]) {
  const pts: THREE.Vector3[] = [];
  for (const [y, [hw, zb, zf]] of [
    [y0, b],
    [y1, t],
  ] as const)
    for (const x of [-hw, hw]) for (const z of [zb, zf]) pts.push(new THREE.Vector3(x, y, z));
  return new ConvexGeometry(pts);
}

/**
 * The pieces of one vehicle, in vertex colours. `body` colours the paint (white
 * when an instance colour will tint it); `glass` and the trim stay dark.
 */
export function vehiclePieces(body: string, style: VehicleStyle = "sedan", detailed = true) {
  const out: THREE.BufferGeometry[] = [];
  const suv = style === "suv";
  const hw = suv ? 0.155 : 0.15;
  const L = suv ? 0.33 : 0.32; // half length
  const belt = suv ? 0.2 : 0.17;
  const roof = suv ? 0.33 : 0.275;
  // Body: flat sides, the bonnet and boot sloping down at the ends.
  out.push(finish(slab(0.055, [hw, -L, L], belt, [hw, -L + 0.03, L - 0.05]), body));
  // Cabin in paint, then a slightly wider glass band around it, then the roof.
  const cb: [number, number, number] = suv ? [hw - 0.01, -L + 0.04, 0.12] : [hw - 0.01, -0.17, 0.13];
  const ct: [number, number, number] = suv ? [hw - 0.025, -L + 0.06, 0.04] : [hw - 0.035, -0.1, 0.04];
  out.push(finish(slab(belt, cb, roof, ct), body));
  const lerp = (t: number): [number, number, number] => [
    cb[0] + (ct[0] - cb[0]) * t + 0.004,
    cb[1] + (ct[1] - cb[1]) * t - 0.004,
    cb[2] + (ct[2] - cb[2]) * t + 0.004,
  ];
  const g0 = 0.12,
    g1 = 0.85;
  out.push(finish(slab(belt + (roof - belt) * g0, lerp(g0), belt + (roof - belt) * g1, lerp(g1)), "#22313b"));
  // Wheels with hubs.
  const wr = suv ? 0.07 : 0.062;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const z = sz * (L - 0.1);
      const tyre = new THREE.CylinderGeometry(wr, wr, 0.05, detailed ? 12 : 8);
      tyre.rotateZ(Math.PI / 2);
      tyre.translate(sx * (hw - 0.015), wr, z);
      out.push(finish(tyre, "#1b1f22"));
      if (detailed) {
        const hub = new THREE.CylinderGeometry(wr * 0.55, wr * 0.55, 0.052, 8);
        hub.rotateZ(Math.PI / 2);
        hub.translate(sx * (hw - 0.012), wr, z);
        out.push(finish(hub, "#c9cfd3"));
      }
    }
  const part = (x: number, y: number, z: number, w: number, h: number, d: number, hex: string) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    out.push(finish(g, hex));
  };
  // Bumpers, lights.
  part(0, 0.075, L + 0.004, hw * 2 - 0.02, 0.04, 0.02, "#3a4046");
  part(0, 0.075, -L - 0.004, hw * 2 - 0.02, 0.04, 0.02, "#3a4046");
  for (const sx of [-1, 1]) {
    part(sx * (hw - 0.045), 0.13, L - 0.01, 0.06, 0.03, 0.03, "#fff7d6");
    part(sx * (hw - 0.04), 0.135, -L + 0.008, 0.06, 0.03, 0.02, "#c8262e");
  }
  if (suv && detailed)
    for (const sx of [-1, 1]) part(sx * (hw - 0.03), roof + 0.012, -0.05, 0.012, 0.012, 0.32, "#9aa2a8");
  return out;
}
