/* Cooling of oil-filled plant (a power transformer, a shunt reactor): detachable panel radiators
   and the fans and pumps that force them, and the axial fan itself, which the control building's
   air conditioners and extract fan and the generator's radiator use as well.

   Radiators (the detachable kind of EN 50216-6): pressed steel panels 520 mm wide on a 50 mm
   pitch, hung on a top and a bottom header, each header on a butterfly valve at the tank, so one
   can be taken off with the oil left in. The panels stand edge on to the unit's long sides, so air
   blown at a long side passes between them.

   Fans (EN 50216-12) stand on the side of a bank and blow level through it, all from the one
   side: fans that face each other across a bank cool it less (3 to 9% less heat carried off, in a
   study of the arrangements in the Journal of Power Technologies, papers.itc.pw.edu.pl, article
   724). Sizes, depths and free air follow a maker's range for oil cooled transformers (ebm-papst:
   450 to 910 mm). How many a unit takes
   goes by the heat its rating gives off, at about 15 K rise of the air.

   Unit coolers (EN 50216-10), for pumped oil (D.cooler 'unit'): a finned tube block between a top and
   a bottom header, its own two or three fans behind it and a pump under it, hung off the tank's end.
   A maker's range (Flakt Solyvent-Ventec Axicooler) stands 2.3 to 3.3 m high with two fans,
   3.3 to 3.8 m with three. */

import { Geo, place } from '../geo.js';
import { Detail, bolt, boltCircle, dial, face, gland } from './detail.js';

const add = (p, a, d) => p.map((v, i) => v + a[i] * d);

/* ---- The axial fan ------------------------------------------------------------------------- */
// d blade diameter, h overall depth (m), q free air (m3/h), n blades
export const FANS = {
  450: { d: 0.45, h: 0.25, q: 7000, n: 5 }, 500: { d: 0.5, h: 0.28, q: 8900, n: 5 },
  630: { d: 0.63, h: 0.32, q: 10000, n: 5 }, 800: { d: 0.8, h: 0.4, q: 25000, n: 7 }, 910: { d: 0.91, h: 0.41, q: 30400, n: 7 },
};
export const TIP = 0.012;                      // clearance of the blade tips inside the shroud
const WALL = 0.014, GAP = 0.05;                // the shroud's wall, and how far it stands off what it is bolted to
export const shroudR = d => d / 2 + TIP + WALL + 0.032;   // over the inlet's rolled lip
export const fanDepth = f => GAP + f.h;

/* Seven strokes for a number on a plate, as [across, up, wide, high] in a cell 0.6 by 1 */
const STROKES = { a: [0, 0.94, 0.56, 0.12], b: [0.24, 0.5, 0.12, 0.5], c: [0.24, 0, 0.12, 0.5], d: [0, 0, 0.56, 0.12], e: [-0.24, 0, 0.12, 0.5], f: [-0.24, 0.5, 0.12, 0.5], g: [0, 0.47, 0.56, 0.12] };
const DIGIT = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
export function numberPlate(g, p, a, size, no, m = 'warn') {
  const F = face(g, [p[0], p[1], p[2] - size / 2], a), t = String(no), h = size * 0.52, w = h * 0.76;
  F.panel(0, 0, size, size, 0, 0.006, 'rubber');
  [...t].forEach((c, i) => {
    const u = (i - (t.length - 1) / 2) * w;
    for (const k of DIGIT[+c] || '') { const [x, z, sw, sh] = STROKES[k]; F.panel(u + x * h * 0.9, size * 0.23 + z * h, sw * h, sh * h, 0.006, 0.003, m); }
  });
}

/* One fan bolted to a face at c, its axis a pointing away from the face, at the side the air comes
   from: a black shroud with a rolled inlet, the rotor inside it, the motor in the hub carried by
   the wire guard, a number plate at the middle of the guard, four standoffs back to the face.
   o: { no (its number), ph (the angle its blades stand at), feet (false: none), out (it blows out,
   the air coming from the face behind it) } */
