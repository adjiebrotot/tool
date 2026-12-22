/* Auxiliary transformer (aux): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js. */

import { roundedRun, rounded } from '../geo.js';
import { Detail, bolt, boltCircle, dial, gland, placard } from './detail.js';
import { def, Geo, classOf, r2 } from './common.js';
import { bushing, ratingPlate, breather } from './power.js';
import { radiator, bracing } from './cooling.js';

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
  const I = (P.lvKva || kva) * 1000 / (Math.sqrt(3) * 415), four = I <= 250, n = four ? 1 : Math.min(6, Math.ceil(I / 420));
  return { L, W, Hc, fd, sealed, din, rs, pitch, radD, cr, I, four, n };
}

/* A distribution transformer bushing on the cover (EN 50180): porcelain with thin drooping sheds
   held down by a clamping ring and four clamps on a gasket, the brass stem through it with its cap,
   nuts and a clamp terminal, arcing horns on the HV ones. Returns the terminal. */
function dinBushing(g, x, y, z, hv, horns) {
  const d = new Detail(g), L = 0.13 + hv * 0.0085, rs = 0.045 + hv * 0.0012, rc = 0.024 + hv * 0.0005;
  const up = [0, 0, 1], zt = z + 0.018 + L, rf = rc * 1.5;
  d.cyl(x, y, z, rs * 1.08, 0.006, 'rubber');
  d.rev([x, y, z + 0.006], up, rounded([[0, rs * 1.12], [0.014, rs * 1.12, 0.006], [0.02, rf * 1.12, 0.004], [0.04, rf], [0.04, 0]]), 'galv', 20);
  for (let i = 0; i < 4; i++) {
    const t = i * Math.PI / 2 + Math.PI / 4, c = Math.cos(t), v = Math.sin(t);
    d.box(x + rs * 1.06 * c, y + rs * 1.06 * v, z + 0.02, rs * 0.42, 0.022, 0.01, 'galv', t);
    bolt(g, [x + rs * 1.16 * c, y + rs * 1.16 * v, z + 0.03], undefined, 0.008);
  }
  Object.assign(g.ins(x, y, z + 0.018, L, rs, rc), { sh: 'slim', tp: [1.12, 0.96], n: Math.max(3, Math.round(L / 0.045)) });
  g.cyl(x, y, zt, 0.012, 0.07, 'brass');
  d.rev([x, y, zt - 0.004], up, rounded([[0, rc * 1.12], [0.008, rc * 1.12, 0.003], [0.018, 0.02], [0.018, 0]]), 'brass', 16);
  d.cyl(x, y, zt + 0.014, 0.019, 0.014, 'brass').hex = true;
  d.box(x, y, zt + 0.035, 0.05, 0.03, 0.03, 'brass');
  for (const u of [-0.016, 0.016]) d.cylAx([x + u, y - 0.02, zt + 0.05], [x + u, y + 0.02, zt + 0.05], 0.0055, 'galv').hex = true;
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
    // Corrugated wall: deep pressed fins, each a folded sheet with a round nose and its ends pinched
    // and welded, steel bars welded across the noses to hold the tall ones apart
    const pitch = D.Hc > 1.8 ? 0.055 : 0.048, t = 0.012, z0 = zb + 0.06, fh = zf - 0.1 - z0;
    for (const f of o.fins) {
      const side = f[1] === 'v', s = f[0] === '+' ? 1 : -1;
      const a0 = side ? uA : -W / 2 + 0.04, a1 = side ? uB : W / 2 - 0.04, dep = side ? fd : fd * 0.8;
      const n = Math.max(2, Math.floor((a1 - a0) / pitch));
      for (let i = 0; i <= n; i++) {
        const a = a0 + i * (a1 - a0) / n;
        if (side) B(a, s * (W / 2 + dep / 2), z0, t, dep, fh, 'rad');
        else B(s * (L / 2 + dep / 2), a, z0, dep, t, fh, 'rad');
        const nose = side ? P(a, s * (W / 2 + dep)) : P(s * (L / 2 + dep), a);
        d.cyl(...nose, z0 + 0.012, t * 0.62, fh - 0.024, 'rad');
      }
      // The wall sheet the fins are folded from, standing off the tank's frame
      if (side) B((a0 + a1) / 2, s * (W / 2 + 0.006), z0 - 0.01, a1 - a0 + 0.03, 0.012, fh + 0.02, 'rad', d);
      else B(s * (L / 2 + 0.006), 0, z0 - 0.01, 0.012, a1 - a0 + 0.03, fh + 0.02, 'rad', d);
      const bars = fh > 1.2 ? [0.2, 0.5, 0.8] : fh > 0.6 ? [0.28, 0.72] : [0.5];
      for (const f of bars) {
        const c = (u, v) => [...(side ? P(u, s * (W / 2 + dep + v)) : P(s * (L / 2 + dep + v), u)), z0 + f * fh];
        d.cylAx(c(a0 - 0.008, 0.009), c(a1 + 0.008, 0.009), 0.0055, 'rad');
      }
    }
  } else {
    // Detachable radiators off both long sides (cooling.js; only the plinth unit has them)
    const radD = D.radD, nr = Math.max(1, Math.floor((uB - uA) / 0.6)), pw = Math.min(0.52, (uB - uA) / nr - 0.06);
    const zr0 = zb + 0.15, zr1 = zf - 0.15, np = Math.max(5, Math.round((radD - 0.12) / 0.05));
    for (const s of [-1, 1]) {
      const at = { yo: o.yc, s, wall: W / 2, y0: W / 2 + 0.12, y1: W / 2 + radD - 0.02, np, z0: zr0, z1: zr1, w: pw, k: 0.45 };
      const xs = Array.from({ length: nr }, (_, r) => o.xc + uA + (r + 0.5) * (uB - uA) / nr);
      for (const x of xs) radiator(g, { ...at, x });
      bracing(g, at, xs);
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
  d.box(xf + s * 0.002, 0, z0 + 0.012, 0.006, w - 0.02, h - 0.03, 'rubber');                // gasket
  d.box(xf + s * 0.008, 0, z0 + 0.016, 0.008, w - 0.026, h - 0.038, 'tank');
  for (const k of [-1, 1]) d.tube([[xf + s * 0.012, k * w * 0.2 - 0.05, z0 + h * 0.5], [xf + s * 0.05, k * w * 0.2 - 0.05, z0 + h * 0.5], [xf + s * 0.05, k * w * 0.2 + 0.05, z0 + h * 0.5], [xf + s * 0.012, k * w * 0.2 + 0.05, z0 + h * 0.5]], 0.006, 'galv');   // lift-off handles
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
  // Bushings in a row across the +x end if it fits, else along the cover from that end
  const across = 2 * D.pitch + 2 * D.rs + 0.06 <= W, along = open && D.din && !across;
  if (open) {
    if (D.din) {
      hv = [-1, 0, 1].map(i => across
        ? dinBushing(g, L / 2 - 0.08 - D.rs, i * D.pitch, zc, P.hv, true)
        : dinBushing(g, L / 2 - 0.1 - D.rs - (i + 1) * D.pitch, W * 0.1, zc, P.hv, true));
    } else hv = [-1, 0, 1].map(i => bushing(g, L / 2 - 0.3 - (i + 1) * D.pitch, 0, zc, P.hv, { mul: 1.05, turret: 0.1, dir: [0, 1] }));
  } else {
    const dx = 0.3 + P.hv * 0.006, wy = Math.max(0.42, 3 * (0.11 + P.hv * 0.0045) + 0.1);
    const top = zt - 0.06, z0 = Math.max(ZP + 0.2, top - (0.55 + P.hv * 0.007)), hb = top - z0, xb = L / 2 + dx / 2 + 0.01, sp = (wy - 0.12) / 3;
    g.box(L / 2 + 0.005, 0, z0 - 0.02, 0.01, wy + 0.06, hb + 0.04, 'tank');                 // flange on the end wall
    g.box(xb, 0, z0, dx, wy, hb, 'tank');
    for (const v of [-1, 1]) {   // its flange bolted to the one on the wall
      d.box(L / 2 + 0.016, v * (wy / 2 + 0.014), z0 - 0.01, 0.012, 0.03, hb, 'tank');
      for (let i = 0; i < 5; i++) bolt(d, [L / 2 + 0.022, v * (wy / 2 + 0.017), z0 + 0.04 + i * (hb - 0.1) / 4], [1, 0, 0], 0.007);
    }
    g.box(xb + 0.01, 0, top, dx + 0.06, wy + 0.06, 0.03, 'tank');                           // lid with a drip edge
    // Bolted front cover (no hinge: the HV terminations are behind it) and its danger plate
    boltedCover(d, L / 2 + 0.01 + dx, 1, wy, z0, top);
    placard(g, [L / 2 + dx + 0.026, 0, z0 + hb * 0.62 + 0.07], [1, 0, 0], 0.2, 0.1, 'voltageSign');
    d.tube([[L / 2 + 0.05, wy / 2 + 0.005, z0 + 0.06], [L / 2 + 0.02, W / 2 + 0.01, z0 + 0.06]], 0.006, 'cu');   // bond to the tank
    hv = [-1, 0, 1].map(i => [xb, i * sp, r2(z0 + hb * 0.7)]);
    hvCable = [-1, 0, 1].map(i => [xb, i * sp, z0]);
    d.box(xb, 0, z0 - 0.012, dx - 0.04, wy - 0.04, 0.012, 'alu');                          // gland plate
    for (const t of hvCable) g.cyl(t[0], t[1], z0 - 0.08, 0.035, 0.065, 'brass', 0.055);
    for (const t of hvCable) g.tube(roundedRun([[t[0], t[1], z0], [t[0], t[1], ZP - 0.1], [t[0] + 0.3, t[1], -0.6]], 0.24), 0.025, 'cable');
    xMax = L / 2 + dx + 0.04; yHalf = Math.max(yHalf, wy / 2 + 0.03);
  }

  // ---- LV: side-wall bushings in a flange-mounted cable box on the -x end, gland plate underneath
  // (an earthing transformer with no station service winding has none: P.noLv)
  const nC = D.four ? 1 : 3 * D.n + Math.max(1, Math.ceil(D.n / 2)), rC = D.four ? 0.016 + D.I / 25000 : 0.016;
  const wyL = Math.max(0.4, Math.min(W + 2 * fd, W * 0.85 + 0.1)), cols = Math.max(1, Math.floor((wyL - 0.08) / 0.075)), rows = Math.ceil(nC / cols);
  const dxL = Math.max(0.3, rows * 0.08 + 0.18), zl0 = zb + 0.22, zl1 = zt - 0.07, xl = -L / 2 - dxL / 2 - 0.01;
  if (!P.noLv) {
    g.box(-L / 2 - 0.005, 0, zl0 - 0.02, 0.01, wyL + 0.06, zl1 - zl0 + 0.04, 'tank');
    g.box(xl, 0, zl0, dxL, wyL, zl1 - zl0, 'tank');
    for (const v of [-1, 1]) {
      d.box(-L / 2 - 0.016, v * (wyL / 2 + 0.014), zl0 - 0.01, 0.012, 0.03, zl1 - zl0, 'tank');
      for (let i = 0; i < 6; i++) bolt(d, [-L / 2 - 0.022, v * (wyL / 2 + 0.017), zl0 + 0.04 + i * (zl1 - zl0 - 0.1) / 5], [-1, 0, 0], 0.007);
    }
    g.box(xl - 0.01, 0, zl1, dxL + 0.06, wyL + 0.06, 0.03, 'tank');
    boltedCover(d, -L / 2 - 0.01 - dxL, -1, wyL, zl0, zl1);
    d.box(xl, 0, zl0 - 0.012, dxL - 0.04, wyL - 0.04, 0.012, 'alu');                       // non-magnetic gland plate
    for (let i = 0; i < nC; i++) {
      const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, nC - r * cols);
      const x = xl + (rows > 1 ? (r / (rows - 1) - 0.5) * (dxL - 0.14) : 0), y = (c - (inRow - 1) / 2) * 0.075;
      gland(g, x, y, zl0 - 0.012, rC * 1.1);
      (i === 0 ? g : d).tube(roundedRun([[x, y, zl0 - 0.04], [x, y, ZP - 0.1], [x - 0.3, y, -0.6]], 0.24), rC, 'cable');
    }
  }
  const xMin = P.noLv ? -L / 2 - 0.15 : -L / 2 - dxL - 0.04;
  if (!P.noLv) yHalf = Math.max(yHalf, wyL / 2 + 0.03);

  // ---- Fittings on the cover and the tank
  const fit = cover(g, d, P, D, { zt, x0: -L / 2, x1: L / 2, along });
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
  const term = { hv };
  if (!P.noLv) term.lv = [[xl, 0, r2((zl0 + zl1) / 2)]];
  // (an earthing transformer: its neutral on a bushing of its own on the cover, by the LV end, and
  // on a free-breathing unit between the legs that carry the conservator over it)
  if (P.neutral) term.n = dinBushing(g, -L / 2 + (along ? 0.11 : 0.16), !sealed ? 0 : along ? 0.12 - W / 2 : -Math.min(W * 0.3, W / 2 - 0.12), zc, Math.min(P.hv, 24), true);
  if (hvCable) term.hvCable = hvCable;
  return { prims: g.p, term, foot: { x: r2(hx), y: r2(hy) } };
}

