// The single line diagram drawn first, then Arrange (builder/js/sldedit.js, arrange.js). No browser.
//
// A blank site drawn on the diagram: a 132 kV level with two lines and two transformers, a 33 kV
// level wired to their LV windings, four cables. Arrange must lay it out whole with no error
// findings, kiosks, roads, a building and land round it where those are picked. With nothing picked
// it must put in nothing the diagram does not draw, and with each of the works alone only that one.
//
// The same site with its lines coming from the west and its cables leaving square to them (an entry
// bearing on each end): Arrange must turn the 132 kV bays to face west and the 33 kV yard square
// to them, its feeders all on one side for an L (blank-l) and on both for a T (blank-t), its first
// incomer in line at the busbar's near end, with no error findings. One feeder going straight on
// east among three going north (blank-m) still makes the L, that feeder in line at the busbar's far
// end. Three going straight on and one north (blank-e) leave the yard unturned, the one going north
// in line at that end of its busbar. Lines from the west and the east (blank-j) stand in line at
// the two ends of the 132 kV busbar, the transformers across it.
//
// Every template edited on the diagram: a line bay dropped between its first two bays, a
// transformer dropped on its busbar's far end, an arrester into its first line bay. Arrange
// must leave no error finding the template did not have after the edits, must place what the
// diagram added, and must leave the plan's transformers that no edit touched where they stood. Of the
// site works it may offer only kiosks for the new bays and trenches to what is new, where the site has
// kiosks and trenches, and put in none unasked. Picked, a trench reaches all that is new.
//
//   node substation-designer/_audit/arrange.mjs [template ...] [--verbose]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const B = join(ROOT, 'builder', 'js') + '/';
const { blankDesign, normalise, clone } = await import(B + 'model.js');
const { layout } = await import(B + 'layout.js');
const { sldScene } = await import(B + 'sld.js');
const SL = await import(B + 'sldedit.js');
const { arrange, isFresh, offered } = await import(B + 'arrange.js');
const { refit, keepDiagonal } = await import(B + 'refit.js');
const { layoutPlant } = await import(B + 'generator.js');
const { runChecks } = await import(B + 'checks.js');
const { bearingVec } = await import(B + 'lines.js');
const { ruleIssues } = await import(B + 'rules.js');

const args = process.argv.slice(2), verbose = args.includes('--verbose');
const only = args.filter(a => !a.startsWith('--'));
let failed = 0;
const fail = (what) => { failed++; console.log('  FAIL ' + what); };
const errs = d => { const S = layout(d); return runChecks(S, d, ruleIssues(d, S)).filter(c => c.sev === 'error').map(c => c.code + ' ' + c.title); };

// The site works a reader picks in the app (ui/works.js), by the type of item each puts in
const TYPES = { building: 'bld', roads: 'road', trenches: 'trench', kiosks: 'kiosk', masts: 'mast', lights: 'light', cameras: 'cctv' };
const WORKS = { building: true, roads: true, trenches: true, kiosks: true, lights: true, cameras: true };
function picked(d0) {
  const keys = offered(d0).keys;
  if (keys.slice().sort().join() !== Object.keys(TYPES).sort().join()) fail('a fresh site is offered ' + (keys.join(', ') || 'nothing'));
  for (const set of [[], ...keys.map(k => [k]), keys]) {
    const d = clone(d0), rep = arrange(d, Object.fromEntries(set.map(k => [k, true]))), e = errs(normalise(d)), what = set.join(', ') || 'nothing';
    const got = keys.filter(k => d.items.some(i => i.type === TYPES[k]));
    if (got.slice().sort().join() !== set.slice().sort().join()) fail('with ' + what + ' picked, Arrange put in ' + (got.join(', ') || 'nothing'));
    if (rep.warn) fail('with ' + what + ' picked: ' + rep.text);
    if (!d.items.some(i => i.type === 'fence')) fail('with ' + what + ' picked, the fence is gone');
    for (const x of e) fail('with ' + what + ' picked: ' + x);
  }
}

