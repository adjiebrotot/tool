/* The Quick Builder: from a few answers (voltages, busbar scheme, how many bays of each kind,
   transformer size, land) to a whole concept design, laid out the way an air-insulated yard is
   usually arranged:

     one bay per column of the yard, lines out on one side of the busbars and transformers on
     the other, alternating along the busbars so each transformer keeps its fire separation;
     a sectionalised busbar splits the bays in two halves with the section between; a double
     busbar puts its coupler between the busbars; a transfer busbar runs behind the main one
     with a bypass disconnector teed by a high-level span; a breaker-and-a-half diameter spans
     from one busbar to the other with its circuits taken off at high level, lines out past one
     busbar and transformers past the other.

   Equipment along a bay is spaced by its own length plus a working gap, never closer than the
   yard's equipment pitch. Everything here is a starting point: every figure stays a parameter.  */

import { blankDesign, newYard, newEl, figs, today } from './model.js';
import { DEFS, resolveParams } from './library.js';
import { classOf, safety, oilClearance } from './classes.js';
import { layout } from './layout.js';
import { project, bboxOf } from './project.js';
import { oilGeom, lvCable } from './parts/power.js';

export const QB_DEFAULTS = {
  title: 'New substation', kv: 132, scheme: 'sbb', busType: 'strung', dsType: 'cb', cbType: 'cb',
  lines: 2, cables: 0, txs: 2, spares: 1, mva: 60, lv: 33, lvMode: 'outdoor', lvFeeders: 6,
  siteMode: 'auto', W: 140, D: 110, building: true, masts: true, roads: true, trenches: true,
};

export const TEMPLATES = [
  { id: 'zone132', name: '132/33 kV zone substation', text: 'Single busbar, two lines, two 60 MVA transformers, outdoor 33 kV yard', o: { title: '132/33 kV zone substation', kv: 132, scheme: 'sbb', lines: 2, txs: 2, mva: 60, lv: 33, lvMode: 'outdoor', lvFeeders: 6, spares: 1 } },
  { id: 'dist66', name: '66/11 kV distribution substation', text: 'Single busbar, two lines, two 30 MVA transformers, indoor 11 kV switchgear', o: { title: '66/11 kV distribution substation', kv: 66, scheme: 'sbb', lines: 2, txs: 2, mva: 30, lv: 11, lvMode: 'indoor', spares: 0 } },
  { id: 'sec132', name: '132 kV sectionalised busbar', text: 'Four lines and two 90 MVA transformers on two bus sections', o: { title: '132 kV sectionalised substation', kv: 132, scheme: 'sbbs', lines: 4, txs: 2, mva: 90, lv: 33, lvMode: 'indoor', spares: 0 } },
  { id: 'dbb150', name: '150/20 kV double busbar', text: 'Four lines, two 100 MVA transformers, coupler between the busbars', o: { title: '150/20 kV substation', kv: 150, scheme: 'dbb', lines: 4, txs: 2, mva: 100, lv: 20, lvMode: 'indoor', spares: 1 } },
  { id: 'mtb220', name: '220 kV main and transfer', text: 'Three lines, two 160 MVA transformers, bypass to the transfer busbar', o: { title: '220/66 kV substation', kv: 220, scheme: 'mtb', lines: 3, txs: 2, mva: 160, lv: 66, lvMode: 'indoor', spares: 0, busType: 'strung' } },
  { id: 'dbb275', name: '275 kV double busbar', text: 'Four lines, two 240 MVA transformers, tubular busbars', o: { title: '275/132 kV substation', kv: 275, scheme: 'dbb', lines: 4, txs: 2, mva: 240, lv: 132, lvMode: 'none', spares: 0, busType: 'tubular' } },
  { id: 'bh400', name: '400 kV breaker and a half', text: 'Three diameters: four lines and two 500 MVA transformers', o: { title: '400/132 kV substation', kv: 400, scheme: 'bh', lines: 4, txs: 2, mva: 500, lv: 132, lvMode: 'none', spares: 0, busType: 'tubular', dsType: 'db' } },
  { id: 'ren132', name: 'Renewable connection 132/33 kV', text: 'One line out, two 100 MVA transformers for a wind or solar farm', o: { title: 'Renewable connection substation', kv: 132, scheme: 'sbb', lines: 1, txs: 2, mva: 100, lv: 33, lvMode: 'indoor', spares: 1 } },
];

const R2 = v => Math.round(v * 100) / 100;

export function generate(input) {
  const o = Object.assign({}, QB_DEFAULTS, input || {});
  for (const k of ['lines', 'cables', 'txs', 'spares', 'lvFeeders']) o[k] = Math.max(0, Math.min(40, Math.round(+o[k] || 0)));
  if (o.lines + o.cables + o.txs + o.spares === 0) o.lines = 1;
  const d = blankDesign();
  d.meta.title = o.title || 'New substation';
  d.meta.date = today();
  const c0 = classOf(+o.kv || 132);
  const y = newYard(d, c0.kv, { scheme: o.scheme, busType: o.busType, dsType: o.dsType, x: 0, y: 0, name: c0.kv + ' kV switchyard' });
  d.yards.push(y);
  const c = figs(y), sf = safety(y);
  const ctx = { d, o, y, c, sf, items: [], walls: [] };

  if (o.scheme === 'bh') buildBH(ctx); else buildBays(ctx);
  placeTransformers(ctx);
  if (o.txs > 0 && o.lvMode === 'outdoor') buildLV(ctx);
  placeSecondary(ctx);
  fitSite(ctx);
  return d;
}

