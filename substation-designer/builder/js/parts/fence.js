/* Security fence (fence): one component of the library, in a file of its own (library.js gathers
   them). A piece is one straight run between two points, drawn like a road; perimeter.js works out
   how the pieces meet, which side of each is outside and where a gate stands in it.

   Height. The fence of an outdoor station is at least 1.8 m high (IEC 61936-1, 7.2.6) and 2.5 m in
   Australia (AS 2067), without the barbed wire; 2.4 to 3 m with an outrigger is what the utilities build.

   What fills it:

     chain link      50 mm mesh of 3.15 mm wire on the outside of round posts 3 m apart, a rail
                     through the caps of the line posts, a tension wire along the bottom and line
                     wires between. Where a run ends, a stouter post takes the mesh's pull through a
                     flat bar and a band every 300 mm, and a brace rail and a truss rod carry it on
                     to the next post (ASTM F567).
     welded panels   50 x 200 mm of 5 mm wire stiffened by V folds, clamped to square posts 2.5 m apart
     fine mesh       76.2 x 12.7 mm of 4 mm wire ("358"), too close for a finger or a cutter, under a
                     clamp bar bolted to every post
     palisade        steel pales 155 mm apart with triple points, on two angle rails between I-section
                     posts 2.75 m apart
     concrete wall   precast panels 400 mm deep dropped between H-section posts 2.4 m apart, a coping
                     on top

   The posts are sized by the wind on what they carry, as a barrier fence's are (barrier.js).

   Along the top, five strands of barbed wire on arms that lean outwards at 45 degrees, on arms both
   ways, or a coil of razor wire. A concrete plinth under the mesh stops anyone digging under it. The
   end posts and every fifth line post are bonded to the earth grid. A danger sign faces out about
   every 40 m. */

import { def, Geo, riser } from './common.js';
import { Detail, bolts, placard } from './detail.js';
import { I, L as angleL } from './shapes.js';
import { fenceSteel } from './barrier.js';

// The posts' greatest spacing by what fills the fence, m
export const PITCH = { chain: 3, weld: 2.5, fine: 2.5, pal: 2.75, wall: 2.4 };
// The arms: 0.6 m long at 45 degrees, and the strands on each
export const ARM = 0.6 * Math.SQRT1_2, STRANDS = 5;
const SIGN = 40;          // one sign about this often, m
export const FILLS = [['chain', 'Chain link, 50 mm'], ['weld', 'Welded panels, 50 x 200 mm'], ['fine', 'Anti-climb mesh, 76 x 13 mm'], ['pal', 'Steel palisade'], ['wall', 'Precast concrete panels']];

/* The mesh, pales or panels of a run from x0 to x1 (its post line y = 0, its outside at -out): also
   used for a gate's leaf. at: how far out of the post line it lies. */
export function fillRun(g, x0, x1, z0, H, fill, { at = 0, out = 1, m } = {}) {
  const d = new Detail(g), L = x1 - x0, y = -out * at;
  if (L < 0.02) return;
  const flat = (z, h, t, mat) => d.box((x0 + x1) / 2, y, z, L, t, h, mat);
  if (fill === 'chain') flat(z0, H - z0, 0.003, 'chain');
  else if (fill === 'fine') flat(z0, H - z0, 0.003, 'weldf');
  else if (fill === 'weld') {
    // One V fold for each 0.6 m of height, 100 mm high and 30 mm deep, outwards
    const n = Math.max(2, Math.round((H - z0) / 0.6));
    let z = z0;
    for (let i = 0; i <= n; i++) {
      const zf = i < n ? z0 + 0.25 + (H - z0 - 0.5) * i / (n - 1) : H + 0.05;
      flat(z, zf - 0.05 - z, 0.003, 'weld');
      // (across: up the fence, then out of it)
      if (i < n) d.ext([x0, y, zf], [1, 0, 0], L, [[-0.05, -0.0015], [0, 0.0285], [0.05, -0.0015], [0.05, 0.0015], [0, 0.0315], [-0.05, 0.0015]].map(([a, b]) => [a, b * out]), 'weld', { u: [0, 0, 1], noWalk: true });
      z = zf + 0.05;
    }
  } else if (fill === 'pal') {
    const n = Math.max(1, Math.round(L / 0.155)), w = 0.034;
    const h = H - z0, pg = [[-w, 0], [w, 0], [w, h - 0.12], [w * 1.25, h - 0.03], [w * 0.4, h - 0.09], [0, h], [-w * 0.4, h - 0.09], [-w * 1.25, h - 0.03], [-w, h - 0.12]];
    for (let i = 0; i < n; i++) d.ext([x0 + L * (i + 0.5) / n, y + 0.0015, z0], [0, -1, 0], 0.003, pg, m || 'galv', { u: [1, 0, 0] });
  } else if (fill === 'sheet') {
    flat(z0, H - z0, 0.003, m || 'paint');
    const n = Math.max(1, Math.floor(L / 0.2)), pg = [[-0.035, 0], [-0.02, -0.02], [0.02, -0.02], [0.035, 0]].map(([a, b]) => [a, b * out]);
    for (let i = 0; i < n; i++) d.ext([(x0 + x1) / 2 + (i - (n - 1) / 2) * L / n, y, z0], [0, 0, 1], H - z0, out > 0 ? pg : pg.slice().reverse(), m || 'paint', { u: [1, 0, 0], noWalk: true });
  }
}