export function axialFan(g, c, a, f, o = {}) {
  const d = new Detail(g), R = f.d / 2, ri = R + TIP, ro = ri + WALL, gap = o.feet === false ? 0 : GAP, hs = f.h * 0.52;
  const at = t => add(c, a, t), right = [-a[1], a[0], 0], up = [a[1] * right[2] - a[2] * right[1], a[2] * right[0] - a[0] * right[2], a[0] * right[1] - a[1] * right[0]];
  const flat = Math.abs(a[2]) > 0.9, U = flat ? [1, 0, 0] : right, V = flat ? [0, 1, 0] : [0, 0, 1];
  const polar = (r, th, t) => add(add(at(t), U, r * Math.cos(th)), V, r * Math.sin(th));
  // Shroud: a straight duct opening into the inlet's rolled lip
  d.rev(at(gap), a, [[0, ri], [hs * 0.72, ri], [hs * 0.88, ri + 0.008], [hs, ri + 0.028], [hs - 0.004, ro + 0.032], [hs - 0.018, ro + 0.03], [hs * 0.8, ro + 0.004], [hs * 0.7, ro], [0, ro], [0, ri]], 'fan', 36);
  const w = hs * 0.74, rh = R * 0.3;
  g.rotor(at(gap + hs * 0.46), o.out ? a.map(v => -v || 0) : a, { r: R, rh, n: f.n, w, ph: o.ph || 0 });
  // Motor, and the guard it hangs on: rings and spokes dished out over the inlet
  const zg = r => gap + hs + 0.01 + (f.h - hs - 0.03) * Math.sqrt(Math.max(0, 1 - (r / (ro + 0.03)) ** 2.4));
  const rm = rh * 0.86, top = zg(rm);
  d.rev(at(gap + hs * 0.46 + w * 0.54), a, [[0, rm * 0.9], [0.01, rm], [top - gap - hs * 0.46 - w * 0.54 - 0.012, rm], [top - gap - hs * 0.46 - w * 0.54, rm * 0.86], [top - gap - hs * 0.46 - w * 0.54, 0]], 'steelw', 20);
  const N = f.d > 0.7 ? 7 : 5, wire = 0.0032 + f.d * 0.001;
  for (let i = 1; i <= N; i++) { const r = rm + (ro + 0.026 - rm) * i / N; d.ringAx(at(zg(r)), a, r, wire, 'fan', [4, 28]); }
  const ns = f.d > 0.7 ? 10 : 8;
  for (let i = 0; i < ns; i++) {
    const th = (i + 0.5) * 2 * Math.PI / ns, r1 = rm + (ro - rm) * 0.62;
    d.cylAx(polar(rm * 0.8, th, top - 0.004), polar(r1, th, zg(r1)), wire * 1.2, 'fan');
    d.cylAx(polar(r1, th, zg(r1)), polar(ro + 0.026, th, zg(ro + 0.026)), wire * 1.2, 'fan');
  }
  if (o.no != null && !flat) numberPlate(g, at(top), a, Math.min(0.13, rm * 1.7), o.no);
  if (o.feet !== false) {
    // Ears on the shroud, each on a standoff bolted to the bars behind it (footAt)
    for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      const [u, v] = footAt(f.d), p = t => add(add(at(t), U, su * u), V, sv * v);
      d.cylAx(p(0), p(gap + 0.03), 0.013, 'galv');
      d.cylAx(p(gap + 0.006), p(gap + 0.014), 0.034, 'fan');
      bolt(g, p(gap + 0.03), a, 0.011);
    }
  }
  // On the drawings: the shroud, and the hub in it
  g.cylAx(at(gap), at(gap + hs), ro + 0.02, 'cab').only2d = true;
  g.cylAx(at(gap + hs), at(f.h), rm, 'cab').only2d = true;
}
// Where a fan's four feet stand, across and up from its axis
export function footAt(d) { const r = d / 2 + TIP + WALL + 0.02, v = r * 0.62; return [Math.sqrt(r * r - v * v), v]; }

/* A fan set into the round opening (bore r) of a casing's face, blowing out through its guard: c the
   middle of the opening on the outer face, a the way that faces, dep how deep the opening is. The
   motor stands behind the hub on a bracket across the opening's dark back. o: { ph } */
export function recessedFan(g, c, a, r, dep, o = {}) {
  const d = new Detail(g), R = r - TIP, rh = R * 0.27, n = o.n || (R > 0.5 ? 7 : 5), w = Math.min(dep * 0.42, R * 0.42), at = t => add(c, a, t);
  const flat = Math.abs(a[2]) > 0.9, U = flat ? [1, 0, 0] : [-a[1], a[0], 0], V = flat ? [0, 1, 0] : [0, 0, 1];
  const polar = (rr, th, t) => add(add(at(t), U, rr * Math.cos(th)), V, rr * Math.sin(th));
  const tf = -0.03 - w / 2;
  g.rotor(at(tf), a.map(v => -v || 0), { r: R, rh, n, w, ph: o.ph || 0 });
  d.rev(at(-dep), a, [[0.004, 0], [0.004, r - 0.001], [dep, r - 0.001], [dep + 0.006, r + 0.004], [dep + 0.004, r + 0.02], [dep, r + 0.022]], 'fan', 40);
  d.cylAx(at(-dep + 0.004), at(tf - w / 2 - 0.004), rh * 0.8, 'steelw');
  for (const th of [0.6, 0.6 + Math.PI / 2]) d.cylAx(polar(r * 0.98, th, -dep + 0.03), polar(r * 0.98, th + Math.PI, -dep + 0.03), 0.012, 'steelw');
  // The guard: rings on spokes, dished out a little, round a badge at the middle
  const N = Math.max(5, Math.round(R / 0.045)), wire = 0.0025 + R * 0.0012, z = q => 0.012 + 0.03 * Math.sqrt(Math.max(0, 1 - (q / (r + 0.012)) ** 2));
  for (let i = 1; i <= N; i++) { const q = rh + (r + 0.012 - rh) * i / N; d.ringAx(at(z(q)), a, q, wire, 'fan', [4, 30]); }
  for (let i = 0; i < 8; i++) { const th = i * Math.PI / 4 + 0.2, m = r * 0.72; d.cylAx(polar(rh * 0.9, th, z(rh)), polar(m, th, z(m)), wire * 1.3, 'fan'); d.cylAx(polar(m, th, z(m)), polar(r + 0.012, th, z(r + 0.012)), wire * 1.3, 'fan'); }
  d.rev(at(z(rh) - 0.004), a, [[0, rh], [0.006, rh], [0.01, rh * 0.8], [0.01, 0]], 'fan', 24);
}

