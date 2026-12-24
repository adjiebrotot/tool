/* Gate (gate): one component of the library, in a file of its own (library.js gathers them). It
   stands in a security fence, which opens for it (perimeter.js), or on its own.

   Its width is from post to post. A transformer on a low loader needs 6 m or more; a person's gate
   is 1.2 m clear. +y is the inside of the site, -y the road.

     swing     one or two leaves of steel tube with a rail across and a brace up from the hinge, on
               strap hinges; each leaf bolts down into a socket and the two are held by a slide bolt
               with a padlock. A leaf needs the ground it swings over: level, and clear of plant.
     sliding   one leaf on two wheels along a ground rail behind the fence, held upright by rollers on
               a guide post. It wants as much straight fence beside it as it is wide, and no room to swing.
     pedestrian  one narrow leaf with a closer and a lock, usually next to the vehicle gate

   The posts are square hollow section with a cap, a size up from the fence's, each in its own
   footing and bonded to the earth grid; a flexible bond crosses the hinges (or the rail earths the
   sliding leaf), because a hand is on the gate when a fault flows (AS 2067, IEC 61936-1 clause 10). */

import { def, Geo, riser } from './common.js';
import { Detail, bolts, hatch, placard } from './detail.js';
import { fillRun } from './fence.js';

export const GATE_FILLS = [['chain', 'Chain link, 50 mm'], ['weld', 'Welded panels, 50 x 200 mm'], ['fine', 'Anti-climb mesh, 76 x 13 mm'], ['pal', 'Steel palisade'], ['sheet', 'Steel sheet']];
export const postOf = P => (P.kind === 'ped' || (P.kind === 'swing' && P.W <= 1.8) ? 0.1 : 0.15);
const WIDTH = { swing2: 6, swing: 4, slide: 6, ped: 1.3 };
const TAIL = 0.45;        // how far a sliding leaf runs on past its opening, for the rollers

