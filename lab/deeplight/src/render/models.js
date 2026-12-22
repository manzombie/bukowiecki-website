/* models.js — procedural models (no external assets). Shared geometries and
 * materials are created once and reused by every instance; static parts are
 * merged per material so a detailed model is still only a few draw calls. */

import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { SUB } from "../core/tuning.js";
import { rockDetail } from "../core/mesher.js";
import { detail } from "./surface.js";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (k) => ((Math.sin(k * 91.7 + 3.1) * 43758.5453) % 1 + 1) % 1;
export const shaderTime = { value: 0 };           // one clock for every animated material

const M = {};      // shared materials
const G = {};      // shared geometries
export function materials() {
  if (M.steel) return M;
  const std = (o) => new THREE.MeshStandardMaterial(o), glow = (c, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  M.steel = detail(std({ color: 0x9aa4aa, roughness: 0.38, metalness: 0.75 }), "metal", 0.9, { bump: 0.35, colour: 0.45 });
  M.dark = detail(std({ color: 0x23292d, roughness: 0.55, metalness: 0.35 }), "metal", 0.8, { bump: 0.4, colour: 0.4 });
  M.rubber = std({ color: 0x101315, roughness: 0.8, metalness: 0 });
  M.lamp = glow(0xfff1d6, 9);
  // threats: danger reads as hot red/amber
  M.mineShell = detail(std({ color: 0x6a5348, roughness: 0.7, metalness: 0.45 }), "metal", 0.42, { bump: 1.1, colour: 0.95 });
  M.mineCore = glow(0xff3a1a, 4);
  M.horn = std({ color: 0x7a2a18, roughness: 0.4, metalness: 0.2, emissive: 0xff2a08, emissiveIntensity: 0.5 });
  M.eye = glow(0xffb020, 5);
  M.gum = std({ color: 0x5a1712, roughness: 0.35, emissive: 0x2a0503 });
  M.tooth = std({ color: 0xe8dcc0, roughness: 0.3 });
  M.plate = detail(std({ color: 0x7a604c, roughness: 0.5, metalness: 0.1 }), "rock", 0.5, { bump: 1, colour: 0.8 });
  M.eel = eelSkin(std({ color: 0x57593c, roughness: 0.34, metalness: 0.05 }), 0x46ffd0, 0.8);
  M.warden = eelSkin(std({ color: 0x5e2c25, roughness: 0.38, metalness: 0.05 }), 0xff5a20, 1.6);
  M.eelFin = new THREE.MeshStandardMaterial({ color: 0x6d6a45, roughness: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0.82, emissive: 0x1c2a18 });
  M.wardenFin = new THREE.MeshStandardMaterial({ color: 0x8a3524, roughness: 0.5, side: THREE.DoubleSide, transparent: true, opacity: 0.85, emissive: 0x3a0c04 });
  // salvage reads as warm gold
  M.crate = detail(std({ color: 0x5f6d74, roughness: 0.55, metalness: 0.4 }), "metal", 0.55, { bump: 0.7, colour: 0.75 });
  M.band = glow(0xffb02e, 2.6);
  M.gold = std({ color: 0xe0a93c, roughness: 0.24, metalness: 0.95, emissive: 0x6a4208, emissiveIntensity: 0.55 });
  M.gem = std({ color: 0xffd27a, roughness: 0.08, metalness: 0.1, emissive: 0xffa21e, emissiveIntensity: 1.5, flatShading: true });
  M.repair = glow(0x4dffa0, 3);
  M.white = detail(std({ color: 0xcfd6d8, roughness: 0.45, metalness: 0.1 }), "metal", 0.8, { bump: 0.4, colour: 0.4 });
  M.recorder = detail(std({ color: 0xff6a12, roughness: 0.42, metalness: 0.1, emissive: 0xff4a00, emissiveIntensity: 0.35 }), "metal", 0.8, { bump: 0.4, colour: 0.35 });
  // navigation
  M.beacon = glow(0x3fe6ff, 5);
  M.buoy = glow(0xff3322, 5);
  M.bone = detail(std({ color: 0xc9bd9f, roughness: 0.75 }), "rock", 0.7, { bump: 0.7, colour: 0.55 });
  M.stone = detail(std({ color: 0x565b5f, roughness: 0.92 }), "rock", 0.33, { bump: 1.1, colour: 1 });
  M.boulder = detail(std({ color: 0x6d6c68, roughness: 0.92 }), "rock", 0.22, { bump: 1.2, colour: 1 });
  // sea life
  M.kelp = sway(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), 0.055, true);
  M.coral = sway(detail(std({ color: 0xffffff, vertexColors: true, roughness: 0.8 }), "rock", 1.4, { bump: 0.6, colour: 0.5 }), 0.004);
  M.lumen = sway(new THREE.MeshStandardMaterial({ color: 0x20343a, vertexColors: true, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 1 }), 0.012, false, true);
  M.crystal = crystalMat(std({ color: 0x8fc4ee, roughness: 0.12, metalness: 0.05, flatShading: true }));
  M.seal = sealMat(std({ color: 0x57202c, roughness: 0.36, side: THREE.DoubleSide }));
  return M;
}

// ------------------------------------------------------ animated materials ----
/** current-driven sway: vertices bend more the higher they sit above the root */
function sway(mat, amount, leaf = false, lum = false) {
  const prev = mat.onBeforeCompile, key0 = mat.customProgramCacheKey?.() || "";
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uT = shaderTime;
    sh.vertexShader = "uniform float uT;\n" + sh.vertexShader.replace("#include <project_vertex>", `
      #ifdef USE_INSTANCING
        { vec3 ip = instanceMatrix[3].xyz; float k = position.y*position.y*${amount.toFixed(4)};
          transformed.x += (sin(uT*0.9 + ip.x*0.35 + position.y*0.55)*0.8 + sin(uT*0.37 + ip.z*0.21))*k;
          transformed.z += (cos(uT*0.73 + ip.z*0.31 + position.y*0.48)*0.7 + 0.5*sin(uT*0.31 + ip.x*0.17))*k; }
      #endif
      #include <project_vertex>`);
    if (leaf) sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb*vec3(0.035,0.075,0.04);")
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directDiffuse += reflectedLight.directDiffuse*vec3(0.45,0.7,0.15)*0.45;");
    if (lum) sh.fragmentShader = "uniform float uT;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = vColor*vColor*0.42*(1.0 + 0.25*sin(uT*1.1 + vColor.r*20.0));").replace("#include <color_fragment>", "diffuseColor.rgb *= 0.6 + vColor;");
  };
  mat.customProgramCacheKey = () => `sway${amount}${leaf}${lum}` + (prev ? key0 : "");
  return mat;
}
function crystalMat(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vH; varying vec3 vIP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvH = position.y; vIP = instanceMatrix[3].xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vH; varying vec3 vIP;")
      .replace("#include <emissivemap_fragment>", `{ vec3 vd = normalize(vViewPosition); float f = 1.0 - abs(dot(normal, vd)); float hue = fract(sin(dot(floor(vIP*0.12), vec3(12.9,78.2,37.7)))*43758.5);
        vec3 a = mix(vec3(0.05,0.42,0.85), vec3(0.45,0.16,0.95), step(0.55, hue)); float core = exp(-vH*0.75); float st = 0.6 + 0.4*sin(vH*7.0 + dot(normal.xy, vec2(9.0, 7.0))); totalEmissiveRadiance += a*(0.03 + core*0.55*st + pow(f, 3.0)*0.55); diffuseColor.rgb *= mix(a*1.6, vec3(0.9), 0.35); }`);
  };
  mat.customProgramCacheKey = () => "crystal";
  return mat;
}
/** wet, mottled skin with a line of bioluminescent spots down each flank (uses uv) */
function eelSkin(mat, glowHex, k) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
  x.fillStyle = "#000"; x.fillRect(0, 0, 128, 128);
  for (let j = -1; j < 9; j++) for (let i = -1; i < 9; i++) { const g = x.createRadialGradient(i * 16 + (j & 1) * 8 + 8, j * 16 + 4, 1, i * 16 + (j & 1) * 8 + 8, j * 16 + 8, 11); g.addColorStop(0, "#fff"); g.addColorStop(1, "#000"); x.fillStyle = g; x.beginPath(); x.arc(i * 16 + (j & 1) * 8 + 8, j * 16 + 8, 10, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 16); t.anisotropy = 4;
  mat.bumpMap = t; mat.bumpScale = 1.6;
  const col = { value: new THREE.Color(glowHex).multiplyScalar(k) };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = shaderTime; sh.uniforms.uSpot = col;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vB;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvB = uv;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vB; uniform float uT; uniform vec3 uSpot;
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); vec4 h = fract(sin(vec4(dot(i,vec2(127.1,311.7)), dot(i+vec2(1,0),vec2(127.1,311.7)), dot(i+vec2(0,1),vec2(127.1,311.7)), dot(i+1.0,vec2(127.1,311.7))))*43758.5); return mix(mix(h.x,h.y,f.x), mix(h.z,h.w,f.x), f.y); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        { float up = cos(vB.x*6.2832)*0.5 + 0.5; vec2 q = vec2(abs(vB.x-0.5)*9.0, vB.y*26.0); float m = n2(q)*0.6 + n2(q*2.7)*0.4;
          diffuseColor.rgb *= mix(vec3(1.55,1.45,1.2), vec3(0.55), smoothstep(0.15, 0.7, up)); diffuseColor.rgb *= 0.55 + smoothstep(0.38, 0.62, m)*0.95; }`)
      .replace("#include <emissivemap_fragment>", `{ float s = abs(abs(vB.x - 0.5) - 0.235); float cell = vB.y*22.0; float d = length(vec2(s*26.0, (fract(cell)-0.5)*1.5)); float run = 0.35 + 0.65*pow(0.5 + 0.5*sin(uT*3.0 - vB.y*16.0), 3.0);
          totalEmissiveRadiance += uSpot*(exp(-d*d*26.0)*3.0 + exp(-d*d*3.0)*0.10)*run; }`);
  };
  mat.customProgramCacheKey = () => "eelskin";
  return mat;
}
/** living membrane: glowing vein network that throbs outward from the centre */
function sealMat(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = shaderTime;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vOp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvOp = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vOp; uniform float uT;
      vec2 h22(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)), dot(p,vec2(269.5,183.3))))*43758.5); }
      float vein(vec2 p){ vec2 b = floor(p), f = fract(p); float a = 9.0, c = 9.0; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g = vec2(i,j); float d = length(g + h22(b+g) - f); if (d<a){ c=a; a=d; } else if (d<c) c=d; } return 1.0 - smoothstep(0.0, 0.11, c-a); }`)
      .replace("#include <emissivemap_fragment>", `{ vec2 p = vOp.xy; p += sin(p.yx*0.9)*0.35; float v = vein(p*0.42)*0.9 + vein(p*1.1+4.0)*0.35; float pulse = 0.35 + 0.65*pow(0.5+0.5*sin(uT*2.2 - length(vOp.xy)*0.75), 2.0);
          diffuseColor.rgb *= 0.7 + 0.5*vein(p*0.42); totalEmissiveRadiance += vec3(1.0,0.16,0.07)*v*pulse*1.7 + vec3(0.10,0.012,0.016); }`);
  };
  mat.customProgramCacheKey = () => "sealskin";
  return mat;
}
/** translucent jelly body: rim-lit, veined, pulsing; vertex-animated bell */
const JELLY_FS = /* glsl */`varying vec3 vN, vW; varying vec2 vU; uniform vec3 uC; uniform float uK, uT, uPh, uTent; uniform float fogDensity;
  void main(){ vec3 vd = normalize(cameraPosition - vW); float f = 1.0 - abs(dot(normalize(vN), vd)); float a;
    if (uTent > 0.5) { float e = abs(vU.x*2.0 - 1.0); a = (1.0 - e*e)*(1.0 - vU.y)*0.5*(0.6 + 0.4*sin(vU.y*24.0 - uT*4.0 + uPh)); }
    else { float ribs = pow(abs(sin(vU.x*50.2655)), 14.0); a = pow(f, 1.7)*0.95 + 0.07 + ribs*0.22*(1.0 - vU.y*0.6) + smoothstep(0.90, 1.0, vU.y)*0.7 + exp(-vU.y*vU.y*16.0)*0.55; }
    float d = distance(cameraPosition, vW); gl_FragColor = vec4(uC*a*uK*exp(-fogDensity*vec3(1.6,1.0,0.85)*d), 1.0); }`;
