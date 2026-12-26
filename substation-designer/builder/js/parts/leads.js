/* What a conductor is made of, and the fittings at its ends: stranded conductors, rigid tubes,
   cables. connection.js, conductors.js, layout.js and lines.js draw their conductors with it.

   Practice followed, with the figures' sources:
   - Stranded conductors (AS 1531 and AS 3607 as Prysmian Australia tabulates them; IEC 61089):
     a core wire and layers of 6, 12, 18 and 24 more, 7 to 14 mm across with one layer, 16 to 19
     with two, 21 to 26 with three, 27 to 34 with four, each layer laid the other way to the one
     inside it and the outside one right handed. ACSR has its inner 1 or 7 (or 19 thin) wires of
     steel; ACCC a carbon rod a third of its diameter with keystone shaped wires round it (Prysmian
     TransPowr ACCC/TW). Current in summer noon sun: 35 degrees air, 75 degrees conductor, 1 m/s.
   - Compression terminals (AFL Dossert series 2600, 2700 and 3400): the barrel is about 1.6 times
     the conductor, pressed to a hexagon; the pad has two holes to 24 mm, four from there, on
     44.5 mm centres, 12.7 to 19 mm thick.
   - Bundles: AFL's cable spacers hold two conductors 152 to 457 mm apart in clamps 51 mm wide.
   - Tubes (AFL seamless bus pipe): 89 mm outside with a 5.5 mm wall to 219 mm with 8.2 mm. A loose
     end carries a corona bell, 330 mm across at 345 and 500 kV (AFL CXWHV).
   - Cables (ABB XLPE Land Cable Systems, rev 5): insulation 8 mm to 45 kV, 9 at 66, 15 to 18 at 132, 23 at 220,
     27 to 32 at 400; bent no tighter than 15 times the outside diameter while it is laid.
   - Judged, no source: the length of an expansion connector's braids, the bends' corner welds, a
     strand's lay at 12 diameters, the bolted clamps' castings.

   The end fittings are small, so they are 3D only and most are drawn near the eye alone (fine: true,
   view3d.js). The conductor itself keeps its full length: trim says how much of it is inside them. */

import { sub, norm, cross, dot, len, lerp } from '../geo.js';
import { Detail, bolts } from './detail.js';
import { rrect, circle, strip } from './shapes.js';

const go = (p, d, k) => p.map((x, i) => x + d[i] * k);
const UP = [0, 0, 1];
// The point s metres along a path
function reach(P, s) { for (let i = 1; i < P.length; i++) { const L = len(sub(P[i], P[i - 1])); if (L >= s && L > 1e-9) return lerp(P[i - 1], P[i], s / L); s -= L; } return P.at(-1); }
const level = v => { const L = Math.hypot(v[0], v[1]); return L > 1e-6 ? [v[0] / L, v[1] / L, 0] : null; };
const between = (T, x) => { let i = 1; while (i < T.length - 1 && T[i][0] < x) i++; const [a, b] = [T[i - 1], T[i]], t = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))); return a.slice(1).map((v, j) => v + (b[j + 1] - v) * t); };

/* ---- What they are made of ---- */
/* The kind of conductor a make (free text, for the schedule) names: { make, al, st }, al and st its
   aluminium and steel wires where it says so ("ACSR 54/7/3.18", "AAC 61/3.25") */
export function readMake(text) {
  const s = String(text || ''), out = { make: /ACCC|ACFR|carbon/i.test(s) ? 'accc' : /ACSR|ACSS|AACSR|Al\/St/i.test(s) ? 'acsr' : /AAAC|1120|6201|alloy/i.test(s) ? 'aaac' : /\bCu\b|copper|HDBC/i.test(s) ? 'cu' : 'aac' };
  const n = /\b(\d{1,2})\s*(?:\+\s*|\/\s*)(\d{1,2})\s*\/\s*\d/.exec(s) || /\b(\d{1,2})\s*\/\s*(1|7|19)\b(?!\.)/.exec(s), one = /\b(7|19|37|61|91)\s*\/\s*\d/.exec(s);
  if (n && out.make === 'acsr') { out.al = +n[1]; out.st = +n[2]; } else if (one && out.make !== 'acsr') out.al = +one[1];
  return out;
}
// Aluminium 1350, 1120 alloy, copper: density (kg/m3) and resistivity at 20 degrees (ohm m) (Prysmian)
const METAL = { aac: [2703, 28.3e-9], acsr: [2703, 28.3e-9], aaac: [2700, 32.8e-9], accc: [2703, 27.4e-9], cu: [8890, 17.77e-9] };
/* A conductor d mm across, of the make its text names: { make, layers (wires in each, from the middle),
   core (how many of those layers are the steel or the carbon), w and wc (its wires, mm), dc (the
   core, mm), nAl, nSt, al and st (mm2), kg (a metre) } */
