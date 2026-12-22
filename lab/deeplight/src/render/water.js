/* water.js — how light behaves under water, for EVERY material.
 *
 * three.js fog fades all colours equally and its lights ignore the medium.
 * Real water eats red first, then green, so near things look warm and distant
 * ones blue-green. Two small edits to three's shared shader chunks give every
 * built-in material that behaviour, on the way out from a lamp and on the way
 * back to the lens. Import this before any material is created. */

import * as THREE from "three";

const C = THREE.ShaderChunk;

C.fog_fragment = /* glsl */`
#ifdef USE_FOG
  vec3 waterT = exp(-fogDensity * vec3(1.55, 0.95, 0.85) * vFogDepth);
  gl_FragColor.rgb = gl_FragColor.rgb * waterT + fogColor * (1.0 - waterT);
#endif
`;

const absorb = "light.color *= exp(-vec3(0.03, 0.011, 0.009) * lightDistance);";
C.lights_pars_begin = C.lights_pars_begin
  .replace("light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );",
    (m) => m + "\n\t\t\t" + absorb)
  .replace("light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );",
    (m) => m + "\n\t\t" + absorb);

/** the feel of each stretch of the dive: water colour + clarity, ambient light,
 *  and one big "key" light falling from above ([x, z] is where it enters). */
export const MOODS = [
  { p: [0, 0, 0],        fog: 0x0b3344, d: 0.017, sky: 0x6fb6cc, gnd: 0x14222a, amb: 1.0,  key: { at: [0, 0, -5],        aim: [1, -20, -8],       c: 0xbfeaff, i: 420, a: 0.5 }, caustic: 0.9 },
  { p: [10, -6, -60],    fog: 0x082a36, d: 0.02,  sky: 0x4f93a6, gnd: 0x101c22, amb: 0.8 },
  { p: [33, -12, -118],  fog: 0x0d3a30, d: 0.018, sky: 0x74bd9a, gnd: 0x15281e, amb: 1.05, key: { at: [33, -12, -126],   aim: [30, -40, -118],    c: 0xc8ffd2, i: 520, a: 0.42 }, caustic: 0.7 },
  { p: [38, -18, -180],  fog: 0x09282c, d: 0.021, sky: 0x4f9486, gnd: 0x10201c, amb: 0.75 },
  { p: [28, -24, -215],  fog: 0x061c36, d: 0.016, sky: 0x3f6fae, gnd: 0x0c1426, amb: 0.75 },
  { p: [-25, -32, -265], fog: 0x07212f, d: 0.018, sky: 0x4a86a0, gnd: 0x0e1a22, amb: 0.8 },
  { p: [-80, -36, -326], fog: 0x073a42, d: 0.016, sky: 0x55b6bd, gnd: 0x0f2a2c, amb: 0.95 },
  { p: [-32, -41, -330], fog: 0x1c1108, d: 0.021, sky: 0xa06a40, gnd: 0x20120a, amb: 0.8 },
  { p: [-50, -46, -402], fog: 0x092634, d: 0.018, sky: 0x4a86a0, gnd: 0x0e1a22, amb: 0.8 },
  { p: [-50, -62, -468], fog: 0x12204a, d: 0.0115, sky: 0x6f86d8, gnd: 0x181838, amb: 1.0, key: { at: [-58, -62, -470],  aim: [-54, -90, -467],   c: 0xb9d4ff, i: 1100, a: 0.5 }, caustic: 0.35 },
  { p: [2, -60, -505],   fog: 0x1c1a4c, d: 0.017, sky: 0x7d78dc, gnd: 0x1a1638, amb: 0.95 },
  { p: [-112, -57, -530], fog: 0x0b1c24, d: 0.021, sky: 0x4d7684, gnd: 0x0e161a, amb: 0.75 },
  { p: [-140, -52, -662], fog: 0x1b0a0d, d: 0.0135, sky: 0xa85a50, gnd: 0x261010, amb: 0.95, key: { at: [-140, -52, -662], aim: [-140, -80, -664],  c: 0xff6a45, i: 420, a: 0.62 } },
  { p: [-140, -10, -664], fog: 0x0a3a4c, d: 0.016, sky: 0x66b9d0, gnd: 0x12262e, amb: 1.0, key: { at: [-140, 40, -664],  aim: [-140, -40, -664],  c: 0xd4f4ff, i: 850, a: 0.32 }, caustic: 0.6 },
  { p: [-140, 40, -664], fog: 0x125a6e, d: 0.013, sky: 0xaee6f2, gnd: 0x2a4a52, amb: 0.95, key: { at: [-140, 40, -664],   aim: [-140, -40, -664],  c: 0xd4f4ff, i: 480, a: 0.32 }, caustic: 1.3 },
].map((m) => ({ ...m, fogC: new THREE.Color(m.fog), skyC: new THREE.Color(m.sky), gndC: new THREE.Color(m.gnd) }));
