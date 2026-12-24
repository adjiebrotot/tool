/* The Quick Builder fitting designs into real plots: twelve substation outlines from OpenStreetMap
   (plots.json, © OpenStreetMap contributors, ODbL), each given to the builder as a plot drawn on
   the map, as "A plot I have" does.

     node substation-designer/_audit/plot.mjs [plot ...] [--all-templates] [--sides] [--verbose]
     node substation-designer/_audit/plot.mjs --irregular [--masts] [--verbose]
     node substation-designer/_audit/plot.mjs --tight [template ...] [--verbose]
     node substation-designer/_audit/plot.mjs --circuits [plot ...] [--verbose]

   Runs in Node, no browser. For each plot it builds the template that suits its size (every
   template with --all-templates), with lightning masts on (they are off by default, but the
   masts take room the fit has to find), then lays the design out, runs the checks and asserts:

     - nothing throws, and a fit the builder calls good has nothing outside the fence or off the land
     - the plots expected to take their template (all but the smallest) fit with no errors and no
       warnings, the yard square to one of the plot's main directions
     - the land is the drawn outline: its corners, put back on the map through site.geo, land
       within 5 cm of the corners drawn
     - the gate stands on the fence where the entrance road crosses it, and the entrance road
       runs out through the boundary (an open end, not a kerbed dead end), unless the builder
       says there is no clean way in (never on the plots expected to fit)
     - with --sides, each side of the plot marked in turn as the road side: where the builder says
       it met it, the entrance road's centre line reaches the boundary within 12 m of that side
     - with --tight, every template in five plots of awkward shape (a trapezoid, an L, a cut
       corner, a pentagon, a skewed quadrilateral) no bigger than the land its auto mode takes,
       and 15% bigger: each fits clean and keeps a road in (the ring, or one road along the
       transformers), but for the 400 kV breaker and a half in the L, whose diameters are wider
       than either arm. The yard may stand at any angle where its plot's own sides leave no room.
     - with --circuits, the Quick Builder's lines and cables on each plot's own sides (plot.js
       plotSides: chained clockwise round the outline, each facing out, the first the one facing
       nearest north): two 132 kV lines on its longest side, two 66 kV cables on the side square
       to it and one 66 kV line on the side across. Each line and cable leaves at the bearing of its
       side and the 66 kV yard is turned square to the 132 kV one (an L), its first incomer in line
       at its busbar's near end and the line across in line at its far end; a plot under 25,000 m²
       may refuse, with its reason.

   Exit code 1 on any failed assertion. */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const J = here + '../builder/js/';
const G = await import(J + 'generator.js');
const { layout } = await import(J + 'layout.js');
const { runChecks } = await import(J + 'checks.js');
const { ruleIssues } = await import(J + 'rules.js');
const { normalise } = await import(J + 'model.js');
const P = await import(J + 'plot.js');

const args = process.argv.slice(2);
const verbose = args.includes('--verbose'), allT = args.includes('--all-templates'), sides = args.includes('--sides'), tight = args.includes('--tight');
const want = args.filter(a => !a.startsWith('--'));
const FX = JSON.parse(readFileSync(here + 'plots.json', 'utf8')).plots;
// The template a plot of this size would usually hold
const forArea = A => A < 30000 ? 'dist66' : A < 70000 ? 'zone132' : A < 120000 ? 'dbb150' : 'bh400';
// Tight sites may be refused or retain a non-geometric warning.
const TIGHT = new Set(['Datteln']);
const OFF = /outside the fence|runs off the land|too close to the fence|outside the land/;

let fails = 0;
const fail = (k, msg) => { fails++; console.log('  FAIL', k, msg); };
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const endsOf = it => { const r = (it.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), L = it.P.L; return [[it.x - c * L / 2, it.y - s * L / 2], [it.x + c * L / 2, it.y + s * L / 2]]; };