export function strandOf(d, text) {
  const M = readMake(text), f = M.make;
  let layers, core = 0, w, wc = 0, dc = 0;
  if (f === 'accc') {
    dc = 0.34 * d; core = 1; layers = d > 29 ? [1, 7, 11, 15] : [1, 7, 11];
    w = (d - dc) / 2 / (layers.length - 1); wc = dc;
    const al = Math.PI / 4 * (d * d - dc * dc) * 0.945, st = Math.PI / 4 * dc * dc;
    return { make: f, layers, core, w, wc, dc, nAl: layers.slice(1).reduce((a, b) => a + b), nSt: 1, al, st, kg: (al * 2703 * 1.02 + st * 1900) * 1e-6, keystone: true };
  }
  if (f === 'acsr') {
    const n = M.al || (d < 14 ? 6 : d < 26 ? 30 : 54);
    if (n <= 6) { layers = [1, 6]; core = 1; w = wc = d / 3; }
    else if (n <= 26) { layers = [1, 6, 10, 16]; core = 2; wc = d / 8.14; w = (d - 3 * wc) / 4; }
    else if (n <= 30) { layers = [1, 6, 12, 18]; core = 2; w = wc = d / 7; }
    else { layers = d > 33 || M.st === 19 ? [1, 6, 12, 12, 18, 24] : [1, 6, 12, 18, 24]; core = layers.length === 6 ? 3 : 2; w = d / 9; wc = core === 3 ? 3 * w / 5 : w; }
    dc = (2 * core - 1) * wc;
  } else {
    const n = M.al || (d < 15.5 ? 7 : d < 20 ? 19 : d < 26.7 ? 37 : d < 36.5 ? 61 : 91), L = [7, 19, 37, 61, 91].indexOf(n) + 1;
    layers = [1, 6, 12, 18, 24, 30].slice(0, L + 1); w = d / (2 * L + 1);
  }
  const nSt = layers.slice(0, core).reduce((a, b) => a + b, 0), nAl = layers.slice(core).reduce((a, b) => a + b, 0), al = nAl * Math.PI / 4 * w * w, st = nSt * Math.PI / 4 * wc * wc;
  return { make: f, layers, core, w, wc, dc, nAl, nSt, al, st, kg: (al * METAL[f][0] * 1.02 + st * 7800 * 1.01) * 1e-6 };
}
// What the 3D view needs to draw its outside layer: how many wires, and the length they turn in (m)
const worn = new Map();   // (asked for every conductor of a yard, and there are few sizes)
export function outside(r, text) {
  const k = r + '|' + (text || ''), d = Math.min(120, r * 2000);
  if (worn.size > 200) worn.clear();
  if (!worn.has(k)) worn.set(k, [strandOf(d, text).layers.at(-1), Math.round(d * 12) / 1000]);
  return worn.get(k);
}

// A tube's wall (mm) by its outside diameter (mm): schedule 40 bus pipe to 219 mm, then drawn tube
const WALL = [[33, 3.4], [48, 3.7], [60, 3.9], [89, 5.5], [114, 6], [141, 6.6], [168, 7.1], [219, 8.2], [254, 9.5], [305, 11], [400, 12.7]];
export const wallOf = d => Math.min(d / 4, between(WALL, d)[0]);

// XLPE cables with an aluminium or copper conductor (ABB): conductor mm2, its diameter, the insulation and the outside, mm
const XLPE = [
  [52, [[95, 11.2, 8, 40], [185, 15.8, 8, 45.6], [400, 23.2, 8, 53.6], [630, 29.8, 8, 61], [1000, 37.9, 8, 70.9], [1600, 49.8, 8, 85.2], [2000, 54.4, 8, 90.6]]],
  [72.5, [[95, 11.2, 9, 42.2], [185, 15.8, 9, 47.8], [400, 23.2, 9, 55.8], [630, 29.8, 9, 63.2], [1000, 37.9, 9, 72.9], [1600, 49.8, 9, 87.4], [2000, 54.4, 9, 92.8]]],
  [170, [[185, 15.8, 18, 67.5], [300, 20.4, 16, 68.3], [500, 26.2, 15, 72.7], [630, 29.8, 15, 76.5], [800, 33.7, 15, 81.2], [1000, 37.9, 15, 86.4], [1200, 42.8, 15, 93.7], [1600, 49.8, 15, 101.1], [2000, 54.4, 15, 106.1], [2500, 62, 15, 114.3]]],
  [300, [[500, 26.2, 24, 94], [800, 33.7, 23, 100.3], [1000, 37.9, 23, 104.9], [1200, 42.8, 23, 111.8], [1600, 49.8, 23, 119.2], [2000, 54.4, 23, 124.2], [2500, 62, 23, 132.4]]],
  [420, [[630, 29.8, 32, 116], [800, 33.7, 30, 116.3], [1000, 37.9, 29, 118.7], [1200, 42.8, 27, 120.4], [1600, 49.8, 27, 127.8], [2000, 54.4, 27, 132.8], [2500, 62, 27, 140.8]]],
  [550, [[800, 33.7, 34, 124.9], [1000, 37.9, 32, 125.1], [1200, 42.8, 31, 128.8], [1600, 49.8, 31, 136.4], [2000, 54.4, 31, 141.4], [2500, 62, 31, 149.4]]],
];
/* The cable d mm outside for a highest voltage Um: { mm2, dc, t, d }, the table's size nearest it, and
   thin where even the smallest at that voltage is thicker */
export function cableOf(d, Um) {
  const T = (XLPE.find(([u]) => Um <= u) || XLPE.at(-1))[1], r = T.reduce((a, b) => Math.abs(b[3] - d) < Math.abs(a[3] - d) ? b : a);
  return { mm2: r[0], dc: r[1], t: r[2], d: r[3], thin: d < T[0][3] - 4 };
}
/* How far apart cleats hold single cores (m), so the pull of one on another in a fault (IEC 61914:
   0.17 ip^2 / S, N a metre, ip in kA; Ellis's guide has 1.5 m as the most) stays under what a cleat
   takes, about 20 kN (judged): S the cables' spacing in metres, ip 2.5 Ik */
export const cleatPitch = (Ik, S) => Math.max(0.3, Math.min(1.5, 20 / (0.17 * (2.5 * Ik) ** 2 / S / 1000)));
// Cores no further apart than their own diameter lie in a triangle, touching
export const isTrefoil = (p, d) => p * 1000 <= d * 1.1 + 1e-9;

/* The current (A) that heats a bare conductor d mm across to 75 degrees in summer noon sun: 35 degrees
   air, 1 m/s of wind across it, 1100 W/m2, half black (Prysmian's weathered case; IEEE 738's
   forced cooling). R its resistance at 20 degrees, ohm a metre. */
