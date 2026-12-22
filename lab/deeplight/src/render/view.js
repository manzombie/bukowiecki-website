/* view.js — three.js presentation of the simulation.
 * Reads GameSim state (interpolated) and drains its events for effects. Owns
 * no gameplay state. Quality presets and adaptive resolution change only
 * rendering cost, never physics.
 *
 * Look: one shadow-casting headlight on the gimbal, a key light that belongs to
 * the current stretch of cave, a small pool of point lights that hop to the
 * nearest glowing things, and per-zone water (see water.js MOODS). post.js
 * turns those same lights into visible beams. */

import * as THREE from "three";
import { MOODS } from "./water.js";                 // first: patches three's shader chunks
import { SUB, SONAR, CAMERA } from "../core/tuning.js";
import { axes } from "../core/sub.js";
import * as models from "./models.js";
import { bakeTextures, noise3D } from "./textures.js";
import { rockMaterial, sharedUniforms, setTextures } from "./surface.js";
import { Post, MAX_GLOW } from "./post.js";
import { Fx } from "./fx.js";

export const QUALITY = {
  //        resolution                 geometry      texture    lens                                              light                          dressing
  low:    { dprMax: 1.25, dprMin: 0.5, voxel: 0.8,   tex: 512,  msaa: 0, bloom: 4, volDiv: 3, steps: 10, aberr: 0,     shadow: 512,  shadowEvery: 2, fancy: false, snow: 900,  sparks: 200, dress: 0.4 },
  medium: { dprMax: 1.5,  dprMin: 0.6, voxel: 0.5,   tex: 1024, msaa: 2, bloom: 6, volDiv: 2, steps: 18, aberr: 0.012, shadow: 1024, shadowEvery: 1, fancy: true,  snow: 2600, sparks: 350, dress: 1 },
  high:   { dprMax: 2.0,  dprMin: 0.75, voxel: 0.5,  tex: 1024, msaa: 4, bloom: 6, volDiv: 2, steps: 32, aberr: 0.012, shadow: 2048, shadowEvery: 1, fancy: true,  snow: 4500, sparks: 500, dress: 1 },
};
const POOL = 3, HEAD_ANGLE = 0.66;
const _v = new THREE.Vector3(), _c = new THREE.Color();