/* The fittings on the cover: tap changer, pressure relief, filling pipe with its protection relay
   (sealed) or the conservator, Buchholz relay and breather (free breathing), thermometer, rating
   plate, terminal box. x0..x1 is the cover along x; the HV end is +x, the LV end -x. */
function cover(g, d, P, D, o) {
  const { W, L, fd, sealed, cr } = D, { zt, x0, x1 } = o, zc = zt, yr = W / 2 - 0.12, out = { yMax: 0 };
  let relay = [];   // the way from the cover's edge to the protection relay's cable gland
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
    // (in the corner, clear of the third bushing, where the HV row runs along the cover)
    const x = o.along ? x0 + 0.11 : x0 + L * 0.2, y = o.along ? W / 2 - 0.1 : Math.min(yr, W * 0.2);
    d.cyl(x, y, zc, 0.03, 0.06, 'tank');
    if (P.kva >= 250) {
      d.cyl(x, y, zc + 0.06, 0.05, 0.02, 'steel');
      d.box(x, y, zc + 0.08, 0.12, 0.12, 0.2, 'cab');
      d.box(x, y - 0.061, zc + 0.12, 0.05, 0.004, 0.08, 'glass');
      d.cyl(x, y, zc + 0.28, 0.035, 0.04, 'steelw');
      d.cylAx([x + 0.06, y, zc + 0.2], [x + 0.09, y, zc + 0.2], 0.016, 'brass').hex = true;
      relay = [[x + 0.12, -W / 2 + 0.07, zc + 0.045], [x + 0.12, y, zc + 0.045], [x + 0.12, y, zc + 0.2], [x + 0.09, y, zc + 0.2]];
    } else {
      d.cyl(x, y, zc + 0.06, 0.035, 0.025, 'brass').hex = true;
      d.cyl(x + 0.12, y, zc, 0.03, 0.03, 'glass');
    }
  } else {
    // Conservator across the LV end on two saddles: magnetic oil level gauge on its +y end, the
    // Buchholz relay in the pipe from the cover, the breather pipe down to a silica gel breather
    const cx = x0 + cr + 0.06, clen = Math.max(0.5, W * 0.95), cz = zc + (P.neutral ? 0.7 : 0.35) + cr, sad = clen * (P.neutral ? 0.4 : 0.32);
    g.cylAx([cx, -clen / 2, cz], [cx, clen / 2, cz], cr, 'tank');
    for (const s of [-1, 1]) {
      d.rev([cx, s * clen / 2, cz], [0, s, 0], rounded([[-0.012, cr], [-0.012, cr + 0.022], [0.012, cr + 0.022, 0.004], [0.012, 0]]), 'tank', 32);
      boltCircle(g, [cx, s * (clen / 2 + 0.012), cz], cr + 0.004, 10, [0, s, 0], 0.009);
      d.rev([cx, s * (sad - 0.03), cz], [0, s, 0], [[0, cr], [0, cr + 0.005], [0.06, cr + 0.005], [0.06, cr]], 'galv', 32);   // strap on the saddle
      const ys = s * sad;
      g.box(cx, ys, cz - cr * 0.95, cr * 1.4, 0.08, 0.06, 'steel');
      for (const sx of [-1, 1]) g.cyl(cx + sx * cr * 0.5, ys, zc, 0.03, cz - cr * 0.9 - zc, 'steel');
    }
    dial(g, [cx, clen / 2 + 0.015, cz], [0, 1, 0], cr * 0.4);
    const pB = [cx + cr + 0.18, -clen * 0.1, zc + 0.12];
    g.tube([[pB[0] + 0.12, pB[1], zc], [pB[0] + 0.12, pB[1], pB[2]], [cx + cr * 0.6, pB[1], cz - cr * 0.6]], 0.03, 'tank');
    g.box(pB[0] + 0.04, pB[1], pB[2] - 0.08, 0.2, 0.16, 0.18, 'cab');                    // Buchholz relay
    d.box(pB[0] + 0.04, pB[1] - 0.081, pB[2] - 0.04, 0.06, 0.004, 0.06, 'glass');
    d.cylAx([pB[0] - 0.03, pB[1] - 0.08, zc + 0.065], [pB[0] - 0.03, pB[1] - 0.1, zc + 0.065], 0.014, 'brass').hex = true;
    relay = [[pB[0] - 0.03, -W / 2 + 0.07, zc + 0.045], [pB[0] - 0.03, pB[1] - 0.1, zc + 0.065]];
    const xd = x0 + 0.3, yd = W / 2 + 0.06;
    g.tube(roundedRun([[cx, clen * 0.3, cz - cr], [xd, yd, zc + 0.15], [xd, yd, 1.62]], 0.08), 0.016, 'tank');
    breather(g, xd, yd, 1.63, 0.33, 0.065);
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
    for (const s of [-1, 1]) d.box(x + s * 0.1, y - 0.004, zp + 0.06, 0.02, 0.008, 0.24, 'steel');
    ratingPlate(g, [x, y + 0.002, zp + 0.13], [0, 1, 0], 0.19, 0.26);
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
    // (along the cover's edge to the thermometer's pocket, and across it to the relay's gland)
    const ye = -W / 2 + 0.07, run = (x, z, ...to) => {
      const pts = [[x, y + 0.03, zt - 0.2], [x, y + 0.03, z], [x, ye, z], ...to];
      d.tube(roundedRun(pts.filter((p, i) => !i || Math.hypot(...p.map((v, k) => v - pts[i - 1][k])) > 1e-6), 0.03), 0.008, 'steelw');
    };
    run(x + 0.05, zt + 0.02, [x0 + L * 0.62 - 0.02, ye, zt + 0.02]);
    if (relay.length) run(x + 0.12, zt + 0.045, ...relay);
    d.tube(roundedRun([[x - 0.06, y, z], [x - 0.06, y, 0.3]], 0.05), 0.012, 'steelw');
    out.yMax = Math.max(out.yMax, -y + 0.08);
  }
  return out;
}

