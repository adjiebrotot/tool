/* The line entry gantry: what each parameter does in life, in figures (parts.mjs runs it), and that
   its steel holds together. */
import { make, solid, points, box, near, assert } from './lib.mjs';
import { latFit } from '../../builder/js/geo.js';
import { linePull, angleFor, anchorFor, wideFor } from '../../builder/js/parts/gantry-steel.js';
import { stringFor } from '../../builder/js/parts/line-gantry.js';

const G = (P = {}, kv = 132, o) => make('gantry', P, kv, o);
const lats = p => solid(p).filter(q => q.k === 'lat'), ins = p => solid(p).filter(q => q.k === 'ins');
const of = (p, k, m) => solid(p).filter(q => q.k === k && (!m || q.m === m));
const up = q => Math.abs(q.q[2] - q.p[2]) > 0.1;
const legs = p => lats(p).filter(q => up(q) && q.p[2] < 1), beam = p => lats(p).find(q => !up(q));
// The nuts on the base plate, one row a column (a pole's plate stands higher the thicker its levelling nuts)
const anchors = p => { const n = of(p, 'bolts').filter(q => q.a[2] === 1 && q.pts[0][2] > 0.32 && q.pts[0][2] < 0.6), z = Math.min(...n.map(q => q.pts[0][2])); return n.filter(q => q.pts[0][2] < z + 1e-6); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const KV = [33, 66, 132, 220, 400, 500], STYLES = ['lattice', 'tubular', 'hsec'];
// The least distance from a point to a primitive's box
const gap = (p, q) => { const b = box([q]); return Math.hypot(...p.map((v, i) => Math.max(0, b.lo[i] - v, v - b.hi[i]))); };

/* What the layout reads is the drawings' gantry, whatever steel is drawn: strings, terminals, tips */
for (const kv of KV) for (const style of STYLES) {
  const p = G({ style }, kv), q = G({ style, pull: 60 }, kv);
  for (const k of ['term', 'ends', 'tips', 'beam', 'live']) assert.ok(same(p[k], q[k]), kv + style + ' the pull leaves ' + k);
  near(p.ends[0][0] - p.beam.face, p.P.strL);
  near(p.tips[0][2] - p.P.beamZ - p.P.peak, style === 'lattice' ? p.P.beamZ - p.beam.zBot + 0.18 : p.P.beamZ - p.beam.zBot + 0.14, 0.01);
  // One pier a column, and two earth strips out of each
  assert.equal(p.prims.filter(v => v.k === 'box' && v.m === 'conc').length, 2);
  assert.equal(p.prims.filter(v => v.earthTail).length, 4);
}

/* Beam height: the strings hang from the girder's bottom chord, and a taller column has a wider foot
   and more to bend it */
{ const a = G({ beamZ: 8 }), b = G({ beamZ: 20 });
  near(b.beam.zBot - a.beam.zBot, 12);
  assert.ok(legs(b)[0].w > legs(a)[0].w); assert.ok(legs(b)[0].leg[0] >= legs(a)[0].leg[0]);
  // More lengths to splice, none past about 7 m
  const n = p => of(p, 'ext').filter(q => Math.abs(q.len - 0.44) < 0.002).length / 8;
  assert.equal(n(a), 1); assert.equal(n(b), 2); }

/* Peak: the earthwires rise with it; none, and there is no earthwire, clamp or optical cable */
{ const a = G({ peak: 2 }), b = G({ peak: 5 }), z = G({ peak: 0, opgw: 'both' });
  near(b.tips[0][2] - a.tips[0][2], 3); assert.equal(z.tips.length, 0);
  assert.equal(of(z, 'tube', 'steelw').length, 0); assert.equal(of(z, 'box', 'cab').length, 0);
  assert.equal(lats(a).length - lats(z).length, 2); }

/* Structure: angles, a tapered pole, or an H section; the string's pin is upright through a flat plate
   on a lattice girder and level through a vang on a beam */
{ const [l, t, h] = STYLES.map(style => G({ style }));
  assert.ok(lats(l).length === 7 && !lats(t).length && !lats(h).length);
  assert.equal(of(t, 'cyl', 'steel').filter(q => q.len > 8).length, 2);
  assert.equal(of(h, 'ext').filter(q => q.pg.length === 12 && q.a[2] === 1).length, 2);
  assert.equal(h.prims.filter(q => q.column).length, 2); near(t.beam.face, 0.2); near(h.beam.face, 0.2); }

/* Line pull: PGCIL and AEGCL's figures by voltage; heavier angles, wider poles, deeper H sections,
   thicker anchors, stronger discs, and a second string where one would not hold it */
assert.deepEqual([36, 72.5, 145, 245, 420].map(linePull), [8, 8, 10, 20, 40]);
for (const kv of KV) assert.equal(G({}, kv).P.pull, linePull(G({}, kv).c.Um));
{ const T = [2, 10, 40, 120], l = T.map(pull => G({ pull })), t = T.map(pull => G({ pull, style: 'tubular' })), h = T.map(pull => G({ pull, style: 'hsec' }));
  const rise = (a, m) => a.forEach((v, i) => assert.ok(!i || v >= a[i - 1], m + ' ' + a)) || assert.ok(a[3] > a[0], m + ' ' + a);
  rise(l.map(p => legs(p)[0].leg[0]), 'leg'); rise(l.map(p => legs(p)[0].bl[0]), 'brace'); rise(l.map(p => beam(p).leg[0]), 'chord');
  for (const v of [l, t, h]) rise(v.map(p => anchors(p)[0].r), 'anchor'); rise(t.map(p => Math.max(...of(p, 'cyl', 'steel').filter(q => q.len > 8).map(q => q.r))), 'pole');
  rise(h.map(p => { const b = box(of(p, 'ext').filter(q => q.pg.length === 12 && q.a[2] === 1)); return b.size[0]; }), 'H');
  assert.deepEqual(l.map(p => ins(p).length), [3, 3, 3, 6]);
  near(ins(l[1])[0].r, 0.128); assert.ok(ins(G({ pull: 60 }))[0].r > 0.128);
  // Twice the pull, a quarter more pole (its bending strength goes with the cube of its width)
  const pole = p => of(p, 'cyl', 'steel').find(q => q.len > 8).r;
  near(pole(G({ pull: 20, style: 'tubular' })) / pole(t[1]), Math.cbrt(2), 0.03); }
// Three times the pull on the string, 120 kN at least (IEC 60305 classes)
assert.deepEqual([[10, 145], [50, 145], [70, 145], [71, 145], [40, 420]].map(([T, Um]) => { const s = stringFor(T, Um); return [s.n, s.U]; }), [[1, 120], [1, 160], [1, 210], [2, 120], [2, 120]]);
// Nothing under 6 mm in a leg or 5 mm in a brace, no leg more slender than 120
for (const kv of KV) { const p = G({ style: 'lattice', pull: 2 }, kv); for (const q of lats(p)) assert.ok(q.leg[1] >= 0.005 && q.bl[1] >= 0.005); for (const q of [...legs(p), beam(p)]) assert.ok(q.leg[1] >= 0.006); }
assert.deepEqual(angleFor(0, 2, 120, 0.045), [0.09, 0.009]); near(anchorFor(100), 0.036); near(wideFor(390)[0], 0.36);

/* String length and insulators: discs at the spacing asked for; a rod is slimmer, with rings and no horns */
{ const a = G({ strL: 1.85 }), b = G({ strL: 3 }); assert.ok(ins(b)[0].n > ins(a)[0].n); near(b.ends[0][0] - a.ends[0][0], 1.15);
  assert.ok(ins(G({ shedPitch: 170 }))[0].n < ins(a)[0].n);
  const r = G({ ins: 'poly' }, 400), d = G({}, 400); assert.ok(ins(r)[0].m === 'poly' && ins(r)[0].r < ins(d)[0].r && ins(d).length === 6);
  assert.ok(of(r, 'tube', 'alu').length > of(d, 'tube', 'alu').length); }

/* Optical earthwire: a splice box a column, its cable down to the ground */
for (const [opgw, n] of [['none', 0], ['one', 1], ['both', 2]]) for (const style of STYLES) {
  const p = G({ opgw, style }); assert.equal(of(p, 'ring', 'alu').length, n); assert.equal(of(p, 'cyl', 'duct').length, n);
}
// Line shown beyond: only the wires are longer
{ const a = G({ stub: 5 }), b = G({ stub: 40 }); near(box(of(b, 'tube', 'cond')).hi[0] - box(of(a, 'tube', 'cond')).hi[0], 35, 0.1); assert.equal(a.prims.filter(q => !q.stub).length, b.prims.filter(q => !q.stub).length); }

/* The steel holds together, at every voltage and either end of the pull: each brace is bolted to a leg at
   both ends, single bracing inside the legs; the crossed one lies outside, clear of the other */
for (const kv of KV) for (const pull of [2, null, 120]) for (const style of STYLES) {
  const p = G({ style, opgw: 'both', ...(pull ? { pull } : {}) }, kv);
  for (const q of lats(p)) {
    const F = latFit(q), w = q.leg[0], off = (a, [s, e]) => { const d = e.map((v, i) => v - s[i]), t = d.reduce((m, v, i) => m + v * (a[i] - s[i]), 0) / d.reduce((m, v) => m + v * v, 0); return Math.hypot(...a.map((v, i) => v - s[i] - d[i] * t)); };
    assert.ok(F.br.length >= 4, kv + ' braces');
    for (const b of F.br) for (const e of [b.a, b.b]) assert.ok(Math.min(...F.chords.map(c => off(e, c))) < w * 0.75 + q.bl[0], kv + ' a brace ends on a leg');
  }
  // The dee shackle's pin goes through the hole in its plate, and the string runs on from it
  for (const y of [-1, 0, 1].map(k => k * p.c.p)) {
    const holes = of(p, 'ext').filter(q => q.holes && q.holes.length === 1 && Math.abs(q.p[1] - y) < 0.03 && Math.abs(q.p[0] - p.beam.face) < 1e-6);
    assert.equal(holes.length, 1, kv + style + ' plate');
    const c = holes[0].holes[0].reduce((s, v) => s + v[0] / holes[0].holes[0].length, 0), at = [p.beam.face + c, y, p.beam.zBot + (style === 'lattice' ? -0.008 : 0.05)];
    assert.ok(of(p, 'cyl', 'galv').some(q => q.len < 0.12 && gap(at, q) < 1e-3), kv + style + ' shackle pin');
  }
  // Every anchor stands on the pier, and the nuts on their plate
  const b = box(p.prims.filter(q => q.m === 'conc' && q.c[1] < 0));
  assert.equal(anchors(p).length, 2, kv + style + ' a row of anchors each'); assert.ok(anchors(p).every(a => a.pts.length >= 4));
  for (const a of anchors(p)) for (const v of a.pts.filter(v => v[1] < 0)) assert.ok(v[0] > b.lo[0] && v[0] < b.hi[0] && v[1] > b.lo[1] && v[1] < b.hi[1], kv + style + ' anchor');
  // No piece is adrift: each solid one touches another (bolts and signs aside)
  const s = solid(p).filter(q => !['bolts', 'lat'].includes(q.k) && !q.pic), B = solid(p).map(q => { if (q.k !== 'lat') return box([q]); const e = Math.max(q.w, q.h || 0) / 2 + 0.02, c = box([q]); return { lo: c.lo.map(v => v - e), hi: c.hi.map(v => v + e) }; });
  const all = solid(p);
  for (const q of s) { const a = box([q]); assert.ok(B.some((v, i) => all[i] !== q && all[i].k !== 'bolts' && a.lo.every((x, j) => x <= v.hi[j] + 0.004 && a.hi[j] >= v.lo[j] - 0.004)), kv + style + ' adrift: ' + JSON.stringify(q).slice(0, 200)); }
}
// Bolts are 3D only, and so is every section: the drawings keep the plain members
for (const style of STYLES) for (const q of G({ style }).prims) if (['ext', 'bolts'].includes(q.k) || q.k === 'lat' && q.leg) assert.ok(q.only3d);
assert.ok(points(G().prims[0]).length > 0);
