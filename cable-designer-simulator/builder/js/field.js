/* A solved field on the page: looked up at a point, along a line, and painted into pixels with its
   steps of colour and the lines between them. Element corners first, then the middles of 0-1, 1-2, 2-0. */

const LN10 = Math.LN10;
const lerp = (a, b, t) => a + (b - a) * t;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const ramp = stops => { const s = stops.map((c, i) => typeof c === 'string' ? [i / (stops.length - 1), hex(c)] : c); return t => { t = Math.max(0, Math.min(1, t)); let i = 1; while (i < s.length - 1 && s[i][0] < t) i++; const [a, p] = s[i - 1], [b, q] = s[i], u = (t - a) / (b - a || 1); return p.map((v, k) => lerp(v, q[k], Math.max(0, Math.min(1, u)))); }; };
/* Heat keeps one ramp, dark to light, day and night. The others are one hue that fades into the page
   where the field is weak. */
const HEAT = ramp([[0, [13, 22, 72]], [0.2, [72, 28, 110]], [0.42, [160, 44, 96]], [0.62, [222, 84, 58]], [0.82, [250, 158, 44]], [1, [252, 238, 150]]]);
const RAMPS = {
  T: { day: HEAT, night: HEAT },
  B: { day: ramp(['#eef5fe', '#b6d5f8', '#6aabf1', '#2370cd', '#0f4a96', '#0a2a5c']), night: ramp(['#101d34', '#143a70', '#1b64be', '#338ced', '#84b9f3', '#dcecff']) },
  E: { day: ramp(['#e8f7f2', '#a4dfcd', '#4bbd9d', '#0d8c6d', '#05604b', '#023d30']), night: ramp(['#0f2827', '#0c4c41', '#0a7a62', '#1fa585', '#72d0b5', '#d6f6ea']) },
  J: { day: ramp(['#fdeee2', '#fbc79f', '#f4925a', '#d95f1c', '#9c3b07', '#5c2002']), night: ramp(['#2a1a12', '#5f2a0c', '#a8460f', '#e2702c', '#f7ab78', '#ffe6d4']) }
};
/* Thirty-two places inside a pixel, no two in one row or column: a bit each in the mesh's coverage. */
const DOTS = Array.from({ length: 32 }, (_, i) => [(i + 0.5) / 32 - 0.5, ((i & 1) << 4 | (i & 2) << 2 | i & 4 | (i & 8) >> 2 | (i & 16) >> 4) / 32 + 1 / 64 - 0.5]);
/* Which of them a line covers, by its direction (DIR steps over half a turn) and how far the middle of
   the pixel lies from it (OFF steps over reach): band for a line of half width hw, half for one side of its end.
   A line under a pixel wide (hw 0) takes a pixel's height at each step along it, which keeps it crisp. */
const DIR = 128, OFF = 256, HALF = 0.708;
const dots = (reach, on) => { const M = new Int32Array((DIR + 1) * OFF); for (let j = 0; j <= DIR; j++) { const c = Math.cos(Math.PI * j / DIR), s = Math.sin(Math.PI * j / DIR); for (let k = 0; k < OFF; k++) { const d = ((k + 0.5) / OFF * 2 - 1) * reach; let m = 0; for (let i = 0; i < 32; i++) if (on(d, DOTS[i][0], DOTS[i][1], c, s)) m |= 1 << i; M[j * OFF + k] = m; } } return M; };
const bands = new Map(), band = hw => { let b = bands.get(hw); if (!b) bands.set(hw, b = hw ? dots(hw + HALF, (d, x, y, c, s) => Math.abs(d + x * c + y * s) <= hw) : dots(0.5 + HALF, (d, x, y, c, s) => Math.abs(s) >= Math.abs(c) ? Math.abs(d + y * s) <= Math.abs(s) / 2 : Math.abs(d + x * c) <= Math.abs(c) / 2)); return b; };
let halves = null; const half = () => halves ||= dots(HALF, (d, x, y, c, s) => d + x * s - y * c >= 0);
const bits = m => { m -= m >>> 1 & 0x55555555; m = (m & 0x33333333) + (m >>> 2 & 0x33333333); return (m + (m >>> 4) & 0x0f0f0f0f) * 0x01010101 >>> 24; };
const nice = v => { const p = 10 ** Math.floor(Math.log10(v)), m = v / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };

