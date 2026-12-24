/* The control building: what each parameter does in life, in figures (parts.mjs runs it), that nothing
   on it floats, and that a figure walking the yard still gets in by every outside door. */
import { make, solid, box, near, assert } from './lib.mjs';
import { walkGrid, canStand, floorAt } from '../../builder/js/walk.js';

const bld = (P = {}) => make('bld', P);
const all = (p, k, m, f = () => true) => solid(p).filter(q => q.k === k && q.m === m && f(q));
const top = p => box(p.prims.filter(q => q.m === 'bld' && !q.only3d)).hi[2];
// The leaves of the outside doors, the panels of a height, the condensers' fans, the board, the pit
const doors = p => all(p, 'box', 'door', q => Math.min(q.s[0], q.s[1]) === 0.05 && q.s[2] >= 1.6 && Math.abs(q.c[1] + p.P.W / 2) < 0.2);
const cubicles = (p, h) => p.prims.filter(q => q.k === 'box' && q.m === 'cab' && !q.only2d && Math.abs(q.s[2] - h) < 1e-9 && q.s[0] < q.s[1] + 1 && q.s[1] === 0.6);
const fans = p => solid(p).filter(q => q.k === 'rotor' && Math.abs(q.a[1]) === 1).length;
const board = p => solid(p).find(q => q.pic === 'board');
const pit = p => p.prims.find(q => q.only2d && q.m === 'trench');
// What runs down a long wall (s its side): the downpipes, the lightning conductors' copper tails
const down = (p, m) => all(p, m === 'cu' ? 'box' : 'cyl', m, q => m === 'cu' ? q.s[0] === 0.04 && q.s[1] === 0.02 : q.r === 0.05);
const gaps = xs => { const l = [...new Set(xs.map(x => +x.toFixed(3)))].sort((a, b) => a - b); return l.slice(1).map((x, i) => x - l[i]); };

/* As it was: the default stands where it stood, 0.6 m of parapet over a 4.5 m roof on a 0.3 m floor */
{ const p = bld(); near(top(p), 5.1); near(doors(p)[0].c[2] - doors(p)[0].s[2] / 2, 0.3); assert.equal(cubicles(p, 2.2).filter(q => q.s[0] > 0.7).length, 18); assert.equal(fans(p), 2); near(pit(p).s[0], 0.9); assert.deepEqual(p.foot, { x: 12, y: 5 }); }

/* L and W: rooms, then downpipes for the roof, down conductors 15 m apart, joints within 1.5 times the wall's height */
assert.deepEqual([6, 12, 24].map(L => bld({ L }).labels.filter(l => !/Trench|Cable/.test(l.text)).length), [1, 2, 6]);
for (const L of [6, 12, 24, 40, 80, 120]) for (const W of [6, 10, 20]) {
  const p = bld({ L, W }), pipes = down(p, 'paint'), tails = down(p, 'cu');
  assert.ok(pipes.length >= 4 && (pipes.length >= L * W / 75 - 2 || pipes.length >= 2 * Math.floor(L / 12)), `${L} x ${W}: ${pipes.length} downpipes`);
  for (const s of [-1, 1]) {
    const x = tails.filter(q => q.c[1] * s > 0).map(q => q.c[0]), j = all(p, 'box', 'porcg', q => q.s[0] === 0.018 && q.c[1] * s > 0).map(q => q.c[0]);
    assert.ok(x.length >= 2 && Math.max(...gaps(x)) <= 15, `${L} x ${W}: down conductors ${gaps(x)}`);
    assert.ok(Math.max(...gaps([-L / 2, ...j, L / 2])) <= 7.2 + 3.7, `${L} x ${W}: joints ${gaps([-L / 2, ...j, L / 2])}`);
  }
}
/* H: the roof and the parapet; the ladder gets a cage over 6 m */
for (const H of [2.5, 4.5, 8, 20]) near(top(bld({ H })), H + 0.6);
assert.equal(all(bld({ H: 4.5 }), 'ring', 'galv').length, 0); assert.ok(all(bld({ H: 8 }), 'ring', 'galv', q => q.R === 0.35).length >= 6);
// No door is higher than the ceiling
for (const H of [2.5, 3, 4.5]) for (const use of ['control', 'swgr']) for (const d of doors(bld({ H, use }))) assert.ok(d.c[2] + d.s[2] / 2 <= H - 0.2);

