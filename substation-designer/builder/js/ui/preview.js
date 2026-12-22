/* The start dialog's sketches: a simplified plan and a simplified single line diagram, drawn
   from the Quick Builder's options alone, without the generator or the layout engine, so they
   redraw as fast as the form changes. The plan keeps the proportions the builder works to (bay
   width and equipment pitch of the voltage class, the transformer's bund by its rating, the
   order of the bays along the busbar) but is not fitted to the land. The templates' cards draw
   the same two sketches, small. Once the builder's worker has made the design (qbworker.js), the
   plan gives way to the design itself in its plot (fittedSketch).

     planSketch(options, { compact })   the plan, north up, its yards' voltages to its right
     sldSketch(options, { compact })    the circuit, highest voltage at the top
     fittedSketch(foot, { short })      the design as built, in its land, with an arrow to north

   Each gives heightFor(w), the height at which it fills a width w, its aspect (width over
   height), and svg(w, h, focus), an SVG string w × h CSS pixels with the drawing as large as
   fits. focus is the Quick Builder field the reader last touched: its part is picked out in
   both. Colours come from the sheet's own variables (style.css, --sd-*), so the sketches follow
   the day and night theme without being redrawn. */

import { classOf } from '../classes.js';
import { QB_DEFAULTS, shareOut } from '../generator.js';
import { isDiam, breakersOf } from '../model.js';

const f = v => Math.round(v * 100) / 100;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function norm(input) {
  const o = Object.assign({}, QB_DEFAULTS, input);
  for (const k of ['lines', 'cables', 'txs', 'spares', 'lvFeeders']) o[k] = Math.max(0, Math.min(40, Math.round(+o[k] || 0)));
  o.kv = +o.kv || 132; o.lv = +o.lv || 33; o.mva = Math.max(1, +o.mva || 60);
  o.hvMode = o.hvMode === 'indoor' ? 'indoor' : 'outdoor';
  o.lvSide = o.txs ? (['outdoor', 'indoor', 'none'].includes(o.lvMode) ? o.lvMode : 'outdoor') : 'none';
  if (o.hvMode === 'indoor' && o.lvSide === 'outdoor') o.lvSide = 'indoor';
  return o;
}

/* A field of the form, as the part of the sketches it sets */
const PART = {
  siteMode: 'site', W: 'site', D: 'site', plot: 'site', turn: 'site', kv: 'bus', hvMode: 'bus', scheme: 'bus', busType: 'bus',
  lines: 'line', cables: 'cable', circuits: 'line', txs: 'tx', spares: 'spare', lv: 'lv', dsType: 'ds', cbType: 'cb',
  mva: 'tx', hvConn: 'hvc', lvConn: 'lvc', lvMode: 'lv', lvFeeders: 'feeder', feederConn: 'feeder', lvGear: 'lv',
  building: 'bld', masts: 'mast', roads: 'road', trenches: 'trench',
};
export const partOf = key => PART[key] || null;

/* ---- The bays along the busbar ------------------------------------------------------------
   The generator's order (generator.js buildBays): lines and cables on one side, transformers on
   the other, a transformer between the other bays and `step` columns from the next one, a
   double busbar's transformers in the middle beside the coupler, a sectionalised busbar's on
   both sections. A future bay goes on the side with fewer bays. */
function columns(o, step) {
  const S = o.scheme, north = [], south = [], txs = [];
  for (let i = 0; i < o.lines; i++) north.push({ kind: 'line', n: i + 1 });
  for (let i = 0; i < o.cables; i++) north.push({ kind: 'cable', n: i + 1 });
  for (let i = 0; i < o.txs; i++) txs.push({ kind: 'tx', n: i + 1 });
  for (let i = 0; i < o.spares; i++) (north.length <= txs.length ? north : south).push({ kind: 'spare', n: i + 1 });
  const txSide = S === 'mtb' ? 1 : -1;
  const arrange = (N, T) => {
    const cols = [];
    let ni = 0, ti = 0, lastT = -99;
    while (ni < N.length || ti < T.length) {
      const i = cols.length, canT = ti < T.length && i - lastT >= step;
      const wantT = canT && (ni >= N.length || (cols.length && cols[cols.length - 1].side > 0) || ti * (N.length + 1) <= ni * (T.length + 1));
      if (wantT) { cols.push(Object.assign({ side: txSide }, T[ti++])); lastT = i; }
      else if (ni < N.length) cols.push(Object.assign({ side: 1 }, N[ni++]));
      else cols.push(null);
    }
    return cols;
  };
  const grp = (N, T) => {
    const cols = N.map(b => Object.assign({ side: 1 }, b));
    T.forEach((t, i) => { if (i) for (let g = 1; g < step; g++) cols.push(null); cols.push(Object.assign({ side: txSide }, t)); });
    return cols;
  };
  let cols;
  if (S === 'sbbs' || S === 'dbb' || S === 'mtb') {
    const half = a => [a.slice(0, Math.ceil(a.length / 2)), a.slice(Math.ceil(a.length / 2))];
    const [nA, nB] = half(north);
    const split = S === 'dbb' || (S === 'sbbs' && txs.length === 1 && !nB.some(b => b.kind !== 'spare')) ? Math.floor(txs.length / 2) : Math.ceil(txs.length / 2);
    const tA = txs.slice(0, split), tB = txs.slice(split);
    const mid = [{ kind: S === 'sbbs' ? 'section' : S === 'dbb' ? 'coupler' : 'tcoupler', side: 0 }];
    cols = S === 'dbb' ? grp(nA, tA).concat(mid, grp([], tB), grp(nB, [])) : arrange(nA, tA).concat(mid, arrange(nB, tB));
  } else cols = arrange(north, txs);
  for (const sp of south) cols.push(Object.assign({ side: -1 }, sp));
  while (cols.length && cols[cols.length - 1] === null) cols.pop();
  while (cols.length && cols[0] === null) cols.shift();
  return cols;
}

/* The yards of diameters: circuit A past bus 1 (a line), circuit B past bus 2 (a transformer while
   one is left), as generator.js buildBH pairs them */
function diameters(o) {
  const lines = [], txs = [];
  for (let i = 0; i < o.lines; i++) lines.push({ kind: 'line', n: i + 1 });
  for (let i = 0; i < o.cables; i++) lines.push({ kind: 'cable', n: i + 1 });
  for (let i = 0; i < o.txs; i++) txs.push({ kind: 'tx', n: i + 1 });
  const nD = Math.max(Math.ceil((o.txs + lines.length) / 2), o.txs, 1);
  const dia = [];
  if (o.scheme === 'dbrk' || o.scheme === 'ring') {
    // (a ring's circuits on its busbars stand in one column past its two diameters)
    const v = shareOut(o.scheme, txs, lines), at = sd => (v.out.find(q => q.sd === sd) || {}).b || null;
    for (const [A, B] of v.dia) dia.push({ A, B, nb: v.nb });
    if (v.out.length) dia.push({ A: at(0), B: at(1), nb: 0 });
  } else for (let k = 0, li = 0, ti = 0; k < nD; k++) {
    const A = li < lines.length && !(ti < txs.length && nD - k <= txs.length - ti && lines.length - li <= 0) ? lines[li++] : null;
    const B = ti < txs.length ? txs[ti++] : li < lines.length ? lines[li++] : null;
    dia.push({ A, B, nb: breakersOf(o) });
  }
  for (let i = 0; i < o.spares; i++) dia.push({ spare: true });
  return dia;
}

