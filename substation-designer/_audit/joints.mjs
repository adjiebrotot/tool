/* How the pieces of a whole yard meet: that nothing hangs in the air, that nothing stands in
   something it is not joined to, and that a conductor hangs as a rope does.

     node substation-designer/_audit/joints.mjs [design ...] [--all] [--list]

   Runs in Node, with no server. A design is a ready one (zone132) or a Quick Builder one named by
   what it is asked for (400-tubular-dbb-pg), or a ready one's first yard with its busbar bent
   (zone132@3:30, by 30 degrees at the third bay), or a ready one's options on land far bigger than it
   (zone132#400x300), with towers under its lines. Without any, the ready designs and a spread of the
   others; --all, every voltage, busbar, scheme and disconnector (about fifteen minutes on four cores).
   --list prints every place found. What is meant to be in something else is in MEANT, with why. */

import fs from 'node:fs';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { meetings, deep } from './solid.mjs';
import { norm, sub, dot } from '../builder/js/geo.js';
import { layout } from '../builder/js/layout.js';
import { normalise } from '../builder/js/model.js';
import { generate, lastFit } from '../builder/js/generator.js';

const args = process.argv.slice(2), flag = f => { const i = args.indexOf(f); if (i < 0) return false; args.splice(i, 1); return true; };
const ALL = flag('--all'), LIST = flag('--list');
const T = JSON.parse(fs.readFileSync(new URL('../builder/templates.json', import.meta.url), 'utf8'));
const spread = ['132-strung-sbb-pg', '132-strung-dbb-pg', '66-strung-dbb-vb', '220-strung-mtb-pg', '220-tubular-dbb-pg', '400-strung-dbb-pg', '400-strung-bh-pg', '400-tubular-bh-vb', '500-strung-dbb-db', '132-tubular-ring-cb', '66-strung-sbbs-cb', '66-tubular-mtb-pg', '330-strung-sbbs-db', '500-tubular-dbb-vb', '500-tubular-dbb-cb', '66-strung-dbb-kn', '132-strung-mtb-kn', '220-tubular-dbb-kn', '400-strung-bh-kn', 'zone132@3:30', 'dbb220@3:20', 'zone132#400x300', 'bh400#600x480'];
const every = []; if (ALL) for (const kv of [66, 132, 220, 330, 400, 500]) for (const b of ['strung', 'tubular']) for (const s of ['sbb', 'sbbs', 'dbb', 'mtb', 'bh', 'dbrk', 'ring']) for (const v of ['cb', 'db', 'vb', 'pg', 'kn']) every.push([kv, b, s, v].join('-'));
const names = args.length ? args : ALL ? [...Object.keys(T), ...every] : [...Object.keys(T), ...spread];

const TOL = 0.012;   // what counts as touching (m): bolted faces are drawn to a few millimetres
/* What is meant to be in something else: a clamp, a barrel or a collar round a conductor, a tube or a
   stem, both on one axis */
const axis = q => (q.k === 'ext' || q.k === 'rev' ? { p: q.p, a: q.a } : q.k === 'cyl' ? { p: q.p || q.c, a: q.a || (q.q ? norm(sub(q.q, q.p)) : [0, 0, 1]) } : null);
export function round(P, i, j) {
  for (const [a, b] of [[P[i], P[j]], [P[j], P[i]]]) {
    if (b.k !== 'tube' && b.k !== 'cyl') continue;
    const A = axis(a), legs = b.k === 'tube' ? b.pts.slice(1).map((q, n) => [b.pts[n], q]) : (B => [[B.p, B.p.map((v, n) => v + B.a[n] * 0.1)]])(axis(b));
    if (A) for (const [p, q] of legs) { const u = norm(sub(q, p)); if (Math.abs(dot(u, A.a)) > 0.97) { const v = sub(A.p, p), k = dot(v, u); if (Math.hypot(...v.map((x, n) => x - u[n] * k)) < 0.012 + 0.35 * (b.r || 0.02) && (b.k === 'cyl' || (k > -0.3 && k < Math.hypot(...sub(q, p)) + 0.3))) return true; } }
  }
  return false;
}
/* What stands in what on purpose, each with its reason. a and b are what a piece is, 'owner layer kind
   material' (the two either way round); max, how far in at the most (m). */
