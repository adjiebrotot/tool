/* Auxiliary transformer (aux): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js. */

import { roundedRun } from '../geo.js';
import { Detail, bolt, dial, gland } from './detail.js';
import { def, Geo, classOf, r2 } from './common.js';
import { bushing } from './power.js';

/* ---- Auxiliary (station service) transformer -------------------------------------------------- */
/* A distribution-class oil transformer, 10 kVA to 5 MVA, as the makers build them (Schneider Minera,
   Fuji, SGB-Smit, Wilson, Tyree, Hitachi Energy and others; ENWL ES322 for a utility's fittings):

   - Hermetically sealed up to about 3.15 MVA and 36 kV: the tank is filled to the cover and its
     corrugated walls (fins about 45-55 mm apart) flex to take up the oil's expansion, so there is no
     conservator and no breather. Larger units, and 66 kV ones, have a conservator across the LV end
     with a Buchholz relay and a silica gel breather, and bolted-on panel radiators.
   - On the cover: the HV bushings (or, dead front, plug-in bushings inside an air-filled cable box on
     the HV end wall), the off-circuit tap changer handle (5 positions, padlocked), a pressure relief
     device, the filling pipe carrying the integral protection relay (gas, pressure, oil temperature
     and level in one body, DGPT2 / DMCR type) on a sealed unit, a thermometer pocket with a pointer
     thermometer from about 630 kVA, four lifting lugs.
   - LV side-wall bushings inside a flange-mounted LV cable box with a non-magnetic (aluminium) gland
     plate for the single-core cables; no fins on that wall.
   - An underbase of two channels with jacking toes and hauling eyes, bidirectional rollers from about
     1 MVA, two earthing terminals, a drain and sampling valve, the rating plate on the top frame.

   Overall sizes follow Minera's table (length and width over the fins, height to the top of the
   cover): 100 kVA 1.08 × 0.74 × 0.78 m, 400 kVA 1.25 × 0.80 × 1.0 m, 1 MVA 1.58 × 1.08 × 1.45 m,
   2.5 MVA 2.39 × 1.35 × 1.97 m, a little larger at 33 kV (Fuji). */

const SIZES = [   // kVA, overall length and width over the cooling, height to the top of the cover (m)
  [10, 0.72, 0.56, 0.62], [50, 0.95, 0.70, 0.70], [100, 1.08, 0.74, 0.775], [250, 1.21, 0.78, 0.855],
  [400, 1.25, 0.80, 1.005], [630, 1.35, 0.93, 1.275], [1000, 1.58, 1.08, 1.445], [1600, 2.01, 1.18, 1.595],
  [2500, 2.39, 1.35, 1.967], [5000, 2.9, 1.6, 2.3]];
const FIN = [[10, 0.07], [100, 0.11], [400, 0.15], [1000, 0.2], [2500, 0.27], [5000, 0.3]];   // corrugation depth
// Interpolate a table on log kVA, held at its ends
function onKva(tab, kva, col = 1) {
  const k = Math.max(tab[0][0], Math.min(tab[tab.length - 1][0], kva));
  for (let i = 1; i < tab.length; i++) if (k <= tab[i][0]) {
    const a = tab[i - 1], b = tab[i], t = Math.log(k / a[0]) / Math.log(b[0] / a[0]);
    return a[col] + t * (b[col] - a[col]);
  }
  return tab[tab.length - 1][col];
}
// IEC 61936-1 minimum phase-to-earth clearance N for the HV winding's rated lightning impulse
const clearN = hv => hv <= 12 ? 0.12 : hv <= 24 ? 0.22 : hv <= 36 ? 0.32 : 0.63;
const sealedOf = P => P.tank === 'sealed' || (P.tank !== 'cons' && P.kva <= 3150 && P.hv <= 36);

export function auxDims(P) {
  const kva = P.kva, hv = P.hv, up = Math.max(0, hv - 24), sealed = P.mount === 'pole' || sealedOf(P);
  const Lo = onKva(SIZES, kva, 1) + up * 0.004, Wo = onKva(SIZES, kva, 2) + up * 0.004;
  const Hc = Math.max(onKva(SIZES, kva, 3) + up * 0.01, 0.75 + hv * 0.008);
  const fd = onKva(FIN, kva);
  // A distribution bushing (DIN 42531 / EN 50180 order of size) up to 36 kV; a power bushing above
  const din = hv <= 36, rs = 0.045 + hv * 0.0012;
  const pitch = din ? clearN(hv) + 2 * rs + 0.03 : clearN(hv) + 0.3;
  // Free-breathing: panel radiators stacked out from the long sides, the conservator across the LV end
  const radD = sealed ? 0 : Math.max(0.25, Math.min(0.6, 0.3 + 0.12 * Math.log10(Math.max(1, kva / 100))));
  const cr = sealed ? 0 : Math.max(0.15, Math.min(0.3, 0.12 + 0.05 * Math.log10(Math.max(1, kva / 100)) + (hv > 36 ? 0.04 : 0)));
  let L = Lo - 0.1;
  const W = Wo - 2 * fd;
  if (P.hvTerm === 'bush' && P.mount !== 'pole') L = Math.max(L, 2 * pitch + 0.55 + (din ? 0 : 0.3) + 2 * cr);
  // LV current at 415 V, in single-core cables of up to about 420 A each, or one four-core cable
  const I = kva * 1000 / (Math.sqrt(3) * 415), four = I <= 250, n = four ? 1 : Math.min(6, Math.ceil(I / 420));
  return { L, W, Hc, fd, sealed, din, rs, pitch, radD, cr, I, four, n };
}

