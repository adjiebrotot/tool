/* The noise wall (parts/noise-wall.js): what each parameter does, in figures, that it holds together
   and stops the walk; and on the site (noisewalls.js) that it fits every transformer it is dropped on,
   goes with it, and that each mistake is found and put right. */
import { make, solid, box, near, loose, assert } from './lib.mjs';
import { noiseWallPlan, noiseWallArea, noisePost, RATED_T, NW_KEY, NW_SIDES } from '../../builder/js/parts/noise-wall.js';
import { wallsOf, humTop, ratedWalls, fitRound, roundOne, byPlant, inside } from '../../builder/js/noisewalls.js';
import { walkGrid, canStand, floorAt } from '../../builder/js/walk.js';
import { layout } from '../../builder/js/layout.js';
import { runChecks } from '../../builder/js/checks.js';
import { fixesOf } from '../../builder/js/fixes.js';
import { refit } from '../../builder/js/refit.js';
import { arrange } from '../../builder/js/arrange.js';
import { addItem } from '../../builder/js/edit.js';
import { normalise } from '../../builder/js/model.js';
import { generate, TEMPLATES } from '../../builder/js/generator.js';

const mk = (P = {}) => make('nwall', P), of = (o, f) => solid(o).filter(f), base = mk(), plan = P => noiseWallPlan(mk(P).P), BUILDS = ['steel', 'conc', 'block'];
const all4 = { sideW: 'wall', sideE: 'wall', sideS: 'wall', sideN: 'wall' }, clone = v => JSON.parse(JSON.stringify(v));

/* As it comes: 10 x 15 m on its middles, 5 m high, two walls, one that lifts out and one side open */
assert.deepEqual(base.foot, { x: 5, y: 7.5 });
assert.deepEqual(NW_SIDES.map(k => base.P[NW_KEY[k]]), ['wall', 'open', 'wall', 'lift']);
assert.deepEqual(noiseWallPlan(base.P).sides.map(s => s.k), ['s', 'n', 'w']);
// Its figures are the makers': cassettes 2960 x 500 x 100 mm (ALPHAfon HB.S), 7 in panels in bays of 4.56 m (Durisol), 200 mm blocks (Soundblox)
assert.deepEqual(BUILDS.map(build => [mk({ build }).P.T, mk({ build }).P.span]), [[0.1, 3], [0.18, 4.5], [0.2, 4]]);

/* H, L, W: topped at H whatever it is built of, on its middles, the drawings' outline the same height;
   nothing on it floats, and no steel box that shield.js would take for a mast */
for (const build of BUILDS) for (const P of [{}, all4, { L: 3, W: 3, H: 2, ...all4 }, { L: 30, W: 40, H: 12 }, { H: 6.5, lining: 'both', ...all4, sideW: 'lift' }, { sideS: 'open', sideN: 'open', sideE: 'wall' }]) {
  const o = mk({ build, ...P }), at = JSON.stringify({ build, ...P }), b = box(solid(o).filter(q => q.k !== 'ring'));
  near(b.hi[2], o.P.H, 0.045, at); near(box(o.prims.filter(q => !q.only3d && !q.planOnly)).hi[2], o.P.H, 1e-6, at + ' drawn');
  assert.deepEqual(loose(solid(o).filter(q => !q.earthTail)), [], at + ' floats');
  assert.ok(!o.prims.some(q => q.k === 'box' && ['steel', 'galv'].includes(q.m) && Math.max(...q.s) >= 2), at + ' a mast');
  assert.ok(!JSON.stringify(o.prims).includes('null'), at);
  const long = o.P.L > 10 ? 0 : 1; if (long) assert.ok(solid(o).length < 900, at + ' ' + solid(o).length + ' pieces');
}
for (const s of plan({ L: 12, W: 20, ...all4 }).sides) near(s.L, s.k === 's' || s.k === 'n' ? 12 : 20, 1e-9);
near(noiseWallArea(mk({ L: 10, W: 15, H: 5, build: 'conc' }).P).conc, 2 * 10 * 5); near(noiseWallArea(mk({ L: 10, W: 15, H: 5, build: 'conc' }).P).steel, 15 * 5);
// A taller wall or a wider bay takes a heavier post, and a deeper pile; the cassette goes between its flanges
for (const [a, b] of [[[4, 3], [7, 3]], [[5, 3], [5, 6]], [[7, 3], [12, 3]]]) assert.ok(noisePost(...b, 0.1).h > noisePost(...a, 0.1).h, a + ' ' + b);
for (const H of [2, 5, 8, 12]) for (const span of [1.5, 3, 6]) for (const T of [0.05, 0.1, 0.2]) { const C = noisePost(H, span, T); assert.ok(C.h - 2 * C.tf >= T + 0.01, `${H} ${span} ${T}`); }
assert.ok(noisePost(5, 3, 0.1).h >= 0.14 && noisePost(5, 3, 0.1).h <= 0.2);                 // (HE 140 to 200 for 4 to 6 m)
{ const deep = H => -Math.min(...mk({ H }).prims.filter(q => q.hid).map(q => q.p[2])); assert.ok(deep(8) > deep(4)); }

