// node substation-designer/_audit/fans.mjs (no server or browser needed, a few seconds)
// Every fan the tool draws, on every piece that has one, at every size: the blades stay inside
// their shroud and strike nothing as they turn, fans on one bank do not overlap, and a fan, its
// shroud and its guard stand clear of the rest of the piece.
import assert from 'node:assert/strict';
import { DEFS, resolveParams } from '../builder/js/library.js';
import { classOf } from '../builder/js/classes.js';
import { shroudR } from '../builder/js/parts/cooling.js';
import { insProfile } from '../builder/js/geo.js';

const c = classOf(132);
function make(type, P0) {
  const d = DEFS[type], P = resolveParams(d, P0, c);
  return { P, prims: d.build(P, { c }).prims.filter(q => !q.only2d && !q.planOnly) };
}
const span = (p, a, len, r) => [0, 1, 2].map(i => { const e = p[i] + a[i] * len, s = r * Math.sqrt(Math.max(0, 1 - a[i] * a[i])); return [Math.min(p[i], e) - s, Math.max(p[i], e) + s]; });
const Z = [0, 0, 1];
// The box round a primitive, [[x0, x1], [y0, y1], [z0, z1]]
const boxes = new WeakMap();
const boxOf = q => boxes.get(q) || (boxes.set(q, box(q)), boxes.get(q));
function box(q) {
  if (q.k === 'box') { const co = Math.abs(Math.cos(q.yaw || 0)), si = Math.abs(Math.sin(q.yaw || 0)), h = [(q.s[0] * co + q.s[1] * si) / 2, (q.s[0] * si + q.s[1] * co) / 2, q.s[2] / 2]; return q.c.map((v, i) => [v - h[i], v + h[i]]); }
  if (q.k === 'cyl' || q.k === 'ins') return span(q.p, q.a, q.len, Math.max(q.r, q.r2 || 0) * (q.tp ? q.tp[0] : 1));
  if (q.k === 'ring') return span(q.c.map((v, i) => v - (q.a || Z)[i] * q.r), q.a || Z, 2 * q.r, q.R + q.r);
  if (q.k === 'sph') return q.c.map(v => [v - q.r, v + q.r]);
  if (q.k === 'rev') { const zs = q.prof.map(v => v[0]), z0 = Math.min(...zs); return span(q.p.map((v, i) => v + q.a[i] * z0), q.a, Math.max(...zs) - z0, Math.max(...q.prof.map(v => v[1]))); }
  if (q.k === 'rotor') return span(q.c.map((v, i) => v - q.a[i] * q.w / 2), q.a, q.w, q.r);
  if (q.k === 'tube') return [0, 1, 2].map(i => [Math.min(...q.pts.map(p => p[i])) - q.r, Math.max(...q.pts.map(p => p[i])) + q.r]);
  if (q.k === 'lat') return [0, 1, 2].map(i => [Math.min(q.p[i], q.q[i]) - q.w / 2, Math.max(q.p[i], q.q[i]) + q.w / 2]);
  if (q.k === 'slab') return [[Math.min(...q.pg.map(v => v[0])), Math.max(...q.pg.map(v => v[0]))], [Math.min(...q.pg.map(v => v[1])), Math.max(...q.pg.map(v => v[1]))], [q.z0, q.z0 + q.h]];
  if (q.k === 'bolts') { const R = q.r * 1.4; return [0, 1, 2].map(i => [Math.min(...q.pts.map(p => p[i])) - R, Math.max(...q.pts.map(p => p[i])) + R]); }
  if (q.k === 'ext') {
    const v = [q.a[1] * q.u[2] - q.a[2] * q.u[1], q.a[2] * q.u[0] - q.a[0] * q.u[2], q.a[0] * q.u[1] - q.a[1] * q.u[0]], at = q.pg.flatMap(([x, y]) => [0, q.len].map(t => q.p.map((c, i) => c + q.u[i] * x + v[i] * y + q.a[i] * t)));
    return [0, 1, 2].map(i => [Math.min(...at.map(p => p[i])), Math.max(...at.map(p => p[i]))]);
  }
  throw new Error('no box for ' + q.k);
}
const parallel = (a, b) => Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) > 0.999;
// How far a primitive's box stands from a fan's axis, and where along the axis it lies
function against(f, q) {
  const k = f.a.findIndex(v => Math.abs(v) > 0.9), b = boxOf(q), s = f.a[k];
  const off = [0, 1, 2].filter(i => i !== k).map(i => Math.max(0, b[i][0] - f.c[i], f.c[i] - b[i][1]));
  const t = b[k].map(v => (v - f.c[k]) * s);
  // (a round part lying along the fan's axis: from its own round, not the box)
  if (['cyl', 'rev', 'ring', 'rotor'].includes(q.k) && parallel(f.a, q.a || Z)) {
    const d = (q.p || q.c).map((v, i) => i === k ? 0 : v - f.c[i]), R = q.k === 'cyl' ? Math.max(q.r, q.r2) : q.k === 'rev' ? Math.max(...q.prof.map(v => v[1])) : q.k === 'ring' ? q.R + q.r : q.r;
    return { r: Math.max(0, Math.hypot(...d) - R), t0: Math.min(...t), t1: Math.max(...t) };
  }
  return { r: Math.hypot(...off), t0: Math.min(...t), t1: Math.max(...t) };
}
// The least radius of a turned part about the fan's own axis between t0 and t1 along it (Infinity: not about that axis)
function boreOf(f, q, t0, t1) {
  if (q.bores) {                                   // a casing's face with a round opening for the fan
    const co = Math.cos(q.yaw || 0), si = Math.sin(q.yaw || 0);
    if (!parallel(f.a, [co, si, 0])) return null;
    const free = q.bores.map(([y, z, r]) => { const d = [q.c[0] - si * y - f.c[0], q.c[1] + co * y - f.c[1], q.c[2] + z - f.c[2]], t = d.reduce((s, v, i) => s + v * f.a[i], 0); return r - Math.hypot(...d.map((v, i) => v - f.a[i] * t)); });
    return Math.max(...free);
  }
  if (!(q.k === 'rev' || (q.k === 'ring' && q.a)) || !parallel(f.a, q.a)) return null;
  const p = q.p || q.c, d = p.map((v, i) => v - f.c[i]), t = d.reduce((s, v, i) => s + v * f.a[i], 0);
  if (Math.hypot(...d.map((v, i) => v - f.a[i] * t)) > 1e-6) return null;
  if (q.k === 'ring') return Math.abs(t) < Math.max(-t0, t1) + q.r ? q.R - q.r : Infinity;
  const same = q.a.reduce((s, v, i) => s + v * f.a[i], 0);
  let r = Infinity;
  for (let i = 0; i + 1 < q.prof.length; i++) for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    const z = t + same * (q.prof[i][0] + (q.prof[i + 1][0] - q.prof[i][0]) * u);
    if (z > t0 && z < t1) r = Math.min(r, q.prof[i][1] + (q.prof[i + 1][1] - q.prof[i][1]) * u);
  }
  return r;
}