/* Floor: the doors rise with it; steps of 170 mm at most; rails and a landing a 1 m leaf clears once it is over 0.45 m */
for (const floor of [0.15, 0.3, 0.45, 0.5, 0.8, 1]) {
  const p = bld({ floor }), y0 = -5, x = p.prims.filter(q => q.m === 'door' && q.k === 'box' && q.s[2] > 2)[0].c[0];
  for (const d of doors(p)) near(d.c[2] - d.s[2] / 2, floor);
  const steps = p.prims.filter(q => q.k === 'box' && q.m === 'conc' && Math.abs(q.c[0] - x) < 0.01 && q.c[1] < y0 && q.s[1] < 2).map(q => q.c[2] + q.s[2] / 2);
  assert.ok(Math.max(...gaps([0.1, ...steps])) <= 0.1701 && Math.abs(Math.max(...steps) - floor) < 1e-6, `floor ${floor}: ${steps}`);
  assert.equal(all(p, 'tube', 'galv', q => q.r === 0.021).length > 0, floor > 0.45);
  if (floor > 0.45) assert.ok(-5 - box(p.prims.filter(q => q.k === 'box' && q.m === 'conc' && Math.abs(q.c[0] - x) < 0.01 && Math.abs(q.c[2] + q.s[2] / 2 - floor) < 1e-6 && q.c[1] < y0)).lo[1] > 1.1);
}

/* Roof: a flat one has a parapet, a pitched one stops the walls at H and rises 5 degrees to a ridge, with a gutter each side */
for (const W of [6, 10, 20]) {
  const p = bld({ roof: 'pitched', W }), sheets = solid(p).filter(q => q.k === 'ext' && q.m === 'roof' && Math.abs(q.a[2]) > 0.05);
  near(top(p), 4.5); assert.ok(sheets.length > 40 && sheets.every(q => Math.abs(q.a[2] + Math.sin(5 * Math.PI / 180)) < 1e-9 || Math.abs(q.a[2] - Math.sin(5 * Math.PI / 180)) < 1e-9));
  near(sheets[0].p[2], 4.5 + 0.104 + W / 2 * Math.tan(5 * Math.PI / 180), 1e-6);
  assert.ok(solid(p).every(q => q.m !== 'steelw' || q.k !== 'cyl' || q.r !== 0.05));
}

/* Name: on the board over the main door, in a size that fits; none for a blank name */
assert.equal(board(bld()).text, 'Control and relay building'); assert.equal(board(bld({ label: 'GI Cibatu' })).text, 'GI Cibatu'); assert.equal(board(bld({ label: ' ' })), undefined);
for (const P of [{}, { L: 3, W: 2, H: 2.5 }, { roof: 'pitched' }, { use: 'swgr' }, { L: 9, W: 4.5, H: 2.5, roof: 'pitched' }, { L: 12, W: 6, H: 2.5, roof: 'pitched' }]) {
  const p = bld(P), b = box([board(p)]);
  assert.ok(b.hi[2] < top(p) && b.lo[0] > -p.P.L / 2 && b.hi[0] < p.P.L / 2 && doors(p).every(d => b.lo[2] > d.c[2] + d.s[2] / 2 || Math.abs(d.c[0] - board(p).c[0]) > (d.s[0] + board(p).s[0]) / 2), JSON.stringify(P));
  near(board(p).s[0] / board(p).s[2], 6);
  assert.ok(down(p, 'paint').every(q => Math.abs(q.p[0] - board(p).c[0]) > board(p).s[0] / 2 + 0.05 || q.p[1] > 0), 'clear of the downpipes');
}

/* Panels: as many as asked, in rows a person can work between, then 0.6 m wide, then closer, until the
   room is full; the trench and the cooling follow */
for (const [n, drawn, w, ac, trench] of [[1, 1, 0.8, 2, 0.6], [7, 7, 0.8, 2, 0.6], [13, 13, 0.8, 2, 0.6], [18, 18, 0.8, 2, 0.6], [20, 20, 0.6, 2, 0.9], [30, 30, 0.6, 3, 0.9], [80, 36, 0.6, 3, 0.9]]) {
  const p = bld({ panels: n }), c = cubicles(p, 2.2).filter(q => Math.abs(q.s[0] - w + 0.02) < 1e-9), rows = gaps(c.map(q => q.c[1]));
  assert.equal(c.length, drawn, `${n} panels`); assert.equal(fans(p), ac); near(pit(p).s[0], trench + 0.3);
  assert.ok(rows.every(g => g >= 0.6 + 1.8 - 1e-6)); assert.ok(Math.min(...c.map(q => q.c[1])) - 0.3 - (-4.75) >= 2.1 - 1e-6, 'a way past to the front wall');
}

/* Use and panel width: a switchroom has relief flaps and high outlets behind its board, one place for
   three panels, and inlets of 1 % of its floor (55 % open) low in the opposite wall */
