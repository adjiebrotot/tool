/* Duct crossing (duct): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other civil works is in civil.js.

   A bank of ducts that takes cables under a road, between a draw pit at each end. All of it is below
   ground, so a section shows the bank, and the 3D view shows a pit with its cover off. The figures:
     ducts    outside over inside: uPVC 110/102, 125/117, 160/150, 200/188, 225/213, 250/237 mm (Emtelle,
              ENA TS 12-24 class 1); twin wall HDPE 110/94, 145/125, 178/150, 268/225 mm (Radius);
              steel 114.3 and 165.1 mm with a 5.4 mm wall (EN 10255 heavy). In 6 m lengths
     bank     75 mm of concrete round the ducts and 38 mm or more between them (NSTAR C1100); 75 mm
              between HV ducts (EirGrid CDS-HFS-03-001)
     cover    four 13 mm bars along the bottom under a street with less than 0.75 m of cover (Sandia
              02584, 3.01 S); 750 x 200 x 6 mm galvanised plates on a shallow crossing, 450 mm at the
              least (EirGrid); a warning tape 0.3 m over the bank (Sandia), below the road's own layers here
     ends     bell mouths 25 mm wider than the duct, 64 mm deep in the pit's wall (NSTAR figure F); every
              duct sealed; a spare plugged, with a 12 mm draw rope on its plug (EirGrid 4.4.2)
     posts    yellow, 1.7 m long and 92 mm wide (EirGrid CDS-HFS-01-001, appendix A)
   Judged: the pit's size and depth, which ducts are spare, and how much of a post is in the ground. */

import { def, Geo } from './common.js';
import { KERB_UP, SURF, SUBB, only3d, noPlan } from './civil.js';
import { Detail, placard } from './detail.js';
import { circle, plate, rrect } from './shapes.js';

const SURROUND = 0.075;
const only2d = p => { p.only2d = true; return p; };

// The wall of a duct d over its outside
export function ductWall(d, bed) {
  if (bed === 'sand') return 0.075 * d;                 // twin wall: from the bore to the top of the ribs
  if (bed === 'steel') return d < 0.075 ? 0.0045 : d < 0.1 ? 0.00485 : d < 0.2 ? 0.0054 : 0.0063;
  return 0.0016 + 0.02 * d;                             // uPVC, within 0.4 mm of the makers' table
}
/* What lies in a bank of n ducts, bore their inside radius. One in four is spare. Three of every five
   others carry a circuit, its three cables together (in a steel pipe one phase alone would heat it),
   and the rest control cables, as many as fill two fifths of the bore (NEC chapter 9). A duct under
   100 mm takes control cables only. Each is { r: a cable's radius, at: the cables' places from the
   middle of their bundle, b: half the bundle's width }, or null for a spare. */
export function ductUse(n, d, bore) {
  const spare = n > 1 ? Math.max(1, Math.round(n / 4)) : 0, used = n - spare, power = d >= 0.0999 ? Math.ceil(used * 0.6) : 0;
  const h = 1 / Math.sqrt(3), three = r => ({ r, b: (1 + 2 * h) * r, at: [[-r, -h * r], [r, -h * r], [0, 2 * h * r]] });
  const rc = 0.011, nc = Math.max(1, Math.min(7, Math.floor(0.4 * bore * bore / (rc * rc))));
  const ctrl = nc === 1 ? { r: rc, b: rc, at: [[0, 0]] } : nc === 2 ? { r: rc, b: 2 * rc, at: [[-rc, 0], [rc, 0]] } : nc === 3 ? three(rc)
    : { r: rc, b: 3 * rc, at: [[0, 0], ...circle(2 * rc, 6).slice(0, nc - 1)] };
  return Array.from({ length: n }, (_, k) => (k >= used ? null : k < power ? three(bore * Math.sqrt(0.4 / 3)) : ctrl));
}

