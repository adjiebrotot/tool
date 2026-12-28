/* The engine against answers from outside it. node run.mjs [section ...]
     exact    closed-form answers: rings, skin effect, a buried line, a step in time, field of a coax
     iec      the page's IEC 60287 calculator against a second one written apart, and against the engine
     tb880    published results of CIGRE TB 880 (tb880.json)
     studies  seventy published runs by CYMCAP, Cableizer and others (studies.mjs), figure by figure
     ref      sixteen scenes solved by Gmsh and scikit-fem (ref.json, made by ref.py)
     cross    crossings against a three-dimensional solution, by Fourier transform along the route
     time     daily and emergency studies against IEC 60853
     sea      a cable buried, half in the seabed and in the water: the engine and the five formulas against strip.mjs,
              which solves the seabed another way
     seamesh  60 random scenes of things half in the seabed: every one meshes, and the seabed runs along its edges
     mesh     500 random scenes (mesh1 to mesh4: a quarter each): every one meshes, no sliver outside the cables, areas exact
     support  what holds cables up in open air: rungs and arms against members.mjs, which solves them another way,
              the rails and the field far off against the circuits themselves, and 60 random layouts on every support
     edge     layouts with no rating: a current no cable survives, a cable over its limit when cold, a cable that cannot be made
     balance  heat in equals heat out, and small moves make small changes                              */

import fs from 'node:fs';
import { FEM, C132, C33, C33T, CDC } from './cases.mjs';
import { STUDIES, SETS, WHY, MISS } from './studies.mjs';
import { soilHeat } from './strip.mjs';
import { replay } from './iec-replay.mjs';
import { run } from '../builder/js/engine/run.js';
import { Section } from '../builder/js/engine/rating.js';
import { iec, blockG, blockC } from '../builder/js/engine/iec60287.js';
import { compile, fillDoc, check } from '../builder/js/engine/build.js';
import { makeMesh } from '../builder/js/engine/mesh.js';
import { Fem, QP } from '../builder/js/engine/fem.js';
import { daily, step, dayCurve } from '../builder/js/engine/studies.js';
import { undisturbed, along } from '../builder/js/engine/crossing.js';
import { METHODS, buriedU, partU, outside } from '../builder/js/engine/seabed.js';
import { waterFilm } from '../builder/js/engine/thermal.js';
import { sheetMu, member, supportOf, MOUNTS, MATS } from '../builder/js/engine/support.js';
import { bar, strip, slab } from './members.mjs';
import { Field } from '../builder/js/field.js';