/* A drop-out (expulsion) fuse under the cross-arm at y: a sloping porcelain held at its middle by
   a bracket from the arm, a hooked contact on top, and the fuse tube standing in front of it,
   hinged at the bottom, so it swings down and hangs open when the link melts. */
function dropOut(g, d, y, za) {
  const top = [0.15, y, za - 0.1], a = [0.2425, 0, -0.9701], at = (t, out, dy = 0) => [top[0] + a[0] * t - a[2] * out, y + dy, top[2] + a[2] * t + a[0] * out];
  g.cylAx(top, [0.3, y, za - 0.7], 0.03, 'porc').only2d = true;
  g.box(0.3, y, za - 0.78, 0.08, 0.08, 0.1, 'steel').only2d = true;
  Object.assign(d.insAx(at(0.06, 0), at(0.56, 0), 0.056, 0.03), { sh: 'slim', n: 9 });
  d.cylAx(at(0.27, 0), at(0.35, 0), 0.046, 'galv');                                       // clamping band
  d.tube([[0.03, y, za + 0.01], [0.12, y, za - 0.02], at(0.31, -0.04)], 0.012, 'galv');   // bracket from the arm
  // Top contact: a sprung strap over the tube's cap with the pull ring and the two loadbreak hooks
  d.cylAx(at(0.02, 0), at(0.06, 0), 0.034, 'alu');
  d.tube([at(0.02, 0), at(-0.01, 0.05), at(0.0, 0.14)], 0.009, 'cu');
  for (const k of [-1, 1]) d.tube([at(0.02, 0.02, 0.03 * k), at(-0.035, 0.12, 0.035 * k), at(-0.01, 0.155, 0.035 * k)], 0.005, 'galv');
  // The tube with its caps, on the hinge
  d.cylAx(at(0.03, 0.115), at(0.6, 0.115), 0.013, 'paintd');
  d.cylAx(at(0.0, 0.115), at(0.06, 0.115), 0.018, 'brass');
  d.ringAx(at(0.03, 0.155), [0, 1, 0], 0.02, 0.004, 'brass', [5, 14]);
  d.cylAx(at(0.55, 0.115), at(0.6, 0.115), 0.018, 'brass');
  d.cylAx(at(0.56, 0), at(0.61, 0), 0.034, 'alu');
  d.box(0.33, y, za - 0.72, 0.13, 0.022, 0.03, 'cu');
  d.cylAx(at(0.6, 0.11, -0.035), at(0.6, 0.11, 0.035), 0.009, 'galv');
  d.box(0.3, y, za - 0.8, 0.045, 0.05, 0.085, 'brass');                                    // terminal for the lead to the tank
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
    dropOut(g, d, y, za);
    d.tube(roundedRun([[0, y, za + 0.57], [0.17, y, za + 0.42], [0.25, y, za + 0.1], [0.19, y, za - 0.06]], 0.12), 0.007, 'cu');
  }
  // HV bushings along the cover's far edge
  const spread = Math.min(Math.max(D.pitch, 0.25), (L - 0.2) / 2);
  const hvB = [-1, 0, 1].map(i => dinBushing(g, xf - 0.06 - D.rs, i * spread, zt, P.hv, false));
  // Surge arresters on a bracket off the tank front: line terminal to the bushing, earth end to a bar
  // and down the pole
  const xa = xf + fd + 0.2, zbr = zt - 0.3, la = 0.16 + P.hv * 0.009;   // arrester length by its rating
  g.box(xa, 0, zbr - 0.06, 0.1, 2 * spread + 0.3, 0.06, 'steel');
  for (const s of [-1, 1]) d.box((xf + xa) / 2, s * (spread + 0.1), zbr - 0.06, xa - xf, 0.04, 0.04, 'steel');
  hvB.forEach((t, i) => {   // each on its own disconnector, which hangs its earth lead off if it fails
    // The lead from the fuse, bowed a little, and the arrester's tail off the bushing's clamp
    const top = [0.3, [-0.9, 0, 0.9][i], za - 0.8], end = [t[0], t[1], t[2] - 0.01];
    g.tube([top, [t[0], t[1], t[2] + 0.05]], 0.01, 'cond').only2d = true;
    d.tube([0, 0.08, 0.25, 0.45, 0.65, 0.85, 1].map(f => [0, 1, 2].map(k => top[k] + (end[k] - top[k]) * f + (k === 0 ? 0.32 * f * (1 - f) : k === 2 ? -0.1 * f * (1 - f) : 0))), 0.008, 'cu');
    g.ins(xa, t[1], zbr, la, 0.05, 0.03, 'poly').sh = 'slim';
    d.cyl(xa, t[1], zbr - 0.11, 0.022, 0.05, 'rubber');
    d.cyl(xa, t[1], zbr + la - 0.004, 0.034, 0.012, 'alu');
    d.cyl(xa, t[1], zbr + la + 0.008, 0.009, 0.03, 'galv');
    g.tube([[xa, t[1], zbr + la], [t[0] + 0.03, t[1], t[2]]], 0.008, 'cond').only2d = true;
    d.tube(roundedRun([[xa, t[1], zbr + la + 0.03], [xa, t[1], t[2] + 0.06], [t[0] + 0.02, t[1], t[2] - 0.02]], 0.1), 0.006, 'cu');
  });
  g.box(xa - 0.12, 0, zbr - 0.1, 0.04, 2 * spread + 0.2, 0.04, 'cu');                  // earth bar
  g.tube([[xa - 0.12, -spread - 0.1, zbr - 0.08], [xf + fd + 0.05, -L / 2 - fd - 0.05, zb + 0.2], [0.2, -0.3, zb - 0.2], [0.2, -0.3, -0.5]], 0.008, 'cu');
  // LV bushings near the pole, their insulated tails gathered into one cable down the pole
  const xl = back + 0.1, lv = [], lp = Math.min(0.15, (L - 0.3) / 4);
  for (let i = 0; i < 4; i++) {
    const y = (i - 1.5) * lp;
    d.rev([xl, y, zt], [0, 0, 1], rounded([[0, 0.046], [0.01, 0.046, 0.004], [0.022, 0.03]]), 'galv', 16);
    Object.assign(g.ins(xl, y, zt + 0.015, 0.1, 0.035, 0.02), { sh: 'slim', n: 3 });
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
  ratingPlate(g, [xf + fd + 0.043, 0, zt - 0.23], [1, 0, 0], 0.17, 0.23);
  return { prims: g.p, term: { hv, lv }, foot: { x: r2(xa + 0.3), y: 1.3 } };
}
