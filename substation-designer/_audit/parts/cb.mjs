/* Circuit breaker (live tank): what each parameter does, in figures, and that the poles, the drive
   and the frame hold together (parts.mjs runs it). */
import { assert, make, solid, box, near, CLASSES } from './lib.mjs';

const ins = p => p.prims.filter(q => q.k === 'ins'), at = (y, tol = 0.01) => q => (q.p || q.c) && Math.abs((q.p || q.c)[1] - y) < tol;
// The chambers of a pole are its widest insulators; its column stands at the foot of the insulation
const column = p => ins(p).filter(at(0)).filter(q => q.a[2] > 0.9 && q.p[2] < p.P.supH + p.P.colH - 0.01);
const chambers = p => ins(p).filter(at(0)).filter(q => !column(p).includes(q)).sort((a, b) => b.r - a.r);
const pads = p => p.prims.filter(q => q.k === 'ext' && q.m === 'alu' && Math.abs(q.a[2]) > 0.9 && q.holes && q.holes.length >= 4).filter(at(0));
const cabinet = p => p.prims.filter(q => q.k === 'box' && q.m === 'cab' && q.s[2] > 0.3);
const E = (v, m) => assert.ok(v, m);

// variant: three vacuum poles on a duct, one chamber on a column, two on a head, four on two columns
{
  const one = make('cb', {}, 132), two = make('cb', {}, 400), four = make('cb', { variant: 'quad' }, 500), vac = make('cb', {}, 33);
  assert.equal(one.P.variant, 'single'); assert.equal(two.P.variant, 'double'); assert.equal(vac.P.variant, 'vac');
  assert.equal(chambers(one).length, 1); assert.equal(chambers(vac).length, 1);
  const main = p => chambers(p).filter(q => q.r > chambers(p)[0].r - 1e-6);
  assert.equal(main(two).length, 2); assert.equal(main(four).length, 4);
  assert.equal(new Set(column(two).map(q => q.p[0])).size, 1);
  assert.equal(new Set(column(four).map(q => q.p[0])).size, 2, 'four breaks stand on two columns');
  near(Math.max(...vac.prims.filter(q => q.k === 'ins').map(q => q.p[1])), 0.62, 0.01, 'the vacuum poles stand at the breaker\'s own spacing');
}
// supH, colH, intH: each moves what stands on it by as much, and a long column comes in lengths
{
  const a = make('cb', {}, 132), z = (P, t) => make('cb', P, 132).term[1][t][2];
  near(z({ supH: a.P.supH + 0.5 }, 'b'), a.term[1].b[2] + 0.5, 1e-6, 'support height');
  near(z({ colH: a.P.colH + 0.5 }, 'b'), a.term[1].b[2] + 0.5, 1e-6, 'column');
  const gap = P => { const t = make('cb', P, 132).term[1]; return t.a[2] - t.b[2]; };
  E(gap({ intH: 2.2 }) > gap({ intH: 1.2 }) + 0.99, 'a longer chamber parts the terminals');
  assert.deepEqual([1.2, 2.3, 3.8, 4.85].map(colH => column(make('cb', { colH }, 400)).length), [1, 1, 2, 3]);
}
// Isc: the chamber's bore carries it, so its section goes as the current; a bigger cabinet with it
{
  const r = Isc => chambers(make('cb', { Isc }, 220))[0], h = Isc => cabinet(make('cb', { Isc }, 220))[0].s[2];
  near((r(63).rc / r(31.5).rc) ** 2, 2, 0.01, 'core area over breaking current');
  E(r(40).r > 0.165 && r(40).r < 0.2, 'about 0.33 to 0.385 m across at 40 kA'); near(r(50).r, 0.2185, 0.01, 'LTB 245E1');
  E(h(63) > h(40) && h(40) > h(31.5), 'cabinet');
}
// Ir: the terminal plates
{
  const t = Ir => pads(make('cb', { Ir }, 132))[0], w = q => { const x = Math.max(...q.pg.map(v => v[0])); return 2 * Math.max(...q.pg.filter(v => v[0] > x - 0.03).map(v => v[1])); };
  near(t(3150).len, 0.02, 1e-9); near(t(4000).len, 0.028, 1e-9); E(t(8000).len > 0.028);
  E(w(t(1250)) < w(t(2000)) && w(t(2000)) < w(t(3150)), 'wider'); assert.deepEqual([1250, 2000].map(I => t(I).holes.length), [4, 9]);
  for (const kv of [33, 132, 400]) for (const Ir of [1250, 4000]) {
    const p = make('cb', { Ir }, kv), T = p.term[1];
    for (const e of [T.a, T.b]) {   // each terminal is the end of a plate, in the middle of its thickness
      const b = pads(p).map(q => box([q])).find(b => Math.abs((b.lo[2] + b.hi[2]) / 2 - e[2]) < 1e-6 && Math.min(Math.abs(b.lo[0] - e[0]), Math.abs(b.hi[0] - e[0])) < 0.012);
      E(b, kv + ' kV: no plate ends at the terminal ' + e);
    }
  }
}
// support, supStyle, mech, state: beam or columns, lattice or tube, cabinets, density monitors, levers
{
  const n = (P, f, kv = 132) => solid(make('cb', P, kv)).filter(f).length, dial = q => q.k === 'cyl' && q.m === 'sign' && q.r > 0.04, plinth = q => q.m === 'conc', rods = q => q.k === 'cyl' && q.m === 'steel' && Math.abs(q.a[1]) > 0.99 && q.len > 1;
  assert.equal(n({ support: 'individual' }, plinth), 3);
  assert.equal(n({ support: 'common' }, plinth, 110), 2);
  E(n({ support: 'common' }, plinth, 400) > 2, 'a long beam has legs between the phases');
  assert.equal(n({ supStyle: 'lattice' }, q => q.k === 'lat'), 3); assert.equal(n({ supStyle: 'tube' }, q => q.k === 'lat'), 0);
  for (const support of ['common', 'individual']) for (const [mech, k] of [['common', 1], ['pole', 3]]) {
    const p = make('cb', { support, mech }, 132);
    assert.equal(cabinet(p).length, k, support + ' ' + mech + ' cabinets'); assert.equal(solid(p).filter(dial).length, k, 'density monitors');
    assert.equal(solid(p).filter(rods).length, support === 'individual' && mech === 'common' ? 2 : 0, 'coupling rods');
  }
  // The coupling rod moves along itself between open and closed, and its ends stay on the levers' pins
  const y = state => { const p = solid(make('cb', { state }, 132)), r = p.filter(rods)[0], pin = p.filter(q => q.k === 'cyl' && q.m === 'steelw' && q.r === 0.011 && Math.abs(q.p[2] - r.p[2]) < 1e-6).map(q => q.p[1]).sort((a, b) => a - b); near(r.p[1], pin[0] + 0.08, 1e-6, 'rod on its pin'); near(r.p[1] + r.len, pin[1] - 0.08, 1e-6, 'rod on its pin'); return r.p; };
  E(Math.abs(y('open')[1] - y('closed')[1]) > 0.05); near(y('open')[2], y('closed')[2], 1e-9);
  E(solid(make('cb', { state: 'open' })).some(q => q.m === 'indO' && q.k === 'box') && solid(make('cb', {})).some(q => q.m === 'indC' && q.k === 'box'), 'indicator');
}
// gcap and pir: a housing in parallel with every chamber, under it and over it; the capacitors are the lowest live part
{
  const two = make('cb', {}, 400), bare = make('cb', { gcap: 'no' }, 400), pir = make('cb', { pir: 'yes' }, 400), z = two.term[1].a[2];
  assert.equal(chambers(bare).length, 2); assert.equal(chambers(two).filter(q => q.p[2] < z - 0.1).length, 2); assert.equal(chambers(pir).filter(q => q.p[2] > z + 0.1).length, 2);
  E(two.live[1].lowZ < bare.live[1].lowZ);
}
// mat and shedPitch
E(ins(make('cb', { mat: 'poly' })).every(q => q.m === 'poly')); E(ins(make('cb', { shedPitch: 50 }))[0].n > ins(make('cb', { shedPitch: 90 }))[0].n);