/* The sides: an open one has nothing in it; one that lifts out is steel between bolted posts, with eyes to
   lift by and nothing above the ground where the transformer passes, whatever the rest is built of */
for (const k of NW_SIDES) {
  const o = mk({ ...all4, [NW_KEY[k]]: 'open', air: 'none' }), ax = k === 's' || k === 'n' ? 1 : 0, v = (ax ? o.P.W : o.P.L) / 2 * (k === 's' || k === 'w' ? -1 : 1);
  assert.ok(!of(o, q => { const b = box([q]); return b.lo[ax] < v && b.hi[ax] > v && b.lo[1 - ax] < 1 && b.hi[1 - ax] > -1; }).length, k + ' is not open');
}
for (const build of BUILDS) {
  const s = plan({ build }).sides.find(q => q.k === 'w'), o = mk({ build }); assert.equal(s.st, 'steel');
  assert.ok(of(o, q => q.k === 'ring').length >= 2 * s.seg.filter(q => !q.door).length);
  assert.ok(of(o, q => q.m === 'conc' && box([q]).hi[0] < -4.5 && Math.abs(box([q]).lo[1] + box([q]).hi[1]) < 12 && box([q]).size[1] > 0.6).every(q => box([q]).hi[2] < 0.05), 'the beam under it');
}
/* span: bays equal and no wider than it is; a support at each end of every one */
for (const build of BUILDS) for (const span of [1.5, 3, 4.5, 6]) for (const s of plan({ build, span, L: 13, W: 21, door: 'none' }).sides) {
  const t = [0, ...s.sup.map(q => q.t), s.L], g = t.slice(1).map((v, i) => v - t[i]);
  assert.ok(Math.max(...g) <= span + 1e-6 && Math.max(...g) - Math.min(...g) < 1e-6, `${build} ${span} ${s.k}: ${g}`);
}
/* build and T: what is drawn is that thick, and it counts as a fire wall only when it is of concrete or
   masonry, thick enough, with no door and no louvre in it */
for (const T of [0.05, 0.1, 0.2]) near(box(of(mk({ T, door: 'none', sideW: 'open', sideN: 'open' }), q => q.m === 'perf' || q.m === 'paint' && q.k === 'ext' && q.pg.length > 9)).size[1], T, 0.02, 'cassette');
for (const T of [0.18, 0.3]) near(box(mk({ build: 'conc', T, sideW: 'open', sideN: 'open', door: 'none' }).prims.filter(q => q.only2d && q.m === 'wall' && q.s[0] > 1)).size[1], T, 1e-6);
for (const build of ['conc', 'block']) {
  const R = P => plan({ build, ...P }).sides.filter(s => s.rated).map(s => s.k).join('');
  assert.equal(R({}), 'sn'); assert.equal(R({ T: RATED_T[build] - 0.02 }), ''); assert.equal(R({ door: 's' }), 'n'); assert.equal(R({ air: 'foot' }), '');
}
assert.equal(plan({}).sides.filter(s => s.rated).length, 0);
// 2 h: Durisol's tested absorptive panel is 7 in (178 mm); hollow blocks need 150 mm (Singapore Fire Code, annex 3A, A2.1, 8)
assert.ok(RATED_T.conc >= 0.178 && RATED_T.block >= 0.15);
/* The piles hold the wind at every height in the bays each construction comes with, by Broms' method for a
   short pile in clay of 50 kPa: 1.3 kPa on the wall and 1.5 times that load, as for its posts */
