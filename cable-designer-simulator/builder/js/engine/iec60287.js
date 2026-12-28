/* The same layout by the formulas of IEC 60287-1-1 and 60287-2-1, to stand beside the finite element
   answer. What the standard has no formula for is left out and named in `skip`. */

import { sheathLayers } from './cable.js';
import { place, ducts, partPolys, cableName, fillDoc, laid, WAVE } from './build.js';
import { DUCT, FILL } from './materials.js';
import { dielectric, circuitI } from './rating.js';
import { airRow, waterFilm } from './thermal.js';
import { outside, extra } from './seabed.js';
import { rsolve } from './sparse.js';
import { inPoly } from './mesh.js';
import { metal } from './support.js';

const TAU = 2 * Math.PI, ln = Math.log, sq = v => v * v;
const AIRT = { one: [0.21, 3.94, 0.60], h2: [0.21, 2.35, 0.50], tre: [0.96, 1.25, 0.20], h3: [0.62, 1.95, 0.25], v2: [1.42, 0.86, 0.25], v2s: [0.75, 2.80, 0.30], v3: [1.61, 0.42, 0.20], v3s: [1.31, 2.00, 0.20], wall1: [1.69, 0.63, 0.25], wallt: [0.94, 0.79, 0.20], h2t: [0.17, 1.88, 0.50], h3t: [0.50, 1.56, 0.25] };

/* skin and proximity factors */
export function yskin(f, R, ks) { const x = Math.sqrt(8 * Math.PI * f / R * 1e-7 * ks); return x <= 2.8 ? x ** 4 / (192 + 0.8 * x ** 4) : x <= 3.8 ? -0.136 - 0.0177 * x + 0.0563 * x * x : 0.354 * x - 0.733; }
export function yprox(f, R, kp, dc, s, n = 3) { const x4 = sq(8 * Math.PI * f / R * 1e-7 * kp), a = x4 / (192 + 0.8 * x4), q = sq(dc / s); return n === 2 ? 2.9 * a * q : a * q * (0.312 * q + 1.18 / (a + 0.27)); }

/* eddy loss factor of one sheath, IEC 60287-1-1, 5.3.7.1. pos: 'tre' | 'mid' | 'lead' | 'lag' */
export function eddy(w, Rs, R, d, s, pos, ts, Ds, rhoS, lead) {
  const m = w / Rs * 1e-7, q = d / (2 * s), base = m * m / (1 + m * m) * q * q; let l0, D1, D2 = 0;
  if (pos === 'tre') { l0 = 3 * base; D1 = (1.14 * m ** 2.45 + 0.33) * q ** (0.92 * m + 1.66); }
  else if (pos === 'mid') { l0 = 6 * base; D1 = 0.86 * m ** 3.08 * q ** (1.4 * m + 0.7); }
  else if (pos === 'lead') { l0 = 1.5 * base; D1 = 4.7 * m ** 0.7 * q ** (0.16 * m + 2); D2 = 21 * m ** 3.3 * q ** (1.47 * m + 5.06); }
  else { l0 = 1.5 * base; D1 = (0.74 * (m + 2) * Math.sqrt(m)) / (2 + sq(m - 0.3)) * q ** (m + 1); D2 = 0.92 * m ** 3.7 * q ** (m + 2); }
  if (m <= 0.1) D1 = D2 = 0;
  const b = Math.sqrt(4 * Math.PI * w / (1e7 * rhoS)), gs = lead ? 1 : 1 + (ts / Ds) ** 1.74 * (b * Ds * 1e-3 - 1.6);
  return Rs / R * (gs * l0 * (1 + D1 + D2) + (lead ? 0 : (b * ts) ** 4 / 12e12));
}

/* How the three cables of one group stand: spacing and shape, from where they really are. */
function shape(g) {
  const d = (a, b) => Math.hypot(a.x - b.x, a.d - b.d), s = [d(g[0], g[1]), d(g[1], g[2]), d(g[0], g[2])], so = [...s].sort((a, b) => a - b), De = g[0].De;
  if (so[2] / so[0] < 1.05) return { form: 'tre', s: (s[0] + s[1] + s[2]) / 3, touch: so[0] < De * 1.02 };
  if (Math.abs(so[0] - so[1]) < 0.05 * so[0] && Math.abs(so[2] - 2 * so[0]) < 0.05 * so[2]) { const mid = [0, 1, 2].find(i => { const o = [0, 1, 2].filter(j => j !== i); return Math.abs(d(g[i], g[o[0]]) - so[0]) < 0.06 * so[0] && Math.abs(d(g[i], g[o[1]]) - so[0]) < 0.06 * so[0]; }); return { form: 'flat', s: so[0], mid, touch: so[0] < De * 1.02 }; }
  return { form: 'gmd', s: Math.cbrt(s[0] * s[1] * s[2]), touch: false };
}

const sum = (L, keys, all) => L.reduce((t, q) => t + (q.rho && (all || keys.includes(q.key)) && q.r0 > 0 ? q.rho / TAU * ln(q.r1 / q.r0) : 0), 0);

/* Geometric factor of a block of backfill or a duct bank w wide and h high, its middle d down: 2 pi over the
   resistivity times the resistance from its sides to the surface, IEC 60287-2-1. For sides of up to 3 to 1. */