// At every voltage and at the ends of the supports' height: nothing below ground but footings and
// pipes, the live parts within what the breaker says, and the cabinet clear of the coupling rods
for (const c of CLASSES) for (const P of [{}, { supH: 1 }, { supH: 8 }, { support: 'common' }, { support: 'common', supH: 1 }, { support: 'individual', mech: 'common', supH: 1 }, { variant: 'quad' }, { variant: 'single' }, { Isc: 125, Ir: 12000 }]) {
  const p = make('cb', P, c.kv), S = solid(p), what = c.kv + ' kV ' + JSON.stringify(P);
  for (const q of S) for (const v of Object.values(q).flat(3)) assert.ok(typeof v !== 'number' || isFinite(v), what + ' ' + q.k);
  E(p.prims.every(q => q.k !== 'box' || q.s.every(v => v > 0)), what + ': a box inside out');
  E(S.every(q => q.earthTail || (q.k === 'cyl' && q.m === 'galv') || box([q]).lo[2] > -0.01), what + ': below ground');
  const cab = box(cabinet(p)), hw = p.live[1].halfW, up = S.filter(at(0, 0.4)).filter(q => q.k === 'ins' || (q.k === 'rev' && q.m === 'alu')).filter(q => (q.p[2]) > p.P.supH + p.P.colH);
  E(cab.lo[2] > 0.2 && cab.hi[2] < p.P.supH + 0.35, what + ': cabinet ' + cab.lo[2] + ' to ' + cab.hi[2]);
  E(Math.max(...up.filter(q => q.k === 'ins').map(q => q.r)) <= hw + 1e-9, what + ': wider than it says');
}