export function amps(d, R, Tc = 75) {
  const D = d / 1000, Ta = 35, k = 0.028, Re = D / 1.8e-5, qc = Math.max(1.01 + 1.35 * Re ** 0.52, 0.754 * Re ** 0.6) * k * (Tc - Ta);
  const qr = 17.8 * D * 0.5 * (((Tc + 273) / 100) ** 4 - ((Ta + 273) / 100) ** 4), qs = 0.5 * 1100 * D, Rt = R * (1 + 0.00403 * (Tc - 20)), x = (8e-7 * Math.PI * 50 / Rt) ** 2, Rh = Rt * (1 + x / (192 + 0.8 * x));   // (and the skin effect at 50 Hz)
  return Math.sqrt(Math.max(0, qc + qr - qs) / Rh);
}
/* The field at a conductor's surface, and the most it may be before it glows in fair weather, kV/cm
   rms (Peek; a bundle's by its equivalent radius): n conductors of radius r cm, s cm apart, the
   phases p m apart, at Um kV. Strands take 0.82 of a smooth wire's; a tube's 0.93 is judged. */
export function gradient(Um, r, n, s, p, strands = true) {
  const R = n > 1 ? s / 2 / Math.sin(Math.PI / n) : r, eq = n > 1 ? (n * r * R ** (n - 1)) ** (1 / n) : r;
  const E = Um / Math.sqrt(3) / (n * r * Math.log(126 * p / eq)) * (n > 1 ? 1 + (n - 1) * r / R : 1);
  return { E, most: 21.1 * (strands ? 0.82 : 0.93) * (1 + 0.301 / Math.sqrt(r)) };
}
/* What a conductor is, in words for its Properties: P its parameters, c its yard's figures */
export function makeWords(P, c) {
  if (P.kind === 'line') P = Object.assign({}, P, { kind: 'cond' });   // (a line's span is a conductor)
  const n = P.n || 1, x = v => (v >= 100 ? Math.round(v / 10) * 10 : +v.toPrecision(2)).toLocaleString('en'), kg = v => (v * n).toFixed(v * n < 3 ? 2 : 1) + ' kg/m', E = P.kind === 'cond' || P.kind === 'tube' ? gradient(c.Um || 145, P.d / 20, n, (P.bsp || 450) / 10, P.ph === '1' ? c.p || 2.5 : P.p || 2.5, P.kind === 'cond') : null;
  const glow = E ? '. Surface field ' + E.E.toFixed(0) + ' kV/cm, corona from ' + E.most.toFixed(0) + (E.E > E.most ? ': go larger or bundle' : '') : '';
  if (P.kind === 'cond') { const S = strandOf(P.d, P.spec); return (S.nSt && S.make === 'acsr' ? S.nAl + ' aluminium and ' + S.nSt + ' steel wires' : S.keystone ? S.nAl + ' shaped wires on a carbon core' : S.nAl + ' wires of ' + S.w.toFixed(1) + ' mm') + ', ' + x(S.al) + ' mm\u00b2, ' + kg(S.kg) + ', about ' + x(n * amps(P.d, METAL[S.make][1] / S.al * 1e6 * 1.02)) + ' A a phase in summer sun' + glow + '.'; }
  if (P.kind === 'tube') { const t = wallOf(P.d), A = Math.PI * (P.d - t) * t; return 'A ' + t.toFixed(1) + ' mm wall, ' + x(A) + ' mm\u00b2, ' + kg(A * 2.7e-3) + ', about ' + x(amps(P.d, 32.5e-9 / A * 1e6)) + ' A a phase in summer sun' + glow + '.'; }
  if (P.kind === 'cable') { const k = cableOf(P.d, c.Um || 145); return k.thin ? 'Thinner than any cable made for ' + (c.kv || c.Um) + ' kV: the smallest, ' + k.mm2 + ' mm\u00b2, is ' + Math.round(k.d) + ' mm outside.' : 'About ' + k.mm2 + ' mm\u00b2 with ' + k.t + ' mm of XLPE. Bends no tighter than ' + (15 * P.d / 1000).toFixed(1) + ' m as it is laid.'; }
  return '';
}

/* ---- End fittings ----
   Each is drawn at the point T a conductor ends on, v the way the conductor leaves it, and gives how
   much of the conductor's end is inside it. A fitting is fine unless something would seem to be
   missing without it from across the yard. */
const near = q => { if (q) q.fine = true; return q; };
const heads = (g, pts, a, r) => { const q = bolts(g, pts, a, r); if (q) { q.plain = true; q.fine = true; } };
// By the conductor's diameter, mm: the barrel, the whole length and the pad's thickness, mm, and the pad (B, D, E)
const LUGS = [[15.1, 26, 180, 12.7, 'B'], [20.7, 31.8, 174, 12.7, 'B'], [23.5, 38.1, 183, 12.7, 'B'], [26, 42.9, 190, 15.7, 'D'], [30.4, 47.6, 225, 15.7, 'D'], [33.4, 54, 233, 15.7, 'D'], [35.5, 57.2, 240, 15.7, 'D'], [38.1, 60.3, 246, 15.7, 'D'], [41.4, 63.5, 258, 15.7, 'D'], [46.3, 69.9, 295, 19, 'E'], [54.8, 76.2, 321, 19, 'E']];
const PADS = { B: [0.089, 0.038, 1], D: [0.089, 0.076, 2], E: [0.114, 0.102, 2] };   // length, width, holes across; two along
export function lugOf(d) {
  const r = LUGS.find(v => d <= v[0] + 0.05) || LUGS.at(-1).map((v, i) => (i && i < 3 ? v * d / 54.8 : v)), [L, w, ny] = PADS[r[4]];
  return { od: Math.max(r[1], d * 1.3) / 1000, L, w, ny, t: r[3] / 1000, barrel: r[2] / 1000 - L };
}
// The pad: from T back along w, lying on the terminal's face at T, its bolts through it
function palm(g, T, w, n, S, front = 0) {
  const d = new Detail(g), v = cross(n, w), c = T, e = 0.008, at = [];
  near(d.ext(c, n, S.t, [[-front, -S.w / 2], [S.L - e, -S.w / 2], [S.L, -S.w / 2 + e], [S.L, S.w / 2 - e], [S.L - e, S.w / 2], [-front, S.w / 2]], 'alu', { u: w }));
  for (const i of [0, 1]) for (let j = 0; j < S.ny; j++) at.push(go(go(go(T, w, S.L - 0.0175 - i * 0.0445), v, (j - (S.ny - 1) / 2) * 0.0445), n, S.t));
  heads(g, at, n, 0.0115);
}
/* The way a pad lies back on its terminal: against the conductor, or as asked where that stands up from
   it. on what the terminal is there: { h, n }, its metal's face h from the point the conductor ends on, on
   the side n (over it, or under it where the conductor hangs down from it; a blade's side) */
