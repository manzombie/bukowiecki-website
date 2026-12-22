/* view.js — camera, light and staging. Reads the simulation, never writes to it. */
import * as THREE from "three";
import { clamp, lerp, smooth } from "../core/river.js";
import { VIEW } from "../core/game.js";
import { bakeTextures, heightNoise } from "./textures.js";
import { BIOMES } from "./biomes.js";
import { World } from "./world.js";
import { clock, wind, setNoise } from "./scenery.js";
import { Fx, Ripples } from "./fx.js";
import { Post } from "./post.js";
import { initMaterials, setRock, makePlayer, makeWing, part, makeFloe, makeDam, machineGlow } from "./actors.js";

export const QUALITY = {
  low:    { dprMax: 1,   dprMin: 0.55, cell: 0.9,  tex: 512,  props: 0.45, msaa: 2, bloom: 4, shadow: 1024, parts: 0.5, weather: 350,  sim: 256 },
  medium: { dprMax: 1.5, dprMin: 0.7,  cell: 0.55, tex: 1024, props: 0.8,  msaa: 4, bloom: 5, shadow: 2048, parts: 0.85, weather: 900, sim: 384 },
  high:   { dprMax: 2,   dprMin: 0.85, cell: 0.4,  tex: 1024, props: 1.1,  msaa: 4, bloom: 6, shadow: 3072, parts: 1.1, weather: 1500, sim: 512 },
};
const FOV = 30, TILT = 0.21, _v = new THREE.Vector3(), WHITE = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.45, 1.25) });
const faceTo = (dx, ds) => -Math.atan2(dx, ds);
const PART = { nipper: "nipper", wasp: "wasp", magpie: "magpie", buoy: "buoy", barge: "barge", gun: "gunbase", sawfish: "sawfish", lamprey: "lhead", pylon: "pylon", spinner: "spinner", carrier: "carrier", turret: "turret", laser: "laser", hatch: "hatch", bspin: "spinner", core: "corebody" };
const VIS = { nipper: 1.3, wasp: 1.35, magpie: 1.2, buoy: 1.12, sawfish: 1.15, pylon: 1.1, gun: 1.15 };
const LIFT = { turret: 3.7, laser: 3.7, hatch: 3.5, bspin: 1.6, core: 3.3 };