// A transformer's bund across and along its bay (m), growing with the rating
const bundOf = mva => { const bw = 6 + 0.75 * Math.sqrt(mva); return { bw, bd: 0.85 * bw }; };

/* ---- A sketch: shapes in the drawing's own units, scaled into the box at the end ------------
   Strokes keep their width on screen (vector-effect in style.css), text its size. */
function sketch(fitText) {
  const out = [], b = [Infinity, Infinity, -Infinity, -Infinity];
  const fit = (x, y) => { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; };
  // (k: the parts of the form a shape stands for, one or more, space-separated)
  const cl = (c, k) => 'class="' + c + (k ? ' ' + k.split(' ').map(x => 'k-' + x).join(' ') : '') + '"';
  return {
    out, box: b, fit,
    line(x1, y1, x2, y2, c, k) { fit(x1, y1); fit(x2, y2); out.push(`<line ${cl(c, k)} x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}"/>`); },
    pl(pts, c, k, close) { pts.forEach(p => fit(p[0], p[1])); out.push(`<${close ? 'polygon' : 'polyline'} ${cl(c, k)} points="${pts.map(p => f(p[0]) + ',' + f(p[1])).join(' ')}"/>`); },
    rect(x, y, w, h, c, k, rx) { fit(x, y); fit(x + w, y + h); out.push(`<rect ${cl(c, k)} x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"${rx ? ` rx="${f(rx)}"` : ''}/>`); },
    circ(x, y, r, c, k) { fit(x - r, y - r); fit(x + r, y + r); out.push(`<circle ${cl(c, k)} cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`); },
    path(d, c, k) { out.push(`<path ${cl(c, k)} d="${d}"/>`); },
    // A symbol drawn round the origin, its conductor along y, turned by rot degrees
    sym(x, y, body, k, rot, s) { fit(x - 6, y - 6); fit(x + 6, y + 6); out.push(`<g class="pv-sym${k ? ' k-' + k : ''}" transform="translate(${f(x)} ${f(y)})${rot ? ` rotate(${rot})` : ''}${s && s !== 1 ? ` scale(${f(s)})` : ''}">${body}</g>`); },
    // Text is sized in pixels, placed when the scale is known
    text(x, y, s, px, c, anchor, k) {
      // Counted in the size as if at full scale; a busbar's label (anchored at its end) has its own margin
      if (!fitText) { /* the plan's labels sit in its margins */ }
      else if (anchor === 'middle') { fit(x - s.length * px * 0.3, y - px); fit(x + s.length * px * 0.3, y + 2); }
      else if (anchor !== 'end') { fit(x, y - px); fit(x + s.length * px * 0.58, y + 2); }
      out.push({ x, y, s, px, c: c + (k ? ' k-' + k : ''), anchor: anchor || 'start' }); },
    // Text shrinks with a drawing scaled down, so it keeps clear of what it labels, to 7.5 px at least
    svgOf(k) { return out.map(e => typeof e === 'string' ? e : `<text class="${e.c}" x="${f(e.x)}" y="${f(e.y)}" font-size="${f(Math.max(7.5, Math.min(e.px, e.px * k)) / k)}" text-anchor="${e.anchor}">${esc(e.s)}</text>`).join(''); },
  };
}

// The box the sketch is scaled into: its scale k and offset, centred
function place(b, x, y, w, h, kMax) {
  const bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]);
  const k = Math.min(w / bw, h / bh, kMax || Infinity);
  return { k, tx: x + (w - bw * k) / 2 - b[0] * k, ty: y + (h - bh * k) / 2 - b[1] * k };
}

/* ---- The plan -----------------------------------------------------------------------------
   Metres, x to the east and y to the south (north up). A busbar's bays leave it north (lines,
   cables) and south (transformers); the transformers stand at the ends of their bays, the lower
   voltage beyond them across the transformer road, the control building west of the yard by the
   entrance, as the generator lays them out. lite leaves out the masts and trenches (a template's
   card); multi draws the three phases where they are far enough apart to read. Returns the
   sketch and, for each kind of plant, the points a callout can point at. */
