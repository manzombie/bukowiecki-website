/* audio.js — every sound is synthesised here; there are no audio files.
 * Two parts: layered one-shot effects, and a small band that plays one of six
 * scores and adds players as the fighting gets thicker. */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mtof = (m) => 440 * 2 ** ((m - 69) / 12);
// bpm, root (midi), scale, chord degrees per bar, kick / bass patterns over 16 steps, lead tone
const SONGS = [
  { bpm: 112, root: 45, scale: [0, 2, 3, 5, 7, 8, 10], ch: [0, 5, 2, 6], kick: "x...x...x...x...", bass: "x.xx..x.x.xx..x.", tone: "triangle", arp: [0, 2, 4, 7, 4, 2, 9, 4] },
  { bpm: 116, root: 43, scale: [0, 2, 3, 5, 7, 9, 10], ch: [0, 3, 0, 6], kick: "x...x...x...x.x.", bass: "x..x..x.x..x.xx.", tone: "square", arp: [0, 4, 7, 4, 2, 4, 9, 7] },
  { bpm: 120, root: 40, scale: [0, 1, 4, 5, 7, 8, 10], ch: [0, 0, 1, 6], kick: "x..x..x.x..x..x.", bass: "x..x..x.x..x..x.", tone: "sawtooth", arp: [0, 1, 2, 4, 2, 1, 6, 4] },
  { bpm: 128, root: 38, scale: [0, 2, 3, 5, 7, 8, 11], ch: [0, 5, 3, 4], kick: "x...x...x...x...", bass: "xxx.xxx.xxx.xxx.", tone: "sawtooth", arp: [0, 7, 4, 7, 2, 7, 4, 9] },
  { bpm: 124, root: 41, scale: [0, 2, 3, 5, 7, 8, 10], ch: [0, 6, 5, 6], kick: "x...x...x...x...", bass: "..x...x...x...xx", tone: "square", arp: [0, 4, 7, 11, 7, 4, 9, 7] },
  { bpm: 126, root: 48, scale: [0, 2, 4, 5, 7, 9, 11], ch: [0, 4, 5, 3], kick: "x...x...x...x...", bass: "x.xx.xx.x.xx.xx.", tone: "triangle", arp: [0, 2, 4, 7, 9, 7, 4, 2] },
];