/* ---- A blank site, drawn on the diagram (ent: where its lines come from and its cables go) ---- */
const blank = (name, ent) => {
  const d = normalise(Object.assign(blankDesign(), { arr: { fresh: true } }));
  const H = () => sldScene(layout(d), d).hit;
  const drop = (part, m, o) => {
    const sig = SL.sigOf(d), t = SL.dropTarget(d, H(), part, { m, o, kind: 'sld' });
    if (t.warn) { fail('drop ' + JSON.stringify(part) + ': ' + t.warn); return null; }
    const r = SL.applyDrop(d, part, t);
    SL.track(d, sig, true);
    if (verbose) console.log('  + ' + r.text);
    return r.id;
  };
  drop({ kind: 'yard' }, [0, 0], null);
  const hv = d.yards[0];
  for (let i = 0; i < 2; i++) drop({ kind: 'bay', type: 'line' }, [1000, 0], hv.buses[0].id);
  for (let i = 0; i < 2; i++) drop({ kind: 'item', type: 'tx' }, [1000, 0], hv.buses[0].id);
  const lvId = drop({ kind: 'yard' }, [0, 400], null), lv = d.yards.find(y => y.id === lvId);
  for (const T of H().terms.filter(t => t.w === 'lv')) {
    const sig = SL.sigOf(d), t = SL.wireTarget(d, H(), { kind: 'term', item: T.item, w: 'lv' }, { m: [T.x, T.y + 10], o: lv.buses[0].id, kind: 'sld' });
    if (t.warn != null) { fail('wire ' + T.item + ': ' + t.warn); continue; }
    SL.applyWire(d, t); SL.track(d, sig, true);
  }
  for (let i = 0; i < 4; i++) drop({ kind: 'bay', type: 'cable' }, [5000, 0], lv.buses[0].id);
  if (ent) {
    hv.bays.filter(b => b.kind === 'line').forEach((b, k) => { for (const e of b.eq) if (e.type === 'gantry' || e.type === 'cse') e.entry = [].concat(ent.hv)[k] ?? [].concat(ent.hv)[0]; });
    lv.bays.filter(b => !b.feeds && !b.inline).forEach((b, k) => { const e = b.eq.find(e => e.type === 'gantry' || e.type === 'cse'); if (e) e.entry = ent.lv[k]; });
  }
  if (!isFresh(d)) fail('the drawn site is not fresh');
  if (!ent) picked(clone(d));
  const t0 = Date.now(), rep = arrange(d, WORKS), ms = Date.now() - t0;
  const e = errs(normalise(d));
  const has = t => d.items.some(i => i.type === t);
  console.log(name.padEnd(9) + String(ms).padStart(5) + ' ms  errors ' + e.length + '  | ' + rep.text);
  for (const x of e) fail(x);
  for (const t of ['kiosk', 'road', 'bld', 'trench']) if (!has(t)) fail('no ' + t + ' laid out');
  if (d.arr) fail('arr is still set after Arrange');
  if (lv.bays.filter(b => b.feeds).length !== 2) fail('the 33 kV level has ' + lv.bays.filter(b => b.feeds).length + ' incomers, not 2');
  if (ent) {
    const turn = (((lv.rot - hv.rot) % 180) + 180) % 180, sides = new Set(lv.bays.filter(b => !b.feeds && !b.inline && !b.end).map(b => b.side));
    const square = ent.square !== false;
    if (square && turn !== 90) fail('the 33 kV yard is not square to the 132 kV one (' + hv.rot + '° and ' + lv.rot + '°)');
    if (!square && turn !== 0) fail('the 33 kV yard is turned square to the 132 kV one (' + hv.rot + '° and ' + lv.rot + '°)');
    const want = ent.sides || new Set(ent.lv).size;
    if (sides.size !== want) fail('the 33 kV feeders are on ' + sides.size + ' side(s), not ' + want);
    // (in line at the busbar's ends: the feeders and incomers each case stands there)
    const ends = inc => lv.bays.filter(x => x.end && !!x.feeds === inc).length;
    if (ends(false) !== (ent.lvEnds || 0)) fail('the 33 kV yard has ' + ends(false) + ' feeder(s) in line at its busbar\'s ends, not ' + (ent.lvEnds || 0));
    if (ends(true) !== (square ? 1 : 0)) fail('the 33 kV yard has ' + ends(true) + ' incomer(s) in line at its busbar\'s ends, not ' + (square ? 1 : 0));
    const R = hv.rot * Math.PI / 180;
    for (const b of hv.bays) {
      if (b.kind !== 'line') continue;
      const e = b.eq.find(x => x.entry != null), v = bearingVec(d, e.entry);
      const faces = b.end ? (Math.cos(R) * v[0] + Math.sin(R) * v[1]) * b.end : (-Math.sin(R) * v[0] + Math.cos(R) * v[1]) * b.side;
      if (faces < 0.9) fail(b.name + ' does not face where its line comes from');
    }
    if (hv.bays.filter(b => b.end).length !== (ent.hvEnds || 0)) fail('the 132 kV yard has ' + hv.bays.filter(b => b.end).length + ' bay(s) in line at its busbar\'s ends, not ' + (ent.hvEnds || 0));
  }
};
if (!only.length || only.includes('blank')) blank('blank', null);
if (!only.length || only.includes('blank-l')) blank('blank-l', { hv: 270, lv: [0, 0, 0, 0] });
if (!only.length || only.includes('blank-t')) blank('blank-t', { hv: 270, lv: [0, 0, 180, 180] });
if (!only.length || only.includes('blank-m')) blank('blank-m', { hv: 270, lv: [0, 0, 90, 0], sides: 1, lvEnds: 1 });
if (!only.length || only.includes('blank-e')) blank('blank-e', { hv: 270, lv: [90, 90, 0, 90], sides: 1, lvEnds: 1, square: false });
if (!only.length || only.includes('blank-j')) blank('blank-j', { hv: [270, 90], lv: [180, 180, 180, 180], sides: 1, hvEnds: 2, square: false });