const PAD = 0.008;   // half a terminal pad's thickness: the point is in its middle unless the equipment says otherwise
// What a piece of a layout has its terminals say (its build's land; at: one winding's w, where they are not
// all alike). Plant's are the tops of its bushings
export const landOn = (R, w) => { const l = R.land || (R.out && R.out.land) || (R.item ? { h: 0, d: 0 } : {}); return (w && l.at && l.at[w]) || l; };
function laid(v, dir, on = {}) {
  const h = level(v), w = dir && level(dir), k = on.h ?? PAD;
  if (on.n) { const n = on.n, a = dot(v, n), b = go(v, n, -a); return Math.abs(a) > 0.8 ? { up: true, w: on.w || [0, 0, -1], n: a > 0 ? n : n.map(x => -x), h: k } : { up: false, w: norm(b).map(x => -x), n, h: k }; }
  if (Math.abs(v[2]) > 0.8 || !h) return { up: true, w: w || [1, 0, 0], n: v[2] < -0.8 ? [0, 0, -1] : UP, h: v[2] < -0.8 ? on.d ?? k : k };
  return { up: false, w: w && dot(w, h) < -0.2 ? w : h.map(x => -x), n: UP, h: k };
}
// A bolted clamp from p along v: two halves with the conductor between them, drawn up by three pairs of bolts. Gives its length
function halves(g, p, v, r, w) {
  const d = new Detail(g), L = Math.max(0.09, 8.4 * r), s = norm(cross(v, Math.abs(v[2]) > 0.8 ? w : UP)), k = cross(v, s), x = r + 0.02, h = r + 0.008, e = r * 0.12;
  for (const q of [1, -1]) near(d.ext(go(p, k, q > 0 ? e : -e - h), v, L, [[-x - 0.012, 0], [x + 0.012, 0], [x + 0.012, 0.012], [r + 0.006, h], [-r - 0.006, h], [-x - 0.012, 0.012]].map(([a, b]) => (q > 0 ? [a, b] : [-a, h - b])), 'alu', { u: s }));
  heads(g, [0.18, 0.5, 0.82].flatMap(f => [1, -1].map(q => go(go(go(p, v, L * f), s, q * x), k, e + 0.012))), k, 0.009);
  return L;
}
// How far a lead goes out level before it dips, over a terminal whose pad runs on past its point (land's reach, or its
// len where the lead leaves along it).
// rise: how steeply it has to rise to clear the pad by itself (a bundle's barrels lie lower on it)
const past = (on, up, v, dir, rise = -0.02) => (!on || up || v[2] >= rise ? 0 : on.reach || (on.len && dir && level(v) && dot(level(v), level(dir) || [0, 0, 1]) > 0.5 ? on.len : 0));
/* A compression terminal, or a bolted one (kind bolt), for a stranded conductor of radius r: its
   pad on the terminal, straight on, angled or square to the conductor as that leaves it. Where many
   land on one terminal their pads lie across it, one on the other, each barrel from its pad's side. */
