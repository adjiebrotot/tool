/* Line entry gantry (gantry): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other structures is in structures.js.

   What a real line entry gantry (a dead-end or terminal structure) carries, as utilities and
   their hardware makers build it, and what this model draws:
   - The strain string at each phase hangs from a strain plate on the girder's bottom chord (a lug
     under a tubular beam). From the steel: an anchor shackle and a ball clevis, the string (cap and
     pin discs of toughened glass, or a composite long rod), a socket clevis, a
     turnbuckle sag adjuster and the compression dead-end on the conductor. From Um 300 kV the
     string is doubled: a delta yoke plate and ball Y-clevises at the steel, socket Y-clevises and a
     rectangular yoke at the line end, and one dead-end per sub-conductor of the twin or quad bundle
     (the arrangement of a maker's double-string bundle dead-end assembly, PLP's for one).
   - Each dead-end has a jumper pad near its eye end; the jumper to the bay bolts to it.
   - Disc strings carry arcing horns from Um 123 kV and a grading ring at the line end from 362 kV.
     A composite string carries a corona ring at its line end from 145 kV, and at both ends from
     362 kV, as the makers' application guides ask.
   - At each earthwire peak a strain plate with shackles and earthwire tension clamps takes the
     shield wire out to the line and the wire across the bay, bonded to the steel.
     Where the line's earthwire is OPGW, its downlead comes down the outer column in downlead
     clamps to a splice box above the anti-climb guard, with its spare coiled beside it, and the
     underground fibre cable runs down to ground in a guard pipe.
   - Both columns carry a danger notice and an anti-climb guard (the step bolts are on one), two
     earth leads to the grid, and bolted splices where a column or girder is longer than a member
     is transported. A tubular pole has a handhole near its foot and an earth boss; the beam sits in
     saddle collars on the poles. */

import { def, r2, Geo, clearanceN, riser } from './common.js';
import { Detail, bolt, boltCircle, placard } from './detail.js';
import { tubularAt, strainLen, baseW, gantryCw, girderD, tubeFrame, portalFrame, bundleN, bundleParts, lineStub, bundleSag, BUNDLE_SP } from './structures.js';

const at = (p, e, k) => [p[0] + e[0] * k, p[1] + e[1] * k, p[2] + e[2] * k];
const off = (p, n, k, z = 0) => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + z];

/* A dead-end tension string from a (the pin on the steel) to b (where the conductor leaves its
   dead-end clamps), for the class c. o.ins: 'glass' (default) or 'poly' (composite).
   Returns { pad }: the middle of the jumper pads, where a jumper to the bay starts. A bundle's
   sub-conductors each end in their own clamp, square to the string as bundleParts lays them. */