export class View {
  constructor(box, qualityName) {
    const canvas = this.canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) throw Object.assign(new Error("WebGL2 is not available"), { code: "nowebgl" });
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false }); r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; box.appendChild(canvas);
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; }); canvas.addEventListener("webglcontextrestored", () => { this.lost = false; });
    this.qn = QUALITY[qualityName] ? qualityName : "medium"; const q = this.q = QUALITY[this.qn]; this.dpr = Math.min(devicePixelRatio || 1, q.dprMax);
    this.tex = bakeTextures(r, ["rock", "metal", "grass", "snow", "sand", "crust", "city", "water"], q.tex); this.noise = heightNoise(); initMaterials(this.tex); setRock(this.tex.rock); setNoise(this.noise.tex);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(FOV, 1, 4, 320);
    this.world = new World(this.scene, this.tex, this.noise, q); this.fx = new Fx(this.scene, this.noise.tex, q); this.rip = new Ripples(r, q.sim); this.post = new Post(r); this.post.setQuality(q);
    this._lights(); this._mist(); this._wave();
    this.player = makePlayer(); this.scene.add(this.player); this.wings = [makeWing(), makeWing()]; this.wings.forEach((w) => { w.visible = false; this.scene.add(w); });
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(3.1, 32, 20), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: "varying vec3 n, v; varying vec3 p; void main(){ p = position; vec4 q = modelViewMatrix*vec4(position, 1.0); n = normalMatrix*normal; v = -q.xyz; gl_Position = projectionMatrix*q; }", fragmentShader: "uniform float k, t; varying vec3 n, v, p; void main(){ float f = pow(1.0 - abs(dot(normalize(n), normalize(v))), 2.5); float h = 0.6 + 0.4*sin(p.z*5.0 + t*6.0); gl_FragColor = vec4(vec3(0.25, 0.8, 1.0)*f*h*k*1.6, 1.0); }" })); this.scene.add(this.shield);
    this.dyn = new THREE.Group(); this.scene.add(this.dyn); this.objs = new Map(); this.free = {}; this.shake = 0; this.t = 0; this.camX = 0; this.zoom = 1; this.flashK = 0; this.rings = []; this.bolt = 0; this.nextBolt = 5; this.hurtK = 0; this.fade = 0;
    this.resize();
  }

  _lights() {
    const s = this.sun = new THREE.DirectionalLight(0xffffff, 3); s.castShadow = true; const c = s.shadow.camera; c.left = -64; c.right = 64; c.top = 46; c.bottom = -46; c.near = 10; c.far = 220; s.shadow.mapSize.set(this.q.shadow, this.q.shadow); s.shadow.bias = -0.0008; s.shadow.normalBias = 0.12; this.scene.add(s, s.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.scene.add(this.hemi);
    this.lamp = new THREE.PointLight(0x7fe4ff, 0, 30, 1.4); this.scene.add(this.lamp);
    this.pool = Array.from({ length: this.qn === "low" ? 2 : 4 }, () => { const l = new THREE.PointLight(0xffa050, 0, 40, 1.5); l.userData = { k: 0, life: 1, t: 1, s: 0 }; this.scene.add(l); return l; });
  }
  light(x, y, s, c, k, life = 0.4) { const l = this.pool.reduce((a, b) => (a.intensity < b.intensity ? a : b)); l.color.set(c); l.position.set(x, y, 0); Object.assign(l.userData, { k, life, t: 0, s }); l.intensity = k; }
  _mist() {
    const g = new THREE.PlaneGeometry(160, 110); g.rotateX(-Math.PI / 2); this.mistM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tHN: { value: this.noise.tex }, c: { value: new THREE.Color() }, a: { value: 0 }, t: { value: 0 }, cam: { value: 0 } }, vertexShader: "varying vec2 p; varying vec2 q; uniform float cam; void main(){ q = position.xz; p = vec2(position.x, cam - position.z); gl_Position = projectionMatrix*viewMatrix*vec4(position.x, 11.0, position.z - 28.0, 1.0); }",
      fragmentShader: "uniform sampler2D tHN; uniform vec3 c; uniform float a, t; varying vec2 p, q; void main(){ float n = texture2D(tHN, p*0.009 + t*vec2(0.006, 0.002)).x*0.6 + texture2D(tHN, p*0.026 - t*vec2(0.008, 0.004)).y*0.4; float edge = smoothstep(18.0, 60.0, abs(q.x))*0.35 + smoothstep(-8.0, -52.0, q.y)*0.30; gl_FragColor = vec4(c, clamp(smoothstep(0.42, 0.82, n)*a*2.2 + edge*a*2.0, 0.0, 0.7)); }" });
    this.mist = new THREE.Mesh(g, this.mistM); this.mist.frustumCulled = false; this.mist.renderOrder = 5; this.scene.add(this.mist);
  }
  _wave() {
    const g = new THREE.PlaneGeometry(1, 1, 90, 14); this.waveM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, z: { value: 0 }, x: { value: 0 }, k: { value: 0 }, tHN: { value: this.noise.tex } },
      vertexShader: "uniform float t, z, x, k; varying vec2 u; void main(){ u = uv; float a = (uv.x - 0.5)*2.0; float b = uv.y; float w = 34.0; float h = sin(b*3.1416)*(4.6 + sin(a*9.0 + t*8.0)*0.6)*k*(1.0 - a*a*0.45); vec3 p = vec3(x + a*w, 0.15 + h, z + a*a*9.0 + (b - 0.35)*9.0); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.0); }",
      fragmentShader: "uniform sampler2D tHN; uniform float t, k; varying vec2 u; void main(){ float n = texture2D(tHN, u*vec2(5.0, 0.7) + vec2(0.0, t*0.9)).x, m = texture2D(tHN, u*vec2(11.0, 1.4) + vec2(t*0.1, t*1.5)).y; float crest = smoothstep(0.42, 0.16, u.y + (n - 0.5)*0.25)*smoothstep(0.0, 0.06, u.y); float body = smoothstep(1.0, 0.25, u.y); vec3 c = mix(vec3(0.02, 0.45, 0.75), vec3(0.25, 1.1, 1.3), pow(m, 2.0)) + vec3(0.9, 1.5, 1.7)*crest*(0.5 + n); float e = smoothstep(0.0, 0.12, u.x)*smoothstep(1.0, 0.88, u.x); gl_FragColor = vec4(c, (body*0.62 + crest*0.7)*e*k*(0.55 + n*0.7)); }" });
    this.waveO = new THREE.Mesh(g, this.waveM); this.waveO.frustumCulled = false; this.waveO.renderOrder = 7; this.waveO.visible = false; this.scene.add(this.waveO);
  }

  _env(B) {
    const s = new THREE.Scene(), night = B.night || 0, sun = new THREE.Vector3(...B.sunDir).normalize(), sky = new THREE.Color(B.sky), gnd = new THREE.Color(B.gnd), sc = new THREE.Color(B.sun);
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: sky }, b: { value: gnd }, c: { value: sc }, d: { value: sun }, n: { value: night } }, vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }", fragmentShader: "uniform vec3 a, b, c, d; uniform float n; varying vec3 p; void main(){ vec3 q = normalize(p); float u = q.y; vec3 k = mix(b*0.5, a*mix(0.9, 0.35, n), smoothstep(-0.1, 0.25, u)); k = mix(k, a*mix(0.55, 0.18, n), smoothstep(0.3, 1.0, u)); float f = max(0.0, dot(q, d)); k += c*(pow(f, 60.0)*9.0 + pow(f, 6.0)*0.5)*(1.0 - n*0.7); k += vec3(1.0)*smoothstep(0.35, 0.9, sin(q.x*7.0 + q.z*3.0)*sin(q.z*6.0 - q.x*2.0))*0.35*step(0.1, u)*(1.0 - n*0.8); gl_FragColor = vec4(k, 1.0); }" })));
    if (night > 0.4) for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.6, 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color([0x36e0ff, 0xff2f9a, 0xffa040][i % 3]).multiplyScalar(5 * night) })); m.position.set(Math.cos(i * 0.628) * 14, 4 + (i % 3) * 2, Math.sin(i * 0.628) * 14); m.lookAt(0, 0, 0); s.add(m); }
    const g = new THREE.PMREMGenerator(this.renderer), t = g.fromScene(s, 0.02); g.dispose(); this.envRT?.dispose(); this.envRT = t; this.scene.environment = t.texture;
  }

  // ------------------------------------------------------------------ level ----
  load(game) {
    const B = this.B = BIOMES[game.spec.id]; this.game = game; for (const [, o] of this.objs) this.dyn.remove(o); this.objs.clear(); this.free = {}; this._env(B);
    this.world.load(game.river, game.spec, B); this.fx.setWeather(B.weather); this.rip.reset();
    this.sun.color.setHex(B.sun); this.sunI = B.sunI; this.sun.intensity = B.sunI; this.hemi.color.setHex(B.sky); this.hemi.groundColor.setHex(B.gnd); this.hemi.intensity = B.amb; this.mistM.uniforms.c.value.setHex(B.fog); this.mistM.uniforms.a.value = B.mist; this.fx.soft.m.uniforms.uLight.value.setHex(B.fog).lerp(new THREE.Color(1, 1, 1), 0.5).multiplyScalar(B.night ? 0.55 : 1.05);
    wind.value = B.weather === "rain" ? 3 : 1; this.lampK = (B.night || 0) * 170; machineGlow(B.night || 0);
    if (this.dam) { this.scene.remove(this.dam); this.dam.traverse((o) => o.geometry?.dispose()); } this.dam = makeDam(B); this.scene.add(this.dam); this.burst = false; this.player.visible = true; this.zoom = 1; this.fx.db.forEach((d) => (d.l = 0)); this.camX = 0; this.wk = 0;
  }
  /** draw one of everything behind the loader so nothing hitches when it first appears */
  prewarm(g) { const all = new THREE.Group(); [...Object.values(PART), "gunhead", "rotor", "lseg", "corelid", "coreeye", "spring", "shard", "core", "heart"].forEach((k, i) => { const o = part(k); o.position.set((i % 9 - 4) * 8, 0, -8 - (i / 9 | 0) * 10); all.add(o); }); this.scene.add(all); this.render(g, 0.016, 0.016); this.scene.remove(all); }
  setQuality(n) { if (!QUALITY[n]) return; this.qn = n; const q = this.q = QUALITY[n]; this.dpr = Math.min(devicePixelRatio || 1, q.dprMax); this.world.q = q; if (this.world.cell !== q.cell) { this.world.land.geometry.dispose(); this.world.cell = q.cell; this.world.land.geometry = this.world._grid(q.cell); } this.fx.k = q.parts; const s = this.sun.shadow; s.mapSize.set(q.shadow, q.shadow); s.map?.dispose(); s.map = null; this.post.setQuality(q); this.lite = false; this.resize(); }
  resize() { const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), c = this.camera; c.aspect = w / h; c.updateProjectionMatrix(); this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h); this.post.setSize(this.canvas.width, this.canvas.height); this.H = Math.max(55, Math.min(68, 31 / c.aspect)); this.narrow = clamp((58 - this.H * c.aspect) / 24, 0, 1); }
  adapt(ms) {
    this._ft = (this._ft ?? 16) * 0.93 + Math.min(100, ms) * 0.07; if ((this._at = (this._at || 0) + ms) < 1200) return; this._at = 0; const q = this.q, max = Math.min(devicePixelRatio || 1, q.dprMax); let d = this.dpr;
    if (d <= q.dprMin + 0.01 && this._ft > 22 && !this.lite) { if ((this._sl = (this._sl || 0) + 1) > 2) { this.lite = true; this.fx.k = 0.5; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.post.setQuality({ ...q, msaa: 0, bloom: 4 }); this.world.land.geometry.dispose(); this.world.cell = 0.9; this.world.land.geometry = this.world._grid(0.9); this.resize(); } return; } this._sl = 0;
    if (this._ft > 18.8 && d > q.dprMin) { d = Math.max(q.dprMin, d - (this._ft > 26 ? 0.25 : 0.1)); this._ok = -8; } else if (this._ft < 17.4 && d < max && (this._ok = (this._ok || 0) + 1) > 4) { d = Math.min(max, d + 0.05); this._ok = 0; } if (Math.abs(d - this.dpr) > 0.01) { this.dpr = d; this.resize(); }
  }

  // ----------------------------------------------------------------- actors ----
  _get(kind, make) { const f = (this.free[kind] ||= []), o = f.pop() || make(); o.visible = true; o.userData.kind = kind; this.dyn.add(o); return o; }
  _make(e) {
    if (e.type === "floe") return this._get("floe" + (e.id & 3), () => makeFloe(this.B.floe, e.id & 3));
    return this._get(e.type, () => { const g = new THREE.Group(), b = part(PART[e.type]); g.add(b); g.userData = { b };
      if (e.type === "gun") { g.userData.h = part("gunhead"); g.add(g.userData.h); }
      if (e.type === "wasp") { g.userData.h = part("rotor"); g.add(g.userData.h); }
      if (e.type === "lamprey") { g.userData.seg = Array.from({ length: 12 }, () => { const s = part("lseg"); g.add(s); return s; }); }
      if (e.type === "bspin") b.scale.setScalar(1.15);
      if (e.type === "core") { const eye = part("coreeye"), lid = part("corelid"); lid.position.y = 2.75; eye.scale.setScalar(1.15); g.add(eye, lid); Object.assign(g.userData, { eye, lid }); }
      if (e.boss && e.type !== "core") { const p = new THREE.Mesh((this._pier ||= new THREE.CylinderGeometry(2.2, 2.7, 5, 10)), b.children[0].material); p.position.y = -2.4; p.castShadow = true; g.add(p); }
      return g; });
  }
  _white(o, on) { if (!!o.userData.w === on) return; o.userData.w = on; o.traverse((m) => { if (!m.isMesh) return; if (on) { m.userData.m = m.material; m.material = WHITE; } else if (m.userData.m) m.material = m.userData.m; }); }
  _drop(id) { const o = this.objs.get(id); if (!o) return; this._white(o, false); this.dyn.remove(o); this.objs.delete(id); (this.free[o.userData.kind] ||= []).push(o); }

  _enemies(g, dt, t) {
    const cam = g.cam, seen = this._seen ||= new Set(); seen.clear();
    for (const e of g.enemies) {
      seen.add(e.id); let o = this.objs.get(e.id); if (!o) { o = this._make(e); this.objs.set(e.id, o); if (!e.boss) o.scale.setScalar(1); }
      const u = o.userData, z = cam - e.s, bob = Math.sin(t * 2.1 + e.id) * 0.12; o.position.set(e.x, e.fly && !e.boss ? Math.sin(t * 3 + e.id) * 0.15 : bob, z); o.rotation.set(0, 0, 0); this._white(o, e.flash > 0.6 && Math.sin(t * 60 + e.id) > 0.45); o.scale.setScalar(VIS[e.type] || 1);
      if (o.visible = z > -78) switch (e.type) {
        case "nipper": o.rotation.set(Math.sin(t * 5 + e.id) * 0.06, e.dir * 0.35, -e.dir * 0.14 + Math.sin(t * 7 + e.id) * 0.05); if (Math.random() < dt * 9) this.rip.hit(e.x, e.s, 1.1, 0.22, 0.45); break;
        case "wasp": o.rotation.set(clamp((e.vy || 0) * 0.012, -0.4, 0.4), Math.PI + clamp((e.vx || 0) * 0.02, -0.5, 0.5), clamp(-(e.vx || 0) * 0.02, -0.5, 0.5)); u.h.rotation.y = t * 34 + e.id; break;
        case "magpie": { const vx = Math.cos(t * 1.15) * e.side; o.rotation.set(0, -vx * 0.35, -vx * 0.5 + Math.sin(t * 9) * 0.10); if (Math.random() < dt * 24) this.fx.p(6, e.x + (Math.random() - 0.5) * 3, 2.6, e.s + (Math.random() - 0.5) * 3, { vs: g.speed, life: 0.6, c: 0xffd070, k: 3, s0: 0.7, s1: 0.1 }); break; }
        case "buoy": { o.rotation.y = t * 0.6 + e.id; o.scale.setScalar(e.arm ? 1.12 + 0.18 * Math.abs(Math.sin(e.arm * e.arm * 34)) : 1.12); if (e.arm) this._white(o, Math.sin(e.arm * e.arm * 60) > 0.55); break; }
        case "barge": o.rotation.set(0, 0, bob * 0.2); if (Math.random() < dt * 14) this.rip.hit(e.x + (Math.random() - 0.5) * 3, e.s - 4, 1.6, 0.2, 0.8); if (Math.random() < dt * 6) this.fx.smoke(e.x, 3, e.s + 3, 1, 0.8, 0x3a3434, { a: 0.5, life: 1.6 }); break;
        case "gun": o.position.y = this.world.height(e.x, e.s) - 0.1; u.h.rotation.y = -(e.a ?? Math.PI); u.h.position.y = 0.55; break;
        case "sawfish": { o.rotation.y = Math.PI + (e.vx || 0) * -0.05 + (e.mode === 1 ? Math.sin(t * 60) * 0.07 : Math.sin(t * 16) * 0.07); o.position.y = e.mode === 0 ? -0.35 : 0.05; if (e.mode === 1 && Math.random() < dt * 30) this.fx.splash(e.x, e.s, 2, 3); if (e.mode === 2) { this.rip.hit(e.x, e.s, 0.9, 0.16, 0.9); if (Math.random() < dt * 40) this.fx.splash(e.x, e.s + 1.5, 2, 4); } break; }
        case "lamprey": { const T = e.trail, n = T[Math.min(6, T.length - 1)]; u.b.rotation.y = faceTo(e.x - n[0], e.s - n[1]); u.seg.forEach((s, i) => { const k = i + 1, q = T[Math.min(T.length - 1, k * 8)], w = T[Math.min(T.length - 1, k * 8 + 4)]; s.visible = k < e.n; if (!s.visible) return; s.position.set(q[0] - e.x, Math.sin(t * 5 - k * 0.8) * 0.28 - k * 0.02 - bob, e.s - q[1]); s.rotation.y = faceTo(q[0] - w[0], q[1] - w[1]); s.scale.setScalar(1.12 - k / e.n * 0.55); }); if (Math.random() < dt * 20) this.rip.hit(e.x, e.s, 1.4, 0.25, 0.6); break; }
        case "pylon": o.rotation.y = t; break;
        case "spinner": o.rotation.y = -e.a * 2.2; break;
        case "bspin": o.position.y = LIFT.bspin; u.b.rotation.y = -e.a * 2; break;
        case "carrier": o.rotation.z = Math.sin(t * 0.7) * 0.06; if (Math.random() < dt * 30) this.fx.p(1, e.x + (Math.random() < 0.5 ? -2.6 : 2.6), 2, e.s, { vs: g.speed, life: 0.5, c: 0x3a3030, a: 0.4, s0: 0.5, s1: 1.4, soft: true }); break;
        case "turret": o.position.y = LIFT.turret; o.rotation.y = -(e.a ?? Math.PI); break;
        case "laser": { o.position.y = LIFT.laser; const a = e.la ?? Math.PI; o.rotation.y = -a; if (e.lz > 0) { const x = Math.sin(a), k = Math.cos(a), L = 75; this.fx.beam(e.x + x * 2, z - k * 2, e.x + x * L, z - k * L, e.lz === 2 ? 3.2 : 1.6, 0xff3a78, e.lz === 2 ? 1 : 0.2, 4.2); if (e.lz === 2) { this.fx.p(5, e.x + x * 2.4, 5, e.s + k * 2.4, { life: 0.08, c: 0xff6a90, k: 3, s0: 2.6 }); if (Math.random() < dt * 30) { const d = 8 + Math.random() * 34; this.fx.splash(e.x + x * d, e.s + k * d, 2, 5, 0xffd0dc); this.rip.hit(e.x + x * d, e.s + k * d, 1, 0.5, 0.8); } } } break; }
        case "hatch": o.position.y = LIFT.hatch; u.b.scale.setScalar(1 + (e.open || 0) * 0.10 * Math.abs(Math.sin(t * 20))); break;
        case "core": { o.position.y = LIFT.core; const op = u.op = lerp(u.op || 0, e.locked ? 0 : 1, Math.min(1, dt * 2.5)); u.lid.scale.set(1 + op * 0.55, 1, 1 + op * 0.55); u.lid.rotation.y = op * 1.2; u.lid.position.y = 2.75 - op * 1.9; u.eye.rotation.y = t * 0.7; u.eye.scale.setScalar(1.15 + op * 0.08 * Math.sin(t * 9)); break; }
        case "floe": o.position.y = bob * 1.3 - 0.05; o.rotation.set(Math.sin(t + e.id) * 0.06, e.rot, Math.cos(t * 0.8 + e.id) * 0.06); o.scale.setScalar(e.r); break;
      }
    }
    for (const [id] of this.objs) if (typeof id === "number" && !seen.has(id)) this._drop(id);
    // everything else keyed by a string
    const put = (key, kind, make, f) => { seen.add(key); let o = this.objs.get(key); if (!o) { o = this._get(kind, make); this.objs.set(key, o); } f(o); };
    for (const w of g.springs) put("w" + w.id, "spring", () => part("spring"), (o) => { const k = clamp(w.left / 60, 0, 1); o.position.set(w.x, 0.05 + Math.sin(t * 1.6 + w.id) * 0.06, cam - w.s); o.rotation.y = t * 0.35 + w.id; o.scale.setScalar((0.55 + 0.75 * k) * (1 + 0.04 * Math.sin(t * 4 + w.id))); this._white(o, w.flash > 0.6); if (k > 0.02 && o.position.z > -72) { if (Math.random() < dt * 26 * this.fx.k) { const a = Math.random() * 6.28, d = Math.random() * 2.6; this.fx.p(0, w.x + Math.cos(a) * d, 0.3, w.s + Math.sin(a) * d, { vy: 6 + Math.random() * 5, vs: 0.4, life: 0.9, c: 0x55f0ff, k: 3, s0: 0.16, s1: 0.04 }); } if (Math.random() < dt * 1.8) { this.fx.p(2, w.x, 0.15, w.s, { life: 1.3, c: 0x3fe0ff, k: 1.1, s0: 1, s1: 5.2 }); this.rip.hit(w.x, w.s, 1.6, 0.35, 0); } } });
    for (const k of g.picks) put("k" + k.id, "pick-" + k.k, () => part(k.k), (o) => { o.position.set(k.x, k.k === "shard" ? 0.2 : 0.6 + Math.sin(t * 4) * 0.2, cam - k.s); o.rotation.set(0, t * 4 + k.id, 0); if (k.k !== "shard") { o.scale.setScalar(1.15); if (Math.random() < dt * 20) this.fx.p(6, k.x + (Math.random() - 0.5) * 2, 1.6, k.s + (Math.random() - 0.5) * 2, { life: 0.5, c: k.k === "core" ? 0xffb050 : 0x70ffa0, k: 3, s0: 0.8, s1: 0.1 }); } });
    for (const [id] of this.objs) if (typeof id === "string" && !seen.has(id)) this._drop(id);
    for (const l of g.links) if (l.a.s < cam + 70) { const z = cam - l.a.s; if (l.on) { this.fx.beam(l.a.x, z, l.b.x, z, 2.4, 0xff2f8a, 1, 2.9); if (Math.random() < dt * 20) this.fx.sparks(Math.random() < 0.5 ? l.a.x : l.b.x, 3, l.a.s, 2, 0xff60a0, 7); } else this.fx.beam(l.a.x, z, l.b.x, z, 1.2, 0xff5a90, l.warn && Math.sin(t * 50) > 0 ? 0.45 : 0.1, 2.9); }
  }

  _player(g, dt, t) {
    const p = g.p, o = this.player, z = -p.y, alive = g.state !== "dead"; o.visible = alive && !(p.inv > 0 && p.inv < 50 && g.state !== "burst" && Math.sin(t * 38) < -0.25);
    o.position.set(p.x, 0.15 + Math.sin(t * 3) * 0.07, z); o.rotation.set(-0.03 + p.vy * 0.003, -p.bank * 0.24, -p.bank * 0.48); this.lamp.position.set(p.x, 7, z - 5); this.lamp.intensity = alive ? this.lampK : 0;
    this.shield.visible = alive && (p.shield > 0 || p.inv > 1.75); this.shield.position.copy(o.position); this.shield.material.uniforms.k.value = 1; this.shield.material.uniforms.t.value = t;
    this.wings.forEach((w, i) => { w.visible = alive && i < g.P("wing"); if (w.visible) { w.position.x += (p.x + (i ? 3.4 : -3.4) - w.position.x) * Math.min(1, dt * 14); w.position.y = 0.5 + Math.sin(t * 4 + i * 2) * 0.2; w.position.z = z + 1.2; w.rotation.z = -p.bank * 0.6; } });
    if (!alive) return; const s = g.ps, thr = clamp(g.speed / g.spec.speed, 0.4, 2), low = p.charge <= 0;
    this.rip.hit(p.x, s - 1.4, 0.9, 0.10 * thr, 0.95); for (const k of [-2, 2]) if ((this.wk = (this.wk + 1) % 4) < 3) this.rip.hit(p.x + k, s - 0.9, 0.55, 0.05, 0.75);
    const n = dt * 70 * this.fx.k * thr; for (let i = 0; i < n; i++) if (i + 1 < n || Math.random() < n % 1) { const k = (Math.random() - 0.5) * 0.3; if (!low || Math.random() < 0.3) this.fx.p(0, p.x + k, 0.9, s - 2.6, { vx: (Math.random() - 0.5) * 2 + p.vx * 0.2, vs: g.speed - 15 - Math.random() * 14, life: 0.16 + Math.random() * 0.12, c: g.state === "burst" ? 0xffffff : 0x4fe6ff, k: 4.5, s0: 0.32, s1: 0.1 }); }
    if (Math.random() < dt * 34 * thr) this.fx.p(4, p.x + (Math.random() < 0.5 ? -2.2 : 2.2), 0.3, s - 0.6, { vx: (Math.random() - 0.5) * 9 - p.vx * 0.1, vy: 3 + Math.random() * 3, vs: g.speed * 0.25, life: 0.5, c: 0xf0fcff, a: 0.85, s0: 0.14, soft: true });
    if (Math.abs(p.vx) > 17) { const k = -Math.sign(p.vx) * 2.2; for (let i = 0; i < 2; i++) this.fx.p(4, p.x + k, 0.3, s - Math.random() * 2, { vx: k * (2 + Math.random() * 3), vy: 3 + Math.random() * 4, vs: g.speed * 0.3, life: 0.55, c: 0xf0fcff, a: 0.9, s0: 0.17, soft: true }); }
    if (p.sip) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28, r = 3.4; this.fx.p(0, p.x + Math.cos(a) * r, 0.6, s + Math.sin(a) * r, { vx: -Math.cos(a) * 13, vy: 1, vs: g.speed - Math.sin(a) * 13, life: 0.32, c: 0x7dffee, k: 4, s0: 0.24, s1: 0.1 }); }
    if (p.hull === 1 && Math.random() < dt * 14) this.fx.smoke(p.x, 1.4, s - 1, 1, 0.6, 0x2c2a2c, { vs: g.speed * 0.5 });
  }

  _dam(g, dt) {
    const D = this.dam, z = g.cam - g.spec.len; D.visible = z > -84 && z < 60; if (!D.visible) return; D.position.set(0, 0, z);
    if (this.burst) for (const s of D.userData.slabs) { const u = s.userData; u.v.y -= 22 * dt; s.position.addScaledVector(u.v, dt); s.rotation.x += u.w.x * dt; s.rotation.y += u.w.y * dt; s.rotation.z += u.w.z * dt; if (s.position.y < -4) { if (!u.wet) { u.wet = 1; this.fx.splash(s.position.x, g.spec.len - s.position.z, 14, 10); } s.visible = false; } }
    else if (z > -60) for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) { const x = (Math.random() - 0.5) * 42; this.fx.p(1, x, 0.5, g.spec.len - 2.8, { vs: -5, vx: (Math.random() - 0.5) * 3, life: 0.9, c: 0xffffff, a: 0.35, s0: 0.6, s1: 2, soft: true }); this.rip.hit(x, g.spec.len - 3.2, 1, 0.3, 0.8); }
  }

  ring(x, s, k, r = 0) { this.rings.push({ x, s, k, r, t: 0 }); if (this.rings.length > 6) this.rings.shift(); }

  // ----------------------------------------------------------------- events ----
  event(e, g) {
    const F = this.fx, R = this.rip, sp = g.speed;
    switch (e.type) {
      case "shot": F.p(5, e.x, 1.4, e.s + 2.2, { vs: sp, life: 0.06, c: 0x9ff4ff, k: 2.2, s0: 1.0 + e.w * 0.15 }); break;
      case "seeker": F.sparks(e.x, 1, e.s, 6, 0xffb060, 6, { vs: sp }); break;
      case "hit": F.sparks(e.x, e.e.boss ? 5 : 1.6, e.s, e.crit ? 9 : 3, e.crit ? 0xffd060 : 0xffc890, 11, { vs: e.e.fly ? sp * 0.8 : 0 }); if (e.crit) F.p(6, e.x, 2.5, e.s, { life: 0.2, c: 0xffe080, k: 4, s0: 2.6, s1: 0.4, vs: sp }); break;
      case "tink": F.sparks(e.x, 5, e.s, 3, 0x9fc4ff, 9); break;
      case "kill": { const t = e.e, r = Math.min(4.6, t.r * (t.boss ? 1.35 : 1.05)), fl = t.fly && !t.boss; if (t.type === "floe") { F.smoke(e.x, 0.6, e.s, 5, 1.2, this.B.floe === "ice" ? 0xe8f8ff : 0x9a8a78, { a: 0.6 }); F.splash(e.x, e.s, 16, 7); R.hit(e.x, e.s, 2.2, 1.2, 0.9); break; }
        F.boom(e.x, fl ? 2.4 : t.boss ? 4 : 1, e.s, r, { vs: fl ? sp * 0.6 : 0, air: fl, c: t.type === "buoy" ? 0xff8a30 : ["spinner", "pylon", "carrier", "bspin", "laser"].includes(t.type) ? 0xff5a9a : 0xffa040 }); R.hit(e.x, e.s, 1.6 + r, 0.8 + r * 0.45, 1); this.light(e.x, 4, e.s, 0xffa050, 75 * r, 0.35 + r * 0.08); this.shake = Math.min(1.6, this.shake + r * (t.boss ? 0.3 : 0.11)); if (r > 1.9) this.ring(e.x, e.s, 0.35 + r * 0.2);
        if (t.type === "lamprey") for (let k = 1; k < t.n; k++) { const q = t.trail[Math.min(t.trail.length - 1, k * 8)]; F.boom(q[0], 0.8, q[1], 0.95); } if (t.type === "core") this.flash(1.2, 0xfff0d8); break; }
      case "graze": if (e.wall ? Math.random() < 0.2 : 1) F.p(0, e.x, 1.6, e.s, { vx: (Math.random() - 0.5) * 12, vs: sp - 6, life: 0.3, c: 0x8ff8ff, k: 4, s0: 0.2, s1: 0.05 }); break;
      case "scrape": F.sparks(e.x, 1, e.s, 26, 0xffc060, 15); F.smoke(e.x, 1, e.s, 3, 0.9, 0x9a8a78); break;
      case "surge": this.flash(0.35, 0x80e8ff); this.shake = Math.max(this.shake, 1.0); this.ring(e.x, e.s, 1.2); F.p(2, e.x, 1, e.s, { vs: sp, life: 0.6, c: 0x5feaff, k: 3, s0: 2, s1: 30 }); this.light(e.x, 6, e.s + 6, 0x60e8ff, 700, 0.9); break;
      case "shard": F.sparks(e.x, 1.2, e.s, 3, 0x8ff6ff, 6, { vs: sp }); break;
      case "weapon": F.p(2, g.p.x, 1.4, g.ps, { vs: sp, life: 0.7, c: 0xffb040, k: 3, s0: 1, s1: 12 }); F.sparks(g.p.x, 2, g.ps, 40, 0xffc060, 17, { vs: sp }); this.flash(0.12, 0xffc060); this.ring(g.p.x, g.ps, 0.5); break;
      case "heal": F.sparks(g.p.x, 2, g.ps, 26, 0x70ffa0, 11, { vs: sp }); break;
      case "shieldUp": F.p(2, g.p.x, 1.4, g.ps, { vs: sp, life: 0.5, c: 0x60d8ff, k: 2, s0: 5, s1: 2.5 }); break;
      case "shieldHit": F.p(2, e.x, 1.4, e.s, { vs: sp, life: 0.5, c: 0x60d8ff, k: 4, s0: 2, s1: 10 }); F.sparks(e.x, 2, e.s, 24, 0x7fe8ff, 15, { vs: sp }); this.ring(e.x, e.s, 0.7); this.shake = Math.max(this.shake, 0.5); break;
      case "hurt": this.hurtK = 1; this.shake = Math.max(this.shake, 1.25); F.sparks(e.x, 1.6, e.s, 30, 0xffd090, 18, { vs: sp }); F.debris(e.x, 1, e.s, 5, 1, sp * 0.5); F.smoke(e.x, 1.6, e.s, 4, 1, 0x3a3436, { vs: sp * 0.5 }); this.ring(e.x, e.s, 0.8); this.light(e.x, 5, e.s, 0xff5040, 300, 0.4); break;
      case "dead": F.boom(e.x, 1.4, e.s, 3.4, { c: 0x7fe8ff }); F.boom(e.x, 1.4, e.s, 2.6); R.hit(e.x, e.s, 5, 3, 1.4); this.ring(e.x, e.s, 1.6); this.flash(0.6, 0xffffff); this.shake = 1.8; this.light(e.x, 5, e.s, 0xffc080, 700, 1); break;
      case "eshot": F.p(5, e.x, 2.4, e.s, { life: 0.09, c: 0xff6a30, k: 2.4, s0: e.big ? 2 : 1.3 }); break;
      case "ering": F.p(2, e.x, 2.4, e.s, { life: 0.4, c: 0xff4a9a, k: 2, s0: 1, s1: 7, vs: sp }); break;
      case "tell": F.p(2, e.x, 1.4, e.s, { life: 0.5, c: 0xff4040, k: 2.6, s0: 4.5, s1: 1 }); break;
      case "arm": F.p(2, e.x, 1.4, e.s, { life: 0.7, c: 0xff7030, k: 2.4, s0: 5, s1: 3.6 }); break;
      case "charge": F.splash(e.x, e.s, 16, 7); R.hit(e.x, e.s, 2, 1.2, 1); break;
      case "fizz": F.p(5, e.x, 1.6, e.s, { life: 0.2, c: 0x9ff0ff, k: 1.6, s0: 1.2, vs: sp }); break;
      case "springBurst": F.p(2, e.x, 0.6, e.s, { life: 0.7, c: 0x40f0ff, k: 3.4, s0: 2, s1: 17 }); F.p(5, e.x, 2, e.s, { life: 0.35, c: 0xa0fff4, k: 3, s0: 8 }); F.splash(e.x, e.s, 90, 17, 0xc8fff8); F.sparks(e.x, 1, e.s, 60, 0x50f0ff, 26); R.hit(e.x, e.s, 5, 3, 1.3); this.ring(e.x, e.s, 1.2); this.light(e.x, 5, e.s, 0x40f0ff, 500, 0.7); this.shake = Math.max(this.shake, 0.9); break;
      case "arc": this.arc = { ...e, t: 0.16 }; break;
      case "coreOpen": this.flash(0.4, 0xff5a50); this.ring(e.x, e.s, 1.2); this.shake = 1.2; F.p(2, e.x, 6, e.s, { life: 0.8, c: 0xff4a4a, k: 3, s0: 3, s1: 16 }); this.light(e.x, 9, e.s, 0xff4030, 600, 1); break;
      case "dam": this.burst = true; this.shake = 2.2; this.flash(1, 0xffffff); this.ring(0, e.s, 2.2); this.world.u.uFlood.value = e.s; for (const s of this.dam.userData.slabs) { const u = s.userData; u.v.set(u.x * (0.5 + Math.random() * 0.5), 9 + Math.random() * 15, 6 + Math.random() * 20); u.w.set((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 7); } for (let i = -4; i <= 4; i++) { F.boom(i * 5, 2, e.s, 2.4 + Math.random() * 1.4); F.splash(i * 5, e.s - 3, 40, 18); R.hit(i * 5, e.s - 4, 4, 2.6, 1.5); } break;
    }
  }
  flash(k, c) { this.flashK = Math.max(this.flashK, k * (this.calm ? 0.35 : 1)); this.post.mF.uniforms.flashC.value.set(c); }

  // ------------------------------------------------------------------ frame ----
  /** dt is game time (slows during hit-stop), rdt is wall time */
  render(g, dt, rdt) {
    if (this.lost) return; const t = (this.t += dt), cam = g.cam, p = g.p; clock.value = t; const post = this.post.mF.uniforms;
    // camera: near-vertical, leaning up-river, sliding with the craft on narrow screens
    const at = g.river.at(cam + 20), want = g.state === "boss" ? p.x * lerp(0.16, 0.85, this.narrow) : lerp(at.c * 0.55 + p.x * 0.18, p.x * 0.9 + at.c * 0.1, this.narrow); this.camX += (want - this.camX) * Math.min(1, dt * 3.2);
    this.shake = Math.max(0, this.shake - rdt * (1.5 + this.shake * 2)); const sh = this.shake * this.shake * (this.calm ? 0.25 : 1) * 0.85, st = this.t * 38; const zw = g.state === "burst" ? 1 + smooth(0.2, 2.4, g.burstT) * 0.16 : 1; this.zoom += (zw - this.zoom) * Math.min(1, dt * 3);
    const H = this.H * this.zoom, dist = H / 2 / Math.tan(FOV * Math.PI / 360), mid = -(H / 2 - VIEW.back - 1), C = this.camera; C.position.set(this.camX + Math.sin(st * 1.1) * sh, Math.cos(TILT) * dist, mid + Math.sin(TILT) * dist + Math.cos(st * 1.37) * sh); C.up.set(Math.sin(st * 0.7) * sh * 0.012, 0, -1); C.lookAt(this.camX + Math.sin(st * 1.1) * sh * 0.6, 0, mid + Math.cos(st * 1.37) * sh * 0.6); C.updateMatrixWorld();
    // light rides with the camera, snapped so shadows do not swim
    const S = this.sun, d = this.B.sunDir, L = 90 / Math.hypot(...d), sx = Math.round(this.camX), sz = -26 + (cam - Math.floor(cam)); S.target.position.set(sx, 0, sz); S.position.set(sx + d[0] * L, d[1] * L, sz + d[2] * L); S.target.updateMatrixWorld();
    // storm lightning
    if (this.B.weather === "rain" && (this.nextBolt -= dt) < 0) { this.nextBolt = 4 + Math.random() * 7; this.bolt = 1; this.onThunder?.(); } this.bolt = Math.max(0, this.bolt - rdt * 2.4); const bl = this.calm ? 0 : this.bolt * (Math.sin(this.bolt * 24) > -0.2 ? 1 : 0.25); S.intensity = this.sunI + bl * 7; this.hemi.intensity = this.B.amb + bl * 1.5;
    for (const l of this.pool) { const u = l.userData; u.t += dt; l.intensity = u.t < u.life ? u.k * (1 - u.t / u.life) ** 2 : 0; l.position.z = cam - u.s; }
    if (this.burst) { this.world.u.uFlood.value -= dt * 26; if (Math.random() < dt * 60) { const x = (Math.random() - 0.5) * 40, s = g.spec.len - Math.random() * 30; this.fx.splash(x, s, 6, 13); this.rip.hit(x, s, 2.2, 1.1, 1.2); } }
    this._player(g, dt, t); this._enemies(g, dt, t); this._dam(g, dt); this.fx.bolts(g);
    for (const b of g.shots) if (b.k === 3 && Math.random() < dt * 60) this.fx.p(0, b.x, 1, g.cam + b.y, { life: 0.3, c: 0xffa040, k: 2.6, s0: 0.3, s1: 0.05, vs: g.speed * 0.5 });
    const w = g.wave, W = this.waveM.uniforms; this.waveO.visible = !!w; if (w) { const s = Math.min(w.s, cam + 75); W.t.value = t; W.z.value = cam - s; W.x.value = lerp(p.x, 0, 0.4); W.k.value = smooth(0, 0.12, w.t) * smooth(1, 0.75, w.t); const b = g.river.at(s); for (let i = 0; i < 5; i++) { const x = lerp(b.l, b.r, Math.random()); this.rip.hit(x, s, 2, 1.1, 1.3); this.fx.splash(x, s, 3, 9, 0xbff4ff); } }
    if (this.arc && (this.arc.t -= dt) > 0) { const a = this.arc; let x = a.x, s = a.s; for (let i = 1; i <= 5; i++) { const f = i / 5, X = lerp(a.x, a.x2, f) + (i < 5 ? (Math.random() - 0.5) * 2 : 0), Y = lerp(a.s, a.s2, f) + (i < 5 ? (Math.random() - 0.5) * 2 : 0); this.fx.beam(x, cam - s, X, cam - Y, 1.6, 0x70d8ff, 1, 3); x = X; s = Y; } }
    this.mistM.uniforms.t.value = t; this.mistM.uniforms.cam.value = cam; this.world.update(cam, t, dt); this.fx.update(dt, cam, (x, s) => { this.fx.splash(x, s, 4, 4); this.rip.hit(x, s, 0.7, 0.5, 0.4); });
    this.rip.step(dt, cam, this.world.u);
    // lens
    this.flashK = Math.max(0, this.flashK - rdt * 3.2 * (0.4 + this.flashK)); this.hurtK = Math.max(0, this.hurtK - rdt * 1.9); post.flash.value = this.flashK; post.hurt.value = Math.max(this.hurtK, p.hull === 1 && g.state !== "dead" ? 0.10 + 0.05 * Math.sin(t * 5) : 0); post.fade.value = this.fade; post.time.value = t; post.exposure.value = this.B.night ? 1.12 : 0.92; post.bloomK.value = this.B.night > 0.7 ? 0.5 : 0.36;
    for (let i = 0; i < 6; i++) { const r = this.rings[i], u = post.ring.value[i]; if (!r) { u.set(0, 0, 0, 0); continue; } r.t += rdt; const k = 1 - r.t / 0.6; if (k <= 0) { this.rings.splice(i, 1); u.set(0, 0, 0, 0); continue; } _v.set(r.x, 0, cam - r.s).project(C); u.set(_v.x * 0.5 + 0.5, _v.y * 0.5 + 0.5, r.t * 0.95, r.k * k * (this.calm ? 0.3 : 1)); }
    this.post.render(this.scene, C);
  }
  project(x, y, s) { _v.set(x, y, this.game.cam - s).project(this.camera); return [(_v.x * 0.5 + 0.5) * innerWidth, (0.5 - _v.y * 0.5) * innerHeight]; }
  /** screen point -> {x, y} in the camera window (for mouse and touch steering) */
  unproject(px, py) { const C = this.camera; _v.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, 0.5).unproject(C).sub(C.position); const k = -C.position.y / _v.y; return { x: C.position.x + _v.x * k, y: -(C.position.z + _v.z * k) }; }
}
