/* mesher.js — extract the cave surface from the world SDF (surface nets).
 *
 * The world is split into cubic chunks. Each chunk samples s(p) on a grid
 * with a one-sample apron, places one vertex per sign-changing cell and emits
 * a quad per sign-changing edge it OWNS. Ownership is exclusive and vertex
 * positions depend only on the global field, so neighbouring chunks meet
 * exactly: no cracks, no overlaps, one continuous surface through junctions.
 *
 * With {voxel: 0.5, detail: true} the renderer asks for a finer surface that
 * is also fractured into ledges and facets. That detail only ever cuts INTO
 * the rock (0..~0.9 m), so the hull can never touch rock the player can't see.
 *
 * Pure JS: runs in a Web Worker in the browser and in Node tests. */

import { vnoise } from "./world.js";

export const MESH = { chunk: 16, voxel: 1.0 };

// palette: base colour, alt colour (strata), cavity colour, glow amount
export const PALETTES = {
  base:    { a: [0.36, 0.40, 0.42], b: [0.25, 0.30, 0.34], glow: 0.0 },
  bay:     { a: [0.46, 0.44, 0.40], b: [0.30, 0.31, 0.33], glow: 0.0 },
  kelp:    { a: [0.30, 0.40, 0.36], b: [0.20, 0.30, 0.28], glow: 0.22 },
  echo:    { a: [0.34, 0.38, 0.48], b: [0.22, 0.25, 0.34], glow: 0.15 },
  rust:    { a: [0.50, 0.33, 0.24], b: [0.32, 0.20, 0.16], glow: 0.05 },
  safe:    { a: [0.34, 0.42, 0.46], b: [0.24, 0.31, 0.36], glow: 0.4 },
  crystal: { a: [0.36, 0.34, 0.48], b: [0.22, 0.22, 0.32], glow: 0.45 },
  basalt:  { a: [0.24, 0.25, 0.28], b: [0.15, 0.15, 0.18], glow: 0.12 },
  warden:  { a: [0.42, 0.26, 0.24], b: [0.24, 0.14, 0.14], glow: 0.08 },
  shaft:   { a: [0.34, 0.38, 0.39], b: [0.24, 0.27, 0.28], glow: 0.1 },
};
const METAL = { a: [0.36, 0.30, 0.24], b: [0.20, 0.17, 0.14] };

/** list chunk origins that can contain surface */
export function chunkOrigins(world) {
  const C = MESH.chunk * MESH.voxel;
  const lo = world.bmin.map((v) => Math.floor((v - 3) / C)), hi = world.bmax.map((v) => Math.floor((v + 3) / C));
  const half = C * 0.866 + 1.5;          // half diagonal + noise/bound slack
  const out = [];
  for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
    const cx = (i + 0.5) * C, cy = (j + 0.5) * C, cz = (k + 0.5) * C;
    const s = world.sdStatic(cx, cy, cz);
    // s is a conservative-ish bound (blends/noise stretch it by < ~1.4x)
    if (Math.abs(s) > half * 1.4 + 2) continue;
    out.push([i * C, j * C, k * C]);
  }
  return out;
}