export function blockG(w, h, d) {
  const a = Math.min(w, h), b = Math.max(w, h), rb = Math.exp(0.5 * a / b * (4 / Math.PI - a / b) * ln(1 + b * b / (a * a)) + ln(a / 2)), u = d / rb;
  return u > 1 ? ln(u + Math.sqrt(u * u - 1)) : 0;
}

/* The same correction past 3 to 1, where that formula ends: what the soil outside the block, of resistivity re, adds
   to one watt in cable j as cable i feels it, K.m/W. pts: the cables, { x from the block's middle, d down }.
   No side is taken to stand at one temperature, as El-Kady and Horrocks had it: that rates a tall block 5 to 10%
   too high (de Leon and Anders, IEEE Trans. Power Delivery 23(2), 2008). Heat bends where the soil changes as if
   the sides gave off some of their own: that much on each piece of side, with its mirror image above the ground,
   is found by going round until it settles. */
export function blockC({ w, h, d, rho }, re, pts) {
  const lam = (re - rho) / (re + rho), y0 = -d - h / 2, y1 = Math.min(0, h / 2 - d), P = [], near = Math.min(w, y1 - y0);
  // a piece of side is short beside its distance from a cable, and near a corner
  const cut = (a, b, u, v, n) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], far = Math.min(...pts.map(q => Math.hypot(m[0] - q.x, m[1] + q.d)), Math.max(near / 16, 2.5 * Math.min(u, v) + L)); if (n && (L > far * 0.5 || L > near)) { cut(a, m, u, v + L / 2, n - 1); cut(m, b, u + L / 2, v, n - 1); } else P.push({ a, b, m, L }); };
  const side = (a, b, nx, ny) => { const k = P.length; cut(a, b, 0, 0, 9); for (const p of P.slice(k)) { p.n = [nx, ny]; p.t = [(b[0] - a[0]) / Math.hypot(b[0] - a[0], b[1] - a[1]), (b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1])]; } };
  side([-w / 2, y0], [w / 2, y0], 0, -1); side([w / 2, y0], [w / 2, y1], 1, 0); side([-w / 2, y0], [-w / 2, y1], -1, 0); if (y1 < -1e-6) side([-w / 2, y1], [w / 2, y1], 0, 1);
  // along and off a piece from (x, y); ln r and its slope summed over it
  const at = (x, y, p) => { const X = x - p.a[0], Y = y - p.a[1]; return [X * p.t[0] + Y * p.t[1], X * p.t[1] - Y * p.t[0]]; };
  const pot = (x, y, p) => { const [s, t] = at(x, y, p), F = v => { const r2 = v * v + t * t; return (r2 ? v * ln(r2) / 2 : 0) - v + (t ? t * Math.atan(v / t) : 0); }; return F(p.L - s) - F(-s); };
  const slope = (x, y, p) => { const [s, t] = at(x, y, p), e = p.L - s, A = ln((s * s + t * t) / (e * e + t * t)) / 2, B = Math.abs(t) < 1e-12 ? 0 : Math.atan(e / t) + Math.atan(s / t); return [A * p.t[0] + B * p.t[1], A * p.t[1] - B * p.t[0]]; };
  const K = P.map((p, i) => P.map((q, j) => { const g = i === j ? [0, 0] : slope(...p.m, q), m = slope(p.m[0], -p.m[1], q); return -lam / Math.PI * ((m[0] - g[0]) * p.n[0] - (m[1] + g[1]) * p.n[1]); }));
  if (y1 < -1e-6) P.forEach((q, j) => { K[j][j] = lam - P.reduce((v, p, i) => i === j ? v : v + p.L * K[i][j], 0) / q.L; });   // half of what a piece gives off goes in, half out, and none of its image's
  // the share of a cable's heat that meets a piece of side: the angle it is seen under
  const seen = ({ a, b, m, n }, x, y) => { const X = a[0] - x, Y = a[1] - y, U = b[0] - x, V = b[1] - y; return Math.abs(Math.atan2(X * V - Y * U, X * U + Y * V)) * Math.sign((m[0] - x) * n[0] + (m[1] - y) * n[1]); };
  const from = pts.map(q => {
    const b = P.map(p => lam * rho / Math.PI * (seen(p, q.x, -q.d) - seen(p, q.x, q.d)) / p.L);
    let c = b; for (let it = 0; it < 400; it++) { const e = K.map((r, i) => r.reduce((v, k, j) => v + k * c[j], b[i])), far = Math.max(...e.map((v, i) => Math.abs(v - c[i]))); c = e; if (far < 1e-7 * Math.max(...e.map(Math.abs))) break; } return c;
  });
  return pts.map(q => { const g = P.map(p => (pot(q.x, q.d, p) - pot(q.x, -q.d, p)) / TAU); return from.map(c => c.reduce((v, k, j) => v + k * g[j], 0)); });
}

