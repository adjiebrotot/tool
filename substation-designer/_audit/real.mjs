/* Real substations rebuilt through the builder's own steps (real/README.md): every step must still be taken, every
   piece must still stand where the drawing or the aerial has it (real/places.json, metres on the site), and the
   findings must be the ones the README explains. No browser.
   node substation-designer/_audit/real.mjs [name ...] [--save folder]   (--save writes each design for the Open button)
   The designs kept in real/designs (open them with the Open button) must open to the same places.
   After a change to a rebuild that was checked against its source again: --places writes real/places.json and real/designs. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url)), REAL = join(HERE, 'real'), FILE = join(REAL, 'places.json');
const NAMES = ['vine', 'bicker-fen', 'twinstead', 'neerabup', 'black-walnut', 'walterstown', 'triton'];
const args = process.argv.slice(2), one = args[0] === '--one' ? args[1] : null;
const opt = k => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };

if (one) {   // (each in a process of its own: a design's ids count up from the first one built)
  const { B, C, M, layout } = await import('./real/hand.mjs'), h = (await import('./real/' + one + '.mjs')).default;
  const { runChecks } = await import(B + 'checks.js'), { ruleIssues } = await import(B + 'rules.js');
  const saved = args[2] === '--saved', d = M.normalise(saved ? JSON.parse(readFileSync(join(REAL, 'designs', one + '.json'), 'utf8')) : JSON.parse(JSON.stringify(h.d))), L = layout(d), pts = C.points(L), r = v => Math.round(v * 100) / 100, at = {};
  for (const R of Object.values(L.els)) { const p = R.toWorld([0, R.el.x || 0, 0]); at[R.el.id + ' ' + (R.el.desig || R.el.type) + ' ' + ((R.bay && R.bay.name) || '')] = [r(p[0]), r(p[1])]; }
  for (const i of d.items) if (i.x != null) at[i.id + ' ' + (i.desig || i.type)] = [r(i.x), r(i.y)];
  let nan = 0; JSON.stringify(L.prims, (k, v) => { if (typeof v === 'number' && !Number.isFinite(v)) nan++; return v; });
  const found = {}; for (const c of runChecks(L, d, ruleIssues(d, L))) if (c.sev === 'error') found[c.code] = (found[c.code] || 0) + 1;
  process.stdout.write(JSON.stringify({ steps: h.steps.length, missed: h.missed, nan, at, found, points: pts.length, design: d }));
} else {
  const named = args.filter(a => NAMES.includes(a)), dir = opt('--save'), keep = args.includes('--places');
  const was = JSON.parse(readFileSync(FILE, 'utf8')), now = Object.assign({}, was); let failed = 0;
  for (const n of named.length ? named : NAMES) {
    const go = (...a) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--one', n, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 }), run = go();
    if (run.status) { failed++; console.log('  FAIL ' + n + '\n' + run.stderr); continue; }
    const q = JSON.parse(run.stdout), bad = q.missed.map(m => 'step not taken: ' + m);
    if (q.nan) bad.push(q.nan + ' figures in the drawing are not numbers');
    if (dir) { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, n + '.json'), JSON.stringify(q.design)); }
    if (keep) { now[n] = { at: q.at, found: q.found }; mkdirSync(join(REAL, 'designs'), { recursive: true }); writeFileSync(join(REAL, 'designs', n + '.json'), JSON.stringify(q.design)); }
    const kept = go('--saved'), k2 = kept.status ? null : JSON.parse(kept.stdout);
    if (!k2 || k2.nan || JSON.stringify(k2.at) !== JSON.stringify(q.at)) bad.push('real/designs/' + n + '.json does not open to the same places');
    const ref = now[n] || { at: {}, found: {} };
    for (const k of new Set([...Object.keys(ref.at), ...Object.keys(q.at)])) {
      const a = ref.at[k], b = q.at[k];
      if (!a || !b) bad.push(k + (a ? ' is gone' : ' is not in places.json')); else if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.05) bad.push(k + ' stands at ' + b + ', its source has it at ' + a);
    }
    for (const c of new Set([...Object.keys(ref.found), ...Object.keys(q.found)])) if ((ref.found[c] || 0) !== (q.found[c] || 0)) bad.push('error finding ' + c + ': ' + (q.found[c] || 0) + ', expected ' + (ref.found[c] || 0));
    if (bad.length) failed++;
    console.log((bad.length ? '  FAIL ' : '  ok   ') + n.padEnd(13) + q.steps + ' steps, ' + Object.keys(q.at).length + ' pieces' + bad.slice(0, 12).map(b => '\n        ' + b).join(''));
  }
  // Line gantries of another kind in a ready design: one of a row tubular, all on one column
  if (!named.length) {
    const { M, layout } = await import('./real/hand.mjs'), G = await import('../builder/js/generator.js'), { runChecks } = await import('../builder/js/checks.js'), { ruleIssues } = await import('../builder/js/rules.js'), bad = [];
    for (const [id, all, P] of [['bh400', false, { style: 'tubular' }], ['zone132', true, { style: 'tubular', cols: 'one' }], ['ren132', true, { style: 'hsec', cols: 'one' }]]) {
      const d = M.normalise(G.generate(G.TEMPLATES.find(t => t.id === id).o)), g = d.yards[0].bays.flatMap(b => b.eq).filter(e => e.type === 'gantry');
      for (const e of all ? g : g.slice(0, 1)) e.P = Object.assign({}, e.P, P);
      const L = layout(d);
      for (const c of runChecks(L, d, ruleIssues(d, L))) if (c.sev === 'error') bad.push(id + ' ' + JSON.stringify(P) + ': ' + c.title);
    }
    if (bad.length) failed++;
    console.log((bad.length ? '  FAIL ' : '  ok   ') + 'line gantries of other kinds' + bad.map(b => '\n        ' + b).join(''));
  }
  if (keep) writeFileSync(FILE, JSON.stringify(now).replace(/(\],|"at":\{)"/g, '$1\n"') + '\n');
  console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);
}
