/* bot.js — a decent, not superhuman, test pilot: plans x/y by sampling moves
 * against walls, shots and bodies a moment ahead. Used by the balance tests and ?bot. */
import { VIEW } from "./game.js";
export class Bot {
  constructor(skill = 1) { this.skill = skill; this.t = 0; this.out = { x: 0, y: 0, fire: true, surge: false }; }
  think(g, dt) {
    if ((this.t -= dt) > 0) return this.out; this.t = 0.06 + (1 - this.skill) * 0.12;
    const p = g.p, cam = g.cam, best = { c: 1e9, x: 0, y: 0 };
    const spring = g.springs.filter((w) => w.left > 5 && w.s > g.ps - 2 && w.s < cam + 40).sort((a, b) => a.s - b.s)[0], thirsty = p.charge < 78 && spring;
    let tgt = null, td = 1e9; for (const e of g.enemies) { if (e.locked || e.type === "floe") continue; const y = e.s - cam; if (y < p.y + 3 || y > 44) continue; const d = Math.abs(e.x - p.x) + y * 0.3 - (e.type === "magpie" ? 20 : 0); if (d < td) { td = d; tgt = e; } }
    const pick = g.picks.find((k) => k.k !== "shard");
    for (const mx of [-1, -0.5, 0, 0.5, 1]) for (const my of [-1, 0, 1]) {
      let c = 0;
      for (const h of [0.1, 0.22, 0.38, 0.6]) {
        const x = p.x + mx * 25 * h, y = Math.min(VIEW.pMax, Math.max(VIEW.pMin, p.y + my * 19 * h)), s = cam + g.speed * h + y, d = g.river.land(x, s); if (d > -2.2) c += (d + 2.2) * 60 / (h + 0.3); if (d > -1) c += 400;
        for (const b of g.bullets) { const q = (b.x + b.vx * h - x) ** 2 + (b.y + b.vy * h - y) ** 2; if (q < 6) c += (6 - q) * 30; }
        for (const e of g.enemies) { if (e.type === "gun" || (e.boss && e.type !== "core")) continue; const es = e.fly ? e.s + g.speed * h : e.s + (e.vs || 0) * h, r = e.r + 2; const q = Math.hypot(e.x + (e.fly ? (e.vx || 0) * h : 0) - x, es - s); if (q < r) c += (r - q) * 90; if (e.type === "lamprey") for (let k = 1; k < e.n; k++) { const t = e.trail[k * 8]; if (t && Math.hypot(t[0] - x, t[1] - s) < 3) c += 80; } }
        for (const l of g.links) if (Math.abs(l.a.s - s) < 2.2 && (l.t + h) % 3 > 1.2) c += 220;
        if (g.boss) for (const e of g.boss.mods) if (!e.dead && e.type === "laser" && e.lz > 0.3) { const dx = x - e.x, ds = s - e.s, off = Math.abs(dx * Math.cos(e.la) - ds * Math.sin(e.la)); if (off < 3) c += (3 - off) * 70; }
      }
      const x = p.x + mx * 9, y = p.y + my * 6;
      if (thirsty) c += Math.abs(spring.x - x) * (p.charge < 45 ? 14 : 7) + Math.abs(spring.s - cam - y) * 1.2; else if (pick) c += Math.abs(pick.x - x) * 3 + Math.abs(pick.s - cam - y) * 2; else if (tgt) c += Math.abs(tgt.x - x) * 2.2; 
      c += Math.abs(y - 11) * 0.6; const m = g.river.at(g.ps + 14); c += m.ir > m.il ? 0 : Math.abs(m.c - x) * 0.7;
      if (c < best.c) { best.c = c; best.x = mx; best.y = my; }
    }
    const o = this.out; o.x = best.x; o.y = best.y; o.surge = p.surge >= 100 && (g.bullets.length > 14 || g.enemies.length > 9 || !!g.boss);
    // hold fire over a spring we need
    o.fire = !(spring && Math.abs(spring.x - p.x) < 2.6 && spring.s > g.ps && (p.charge < 90)); return o;
  }
}