function run(k, tid, access, v = FX[k], options = G.TEMPLATES.find(x => x.id === tid).o) {
  const tag = k + ' ' + tid + (access >= 0 ? ' side ' + access : '');
  const t0 = Date.now();
  let d;
  try { d = G.generate({ masts: true, ...options, siteMode: 'fixed', plot: { ll: v.ll, access, name: v.name } }); }
  catch (e) { fail(tag, 'threw: ' + e.message); return null; }
  const ms = Date.now() - t0, fit = G.lastFit;
  if (!d) {
    if (!fit || fit.ok || !fit.message) fail(tag, 'refusal without a reason');
    return { tag, ms, fit, ch: [], off: [] };
  }
  const dn = normalise(JSON.parse(JSON.stringify(d))), S = layout(dn);
  const ch = runChecks(S, dn, ruleIssues(dn, S)).filter(c => c.sev !== 'info');
  const off = ch.filter(c => OFF.test(c.title));
  const r = { tag, ms, fit, ch, off, d: dn, S };
  if (!fit) { fail(tag, 'no fit reported'); return r; }
  if (fit.ok && off.length) fail(tag, 'called a fit, but ' + off.map(c => c.title).join('; '));
  if (!fit.ok) fail(tag, 'returned a rejected design');
  // The land is the drawn outline, back on the map through site.geo
  const s = dn.site, back = P.llToXY(v.ll, s.geo);
  const miss = Math.max(...s.land.map(p => Math.min(...back.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))));
  if (!(miss < 0.05)) fail(tag, 'land corner ' + miss.toFixed(3) + ' m off the drawn outline');
  if (Math.abs(s.north - s.geo.a) > 1e-6) fail(tag, 'north arrow ' + s.north + ' against the map ' + s.geo.a);
  // The yard square to one of the plot's main directions (or north up)
  const dirs = P.mainDirs(back, 3).map(m => m.a * 180 / Math.PI);
  const off90 = a => { const x = ((a % 90) + 90) % 90; return Math.min(x, 90 - x); };
  // (the outline back on the plan is in the yard's frame: square means a direction at 0° or 90°)
  if (Math.abs(fit.angle) > 1e-6 && !fit.free && !dirs.some(a => off90(a) < 0.6)) fail(tag, 'yard at ' + fit.angle + '°, square to none of the plot\'s directions (' + dirs.map(a => a.toFixed(1)).join(', ') + ' on the plan)');
  // The entrance road out to the boundary, and the gate where it crosses the fence
  const way = dn.items.find(i => i.id === 'rd8') || dn.items.find(i => i.id === 'rd6');
  if (fit.looseGate) { if (verbose) console.log('      (no clean way in: the gate is squeezed, as the builder says)'); }
  else if (way && S.site && S.site.gate) {
    const land = s.land, fence = S.site.fence, [a, b] = endsOf(way);
    const outer = Math.abs(P.sdist(a, land)) < Math.abs(P.sdist(b, land)) ? a : b, inner = outer === a ? b : a;
    // (it runs on out through the boundary: net.js makes its outer end open, not a kerbed dead end)
    const N = S.net && S.net[way.id], kinds = N ? N.ends.map(e => e.kind) : [];
    if (!kinds.includes('open')) fail(tag, 'entrance road does not run out through the boundary (ends ' + kinds.join(', ') + ', ' + Math.abs(P.sdist(outer, land)).toFixed(2) + ' m from it)');
    const L = Math.hypot(outer[0] - inner[0], outer[1] - inner[1]), u = [(outer[0] - inner[0]) / L, (outer[1] - inner[1]) / L];
    const h = P.rayHit(inner, u, fence), g = S.site.gate;
    if (!h) fail(tag, 'entrance road never crosses the fence');
    else if (segDist(h.p, g.a, g.b) > 0.05 || Math.min(Math.hypot(h.p[0] - g.a[0], h.p[1] - g.a[1]), Math.hypot(h.p[0] - g.b[0], h.p[1] - g.b[1])) < s.gateW / 2 - 0.6) fail(tag, 'gate not where the entrance road crosses the fence');
    r.outer = P.rayHit(inner, u, land);
  } else if (!fit.noRoads && options.roads !== false) fail(tag, 'no entrance road or no gate');
  // The road side: met where the entrance road's centre line reaches the boundary within 12 m of it
  if (access >= 0 && !fit.missAccess && r.outer) {
    const da = segDist(r.outer.p, back[access], back[(access + 1) % back.length]);
    if (da > 12.05) fail(tag, 'said to meet the road side, but the entrance is ' + da.toFixed(1) + ' m from it');
  }
  return r;
}