const ask = process.argv.slice(2), on = n => !ask.length || ask.includes(n), TAU = 2 * Math.PI, here = new URL('.', import.meta.url); let bad = 0, done = 0;
const ok = (name, got, want, tol, unit = '') => { const e = Math.abs(got - want) / Math.max(1e-12, Math.abs(want)), good = e <= tol; done++; if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'FAIL'} ${name.padEnd(46)} ${(+got).toPrecision(6).padStart(10)} ${('' + (+want).toPrecision(6)).padStart(10)} ${unit.padEnd(6)} ${(100 * e).toFixed(3)}% (${(100 * tol).toFixed(2)}%)`); return good; };
const yes = (name, v, more = '') => { done++; if (!v) bad++; console.log(`  ${v ? 'ok  ' : 'FAIL'} ${name} ${more}`); };
const head = t => console.log('\n' + t), circ = o => ({ id: '1', cable: 'a', form: 'tre', d: 1, bond: 'single', on: true, load: { mode: 'amp' }, ...o });

/* Complex Bessel ratio for a round wire: Rac/Rdc = Re( k a J0(ka) / (2 J1(ka)) ), by series. */
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div = (a, b) => { const m = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / m, (a[1] * b[0] - a[0] * b[1]) / m]; };
function besselSkin(x) { const k = [x / Math.SQRT2, -x / Math.SQRT2], z = mul(k, k).map(v => -v / 4); let t = [1, 0], j0 = [1, 0], u = [0.5, 0], j1 = [0.5, 0]; for (let n = 1; n < 60; n++) { t = mul(t, z).map(v => v / n / n); j0 = [j0[0] + t[0], j0[1] + t[1]]; u = mul(u, z).map(v => v / n / (n + 1)); j1 = [j1[0] + u[0], j1[1] + u[1]]; } return div(j0, j1.map(v => 2 * v))[0]; }
const ei = x => { if (x > 40) return 0; if (x < 1) { let s = -0.5772156649015329 - Math.log(x), t = 1; for (let n = 1; n < 60; n++) { t *= -x / n; s -= t / n; } return s; } let f = 0; for (let n = 60; n > 0; n--) f = n / (1 + n / (x + f)); return Math.exp(-x) / (x + f); };

if (on('exact')) {
  head('exact');
  { // rings: the resistance of a cable's layers and of the ground above it
    const d = { cables: [C132], circuits: [circ({ form: 'custom', pos: [{ x: 0, d: 1, ph: 0 }], load: { mode: 'cur', I: 800 } })] }, S = new Section(d); S.steady([false], [800]); const r = S.report().cables[0], De = S.C.P[0].De, u = 2 / De, W = r.Wc + r.Ws + r.Wd;
    // the insulation at 3.5 and the two screens at 2.5 K.m/W
    const T1x = 2.5 / TAU * Math.log(16.65 / 15.15) + 3.5 / TAU * Math.log(32.15 / 16.65) + 2.5 / TAU * Math.log(33.45 / 32.15); 
    ok('single buried cable, surface rise', r.Tj - 20, W / TAU * Math.log(u + Math.sqrt(u * u - 1)), 1.5e-3, 'K');
    const wcond = 1 / 384.6 / (4 * Math.PI) * r.Wc; ok('conductor to sheath', r.Tc - r.Ts, (r.Wc + r.Wd / 2) * T1x + wcond / 2, 2e-3, 'K');
  }
  { // skin effect of a solid round wire, far from anything
    for (const [ks, area, dia] of [[1, 630, 30.3], [1, 1600, 48], [1, 2500, 60]]) { const d = { cables: [{ ...C132, con: { mat: 'cu', area, shape: 'solid', d: dia, ks: 1, kp: 1, r20: 17.241 / area } }], circuits: [circ({ form: 'flat', s: 5000, load: { mode: 'cur', I: 10 } })] }, S = new Section(d); S.steady([false], [10]); const c = S.report().cables[1]; ok(`skin effect, solid ${area} mm2`, c.Rac / c.Rdc, besselSkin(Math.sqrt(TAU * 50 * 4e-7 * Math.PI / (c.Rdc * Math.PI))), 1e-3); }
  }
  { // B outside three long wires
    const d = { cables: [C132], circuits: [circ({ form: 'flat', s: 400, load: { mode: 'cur', I: 700 } })] }, S = new Section(d); S.steady([false], [700]); const f = S.fields[0], F = S.F, find = (x, y) => { for (let e = 0; e < F.nt; e++) { const g = F.geo, a = F.T[6 * e], u = x - F.X[2 * a], v = y - F.X[2 * a + 1], p = g[4 * e] * u + g[4 * e + 2] * v, q = g[4 * e + 1] * u + g[4 * e + 3] * v; if (p >= 0 && q >= 0 && p + q <= 1) return e; } };
    for (const [x, y] of [[0, 1], [1.5, 1]]) { const e = find(x, y), g = [f.ar, f.aj].map(a => F.gradAt(e, QP[0], a)), b = Math.sqrt(g.flat().reduce((s, v) => s + v * v, 0)), c = [0, 0]; for (const s of [QP[0]]) for (let i = 0; i < 6; i++) { c[0] += s.N[i] * F.X[2 * F.T[6 * e + i]]; c[1] += s.N[i] * F.X[2 * F.T[6 * e + i] + 1]; } const H = [0, 0, 0, 0]; [-0.4, 0, 0.4].forEach((p, k) => { const dx = c[0] - p, dy = c[1] + 1, r2 = dx * dx + dy * dy, a = -TAU * k / 3; H[0] += -dy / r2 * Math.cos(a); H[1] += -dy / r2 * Math.sin(a); H[2] += dx / r2 * Math.cos(a); H[3] += dx / r2 * Math.sin(a); }); ok(`flux density 1 m above ground, x = ${x} m`, b * 1e6, Math.hypot(...H) * 2e-7 * 700 * 1e6, 1e-2, 'uT'); }
  }
  { // coax field, and a charge-free check of the capacitance
    const o = run({ cables: [C132], circuits: [circ({})] }), U = 132 / Math.sqrt(3); ok('field at the conductor screen', o.el[0].inner, U / (16.65 * Math.log(32.15 / 16.65)), 3e-3, 'kV/mm'); ok('field at the insulation screen', o.el[0].outer, U / (32.15 * Math.log(32.15 / 16.65)), 3e-3, 'kV/mm');
    const cold = { ...CDC, ins: { ...CDC.ins, mat: 'xlpe', sa: 0, sb: 0 } }, q = run({ cables: [cold], circuits: [circ({ form: 'flat', s: 2000, load: { mode: 'cur', I: 1500 } })] }); ok('DC field, insulation that ignores heat and stress', q.el[0].inner, 320 / (28.45 * Math.log(44.45 / 28.45)), 3e-3, 'kV/mm');
    // hot insulation: E r^(1-n) with n = a dT / ln(ro/ri) when sigma follows temperature alone
    const hot = { ...cold, ins: { ...cold.ins, sa: 0.1 } }, h = run({ cables: [hot], circuits: [circ({ form: 'flat', s: 2000, load: { mode: 'cur', I: 1800 } })] }), W = h.rep.cables[0].Wc, n = 0.1 * W * 3.5 / TAU, a = 28.45, b = 44.45; ok('DC field, insulation that conducts more when hot', h.el[0].inner, 320 * n * a ** (n - 1) / (b ** n - a ** n), 6e-3, 'kV/mm'); ok('  and at its outside', h.el[0].outer, 320 * n * b ** (n - 1) / (b ** n - a ** n), 6e-3, 'kV/mm');
  }
}

if (on('iec')) {
  head('iec: second calculator');
  const C = { 'trefoil, single': [{ cables: [C132], circuits: [circ({})] }, ['tre', 'single']], 'trefoil, both': [{ cables: [C132], circuits: [circ({ bond: 'both' })] }, ['tre', 'both']], 'flat 250, single': [{ cables: [C132], circuits: [circ({ form: 'flat', s: 250 })] }, ['flat', 'single', 0.25]], 'flat 250, both': [{ cables: [C132], circuits: [circ({ form: 'flat', s: 250, bond: 'both' })] }, ['flat', 'both', 0.25]] };
  for (const n in C) { const [d, a] = C[n], q = iec(d), r = replay(...a), i = q.cables.reduce((p, c, j) => c.Tc > q.cables[p].Tc ? j : p, 0), c = q.cables[i]; ok(n + ': rating', q.circuits[0].I, r.I, 1e-4, 'A'); ok('  Rac', c.Rac, r.Rac, 1e-5); ok('  sheath loss factor', c.l1c + c.l1e, r.l1, 2e-3); ok('  T1 + T3 + T4', c.T1 + c.T3 + c.T4, r.T, 1e-5); }
  head('iec: engine against the standard, where both should agree');
  for (const [n, d, tol] of [['flat, single point', FEM.flat1, 0.01], ['flat, both ends', FEM.flat2, 0.01], ['trefoil, single point', FEM.tre1, 0.01], ['trefoil, both ends', FEM.tre2, 0.03], ['dry soil', FEM.dry, 0.01], ['in air', { cables: [C132], circuits: [circ({ form: 'flat', s: 300, d: -1 })], scene: { type: 'air' } }, 0.01], ['ducts', FEM.ducts, 0.02], ['steam pipe', FEM.steam, 0.02], ['HVDC pair', FEM.hvdc, 0.005], ['3-core with steel armour', { cables: [{ ...C33T, arm: { ...C33T.arm, loss: 'iec' } }], circuits: [circ({ bond: 'both' })] }, 0.04]]) { const o = run(d); ok(n, o.rep.circuits[0].I, o.std.circuits[0].I, tol, 'A'); }
  head('iec: a block of backfill, its sides past 3 to 1 and its top at the ground');
  const block = (w, h, d, rho, c, soil = 1) => ({ cables: [C132], circuits: c, parts: [{ type: 'fill', id: 'f', x: 0, d, w, h, rho }], scene: { rho: soil } }), least = l => Math.min(...l.map(c => c.I));
  const spread = (w, h, d) => [0, 1].map(k => circ({ id: '' + (k + 1), form: 'custom', d, pos: [0, 1, 2].map(i => { const t = (k * 3 + i) / 6 + 1 / 12 - 0.5; return { x: w > h ? t * w : 0, d: w > h ? d : d + t * h }; }) }));
  for (const [n, d, tol] of [['a trefoil low in a trench 0.35 by 1.4 m', block(0.35, 1.4, 0.75, 0.6, [circ({ d: 1.2 })]), 0.01], ['the same in a fill worse than the soil', block(0.35, 1.4, 0.75, 2.5, [circ({ d: 1.2 })]), 0.01], ['flat in a block 2.4 by 0.4 m', block(2.4, 0.4, 1, 0.6, [circ({ form: 'flat', s: 800 })]), 0.01], ['six in a column, 0.35 by 1.5 m', block(0.35, 1.5, 1.05, 0.6, spread(0.35, 1.5, 1.05)), 0.01], ['six in a row, 1.8 by 0.3 m', block(1.8, 0.3, 0.95, 1, spread(1.8, 0.3, 0.95), 0.6), 0.01]]) { const o = run(d); ok(n, least(o.rep.circuits), least(o.std.circuits), tol, 'A'); }
  // F. de Leon and G. J. Anders, IEEE Trans. Power Delivery 23(2), 2008, figures 13 and 15, read off: three touching trefoils in a block of
  // 0.5 in soil of 1 K.m/W. The paper leaves out the losses, so 1 / I^2 = a + b G is fitted to its IEC points and the growth past 3 to 1 is held
  const three = d => [-1, 0, 1].flatMap(k => [[0, -2], [-1, 1], [1, 1]].map(([x, y]) => ({ x: 0.2 * k + x * 0.03306, d: d + y * 0.03306 / Math.sqrt(3) }))), mean = (w, h, d) => Math.max(...blockC({ w, h, d, rho: 0.5 }, 1, three(d)).map(r => r.reduce((a, b) => a + b) / r.length)) * TAU / 0.5;
  for (const [n, a, b, at, L] of [['0.7 m wide', 2.2984e-6, 5.378e-7, v => [0.7, v, 2], [[2.1, 538.1], [2.5, 541.7], [3, 544.7], [3.5, 547.8], [4, 551.3]]], ['0.5 m high', 1.8581e-6, 5.679e-7, v => [v, 0.5, 1], [[1.5, 625.5], [2, 629.7], [2.5, 632.6], [3, 634.3], [4, 638.6]]]]) { const I = v => 1 / Math.sqrt(a + b * mean(...at(v))); for (const [v, A] of L.slice(1)) ok(`de Leon and Anders, ${n}, ${v} m by ${L[0][0]} m`, I(v) / I(L[0][0]), A / L[0][1], 0.006); }
  for (const [w, h] of [[0.6, 1.2], [1, 0.5], [2, 0.4], [0.35, 1.2]]) { const at = z => iec(block(w, h, h / 2 + z, 0.6, [circ({ d: Math.max(0.3, h - 0.15) })])).circuits[0].I; ok(`${w} by ${h} m, level with the ground and 1 mm under`, at(0), at(0.001), 0.002, 'A'); }
  { const C = blockC({ w: 1.5, h: 0.45, d: 1, rho: 0.6 }, 1, [{ x: -0.4, d: 1 }, { x: 0.3, d: 1.1 }]); ok('the block warms two cables alike, either way round', C[0][1], C[1][0], 0.01, 'K.m/W'); }
  ok('a square block, the standard\'s factor against the solve', blockC({ w: 1, h: 1, d: 1.5, rho: 0.999 }, 1, [{ x: 0, d: 1.5 }])[0][0] * TAU / 0.001, blockG(1, 1, 1.5), 0.02);
}

if (on('tb880')) {
  head('tb880: published, then ours by the standard and by finite elements');
  const T = JSON.parse(fs.readFileSync(new URL('tb880.json', here)));
  const docs = {
    '0-1 single': { cables: [C132], circuits: [circ({})] }, '0-1 both': { cables: [C132], circuits: [circ({ bond: 'both' })] },
    '0-2': STUDIES.find(q => q.id === '0-2').doc, '0-5': STUDIES.find(q => q.id === '0-5').doc,
    '7 at 70 C': FEM.hvdc, '7 at 2053 A': { ...FEM.hvdc, circuits: [circ({ form: 'flat', s: 2000, load: { mode: 'cur', I: 2053.15 } })] }
  };
  for (const c of T.cases) {
    const o = run(docs[c.id]), q = o.rep.cables.reduce((a, b) => b.Tc > a.Tc ? b : a), s = o.std.cables.reduce((a, b) => b.Tc > a.Tc ? b : a), loose = c.band || 0.03; console.log(' ' + c.id + (c.why ? '   (' + c.why + ')' : ''));
    if (c.I) { ok('  rating by the standard', o.std.circuits[0].I, c.I, loose, 'A'); ok('  rating by finite elements', o.rep.circuits[0].I, c.I, loose, 'A'); if (c.fem) ok('  rating, against another FEM program', o.rep.circuits[0].I, c.fem, c.band ? 0.05 : 0.015, 'A'); }
    if (c.Wc && !c.band && !/both|0-2/.test(c.id)) ok('  conductor loss', q.Wc, c.Wc, 0.01, 'W/m'); if (c.Ts) ok('  sheath temperature', q.Ts, c.Ts, 0.005, 'C'); if (c.Te) ok('  surface temperature', q.Tj, c.Te, 0.005, 'C'); for (const k of ['T1', 'T2', 'T3', 'T4']) if (c[k]) ok('  ' + k, s[k], c[k], 0.012, 'K.m/W'); if (c.Tc) ok('  conductor temperature', q.Tc, c.Tc, 0.01, 'C'); if (c.Wd) ok('  dielectric loss', s.Wd, c.Wd, 0.01, 'W/m');
    if (c.Emax) console.log(`       field: ours ${o.el[0].inner.toFixed(2)} inside, ${o.el[0].outer.toFixed(2)} outside; published ${c.Emax} kV/mm with its own conductivity law`);
  }
}

if (on('studies')) {
  // the formulas on every figure, the field on the current, the temperature or the flux density that the study is about
  const band = { I: 0.008, Tc: 0.3, Rac: 0.002, T1: 0.005, T2: 0.012, T3: 0.012, T4: 0.005, l1: 0.03, l2: 0.02 };
  for (const set in SETS) {
    head(`studies: ${SETS[set].name}${SETS[set].soft ? ', ' + SETS[set].soft : ''}`); if (MISS[set]) console.log('   left out: ' + MISS[set]);
    for (const s of STUDIES.filter(q => q.set === set)) {
      const o = run(s.doc), [w, why] = WHY[s.id] || [{}], S = o.std?.ok ? o.std.cables : null, F = o.rep.cables, hot = F.indexOf(F.reduce((a, b) => b.Tc > a.Tc ? b : a)), amb = { air: 'tAir', subsea: 'tSea' }[o.doc?.scene?.type || s.doc.scene?.type] || 'tSoil', T0 = s.doc.scene?.[amb] ?? 20, given = s.want.I === undefined; console.log(` ${s.id}: ${s.title}${MISS[s.id] ? '\n   left out: ' + MISS[s.id] : ''}${why ? '\n   why: ' + why : ''}`);
      for (const k in s.want) {
        const list = Array.isArray(s.want[k]), v = list ? s.want[k] : [s.want[k]];
        if (k === 'I') v.forEach((x, i) => { if (x < 2) return; ok('  current by the formulas', o.std.circuits[i].I, x, w.std || band.I, 'A'); ok('  current by finite elements', o.rep.circuits[i].I, x, w.fem || 0.012, 'A'); });
        else if (k === 'B') { const f = new Field(o); for (const [x, y, b] of v) ok(`  field, ${x === 'max' ? 'the highest' : x.toFixed(2) + ' m aside'}`, x === 'max' ? Math.max(...Array.from({ length: 121 }, (_, i) => f.at('B', (i - 60) * 0.05, y))) : f.at('B', x, y), b, b < 0.2 ? 0.06 : 0.032, 'uT'); }
        else if (k === 'T') { const f = new Field(o); for (const [x, y, t] of v) ok('  rise of the seabed 0.2 m down', f.at('T', x, y) - T0, t - T0, w.rise || 0.02, 'K'); }
        else if (k === 'Tc' && given) v.forEach((x, i) => { const j = list ? i : hot; ok('  rise of the conductor, formulas', S[j].Tc - T0, x - T0, w.rise || 0.032, 'K'); ok('  rise of the conductor, finite elements', F[j].Tc - T0, x - T0, w.rise || 0.032, 'K'); });
        else if (S && k in band) v.forEach((x, i) => { if (!x) return; const q = S[list ? i : hot], g = k === 'l1' ? q.l1c + q.l1e : q[k], few = k === 'l1' && x < 0.02 ? 0.12 : 0; if (k === 'Tc') yes(`  conductor ${i + 1}`, Math.abs(g - x) <= (w.Tc || band.Tc), `${g.toFixed(2)} and ${x.toFixed(2)} C`); else ok('  ' + k, g, x, w[k] || few || band[k], { Rac: 'ohm/m', l1: '', l2: '' }[k] ?? 'K.m/W'); });
      }
    }
  }
}

if (on('ref')) {
  head('ref: Gmsh and scikit-fem'); const R = JSON.parse(fs.readFileSync(new URL('ref.json', here))).cases, sum = (r, k) => r.dom.filter(d => d[0] === k).reduce((s, d) => s + d[4], 0);
  for (const n in FEM) { const r = R[n]; if (!r) { yes(n + ' has a reference', false); continue; } const o = run(FEM[n]), q = o.rep; r.I.forEach((v, i) => ok(`${n}: current${r.I.length > 1 ? ' ' + (i + 1) : ''}`, q.circuits[i].I, v, 2.5e-3, 'A')); const con = r.dom.filter(d => d[0] === 'con'), mine = q.cables.flatMap(c => c.con); yes('  conductor temperatures', con.every((c, i) => Math.abs(c[3] - mine[i].T) < 0.5), Math.max(...con.map((c, i) => Math.abs(c[3] - mine[i].T))).toFixed(3) + ' K apart at most'); ok('  conductor loss', q.cables.reduce((s, c) => s + c.Wc, 0), sum(r, 'con'), 5e-3, 'W/m'); if (sum(r, 'sh') > 0.01) ok('  sheath loss', q.cables.reduce((s, c) => s + c.Ws, 0), sum(r, 'sh'), 2e-2, 'W/m'); if (sum(r, 'plate') > 0) ok('  loss in steel', q.parts.reduce((s, c) => s + c.W, 0), sum(r, 'plate'), 1e-2, 'W/m'); }
}

if (on('cross')) {
  head('cross: heat crossing the route, against the same problem solved in three dimensions');
  // a line of heat across the cable at x along the page, z along the cable: Fourier transform along z.
  // T(x,y,z) = 1/pi int_0^inf That(x,y;m) cos(m z) dm, each That from a two-dimensional problem.
  const d0 = 1, dh = 0.5, W = 60, S = new Section({ cables: [C132], circuits: [circ({ form: 'custom', pos: [{ x: 0, d: d0, ph: 0 }], load: { mode: 'cur', I: 900 } })] }); S.steady([false], [900]); const { F, C, th } = S, P = th.P, k0 = 1, con = C.doms[C.P[0].dom.con[0]], els = con.els, area = con.area, A20 = 630e-6, kc = 384.6 * A20 / area;
  const src = [{ s: 0, d: dh, W }], kOf = e => S.kOf(e), al = con.al / (1 + con.al * (S.T[C.P[0].dom.con[0]] - 20)), q0 = S.loss[C.P[0].dom.con[0]] / area, isCon = new Uint8Array(F.nt); for (const e of els) isCon[e] = 1; const surf = new Map(); for (let i = 0; i < F.n; i++) if (P.inv[i] >= 0) surf.set(i, 0);
  const node = m => { const A = new Float64Array(P.nnz), b = new Float64Array(P.n), base = y => W / (2 * k0 * m) * (Math.exp(-m * Math.abs(y + dh)) - Math.exp(-m * Math.abs(y - dh)));   // the crossing line alone: 2D transform of a line source and its image
    const Tu = new Float64Array(F.n); for (let i = 0; i < F.n; i++) Tu[i] = base(F.X[2 * i + 1]);
    for (const e of th.els) { const k = th.anis.has(e) ? kOf(e) : kOf(e), kz = isCon[e] ? kc * 1 : k, soil = C.regs[F.r[e]].part === 'soil'; for (let q = 0; q < 36; q++) { const K = F.K[36 * e + q], M = F.M[36 * e + q], v = k * K + (kz * m * m - (isCon[e] ? q0 * al : 0)) * M, s = P.map[36 * e + q]; if (s >= 0) A[s] += v; if (!soil) { const a = P.inv[F.T[6 * e + (q / 6 | 0)]]; if (a >= 0) b[a] -= (v - (k0 * K + k0 * m * m * M)) * Tu[F.T[6 * e + q % 6]]; } } }
    const u = P.factor(A).solve(b); let s = 0; for (const e of els) for (let i = 0; i < 6; i++) { const n = F.T[6 * e + i]; s += F.b[6 * e + i] * ((P.inv[n] >= 0 ? u[P.inv[n]] : 0) + Tu[n]); } return s / area; };
  const ms = [], w = [], pan = [0, 0.15, 0.4, 0.8, 1.5, 3, 6, 12, 25], G = [[-0.861136311594053, 0.347854845137454], [-0.339981043584856, 0.652145154862546], [0.339981043584856, 0.652145154862546], [0.861136311594053, 0.347854845137454]]; for (let i = 1; i < pan.length; i++) for (const [x, y] of G) { const h = (pan[i] - pan[i - 1]) / 2; ms.push(pan[i - 1] + h * (1 + x)); w.push(y * h); }
  const H = ms.map(node), exact = z => ms.reduce((s, m, i) => s + w[i] * H[i] * Math.cos(m * z), 0) / Math.PI;
  const rep = S.report(), c = rep.cables[0], Td = c.Wd ? th.meanEls(els, th.solve(S.loads(new Float64Array(C.doms.length)).b0, true).u, true) : 0, o = { Tmax: c.Tc, Ta: 20, Td, W0: c.Wc, Rt: (c.Tc - 20 - Td) / c.Wc, RL: 1 / (384.6 * A20), al: con.al, bumps: z => undisturbed(src, d0, z, 1, 1) }, r = along(o, 25, 4001, 1), at = z => { const i = Math.round((z + 25) / 50 * 4000); return r.T[i] - c.Tc; };
  for (const z of [0, 0.5, 1, 2, 4]) { const e = exact(z), g = at(z); ok(`rise of the conductor ${z} m from the crossing`, g, e, 0.06, 'K'); }
  { // the closed formula of IEC 60287-3-3 for one crossing source
    const gd = Math.sqrt((1 - o.W0 * o.Rt * con.al / (1 + con.al * (c.Tc - 20))) * o.RL / o.Rt); let s = 0; const dz = 0.01; for (let i = 0; i < 3000; i++) { const z = (i + 0.5) * dz; s += undisturbed(src, d0, z, 1, 1) * gd * Math.exp(-gd * z) * dz; } const want = s / (1 - o.W0 * o.Rt * con.al / (1 + con.al * (c.Tc - 20))); ok('peak, against the formula of IEC 60287-3-3', at(0), want, 5e-3, 'K'); }
}

if (on('time')) {
  head('time');
  const S = new Section({ cables: [C132], circuits: [circ({ form: 'custom', pos: [{ x: 0, d: 1, ph: 0 }], load: { mode: 'cur', I: 800 } })] }); S.steady([false], [800]); const st = step(S, 60 * 86400), W = S.loss.reduce((a, b) => a + b, 0), dl = 1 / 2e6, De = S.C.P[0].De, at = t => { const i = st.t.findIndex(v => v >= t); const f = (t - st.t[i - 1]) / (st.t[i] - st.t[i - 1]); return st.g[0][0][i - 1] + f * (st.g[0][0][i] - st.g[0][0][i - 1]); };
  // long after the step only the ground still warms: what is missing is that of a line source and its image
  const miss = t => W / (4 * Math.PI) * (Math.log(4 * 1 / (De / 2) ** 2) - (ei(De * De / 16 / dl / t) - ei(1 / dl / t)));
  for (const d of [1, 3, 10, 30]) ok(`still to come ${d} days after a step`, st.inf[0][0] - at(d * 86400), miss(d * 86400), 0.03, 'K'); ok('all of it, in the end', st.g[0][0][st.t.length - 1], st.inf[0][0] - miss(60 * 86400), 0.01, 'K');
  // the daily cycle: its own harmonics against marching the step response through repeated days
  const D = { cables: [C132], circuits: [circ({ lf: 0.7 })] }, Q = new Section(D); Q.steady([true], [900]); const y = dayCurve(0.7), dd = daily(Q, [true]), cyc = dd.M[0]; yes('a flat day gives the steady rating', Math.abs((() => { const E = new Section({ cables: [C132], circuits: [circ({ lf: 1 })] }); E.steady([true], [900]); return daily(E, [true]).M[0]; })() - 1) < 1e-3); yes('mean of the made-up day is its load factor', Math.abs(y.reduce((a, b) => a + b, 0) / 24 - 0.7) < 2e-3);
  { // IEC 60853-1: M from the hourly losses before the peak, cable's own time neglected but for its share of the rise
    const c = Q.report().cables.reduce((a, b) => b.Tc > a.Tc ? b : a), T4 = 1.5 / Math.PI * (Math.log(4 / Q.C.P[0].De) - 0.63), WI = c.Wc + c.Ws, k = WI * T4 / (90 - 20), D3 = 4 / Q.C.P[0].De, Y = Array.from({ length: 24 }, (_, i) => y[(17 - i + 24) % 24] ** 2), mu = Y.reduce((a, b) => a + b, 0) / 24, g = i => { const t = i * 3600, a = Q.C.P[0].De; return (ei(a * a / 16 / dl / t) + 2 * ei(a * a / 4 / dl / t)) / (2 * (Math.log(D3) + 2 * Math.log(2 / a))) ; }, B = Y.slice(0, 6), ph = [0, ...[1, 2, 3, 4, 5, 6].map(g)]; let s = 0; for (let i = 0; i < 6; i++) s += B[i] * (ph[i + 1] - ph[i]) * k; const M = 1 / Math.sqrt(s + mu * k * (1 - ph[6]) + (1 - k) * B[0]); ok('daily factor against IEC 60853-1', cyc, M, 0.06); }
}

if (on('sea')) {
  head('sea: the formulas, as U R / k of the part in the seabed');
  const Bs = [1, 5, 20], half = partU, worst = (l, f) => l.reduce((w, a) => { const e = f(...a); return Math.abs(e) > Math.abs(w[0]) ? [e, a] : w; }, [0, []]), near = (name, l, f, tol) => { const [e, a] = worst(l, f); yes(name.padEnd(62), Math.abs(e) <= tol, `${(100 * e).toFixed(2)}% at worst, H/R ${a.join(', ')} (${(100 * tol).toFixed(1)}%)`); };
  const under = Bg => [1.05, 1.5, 3].flatMap(H => Bs.map(Bp => [H, Bp, Bg])), cut = Bg => [-0.9, -0.5, 0, 0.5, 0.9].flatMap(H => Bs.map(Bp => [H, Bp, Bg])), deep = ([H, Bp, Bg], m) => buriedU(m, H, Bp, Bg) / (soilHeat(H, Bp, Bg) / TAU) - 1, part = ([H, Bp, Bg], m) => half(m, H, Bp, Bg) / (soilHeat(H, Bp, Bg) / (TAU - 2 * Math.acos(H))) - 1;
  near('Morud & Simonsen, buried', under(Infinity), (...a) => deep(a, 'ms'), 0.02); near('Ovuworie, buried, film on the seabed', [...under(20), ...under(5)], (...a) => deep(a, 'ov'), 0.015);
  near('Carslaw & Jaeger, three radii down', Bs.flatMap(Bp => [[3, Bp, 20], [3, Bp, 5]]), (...a) => deep(a, 'cj'), 0.03); near('OTC 23033 is Ovuworie at the depth that just covers it', Bs.flatMap(Bp => [[1, Bp, 20], [1, Bp, 5]]), (H, Bp, Bg) => half('otc', 0, Bp, Bg) / buriedU('ov', H, Bp, Bg) - 1, 1e-4); near('  and against the true answer, all but covered', Bs.map(Bp => [0.99, Bp, 20]), (...a) => part(a, 'otc'), 0.15);
  { // equation 12 of Morud & Simonsen, summed: what its equation 16 is the closed form of
    const sum = (H, Bi) => { const b = Math.acos(H), C1 = Math.sqrt(1 - H * H), C2 = H + C1 / (b * Bi), n = 20000, dh = (Math.PI - b) / n; let s = 0; for (let i = 0; i < n; i++) s += dh / (C2 - Math.cos(b + (i + 0.5) * dh)); return C1 / b / (Math.PI - b) * s; };
    near('Morud & Simonsen, half buried, against its own integral', cut(Infinity), (H, Bp) => half('ms', H, Bp, Infinity) / sum(H, Bp) - 1, 1e-6); }
  near('Morud & Simonsen, half buried', cut(Infinity), (...a) => part(a, 'ms'), 0.1); near('Ovuworie, half buried, film on the seabed', [...cut(20), ...cut(5)], (...a) => part(a, 'ov'), 0.1); near('Ovuworie without a film is Morud & Simonsen', cut(Infinity), (H, Bp) => half('ov', H, Bp, 1e12) / half('ms', H, Bp, Infinity) - 1, 1e-6);
  { const De = 0.1, R = De / 2, at = (m, a, H) => outside(m, a, H * R, De, 0.7, 0.05, 400); for (const [m, name] of METHODS.slice(1)) { const a = at(m, 'part', -0.9989), b = at(m, 'out', -1); yes(`${name}: lifted out of the seabed without a jump`, Math.abs(a + 0.05 - b - 0.05) / (b + 0.05) < 0.02, `${a.toFixed(4)} and ${b.toFixed(4)} K.m/W`); } }
  head('sea: the engine, a cable whose sheath is thick copper so that the metal is at one temperature');
  const cab = { id: 'a', U: 132, con: { mat: 'cu', area: 630, shape: 'stranded', d: 30.3 }, cs: { t: 1.5 }, ins: { mat: 'xlpe', t: 15.5 }, is: { t: 1.3 }, sh: { type: 'cu', t: 12 }, jk: { mat: 'pe', t: 4 } }, k = 1 / 0.7, water = 0.5, De = new Section({ cables: [cab], circuits: [circ({ form: 'custom', pos: [{ x: 0, d: 1, ph: 0 }] })] }).C.P[0].De;
  for (const H of [5, 1.5, 1, 0.95, 0.5, 0, -0.5, -0.95, -1, -3]) {
    const S = new Section({ cables: [cab], circuits: [circ({ form: 'custom', pos: [{ x: 0, d: H * De / 2, ph: 0 }], load: { mode: 'cur', I: 900 } })], scene: { type: 'subsea', tSea: 10, rhoSea: 0.7, water } }); S.steady([false], [900]); const r = S.report().cables[0], j = S.C.P[0].L.outer.find(z => z.key === 'jk'), Uw = TAU / (Math.PI * De * j.rho * Math.log(j.r1 / j.r0)), Bp = Uw * De / 2 / k, out = De / (1 / Uw + 1 / waterFilm(De, water, r.Tj - 10));
    const Q = H <= -1 ? Math.PI * out : soilHeat(H === 1 ? 1.0005 : H, Bp) * k + (H < 1 ? Math.acos(H) * out : 0); ok(`sheath over the sea, ${H >= 1 ? 'buried' : H <= -1 ? 'in the water' : 'half buried'}, H/R ${H}`, r.Ts - 10, (r.Wc + r.Ws + r.Wd) / Q, 0.025, 'K');
  }
  head('sea: ratings beside the formulas, one HVDC cable');
  const one = d => run({ cables: [CDC], circuits: [circ({ form: 'custom', pos: [{ x: 0, d, ph: 0 }] })], scene: { type: 'subsea', tSea: 10, rhoSea: 0.7 } }), Dc = one(1).rep.cables[0].De, seen = [];
  for (const [n, d, tol] of [['1 m down', 1, 0.005], ['half buried', 0, 0.03], ['on the seabed', -Dc / 2, 0.005]]) { const o = one(d), I = o.rep.circuits[0].I; seen.push(I); for (const q of o.sea) if (q.by === 'iec' && d < 1) yes(`${n}: IEC 60287 gives none, and says why`, !q.ok && /no formula/.test(q.why)); else ok(`${n}: ${q.name}`, I, q.circuits[0].I, tol, 'A'); }
  yes('the less seabed round it, the more it carries', seen[0] < seen[1] && seen[1] < seen[2], seen.map(v => v.toFixed(0)).join(' ')); { const [a, b] = [-0.9989, -1.0011].map(H => one(H * Dc / 2).rep.circuits[0].I); ok('and no jump as it leaves the seabed', a, b, 5e-3, 'A'); }
}

if (on('seamesh')) {
  head('seamesh: 60 random scenes half in the seabed'); let seed = 4217, n = 0, thrown = 0, skipped = 0, more = ''; const rnd = (a = 1, b = 0) => { seed = (seed * 48271) % 2147483647; return b + (a - b) * seed / 2147483647; }, pick = l => l[Math.floor(rnd(l.length))], cabs = [C132, { ...C33, id: 'b' }, { ...C33T, id: 'c' }, { ...CDC, id: 'd' }], t0 = Date.now();
  for (let i = 0; n < 60 && i < 900; i++) {
    const circuits = Array.from({ length: 1 + Math.floor(rnd(3)) }, (_, j) => circ({ id: '' + (j + 1), cable: pick(['a', 'b', 'c', 'd']), form: pick(['flat', 'touch', 'vert', 'tre', 'tres']), s: rnd(400, 120), x: rnd(3, -3), d: rnd() < 0.8 ? rnd(0.12, -0.12) : rnd(1, -1), load: { mode: 'cur', I: 300 } })), parts = [];
    for (let j = Math.floor(rnd(3)); j > 0; j--) parts.push(pick([() => ({ type: 'duct', id: 'p' + j, x: rnd(3, -3), d: rnd(0.12, -0.12), di: 150, do: 160, mat: pick(['pvc', 'steel']), fill: pick(['air', 'water']) }), () => ({ type: 'heat', id: 'p' + j, x: rnd(3, -3), d: rnd(0.4, -0.4), dia: rnd(500, 60), ins: rnd() < 0.5 ? 40 : 0 }), () => ({ type: 'ecc', id: 'p' + j, x: rnd(3, -3), d: rnd(0.01, -0.01) }), () => ({ type: 'fill', id: 'p' + j, x: rnd(3, -3), d: 0.5, w: 1, h: 0.3, rho: 0.7 })])());
    const doc = fillDoc({ cables: cabs, circuits, parts, scene: { type: 'subsea' }, mesh: { q: 'coarse' } }); if (check(doc).some(f => f.sev === 'e')) { skipped++; continue; } n++;
    try { const C = compile(doc), F = new Fem(makeMesh(C.geo, C.opt)), y = e => [0, 1, 2].map(j => F.X[2 * F.T[6 * e + j] + 1]), have = new Set(F.r); for (let e = 0; e < F.nt; e++) { if (!(F.area[e] > 0)) throw Error('an element of no area'); if (C.regs[F.r[e]].soil && Math.max(...y(e)) > 1e-6) throw Error('soil above the seabed'); if (F.r[e] === C.rAir && Math.min(...y(e)) < -1e-6) throw Error('water below it'); } const lost = C.regs.find((r, j) => r.obj && !have.has(j)); if (lost) throw Error('nothing meshed in ' + lost.name); } catch (e) { thrown++; more ||= e.message; }
  }
  yes(`${n} scenes meshed, ${skipped} turned away by the checks`, n === 60 && !thrown, `${thrown} failed ${more}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