def({
  type: 'gate', name: 'Gate', short: 'Gate', group: 'site', desig: 'GT1', kind: 'item',
  grips: { x: 'W', z: { k: 'H' } },
  params: [{ k: 'kind', label: 'Opens', opts: [['swing2', 'Two leaves, swinging'], ['swing', 'One leaf, swinging'], ['slide', 'Sliding'], ['ped', 'Pedestrian']], def: () => 'swing2' },
    { k: 'W', label: 'Width', unit: 'm', min: 0.9, max: 20, step: 0.1, def: (c, P) => WIDTH[P.kind], tip: 'From post to post. Transformer delivery takes 6 m or more.' },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 6, step: 0.1, def: () => 2.5 },
    { k: 'fill', label: 'Built of', opts: GATE_FILLS, def: () => 'chain' },
    { k: 'open', label: 'Swings', opts: [['in', 'Into the site'], ['out', 'Out to the road']], def: () => 'in', when: P => P.kind !== 'slide', tipOpts: { out: 'it sweeps the road, so allow for a waiting vehicle.' } },
    { k: 'hand', label: 'Hinge or slide side', opts: [['l', 'Left, from outside'], ['r', 'Right, from outside']], def: () => 'l', when: P => P.kind !== 'swing2' },
    { k: 'drive', label: 'Worked', opts: [['man', 'By hand'], ['mot', 'By a motor']], def: (c, P) => (P.kind === 'slide' ? 'mot' : 'man'), when: P => P.kind !== 'ped' },
    { k: 'acc', label: 'Access control', opts: [['none', 'Padlock only'], ['card', 'Card reader'], ['com', 'Card reader and intercom']], def: (c, P) => (P.kind === 'ped' ? 'card' : 'none') },
    { k: 'barb', label: 'Barbed wire on top', opts: [['yes', 'Four strands'], ['no', 'None']], def: () => 'yes' },
    { k: 'board', label: 'Site name board', opts: [['none', 'None'], ['l', 'On the left, from outside'], ['r', 'On the right, from outside']], def: () => 'none' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'off' }],
  build(P, ctx) {
    const g = new Geo(), d = new Detail(g), N = (ctx && ctx.net) || {}, W = P.W, H = P.H, X = W / 2, ps = postOf(P), slide = P.kind === 'slide', ped = P.kind === 'ped';
    const only2d = q => { if (q) q.only2d = true; return q; }, plan = q => { if (q) q.planOnly = true; return q; };
    const zp = H + (ped ? 0.15 : 0.3), share = N.share || [], leaves = [];
    const sIn = P.open === 'out' ? -1 : 1, hs = P.hand === 'r' ? 1 : -1;      // the side it is hung on, or slides to

    // The posts, each on its footing; one that the gate beside it stands on too is that gate's to draw
    for (const k of [0, 1]) {
      const x = k ? X : -X;
      if (share[k]) continue;
      g.box(x, 0, 0, ps, ps, zp, 'galv');
      d.box(x, 0, zp, ps + 0.012, ps + 0.012, 0.012, 'galv');
      d.box(x, 0, zp + 0.012, ps * 0.6, ps * 0.6, 0.012, 'galv');
      d.box(x, 0, -0.2, ps + 0.3, ps + 0.3, 0.24, 'conc');
      riser(g, x, -ps / 2 - 0.012, 0.5, 0, -1);
    }

    /* A leaf from its hung edge x0 to its free edge x1, y0 its middle: the frame, what fills it, the wire
       on top and its sign. All of it moves, so each piece says which leaf it is on. */
    const leaf = (x0, x1, y0, how, i) => {
      const n0 = g.p.length, s = Math.sign(x1 - x0), L = Math.abs(x1 - x0), a = Math.min(x0, x1), b = Math.max(x0, x1);
      const fr = ped ? 0.021 : 0.026, zb = how === 'slide' ? 0.2 : 0.1, zt = H - 0.04, zm = zb + (zt - zb) * 0.48, P3 = (x, z, y = 0) => [x, y0 + y, z];
      only2d(g.box((a + b) / 2, y0, zb, L, 0.03, zt - zb, 'fence'));
      const tb = (p, q, r = fr) => d.tube([p, q], r, 'gate');
      if (how === 'slide') {
        // A box section along the bottom that the wheels and the rack are on
        d.box((a + b) / 2, y0, zb - 0.06, L, 0.08, 0.12, 'gate');
        d.tube([P3(a + fr, zb), P3(a + fr, zt), P3(b - fr, zt), P3(b - fr, zb)], fr, 'gate');
      } else d.tube([P3(a + fr, zb), P3(a + fr, zt), P3(b - fr, zt), P3(b - fr, zb), P3(a + fr - fr, zb)], fr, 'gate');
      tb(P3(a + fr, zm), P3(b - fr, zm), fr * 0.8);
      // Uprights no more than 2.2 m apart, and in each panel a brace up from the hung side
      const np = Math.max(1, Math.ceil(L / 2.2)), xAt = j => x0 + (x1 - x0) * j / np;
      for (let j = 1; j < np; j++) tb(P3(xAt(j), zb), P3(xAt(j), zt), fr * 0.8);
      if (L > 1.5) for (let j = 0; j < np; j++) tb(P3(xAt(j) + s * fr, zb + fr), P3(xAt(j + 1) - s * fr, zm - fr * 0.5), fr * 0.6);
      const face = fr + 0.004;
      fillRun(g, a + 0.01, b - 0.01, zb + 0.01, P.fill === 'pal' ? H + 0.05 : zt, P.fill, { at: face - y0, out: 1, m: P.fill === 'sheet' ? 'paint' : undefined });
      if (P.barb === 'yes') {
        const nu = Math.max(2, np + 1), z1 = zt + 0.45;
        for (let j = 0; j < nu; j++) { const x = a + 0.03 + (L - 0.06) * j / (nu - 1); d.tube([P3(x, zt), P3(x, z1)], 0.011, 'gate'); }
        for (const k of [1, 2, 3, 4]) d.tube([P3(a + 0.02, zt + 0.105 * k), P3(b - 0.02, zt + 0.105 * k)], 0.004, 'steelw');
      }
      const zs = Math.min(1.55, H - 0.4), sw = Math.min(0.45, L - 0.3), q = P.fill === 'weld' ? 0.032 : P.fill === 'sheet' ? 0.0205 : 0.0025;
      const c = [(a + b) / 2, y0 - face - q, zs];
      const pl = placard(g, [c[0], c[1] - 0.004, zs], [0, -1, 0], sw, 0.3, 'keepout', { back: 'sign' });
      only2d(g.box(c[0], c[1], zs - pl.h / 2, pl.w, 0.008, pl.h, 'sign')).noPlan = true;

      if (how === 'swing') {
        const post = Math.sign(x0) * X, gap = [post + s * ps / 2, x0];         // from the post's face to the leaf's edge
        for (const z of H > 2.2 && !ped ? [0.35, H / 2 + 0.1, H - 0.35] : [0.35, H - 0.35]) {
          // A strap round the stile, its eye over the pin on the post
          d.box((gap[0] + x0) / 2 + s * 0.05, y0, z - 0.03, Math.abs(gap[1] - gap[0]) + 0.1, 0.012, 0.06, 'galv');
          d.cyl(gap[0] + s * 0.03, y0, z - 0.06, 0.018, 0.12, 'galv');
          d.cyl(gap[0] + s * 0.03, y0, z - 0.085, 0.011, 0.17, 'steelw');
          d.box(gap[0] + s * 0.004, y0, z - 0.06, 0.008, 0.08, 0.12, 'galv');
        }
        // The flexible bond across the hinge
        d.tube([[gap[0], y0 + 0.03, 0.52], [gap[0] + s * 0.03, y0 + 0.11, 0.42], [x0 + s * fr, y0 + fr, 0.52]], 0.007, 'cu');
        if (P.drive === 'mot' && !ped) {
          // The operator: a ram from a bracket on the post to one on the leaf's rail, inside
          const p = [gap[0] - s * 0.02, y0 + 0.13, zm], e = [x0 + s * Math.min(1.1, L * 0.55), y0 + fr + 0.04, zm], m = p.map((v, j) => v + (e[j] - v) * 0.62);
          d.cylAx(p, m, 0.05, 'paint'); d.cylAx(m, e, 0.016, 'steelw');
          d.box(e[0], y0 + fr + 0.02, zm - 0.05, 0.08, 0.05, 0.1, 'galv');
        }
      }
      for (let j = n0; j < g.p.length; j++) g.p[j].leaf = i;
      return { fr, zb, zt, zm };
    };
    // Bolts and locks at a free edge x1 (s points on from the hinge to it)
    const bolt = (x1, s, y0, i, main, pair) => {
      const n0 = g.p.length, fr = 0.026, y = y0 + fr + 0.02, xs = x1 - s * 0.09;
      if (pair) {
        // A drop bolt down the inside of the stile into its socket, with a handle to lift it by
        d.cyl(xs, y, 0.01, 0.01, 0.95, 'steelw');
        for (const z of [0.18, 0.8]) d.box(xs, y - 0.01, z, 0.05, 0.05, 0.03, 'galv');
        d.cylAx([xs, y, 0.94], [xs - s * 0.1, y, 0.94], 0.009, 'steelw');
      }
      if (main) {
        // The slide bolt across the meeting stiles or into the post, and its padlock
        const z = 1.08, far = x1 + s * (pair ? 0.14 : 0.1);
        d.cylAx([x1 - s * 0.24, y + 0.012, z], [far, y + 0.012, z], 0.011, 'steelw');
        for (const x of [x1 - s * 0.2, x1 - s * 0.05]) d.box(x, y, z - 0.03, 0.03, 0.045, 0.06, 'galv');
        d.cylAx([x1 - s * 0.21, y + 0.012, z], [x1 - s * 0.21, y + 0.075, z], 0.008, 'steelw');
        d.box(x1 - s * 0.13, y + 0.03, z - 0.075, 0.05, 0.024, 0.045, 'brass');
        d.ringAx([x1 - s * 0.13, y + 0.03, z - 0.02], [0, 1, 0], 0.016, 0.004, 'steelw', [6, 12]);
      }
      for (let j = n0; j < g.p.length; j++) g.p[j].leaf = i;
    };
    const swing = (x0, x1, i) => {
      // On the plan: the arc of its free edge and the leaf standing open
      const s = Math.sign(x1 - x0), L = Math.abs(x1 - x0), pts = [];
      for (let k = 0; k <= 12; k++) { const t = k / 12 * Math.PI / 2; pts.push([x0 + s * L * Math.cos(t), sIn * L * Math.sin(t), 0.01]); }
      const n0 = g.p.length;
      plan(g.tube(pts, 0.01, 'sym')); plan(g.tube([[x0, 0, 0.01], [x0, sIn * L, 0.01]], 0.01, 'sym'));
      for (let j = n0; j < g.p.length; j++) g.p[j].leaf = i;
      leaves.push({ h: [x0, 0], d: [s, 0], i: [0, sIn], len: L });
    };

    const g0 = ps / 2 + 0.05;           // from a post's middle to a hung leaf's edge
    if (P.kind === 'swing2') {
      for (const [i, s] of [[0, 1], [1, -1]]) {
        const x0 = -s * (X - g0), x1 = -s * 0.012;
        leaf(x0, x1, 0, 'swing', i); bolt(x1, s, 0, i, i === 0, true); swing(x0, x1, i);
      }
      // The sockets the drop bolts go down into
      d.box(0, 0.046, -0.15, 0.5, 0.25, 0.16, 'conc');
      for (const s of [-1, 1]) d.cyl(s * 0.102, 0.046, 0.005, 0.02, 0.008, 'galv');
    } else if (slide) {
      // It slides to hs, behind the fence: a rail on a ground beam, from the far post to where the leaf ends open
      const y0 = ps / 2 + 0.11, near = -hs * (X - ps / 2 - 0.02), tail = hs * (X + TAIL), rail = [near, hs * (X + W + 0.1)], L = Math.abs(tail - near);
      const c = (rail[0] + rail[1]) / 2, RL = Math.abs(rail[1] - rail[0]);
      only2d(g.box(c, y0, 0, RL, 0.3, 0.01, 'conc'));
      d.box(c, y0, -0.3, RL + 0.2, 0.3, 0.31, 'conc');
      d.box(c, y0, 0.01, RL, 0.05, 0.006, 'steelw'); d.cylAx([rail[0], y0, 0.018], [rail[1], y0, 0.018], 0.01, 'steelw');
      const F = leaf(near, tail, y0, 'slide', 0), n0 = g.p.length;
      for (const x of [near + hs * 0.55, tail - hs * 0.55]) {
        d.cylAx([x, y0 - 0.018, 0.088], [x, y0 + 0.018, 0.088], 0.062, 'steelw');
        for (const s of [-1, 1]) d.box(x, y0 + s * 0.028, 0.06, 0.16, 0.008, 0.12, 'galv');
      }
      if (P.drive === 'mot') { d.box((near + tail) / 2, y0 + 0.052, 0.15, L - 0.2, 0.022, 0.03, 'steelw'); }
      d.tube([[near + hs * 0.012, y0, 0.9], [near + hs * 0.012, y0 - 0.08, 0.9], [near + hs * 0.012, y0 - 0.08, 1.1], [near + hs * 0.012, y0, 1.1]], 0.009, 'steelw');
      for (let j = n0; j < g.p.length; j++) g.p[j].leaf = 0;
      // The guide post and the rollers that hold the leaf upright, on the post it runs past
      const xg = hs * (X + 0.02), yg = y0 + 0.16;
      g.box(xg, yg, 0, 0.1, 0.1, H + 0.02, 'galv');
      d.box(xg, yg, -0.2, 0.35, 0.35, 0.24, 'conc');
      d.box(xg, (y0 + yg) / 2 - 0.02, H + 0.02, 0.12, yg - y0 + 0.2, 0.012, 'galv');
      for (const s of [-1, 1]) { d.cyl(xg, y0 + s * (F.fr + 0.026), F.zt - 0.05, 0.024, 0.07, 'poly'); d.cyl(xg, y0 + s * (F.fr + 0.026), F.zt + 0.02, 0.007, H + 0.02 - F.zt - 0.02, 'steelw'); }
      // The catch on the far post, a V the leaf runs into
      const xc = near - hs * 0.01;
      for (const z of [0.6, H - 0.4]) {
        for (const s of [-1, 1]) d.box(xc, y0 + s * 0.04, z, 0.12, 0.006, 0.08, 'galv');
        d.box(xc - hs * 0.057, y0, z, 0.006, 0.086, 0.08, 'galv');
        d.box(xc - hs * 0.03, (y0 - 0.04 + ps / 2) / 2, z + 0.02, 0.05, y0 - 0.04 - ps / 2 + 0.01, 0.05, 'galv');
      }
      // The stop at the end of the rail
      d.box(rail[1], y0, 0.01, 0.05, 0.12, 0.14, 'warn');
      if (P.drive === 'mot') {
        const xm = hs * (X + 0.42), ym = y0 + 0.28;
        d.box(xm, ym, -0.15, 0.55, 0.45, 0.2, 'conc');
        only2d(g.box(xm, ym, 0.05, 0.36, 0.26, 0.42, 'paint'));
        d.box(xm, ym, 0.05, 0.36, 0.26, 0.42, 'paint'); d.box(xm, ym, 0.47, 0.32, 0.22, 0.03, 'paintd');
        hatch(g, [xm, ym + 0.131, 0.13], [0, 1, 0], 0.24, 0.26);
        d.cylAx([xm, ym - 0.13, 0.165], [xm, ym - 0.2, 0.165], 0.045, 'steelw');
        // Its lamp, on the guide post
        d.cyl(xg, yg, H + 0.032, 0.05, 0.02, 'paintd'); d.cyl(xg, yg, H + 0.052, 0.04, 0.09, 'warn');
      }
      // On the plan: where it stands open, dashed, and the way it goes
      const oy = y0, n = Math.max(2, Math.round(L / 0.9));
      for (let k = 0; k < n; k++) { const xa = near + hs * W + (tail - near) * k / n, xb = xa + (tail - near) / n * 0.6; plan(g.tube([[xa, oy, 0.01], [xb, oy, 0.01]], 0.01, 'sym')); }
      const ya = oy + 0.7, xa = hs * (X - 0.9), xb = hs * (X + 0.9);
      plan(g.tube([[xa, ya, 0.01], [xb, ya, 0.01]], 0.01, 'sym')); plan(g.tube([[xb - hs * 0.35, ya - 0.18, 0.01], [xb, ya, 0.01], [xb - hs * 0.35, ya + 0.18, 0.01]], 0.01, 'sym'));
      leaves.push({ h: [near, y0], d: [hs, 0], i: [0, 1], len: L, slide: W - ps / 2 });
    } else {
      const x0 = hs * (X - g0), x1 = -hs * (X - ps / 2 - 0.02), s = -hs;
      leaf(x0, x1, 0, 'swing', 0);
      if (!ped) bolt(x1, s, 0, 0, true, false);
      else {
        // A lock box with a pull handle each side, and the closer's arm at the top
        const n0 = g.p.length, xl = x1 - s * 0.05;
        d.box(xl, 0, 0.98, 0.09, 0.075, 0.2, 'steelw');
        for (const q of [-1, 1]) d.tube([[xl - s * 0.02, q * 0.037, 1.14], [xl - s * 0.02, q * 0.085, 1.14], [xl - s * 0.02, q * 0.085, 0.96], [xl - s * 0.02, q * 0.037, 0.96]], 0.008, 'steelw');
        d.box(x0 + s * 0.24, 0.047, H - 0.108, 0.26, 0.055, 0.06, 'cab');
        for (let j = n0; j < g.p.length; j++) g.p[j].leaf = 0;
        d.box(x1 + s * 0.012, 0, 0.99, 0.012, 0.09, 0.18, 'galv');
      }
      swing(x0, x1, 0);
    }

    /* Access control. By a pedestrian gate the reader is on the post it latches to; by a vehicle gate it
       is on a stand outside, on the driver's side (drivers keep left or right: it stands on the hinge's). */
    if (P.acc !== 'none') {
      const com = P.acc === 'com';
      if (ped) {
        const x = -hs * X, y = -(share[x > 0 ? 1 : 0] || ps) / 2;       // (on the vehicle gate's post where they share it)
        d.box(x, y - 0.02, 1.02, 0.08, 0.04, com ? 0.3 : 0.14, 'cab');
        d.box(x, y - 0.0415, 1.05, 0.06, 0.003, 0.075, 'glass');
        if (com) { d.cylAx([x, y - 0.04, 1.27], [x, y - 0.046, 1.27], 0.016, 'glass'); for (let k = 0; k < 4; k++) d.box(x, y - 0.0415, 1.16 + k * 0.014, 0.05, 0.003, 0.005, 'steelw'); }
        g.box(x, y - 0.02, 1.02, 0.08, 0.04, 0.14, 'cab').only2d = true;
      } else {
        const x = (P.kind === 'swing2' ? -1 : hs) * (X + 0.75), y = -0.95, h = com ? 1.35 : 1.15;
        g.cyl(x, y, 0.02, 0.038, h - 0.02, 'galv');
        d.box(x, y, -0.2, 0.35, 0.35, 0.22, 'conc'); d.box(x, y, 0.02, 0.16, 0.16, 0.01, 'galv');
        bolts(g, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * 0.06, y + b * 0.06, 0.03]), [0, 0, 1], 0.009);
        g.box(x, y - 0.02, h - 0.02, 0.16, 0.1, com ? 0.36 : 0.22, 'cab');
        d.box(x, y - 0.045, h + (com ? 0.34 : 0.2), 0.19, 0.17, 0.008, 'cab');
        d.box(x, y - 0.0715, h + 0.04, 0.08, 0.003, 0.1, 'glass');
        if (com) d.cylAx([x, y - 0.07, h + 0.27], [x, y - 0.078, h + 0.27], 0.018, 'glass');
      }
    }

    /* The site's name board outside the fence beside the gate: the substation's name and voltages, who
       may enter and the owner (plates.js writes it). On two posts, 1.2 by 0.6 m, its face to the road */
    if (P.board !== 'none') {
      const bw = 1.2, bh = 0.6, x = (P.board === 'r' ? 1 : -1) * (X + 2.4), y = -1.2;
      for (const s of [-1, 1]) {
        d.box(x + s * (bw / 2 - 0.1), y + 0.045, 0, 0.06, 0.06, 1.75, 'galv');
        d.box(x + s * (bw / 2 - 0.1), y + 0.045, -0.2, 0.25, 0.25, 0.24, 'conc');
      }
      d.box(x, y, 1.05, bw + 0.04, 0.03, bh + 0.04, 'paint');
      placard(g, [x, y - 0.016, 1.07 + bh / 2], [0, -1, 0], bw, bh, 'name');
    }
    return { prims: g.p, term: {}, nolabel: P.tag !== 'on', leaves, foot: { x: X, y: 0.1 } };
  },
});