// The same 500/132 kV yard on parcels smaller than its automatic rectangle.
// The deep recess cuts across the breaker row in the two-transformer U.
if (args.includes('--irregular')) {
  const geo = { lat: 0, lon: 100, a: 15 };
  const cases = [];
  for (const txs of [2, 3]) {
    const w = txs === 2 ? 175 : 205;
    const L = [[0,0],[w,0],[w,240],[w-94,240],[w-94,150],[0,150]];
    const U = [[0,0],[w,0],[w,240],[w-49,240],[w-49,150],[w-95,150],[w-95,240],[0,240]];
    cases.push({ name: 'L', txs, pg: L }, { name: 'U', txs, pg: U, both: txs === 2 });
    if (txs === 2) cases.push({ name: 'Mixed L', txs, pg: L, cables: 1 }, { name: 'Mixed U', txs, pg: U, cables: 1, both: true });
  }
  cases.push({ name: 'Wide U', txs: 3, both: true, pg: [[0,0],[260,0],[260,240],[200,240],[200,170],[75,170],[75,240],[0,240]] });
  for (const { name, txs, pg, cables = 0, both } of cases) {
    const o = { kv: 500, lv: 132, mva: 15, lines: 2 - cables, cables, txs, spares: 0, busType: 'tubular', lvFeeders: 2, masts: args.includes('--masts') };
    const r = run(name, txs + ' TX', -1, { name, ll: P.xyToLL(pg, geo) }, o);
    if (!r) continue;
    if (!r.d) { fail(r.tag, r.fit.message); continue; }
    const { d, S, tag } = r, hv = d.yards[0];
    console.log(tag, P.area(pg), 'm²', r.fit.order, r.ms, 'ms');
    if (d.site.land.length !== pg.length || !r.outer) fail(tag, 'lost a corner or entrance');
    if (hv.scheme !== 'sbb' || S.yards[0].sf.Npp !== 5000 || S.yards[0].sf.N !== 4100) fail(tag, 'changed scheme or clearance');
    for (const kind of ['line', 'cable', 'tx']) if (hv.bays.filter(b => b.kind === kind).length !== o[kind + 's']) fail(tag, 'missing ' + kind);
    for (const type of ['bld', 'trench', 'road']) if (!d.items.some(i => i.type === type)) fail(tag, 'missing ' + type);
    if (o.masts && !d.items.some(i => i.type === 'mast')) fail(tag, 'missing lightning masts');
    // These cases default to no masts or shield wires. Require the matching
    // warning there. With masts, only residual exposure is expected.
    if (!o.masts && !r.ch.some(c => c.code === 'no-shield')) fail(tag, 'missing no-shield warning');
    for (const c of r.ch) {
      if (c.sev !== 'warn' || c.code !== (o.masts ? 'shield-out' : 'no-shield')) fail(tag, c.title);
      else if (verbose) console.log('     ', c.title);
    }
    const exits = S.bays.filter(b => b.yardId === hv.id && ['line','cable'].includes(b.bay.kind));
    if (exits.length !== 2) { fail(tag, 'expected two exits'); continue; }
    if (cables && Math.abs((exits[0].x1 - exits[0].x0) - (exits[1].x1 - exits[1].x0)) < 1) fail(tag, 'expected unequal bay lengths');
    if (both) {
      // Map the exit equipment back to the original U and require a bay in each arm.
      const tips = exits.map(b => b.F.toWorld([b.placed.at(-1).el.x, 0, 0]));
      const pts = P.llToXY(P.xyToLL(tips, d.site.geo), geo);
      if (!pts.some(([x,y]) => x < pg[5][0] && y > pg[5][1]) ||
          !pts.some(([x,y]) => x > pg[4][0] && y > pg[4][1])) fail(tag, 'expected exits in both arms');
    }
  }
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
}

