/* CCTV camera (cctv): one component of the library, in a file of its own (library.js gathers them).

   A camera on a pole 5 to 6 m up, over a person's reach and under a floodlight's glare, inside the
   fence at its corners and at the gate. A fixed camera watches one stretch of fence; a dome that
   turns follows what it shows and is steered from the control room. Each has an infrared lamp, since
   the yard is dark most of the night. The pole hinges at its foot so the housing is cleaned from the
   ground, and a cabinet on it holds the power supply, the fibre converter and the surge arresters.

   The field of view is what the lens takes in level, and the reach how far off a person still shows as
   one (IEC 62676-4 asks 25 pixels a metre to detect, 125 to recognise and 250 to identify). */

import { def, Geo } from './common.js';
import { Detail, bolts, gland, hatch } from './detail.js';
import { columnPlates } from './number-plates.js';
import { pole } from './pole.js';
import { rrect, strip } from './shapes.js';

/* A fixed camera in its housing at (0, y, z) of the arm's end, looking along +x and down by t: a long
   body, a sun shield over it that overhangs the window, and a wiper */
function fixed(g, x, y, z) {
  const d = new Detail(g), t = 0.2, u = [Math.cos(t), 0, -Math.sin(t)], up = [Math.sin(t), 0, Math.cos(t)], at = (f, v, w = 0) => [x + u[0] * f + up[0] * v, y + w, z + u[2] * f + up[2] * v];
  g.box(x + 0.16, y, z - 0.09, 0.42, 0.14, 0.15, 'cab').only2d = true;
  d.ext(at(-0.04, 0), u, 0.36, rrect(0.11, 0.12, 0.022, 2), 'cab', { u: [0, 1, 0] });
  d.ext(at(-0.06, 0), u, 0.46, strip([[-0.066, 0.02], [-0.066, 0.072], [0.066, 0.072], [0.066, 0.02]], 0.003), 'cab', { u: [0, 1, 0] });
  d.ext(at(0.32, 0), u, 0.004, rrect(0.085, 0.085, 0.012, 2), 'glass', { u: [0, 1, 0] });
  d.cylAx(at(0.314, 0), at(0.325, 0), 0.03, 'steelw');
  d.tube([at(0.328, -0.045, 0.03), at(0.328, 0.03, -0.01)], 0.004, 'steelw');
  // The swivel it stands on
  d.cyl(x + 0.08, y, z - 0.115, 0.022, 0.05, 'galv');
  d.box(x + 0.08, y, z - 0.135, 0.1, 0.07, 0.02, 'galv');
}
/* A dome on a swan neck, hung out at (x, y, z): the can, the clear dome under it and its shield */
function dome(g, x, y, z) {
  const d = new Detail(g);
  g.cyl(x, y, z - 0.26, 0.1, 0.24, 'cab').only2d = true;
  d.rev([x, y, z], [0, 0, -1], [[0, 0], [0, 0.03], [0.05, 0.034], [0.06, 0.09], [0.15, 0.1], [0.17, 0.098], [0.17, 0.085]], 'cab', 20);
  d.rev([x, y, z - 0.17], [0, 0, -1], [[0, 0.085], [0.02, 0.085], [0.05, 0.076], [0.078, 0.052], [0.094, 0.02], [0.097, 0]], 'glass', 20);
}