function drawPlan(o, lite, multi) {
  if (o.hvMode === 'indoor') return drawIndoor(o, lite);
  const c = classOf(o.kv), p = c.pitch, bh = isDiam(o);
  const W = c.W * (o.scheme === 'dbb' ? 1.5 : 1);
  const { bw, bd } = bundOf(o.mva);
  const step = Math.max(1, Math.ceil((bw + 1.8) / W));
  const ph = multi ? [-c.p, 0, c.p] : [0];
  const span = multi ? c.p * 2 + 1.6 : W * 0.42;
  const rows = [], masts = [], hvBox = [Infinity, Infinity, -Infinity, -Infinity], trenchRows = [];
  const grow = (x, y) => { hvBox[0] = Math.min(hvBox[0], x); hvBox[1] = Math.min(hvBox[1], y); hvBox[2] = Math.max(hvBox[2], x); hvBox[3] = Math.max(hvBox[3], y); };
  const lineLen = 6.3 * p, cabLen = 4.4 * p, txLen = 3.6 * p, txOff = txLen + bd / 2 + 1.5;
  const later = sketch();   // the yard, drawn over the roads that go round it
  const S = later;
  // Equipment along a bay, centred on x at y: the bar of a disconnector, the box of a breaker
  const ds = (x, y) => { S.rect(x - span / 2, y - 0.07 * p, span, 0.14 * p, 'pv-eq', 'ds'); return [x, y]; };
  const cb = (x, y) => { S.rect(x - span / 2, y - 0.13 * p, span, 0.26 * p, 'pv-eqd', 'cb'); return [x, y]; };
  const cond = (x, y1, y2, k, cls) => { for (const d of ph) S.line(x + d, y1, x + d, y2, cls || 'pv-c', k); grow(x - span / 2, Math.min(y1, y2)); grow(x + span / 2, Math.max(y1, y2)); };
  const gantry = (x, y, k) => { S.line(x - W * 0.46, y, x + W * 0.46, y, 'pv-beam', k); S.rect(x - W * 0.46 - 0.6, y - 0.6, 1.2, 1.2, 'pv-eqd', k); S.rect(x + W * 0.46 - 0.6, y - 0.6, 1.2, 1.2, 'pv-eqd', k); return [x, y]; };
  const cse = (x, y, k) => { for (const d of ph) S.circ(x + d, y, multi ? 0.55 : 0.9, 'pv-cse', k); return [x, y]; };
  const transformer = (x, y) => {
    S.rect(x - bw / 2, y - bd / 2, bw, bd, 'pv-bund', 'tx');
    S.rect(x - bw * 0.3, y - bd * 0.24, bw * 0.6, bd * 0.48, 'pv-tank', 'tx');
    grow(x - bw / 2, y - bd / 2); grow(x + bw / 2, y + bd / 2);
    return [x, y];
  };
  // A transformer bay from the busbar at y0, dir +1 south / -1 north
  const txBay = (x, y0, dir, n) => {
    const e = y0 + dir * txLen;
    cond(x, y0, e, 'tx');
    ds(x, y0 + dir * 0.9 * p); cb(x, y0 + dir * 2.1 * p);
    if (o.hvConn === 'cable') { cse(x, e, 'hvc'); S.line(x, e, x, y0 + dir * (txOff - bd * 0.24), 'pv-cable', 'hvc'); }
    else S.line(x, e, x, y0 + dir * (txOff - bd * 0.24), 'pv-c', 'hvc');
    return transformer(x, y0 + dir * txOff);
  };
  const txs = [];   // [x, y] of each transformer
  let busY = [0], cols = [], nW = 0, ts = 1;
  if (!bh) {
    cols = columns(o, step);
    const S2 = o.scheme === 'dbb' ? 4.2 * p : 0, G = o.scheme === 'mtb' ? 2.8 * p : 0;
    const yN = -S2;          // the busbar the north bays leave
    if (o.scheme === 'mtb') ts = -1;
    nW = cols.length;
    const sec = cols.findIndex(v => v && v.kind === 'section');
    if (sec >= 0) { cols.splice(sec + 1, 0, null); nW = cols.length; }
    const x0 = 0, x1 = nW * W;
    // Busbars, a sectionalised one broken at its section breaker
    const busRun = (y, k) => {
      const runs = sec >= 0 ? [[x0, (sec + 0.6) * W], [(sec + 1.4) * W, x1]] : [[x0, x1]];
      for (const [a, b] of runs) for (const d of multi ? [-c.bp, 0, c.bp] : [0]) S.line(a, y + d, b, y + d, 'pv-bus', 'bus');
      grow(x0, y - c.bp); grow(x1, y + c.bp);
      // Supports: posts under a tube at every bay, a gantry over wires every two
      if (o.busType === 'tubular') for (let i = 0; i <= nW; i++) S.rect(i * W - 0.5, y - 0.5, 1, 1, 'pv-eqd', 'bus');
      else for (let i = 0; i <= nW; i += 2) { S.line(Math.min(i, nW) * W, y - c.bp - 1.4, Math.min(i, nW) * W, y + c.bp + 1.4, 'pv-beam', 'bus'); }
    };
    busRun(0);
    if (S2) busRun(-S2);
    if (G) busRun(G);
    busY = [0, -S2, G].filter((v, i) => !i || v);
    if (sec >= 0) { const x = (sec + 1) * W; for (const d of [-1, 1]) S.rect(x + d * 0.38 * W - 0.07 * p, -span / 2, 0.14 * p, span, 'pv-eq', 'ds'); S.rect(x - 0.13 * p, -span / 2, 0.26 * p, span, 'pv-eqd', 'cb'); }
    cols.forEach((col, i) => {
      if (!col) return;
      const x = (i + 0.5) * W;
      if (col.kind === 'coupler' || col.kind === 'tcoupler') {
        const ya = col.kind === 'coupler' ? -S2 : 0, yb = col.kind === 'coupler' ? 0 : G;
        cond(x, ya, yb, 'bus'); ds(x, ya + (yb - ya) * 0.22); cb(x, (ya + yb) / 2); ds(x, ya + (yb - ya) * 0.78);
        return;
      }
      const north = col.side > 0, dir = north ? -1 : 1, y0 = north ? yN : (o.scheme === 'mtb' ? G : 0);
      if (col.kind === 'spare') {
        const len = north ? lineLen : txLen;
        S.rect(x - W * 0.42, Math.min(y0 + dir * 0.5 * p, y0 + dir * len), W * 0.84, len - 0.5 * p, 'pv-spare', 'spare');
        grow(x, y0 + dir * len);
        return;
      }
      if (col.kind === 'tx') {
        if (!north && S2) { cond(x, -S2, 0, 'tx'); ds(x, -0.75 * S2); }
        txs.push(txBay(x, north ? yN : 0, dir, col.n));
        return;
      }
      const len = col.kind === 'cable' ? cabLen : lineLen;
      if (north && S2) { cond(x, 0, yN, col.kind); ds(x, -0.25 * S2); }
      cond(x, y0, y0 + dir * len, col.kind);
      ds(x, y0 + dir * 0.9 * p); cb(x, y0 + dir * 2.3 * p);
      ds(x, y0 + dir * 3.8 * p);
      if (col.kind === 'cable') {
        cse(x, y0 + dir * len, 'cable');
        S.line(x, y0 + dir * len, x, y0 + dir * (len + 12), 'pv-cable', 'cable');
      } else {
        S.rect(x - span / 2, y0 + dir * 5.1 * p - 0.2 * p, span, 0.4 * p, 'pv-eq', 'line');
        gantry(x, y0 + dir * len, 'line');
        S.line(x, y0 + dir * len, x, y0 + dir * (len + 10), 'pv-c pv-out', 'line');
      }
    });
    trenchRows.push(yN - 1.6 * p);
    if (cols.some(v => v && v.side < 0)) trenchRows.push(1.5 * p);
  } else {
    // By diameters: bus 2 to the north (y 0), bus 1 Ld to the south, the diameters across
    const dia = diameters(o), nb = dia[0].nb, Ld = 13.3 * p * nb / 3;
    nW = dia.length; ts = -1;
    const x1 = nW * W;
    for (const y of [0, Ld]) {
      for (const d of multi ? [-c.bp, 0, c.bp] : [0]) S.line(0, y + d, x1, y + d, 'pv-bus', 'bus');
      if (o.busType === 'tubular') for (let i = 0; i <= nW; i++) S.rect(i * W - 0.5, y - 0.5, 1, 1, 'pv-eqd', 'bus');
      else for (let i = 0; i <= nW; i += 2) S.line(i * W, y - c.bp - 1.4, i * W, y + c.bp + 1.4, 'pv-beam', 'bus');
    }
    grow(0, -c.bp); grow(x1, Ld + c.bp);
    busY = [0, Ld];
    dia.forEach((dm, k) => {
      const x = (k + 0.5) * W;
      if (dm.spare) {
        S.rect(x - W * 0.42, 0.4 * p, W * 0.84, Ld - 0.8 * p, 'pv-spare', 'spare');
        return;
      }
      if (dm.nb) cond(x, 0, Ld, 'bus');
      for (let i = 0; i < dm.nb; i++) {
        const t = (i + 0.5) / dm.nb;
        cb(x, Ld * t); ds(x, Ld * t - 0.9 * p); ds(x, Ld * t + 0.9 * p);
      }
      const end = (cir, dir) => {
        const y0 = dir < 0 ? 0 : Ld;
        if (!dm.nb) ds(x, y0 + dir * 0.9 * p);
        if (cir.kind === 'tx') { txs.push(txBay(x, y0, dir, cir.n)); return; }
        const len = cir.kind === 'cable' ? 2.6 * p : 4 * p;
        cond(x, y0, y0 + dir * len, cir.kind);
        if (cir.kind === 'cable') { cse(x, y0 + dir * len, 'cable'); S.line(x, y0 + dir * len, x, y0 + dir * (len + 12), 'pv-cable', 'cable'); }
        else { gantry(x, y0 + dir * len, 'line'); S.line(x, y0 + dir * len, x, y0 + dir * (len + 10), 'pv-c pv-out', 'line'); }
      };
      if (dm.A) end(dm.A, 1);
      if (dm.B) end(dm.B, -1);
    });
    if (nb === 2) trenchRows.push(Ld / 2); else trenchRows.push(Ld / 2 - 0.9 * p, Ld / 2 + 0.9 * p);
  }
  const yard = hvBox.slice();
  rows.push({ y: busY.reduce((a, v) => a + v, 0) / busY.length, s: o.kv + ' kV', k: 'bus' });

  // The lower voltage, beyond the transformers across their road
  let lvBox = null, roadY = null;
  if (txs.length) {
    const far = ts > 0 ? yard[3] : yard[1];
    roadY = far + ts * 6.5;
    const lc = classOf(o.lv), lp = lc.pitch, lW = o.lv === 33 ? 6.45 : lc.W;
    const xs = txs.map(t => t[0]);
    if (o.lvSide === 'outdoor') {
      const inc = 4.7 * lp, fl = 5.7 * lp, busL = roadY + ts * (6.5 + inc), lph = multi ? [-lc.p, 0, lc.p] : [0], lspan = multi ? 2 * lc.p + 1 : lW * 0.4;
      const x0 = xs[0] - lW / 2, slot = x => Math.round((x - x0) / lW - 0.5);
      const taken = new Set(xs.map(slot));
      const midT = Math.floor(txs.length / 2);
      let secAt = -1;
      if (txs.length > 1) { secAt = Math.round((slot(xs[midT - 1]) + slot(xs[midT])) / 2); taken.add(secAt); taken.add(secAt + 1); }
      const feeders = [];
      for (let i = 0; feeders.length < o.lvFeeders && i < 400; i++) if (!taken.has(i)) feeders.push(i);
      const last = Math.max(...[...taken], ...feeders, 0) + 1;
      const xa = x0, xb = x0 + last * lW;
      const runs = secAt >= 0 ? [[xa, x0 + (secAt + 0.8) * lW], [x0 + (secAt + 1.2) * lW, xb]] : [[xa, xb]];
      for (const [a, b] of runs) for (const d of multi ? [-lc.bp, 0, lc.bp] : [0]) S.line(a, busL + d, b, busL + d, 'pv-bus', 'lv');
      if (secAt >= 0) S.rect(x0 + (secAt + 1) * lW - 0.13 * lp, busL - lspan / 2, 0.26 * lp, lspan, 'pv-eqd', 'lv');
      xs.forEach((x, j) => {
        for (const d of lph) S.line(x + d, busL, x + d, txs[j][1] + ts * bd * 0.24, o.lvConn === 'bush' || (o.lvConn === 'auto' && o.lv > 36) ? 'pv-c' : 'pv-cable', 'lvc');
        S.rect(x - lspan / 2, busL - ts * 2.2 * lp - 0.13 * lp, lspan, 0.26 * lp, 'pv-eqd', 'lv');
      });
      feeders.forEach(i => {
        const x = x0 + (i + 0.5) * lW, e = busL + ts * fl;
        for (const d of lph) S.line(x + d, busL, x + d, e, 'pv-c', 'feeder');
        S.rect(x - lspan / 2, busL + ts * 2.2 * lp - 0.13 * lp, lspan, 0.26 * lp, 'pv-eqd', 'feeder');
        if (o.feederConn === 'open') { S.line(x - lW * 0.45, e, x + lW * 0.45, e, 'pv-beam', 'feeder'); S.line(x, e, x, e + ts * 8, 'pv-c pv-out', 'feeder'); }
        else { for (const d of lph) S.circ(x + d, e, multi ? 0.45 : 0.7, 'pv-cse', 'feeder'); S.line(x, e, x, e + ts * 9, 'pv-cable', 'feeder'); }
      });
      const yA = Math.min(busL - ts * inc, busL + ts * fl), yB = Math.max(busL - ts * inc, busL + ts * fl);
      lvBox = [xa, yA, xb, yB];
      rows.push({ y: busL, s: o.lv + ' kV', k: 'lv' });
      trenchRows.push(busL + ts * 2.2 * lp);
    } else if (o.lvSide === 'indoor') {
      const xa = Math.min(...xs) - 7, xb = Math.max(Math.max(...xs) + 7, xa + 20), yb = roadY + ts * 9;
      const y = ts > 0 ? yb : yb - 10;
      S.rect(xa, y, xb - xa, 10, 'pv-bld', 'lv', 0.6);
      // The line-up of panels along the room, the aisle on the side away from the transformers
      const np = Math.max(2, (+o.lvFeeders || 0) + 3 * Math.max(1, o.txs)), pw = (xb - xa - 3) / np, py = ts > 0 ? y + 1.2 : y + 4.8;
      for (let i = 0; i < np; i++) S.rect(xa + 1.5 + i * pw, py, pw, 4, 'pv-eq', i < (+o.lvFeeders || 0) ? 'feeder' : 'lv');
      xs.forEach((x, j) => S.pl([[x, txs[j][1] + ts * bd * 0.24], [x, ts > 0 ? y : y + 10]], 'pv-cable', 'lvc'));
      lvBox = [xa, y, xb, y + 10];
      rows.push({ y: y + 5, s: o.lv + ' kV', k: 'lv' });
    }
  }

  // Lightning masts round the yards, about two bays apart
  if (o.masts && !lite) {
    const ring = (b, gap) => {
      const [x0, y0, x1, y1] = [b[0] - 2, b[1] - 2, b[2] + 2, b[3] + 2];
      const nx = Math.max(1, Math.round((x1 - x0) / gap)), ny = Math.max(1, Math.round((y1 - y0) / gap));
      for (let i = 0; i <= nx; i++) for (const y of [y0, y1]) masts.push([x0 + (x1 - x0) * i / nx, y]);
      for (let j = 1; j < ny; j++) masts.push([x0, y0 + (y1 - y0) * j / ny], [x1, y0 + (y1 - y0) * j / ny]);
    };
    ring(yard, Math.max(20, 2.2 * W));
    if (lvBox) ring(lvBox, 24);
  }

  // The roads: a ring round everything, the transformer road across it, the way in from the west
  const all = lvBox ? [Math.min(yard[0], lvBox[0]), Math.min(yard[1], lvBox[1]), Math.max(yard[2], lvBox[2]), Math.max(yard[3], lvBox[3])] : yard.slice();
  const RW = 5, g = 6.5, R0 = [all[0] - g - RW, all[1] - g - RW, all[2] + g + RW, all[3] + g + RW];
  const inY = roadY != null ? roadY : (yard[1] + yard[3]) / 2;
  const bldW = o.kv >= 220 ? 12 : 10, bldL = o.kv >= 220 ? 30 : 24;
  const B = o.building ? [R0[0] - 7 - bldW, inY - RW / 2 - 4 - bldL, bldW, bldL] : null;
  const west = (B ? B[0] : R0[0]) - 10;
  const S0 = sketch();   // underneath: the site, the roads, the trenches
  if (o.roads) {
    const rr = (x0, y0, x1, y1, r) => `M${f(x0 + r)} ${f(y0)}H${f(x1 - r)}Q${f(x1)} ${f(y0)} ${f(x1)} ${f(y0 + r)}V${f(y1 - r)}Q${f(x1)} ${f(y1)} ${f(x1 - r)} ${f(y1)}H${f(x0 + r)}Q${f(x0)} ${f(y1)} ${f(x0)} ${f(y1 - r)}V${f(y0 + r)}Q${f(x0)} ${f(y0)} ${f(x0 + r)} ${f(y0)}Z`;
    S0.path(rr(R0[0], R0[1], R0[2], R0[3], 9) + rr(R0[0] + RW, R0[1] + RW, R0[2] - RW, R0[3] - RW, 4), 'pv-road', 'road');
    if (roadY != null && lvBox) S0.rect(R0[0] + RW - 0.2, roadY - RW / 2, R0[2] - R0[0] - 2 * RW + 0.4, RW, 'pv-road', 'road');
    S0.rect(west, inY - RW / 2, R0[0] - west + 0.4, RW, 'pv-road', 'road');
  }
  if (o.trenches && !lite) {
    const tx0 = B ? B[0] + B[2] : R0[0] + RW;
    for (const y of trenchRows) S0.line(Math.min(yard[0], tx0), y, Math.max(yard[2], lvBox ? lvBox[2] : yard[2]), y, 'pv-trench', 'trench');
    const ys = trenchRows.concat(B ? [B[1] + B[3] / 2] : []);
    S0.line(tx0 + 1.5, Math.min(...ys), tx0 + 1.5, Math.max(...ys), 'pv-trench', 'trench');
  }
  for (const s of later.out) S0.out.push(s);
  S0.fit(later.box[0], later.box[1]); S0.fit(later.box[2], later.box[3]);
  if (B) {
    S0.rect(B[0], B[1], B[2], B[3], 'pv-bld', 'bld', 0.6);
  }
  for (const [x, y] of masts) S0.circ(x, y, multi ? 0.9 : 1.3, 'pv-mast', 'mast');
  if (o.roads) S0.fit(R0[0], R0[1]), S0.fit(R0[2], R0[3]), S0.fit(west, inY);

  land(S0);
  return { S: S0, rows };
}

