/* surface.js — textured materials.
 *
 * rockMaterial(): the cave. Triplanar baked rock at two scales, silt settling
 *   on ledges and floors, riveted rusting plate on the wreck, encrusting
 *   growth, glowing polyps, water caustics and the sonar sweep.
 * detail(): gives any standard material the same baked relief in object space,
 *   so props share the rock's level of finish. */

import * as THREE from "three";
import { SONAR } from "../core/tuning.js";

const TRI = /* glsl */`
vec3 triW(vec3 n){ vec3 w = pow(abs(n), vec3(5.0)); return w / (w.x + w.y + w.z); }
// returns height in .w, tangent-plane perturbation (to add to the normal) in .xyz, cavity through ao
vec4 triN(sampler2D t, vec3 p, vec3 n, vec3 w, out float cav){
  vec4 x = texture2D(t, p.zy), y = texture2D(t, p.xz), z = texture2D(t, p.xy);
  cav = x.w*w.x + y.w*w.y + z.w*w.z;
  vec3 d = vec3(0.0, x.y-0.5, x.x-0.5)*w.x + vec3(y.x-0.5, 0.0, y.y-0.5)*w.y + vec3(z.x-0.5, z.y-0.5, 0.0)*w.z;
  return vec4(d*2.0, x.z*w.x + y.z*w.y + z.z*w.z);
}
vec4 triA(sampler2D t, vec3 p, vec3 w){ return texture2D(t, p.zy)*w.x + texture2D(t, p.xz)*w.y + texture2D(t, p.xy)*w.z; }
`;