/* ---- Spacing ----------------------------------------------------------------------------- */
export function lenOf(c, type, P) { const defn = DEFS[type], R = resolveParams(defn, P || {}, c); return defn.len ? defn.len(R, c) : 1; }
export function gap(c, a, b) {
  const shunt = t => ['cvt', 'vt', 'sa', 'es'].includes(t.type) || t.type === 'gantry' || t.type === 'cse';
  const base = shunt(a) && shunt(b) ? 0.8 * c.pitch : shunt(a) || shunt(b) ? 0.85 * c.pitch : c.pitch;
  return Math.max(base, (lenOf(c, a.type, a.P) + lenOf(c, b.type, b.P)) / 2 + 1.5);
}
/* Lay a run of equipment out from x0: each entry { type, P, ...extra }, spaced by gap(). */
export function run(d, c, x0, list) {
  const out = [];
  let x = x0, prev = null;
  for (const e of list) {
    if (prev) x += gap(c, prev, e);
    const { type, P, ...extra } = e;
    out.push(newEl(d, type, x, Object.assign({ P: P || {} }, extra)));
    prev = e;
  }
  return out;
}
export function legOff(c, sf) { const cw = Math.min(1.2, 0.55 + 0.0014 * c.Um); return Math.max(1.8, sf.N / 1000 + cw / 2 + 0.5); }
function dsLen(c, variant) { return lenOf(c, 'ds', variant ? { variant } : {}); }

/* ---- Single, sectionalised, double and main-and-transfer busbars ------------------------- */
function buildBays(ctx) {
  const { d, o, y, c, sf } = ctx;
  const S = o.scheme, lo = legOff(c, sf), Np = sf.Npp / 1000;
  const cbT = o.cbType === 'cbdt' ? 'cbdt' : 'cb', withCT = cbT === 'cb';
  const pg = o.dsType === 'pg';
  let S2 = 0;
  // Busbars
  if (S === 'dbb') {
    // The coupler sits between the busbars: their spacing fits it
    const q = { type: 'ds' }, list = [q, { type: cbT }].concat(withCT ? [{ type: 'ct' }] : []).concat([q]);
    let x = 0; for (let i = 1; i < list.length; i++) x += gap(c, list[i - 1], list[i]);
    S2 = R2(Math.max(2 * c.bp + 2 * lo + 1, x + 1));
  }
  if (S === 'mtb') S2 = R2(Math.max(2 * c.bp + 2 * lo + 1, 2 * (c.bp + Np + dsLen(c, 'cb') / 2 + 0.6)));
  if (S === 'mtb') raiseSpan(y, c, sf, 3 * c.pitch + S2);

  // Bays: lines and cables on +1, transformers on -1 (all on +1 with a transfer busbar)
  const north = [], south = [];
  for (let i = 0; i < o.lines; i++) north.push({ kind: 'line', n: i + 1 });
  for (let i = 0; i < o.cables; i++) north.push({ kind: 'cable', n: i + 1 });
  const txSide = S === 'mtb' ? 1 : -1;
  const txs = [];
  for (let i = 0; i < o.txs; i++) txs.push({ kind: 'tx', n: i + 1 });
  for (let i = 0; i < o.spares; i++) (north.length <= txs.length ? north : south).push({ kind: 'spare', n: i + 1 });

  // Transformer column step: bunds and fire separation
  const step = txStep(ctx);
  ctx.txStep = step;
  const arrange = (N, T) => {
    // Alternate a northern bay and a transformer, keeping transformers step columns apart
    const cols = [];
    let ni = 0, ti = 0, lastT = -99;
    while (ni < N.length || ti < T.length) {
      const i = cols.length;
      const canT = ti < T.length && i - lastT >= step;
      const wantT = canT && (ni >= N.length || (cols.length && cols[cols.length - 1].side > 0) || ti * (N.length + 1) <= ni * (T.length + 1));
      if (wantT) { cols.push(Object.assign({ side: txSide }, T[ti++])); lastT = i; }
      else if (ni < N.length) cols.push(Object.assign({ side: 1 }, N[ni++]));
      else cols.push(null);   // a gap to keep transformers apart
    }
    return cols;
  };
  let cols;
  const southSp = south;
  if (S === 'sbbs' || S === 'dbb' || S === 'mtb') {
    const half = a => [a.slice(0, Math.ceil(a.length / 2)), a.slice(Math.ceil(a.length / 2))];
    const [nA, nB] = half(north), [tA, tB] = half(txs);
    const A = arrange(nA, tA), B = arrange(nB, tB);
    const mid = S === 'sbbs' ? (c.kv >= 220 ? [{ kind: 'section' }, null] : [{ kind: 'section' }]) : [{ kind: S === 'dbb' ? 'coupler' : 'tcoupler', side: 1 }];
    cols = A.concat(mid, B);
  } else cols = arrange(north, txs);
  for (const sp of southSp) cols.push(Object.assign({ side: -1 }, sp));
  while (cols.length && cols[cols.length - 1] === null) cols.pop();

  // Busbars, now the columns are known
  if (S === 'sbbs') {
    const k = cols.findIndex(v => v && v.kind === 'section'), span = cols[k + 1] === null && c.kv >= 220 ? 2 : 1;
    y.buses.push({ id: 'u1', name: 'Bus section 1', s: 0, to: k - 1 }, { id: 'u2', name: 'Bus section 2', s: 0, from: k + span });
  } else if (S === 'dbb') y.buses.push({ id: 'u1', name: 'Bus 1', s: 0 }, { id: 'u2', name: 'Bus 2', s: S2 });
  else if (S === 'mtb') y.buses.push({ id: 'u1', name: 'Main bus', s: 0 }, { id: 'u2', name: 'Transfer bus', s: -S2 });
  else y.buses.push({ id: 'u1', name: 'Main bus', s: 0 });

  const busOf = col => S === 'sbbs' ? (col < cols.findIndex(v => v && v.kind === 'section') ? 'u1' : 'u2') : 'u1';
  const names = { line: 'Line', cable: 'Cable', tx: 'Transformer', spare: 'Future bay' };
  cols.forEach((b, col) => {
    if (!b) return;
    if (b.kind === 'section') {
      const span = cols[col + 1] === null && c.kv >= 220 ? 2 : 1, L = span * c.W, ql = dsLen(c, o.dsType === 'pg' ? 'cb' : o.dsType);
      const eq = [
        newEl(d, 'ds', R2(ql / 2 + 0.8), { bus: 'u1', desig: 'Q1', P: o.dsType === 'pg' ? { variant: 'cb' } : {} }),
        newEl(d, cbT, R2(L / 2), { desig: 'Q0' }),
        newEl(d, 'ds', R2(L - ql / 2 - 0.8), { bus: 'u2', desig: 'Q2', P: o.dsType === 'pg' ? { variant: 'cb' } : {} }),
      ];
      y.bays.push({ id: 'b' + col, name: 'Bus section', kind: 'coupler', col, side: 1, inline: true, bus: 'u1', span, eq });
      return;
    }
    const side = b.side || 1;
    const bay = { id: 'b' + col, name: b.kind === 'coupler' ? 'Bus coupler' : b.kind === 'tcoupler' ? 'Transfer coupler' : names[b.kind] + ' ' + b.n, kind: b.kind === 'tcoupler' ? 'coupler' : b.kind, col, side, eq: [] };
    if (b.kind === 'spare') { y.bays.push(bay); return; }
    // Bus disconnectors, from the back of the bay forward
    const bx = { u1: 0, u2: side * (S === 'mtb' ? -S2 : S2) };
    const busDs = (bus, x, desig, extra = {}) => newEl(d, 'ds', R2(x), Object.assign({ bus, desig, P: pg ? { variant: 'pg' } : {} }, extra));
    let front = 0;   // where the feeder's own equipment starts
    const eq = bay.eq;
    if (b.kind === 'coupler') {
      // Q1 under bus 1, breaker and CT between the busbars, Q2 just short of bus 2
      const list = run(d, c, 0, [{ type: 'ds', bus: 'u1', desig: 'Q1', P: pg ? { variant: 'pg' } : {} }, { type: cbT, desig: 'Q0' }].concat(withCT ? [{ type: 'ct', desig: 'T1' }] : []));
      eq.push(...list);
      eq.push(busDs('u2', pg ? S2 : S2 - 1, 'Q2', pg ? { rot: 180 } : {}));
      y.bays.push(bay); return;
    }
    if (S === 'dbb') {
      if (side > 0) { eq.push(busDs('u1', 0, 'Q1')); eq.push(busDs('u2', S2, 'Q2')); front = S2; }
      else { eq.push(busDs('u2', -S2, 'Q2')); eq.push(busDs('u1', 0, 'Q1')); front = 0; }
    } else eq.push(busDs(S === 'sbbs' ? busOf(col) : 'u1', 0, 'Q1'));
    // The feeder's run outward
    const head = eq[eq.length - 1];
    const list = [{ type: cbT, desig: 'Q0' }].concat(withCT ? [{ type: 'ct', desig: 'T1' }] : []);
    if (b.kind === 'line') list.push({ type: 'ds', desig: 'Q9', P: { variant: pg ? 'cb' : o.dsType, es: 'b' } }, { type: 'cvt', desig: 'T5' }, { type: 'sa', desig: 'F1' }, { type: 'gantry', desig: 'G1' });
    else if (b.kind === 'cable') list.push({ type: 'ds', desig: 'Q9', P: { variant: pg ? 'cb' : o.dsType, es: 'b' } }, { type: 'sa', desig: 'F1' }, { type: 'cse', desig: 'X1' });
    else if (b.kind === 'tx') list.push({ type: 'sa', desig: 'F1' });
    const x0 = front + gap(c, { type: 'ds', P: head.P }, list[0]);
    const out = run(d, c, x0, list);
    eq.push(...out);
    if (S === 'mtb' && b.kind !== 'coupler') {
      // Bypass from the transfer busbar to the line side, by a span over the main busbar
      const src = out.find(e => e.desig === 'Q9') || out.find(e => e.type === 'ct') || out.find(e => e.type === cbT);
      eq.push(newEl(d, 'ds', R2(-S2 / 2), { bus: 'u2', desig: 'Q7', link: { from: src.id }, P: { variant: pg ? 'cb' : o.dsType } }));
    }
    if (b.kind === 'tx') { bay.feeds = { item: null, w: 'hv' }; bay._tx = b.n; }
    y.bays.push(bay);
  });
  // Transfer coupler: Q1 on the main bus, breaker out front, Q2 to the transfer bus by a span
  for (const bay of y.bays) if (bay.name === 'Transfer coupler') {
    const list = run(d, c, 0, [{ type: 'ds', bus: 'u1', desig: 'Q1', P: pg ? { variant: 'pg' } : {} }, { type: cbT, desig: 'Q0' }].concat(withCT ? [{ type: 'ct', desig: 'T1' }] : []));
    bay.eq = list.concat([newEl(d, 'ds', R2(-S2 / 2), { bus: 'u2', desig: 'Q2', link: { from: list[list.length - 1].id }, P: { variant: pg ? 'cb' : o.dsType } })]);
  }
}

