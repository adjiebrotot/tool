/* Line entry gantry (gantry): one component of the library, in a file of its own (library.js gathers them).
   Its steelwork is in gantry-steel.js; what it shares with the other structures is in structures.js.

   What a real line entry gantry (a dead-end or terminal structure) carries, as utilities and
   their hardware makers build it, and what this model draws:
   - The strain string at each phase hangs from a strain plate bolted flat under the girder's bottom
     chord (a vang on the side of a beam). From the steel: a dee shackle and a ball eye, the string
     (cap and pin discs of toughened glass, or a composite long rod), a socket clevis, a turnbuckle
     sag adjuster and the compression dead-end on the conductor. From Um 300 kV, and wherever one
     string would not carry the pull, the string is doubled: a yoke plate at the steel, a yoke at the
     line end, and one dead-end per sub-conductor of the twin or quad bundle (the arrangement of a
     maker's double-string bundle dead-end assembly, PLP's for one).
   - The strings are rated three times the everyday pull, and 120 kN at the least (PGCIL's figure
     below 765 kV), in the strength classes of IEC 60305: a U120 disc is 255 mm across, U160 280,
     U210 300, U300 330.
   - Each dead-end has a jumper pad near its eye end; the jumper to the bay bolts to it.
   - Disc strings carry arcing horns from Um 123 kV and a grading ring at the line end from 362 kV.
     A composite string carries a corona ring at its line end from 145 kV, and at both ends from
     362 kV, as the makers' application guides ask.
   - At each earthwire peak two plates with shackles and tension clamps take the shield wire out to
     the line and the wire across the bay, bonded to the steel. Where the line's earthwire is OPGW,
     its downlead comes down the outer column in clamps 1.5 m apart to a splice box above the
     anti-climb guard, with its spare coiled beside it, and the underground fibre cable runs down to
     ground in a guard pipe.
   - Both columns carry a danger notice, an anti-climb guard of barbed wire and two earth strips to
     the grid; one has step bolts (M16, 0.4 m apart, from 2.5 m) and a safety line.
   - The girder carries a plate for each phase over its string and the bay's name board, on both faces
     (number-plates.js); the phases are lettered and coloured by the drawing's phase naming.
   Left out: the girder's camber (a few centimetres in a span), jumper suspension strings and the
   welds. */

import { def, r2, Geo, clearanceN } from './common.js';
import { Detail, bolt, bolts } from './detail.js';
import { rrect } from './shapes.js';
import { girderPlates } from './number-plates.js';
import { tubularAt, strainLen, baseW, gantryCw, girderD, bundleN, bundleParts, lineStub, bundleSag, BUNDLE_SP } from './structures.js';
import { linePull, gantryLoads, latticeGantry, postGantry, columnFittings, strainPlate, strainHole, peakHead, shackle, HOLE } from './gantry-steel.js';
import { roundPole } from '../geo.js';

const at = (p, e, k) => [p[0] + e[0] * k, p[1] + e[1] * k, p[2] + e[2] * k];
const off = (p, n, k, z = 0) => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + z];

/* The insulators a pull of T kN asks for: n strings, each of class U (kN, IEC 60305), its discs r in
   radius. Two strings from Um 300 kV, or where one of the usual classes would not carry it. */
const DISC = [[120, 0.128], [160, 0.14], [210, 0.15], [300, 0.165], [400, 0.19], [530, 0.19]];
export function stringFor(T, Um) {
  const n = Um >= 300 || 3 * T > 210 ? 2 : 1, [U, r] = DISC.find(d => d[0] >= 3 * T / n) || DISC[DISC.length - 1];
  return { n, U, r };
}
// Where a gantry's string is pinned: { from, up } in the frame of its pin (gantryString's options)
export const pinnedAt = (P, pin) => strainHole(P.style, pin);

/* A dead-end tension string from a (the pin on the steel) to b (where the conductor leaves its
   dead-end clamps), for the class c. o.ins: 'glass' (default) or 'poly' (composite); o.pull, the
   phase's pull in kN; o.from and o.up, the strain plate's hole and whether its pin is upright.
   Returns { pad }: the middle of the jumper pads, where a jumper to the bay starts. A bundle's
   sub-conductors each end in their own clamp, square to the string as bundleParts lays them. */
