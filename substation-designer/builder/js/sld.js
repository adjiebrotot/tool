/* The single line diagram: the design drawn as its circuit, one line standing for the three
   phases, with IEC 60617 symbols. Not to scale; it reads the same design as the plan, so a bay
   added, a breaker dropped in or a transformer re-rated shows here at once.

   Each switchyard is a band, the highest voltage at the top. Its busbars run across: sections of
   one busbar end to end, parallel busbars one under the other. Lines and cables leave the top
   yard upwards; a bay that feeds a transformer goes down to it, and the transformer's LV side
   goes on down to the incomer of the yard below, or to the switchgear building that takes it.

   A bay is drawn from its busbar disconnectors out, its equipment in the order it stands in the
   bay (x along the bay): series parts in the line, shunt parts (VT, CVT, arrester, earthing
   switch) on a branch to earth, a disconnector's own earthing switch on its left. A coupler or a
   transfer bypass comes back to its other busbar on the right of the bay. A breaker-and-a-half
   diameter runs from bus 1 down to bus 2, its two circuits teed off between the breakers, one
   out past each busbar.

   sldScene(S, d) gives { prims, x0, y0, W, H, legend } in diagram units (y down, about a
   millimetre at full size); sheet.js fits it on the sheet and draws it with sldSvg. */

import { DEFS } from './library.js';
import { SCHEMES } from './model.js';

const C_EQ = 'sd-eq sd-l', C_COND = 'sd-cond sd-l', C_BUS = 'sd-bus sd-l';
const GAP = 1.2;            // between two stations along a bay
const LEG = 14;             // busbar to the bay's node, where the busbar disconnectors stand
const ROWGAP = 9;           // between parallel busbars
const OFF = 13;             // a return leg or a tapped circuit, right of the bay
const SHUNT = 12;           // a station with a branch to earth
const SLEN = { cb: 9, cbdt: 9, ds: 9, ct: 6, lt: 8 };
const FS = { el: 2.1, bay: 2.5, bus: 2.4, yard: 3.4, sub: 2.2, item: 2.3 };
export const SLD_FS_MIN = FS.el;   // the smallest label, for the sheet to keep at its text height
const LINE = 2.9;           // text line pitch
const tw = (s, size) => String(s).length * size * 0.56;
const f2 = v => (Math.round(v * 100) / 100).toString();
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const kvs = v => (Math.round(v * 100) / 100) + ' kV';

/* ---- Primitives ---------------------------------------------------------------------------- */
function scene() {
  const prims = [], used = new Set();
  return {
    prims, used,
    pl(pts, cls, o) { prims.push({ t: 'pl', pts, cls, o }); },
    fill(pts, cls, o) { prims.push({ t: 'pg', pts, cls, o }); },
    circ(c, r, cls, o) { prims.push({ t: 'c', c, r, cls, o }); },
    dot(c, o) { prims.push({ t: 'c', c, r: 0.6, cls: 'sd-dot', o }); },
    txt(x, y, s, size, cls, anchor, o) { if (s !== '' && s != null) prims.push({ t: 'tx', x, y, s: String(s), size, cls: cls || 'sd-s', anchor: anchor || 'start', o }); },
    pick(x0, y0, x1, y1, o) { prims.push({ t: 'pk', x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), o }); },
  };
}
// A symbol's own frame: b along the conductor (u), a across it, s its size
function frame(cx, cy, ux, uy, s = 1) {
  const nx = uy, ny = -ux;
  return { s, T: (a, b) => [cx + (a * nx + b * ux) * s, cy + (a * ny + b * uy) * s] };
}
const V = (cx, cy, s) => frame(cx, cy, 0, 1, s);
const H = (cx, cy, s) => frame(cx, cy, 1, 0, s);

/* ---- Symbols (IEC 60617, single line) --------------------------------------------------------
   In line: centred on the frame, terminals at b = ±L/2. To earth: hanging from b = 0. */
function earth(sc, F, b, o) {
  const T = F.T;
  sc.pl([T(-1.6, b), T(1.6, b)], C_EQ, o);
  sc.pl([T(-1.05, b + 0.65), T(1.05, b + 0.65)], C_EQ, o);
  sc.pl([T(-0.5, b + 1.3), T(0.5, b + 1.3)], C_EQ, o);
}
// Breaker, disconnector: a make contact, its fixed contact marked × or with a bar
function contact(sc, F, kind, o) {
  const T = F.T;
  sc.pl([T(0, 4.5), T(0, 2.2), T(-2.6, -2.3)], C_EQ, o);
  sc.pl([T(0, -2.2), T(0, -4.5)], C_EQ, o);
  if (kind === 'ds') sc.pl([T(-1.4, -2.2), T(1.4, -2.2)], C_EQ, o);
  else { sc.pl([T(-1, -3.2), T(1, -1.2)], C_EQ, o); sc.pl([T(-1, -1.2), T(1, -3.2)], C_EQ, o); }
}
function bumps(F, b0, b1, n) {
  const pts = [], L = (b1 - b0) / n;
  for (let i = 0; i < n; i++) for (let j = 0; j <= 8; j++) {
    if (i && !j) continue;
    const t = j / 8 * Math.PI;
    pts.push(F.T(Math.abs(L) / 2 * Math.sin(t), b0 + L * i + L / 2 * (1 - Math.cos(t))));
  }
  return pts;
}
function series(sc, type, F, o) {
  const T = F.T;
  if (type === 'cb' || type === 'cbdt') contact(sc, F, 'cb', o);
  else if (type === 'ds') contact(sc, F, 'ds', o);
  else if (type === 'ct') { sc.pl([T(0, 3), T(0, -3)], C_EQ, o); sc.circ(T(0, 0), 1.9 * F.s, C_EQ, o); }
  else if (type === 'lt') { sc.pl([T(0, 4), T(0, 3)], C_EQ, o); sc.pl(bumps(F, 3, -3, 3), C_EQ, o); sc.pl([T(0, -3), T(0, -4)], C_EQ, o); }
  else { sc.pl([T(0, 3), T(0, -3)], C_EQ, o); sc.pl([T(-1.5, -1.5), T(1.5, -1.5), T(1.5, 1.5), T(-1.5, 1.5), T(-1.5, -1.5)], C_EQ, o); }
}
function shunt(sc, type, F, o) {
  const T = F.T, s = F.s;
  if (type === 'sa') {
    sc.pl([T(0, 0), T(0, 1.5)], C_EQ, o);
    sc.pl([T(-1.2, 1.5), T(1.2, 1.5), T(1.2, 6.5), T(-1.2, 6.5), T(-1.2, 1.5)], C_EQ, o);
    sc.pl([T(0, 2.2), T(0, 5)], C_EQ, o);
    sc.fill([T(-0.65, 4.6), T(0.65, 4.6), T(0, 5.9)], 'sd-lvl', o);
    sc.pl([T(0, 6.5), T(0, 7.5)], C_EQ, o);
    earth(sc, F, 7.5, o);
  } else if (type === 'vt') {
    sc.pl([T(0, 0), T(0, 1.5)], C_EQ, o);
    sc.circ(T(0, 3.2), 1.7 * s, C_EQ, o); sc.circ(T(0, 5.6), 1.7 * s, C_EQ, o);
    sc.pl([T(0, 7.3), T(0, 8.3)], C_EQ, o);
    earth(sc, F, 8.3, o);
  } else if (type === 'cvt') {
    sc.pl([T(0, 0), T(0, 1.5)], C_EQ, o);
    sc.pl([T(-1.6, 1.5), T(1.6, 1.5)], C_EQ, o); sc.pl([T(-1.6, 2.4), T(1.6, 2.4)], C_EQ, o);
    sc.pl([T(0, 2.4), T(0, 3.2)], C_EQ, o);
    sc.circ(T(0, 4.5), 1.3 * s, C_EQ, o); sc.circ(T(0, 6.3), 1.3 * s, C_EQ, o);
    sc.pl([T(0, 7.6), T(0, 8.4)], C_EQ, o);
    earth(sc, F, 8.4, o);
  } else {
    // Earthing switch: a disconnector to earth
    sc.pl([T(0, 0), T(0, 1.6)], C_EQ, o);
    sc.pl([T(-1.3, 1.6), T(1.3, 1.6)], C_EQ, o);
    sc.pl([T(0, 7), T(0, 5.4), T(-2.3, 1.9)], C_EQ, o);
    earth(sc, F, 7, o);
  }
}
// Transformer windings: Y, Y with neutral, delta or zigzag, from the vector group
function winding(sc, c, r, w, o) {
  const at = a => [c[0] + r * Math.cos(a * Math.PI / 180), c[1] + r * Math.sin(a * Math.PI / 180)];
  if (/^d/i.test(w)) sc.pl([at(-90), at(30), at(150), at(-90)], C_EQ, o);
  else if (/^z/i.test(w)) for (const a of [-90, 30, 150]) { const p = at(a), q = at(a + 60); sc.pl([c, p, [p[0] + (q[0] - p[0]) * 0.5, p[1] + (q[1] - p[1]) * 0.5]], C_EQ, o); }
  else if (/^y/i.test(w)) for (const a of [-90, 30, 150]) sc.pl([c, at(a)], C_EQ, o);
}
function vector(v) {
  const m = /^\s*(YN|Y|D|ZN|Z)\s*(yn|y|d|zn|z)\s*(\d{1,2})?/i.exec(String(v || ''));
  return m ? { hv: m[1], lv: m[2] } : null;
}
/* A two-winding transformer, its terminal `t0` at (x, y) and the conductor going on in dir:
   two circles, winding `w0` (hv or lv) first. Gives the far terminal. */
