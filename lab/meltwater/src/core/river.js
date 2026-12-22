/* river.js — the shape of the water. One profile per level, sampled every
 * metre: left/right bank and an optional island. The simulation collides with
 * it and the renderer builds terrain from the very same numbers. */

export function rng(seed) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function noise1(seed) { const r = rng(seed), v = Array.from({ length: 256 }, () => r() * 2 - 1); return (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(v[i & 255], v[(i + 1) & 255], u); }; }

export const TAIL = 140;            // extra river generated beyond the dam
export class River {
  constructor(spec) {
    const n = this.n = spec.len + TAIL + 1, A = noise1(spec.seed), B = noise1(spec.seed + 1), W = noise1(spec.seed + 2);
    this.len = spec.len; this.c = new Float32Array(n); this.w = new Float32Array(n); this.ic = new Float32Array(n); this.iw = new Float32Array(n);
    const [a1, a2] = spec.bend;
    for (let s = 0; s < n; s++) {
      const open = smooth(20, 90, s) * (1 - smooth(spec.len - 110, spec.len - 50, s)), end = smooth(spec.len - 120, spec.len - 45, s);
      this.c[s] = (A(s / 78) * a1 + B(s / 34) * a2) * open;
      this.w[s] = lerp(lerp(15, spec.width + W(s / 48) * spec.vary, open), 21.5, end);
    }
    const bump = (s, at, len) => { const t = (s - at) / len; return t <= 0 || t >= 1 ? 0 : Math.sin(t * Math.PI) ** 0.6; };
    this.feats = [];
    for (const [t, at0, len, k] of spec.feats) {
      const at = Math.round(at0 * (spec.len - 200) + 70); this.feats.push({ t, at, len });
      for (let s = at; s < Math.min(n, at + len); s++) {
        const b = bump(s, at, len);
        if (t === "island") { this.w[s] = Math.max(this.w[s], lerp(this.w[s], k + 11.5, b)); this.iw[s] = k * b; this.ic[s] = this.c[s] + Math.sin(s * 0.06 + at) * 1.2 * b; }
        else if (t === "narrow") this.w[s] = lerp(this.w[s], k, b);
        else if (t === "lake") this.w[s] = lerp(this.w[s], k, b);
      }
    }
    for (let s = 0; s < n; s++) this.w[s] = Math.max(5.2, this.w[s]);
  }
  /** interpolated banks at s: {l, r, il, ir}; il > ir means no island */
  at(s, o = {}) {
    s = clamp(s, 0, this.n - 1.001); const i = Math.floor(s), f = s - i, c = lerp(this.c[i], this.c[i + 1], f), w = lerp(this.w[i], this.w[i + 1], f), iw = lerp(this.iw[i], this.iw[i + 1], f), ic = lerp(this.ic[i], this.ic[i + 1], f);
    o.l = c - w; o.r = c + w; if (iw > 0.05) { o.il = ic - iw; o.ir = ic + iw; } else { o.il = 1; o.ir = 0; } o.c = c; o.w = w; return o;
  }
  /** signed distance to the shoreline: positive on land */
  land(x, s) { const b = this.at(s, _b); let d = Math.max(x - b.r, b.l - x); if (b.ir > b.il) d = Math.max(d, Math.min(x - b.il, b.ir - x)); return d; }
  /** the open channel containing x (or nearest to it): [lo, hi] */
  channel(x, s) { const b = this.at(s, _b); if (b.ir <= b.il) return [b.l, b.r]; return x < (b.il + b.ir) / 2 ? [b.l, b.il] : [b.ir, b.r]; }
}
const _b = {};