/* High-level spans cross a busbar: keep the phase to phase clearance over its conductors and N
   over its portals, with the sag of a span of length L. */
export function raiseSpan(y, c, sf, L) {
  const strung = y.busType !== 'tubular';
  const need = Math.max(c.busZ + sf.Npp / 1000, (strung ? c.busZ + 1.9 + 0.3 : c.busZ + 0.2) + sf.N / 1000) + 0.02 * L + 0.55 + 0.3;
  if (need > c.spanZ) { y.fig.spanZ = Math.ceil(need * 2) / 2; c.spanZ = y.fig.spanZ; }
}

/* ---- Breaker and a half ------------------------------------------------------------------ */
// The run of a diameter from bus 1 (x = 0) to bus 2 (x = Ld), and where its circuits leave.
function diameterGeom(c, sf, o) {
  const lo = legOff(c, sf), pg = o.dsType === 'pg', cbT = o.cbType === 'cbdt' ? 'cbdt' : 'cb', withCT = cbT === 'cb';
  const dsP = pg ? { variant: 'cb' } : {};
  const seq = [['ds', 'Q11'], [cbT, 'Q01'], withCT && ['ct', 'T11'], ['ds', 'Q12'], ['ds', 'Q21'], [cbT, 'Q02'], withCT && ['ct', 'T12'], ['ds', 'Q22'], ['ds', 'Q31'], [cbT, 'Q03'], withCT && ['ct', 'T13']].filter(Boolean);
  let x = 0;
  const xs = [];
  seq.forEach((s, i) => {
    if (i) x += gap(c, { type: seq[i - 1][0], P: dsP }, { type: s[0], P: dsP }) + ((seq[i - 1][1] === 'Q12' || seq[i - 1][1] === 'Q22') ? 1.5 : 0);
    xs.push(R2(x));
  });
  const lastDs = x + gap(c, { type: seq[seq.length - 1][0] }, { type: 'ds', P: dsP });
  const Ld = R2(pg ? lastDs : lastDs + 1);
  return { seq, xs, Ld, lo, pg, dsP, out1: c.bp + lo + 2.0, sh: 0.85 * c.pitch };
}
/* One diameter: circuit A (a line or cable) past bus 1, circuit B (a transformer, line or cable)
   past bus 2. Ld is where bus 2 is. Gives { eq, feeds?, names }. */
