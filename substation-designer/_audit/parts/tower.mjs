/* The transmission tower: what each parameter does in life, in figures (parts.mjs runs it). */
import { make, solid, box, near, assert, DEFS } from './lib.mjs';
import { latMembers } from '../../builder/js/geo.js';
import { strainLen } from '../../builder/js/parts/structures.js';
import { towerDims } from '../../builder/js/parts/transmission-tower.js';

const T = (P = {}, kv = 132) => make('tower', { kv, ...P }, 132);
const of = (p, k, m) => solid(p).filter(q => q.k === k && (!m || q.m === m));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const end = q => q.p.map((v, i) => v + q.a[i] * q.len);
const strings = p => of(p, 'ins').filter(q => q.n);
const hung = q => q.a[2] < -0.9;
// The body's lattice: the members on the tower's own axis, from the feet up
const body = (p, x = 0, y = 0) => of(p, 'lat').filter(q => Math.abs(q.p[1] - y) < 1e-9 && Math.abs(q.q[1] - y) < 1e-9 && Math.abs(q.q[0] - q.p[0]) < 1e-9).sort((a, b) => a.p[2] - b.p[2]);
const arms = p => of(p, 'lat').filter(q => q.plumb);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* Voltage: more discs, a longer reach, a bigger bundle, a wider base, and the form a line of that class is
   built on. Discs that fill their string: 10 for 132 kV, 15 for 220 and 24 for 400 under tension (OPTCL: 10, 15 and 25) */
assert.deepEqual([33, 66, 132, 400, 500].map(kv => T({}, kv).P.form), ['pole', 'mono', 'dc', 'dc', 'sc']);
assert.deepEqual([132, 220, 330, 400].map(kv => strings(T({}, kv)).find(q => !hung(q)).n), [10, 15, 18, 24]);
assert.equal(strings(T({ duty: 'susp' }))[0].n, 9);
for (const kv of [33, 66, 132, 220, 275, 330, 400, 500]) for (const duty of ['term', 'susp']) for (const mat of ['glass', 'porc']) for (const q of strings(T({ duty, mat }, kv))) {
  const pitch = (q.len - 2 * Math.min(0.06, q.len * 0.06)) / q.n, want = kv > 220 ? 0.17 : 0.146;
  near(pitch, want, 0.004, kv + ' ' + duty); near(2 * q.r, kv > 220 ? 0.28 : 0.255);
}
{ const n = [132, 330, 500].map(kv => of(T({ duty: 'susp', circ: 'l', form: kv === 500 ? 'sc' : 'dc' }, kv), 'ext', 'alu').filter(q => q.len === 0.07).length); assert.deepEqual(n, [3, 6, 12], 'a clamp to each conductor'); }

/* A body stands on four legs: no member joins its feet, the panels grow towards the ground, and every
   section starts where the one below ends, at the same width, in a lighter angle */
for (const kv of [66, 132, 220, 400]) for (const hb of [undefined, 40]) {
  const p = T({ form: 'dc', ...(hb ? { hb } : {}) }, kv), B = body(p), foot = latMembers(B[0]);
  near(B[0].p[2], 0.15);
  for (const F of foot.faces) assert.ok(!F.br.some(([a, b]) => a[2] < 0.2 && b[2] < 0.2), 'nothing between the feet');
  assert.equal(B[0].brs[0], 'k');
  for (let i = 1; i < B.length; i++) { near(B[i].p[2], B[i - 1].q[2]); near(B[i].w, B[i - 1].w2, 0.02); assert.ok(B[i].leg <= B[i - 1].leg); }
  const h = B.filter(q => q.q[2] <= p.P.hb + 1e-9).flatMap(q => q.brs.map((b, i) => [b, q.at[i + 1] - q.at[i]]));
  const x = h.filter(v => v[0] === 'x').map(v => v[1]); for (let i = 1; i < x.length; i++) assert.ok(x[i] < x[i - 1], 'crosses shorten with the width');
  assert.ok(!x.length || h[0][1] > 1.2 * x[0]);
  // A chord of an open panel is held about every 1.7 m
  B[0].brs.forEach((b, i) => { if (b !== 'x') assert.ok((B[0].at[i + 1] - B[0].at[i]) / B[0].red[i] < 2.6); });
  // Each redundant starts on a leg or a diagonal, not in the air: its ends lie in the plane of a face
  for (const [a] of foot.sec) { const z = a[2] - 0.15, w = B[0].w + (B[0].w2 - B[0].w) * z / (B[0].q[2] - 0.15); near(Math.max(Math.abs(a[0]), Math.abs(a[1])), w / 2, 0.01); }
}