// ------------------------------------------------ render-only rock detail ----
function hashf(i, j, k, s) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177) ^ Math.imul(s, 1103515245);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h & 0xffff) / 0xffff;
}
/** angular facets: every Voronoi cell is a randomly tilted plane, 0..1 */
function facets(x, y, z, seed) {
  const bx = Math.floor(x - 0.5), by = Math.floor(y - 0.5), bz = Math.floor(z - 0.5);
  let best = 1e9, bi = 0, bj = 0, bk = 0, dx = 0, dy = 0, dz = 0;
  for (let k = bz; k < bz + 2; k++) for (let j = by; j < by + 2; j++) for (let i = bx; i < bx + 2; i++) {
    const ox = x - (i + 0.2 + 0.6 * hashf(i, j, k, seed)), oy = y - (j + 0.2 + 0.6 * hashf(i, j, k, seed + 1)), oz = z - (k + 0.2 + 0.6 * hashf(i, j, k, seed + 2));
    const d = ox * ox + oy * oy + oz * oz;
    if (d < best) { best = d; bi = i; bj = j; bk = k; dx = ox; dy = oy; dz = oz; }
  }
  const tx = hashf(bi, bj, bk, seed + 3) - 0.5, ty = hashf(bi, bj, bk, seed + 4) - 0.5, tz = hashf(bi, bj, bk, seed + 5) - 0.5;
  const v = hashf(bi, bj, bk, seed + 6) * 0.75 + (dx * tx + dy * ty + dz * tz) * 1.5 + 0.12;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
/** how far the visible rock is carved back at p (metres, never negative) */
export function rockDetail(x, y, z) {
  const t = y * 0.4 + vnoise(x * 0.06, y * 0.05, z * 0.06) * 1.6, f = t - Math.floor(t);
  const ledge = f < 0.78 ? f / 0.78 : (1 - f) / 0.22;                 // strata: slow undercut, sharp lip
  const where = 0.5 + 0.5 * vnoise(x * 0.045 + 9, y * 0.045, z * 0.045);
  return 0.38 * ledge * where + 0.5 * facets(x * 0.3, y * 0.38, z * 0.3, 11) * (0.45 + where * 0.55) + 0.2 * facets(x * 0.85, y * 0.95, z * 0.85, 53);
}

/** @param {{voxel?: number, detail?: boolean}} [opt] */
export function meshChunk(world, ox, oy, oz, opt = {}) {
  const v = opt.voxel || MESH.voxel, detail = !!opt.detail;
  const N = Math.round(MESH.chunk * MESH.voxel / v), S = N + 2;          // samples -1..N
  const val = new Float32Array(S * S * S);
  let neg = false, pos = false;
  const field = (i, j, k) => {
    const x = ox + (i - 1) * v, y = oy + (j - 1) * v, z = oz + (k - 1) * v;
    let d = world.sdStatic(x, y, z);
    if (detail && d > -1.3 && d < 1.3) {
      const sl = world._lastSolid >= 0 ? world.prims[world._lastSolid] : null;
      if (!(sl && sl.mat === "metal" && sl.sd(sl, x, y, z) < 2.2)) d -= rockDetail(x, y, z);
    }
    return d;
  };
  if (v < 1) {
    // narrow band: skip whole blocks that are far from any surface
    const B = 4, reach = B * v * 0.866 * 1.4 + 1.1;
    for (let k0 = 0; k0 < S; k0 += B) for (let j0 = 0; j0 < S; j0 += B) for (let i0 = 0; i0 < S; i0 += B) {
      const c = world.sdStatic(ox + (i0 + 0.5) * v, oy + (j0 + 0.5) * v, oz + (k0 + 0.5) * v);
      const far = Math.abs(c) > reach;
      if (far) { if (c < 0) neg = true; else pos = true; }
      for (let k = k0; k < Math.min(S, k0 + B); k++) for (let j = j0; j < Math.min(S, j0 + B); j++) for (let i = i0; i < Math.min(S, i0 + B); i++) {
        const d = far ? c : field(i, j, k);
        val[i + S * (j + S * k)] = d;
        if (d < 0) neg = true; else pos = true;
      }
    }
  } else for (let k = 0; k < S; k++) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const d = field(i, j, k);
    val[i + S * (j + S * k)] = d;
    if (d < 0) neg = true; else pos = true;
  }
  if (!neg || !pos) return null;

  const Cn = N + 1;                                          // cells -1..N-1
  const cellV = new Int32Array(Cn * Cn * Cn).fill(-1);
  const P = [], Nn = [], Col = [], Aux = [], Idx = [];
  let metal = false;
  const g = [0, 0, 0];
  const corner = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
  const edges = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  const cv = new Float32Array(8);
  const sample = (i, j, k) => val[(i + 1) + S * ((j + 1) + S * (k + 1))];

  for (let k = -1; k < N; k++) for (let j = -1; j < N; j++) for (let i = -1; i < N; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) {
      cv[c] = sample(i + corner[c][0], j + corner[c][1], k + corner[c][2]);
      if (cv[c] < 0) mask |= 1 << c;
    }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (const [a, b] of edges) {
      const va = cv[a], vb = cv[b];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      sx += corner[a][0] + (corner[b][0] - corner[a][0]) * t;
      sy += corner[a][1] + (corner[b][1] - corner[a][1]) * t;
      sz += corner[a][2] + (corner[b][2] - corner[a][2]) * t;
      cnt++;
    }
    const x = ox + (i + sx / cnt) * v, y = oy + (j + sy / cnt) * v, z = oz + (k + sz / cnt) * v;
    if (detail) {
      // gradient of the sampled (fractured) field inside this cell: free, and identical across chunk seams
      const fx = sx / cnt, fy = sy / cnt, fz = sz / cnt, L = (a, b, t) => a + (b - a) * t;
      g[0] = L(L(cv[1] - cv[0], cv[3] - cv[2], fy), L(cv[5] - cv[4], cv[7] - cv[6], fy), fz);
      g[1] = L(L(cv[2] - cv[0], cv[3] - cv[1], fx), L(cv[6] - cv[4], cv[7] - cv[5], fx), fz);
      g[2] = L(L(cv[4] - cv[0], cv[5] - cv[1], fx), L(cv[6] - cv[2], cv[7] - cv[3], fx), fy);
      const l = Math.hypot(g[0], g[1], g[2]) || 1; g[0] /= l; g[1] /= l; g[2] /= l;
    } else world.gradient(x, y, z, g, 0.25);
    const nx = -g[0], ny = -g[1], nz = -g[2];                // normal faces the water
    cellV[(i + 1) + Cn * ((j + 1) + Cn * (k + 1))] = P.length / 3;
    P.push(x, y, z); Nn.push(nx, ny, nz);
    if (shade(world, x, y, z, nx, ny, nz, Col, Aux)) metal = true;
  }

  const cell = (i, j, k) => cellV[(i + 1) + Cn * ((j + 1) + Cn * (k + 1))];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) Idx.push(a, c, b, a, d, c); else Idx.push(a, b, c, a, c, d);
  };
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const s0 = sample(i, j, k) < 0;
    // x edge: u=y, v=z
    if (s0 !== (sample(i + 1, j, k) < 0)) quad(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), s0);
    // y edge: u=z, v=x
    if (s0 !== (sample(i, j + 1, k) < 0)) quad(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1), s0);
    // z edge: u=x, v=y
    if (s0 !== (sample(i, j, k + 1) < 0)) quad(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), s0);
  }
  if (!Idx.length) return null;
  return {
    origin: [ox, oy, oz],
    positions: new Float32Array(P), normals: new Float32Array(Nn),
    colors: new Uint8Array(Col), aux: new Uint8Array(Aux), metal,     // aux = ao, glow, metal, growth
    indices: P.length / 3 > 65535 ? new Uint32Array(Idx) : new Uint16Array(Idx),
  };
}