function txSym(sc, x, y, dir, P, w0, o, s = 1) {
  const r = 4.5 * s, c1 = [x, y + dir * r], c2 = [x, y + dir * (r + 6.5 * s)];
  sc.circ(c1, r, C_EQ, o); sc.circ(c2, r, C_EQ, o);
  const vg = vector(P && P.vector);
  if (vg) {
    const near = w0 === 'lv' ? vg.lv : vg.hv, farW = w0 === 'lv' ? vg.hv : vg.lv;
    winding(sc, c1, 1.9 * s, near, o); winding(sc, c2, 1.9 * s, farW, o);
    // An earthed neutral: out of the side of the star winding
    [[c1, near], [c2, farW]].forEach(([c, w]) => {
      if (!/n$/i.test(w)) return;
      const ex = c[0] - r - 2.4 * s;
      sc.pl([[c[0] - r, c[1]], [ex, c[1]], [ex, c[1] + 1.2 * s]], C_EQ, o);
      earth(sc, V(ex, c[1], s), 1.2, o);
    });
  }
  return y + dir * (2 * r + 6.5 * s);
}

/* ---- What a bay is made of ---------------------------------------------------------------- */
const roleOf = e => (DEFS[e.type] || {}).role;
function analyse(bay) {
  const eq = bay.eq.filter(e => DEFS[e.type] && roleOf(e) !== 'support');
  const taps = eq.filter(e => e.link && !e.bus && roleOf(e) === 'end');
  const byp = eq.filter(e => e.link && e.bus).map(e => ({ el: e, bus: e.bus, from: e.link.from }));
  const main = eq.filter(e => !taps.includes(e) && !(e.link && e.bus)).sort((a, b) => a.x - b.x);
  const busDs = main.filter(e => e.bus);
  const lead = [], before = [], after = [];
  let core = [], far = null;
  if (!busDs.length) core = main.slice();
  else {
    const xb0 = Math.min(...busDs.map(e => e.x));
    for (const e of main) {
      if (e.x < xb0) { before.push(e); continue; }
      if (far) { if (!e.bus) after.push(e); continue; }
      if (e.bus) { if (!core.length) lead.push(e); else far = e; }
      else core.push(e);
    }
  }
  const xb0 = lead.length ? Math.min(...lead.map(e => e.x)) : -1e9;
  const out = { lead, core, far, byp, taps: [] };
  let usedA = false, usedB = false;
  for (const t of taps.sort((a, b) => a.x - b.x)) {
    const side = far && t.x > far.x ? 'B' : t.x < xb0 ? 'A' : 'B';
    let items = [];
    if (side === 'A' && !usedA) { items = before.slice().sort((a, b) => b.x - a.x); usedA = true; }
    if (side === 'B' && !usedB) { items = after.slice().sort((a, b) => a.x - b.x); usedB = true; }
    out.taps.push({ anchor: t, from: t.link.from, side, items });
  }
  if (!usedA && before.length) out.core = before.concat(out.core);
  if (!usedB && after.length && out.core.length) out.taps.push({ anchor: null, from: out.core[out.core.length - 1].id, side: 'B', items: after });
  return out;
}
function stations(els, junction) {
  const st = [];
  let endType = null, endEl = null;
  for (const e of els) {
    const role = roleOf(e);
    if (role === 'end') { endType = e.type === 'cse' ? 'cable' : 'line'; endEl = e; }
    else if (role === 'shunt') st.push({ e, k: 'shunt', len: SHUNT });
    else st.push({ e, k: 'series', len: SLEN[e.type] || 6 });
    if (junction.has(e.id) && role !== 'end') st.push({ k: 'node', id: e.id, len: 4 });
  }
  return { st, endType, endEl };
}
const lenOf = st => st.reduce((s, x) => s + x.len + GAP, 0);
function wrapName(s, w, size) {
  const max = Math.max(6, Math.floor(w / (size * 0.56)));
  const words = String(s).split(/\s+/), lines = [];
  let line = '';
  for (const wd of words) { if ((line + ' ' + wd).trim().length > max && line) { lines.push(line); line = wd; } else line = (line + ' ' + wd).trim(); }
  if (line) lines.push(line);
  if (lines.length > 2) lines.splice(1, lines.length - 1, (lines.slice(1).join(' ')).slice(0, max - 1) + '…');
  return lines;
}