/* A distribution transformer bushing on the cover: porcelain on a clamped flange, brass stem and a
   clamp terminal, arcing horns on the HV ones. Returns the terminal. */
function dinBushing(g, x, y, z, hv, horns) {
  const d = new Detail(g), L = 0.13 + hv * 0.0085, rs = 0.045 + hv * 0.0012, rc = 0.024 + hv * 0.0005;
  d.cyl(x, y, z, rs * 1.15, 0.018, 'steelw');
  for (let i = 0; i < 3; i++) {
    const t = i * 2 * Math.PI / 3 + 0.5;
    bolt(g, [x + rs * 1.3 * Math.cos(t), y + rs * 1.3 * Math.sin(t), z], undefined, 0.009);
  }
  g.ins(x, y, z + 0.018, L, rs, rc);
  const zt = z + 0.018 + L;
  g.cyl(x, y, zt, 0.012, 0.07, 'brass');
  d.box(x, y, zt + 0.035, 0.05, 0.03, 0.03, 'brass');
  if (horns) {
    const h = rs + 0.05, gap = Math.max(0.07, L * 0.45), arm = (L - gap) / 2;
    d.tube([[x + 0.02, y, z + 0.02], [x + h, y, z + 0.05], [x + h, y, z + 0.05 + arm]], 0.006, 'galv');
    d.tube([[x, y, zt + 0.06], [x + h, y, zt + 0.04], [x + h, y, zt + 0.04 - arm]], 0.006, 'galv');
  }
  return [x, y, zt + 0.07];
}

/* The tank, its cooling, the cover with its bolts and the lifting lugs. The long axis (u) runs along
   x, or along y for the pole mount (along: 'y'); v runs across. fins: the faces ('+u', '-u', '+v',
   '-v') that carry the corrugated wall. gapLo keeps the -u end of the long sides clear of cooling
   (for the valve, the terminal box and the breather). */
function tank(g, D, o) {
  const d = new Detail(g), { L, W, fd, sealed } = D, zb = o.zb, zt = o.zt, ax = o.along === 'y';
  const P = (u, v) => ax ? [o.xc - v, o.yc + u] : [o.xc + u, o.yc + v];
  const B = (u, v, z, su, sv, sz, m, to = g) => { const [x, y] = P(u, v); return to.box(x, y, z, ax ? sv : su, ax ? su : sv, sz, m); };
  const zf = zt - 0.035;                                          // underside of the cover
  B(0, 0, zb, L, W, zf - zb, 'tank');
  B(0, 0, zb, L + 0.02, W + 0.02, 0.05, 'tank');                    // bottom frame
  B(0, 0, zf - 0.06, L + 0.04, W + 0.04, 0.06, 'tank');             // top frame the cover bolts to
  B(0, 0, zf, L + 0.06, W + 0.06, 0.035, 'tank');                    // cover
  B(0, 0, zf - 0.004, L + 0.065, W + 0.065, 0.006, 'rubber', d);    // gasket
  for (const s of [-1, 1]) {
    const nu = Math.max(3, Math.ceil(L / 0.15)), nv = Math.max(2, Math.ceil(W / 0.15));
    for (let i = 0; i <= nu; i++) bolt(g, [...P(-L / 2 + i * L / nu, s * (W / 2 + 0.012)), zt], undefined, 0.01);
    for (let i = 1; i < nv; i++) bolt(g, [...P(s * (L / 2 + 0.012), -W / 2 + i * W / nv), zt], undefined, 0.01);
  }
  const gap = o.gapLo || 0, uA = -L / 2 + 0.04 + gap, uB = L / 2 - 0.04;
  if (sealed) {
    // Corrugated wall: deep pressed fins, welded to the bottom and top frames
    const pitch = D.Hc > 1.8 ? 0.055 : 0.048, t = 0.012, z0 = zb + 0.06, fh = zf - 0.1 - z0;
    for (const f of o.fins) {
      const side = f[1] === 'v', s = f[0] === '+' ? 1 : -1;
      const a0 = side ? uA : -W / 2 + 0.04, a1 = side ? uB : W / 2 - 0.04, dep = side ? fd : fd * 0.8;
      const n = Math.max(2, Math.floor((a1 - a0) / pitch));
      for (let i = 0; i <= n; i++) {
        const a = a0 + i * (a1 - a0) / n;
        if (side) B(a, s * (W / 2 + dep / 2), z0, t, dep, fh, 'rad');
        else B(s * (L / 2 + dep / 2), a, z0, dep, t, fh, 'rad');
      }
    }
  } else {
    // Panel radiators off both long sides: top and bottom headers with a valve at the tank, the
    // panels stacked outward, two tie straps across them
    const radD = D.radD, nr = Math.max(1, Math.floor((uB - uA) / 0.6)), pw = Math.min(0.52, (uB - uA) / nr - 0.06);
    const zr0 = zb + 0.15, zr1 = zf - 0.15, hr = zr1 - zr0, np = Math.max(5, Math.round((radD - 0.12) / 0.05));
    for (const s of [-1, 1]) for (let r = 0; r < nr; r++) {
      const u = uA + (r + 0.5) * (uB - uA) / nr;
      for (const zh of [zr1 - 0.05, zr0 + 0.05]) {
        g.cylAx([...P(u, s * W / 2), zh], [...P(u, s * (W / 2 + radD)), zh], 0.035, 'tank');
        d.cylAx([...P(u, s * (W / 2 + 0.03)), zh], [...P(u, s * (W / 2 + 0.08)), zh], 0.06, 'steel');
        d.cyl(...P(u, s * (W / 2 + 0.055)), zh + 0.05, 0.012, 0.05, 'brass');
      }
      for (let f = 0; f < np; f++) B(u, s * (W / 2 + 0.12 + f * (radD - 0.14) / (np - 1)), zr0, pw, 0.02, hr, 'rad');
      for (const fz of [0.25, 0.75]) B(u, s * (W / 2 + 0.12 + (radD - 0.14) / 2), zr0 + fz * hr, pw + 0.01, radD - 0.12, 0.025, 'steel', d);
    }
  }
  // Lifting lugs at the cover's corners, each a plate with its eye
  const lw = Math.min(0.14, 0.07 + D.Hc * 0.03);
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    const u = su * (L / 2 - lw * 0.7), v = sv * (W / 2 - 0.02);
    B(u, v, zt, lw, 0.016, lw * 0.75, 'tank', d);
    const [x, y] = P(u, v), dv = ax ? [0.012, 0] : [0, 0.012];
    d.cylAx([x - dv[0], y - dv[1], zt + lw * 0.6], [x + dv[0], y + dv[1], zt + lw * 0.6], lw * 0.3, 'tank').bore = lw * 0.15;
  }
  return { P, B, d, zf };
}