/* Lines and cables on the plot's own sides (ui/circuits.js): the sides, then an L built to them */
if (args.includes('--circuits')) {
  const off = (a, b) => { const t = Math.abs(a - b) % 360; return t > 180 ? 360 - t : t; };
  for (const [k, v] of Object.entries(FX)) {
    if (want.length && !want.includes(k)) continue;
    const S = P.plotSides(v.ll), pg = P.plotXY(v.ll);
    if (!S || S.length < 3) { fail(k, 'no sides'); continue; }
    S.forEach((s, i) => {
      const n = S[(i + 1) % S.length], m = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2], B = s.bear * Math.PI / 180, u = [Math.sin(B), Math.cos(B)];
      if (Math.hypot(n.a[0] - s.b[0], n.a[1] - s.b[1]) > 1e-6) fail(k, 'side ' + i + ' does not end where the next begins');
      // (a step out from the middle of the side is further outside the land, or less inside, than a step in)
      if (!(P.sdist([m[0] + u[0], m[1] + u[1]], pg) < P.sdist([m[0] - u[0], m[1] - u[1]], pg))) fail(k, 'side ' + i + ' at ' + s.bear + '° does not face out');
      if (off(s.bear, 0) < off(S[0].bear, 0) - 1e-6) fail(k, 'the first side is not the one facing nearest north');
    });
    // (the longest side, the side square to it clockwise and the side across)
    const near = B => S.reduce((m, s, i) => off(s.bear, B) < off(S[m].bear, B) - 0.5 || (Math.abs(off(s.bear, B) - off(S[m].bear, B)) <= 0.5 && s.len > S[m].len) ? i : m, 0);
    const kH = S.reduce((m, s, i) => s.len > S[m].len ? i : m, 0), kS = near(S[kH].bear + 90), kO = near(S[kH].bear + 180);
    const on = (n, e, vv, type) => Array.from({ length: n }, () => ({ v: vv, type, edge: e, bear: S[e].bear, side: G.pointOf(S[e].bear) }));
    const circuits = G.spreadCircuits([...on(2, kH, 'hv', 'ohl'), ...on(2, kS, 'lv', 'cable'), ...on(1, kO, 'lv', 'ohl')], true);
    const o = { ...G.QB_DEFAULTS, kv: 132, lv: 66, scheme: 'sbb', txs: 2, mva: 60, lvMode: 'outdoor', spares: 0, circuits };
    const r = run(k, '132/66 kV', -1, v, o);
    if (!r) continue;
    if (!r.d) { if (v.A >= 25000) fail(r.tag, 'refused: ' + r.fit.message); else console.log(r.tag.padEnd(24), 'refused, a small plot:', r.fit.message.split('.')[0]); continue; }
    const [hv, lv] = r.d.yards, ents = y => y.bays.flatMap(b => b.eq.filter(e => e.entry != null).map(e => e.entry)).sort((a, b) => a - b);
    const same = (L, Bs) => L.length === Bs.length && Bs.slice().sort((a, b) => a - b).every((B, i) => off(L[i], B) <= 0.5);
    console.log(r.tag.padEnd(24), String(r.ms).padStart(5), 'ms', S.length, 'sides | 132 kV @' + ents(hv).join(',') + ' rot ' + hv.rot + ' | 66 kV @' + ents(lv).join(',') + ' rot ' + lv.rot);
    if (!same(ents(hv), [S[kH].bear, S[kH].bear])) fail(r.tag, '132 kV lines leave at ' + ents(hv).join(', ') + ', not ' + S[kH].bear);
    if (!same(ents(lv), [S[kS].bear, S[kS].bear, S[kO].bear])) fail(r.tag, '66 kV circuits leave at ' + ents(lv).join(', ') + ', not ' + [S[kS].bear, S[kO].bear].join(' and '));
    if (Math.abs((((hv.rot - lv.rot) % 180) + 180) % 180 - 90) > 1e-6) fail(r.tag, 'the 66 kV yard is not square to the 132 kV one');
    const far = lv.bays.find(b => b.end > 0), nearIn = lv.bays.find(b => b.end < 0);
    if (!far || !far.eq.some(e => e.entry != null && off(e.entry, S[kO].bear) <= 0.5)) fail(r.tag, 'the 66 kV line across does not stand in line at the busbar\'s far end');
    if (!nearIn || !nearIn.feeds) fail(r.tag, 'no 66 kV incomer stands in line at the busbar\'s near end');
    if (verbose) for (const c of r.ch) console.log('      ', c.sev, c.title);
  }
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
}

/* Tight plots: shapes a builder meets, scaled to the template's own auto land (k = 1) and a little
   more, turned 15° off north */