/* Height: extensions at the legs' own slope, so the base widens with it; none of it at the standard height */
{ const D = towerDims('dc', 145), a = T(), b = T({ hb: D.hb + 10 }), c = T({ hb: D.hb - 5 });
  near(a.base, D.b0 + 1.2); near(c.base, a.base); assert.ok(b.base > a.base + 1.5);
  const slope = p => (body(p)[0].w - body(p)[0].w2) / (body(p)[0].q[2] - 0.15); near(slope(a), slope(b), 1e-3);
  assert.ok(body(b)[0].leg > body(a)[0].leg); near(b.top - a.top, 10, 1e-6); }

/* Spacing and reach: the crossarms' levels and tips, the root deeper on a longer arm */
{ const a = T({ v: 5, a: 4 }), b = T({ v: 5, a: 6 }), z = T({ v: 5 }).term.c1.map(t => t[2]);
  near(z[1] - z[0], 5); near(z[2] - z[1], 5);
  arms(a).filter(q => q.q[1] > 0).forEach((q, i) => near(q.q[1], 4 * (1 + 0.15 * i)));
  for (let i = 0; i < 4; i++) assert.ok(arms(b)[i].h > arms(a)[i].h);   // (the top pair's root is held to the top of the body)
  for (const q of arms(a)) { const M = latMembers(q); for (const c of M.ends[0]) near(Math.abs(c[1]), q.w / 2, 1e-6, 'the root stands upright against the body'); } }

/* Every string starts on its plate and ends at its clamp, whatever the length: the hardware takes what the discs leave */
for (const kv of [33, 132, 400, 500]) for (const ins of [0.3, 1, 3, 9]) {
  const p = T({ ins, circ: 'l' }, kv), q = strings(p).filter(q => !hung(q));
  for (const t of p.term.c1) assert.ok(q.some(s => dist(end(s), t) < Math.max(0.75, 0.5 * ins)), kv + ' ' + ins);
  for (const s of q) assert.ok(s.len <= ins && s.len > 0.3 * ins);
}
near(dist(T({ circ: 'l' }).term.c1[0], [-0.29, 4, 19.92]), strainLen(145), 0.02);

/* Circuits: the arms stay, the strings come */
{ const two = T(), l = T({ circ: 'l' }), r = T({ circ: 'r' });
  assert.deepEqual([two, l, r].map(p => [p.term.c1.length, p.term.c2.length]), [[3, 3], [3, 0], [0, 3]]);
  assert.equal(strings(two).length, 12); assert.equal(strings(l).length, 6); assert.equal(arms(l).length, 6); }

/* Duty: strings each way with a jumper, or one string hanging; two dampers at a dead end, one a side otherwise */
{ const t = T({ circ: 'l' }), s = T({ circ: 'l', duty: 'susp' }), dampers = p => of(p, 'rev').filter(q => q.sg === 10).length;
  assert.equal(strings(s).length, 3); assert.ok(strings(s).every(hung)); assert.ok(strings(t).every(q => !hung(q)));
  assert.equal(dampers(t), 3 * 2 * 2 + 4); assert.equal(dampers(s), 3 * 2 + 2);
  const P = T({ circ: 'l' }, 400), pilots = strings(P).filter(hung); assert.equal(pilots.length, 3, 'a pilot string to each jumper'); }

/* Line angle: nothing at 0; then the strings turn half the angle each, the base widens to twice at 90
   (CEGB L12: 7.1 m to 14.5 m) and the arms outside the turn reach further by what the strings lean in */
{ const a = T({ hb: 20 }), z = T({ dev: 0, hb: 20 }); assert.ok(same(a.prims, z.prims));
  near(body(T({ dev: 90 }))[0].w / body(T())[0].w, 2.04, 0.02);
  const p = T({ dev: 60 }), q = T({ dev: -60 }), Ls = p.P.ins;
  for (const s of strings(p)) near(s.a[1] / Math.hypot(s.a[0], s.a[1]), 0.5, 1e-6);
  const tip = (p, s) => arms(p).filter(q => Math.sign(q.q[1]) === s).map(q => Math.abs(q.q[1]));
  tip(p, -1).forEach((v, i) => near(v - tip(a, -1)[i], Ls / 2, 1e-6)); tip(p, 1).forEach((v, i) => near(v, tip(a, 1)[i]));
  tip(q, 1).forEach((v, i) => near(v, tip(p, -1)[i]));
  // The leaning string's end stands as far from the body as a straight one's
  p.term.c2.forEach((t, i) => assert.ok(Math.abs(t[1]) >= a.P.a * (1 + 0.15 * i) - 0.03));
  assert.ok(same(T({ duty: 'susp' }).prims, T({ duty: 'susp', dev: 60 }).prims), 'a hanging string takes no turn');
  assert.equal(of(T({ dev: 40 }, 33), 'cyl', 'warn').length, 1, 'a pole is stayed against its turn'); }