/* ---- How many fans, and where -------------------------------------------------------------- */
// Air a unit's radiators need, m3/h: its loss at the fan-cooled rating, about 12 MVA^0.7 kW,
// carried off with the air warming by 15 K
export const airFor = mva => 12 * Math.pow(Math.max(0.1, mva), 0.7) / (1.13 * 1.007 * 15) * 3600;
/* The fans on one bank, on a face fw wide (out from the tank) and fh high, for q m3/h: small units
   take one or two 450 mm fans one over the other, the next sizes 500 mm fans in two columns set
   half a step apart so they nest, the large ones a column of 800 or 910 mm fans. A fan on a
   radiator moves about three quarters of its free air. Gives { f, at: [[across, up], ...] } from
   the middle of the face; fewer or smaller where the face has no room for more. */
export function fanLayout(q, fw, fh) {
  const need = f => Math.ceil(q / (f.q * 0.75) - 0.05), out = f => 2 * shroudR(f.d);
  const column = (f, n) => { const p = out(f) + 0.04, m = Math.min(n, Math.floor((fh + 0.04) / p)); return m < 1 || out(f) > fw + 0.24 ? null : { f, at: Array.from({ length: m }, (_, i) => [0, ((m - 1) / 2 - i) * Math.min((fh - out(f)) / Math.max(1, m - 1), p * 1.25)]) }; };
  const nested = (f, n) => {
    const D = out(f) + 0.02, u = Math.min(D * 0.8, Math.max(D * 0.55, fw + 0.12 - D)) / 2, s = Math.sqrt(D * D - 4 * u * u), step = Math.max(s, D / 2);
    const m = Math.min(n, Math.floor((fh - D) / step + 1e-6) + 1);
    return m < 3 || fw < D ? null : { f, at: Array.from({ length: m }, (_, i) => [i % 2 ? u : -u, ((m - 1) / 2 - i) * step]) };
  };
  const small = FANS[450], mid = FANS[500], big = FANS[800], huge = FANS[910];
  const tries = [() => need(small) <= 1 && column(small, 1), () => need(small) <= 2 && need(mid) < 2 && column(small, 2),
    () => need(mid) <= 6 && nested(mid, 2 * Math.ceil(Math.max(4, need(mid)) / 2)), () => need(big) * (out(big) + 0.04) <= fh + 0.04 && column(big, need(big)),
    () => column(huge, need(huge)), () => column(big, need(big)), () => column(mid, need(mid)), () => column(small, need(small))];
  for (const t of tries) { const r = t(); if (r) return r; }
  const s = Math.min(fw + 0.2, fh) - 0.12;                      // a face too small for any: one to fit it
  return s > 0.15 ? { f: { d: s, h: 0.5 * s + 0.02, q: 0, n: 5 }, at: [[0, 0]] } : null;
}

/* ---- The radiators ------------------------------------------------------------------------- */
/* One detachable radiator hung on a wall that faces along y: o: { x (its middle), yo, s (the wall
   stands at yo + s wall and faces s), wall, y0, y1 (the first and last panel, measured like wall),
   np panels, z0, z1 (their foot and top), w (their width), k (the size of its valves, 1 on a power
   transformer), pumped (its bottom header goes to a pump, not to the tank), gap2d (between the panels the drawings show) }. */
