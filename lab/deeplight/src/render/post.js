/* post.js — the lens and the water between it and the scene.
 *
 *   scene (HDR, MSAA, depth)
 *     -> volumetric light: headlight beams ray-marched through the headlight's
 *        own shadow map, a key light from above, and halos around glowing things
 *     -> bloom (progressive down/up chain)
 *     -> grade: exposure, ACES, per-depth tint, lens dirt, aberration, grain
 *
 * Everything runs through one full-screen triangle; targets are resized in
 * place so adaptive resolution stays cheap. */

import * as THREE from "three";

export const MAX_GLOW = 8;
const VERT = "out vec2 vUv; void main(){ vUv = position.xy*0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const HEAD = "precision highp float; precision highp sampler3D; in vec2 vUv; out vec4 o;\n";

const VOL = HEAD + /* glsl */`
uniform sampler2D tDepth, tShadow; uniform sampler3D tNoise; uniform mat4 invVP, shadowM; uniform vec3 camP, camF; uniform float near, far, time, sigma, shadowOn, frame;
uniform vec3 hP, hD, hC; uniform vec2 hCos; uniform vec3 kP, kD, kC; uniform vec2 kCos; uniform vec3 fogC;
uniform vec4 gP[${MAX_GLOW}]; uniform vec3 gC[${MAX_GLOW}];
float unpackD(vec4 v){ return dot(v, vec4(255.0/256.0/(256.0*256.0*256.0), 255.0/256.0/(256.0*256.0), 255.0/256.0/256.0, 255.0/256.0)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// ray / single-sided cone interval
vec2 cone(vec3 ro, vec3 rd, vec3 p, vec3 d, float c, float tmax){
  vec3 q = ro - p; float a = dot(rd,d), b = dot(q,d), c2 = c*c;
  float A = a*a - c2, B = a*b - c2*dot(rd,q), C = b*b - c2*dot(q,q); float D = B*B - A*C;
  if (D < 0.0) return vec2(1.0, 0.0); D = sqrt(D); float t0 = (-B - D)/A, t1 = (-B + D)/A; if (t0 > t1) { float s = t0; t0 = t1; t1 = s; }
  bool f0 = b + a*t0 > 0.0, f1 = b + a*t1 > 0.0; vec2 r;
  if (A < 0.0) { if (!f0 || !f1) return vec2(1.0, 0.0); r = vec2(t0, t1); }          // ray crosses the cone sideways
  else if (f1 && f0) r = a > 0.0 ? vec2(t1, 1e4) : vec2(-1e4, t0);
  else if (f1) r = vec2(t1, 1e4); else if (f0) r = vec2(-1e4, t0); else return vec2(1.0, 0.0);
  return vec2(max(r.x, 0.0), min(r.y, tmax)); }
void main(){
  float z = texture(tDepth, vUv).x; vec4 w = invVP * vec4(vUv*2.0 - 1.0, z*2.0 - 1.0, 1.0); vec3 P = w.xyz/w.w;
  vec3 rd = P - camP; float tm = length(rd); rd /= tm; float lin = tm*dot(rd, camF); tm = min(tm, 130.0);
  float j = fract(ign(gl_FragCoord.xy) + frame*0.61803); vec3 L = vec3(0.0); vec3 S = sigma*vec3(1.55, 0.95, 0.85);
  // --- headlight beam, shadowed
  vec2 iv = cone(camP, rd, hP, hD, hCos.x, tm);
  if (iv.y > iv.x) { iv.y = min(iv.y, iv.x + 75.0); float n = float(STEPS), seg = iv.y - iv.x;
    for (int i=0;i<STEPS;i++) { float u = (float(i) + j)/n; float u2 = u*u; float t = iv.x + seg*u2; float dt = seg*(2.0*u)/n; vec3 q = camP + rd*t; vec3 l = q - hP; float d = length(l); float c = dot(l/d, hD);
      float hot = smoothstep(hCos.y, 1.0, c), edge = smoothstep(hCos.x, hCos.x + (1.0 - hCos.x)*0.55, c); float a = edge*0.16 + hot*hot*1.1;
      if (a < 0.002) continue;
      if (shadowOn > 0.5) { vec4 sc = shadowM*vec4(q, 1.0); sc.xyz /= sc.w; if (all(greaterThan(sc.xyz, vec3(0.0))) && all(lessThan(sc.xyz, vec3(1.0)))) a *= step(sc.z - 0.0008, unpackD(texture(tShadow, sc.xy))); }
      float m = texture(tNoise, q*0.045 + vec3(time*0.012, -time*0.02, time*0.009)).x * 0.75 + texture(tNoise, q*0.16 - vec3(0.0, time*0.03, 0.0)).x*0.55; m = 0.35 + 1.25*m*m;
      L += hC * a * m * dt * exp(-S*(t + d)) / (1.0 + d*d*0.0045) * (1.0 - exp(-d*0.8)); } }
  // --- key light falling from above, broken into shafts
  if (kC.x + kC.y + kC.z > 0.0) { iv = cone(camP, rd, kP, kD, kCos.x, tm);
    if (iv.y > iv.x) { float n = float(KSTEPS), seg = min(iv.y - iv.x, 90.0); vec3 kx = normalize(cross(kD, vec3(0.31, 0.2, 0.93))), ky = cross(kD, kx);
      for (int i=0;i<KSTEPS;i++) { float t = iv.x + seg*(float(i) + j)/n; vec3 q = camP + rd*t, l = q - kP; float d = length(l), c = dot(l/d, kD); float a = smoothstep(kCos.x, kCos.y, c);
        vec2 s = vec2(dot(l, kx), dot(l, ky))/(d*c + 0.001); float sh = texture(tNoise, vec3(s*1.5, time*0.013)).x*0.6 + texture(tNoise, vec3(s*4.2 + 0.3, time*0.022)).x*0.5; sh = smoothstep(0.42, 0.86, sh)*1.5 + 0.12;
        L += kC * a * sh * (seg/n) * exp(-S*(t*0.8 + d*0.45)) / (1.0 + d*d*0.0016); } } }
  // --- halos: exact in-scattering integral around small lamps
  for (int i=0;i<${MAX_GLOW};i++) { if (gP[i].w <= 0.0) continue; vec3 q = camP - gP[i].xyz; float b = dot(rd, q), c = dot(q, q), s = 1.0/sqrt(max(1e-3, c - b*b)); float l = s*(atan((tm + b)*s) - atan(b*s));
    L += gC[i] * l * gP[i].w * exp(-S*sqrt(c)); }
  o = vec4(max(L, vec3(0.0)), lin);
}`;

