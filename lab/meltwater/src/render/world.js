/* world.js — terrain, water, scenery and the dam for one level.
 *
 * Screen axes: x right, z toward the player; world distance s maps to z = cam - s.
 * Terrain and water are camera-sized grids; shaders read the river profile from
 * a texture, so banks, foam and collision all come from the same numbers. */

import * as THREE from "three";
import { smooth, rng, clamp, TAIL } from "../core/river.js";
import { propGeometry, propMaterial } from "./scenery.js";

export const SPAN = { x: 132, z0: 16, z1: -74 };          // half-open strip of world kept under the camera

const RIVER = /* glsl */`
uniform sampler2D tRiver, tHN; uniform float uCam, uRN, uBankH, uBankW, uAmp, uTerr;
vec4 rv(float s){ s = clamp(s, 0.0, uRN - 1.01); int i = int(floor(s)); return mix(texelFetch(tRiver, ivec2(i & 2047, i >> 11), 0), texelFetch(tRiver, ivec2((i+1) & 2047, (i+1) >> 11), 0), fract(s)); }
float shore(vec2 p){ vec4 r = rv(p.y); float d = max(p.x - r.y, r.x - p.x); if (r.w > 0.05) d = max(d, r.w - abs(p.x - r.z)); return d; }`;
const HEIGHT = /* glsl */`
float hgt(vec2 p, out float d){ vec4 a = textureLod(tHN, p*0.0125, 0.0), b = textureLod(tHN, p*0.05 + 0.31, 0.0), c = textureLod(tHN, p*0.17, 0.0);
  d = shore(p); float e = d + (c.x - 0.5)*1.1; float t = smoothstep(0.0, uBankW, e); float h = uBankH*t*(0.55 + 0.9*a.x) + uAmp*(b.y - 0.35)*smoothstep(1.0, 9.0, e) + uAmp*1.5*a.z*smoothstep(12.0, 46.0, e);
  float st = 1.5, q = h/st; float th = (floor(q) + smoothstep(0.62, 1.0, fract(q)))*st; h = mix(h, th, uTerr*t); h += (c.y - 0.5)*0.35*t;
  if (e < 0.0) h = -3.6*smoothstep(0.0, 5.5, -e) - 0.10 + (c.z - 0.5)*0.3; return h; }`;

export class World {
  constructor(scene, tex, noise, quality) {
    this.scene = scene; this.tex = tex; this.noise = noise; this.q = quality; this.group = new THREE.Group(); scene.add(this.group);
    this.u = { tRiver: { value: null }, tHN: { value: noise.tex }, uCam: { value: 0 }, uRN: { value: 2 }, uBankH: { value: 3 }, uBankW: { value: 3 }, uAmp: { value: 3 }, uTerr: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uLava: { value: 0 },
      cFlat: { value: new THREE.Color() }, cFlat2: { value: new THREE.Color() }, cCliff: { value: new THREE.Color() }, cBed: { value: new THREE.Color() }, tFN: { value: null }, tFA: { value: null }, tCN: { value: null }, tCA: { value: null }, tWN: { value: tex.water.n },
      cShal: { value: new THREE.Color() }, cDeep: { value: new THREE.Color() }, cFoam: { value: new THREE.Color() }, cSky: { value: new THREE.Color() }, tSim: { value: null }, uSim: { value: new THREE.Vector4() }, uSimPx: { value: new THREE.Vector2() }, uFlood: { value: -1e4 }, uCloud: { value: 0.35 } };
    this._terrain(); this._water(); this.chunks = []; this.T = 0;
  }

  _grid(cell) {
    const nx = Math.round(SPAN.x / cell), nz = Math.round((SPAN.z0 - SPAN.z1) / cell), p = new Float32Array((nx + 1) * (nz + 1) * 3), idx = new Uint32Array(nx * nz * 6); let k = 0;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { p[k++] = (i / nx - 0.5) * SPAN.x; p[k++] = 0; p[k++] = SPAN.z0 - j * cell; } k = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx[k++] = a; idx[k++] = a + 1; idx[k++] = b; idx[k++] = b; idx[k++] = a + 1; idx[k++] = b + 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(p.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); return g;
  }