export class Field {
  constructor(o) { this.o = o; this.m = o.mesh; this.f = o.f; this.memo = {}; const { X, T, nt } = this.m, bb = this.bb = new Float32Array(nt * 4); for (let e = 0; e < nt; e++) { const a = T[6 * e], b = T[6 * e + 1], c = T[6 * e + 2]; bb[4 * e] = Math.min(X[2 * a], X[2 * b], X[2 * c]); bb[4 * e + 1] = Math.max(X[2 * a], X[2 * b], X[2 * c]); bb[4 * e + 2] = Math.min(X[2 * a + 1], X[2 * b + 1], X[2 * c + 1]); bb[4 * e + 3] = Math.max(X[2 * a + 1], X[2 * b + 1], X[2 * c + 1]); } }
  /* The element holding a point (y up) and where in it. */
  find(x, y) {
    const { X, T, nt } = this.m, bb = this.bb; let best = null, bd = 1e-6;
    for (let e = 0; e < nt; e++) {
      const q = 4 * e; if (x < bb[q] - 1e-9 || x > bb[q + 1] + 1e-9 || y < bb[q + 2] - 1e-9 || y > bb[q + 3] + 1e-9) continue;
      const a = 2 * T[6 * e], b = 2 * T[6 * e + 1], c = 2 * T[6 * e + 2], D = (X[b] - X[a]) * (X[c + 1] - X[a + 1]) - (X[c] - X[a]) * (X[b + 1] - X[a + 1]), u = ((x - X[a]) * (X[c + 1] - X[a + 1]) - (X[c] - X[a]) * (y - X[a + 1])) / D, v = ((X[b] - X[a]) * (y - X[a + 1]) - (x - X[a]) * (X[b + 1] - X[a + 1])) / D, w = Math.min(u, v, 1 - u - v);
      if (w >= 0) return { e, l: [1 - u - v, u, v], reg: this.m.regs[this.m.r[e]] }; if (w > -bd) { bd = -w; best = { e, l: [1 - u - v, u, v], reg: this.m.regs[this.m.r[e]] }; }
    }
    return best;
  }
  /* What a view shows: { a: values, nodal: six per element through the mesh, or three corners } */
  data(kind, hour = null) {
    const f = this.f;
    if (kind === 'T') { if (hour === null || !this.o.day) return { a: f.T, nodal: true }; const key = 'T' + hour; if (this.memo.key !== key) { const H = this.o.day.harm, n = H[0][0].length, a = Float32Array.from(H[0][0]); for (let h = 1; h < H.length; h++) { const [r, j] = H[h], q = 2 * Math.PI * h * hour / 24, c = Math.cos(q), s = Math.sin(q); for (let i = 0; i < n; i++) a[i] += r[i] * c - j[i] * s; } for (let i = 0; i < n; i++) if (Number.isNaN(f.T[i])) a[i] = NaN; this.fillAir(a); this.memo = { ...this.memo, key, T: a }; } return { a: this.memo.T, nodal: true }; }
    if (kind === 'B') return { a: this.smooth('B'), nodal: false, mul: 1e6, mid: this.midB }; if (kind === 'E') return { a: this.smooth('E'), nodal: false }; if (kind === 'V') return { a: f.V, nodal: true }; if (kind === 'J') return { a: f.J, nodal: false, mul: 1e-6 };
    return null;
  }
  /* The still air of a duct or a tunnel, at the mean of its walls. */
  fillAir(a) {
    const { T, r, nt, regs } = this.m, M = regs.map(q => q.cav !== null && q.cav !== undefined ? [0, 0] : null); if (!M.some(Boolean)) return; for (let e = 0; e < nt; e++) { const m = M[r[e]]; if (m) for (let i = 0; i < 6; i++) { const v = a[T[6 * e + i]]; if (!Number.isNaN(v)) { m[0] += v; m[1]++; } } }
    for (let e = 0; e < nt; e++) { const m = M[r[e]]; if (m && m[1]) for (let i = 0; i < 6; i++) { const n = T[6 * e + i]; if (Number.isNaN(a[n])) a[n] = m[0] / m[1]; } }
  }
  /* A gradient jumps from triangle to triangle; its mean at each corner, within one material, is closer to the truth and draws smoothly. */
  smooth(kind) {
    const c = this.smo ??= {}, a = this.f[kind]; if (c[kind] || !a) return c[kind] || a; const { T, r, nt } = this.m, S = new Map(), out = c[kind] = new Float32Array(a.length), key = (e, k) => T[6 * e + k] * 4096 + r[e];
    for (let e = 0; e < nt; e++) for (let k = 0; k < 3; k++) { const q = key(e, k), z = S.get(q); if (z) { z[0] += a[3 * e + k]; z[1]++; } else S.set(q, [a[3 * e + k], 1]); } for (let e = 0; e < nt; e++) for (let k = 0; k < 3; k++) { const z = S.get(key(e, k)); out[3 * e + k] = z[0] / z[1]; } if (kind === 'B') this.mids(out, key); return out;
  }
  /* The value half way along each side, from the slopes at its ends: contours without the kinks of straight pieces. */
  mids(v, key) {
    const { X, T, nt } = this.m, G = new Map(), M = this.midB = new Float32Array(3 * nt);
    for (let e = 0; e < nt; e++) { const [i, j, k] = [2 * T[6 * e], 2 * T[6 * e + 1], 2 * T[6 * e + 2]], ax = X[j] - X[i], ay = X[j + 1] - X[i + 1], bx = X[k] - X[i], by = X[k + 1] - X[i + 1], D = ax * by - ay * bx; if (!D) continue; const p = v[3 * e + 1] - v[3 * e], q = v[3 * e + 2] - v[3 * e], gx = p * by - q * ay, gy = q * ax - p * bx, w = Math.sign(D), A = Math.abs(D); for (let c = 0; c < 3; c++) { const h = key(e, c), z = G.get(h); if (z) { z[0] += gx * w; z[1] += gy * w; z[2] += A; } else G.set(h, [gx * w, gy * w, A]); } }
    for (let e = 0; e < nt; e++) for (let c = 0; c < 3; c++) { const d = (c + 1) % 3, p = G.get(key(e, c)), q = G.get(key(e, d)), a = v[3 * e + c], b = v[3 * e + d], i = 2 * T[6 * e + c], j = 2 * T[6 * e + d], dx = X[j] - X[i], dy = X[j + 1] - X[i + 1], m = p && q ? (a + b) / 2 + ((p[0] / p[2] - q[0] / q[2]) * dx + (p[1] / p[2] - q[1] / q[2]) * dy) / 8 : (a + b) / 2; M[3 * e + c] = Math.max(0.35 * Math.min(a, b), Math.min(1.1 * Math.max(a, b), m)); }
  }
  read(kind, p, hour = null) {
    if (!p) return null; const { T } = this.m, d = this.data(kind, hour), [a, b, c] = p.l, e = p.e, m = d.mul || 1; if (!d.nodal) { const g = d.mid, v = (g ? a * (2 * a - 1) * d.a[3 * e] + b * (2 * b - 1) * d.a[3 * e + 1] + c * (2 * c - 1) * d.a[3 * e + 2] + 4 * (a * b * g[3 * e] + b * c * g[3 * e + 1] + c * a * g[3 * e + 2]) : a * d.a[3 * e] + b * d.a[3 * e + 1] + c * d.a[3 * e + 2]) * m; return this.live(kind, e) ? v : null; }
    const N = [a * (2 * a - 1), b * (2 * b - 1), c * (2 * c - 1), 4 * a * b, 4 * b * c, 4 * c * a]; let s = 0; for (let i = 0; i < 6; i++) s += N[i] * d.a[T[6 * e + i]]; return Number.isNaN(s) ? null : s;
  }
  at(kind, x, y, hour) { return this.read(kind, this.find(x, y), hour); }
  /* The magnetic field of the balanced currents out in open air, also past the edge of the mesh, T rms: there
     A = sum r^-n (a cos nt + b sin nt), from its values on the outer circle. Null too near the cables for that. */
  far(x, y) {
    const { X, np, geo } = this.m, f = this.f, u = [f.ar, f.aj, f.ad].filter(Boolean); if (!u.length) return null; const N = 6;
    const c = this.harm ||= (() => { const l = []; for (let i = 0; i < np; i++) { const a = X[2 * i] - geo.cx, b = X[2 * i + 1] - geo.cy; if (Math.hypot(a, b) > geo.R * (1 - 1e-5)) l.push([Math.atan2(b, a), i]); } l.sort((p, q) => p[0] - q[0]); return u.map(v => Array.from({ length: N }, (_, n) => { let a = 0, b = 0; l.forEach(([t, i], j) => { const w = ((l[(j + 1) % l.length][0] - l[(j + l.length - 1) % l.length][0] + 4 * Math.PI) % (2 * Math.PI)) / 2; a += v[i] * Math.cos((n + 1) * t) * w; b += v[i] * Math.sin((n + 1) * t) * w; }); return [a / Math.PI, b / Math.PI]; })); })();
    const r = Math.hypot(x - geo.cx, y - geo.cy), t = Math.atan2(y - geo.cy, x - geo.cx); if (r < 0.4 * geo.R) return null; let s = 0;
    for (const h of c) { let br = 0, bt = 0; h.forEach(([a, b], n) => { const k = n + 1, q = k / r * (geo.R / r) ** k, C = Math.cos(k * t), S = Math.sin(k * t); br += q * (b * C - a * S); bt += q * (a * C + b * S); }); s += br * br + bt * bt; } return Math.sqrt(s);
  }
  /* Where a quantity exists: a field in insulation, a current in metal. */
  live(kind, e) { if (kind === 'B' || kind === 'T') return true; const l = this.lives ??= {}; if (!l[kind]) { const a = kind === 'J' ? this.f.J : this.f.E, u = l[kind] = new Uint8Array(this.m.nt); if (kind === 'V') { for (let i = 0; i < u.length; i++) u[i] = this.live('E', i); } else for (let i = 0; i < u.length; i++) u[i] = a[3 * i] || a[3 * i + 1] || a[3 * i + 2] ? 1 : 0; } return !!l[kind][e]; }