for (const build of BUILDS) for (const H of [2, 3.5, 5, 7, 9, 12]) {
  const o = mk({ build, H }), q = o.prims.find(v => v.hid), D = 2 * q.r, F = 1.5 * 1.3 * o.P.span * H, k = 9 * 50 * D, f = F / k, M = F * (H / 2 + 1.5 * D + f / 2);
  assert.ok(-q.p[2] >= 1.5 * D + f + Math.sqrt(4 * M / k), `${build} ${H} m: a pile ${-q.p[2]} m deep and ${D} m across`);
}
/* lining: the perforated sheet, the wood fibre ribs or the slotted blocks on the inside, or on both faces */
for (const [build, m] of [['steel', 'perf'], ['conc', 'fcr'], ['block', 'blks']]) {
  const face = lining => {
    const o = mk({ build, lining, sideW: 'open', sideN: 'open', door: 'none' }), in3 = q => Math.abs(box([q]).lo[0] + box([q]).hi[0]) < 4 && box([q]).lo[2] > 0.1, y = of(o, q => q.m === m && in3(q)).map(q => box([q]));
    const c = box(of(o, q => in3(q) && q.k === (build === 'block' ? 'box' : 'ext') && [m, 'paint', 'blk', 'blks'].concat(build === 'conc' ? 'wall' : []).includes(q.m) && box([q]).size[0] > 1.5 && box([q]).size[2] > 0.5)), mid = (c.lo[1] + c.hi[1]) / 2;
    return [y.some(b => b.hi[1] > mid + 0.03), y.some(b => b.lo[1] < mid - 0.03)];
  };
  assert.deepEqual([face('in'), face('both')], [[true, false], [true, true]], build);
}
/* door: a leaf over 0.9 x 2 m to walk through, hung in the side chosen and opening outwards; two at opposite
   corners where all four sides are closed; none where the side is open */
const leaves = o => of(o, q => q.k === 'box' && q.m === 'door'), bars = o => of(o, q => q.k === 'tube' && q.m === 'warn');
for (const build of BUILDS) for (const door of NW_SIDES) {
  const o = mk({ build, ...all4, door }), l = leaves(o), ax = door === 's' || door === 'n' ? 1 : 0, sg = door === 's' || door === 'w' ? -1 : 1, v = (ax ? 7.5 : 5) * sg;
  assert.equal(l.length, 1); assert.ok(l[0].s[0] > 0.9 && l[0].s[2] > 2); near(l[0].c[ax], v, 0.2);
  assert.ok((box(bars(o)).lo[ax] - l[0].c[ax]) * sg < 0, 'the panic bar inside');
  const arc = o.prims.filter(q => q.planOnly && q.m === 'sym'); assert.ok(arc.every(q => sg * box([q])[sg > 0 ? 'hi' : 'lo'][ax] > sg * v + 0.8), 'opens outwards');
}
{ const l = leaves(mk({ ...all4, door: 'two' })).map(q => q.c); assert.equal(l.length, 2); assert.ok(Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) > 15, 'at opposite corners'); assert.equal(mk(all4).P.door, 'two'); }
assert.equal(leaves(mk({ door: 'none' })).length, 0); assert.equal(leaves(mk({ door: 'e' })).length, 0);
/* air, airH: louvres that high along the foot of every closed side, a mesh behind them; closed all round it has them */
{ const mesh = P => of(mk(P), q => q.m === 'weldf'); assert.equal(mesh({}).length, 0); assert.equal(mk(all4).P.air, 'foot'); assert.ok(mesh(all4).length >= 12);
  for (const build of BUILDS) for (const airH of [0.4, 1, 2]) for (const q of mesh({ build, ...all4, airH })) near(q.s[2], airH - 0.06, 1e-6); }
/* finish: the steel outside, not the inner sheet */
assert.ok(of(mk({ finish: 'green' }), q => q.m === 'paintd').length && !of(base, q => q.m === 'paintd').length);
// Bonded at both ends of every side, at a door, and at every third post
for (const build of BUILDS) assert.ok(of(mk({ build, W: 30 }), q => q.earthTail).length >= 4 + 1 + 2);
// A side drains through its beam, but for the one flush with the road
assert.ok(of(base, q => q.m === 'steelw' && q.s && Math.abs(q.s[2] - 0.07) < 1e-9).length >= 4);