/* The off-circuit tap changer on the cover: a boss, the position plate (1 to 5), the handle on its
   shaft and the padlock hasp that holds it on a position */
function tapChanger(d, x, y, z) {
  d.cyl(x, y, z, 0.07, 0.025, 'tank');
  d.cyl(x, y, z + 0.025, 0.062, 0.004, 'sign');
  d.cyl(x, y, z + 0.025, 0.014, 0.07, 'galv');
  d.box(x + 0.06, y, z + 0.085, 0.14, 0.024, 0.018, 'galv');
  d.cyl(x + 0.12, y, z + 0.094, 0.014, 0.055, 'rubber');
  d.box(x - 0.05, y + 0.045, z + 0.029, 0.03, 0.012, 0.05, 'steel');
  d.cyl(x - 0.05, y + 0.058, z + 0.05, 0.012, 0.03, 'brass');
}

// A bolted cover on a cable box face at x = xf (outward s), z0..z1 high, w wide
function boltedCover(d, xf, s, w, z0, z1) {
  const h = z1 - z0, nb = Math.max(3, Math.round(h / 0.15)), nw = Math.max(2, Math.round(w / 0.15));
  d.box(xf + s * 0.006, 0, z0 + 0.03, 0.012, w - 0.04, h - 0.06, 'paint');
  for (const sy of [-1, 1]) {
    for (let i = 0; i <= nb; i++) bolt(d, [xf + s * 0.012, sy * (w / 2 - 0.035), z0 + 0.045 + i * (h - 0.09) / nb], [s, 0, 0], 0.008);
    for (let i = 1; i < nw; i++) bolt(d, [xf + s * 0.012, -w / 2 + 0.035 + i * (w - 0.07) / nw, sy < 0 ? z0 + 0.045 : z1 - 0.045], [s, 0, 0], 0.008);
  }
}

def({
  type: 'aux', name: 'Auxiliary transformer', short: 'Aux transformer', group: 'tx', desig: 'AT1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [{ k: 'kva', label: 'Rating', unit: 'kVA', min: 10, max: 5000, step: 10, def: () => 500 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 1, max: 66, step: 0.1, def: () => 33 },
    { k: 'mount', label: 'Mounting', opts: [['pad', 'On a plinth'], ['pole', 'On a pole']], def: () => 'pad', tip: 'A pole mount suits up to about 500 kVA: drop-out fuses on the cross-arm, a surge arrester from each HV bushing to earth. Up to 315 kVA the tank hangs from a bracket on the pole; a larger one stands on a braced platform.' },
    { k: 'hvTerm', label: 'HV connection', opts: [['cable', 'Cable box (dead front)'], ['bush', 'Open bushings']], def: () => 'cable', when: P => P.mount !== 'pole', tip: 'On a plinth the HV bushings stand under 2.4 m, within reach. A cable box keeps them dead front; open bushings need a fence round the unit.' },
    { k: 'tank', label: 'Oil preservation', opts: [['auto', 'By size'], ['sealed', 'Hermetically sealed'], ['cons', 'Conservator']], def: () => 'auto', when: P => P.mount !== 'pole',
      tip: 'A sealed unit is filled to the cover and its corrugated walls flex as the oil expands; makers build them up to about 3.15 MVA and 36 kV. Larger and 66 kV units, and some utilities, use a conservator with a breather and panel radiators. By size picks the usual one.' }],
  build(P) {
    const g = new Geo(), D = auxDims(P);
    return P.mount === 'pole' ? pole(g, P, D) : pad(g, P, D);
  },
});