const JELLY_VS = /* glsl */`varying vec3 vN, vW; varying vec2 vU; uniform float uT, uPh, uTent, uBeat;
  void main(){ vec3 p = position; vU = uv; float b = sin(uT*uBeat + uPh);
    if (uTent > 0.5) { float k = uv.y; float a = position.y*0.0 + uPh; p.x += sin(uT*uBeat*0.8 - k*5.0 + position.x*3.0 + a)*0.35*k; p.z += cos(uT*uBeat*0.7 - k*4.3 + position.z*3.0 + a)*0.35*k; p.xz *= 1.0 + b*0.10*(1.0 - k); }
    else { float k = uv.y; p.xz *= 1.0 + b*0.16*k*k; p.y += b*0.10 - b*0.22*k*k; p.y += sin(uv.x*50.2655)*0.05*smoothstep(0.75, 1.0, k); }
    vec4 w = modelMatrix*vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`;
export const waterDensity = { value: 0.02 };
function jellyMat(color, tent, beat) {
  return new THREE.ShaderMaterial({ vertexShader: JELLY_VS, fragmentShader: JELLY_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: 1.6 }, uT: shaderTime, uPh: { value: 0 }, uTent: { value: tent ? 1 : 0 }, uBeat: { value: beat }, fogDensity: waterDensity } });
}
function jellyGeos() {
  if (G.bell) return;
  const pts = []; for (let i = 0; i <= 22; i++) { const t = i / 22, a = t * 1.75; pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(a) * 1.25 * (1 - 0.12 * t * t)), Math.cos(a) * 0.95)); }
  G.bell = new THREE.LatheGeometry(pts, 40);
  const list = [];
  for (let k = 0; k < 11; k++) {
    const len = 2.2 + rnd(k) * 2.6, w = k % 3 ? 0.07 : 0.2, p = new THREE.PlaneGeometry(w, len, 1, 14), a = k / 11 * 6.283, r = k % 3 ? 0.95 : 0.35;
    const uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    p.translate(0, -len / 2 - 0.05, 0); p.rotateY(a * 2.3); p.translate(Math.cos(a) * r, 0, Math.sin(a) * r); list.push(p);
  }
  G.tent = mergeGeometries(list);
}
export function makeJelly(color, k = 1.2, beat = 1.6, phase = 0) {
  jellyGeos();
  const g = new THREE.Group(), b = new THREE.Mesh(G.bell, jellyMat(color, false, beat)), t = new THREE.Mesh(G.tent, jellyMat(color, true, beat));
  for (const m of [b, t]) { m.material.uniforms.uPh.value = phase; m.material.uniforms.uK.value = k; m.frustumCulled = true; g.add(m); }
  g.userData = { mats: [b.material, t.material] };
  return g;
}

// --------------------------------------------------------------- helpers ----
function bare(g) { const o = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(o.attributes)) if (k !== "position" && k !== "normal" && k !== "color") o.deleteAttribute(k); return o; }
function smooth(g) { g.deleteAttribute("normal"); g.deleteAttribute("uv"); const m = mergeVertices(g, 1e-3); m.computeVertexNormals(); return m; }
function merge(list) { return mergeGeometries(list.map(bare)); }
function paint(g, fn) { const p = g.attributes.position, c = new Float32Array(p.count * 3), q = new THREE.Color(); for (let i = 0; i < p.count; i++) { fn(q, p.getX(i), p.getY(i), p.getZ(i)); c.set([q.r, q.g, q.b], i * 3); } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g; }
/** collapse a group of static meshes into one mesh per material */
function bakeGroup(src, keep = []) {
  src.updateMatrixWorld(true);
  const by = new Map(), out = new THREE.Group();
  src.traverse((o) => { if (!o.isMesh || keep.includes(o)) return; const g = o.material.map ? (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()) : bare(o.geometry); g.applyMatrix4(o.matrixWorld); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g); });
  for (const [m, l] of by) { const mesh = new THREE.Mesh(l.length > 1 ? mergeGeometries(l) : l[0], m); mesh.castShadow = true; out.add(mesh); }
  return out;
}
const mesh = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const tube = (pts, r, seg = 24, side = 7, taper = 0) => { const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, seg, r, side); if (taper) { const p = g.attributes.position, n = side + 1; for (let i = 0; i <= seg; i++) { const q = c.getPointAt(i / seg), k = 1 - taper * (i / seg); for (let j = 0; j < n; j++) { const a = i * n + j; p.setXYZ(a, q.x + (p.getX(a) - q.x) * k, q.y + (p.getY(a) - q.y) * k, q.z + (p.getZ(a) - q.z) * k); } } g.computeVertexNormals(); } return g; };