/* ---- The diagram ------------------------------------------------------------------------- */
export function sldScene(S, d) {
  const sc = scene();
  const yards = S.yards.slice().sort((a, b) => (b.yard.kv || 0) - (a.yard.kv || 0));
  const bands = yards.map((yi, i) => planBand(S, yi, i === 0));
  const allB = bands.flatMap(b => b.bays);

  /* The ends of bays, and what each one does: a free end (arrow and name), a closed one (a
     coupler), a transformer below it, an item drawn on it, or an arrow to an item drawn
     elsewhere. */
  const ends = [];
  for (const band of bands) for (const B of band.bays) for (const E of B.ends) { E.band = band; E.B = B; E.d = d; E.S = S; ends.push(E); }
  const feedEnd = B => B.ends.find(E => E.feeds) || null;
  const txPlan = new Map();
  for (const it of d.items) {
    const R = S.items[it.id];
    if (!R || !['tx', 'reactor', 'capbank', 'aux'].includes(it.type)) continue;
    const hv = [], lv = [];
    for (const B of allB) if (B.bay.feeds && B.bay.feeds.item === it.id) { const E = feedEnd(B); if (E) (B.bay.feeds.w === 'lv' && it.type === 'tx' ? lv : hv).push(E); }
    const p = { it, R, hv, lv, zone: null, lvEnd: null, owner: null };
    if (it.type === 'tx' && hv.length && hv[0].dir > 0) {
      p.zone = hv[0]; hv[0].mode = 'zone';
      const k = bands.indexOf(hv[0].band);
      const lvE = lv.find(E => bands.indexOf(E.band) > k && E.dir < 0);
      if (lvE) { p.lvEnd = lvE; lvE.mode = 'lvzone'; lvE.tx = p; }
    } else if (hv.length || lv.length) {
      p.owner = hv[0] || lv[0]; p.owner.mode = 'decor';
    }
    for (const E of hv.concat(lv)) if (!E.mode) { E.mode = 'to'; }
    for (const E of hv.concat(lv)) E.tx = E.tx || p;
    txPlan.set(it.id, p);
  }
  for (const E of ends) if (!E.mode) E.mode = E.closed ? 'closed' : 'free';
  for (const E of ends) E.extra = endLen(E);

  // Each band's reach above its first busbar and below its last
  for (const band of bands) extents(band);

  // Stack the bands: a transformer zone under a band whose bays feed transformers
  let y = 0;
  bands.forEach(band => {
    band.oy = y + band.up + 4;
    band.bottom = band.oy + band.rows[band.rows.length - 1].y + band.down;
    const txs = [...txPlan.values()].filter(p => p.zone && p.zone.band === band);
    band.zoneTop = band.bottom + 3;
    band.txs = txs;
    const routes = txs.filter(p => p.lvEnd).length;
    const stubs = txs.some(p => !p.lvEnd);
    band.zoneH = txs.length ? 3 + 15.5 + Math.max(stubs ? 3 + 7 + 2 * LINE + 2 : 0, 6 + routes * 2.6) + 4 : 14;
    y = band.zoneTop + band.zoneH - 3;
  });
  // Line the bands up across: each lower band under the transformers that feed it
  bands.forEach((band, i) => {
    if (!i) { band.ox = 0; return; }
    const pairs = [...txPlan.values()].filter(p => p.lvEnd && p.lvEnd.band === band && p.zone);
    if (pairs.length) {
      const dx = pairs.map(p => (p.zone.band.ox + p.zone.xRel) - p.lvEnd.xRel);
      band.ox = dx.reduce((a, b) => a + b, 0) / dx.length;
    } else band.ox = bands[0].ox;
  });

  for (const band of bands) drawBand(sc, band);
  for (const band of bands) for (const p of band.txs) drawZoneTx(sc, band, p, d, S);

  // Equipment that no bay connects to
  const loose = [...txPlan.values()].filter(p => !p.hv.length && !p.lv.length);
  if (loose.length) {
    const yl = (bands.length ? bands[bands.length - 1].zoneTop + bands[bands.length - 1].zoneH : 0) + 6;
    sc.txt(0, yl, 'Not connected to a bay', FS.sub, 'sd-s sd-soft', 'start');
    loose.forEach((p, i) => {
      const x = 6 + i * 34;
      sc.pl([[x, yl + 3], [x, yl + 5]], C_COND, p.it.id);
      drawItem(sc, p, x, yl + 5, 1, p.it.type === 'tx' ? 'hv' : null, d, S, true);
    });
  }

  if (!bands.length && !loose.length) sc.txt(0, 0, 'Add a switchyard to draw its single line diagram.', FS.bay, 'sd-s sd-soft', 'middle');

  const bb = bboxOf(sc.prims);
  return { prims: sc.prims, x0: bb.x0, y0: bb.y0, W: Math.max(10, bb.x1 - bb.x0), H: Math.max(10, bb.y1 - bb.y0), legend: [...sc.used] };
}