export function radiator(g, o) {
  const d = new Detail(g), { x, s, wall, y0, y1, np, z0, z1, w } = o, k = o.k || 1, Y = v => (o.yo || 0) + s * v, tk = 0.014, step = (y1 - y0) / (np - 1), hr = z1 - z0;
  for (let f = 0; f < np; f++) d.box(x, Y(y0 + f * step), z0, w, tk, hr, 'rad');
  // On the drawings a few of the panels stand for all of them: every one would plot as a black block
  const nd = Math.max(2, Math.round((y1 - y0) / (o.gap2d || 0.13)));
  for (let f = 0; f <= nd; f++) g.box(x, Y(y0 + f * (y1 - y0) / nd), z0, w, tk, hr, 'rad').only2d = true;
  // The oil channels pressed into the last panel's face
  for (let i = -3; i <= 3; i++) d.cyl(x + i * w / 7.6, Y(y1 + tk / 2 - 0.004), z0 + 0.07, 0.015, hr - 0.14, 'rad');
  const zh = headers(z0, z1, k), rh = 0.045 * (0.4 + 0.6 * k);
  zh.forEach((z, top) => {
    // Header through the panels to its end cap; at the tank a butterfly valve between flanges, its
    // lever and position plate (the bottom one of a pumped bank goes to the pump instead)
    const pumped = o.pumped && !top, from = pumped ? y0 - 0.05 : wall, u = rh / 0.045;
    g.cylAx([x, Y(from), z], [x, Y(y1 + 0.03), z], rh, 'tank');
    d.rev([x, Y(y1 + 0.03), z], [0, s, 0], [[-0.012, rh + 0.011], [0.012, rh + 0.011], [0.022, rh - 0.001], [0.022, 0]], 'tank', 16);
    d.cyl(x, Y(y1 + 0.012), top ? z + rh + 0.005 : z - rh - 0.017, 0.011, 0.014, 'brass').hex = true;       // vent plug on top, drain plug below
    if (pumped) { d.cylAx([x, Y(from - 0.012), z], [x, Y(from + 0.01), z], rh + 0.011, 'tank'); return; }
    for (const v of [0.045, 0.125]) d.cylAx([x, Y(wall + v * k), z], [x, Y(wall + v * k + 0.018), z], 0.085 * u, 'steel');
    g.cylAx([x, Y(wall + 0.063 * k), z], [x, Y(wall + 0.125 * k), z], 0.07 * u, 'tank');
    boltCircle(g, [x, Y(wall + 0.125 * k + 0.018), z], 0.07 * u, 4, [0, s, 0], 0.009);
    d.cylAx([x, Y(wall + 0.094 * k), z + 0.065 * u], [x, Y(wall + 0.094 * k), z + 0.1 * u], 0.01, 'steel');
    d.box(x + 0.045, Y(wall + 0.094 * k), z + 0.1 * u, 0.12, 0.022, 0.008, 'valve');
  });
  // Lifting eye on the top, welded to the panel nearest the middle (an even number has none there)
  const ye = Y(y0 + Math.floor((np - 1) / 2) * step);
  d.box(x, ye, z1 - 0.005, 0.07, 0.012, 0.055, 'tank');
  d.cylAx([x, ye - 0.008, z1 + 0.026], [x, ye + 0.008, z1 + 0.026], 0.014, 'steelw');
}
// The levels of its bottom and top headers
const headers = (z0, z1, k) => [z0 + 0.09 * (0.4 + 0.6 * k), z1 - 0.1 * (0.4 + 0.6 * k)];
/* What holds radiators side by side in a bank: flat bars across the end, top and bottom, bolted to
   each one, short ties between neighbours, and on both open sides rods welded across the panel
   edges, level ones and one slanting in each space between them. xs: the radiators' middles, the
   rest as in radiator(). Gives the bank's two sides. */
export function bracing(g, o, xs) {
  const d = new Detail(g), { s, y0, y1, z0, z1, w } = o, Y = v => (o.yo || 0) + s * v, hr = z1 - z0;
  const xa = Math.min(...xs) - w / 2, xz = Math.max(...xs) + w / 2, ye = y1 + 0.017;
  for (const z of [z0 + 0.015, z1 - 0.055]) {
    d.box((xa + xz) / 2, Y(ye), z, xz - xa + 0.08, 0.01, 0.05, 'galv');
    for (const x of xs) for (const u of [-w * 0.42, w * 0.42]) bolt(g, [x + u, Y(ye + 0.005), z + 0.025], [0, s, 0], 0.009);
  }
  for (let i = 0; i + 1 < xs.length; i++) for (const f of [0.28, 0.5, 0.72]) d.box((xs[i] + xs[i + 1]) / 2, Y(y1 + 0.012), z0 + f * hr, xs[i + 1] - xs[i] - w + 0.06, 0.008, 0.03, 'galv');
  const lv = [0.03, 0.2, 0.44, 0.68, 0.92].map(f => z0 + f * hr);
  for (const sx of [-1, 1]) {
    const x = sx < 0 ? xa - 0.007 : xz + 0.007;
    lv.forEach((z, i) => {
      d.cylAx([x, Y(y0 - 0.02), z], [x, Y(y1 + 0.02), z], 0.007, 'galv');
      if (i) d.cylAx([x, Y(i % 2 ? y0 : y1), lv[i - 1]], [x, Y(i % 2 ? y1 : y0), z], 0.006, 'galv');
    });
  }
  return [xa, xz];
}

export const RAD_Y0 = 0.25, RAD_Y1 = 0.08;     // the first panel out from the tank end, and the last in from the bank's depth
// The ends the coolers stand at: both, or the one D.radOne gives (1 the +y end, else the -y one)
const endsOf = D => D.radOne ? [D.radOne === 1 ? 1 : -1] : [-1, 1];
/* The banks at both ends of the tank (one end where D.radOne), and where fans or pumps force
   them, those. D, G: the unit's sizes and outline (power.js). D.lvY: how far along the tank what
   stands on its LV side reaches, for the side the fans go on. */