export function diameterEq(d, c, G, A, B, Ld) {
  const { seq, xs, pg, dsP, out1, sh } = G;
  const eq = [], byDesig = {}, names = [];
  seq.forEach((s, i) => {
    const extra = { desig: s[1], P: s[0] === 'ds' ? Object.assign({}, dsP) : {} };
    if (s[1] === 'Q11') { extra.bus = 'u1'; if (pg) extra.P = { variant: 'pg' }; }
    const el = newEl(d, s[0], xs[i], extra);
    byDesig[s[1]] = el; eq.push(el);
  });
  const q32 = newEl(d, 'ds', pg ? Ld : Ld - 1, { bus: 'u2', desig: 'Q32', P: pg ? { variant: 'pg' } : Object.assign({}, dsP) });
  if (pg) q32.rot = 180;
  eq.push(q32);
  let feeds = null;
  if (B) {
    const g = newEl(d, B.kind === 'cable' ? 'cse' : 'gantry', R2(Ld + out1 + 2 * sh), { desig: B.kind === 'cable' ? 'X2' : 'G2', link: { from: byDesig.Q22.id } });
    if (B.kind === 'tx') { g.P = { stub: 0, peak: 0 }; eq.push(g, newEl(d, 'sa', R2(Ld + out1 + 3 * sh), { desig: 'F1B' })); feeds = { item: null, w: 'hv' }; names.push('Transformer ' + B.n); }
    else { eq.push(newEl(d, 'sa', R2(Ld + out1), { desig: 'F1B' })); if (B.kind === 'line') eq.push(newEl(d, 'cvt', R2(Ld + out1 + sh), { desig: 'T5B' })); eq.push(g); names.push((B.kind === 'cable' ? 'Cable ' : 'Line ') + B.n); }
  }
  if (A) {
    eq.push(newEl(d, 'sa', R2(-out1), { desig: 'F1A' }));
    if (A.kind === 'line') eq.push(newEl(d, 'cvt', R2(-out1 - sh), { desig: 'T5A' }));
    eq.push(newEl(d, A.kind === 'cable' ? 'cse' : 'gantry', R2(-out1 - 2 * sh), { desig: A.kind === 'cable' ? 'X1' : 'G1', rot: 180, link: { from: byDesig.Q12.id } }));
    names.unshift((A.kind === 'cable' ? 'Cable ' : 'Line ') + A.n);
  }
  return { eq, feeds, names };
}
export { diameterGeom };

function buildBH(ctx) {
  const { d, o, y, c, sf } = ctx;
  const G = diameterGeom(c, sf, o);
  const circuits = [];
  for (let i = 0; i < o.txs; i++) circuits.push({ kind: 'tx', n: i + 1 });
  const lines = [];
  for (let i = 0; i < o.lines; i++) lines.push({ kind: 'line', n: i + 1 });
  for (let i = 0; i < o.cables; i++) lines.push({ kind: 'cable', n: i + 1 });
  const nD = Math.max(Math.ceil((o.txs + lines.length) / 2), o.txs, 1);
  ctx.txStep = 1;
  const Ld = G.Ld;
  y.buses.push({ id: 'u1', name: 'Bus 1', s: 0 }, { id: 'u2', name: 'Bus 2', s: Ld });
  raiseSpan(y, c, sf, Ld / 2 + G.out1 + 1.7 * c.pitch);
  let li = 0, ti = 0;
  for (let k = 0; k < nD; k++) {
    // Circuit A, past bus 1, is a line; circuit B, past bus 2, a transformer while one is left
    const A = li < lines.length && !(ti < circuits.length && nD - k <= circuits.length - ti && lines.length - li <= 0) ? lines[li++] : null;
    const B = ti < circuits.length ? circuits[ti++] : li < lines.length ? lines[li++] : null;
    const D = diameterEq(d, c, G, A, B, Ld);
    const bay = { id: 'd' + (k + 1), name: 'Diameter ' + (k + 1) + (D.names.length ? ' (' + D.names.join(', ') + ')' : ''), kind: 'line', col: k, side: 1, eq: D.eq };
    if (D.feeds) { bay.feeds = D.feeds; bay._tx = B.n; }
    y.bays.push(bay);
  }
  for (let i = 0; i < o.spares; i++) y.bays.push({ id: 'b' + (nD + i), name: 'Future diameter', kind: 'spare', col: nD + i, side: 1, eq: [] });
}

/* ---- Transformers ------------------------------------------------------------------------ */
function txParams(o, c) {
  return { mva: +o.mva || 60, hv: c.kv, lv: +o.lv || 33 };
}
// The outline of the generator's transformer, from the same figures its drawing uses.
function txOutline(P) { return oilGeom({ L: P.L, W: P.W, H: P.H, radN: P.radN, bundM: P.bundM, oil: P.oil }); }
/* How many yard columns one transformer takes: its bund, the bund walls and a fire wall at each
   end (should one be needed), and a 1.3 m walkway between neighbouring bunds. */
function txStep(ctx) {
  const { o, c } = ctx;
  if (!o.txs) return 1;
  const P = resolveParams(DEFS.tx, txParams(o, c), c), G = txOutline(P);
  return Math.max(1, Math.ceil((2 * (G.by + 0.25) + 1.3) / c.W));
}
/* Each transformer stands at the end of its bay, its HV bushings to the bay and its LV side (and
   the rails it is rolled out on) to the road, so it can be taken out without moving other plant.
   Fire walls stand at the ends that face a neighbour closer than the separation G the oil asks
   for (IEC 61936-1 Table 3, measured between the units, radiators included). */
