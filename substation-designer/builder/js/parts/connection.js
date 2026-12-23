/* Conductor (wire): one component of the library, in a file of its own (library.js gathers it).
   A conductor, cable or earth lead the designer runs from one connection point to another. Its two
   ends say what they are on ({ o: owner, t: point }, conductors.js) and stay on it, wherever it is
   moved to; an end on nothing stands at a place of its own. Between them the route is the engine's
   (the shortest that keeps the clearances) until the designer bends it, and theirs from then on.
   What it is made of is its own: size, conductors per phase, sag, spacing, supports.

     cond, tube  a phase conductor in the yard, flexible or a tube: both ends on points of one voltage,
                 the lowest point above H (rules.js)
     line        a span of an overhead line, from the yard's external connection point (a gantry's
                 dead ends) to the first structure outside
     cable       an HV or MV power cable, along the trenches and ducts and counted in their fill
     lv          a station service cable at 400 V, the same
     neu         a neutral's cable to its earthing resistor, the same
     ctrl        a control or protection multicore, the same
     earth       an earth conductor below ground, bonding plant to the grid
     ew          a shield wire: earthed steel the lightning shielding study takes (shield.js), its
                 ends on earthed structure tops

   Every one has a voltage level: what its ends are at, and kv, the level it was started at, where
   they say nothing (connect.js). CONN_GROUPS is how the parts list sorts them.

   Its geometry needs the whole layout, so conductors.js makes it; build here draws a sample of
   one, for the library's picture of it. */

import { def, r2 } from './common.js';
import { bundleN } from './structures.js';

export const CONN_KINDS = [['cond', 'Flexible conductor'], ['tube', 'Tubular conductor'], ['line', 'Overhead line span'], ['cable', 'HV and MV power cable'], ['lv', 'LV power cable'],
  ['neu', 'Neutral cable'], ['earth', 'Earth conductor'], ['ew', 'Shield wire'], ['ctrl', 'Control cable']];
export const CONN_GROUPS = [['Phase conductors', ['cond', 'tube', 'line']], ['Power cables', ['cable', 'lv']], ['Neutral, earthing and shielding', ['neu', 'earth', 'ew']], ['Control cables', ['ctrl']]];
export const overhead = k => k === 'cond' || k === 'tube' || k === 'line' || k === 'ew';
// Carrying the three phases at the voltage of the yard
export const isLive = k => k === 'cond' || k === 'tube' || k === 'line' || k === 'cable';
// Drawn on the single line diagram (a line's span is drawn there as the bay's own symbol)
export const onSld = k => k === 'cond' || k === 'tube' || k === 'cable';
// Laid in the trenches
export const inTrench = k => k === 'cable' || k === 'lv' || k === 'neu' || k === 'ctrl';
const bare = P => P.kind === 'cond' || P.kind === 'tube';
const DIA = { ctrl: 25, ew: 12, lv: 50, neu: 40, earth: 14 };

