/* The road: what each parameter does in life, in figures (parts.mjs runs it). A few of them act only
   where roads meet, so a small yard is laid out for those. */
import { make, solid, box, near, assert } from './lib.mjs';
import { normalise, blankDesign } from '../../builder/js/model.js';
import { addRoute } from '../../builder/js/net.js';
import { layout } from '../../builder/js/layout.js';
import { ruleIssues } from '../../builder/js/rules.js';
import { walkGrid, floorAt } from '../../builder/js/walk.js';

const road = (P = {}) => make('road', { L: 30, ...P });
const all = (p, m, f = () => true) => p.prims.filter(q => q.m === m && f(q));
const wide = (q, i) => { const v = q.pg.map(p => p[i]); return Math.max(...v) - Math.min(...v); };
const slabs = (p, m) => all(p, m, q => q.k === 'slab' && !q.only2d), drawn = p => p.prims.filter(q => !q.only3d);
// Roads drawn in an empty yard; the one that goes east along y = 10 is d.items[0]
function yard(list, P = {}) {
  const d = normalise(blankDesign()); d.site.W = 90; d.site.D = 90;
  const ids = list.flatMap(([a, b, Q]) => addRoute(d, 'road', a, b, { P: { ...P, ...Q } })), S = layout(d);
  return { d, S, ids, arcs: ids.flatMap(id => S.net[id].arcs), fil: ids.flatMap(id => S.net[id].fil), area: ids.reduce((s, id) => s + S.items[id].out.area, 0), of: id => S.items[id].out };
}
const bend = P => yard([[[20, 20], [60, 20]], [[60, 20], [60, 60]]], P);