const SHAPES = (L, S) => ({
  trapezoid: [[0, 0], [L * 1.25, 0], [L * 1.25 - S * 0.55, S], [0, S]],
  L: [[0, 0], [L * 1.3, 0], [L * 1.3, S * 0.7], [L * 0.75, S * 0.7], [L * 0.75, S * 1.25], [0, S * 1.25]],
  cutCorner: [[0, 0], [L, 0], [L, S * 0.6], [L * 0.65, S * 1.15], [0, S * 1.15]],
  pentagon: [[0, 0], [L * 1.1, S * 0.1], [L * 1.2, S * 0.8], [L * 0.6, S * 1.3], [-L * 0.1, S * 0.9]],
  skewQuad: [[0, 0], [L * 1.1, -S * 0.15], [L * 1.2, S * 1.0], [-S * 0.2, S * 1.1]],
});
const TOO_SMALL = new Set(['bh400 L']);   // the diameters are wider than either arm of the L
if (tight) {
  for (const t of G.TEMPLATES) {
    if (want.length && !want.includes(t.id)) continue;
    const a = G.generate(Object.assign({}, t.o, { masts: true })), A0 = a.site.W * a.site.D, L = Math.max(a.site.W, a.site.D), Sd = Math.min(a.site.W, a.site.D);
    for (const [shape, base] of Object.entries(SHAPES(L, Sd))) for (const k of [1, 1.15]) {
      const q = Math.sqrt(A0 * k / Math.abs(P.area(base))), c = Math.cos(15 * Math.PI / 180), s = Math.sin(15 * Math.PI / 180);
      const pg = base.map(([x, y]) => [(x * c - y * s) * q, (x * s + y * c) * q]);
      const name = shape + ' x' + k, v = { name, ll: P.xyToLL(pg, { lat: 51.5, lon: 7.2, a: 0 }) };
      const r = run(name, t.id, -1, v);
      if (!r) continue;
      const roads = r.fit.noRoads ? 'no roads' : r.fit.oneRoad ? 'one road' + (r.fit.order ? ', bays ' + r.fit.order : '') : 'ring';
      const ch = r.ch.filter(c => !/^Earth grid/.test(c.title));
      console.log(r.tag.padEnd(28), String(r.ms).padStart(5), 'ms', r.fit.ok ? 'fits' : 'short ' + r.fit.short + ' m', '|', roads, '| angle', r.fit.angle, '| warnings', ch.length);
      // On no more land than the rectangle needs, a gate squeezed into a corner (the builder says so) passes
      const loose = r.fit.looseGate && k > 1;
      if (r.fit.looseGate && !loose) console.log('      (the gate is squeezed into a corner, as the builder says)');
      if (!TOO_SMALL.has(t.id + ' ' + shape) && (!r.fit.ok || ch.length || r.fit.noRoads || loose)) fail(r.tag, 'expected to fit clean with a road in: ' + (r.fit.noRoads ? 'no roads; ' : '') + (r.fit.looseGate ? 'no clean way in; ' : '') + ch.map(c => c.title).join('; '));
      if (r.ms > 15000) fail(r.tag, 'took ' + r.ms + ' ms');
      if (verbose) for (const c of r.ch) console.log('      ', c.sev, c.title);
    }
  }
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
}

for (const k of Object.keys(FX)) {
  if (want.length && !want.includes(k)) continue;
  const tids = allT ? G.TEMPLATES.map(t => t.id) : [forArea(FX[k].A)];
  for (const tid of tids) {
    const r = run(k, tid, -1);
    if (!r) continue;
    const exp = !allT && !TIGHT.has(k);
    console.log(r.tag.padEnd(24), String(r.ms).padStart(5), 'ms', r.fit.ok ? 'fits' : 'short ' + r.fit.short + ' m', r.fit.noRoads ? '(no roads)' : '', '| angle', r.fit.angle, '| warnings', r.ch.length);
    if (exp && (!r.fit.ok || r.ch.length || r.fit.looseGate)) fail(r.tag, 'expected to fit clean: ' + (r.fit.looseGate ? 'no clean way in; ' : '') + r.ch.map(c => c.title).join('; '));
    if (r.ms > 8000) fail(r.tag, 'took ' + r.ms + ' ms');
    if (verbose || (exp && r.ch.length)) for (const c of r.ch) console.log('      ', c.sev, c.title);
    if (sides && !allT) {
      let met = 0;
      for (let i = 0; i < FX[k].ll.length; i++) { const q = run(k, tid, i); if (q && !q.fit.missAccess) met++; }
      console.log('  road side met on', met, 'of', FX[k].ll.length, 'sides');
    }
  }
}
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
