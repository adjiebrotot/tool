/* Internal barrier fence (barrier): one component of the library, in a file of its own (library.js
   gathers them).

   An enclosure round equipment whose live parts stand lower than H, or whose insulation starts
   under 2.25 m: existing plant on short supports, a capacitor bank's neutral CT, a transformer's
   open LV bushings. Inside it nobody walks while the plant is live, so the height rules of
   IEC 61936-1 clause 7.2.4 give way to the distance the barrier stands off (clause 7.2.3; fencing.js
   checks it):

     mesh   chain link or welded mesh on posts, at least 1.8 m high: N + 80 mm up to 52 kV, N + 100 mm above
     solid  sheeted panels with no openings, at least 1.8 m high: N
     rail   an obstacle, a chain or rail 1.2 to 1.4 m up, for closed electrical operating areas only:
            N + 300 mm, at least 600 mm

   How each is built:

     chain link      50 mm mesh of 3.15 mm wire on the outside of round posts, a rail along the top and
                     the bottom and line wires between; at the corners and the gate a stouter post takes
                     its pull through a flat bar and a band every 300 mm. Over 1.83 m a brace rail and a
                     truss rod carry that pull to the next post.
     welded panels   50 x 200 mm mesh of 5 mm wire stiffened by V folds, or 76.2 x 12.7 mm of 4 mm wire
                     held flat by a clamp bar 80 x 5 mm, twin bolted every 400 mm; on square posts.
     solid           ribbed steel sheet in channel rails between square posts.
     rail            two rails through clamp fittings; a chain across the gate.

   The posts stand at most 2.5 m apart, and fenceSteel sizes them by the wind on what they carry. That
   gives the 42 mm line and 60 mm end posts of Main Roads WA 200331-109 for a 1.8 m chain link fence.
   Mesh and sheet stop 30 mm over a concrete kerb (at most 50 mm: Endeavour Energy SDI 524, Western
   Power). The gate is 1 m wide and opens outwards, away from the live parts (SDI 524): two hinges, a
   bolt into the post with a padlock and the interlock's lock, whose key the earthing switch frees. A
   danger plate hangs on every third panel and on the gate. Every corner, both gate posts and every
   sixth line post are bonded to the earth grid, and a flexible bond crosses the hinges (Snowy Hydro
   SHL-GEN-133). Round an air core reactor the ring must not close: one glass-fibre panel opens it and
   one earth tail is left (200 A flowed in the fence of FirstEnergy's Hoytdale SVC until that was done). */

import { def, Geo } from './common.js';
import { Detail, bolts, placard } from './detail.js';

const GW = 1.0;     // the gate, from post to post
const BAY = 2.5;    // the posts' greatest spacing
/* The steel: round tube [outside diameter, wall] (EN 10255) and square tube [side, wall] (EN 10219),
   mm. A post is a cantilever under the wind on its bay, 1 kPa on what the mesh or sheet fills of
   it, at 210 MPa (a judged pressure; 0.6 of 350 MPa). An end post of chain link, which also holds
   the mesh's pull, is two sizes up, as in the utilities' tables. */
const PIPE = [[33.7, 2.6], [42.4, 2.6], [48.3, 2.9], [60.3, 2.9], [76.1, 3.2], [88.9, 4], [114.3, 4.5], [139.7, 5]];
const SHS = [[60, 3], [75, 3], [75, 4], [100, 4], [100, 5], [125, 5], [150, 5], [150, 6], [200, 6]];
const zPipe = ([d, t]) => Math.PI * (d ** 4 - (d - 2 * t) ** 4) / (32 * d), zShs = ([b, t]) => (b ** 4 - (b - 2 * t) ** 4) / (6 * b);
/* What each filling is made of: its wire and clear opening (mm, the smaller way), the part of the
   face it fills, and the class of its opening: IP1XB keeps a 50 mm ball out, IP2X a 12.5 mm one. */