/* The walk stops at every wall: closed all round nobody gets in, but by a door; with a side open, by it */
for (const build of BUILDS) for (const [P, shut] of [[{ ...all4, door: 'none' }, true], [{ ...all4, sideW: 'lift', air: 'none', door: 'none' }, true], [{ ...all4, lining: 'both', H: 2.4 }, false], [{ door: 'none' }, false]]) {
  const o = mk({ build, L: 8, W: 9, ...P }), to = p => [p[0] + 9, p[1] + 9, p[2]], prims = o.prims.map(q => ({ ...q, ...(q.c ? { c: to(q.c) } : {}), ...(q.p ? { p: to(q.p) } : {}), ...(q.pts ? { pts: q.pts.map(to) } : {}) }));
  const G = walkGrid({ site: { W: 18, D: 18 }, prims, els: {}, items: {} }), S = 0.25, seen = new Set(['4,4']), todo = [[4, 4, 0]];
  while (todo.length) { const [i, j, f] = todo.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = i + a, l = j + b, key = k + ',' + l; if (k < 2 || l < 2 || k > 70 || l > 70 || seen.has(key)) continue; if (canStand(G, k * S, l * S, f)) { seen.add(key); todo.push([k, l, floorAt(G, k * S, l * S, f)]); } } }
  assert.equal(seen.has('36,36'), !shut, build + ' the walk ' + JSON.stringify(P));
}

/* ---- On the site --------------------------------------------------------------------------------- */
const HUM = ['tx', 'tx3', 'reactor'], bad = (d, S = layout(d)) => runChecks(S, d).filter(c => c.sev !== 'info'), key = c => c.code + ' ' + c.ids.join('+');
const design = o => normalise(generate(o)), tpl = id => design(TEMPLATES.find(t => t.id === id).o);
const inFrame = (d, w, t) => { const r = (t.rot || 0) * Math.PI / 180, x = w.x - t.x, y = w.y - t.y; return [x * Math.cos(r) + y * Math.sin(r), -x * Math.sin(r) + y * Math.cos(r)]; };
// Dropped near any transformer of any template it stands round it, over its coolers, clear of all, and adds no finding
let fitted = 0;
for (const t of TEMPLATES) {
  const d0 = design(t.o), txs = d0.items.filter(i => HUM.includes(i.type)); if (!txs.length) continue;
  const d = clone(d0), was = new Set(bad(d0).map(key)), ids = txs.map(x => addItem(d, 'nwall', x.x + 1, x.y - 1, {})), S = layout(d);
  assert.deepEqual(bad(d, S).filter(c => !was.has(key(c))).map(c => c.code + ' ' + c.title), [], t.id);
  ids.forEach((id, i) => { const w = d.items.find(v => v.id === id), T = S.items[txs[i].id], W = wallsOf(S.items[id]); fitted++;
    assert.ok(S.items[id].P.H >= humTop(T) - 0.005, t.id + ' lower than its transformer'); assert.ok(W.length >= 1 && W.length <= 3, t.id); near(((w.rot - (txs[i].rot || 0)) % 360 + 360) % 360, 0, 1e-6);
    assert.ok(!W.some(s => s.k === 'w' && s.kind !== 'lift'), t.id + ' shuts it in'); });
}
assert.ok(fitted > 15, 'only ' + fitted);

/* Round the transformer a STATCOM or a synchronous condenser brings: its two ends are walls, the one it
   leaves by lifts out, the bay's side and the plant's own stay open, and at a condenser they reach past
   the fire wall across its lane. It goes with the plant, and none is offered to one with no transformer */