/* ---- On a plinth ------------------------------------------------------------------------------ */
export function pad(g, P, D) {
  const ZP = 0.3, roll = P.kva >= 1000, wr = 0.075, ch = 0.1;
  const zb = ZP + (roll ? 2 * wr + 0.02 : 0) + ch, zt = ZP + D.Hc;
  const { L, W, fd, sealed } = D, open = P.hvTerm === 'bush', gapLo = sealed ? 0.14 : 0.55;
  // The LV wall carries no fins; the HV end has them when no cable box covers it
  const { d } = tank(g, D, { xc: 0, yc: 0, zb, zt, fins: open ? ['+v', '-v', '+u'] : ['+v', '-v'], gapLo });
  // Underbase: two channels with jacking toes at the corners and hauling eyes at the ends
  for (const sy of [-1, 1]) {
    const y = sy * (W / 2 - 0.08);
    g.box(0, y, zb - ch, L + 0.16, 0.08, ch, 'steel');
    for (const sx of [-1, 1]) {
      d.box(sx * (L / 2 + 0.05), y + sy * 0.07, zb - ch, 0.12, 0.06, 0.012, 'steel');
      d.cylAx([sx * (L / 2 + 0.06), y - 0.041, zb - ch / 2], [sx * (L / 2 + 0.06), y + 0.041, zb - ch / 2], 0.028, 'steel').bore = 0.016;
      if (roll) {
        // Bidirectional roller under the channel: a flanged wheel in a swivel block
        const x = sx * (L / 2 - 0.22);
        g.box(x, y, zb - ch - 0.06, 0.18, 0.1, 0.06, 'steel');
        g.cylAx([x, y - 0.03, ZP + wr], [x, y + 0.03, ZP + wr], wr, 'steelw');
        d.cylAx([x, y - 0.036, ZP + wr], [x, y + 0.036, ZP + wr], wr * 0.35, 'galv');
      }
    }
  }
  const zc = zt;
  // ---- HV: open bushings on the cover, or plug-in bushings in an air-filled cable box on the +x end
  let hv, hvCable, xMax = L / 2 + (open && sealed ? fd * 0.8 : 0) + 0.08, yHalf = W / 2 + (sealed ? fd : D.radD);
  if (open) {
    if (D.din) {
      // A row across the +x end if it fits, else along the cover from that end
      const across = 2 * D.pitch + 2 * D.rs + 0.06 <= W;
      hv = [-1, 0, 1].map(i => across
        ? dinBushing(g, L / 2 - 0.08 - D.rs, i * D.pitch, zc, P.hv, true)
        : dinBushing(g, L / 2 - 0.1 - D.rs - (i + 1) * D.pitch, W * 0.1, zc, P.hv, true));
    } else hv = [-1, 0, 1].map(i => bushing(g, L / 2 - 0.3 - (i + 1) * D.pitch, 0, zc, P.hv, { mul: 1.05, turret: 0.1, dir: [0, 1] }));
  } else {
    const dx = 0.3 + P.hv * 0.006, wy = Math.max(0.42, 3 * (0.11 + P.hv * 0.0045) + 0.1);
    const top = zt - 0.06, z0 = Math.max(ZP + 0.2, top - (0.55 + P.hv * 0.007)), hb = top - z0, xb = L / 2 + dx / 2 + 0.01, sp = (wy - 0.12) / 3;
    g.box(L / 2 + 0.005, 0, z0 - 0.02, 0.01, wy + 0.06, hb + 0.04, 'tank');                 // flange on the end wall
    g.box(xb, 0, z0, dx, wy, hb, 'cab');
    g.box(xb + 0.01, 0, top, dx + 0.06, wy + 0.06, 0.03, 'cab');                           // lid with a drip edge
    // Bolted front cover (no hinge: the HV terminations are behind it) and its danger plate
    boltedCover(d, L / 2 + 0.01 + dx, 1, wy, z0, top);
    d.box(L / 2 + dx + 0.026, 0, z0 + hb * 0.62, 0.003, Math.min(0.2, wy * 0.35), 0.14, 'warn');
    d.tube([[L / 2 + 0.05, wy / 2 + 0.005, z0 + 0.06], [L / 2 + 0.02, W / 2 + 0.01, z0 + 0.06]], 0.006, 'cu');   // bond to the tank
    hv = [-1, 0, 1].map(i => [xb, i * sp, r2(z0 + hb * 0.7)]);
    hvCable = [-1, 0, 1].map(i => [xb, i * sp, z0]);
    d.box(xb, 0, z0 - 0.012, dx - 0.04, wy - 0.04, 0.012, 'alu');                          // gland plate
    for (const t of hvCable) g.cyl(t[0], t[1], z0 - 0.08, 0.035, 0.065, 'brass', 0.055);
    for (const t of hvCable) g.tube(roundedRun([[t[0], t[1], z0], [t[0], t[1], ZP - 0.1], [t[0] + 0.3, t[1], -0.6]], 0.24), 0.025, 'cable');
    xMax = L / 2 + dx + 0.04; yHalf = Math.max(yHalf, wy / 2 + 0.03);
  }

  // ---- LV: side-wall bushings in a flange-mounted cable box on the -x end, gland plate underneath
  const nC = D.four ? 1 : 3 * D.n + Math.max(1, Math.ceil(D.n / 2)), rC = D.four ? 0.016 + D.I / 25000 : 0.016;
  const wyL = Math.max(0.4, Math.min(W + 2 * fd, W * 0.85 + 0.1)), cols = Math.max(1, Math.floor((wyL - 0.08) / 0.075)), rows = Math.ceil(nC / cols);
  const dxL = Math.max(0.3, rows * 0.08 + 0.18), zl0 = zb + 0.22, zl1 = zt - 0.07, xl = -L / 2 - dxL / 2 - 0.01;
  g.box(-L / 2 - 0.005, 0, zl0 - 0.02, 0.01, wyL + 0.06, zl1 - zl0 + 0.04, 'tank');
  g.box(xl, 0, zl0, dxL, wyL, zl1 - zl0, 'cab');
  g.box(xl - 0.01, 0, zl1, dxL + 0.06, wyL + 0.06, 0.03, 'cab');
  boltedCover(d, -L / 2 - 0.01 - dxL, -1, wyL, zl0, zl1);
  d.box(xl, 0, zl0 - 0.012, dxL - 0.04, wyL - 0.04, 0.012, 'alu');                       // non-magnetic gland plate
  for (let i = 0; i < nC; i++) {
    const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, nC - r * cols);
    const x = xl + (rows > 1 ? (r / (rows - 1) - 0.5) * (dxL - 0.14) : 0), y = (c - (inRow - 1) / 2) * 0.075;
    gland(g, x, y, zl0 - 0.012, rC * 1.1);
    (i === 0 ? g : d).tube(roundedRun([[x, y, zl0 - 0.04], [x, y, ZP - 0.1], [x - 0.3, y, -0.6]], 0.24), rC, 'cable');
  }
  const xMin = -L / 2 - dxL - 0.04;
  yHalf = Math.max(yHalf, wyL / 2 + 0.03);

  // ---- Fittings on the cover and the tank
  const fit = cover(g, d, P, D, { zt, x0: -L / 2, x1: L / 2 });
  // Drain and sampling valve low on the LV end, beside the cable box
  const yv = wyL / 2 + 0.07 < W / 2 ? wyL / 2 + 0.05 : W * 0.3;
  const zv = wyL / 2 + 0.07 < W / 2 ? zb + 0.09 : zb + 0.08;
  d.cylAx([-L / 2, yv, zv], [-L / 2 - 0.07, yv, zv], 0.026, 'steel');
  d.cylAx([-L / 2 - 0.07, yv, zv], [-L / 2 - 0.1, yv, zv], 0.02, 'steelw').hex = true;
  d.cyl(-L / 2 - 0.04, yv, zv + 0.02, 0.009, 0.04, 'steel');
  // Earthing terminals on the underbase at opposite corners, each with its tail to the earth grid
  for (const s of [-1, 1]) {
    const x = s * (L / 2 + 0.085), y = s * (W / 2 - 0.08);
    d.box(x, y, zb - ch + 0.015, 0.01, 0.06, 0.07, 'cu');
    bolt(d, [x + s * 0.006, y, zb - ch + 0.05], [s, 0, 0], 0.008);
    g.tube([[x + s * 0.01, y, zb - ch + 0.05], [x + s * 0.06, y, ZP + 0.01], [x + s * 0.06, y, ZP]], 0.007, 'cu').earthTail = true;
  }
  // Plinth, centred on the tank and clear of everything on it
  const hx = Math.max(xMax, -xMin) + 0.25, hy = Math.max(yHalf, fit.yMax) + 0.25;
  g.box(0, 0, 0, 2 * hx, 2 * hy, ZP, 'conc');
  const term = { hv, lv: [[xl, 0, r2((zl0 + zl1) / 2)]] };
  // (an earthing transformer: its neutral on a bushing of its own on the cover, by the LV end)
  if (P.neutral) term.n = dinBushing(g, -L / 2 + 0.16, -Math.min(W * 0.3, W / 2 - 0.12), zc, Math.min(P.hv, 24), true);
  if (hvCable) term.hvCable = hvCable;
  return { prims: g.p, term, foot: { x: r2(hx), y: r2(hy) } };
}

