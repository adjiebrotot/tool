/* Hybrid switchgear module: what each parameter does, in figures, that what it says it holds is what it
   has, and that nothing of it floats (parts.mjs runs it). */
import { assert, make, solid, box, near, loose, CLASSES } from './lib.mjs';
import { geom, coresIn, hybMass } from '../../builder/js/parts/hybrid-module.js';
import { devices, unfold, clash, busBehind, nearOf } from '../../builder/js/hybrid.js';
import { safety } from '../../builder/js/classes.js';
import { generate, TEMPLATES } from '../../builder/js/generator.js';
import { addEquipment, setBars } from '../../builder/js/edit.js';
import { layout } from '../../builder/js/layout.js';
import { runChecks } from '../../builder/js/checks.js';
import { normalise } from '../../builder/js/model.js';
import { read } from '../joints.mjs';

const E = (v, m) => assert.ok(v, m), T = 'hyb', MADE = [66, 110, 132, 220, 275, 330, 400];
const n = (P, f, kv = 132) => solid(make(T, P, kv)).filter(f).length;
const ins = p => solid(p).filter(q => q.k === 'ins');
const port = q => q.k === 'cyl' && q.m === 'glass' && q.r > 0.045, dial = q => q.k === 'cyl' && q.m === 'sign' && q.r > 0.04;
const tanks = p => solid(p).filter(q => q.k === 'rev' && q.m === 'tank' && Math.abs(q.a[0]) > 0.99 && box([q]).size[0] > 0.8);
const up = p => p.term[1].b[2];
// (the density monitor's dial stands a centimetre off its stem, on every breaker alike: breakers.js gasMonitor)
const hangs = p => { const all = solid(p), at = all.filter(dial).map(q => box([q]).lo); return loose(all.filter(q => { const b = box([q]); return !at.some(o => b.lo.every((v, i) => v > o[i] - 0.03) && b.hi.every((v, i) => v < o[i] + 0.12)); })); };

