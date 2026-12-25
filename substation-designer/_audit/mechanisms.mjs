/* Every switch swings through its whole stroke with nothing passing through anything else.

     node substation-designer/_audit/mechanisms.mjs [--kv 132,400] [--only cb,db,vb,pg,kn,es] [--verbose]

   No server or browser. Each disconnector variant (centre break, double break, vertical break,
   pantograph, knee type) and the earthing switch is built at every voltage class, one pole, and posed at 21
   points from closed to open. At each pose every moving part is sampled over its surface (every
   centimetre or so) and each sample is tested against the solid of every part that does not
   move with it, fixed or moving another way; the same is done the other way round. A part that
   is a pin or a bearing through another (its prim carries pin) is a joint, not a clash. An
   integral earthing blade is swung through its own stroke with the main blades open, as its
   interlock requires. Every disconnector that can carry them has its bus-transfer arcing horns on,
   so their passing is checked too. A clash is a sample more than 3 mm inside another part. */

import { DEFS, resolveParams } from '../builder/js/library.js';
import { CLASSES, classOf } from '../builder/js/classes.js';
import { movePrim } from '../builder/js/geo.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; };
const verbose = args.includes('--verbose');
const kvs = opt('--kv', CLASSES.map(c => c.kv).join(',')).split(',').map(Number);
const only = opt('--only', 'cb,db,vb,pg,kn,es').split(',');
const TOL = 0.003, FRAMES = Array.from({ length: 21 }, (_, i) => i / 20);