export class View {
  constructor(container, level, world, settings) {
    this.level = level; this.world = world; this.settings = settings;
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { antialias: false, depth: false, stencil: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw Object.assign(new Error("WebGL2 is not available"), { code: "nowebgl" });
    this.renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false });
    this.renderer.toneMapping = THREE.NoToneMapping;              // graded in post.js
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = true;
    container.appendChild(canvas);
    this.canvas = canvas;
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.contextLost = true; });
    canvas.addEventListener("webglcontextrestored", () => { this.contextLost = false; });

    const q0 = QUALITY[settings.get("quality")] || QUALITY.medium;
    this.tex = bakeTextures(this.renderer, q0.tex); setTextures(this.tex);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x04121c, 0.02);
    this.scene.background = new THREE.Color(0x04121c);
    this.scene.environment = this._environment();
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, innerWidth / innerHeight, 0.08, 170);
    this.clock = 0; this.frameNo = 0;

    this.rockUniforms = sharedUniforms();
    this._rock(q0.fancy);
    this._lights();
    this.chunkGroup = new THREE.Group(); this.scene.add(this.chunkGroup);
    this.chunks = [];

    this.sub = models.makeSub(); this.scene.add(this.sub);
    this.sub.userData.base = this.sub.userData.mats.map((m) => [m, m.transparent, m.opacity, m.depthWrite]);
    this.fx = new Fx(this.scene, this);
    this.entityViews = new Map();
    this.decor = new THREE.Group(); this.scene.add(this.decor);
    this.glows = [];                                  // static glowing things {p, c, light, halo}
    this.jellies = [];
    this.post = new Post(this.renderer); this.noise = noise3D();

    this.quality = null;
    this.setQuality(settings.get("quality") || "medium");
  }

  /** what the mesher should build for this machine (fixed at load) */
  meshOptions() { return { voxel: this.quality.voxel, detail: true }; }

  // ------------------------------------------------------------ lighting ----
  _environment() {
    // a small studio for reflections: cold glow from above, a warm strip, dark below
    const s = new THREE.Scene(), box = (w, h, d, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); s.add(m); };
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }", fragmentShader: "varying vec3 p; void main(){ float u = p.y*0.5+0.5; gl_FragColor = vec4(mix(vec3(0.012,0.022,0.03), vec3(0.10,0.30,0.38), u*u*u), 1.0); }" })));
    box(7, 0.2, 2.2, 0, 10, 0, 0xbfeeff, 9); box(0.2, 1.2, 9, -11, 5, 0, 0x5fd0ff, 5); box(0.2, 0.6, 7, 11, 2, 1, 0xffb060, 5); box(5, 0.4, 0.2, 0, 1.5, -12, 0xffe0b0, 7);
    const g = new THREE.PMREMGenerator(this.renderer), t = g.fromScene(s, 0.03).texture; g.dispose(); return t;
  }

  _cookie() {
    // headlamp lens: two overlapping hot spots, soft spill, faint reflector rings
    const S = 512, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d"), im = x.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const u = (i / S - 0.5) * 2, v = (j / S - 0.5) * 2, r = Math.hypot(u, v), a = Math.atan2(v, u);
      const lobe = (cx) => { const d = Math.hypot(u - cx, (v - 0.02) * 1.12); return Math.exp(-d * d * 9.5) + 0.25 * Math.exp(-Math.pow((d - 0.40) * 13, 2)); };
      let k = 0.18 * Math.max(0, 1 - r * r) + 0.62 * (lobe(-0.17) + lobe(0.17)); k *= 1 + 0.05 * Math.sin(a * 34 + Math.sin(r * 30)) + 0.05 * Math.sin(r * 85); k *= 1 - Math.min(1, Math.max(0, (r - 0.72) / 0.28)) ** 2;
      const o = (j * S + i) * 4; im.data[o] = 255 * Math.min(1, Math.pow(Math.max(0, k), 0.4545)); im.data[o + 1] = 255 * Math.min(1, Math.pow(Math.max(0, k * (0.97 - r * 0.05)), 0.4545)); im.data[o + 2] = 255 * Math.min(1, Math.pow(Math.max(0, k * (0.92 + r * 0.12)), 0.4545)); im.data[o + 3] = 255;
    }
    x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  _lights() {
    this.hemi = new THREE.HemisphereLight(0x3d6f8a, 0x0b1216, 1); this.scene.add(this.hemi);
    const h = this.head = new THREE.SpotLight(0xffd3a0, 1300, 110, HEAD_ANGLE, 1, 1.15);
    h.map = this._cookie(); h.castShadow = true; h.shadow.camera.near = 0.6; h.shadow.camera.far = 100; h.shadow.bias = -0.0006; h.shadow.normalBias = 0.06; h.shadow.radius = 2.5;
    this.scene.add(h, h.target);
    this.key = new THREE.SpotLight(0xffffff, 0, 130, 0.5, 0.7, 1.0); this.scene.add(this.key, this.key.target); this.keyK = 0; this.keyMood = null;
    this.hullLight = new THREE.PointLight(0xffe6c8, 6, 10, 1.6); this.scene.add(this.hullLight);
    this.fill = new THREE.PointLight(0x9fd6e8, 9, 26, 1.3); this.scene.add(this.fill);       // bounce around the hull: reads nearby clearance
    this.flash = new THREE.PointLight(0xffd0a0, 0, 46, 1.4); this.scene.add(this.flash); this.flashT = 0;
    this.pool = Array.from({ length: POOL }, () => { const l = new THREE.PointLight(0xffffff, 0, 24, 1.5); this.scene.add(l); return l; });
    // where each key light enters: straight up to the cave roof
    for (const m of MOODS) if (m.key) { const [x, y, z] = m.key.at; m.key.pos = new THREE.Vector3(x, y + Math.min(30, this.world.march(x, y, z, 0, 1, 0, 30)) + 1.5, z); m.key.aimV = new THREE.Vector3(...m.key.aim); m.key.col = new THREE.Color(m.key.c); m.P = new THREE.Vector3(...m.p); } else m.P = new THREE.Vector3(...m.p);
  }

  _rock(fancy) {
    const o = [this.rockMat, this.wreckMat];
    this.rockMat = rockMaterial(this.tex, { fancy }, this.rockUniforms); this.wreckMat = rockMaterial(this.tex, { fancy, metal: true }, this.rockUniforms);
    if (o[0]) { for (const c of this.chunks) c.material = c.material === o[1] ? this.wreckMat : this.rockMat; o[0].dispose(); o[1].dispose(); }
    this._fancy = fancy;
  }

  setQuality(name) {
    const q = QUALITY[name] || QUALITY.medium;
    this.dpr = Math.min(devicePixelRatio || 1, q.dprMax);
    this._applyQuality(name, q);
  }
  _applyQuality(name, q) {
    this.qualityName = name; this.quality = q;
    this.renderer.setPixelRatio(this.dpr);
    if (q.fancy !== this._fancy) this._rock(q.fancy);
    const s = this.head.shadow; if (s.mapSize.x !== q.shadow) { s.mapSize.set(q.shadow, q.shadow); s.map?.dispose(); s.map = null; }
    this.renderer.shadowMap.needsUpdate = true;
    this.fx.setQuality(q);
    this.post.setQuality(q, this.noise); this.post.head = this.head;
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.post.setSize(this.canvas.width, this.canvas.height);
  }

  /** adaptive resolution: lower pixel ratio under sustained load, recover slowly */
  adapt(frameMs, targetMs) {
    this._ft = (this._ft ?? targetMs) * 0.92 + Math.min(100, frameMs) * 0.08;
    this._adaptT = (this._adaptT || 0) + frameMs / 1000;
    if (this._adaptT < 1.2) return;
    this._adaptT = 0;
    const q = this.quality, maxD = Math.min(devicePixelRatio || 1, q.dprMax);
    let d = this.dpr;
    // still too slow at the lowest resolution: shed effects (this session only, the setting is untouched)
    if (d <= q.dprMin + 1e-3 && this._ft > targetMs * 1.35 && !q.lite) { if ((this._slow = (this._slow || 0) + 1) > 2) this._applyQuality(this.qualityName, { ...q, lite: true, msaa: 0, bloom: 4, volDiv: 3, steps: 10, shadow: 512, shadowEvery: 2 }); return; }
    this._slow = 0;
    if (this._ft > targetMs * 1.12 && d > q.dprMin) { d = Math.max(q.dprMin, d - (this._ft > targetMs * 1.6 ? 0.2 : 0.1)); this._good = -6; }
    else if (this._ft < targetMs * 1.03 && d < maxD) { this._good = (this._good || 0) + 1; if (this._good > 3) { d = Math.min(maxD, d + 0.05); this._good = 0; } }
    if (Math.abs(d - this.dpr) > 1e-3) { this.dpr = d; this.renderer.setPixelRatio(d); this.resize(); }
  }

  // --------------------------------------------------------------- world ----
  addChunks(list) {
    for (const c of list) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(c.positions, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(c.normals, 3));
      g.setAttribute("color", new THREE.BufferAttribute(c.colors, 3, true));
      g.setAttribute("aux", new THREE.BufferAttribute(c.aux, 4, true));
      g.setIndex(new THREE.BufferAttribute(c.indices, 1));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, c.metal ? this.wreckMat : this.rockMat);
      m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; m.userData.o = c.origin;
      this.chunkGroup.add(m); this.chunks.push(m);
    }
  }
  clearChunks() { for (const c of this.chunks) { this.chunkGroup.remove(c); c.geometry.dispose(); } this.chunks.length = 0; }

  /** set dressing. Everything grows on real surface points of the finished mesh; none of it collides. */
  buildDecor() {
    const W = this.world, L = this.level, D = L.decor || {}, MT = models.materials(), dress = this.quality.dress, area = (this.quality.voxel / 0.5) ** 2;
    const rng = mulberry(7), up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), sc = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3();
    const toWall = (o, d) => { const t = W.march(o[0], o[1], o[2], d[0], d[1], d[2], 30); return t < 30 ? [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] : null; };
    const bins = new Map();
    const put = (key, geo, mat, scale, align, shadow) => {
      const k = `${key}|${Math.floor(p.x / 44)}|${Math.floor(p.y / 44)}|${Math.floor(p.z / 44)}`;
      let b = bins.get(k); if (!b) bins.set(k, b = { geo, mat, shadow, list: [] });
      q.setFromUnitVectors(up, align > 0 ? n.clone().lerp(up, 1 - align).normalize() : up).multiply(q2.setFromAxisAngle(up, rng() * 6.283));
      if (typeof scale === "number") sc.setScalar(scale); else sc.set(...scale);
      b.list.push(m4.compose(p, q, sc).clone());
    };
    // chance per surface vertex, by zone palette
    const Z = {
      base:    { stone: 0.022, spike: 0.006 },
      bay:     { stone: 0.026, coral: [0.003, 3, 1], kelp: 0.004 },
      kelp:    { stone: 0.016, kelp: 0.017, coral: [0.022, 0, 1, 2, 3], lumen: 0.0012 },
      echo:    { stone: 0.020, spike: 0.020, lumen: 0.0014 },
      rust:    { stone: 0.026, spike: 0.008, coral: [0.012, 1, 2] },
      safe:    { stone: 0.014, coral: [0.016, 0, 3, 2], lumen: 0.009 },
      crystal: { stone: 0.014, crystal: 0.0013, lumen: 0.0022, coral: [0.003, 0] },
      basalt:  { stone: 0.022, spike: 0.022, lumen: 0.0012 },
      warden:  { stone: 0.026, spike: 0.012, coral: [0.006, 1, 2] },
      shaft:   { stone: 0.012, coral: [0.008, 0, 3], kelp: 0.0 },
    };
    const sorted = [...this.chunks].sort((a, b) => a.userData.o[0] - b.userData.o[0] || a.userData.o[1] - b.userData.o[1] || a.userData.o[2] - b.userData.o[2]);
    const seal = L.seal ? L.seal.pos : null;
    for (const c of sorted) {
      const P = c.geometry.attributes.position.array, N = c.geometry.attributes.normal.array, A = c.geometry.attributes.aux.array;
      for (let i = 0, k = 0; i < P.length; i += 3, k += 4) {
        const r = rng(); if (r > 0.09 * area) continue;
        if (A[k + 2] > 10) continue;                                       // not on the wreck
        const roll = r / (area * dress), ny = N[i + 1];
        p.set(P[i], P[i + 1], P[i + 2]); n.set(N[i], ny, N[i + 2]);
        const z = Z[W.materialAt(p.x, p.y, p.z).palette] || Z.base; let e = 0;
        if (seal && Math.abs(p.y - seal[1]) < 3 && Math.hypot(p.x - seal[0], p.z - seal[2]) < 14) continue;
        const hit = (w) => { const h = roll >= e && roll < e + w; e += w; return h; };
        if (ny > 0.62) {
          if (hit(z.stone || 0)) { const s = 0.10 + rng() ** 4 * 0.75; p.y -= s * 0.18; put("stone" + (r * 1e6 & 3) + (s > 0.45 ? "L" : s > 0.2 ? "M" : "S"), models.stoneGeometry(r * 1e6 & 3, s > 0.45 ? 3 : s > 0.2 ? 2 : 1), MT.stone, [s, s * (0.7 + rng() * 0.5), s], 0.7, true); }
          else if (hit(z.kelp || 0)) { const room = W.march(p.x, p.y + 0.8, p.z, 0, 1, 0, 14, 0.2); if (room < 3) continue; const s = Math.min(1.35, room * 0.62 / 6.4) * (0.7 + rng() * 0.45); p.y -= 0.15; put("kelp", models.kelpGeometry(), MT.kelp, [s * 1.2, s, s * 1.2], 0, false); }
          else if (hit(z.coral ? z.coral[0] : 0)) { const kinds = z.coral, kd = kinds[1 + Math.floor(rng() * (kinds.length - 1))]; put("coral" + kd, models.coralGeometry(kd), MT.coral, 0.45 + rng() * 0.75, 0.8, false); }
          else if (hit(z.lumen || 0)) put("lumen", models.lumenGeometry(), MT.lumen, 0.5 + rng() * 0.8, 0.8, false);
          else if (hit(z.crystal || 0)) put("crystal", models.crystalGeometry(), MT.crystal, 0.35 + rng() ** 2 * 0.8, 0.9, true);
        } else if (ny < -0.6) { if (hit(z.spike || 0)) { const s = 0.35 + rng() ** 2 * 1.0; put("spike", models.spikeGeometry(), MT.stone, [s, s * (0.8 + rng() * 0.7), s], 0.5, true); } }
        else { if (hit((z.lumen || 0) * 0.6)) put("lumen", models.lumenGeometry(), MT.lumen, 0.4 + rng() * 0.6, 1, false); else if (hit((z.coral ? z.coral[0] : 0) * 0.35)) put("coral0", models.coralGeometry(0), MT.coral, 0.4 + rng() * 0.7, 1, false); else if (hit((z.crystal || 0) * 0.5)) { put("crystal", models.crystalGeometry(), MT.crystal, 0.3 + rng() * 0.5, 1, true); } }
      }
    }
    // the cavern's showpieces: big clusters thrown wide of the flight path
    if (D.crystals) {
      const room = L.nodes.find((x) => x.id === D.crystals);
      for (let k = 0; k < 46; k++) {
        const th = k * 2.399, ph = (rng() - 0.35) * 1.5, d = [Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph)], w = toWall([room.p[0], room.p[1] + 6, room.p[2]], d);
        if (!w || W.materialAt(...w).mat === "metal") continue;
        const s = 0.55 + rng() ** 2 * 1.1; p.set(...w); n.set(-d[0], -d[1], -d[2]).normalize(); put("crystal", models.crystalGeometry(), MT.crystal, s, 1, true);
        if (k % 3 === 0) this.glows.push({ p: p.clone().addScaledVector(n, 1.6 * s), c: new THREE.Color(k % 2 ? 0x3f9dff : 0x8a4dff), light: 26 * s, halo: 0.05 * s });
      }
    }
    for (const b of bins.values()) {
      const im = new THREE.InstancedMesh(b.geo, b.mat, b.list.length); b.list.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = b.shadow; im.receiveShadow = true; im.matrixAutoUpdate = false; im.computeBoundingSphere(); im.boundingSphere.radius += 2; this.decor.add(im);
    }
    this.dressCount = [...bins.values()].reduce((a, b) => a + b.list.length, 0);
    // beacons stand on the floor below the given point
    const place = (list, danger) => {
      for (const o of list || []) {
        const w = toWall(o, [0, -1, 0]) || toWall(o, [1, 0, 0]), b = models.makeBeacon(danger);
        b.position.set(...(w ? [w[0], w[1] + 2.2, w[2]] : o)); this.decor.add(b);
        this.glows.push({ p: b.position.clone(), c: new THREE.Color(danger ? 0xff2a1a : 0x36dcff), light: danger ? 26 : 34, halo: danger ? 0.09 : 0.11, blink: danger ? 1 : 0, ph: rng() * 6 });
      }
    };
    place(D.safeBeacons, false); place(D.dangerBuoys, true);
    for (const o of D.bones || []) { const w = toWall(o, [0, -1, 0]); if (!w) continue; const b = models.makeBones(); b.position.set(w[0], w[1] + 0.3, w[2]); b.rotation.y = rng() * 6; b.scale.setScalar(1.15); this.decor.add(b); }
    // shoals and small jellies in the calmer water
    const cols = [0xa9bcc6, 0xc2a878, 0x86b4c4];
    [[[6, -3, -34], 4], [[22, -9, -98], 7], [[37, -12, -132], 8], [[38, -18, -176], 6], [[44, -20, -206], 9], [[-62, -31, -286], 6], [[-86, -35, -336], 7], [[-72, -58, -480], 11], [[-34, -56, -452], 9], [[-140, -10, -664], 5], [[-140, 18, -664], 5]].forEach(([c, r], i) => { if (W.clearance(...c) > 2) this.decor.add(models.makeShoal(c, Math.min(r, W.clearance(...c) * 0.95), Math.round((i % 3 ? 46 : 80) * (0.5 + dress * 0.5)), cols[i % 3], i * 1.7)); });
    [[24, -4, -106], [36, -8, -136], [41, -13, -160], [-70, -28, -292], [-90, -31, -318], [-84, -37, -352], [-78, -50, -462], [-26, -52, -478], [-60, -48, -486], [-137, -4, -662], [-143, 14, -667]].forEach((o, i) => { if (W.clearance(...o) < 1.2) return; const j = models.makeJelly(i % 2 ? 0x46d8ff : 0xff8fb4, 0.8, 1.2 + (i % 3) * 0.2, i * 1.3), s = 0.4 + (i % 4) * 0.12; j.scale.setScalar(s); j.position.set(...o); j.userData.home = o; this.jellies.push(j); this.decor.add(j); });
    // extraction: the bright underside of the surface
    const top = L.nodes.find((x) => x.id === "surface");
    if (top) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(15, 64), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: models.shaderTime }, vertexShader: "varying vec2 p; varying float d; void main(){ p = position.xy; vec4 m = modelViewMatrix*vec4(position,1.0); d = length(m.xyz); gl_Position = projectionMatrix*m; }",
        fragmentShader: "varying vec2 p; varying float d; uniform float uT; void main(){ vec2 q = p*0.55; float c = 0.0; for(int i=0;i<4;i++){ q += vec2(uT*0.22, -uT*0.17) + sin(q.yx*1.6 + uT*0.7)*0.4; c += 1.0 - abs(sin(q.x + sin(q.y))); q = mat2(1.4,0.9,-0.9,1.4)*q; } c = pow(c/4.0, 3.0); vec3 k = vec3(0.35,0.95,1.05)*0.9 + vec3(1.0)*c*3.6; gl_FragColor = vec4(k*exp(-vec3(0.02,0.007,0.006)*d), 1.0); }" }));
      disc.rotation.x = Math.PI / 2; disc.position.set(top.p[0], top.p[1] + 5.2, top.p[2]); this.decor.add(disc);
    }
    // the wreck: portholes along the hull, a few still lit
    const wreck = (L.solids || []).find((s) => s.mat === "metal" && s.type === "capsule");
    if (wreck) {
      const a = new THREE.Vector3(...wreck.a), b = new THREE.Vector3(...wreck.b), ax = b.clone().sub(a).normalize(), side = new THREE.Vector3().crossVectors(ax, up).normalize();
      const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 3.4, 4.2) }), rim = new THREE.TorusGeometry(0.5, 0.11, 10, 28), pane = new THREE.CircleGeometry(0.45, 24), rib = new THREE.TorusGeometry(wreck.r + 0.02, 0.13, 8, 72);
      for (let k = 0; k <= 12; k++) { const r = new THREE.Mesh(rib, MT.dark); r.position.copy(a).lerp(b, k / 12); r.lookAt(r.position.clone().add(ax)); r.castShadow = true; this.decor.add(r); }
      for (let k = 1; k < 12; k++) for (const s of [-1, 1]) {
        const o = a.clone().lerp(b, (k + 0.5) / 12.5).addScaledVector(side, s * (wreck.r * Math.cos(0.3) + 0.04)).addScaledVector(up, wreck.r * Math.sin(0.3)), dir = side.clone().multiplyScalar(s * Math.cos(0.3)).addScaledVector(up, Math.sin(0.3)), on = (k * 7 + (s > 0 ? 3 : 0)) % 5 === 0;
        for (const [g, m] of [[rim, MT.steel], [pane, on ? lit : MT.rubber]]) { const x = new THREE.Mesh(g, m); x.position.copy(o); x.lookAt(o.clone().add(dir)); this.decor.add(x); }
        if (on) this.glows.push({ p: o.clone().addScaledVector(dir, 0.8), c: new THREE.Color(0x7fdcff), light: 20, halo: 0.05, flick: k });
      }
    }
    this.decor.traverse((o) => { if (!o.isInstancedMesh && o.matrixAutoUpdate && !o.userData.home) { o.updateMatrix(); } });
  }

  // ------------------------------------------------------------ entities ----
  buildEntities(sim) {
    for (const [, v] of this.entityViews) this.scene.remove(v.obj);
    this.entityViews.clear();
    const G = { mine: [0xff3a14, 8, 0.03], seal: [0xff4a22, 34, 0.12], salvage: [0xffb040, 5, 0.016], relic: [0xffa020, 20, 0.05], repair: [0x4dffa0, 14, 0.04], recorder: [0xff7a20, 22, 0.07], shade: [0x9b6bff, 12, 0.035], warden: [0xff5a20, 26, 0.05] };
    this.entGlows = [];
    for (const e of sim.entities) {
      let obj;
      switch (e.type) {
        case "mine": obj = models.makeMine(); break;
        case "lurker": obj = models.makeEel(false); break;
        case "warden": obj = models.makeEel(true); break;
        case "shade": obj = models.makeShade(); break;
        case "seal": obj = models.makeSealNode(); break;
        case "boulder": obj = models.makeBoulder(); break;
        default: obj = models.makePickup(e.type);
      }
      obj.position.set(...e.pos);
      this.scene.add(obj);
      const v = { obj, e, deathT: -1, scale: 1 }; this.entityViews.set(e.id, v);
      if (G[e.type]) this.entGlows.push({ v, p: new THREE.Vector3(...e.pos), c: new THREE.Color(G[e.type][0]), light: G[e.type][1], halo: G[e.type][2] });
    }
    if (this.membrane) this.scene.remove(this.membrane);
    if (this.level.seal) {
      this.membrane = models.makeSealMembrane(this.level.seal.r);
      this.membrane.position.set(...this.level.seal.pos);
      this.scene.add(this.membrane);
      this.membraneFade = 1;
    }
  }

  /** compile every shader up front so the first explosion / creature / beam doesn't hitch */
  warmup() {
    const hidden = [], cull = [];
    this.scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.isMesh && o.parent !== this.chunkGroup && o.frustumCulled) { cull.push(o); o.frustumCulled = false; } });
    try { this.renderer.shadowMap.needsUpdate = true; this.renderer.compile(this.scene, this.camera); this.post.render(this.scene, this.camera, 0); }
    finally { for (const o of hidden) o.visible = false; for (const o of cull) o.frustumCulled = true; }
  }

  /** after a restart the sim recreates its entities; reuse the same objects (no GPU churn) */
  rebindEntities(sim) {
    for (const e of sim.entities) {
      const v = this.entityViews.get(e.id);
      if (!v) continue;
      v.e = e; v.deathT = -1; v.obj.visible = true; v.obj.scale.setScalar(1);
    }
    this.membraneFade = 1;
  }

  // --------------------------------------------------------------- frame ----
  /** blend the water, ambience and key light of the zones around the sub */
  _mood(pos, dt, t) {
    const f = this.scene.fog, H = this.hemi; let sum = 0, den = 0, amb = 0, cau = 0, best = null, bd = 1e9;
    this._fog ||= new THREE.Color(); this._sky ||= new THREE.Color(); this._gnd ||= new THREE.Color();
    this._fog.setRGB(0, 0, 0); this._sky.setRGB(0, 0, 0); this._gnd.setRGB(0, 0, 0);
    for (const m of MOODS) {
      const d2 = m.P.distanceToSquared(pos), w = 1 / (d2 + 60) ** 2.2;
      sum += w; den += m.d * w; amb += m.amb * w; cau += (m.caustic || 0) * w;
      this._fog.r += m.fogC.r * w; this._fog.g += m.fogC.g * w; this._fog.b += m.fogC.b * w; this._sky.r += m.skyC.r * w; this._sky.g += m.skyC.g * w; this._sky.b += m.skyC.b * w; this._gnd.r += m.gndC.r * w; this._gnd.g += m.gndC.g * w; this._gnd.b += m.gndC.b * w;
      if (m.key && d2 < bd) { bd = d2; best = m; }
    }
    const k = 1 / sum;
    f.color.copy(this._fog).multiplyScalar(k); f.density = den * k; this.scene.background.copy(f.color); models.waterDensity.value = f.density;
    H.color.copy(this._sky).multiplyScalar(k); H.groundColor.copy(this._gnd).multiplyScalar(k); H.intensity = amb * k * 4.6; this.scene.environmentIntensity = 1;
    this.rockUniforms.uCaustic.value = cau * k;
    // key light: fade out, move, fade in
    const K = this.key, want = best && bd < 75 * 75 ? best : null;
    if (want !== this.keyMood) { this.keyK = Math.max(0, this.keyK - (this._snapMood ? 1 : dt * 1.4)); if (this.keyK === 0) { this.keyMood = want; if (want) { K.position.copy(want.key.pos); K.target.position.copy(want.key.aimV); K.color.copy(want.key.col); K.angle = want.key.a; } } }
    if (want && want === this.keyMood) this.keyK = this._snapMood ? 1 : Math.min(1, this.keyK + dt * 1.0);
    this._snapMood = false;
    K.intensity = this.keyMood ? this.keyMood.key.i * this.keyK : 0;
    const v = this.post.mVol.uniforms;
    v.sigma.value = f.density; v.time.value = t; v.fogC.value.copy(f.color);
    v.kP.value.copy(K.position); v.kD.value.subVectors(K.target.position, K.position).normalize(); v.kC.value.copy(K.color).multiplyScalar(K.intensity * 0.00020); v.kCos.value.set(Math.cos(K.angle), Math.cos(K.angle * 0.35));
  }

  /** the nearest glowing things get a real point light and a halo in the water */
  _glow(pos, t) {
    const list = this._gl || (this._gl = []); list.length = 0;
    for (const g of this.glows) { g.d = g.p.distanceToSquared(pos); if (g.d < 8100) list.push(g); }
    for (const g of this.entGlows || []) { const { e, obj } = g.v; if (!(e.alive || e.state === "telling") || !obj.visible) continue; g.p.set(e.pos[0], e.pos[1], e.pos[2]); if (g.v.lure) g.p.copy(g.v.lure); g.d = g.p.distanceToSquared(pos); if (g.d < 8100) list.push(g); }
    list.sort((a, b) => a.d - b.d);
    const mod = (g) => (g.blink ? 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.2 + g.ph), 4) : g.flick ? (Math.sin(t * 11 + g.flick) * Math.sin(t * 7.3 + g.flick * 2) > 0.72 ? 0.15 : 1) : g.v && g.v.pulse ? g.v.pulse : 1);
    const dl = list[POOL] ? Math.sqrt(list[POOL].d) : 90;
    for (let i = 0; i < POOL; i++) { const l = this.pool[i], g = list[i]; if (!g) { l.intensity = 0; continue; } const d = Math.sqrt(g.d); l.position.copy(g.p); l.color.copy(g.c); l.intensity = g.light * mod(g) * Math.min(1, Math.max(0, (dl - d) / (dl * 0.25 + 0.01))); }
    const v = this.post.mVol.uniforms, dh = list[MAX_GLOW] ? Math.sqrt(list[MAX_GLOW].d) : 90;
    for (let i = 0; i < MAX_GLOW; i++) { const g = list[i], P = v.gP.value[i]; if (!g) { P.w = 0; continue; } P.set(g.p.x, g.p.y, g.p.z, g.halo * mod(g) * Math.min(1, Math.max(0, (dh - Math.sqrt(g.d)) / (dh * 0.25 + 0.01)))); v.gC.value[i].set(g.c.r, g.c.g, g.c.b); }
  }

  /**
   * @param {object} rs  interpolated sub render state {pos,yaw,pitch,roll,vel}
   * @param {GameSim} sim
   * @param {CameraRig} rig
   */
  render(rs, sim, rig, dt, opts) {
    this.clock += dt; this.frameNo++;
    const t = this.clock;
    this.rockUniforms.uTime.value = t; models.shaderTime.value = t;
    // sub
    this.sub.position.set(...rs.pos);
    this.sub.rotation.set(rs.pitch, rs.yaw, rs.roll, "YXZ");
    this.sub.userData.prop.rotation.z += dt * (4 + 26 * Math.abs(opts.thrust));
    const cockpit = rig.mode === "cockpit";
    // fade the hull when the boom is squeezed very short so it never fills the screen
    const fade = cockpit ? 0 : Math.max(0, Math.min(1, (rig.boom - 1.4) / 2.2));
    this.sub.visible = fade > 0.02;
    if (fade !== this._subFade) {
      this._subFade = fade;
      for (const [m, tr, op, dw] of this.sub.userData.base) { const was = m.transparent; m.transparent = fade < 1 || tr; m.opacity = op * fade; m.depthWrite = dw && fade >= 1; if (was !== m.transparent) m.needsUpdate = true; }
    }

    // headlight on the gimbal direction
    const { axis } = axes(rs.yaw, rs.pitch), h = this.head;
    _v.set(...axis);
    const nose = (this._nose ||= new THREE.Vector3()).set(...rs.pos).addScaledVector(_v, SUB.halfLen + 0.9); nose.y -= 0.25;
    const aim = (this._aim ||= new THREE.Vector3()).set(...sim.aimDir).normalize();
    h.position.copy(nose); h.target.position.copy(nose).addScaledVector(aim, 30);
    // auto-iris: ease the lamp down when it faces a nearby wall, so close rock keeps its detail
    const gap = this.world.march(nose.x, nose.y, nose.z, aim.x, aim.y, aim.z, 24), iris = Math.min(1, 0.08 + (gap / 24) ** 1.3);
    this._iris = (this._iris ?? iris) + (iris - (this._iris ?? iris)) * Math.min(1, 0.001 + dt * 6);
    const flick = (this.flashT > 0 ? 1.35 : 1) * this._iris; h.intensity = 1300 * flick;
    const v = this.post.mVol.uniforms;
    v.hP.value.copy(nose); v.hD.value.copy(aim); v.hC.value.setRGB(1.0, 0.76, 0.50).multiplyScalar(0.27 * flick * (cockpit ? 0.45 : 1)); v.hCos.value.set(Math.cos(HEAD_ANGLE * 0.92), Math.cos(HEAD_ANGLE * 0.40));
    const S = this.fx.snowU; S.hP.value.copy(nose); S.hD.value.copy(aim);
    this.hullLight.position.set(rs.pos[0] + 1.2, rs.pos[1] + 3.4, rs.pos[2]); this.hullLight.intensity = cockpit ? 0 : 16;
    this.fill.position.set(rig.pos[0] * 0.5 + rs.pos[0] * 0.5, rs.pos[1] + 1.8, rig.pos[2] * 0.5 + rs.pos[2] * 0.5); this.fill.intensity = cockpit ? 14 : 34;
    this.flashT = Math.max(0, this.flashT - dt);
    this.flash.intensity = this.flashT * 420;

    // sonar ring
    const sa = t - (this._sonarStart ?? -99), R = sa * SONAR.speed;
    this.rockUniforms.uSonarR.value = R;
    this.rockUniforms.uSonarA.value = R < SONAR.range ? 1 : Math.max(0, 1 - (sa - SONAR.range / SONAR.speed) / 1.6);

    // entities
    this._entities(sim, dt, t, rs);
    // membrane dissolves once the seal breaks
    if (this.membrane) {
      if (sim.flags.has("sealBroken")) this.membraneFade = Math.max(0, this.membraneFade - dt * 0.8);
      this.membrane.visible = this.membraneFade > 0.01;
      this.membrane.scale.setScalar(0.3 + 0.7 * this.membraneFade);
      this.membrane.position.y = this.level.seal.pos[1] + Math.sin(t * 1.4) * 0.12;
    }
    for (const j of this.jellies) { const o = j.userData.home, i = o[0]; j.position.set(o[0] + Math.sin(t * 0.11 + i) * 1.4, o[1] + Math.sin(t * 0.17 + i * 2) * 1.1, o[2] + Math.cos(t * 0.09 + i) * 1.4); j.rotation.set(Math.sin(t * 0.3 + i) * 0.22, 0, Math.cos(t * 0.26 + i) * 0.22); }

    // camera
    const cam = this.camera;
    cam.position.set(...rig.pos);
    if (rig.shake > 0 && !opts.reducedMotion && opts.shake) {
      const k = rig.shake * 0.25;
      cam.position.x += (Math.random() - 0.5) * k; cam.position.y += (Math.random() - 0.5) * k;
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(rig.look[0], rig.look[1], rig.look[2]);
    cam.rotateZ(-rig.roll);
    const fov = cockpit ? opts.fov + (CAMERA.cockpitFov - CAMERA.fov) : opts.fov;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.near = cockpit ? 0.05 : 0.08;


    if (this._lastPos && this._lastPos.distanceTo(this.sub.position) > 25) this._snapMood = true;   // restart / checkpoint
    if (!this._lastPos) this._snapMood = true;
    (this._lastPos ||= new THREE.Vector3()).copy(this.sub.position);
    this._mood(this.sub.position, dt, t); this._glow(this.sub.position, t);
    S.uAmb.value.copy(this.hemi.color).multiplyScalar(0.16); S.uDen.value = this.scene.fog.density; S.uPx.value = this.canvas.height / (2 * Math.tan(cam.fov * Math.PI / 360));

    this.fx.update(dt, t, cam, rs, opts);
    if (this.frameNo % this.quality.shadowEvery === 0) this.renderer.shadowMap.needsUpdate = true;
    this.post.render(this.scene, cam, dt);
  }

  _entities(sim, dt, t, rs) {
    const sp = rs.pos;
    let active = 0;
    for (const [, v] of this.entityViews) {
      const { obj, e } = v;
      const d = Math.hypot(e.pos[0] - sp[0], e.pos[1] - sp[1], e.pos[2] - sp[2]);
      const alive = e.alive || e.state === "telling";
      if (!alive) {
        if (v.deathT < 0 && (e.state === "dead" || e.state === "taken")) v.deathT = 0;
        if (v.deathT >= 0) { v.deathT += dt; const k = Math.max(0, 1 - v.deathT * 4); obj.scale.setScalar(k * (e.type === "warden" ? 1 : 1)); obj.visible = k > 0.01; }
        else obj.visible = false;
        continue;
      }
      obj.visible = d < 150;
      if (!obj.visible) continue;
      active++;
      obj.scale.setScalar(1);
      switch (e.type) {
        case "salvage": case "relic": case "repair": case "recorder":
          obj.position.set(e.pos[0], e.pos[1] + Math.sin(t * 1.5 + e.phase) * 0.25, e.pos[2]);
          obj.rotation.y += dt * (e.type === "relic" ? 1.2 : 0.5);
          break;
        case "mine": {
          obj.position.set(e.pos[0], e.pos[1] + Math.sin(t * 0.8 + e.phase) * 0.2, e.pos[2]);
          const core = obj.userData.core;
          const arming = e.state === "arming";
          const blink = arming ? (Math.sin(t * (10 + (1.5 - e.timer) * 18)) > 0 ? 1 : 0.25) : 0.35 + 0.15 * Math.sin(t * 2 + e.phase);
          core.material.color.setRGB(1, arming ? 0.22 : 0.16, 0.05).multiplyScalar(blink * (arming ? 9 : 4.5)); v.pulse = blink * (arming ? 3 : 1);
          core.scale.set(1, arming ? 1 + (1.5 - e.timer) * 1.2 : 1, 1);
          obj.rotation.y += dt * 0.3;
          break;
        }
        case "lurker": case "warden": this._eelView(v, e, t); break;
        case "shade": {
          obj.position.set(...e.pos);
          const frozen = e.state === "frozen";
          const u = obj.userData;
          const sp2 = [sp[0] - e.pos[0], sp[1] - e.pos[1], sp[2] - e.pos[2]];
          obj.rotation.y = Math.atan2(-sp2[0], -sp2[2]);
          obj.rotation.x = -0.35; obj.rotation.order = "YXZ";
          const hex = frozen ? 0xe8dcff : e.state === "stalk" ? 0xb060ff : 0x7a55d8;
          for (const m of u.mats) { m.uniforms.uC.value.lerp(_c.setHex(hex), Math.min(1, dt * 8)); m.uniforms.uK.value = frozen ? 3.0 + Math.sin(t * 30) * 0.4 : e.state === "stalk" ? 2.4 : 1.6; m.uniforms.uBeat.value = frozen ? 0 : 2.6; }
          u.core.material.color.setHex(hex); u.core.material.opacity = frozen ? 0.9 : 0.4;
          break;
        }
        case "seal": {
          obj.position.set(...e.pos);
          const k = 1 + Math.sin(t * 3 + e.phase) * 0.08;
          obj.userData.core.scale.setScalar(k * (0.72 + 0.09 * e.hp)); v.pulse = 0.7 + 0.3 * Math.sin(t * 3 + e.phase);
          obj.rotation.y += dt * 0.4;
          break;
        }
        case "boulder":
          obj.position.set(...e.pos); obj.rotation.x += dt * 1.3; obj.rotation.z += dt * 0.7;
          obj.visible = e.state === "falling";
          break;
      }
    }
    this.activeEntities = active;
  }

  _eelView(v, e, t) {
    const { obj } = v, u = obj.userData, d = e.dir;
    obj.position.set(0, 0, 0);
    u.head.position.set(...e.pos);
    u.head.lookAt(e.pos[0] - d[0], e.pos[1] - d[1], e.pos[2] - d[2]);
    const tell = e.state === "tell", rec = e.state === "recover";
    u.jaw.rotation.x = tell ? -0.55 - Math.sin(t * 20) * 0.08 : e.state === "lunge" ? -0.8 : -0.12 - Math.sin(t * 1.6 + e.phase) * 0.06;
    for (const eye of u.eyes) {
      eye.material.color.setHex(tell || e.state === "lunge" ? 0xff2a10 : rec ? 0x7fffe0 : 0xffb020).multiplyScalar(tell ? 9 : 5);
      eye.scale.setScalar(tell ? 1.3 + Math.sin(t * 25) * 0.2 : rec ? 1.15 : 1);
    }
    models.updateEel(obj, e, t);
  }

  sonarPulse(pos) { this.rockUniforms.uSonarO.value.set(...pos); this._sonarStart = this.clock; }
  muzzleFlash() { this.flash.position.copy(this._nose || this.sub.position); this.flashT = Math.max(this.flashT, 0.05); }
  bigFlash(p) { this.flash.position.set(...p); this.flashT = 0.35; }

  info() {
    const i = this.renderer.info, s = this.post.stats || { calls: 0, tris: 0 };
    return { calls: s.calls, tris: s.tris, geos: i.memory.geometries, tex: i.memory.textures, dpr: this.dpr, chunks: this.chunks.length, entities: this.activeEntities || 0, dressing: this.dressCount };
  }
}

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