def({
  type: 'wire', name: 'Conductor', short: 'Conductor', group: 'line', desig: 'C1', kind: 'wire',
  params: [
    { k: 'kind', label: 'What it is', opts: CONN_KINDS, def: () => 'cond', tip: '', tipOpts: {
      cond: 'a stranded conductor between two terminals, live: the checks hold its ends to terminals of one voltage and its lowest point above the safety clearance H.',
      tube: 'a rigid tube on its terminals and post insulators, live, checked as a conductor.',
      line: 'the slack span from a gantry\'s dead ends to the first tower or pole outside.',
      cable: 'a power cable, from a cable sealing end or a cable box. It runs in the trenches and is counted in their fill.',
      lv: 'a 400 V cable from an auxiliary transformer or a generator to the board that takes it, in the trenches.',
      neu: 'a single core from a transformer\'s neutral to the resistor that earths it, in the trenches.',
      ctrl: 'a control or protection multicore, counted in the trenches it runs along.',
      ew: 'an overhead earthwire between two earthed structures (masts, gantry peaks). It joins the lightning shielding study.',
      earth: 'a buried copper conductor bonding plant to the earth grid.' } },
    { k: 'kv', label: 'Voltage level', unit: 'kV', min: 0.1, max: 1200, step: 0.1, def: () => null, hide: true },
    { k: 'ph', label: 'Phases', opts: [['3', 'Three phases'], ['1', 'One conductor']], def: (c, P) => isLive(P.kind) ? '3' : '1', when: P => isLive(P.kind) },
    { k: 'd', label: 'Diameter', unit: 'mm', min: 3, max: 400, step: 1, def: (c, P) => Math.round(P.kind === 'tube' ? (c.tube || 0.1) * 1000 : P.kind === 'cond' || P.kind === 'line' ? (c.cond || 0.028) * 1000 : P.kind === 'cable' ? ((c.Um || 145) > 40 ? 90 : 60) : DIA[P.kind] || 14) },
    { k: 'n', label: 'Conductors per phase', min: 1, max: 6, step: 1, def: (c, P) => P.kind === 'cond' || P.kind === 'line' ? bundleN(c.Um || 145) : 1, when: P => P.kind === 'cond' || P.kind === 'line' || P.kind === 'cable' },
    { k: 'p', label: 'Phase spacing', unit: 'm', min: 0.05, max: 20, step: 0.05, def: (c, P) => P.kind === 'cable' ? 0.2 : c.p || 2.5, when: P => isLive(P.kind) && P.ph !== '1' },
    { k: 'z', label: 'Height of its run', unit: 'm', min: 0.5, max: 60, step: 0.1, def: () => null, when: P => overhead(P.kind) && P.kind !== 'line', tip: 'Above finished ground level, between its ends. Left alone, the lowest that keeps every clearance.' },
    { k: 'sag', label: 'Sag, % of the span', unit: '%', min: 0, max: 15, step: 0.5, def: (c, P) => P.kind === 'ew' ? 1.2 : P.kind === 'line' ? 2.5 : 3, when: P => overhead(P.kind) && P.kind !== 'tube' },
    { k: 'sup', label: 'Supports', opts: [['auto', 'Post insulators at its bends'], ['none', 'None']], def: () => 'auto', when: bare, tip: 'A tube has them along its length as well, wherever its span needs one.' },
    { k: 'ord', label: 'Phase order', opts: [['auto', 'As the ends face'], ['keep', 'L1 to L1, crossing over']], def: () => 'auto', when: P => isLive(P.kind) && P.ph !== '1', tip: 'Where the two ends stand in opposite phase order, joining them straight reverses the phases. The checks say so.' },
    { k: 'lay', label: 'Laid', opts: [['auto', 'In the trenches where they run'], ['direct', 'Direct buried']], def: () => 'auto', when: P => inTrench(P.kind) && P.lay === 'direct', tip: 'A cable runs in the trenches. Direct buried is kept for the designs that chose it.' },
    { k: 'spec', label: 'Make', text: true, def: () => '', tip: 'What it is made of, for the schedule (ACSR 400 mm\u00b2, 3 \u00d7 630 mm\u00b2 Cu XLPE, 7/3.25 SC/GZ, 120 mm\u00b2 Cu).' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'on' }],
  build(P, ctx) {
    const c = (ctx && ctx.c) || {}, L = 10, k = P.kind, prims = [];
    const ys = (bare(P) || k === 'line') && P.ph !== '1' ? [-P.p, 0, P.p] : [0], z = overhead(k) ? c.spanZ || 9 : -0.5, r = P.d / 2000;
    ys.forEach((y, i) => prims.push({ k: 'tube', pts: Array.from({ length: 17 }, (_, j) => [-L / 2 + L * j / 16, y, z - (k !== 'tube' && overhead(k) ? 4 * L * P.sag / 100 * j / 16 * (1 - j / 16) : 0)]),
      r, m: k === 'tube' ? 'alu' : k === 'ew' ? 'steelw' : k === 'earth' ? 'cu' : k === 'cond' || k === 'line' ? 'cond' : 'cable', phase: ys.length > 1 ? i : undefined }));
    return { prims, term: {}, run: L, phases: ys, height: r2(z) };
  },
});

/* The ends and the bends of a saved conductor, as the design keeps them (model.js) */
const r3 = v => Math.round(v * 1000) / 1000;
const cleanEnd = e => {
  if (!e || typeof e !== 'object') return null;
  if (typeof e.o === 'string' && typeof e.t === 'string') { const o = { o: e.o, t: e.t.slice(0, 8) }; if (o.t === 'u') o.u = isFinite(+e.u) ? Math.max(0, r2(+e.u)) : 0; return o; }
  if (Array.isArray(e.at) && e.at.length >= 2 && e.at.every(v => isFinite(+v))) { const o = { at: [r3(+e.at[0]), r3(+e.at[1])] }; if (isFinite(+e.z) && e.z != null) o.z = r2(+e.z); return o; }
  return null;
};
export function cleanWire(it, s) {
  it.a = cleanEnd(s.a) || { at: [0, 0] };
  it.b = cleanEnd(s.b) || { at: [10, 0] };
  const pts = (Array.isArray(s.pts) ? s.pts : []).filter(p => Array.isArray(p) && isFinite(+p[0]) && isFinite(+p[1])).slice(0, 60)
    .map(p => p.length > 2 && p[2] != null && isFinite(+p[2]) ? [r3(+p[0]), r3(+p[1]), r2(+p[2])] : [r3(+p[0]), r3(+p[1])]);
  if (pts.length) it.pts = pts;
  return it;
}