export function lug(g, T, v, r, { kind = 'comp', dir = null, lift = 0, many = false, on } = {}) {
  const S = lugOf(r * 2000), d = new Detail(g), B = S.od / 2, { up, w, n, h } = laid(v, dir, on), z = h + lift * S.t, F = go(T, n, z), sL = S.barrel;
  // (lying, the barrel leaves over the terminal's edge, its underside level with the pad's, and meets the conductor)
  const far = past(on, up, v, dir), edge = far && !many ? far : !up && !many && !on?.n && v[2] < -0.15 ? 0.045 : 0, out = many && far ? far - S.w / 2 : 0, c = up ? F : go(many ? go(out ? go(T, level(v), out) : T, v, S.w / 2 - 0.004) : edge ? go(T, level(v), edge) : T, n, z + B), a0 = v;
  if (!up) v = norm(sub(go(T, v, sL + 0.08 + edge + out), c));
  if (many) across(g, out ? go(F, level(a0), out) : F, a0, up, w, n, S); else palm(g, F, w, n, S, up ? B * 1.05 : 0.004 + edge);
  if (kind === 'bolt') {
    near(d.rev(c, v, [[0, 0], [0, S.t * 0.6], [B * 0.9, B * 0.95], [B * 0.9, 0]], 'alu', 10));
    return out + (many && !up ? S.w / 2 : 0) + B * 0.8 + halves(g, go(c, v, B * 0.8), v, r, w) * 0.6;
  }
  const a = Math.min(sL * 0.3, B * 1.1), m = 0.022;
  near(d.rev(c, v, [[-0.002, 0], [-0.002, B * 0.9], [a * 0.75, B * 0.97], [a, B], [a, B * 0.8], [sL - m, B * 0.8], [sL - m, B], [sL - 0.008, B], [sL, r * 1.12]], 'alu', 12));
  near(d.ext(go(c, v, a), v, sL - m - a, circle(B * 1.03, 6), 'alu', { flat: true }));
  return out + (many && !up ? S.w / 2 : 0) + sL + edge - 0.025 + (up ? z : 0);
}
// A pad laid square across a conductor that leaves along v, its middle on the terminal
function across(g, F, v, up, w, n, S) { const s = up ? w : norm(cross(n, v)); palm(g, go(F, s, -S.L / 2), s, n, S); }
// The way a stem or a connector's barrel points, for the cap that goes on over its end: level, along dir where
// that is known, or upright, whatever the slope of the lead that leaves it
const axisOf = (v, dir) => { const a = Math.abs(v[2]) > 0.8 ? null : level(v), b = a && dir && level(dir); return !a ? (Math.abs(v[2]) > 0.8 ? [0, 0, Math.sign(v[2])] : v) : b && Math.abs(dot(a, b)) > 0.15 ? (dot(a, b) < 0 ? b.map(x => -x) : b) : a; };
// The conductors of a bundle meeting on one terminal: a palm wide enough for a barrel to each, a bolted
// clamp (bolt), or a braid and a barrel (flex)
export function bundleLug(g, T, paths, r, { kind = 'comp', dir = null, lift = 0, many = false, on } = {}) {
  let ways = paths.map(P => norm(sub(reach(P, 0.3), P[0])));
  const S = lugOf(r * 2000), d = new Detail(g), B = S.od / 2, v = norm(ways.reduce((a, u) => go(a, u, 1), [0, 0, 0])), { up, w, n, h } = laid(v, dir, on), z = h + lift * S.t, F = go(T, n, z), stem = on && on.stem, edge = past(on, up, v, dir, 0.15), c = up ? F : stem ? T : go(edge ? go(T, level(v), edge) : T, n, z + S.t / 2), f = up ? w : level(v).map(x => -x);
  const open = Math.min(...ways.flatMap((a, i) => ways.slice(i + 1).map(b => len(sub(a, b)))), 2), s0 = Math.min(0.16, S.od * 1.06 / Math.max(0.2, open)), P = { ...S, L: 0.114, w: Math.max(S.w, 0.102), ny: 2 };
  if (stem) near(d.rev(go(T, axisOf(v, dir), -0.03), axisOf(v, dir), [[0, 0], [0, B * 1.5], [0.05, B * 1.5], [0.05, 0]], 'alu', 12)); else if (many) across(g, edge ? go(F, level(v), edge - P.w / 2) : F, v, up, w, n, P); else palm(g, F, w, n, P, up ? B : 0.004 + edge);
  // A web from the palm out to the barrels, thick as the pad
  const side = norm(cross(UP, f)), hw = Math.max(P.w / 2, ...ways.map(u => Math.abs(dot(u, side)) * s0 + B * 0.8));
  if (up) near(d.rev(c, v, [[0, 0], [0, B * 1.2], [s0, B * 0.9], [s0, 0]], 'alu', 12));
  else near(d.ext(go(c, cross(f, side), -S.t / 2), cross(f, side), S.t, [[0, -P.w / 2], [0, P.w / 2], [-s0 - B * 0.5, hw], [-s0 - B * 0.5, -hw]], 'alu', { u: f }));
  // (each barrel from the web to its own conductor)
  const f0 = kind === 'flex' ? 0.1 : 0, Lb = S.barrel * 0.85, s1 = s0 + f0 + Lb + (up ? z : 0), aim = paths.map(P => sub(reach(P, s1 + edge), c));
  ways = aim.map(norm);
  if (kind === 'bolt') return edge + s0 + (up ? z : 0) + ways.map(u => halves(g, go(c, u, s0 - B * 0.5), u, r, w))[0] * 0.6;
  for (const [i, u] of ways.entries()) {
    const L = Math.max(0.08, len(aim[i]) - s0 - f0), p = go(c, u, s0 + f0), a = norm(cross(u, Math.abs(u[2]) > 0.8 ? w : UP));
    if (f0) near(d.ext(go(go(c, u, s0 - 0.02), a, -B * 0.9), a, B * 1.8, strip(Array.from({ length: 7 }, (_, j) => [(f0 + 0.03) * j / 6, -0.02 * Math.sin(Math.PI * j / 6) ** 2]), 0.012), 'cu', { u }));
    near(d.rev(p, u, [[-B * 0.4, 0], [-B * 0.4, B * 0.7], [B * 0.3, B], [B * 0.3, B * 0.8], [L - 0.02, B * 0.8], [L - 0.02, B], [L, r * 1.12]], 'alu', 10));
    near(d.ext(go(p, u, B * 0.3), u, L - 0.02 - B * 0.3, circle(B * 1.03, 6), 'alu', { flat: true }));
  }
  return s1 + edge - 0.025;
}
/* A tube's end at a terminal: a rounded cap, a split clamp round the tube and braids (or, rigid, a
   plate: 'bolt' from the clamp, 'weld' from the tube itself) from it to the pad, so the tube grows and the terminal is not pushed. More braids carry
   more current: one to each 800 A (judged). R the tube's radius. */