function make(type, params, kv) {
  const c = classOf(kv), d = DEFS[type], P = resolveParams(d, params, c);
  const ctx = { c, ph: [0], W: c.W, live: [] };
  return d.build(P, ctx).prims;
}
const pose = (prims, f) => prims.filter(q => !q.only2d && !q.planOnly).map(q => q.mv ? Object.assign(movePrim(q, q.mv, q.mv.at, f), { mv: q.mv }) : q);

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => a.map(x => x * s);
const norm = a => { const L = Math.hypot(...a) || 1; return a.map(x => x / L); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const frame = a => { const u = norm(cross(a, Math.abs(a[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])); return [u, cross(a, u)]; };
function cylPts(p, a, len, r0, r1, out, st = 0.01) {
  const [u, v] = frame(a);
  const n = Math.max(2, Math.ceil(len / st)), m = Math.max(8, Math.ceil(2 * Math.PI * Math.max(r0, r1) / st));
  for (let i = 0; i <= n; i++) {
    const r = r0 + (r1 - r0) * i / n, c = add(p, mul(a, len * i / n));
    for (const f of i === 0 || i === n ? [1, 0.66, 0.33] : [1]) for (let j = 0; j < m; j++) {
      const th = 2 * Math.PI * j / m;
      out.push(add(c, add(mul(u, f * r * Math.cos(th)), mul(v, f * r * Math.sin(th)))));
    }
  }
}
// Points over a part's surface
function samples(q) {
  const out = [];
  if (q.k === 'cyl' || q.k === 'ins') cylPts(q.p, q.a, q.len, q.k === 'ins' ? q.rc : q.r, q.k === 'ins' ? q.rc : (q.r2 ?? q.r), out);
  else if (q.k === 'tube') for (let i = 0; i + 1 < q.pts.length; i++) {
    const d = sub(q.pts[i + 1], q.pts[i]), L = Math.hypot(...d);
    if (L > 1e-6) cylPts(q.pts[i], mul(d, 1 / L), L, q.r, q.r, out);
  } else if (q.k === 'box') {
    const [sx, sy, sz] = q.s, c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), st = 0.012;
    const n = q.s.map(x => Math.max(1, Math.ceil(x / st)));
    for (let i = 0; i <= n[0]; i++) for (let j = 0; j <= n[1]; j++) for (let k = 0; k <= n[2]; k++) {
      if (i && j && k && i < n[0] && j < n[1] && k < n[2]) continue;
      const x = -sx / 2 + sx * i / n[0], y = -sy / 2 + sy * j / n[1], z = -sz / 2 + sz * k / n[2];
      out.push([q.c[0] + x * c - y * s, q.c[1] + x * s + y * c, q.c[2] + z]);
    }
  } else if (q.k === 'sph') for (let i = 0; i < 200; i++) {
    const z = -1 + 2 * (i + 0.5) / 200, th = i * 2.4, r = Math.sqrt(1 - z * z);
    out.push(add(q.c, mul([r * Math.cos(th), r * Math.sin(th), z], q.r)));
  } else if (q.k === 'ring') {
    const a = q.a || [0, 0, 1], [u, v] = frame(a);
    for (let i = 0; i < 96; i++) for (let j = 0; j < 8; j++) {
      const t = 2 * Math.PI * i / 96, ph = 2 * Math.PI * j / 8, R = q.R + q.r * Math.cos(ph);
      out.push(add(q.c, add(mul(a, q.r * Math.sin(ph)), add(mul(u, R * Math.cos(t)), mul(v, R * Math.sin(t))))));
    }
  }
  // A turned part: a cone's worth of points for each step of its profile, [along the axis, radius]
  else if (q.k === 'rev') for (let i = 0; i + 1 < q.prof.length; i++) {
    const [t0, r0] = q.prof[i], [t1, r1] = q.prof[i + 1], [u, v] = frame(q.a), n = Math.max(1, Math.ceil(Math.hypot(r1 - r0, t1 - t0) / 0.012));
    for (let j = 0; j <= n; j++) for (let k = 0; k < 24; k++) {
      const r = r0 + (r1 - r0) * j / n, th = Math.PI * k / 12;
      out.push(add(q.p, add(mul(q.a, t0 + (t1 - t0) * j / n), add(mul(u, r * Math.cos(th)), mul(v, r * Math.sin(th))))));
    }
  }
  else if (q.k === 'bolts') for (const p of q.pts) cylPts(p, q.a, q.r * 1.2, q.r, q.r, out);
  else if (q.k === 'ext') {
    // Its outline, its holes and a grid over both ends
    const v = cross(q.a, q.u), k = q.s2 || [1, 1], n = Math.max(1, Math.ceil(q.len / 0.012));
    const at = (x, y, t) => add(q.p, add(mul(q.a, q.len * t), add(mul(q.u, x * (1 + (k[0] - 1) * t)), mul(v, y * (1 + (k[1] - 1) * t)))));
    for (const pg of [q.pg, ...(q.holes || [])]) pg.forEach((a, i) => {
      const b = pg[(i + 1) % pg.length], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.012));
      for (let j = 0; j < m; j++) for (let t = 0; t <= n; t++) out.push(at(a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m, t / n));
    });
    const xs = q.pg.map(p => p[0]), ys = q.pg.map(p => p[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.012) for (let y = Math.min(...ys); y < Math.max(...ys); y += 0.012) if (inOutline(x, y, q)) out.push(at(x, y, 0), at(x, y, 1));
  }
  return out;
}
const inside = (x, y, pg) => { let c = false; for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) { const a = pg[i], b = pg[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const inOutline = (x, y, q) => inside(x, y, q.pg) && !(q.holes || []).some(h => inside(x, y, h));
const toEdge = (x, y, pg) => { let d = Infinity; for (let i = 0; i < pg.length; i++) { const a = pg[i], b = pg[(i + 1) % pg.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t)); } return d; };
const segD = (p, a, b) => { const d = sub(b, a), L2 = dot(d, d), t = L2 ? Math.max(0, Math.min(1, dot(sub(p, a), d) / L2)) : 0; return Math.hypot(...sub(p, add(a, mul(d, t)))); };
// How far p is inside q (negative outside)
function depth(p, q) {
  if (q.k === 'cyl' || q.k === 'ins') {
    const d = sub(p, q.p), t = dot(d, q.a);
    if (t <= 0 || t >= q.len) return -1;
    const r = q.k === 'ins' ? q.rc : q.r + ((q.r2 ?? q.r) - q.r) * t / q.len;
    return Math.min(r - Math.hypot(...sub(d, mul(q.a, t))), t, q.len - t);
  }
  if (q.k === 'tube') { let best = -1; for (let i = 0; i + 1 < q.pts.length; i++) best = Math.max(best, q.r - segD(p, q.pts[i], q.pts[i + 1])); return best; }
  if (q.k === 'box') {
    const c = Math.cos(-(q.yaw || 0)), s = Math.sin(-(q.yaw || 0)), d = sub(p, q.c);
    return Math.min(q.s[0] / 2 - Math.abs(d[0] * c - d[1] * s), q.s[1] / 2 - Math.abs(d[0] * s + d[1] * c), q.s[2] / 2 - Math.abs(d[2]));
  }
  if (q.k === 'bolts') { let best = -1; for (const c of q.pts) best = Math.max(best, depth(p, { k: 'cyl', p: c, a: q.a, len: q.r * 1.2, r: q.r })); return best; }
  if (q.k === 'ext') {
    const d = sub(p, q.p), t = dot(d, q.a);
    if (t <= 0 || t >= q.len) return -1;
    const k = q.s2 || [1, 1], f = t / q.len, x = dot(d, q.u) / (1 + (k[0] - 1) * f), y = dot(d, cross(q.a, q.u)) / (1 + (k[1] - 1) * f);
    if (!inOutline(x, y, q)) return -1;
    return Math.min(t, q.len - t, toEdge(x, y, q.pg), ...(q.holes || []).map(h => toEdge(x, y, h)));
  }
  if (q.k === 'sph') return q.r - Math.hypot(...sub(p, q.c));
  if (q.k === 'ring') { const d = sub(p, q.c), t = dot(d, q.a || [0, 0, 1]); return q.r - Math.hypot(Math.sqrt(Math.max(0, dot(d, d) - t * t)) - q.R, t); }
  if (q.k === 'rev') {
    // In the half plane through the axis, against the profile closed along the axis
    const d = sub(p, q.p), t = dot(d, q.a), r = Math.sqrt(Math.max(0, dot(d, d) - t * t)), pg = [...q.prof, [q.prof.at(-1)[0], 0], [q.prof[0][0], 0]];
    return inside(t, r, pg) ? toEdge(t, r, [...q.prof, ...q.prof.slice(1, -1).reverse()]) : -1;
  }
  return -1;
}
const group = q => q.mv ? JSON.stringify(Object.assign({}, q.mv, { at: 0 })) : 'fixed';
const name = q => `${q.k} ${q.m} at ${(q.c || q.p || q.pts[0]).map(x => x.toFixed(2)).join(', ')}`;
function clashes(prims) {
  const found = [];
  for (const f of FRAMES) {
    const S = pose(prims, f).filter(q => ['cyl', 'ins', 'tube', 'box', 'sph', 'ring', 'rev', 'ext', 'bolts'].includes(q.k) && !q.plate).map(q => {
      const pts = samples(q), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const p of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
      return { q, pts, lo, hi, g: group(q) };
    });
    for (const A of S) if (A.g !== 'fixed') for (const B of S) {
      if (A === B || A.g === B.g || (B.g !== 'fixed' && B.g < A.g) || A.q.pin || B.q.pin) continue;
      if (A.hi.some((x, i) => x < B.lo[i] - 0.01) || B.hi.some((x, i) => x < A.lo[i] - 0.01)) continue;
      let dm = 0;
      for (const p of A.pts) dm = Math.max(dm, depth(p, B.q));
      for (const p of B.pts) dm = Math.max(dm, depth(p, A.q));
      if (dm > TOL) found.push({ f, a: name(A.q), b: name(B.q), depth: dm });
    }
  }
  return found;
}
// An integral earthing blade's own stroke: the parts that differ between earth closed and earth
// open (main blades open), turned about their hinge
function earthStroke(variant, kv) {
  const shut = make('ds', { variant, es: 'both', horns: 'bt', state: 'open', earthA: 'closed', earthB: 'closed' }, kv);
  const keys = new Set(make('ds', { variant, es: 'both', horns: 'bt', state: 'open', earthA: 'open', earthB: 'open' }, kv).map(q => JSON.stringify(q)));
  const blade = shut.filter(q => !keys.has(JSON.stringify(q)) && !q.only2d), rest = shut.filter(q => keys.has(JSON.stringify(q)) || q.only2d);
  const moved = [];
  for (const t of blade.filter(q => q.k === 'tube' && q.m === 'alu')) {
    const p = t.pts[0], mv = { k: 'rot', p, a: [0, -Math.sign(p[0]), 0], ang: Math.PI / 2, at: 0 };
    for (const q of blade) { const c = q.c || q.p || q.pts[0]; if (Math.abs(c[0] - p[0]) < 0.2 && Math.abs(c[1] - p[1]) < 0.2) moved.push(Object.assign({}, q, { mv })); }
  }
  // A blade is its tube, the clamp on its shaft, and its contact: the block, six fingers, two clamp plates and their bolts
  if (moved.length !== 26) throw new Error(`${variant} ${kv} kV: expected two earthing blades of thirteen parts, found ${moved.length} parts`);
  return [...rest, ...moved];
}

const cases = [];
for (const kv of kvs) {
  for (const v of ['cb', 'db', 'vb', 'pg', 'kn']) if (only.includes(v)) {
    cases.push([`${v} ${kv} kV`, () => make('ds', { variant: v, es: v === 'pg' ? 'none' : 'both', horns: 'bt' }, kv)]);
    if (v !== 'pg') cases.push([`${v} ${kv} kV earthing blades`, () => earthStroke(v, kv)]);
  }
  if (only.includes('es')) cases.push([`es ${kv} kV`, () => make('es', {}, kv)]);
}
let bad = 0;
for (const [label, build] of cases) {
  const r = clashes(build());
  if (!r.length) continue;
  bad++;
  const worst = r.reduce((m, x) => Math.max(m, x.depth), 0);
  console.log(`${label}: ${r.length} clashes, ${(worst * 1000).toFixed(0)} mm deep, from pose ${r[0].f} to ${r.at(-1).f}`);
  if (verbose) { const seen = new Set(); for (const x of r) { const k = x.a + ' into ' + x.b; if (!seen.has(k)) { seen.add(k); console.log(`  ${x.f}: ${k}, ${(x.depth * 1000).toFixed(0)} mm`); } } }
}
if (bad) { console.log(`${bad} of ${cases.length} strokes clash.`); process.exit(1); }
console.log(`${cases.length} strokes swing clear (${FRAMES.length} poses each, ${kvs.length} voltage classes).`);