for (const type of ['statcom', 'syncon']) {
  const d = normalise({ v: 1, site: { W: 160, D: 160 }, yards: tpl('zone132').yards.map(y => ({ ...y, bays: [], buses: [] })).slice(0, 1), items: [], els: {} });
  d.items = []; const p = addItem(d, type, 80, 80, { noCheck: true, P: { hv: 132 } }), S0 = layout(d), T = S0.items[p], b = T.out.bund, at = T.toWorld([b.at[0], b.at[1], 0]);
  assert.deepEqual(byPlant(S0, d, [0, 0], p).map(v => Math.round(v * 100)), at.slice(0, 2).map(v => Math.round(v * 100)), type);
  const id = addItem(d, 'nwall', at[0], at[1], {}), S = layout(d), W = wallsOf(S.items[id]), w = d.items.find(i => i.id === id), t = d.items.find(i => i.id === p);
  assert.deepEqual(W.map(s => s.k).sort(), ['n', 's'], type); assert.equal(W.filter(s => s.kind === 'lift').length, 1, type);
  assert.deepEqual(inside(Object.values(S.items), S.items[id]).map(R => R.item.id), [p]); assert.ok(S.items[id].P.H >= humTop(T) && humTop(T) < T.out.unit?.P.H + 2 || type === 'statcom');
  assert.deepEqual(bad(d, S).filter(c => c.code.startsWith('nwall') || c.ids.includes(id)).map(c => c.title), [], type);
  const [x, y] = inFrame(d, w, t); near(y, b.at[1], 0.5); assert.ok(Math.abs(x) + S.items[id].P.L / 2 >= Math.abs(b.at[0]) + b.bx, type + ' as long as the bund');
  if (type === 'syncon') { assert.ok(x - S.items[id].P.L / 2 < T.out.unit.wall, 'past its fire wall'); assert.equal(W.find(s => s.kind === 'lift').k, 'n', 'by its lane'); }
  { const D = clone(d), v = D.items.find(i => i.id === p); v.x += 6; v.rot = (v.rot + 90) % 360; refit(D, clone(d), S); const q = inFrame(D, D.items.find(i => i.id === id), v); near(q[0], x, 0.03); near(q[1], y, 0.03); }
  for (const k of ['sideN', 'sideS']) { const D = clone(d), v = D.items.find(i => i.id === id); v.P = Object.assign({}, v.P, { sideN: 'wall', sideS: 'wall' }); const Q = layout(D), c = runChecks(Q, D).find(c => c.code === 'nwall-shut'); assert.ok(c, type + ' shut in'); fixesOf(Q, D, c)[0].run(D); assert.ok(!bad(D).some(c => c.code === 'nwall-shut')); break; }
  { const D = clone(d); D.items = D.items.filter(i => i.id === p); D.items[0].P = Object.assign({}, D.items[0].P, { hv: 22, tr: 'none' }); const Q = layout(D); assert.equal(roundOne(Q, D, [80, 80], 100), null, type + ' with no transformer'); }
}

// It goes with its transformer: dragged, turned, grown, and through Arrange; one pinned stays where it is
{
  const d0 = tpl('zone132'), t0 = d0.items.find(i => i.type === 'tx'), id = addItem(d0, 'nwall', t0.x, t0.y, {}), S0 = layout(d0), w0 = d0.items.find(i => i.id === id), p0 = inFrame(d0, w0, t0);
  const edit = f => { const d = clone(d0), t = d.items.find(i => i.id === t0.id), w = d.items.find(i => i.id === id); f(t, w); refit(d, clone(d0), S0); return [d, d.items.find(i => i.id === t0.id), d.items.find(i => i.id === id)]; };
  const same = ([d, t, w]) => inFrame(d, w, t).forEach((v, i) => near(v, p0[i], 0.02));
  same(edit(t => { t.x += 3; t.y += 5; })); { const r = edit(t => { t.rot = (t.rot + 90) % 360; }); same(r); near(((r[2].rot - w0.rot) % 360 + 360) % 360, 90); }
  { const [d, t, w] = edit(t => { t.P = Object.assign({}, t.P, { mva: 160 }); }), S = layout(d); assert.ok(w.P.W > w0.P.W, 'larger round a larger one'); assert.ok(S.items[id].P.H >= humTop(S.items[t.id])); assert.ok(!bad(d, S).some(c => c.code.startsWith('nwall-'))); }
  { const [, , w] = edit((t, w) => { w.pin = true; t.x += 3; }); near(w.x, w0.x); near(w.y, w0.y); }
  { const d = clone(d0); arrange(d); same([d, d.items.find(i => i.id === t0.id), d.items.find(i => i.id === id)]); assert.ok(d.items.some(i => i.id === id)); }
}