/* ---- One band: rows, bays, columns ---------------------------------------------------------- */
function planBand(S, yi, isTop) {
  const y = yi.yard;
  const band = { yi, y, rows: [], busRow: {}, bays: [], conn: {} };
  const byS = new Map();
  for (const b of y.buses) { const k = Math.round((b.s || 0) * 100); if (!byS.has(k)) byS.set(k, []); byS.get(k).push(b); }
  band.rows = [...byS.entries()].sort((a, b) => a[0] - b[0]).map(([k, buses]) => ({ s: k / 100, buses, y: 0 }));
  if (!band.rows.length) band.rows.push({ s: 0, buses: [], y: 0 });
  band.rows.forEach((r, i) => r.buses.forEach(b => { band.busRow[b.id] = i; }));
  const rowOf = id => band.busRow[id] != null ? band.busRow[id] : 0;
  band.rowOf = rowOf;
  const firstBus = col => {
    const hit = y.buses.find(b => (b.from == null || col >= b.from) && (b.to == null || col <= b.to));
    return hit ? hit.id : y.buses[0] ? y.buses[0].id : null;
  };

  for (const rec of S.bays.filter(r => r.yardId === y.id)) {
    const bay = rec.bay, A = analyse(bay);
    // Busbar disconnectors left to right in the order of their busbars, bus 1 first
    A.lead.sort((a, b) => rowOf(a.bus) - rowOf(b.bus) || a.x - b.x);
    const B = { rec, bay, A, kind: 'normal', ends: [], col: bay.col || 0 };
    const leadBus = A.lead.length ? A.lead[0].bus : (bay.bus || firstBus(B.col));
    B.leadBus = leadBus;
    const leadRow = rowOf(leadBus);
    if (!bay.eq.length) B.kind = 'spare';
    else if (A.far && A.lead.length && bay.inline && rowOf(A.far.bus) === leadRow) B.kind = 'inline';
    else if (A.far && A.lead.length && y.scheme === 'bh' && rowOf(A.far.bus) !== leadRow) B.kind = 'diam';
    else if (A.far) { A.byp.push({ el: A.far, bus: A.far.bus, from: A.core.length ? A.core[A.core.length - 1].id : null, far: true }); }
    const junction = new Set(A.byp.map(b => b.from).concat(A.taps.map(t => t.from)));
    if (B.kind === 'inline') {
      B.st = stations([A.lead[0], ...A.core, A.far], new Set()).st;
      B.len = lenOf(B.st) + GAP;
    } else if (B.kind === 'diam') {
      const s = stations([...A.lead, ...A.core, A.far], junction);
      B.st = s.st; B.len = lenOf(s.st) + GAP;
      B.dir = rowOf(A.far.bus) > leadRow ? 1 : -1;
      const names = (/\(([^)]*)\)/.exec(bay.name) || [, ''])[1].split(',').map(t => t.trim()).filter(Boolean);
      const tapsAB = A.taps.slice().sort((a, b) => (a.side > b.side ? 1 : -1));
      tapsAB.forEach((t, i) => {
        const ts = stations(t.items.concat(t.anchor ? [t.anchor] : []), new Set());
        const nm = tapsAB.length === 2 ? names[i] : names[0];
        B.ends.push({ kind: 'tap', tap: t, dir: t.side === 'A' ? -B.dir : B.dir, st: ts.st, endType: t.anchor ? (t.anchor.type === 'cse' ? 'cable' : 'line') : ts.endType, endEl: t.anchor, name: nm || (t.side === 'A' ? 'Circuit A' : 'Circuit B') });
      });
      if (bay.feeds) { const E = B.ends.find(e => e.tap.side === 'B') || B.ends[0]; if (E) E.feeds = bay.feeds; }
    } else if (B.kind === 'spare') {
      B.dir = isTop ? -1 : 1;
      B.ends.push({ kind: 'main', dir: B.dir, st: [], name: bay.name, spare: true });
    } else {
      const f = bay.feeds;
      B.dir = f && f.w === 'lv' ? -1 : f ? 1 : bay.kind === 'coupler' ? 1 : y.scheme === 'bh' ? (leadRow === 0 ? -1 : 1) : isTop ? -1 : 1;
      const s = stations(A.core, junction);
      B.st = s.st;
      // A coupler closes on its other busbar: nothing goes on past it
      const last = A.core[A.core.length - 1];
      const closed = A.byp.some(b => b.far) || (bay.kind === 'coupler' && !s.endType && !f) || (!!last && !s.endType && !f && A.byp.some(b => b.from === last.id));
      B.ends.push({ kind: 'main', dir: B.dir, st: s.st, endType: s.endType, endEl: s.endEl, name: bay.name, closed, feeds: f && !closed ? f : null });
      for (const t of A.taps) {
        const ts = stations(t.items.concat(t.anchor ? [t.anchor] : []), new Set());
        B.ends.push({ kind: 'tap', tap: t, dir: B.dir, st: ts.st, endType: t.anchor ? (t.anchor.type === 'cse' ? 'cable' : 'line') : ts.endType, endEl: t.anchor, name: bay.name + (t.side === 'A' ? ' A' : ' B') });
      }
    }
    // Room it takes left and right of its centre line
    const legs = B.kind === 'normal' ? A.lead.length : 0, spread = legs > 1 ? (legs - 1) * 5 : 0;
    B.L = B.kind === 'inline' ? B.len / 2 + 4 : B.kind === 'spare' ? 10 : Math.max(11, spread + (legs > 1 ? 11 : 0));
    B.R = B.kind === 'inline' ? B.len / 2 + 4 : B.kind === 'spare' ? 10 : B.kind === 'diam' ? OFF + 17
      : Math.max(16, spread + 9, A.byp.length ? OFF + 9 + 5 * (A.byp.length - 1) : 0, A.taps.length ? OFF + 17 : 0);
    band.bays.push(B);
  }

  // Columns: a bay above and a bay below the busbars may share one
  const cols = new Map();
  for (const B of band.bays) {
    if (!cols.has(B.col)) cols.set(B.col, { up: [], down: [], solo: [] });
    const g = cols.get(B.col);
    if (B.kind === 'inline' || B.kind === 'diam') g.solo.push(B); else (B.dir < 0 ? g.up : g.down).push(B);
  }
  let cur = 0;
  band.colX = {};
  for (const col of [...cols.keys()].sort((a, b) => a - b)) {
    const g = cols.get(col), x0 = cur;
    for (const B of g.solo) { B.x = cur + B.L; cur += B.L + B.R; }
    const n = Math.max(g.up.length, g.down.length);
    for (let i = 0; i < n; i++) {
      const u = g.up[i], dn = g.down[i];
      const L = Math.max(u ? u.L : 0, dn ? dn.L : 0), R = Math.max(u ? u.R : 0, dn ? dn.R : 0);
      if (u) u.x = cur + L; if (dn) dn.x = cur + L;
      cur += L + R;
    }
    band.colX[col] = [x0, cur];
  }
  band.width = Math.max(cur, 40);
  for (const B of band.bays) for (const E of B.ends) E.xRel = B.x + (E.kind === 'tap' ? OFF : 0);

  // Rows: a diameter needs its whole length between its two busbars
  const diamLen = Math.max(0, ...band.bays.filter(B => B.kind === 'diam').map(B => B.len));
  let ry = 0;
  band.rows.forEach((r, i) => { r.y = ry; ry += diamLen ? diamLen + 6 : ROWGAP; void i; });
  return band;
}

// How far an end reaches past its last station
function endLen(E) {
  const names = E.name ? wrapName(E.name, 24, FS.bay).length : 1;
  if (E.spare) return 16 + 2 + names * LINE;
  if (E.mode === 'zone') return 7;
  if (E.mode === 'lvzone') return 5;
  if (E.mode === 'closed') return 4 + LINE;
  if (E.mode === 'to') return 7 + 2 + 2 * LINE;
  if (E.mode === 'decor') {
    const t = E.tx && E.tx.it.type;
    return 4 + (t === 'tx' ? 15.5 + 3 + 7 + 2 * LINE + 2 : t === 'aux' ? 8.5 + 3 + 7 + 2 * LINE : t === 'reactor' ? 12 : 8);
  }
  return (E.endType === 'cable' ? 11.5 : 7) + 2 + names * LINE;
}
function extents(band) {
  const rows = band.rows, last = rows[rows.length - 1].y;
  let up = 6, down = 6;
  for (const B of band.bays) {
    if (B.kind === 'inline') { down = Math.max(down, 6); continue; }
    if (B.kind === 'diam') {
      for (const E of B.ends) { const r = lenOf(E.st) + 6 + E.extra; if (E.dir < 0) up = Math.max(up, r); else down = Math.max(down, r); }
      continue;
    }
    const legs = B.A.lead.length ? LEG : 0;
    const main = B.ends[0];
    const reach = legs + (main ? lenOf(main.st) + main.extra : 0) + GAP;
    if (B.dir < 0) up = Math.max(up, reach); else down = Math.max(down, reach);
    // A tapped circuit beside the bay
    for (const E of B.ends.slice(1)) { const r = legs + lenOf(B.st) + lenOf(E.st) + E.extra; if (E.dir < 0) up = Math.max(up, r); else down = Math.max(down, r); }
    void last;
  }
  band.up = up; band.down = down;
}

