/* The lightning mast: what each parameter does, in figures, and that it holds together. */
import { make, solid, points, box, near, assert } from './lib.mjs';
import { poleBase, poleTop, latBase, latTop, mastFoot } from '../../builder/js/parts/lightning-mast.js';

const mk = (P = {}) => make('mast', P), of = (o, f) => solid(o).filter(f), ok = assert.ok, eq = assert.equal;
const T = { style: 'tubular' }, FL = { lights: 'flood' }, RING = { ...T, ...FL, lower: 'ring' };
const shafts = o => of(o, q => q.k === 'ext' && q.flat), lats = o => of(o, q => q.k === 'lat'), lights = o => of(o, q => q.k === 'rev' && q.m === 'valve');
const steps = o => of(o, q => q.k === 'rev' && q.m === 'galv' && Math.abs(q.a[2]) < 0.01), lamps = o => of(o, q => q.k === 'ext' && q.m === 'paintd');
const wide = q => 2 * Math.max(...q.pg.map(p => p[0]));

/* The pole's size against FDOT Index 17502 (in, its 175 to 240 km/h rows): the foot across the flats at
   80, 100 and 120 ft */
for (const [ft, lo, hi] of [[80, 16, 18], [100, 19.5, 21], [120, 22, 28]]) { const D = 2 * poleBase(ft * 0.3048) / 0.0254; ok(D > lo * 0.95 && D < hi, ft + ' ft: ' + D); }
/* The wind on it: 45 m/s at 10 m rising with height, force coefficient 0.8, a head of 1 m2 (lamps), in
   a plate from its table; the foot stays under 0.6 of the 345 MPa yield of its steel, the bolts under 200 MPa */
for (const [h, t, n, As] of [[10, 0.0045, 8, 561], [20, 0.005, 10, 561], [30, 0.0063, 12, 817], [45, 0.0095, 16, 1121], [60, 0.0125, 16, 1473]]) {
  const rb = poleBase(h), rt = poleTop(h); let M = 0;
  for (let z = 0.25; z < h; z += 0.5) M += 0.613 * 45 ** 2 * Math.max(1, z / 10) ** 0.28 * 0.8 * 2 * (rb + (rt - rb) * z / h) * 0.5 * z;
  M += 0.613 * 45 ** 2 * (h / 10) ** 0.28 * h;
  const W = Math.PI * (rb - t / 2) ** 2 * t, Rf = rb + 0.15; ok(M / W < 207e6, h + ' m shaft ' + M / W / 1e6); ok(2 * M / (n * Rf) / As < 200, h + ' m bolts ' + 2 * M / (n * Rf) / As);
}
// h: the tip is where the study takes it from; a wider foot, more sections, more bolts with height
for (const P of [{}, T, FL, { ...T, ...FL }, RING]) for (const h of [5, 12, 22, 35, 60]) for (const mark of ['none', 'bands']) {
  const o = mk({ ...P, h, mark }), at = h + JSON.stringify(P) + mark; eq(o.mast, h); near(box(solid(o)).hi[2], h, 0.004, at); assert.deepEqual(o.term, {});
  near(o.foot.x, mastFoot(o.P), 1e-9);
  // Nothing stands wider than the profile the clearance check reads
  for (const q of solid(o)) if (q.k !== 'lat') for (const [x, y, z] of q.k === 'ring' ? [[q.R + q.r, 0, q.c[2]]] : points(q)) {
    if (z < 0.3) continue;
    const i = Math.min(o.prof.length - 1, Math.floor(z / 0.5)), w = Math.max(o.prof[i][1], (o.prof[Math.max(0, i - (z % 0.5 < 0.03 ? 1 : 0))])[1]);
    ok(Math.max(Math.abs(x), Math.abs(y)) <= w + 0.012, `${at}: ${q.k} ${q.m} at ${[x, y, z].map(v => v.toFixed(2))} is outside ${w}`);
  }
  // The shaft is whole from its foot to its head, one length over the next
  const S = shafts(o).map(q => [q.p[2], q.p[2] + q.len]).sort((a, b) => a[0] - b[0]);
  S.slice(1).forEach(([a], i) => ok(a <= Math.max(...S.slice(0, i + 1).map(v => v[1])) + 0.061, at + ' a gap in the shaft'));
}
{ const n = h => new Set(shafts(mk({ ...T, h })).map(q => q.p[2])).size, b = h => of(mk({ ...T, h }), q => q.k === 'cyl' && q.len === 0.1 && q.m === 'galv').length;
  assert.deepEqual([10, 20, 30, 60].map(n), [1, 2, 3, 5]); assert.deepEqual([10, 18, 30, 60].map(b), [8, 10, 12, 16]);
  assert.deepEqual([10, 20, 30].map(h => new Set(shafts(mk({ ...T, h })).map(q => q.pg.length)).values().next().value), [8, 12, 16]);
  // A slip joint one and a half times the upper section's inside diameter, at least (GRDA)
  const [lo, up] = shafts(mk({ ...T, h: 20 })), D = wide(up) - 0.018, lap = lo.p[2] + lo.len - up.p[2]; ok(lap >= 1.5 * D && lap < 1.7 * D, 'overlap ' + lap / D); }