/* Each mistake is found, and its first fix puts it right */
{
  const d0 = tpl('zone132'), t0 = d0.items.find(i => i.type === 'tx'), id = addItem(d0, 'nwall', t0.x, t0.y, {}), r = t0.rot * Math.PI / 180;
  const by = (code, f, sev = 'warn', fixed = true) => {
    const d = clone(d0), w = d.items.find(i => i.id === id); f(w, w.P, d);
    const S = layout(d), c = runChecks(S, d).find(v => v.code === code && v.ids.includes(id));
    assert.ok(c, code + ' not found: ' + bad(d, S).map(v => v.code)); assert.equal(c.sev, sev, code); assert.ok(c.title && c.title.length < 60 && !/undefined|NaN/.test(c.title + c.text), c.title);
    if (!fixed) return;
    const F = fixesOf(S, d, c)[0]; assert.ok(F, code + ' has no fix'); F.run(d); assert.ok(!bad(d).some(v => v.code === code && v.ids.includes(id)), code + ' is still there after ' + F.label);
  };
  function go(w, x, y) { w.x += x * Math.cos(r) - y * Math.sin(r); w.y += x * Math.sin(r) + y * Math.cos(r); }
  by('nwall-open', (w, P) => { for (const k of NW_SIDES) P[NW_KEY[k]] = 'open'; }, 'warn', false);
  by('nwall-alone', w => go(w, -12, 0)); by('nwall-low', (w, P) => { P.H = 3; });
  by('nwall-cut', (w, P) => { P.W -= 3; }, 'error'); by('nwall-shut', (w, P) => { P.sideW = 'wall'; });
  // (only beside a tank whose bund ends at it: a wider bund keeps the wall off by itself)
  by('nwall-near', (w, P, d) => { const t = d.items.find(i => i.id === t0.id); t.P = Object.assign({}, t.P, { bundM: 0 }); d.items = d.items.filter(i => i !== w); const S = layout(d), F = fitRound(S, d, S.items[t.id]); d.items.push(Object.assign(w, F)); w.P.sideE = 'wall'; w.P.L -= 0.2; go(w, -0.1, 0); });
  by('nwall-exit', (w, P) => { P.sideE = 'wall'; P.door = 'none'; P.air = 'foot'; P.H = 4; }); by('nwall-air', (w, P) => { P.sideE = 'wall'; P.air = 'none'; });
  by('nwall-live', (w, P) => { P.H = 9; P.sideE = 'wall'; P.L += 3; go(w, 1.5, 0); }, 'error');
  // (a road straight through its ends, which then lift out; one along its side has to have the wall moved)
  by('nwall-road', (w, P) => { P.L += 11; P.sideW = 'wall'; go(w, -5.5, 0); });
  { const d = clone(d0), w = d.items.find(i => i.id === id); w.P.L += 6; go(w, -3, 0); const S = layout(d), c = runChecks(S, d).find(v => v.code === 'nwall-road'); assert.ok(/^Move it off/.test(c.text), c.text); assert.ok(!/lift/.test(fixesOf(S, d, c)[0].label)); fixesOf(S, d, c)[0].run(d); assert.ok(!bad(d).some(v => v.code === 'nwall-road')); }
  by('in-bay', (w, P) => { P.L += 8; P.sideE = 'wall'; P.H = 2; go(w, 4, 0); }, 'error', false);
  by('nwall-over', (w, P, d) => { addItem(d, 'kiosk', w.x + (P.L / 2) * Math.cos(r) * -1, w.y + (P.L / 2) * Math.sin(r) * -1, { noCheck: true }); }, 'error', false);
}

/* As a fire wall: between two transformers a concrete one 180 mm thick and as high as their conservators
   does what a fire wall does, a steel one does not */
{
  const d = tpl('zone132'), t = d.items.filter(i => i.type === 'tx');
  for (const x of t) x.P = Object.assign({}, x.P, { fw: 'none' });
  const ids = t.map(x => addItem(d, 'nwall', x.x, x.y, {})), top = Math.max(...Object.values(layout(d).items).filter(R => R.item.type === 'tx').map(R => R.out.consTop));
  const rated = (build, H) => { for (const id of ids) { const w = d.items.find(i => i.id === id); w.P = Object.assign({}, w.P, { build, H }); } return ratedWalls(layout(d)).length; };
  assert.equal(rated('steel', 9), 0); assert.equal(rated('conc', 2.5), 0); assert.ok(rated('conc', Math.ceil(top * 10) / 10) >= 2);
}
