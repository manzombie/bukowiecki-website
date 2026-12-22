/* game.js — the whole game with no pixels in it.
 *
 * World: x across the river, s along it (metres). The camera window starts at
 * cam and scrolls; "fly" things (player, shots, wasps, bosses) live in the
 * camera's frame, everything on the water drifts past. The sim appends plain
 * events to this.events; the view, HUD and audio read them. */

import { River, rng, clamp, lerp, smooth } from "./river.js";
import { LEVELS } from "./levels.js";

export const VIEW = { back: 6, front: 47, pMin: 3, pMax: 31 };      // window around cam, and how far up the player may push
export const PERKS = {
  rapid:   { name: "Hot Barrels",   text: "Fire 20% faster",                       max: 4, icon: "≋" },
  hull:    { name: "Double Keel",   text: "+1 hull and a full repair",             max: 3, icon: "◈" },
  tank:    { name: "Deep Cells",    text: "Charge drains 18% slower",              max: 3, icon: "▮" },
  magnet:  { name: "Undertow",      text: "Pull shards from much further away",    max: 2, icon: "◎" },
  surge:   { name: "Spring Tide",   text: "Surge fills 35% faster",                max: 3, icon: "≈" },
  seeker:  { name: "Minnows",       text: "+1 homing torpedo per volley",          max: 3, icon: "➹" },
  wing:    { name: "Wingman",       text: "A drone flies and fires beside you",    max: 2, icon: "✦" },
  pierce:  { name: "Needle Rounds", text: "Shots pass through one more target",    max: 2, icon: "↟" },
  crit:    { name: "Weak Points",   text: "15% chance of triple damage",           max: 3, icon: "✸" },
  arc:     { name: "Live Wire",     text: "Kills arc lightning to a neighbour",    max: 2, icon: "ϟ" },
  shield:  { name: "Bow Wave",      text: "Shrugs off a hit every 16 seconds",     max: 2, icon: "◠" },
  thirst:  { name: "Long Drink",    text: "Springs fill twice as fast",            max: 1, icon: "❖" },
};
export const ENEMY = {
  nipper:  { r: 1.35, hp: 2,  score: 50 },  wasp:    { r: 1.15, hp: 1.5, score: 70, fly: 1 }, magpie: { r: 1.4, hp: 6, score: 400, fly: 1 },
  buoy:    { r: 1.2,  hp: 2,  score: 40 },  barge:   { r: 2.7,  hp: 26,  score: 350 },         gun:    { r: 1.6, hp: 9,  score: 160 },
  sawfish: { r: 1.15, hp: 4,  score: 120 }, lamprey: { r: 1.5,  hp: 15,  score: 420 },         pylon:  { r: 1.5, hp: 13, score: 180 },
  spinner: { r: 1.9,  hp: 17, score: 280, fly: 1 }, carrier: { r: 3.2, hp: 62, score: 900, fly: 1 }, floe: { r: 1.8, hp: 5, score: 20 },
  turret:  { r: 2.0,  hp: 30, score: 500, fly: 1, boss: 1 }, laser: { r: 2.0, hp: 40, score: 600, fly: 1, boss: 1 }, hatch: { r: 2.1, hp: 40, score: 600, fly: 1, boss: 1 }, bspin: { r: 2.1, hp: 40, score: 600, fly: 1, boss: 1 }, core: { r: 3.1, hp: 120, score: 4000, fly: 1, boss: 1 },
};
let ID = 1;
export const newRun = () => ({ level: 0, score: 0, perks: {}, weapon: 1, hull: 4, shards: 0, continues: 0, best: 1 });

export class Game {
  constructor(run, levelIndex) {
    this.run = run; this.li = levelIndex; this.spec = LEVELS[levelIndex]; this.river = new River(this.spec);
    this.R = rng(this.spec.seed * 77 + 5); this.events = []; this.t = 0; this.state = "play"; this.hard = 1 + levelIndex * 0.12 + (run.loop || 0) * 0.9; this.mercy = 0;
    const P = (k) => run.perks[k] || 0; this.P = P;
    this.maxHull = 4 + P("hull");
    this.p = { x: 0, y: 9, vx: 0, vy: 0, bank: 0, hull: clamp(run.hull, 1, this.maxHull), charge: 100, surge: this.li ? 30 : 0, inv: 2, fire: 0, seek: 0, shield: P("shield") ? 1 : 0, shieldT: 0, weapon: run.weapon, starve: 0, sip: 0 };
    this.cam = 0; this.speed = this.spec.speed; this.score = run.score; this.combo = 0; this.comboT = 0; this.mult = 1; this.maxMult = 1;
    this.stats = { hits: 0, kills: 0, seen: 0, grazes: 0, shards: 0, time: 0 };
    this.shots = []; this.bullets = []; this.enemies = []; this.picks = []; this.springs = []; this.links = []; this.wave = null; this.boss = null; this.burstT = 0;
    this._script();
  }
  emit(type, o) { this.events.push({ type, ...o }); }
  get ps() { return this.cam + this.p.y; }