export const FILL = {
  chain: { wire: 3.15, open: 50 - 3.15, part: 2 * 3.15 / 50, ip: 'IP1XB' },
  weld: { wire: 5, open: 50 - 5, part: 5 / 50 + 5 / 200, ip: 'IP1XB' },
  fine: { wire: 4, open: 12.7 - 4, part: 4 / 12.7 + 4 / 76.2, ip: 'IP2X' },
  solid: { wire: 0, open: 0, part: 1, ip: '' },
};
// The posts for a filling of height H (m): { fill, round, line, end } with [size, wall] in mm, and what the line post must resist, mm3
export function fenceSteel(kind, mesh, H) {
  if (kind === 'rail') return { fill: 'rail', round: true, line: PIPE[3], end: PIPE[3], z: 0 };
  const fill = kind === 'solid' ? 'solid' : mesh || 'chain', round = fill === 'chain', z = FILL[fill].part * BAY * H * H / 2 * 1e6 / 210;
  const T = round ? PIPE : SHS, Z = round ? zPipe : zShs, i = Math.max(round ? 1 : 0, T.findIndex(s => Z(s) >= z));
  return { fill, round, line: T[i], end: T[round ? Math.min(i + 2, T.length - 1) : i], z };
}
const OPP = { s: 'n', n: 's', w: 'e', e: 'w', none: 'n' };