const MEANT = [
  // Under the ground, where works are cast or laid against each other
  [/^trench /, /^trench /, 'trenches cast into one at a joint'],
  [/^site site box conc/, /^trench /, "a pit's cover lies over the trench's covers"],
  [/^(bld|kiosk|dg|aux|ner|y\d+) .*(conc|kerb)$/, /^trench /, 'a trench runs in under the plinth or paving of what it feeds'],
  [/ gravel$/, / /, "the yard's gravel is one sheet, the works stand in it"],
  [/ cable$/, /(conc|trench|stone|galv|steel|duct)$/, 'a cable comes through a wall, a footing or a tray in a sleeve'],
  [/ cable$/, / (cable|brass|alu|rubber)$/, 'cables on one way under the ground, and at the terminal they share'],
  [/ duct$/, /(conc|trench)$/, 'a duct cast into a wall'],
  [/^ner item tube cu$/, /^trench /, 'an earthing tail goes down through its plinth'],
  [/ tube steel$/, /^trench site box conc/, 'a conduit into a trench'],
  // Fence, gate, paving
  [/^gate /, /^fence site (box|tube|cyl|ext|rev) (conc|galv|cu)/, "the fence's rails and plinth end in the gate's posts and their footings"],
  [/^fence site .* (conc|galv|steelw)$/, /^fence site .* (conc|galv|steelw|cu)$/, 'two pieces of the fence meet at a corner post, their plinths cast into one', 0.35],
  [/^gate site (box|cyl) (conc|galv|steelw)/, /^road site slab asph/, "the gate's footings, and the socket its drop bolts go into, are cast into the road"],
  [/^road site \w+ kerb$/, /^road site \w+ kerb$/, 'the kerbs of a road and its branch meet', 0.04],
  [/^(bld|y\d+) .*conc$/, /^(bld|y\d+) bld (box|slab) conc/, 'the paving of two buildings side by side'],
  [/^bld bld slab conc/, /^road site slab kerb/, 'paving laid up to the back of a kerb'],
  // Steel
  [/^tower item cyl alu/, /^wire cond tube cond/, "a jumper's lug is pressed into the dead end its span comes to", 0.07],
  [/^\w+ cond rev alu/, /^ct eq cyl alu/, "a lead's barrel goes on over the transformer's stem", 0.06],
  [/^(gantry|bay) \w+ (lat|box|ext|cyl) (galv|steel)/, /^(gantry|bay) \w+ (lat|box|ext|cyl) (galv|steel)/, 'gantries side by side share a column', 0.2],
];
/* Inside switchgear in a room (a cubicle, a gas-filled enclosure) one part is in another by design:
   what is in such a yard's house is not measured part against part. */
const inside = (p, pg) => pg.reduce((c, a, i) => { const b = pg[(i + 1) % pg.length]; return (a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0] ? !c : c; }, false);

/* How the conductors hang. A strain string and the conductor on it are one rope, so the string slopes at
   least as much as the conductor where it leaves it; and a flexible conductor longer than SLACK peaks only
   where something holds it (a shorter one between two terminals is stiff enough to stand in an arch). */
const SLACK = 8;
function hang(P, L, names) {
  const out = [], flat = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), far = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const tubes = P.map((q, i) => i).filter(i => P[i].k === 'tube' && P[i].m === 'cond' && P[i].pts.length > 3);
  const held = P.map((q, i) => i).filter(i => /^(galv|alu|steel|cu)$/.test(P[i].m) && P[i].k !== 'lat' && P[i].k !== 'ring');
  P.forEach((q, i) => {
    if (q.k !== 'ins' || Math.abs(q.a[2]) > 0.6 || q.len < 0.3 || !/^(gantry|tower|bay|bus|wire)$/.test(names[i])) return;
    const ends = [q.p, q.p.map((v, n) => v + q.a[n] * q.len)];
    for (const [live, dead] of [ends, ends.slice().reverse()]) for (const t of tubes) {
      const pts = P[t].pts, near = pts.reduce((m, p, n) => (far(p, live) < far(pts[m], live) ? n : m), 0);
      if (far(pts[near], live) > 1.2) continue;
      for (const w of [-1, 1]) {
        const p = pts[near], r = pts[near + w]; if (!r || flat(p, r) < 0.3) continue;
        const h = flat(p, r), k = flat(live, dead), away = ((r[0] - p[0]) * (live[0] - dead[0]) + (r[1] - p[1]) * (live[1] - dead[1])) / h / k;
        if (away > 0.95 && (p[2] - r[2]) / h - (dead[2] - live[2]) / k > 0.05) out.push({ i, j: t, why: 'a string flatter than its conductor', at: live });
      }
    }
  });
  for (const t of tubes) {
    const pts = P[t].pts; if (flat(pts[0], pts.at(-1)) < SLACK) continue;
    for (let n = 1; n < pts.length - 1; n++) {
      const [a, b, c] = pts.slice(n - 1, n + 2), u = flat(a, b), v = flat(b, c);
      // (a bundle comes together at its end, held by the lug it shares there)
      if (Math.min(flat(pts[0], b), flat(b, pts.at(-1))) < 1.8) continue;
      if (u < 0.05 || v < 0.05 || (b[2] - a[2]) / u - (c[2] - b[2]) / v < 0.02) continue;
      if (!held.some(i => L[i].some(A => [0, 1, 2].every(x => A.lo[x] < b[x] + 0.3 && A.hi[x] > b[x] - 0.3)))) out.push({ i: t, j: t, why: 'a conductor that peaks with nothing to hold it', at: b });
    }
  }
  return out;
}
const r3 = v => v.map(x => +x.toFixed(2)).join(' ');