  // ------------------------------------------------------------ level script ----
  _script() {
    const { spec, river, R } = this, q = [];
    const total = Object.values(spec.pool).reduce((a, b) => a + b, 0), pick = () => { let k = R() * total; for (const [n, w] of Object.entries(spec.pool)) if ((k -= w) < 0) return n; return "nippers"; };
    let last = "", s = 62;
    while (s < spec.len - 95) { let k = pick(); if (k === last && R() < 0.75) k = pick(); if ((k === "gate" || k === "barge") && river.at(s).ir > river.at(s).il) k = "wasps"; q.push({ s, k }); last = k; const heavy = { carrier: 1.7, barge: 1.25, spinner: 1.15, lamprey: 1.2 }[k] || 1; s += spec.gap * heavy * (0.8 + R() * 0.45) * (1.15 - 0.3 * (s / spec.len)); }
    // springs: always reachable, closer together when the water is fast
    const every = spec.speed * (this.li > 6 ? 6.3 : 7.2); for (let d = 95; d < spec.len - 60; d += every * (0.85 + R() * 0.3)) q.push({ s: d, k: "spring" });
    // weapon cores arrive on a fleeing magpie
    q.push({ s: spec.len * (this.li ? 0.4 : 0.2), k: "magpie" }); if (this.li % 3 === 0) q.push({ s: spec.len * 0.72, k: "magpie" });
    this.script = q.sort((a, b) => a.s - b.s); this.si = 0;
  }
  _x(s, f) { // f in 0..1 across the open water, split round islands
    const b = this.river.at(s); if (b.ir <= b.il) return lerp(b.l + 2.2, b.r - 2.2, f); const [l, r] = f < 0.5 ? [b.l, b.il] : [b.ir, b.r]; return lerp(l + 2, r - 2, (f * 2) % 1); }
  add(type, x, s, o = {}) { const d = ENEMY[type], e = { id: ID++, type, x, s, vx: 0, vs: 0, r: d.r, hp: d.hp * (d.boss ? 1 : this.hard), t: 0, ph: this.R() * 6.28, fly: !!d.fly, flash: 0, ...o }; if (o.hp && !d.boss) e.hp = o.hp * this.hard; e.max = e.hp; this.enemies.push(e); if (type !== "floe" && !d.boss) this.stats.seen++; this.emit("spawn", { e }); return e; }

  _spawn(k, s) {
    const R = this.R, L = this.li, F = VIEW.front;
    switch (k) {
      case "nippers": { const n = 3 + (R() * 2 | 0) + (L > 4 ? 1 : 0), f = R() * 0.5; for (let i = 0; i < n; i++) this.add("nipper", this._x(s + i * 4.2, (f + i * 0.17) % 1), s + i * 4.2, { dir: i % 2 ? 1 : -1, v: 4 + L * 0.45 }); break; }
      case "wasps": { const n = 4 + Math.min(4, L >> 1), side = R() < 0.5 ? -1 : 1, kind = R() * 3 | 0; for (let i = 0; i < n; i++) this.add("wasp", side * 26, F + 4, { kind, side, wait: i * 0.24, i, n, y: F + 4 }); break; }
      case "magpie": this.add("magpie", 0, 0, { y: F + 3, side: R() < 0.5 ? -1 : 1 }); break;
      case "buoys": { const n = 5 + (R() * 3 | 0), a = R(); for (let i = 0; i < n; i++) this.add("buoy", this._x(s + i * 3.2, (a + i * 0.23 + R() * 0.1) % 1), s + i * 3.2 + R() * 2); break; }
      case "floes": { const n = 4 + (R() * 3 | 0); for (let i = 0; i < n; i++) { const r = 1.3 + R() * 1.4; this.add("floe", this._x(s + i * 5, R()), s + i * 5, { r, hp: r * 2.6, rot: R() * 6, vr: (R() - 0.5) * 0.5 }); } if (R() < 0.6) this.add("nipper", this._x(s + 8, 0.5), s + 8, { dir: 1, v: 5 }); break; }
      case "guns": { const both = L > 3 || R() < 0.5, sd = R() < 0.5 ? -1 : 1; for (const side of both ? [-1, 1] : [sd]) { const at = s + (side === sd ? 0 : 7), b = this.river.at(at); this.add("gun", side < 0 ? b.l - 2.3 : b.r + 2.3, at, { side, cd: 0.6 + R() * 0.6 }); } break; }
      case "barge": { const b = this.river.at(s); this.add("barge", b.c, s, { cd: 1.2, v: this.spec.speed * 0.42 }); break; }
      case "sawfish": { const n = 2 + (L > 5 ? 1 : 0) + (R() < 0.4 ? 1 : 0); for (let i = 0; i < n; i++) this.add("sawfish", this._x(s + i * 5, (R() * 0.4 + i * 0.35) % 1), s + i * 5, { mode: 0 }); break; }
      case "lamprey": { const e = this.add("lamprey", this._x(s, 0.5), s + 6, { trail: [], n: 9 + (L >> 2), w: 0.8 + R() * 0.3 }); for (let i = 0; i < 200; i++) e.trail.push([e.x, e.s + i * 0.2]); break; }
      case "gate": { const b = this.river.at(s), id = ID++; const a = this.add("pylon", b.l + 0.9, s, { gate: id, side: -1 }), c = this.add("pylon", b.r - 0.9, s, { gate: id, side: 1 }); this.links.push({ a, b: c, t: R() * 1.5, on: false, warn: false }); break; }
      case "spinner": this.add("spinner", 0, 0, { y: F + 4, ty: 27 + R() * 8, tx: (R() - 0.5) * 14, cd: 1.3, a: 0, life: 11 }); break;
      case "carrier": this.add("carrier", 0, 0, { y: F + 6, ty: 34, cd: 1.6, life: 20 }); break;
      case "spring": { const x = this._x(s, R()); this.springs.push({ id: ID++, x, s, r: 3.4, left: 78, hp: 18, t: 0, dead: false }); break; }
    }
  }