export function tubeEnd(g, T, v, R, { A = 2000, rigid = false, dir = null, lift = 0, on } = {}) {
  const d = new Detail(g), over = (on && on.len) || 0, gap = (rigid ? 0.05 : Math.max(0.12, 1.5 * R)) + (on && on.up ? on.h : 0) + (dir && level(v) && dot(level(v), level(dir) || v) > 0.5 ? Math.max(0, over - 0.05) : 0), w0 = 0.07 + 0.3 * R, { up, w, n, h } = laid(v, dir, on), S = { ...lugOf(40), L: 0.114, w: 0.102 };
  const s = norm(cross(v, Math.abs(v[2]) > 0.8 ? w : UP)), k = cross(v, s), at = (x, a, q) => go(go(go(T, v, x), s, Math.cos(a) * q), k, Math.sin(a) * q), E = gap + R * 0.55;
  if (on && on.stem) near(d.rev(go(T, axisOf(v, dir), -0.03), axisOf(v, dir), [[0, 0], [0, 0.045], [0.045, 0.045], [0.045, 0]], 'alu', 12)); else palm(g, go(T, n, h + lift * S.t), w, n, S, up ? 0.05 : 0.03);
  d.rev(go(T, v, gap), v, [[0, 0], [R * 0.06, R * 0.45], [R * 0.25, R * 0.82], [R * 0.55, R]], 'alu', 16);
  // The clamp: two halves and their bolts
  if (rigid !== 'weld') {
    d.ext(go(T, v, E + 0.03), v, w0, circle(R + 0.014, 18), 'alu', { u: s });
    near(d.ext(go(T, v, E + 0.03), v, w0, rrect(2 * R + 0.1, 0.034, 0.006, 1), 'alu', { u: s }));
    heads(g, [0.25, 0.75].flatMap(f => [1, -1].map(q => go(at(E + 0.03 + w0 * f, 0, q * (R + 0.032)), k, 0.017))), k, 0.0105);
  }
  if (rigid) { near(d.ext(go(go(T, v, -0.02), k, -0.01), k, 0.02, [[0, -0.05], [E + 0.06, -R * 0.8], [E + 0.06, R * 0.8], [0, 0.05]], 'alu', { u: v })); return E; }
  const m = Math.max(2, Math.min(6, Math.ceil(A / 800)));
  for (let i = 0; i < m; i++) {
    // (level, they arch over the terminal; standing up from it, they are all round)
    const a = up ? 2 * Math.PI * (i + 0.5) / m : -Math.PI * (i + 0.5) / m, q0 = 0.03, q1 = R + 0.012, foot = go(at(0, a, 1), sub(T, at(0, a, 1)), 1);
    d.tube([0, 0.25, 0.5, 0.75, 1].map(t => at(-0.005 + (E + 0.05) * t, a, q0 + (q1 - q0) * t ** 0.8 + 0.035 * Math.sin(Math.PI * t))).map((p, j) => (j ? p : go(p, sub(foot, T), 1))), 0.011, 'alu').fine = false;
  }
  return E;
}
// A tube's loose end: a cap, or from 330 kV a corona bell on it
export function tubeCap(g, T, v, R, Um) {
  const d = new Detail(g);
  if (Um >= 345) { const B = Math.max(0.165, R * 1.55); d.sph(...T, B, 'alu'); d.ext(go(T, v, B * 0.6), v, B * 0.4 + 0.06, circle(R + 0.012, 18), 'alu'); return B * 0.5; }
  d.rev(T, v, [[0, 0], [R * 0.05, R * 0.5], [R * 0.2, R * 0.86], [R * 0.45, R * 1.02], [R * 0.45 + 0.03, R * 1.02], [R * 0.45 + 0.03, R]], 'alu', 16);
  return R * 0.4;
}
/* A clamp round a conductor or a tube of radius R that runs along w, at p, and off it the barrel of
   the conductor (radius r) that leaves along v */
export function tee(g, p, w, v, R, r, { tap = true } = {}) {
  const d = new Detail(g), S = lugOf(r * 2000), B = S.od / 2, L = Math.max(0.09, Math.min(0.2, 0.05 + 1.6 * R + 1.2 * r)), a = norm(w), s = level(cross(a, UP)) || [1, 0, 0], k = cross(a, s), c = go(p, a, -L / 2), up = k[2] < 0 ? k.map(x => -x) : k;
  const t = 0.009 + 0.06 * R;
  near(d.ext(c, a, L, circle(R + t, R > 0.03 ? 18 : 10), 'alu', { u: s }));
  near(d.ext(c, a, L, rrect(2 * (R + 0.036), 0.03, 0.005, 1), 'alu', { u: s }));
  heads(g, (L > 0.14 ? [0.18, 0.5, 0.82] : [0.25, 0.75]).flatMap(f => [1, -1].map(q => go(go(go(c, a, L * f), s, q * (R + 0.022)), up, 0.015))), up, 0.0095);
  if (!tap) return 0;
  const z0 = R, sL = R + t + S.barrel * 0.8, m = 0.02;
  near(d.rev(go(p, v, z0), v, [[0, B * 1.25], [t + B * 0.5, B], [t + B * 0.5, B * 0.8], [sL - z0 - m, B * 0.8], [sL - z0 - m, B], [sL - z0, r * 1.12]], 'alu', 12));
  near(d.ext(go(p, v, R + t + B * 0.5), v, sL - m - R - t - B * 0.5, circle(B * 1.03, 6), 'alu', { flat: true }));
  return sL - 0.02;
}
/* What a bundle is tapped by: a clamp on each of its n conductors (radius r, sp apart, running along w at
   the middle p) and a flat bar between them, whose middle takes the tap's pad. A quad's bar is halfway
   up, between two uprights */