for (const part of [1, 2, 3, 4]) if (on('mesh') || on('mesh' + part)) {
  head(`mesh: 125 random scenes, set ${part} of 4`); let seed = 7919 * part, n = 0, thrown = 0, skipped = 0, worst = 90, area = 0, slow = 0, bad1 = ''; const rnd = (a = 1, b = 0) => { seed = (seed * 48271) % 2147483647; return b + (a - b) * seed / 2147483647; }, t0 = Date.now(), pick = l => l[Math.floor(rnd(l.length))], cabs = [C132, { ...C33, id: 'b' }, { ...C33T, id: 'c' }, { id: 'd', cores: 4, U: 0.6, con: { mat: 'al', area: 150, shape: 'sector' }, cs: { t: 0 }, ins: { mat: 'xlpe', t: 1.4 }, is: { t: 0 }, sh: { type: 'none' }, lay: { sep: false }, jk: { mat: 'pvc', t: 2.2 } }];
  for (let i = 0; n < 125 && i < 1000; i++) {
    const nc = 1 + Math.floor(rnd(4)), type = pick(['buried', 'buried', 'buried', 'air', 'subsea', 'tunnel']), circuits = Array.from({ length: nc }, (_, j) => { const cable = pick(['a', 'b', 'c', 'd']); return circ({ id: '' + (j + 1), cable, form: cable === 'a' || cable === 'b' ? pick(['flat', 'touch', 'vert', 'tre', 'tres']) : 'flat', s: rnd(400, 90), x: rnd(3, -3), d: type === 'air' ? -rnd(2, 0.5) : type === 'tunnel' ? rnd(3.6, 2.4) : rnd(2.4, 0.3), np: rnd() < 0.15 ? 2 : 1, load: { mode: 'cur', I: 300 } }); }), parts = [];
    if (type === 'buried' || type === 'subsea') for (let j = Math.floor(rnd(4)); j > 0; j--) parts.push(pick([() => ({ type: 'duct', id: 'p' + j, x: rnd(3, -3), d: rnd(2.5, 0.3), di: 150, do: 160, mat: pick(['pvc', 'steel']), fill: pick(['air', 'water', 'grout']) }), () => ({ type: 'heat', id: 'p' + j, x: rnd(3, -3), d: rnd(2.5, 0.6), dia: rnd(500, 60), ins: rnd() < 0.5 ? 40 : 0 }), () => ({ type: 'fill', id: 'p' + j, x: rnd(3, -3), d: rnd(1.4, 1), w: rnd(1.6, 0.4), h: rnd(1.2, 0.4), rho: 0.7 }), () => ({ type: 'plate', id: 'p' + j, shape: pick(['plate', 'channel', 'box']), x: rnd(3, -3), d: rnd(1.6, 0.6), w: rnd(1, 0.4), h: rnd(0.6, 0.3), t: rnd(8, 3) }), () => ({ type: 'bank', id: 'p' + j, x: rnd(3, -3), d: rnd(1.6, 1), rows: 1 + Math.floor(rnd(3)), cols: 1 + Math.floor(rnd(3)) }), () => ({ type: 'ecc', id: 'p' + j, x: rnd(3, -3), d: rnd(2, 0.3) }), () => ({ type: 'trough', id: 'p' + j, x: rnd(3, -3), d: rnd(0.6, 0.3), w: rnd(1, 0.4), h: 0.3, fill: pick(['air', 'sand']) })])());
    const doc = fillDoc({ cables: cabs, circuits, parts, scene: { type, layers: rnd() < 0.3 ? [{ d: rnd(1.2, 0.2), rho: 1.5 }] : [], tun: { w: 3, h: 2.5, d: 3, shape: pick(['circ', 'rect']) } }, mesh: { q: 'coarse' } });
    if (check(doc).some(f => f.sev === 'e')) { skipped++; continue; } n++;
    try { const t1 = Date.now(), C = compile(doc), M = makeMesh(C.geo, C.opt), F = new Fem(M); slow = Math.max(slow, Date.now() - t1); let A = 0, m = 90; const cabR = new Set(C.regs.map((r, j) => r.obj === 'cable' ? j : -1)); for (let e = 0; e < F.nt; e++) { A += F.area[e]; if (!(F.area[e] > 0)) throw Error('an element of no area'); if (!cabR.has(F.r[e])) { const v = [0, 1, 2].map(j => [F.X[2 * F.T[6 * e + j]], F.X[2 * F.T[6 * e + j] + 1]]); for (let j = 0; j < 3; j++) { const [a, b, c] = [v[j], v[(j + 1) % 3], v[(j + 2) % 3]], q = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), (b[0] - a[0]) * (c[0] - a[0]) + (b[1] - a[1]) * (c[1] - a[1]))) * 180 / Math.PI; m = Math.min(m, q); } } } if (m < worst) { worst = m; bad1 = JSON.stringify({ circuits, parts, scene: doc.scene.type, l: doc.scene.layers }); } if (new Set(F.r).size < C.regs.length) { const miss = C.regs.filter((r, j) => !F.r.includes(j) && r.obj === 'cable'); if (miss.length) throw Error('lost region ' + miss[0].name); } area += A; } catch (e) { thrown++; if (thrown < 6) { console.log('   ', e.message, JSON.stringify({ circuits, parts, scene: doc.scene.type, l: doc.scene.layers, tun: doc.scene.tun.shape }).slice(0, process.env.SHOW ? 9999 : 700)); } }
  }
  yes(`${n} scenes meshed, ${skipped} turned away by the checks`, thrown === 0, thrown + ' failed'); console.log(`       smallest angle outside the cables ${worst.toFixed(2)} degrees, slowest ${slow} ms, ${((Date.now() - t0) / 1000).toFixed(0)} s in all`); if (process.env.SHOW) console.log(bad1);
}