export function coolers(g, D, G) {
  if (G.bank) return coolerBank(g, D, G);
  if (!(D.radN > 0) || (D.cooler === 'unit' && unitCoolers(g, D, G))) return;
  const d = new Detail(g), { L, W, H } = D, { radD, zb, zt } = G;
  const fans = D.cooling === 'ONAF' || D.cooling === 'OFAF', zr0 = zb + Math.min(H * 0.3, 0.35), zr1 = zt - Math.min(0.3, H * 0.2), hr = zr1 - zr0;
  const bw = W * 0.92 / D.radN, nRad = Math.max(1, Math.floor((bw - 0.02) / 0.56)), pw = Math.min(0.52, bw * 0.9);
  const y0 = L / 2 + RAD_Y0, y1 = L / 2 + radD - RAD_Y1, np = Math.max(5, Math.round((y1 - y0) / 0.05) + 1);
  const zh = headers(zr0, zr1, 1), ends = endsOf(D), pumps = D.cooling === 'OFAF' && zr0 > 0.75;
  let no = 1;
  for (const s of ends) {
    const Y = v => s * v, xs = [];
    for (let b = 0; b < D.radN; b++) {
      const xb = -W * 0.46 + bw * (b + 0.5), mine = [];
      for (let r = 0; r < nRad; r++) mine.push(xb + (r - (nRad - 1) / 2) * 0.56);
      xs.push(...mine);
      if (pumps) pumpSet(g, d, xb, mine, s, L, zr0, zh[0], y0);
    }
    const o = { s, wall: L / 2, y0, y1, np, z0: zr0, z1: zr1, w: pw, pumped: pumps };
    for (const x of xs) radiator(g, { ...o, x });
    const [xa, xz] = bracing(g, o, xs);
    if (!fans) continue;
    /* Fans on the LV side of the bank, the side a unit is rolled out to and serviced from; on the
       HV side at an end where the LV cable box or its arresters reach out past the tank */
    const side = Math.max(D.boxY || 0, s > 0 ? D.lvY || 0 : 0) > L / 2 + 0.05 ? 1 : -1, face = side < 0 ? xa : xz;
    const F = fanLayout(airFor(D.mva || 1) / ends.length, y1 - y0, hr - 0.06);
    if (!F) continue;
    const ym = (y0 + y1) / 2 + 0.02, zm = (zr0 + zr1) / 2, a = [side, 0, 0], xb = face + side * 0.02, [fu, fv] = footAt(F.f.d);
    // The conduit for their cables runs beside the bank, clear of the shrouds, and carries the bars' ends
    const us = F.at.map(q => q[0]), yk = Math.min(y0 - 0.025, ym + Math.min(...us) - shroudR(F.f.d) - 0.045), y9 = Math.max(y1 + 0.02, ym + Math.max(...us) + fu + 0.03);
    F.at.forEach(([u, v], i) => {
      // Two bars behind it across the bank, which its feet are bolted to
      for (const k of [-1, 1]) d.box(xb, Y((yk - 0.02 + y9) / 2), zm + v + k * fv - 0.014, 0.01, y9 - yk + 0.02, 0.028, 'galv');
      axialFan(g, [xb + side * 0.006, Y(ym + u), zm + v], a, F.f, { no: no++, ph: (i * 0.9 + (s > 0 ? 0.4 : 0)) % 6.28 });
    });
    // Each fan's cable down a conduit beside the bank to the fan junction box under it
    const yc = Y(yk), xc = xb + side * 0.02, zb0 = Math.max(0.42, zr0 - 0.42), yj = Y(Math.max(yk, L / 2 + 0.25));
    d.tube([[xc, yc, zm + F.at[0][1]], [xc, yc, zb0 + 0.26]], 0.013, 'galv');
    for (const [u, v] of F.at) {
      // Out of a gland in the conduit, hanging in a bight, up into the terminal box on the shroud's side
      const ys = Y(ym + u - F.f.d / 2 - TIP - WALL - 0.03), z = zm + v - 0.03, xt = xb + side * (GAP + F.f.h * 0.2), sag = Math.min(0.09, 0.03 + Math.abs(ys - yc) * 0.3);
      d.box(xt, ys, z, 0.075, 0.05, 0.075, 'cab');
      d.cylAx([xc, yc, z + 0.05], [xc + side * 0.035, yc, z + 0.05], 0.013, 'rubber');
      d.tube([0, 0.12, 0.3, 0.5, 0.7, 0.88, 1].map(t => [xc + side * 0.035 + (xt - xc - side * 0.035) * Math.min(1, t * 1.6), yc + (ys - yc) * t, z + 0.05 * (1 - t) - sag * 4 * t * (1 - t)]), 0.007, 'cable');
    }
    g.box(xc, yj, zb0, 0.13, 0.24, 0.26, 'cab');
    d.box(xc + side * 0.067, yj, zb0 + 0.015, 0.006, 0.22, 0.23, 'paint');
    d.box(xc - side * 0.075, yj, 0.3, 0.04, 0.04, zb0 - 0.06, 'galv');        // on a post on the plinth
    d.box(xc - side * 0.075, yj, 0.3, 0.13, 0.13, 0.01, 'galv');
    gland(g, xc, yj + 0.05, zb0, 0.014);
    d.tube([[xc, yj + 0.05, zb0 - 0.03], [xc, yj + 0.05, 0.3]], 0.012, 'cable');
  }
}

