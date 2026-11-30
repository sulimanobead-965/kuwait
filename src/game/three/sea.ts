/**
 * The sea: light turquoise over the shallows, through teal, to deep blue offshore,
 * with a gentle 3D swell, glinting ripples, and white foam that rolls in and
 * breaks along every beach. Colour and foam come from each point's distance to the
 * nearest land (worked out once from the map into a small texture).
 */
import * as THREE from "three";
import { COLS, ROWS } from "../land.ts";
import { coastAt, SHORE_F } from "./coast.ts";
import { CELL_SIZE } from "./camera.ts";

/** Distance to land is kept up to this many cells (open sea beyond). */
const MAX_DIST = 40;

function distanceTexture() {
  // Twice the map's resolution, measured from the smooth shoreline (coast.ts), so the
  // shallows and the foam follow the flowing beach rather than the square cells.
  const W = COLS * 2,
    H = ROWS * 2;
  const dist = new Float32Array(W * H);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) dist[y * W + x] = coastAt((x + 0.5) / 2 - 0.5, (y + 0.5) / 2 - 0.5) >= SHORE_F ? 0 : 1e6;
  // Two-pass chamfer distance, in half cells.
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 1e6 : dist[y * W + x]!);
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      const i = y * W + x;
      dist[i] = Math.min(dist[i]!, at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
    }
  for (let y = H - 1; y >= 0; y -= 1)
    for (let x = W - 1; x >= 0; x -= 1) {
      const i = y * W + x;
      dist[i] = Math.min(dist[i]!, at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
    }
  const data = new Uint8Array(W * H);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.round((Math.min(MAX_DIST, dist[i]! / 2) / MAX_DIST) * 255);
  const tex = new THREE.DataTexture(data, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** A small tiling noise image: sampling it is far cheaper than computing noise. */
function noiseTexture() {
  const n = 64;
  const raw = new Float32Array(n * n);
  for (let i = 0; i < raw.length; i += 1) raw[i] = Math.random();
  // Smooth it a little (two box-blur passes, wrapping) so it reads as soft noise.
  let cur = raw;
  for (let pass = 0; pass < 2; pass += 1) {
    const next = new Float32Array(n * n);
    for (let y = 0; y < n; y += 1)
      for (let x = 0; x < n; x += 1) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy += 1)
          for (let dx = -1; dx <= 1; dx += 1) sum += cur[((y + dy + n) % n) * n + ((x + dx + n) % n)]!;
        next[y * n + x] = sum / 9;
      }
    cur = next;
  }
  let lo = 1,
    hi = 0;
  for (const v of cur) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const data = new Uint8Array(n * n);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.round(((cur[i]! - lo) / (hi - lo || 1)) * 255);
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createSea(size: number) {
  const uniforms = {
    uNoise: { value: noiseTexture() },
    /** 1 = full detail (ripples, glints); 0 on a struggling device. */
    uDetail: { value: 1 },
    uTime: { value: 0 },
    uDist: { value: distanceTexture() },
    uGrid: { value: new THREE.Vector3(COLS, ROWS, CELL_SIZE) },
  };
  const geometry = new THREE.PlaneGeometry(size, size, 96, 96);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshPhongMaterial({ color: "#1aa6b8", specular: "#9fd8e6", shininess: 60 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float uTime;\nvarying vec3 vSea;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec4 seaW = modelMatrix * vec4(transformed, 1.0);
        // A slow swell: a few long waves crossing at angles.
        transformed.y += 0.045 * sin(seaW.x * 0.21 + uTime * 0.9)
                       + 0.035 * sin(seaW.z * 0.27 - uTime * 0.7)
                       + 0.02 * sin((seaW.x + seaW.z) * 0.5 + uTime * 1.4);
        vSea = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime;
        uniform sampler2D uDist;
        uniform vec3 uGrid;
        uniform sampler2D uNoise;
        uniform float uDetail;
        varying vec3 vSea;
        float seaNoise(vec2 p) { return texture2D(uNoise, p / 8.0).r; }`,
      )
      .replace(
        "vec4 diffuseColor = vec4( diffuse, opacity );",
        `vec2 seaUv = vec2(vSea.x / uGrid.z / uGrid.x + 0.5, vSea.z / uGrid.z / uGrid.y + 0.5);
        float d = texture2D(uDist, seaUv).r * ${MAX_DIST.toFixed(1)};
        // Out past the map the sea is open and deep.
        if (seaUv.x < 0.0 || seaUv.x > 1.0 || seaUv.y < 0.0 || seaUv.y > 1.0) d = ${MAX_DIST.toFixed(1)};
        vec3 shallow = vec3(0.50, 0.90, 0.86);
        vec3 teal = vec3(0.10, 0.66, 0.74);
        vec3 deep = vec3(0.03, 0.20, 0.47);
        float n = seaNoise(vSea.xz * 0.9 + uTime * 0.15);
        float wob = n - 0.5;
        vec3 seaCol = mix(shallow, teal, smoothstep(0.4, 5.0, d + wob));
        seaCol = mix(seaCol, deep, smoothstep(4.0, 26.0, d + wob * 3.0));
        // Ripples: brighter crests drifting across the surface.
        if (uDetail > 0.5) {
          float rip = seaNoise(vSea.xz * 1.8 + vec2(uTime * 0.35, -uTime * 0.25));
          seaCol += vec3(0.07, 0.09, 0.09) * smoothstep(0.62, 0.9, rip) * (1.0 - smoothstep(10.0, 30.0, d));
        }
        // Foam: bands rolling in to the shore, and a bright surf line on the beach.
        float band = sin(d * 4.2 + uTime * 2.2 + n * 3.0);
        float foam = smoothstep(0.8, 1.0, band) * (1.0 - smoothstep(0.4, 2.8, d)) * (0.65 + 0.35 * n);
        foam += (1.0 - smoothstep(0.35, 1.05, d)) * (0.6 + 0.4 * sin(uTime * 1.8 + n * 6.0));
        seaCol = mix(seaCol, vec3(0.97, 0.99, 1.0), clamp(foam, 0.0, 0.92));
        vec4 diffuseColor = vec4(seaCol, opacity);`,
      )
      .replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
        // Small moving waves bend the light (glints on the water).
        if (uDetail > 0.5) normal = normalize(normal + 0.12 * vec3(
          sin(vSea.x * 2.1 + uTime * 1.3) + 0.6 * sin(vSea.z * 3.3 - uTime * 1.7),
          0.0,
          cos(vSea.z * 2.4 + uTime * 1.1) + 0.6 * cos(vSea.x * 2.9 + uTime * 1.5)));`,
      );
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "sea";
  return {
    mesh,
    update(time: number) {
      uniforms.uTime.value = time;
    },
    /** Full water detail, or the lighter version for a struggling device. */
    setDetail(full: boolean) {
      uniforms.uDetail.value = full ? 1 : 0;
    },
  };
}