if (on('support')) {
  head('support: rungs, brackets and arms, against sources on their surface'); const MU0 = 4e-7 * Math.PI, w = TAU * 50, rho = 13.8e-8;
  for (const t of [1, 2, 6, 12]) { const a = sheetMu(200, rho, t / 1000, 50), b = slab(200, rho, t / 1000, 50); ok(`permeability of a ${t} mm sheet`, a[0], b[0], 2e-3); ok('and its lossy part', a[1], b[1], 2e-3); }
  const flat0 = n => Array.from({ length: n }, () => [0, 0]);
  for (const [n, L, b, d, t, mu, Hf] of [['a rung', 0.5, 0.041, 0.021, 0.002, 200, () => 800], ['a rung under a flat circuit', 0.7, 0.041, 0.021, 0.002, 200, u => 900 * Math.cos(3 * Math.PI * u)], ['a cross-arm', 2, 0.075, 0.075, 0.00625, 200, () => 200], ['a cross-arm of better steel', 2, 0.1, 0.1, 0.0083, 800, u => 300 * Math.sin(TAU * u)]]) {
    const N = 100, Hx = Array.from({ length: N }, (_, i) => [Hf((i + 0.5) / N), 0]), A = (b + 2 * d) * t, a = 0.3 * (b + d), sum = l => l.reduce((p, q) => p + q, 0) * L / N, got = sum(member({ L, b, t, A, a, mu, rho, f: 50, Hx, By: flat0(N) })), want = sum(bar({ L, a, A, m: slab(mu, rho, t, 50), w, H0: Hx })); ok(`${n}, magnetised along it`, got, want, 0.03, 'W'); }
  for (const [b, t, r] of [[0.041, 0.002, 2.84e-8], [0.041, 0.002, 13.8e-8], [0.075, 0.006, 2.84e-8], [0.2, 0.01, 2.84e-8], [0.4, 0.033, 2.84e-8]]) { const B = 1e-3, got = member({ L: 1, b, t, A: 2 * b * t, a: b / 3, mu: 1, rho: r, f: 50, Hx: flat0(60), By: Array.from({ length: 60 }, () => [B, 0]) })[0]; ok(`eddy currents in a flat side of ${b * 1000} mm`, got, strip({ b, s: t / r, w, B }), 0.02, 'W/m'); }

  head('support: what stands beside the cables'); const up = (sup, mount, n = 'flat1', I = 0, o = {}) => ({ ...FEM[n], circuits: FEM[n].circuits.map(c => ({ ...c, d: -1, ...(I ? { load: { mode: 'cur', I } } : {}), ...o })), scene: { type: 'air', tAir: 35, mount, sup } });
  // worked out before there were supports: glass fibre and a wall have to leave these as they were
  for (const [n, m, I] of [['flat1', 'free', 1284.699278640465], ['flat1', 'wall', 1219.244518937167], ['tre2', 'free', 1029.867472356648], ['tre2', 'wall', 973.6599943190016]]) ok(`${n}, ${m}, with no metal`, run(up({ mat: 'grp' }, m, n)).rep.circuits[0].I, I, 1e-9, 'A');
  { // the rails as two strips in a loop: the flux of the cables between them, over their resistance and inductance
    const I = 1000, h = 0.05, t = 0.002, S = new Section(up({ mat: 'al', h: h * 1000, t: t * 1000 }, 'free', 'flat1', I)); S.steady([false], [I]); const o = S.report(), P = S.C.P, X = S.C.sup.parts.map(p => p.x), y = -S.C.sup.parts[0].d, got = o.parts.filter(p => p.id === 'sup');
    const at = x => P.reduce((s, k, i) => { const g = -MU0 / TAU * Math.log(Math.hypot(x - k.x, y + k.d)) * I, q = TAU * i / 3; return [s[0] + g * Math.cos(q), s[1] - g * Math.sin(q)]; }, [0, 0]), a = at(X[0]), b = at(X[1]), T = got[0].T, R = 2.84e-8 * (1 + 4.03e-3 * (T - 20)) / (h * t), Lp = MU0 / Math.PI * Math.log((X[1] - X[0]) / (0.2235 * (h + t)));
    ok('current round the rails of a ladder', got[0].I, w * Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.hypot(2 * R, w * Lp), 0.03, 'A'); ok('and back in the other rail', got[1].I, got[0].I, 0.02, 'A'); }
  { const o = run(up({ mat: 'grp' }, 'pole', 'flat1', 1000)), F = new Field(o), P = o.rep.cables.map((_, i) => compile(fillDoc(up({}, 'pole'))).P[i]); let low = Infinity, hi = 0; for (const [x, y] of [[0, -4], [3, -2], [-6, 0], [10, -8]]) { let r = [0, 0], j = [0, 0]; P.forEach((k, i) => { const dx = x - k.x, dy = y + k.d, g = 2e-7 * 1000 / (dx * dx + dy * dy), q = TAU * i / 3; r = [r[0] - g * dy * Math.cos(q), r[1] + g * dx * Math.cos(q)]; j = [j[0] - g * dy * Math.sin(q), j[1] + g * dx * Math.sin(q)]; }); const e = F.far(x, y) / Math.hypot(...r, ...j); low = Math.min(low, e); hi = Math.max(hi, e); } yes('the field metres away is that of the three currents, within 3%', low > 0.97 && hi < 1.03, `${low.toFixed(3)} to ${hi.toFixed(3)}`); }
  { const I = (mount, mat, n, o) => run(up({ mat }, mount, n, 0, o)).rep.circuits[0].I, f = I('free', 'grp'), t = I('tray', 'grp'); yes('a tray with no openings carries less than a ladder, steel the least', t < f && I('tray', 'steel') < t && I('tray', 'ss') < t); const D = m => { const q = { cables: [CDC], circuits: [circ({ form: 'flat', s: 400, d: -1, load: { mode: 'cur', I: 1500 } })], scene: { type: 'air', mount: m, sup: { mat: 'steel' } } }; return run(q).support.W; }; yes('a steady current warms no support', D('tray') === 0 && D('free') === 0 && D('pole') === 0); }

  head('support: 60 random layouts, each on a support of its own'); let seed = 9173, n = 0, thrown = 0, skipped = 0, bare = 0, more = ''; const rnd = (a = 1, b = 0) => { seed = (seed * 48271) % 2147483647; return b + (a - b) * seed / 2147483647; }, pick = l => l[Math.floor(rnd(l.length))], cabs = [C132, { ...C33, id: 'b' }, { ...C33T, id: 'c' }, { ...CDC, id: 'd' }], t0 = Date.now();
  for (let i = 0; n < 60 && i < 600; i++) {
    const circuits = Array.from({ length: 1 + Math.floor(rnd(4)) }, (_, j) => circ({ id: '' + (j + 1), cable: pick(['a', 'b', 'c', 'd']), form: pick(['flat', 'touch', 'vert', 'tre', 'tres']), s: rnd(500, 100), x: rnd(1.5, -1.5), d: -rnd(3, 0.4), load: { mode: 'cur', I: 300 } })), parts = []; for (let j = Math.floor(rnd(3)); j > 0; j--) parts.push(pick([() => ({ type: 'duct', id: 'p' + j, x: rnd(1.5, -1.5), d: -rnd(3, 0.4), di: 150, do: 160, mat: 'pvc', fill: 'air' }), () => ({ type: 'plate', id: 'p' + j, shape: 'plate', x: rnd(1.5, -1.5), d: -rnd(3, 0.4), w: rnd(0.8, 0.2), t: 4, ang: rnd(180) }), () => ({ type: 'ecc', id: 'p' + j, x: rnd(1.5, -1.5), d: -rnd(3, 0.4) })])());
    const doc = fillDoc({ cables: cabs, circuits, parts, scene: { type: 'air', mount: MOUNTS[n % 7], sup: { mat: MATS[1 + n % 3], t: rnd(6, 0.8), h: rnd(200, 25), arm: rnd(120, 40) } }, mesh: { q: 'coarse' } }); if (check(doc).some(f => f.sev === 'e')) { skipped++; continue; } n++;
    try { const C = compile(doc), F = new Fem(makeMesh(C.geo, C.opt)), have = new Set(F.r); if (C.sup.shut) bare++; for (let e = 0; e < F.nt; e++) if (!(F.area[e] > 0)) throw Error('an element of no area'); const lost = C.regs.find((r, j) => r.obj && !have.has(j)); if (lost) throw Error('nothing meshed in ' + lost.name); if (n % 5 === 0) { const o = run(doc); if (!(o.support.W >= 0) || !o.support.parts.every(p => Number.isFinite(p.T))) throw Error('no figure for ' + doc.scene.mount); } } catch (e) { thrown++; more ||= e.message; }
  }
  yes(`${n} layouts meshed, ${skipped} turned away by the checks`, n === 60 && !thrown, `${thrown} failed ${more}, ${bare} with no room for the metal, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

if (on('edge')) {
  head('edge'); const flat = (I, c = {}, sc = {}, st = {}) => ({ cables: [{ ...C132, ...c }], circuits: [circ({ form: 'flat', s: 250, load: I ? { mode: 'cur', I } : { mode: 'amp' } })], scene: sc, study: st }), why = d => { try { const o = run(d); return o.rep.circuits[0]; } catch (e) { return e; } };
  const seen = [500, 1000, 1500, 1800].map(I => why(flat(I))); yes('a high current still settles, hotter each time', seen.every((c, i) => c.Tc > (i ? seen[i - 1].Tc : 20)), seen.map(c => c.Tc?.toFixed(1)).join(' '));
  { const S = new Section(flat(1800)); S.steady([false], [1800]); S.steady([false], S.I); const r = S.report().cables.reduce((a, b) => b.Tc > a.Tc ? b : a); const again = new Section(flat(1800)); again.steady([false], [1800], { tol: 1e-5 }); ok('the long step lands where the short ones do', r.Tc, Math.max(...again.report().cables.map(k => k.Tc)), 5e-4, '°C'); }
  for (const I of [2300, 3000, 20000]) { const e = why(flat(I)); yes(`${I} A is refused in words, with no figures`, e.plain && /cannot settle at/.test(e.message), e.message || 'ran'); }
  for (const [n, d] of [['soil hotter than the limit', flat(0, { lim: { c: 30 } }, { tSoil: 35 })], ['jacket limit at the soil temperature', flat(0, { lim: { s: 20 } }, { tSoil: 20 })]]) { const c = why(d); yes(n + ': it carries nothing, and the run goes on', c.I === 0 && c.stuck && Number.isFinite(c.Tc), c.message || c.Tc.toFixed(1)); }
  { const e = why(flat(0, { U: 800, ins: { ...C132.ins, tan: 0.2, eps: 20 } })); yes('dielectric loss alone past 600 °C is refused in words', e.plain, e.message); }
  { const two = { cables: [C132, { ...C132, id: 'b', lim: { c: 25 } }], circuits: [circ({ x: -1 }), circ({ id: '2', cable: 'b', x: 1 })], scene: { tSoil: 24 } }, o = run(two).rep.circuits; yes('beside one that can carry nothing, the other keeps its rating', o[0].I > 500 && o[1].I === 0, o.map(c => c.I.toFixed(0)).join(' ')); }
  { const h = 0.36, c = 0.05, at = top => iec({ cables: [C132], circuits: [circ({ form: 'touch', d: top + c + h / 2 + 0.14 })], parts: [{ type: 'trough', id: 't', x: 0, d: top + c + h / 2, w: 0.55, h, wall: 0.05, cover: c }] }).circuits[0].I, I = [0, 0.04, 0.06, 0.3, 2].map(at); yes('the formula gives a trough no more current for being deeper', I.every((v, i) => !i || v <= I[i - 1] + 0.01), I.map(v => v.toFixed(1)).join(' ')); }
  { const pipe = mat => iec({ cables: [C132], circuits: [circ({ form: 'custom', pos: [-0.6, 0, 0.6].map((x, i) => ({ x, d: 1, ph: i })) })], parts: [-0.6, 0, 0.6].map((x, i) => ({ type: 'duct', id: 'p' + i, x, d: 1, di: 300, do: 320, mat })) }), r = d => { const k = d.cables[1]; return k.ys + k.yp ? k.Rac / k.Rdc - 1 : 0; }, o = pipe('steel'), k = o.cables[1]; ok('a steel pipe round one phase leaves its skin effect alone', r(o), k.ys + k.yp, 1e-6); }
  const said = d => check(fillDoc(d)).filter(f => f.sev === 'e').map(f => f.msg);
  { const m = said(flat(0, { con: { mat: 'cu', area: 630, shape: 'hollow', di: 45, d: 20 } })); yes('a duct wider than its conductor is one finding', m.length === 1 && /as wide as the conductor/.test(m[0]), m.join(' | ')); }
  yes('a fault that ends colder than it starts is a finding', /hotter than it starts/.test(said(flat(0, {}, {}, { kind: 'sc', ti: 250, tf: 50, tsc: 1 })).join())); yes('and the usual fault is not', !said(flat(0, {}, {}, { kind: 'sc', tsc: 1 })).length);
}

if (on('balance')) {
  head('balance'); for (const [n, mount] of [['ladder', 'free'], ['tray', 'tray']]) FEM[n] = { ...FEM.flat1, circuits: [circ({ form: 'flat', s: 250, d: -1 })], scene: { type: 'air', mount, sup: { mat: 'steel' } } };
  for (const n of ['mixed', 'steam', 'plate', 'three', 'film', 'ducts', 'ladder', 'tray']) { const S = new Section(FEM[n]); S.steady(FEM[n].circuits.map(c => c.load.mode === 'amp'), FEM[n].circuits.map(c => c.load.I || 600)); const rep = S.report(), { th, F } = S, amb = S.C.amb; let out = 0; const u = i => S.Tf[i] - amb;
    // heat through a rectangle round everything, from the equation's own residual: sum of nodal reactions
    const A = new Float64Array(F.n), kOf = e => S.kOf(e), gen = new Float64Array(F.n); for (const e of th.els) { const an = th.anis.get(e), k = an ? 1 : kOf(e); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) A[F.T[6 * e + i]] += (an ? an[6 * i + j] : k * F.K[36 * e + 6 * i + j]) * u(F.T[6 * e + j]); } S.C.doms.forEach((d, i) => { for (const e of d.els) for (let j = 0; j < 6; j++) gen[F.T[6 * e + j]] += S.loss[i] / d.area * F.b[6 * e + j]; }); const total = A.reduce((s, v) => s + v, 0); for (const i of th.fixed.keys()) out -= A[i]; for (const f of th.films) for (const i of f.edges) { const [a, b, c] = th.nodes(i), L = th.len(i) * f.h; if (f.cav === undefined) out += L * (u(a) / 6 + u(b) / 6 + 4 * u(c) / 6 - (f.rise || 0)); else out += L * 0; } for (const i of th.far?.edges || []) { const [a, b, c] = th.nodes(i); out += th.len(i) * kOf(F.edge.el[i]) / th.far.R * (u(a) / 6 + u(b) / 6 + 4 * u(c) / 6); } void total; const held = n === 'steam'; ok(`${n}: heat out against heat made`, out, rep.gen, held ? 0.2 : 1e-3, 'W/m'); }
  const I = d => run({ ...FEM.flat1, circuits: [circ({ form: 'flat', s: 250, d })] }).rep.circuits[0].I; yes('deeper carries less, always', [0.6, 0.8, 1, 1.4, 2].map(I).every((v, i, a) => !i || v < a[i - 1]));
  const J = x => run({ ...FEM.flat1, circuits: [circ({ form: 'flat', s: 250, x })] }).rep.circuits[0].I; ok('moving the whole layout sideways changes nothing', J(3.217), J(0), 2e-4, 'A');
}
console.log(`\n${done - bad} of ${done} passed`); process.exit(bad ? 1 : 0);