// The land: the fence round it all. A plot the reader drew or sized is not drawn here: the
// sketch is not fitted to it (Build does that), so the plot would only sit at a guess round it
function land(S0) {
  const ex = S0.box.slice(), m = 4;
  S0.rect(ex[0] - m, ex[1] - m, ex[2] - ex[0] + 2 * m, ex[3] - ex[1] + 2 * m, 'pv-fence', 'site');
}

/* ---- The plan of an indoor substation -----------------------------------------------------
   One building, as generator.js indoorStation lays it out: from the west the control rooms,
   the hall of gas-insulated bays and the lower voltage switchroom, their back walls in one line
   to the north; the transformers outside behind it, cabled to both boards; the lines and cables
   in underground from the south; the ring road round it all and the way in from the west. */
// The hall's bays in the generator's order (hvBoard): each section's circuits, its busbar VT and
// its transformer feeders beside the bus section, the spares at the far end
function hallBays(o) {
  const ns = o.scheme === 'sbbs' ? 2 : 1, share = (n, i) => Math.floor(n / ns) + (i < n % ns ? 1 : 0);
  const out = [];
  let nL = 0, nC = 0, nT = 0;
  for (let i = 0; i < ns; i++) {
    const circ = [], tx = [];
    for (let k = share(o.lines, i); k > 0; k--) circ.push({ kind: 'line', n: ++nL });
    for (let k = share(o.cables, i); k > 0; k--) circ.push({ kind: 'cable', n: ++nC });
    for (let k = share(o.txs, i); k > 0; k--) tx.push({ kind: 'tx', n: ++nT });
    const sp = i === ns - 1 ? Array.from({ length: o.spares }, (_, k) => ({ kind: 'spare', n: k + 1 })) : [];
    out.push(...(i === 0 && ns > 1 ? [...circ, { kind: 'vt' }, ...tx] : [...tx, { kind: 'vt' }, ...circ, ...sp]));
    if (i < ns - 1) out.push({ kind: 'section', span: 2 });
  }
  return out;
}