let count = 0, builds = 0;
const seen = {};
function check(type, P0, label) {
  const { P, prims } = make(type, P0), fans = prims.filter(q => q.k === 'rotor');
  builds++;
  for (const f of fans) {
    const h = f.w / 2, name = type + ' ' + label + ' fan at ' + f.c.map(v => v.toFixed(2)).join(', ');
    assert.ok(f.rh < f.r && f.n >= 3 && Math.abs(Math.hypot(...f.a) - 1) < 1e-9, name);
    let shroud = false;
    const e = boxOf(f);
    for (const q of prims) {
      const o = boxOf(q);
      if (q === f || o[0][0] > e[0][1] || o[0][1] < e[0][0] || o[1][0] > e[1][1] || o[1][1] < e[1][0] || o[2][0] > e[2][1] || o[2][1] < e[2][0]) continue;
      const bore = boreOf(f, q, -h, h);
      if (bore != null) {
        assert.ok(bore > f.r + 0.005 || bore === Infinity, name + ': the blades strike the ' + q.m + ' ' + q.k + ' round them (' + bore + ' to ' + f.r + ')');
        if (bore < f.r + 0.05) shroud = true;
        continue;
      }
      const b = against(f, q);
      assert.ok(b.r >= f.r || b.t0 >= h - 1e-6 || b.t1 <= -h + 1e-6, name + ': the blades strike a ' + q.m + ' ' + q.k + ' ' + JSON.stringify(q).slice(0, 160));
    }
    assert.ok(shroud, name + ': no shroud round the blades');
    count++;
  }
  // Two fans, and a fan's shroud against what is no part of the cooling (told by its material and place)
  for (let i = 0; i < fans.length; i++) for (let j = 0; j < i; j++) {
    const a = fans[i], b = fans[j], d = b.c.map((v, k) => v - a.c[k]);
    if (!parallel(a.a, b.a) || Math.abs(d.reduce((s, v, k) => s + v * a.a[k], 0)) > 0.4) continue;
    assert.ok(Math.hypot(...d) > shroudR(2 * a.r) + shroudR(2 * b.r) - 0.002, type + ' ' + label + ': two fans overlap');
  }
  return { P, prims, fans };
}