const flaps = p => all(p, 'box', 'paint', q => q.s[1] === 0.012 && q.c[1] > 5 && q.c[2] > 3), low = p => all(p, 'box', 'steelw', q => q.s[1] === 0.024 && q.c[1] < -5);
assert.equal(flaps(bld()).length + low(bld()).length, 0);
for (const L of [24, 40]) for (const pw of [0.4, 0.6, 0.8, 1.2]) {
  const p = bld({ use: 'swgr', pw, L }), n = p.prims.filter(q => q.k === 'box' && q.m === 'cab' && Math.abs(q.s[2] - 2.3) < 1e-9).length, sg = p.labels.find(l => l.text === 'Switchroom'), hi = all(p, 'box', 'steelw', q => q.s[1] === 0.024 && q.c[1] > 5);
  assert.ok(n * pw <= 2 * (p.P.L / 2 - 0.25 - sg.at[0]) - 1.99 + 1e-6 && (n + 1) * pw > 2 * (p.P.L / 2 - 0.25 - sg.at[0]) - 2.01);
  assert.ok(Math.abs(flaps(p).length + hi.length - Math.max(1, Math.round(n / 3))) <= 1, `${L} m, ${pw} m: ${flaps(p).length} + ${hi.length} for ${n}`);
  assert.ok(flaps(p).every(f => f.c[2] - f.s[2] / 2 > 0.3 + 2.4 && f.c[0] > sg.at[0] - n * pw / 2 - 0.6), 'over the board, in its room');
  const area = 2 * (p.P.L / 2 - 0.25 - sg.at[0]) * 9.5;
  assert.ok(low(p).reduce((s, q) => s + q.s[0] * q.s[2], 0) * 0.55 >= 0.009 * area, `${L} m: inlets`);
  for (const l of low(p)) for (const d of doors(p)) assert.ok(Math.abs(l.c[0] - d.c[0]) > (l.s[0] + d.s[0]) / 2 + 0.3, 'an inlet clear of the doors');
}
/* Rooms: a shell has the main room alone, with its equipment door and a second way out only where it is a switchroom */
assert.equal(bld({ rooms: 'off' }).labels.length, 0); assert.equal(doors(bld({ rooms: 'off' })).length, 2); assert.equal(doors(bld()).length, 5);

/* ---- it holds together, and you can walk in ---- */
const touch = (a, b, t = 0.006) => [0, 1, 2].every(i => a.lo[i] <= b.hi[i] + t && b.lo[i] <= a.hi[i] + t);
const inside = p => {
  const X = p.P.L + 20, Y = p.P.W + 20, by = v => [v[0] + X / 2, v[1] + Y / 2, ...v.slice(2)], st = 0.25;
  const prims = p.prims.map(q => ({ ...q, ...(q.c ? { c: by(q.c) } : {}), ...(q.p ? { p: by(q.p) } : {}), ...(q.pts ? { pts: q.pts.map(by) } : {}) }));
  const G = walkGrid({ site: { W: X, D: Y }, prims, els: {}, items: {} }), seen = new Set(['8,8']), todo = [[8, 8, 0]];
  while (todo.length) {
    const [i, j, z] = todo.pop();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = (i + a) * st, y = (j + b) * st, k = (i + a) + ',' + (j + b);
      if (seen.has(k) || x < 1 || y < 1 || x > X - 1 || y > Y - 1 || !canStand(G, x, y, z)) continue;
      seen.add(k); todo.push([i + a, j + b, floorAt(G, x, y)]);
    }
  }
  return (x, y) => [0, 1, -1].some(a => [0, 1, -1].some(b => seen.has((Math.round((x + X / 2) / st) + a) + ',' + (Math.round((y + Y / 2) / st) + b))));
};
for (const P of [{}, { use: 'swgr' }, { roof: 'pitched' }, { roof: 'pitched', use: 'swgr', floor: 1 }, { floor: 0.15 }, { floor: 0.5 }, { L: 3, W: 2, H: 2.5 }, { L: 9, W: 4.5, H: 2.5, use: 'swgr', roof: 'pitched' }, { L: 40, W: 14, H: 8 }, { panels: 80 }]) {
  const p = bld(P), name = JSON.stringify(P), S = solid(p).filter(q => !(q.m === 'bld' && q.k === 'box')), B = S.map(q => box([q])), seen = new Uint8Array(S.length), q = [0];   // (without the walls' hidden cores)
  assert.ok(B.every(b => [...b.lo, ...b.hi].every(Number.isFinite)), name);
  seen[0] = 1;
  while (q.length) { const i = q.pop(); for (let j = 0; j < B.length; j++) if (!seen[j] && touch(B[i], B[j])) { seen[j] = 1; q.push(j); } }
  const loose = S.filter((_, i) => !seen[i]);
  assert.equal(loose.length, 0, name + ' floating: ' + loose.slice(0, 3).map(v => v.m + ' ' + v.k + ' ' + (v.c || v.p || v.pts[0])).join('; '));
  const at = inside(p);
  for (const d of doors(p)) assert.ok(at(d.c[0], -p.P.W / 2 + 0.9), `${name}: in by the door at ${d.c[0].toFixed(1)}`);
  for (const l of p.labels) if (!/Trench|Cable/.test(l.text)) assert.ok(at(l.at[0], l.at[1]), `${name}: into ${l.text}`);
}
