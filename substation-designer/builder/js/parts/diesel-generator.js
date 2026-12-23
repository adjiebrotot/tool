/* Standby diesel generator (dg): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other buildings is in buildings.js.

   The rating sets the machine: cylinders and litres of the engine, the radiator's face, the exhaust,
   the fuel it burns, the cables that leave it and its mass, each from a table or a curve through
   makers' data (FG Wilson 24-220 kVA, Cummins C500 D5 and C1100 D5, Himoinsa HTW-1825 and HTW-2295,
   Perkins 1100 and 4000 series). The set is drawn at its prime rating, as its plate is. */

import { Detail, bolts, boltCircle, placard, dial, gland } from './detail.js';
import { lug, rhs, upn, rrect, steel, circle as round } from './shapes.js';
import { def, r2, Geo, riser } from './common.js';
import { TIP } from './cooling.js';
import { clamp, swing, circle, louvres } from './buildings.js';

const CANOPY_MAX = 1000;   // kVA: above it a standby set usually comes in an ISO container
const ISO_W = 2.44;

/* ---- What the rating sets --------------------------------------------------------------------- */
// A table's row at a rating, its figures in proportion between two rows and held past the ends
function onKva(T, kva) {
  const k = clamp(kva, T[0][0], T[T.length - 1][0]), i = Math.max(1, T.findIndex(r => r[0] >= k)), a = T[i - 1], b = T[i], f = (k - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((v, j) => v + (b[j + 1] - v) * f);
}
/* The engine at 1500 rev/min: up to this prime kVA, its cylinders, litres and whether it is a vee.
   Perkins 1103A 3.3 L, 1104 4.4 L and 1106A 7.0 L (FG Wilson to 220 kVA), Cummins QSZ13 13 L (500 kVA),
   Perkins 4006 23 L (750 to 900 kVA), Cummins QST30 30.5 L V12 (1100 kVA), Perkins 4012 46 L V12,
   Mitsubishi S16R 65 L (Himoinsa HTW-1825) and 80 L (HTW-2295) V16. */
const ENGINES = [[60, 3, 3.3], [105, 4, 4.4], [280, 6, 7], [600, 6, 13], [900, 6, 23], [1200, 12, 30.5, 1], [1700, 12, 46, 1], [2100, 16, 65.4, 1], [Infinity, 16, 79.9, 1]];
export function dgEngine(kva) {
  const [, n, litres, vee = 0] = ENGINES.find(r => kva <= r[0]), B = Math.cbrt(4 * litres / 1000 / (n * Math.PI * 1.2));   // bore, the stroke 1.2 of it
  return { n, litres, vee: !!vee, bore: B, len: vee ? n / 2 * 1.45 * B + 2.2 * B : n * 1.3 * B + 1.8 * B };
}
// Fuel at full load, L/h: 45.8 at 200 kVA, 94.3 at 455, 202 at 1000, 441 at 2068, 500 at 2295 (all within 8 %)
export const dgBurn = kva => 0.215 * kva + 2;
// Cooling air, m3/s: 8.1 at 455 kVA and 14.2 at 1000 (Cummins, set-mounted radiators)
export const dgAir = kva => 8.1 * Math.pow(kva / 455, 0.713);
// Output current at 400 V, and the four-core cables it leaves on, one for each 400 A
export const dgAmps = kva => kva * 1000 / (Math.sqrt(3) * 400);
export const dgCables = kva => Math.max(1, Math.ceil(dgAmps(kva) / 400));
/* An open set as makers give it with an 8 hour base tank: kVA, length, width, height (m). To 200 kVA
   FG Wilson, 455 Cummins C500 D5, 1000 C1100 D5; the last two rows carry the trend on. */
const OPEN = [[20, 1.5, 0.76, 1.2], [30, 1.57, 0.76, 1.23], [50, 1.68, 0.76, 1.34], [100, 1.98, 0.89, 1.37], [150, 2.45, 1.01, 1.55], [200, 2.51, 1.01, 1.64], [455, 3.69, 1.16, 2.27], [1000, 4.42, 2, 2.39], [2000, 5.9, 2.25, 2.85], [2500, 6.5, 2.4, 3.1]];
const baseFuel = kva => Math.round((kva < 200 ? 150 + (kva - 20) * 4.72 : 730 + 1.33 * kva) / 10) * 10;
const depth = (litres, L, W) => litres / 1000 / (L * W * 0.85);
// The same set on the deeper tank the tool gives it: its height over an 8 hour tank, and this tank's depth
function openH(kva) {
  const [L, W, H] = onKva(OPEN, kva);
  return Math.ceil((H - Math.max(0.15, depth(8 * dgBurn(kva), L, W)) + clamp(depth(baseFuel(kva), L, W), 0.3, 0.9)) * 20) / 20;
}
/* Dry mass, kg. Canopy: FG Wilson CAE to 200 kVA, C500 D5 5177 kg. Open: the same makers, C1100 D5
   6934 kg. Container: 21583 kg (HTW-1825, 2068 kVA) and 24800 kg (Powerlink, 2000 kVA), HTW-2295 25780 kg
   with its oil and water. The canopy at 1000 kVA, the 20 ft container and the open sets over 1000 kVA
   are judged from these. */
const MASS = {
  canopy: [[20, 900], [30, 991], [50, 1196], [100, 1600], [150, 2010], [200, 2238], [455, 5177], [1000, 9000], [2500, 19000]],
  open: [[20, 640], [30, 712], [50, 810], [100, 1132], [150, 1619], [200, 1735], [455, 3988], [1000, 6934], [2000, 14000], [2500, 17500]],
  container: [[20, 4500], [1000, 12000], [1400, 15500], [1500, 18500], [2000, 22800], [2295, 25300], [2500, 27500]],
};
export const dgMass = P => Math.round(onKva(MASS[P.encl] || MASS.canopy, P.kva || 200)[0] / 10) * 10;
/* The bulk tank: what the run time asks for over the base tank, in a double-walled steel box that
   goes on a truck (at most 2.3 m wide and 2.4 m high), 90 % of it usable. Null where none is needed. */
export function dgBulk(P) {
  const litres = Math.round((P.hours || 0) * dgBurn(P.kva || 200) - (P.fuel || 0));
  if (litres <= 0) return null;
  const V = Math.max(0.5, litres / 1000) / 0.9, w = clamp(Math.cbrt(V / 1.8), 0.8, 2.3), h = clamp(w * 1.05, 0.9, 2.4);
  return { litres, w: r2(w), h: r2(h), l: r2(Math.max(0.9, V / (w * h))) };
}
/* A vertical face of the set: p a point on it (its z the plinth top), n its outward normal. u runs to
   the right of someone facing it, z up from p, dep out from the face. */
function faceOf(p, n) {
  const r = [-n[1], n[0], 0], yaw = Math.atan2(r[1], r[0]);
  const at = (u, z, dep = 0) => [p[0] + r[0] * u + n[0] * dep, p[1] + r[1] * u + n[1] * dep, p[2] + z];
  const box = (G, u, z, w, h, dep, t, m) => {
    if (w <= 0.004 || h <= 0.004 || t <= 0) return null;
    const [x, y, zz] = at(u, z, dep + t / 2);
    return G.box(x, y, zz, w, t, h, m, yaw);
  };
  const out = (G, u, z, dep, len, rad, m, rb) => G.cylAx(at(u, z, dep), at(u, z, dep + len), rad, m, rb);
  // A profile [[out from the face, up], ...] run len along the face about u
  const run = (G, u, z, dep, len, pg, m) => G.ext(at(u + len / 2, z, dep), r.map(v => -v || 0), len, pg, m, { u: n });
  const up = (G, u, z, dep, h, rad, m) => { const [x, y, zz] = at(u, z, dep); return G.cyl(x, y, zz, rad, h, m); };
  return { n, at, box, out, up, run };
}
/* ISO wall sheet from u0 to u1 of a face, z0 up h: the corrugation at its 278 mm pitch and 36 mm depth,
   one sheet however long. */
function corrugated(G, F, u0, u1, z0, h, dep = 0, p = 0.278, t = 0.036) {
  const n = Math.floor((u1 - u0) / p + 1e-6);
  if (n < 1 || h <= 0.05) return;
  const a = (u0 + u1 - n * p) / 2, k = p / 0.278, pg = [[u0, 0]];
  for (let i = 0; i < n; i++) { const x = a + i * p; pg.push([x + 0.035 * k, 0], [x + 0.103 * k, -t], [x + 0.175 * k, -t], [x + 0.243 * k, 0]); }
  pg.push([u1, 0], [u1, 0.004], [u0, 0.004]);
  G.ext(F.at(0, z0, dep), [0, 0, 1], h, pg, 'cab', { u: [-F.n[1], F.n[0], 0] });
}

def({
  type: 'dg', name: 'Standby diesel generator', short: 'Diesel generator', group: 'site', desig: 'DG1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'W', z: { k: 'H', base: () => 0.2 }, rot: true },
  params: [{ k: 'kva', label: 'Rating', unit: 'kVA', min: 20, max: 2500, step: 10, def: () => 200, tip: 'Backs up the LVAC supply when both station service transformers are out.' },
    { k: 'encl', label: 'Enclosure', opts: [['canopy', 'Sound-attenuated canopy'], ['container', 'ISO container'], ['open', 'Open set']], def: (c, P) => P.kva > CANOPY_MAX ? 'container' : 'canopy', tip: 'Makers put sets up to about 1000 kVA in a steel canopy on the base tank (Cummins, Cat, FG Wilson). Bigger sets come in a 20 ft or 40 ft high-cube ISO container, the silencers on the roof and the radiator blowing up through a hood. An open set has no enclosure: it stands in a plant room or under a roof of its own.' },
    { k: 'L', label: 'Length', unit: 'm', min: 1.5, max: 14, step: 0.1, def: (c, P) => P.encl === 'open' ? r2(onKva(OPEN, P.kva)[0]) : P.encl === 'container' ? (P.kva <= 1400 ? 6.06 : 12.19) : r2(clamp(P.kva < 200 ? 1.9 + (P.kva - 20) / 90 : 2.9 + P.kva / 200, 1.8, 12)), tip: 'Of the canopy or container. Makers give about 1.9 m at 20 kVA, 4.0 m at 200 kVA and 5.2 m at 500 kVA; an ISO container is 6.06 m (20 ft) or 12.19 m (40 ft). An open set is 2.5 m at 200 kVA and 4.4 m at 1000 kVA.' },
    { k: 'W', label: 'Width', unit: 'm', min: 0.8, max: 4, step: 0.05, def: (c, P) => P.encl === 'open' ? r2(onKva(OPEN, P.kva)[1]) : P.encl === 'container' ? ISO_W : r2(clamp(P.kva < 200 ? 0.93 + P.kva * 0.00135 : 0.73 + P.kva / 430, 0.9, 2.5)), tip: 'Of the canopy: about 1.0 m at 20 kVA, 1.2 m at 200 kVA, 1.9 m at 500 kVA and 2.5 m at 1000 kVA. An ISO container is 2.44 m.' },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 4, step: 0.05, def: (c, P) => P.encl === 'open' ? openH(P.kva) : P.encl === 'container' ? 3.2 : r2(clamp(P.kva < 200 ? 1.35 + P.kva * 0.0053 : 2.27 + P.kva / 1430, 1.3, 3.4)), tip: 'Overall, base tank and canopy or container: about 1.5 m at 20 kVA, 2.5 m at 200 kVA and 2.6 m at 500 kVA. A high-cube container (2.9 m) on its tank is about 3.2 m.' },
    { k: 'fuel', label: 'Base tank', unit: 'L', min: 100, max: 20000, step: 10, def: (c, P) => baseFuel(P.kva), tip: 'Fuel in the base tank: about 150 L at 20 kVA, 1000 L at 200 kVA and 1400 L at 500 kVA, roughly a day at full load on the smaller sets. The bund kerb is set to hold 110% of it.' },
    { k: 'hours', label: 'Run time', unit: 'h', min: 0, max: 96, step: 1, def: () => 0, tip: 'Hours at full load the fuel on site has to last. A set burns about 45 L an hour at 200 kVA and 217 L at 1000 kVA. What the base tank cannot hold stands in a double-walled bulk tank beside the set, piped to it. 0 leaves the base tank alone.' }],
  /* The set stands on its double-wall base tank (the skid), inside a bunded slab whose kerb is as high
     as holding 110 % of the tank takes (AS 1940, at least 0.15 m). The alternator and controller are at
     local -x, the radiator and its fan at local +x, the engine between them. Cooling air comes in at the
     alternator end, is drawn over the alternator and engine by the fan and leaves through the radiator.
     A canopy has lockable doors down both sides, intake louvres near the alternator end, the discharge
     louvre at the radiator end, the silencer inside and only its outlet above the roof (Cat C13 to C18,
     Cummins F-1493, FG Wilson). A container (Cat XQ2280) has corrugated walls and corner castings,
     cargo doors at the alternator end, personnel doors and intake louvres down the sides, the radiator
     lying under a discharge hood on the roof and the silencers on the roof. Fuel fill, gauge and drains
     are on the base tank; the frame is bonded to the earth grid at two corners. An open set shows the
     machine itself (openSet). The tank stands on bearers, so its underside can be looked at, and the
     cables come up out of the slab into a gland box on the frame at the alternator end. */
  build(P) {
    const g = new Geo(), d = new Detail(g), L = P.L, W = P.W, H = P.H, kva = P.kva || 200, box = P.encl === 'container', bare = P.encl === 'open';
    const bL = L + 1.2, bW = W + 1.2, zb = 0.2;
    const V = (P.fuel || 0) / 1000, net = Math.max(0.5, (bL - 0.3) * (bW - 0.3) - L * W);
    const hk = r2(clamp(Math.ceil(1.1 * V / net * 20) / 20 + 0.05, 0.15, 0.8));   // kerb: 110 % of the tank plus 50 mm freeboard
    const ht = r2(Math.min(clamp(V / (L * W * 0.85), 0.3, 0.9), H * 0.4));          // base tank depth
    const h = H - ht, z1 = H;                                                         // the enclosure, from ht to z1 over the plinth
    g.box(0, 0, 0, bL, bW, zb, 'conc').onSlab = true;   // (a slab on ground: no footing under it)
    for (const [u, v, dx, dy] of [[0, -bW / 2 + 0.075, bL, 0.15], [0, bW / 2 - 0.075, bL, 0.15], [-bL / 2 + 0.075, 0, 0.15, bW - 0.3], [bL / 2 - 0.075, 0, 0.15, bW - 0.3]]) g.box(u, v, zb, dx, dy, hk, 'conc');
    g.box(-bL / 2 + 0.4, bW / 2 - 0.4, zb - 0.01, 0.4, 0.4, 0.02, 'trench');   // sump in the bund
    d.box(-bL / 2 + 0.4, bW / 2 - 0.4, zb + 0.01, 0.32, 0.32, 0.004, 'fan');      // and its grating
    for (let i = 0; i < 6; i++) d.box(-bL / 2 + 0.4, bW / 2 - 0.4 + (i - 2.5) * 0.055, zb + 0.014, 0.34, 0.012, 0.012, 'galv');
    const SM = faceOf([0, -W / 2, zb], [0, -1, 0]), SP = faceOf([0, W / 2, zb], [0, 1, 0]);   // the long sides: u = x on -y, -x on +y
    const EA = faceOf([-L / 2, 0, zb], [-1, 0, 0]), ER = faceOf([L / 2, 0, zb], [1, 0, 0]);   // alternator end (u = -y), radiator end (u = y)
    const ux = (F, x) => F === SP ? -x : x;   // u on a long side at x

    // ---- Base tank on its bearers: lifting lugs, forklift pockets, fuel fill, gauge, drains, earth studs
    g.box(0, 0, zb, L, W, ht, 'tank').only2d = true;
    const zt0 = 0.05, nb = Math.max(2, Math.round(L / 1.5) + 1);
    for (let i = 0; i < nb; i++) d.box((i / (nb - 1) - 0.5) * (L - 0.16), 0, zb, 0.1, W - 0.02, zt0, 'steelw');
    d.box(0, 0, zb + zt0, L, W, ht - zt0, 'tank');
    d.box(0, 0, zb + ht - 0.025, L + 0.03, W + 0.03, 0.025, 'steelw');   // the flange the enclosure sits on
    d.box(0, 0, zb + zt0, L + 0.02, W + 0.02, Math.min(0.06, ht * 0.2), 'steelw');   // bottom rail
    for (const F of [SM, SP]) {
      const hold = [];
      for (const x of L > 2.4 ? [-L / 2 + 0.3, L / 2 - 0.3] : [-L / 2 + 0.2, L / 2 - 0.2]) {   // lifting and drag lugs both sides (FG Wilson)
        const u = ux(F, x), S = lug(0.05, 0.11, 0.023);
        d.ext([x - 0.0125, F.at(u, 0, 0)[1], zb + ht * 0.6], [1, 0, 0], 0.025, S.pg, 'galv', { u: F.n, holes: S.holes });
      }
      for (const x of [-L / 2 + 0.08, L / 2 - 0.08]) {   // held down to the slab at the end bearers
        const u = ux(F, x);
        F.run(d, u, 0, -0.012, 0.09, [[0, 0], [0.075, 0], [0.075, 0.01], [0.01, 0.01], [0.01, 0.09], [0, 0.09]], 'galv');
        hold.push(F.at(u, 0.01, 0.035));
      }
      bolts(g, hold, [0, 0, 1], 0.012);
    }
    if (!box && L <= 6.5) for (const x of [-L * 0.18, L * 0.18]) {   // forklift pockets, tubes right through the frame (Aggreko)
      const hp = clamp(ht * 0.33, 0.06, 0.12), z = zb + zt0 + 0.02 + hp / 2;
      steel(d, [x, -W / 2 - 0.022, z], [x, W / 2 + 0.022, z], rhs(hp, 0.24, 0.008), [0, 0, 1], 'steelw');
      d.box(x, 0, z - hp / 2 + 0.008, 0.224, W + 0.006, hp - 0.016, 'rubber');
    }
    // Fuel fill in a lockable box with a sloping lid, contents gauge, leak alarm, vent and the transfer connections, on the -y side at the radiator end
    const xf = L / 2 - Math.min(0.6, L * 0.17), fh = Math.min(0.24, ht - 0.07), fw = Math.min(0.32, L * 0.12), fz = ht - 0.03 - fh;
    SM.box(g, xf, fz, fw, fh, 0, 0.13, 'cab').only2d = true;
    SM.run(d, xf, fz, 0, fw, [[0, 0], [0.13, 0], [0.13, fh * 0.62], [0, fh]], 'cab');
    SM.run(d, xf, fz, 0, fw + 0.02, [[0.14, fh * 0.55], [0.145, fh * 0.55], [0.145, fh * 0.62 + 0.004], [0, fh + 0.012], [0, fh], [0.14, fh * 0.6]], 'steelw');   // the lid, turned down at the front
    SM.box(d, xf + fw * 0.28, fz + fh * 0.36, 0.03, fh * 0.26, 0.13, 0.012, 'galv');   // its hasp and padlock
    SM.box(d, xf + fw * 0.28, fz + fh * 0.22, 0.032, 0.036, 0.142, 0.014, 'brass');
    SM.box(d, xf - fw * 0.12, fz + fh * 0.16, fw * 0.4, fh * 0.26, 0.13, 0.002, 'warn');   // the fuel label
    { const [x, y, z] = SM.at(xf - fw / 2 - 0.05, ht * 0.6, 0.05), tall = bare ? 0.3 : ht * 0.4;   // vent up out of the tank, a mushroom cap with its gauze
      d.tube([SM.at(xf - fw / 2 - 0.05, ht * 0.6, 0), [x, y, z], [x, y, z + tall]], 0.014, 'galv');
      d.rev([x, y, z + tall], [0, 0, 1], [[-0.02, 0.02], [0.004, 0.02], [0.004, 0.038], [0.014, 0.038], [0.03, 0.016], [0.032, 0]], 'galv', 14); }
    const xg = xf - fw / 2 - 0.17;
    dial(g, SM.at(xg, ht * 0.5, 0), [0, -1, 0], Math.min(0.055, ht * 0.18));
    if (xg - 0.24 > L * 0.18 + 0.2 || box || L > 6.5) {   // the leak switch in the space between the tank's two walls, its cable up into the set
      const [x, y, z] = SM.at(xg - 0.16, ht * 0.5, 0.03);
      SM.box(d, xg - 0.16, ht * 0.5 - 0.035, 0.07, 0.07, 0, 0.05, 'paintd'); SM.out(d, xg - 0.16, ht * 0.5, 0.05, 0.006, 0.022, 'indC');
      d.tube([[x, y, z + 0.035], [x, y, z + ht * 0.5 - 0.05], SM.at(xg - 0.16, ht - 0.03, 0)], 0.006, 'cable');
    }
    for (const [i, u] of [[0, -W * 0.32], [1, -W * 0.32 + 0.11]]) {   // fuel supply and return for a day tank or a tanker, capped, at the radiator end
      ER.out(d, u, ht * 0.5, 0, 0.07, 0.02, 'galv'); ER.out(d, u, ht * 0.5, 0.07, 0.02, 0.026, i ? 'indC' : 'warn').hex = true;
    }
    // The cables, up out of the slab through a gland plate into the box on the frame: one for each 400 A and one for control
    { const nc = dgCables(kva) + 1, rows = nc > 5 && nc * 0.09 + 0.06 > W * 0.6 ? 2 : 1, cols = Math.ceil(nc / rows), rc = 0.013 + 0.014 * Math.sqrt(Math.min(1, dgAmps(kva) / 400)), p = 2 * rc + 0.034;
      const bw = cols * p + 0.03, dp = rows * p + 0.02, bz = ht * 0.55 + 0.01, u0 = Math.max(-W / 2 + bw / 2 + 0.04, -W * 0.18);
      EA.box(g, u0, bz, bw, ht - 0.03 - bz, 0, dp, 'cab').noPlan = 1;
      EA.box(d, u0, bz - 0.004, bw + 0.012, 0.004, 0, dp + 0.006, 'alu');
      for (let i = 0; i < nc; i++) {
        const small = i === nc - 1, r = small ? 0.009 : rc, [x, y] = EA.at(u0 + (i % cols - (cols - 1) / 2) * p, 0, 0.01 + (Math.floor(i / cols) + 0.5) * p);
        gland(g, x, y, zb + bz - 0.004, r * 0.8);
        d.cyl(x, y, zb - 0.02, r, bz - 0.004 - 1.6 * r + 0.02, 'cable');
        d.cyl(x, y, zb, r + 0.012, 0.025, 'duct');   // the end of its duct
      }
    }
    for (const [x, m] of [[-L * 0.05, 'rubber'], [L * 0.12, 'indO']]) {   // lube oil and coolant drains piped to the side rail, valved
      SP.out(d, ux(SP, x), ht * 0.3, 0, 0.06, 0.012, 'galv');
      SP.box(d, ux(SP, x), ht * 0.3 + 0.012, 0.07, 0.014, 0.045, 0.012, m);
    }
    // Earth studs on the frame, each bonded to a riser from the grid
    riser(g, bL / 2 - 0.2, -bW / 2 + 0.3, 0.6); riser(g, -L / 2 + 0.16, bW / 2 - 0.22, 0.45, 0, 1);   // (the second clear of the sump, and low enough for the door to pass over)
    for (const [F, x, R] of [[SM, L / 2 - 0.1, [bL / 2 - 0.22, -bW / 2 + 0.3, 0.57]], [SP, -L / 2 + 0.1, [-L / 2 + 0.16, bW / 2 - 0.25, 0.42]]]) {
      const u = ux(F, x), s = F.at(u, 0.09, 0.02);
      F.box(d, u, 0.06, 0.07, 0.06, 0, 0.02, 'brass');
      d.tube([R, [(R[0] + s[0]) / 2, (R[1] + s[1]) / 2, zb + 0.04], s], 0.007, 'cu');
    }

    // ---- The enclosure
    // (in the 3D view a canopy's body stops short of its radiator end, which is open behind the louvre)
    const gap = Math.min(0.42, L * 0.14), xo = L / 2 - gap;
    if (box) g.box(0, 0, zb + ht, L, W, h, 'cab');
    else if (!bare) {   // (its corner posts are rounded)
      g.box(0, 0, zb + ht, L, W, h, 'cab').only2d = true;
      const c = 0.045, k = c * 0.3;
      d.ext([0, 0, zb + ht], [0, 0, 1], h, [[-L / 2 + c, -W / 2], [xo, -W / 2], [xo, W / 2], [-L / 2 + c, W / 2], [-L / 2 + k, W / 2 - k], [-L / 2, W / 2 - c], [-L / 2, -W / 2 + c], [-L / 2 + k, -W / 2 + k]], 'cab', { u: [1, 0, 0] });
    }
    /* A door on face F, centred on u, w wide, from z0 up hd; its hinges on its left edge (hinge -1) or its
       right (+1). in: the share of its height a louvre panel fills from the bottom. */
    const door = (F, u, w, z0, hd, hinge, o = {}) => {
      F.box(d, u, z0 - 0.012, w + 0.024, hd + 0.024, 0, 0.006, 'steelw');   // the gap round the leaf
      const leaf = F.box(g, u, z0, w, hd, 0.004, 0.018, 'cab'); if (leaf) leaf.noPlan = 1;
      const nh = hd > 1.3 ? 3 : 2, ue = u + hinge * (w / 2 - 0.01), ul = u - hinge * (w / 2 - 0.09);
      for (let i = 0; i < nh; i++) {   // lift-off hinges: a barrel on two flaps
        const zh = z0 + hd * (0.1 + 0.8 * i / (nh - 1));
        F.up(d, ue + hinge * 0.012, zh - 0.045, 0.027, 0.09, 0.01, 'steelw');
        F.box(d, ue - hinge * 0.012, zh - 0.035, 0.07, 0.07, 0.018, 0.007, 'steelw');
      }
      const zl = z0 + clamp(1.05 - ht, hd * 0.3, hd * 0.6);   // a lift-and-turn handle and its key, at about 1.1 m
      F.box(d, ul, zl - 0.075, 0.06, 0.15, 0.022, 0.006, 'steelw');
      F.box(d, ul, zl - 0.045, 0.024, 0.09, 0.028, 0.016, 'galv');
      F.out(d, ul, zl + 0.045, 0.022, 0.012, 0.008, 'alu');
      if (o.in > 0 && hd * o.in > 0.25) {
        const lh = hd * o.in - 0.12, lz = z0 + 0.06, endF = Math.abs(F.n[0]) > 0.5;
        F.box(d, u, lz, w - 0.14, lh, 0.022, 0.004, 'fan');   // the opening behind the blades
        const [x, y] = F.at(u, 0, 0.034);
        louvres(g, endF ? 'y' : 'x', endF ? y : x, endF ? x : y, zb + lz, w - 0.16, lh);
      }
      if (o.sign && hd > 0.6) {
        const [x, y, z] = F.at(u, z0 + hd * 0.9, 0.024);
        const S = placard(g, [x, y, z], F.n, Math.min(0.3, w * 0.38), 0.075, 'access');
        F.box(d, u, z0 + hd * 0.9 - S.h / 2, S.w, S.h, 0.022, 0.002, 'sign');
        // and under it the warning that the set starts by itself
        if (hd > 1.0) {
          const A = placard(g, F.at(u, z0 + hd * 0.9 - S.h / 2 - 0.14, 0.024), F.n, Math.min(0.3, w * 0.38), 0.2, 'autostart');
          if (o.ear) placard(g, F.at(u, z0 + hd * 0.9 - S.h / 2 - 0.16 - A.h, 0.024), F.n, 0.15, 0.15, 'ear');   // and on ear defenders
        }
      }
    };
    // The emergency stop: a red mushroom in a yellow guard collar on a yellow plate, outside by the controller
    const estop = (F, u, z) => {
      F.box(d, u, z - 0.06, 0.12, 0.12, 0, 0.012, 'warn');
      F.out(d, u, z, 0.012, 0.03, 0.04, 'warn', 0.036);
      F.out(d, u, z, 0.03, 0.03, 0.016, 'indC');
      F.out(d, u, z, 0.06, 0.018, 0.028, 'indC', 0.03);
    };
    // The controller's door with its viewing window (FG Wilson, Cat)
    const ctrl = (F, u, w, z0, hd) => {
      door(F, u, w, z0, hd, -1);
      F.box(d, u + 0.02, z0 + hd * 0.3, w * 0.66, hd * 0.55, 0.022, 0.006, 'steelw');
      F.box(d, u + 0.02, z0 + hd * 0.33, w * 0.6, hd * 0.49, 0.028, 0.004, 'glass');
    };
    /* Where a load bank or a hired set plugs in: single-pole connectors under a hood, a row of five
       (three phases, neutral and earth) for each 400 A up to three rows, each capped in its phase's colour */
    const nSock = kva >= 100 ? Math.min(3, dgCables(kva)) : 0, sockH = nSock * 0.13 + 0.05;
    const sockets = (F, u, z) => {
      F.box(d, u, z, 0.6, sockH, 0, 0.012, 'steelw');
      F.run(d, u, z + sockH, 0, 0.64, [[0, 0], [0.1, -0.05], [0.1, -0.042], [0, 0.012]], 'cab');
      for (let j = 0; j < nSock; j++) ['indC', 'warn', 'phB', 'rubber', 'indO'].forEach((m, i) => {
        const x = u + (i - 2) * 0.11, zz = z + 0.09 + j * 0.13;
        F.out(d, x, zz, 0.012, 0.03, 0.034, 'fan');
        F.out(d, x, zz, 0.042, 0.022, 0.028, m, 0.025);
      });
    };
    // Beside the controller: the maker's rating plate
    const ratings = (F, u, zp, pw) => placard(g, F.at(u, zp, 0.003), F.n, pw, pw * 0.7, 'np');
    const zf = zb + ht + 0.02;   // the level of the door swings in plan
    const rp = clamp(0.025 + 0.0032 * Math.sqrt(kva), 0.035, 0.16);   // exhaust pipe: about DN80 at 20 kVA, DN250 at 1000 kVA
    const hs = clamp(0.45 + kva / 800, 0.45, 1.1);                     // stack above the roof or silencer
    /* A stack up from zs: a flanged joint, and at the top a hinged rain flap with its counterweight, held a
       little open the way the exhaust holds it (it drops shut when the set stops). */
    const stack = (x, y, zs, len) => {
      g.cyl(x, y, zs, rp, len, 'steel');
      const fj = zs + len * 0.45, zt = zs + len, t = 0.5, hx = x - rp;
      d.rev([x, y, fj], [0, 0, 1], [[-0.016, rp], [-0.016, rp * 1.42], [0.002, rp * 1.42], [0.002, rp * 1.36], [0.006, rp * 1.36], [0.006, rp * 1.42], [0.022, rp * 1.42], [0.022, rp]], 'steelw', 20);   // two flanges on a gasket
      boltCircle(g, [x, y, fj + 0.022], rp * 1.25, 6, [0, 0, 1], 0.008);
      d.cyl(x, y, zt - 0.04, rp * 1.08, 0.04, 'steel');
      for (const s of [-1, 1]) d.box(hx - 0.01, y + s * rp * 0.55, zt - 0.05, 0.03, 0.01, 0.07, 'galv');   // hinge lugs
      const c = [hx + rp * Math.cos(t), y, zt + 0.01 + rp * Math.sin(t)], nrm = [-Math.sin(t), 0, Math.cos(t)];
      d.cylAx(c, c.map((v, i) => v + nrm[i] * 0.006), rp * 1.08, 'steel');
      const cw = [hx - 0.1 * Math.cos(t), y, zt + 0.01 - 0.1 * Math.sin(t)];
      d.cylAx([hx, y, zt + 0.01], cw, 0.008, 'steelw');   // counterweight arm
      d.sph(cw[0], cw[1], cw[2], 0.022, 'steelw');
    };

    // A silencer lying along the set from x0 to x1: a rolled shell, its dished ends on rolled seams
    const silencer = (x0, x1, y, z, rs) => {
      g.cylAx([x0, y, z], [x1, y, z], rs, 'steel').only2d = true;
      const l = x1 - x0, e = Math.min(0.12, l * 0.12), q = rs + 0.014;
      d.rev([x0, y, z], [1, 0, 0], [[0, 0], [0, rs * 0.55], [e - 0.02, rs * 0.97], [e - 0.012, q], [e + 0.012, q], [e + 0.02, rs], [l - e - 0.02, rs], [l - e - 0.012, q], [l - e + 0.012, q], [l - e + 0.02, rs * 0.97], [l, rs * 0.55], [l, 0]], 'steel', 28);
    };
    if (bare) openSet();
    else if (!box) {
      // Canopy: cambered roof with a drip rail, a radiator fill hatch, a lifting eye where the set is small
      Object.assign(g.box(0, 0, zb + z1, L + 0.06, W + 0.06, 0.04, 'cab'), { noPlan: 1, only2d: true });
      Object.assign(g.box(0, 0, zb + z1 + 0.04, L + 0.02, W * 0.55, 0.018, 'cab'), { noPlan: 1, only2d: true });
      { const b = W / 2 + 0.03, zr = y => 0.058 - 0.043 * (y / b) ** 2, pg = [[-b, -0.045], [-b + 0.012, -0.045], [-b + 0.012, 0], [b - 0.012, 0], [b - 0.012, -0.045], [b, -0.045]];
        for (let i = 0; i <= 8; i++) { const y = b * (1 - i / 4); pg.push([y, zr(y)]); }
        d.ext([-L / 2 - 0.03, 0, zb + z1], [1, 0, 0], L + 0.06, pg, 'cab', { u: [0, 1, 0] }); }   // one sheet, cambered, its edges turned down as a drip
      d.box(0, 0, zb + z1 - 0.06, L + 0.03, W + 0.03, 0.02, 'steelw');   // the seal under it
      d.box(0, 0, zb + ht, L + 0.012, W + 0.012, 0.03, 'rubber');      // seal on the tank
      const xh = L / 2 - Math.min(0.35, L * 0.1);
      d.box(xh, -W * 0.15, zb + z1 + 0.04, 0.3, 0.3, 0.015, 'steelw');
      d.box(xh, -W * 0.15, zb + z1 + 0.055, 0.27, 0.27, 0.01, 'cab');   // flush radiator fill cover
      const xl = -L * 0.05, zl = zb + z1 + 0.055, k = clamp(Math.cbrt(dgMass(P) / 2200), 0.8, 1.5);
      const eye = (x, y) => {   // a lifting lug, its plate as thick as the mass asks, on a pad bolted through to the beam inside
        d.box(x, y, zl - 0.02, 0.22 * k, 0.13 * k, 0.032, 'galv');
        bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [x + a * 0.09 * k, y + b * 0.045 * k, zl + 0.012])), [0, 0, 1], 0.012);
        d.ext([x, y - 0.0125 * k, zl + 0.012], [0, 1, 0], 0.025 * k, [[-0.08 * k, 0], [0.08 * k, 0], [0.045 * k, 0.09 * k], [0.02 * k, 0.115 * k], [-0.02 * k, 0.115 * k], [-0.045 * k, 0.09 * k]].map(([a, b]) => [-a, b]).reverse(), 'galv', { u: [-1, 0, 0], holes: [round(0.022 * k, 12, 0, 0.07 * k)] });
      };
      if (kva <= 700 && L <= 6) eye(xl, 0);   // single-point lift on the arch inside, over the centre of gravity
      else for (const f of [-1, 1]) for (const y of [-1, 1]) eye(xl + f * L * 0.27, y * W * 0.36);   // a long set on four, a spreader over it (Cummins)
      // Doors down both sides; those at the alternator end carry the intake louvres
      const dn = Math.max(1, Math.round(L / 1.6)), pitch = L / dn, dw = Math.min(1.0, pitch - 0.2);
      const z0 = ht + 0.07, hd = Math.max(0.3, h - 0.2);
      for (const F of [SM, SP]) for (let i = 0; i < dn; i++) {
        const x = -L / 2 + (i + 0.5) * pitch, hinge = i % 2 ? 1 : -1;
        door(F, ux(F, x), dw, z0, hd, F === SP ? -hinge : hinge, { in: x < -L / 2 + Math.max(1.0, L * 0.4) ? 0.62 : 0, sign: true, ear: i === dn - 1 });
        swing(g, 'x', F === SM ? -W / 2 : W / 2, 0, { a: x - dw / 2, b: x + dw / 2, side: F === SM ? -1 : 1, hinge: hinge < 0 ? 'a' : 'b' }, zf);
      }
      // Alternator end: an intake grille low, the controller's door over it and the emergency stop beside it
      const cw = Math.min(0.8, W * 0.55), ch = Math.min(0.75, h * 0.42), cz = H - 0.12 - ch;
      ctrl(EA, -0.04 * W, cw, cz, ch);
      estop(EA, Math.min(W / 2 - 0.09, cw / 2 - 0.04 * W + 0.12), cz + ch * 0.35);
      const pw = Math.min(0.18, W / 2 - 0.04 * W - cw / 2 - 0.08);
      if (pw >= 0.12) ratings(EA, -0.04 * W - cw / 2 - 0.03 - pw / 2, cz + ch * 0.6, pw);
      const sock = nSock && W > 0.9 && cz - 0.18 - ht - sockH > 0.35;
      if (sock) sockets(EA, 0, ht + 0.06);
      const gz = ht + 0.08 + (sock ? sockH + 0.03 : 0), gh = cz - 0.1 - gz;
      if (gh > 0.15) {
        const n = Math.max(2, Math.round(gh / 0.075));
        EA.box(g, 0, gz, W * 0.8, gh, 0, 0.022, 'steelw').noPlan = 1;
        EA.box(d, 0, gz + 0.03, W * 0.76, gh - 0.06, 0.022, 0.003, 'fan');
        for (let i = 0; i < n; i++) EA.box(d, 0, gz + (i + 0.36) * gh / n, W * 0.76, gh * 0.28 / n, 0.022, 0.022, 'galv');
      }
      /* Radiator end: the discharge louvre, and behind it the radiator's tubes and the engine's fan in
         its shroud, blowing out through them (the fan drawn in plan) */
      const rz = ht + 0.08, rh = h - 0.22, rw = W * 0.82, Rf = Math.min(0.4, W * 0.33, h * 0.4);
      Object.assign(ER.box(g, 0, rz - 0.03, rw + 0.06, rh + 0.06, 0, 0.012, 'steelw') || {}, { noPlan: 1, only2d: true });
      { const [x, y] = ER.at(0, 0, 0.03), k = g.p.length; louvres(g, 'y', y, x, zb + rz, rw, rh); g.p.slice(k).forEach(q => { q.only2d = true; }); }
      circle(g, L / 2 - 0.45, 0, zb + z1 + 0.1, Rf);
      const side = (W - rw) / 2, zr0 = zb + rz, zm = zr0 + rh / 2, xe = L / 2;
      for (const s of [-1, 1]) {
        d.box(xo + gap / 2, s * (W - side) / 2, zb + ht, gap, side, h, 'cab');
        d.box(xe + 0.006, s * (rw / 2 + 0.015), zr0 - 0.03, 0.012, 0.03, rh + 0.06, 'steelw');
      }
      d.box(xo + gap / 2, 0, zb + ht, gap, rw, rz - ht, 'cab');
      d.box(xo + gap / 2, 0, zr0 + rh, gap, rw, zb + z1 - zr0 - rh, 'cab');
      for (const z of [zr0 - 0.03, zr0 + rh]) d.box(xe + 0.006, 0, z, 0.012, rw, 0.03, 'steelw');
      d.box(xo + 0.003, 0, zr0, 0.006, rw, rh, 'rubber');
      // Louvre: thin blades on two mullions, open enough to see through
      const nb = Math.max(3, Math.round(rh / 0.095));
      for (let i = 0; i < nb; i++) d.box(xe - 0.006, 0, zr0 + (i + 0.5) * rh / nb - 0.006, 0.05, rw, 0.012, 'galv');
      for (const s of [-1, 1]) d.box(xe - 0.012, s * rw / 6, zr0, 0.02, 0.014, rh, 'galv');
      // Radiator: its tanks top and bottom and the tubes between
      const xc = xe - gap * 0.3, nt = Math.round(rw / 0.055);
      for (const z of [zr0, zr0 + rh - 0.05]) d.box(xc, 0, z, 0.06, rw, 0.05, 'fan');
      for (let i = 0; i <= nt; i++) d.box(xc, (i / nt - 0.5) * (rw - 0.02), zr0 + 0.05, 0.03, 0.008, rh - 0.1, 'steelw');
      // The fan: its shroud, the belt-driven shaft it runs on
      const xs = xo + gap * 0.36, R = Math.min(Rf, rh / 2 - 0.05, rw / 2 - 0.05) - TIP, w = Math.min(gap * 0.3, R * 0.4);
      if (R > 0.08) {
        g.rotor([xs, 0, zm], [-1, 0, 0], { r: R, rh: R * 0.24, n: R > 0.3 ? 7 : 6, w, ph: 0.3 }, 'galv');
        d.rev([xs - w * 0.6, 0, zm], [1, 0, 0], [[0, R + TIP + 0.004], [w * 1.2, R + TIP + 0.004], [w * 1.2, R + TIP], [0, R + TIP], [0, R + TIP + 0.004]], 'fan', 40);
        d.cylAx([xo, 0, zm], [xs - w / 2 - 0.004, 0, zm], R * 0.12, 'steelw');
        d.cylAx([xs - w / 2 - 0.03, 0, zm], [xs - w / 2 - 0.006, 0, zm], R * 0.22, 'steelw');
      }
      // The silencer is inside, over the engine: only the outlet comes up through the roof, in a flashing collar
      const xr = L / 2 - Math.min(0.9, L * 0.22), yr = W * 0.18, zr = zb + z1 + 0.04;
      d.cyl(xr, yr, zr, rp * 2.1, 0.05, 'cab', rp * 1.3);
      stack(xr, yr, zr, hs);
    } else {
      // Container: ISO corner posts, castings and rails; corrugated walls between the doors and louvres
      const zc = zb + ht, cp = 0.15;
      Object.assign(g.box(0, 0, zb + z1, L, W, 0.02, 'cab'), { noPlan: 1, only2d: true });
      { const n = Math.floor((L - 0.4) / 0.209), a = -n * 0.209 / 2, pg = [[-L / 2, 0], [L / 2, 0], [L / 2, 0.012]];   // the roof sheet, pressed across
        for (let i = n - 1; i >= 0; i--) { const x = a + i * 0.209; pg.push([x + 0.15, 0.012], [x + 0.13, 0.02], [x + 0.07, 0.02], [x + 0.05, 0.012]); }
        pg.push([-L / 2, 0.012]);
        d.ext([0, W / 2, zb + z1], [0, -1, 0], W, pg, 'cab', { u: [1, 0, 0] }); }
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        d.box(sx * (L / 2 - cp / 2), sy * (W / 2 - cp / 2), zc, cp + 0.01, cp + 0.01, h, 'cab');
        for (const z of [zc, zc + h - 0.118]) {
          d.box(sx * (L / 2 - 0.089), sy * (W / 2 - 0.081), z, 0.188, 0.172, 0.118, 'steelw');
          d.box(sx * (L / 2 + 0.006), sy * (W / 2 - 0.081), z + 0.03, 0.002, 0.065, 0.06, 'rubber');
          d.box(sx * (L / 2 - 0.089), sy * (W / 2 + 0.006), z + 0.03, 0.08, 0.002, 0.06, 'rubber');
        }
      }
      for (const z of [zc, zc + h - 0.1]) {
        for (const sy of [-1, 1]) d.box(0, sy * (W / 2 + 0.005), z, L - 0.36, 0.02, 0.1, 'cab');
        d.box(L / 2 + 0.005, 0, z, 0.02, W - 0.34, 0.1, 'cab');
      }
      // Side openings: a personnel door (two on a 40 ft), intake louvres along the alternator half
      const lw = Math.min(1.2, L * 0.3), pw = 0.9, ph = Math.min(2.0, h - 0.35), lz = 0.25, lh = Math.min(h - 0.6, 2.0);
      const doorsAt = (L > 9 ? [-L * 0.08, L * 0.3] : [L * 0.08]).filter(x => Math.abs(x) + pw / 2 < L / 2 - 0.3);
      const louvAt = [];
      for (let x = -L / 2 + 0.5 + lw / 2; x + lw / 2 < Math.min(-L / 2 + Math.max(lw + 0.6, L * 0.45), L / 2 - cp - 0.05); x += lw + 0.3) {
        if (!doorsAt.some(xd => x + lw / 2 > xd - pw / 2 - 0.15 && x - lw / 2 < xd + pw / 2 + 0.15)) louvAt.push(x);
      }
      for (const F of [SM, SP]) {
        const taken = [];
        for (const x of doorsAt) {
          door(F, ux(F, x), pw, ht + 0.1, ph, F === SM ? 1 : -1, { sign: true, ear: true });
          F.box(d, ux(F, x), ht + 0.1 + ph + 0.02, pw + 0.1, 0.03, 0, 0.06, 'cab');   // rain hood over it
          swing(g, 'x', F === SM ? -W / 2 : W / 2, 0, { a: x - pw / 2, b: x + pw / 2, side: F === SM ? -1 : 1, hinge: 'b' }, zf);
          taken.push([x - pw / 2 - 0.1, x + pw / 2 + 0.1]);
        }
        for (const x of louvAt) {
          const u = ux(F, x);
          F.box(g, u, ht + lz, lw + 0.08, lh + 0.08, 0, 0.015, 'steelw').noPlan = 1;
          F.box(d, u, ht + lz + 0.04, lw, lh, 0.015, 0.003, 'fan');
          const [xx, yy] = F.at(u, 0, 0.03);
          louvres(g, 'x', xx, yy, zb + ht + lz + 0.04, lw, lh);
          F.box(d, u, ht + lz + lh + 0.08, lw + 0.16, 0.04, 0, 0.1, 'cab');   // weather hood
          taken.push([x - lw / 2 - 0.05, x + lw / 2 + 0.05]);
        }
        if (F === SM && doorsAt.length) {   // the controller, reached from outside beside the first door, and the emergency stop
          const cwc = 0.6, xa = doorsAt[0] + pw / 2 + 0.15, xcc = xa + cwc / 2, chc = Math.min(0.8, h - 1.3);
          if (xcc + cwc / 2 + 0.3 < L / 2 - cp && chc > 0.3) {
            ctrl(F, xcc, cwc, ht + 1.0, chc);
            estop(F, xcc + cwc / 2 + 0.15, ht + 1.25);
            if (h >= 1.9) ratings(F, ux(F, xcc + cwc / 2 + 0.15), ht + 1.55, 0.15);
            taken.push([xa - 0.05, xcc + cwc / 2 + 0.25]);
          } else if (xa + 0.12 < L / 2 - cp) { estop(F, xa + 0.06, ht + 1.2); taken.push([xa - 0.05, xa + 0.15]); }
        }
        if (F === SP && doorsAt.length && nSock) {   // the plug-in point on the other side, beside its first door
          const xa = doorsAt[0] + pw / 2 + 0.45;
          if (xa + 0.4 < L / 2 - cp && !doorsAt.some(x => Math.abs(x - xa) < pw / 2 + 0.36)) { sockets(F, ux(F, xa), ht + 0.75); taken.push([xa - 0.36, xa + 0.36]); }
        }
        // Trapezoidal corrugation at the ISO 278 mm pitch, between the posts and round the openings
        let a = -L / 2 + cp;
        for (const [b, e] of [...taken.sort((p, q) => p[0] - q[0]), [L / 2 - cp, 0]]) { corrugated(d, F, Math.min(ux(F, a), ux(F, b)), Math.max(ux(F, a), ux(F, b)), ht + 0.1, h - 0.2); a = Math.max(a, e); }
      }
      corrugated(d, ER, -W / 2 + cp, W / 2 - cp, ht + 0.1, h - 0.2);
      // Alternator end: ISO cargo doors, four locking bars with their cam keepers and handles
      const wl = (W - 2 * cp) / 2, dz0 = ht + 0.1, dh = h - 0.2;
      for (const s of [-1, 1]) {
        const uc = s * wl / 2;
        const leaf = EA.box(g, uc, dz0, wl - 0.02, dh, 0, 0.02, 'cab'); if (leaf) leaf.noPlan = 1;
        corrugated(d, EA, uc - wl / 2 + 0.06, uc + wl / 2 - 0.06, dz0 + 0.1, dh - 0.2, 0.02, 0.25, 0.025);
        for (const f of [0.08, 0.36, 0.64, 0.92]) EA.box(d, s * (wl - 0.02), dz0 + dh * f - 0.05, 0.05, 0.1, 0.02, 0.03, 'steelw');   // hinges
        for (const f of [0.25, 0.75]) {
          const u = uc + s * (f - 0.5) * wl * 0.8;
          EA.up(d, u, dz0 - 0.02, 0.06, dh + 0.04, 0.014, 'galv');
          for (const z of [dz0 + 0.01, dz0 + dh - 0.03]) EA.box(d, u, z, 0.06, 0.04, 0.04, 0.03, 'steelw');
          EA.box(d, u + s * 0.08, dz0 + Math.min(1.1, dh * 0.45), 0.16, 0.03, 0.06, 0.025, 'galv');
        }
      }
      swing(g, 'y', -L / 2, 0, { a: -wl, b: wl, leaves: 2, side: -1 }, zf);
      // Roof: the radiator lies under a hood at the radiator end and blows up through it
      const Lr = Math.min(3.0, L * 0.3), hr = Math.min(0.6, h * 0.2), xrh = L / 2 - 0.25 - Lr / 2, zr = zb + z1 + 0.02;
      const wh = W - 0.3, tw = 0.04;
      g.box(xrh, 0, zr, Lr, wh, hr, 'cab').only2d = true;
      for (const s of [-1, 1]) {
        d.box(xrh, s * (wh - tw) / 2, zr, Lr, tw, hr, 'cab');
        d.box(xrh + s * (Lr - tw) / 2, 0, zr, tw, wh - 2 * tw, hr, 'cab');
      }
      // Open at the top under a grille of flat bars: the radiator core lying in the hood, the electric fans over it
      const Rc = Math.max(0.1, Math.min(0.9, (W - 0.5) / 2, Lr / 2 - 0.05)), nf = Lr > 2.4 ? 2 : 1, xs = Array.from({ length: nf }, (_, i) => xrh + (i - (nf - 1) / 2) * Lr / nf);
      circle(g, xrh, 0, zr + hr + 0.05, Rc);
      d.box(xrh, 0, zr, Lr - 2 * tw, wh - 2 * tw, hr * 0.3, 'fan');
      for (let i = 0, n = Math.round(Lr / 0.12); i < n; i++) d.box(xrh - Lr / 2 + (i + 0.5) * Lr / n, 0, zr + hr * 0.3, 0.012, wh - 0.1, 0.02, 'steelw');
      for (let i = 0, n = Math.max(3, Math.round((Lr - 0.1) / 0.13)); i < n; i++) d.box(xrh - (Lr - 0.1) / 2 + (i + 0.5) * (Lr - 0.1) / n, 0, zr + hr - 0.012, 0.012, wh - 2 * tw, 0.03, 'galv');
      for (const s of [-1, 0, 1]) d.box(xrh, s * wh / 4, zr + hr - 0.02, Lr - 2 * tw, 0.012, 0.012, 'galv');
      const R = Math.min(Rc, Lr / nf / 2 - 0.1) - TIP, w = Math.min(hr * 0.3, R * 0.35), zf2 = zr + hr * 0.66;
      if (R > 0.08) xs.forEach((x, i) => {
        g.rotor([x, 0, zf2], [0, 0, -1], { r: R, rh: R * 0.2, n: 7, w, ph: i }, 'galv');
        d.rev([x, 0, zf2 - w * 0.6], [0, 0, 1], [[-0.02, R + TIP + 0.03], [0, R + TIP], [w * 1.2, R + TIP], [w * 1.2, R + TIP + 0.02], [0, R + TIP + 0.02], [-0.02, R + TIP + 0.03]], 'fan', 44);
        d.cyl(x, 0, zr + hr * 0.3, R * 0.17, zf2 - w / 2 - 0.006 - zr - hr * 0.3, 'steelw');              // motor
        d.box(x, 0, zr + hr * 0.34, 0.05, wh - 2 * tw, hr * 0.09, 'steelw');                             // on its beam
      });
      // Silencers on saddles on the roof (two above 1800 kVA, one for each bank of a V engine), the stack at their radiator end
      const ns = kva > 1800 ? 2 : 1, rs = Math.min(rp * 2.3, W * 0.2), x1 = xrh - Lr / 2 - 0.25;
      const Ls = Math.min(3.2, Math.max(1.0, L * 0.28), x1 + L / 2 - 0.2), x0 = x1 - Ls;
      for (let k = 0; k < ns; k++) {
        const y = ns > 1 ? (k ? 1 : -1) * W * 0.22 : 0, zs = zr + 0.12 + rs, xo = x1 - rp - 0.05;
        if (Ls < 0.5) { stack(x1, y, zr, hs + rs); continue; }
        silencer(x0, x1, y, zs, rs);
        for (const f of [0.18, 0.82]) {
          const x = x0 + f * Ls;
          d.box(x, y, zr, 0.12, rs * 1.6, 0.12 + rs * 0.6, 'galv');
          d.cylAx([x - 0.03, y, zs], [x + 0.03, y, zs], rs + 0.008, 'steelw');
        }
        g.cylAx([x0 + Math.min(0.25, Ls * 0.2), y, zr], [x0 + Math.min(0.25, Ls * 0.2), y, zs - rs * 0.6], rp * 0.9, 'steel');   // from the engine up into it
        g.cyl(xo, y, zs, rp, rs * 0.7, 'steel');
        stack(xo, y, zs + rs * 0.7, hs);
      }
    }
    const bulk = dgBulk(P);
    return { prims: g.p, term: {}, foot: { x: bL / 2, y: bW / 2, ...(bulk ? bulkTank(bulk) : {}) } };

    /* The set without an enclosure, the air going +x: the alternator with its breaker and control tower,
       the flywheel housing, the engine, its fan and the radiator, on two rails over the tank, standing
       on rubber. Everything but the radiator and the tower keeps its natural size (dgEngine) unless the
       frame is too short, narrow or low for it. */
    function openSet() {
      const E = dgEngine(kva), zt = zb + ht, xr = L / 2 - 0.04;
      const Da0 = 0.095 * Math.cbrt(kva), La0 = 1.65 * Da0, bell0 = 1.1 * E.bore, air = dgAir(kva) / 5;   // the core's face at 5 m/s
      const rw = Math.min(W * 0.95, Math.sqrt(air)), rh = clamp(air / rw, 0.3, h - 0.1), zr0 = zt + 0.08, R0 = Math.min(rw, rh) / 2 * 0.92, Lr = 0.2 + R0 * 0.3;
      const low = Math.max(0.1 + 2.8 * E.bore, Da0 / 2 + 0.12);
      const k = Math.min(1, (L - 0.12 - Lr) / (E.len + bell0 + La0), (h - 0.06) / (low + 5.4 * E.bore), W * 0.96 / ((E.vee ? 7.4 : 5) * E.bore));
      const B = E.bore * k, Le = E.len * k, bell = bell0 * k, Da = Da0 * k, La = La0 * k, zc = zt + low * k;
      const xf = xr - Lr, xb = xf - Le, xa1 = xb - bell, xa0 = xa1 - La, yr = Math.min(W / 2 - 0.05, Math.max(Da * 0.42, B * 1.75));
      const top = zc + (E.vee ? 4.7 : 5.2) * B;
      // For the drawings: engine, alternator and radiator as plain bodies
      const flat = q => { q.only2d = true; return q; };
      flat(g.box((xf + xb) / 2, 0, zc - 2.6 * B, Le, (E.vee ? 6.6 : 3.4) * B, top - zc + 2.6 * B, 'cab'));
      flat(g.cylAx([xa0, 0, zc], [xb, 0, zc], Da / 2, 'cab'));
      flat(g.box(xr - 0.07, 0, zr0 - 0.04, 0.14, rw + 0.08, rh + 0.1, 'cab'));

      // Rails on the tank, and the feet on their rubber mounts
      const zf = zt + 0.07;
      for (const s of [-1, 1]) steel(d, [-L / 2 + 0.06, s * yr - s * 0.02, zt + 0.035], [xr - 0.02, s * yr - s * 0.02, zt + 0.035], rhs(0.07, 0.05, 0.005), [0, 0, 1], 'steelw');
      const foot = (x, y, za) => {   // a rubber mount and the bracket out to it from the machine's side
        const s = Math.sign(y), wi = Math.max(0.03, Math.abs(y) - B * 1.1);
        d.cyl(x, y, zf, 0.034, 0.035, 'rubber', 0.028);
        d.box(x, y, zf + 0.035, 0.1, 0.09, 0.012, 'paintd');
        d.ext([x - 0.006, y + s * 0.045, zf + 0.047], [1, 0, 0], 0.012, [[0, 0], [wi + 0.045, 0], [wi + 0.045, Math.max(0.05, za - zf - 0.047)], [wi, Math.max(0.05, za - zf - 0.047)]], 'paintd', { u: [0, -s, 0] });
        return [x, y, zf + 0.047];
      };
      const nuts = [];
      for (const s of [-1, 1]) for (const [x, za] of [[xf - Le * 0.14, zc - B * 0.6], [xa1 - La * 0.18, zc - Da * 0.22], [xa1 - La * 0.8, zc - Da * 0.22]]) nuts.push(foot(x, s * yr, za));
      bolts(g, nuts, [0, 0, 1], 0.012);

      // Alternator: a ribbed barrel, its end bracket and the air inlet at the free end, the terminal box on top
      const Ra = Da / 2, rib = [[0, Ra * 0.3], [0, Ra * 0.62], [La * 0.06, Ra * 0.9], [La * 0.14, Ra * 0.93]];
      for (let i = 0; i < 5; i++) { const z = La * (0.2 + i * 0.13); rib.push([z, Ra * 0.95], [z, Ra], [z + La * 0.03, Ra], [z + La * 0.03, Ra * 0.95]); }
      d.rev([xa0, 0, zc], [1, 0, 0], [...rib, [La * 0.9, Ra * 0.95], [La, Ra * 0.98], [La, 0]], 'tank', 28);
      d.rev([xa0 - 0.02, 0, zc], [1, 0, 0], [[0, 0], [0, Ra * 0.32], [0.05, Ra * 0.62], [La * 0.05, Ra * 0.8], [La * 0.05, 0]], 'fan', 24);
      const tbH = Da * 0.42, tbL = La * 0.62, tbW = Da * 0.86;
      d.box(xa0 + La * 0.52, 0, zc + Ra * 0.82, tbL, tbW, tbH + Ra * 0.16, 'tank');
      d.box(xa0 + La * 0.52, 0, zc + Ra * 0.98 + tbH, tbL + 0.02, tbW + 0.02, 0.012, 'steelw');
      // Flywheel housing: bolted up all round between the two
      const Rb = Math.max(2.2 * B, Ra * 0.9);
      d.rev([xa1, 0, zc], [1, 0, 0], [[0, 0], [0, Ra * 1.02], [bell * 0.18, Ra * 1.02], [bell * 0.18, Ra * 0.92], [bell * 0.72, Rb * 0.94], [bell * 0.72, Rb * 1.03], [bell, Rb * 1.03], [bell, 0]], 'paintd', 28);
      boltCircle(g, [xa1 + bell * 0.18, 0, zc], Ra * 0.97, 12, [1, 0, 0], 0.009);

      // Engine: sump, crankcase, heads and rocker covers, one for each cylinder on a big one
      const along = (x0, len, pg, m) => d.ext([x0, 0, zc], [1, 0, 0], len, pg, m, { u: [0, 1, 0] });   // an outline across the engine, about the crank
      const S = pg => pg.map(([y, z]) => [y * B, z * B]);
      const nb = E.vee ? E.n / 2 : E.n, x0c = xb + 0.5 * B, pc = (Le - 1.2 * B) / nb, sep = E.bore >= 0.13;
      along(xb + 0.15 * B, Le - 0.45 * B, S([[-1.15, -2.5], [1.15, -2.5], [1.4, -2.1], [1.4, -1.1], [-1.4, -1.1], [-1.4, -2.1]]), 'fan');
      if (E.vee) {
        along(xb, Le, S([[-1.5, -1.1], [1.5, -1.1], [1.7, 0.4], [3.1, 2.1], [2.0, 3.1], [0.55, 1.9], [-0.55, 1.9], [-2.0, 3.1], [-3.1, 2.1], [-1.7, 0.4]]), 'paintd');
        const c = Math.SQRT1_2;
        for (const s of [-1, 1]) for (let i = 0; i < nb; i++) {   // a head and its cover square to each bank
          d.ext([x0c + (i + 0.5) * pc, s * 2.5 * B, zc + 2.55 * B], [0, s * c, c], 0.62 * B, rrect(pc * 0.94, 1.5 * B, 0.12 * B, 2), 'paintd', { u: [1, 0, 0] });
          d.ext([x0c + (i + 0.5) * pc, s * (2.5 + 0.62 * c) * B, zc + (2.55 + 0.62 * c) * B], [0, s * c, c], 0.62 * B, rrect(pc * 0.8, 1.3 * B, 0.2 * B, 3), 'steel', { u: [1, 0, 0] });
        }
        d.ext([x0c, 0, zc + 3.05 * B], [1, 0, 0], nb * pc, rrect(1.1 * B, 0.75 * B, 0.2 * B, 3), 'steel', { u: [0, 1, 0] });   // charge air box down the vee
        for (const s of [-1, 1]) d.box(x0c + nb * pc / 2, s * 0.35 * B, zc + 1.8 * B, nb * pc * 0.9, 0.3 * B, 1.0 * B, 'paintd');
      } else {
        along(xb, Le, S([[-1.45, -1.1], [1.45, -1.1], [1.45, 0.5], [1.15, 0.9], [1.15, 3.2], [-1.15, 3.2], [-1.15, 0.9], [-1.45, 0.5]]), 'paintd');
        along(xb + 0.2 * B, Le - 0.5 * B, S([[-1.2, 3.2], [1.2, 3.2], [1.2, 4.1], [-1.2, 4.1]]), 'paintd');
        const cover = S([[-0.95, 4.1], [0.95, 4.1], [0.95, 4.75], [0.7, 5.1], [-0.7, 5.1], [-0.95, 4.75]]);
        if (sep) for (let i = 0; i < nb; i++) along(x0c + (i + 0.04) * pc, pc * 0.92, cover, 'steel'); else along(x0c, nb * pc, cover, 'steel');
        d.ext([x0c, 1.55 * B, zc + 3.6 * B], [1, 0, 0], nb * pc, rrect(0.75 * B, 0.7 * B, 0.2 * B, 3), 'steel', { u: [0, 1, 0] });   // the inlet manifold, on the +y side
      }
      // Exhaust: a port for each cylinder into the manifold, the turbocharger at its end and the pipe up through a bellows
      const ns = kva > 1800 ? 2 : 1, banks = E.vee ? [-1, 1] : [-1], xt = x0c + nb * pc * 0.62, ym = E.vee ? 3.55 : 1.95, zm = E.vee ? 2.0 : 3.75, rm = Math.max(0.025, 0.32 * B), rt = 0.72 * B;
      for (const s of banks) {
        for (let i = 0; i < nb; i++) { const x = x0c + (i + 0.5) * pc; d.cylAx([x, s * (E.vee ? 2.7 : 1.15) * B, zc + (E.vee ? 2.35 : 3.75) * B], [x, s * ym * B, zc + zm * B], rm * 0.75, 'coil'); }
        d.cylAx([x0c, s * ym * B, zc + zm * B], [x0c + nb * pc, s * ym * B, zc + zm * B], rm, 'coil');
      }
      const zs = zb + H + 0.16, rs = Math.min(rp * 2.2, W * (ns > 1 ? 0.2 : 0.3)), xs1 = Math.min(xf - 0.02, xr - 0.25), xs0 = Math.max(xa0 + La * 0.2, xs1 - Math.max(0.8, 7 * rs)), zq = zs + rs, xi = Math.min(xs1 - 0.2, Math.max(xs0 + 0.15, xt));
      const side = ns > 1 ? [-1, 1] : [-1], pr = rp * 0.92;
      for (const s of banks) {   // (a vee's two banks join under one bellows where there is one silencer)
        const one = side.includes(s), yt = s * (ym + 0.75) * B * (E.vee ? 0.72 : 1), ztb = zc + (E.vee ? 5.3 : 4.7) * B, ys = ns > 1 ? s * W * 0.22 : 0, pt = banks.length > ns ? pr * 0.75 : pr;
        d.tube([[xt, s * ym * B, zc + zm * B], [xt, (s * ym * B + yt) / 2, (zc + zm * B + ztb) / 2], [xt, yt, ztb]], rm, 'coil');
        d.rev([xt - rt * 0.9, yt, ztb], [1, 0, 0], [[0, rt * 0.45], [0, rt * 0.7], [rt * 0.35, rt], [rt * 0.7, rt * 0.75], [rt * 0.85, rt * 0.5], [rt * 1.1, rt * 0.5], [rt * 1.2, rt * 0.8], [rt * 1.6, rt * 0.95], [rt * 1.85, rt * 0.6], [rt * 1.85, 0]], 'coil', 22);
        const zq0 = Math.min(ztb + rt, zs - 0.12), zb0 = zq0 + (zs - zq0) * 0.3, zb1 = zq0 + (zs - zq0) * 0.7, nw = 6, bel = [[0, pr]];
        for (let i = 0; i < nw; i++) bel.push([(zb1 - zb0) * (i + 0.25) / nw, pr], [(zb1 - zb0) * (i + 0.5) / nw, pr * 1.18], [(zb1 - zb0) * (i + 0.75) / nw, pr]);
        d.tube([[xt, yt, ztb + rt * 0.3], [xt, yt, zq0 + 0.02], [xi, ys, zb0]], pt, 'steel');
        if (!one) continue;
        d.rev([xi, ys, zb0 - 0.01], [0, 0, 1], bel, 'galv', 20);
        d.cyl(xi, ys, zb1 - 0.01, pr, zq - rs * 0.8 - zb1, 'steel');
        flat(g.cyl(xi, ys, top, pr, zq - rs * 0.9 - top, 'steel'));
        silencer(xs0, xs1, ys, zq, rs);
        const xo = xs1 - rp - Math.min(0.12, (xs1 - xs0) * 0.12) - 0.02;
        g.cyl(xo, ys, zq, rp, rs * 0.75, 'steel');
        stack(xo, ys, zq + rs * 0.75, hs * 0.6);
      }
      // The silencer's own steel: two portals off the tank's edge
      const yl = W / 2 - 0.03, u50 = rhs(0.05, 0.05, 0.004);
      for (const x of [xs0 + (xs1 - xs0) * 0.2, xs0 + (xs1 - xs0) * 0.78]) {
        for (const s of [-1, 1]) steel(d, [x, s * yl, zt], [x, s * yl, zs - 0.05], u50, [0, 1, 0], 'steelw');
        steel(d, [x, -yl - 0.025, zs - 0.025], [x, yl + 0.025, zs - 0.025], u50, [0, 0, 1], 'steelw');
        for (const s of [-1, 1]) flat(g.box(x, s * yl, zt, 0.05, 0.05, zs - 0.05 - zt, 'steel'));
        flat(g.box(x, 0, zs - 0.05, 0.05, 2 * yl + 0.05, 0.05, 'steel')); flat(g.box(x, 0, zs, 0.06, rs * 1.3 + (ns > 1 ? W * 0.44 : 0), rs * 0.4, 'steel'));
        for (const s of side) { const ys = ns > 1 ? s * W * 0.22 : 0; d.box(x, ys, zs, 0.06, rs * 1.3, rs * 0.4, 'galv'); d.cylAx([x - 0.025, ys, zq], [x + 0.025, ys, zq], rs + 0.006, 'galv'); }
      }
      // Air cleaner over the flywheel end, its hose to the turbocharger
      const ra = clamp(0.75 * B * Math.cbrt(E.litres / 7) / (E.vee ? 1.5 : 1), 0.06, 0.22), la = ra * 2.6;
      for (const s of E.vee ? [-1, 1] : [1]) {
        const xc = xb + 0.1 * B, yc = s * (E.vee ? 1.5 : 0.5) * B, za = top + ra + 0.03;
        d.rev([xc - la / 2, yc, za], [1, 0, 0], [[0, 0], [0, ra * 0.9], [0.01, ra], [la * 0.86, ra], [la * 0.88, ra * 1.05], [la * 0.92, ra * 1.05], [la * 0.93, ra * 0.92], [la, ra * 0.45], [la, 0]], 'rubber', 22);
        d.box(xc, yc, top - 0.02, 0.04, ra * 1.2, 0.09, 'steelw');
        const yt = E.vee ? s * (ym + 0.75) * B * 0.72 : -(ym + 0.75) * B;
        d.tube([[xc + la * 0.45, yc, za], [xc + la * 0.75, yc, za], [xt - rt * 1.6, (yc + yt) / 2, za - ra * 0.2], [xt - rt * 1.5, yt, zc + (E.vee ? 5.3 : 4.7) * B], [xt - rt * 0.85, yt, zc + (E.vee ? 5.3 : 4.7) * B]], ra * 0.42, 'rubber');
      }
      // Oil and fuel filters, starter, charging alternator, the lifting eyes and the crank pulley
      const nof = E.litres < 5 ? 1 : E.litres < 20 ? 2 : 4, yb = (E.vee ? 1.9 : 1.75) * B, rf = 0.05 * Math.cbrt(E.litres / 7);
      for (let i = 0; i < nof; i++) { const x = xf - Le * 0.32 - i * rf * 2.3; d.cyl(x, yb, zc - 1.5 * B, rf, 1.7 * B, 'warn'); d.box(x, yb * 0.88, zc + 0.2 * B, rf * 2, yb * 0.5, 0.3 * B, 'paintd'); }
      for (let i = 0; i < (E.litres > 20 ? 2 : 1); i++) { const x = xb + Le * 0.42 - i * rf * 2.4; d.cyl(x, yb, zc + 0.4 * B, rf * 0.8, 1.2 * B, 'sign'); d.box(x, yb * 0.82, zc + 1.6 * B, rf * 1.7, yb * 0.56, 0.25 * B, 'paintd'); }
      d.cylAx([xa1 + bell, -yb, zc - 0.9 * B], [xa1 + bell + 2.6 * B, -yb, zc - 0.9 * B], 0.5 * B, 'steelw');
      d.cylAx([xa1 + bell, -yb, zc - 0.15 * B], [xa1 + bell + 1.5 * B, -yb, zc - 0.15 * B], 0.26 * B, 'steelw');
      d.cylAx([xf - 1.5 * B, -yb, zc + 1.6 * B], [xf - 0.15 * B, -yb, zc + 1.6 * B], 0.55 * B, 'galv');
      d.box(xf - 0.8 * B, -yb * 0.8, zc + 1.2 * B, 0.3 * B, yb * 0.5, 0.25 * B, 'steelw');
      for (const x of [xb + 0.35 * B, xf - 0.45 * B]) { const S1 = lug(0.6 * B, 0.8 * B, 0.2 * B); d.ext([x, 0.006, E.vee ? zc + 3.2 * B : top - 0.5 * B], [0, -1, 0], 0.012, S1.pg, 'warn', { u: [0, 0, 1], holes: S1.holes }); }

      // Radiator: core, tanks, frame and a guard over its outlet, the fan behind in its shroud
      const zm2 = zr0 + rh / 2, w = Math.min(0.12, R0 * 0.35), Rn = R0 - TIP, xc = xr - 0.08, xs = xc - 0.1 - w / 2;
      d.ext([xc - 0.05, 0, zm2], [1, 0, 0], 0.13, rrect(rw + 0.07, rh + 0.07, 0.01, 1), 'steelw', { u: [0, 1, 0], holes: [rrect(rw, rh, 0.004, 1)] });
      d.box(xc, 0, zr0, 0.07, rw, rh, 'fan');
      for (let i = 0, n = Math.round(rw / 0.06); i < n; i++) d.box(xc + 0.037, ((i + 0.5) / n - 0.5) * rw, zr0, 0.006, 0.012, rh, 'steelw');
      for (let i = 0, n = Math.max(4, Math.round(rh / 0.11)); i < n; i++) d.box(xr - 0.004, 0, zr0 + (i + 0.5) * rh / n - 0.004, 0.006, rw + 0.05, 0.008, 'galv');
      d.ext([xc - 0.06, 0, zr0 + rh + 0.03], [1, 0, 0], 0.14, rrect(rw * 0.94, 0.07, 0.02, 3), 'steelw', { u: [0, 1, 0] });   // header tank
      d.cyl(xc, rw * 0.25, zr0 + rh + 0.06, 0.028, 0.03, 'galv');
      for (const s of [-1, 1]) d.box(xc, s * (rw / 2 + 0.01), zt, 0.12, 0.05, zr0 - zt, 'steelw');
      g.rotor([xs, 0, zm2], [-1, 0, 0], { r: Rn, rh: Rn * 0.24, n: Rn > 0.3 ? 7 : 6, w, ph: 0.3 }, 'galv');
      d.rev([xs - w * 0.6, 0, zm2], [1, 0, 0], [[0, Rn + TIP + 0.004], [w * 1.1, Rn + TIP + 0.004], [w * 1.1, Rn + TIP], [0, Rn + TIP], [0, Rn + TIP + 0.004]], 'fan', 36);
      d.ext([xs + w * 0.55, 0, zm2], [1, 0, 0], xc - 0.05 - xs - w * 0.55, rrect(rw, rh, 0.004, 1), 'fan', { u: [0, 1, 0], holes: [round(Rn + TIP, 28)] });
      const xg = xs - w / 2 - 0.035, hub = Rn * 0.24;   // the guard over its back, the shaft through it
      for (let i = 1; i <= 5; i++) d.ringAx([xg, 0, zm2], [1, 0, 0], hub + (Rn + 0.02 - hub) * i / 5, 0.0035, 'warn', [3, 26]);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, p = r => [xg, r * Math.cos(a), zm2 + r * Math.sin(a)]; d.cylAx(p(hub), p(Rn + 0.02), 0.004, 'warn'); }
      for (const a of [0.8, 2.35, 3.93, 5.5]) { const p = x => [x, (Rn + 0.02) * Math.cos(a), zm2 + (Rn + 0.02) * Math.sin(a)]; d.cylAx(p(xg), p(xs + w * 0.56), 0.006, 'warn'); }
      d.cylAx([xf - 0.1 * B, 0, zm2], [xs - w / 2 - 0.004, 0, zm2], hub * 0.5, 'steelw');
      d.box(xf - 0.12 * B, 0, Math.min(zm2, zc) - 0.55 * B, 0.2 * B, 0.9 * B, Math.abs(zm2 - zc) + 1.1 * B, 'steelw');   // belts and their cover, crank to fan
      /* Hoses, clear of the fan: the top one up behind its guard and over the shroud to the header tank,
         the bottom one from the core's low corner back under the blades to the pump */
      const rk = 0.024 + 0.02 * Math.min(1, kva / 1000), yk = Math.min(rw * 0.32, B * 2.2), zk = zr0 + rh + 0.03, xh = Math.min(xf - 0.3 * B, xg - rk - 0.01), yc = rw / 2 - rk, zl = zr0 + rk + 0.02;
      d.tube([[xh, 0.5 * B, zc + 3.4 * B], [xh, yk, Math.max(zc + 3.9 * B, zk - 0.25)], [xh, yk, zk]], rk, 'rubber');
      d.tube([[xh, yk, zk], [xc - 0.05, yk, zk]], rk, 'rubber');
      d.tube([[xh, yb * 0.6, zc - 0.4 * B], [xh, yb * 1.1, zc - 0.6 * B], [xh, yc, zl]], rk, 'rubber');
      d.tube([[xh, yc, zl], [xc - 0.05, yc, zl]], rk, 'rubber');
      for (const [y, z] of [[yk, zk], [yc, zl]]) { d.sph(xh, y, z, rk, 'rubber'); d.cylAx([xc - 0.1, y, z], [xc - 0.085, y, z], rk + 0.004, 'galv'); }

      /* The control tower at the free end: the breaker's box low, the controller over it with its screen
         facing out, the emergency stop and the plate beside it; the alternator's cables run up to the breaker */
      const cw = clamp(0.42 + dgAmps(kva) / 5000, 0.42, W - 0.1), cd = clamp(0.16 + dgAmps(kva) / 12000, 0.16, 0.4), xc0 = -L / 2 + 0.05, zbk = zt + Math.min(h * 0.3, 0.55), hb = clamp(0.32 + dgAmps(kva) / 6000, 0.3, h * 0.36), hc = Math.min(0.42, zb + H - zbk - hb - 0.02), zcc = zb + H - hc;
      const EC = faceOf([xc0, 0, zb], [-1, 0, 0]);
      for (const s of [-1, 1]) steel(d, [xc0 + cd * 0.6, s * (cw / 2 - 0.03), zt], [xc0 + cd * 0.6, s * (cw / 2 - 0.03), zcc], rhs(0.05, 0.05, 0.004), [1, 0, 0], 'steelw');
      for (const s of [-1, 1]) flat(g.box(xc0 + cd * 0.6, s * (cw / 2 - 0.03), zt, 0.05, 0.05, zcc - zt, 'steel'));
      g.box(xc0 + cd / 2, 0, zbk, cd, cw, hb, 'cab'); g.box(xc0 + cd * 0.45, 0, zcc, cd * 0.9, cw, hc, 'cab');
      EC.box(d, 0, zbk - zb + 0.02, cw - 0.04, hb - 0.04, 0, 0.012, 'cab');
      EC.box(d, 0, zbk - zb + hb * 0.32, 0.11 + cw * 0.12, hb * 0.42, 0.012, 0.006, 'fan');   // the breaker's front, its handle through the door
      EC.box(d, 0, zbk - zb + hb * 0.5, 0.03, hb * 0.16, 0.018, 0.035, 'steelw');
      EC.box(d, 0, zcc - zb + 0.015, cw - 0.03, hc - 0.03, 0, 0.012, 'paint');
      EC.box(d, -cw * 0.14, zcc - zb + hc * 0.42, cw * 0.5, hc * 0.42, 0.012, 0.012, 'fan');   // controller: screen, keys and its lamps
      EC.box(d, -cw * 0.14, zcc - zb + hc * 0.56, cw * 0.3, hc * 0.22, 0.024, 0.002, 'glass');
      for (let i = 0; i < 4; i++) EC.box(d, -cw * 0.14 + (i - 1.5) * cw * 0.1, zcc - zb + hc * 0.46, cw * 0.06, hc * 0.055, 0.024, 0.004, i === 0 ? 'indC' : i === 3 ? 'indO' : 'galv');
      estop(EC, cw * 0.3, zcc - zb + hc * 0.62);
      ratings(EC, -cw * 0.28, zcc - zb + hc * 0.2, Math.min(0.15, cw * 0.36));
      placard(g, EC.at(cw * 0.22, zcc - zb + hc * 0.22, 0.014), EC.n, Math.min(0.2, cw * 0.4), 0.12, 'autostart');
      const nk = dgCables(kva), rc = 0.011 + 0.012 * Math.sqrt(Math.min(1, dgAmps(kva) / 400)), xk = xc0 + cd;
      for (let i = 0; i < Math.min(8, nk + 2); i++) { const y = (i - (Math.min(8, nk + 2) - 1) / 2) * Math.min(2.6 * rc, tbW / 8.5), zz = zc + Ra + tbH * 0.45; d.tube([[xk - 0.02, y, zbk + hb * 0.5], [xk + 0.05, y, zbk + hb * 0.5], [(xk + xa0 + La * 0.2) / 2, y, (zbk + hb * 0.5 + zz) / 2 + 0.03], [xa0 + La * 0.16, y, zz], [xa0 + La * 0.23, y, zz]], rc, 'cable'); }
      // Batteries on a tray by the starter: 12 V to about 150 kVA, a pair for 24 V above
      const nbt = kva <= 150 ? 1 : 2, xba = xa0 + La * 0.5, yba = -Math.min(W / 2 - 0.09, yr + 0.12), kb = clamp(0.7 + kva / 1500, 0.7, 1.1);
      if (yba < -Ra * 0.75) for (let i = 0; i < nbt; i++) {
        const x = xba + (i - (nbt - 1) / 2) * 0.36 * kb;
        d.box(x, yba, zt, 0.34 * kb, 0.17, 0.02, 'steelw'); d.box(x, yba, zt + 0.02, 0.31 * kb, 0.15, 0.2 * kb, 'batt');
        for (const e of [-1, 1]) d.cyl(x + e * 0.11 * kb, yba + 0.04, zt + 0.02 + 0.2 * kb, 0.012, 0.02, e > 0 ? 'indC' : 'fan');
        if (!i) d.tube([[x + 0.11 * kb, yba + 0.04, zt + 0.03 + 0.2 * kb], [x + 0.2 * kb, yba + 0.06, zt + 0.1 + 0.2 * kb], [xa1 + bell * 0.4, -yb * 1.1, zc - 0.7 * B], [xa1 + bell + 0.3 * B, -yb, zc - 0.5 * B]], 0.01, 'cable');
      }
    }

    /* The bulk tank on the +y side, clear of the doors: a double-walled box on skids, its radiator end in
       line with the slab's. The fill cabinet, gauge and ladder face out, where a tanker can reach. Supply
       and return run over the kerb and down to the set's transfer connections. Gives the ground it takes. */
    function bulkTank({ l, w, h: hh }) {
      const xe = bL / 2 - 0.3, cx = xe - l / 2, y0 = bW / 2 + 0.5, cy = y0 + 0.3 + w / 2, z0 = zb + 0.1, F = faceOf([cx, cy + w / 2, z0], [0, 1, 0]);
      g.box(cx, cy, 0, l + 0.6, w + 0.6, zb, 'conc').onSlab = true;
      g.box(cx, cy, zb, l, w, z0 - zb + hh, 'paint').only2d = true;
      d.ext([cx, cy, z0], [0, 0, 1], hh, rrect(l, w, 0.03, 2), 'paint', { u: [1, 0, 0] });
      for (const s of [-1, 1]) steel(d, [xe - l, cy + s * (w / 2 - 0.12), zb + 0.05], [xe, cy + s * (w / 2 - 0.12), zb + 0.05], upn(0.1), [0, 0, 1], 'steelw');
      d.box(cx, cy, z0 + hh, l - 0.02, w - 0.02, 0.012, 'paint');
      // Folded stiffeners down both sides and the outer end
      const n = Math.max(1, Math.round(l / 0.9));
      for (let i = 0; i <= n; i++) for (const s of [-1, 1]) if (s < 0 || i * l / n > 0.95 || i === 0) d.box(cx - l / 2 + 0.06 + i * (l - 0.12) / n, cy + s * (w / 2 + 0.018), z0 + 0.03, 0.07, 0.036, hh - 0.06, 'paint');
      // Fill cabinet, the hose coupling behind its door, and the gauge beside it (u runs to -x on this side)
      const cwx = Math.min(0.6, l * 0.4), u = l / 2 - 0.14 - cwx / 2, zcab = Math.min(0.75, hh * 0.4), hcab = Math.min(0.55, hh * 0.4);
      F.box(g, u, zcab, cwx, hcab, 0, 0.26, 'cab');
      F.box(d, u, zcab + 0.015, cwx - 0.03, hcab - 0.03, 0.26, 0.014, 'cab');
      F.box(d, u + cwx * 0.36, zcab + hcab * 0.42, 0.03, 0.1, 0.274, 0.014, 'galv');
      for (const f of [0.18, 0.78]) F.up(d, u - cwx / 2 + 0.012, zcab + hcab * f - 0.04, 0.274, 0.08, 0.01, 'steelw');
      F.box(d, u - cwx * 0.06, zcab + hcab * 0.62, cwx * 0.4, hcab * 0.2, 0.274, 0.002, 'warn');
      F.run(d, u, zcab + hcab, 0, cwx + 0.04, [[0, 0], [0.31, 0], [0.31, 0.012], [0, 0.05]], 'cab');
      dial(g, F.at(u - cwx / 2 - 0.16, zcab + hcab * 0.7, 0), F.n, 0.075);
      // On top: manhole, vent with its cap 1 m up, pressure relief and the lifting lugs
      const zt = z0 + hh + 0.012, rm = Math.min(0.25, w * 0.28), xm = cx - l * 0.18;
      d.rev([xm, cy, zt], [0, 0, 1], [[0, rm - 0.03], [0.05, rm - 0.03], [0.05, rm], [0.075, rm], [0.075, 0]], 'paint', 28);
      boltCircle(g, [xm, cy, zt + 0.075], rm - 0.03, 12, [0, 0, 1], 0.011);
      const xv = xe - 0.2, yv = cy + w * 0.25;
      g.cyl(xv, yv, zt, 0.025, 1.0, 'galv'); d.rev([xv, yv, zt + 1.0], [0, 0, 1], [[-0.03, 0.034], [0.01, 0.034], [0.01, 0.06], [0.025, 0.06], [0.05, 0.02], [0.05, 0]], 'galv', 16);
      d.rev([xv - 0.3 * Math.min(1, l / 2), cy - w * 0.2, zt], [0, 0, 1], [[0, 0.045], [0.06, 0.045], [0.06, 0.07], [0.09, 0.07], [0.11, 0.03], [0.11, 0]], 'steelw', 18);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const S = lug(0.06, 0.1, 0.02); d.ext([cx + sx * (l / 2 - 0.08), cy + sy * (w / 2 - 0.05) + 0.01, zt - 0.012], [0, -1, 0], 0.02, S.pg, 'galv', { u: [0, 0, 1], holes: S.holes }); }
      if (hh > 1.3) {   // a ladder to the manhole at the far end
        const xl = xe - l, zl = zt + 0.6;
        for (const s of [-1, 1]) { d.cylAx([xl - 0.17, cy + s * 0.2, zb], [xl - 0.17, cy + s * 0.2, zl], 0.02, 'galv'); d.cylAx([xl - 0.17, cy + s * 0.2, z0 + hh * 0.75], [xl, cy + s * 0.2, z0 + hh * 0.75], 0.014, 'galv'); }
        for (let z = zb + 0.3; z < zt; z += 0.3) d.cylAx([xl - 0.17, cy - 0.2, z], [xl - 0.17, cy + 0.2, z], 0.012, 'galv');
      }
      // Supply and return, each with its valve at the tank, the supply's shut by a fusible link in a fire
      const zk = zb + Math.max(hk, 0.15) + 0.07;
      [[-W * 0.32, 0.3, 'valve'], [-W * 0.32 + 0.11, 0.2, 'galv']].forEach(([y, dx, m], i) => {
        const x = L / 2 + dx - 0.02, yT = cy - w / 2, z = zk + i * 0.06;
        g.tube([[x, yT, z], [x, y, z], [x, y, zb + ht * 0.5], [L / 2 + 0.09, y, zb + ht * 0.5]], 0.014, 'steel').only3d = true;
        d.cylAx([x, yT, z], [x, yT - 0.02, z], 0.035, 'steel');
        d.box(x, bW / 2 - 0.075, zb + hk, 0.05, 0.05, z - zb - hk, 'galv');   // a saddle on the kerb
        d.cylAx([x, yT - 0.09, z], [x, yT - 0.19, z], 0.026, 'brass'); d.cyl(x, yT - 0.14, z, 0.008, 0.07, 'galv'); d.box(x, yT - 0.14, z + 0.07, 0.02, 0.12, 0.012, m);
      });
      riser(g, xe + 0.16, cy + w / 2 + 0.12, 0.5);
      d.tube([[xe + 0.14, cy + w / 2 + 0.12, 0.47], [xe + 0.06, cy + w / 2 - 0.02, z0 + 0.12], [xe, cy + w / 2 - 0.12, z0 + 0.1]], 0.007, 'cu');
      return { x: Math.max(bL / 2, l / 2 - cx + 0.3), y: cy + w / 2 + 0.3 };
    }
  },
});