export function gantryString(g, a, b, c, o = {}) {
  const Um = c.Um, mat = o.ins || 'glass', d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]);
  if (L < 0.3) return { pad: b };
  const e = d.map(v => v / L), hl = Math.hypot(e[0], e[1]) || 1, n = [-e[1] / hl, e[0] / hl, 0], yaw = Math.atan2(e[1], e[0]);
  const nb = bundleN(Um), dbl = Um >= 300 || nb > 1, D = new Detail(g);
  // Fittings at the steel end (fs) and the line end (fl), the insulator between them
  const fs = Math.min(dbl ? 0.42 : 0.24, L * 0.16), fl = Math.min(dbl ? 0.95 : 0.62, L * 0.32);
  const ia = at(a, e, fs), ib = at(b, e, -fl), il = L - fs - fl;
  // Anchor shackle on the strain plate: two bows and the pin through the plate
  const shackle = (p, q, w, side) => {
    for (const s of [-1, 1]) D.cylAx(off(p, side, s * w), off(q, side, s * w * 0.6), 0.011, 'galv');
    D.cylAx(off(p, side, -w - 0.02), off(p, side, w + 0.02), 0.013, 'galv');
    bolt(g, off(p, side, w + 0.02), side, 0.012);
  };
  const lay = (p, q, w) => {
    // The insulator from p to q: discs at their 146 mm pitch, or a composite rod's sheds
    const ins = g.insAx(p, q, mat === 'poly' ? 0.065 : 0.128, mat === 'poly' ? 0.014 : 0.03, mat);
    if (ins) ins.n = Math.max(2, Math.min(120, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / (mat === 'poly' ? 0.055 : 0.146))));
    if (mat === 'poly') for (const f of [p, q]) D.cylAx(at(f, e, -0.06), at(f, e, 0.06), 0.03, 'galv');
    return ins;
  };
  const k1 = Math.min(0.12, fs * 0.4);
  if (dbl) {
    // Shackle, chain link and the delta yoke at the steel; ball Y-clevises out to the two strings
    const s1 = at(a, e, k1), yA = at(a, e, fs * 0.55);
    shackle(a, s1, 0.035, n);
    g.cylAx(s1, yA, 0.02, 'galv');
    g.box(yA[0] + e[0] * 0.04, yA[1] + e[1] * 0.04, yA[2] - 0.012, 0.1, BUNDLE_SP + 0.14, 0.024, 'galv', yaw);
    const yB = at(b, e, -fl + 0.14);
    for (const s of [1, -1]) {
      const p0 = off(at(yA, e, 0.05), n, s * BUNDLE_SP / 2), p1 = off(ia, n, s * BUNDLE_SP / 2), q1 = off(ib, n, s * BUNDLE_SP / 2), q0 = off(yB, n, s * BUNDLE_SP / 2);
      g.cylAx(p0, p1, 0.018, 'galv');
      D.sph(...p1, 0.028, 'galv');
      lay(p1, q1);
      g.cylAx(q1, q0, 0.02, 'galv');
    }
    // The rectangular yoke at the line end, square to the string (quad: a square plate)
    const h = nb >= 4 ? BUNDLE_SP + 0.14 : 0.14;
    g.box(yB[0], yB[1], yB[2] - h / 2, 0.03, BUNDLE_SP + 0.14, h, 'galv', yaw);
    for (const s of [1, -1]) boltCircle(g, off(yB, n, s * (BUNDLE_SP / 2 + 0.04)), 0.025, 2, e, 0.01);
  } else {
    const s1 = at(a, e, k1);
    shackle(a, s1, 0.028, n);
    g.cylAx(s1, ia, 0.018, 'galv');
    D.sph(...ia, 0.026, 'galv');
    lay(ia, ib);
    // Socket clevis and a turnbuckle sag adjuster to the dead-end's eye
    const t0 = at(ib, e, Math.min(0.08, fl * 0.15)), t1 = at(b, e, -Math.min(0.5, fl * 0.75));
    g.cylAx(ib, t0, 0.02, 'galv');
    const tl = Math.hypot(t1[0] - t0[0], t1[1] - t0[1], t1[2] - t0[2]);
    g.cylAx(t0, t1, 0.012, 'galv');
    if (tl > 0.12) for (const s of [-1, 1]) D.cylAx(off(at(t0, e, tl * 0.25), [0, 0, 0], 0, s * 0.022), off(at(t0, e, tl * 0.75), [0, 0, 0], 0, s * 0.022), 0.008, 'galv');
  }
  // The compression dead-ends: a steel eye, the aluminium body with its jumper pad and the
  // sleeve tapering onto the conductor. Twin: side by side; quad: two by two
  const subs = nb >= 4 ? [[1, 1], [-1, 1], [-1, -1], [1, -1]] : nb === 2 ? [[1, 0], [-1, 0]] : [[0, 0]];
  const dl = Math.min(0.55, fl * 0.7), pads = [];
  const yE = at(b, e, -dl);
  for (const [sn, sz] of subs) {
    const w = BUNDLE_SP / 2, q = off(b, n, sn * w, sz * w), eye = off(yE, n, sn * w, sz * w);
    if (nb > 1) g.cylAx(off(at(b, e, -fl + 0.17), n, sn * w, sz * w), eye, 0.012, 'galv');
    const body = at(eye, e, dl * 0.2);
    D.cylAx(eye, body, 0.022, 'steel');
    g.cylAx(body, at(q, e, -dl * 0.3), 0.034, 'alu');
    g.cylAx(at(q, e, -dl * 0.3), q, 0.034, 'alu', c.cond / 2 + 0.006);
    // The jumper pad, a flag angled down off the body near its eye end
    const pc = [body[0] + e[0] * 0.08, body[1] + e[1] * 0.08, body[2] - 0.075];
    g.box(pc[0], pc[1], pc[2] - 0.055, 0.12, 0.018, 0.11, 'alu', yaw);
    for (const s of [-1, 1]) bolt(g, [pc[0] + e[0] * 0.03 * s, pc[1] + e[1] * 0.03 * s, pc[2] - 0.03], n, 0.009);
    pads.push([pc[0], pc[1], pc[2] - 0.08]);
  }
  const pad = [0, 1, 2].map(i => pads.reduce((s, p) => s + p[i], 0) / pads.length);
  // Corona control and flashover protection
  const ring = (p, R) => {
    const pr = [];
    for (let i = 0; i <= 18; i++) { const t = i / 18 * 2 * Math.PI; pr.push([p[0] + n[0] * Math.cos(t) * R, p[1] + n[1] * Math.cos(t) * R, p[2] + Math.sin(t) * R]); }
    D.tube(pr, R > 0.25 ? 0.018 : 0.013, 'alu');
    for (const s of [-1, 1]) D.cylAx(p, off(p, n, s * R), 0.008, 'alu');
  };
  const wid = dbl ? BUNDLE_SP / 2 : 0;
  if (mat === 'poly') {
    if (Um >= 145) ring(at(ib, e, -0.08), wid + (Um >= 362 ? 0.24 : 0.14));
    if (Um >= 362) ring(at(ia, e, 0.08), wid + 0.18);
  } else {
    if (Um >= 123 && il > 0.8) {
      // Arcing horns: from each end fitting a rod down and in over the discs, the gap between
      // their tips about 85 % of the insulator
      const hz = Math.min(0.32, 0.1 + 0.0006 * Um), bend = Math.min(0.6, 0.075 * il);
      for (const [p, s] of [[at(ia, e, 0.02), 1], [at(ib, e, -0.02), -1]]) for (const q of dbl ? [-1, 1] : [0]) {
        const p0 = off(p, n, q * (wid + 0.16)), top = [p0[0], p0[1], p0[2] - hz], tip = at(top, e, s * bend);
        D.cylAx(p0, top, 0.011, 'galv'); D.cylAx(top, tip, 0.011, 'galv');
      }
    }
    if (Um >= 362) ring(at(ib, e, -0.06), wid + (Um >= 500 ? 0.34 : 0.3));
  }
  return { pad };
}