export function yoke(g, p, w, n, sp, r) {
  const d = new Detail(g), a = norm(w), s = norm(cross(a, UP)), up = UP, h = sp / 2, W = 0.12, at = (x, z) => go(go(p, s, x), up, z);
  const offs = n >= 4 ? [[h, h], [-h, h], [-h, -h], [h, -h]] : n === 3 ? [[0, h], [-h, -h], [h, -h]] : [[h, 0], [-h, 0]];
  for (const [x, z] of offs) tee(g, at(x, z), a, UP, r, r, { tap: false });
  const flat = (c, x0, x1) => d.ext(go(go(c, a, -W / 2), up, -0.01), up, 0.02, [[0, x0], [W, x0], [W, x1], [0, x1]].map(([q, x]) => [q, -x]), 'alu', { u: a });
  const post = (x, z0, z1) => d.ext(go(at(x, z0), a, -W / 2), a, W, [[-0.01, 0], [-0.01, z0 - z1], [0.01, z0 - z1], [0.01, 0]], 'alu', { u: s });   // (its outline's second axis points down)
  if (n >= 4) { for (const x of [-h, h]) post(x, -h + r, h - r); flat(p, -h, h); }
  else if (n === 3) { post(0, -h, h - r); flat(at(0, -h), -h + r, h - r); flat(p, -0.06, 0.06); }
  else flat(p, -h + r, h - r);
}
// A spacer's clamp on one conductor of a bundle, at p, the conductor along a
export function grip(g, p, a, r) {
  const d = new Detail(g), L = 0.051; a = norm(a);
  near(d.ext(go(p, a, -L / 2), a, L, circle(r + 0.013, 10), 'alu'));
}

/* The ends of one phase's conductor dressed: tubes, its conductors' primitives just made (not yet out
   of the layout); a and b what its start and its end are on:
     { as: 'term', dir, lift, many, on }   a terminal; dir the way its palm runs, lift how many pads lie
                                 under this one, many whether more than one conductor lands on it, on
                                 what it is: { h, d, n } its faces (laid), { stem } a connector's own
                                 barrel or a round stem the conductor runs into
     { as: 'tap', w, R }         a clamp on a busbar or another conductor of radius R along w
     { as: 'end' }               nothing: a tube's cap
   fit: how it is made off there ('comp', 'bolt', 'flex'; '' for its kind), A its current, Um its voltage */
export function dress(g, tubes, a, b, { fit = '', A = 2000, Um = 145 } = {}) {
  const t0 = tubes[0], rigid = t0.m === 'alu', trims = [0, 0];
  [a, b].forEach((e, i) => {
    if (!e || t0.pts.length < 2) return;
    const T = t0.pts.at(i ? -1 : 0), way = (q, s) => { const P = i ? q.pts.slice().reverse() : q.pts; return norm(sub(reach(P, s), P[0])); };
    if (t0.pts.reduce((L, p, j) => (j ? L + len(sub(p, t0.pts[j - 1])) : 0), 0) < 0.7) return;
    if (e.as === 'end') { if (rigid) trims[i] = tubeCap(g, T, way(t0, 0.3), t0.r, Um); return; }
    if (e.as === 'tap') {
      if (!rigid && tubes.length < 2) { trims[i] = tee(g, T, e.w, way(t0, 0.2), e.R, t0.r); return; }
      // A tube or a bundle: its end lands on a pad on the clamp's side towards it
      const w = norm(e.w), v = way(t0, 0.3), n = norm(go(v, w, -dot(v, w))), t = 0.009 + 0.06 * e.R, h = e.R + t + 0.012, L = Math.max(0.12, Math.min(0.2, 0.05 + 1.6 * e.R));
      tee(g, T, w, v, e.R, Math.max(t0.r, 0.02), { tap: false });
      near(new Detail(g).ext(go(go(T, n, e.R + t * 0.4), w, -L / 2), w, L, rrect(0.11, 2 * (t * 0.6 + 0.012), 0.004, 1), 'alu', { u: norm(cross(n, w)) }));
      e = { as: 'term', on: { h, d: h, n, w, up: true } };
    }
    if (rigid) { trims[i] = tubeEnd(g, T, way(t0, 0.3), t0.r, { A, rigid: fit === 'comp' ? 'weld' : fit === 'bolt' && 'bolt', dir: e.dir, lift: e.lift, on: e.on }); return; }
    if (tubes.length > 1) { if (tubes.every(q => len(sub(q.pts.at(i ? -1 : 0), T)) < 1e-3)) trims[i] = bundleLug(g, T, tubes.map(q => (i ? q.pts.slice().reverse() : q.pts)), t0.r, { ...e, kind: fit || 'comp' }); return; }
    const v = way(t0, 0.2);
    if (e.on && e.on.stem && !e.lift) return;   // (it runs into the barrel)
    if (fit !== 'flex') { trims[i] = lug(g, T, v, t0.r, { ...e, kind: fit || 'comp' }); return; }
    // A flat braid from the pad to the lug, bowed so the terminal takes no pull
    const S = lugOf(t0.r * 2000), f = 0.24, { w, n, h } = laid(v, e.dir, e.on), s = norm(cross(v, Math.abs(v[2]) > 0.8 ? w : UP)), d = new Detail(g), at = go(T, v, f);
    palm(g, go(T, n, h + (e.lift || 0) * S.t), w, n, S, 0.004);
    near(d.ext(go(T, s, -S.w / 2), s, S.w, strip(Array.from({ length: 13 }, (_, j) => [f * j / 12, -0.045 * Math.sin(Math.PI * j / 12) ** 2]), 0.012), 'cu', { u: v }));
    trims[i] = f + lug(g, at, v, t0.r, { dir: e.dir, on: { h: 0.006 } });
  });
  if (trims[0] || trims[1]) for (const q of tubes) q.trim = trims.map(x => Math.round(x * 1000) / 1000);
}

