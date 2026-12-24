// node substation-designer/_audit/quickbuilder.mjs
// Measure the direction of each actual gantry after the site has been turned.
import assert from 'node:assert/strict';
import { generate, lastFit, spreadCircuits, circuitsFrom, QB_DEFAULTS, COMPASS } from '../builder/js/generator.js';
import { arrange } from '../builder/js/arrange.js';
import { normalise, isEnd } from '../builder/js/model.js';
import { layout } from '../builder/js/layout.js';
import { runChecks } from '../builder/js/checks.js';
import { fitPreview, footprint } from '../builder/js/ui/footprint.js';
import { itemFoot } from '../builder/js/rules.js';
import { cableRoutes } from '../builder/js/cables.js';

const group = (side, n, v = 'hv', type = 'ohl') => Array.from({ length: n }, () => ({ v, type, side }));
function inspect(raw) {
  assert.ok(raw, lastFit?.message);
  const d = normalise(raw), S = layout(d, { drawingOnly: true });
  assert.deepEqual(runChecks(S, d).filter(c => c.sev === 'error'), []);
  return { d, S, lines: S.routes.filter(r => !r.cable) };
}
function build(circuits, options = {}) {
  const { d, S, lines } = inspect(generate({ spares: 0, lvMode: 'none', circuits: spreadCircuits(circuits), ...options }));
  const key = (kv, cable, bearing) => [kv, cable, bearing].join('/');
  assert.deepEqual(S.routes.map(r => key(r.yard, r.cable, r.bearing)).sort(),
    circuits.map(c => key(d.yards[c.v === 'hv' ? 0 : 1].id, c.type === 'cable', COMPASS[c.side])).sort());
  return { d, S, lines };
}
const straight = lines => assert.deepEqual(lines.map(r => r.dev), lines.map(() => 0));

// The outer circuit is a buried cable. The overhead line gets the busbar end.
for (const [side, end] of [['e', 1], ['w', -1]]) {
  const pair = [...group(side, 1), ...group(side, 1, 'hv', 'cable')];
  const { d, lines } = build([...group('n', 3), ...(end < 0 ? pair.reverse() : pair)]);
  straight(lines);
  const bay = d.yards[0].bays.find(b => b.end === end);
  assert.equal(bay.kind, 'line');
  assert.equal(bay.eq.at(-1).entry, COMPASS[side]);
}

// A cable-heavy side must not force multiple turns. Count both faces of
// the busbar when deciding which group needs the full row of bays.
const mixed = [...group('n', 3, 'hv', 'cable'), ...group('e', 3)];
straight(build(mixed).lines);
const axes = build([...group('n', 2), ...group('e', 2), ...group('w', 2)]);
assert.equal(axes.lines.filter(r => r.dev !== 0).length, 1);
assert.equal(axes.d.yards[0].bays.filter(isEnd).length, 1);
// A fixed plot may need the other orientation to fit.
assert.ok(build(mixed, { siteMode: 'fixed', W: 195, D: 100 }).d);

// HV and LV on the same side should not send the feeders back over the yard.
straight(build([...group('w', 2), ...group('w', 2, 'lv')], { lvMode: 'outdoor' }).lines);
for (const feeders of [
  [...group('s', 3, 'lv'), ...group('e', 1, 'lv', 'cable'), ...group('e', 1, 'lv')],
  [...group('e', 3, 'lv'), ...group('s', 1, 'lv'), ...group('s', 1, 'lv', 'cable')],
]) {
  const { d, lines } = build([...group('n', 2), ...feeders], { lvMode: 'outdoor' });
  straight(lines);
  assert.equal(d.yards[1].bays.find(b => b.end > 0).kind, 'line');
}

// Both sections keep a working bay even when all but one face away.
const section = build([...group('n', 1), ...group('s', 1)], { scheme: 'sbbs', txs: 0 });
for (const bus of section.d.yards[0].buses)
  assert.ok(section.d.yards[0].bays.some(b => b.kind === 'line' && !isEnd(b) && b.eq[0].bus === bus.id));

// Saved forms with counts and directions also use both ends.
const legacy = inspect(generate({ lines: 3, lineOut: 'both', lineFrom: 'e' }));
straight(legacy.lines);
assert.deepEqual(legacy.lines.map(r => r.bearing).sort((a, b) => a - b), [0, 90, 180]);
assert.equal(legacy.d.yards[0].bays.filter(isEnd).length, 2);

// Arrange a fresh diagram. Leave the outer cable in a transverse bay.
const fresh = normalise(generate({ lines: 3, cables: 1, spares: 0, txs: 0, roads: false, trenches: false, building: false, kiosks: false }));
const y = fresh.yards[0];
y.bays.forEach((b, i) => { b.eq.at(-1).entry = i < 2 ? 0 : 90; });
fresh.arr = { fresh: true, np: [y.id, ...y.bays.map(b => b.id)] };
arrange(fresh);
straight(inspect(fresh).lines);
assert.equal(y.bays.find(b => b.end === 1).kind, 'line');

// The checked geometry used by Quick Builder gives the same sketch as a
// separate layout. Each new trench branch remains connected to the building.
const preview = fitPreview({ lines: 4, txs: 2, lvFeeders: 8 });
assert.ok(preview.ok && preview.foot);
assert.deepEqual(preview.foot, footprint(preview.d));
const { d, S } = inspect(preview.d);
const cables = cableRoutes(d, S, itemFoot).list;
assert.ok(cables.length && cables.every(c => c.ok));
const refused = fitPreview({ siteMode: 'fixed', W: 30, D: 30 });
assert.ok(!refused.ok && refused.foot && refused.fit.message);
console.log('Quick Builder exits, Arrange, fitted previews and cable routes passed.');

// Optional local timings. Separate the procedural work from rendering and
// avoid machine-specific time limits in the correctness checks.
if (process.argv.includes('--bench')) {
  for (const options of [{}, { lines: 8, txs: 4, lvFeeders: 14 }]) {
    const o = { ...QB_DEFAULTS, ...options };
    o.circuits = circuitsFrom(o);
    const times = { generate: [], preview: [], arrange: [] };
    const measure = (key, fn) => {
      const start = performance.now(), result = fn();
      times[key].push(performance.now() - start);
      return result;
    };
    for (let i = 0; i < 8; i++) {
      const site = normalise(measure('generate', () => generate(o)));
      site.items = site.items.filter(it => it.type === 'tx');
      site.arr = { fresh: true, np: [...site.yards, ...site.items].map(it => it.id) };
      assert.ok(!measure('arrange', () => arrange(site)).warn);
      assert.ok(measure('preview', () => fitPreview(o)).foot);
    }
    const medians = Object.entries(times).map(([key, t]) => key + ' ' + Math.round(t.slice(1).sort((a, b) => a - b)[3]) + ' ms');
    console.log(o.lines + ' lines, ' + o.txs + ' transformers, ' + o.lvFeeders + ' feeders | ' + medians.join(' | '));
  }
}