  _terrain() {
    const cell = this.cell = this.q.cell, U = this.u, geo = this._grid(cell);
    const vert = (sh) => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + RIVER + HEIGHT + "\nvarying vec2 vP; varying float vD, vH; varying vec3 vWN;"); };
    const m = this.landMat = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.35 });
    m.onBeforeCompile = (sh) => {
      vert(sh);
      sh.vertexShader = sh.vertexShader.replace("#include <beginnormal_vertex>", `vec2 P = vec2(position.x, uCam - (position.z + modelMatrix[3].z)); float dd, d1; float h0 = hgt(P, dd), hx = hgt(P + vec2(0.4, 0.0), d1), hs = hgt(P + vec2(0.0, 0.4), d1);
          vec3 objectNormal = normalize(vec3(h0 - hx, 0.4, hs - h0)); vP = P; vD = dd; vH = h0; vWN = objectNormal;`).replace("#include <begin_vertex>", "vec3 transformed = vec3(position.x, h0, position.z);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
          uniform sampler2D tFN, tFA, tCN, tCA, tHN, tWN; uniform vec3 cFlat, cFlat2, cCliff, cBed; uniform float uTime, uLava, uNight, uCloud; varying vec2 vP; varying float vD, vH; varying vec3 vWN;
          vec4 mx(sampler2D t, vec2 p){ vec4 a = texture2D(t, p); vec4 b = texture2D(t, mat2(0.8,0.6,-0.6,0.8)*p*0.37 + 0.21); return mix(a, b, 0.42); }`)
        .replace("#include <color_fragment>", `
          vec3 N0 = normalize(vWN); vec4 big = texture2D(tHN, vP*0.02); vec4 mid = texture2D(tHN, vP*0.085 + 0.4);
          float steep = smoothstep(0.90, 0.66, N0.y + (mid.x - 0.5)*0.22);
          vec2 fuv = vP*0.105, cuv = vec2(vP.x + vH*0.7, vP.y + vH*0.4)*0.085; vec4 fn = mx(tFN, fuv), fa = mx(tFA, fuv), cn = mx(tCN, cuv), ca = mx(tCA, cuv);
          vec3 fc = fa.rgb*2.0*mix(cFlat, cFlat2, smoothstep(0.3, 0.72, big.x*0.6 + mid.y*0.4)); vec3 cc = ca.rgb*2.0*cCliff*(0.8 + 0.4*sin(vH*2.6 + mid.x*4.0)*0.5 + 0.2);
          vec3 base = mix(fc, cc, steep); float rough = mix(fa.a, ca.a, steep); vec2 nd = mix(fn.xy - 0.5, cn.xy - 0.5, steep)*mix(1.5, 2.1, steep); float cav = mix(fn.w, cn.w, steep), hh = mix(fn.z, cn.z, steep);
          float wet = smoothstep(1.5, 0.1, vD + (mid.z - 0.5)*1.2); base = mix(base, base*0.45, wet*0.8); rough = mix(rough, 0.25, wet*0.8);
          if (vD < 0.4) { float u = smoothstep(0.4, -0.6, vD); vec4 bn = texture2D(tCN, vP*0.12), ba = texture2D(tCA, vP*0.12); base = mix(base, ba.rgb*1.9*cBed, u); nd = mix(nd, (bn.xy - 0.5)*1.6, u); rough = mix(rough, 0.8, u);
            vec2 q = vP*0.09; float c = 0.0; for (int i = 0; i < 2; i++) { vec4 w = texture2D(tWN, q*(1.0 + float(i)*0.7) + vec2(uTime*0.02, -uTime*0.035)*(float(i)*2.0 - 1.0)); c += w.z; } base *= 1.0 + pow(abs(c*0.72), 5.0)*2.6*u*(1.0 - uNight*0.7); }
          diffuseColor.rgb = base*mix(0.45, 1.0, cav);
          float cloud = smoothstep(0.42, 0.66, texture2D(tHN, vP*0.0065 + uTime*vec2(0.0016, 0.0011)).z); float shade = 1.0 - cloud*uCloud;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(rough, 0.12, 1.0);")
        .replace("#include <normal_fragment_maps>", "vec3 wN = normalize(vec3(N0.x + nd.x, N0.y, N0.z - nd.y)); normal = normalize((viewMatrix*vec4(wN, 0.0)).xyz);")
        .replace("#include <emissivemap_fragment>", `if (uLava > 0.5) { float cr = 1.0 - smoothstep(0.16, 0.46, hh); float pulse = 0.55 + 0.45*sin(uTime*1.3 + big.x*18.0 + vP.y*0.1); float zone = smoothstep(0.34, 0.60, big.y*0.7 + mid.x*0.3)*smoothstep(0.3, 1.5, vD); totalEmissiveRadiance += vec3(1.0, 0.22, 0.03)*(cr*cr*9.0*pulse*zone + zone*zone*0.10); float pool = smoothstep(0.66, 0.72, big.x)*smoothstep(3.0, 5.0, vD)*(1.0 - steep); totalEmissiveRadiance += mix(vec3(1.0, 0.20, 0.02), vec3(1.0, 0.62, 0.16), smoothstep(0.35, 0.75, texture2D(tHN, vP*0.05 + uTime*0.006).x))*pool*(0.8 + 3.2*smoothstep(0.45, 0.8, texture2D(tHN, vP*0.11 - uTime*vec2(0.004, 0.009)).y)); }`)
        .replace("#include <aomap_fragment>", "reflectedLight.directDiffuse *= shade; reflectedLight.directSpecular *= shade; reflectedLight.indirectDiffuse *= mix(0.5, 1.0, cav);");
    };
    const land = this.land = new THREE.Mesh(geo, m); land.receiveShadow = true; land.castShadow = true; land.frustumCulled = false;
    const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = (sh) => { vert(sh); sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "float dd; vec3 transformed = vec3(position.x, hgt(vec2(position.x, uCam - (position.z + modelMatrix[3].z)), dd), position.z); vP = vec2(0.0); vD = vH = 0.0; vWN = vec3(0.0);"); };
    land.customDepthMaterial = dm; this.group.add(land);
  }

  _water() {
    const g = new THREE.PlaneGeometry(SPAN.x, SPAN.z0 - SPAN.z1); g.rotateX(-Math.PI / 2); g.translate(0, 0, (SPAN.z0 + SPAN.z1) / 2);
    const U = this.u, m = this.waterMat = new THREE.MeshStandardMaterial({ roughness: 0.1, metalness: 0, transparent: true, envMapIntensity: 1.0 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uCam; varying vec2 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = vec2(position.x, uCam - position.z);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${RIVER}
          uniform sampler2D tWN, tSim; uniform vec4 uSim; uniform vec2 uSimPx; uniform vec3 cShal, cDeep, cFoam, cSky; uniform float uTime, uNight, uFlood, uCloud; varying vec2 vP;`)
        .replace("#include <color_fragment>", `
          vec2 fl = vec2(0.0, -uTime*0.42); vec4 hn = texture2D(tHN, vP*0.17); float d = shore(vP) + (hn.x - 0.5)*1.1; if (d > 0.35) discard; float depth = 1.0 - exp(min(d, 0.0)*0.42);
          vec4 w1 = texture2D(tWN, (vP + fl*6.0)*0.055), w2 = texture2D(tWN, (vP.yx + fl.yx*9.0)*0.10 + 0.37), w3 = texture2D(tWN, (vP + fl*13.0)*vec2(0.26, 0.17));
          vec2 slope = (w1.xy - 0.5)*0.55 + (w2.yx - 0.5)*0.45 + (w3.xy - 0.5)*0.42;
          vec2 suv = (vP - uSim.xy)/uSim.zw; vec4 sm = vec4(0.0); vec2 sg = vec2(0.0); if (all(greaterThan(suv, vec2(0.01))) && all(lessThan(suv, vec2(0.99)))) { sm = texture2D(tSim, suv); sg = vec2(texture2D(tSim, suv + vec2(uSimPx.x, 0.0)).x - texture2D(tSim, suv - vec2(uSimPx.x, 0.0)).x, texture2D(tSim, suv + vec2(0.0, uSimPx.y)).x - texture2D(tSim, suv - vec2(0.0, uSimPx.y)).x); }
          slope += clamp(sg*1.5, -1.6, 1.6);
          float streak = texture2D(tHN, vec2(vP.x*0.11, (vP.y + fl.y*11.0)*0.022)).x; float lap = 0.5 + 0.5*sin(d*3.4 + uTime*2.2 + hn.y*7.0);
          float foam = smoothstep(-1.15, -0.05, d)*(0.55 + 0.45*lap)*smoothstep(0.34, 0.62, w3.z + hn.z*0.35 + smoothstep(-0.5, 0.0, d)*0.35); float str2 = texture2D(tWN, vec2(vP.x*0.19 + w1.x*0.05, (vP.y + fl.y*11.0)*0.045)).z; vec2 fp = vP + fl*12.0 + (w1.xy - 0.5)*3.0; float fa = texture2D(tWN, mat2(0.92, 0.39, -0.39, 0.92)*fp*vec2(0.115, 0.047)).z, fb = texture2D(tWN, mat2(0.80, -0.60, 0.60, 0.80)*fp*vec2(0.29, 0.21) + 0.4).z, big2 = texture2D(tHN, fp*vec2(0.021, 0.0093)).y;
          foam += smoothstep(0.62, 1.0, streak*0.35 + str2*0.25 + big2*0.55 + (fa - 0.5)*0.5)*smoothstep(0.38, 0.75, fb*0.6 + fa*0.5)*0.55; foam += smoothstep(0.12, 0.9, sm.z*(0.45 + w3.z*1.2));
          float fr = smoothstep(26.0, 0.0, abs(vP.y - uFlood + 12.0)); foam += fr*smoothstep(0.25, 0.7, w3.z*0.8 + w2.z*0.5 + fr*0.3)*0.95; foam = clamp(foam, 0.0, 1.0);
          vec3 wc = mix(cShal, cDeep, clamp(depth*1.12 + (w1.z - 0.5)*0.35 - sm.x*0.25, 0.0, 1.0)); wc += cShal*max(0.0, sm.x)*0.25;
          float sh0 = 1.0 - smoothstep(0.42, 0.66, texture2D(tHN, vP*0.0065 + uTime*vec2(0.0016, 0.0011)).z)*uCloud;
          diffuseColor.rgb = mix(wc, cFoam*0.92, foam); diffuseColor.a = clamp(mix(0.22, 0.95, depth) + foam*0.8, 0.0, 1.0)*smoothstep(0.35, -0.1, d);`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(0.09, 0.75, foam);")
        .replace("#include <normal_fragment_maps>", "vec3 wN = normalize(vec3(-slope.x, 1.0, slope.y)); normal = normalize((viewMatrix*vec4(wN, 0.0)).xyz);")
        .replace("#include <emissivemap_fragment>", "{ float tilt = clamp(1.0 - wN.y, 0.0, 1.0); totalEmissiveRadiance += cSky*(tilt*0.9 + 0.03)*(1.0 - foam)*(1.0 - uNight*0.55); }")
        .replace("#include <aomap_fragment>", "reflectedLight.directDiffuse *= sh0; reflectedLight.directSpecular = min(reflectedLight.directSpecular*sh0*1.2, vec3(3.0));");
    };
    this.water = new THREE.Mesh(g, m); this.water.receiveShadow = true; this.water.frustumCulled = false; this.water.renderOrder = 1; this.group.add(this.water);
  }

  // ------------------------------------------------------------------ level ----
  load(river, spec, B) {
    this.river = river; this.B = B; const U = this.u, h = 1 + ((river.n - 1) >> 11), d = new Float32Array(2048 * h * 4);
    for (let i = 0; i < river.n; i++) { d[i * 4] = river.c[i] - river.w[i]; d[i * 4 + 1] = river.c[i] + river.w[i]; d[i * 4 + 2] = river.ic[i]; d[i * 4 + 3] = river.iw[i]; }
    U.tRiver.value?.dispose(); const t = new THREE.DataTexture(d, 2048, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; U.tRiver.value = t; U.uRN.value = river.n;
    U.uBankH.value = B.bankH; U.uBankW.value = B.bankW; U.uAmp.value = B.amp; U.uTerr.value = B.terrace; U.uNight.value = B.night || 0; U.uLava.value = B.lava || 0; U.uFlood.value = -1e4; U.uCloud.value = B.night ? 0.15 : 0.42;
    for (const [k, v] of [["cFlat", "tintFlat"], ["cFlat2", "tintFlat2"], ["cCliff", "tintCliff"], ["cBed", "bed"], ["cShal", "shallow"], ["cDeep", "deep"], ["cFoam", "foam"], ["cSky", "sky"]]) U[k].value.setHex(B[v]);
    U.tFN.value = this.tex[B.flat].n; U.tFA.value = this.tex[B.flat].a; U.tCN.value = this.tex[B.cliff].n; U.tCA.value = this.tex[B.cliff].a;
    this._props(spec, B);
  }
  /** same height the vertex shader computes (for planting things) */
  height(x, s) {
    const N = this.noise.at, B = this.B, ax = N(x * 0.0125, s * 0.0125, 0), az = N(x * 0.0125, s * 0.0125, 2), by = N(x * 0.05 + 0.31, s * 0.05 + 0.31, 1), cx = N(x * 0.17, s * 0.17, 0), cy = N(x * 0.17, s * 0.17, 1);
    const d = this.river.land(x, s), e = d + (cx - 0.5) * 1.1; if (e < 0) return 0; const t = smooth(0, B.bankW, e); let h = B.bankH * t * (0.55 + 0.9 * ax) + B.amp * (by - 0.35) * smooth(1, 9, e) + B.amp * 1.5 * az * smooth(12, 46, e);
    const q = h / 1.5, th = (Math.floor(q) + smooth(0.62, 1, q - Math.floor(q))) * 1.5; h += (th - h) * B.terrace * t; return h + (cy - 0.5) * 0.35 * t;
  }

  _props(spec, B) {
    for (const c of this.chunks) { this.group.remove(c.g); for (const m of c.g.children) m.dispose(); } this.chunks = [];
    const R = rng(spec.seed * 13 + 1), CH = 45, half = 58, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color(), col2 = new THREE.Color(), dens = this.q.props;
    for (let s0 = -30; s0 < spec.len + TAIL; s0 += CH) {
      const g = new THREE.Group(); let any = false;
      for (const [kind, per, a, b, near, far] of B.props) {
        const list = [], tc = col2.set(["rock", "basalt"].includes(kind) ? B.rock || 0xffffff : 0xffffff).clone(), n = Math.round(per * dens * (half * 2 * CH) / 100 * 1.15);
        for (let i = 0; i < n; i++) {
          let x = (R() * 2 - 1) * half; const s = s0 + R() * CH, r2 = R(), r3 = R(), r4 = R(); if (s < 0) continue;
          if (kind === "lily" || kind === "reed") { const bk = this.river.at(s); x = (r2 < 0.5 ? bk.l - near - r3 * (far - near) * (kind === "lily" ? 1 : 1) : bk.r + near + r3 * (far - near)); if (kind === "lily") x = r2 < 0.5 ? bk.l + 1 + r3 * 3.6 : bk.r - 1 - r3 * 3.6; }
          const d = this.river.land(x, s); if (d < near || d > far) continue; if (kind !== "reed" && kind !== "lily" && d < 6 && r4 < 0.3) continue; if (Math.abs(s - spec.len) < 10 && d < 30) continue;
          const k = a + (b - a) * r3 * r3; e.set((R() - 0.5) * 0.12, kind === "tower" || kind === "block" || kind === "car" ? Math.round(R() * 4) * Math.PI / 2 : R() * 6.283, (R() - 0.5) * 0.12); q.setFromEuler(e); v.set(x, kind === "lily" ? 0.03 : this.height(x, s) - 0.12, -(s - s0)); sc.set(k, k * (0.82 + R() * 0.4), k); list.push([m4.compose(v, q, sc).clone(), 0.72 + R() * 0.5, R()]);
        }
        if (!list.length) continue; any = true;
        const im = new THREE.InstancedMesh(propGeometry(kind), propMaterial(kind, B), list.length); list.forEach(([m, l, h], i) => { im.setMatrixAt(i, m); im.setColorAt(i, col.setRGB(l * (0.94 + h * 0.12), l, l * (1.04 - h * 0.12)).multiply(tc)); }); im.castShadow = kind !== "lily" && kind !== "reed"; im.receiveShadow = true; im.frustumCulled = false; g.add(im);
      }
      if (any) { this.group.add(g); this.chunks.push({ g, s0 }); }
    }
  }

  update(cam, t, dt) {
    const U = this.u; U.uCam.value = cam; U.uTime.value = t; const f = cam - Math.floor(cam / this.cell) * this.cell; this.land.position.z = f;     // grid slides under the camera but its vertices stay glued to the world
    for (const c of this.chunks) { const z = cam - c.s0; c.g.visible = z > -80 && z - 45 < 18; c.g.position.z = z; }
  }
}