/* Resistances inside the cable, K.m/W, with the number of loss-carrying cores n. */
function inside(k, tre) {
  const { L, c } = k, n = c.cores, one = n === 1, sl = sheathLayers(L), own = one || (c.lay.sep && !L.S), out = {}; let T1, T2 = 0, T3 = 0;
  const lay = [...L.core, ...(one ? L.outer : [])], iM = lay.findIndex(q => q.key === 'ms' || q.key === 'sh'), iA = lay.findIndex(q => q.key === 'arm'), body = lay.filter(q => q.key !== 'duct');
  const upto = (a, b) => body.filter(q => { const i = lay.indexOf(q); return i > a && i < b; });
  if (one) {
    const iC = lay.findIndex(q => q.key === 'con'), m1 = iM >= 0 ? iM : lay.findIndex(q => q.key === 'jk' || q.key === 'ij' || q.key === 'bed'), mE = lay.length - 1 - [...lay].reverse().findIndex(q => q.key === 'ms' || q.key === 'sh');
    T1 = sum(upto(iC, m1 < 0 ? lay.length : m1), 0, true); if (iM >= 0) T1 += sum(upto(iM, mE), 0, true);
    const from = iM >= 0 ? mE : (m1 < 0 ? lay.length : m1) - 1;
    if (iA >= 0) { T2 = sum(upto(from, iA), 0, true); T3 = sum(upto(iA, lay.length), 0, true); } else T3 = sum(upto(from, lay.length), 0, true);
    const cor = lay.find(q => q.key === 'sh' && q.cor); if (cor) T1 += WAVE / TAU * ln((cor.r0 + cor.cor / 2) / cor.r0);   // the space under the waves, to the mean inside of the sheath
    if (cor && iA < 0) { const j = lay.filter(q => q.key === 'jk' || q.key === 'ij'); if (j.length) T3 = j[0].rho / TAU * ln(2 * j[0].r1 / (cor.r0 + cor.r1 + cor.t)) + sum(j.slice(1), 0, true); }
  } else {
    const O = L.outer, sh = L.core.some(q => q.metal && q.key !== 'con'), i0 = O.findIndex(q => q.key === 'arm'), i1 = O.findIndex(q => q.key === 'ms' || q.key === 'sh'), jk = O.filter((q, i) => i > Math.max(i0, i1) && q.key !== 'fill'), bed = O.filter((q, i) => i0 >= 0 && i > Math.max(0, i1) && i < i0 && q.key !== 'fill'), belt = O.find(q => q.key === 'belt'), wb = O.filter((q, i) => i1 > 0 && i < i1 && q.key === 'wb');
    if (sh && !L.S) {   // each core with its own metal: the space round them by the G curves (sheaths touching)
      T1 = sum(L.core.slice(0, L.core.findIndex(q => q.metal && q.key !== 'con')), 0, true); const ij = L.core.filter(q => q.key === 'ij'), D = 2 * (ij.length ? ij[0].r0 : L.rCore), gap = Math.max(0, (+c.lay.gap || 0) / 2), thick = l => l.reduce((a, q) => a + q.r1 - q.r0, 0);
      const G = X => TAU * (X <= 0.03 ? 0.00020238 + 2.03214 * X - 21.6667 * X * X : 0.0126529 + 1.101 * X - 4.56104 * X * X + 11.5093 * X ** 3), G0 = G(gap / D), G1 = G((gap + thick(bed) + (belt ? thick([belt]) : 0)) / D);
      // three jackets side by side, then the filler, then what the bedding adds in its own material (CIGRE TB 880, guidance point 45)
      T2 = sum(ij, 0, true) / n + (L.p.rhoF * G0 + (bed.length ? L.p.rhoB : L.p.rhoF) * (G1 - G0)) / (6 * Math.PI); T3 = sum(jk, 0, true);
    } else {
      const R1 = (belt || O[0]).r1; let G;
      if (L.S) { const s = L.core.find(q => q.key === 'ins'), t = 2 * (s.r1 - L.ro), dx = 2 * Math.sqrt(c.con.area / 0.9 / Math.PI), r1 = Math.max(...L.S.map(q => Math.hypot(...q))) + L.ro; G = (n === 3 ? 3 + 9 * t / (TAU * (dx + t) - t) : 4 + 16 * t / (TAU * (dx + t) - 2 * t)) * ln(R1 / r1); }
      else { const rc = L.core.find(q => q.key === 'con').r1 + (L.core.find(q => q.key === 'cs')?.r1 - L.core.find(q => q.key === 'cs')?.r0 || 0), e = Math.hypot(L.cores[0].x, L.cores[0].y), a = ((e - rc) / R1) ** n, b = ((e + rc) / R1) ** n, r = (b - a) / 2, x = (a + b) / 2; G = Math.acosh((1 + r * r - x * x) / (2 * r)); }
      T1 = L.p.rhoI / TAU * G + sum(wb, 0, true); T2 = sum(bed, 0, true); T3 = sum(jk, 0, true); if (i0 < 0 && i1 < 0) T3 = sum(jk, 0, true);
    }
  }
  const wires = sl.length === 1 && sl[0].wires;
  // Three touching in soil (IEC 60287-2-1, 4.2.4.3): the jacket passes heat over part of its girth, and so does
  // the insulation under a screen of wires that covers no more than half of it.
  if (tre && sl.length) { T3 *= 1.6; if (wires && wires.n * wires.d <= 0.5 * Math.PI * (sl[0].r0 + sl[0].r1)) T1 *= c.U > 35 ? 1.16 : 1.07; }
  return { T1, T2, T3, n };
}