// ------------------------------------------------------------- submarine ----
/** hull livery: colour, bump and roughness painted together so wear lines up */
function livery() {
  const W = 2048, H = 1024, cv = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c.getContext("2d"); };
  const c = cv(), b = cv(), r = cv(); let s = 5; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  c.fillStyle = "#e79a14"; c.fillRect(0, 0, W, H); b.fillStyle = "#808080"; b.fillRect(0, 0, W, H); r.fillStyle = "#5a5a5a"; r.fillRect(0, 0, W, H);
  // u: 0 top, .25 starboard, .5 keel, .75 port.  canvas y: 0 nose, H tail
  c.fillStyle = "#2a3136"; c.fillRect(W * 0.345, 0, W * 0.31, H);                         // dark belly
  c.fillStyle = "#e9ecea"; for (const u of [0.325, 0.655]) c.fillRect(W * u, 0, W * 0.02, H);  // white pinstripe
  c.fillStyle = "#2a3136"; c.fillRect(0, 0, W, H * 0.13); c.fillRect(0, H * 0.86, W, H * 0.14);
  // hazard ring near the tail
  c.save(); c.beginPath(); c.rect(0, H * 0.805, W, H * 0.055); c.clip(); c.fillStyle = "#f3b21c"; c.fillRect(0, H * 0.8, W, 70); c.fillStyle = "#15181a"; for (let x = -80; x < W + 80; x += 64) { c.beginPath(); c.moveTo(x, H * 0.86); c.lineTo(x + 32, H * 0.86); c.lineTo(x + 78, H * 0.805); c.lineTo(x + 46, H * 0.805); c.fill(); } c.restore();
  // markings
  const text = (u, v, t, px, col, dir) => { for (const x of [c]) { x.save(); x.translate(W * u, H * (1 - v)); x.rotate(dir * Math.PI / 2); x.scale(0.62, 1); x.fillStyle = col; x.font = `800 ${px}px "Arial Narrow", Arial, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(t, 0, 0); x.restore(); } };
  text(0.235, 0.52, "DEEPLIGHT", 128, "#15191c", -1); text(0.765, 0.52, "DEEPLIGHT", 128, "#15191c", 1);
  text(0.3, 0.53, "RESEARCH · RS-02", 40, "#15191c", -1); text(0.7, 0.53, "RESEARCH · RS-02", 40, "#15191c", 1);
  text(0.12, 0.27, "02", 170, "#f4f2ea", -1); text(0.88, 0.27, "02", 170, "#f4f2ea", 1);
  // panel seams + rivets
  const seam = (x0, y0, x1, y1) => { for (const [x, w, col] of [[b, 5, "#202020"], [c, 2.5, "rgba(20,14,4,.75)"]]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); }
    const n = Math.hypot(x1 - x0, y1 - y0) / 26, dx = y1 === y0 ? 0 : 11, dy = y1 === y0 ? 11 : 0; for (let i = 0; i < n; i++) { const X = x0 + (x1 - x0) * i / n + dx, Y = y0 + (y1 - y0) * i / n + dy; b.fillStyle = "#e8e8e8"; b.beginPath(); b.ellipse(X, Y, 4.6, 2.8, 0, 0, 7); b.fill(); c.fillStyle = "rgba(0,0,0,.28)"; c.beginPath(); c.ellipse(X, Y + 1, 5, 3, 0, 0, 7); c.fill(); } };
  for (const v of [0.13, 0.3, 0.47, 0.64, 0.8]) seam(0, H * v, W, H * v);
  for (let k = 0; k < 5; k++) for (let i = 0; i < 8; i++) seam(W * ((i + (k & 1) * 0.5) / 8), H * [0, 0.13, 0.3, 0.47, 0.64][k], W * ((i + (k & 1) * 0.5) / 8), H * [0.13, 0.3, 0.47, 0.64, 0.8][k]);
  for (const [u, v, w, h] of [[0.04, 0.35, 130, 80], [0.96, 0.52, 130, 80], [0.2, 0.7, 110, 60], [0.8, 0.7, 110, 60]]) { const X = W * u - w / 2, Y = H * v; b.strokeStyle = "#181818"; b.lineWidth = 5; b.strokeRect(X, Y, w, h); c.strokeStyle = "rgba(20,14,4,.7)"; c.lineWidth = 3; c.strokeRect(X, Y, w, h); }
  // wear: chips, scratches, streaks, salt
  for (let i = 0; i < 520; i++) { const x = R() * W, y = R() * H, a = 2 + R() * 9; c.fillStyle = R() < 0.6 ? "rgba(74,52,30,.55)" : "rgba(150,158,160,.6)"; c.beginPath(); c.ellipse(x, y, a, a * 0.5 * (0.4 + R()), R() * 3, 0, 7); c.fill(); r.fillStyle = "rgba(170,170,170,.8)"; r.beginPath(); r.ellipse(x, y, a * 1.4, a, 0, 0, 7); r.fill(); }
  for (let i = 0; i < 160; i++) { const x = R() * W, y = R() * H, l = 20 + R() * 120, an = (R() - 0.5) * 0.7 + 1.57; for (const [q, col] of [[c, "rgba(225,215,190,.28)"], [r, "rgba(200,200,200,.5)"]]) { q.strokeStyle = col; q.lineWidth = 1 + R(); q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); q.stroke(); } }
  for (let i = 0; i < 90; i++) { const x = R() * W, y = H * [0.13, 0.3, 0.47, 0.64][i & 3], l = 40 + R() * 90, g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, "rgba(40,24,8,.42)"); g.addColorStop(1, "rgba(40,24,8,0)"); c.fillStyle = g; c.fillRect(x, y, 4 + R() * 14, l); }
  for (let i = 0; i < 260; i++) { const x = R() * W, y = R() * H, a = 40 + R() * 150, g = r.createRadialGradient(x, y, 0, x, y, a); g.addColorStop(0, `rgba(${R() < 0.5 ? "170,170,170" : "40,40,40"},.22)`); g.addColorStop(1, "rgba(90,90,90,0)"); r.fillStyle = g; r.fillRect(x - a, y - a, a * 2, a * 2); }
  const T = (x, srgb) => { const t = new THREE.CanvasTexture(x.canvas); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: T(c, true), bump: T(b), rough: T(r) };
}

/** Submarine. Local -Z is the nose; dimensions match the collider capsule. */
export function makeSub() {
  materials();
  const L = SUB.halfLen + SUB.radius, R = SUB.radius, src = new THREE.Group();
  const tex = livery();
  const paintM = new THREE.MeshPhysicalMaterial({ map: tex.map, bumpMap: tex.bump, bumpScale: 2.2, roughnessMap: tex.rough, roughness: 1.0, metalness: 0.12, clearcoat: 0.55, clearcoatRoughness: 0.3, envMapIntensity: 1.5 });
  const yellow = detail(new THREE.MeshStandardMaterial({ color: 0xe79a14, roughness: 0.42, metalness: 0.15, envMapIntensity: 1.3 }), "metal", 0.7, { bump: 0.35, colour: 0.3 });
  const steel = M.steel.clone(), dark = M.dark.clone(), rubber = M.rubber.clone();
  for (const [a, b] of [[steel, M.steel], [dark, M.dark]]) { a.onBeforeCompile = b.onBeforeCompile; a.customProgramCacheKey = b.customProgramCacheKey; }
  const lamp = M.lamp.clone(), red = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.5, 0.3) }), green = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 5, 1.2) });
  const ring = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.10, 0.62, 0.85) }), screen = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.9, 2.2) }), cabin = new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.7, emissive: 0xff9a40, emissiveIntensity: 0.10 }), suit = new THREE.MeshStandardMaterial({ color: 0xc8501c, roughness: 0.7, emissive: 0xc8501c, emissiveIntensity: 0.18 });
  const add = (...a) => { const m = mesh(...a); src.add(m); return m; };
  // pressure hull: tail cone -> parallel body -> collar for the acrylic nose
  const prof = [], n = 48, noseT = 0.855;
  for (let i = 0; i <= n; i++) { const t = i / n * noseT; let r = R; if (t < 0.34) { const k = t / 0.34; r = R * (0.30 + 0.70 * Math.sin(k * Math.PI / 2) ** 0.9); } else if (t > 0.74) { const k = (t - 0.74) / (noseT - 0.74); r = R * (1 - 0.13 * k * k); } prof.push(new THREE.Vector2(r, (t - 0.5) * 2 * L)); }
  const hull = new THREE.LatheGeometry(prof, 64); const huv = hull.attributes.uv; for (let i = 0; i < huv.count; i++) huv.setY(i, huv.getY(i) * noseT); hull.rotateX(-Math.PI / 2);
  add(hull, paintM);
  const nz = -(noseT - 0.5) * 2 * L;
  add(new THREE.TorusGeometry(R * 0.89, 0.09, 12, 56), steel, 0, 0, nz); add(new THREE.TorusGeometry(R * 1.0, 0.045, 8, 56), dark, 0, 0, nz + 0.4); add(new THREE.TorusGeometry(R * 1.0, 0.045, 8, 56), dark, 0, 0, 1.0);
  for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; add(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 6), steel, Math.cos(a) * R * 0.98, Math.sin(a) * R * 0.98, nz + 0.05, Math.PI / 2); }
  // cabin seen through the nose
  add(new THREE.CircleGeometry(R * 0.86, 32), cabin, 0, 0, nz + 0.25, 0, Math.PI);
  add(new RoundedBoxGeometry(1.1, 0.3, 0.4, 2, 0.06), cabin, 0, -0.42, nz - 0.28, 0.4);
  for (const x of [-0.32, 0, 0.32]) add(new THREE.PlaneGeometry(0.26, 0.17), screen, x, -0.24, nz - 0.32, -0.9, 0, 0);
  for (const x of [-0.28, 0.28]) { add(new THREE.CapsuleGeometry(0.17, 0.28, 4, 10), suit, x, -0.1, nz + 0.05); add(new THREE.SphereGeometry(0.15, 16, 12), M.white, x, 0.28, nz + 0.02); }
  // lamp array under the brow + roof light bar
  for (const sx of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.27, 0.21, 0.42, 24), dark, sx * R * 0.86, -R * 0.42, nz + 0.12, Math.PI / 2); add(new THREE.TorusGeometry(0.26, 0.035, 8, 24), steel, sx * R * 0.86, -R * 0.42, nz - 0.1);
    add(new THREE.CircleGeometry(0.235, 24), lamp, sx * R * 0.86, -R * 0.42, nz - 0.1, 0, Math.PI);
  }
  add(new RoundedBoxGeometry(1.5, 0.2, 0.22, 2, 0.05), dark, 0, R + 0.36, -1.05); for (const x of [-0.56, -0.19, 0.19, 0.56]) add(new THREE.CircleGeometry(0.075, 16), lamp, x, R + 0.36, -1.165, 0, Math.PI);
  // sail: hatch tower, rails, mast, tether hook
  const sail = new THREE.CylinderGeometry(0.5, 0.62, 0.5, 40); sail.scale(1, 1, 1.5); add(sail, yellow, 0, R + 0.13, -0.15); const cap = new THREE.CylinderGeometry(0.44, 0.5, 0.1, 40); cap.scale(1, 1, 1.45); add(cap, dark, 0, R + 0.42, -0.15);
  add(new THREE.TorusGeometry(0.2, 0.03, 8, 24), steel, 0, R + 0.53, -0.1, Math.PI / 2); for (let k = 0; k < 3; k++) add(new THREE.CylinderGeometry(0.018, 0.018, 0.4, 6), steel, 0, R + 0.53, -0.1, Math.PI / 2, 0, k * 1.047);
  for (const sx of [-1, 1]) add(tube([V(sx * 0.5, R * 0.86, -1.0), V(sx * 0.62, R + 0.2, -0.8), V(sx * 0.66, R + 0.24, 0.3), V(sx * 0.62, R + 0.2, 1.1), V(sx * 0.5, R * 0.8, 1.3)], 0.035, 30, 8), steel);
  add(new THREE.CylinderGeometry(0.02, 0.03, 0.95, 8), steel, 0.2, R + 0.85, 0.35); add(new THREE.SphereGeometry(0.055, 12, 8), red, 0.2, R + 1.34, 0.35); add(new THREE.CylinderGeometry(0.012, 0.02, 0.7, 6), steel, -0.2, R + 0.75, 0.4, -0.25);
  // ballast tanks on struts, skids below
  for (const sx of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.3, 2.5, 8, 24), yellow, sx * (R * 0.86), -R * 0.72, 0.1, Math.PI / 2);
    for (const z of [-0.85, 0.1, 1.05]) add(new THREE.TorusGeometry(0.305, 0.035, 8, 28), dark, sx * (R * 0.86), -R * 0.72, z);
    add(tube([V(sx * 0.75, -R - 0.22, -1.9), V(sx * 0.75, -R - 0.36, -1.5), V(sx * 0.75, -R - 0.36, 1.5), V(sx * 0.75, -R - 0.22, 1.9)], 0.055, 30, 8), steel); for (const z of [-1.1, 1.1]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 8), steel, sx * 0.72, -R - 0.1, z);
    // vectoring thruster pods
    add(new THREE.CylinderGeometry(0.07, 0.09, 0.42, 10), dark, sx * (R + 0.12), 0.12, 0.95, 0, 0, Math.PI / 2); add(new THREE.CapsuleGeometry(0.13, 0.55, 6, 16), dark, sx * (R + 0.4), 0.12, 0.95, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.31, 0.34, 0.42, 32, 1, true), dark, sx * (R + 0.4), 0.12, 1.15, Math.PI / 2); add(new THREE.TorusGeometry(0.325, 0.03, 8, 32), yellow, sx * (R + 0.4), 0.12, 0.94); add(new THREE.TorusGeometry(0.30, 0.014, 6, 32), ring, sx * (R + 0.4), 0.12, 1.36);
    for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(0.55, 0.07, 0.02), steel, sx * (R + 0.4), 0.12, 1.2, 0, 0.35, k * 1.047);
    add(new THREE.SphereGeometry(0.055, 12, 8), sx < 0 ? red : green, sx * (R + 0.08), 0.42, -0.6);
    add(tube([V(sx * 0.95, 0.8, -1.6), V(sx * 1.12, 0.62, -0.6), V(sx * 1.13, 0.6, 0.5), V(sx * 0.9, 0.62, 1.5)], 0.03, 24, 6), rubber);
  }
  // tail: swept fins, duct, stators
  const fs = new THREE.Shape(); fs.moveTo(0.28, -0.75); fs.lineTo(1.12, 0.28); fs.quadraticCurveTo(1.2, 0.42, 1.18, 0.62); fs.lineTo(0.3, 0.62); fs.closePath();
  const fin = new THREE.ExtrudeGeometry(fs, { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }); fin.translate(0, 0, -0.035); fin.rotateX(Math.PI / 2);
  for (let k = 0; k < 4; k++) { const f = add(fin, k % 2 ? yellow : yellow, 0, 0, L * 0.72); f.rotation.z = k * Math.PI / 2 + Math.PI / 4; const tip = add(new RoundedBoxGeometry(0.05, 0.16, 1.0, 2, 0.02), dark, 0, 0, 0); tip.position.set(Math.cos(k * Math.PI / 2 + Math.PI / 4) * 1.17, Math.sin(k * Math.PI / 2 + Math.PI / 4) * 1.17, L * 0.72 + 0.42); tip.rotation.z = k * Math.PI / 2 + Math.PI / 4; }
  const duct = new THREE.LatheGeometry([[0.66, -0.3], [0.74, -0.3], [0.79, -0.1], [0.74, 0.3], [0.7, 0.33], [0.66, 0.3], [0.63, 0], [0.66, -0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 56); duct.rotateX(Math.PI / 2);
  add(duct, dark, 0, 0, L * 0.97); add(new THREE.TorusGeometry(0.695, 0.016, 8, 64), ring, 0, 0, L * 0.97 + 0.325); add(new THREE.TorusGeometry(0.775, 0.02, 8, 56), yellow, 0, 0, L * 0.97 - 0.1);
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + 0.26, st = add(new RoundedBoxGeometry(0.52, 0.03, 0.2, 1, 0.01), steel, Math.cos(a) * 0.42, Math.sin(a) * 0.42, L * 0.97 - 0.2); st.rotation.z = a; }
  add(new THREE.CylinderGeometry(0.17, 0.34, 0.5, 32), dark, 0, 0, L * 0.92 - 0.1, Math.PI / 2);
  const g = bakeGroup(src);
  // propeller (spins): five twisted blades and a spinner
  const pg = new THREE.Group(), blade = new THREE.PlaneGeometry(0.24, 0.46, 4, 8), bp = blade.attributes.position;
  for (let i = 0; i < bp.count; i++) { const y = bp.getY(i) + 0.23, k = y / 0.46, x = bp.getX(i) * (0.6 + Math.sin(k * 2.6) * 0.75), tw = 1.0 - k * 0.55; bp.setXYZ(i, x * Math.cos(tw) + k * k * 0.08, y + 0.14, x * Math.sin(tw)); } blade.computeVertexNormals();
  const bronze = new THREE.MeshStandardMaterial({ color: 0xc98a3a, roughness: 0.28, metalness: 0.95, side: THREE.DoubleSide, envMapIntensity: 1.8 });
  for (let k = 0; k < 5; k++) pg.add(mesh(blade, bronze, 0, 0, 0, 0, 0, k * 1.2566)); const spin = new THREE.ConeGeometry(0.165, 0.34, 24); spin.rotateX(Math.PI / 2); pg.add(mesh(spin, steel, 0, 0, 0.12));
  const prop = bakeGroup(pg); prop.position.z = L * 0.97 + 0.06; g.add(prop); g.userData.prop = prop;
  // acrylic nose dome, drawn last
  const dome = new THREE.SphereGeometry(R * 0.87, 48, 28, 0, Math.PI * 2, 0, Math.PI * 0.5); dome.rotateX(-Math.PI / 2); dome.scale(1, 1, 0.92);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fd8e8, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2, envMapIntensity: 3, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false });
  const d = mesh(dome, glass, 0, 0, nz); d.renderOrder = 3; g.add(d);
  g.rotation.order = "YXZ";
  const set = new Set(); g.traverse((o) => { if (o.material) { set.add(o.material); o.castShadow = false; } });
  g.userData.mats = [...set];
  return g;
}

// --------------------------------------------------------------- threats ----
export function makeMine() {
  materials();
  if (!G.mine) {
    const s = new THREE.Group();
    s.add(mesh(new THREE.SphereGeometry(1.2, 48, 32), M.mineShell));
    for (const [r, y] of [[1.215, 0.16], [1.215, -0.16]]) s.add(mesh(new THREE.TorusGeometry(r, 0.055, 8, 56), M.steel, 0, y, 0, Math.PI / 2));
    for (let k = 0; k < 20; k++) for (const y of [0.3, -0.3]) { const a = k / 20 * 6.283; s.add(mesh(new THREE.SphereGeometry(0.045, 8, 6), M.steel, Math.cos(a) * 1.18, y, Math.sin(a) * 1.18)); }
    const dirs = [V(0, 1, 0)]; for (let k = 0; k < 6; k++) dirs.push(V(Math.cos(k * 1.047), 0.72, Math.sin(k * 1.047)).normalize()); for (let k = 0; k < 6; k++) dirs.push(V(Math.cos(k * 1.047 + 0.52), -0.72, Math.sin(k * 1.047 + 0.52)).normalize());
    for (const d of dirs) { const h = new THREE.Group(); h.add(mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.16, 16), M.steel, 0, 1.2, 0), mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.42, 14), M.dark, 0, 1.45, 0), mesh(new THREE.CapsuleGeometry(0.105, 0.16, 6, 14), M.horn, 0, 1.72, 0)); h.quaternion.setFromUnitVectors(V(0, 1, 0), d); s.add(h); }
    for (let k = 0; k < 20; k++) { const l = mesh(new THREE.TorusGeometry(0.12, 0.034, 6, 12), M.dark, 0, -1.45 - k * 0.27, 0, 0, k % 2 ? Math.PI / 2 : 0); l.scale.y = 1.5; s.add(l); }
    s.add(mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 16), M.steel, 0, -1.3, 0));
    G.mine = bakeGroup(s); G.mineCore = new THREE.CylinderGeometry(1.205, 1.205, 0.2, 56, 1, true);
  }
  const g = G.mine.clone();
  const core = new THREE.Mesh(G.mineCore, M.mineCore.clone()); g.add(core);
  g.userData = { core };
  return g;
}

/** eel: sculpted head + one continuous body skinned along the simulated spine */
export function makeEel(big = false) {
  materials();
  const g = new THREE.Group(), s = big ? 2.4 : 1.35, skin = big ? M.warden : M.eel, head = new THREE.Group(), src = new THREE.Group();
  const sculpt = (geo, f) => { const p = geo.attributes.position, v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); } geo.computeVertexNormals(); return geo; };
  const skullG = sculpt(new THREE.SphereGeometry(1, 40, 28), (v) => { const f = Math.max(0, -v.z); v.x *= 0.78 * (1 - f * 0.36); v.y = v.y > 0 ? v.y * (0.78 - f * 0.26) + Math.exp(-((v.z + 0.45) ** 2) * 14) * 0.10 * (1 - v.x * v.x) : v.y * (0.62 - f * 0.5); v.z *= 1.45; });
  const jawG = sculpt(new THREE.SphereGeometry(1, 32, 20), (v) => { const f = Math.max(0, -v.z); v.x *= 0.68 * (1 - f * 0.34); v.y = v.y > 0 ? v.y * 0.05 : v.y * (0.38 - f * 0.14); v.z = v.z * 1.32; });
  for (const q of [skullG, jawG]) q.scale(s, s, s);
  // sphere uv.x runs around the vertical axis; remap so the skin shader's "up" matches the body
  for (const q of [skullG, jawG]) { const p = q.attributes.position, uv = q.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, Math.atan2(p.getX(i), p.getY(i)) / 6.2832 + (p.getX(i) < 0 ? 1 : 0), 0.02 + (p.getZ(i) / s) * 0.02); }
  const skull = new THREE.Mesh(skullG, skin); skull.castShadow = true; head.add(skull);
  const jaw = new THREE.Group(); jaw.position.set(0, -s * 0.16, s * 0.35); const jm = new THREE.Mesh(jawG, skin); jm.position.z = -s * 0.42; jaw.add(jm);
  const teeth = [], fang = (x, y, z, h, up) => { const t = new THREE.ConeGeometry(s * 0.035, h, 7); t.translate(0, h / 2, 0); if (!up) t.rotateX(Math.PI); t.rotateX(up ? -0.25 : 0.25); t.translate(x, y, z); return t; };
  const up = [], lo = [];
  for (let k = -7; k <= 7; k++) { const a = k / 7, x = Math.sin(a * 1.45) * s * 0.44, z = -s * (0.35 + Math.cos(a * 1.45) * 0.98), h = s * (0.16 + 0.17 * rnd(k + 20) + (Math.abs(k) === 2 ? 0.12 : 0)); up.push(fang(x, -s * 0.03, z, h, false)); lo.push(fang(x * 0.92, 0, z - s * 0.28 + s * 0.12, h * 0.85, true)); }
  head.add(new THREE.Mesh(merge(up), M.tooth)); jaw.add(new THREE.Mesh(merge(lo), M.tooth));
  const gum = new THREE.SphereGeometry(s * 0.6, 24, 12); gum.scale(0.86, 0.14, 1.65); const gm = new THREE.Mesh(gum, M.gum); gm.position.set(0, -s * 0.06, -s * 0.35); head.add(gm);
  head.add(jaw);
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(s * 0.115, 18, 14), M.eye.clone()); e.position.set(sx * s * 0.5, s * 0.36, -s * 0.72); head.add(e); eyes.push(e);
    const lid = new THREE.TorusGeometry(s * 0.13, s * 0.045, 8, 20); const lm = mesh(lid, big ? M.plate : M.dark, sx * s * 0.515, s * 0.36, -s * 0.72, 0, sx * 1.15, 0); src.add(lm);
    const pup = mesh(new THREE.SphereGeometry(s * 0.05, 10, 8), M.rubber, sx * s * 0.6, s * 0.37, -s * 0.77); pup.scale.set(0.5, 1.8, 0.7); src.add(pup);
    src.add(mesh(tube([V(sx * s * 0.2, s * 0.2, -s * 1.35), V(sx * s * 0.24, s * 0.34, -s * 1.48), V(sx * s * 0.3, s * 0.4, -s * 1.6)], s * 0.028, 8, 6, 0.4), M.gum));
    if (big) for (let k = 0; k < 4; k++) { const h = mesh(tube([V(0, 0, 0), V(sx * s * 0.12, s * 0.35, s * 0.22), V(sx * s * 0.2, s * (0.55 + k * 0.08), s * 0.7)], s * 0.12, 12, 8, 0.92), M.plate, sx * s * (0.18 + k * 0.13), s * (0.62 - k * 0.12), s * (0.05 + k * 0.2)); src.add(h); }
  }
  if (big) { src.add(mesh(tube([V(0, s * 0.6, -s * 0.3), V(0, s * 1.35, -s * 0.8), V(0, s * 1.3, -s * 1.7), V(0, s * 0.95, -s * 2.05)], s * 0.035, 20, 6, 0.5), M.plate)); const lure = new THREE.Mesh(new THREE.SphereGeometry(s * 0.13, 16, 12), M.buoy); lure.position.set(0, s * 0.92, -s * 2.08); head.add(lure); }
  head.add(...bakeGroup(src).children); g.add(head);
  // body
  const nSeg = big ? 14 : 9, rings = nSeg * 4 + 1, side = 18, body = new THREE.BufferGeometry();
  const pos = new Float32Array(rings * (side + 1) * 3), nor = new Float32Array(pos.length), uv = new Float32Array(rings * (side + 1) * 2), idx = [];
  for (let i = 0; i < rings; i++) for (let j = 0; j <= side; j++) { const a = i * (side + 1) + j; uv[a * 2] = j / side; uv[a * 2 + 1] = 0.05 + i / (rings - 1); if (i < rings - 1 && j < side) { const b = a + side + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } }
  body.setAttribute("position", new THREE.BufferAttribute(pos, 3)); body.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); body.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); body.setIndex(idx);
  const bm = new THREE.Mesh(body, skin); bm.frustumCulled = false; bm.castShadow = true; g.add(bm);
  const fg = new THREE.BufferGeometry(), fp = new Float32Array(rings * 4 * 3), fi = []; for (let i = 0; i < rings - 1; i++) for (const o of [0, 2]) { const a = i * 4 + o; fi.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
  fg.setAttribute("position", new THREE.BufferAttribute(fp, 3)); fg.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(fp.length), 3)); fg.setIndex(fi);
  const fm = new THREE.Mesh(fg, big ? M.wardenFin : M.eelFin); fm.frustumCulled = false; g.add(fm);
  g.userData = { head, eyes, jaw, body: bm, fins: fm, rings, side, s, big };
  return g;
}
const _c = [], _t = V(), _u = V(), _r = V(), _q = V();
/** reskin the body along the simulated spine (head + segment points) */
export function updateEel(obj, e, t) {
  const u = obj.userData, { rings, side, s } = u, pts = [e.pos, ...e.segs], n = pts.length - 1, calm = e.state === "patrol" ? 1 : 0.45;
  const P = u.body.geometry.attributes.position.array, N = u.body.geometry.attributes.normal.array, F = u.fins.geometry.attributes.position.array, FN = u.fins.geometry.attributes.normal.array;
  const at = (k) => pts[Math.max(0, Math.min(n, k))];
  for (let i = 0; i < rings; i++) {
    const f = i / (rings - 1) * n, k = Math.min(n - 1, Math.floor(f)), w = f - k, a = at(k - 1), b = at(k), c = at(k + 1), d = at(k + 2), q = _c[i] || (_c[i] = V());
    const cr = (x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * w + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * w * w + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * w * w * w);
    q.set(cr(0), cr(1), cr(2));
  }
  for (let i = 0; i < rings; i++) {
    const c = _c[i], k = i / (rings - 1); _t.subVectors(_c[Math.min(rings - 1, i + 1)], _c[Math.max(0, i - 1)]); if (_t.lengthSq() < 1e-6) _t.set(0, 0, 1); _t.normalize();
    _r.crossVectors(_t, _u.set(0, 1, 0)); if (_r.lengthSq() < 0.02) _r.set(1, 0, 0); _r.normalize(); _u.crossVectors(_r, _t).normalize();
    const wig = Math.sin(t * 4.5 - k * 9 + e.phase) * 0.42 * s * k * calm, ox = c.x + _r.x * wig, oy = c.y + _r.y * wig, oz = c.z + _r.z * wig;
    const rad = s * (0.70 * Math.pow(1 - k, 0.55) + 0.05) * (1 + 0.16 * Math.exp(-((k - 0.16) ** 2) * 60)), rx = rad * (0.82 - k * 0.3), ry = rad;
    for (let j = 0; j <= side; j++) { const a = j / side * 6.28318, sn = Math.sin(a), cs = Math.cos(a), o = (i * (side + 1) + j) * 3; const x = sn * rx, y = cs * ry;
      P[o] = ox + _r.x * x + _u.x * y; P[o + 1] = oy + _r.y * x + _u.y * y; P[o + 2] = oz + _r.z * x + _u.z * y; const nx = sn / rx, ny = cs / ry, l = Math.hypot(nx, ny); N[o] = (_r.x * nx + _u.x * ny) / l; N[o + 1] = (_r.y * nx + _u.y * ny) / l; N[o + 2] = (_r.z * nx + _u.z * ny) / l; }
    const fh = s * Math.sin(Math.min(1, k * 5) * 1.57) * (0.42 + 0.10 * Math.sin(k * 60 - t * 7)) * (1 - k * 0.25) + (k > 0.9 ? s * 0.25 * (k - 0.9) * 10 : 0), lean = Math.sin(k * 26 - t * 6) * 0.22 * s;
    for (let m = 0; m < 4; m++) { const sg = m < 2 ? 1 : -1, h = sg * (ry * 0.9 + (m % 2 ? fh * (sg > 0 ? 1 : 0.6) : 0)), l = m % 2 ? lean : 0, o = (i * 4 + m) * 3; F[o] = ox + _u.x * h + _r.x * l; F[o + 1] = oy + _u.y * h + _r.y * l; F[o + 2] = oz + _u.z * h + _r.z * l; FN[o] = _r.x; FN[o + 1] = _r.y; FN[o + 2] = _r.z; }
  }
  for (const m of [u.body, u.fins]) { m.geometry.attributes.position.needsUpdate = true; m.geometry.attributes.normal.needsUpdate = true; }
}

export function makeShade() {
  const g = makeJelly(0x9b6bff, 2.2, 2.6, Math.random() * 6), eyes = [];
  g.children.forEach((c) => c.scale.set(1.35, 1.2, 1.35));
  const em = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.2, 6) });
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), em); e.scale.set(1, 0.6, 1); e.position.set(sx * 0.4, 0.35, -1.15); e.rotation.z = sx * -0.35; g.add(e); eyes.push(e); }
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })); core.position.y = 0.25; g.add(core);
  Object.assign(g.userData, { eyes, core });
  return g;
}

export function makeSealNode() {
  materials();
  const g = new THREE.Group();
  if (!G.sac) { G.sac = new THREE.IcosahedronGeometry(1.05, 5); const p = G.sac.attributes.position, v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + Math.sin(v.x * 4 + 1) * Math.sin(v.y * 5) * Math.sin(v.z * 4 + 2) * 0.16; p.setXYZ(i, v.x * k, v.y * k, v.z * k); } G.sac = smooth(G.sac);
    const l = []; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, r = 1.6 + rnd(k) * 0.8; l.push(tube([V(Math.cos(a) * 0.8, 0.3, Math.sin(a) * 0.8), V(Math.cos(a + 0.2) * 1.35, 0.7 + rnd(k + 3) * 0.6, Math.sin(a + 0.2) * 1.35), V(Math.cos(a + 0.35) * r, 2.0, Math.sin(a + 0.35) * r), V(Math.cos(a + 0.5) * r * 1.3, 3.9, Math.sin(a + 0.5) * r * 1.3)], 0.17, 18, 8, 0.35)); } G.sacRoots = merge(l); }
  const core = new THREE.Mesh(G.sac, new THREE.ShaderMaterial({ uniforms: { uT: shaderTime, uK: { value: 1 } }, vertexShader: "varying vec3 vN, vP, vO; void main(){ vO = position; vN = normalMatrix*normal; vec4 m = modelViewMatrix*vec4(position,1.0); vP = m.xyz; gl_Position = projectionMatrix*m; }",
    fragmentShader: "varying vec3 vN, vP, vO; uniform float uT, uK; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vP))); float v = sin(vO.x*9.0 + sin(vO.y*7.0)*1.5)*sin(vO.z*8.0 + sin(vO.x*6.0)*1.4); v = smoothstep(0.55, 0.95, abs(v)); float p = 0.65 + 0.35*sin(uT*3.2 + vO.y*2.0); vec3 c = mix(vec3(3.6,0.75,0.22), vec3(0.75,0.05,0.05), pow(f,0.8)); c += vec3(3.0,1.3,0.5)*(1.0-f)*(1.0-f)*p; c *= mix(1.0, 0.32, v); gl_FragColor = vec4(c*uK*0.42, 1.0); }" }));
  g.add(core, new THREE.Mesh(G.sacRoots, M.seal));
  g.userData.core = core;
  return g;
}

export function makeSealMembrane(r) {
  materials();
  const geo = new THREE.RingGeometry(0.01, r, 96, 28), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), d = Math.hypot(x, y) / r, a = Math.atan2(y, x); pos.setZ(i, -Math.sin(d * Math.PI) * 0.8 + Math.sin(a * 9 + d * 4) * 0.28 * d + Math.sin(x * 1.3) * Math.cos(y * 1.1) * 0.25); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, M.seal); m.rotation.x = Math.PI / 2;
  return m;
}

// --------------------------------------------------------------- pickups ----
export function makePickup(type) {
  materials();
  const k = "pk" + type;
  if (!G[k]) {
    const s = new THREE.Group(), add = (...a) => s.add(mesh(...a));
    if (type === "salvage") {
      add(new RoundedBoxGeometry(1.5, 0.95, 1.0, 3, 0.09), M.crate);
      for (const x of [-0.46, 0.46]) { add(new RoundedBoxGeometry(0.2, 1.01, 1.06, 2, 0.05), M.dark, x); add(new RoundedBoxGeometry(0.075, 1.03, 1.08, 2, 0.02), M.band, x); }
      for (const x of [-0.7, 0.7]) for (const y of [-0.42, 0.42]) for (const z of [-0.45, 0.45]) add(new RoundedBoxGeometry(0.2, 0.2, 0.2, 2, 0.05), M.steel, x, y, z);
      add(new RoundedBoxGeometry(0.34, 0.2, 0.06, 2, 0.02), M.steel, 0, 0.12, 0.52); add(new THREE.TorusGeometry(0.2, 0.035, 8, 20, Math.PI), M.steel, 0, 0.47, 0);
    } else if (type === "relic") {
      const gem = new THREE.OctahedronGeometry(0.62, 0); gem.scale(1, 1.5, 1); add(gem, M.gem);
      for (const [r, a, b] of [[1.25, 1.57, 0], [1.08, 0.5, 0.4], [1.42, 1.1, -0.5]]) { const t = new THREE.TorusGeometry(r, 0.055, 10, 64); t.scale(1, 1, 1.8); add(t, M.gold, 0, 0, 0, a, b); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; add(new THREE.OctahedronGeometry(0.1, 0), M.band, Math.cos(a) * 1.25, 0, Math.sin(a) * 1.25); }
      for (const y of [1, -1]) add(new THREE.ConeGeometry(0.16, 0.4, 6), M.gold, 0, y * 1.12, 0, y > 0 ? 0 : Math.PI);
    } else if (type === "repair") {      // a cross canister: shape + colour, never colour alone
      add(new THREE.CapsuleGeometry(0.52, 0.55, 10, 32), M.white); for (const y of [-0.42, 0.42]) add(new THREE.TorusGeometry(0.535, 0.05, 10, 36), M.dark, 0, y, 0, Math.PI / 2);
      for (const z of [0.5, -0.5]) { add(new RoundedBoxGeometry(0.62, 0.2, 0.14, 2, 0.04), M.repair, 0, 0, z); add(new RoundedBoxGeometry(0.2, 0.62, 0.14, 2, 0.04), M.repair, 0, 0, z); }
      add(new THREE.TorusGeometry(0.8, 0.025, 8, 48), M.repair, 0, 0, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.14, 0.18, 0.2, 16), M.steel, 0, 0.88, 0);
    } else if (type === "recorder") {
      add(new RoundedBoxGeometry(1.5, 0.95, 1.1, 3, 0.1), M.recorder); for (const y of [0.24, -0.24]) add(new RoundedBoxGeometry(1.52, 0.09, 1.12, 2, 0.02), M.white, 0, y, 0);
      const cyl = new THREE.CapsuleGeometry(0.3, 0.7, 8, 24); add(cyl, M.recorder, 0, 0.6, 0, 0, 0, Math.PI / 2); add(new THREE.TorusGeometry(0.34, 0.05, 8, 20, Math.PI), M.steel, 0, 0.85, 0); add(new THREE.SphereGeometry(0.12, 14, 10), M.band, 0.62, 0.62, 0.3); add(new THREE.SphereGeometry(0.12, 14, 10), M.band, -0.62, 0.62, -0.3);
    }
    G[k] = bakeGroup(s);
  }
  return G[k].clone();
}

// ---------------------------------------------------------------- scenery ----
export function stoneGeometry(v = 0, sub = 3) {
  const key = `st${v}_${sub}`; if (G[key]) return G[key];
  const g = new THREE.IcosahedronGeometry(1, sub), p = g.attributes.position, q = V();
  const sx = 0.8 + rnd(v) * 0.6, sy = 0.55 + rnd(v + 1) * 0.4, sz = 0.8 + rnd(v + 2) * 0.6;
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const k = 1.05 - rockDetail(q.x * 2.6 + v * 31, q.y * 2.6, q.z * 2.6) * 0.42; p.setXYZ(i, q.x * k * sx, q.y * k * sy, q.z * k * sz); }
  return (G[key] = smooth(g));
}
export function makeBoulder() { materials(); if (!G.boulder) { G.boulder = stoneGeometry(5, 5).clone(); G.boulder.scale(2.05, 2.5, 2.05); } const m = new THREE.Mesh(G.boulder, M.boulder); m.castShadow = true; return m; }
export function spikeGeometry() {        // stalactite / stalagmite, rooted at y=0
  if (G.spike) return G.spike;
  const l = []; for (let k = 0; k < 4; k++) { const h = k ? 0.5 + rnd(k) * 0.7 : 1.7, r = k ? 0.12 + rnd(k + 4) * 0.12 : 0.3, g = new THREE.ConeGeometry(r, h, 11, 9, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + h / 2, a = Math.atan2(p.getZ(i), p.getX(i)), n = 1 + 0.25 * Math.sin(y * 9 + k) + 0.18 * Math.sin(a * 3 + y * 4); p.setXYZ(i, p.getX(i) * n, y - 0.12, p.getZ(i) * n); } if (k) g.translate((rnd(k + 8) - 0.5) * 0.9, 0, (rnd(k + 12) - 0.5) * 0.9); g.computeVertexNormals(); l.push(g); }
  return (G.spike = merge(l));
}

export function makeBeacon(danger) {
  materials();
  const k = danger ? "bcD" : "bcS";
  if (!G[k]) {
    const s = new THREE.Group(), add = (...a) => s.add(mesh(...a));
    add(new THREE.CylinderGeometry(0.06, 0.09, 1.7, 14), M.steel, 0, -1.15, 0); for (let i = 0; i < 3; i++) { const a = i * 2.094; s.add(mesh(tube([V(0, -1.5, 0), V(Math.cos(a) * 0.35, -1.85, Math.sin(a) * 0.35), V(Math.cos(a) * 0.62, -2.35, Math.sin(a) * 0.62)], 0.045, 10, 6), M.dark)); }
    add(new THREE.CylinderGeometry(0.34, 0.26, 0.16, 28), M.dark, 0, -0.42, 0); add(new THREE.CylinderGeometry(0.2, 0.34, 0.2, 28), M.dark, 0, 0.5, 0);
    for (let i = 0; i < (danger ? 8 : 4); i++) { const a = i / (danger ? 8 : 4) * 6.283; add(new THREE.CylinderGeometry(0.022, 0.022, 0.8, 6), M.steel, Math.cos(a) * 0.29, 0.03, Math.sin(a) * 0.29); }
    if (danger) { add(new THREE.OctahedronGeometry(0.26, 0), M.buoy, 0, 0.03, 0); for (const y of [-0.12, 0.18]) add(new THREE.TorusGeometry(0.3, 0.022, 6, 28), M.steel, 0, y, 0, Math.PI / 2); add(new THREE.ConeGeometry(0.16, 0.3, 4), M.buoy, 0, 0.78, 0); }
    else { add(new THREE.CapsuleGeometry(0.17, 0.38, 6, 20), M.beacon, 0, 0.03, 0); add(new THREE.TorusGeometry(0.42, 0.022, 8, 40), M.beacon, 0, -0.42, 0, Math.PI / 2); }
    G[k] = bakeGroup(s);
  }
  return G[k].clone();
}

export function makeBones() {
  materials();
  if (!G.bones) {
    const l = [], sk = new THREE.SphereGeometry(0.95, 28, 20), p = sk.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), f = Math.max(0, -z); p.setXYZ(i, p.getX(i) * (1.05 - f * 0.6), p.getY(i) * (0.72 - f * 0.3) + 0.1, z * 1.6); } sk.computeVertexNormals(); l.push(sk);
    for (const s of [-1, 1]) l.push(tube([V(s * 0.75, -0.2, 0.7), V(s * 0.85, -0.42, -0.4), V(s * 0.15, -0.38, -2.0)], 0.13, 16, 8, 0.4));
    const sp = []; for (let k = 0; k <= 16; k++) { const z = 1.3 + k * 0.52, y = 0.75 + Math.sin(k * 0.24) * 0.55; sp.push(V(Math.sin(k * 0.3) * 0.25, y, z)); const v = new THREE.BoxGeometry(0.34, 0.24, 0.3); v.rotateZ(rnd(k) * 0.3); v.translate(sp[k].x, y, z); l.push(v); const n = new THREE.ConeGeometry(0.07, 0.6, 6); n.rotateX(0.5); n.translate(sp[k].x, y + 0.36, z + 0.1); l.push(n);
      if (k > 1 && k < 13) for (const s of [-1, 1]) { const w = Math.sin((k - 1) / 12 * 3.1) * 1.05 + 0.5; if (rnd(k * 7 + s) < 0.14) continue; l.push(tube([V(sp[k].x, y, z), V(sp[k].x + s * w * 0.8, y + 0.15, z + 0.12), V(sp[k].x + s * w * 1.05, y - 0.7, z + 0.35), V(sp[k].x + s * w * 0.55, y - 1.45, z + 0.55)], 0.085, 16, 7, 0.55)); } }
    G.bones = merge(l);
  }
  const g = new THREE.Group(), m = new THREE.Mesh(G.bones, M.bone); m.castShadow = true; g.add(m); return g;
}

export function kelpGeometry() {
  if (G.kelp) return G.kelp;
  const l = [], H = 6.6;                                 // several fronds: stipe, alternating blades, gas floats
  for (let f = 0; f < 2; f++) {
    const a = f * 2.6, sx = Math.cos(a) * 0.25, sz = Math.sin(a) * 0.25, h = H * (0.65 + 0.35 * rnd(f)), P = (y) => V(sx * (1 + y * 0.5) + Math.sin(y * 0.8 + f) * 0.18, y, sz * (1 + y * 0.5) + Math.cos(y * 0.7 + f) * 0.18);
    l.push(paint(bare(tube([P(0), P(h * 0.33), P(h * 0.66), P(h)], 0.035, 12, 5, 0.5)), (c) => c.setHex(0x54571f)));
    for (let k = 0; k < 17; k++) {
      const y = 0.4 + k / 17 * (h - 0.4), len = 1.75 - Math.abs(k / 17 - 0.55) * 1.1, b = new THREE.PlaneGeometry(0.17, len, 2, 5), p = b.attributes.position;
      for (let i = 0; i < p.count; i++) { const t = p.getY(i) / len + 0.5, w = Math.sin(Math.min(1, t * 1.15 + 0.08) * 3.0) + 0.05, x = p.getX(i); p.setXYZ(i, x * w, t * len * 0.75, Math.sin(t * 2.2) * 0.42 + Math.abs(x) * 0.5); }
      b.rotateX(0.55); b.rotateY(k * 2.4 + f); const q = P(y); b.translate(q.x, q.y, q.z); b.computeVertexNormals(); const hue = rnd(k + f * 20); l.push(paint(bare(b), (c, X, Y) => c.setRGB(0.11 + hue * 0.10 + Y * 0.012, 0.095 + hue * 0.05 + Y * 0.011, 0.02)));
      if (k % 3 === 0) { const s = new THREE.SphereGeometry(0.075, 8, 6); s.translate(q.x, q.y, q.z); l.push(paint(bare(s), (c) => c.setHex(0x9a8a2c))); }
    }
  }
  return (G.kelp = mergeGeometries(l));
}
export function crystalGeometry() {
  if (G.crystal) return G.crystal;
  const l = []; for (let k = 0; k < 13; k++) { const big = k < 3, h = big ? 3.2 + rnd(k) * 2.4 : 0.6 + rnd(k) * 1.6, r = big ? 0.42 + rnd(k + 9) * 0.22 : 0.12 + rnd(k + 9) * 0.16, b = new THREE.CylinderGeometry(r * 0.92, r * 0.8, h, 6, 1); b.translate(0, h / 2, 0); const t = new THREE.ConeGeometry(r * 0.92, r * (1.6 + rnd(k + 2)), 6); t.translate(0, h + r * (0.8 + rnd(k + 2) / 2), 0); for (const g of [b, t]) { g.rotateY(rnd(k + 30) * 3); const a = k * 2.4, tl = big ? 0.22 + k * 0.12 : 0.45 + rnd(k + 4) * 0.6; g.rotateX(tl); g.rotateY(a); g.translate(Math.sin(a) * (big ? 0.2 : 0.7) * rnd(k + 7), -0.25, Math.cos(a) * (big ? 0.2 : 0.7) * rnd(k + 7)); l.push(g); } }
  return (G.crystal = merge(l));
}
/** reef pieces: kind 0 fan coral, 1 tube sponge, 2 staghorn, 3 anemone */
export function coralGeometry(kind) {
  const key = "coral" + kind; if (G[key]) return G[key];
  const l = [], col = [[0.62, 0.16, 0.30], [0.78, 0.42, 0.12], [0.72, 0.58, 0.44], [0.30, 0.50, 0.46]][kind], pt = (g) => l.push(paint(bare(g), (c, x, y) => { const k = 0.45 + Math.min(1, y / 1.5) * 0.85; c.setRGB(col[0] * k, col[1] * k, col[2] * k); }));
  const branch = (p, d, r, len, depth, flat) => { const e = p.clone().addScaledVector(d, len), m = p.clone().lerp(e, 0.5).add(V((rnd(l.length) - 0.5) * 0.12, 0, flat ? 0 : (rnd(l.length + 5) - 0.5) * 0.12)); pt(tube([p, m, e], r, 2, 4, 0.3)); if (!depth) return; const n = 2 + (rnd(l.length + 9) > 0.55 ? 1 : 0); for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.75 + (rnd(l.length + i) - 0.5) * 0.4, q = d.clone().applyAxisAngle(V(0, 0, 1), a); if (!flat) q.applyAxisAngle(V(1, 0, 0), (rnd(l.length + i + 3) - 0.5) * 1.5); q.normalize(); branch(e, q, r * 0.7, len * 0.8, depth - 1, flat); } };
  if (kind === 0) branch(V(0, -0.1, 0), V(0, 1, 0), 0.06, 0.55, 4, true);
  else if (kind === 2) for (let i = 0; i < 4; i++) branch(V(rnd(i) * 0.4 - 0.2, -0.1, rnd(i + 2) * 0.4 - 0.2), V(Math.sin(i * 1.6) * 0.5, 1, Math.cos(i * 1.6) * 0.5).normalize(), 0.075, 0.42, 2, false);
  else if (kind === 1) for (let i = 0; i < 8; i++) { const h = 0.6 + rnd(i) * 1.1, r = 0.13 + rnd(i + 4) * 0.1, g = new THREE.LatheGeometry([[r * 0.6, 0], [r * 0.85, h * 0.4], [r, h * 0.9], [r * 1.12, h], [r * 0.8, h * 1.01], [r * 0.6, h * 0.8], [r * 0.4, h * 0.45]].map(([x, y]) => new THREE.Vector2(x, y)), 12); g.rotateX((rnd(i + 6) - 0.5) * 0.6); g.rotateZ((rnd(i + 8) - 0.5) * 0.6); g.translate(Math.cos(i * 0.8) * 0.35 * rnd(i + 11) * 1.4, -0.1, Math.sin(i * 0.8) * 0.35 * rnd(i + 12) * 1.4); pt(g); }
  else for (let i = 0; i < 22; i++) { const a = i * 2.4, r = Math.sqrt(i / 22) * 0.42; pt(tube([V(Math.cos(a) * r * 0.5, 0, Math.sin(a) * r * 0.5), V(Math.cos(a) * r, 0.35, Math.sin(a) * r), V(Math.cos(a) * r * 1.9, 0.62 - r * 0.4, Math.sin(a) * r * 1.9)], 0.035, 4, 4, 0.3)); }
  return (G[key] = mergeGeometries(l));
}
/** glowing deep-sea caps on stalks */
export function lumenGeometry() {
  if (G.lumen) return G.lumen;
  const l = []; for (let i = 0; i < 9; i++) { const h = 0.3 + rnd(i) * 1.25, x = Math.cos(i * 2.4) * 0.42 * rnd(i + 3) * 1.5, z = Math.sin(i * 2.4) * 0.42 * rnd(i + 3) * 1.5, r = 0.05 + rnd(i + 6) * 0.10; l.push(paint(bare(tube([V(x * 0.6, -0.1, z * 0.6), V(x * 0.9, h * 0.5, z), V(x, h, z)], 0.018, 5, 4)), (c, X, Y) => c.setRGB(0.02, 0.12 + Y * 0.12, 0.14 + Y * 0.12)));
    const cap = new THREE.SphereGeometry(r, 10, 5, 0, 6.2832, 0, 1.5); cap.scale(1, 1.25, 1); cap.translate(x, h, z); l.push(paint(bare(cap), (c, X, Y) => { const k = Math.max(0, 1 - (Y - h) / (r * 1.25)); c.setRGB(0.06 + k * k * 0.7, 0.25 + k * k * 1.9, 0.5 + k * k * 1.6); })); }
  return (G.lumen = mergeGeometries(l));
}

/** a shoal: each fish follows its own offset loop round the shoal centre, in the vertex shader */
export function makeShoal(center, radius, count, color, phase) {
  materials();
  if (!G.fish) { const b = new THREE.SphereGeometry(1, 10, 7); { const p = b.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = z > 0 ? 1 - z * 0.72 : 1; p.setXYZ(i, p.getX(i) * 0.09 * k, p.getY(i) * 0.17 * k, z * 0.5); } b.computeVertexNormals(); } const t = new THREE.BufferGeometry(); t.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.2, 0, 0.2, 0.74, 0, -0.2, 0.74, 0, 0.17, -0.1, 0, 0.34, 0.16, 0, 0.15, 0.2], 3)); t.computeVertexNormals(); G.fish = merge([b, t]); }
  const g = G.fish.clone(), a = new Float32Array(count * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random();
  const ig = new THREE.InstancedBufferGeometry(); ig.setAttribute("position", g.attributes.position); ig.setAttribute("normal", g.attributes.normal); ig.setAttribute("seed", new THREE.InstancedBufferAttribute(a, 4)); ig.instanceCount = count;
  ig.boundingSphere = new THREE.Sphere(V(0, 0, 0), radius * 1.6);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.45, side: THREE.DoubleSide, envMapIntensity: 1.6 });
  mat.onBeforeCompile = (sh) => { sh.uniforms.uT = shaderTime; sh.vertexShader = `attribute vec4 seed; uniform float uT; mat3 fM; vec3 fO; vec3 path(float t){ float a = t*0.35 + ${phase.toFixed(2)}; return vec3(cos(a)*${(radius * 0.7).toFixed(2)}, sin(a*1.7)*${(radius * 0.18).toFixed(2)}, sin(a)*${(radius * 0.7).toFixed(2)}) + (seed.xyz - 0.5)*vec3(${(radius * 0.7).toFixed(2)}, ${(radius * 0.35).toFixed(2)}, ${(radius * 0.7).toFixed(2)}) + 0.35*sin(t*(0.7+seed.w) + seed.zxy*20.0); }\n` + sh.vertexShader
    .replace("#include <beginnormal_vertex>", "float ft = uT + seed.w*1.5; fO = path(ft); vec3 fz = normalize(path(ft + 0.15) - fO); vec3 fx = normalize(cross(vec3(0,1,0), fz)); fM = mat3(fx, cross(fz, fx), -fz); fM[2] = -fz; fM[0] = -fx; vec3 objectNormal = fM*normal;")
    .replace("#include <begin_vertex>", "vec3 fp = position; fp.x += sin(uT*9.0 + seed.x*40.0 + position.z*4.0)*0.10*(position.z + 0.5); vec3 transformed = fO + fM*fp*(0.26 + seed.y*0.26);"); };
  mat.customProgramCacheKey = () => `shoal${radius}${phase.toFixed(2)}`;
  const m = new THREE.Mesh(ig, mat); m.position.set(...center); return m;
}