export function rockMaterial(tex, { metal = false, fancy = true } = {}, shared) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: metal ? 0.6 : 0.18 });
  mat.shadowSide = THREE.FrontSide;
  mat.defines = { ...mat.defines, ...(metal ? { HAS_METAL: 1 } : {}), ...(fancy ? { FANCY: 1 } : {}) };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, { tRockN: { value: tex.rock.n }, tRockA: { value: tex.rock.a }, tSiltN: { value: tex.silt.n }, tSiltA: { value: tex.silt.a }, tMetN: { value: tex.metal.n }, tMetA: { value: tex.metal.a } });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aux;\nvarying vec4 vAux;\nvarying vec3 vWPos;\nvarying vec3 vWN;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAux = aux;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float uTime, uSonarR, uSonarA, uSonarRange, uCaustic; uniform vec3 uSonarO;
        uniform sampler2D tRockN, tRockA, tSiltN, tSiltA, tMetN, tMetA;
        varying vec4 vAux; varying vec3 vWPos, vWN;
        ${TRI}
        float hh(vec3 p){ p = fract(p*vec3(0.1031, 0.11369, 0.13787)); p += dot(p, p.yzx + 19.19); return fract((p.x+p.y)*p.z); }
        // glowing polyps: scattered points with a tiny hot core and soft halo
        vec2 polyps(vec3 p){ vec3 b = floor(p), f = fract(p); vec2 r = vec2(0.0);
          for(int k=0;k<2;k++) for(int j=0;j<2;j++) for(int i=0;i<2;i++){ vec3 c = vec3(i,j,k) + step(0.5, f) - 1.0; vec3 q = b + c; float a = hh(q);
            if (a < 0.45) continue; vec3 o = vec3(hh(q+3.1), hh(q+7.7), hh(q+11.3))*0.7 + 0.15; float d = length(c + o - f);
            r += vec2(exp(-d*d*(260.0 - a*170.0)), exp(-d*d*16.0)*0.10) * (0.55 + 0.45*sin(uTime*(0.6+a) + a*40.0 + q.x*0.3)); } return r; }
        float caus(vec2 p, float t){ mat2 m = mat2(1.6,1.2,-1.2,1.6); float c = 0.0; p *= 0.42; for(int i=0;i<3;i++){ vec2 q = p + vec2(t*0.35, -t*0.28) + sin(p.yx*1.7 + t*0.6)*0.45; c += 1.0 - abs(sin(q.x + sin(q.y))*0.5 + sin(q.y*1.1 + sin(q.x*1.3))*0.5); p = m*p*0.72 + 3.1; } return pow(c/3.0, 6.0)*2.4; }`)
      .replace("#include <color_fragment>", `
        vec3 wn0 = normalize(vWN); vec3 tw = triW(wn0); float cav, cav2;
        vec4 nA = triN(tRockN, vWPos*0.145, wn0, tw, cav);
        vec3 wn = wn0 + nA.xyz*1.05; float rh = nA.w;
        vec4 alb = triA(tRockA, vWPos*0.145, tw);
        #ifdef FANCY
          vec4 nB = triN(tRockN, vWPos.zxy*0.61 + 0.37, wn0.zxy, tw.zxy, cav2);
          wn += nB.yzx*0.85; cav *= mix(0.72, 1.06, cav2); rh = rh*0.75 + nB.w*0.25;
        #endif
        vec3 base = vColor * alb.rgb * 2.15; float rough = alb.a;
        // big soft colour variation so no two walls look alike
        vec3 big = texture2D(tRockA, vWPos.xz*0.011 + vWPos.y*0.006).rgb; base *= 0.62 + big*0.85;
        // silt settles where it is flat, deepest in the hollows
        float silt = smoothstep(0.52, 0.80, wn0.y + (0.5 - rh)*0.55 + (big.g - 0.45)*0.5) * (1.0 - vAux.z);
        if (silt > 0.002) {
          float sc; vec2 suv = vWPos.xz*0.12; vec4 sn = texture2D(tSiltN, suv); vec4 sa = texture2D(tSiltA, suv); sc = sn.w;
          vec3 swn = normalize(wn0*vec3(0.6,1.0,0.6) + vec3(sn.x-0.5, 0.0, sn.y-0.5)*1.5);
          wn = mix(normalize(wn), swn, silt); base = mix(base, (vColor*0.55 + 0.17)*sa.rgb*1.75, silt); rough = mix(rough, sa.a, silt); cav = mix(cav, sc, silt);
        }
        // encrusting growth: coralline crust and algae in patches, brighter toward the palette's glow
        float gr = vAux.w * smoothstep(0.30, 0.62, big.r*0.8 + rh*0.55 - 0.12) * (1.0 - silt*0.8);
        vec3 crust = mix(vec3(0.42, 0.14, 0.22), vec3(0.12, 0.34, 0.27), smoothstep(0.42, 0.6, big.b*1.2)); base = mix(base, crust*(0.45 + rh*1.1), gr*0.75); rough = mix(rough, 0.62, gr);
        #ifdef HAS_METAL
          float mt = smoothstep(0.35, 0.65, vAux.z);
          { float mc; vec4 mn = triN(tMetN, vWPos.yzx*0.13, wn0.yzx, tw.yzx, mc); vec4 ma = triA(tMetA, vWPos.yzx*0.13, tw.yzx);
            wn = mix(wn, wn0 + mn.zxy*1.1, mt); base = mix(base, ma.rgb*0.95*(1.0 - 0.45*smoothstep(0.3,0.9,wn0.y)*0.0), mt); rough = mix(rough, ma.a, mt); cav = mix(cav, mc, mt);
            float dust = smoothstep(0.35, 0.95, wn0.y + (0.5-mn.w)*0.5)*mt; base = mix(base, vec3(0.30,0.30,0.27)*(0.6+mn.w*0.6), dust*0.65); rough = mix(rough, 0.95, dust*0.8); }
        #endif
        wn = normalize(wn);
        diffuseColor.rgb = base * mix(0.55, 1.0, cav);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(rough, 0.18, 1.0);")
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = 0.0;
        #ifdef HAS_METAL
          metalnessFactor = mt * (1.0 - rough) * 0.8;
        #endif`)
      .replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);")
      .replace("#include <emissivemap_fragment>", `
        if (vAux.y > 0.02) {
          vec2 pl = polyps(vWPos*1.15);
          #ifdef FANCY
            pl += polyps(vWPos*2.7 + 5.0)*0.45;
          #endif
          float wave = 0.65 + 0.35*sin(uTime*0.9 - vWPos.x*0.16 - vWPos.z*0.12);
          vec3 gc = mix(vec3(0.10, 0.95, 0.78), vec3(0.42, 0.36, 1.0), smoothstep(0.38, 0.62, big.r));
          totalEmissiveRadiance += (gc*pl.x*5.0 + gc*gc*pl.y*2.2 + gc*0.012) * vAux.y * wave * (1.0 - silt*0.7);
        }
        if (uCaustic > 0.01) { float up = max(0.0, wn.y*0.8 + 0.2)*vAux.x; if (up > 0.02) totalEmissiveRadiance += diffuseColor.rgb * vec3(0.55, 0.95, 1.0) * caus(vWPos.xz + vWPos.y*0.35, uTime) * uCaustic * up * up; }`)
      .replace("#include <aomap_fragment>", `{ float a = vAux.x * mix(0.6, 1.0, cav);
        reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= a*a; reflectedLight.directDiffuse *= mix(0.55, 1.0, a); reflectedLight.directSpecular *= mix(0.3, 1.0, a); }`)
      .replace("#include <fog_fragment>", `
        if (uSonarA > 0.001) {
          float dS = distance(vWPos, uSonarO), e = (dS - uSonarR) / 1.5;
          float ring = exp(-e*e), trail = exp(-max(0.0, uSonarR - dS)*0.11) * step(dS, uSonarR);
          float inside = step(dS, uSonarR) * (1.0 - smoothstep(uSonarRange*0.4, uSonarRange, dS));
          float w = fwidth(vWPos.y*0.5) + 1e-4; float iso = 1.0 - smoothstep(0.0, 1.5, abs(fract(vWPos.y*0.5 - 0.5) - 0.5)/w);
          float rim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
          float fall = 1.0 - smoothstep(0.0, uSonarRange, dS);
          gl_FragColor.rgb += vec3(0.10, 0.62, 0.95) * uSonarA * fall * (ring*1.1 + trail*(0.10 + iso*0.55 + rim*0.4) + inside*(0.015 + iso*0.10 + rim*0.10));
        }
        #include <fog_fragment>`);
  };
  mat.customProgramCacheKey = () => "rock" + metal + fancy;
  return mat;
}