const BLUR = HEAD + /* glsl */`uniform sampler2D tex; uniform vec2 dir;
void main(){ vec4 c = texture(tex, vUv); vec3 s = c.rgb*0.30; float w = 0.30; for(int i=1;i<=3;i++){ float g = i==1?0.22:i==2?0.13:0.06; for(int k=-1;k<=1;k+=2){ vec4 q = texture(tex, vUv + dir*float(i*k)); float ww = g*exp(-abs(q.a - c.a)/(0.3 + c.a*0.06)); s += q.rgb*ww; w += ww; } } o = vec4(s/w, c.a); }`;
const COMP = HEAD + /* glsl */`uniform sampler2D tScene, tVol, tDepth; uniform vec2 volPx; uniform mat4 invVP; uniform vec3 camP, camF;
void main(){ vec3 s = texture(tScene, vUv).rgb; if (any(isnan(s)) || any(isinf(s))) s = vec3(0.0);
  float z = texture(tDepth, vUv).x; vec4 w = invVP*vec4(vUv*2.0-1.0, z*2.0-1.0, 1.0); float lin = dot(w.xyz/w.w - camP, camF);
  vec3 v = vec3(0.0); float t = 0.0; for(int i=0;i<4;i++){ vec2 off = (vec2(i&1, i>>1) - 0.5)*volPx; vec4 q = texture(tVol, vUv + off); float k = 1.0/(0.02 + abs(q.a - lin)/(1.0 + lin*0.05)); v += q.rgb*k; t += k; }
  o = vec4(min(s, vec3(60.0)) + v/t, 1.0); }`;