function drawIndoor(o, lite) {
  const Um = classOf(o.kv).Um;
  // The bays (indoor.js panelSpec), the aisle in front of them and the room behind
  const pw = Um <= 40.5 ? 0.6 : Um <= 72.5 ? 0.8 : 1.2, pd = Um <= 40.5 ? 1.6 : Um <= 72.5 ? 4.15 : 4.8;
  const aisle = Um <= 40.5 ? 1.5 : Um <= 72.5 ? 2.5 : 3.0, rear = Um <= 40.5 ? 0.6 : Um <= 72.5 ? 1.2 : 1.5, end = Um <= 40.5 ? 1.0 : 1.5, tw = 0.3;
  const bays = hallBays(o), nU = bays.reduce((a, b) => a + (b.span || 1), 0);
  const L0 = o.kv >= 132 ? 22 : 18, Wh = 2 * tw + rear + pd + aisle, W0 = Math.max(10, Math.min(14, Wh));
  const x0 = o.building ? L0 : 0, Lh = 2 * tw + 2 * end + nU * pw, x1 = x0 + Lh;
  // The switchroom: an incomer, a busbar VT and a bus section or station service a transformer, then the feeders
  const mv = o.txs && o.lvSide === 'indoor', np = Math.max(2, (+o.lvFeeders || 0) + 3 * Math.max(1, o.txs));
  const mw = o.lv <= 17.5 ? 0.65 : o.lv <= 24 ? 0.8 : 1.0, md = o.lv <= 24 ? 1.56 : 2.4, ma = o.lv <= 17.5 ? 2.2 : o.lv <= 24 ? 2.5 : 3.2;
  const Lm = mv ? 2 * tw + 2 + np * mw : 0, Wm = 2 * tw + 1 + md + ma, x2 = x1 + Lm;
  const S = sketch(), rows = [];
  // The lines and cables come in from the south, the feeders go out the same way
  const yF = Wh - tw - aisle, u0 = x0 + tw + end;
  let u = u0;
  const at = [];
  for (const b of bays) { at.push(u + (b.span || 1) * pw / 2); u += (b.span || 1) * pw; }
  if (!lite) bays.forEach((b, i) => {
    if (b.kind === 'line' || b.kind === 'cable') S.line(at[i], yF - pd * 0.3, at[i], Wh + 14, 'pv-cable', b.kind);
  });
  // The rooms, the bays standing against the hall's back wall, the switchroom's panels against its own
  if (o.building) S.rect(0, 0, L0, W0, 'pv-bld', 'bld', 0.4);
  S.rect(x0, 0, Lh, Wh, 'pv-bld', 'bus', 0.4);
  bays.forEach((b, i) => {
    if (b.kind === 'spare') { S.rect(at[i] - pw / 2, tw + rear, pw, pd, 'pv-spare', 'spare'); return; }
    const k = b.kind === 'section' || b.kind === 'vt' ? 'bus' : b.kind;
    S.rect(at[i] - (b.span || 1) * pw / 2 + 0.05, tw + rear, (b.span || 1) * pw - 0.1, pd, b.kind === 'section' ? 'pv-eqd' : 'pv-eq', k);
  });
  rows.push({ y: Wh / 2, s: o.kv + ' kV', k: 'bus' });
  const txs = [];
  if (mv) {
    S.rect(x1, 0, Lm, Wm, 'pv-bld', 'lv', 0.4);
    const nf = +o.lvFeeders || 0;
    for (let i = 0; i < np; i++) {
      const x = x1 + tw + 1 + i * mw;
      S.rect(x + 0.03, tw + 1, mw - 0.06, md, 'pv-eq', i >= np - nf ? 'feeder' : 'lv');
      if (!lite && i >= np - nf) S.line(x + mw / 2, tw + 1 + md, x + mw / 2, Wh + 14, 'pv-cable', 'feeder');
    }
    rows.push({ y: Wm / 2, s: o.lv + ' kV', k: 'lv' });
  }
  // The transformers behind, centred on the hall and switchroom, their oil's distance off the wall
  if (o.txs) {
    const { bw, bd } = bundOf(o.mva), pitch = bw + 3.5, xm = (x0 + Math.max(x1, x2)) / 2, ty = -(bd / 2 + 8);
    for (let n = 0; n < o.txs; n++) {
      const x = xm + (n - (o.txs - 1) / 2) * pitch;
      S.rect(x - bw / 2, ty - bd / 2, bw, bd, 'pv-bund', 'tx');
      S.rect(x - bw * 0.3, ty - bd * 0.24, bw * 0.6, bd * 0.48, 'pv-tank', 'tx');
      txs.push([x, ty]);
    }
    // Cables from each transformer feeder bay to its HV box, and from the LV box to the switchroom
    const fb = bays.map((b, i) => b.kind === 'tx' ? at[i] : null).filter(v => v != null);
    txs.forEach(([x, y], n) => {
      if (fb[n] != null) S.pl([[fb[n], tw + rear], [fb[n], -2], [x - bw * 0.18, -2], [x - bw * 0.18, y + bd * 0.24]], 'pv-cable', 'hvc');
      if (mv) S.pl([[x + bw * 0.18, y + bd * 0.24], [x + bw * 0.18, -3.2], [x1 + tw + 1 + (n + 0.5) * mw, -3.2], [x1 + tw + 1 + (n + 0.5) * mw, tw + 1]], 'pv-cable', 'lvc');
    });
  }
  // The trench along the back wall, the roads round it all and the way in from the west
  const S0 = sketch();
  const all = [0, txs.length ? Math.min(...txs.map(t => t[1])) - bundOf(o.mva).bd / 2 : 0, Math.max(x1, x2, L0), Wh + (lite ? 0 : 14)];
  const RW = 5, g = 4, R0 = [all[0] - g - RW, all[1] - g - RW, all[2] + g + RW, all[3] + g + RW], inY = W0 / 2, west = R0[0] - 12;
  if (o.roads) {
    const rr = (a, b, c2, e, r) => `M${f(a + r)} ${f(b)}H${f(c2 - r)}Q${f(c2)} ${f(b)} ${f(c2)} ${f(b + r)}V${f(e - r)}Q${f(c2)} ${f(e)} ${f(c2 - r)} ${f(e)}H${f(a + r)}Q${f(a)} ${f(e)} ${f(a)} ${f(e - r)}V${f(b + r)}Q${f(a)} ${f(b)} ${f(a + r)} ${f(b)}Z`;
    S0.path(rr(R0[0], R0[1], R0[2], R0[3], 9) + rr(R0[0] + RW, R0[1] + RW, R0[2] - RW, R0[3] - RW, 4), 'pv-road', 'road');
    S0.rect(west, inY - RW / 2, R0[0] - west + 0.4, RW, 'pv-road', 'road');
    S0.fit(R0[0], R0[1]); S0.fit(R0[2], R0[3]); S0.fit(west, inY);
  }
  if (o.trenches && !lite && txs.length) S0.line(x0, -1.2, Math.max(x1, x2), -1.2, 'pv-trench', 'trench');
  for (const e of S.out) S0.out.push(e);
  S0.fit(S.box[0], S.box[1]); S0.fit(S.box[2], S.box[3]);
  land(S0);
  return { S: S0, rows };
}