/* by: how a subsea cable reaches the sea, a method of seabed.js. All the rest stays the standard's. */
export function iec(doc0, { find = null, I0 = null, by = 'iec' } = {}) {
  const doc = fillDoc(doc0), s = doc.scene, P = place(doc), D = ducts(doc), skip = new Set(), w = TAU * s.f, on = doc.circuits.map(c => !!c.on), sea = s.type === 'subsea', air = s.type === 'air';
  if (!P.length) return null; if (s.type === 'tunnel') return { ok: false, why: 'IEC 60287-2-3 covers tunnels. It is not worked out here.' };
  const amb = air ? s.tAir : sea ? s.tSea : s.tSoil, rhoE = sea ? s.rhoSea : s.rho, find_ = find || doc.circuits.map(c => c.load.mode === 'amp');
  if (doc.parts.some(p => p.type === 'plate')) skip.add('the steel or metal plate'); if (D.some(q => DUCT[q.mat]?.metal)) skip.add('loss in the metal duct'); if (s.layers.length && !air) skip.add('the soil layers'); if (s.surf === 'conv' && !air && !sea) skip.add('the film on the ground surface');
  if (doc.parts.some(p => p.type === 'ecc' && p.bond === 'bonded')) skip.add('current in the earth conductor');
  if (metal(doc, P).parts.length) skip.add(s.mount === 'free' ? 'the loss in the ladder' : 'the loss in the tray');
  // the thing that touches the sea or the seabed: the cable, or the duct it is in
  const yk = k => k.duct ? D.find(z => z.id === k.duct) : k, size = k => k.duct ? yk(k).do / 1000 : k.De, at = k => sea ? laid(yk(k).d, size(k) / 2) : 'in';
  if (sea && by === 'iec' && P.some(k => at(k) !== 'in')) return { ok: false, why: 'IEC 60287 has no formula for a cable that is not fully buried.' };
  if (doc.parts.some(p => p.type === 'fill' && p.pts)) skip.add('the shape of the backfill');
  if (P.some(k => on[k.ci] && find_[k.ci] && k.L.p.lim.s)) skip.add('the jacket limit');

  // one record per cable
  const Q = P.map((k, i) => {
    const c = doc.circuits[k.ci], G = P.filter(q => q.ci === k.ci && q.g === k.g), sh = k.c.cores === 1 && G.length === 3 ? shape(G) : null, tre = !!(sh && sh.form === 'tre' && sh.touch && !k.duct && !air && G.every(z => at(z) === 'in')), sl = sheathLayers(k.L);
    const y = -k.d, box = doc.parts.find(p => (p.type === 'fill' || p.type === 'bank') && inPoly(partPolys(p)[0].pts, k.x, y)), tr = doc.parts.find(p => p.type === 'trough' && inPoly(partPolys(p)[1].pts, k.x, y));
    const q = { k, i, c, G, sh, tre, sl, box, tr, at: at(k), in: inside(k, tre), dc: k.c.sys === 'dc', Wd: on[k.ci] ? dielectric(k.c, k.L, s.f).W : 0, open: air || !sea && y > 0 || (tr && tr.fill === 'air') };
    if (c.np > 1 && !q.dc) skip.add('unequal sharing between parallel cables'); if (sh && sh.form === 'gmd') skip.add('the exact positions, using their mean spacing');
    if (k.c.cores > 1 && k.c.cores !== 3) q.odd = true; return q;
  });
  const ex = (q, Tc, Ts) => {   // resistance and loss factors at these temperatures
    const { k, c } = q, { L } = k, p = L.p, Rd = p.r20 / 1000 * (1 + p.a * (Tc - 20)), r = { Rd, ys: 0, yp: 0, l1c: 0, l1e: 0, l2: 0 }; if (q.dc || !on[k.ci]) { r.R = Rd; return r; }
    const con = L.core.find(z => z.key === 'con'), dc = k.L.S ? 2 * Math.sqrt(k.c.con.area / 0.9 / Math.PI) : 2 * con.r1, n = k.c.cores; r.ys = yskin(s.f, Rd, p.ks);
    let sp = 0; if (n > 1) { sp = L.S ? apart(k) : 2 * Math.hypot(L.cores[0].x, L.cores[0].y) * Math.sin(Math.PI / n); r.yp = yprox(s.f, Rd, p.kp, dc, sp, n === 2 ? 2 : 3) * (L.S ? 2 / 3 : 1); } else if (q.sh) { sp = q.sh.s * 1000; r.yp = yprox(s.f, Rd, p.kp, dc, sp); }
    const arm = [...L.core, ...L.outer].find(v => v.key === 'arm'), magnetic = !!arm && arm.metal.mu > 1;
    // Steel all round raises both effects by half: an armour (CIGRE TB 880, guidance point 25), or a pipe that holds
    // several phases (IEC 60287-1-1). Round one phase by itself a pipe is even on all sides and changes neither.
    const pipe = magnetic || k.duct && DUCT[D.find(z => z.id === k.duct).mat]?.metal === 'steel' && (n > 1 || P.some(z => z !== k && z.duct === k.duct)) ? 1.5 : 1; r.R = Rd * (1 + pipe * (r.ys + r.yp)); const R = r.R;
    const G = q.sl.reduce((a, z) => a + z.A * 1e-6 / (z.metal.rho * z.lay * (1 + z.metal.a * (Ts - 20))), 0), Rs = G ? 1 / G : Infinity, z = q.sl[q.sl.length - 1];
    const RA = arm ? arm.metal.rho * arm.lay / (arm.A * 1e-6) * (1 + arm.metal.a * (Ts - 23)) * (arm.wires ? Math.min(1.4, 1.2 + 0.0667 * Math.max(0, arm.wires.d - 2)) : 1) : Infinity;
    if (z) {
      const d = z.r0 + z.r1, solid = z.key === 'sh' || !z.wires, ts = z.cor ? z.t : z.r1 - z.r0, lead = z.metal.rho > 1e-7, rs = z.metal.rho * (1 + z.metal.a * (Ts - 20));
      // Eddy currents turn within the one layer, so they meet its resistance alone, not that of the wires beside it.
      // Where current also flows round the bond, CIGRE TB 880 keeps F of them, whatever the conductor.
      const Ro = rs * z.lay / (z.A * 1e-6), eddies = (S, pos) => solid ? eddy(w, Ro, R, d, S, pos, ts, 2 * z.r1, rs, lead) : 0, left = (M, N) => (4 * M * M * N * N + sq(M + N)) / (4 * (M * M + 1) * (N * N + 1));
      if (n === 1 && q.sh) {
        const dm = q.sl.reduce((a, v) => a + v.r0 + v.r1, 0) / q.sl.length, S = q.sh.s * 1000, X = 2e-7 * w * ln(2 * S / dm), Xm = 2e-7 * w * ln(2), pos = q.sh.form === 'flat' ? (q.G.indexOf(k) === q.sh.mid ? 'mid' : ((k.ph - q.G[q.sh.mid].ph + 3) % 3 === 1 ? 'lag' : 'lead')) : 'tre';
        const nonmag = arm && c.bond === 'both', Re = nonmag ? 1 / (1 / Rs + 1 / RA) : Rs, de = nonmag ? Math.sqrt((d * d + sq(arm.r0 + arm.r1)) / 2) : dm;
        const circ = (Rz, dd) => { const x1 = 2e-7 * w * ln(2 * S / dd); if (q.sh.form !== 'flat') return Rz / R / (1 + sq(Rz / x1)); const XX = 2e-7 * w * ln(2 * S / dd), PP = XX + Xm, QQ = XX - Xm / 3, a = 0.75 * PP * PP / (Rz * Rz + PP * PP), b = 0.25 * QQ * QQ / (Rz * Rz + QQ * QQ), t = 2 * Rz * PP * QQ * Xm / (Math.sqrt(3) * (Rz * Rz + PP * PP) * (Rz * Rz + QQ * QQ)); return pos === 'mid' ? Rz / R * QQ * QQ / (Rz * Rz + QQ * QQ) : Rz / R * (a + b + (pos === 'lag' ? t : -t)); };
        if (c.bond === 'both') {
          if (nonmag && arm.metal.mu > 1 && arm.wires) { const dA = arm.wires.d, dm = arm.r0 + arm.r1, be = Math.atan(Math.PI * dm / (arm.wires.lay || 1e9)), nA = arm.wires.n * (arm.wires.two ? 2 : 1), Hs = 2e-7 * ln(2 * S / d), H = Math.PI * 400 * nA * dA * dA / ((arm.wires.lay || 1e9) * dm) * 1e-7 * Math.sin(be), H1 = H * Math.cos(Math.PI / 4), H2 = H * Math.sin(Math.PI / 4), H3 = 0.4 * ((arm.cover > 0.9 ? 10 : 1) * sq(Math.cos(be)) - 1) * dA / dm * 1e-6, B1 = w * (Hs + H1 + H3), B2 = w * H2, tot = Re / R * (B2 * B2 + B1 * B1 + Re * B2) / (sq(Re + B2) + B1 * B1); r.l1c = tot / 2; r.l2 = tot / 2; }
          else { const t = circ(Re, de); r.l1c = nonmag ? t * Re / Rs : t; r.l2 = nonmag ? t * Re / RA : 0; }
          r.l1e = eddies(S, pos) * (q.sh.form === 'flat' ? left(Rs / (X + Xm), Rs / (X - Xm / 3)) : left(Rs / X, Rs / X));
        } else {
          r.l1e = eddies(S, pos);
          if (c.bond === 'cross') { const [a, b, e] = c.minor.map(Number), pp = b / a, qq = e / a; r.l1c = circ(Rs, dm) * (pp * pp + qq * qq + 1 - pp - pp * qq - qq) / sq(pp + qq + 1); }
        }
      } else if (n >= 3) {
        const e = L.S ? 0 : Math.hypot(L.cores[0].x, L.cores[0].y);
        if (L.core.includes(z)) { const X = 2e-7 * w * ln(2 * sp / d); r.l1c = c.bond === 'both' ? (magnetic ? 1.5 : 1) * Rs / R / (1 + sq(Rs / X)) : 0; r.l1e = eddies(sp, 'tre') * (c.bond === 'both' ? left(Rs / X, Rs / X) : 1); }
        else if (solid) { const u = Rs * 1e7 / w; r.l1e = L.S ? 0.94 * Rs / R * sq((2 * (Math.max(...L.S.map(v => Math.hypot(...v))) + L.ro) + (L.core.find(v => v.key === 'ins').r1 - L.ro) * 2) / d) / (1 + u * u) / 1 : Rs <= 1e-4 ? 3 * Rs / R * (sq(2 * e / d) / (1 + u * u) + (2 * e / d) ** 4 / (1 + 4 * u * u)) : 3.2 * w * w / (R * Rs) * sq(2 * e / d) * 1e-14;
          if (magnetic && !arm.wires) { const dA = arm.r0 + arm.r1; r.l1e *= sq(1 + sq(d / dA) / (1 + dA / (arm.metal.mu * arm.A / (Math.PI * dA)))); } }   // steel tapes draw the field out through the sheath
      }
    }
    if (arm && n >= 3 && arm.metal.mu > 1) r.l2 = armour3(k, arm, R, RA, w, s.f) * (z && L.core.includes(z) ? Math.max(0, 1 - R / Rs * r.l1c) : 1);
    r.Rs = Rs; r.RA = RA; return r;
  };
  // the ground: how one watt in cable j warms the surface of cable i
  const rho = q => q.box ? q.box.rho : q.tr && q.tr.fill !== 'air' ? q.tr.rho : rhoE, Gof = new Map();
  // what the soil round the block of backfill or bank they share adds between cables i and j, by IEC 60287-2-1
  const block = (p, i, j) => {
    if (!Gof.has(p)) { const l = Q.filter(q => q.box === p); Gof.set(p, Math.max(p.w, p.h) <= 3 * Math.min(p.w, p.h) || p.rho === rhoE ? (rhoE - p.rho) / TAU * blockG(p.w, p.h, p.d) : { l, C: blockC(p, rhoE, l.map(q => ({ x: yk(q.k).x - p.x, d: yk(q.k).d }))) }); }
    const c = Gof.get(p); return c.C ? c.C[c.l.indexOf(Q[i])][c.l.indexOf(Q[j])] : c;
  };
  const wall = q => { if (!q.k.duct) return q.in.T3; const z = yk(q.k); return (z.rho ?? (DUCT[z.mat] || DUCT.pvc).rho) / TAU * ln(z.do / z.di); };
  // the water's film round it, at the warmth of its surface
  const wet = q => waterFilm(size(q.k), s.water, q.k.duct ? 5 : Tj[q.i] - amb), deep = q => sea ? extra(by, rhoE, wet(q)) : 0;
  const own4 = q => {
    if (q.open) return 0; const o = yk(q.k), De = size(q.k), r = rho(q), w = deep(q); if (q.at !== 'in') return outside(by, q.at, o.d, De, r, wall(q), wet(q));
    const L = (q.tre ? q.G.reduce((a, z) => a + z.d, 0) / 3 : o.d) + w, u = Math.max(1, 2 * L / De), lone = r / TAU * ln(u + Math.sqrt(Math.max(0, u * u - 1)));
    // what the method adds to a cable by itself is added to one in a group as well
    const more = sea && by !== 'iec' ? outside(by, 'in', o.d, De, r, wall(q), wet(q)) - r / TAU * Math.acosh(Math.max(1, 2 * (o.d + w) / De)) : 0;
    if (q.tre) return 1.5 / Math.PI * r * (ln(2 * u) - 0.63) + more; if (q.sh && q.sh.form === 'flat' && q.sh.touch && !q.k.duct && q.sl.length && !q.sl.every(z => z.wires)) { q.flat = true; return r * (0.475 * ln(2 * u) - 0.346) + more; }
    return lone + more;
  };
  let self, M; const lay = () => {
    self = Q.map(own4);
    M = Q.map((a, i) => Q.map((b, j) => {
      if (a.open || b.open) return 0; const pa = yk(a.k), pb = yk(b.k), same = a.box && a.box === b.box, corr = same ? block(a.box, i, j) : 0; if (i === j) return self[i] + corr;
      if (a.k.duct && a.k.duct === b.k.duct) return self[i] + corr; if (a.at !== 'in' || b.at !== 'in') { skip.add('heat from one cable to another on the seabed'); return 0; }
      if ((a.tre || a.flat) && a.k.ci === b.k.ci && a.k.g === b.k.g) return corr; const r = same ? a.box.rho : rhoE; return r / TAU * ln(Math.hypot(pa.x - pb.x, pa.d + pb.d + 2 * deep(a)) / Math.hypot(pa.x - pb.x, pa.d - pb.d)) + corr;
    }));
  };
  // heat sources that carry no current
  const src = doc.parts.filter(p => p.type === 'heat').map(p => { const r = p.dia / 2000, ro = r + p.ins / 1000, u = Math.max(1.0001, p.d / ro), T = rhoE / TAU * ln(u + Math.sqrt(Math.max(0, u * u - 1))) + (p.ins ? p.rhoIns / TAU * ln(ro / r) : 0); return { p, W: p.mode === 'T' ? (p.T - amb) / T : p.W }; });
  if (sea && src.some(({ p }) => laid(p.d, p.dia / 2000 + p.ins / 1000) !== 'in')) skip.add('the heat source on the seabed');
  const ext = Q.map(q => q.open || q.at !== 'in' ? 0 : src.filter(({ p }) => !sea || laid(p.d, p.dia / 2000 + p.ins / 1000) === 'in').reduce((a, { p, W }) => a + W * rhoE / TAU * ln(Math.hypot(q.k.x - p.x, q.k.d + p.d) / Math.hypot(q.k.x - p.x, q.k.d - p.d)), 0));
  const rows = new Map(); for (const q of Q) if (q.open) { const key = q.tr ? q.tr.id : 'o'; if (!rows.has(key)) rows.set(key, []); rows.get(key).push(q); } for (const l of rows.values()) { const g = l.map(q => ({ x: q.k.x, y: -q.k.d, De: q.k.De })); l.forEach((q, j) => { q.row = airRow(g, j, air && s.mount); }); }
  if (s.wind > 0 && Q.some(q => q.open && !q.tr)) skip.add('the wind');

  // how much of an unfilled trough gives heat away, IEC 60287-2-1, 4.2.6.2: not the cover, which may lie in the sun.
  // The rule is for a cover level with the ground. Under soil the trough only gets warmer, so the cover stays out.
  const girth = t => t.w + 2 * t.h; if (doc.parts.some(p => p.type === 'trough' && p.fill === 'air' && p.d - p.h / 2 - p.cover > 0.05)) skip.add('the soil over the trough');
  const nc = doc.circuits.length; let I = doc.circuits.map((c, i) => on[i] ? find_[i] ? I0?.[i] || 600 : circuitI(doc, c) : 0), Tc = Q.map(q => q.k.L.p.lim.c), Ts = Q.map((q, i) => Tc[i] - 12), Tj = Q.map(() => amb + 25), out;
  const v = s.dry && !sea && !air ? s.rhoDry / s.rho : 1, dx = s.tCrit - amb;
  lay();
  for (let it = 0; it < 60; it++) {
    const was = [...Tj];
    if (sea && it) lay();   // the film follows the warmth of the cable
    const X = Q.map((q, i) => ex(q, Tc[i], Ts[i])), n = Q.map(q => q.k.c.cores), Ic = Q.map(q => on[q.k.ci] ? I[q.k.ci] / Math.max(1, q.c.np | 0) : 0), act = Q.map(q => q.k.c.sys !== 'dc' && q.k.c.cores === 4 ? 3 : q.k.c.cores);
    const Wc = Q.map((q, i) => Ic[i] ** 2 * X[i].R), W1 = Q.map((q, i) => act[i] * Wc[i] * (1 + X[i].l1c + X[i].l1e + X[i].l2)), Wt = Q.map((q, i) => W1[i] + n[i] * q.Wd);
    const T4x = Q.map((q, i) => {   // film in air, and the inside of a duct
      if (q.open) { const [Z, E, g] = AIRT[q.row], h = Z / q.k.De ** g + E, dt = Math.max(0.5, Tj[i] - (q.tr ? q.Tt ?? amb + 10 : s.tAir)); return 1 / (Math.PI * q.k.De * h * dt ** 0.25); }
      if (q.k.duct) { const z = D.find(p => p.id === q.k.duct), m = DUCT[z.mat] || DUCT.pvc, nk = Q.filter(p => p.k.duct === z.id).length, De = q.k.L.De * [1, 1, 1.65, 2.15, 2.5][Math.min(4, nk)], fl = FILL[z.fill], tm = q.Tm ?? 60, r = z.rho ?? m.rho; return nk * ((z.fill === 'air' ? m.U / (1 + 0.1 * (m.V + m.Y * tm) * De) : (z.rhoFill ?? fl.rho) / TAU * ln(Math.max(1.02, z.di / De))) + r / TAU * ln(z.do / z.di)); }
      return 0;
    });
    // conductor rise = own part + ground part, linear in the loss of each circuit
    const own = Q.map((q, i) => Wc[i] * q.in.T1 + act[i] * Wc[i] * (1 + X[i].l1c + X[i].l1e) * q.in.T2 + W1[i] * (q.in.T3 + T4x[i])), diel = Q.map((q, i) => q.Wd * q.in.T1 / 2 + n[i] * q.Wd * (q.in.T2 + q.in.T3 + T4x[i]));
    const base = Q.map((q, i) => q.open ? s.tAir - amb + (q.tr ? Q.reduce((a, z, j) => a + (z.tr === q.tr ? n[j] * z.Wd : 0), 0) / (3 * girth(q.tr)) : s.absorb * s.solar * q.k.De * T4x[i]) : 0), row = i => doc.circuits.map((_, c) => (Q[i].k.ci === c ? own[i] : 0) + (Q[i].open ? Q[i].tr ? Q.reduce((a, q, j) => a + (q.k.ci === c && q.tr === Q[i].tr ? W1[j] : 0), 0) / (3 * girth(Q[i].tr)) : 0 : v * Q.reduce((a, q, j) => a + (q.k.ci === c ? M[i][j] * W1[j] : 0), 0)));
    const rest = i => base[i] + diel[i] + v * ext[i] + (Q[i].open ? 0 : v * Q.reduce((a, q, j) => a + M[i][j] * n[j] * q.Wd, 0)) - (Q[i].open || v === 1 ? 0 : (v - 1) * dx);
    const A = Q.map((_, i) => row(i)), b = Q.map((_, i) => rest(i)), x = doc.circuits.map((_, c) => on[c] ? 1 : 0), ask = find_.map((f, c) => f && on[c] ? c : -1).filter(c => c >= 0);
    let open = ask; for (let t = 0; t < 12 && open.length; t++) { const pick = open.map(c => { let m = -Infinity, z = 0; Q.forEach((q, i) => { if (q.k.ci !== c) return; const r = q.k.L.p.lim.c - amb - b[i] - A[i].reduce((u, a, d) => d === c ? u : u + a * x[d], 0), u = r <= 0 ? 1e9 - r : A[i][c] / r; if (u > m) { m = u; z = i; } }); return z; }); const z = rsolve(open.map((_, r) => open.map(c => A[pick[r]][c])), open.map((_, r) => Q[pick[r]].k.L.p.lim.c - amb - b[pick[r]] - A[pick[r]].reduce((u, a, d) => open.includes(d) ? u : u + a * x[d], 0))); const neg = open.filter((_, r) => !(z[r] > 0)); if (neg.length) { neg.forEach(c => { x[c] = 0; }); open = open.filter(c => !neg.includes(c)); continue; } const d = Math.max(...open.map((c, r) => Math.abs(z[r] - x[c]) / z[r])); open.forEach((c, r) => { x[c] = z[r]; }); if (d < 1e-9) break; }
    const nT = Q.map((q, i) => amb + b[i] + A[i].reduce((u, a, c) => u + a * x[c], 0)), dT = Math.max(...nT.map((t, i) => Math.abs(t - Tc[i])));
    Q.forEach((q, i) => { const xc = x[q.k.ci], wc = Wc[i] * xc, w1 = W1[i] * xc, wt = w1 + n[i] * q.Wd, tj = nT[i] - (wc + q.Wd / 2) * q.in.T1 - (act[i] * wc * (1 + X[i].l1c + X[i].l1e) + n[i] * q.Wd) * q.in.T2; Ts[i] += 0.8 * (nT[i] - (wc + q.Wd / 2) * q.in.T1 - Ts[i]); const o = tj - wt * q.in.T3; Tj[i] += 0.6 * (o - Tj[i]); if (q.tr) q.Tt = s.tAir + Q.reduce((a, z, j) => a + (z.tr === q.tr ? W1[j] * x[z.k.ci] + n[j] * z.Wd : 0), 0) / (3 * girth(q.tr)); if (q.k.duct) { const nk = Q.filter(p => p.k.duct === q.k.duct).length, z = D.find(p => p.id === q.k.duct), wall = nk * wt * (z.rho ?? DUCT[z.mat].rho) / TAU * ln(z.do / z.di); q.Tm = o - (wt * T4x[i] - wall) / 2; } });
    Tc = Tc.map((t, i) => t + 0.8 * (nT[i] - t)); I = I.map((q, c) => ask.includes(c) ? q * Math.sqrt(x[c]) : q);
    out = { X, Wc: Wc.map((q, i) => q * x[Q[i].k.ci]), T4x, nT }; if (dT < 1e-4 && it > 3 && Math.max(...Tj.map((t, i) => Math.abs(t - was[i]))) < 1e-3) break;
  }
  return { ok: true, skip: [...skip], circuits: doc.circuits.map((c, i) => ({ id: c.id, I: I[i], Tc: Math.max(-Infinity, ...Q.map((q, j) => q.k.ci === i ? out.nT[j] : -Infinity)) })),
    cables: Q.map((q, i) => ({ id: q.k.id, name: cableName(doc, q.k), Tc: out.nT[i], Ts: Ts[i], Tj: Tj[i], Rdc: out.X[i].Rd, Rac: out.X[i].R, ys: out.X[i].ys, yp: out.X[i].yp, l1c: out.X[i].l1c, l1e: out.X[i].l1e, l2: out.X[i].l2, Wc: out.Wc[i] * (q.k.c.cores === 4 ? 3 : q.k.c.cores), Ws: out.Wc[i] * (q.k.c.cores === 4 ? 3 : q.k.c.cores) * (out.X[i].l1c + out.X[i].l1e), Wa: out.Wc[i] * q.k.c.cores * out.X[i].l2, Wd: q.Wd * q.k.c.cores, T1: q.in.T1, T2: q.in.T2, T3: q.in.T3, T4: self[i] + out.T4x[i] })) };
}
/* Between the axes of sector-shaped cores: the conductor as a round one of its area, and the insulation of two. */
const apart = k => 2 * Math.sqrt(k.c.con.area / 0.9 / Math.PI) + 2 * (k.L.core[k.L.core.length - 1].r1 - k.L.ro);
/* Armour of a three-core cable, 60287-1-1, 5.4.3: steel wires, or tapes. */
export function armour3(k, arm, R, RA, w, f) {
  const { L } = k, dA = arm.r0 + arm.r1, c = L.S ? 0.55 * (Math.max(...L.S.map(v => Math.hypot(...v))) + L.ro) : Math.hypot(L.cores[0].x, L.cores[0].y);
  if (arm.wires) return 1.23 * RA / R * sq(2 * c / dA) / (sq(2.77e6 * RA / w) + 1);
  const de = arm.A / (Math.PI * dA), kk = 1 / (1 + dA / (arm.metal.mu * de)), s = L.S ? apart(k) : c * Math.sqrt(3); return (s * s * kk * kk * 1e-7 / (R * dA * de) + 2.23 * s * s * kk * kk * de * 1e-8 / (R * dA)) * f / 50;
}