def({
  type: 'fence', name: 'Security fence', short: 'Fence', group: 'site', desig: 'FN1', kind: 'item', route: true,
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 0.5, max: 2000, step: 0.1, def: () => 24, hide: true },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 6, step: 0.1, def: () => 2.5, tip: (R, c) => (c && c.basis === 'au' ? 'At least 2.5 m (AS 2067)' : 'At least 1.8 m (IEC 61936-1)') + ', without the barbed wire.' },
    { k: 'fill', label: 'Built of', opts: FILLS, def: () => 'chain', tipOpts: {
      chain: 'the cheapest, and the easiest to cut.',
      weld: 'stiff panels that stay flat without a top rail.',
      fine: 'no finger or bolt cutter fits the opening.',
      pal: 'hard to climb and slow to cut.',
      wall: 'hides the yard and stops a vehicle or a fire better than mesh.' } },
    { k: 'top', label: 'Along the top', opts: [['out', 'Barbed wire, leaning out'], ['y', 'Barbed wire, leaning both ways'], ['coil', 'Razor wire coil'], ['none', 'Nothing']], def: () => 'out' },
    { k: 'plinth', label: 'Concrete plinth', opts: [['yes', 'Under the mesh'], ['no', 'None']], def: () => 'yes', when: P => P.fill !== 'wall', tip: 'Stops anyone digging under.' },
    { k: 'signs', label: 'Danger signs', opts: [['yes', 'Every 40 m'], ['no', 'None']], def: () => 'yes' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'off' }],
  build(P, ctx) {
    const g = new Geo(), d = new Detail(g), N = (ctx && ctx.net) || {}, out = N.out < 0 ? -1 : 1, X = P.L / 2, H = P.H, fill = P.fill;
    const E = N.ends || [{ kind: 'dead', own: true, mit: 0 }, { kind: 'dead', own: true, mit: 0 }];
    const wall = fill === 'wall', pal = fill === 'pal', chain = fill === 'chain', S = fenceSteel('mesh', chain ? 'chain' : fill === 'fine' ? 'fine' : 'weld', H);
    const rl = S.line[0] / 2000, re = S.end[0] / 2000, only2d = q => { if (q) q.only2d = true; return q; }, only3d = q => { if (q) q.only3d = true; return q; };
    const zT = H - 0.021, zB = P.plinth === 'yes' && !wall ? 0.12 : 0.06, arms = P.top === 'out' ? [1] : P.top === 'y' ? [1, -1] : [];
    // y at o out of the line, positive outwards
    const Y = o => -out * o;
    const bar = (x0, x1, z, h, o, t, m) => d.box((x0 + x1) / 2, Y(o), z, x1 - x0, t, h, m);

    // The runs between the gates that stand in it
    const cuts = (N.gaps || []).slice().sort((a, b) => a[0] - b[0]), runs = [];
    let x = -X;
    for (const [a, b] of [...cuts, [X, X]]) { if (a - x > 0.05) runs.push([x, a]); x = Math.max(x, b); }
    let len = 0;
    const heads = [];           // bolt heads on the outside

    for (const [x0, x1] of runs) {
      const L = x1 - x0, n = Math.max(1, Math.ceil(L / PITCH[fill] - 0.1)), first = x0 < -X + 1e-6, last = x1 > X - 1e-6;
      len += L;
      // How each end of the run is held: its own end of the piece, or a gate's post
      const ends = [first ? E[0] : { kind: 'gate' }, last ? E[1] : { kind: 'gate' }];
      const taut = ends.map(e => e.kind !== 'through');          // a run that ends here pulls on its post
      const mit = k => (ends[k].mit || 0) * (k ? 1 : -1);
      // The drawings' run: a thin panel from post to post
      only2d(g.box((x0 + x1) / 2, 0, zB, L, wall ? 0.06 : 0.02, H - zB, 'fence'));

      for (let i = 0; i <= n; i++) {
        const px = x0 + L * i / n, k = i === 0 ? 0 : i === n ? 1 : -1, e = k >= 0 ? ends[k] : null, end = k >= 0 && taut[k];
        if (e && (e.kind === 'gate' || !e.own)) continue;                     // another piece's post stands here
        const sx = k === 1 ? -1 : 1;
        if (wall) {
          // An H-section post, its grooves holding the panels
          only2d(g.box(px, 0, 0, 0.16, 0.16, H + 0.05, 'conc'));
          if (end) d.box(px, 0, -0.2, 0.18, 0.18, H + 0.25, 'conc');
          else d.ext([px, 0, -0.2], [0, 0, 1], H + 0.25, I(0.16, 0.16, 0.06, 0.05), 'conc', { u: [1, 0, 0] });
        } else if (pal) {
          only2d(g.box(px, 0, 0, 0.055, 0.1, H + 0.02, 'galv'));
          d.ext([px, 0, -0.1], [0, 0, 1], H + 0.12, I(0.1, 0.055, 0.0045, 0.0057), 'galv', { u: [1, 0, 0] });
        } else if (chain) {
          const r = end ? re : rl, h = end ? H + 0.03 : zT;
          if (!end) g.cyl(px, 0, 0, r, h, 'galv');
          else {
            only2d(g.cyl(px, 0, 0, r, h, 'galv'));
            const b = r + 0.004, prof = [[0, r]], nb = Math.max(2, Math.ceil((zT - 0.2) / 0.3) + 1);
            for (let j = 0; j < nb; j++) { const z = 0.16 + (zT - 0.23) * j / (nb - 1); prof.push([z - 0.012, r], [z - 0.012, b], [z + 0.012, b], [z + 0.012, r]); }
            prof.push([H - 0.012, r], [H - 0.012, b], [H + 0.008, b], [H + 0.022, r * 0.7], [H + 0.03, 0]);
            d.rev([px, 0, 0], [0, 0, 1], prof, 'galv', 10);
          }
          if (!end) d.cylAx([px - 0.02, 0, zT], [px + 0.02, 0, zT], 0.027, 'galv');       // the cap the top rail runs through
        } else {
          g.box(px, 0, 0, 2 * rl, 2 * rl, H + 0.02, 'galv');
          d.box(px, 0, H + 0.018, 2 * rl + 0.004, 2 * rl + 0.004, 0.005, 'galv');
          // What holds the panel: a clip and bolt, or a clamp bar the height of it with twin bolts
          const w = 0.08, nb = Math.max(2, Math.ceil((H - 0.2) / 0.4) + 1), fine = fill === 'fine';
          if (fine) bar(px - w / 2, px + w / 2, zB, H - zB, rl + 0.0085, 0.005, 'galv');
          for (let j = 0; j < nb; j++) for (const s of fine ? [-0.026, 0.026] : [0]) heads.push([px + s, Y(rl + (fine ? 0.011 : 0.007)), zB + 0.08 + (H - zB - 0.16) * j / (nb - 1)]);
        }
        if (!wall) d.cyl(px, 0, 0, end ? 0.17 : 0.13, 0.04, 'conc');         // the top of its footing
        if (!wall && (end || i % 5 === 0)) riser(g, px, -Y(1) * ((end ? re : rl) + 0.012), 0.5, 0, -Y(1));
        // The arm the barbed wire is on: square to the fence, or along the middle of a corner
        for (const a of arms) {
          const m = k >= 0 && e.kind === 'corner' ? mit(k) * a : 0, z = (wall ? H : zT) - 0.02;
          d.cylAx([px, 0, z], [px + m * ARM, Y(a * ARM), z + ARM], 0.017, 'galv');
        }
        // A chain link end: the flat bar in the mesh, the brace rail and its rod to the next post
        if (chain && end) brace(px, sx, L / n, n);
      }
      // A gate's post takes the pull too
      if (chain) for (const k of [0, 1]) if (ends[k].kind === 'gate' || (taut[k] && !ends[k].own)) brace(k ? x1 : x0, k ? -1 : 1, L / n, n, 0.08);
      function brace(px, s, bay, bays, off) {
        const w = (off || re) + 0.016;
        bar(Math.min(px + s * (w - 0.0095), px + s * (w + 0.0095)), Math.max(px + s * (w - 0.0095), px + s * (w + 0.0095)), zB + 0.03, zT - zB - 0.04, rl + 0.007, 0.005, 'galv');
        if (bays < 2 && s < 0) return;
        const xn = px + s * bay, zm = H / 2, A = [px, 0, zB + 0.1], B = [xn, 0, zm - 0.05], f = v => A.map((q, j) => q + (B[j] - q) * v);
        d.tube([[px, 0, zm], [xn, 0, zm]], 0.0168, 'galv');
        d.tube([A, B], 0.005, 'galv');
        d.cylAx(f(0.44), f(0.56), 0.011, 'galv');
      }

      // What fills it
      if (wall) {
        const nc = Math.max(1, Math.round(H / 0.4)), h = H / nc;
        d.box((x0 + x1) / 2, 0, -0.1, L, 0.04, H + 0.1, 'rubber');           // (what shows as the shadow in the joints)
        for (let j = 0; j < nc; j++) d.box((x0 + x1) / 2, 0, j * h + 0.006, L, 0.05, h - 0.012, 'conc').noWalk = true;
        d.box((x0 + x1) / 2, 0, H, L, 0.2, 0.06, 'conc');
      } else if (pal) {
        for (const z of [0.35, H - 0.45]) d.ext([x0, Y(0.1), z], [1, 0, 0], L, angleL(0.05, 0.05, 0.006).map(([a, b]) => [a, -b * out]), 'galv', { u: [0, 0, 1] });
        fillRun(g, x0 + 0.02, x1 - 0.02, zB, H + 0.02, 'pal', { at: 0.103, out });
      } else if (chain) {
        const i0 = taut[0] ? re + 0.016 : 0, i1 = taut[1] ? re + 0.016 : 0;
        fillRun(g, x0 + i0, x1 - i1, zB - 0.02, H, 'chain', { at: rl + 0.003, out });
        d.tube([[x0, 0, zT], [x1, 0, zT]], 0.021, 'galv');
        for (let j = 0, nw = Math.max(1, Math.ceil(H / 0.95)); j < nw; j++) d.tube([[x0, Y(rl), zB + 0.03 + (zT - zB) * j / nw], [x1, Y(rl), zB + 0.03 + (zT - zB) * j / nw]], j ? 0.0025 : 0.004, 'galv');
      } else fillRun(g, x0 + (first ? mit(0) * rl : 0), x1 + (last ? mit(1) * rl : 0), zB - 0.02, H, fill, { at: rl + 0.004, out });

      // Its plinth, and what runs along the top
      if (P.plinth === 'yes' && !wall) d.box((x0 + x1) / 2, 0, -0.3, L + (first ? 0.1 * Math.min(1, Math.abs(E[0].mit || 0)) : 0) + (last ? 0.1 * Math.min(1, Math.abs(E[1].mit || 0)) : 0), 0.2, 0.4, 'conc').noWalk = true;
      const zt = (wall ? H : zT) - 0.02;
      for (const a of arms) for (let j = 1; j <= STRANDS; j++) {
        const o = a * ARM * j / STRANDS;
        d.tube([[x0 + (first ? mit(0) * o : 0), Y(o), zt + Math.abs(o)], [x1 + (last ? mit(1) * o : 0), Y(o), zt + Math.abs(o)]], 0.005, 'steelw');
      }
      if (P.top === 'coil') {
        const R = 0.22, pitch = 0.3, zc = (wall ? H + 0.06 : H) + R * 0.95, turns = Math.max(1, Math.round((L - 0.1) / pitch)), pts = [];
        for (let j = 0; j <= turns * 10; j++) { const t = j / 10 * 2 * Math.PI; pts.push([x0 + 0.05 + (L - 0.1) * j / (turns * 10), R * Math.cos(t), zc + R * Math.sin(t)]); }
        d.tube(pts, 0.0035, 'steelw');
        for (const [o, z] of [[0, zc - R], [0.15, zc - 0.16], [-0.15, zc - 0.16]]) d.tube([[x0, Y(o), z], [x1, Y(o), z]], 0.004, 'steelw');
        only2d(g.tube([[x0, 0, zc], [x1, 0, zc]], 0.01, 'steelw'));
      }
    }
    if (heads.length) { const b = bolts(g, heads, [0, -out, 0], 0.01); if (b) b.plain = true; }

    // The danger signs: outside, off the plan, and never on a gate
    if (P.signs === 'yes') {
      const n = Math.max(P.L >= 20 ? 1 : 0, Math.round(P.L / SIGN)), z = Math.min(1.5, H - 0.3), o = wall ? 0.026 : pal ? 0.112 : chain ? rl + 0.006 : rl + 0.044;
      for (let i = 0; i < n; i++) {
        let sx = -X + P.L * (i + 0.5) / n;
        const c = cuts.find(q => sx > q[0] - 0.4 && sx < q[1] + 0.4);
        if (c) sx = sx - c[0] < c[1] - sx && c[0] - 0.6 > -X ? c[0] - 0.6 : c[1] + 0.6;
        if (sx > X - 0.3 || sx < -X + 0.3) continue;
        const q = g.box(sx, Y(o), z - 0.15, 0.45, 0.008, 0.3, 'sign'); q.noPlan = true;
        placard(g, [sx, Y(o + 0.005), z], [0, -out, 0], 0.45, 0.3, 'keepout');
      }
    }
    return { prims: g.p, term: {}, nolabel: P.tag !== 'on', len, foot: { x: X, y: 0.1 } };
  },
});
