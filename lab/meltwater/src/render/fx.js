/* fx.js — GPU particles, bolts, beams, debris and the living water surface. */
import * as THREE from "three";
import { bare } from "./scenery.js";

// ------------------------------------------------------------- particles ----
// One draw call per blend mode. A particle is written once; the shader moves it.
// kinds: 0 spark (stretched), 1 soft puff, 2 ring, 3 fire, 4 droplet, 5 flash, 6 star
const VS = /* glsl */`
attribute vec4 aP; attribute vec4 aV; attribute vec4 aC; attribute vec4 aS; uniform float uT, uCam; varying vec2 vU; varying vec4 vC; varying float vK, vA, vR;
void main(){ float age = uT - aP.w, life = aV.w, k = age/life; vK = aS.z; vA = k; vR = aS.w; vU = position.xy; vC = aC; if (age < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float kind = aS.z; float drag = kind < 0.5 ? 2.6 : kind > 3.5 && kind < 4.5 ? 0.7 : 1.9; float m = (1.0 - exp(-drag*age))/drag; vec3 p = vec3(aP.x, aP.y, 0.0); vec3 v = aV.xyz; float s0 = aP.z; p.x += v.x*m; p.y += v.y*m; float s = s0 + v.z*m; if (kind > 3.5 && kind < 4.5) p.y = max(0.05, aP.y + v.y*age - 11.0*age*age); if (kind > 0.5 && kind < 1.5) p.y += age*1.2;
  vec3 c = vec3(p.x, p.y, uCam - s); float sz = mix(aS.x, aS.y, sqrt(k)); vec3 X = vec3(1,0,0), Y = vec3(0,0,-1);
  if (kind < 0.5 || (kind > 3.5 && kind < 4.5)) { vec2 d = vec2(v.x, -v.z)*exp(-drag*age); float l = length(d); vec2 n = l > 0.01 ? d/l : vec2(0.0, 1.0); Y = vec3(n.x, 0.0, n.y)*(1.0 + min(9.0, l*(kind < 0.5 ? 0.16 : 0.05))); X = vec3(-n.y, 0.0, n.x); sz *= 1.0 - k*0.7; }
  else { float a = aS.w*6.283 + age*(aS.w - 0.5)*2.5; X = vec3(cos(a), 0.0, sin(a)); Y = vec3(-sin(a), 0.0, cos(a)); }
  gl_Position = projectionMatrix*viewMatrix*vec4(c + X*position.x*sz + Y*position.y*sz, 1.0); }`;
const FS = /* glsl */`
uniform sampler2D tN; uniform float uAdd; uniform vec3 uLight; varying vec2 vU; varying vec4 vC; varying float vK, vA, vR;
void main(){ float r = length(vU); if (r > 1.0) discard; float f = 1.0 - vA, a; vec3 c = vC.rgb;
  if (vK < 0.5) a = pow(1.0 - r, 1.6)*f; else if (vK < 1.5) { vec4 n = texture2D(tN, vU*0.22 + vR*7.0); a = smoothstep(1.0, 0.15, r + (n.x - 0.5)*0.9)*f*f; c *= mix(0.55, 1.15, n.y + (0.5 - vU.y)*0.35); c *= uLight; }
  else if (vK < 2.5) { a = exp(-pow((r - 0.88)*mix(9.0, 22.0, vA), 2.0))*f; } else if (vK < 3.5) { vec4 n = texture2D(tN, vU*0.30 + vR*5.0 + vA*0.05); float e = smoothstep(vA*1.15 - 0.2, vA*1.15 + 0.25, n.x*0.75 + (1.0 - r)*0.55); a = e*smoothstep(1.0, 0.5, r); c = mix(c*vec3(0.55, 0.10, 0.03), c, smoothstep(0.1, 0.75, e*f)); c = mix(c, c + 1.5, smoothstep(0.7, 1.0, f*(1.0 - r))); a *= smoothstep(0.0, 0.25, f); }
  else if (vK < 4.5) a = smoothstep(1.0, 0.4, r)*min(1.0, f*2.5); else if (vK < 5.5) a = pow(1.0 - r, 2.2)*f*f; else { vec2 q = abs(vU); a = (exp(-q.x*18.0)*exp(-q.y*2.2) + exp(-q.y*18.0)*exp(-q.x*2.2))*f; }
  a *= vC.a; gl_FragColor = uAdd > 0.5 ? vec4(c*a, 1.0) : vec4(c, a); }`;