/* ---- Line entry gantry --------------------------------------------------------------------- */
def({
  type: 'gantry', name: 'Line entry gantry', short: 'Line gantry', group: 'line', desig: 'G1', role: 'end', kind: 'bay',
  params: [
    { k: 'beamZ', label: 'Beam height', unit: 'm', min: 4, max: 40, step: 0.1, def: c => c.spanZ, tip: 'Height of the girder centre line, where the line is strained off.' },
    { k: 'peak', label: 'Earthwire peak', unit: 'm', min: 0, max: 10, step: 0.1, def: c => r2(2 + c.Um / 200), tip: 'How far the columns rise above the beam, for a shield wire strung from them.' },
    { k: 'style', label: 'Structure', opts: [['lattice', 'Lattice steel'], ['tubular', 'Tubular steel']], def: c => tubularAt(c.Um) ? 'tubular' : 'lattice' },
    { k: 'strL', label: 'Tension string length', unit: 'm', min: 0.5, max: 8, step: 0.05, def: c => strainLen(c.Um), tip: 'Overall length of each tension insulator string with its fittings. Double strings from 300 kV.' },
    { k: 'ins', label: 'Tension insulators', opts: [['glass', 'Toughened glass discs'], ['poly', 'Composite long rod']], def: () => 'glass', tip: 'Cap and pin discs carry arcing horns from 110 kV; a composite rod carries corona rings from 132 kV.' },
    { k: 'opgw', label: 'Optical earthwire (OPGW)', opts: [['none', 'None'], ['one', 'One earthwire'], ['both', 'Both earthwires']], def: c => c.Um >= 72.5 ? 'one' : 'none', tip: 'Where a shield wire is on the gantry: one with optical fibres in it comes down a column to a splice box, where the fibre cable to the control building starts.' },
    { k: 'stub', label: 'Line shown beyond', unit: 'm', min: 0, max: 60, step: 1, def: () => 12, tip: 'Length of the incoming line drawn past the gantry, towards the first tower outside the drawing.' },
  ],
  len: (P, c) => baseW(gantryCw(c.Um), P.beamZ),
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, W = ctx.W, Z = P.beamZ, term = [];
    const cw = gantryCw(c.Um), gd = girderD(c.Um), wb = baseW(cw, Z);
    const tube = P.style === 'tubular';
    // The girder's centre line at beamZ; the strings hang from its bottom chord
    const zBot = tube ? Z - Math.max(0.45, gd * 0.7) / 2 : Z - gd / 2;
    // Which columns this gantry builds (a neighbour may already stand on a shared one)
    const built = new Map();
    const leg = (x, y, ...a) => { const ok = ctx.leg ? ctx.leg(x, y, ...a) : true; built.set(y, ok); return ok; };
    const fr = tube ? tubeFrame(g, 0, -W / 2, W / 2, { leg, zBot, gd, peak: P.peak })
      : portalFrame(g, 0, -W / 2, W / 2, { leg, zBot, gd, cw, wb, peak: P.peak, colBr: c.Um >= 245 ? 'x' : 'z' });
    const face = tube ? 0.2 : cw / 2, e = Math.max(0.5, P.strL);
    const N = clearanceN(c.Um, c.LI, c.SI, c.clr).pe / 1000;
    // Strings fall away from the beam at about 17 degrees, as line strings on a gantry do (the line
    // itself drops to the first tower). The gantry is a terminal support: the line is strained on
    // its side only, and the bay's downlead leaves the dead-end's jumper pad, looping under the
    // girder N + 0.1 m clear of its faces before it drops to the equipment (no tension set on the
    // station side, where nothing pulls)
    const drop = Math.min(1.4, 0.3 * e), h = 2 * (face + e), tf = e / h;
    const D = r2(Math.max(0.3, 0.15 + N + 0.1 - drop) / (4 * tf * (1 - tf)));
    const nb = bundleN(c.Um), rc = c.cond / 2, ends = [], pins = [];
    const put = (pts, phase, stub = false, jl = false) => {
      // A bundle's sub-conductors leave their own dead-ends: no taper at the string end
      for (const q of bundleParts(pts, nb, rc, { t0: nb > 1 ? 0 : 0.6, t1: stub ? 0 : 0.6 })) g.add(jl ? { ...q, stub, phase, jl } : { ...q, stub, phase });
    };
    const dt = new Detail(g);
    ctx.ph.forEach((y, k) => {
      // The tension string off the bottom chord towards the line, and the line out of its clamp
      const zc = zBot - 0.1 - drop, b = [face + e, y, zc];
      // With a real span, lines.js fits the string and jumper once the tower is placed.
      const pin = [face, y, zBot + 0.05];
      // The strain plate (a lug under a tubular beam) the shackle pins through, bolted to the chord
      const pw = nb > 1 || c.Um >= 300 ? 0.1 : 0.022;
      g.box(face + 0.02, y, pin[2] - 0.07, 0.2, pw, tube ? 0.17 : 0.2, 'galv');
      for (const s of [-1, 1]) bolt(g, [face - 0.04 + s * 0.05, y - pw / 2, pin[2] + 0.06], [0, -1, 0], 0.011);
      let pad = [b[0] - 0.4, y, zc - 0.1];
      if (ctx.noStub) pins.push(pin);
      else pad = gantryString(g, pin, b, c, { ins: P.ins }).pad;
      ends.push(b);
      if (P.stub > 0 && !ctx.noStub) put(lineStub(b, P.stub, 1, 0), k, true);
      // The jumper from the dead-end's jumper pad under the girder, N + 0.1 m below its faces, to
      // the low point under its centre, where a span landing on the bay side meets it. A bay that
      // takes a downlead off the clamp draws its own from the clamp and drops this one (jl).
      const jp = [], hp = 2 * pad[0], Dp = pad[2] - (zc - D);
      for (let j = 0; j <= 6; j++) { const u = j / 12; jp.push([pad[0] - hp * u, y, r2(pad[2] - 4 * Dp * u * (1 - u))]); }
      if (!ctx.noStub) put(jp, k, false, true);
      const t = jp[jp.length - 1];
      // d: where the bay's downlead lands
      term.push({ t, d: t });
      ctx.live.push({ k, lowZ: r2(zc - D), insBase: null, halfW: 0.2 });
    });
    // The earthwire across the gantry from peak to peak, and out to the first tower
    // (ctx.ew: 'none' where no shield wire is on this gantry, 'clamps' where one run by hand is)
    if (P.peak > 0 && fr.tips.length > 1 && !ctx.ew) g.tube(bundleSag(fr.tips[0], fr.tips[1]), 0.006, 'steelw');
    if (P.peak > 0 && P.stub > 0 && !ctx.noStub && !ctx.ew) for (const tp of fr.tips) g.tube(lineStub(tp, P.stub - tp[0], 0.85, tp[1] * -0.2), 0.006, 'steelw').stub = true;
    // Earthwire tension sets at each peak: a strain plate on the cap, a shackle and a tension clamp
    // towards the line and towards the other peak (layout.js bonds each clamp to the peak with
    // its copper jumper)
    if (P.peak > 0 && ctx.ew !== 'none') for (const tp of fr.tips) {
      if (!built.get(tp[1] < 0 ? -W / 2 : W / 2)) continue;
      const sy = -Math.sign(tp[1]) || 1, z = tp[2] - 0.05;
      g.box(tp[0] + 0.05, tp[1], z - 0.06, 0.34, 0.016, 0.12, 'galv');
      for (const [dx, dy] of [[1, 0], [0, sy]]) {
        const p0 = [tp[0] + dx * 0.12, tp[1] + dy * 0.12, z], p1 = [tp[0] + dx * 0.24, tp[1] + dy * 0.24, z + 0.02], p2 = [tp[0] + dx * 0.6, tp[1] + dy * 0.6, z + 0.03];
        dt.cylAx(p0, p1, 0.01, 'galv');
        g.cylAx(p1, p2, 0.022, 'galv', 0.012);
      }
    }
    // The steel each built column stands on and what is fixed to it
    const z0 = 0.33, zTop = fr.zTop;
    const bd = r2(Math.max(0.45, gd * 0.7)), rb = r2(0.17 + 0.006 * zTop), rt = r2(Math.max(0.12, rb * 0.65));
    const rAt = z => rb + (rt - rb) * (z - z0) / Math.max(1, zTop - z0);
    // Half the column's width along the line pull (x) at z, out to the angle chords
    const hx = z => tube ? rAt(z) : (wb + (cw - wb) * (z - z0) / Math.max(1, zTop - z0)) / 2;
    const hy = z => tube ? rAt(z) : cw / 2;
    const opgw = P.peak > 0 && ctx.ew !== 'none' ? (P.opgw === 'both' ? [-W / 2, W / 2] : P.opgw === 'one' ? [W / 2] : []) : [];
    let board = false;
    for (const y of [-W / 2, W / 2]) {
      if (!built.get(y)) continue;
      const so = Math.sign(y) || 1;
      // A second earth lead to the grid on the other side of the pier
      const ax = tube ? 2 * rb + 0.6 : wb + 0.45;
      riser(g, -ax / 2 - 0.01, y, 0.45, -1, 0);
      // Anti-climb guard: the climbing column has its own with the step bolts
      if (y !== -W / 2 && zTop > 3) g.box(0, y, 2.3, 2 * hx(2.45) + 0.5, 2 * hy(2.45) + 0.5, 0.3, 'fence');
      // A do-not-climb notice on the bay face of each column
      new Detail(g).box(-hx(2.0) - 0.024, y, 1.765, 0.012, 0.32, 0.47, 'sign');
      placard(g, [-hx(2.0) - 0.031, y, 2.0], [-1, 0, 0], 0.3, 0.45, 'climb');
      // and under it, on the first column, the bay's name board: its name and voltage
      if (!board) {
        board = true;
        new Detail(g).box(-hx(1.45) - 0.024, y, 1.33, 0.012, 0.62, 0.22, 'sign');
        placard(g, [-hx(1.45) - 0.031, y, 1.44], [-1, 0, 0], 0.6, 0.2, 'bay');
      }
      // Bolted splices where a column is longer than a transported length (about 7 m)
      const H = zTop - z0, ns = Math.floor(H / 7);
      for (let i = 1; i <= ns; i++) {
        const z = z0 + H * i / (ns + 1);
        if (tube) {
          dt.cyl(0, y, z - 0.03, rAt(z) + 0.05, 0.06, 'steel');
          boltCircle(g, [0, y, z + 0.03], rAt(z) + 0.025, 8, [0, 0, 1], 0.014);
        } else for (const sx of [-1, 1]) for (const sy of [-1, 1]) dt.box(sx * hx(z), y + sy * cw / 2, z - 0.2, 0.09, 0.09, 0.4, 'galv');
      }
      if (tube) {
        // Handhole at the foot, on the bay side, and an earth boss under it
        dt.box(-rAt(0.9) - 0.005, y, 0.75, 0.02, 0.13, 0.32, 'steel');
        bolt(g, [-rAt(0.9) - 0.016, y, 0.91], [-1, 0, 0], 0.01);
        dt.box(-rAt(0.55) - 0.02, y + 0.1, 0.5, 0.04, 0.06, 0.06, 'steel');
        bolt(g, [-rAt(0.55) - 0.04, y + 0.1, 0.53], [-1, 0, 0], 0.012);
        // The beam sits in a saddle collar on each pole, bolted through
        const zc0 = zBot - 0.08, rr = rAt(zc0 + bd / 2) + 0.03;
        g.cyl(0, y, zc0, rr, bd + 0.16, 'steel');
        for (const s of [-1, 1]) bolt(g, [s * (rr + 0.005), y - so * 0.05, zBot + bd / 2], [s, 0, 0], 0.016);
      }
      // OPGW: the downlead from the peak down the outer face in clamps about every 1.5 m, the
      // splice box above the anti-climb guard with the spare coiled beside it, and the fibre cable
      // in a guard pipe down into the ground
      if (opgw.includes(y)) {
        const tp = fr.tips.find(t => Math.sign(t[1]) === so) || [0, y, zTop + P.peak];
        const oy = z => y + so * (hy(z) + 0.05), ox = z => tube ? 0 : hx(z) - 0.03;
        const zb = 3.2, pts = [[tp[0] + 0.25, tp[1], tp[2] - 0.02], [0.06, y + so * ((tube ? 0.1 : (cw + 0.3) / 4) + 0.05), zTop + P.peak * 0.5]];
        for (let z = zTop; z > zb + 0.9; z -= 1.5) pts.push([ox(z), oy(z), z]);
        pts.push([ox(zb + 0.9), oy(zb + 0.9), zb + 0.9]);
        g.tube(pts, 0.009, 'alu');   // (aluminium-clad: not one of the yard's earthwire spans)
        for (let i = 2; i < pts.length; i++) {
          const p = pts[i];
          dt.box(p[0], (p[1] + y + so * hy(p[2])) / 2, p[2] - 0.03, 0.06, Math.abs(p[1] - y) - hy(p[2]) + 0.02, 0.06, 'galv');
        }
        // The splice box, with its spare OPGW coiled on a bracket above it
        const bx = ox(zb), by = y + so * (hy(zb) + 0.12);
        g.box(bx, by, zb, 0.4, 0.16, 0.55, 'cab');
        dt.box(bx, by - so * 0.09, zb + 0.1, 0.3, 0.03, 0.35, 'galv');
        const coil = [], cz = zb + 1.05, R = 0.33;
        for (let i = 0; i <= 20; i++) { const t = i / 20 * 2 * Math.PI; coil.push([bx + Math.cos(t) * R, by + so * 0.02, cz + Math.sin(t) * R]); }
        dt.tube(coil, 0.018, 'alu');
        dt.cylAx([bx, by + so * 0.02, zb + 0.55], [bx, by + so * 0.02, cz - R], 0.009, 'alu');
        // The fibre cable down from the box in a guard pipe into a duct at the pier
        g.cylAx([bx + 0.1, by, zb], [bx + 0.1, by, 0.33], 0.03, 'galv');
        dt.cylAx([bx + 0.1, by, 0.33], [bx + 0.1, by, -0.3], 0.05, 'duct');
      }
    }
    // A bolted splice at midspan of a lattice girder longer than a transported length
    if (!tube && W - cw > 12) for (const sx of [-1, 1]) for (const z of [zBot, zBot + gd]) dt.box(sx * cw / 2, 0, z - 0.05, 0.1, 0.45, 0.1, 'galv');
    // ends: each phase's dead end on the line side, where a span off the gantry starts (a line to
    // its first tower, or a slack span to a transformer); tips: the earthwire clamps
    // beam: the girder's half width along the bay and its underside, which a downlead clears by N
    return { prims: g.p, term, ends, pins, tips: P.peak > 0 ? fr.tips : [], beam: { face, zBot } };
  },
});
