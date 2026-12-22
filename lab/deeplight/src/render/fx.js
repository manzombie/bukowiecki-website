/* fx.js — pooled visual effects: marine snow, light-pulse beams, sparks,
 * explosion shells, dust columns, bubbles.
 * Every pool is allocated once; nothing is created per shot. */

import * as THREE from "three";

function dotTexture() {
  const s = 64, c = document.createElement("canvas"); c.width = c.height = s;
  const x = c.getContext("2d");
  const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,0.45)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Fx {
  constructor(scene, view) {
    this.scene = scene; this.view = view;
    this.tex = dotTexture();
    this._beams(); this._sparks(); this._shells();
    this.snow = null; this.dust = [];
    this.bubbleT = 0;
  }

  setQuality(q) {
    this._snow(q.snow);
    this.sparkCap = q.sparks;
  }

  // ------------------------------------------------------------- snow ----
  /** marine snow: wrapped round the camera and lit by the real headlight cone, all in the shader */
  _snow(count) {
    if (this.snow) { this.scene.remove(this.snow); this.snow.geometry.dispose(); }
    const B = 46, pos = new Float32Array(count * 3), seed = new Float32Array(count);
    for (let i = 0; i < pos.length; i++) pos[i] = Math.random() * B;
    for (let i = 0; i < count; i++) seed[i] = Math.random();
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("seed", new THREE.BufferAttribute(seed, 1));
    this.snowU ||= { uT: { value: 0 }, uPx: { value: 600 }, uAmb: { value: new THREE.Color() }, hP: { value: new THREE.Vector3() }, hD: { value: new THREE.Vector3(0, 0, -1) }, uDen: { value: 0.02 } };
    this.snowMat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.snowU,
      vertexShader: `attribute float seed; uniform float uT, uPx, uDen; uniform vec3 hP, hD, uAmb; varying vec3 vC; varying float vS;
        void main(){ float B = ${B.toFixed(1)}; vec3 p = position + vec3(sin(uT*0.21 + seed*50.0)*0.6, -uT*(0.10 + seed*0.16), cos(uT*0.17 + seed*70.0)*0.6);
          p = mod(p - cameraPosition + B*0.5, B) - B*0.5 + cameraPosition; vec4 mv = viewMatrix*vec4(p, 1.0); float d = -mv.z;
          vec3 l = p - hP; float ld = length(l), c = dot(l/ld, hD); float beam = (smoothstep(0.80, 0.99, c)*1.0 + smoothstep(0.955, 1.0, c)*2.2)/(1.0 + ld*ld*0.012)*step(0.3, ld);
          float edge = 1.0 - smoothstep(B*0.36, B*0.5, length(p - cameraPosition)); float big = seed*seed*seed;
          vC = (uAmb*0.55 + vec3(1.0, 0.86, 0.66)*beam*1.5)*(0.35 + seed*0.9)*edge*exp(-uDen*d)*smoothstep(0.5, 2.2, d);
          float sz = (0.028 + big*0.075)*uPx/max(d, 0.1); vS = clamp(sz, 1.4, 26.0); vC *= min(1.0, (sz*sz)/(vS*vS)*1.0 + 0.05); gl_PointSize = vS; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: "varying vec3 vC; varying float vS; void main(){ float r = length(gl_PointCoord - 0.5)*2.0; float a = 1.0 - smoothstep(vS > 7.0 ? 0.45 : 0.1, 1.0, r); gl_FragColor = vec4(vC*a, 1.0); }" });
    this.snow = new THREE.Points(g, this.snowMat); this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  // ------------------------------------------------------------ beams ----
  _beams() {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); geo.translate(0, 0.5, 0); geo.rotateX(Math.PI / 2);   // unit length along +z
    this.beamPool = [];
    for (let i = 0; i < 8; i++) {
      const core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 7.4, 5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      const halo = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.5, 0.4), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
      const g = new THREE.Group(); g.add(core, halo); g.visible = false; this.scene.add(g);
      this.beamPool.push({ g, core, halo, life: 0 });
    }
    this.beamI = 0;
  }
  beam(from, to) {
    const b = this.beamPool[this.beamI++ % this.beamPool.length];
    const a = new THREE.Vector3(...from), c = new THREE.Vector3(...to);
    const len = a.distanceTo(c);
    b.g.position.copy(a); b.g.lookAt(c);
    b.core.scale.set(0.09, 0.09, len); b.halo.scale.set(0.32, 0.32, len);
    b.life = 0.14; b.g.visible = true;
  }

  // ----------------------------------------------------------- sparks ----
  _sparks() {
    const N = 600;
    this.sp = { N, pos: new Float32Array(N * 3), vel: new Float32Array(N * 3), life: new Float32Array(N), col: new Float32Array(N * 3), i: 0 };
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.sp.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.sp.col, 3));
    this.sparkPts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.24, map: this.tex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.sparkPts.frustumCulled = false; this.scene.add(this.sparkPts);
    this.sparkCap = 350;
  }
  burst(p, color, n = 20, speed = 6, life = 0.7) {
    const s = this.sp, c = new THREE.Color(color);
    n = Math.min(n, this.sparkCap);
    for (let k = 0; k < n; k++) {
      const i = s.i++ % s.N;
      s.pos[i * 3] = p[0]; s.pos[i * 3 + 1] = p[1]; s.pos[i * 3 + 2] = p[2];
      const u = Math.random() * 2 - 1, th = Math.random() * 6.283, r = Math.sqrt(1 - u * u), v = speed * (0.3 + Math.random() * 0.7);
      s.vel[i * 3] = r * Math.cos(th) * v; s.vel[i * 3 + 1] = u * v; s.vel[i * 3 + 2] = r * Math.sin(th) * v;
      s.life[i] = life * (0.5 + Math.random() * 0.5);
      s.col[i * 3] = c.r * 3; s.col[i * 3 + 1] = c.g * 3; s.col[i * 3 + 2] = c.b * 3;
    }
  }
  bubbles(p, n = 2) {
    const s = this.sp;
    for (let k = 0; k < n; k++) {
      const i = s.i++ % s.N;
      s.pos[i * 3] = p[0] + (Math.random() - 0.5) * 0.4; s.pos[i * 3 + 1] = p[1] + (Math.random() - 0.5) * 0.4; s.pos[i * 3 + 2] = p[2] + (Math.random() - 0.5) * 0.4;
      s.vel[i * 3] = (Math.random() - 0.5) * 0.5; s.vel[i * 3 + 1] = 1.2 + Math.random(); s.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
      s.life[i] = 1.6; s.col[i * 3] = 0.14; s.col[i * 3 + 1] = 0.24; s.col[i * 3 + 2] = 0.30;
    }
  }

  // ----------------------------------------------------------- shells ----
  _shells() {
    const geo = new THREE.SphereGeometry(1, 40, 28);
    this.shells = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(0xff7a30) }, uA: { value: 0 }, uK: { value: 0 } },
        vertexShader: "varying vec3 vN, vP, vO; void main(){ vO = position; vN = normalMatrix*normal; vec4 m = modelViewMatrix*vec4(position,1.0); vP = m.xyz; gl_Position = projectionMatrix*m; }",
        fragmentShader: "varying vec3 vN, vP, vO; uniform vec3 uC; uniform float uA, uK; float n(vec3 p){ return sin(p.x*7.0+sin(p.y*9.0))*sin(p.y*8.0+sin(p.z*7.0))*sin(p.z*9.0+sin(p.x*8.0)); } void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vP))); float fire = smoothstep(uK*1.1-0.35, uK*1.1+0.25, 0.5+0.5*n(vO*1.3+uK*2.0)); gl_FragColor = vec4(uC*(pow(f,2.5)*2.6 + fire*(1.0-uK)*1.3)*uA, 1.0); }" }));
      m.visible = false; this.scene.add(m); this.shells.push({ m, t: 1, r: 1, dur: 0.5 });
    }
    this.shellI = 0;
  }
  shell(p, radius, color = 0xff7a30, dur = 0.5) {
    const s = this.shells[this.shellI++ % this.shells.length];
    s.m.position.set(...p); s.m.material.uniforms.uC.value.setHex(color); s.t = 0; s.r = radius; s.dur = dur; s.m.visible = true;
  }

  // --------------------------------------------- dust (rockfall tells) ----
  dustColumn(p, dur) { this.dust.push({ p: [...p], t: 0, dur }); }

  // ----------------------------------------------------------- update ----
  update(dt, t, cam, rs, opts) {
    this.snowU.uT.value = t;
    for (const b of this.beamPool) if (b.life > 0) {
      b.life -= dt; const k = Math.max(0, b.life / 0.14);
      b.core.material.opacity = k; b.halo.material.opacity = k * 0.35;
      if (b.life <= 0) b.g.visible = false;
    }
    const s = this.sp;
    let any = false;
    for (let i = 0; i < s.N; i++) {
      if (s.life[i] <= 0) continue;
      any = true;
      s.life[i] -= dt;
      const damp = Math.exp(-3 * dt);
      s.vel[i * 3] *= damp; s.vel[i * 3 + 1] *= damp; s.vel[i * 3 + 2] *= damp;
      s.pos[i * 3] += s.vel[i * 3] * dt; s.pos[i * 3 + 1] += s.vel[i * 3 + 1] * dt; s.pos[i * 3 + 2] += s.vel[i * 3 + 2] * dt;
      if (s.life[i] <= 0) { s.pos[i * 3 + 1] = -1e5; }
      else { const f = Math.min(1, s.life[i] * 2); s.col[i * 3] *= 0.995; s.col[i * 3 + 1] *= 0.99; s.col[i * 3 + 2] *= 0.99; if (f < 0.2) { s.col[i * 3] *= 0.9; s.col[i * 3 + 1] *= 0.9; s.col[i * 3 + 2] *= 0.9; } }
    }
    if (any || this._sparkDirty) {
      this.sparkPts.geometry.attributes.position.needsUpdate = true;
      this.sparkPts.geometry.attributes.color.needsUpdate = true;
      this._sparkDirty = any;
    }
    for (const sh of this.shells) if (sh.m.visible) {
      sh.t += dt / sh.dur;
      sh.m.scale.setScalar(sh.r * (0.2 + 0.8 * Math.sqrt(Math.min(1, sh.t))));
      sh.m.material.uniforms.uA.value = Math.max(0, 1 - sh.t); sh.m.material.uniforms.uK.value = sh.t;
      if (sh.t >= 1) sh.m.visible = false;
    }
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i]; d.t += dt;
      if (Math.random() < dt * 40) this.burst([d.p[0] + (Math.random() - 0.5) * 2, d.p[1] - Math.random() * 2, d.p[2] + (Math.random() - 0.5) * 2], 0x8a7d66, 1, 1.5, 1.4);
      if (d.t > d.dur) this.dust.splice(i, 1);
    }
    // propeller wash
    // propeller wash only when the tail is well away from the lens (cockpit view / wide shots)
    this.bubbleT -= dt;
    if (opts.thrust && this.bubbleT <= 0 && rs.tail && cam.position.distanceTo({ x: rs.tail[0], y: rs.tail[1], z: rs.tail[2], isVector3: true }) > 9) { this.bubbles(rs.tail, 1); this.bubbleT = 0.08; }
  }
}
