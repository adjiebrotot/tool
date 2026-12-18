/* Line entry gantry (gantry): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other structures is in structures.js. */

import { def, r2, Geo, clearanceN } from './common.js';
import { tubularAt, strainLen, baseW, gantryCw, girderD, tubeFrame, portalFrame, bundleN, bundleParts, strainString, lineStub, bundleSag } from './structures.js';

/* ---- Line entry gantry --------------------------------------------------------------------- */
def({
  type: 'gantry', name: 'Line entry gantry', short: 'Line gantry', group: 'line', desig: 'G1', role: 'end', kind: 'bay',
  params: [
    { k: 'beamZ', label: 'Beam height', unit: 'm', min: 4, max: 40, step: 0.1, def: c => c.spanZ, tip: 'Height of the girder centre line, where the line is strained off.' },
    { k: 'peak', label: 'Earthwire peak', unit: 'm', min: 0, max: 10, step: 0.1, def: c => r2(2 + c.Um / 200), tip: 'How far the columns rise above the beam to carry the overhead earthwire that shields the bay from lightning.' },
    { k: 'style', label: 'Structure', opts: [['lattice', 'Lattice steel'], ['tubular', 'Tubular steel']], def: c => tubularAt(c.Um) ? 'tubular' : 'lattice' },
    { k: 'strL', label: 'Tension string length', unit: 'm', min: 0.5, max: 8, step: 0.05, def: c => strainLen(c.Um), tip: 'Overall length of each tension insulator string with its fittings. Double strings from 300 kV.' },
    { k: 'stub', label: 'Line shown beyond', unit: 'm', min: 0, max: 60, step: 1, def: () => 12, tip: 'Length of the incoming line drawn past the gantry, towards the first tower outside the drawing.' },
  ],
  len: (P, c) => baseW(gantryCw(c.Um), P.beamZ),
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, W = ctx.W, Z = P.beamZ, term = [];
    const cw = gantryCw(c.Um), gd = girderD(c.Um), wb = baseW(cw, Z);
    const tube = P.style === 'tubular';
    // The girder's centre line at beamZ; the strings hang from its bottom chord
    const zBot = tube ? Z - Math.max(0.45, gd * 0.7) / 2 : Z - gd / 2;
    const fr = tube ? tubeFrame(g, 0, -W / 2, W / 2, { leg: ctx.leg, zBot, gd, peak: P.peak })
      : portalFrame(g, 0, -W / 2, W / 2, { leg: ctx.leg, zBot, gd, cw, wb, peak: P.peak, colBr: c.Um >= 245 ? 'x' : 'z' });
    const face = tube ? 0.2 : cw / 2, e = Math.max(0.5, P.strL);
    const N = clearanceN(c.Um, c.LI, c.SI).pe / 1000;
    // Strings fall away from the beam at about 17 degrees, as line strings on a gantry do (the line
    // itself drops to the first tower). The gantry is a terminal support: the line is strained on
    // its side only, and the bay's downlead leaves the dead-end clamp, looping under the girder
    // N + 0.1 m clear of its faces before it drops to the equipment (no tension set on the
    // station side, where nothing pulls)
    const drop = Math.min(1.4, 0.3 * e), h = 2 * (face + e), tf = e / h;
    const D = r2(Math.max(0.3, 0.15 + N + 0.1 - drop) / (4 * tf * (1 - tf)));
    const nb = bundleN(c.Um), rc = c.cond / 2, ends = [], pins = [];
    const put = (pts, phase, stub = false, jl = false) => {
      for (const q of bundleParts(pts, nb, rc, { t0: 0.6, t1: stub ? 0 : 0.6 })) g.add(jl ? { ...q, stub, phase, jl } : { ...q, stub, phase });
    };
    ctx.ph.forEach((y, k) => {
      // The tension string off the bottom chord towards the line, and the line out of its clamp
      const zc = zBot - 0.1 - drop, b = [face + e, y, zc];
      // With a real span, lines.js fits the string and jumper once the tower is placed.
      const pin = [face, y, zBot + 0.05];
      if (ctx.noStub) pins.push(pin);
      else strainString(g, pin, b, c.Um);
      ends.push(b);
      if (P.stub > 0 && !ctx.noStub) put(lineStub(b, P.stub, 1, 0), k, true);
      // The jumper from the dead-end clamp under the girder, N + 0.1 m below its faces, to the
      // low point under its centre, where a span landing on the bay side meets it. A bay that
      // takes a downlead off the clamp draws its own from the clamp and drops this one (jl).
      const jp = [];
      for (let j = 0; j <= 6; j++) { const u = j / 12; jp.push([b[0] - h * u, y, r2(zc - 4 * D * u * (1 - u))]); }
      if (!ctx.noStub) put(jp, k, false, true);
      const t = jp[jp.length - 1];
      // d: where the bay's downlead lands
      term.push({ t, d: t });
      ctx.live.push({ k, lowZ: r2(zc - D), insBase: null, halfW: 0.2 });
    });
    // Shield wires from the peaks out to the first tower
    // The earthwire across the gantry from peak to peak, and out to the first tower
    if (P.peak > 0 && fr.tips.length > 1) g.tube(bundleSag(fr.tips[0], fr.tips[1]), 0.006, 'steelw');
    if (P.peak > 0 && P.stub > 0 && !ctx.noStub) for (const tp of fr.tips) g.tube(lineStub(tp, P.stub - tp[0], 0.85, tp[1] * -0.2), 0.006, 'steelw').stub = true;
    // ends: each phase's dead end on the line side, where a span off the gantry starts (a line to
    // its first tower, or a slack span to a transformer); tips: the earthwire clamps
    // beam: the girder's half width along the bay and its underside, which a downlead clears by N
    return { prims: g.p, term, ends, pins, tips: P.peak > 0 ? fr.tips : [], beam: { face, zBot } };
  },
});