/* As it was: what the drawings show of the default, and the level everything beside it stands to */
{
  const p = road(), b = box(drawn(p));
  near(p.area, 30 * 4.5 - (4 - Math.PI) * 1.35 ** 2, 0.06); near(p.run, 30); near(b.size[0], 30.3, 0.03); near(b.size[1], 4.8, 0.03); near(b.hi[2], 0.16, 0.011); near(b.lo[2], -0.45);
  const top = slabs(p, 'asph')[0]; near(top.z0 + top.h, 0); near(top.h, 0.25); near(slabs(p, 'base')[0].h, 0.2);
  assert.equal(all(p, 'asph').length, 1); assert.equal(all(p, 'rdcl').length, 1);
}
/* L and W: the paving, and a gully within 25 m of the next on each kerbed side */
const gullies = p => all(p, 'steelw', q => q.k === 'ext');
for (const L of [2, 10, 30, 60, 120, 600]) {
  const p = road({ L }), x = gullies(p).filter(q => q.p[1] > 0).map(q => q.p[0]).sort((a, b) => a - b);
  near(p.run, L);
  if (L >= 10) assert.ok(x.length && x.every((v, i) => !i || v - x[i - 1] <= 25) && x[0] + L / 2 <= 14.5, `${L} m: gullies at ${x}`);
}
for (const W of [2, 4.5, 6, 15]) for (const q of gullies(road({ W }))) near(Math.abs(q.p[1]), W / 2 - 0.235);
/* Surface: what is under the wheels, thicker on a road a transformer comes in on */
{
  const thick = (P, m) => slabs(road(P), m)[0].h;
  near(thick({ surf: 'conc', W: 4.5 }, 'rconc'), 0.2); near(thick({ surf: 'conc', W: 5 }, 'rconc'), 0.25); near(thick({ surf: 'grav' }, 'fcr') + thick({ surf: 'grav' }, 'base'), 0.3);
  // A slab's panels: no lane over 4.5 m, no panel longer than 20 times the thickness or than 1.5 lanes
  for (const W of [2, 3.5, 4.5, 5, 6, 9, 9.5, 15]) for (const L of [8, 30, 101]) {
    const j = slabs(road({ surf: 'conc', W, L }), 'rubber'), cross = j.filter(q => wide(q, 0) < 0.02).map(q => q.pg[0][0]).sort((a, b) => a - b), along = j.length - cross.length, lane = W / (along + 1);
    const most = Math.max(...[...cross, L / 2].map((x, i) => x - (i ? cross[i - 1] : -L / 2)));
    assert.ok(lane <= 4.5 && most <= Math.min(20 * (W >= 5 ? 0.25 : 0.2), 1.5 * lane) * 1.03, `${W} m: lanes ${lane}, panels ${most}`);
  }
  // A branch of another surface keeps it to the ends of its corners, which the road it leaves draws
  const { S } = yard([[[10, 20], [80, 20]], [[45, 20], [45, 60], { surf: 'conc' }]]), corner = S.prims.filter(q => S.items[q.o]?.item.type === 'road' && q.k === 'slab' && !q.only2d && ['asph', 'rconc'].includes(q.m) && q.pg.every(v => v[1] > 22.2) && wide(q, 1) < 10);
  assert.deepEqual(corner.map(q => q.m), ['rconc', 'rconc']);
  // The plan keeps one fill for every road, which is the outline a trench under it is cut to, and all are as level
  for (const surf of ['asph', 'conc', 'grav']) { const p = road({ surf }); assert.equal(all(p, 'asph').length, 1); near(p.area, road().area); near(box(p.prims.filter(q => ['asph', 'rconc', 'fcr'].includes(q.m))).hi[2], 0); }
}
/* Kerbs: which sides, how high, and whether a wheel can climb them */
{
  const kerb = P => slabs(road(P), 'kerb'), up = P => box(kerb(P)).hi[2], sides = P => new Set(kerb(P).filter(q => wide(q, 0) > 20).map(q => Math.sign(q.pg[0][1]))).size;
  near(up({}), 0.15); near(up({ kerb: 'mount' }), 0.1); assert.ok(up({ kerb: 'flush' }) < 0.006); assert.equal(kerb({ kerb: 'none' }).length, 0);
  assert.deepEqual(['both', 'l', 'r', 'mount', 'flush'].map(k => sides({ kerb: k })), [2, 1, 1, 2, 2]);
  assert.ok(gullies(road({ kerb: 'l' })).every(q => q.p[1] > 0) && gullies(road({ kerb: 'l' })).length); assert.equal(gullies(road({ kerb: 'flush' })).length + gullies(road({ kerb: 'none' })).length, 0);
  // The sloped face goes back as far as it goes up, away from the road, wherever the yard has put it
  const { S, ids } = bend({ kerb: 'mount' });
  for (const list of [kerb({ kerb: 'mount' }), S.prims.filter(q => ids.includes(q.o) && q.m === 'kerb' && q.pgt)]) {
    assert.ok(list.length >= 4);
    for (const q of list) for (const i of [0, 1]) near(Math.hypot(q.pg[i][0] - q.pgt[i][0], q.pg[i][1] - q.pgt[i][1]), 0.1, 0.003);
  }
}
/* Tallest vehicle: how high the checks keep live parts off it, and the height bar, which shows it */
{
  // A 132 kV conductor 7.5 m up across the road: N 1.3 m, so 1.4 m from a vehicle (IEC 61936-1 7.2.6)
  const live = veh => {
    const { d, S } = yard([[[20, 20], [60, 20]]], { veh }), L = { ...S, yards: [...S.yards, { id: 'y', yard: { id: 'y', bays: [] }, sf: { N: 1300, H: 3600 }, c: {}, buses: [], bays: [] }], prims: [...S.prims, { k: 'tube', m: 'cond', L: 'cond', o: 'c', yardId: 'y', r: 0.01, pts: [[40, 5, 7.5], [40, 40, 7.5]] }] };
    return ruleIssues(d, L).some(q => /too close to live parts/.test(q.title));
  };
  assert.deepEqual([3, 4.5, 6, 6.2, 8].map(live), [false, false, false, true, true]);
  for (const veh of [1.5, 3, 4.5, 8]) for (const W of [2, 4.5, 15]) {
    const p = road({ bar: 'both', veh, W }), y = p.prims.filter(q => q.m === 'warn' && !q.only3d), beam = y.filter(q => q.k === 'box'), post = y.filter(q => q.k === 'cyl');
    assert.equal(beam.length, 2); assert.equal(post.length, 4);
    near(beam[0].c[2] - beam[0].s[2] / 2, veh + 0.08);                                 // signs as veh (Traffic Signs Manual 7.5.1)
    assert.ok(box(solid(p).filter(q => q.m === 'warn' || q.pic || q.m === 'rubber' && q.k === 'box' && q.c[2] > 1.2)).lo[2] >= 0); assert.ok(solid(p).filter(q => q.pic === 'height').every(q => q.v === veh && q.c[2] - q.s[2] / 2 > veh + 0.08));
    for (const q of post) { near(q.p[2] + q.len, veh + 0.064); assert.ok(Math.abs(q.p[1]) - 0.25 > W / 2 + 0.15); }   // the cap under the bar, the footing behind the kerb
  }
}
/* Height bar: at the ends asked for, one alone where there is no room for two, clear of a road branching off */
{
  const at = P => all(road(P), 'warn', q => q.k === 'box' && !q.only3d).map(q => Math.sign(q.c[0]));
  assert.deepEqual(['none', 'start', 'end', 'both'].map(bar => at({ bar })), [[], [-1], [1], [-1, 1]]); assert.equal(at({ bar: 'both', L: 6 }).length, 1);
  const { S, ids } = yard([[[20, 20], [70, 20]], [[27, 20], [27, 60]]], { bar: 'start', W: 5 });
  for (const id of ids) { const N = S.net[id], b = S.items[id].out.prims.filter(q => q.m === 'warn' && q.k === 'box' && !q.only3d); assert.ok(b.length <= 1); for (const q of b) for (const j of N.gaps) assert.ok(q.c[0] < j.x0 || q.c[0] > j.x1, 'a bar in the mouth of a branch'); }
}
/* Corner radius: the inside kerb of a bend, and half of it where a branch turns in, 9 m at most */
for (const R of [1, 6, 12, 15]) { const y = bend({ R, W: 5.5 }); near(y.arcs[0].ri, R); near(y.arcs[0].ro, R + 5.5); }
for (const R of [4, 12, 18, 30]) for (const f of yard([[[10, 20], [80, 20]], [[45, 20], [45, 80]]], { R }).fil) near(f.r, Math.min(9, R / 2));
{ const area = R => bend({ R, W: 5.5 }).area; assert.ok(area(6) > area(12) && area(12) > area(15)); }   // a tighter corner is the longer way round
/* Bend widening: paving added inside the bend, none on the straight, and only where the vehicle needs it */
{
  const more = (widen, P) => bend({ ...P, widen }).area - bend(P).area;
  assert.ok(more('auto', { W: 5.5, R: 12 }) > 10); near(more('auto', { W: 4.5, R: 12 }), 0); near(more('rigid', { W: 5.5, R: 12 }), 0);
  assert.ok(more('rigid', { W: 3.5, R: 12 }) > 1 && more('rigid', { W: 3.5, R: 12 }) < more('auto', { W: 5.5, R: 12 })); assert.ok(more('rigid', { W: 3.5, R: 25 }) < more('rigid', { W: 3.5, R: 12 }));
  // The kerb goes with it: at the middle of the bend it stands clear of the inside rear wheel, which
  // runs sqrt(R^2 - sum l^2) - b from the centre when the outer front wheel is 0.6 m off its kerb
  const inside = (widen, W) => { const { S, ids } = bend({ W, widen }), C = [60 - W / 2 - 12, 20 + W / 2 + 12]; return Math.min(...S.prims.filter(q => ids.includes(q.o) && q.dc === 'kerb').flatMap(q => (q.pts || q.pg).map(p => Math.hypot(p[0] - C[0], p[1] - C[1])))); };
  for (const [widen, W, l2, b] of [['auto', 5.5, 180, 3], ['auto', 6, 180, 3], ['rigid', 3.5, 58, 2.5]]) {
    const wheel = Math.sqrt((12 + W - 0.6) ** 2 - l2) - b, kerb = inside(widen, W);
    assert.ok(inside('off', W) > wheel, `${widen} ${W} m: not needed`); assert.ok(kerb < wheel - 0.4 && kerb > wheel - 0.9, `${widen} ${W} m: kerb at ${kerb}, wheel at ${wheel}`);
  }
  for (const id of ['off', 'auto', 'rigid']) near(road({ widen: id }).area, road().area);
}
/* Centre line: on the plan, or painted too, with a broken line once two lanes fit; none on loose rock */
{
  const paint = P => all(road(P), 'sign', q => q.k === 'slab' && !q.pic), dash = P => paint(P).filter(q => Math.abs(q.pg[0][1]) < 0.06 && wide(q, 0) < 1.01).length, line = P => all(road(P), 'rdcl').length;
  assert.deepEqual([line({}), line({ cl: 'paint' }), line({ cl: 'off' })], [1, 1, 0]); assert.equal(paint({}).length + paint({ cl: 'off' }).length + paint({ cl: 'paint', surf: 'grav' }).length, 0);
  assert.equal(dash({ cl: 'paint', W: 4.5 }), 0); assert.equal(dash({ cl: 'paint', W: 5 }), 7);   // 1 m in every 4, from 1.5 m
  assert.ok(paint({ cl: 'paint', kerb: 'none' }).length >= 4);
}
/* Label: the plan names the road or does not */
{ const names = tag => bend({ tag }).S.labels.filter(l => l.kind === 'item' && /^RD/.test(l.text)).length; assert.ok(names('on') > names('off')); assert.equal(names('off'), 0); }
/* Walking: the road is the ground, whatever it is made of, paint and bars included */
for (const surf of ['asph', 'conc', 'grav']) { const { S } = yard([[[20, 20], [60, 20]]], { surf, cl: 'paint', bar: 'both' }), G = walkGrid(S); for (let x = 22; x < 58; x += 0.7) assert.ok(floorAt(G, x, 20.6) <= 0.02, `${surf} at ${x}`); }