export const sharedUniforms = () => ({
  uTime: { value: 0 }, uSonarO: { value: new THREE.Vector3(0, -1e5, 0) }, uSonarR: { value: 0 }, uSonarA: { value: 0 }, uSonarRange: { value: SONAR.range }, uCaustic: { value: 0 },
});

let TEX = null;
export const setTextures = (t) => { TEX = t; };

/** wrap a MeshStandard/Physical material with baked relief, in object space */
export function detail(mat, kind, scale = 0.4, { bump = 0.8, colour = 0.8, rough = 0.6 } = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.tDN = { value: TEX[kind].n }; sh.uniforms.tDA = { value: TEX[kind].a };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vOP; varying vec3 vON;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vOP = position; vON = normal;
        #ifdef USE_INSTANCING
          vOP = position * length(instanceMatrix[0].xyz) + instanceMatrix[3].xyz*0.37;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nuniform sampler2D tDN, tDA; varying vec3 vOP, vON; ${TRI}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 dn0 = normalize(vON); vec3 dw = triW(dn0); float dcav; vec4 dN = triN(tDN, vOP*${scale.toFixed(3)}, dn0, dw, dcav); vec4 dA = triA(tDA, vOP*${scale.toFixed(3)}, dw);
        diffuseColor.rgb *= mix(vec3(1.0), dA.rgb*2.0, ${colour.toFixed(2)}) * mix(0.55, 1.0, dcav);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (dA.a - 0.7)*${rough.toFixed(2)}, 0.08, 1.0);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { // rotate the object-space perturbation into view space using the surface's own derivative frame
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), o0 = dFdx(vOP), o1 = dFdy(vOP);
          vec3 oN = cross(o0, o1), vN = cross(q0, q1); float ol = dot(oN, oN);
          if (ol > 1e-16) { vec3 d = dN.xyz; float a = dot(cross(d, o1), oN)/ol, b = dot(cross(o0, d), oN)/ol; normal = normalize(normal + (q0*a + q1*b)*${bump.toFixed(2)}); } }`);
  };
  const key = `d:${kind}:${scale}:${bump}:${colour}:${rough}:${prev && prev.toString().length || 0}`;
  mat.customProgramCacheKey = () => key;
  return mat;
}