/* The fittings on the cover: tap changer, pressure relief, filling pipe with its protection relay
   (sealed) or the conservator, Buchholz relay and breather (free breathing), thermometer, rating
   plate, terminal box. x0..x1 is the cover along x; the HV end is +x, the LV end -x. */
function cover(g, d, P, D, o) {
  const { W, L, fd, sealed, cr } = D, { zt, x0, x1 } = o, zc = zt, yr = W / 2 - 0.12, out = { yMax: 0 };
  // Tap changer near the HV end (the taps are on the HV winding), on the -y half of the cover
  tapChanger(d, x1 - Math.min(0.42, L * 0.3), -Math.min(yr, W * 0.28), zc);
  // Pressure relief device: a spring-loaded valve with its flag
  {
    const x = x0 + L * (sealed ? 0.42 : 0.55), y = -Math.min(yr, W * 0.22);
    d.cyl(x, y, zc, 0.055, 0.03, 'tank');
    d.cyl(x, y, zc + 0.03, 0.05, 0.05, 'cab');
    d.cyl(x, y, zc + 0.08, 0.04, 0.01, 'cab');
    d.cyl(x + 0.02, y, zc + 0.09, 0.008, 0.025, 'warn');
  }
  if (sealed) {
    // Filling pipe with the integral protection relay on it, its sight glass and cable gland; on
    // small units just the filling plug and an oil presence float
    const x = x0 + L * 0.2, y = Math.min(yr, W * 0.2);
    d.cyl(x, y, zc, 0.03, 0.06, 'tank');
    if (P.kva >= 250) {
      d.cyl(x, y, zc + 0.06, 0.05, 0.02, 'steel');
      d.box(x, y, zc + 0.08, 0.12, 0.12, 0.2, 'cab');
      d.box(x, y - 0.061, zc + 0.12, 0.05, 0.004, 0.08, 'glass');
      d.cyl(x, y, zc + 0.28, 0.035, 0.04, 'steelw');
      d.cylAx([x + 0.06, y, zc + 0.2], [x + 0.09, y, zc + 0.2], 0.016, 'brass').hex = true;
    } else {
      d.cyl(x, y, zc + 0.06, 0.035, 0.025, 'brass').hex = true;
      d.cyl(x + 0.12, y, zc, 0.03, 0.03, 'glass');
    }
  } else {
    // Conservator across the LV end on two saddles: magnetic oil level gauge on its +y end, the
    // Buchholz relay in the pipe from the cover, the breather pipe down to a silica gel breather
    const cx = x0 + cr + 0.06, clen = Math.max(0.5, W * 0.95), cz = zc + 0.35 + cr;
    g.cylAx([cx, -clen / 2, cz], [cx, clen / 2, cz], cr, 'tank');
    for (const s of [-1, 1]) {
      d.cylAx([cx, s * (clen / 2 - 0.01), cz], [cx, s * (clen / 2 + 0.015), cz], cr + 0.02, 'steel');
      const ys = s * clen * 0.32;
      g.box(cx, ys, cz - cr * 0.95, cr * 1.4, 0.08, 0.06, 'steel');
      for (const sx of [-1, 1]) g.cyl(cx + sx * cr * 0.5, ys, zc, 0.03, cz - cr * 0.9 - zc, 'steel');
    }
    dial(g, [cx, clen / 2 + 0.015, cz], [0, 1, 0], cr * 0.4);
    const pB = [cx + cr + 0.18, -clen * 0.1, zc + 0.12];
    g.tube([[pB[0] + 0.12, pB[1], zc], [pB[0] + 0.12, pB[1], pB[2]], [cx + cr * 0.6, pB[1], cz - cr * 0.6]], 0.03, 'tank');
    g.box(pB[0] + 0.04, pB[1], pB[2] - 0.08, 0.2, 0.16, 0.18, 'cab');                    // Buchholz relay
    d.box(pB[0] + 0.04, pB[1] - 0.081, pB[2] - 0.04, 0.06, 0.004, 0.06, 'glass');
    const xd = x0 + 0.3, yd = W / 2 + 0.06;
    g.tube(roundedRun([[cx, clen * 0.3, cz - cr], [xd, yd, zc + 0.15], [xd, yd, 1.62]], 0.08), 0.016, 'tank');
    d.cyl(xd, yd, 1.6, 0.075, 0.03, 'galv');
    g.cyl(xd, yd, 1.3, 0.065, 0.3, 'glass');
    d.cyl(xd, yd, 1.2, 0.05, 0.1, 'brass', 0.065);
    out.yMax = yd + 0.08;
  }
  // Thermometer: a pocket on every unit; a pointer thermometer from about 630 kVA (and on every
  // free-breathing unit) on a stem at the -y edge, its dial facing out
  {
    const x = x0 + L * 0.62, y = -W / 2 + 0.07;
    d.cyl(x, y, zc, 0.022, 0.05, 'brass');
    if (P.kva >= 630 || !sealed) {
      d.cyl(x, y, zc + 0.05, 0.01, 0.12, 'steel');
      d.cylAx([x, y + 0.02, zc + 0.2], [x, y - 0.03, zc + 0.2], 0.075, 'steelw');
      dial(g, [x, y - 0.03, zc + 0.2], [0, -1, 0], 0.065);
    }
  }
  // Rating plate on a bracket off the top frame on the +y side, over the fins (sealed) or in the
  // clear end beside the breather (free breathing)
  {
    const x = sealed ? x0 + L * 0.68 : x0 + 0.12, off = sealed ? fd : 0, y = W / 2 + off + 0.025, zp = zt - 0.38;
    for (const s of [-1, 1]) d.box(x + s * 0.1, (W / 2 + y) / 2, zt - 0.1, 0.02, y - W / 2, 0.02, 'steel');
    for (const s of [-1, 1]) d.box(x + s * 0.1, y - 0.004, zp + 0.06, 0.02, 0.008, 0.26, 'steel');
    d.box(x, y, zp, 0.18, 0.004, 0.14, 'sign');
    out.yMax = Math.max(out.yMax, y + 0.01);
  }
  // Terminal box for the relay and thermometer contacts (from about 630 kVA, and on every
  // free-breathing unit) on the -y side near the LV end, conduits up to the cover and down to the plinth
  if (P.kva >= 630 || !sealed) {
    const off = sealed ? fd : 0.02, x = x0 + (sealed ? L * 0.2 : 0.3), y = -(W / 2 + off + 0.08), z = zt - 0.5;
    g.box(x, y, z, 0.26, 0.14, 0.3, 'cab');
    d.box(x, y - 0.072, z + 0.02, 0.24, 0.006, 0.26, 'paint');
    d.box(x, y, z + 0.3, 0.3, 0.17, 0.015, 'cab');
    for (const s of [-1, 1]) d.box(x + s * 0.09, -(W / 2 + (off + 0.02) / 2), z + 0.2, 0.02, off + 0.04, 0.02, 'steel');
    d.tube(roundedRun([[x + 0.08, y + 0.03, z + 0.3], [x + 0.08, y + 0.03, zt + 0.04], [x + 0.08, -W / 2 + 0.1, zt + 0.04]], 0.06), 0.009, 'steelw');
    d.tube(roundedRun([[x - 0.06, y, z], [x - 0.06, y, 0.3]], 0.05), 0.012, 'steelw');
    out.yMax = Math.max(out.yMax, -y + 0.08);
  }
  return out;
}