  /* The scale of a view: { kind, log, lo, hi, step, bands, ticks, unit, title } */
  scale(kind, o = {}) {
    if (kind === 'T') {
      let lo = Infinity, hi = -Infinity; const L = o.lines, src = this.o.day ? [[this.o.amb, Math.max(...this.o.day.T.flatMap(q => q.T))]] : null; if (src) [lo, hi] = src[0]; else for (const v of this.f.T) if (!Number.isNaN(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
      const step = L || Math.max(0.5, nice((hi - lo) / 14)); lo = Math.floor(lo / step + 1e-6) * step; hi = Math.max(lo + step, Math.ceil(hi / step - 1e-6) * step); return { kind, lo, hi, step, n: Math.round((hi - lo) / step), unit: '°C', title: 'Temperature' };
    }
    const d = this.data(kind), m = d.mul || 1; let hi = 0; const av = d.a; for (let i = 0; i < av.length; i++) { const v = Math.abs(av[i]); if (v > hi && Number.isFinite(v)) hi = v; } hi *= m; if (!(hi > 0)) hi = 1;
    const meta = { B: ['µT', 'Flux density'], E: ['kV/mm', 'Electric field'], V: ['kV', 'Voltage'], J: ['A/mm²', 'Current density'] }[kind];
    if (kind === 'B' && !o.linear) { const top = Math.ceil(Math.log10(hi) * 3 - 1e-6) / 3, lo = top - 6; return { kind, log: true, lo, hi: top, step: 1 / 3, n: 18, unit: meta[0], title: meta[1] }; }
    const step = nice(hi / 12), n = Math.ceil(hi / step - 1e-6); return { kind, lo: 0, hi: n * step, step, n, unit: meta[0], title: meta[1] };
  }
  colours(sc, night) { const r = RAMPS[sc.kind === 'V' ? 'E' : sc.kind][night ? 'night' : 'day']; return Array.from({ length: sc.n }, (_, i) => r(sc.n > 1 ? i / (sc.n - 1) : 1)); }

  /* One value a pixel: V = { x, d (depth) at the middle, s pixels a metre }. */
  raster(kind, V, W, H, hour, project) {
    const { X, T, nt } = this.m, d = project ? { a: project, nodal: true } : this.data(kind, hour), a = d.a, m = d.mul || 1, out = this.buf && this.buf.length === W * H && !project ? this.buf : new Float32Array(W * H); if (!project) this.buf = out; out.fill(NaN); const s = V.s, ox = W / 2 - V.x * s, oy = H / 2 - V.d * s, bb = this.bb, x0 = -ox / s, x1 = (W - ox) / s, y1 = oy / s, y0 = (oy - H) / s;
    for (let e = 0; e < nt; e++) {
      const q = 4 * e; if (bb[q] > x1 || bb[q + 1] < x0 || bb[q + 2] > y1 || bb[q + 3] < y0) continue; if (!project && !this.live(kind, e)) continue;
      const i0 = T[6 * e], i1 = T[6 * e + 1], i2 = T[6 * e + 2], ax = ox + X[2 * i0] * s, ay = oy - X[2 * i0 + 1] * s, bx = ox + X[2 * i1] * s, by = oy - X[2 * i1 + 1] * s, cx = ox + X[2 * i2] * s, cy = oy - X[2 * i2 + 1] * s, D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (!D) continue;
      let v0, v1, v2, v3, v4, v5; if (d.nodal) { v0 = a[i0]; if (v0 !== v0) continue; v1 = a[i1]; v2 = a[i2]; v3 = a[T[6 * e + 3]]; v4 = a[T[6 * e + 4]]; v5 = a[T[6 * e + 5]]; } else { v0 = a[3 * e] * m; v1 = a[3 * e + 1] * m; v2 = a[3 * e + 2] * m; if (d.mid) { v3 = d.mid[3 * e] * m; v4 = d.mid[3 * e + 1] * m; v5 = d.mid[3 * e + 2] * m; } }
      const ux = (cy - ay) / D, uy = -(cx - ax) / D, vx = -(by - ay) / D, vy = (bx - ax) / D, r0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), r1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      for (let r = r0; r <= r1; r++) {
        const Y = r + 0.5; let l = -Infinity, h = Infinity; const u0 = (0.5 - ax) * ux + (Y - ay) * uy, w0 = (0.5 - ax) * vx + (Y - ay) * vy;
        // u >= 0, v >= 0, u + v <= 1 along the row
        const cut = (c, g) => { if (g > 0) l = Math.max(l, -c / g); else if (g < 0) h = Math.min(h, -c / g); else if (c < -1e-9) h = -1; }; cut(u0 + 1e-7, ux); cut(w0 + 1e-7, vx); cut(1 - u0 - w0 + 1e-7, -ux - vx);
        const c0 = Math.max(0, Math.ceil(l)), c1 = Math.min(W - 1, Math.floor(h)); let u = u0 + c0 * ux, v = w0 + c0 * vx;
        if (d.nodal || d.mid) for (let c = c0, p = r * W + c0; c <= c1; c++, p++, u += ux, v += vx) { const w = 1 - u - v; out[p] = w * (2 * w - 1) * v0 + u * (2 * u - 1) * v1 + v * (2 * v - 1) * v2 + 4 * (w * u * v3 + u * v * v4 + v * w * v5); }
        else for (let c = c0, p = r * W + c0; c <= c1; c++, p++, u += ux, v += vx) out[p] = v0 + (v1 - v0) * u + (v2 - v0) * v;
      }
    }
    return out;
  }
  /* Every side of the mesh once: the middle node of a side is its number. */
  sides() { if (this.side) return this.side; const { T, nt, np, n } = this.m, S = this.side = new Int32Array(2 * (n - np)); for (let e = 0; e < nt; e++) for (let k = 0; k < 3; k++) { const q = 2 * (T[6 * e + 3 + k] - np); S[q] = 2 * T[6 * e + k]; S[q + 1] = 2 * T[6 * e + (k + 1) % 3]; } return S; }
  /* The mesh over a view, w pixels wide: the places of each pixel that a side covers, so that where many
     meet they count once. The work follows the length of line on the screen, and is kept while the view stands. */
  net(V, W, H, w) {
    const key = [V.x, V.d, V.s, W, H, w].join(), was = this.kept; if (was && was.key === key) return was.a;
    const { X } = this.m, S = this.sides(), a = was && was.a.length === W * H ? was.a.fill(0) : new Int32Array(W * H), s = V.s, ox = W / 2 - V.x * s, oy = H / 2 - V.d * s, thin = w < 1, hw = thin ? 0.5 : w / 2, B = band(thin ? 0 : hw), E = half(), R = hw + HALF, kb = OFF / (2 * R), ke = OFF / (2 * HALF);
    for (let q = 0; q < S.length; q += 2) {
      let i = S[q], j = S[q + 1]; if (X[i] > X[j]) { const t = i; i = j; j = t; } const ax = ox + X[i] * s, ay = oy - X[i + 1] * s, bx = ox + X[j] * s, by = oy - X[j + 1] * s; if (bx < -1 || ax > W + 1 || Math.max(ay, by) < -1 || Math.min(ay, by) > H + 1) continue;
      const L = Math.hypot(bx - ax, by - ay); if (!L) continue; const ux = (bx - ax) / L, uy = (by - ay) / L, row = Math.round(Math.acos(Math.max(-1, Math.min(1, -uy))) / Math.PI * DIR) * OFF, flat = ux >= Math.abs(uy);
      // along the longer axis (m), then over the few pixels across it (c): d from the line, t from its start
      const [am, ac, dm, dc, um, uc, sm, sc, nm, nc] = flat ? [ax, ay, -uy, ux, ux, uy, 1, W, W, H] : [ay, ax, ux, -uy, uy, ux, W, 1, H, W], bm = flat ? bx : by, out = hw * Math.abs(dm), wide = (hw + (Math.abs(dm) + Math.abs(dc)) / 2) / Math.abs(dc), m1 = Math.min(nm - 1, Math.floor(Math.max(am, bm) + out));
      for (let m = Math.max(0, Math.floor(Math.min(am, bm) - out)); m <= m1; m++) {
        const g = m + 0.5 - am, mid = ac - dm * g / dc - 0.5, c0 = Math.max(0, Math.ceil(mid - wide)), c1 = Math.min(nc - 1, Math.floor(mid + wide)); let d = dm * g + dc * (c0 + 0.5 - ac), t = um * g + uc * (c0 + 0.5 - ac), p = m * sm + c0 * sc;
        for (let c = c0; c <= c1; c++, d += dc, t += uc, p += sc) { const k = (d + R) * kb | 0; if (k < 0 || k >= OFF) continue; let z = B[row + k]; if (t < HALF) z = t <= -HALF ? 0 : z & E[row + ((t + HALF) * ke | 0)]; const u = t - L; if (u > -HALF) z = u >= HALF ? 0 : z & ~E[row + ((u + HALF) * ke | 0)]; a[p] |= z; }
      }
    }
    this.kept = { key, a }; return a;
  }
  /* o: { w: pixels, ink: [r, g, b], a: how solid }. A line under a pixel wide is drawn a pixel wide and
     fainter, once for each of the two triangles beside it, as a browser strokes them. */
  drawNet(px, V, W, H, o) {
    const a = this.net(V, W, H, o.w), [r, g, b] = o.ink, rgb = b << 16 | g << 8 | r, full = o.w < 1 ? 1 - (1 - o.a * o.w) ** 2 : o.a;
    for (let i = 0; i < a.length; i++) { const m = a[i]; if (!m) continue; const w = full * bits(m) / 32, p = px[i]; px[i] = (p >>> 24 ? 255 << 24 | lerp(p >> 16 & 255, b, w) + 0.5 << 16 | lerp(p >> 8 & 255, g, w) + 0.5 << 8 | lerp(p & 255, r, w) + 0.5 : 255 * w + 0.5 << 24 | rgb) >>> 0; }
  }
  /* The picture of a view. o: { night, hour, contours, flux: phase or null, linear, lines, mesh } Returns ImageData. */
  paint(kind, V, W, H, o = {}) {
    const sc = this.scale(kind, o), col = this.colours(sc, o.night), v = this.raster(kind, V, W, H, o.hour ?? null), im = new ImageData(W, H), px = new Uint32Array(im.data.buffer), pack = c => (255 << 24 | Math.round(c[2]) << 16 | Math.round(c[1]) << 8 | Math.round(c[0])) >>> 0, face = col.map(pack), n = sc.n, light = kind === 'T' ? c => c.map(q => lerp(q, 255, 0.34)) : o.night ? c => c.map(q => lerp(q, 255, 0.24)) : c => c.map(q => lerp(q, 0, 0.2)), edge = col.map(c => pack(light(c))), band = new Int16Array(W * H), k = 1 / sc.step;
    for (let i = 0; i < v.length; i++) { const z = v[i]; if (z !== z) { band[i] = -1; continue; } const t = sc.log ? (z > 0 ? Math.log(z) / LN10 : -99) : z; let b = Math.floor((t - sc.lo) * k); b = b < 0 ? 0 : b >= n ? n - 1 : b; band[i] = b; px[i] = face[b]; }
    if (o.contours !== false) for (let r = 0, i = 0; r < H; r++) for (let c = 0; c < W; c++, i++) { const b = band[i]; if (b < 0) continue; const l = c ? band[i - 1] : b, u = r ? band[i - W] : b; if ((l >= 0 && l !== b) || (u >= 0 && u !== b)) px[i] = edge[Math.max(b, l, u)]; }
    if (o.flux !== null && o.flux !== undefined && (this.f.ar || this.f.ad)) this.fluxLines(px, V, W, H, o); if (o.mesh) this.drawNet(px, V, W, H, o.mesh); else this.kept = null; return { im, sc, v };
  }
  fluxLines(px, V, W, H, o) {
    const { ar, aj, ad } = this.f, n = this.m.n, a = new Float32Array(n), c = Math.cos(o.flux), s = Math.sin(o.flux); let top = 0; for (let i = 0; i < n; i++) { const m = ar ? Math.hypot(ar[i], aj[i]) * Math.SQRT2 : 0, z = m + (ad ? Math.abs(ad[i]) : 0); if (z > top) top = z; a[i] = (ar ? (ar[i] * c - aj[i] * s) * Math.SQRT2 : 0) + (ad ? ad[i] : 0); }
    const v = this.raster('A', V, W, H, null, a), k = 24 / (top || 1), ink = o.night ? [255, 255, 255] : [20, 32, 58];
    for (let r = 1, i = W; r < H; r++) for (let q = 0; q < W; q++, i++) { if (!q) continue; const b = Math.floor(v[i] * k); if (b !== Math.floor(v[i - 1] * k) || b !== Math.floor(v[i - W] * k)) { const p = px[i], w = 0.55; px[i] = (255 << 24 | Math.round(lerp(p >> 16 & 255, ink[2], w)) << 16 | Math.round(lerp(p >> 8 & 255, ink[1], w)) << 8 | Math.round(lerp(p & 255, ink[0], w))) >>> 0; } }
  }
  /* Where the soil has dried out: the line of its critical temperature, as chains of points. */
  dryLine(Tc) {
    if (this.dryL && this.dryL.Tc === Tc) return this.dryL.L; const { X, T, r, nt, regs } = this.m, a = this.f.T, link = new Map(), at = new Map(), L = [], S = [[0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]];
    const cut = (i, j) => { if ((a[i] < Tc) === (a[j] < Tc)) return null; const k = i < j ? i + '_' + j : j + '_' + i; if (!at.has(k)) { const t = (Tc - a[i]) / (a[j] - a[i]); at.set(k, [lerp(X[2 * i], X[2 * j], t), lerp(X[2 * i + 1], X[2 * j + 1], t)]); } return k; };
    for (let e = 0; e < nt; e++) if (regs[r[e]].soil) for (const q of S) { const [i, j, k] = q.map(c => T[6 * e + c]), c = [cut(i, j), cut(j, k), cut(k, i)].filter(Boolean); if (c.length === 2) for (const [u, w] of [c, [c[1], c[0]]]) { if (!link.has(u)) link.set(u, []); link.get(u).push(w); } }
    const run = k => { const out = []; let c = k; while (c) { out.push(at.get(c)); const n = link.get(c); link.delete(c); c = n.find(w => link.has(w)); if (!c && n.includes(k) && out.length > 2) out.push(at.get(k)); } return out; };
    for (const [k, n] of [...link]) if (n.length === 1 && link.has(k)) L.push(run(k)); for (const k of [...link.keys()]) if (link.has(k)) L.push(run(k)); this.dryL = { Tc, L }; return L;
  }
  /* Values along a line from (x0, y0) to (x1, y1), y up. */
  line(kind, x0, y0, x1, y1, n = 201, hour) { const L = Math.hypot(x1 - x0, y1 - y0), s = [], v = []; for (let i = 0; i < n; i++) { const t = i / (n - 1); s.push(t * L); v.push(this.at(kind, lerp(x0, x1, t), lerp(y0, y1, t), hour)); } return { s, v }; }
}
/* The words of a scale's ends and middles. */
export function ticks(sc) {
  if (sc.log) { const out = []; for (let e = Math.ceil(sc.lo - 1e-6); e <= sc.hi + 1e-6; e++) out.push([(e - sc.lo) / (sc.hi - sc.lo), short(10 ** e)]); return out; }
  const want = Math.min(6, sc.n), j = Math.max(1, Math.round(sc.n / want)), out = []; for (let i = 0; i <= sc.n; i += j) out.push([i / sc.n, short(sc.lo + i * sc.step)]); return out;
}
export const short = v => v === 0 ? '0' : Math.abs(v) >= 1e6 ? +(v / 1e6).toPrecision(3) + 'M' : Math.abs(v) >= 1e4 ? +(v / 1e3).toPrecision(3) + 'k' : String(+v.toPrecision(3));
/* The field where people stand, on a line across the route: { y, X, B in µT, top, mid, half, most: how high the line can
   go } or null. In open air only under cables that leave the room to stand. */
export function groundLine(app) {
  const o = app.res.out, P = app.P, air = app.d.scene.type === 'air'; if (!o.f.ar && !o.f.ad) return null; const low = air ? Math.min(...P.map(k => -k.d - k.De / 2)) : 0; if (air && low < 1.5) return null;
  const most = air ? Math.min(20, Math.floor((low - 0.5) * 2) / 2) : 20, y = Math.min(app.opt.zp, most), xs = P.map(k => k.x), mid = (Math.min(...xs) + Math.max(...xs)) / 2, half = Math.max(10, (Math.max(...xs) - Math.min(...xs)) * 1.5), X = Array.from({ length: 121 }, (_, i) => mid - half + i * half / 60);
  const B = X.map(x => { const far = air ? app.field.far(x, y) : null; return far !== null ? far * 1e6 : app.field.at('B', x, y) ?? NaN; }), top = Math.max(...B.filter(Number.isFinite)); return top >= 0 ? { y, X, B, top, mid, half, most } : null;
}