  // ------------------------------------------------------------------- step ----
  /** inp: {x, y: -1..1, fire, surge, tx, ty (optional pointer target in x / y-window)} */
  step(dt, inp) {
    this.t += dt; if (this.state === "play" || this.state === "boss") this.stats.time += dt;
    if (this.state === "dead" || this.state === "clear") { this._world(dt); return; }
    const p = this.p, P = this.P, river = this.river, spec = this.spec;
    // --- throttle: pushing up the screen runs the river faster
    const thr = lerp(0.8, 1.38, (p.y - VIEW.pMin) / (VIEW.pMax - VIEW.pMin)); let want = spec.speed * thr;
    const stop = spec.len - 37;
    if (this.state === "boss" || this.cam > stop - 30) want = Math.min(want, Math.max(0, (stop - this.cam) * 1.1));
    if (this.state === "burst") want = 34 + this.burstT * 12;
    this.speed += (want - this.speed) * Math.min(1, dt * 3.2); this.cam += this.speed * dt;
    if (this.state === "play" && this.cam > stop - 4) this._bossStart();
    // --- craft: quick, weighty enough to carve
    let ax = inp.x || 0, ay = inp.y || 0;
    if (inp.tx !== undefined) { ax = clamp((inp.tx - p.x) * 0.45, -1.25, 1.25); ay = clamp((inp.ty - p.y) * 0.4, -1.2, 1.2); }
    const starving = p.charge <= 0, vm = starving ? 0.6 : 1;
    if (this.state !== "burst") { p.vx += (ax * 27 * vm - p.vx) * Math.min(1, dt * 11); p.vy += (ay * 21 * vm - p.vy) * Math.min(1, dt * 9); } else { p.vx += ((0 - p.x) * 1.5 - p.vx) * dt * 3; p.vy += (16 - p.vy) * dt; }
    p.x += p.vx * dt; p.y = clamp(p.y + p.vy * dt, VIEW.pMin, this.state === "burst" ? 80 : VIEW.pMax); p.bank += (clamp(p.vx / 27, -1, 1) - p.bank) * Math.min(1, dt * 9);
    p.inv = Math.max(0, p.inv - dt);
    if (this.state !== "burst") {
      const d = river.land(p.x, this.ps) + 1.0;
      if (d > 0) { const [lo, hi] = river.channel(p.x, this.ps), mid = (lo + hi) / 2, dir = Math.sign(mid - p.x) || 1; const b = river.at(this.ps); // push out along x toward open water
        if (hi - lo > 2.4) { p.x = clamp(p.x, lo + 1.0, hi - 1.0); } else p.x += dir * dt * 30; p.vx = dir * Math.max(6, Math.abs(p.vx) * 0.4); this._hurt("bank", p.x - dir, this.ps); this.emit("scrape", { x: p.x - dir * 1.2, s: this.ps }); void b; }
      else if (d > -1.3) { this._graze(dt * 9, p.x, this.ps, true); }
    }
    // --- charge
    if (this.state === "play" || this.state === "boss") {
      p.charge = Math.max(0, p.charge - dt * 3.05 * (1 - 0.18 * P("tank")));
      // never strand the player: low on charge with no spring ahead, one surfaces
      if ((this.mercy -= dt) < 0 && p.charge < 34 && !this.springs.some((w) => w.left > 20 && w.s > this.ps + 1)) { this.mercy = 6; const at = this.cam + VIEW.front + 1; this.springs.push({ id: ID++, x: this.state === "boss" ? clamp(p.x, -13, 13) : this._x(at, this.R()), s: this.state === "boss" ? this.cam + 32 : at, r: 3.4, left: 60, hp: 18, t: 0, dead: false, vs: this.state === "boss" ? -6 : 0 }); }
      if (starving) { p.starve += dt; if (p.starve > 2.2) { p.starve = 0; p.inv = 0; this._hurt("starve", p.x, this.ps); } } else p.starve = 0;
      if (P("shield") && !p.shield && (p.shieldT += dt) > 16 - (P("shield") - 1) * 6) { p.shield = 1; p.shieldT = 0; this.emit("shieldUp"); }
      this._fire(dt, inp);
      if (inp.surge && p.surge >= 100 && !this.wave) { p.surge = 0; this.wave = { s: this.ps, t: 0, hit: new Set() }; this.emit("surge", { x: p.x, s: this.ps }); p.inv = Math.max(p.inv, 1); }
    }
    if ((this.comboT -= dt) <= 0 && this.combo) { this.combo = Math.max(0, this.combo - 6); this.comboT = 0.7; this._mult(); }
    while (this.state === "play" && this.si < this.script.length && this.script[this.si].s < this.cam + VIEW.front + 8) { const q = this.script[this.si++]; this._spawn(q.k, q.s); }
    if (this.boss) this._boss(dt);
    this._world(dt);
    if (this.state === "burst") { this.burstT += dt; if (this.burstT > 3.4) { this.state = "clear"; this._finish(); } }
  }

  _fire(dt, inp) {
    const p = this.p, P = this.P; p.fire -= dt; p.seek -= dt;
    if (!inp.fire) return;
    const w = p.weapon, y = p.y + 1.8, dmg = 1 + (w >= 5 ? 0.35 : 0), shot = (dx, vx, k = 0, d = dmg) => { const c = Math.random() < 0.15 * P("crit"); this.shots.push({ id: ID++, x: p.x + dx, y: y - Math.abs(dx) * 0.4, vx, vy: 74, d: c ? d * 3 : d, c, pierce: P("pierce") + (k === 1 ? 1 : 0), k, t: 0, hit: null }); };
    if (p.fire <= 0) {
      p.fire = 0.125 * Math.pow(0.82, P("rapid"));
      if (w === 1) { shot(-0.45, 0); shot(0.45, 0); } else if (w === 2) { shot(0, 0, 1, dmg * 1.3); shot(-0.95, -1.5); shot(0.95, 1.5); } else if (w === 3) { shot(-0.45, 0, 1); shot(0.45, 0, 1); shot(-1.1, -5); shot(1.1, 5); } else { shot(0, 0, 1, dmg * 1.6); shot(-0.8, -1, 0); shot(0.8, 1, 0); shot(-1.3, -8); shot(1.3, 8); if (w >= 5) { shot(-1.5, -15, 0, 0.8); shot(1.5, 15, 0, 0.8); } }
      for (let i = 0; i < P("wing"); i++) { const sx = i ? 1 : -1; this.shots.push({ id: ID++, x: p.x + sx * 3.4, y: p.y - 0.4, vx: 0, vy: 74, d: 0.8, pierce: 0, k: 2, t: 0 }); }
      this.emit("shot", { x: p.x, s: this.ps, w });
    }
    if (P("seeker") && p.seek <= 0) { p.seek = 0.85; for (let i = 0; i < P("seeker"); i++) { const sx = i % 2 ? 1 : -1; this.shots.push({ id: ID++, x: p.x + sx, y: p.y, vx: sx * (12 + i * 4), vy: 10, d: 3.2, pierce: 0, k: 3, t: 0 }); } this.emit("seeker", { x: p.x, s: this.ps }); }
  }