class Pool {
  constructor(scene, n, add, tN) {
    this.n = n; this.i = 0; const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = {}; for (const k of ["aP", "aV", "aC", "aS"]) { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); this.a[k] = b; } for (let i = 0; i < n; i++) this.a.aP.array[i * 4 + 3] = -1e4; g.instanceCount = n;
    this.m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uT: { value: 0 }, uCam: { value: 0 }, tN: { value: tN }, uAdd: { value: add ? 1 : 0 }, uLight: { value: new THREE.Color(1, 1, 1) } } });
    const o = this.o = new THREE.Mesh(g, this.m); o.frustumCulled = false; o.renderOrder = add ? 8 : 6; scene.add(o); this.lo = n; this.hi = -1;
  }
  add(x, y, s, vx, vy, vs, life, r, g, b, a, s0, s1, kind, t) { const i = this.i; this.i = (i + 1) % this.n; const A = this.a, k = i * 4, R = Math.random(); A.aP.array.set([x, y, s, t], k); A.aV.array.set([vx, vy, vs, life], k); A.aC.array.set([r, g, b, a], k); A.aS.array.set([s0, s1, kind, R], k); this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); }
  flush(t, cam) { this.m.uniforms.uT.value = t; this.m.uniforms.uCam.value = cam; if (this.hi < 0) return; for (const k in this.a) { const b = this.a[k]; b.clearUpdateRanges?.(); b.addUpdateRange?.(this.lo * 4, (this.hi - this.lo + 1) * 4); b.needsUpdate = true; } this.lo = this.n; this.hi = -1; }
}

