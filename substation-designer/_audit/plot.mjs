/* The Quick Builder fitting designs into real plots: twelve substation outlines from OpenStreetMap
   (plots.json, © OpenStreetMap contributors, ODbL), each given to the builder as a plot drawn on
   the map, as "A plot I have" does.

     node substation-designer/_audit/plot.mjs [plot ...] [--all-templates] [--sides] [--verbose]

   Runs in Node, no browser. For each plot it builds the template that suits its size (every
   template with --all-templates), then lays the design out, runs the checks and asserts:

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
const verbose = args.includes('--verbose'), allT = args.includes('--all-templates'), sides = args.includes('--sides');
const want = args.filter(a => !a.startsWith('--'));
const FX = JSON.parse(readFileSync(here + 'plots.json', 'utf8')).plots;
// The template a plot of this size would usually hold
const forArea = A => A < 30000 ? 'dist66' : A < 70000 ? 'zone132' : A < 120000 ? 'dbb150' : 'bh400';
// Plots too small for their template: allowed to fall back (no roads) and to keep a warning
const TIGHT = new Set(['Datteln']);
const OFF = /outside the fence|runs off the land|too close to the fence|outside the land/;

let fails = 0;
const fail = (k, msg) => { fails++; console.log('  FAIL', k, msg); };
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const endsOf = it => { const r = (it.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), L = it.P.L; return [[it.x - c * L / 2, it.y - s * L / 2], [it.x + c * L / 2, it.y + s * L / 2]]; };

function run(k, tid, access) {
  const v = FX[k], t = G.TEMPLATES.find(x => x.id === tid), tag = k + ' ' + tid + (access >= 0 ? ' side ' + access : '');
  const t0 = Date.now();
  let d;
  try { d = G.generate(Object.assign({}, t.o, { siteMode: 'fixed', plot: { ll: v.ll, access, name: v.name } })); }
  catch (e) { fail(tag, 'threw: ' + e.message); return null; }
  const ms = Date.now() - t0, fit = G.lastFit;
  const dn = normalise(JSON.parse(JSON.stringify(d))), S = layout(dn);
  const ch = runChecks(S, dn, ruleIssues(dn, S)).filter(c => c.sev !== 'info');
  const off = ch.filter(c => OFF.test(c.title));
  const r = { tag, ms, fit, ch, off, d: dn, S };
  if (!fit) { fail(tag, 'no fit reported'); return r; }
  if (fit.ok && off.length) fail(tag, 'called a fit, but ' + off.map(c => c.title).join('; '));
  if (!fit.ok && !off.length) fail(tag, 'called short, yet nothing is outside the fence');
  // The land is the drawn outline, back on the map through site.geo
  const s = dn.site, back = P.llToXY(v.ll, s.geo);
  const miss = Math.max(...s.land.map(p => Math.min(...back.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))));
  if (!(miss < 0.05)) fail(tag, 'land corner ' + miss.toFixed(3) + ' m off the drawn outline');
  if (Math.abs(s.north - s.geo.a) > 1e-6) fail(tag, 'north arrow ' + s.north + ' against the map ' + s.geo.a);
  // The yard square to one of the plot's main directions (or north up)
  const dirs = P.mainDirs(back, 3).map(m => m.a * 180 / Math.PI);
  const off90 = a => { const x = ((a % 90) + 90) % 90; return Math.min(x, 90 - x); };
  // (the outline back on the plan is in the yard's frame: square means a direction at 0° or 90°)
  if (Math.abs(fit.angle) > 1e-6 && !dirs.some(a => off90(a) < 0.6)) fail(tag, 'yard at ' + fit.angle + '°, square to none of the plot\'s directions (' + dirs.map(a => a.toFixed(1)).join(', ') + ' on the plan)');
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
  } else if (!fit.noRoads && t.o.roads !== false) fail(tag, 'no entrance road or no gate');
  // The road side: met where the entrance road's centre line reaches the boundary within 12 m of it
  if (access >= 0 && !fit.missAccess && r.outer) {
    const da = segDist(r.outer.p, back[access], back[(access + 1) % back.length]);
    if (da > 12.05) fail(tag, 'said to meet the road side, but the entrance is ' + da.toFixed(1) + ' m from it');
  }
  return r;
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
