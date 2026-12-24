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
   one, for the library's picture of it. What it is made of and its fittings are leads.js's. */

import { def, r2 } from './common.js';
import { Geo, norm, sub } from '../geo.js';
import { Detail } from './detail.js';
import { bundleN, bundleParts, supportIns, BUNDLE_SP } from './structures.js';
import { dress, cutStrands, cutCable, cleats, cleatPitch, isTrefoil } from './leads.js';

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
    { k: 'kind', label: 'What it is', opts: CONN_KINDS, def: () => 'cond', tipOpts: {
      cond: 'checked for its voltage and the clearance H.',
      tube: 'rigid, on post insulators, checked as a conductor.',
      line: 'the slack span from a gantry to the first tower or pole.',
      cable: 'from a sealing end or a cable box, counted in the trench fill.',
      lv: '400 V, from an auxiliary transformer or a generator to its board.',
      neu: 'from a transformer\'s neutral to its earthing resistor.',
      ctrl: 'counted in the trench fill.',
      ew: 'between two earthed peaks, counted in the shielding study.',
      earth: 'a buried copper bond to the earth grid.' } },
    { k: 'kv', label: 'Voltage level', unit: 'kV', min: 0.1, max: 1200, step: 0.1, def: () => null, hide: true },
    { k: 'ph', label: 'Phases', opts: [['3', 'Three phases'], ['1', 'One conductor']], def: (c, P) => isLive(P.kind) ? '3' : '1', when: P => isLive(P.kind) },
    { k: 'd', label: 'Diameter', unit: 'mm', min: 3, max: 400, step: 1, def: (c, P) => Math.round(P.kind === 'tube' ? (c.tube || 0.1) * 1000 : P.kind === 'cond' || P.kind === 'line' ? (c.cond || 0.028) * 1000 : P.kind === 'cable' ? ((c.Um || 145) > 40 ? 90 : 60) : DIA[P.kind] || 14) },
    { k: 'n', label: 'Conductors per phase', min: 1, max: 6, step: 1, eg: [1, 2, 4], def: (c, P) => P.kind === 'cond' || P.kind === 'line' ? bundleN(c.Um || 145) : 1, when: P => P.kind === 'cond' || P.kind === 'line' || P.kind === 'cable' },
    { k: 'bsp', label: 'Spacing in the bundle', unit: 'mm', min: 150, max: 600, step: 10, def: () => Math.round(BUNDLE_SP * 1000), when: P => (P.kind === 'cond' || P.kind === 'line') && P.n > 1, tip: 'Centre to centre.' },
    { k: 'p', label: 'Phase spacing', unit: 'm', min: 0.05, max: 20, step: 0.05, def: (c, P) => P.kind === 'cable' ? 0.2 : c.p || 2.5, when: P => isLive(P.kind) && P.ph !== '1', tip: P => P.kind === 'cable' ? 'Centre to centre. At the cable diameter the three lie in a triangle, touching.' : '' },
    { k: 'z', label: 'Height of its run', unit: 'm', min: 0.5, max: 60, step: 0.1, def: () => null, when: P => overhead(P.kind) && P.kind !== 'line', tip: 'Above ground, between its ends. Blank takes the lowest that keeps every clearance.' },
    { k: 'sag', label: 'Sag, % of the span', unit: '%', min: 0, max: 15, step: 0.5, def: (c, P) => P.kind === 'ew' ? 1.2 : P.kind === 'line' ? 2.5 : 3, when: P => overhead(P.kind) && P.kind !== 'tube' },
    { k: 'sup', label: 'Supports', opts: [['auto', 'Post insulators at its bends'], ['none', 'None']], def: () => 'auto', when: bare, tip: 'A tube also has them along its length.' },
    { k: 'fit', label: 'End fittings', opts: [['auto', 'As usual for its kind'], ['comp', 'Compression terminals, or welded'], ['bolt', 'Bolted clamps'], ['flex', 'Flexible braids']], def: () => 'auto', when: bare, tipOpts: P => ({ auto: P.kind === 'tube' ? 'braids, which let it grow as it warms.' : 'compression terminals.' }) },
    { k: 'ord', label: 'Phase order', opts: [['auto', 'As the ends face'], ['keep', 'L1 to L1, crossing over']], def: () => 'auto', when: P => isLive(P.kind) && P.ph !== '1', tip: 'For ends that stand in opposite phase order.' },
    { k: 'lay', label: 'Laid', opts: [['auto', 'In the trenches where they run'], ['direct', 'Direct buried']], def: () => 'auto', when: P => inTrench(P.kind) && P.lay === 'direct' },
    { k: 'spec', label: 'Make', text: true, def: () => '', eg: ['', 'ACSR 54/7', 'AAAC 37/3.75', 'ACCC', 'Cu'], tip: 'For the schedule and the strands drawn, e.g. ACSR 54/7 or 3 × 630 mm² Cu XLPE.' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'on' }],
  /* Ten metres of it for the library's picture: an end made off, the other cut back to show what is
     inside it (a tube's closed), with what holds it between. */
  build(P, ctx) {
    const c = (ctx && ctx.c) || {}, L = 10, k = P.kind, prims = [], g = new Geo(), over = overhead(k), Um = c.Um || 145, r = P.d / 2000, D = 2 * r;
    const tri = k === 'cable' && P.ph !== '1' && isTrefoil(P.p, P.d), one = !isLive(k) || P.ph === '1', ys = one ? [0] : tri ? [-P.p / 2, 0, P.p / 2] : [-P.p, 0, P.p];
    const z = over ? P.z != null ? P.z : c.spanZ || 9 : P.lay === 'direct' ? -0.9 : -0.5, m = k === 'tube' ? 'alu' : k === 'ew' ? 'steelw' : k === 'earth' ? 'cu' : k === 'cond' || k === 'line' ? 'cond' : 'cable', flex = k === 'cond' || k === 'line', cable = inTrench(k);
    const sets = k === 'cable' ? P.n : 1, gap = one ? 2 * D : tri ? P.p + 2 * D : 3 * P.p, out = [1, 0, 0], laid = [];
    ys.forEach((y, i) => {
      const phase = ys.length > 1 ? i : undefined, own = [], e = new Geo();
      for (let s = 0; s < sets; s++) {
        const y1 = y + (s - (sets - 1) / 2) * gap, z1 = z + (tri && i === 1 ? P.p * 0.866 : 0);
        const pts = Array.from({ length: 17 }, (_, j) => [-L / 2 + L * j / 16, y1, z1 - (flex || k === 'ew' ? 4 * L * P.sag / 100 * j / 16 * (1 - j / 16) : 0)]);
        const l = bundleParts(pts, flex ? P.n : 1, r, { m, t0: 0.4, sp: P.bsp / 1000, spec: P.spec }), tubes = l.filter(q => q.k === 'tube');
        own.push(...l);
        if (bare(P) || k === 'line') dress(e, tubes, { as: 'term', dir: [-1, 0, 0] }, k === 'tube' ? { as: 'end' } : null, { fit: P.fit === 'auto' ? '' : P.fit, A: c.Irf, Um });
        if (k !== 'tube') for (const q of tubes) {
          const p = q.pts.at(-1), out = norm(sub(p, q.pts.at(-2))), back = cable ? cutCable(e, p, out, D, k === 'lv' || k === 'neu' ? 1 : Um, P.spec, k === 'ctrl') : cutStrands(e, p, out, r, k === 'earth' ? 'Cu' : k === 'ew' ? 'steel 7/1' : P.spec, k === 'ew' ? 'galv' : 'alu');
          q.trim = [q.trim ? q.trim[0] : 0, back];
          // (the phase's colour round it, as cables are marked at their ends)
          if (k === 'cable' && !one) new Detail(e).rev([p[0] - back - 0.2, p[1], p[2]], out, [[0, r], [0, r + 0.0008], [0.06, r + 0.0008], [0.06, r]], ['indC', 'warn', 'phB'][i], 20);
        }
        if (k === 'cable') laid.push([s, i, y1, z1]);
      }
      if (k === 'tube' && P.sup !== 'none' && c.ins) { const n = Math.ceil(L / Math.max(4, Math.min(16, 60 * P.d / 1000)) - 1e-6); for (let j = 1; j < n; j++) supportIns(e, [-L / 2 + L * j / n, y, z], c); }
      for (const q of own.concat(e.p)) prims.push(phase != null ? Object.assign(q, { phase }) : q);
    });
    if (laid.length && P.lay !== 'direct') {
      const at = laid.sort((a, b) => a[0] - b[0] || a[1] - b[1]), step = cleatPitch(c.Ik || 40, Math.max(P.p, D)), n = Math.floor((L - 1.6) / step);
      for (let j = 0; j <= n; j++) cleats(g, at.map(v => [-L / 2 + 0.3 + j * step, v[2], v[3]]), out, D, tri);
      prims.push(...g.p);
    }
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