export function planSketch(input, opt = {}) {
  const o = norm(input), compact = !!opt.compact;
  // The yards' voltages go in a gutter right of the site, so no label sits on the drawing
  const pad = compact ? 3 : 8, GUT = compact ? 0 : 44;
  const lite = drawPlan(o, compact, false), b = lite.S.box, bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]);
  let full = null;
  const fit = (r, w, h) => place(r.S.box, pad, pad, w - 2 * pad - GUT, h - 2 * pad);
  // The labels' places for a fit, down the right of the drawing, pushed apart
  const labelsAt = (r, pl) => {
    let last = -Infinity;
    const x0 = pl.tx + r.S.box[2] * pl.k + 7;
    return r.rows.map(q => ({ ...q, y: pl.ty + q.y * pl.k + 3.5 })).sort((a, c) => a.y - c.y)
      .map(q => { const y = Math.max(q.y, last + 13); last = y; return { ...q, x: x0, y }; });
  };
  const lay = (r, w, h) => { const pl = fit(r, w, h); return { pl, L: compact ? [] : labelsAt(r, pl) }; };
  return {
    aspect: bw / bh,
    heightFor: w => Math.round(bh * (w - 2 * pad - GUT) / bw + 2 * pad),
    svg(w, h, focus) {
      const part = partOf(focus);
      let r = lite, { pl, L } = lay(r, w, h);
      // Three phases a bay where they are far enough apart to read
      if (!compact && pl.k * classOf(o.kv).p >= 4.2) { r = full || (full = drawPlan(o, false, true)); ({ pl, L } = lay(r, w, h)); }
      const labels = L.map(q => `<text class="pv-t k-${q.k}" x="${f(q.x)}" y="${f(q.y)}" font-size="10">${esc(q.s)}</text>`).join('');
      return `<svg class="sdb-pv${compact ? ' is-compact' : ''}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${part ? ` data-hl="${part}"` : ''} role="img" aria-label="Simplified plan">` +
        `<g transform="translate(${f(pl.tx)} ${f(pl.ty)}) scale(${f(pl.k * 1000) / 1000})">${r.S.svgOf(pl.k)}</g>${labels}</svg>`;
    },
  };
}

/* ---- The design in its plot ----------------------------------------------------------------
   foot (footprint.js): the land, the fence and the plant as the builder laid them out, turned so
   the main busbar runs across. short: the design does not fit, the land drawn as a warning. The
   arrow to north sits at the top of the labels' gutter, clear of the drawing. */
export function fittedSketch(foot, opt = {}) {
  const pad = 8, GUT = 44, S = sketch();
  S.pl(foot.land, 'pv-plot' + (opt.short ? ' is-short' : ''), 'site', true);
  for (const sh of foot.shapes) {
    if (sh.t === 'c') S.circ(sh.p[0], sh.p[1], sh.r, sh.c, sh.k);
    else S.pl(sh.p, sh.c, sh.k, sh.t === 'pg');
  }
  S.pl(foot.fence, 'pv-fence', 'site', true);
  S.pl(foot.land, 'pv-plotline' + (opt.short ? ' is-short' : ''), 'site', true);
  const b = S.box, bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]);
  const n = foot.north || [0, -1], deg = Math.round(Math.atan2(n[0], -n[1]) / Math.PI * 1800) / 10;
  return {
    aspect: bw / bh,
    heightFor: w => Math.max(86, Math.round(bh * (w - 2 * pad - GUT) / bw + 2 * pad)),
    svg(w, h, focus, stale) {
      const part = partOf(focus);
      const pl = place(b, pad, pad, w - 2 * pad - GUT, h - 2 * pad);
      // North: an arrow in a ring, the letter beyond its point, upright
      const cx = w - pad - 21, cy = pad + 21, a = deg * Math.PI / 180, tx = cx + Math.sin(a) * 19, ty = cy - Math.cos(a) * 19 + 3.5;
      const compass = `<g class="pv-north" aria-hidden="true"><circle class="pv-nring" cx="${f(cx)}" cy="${f(cy)}" r="10"/>` +
        `<path class="pv-narw" transform="translate(${f(cx)} ${f(cy)}) rotate(${deg})" d="M0 -8.5L3.6 5L0 2.6L-3.6 5Z"/>` +
        `<text class="pv-nt" x="${f(tx)}" y="${f(ty)}" font-size="9" text-anchor="middle">N</text></g>`;
      let last = pad + 46;
      const x0 = pl.tx + b[2] * pl.k + 7;
      const labels = foot.rows.map(q => ({ ...q, y: pl.ty + q.y * pl.k + 3.5 })).sort((p, q) => p.y - q.y)
        .map(q => { const y = Math.max(q.y, last + 13); last = y; return `<text class="pv-t k-${q.k}" x="${f(Math.min(x0, w - 40))}" y="${f(y)}" font-size="10">${esc(q.s)}</text>`; }).join('');
      return `<svg class="sdb-pv is-fitted${stale ? ' is-stale' : ''}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${part ? ` data-hl="${part}"` : ''} role="img" aria-label="Plan of the design in its plot">` +
        `<g transform="translate(${f(pl.tx)} ${f(pl.ty)}) scale(${f(pl.k * 1000) / 1000})">${S.svgOf(pl.k)}</g>${labels}${compass}</svg>`;
    },
  };
}