def({
  type: 'barrier', name: 'Barrier fence', short: 'Barrier fence', group: 'site', desig: 'BF1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'W', z: { k: 'H' }, rot: true },
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 200, step: 0.1, def: () => 8 },
    { k: 'W', label: 'Width', unit: 'm', min: 1, max: 200, step: 0.1, def: () => 6 },
    { k: 'kind', label: 'Barrier', opts: [['mesh', 'Wire mesh on posts'], ['solid', 'Solid panels'], ['rail', 'Chain or rail']], def: () => 'mesh', tip: '', tipOpts: {
      mesh: 'live parts stay N + 80 mm away up to 52 kV and N + 100 mm above it, behind a fence at least 1.8 m high.',
      solid: 'with no openings, so live parts may come as near as N. At least 1.8 m high.',
      rail: 'an obstacle that warns rather than stops: N + 300 mm and never under 600 mm, 1.2 to 1.4 m high, inside a closed operating area only.' } },
    { k: 'mesh', label: 'Mesh', opts: [['chain', 'Chain link, 50 mm'], ['weld', 'Welded panels, 50 x 200 mm'], ['fine', 'Welded panels, 76 x 13 mm']], def: () => 'chain', when: P => P.kind === 'mesh', tip: '', tipOpts: {
      chain: 'no hand passes it (IP1XB), enough above 52 kV. Round posts with rails along the top and bottom.',
      weld: 'no hand passes it (IP1XB), enough above 52 kV. Stiff panels with folds, on square posts and without rails.',
      fine: 'no finger passes it (IP2X), which IEC 61936-1 asks for up to 52 kV.' } },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 6, step: 0.05, def: (c, P) => P.kind === 'rail' ? 1.2 : 1.8 },
    { k: 'gate', label: 'Gate', opts: [['s', 'In the front'], ['n', 'In the back'], ['w', 'In the left side'], ['e', 'In the right side'], ['none', 'None: a panel unbolts']], def: () => 's' },
    { k: 'iso', label: 'Insulating panel', opts: [['no', 'None'], ['yes', 'One, opposite the gate']], def: () => 'no', tip: 'Round an air core reactor a closed metal fence carries a current and heats. One glass-fibre panel opens the ring, and the fence is earthed at one post.' }],
  build(P) {
    const g = new Geo(), d3 = new Detail(g), hx = P.L / 2, hy = P.W / 2, H = P.H, S = fenceSteel(P.kind, P.mesh, H), rail = P.kind === 'rail', chain = S.fill === 'chain', solid = S.fill === 'solid', iso = P.iso === 'yes';
    const rl = S.line[0] / 2000, re = S.end[0] / 2000, m2 = solid ? 'alu' : 'fence';
    const only2d = q => { if (q) q.only2d = true; return q; }, noWalk = q => { if (q) q.noWalk = true; return q; };
    // A square post's outer face stands 30 mm out, where a round end post's does
    const back = S.round ? 0 : 0.03 - rl, zT = H - 0.02, zB = 0.1, z0 = 0.06, fr = 0.0168;
    // What fills it stands d out from the line: tied on the outside of round posts, clamped on square ones, the sheet between them
    const dF = chain ? rl + 0.003 : solid ? 0 : 0.034;
    const sides = [['s', [-hx, -hy], [hx, -hy]], ['e', [hx, -hy], [hx, hy]], ['n', [hx, hy], [-hx, hy]], ['w', [-hx, hy], [-hx, -hy]]];
    const tails = [];
    // A 70 mm2 cable up from the grid to a lug welded on the post's inner side
    const tail = (p, dir, r) => { const v = Math.hypot(...dir), i = dir.map(x => x / v); tails.push([p, i, r]); };
    let first = true;
    for (const [k, a, b] of sides) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, yaw = Math.atan2(uy, ux), ox = uy, oy = -ux, out = [ox, oy, 0];
      // The point t along the side, d out from it and z up
      const at = (t, z, d = 0) => [a[0] + ux * t + ox * d, a[1] + uy * t + oy * d, z];
      const bar = (t0, t1, z, h, d, th, m, to = d3) => { const c = at((t0 + t1) / 2, z, d); return to.box(c[0], c[1], z, t1 - t0, th, h, m, yaw); };
      const gated = P.gate === k && L > GW + 0.4, tg0 = (L - GW) / 2, tg1 = (L + GW) / 2;
      const nOf = w => Math.max(1, Math.ceil(w / BAY - 1e-6));

      /* The side in lengths between end posts: fabric in n bays, the gate, one insulating panel, or the
         panel that unbolts */
      const segs = [];
      if (gated) segs.push({ t0: 0, t1: tg0, n: nOf(tg0), k: 'fill' }, { t0: tg0, t1: tg1, n: 1, k: 'gate' }, { t0: tg1, t1: L, n: nOf(tg0), k: 'fill' });
      else {
        const n = nOf(L), one = iso && k === OPP[P.gate] ? 'iso' : P.gate === 'none' && k === 's' && !rail ? 'off' : '', i = Math.floor((n - 1) / 2);
        if (!one) segs.push({ t0: 0, t1: L, n, k: 'fill' });
        else {
          if (i) segs.push({ t0: 0, t1: L * i / n, n: i, k: 'fill' });
          segs.push({ t0: L * i / n, t1: L * (i + 1) / n, n: 1, k: one });
          if (i < n - 1) segs.push({ t0: L * (i + 1) / n, t1: L, n: n - 1 - i, k: 'fill' });
        }
      }

      /* Posts. A chain link end post carries the bands of each stretch that ends on it. */
      const fix = [];   // bolt heads on the outside of this side
      const post = (t, end) => {
        const p = at(t, 0), corner = t < 1e-6, r = end ? re : rl;
        if (rail) {
          g.cyl(p[0], p[1], 0, r, H, 'galv');
          d3.cyl(p[0], p[1], 0, 0.125, 0.025, 'conc', 0.06);
          for (const z of [H, H * 0.55]) d3.cylAx(at(t - 0.04, z), at(t + 0.04, z), 0.027, 'galv');
        } else if (!S.round) {
          const c = corner ? [p[0] + (ux - ox) * -back, p[1] + (uy - oy) * -back] : [p[0] + ox * back, p[1] + oy * back];
          g.box(c[0], c[1], 0, 2 * rl, 2 * rl, H + 0.03, 'galv', yaw);
          d3.box(c[0], c[1], H + 0.027, 2 * rl + 0.004, 2 * rl + 0.004, 0.005, 'galv', yaw);
          if (!solid && !corner) clamp(t);
        } else if (end) {
          only2d(g.cyl(p[0], p[1], 0, r, H + 0.03, 'galv'));
          const e = r + 0.004, prof = [[0, r]], nb = Math.max(2, Math.ceil((zT - 0.2) / 0.3) + 1);
          for (let i = 0; i < nb; i++) { const z = 0.13 + (zT - 0.2) * i / (nb - 1); prof.push([z - 0.012, r], [z - 0.012, e], [z + 0.012, e], [z + 0.012, r]); }
          prof.push([H - 0.012, r], [H - 0.012, e], [H + 0.008, e], [H + 0.022, r * 0.7], [H + 0.03, 0]);
          d3.rev([p[0], p[1], 0], [0, 0, 1], prof, 'galv', 9);
        } else {
          g.cyl(p[0], p[1], 0, r, zT, 'galv');
          d3.cylAx(at(t - 0.02, zT), at(t + 0.02, zT), fr + 0.006, 'galv');    // the loop cap the top rail runs through
        }
        if (iso) { if (first && (gated ? Math.abs(t - tg0) < 1e-6 : P.gate === 'none' && corner)) { first = false; tail(p, gated ? [-ox, -oy] : [ux - ox, uy - oy], r - back); } }
        else if (corner) tail(p, [ux - ox, uy - oy], (r - back) * (S.round ? 1 : 1.4));
        else if (end || Math.round(t / L * nOf(L)) % 6 === 0) tail(p, [-ox, -oy], r - back);
      };
      // What holds a welded panel to a post: bolts and washers, or a full height bar with twin bolts
      const clamp = (t, w = 0.08) => {
        const n = Math.max(2, Math.ceil((H - 0.2) / 0.4) + 1), fine = S.fill === 'fine';
        if (fine) bar(t - w / 2, t + w / 2, z0, H - z0, 0.0385, 0.005, 'galv');
        for (let i = 0; i < n; i++) for (const s of fine ? [-0.026, 0.026] : [0]) fix.push(at(t + s, 0.15 + (H - 0.25) * i / (n - 1), fine ? 0.041 : 0.037));
      };

      /* What fills the frame or the bays from t0 to t1, its middle d out: a box for each flat of it, which the
         walk stops at, and the folds and ribs */
      const fill = (t0, t1, d, n) => {
        if (chain || S.fill === 'fine') { bar(t0, t1, z0, H - z0, d, 0.003, chain ? 'chain' : 'weldf'); return; }
        if (solid) {
          bar(t0, t1, z0, H - z0, d - 0.011, 0.004, 'paint');
          for (let i = 0; i < n; i++) {        // the sheet's ribs, 200 mm apart and 20 mm proud
            const w = (t1 - t0) / n, c = t0 + w * (i + 0.5), nr = Math.max(1, Math.floor(w / 0.2)), pg = [];
            for (let j = 0; j < nr; j++) { const x = (j - (nr - 1) / 2) * 0.2; pg.push([x - 0.035, 0], [x - 0.02, -0.02], [x + 0.02, -0.02], [x + 0.035, 0]); }
            noWalk(d3.ext(at(c, z0, d - 0.005), [0, 0, 1], H - z0, [[-w / 2, 0], ...pg, [w / 2, 0], [w / 2, 0.002], [-w / 2, 0.002]], 'paint', { u: [ux, uy, 0] }));
          }
          return;
        }
        // One V fold for each 0.6 m of height, 100 mm high and 30 mm deep, the end ones 200 mm in
        const nf = Math.max(2, Math.round(H / 0.6));
        let z = z0;
        for (let i = 0; i <= nf; i++) {
          const zf = i < nf ? z0 + 0.25 + (H - z0 - 0.5) * i / (nf - 1) : H + 0.05;
          bar(t0, t1, z, zf - 0.05 - z, d, 0.003, 'weld');
          if (i < nf) noWalk(d3.ext(at(t0, zf, d), [ux, uy, 0], t1 - t0, [[-0.05, -0.0015], [0, 0.0285], [0.05, -0.0015], [0.05, 0.0015], [0, 0.0315], [-0.05, 0.0015]], 'weld', { u: [0, 0, 1] }));
          z = zf + 0.05;
        }
      };
      const sign = (t, z, d, kind = 'hv') => placard(g, at(t, z, d + 0.0045), out, 0.3, 0.2, kind, { back: 'sign' });
      // (a plate lies on the mesh, on the folds of a welded panel or the ribs of a sheet)
      const zS = Math.min(1.5, H - 0.25), dS = S.fill === 'weld' ? 0.032 : solid ? 0.016 : 0.002;

      /* A framed leaf between two posts: the gate, or the panel that unbolts */
      const leaf = (t0, t1, hung) => {
        const s0 = t0 + re + (hung ? 0.022 : 0.012) + fr, s1 = t1 - re - 0.014 - fr, zl = Math.min(1.05, H * 0.55), zf = fr + (solid ? 0.014 : 0.003), pf = S.round ? re + 0.004 : 0.03;   // (pf: the post's face)
        d3.tube([[s0, zB], [s1, zB], [s1, zT], [s0, zT], [s0, zB - fr]].map(([t, z]) => at(t, z)), fr, 'gate');
        d3.tube([at(s0, zl), at(s1, zl)], fr * 0.8, 'gate');
        if (H > 2.1 && hung) d3.tube([at(s0, zB), at(s1, zl)], fr * 0.7, 'gate');
        fill(s0, s1, zf, 1);
        // (a sheeted leaf shuts against a strip on each post, so nothing shows past its edges)
        if (solid) for (const [t, u] of [[t0 + re - 0.004, s0 - fr + 0.008], [s1 + fr - 0.008, t1 - re + 0.004]]) bar(t, u, z0, H - z0, -0.019, 0.003, 'galv');
        sign((s0 + s1) / 2, zS, zf + dS, 'keepout');
        if (!hung) {                              // four lugs bolted to the posts, and two handles to lift it by
          const dl = pf + 0.007;
          for (const z of [0.3, H - 0.3]) for (const [t, s, e] of [[t0, 1, s0], [t1, -1, s1]]) {
            bar(Math.min(t - s * 0.02, e), Math.max(t - s * 0.02, e), z - 0.02, 0.04, dl, 0.006, 'galv');
            bar(e - 0.012, e + 0.012, z - 0.02, 0.04, dl / 2, dl, 'gate');
            fix.push(at(t, z, dl + 0.003));
          }
          for (const t of [s0 + 0.3, s1 - 0.3]) if (s1 - s0 > 1) d3.tube([at(t - 0.07, zl, 0), at(t - 0.07, zl, 0.07), at(t + 0.07, zl, 0.07), at(t + 0.07, zl, 0)], 0.007, 'steelw');
          return;
        }
        // Hinges: a band on the post and on the stile, and the eye and pin between them
        for (const z of H > 2.4 ? [0.3, H / 2, H - 0.3] : [0.3, H - 0.3]) {
          const p = at(t0, 0, back), q = at(s0, 0), e = at((t0 + re + s0 - fr) / 2, 0);
          if (S.round) d3.cyl(p[0], p[1], z - 0.02, re + 0.005, 0.04, 'galv'); else bar(t0 - re, t0 + re + 0.004, z - 0.03, 0.06, 0.032, 0.006, 'galv');
          d3.cyl(q[0], q[1], z - 0.02, fr + 0.005, 0.04, 'galv');
          d3.cyl(e[0], e[1], z - 0.04, 0.011, 0.08, 'steelw');
        }
        // The bolt, on the outside, through two guides on the stile into a staple on the post
        const db = Math.max(pf + 0.02, zf + 0.034), zb = Math.min(zl + 0.09, H - 0.3), tb = s1 - 0.17;
        bar(s1 - 0.15, s1 + 0.015, zb - 0.05, 0.1, zf + 0.02, 0.006, 'galv');
        d3.cylAx(at(tb, zb, db), at(t1 + 0.012, zb, db), 0.008, 'steelw');
        for (const t of [s1 - 0.13, s1 - 0.005, t1]) bar(t - 0.01, t + 0.01, zb - 0.014, 0.028, (db + 0.04) / 2, db, 'galv');
        d3.cylAx(at(tb + 0.01, zb, db - 0.004), at(tb + 0.01, zb, db + 0.045), 0.006, 'steelw');
        // The interlock's lock on the bolt, its key in it, and the padlock through the staple
        bar(s1 - 0.105, s1 - 0.035, zb - 0.045, 0.09, db + 0.022, 0.045, 'brass');
        d3.cylAx(at(s1 - 0.07, zb, db + 0.044), at(s1 - 0.07, zb, db + 0.062), 0.011, 'steelw');
        bar(s1 - 0.0715, s1 - 0.0685, zb - 0.016, 0.032, db + 0.074, 0.026, 'steelw');
        d3.ringAx(at(t1, zb - 0.02, db + 0.012), [ux, uy, 0], 0.012, 0.0035, 'steelw', [6, 12]);
        bar(t1 - 0.01, t1 + 0.01, zb - 0.068, 0.04, db + 0.012, 0.036, 'brass');
        // The flexible bond across the hinges, 300 mm long
        d3.tube([at(t0, 0.42, -re - 0.012 + 2 * back), at(t0 + 0.05, 0.3, -0.12), at(s0 + 0.008, 0.42, -fr - 0.008)], 0.006, 'cu');
        for (const [t, dd] of [[t0, -re - 0.006 + 2 * back], [s0 + 0.008, -fr - 0.003]]) bar(t - 0.016, t + 0.016, 0.4, 0.045, dd, 0.008, 'galv');
      };

      for (const q of segs) {
        const { t0, t1, n } = q;
        // (each corner's post belongs to the side that starts there)
        if (q.k !== 'gate') for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; if (t < L - 1e-6 && (i || t0 < 1e-6 || q === segs[segs.findIndex(v => v.k === 'gate') + 1])) post(t, i === 0 || i === n); }
        if (rail) {
          if (q.k === 'gate') {
            // A chain hooked across, sagging a little: on the drawings a line
            only2d(g.tube([at(t0 + 0.04, H), at(t1 - 0.04, H)], 0.02, 'warn'));
            d3.tube(Array.from({ length: 9 }, (_, i) => at(t0 + re + (GW - 2 * re) * i / 8, H - 0.07 * (1 - (i / 4 - 1) ** 2))), 0.012, 'warn');
            sign((t0 + t1) / 2, H - 0.18, 0.006, 'keepout');
          } else {
            for (const z of [H, H * 0.55]) g.tube([at(t0, z), at(t1, z)], 0.02, q.k === 'iso' ? 'poly' : 'warn');
            for (let i = (n - 1) >> 1; i >= 0; i -= 3) for (const j of i === (n - 1) >> 1 ? [i] : [i, ((n - 1) >> 1) * 2 - i]) if (j < n) sign(t0 + (t1 - t0) * (j + 0.5) / n, H - 0.12, 0.018);
          }
          continue;
        }
        if (q.k === 'gate') { only2d(bar(t0 + 0.04, t1 - 0.04, 0.1, H - 0.14, 0, 0.02, m2, g)); leaf(t0, t1, true); continue; }
        if (q.k === 'iso') {
          // Glass fibre from post to post: a ribbed sheet on two rails of the same
          bar(t0 + re, t1 - re, z0, zT - z0, 0, 0.03, 'poly', g);
          for (const z of [0.25, H - 0.3]) bar(t0 + re, t1 - re, z, 0.08, -0.035, 0.04, 'poly');
          for (let t = t0 + re + 0.1; t < t1 - re - 0.05; t += 0.2) bar(t - 0.02, t + 0.02, z0, zT - z0, 0.021, 0.014, 'poly');
          for (const z of [0.3, H - 0.27]) for (const [t, s] of [[t0, 1], [t1, -1]]) fix.push(at(t + s * (re + 0.05), z, 0.015));
          sign((t0 + t1) / 2, zS, 0.029);
          continue;
        }
        only2d(bar(t0, t1, 0.08, H - 0.1, 0, solid ? 0.03 : 0.02, m2, g));
        if (q.k === 'off') { leaf(t0, t1, false); continue; }
        const c0 = t0 < 1e-6, c1 = t1 > L - 1e-6;
        if (chain) {
          const w = re + 0.016, d = dF + 0.004;
          fill(t0 + w, t1 - w, dF, n);
          for (const z of [zT, zB]) d3.tube([at(t0, z), at(t1, z)], fr, 'galv');
          // Line wires at most 0.9 m apart between the rails
          for (let i = 1, nw = Math.ceil(H / 0.95); i < nw; i++) d3.tube([at(t0 + re, zB + (zT - zB) * i / nw, rl), at(t1 - re, zB + (zT - zB) * i / nw, rl)], 0.0025, 'galv');
          // Each end: the flat bar in the mesh, its bands' bolts, and over 1.83 m the brace rail and its rod
          const nb = Math.max(2, Math.ceil((zT - 0.2) / 0.3) + 1);
          for (const [t, s] of [[t0, 1], [t1, -1]]) {
            bar(t + s * w - 0.0095, t + s * w + 0.0095, z0 + 0.02, H - z0 - 0.04, d, 0.005, 'galv');
            for (let i = 0; i < nb; i++) fix.push(at(t + s * (w - 0.002), 0.13 + (zT - 0.2) * i / (nb - 1), d + 0.002));
            if (H > 1.83 && (n > 1 || s > 0)) {
              const tn = t + s * (t1 - t0) / n, zm = H / 2, A = at(t, 0.2), B = at(tn, zm - 0.05), f = v => A.map((x, i) => x + (B[i] - x) * v);
              d3.tube([at(t, zm), at(tn, zm)], fr, 'galv');
              d3.tube([A, B], 0.005, 'galv'); d3.cylAx(f(0.44), f(0.56), 0.011, 'galv');
            }
          }
        } else if (solid) {
          fill(t0, t1, dF, n);
          for (let i = 0, nr = Math.ceil(H / 1.85); i <= nr; i++) bar(t0, t1, z0 - 0.01 + (H - z0 - 0.02) * i / nr, 0.04, 0, 0.044, 'galv');
        } else {
          fill(t0 - (c0 ? 0.034 : 0), t1 + (c1 ? 0.034 : 0), dF, n);
          if (c0) clamp(-back, 2 * rl);
          if (c1) clamp(L + back, 2 * rl);
        }
        // A danger plate on every third panel, the first in the middle one
        const mid = (n - 1) >> 1;
        for (let i = mid % 3; i < n; i += 3) if ((t1 - t0) / n > 0.6) sign(t0 + (t1 - t0) * (i + 0.5) / n, zS, dF + dS);
      }
      if (fix.length) bolts(g, fix, out, chain ? 0.008 : 0.01).plain = true;

      if (gated) {
        // Its swing on the plan, outwards, so somebody inside can push it open
        const h = at(tg0 + 0.04, 0), pts = [];
        for (let i = 0; i <= 10; i++) { const w = i / 10 * Math.PI / 2; pts.push([h[0] + (GW - 0.08) * (ux * Math.cos(w) + ox * Math.sin(w)), h[1] + (GW - 0.08) * (uy * Math.cos(w) + oy * Math.sin(w)), 0.01]); }
        g.tube(pts, 0.01, 'sym').planOnly = true;
        g.tube([[h[0], h[1], 0.01], pts[10]], 0.01, 'sym').planOnly = true;
      }
      // The kerb, 300 mm wide and 150 mm deep, its top falling to the ground on both sides; it runs on under the gate
      if (!rail) {
        const e = k === 's' || k === 'n' ? 0.15 : -0.15;
        if (L + 2 * e > 0) noWalk(d3.ext(at(-e, 0), [ux, uy, 0], L + 2 * e, [[-0.15, -0.15], [0.004, -0.15], [0.03, -0.06], [0.03, 0.06], [0.004, 0.15], [-0.15, 0.15]], 'conc', { u: [0, 0, 1] }));
      }
    }
    for (const [p, i, r] of tails) {
      // The lug stands out from the post, its hole across it, and the cable's palm is bolted to its side
      const yaw = Math.atan2(i[1], i[0]), on = (f, s, z) => [p[0] + i[0] * f - i[1] * s, p[1] + i[1] * f + i[0] * s, z], c = on(r + 0.018, 0, 0), e = on(r + 0.02, 0.006, 0);
      d3.box(c[0], c[1], 0.27, 0.044, 0.006, 0.07, 'galv', yaw);
      d3.box(e[0], e[1], 0.275, 0.026, 0.006, 0.055, 'brass', yaw);
      bolts(g, [on(r + 0.02, 0.009, 0.31)], [-i[1], i[0], 0], 0.008);
      d3.tube([on(r + 0.02, 0.0095, 0.285), on(r + 0.02, 0.0095, -0.6)], 0.0055, 'cu').earthTail = true;
    }
    return { prims: g.p, term: {}, foot: { x: hx, y: hy } };
  },
});