  // ------------------------------------------------------------- everything ----
  _world(dt) {
    const p = this.p, cam = this.cam, river = this.river, alive = this.state === "play" || this.state === "boss";
    // enemies
    for (const e of this.enemies) { if (e.dead) continue; e.t += dt; e.flash = Math.max(0, e.flash - dt * 7); this._ai(e, dt); if (e.fly && !e.boss) e.s = cam + e.y; }
    // laser gates
    for (const g of this.links) { if (g.a.dead || g.b.dead) { if (!g.off) { g.off = true; g.on = g.warn = false; this.emit("gateOff", { x: g.a.x, x2: g.b.x, s: g.a.s }); } continue; } g.t += dt; const c = g.t % 3.0; g.warn = c > 1.25 && c <= 1.75; const on = c > 1.75; if (on && !g.on && g.a.s < cam + 46 && g.a.s > cam) this.emit("gateOn", { x: g.a.x, s: g.a.s }); g.on = on; if (on && alive && Math.abs(g.a.s - this.ps) < 0.9 && p.x > g.a.x && p.x < g.b.x) this._hurt("laser", p.x, this.ps); }
    // my shots
    for (const b of this.shots) {
      b.t += dt;
      if (b.k === 3) { let best = null, bd = 900; for (const e of this.enemies) { if (e.dead || e.type === "floe" || e.locked) continue; const ds = e.s - cam - b.y, d = (e.x - b.x) ** 2 + ds * ds; if (d < bd && ds > -6 && ds < 42) { bd = d; best = e; } } if (best && b.t > 0.12) { const a = Math.atan2(best.x - b.x, best.s - cam - b.y), v = Math.min(52, 16 + b.t * 70); b.vx += (Math.sin(a) * v - b.vx) * Math.min(1, dt * 7); b.vy += (Math.cos(a) * v - b.vy) * Math.min(1, dt * 7); } else b.vy += 40 * dt; }
      b.x += b.vx * dt; b.y += b.vy * dt; if (b.y > VIEW.front + 3 || b.y < -8 || Math.abs(b.x) > 60 || b.t > 4) { b.dead = true; continue; }
      const s = cam + b.y;
      for (const e of this.enemies) {
        if (e.dead || e.s > cam + VIEW.front + 1.5) continue; const rr = e.r + 0.45;
        let hit = Math.abs(e.x - b.x) < rr && (e.x - b.x) ** 2 + (e.s - s) ** 2 < rr * rr + b.vy * dt * 0.6;
        if (!hit && e.type === "lamprey") for (let k = 1; k < e.n; k++) { const q = e.trail[Math.min(e.trail.length - 1, k * 8)]; if (q && (q[0] - b.x) ** 2 + (q[1] - s) ** 2 < 1.5) { hit = true; break; } }
        if (!hit || (b.hit && b.hit.includes(e.id))) continue;
        if (e.locked) { b.dead = true; this.emit("tink", { x: b.x, s }); break; }
        this._damage(e, b.d, b.x, s, b.c); if (b.pierce-- > 0) (b.hit ||= []).push(e.id); else { b.dead = true; break; }
      }
      if (b.dead) continue;
      for (const w of this.springs) if (!w.dead && w.left > 0 && (w.x - b.x) ** 2 + (w.s - s) ** 2 < 5) { b.dead = true; w.hp -= b.d; w.flash = 1; if (w.hp <= 0) this._burstSpring(w); break; }
    }
    // their shots
    for (const b of this.bullets) {
      b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y < -9 || b.y > VIEW.front + 8 || Math.abs(b.x) > 48 || b.t > 9) { b.dead = true; continue; }
      if (!alive) continue; const d2 = (b.x - p.x) ** 2 + (b.y - p.y) ** 2;
      if (d2 < (b.r + 0.62) ** 2) { b.dead = true; this._hurt("shot", b.x, cam + b.y); } else if (d2 < 7.5 && !b.g) { b.g = true; this._graze(4, b.x, cam + b.y); }
    }
    // surge wave
    if (this.wave) { const w = this.wave; w.t += dt; w.s += (this.speed + 62) * dt; for (const b of this.bullets) if (!b.dead && cam + b.y < w.s) { b.dead = true; this.emit("fizz", { x: b.x, s: cam + b.y }); this.score += 5; } for (const e of this.enemies) if (!e.dead && !w.hit.has(e.id) && e.s < w.s + 1 && e.s > cam - 2) { w.hit.add(e.id); if (!e.locked) this._damage(e, 15 + this.li * 1.2, e.x, e.s); } if (w.t > 1.0) this.wave = null; }
    // springs
    p.sip = 0;
    for (const w of this.springs) { w.t += dt; w.flash = Math.max(0, (w.flash || 0) - dt * 5); if (w.vs) w.s += w.vs * dt; if (w.dead || !alive || w.left <= 0) continue; if ((w.x - p.x) ** 2 + (w.s - this.ps) ** 2 < (w.r + 0.6) ** 2 && p.charge < 100) { const g = Math.min(w.left, 85 * (1 + this.P("thirst")) * dt); w.left -= g; p.charge = Math.min(100, p.charge + g); p.sip = 1; if (w.left <= 0) this.emit("drained", { x: w.x, s: w.s }); } }
    // pickups
    const mag = 6 + this.P("magnet") * 6;
    for (const k of this.picks) { k.t += dt; k.s += k.vs * dt; k.x += k.vx * dt; k.vs *= 1 - 2.5 * dt; k.vx *= 1 - 2.5 * dt; const dx = p.x - k.x, ds = this.ps - k.s, d = Math.hypot(dx, ds); if (alive && k.t > 0.25 && d < mag || this.state === "burst") { const v = 30 + this.speed + (mag - Math.min(d, mag)) * 5; k.x += dx / (d || 1) * v * dt; k.s += ds / (d || 1) * v * dt; } if (alive || this.state === "burst") if (d < 1.9) { k.dead = true; this._take(k); } if (k.s < cam - 9) k.dead = true; }
    // bodies
    if (alive) for (const e of this.enemies) { if (e.dead || e.type === "gun" || (e.boss && e.type !== "core")) continue; let d = Math.hypot(e.x - p.x, e.s - this.ps) - e.r - 0.7; if (e.type === "lamprey") for (let k = 1; k < e.n; k++) { const q = e.trail[Math.min(e.trail.length - 1, k * 8)]; if (q) d = Math.min(d, Math.hypot(q[0] - p.x, q[1] - this.ps) - 1.5); } if (d < 0) { this._hurt("ram", (e.x + p.x) / 2, (e.s + this.ps) / 2); if (!e.boss && e.type !== "lamprey") this._damage(e, 8, e.x, e.s); } else if (d < 1.5 && !e.grz) { e.grz = true; this._graze(6, e.x, e.s); } }
    // tidy
    const gone = cam - 12; for (const e of this.enemies) if (!e.dead && !e.boss && ((!e.fly && e.s < gone - (e.type === "lamprey" ? 14 : 0)) || e.away)) { e.dead = true; e.lost = true; }
    const live = (a) => { let n = 0; for (const o of a) if (!o.dead) a[n++] = o; a.length = n; };
    live(this.shots); live(this.bullets); live(this.picks); live(this.enemies); this.springs = this.springs.filter((w) => w.s > gone && !w.dead); this.links = this.links.filter((g) => g.a.s > gone && !g.off);
  }

  shoot(e, a, v, o = {}) { this.bullets.push({ id: ID++, x: e.x + (o.ox || 0), y: e.s - this.cam + (o.oy || 0), vx: Math.sin(a) * v, vy: Math.cos(a) * v, r: o.r || 0.42, k: o.k || 0, t: 0 }); }
  aim(e, spread = 0) { return Math.atan2(this.p.x - e.x, this.ps - e.s) + spread; }
  _ai(e, dt) {
    const p = this.p, L = this.li, bv = 15 + L * 0.78, cam = this.cam, y = e.s - cam, fight = this.state === "play" || this.state === "boss", near = y < VIEW.front - 2 && y > 5;
    switch (e.type) {
      case "nipper": { const [lo, hi] = this.river.channel(e.x, e.s); e.x += e.dir * e.v * dt; if (e.x > hi - 1.8) { e.x = hi - 1.8; e.dir = -1; } if (e.x < lo + 1.8) { e.x = lo + 1.8; e.dir = 1; } if (L > 2 && fight && near && y > 12 && !e.shot && e.t > 1 + e.ph * 0.25) { e.shot = 1; this.shoot(e, this.aim(e), bv); this.emit("eshot", { x: e.x, s: e.s }); } break; }
      case "floe": e.rot += e.vr * dt; break;
      case "buoy": { const d = Math.hypot(e.x - p.x, e.s - this.ps); if (d < 5.2 && !e.arm && fight) { e.arm = 0.001; this.emit("arm", { x: e.x, s: e.s }); } if (e.arm) { e.arm += dt; if (e.arm > 0.75) this._kill(e, true); } break; }
      case "gun": e.cd -= dt; e.a = this.aim(e); if (fight && near && y > 10 && e.cd < 0) { e.cd = Math.max(1.05, 2.0 - L * 0.09); this.shoot(e, e.a, bv + 1); if (L > 5) { this.shoot(e, e.a - 0.18, bv + 1); this.shoot(e, e.a + 0.18, bv + 1); } this.emit("eshot", { x: e.x, s: e.s, big: 1 }); } break;
      case "barge": { const [lo, hi] = this.river.channel(e.x, e.s); e.s += e.v * dt; e.x += (clamp((lo + hi) / 2 + Math.sin(e.t * 0.7) * 3, lo + 3, hi - 3) - e.x) * dt * 1.5; e.a = this.aim(e); e.cd -= dt; if (fight && near && e.cd < 0) { e.n = (e.n || 0) + 1; this.shoot(e, e.a + (e.n % 3 - 1) * 0.12, bv, { r: 0.5 }); this.emit("eshot", { x: e.x, s: e.s, big: 1 }); e.cd = e.n % 3 ? 0.17 : 1.7 - L * 0.06; } break; }
      case "sawfish": if (e.mode === 0 && y < 36) { e.mode = 1; e.tw = 0.65; this.emit("tell", { x: e.x, s: e.s }); } else if (e.mode === 1) { e.tw -= dt; e.x += (p.x - e.x) * dt * 0.9; if (e.tw < 0) { e.mode = 2; this.emit("charge", { x: e.x, s: e.s }); } } else if (e.mode === 2) { e.vs = Math.max(-(19 + L), (e.vs || 0) - 46 * dt); e.s += e.vs * dt; e.vx += clamp((p.x - e.x) * 2, -9, 9) * dt * (y > p.y ? 1 : 0); e.vx *= 1 - dt; e.x += e.vx * dt; const [lo, hi] = this.river.channel(e.x, e.s); e.x = clamp(e.x, lo + 1, hi - 1); } break;
      case "lamprey": { const [lo, hi] = this.river.channel(e.x, e.s - 3), amp = Math.max(1, (hi - lo) / 2 - 2.2); if (y < 44) { e.s -= (4.5 + L * 0.3) * dt; const tx = (lo + hi) / 2 + Math.sin(e.t * e.w * 1.7 + e.ph) * amp; e.x += (tx - e.x) * Math.min(1, dt * 3.4); } const h = e.trail[0]; if (Math.hypot(e.x - h[0], e.s - h[1]) > 0.2) { e.trail.unshift([e.x, e.s]); if (e.trail.length > 200) e.trail.pop(); } e.cd = (e.cd ?? 1) - dt; if (fight && near && y > 12 && e.cd < 0) { e.cd = 1.5; for (const k of [-0.25, 0, 0.25]) this.shoot(e, this.aim(e, k), bv - 2); this.emit("eshot", { x: e.x, s: e.s }); } break; }
      case "wasp": {
        if (e.t < e.wait) { e.y = VIEW.front + 5; e.x = e.side * 26; break; } const t = e.t - e.wait, v = 1 + L * 0.03; const px = e.x, py = e.y;
        if (e.kind === 0) { e.x = e.side * (24 - t * 17 * v); e.y = 41 - 22 * Math.sin(Math.min(1, t * v / 2.8) * Math.PI) ; }
        else if (e.kind === 1) { e.y = VIEW.front + 3 - t * 15 * v; e.x = e.side * 8 + Math.sin(t * 2.6 + e.i * 0.25) * 9; }
        else { const a = Math.min(1, t * 0.9 * v); e.y = lerp(VIEW.front + 3, 30, smooth(0, 1, a)) - Math.max(0, t - 1.9) * 26; e.x = lerp(e.side * 26, (e.i - (e.n - 1) / 2) * 4.6, smooth(0, 1, a)); }
        e.vx = (e.x - px) / dt; e.vy = (e.y - py) / dt; if (!e.shot && fight && t > 0.95 + e.i * 0.06 && e.y > 14 && (L > 0 || e.i % 2)) { e.shot = 1; e.s = cam + e.y; this.shoot(e, this.aim(e), bv); this.emit("eshot", { x: e.x, s: e.s }); }
        if (e.y < -9 || (e.kind === 0 && t > 2.9)) e.away = true; break; }
      case "magpie": { const t = e.t; e.y = 24 + 14 * Math.exp(-t) + Math.sin(t * 1.7) * 7; e.x = e.side * Math.sin(t * 1.15) * 13; if (t > 11) e.y += (t - 11) ** 2 * 14; if (e.y > 62) e.away = true; e.glow = 1; break; }
      case "spinner": e.y += (e.ty - e.y) * dt * 1.6; e.x += (e.tx + Math.sin(e.t * 0.8) * 7 - e.x) * dt * 1.4; e.a += dt * 1.3; e.cd -= dt; if (e.t > e.life) { e.y += (e.t - e.life) * 26 * dt + dt * 8; e.ty = e.y; if (e.y > 56) e.away = true; } else if (fight && e.cd < 0 && e.y < 42) { e.cd = 1.25 - L * 0.03; const n = 9 + (L >> 1); for (let i = 0; i < n; i++) this.shoot(e, e.a + i / n * 6.283, bv * 0.72, { k: 1 }); this.emit("ering", { x: e.x, s: e.s }); } break;
      case "carrier": e.y += (e.ty - e.y) * dt * 1.2; e.x += (Math.sin(e.t * 0.5) * 8 - e.x) * dt; e.cd -= dt; if (e.t > e.life) { e.ty += dt * 14; if (e.y > 60) e.away = true; } else if (fight && e.cd < 0 && e.y < 44) { e.cd = 2.6 - L * 0.08; e.k = (e.k || 0) + 1; if (e.k % 2) { for (const sd of [-1, 1]) this.add("wasp", e.x, cam + e.y, { kind: 1, side: sd * 0.3, wait: 0, i: e.k, n: 2, y: e.y }); this.emit("launch", { x: e.x, s: e.s }); } else { const a = this.aim(e); for (let i = -2; i <= 2; i++) this.shoot(e, a + i * 0.17, bv, { r: 0.5 }); this.emit("eshot", { x: e.x, s: e.s, big: 1 }); } } break;
    }
  }

  // ------------------------------------------------------------------ boss ----
  _bossStart() {
    this.state = "boss"; const b = this.spec.boss, S = this.spec.len, map = { turret: "turret", spinner: "bspin", laser: "laser", hatch: "hatch" };
    this.boss = { name: b.name, s: S, t: 0, mods: [], core: null, phase: 0, spring: 5 };
    for (const m of b.mods) { const e = this.add(map[m.k], m.dx, S + m.ds, { hp: m.hp * (1 + this.li * 0.05), boss: true, dx: m.dx, cd: 1.6 + Math.abs(m.dx) * 0.06, a: Math.PI, lz: 0 }); this.boss.mods.push(e); }
    this.boss.core = this.add("core", 0, S + 3.5, { hp: b.core * 1.0, boss: true, locked: true, cd: 2, a: 0 }); this.boss.max = [...this.boss.mods, this.boss.core].reduce((a, e) => a + e.max, 0); this.emit("boss", { name: b.name });
  }
  _boss(dt) {
    const B = this.boss, L = this.li, bv = 14 + L * 0.65, p = this.p, fight = this.state === "boss"; B.t += dt; if (!fight || B.t < 1.4) return;
    let left = 0;
    for (const e of B.mods) {
      if (e.dead) continue; left++; e.cd -= dt;
      if (e.type === "turret") { e.a = this.aim(e); if (e.cd < 0) { e.n = (e.n || 0) + 1; this.shoot(e, e.a, bv + 2, { r: 0.5 }); this.emit("eshot", { x: e.x, s: e.s, big: 1 }); e.cd = e.n % 4 ? 0.16 : 1.9; } }
      else if (e.type === "bspin") { e.a += dt * (0.9 + L * 0.05); if (e.cd < 0) { e.cd = 0.2; e.n = (e.n || 0) + 1; if (e.n % 14 < 9) { const arms = L > 6 ? 3 : 2; for (let i = 0; i < arms; i++) this.shoot(e, Math.PI + Math.sin(e.a * 1.3 + i * 6.283 / arms) * 1.25, bv * 0.75, { k: 1 }); if (e.n % 3 === 0) this.emit("eshot", { x: e.x, s: e.s }); } } }
      else if (e.type === "laser") { // sweep: warn along a line, then burn it
        const c = (B.t + (e.dx > 0 ? 2.1 : 0)) % 5.2; e.lz = c < 0.9 ? c / 0.9 : c < 2.6 ? 2 : 0; if (c < 0.9) e.la = this.aim(e) * 0.12 + (e.la ?? Math.PI) * 0.88; if (e.lz === 1 || (c < 0.9 && !e.w)) { e.w = 1; this.emit("tell", { x: e.x, s: e.s }); }
        if (e.lz === 2) { if (e.w) { e.w = 0; e.la = e.la ?? Math.PI; e.ls = Math.sign(p.x - e.x - Math.tan(Math.PI - e.la) * -(this.ps - e.s)) || 1; this.emit("beam", { x: e.x, s: e.s }); } const want = this.aim(e); const dA = Math.atan2(Math.sin(want - e.la), Math.cos(want - e.la)); e.la += clamp(dA, -1, 1) * dt * (0.34 + L * 0.02); const dx = p.x - e.x, ds = this.ps - e.s, along = dx * Math.sin(e.la) + ds * Math.cos(e.la), off = Math.abs(dx * Math.cos(e.la) - ds * Math.sin(e.la)); if (along > 0 && off < 1.05) this._hurt("laser", p.x, this.ps); } }
      else if (e.type === "hatch" && e.cd < 0) { e.cd = 3.6 - L * 0.1; e.n = (e.n || 0) + 1; e.open = 1; if (e.n % 2) for (let i = 0; i < 2 + (L > 6); i++) { const sx = e.x + (i - 0.5) * 3; this.add("sawfish", sx, e.s - 3, { mode: 1, tw: 0.4 + i * 0.25, extra: 1 }); } else for (let i = 0; i < 3; i++) this.add("wasp", e.x, e.s, { kind: 1, side: (i - 1) * 0.6, wait: i * 0.2, i, n: 3, y: 38, extra: 1 }); this.emit("launch", { x: e.x, s: e.s }); }
      e.open = Math.max(0, (e.open || 0) - dt);
    }
    const c = B.core; if (c.locked && !left) { c.locked = false; B.phase = 1; this.emit("coreOpen", { x: c.x, s: c.s }); this.bullets.forEach((b) => { b.dead = true; this.emit("fizz", { x: b.x, s: this.cam + b.y }); }); c.cd = 1.4; }
    if (!c.locked && !c.dead) { const k = 1 - c.hp / c.max; c.cd -= dt; c.a += dt; if (c.cd < 0) { c.n = (c.n || 0) + 1; const m = (c.n / 10 | 0) % 3;
      if (m === 0) { c.cd = 0.24; for (let i = 0; i < 2 + (L > 4); i++) this.shoot(c, Math.PI + Math.sin(c.a * 1.1 + i * 2.1) * 1.15, bv * 0.8, { k: 1, oy: -2 }); }
      else if (m === 1) { c.cd = 0.55 - k * 0.12; const a = this.aim(c); for (let i = -2; i <= 2; i++) this.shoot(c, a + i * 0.2, bv + 1, { r: 0.5, oy: -2 }); }
      else { c.cd = 0.95 - k * 0.2; const n = 15 + L, g = Math.random() * 0.4; for (let i = 0; i < n; i++) this.shoot(c, Math.PI + (i / (n - 1) - 0.5) * 2.7 + g * 0.2, bv * 0.66, { k: 1, oy: -2 }); }
      this.emit(m === 2 ? "ering" : "eshot", { x: c.x, s: c.s, big: 1 }); } }
    if ((B.spring -= dt) < 0) { B.spring = 9.5; const x = (this.R() - 0.5) * 26; this.springs.push({ id: ID++, x, s: this.cam + VIEW.front + 3 - 14, r: 3.4, left: 70, hp: 18, t: 0, vs: -4.2 }); }
  }

  // -------------------------------------------------------------- outcomes ----
  _damage(e, d, x, s, crit) { if (e.dead) return; e.hp -= d; e.flash = 1; this.emit("hit", { e, x, s, d, crit }); if (e.hp <= 0) this._kill(e); }
  _kill(e, self) {
    if (e.dead) return; e.dead = true; const D = ENEMY[e.type]; this.emit("kill", { e, x: e.x, s: e.s, self });
    if (e.type === "buoy") { for (const o of this.enemies) if (!o.dead && !o.locked && o !== e && Math.hypot(o.x - e.x, o.s - e.s) < 6 + o.r) this._later(0.07 + Math.random() * 0.06, () => this._damage(o, 7, o.x, o.s)); if (Math.hypot(this.p.x - e.x, this.ps - e.s) < 4.2) this._hurt("blast", e.x, e.s); }
    if (self) return;
    if (!e.extra && e.type !== "floe") this.stats.kills++; if (e.type !== "floe") { this.combo++; this.comboT = 3.2; this._mult(); } const pts = Math.round(D.score * this.mult); this.score += pts; this.emit("score", { x: e.x, s: e.s, pts, big: D.score >= 250 });
    this.p.surge = Math.min(100, this.p.surge + (1.2 + D.score * 0.008) * (1 + 0.35 * this.P("surge")));
    const n = e.extra ? 0 : Math.min(14, 1 + Math.round(D.score / 70)); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 3 + Math.random() * 9; this.picks.push({ id: ID++, k: "shard", x: e.x, s: e.s, vx: Math.cos(a) * v, vs: Math.sin(a) * v + (e.fly ? this.speed * 0.6 : 0), t: 0 }); }
    if (e.type === "magpie") this.picks.push({ id: ID++, k: "core", x: e.x, s: e.s, vx: 0, vs: this.speed * 0.8, t: 0 });
    else if (this.p.hull < this.maxHull && D.score >= 150 && !e.boss && this.R() < 0.16) this.picks.push({ id: ID++, k: "heart", x: e.x, s: e.s, vx: 0, vs: 4, t: 0 });
    if (this.P("arc") && !e.arced) { let b = null, bd = 14 * 14; for (const o of this.enemies) if (!o.dead && !o.locked && o.type !== "floe") { const d = (o.x - e.x) ** 2 + (o.s - e.s) ** 2; if (d < bd) { bd = d; b = o; } } if (b && Math.random() < 0.35 + 0.3 * this.P("arc")) { b.arced = true; this.emit("arc", { x: e.x, s: e.s, x2: b.x, s2: b.s }); this._later(0.06, () => { this._damage(b, 5, b.x, b.s); b.arced = false; }); } }
    if (e.type === "core") this._dam();
  }
  _later(t, f) { (this.timers ||= []).push({ t: this.t + t, f }); }
  tick() { if (!this.timers) return; const now = this.t, due = this.timers.filter((k) => k.t <= now); this.timers = this.timers.filter((k) => k.t > now); for (const k of due) k.f(); }
  _burstSpring(w) { w.dead = true; const pts = 80 * this.mult; this.score += pts; this.emit("springBurst", { x: w.x, s: w.s }); this.emit("score", { x: w.x, s: w.s, pts }); for (const b of this.bullets) if ((b.x - w.x) ** 2 + (this.cam + b.y - w.s) ** 2 < 200) { b.dead = true; this.emit("fizz", { x: b.x, s: this.cam + b.y }); } for (const e of this.enemies) if (!e.dead && !e.locked && Math.hypot(e.x - w.x, e.s - w.s) < 13 + e.r) this._damage(e, 14, e.x, e.s); this.p.surge = Math.min(100, this.p.surge + 12); }
  _dam() { this.state = "burst"; this.burstT = 0; this.p.inv = 99; for (const b of this.bullets) { b.dead = true; this.emit("fizz", { x: b.x, s: this.cam + b.y }); } for (const e of this.enemies) if (!e.dead) { e.extra = 1; this._kill(e, true); } this.emit("dam", { s: this.spec.len }); }
  _mult() { const m = Math.min(12, 1 + Math.floor(this.combo / 6)); if (m > this.mult) this.emit("mult", { m }); this.mult = m; this.maxMult = Math.max(this.maxMult, m); }
  _graze(g, x, s, wall) { const p = this.p; if (p.inv > 0.3) return; p.surge = Math.min(100, p.surge + g * (wall ? 1 : 1) * (1 + 0.35 * this.P("surge"))); this.score += wall ? 0 : 10 * this.mult; if (!wall) { this.stats.grazes++; this.comboT = Math.max(this.comboT, 1.6); } this.emit("graze", { x, s, wall }); if (p.surge >= 100 && !p.full) { p.full = true; this.emit("surgeFull"); } if (p.surge < 100) p.full = false; }
  _take(k) { if (k.k === "shard") { this.run.shards++; this.stats.shards++; this.score += 10 * this.mult; this.emit("shard", { x: k.x, s: k.s }); } else if (k.k === "core") { if (this.p.weapon < 5) { this.p.weapon++; this.emit("weapon", { w: this.p.weapon }); } else { this.score += 1000; this.p.surge = 100; this.emit("weapon", { w: 6 }); } } else { this.p.hull = Math.min(this.maxHull, this.p.hull + 1); this.emit("heal"); } }
  _hurt(src, x, s) {
    const p = this.p; if (p.inv > 0 || !(this.state === "play" || this.state === "boss")) return;
    if (p.shield) { p.shield = 0; p.shieldT = 0; p.inv = 1; this.emit("shieldHit", { x, s }); return; }
    p.hull--; p.inv = 1.7; this.stats.hits++; this.combo = Math.floor(this.combo / 2); this._mult(); this.emit("hurt", { src, x, s, hull: p.hull }); for (const b of this.bullets) if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < 60) b.dead = true;
    if (p.hull <= 0) { this.state = "dead"; this.emit("dead", { src, x: p.x, s: this.ps }); }
  }
  _finish() {
    const st = this.stats, pct = st.seen ? Math.min(1, st.kills / st.seen) : 1, stars = 1 + (st.hits <= 1 ? 1 : 0) + (pct >= 0.75 ? 1 : 0), par = this.spec.len / this.spec.speed + 45;
    const lines = [["Machines wrecked", `${Math.round(pct * 100)}%`, Math.round(pct * 3000)], ["Hull held", `${this.p.hull} / ${this.maxHull}`, this.p.hull * 600], ["Close calls", `${st.grazes}`, st.grazes * 25], ["Best chain", `×${this.maxMult}`, this.maxMult * 250], ["Fast water", `${Math.round(st.time)} s`, Math.max(0, Math.round((par - st.time) * 60))]];
    const bonus = lines.reduce((a, l) => a + l[2], 0); this.score += bonus; this.result = { stars, lines, bonus, score: this.score, pct };
    Object.assign(this.run, { score: this.score, weapon: this.p.weapon, hull: Math.min(this.maxHull, this.p.hull + 1), level: this.li + 1 }); this.emit("clear", { result: this.result });
  }
}
export function offer(run, R = Math.random) { const k = Object.keys(PERKS).filter((k) => (run.perks[k] || 0) < PERKS[k].max), o = []; while (o.length < 3 && k.length) o.push(k.splice(Math.floor(R() * k.length), 1)[0]); return o; }