// sides: a switch housing with its view port at each end that has a disconnector, and the bushings lower where there is none
{
  const both = make(T, {}), a = make(T, { sides: 'a', es: 'none' }), b = make(T, { sides: 'b' });
  assert.deepEqual([both, a, b].map(p => solid(p).filter(port).length), [6, 3, 3], 'a view port a pole at each disconnector');
  E(a.term[1].a[2] > a.term[1].b[2] + 0.35 && b.term[1].b[2] > b.term[1].a[2] + 0.35, 'the end without a switch is lower');
  near(both.term[1].a[2], both.term[1].b[2], 1e-9);
}
// Its defaults beside published figures
{
  const at = kv => { const p = make(T, {}, kv), t = p.term, foot = Math.min(...solid(p).filter(q => q.k === 'ins').map(q => q.p[2])); return { p, foot, h: t[1].a[2], long: t[1].b[0] - t[1].a[0], phase: t[2].a[1] - t[1].a[1] }; };
  /* Hybrid modules, GSCH002 ed. 08 (Enel group, 2026), Annex C: the bushings' feet 2.25 m up or more, the terminals 3.8 m up at
     most at 72.5 kV, 3.8 to 4.7 m at 145 kV and 6.0 m at most at 245 kV, and 0.89, 1.725 and 2.475 m apart or more along the bay */
  for (const [kv, lo, hi, apart] of [[66, 0, 3.8, 0.89], [132, 3.8, 4.7, 1.725], [220, 0, 6, 2.475]]) { const v = at(kv); E(v.foot >= 2.25 && v.h >= lo && v.h <= hi && v.long >= apart, `${kv} kV: ${[v.foot, v.h, v.long].map(q => q.toFixed(2))}`); }
  // (the same table's 4.7 m for the 170 kV module too: its longer bushings stand 0.1 m over it here)
  E(at(150).h < 4.8, '170 kV: the terminals');
  // Arcing distance 1.304 m at 145 kV and 1.633 m at 170 kV (PASS M0 operation manual, ABB 2013): the insulator is longer
  E(make(T, {}, 132).P.bushL > 1.304 && make(T, {}, 132).P.bushL < 1.5 && make(T, {}, 150).P.bushL > 1.633);
  // An insulator of the 420 kV PASS M0S is 3.6 m long (ABB Review 3/2015, p. 46)
  near(make(T, {}, 400).P.bushL, 3.6);
  // 2270 kg, PASS M0 145 to 170 kV (ABB declaration EPD I - ANPA - 2); 10 689 kg, PASS M0S 245 kV (Hitachi Energy, EPDItaly)
  near(hybMass(145), 2270, 50); near(hybMass(170), 2270, 50); near(hybMass(245), 10689, 50);
}
// bars: a third bushing to a second busbar. The middle one stands upright between two that lean out, a switch and its view port under each
{
  const at = kv => { const p = make(T, { bars: 'two' }, kv), t = p.term[1]; return { p, mid: Math.abs(t.a[0] - t.c[0]), line: Math.abs(t.a[0] - t.b[0]), over: Math.abs(t.b[0] - t.c[0]), h: Math.max(t.a[2], t.b[2], t.c[2]), foot: Math.min(...ins(p).map(q => q.p[2])) }; };
  /* GSCH002 ed. 08 (Enel group, 2026), Annex C, form Y1: neighbouring terminals 0.89, 1.725 and 2.475 m apart or more at 72.5, 145
     and 245 kV, the outer two 3.0, 5.0 and 6.5 m apart at most; heights as for two bushings */
  for (const [kv, apart, over, hi] of [[66, 0.89, 3, 3.8], [132, 1.725, 5, 4.7], [220, 2.475, 6.5, 6]]) { const v = at(kv); E(Math.min(v.mid, v.line) >= apart && v.over <= over && v.h <= hi && v.foot >= 2.25, `${kv} kV: ${[v.mid, v.line, v.over, v.h, v.foot].map(q => q.toFixed(2))}`); }
  for (const { kv } of CLASSES) for (const P of [{ bars: 'two' }, { bars: 'two', sides: 'a', es: 'none' }, { bars: 'two', frame: 'pole', cts: 'none' }]) {
    const p = make(T, P, kv), h = kv + ' kV ' + JSON.stringify(P), l = hangs(p);
    assert.equal(l.length, 0, h + ': hangs in the air: ' + [...new Set(l)].join('; '));
    assert.equal(ins(p).length, 9, h); assert.equal(solid(p).filter(port).length, P.sides === 'a' ? 6 : 9, h + ': a view port a pole at each disconnector');
    // (each terminal is as far from the ones beside it as the phases are held from earth)
    const t = p.term[1]; E(Math.min(Math.abs(t.a[0] - t.c[0]), Math.abs(t.a[0] - t.b[0])) > safety(p.c).N / 1000, h + ': its own bushings');
  }
  const up3 = solid(make(T, { bars: 'two', lean: 0 })).filter(q => q.k === 'ins').map(q => Math.round(Math.acos(q.a[2]) * 180 / Math.PI)).sort((a, b) => a - b); assert.deepEqual(up3, [0, 0, 0, 18, 18, 18, 18, 18, 18]);
  E(make(T, {}).term[1].c === undefined, 'one bushing to a busbar as it was');
  const S = P => JSON.stringify(solid(make(T, { bars: 'two', ...P }))); assert.equal(new Set(['closed', 'open', 'earthed'].map(swC => S({ swC }))).size, 3, 'three positions of the rear disconnector');
}
// swA, swB, earthB: the position each drive shows; state: the breaker's own window
{
  const flags = P => ['indC', 'indO'].map(m => n(P, q => q.m === m && q.k !== 'cyl'));
  const [c0, o0] = flags({}), [c1, o1] = flags({ state: 'open' });
  assert.deepEqual([c1 - c0, o1 - o0], [-1, 1], 'the breaker\'s flag');
  for (const P of [{ swA: 'open' }, { swB: 'open' }]) { const [c, o] = flags(P); E(c < c0 && o > o0, JSON.stringify(P)); }
  const j = P => JSON.stringify(solid(make(T, P)));
  assert.equal(new Set(['closed', 'open', 'earthed'].map(swA => j({ swA }))).size, 3, 'three positions'); assert.notEqual(j({ earthB: 'closed' }), j({}), 'the fast earthing switch');
}
// cts and cores: the length of the necks, and so the height of the terminals; none, the shortest
{
  const h = P => up(make(T, P));
  near(h({ cores: '5P20, 5P20, 5P20, 0.5, 0.2S' }) - h({ cores: '5P20, 0.5, 0.2S' }), 0.16 * Math.cos(18 * Math.PI / 180), 1e-9);
  E(h({ cts: 'none' }) < h({ cores: '0.2S' }), 'no cores'); assert.equal(coresIn({ cores: '5P20, 0.5' }), 2);
  E(make(T, { cts: 'a' }).term[1].a[2] === make(T, { cts: 'both' }).term[1].a[2], 'the same necks both ends');
}
// bushL and tilt: the terminals go out along the bushing
{
  const L = p => ins(p)[0].len, x = P => make(T, { lean: 0, ...P }).term[1].b[0], z = P => make(T, { lean: 0, ...P }).term[1].b[2], t = 18 * Math.PI / 180;
  near(L(make(T, { bushL: 2 })), 2, 1e-9);
  near(x({ bushL: 2.4 }) - x({ bushL: 1.4 }), Math.sin(t), 0.02); near(z({ bushL: 2.4 }) - z({ bushL: 1.4 }), Math.cos(t), 0.02);
  E(x({ tilt: 35 }) > x({ tilt: 18 }) && z({ tilt: 35 }) < z({ tilt: 12 }), 'tilt');
}
// pp and lean: the tanks at the pole spacing, the outer terminals turned out to the phases; pp never closer than the housings allow
{
  const y = P => Math.max(...tanks(make(T, P)).map(q => q.p[1])), p = make(T, {});
  near(y({ pp: 2 }), 2); near(y({ pp: 0.75 }), geom(p.P, p.c).ppMin);
  near(make(T, { lean: 0 }).term[2].a[1], p.P.pp, 1e-9); near(make(T, { lean: 30 }).term[1].a[1], 0, 1e-9);
  for (const kv of MADE.filter(v => v <= 220)) { const q = make(T, {}, kv); near(q.term[2].a[1], q.c.p, 0.05, kv + ' kV: a terminal off its phase'); }
  for (const kv of [275, 400]) { const q = make(T, {}, kv); assert.equal(q.P.frame, 'pole'); near(q.term[2].a[1], q.c.p, 1e-9); }
}
// frame and mech: a breaker drive for the three or one each; tankZ lifts it all
{
  const cab = P => n(P, q => q.k === 'box' && q.m === 'indC', 132);
  assert.deepEqual([{}, { mech: 'pole' }, { frame: 'pole' }].map(cab), [1, 3, 3], 'drives');
  const a = make(T, {}), b = make(T, { tankZ: a.P.tankZ + 1 }); near(up(b) - up(a), 1, 1e-9); near(tanks(b)[0].p[2] - tanks(a)[0].p[2], 1, 1e-9);
  assert.equal(n({}, dial), 3, 'a density monitor a pole');
}
// Isc: the tank and the drive; mat: silicone is straight
{
  const r = Isc => geom(make(T, { Isc }).P, make(T, {}).c).r;
  E(r(63) > r(40) && r(40) > r(25)); E(ins(make(T, {}))[0].tp[0] > ins(make(T, {}))[0].tp[1] * 1.1); assert.equal(ins(make(T, { mat: 'poly' }))[0].tp[0], ins(make(T, { mat: 'poly' }))[0].tp[1]);
}
// Ir: the pads a terminal is landed on are at the terminals
for (const kv of MADE) for (const Ir of [1250, 4000]) {
  const p = make(T, { Ir }, kv), pads = solid(p).filter(q => q.k === 'ext' && q.m === 'alu' && q.holes && q.holes.length >= 4).map(q => box([q]));
  for (const t of p.term) for (const e of [t.a, t.b]) E(pads.some(b => [0, 1, 2].every(i => e[i] > b.lo[i] - 0.03 && e[i] < b.hi[i] + 0.03)), `${kv} kV ${Ir} A: no pad at the terminal`);
}
// Its poles clear each other, nothing floats, and nothing is under the ground, at every class and make
for (const { kv } of CLASSES) for (const P of [{}, { sides: 'a', es: 'none', cts: 'both' }, { sides: 'b', cts: 'none', frame: 'pole' }, { tilt: 12, Isc: 63 }, { tilt: 35, lean: 0 }, { tankZ: 1.7 }]) {
  const p = make(T, P, kv), h = kv + ' kV ' + JSON.stringify(P), l = hangs(p);
  assert.equal(l.length, 0, h + ': hangs in the air: ' + [...new Set(l)].join('; '));
  E(tanks(p).length === 3 && ins(p).length === 6, h + ': three poles of two bushings');
  const G = geom(p.P, p.c), ys = tanks(p).map(q => q.p[1]).sort((a, b) => a - b); E(ys[1] - ys[0] > 2 * G.Rct + 0.1, h + ': the housings touch');
}
// It is shorter than what it stands for: the yard's pitch from a disconnector over the breaker to the CT
for (const kv of [66, 132, 220, 400]) { const p = make(T, {}, kv); E(2 * p.term[1].b[0] < 2 * p.c.pitch, kv + ' kV: longer than two pitches'); }
// What it holds, in its order, is what the rules read; the interlocks of its own switches
{
  const say = P => devices(P).map(v => v.d).join(' ');
  assert.equal(say({}), 'Q1 Q51 Q0 T1 Q52 Q9 Q8'); assert.equal(say({ sides: 'a', es: 'none' }), 'Q1 Q51 Q0 T1'); assert.equal(say({ sides: 'b', cts: 'both' }), 'T2 Q0 T1 Q52 Q9 Q8');
  assert.equal(devices({}, 'Q02').map(v => v.d).join(' '), 'Q21 Q25 Q02 T12 Q26 Q22 Q28');
  const bay = { kind: 'line', side: 1, eq: [{ id: 'm', type: T, bus: 'b1', x: 6, P: {} }, { id: 'f', type: 'sa', x: 12, P: {} }] }, u = unfold(bay, { buses: [{ id: 'b1', s: 0 }] });
  assert.equal(u.map(e => e.type + (e.bus ? '*' : '')).join(' '), 'ds* cb ct ds es sa'); E(u.filter(e => e.of).every(e => e.id === 'm'));
  assert.equal(clash({}), null); assert.equal(clash({ earthB: 'closed' }), 'line'); assert.equal(clash({ earthB: 'closed', swB: 'open' }), null);
  assert.equal(clash({ swA: 'closed', swB: 'earthed' }), 'bus'); assert.equal(clash({ swB: 'earthed', state: 'open' }), null);
  // With two busbar bushings it holds the bay's two busbar disconnectors: on the near busbar and the one behind it
  assert.equal(say({ bars: 'two' }), 'Q1 Q51 Q2 Q53 Q0 T1 Q52 Q9 Q8');
  const y2 = { scheme: 'dbb', buses: [{ id: 'b1', s: 0 }, { id: 'b2', s: 22 }], bays: [] }, m2 = { id: 'm', type: T, bus: 'b2', x: 23, P: { bars: 'two' } }, bay2 = { kind: 'line', side: 1, eq: [m2] };
  assert.equal(busBehind(m2, bay2, y2).id, 'b1'); assert.equal(nearOf(m2, bay2, y2), 2);
  assert.deepEqual(unfold(bay2, y2).filter(e => e.type === 'ds').map(e => e.bus || '').sort(), ['', 'b1', 'b2']);
  assert.equal(busBehind({ ...m2, bus: 'b1' }, bay2, y2), null); assert.equal(busBehind({ ...m2, bus: 'b1' }, { ...bay2, side: -1 }, y2).id, 'b2');
  assert.equal(clash({ bars: 'two', swA: 'open', swC: 'closed', swB: 'earthed' }), 'bus'); assert.equal(clash({ bars: 'two', swA: 'open', swC: 'open', swB: 'earthed' }), null);
  E(hybMass(72.5) < hybMass(145) && hybMass(170) < hybMass(245) && hybMass(245) < hybMass(420), 'mass');
}
// In a double busbar bay: its second busbar bushing takes the two busbar disconnectors' place and gives it back as it was
{
  const d = generate({ ...TEMPLATES.find(t => t.id === 'dbb150').o, cables: 0 }), told = () => runChecks(layout(d), d).filter(r => r.sev === 'error' || /^hyb-|^isolate|^phase|^earth/.test(r.code)).map(r => r.title);
  for (const kind of ['line', 'tx']) {
    const bay = () => d.yards[0].bays.find(b => b.kind === kind), say = () => bay().eq.map(e => [e.type, e.bus || '', e.x, e.desig, JSON.stringify(e.P)].join(' ')).sort();
    addEquipment(d, bay().id, T, {});
    const was = say(), m = bay().eq.find(e => e.type === T).id;
    setBars(d, m, 'two');
    assert.deepEqual([bay().eq.filter(e => e.type === 'ds').length, unfold(bay(), d.yards[0]).filter(e => e.type === 'ds' && e.bus).length], [0, 2], kind);
    const R = layout(d).els[m]; for (const t of R.term) E(t.c, kind + ': a bushing to the rear busbar');
    assert.deepEqual(told(), [], kind);
    setBars(d, m, 'one'); assert.deepEqual(say(), was, kind + ': back as it was');
  }
}
// Its busbar leads go over the corona shield of the cap they leave and meet nothing, single, twin and quad
for (const kv of [66, 220, 330, 400, 500]) {
  const d = generate({ ...TEMPLATES.find(t => t.id === 'dbb150').o, kv, busType: 'strung', dsType: 'cb', cables: 0 });
  for (const b of d.yards[0].bays) if (['line', 'tx'].includes(b.kind)) addEquipment(d, b.id, T, { P: { bars: 'two' } });
  const q = read(normalise(d)), cond = q.clashes.filter(c => [c.i, c.j].some(i => q.P[i].L === 'cond'));
  assert.deepEqual([q.loose.length, q.hung.length, cond.map(c => q.names[c.i] + ' in ' + q.names[c.j])], [0, 0, []], kv + ' kV leads');
}