ok(latBase(60) > latBase(22) && latBase(22) > latBase(10) && latTop(60) > latTop(10));
ok(lats(mk({ h: 60 }))[0].leg > lats(mk({ h: 10 }))[0].leg); ok(lats(mk({ h: 60 })).length > lats(mk({ h: 22 })).length);
eq(steps(mk({ h: 5 })).length, 0); ok(steps(mk({ h: 30 })).length > steps(mk({ h: 15 })).length);
// The step bolts stand on the climbing leg's own faces
{ const o = mk(), zt = 22 - o.P.finial; for (const q of steps(o)) { const L = lats(o).find(l => q.p[2] <= l.q[2] + 1e-6), f = (q.p[2] - L.p[2]) / (L.q[2] - L.p[2]), hw = (L.w + ((L.w2 ?? L.w) - L.w) * f) / 2; near(-Math.min(q.p[0], q.p[1]), hw, 0.002, 'step at ' + q.p[2]); ok(q.p[2] < zt); } }

// finial: a single rod to a metre, a tube under it beyond, thicker as it is longer; the head drops as it grows
{ const rod = L => of(mk({ finial: L }), q => q.k === 'cyl' && q.m === 'galv' && q.p[2] >= 22 - L && q.r > 0.0104 && q.len > 0.2 && Math.abs(q.p[0]) < 1e-9), r = L => Math.max(...rod(L).map(q => q.r));
  eq(rod(0.6).length, 1); eq(rod(2).length, 2); ok(r(3) > r(2) && r(2) > r(0.6));
  // 45 m/s on a 3 m spike, in 3.6 mm tube: under 100 MPa at its flange
  const M = 0.613 * 45 ** 2 * 1.25 * 1.2 * 0.07 * 4.5, W = Math.PI * r(3) ** 2 * 0.0036; ok(M / W < 100e6, 'spike ' + M / W / 1e6);
  ok(lats(mk({ finial: 3 })).at(-1).q[2] < lats(mk({ finial: 0.5 })).at(-1).q[2]); }
// style
ok(lats(mk()).length && !shafts(mk()).length); ok(!lats(mk(T)).length && shafts(mk(T)).length);
// lights, and how a pole's come down
eq(lamps(mk()).length, 0); eq(lamps(mk(FL)).length, 4); eq(lamps(mk({ ...T, ...FL })).length, 2); eq(lamps(mk({ ...RING, h: 20 })).length, 6); eq(lamps(mk({ ...RING, h: 30 })).length, 8);
{ const pin = o => of(o, q => q.k === 'cyl' && q.m === 'steelw' && Math.abs(q.a[1]) === 1), door = o => of(o, q => q.k === 'ext' && q.a[1] === 1 && q.len < 0.0061 && q.len > 0.0059);
  eq(pin(mk({ ...T, ...FL })).length, 1); eq(pin(mk(RING)).length, 0); eq(steps(mk({ ...T, ...FL })).length + steps(mk(RING)).length, 0);
  const high = o => { const y = door(o)[0].pg.map(p => p[1]); return Math.max(...y) - Math.min(...y); }; near(high(mk(RING)), 1.2, 0.001); near(high(mk(T)), 0.45, 0.001); }
// mark: low intensity lights under 45 m, medium with low ones halfway from there; seven bands, red at both ends
eq(lights(mk()).length, 0); eq(lights(mk({ mark: 'light' })).length, 2); eq(lights(mk({ mark: 'light', h: 44.5 })).length, 2); eq(lights(mk({ mark: 'light', h: 45, ...T })).length, 4);
{ const R = h => Math.max(...lights(mk({ mark: 'light', h })).flatMap(q => q.prof.map(v => v[1]))); ok(R(45) > R(44)); }
for (const P of [{}, T]) for (const h of [8, 22, 60]) {
  const o = mk({ ...P, h, mark: 'bands' }), c = (P.style ? shafts(o) : lats(o)).map(q => [q.p[2], q.m]).sort((a, b) => a[0] - b[0]).map(v => v[1]), runs = c.filter((m, i) => m !== c[i - 1]);
  if (h === 60 && P.style) eq(new Set(c).size, 2); else assert.deepEqual(runs, ['indC', 'sign', 'indC', 'sign', 'indC', 'sign', 'indC'], h + JSON.stringify(P));
  ok((P.style ? shafts(o) : lats(o)).every(q => q.dc === 'st'), 'painted steel is drawn as steel');
}