/* ---- Drawing a band ------------------------------------------------------------------------ */
function drawBand(sc, band) {
  const rows = band.rows, Y = i => band.oy + rows[i].y, y = band.y;
  const yTop = Y(0), yBot = Y(rows.length - 1);
  const conn = {};
  const at = (busId, x, exact) => { (conn[busId] = conn[busId] || { pts: [], exL: null, exR: null }).pts.push(x); if (exact === 'L') conn[busId].exR = x; if (exact === 'R') conn[busId].exL = x; };
  for (const B of band.bays) {
    const x = band.ox + B.x;
    if (B.kind === 'inline') drawInline(sc, band, B, x, Y, at);
    else if (B.kind === 'diam') drawDiam(sc, band, B, x, Y, at);
    else drawNormal(sc, band, B, x, Y, yTop, yBot, at);
  }
  // Busbars
  sc.used.add('bus');
  let left = Infinity;
  const segs = [];
  rows.forEach((r, i) => {
    const yr = Y(i);
    const inRow = r.buses.slice();
    for (const bus of inRow) {
      const c = conn[bus.id] || { pts: [], exL: null, exR: null };
      let x0, x1;
      if (bus.from != null || bus.to != null) {
        const cs = Object.keys(band.colX).map(Number).filter(k => (bus.from == null || k >= bus.from) && (bus.to == null || k <= bus.to));
        const xs = cs.flatMap(k => band.colX[k]).map(v => v + band.ox);
        x0 = Math.min(...xs, ...c.pts.map(v => v - 6)); x1 = Math.max(...xs, ...c.pts.map(v => v + 6));
      } else { x0 = Math.min(band.ox, ...c.pts.map(v => v - 6)); x1 = Math.max(band.ox + band.width, ...c.pts.map(v => v + 6)); }
      if (!isFinite(x0)) { x0 = band.ox; x1 = band.ox + band.width; }
      if (c.exL != null) x0 = c.exL;
      if (c.exR != null) x1 = c.exR;
      segs.push({ bus, x0, x1, yr, row: i });
    }
    if (!inRow.length) segs.push({ bus: null, x0: band.ox, x1: band.ox + band.width, yr, row: i });
  });
  for (const s of segs) {
    const o = s.bus ? s.bus.id : y.id;
    sc.pick(s.x0, s.yr - 1.4, s.x1, s.yr + 1.4, o);
    sc.pl([[s.x0, s.yr], [s.x1, s.yr]], C_BUS, o);
  }
  // Busbar names: the first section of a row on its left, the others on their right
  rows.forEach((r, i) => {
    const rs = segs.filter(s => s.row === i && s.bus).sort((a, b) => a.x0 - b.x0);
    rs.forEach((s, j) => {
      if (j === 0) { sc.txt(s.x0 - 2, s.yr + 0.85, s.bus.name, FS.bus, 'sd-sbus', 'end', s.bus.id); left = Math.min(left, s.x0 - 2 - tw(s.bus.name, FS.bus)); }
      else sc.txt(s.x1 + 2, s.yr + 0.85, s.bus.name, FS.bus, 'sd-sbus', 'start', s.bus.id);
    });
    if (!rs.length) left = Math.min(left, band.ox);
  });
  // The yard: its name and arrangement, left of its busbars
  const xt = Math.min(left, ...segs.map(s => s.x0)) - 5;
  const yt = rows.length > 1 ? (yTop + yBot) / 2 - 1.2 : yTop - 0.6;
  const sub = [SCHEMES[y.scheme] || '', 'Um ' + y.Um + ' kV', 'LIWV ' + y.LI + ' kV'].filter(Boolean).join(', ');
  sc.txt(xt, yt, y.name, FS.yard, 'sd-sb', 'end', y.id);
  sc.txt(xt, yt + 3.6, sub, FS.sub, 'sd-s sd-soft', 'end', y.id);
}

// The parts of a station row, along a bay at x from y0 in dir. Gives where it ends and the nodes
// a return leg or a tapped circuit starts from.
function drawStations(sc, x, y0, dir, st, o) {
  let y = y0;
  const nodes = {};
  const seg = (a, b) => { if (Math.abs(b - a) > 1e-6) sc.pl([[x, a], [x, b]], C_COND, o); };
  for (const s of st) {
    seg(y, y + dir * GAP); y += dir * GAP;
    const ya = y, yb = y + dir * s.len, yc = (ya + yb) / 2;
    if (s.k === 'series') {
      const e = s.e, oe = e.id;
      sc.pick(x - 3, ya, x + 3, yb, oe);
      series(sc, e.type, V(x, yc), oe);
      sc.used.add(e.type === 'cbdt' ? 'cb' : e.type);
      sc.txt(x + 3.4, yc + 0.75, e.desig || DEFS[e.type].desig, FS.el, 'sd-s', 'start', oe);
      if (e.type === 'ds') esOf(sc, e, x, yc, dir, -1);
    } else if (s.k === 'shunt') {
      seg(ya, yb);
      const a = Math.min(ya, yb) + 1, e = s.e, oe = e.id;
      sc.pick(x + 3.5, a, x + 8.5, a + 10.5, oe);
      sc.pl([[x, a], [x + 6, a]], C_COND, o);
      sc.dot([x, a], o);
      shunt(sc, e.type, V(x + 6, a), oe);
      sc.used.add(e.type);
      sc.txt(x + 8.6, a + 5.4, e.desig || DEFS[e.type].desig, FS.el, 'sd-s', 'start', oe);
    } else if (s.k === 'node') { seg(ya, yb); nodes[s.id] = [x, yc]; }
    y = yb;
  }
  return { y, nodes };
}
// A disconnector's own earthing switch, on its busbar side (a), line side (b) or both
function esOf(sc, e, x, yc, dir, side) {
  const es = e.P && e.P.es;
  if (!es || es === 'none') return;
  const inner = yc - dir * 4.2, outer = yc + dir * 4.2;
  const pts = es === 'a' ? [inner] : es === 'b' ? [outer] : [inner, outer];
  for (const ye of pts) {
    sc.pl([[x, ye], [x + side * 2, ye]], C_EQ, e.id);
    sc.dot([x, ye], e.id);
    shunt(sc, 'es', frame(x + side * 2, ye, side, 0), e.id);
  }
  sc.used.add('es');
}