/* ---- Every template, edited on the diagram ---- */
const T = JSON.parse(readFileSync(join(ROOT, 'builder', 'templates.json'), 'utf8'));
for (const [k, tpl] of Object.entries(T)) {
  if (only.length && !only.includes(k)) continue;
  const d = normalise(clone(tpl.design));
  const H = () => sldScene(layout(d), d).hit;
  // (as the app makes a change: what it leaves round it put right after it, app.js commit)
  const step = (what, fn) => { const sig = SL.sigOf(d), was = clone(d); try { const r = fn(), S0 = layoutPlant(was); SL.track(d, sig, true); refit(d, was, S0, true); keepDiagonal(d, S0, layoutPlant(d)); return r; } catch (e) { if (verbose) console.log('  ' + what + ' refused: ' + e.message); return null; } };
  const top = d.yards.slice().sort((a, b) => b.kv - a.kv)[0];
  const band = H().bands.find(b => b.yard === top.id);
  const bays = band.bays.filter(b => b.kind !== 'inline').sort((a, b) => a.x - b.x);
  const x = bays.length > 1 ? (bays[0].x + bays[1].x) / 2 : 1e4;
  const drop = (part, m, o) => { const t = SL.dropTarget(d, H(), part, { m, o, kind: 'sld' }); if (t.warn) throw new Error(t.warn); return SL.applyDrop(d, part, t); };
  const line = step('line', () => drop({ kind: 'bay', type: 'line' }, [x, band.rows[0].y], top.buses[0].id));
  const tx = step('tx', () => drop({ kind: 'item', type: 'tx' }, [1e5, band.rows[0].y], top.buses[top.buses.length - 1].id));
  const lb = top.bays.find(b => b.kind === 'line');
  if (lb) step('sa', () => SL.applyDrop(d, { kind: 'eq', type: 'sa' }, { kind: 'eq', bay: lb.id, type: 'sa' }));
  if (!line) fail(k + ': the line bay was not put in');
  if (!tx) fail(k + ': the transformer was not put in');
  // The transformers no edit touched, where they stood after the edits
  const np = new Set((d.arr && d.arr.np) || []), nws = new Set((d.arr && d.arr.nw) || []);
  for (const y of d.yards) for (const b of y.bays) if (b.eq.some(e => np.has(e.id))) np.add(b.id);
  const feeds = new Map();
  for (const y of d.yards) for (const b of y.bays) if (b.feeds) feeds.set(b.feeds.item, (feeds.get(b.feeds.item) || []).concat(b.id));
  const still = d.items.filter(i => i.type === 'tx' && !np.has(i.id) && !(feeds.get(i.id) || []).some(id => np.has(id))).map(i => [i.id, i.x, i.y]);
  const e1 = errs(d);
  // (what stands there besides the diagram: only kiosks and trenches are offered, and none come unasked)
  const count = (v, t) => v.items.filter(i => i.type === t).length, bare = clone(d), o = offered(d).keys;
  if (o.some(w => w !== 'kiosks' && w !== 'trenches') || o.includes('kiosks') !== count(d, 'kiosk') > 0) fail(k + ': offers ' + (o.join(', ') || 'nothing') + ' for its new bays');
  arrange(bare);
  if (count(bare, 'kiosk') !== count(d, 'kiosk')) fail(k + ': kiosks put in unasked');
  const cutOff = v => { const S = layout(v); return runChecks(S, v).filter(c => c.code === 'cut-off').map(c => c.o); }, off0 = cutOff(d);
  const t0 = Date.now(), rep = arrange(d, WORKS), ms = Date.now() - t0;
  const e2 = errs(normalise(d));
  if (o.includes('trenches')) {
    const left = cutOff(d).filter(id => !off0.includes(id) || nws.has(id));
    if (left.length) fail(k + ': no trench reaches ' + left.join(', '));
    if (!cutOff(bare).some(id => nws.has(id))) fail(k + ': a trench laid unasked');
  }
  const fresh = e2.filter(e => !e1.includes(e));
  console.log(k.padEnd(8) + ' ' + String(ms).padStart(5) + ' ms  errors after the edits ' + String(e1.length).padStart(2) + ', after Arrange ' + e2.length + '  | ' + rep.text);
  for (const e of fresh) fail(k + ': ' + e);
  // (an error the edits themselves made, that Arrange cannot undo, is listed but passes)
  if (verbose) for (const e of e2.filter(e => e1.includes(e))) console.log('  left from the edits: ' + e);
  if (d.arr) fail(k + ': arr is still set after Arrange');
  if (!(rep.placed > 0)) fail(k + ': nothing placed');
  for (const [id, x0, y0] of still) {
    const it = d.items.find(i => i.id === id);
    if (it && (Math.abs(it.x - x0) > 0.01 || Math.abs(it.y - y0) > 0.01)) fail(k + ': ' + it.desig + ' moved though no edit touched it');
  }
}

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