/* The bank standing apart (G.bank, power.js bankGeom): two oil pipes from valves on the tank's end run
   out along the unit's axis, the hot one at the top, on a steel frame of their own, with radiators
   hung on both sides of them, four to a set. Fans blow level through each row from the far end, and a
   pump in the return pipe drives the oil (OFAF). It stands on a slab in the bund, with a walkway's
   room under the pipes between it and the tank. */
function coolerBank(g, D, G) {
  const d = new Detail(g), { L, H } = D, { zb, zt, bank: B } = G, s = B.s, Y = v => s * v, rp = 0.13, floor = -(D.bundD || 0.9) - 0.25, zs = 0.15;
  const z0 = Math.max(zb, zs + 0.9), z1 = Math.max(z0 + 1.2, zt - Math.min(0.3, H * 0.2)), zh = headers(z0, z1, 1), len = B.y1 - B.y0, mid = (B.y0 + B.y1) / 2;
  const fans = D.cooling === 'ONAF' || D.cooling === 'OFAF', forced = D.cooling === 'OFAF';
  g.box(0, Y(mid), floor, 2 * B.r + 0.4, len + 0.4, zs - floor, 'conc');
  // The pipes, a butterfly valve between flanges at the tank and another at the bank, and a bellows between
  zh.forEach((z, top) => {
    g.cylAx([0, Y(L / 2), z], [0, Y(B.y1), z], rp, 'tank');
    d.cylAx([0, Y(B.y1 - 0.03), z], [0, Y(B.y1 + 0.02), z], rp + 0.06, 'steel');
    for (const v of [L / 2 + 0.08, B.y0 - 0.22]) {
      for (const e of [0, 0.09]) d.cylAx([0, Y(v + e), z], [0, Y(v + e + 0.022), z], rp + 0.07, 'steel');
      boltCircle(g, [0, Y(v + 0.112), z], rp + 0.045, 8, [0, s, 0], 0.011);
      d.cylAx([0, Y(v + 0.055), z + rp], [0, Y(v + 0.055), z + rp + 0.1], 0.012, 'steel');
      d.box(0.06, Y(v + 0.055), z + rp + 0.1, 0.18, 0.026, 0.01, 'valve');
    }
    if (D.bankGap > 1) for (let i = 0; i < 5; i++) d.ringAx([0, Y(L / 2 + 0.32 + i * 0.045), z], [0, 1, 0], rp + 0.012, 0.014, 'steelw', [6, 20]);
    if (forced && !top) {
      const v = L / 2 + Math.max(0.55, D.bankGap / 2 - 0.25);
      g.cylAx([0, Y(v), z], [0, Y(v + 0.5), z], rp + 0.1, 'cab');
      d.box(0, Y(v + 0.25), z + rp + 0.09, 0.16, 0.16, 0.08, 'cab');
    }
  });
  // The frame: a portal at each end and one in the middle of a long bank, the pipes on its beams
  const at = len > 4 ? [B.y0 + 0.12, mid, B.y1 - 0.12] : [B.y0 + 0.12, B.y1 - 0.12], w = 0.27;
  for (const v of at) {
    for (const x of [-w, w]) { g.box(x, Y(v), zs, 0.12, 0.12, zh[1] - rp - zs, 'steel'); d.box(x, Y(v), zs, 0.26, 0.26, 0.02, 'steel'); }
    for (const z of zh) g.box(0, Y(v), z - rp - 0.12, 2 * w + 0.12, 0.1, 0.12, 'steel');
  }
  for (const x of [-w, w]) d.cylAx([x, Y(at[0]), zs + 0.1], [x, Y(at[1]), zh[1] - rp - 0.14], 0.018, 'steel');
  // Radiators on both sides, hung out square to the pipes; an outer rail on legs carries their far ends
  const n = Math.max(2, Math.floor((len - 0.3) / 0.6)), np = Math.max(8, Math.round((B.r - 0.55) / 0.075) + 1), xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * 0.6);
  for (const side of [-1, 1]) {
    const own = new Geo();
    for (const x of xs) radiator(own, { x, s: 1, wall: rp, y0: 0.45, y1: B.r - 0.08, np, z0, z1, w: 0.52, gap2d: 0.4 });
    bracing(own, { s: 1, y0: 0.45, y1: B.r - 0.08, z0, z1, w: 0.52 }, xs);
    for (const q of place(own.p, [0, Y(mid), 0], side > 0 ? -Math.PI / 2 : Math.PI / 2)) g.p.push(q);
    g.box(side * (B.r - 0.2), Y(mid), z0 - 0.12, 0.1, len - 0.1, 0.1, 'steel');
    for (const v of at) g.box(side * (B.r - 0.2), Y(v), zs, 0.1, 0.1, z0 - 0.12 - zs, 'steel');
    if (!fans) continue;
    const F = fanLayout(airFor(D.mva || 1) / 2, B.r - 0.5, z1 - z0 - 0.06), xm = side * (B.r + 0.45) / 2, yf = Y(mid + xs[n - 1] + 0.31), zm = (z0 + z1) / 2, fv = F && footAt(F.f.d)[1];
    if (F) F.at.forEach(([u, v], i) => {
      for (const k of [-1, 1]) d.box(xm, yf, zm + v + k * fv - 0.014, B.r - 0.4, 0.01, 0.028, 'galv');
      axialFan(g, [xm + u, yf + s * 0.006, zm + v], [0, s, 0], F.f, { no: (side > 0 ? F.at.length : 0) + i + 1, ph: (i * 0.9 + (side > 0 ? 0.4 : 0)) % 6.28 });
    });
  }
  // The box its fans and pump are fed from, on the slab's edge
  g.box(-w - 0.35, Y(B.y1 + 0.02), zs + 0.75, 0.5, 0.25, 0.7, 'cab');
  for (const k of [-0.18, 0.18]) d.box(-w - 0.35 + k, Y(B.y1 + 0.02), zs, 0.05, 0.05, 0.75, 'galv');
}

