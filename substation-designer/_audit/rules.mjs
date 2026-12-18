/* Regression suite for the connection and containment rules (builder/js/rules.js, checks.js):
   each rule is broken once on a Quick Builder design and the finding (rule id and level) is
   asserted; the untouched design must not show it; every template must come out with no
   finding at all and no check error.

     node substation-designer/_audit/rules.mjs [--verbose]       needs a static server (PORT, default 8765)

   Exit code 1 on any failed assertion or page error. */

import pw from '/opt/node22/lib/node_modules/playwright/index.js';

const verbose = process.argv.includes('--verbose');
const PORT = process.env.PORT || 8765;
const browser = await pw.chromium.launch();
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/substation-designer/builder/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.SDB && window.SDB.S);

const res = await page.evaluate(async () => {
  const G = await import('./js/generator.js'), { layout } = await import('./js/layout.js'), R = await import('./js/rules.js');
  const { runChecks } = await import('./js/checks.js'), E = await import('./js/edit.js'), M = await import('./js/model.js'), { DEFS } = await import('./js/library.js');
  const out = [];
  const ok = (name, pass, detail) => out.push({ name, pass: !!pass, detail: pass ? '' : detail || '' });
  const gen = id => G.generate(G.TEMPLATES.find(t => t.id === id).o);
  const find = (d, rule, level) => R.ruleIssues(d, layout(d)).filter(f => f.rule === rule && (!level || f.level === level));
  const bay = (d, kind, n = 0, yi = 0) => d.yards[yi].bays.filter(b => b.kind === kind)[n];
  const el = (b, type, desig) => b.eq.find(e => e.type === type && (!desig || e.desig === desig));
  const del = (b, e) => { b.eq.splice(b.eq.indexOf(e), 1); };
  // One case: the base has no such finding, the broken design has it at the level named
  const T = (name, base, mut, rule, level) => {
    try {
      const d0 = gen(base);
      const had = find(d0, rule).length;
      const d = gen(base); mut(d);
      const got = find(d, rule, level);
      ok(name + ' [' + rule + ' ' + level + ']', !had && got.length, had ? 'the untouched design already shows ' + rule : 'no ' + level + ' ' + rule + ' (found: ' + R.ruleIssues(d, layout(d)).map(f => f.rule).join(',') + ')');
    } catch (e) { ok(name, false, String(e && e.stack || e)); }
  };
  const addEl = (d, b, type, x, extra = {}) => { const e = M.newEl(d, type, x, extra); b.eq.push(e); return e; };

  // ---- Connections
  T('breaker straight on a busbar', 'dbb150', d => { const b = bay(d, 'line'); el(b, 'cb').bus = d.yards[0].buses[0].id; }, 'bus-tie', 'block');
  T('CT, sealing end, trap or gantry on a busbar', 'dbb150', d => { el(bay(d, 'line'), 'gantry').bus = d.yards[0].buses[0].id; }, 'bus-tie', 'block');
  T('arrester on a busbar', 'dbb150', d => { el(bay(d, 'line'), 'sa').bus = d.yards[0].buses[0].id; }, 'bus-arrester', 'warn');
  T('breaker with no bus disconnector', 'zone132', d => { const b = bay(d, 'line'); b.eq.filter(e => e.type === 'ds' && e.bus).forEach(e => del(b, e)); }, 'isolate-bus', 'warn');
  T('line breaker with no line disconnector', 'zone132', d => { const b = bay(d, 'line'); del(b, el(b, 'ds', 'Q9')); }, 'isolate-line', 'warn');
  T('earthing switch on a disconnector with no bus disconnector behind it', 'zone132', d => { const b = bay(d, 'line'); b.eq.filter(e => e.bus).forEach(e => del(b, e)); el(b, 'ds', 'Q9').P.es = 'a'; }, 'es-live', 'block');
  T('standalone earthing switch with no disconnector to the bus', 'zone132', d => { const b = bay(d, 'line'); b.eq.filter(e => e.type === 'ds').forEach(e => del(b, e)); addEl(d, b, 'es', 1); }, 'es-live', 'block');
  T('line earthing switch with no line disconnector', 'zone132', d => { const b = bay(d, 'line'); del(b, el(b, 'ds', 'Q9')); addEl(d, b, 'es', el(b, 'ct').x + 2); }, 'es-line', 'warn');
  T('CT past the line disconnector', 'zone132', d => { const b = bay(d, 'line'); el(b, 'ct').x = el(b, 'ds', 'Q9').x + 2; }, 'ct-zone', 'warn');
  T('line VT between the breaker and the line disconnector', 'zone132', d => { const b = bay(d, 'line'); el(b, 'cvt').x = el(b, 'ct').x + 0.6; }, 'vt-line', 'warn');
  T('VT on the busbar side of the breaker', 'zone132', d => { const b = bay(d, 'line'); el(b, 'cvt').x = el(b, 'cb').x - 2; }, 'line-side', 'warn');
  T('line trap on the busbar side of the breaker', 'zone132', d => { const b = bay(d, 'line'); addEl(d, b, 'lt', el(b, 'cb').x - 2); }, 'trap-bus-side', 'block');
  T('line trap with no CVT', 'zone132', d => { const b = bay(d, 'line'); del(b, el(b, 'cvt')); addEl(d, b, 'lt', el(b, 'sa').x + 0.5); }, 'trap-no-cvt', 'warn');
  T('line trap on the line side of its CVT', 'zone132', d => { const b = bay(d, 'line'); addEl(d, b, 'lt', el(b, 'cvt').x + 1.2); }, 'trap-order', 'warn');
  T('equipment past the gantry', 'zone132', d => { const b = bay(d, 'line'); addEl(d, b, 'ct', el(b, 'gantry').x + 3); }, 'past-end', 'block');
  T('arrester inboard of the line disconnector', 'zone132', d => { const b = bay(d, 'line'); el(b, 'sa').x = el(b, 'ct').x + 0.6; }, 'arrester-entry', 'warn');
  T('arrester far from the transformer', 'zone132', d => { const it = d.items.find(i => i.type === 'tx'); it.x += 50; }, 'arrester-far', 'warn');
  T('transformer bay with no arrester', 'zone132', d => { const b = bay(d, 'tx'); del(b, el(b, 'sa')); }, 'tx-no-arrester', 'warn');
  T('coupler with no disconnector on one side', 'dbb150', d => { const b = bay(d, 'coupler'); del(b, el(b, 'ds', 'Q2')); }, 'coupler-ds', 'warn');
  T('coupler tied to one busbar', 'dbb150', d => { const b = bay(d, 'coupler'); el(b, 'ds', 'Q2').bus = el(b, 'ds', 'Q1').bus; }, 'coupler-one-bus', 'warn');
  T('gantry in a bus coupler', 'dbb150', d => { addEl(d, bay(d, 'coupler'), 'gantry', 40); }, 'wrong-bay', 'block');
  T('CVT in a bus coupler', 'dbb150', d => { addEl(d, bay(d, 'coupler'), 'cvt', 30); }, 'unusual-bay', 'warn');
  T('line trap in a transformer bay', 'zone132', d => { addEl(d, bay(d, 'tx'), 'lt', 30); }, 'wrong-bay', 'block');
  T('second breaker in a bay', 'zone132', d => { addEl(d, bay(d, 'line'), 'cb', 20); }, 'too-many', 'block');
  T('equipment in a future bay', 'dbb150', d => { addEl(d, bay(d, 'spare'), 'ds', 1); }, 'spare-holds', 'warn');
  T('a span from outside the bay', 'dbb150', d => { const b = bay(d, 'line'); el(b, 'ds', 'Q2').link = { from: 'nowhere' }; }, 'link-lost', 'block');
  T('transformer fed from the wrong voltage', 'zone132', d => { d.items.find(i => i.type === 'tx').P.hv = 33; }, 'feed-kv', 'block');
  T('two bays on one winding', 'zone132', d => { const t = d.yards[0].bays.filter(b => b.kind === 'tx'); t[1].feeds = Object.assign({}, t[0].feeds); }, 'feed-twice', 'block');
  T('a bay feeding a building', 'zone132', d => { bay(d, 'tx').feeds = { item: d.items.find(i => i.type === 'bld').id, w: 'hv' }; }, 'feed-type', 'block');
  T('HV winding fed by nothing', 'zone132', d => { delete bay(d, 'tx').feeds; }, 'winding-unfed', 'warn');
  // (the indoor switchboard's incomers take the LV cable boxes: with them cut off, nothing does)
  T('LV cable box with nowhere to go', 'dist66', d => { for (const b of d.yards.flatMap(y => y.bays)) if (b.feeds && b.feeds.w === 'lv') delete b.feeds; }, 'winding-unfed', 'warn');
  // An indoor switchboard's panels (dist66, 11 kV metal-clad): outdoor plant refused, CTs off the
  // busbars, an incomer fed by its transformer at its own voltage
  const board = d => d.yards.find(y => y.indoor), panel = (d, kind) => board(d).bays.find(b => b.kind === kind && !b.inline);
  T('outdoor plant in a switchboard panel', 'dist66', d => { addEl(d, panel(d, 'cable'), 'gantry', 2); }, 'wrong-bay', 'block');
  T('panel CTs tied to the busbar', 'dist66', d => { const b = panel(d, 'cable'); el(b, 'ct').bus = board(d).buses[0].id; }, 'bus-tie', 'block');
  T('two breakers in one panel', 'dist66', d => { addEl(d, panel(d, 'cable'), 'cb', 2, { desig: 'Q01' }); }, 'too-many', 'block');
  T('incomer fed by nothing', 'dist66', d => { delete panel(d, 'tx').feeds; }, 'no-feed', 'warn');
  T('incomer on a winding of another voltage', 'dist66', d => { d.items.find(i => i.id === panel(d, 'tx').feeds.item).P.lv = 33; }, 'feed-kv', 'block');
  // The end of a transformer's bay against its winding's connection, HV and LV (zone132: HV open
  // bushings, LV cable box at 33 kV, the incomers ending at sealing ends)
  const lvInc = d => d.yards.flatMap(y => y.bays).find(b => b.feeds && b.feeds.w === 'lv');
  T('LV incomer at sealing ends, LV bushings open', 'zone132', d => { d.items.filter(i => i.type === 'tx').forEach(i => { i.P.lvTerm = 'bush'; }); }, 'end-mismatch', 'warn');
  T('LV incomer at a gantry, LV cabled', 'zone132', d => { const b = lvInc(d), x = el(b, 'cse'); x.type = 'gantry'; x.desig = 'G1'; }, 'end-mismatch', 'warn');
  T('HV bay at sealing ends, HV bushings open', 'zone132', d => { const b = bay(d, 'tx'); addEl(d, b, 'cse', el(b, 'sa').x + 2.5); }, 'end-mismatch', 'warn');
  const ner = (vector, x) => d => { const t = d.items.find(i => i.type === 'tx'); t.P.vector = vector; d.items.push({ id: 'n1', type: 'ner', x: t.x + x, y: t.y + 12, rot: 0, desig: 'NER1', P: { un: t.P.hv || 132 } }); };
  T('earthing resistor on a Dd transformer', 'zone132', ner('Dd0', 0), 'ner-no-neutral', 'block');
  T('earthing resistor far from any transformer', 'zone132', ner('YNd1', 120), 'ner-alone', 'warn');
  T('earthing resistor at the wrong voltage', 'zone132', d => { ner('YNd1', 0)(d); d.items.find(i => i.id === 'n1').P.un = 11; }, 'ner-kv', 'warn');
  // A neutral earthing resistor on a YN winding, by it: nothing to say
  { const d = gen('zone132'), t = d.items.find(i => i.type === 'tx'); d.items.push({ id: 'n1', type: 'ner', x: t.x, y: t.y + 12, rot: 0, desig: 'NER1', P: { un: 132 } }); const f = R.ruleIssues(d, layout(d)).filter(f => /^ner/.test(f.rule)); ok('earthing resistor by a YN transformer is fine', !f.length, f.map(x => x.rule).join()); }

  // ---- Containment on the site
  const site = (name, base, items, rule, level) => T(name, base, d => { d.items.push(...items(d)); }, rule, level);
  const tx0 = d => d.items.find(i => i.type === 'tx');
  site('transformer on a transformer', 'zone132', d => [{ id: 'x1', type: 'tx', x: tx0(d).x + 1, y: tx0(d).y, rot: tx0(d).rot, desig: 'TR9', P: {} }], 'stands-on', 'block');
  site('building on a bay', 'zone132', d => { const b = d.yards[0].bays[1]; return [{ id: 'x1', type: 'bld', x: d.yards[0].x + (b.col + 0.5) * 20, y: d.yards[0].y + 20, rot: 0, desig: 'B9', P: {} }]; }, 'in-bay', 'block');
  site('road into a transformer', 'zone132', d => [{ id: 'x1', type: 'road', x: tx0(d).x, y: tx0(d).y, rot: 0, desig: 'RD9', P: { L: 20, W: 5 } }], 'road-over', 'block');
  {
    const d = gen('zone132');
    d.items.push({ id: 'x1', type: 'road', x: 5, y: -60, rot: 0, desig: 'RD9', P: { L: 20, W: 5 } }, { id: 'x2', type: 'trench', x: 5, y: -60, rot: 90, desig: 'W9', P: { L: 12, W: 0.9 } });
    const S = layout(d);
    ok('trench across a road gets buried ducts', S.items.x2.out.prims.some(q => q.m === 'duct') && !find(d, 'trench-road').length, 'missing automatic crossing');
  }
  { const d = gen('zone132'); d.items.push({ id: 'x1', type: 'road', x: 5, y: -60, rot: 0, desig: 'RD9', P: { L: 20, W: 5 } }, { id: 'x2', type: 'trench', x: 5, y: -60, rot: 90, desig: 'W9', P: { L: 12, W: 0.9 } }, { id: 'x3', type: 'duct', x: 5, y: -60, rot: 90, desig: 'DC9', P: { L: 8 } }); ok('trench across a road in a duct crossing is fine', !find(d, 'trench-road').length, 'still flagged'); }
  site('fire wall by nothing', 'zone132', () => [{ id: 'x1', type: 'fw', x: 5, y: -80, rot: 0, desig: 'FW9', P: {} }], 'alone', 'warn');
  T('building taller than the busbar under it', 'zone132', d => { const y = d.yards[0]; d.items.push({ id: 'x1', type: 'bld', x: y.x + 10, y: y.y, rot: 0, desig: 'B9', P: { L: 6, W: 6, H: 30 } }); }, 'under-wire', 'warn');
  T('a tall kiosk close to live parts', 'zone132', d => { const S = layout(d), c = S.els[el(bay(d, 'line'), 'cb').id], v = c.toWorld(Object.values(c.term[0])[0]); d.items.push({ id: 'x1', type: 'kiosk', x: v[0], y: v[1], rot: 0, desig: 'K9', P: { L: 1.2, W: 0.6, H: 3.5, base: 0 } }); }, 'live-near', 'warn');
  T('a bay no kiosk serves', 'zone132', d => { for (const k of d.items) if (k.type === 'kiosk') k.bays = (k.bays || []).filter(id => id !== bay(d, 'line').id); }, 'no-kiosk', 'warn');
  { const d = gen('zone132'), n0 = find(d, 'cut-off').length; d.items.push({ id: 'x1', type: 'kiosk', x: 3, y: -90, rot: 0, desig: 'K9', P: {} }); ok('a kiosk the trench network does not reach [cut-off warn]', find(d, 'cut-off', 'warn').length === n0 + 1, 'count did not grow'); }

  // ---- A correct design shows none of the rule findings its bays could trigger
  { const d = M.blankDesign(); const yid = E.addYard(d, 132, [20, 40]); d.yards[0].scheme = 'dbb'; E.addBus(d, yid); for (const k of ['line', 'cable', 'coupler']) E.addBay(d, yid, k);
    const f = R.ruleIssues(d, layout(d)).filter(f => f.rule !== 'no-kiosk');
    ok('a hand built yard (line, cable, coupler) breaks no rule', !f.length, f.map(x => x.rule + ' ' + x.title).join('; ')); }
  { const d = M.blankDesign(); const yid = E.addYard(d, 132, [20, 40]); E.addBay(d, yid, 'tx');
    const f = R.ruleIssues(d, layout(d)).filter(f => !['winding-unfed', 'no-kiosk'].includes(f.rule)); ok('a hand built transformer bay breaks no rule (LV not drawn is a choice)', !f.length, f.map(x => x.rule + ' ' + x.title).join('; ')); }

  // ---- A transformer's connections: the Quick Builder's other choices come out clean, and a
  // connection changed in Properties (edit.js retermTx) takes its bays with it, there and back
  for (const [id, o] of [['zone132', { lvConn: 'bush' }], ['zone132', { hvConn: 'cable', lvConn: 'cable' }], ['sec132', { hvConn: 'cable' }], ['bh400', { hvConn: 'cable' }], ['mtb220', { lvConn: 'cable' }]]) {
    const d = G.generate({ ...G.TEMPLATES.find(t => t.id === id).o, ...o }), f = R.ruleIssues(d, layout(d)).filter(f => f.level !== 'info' && f.rule !== 'cut-off');
    ok(id + ' built with ' + JSON.stringify(o) + ' breaks no rule', !f.length, f.map(x => x.rule + ' ' + x.title).join('; '));
  }
  for (const [id, k, v] of [['zone132', 'lvTerm', 'bush'], ['zone132', 'hvTerm', 'cable'], ['bh400', 'hvTerm', 'cable']]) {
    const d = gen(id), before = JSON.stringify(d.yards);
    const flip = val => { for (const it of d.items.filter(i => i.type === 'tx')) { const was = E.txCabled(d, it); it.P = Object.assign({}, it.P); if (val == null) delete it.P[k]; else it.P[k] = val; E.retermTx(d, it, was); } };
    flip(v);
    let f = R.ruleIssues(d, layout(d)).filter(f => f.level !== 'info' && f.rule !== 'cut-off');
    ok(id + ' with ' + k + ' ' + v + ' set in Properties breaks no rule', !f.length, f.map(x => x.rule + ' ' + x.title).join('; '));
    flip(null);
    f = R.ruleIssues(d, layout(d)).filter(f => f.level !== 'info' && f.rule !== 'cut-off');
    ok(id + ' with ' + k + ' put back breaks no rule', !f.length, f.map(x => x.rule + ' ' + x.title).join('; '));
    if (k === 'lvTerm') ok(id + ' incomers end as they did after ' + k + ' there and back', JSON.stringify(d.yards.map(y => y.bays.map(b => b.eq.map(e => e.type + e.desig)))) === JSON.stringify(JSON.parse(before).map(y => y.bays.map(b => b.eq.map(e => e.type + e.desig)))), 'the bays differ');
  }

  // ---- The questions the palette and a drop ask
  { const d = gen('zone132'), tb = bay(d, 'tx'), y = d.yards[0];
    ok('eqFits: line trap into a transformer bay is refused with the reason', R.eqFits(y, tb, 'lt') && R.eqFits(y, tb, 'lt').level === 'block' && /line bay/.test(R.eqFits(y, tb, 'lt').text), JSON.stringify(R.eqFits(y, tb, 'lt')));
    ok('eqFits: anything into a future bay is refused', R.eqFits(y, bay(d, 'spare'), 'ct').level === 'block', '');
    ok('eqFits: a second breaker is refused', R.eqFits(y, bay(d, 'line'), 'cb').level === 'block', '');
    ok('eqFits: CVT into a transformer bay is a warning', (R.eqFits(y, tb, 'cvt') || {}).level === 'warn', JSON.stringify(R.eqFits(y, tb, 'cvt')));
    ok('eqFits: a CT into a line bay with room is fine', R.eqFits(y, { kind: 'line', eq: [] }, 'ct') === null, '');
    ok('fitsWhere names the bay kinds', /line bays/.test(R.fitsWhere('lt')) && R.fitsWhere('bld') === null, R.fitsWhere('lt'));
    const S = layout(d), b = S.bays.find(q => q.bay.kind === 'line'), mid = [(b.strip[0][0] + b.strip[2][0]) / 2, (b.strip[0][1] + b.strip[2][1]) / 2];
    ok('itemFits: a building dropped into a bay is refused', (R.itemFits(d, S, 'bld', mid) || {}).level === 'block', JSON.stringify(R.itemFits(d, S, 'bld', mid)));
    ok('itemFits: a kiosk dropped into a bay is allowed', R.itemFits(d, S, 'kiosk', mid) === null, JSON.stringify(R.itemFits(d, S, 'kiosk', mid)));
    const sp = S.bays.find(q => q.bay.kind === 'spare');
    ok('itemFits: plant dropped into a future bay is refused', !sp || (R.itemFits(d, S, 'bld', [(sp.strip[0][0] + sp.strip[2][0]) / 2, (sp.strip[0][1] + sp.strip[2][1]) / 2]) || {}).level === 'block', 'spare strip not refused');
    let msg = ''; try { E.addEquipment(d, tb.id, 'lt'); } catch (e) { msg = e.message; }
    ok('edit.addEquipment refuses a part the bay cannot hold, with the reason', /line trap/i.test(msg), msg);
    msg = ''; try { E.addItem(d, 'bld', mid[0], mid[1]); } catch (e) { msg = e.message; }
    ok('edit.addItem refuses a drop into a bay, with the reason', /equipment area/.test(msg), msg);
    ok('newBlocks reports only what is new', R.newBlocks([], [{ level: 'block', rule: 'x', ids: ['a'] }]).length === 1 && R.newBlocks([{ level: 'block', rule: 'x', ids: ['a'] }], [{ level: 'block', rule: 'x', ids: ['a'] }]).length === 0, ''); }
  // An old saved design with a bay of an unknown kind loads and is not blocked
  { const d = gen('zone132'); bay(d, 'line').kind = 'custom'; const d2 = M.normalise(JSON.parse(JSON.stringify(d))); const f = R.ruleIssues(d2, layout(d2)).filter(f => f.level === 'block'); ok('a bay of an old, unknown kind is not blocked', !f.length, f.map(x => x.rule).join()); }

  // ---- Ratings, once the parts carry them
  if (DEFS.cb.params.some(p => p.k === 'Isc')) {
    const d = gen('zone132'); el(bay(d, 'line'), 'cb').P.Isc = 10; const f = runChecks(layout(d), d).filter(f => /breaking current/.test(f.title));
    ok('breaker under the fault level is an error', f.length && f[0].sev === 'error', 'no finding');
  } else out.push({ name: 'ratings: skipped (breaker has no Isc parameter yet)', pass: true, skip: true, detail: '' });

  // ---- Every template: no rule finding and no check error
  for (const t of G.TEMPLATES) {
    const d = G.generate(t.o), S = layout(d), f = R.ruleIssues(d, S);
    const errs = runChecks(S, d).filter(x => x.sev === 'error');
    ok('template ' + t.id + ': no rule finding, no check error', !f.length && !errs.length, f.concat(errs).map(x => (x.rule || '') + ' ' + x.title).join('; '));
  }
  return { out };
});

let bad = 0;
for (const r of res.out) {
  if (!r.pass) { bad++; console.log('FAIL  ' + r.name + (r.detail ? '\n        ' + r.detail : '')); }
  else if (verbose || r.skip) console.log((r.skip ? 'SKIP  ' : 'ok    ') + r.name);
}
console.log(`${res.out.length - bad} of ${res.out.length} assertions passed`);
if (errs.length) { console.log('page errors:\n  ' + errs.join('\n  ')); bad++; }
await browser.close();
process.exit(bad ? 1 : 0);