export class Audio {
  constructor() { this.vol = { music: 0.7, sfx: 0.9 }; this.level = 0; this.song = null; this.last = {}; this.chain = 0; }
  start() {
    if (this.c) { if (this.c.state === "suspended") this.c.resume().catch(() => {}); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.c = new A({ latencyHint: "interactive" }), g = (v, to) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.16; lim.connect(c.destination);
    this.master = g(0.6, lim); this.duck = g(1, this.master); this.music = g(this.vol.music * 0.5, this.duck); this.sfx = g(this.vol.sfx, this.master);
    // hall: decaying stereo noise
    const n = c.sampleRate * 2.4 | 0, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += ((Math.random() * 2 - 1) - lp) * (0.75 - 0.6 * t); d[i] = lp * (1 - t) ** 3.2; } } const rv = c.createConvolver(); rv.buffer = ir; rv.connect(g(0.5, this.master)); this.rev = rv; this.sfxRev = g(0.55, rv); this.musRev = g(0.4, rv);
    const dl = c.createDelay(1); dl.delayTime.value = 0.36; const fb = g(0.36), dlf = c.createBiquadFilter(); dlf.type = "lowpass"; dlf.frequency.value = 2600; dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(this.music); this.delay = g(0.4, dl); this.dl = dl;
    const mk = (f) => { const L = c.sampleRate * 2, b = c.createBuffer(1, L, c.sampleRate), d = b.getChannelData(0); f(d); return b; }; this.white = mk((d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }); this.brown = mk((d) => { let v = 0; for (let i = 0; i < d.length; i++) { v = (v + (Math.random() * 2 - 1) * 0.05) * 0.995; d[i] = v * 5; } const e = 4000; for (let i = 0; i < e; i++) { const k = i / e; d[i] = d[i] * k + d[d.length - e + i] * (1 - k); } });
    this._loops(); this._timer = setInterval(() => this._tick(), 25);
  }
  get t() { return this.c.currentTime; }
  setVol(k, v) { this.vol[k] = v; if (!this.c) return; if (k === "music") this.music.gain.setTargetAtTime(v * 0.5, this.t, 0.05); else this.sfx.gain.setTargetAtTime(v, this.t, 0.05); }
  suspend() { this.c?.suspend().catch(() => {}); } resume() { this.c?.resume().catch(() => {}); }

  // ------------------------------------------------------------- voices ----
  _out(pan, rev = 0.25, bus = this.sfx) { const c = this.c, g = c.createGain(); let o = g; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -0.85, 0.85); g.connect(p); o = p; } o.connect(bus); if (rev) { const r = c.createGain(); r.gain.value = rev; o.connect(r); r.connect(bus === this.music ? this.musRev : this.sfxRev); } return g; }
  _env(p, t, v, a, d) { p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(v, t + a); p.exponentialRampToValueAtTime(0.0001, t + a + d); }
  tone(o) { const c = this.c, t = (o.at ?? this.t) + (o.dl || 0), s = c.createOscillator(), g = c.createGain(), dur = (o.a || 0.002) + o.d; s.type = o.w || "sine"; s.frequency.setValueAtTime(Math.max(18, o.f), t); if (o.f2) s.frequency.exponentialRampToValueAtTime(Math.max(18, o.f2), t + (o.sw || dur)); if (o.det) s.detune.value = o.det; this._env(g.gain, t, o.v, o.a || 0.002, o.d); let n = s; if (o.lp) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.Q.value = o.q || 1; f.frequency.setValueAtTime(o.lp, t); if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + dur); s.connect(f); n = f; } n.connect(g); g.connect(o.out); s.start(t); s.stop(t + dur + 0.03); return s; }
  noise(o) { const c = this.c, t = (o.at ?? this.t) + (o.dl || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), dur = (o.a || 0.002) + o.d; s.buffer = o.brown ? this.brown : this.white; s.loop = true; f.type = o.ft || "lowpass"; f.Q.value = o.q || 0.8; f.frequency.setValueAtTime(o.f, t); if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + dur); this._env(g.gain, t, o.v, o.a || 0.002, o.d); s.connect(f); f.connect(g); g.connect(o.out); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.03); }
  _gate(k, gap) { const t = this.t; if (t - (this.last[k] ?? -9) < gap) return true; this.last[k] = t; return false; }
  dip(v, back = 0.5) { const g = this.duck.gain, t = this.t; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, 0.012); g.setTargetAtTime(1, t + 0.09, back / 3); }

  boom(pan, r) { // four layers: crack, body, sub, rubble
    const o = this._out(pan, 0.35), k = clamp(r / 3, 0.25, 1.4), v = 0.34 + k * 0.4; this.noise({ out: o, f: 7000, f2: 900, d: 0.07, v: v * 0.7, ft: "bandpass", q: 0.5 }); this.noise({ out: o, f: 2400 - k * 900, f2: 70, d: 0.3 + k * 0.7, v }); this.tone({ out: o, f: 150 - k * 40, f2: 30, d: 0.28 + k * 0.6, v: v * 1.1 }); this.noise({ out: o, dl: 0.08, f: 900, f2: 160, d: 0.5 + k, v: v * 0.3, brown: true, ft: "bandpass" }); this.tone({ out: o, f: 900 + Math.random() * 700, f2: 240, d: 0.12, v: 0.05, w: "square" }); if (k > 0.55) this.dip(1 - k * 0.45, 0.5); }

  play(type, e = {}, pan = 0) {
    if (!this.c || this.c.state !== "running") return; const T = (o) => this.tone(o), N = (o) => this.noise(o), J = 0.96 + Math.random() * 0.08;
    switch (type) {
      case "shot": { if (this._gate("shot", 0.05)) return; const o = this._out(pan, 0.05), w = e.w || 1; T({ out: o, f: (1250 + w * 60) * J, f2: 260, d: 0.075, v: 0.055, w: "sawtooth", lp: 4200, lp2: 700 }); T({ out: o, f: 330 * J, f2: 90, d: 0.06, v: 0.10 }); N({ out: o, f: 5200, d: 0.02, v: 0.045, ft: "highpass" }); if (w > 3) T({ out: o, f: 640 * J, f2: 120, d: 0.09, v: 0.05, w: "square", lp: 1800 }); break; }
      case "seeker": if (this._gate("seek", 0.2)) return; N({ out: this._out(pan, 0.2), f: 700, f2: 3400, d: 0.28, v: 0.09, ft: "bandpass", q: 2 }); break;
      case "hit": { if (this._gate("hit", 0.035)) return; const o = this._out(pan, 0.06); T({ out: o, f: (e.crit ? 2300 : 1500) * J, f2: 700, d: 0.05, v: e.crit ? 0.09 : 0.045, w: "triangle" }); N({ out: o, f: 3400, d: 0.03, v: 0.05, ft: "bandpass", q: 3 }); break; }
      case "tink": if (this._gate("tink", 0.06)) return; T({ out: this._out(pan, 0.3), f: 3100 * J, d: 0.09, v: 0.035 }); T({ out: this._out(pan, 0.3), f: 4730 * J, d: 0.06, v: 0.02 }); break;
      case "kill": if (e.type === "floe") { const o = this._out(pan, 0.3); N({ out: o, f: 5000, f2: 700, d: 0.22, v: 0.22, ft: "bandpass" }); for (let i = 0; i < 5; i++) T({ out: o, dl: i * 0.022, f: 1700 + Math.random() * 2600, d: 0.05, v: 0.03 }); } else { if (this._gate("boom", 0.03)) return; this.boom(pan, e.r || 1.3); } break;
      case "shard": { if (this._gate("shard", 0.028)) return; const now = this.t; this.chain = now - (this.lastShard || 0) < 0.6 ? Math.min(15, this.chain + 1) : 0; this.lastShard = now; const S = this.song || SONGS[0], P = [0, 2, 4, 5 % 7, 6 % 7], n = this.chain, m = S.root + 36 + S.scale[P[n % 5]] + 12 * Math.floor(n / 5), o = this._out(pan, 0.3); T({ out: o, f: mtof(m), d: 0.16, v: 0.045, w: "triangle" }); T({ out: o, f: mtof(m + 12), d: 0.09, v: 0.02 }); break; }
      case "graze": if (this._gate("graze", e.wall ? 0.14 : 0.05)) return; N({ out: this._out(pan, 0.2), f: 2600, f2: 7800, d: 0.10, v: e.wall ? 0.025 : 0.10, ft: "bandpass", q: 4 }); if (!e.wall) T({ out: this._out(pan, 0.2), f: 1900, f2: 2900, d: 0.06, v: 0.03 }); break;
      case "surgeFull": [0, 4, 7, 12].forEach((k, i) => T({ out: this._out(0, 0.5), dl: i * 0.06, f: mtof(74 + k), d: 0.3, v: 0.07, w: "triangle" })); break;
      case "surge": { const o = this._out(0, 0.6); this.dip(0.25, 1.4); T({ out: o, f: 38, f2: 95, a: 0.10, d: 1.5, v: 0.75 }); N({ out: o, f: 300, f2: 6500, a: 0.18, d: 1.3, v: 0.5, ft: "bandpass", q: 0.6 }); N({ out: o, f: 240, a: 0.05, d: 1.6, v: 0.6, brown: true }); T({ out: o, f: 220, f2: 880, a: 0.05, d: 0.7, v: 0.10, w: "sawtooth", lp: 500, lp2: 5000 }); break; }
      case "hurt": { const o = this._out(pan * 0.5, 0.3); this.dip(0.3, 0.9); N({ out: o, f: 3800, f2: 200, d: 0.4, v: 0.5 }); T({ out: o, f: 240, f2: 42, d: 0.45, v: 0.5, w: "sawtooth", lp: 1500, lp2: 200 }); T({ out: o, f: 620, f2: 410, dl: 0.07, d: 0.18, v: 0.10, w: "square" }); T({ out: o, f: 520, f2: 310, dl: 0.22, d: 0.2, v: 0.09, w: "square" }); break; }
      case "dead": { const o = this._out(0, 0.8); this.dip(0.05, 3); this.boom(0, 4); T({ out: o, f: 420, f2: 28, d: 1.9, v: 0.35, w: "sawtooth", lp: 2400, lp2: 90 }); N({ out: o, dl: 0.2, f: 500, f2: 90, d: 2, v: 0.4, brown: true }); break; }
      case "eshot": { if (this._gate("eshot", 0.05)) return; const o = this._out(pan, 0.2); T({ out: o, f: (e.big ? 420 : 620) * J, f2: 130, d: 0.12, v: 0.06, w: "square", lp: 1900 }); break; }
      case "ering": if (this._gate("ering", 0.15)) return; T({ out: this._out(pan, 0.4), f: 300, f2: 760, d: 0.26, v: 0.075, w: "sawtooth", lp: 900, lp2: 2600 }); break;
      case "tell": T({ out: this._out(pan, 0.2), f: 980, d: 0.07, v: 0.07, w: "square", lp: 3000 }); T({ out: this._out(pan, 0.2), dl: 0.11, f: 980, d: 0.07, v: 0.07, w: "square", lp: 3000 }); break;
      case "arm": for (let i = 0; i < 6; i++) T({ out: this._out(pan, 0.1), dl: 0.6 * (1 - (1 - i / 6) ** 1.6), f: 1500 + i * 140, d: 0.035, v: 0.07, w: "square", lp: 4000 }); break;
      case "charge": N({ out: this._out(pan, 0.3), f: 600, f2: 2600, d: 0.6, v: 0.18, ft: "bandpass", q: 1.4 }); T({ out: this._out(pan, 0.2), f: 85, f2: 210, d: 0.55, v: 0.13, w: "sawtooth", lp: 900 }); break;
      case "launch": T({ out: this._out(pan, 0.4), f: 160, f2: 420, d: 0.35, v: 0.11, w: "sawtooth", lp: 1400 }); break;
      case "gateOn": T({ out: this._out(pan, 0.3), f: 110, d: 0.9, v: 0.10, w: "sawtooth", lp: 2600, lp2: 400 }); N({ out: this._out(pan, 0.3), f: 5200, d: 0.12, v: 0.09, ft: "highpass" }); break;
      case "gateOff": T({ out: this._out(pan, 0.4), f: 700, f2: 60, d: 0.4, v: 0.12, w: "sawtooth", lp: 2000 }); break;
      case "beam": { const o = this._out(pan, 0.4); T({ out: o, f: 92, d: 1.6, a: 0.02, v: 0.17, w: "sawtooth", lp: 2400, lp2: 700 }); T({ out: o, f: 93.4, d: 1.6, a: 0.02, v: 0.15, w: "sawtooth", lp: 1800 }); N({ out: o, f: 4200, d: 1.4, v: 0.07, ft: "bandpass", q: 2 }); break; }
      case "fizz": if (this._gate("fizz", 0.045)) return; N({ out: this._out(pan, 0.2), f: 6200, d: 0.06, v: 0.04, ft: "highpass" }); break;
      case "springBurst": this.boom(pan, 3.2); for (let i = 0; i < 9; i++) T({ out: this._out(pan, 0.7), dl: i * 0.04, f: 500 + Math.random() * 1900, f2: 1500 + Math.random() * 1800, d: 0.1, v: 0.045 }); break;
      case "drained": T({ out: this._out(pan, 0.3), f: 640, f2: 1280, d: 0.16, v: 0.08 }); break;
      case "arc": N({ out: this._out(pan, 0.3), f: 7200, d: 0.13, v: 0.14, ft: "highpass" }); T({ out: this._out(pan, 0.3), f: 1700, f2: 160, d: 0.13, v: 0.08, w: "sawtooth" }); break;
      case "weapon": { this.dip(0.5, 1); [0, 4, 7, 12, 16, 19].forEach((k, i) => { T({ out: this._out(0, 0.5), dl: i * 0.055, f: mtof(62 + k), d: 0.34, v: 0.085, w: "sawtooth", lp: 3600, lp2: 800 }); }); T({ out: this._out(0, 0.5), dl: 0.33, f: 73, d: 0.7, v: 0.35 }); break; }
      case "heal": [0, 7, 12].forEach((k, i) => T({ out: this._out(0, 0.5), dl: i * 0.08, f: mtof(67 + k), d: 0.4, v: 0.09, w: "triangle" })); break;
      case "shieldUp": T({ out: this._out(0, 0.4), f: 330, f2: 660, d: 0.3, v: 0.07 }); break;
      case "shieldHit": T({ out: this._out(pan, 0.6), f: 880, f2: 220, d: 0.5, v: 0.18, w: "triangle" }); N({ out: this._out(pan, 0.5), f: 3400, f2: 700, d: 0.3, v: 0.16, ft: "bandpass" }); break;
      case "mult": T({ out: this._out(0, 0.35), f: mtof(70 + (e.m || 1)), d: 0.13, v: 0.06, w: "square", lp: 2800 }); T({ out: this._out(0, 0.35), dl: 0.07, f: mtof(77 + (e.m || 1)), d: 0.2, v: 0.06, w: "square", lp: 2800 }); break;
      case "boss": { this.dip(0.3, 2.5); const o = this._out(0, 0.8); for (let i = 0; i < 3; i++) { T({ out: o, dl: i * 0.62, f: 196, f2: 185, a: 0.03, d: 0.5, v: 0.17, w: "sawtooth", lp: 1200 }); T({ out: o, dl: i * 0.62, f: 98, f2: 92, a: 0.03, d: 0.55, v: 0.2, w: "sawtooth", lp: 800 }); T({ out: o, dl: i * 0.62, f: 277, f2: 262, a: 0.03, d: 0.5, v: 0.10, w: "sawtooth", lp: 1500 }); } break; }
      case "coreOpen": { const o = this._out(0, 0.8); this.dip(0.25, 1.2); T({ out: o, f: 55, f2: 220, a: 0.3, d: 0.8, v: 0.3, w: "sawtooth", lp: 400, lp2: 3400 }); N({ out: o, f: 500, f2: 4200, a: 0.2, d: 0.7, v: 0.22, ft: "bandpass" }); this.boom(0, 2.4); break; }
      case "dam": { const o = this._out(0, 0.9); this.dip(0.08, 3.6); this.boom(0, 5); T({ out: o, f: 70, f2: 24, a: 0.01, d: 3.2, v: 0.9 }); N({ out: o, f: 1600, f2: 300, a: 0.3, d: 3.6, v: 0.7, brown: true }); N({ out: o, f: 900, f2: 5200, a: 0.8, d: 2.6, v: 0.32, ft: "bandpass", q: 0.5 }); for (let i = 1; i < 7; i++) N({ out: o, dl: i * 0.2 + Math.random() * 0.1, f: 1400, f2: 80, d: 0.5, v: 0.34 }); break; }
      case "clear": { const S = this.song || SONGS[0]; [0, 2, 4, 7, 9, 11, 14].forEach((k, i) => { const m = S.root + 24 + S.scale[k % 7] + 12 * Math.floor(k / 7); T({ out: this._out((i - 3) * 0.12, 0.8), dl: i * 0.09, f: mtof(m), d: 0.9, v: 0.09, w: "triangle" }); T({ out: this._out(0, 0.8), dl: i * 0.09, f: mtof(m + 12), d: 0.4, v: 0.03, w: "sawtooth", lp: 3000 }); }); break; }
      case "thunder": { const o = this._out((Math.random() - 0.5) * 1.2, 0.9); N({ out: o, dl: 0.25, f: 2600, f2: 90, d: 0.5, v: 0.35 }); N({ out: o, dl: 0.4, f: 420, f2: 60, a: 0.1, d: 3.2, v: 0.7, brown: true }); break; }
      case "star": T({ out: this._out(0, 0.6), f: mtof(76 + (e.i || 0) * 4), d: 0.5, v: 0.12, w: "triangle" }); T({ out: this._out(0, 0.6), f: mtof(88 + (e.i || 0) * 4), d: 0.3, v: 0.05 }); break;
      case "ui": T({ out: this._out(0, 0.15), f: 760, f2: 1100, d: 0.06, v: 0.06, w: "triangle" }); break;
      case "go": T({ out: this._out(0, 0.5), f: 260, f2: 1040, d: 0.3, v: 0.12, w: "sawtooth", lp: 900, lp2: 5000 }); N({ out: this._out(0, 0.5), f: 500, f2: 5000, d: 0.5, v: 0.12, ft: "bandpass" }); break;
    }
  }

  // --------------------------------------------------- engine, water, rain ----
  _loops() {
    const c = this.c, L = this.loop = {}, src = (b) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s; }, g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; }, f = (t, fr, q, to) => { const n = c.createBiquadFilter(); n.type = t; n.frequency.value = fr; n.Q.value = q; n.connect(to); return n; };
    L.eng = g(0, this.sfx); L.ef = f("lowpass", 500, 2, L.eng); L.o = [1, 1.006, 0.5].map((k, i) => { const o = c.createOscillator(); o.type = i < 2 ? "sawtooth" : "sine"; o.frequency.value = 80 * k; o.connect(i < 2 ? L.ef : L.eng); o.start(); return [o, k]; });
    L.wat = g(0, this.sfx); L.wf = f("bandpass", 900, 0.5, L.wat); src(this.white).connect(L.wf); L.low = g(0, this.sfx); src(this.brown).connect(f("lowpass", 260, 0.6, L.low)); L.rain = g(0, this.sfx); src(this.white).connect(f("highpass", 3600, 0.4, L.rain));
    L.sip = g(0, this.sfx); L.so = c.createOscillator(); L.so.type = "triangle"; L.so.frequency.value = 400; L.so.connect(L.sip); L.so.start(); const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 13; lg.gain.value = 70; lfo.connect(lg); lg.connect(L.so.frequency); lfo.start();
    L.al = g(0, this.sfx); L.ao = c.createOscillator(); L.ao.type = "square"; L.ao.frequency.value = 660; L.ao.connect(f("lowpass", 1600, 1, L.al)); L.ao.start();
  }
  /** called every frame while playing; null silences the loops */
  frame(g, B) {
    if (!this.c) return; const L = this.loop, t = this.t, set = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k); if (!g || g.state === "dead" || g.state === "clear") { for (const k of ["eng", "sip", "al"]) set(L[k].gain, 0, 0.1); set(L.wat.gain, g ? 0.03 : 0, 0.4); set(L.low.gain, g ? 0.08 : 0, 0.4); set(L.rain.gain, 0, 0.5); return; }
    const p = g.p, v = g.speed / 20, f = 62 + v * 34 + Math.abs(p.bank) * 16 + p.vy * 0.6; for (const [o, k] of L.o) set(o.frequency, f * k); set(L.ef.frequency, 320 + v * 420 + Math.abs(p.bank) * 260); set(L.eng.gain, p.charge > 0 ? 0.045 : 0.02); set(L.wat.gain, 0.022 + v * 0.02 + Math.abs(p.bank) * 0.03); set(L.wf.frequency, 700 + v * 700 + Math.abs(p.bank) * 900); set(L.low.gain, g.state === "burst" ? 0.8 : 0.13); set(L.rain.gain, B?.weather === "rain" ? 0.05 : B?.weather === "drizzle" ? 0.025 : 0, 0.5);
    set(L.sip.gain, p.sip ? 0.05 : 0, 0.03); set(L.so.frequency, 300 + p.charge * 9, 0.03); set(L.al.gain, p.charge < 25 && !p.sip && (t * (p.charge < 10 ? 4 : 2.2)) % 1 < 0.35 ? 0.022 : 0, 0.008);
    const heat = clamp(g.enemies.length / 9 + g.bullets.length / 26 + (g.mult - 1) * 0.09, 0, 1); this.level += ((g.state === "boss" ? 1 : heat) - this.level) * 0.012;
  }

  // -------------------------------------------------------------- the band ----
  playSong(i, boss = false) { const s = i === null ? null : SONGS[i % SONGS.length]; if (s === this.song && boss === this.boss) return; this.song = s; this.boss = boss; this.step = 0; if (this.c) { this.next = this.t + 0.08; if (s) this.dl.delayTime.value = 45 / s.bpm; } }
  _tick() { if (!this.song || this.c.state !== "running") return; if (!this.next || this.next < this.t - 0.3) this.next = this.t + 0.05; const s = 15 / (this.song.bpm * (this.boss ? 1.08 : 1)); while (this.next < this.t + 0.14) { this._beat(this.step, this.next, s); this.step++; this.next += s; } }
  _beat(n, t, dt) {
    const S = this.song, B = this.boss, i = n % 16, bar = Math.floor(n / 16), deg = (B ? [0, 0, 1, 6] : S.ch)[bar % 4], L = this.level, phr = bar % 8, note = (d, oct = 0) => S.root + 12 * (oct + Math.floor(d / 7)) + S.scale[((d % 7) + 7) % 7], T = (o) => this.tone({ at: t, ...o }), N = (o) => this.noise({ at: t, ...o }), M = (r = 0, pan = 0) => this._out(pan, r, this.music);
    const swing = i % 2 ? dt * 0.06 : 0; t += swing;
    if ((bar > 0 || B) && S.kick[i] === "x" && !(phr === 7 && i > 11)) { const o = M(); T({ out: o, f: 165, f2: 44, sw: 0.09, d: 0.26, v: 0.8 }); N({ out: o, f: 3200, d: 0.012, v: 0.2 }); const g = this.duck.gain; if (g.value > 0.9) { g.setTargetAtTime(0.8, t, 0.008); g.setTargetAtTime(1, t + 0.06, 0.06); } }
    if ((bar > 1 || B) && (i === 4 || i === 12) || (phr === 7 && i > 11 && bar > 1)) { const o = M(0.35); N({ out: o, f: 1900, d: 0.16, v: 0.30, ft: "bandpass", q: 0.7 }); T({ out: o, f: 210, f2: 150, d: 0.09, v: 0.22, w: "triangle" }); }
    if (L > 0.12 || B || bar > 3) { if (i % 2 === 0 || L > 0.5) N({ out: M(0, i % 4 ? 0.25 : -0.2), f: 8200, d: i % 4 === 2 ? 0.09 : 0.03, v: i % 4 === 2 ? 0.12 : 0.06, ft: "highpass" }); }
    if (S.bass[i] === "x" || (B && i % 2 === 0)) { const m = note(deg, -1) + (i % 8 === 6 ? 12 : 0), o = M(); T({ out: o, f: mtof(m), d: dt * 1.7, v: 0.34, w: "sawtooth", lp: 260 + L * 900 + (i % 4 ? 0 : 300), lp2: 120, q: 5 }); T({ out: o, f: mtof(m), d: dt * 1.6, v: 0.36 }); }
    if (i === 0) { for (const d of [0, 2, 4, 6]) for (const k of [-7, 7]) T({ out: M(0.7, k * 0.06), f: mtof(note(deg + d, 1)), det: k, a: 0.35, d: dt * 17, v: 0.028 + (B ? 0.01 : 0), w: "sawtooth", lp: 500 + L * 1300, lp2: 380 }); }
    if (bar > 0 && (i % 2 === 0 || L > 0.35)) { const a = S.arp[(n + bar) % 8], o = M(0.3, Math.sin(n * 0.7) * 0.5); o.connect(this.delay); T({ out: o, f: mtof(note(deg + a, 2)), d: 0.13, v: 0.055 + L * 0.02, w: S.tone, lp: 1300 + L * 3000, lp2: 700 }); }
    // lead: a two-bar call and answer, made from the chord so it is never wrong
    if ((L > 0.3 || bar % 16 > 7) && bar > 3) { const P = [[0, 4], [3, 6], [6, 7], [10, 6], [12, 4]], Q = [[0, 2], [4, 4], [8, 3], [11, 2], [14, 0]]; for (const [st, d] of bar % 2 ? Q : P) if (st === i) { const o = M(0.6, 0.1); o.connect(this.delay); const f = mtof(note(deg + d + (phr > 3 ? 2 : 0), 2)); T({ out: o, f, d: dt * 3.4, a: 0.012, v: 0.075, w: "sawtooth", lp: 2600, lp2: 900 }); T({ out: o, f, det: 9, d: dt * 3.4, a: 0.012, v: 0.05, w: "square", lp: 1900, lp2: 700 }); } }
    if (B && i % 8 === 0) T({ out: M(0.5), f: mtof(note(bar % 2 ? 1 : 0, 0)), d: dt * 6, v: 0.10, w: "sawtooth", lp: 900, lp2: 200 });
  }
}