export function gantryString(g, a, b, c, o = {}) {
  // (its length is taken from a, as the layout does, wherever the plate's hole is)
  const D0 = b.map((v, i) => v - a[i]), L0 = Math.hypot(...D0);
  a = o.from || a;
  const Um = c.Um, mat = o.ins || 'glass', R = stringFor(o.pull || 0, Um), kf = Math.sqrt(R.U / 120), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]);
  if (L < 0.3) return { pad: b };
  const e = d.map(v => v / L), hl = Math.hypot(e[0], e[1]) || 1, n = [-e[1] / hl, e[0] / hl, 0], yaw = Math.atan2(e[1], e[0]);
  const nb = bundleN(Um), dbl = R.n > 1, D = new Detail(g);
  // Square to the string, up from it
  const up = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]];
  // Fittings at the steel end (fs) and the line end (fl), the insulator between them
  const fs = Math.max(Math.min(0.12, L0 * 0.12), Math.min(dbl ? 0.42 : 0.24, L0 * 0.16) - (o.from ? HOLE : 0)), fl = Math.min(dbl ? 0.95 : 0.62, L0 * 0.32);
  const ia = at(a, e, fs), ib = at(b, e, -fl), il = L - fs - fl;
  // The dee shackle on the strain plate, its pin upright through a flat plate or level through a vang
  const dee = q => shackle(g, a, e, o.up ? up : n, 0.013 * kf, Math.hypot(...q.map((v, i) => v - a[i])) + 0.012, 0.009 * kf);
  const lay = (p, q, w) => {
    // The insulator from p to q: discs at their 146 mm pitch, or a composite rod's sheds
    const ins = g.insAx(p, q, mat === 'poly' ? 0.065 * Math.sqrt(kf) : R.r, mat === 'poly' ? 0.014 * kf : 0.03 * kf, mat);
    if (ins) ins.n = Math.max(2, Math.min(120, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / (mat === 'poly' ? 0.055 : 0.146))));
    // The end fittings: a rod's crimped ferrules, a disc string's ball and socket caps
    for (const [f, i] of [[p, 1], [q, -1]]) mat === 'poly' ? D.cylAx(at(f, e, -0.06), at(f, e, 0.06), 0.03 * kf, 'galv') : D.cylAx(at(f, e, -0.012 * i), at(f, e, 0.062 * i), 0.036 * kf, 'galv', 0.039 * kf);
    return ins;
  };
  const k1 = Math.min(0.12, Math.max(Math.min(0.07, fs * 0.7), fs * 0.45)), dl = Math.min(0.55, fl * 0.7);
  if (dbl) {
    // Shackle, link and the yoke plate at the steel; ball Y-clevises out to the two strings
    const s1 = at(a, e, k1), yA = at(a, e, fs * 0.55), hs = BUNDLE_SP / 2, t = 0.02 * kf, pin = 0.017 * kf;
    dee(s1);
    g.cylAx(s1, at(yA, e, -0.02), 0.02 * kf, 'galv');
    // A plate lying along the string, back on its middle plane: a triangle to one pin, or a bar for two
    const yoke = (c, pg) => D.ext(at(c, up, -t / 2), up, t, pg, 'galv', { u: e });
    g.box(yA[0] + e[0] * 0.04, yA[1] + e[1] * 0.04, yA[2] - 0.012, 0.1, BUNDLE_SP + 0.14, 0.024, 'galv', yaw).only2d = true;
    yoke(yA, [[-0.045, -0.05], [0.05, -hs - 0.05], [0.09, -hs - 0.045], [0.09, hs + 0.045], [0.05, hs + 0.05], [-0.045, 0.05]]);
    const yB = at(b, e, -fl + 0.14), h = nb >= 4 ? BUNDLE_SP + 0.14 : 0.14, clevis = [];
    for (const s of [1, -1]) {
      const p0 = off(at(yA, e, 0.055), n, s * hs), p1 = off(ia, n, s * hs), q1 = off(ib, n, s * hs), q0 = off(yB, n, s * hs);
      // The clevis's two cheeks over the yoke, on a pin through it
      for (const [p, k] of [[p0, 1], [q0, -1]]) { D.cylAx(at(at(p, up, -t - 0.012), e, 0), at(p, up, t + 0.012), pin * 0.7, 'galv'); clevis.push(at(p, up, t + 0.012)); g.cylAx(at(p, e, -k * 0.012), k > 0 ? p1 : q1, 0.022 * kf, 'galv', 0.016 * kf); }
      lay(p1, q1);
    }
    // The yoke at the line end: a bar in the strings' plane, or a square frame round a quad bundle
    g.box(yB[0], yB[1], yB[2] - h / 2, 0.03, BUNDLE_SP + 0.14, h, 'galv', yaw).only2d = true;
    if (nb < 4) yoke(at(yB, e, 0.01), [[-0.055, -hs - 0.05], [0.055, -hs - 0.05], [0.055, hs + 0.05], [-0.055, hs + 0.05]]);
    else D.ext(at(yB, e, -t / 2), e, t, rrect(h, h, 0.05), 'galv', { u: n, holes: [rrect(BUNDLE_SP - 0.13, BUNDLE_SP - 0.13, 0.04)] });
    const q = bolts(g, clevis, up, pin); if (q) q.plain = true;
  } else {
    const s1 = at(a, e, k1);
    dee(s1);
    g.cylAx(s1, ia, 0.018 * kf, 'galv', 0.013 * kf);
    lay(ia, ib);
    // Socket clevis and a turnbuckle sag adjuster to the dead-end's eye
    const t0 = at(ib, e, Math.min(0.05, fl * 0.15)), t1 = at(b, e, 0.01 - dl * 0.8);
    g.cylAx(ib, t0, 0.02 * kf, 'galv');
    const tl = Math.hypot(t1[0] - t0[0], t1[1] - t0[1], t1[2] - t0[2]);
    g.cylAx(t0, t1, 0.012 * kf, 'galv');
    // its body two bars between the threaded eyes
    if (tl > 0.1) for (const s of [-1, 1]) {
      D.cylAx(at(at(t0, e, tl * 0.2), up, s * 0.02 * kf), at(at(t0, e, tl * 0.8), up, s * 0.02 * kf), 0.008 * kf, 'galv');
      D.cylAx(at(t0, e, tl * (0.5 + s * 0.34) - 0.014), at(t0, e, tl * (0.5 + s * 0.34) + 0.014), 0.029 * kf, 'galv');
    }
  }
  // The compression dead-ends: a steel eye, the aluminium body with its jumper pad and the
  // sleeve tapering onto the conductor. Twin: side by side; quad: two by two
  const subs = nb >= 4 ? [[1, 1], [-1, 1], [-1, -1], [1, -1]] : nb === 2 ? [[1, 0], [-1, 0]] : [[0, 0]];
  const yE = at(b, e, -dl);
  for (const [sn, sz] of subs) {
    const w = BUNDLE_SP / 2, q = off(b, n, sn * w, sz * w), eye = off(yE, n, sn * w, sz * w);
    if (dbl) g.cylAx(off(at(b, e, -fl + 0.17), n, sn * w, sz * w), eye, 0.012, 'galv');
    const body = at(eye, e, dl * 0.2);
    if (dbl) D.cylAx(eye, body, 0.022, 'steel');
    g.cylAx(body, at(q, e, -dl * 0.3), 0.034, 'alu');
    g.cylAx(at(q, e, -dl * 0.3), q, 0.034, 'alu', c.cond / 2 + 0.006);
    // The jumper pad, a flag angled down off the body near its eye end
    const pc = [body[0] + e[0] * 0.08, body[1] + e[1] * 0.08, body[2] - 0.075];
    g.box(pc[0], pc[1], pc[2] - 0.055, 0.12, 0.018, 0.11, 'alu', yaw);
    for (const s of [-1, 1]) bolt(g, [pc[0] + e[0] * 0.03 * s, pc[1] + e[1] * 0.03 * s, pc[2] - 0.03], n, 0.009);
    // The jumper's compression terminal on the pad
    D.cylAx([pc[0], pc[1], pc[2] - 0.02], [pc[0], pc[1], pc[2] - 0.115], Math.max(0.03, c.cond / 2) + 0.005, 'alu');
  }
  // The middle of the jumpers' ends, just under the pads
  const pad = b.map((v, i) => v + D0[i] / L0 * ((i === 2 ? 0 : 0.08) - dl * 0.8) - (i === 2 ? 0.155 : 0));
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
        if (q) D.cylAx(off(p, n, q * wid), p0, 0.011, 'galv');
        D.cylAx(p0, top, 0.011, 'galv'); D.cylAx(top, tip, 0.011, 'galv');
      }
    }
    if (Um >= 362) ring(at(ib, e, -0.06), wid + (Um >= 500 ? 0.34 : 0.3));
  }
  return { pad };
}