export function read(d) {
  const S = layout(d), P = S.prims.filter(q => !q.planOnly && !q.only2d && q.m !== 'sym' && !q.dig);
  const type = o => (S.els[o] ? S.els[o].el.type : S.items[o] ? S.items[o].item.type : S.buses[o] ? 'bus' : S.wires[o] ? 'wire' : o == null ? 'none' : S.bays.some(b => (b.bay || b).id === o) ? 'bay' : String(o));
  const names = P.map(q => type(q.o)), what = i => names[i] + ' ' + (P[i].L || '') + ' ' + P[i].k + ' ' + P[i].m,
    n = P.length, up = Array.from({ length: n }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  /* A piece of equipment that is another over again (the same shapes at the same heights) is joined
     inside as that one is: its own pieces are measured once, for the first of them */
  const mine = new Map(), first = new Map(), twin = new Map();
  P.forEach((q, i) => { if (S.els[q.o] || S.items[q.o]) (mine.get(q.o) || mine.set(q.o, []).get(q.o)).push(i); });
  for (const [o, L] of mine) { const k = type(o) + L.map(i => { const q = P[i], v = q.c || q.p || (q.pts && q.pts[0]); return q.k + q.m + (v ? v[2].toFixed(3) : ''); }).join(); if (first.has(k)) twin.set(o, first.get(k)); else first.set(k, o); }
  const met = new Map();
  const L = meetings(P, TOL, (i, j) => (P[i].o === P[j].o ? !twin.has(P[i].o) && root(i) !== root(j) : true), (i, j, e, A, B) => {
    up[root(i)] = root(j);
    if (P[i].o === P[j].o || e > 0 || P[i].k === 'bolts' || P[j].k === 'bolts' || A.skin || B.skin || (A.sheds && B.sheds)) return;
    const k = i * 4194304 + j, f = met.get(k) || met.set(k, { i, j, deep: 0, shed: 0 }).get(k), h = A.sheds || B.sheds ? 'shed' : 'deep';
    const v = deep(A, B); if (v > f[h]) { f[h] = v; f.at = [0, 1, 2].map(n => (Math.max(A.lo[n], B.lo[n]) + Math.min(A.hi[n], B.hi[n])) / 2); }
  });
  for (const [o, t] of twin) { const a = mine.get(o), b = mine.get(t), at = new Map(); b.map(root).forEach((r, n) => { if (at.has(r)) up[root(a[n])] = root(a[at.get(r)]); else at.set(r, n); }); }
  const housed = p => S.yards.some(y => y.house && inside(p, y.house));
  const meant = f => MEANT.some(([a, b, , max]) => f.deep <= (max || 9) && ((a.test(what(f.i)) && b.test(what(f.j))) || (a.test(what(f.j)) && b.test(what(f.i)))));
  const clashes = [...met.values()].filter(f => (f.deep > 0.025 || f.shed > 0.03) && !round(P, f.i, f.j) && !meant(f) && !housed(f.at));
  // On the ground, or in it
  const ground = new Set(L.flatMap((ps, i) => (ps.some(p => p.lo[2] < 0.03) ? [root(i)] : [])));
  const groups = new Map();
  for (let i = 0; i < n; i++) { const k = root(i); if (!ground.has(k)) (groups.get(k) || groups.set(k, []).get(k)).push(i); }
  return { S, P, L, names, clashes, loose: [...groups.values()], hung: hang(P, L, names) };
}

export function design(name) {
  // (zone132@3:30, a ready design's first yard on its own, its busbar bent by 30 degrees at the third bay)
  const [ready, bend] = name.split('@');
  if (T[ready] && bend) {
    const d = normalise(structuredClone(T[ready].design)), y = d.yards[0], [at, deg] = bend.split(':').map(Number);
    d.yards.length = 1; d.items = []; for (const b of y.bays) { delete b.feeds; delete b.feedA; } y.bends = [{ at, deg }]; d.site.W += 100; d.site.D += 100;
    return d;
  }
  if (T[name]) return normalise(structuredClone(T[name].design));
  const [of, land] = name.split('#');
  if (T[of] && land) { const [W, D] = land.split('x').map(Number); return normalise(generate({ ...T[of].options, siteMode: 'fixed', W, D })); }
  const [kv, busType, scheme, dsType] = name.split('-');
  const r = generate({ kv: +kv, busType, scheme, dsType });
  return r && (r.d || r);
}

/* One yard: what is wrong with it, in words. Gives back whether it is sound (null, not built) */
function report(name) {
  const d = design(name);
  if (!d) { console.log(name + ': not built (' + (lastFit && lastFit.message) + ')'); return null; }
  const t0 = Date.now(), R = read(d), say = i => R.names[i] + ' ' + (R.P[i].L || '') + ' ' + R.P[i].k + ' ' + R.P[i].m;
  const gather = (list, key, at) => { const m = new Map(); for (const x of list) { const k = key(x); const v = m.get(k) || { n: 0, at: at(x), most: 0 }; v.n++; if ((x.deep || x.shed || 0) > v.most) { v.most = x.deep || x.shed || 0; v.at = at(x); } m.set(k, v); } return [...m].sort((a, b) => b[1].n - a[1].n); };
  const mid = i => { const p = R.L[i]; return p.length ? r3([0, 1, 2].map(k => (Math.min(...p.map(v => v.lo[k])) + Math.max(...p.map(v => v.hi[k]))) / 2)) : '?'; };
  const loose = gather(R.loose, g => g.map(say).sort().filter((v, i, a) => v !== a[i - 1]).slice(0, 4).join(' + ') + (g.length > 1 ? ' (' + g.length + ')' : ''), g => mid(g[0]));
  const hits = gather(R.clashes, f => [say(f.i), say(f.j)].sort().join(' <> '), f => r3(f.at));
  const slack = gather(R.hung, f => f.why + ': ' + say(f.i), f => r3(f.at));
  console.log(`${name}: ${R.P.length} pieces, ${R.loose.length} loose, ${R.clashes.length} in each other, ${R.hung.length} that hang wrong (${Date.now() - t0} ms)`);
  const most = LIST ? 400 : 12;
  for (const [k, v] of loose.slice(0, most)) console.log('  loose x' + v.n + '  ' + k + '  @ ' + v.at);
  for (const [k, v] of hits.slice(0, most)) console.log('  deep  x' + v.n + '  ' + k + '  ' + (v.most * 1000).toFixed(0) + ' mm  @ ' + v.at);
  for (const [k, v] of slack.slice(0, most)) console.log('  hangs x' + v.n + '  ' + k + '  @ ' + v.at);
  return !(R.loose.length || R.clashes.length || R.hung.length);
}
if (process.argv[1] && process.argv[1].endsWith('joints.mjs')) {
  if (names.length === 1) { const ok = report(names[0]); process.exitCode = ok == null ? 3 : ok ? 0 : 1; }
  else {
    // Each yard in a process of its own, as many at a time as the machine has cores
    const todo = names.slice(), n = { 0: 0, 1: 0, 3: 0 };
    const next = () => new Promise(done => {
      const name = todo.shift(); if (!name) { done(); return; }
      execFile(process.execPath, [fileURLToPath(import.meta.url), name, ...(LIST ? ['--list'] : [])], { maxBuffer: 1 << 26 }, (e, out, err) => {
        const code = e ? e.code : 0; n[code in n ? code : 1]++;
        if (code !== 3 || LIST) process.stdout.write(out + (code in n ? '' : name + ': ' + err));
        next().then(done);
      });
    });
    await Promise.all(Array.from({ length: os.availableParallelism() }, next));
    console.log(`${n[1] ? n[1] + ' with something to look at, ' : 'ok: every piece held, none through another, '}${n[0] + n[1]} yards${n[3] ? ' (' + n[3] + ' the builder refuses)' : ''}`);
    process.exitCode = n[1] ? 1 : 0;
  }
}