const u8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

function shade(world, x, y, z, nx, ny, nz, Col, Aux) {
  // ambient occlusion straight from the distance field: 4 taps along the normal
  let occ = 0;
  for (const [d, w] of AO) occ += w * Math.min(1, Math.max(0, 1 - world.clearance(x + nx * d, y + ny * d, z + nz * d) / d));
  const ao = Math.max(0.08, 1 - occ);
  const { mat, palette } = world.materialAt(x, y, z);
  const isMetal = mat === "metal";
  const pal = isMetal ? METAL : (PALETTES[palette] || PALETTES.base);
  // strata bands + mottling (the shader adds everything finer)
  const band = 0.5 + 0.5 * Math.sin(y * 0.55 + vnoise(x * 0.05, y * 0.05, z * 0.05) * 4);
  const mott = 0.5 + 0.5 * vnoise(x * 0.35, y * 0.35, z * 0.35);
  const m = Math.min(1, Math.max(0, band * 0.6 + mott * 0.5 - 0.1));
  Col.push(u8(pal.a[0] + (pal.b[0] - pal.a[0]) * m), u8(pal.a[1] + (pal.b[1] - pal.a[1]) * m), u8(pal.a[2] + (pal.b[2] - pal.a[2]) * m));
  // where bioluminescent colonies / encrusting growth live (smooth masks)
  let glow = 0, growth = 0;
  if (!isMetal) {
    const t = Math.min(1, Math.max(0, (vnoise(x * 0.07 + 40, y * 0.07, z * 0.07) - 0.05) / 0.5));
    glow = pal.glow * t * t * (3 - 2 * t) * (0.6 + 0.4 * Math.max(0, 0.5 - ny)) * 2;
    growth = pal.glow * 2 * Math.max(0, 0.45 + 0.75 * vnoise(x * 0.09, y * 0.09 + 21, z * 0.09));
  }
  Aux.push(u8(ao), u8(glow), isMetal ? 255 : 0, u8(growth));
  return isMetal;
}
const AO = [[0.7, 0.24], [1.6, 0.26], [3.4, 0.26], [6.5, 0.2]];