/* Earthwires: a point on the peak, or an arm reaching out past the phases each side; tips where the wires land */
for (const kv of [33, 66, 132, 400, 500]) for (const ew of [0, 1, 2]) {
  const p = T({ ew }, kv); assert.equal(p.term.ew.length, ew);
  for (const t of p.term.ew) { near(t[2], p.top, 1e-6); assert.ok(of(p, 'ext', 'galv').some(q => dist(q.p, t) < 0.02), 'the clamp plate is at the tip'); }
  if (ew === 2) assert.ok(Math.abs(p.term.ew[0][1]) > Math.max(...p.term.c1.map(t => Math.abs(t[1]))));
}

/* Insulators: discs, or one rod, slimmer; horns only on discs. Porcelain discs are discs too */
{ const [g, c, r] = ['glass', 'porc', 'poly'].map(mat => T({ mat }, 220)), horns = p => of(p, 'tube', 'galv').filter(q => q.pts.length === 3 && q.r === 0.011).length;
  assert.ok(horns(g) === 24 && horns(c) === 24 && horns(r) === 0);
  assert.ok(strings(c).every(q => q.disc && q.m === 'porc')); assert.ok(strings(r).every(q => q.r < 0.08));
  assert.ok(strings(T({ mat: 'poly', shedPitch: 100 }))[0].n < strings(T({ mat: 'poly', shedPitch: 50 }))[0].n);
  const sp = DEFS.tower.params.find(q => q.k === 'shedPitch'); assert.ok(sp.when({ mat: 'poly' }) && !sp.when({ mat: 'glass' }) && !sp.when({ mat: 'porc' })); }

/* The line drawn on, and back: as long as asked, falling away at the clamp */
{ const far = p => Math.max(...p.prims.filter(q => q.k === 'tube' && q.m === 'cond').map(q => q.pts.at(-1)[0]));
  near(far(T({ span: 30 })) - far(T({ span: 10 })), 20, 1e-6);
  const back = p => Math.min(...p.prims.filter(q => q.k === 'tube' && q.m === 'cond').flatMap(q => q.pts.map(v => v[0]))); near(back(T({ back: 10 })) - back(T({ back: 30 })), 20, 1e-6); }

/* A cable's ends stand on the structure and nothing comes from the substation side */
for (const [kv, form] of [[33, 'pole'], [132, 'sc'], [400, 'sc']]) { const p = T({ form, cable: 'yes' }, kv); assert.equal(p.term.cab.length, 3); assert.equal(p.term.c1.length, 0); assert.ok(p.term.cab.every(c => c[2] < -1)); }

/* A monopole: twelve sided, in sections no longer than 12 m, each lapped over the one below by 1.5 diameters,
   thicker for a higher arm; its arms end where its strings are pinned */
for (const [kv, hb] of [[66, 15], [132, 19], [220, 45]]) {
  const p = T({ form: 'mono', hb }, kv), s = of(p, 'ext', 'galv').filter(q => q.flat && q.a[2] === 1).sort((a, b) => a.p[2] - b.p[2]);
  assert.ok(s.every(q => q.pg.length === 12)); near(s[0].p[2], 0.35); near(s.at(-1).p[2] + s.at(-1).len, p.top, 1e-6);
  for (let i = 1; i < s.length; i++) { const lap = s[i - 1].p[2] + s[i - 1].len - s[i].p[2], d = 2 * Math.hypot(...s[i - 1].pg[0]) * s[i - 1].s2[0]; assert.ok(lap >= 1.45 * d && s[i].len - lap < 12.001); assert.ok(Math.hypot(...s[i].pg[0]) > d / 2); }
}
assert.ok(T({ form: 'mono', hb: 30 }, 66).base > T({ form: 'mono' }, 66).base);

/* Climbing: step bolts from above the guard to the top of the body, 450 mm apart at most */
{ const z = of(T(), 'rev').filter(q => q.sg === 7).map(q => q.p[2]).sort((a, b) => a - b); assert.ok(z[0] > 3.6 && z[0] < 4.5); for (let i = 1; i < z.length; i++) assert.ok(z[i] - z[i - 1] <= 0.45); }

/* It stays whole at the ends of every range, and nothing but the shield wires and the peak stands over the top */
for (const form of ['pole', 'mono', 'dc', 'sc']) for (const P of [{ hb: 6 }, { hb: 80 }, { v: 0.6 }, { v: 20 }, { a: 1 }, { a: 15 }, { kv: 11 }, { kv: 800 }, { dev: 90 }, { dev: -90 }, { span: 0, back: 0 }]) for (const duty of ['term', 'susp']) {
  const p = make('tower', { kv: 132, form, duty, ...P }), s = JSON.stringify(p.prims); assert.ok(!s.includes('null'), form + JSON.stringify(P));
  const b = box(solid(p).filter(q => q.k !== 'lat')); assert.ok(b.hi[2] < p.top + 0.6, form + ' ' + JSON.stringify(P) + ' ' + b.hi[2] + ' ' + p.top);
}
