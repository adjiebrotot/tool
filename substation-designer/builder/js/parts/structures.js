/* Steel structures that stand alone: line entry gantries and lightning masts. */

import { Geo, insR, span, classOf, clearanceN, def, r2, interp, DS_CB, DS_DB, legR, pad, pedestal, support, cabinet, SUPPORT, SUPH, MAT } from './common.js';

def({
  type: 'gantry', name: 'Line entry gantry', short: 'Line gantry', group: 'line', desig: 'G1', role: 'end', kind: 'bay',
  params: [
    { k: 'beamZ', label: 'Beam height', unit: 'm', min: 4, max: 40, step: 0.1, def: c => c.spanZ },
    { k: 'peak', label: 'Earthwire peak', unit: 'm', min: 0, max: 10, step: 0.1, def: c => r2(2 + c.Um / 200), tip: 'How far the columns rise above the beam to carry the overhead earthwire that shields the bay from lightning.' },
    { k: 'style', label: 'Structure', opts: [['lattice', 'Lattice steel'], ['tubular', 'Tubular steel']], def: () => 'lattice' },
    { k: 'strL', label: 'Tension string length', unit: 'm', min: 0.5, max: 8, step: 0.05, def: c => r2(1.2 + 0.0065 * c.Um) },
    { k: 'stub', label: 'Line shown beyond', unit: 'm', min: 0, max: 60, step: 1, def: () => 12, tip: 'Length of the incoming line drawn past the gantry, towards the first tower outside the drawing.' },
  ],
  len: () => 1.2,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, W = ctx.W, Z = P.beamZ, top = Z + P.peak, term = [];
    const cw = Math.min(1.4, Math.max(0.6, 0.5 + 0.0016 * c.Um));
    for (const yc of [-W / 2, W / 2]) {
      pad(g, 0, yc, cw + 0.6);
      if (P.style === 'tubular') g.cyl(0, yc, 0.15, 0.16 + 0.004 * Z, top - 0.15, 'steel', 0.12);
      else g.lat([0, yc, 0.15], [0, yc, top], cw);
    }
    if (P.style === 'tubular') g.cylAx([0, -W / 2, Z], [0, W / 2, Z], 0.14, 'steel');
    else g.lat([0, -W / 2, Z], [0, W / 2, Z], Math.max(0.6, cw * 0.8));
    const e = P.strL, zs = Z - 0.45;
    ctx.ph.forEach((y, k) => {
      g.insAx([0.3, y, zs], [0.3 + e, y, zs - 0.1], 0.14, 0.03, 'glass');
      const p0 = [0.3 + e, y, zs - 0.1];
      if (P.stub > 0) g.tube([p0, [p0[0] + P.stub * 0.5, y, p0[2] - Math.min(1.5, P.stub * 0.05)], [p0[0] + P.stub, y, p0[2] - Math.min(2.5, P.stub * 0.1)]], c.cond / 2);
      g.tube([[0.3, y, zs], [0.12, y, zs - 0.25]], c.cond / 2);
      term.push({ t: [0.12, y, zs - 0.25] });
      ctx.live.push({ k, lowZ: zs - 0.25, insBase: null, halfW: 0.2 });
    });
    if (P.peak > 0 && P.stub > 0) for (const yc of [-W / 2, W / 2]) g.tube([[0, yc, top], [P.stub, yc * 0.8, top - 0.6]], 0.006, 'steelw');
    return { prims: g.p, term };
  },
});
def({
  type: 'mast', name: 'Lightning mast', short: 'Lightning mast', group: 'site', desig: 'LM1', kind: 'item',
  params: [{ k: 'h', label: 'Height', unit: 'm', min: 5, max: 60, step: 0.5, def: c => Math.round((c.spanZ || 12) + 10) },
    { k: 'style', label: 'Structure', opts: [['lattice', 'Lattice steel'], ['tubular', 'Tubular steel']], def: () => 'lattice' }],
  build(P) {
    const g = new Geo(), h = P.h;
    g.box(0, 0, 0, 2.2, 2.2, 0.2, 'conc');
    if (P.style === 'tubular') g.cyl(0, 0, 0.2, 0.32, h - 2.2, 'steel', 0.12);
    else { const n = 4; for (let i = 0; i < n; i++) g.lat([0, 0, 0.2 + i * (h - 2.4) / n], [0, 0, 0.2 + (i + 1) * (h - 2.4) / n], 1.4 - i * 0.28); }
    g.cyl(0, 0, h - 2.2, 0.05, 2.2, 'steel', 0.01);
    return { prims: g.p, term: {}, mast: h };
  },
});
