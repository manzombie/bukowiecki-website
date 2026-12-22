/* main.js — loop, input, screens and saves. The rules live in core/, the look in render/. */
import { Game, newRun, offer, PERKS } from "./core/game.js";
import { LEVELS } from "./core/levels.js";
import { Bot } from "./core/bot.js";
import { clamp } from "./core/river.js";
import { View, QUALITY } from "./render/view.js";
import { BIOMES } from "./render/biomes.js";
import { Audio } from "./audio.js";

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), touch = matchMedia("(pointer: coarse)").matches, fmt = (n) => Math.round(n).toLocaleString("en-GB");
// ------------------------------------------------------------------- save ----
const KEY = "meltwater-1", save = { open: 0, stars: {}, runs: {}, high: 0, tips: 0, set: { quality: touch ? "low" : "medium", music: 0.7, sfx: 0.9, mouse: true, auto: true, calm: matchMedia("(prefers-reduced-motion: reduce)").matches } };
try { const d = JSON.parse(localStorage.getItem(KEY) || "null"); if (d) { Object.assign(save.set, d.set); Object.assign(save, { ...d, set: save.set }); } } catch { /* private mode: play without a save */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* full or blocked */ } }, S = save.set;

// ------------------------------------------------------------------ input ----
const keys = new Set(), ptr = { on: false, x: 0, y: 0, fire: false, surge: false, id: null, tx: 0, ty: 0, lx: 0, ly: 0, dx: 0, dy: 0 };
const K = { up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"], fire: ["Space", "KeyJ"], surge: ["ShiftLeft", "ShiftRight", "KeyE", "KeyK"] }, held = (k) => K[k].some((c) => keys.has(c));

class App {
  constructor() {
    this.view = new View($("app"), Q.get("quality") || S.quality); this.view.calm = S.calm; this.audio = new Audio(); this.audio.vol = { music: S.music, sfx: S.sfx }; this.view.onThunder = () => this.mode === "play" && this.audio.play("thunder");
    this.mode = "title"; this.stop = 0; this.slow = 1; this.slowT = 0; this.last = 0; this.shown = 0; this.pops = []; this.sel = Math.min(save.open, LEVELS.length - 1); this._bind(); this._ui();
  }
  // ----------------------------------------------------------------- flow ----
  attract() { this.bot = new Bot(1); const r = newRun(); r.weapon = 3; r.hull = 4; this.demoL = this.demoL === undefined ? Math.min(save.open, 9) : (this.demoL + 1) % LEVELS.length; this.game = new Game(r, this.demoL); this.game.cam = 60; this.game.p.y = 14; this.view.load(this.game); this.demo = true; }
  title() { this.mode = "title"; this.paused = false; document.body.classList.remove("play"); this.screen("title"); $("hud").hidden = true; this.audio.playSong(0); this.attract(); this._map(); }
  startLevel(i, run) {
    this.run = run; this.snap = structuredClone(run); this.demo = false; this.bot = Q.has("bot") ? new Bot(+Q.get("bot") || 1) : null; run.level = i; save.runs[i] = structuredClone(run); save.open = Math.max(save.open, i); store();
    const g = this.game = new Game(run, i); this.view.load(g); this.mode = "play"; this.paused = false; this.slow = 1; this.stop = 0; this.shown = g.score; document.body.classList.add("play"); this.screen(null); $("hud").hidden = false; $("bossbar").hidden = true; document.querySelector(".h-route").hidden = false; $("lvl").textContent = `${i + 1} · ${g.spec.name}`; ptr.on = false; Object.assign(ptr, { tx: 0, ty: 9 });
    this.view.fade = 1; this.audio.start(); this.audio.play("go"); this.audio.playSong(BIOMES[g.spec.id].music); this.banner(`Level ${i + 1}`, g.spec.name, g.spec.line); this._hull(); this.tips = i === 0 && !save.tips ? 0 : 9; this.tipT = 2.8; this.tip("");
  }
  resume() { if (this.mode !== "play") return; this.paused = false; this.screen(null); document.body.classList.add("play"); this.audio.resume(); }
  pause() { if (this.mode !== "play" || this.paused || ["dead", "clear"].includes(this.game.state)) return; this.paused = true; keys.clear(); this.screen("pause"); document.body.classList.remove("play"); this.audio.suspend(); }
  retry() { const r = structuredClone(this.snap); r.hull = 9; this.startLevel(this.game.li, r); }
  cleared() {
    const g = this.game, r = g.result, i = g.li, last = i === LEVELS.length - 1; this.mode = "clear"; save.stars[g.spec.id] = Math.max(save.stars[g.spec.id] || 0, r.stars); save.high = Math.max(save.high, r.score); if (!last) save.open = Math.max(save.open, i + 1); store(); document.body.classList.remove("play"); $("hud").hidden = true; this.audio.play("clear");
    if (last && !this.run.loop) this.wasLast = true; $("c-lvl").textContent = `Level ${i + 1} · ${g.spec.name}`; $("c-title").textContent = ["Dam broken", "Wall down", "River loose", "Through"][i % 4]; $("stars").innerHTML = "<i>★</i><i>★</i><i>★</i>"; $("lines").innerHTML = r.lines.map((l) => `<tr><td>${l[0]}</td><td>${l[1]}</td><td>+${fmt(l[2])}</td></tr>`).join(""); this.count = { from: r.score - r.bonus, to: r.score, t: 0 };
    for (let k = 0; k < r.stars; k++) setTimeout(() => { if (this.mode !== "clear") return; $("stars").children[k].className = "on"; this.audio.play("star", { i: k }); }, 350 + k * 330);
    this.offer = offer(this.run); $("perks").innerHTML = this.offer.map((k, n) => { const p = PERKS[k], h = this.run.perks[k] || 0; return `<button data-p="${k}"><i>${p.icon}</i><b>${p.name}</b>${p.text}<u>${"●".repeat(h + 1)}${"○".repeat(p.max - h - 1)}</u></button>`; }).join(""); document.querySelector(".pick").textContent = touch ? "Choose one upgrade" : "Choose one upgrade: 1, 2 or 3"; this.screen("clear"); this.pickAt = performance.now() + 700; if (!this.offer.length) $("perks").innerHTML = `<button data-p="">Ride on</button>`;
  }
  pick(k) { if (this.mode !== "clear" || performance.now() < this.pickAt) return; if (k) { this.run.perks[k] = (this.run.perks[k] || 0) + 1; if (k === "hull") this.run.hull = 9; } this.audio.play("ui"); const i = this.game.li; if (i === LEVELS.length - 1) { this.mode = "end"; $("e-score").textContent = fmt(this.run.score); this.screen("end"); } else this.startLevel(i + 1, this.run); }
  sunk() { this.mode = "dead"; const src = this.lastHurt; save.high = Math.max(save.high, this.game.score); store(); document.body.classList.remove("play"); $("dead-lvl").textContent = `Level ${this.game.li + 1} · ${this.game.spec.name} · ${fmt(this.game.score)}`; $("dead-tip").textContent = { starve: "You ran dry. Cross the glowing springs before your charge runs out.", bank: "The bank got you. Ease back down the screen to slow the water.", ram: "Rammed. Fast machines signal before they charge.", shot: "Shot down. A full surge wipes every bullet off the river.", laser: "Burned. Laser lines flicker before they fire.", blast: "Mines spread: hit them from further away." }[src] || "The river keeps going."; this.screen("dead"); }

  // --------------------------------------------------------------- frame ----
  input() {
    const g = this.game, p = g.p, o = { x: (held("right") ? 1 : 0) - (held("left") ? 1 : 0), y: (held("up") ? 1 : 0) - (held("down") ? 1 : 0), fire: held("fire") || ptr.fire, surge: held("surge") || ptr.surge };
    const pad = navigator.getGamepads?.()[0]; if (pad) { const a = pad.axes, dz = (v) => (Math.abs(v) < 0.18 ? 0 : v); if (dz(a[0]) || dz(a[1])) { o.x = dz(a[0]); o.y = -dz(a[1]); ptr.on = false; } if (pad.buttons[0]?.pressed || pad.buttons[7]?.pressed) o.fire = true; if (pad.buttons[1]?.pressed || pad.buttons[2]?.pressed) o.surge = true; }
    if (o.x || o.y) { ptr.on = false; if (o.x && o.y) { o.x *= 0.78; o.y *= 0.78; } } else if (ptr.on) { if (ptr.id === null) { const q = this.view.unproject(ptr.x, ptr.y); o.tx = q.x; o.ty = clamp(q.y, 3, 31); } else { o.tx = ptr.tx; o.ty = ptr.ty; } }
    if (!o.fire && S.auto) o.fire = !(p.charge < 88 && g.springs.some((w) => w.left > 4 && !w.dead && Math.abs(w.x - p.x) < 2.9 && w.s > g.ps && w.s < g.cam + 47)); ptr.surge = false; return o;
  }
  frame(now) {
    requestAnimationFrame((t) => this.frame(t)); const ms = this.last ? now - this.last : 16; this.last = now; if (document.hidden) return; this.tick(Math.min(0.05, ms / 1000)); if (ms < 200) this.view.adapt(ms);
  }
  tick(rdt) {
    const g = this.game, V = this.view; let dt = this.paused ? 0 : rdt;
    if (this.stop > 0) { this.stop -= rdt; dt *= 0.04; } else if (this.slowT > 0) { this.slowT -= rdt; dt *= this.slow; }
    if (dt > 0) { const inp = this.bot ? this.bot.think(g, dt) : this.input(), n = Math.max(1, Math.ceil(dt * 100)); for (let i = 0; i < n; i++) { g.step(dt / n, inp); g.tick(); } if (this.demo) { g.p.hull = 4; g.p.charge = Math.max(g.p.charge, 40); } }
    for (const e of g.events) { V.event(e, g); if (!this.demo) this.event(e); } g.events.length = 0;
    if (this.demo) { if (g.state !== "play") this.wipe = (this.wipe || 0) + rdt * 1.6; if (this.wipe >= 1) { this.wipe = 0; this.attract(); V.fade = 1; } }
    V.fade = this.demo && this.wipe ? this.wipe : Math.max(0, V.fade - rdt * 1.7); if (!this.demo && g.state === "burst") V.fade = clamp((g.burstT - 2.5) / 0.9, 0, 1); if (this.mode === "clear" || this.mode === "end") V.fade = 0;
    V.render(g, dt, rdt); this.audio.frame(this.demo || this.paused ? null : g, V.B); if (!$("hud").hidden) this.hud(rdt); if (this.count) { const c = this.count; c.t = Math.min(1, c.t + rdt / 1.1); $("c-score").textContent = fmt(c.from + (c.to - c.from) * (1 - (1 - c.t) ** 3)); if (c.t >= 1) this.count = null; }
    if (this.mode === "play" && g.state === "dead" && (this.deadT = (this.deadT || 0) + rdt) > 1.5) { this.deadT = 0; this.sunk(); } if (this.mode === "play" && g.state === "clear") this.cleared();
  }
  event(e) {
    const g = this.game, A = this.audio, x = e.x ?? e.e?.x ?? g.p.x, pan = (x - this.view.camX) / 34;
    if (e.type === "kill") { const r = e.e.r * (e.e.boss ? 1.5 : 1); A.play("kill", { type: e.e.type, r }, pan); if (r > 2.4) this.stop = Math.max(this.stop, 0.045 + Math.min(0.06, r * 0.012)); if (e.e.type === "core") { this.slow = 0.28; this.slowT = 1.1; } } else if (e.type !== "clear") A.play(e.type, e, pan);
    switch (e.type) {
      case "score": this.pop(e); break; case "mult": { const m = $("mult"); m.classList.remove("pop"); void m.offsetWidth; m.classList.add("pop"); break; }
      case "hurt": this.lastHurt = e.src; this.stop = 0.09; this._hull(); navigator.vibrate?.(60); if (e.src === "starve") this.tip("No charge! Reach a spring."); break; case "dead": this.slow = 0.35; this.slowT = 1.2; this._hull(); break; case "heal": case "shieldUp": case "shieldHit": this._hull(); break;
      case "weapon": this.tip(["", "", "Heavy bow gun", "Twin lances", "Five-way spread", "Full broadside", "+1,000 and a full surge"][e.w] || ""); this.tipT = 2; break; case "surge": this.stop = 0.06; navigator.vibrate?.(30); break;
      case "boss": this.banner("At the wall", e.name, "Break the machines. Then the core."); $("banner").classList.add("boss"); $("bossbar").hidden = false; document.querySelector(".h-route").hidden = true; $("bossname").textContent = e.name; A.playSong(BIOMES[g.spec.id].music, true); break; case "coreOpen": this.tip("The core is open"); this.tipT = 2; break; case "dam": $("bossbar").hidden = true; break;
    }
  }
  // ----------------------------------------------------------------- hud ----
  hud(dt) {
    const g = this.game, p = g.p, set = (k, v, f) => { if (this["_" + k] !== v) { this["_" + k] = v; f(v); } }; this.shown += (g.score - this.shown) * Math.min(1, dt * 12); set("sc", fmt(this.shown), (v) => ($("score").textContent = v)); set("mu", g.mult, (v) => ($("mult").textContent = "×" + v)); $("chain").firstChild.style.transform = `scaleX(${clamp(g.comboT / 3.2, 0, 1) * (g.combo ? 1 : 0)})`;
    $("route").style.width = clamp(g.cam / (g.spec.len - 37) * 100, 0, 100) + "%"; $("charge").style.transform = `scaleX(${p.charge / 100})`; const cb = $("charge").parentNode.classList; cb.toggle("low", p.charge < 28); cb.toggle("sip", !!p.sip); $("warn").classList.toggle("on", p.charge < 22 && !p.sip && g.state !== "dead" && g.state !== "burst"); $("surge-arc").style.strokeDasharray = `${p.surge} 100`; $("surge").classList.toggle("full", p.surge >= 100); if (g.boss) $("bosshp").style.transform = `scaleX(${clamp([...g.boss.mods, g.boss.core].reduce((a, e) => a + Math.max(0, e.dead ? 0 : e.hp), 0) / g.boss.max, 0, 1)})`;
    for (const o of this.pops) if (o.t > 0) { o.t -= dt; const k = 1 - o.t / o.d, [x, y] = this.view.project(o.x, 3, o.s); o.el.style.opacity = clamp(o.t * 4, 0, 1); o.el.style.transform = `translate(${x}px, ${y - k * 34}px) translate(-50%, -50%) scale(${1 + 0.5 * (1 - Math.min(1, k * 7))})`; }
    if (this.tipT > 0 && (this.tipT -= dt) <= 0) this.tip("");
    const T = [["Drag anywhere to steer", "Steer with the mouse, WASD or arrows"], ["Your charge is draining. Cross a glowing spring to refill."], ["Fly close to danger to fill your surge"], ["Surge is ready. Tap the ring.", "Surge is ready. Press Shift or right-click."]];
    if (this.tips < 4 && this.tipT <= 0) { const n = this.tips, ok = [g.t > 2.6, g.springs.some((w) => w.s < g.cam + 40) || p.charge < 60, g.t > 24, p.surge >= 100][n]; if (ok) { this.tip(T[n][touch ? 0 : T[n].length - 1]); this.tipT = 4.5; if (++this.tips === 4) { save.tips = 1; store(); } } }
  }
  _hull() { const g = this.game, p = g.p, h = $("hull"); h.innerHTML = Array.from({ length: g.maxHull }, (_, i) => `<i class="${i < p.hull ? "" : "off"}"></i>`).join("") + (p.shield ? '<i class="sh"></i>' : ""); h.classList.toggle("last", p.hull === 1); }
  tip(t) { if (t) $("tip").textContent = t; $("tip").classList.toggle("on", !!t); if (t) this.tipT = 3; }
  banner(a, b, c) { const n = $("banner"); n.className = ""; void n.offsetWidth; n.children[0].textContent = a; n.children[1].textContent = b; n.children[2].textContent = c; n.classList.add("on"); }
  pop(e) { let o = this.pops.find((q) => q.t <= 0); if (!o) { if (this.pops.length > 22) return; o = { el: document.createElement("b"), t: 0 }; $("pops").append(o.el); this.pops.push(o); } o.x = e.x; o.s = e.s; o.d = o.t = e.big ? 1.1 : 0.65; o.el.textContent = fmt(e.pts); o.el.className = e.big ? "big" : ""; }
  screen(id) { for (const s of document.querySelectorAll(".screen")) s.hidden = s.id !== id; if (id) this.scr = id; $("banner").className = ""; if (id) document.querySelector(`#${id} .btn.big`)?.focus({ preventScroll: true }); }

  _map() {
    const m = $("map"); m.innerHTML = LEVELS.map((l, i) => `<button data-l="${i}" ${i > save.open ? "disabled" : ""} class="${i === this.sel ? "sel" : ""}" aria-label="Level ${i + 1}, ${l.name}">${i + 1}<small>${"★".repeat(save.stars[l.id] || 0)}</small></button>`).join("") + `<div id="mapname"></div>`; const l = LEVELS[this.sel]; $("mapname").textContent = `${l.name}. ${l.line}`; $("b-play").textContent = this.sel ? `Ride level ${this.sel + 1}` : "Ride"; $("b-new").hidden = !save.open; $("high").textContent = save.high ? `Best ${fmt(save.high)}` : "";
  }
  ride(i) { const r = i && save.runs[i] ? structuredClone(save.runs[i]) : newRun(); if (i && !save.runs[i]) r.weapon = Math.min(5, 1 + i); r.hull = 9; this.startLevel(i, r); }
  _ui() {
    const on = (id, f) => $(id).addEventListener("click", () => { this.audio.start(); this.audio.play("ui"); f(); }); let back = "title"; const open = (id) => { back = this.scr; this.screen(id); };
    on("b-play", () => this.ride(this.sel)); on("b-new", () => this.ride(0)); on("b-help", () => open("help")); on("b-set", () => open("settings")); on("b-pset", () => { this.audio.resume(); open("settings"); }); for (const b of document.querySelectorAll("[data-back]")) b.onclick = () => { this.screen(back); if (back === "pause") this.audio.suspend(); };
    on("b-resume", () => this.resume()); on("b-restart", () => { this.audio.resume(); this.retry(); }); on("b-quit", () => { this.audio.resume(); this.title(); }); on("b-retry", () => this.retry()); on("b-dquit", () => this.title()); on("b-equit", () => this.title()); on("b-loop", () => { const r = this.run; r.loop = (r.loop || 0) + 1; r.hull = 9; this.startLevel(0, r); }); $("btn-pause").onclick = () => this.pause();
    $("map").addEventListener("click", (e) => { const b = e.target.closest("[data-l]"); if (!b || b.disabled) return; this.audio.start(); this.audio.play("ui"); this.sel = +b.dataset.l; this._map(); }); $("perks").addEventListener("click", (e) => { const b = e.target.closest("[data-p]"); if (b) this.pick(b.dataset.p); });
    const q = $("s-quality"); q.value = this.view.qn; q.onchange = () => { S.quality = q.value; this.view.setQuality(q.value); store(); }; for (const k of ["music", "sfx"]) { const r = $("s-" + k); r.value = S[k]; r.oninput = () => { S[k] = +r.value; this.audio.setVol(k, S[k]); store(); }; } for (const k of ["mouse", "auto", "calm"]) { const c = $("s-" + k); c.checked = S[k]; c.onchange = () => { S[k] = c.checked; this.view.calm = S.calm; ptr.on = false; store(); }; }
  }
  _bind() {
    addEventListener("keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.code === "Escape" || e.code === "KeyP") { if (this.mode === "play") { this.paused ? this.resume() : this.pause(); } else if (!$("settings").hidden || !$("help").hidden) document.querySelector(".screen:not([hidden]) [data-back]")?.click(); return; }
      if (this.mode === "clear" && /^(Digit|Numpad)[123]$/.test(e.code)) { this.pick(this.offer[+e.code.slice(-1) - 1]); return; } if (this.mode === "dead" && (e.code === "Enter" || e.code === "Space" || e.code === "KeyR") && !e.repeat) { e.preventDefault(); this.audio.start(); this.retry(); return; }
      if (this.mode === "play" && !this.paused) { if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); keys.add(e.code); this.audio.start(); } });
    addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => { keys.clear(); ptr.fire = false; this.pause(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { this.pause(); this.audio.suspend(); } else if (!this.paused) this.audio.resume(); this.last = 0; });
    const c = $("app"), live = () => this.mode === "play" && !this.paused; c.addEventListener("contextmenu", (e) => e.preventDefault());
    c.addEventListener("pointerdown", (e) => { if (!live()) return; this.audio.start(); if (e.pointerType === "mouse") { if (S.mouse) { ptr.x = e.clientX; ptr.y = e.clientY; ptr.id = null; ptr.on = true; } if (e.button === 2) ptr.surge = true; else ptr.fire = true; return; } if (ptr.id !== null) { ptr.surge = true; return; } ptr.id = e.pointerId; ptr.on = true; ptr.lx = e.clientX; ptr.ly = e.clientY; ptr.tx = this.game.p.x; ptr.ty = this.game.p.y; });
    addEventListener("pointermove", (e) => { if (!live()) return; if (e.pointerType === "mouse") { if (S.mouse && (e.clientX !== ptr.x || e.clientY !== ptr.y)) { ptr.x = e.clientX; ptr.y = e.clientY; ptr.id = null; ptr.on = true; } return; } if (e.pointerId !== ptr.id) return; const k = this.view.H / innerHeight * 1.35, p = this.game.p; ptr.tx = clamp(ptr.tx + (e.clientX - ptr.lx) * k, p.x - 9, p.x + 9); ptr.ty = clamp(ptr.ty - (e.clientY - ptr.ly) * k, 3, 31); ptr.lx = e.clientX; ptr.ly = e.clientY; });
    const up = (e) => { if (e.pointerType === "mouse") ptr.fire = false; else if (e.pointerId === ptr.id) { ptr.id = null; ptr.on = false; } }; addEventListener("pointerup", up); addEventListener("pointercancel", up); $("surge").addEventListener("pointerdown", (e) => { e.preventDefault(); if (live()) ptr.surge = true; }); addEventListener("resize", () => this.view.resize());
  }
}
await new Promise((r) => setTimeout(r, 30));
try { const app = new App(); app.title(); app.view.prewarm(app.game); $("loading").hidden = true; app.screen("title"); if (Q.has("level")) app.ride(clamp(+Q.get("level") - 1 || 0, 0, 9)); requestAnimationFrame((t) => app.frame(t)); window.__mw = app; void QUALITY; }
catch (e) { console.error(e); $("loading").hidden = true; $("fail").hidden = false; if (e.code !== "nowebgl") $("fail-text").textContent = "Something went wrong while starting. Please refresh the page."; }