const DOWN = HEAD + /* glsl */`uniform sampler2D tex; uniform vec2 px; uniform float first;
vec3 T(vec2 u){ vec3 c = texture(tex, u).rgb; if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.55, 1.9, l) / (1.0 + l*0.10); } return c; }
void main(){ vec2 h = px; o = vec4(T(vUv)*0.25 + (T(vUv+h*vec2(1,1)) + T(vUv+h*vec2(-1,1)) + T(vUv+h*vec2(1,-1)) + T(vUv+h*vec2(-1,-1)))*0.125 + (T(vUv+h*vec2(2,0)) + T(vUv-h*vec2(2,0)) + T(vUv+h*vec2(0,2)) + T(vUv-h*vec2(0,2)))*0.0625, 1.0); }`;
const UP = HEAD + /* glsl */`uniform sampler2D tex, tex2; uniform vec2 px; uniform float k;
void main(){ vec2 h = px; vec3 c = texture(tex2, vUv).rgb*0.25; c += (texture(tex2, vUv+vec2(h.x,0)).rgb + texture(tex2, vUv-vec2(h.x,0)).rgb + texture(tex2, vUv+vec2(0,h.y)).rgb + texture(tex2, vUv-vec2(0,h.y)).rgb)*0.125;
  c += (texture(tex2, vUv+h).rgb + texture(tex2, vUv-h).rgb + texture(tex2, vUv+h*vec2(1,-1)).rgb + texture(tex2, vUv+h*vec2(-1,1)).rgb)*0.0625; o = vec4(texture(tex, vUv).rgb + c*k, 1.0); }`;
const FINAL = HEAD + /* glsl */`uniform sampler2D tex, tBloom; uniform float exposure, time, bloomK, grain, aberr, hurt; uniform vec3 tint; uniform vec2 res;
vec3 aces(vec3 v){ v = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777)*v; vec3 a = v*(v + 0.0245786) - 0.000090537, b = v*(0.983729*v + 0.4329510) + 0.238081; return clamp(mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602)*(a/b), 0.0, 1.0); }
float h(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
void main(){ vec2 d = vUv - 0.5; float r2 = dot(d, d); vec2 ca = d*r2*aberr; vec3 c;
  c.r = texture(tex, vUv - ca).r; c.g = texture(tex, vUv).g; c.b = texture(tex, vUv + ca).b;
  vec3 b = bloomK > 0.0 ? texture(tBloom, vUv).rgb : vec3(0.0); c += b*bloomK;
  c *= exposure*tint; c *= mix(1.0, 0.5, smoothstep(0.12, 0.75, r2*1.35));
  c = aces(c); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.12);
  c = mix(c, c*vec3(0.86, 0.98, 1.10), (1.0 - smoothstep(0.0, 0.35, l))*0.6);           // cool shadows
  c = mix(c*12.92, 1.055*pow(max(c, vec3(1e-5)), vec3(1.0/2.4)) - 0.055, step(0.0031308, c));
  c += (h(gl_FragCoord.xy + fract(time)*vec2(311.0, 173.0)) - 0.5)*(grain*(1.0 - l*0.7) + 1.0/255.0);
  o = vec4(c, 1.0); }`;