/* ---- On a pole -------------------------------------------------------------------------------- */
/* A concrete pole, a cross-arm with drop-out fuses (and HV pin insulators), a surge arrester from
   each HV bushing to earth. Up to 315 kVA the tank hangs from a hanger bracket bolted to the pole
   (two lugs on its back hook over it, a stand-off at the bottom); larger tanks stand on a braced
   platform. HV bushings on the cover's far side, LV bushings on the near side with their insulated
   tails gathered into a cable down the pole. */
function pole(g, P, D) {
  const hp = Math.max(9, 7 + classOf(P.hv).ins * 2), za = hp - 0.6;
  const { L, W, fd, Hc } = D, hang = P.kva <= 315;
  const zb = Math.max(4.2, za - 3.4 - Math.max(0, Hc - 0.8)), zt = zb + Hc;
  const back = hang ? 0.3 : 0.35, xc = back + W / 2, xf = xc + W / 2;   // the tank's back and front faces
  g.box(0, 0, -1.5, 0.9, 0.9, 1.5, 'conc');
  g.cyl(0, 0, 0, 0.17, hp, 'conc', 0.11);
  g.box(0, 0, za, 0.12, 2.4, 0.12, 'steel');
  const d = new Detail(g);
  d.cyl(0, 0, za, 0.162, 0.08, 'steelw');
  if (hang) {
    // Hanger bracket: a channel bolted through the pole, the tank's lugs hooked over it; a stand-off
    // bracket at the bottom keeps the tank upright
    const zh = zt - 0.18;
    g.box(0.21, 0, zh - 0.3, 0.06, 0.4, 0.32, 'galv');
    for (const z of [zh - 0.22, zh - 0.06]) {
      d.cylAx([-0.22, 0, z], [0.25, 0, z], 0.01, 'galv');
      d.cylAx([-0.2, 0, z], [-0.24, 0, z], 0.02, 'galv').hex = true;
    }
    for (const sy of [-1, 1]) {
      d.box(0.27, sy * 0.13, zh - 0.04, 0.06, 0.02, 0.08, 'tank');
      d.box(0.23, sy * 0.13, zh - 0.1, 0.02, 0.02, 0.1, 'tank');
    }
    g.box(0.24, 0, zb + 0.12, 0.12, 0.3, 0.06, 'galv');
    d.cyl(0, 0, zb + 0.1, 0.162, 0.1, 'steelw');
  } else {
    // Braced platform with clamping bands around the pole
    for (const sy of [-1, 1]) {
      d.cylAx([0, sy * 0.08, zb - 0.65], [back + W * 0.8, sy * 0.08, zb - 0.1], 0.035, 'steel');
      d.box(0.14, sy * 0.08, zb - 0.1, 0.5, 0.06, 0.1, 'galv');
    }
    for (const h of [zb - 0.69, zb - 0.1]) d.cyl(0, 0, h, 0.162, 0.08, 'steelw');
    g.box(xc, 0, zb - 0.1, W + 0.2, 0.25, 0.1, 'steel');
  }
  // The tank, its long side along the cross-arm, fins on both ends and the front
  tank(g, D, { xc, yc: 0, zb, zt, along: 'y', fins: ['+u', '-u', '-v'] });
  // Cross-arm: pin insulators and the drop-out fuses
  const hv = [];
  for (const y of [-0.9, 0, 0.9]) {
    g.ins(0, y, za + 0.12, 0.35, 0.07, 0.035);
    hv.push([0, y, za + 0.6]);
    d.cyl(0, y, za + 0.47, 0.023, 0.13, 'alu');
    d.box(0, y, za + 0.56, 0.105, 0.064, 0.04, 'galv');
    d.insAx([0, y, za], [0.15, y, za - 0.1], 0.053, 0.024);
    d.tube([[0, y, za + 0.57], [0.2, y, za + 0.38], [0.15, y, za - 0.1]], 0.012, 'cu');
    g.cylAx([0.15, y, za - 0.1], [0.3, y, za - 0.7], 0.03, 'porc');      // drop-out fuse
    g.box(0.3, y, za - 0.78, 0.08, 0.08, 0.1, 'steel');                  // its lower contact
  }
  // HV bushings along the cover's far edge
  const spread = Math.min(Math.max(D.pitch, 0.25), (L - 0.2) / 2);
  const hvB = [-1, 0, 1].map(i => dinBushing(g, xf - 0.06 - D.rs, i * spread, zt, P.hv, false));
  // Surge arresters on a bracket off the tank front: line terminal to the bushing, earth end to a bar
  // and down the pole
  const xa = xf + fd + 0.2, zbr = zt - 0.3, la = 0.16 + P.hv * 0.009;   // arrester length by its rating
  g.box(xa, 0, zbr - 0.06, 0.1, 2 * spread + 0.3, 0.06, 'steel');
  for (const s of [-1, 1]) d.box((xf + xa) / 2, s * (spread + 0.1), zbr - 0.06, xa - xf, 0.04, 0.04, 'steel');
  hvB.forEach((t, i) => {
    g.tube([[0.3, [-0.9, 0, 0.9][i], za - 0.8], [t[0], t[1], t[2] + 0.05]], 0.01, 'cond');
    g.ins(xa, t[1], zbr, la, 0.05, 0.03, 'poly');
    g.tube([[xa, t[1], zbr + la], [t[0] + 0.03, t[1], t[2]]], 0.008, 'cond');
  });
  g.box(xa - 0.12, 0, zbr - 0.1, 0.04, 2 * spread + 0.2, 0.04, 'cu');                  // earth bar
  g.tube([[xa - 0.12, -spread - 0.1, zbr - 0.08], [xf + fd + 0.05, -L / 2 - fd - 0.05, zb + 0.2], [0.2, -0.3, zb - 0.2], [0.2, -0.3, -0.5]], 0.008, 'cu');
  // LV bushings near the pole, their insulated tails gathered into one cable down the pole
  const xl = back + 0.1, lv = [], lp = Math.min(0.15, (L - 0.3) / 4);
  for (let i = 0; i < 4; i++) {
    const y = (i - 1.5) * lp;
    d.cyl(xl, y, zt, 0.04, 0.015, 'steelw');
    g.ins(xl, y, zt + 0.015, 0.1, 0.035, 0.02);
    g.cyl(xl, y, zt + 0.115, 0.014, 0.05, 'brass');
    d.tube(roundedRun([[xl, y, zt + 0.16], [xl, y, zt + 0.24], [0.2, y * 0.2, zt + 0.2], [0.2, 0, zt - 0.1]], 0.08), 0.011, 'cable');
    lv.push([xl, y, zt + 0.17]);
  }
  g.tube(roundedRun([[0.2, 0, zt - 0.1], [0.2, 0, zb - 0.5], [0.2, 0, -0.6]], 0.24), 0.03, 'cable');
  for (let z = zb - 0.4; z > 0.6; z -= 1.2) d.box(0.185, 0, z, 0.03, 0.08, 0.025, 'galv');       // cable saddles
  // On the cover: tap changer, pressure relief, filling plug; the rating plate hangs off the top
  // frame in front of the fins
  tapChanger(d, xc - 0.02, L / 2 - 0.18, zt);
  d.cyl(xc, -L / 2 + 0.15, zt, 0.045, 0.06, 'cab');
  d.cyl(xc, -L * 0.12, zt, 0.03, 0.05, 'brass').hex = true;
  for (const s of [-1, 1]) d.box(xf + fd / 2 + 0.02, s * 0.1, zt - 0.1, fd + 0.04, 0.02, 0.02, 'steel');
  d.box(xf + fd + 0.045, 0, zt - 0.34, 0.004, 0.18, 0.14, 'sign');
  return { prims: g.p, term: { hv, lv }, foot: { x: r2(xa + 0.3), y: 1.3 } };
}