function drawNormal(sc, band, B, x, Y, yTop, yBot, at) {
  const dir = B.dir, o = B.bay.id, A = B.A, rowOf = band.rowOf;
  const yOuter = dir < 0 ? yTop : yBot;
  if (B.kind === 'spare') {
    const r = rowOf(B.leadBus), yb = Y(r), ye = yOuter + dir * 16;
    sc.pick(x - 4, yb, x + 4, ye, o);
    sc.pl([[x, yb], [x, ye]], 'sd-future sd-l', o);
    sc.used.add('future');
    at(B.leadBus, x);
    nameAt(sc, B.ends[0].name, x, ye, dir, o);
    return;
  }
  let yN;
  const nodes = {};
  if (A.lead.length) {
    yN = yOuter + dir * LEG;
    const n = A.lead.length, yS = yOuter + dir * LEG / 2;
    A.lead.forEach((e, i) => {
      const off = n === 1 ? 0 : (i - (n - 1) / 2) * 10, xi = x + off;
      const yb = Y(rowOf(e.bus));
      sc.pick(xi - 3, yS - 4.5, xi + 3, yS + 4.5, e.id);
      sc.pl([[xi, yb], [xi, yS - dir * 4.5]], C_COND, o);
      series(sc, e.type, V(xi, yS), e.id);
      sc.used.add(e.type === 'cbdt' ? 'cb' : e.type);
      sc.pl([[xi, yS + dir * 4.5], [xi, yN]], C_COND, o);
      sc.dot([xi, yb], o);
      at(e.bus, xi);
      const right = off >= 0;
      sc.txt(right ? xi + 3.4 : xi - 3.4, yS + 0.75, e.desig || DEFS[e.type].desig, FS.el, 'sd-s', right ? 'start' : 'end', e.id);
      if (e.type === 'ds') esOf(sc, e, xi, yS, dir, right && n > 1 ? 1 : -1);
      nodes[e.id] = [x, yN];
    });
    if (n > 1) {
      const xs = A.lead.map((e, i) => x + (i - (n - 1) / 2) * 10);
      sc.pl([[Math.min(...xs), yN], [Math.max(...xs), yN]], C_COND, o);
      sc.dot([x, yN], o);
    }
  } else {
    yN = Y(rowOf(B.leadBus));
    sc.dot([x, yN], o);
    at(B.leadBus, x);
  }
  const main = B.ends[0];
  const lenAll = lenOf(main.st);
  sc.pick(x - 8, yN, x + 9, yN + dir * (lenAll + 2), o);
  const res = drawStations(sc, x, yN, dir, main.st, o);
  Object.assign(nodes, res.nodes);
  // Return legs: a coupler's other busbar, a transfer bypass
  A.byp.forEach((bp, i) => {
    const pt = nodes[bp.from] || [x, res.y];
    const xb = x + OFF + i * 5, yb = Y(rowOf(bp.bus));
    const sg = Math.sign(yb - pt[1]) || 1;
    const yS0 = yOuter + dir * LEG / 2;
    const yS = (yS0 - pt[1]) * (yS0 - yb) < 0 && Math.abs(yS0 - pt[1]) > 6 ? yS0 : (pt[1] + yb) / 2;
    sc.pl([pt, [xb, pt[1]], [xb, yS - sg * 4.5]], C_COND, o);
    sc.pick(xb - 3, yS - 4.5, xb + 3, yS + 4.5, bp.el.id);
    series(sc, bp.el.type, V(xb, yS), bp.el.id);
    sc.used.add(bp.el.type === 'cbdt' ? 'cb' : bp.el.type);
    sc.pl([[xb, yS + sg * 4.5], [xb, yb]], C_COND, o);
    sc.txt(xb + 3.4, yS + 0.75, bp.el.desig || DEFS[bp.el.type].desig, FS.el, 'sd-s', 'start', bp.el.id);
    sc.dot(pt, o); sc.dot([xb, yb], o);
    at(bp.bus, xb);
  });
  if (main.closed) {
    const xm = x + OFF / 2;
    sc.txt(xm, res.y + dir * 3 + (dir > 0 ? 2.2 : -0.6), B.bay.name, FS.bay, 'sd-sb', 'middle', o);
  } else endAt(sc, main, x, res.y, o);
  // Circuits teed off the bay (rare outside a diameter): beside it, on the right
  for (const E of B.ends.slice(1)) {
    const pt = nodes[E.tap.from] || [x, res.y], xt = x + OFF;
    sc.pl([pt, [xt, pt[1]]], C_COND, o); sc.dot(pt, o);
    const r = drawStations(sc, xt, pt[1], E.dir, E.st, o);
    endAt(sc, E, xt, r.y, o);
  }
}

function drawInline(sc, band, B, xc, Y, at) {
  const A = B.A, o = B.bay.id, yr = Y(band.rowOf(A.lead[0].bus));
  let x = xc - B.len / 2;
  sc.pick(x, yr - 4, x + B.len, yr + 4, o);
  at(A.lead[0].bus, x, 'L');
  for (const s of B.st) {
    sc.pl([[x, yr], [x + GAP, yr]], C_COND, o); x += GAP;
    const xm = x + s.len / 2, e = s.e;
    sc.pick(x, yr - 3, x + s.len, yr + 3, e.id);
    series(sc, e.type, H(xm, yr), e.id);
    sc.used.add(e.type === 'cbdt' ? 'cb' : e.type);
    sc.txt(xm, yr - 3.6, e.desig || DEFS[e.type].desig, FS.el, 'sd-s', 'middle', e.id);
    x += s.len;
  }
  sc.pl([[x, yr], [x + GAP, yr]], C_COND, o); x += GAP;
  at(A.far.bus, x, 'R');
  sc.txt(xc, yr + 6, B.bay.name, FS.bay, 'sd-sb', 'middle', o);
}

function drawDiam(sc, band, B, x, Y, at) {
  const A = B.A, o = B.bay.id, rowOf = band.rowOf;
  const yA = Y(rowOf(A.lead[0].bus)), yF = Y(rowOf(A.far.bus)), dir = Math.sign(yF - yA) || 1;
  const y0 = yA + dir * Math.max(0, (Math.abs(yF - yA) - B.len) / 2);
  sc.pick(x - 8, yA, x + 9, yF, o);
  sc.pl([[x, yA], [x, y0]], C_COND, o);
  sc.dot([x, yA], o); at(A.lead[0].bus, x);
  const res = drawStations(sc, x, y0, dir, B.st, o);
  sc.pl([[x, res.y], [x, yF]], C_COND, o);
  sc.dot([x, yF], o); at(A.far.bus, x);
  const nm = String(B.bay.name).replace(/\s*\(.*\)\s*$/, '');
  sc.txt(x - 2, yA - dir * 2.4 + (dir > 0 ? 0 : 2), nm, FS.bay, 'sd-sb', 'end', o);
  for (const E of B.ends) {
    const pt = res.nodes[E.tap.from] || [x, (yA + yF) / 2];
    const xt = x + OFF, yRow = E.tap.side === 'A' ? yA : yF, yc = yRow + E.dir * 5;
    sc.pl([pt, [xt, pt[1]], [xt, yc]], C_COND, o);
    sc.dot(pt, o);
    const r = drawStations(sc, xt, yc, E.dir, E.st, o);
    endAt(sc, E, xt, r.y, o);
  }
}

function nameAt(sc, name, x, y, dir, o) {
  const ls = wrapName(name, 24, FS.bay);
  ls.forEach((l, i) => sc.txt(x, dir < 0 ? y - 1.4 - (ls.length - 1 - i) * LINE : y + 3 + i * LINE, l, FS.bay, 'sd-sb', 'middle', o));
}