function placeTransformers(ctx) {
  const { d, o, y, c } = ctx;
  const bays = y.bays.filter(b => b.feeds);
  if (!bays.length) return;
  const yaw0 = y.rot * Math.PI / 180;
  const P0 = resolveParams(DEFS.tx, txParams(o, c), c), G0 = txOutline(P0);
  const bx = G0.bx, by = G0.by;
  const G = oilClearance(P0.oil).other;
  const foot = P0.L + 2 * G0.radD + 1.0;               // along the row: tank, radiators, 0.5 m each end
  const list = [];
  for (const bay of bays) {
    const last = bay.eq.reduce((m, e) => Math.max(m, e.x), 0);
    const sx = last + 2.5 + bx + 0.25;                  // bay x of the transformer centre, past the bund wall
    const u = (bay.col + 0.5) * c.W, s = bay.side * sx;
    const wx = y.x + u * Math.cos(yaw0) - s * Math.sin(yaw0), wy = y.y + u * Math.sin(yaw0) + s * Math.cos(yaw0);
    const bayYaw = y.rot + (bay.side > 0 ? 90 : -90);
    const it = { id: 'tr' + bay._tx, type: 'tx', x: R2(wx), y: R2(wy), rot: ((bayYaw + 180) % 360 + 360) % 360, desig: 'TR' + bay._tx, P: txParams(o, c), yard: y.id };
    d.items.push(it);
    bay.feeds.item = it.id;
    delete bay._tx;
    list.push({ it, u, bay, sx });
  }
  list.sort((a, b) => a.u - b.u);
  for (let i = 0; i < list.length; i++) {
    const L = list[i];
    const sides = [];
    for (const N of [list[i - 1], list[i + 1]]) {
      if (!N) continue;
      const gapM = Math.abs(N.u - L.u) - foot;
      if (gapM >= G) continue;
      // Which local end faces the neighbour: local +y is the yard's u turned with the item
      const r = L.it.rot * Math.PI / 180, ly = -(N.it.x - L.it.x) * Math.sin(r) + (N.it.y - L.it.y) * Math.cos(r);
      sides.push(ly > 0 ? 'r' : 'l');
    }
    if (sides.length) L.it.P.fw = sides.length === 2 ? 'both' : sides[0];
  }
  ctx.tx = { list, bx: bx + 0.25, by, P0, G: G0, cable: lvCable(P0) };
}

/* ---- LV yard, beyond the transformers ----------------------------------------------------- */
function buildLV(ctx) {
  const { d, o, y, c, tx } = ctx;
  if (!tx || !tx.list.length) return;
  const cl = classOf(+o.lv || 33);
  if (cl.kv >= c.kv) return;
  const side = tx.list[0].bay.side;                 // the side the transformers are on
  const m = Math.max(1, Math.floor(c.W / cl.W)), Wl = R2(c.W / m);
  const lv = newYard(d, cl.kv, { scheme: tx.list.length > 1 ? 'sbbs' : 'sbb', busType: 'tubular', dsType: 'cb', name: cl.kv + ' kV switchyard' });
  lv.fig.W = Wl;
  const cL = figs(lv), sfL = safety(lv);
  // Incomers point back at the transformers; feeders the other way
  const inSide = -side;
  // An incomer starts, at the transformer end, at the sealing ends of the cables from the
  // transformer's LV cable box (whose arresters stand on the tank, by the box), or takes a strung
  // connection to open LV bushings past its own arresters
  const inList = [{ type: 'ds', bus: null, desig: 'Q1' }, { type: 'cb', desig: 'Q0' }, { type: 'ct', desig: 'T1' }].concat(tx.cable ? [{ type: 'cse', desig: 'X1' }] : [{ type: 'sa', desig: 'F1' }]);
  const incomer = () => run(d, cL, 0, inList);
  const proto = incomer();
  const inLen = proto[proto.length - 1].x;
  // Bay x of the LV busbar, measured along the HV transformer bays
  const tMax = Math.max(...tx.list.map(t => t.sx));
  const road = o.roads ? 6.5 : 0;
  const sLV = tMax + tx.bx + 1.5 + road + inLen + (tx.cable ? 2.5 : 3.5);   // a sealing end may stand nearer the road than open plant
  // Columns: incomers under their transformers, feeders filling around them
  const yaw0 = y.rot * Math.PI / 180;
  lv.rot = y.rot;
  const sWorld = side * sLV;
  const u0 = Math.min(...tx.list.map(t => t.u)) - 0.5 * Wl;      // LV column 0 starts here
  lv.x = R2(y.x + u0 * Math.cos(yaw0) - sWorld * Math.sin(yaw0));
  lv.y = R2(y.y + u0 * Math.sin(yaw0) + sWorld * Math.cos(yaw0));
  const inCols = tx.list.map(t => Math.round((t.u - u0) / Wl - 0.5));
  const maxIn = Math.max(...inCols);
  let k = 0;
  const secCol = tx.list.length > 1 ? Math.round((inCols[0] + inCols[1]) / 2) : -1;
  const useSec = secCol > inCols[0] && secCol < inCols[1];
  const taken = new Set(inCols.concat(useSec ? [secCol] : []));
  const feedCols = [];
  for (let col = 0; feedCols.length < o.lvFeeders && col < 80; col++) if (!taken.has(col) || true) { if (col !== secCol || !useSec) feedCols.push(col); }
  const busFor = col => (useSec && col > secCol) ? 'u2' : 'u1';
  if (useSec) lv.buses.push({ id: 'u1', name: 'Bus section 1', s: 0, to: secCol - 1 }, { id: 'u2', name: 'Bus section 2', s: 0, from: secCol + 1 });
  else { lv.scheme = 'sbb'; lv.buses.push({ id: 'u1', name: cl.kv + ' kV bus', s: 0 }); }
  tx.list.forEach((t, i) => {
    const eq = incomer();
    eq[0].bus = busFor(inCols[i]);
    lv.bays.push({ id: 'lb' + i, name: 'Incomer ' + (i + 1), kind: 'tx', col: inCols[i], side: inSide, eq, feeds: { item: t.it.id, w: 'lv' } });
  });
  if (useSec) lv.bays.push({ id: 'ls', name: 'Bus section', kind: 'coupler', col: secCol, side: 1, inline: true, bus: 'u1', span: 1, eq: [
    newEl(d, 'ds', R2(dsLen(cL) / 2 + 0.4), { bus: 'u1', desig: 'Q1' }), newEl(d, 'cb', R2(Wl / 2), { desig: 'Q0' }), newEl(d, 'ds', R2(Wl - dsLen(cL) / 2 - 0.4), { bus: 'u2', desig: 'Q2' })] });
  feedCols.forEach((col, i) => {
    // Line disconnector with its earthing switch, so the breaker can be isolated from the cable
    const eq = run(d, cL, 0, [{ type: 'ds', bus: busFor(col), desig: 'Q1' }, { type: 'cb', desig: 'Q0' }, { type: 'ct', desig: 'T1' }, { type: 'ds', desig: 'Q9', P: { variant: 'cb', es: 'b' } }, { type: 'sa', desig: 'F1' }, { type: 'cse', desig: 'X1' }]);
    lv.bays.push({ id: 'lf' + i, name: 'Feeder ' + (i + 1), kind: 'cable', col, side: -inSide, eq });
  });
  d.yards.push(lv);
  ctx.lv = { yard: lv, sLV, inLen, side };
}