// How steeply a tension string falls from the girder to its dead end, by its length (m per m)
export const stringFall = strL => { const e = Math.max(0.5, strL); return (0.15 + Math.min(1.4, 0.3 * e)) / e; };

/* ---- Line entry gantry --------------------------------------------------------------------- */
def({
  type: 'gantry', name: 'Line entry gantry', short: 'Line gantry', group: 'line', desig: 'G1', role: 'end', kind: 'bay',
  params: [
    { k: 'beamZ', label: 'Beam height', unit: 'm', min: 4, max: 40, step: 0.1, def: c => c.spanZ, tip: 'Where the line is strained off.' },
    { k: 'peak', label: 'Earthwire peak', unit: 'm', min: 0, max: 10, step: 0.1, def: c => r2(2 + c.Um / 200), tip: 'Of the columns above the beam, for a shield wire.' },
    { k: 'style', label: 'Structure', opts: [['lattice', 'Lattice steel'], ['tubular', 'Tubular steel'], ['hsec', 'H-section steel']], def: c => tubularAt(c.Um) ? 'tubular' : 'lattice' },
    { k: 'cols', label: 'Columns', opts: [['two', 'Two, the beam between them'], ['one', 'One, the beam a crossarm']], def: () => 'two', when: P => P.style !== 'lattice' },
    { k: 'pull', label: 'Line pull, each phase', unit: 'kN', min: 2, max: 120, step: 1, def: c => linePull(c.Um), tip: 'Everyday tension. It sizes the steel, the anchor bolts and the strings.' },
    { k: 'strL', label: 'Tension string length', unit: 'm', min: 0.5, max: 8, step: 0.05, def: c => strainLen(c.Um), tip: 'With its fittings. Doubled from 300 kV, or where the pull is too much for one.' },
    { k: 'ins', label: 'Tension insulators', opts: [['glass', 'Toughened glass discs'], ['poly', 'Composite long rod']], def: () => 'glass' },
    { k: 'opgw', label: 'Optical earthwire (OPGW)', opts: [['none', 'None'], ['one', 'One earthwire'], ['both', 'Both earthwires']], def: c => c.Um >= 72.5 ? 'one' : 'none', tip: 'Comes down a column to a splice box.' },
    { k: 'stub', label: 'Line shown beyond', unit: 'm', min: 0, max: 60, step: 1, def: () => 12 },
  ],
  len: (P, c) => baseW(gantryCw(c.Um), P.beamZ),
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, W = ctx.W, Zb = P.beamZ, term = [];
    const cw = gantryCw(c.Um), gd = girderD(c.Um), wb = baseW(cw, Zb), lat = P.style === 'lattice', one = !lat && P.cols === 'one', arm = Math.max(...ctx.ph.map(Math.abs)) + 0.35;
    // The girder's centre line at beamZ; the strings hang from its bottom chord
    const bd = Math.max(0.45, gd * 0.7), zBot = lat ? Zb - gd / 2 : Zb - bd / 2;
    const loads = gantryLoads(P, c, W, lat ? zBot + gd : zBot + r2(bd));
    const o = { ya: one ? -arm : -W / 2, yb: one ? arm : W / 2, one, leg: ctx.leg, zBot, gd, cw, wb, peak: P.peak, loads, phases: ctx.ph };
    const fr = lat ? latticeGantry(g, { ...o, br: c.Um >= 245 ? 'x' : 'z' }) : postGantry(g, { ...o, h: P.style === 'hsec' });
    const face = lat ? cw / 2 : 0.2, N = clearanceN(c.Um, c.LI, c.SI, c.clr).pe / 1000;
    // (one column stands in the way of the phase on its line: that one is dead-ended N clear of it, and goes round it)
    girderPlates(g, { x: 0, face: P.style === 'hsec' ? 0.15 : face, zBot, d: lat ? gd : r2(bd), bars: P.style !== 'tubular', ph: ctx.ph, board: one ? null : 'bay', col: one ? fr.hx(zBot + bd / 2) : 0 });
    const past = one ? r2(fr.rb + N + c.cond / 2 + 0.03) : 0, e = Math.max(0.5, P.strL, past - face + (one ? 0.45 : 0));
    // Strings fall away from the beam at about 17 degrees, as line strings on a gantry do (the line
    // itself drops to the first tower). The gantry is a terminal support: the line is strained on
    // its side only, and the bay's downlead leaves the dead-end's jumper pad, looping under the
    // girder N + 0.1 m clear of its faces before it drops to the equipment (no tension set on the
    // station side, where nothing pulls)
    const drop = Math.min(1.4, 0.3 * e), h = 2 * (face + e), tf = e / h;
    const D = r2(Math.max(0.3, 0.15 + N + 0.1 - drop) / (4 * tf * (1 - tf)));
    const nb = bundleN(c.Um), rc = c.cond / 2, ends = [], pins = [], kf = Math.sqrt(stringFor(P.pull, c.Um).U * stringFor(P.pull, c.Um).n / 120);
    const put = (pts, phase, stub = false, jl = false) => {
      // A bundle's sub-conductors leave their own dead-ends: no taper at the string end
      for (const q of bundleParts(pts, nb, rc, { t0: nb > 1 ? 0 : 0.6, t1: stub ? 0 : 0.6 })) g.add(jl ? { ...q, stub, phase, jl } : { ...q, stub, phase });
    };
    ctx.ph.forEach((y, k) => {
      // (on one column with no line going on, a span that lands on it ends at its own strings, clear of the column)
      if (one && ctx.lands) {
        const t = [ctx.lands * past, y, r2(zBot - 0.3)];
        ends.push(t); term.push({ t, d: t }); ctx.live.push({ k, lowZ: t[2], insBase: null, halfW: 0.05 });
        return;
      }
      // The tension string off the bottom chord towards the line, and the line out of its clamp
      const zc = zBot - 0.1 - drop, b = [face + e, y, zc];
      // With a real span, lines.js fits the string and jumper once the tower is placed.
      const pin = [face, y, zBot + 0.05];
      strainPlate(g, fr, P.style, pin, Math.min(1.6, kf));
      let pad = [b[0] - 0.4, y, zc - 0.1];
      if (ctx.noStub) pins.push(pin);
      else pad = gantryString(g, pin, b, c, { ins: P.ins, pull: P.pull, ...pinnedAt(P, pin) }).pad;
      ends.push(b);
      if (P.stub > 0 && !ctx.noStub) put(lineStub(b, P.stub, 1, 0), k, true);
      // The jumper from the dead-end's jumper pad under the girder, N + 0.1 m below its faces, to
      // the low point under its centre, where a span landing on the bay side meets it. A bay that
      // takes a downlead off the clamp draws its own from the clamp and drops this one (jl).
      const jp = [], way = one && Math.abs(y) < past ? roundPole(pad, [0, past], past) : null, to = [0, way ? past : y], Dp = pad[2] - (zc - D);
      for (let j = 0; j <= 6; j++) { const u = j / 12, v = 2 * u; const p = way ? way.along(v) : [pad[0] + (to[0] - pad[0]) * v, y + (to[1] - y) * v]; jp.push([...p, r2(pad[2] - 4 * Dp * u * (1 - u))]); }
      if (!ctx.noStub) put(jp, k, false, true);
      const t = jp[jp.length - 1];
      // d: where the bay's downlead lands
      term.push({ t, d: t });
      ctx.live.push({ k, lowZ: r2(zc - D), insBase: null, halfW: one ? 0.05 : 0.2 });
    });
    // The earthwire across the gantry from peak to peak, and out to the first tower
    // (ctx.ew: 'none' where no shield wire is on this gantry, 'clamps' where one run by hand is)
    if (P.peak > 0 && fr.tips.length > 1 && !ctx.ew) g.tube(bundleSag(fr.tips[0], fr.tips[1]), 0.006, 'steelw');
    if (P.peak > 0 && P.stub > 0 && !ctx.noStub && !ctx.ew) for (const tp of fr.tips) g.tube(lineStub(tp, P.stub - tp[0], 0.85, tp[1] * -0.2), 0.006, 'steelw').stub = true;
    // What is fixed to each column this gantry builds (a neighbour may already stand on a shared one)
    const opgw = P.peak > 0 && P.opgw !== 'none' && ctx.ew !== 'none' ? (one ? [0] : P.opgw === 'both' ? [-W / 2, W / 2] : [W / 2]) : [];
    fr.built.forEach((y, i) => {
      const tip = fr.tips.find(t => t[1] === y);
      // (the wires leave the peak at the slopes lineStub and bundleSag give them)
      if (tip && ctx.ew !== 'none') peakHead(g, tip, tip[2] - (lat ? 0.168 : 0.132), -Math.sign(y) || 1);
      columnFittings(g, { ...fr, zKink: lat ? zBot : 0 }, y, { climb: one || y === -W / 2, board: i === 0, opgw: opgw.includes(y), peak: P.peak });
    });
    // ends: each phase's dead end on the line side, where a span off the gantry starts (a line to
    // its first tower, or a slack span to a transformer); tips: the earthwire clamps
    // beam: the girder's half width along the bay and its underside, which a downlead clears by N
    // (round: how far off its one column a conductor goes past it)
    return { prims: g.p, term, ends, pins, tips: P.peak > 0 ? fr.tips : [], beam: { face, zBot, ...(one ? { round: past } : {}) }, ...(one ? { one } : {}) };
  },
});