export class Fx {
  constructor(scene, noiseTex, q) {
    this.scene = scene; this.t = 0; this.k = q.parts; this.glow = new Pool(scene, 5000, true, noiseTex); this.soft = new Pool(scene, 1600, false, noiseTex); this._bolts(); this._debris(); this._weather(q); this.rings = []; this.arcs = []; this._lines();
  }
  _c(h) { return (this._cc ||= new THREE.Color()).set(h); }
  p(kind, x, y, s, o = {}) { const c = this._c(o.c ?? 0xffffff), k = o.k ?? 1; (o.soft ? this.soft : this.glow).add(x, y, s, o.vx || 0, o.vy || 0, o.vs || 0, o.life || 0.5, c.r * k, c.g * k, c.b * k, o.a ?? 1, o.s0 ?? 0.4, o.s1 ?? o.s0 ?? 0.4, kind, this.t); }
  sparks(x, y, s, n, c, sp = 14, o = {}) { n = Math.ceil(n * this.k); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = sp * (0.25 + Math.random()); this.p(0, x, y, s, { vx: Math.cos(a) * v, vy: Math.random() * sp * 0.4, vs: Math.sin(a) * v + (o.vs || 0), life: 0.25 + Math.random() * (o.life || 0.45), c, k: o.k || 4, s0: o.size || 0.16, s1: 0.05 }); } }
  splash(x, s, n, pw = 6, c = 0xe8fbff) { n = Math.ceil(n * this.k); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = pw * (0.3 + Math.random() * 0.8); this.p(4, x, 0.2, s, { vx: Math.cos(a) * v, vs: Math.sin(a) * v, vy: 4 + Math.random() * pw, life: 0.45 + Math.random() * 0.5, c, k: 0.95, a: 0.9, s0: 0.1 + Math.random() * 0.16, soft: true }); } }
  smoke(x, y, s, n, size, c = 0x40383a, o = {}) { n = Math.ceil(n * this.k); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = size * (0.4 + Math.random()); this.p(1, x + Math.cos(a) * size * 0.3, y, s + Math.sin(a) * size * 0.3, { vx: Math.cos(a) * v, vs: Math.sin(a) * v + (o.vs || 0), life: (o.life || 1.1) * (0.6 + Math.random() * 0.7), c, a: o.a ?? 0.7, s0: size * 0.5, s1: size * (1.3 + Math.random()), soft: true }); } }
  boom(x, y, s, r, o = {}) {
    const hot = o.c || 0xffa040, vs = o.vs || 0; this.p(5, x, y + 0.5, s, { life: 0.13, c: 0xffdca0, k: 1.9, s0: r * 2.1, s1: r * 1.3, vs }); this.p(2, x, y, s, { life: 0.45, c: hot, k: 2.4, s0: r * 0.4, s1: r * 2.4, vs });
    const n = Math.ceil((5 + r * 3) * this.k); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, d = Math.random() * r * 0.6; this.p(3, x + Math.cos(a) * d, y + Math.random() * r * 0.4, s + Math.sin(a) * d, { vx: Math.cos(a) * r * 2.2, vs: Math.sin(a) * r * 2.2 + vs, life: 0.4 + Math.random() * 0.45, c: hot, k: 1.7, s0: r * 0.4, s1: r * (0.8 + Math.random() * 0.5) }); }
    this.smoke(x, y + 0.6, s, 3 + r * 2, r * 0.75, 0x2c2628, { vs }); this.sparks(x, y, s, 12 + r * 9, hot, 10 + r * 6, { vs }); this.debris(x, y, s, Math.round(3 + r * 4), r, vs); if (!o.air) this.splash(x, s, 8 + r * 7, 4 + r * 1.6);
  }

  // ---------------------------------------------------------------- shots ----
  _bolts() {
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const mat = (enemy) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: enemy ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { uT: { value: 0 } }, vertexShader: "attribute vec3 aCol; attribute float aK; varying vec2 vU; varying vec3 vC; varying float vK; void main(){ vU = uv*2.0 - 1.0; vC = aCol; vK = aK; gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position, 1.0); }",
      fragmentShader: enemy ? "varying vec2 vU; varying vec3 vC; varying float vK; uniform float uT; void main(){ float r = length(vU); if (r > 1.0) discard; float pulse = 0.9 + 0.1*sin(uT*22.0); float core = smoothstep(0.32, 0.16, r), rim = smoothstep(0.70, 0.62, r); float halo = pow(1.0 - r, 1.6); vec3 c = mix(vC*1.35, vec3(1.9, 1.75, 1.6), core); float a = max(rim, halo*0.7); c = mix(vC*0.8, c, rim); if (r > 0.52 && r < 0.68) c = mix(c, vec3(0.05, 0.0, 0.03), 0.9); gl_FragColor = vec4(c*pulse, a); }"
        : "varying vec2 vU; varying vec3 vC; varying float vK; void main(){ float x = abs(vU.x), y = vU.y; float body = exp(-x*x*(vK > 0.5 ? 14.0 : 22.0))*smoothstep(-1.0, 0.55, y)*smoothstep(1.0, 0.72, y); float core = exp(-x*x*90.0)*smoothstep(-0.5, 0.6, y)*smoothstep(0.95, 0.75, y); gl_FragColor = vec4(vC*body*2.6 + vec3(core*5.0), 1.0); }" });
    const mk = (n, e) => { const m = new THREE.InstancedMesh(g.clone(), mat(e), n), c = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), k = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); m.geometry.setAttribute("aCol", c); m.geometry.setAttribute("aK", k); m.frustumCulled = false; m.renderOrder = e ? 12 : 9; m.count = 0; this.scene.add(m); return { m, c, k, n }; };
    this.mine = mk(420, false); this.theirs = mk(420, true); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(); this._u = new THREE.Vector3(0, 1, 0);
  }
  bolts(g) {
    const put = (P, i, x, y, z, a, w, l, c, k) => { this._q.setFromAxisAngle(this._u, a); this._m.compose(this._v.set(x, y, z), this._q, this._s.set(w, 1, l)); P.m.setMatrixAt(i, this._m); P.c.setXYZ(i, c[0], c[1], c[2]); P.k.setX(i, k); };
    const A = this.mine, B = this.theirs; let n = 0; const C = [[0.25, 0.95, 1], [0.35, 1, 0.75], [0.5, 0.75, 1], [1, 0.75, 0.3]]; for (const b of g.shots) { if (n >= A.n) break; const k = b.k === 3; put(A, n++, b.x, 1.1, -b.y, -Math.atan2(b.vx, b.vy), b.c ? 1.7 : k ? 0.9 : b.k === 1 ? 1.35 : 1.0, k ? 1.8 : 3.4, b.c ? [1.6, 0.8, 0.25] : C[b.k], b.k === 1 ? 1 : 0); } A.m.count = n;
    n = 0; for (const b of g.bullets) { if (n >= B.n) break; const s = b.r * 4.1 * Math.min(1, 0.4 + b.t * 6); put(B, n++, b.x, 1.5, -b.y, 0, s, s, b.k ? [1.0, 0.16, 0.62] : [1.0, 0.36, 0.08], 0); } B.m.count = n;
    for (const P of [A, B]) { P.m.instanceMatrix.needsUpdate = P.c.needsUpdate = P.k.needsUpdate = true; P.m.material.uniforms.uT.value = this.t; }
  }
  /** additive ribbons: gates, boss lasers, lightning */
  _lines() { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.translate(0, 0, -0.5); this.beamM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, tN: { value: this.glow.m.uniforms.tN.value } }, vertexShader: "attribute vec4 aB; varying vec2 vU; varying vec4 vB; varying float vL; void main(){ vU = uv; vB = aB; vL = length(instanceMatrix[2].xyz); gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position, 1.0); }",
      fragmentShader: "uniform float uT; uniform sampler2D tN; varying vec2 vU; varying vec4 vB; varying float vL; void main(){ float x = vU.x*2.0 - 1.0; float n = texture2D(tN, vec2(vU.y*vL*0.05 - uT*1.7, uT*0.7)).x - 0.5, n2 = texture2D(tN, vec2(vU.y*vL*0.14 + uT*2.3, 0.5 - uT)).y - 0.5; float w = vB.a; float c = exp(-pow((x + n*0.35*w)*9.0, 2.0)) + 0.6*exp(-pow((x + n2*0.9)*12.0, 2.0)); float h = exp(-x*x*5.0)*0.35; if (w < 0.5) gl_FragColor = vec4(vB.rgb*(exp(-x*x*160.0)*step(0.5, fract(vU.y*vL*0.5 - uT*3.0))*1.6 + h*0.15), 1.0); else gl_FragColor = vec4((vB.rgb*(c*2.4 + h) + vec3(exp(-x*x*180.0)*4.0))*smoothstep(1.0, 0.86, abs(x)), 1.0); }" });
    const m = this.beamI = new THREE.InstancedMesh(g, this.beamM, 40); this.beamA = new THREE.InstancedBufferAttribute(new Float32Array(160), 4); g.setAttribute("aB", this.beamA); m.frustumCulled = false; m.renderOrder = 10; m.count = 0; this.scene.add(m); this.nb = 0; }
  beam(x, z, x2, z2, w, c, on, y = 1.6) { if (this.nb >= 40) return; const dx = x2 - x, dz = z2 - z, L = Math.hypot(dx, dz); this._q.setFromAxisAngle(this._u, Math.atan2(-dx, -dz)); this._m.compose(this._v.set(x, y, z), this._q, this._s.set(w, 1, L)); this.beamI.setMatrixAt(this.nb, this._m); const q = this._c(c); this.beamA.setXYZW(this.nb, q.r, q.g, q.b, on); this.nb++; }

  // --------------------------------------------------------------- debris ----
  _debris() { const n = 260, g = new THREE.BoxGeometry(0.5, 0.14, 0.36); this.deb = new THREE.InstancedMesh(bare(g), new THREE.MeshStandardMaterial({ color: 0x8a8078, metalness: 0.6, roughness: 0.45 }), n); this.deb.frustumCulled = false; this.deb.castShadow = true; this.scene.add(this.deb); this.db = Array.from({ length: n }, () => ({ l: 0 })); this.di = 0; this.deb.count = 0; const c = new THREE.Color(); for (let i = 0; i < n; i++) this.deb.setColorAt(i, c.set(i % 3 ? (i % 2 ? 0x6a6e76 : 0x9aa0a8) : 0xd97a3c)); }
  debris(x, y, s, n, r, vs = 0) { n = Math.ceil(n * this.k); for (let i = 0; i < n; i++) { const d = this.db[this.di++ % this.db.length], a = Math.random() * 6.283, v = 4 + Math.random() * (7 + r * 3); Object.assign(d, { x, y: y + 0.5, s, vx: Math.cos(a) * v, vy: 6 + Math.random() * 11, vs: Math.sin(a) * v + vs, rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 22, wy: (Math.random() - 0.5) * 22, l: 1.6, z: (0.5 + Math.random() * 0.9) * (0.6 + r * 0.22), wet: false }); } }

  // -------------------------------------------------------------- weather ----
  _weather(q) { const n = q.weather, p = new Float32Array(n * 4); for (let i = 0; i < p.length; i++) p[i] = Math.random(); const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("aR", new THREE.InstancedBufferAttribute(p, 4)); g.instanceCount = n;
    this.wm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uCam: { value: 0 }, uFall: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector4() }, uSz: { value: new THREE.Vector2(0.1, 0.1) }, uMode: { value: 0 } },
      vertexShader: "attribute vec4 aR; uniform float uT, uCam, uMode; uniform vec3 uFall; uniform vec2 uSz; varying vec2 vU; varying float vF; void main(){ vU = position.xy; vec3 B = vec3(120.0, 26.0, 84.0); vec3 q = aR.xyz*B; float v = 0.7 + aR.w*0.6; q += uFall*uT*v; if (uMode < 0.5) { q.x += sin(uT*(0.6 + aR.w) + aR.x*40.0)*1.6; q.z += cos(uT*(0.5 + aR.y) + aR.z*40.0)*1.6; } q.z += uCam; q = mod(q, B) - vec3(60.0, 0.0, 70.0); vF = smoothstep(0.0, 3.0, q.y)*smoothstep(26.0, 20.0, q.y); vec3 dir = uMode > 0.5 ? normalize(vec3(uFall.x, uFall.y, uFall.z)) : vec3(0.0, 0.0, 1.0); vec3 side = uMode > 0.5 ? normalize(cross(dir, vec3(0.0, 1.0, 0.001))) : vec3(1.0, 0.0, 0.0); float s = 0.6 + aR.w*0.9; gl_Position = projectionMatrix*viewMatrix*vec4(q + side*position.x*uSz.x*s + dir*position.y*uSz.y*s, 1.0); }",
      fragmentShader: "uniform vec4 uC; varying vec2 vU; varying float vF; void main(){ float r = length(vU); if (r > 1.0) discard; gl_FragColor = vec4(uC.rgb, uC.a*(1.0 - r*r)*vF); }" });
    const m = this.weather = new THREE.Mesh(g, this.wm); m.frustumCulled = false; m.renderOrder = 11; this.scene.add(m); this.wn = n; }
  setWeather(k) { const W = { snow: [[1, -5, 5], [1, 1, 1, 0.85], [0.13, 0.13], 0, 1], leaf: [[3, -2, 2], [1.0, 0.72, 0.28, 0.8], [0.10, 0.16], 0, 0.22], motes: [[0.6, 0.4, 0.4], [1.4, 1.3, 0.8, 0.6], [0.07, 0.07], 0, 0.5], dust: [[9, -0.5, 2], [1.1, 0.8, 0.5, 0.4], [0.08, 0.08], 0, 0.6], rain: [[-9, -46, 10], [0.65, 0.8, 1.0, 0.34], [0.03, 1.5], 1, 1], drizzle: [[-3, -34, 5], [0.55, 0.75, 1.0, 0.24], [0.025, 0.9], 1, 0.6], ember: [[2, 3.5, 1], [6.0, 1.7, 0.35, 0.95], [0.09, 0.09], 0, 0.55], ash: [[2, -2.2, 3], [0.62, 0.56, 0.42, 0.7], [0.11, 0.08], 0, 0.6], spray: [[4, 0.6, 4], [1.3, 1.25, 1.1, 0.4], [0.06, 0.06], 0, 0.4] }[k]; const U = this.wm.uniforms; U.uFall.value.set(...W[0]); U.uC.value.set(...W[1]); U.uSz.value.set(...W[2]); U.uMode.value = W[3]; this.weather.geometry.instanceCount = Math.round(this.wn * W[4]); }

  update(dt, cam, onSplash) {
    this.t += dt; this.glow.flush(this.t, cam); this.soft.flush(this.t, cam); this.wm.uniforms.uT.value = this.t % 4000; this.wm.uniforms.uCam.value = cam; this.beamM.uniforms.uT.value = this.t % 100; this.beamI.count = this.nb; this.beamI.instanceMatrix.needsUpdate = this.beamA.needsUpdate = true; this.nb = 0;
    let n = 0; const e = (this._e ||= new THREE.Euler()); for (const d of this.db) { if (d.l <= 0) continue; d.l -= dt; d.vy -= 24 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.s += d.vs * dt; d.rx += d.wx * dt; d.ry += d.wy * dt; if (d.y < 0 && !d.wet) { d.wet = true; d.l = Math.min(d.l, 0.12); onSplash(d.x, d.s); } this._q.setFromEuler(e.set(d.rx, d.ry, 0)); this._m.compose(this._v.set(d.x, d.y, cam - d.s), this._q, this._s.setScalar(d.z * Math.min(1, d.l * 6))); this.deb.setMatrixAt(n++, this._m); } this.deb.count = n; this.deb.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------- the water surface ----
/** a small wave-equation solver that scrolls with the camera: wakes, splashes, shockwaves */
export class Ripples {
  constructor(renderer, size) {
    this.r = renderer; this.W = size; this.H = Math.round(size * 0.75); this.cell = 108 / size; const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.a = new THREE.WebGLRenderTarget(this.W, this.H, o); this.b = new THREE.WebGLRenderTarget(this.W, this.H, o); this.q = []; this.ox = -54; this.os = 0;
    this.m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, px: { value: new THREE.Vector2(1 / this.W, 1 / this.H) }, sh: { value: 0 }, org: { value: new THREE.Vector4() }, sp: { value: Array.from({ length: 20 }, () => new THREE.Vector4()) }, fo: { value: new Float32Array(20) }, n: { value: 0 } }, vertexShader: "varying vec2 u; void main(){ u = position.xy*0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `uniform sampler2D t; uniform vec2 px; uniform float sh, fo[20]; uniform vec4 org, sp[20]; uniform int n; varying vec2 u; void main(){ vec2 p = u + vec2(0.0, sh*px.y); vec4 c = p.y > 1.0 - px.y ? vec4(0.0) : texture2D(t, p); float l = texture2D(t, p - vec2(px.x,0.0)).x, r = texture2D(t, p + vec2(px.x,0.0)).x, d = texture2D(t, p - vec2(0.0,px.y)).x, e = texture2D(t, p + vec2(0.0,px.y)).x;
        float av = (l + r + d + e)*0.25; float v = c.y + (av - c.x)*0.92; v *= 0.985; float h = (c.x + v)*0.992; float f = c.z*0.982; f = mix(f, (texture2D(t, p + px).z + texture2D(t, p - px).z)*0.5, 0.10); vec2 w = org.xy + u*org.zw; for (int i = 0; i < 20; i++) { if (i >= n) break; vec2 q = w - sp[i].xy; float k = exp(-dot(q, q)/(sp[i].z*sp[i].z)); v += sp[i].w*k; f = max(f, fo[i]*k); } vec2 ed = min(u, 1.0 - u); float bd = smoothstep(0.0, 0.03, min(ed.x, ed.y)); gl_FragColor = vec4(clamp(h, -3.0, 3.0)*bd, clamp(v, -2.0, 2.0)*bd, clamp(f, 0.0, 1.6), 1.0); }` });
    this.s = new THREE.Scene(); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const k = new THREE.Mesh(g, this.m); k.frustumCulled = false; this.s.add(k); this.cam = new THREE.Camera(); this.acc = 0;
  }
  hit(x, s, r, pw, foam = 0) { if (this.q.length < 60) this.q.push([x, s, r, pw, foam]); }
  reset() { for (const t of [this.a, this.b]) { this.r.setRenderTarget(t); this.r.clear(); } this.r.setRenderTarget(null); this.os = null; }
  step(dt, cam, U) {
    const want = Math.floor((cam - 22) / this.cell) * this.cell; if (this.os === null) this.os = want; let first = Math.round((want - this.os) / this.cell); this.os = want; this.acc = Math.min(3, this.acc + dt * 90); let it = Math.floor(this.acc); this.acc -= it; if (first && !it) it = 1; const m = this.m.uniforms; m.org.value.set(this.ox, this.os, 108, this.H * this.cell);
    for (let i = 0; i < it; i++) { m.t.value = this.a.texture; m.sh.value = first; first = 0; const n = Math.min(20, this.q.length); for (let k = 0; k < n; k++) { const q = this.q.shift(); m.sp.value[k].set(q[0], q[1], q[2], q[3]); m.fo.value[k] = q[4]; } m.n.value = n; this.r.setRenderTarget(this.b); this.r.render(this.s, this.cam); [this.a, this.b] = [this.b, this.a]; }
    U.tSim.value = this.a.texture; U.uSim.value.copy(m.org.value); U.uSimPx.value.copy(m.px.value);
  }
}
