/* What an edit leaves alone is taken from what was built before (builder/js/keep.js), and what a
   sheet drew of it from what it drew before (project.js, sheet.js). This holds a run of edits on the
   ready designs to the same design laid out, checked and drawn from nothing. No browser.

     node substation-designer/_audit/incremental.mjs [template ...] [--edits n]

     layout     the same primitives, labels and measures, in the same order
     findings   the same rules and checks
     drawings   the same SVG, character for character, of the plan, the diagram and the sections
     frozen     nothing writes to a primitive a layout has handed out: each is frozen as it comes
     kept       an edit to one piece leaves most primitives the very same objects, which is what the
                drawings and the 3D view save their work by
     worker     what the page's worker sends back (asideworker.js) is plain data that survives the trip */

const J = new URL('../builder/js/', import.meta.url).href;
const { keeping } = await import(J + 'keep.js');
const { layout } = await import(J + 'layout.js');
const { ruleIssues } = await import(J + 'rules.js');
const { runChecks } = await import(J + 'checks.js');
const { refit } = await import(J + 'refit.js');
const { draw, viewsOf } = await import(J + 'sheet.js');
const { generate, TEMPLATES } = await import(J + 'generator.js');
const { normalise } = await import(J + 'model.js');
const { DEFS } = await import(J + 'library.js');
const E = await import(J + 'edit.js');

const args = process.argv.slice(2), at = args.indexOf('--edits'), EDITS = at >= 0 ? +args[at + 1] : 14;
const only = args.filter((a, i) => !a.startsWith('--') && (at < 0 || i !== at + 1));
const clone = o => JSON.parse(JSON.stringify(o));
const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v); } };

// Where two things first differ, or null
function diff(a, b, path = '', seen = new Map()) {
  if (a === b || (typeof a === 'function' && typeof b === 'function')) return null;
  if (typeof a !== typeof b || typeof a !== 'object' || !a || !b) return a !== a && b !== b ? null : path + ': ' + String(a).slice(0, 60) + ' against ' + String(b).slice(0, 60);
  if (seen.get(a) === b) return null;
  seen.set(a, b);
  if (a instanceof Map || a instanceof Set) { a = [...a]; b = [...b]; }
  if (Array.isArray(a) && a.length !== b.length) return path + ': ' + a.length + ' against ' + b.length;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return path + ': other keys';
  for (const k of ka) { const r = diff(a[k], b[k], path + '.' + k, seen); if (r) return r; }
  return null;
}
const plain = v => JSON.stringify(v);

// One change after another, each on what the last one left. one: a change to a single piece
const pick = (l, i) => l[(i * 7 + 3) % l.length];
const CHANGES = [
  { one: true, name: 'move plant', f: (d, i) => { const it = pick(d.items.filter(q => !DEFS[q.type].route), i); it.x += 1 + i % 3; it.y -= i % 2; } },
  { one: true, name: 'move equipment', f: (d, i) => { const b = pick(d.yards.flatMap(y => y.bays).filter(b => b.eq.length > 1), i); if (b) b.eq[1].x += 0.3; } },
  { one: true, name: 'add plant', f: (d, i) => E.addItem(d, ['mast', 'kiosk', 'ner'][i % 3], 12 + i, 14, { noCheck: true }) },
  { name: 'add a bay', f: (d, i) => E.addBay(d, pick(d.yards, i).id, ['line', 'cable'][i % 2], {}) },
  { one: true, name: 'delete equipment', f: (d, i) => { const b = pick(d.yards.flatMap(y => y.bays).filter(b => b.eq.length > 2), i); if (b) b.eq.splice(1, 1); } },
  { name: 'a wider bay', f: (d, i) => { const b = pick(d.yards.flatMap(y => y.bays), i); if (b) b.W = 14; } },
  { one: true, name: 'turn plant', f: (d, i) => { const it = pick(d.items.filter(q => !DEFS[q.type].route), i + 2); it.rot = ((it.rot || 0) + 90) % 360; } },
  { name: 'move a switchyard', f: (d, i) => { pick(d.yards, i).x += 1; } },
  { name: 'earthwires and lightning lines', f: d => { d.site.ewLink = !d.site.ewLink; d.draw.tl = !d.draw.tl; } },
  { name: 'a phase spacing', f: (d, i) => { const y = pick(d.yards, i); y.fig = Object.assign({}, y.fig, { p: 2.6 + i / 50 }); } },
];

let bad = 0;
for (const t of TEMPLATES.filter(t => !only.length || only.includes(t.id))) {
  let d = normalise(generate(t.o)), S0 = layout(d), n = 0, drawn = 0, same = 1;
  const say = (i, what) => { bad++; console.log('  ' + t.id + ', change ' + (i + 1) + ' (' + CHANGES[i % CHANGES.length].name + '): ' + what); };
  for (const p of S0.prims) freeze(p);
  for (let i = 0; i < EDITS; i++) {
    const C = CHANGES[i % CHANGES.length], nd = clone(d);
    try { C.f(nd, i); refit(nd, d, S0); } catch (e) { if (/read only|not extensible/.test(e.message)) say(i, e.message); continue; }
    let S, F, r;
    try {
      S = layout(nd);
      const rules = ruleIssues(nd, S), list = runChecks(S, nd, rules), views = viewsOf(S, nd).map(v => v.id).filter((v, j) => v !== 'plan' && j % 6 === i % 6);
      const svgs = ['plan', 'sld', ...views].map(v => [v, draw(S, nd, v, {}).svg]);
      if (plain(structuredClone({ list, dev: S.dev })) !== plain({ list, dev: S.dev })) say(i, 'the findings do not survive the worker');
      keeping(false);
      F = layout(nd);
      const rules2 = ruleIssues(nd, F), list2 = runChecks(F, nd, rules2);
      r = diff(S.prims, F.prims, 'prims') || diff(S, F) || diff(rules, rules2, 'rules') || diff(list, list2, 'checks');
      if (r) say(i, 'not as from nothing: ' + r);
      for (const [v, svg] of svgs) { drawn++; const w = draw(F, nd, v, {}).svg; if (w !== svg) { let k = 0; while (w[k] === svg[k]) k++; say(i, v + ' drawn otherwise: ' + svg.slice(Math.max(0, k - 40), k + 60)); } }
    } catch (e) { say(i, e.message); } finally { keeping(true); }
    if (!S) continue;
    if (C.one) { const was = new Set(S0.prims), k = S.prims.filter(p => was.has(p)).length / S.prims.length; if (k < same) same = k; if (k < 0.6) say(i, 'only ' + Math.round(k * 100) + '% of the primitives kept'); }
    for (const p of S.prims) freeze(p);
    n++; d = nd; S0 = S;
  }
  console.log(t.id + ': ' + n + ' changes, ' + drawn + ' drawings, at least ' + Math.round(same * 100) + '% kept through a change to one piece');
}
console.log(bad ? bad + ' differences' : 'All as laid out and drawn from nothing.');
process.exit(bad ? 1 : 0);