def({
  type: 'duct', name: 'Duct crossing', short: 'Duct crossing', group: 'site', desig: 'DC1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', rot: true },
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 60, step: 0.5, def: () => 8, tip: 'The ducts run at least 0.5 m past the road at each side. A draw pit clear of the kerb takes about 1.5 m.' },
    { k: 'n', label: 'Ducts', unit: '', min: 1, max: 24, step: 1, def: () => 4, tip: 'Up to three lie side by side, more lie in two rows. Leave at least one spare.' },
    { k: 'd', label: 'Duct diameter', unit: 'm', min: 0.05, max: 0.3, step: 0.01, def: () => 0.15, tip: 'Outside diameter. A duct is commonly filled to 40% of its bore, so 160 mm takes three cables of about 55 mm.' },
    { k: 'gap', label: 'Clear gap', unit: 'm', min: 0.03, max: 0.3, step: 0.01, def: () => 0.06, tip: 'Space between the outer faces of adjacent ducts in both directions. Concrete needs about 40 mm to run between them; HV ducts are often 75 mm apart.' },
    { k: 'c', label: 'Cover to the ducts', unit: 'm', min: 0.3, max: 2, step: 0.05, def: () => 0.75, tip: 'Finished ground level to the top of the upper ducts. HV cables want at least 0.75 m of cover (TransGrid), more under a heavy haul road. With less the concrete has steel bars, and at 0.45 m or less steel plates lie over the bank.' },
    { k: 'bed', label: 'Ducts and surround', opts: [['conc', 'uPVC in concrete'], ['steel', 'Steel pipe in concrete'], ['sand', 'Twin wall HDPE in sand']], def: () => 'conc', tip: 'Concrete spreads the wheel loads of a road. Ducts in sand have cover tiles over them and want 0.6 m of cover or more under a road. The three phases of a circuit go in one steel pipe, never one phase alone.' },
    { k: 'ends', label: 'At each end', opts: [['shut', 'Draw pit, covered'], ['post', 'Covered, with a marker post'], ['open', 'Cover off, with a marker post']], def: () => 'shut', tip: 'With the cover off, the 3D view shows the pit: the duct mouths, cables and seals, and the spare ducts with their draw ropes. The drawings show it covered.' }],
  build(P, ctx) {
    const g = new Geo(), L = P.L, n = Math.max(1, Math.round(P.n)), d = P.d, r = d / 2, bore = r - ductWall(d, P.bed);
    const rows = n > 3 ? 2 : 1, per = Math.ceil(n / rows), pitch = d + P.gap, sand = P.bed === 'sand';
    const bw = (per - 1) * pitch + d + 2 * SURROUND, bh = (rows - 1) * pitch + d + 2 * SURROUND;
    const zt = -P.c + SURROUND, zb = zt - bh, duct = { sand: 'hdpe', steel: 'galv' }[P.bed] || 'duct', at = [];
    let k = 0;
    for (let i = 0; i < rows; i++) for (let j = 0; j < per && k < n; j++, k++) {
      const count = Math.min(per, n - i * per);
      at.push([(j - (count - 1) / 2) * pitch, -P.c - r - pitch * i]);
    }

    // The pits: at an end clear of the road (net.js gives where it is paved, with 0.9 m added), as
    // long as there is room for behind the kerb, up to 1.2 m, and never past the crossing's own end
    const paved = (ctx && ctx.net && ctx.net.blocked) || [], pits = {};
    if (P.ends !== 'shut') for (const s of [-1, 1]) {
      const near = paved.map(([a, b]) => (s > 0 ? L / 2 - b : a + L / 2));   // from this end to the paving's margin
      if (near.some(v => v <= 0.001)) continue;
      pits[s] = Math.min(1.2, L / 3, ...near.map(v => v + 0.65));
    }
    const open = s => P.ends === 'open' && pits[s] >= 0.6, xs = [-1, 1].map(s => s * (L / 2 - (open(s) ? pits[s] : 0)));

    // The bank and its ducts; one with a pit open is drawn short of it in 3D only
    const bank = (x0, x1, show) => {
      const b = show(g.box((x0 + x1) / 2, 0, zb, x1 - x0, bw, bh, sand ? 'sand' : 'trench'));
      if (sand) noPlan(b);
      b.bores = at.map(([y, z]) => [y, z - b.c[2], r]);
      for (const [y, z] of at) show(g.cylAx([x0, y, z], [x1, y, z], r, duct)).bore = bore;
    };
    if (open(-1) || open(1)) { bank(-L / 2, L / 2, only2d); bank(...xs, only3d); } else bank(-L / 2, L / 2, p => p);
    if (sand) only2d(g.box(0, 0, zb, L, bw, bh, 'trench')).planOnly = true;

    // Over it: steel plates where it is shallow, else tiles over sand; and the warning tape, below the
    // road's layers where there is depth for that
    const X = (xs[0] + xs[1]) / 2, XL = xs[1] - xs[0], shallow = P.c <= 0.4501;
    if (shallow) noPlan(g.box(X, 0, zt, XL, bw, 0.006, 'galv'));
    else if (sand) noPlan(g.box(X, 0, zt, XL, Math.max(1, Math.round(bw / 0.244)) * 0.244, 0.012, 'warn'));
    const zw = Math.max(zt + 0.013, Math.min(zt + 0.3, -SURF - SUBB - 0.03)), nw = Math.max(1, Math.round(bw / 0.6));
    for (let i = 0; i < nw; i++) only3d(g.box(X, (i - (nw - 1) / 2) * bw / nw, zw, XL, 0.15, 0.001, 'warn'));
    // Bars along the bottom, in the drawings only: the concrete hides them
    if (!sand && P.c < 0.7499) {
      const nb = Math.max(4, Math.ceil((bw - 0.1) / 0.25) + 1);
      for (let i = 0; i < nb; i++) { const y = (i / (nb - 1) - 0.5) * (bw - 0.1); noPlan(only2d(g.cylAx([-L / 2, y, zb + 0.045], [L / 2, y, zb + 0.045], 0.0065, 'steel'))); }
    }

    for (const s of [-1, 1]) if (pits[s]) {
      const wy = Math.max(1.2, bw + 0.3);
      marker(g, s * (L / 2 - 0.15), -(wy / 2 + 0.2));
      if (open(s)) pit(g, { s, L, lp: pits[s], wy, zb, at, r, bore, use: ductUse(n, d, bore), gap: P.gap, duct, bh });
    }
    // On the plan: the duct bank as hidden lines over whatever crosses it
    const m = g.box(0, 0, KERB_UP + 0.01, L, bw, 0.001, 'hid'); m.only2d = m.planOnly = true;
    const out = { prims: g.p, term: {}, nolabel: true, foot: { x: L / 2, y: bw / 2 } };
    if (open(-1) || open(1)) out.open = [open(-1), open(1)];   // layout.js leaves these lids off
    return out;
  },
});