const mk = (frag, uniforms, defines = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: frag, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
const U = (v) => ({ value: v });

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad);
    this.exposure = 1.15; this.w = this.h = 2; this.frame = 0;
  }

  setQuality(q, noise) {
    this.dispose(); this.q = q;
    const hf = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const depth = new THREE.DepthTexture(2, 2); depth.type = THREE.UnsignedIntType;
    this.scene = new THREE.WebGLRenderTarget(2, 2, { ...hf, depthBuffer: true, samples: q.msaa, depthTexture: depth });
    this.comp = new THREE.WebGLRenderTarget(2, 2, hf);
    this.volA = new THREE.WebGLRenderTarget(2, 2, hf); this.volB = new THREE.WebGLRenderTarget(2, 2, hf);
    this.down = []; this.up = [];
    for (let i = 0; i < q.bloom; i++) { this.down.push(new THREE.WebGLRenderTarget(2, 2, hf)); this.up.push(new THREE.WebGLRenderTarget(2, 2, hf)); }
    const cam = { invVP: U(new THREE.Matrix4()), camP: U(new THREE.Vector3()), camF: U(new THREE.Vector3()) };
    this.mVol = mk(VOL, { tDepth: U(depth), tShadow: U(null), tNoise: U(noise), shadowM: U(new THREE.Matrix4()), near: U(0.1), far: U(400), time: U(0), sigma: U(0.02), shadowOn: U(0), frame: U(0), ...cam,
      hP: U(new THREE.Vector3()), hD: U(new THREE.Vector3(0, 0, -1)), hC: U(new THREE.Color()), hCos: U(new THREE.Vector2()), kP: U(new THREE.Vector3()), kD: U(new THREE.Vector3(0, -1, 0)), kC: U(new THREE.Color(0)), kCos: U(new THREE.Vector2()), fogC: U(new THREE.Color()),
      gP: U(Array.from({ length: MAX_GLOW }, () => new THREE.Vector4())), gC: U(Array.from({ length: MAX_GLOW }, () => new THREE.Vector3())) }, { STEPS: q.steps, KSTEPS: Math.round(q.steps * 0.75) });
    this.mBlur = mk(BLUR, { tex: U(null), dir: U(new THREE.Vector2()) });
    this.mComp = mk(COMP, { tScene: U(this.scene.texture), tVol: U(this.volA.texture), tDepth: U(depth), volPx: U(new THREE.Vector2()), ...cam });
    this.mDown = mk(DOWN, { tex: U(null), px: U(new THREE.Vector2()), first: U(0) });
    this.mUp = mk(UP, { tex: U(null), tex2: U(null), px: U(new THREE.Vector2()), k: U(1) });
    this.mFinal = mk(FINAL, { tex: U(this.comp.texture), tBloom: U(q.bloom ? this.up[0].texture : null), exposure: U(1), time: U(0), bloomK: U(q.bloom ? 0.5 : 0), grain: U(0.035), aberr: U(q.aberr), hurt: U(0), tint: U(new THREE.Color(1, 1, 1)), res: U(new THREE.Vector2()) });
    this.setSize(this.w, this.h);
  }

  setSize(w, h) {
    this.w = w = Math.max(2, w | 0); this.h = h = Math.max(2, h | 0);
    if (!this.scene) return;
    this.scene.setSize(w, h); this.comp.setSize(w, h);
    const vw = Math.max(2, Math.round(w / this.q.volDiv)), vh = Math.max(2, Math.round(h / this.q.volDiv));
    this.volA.setSize(vw, vh); this.volB.setSize(vw, vh); this.mComp.uniforms.volPx.value.set(1 / vw, 1 / vh);
    let a = w, b = h; for (let i = 0; i < this.down.length; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.down[i].setSize(a, b); this.up[i].setSize(a, b); }
  }

  _pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.sc, this.cam); }

  render(scene, cam, dt) {
    const r = this.r, v = this.mVol.uniforms;
    r.setRenderTarget(this.scene); r.render(scene, cam);
    const calls = r.info.render.calls, tris = r.info.render.triangles;
    v.invVP.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); v.camP.value.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(v.camF.value);
    const head = this.head;
    v.shadowOn.value = head && head.castShadow && head.shadow.map ? 1 : 0;
    if (v.shadowOn.value) { v.tShadow.value = head.shadow.map.texture; v.shadowM.value.copy(head.shadow.matrix); }
    this.frame = (this.frame + 1) % 64; v.frame.value = this.q.steps < 14 ? 0 : this.frame;
    this._pass(this.mVol, this.volA);
    const bl = this.mBlur.uniforms;
    bl.tex.value = this.volA.texture; bl.dir.value.set(1 / this.volA.width, 0); this._pass(this.mBlur, this.volB);
    bl.tex.value = this.volB.texture; bl.dir.value.set(0, 1 / this.volA.height); this._pass(this.mBlur, this.volA);
    this._pass(this.mComp, this.comp);
    const n = this.down.length;
    let src = this.comp;
    for (let i = 0; i < n; i++) { const u = this.mDown.uniforms; u.tex.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1; this._pass(this.mDown, this.down[i]); src = this.down[i]; }
    for (let i = n - 1, s = this.down[n - 1]; i >= 0; i--) { const u = this.mUp.uniforms; u.tex.value = this.down[i].texture; u.tex2.value = s?.texture; u.px.value.set(1 / s.width, 1 / s.height); u.k.value = i === n - 1 ? 0 : 0.85; this._pass(this.mUp, this.up[i]); s = this.up[i]; }
    const f = this.mFinal.uniforms; f.exposure.value = this.exposure; f.time.value = v.time.value; f.res.value.set(this.w, this.h);
    this._pass(this.mFinal, null);
    this.stats = { calls, tris };
  }

  dispose() {
    for (const t of [this.scene, this.comp, this.volA, this.volB, ...(this.down || []), ...(this.up || [])]) t?.dispose();
    this.scene?.depthTexture?.dispose();
    for (const m of [this.mVol, this.mBlur, this.mComp, this.mDown, this.mUp, this.mFinal]) m?.dispose();
  }
}