// The end of a bay: what goes on past its last station
function endAt(sc, E, x, y, o) {
  const dir = E.dir;
  E.x = x; E.yEnd = y; E.o = o;
  if (E.mode === 'zone' || E.mode === 'lvzone') {
    // Joined later to the transformer; the bay's name beside the joining conductor
    sc.txt(x + 2.6, dir > 0 ? y + 3 : y - 1.4, E.name, FS.el, 'sd-sb', 'start', o);
    return;
  }
  if (E.mode === 'decor') {
    const p = E.tx;
    sc.pl([[x, y], [x, y + dir * 4]], C_COND, o);
    sc.txt(x + 2.6, dir > 0 ? y + 3 : y - 1.4, E.name, FS.el, 'sd-sb', 'start', o);
    drawItem(sc, p, x, y + dir * 4, dir, E.B && E.B.bay.feeds ? E.B.bay.feeds.w : 'hv', E.d, E.S, false);
    return;
  }
  if (E.mode === 'to') {
    sc.pl([[x, y], [x, y + dir * 4.5]], C_COND, o);
    arrow(sc, x, y + dir * 4.5, dir, o);
    const tip = y + dir * 6.8, it = E.tx && E.tx.it, n = wrapName(E.name, 24, FS.bay).length;
    nameAt(sc, E.name, x, tip, dir, o);
    if (it) sc.txt(x, dir < 0 ? tip - 1.4 - n * LINE : tip + 3 + n * LINE, 'To ' + it.desig, FS.el, 'sd-s', 'middle', it.id);
    return;
  }
  let yy = y;
  if (E.endType === 'cable') {
    const oe = E.endEl ? E.endEl.id : o;
    sc.pl([[x, yy], [x, yy + dir * 0.8]], C_COND, o);
    sc.pl([[x - 1.6, yy + dir * 0.8], [x + 1.6, yy + dir * 0.8], [x, yy + dir * 3.4], [x - 1.6, yy + dir * 0.8]], C_EQ, oe);
    if (E.endEl) { sc.pick(x - 2, yy, x + 2, yy + dir * 3.4, oe); sc.txt(x + 3.4, yy + dir * 2 + 0.75, E.endEl.desig || 'X1', FS.el, 'sd-s', 'start', oe); }
    sc.pl([[x, yy + dir * 3.4], [x, yy + dir * 8.5]], 'sd-cable sd-l', o);
    sc.used.add('cse');
    yy += dir * 8.5;
    sc.pl([[x, yy], [x, yy + dir * 1.5]], C_COND, o);
    arrow(sc, x, yy + dir * 1.5, dir, o);
    yy += dir * 3.8;
  } else {
    sc.pl([[x, yy], [x, yy + dir * 4.5]], C_COND, o);
    arrow(sc, x, yy + dir * 4.5, dir, o);
    sc.used.add('line');
    yy += dir * 6.8;
  }
  nameAt(sc, E.name, x, yy, dir, o);
}
function arrow(sc, x, y, dir, o) { sc.fill([[x - 1.2, y], [x + 1.2, y], [x, y + dir * 2.3]], 'sd-lvl', o); }

/* An item on the end of a conductor at (x, y) going on in dir: a transformer (winding w0 met
   first), a reactor, a capacitor bank or an auxiliary transformer, with its ratings. */
function drawItem(sc, p, x, y, dir, w0, d, S, loose) {
  const it = p.it, P = p.R.P, o = it.id;
  const lab = [];
  let yEnd = y;
  if (it.type === 'tx') {
    sc.used.add('tx');
    yEnd = txSym(sc, x, y, dir, P, w0 || 'hv', o);
    lab.push(it.desig, P.mva + ' MVA', kvs(P.hv).replace(' kV', '') + '/' + kvs(P.lv), [P.vector, P.cooling].filter(Boolean).join(' '));
    // The winding not met first: a stub out to where it goes
    if (!loose) {
      const other = w0 === 'lv' ? 'hv' : 'lv';
      sc.pl([[x, yEnd], [x, yEnd + dir * 3]], C_COND, o);
      arrow(sc, x, yEnd + dir * 3, dir, o);
      const tip = yEnd + dir * 5.3;
      const t = other === 'lv' ? lvWhere(d, P.lv) : 'From ' + kvs(P.hv);
      const ls = wrapName(t, 26, FS.el);
      ls.forEach((l, i) => sc.txt(x, dir < 0 ? tip - 1.4 - (ls.length - 1 - i) * LINE : tip + 2.8 + i * LINE, l, FS.el, 'sd-s', 'middle', o));
    }
  } else if (it.type === 'reactor') {
    sc.used.add('reactor');
    sc.pl([[x, y], [x, y + dir * 1.5]], C_COND, o);
    sc.pl(bumps(frame(x, y + dir * 1.5, 0, dir, 1), 0, 6, 3), C_EQ, o);
    sc.pl([[x, y + dir * 7.5], [x, y + dir * 9]], C_EQ, o);
    earth(sc, frame(x, y + dir * 9, 0, dir, 1), 0, o);
    yEnd = y + dir * 10.5;
    lab.push(it.desig, P.mvar + ' Mvar', kvs(P.hv));
  } else if (it.type === 'capbank') {
    sc.used.add('capbank');
    sc.pl([[x, y], [x, y + dir * 2]], C_COND, o);
    sc.pl([[x - 2, y + dir * 2], [x + 2, y + dir * 2]], C_EQ, o);
    sc.pl([[x - 2, y + dir * 3.2], [x + 2, y + dir * 3.2]], C_EQ, o);
    sc.pl([[x, y + dir * 3.2], [x, y + dir * 4.6]], C_EQ, o);
    earth(sc, frame(x, y + dir * 4.6, 0, dir, 1), 0, o);
    yEnd = y + dir * 6;
    lab.push(it.desig, P.mvar + ' Mvar');
  } else if (it.type === 'aux') {
    sc.used.add('aux');
    const r = 2.5;
    sc.circ([x, y + dir * r], r, C_EQ, o); sc.circ([x, y + dir * (r + 3.5)], r, C_EQ, o);
    yEnd = y + dir * (2 * r + 3.5);
    if (!loose) {
      sc.pl([[x, yEnd], [x, yEnd + dir * 3]], C_COND, o);
      arrow(sc, x, yEnd + dir * 3, dir, o);
      sc.txt(x, dir < 0 ? yEnd - 6.7 : yEnd + 8.1, 'LV supplies', FS.el, 'sd-s', 'middle', o);
    }
    lab.push(it.desig, P.kva + ' kVA', kvs(P.hv).replace(' kV', '') + '/0.4 kV');
  }
  const ys = Math.min(y, yEnd) + 2.6;
  lab.filter(Boolean).forEach((l, i) => sc.txt(x + 6.2, ys + i * LINE, l, i ? FS.el : FS.item, i ? 'sd-s' : 'sd-sb', 'start', o));
  sc.pick(x - 5, y, x + 5, yEnd, o);
  return yEnd;
}
// Where a transformer's LV side goes when no yard on the site takes it: the building whose name
// carries its voltage, or just the voltage
function lvWhere(d, lv) {
  const k = kvs(lv);
  const b = d.items.find(i => i.type === 'bld' && i.P && i.P.label && i.P.label.indexOf(k) >= 0);
  return b ? 'To ' + b.desig + ', ' + b.P.label.charAt(0).toLowerCase() + b.P.label.slice(1) : 'To ' + k;
}

// A transformer in the zone under its band, joined to the bay above and the incomer below
function drawZoneTx(sc, band, p, d, S) {
  const E = p.zone, x = E.x, zt = band.zoneTop + 3;
  sc.pl([[x, E.yEnd], [x, zt]], C_COND, E.o);
  const it = p.it, P = p.R.P, o = it.id;
  sc.used.add('tx');
  const yb = txSym(sc, x, zt, 1, P, 'hv', o);
  sc.pick(x - 5, zt, x + 5, yb, o);
  [it.desig, P.mva + ' MVA', kvs(P.hv).replace(' kV', '') + '/' + kvs(P.lv), [P.vector, P.cooling].filter(Boolean).join(' ')]
    .filter(Boolean).forEach((l, i) => sc.txt(x + 6.2, zt + 2.6 + i * LINE, l, i ? FS.el : FS.item, i ? 'sd-s' : 'sd-sb', 'start', o));
  if (p.lvEnd) {
    const L = p.lvEnd, idx = band.txs.filter(q => q.lvEnd).indexOf(p);
    const yr = yb + 4 + idx * 2.6;
    const xl = L.x;
    if (Math.abs(xl - x) < 0.01) sc.pl([[x, yb], [x, L.yEnd]], C_COND, o);
    else sc.pl([[x, yb], [x, yr], [xl, yr], [xl, L.yEnd]], C_COND, o);
  } else {
    sc.pl([[x, yb], [x, yb + 3]], C_COND, o);
    arrow(sc, x, yb + 3, 1, o);
    const ls = wrapName(lvWhere(d, P.lv), 26, FS.el);
    ls.forEach((l, i) => sc.txt(x, yb + 5.3 + 2.8 + i * LINE, l, FS.el, 'sd-s', 'middle', o));
  }
  void S;
}

