/* Lighting pole (light): one component of the library, in a file of its own (library.js gathers them).

   Floodlights on a steel pole, from the 4 m poles along a fence to the 10 m masts beside a road and
   the 30 m high masts of a large yard. Substation lighting is not for working by all night: enough to
   walk by and to see an isolator's blades from the ground, 2.5 to 4 lux over the equipment.

   A luminaire has to be serviced, and near live parts nobody goes up a ladder to it. From about 9 m
   its head comes down on a winch, or the pole hinges at its foot; a short pole is reached from a
   platform. It stands outside every live part's clearance both upright and lying down.

   Its symbol on the plan is a circle with a cross for a mast, with a line the way it shines for a
   pole with one floodlight. */

import { def, Geo } from './common.js';
import { Detail, bolts } from './detail.js';
import { columnPlates } from './number-plates.js';
import { lamp, pole } from './pole.js';

def({
  type: 'light', name: 'Lighting pole', short: 'Lighting', group: 'site', desig: 'LP1', kind: 'item',
  grips: { rot: true, z: { k: 'H' } },
  params: [{ k: 'H', label: 'Height', unit: 'm', min: 3, max: 35, step: 0.5, def: () => 10, tip: 'To the floodlights.' },
    { k: 'n', label: 'Floodlights', min: 1, max: 8, step: 1, def: (c, P) => (P.H >= 20 ? 6 : P.H >= 7 ? 2 : 1) },
    { k: 'aim', label: 'Aimed', opts: [['one', 'One way'], ['two', 'Both ways'], ['all', 'All round']], def: (c, P) => (P.H >= 20 ? 'all' : 'one') },
    { k: 'dip', label: 'Below level', unit: '°', min: 15, max: 85, step: 5, def: () => 40, tip: 'Steeper throws less glare over the fence and lights less ground.' },
    { k: 'watt', label: 'Each floodlight', unit: 'W', min: 10, max: 2000, step: 10, def: (c, P) => (P.H >= 20 ? 500 : P.H >= 7 ? 200 : 60) },
    { k: 'low', label: 'To service it', opts: [['winch', 'The head comes down on a winch'], ['hinge', 'The pole hinges down'], ['fixed', 'Reached from a platform']], def: (c, P) => (P.H >= 9 ? 'winch' : P.H >= 5 ? 'hinge' : 'fixed'), tipOpts: { hinge: 'keep the ground it lies on clear.' } },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'off' }],
  build(P) {
    const g = new Geo(), d = new Detail(g), H = P.H, n = Math.round(P.n), M = pole(g, H, P.low), dip = P.dip * Math.PI / 180, plan = q => { q.planOnly = true; };
    const zl = H - 0.25, r = M.r(zl) * M.kN, winch = P.low === 'winch';
    // The carriage: a collar round the pole with guide rollers, hung on its rope from the head
    if (winch) {
      d.cyl(0, 0, zl - 0.13, r + 0.035, 0.05, 'galv'); d.cyl(0, 0, zl + 0.03, r + 0.035, 0.05, 'galv');
      for (const a of [0, 1, 2, 3]) { const t = (a + 0.5) * Math.PI / 2; d.box(Math.cos(t) * (r + 0.027), Math.sin(t) * (r + 0.027), zl - 0.08, 0.012, 0.05, 0.11, 'galv', t); }
      d.box(0, 0, H + 0.012, 2 * M.rt + 0.16, 0.07, 0.05, 'galv');
      for (const s of [-1, 1]) { d.cylAx([s * (M.rt + 0.055), -0.015, H + 0.065], [s * (M.rt + 0.055), 0.015, H + 0.065], 0.045, 'steelw'); d.tube([[s * (M.rt + 0.07), 0, H + 0.05], [s * (r + 0.02), 0, zl + 0.08]], 0.004, 'steelw'); }
    } else d.cyl(0, 0, zl - 0.02, r + 0.012, 0.06, 'galv');
    // The arms and the floodlights on them
    const ring = P.aim === 'all' && n > 2;
    if (ring) {
      const R = r + 0.34;
      d.ring(0, 0, zl, R, 0.024, 'galv');
      for (let i = 0; i < 4; i++) { const t = i * Math.PI / 2 + Math.PI / 4; d.cylAx([Math.cos(t) * (r - 0.01), Math.sin(t) * (r - 0.01), zl], [Math.cos(t) * R, Math.sin(t) * R, zl], 0.02, 'galv'); }
      for (let i = 0; i < n; i++) { const t = i * 2 * Math.PI / n; lamp(g, Math.cos(t) * (R - 0.06), Math.sin(t) * (R - 0.06), zl + 0.024, t, 1, dip); }
    } else {
      const sides = P.aim === 'one' ? [[1, n]] : [[1, Math.ceil(n / 2)], [-1, Math.floor(n / 2)]];
      for (const [s, k] of sides) {
        if (!k) continue;
        const w = (k - 1) * 0.55, x = s * (r + (winch ? 0.1 : 0.12));
        if (k === 1) d.cylAx([s * (r - 0.01), 0, zl], [x + s * 0.16, 0, zl], 0.022, 'galv');
        else {
          d.box(x + s * 0.03, 0, zl - 0.03, 0.06, w + 0.3, 0.06, 'galv');
          for (const y of [-0.07, 0.07]) d.box(s * (r + 0.05), y, zl - 0.02, 0.16, 0.012, 0.04, 'galv');
        }
        for (let i = 0; i < k; i++) lamp(g, x - s * 0.06, -w / 2 + i * 0.55, zl + (k === 1 ? 0.022 : 0.03), s > 0 ? 0 : Math.PI, 1, dip);
      }
    }
    // The winch cable's gland and the lamps' cable down into the collar
    if (winch) bolts(g, [[0, r + 0.036, zl - 0.105], [0, r + 0.036, zl + 0.055]], [0, 1, 0], 0.009);

    // Its number, either side of the pole
    columnPlates(g, { x: 0, y: 0, h: H, half: z => M.r(z) * M.kN }, null, { under: ['tag', 0.3, 0.1] });

    // On the plan
    const mast = n > 1, R = mast ? 0.9 : 0.5, circ = Array.from({ length: 17 }, (_, i) => [R * Math.cos(i / 8 * Math.PI), R * Math.sin(i / 8 * Math.PI), 0.01]);
    plan(g.tube(circ, 0.012, 'sym'));
    if (mast) { plan(g.tube([[-R, 0, 0.01], [R, 0, 0.01]], 0.012, 'sym')); plan(g.tube([[0, -R, 0.01], [0, R, 0.01]], 0.012, 'sym')); }
    else plan(g.tube([[0, 0, 0.01], [0.9, 0, 0.01]], 0.012, 'sym'));
    return { prims: g.p, term: {}, nolabel: P.tag !== 'on', foot: { x: M.side / 2, y: M.side / 2 } };
  },
});