/* ---- Secondary: a marshalling kiosk for every bay with a breaker -------------------------
   An outdoor IP55 kiosk (1.2 m wide, 0.6 m deep, on a 0.2 m plinth) marshals the bay's CT, VT,
   breaker and disconnector wiring to the multicore cables back to the relay room. It stands
   beside the breaker and its CTs, its back against the bay cable trench (the line fitSite runs
   along the yard, 1.6 m past the nearest breaker) so the cables come straight up into it, and
   its doors facing the access way. It keeps out of every phase's plan footprint, and out of the
   reach of live parts and open disconnector blades, with 0.5 m to walk round it. Designations
   run K1, K2... across the site (IEC 81346: K, a location for secondary equipment). */
function placeSecondary(ctx) {
  const { d } = ctx;
  if (ctx.o.kiosks === false) return;
  const S = layout(d);
  const KL = 1.2, KW = 0.6, hx = KL / 2 + 0.2, hy = KW / 2 + 0.2, gap = 0.5;
  // Ground already taken, as world polygons: low plant (bottom under 3.2 m) and live envelopes
  const lowZ = q => q.k === 'box' ? q.c[2] - q.s[2] / 2 : q.k === 'cyl' || q.k === 'ins' ? Math.min(q.p[2], q.p[2] + q.a[2] * q.len) - q.r : q.k === 'lat' ? Math.min(q.p[2], q.q[2]) : q.k === 'sph' || q.k === 'ring' ? q.c[2] - (q.r || 0) : 0;
  const low = S.prims.filter(q => ['eq', 'bus', 'item', 'bld'].includes(q.L) && q.k !== 'tube' && lowZ(q) < 3.2);
  const polys = project(low, { mode: 'plan' }).map(s => s.t === 'circle' || s.t === 'ring' ? [[s.c[0] - s.r, s.c[1] - s.r], [s.c[0] + s.r, s.c[1] + s.r]] : s.pts);
  for (const R of Object.values(S.els)) {
    const F = R.F, x0 = R.el.x - R.len / 2, x1 = R.el.x + R.len / 2;
    for (const l of R.live || []) {
      const y = F.ph[l.k] != null ? F.ph[l.k] : 0, r = Math.max(l.halfW || 0, l.reach || 0) + 0.3;
      polys.push([[x0, y - r], [x1, y - r], [x1, y + r], [x0, y + r]].map(v => F.toWorld([v[0], v[1], 0])));
    }
  }
  // Every bay's phases, from the outer phase to the outer phase and the length of the bay: no
  // kiosk stands under or between them, only beside the bay
  for (const B of S.bays) {
    if (!B.placed.length) continue;
    const hw = Math.max(0.5, ...B.placed.flatMap(R => (R.live || []).map(l => Math.max(l.halfW || 0, l.reach || 0)))) + 0.3;
    const y0 = Math.min(...B.F.ph) - hw, y1 = Math.max(...B.F.ph) + hw;
    polys.push([[B.x0, y0], [B.x1, y0], [B.x1, y1], [B.x0, y1]].map(v => B.F.toWorld([v[0], v[1], 0])));
  }
  // The trench line of each yard side, in bay x, as fitSite lays it
  const trenchX = {};
  for (const yd of d.yards) for (const side of [1, -1]) {
    const cbs = yd.bays.filter(b => !b.inline && b.side === side && b.eq.length).map(b => b.eq.find(e => e.type === 'cb' || e.type === 'cbdt')).filter(Boolean);
    if (cbs.length) trenchX[yd.id + ':' + side] = Math.min(...cbs.map(e => e.x)) + 1.2 + 0.4;
  }
  // The trench strips themselves (0.9 m wide): a kiosk stands against one, never on one
  const trenches = [];
  for (const yd of d.yards) {
    const cY = figs(yd), yaw = yd.rot * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw);
    for (const side of [1, -1]) {
      const tx = trenchX[yd.id + ':' + side];
      if (tx == null) continue;
      const cols = yd.bays.filter(b => !b.inline && b.side === side && b.eq.length).map(b => b.col);
      const ua = Math.min(...cols) * cY.W - 6, ub = (Math.max(...cols) + 1) * cY.W, s0 = side * tx - 0.45, s1 = side * tx + 0.45;
      trenches.push([[ua, s0], [ub, s0], [ub, s1], [ua, s1]].map(v => [yd.x + v[0] * c - v[1] * s, yd.y + v[0] * s + v[1] * c]));
    }
  }
  let n = 0;
  const unplaced = [];
  for (const B of S.bays) {
    const bay = B.bay, F = B.F;
    if (bay.kind === 'spare') continue;
    for (const cb of B.placed.filter(R => R.el.type === 'cb' || R.el.type === 'cbdt')) {
    const inv = v => { const dx = v[0] - F.origin[0], dy = v[1] - F.origin[1], c = Math.cos(F.yaw), s = Math.sin(F.yaw); return [dx * c + dy * s, -dx * s + dy * c]; };
    // Everything taken, as boxes in this bay's frame
    const boxes = [];
    for (const P of polys) {
      let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity;
      for (const p of P) { const q = inv(p); a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); e = Math.max(e, q[1]); }
      boxes.push([a, b, c, e]);
    }
    const tbox = trenches.map(P => { const q = P.map(inv); return [Math.min(...q.map(v => v[0])), Math.min(...q.map(v => v[1])), Math.max(...q.map(v => v[0])), Math.max(...q.map(v => v[1]))]; });
    const free = (x, y) => !boxes.some(q => x - hy - gap < q[2] && x + hy + gap > q[0] && y - hx - gap < q[3] && y + hx + gap > q[1])
      && !tbox.some(q => x - hy < q[2] - 0.01 && x + hy > q[0] + 0.01 && y - hx < q[3] - 0.01 && y + hx > q[1] + 0.01);
    const tx = trenchX[B.yardId + ':' + bay.side];
    // Against the trench where it runs past this breaker (a breaker and a half diameter has three)
    const xt = tx != null && Math.abs(cb.el.x + 1.6 - tx) < 0.6 ? tx : cb.el.x + 1.6;
    // Past the trench (doors to the line side) first, then on the breaker's side of it (doors to
    // the busbar), then a little further along the bay where a crowded yard leaves no gap
    const xs = F.inline ? [0, 1, -1, 2, -2, 3, -3, 4, -4].map(k => [cb.el.x + k, 1]) : [[xt + 0.5 + hy, 1], [xt - 0.5 - hy, -1]];
    for (const dx of [0.5, 1.0, 1.5, 2.0, 2.5, 3.0]) if (!F.inline) xs.push([xt + 0.5 + hy + dx, 1]);
    // Inside the bay's own column first, then into the space towards the next one
    const ys = [];
    for (let y = 0; y <= (F.inline ? Math.max(10, F.W) : F.W * 0.8); y += 0.05) ys.push(+y.toFixed(2));
    const inside = y => Math.abs(y) + hx <= F.W / 2;
    const order = [...ys.filter(inside), ...ys.filter(inside).map(y => -y), ...ys.filter(y => !inside(y)), ...ys.filter(y => !inside(y)).map(y => -y)];
    let at = null;
    for (const [x, f] of xs) { for (const y of order) if (free(x, y)) { at = [x, y, f]; break; } if (at) break; }
    if (!at) { unplaced.push(B); continue; }
    const w = F.toWorld([at[0], at[1], 0]);
    const rot = ((F.yaw * 180 / Math.PI + 90 * at[2]) % 360 + 360) % 360;
    n++;
    d.items.push({ id: 'mk' + n, type: 'kiosk', x: R2(w[0]), y: R2(w[1]), rot: R2(rot), desig: 'K' + n, yard: B.yardId, bays: [bay.id], P: { L: KL, W: KW, H: 1.9 } });
    polys.push([[-hy, -hx], [hy, -hx], [hy, hx], [-hy, hx]].map(v => F.toWorld([at[0] + v[0], at[1] + v[1], 0])));
    }
  }
  // A bay with no room beside it (outdoor MV bays at 5.5 to 6 m pitch) shares the nearest kiosk
  // of its switchyard, as such bays usually do
  for (const B of unplaced) {
    const o = B.F.toWorld([0, 0, 0]);
    let best = null, bd = Infinity;
    for (const it of d.items) if (it.type === 'kiosk' && it.yard === B.yardId) { const dd = Math.hypot(it.x - o[0], it.y - o[1]); if (dd < bd) { bd = dd; best = it; } }
    if (best && !best.bays.includes(B.bay.id)) best.bays.push(B.bay.id);
  }
}