/* An oil pump under a bank (OFAF): the bottom headers drop into a manifold, and a canned motor pump
   on its own valve drives the oil back into the tank, with its terminal box and flow indicator. */
function pumpSet(g, d, xb, xs, s, L, zr0, zhead, y0) {
  const Y = v => s * v, zp = zr0 - 0.2, ym = L / 2 + 0.78, zm = zr0 - 0.09;
  for (const x of xs) g.cyl(x, Y(ym), zm, 0.045, zhead - zm, 'tank');
  if (xs.length > 1) g.cylAx([Math.min(...xs) - 0.09, Y(ym), zm], [Math.max(...xs) + 0.09, Y(ym), zm], 0.055, 'tank');
  g.cyl(xb, Y(ym), zp - 0.055, 0.055, zm - zp + 0.055, 'tank');
  g.cylAx([xb, Y(L / 2), zp], [xb, Y(ym + 0.055), zp], 0.055, 'tank');
  for (const v of [0.05, 0.13, 0.2, 0.62]) d.cylAx([xb, Y(L / 2 + v), zp], [xb, Y(L / 2 + v + 0.018), zp], 0.095, 'steel');
  d.box(xb + 0.05, Y(L / 2 + 0.1), zp + 0.1, 0.12, 0.022, 0.008, 'valve');
  d.cyl(xb, Y(L / 2 + 0.1), zp + 0.05, 0.01, 0.05, 'steel');
  g.cylAx([xb, Y(L / 2 + 0.22), zp], [xb, Y(L / 2 + 0.62), zp], 0.13, 'cab');
  d.rev([xb, Y(L / 2 + 0.218), zp], [0, s, 0], [[0, 0.06], [0, 0.11], [0.02, 0.136], [0.05, 0.136], [0.06, 0.13]], 'cab', 24);
  for (let i = 0; i < 4; i++) d.cylAx([xb, Y(L / 2 + 0.32 + i * 0.07), zp], [xb, Y(L / 2 + 0.335 + i * 0.07), zp], 0.138, 'cab');
  d.box(xb, Y(L / 2 + 0.42), zp + 0.125, 0.14, 0.12, 0.07, 'cab');
  dial(g, [xb + 0.06, Y(ym), zp + 0.02], [1, 0, 0], 0.045);
}

/* Unit coolers at both ends of the tank (or the one, as the banks), D.radN to an end or as many as fit: the oil comes off the top
   of the tank by a valve into the top header, down the finned tubes, and a pump under the bottom header
   drives it back past a flow indicator into the tank. The fans draw the air from the tank's side and blow it out.
   Each has two or three fans, the smallest that carry its share of the loss. Gives false where the
   tank's end has no room for even one (the radiators then stand there). */
