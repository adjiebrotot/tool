// A piece of plant with a bay of its own, on every voltage level of every template (builder/js/sldedit.js,
// arrange.js). No browser.
//
// Each type is put on the first busbar of every yard on the diagram and the plan arranged. That must leave
// no error finding the template did not have, no two pieces, buildings, roads or bends of a road on the
// same ground, no kiosk, lamp or camera pole in a bay's equipment, no cable from a switchgear hall through
// plant, and nothing on the soakaway. A type a yard does not take (gas-to-air bushings outdoors) is left
// out there.
//
//   node substation-designer/_audit/plant.mjs [template ...] [type ...] [--verbose]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const B = join(ROOT, 'builder', 'js') + '/';
const { normalise, clone, PLANT } = await import(B + 'model.js');
const { DEFS } = await import(B + 'library.js');
const { layout } = await import(B + 'layout.js');
const { sldScene } = await import(B + 'sld.js');
const SL = await import(B + 'sldedit.js');
const { arrange } = await import(B + 'arrange.js');
const { refit, keepDiagonal } = await import(B + 'refit.js');
const { layoutPlant } = await import(B + 'generator.js');
const { runChecks } = await import(B + 'checks.js');
const { ruleIssues, groundOf, overlapArea } = await import(B + 'rules.js');
const { sdist } = await import(B + 'plot.js');
const { isTx } = await import(B + 'windings.js');

const T = JSON.parse(readFileSync(join(ROOT, 'builder', 'templates.json'), 'utf8'));
const args = process.argv.slice(2), verbose = args.includes('--verbose'), named = args.filter(a => !a.startsWith('--'));
const TYPES = PLANT.filter(t => DEFS[t] && t !== 'gab' && t !== 'tx3'), sites = named.filter(a => T[a]), types = named.filter(a => PLANT.includes(a));
for (const a of named) if (!T[a] && !PLANT.includes(a)) { console.log('No template or plant called ' + a); process.exit(1); }
// (a bank's connection at 400 kV: 52 mm short of the steel under its arrester, before this audit)
const KNOWN = { 'bh400 capbank': /^wire-steel / };
let failed = 0, n = 0;
const found = d => { const S = layout(d); return runChecks(S, d, ruleIssues(d, S)); };
const text = c => c.code + ' ' + c.title;
// What a kiosk or a pole stands in, by the pieces drawn low down (m), square to the axes
const box = q => (q.k === 'box' ? [q.c[0] - q.s[0] / 2, q.c[1] - q.s[1] / 2, q.c[0] + q.s[0] / 2, q.c[1] + q.s[1] / 2, q.c[2] - q.s[2] / 2] : q.k === 'cyl' || q.k === 'ins' ? [q.p[0] - q.r, q.p[1] - q.r, q.p[0] + q.r, q.p[1] + q.r, q.p[2]] : null);
function stoodIn(d) {
  const S = layout(d), out = new Set(), low = q => !q.only2d && !q.planOnly && !['stone', 'earth', 'cable', 'cond'].includes(q.m);
  const eq = S.prims.filter(q => S.els[q.o] && low(q)).map(q => [q.o, box(q)]).filter(q => q[1] && q[1][4] < 2);
  for (const R of Object.values(S.items)) {
    if (!['kiosk', 'light', 'cctv'].includes(R.item.type)) continue;
    const own = S.prims.filter(q => q.o === R.item.id && low(q)).map(box).filter(b => b && b[4] < 2 && b[4] > -0.2), lo = i => Math.min(...own.map(b => b[i])) + 0.02, hi = i => Math.max(...own.map(b => b[i])) - 0.02;
    const w = [lo(0), lo(1), hi(2), hi(3)];
    for (const [o, b] of eq) if (b[0] < w[2] && b[2] > w[0] && b[1] < w[3] && b[3] > w[1]) out.add('stood-in ' + R.item.desig + ' in ' + S.els[o].el.desig + ' of ' + (S.els[o].bay || {}).name);
  }
  // (a switchgear hall's cable comes up beside open-air plant, never through it or another piece)
  const plots = Object.values(S.items).filter(R => PLANT.includes(R.item.type)).map(R => [R, groundOf(R)]);
  for (const B of S.bays) for (const c of (B.indoor && B.cables) || []) for (const [R, pg] of plots) {
    const f = B.bay.feeds, own = f && f.item === R.item.id;
    if (own && (isTx(R.item.type) || R.term[f.w + 'Cable'])) continue;   // (into its cable box)
    if (c.pts.some((p, i) => i && [0, 0.25, 0.5, 0.75, 1].some(t => sdist([0, 1].map(j => c.pts[i - 1][j] + (p[j] - c.pts[i - 1][j]) * t), pg) > 0.1))) out.add('stood-in cable of ' + B.bay.name + ' in ' + R.item.desig);
  }
  // (nothing stands on the soakaway or its separator, and no road runs over them)
  const D = S.site && S.site.drain;
  for (const [x, y, w, h] of D ? [D.soakaway, D.separator] : []) for (const R of Object.values(S.items)) {
    if (!['road', 'light', 'cctv', 'kiosk', ...PLANT].includes(R.item.type)) continue;
    if (overlapArea([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], groundOf(R)) > 0.02) out.add('stood-in ' + R.item.desig + ' in the soakaway');
  }
  return [...out];
}
for (const k of sites.length ? sites : Object.keys(T)) {
  const was = new Set(found(normalise(clone(T[k].design))).filter(c => c.sev === 'error').map(text));
  const in0 = new Set(stoodIn(normalise(clone(T[k].design))));
  for (const type of types.length ? types : TYPES) {
    const d = normalise(clone(T[k].design)), put = [];
    for (const y of d.yards.slice()) {
      if (!y.buses.length) continue;
      const sig = SL.sigOf(d), before = clone(d);
      const t = SL.dropTarget(d, sldScene(layout(d), d).hit, { kind: 'item', type }, { m: [1e5, 0], o: y.buses[0].id, kind: 'sld' });
      if (t.warn) { if (verbose) console.log('  ' + k + ' ' + type + ' on ' + y.name + ': ' + t.warn); continue; }
      SL.applyDrop(d, { kind: 'item', type }, t);
      const S0 = layoutPlant(before); SL.track(d, sig, true); refit(d, before, S0, true); keepDiagonal(d, S0, layoutPlant(d));
      put.push(y.name);
    }
    if (!put.length) continue;
    const t0 = Date.now(); arrange(d, { kiosks: true });
    const list = found(normalise(d)), bad = list.filter(c => c.sev === 'error' && !was.has(text(c)) && !(KNOWN[k + ' ' + type] || /^$/).test(text(c)));
    for (const t of stoodIn(d)) if (!in0.has(t)) bad.push({ code: 'stood-in', title: t.slice(9), text: '' });
    n++; if (bad.length) failed++;
    console.log((bad.length ? '  FAIL ' : '  ok   ') + k.padEnd(9) + type.padEnd(9) + put.length + ' yards ' + String(Date.now() - t0).padStart(5) + ' ms' + (bad.length ? '  ' + bad.map(c => text(c) + ' :: ' + c.text).join(' | ') : ''));
    if (verbose) for (const c of list.filter(c => c.sev === 'warn')) console.log('        ' + text(c));
  }
}
console.log(failed ? failed + ' of ' + n + ' failed' : 'all ' + n + ' passed');
process.exit(failed ? 1 : 0);