/* ---- Site: building, roads, trenches, masts, then the land around it all ----------------- */
function fitSite(ctx) {
  const { d, o, y, c } = ctx;
  // The yards and transformers as laid out so far
  let bb = extent(d);
  const tx = ctx.tx;
  const yaw0 = y.rot * Math.PI / 180;
  // Road along the transformers, between them and the LV yard, and in from the gate
  let roadY = null;
  if (o.roads && tx) {
    const side = tx.list[0].bay.side;
    const sR = Math.max(...tx.list.map(t => t.sx)) + tx.bx + 1.5 + 3.25;
    roadY = y.y + side * sR;
  }
  // Indoor LV switchgear building beyond the transformers
  if (o.txs > 0 && o.lvMode === 'indoor' && tx) {
    const side = tx.list[0].bay.side;
    const sB = Math.max(...tx.list.map(t => t.sx)) + tx.bx + (o.roads ? 6.5 : 0) + 1.5 + 6;
    const u0 = Math.min(...tx.list.map(t => t.u)), u1 = Math.max(...tx.list.map(t => t.u));
    const L = Math.max(15, u1 - u0 + 10);
    d.items.push({ id: 'lvb', type: 'bld', x: R2(y.x + (u0 + u1) / 2), y: R2(y.y + side * (sB + 5)), rot: 0, desig: 'B2', P: { L: R2(L), W: 10, H: 5, label: (+o.lv || 33) + ' kV switchgear building' } });
    if (o.trenches) for (const t of tx.list) {
      const len = sB - t.sx - tx.bx + 0.5;
      d.items.push({ id: 'wlv' + t.it.id, type: 'trench', x: t.it.x, y: R2(y.y + side * (t.sx + tx.bx + len / 2)), rot: 90, desig: 'W' + (d.items.length + 1), P: { L: R2(len), W: 1.0 } });
    }
  }
  bb = extent(d);
  const margin = 4;
  // Control building at the west end of the yards, by the gate road
  let bld = null;
  if (o.building) {
    const L = c.kv >= 220 ? 30 : 22, W = c.kv >= 220 ? 12 : 10;
    // Far enough west of the transformers for their fire separation (a non-combustible wall)
    let east = bb.x0 - margin - 4;
    if (tx) for (const t of tx.list) {
      const G = oilClearance(tx.P0.oil).other, hx = tx.P0.L / 2 + (tx.P0.radN > 0 ? 1.15 : 0) + 0.5;
      east = Math.min(east, t.it.x - hx - G - 0.5);
    }
    bld = { id: 'cb1', type: 'bld', x: R2(east - W / 2 - 0.3), y: R2((bb.y0 + bb.y1) / 2), rot: 90, desig: 'B1', P: { L, W, H: 4.5, label: 'Control and relay building' } };
    d.items.push(bld);
  }
  bb = extent(d);
  if (o.roads) {
    const yMid = roadY != null ? roadY : (bb.y0 - 4);
    // Along the transformers, the whole length of the site works
    const xL = bb.x0 - 1, xR = bb.x1 + 1;
    d.items.push({ id: 'rd1', type: 'road', x: R2((xL + xR) / 2), y: R2(yMid), rot: 0, desig: 'RD1', P: { L: R2(xR - xL), W: 4.5 } });
    ctx.road = { y: yMid, x0: xL, x1: xR };
  }
  if (o.trenches) {
    // Along each yard, between the breakers and their CTs; then over to the control building
    for (const yd of d.yards) {
      const cY = figs(yd);
      for (const side of [1, -1]) {
        const bays = yd.bays.filter(b => !b.inline && b.side === side && b.eq.length);
        if (!bays.length) continue;
        const cbs = bays.map(b => b.eq.find(e => e.type === 'cb' || e.type === 'cbdt')).filter(Boolean);
        if (!cbs.length) continue;
        const xs = cbs.map(e => e.x), sx = side * (Math.min(...xs) + 1.2 + 0.4);
        const c0 = Math.min(...bays.map(b => b.col)), c1 = Math.max(...bays.map(b => b.col));
        const ua = c0 * cY.W - (bld && yd === y ? 6 : 0), ub = (c1 + 1) * cY.W;
        d.items.push({ id: 'wt' + yd.id + side, type: 'trench', x: R2(yd.x + (ua + ub) / 2), y: R2(yd.y + sx), rot: 0, desig: 'W' + (d.items.length + 1), P: { L: R2(ub - ua), W: 0.9 } });
      }
    }
  }
  bb = extent(d);
  if (o.masts) {
    // Masts at the corners of the HV equipment area, and every few bays along its sides
    const S = layout(d);
    const shapes = project(S.prims.filter(p => p.L === 'eq' || p.L === 'bus' || p.L === 'cond'), { mode: 'plan' });
    const e = bboxOf(shapes.filter(s => s.cls !== 'cond' || true));
    const h = Math.round(c.spanZ + 10);
    const xsN = Math.max(1, Math.round((e.x1 - e.x0) / 45));
    let n = 1;
    const boxes = itemBoxes(d);
    const clear = (x, y) => !boxes.some(b => x > b[0] - 1.6 && x < b[2] + 1.6 && y > b[1] - 1.6 && y < b[3] + 1.6);
    for (let i = 0; i <= xsN; i++) for (const yy of [e.y0 - 2, e.y1 + 2]) {
      const x0 = e.x0 + (e.x1 - e.x0) * i / xsN;
      let at = null;
      for (let t = 0; t <= 30 && !at; t++) for (const sg of [1, -1]) { const xx = x0 + sg * t; if (!at && clear(xx, yy)) at = xx; }
      if (at == null) continue;
      d.items.push({ id: 'lm' + n, type: 'mast', x: R2(at), y: R2(yy), rot: 0, desig: 'LM' + n, P: { h } });
      boxes.push([at - 1.1, yy - 1.1, at + 1.1, yy + 1.1]); n++;
    }
  }
  // The land: everything in, with E to the fence and room to walk round
  bb = extent(d);
  const sf = ctx.sf, E = sf.E / 1000, f = d.site.fence;
  const pad = f + E + 3;
  let W = Math.ceil((bb.x1 - bb.x0 + 2 * pad) / 5) * 5, D = Math.ceil((bb.y1 - bb.y0 + 2 * pad) / 5) * 5;
  if (o.siteMode === 'fixed') { W = Math.max(20, +o.W || W); D = Math.max(20, +o.D || D); }
  const dx = (W - (bb.x1 - bb.x0)) / 2 - bb.x0, dy = (D - (bb.y1 - bb.y0)) / 2 - bb.y0;
  for (const yd of d.yards) { yd.x = R2(yd.x + dx); yd.y = R2(yd.y + dy); }
  for (const it of d.items) { it.x = R2(it.x + dx); it.y = R2(it.y + dy); }
  d.site.W = W; d.site.D = D;
  // Gate on the side nearest the road, opposite the lines
  const road = d.items.find(i => i.id === 'rd1');
  if (road) {
    // Stretch the road to the fence at both ends, and run a spur to the gate
    road.P.L = R2(W - 2 * f - 1); road.x = R2(W / 2);
    const gateSide = road.y < D / 2 ? 's' : 'n';
    d.site.gateSide = gateSide;
    const gx = bld ? bld.x + bld.P.W / 2 + 4 : W / 2;
    d.site.gatePos = Math.min(0.9, Math.max(0.1, (gx - f) / (W - 2 * f)));
    const yEdge = gateSide === 's' ? f : D - f, len = Math.abs(road.y - yEdge);
    if (len > 3) d.items.push({ id: 'rd2', type: 'road', x: R2(gx), y: R2((road.y + yEdge) / 2), rot: 90, desig: 'RD2', P: { L: R2(len), W: 4.5 } });
  } else if (bld) { d.site.gateSide = 'w'; d.site.gatePos = 0.5; }
  d.draw.sheet = Math.max(W, D) > 260 ? 'A0' : 'A1';
}

// Plan boxes of the items placed so far (axis-aligned, for keeping masts clear of them).
function itemBoxes(d) {
  const S = layout(d), out = [];
  for (const it of d.items) {
    const sh = project(S.prims.filter(p => p.o === it.id && p.m !== 'stone'), { mode: 'plan' });
    const b = bboxOf(sh);
    if (isFinite(b.x0)) out.push([b.x0, b.y0, b.x1, b.y1]);
  }
  return out;
}

// Plan extent of the design (equipment, busbars, items), without the line stubs past the gantries.
export function extent(d) {
  const S = layout(d);
  const shapes = project(S.prims.filter(p => p.L !== 'site' && !(p.L === 'eq' && (p.m === 'cond' || p.m === 'steelw'))), { mode: 'plan' });
  const b = bboxOf(shapes);
  if (!isFinite(b.x0)) return { x0: 0, y0: 0, x1: 10, y1: 10 };
  return b;
}
