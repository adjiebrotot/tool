// node substation-designer/_audit/quickbuilder.mjs
// Measure the direction of each actual gantry after the site has been turned.
import assert from 'node:assert/strict';
import { generate, lastFit, lastTrial, shareOut, spreadCircuits, circuitsFrom, QB_DEFAULTS, COMPASS, TEMPLATES } from '../builder/js/generator.js';
import { arrange } from '../builder/js/arrange.js';
import { normalise, isEnd } from '../builder/js/model.js';
import { layout } from '../builder/js/layout.js';
import { runChecks } from '../builder/js/checks.js';
import { fitPreview, footprint } from '../builder/js/ui/footprint.js';
import { itemFoot } from '../builder/js/rules.js';
import { cableRoutes } from '../builder/js/cables.js';
import { longLines, reachOf } from '../builder/js/linetowers.js';

const group = (side, n, v = 'hv', type = 'ohl') => Array.from({ length: n }, () => ({ v, type, side }));
function inspect(raw) {
  assert.ok(raw, lastFit?.message);
  const d = normalise(raw), S = layout(d, { drawingOnly: true });
  const checks = runChecks(S, d);
  assert.deepEqual(checks.filter(c => c.sev === 'error'), []);
  return { d, S, checks, lines: S.routes.filter(r => !r.cable) };
}
function build(circuits, options = {}) {
  const result = inspect(generate({ spares: 0, lvMode: 'none', circuits: spreadCircuits(circuits), ...options }));
  const { d, S } = result;
  const tx = d.items.filter(i => i.type === 'tx');
  assert.equal(tx.length, options.txs ?? QB_DEFAULTS.txs);
  for (const t of tx) for (const y of d.yards)
    assert.ok(y.bays.some(b => b.feeds?.item === t.id), t.id + ' disconnected from ' + y.name);
  const key = (yard, cable, bearing) => [yard, cable, bearing].join('/');
  assert.deepEqual(S.routes.map(r => key(r.yard, r.cable, r.bearing)).sort(),
    circuits.map(c => key(d.yards[c.v === 'hv' ? 0 : 1].id, c.type === 'cable', COMPASS[c.side])).sort());
  return result;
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

// Input order must not decide whether a compact plot fits. A north-facing
// row is too wide here, but both lines can run straight on an east-facing row.
for (const order of [['n', 'e'], ['e', 'n']]) {
  const { lines, d } = build(order.flatMap(side => group(side, 1)), { siteMode: 'fixed', W: 90, D: 130 });
  straight(lines);
  assert.deepEqual([d.site.W, d.site.D], [90, 130]);
  assert.ok(lastFit.ok && !lastTrial);
}

// Strip the civil works and let Arrange rebuild them around the same
// diagram. Compare the actual exits, including both heads of a diameter.
const WORKS = { building: true, roads: true, trenches: true, kiosks: true, lights: true, cameras: true };
function rearrange(d) {
  d.items = d.items.filter(it => ['tx', 'ner', 'zig'].includes(it.type));
  d.arr = { fresh: true, np: [...d.yards, ...d.items].map(it => it.id) };
  assert.ok(!arrange(d, WORKS).warn);
  return inspect(d);
}
for (const [scheme, sides] of [
  ['sbb', 'ns'], ['sbbs', 'we'], ['dbb', 'sn'], ['mtb', 'ee'],
  ['bh', 'eeww'], ['dbrk', 'ww'], ['ring', 'ee'], ['ring', 'ns'],
]) {
  const { d, lines } = build([...sides].flatMap(side => group(side, 1)), { scheme });
  straight(lines);
  const bearings = lines.map(r => r.bearing).sort();
  const after = rearrange(d);
  assert.deepEqual(after.lines.map(r => r.bearing).sort(), bearings, scheme);
  straight(after.lines);
}
// A rotated north arrow changes the yard turn, not the true bearings.
const turned = build([...group('n', 1), ...group('s', 1)], { scheme: 'bh', txs: 0 });
turned.d.site.north = 90;
const rotated = rearrange(turned.d);
assert.deepEqual(rotated.lines.map(r => r.bearing).sort(), [0, 180]);
straight(rotated.lines);

// A linked cable portal beside a line gantry must clear its foundation.
// Reverse the order to put the cable on either side of the shared bay edge.
for (const [scheme, kv] of [['bh', 33], ['bh', 132], ['dbrk', 132]]) {
  const pair = [...group('s', 1, 'hv', 'cable'), ...group('s', 1)];
  for (const circuits of [pair, pair.slice().reverse()])
    straight(build(circuits, { scheme, kv, txs: 0 }).S.routes);
}

// Every four- and six-breaker ring must retain all its circuits. Exercise
// both sides at every supported loading, including partially filled rings.
for (let nt = 0; nt <= 3; nt++) for (let n = Math.max(1, nt); n <= 6; n++) {
  for (let opposite = 0; opposite <= n - nt; opposite++) {
    const txs = Array.from({ length: nt }, () => ({ kind: 'tx' }));
    const hv = Array.from({ length: n - nt }, (_, i) => ({ kind: 'line', dir: i < opposite ? 'o' : 'in' }));
    const { dia, out, nb } = shareOut('ring', txs, hv);
    const assigned = [...dia.flat(), ...out.map(x => x.b)].filter(Boolean);
    assert.equal(assigned.length, n);
    assert.ok([...txs, ...hv].every(c => assigned.includes(c)));
    assert.ok(dia.every(([a, b]) => a?.kind !== 'tx' && (nb === 3 || !a || !b)));
    assert.ok(out.every(x => x.b.kind !== 'tx' || x.sd === 1));
  }
}
for (const txs of [1, 2, 3]) straight(build(group('n', 2), { scheme: 'ring', txs }).lines);
straight(build(group('w', 2), { scheme: 'ring', kv: 220, mva: 160 }).lines);
const fullRing = build([...group('n', 1, 'hv', 'cable'), ...group('n', 3)], { scheme: 'ring' });
straight(fullRing.lines);
assert.ok(build(group('n', 4), { scheme: 'ring' }).lines.every(r => r.dev <= 90));
assert.equal(generate({ scheme: 'ring', txs: 4, lines: 1 }), null);
assert.match(lastFit.message, /three transformers/);
assert.equal(lastTrial, null);

// A straight through line must clear the lower voltage yard as well.
for (const [scheme, n] of [['bh', 1], ['dbrk', 1], ['ring', 1], ['ring', 2]]) {
  const { checks, lines } = build([...group('n', n), ...group('s', n), ...group('s', 4, 'lv', 'cable')],
    { scheme, lvMode: 'outdoor' });
  if (n === 1) straight(lines);
  assert.deepEqual(checks.filter(c => c.code.startsWith('entry-')), []);
}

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

for (const [lineFrom, lineOut, expected] of [
  ['n', 'right', [0, 90]], ['s', 'left', [90, 180]], ['w', 'opposite', [90, 270]],
]) {
  const { lines } = inspect(generate({ lines: 2, lineFrom, lineOut, lvMode: 'none' }));
  straight(lines);
  assert.deepEqual(lines.map(r => r.bearing).sort((a, b) => a - b), expected);
}

// Arrange a fresh diagram. Leave the outer cable in a transverse bay.
const fresh = normalise(generate({ lines: 3, cables: 1, spares: 0, txs: 0, roads: false, trenches: false, building: false, kiosks: false }));
const y = fresh.yards[0];
y.bays.forEach((b, i) => { b.eq.at(-1).entry = i < 2 ? 0 : 90; });
fresh.arr = { fresh: true, np: [y.id, ...y.bays.map(b => b.id)] };
arrange(fresh, WORKS);
straight(inspect(fresh).lines);
assert.equal(y.bays.find(b => b.end === 1).kind, 'line');

// A long way from a gantry to the side its line crosses has towers under it: each a component of the
// design, joined span by span from the gantry, inside the fence, and no stretch left too long. A
// template on its own land is short enough to have none.
const T = id => TEMPLATES.find(t => t.id === id).o, towersOf = d => d.items.filter(i => i.type === 'tower');
for (const [id, W, D] of [['zone132', 400, 300], ['zone132', 300, 400], ['bh400', 600, 500], ['dist66', 250, 250]]) {
  const { d, S, checks } = inspect(generate({ ...T(id), siteMode: 'fixed', W, D })), tws = towersOf(d), tag = id + ' ' + W + 'x' + D;
  assert.ok(tws.length, tag + ' has no tower');
  assert.deepEqual(longLines(d, S), [], tag);
  assert.deepEqual(checks.filter(c => c.sev === 'warn' && !/shield/.test(c.code)).map(c => c.title), [], tag);
  const reach = reachOf({ zone132: 145, bh400: 420, dist66: 72.5 }[id]);
  for (const w of d.wires) {
    assert.equal(w.P.kind, 'line');
    assert.equal(S.wires[w.id].ends.filter(Boolean).length, 2, tag);
    assert.ok(S.wires[w.id].out.run <= (tws.some(t => t.id === w.a.o) ? 3 : 1) * reach + 1, tag + ' ' + S.wires[w.id].out.run + ' m');
  }
  // (each tower holds the line on both sides: a wire towards the substation, and a wire or the line going out)
  for (const t of tws) assert.ok(d.wires.some(w => w.b.o === t.id && /^c[12]$/.test(w.b.t)), tag);
  // Arrange leaves them as they stand
  const before = JSON.stringify([tws.map(t => [t.x, t.y, t.rot]), d.wires]);
  arrange(d);
  assert.equal(JSON.stringify([towersOf(d).map(t => [t.x, t.y, t.rot]), d.wires]), before, tag);
}
for (const { id, o } of TEMPLATES) assert.equal(towersOf(generate(o)).length, 0, id);
// The way out of each line then starts at its last tower, and still runs straight to its side
{
  const { d, lines } = build([...group('n', 1), ...group('e', 1)], { siteMode: 'fixed', W: 320, D: 300 });
  straight(lines);
  assert.ok(towersOf(d).length >= 2 && lines.every(r => towersOf(d).some(t => Math.hypot(t.x - r.pts[0][0], t.y - r.pts[0][1]) < 0.1)));
}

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
// Refusals must never leak a previous preview or contaminate the next
// request. Compare against an independent layout for every built-in preset.
for (const [options, reason] of [
  [{ circuits: [], txs: 0 }, /Add an HV/],
  [{ lines: 1, scheme: 'sbbs', txs: 0 }, /each section/],
  [{ scheme: 'ring', lines: 5 }, /six circuits/],
  [{ hvMode: 'indoor', kv: 220 }, /Indoor GIS/],
  [{ lv: 132 }, /outdoor LV/],
  [{ siteMode: 'fixed', plot: { ll: [[0, 0]] } }, /Redraw/],
]) {
  const result = fitPreview(options);
  assert.ok(!result.ok && !result.foot && !result.d && !lastTrial);
  assert.match(result.fit.message, reason);
}
for (const { id, o } of TEMPLATES) {
  const before = structuredClone(o), result = fitPreview(o);
  assert.ok(result.ok && result.foot && !result.fit && !lastTrial, id);
  assert.deepEqual(result.foot, footprint(result.d), id);
  assert.deepEqual(o, before, id);
}
console.log('Quick Builder schemes, exits, towers under long lines, plots, Arrange, fitted previews and cable routes passed.');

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
      assert.ok(!measure('arrange', () => arrange(site, WORKS)).warn);
      assert.ok(measure('preview', () => fitPreview(o)).foot);
    }
    const medians = Object.entries(times).map(([key, t]) => key + ' ' + Math.round(t.slice(1).sort((a, b) => a - b)[3]) + ' ms');
    console.log(o.lines + ' lines, ' + o.txs + ' transformers, ' + o.lvFeeders + ' feeders | ' + medians.join(' | '));
  }
}