// What stands on the tank must keep out of the box round each fan: everything but the cooling itself
import { coolers } from '../builder/js/parts/cooling.js';
import { txDims, oilGeom } from '../builder/js/parts/power.js';
import { Geo } from '../builder/js/geo.js';
function tank(P0, label) {
  const { P, prims, fans } = check('tx', P0, label), g = new Geo();
  const D = txDims(P);
  coolers(g, D, oilGeom(D));
  // (the cooling's parts stand together in the list, so finding the first finds them all)
  const mine = g.p.filter(q => !q.only2d && !q.planOnly);
  if (!mine.length) return;
  const first = JSON.stringify(mine[0]), at = prims.findIndex(q => q.k === mine[0].k && q.m === mine[0].m && JSON.stringify(q) === first), n = mine.length;
  assert.ok(at >= 0 && JSON.stringify(prims[at + n - 1]) === JSON.stringify(mine[n - 1]), label);
  const rest = prims.filter((q, i) => i < at || i >= at + n);
  // Every part of the cooling that is not joined to the tank: what stands off the bank's fan side
  const off = mine.filter(q => ['fan', 'cab', 'cable', 'rad', 'galv', 'rubber', 'paint'].includes(q.m)).map(q => [q, boxOf(q)]);
  const all = [0, 1, 2].map(i => [Math.min(...off.map(([, b]) => b[i][0])), Math.max(...off.map(([, b]) => b[i][1]))]);
  for (const q of rest) {
    if (q.m === 'conc') continue;                   // the fans' cable goes into the plinth
    const b = boxOf(q);
    if (![0, 1, 2].every(i => b[i][1] > all[i][0] && b[i][0] < all[i][1])) continue;
    for (const [f, a] of off) if ([0, 1, 2].every(i => Math.min(a[i][1], b[i][1]) - Math.max(a[i][0], b[i][0]) > 0.004)) {
      const key = q.m + ' ' + q.k + ' in ' + f.m + ' ' + f.k;
      (seen[key] ||= new Set()).add(label);
    }
  }
  if (label.endsWith('ONAF')) (seen.fans ||= {})[label] = fans.length + ' x ' + (fans[0] ? Math.round(2000 * fans[0].r) : 0);
}
for (const [mva, hv, lv] of [[1, 11, 0.4], [2, 11, 0.4], [3, 33, 11], [5, 33, 11], [10, 33, 11], [16, 66, 11], [20, 66, 11], [30, 66, 33], [40, 132, 33], [60, 132, 33], [100, 132, 66], [160, 220, 66], [250, 275, 132], [360, 330, 132], [500, 400, 220], [750, 500, 220], [1200, 500, 400], [2000, 765, 400]])
  for (const cooling of ['ONAN', 'ONAF', 'OFAF']) for (const x of [{}, { lvTerm: 'cable' }, { lvTerm: 'bush' }, { hvTerm: 'cable' }, { oltc: 'detc' }, ...[0, 1, 2, 3, 4, 5, 6].map(radN => ({ radN }))])
    tank({ mva, hv, lv, cooling, ...x }, mva + ' MVA ' + cooling + (Object.keys(x)[0] ? ' ' + Object.entries(x)[0].join(' ') : ''));
for (const x of [{ L: 2.5 }, { L: 20 }, { W: 0.8 }, { W: 8 }, { H: 0.8 }, { H: 8 }, { lvS: 4 }]) tank({ mva: 60, ...x }, '60 MVA ' + Object.entries(x)[0].join(' '));
for (const L of [6, 9, 12, 15, 18, 24, 30, 40]) for (const W of [4, 6, 8, 10, 14]) for (const H of [3, 4.5]) check('bld', { L, W, H }, L + ' x ' + W + ' x ' + H + ' m');
for (const kva of [20, 60, 100, 200, 350, 500, 1000, 1250, 2000, 2500]) for (const x of [{}, { encl: 'canopy' }, { encl: 'container' }, { encl: 'open' }, { encl: 'open', L: 1.5 }, { encl: 'open', W: 0.8 }, { encl: 'open', H: 1 }, { L: 1.5 }, { L: 14 }, { W: 0.8 }, { W: 4 }, { H: 1 }, { H: 4 }]) check('dg', { kva, ...x }, kva + ' kVA ' + JSON.stringify(x));
const clash = Object.entries(seen).filter(([k]) => k !== 'fans').map(([k, s]) => k + ': ' + [...s].slice(0, 6).join(', '));
assert.deepEqual(clash, [], 'something on the tank stands in the cooling');
if (process.argv.includes('-v')) console.log(seen.fans);
console.log(builds, 'builds,', count, 'fans');