def({
  type: 'cctv', name: 'CCTV camera', short: 'CCTV', group: 'site', desig: 'CAM1', kind: 'item',
  grips: { rot: true, z: { k: 'H' } },
  params: [{ k: 'H', label: 'Height', unit: 'm', min: 2.5, max: 15, step: 0.5, def: () => 6 },
    { k: 'cam', label: 'Camera', opts: [['fix', 'Fixed'], ['ptz', 'Dome that turns'], ['both', 'Fixed and dome']], def: () => 'fix' },
    { k: 'ir', label: 'Infrared lamp', opts: [['yes', 'Under the camera'], ['no', 'None']], def: () => 'yes', when: P => P.cam !== 'ptz' },
    { k: 'fov', label: 'Field of view', unit: '°', min: 10, max: 180, step: 5, def: () => 60, when: P => P.cam !== 'ptz' },
    { k: 'far', label: 'Reach', unit: 'm', min: 5, max: 300, step: 5, def: () => 40, tip: 'As far as it still shows a person.' },
    { k: 'low', label: 'To service it', opts: [['hinge', 'The pole hinges down'], ['fixed', 'Reached from a platform']], def: (c, P) => (P.H > 4 ? 'hinge' : 'fixed') },
    { k: 'cover', label: 'Coverage on the plan', opts: [['off', 'Not shown'], ['on', 'Shown']], def: () => 'off' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'off' }],
  build(P) {
    const g = new Geo(), d = new Detail(g), H = P.H, M = pole(g, H, P.low), plan = q => { q.planOnly = true; };
    const zc = H - 0.28, r = M.r(zc), fix = P.cam !== 'ptz', ptz = P.cam !== 'fix';
    if (fix) {
      // The bracket: an arm off a clamp round the pole, with a brace under it
      d.cyl(0, 0, zc - 0.045, r * M.kN + 0.008, 0.09, 'galv');
      d.box(r + 0.16, 0, zc - 0.035, 0.36, 0.05, 0.05, 'galv');
      d.tube([[r, 0, zc - 0.24], [r + 0.24, 0, zc - 0.04]], 0.012, 'galv');
      d.cyl(0, 0, zc - 0.27, r * M.kN + 0.006, 0.05, 'galv');
      fixed(g, r + 0.17, 0, zc + 0.15);
      if (P.ir === 'yes') {
        // The infrared lamp, hung under the arm's end
        const x = r + 0.31;
        g.box(x + 0.03, 0, zc - 0.2, 0.12, 0.17, 0.13, 'paintd').only2d = true;
        d.box(x, 0, zc - 0.07, 0.03, 0.05, 0.04, 'galv');
        const t = 0.2, u = [Math.cos(t), 0, -Math.sin(t)];
        d.ext([x - 0.02, 0, zc - 0.125], u, 0.07, rrect(0.17, 0.12, 0.012, 2), 'paintd', { u: [0, 1, 0] });
        d.ext([x - 0.02 + u[0] * 0.07, 0, zc - 0.125 + u[2] * 0.07], u, 0.004, rrect(0.15, 0.1, 0.008, 1), 'porc', { u: [0, 1, 0] });
        for (let i = -2; i <= 2; i++) d.ext([x - 0.045, i * 0.032, zc - 0.12], u, 0.027, rrect(0.004, 0.1), 'paintd', { u: [0, 1, 0] });
      }
    }
    if (ptz) {
      // The dome hangs off the head on a swan neck, on the other side when there is a fixed one too
      const s = fix ? -1 : 1, z = H + 0.02, x = s * (r + 0.42);
      d.tube([[0, 0, z - 0.12], [s * (r + 0.05), 0, z + 0.02], [s * (r + 0.2), 0, z + 0.12], [s * (r + 0.34), 0, z + 0.12], [x, 0, z + 0.05], [x, 0, z - 0.02]], 0.021, 'galv');
      dome(g, x, 0, z);
    }
    // The cabinet: power supply, media converter and arresters, its cables in through glands underneath
    const zb = M.zp + (P.low === 'hinge' ? 1.45 : 1.15), rb = M.r(zb), xb = -(rb + 0.115);
    g.box(xb, 0, zb, 0.19, 0.32, 0.42, 'cab').only2d = true;
    d.box(xb, 0, zb, 0.19, 0.32, 0.42, 'cab');
    d.box(xb - 0.01, 0, zb + 0.42, 0.24, 0.35, 0.012, 'cab');
    hatch(g, [xb - 0.096, 0, zb + 0.03], [-1, 0, 0], 0.26, 0.36, 'cab');
    for (const z of [zb + 0.06, zb + 0.3]) { d.cyl(0, 0, z, M.r(z) * M.kN + 0.006, 0.05, 'galv'); d.box(-(M.r(z) + 0.013), 0, z, 0.03, 0.2, 0.05, 'galv'); }
    for (const y of [-0.08, 0, 0.08]) gland(g, xb, y, zb, 0.014);
    d.tube([[xb, 0, zb - 0.03], [xb, 0, zb - 0.2], [-(M.r(zb - 0.35) + 0.02), 0, zb - 0.38], [-(M.r(M.zp + 0.1) + 0.02), 0, M.zp + 0.06]], 0.013, 'cable');
    bolts(g, [[0, r + 0.012, zc]], [0, 1, 0], 0.008);

    // Its number, either side of the pole
    columnPlates(g, { x: 0, y: 0, h: H, half: z => M.r(z) * M.kN }, null, { under: ['tag', 0.3, 0.1] });

    // On the plan: a wedge the way it looks, and what it covers when asked
    const a = Math.min(P.fov, 180) * Math.PI / 360;
    if (fix) plan(g.tube([[0, 0, 0.01], [1.2, 0.5, 0.01], [1.2, -0.5, 0.01], [0, 0, 0.01]], 0.012, 'sym'));
    else plan(g.tube(Array.from({ length: 17 }, (_, i) => [0.6 * Math.cos(i / 8 * Math.PI), 0.6 * Math.sin(i / 8 * Math.PI), 0.01]), 0.012, 'sym'));
    if (P.cover === 'on') {
      const arc = (R, A, n) => Array.from({ length: n + 1 }, (_, i) => { const t = -A + 2 * A * i / n; return [R * Math.cos(t), R * Math.sin(t), 0.005]; });
      if (ptz) plan(g.tube(arc(P.far, Math.PI, 48), 0.008, 'sym'));
      if (fix) plan(g.tube([[0, 0, 0.005], ...arc(P.far, a, Math.max(4, Math.round(P.fov / 6))), [0, 0, 0.005]], 0.008, 'sym'));
    }
    return { prims: g.p, term: {}, nolabel: P.tag !== 'on', foot: { x: M.side / 2, y: M.side / 2 } };
  },
});