function unitCoolers(g, D, G) {
  const d = new Detail(g), { L, W } = D, { zb, zt } = G, zTop = zt - 0.42, room = zTop - zb - 0.95;
  const out = f => 2 * shroudR(f.d), high = (f, n) => n * (out(f) + 0.04) + 0.36;
  let best = null, nc = D.radN, bw = 0;
  for (; nc > 0; nc--) {
    const q = airFor(D.mva || 1) / endsOf(D).length / nc;
    bw = W * 0.92 / nc;
    for (const f of Object.values(FANS)) for (const n of [2, 3]) if (out(f) + 0.06 <= bw - 0.05 && high(f, n) <= room && (!best || best.n * best.f.q * 0.6 < q)) best = { f, n };
    if (best) break;
  }
  if (!best) return false;
  const { f, n } = best, cw = out(f) + 0.06, h = high(f, n), z0 = zTop - h, zh = [z0 + 0.09, zTop - 0.09], v0 = 0.34, v1 = 0.54, v2 = 0.7, rp = 0.062;
  let no = 1;
  for (const s of endsOf(D)) for (let b = 0; b < nc; b++) {
    const x = -W * 0.46 + bw * (b + 0.5), Y = v => s * (L / 2 + v), mid = (a, c) => Y((a + c) / 2);
    // The finned block between its headers, in a frame; the plenum behind it that the fans stand on
    g.box(x, mid(v0, v1), z0 + 0.18, cw - 0.06, v1 - v0 - 0.02, h - 0.36, 'rad');
    for (let z = z0 + 0.22; z < zTop - 0.2; z += 0.06) d.box(x, mid(v0, v1), z, cw - 0.05, v1 - v0 + 0.004, 0.008, 'rad');
    for (const z of [z0, zTop - 0.18]) {
      g.box(x, mid(v0, v1), z, cw, v1 - v0 + 0.02, 0.18, 'tank');
      const a = z === z0 ? -1 : 1, zf = z === z0 ? z0 : zTop;
      d.box(x, mid(v0, v1), a < 0 ? zf - 0.016 : zf, cw + 0.05, v1 - v0 + 0.07, 0.016, 'tank');
      const m = Math.max(3, Math.round(cw / 0.14)), pts = [];
      for (const v of [v0 - 0.022, v1 + 0.022]) for (let i = 0; i < m; i++) pts.push([x + (i / (m - 1) - 0.5) * (cw - 0.03), Y(v), zf + a * 0.016]);
      new Detail(g).bolts(pts, [0, 0, a], 0.009);
    }
    for (const k of [-1, 1]) d.box(x + k * (cw / 2 - 0.012), mid(v0, v2), z0 + 0.18, 0.024, v2 - v0, h - 0.36, 'tank');
    g.box(x, mid(v1, v2), z0 + 0.14, cw, v2 - v1, h - 0.28, 'tank');
    for (let i = 0; i < n; i++) {
      const z = z0 + 0.18 + (h - 0.36) * (i + 0.5) / n;
      d.cylAx([x, Y(v2), z], [x, Y(v2 + 0.004), z], f.d / 2 + TIP, 'rubber');            // the opening behind the blades
      axialFan(g, [x, Y(v2), z], [0, s, 0], f, { no: no++, ph: (i * 0.9 + b * 0.5) % 6.28, feet: false, out: true });
    }
    // Hung on two pairs of arms welded to the tank's end
    for (const z of [zTop - 0.32, z0 + 0.3]) for (const k of [-1, 1]) {
      d.box(x + k * (cw / 2 - 0.04), Y(v0 / 2), z, 0.06, v0, 0.1, 'steel');
      d.box(x + k * (cw / 2 - 0.04), Y(0.006), z - 0.05, 0.12, 0.012, 0.2, 'steel');
    }
    // Pipes, with a butterfly valve between flanges at the tank
    const valve = z => {
      for (const v of [0.05, 0.13]) d.cylAx([x, Y(v), z], [x, Y(v + 0.018), z], rp + 0.04, 'steel');
      d.cylAx([x, Y(0.105), z + rp], [x, Y(0.105), z + rp + 0.05], 0.01, 'steel');
      d.box(x + 0.05, Y(0.105), z + rp + 0.05, 0.13, 0.022, 0.008, 'valve');
    };
    g.cylAx([x, Y(0), zh[1]], [x, Y(v0 - 0.01), zh[1]], rp, 'tank');
    valve(zh[1]);
    // Down from the bottom header through the pump, round into the tank
    const zp = zb + 0.24, vp = (v0 + v1) / 2, zu = Math.min(z0 - 0.12, zp + 0.68);
    g.cyl(x, Y(vp), zp, rp, z0 - zp, 'tank');
    d.sph(x, Y(vp), zp, rp, 'tank');
    g.cylAx([x, Y(0), zp], [x, Y(vp), zp], rp, 'tank');
    valve(zp);
    g.cyl(x, Y(vp), zu - 0.4, 0.13, 0.4, 'cab');
    d.rev([x, Y(vp), zu - 0.4], [0, 0, 1], [[-0.025, rp], [-0.025, 0.1], [-0.008, 0.1], [0, 0.13], [0.03, 0.137], [0.06, 0.13], [0.34, 0.13], [0.37, 0.137], [0.4, 0.13], [0.408, 0.1], [0.425, 0.1], [0.425, rp]], 'cab', 24);
    for (let i = 0; i < 4; i++) d.cyl(x, Y(vp), zu - 0.31 + i * 0.06, 0.139, 0.015, 'cab');
    d.box(x, Y(vp + 0.16), zu - 0.27, 0.12, 0.07, 0.14, 'cab');
    dial(g, [x + rp + 0.03, Y(0.27), zp], [1, 0, 0], 0.045);                                // flow indicator
    d.cylAx([x, Y(0.27), zp], [x + rp + 0.02, Y(0.27), zp], 0.035, 'brass');
    // Their cables: a box on the plenum's side, a conduit up it to the fans and one to the pump
    const xc = x + cw / 2, yc = mid(v1, v2);
    d.box(xc + 0.04, yc, z0 + 0.2, 0.08, 0.13, 0.24, 'cab');
    d.cyl(xc + 0.025, yc, z0 + 0.44, 0.011, h - 0.75, 'galv');
    d.tube([[xc + 0.04, yc, z0 + 0.2], [xc + 0.04, yc, z0 - 0.1], [x + 0.1, Y(vp + 0.16), zu - 0.05], [x + 0.03, Y(vp + 0.16), zu - 0.13]], 0.009, 'cable');
  }
  return true;
}