/* ---- Extents and output -------------------------------------------------------------------- */
function bboxOf(prims) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const p of prims) {
    if (p.t === 'pl' || p.t === 'pg') for (const q of p.pts) add(q[0], q[1]);
    else if (p.t === 'c') { add(p.c[0] - p.r, p.c[1] - p.r); add(p.c[0] + p.r, p.c[1] + p.r); }
    else if (p.t === 'pk') { add(p.x0, p.y0); add(p.x1, p.y1); }
    else if (p.t === 'tx') {
      const w = tw(p.s, p.size), xa = p.anchor === 'end' ? p.x - w : p.anchor === 'middle' ? p.x - w / 2 : p.x;
      add(xa, p.y - p.size * 0.8); add(xa + w, p.y + p.size * 0.25);
    }
  }
  if (!isFinite(x0)) return { x0: 0, y0: 0, x1: 10, y1: 10 };
  return { x0, y0, x1, y1 };
}

// Line weights for a file, in millimetres
const PW = cls => /sd-bus/.test(cls) ? 0.7 : /sd-cond|sd-cable/.test(cls) ? 0.35 : /sd-future/.test(cls) ? 0.25 : 0.25;
export function sldSvg(prims, k, ox, oy, print, ts = 1) {
  const X = x => f2(ox + x * k), Y = y => f2(oy + y * k);
  const P = pts => pts.map(q => X(q[0]) + ',' + Y(q[1])).join(' ');
  const out = [];
  const dat = p => p.o && !print ? ' data-o="' + esc(p.o) + '"' : '';
  const sw = cls => print ? ' stroke-width="' + PW(cls) + '"' : '';
  for (const p of prims) if (p.t === 'pk' && !print) out.push('<rect class="sd-pick"' + dat(p) + ' x="' + X(p.x0) + '" y="' + Y(p.y0) + '" width="' + f2((p.x1 - p.x0) * k) + '" height="' + f2((p.y1 - p.y0) * k) + '"/>');
  for (const p of prims) {
    if (p.t === 'pl') out.push('<polyline class="' + p.cls + '"' + dat(p) + ' points="' + P(p.pts) + '"' + sw(p.cls) + '/>');
    else if (p.t === 'pg') out.push('<polygon class="' + p.cls + '"' + dat(p) + ' points="' + P(p.pts) + '"/>');
    else if (p.t === 'c') out.push('<circle class="' + p.cls + '"' + dat(p) + ' cx="' + X(p.c[0]) + '" cy="' + Y(p.c[1]) + '" r="' + f2(p.r * k) + '"' + (p.cls === 'sd-dot' ? '' : sw(p.cls)) + '/>');
    else if (p.t === 'tx') out.push('<text class="' + p.cls + '"' + dat(p) + ' x="' + X(p.x) + '" y="' + Y(p.y) + '" text-anchor="' + p.anchor + '" font-size="' + f2(p.size * k * ts) + '">' + esc(p.s) + '</text>');
  }
  return out.join('');
}

/* ---- The key to the symbols, for the sheet's side column ----------------------------------- */
const KEY = [
  ['bus', 'Busbar'], ['cb', 'Circuit breaker'], ['ds', 'Disconnector'], ['es', 'Earthing switch'],
  ['ct', 'Current transformer'], ['vt', 'Voltage transformer'], ['cvt', 'Capacitor voltage transformer'],
  ['sa', 'Surge arrester'], ['lt', 'Line trap'], ['line', 'Overhead line'], ['cse', 'Cable sealing end and cable'],
  ['tx', 'Power transformer'], ['reactor', 'Shunt reactor'], ['capbank', 'Capacitor bank'], ['aux', 'Auxiliary transformer'],
  ['future', 'Future bay'],
];
/* The rows of the key for the symbols used, from (x, y) down, at most maxH tall. */
export function sldKey(used, x, y, w, maxH, print, rowH = 5.4, fs = 2.4) {
  const sc = scene(), have = new Set(used);
  const rows = KEY.filter(r => have.has(r[0]));
  const n = Math.min(rows.length, Math.max(0, Math.floor(maxH / rowH)));
  const s = 0.48, xs = x + 4;
  rows.slice(0, n).forEach(([k, name], i) => {
    const yc = y + i * rowH + rowH / 2 - 1;
    if (k === 'bus') sc.pl([[xs - 3.5, yc], [xs + 3.5, yc]], C_BUS);
    else if (['cb', 'ds', 'ct', 'lt'].includes(k)) series(sc, k, V(xs, yc, s));
    else if (['vt', 'cvt', 'sa', 'es'].includes(k)) shunt(sc, k, V(xs, yc - 2.4, s * 0.95));
    else if (k === 'line') { sc.pl([[xs, yc + 2], [xs, yc - 0.6]], C_COND); arrow(sc, xs, yc - 0.6, -1); }
    else if (k === 'cse') { sc.pl([[xs - 1.2, yc + 1.6], [xs + 1.2, yc + 1.6], [xs, yc - 0.3], [xs - 1.2, yc + 1.6]], C_EQ); sc.pl([[xs, yc - 0.3], [xs, yc - 2.4]], 'sd-cable sd-l'); }
    else if (k === 'tx') txSym(sc, xs, yc - 2.6, 1, null, 'hv', null, 0.36);
    else if (k === 'aux') { sc.circ([xs, yc - 1], 1.2, C_EQ); sc.circ([xs, yc + 0.8], 1.2, C_EQ); }
    else if (k === 'reactor') sc.pl(bumps(V(xs, yc - 1.8, s), 0, 7.5, 3), C_EQ);
    else if (k === 'capbank') { sc.pl([[xs - 1.8, yc - 0.4], [xs + 1.8, yc - 0.4]], C_EQ); sc.pl([[xs - 1.8, yc + 0.6], [xs + 1.8, yc + 0.6]], C_EQ); sc.pl([[xs, yc - 2], [xs, yc - 0.4]], C_EQ); sc.pl([[xs, yc + 0.6], [xs, yc + 2]], C_EQ); }
    else if (k === 'future') sc.pl([[xs, yc + 2.2], [xs, yc - 2.2]], 'sd-future sd-l');
    sc.txt(x + 11, yc + fs * 0.35, name, fs, 'sd-s', 'start');
  });
  void w;
  return { svg: sldSvg(sc.prims, 1, 0, 0, print), h: n * rowH, more: rows.length - n };
}