/* ---- The single line diagram --------------------------------------------------------------
   One line for the three phases: the busbars across, lines and cables up, transformers down to
   the lower voltage busbar and its feeders, as the builder's SLD draws them (sld.js). */
const SYM = {
  ds: '<rect class="pv-mask" x="-2.2" y="-5.2" width="4.4" height="10.4"/><path class="pv-s" d="M0 5.2V4.4L-4.2 -3.6M-2.6 -5.2H2.6M0 -5.2V-4.4"/>',
  cb: '<rect class="pv-s pv-box" x="-3.6" y="-3.6" width="7.2" height="7.2"/>',
  tx: '<circle class="pv-s pv-box" cx="0" cy="-4.4" r="6.4"/><circle class="pv-s pv-box" cx="0" cy="4.4" r="6.4"/><circle class="pv-s" cx="0" cy="-4.4" r="6.4" fill="none"/>',
  arrow: '<path class="pv-arw" d="M0 -5L-3 1H3Z"/>',
  pot: '<path class="pv-s pv-box" d="M-3.6 -2.8H3.6L0 3.2Z"/>',
};

export function sldSketch(input, opt = {}) {
  const o = norm(input), compact = !!opt.compact;
  const S = sketch(true), P = 30, LBL = !compact;
  const lab = (x, y, s, anchor, k) => { if (LBL) S.text(x, y, s, 10, 'pv-t', anchor, k); };
  const wire = (pts, k, cls) => S.pl(pts, cls || 'pv-c', k);
  const dot = (x, y, k) => S.circ(x, y, 1.3, 'pv-jn', k);
  const sym = (name, x, y, k, rot) => S.sym(x, y, SYM[name], k, rot);
  // A circuit leaving upwards (dir -1) or downwards (+1) from y0, its equipment then its end
  // (in an indoor substation a line comes in by cable too)
  const inHV = o.hvMode === 'indoor';
  const outEnd = (x, y, dir, kind, n) => {
    if (kind === 'cable' || inHV) {
      sym('pot', x, y, kind, dir < 0 ? 180 : 0);
      S.line(x, y + dir * 3, x, y + dir * 12, 'pv-cable', kind);
      lab(x, y + dir * 12 + (dir < 0 ? -3 : 10), (kind === 'cable' ? 'C' : 'L') + n, 'middle', kind);
    } else {
      wire([[x, y], [x, y + dir * 8]], 'line');
      sym('arrow', x, y + dir * 8, 'line', dir < 0 ? 0 : 180);
      lab(x, y + dir * 8 + (dir < 0 ? -7 : 15), 'L' + n, 'middle', 'line');
    }
  };
  const txs = [];       // [x, y of the LV terminal, n]
  const txDown = (x, y, n) => {
    sym('tx', x, y + 10.8, 'tx');
    lab(x + 10, y + 13, 'T' + n, 'start', 'tx');
    txs.push([x, y + 21.6, n]);
  };
  let lowY = 0;
  if (!isDiam(o)) {
    const cols = columns(o, 1).filter(Boolean);
    const dbb = o.scheme === 'dbb', mtb = o.scheme === 'mtb';
    const B2 = dbb ? 13 : mtb ? 15 : 0;
    let x = 0;
    const pos = cols.map(col => { const wd = col.kind === 'section' ? 1.3 * P : (dbb || mtb) && col.kind !== 'coupler' && col.kind !== 'tcoupler' ? 1.1 * P : P; const at = x + wd / 2; x += wd; return at; });
    const X1 = x;
    const sec = cols.findIndex(col => col.kind === 'section');
    const runs = sec >= 0 ? [[0, pos[sec] - 13], [pos[sec] + 13, X1]] : [[0, X1]];
    for (const [a, b] of runs) S.line(a, 0, b, 0, 'pv-bus', 'bus');
    if (B2) S.line(0, B2, X1, B2, 'pv-bus', 'bus');
    lab(-5, 3, o.kv + ' kV', 'end', 'bus');
    if (sec >= 0) { const xs0 = pos[sec]; wire([[xs0 - 13, 0], [xs0 + 13, 0]], 'bus'); sym('ds', xs0 - 8, 0, 'ds', 90); sym('cb', xs0, 0, 'cb'); sym('ds', xs0 + 8, 0, 'ds', 90); }
    lowY = B2;
    cols.forEach((col, i) => {
      const x = pos[i];
      if (col.kind === 'section') return;
      if (col.kind === 'coupler' || col.kind === 'tcoupler') {
        const yb = B2, yl = yb + 16;
        dot(x - 6, 0, 'bus'); dot(x + 6, yb, 'bus');
        wire([[x - 6, 0], [x - 6, yl], [x + 6, yl], [x + 6, yb]], 'bus');
        sym('ds', x - 6, yb + 8, 'ds'); sym('cb', x, yl, 'cb');
        return;
      }
      const up = col.kind !== 'tx' && col.side > 0;
      if (col.kind === 'spare') {
        const y0 = up ? 0 : lowY, d = up ? -1 : 1;
        dot(x, y0, 'spare');
        S.line(x, y0, x, y0 + d * 26, 'pv-dash', 'spare');
        if (col.n === 1) lab(x, y0 + d * 26 + (up ? -3 : 10), 'Future', 'middle', 'spare');
        return;
      }
      if (up) {
        // Lines and cables: up from the top busbar (and a selector down to the second)
        let y = 0;
        if (dbb) {
          dot(x, 0, 'bus'); dot(x + 7, B2, 'bus');
          wire([[x, 0], [x, -16]], col.kind); wire([[x + 7, B2], [x + 7, -16], [x, -16]], col.kind);
          sym('ds', x, -8, 'ds'); sym('ds', x + 7, -8, 'ds');
          y = -16;
        } else { dot(x, 0, 'bus'); wire([[x, 0], [x, -10]], col.kind); sym('ds', x, -6, 'ds'); y = -10; }
        wire([[x, y], [x, y - 32]], col.kind);
        sym('cb', x, y - 12, 'cb'); sym('ds', x, y - 25, 'ds');
        if (mtb) { dot(x, y - 31, col.kind); wire([[x, y - 31], [x + 9, y - 31], [x + 9, B2]], 'bus'); dot(x + 9, B2, 'bus'); sym('ds', x + 9, y - 18, 'ds'); }
        outEnd(x, y - 32, -1, col.kind, col.n);
      } else {
        // Transformers: down from the lowest busbar (selectors to both, a bypass to the transfer)
        const yb = B2;
        let y = yb;
        if (dbb) {
          dot(x, yb, 'bus'); dot(x + 7, 0, 'bus');
          wire([[x, yb], [x, yb + 16]], 'tx'); wire([[x + 7, 0], [x + 7, yb + 16], [x, yb + 16]], 'tx');
          sym('ds', x, yb + 8, 'ds'); sym('ds', x + 7, yb + 8, 'ds');
          y = yb + 16;
        } else if (mtb) {
          dot(x, 0, 'bus');
          wire([[x, 0], [x, yb + 34]], 'tx');
          sym('ds', x, yb + 8, 'ds'); sym('cb', x, yb + 20, 'cb');
          dot(x, yb + 30, 'tx'); wire([[x, yb + 30], [x + 9, yb + 30], [x + 9, yb]], 'bus'); dot(x + 9, yb, 'bus'); sym('ds', x + 9, yb + 15, 'ds');
          txDown(x, yb + 34, col.n);
          return;
        } else { dot(x, yb, 'bus'); wire([[x, yb], [x, yb + 10]], 'tx'); sym('ds', x, yb + 6, 'ds'); y = yb + 10; }
        wire([[x, y], [x, y + 20]], 'tx');
        sym('cb', x, y + 10, 'cb');
        txDown(x, y + 20, col.n);
      }
    });
    // The gas-insulated switchgear, from the bays' cable ends down to the transformer feeders' own
    if (inHV) {
      S.rect(-4, -46, X1 + 8, 72, 'pv-dash', 'bus', 3);
      lab(X1 + 8, -7, 'Gas-insulated switchgear', 'start', 'bus');
    }
  } else {
    // By diameters: bus 1 at the top, bus 2 below, each diameter between them
    const dia = diameters(o), PB = 1.25 * P, Ld = 28 * dia[0].nb, X1 = dia.length * PB;
    S.line(0, 0, X1, 0, 'pv-bus', 'bus'); S.line(0, Ld, X1, Ld, 'pv-bus', 'bus');
    lab(-5, 3, o.kv + ' kV', 'end', 'bus');
    lowY = Ld;
    dia.forEach((dm, k) => {
      const x = (k + 0.4) * PB;
      if (dm.spare) { S.line(x, 0, x, Ld, 'pv-dash', 'spare'); dot(x, 0, 'spare'); dot(x, Ld, 'spare'); if (k === dia.findIndex(d => d.spare)) lab(x + 4, Ld / 2 + 3, 'Future', 'start', 'spare'); return; }
      if (!dm.nb) {
        // A circuit on a ring's busbar: a disconnector and out
        if (dm.A) { dot(x, 0, 'bus'); wire([[x, 0], [x, -14]], dm.A.kind); sym('ds', x, -7, 'ds'); outEnd(x, -14, -1, dm.A.kind, dm.A.n); }
        if (dm.B) { dot(x, Ld, 'bus'); wire([[x, Ld], [x, Ld + 14]], dm.B.kind); sym('ds', x, Ld + 7, 'ds'); if (dm.B.kind === 'tx') txDown(x, Ld + 14, dm.B.n); else outEnd(x, Ld + 14, 1, dm.B.kind, dm.B.n); }
        return;
      }
      dot(x, 0, 'bus'); dot(x, Ld, 'bus');
      wire([[x, 0], [x, Ld]], 'bus');
      for (let i = 0; i < dm.nb; i++) sym('cb', x, Ld * (i + 0.5) / dm.nb, 'cb');
      const tA = Ld / dm.nb, tB = Ld * (dm.nb - 1) / dm.nb;
      if (dm.A) { dot(x, tA, dm.A.kind); wire([[x, tA], [x + 10, tA], [x + 10, -14]], dm.A.kind); outEnd(x + 10, -14, -1, dm.A.kind, dm.A.n); }
      if (dm.B) {
        dot(x, tB, dm.B.kind);
        if (dm.B.kind === 'tx') { wire([[x, tB], [x + 10, tB], [x + 10, Ld + 12]], 'tx'); txDown(x + 10, Ld + 12, dm.B.n); }
        else { wire([[x, tB], [x + 10, tB], [x + 10, Ld + 14]], dm.B.kind); outEnd(x + 10, Ld + 14, 1, dm.B.kind, dm.B.n); }
      }
    });
  }

  // The lower voltage: a busbar under the transformers, its incomers, section and feeders
  if (txs.length) {
    const ty = Math.max(...txs.map(t => t[1]));
    if (o.lvSide === 'none') {
      for (const [x, y] of txs) { wire([[x, y], [x, ty + 10]], 'lvc'); sym('arrow', x, ty + 10, 'lv', 180); lab(x, ty + 24, o.lv + ' kV', 'middle', 'lv'); }
    } else {
      const yL = ty + 22, PL = 18;
      const inc = txs.map(t => t[0]), feeders = [];
      const mid = txs.length > 1 ? (inc[Math.floor(txs.length / 2) - 1] + inc[Math.floor(txs.length / 2)]) / 2 : null;
      if (o.lvSide === 'outdoor' || o.lvSide === 'indoor') {
        const free = x => inc.every(v => Math.abs(v - x) > 8) && (mid == null || Math.abs(mid - x) > 12);
        for (let x = inc[0] + PL / 2; feeders.length < o.lvFeeders && x < inc[0] + 2000; x += PL) if (free(x)) feeders.push(x);
      }
      const xa = Math.min(...inc, ...feeders) - 9, xb = Math.max(...inc, ...feeders) + 9;
      const runs = mid != null ? [[xa, mid - 11], [mid + 11, xb]] : [[xa, xb]];
      for (const [a, b] of runs) S.line(a, yL, b, yL, 'pv-bus', 'lv');
      if (mid != null) { wire([[mid - 11, yL], [mid + 11, yL]], 'lv'); sym('cb', mid, yL, 'cb'); }
      txs.forEach(([x, y]) => { wire([[x, y], [x, yL]], o.lvSide === 'indoor' ? 'lvc' : 'lv', 'pv-c'); sym('cb', x, yL - 9, 'cb'); dot(x, yL, 'lv'); });
      feeders.forEach((x, i) => {
        dot(x, yL, 'feeder');
        wire([[x, yL], [x, yL + 16]], 'feeder');
        sym('cb', x, yL + 8, 'cb');
        if (o.feederConn === 'open' && o.lvSide !== 'indoor') sym('arrow', x, yL + 18, 'feeder', 180);
        else { sym('pot', x, yL + 18, 'feeder'); S.line(x, yL + 21, x, yL + 28, 'pv-cable', 'feeder'); }
      });
      lab(xa - 5, yL + 3, o.lv + ' kV', 'end', 'lv');
      if (o.lvSide === 'indoor') {
        S.rect(xa - 4, yL - 16, xb - xa + 8, feeders.length ? 37 : 24, 'pv-dash', 'lv', 3);
        lab(xb + 8, yL + 3, 'Indoor switchgear', 'start', 'lv');
      }
    }
  }
  // Room for the busbar labels left of the drawing; symbols grow no larger than kMax times
  const pad = compact ? 3 : 8, lpad = LBL ? 46 : 0, rpad = LBL ? 10 : 0, kMax = compact ? 1.2 : 1.8;
  const b = S.box, bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]);
  return {
    aspect: bw / bh,
    heightFor: w => Math.round(bh * Math.min((w - 2 * pad - lpad - rpad) / bw, kMax) + 2 * pad),
    svg(w, h, focus) {
      const part = partOf(focus);
      const pl = place(b, pad + lpad, pad, w - 2 * pad - lpad - rpad, h - 2 * pad, kMax);
      return `<svg class="sdb-pv sdb-pv-sld${compact ? ' is-compact' : ''}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${part ? ` data-hl="${part}"` : ''} role="img" aria-label="Simplified single line diagram">` +
        `<g transform="translate(${f(pl.tx)} ${f(pl.ty)}) scale(${f(pl.k * 1000) / 1000})">${S.svgOf(pl.k)}</g></svg>`;
    },
  };
}