// A route marker post: a yellow plastic blade with a wider head that carries a danger sign on both faces
function marker(g, x, y) {
  const H = 1.1, w = 0.046, t = 0.025;                  // 0.6 m of its 1.7 m is in the ground
  only2d(g.box(x, y, 0, t, 2 * w, H, 'warn'));
  g.ext([x - t / 2, y, -0.6], [1, 0, 0], t, [[-0.028, 0], [0.028, 0], [0.028, H + 0.3], [w, H + 0.34], [w, H + 0.59], [w - 0.01, H + 0.6], [0.01 - w, H + 0.6], [-w, H + 0.59], [-w, H + 0.34], [-0.028, H + 0.3]], 'warn', { u: [0, 1, 0] });
  for (const s of [-1, 1]) placard(g, [x + s * t / 2, y, H - 0.1], [s, 0, 0], 0.08, 0.055, 'hv');
}

/* A draw pit with its cover off, in 3D only: a concrete chamber lp long that takes the last of the
   crossing's length, so its far wall ends where the crossing does. Distances t run back from there. */
function pit(g, o) {
  const { s, L, lp, wy, zb, at, r, bore, use, gap } = o, D = new Detail(g), w = 0.1, wi = wy - 2 * w, top = 0.06, zf = zb - 0.075;
  const x = t => s * (L / 2 - t), ax = [s, 0, 0], xm = x(lp / 2), li = lp - 2 * w;
  // What the view cuts out of the ground (view3d.js), drawn nowhere itself
  const e = 0.004, hy = wy / 2 - e, xa = xm - lp / 2 + e, xb = xm + lp / 2 - e;
  Object.assign(g.slab([[xa, -hy], [xb, -hy], [xb, hy], [xa, hy]], zf, -zf, 'conc'), { only2d: true, only3d: true, dig: true });

  // Floor and walls; the ducts come through the inner one in bell mouths set flush with its face
  const rm = r + Math.min(0.0125, gap / 2 - 0.002), lip = Math.min(rm + 0.006, r + gap / 2 - 0.0005), wall = x(lp - w);
  D.box(xm, 0, zf - 0.1, lp, wy, 0.1, 'conc');
  for (const q of [-1, 1]) D.box(xm, q * (wy - w) / 2, zf, lp, w, top - zf, 'conc');
  D.box(x(w / 2), 0, zf, w, wi, top - zf, 'conc');
  g.ext([x(lp), 0, 0], ax, w, [[-wi / 2, s * zf], [wi / 2, s * zf], [wi / 2, s * top], [-wi / 2, s * top]], 'conc', { u: [0, 1, 0], holes: at.map(([y, z]) => circle(rm, 20, y, s * z)) });
  // The seat of the covers, a steel frame bonded to the copper that runs in the bottom of the bank
  g.ext([xm, 0, top - 0.004], [0, 0, 1], 0.008, rrect(li + 0.1, wi + 0.1), 'galv', { holes: [rrect(li - 0.02, wi - 0.02)] });
  const ye = -wi / 2 + 0.012, ze = zf + 0.05;
  D.tube([[x(lp), ye, ze], [x(w), ye, ze]], 0.0067, 'cu');
  D.tube([[x(lp / 2), ye, ze], [x(lp / 2), ye, top - 0.004]], 0.0067, 'cu');
  g.bolts([0.3, 0.7].map(f => [x(lp / 2), ye + 0.006, ze + f * (top - ze)]), [0, 1, 0], 0.009);

  // Cables turn up towards the trench as far as 15 times their diameter lets them
  const c0 = lp - w - 0.05, c1 = w + 0.06, run = c0 - c1, big = Math.max(...use.map(u => (u ? 2 * u.r : 0)), 0.02);
  const rise = Math.max(0, Math.min(run * run / (60 * big), -0.5 - r - at[0][1]));
  at.forEach(([y, z], i) => {
    g.rev([wall, y, z], ax, [[0, lip], [0.006, lip], [0.006, rm], [-0.012, r + (rm - r) * 0.45 - (r - bore) * 0.4], [-0.035, bore + 0.0015], [-0.064, bore]], o.duct, 20);
    const u = use[i];
    if (!u) {
      // A spare: a rubber plug with a ring in it, the slack of its draw rope hung on the ring in a hank
      D.cylAx([wall - s * 0.05, y, z], [wall + s * 0.012, y, z], bore + 0.001, 'rubber');
      g.ringAx([wall + s * 0.03, y, z], [0, 1, 0], 0.018, 0.003, 'galv', [5, 12]);
      const h = Math.min(0.12, (r + 0.11) / 2);
      D.tube(Array.from({ length: 21 }, (_, j) => { const f = j * Math.PI / 5; return [wall + s * (0.036 + 0.0012 * j), y + 0.022 * Math.sin(f), z - 0.018 - h + h * Math.cos(f)]; }), 0.006, 'phB');
      return;
    }
    // Sealed round the cables here and where they leave for the trench
    const low = -(bore - u.b) * 0.92, zc = z + low, z1 = zc + rise, R = u.b + 0.014;
    D.cylAx([wall - s * 0.045, y, z], [wall - s * 0.02, y, z], bore + 0.004, 'poly');
    for (const [a, b] of u.at) {
      const pts = [[x(lp - w + 0.03), y + a, zc + b]];
      for (let j = 0; j <= 8; j++) { const f = j / 8; pts.push([x(c0 - run * f), y + a, zc + b + rise * (f - Math.sin(2 * Math.PI * f) / (2 * Math.PI))]); }
      pts.push([x(w - 0.02), y + a, z1 + b]);
      D.tube(pts, u.r, 'cable');
    }
    D.cylAx([x(w), y, z1], [x(w + 0.03), y, z1], R + 0.005, o.duct).bore = R;
    D.cylAx([x(w), y, z1], [x(w + 0.02), y, z1], R, 'poly');
  });

  // A sump under a grating, and step irons in a pit too deep to climb out of
  const gs = Math.min(0.3, li - 0.1), xg = x(w + li / 2);
  D.box(xg, 0, zf, gs, gs, 0.002, 'rubber');
  plate(g, [xg, 0, zf + 0.002], [0, 0, 1], { pg: rrect(gs, gs), holes: Array.from({ length: 6 }, (_, i) => rrect(gs - 0.05, (gs - 0.04) / 6 - 0.012).map(([a, b]) => [a, b + (i - 2.5) * (gs - 0.04) / 6])) }, 0.012);
  if (top - zf > 1.2) for (let z = -0.25; z > zf + 0.2; z -= 0.3) D.tube([[xg - 0.13, wi / 2 + 0.01, z], [xg - 0.13, wi / 2 - 0.12, z], [xg + 0.13, wi / 2 - 0.12, z], [xg + 0.13, wi / 2 + 0.01, z]], 0.011, 'galv');

  // The cover, two folded steel leaves, stacked on the ground beside it
  const lw = wi / 2 + 0.02, ll = li + 0.06, t = 0.006, h = 0.04;
  for (const i of [0, 1]) {
    const y = wy / 2 + 0.2 + lw / 2 + i * 0.05, z = -0.01 + i * (h + 0.001);
    g.ext([xm - ll / 2 + i * 0.03, y, z], [1, 0, 0], ll, [[-lw / 2, 0], [t - lw / 2, 0], [t - lw / 2, h - t], [lw / 2 - t, h - t], [lw / 2 - t, 0], [lw / 2, 0], [lw / 2, h], [-lw / 2, h]], 'galv', { u: [0, 1, 0] });
    if (i) for (const q of [-1, 1]) D.box(xm + 0.03, y + q * lw * 0.36, z + h - 0.001, 0.1, 0.025, 0.002, 'rubber');
  }
}