/* ---- What is inside, shown at an end cut back ---- */
// Wires laid round an axis: n of them w thick at radius R from p along v for L, a turn every lay (minus: left handed)
function lay(d, p, v, n, w, R, L, turn, m) {
  const s = norm(cross(v, Math.abs(v[2]) > 0.8 ? [1, 0, 0] : UP)), k = cross(v, s), j = R > 0 ? 8 : 1;
  for (let i = 0; i < n; i++) near(d.tube(Array.from({ length: j + 1 }, (_, q) => { const a = 2 * Math.PI * (i / n + L * q / j / turn); return go(go(go(p, v, L * q / j), s, R * Math.cos(a)), k, R * Math.sin(a)); }), w / 2, m));
}
/* A stranded conductor of radius r cut back at p, the way v it runs out: each layer STEP shorter than
   the one inside it. Gives how far back from p its outside layer ends. */
const STEP = 0.05;
export function cutStrands(g, p, v, r, text, m = 'alu') {
  const S = strandOf(r * 2000, text), d = new Detail(g), n = S.layers.length, back = STEP * n, from = go(p, v, -back);
  let R = 0;
  S.layers.forEach((k, i) => {
    const steel = i < S.core, w = (steel ? S.wc : S.w) / 1000, L = STEP * (n - i), D = 2 * R + (i ? 2 * w : w);
    lay(d, go(from, v, -0.02), v, k, i && S.keystone ? w * 1.15 : w, i ? R + w / 2 : 0, L + 0.02, (i === n - 1 || (n - i) % 2 ? 1 : -1) * Math.max(0.06, D * 12), S.keystone && !i ? 'rubber' : steel ? 'steelw' : S.make === 'cu' ? 'cu' : m);
    R = i ? R + w : w / 2;
  });
  return back;
}
// A cable cut back: its sheath, the copper screen wires, the insulation between its black screens and the conductor
export function cutCable(g, p, v, D, Um, text, multi) {
  const d = new Detail(g), r = D / 2, step = Math.max(0.05, 0.9 * D), at = (i, R, m, L = 1) => { const q = d.rev(go(p, v, -step * i), v, [[-0.03, 0], [-0.03, R], [step * L, R], [step * L, 0]], m, 20); q.fine = D < 0.07; };
  if (multi) { lay(d, go(p, v, -step), v, D > 0.02 ? 12 : 6, r * 0.42, r * 0.64, step, 20 * D, 'sign'); lay(d, go(p, v, -step), v, D > 0.02 ? 4 : 1, r * 0.4, D > 0.02 ? r * 0.27 : 0, step, 16 * D, 'sign'); return step; }
  const T = cableOf(D * 1000, Um), k = D * 1000 / T.d, rc = T.dc * k / 2000, ri = rc + (T.t + 2.5) * k / 1000, mk = readMake(text).make === 'cu' ? 'cu' : 'alu';
  at(4, ri + 0.0012, 'rubber'); lay(d, go(p, v, -step * 4 - 0.02), v, Math.min(40, Math.round(2 * Math.PI * ri / 0.0055)), 0.0024, ri + 0.0022, step + 0.02, 14 * D, 'cu');
  at(3, ri, 'rubber', 0.35); at(3, ri - 0.001, 'sign'); at(2, rc + 0.0015 * k, 'rubber', 0.4);
  const n = Math.min(24, Math.max(12, Math.round(rc * 2000 / 2)));
  at(2, rc - 0.0032 * k, mk, 2); lay(d, go(p, v, -step * 2), v, n, 2 * Math.PI * rc / n * 0.95, rc * (1 - Math.PI / n), step * 2, 24 * rc, mk);
  return step * 4;
}
/* The cleats that hold single core cables D thick at the points at along v: one round the three where
   they lie in a triangle, else one each, on a strut across under them */
export function cleats(g, at, v, D, tri) {
  const d = new Detail(g), s = norm(cross(v, UP)), W = 0.06, lo = Math.min(...at.map(p => p[2])) - D / 2 - 0.012, mid = at.reduce((a, p) => go(a, p, 1 / at.length), [0, 0, 0]), hw = Math.max(...at.map(p => Math.abs(dot(sub(p, mid), s)))) + D / 2 + 0.07;
  d.box(mid[0], mid[1], lo - 0.041, 0.041, 2 * hw, 0.041, 'galv', Math.atan2(v[1], v[0]));
  const body = (c, pg, holes, w) => { near(d.ext(go(c, v, -W / 2), v, W, pg, 'alu', { u: s, holes })).fine = false; for (const q of [1, -1]) heads(g, [go(go(c, s, q * w), UP, 0.013)], UP, 0.009); };
  const ear = (w, y0, y1) => [[-w, y0], [w, y0], [w, y1]];
  if (!tri) { for (const p of at) { const R = D / 2 + 0.009, w = R + 0.034; body(p, [...ear(w, -D / 2 - 0.012, 0.013), ...Array.from({ length: 9 }, (_, i) => { const a = 0.15 + (Math.PI - 0.3) * i / 8; return [R * Math.cos(a), Math.max(0.013, R * Math.sin(a))]; }), [-w, 0.013]], [circle(D / 2, 18)], R + 0.017); } return; }
  for (let i = 0; i + 2 < at.length; i += 3) {
    const c = at.slice(i, i + 3).reduce((a, p) => go(a, p, 1 / 3), [0, 0, 0]), loc = at.slice(i, i + 3).map(p => [dot(sub(p, c), s), p[2] - c[2]]), R = D / 2 + 0.009, y = Math.min(...loc.map(q => q[1])), w = D + 0.045, top = Math.max(...loc.map(q => q[1]));
    body([c[0], c[1], c[2]], [...ear(w, y - D / 2 - 0.012, 0.013), [R * 0.95, top + R * 0.35], ...Array.from({ length: 7 }, (_, j) => { const a = 0.45 + (Math.PI - 0.9) * j / 6; return [R * Math.cos(a), top + R * Math.sin(a)]; }), [-R * 0.95, top + R * 0.35], [-w, 0.013]], loc.map(q => circle(D / 2 - 0.0005, 18, ...q)), w - 0.016);
  }
}
