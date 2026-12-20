/* Connection (wire): one component of the library, in a file of its own (library.js gathers it).
   A connection the designer draws on the plan from point to point, like a trench, for what the
   bays do not route themselves: a conductor or tube between two terminals, a power or control
   cable, an earthwire between two structures, an earth conductor. Its ends snap to terminals
   (equipment, a transformer's bushings, a bay's end, a mast or gantry top). It is not drawn for
   show: what it is decides what the design does with it.

     cond, tube  live: both ends on terminals of one voltage, the lowest point above H (rules.js);
                 a connection from a transformer winding to a bay's end connects them (app.js)
     cable       a power cable: in the trenches it runs along it counts in their fill (cables.js);
     ctrl        a control cable: the same. Laid direct in the ground, it needs no trench.
     ew          an earthwire: earthed steel the lightning shielding study takes (shield.js), its
                 ends on earthed structure tops
     earth       an earth conductor below ground, bonding plant to the grid

   Local frame: x along it, from its start (-L/2) to its end (+L/2); y across, the phases at
   -p, 0, +p for three; z up. */

import { def, r2 } from './common.js';

export const CONN_KINDS = [['cond', 'Overhead conductor'], ['tube', 'Tubular conductor'], ['cable', 'Power cable'], ['ctrl', 'Control cable'], ['ew', 'Earthwire (shield wire)'], ['earth', 'Earth conductor']];
export const overhead = k => k === 'cond' || k === 'tube' || k === 'ew';
export const isLive = k => k === 'cond' || k === 'tube' || k === 'cable';

def({
  type: 'wire', name: 'Connection', short: 'Connection', group: 'line', desig: 'C1', kind: 'item', route: true,
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 0.5, max: 600, step: 0.5, def: () => 10, hide: true },
    { k: 'kind', label: 'What it is', opts: CONN_KINDS, def: () => 'cond', tip: '', tipOpts: {
      cond: 'a strung conductor between two terminals, live: the checks hold its ends to terminals of one voltage and its lowest point above the safety clearance H.',
      tube: 'a rigid tube on its terminals, live, checked as a conductor.',
      cable: 'a power cable. Where it runs along a trench it is counted in the trench\u2019s fill; laid outside one it must be set direct buried.',
      ctrl: 'a control or protection multicore, counted in the trenches it runs along.',
      ew: 'an overhead earthwire between two earthed structures (masts, gantry peaks). It joins the lightning shielding study.',
      earth: 'a buried copper conductor bonding plant to the earth grid.' } },
    { k: 'ph', label: 'Conductors', opts: [['3', 'Three phases'], ['1', 'One']], def: (c, P) => P.kind === 'cond' || P.kind === 'tube' || P.kind === 'cable' ? '3' : '1', when: P => P.kind === 'cond' || P.kind === 'tube' || P.kind === 'cable' },
    { k: 'z', label: 'Height at its ends', unit: 'm', min: 2, max: 60, step: 0.1, def: (c, P) => r2(P.kind === 'ew' ? (c.spanZ || 10) + 3 : P.kind === 'tube' ? (c.busZ || 7) : (c.spanZ || 9)), when: P => overhead(P.kind), tip: 'Above finished ground level. The checks hold its lowest point above the safety clearance H.' },
    { k: 'sag', label: 'Sag', unit: 'm', min: 0, max: 10, step: 0.05, def: (c, P) => r2(P.kind === 'tube' ? 0 : Math.min(3, P.L * (P.kind === 'ew' ? 0.012 : 0.02))), when: P => P.kind === 'cond' || P.kind === 'ew' },
    { k: 'p', label: 'Phase spacing', unit: 'm', min: 0.1, max: 12, step: 0.05, def: c => c.p || 2.5, when: P => (P.kind === 'cond' || P.kind === 'tube') && P.ph !== '1' },
    { k: 'lay', label: 'Laid', opts: [['trench', 'In a trench or duct'], ['direct', 'Direct buried']], def: () => 'trench', when: P => P.kind === 'cable' || P.kind === 'ctrl' || P.kind === 'earth',
      tip: 'In a trench, the checks hold it inside one along its length. Direct buried, it may run anywhere below ground.' },
    { k: 'spec', label: 'Conductor or cable', text: true, def: () => '', tip: 'What it is made of, for the schedule (ACSR 400 mm\u00b2, 3 \u00d7 630 mm\u00b2 Cu XLPE, 7/3.25 SC/GZ, 120 mm\u00b2 Cu).' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: (c, P) => P.L >= 8 ? 'on' : 'off' }],
  build(P, ctx) {
    const c = (ctx && ctx.c) || {}, L = P.L, x0 = -L / 2, x1 = L / 2, prims = [];
    const k = P.kind;
    const ys = (k === 'cond' || k === 'tube') && P.ph !== '1' ? [-P.p, 0, P.p] : [0];
    const run = (y, z, sag, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x0 + L * t, y, z - 4 * sag * t * (1 - t)]; });
    if (overhead(k)) {
      const r = k === 'ew' ? 0.006 : k === 'tube' ? Math.max(0.03, (c.tube || 0.1) / 2) : Math.max(0.008, (c.cond || 0.028) / 2);
      const m = k === 'ew' ? 'steelw' : k === 'tube' ? 'alu' : 'cond';
      ys.forEach((y, i) => prims.push({ k: 'tube', pts: run(y, P.z, k === 'tube' ? 0 : P.sag), r, m, phase: ys.length > 1 ? i : undefined }));
    } else {
      const z = k === 'earth' ? -0.6 : P.lay === 'direct' ? -0.9 : -0.5, r = k === 'ctrl' ? 0.0125 : k === 'earth' ? 0.007 : 0.04;
      prims.push({ k: 'tube', pts: [[x0, 0, z], [x1, 0, z]], r, m: k === 'earth' ? 'cu' : 'cable', hid: 1 });
    }
    const zt = overhead(k) ? P.z : 0;
    return { prims, term: { a: [x0, 0, zt], b: [x1, 0, zt] }, nolabel: P.tag === 'off', run: L, phases: ys };
  },
});
