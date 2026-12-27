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
   out past each busbar. A bay that stands in line at an end of a single busbar is drawn on from
   that end, turned a quarter turn with all its labels: the busbar runs on into it. A bay tied to
   no busbar stands off them, and what the designer joined by hand runs between the points it is
   on (sldjoin.js).

   sldScene(S, d) gives { prims, x0, y0, W, H, legend } in diagram units (y down, about a
   millimetre at full size); sheet.js fits it on the sheet and draws it with sldSvg. */

import { isCoil } from './parts/earthing-resistor.js';
import { DEFS, stateOf, stateTag } from './library.js';
import { groups3 } from './parts/three-winding-transformer.js';
import { filterName } from './parts/harmonic-filter.js';
import { isTx, isLow, windOf, ratings, earthedBy, twoEnded } from './windings.js';
import { SCHEMES, colOf, colGrid, isEnd, isFree, feedsOf, PLANT, isDiam, teeOf } from './model.js';
import { designations, eqTag } from './names.js';
import { liveWires, sidesOf, linkOf, wired, port, drawJoins } from './sldjoin.js';
import { ratingsOf as CL_RT } from './classes.js';
import { isIndoor, gearOf, GEAR } from './indoor.js';
import { ownTx, syTx, machineKv } from './parts/synchronous-condenser.js';
import { say, pen, styleOf } from './drawstyle.js';
import { isHyb, lineWay, hasCt, twoBars, busBehind, nearOf } from './hybrid.js';
import { hybPlan, drawHyb } from './sldhybrid.js';
import { ownTx as statTx } from './parts/statcom.js';

const C_EQ = 'sd-eq sd-l', C_COND = 'sd-cond sd-l', C_BUS = 'sd-bus sd-l';
const GAP = 1.8;            // between two stations along a bay
const LEG = 14;             // busbar to the bay's node, where the busbar disconnectors stand
const ROWGAP = 9;           // between parallel busbars
const OFF = 38;             // a return leg or a tapped circuit, right of the bay (clear of the labels)
const TXTW = 36;            // room for a label's ratings, right of a station
const PX = TXTW + 11;       // the protection column, right of the bay
const WB = 27;              // the width a relay box takes
const SHUNT = 12;           // a station with a branch to earth
const SLEN = { cb: 9, cbdt: 9, ds: 9, ct: 9, lt: 9 };
const FS = { el: 2.1, bay: 2.5, bus: 2.4, yard: 3.4, sub: 2.2, item: 2.3, rt: 1.8, dev: 1.7 };
export const SLD_FS_MIN = FS.dev;   // the smallest label, for the sheet to keep at its text height
export const SLD_TS_MAX = 1.6;      // the most the sheet enlarges the diagram's lettering to keep it at that height
const LINE = 2.9;           // text line pitch
const RP = 3.0;             // the pitch of the small rating lines
// A label's width. The words it prints in (the drawing style's language and units) can be longer
// or shorter than the English it is made in: the width the English was given, plus the difference,
// with capitals wider than small letters and at the largest the sheet letters it (SLD_TS_MAX), so an
// English sheet keeps its spacing and a longer word still clears its neighbour.
let WST = null;
// The symbols' family: IEC 60617, or IEEE 315 on a sheet to ASME (its square breaker)
let SYM = 'iec';
const cw = s => { let w = 0; for (const c of s) w += /[A-Z]/.test(c) ? 0.68 : /[a-z]/.test(c) ? (/[ijlft]/.test(c) ? 0.3 : 0.52) : /\d/.test(c) ? 0.56 : c === ' ' ? 0.28 : 0.34; return w; };
const tw = (s, size) => {
  const t = String(s), w = t.length * size * 0.56;
  if (!WST) return w;
  const u = say(t, WST).replace(/\u2063/g, '');
  return u === t ? w : Math.max(0, w + (cw(u) - cw(t)) * size * SLD_TS_MAX);
};
// The room a label takes at the most the sheet letters it, for one that must clear its neighbour
const lw = (s, size, bold) => cw(WST ? say(String(s), WST).replace(/\u2063/g, '') : String(s)) * size * SLD_TS_MAX * (bold ? 1.08 : 1);
const f2 = v => (Math.round(v * 100) / 100).toString();
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const kvs = v => (Math.round(v * 100) / 100) + ' kV';

/* ---- Primitives ---------------------------------------------------------------------------- */
function scene() {
  const prims = [], used = new Set();
  return {
    prims, used, X: null,
    pl(pts, cls, o, dash) { prims.push({ t: 'pl', pts, cls, o, dash }); },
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
// A frame along the same conductor direction, moved to (a, b) in F, for a symbol drawn sideways
function H2(F, a, b) { const p = F.T(a, b), q = F.T(a + 1, b); return frame(p[0], p[1], q[0] - p[0], q[1] - p[1], F.s); }
// Breaker, disconnector: a make contact, its fixed contact marked × or with a bar. Drawn in its
// normal state, the one the plan, the sections and the 3D model show: open, the blade stands off
// at an angle; closed, it lies in line on the fixed contact.
function contact(sc, F, kind, o, closed) {
  const T = F.T;
  if (kind === 'cb' && SYM === 'ieee') {
    // IEEE 315 item 9.4.4 (note 9.4.4A): on a power diagram the circuit breaker is a square, open
    // or closed alike; a normally open one carries N.O. after its tag
    sc.pl([T(0, 4.5), T(0, 2.2)], C_EQ, o); sc.pl([T(0, -2.2), T(0, -4.5)], C_EQ, o);
    sc.pl([T(-2.2, -2.2), T(2.2, -2.2), T(2.2, 2.2), T(-2.2, 2.2), T(-2.2, -2.2)], C_EQ, o);
    return;
  }
  sc.pl(closed ? [T(0, 4.5), T(0, -2.2)] : [T(0, 4.5), T(0, 2.2), T(-2.6, -2.3)], C_EQ, o);
  sc.pl([T(0, -2.2), T(0, -4.5)], C_EQ, o);
  if (kind === 'ds') sc.pl([T(-1.4, -2.2), T(1.4, -2.2)], C_EQ, o);
  else { sc.pl([T(-1, -3.2), T(1, -1.2)], C_EQ, o); sc.pl([T(-1, -1.2), T(1, -3.2)], C_EQ, o); }
}
// A withdrawable part's isolating contacts (a breaker or an isolating truck racked into a
// metal-clad panel): a pair of chevrons each side of it, pointing out to the fixed contacts
function plugs(sc, F, o) {
  const T = F.T;
  for (const sg of [1, -1]) for (const b of [3.0, 3.6]) sc.pl([T(-1.0, sg * b), T(0, sg * (b + 0.6)), T(1.0, sg * b)], C_EQ, o);
}
// ...on a breaker or truck of a metal-clad switchboard
function withdrawable(sc, e, F) {
  const R = sc.X.S.els && sc.X.S.els[e.id];
  if (!R || !R.indoor || gearOf(R.yard) !== 'mc' || !['cb', 'cbdt', 'ds'].includes(e.type)) return;
  plugs(sc, F, e.id);
  sc.used.add('wd');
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
function series(sc, type, F, o, cores = 0, closed = false) {
  const T = F.T;
  if (type === 'cb' || type === 'cbdt') contact(sc, F, 'cb', o, closed);
  else if (type === 'ds') contact(sc, F, 'ds', o, closed);
  // (a hybrid module where there is no room for what it holds: on a second busbar's leg, in the key)
  else if (type === 'hyb') { contact(sc, F, 'cb', o, closed); sc.pl([T(-3.4, -4.3), T(3.4, -4.3), T(3.4, 4.3), T(-3.4, 4.3), T(-3.4, -4.3)], 'sd-thin sd-l', o, 'dd'); }
  else if (type === 'ct') {
    // The primary through a ring for each core, each core's secondary lead out of its own ring
    // (IEC 60617 S00882, form 1, for single line diagrams): the rings stacked along the primary,
    // overlapping where there are many
    const n = Math.max(1, Math.min(cores || 1, 6)), r = n <= 2 ? 1.6 : n <= 4 ? 1.25 : 1.05;
    const sp = n > 1 ? Math.min(2 * r * 0.95, (7.6 - 2 * r) / (n - 1)) : 0, half = (n - 1) * sp / 2;
    sc.pl([T(0, Math.max(3.2, half + r + 0.4)), T(0, -Math.max(3.2, half + r + 0.4))], C_EQ, o);
    for (let i = 0; i < n; i++) {
      const b = i * sp - half;
      sc.circ(T(0, b), r * F.s, C_EQ, o);
      sc.pl([T(-r, b), T(-r - 1.4, b)], C_EQ, o);
    }
  }
  else if (type === 'lt') {
    // An inductor on the line with its tuning unit across it
    sc.pl([T(0, 4), T(0, 3)], C_EQ, o); sc.pl(bumps(F, 3, -3, 3), C_EQ, o); sc.pl([T(0, -3), T(0, -4)], C_EQ, o);
    sc.pl([T(0, 3), T(2.6, 3), T(2.6, 1), T(1.5, 1), T(1.5, -1), T(2.6, -1), T(2.6, -3), T(0, -3)], C_EQ, o);
  }
  else { sc.pl([T(0, 3), T(0, -3)], C_EQ, o); sc.pl([T(-1.5, -1.5), T(1.5, -1.5), T(1.5, 1.5), T(-1.5, 1.5), T(-1.5, -1.5)], C_EQ, o); }
}
function shunt(sc, type, F, o, closed = false) {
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
    sc.circ(T(0, 3.2), 1.7 * s, C_EQ, o); sc.circ(T(0, 5.0), 1.7 * s, C_EQ, o);
    sc.pl([T(0, 6.7), T(0, 7.7)], C_EQ, o);
    earth(sc, F, 7.7, o);
    sc.pl([T(1.7, 5.0), T(3.2, 5.0)], C_EQ, o); sc.pl([T(1.4, 5.9), T(3.2, 5.9)], C_EQ, o);
  } else if (type === 'cvt') {
    sc.pl([T(0, 0), T(0, 1.5)], C_EQ, o);
    // Capacitor divider C1, C2, its tap to the electromagnetic unit (EMU: inductor and the VT)
    sc.pl([T(-1.6, 1.5), T(1.6, 1.5)], C_EQ, o); sc.pl([T(-1.6, 2.3), T(1.6, 2.3)], C_EQ, o);
    sc.pl([T(0, 2.3), T(0, 3.6)], C_EQ, o);
    sc.pl([T(-1.6, 3.6), T(1.6, 3.6)], C_EQ, o); sc.pl([T(-1.6, 4.4), T(1.6, 4.4)], C_EQ, o);
    sc.pl([T(0, 4.4), T(0, 6.8)], C_EQ, o); earth(sc, F, 6.8, o);
    // (the tap between the plates: a junction dot small enough, and with no outline, to leave both
    // capacitors clear)
    sc.prims.push({ t: 'c', c: T(0, 3), r: 0.35 * s, cls: 'sd-dot', o, bare: true });
    sc.pl([T(0, 3), T(3, 3)], C_EQ, o);
    sc.pl([T(3, 1.2), T(10.4, 1.2), T(10.4, 6.6), T(3, 6.6), T(3, 1.2)], 'sd-st sd-l', o);
    sc.pl(bumps(H2(F, 3, 3), 0, 3, 2), C_EQ, o);
    sc.circ(T(6.6, 4.3), 1.2 * s, C_EQ, o); sc.circ(T(8.4, 4.3), 1.2 * s, C_EQ, o);
  } else {
    // Earthing switch: a disconnector to earth
    sc.pl([T(0, 0), T(0, 1.6)], C_EQ, o);
    sc.pl([T(-1.3, 1.6), T(1.3, 1.6)], C_EQ, o);
    sc.pl(closed ? [T(0, 7), T(0, 1.6)] : [T(0, 7), T(0, 5.4), T(-2.3, 1.9)], C_EQ, o);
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
  const m = /^\s*(YN|Y|D|ZN|Z)\s*(yn|y|d|zn|z)\s*(\d{1,2})?\s*(?:(yn|y|d|zn|z)\s*(\d{1,2}))?/i.exec(String(v || ''));
  return m ? { hv: m[1], lv: m[2], tv: m[4] || '' } : null;
}
/* ---- Plant the reader moved on the diagram ----
   Each piece of plant has its place on the diagram: under the bay that feeds it, beside the
   transformer it earths, in the row of what is not connected. Where the reader moved it, the item
   holds how far from that place (sldAt: { x, y, by }, in diagram units), and by, what the place was
   named by (the bay, the transformer). A piece since put on another bay is back in its place there:
   what it was moved by is no longer about it. Its wires follow it, square. */
const FAR = 300;   // the furthest it goes
// How far it was moved from its place by what it is on; [0, 0] where it was not
function movedBy(X, id, by) {
  const at = X && X.moved && X.moved.get(id);
  return at && at.by === by ? [at.x, at.y] : [0, 0];
}
/* The same within what its wires allow, lim [x0, y0, x1, y1], and noted for the drag (hit.moves): its
   place (x, y) and where along it one may be let go in line with what it feeds (inline, an x). In a
   bay drawn turned (drawTurned) x and y are across and along that bay: so is what comes back. */
function shiftOf(X, id, by, x, y, lim, inline = null) {
  if (!X || !X.hit || !X.hit.moves) return [0, 0];
  const m = movedBy(X, id, by), t = X.turned, [mx, my] = t ? [-m[1], m[0]] : m;
  const dx = Math.min(Math.max(mx, lim[0]), lim[2]), dy = Math.min(Math.max(my, lim[1]), lim[3]);
  X.hit.moves.push({ id, by, x, y, inline, dx: t ? dy : dx, dy: t ? -dx : dy, lim: t ? [lim[1], -lim[2], lim[3], -lim[0]] : lim });
  return [dx + 0, dy + 0];
}
// A neutral earthing resistor hanging from (x, y), its designation and rating to one side (-1 left)
function nerSym(sc, x, y, n, side = -1) {
  const o = n.it.id, an = side < 0 ? 'end' : 'start';
  const [dx, dy] = shiftOf(sc.X, o, n.on, x, y, n.under ? [-FAR, 0, FAR, FAR] : side < 0 ? [-FAR, 0, 0, FAR] : [0, 0, FAR, FAR]);
  if (dx || dy) { const yj = n.under && dx ? y + 0.9 : y; sc.pl([[x, y], [x, yj], [x + dx, yj], [x + dx, y + dy]], C_EQ, o); x += dx; y += dy; }
  const tx = x + side * 2;
  sc.pl([[x, y], [x, y + 1.7]], C_EQ, o);
  if (n.coil) sc.pl(bumps(V(x, y + 1.7, 1), 0, 4, 3), C_EQ, o);   // (an arc suppression coil: a winding)
  else sc.pl([[x - 0.9, y + 1.7], [x + 0.9, y + 1.7], [x + 0.9, y + 5.7], [x - 0.9, y + 5.7], [x - 0.9, y + 1.7]], C_EQ, o);
  sc.pl([[x, y + 5.7], [x, y + 7.2]], C_EQ, o);
  earth(sc, V(x, y, 1), 7.2, o);
  sc.pick(x - 3, y, x + 3, y + 10.2, o);
  sc.txt(tx, y + 2.8, n.tag, FS.el, 'sd-s', an, o);
  n.lines.forEach((l, i) => sc.txt(tx, y + 2.8 + (i + 1) * RP, l, FS.rt, 'sd-s sd-soft', an, o));
  sc.used.add(n.coil ? 'asc' : 'ner');
}
/* An earthing transformer from a point (x, y) on the conductor it earths, out to xe: one circle with
   a zigzag winding, its neutral down to earth or through its resistor, the words on its outer side. */
function zigSym(sc, x, y, xe, e, side = xe > x ? 1 : -1) {
  const o = e.it.id, r = 3, an = side < 0 ? 'end' : 'start', y0 = y;
  if (e.on) {
    // (it keeps to its side of the conductor it earths)
    const room = Math.abs(xe - x) - r - 1.5, m = shiftOf(sc.X, o, e.on, xe, y, x === xe ? [-FAR, 0, FAR, FAR] : side < 0 ? [-FAR, 0, room, FAR] : [-room, 0, FAR, FAR]);
    xe += m[0]; y += m[1];
  }
  const c = [xe, y + 1.6 + r], tx = xe + side * (r + 1);
  sc.used.add('zig');
  sc.pl([[x, y0], [xe, y0], [xe, y + 1.6]], C_COND, o);
  if (x !== xe) sc.dot([x, y0], o);
  sc.circ(c, r, C_EQ, o); winding(sc, c, 1.8, 'zn', o);
  sc.pick(xe - r, y, xe + r, c[1] + r, o);
  sc.txt(tx, c[1] - 0.6, e.tag, FS.el, 'sd-s', an, o);
  e.lines.forEach((l, i) => sc.txt(tx, c[1] - 0.6 + (i + 1) * RP, l, FS.rt, 'sd-s sd-soft', an, o));
  const b = c[1] + r;
  if (e.ner) nerSym(sc, xe, b, e.ner, side);
  else if (e.missing) { sc.pl([[xe, b], [xe, b + 1.5]], C_EQ, o); sc.txt(xe + side, b + 2.4, 'NER missing', FS.el, 'sd-s', an, o); }
  else { sc.pl([[xe, b], [xe, b + 1.5]], C_EQ, o); earth(sc, V(xe, b, 1), 1.5, o); }
  return b + (e.ner ? 10.5 : 4);
}
/* A two-winding transformer (three with a tertiary in its vector group), its terminal `t0` at
   (x, y) and the conductor going on in dir: two circles, winding `w0` (hv or lv) first. The tap
   changer arrow goes across the HV winding, an earthed neutral comes out of the side of a star
   winding, to earth or through its resistor (opt.ner). Gives the far terminal. */
function txSym(sc, x, y, dir, P, w0, o, s = 1, opt = {}) {
  const r = 4.5 * s, c1 = [x, y + dir * r], c2 = [x, y + dir * (r + 6.5 * s)];
  port(sc.X, o, w0, x, y); port(sc.X, o, w0 === 'lv' ? 'hv' : 'lv', x, y + dir * (2 * r + 6.5 * s), true);
  sc.circ(c1, r, C_EQ, o); sc.circ(c2, r, C_EQ, o);
  const vg = vector(P && P.vector);
  if (vg) {
    const near = w0 === 'lv' ? vg.lv : vg.hv, farW = w0 === 'lv' ? vg.hv : vg.lv;
    winding(sc, c1, 1.9 * s, near, o); winding(sc, c2, 1.9 * s, farW, o);
    [[c1, near, w0 === 'lv'], [c2, farW, w0 !== 'lv']].forEach(([c, w, isLv]) => {
      if (!/n$/i.test(w)) return;
      const ex = c[0] - r - 2.4 * s;
      sc.pl([[c[0] - r * 0.8, c[1] - 0.2 * s], [ex, c[1] - 0.2 * s]], C_EQ, o);
      if (isLv && opt.missingNer) {
        sc.txt(ex - 1, c[1], 'NER missing', FS.el, 'sd-s', 'end', o);
      } else if (isLv && opt.ner) {
        nerSym(sc, ex, c[1] - 0.2 * s, opt.ner);
      } else {
        sc.pl([[ex, c[1] - 0.2 * s], [ex, c[1] + 1.2 * s]], C_EQ, o);
        earth(sc, V(ex, c[1], s), 1.2, o);
      }
    });
    if (vg.tv) {
      // A tertiary: a third circle across the other two, its winding and a stub out
      const ct = [x + r * 1.3, (c1[1] + c2[1]) / 2];
      sc.circ(ct, r * 0.8, C_EQ, o); winding(sc, ct, 1.5 * s, vg.tv, o);
      sc.pl([[ct[0] + r * 0.8, ct[1]], [ct[0] + r * 0.8 + 3, ct[1]]], C_EQ, o);
      port(sc.X, o, 'tv', ct[0] + r * 0.8 + 3, ct[1], true);
    }
  }
  if (opt.oltc && P) tapArrow(sc, w0 === 'lv' ? c2 : c1, r, opt.oltc, o);
  return y + dir * (2 * r + 6.5 * s);
}
// The tap changer arrow across the HV winding (an off-circuit tap changer is the arrow with a bar)
function tapArrow(sc, c, r, oltc, o) {
  const a = [c[0] - r * 0.7, c[1] + r * 0.7], b = [c[0] + r * 1.05, c[1] - r * 1.05];
  sc.pl([a, b], C_EQ, o);
  sc.fill([[b[0] + 0.3, b[1] - 0.3], [b[0] - 2.1, b[1] - 0.4], [b[0] - 0.4, b[1] + 2.1]], 'sd-lvl', o);
  if (oltc === 'detc') sc.pl([[a[0] - 0.8, a[1] - 0.8], [a[0] + 0.8, a[1] + 0.8]], C_EQ, o);
}

/* A three-winding transformer: three circles that meet. The winding met first (w0) is at (x, y), the
   one the conductor goes on from in line beyond it, and the third beside them on the right, its
   terminal level with the far one: the HV and MV in line and the LV beside, or the LV met first and
   the MV beside. Neutrals and the tap changer as on two windings (opt.ner, by winding). Gives { y the
   far terminal, far its winding, w the one beside, x its terminal, px where the plate starts }. */
const SIDE3 = 7.5;   // (the winding beside: its terminal, right of the other two)
const IN_LINE = { hv: ['mv', 'lv'], mv: ['hv', 'lv'], lv: ['hv', 'mv'] };
function tx3Sym(sc, x, y, dir, P, w0, o, s = 1, opt = {}) {
  const r = 4.5 * s, [far, w] = IN_LINE[w0], c1 = [x, y + dir * r], c2 = [x, y + dir * (r + 6.5 * s)], c3 = [x + 5.9 * s, y + dir * (r + 3.25 * s)];
  const ye = y + dir * (2 * r + 6.5 * s), xs = c3[0] + 1.6 * s, ner = opt.ner || {};
  port(sc.X, o, w0, x, y); port(sc.X, o, far, x, ye, true); port(sc.X, o, w, xs, ye, true);
  for (const c of [c1, c2, c3]) sc.circ(c, r, C_EQ, o);
  if (P) sc.pl([[xs, c3[1] + dir * Math.sqrt(r * r - 2.56 * s * s)], [xs, ye]], C_COND, o);
  const G = P && groups3(P.vector);
  let px = 13.5;
  if (G) for (const [c, k] of [[c1, w0], [c2, far], [c3, w]]) {
    const beside = c === c3, sd = beside ? 1 : -1, g = G.t[['hv', 'mv', 'lv'].indexOf(k)] || '';
    winding(sc, beside ? [c[0] + 1 * s, c[1]] : c, 1.9 * s, /^a/.test(g) ? 'y' : g, o);
    if (!G[{ hv: 'n', mv: 'mn', lv: 'ln' }[k]]) continue;
    const ex = c[0] + sd * (r + 2.4 * s), yn = c[1] - 0.2 * s;
    sc.pl([[c[0] + sd * r * (beside ? 1 : 0.8), yn], [ex, yn]], C_EQ, o);
    if (ner[k] === 'missing') sc.txt(ex + sd, c[1], 'NER missing', FS.el, 'sd-s', sd < 0 ? 'end' : 'start', o);
    else if (ner[k]) nerSym(sc, ex, yn, ner[k], sd);
    else { sc.pl([[ex, yn], [ex, c[1] + 1.2 * s]], C_EQ, o); earth(sc, V(ex, c[1], s), 1.2, o); }
    if (beside) px = ner[k] ? 32 : 17;
  }
  if (opt.oltc && P) tapArrow(sc, w0 === 'hv' ? c1 : c2, r, opt.oltc, o);
  return { y: ye, far, w, x: xs, px };
}

/* ---- Ratings and tags --------------------------------------------------------------------------
   The ratings the component agents add (Ir, Isc, ratio, cores…) are read when a part has them;
   an older part or design takes a typical figure from its yard (c.Ir, c.Irf, c.Ik, c.tk). */
const pos = v => isFinite(+v) && +v > 0 ? +v : 0;
const tstr = (v, def) => typeof v === 'string' && v.trim() ? v.trim() : def;
const num1 = v => String(Math.round(v * 10) / 10);
export const SA_UR = [[36, 30], [72.5, 60], [123, 96], [145, 120], [170, 138], [245, 198], [300, 240], [362, 288], [420, 336], [550, 444]];
export function figOf(R) {
  const c = R.c || {}, y = R.yard || {}, r = CL_RT(c.Um || y.Um || 145);
  const f = y.fig || {}, pick = k => pos(f[k]) || pos(c[k]) || r[k];
  return { Ir: pick('Ir'), Irf: pick('Irf'), Ik: pick('Ik'), tk: pick('tk') };
}
const kaS = (k, t) => num1(k) + ' kA' + (t ? ' ' + t + ' s' : '');
// Cores of a CT as one line: '2×5P20, 0.5, 0.2S'
function coreLine(s) {
  const l = String(s).split(/\s*,\s*/).filter(Boolean), out = [];
  for (const k of l) { const t = out[out.length - 1]; if (t && t.k === k) t.n++; else out.push({ k, n: 1 }); }
  return out.map(t => (t.n > 1 ? t.n + '×' : '') + t.k).join(', ');
}
export const coresOf = (P, Um) => tstr(P.cores, Um >= 245 ? '5P20, 5P20, 5P20, 0.5, 0.2S' : Um >= 72.5 ? '5P20, 5P20, 0.5, 0.2S' : '5P20, 0.5, 0.2S');
const clip = s => s.length > 34 ? s.slice(0, 33) + '…' : s;
/* The rating lines (after the tag) a bay part carries beside its symbol */
function ratingLines(sc, e) {
  const R = sc.X.S.els[e.id];
  if (!R) return [];
  const P = R.P || {}, f = figOf(R), Um = R.c.Um, kv = R.c.kv;
  switch (e.type) {
    case 'cb': case 'cbdt': return [num1(pos(P.Ir) || f.Irf).replace(/\.0$/, '') + ' A, ' + kaS(pos(P.Isc) || f.Ik)];
    case 'hyb': return [num1(pos(P.Ir) || f.Irf).replace(/\.0$/, '') + ' A, ' + kaS(pos(P.Isc) || f.Ik)].concat(hasCt(P, 'a') || hasCt(P, 'b') ? [P.ratio, coreLine(coresOf(P, Um))] : []);
    case 'ds': return [Math.round(pos(P.Ir) || f.Irf) + ' A'];
    case 'es': return [kaS(pos(P.Ik) || f.Ik, f.tk)];
    case 'ct': { const ir = pos(P.Ir) || f.Irf; return [tstr(P.ratio, ir + '-' + Math.round(ir / 2) + '/1 A'), coreLine(coresOf(P, Um))]; }
    case 'vt': return [tstr(P.ratio, kv + '/√3 : 0.11/√3 : 0.11/√3 kV'), 'Class ' + tstr(P.cls, '0.2/3P')];
    case 'cvt': return [tstr(P.ratio, kv + '/√3 : 0.11/√3 : 0.11/√3 kV'), tstr(P.cls, '0.2/3P') + ', ' + (pos(P.C) || 4400) + ' pF'];
    case 'sa': { const ur = pos(P.Ur) || (SA_UR.find(r => r[0] >= Um) || SA_UR[SA_UR.length - 1])[1]; return ['Ur ' + ur + ' kV, ' + tstr(P.cls, Um <= 72.5 ? 'SL' : 'SM')]; }
    case 'lt': return [Math.round(pos(P.Ir) || f.Irf) + ' A, ' + num1(pos(P.mH) || 0.5) + ' mH'];
  }
  return [];
}
const cableOf = (sc, e) => {
  const R = e && sc.X.S.els[e.id];
  if (!R) return '1 × 1000 mm² Cu XLPE';
  const irf = figOf(R).Irf;
  return tstr(R.P && R.P.cable, '1 × ' + (irf <= 630 ? 300 : irf <= 1000 ? 630 : 1000) + ' mm² Cu XLPE');
};
// A switch standing other than its kind usually does carries N.O. or N.C. after its tag, as on the plan
const tagOf = (sc, bayId, e) => { const tg = stateTag(e), pn = plnName(sc, bayId, e); return (pn ? pn + ' ' : '') + eqTag(sc.X.names, bayId, e.desig || (DEFS[e.type] || {}).desig || '') + (tg ? ' ' + tg : ''); };
/* On a sheet to SNI, each part also carries the name PLN's own diagrams give it, ahead of its tag:
   PMT a breaker (PMT KOPEL on a coupler), PMS REL-1 and PMS REL-2 the busbar disconnectors,
   PMS LINE the line disconnector, PMS TANAH an earthing switch, CT, PT, CVT and LA. */
function plnName(sc, bayId, e) {
  if (!WST || WST.std !== 'sni' || !e) return '';
  const B = (sc.X.S.bays || []).find(b => b.id === bayId), kind = B && B.bay ? B.bay.kind : '';
  const dg = String(e.desig || '').toUpperCase();
  switch (e.type) {
    case 'cb': case 'cbdt': case 'hyb': return kind === 'coupler' ? 'PMT KOPEL' : 'PMT';
    case 'ds': return /^Q1\b/.test(dg) ? 'PMS REL-1' : /^Q2\b/.test(dg) ? 'PMS REL-2' : /^Q9/.test(dg) ? 'PMS LINE' : 'PMS';
    case 'es': return 'PMS TANAH';
    case 'ct': return 'CT';
    case 'vt': return 'PT';
    case 'cvt': return 'CVT';
    case 'sa': return 'LA';
  }
  return '';
}
/* A switch in its normal state (stateOf, the same the plan, the sections and the 3D model draw),
   and its row in the key, open and closed apart. Anything else as it always was. */
const isClosed = e => stateOf(e) === 'closed';
function useOf(e) {
  const t = e.type === 'cbdt' ? 'cb' : e.type, st = stateOf(e);
  if (!st || t === 'hyb') return t;
  return t === 'es' ? (st === 'closed' ? 'esc' : 'es') : (st === 'open' ? t + 'o' : t);
}
/* A station's label: its tag, then its ratings in the small type, down from yc */
function eqLabel(sc, e, bayId, x, yc, anchor, o, dy = 0) {
  const lines = ratingLines(sc, e);
  sc.txt(x, yc + 0.75 + dy, tagOf(sc, bayId, e), FS.el, 'sd-s', anchor, o);
  lines.forEach((l, i) => sc.txt(x, yc + 0.75 + dy + (i + 1) * RP, clip(l), FS.rt, 'sd-s sd-soft', anchor, o));
}
/* A hybrid module's place on the diagram, and drawn there with the symbols and labels the separate
   parts have (sldhybrid.js). way: along the bay, or -1 back along it; flat: along a busbar. */
const partOf = (X, e) => (X.S.els && X.S.els[e.id]) || { P: e.P || {}, c: {}, yard: null };
function hybAt(X, bay, e, way = 1, least) { const R = partOf(X, e); return hybPlan(R.P, e.desig || 'Q0', way * (R.yard ? lineWay(e, bay, R.yard) : 1), least, !!WST && WST.std === 'sni', R.yard && bay ? nearOf(e, bay, R.yard) : 2); }
const hybTag = (sc, bayId) => v => tagOf(sc, bayId, { type: v.k, desig: v.d, P: {} }) + (v.closed ? '' : ' N.O.');
function hybOn(sc, e, bayId, x, y, dir, plan, flat) {
  const R = partOf(sc.X, e), rl = ratingLines(sc, e), pln = q => plnName(sc, bayId, q);
  const D = drawHyb(sc, { V, H, frame, series, shunt, useOf, FS, RP, cores: coresOf(R.P, R.c.Um || 145).split(',').length,
    wide: t => lw(t, FS.el), tag: q => q.type === 'es' ? eqTag(sc.X.names, bayId, q.desig) : tagOf(sc, bayId, q), over: q => q.type === 'es' ? pln(q) : '',
    lines: k => k === 'cb' ? rl.slice(0, 1) : k === 'ct' ? rl.slice(1).map(clip) : [rl[0].split(',')[0]] }, e, x, y, dir, plan, flat, { eq: C_EQ, thin: 'sd-thin sd-l' });
  sc.pick(D.box.x0, D.box.y0, D.box.x1, D.box.y1, e.id);
  for (const q of D.cts) (sc.X.pts[bayId] = sc.X.pts[bayId] || []).push(flat ? { k: 'ct', x: q.x, y: q.y + 1.7, down: true } : { k: 'ct', x: q.x, y: q.y });
}
/* The rating lines of a bay part, for the equipment schedule */
export const ratingTextOf = (S, e) => ratingLines({ X: { S } }, e);
const upper = s => String(s).toUpperCase();

/* ---- Protection and metering: relay boxes with ANSI/IEEE C37.2 device numbers ------------------ */
const DEVS = {
  '21': 'Distance protection (phase and earth)', '67N': 'Directional earth fault', '79': 'Auto-reclose', '25': 'Synchro-check',
  '27/59': 'Under and overvoltage', '87L': 'Line differential', '50/51': 'Instantaneous and time overcurrent', '50N/51N': 'Earth fault overcurrent',
  '50BF': 'Breaker failure', '87T': 'Transformer differential', '64REF': 'Restricted earth fault', '51NS': 'Standby earth fault (neutral earthing resistor)',
  '49': 'Winding temperature', '63': 'Pressure relay (sudden pressure, tap changer)', '63B': 'Buchholz relay', '26': 'Oil temperature', '71': 'Oil level',
  '87P': 'Phase-shifting transformer differential (primary)', '87S': 'Phase-shifting transformer differential (secondary)',
  '90': 'Voltage regulation (AVR)', '87B': 'Busbar differential', '87BC': 'Busbar check zone', '87R': 'Reactor differential', '46': 'Unbalance (capacitor bank)',
  '87G': 'Machine differential', '40': 'Loss of excitation', '24': 'Overexcitation (V/Hz)', '59N': 'Stator earth fault', '38/39': 'Bearing temperature and vibration',
  '59': 'Overvoltage', 'A': 'Ammeter', 'V': 'Voltmeter', 'W': 'Wattmeter', 'var': 'Varmeter', 'Wh': 'Revenue meter, watt-hour (0.2S core)', 'varh': 'Revenue meter, var-hour (0.2S core)',
};
const pillPts = (cx, cy, q) => { const pts = [], a0 = cx - q / 2 + 2.6, a1 = cx + q / 2 - 2.6; for (let t = -90; t <= 90; t += 15) pts.push([a1 + 2.6 * Math.cos(t * Math.PI / 180), cy + 2.6 * Math.sin(t * Math.PI / 180)]); for (let t = 90; t <= 270; t += 15) pts.push([a0 + 2.6 * Math.cos(t * Math.PI / 180), cy + 2.6 * Math.sin(t * Math.PI / 180)]); pts.push(pts[0]); return pts; };
const dw = f => Math.max(5.2, f.length * FS.dev * 0.85 + 2.4);
// The boxes' flow: circles left to right, a new row when the box is full
function flow(box) {
  const rows = [[]]; let w = 0;
  for (const f of box.fns) { const q = dw(f); if (w && w + q > WB - 1) { rows.push([]); w = 0; } rows[rows.length - 1].push([f, q]); w += q + 0.8; }
  box.rows = rows; box.h = 5.6 + rows.length * 6.2 + 0.2;
  return box;
}
const BX = (title, fns, src) => flow({ title, fns, src });
/* The boxes of a bay, by what it does. kv is the nominal voltage, hv true from 66 kV up. */
function bayBoxes(sc, B, y) {
  const kv = y.kv, hv = kv >= 66, ehv = kv >= 220, f = toAir(sc.X.S, B.bay.feeds) ? null : B.bay.feeds, out = [];
  const end = B.ends[0] || {}, cable = end.endType === 'cable', line = end.endType === 'line';
  if (B.kind === 'spare') return out;
  const meter = fns => out.push(BX('METERING', fns, 'ctvt'));
  const rev = () => out.push(BX('REVENUE METER 0.2S', ['Wh', 'varh'], 'ctvt'));
  // (a phase-shifting transformer: IEEE C37.245's two differentials, both sides at one voltage)
  if (f && twoEnded((sc.X.S.items[f.item] || { item: {} }).item.type)) {
    const src = f.w === 'hv' || !sc.X.S.bays.some(r => r.bay.feeds && r.bay.feeds.item === f.item && r.bay.feeds.w === 'hv');
    out.push(BX('TRANSFORMER PROTECTION', src ? ['87P', '87S', '50/51', '50N/51N'] : ['87P', '50/51', '50N/51N'], 'ct'), BX('BREAKER FAIL', ['50BF'], 'ct'));
    if (!src) out.push(BX('SYNCHRO-CHECK', ['25'], 'vt'));
    meter(['A', 'V', 'W', 'var']);
    return out;
  }
  // (a synchronous condenser's voltage regulator is its exciter's, and it may have no transformer)
  const con = f && sc.X.S.items[f.item];
  if (con && con.item.type === 'syncon') {
    out.push(con.out.unit ? BX('TRANSFORMER PROTECTION', ['87T', '64REF', '50/51', '50N/51N'], 'ct') : BX('FEEDER PROTECTION', ['50/51', '50N/51N'], 'ct'), BX('BREAKER FAIL', ['50BF'], 'ct'));
    meter(['A', 'V', 'W', 'var']); if (hv) rev();
    // (its own devices under the bay's, fed from the plant itself)
    if (con.out.unit) out.push(BX('TRANSFORMER MOUNTED', ['63', '63B', '26', '71', '49'], 'own'));
    out.push(BX('MACHINE PROTECTION', ['87G', '40', '24', '59N', '25', '38/39'], 'own'));
  } else if (f && f.w === 'hv') {
    const tx = sc.X.S.items[f.item], hasOltc = !tx || (tx.P.oltc || 'oltc') === 'oltc';
    const fns = ['87T', '64REF', '50/51', '50N/51N']; if (hasOltc) fns.push('90');
    // (a STATCOM's own functions stand here, its coupling transformer having a fixed ratio)
    if (tx && tx.item.type === 'statcom') out.push(BX('STATCOM PROTECTION', (statTx(tx.P) ? ['87T', '64REF'] : []).concat('50/51', '50N/51N', '59', '46'), 'ct'), BX('BREAKER FAIL', ['50BF'], 'ct'));
    else out.push(BX('TRANSFORMER PROTECTION', fns, 'ct'), BX('BREAKER FAIL', ['50BF'], 'ct'));
    meter(['A', 'W', 'var']); if (hv) rev();
  } else if (f && isLow(f.w)) {
    const fns = ['50/51', '50N/51N', '27/59']; if (sc.X.nerOf.has(f.item + (f.w === 'mv' ? ':mn' : ''))) fns.push('51NS');
    out.push(BX('INCOMER PROTECTION', fns, 'ctvt'), BX('SYNCHRO-CHECK', ['25'], 'vt'));
    meter(['A', 'V', 'W', 'var']);
  } else if (B.kind === 'coupler' || (B.kind === 'inline') || (!end.endType && B.A.byp.length)) {
    out.push(BX('COUPLER PROTECTION', ['50/51', '50N/51N', '25'], 'ctvt'));
    meter(['A']);
  } else if (ehv) {
    out.push(BX('MAIN 1', cable ? ['87L', '21', '67N', '25'] : ['21', '67N', '79', '25', '27/59'], 'ctvt'));
    out.push(BX('MAIN 2', cable ? ['87L', '21'] : ['87L', '21', '67N'], 'ct'));
    out.push(BX('BREAKER FAIL', ['50BF'], 'ct')); meter(['A', 'V', 'W', 'var']); rev();
  } else if (hv) {
    out.push(BX(cable ? 'FEEDER PROTECTION' : 'LINE PROTECTION', cable ? ['87L', '21', '67N', '25', '27/59'] : ['21', '67N', '79', '25', '27/59'], 'ctvt'));
    out.push(BX('BREAKER FAIL', ['50BF'], 'ct')); meter(['A', 'V', 'W', 'var']); rev();
  } else {
    out.push(BX('FEEDER PROTECTION', line ? ['50/51', '50N/51N', '79'] : ['50/51', '50N/51N'], 'ct'));
    meter(['A', 'W', 'var']);
  }
  return out;
}
const boxesH = bs => bs.reduce((s, b) => s + b.h + 2.5, 0);
// A box with its top-left corner at (x, yt); the point its feed enters is left, level with the title
function drawBox(sc, x, yt, box, o) {
  const w = WB + 2, h = box.h;
  sc.pl([[x, yt], [x + w, yt], [x + w, yt + h], [x, yt + h], [x, yt]], 'sd-st sd-l', o);
  sc.pick(x, yt, x + w, yt + h, o);
  sc.txt(x + 1.2, yt + 2.5, box.title, FS.dev, 'sd-s sd-soft', 'start', o);
  box.rows.forEach((row, i) => {
    let cx = x + 1.2;
    for (const [f, q] of row) {
      const cy = yt + 5.6 + i * 6.2 + 0.3 ;
      if (q <= 5.6) sc.circ([cx + q / 2, cy], 2.6, C_EQ, o);
      else {
        // A long number sits in a pill, the circle stretched
        const pts = [], a0 = cx + 2.6, a1 = cx + q - 2.6;
        for (let t = -90; t <= 90; t += 15) pts.push([a1 + 2.6 * Math.cos(t * Math.PI / 180), cy + 2.6 * Math.sin(t * Math.PI / 180)]);
        for (let t = 90; t <= 270; t += 15) pts.push([a0 + 2.6 * Math.cos(t * Math.PI / 180), cy + 2.6 * Math.sin(t * Math.PI / 180)]);
        pts.push(pts[0]); sc.pl(pts, C_EQ, o);
      }
      sc.txt(cx + q / 2, yt + 5.6 + i * 6.2 + 0.3  + 0.6, f, FS.dev, 'sd-s', 'middle', o);
      sc.used.add('p:' + f); sc.used.add('prot'); cx += q + 0.8;
    }
  });
  return [x, yt + 1.6];
}
// The column of boxes beside a bay, from y0 along dir, fed by dashed leaders from the bay's CT and VT
function drawProt(sc, bayId, x, y0, dir, boxes, o, px = PX, beyond = false) {
  if (!boxes.length) return;
  const pts = sc.X.pts[bayId] || [], ct = pts.find(p => p.k === 'ct'), vt = pts.find(p => p.k === 'vt');
  let cur = y0 + dir * 2, i = 0;
  const bx = beyond ? x - (WB + 2) / 2 : x + px;
  for (const b of boxes) {
    const yt = dir > 0 ? cur : cur - b.h;
    let [ix, iy] = drawBox(sc, bx, yt, b, o);
    if (beyond) ix = bx + WB + 2;
    const feeds = b.src === 'ct' ? [ct] : b.src === 'vt' ? [vt] : b.src === 'own' ? [] : [ct, vt];
    feeds.forEach((p, j) => {
      if (!p) return;
      const xt = x + px - 8 + ((i * 2 + j) % 7) * 1.1, ya = p.y - (p.k === 'ct' ? 1.7 : 0);
      sc.pl([[p.x + (p.k === 'ct' ? 0.9 : 1.2), ya], [xt, ya], [xt, iy + j * 2.4], [ix, iy + j * 2.4]], 'sd-thin sd-l', o, true);
      sc.dot([ix, iy + j * 2.4], o);
    });
    cur += dir * (b.h + 2.5); i++;
  }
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
      if (e.bus) { if (!core.length && !isHyb(lead[lead.length - 1])) lead.push(e); else far = e; }   // (a hybrid module is a run of its own)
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
// (way: along the bay, or -1 back along it, a circuit past the first busbar. Between two parts a
// conductor of the designer's own, or an open gap where the bay's was taken out: sldjoin.js linkOf)
function stations(X, bay, els, junction, way = 1) {
  const st = [];
  let endType = null, endEl = null, last = null;
  for (const e of els) {
    const role = roleOf(e);
    if (last) {
      const l = linkOf(X, bay, { o: last.id, t: sidesOf(X.S, last.id, way)[1] }, { o: e.id, t: sidesOf(X.S, e.id, way)[0] });
      if (l) st.push(l === 'cut' ? { k: 'cut', len: 5 } : { k: 'wire', id: l, len: 5 });
    }
    last = e;
    if (role === 'end') { endType = e.type === 'cse' ? 'cable' : 'line'; endEl = e; }
    else if (role === 'shunt') st.push({ e, k: 'shunt', len: SHUNT });
    else st.push({ e, k: 'series', len: isHyb(e) ? hybAt(X, bay, e, way).len : SLEN[e.type] || 6 });
    if (junction.has(e.id) && role !== 'end') st.push({ k: 'node', id: e.id, len: 4 });
  }
  return { st, endType, endEl, last };
}
// From the busbar to a bay's first station: its busbar disconnectors, or the room a join takes
const legOf = B => B.A && (B.A.lead.length || B.loose) ? LEG : B.A && B.A.tied ? 5 : 0;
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
  WST = Object.assign({}, styleOf(d), { case: 'mixed' });
  SYM = WST.std === 'asme' ? 'ieee' : 'iec';
  // What every drawing routine reads: the design, its tags, the protection switch, and the points
  // a bay's CTs and VTs sit at (for the secondary leaders)
  sc.X = { S, d, names: designations(d), prot: !!(d.draw && d.draw.prot), pts: {}, nerOf: S.nerOf || new Map(), hit: { st: {}, ends: [], terms: [], moves: [] }, ports: new Map(), wires: liveWires(d), inline: new Set(), feeds: new Set(),
    moved: new Map(d.items.filter(i => i.sldAt).map(i => [i.id, i.sldAt])) };
  for (const y of d.yards) for (const b of y.bays) for (const f of feedsOf(b)) if (f.by) sc.X.feeds.add(f.by);
  if (d.items.some(i => i.type === 'gab')) throughGantries(sc.X, d);
  const bare = y => (sc.X.thru && !y.yard.buses.length ? 0 : 1);   // (what stands outdoors by a GIS's bushings is drawn over it)
  const yards = S.yards.filter(y => !(sc.X.thru && !bare(y) && !y.yard.bays.length && (y.yard.free || []).every(b => sc.X.thru.has(b.id)))).sort((a, b) => (b.yard.kv || 0) - (a.yard.kv || 0) || bare(a) - bare(b));
  sc.X.order = yards.map(q => q.yard);
  const bands = yards.map((yi, i) => planBand(sc, S, yi, i === 0 || !yards.slice(0, i).some(bare)));
  const allB = bands.flatMap(b => b.bays);

  /* The ends of bays, and what each one does: a free end (arrow and name), a closed one (a
     coupler), a transformer below it, an item drawn on it, or an arrow to an item drawn
     elsewhere. */
  const ends = [];
  for (const band of bands) for (const B of band.bays) for (const E of B.ends) { E.band = band; E.B = B; E.d = d; E.S = S; ends.push(E); }
  const feedEnd = (B, f) => B.ends.find(E => E.feeds === f) || B.ends.find(E => E.feeds) || null;
  const txPlan = new Map(), onTx = new Set([...((S.etOf && S.etOf.values()) || [])].map(i => i.id));
  for (const it of d.items) {
    const R = S.items[it.id];
    // (an earthing transformer on a winding is drawn with that transformer)
    if (!R || !PLANT.includes(it.type) || (it.type === 'zig' && onTx.has(it.id))) continue;
    const hv = [], lv = [];
    for (const B of allB) for (const f of feedsOf(B.bay)) if (f.item === it.id) { const E = feedEnd(B, f); if (E) { E.fw = f.w; (isLow(f.w) && (isTx(it.type) || twoEnded(it.type)) ? lv : hv).push(E); } }
    const p = { it, R, hv, lv, zone: null, lvEnd: null, owner: null };
    if (twoEnded(it.type) && planBoth(bands, p)) { txPlan.set(it.id, p); continue; }
    // (a bay in line at a busbar's end meets its transformer from its tip, whichever way it runs)
    if (isTx(it.type) && hv.length && (hv[0].dir > 0 || hv[0].B.h)) {
      p.zone = hv[0]; hv[0].mode = 'zone';
      const k = bands.indexOf(hv[0].band);
      // (one winding may feed several incomers, or be fed by several bays: all joined to it)
      p.lvEnds = lv.filter(E => bands.indexOf(E.band) > k && (E.dir < 0 || E.B.h) && !E.mode);
      // (a three-winding one's MV goes on down, its LV beside it; one whose switchyard is not the next
      // band down goes round those between: far)
      if (it.type === 'tx3') {
        const run = w => { const l = p.lvEnds.filter(E => E.fw === w), ends = l.filter(E => E.band === l[0].band); return { w, ends, far: ends.length > 0 && bands.indexOf(ends[0].band) > k + 1 }; };
        p.mid = run('mv'); p.side = run('lv');
        for (const q of [p.mid, p.side]) { for (const E of q.ends) { E.mode = 'lvzone'; E.tx = p; } if (q.far) q.ends[0].band.farIn = (q.ends[0].band.farIn || 0) + 1; }
        p.lvEnds = p.mid.ends;
      } else p.lvEnds = p.lvEnds.filter(E => E.band === p.lvEnds[0].band);
      for (const E of p.lvEnds) { E.mode = 'lvzone'; E.tx = p; }
      p.lvEnd = p.lvEnds[0] || null;
      p.hvMore = hv.filter(E => E !== p.zone && E.band === p.zone.band && E.dir > 0 && !E.B.h && !E.mode);
      for (const E of p.hvMore) E.mode = 'zone';
    } else if (hv.length || lv.length) {
      p.owner = hv[0] || lv[0]; p.owner.mode = 'decor';
    }
    for (const E of hv.concat(lv)) if (!E.mode) { E.mode = 'to'; }
    for (const E of hv.concat(lv)) E.tx = E.tx || p;
    txPlan.set(it.id, p);
  }
  for (const E of ends) {
    const t = E.last && (E.endEl ? 't' : sidesOf(S, E.last.id, E.tap && E.tap.side === 'A' ? -1 : 1)[1]);
    // (joined on by hand from its end: no line or cable goes off the site there, unless it is one)
    if (!E.mode) E.mode = E.closed ? 'closed' : E.last && wired(sc.X, E.last.id, t) && (!E.endEl || E.endEl.type === 'cse' || E.B.bay.kind !== 'line') ? 'join' : 'free';
    // (a line that comes in over arresters or a VT on its way to gas-to-air bushings: its gantry keeps its arrow)
    if (sc.X.thru && E.mode === 'join' && isFree(E.B.bay) && E.endEl && E.endEl.type === 'gantry') E.mode = 'free';
    E.link = E.feeds && E.last ? linkOf(sc.X, E.B.bay, { o: E.last.id, t }, { o: E.feeds.item, t: E.feeds.w }) : null;
  }
  for (const E of ends) { E.X = sc.X; E.extra = endLen(E) + awayOf(E); }

  // Each band's reach above its first busbar and below its last
  for (const band of bands) extents(band, sc);

  // Stack the bands: a transformer zone under a band whose bays feed transformers
  let y = 0;
  bands.forEach(band => {
    band.oy = y + band.up + 4 + (band.farIn ? 1.5 + band.farIn * 2.6 : 0);
    band.bottom = band.oy + band.rows[band.rows.length - 1].y + band.down;
    const txs = [...txPlan.values()].filter(p => p.zone && p.zone.band === band);
    band.zoneTop = band.bottom + 3;
    band.txs = txs;
    // (each run across has a lane of its own, a three-winding unit's two after each other)
    band.lanes = txs.flatMap(p => [p.lvEnd ? [p, 'lv'] : null, p.side && p.side.ends.length ? [p, 'side'] : null].filter(Boolean));
    const routes = band.lanes.length;
    // (one the reader moved down, or its resistor, takes the runs under all of them down with it)
    // (and the first run stands clear of the resistors' words, which end lower than the transformers)
    const hang = band.lanes.some(([p, k]) => k !== 'back' && (sc.X.nerOf.has(p.it.id) || sc.X.nerOf.has(p.it.id + ':mn')));
    band.sink = Math.max(0, ...txs.map(p => sunk(sc.X, S, p))) + (hang ? 3 : 0);
    const stubs = band.stubs = txs.some(p => (!p.lvEnd && !p.back) || (p.side && !p.side.ends.length));
    for (const p of txs) if (p.back) { band.lanes.push([p, 'back']); band.low = stubs ? 14 : 4; }
    band.zoneH = txs.length ? 3 + 15.5 + Math.max(stubs ? 3 + 7 + 2 * LINE + 2 : 0, 6 + routes * 2.6, band.low ? band.low + 2 + band.lanes.length * 2.6 : 0, txs.some(p => p.side && S.etOf && S.etOf.has(p.it.id)) ? 24 + routes * 2.6 : 0) + 4 + band.sink : 14;
    y = band.zoneTop + band.zoneH - 3;
  });
  // Line the bands up across: each lower band under the transformers that feed it
  bands.forEach((band, i) => {
    if (!i) { band.ox = 0; return; }
    const pairs = [...txPlan.values()].filter(p => p.lvEnd && p.lvEnd.band === band && p.zone);
    const beside = pairs.length ? [] : [...txPlan.values()].filter(p => p.zone && p.side && p.side.ends.length && p.side.ends[0].band === band);
    if (pairs.length || beside.length) {
      const dx = pairs.map(p => (p.zone.band.ox + p.zone.xRel) - p.lvEnd.xRel).concat(beside.map(p => p.zone.band.ox + p.zone.xRel - p.side.ends[0].xRel));
      band.ox = dx.reduce((a, b) => a + b, 0) / dx.length;
    } else band.ox = bands[0].ox;
  });

  for (const band of bands) { jogs(sc.X, band); drawBand(sc, band); }
  const far = [];
  for (const band of bands) for (const p of band.txs) drawZoneTx(sc, band, p, d, S, far);
  for (const q of far.reverse()) drawFar(sc, q);

  // Equipment that no bay connects to: what is joined by hand under what it is joined to, then the rest
  const segs = bands.flatMap(b => (b.segs || []).filter(q => q.bus).map(q => ({ bus: q.bus.id, x0: q.x0, x1: q.x1, y: q.yr, at: u => alongRow(b, startOf(S, q.bus.id) + u, q) })));
  const alone = [...txPlan.values()].filter(p => !p.hv.length && !p.lv.length), tied = p => ['hv', 'mv', 'lv', 'tv'].some(t => wired(sc.X, p.it.id, t));
  let yl = (bands.length ? bands[bands.length - 1].zoneTop + bands[bands.length - 1].zoneH : 0) + 6;
  const row = yl0 => (p, x0, by) => {
    const [dx, dy] = shiftOf(sc.X, p.it.id, by, x0, yl0 + 5, [-FAR, -FAR, FAR, FAR]), x = x0 + dx, yl = yl0 + dy;
    if (p.it.type === 'gab') sc.X.hit.terms.push({ item: p.it.id, w: 'hv', x, y: yl + 19, dir: 1 });   // (its gas end: what a panel feeds)
    else if (!wired(sc.X, p.it.id, 'hv')) sc.X.hit.terms.push({ item: p.it.id, w: 'hv', x, y: yl + 3, dir: -1 });
    port(sc.X, p.it.id, 'hv', x, yl + 3, true);
    sc.pl([[x, yl + 3], [x, yl + 5]], C_COND, p.it.id);
    drawItem(sc, p, x, yl + 5, 1, isTx(p.it.type) || twoEnded(p.it.type) ? 'hv' : null, d, S, true);
  };
  const joined = alone.filter(tied).map(p => {
    const xs = sc.X.wires.flatMap(w => [[w.a, w.b], [w.b, w.a]]).filter(([e]) => e.o === p.it.id).map(([, q]) => {
      const g = segs.find(v => v.bus === q.o), t = q.o && sc.X.ports.get(q.o + '.' + (q.t === 'end' ? 't' : q.t));
      return g ? g.at(q.u || 0) : t ? t.x : null;
    }).filter(v => v != null);
    return { p, x: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0 };
  }).sort((a, b) => a.x - b.x);
  let xl = -Infinity;
  for (const q of joined) { xl = Math.max(q.x, xl + 40); row(yl)(q.p, xl, 'joined'); if (q.p.it.type === 'tx3') xl += 20; }
  if (joined.length) yl += 36;
  const loose = alone.filter(p => !tied(p));
  if (loose.length) {
    sc.txt(0, yl, 'Not connected to a bay', FS.sub, 'sd-s sd-soft', 'start');
    let x = 6, r = -Infinity;
    for (const p of loose) {
      const room = plantRoom(sc, S, null, p.it) || [6, 28];
      x = Math.max(x, r + room[0]); r = x + room[1];
      row(yl)(p, x, '');
    }
  }
  drawJoins(sc, {
    segs, cls: C_COND, cable: 'sd-cable sd-l', textBox: p => boxOf(p),
    words: { tag: w => w.desig || 'C', to: e => offName(d, e) },
  });

  if (!bands.length && !loose.length) sc.txt(0, 0, 'Add a switchyard to draw its SLD.', FS.bay, 'sd-s sd-soft', 'middle');

  if (sc.X.prot) protLegend(sc);
  const bb = bboxOf(sc.prims);
  return { prims: sc.prims, x0: bb.x0, y0: bb.y0, W: Math.max(10, bb.x1 - bb.x0), H: Math.max(10, bb.y1 - bb.y0), legend: [...sc.used], hit: hitOf(sc, bands, ends) };
}

// Where along its yard a busbar starts (a conductor's place on it is measured from there)
const startOf = (S, id) => ((S.buses && S.buses[id]) || {}).u0 || 0;
// The place along a yard's busbars (u, m) a place on the diagram stands for: alongRow, the other way
function rowAlong(band, x) {
  const gr = band.yi.gr || colGrid(band.y), at = Object.keys(band.colX).map(Number).sort((a, b) => a - b).map(k => [gr.mid(k), band.ox + (band.colX[k][0] + band.colX[k][1]) / 2]);
  if (!at.length) return 0;
  for (let i = 1; i < at.length; i++) if (x < at[i][1]) {
    const [a, b] = [at[i - 1], at[i]];
    return a[0] + Math.max(0, (x - a[1]) / (b[1] - a[1] || 1)) * (b[0] - a[0]);
  }
  return at.at(-1)[0];
}
// Where a place along a yard's busbars (u, m) comes on the diagram, between the columns either side
function alongRow(band, u, seg) {
  const gr = band.yi.gr || colGrid(band.y), at = Object.keys(band.colX).map(Number).sort((a, b) => a - b).map(k => [gr.mid(k), band.ox + (band.colX[k][0] + band.colX[k][1]) / 2]);
  let x = at.length ? at[0][1] : (seg.x0 + seg.x1) / 2;
  for (let i = 0; i < at.length; i++) {
    if (u < at[i][0]) break;
    const n = at[i + 1];
    x = n ? at[i][1] + Math.min(1, (u - at[i][0]) / (n[0] - at[i][0] || 1)) * (n[1] - at[i][1]) : at[i][1];
  }
  return Math.min(Math.max(x, seg.x0 + 2), seg.x1 - 2);
}
// What the end of a conductor is on when the diagram does not draw it (a tower, a building); '' for a loose one
function offName(d, e) {
  const it = e && e.o && d.items.find(i => i.id === e.o);
  return it ? (it.desig || (DEFS[it.type] || {}).desig || '') + (/^[cl]\d$/.test(e.t) ? ' circuit ' + e.t[1] : '') : '';
}

/* Where things are on the diagram, in its own units, for editing it (app.js, ui/stage.js): each
   band's busbars and bays, the stations along each bay (st), the free end of each bay that a wire
   can start from (ends), each winding of a transformer or other plant that nothing feeds yet
   (terms), and every point a conductor can be joined to (ports, and joins: the busbars). The
   diagram is drawn from the design; these say what a point on it stands for. */
function hitOf(sc, bands, ends) {
  const H = sc.X.hit;
  H.bands = bands.map(b => ({
    yard: b.y.id, ox: b.ox, x0: b.ox, x1: b.ox + b.width, top: b.oy - b.up - 4, bottom: b.zoneTop + b.zoneH - 3,
    rows: b.rows.map(r => ({ y: b.oy + r.y, buses: r.buses.map(u => u.id) })),
    bays: b.bays.map(B => Object.assign({ id: B.bay.id, col: isFree(B.bay) ? null : B.col, x: b.ox + B.x, dir: B.dir || 1, kind: B.kind, L: B.L, R: B.R }, B.h ? { h: B.h, y: B.ay } : {})),
    // (each busbar's run, and how far a bay in line at either end of it reaches past it)
    segs: (b.segs || []).filter(q => q.bus).map(q => ({ bus: q.bus.id, row: q.row, x0: q.x0, x1: q.x1, y: q.yr, hl: q.hl || 0, hr: q.hr || 0 })),
  }));
  H.ends = ends.filter(E => E.x != null && !E.spare).map(E => ({ bay: E.B.bay.id, x: E.x, y: E.yEnd, dir: E.dir, mode: E.mode, item: E.tx ? E.tx.it.id : null, tap: E.kind === 'tap', side: E.tap ? E.tap.side : null, open: !!E.open,
    o: E.last ? E.last.id : null, t: E.last ? (E.endEl ? 't' : sidesOf(sc.X.S, E.last.id, E.tap && E.tap.side === 'A' ? -1 : 1)[1]) : null }));
  H.ports = [...sc.X.ports.values()];
  for (const m of H.moves) if (m.inline != null) m.inline -= m.x;   // (as a move from its place)
  H.joins = bands.flatMap(b => (b.segs || []).filter(q => q.bus).map(q => ({ bus: q.bus.id, x0: q.x0, x1: q.x1, y: q.yr, u: x => rowAlong(b, x) - startOf(sc.X.S, q.bus.id) })));
  return H;
}

/* The device numbers the drawing uses, as a key under it */
function protLegend(sc) {
  const fns = Object.keys(DEVS).filter(f => sc.used.has('p:' + f));
  if (!fns.length) return;
  const bb = bboxOf(sc.prims), cols = Math.max(1, Math.min(4, Math.floor((bb.x1 - bb.x0) / 120)));
  const per = Math.ceil(fns.length / cols), cw = (bb.x1 - bb.x0) / cols, y0 = bb.y1 + 10;
  sc.txt(bb.x0, y0, 'PROTECTION AND METERING, DEVICE NUMBERS (ANSI/IEEE C37.2; INDICATING INSTRUMENTS IEC 60617)', FS.bay, 'sd-sb', 'start');
  fns.forEach((f, i) => {
    const cx = bb.x0 + Math.floor(i / per) * cw, cy = y0 + 6 + (i % per) * 6.2, q = dw(f);
    if (q <= 5.6) sc.circ([cx + 3, cy], 2.6, C_EQ);
    else { const pts = []; for (let t = -90; t <= 90; t += 15) pts.push([cx + q + 2.6 * Math.cos(t * Math.PI / 180) - 2.6, cy + 2.6 * Math.sin(t * Math.PI / 180)]); for (let t = 90; t <= 270; t += 15) pts.push([cx + 2.6 + 2.6 * Math.cos(t * Math.PI / 180), cy + 2.6 * Math.sin(t * Math.PI / 180)]); pts.push(pts[0]); sc.pl(pts, C_EQ); }
    sc.txt(cx + Math.max(q, 5.2) / 2 + (q <= 5.6 ? 0.5 : 0), cy + 0.6, f, FS.dev, 'sd-s', 'middle');
    sc.txt(cx + Math.max(q, 6) + 3.5, cy + 0.7, DEVS[f], FS.rt, 'sd-s', 'start');
  });
}

/* Whether a bay may leave its busbar either way on the diagram, the reader turning it up or down
   (bay.sldDir): a line, a cable, a future bay, or one to a reactor, a capacitor bank or an
   auxiliary transformer. A bay to a transformer's HV side goes down to it and an incomer from its
   LV side comes up from it; a coupler goes down to its other busbar, a bus section lies in its
   busbar and a breaker-and-a-half diameter runs from one busbar to the other. fedType: the type
   of what the bay feeds, if anything. */
export function turnable(y, bay, fedType) {
  if (!y || !bay || isDiam(y) || bay.inline || bay.kind === 'coupler') return false;
  const f = bay.feeds;
  if (!f) return bay.kind !== 'tx';
  return f.w === 'hv' && !!fedType && !isTx(fedType) && !twoEnded(fedType);
}

/* A gantry on its own that takes a line on to gas-to-air bushings is part of that line, as a line
   bay's own gantry is: the line's arrow stands for the two of them, and the conductor between. */
function throughGantries(X, d) {
  const gab = new Set(d.items.filter(i => i.type === 'gab').map(i => i.id)), of = new Map();
  X.thru = new Set();
  for (const y of d.yards) for (const b of y.free || []) if (b.eq.every(e => e.type === 'gantry' || e.type === 'pi')) for (const e of b.eq) of.set(e.id, b.id);
  X.wires = X.wires.filter(w => {
    const e = [[w.a, w.b], [w.b, w.a]].find(([p, q]) => p && q && gab.has(p.o) && p.t === 'hv' && of.has(q.o));
    if (e) X.thru.add(of.get(e[1].o));
    return !e;
  });
  // (a gantry joined to something else as well is drawn)
  for (const w of X.wires) for (const e of [w.a, w.b]) if (e && of.has(e.o)) X.thru.delete(of.get(e.o));
}
// A panel's circuit that leaves in gas to its bushings outside, and goes on as an overhead line
const toAir = (S, f) => !!(f && S.items && S.items[f.item] && S.items[f.item].item.type === 'gab');

/* ---- One band: rows, bays, columns ---------------------------------------------------------- */
function planBand(sc, S, yi, isTop) {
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
  // (what stands on its own is drawn past the last column)
  const past = Math.max(-1, ...y.bays.map(b => Math.ceil(colOf(y, b)) + (b.inline ? (b.span || 1) - 1 : 0))) + 1;
  band.past = past;
  for (const rec of S.bays.filter(r => r.yardId === y.id && !(sc.X.thru && sc.X.thru.has(r.id)))) {
    const bay = rec.bay, A = analyse(bay);
    // Busbar disconnectors left to right in the order of their busbars, bus 1 first
    A.lead.sort((a, b) => rowOf(a.bus) - rowOf(b.bus) || a.x - b.x);
    const B = { rec, bay, A, kind: 'normal', ends: [], col: isFree(bay) ? past + y.free.indexOf(bay) : colOf(y, bay) };
    // (in line at an end of a single busbar: drawn on from that end, turned; -1 the start, 1 the end)
    B.h = isEnd(bay) && !isIndoor(y) && !isDiam(y) ? bay.end : 0;
    // (turned up or down by the reader, where its kind may go either way)
    const fed = bay.feeds && sc.X.d.items.find(i => i.id === bay.feeds.item);
    B.turn = (bay.sldDir === 1 || bay.sldDir === -1) && turnable(y, bay, fed ? fed.type : null) ? bay.sldDir : 0;
    const leadBus = A.lead.length ? A.lead[0].bus : (bay.bus || firstBus(B.col));
    B.leadBus = leadBus;
    const leadRow = rowOf(leadBus);
    if (!bay.eq.length) B.kind = 'spare';
    else if (A.far && A.lead.length && bay.inline && rowOf(A.far.bus) === leadRow) B.kind = 'inline';
    else if (A.far && A.lead.length && isDiam(y) && rowOf(A.far.bus) !== leadRow) B.kind = 'diam';
    // (a hybrid module on a busbar holds its own disconnector: it stands in the line, the busbar's conductor to its end)
    else if (A.far && isHyb(A.far)) { A.core.push(A.far); A.byp.push({ el: A.far, bus: A.far.bus, from: A.far.id, far: true, plain: true }); }
    else if (A.far) { A.byp.push({ el: A.far, bus: A.far.bus, from: A.core.length ? A.core[A.core.length - 1].id : null, far: true }); }
    if (B.kind === 'normal' && A.lead.length === 1 && isHyb(A.lead[0])) { A.tied = A.lead.pop(); A.core.unshift(A.tied); }
    const junction = new Set(A.byp.map(b => b.from).concat(A.taps.map(t => t.from)));
    if (B.kind === 'inline') {
      B.st = stations(sc.X, bay, [A.lead[0], ...A.core, A.far], new Set()).st;
      for (const q of B.st) if (q.e) q.len = isHyb(q.e) ? hybAt(sc.X, bay, q.e, 1, v => lw(hybTag(sc, bay.id)(v), FS.el) + 2).len : Math.max(q.len, 22, lw(tagOf(sc, bay.id, q.e), FS.el) + 2);
      B.len = lenOf(B.st) + GAP;
    } else if (B.kind === 'diam') {
      // A side with no circuit on it yet keeps its tee point, where one can be drawn on
      const tee = sd => (teeOf(bay.eq, sd) || {}).id, single = tee('A') === tee('B');
      const open = ['A', 'B'].filter(sd => !A.taps.some(t => t.side === sd || single)).map(sd => ({ side: sd, from: tee(sd) })).filter(v => v.from);
      for (const v of open) junction.add(v.from);
      const s = stations(sc.X, bay, [...A.lead, ...A.core, A.far], junction);
      B.st = s.st; B.len = lenOf(s.st) + GAP;
      B.dir = rowOf(A.far.bus) > leadRow ? 1 : -1;
      const names = (/\(([^)]*)\)/.exec(bay.name) || [, ''])[1].split(',').map(t => t.trim()).filter(Boolean);
      if (y.scheme === 'dbrk' && !names.length) names.push(bay.name);
      const tapsAB = A.taps.slice().sort((a, b) => (a.side > b.side ? 1 : -1));
      tapsAB.forEach((t, i) => {
        const ts = stations(sc.X, bay, t.items.concat(t.anchor ? [t.anchor] : []), new Set(), t.side === 'A' ? -1 : 1);
        const nm = tapsAB.length === 2 ? names[i] : names[0];
        B.ends.push({ kind: 'tap', tap: t, dir: t.side === 'A' ? -B.dir : B.dir, st: ts.st, endType: t.anchor ? (t.anchor.type === 'cse' ? 'cable' : 'line') : ts.endType, endEl: t.anchor, last: ts.last, name: nm || (t.side === 'A' ? 'Circuit A' : 'Circuit B') });
      });
      for (const v of open) B.ends.push({ kind: 'tap', tap: { anchor: null, from: v.from, side: v.side, items: [] }, dir: v.side === 'A' ? -B.dir : B.dir, st: [], endType: null, endEl: null, name: '', open: true });
      for (const [f, side] of [[bay.feeds, 'B'], [bay.feedA, 'A']]) if (f) { const E = B.ends.find(e => e.tap.side === side) || (side === 'B' && B.ends[0]); if (E) { E.feeds = f; E.open = false; } }
    } else if (B.kind === 'spare') {
      B.dir = B.h || B.turn || (y.scheme === 'own' ? (bay.side < 0 ? -1 : 1) : isTop ? -1 : 1);
      B.ends.push({ kind: 'main', dir: B.dir, st: [], name: bay.name, spare: true });
    } else {
      /* A bay between two busbars whose circuit leaves by a span from the point between its line
         side disconnector and the far one (a transfer busbar past the bays): the circuit is the
         bay's own end, the far busbar's disconnector a bypass to that point. */
      const inner = A.far && !isHyb(A.far) ? A.core.filter(e => roleOf(e) === 'end') : [], run = A.core.filter(e => !inner.includes(e));
      let own = null;
      if (inner.length === 1 && run.length) { A.core = run; own = { anchor: inner[0], items: [] }; for (const b of A.byp) if (b.from === inner[0].id) b.from = run[run.length - 1].id; junction.add(run[run.length - 1].id); }
      // (or by a span back over the busbars from its last piece, the bay having no other end)
      else if (A.taps.length === 1 && A.core.length && !A.core.some(e => roleOf(e) === 'end') && (A.taps[0].from === A.core[A.core.length - 1].id || roleOf(bay.eq.find(e => e.id === A.taps[0].from) || {}) === 'support') && !(A.far && isHyb(A.far))) own = A.taps.pop();
      const f = bay.feeds;
      B.dir = B.h || B.turn || (f && twoEnded(fed && fed.type) ? wayTo(sc.X, y, f) : f && isLow(f.w) ? -1 : f && !toAir(S, f) ? 1 : bay.kind === 'coupler' ? 1 : y.scheme === 'own' ? (bay.side < 0 ? -1 : 1) : isDiam(y) ? (leadRow === 0 ? -1 : 1) : isTop ? -1 : 1);
      // (tied to no busbar: off them, its first part open or joined by hand)
      B.loose = !A.lead.length && !isIndoor(y) && !(rec.conds || []).some(c => /(^|>)bus:/.test(c.ru || ''));
      const s = stations(sc.X, bay, own ? [...A.core, ...own.items, ...(own.anchor ? [own.anchor] : [])] : A.core, junction);
      B.st = s.st;
      // A coupler closes on its other busbar: nothing goes on past it
      const last = A.core[A.core.length - 1];
      const closed = !own && ((isFree(bay) && !s.endType) || A.byp.some(b => b.far) || (bay.kind === 'coupler' && !s.endType && !f) || (!!last && !s.endType && !f && A.byp.some(b => b.from === last.id)));
      B.ends.push({ kind: 'main', dir: B.dir, st: s.st, endType: s.endType, endEl: s.endEl, last: s.last || A.lead[A.lead.length - 1], name: bay.name, closed, feeds: f && !closed ? f : null });
      if (toAir(S, f)) Object.assign(B.ends[0], { endType: 'line', endEl: null });   // (no cable: its end module is the duct's)
      for (const t of A.taps) {
        const ts = stations(sc.X, bay, t.items.concat(t.anchor ? [t.anchor] : []), new Set(), t.side === 'A' ? -1 : 1);
        B.ends.push({ kind: 'tap', tap: t, dir: B.dir, st: ts.st, endType: t.anchor ? (t.anchor.type === 'cse' ? 'cable' : 'line') : ts.endType, endEl: t.anchor, last: ts.last, name: bay.name + (t.side === 'A' ? ' A' : ' B') });
      }
    }
    // Titles: the bay's tag and name, and the protection and metering it carries
    B.tag = sc.X.names.bays[bay.id] || '';
    B.title = (B.tag + ' ' + upper(bay.name)).trim();
    for (const E of B.ends) E.title = E.kind === 'tap' && B.kind === 'diam' ? upper(E.name) : E.spare ? B.title : (B.tag + ' ' + upper(E.name)).trim();
    B.boxes = !sc.X.prot ? [] : B.kind === 'diam' ? [BX('CIRCUIT PROTECTION', y.kv >= 220 ? ['21', '87L', '67N', '79'] : ['21', '67N', '79', '25'], 'ct'), BX('BREAKER FAIL', ['50BF'], 'ct'), BX('METERING', ['A', 'W', 'var'], 'ctvt')] : bayBoxes(sc, B, y);
    B.protH = boxesH(B.boxes);
    // Room it takes left and right of its centre line
    const legs = B.kind === 'normal' ? A.lead.length || (A.core[0] && isHyb(A.core[0]) && twoBars(A.core[0].P) ? 2 : 0) : 0, spread = legs > 1 ? (legs - 1) * 5 : 0;
    const labR = Math.max(TXTW + 4, bay.feeds && (S.items[bay.feeds.item] || { item: {} }).item.type === 'tx3' ? (sc.X.nerOf.has(bay.feeds.item) ? 76 : 58) : 0, bay.eq.some(e => e.type === 'cvt') ? 58 : 0, spread + 20, A.byp.length ? OFF + 5 * (A.byp.length - 1) + TXTW + 4 : 0, A.taps.length ? OFF + TXTW + 4 : 0);
    // (a name put before the tag, PLN's, takes more: beside each of two busbar legs, and over an
    // earthing switch on the left of the bay)
    const pln = WST && WST.std === 'sni', mod = legs > 1 && !A.lead.length ? hybAt(sc.X, bay, A.core[0]).fork.at.filter(q => q.v.k === 'ds').map(q => hybTag(sc, bay.id)(q.v)) : null,
      legW = legs > 1 && pln ? Math.max(0, ...(mod || A.lead.map(l => tagOf(sc, bay.id, l))).map(t => lw(t, FS.el))) + (mod ? 7 : 5) : 0, esW = pln && bay.eq.some(e => e.type === 'ds' || isHyb(e)) ? lw('PMS TANAH', FS.rt) + 5 : 0;
    B.px = labR + 7;
    // Boxes go in a column past the end of a bay that simply ends; one that runs on to a transformer keeps them beside it
    B.beyond = B.kind === 'normal' && (!bay.feeds || toAir(S, bay.feeds)) && !(B.ends[0] && B.ends[0].closed) && B.boxes.length > 0;
    const pw = B.boxes.length && !B.beyond ? B.px + WB + 5 : 0;
    B.L = B.kind === 'inline' ? B.len / 2 + 4 : B.kind === 'spare' ? 26 : Math.max(legs > 1 ? spread + Math.max(24, legW) : 14, esW);
    B.R = B.kind === 'inline' ? Math.max(B.len / 2 + 4, B.boxes.length * (WB + 4) / 2 + 2) : B.kind === 'spare' ? 26 : B.kind === 'diam' ? Math.max(OFF + TXTW + 4, pw ? OFF + PX + WB + 5 : 0) : Math.max(B.beyond ? labR + 10 : labR, pw, legW ? spread + legW : 0);
    // (a bay on its own is short: its title is the widest thing of it)
    if (isFree(bay)) { const t = lw(B.title, FS.bay, true) / 2 + 3; B.L = Math.max(B.L, t); B.R = Math.max(B.R, t); }
    if (B.kind === 'inline') B.L = Math.max(B.L, B.R);
    if (B.h && B.kind !== 'normal' && B.kind !== 'spare') B.h = 0;
    B.plant = plantRoom(sc, S, bay, fed);
    band.bays.push(B);
  }

  // Columns: the bays above the busbars and those below are packed on their own, each by the
  // room it needs, so one side's gaps do not widen the other, and the transformers at their ends
  // each by the room its own words need, past the last one's
  const cols = new Map();
  for (const B of band.bays) {
    if (B.h) continue;   // (in line at a busbar's end: it takes no column)
    if (!cols.has(B.col)) cols.set(B.col, { up: [], down: [], solo: [] });
    const g = cols.get(B.col);
    if (B.kind === 'inline' || B.kind === 'diam') g.solo.push(B); else (B.dir < 0 ? g.up : g.down).push(B);
  }
  let cu = 0, cd = 0, cur = 0, pu = -Infinity, pd = -Infinity;
  band.colX = {};
  for (const col of [...cols.keys()].sort((a, b) => a - b)) {
    const g = cols.get(col), x0 = Math.min(cu, cd);
    for (const B of g.solo) { const at = Math.max(cu, cd); B.x = at + B.L; cu = cd = at + B.L + B.R; }
    for (const B of g.up) { B.x = Math.max(cu + B.L, pu + (B.plant || [0])[0]); cu = B.x + B.R; if (B.plant) pu = B.x + B.plant[1]; }
    for (const B of g.down) { B.x = Math.max(cd + B.L, pd + (B.plant || [0])[0]); cd = B.x + B.R; if (B.plant) pd = B.x + B.plant[1]; }
    cur = Math.max(cu, cd);
    band.colX[col] = [x0, cur];
  }
  band.width = Math.max(cur, 40);
  // A bay in line at a busbar's end starts where that busbar's columns end, its end a run of
  // stations further on
  for (const B of band.bays) if (B.h) {
    const r = segOf(band, B.bay.bus, B.h);
    B.x = B.h < 0 ? r[0] : r[1];
    const main = B.ends[0], reach = legOf(B) + (main ? lenOf(main.st) : 0);
    for (const E of B.ends) E.xRel = B.x + B.h * reach;
  }
  for (const B of band.bays) if (!B.h) for (const E of B.ends) E.xRel = B.x + (E.kind === 'tap' ? OFF : 0);

  // Rows: a diameter needs its whole length between its two busbars
  const diamLen = Math.max(0, ...band.bays.filter(B => B.kind === 'diam').map(B => Math.max(B.len, B.protH + 10)));
  let ry = 0;
  band.rows.forEach((r, i) => { r.y = ry; ry += diamLen ? diamLen + 6 : ROWGAP; void i; });
  return band;
}

/* The room a bay's transformer takes left and right of the bay's line, its plate, its resistor and its
   earthing transformer in, at the most the sheet letters them; null where the bay has none drawn at
   its end (an incomer's is under the bay on its HV side). No bay: one that stands by itself. */
function plantRoom(sc, S, bay, it) {
  if (!it || !isTx(it.type) || !S.items[it.id]) return null;
  if (bay && isLow(bay.feeds.w) && S.bays.some(r => feedsOf(r.bay).some(f => f.item === it.id && !isLow(f.w)))) return null;
  const q = scene(), P = S.items[it.id].P;
  q.X = Object.assign({}, sc.X, { ports: new Map(), hit: null });
  const pl = txPlate(q, { it, R: S.items[it.id], hv: bay ? [{ B: { bay } }] : [], lv: [] }), opt = { ner: pl.ner, missingNer: it.ner && !pl.ner, oltc: pl.oltc };
  const px = it.type === 'tx3' ? tx3Sym(q, 0, 0, 1, P, 'hv', it.id, 1, opt).px : (txSym(q, 0, 0, 1, P, 'hv', it.id, 1, opt), 6.2);
  plateText(q, px, 2.6, pl.tag, pl.lines, it.id);
  if (pl.et && pl.etW !== 'lv') zigSym(q, 0, 18, -11, pl.et);
  let l = 0, r = 0;
  for (const p of q.prims) {
    if (p.t === 'pk') continue;
    const w = p.t === 'tx' ? lw(p.s, p.size, /sd-sb/.test(p.cls)) : 0, b = p.t !== 'tx' ? bboxOf([p]) : p.anchor === 'end' ? { x0: p.x - w, x1: p.x } : { x0: p.x, x1: p.x + w };
    l = Math.max(l, -b.x0); r = Math.max(r, b.x1);
  }
  return [l + 1.5, r + 1.5];
}

/* Where a busbar of the band runs, from its columns (relative to the band's left): [x0, x1]. A bay
   in line at a busbar's end takes busId's, or the first or last of its row (end -1 or 1). */
function segOf(band, busId, end) {
  const y = band.y, row0 = band.rows[0] ? band.rows[0].buses : [];
  let bus = y.buses.find(u => u.id === busId);
  if (!bus && row0.length) bus = row0.slice().sort((a, b) => end < 0 ? (a.from ?? -1e9) - (b.from ?? -1e9) : (b.to ?? 1e9) - (a.to ?? 1e9))[0];
  const keys = Object.keys(band.colX).map(Number).filter(k => k < band.past);
  if (!bus || (bus.from == null && bus.to == null) || !keys.length) {
    const xs = keys.flatMap(k => band.colX[k]);
    return xs.length ? [Math.min(...xs), Math.max(...xs)] : [0, band.width];
  }
  const cs = keys.filter(k => (bus.from == null || k >= bus.from - 0.5) && (bus.to == null || k <= bus.to + 0.5));
  const xs = cs.flatMap(k => band.colX[k]);
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : [0, band.width];
}

// How far an end reaches past its last station
function endLen(E) {
  const names = E.title ? wrapName(E.title, 30, FS.bay).length : 1;
  if (E.spare) return 16 + 2 + names * LINE;
  if (E.open && E.mode === 'free') return 5;
  if (E.mode === 'zone') return (panelCable(E.S, E) ? 8.5 : 0) + 7;
  if (E.mode === 'lvzone') return (panelCable(E.S, E) ? 8.5 : 0) + 5;
  if (E.mode === 'closed') return 4 + LINE;
  if (E.mode === 'join') return (E.endType === 'cable' ? 3.4 : 0) + 4 + names * LINE;
  if (E.mode === 'to') return 7 + 2 + 2 * LINE;
  if (E.mode === 'decor' && E.tx.it.type === 'gab') return 14 + (wired(E.X, E.tx.it.id, 'hv') ? 4 : 7) + 2 + names * LINE;
  if (E.mode === 'decor') {
    const t = E.tx && (twoEnded(E.tx.it.type) ? 'tx' : E.tx.it.type);
    if (t === 'hfilter') return (panelCable(E.S, E) ? 8.5 : 0) + 4 + filterSym(null, 0, 0, 1, E.tx.R.P) + 2 + (E.d.draw && E.d.draw.prot ? 14 : 0);
    if (t === 'statcom') return (panelCable(E.S, E) ? 8.5 : 0) + 4 + statLen(statTx(E.tx.R.P));
    return (panelCable(E.S, E) ? 8.5 : 0) + 4 + (isTx(t) ? 15.5 + 3 + 7 + 2 * LINE + 2 : t === 'aux' ? 8.5 + 3 + 7 + 2 * LINE : t === 'zig' ? 20 : t === 'reactor' ? 12 : t === 'syncon' ? syncHeight(E.tx.R.P) : 8);
  }
  return (E.endType === 'cable' ? 11.5 : 7) + 2 + names * LINE;
}
// A switchboard panel's cable leaving for the transformer it feeds
// (and a bay's own to the far side of a phase-shifting transformer)
function panelCable(S, E) {
  const R = E.endType === 'cable' && E.endEl && S && S.els && S.els[E.endEl.id];
  return !!(R && (R.indoor || (E.tx && twoEnded(E.tx.it.type))));
}
function extents(band, sc) {
  const rows = band.rows, last = rows[rows.length - 1].y;
  let up = 6, down = 6;
  band.hx = { l: 0, r: 0 };
  for (const B of band.bays) {
    if (B.h) {
      // (turned: its labels above the busbar, its earthing switches below, as far as they reach)
      const bb = drawTurned(sc, band, B, 0, 0, true);
      up = Math.max(up, -bb.y0); down = Math.max(down, bb.y1);
      if (B.h < 0) band.hx.l = Math.max(band.hx.l, -bb.x0); else band.hx.r = Math.max(band.hx.r, bb.x1);
      continue;
    }
    if (B.kind === 'inline') { down = Math.max(down, 20 + (B.boxes.length ? 4 + Math.max(...B.boxes.map(b => b.h)) : 0)); continue; }
    if (B.kind === 'diam') {
      for (const E of B.ends) { const r = lenOf(E.st) + 6 + E.extra; if (E.dir < 0) up = Math.max(up, r); else down = Math.max(down, r); }
      continue;
    }
    const legs = legOf(B);
    const main = B.ends[0];
    const reach = B.beyond ? legs + (main ? lenOf(main.st) + main.extra : 0) + GAP + B.protH + 3 : Math.max(legs + (main ? lenOf(main.st) + main.extra : 0) + GAP, B.protH ? B.protH + 6 : 0);
    if (B.dir < 0) up = Math.max(up, reach); else down = Math.max(down, reach);
    // A tapped circuit beside the bay
    for (const E of B.ends.slice(1)) { const r = legs + lenOf(B.st) + lenOf(E.st) + E.extra; if (E.dir < 0) up = Math.max(up, r); else down = Math.max(down, r); }
    void last;
  }
  band.up = up; band.down = down;
}

// (a switchboard's busbars are rated as its line-up works them out, indoor.js)
const busRating = yi => { const f = yi.c || {}, r = CL_RT(yi.yard.Um || f.Um || 145), p = k => pos((yi.yard.fig || {})[k]) || pos(f[k]) || r[k]; return Math.round(yi.indoor ? yi.indoor.Ibus : p('Ir')) + ' A, ' + num1(p('Ik')) + ' kA ' + p('tk') + ' s'; };

/* ---- Drawing a band ------------------------------------------------------------------------ */
function drawBand(sc, band) {
  const rows = band.rows, Y = i => band.oy + rows[i].y, y = band.y;
  const yTop = Y(0), yBot = Y(rows.length - 1);
  const conn = {};
  const at = (busId, x, exact) => { (conn[busId] = conn[busId] || { pts: [], exL: null, exR: null }).pts.push(x); if (exact === 'L') conn[busId].exR = x; if (exact === 'R') conn[busId].exL = x; };
  for (const B of band.bays) {
    if (B.h) continue;   // (drawn on from its busbar's end, once the busbars are laid: below)
    const x = band.ox + B.x;
    if (B.kind === 'inline') drawInline(sc, band, B, x, Y, at);
    else if (B.kind === 'diam') drawDiam(sc, band, B, x, Y, at);
    else drawNormal(sc, band, B, x, Y, yTop, yBot, at);
  }
  // Busbars
  sc.used.add('bus');
  let left = Infinity, room = Infinity;
  const segs = [];
  rows.forEach((r, i) => {
    const yr = Y(i);
    const inRow = r.buses.slice();
    for (const bus of inRow) {
      const c = conn[bus.id] || { pts: [], exL: null, exR: null };
      let x0, x1;
      if (bus.from != null || bus.to != null) {
        const cs = Object.keys(band.colX).map(Number).filter(k => (bus.from == null || k >= bus.from - 0.5) && (bus.to == null || k <= bus.to + 0.5));   // (k off the whole: a bay at the busbar's end)
        const xs = cs.flatMap(k => band.colX[k]).map(v => v + band.ox);
        x0 = Math.min(...xs, ...c.pts.map(v => v - 6)); x1 = Math.max(...xs, ...c.pts.map(v => v + 6));
      } else { x0 = Math.min(band.ox, ...c.pts.map(v => v - 6)); x1 = Math.max(band.ox + band.width, ...c.pts.map(v => v + 6)); }
      if (!isFinite(x0)) { x0 = band.ox; x1 = band.ox + band.width; }
      if (c.exL != null) x0 = c.exL;
      if (c.exR != null) x1 = c.exR;
      segs.push({ bus, x0, x1, yr, row: i });
    }
    if (!inRow.length && !(sc.X.thru && (y.free || []).length)) segs.push({ bus: null, x0: band.ox, x1: band.ox + band.width, yr, row: i });
  });
  // Bays in line at a busbar's end: the busbar runs to where each starts, and on into it
  for (const B of band.bays) if (B.h) {
    const row0 = segs.filter(q => q.row === 0 && q.bus);
    const sg = segs.find(q => q.bus && q.bus.id === B.bay.bus) || (B.h < 0 ? row0.sort((a, b) => a.x0 - b.x0)[0] : row0.sort((a, b) => b.x1 - a.x1)[0]) || segs[0];
    if (!sg) continue;
    const ax = band.ox + B.x;
    if (B.h < 0) sg.x0 = ax; else sg.x1 = ax;
    B.ay = sg.yr;
    const bb = drawTurned(sc, band, B, ax, sg.yr, false);
    if (B.h < 0) sg.hl = Math.max(sg.hl || 0, -bb.x0); else sg.hr = Math.max(sg.hr || 0, bb.x1);
  }
  band.segs = segs;
  for (const s of segs) {
    const o = s.bus ? s.bus.id : y.id;
    sc.pick(s.x0, s.yr - 1.4, s.x1, s.yr + 1.4, o);
    sc.pl([[s.x0, s.yr], [s.x1, s.yr]], C_BUS, o);
  }
  // Busbar names: the first section of a row on its left, the others on their right
  rows.forEach((r, i) => {
    const rs = segs.filter(s => s.row === i && s.bus).sort((a, b) => a.x0 - b.x0);
    rs.forEach((s, j) => {
      const nm = (/kV/i.test(s.bus.name) ? '' : kvs(y.kv) + ' ') + upper(s.bus.name), rt = busRating(band.yi);
      // (past a bay in line at that end of it)
      const xl = s.x0 - (s.hl ? s.hl + 2 : 0) - 2, xr = s.x1 + (s.hr ? s.hr + 2 : 0) + 2;
      if (j === 0) {
        sc.txt(xl, s.yr - 0.2, nm, FS.bus, 'sd-sbus', 'end', s.bus.id); sc.txt(xl, s.yr + 2.6, rt, FS.rt, 'sd-s sd-soft', 'end', s.bus.id);
        left = Math.min(left, xl - tw(nm, FS.bus), xl - tw(rt, FS.rt));
        room = Math.min(room, xl - lw(nm, FS.bus, true), xl - lw(rt, FS.rt));
      } else { sc.txt(xr, s.yr - 0.2, nm, FS.bus, 'sd-sbus', 'start', s.bus.id); sc.txt(xr, s.yr + 2.6, rt, FS.rt, 'sd-s sd-soft', 'start', s.bus.id); }
    });
    if (!rs.length) left = Math.min(left, band.ox);
  });
  // Busbar differential: a zone for each busbar section (its circle off the busbar's right end,
  // above the first row and below the others), and a check zone where busbars run in parallel
  if (sc.X.prot) {
    let n = 0;
    for (const s of segs) {
      if (!s.bus) continue;
      n++;
      const sg = s.row === 0 && rows.length > 1 ? -1 : 1, cy = s.yr + sg * 10.6;
      sc.pl([[s.x1, s.yr], [s.x1, cy - sg * 2.6]], 'sd-thin sd-l', s.bus.id, true);
      sc.circ([s.x1, cy], 2.6, C_EQ, s.bus.id);
      sc.txt(s.x1, cy + 0.6, '87B', FS.dev, 'sd-s', 'middle', s.bus.id);
      sc.txt(s.x1 + 4, cy + 0.6, 'BUS ZONE ' + n, FS.rt, 'sd-s', 'start', s.bus.id);
      sc.used.add('p:87B');
    }
    if (rows.length > 1) {
      const s0 = segs.find(q => q.bus && q.row === 0) || segs[0], cy = s0.yr - 10.6;
      sc.pl([[s0.x0, s0.yr], [s0.x0, cy + 2.6]], 'sd-thin sd-l', y.id, true);
      sc.pl(pillPts(s0.x0, cy, dw('87BC')), C_EQ, y.id);
      sc.txt(s0.x0, cy + 0.6, '87BC', FS.dev, 'sd-s', 'middle', y.id);
      sc.txt(s0.x0 - 6, cy + 0.6, 'CHECK ZONE', FS.rt, 'sd-s', 'end', y.id);
      sc.used.add('p:87BC');
    }
  }
  // The yard: its name and arrangement, left of its busbars and clear of the first one's name
  const xt = Math.min(Math.min(left, ...segs.map(s => s.x0 - (s.hl || 0))) - 14, room - 4);
  const yt = rows.length > 1 ? (yTop + yBot) / 2 - 1.2 : yTop - 0.6;
  const sub = [sc.X.thru && !y.buses.length ? '' : SCHEMES[y.scheme] || '', 'Um ' + y.Um + ' kV', 'LIWV ' + y.LI + ' kV'].filter(Boolean).join(', ');
  sc.txt(xt, yt, y.name, FS.yard, 'sd-sb', 'end', y.id);
  sc.txt(xt, yt + 3.6, sub, FS.sub, 'sd-s sd-soft', 'end', y.id);
  if (isIndoor(y)) {
    // A switchboard: its panels inside one enclosure, dashed, cut by the cables that leave it
    // Down to the last part held in a panel (its cable terminations), the equipment beyond stays out
    const els = sc.X.S.els || {}, mine = s => s.e && els[s.e.id] && els[s.e.id].yard && els[s.e.id].yard.id === y.id;
    const inner = B => {
      const m = B.ends && B.ends[0], st = m ? m.st : [];
      let k = st.length; while (k > 0 && !mine(st[k - 1])) k--;
      const cab = m && m.endType === 'cable' && m.endEl && m.mode !== 'to' ? 3.9 : 1;
      return legOf(B) + lenOf(st.slice(0, k)) + (k === st.length ? cab : 1);
    };
    const up = Math.max(6, ...band.bays.filter(B => B.kind !== 'inline' && B.dir < 0).map(inner));
    const down = Math.max(6, ...band.bays.filter(B => B.kind !== 'inline' && B.dir > 0).map(inner), band.bays.some(B => B.kind === 'inline') ? 12 : 0);
    const xs = band.bays.map(B => band.ox + B.x);
    const x0 = Math.min(...segs.map(s => s.x0), ...xs) - 1, x1 = Math.max(...segs.map(s => s.x1), ...xs.map(v => v + 30));
    const y0 = yTop - up - 6, y1 = yBot + down;
    sc.pl([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], 'sd-thin sd-l', y.id, true);
    sc.txt(x1 - 1.5, y0 + 3, upper(GEAR[gearOf(y)].label) + ', ' + (gearOf(y) === 'gis' && y.Um > 40.5 ? 'IEC 62271-203' : GEAR[gearOf(y)].std), FS.rt, 'sd-s sd-soft', 'end', y.id);
  }
}

// The parts of a station row, along a bay at x from y0 in dir. Gives where it ends and the nodes
// a return leg or a tapped circuit starts from.
// (open: the first part is not joined to what comes before it)
function drawStations(sc, x, y0, dir, st, o, way = 1, open = false, legs = null) {
  let y = y0;
  const nodes = {};
  const seg = (a, b) => { if (Math.abs(b - a) > 1e-6) sc.pl([[x, a], [x, b]], C_COND, o); };
  for (const s of st) {
    // (a hybrid module with a bushing to each of two busbars: its two legs run on to them)
    const mod = s.e && isHyb(s.e) ? hybAt(sc.X, sc.X.S.els[s.e.id] ? sc.X.S.els[s.e.id].bay : null, s.e, way) : null, F = mod && mod.way > 0 ? mod.fork : null;
    if (F) for (const k of ['a', 'c']) port(sc.X, s.e.id, k, x + F[k], y + dir * GAP, (open && s === st[0]) || (k === 'c' && !legs));
    if (F && s === st[0] && legs) for (const k of legs) sc.pl([[x + F[k], y], [x + F[k], y + dir * GAP]], C_COND, o);
    else if (!open || s !== st[0]) { seg(y, y + dir * GAP); if (F) sc.pl([[x, y + dir * GAP], [x + F.a, y + dir * GAP]], C_COND, o); }
    y += dir * GAP;
    const ya = y, yb = y + dir * s.len, yc = (ya + yb) / 2;
    if (F && !(legs && legs.includes('c'))) openEnd(sc, x + F.c, ya, -dir, o, wired(sc.X, s.e.id, 'c'));
    if (open && s === st[0] && s.e) openEnd(sc, x, ya, -dir, o, wired(sc.X, s.e.id, sidesOf(sc.X.S, s.e.id, way)[0]));
    if (s.k === 'cut') { openEnd(sc, x, ya, dir, o); openEnd(sc, x, yb, -dir, o); }
    else if (s.k === 'wire') handLink(sc, x, ya, yb, s.id);
    else if (s.k === 'series') {
      const e = s.e, oe = e.id, [near, far] = sidesOf(sc.X.S, oe, way);
      if (!F) port(sc.X, oe, near, x, ya, open && s === st[0]); port(sc.X, oe, far, x, yb, s === st[st.length - 1]);
      sc.X.hit.st[oe] = { bay: o, x, y0: ya, y1: yb, dir };
      if (isHyb(e)) { hybOn(sc, e, o, x, ya, dir, mod, false); y = yb; continue; }
      sc.pick(x - 3, ya, x + 3, yb, oe);
      series(sc, e.type, V(x, yc), oe, e.type === 'ct' ? coresOf(sc.X.S.els[e.id] ? sc.X.S.els[e.id].P : {}, (sc.X.S.els[e.id] || { c: {} }).c.Um).split(',').length : 0, isClosed(e));
      sc.used.add(useOf(e));
      withdrawable(sc, e, V(x, yc));
      eqLabel(sc, e, o, x + 3.8, yc, 'start', oe);
      if (e.type === 'ct') (sc.X.pts[o] = sc.X.pts[o] || []).push({ k: 'ct', x, y: yc });
      if (e.type === 'ds') esOf(sc, e, x, yc, dir, -1, o);
    } else if (s.k === 'shunt') {
      seg(ya, yb);
      const a = Math.min(ya, yb) + 1, e = s.e, oe = e.id;
      port(sc.X, oe, 't', x, a);
      sc.X.hit.st[oe] = { bay: o, x, y0: ya, y1: yb, dir };
      sc.pick(x + 3.5, a, x + 8.5, a + 10.5, oe);
      sc.pl([[x, a], [x + 6, a]], C_COND, o);
      sc.dot([x, a], o);
      shunt(sc, e.type, V(x + 6, a), oe, isClosed(e));
      sc.used.add(useOf(e));
      const lx = x + (e.type === 'cvt' ? 18 : 8.6);
      eqLabel(sc, e, o, lx, a, 'start', oe, e.type === 'vt' || e.type === 'cvt' ? 3.2 : 4.4);
      if (e.type === 'vt' || e.type === 'cvt') (sc.X.pts[o] = sc.X.pts[o] || []).push({ k: 'vt', cvt: e.type === 'cvt', x: x + 6 + (e.type === 'cvt' ? 9.2 : 0), y: a + (e.type === 'cvt' ? 0.6 : 2.2) });
    } else if (s.k === 'node') { seg(ya, yb); nodes[s.id] = [x, yc]; }
    y = yb;
  }
  return { y, nodes };
}
// An end left open at y, going on in dir (nothing where a join comes in)
function openEnd(sc, x, y, dir, o, joined = false) { if (!joined) sc.circ([x, y + dir * 0.7], 0.7, C_COND, o); }
// A conductor of the designer's own in line in a bay, with its tag
function handLink(sc, x, ya, yb, id) {
  const w = sc.X.wires.find(v => v.id === id);
  sc.pl([[x, ya], [x, yb]], w && w.P && w.P.kind === 'cable' ? 'sd-cable sd-l' : C_COND, id);
  sc.pick(x - 1.5, ya, x + 1.5, yb, id);
  sc.txt(x + 1.5, (ya + yb) / 2 + 0.7, (w && w.desig) || 'C', FS.rt, 'sd-s', 'start', id);
}
// A line drawn on from a bay's end: by the bay's own conductor, one of the designer's (its tag beside
// it), or with a gap in it where the bay's was taken out
function onLine(sc, pts, E, o) {
  const id = E.link && E.link !== 'cut' ? E.link : null;
  if (E.link === 'cut') {
    const [a, b] = pts, m = (a[1] + b[1]) / 2, s = Math.sign(b[1] - a[1]) || 1;
    sc.pl([a, [a[0], m - s * 1.8]], C_COND, o); openEnd(sc, a[0], m - s * 1.8, s, o);
    openEnd(sc, a[0], m + s * 1.8, -s, o); sc.pl([[a[0], m + s * 1.8], b, ...pts.slice(2)], C_COND, o);
    return;
  }
  sc.pl(pts, C_COND, id || o);
  if (!id) return;
  const w = sc.X.wires.find(v => v.id === id), a = pts[0], s = Math.sign(pts[1][1] - a[1]) || 1;
  for (let i = 1; i < pts.length; i++) sc.pick(Math.min(pts[i - 1][0], pts[i][0]) - 1.2, Math.min(pts[i - 1][1], pts[i][1]) - 1.2, Math.max(pts[i - 1][0], pts[i][0]) + 1.2, Math.max(pts[i - 1][1], pts[i][1]) + 1.2, id);
  sc.txt(a[0] - 1.5, a[1] + (s > 0 ? 3 : -1.4), (w && w.desig) || 'C', FS.rt, 'sd-s', 'end', id);
}
// A disconnector's own earthing switch, on its busbar side (a), line side (b) or both
function esOf(sc, e, x, yc, dir, side, bayId) {
  const P = sc.X.S?.els?.[e.id]?.P || e.P;
  const es = P && P.variant !== 'pg' && P.es;
  if (!es || es === 'none') return;
  const inner = yc - dir * 4.2, outer = yc + dir * 4.2;
  const pts = es === 'a' ? [inner] : es === 'b' ? [outer] : [inner, outer];
  for (const ye of pts) {
    sc.pl([[x, ye], [x + side * 2, ye]], C_EQ, e.id);
    sc.dot([x, ye], e.id);
    const closed = P[ye === inner ? 'earthA' : 'earthB'] === 'closed';
    shunt(sc, 'es', frame(x + side * 2, ye, side, 0), e.id, closed);
    sc.used.add(closed ? 'esc' : 'es');
    // Its own tag: Q8 on a line side, Q51 on a busbar side
    const t = eqTag(sc.X.names, bayId, ye === inner ? 'Q51' : (e.desig === 'Q9' ? 'Q8' : 'Q52'));
    sc.txt(x + side * 2, ye + dir * 0 - 1.6, t, FS.rt, 'sd-s', side < 0 ? 'end' : 'start', e.id);
    // (PLN's name over it on a sheet to SNI, so the label grows no wider)
    if (WST && WST.std === 'sni') sc.txt(x + side * 2, ye - 1.6 - RP, 'PMS TANAH', FS.rt, 'sd-s', side < 0 ? 'end' : 'start', e.id);
  }
}

// The side of a return leg's disconnector its busbar is on, as the bay's conductors are laid out
function busSide(B, bp) {
  for (const c of B.rec.conds || []) { const [p, q] = String(c.ru || '').split('>'); if (p === 'bus:' + bp.bus && q && q.split('.')[0] === bp.el.id) return q.split('.')[1]; }
  return null;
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
    nameAt(sc, B.ends[0].title, x, ye, dir, o);
    return;
  }
  let yN, legs = null;
  const nodes = {};
  if (A.lead.length) {
    yN = yOuter + dir * LEG;
    const n = A.lead.length, yS = yOuter + dir * LEG / 2;
    A.lead.forEach((e, i) => {
      const off = n === 1 ? 0 : (i - (n - 1) / 2) * 10, xi = x + off;
      const yb = Y(rowOf(e.bus));
      sc.X.hit.st[e.id] = { bay: o, x: xi, y0: yS - dir * 4.5, y1: yS + dir * 4.5, dir, lead: true };
      sc.pick(xi - 3, yS - 4.5, xi + 3, yS + 4.5, e.id);
      const [near, far] = sidesOf(sc.X.S, e.id), ya = yS - dir * 4.5, yz = yS + dir * 4.5, next = A.core[0];
      const up = linkOf(sc.X, B.bay, { o: e.bus, t: 'u' }, { o: e.id, t: near }), on = next ? linkOf(sc.X, B.bay, { o: e.id, t: far }, { o: next.id, t: sidesOf(sc.X.S, next.id)[0] }) : null;
      port(sc.X, e.id, near, xi, ya, up === 'cut'); port(sc.X, e.id, far, xi, yz, on === 'cut');
      if (up === 'cut') openEnd(sc, xi, ya, -dir, o, wired(sc.X, e.id, near));
      else { if (up) handLink(sc, xi, yb, ya, up); else sc.pl([[xi, yb], [xi, ya]], C_COND, o); sc.dot([xi, yb], up || o); at(e.bus, xi); }
      series(sc, e.type, V(xi, yS), e.id, 0, isClosed(e));
      sc.used.add(useOf(e));
      withdrawable(sc, e, V(xi, yS));
      if (on === 'cut') openEnd(sc, xi, yz, dir, o, wired(sc.X, e.id, far));
      else if (on) handLink(sc, xi, yz, yN, on);
      else sc.pl([[xi, yz], [xi, yN]], C_COND, o);
      const right = off >= 0;
      eqLabel(sc, e, o, right ? xi + 3.8 : xi - 3.8, yS, right ? 'start' : 'end', e.id, 0);
      if (e.type === 'ds') esOf(sc, e, xi, yS, dir, right && n > 1 ? 1 : -1, o);
      nodes[e.id] = [x, yN];
    });
    if (n > 1) {
      const xs = A.lead.map((e, i) => x + (i - (n - 1) / 2) * 10);
      sc.pl([[Math.min(...xs), yN], [Math.max(...xs), yN]], C_COND, o);
      sc.dot([x, yN], o);
    }
  } else if (A.tied && !B.loose) {
    const yb = Y(rowOf(B.leadBus)), up = linkOf(sc.X, B.bay, { o: A.tied.bus, t: 'u' }, { o: A.tied.id, t: sidesOf(sc.X.S, A.tied.id)[0] });
    yN = yOuter + dir * 5;
    const F = hybAt(sc.X, B.bay, A.tied, 1).fork, far = F && busBehind(A.tied, B.bay, band.y);
    if (F) {
      legs = far ? ['a', 'c'] : ['a'];
      for (const [bus, k] of [[A.tied.bus, 'a'], ...(far ? [[far.id, 'c']] : [])]) {
        const xi = x + F[k], y0 = Y(rowOf(bus)), on = linkOf(sc.X, B.bay, { o: bus, t: 'u' }, { o: A.tied.id, t: k });
        if (on === 'cut') openEnd(sc, xi, yN, -dir, o, wired(sc.X, A.tied.id, k));
        else { if (on) handLink(sc, xi, y0, yN, on); else sc.pl([[xi, y0], [xi, yN]], C_COND, o); sc.dot([xi, y0], on || o); at(bus, xi); }
      }
    } else if (up && up !== 'cut') handLink(sc, x, yb, yN, up); else sc.pl([[x, yb], [x, yN]], C_COND, o);
    if (!F) { sc.dot([x, yb], o); at(B.leadBus, x); }
  } else {
    yN = B.loose ? yOuter + dir * LEG : Y(rowOf(B.leadBus));
    if (!B.loose) { sc.dot([x, yN], o); at(B.leadBus, x); }
  }
  const main = B.ends[0];
  const lenAll = lenOf(main.st);
  sc.pick(x - 8, yN, x + 9, yN + dir * (lenAll + 2), o);
  const res = drawStations(sc, x, yN, dir, main.st, o, 1, B.loose, legs);
  Object.assign(nodes, res.nodes);
  // Return legs: a coupler's other busbar, a transfer bypass
  A.byp.forEach((bp, i) => {
    const pt = nodes[bp.from] || [x, res.y];
    const xb = x + OFF + i * 5, yb = Y(rowOf(bp.bus));
    if (bp.plain) { sc.pl([pt, [xb, pt[1]], [xb, yb]], C_COND, o); sc.dot(pt, o); sc.dot([xb, yb], o); at(bp.bus, xb); return; }
    const sg = Math.sign(yb - pt[1]) || 1;
    const yS0 = yOuter + dir * LEG / 2;
    const yS = (yS0 - pt[1]) * (yS0 - yb) < 0 && Math.abs(yS0 - pt[1]) > 6 ? yS0 : (pt[1] + yb) / 2;
    const ts = sidesOf(sc.X.S, bp.el.id), toBus = busSide(B, bp) || ts[1], back = ts[0] === toBus ? ts[1] : ts[0], src = B.bay.eq.find(q => q.id === bp.from);
    const up = linkOf(sc.X, B.bay, { o: bp.bus, t: 'u' }, { o: bp.el.id, t: toBus }), on = src ? linkOf(sc.X, B.bay, { o: src.id, t: sidesOf(sc.X.S, src.id)[1] }, { o: bp.el.id, t: back }) : null;
    port(sc.X, bp.el.id, back, xb, yS - sg * 4.5, on === 'cut'); port(sc.X, bp.el.id, toBus, xb, yS + sg * 4.5, up === 'cut');
    if (on === 'cut') openEnd(sc, xb, yS - sg * 4.5, -sg, o, wired(sc.X, bp.el.id, back));
    else {
      sc.pl([pt, [xb, pt[1]], [xb, yS - sg * 4.5]], C_COND, on || o);
      if (on) sc.txt((x + xb) / 2, pt[1] - 1.2, (sc.X.wires.find(v => v.id === on) || {}).desig || 'C', FS.rt, 'sd-s', 'middle', on);
    }
    sc.pick(xb - 3, yS - 4.5, xb + 3, yS + 4.5, bp.el.id);
    series(sc, bp.el.type, V(xb, yS), bp.el.id, 0, isClosed(bp.el));
    sc.used.add(useOf(bp.el));
    eqLabel(sc, bp.el, o, xb + 3.8, yS, 'start', bp.el.id);
    if (on !== 'cut') sc.dot(pt, on || o);
    if (up === 'cut') openEnd(sc, xb, yS + sg * 4.5, sg, o, wired(sc.X, bp.el.id, toBus));
    else { if (up) handLink(sc, xb, yS + sg * 4.5, yb, up); else sc.pl([[xb, yS + sg * 4.5], [xb, yb]], C_COND, o); sc.dot([xb, yb], up || o); at(bp.bus, xb); }
  });
  if (main.closed) {
    const xm = x + OFF / 2;
    const ls = wrapName(main.title, 30, FS.bay);
    ls.forEach((l, i) => sc.txt(xm, dir > 0 ? res.y + 5.5 + i * LINE : res.y - 3 - (ls.length - 1 - i) * LINE, l, FS.bay, 'sd-sb', 'middle', o));
  } else endAt(sc, main, x, res.y, o);
  if (sc.X.prot) drawProt(sc, o, x, B.beyond ? res.y + dir * (main.extra + 1) : yOuter, dir, B.boxes, o, B.px, B.beyond);
  // Circuits teed off the bay (rare outside a diameter): beside it, on the right
  for (const E of B.ends.slice(1)) {
    const pt = nodes[E.tap.from] || [x, res.y], xt = x + OFF;
    sc.pl([pt, [xt, pt[1]]], C_COND, o); sc.dot(pt, o);
    const r = drawStations(sc, xt, pt[1], E.dir, E.st, o, E.tap.side === 'A' ? -1 : 1);
    endAt(sc, E, xt, r.y, o);
  }
}

/* A bay in line at a busbar's end (B.h: -1 its start, 1 its end), from the busbar's end (ax, ay):
   drawn as a bay across a busbar is, and turned a quarter turn about that point with its labels,
   so it runs straight on from the busbar, rightwards from its end, leftwards from its start, its
   labels reading up from it. What it says about where its stations and ends are on the diagram
   (hit, E.x, E.yEnd, its CT and VT points) is turned with it. Its protection and metering boxes
   stay upright, hung below it (protTurned). dry: measured only. Gives its extent about (ax, ay). */
function drawTurned(sc, band, B, ax, ay, dry) {
  const sub = scene(), o = B.bay.id;
  sub.used = dry ? new Set() : sc.used;
  sub.X = Object.assign({}, sc.X, dry ? { hit: { st: {}, ends: [], terms: [], moves: [] }, pts: {} } : {}, { prot: false, ports: new Map(), turned: true });
  const had = new Set(Object.keys(sub.X.hit.st)), t0 = sub.X.hit.terms.length, m0 = sub.X.hit.moves.length, p0 = (sub.X.pts[o] || []).length;
  const keep = B.ends.map(E => [E.x, E.yEnd, E.o]);
  drawNormal(sub, band, B, 0, () => 0, 0, 0, () => {});
  // (u across the bay, v along it) to the diagram: v along the busbar, u up from it
  const T = (u, v) => [ax + v, ay - u];
  const pts = (sub.X.pts[o] || []).slice(p0);
  for (const q of pts) { const r = T(q.x, q.y); q.x = r[0]; q.y = r[1]; q.h = true; }
  const out = sub.prims.map(p => {
    if (p.t === 'pl' || p.t === 'pg') return Object.assign({}, p, { pts: p.pts.map(q => T(q[0], q[1])) });
    if (p.t === 'c') return Object.assign({}, p, { c: T(p.c[0], p.c[1]) });
    if (p.t === 'tx') { const q = T(p.x, p.y); return Object.assign({}, p, { x: q[0], y: q[1], rot: -90 }); }
    if (p.t === 'pk') { const a = T(p.x0, p.y0), b = T(p.x1, p.y1); return Object.assign({}, p, { x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]) }); }
    return p;
  });
  if (dry) B.ends.forEach((E, i) => { [E.x, E.yEnd, E.o] = keep[i]; });
  else {
    for (const p of out) sc.prims.push(p);
    for (const [id, st] of Object.entries(sc.X.hit.st)) if (!had.has(id)) {
      const a = T(st.x, st.y0), b = T(st.x, st.y1);
      sc.X.hit.st[id] = Object.assign({ bay: st.bay, h: true, y: a[1], x0: a[0], x1: b[0], dir: st.dir }, st.lead ? { lead: true } : {});
    }
    for (const q of sub.X.ports.values()) { const r = T(q.x, q.y); port(sc.X, q.o, q.t, r[0], r[1], q.loose); }
    for (const t of sc.X.hit.terms.slice(t0)) { const q = T(t.x, t.y); t.x = q[0]; t.y = q[1]; t.h = true; }
    for (const m of sc.X.hit.moves.slice(m0)) { const q = T(m.x, m.y); m.x = q[0]; m.y = q[1]; }
    for (const E of B.ends) if (E.x != null && E.yEnd != null) { const q = T(E.x, E.yEnd); E.x = q[0]; E.yEnd = q[1]; }
  }
  let bb = bboxOf(out.filter(p => p.t !== 'pk'));
  if (sc.X.prot && B.boxes.length) {
    const ps = scene();
    ps.used = sub.used; ps.X = sub.X;
    protTurned(ps, B, ay, bb.y1, pts);
    if (!dry) for (const p of ps.prims) sc.prims.push(p);
    const pb = bboxOf(ps.prims.filter(p => p.t !== 'pk'));
    bb = { x0: Math.min(bb.x0, pb.x0), x1: Math.max(bb.x1, pb.x1), y0: Math.min(bb.y0, pb.y0), y1: Math.max(bb.y1, pb.y1) };
  }
  return { x0: bb.x0 - ax, x1: bb.x1 - ax, y0: bb.y0 - ay, y1: bb.y1 - ay };
}
/* A turned bay's protection and metering boxes: upright, in a column below it past the last of its
   CTs and VTs (on the side its end is), clear of all it draws below its line (down to yLow), each
   fed by a dashed lead from its CT (from under the rings, where its secondaries come out) or its
   VT (from under its first ring; a capacitor VT's from under its electromagnetic unit, between
   its divider and its earth), down to a lane of its own, along to the column and in at the box's
   left side, level with its title, as a bay's boxes are fed. Leads from one transformer share its
   drop. The first box's leads take the lanes nearest it, so the leads nest and do not cross. */
function protTurned(sc, B, ay, yLow, pts) {
  const o = B.bay.id, s = B.h, ct = pts.find(p => p.k === 'ct'), vt = pts.find(p => p.k === 'vt');
  const leads = [];
  B.boxes.forEach((b, i) => (b.src === 'ct' ? [ct] : b.src === 'vt' ? [vt] : [ct, vt]).forEach((p, j) => { if (p) leads.push({ i, j, p }); }));
  const xs = [ct, vt].filter(Boolean).map(p => p.x);
  if (!xs.length) xs.push(B.ends[0] && B.ends[0].x != null ? B.ends[0].x : 0);
  const n = leads.length, w = WB + 2;
  // (right of them, the leads' lanes between; left of them, round the column's far side)
  const x0 = s > 0 ? Math.max(...xs) + 4 + n * 1.1 : Math.min(...xs) - 3 - w;
  const lane0 = yLow + 2;
  let yt = lane0 + n * 1.1 + 2;
  const tops = B.boxes.map(b => { const t = yt; drawBox(sc, x0, t, b, o); yt += b.h + 2.5; return t; });
  leads.forEach((L, k) => {
    const { p, i, j } = L;
    const sx = p.k === 'ct' ? p.x : p.x + (p.cvt ? 5 : 1), sy = p.k === 'ct' ? ay + 1.7 : p.y + (p.cvt ? 6.2 : 1.7);
    const yk = lane0 + (s > 0 ? k : n - 1 - k) * 1.1, xk = x0 - 1.5 - k * 1.1, iy = tops[i] + 1.6 + j * 2.4;
    sc.pl([[sx, sy], [sx, yk], [xk, yk], [xk, iy], [x0, iy]], 'sd-thin sd-l', o, true);
    sc.dot([x0, iy], o);
  });
}

function drawInline(sc, band, B, xc, Y, at) {
  const A = B.A, o = B.bay.id, yr = Y(band.rowOf(A.lead[0].bus));
  // (of several busbars: the first's section is lettered above it, any other's below, clear of the rest)
  const ri = band.rows.findIndex(r => r.buses.some(u => u.id === A.lead[0].bus)), many = band.rows.length > 1, low = many && ri > 0;
  const most = Math.max(0, ...B.st.map(s => s.e ? ratingLines(sc, s.e).length : 0)), tagY = n => low ? yr + 5.8 : yr - 4.6 - n * RP;
  let x = xc - B.len / 2;
  sc.pick(x, yr - 4, x + B.len, yr + 4, o);
  at(A.lead[0].bus, x, 'L');
  for (const s of B.st) {
    sc.pl([[x, yr], [x + GAP, yr]], C_COND, o); x += GAP;
    if (!s.e) {
      // (a conductor of the designer's own between two parts, or the gap where the bay's was)
      if (s.k === 'cut') { sc.circ([x + 0.7, yr], 0.7, C_COND, o); sc.circ([x + s.len - 0.7, yr], 0.7, C_COND, o); }
      else { sc.pl([[x, yr], [x + s.len, yr]], C_COND, s.id); sc.pick(x, yr - 1.5, x + s.len, yr + 1.5, s.id); sc.txt(x + s.len / 2, yr + 3, (sc.X.wires.find(v => v.id === s.id) || {}).desig || 'C', FS.rt, 'sd-s', 'middle', s.id); }
      x += s.len;
      continue;
    }
    const xm = x + s.len / 2, e = s.e;
    { const [near, far] = sidesOf(sc.X.S, e.id); port(sc.X, e.id, near, x, yr); port(sc.X, e.id, far, x + s.len, yr); }
    if (isHyb(e)) { hybOn(sc, e, o, x, yr, 1, hybAt(sc.X, B.bay, e, 1, v => lw(hybTag(sc, o)(v), FS.el) + 2), true); x += s.len; continue; }
    sc.pick(x, yr - 3, x + s.len, yr + 3, e.id);
    // The station is widened to fit its tag; the conductor runs on to the symbol's own leads
    const h = (SLEN[e.type] || 6) / 2;
    if (s.len / 2 > h) { sc.pl([[x, yr], [xm - h, yr]], C_COND, o); sc.pl([[xm + h, yr], [x + s.len, yr]], C_COND, o); }
    const tap = DEFS[e.type] && DEFS[e.type].role === 'shunt';
    if (tap) { sc.pl([[xm - h, yr], [xm + h, yr]], C_COND, o); sc.dot([xm, yr], o); shunt(sc, e.type, V(xm, yr), e.id, isClosed(e)); sc.pick(xm - 3, yr, xm + 3, yr + 10.5, e.id); }
    else series(sc, e.type, H(xm, yr), e.id, e.type === 'ct' ? coresOf((sc.X.S.els[e.id] || { P: {} }).P, (sc.X.S.els[e.id] || { c: {} }).c.Um).split(',').length : 0, isClosed(e));
    sc.used.add(useOf(e));
    withdrawable(sc, e, H(xm, yr));
    const rl = ratingLines(sc, e);
    sc.txt(xm, tagY(rl.length), tagOf(sc, o, e), FS.el, 'sd-s', 'middle', e.id);
    rl.forEach((l, i) => sc.txt(xm, tagY(rl.length) + (i + 1) * RP, clip(l), FS.rt, 'sd-s sd-soft', 'middle', e.id));
    if (e.type === 'ct') (sc.X.pts[o] = sc.X.pts[o] || []).push({ k: 'ct', x: xm, y: yr + 1.7, down: true });
    x += s.len;
  }
  sc.pl([[x, yr], [x + GAP, yr]], C_COND, o); x += GAP;
  at(A.far.bus, x, 'R');
  const ytx = yr + (B.st.some(s => DEFS[s.e.type] && DEFS[s.e.type].role === 'shunt') ? 14 : B.st.some(s => isHyb(s.e)) ? 17 : 8);
  sc.txt(xc, !many ? ytx : low ? Math.max(ytx, yr + 5.8 + most * RP + 4.4) : yr - 4.6 - most * RP - 4, B.title, FS.bay, 'sd-sb', 'middle', o);
  const yb = many ? Math.max(ytx, Y(band.rows.length - 1) + 5.8 + most * RP + 5) : ytx;
  if (sc.X.prot && B.boxes.length) {
    // Beside each other under the bay, fed from its CT
    let bx = xc - (B.boxes.length * (WB + 4)) / 2;
    const ct = (sc.X.pts[o] || [])[0];
    B.boxes.forEach((b, i) => {
      const [ix, iy] = drawBox(sc, bx, yb + 4, b, o);
      if (ct) sc.pl([[ct.x, ct.y + 0.3], [ct.x, yb + 1.5], [bx + (WB + 2) / 2, yb + 1.5], [bx + (WB + 2) / 2, yb + 4]], 'sd-thin sd-l', o, true);
      bx += WB + 4; void ix; void iy;
    });
  }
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
  const ty = dir > 0 ? yA - 3.2 - LINE * 1.1 : yA + 5.5;
  sc.txt(x, ty, B.tag, FS.bay, 'sd-sb', 'middle', o);
  if (band.y.scheme !== 'dbrk' || !B.ends.some(E => upper(E.name) === upper(nm))) sc.txt(x, ty + LINE * 1.1, upper(nm), FS.bay, 'sd-sb', 'middle', o);
  for (const E of B.ends) {
    const pt = res.nodes[E.tap.from] || [x, (yA + yF) / 2];
    const xt = x + OFF, yRow = E.tap.side === 'A' ? yA : yF, yc = yRow + E.dir * 5;
    sc.pl([pt, [xt, pt[1]], [xt, yc]], C_COND, o);
    sc.dot(pt, o);
    const r = drawStations(sc, xt, yc, E.dir, E.st, o, E.tap.side === 'A' ? -1 : 1);
    endAt(sc, E, xt, r.y, o);
  }
  if (sc.X.prot && B.boxes.length) drawProt(sc, o, x, Math.min(yA, yF) + 4, 1, B.boxes, o, OFF + PX - 7);
}

function nameAt(sc, name, x, y, dir, o) {
  const ls = wrapName(name, 30, FS.bay);
  ls.forEach((l, i) => sc.txt(x, dir < 0 ? y - 1.4 - (ls.length - 1 - i) * LINE : y + 3 + i * LINE, l, FS.bay, 'sd-sb', 'middle', o));
}

// The end of a bay: what goes on past its last station
function endAt(sc, E, x, y, o) {
  const dir = E.dir;
  E.x = x; E.yEnd = y; E.o = o;
  if (E.endEl && E.mode !== 'join') port(sc.X, E.endEl.id, 't', x, y);
  if (E.mode === 'join') {
    // Joined on by hand: the bay's name beside its end, the join drawn with the others
    const yj = E.endType === 'cable' ? cableEnd(sc, E, x, y, o, true) : y + dir * 2;
    if (E.endType !== 'cable') sc.pl([[x, y], [x, yj]], C_COND, o);
    if (E.last) { const X = sc.X, t = E.endEl ? 't' : sidesOf(X.S, E.last.id, E.tap && E.tap.side === 'A' ? -1 : 1)[1]; X.ports.delete(E.last.id + '.' + t); port(X, E.last.id, t, x, yj, true); }
    E.yEnd = yj;
    wrapName(E.title, 30, FS.bay).forEach((l, i) => sc.txt(x + 2.6, dir > 0 ? yj + 1.5 + i * LINE : yj - i * LINE, l, FS.bay, 'sd-sb', 'start', o));
    return;
  }
  if (E.mode === 'zone' || E.mode === 'lvzone') {
    // Joined later to the transformer; the bay's name beside the joining conductor (a panel's
    // cable terminations and its cable first)
    if (panelCable(sc.X.S, E)) { y = cableEnd(sc, E, x, y, o); E.yEnd = y; }
    sc.txt(x + 2.6, dir > 0 ? y + 3 : y - 1.4, E.title, FS.el, 'sd-sb', 'start', o);
    return;
  }
  if (E.mode === 'decor' && E.tx.it.type === 'gab') {
    // Out in gas to the bushings, then the line: its arrow and name, or what is joined on by hand
    const it = E.tx.it, ya = gabSym(sc, E.tx, x, y, dir, E.last && E.last.type === 'cse' ? E.last.id : o);
    if (wired(sc.X, it.id, 'hv')) {
      sc.pl([[x, ya], [x, ya + dir * 4]], C_COND, o);
      port(sc.X, it.id, 'hv', x, ya + dir * 4, true);
      sc.txt(x + 2.6, dir > 0 ? ya + 2.8 + LINE : ya - 3.2, E.title, FS.bay, 'sd-sb', 'start', o);
      return;
    }
    sc.pl([[x, ya], [x, ya + dir * 4.5]], C_COND, o);
    arrow(sc, x, ya + dir * 4.5, dir, o);
    port(sc.X, it.id, 'hv', x, ya + dir * 4.5, true);
    sc.used.add('line');
    nameAt(sc, E.title, x, ya + dir * 6.8, dir, o);
    return;
  }
  if (E.mode === 'decor') {
    // An auxiliary transformer fed by cable: the panel's terminations and the cable, then the transformer
    const p = E.tx;
    if (panelCable(sc.X.S, E)) y = cableEnd(sc, E, x, y, o);
    const [dx, dy] = shiftOf(sc.X, p.it.id, E.B.bay.id, x, y + dir * 4, dir > 0 ? [-FAR, 0, FAR, FAR] : [-FAR, -FAR, FAR, 0]), x1 = x + dx, y1 = y + dir * 4 + dy;
    onLine(sc, dx ? [[x, y], [x, y + dir * 2.4], [x1, y + dir * 2.4], [x1, y1]] : [[x, y], [x, y1]], E, o);
    // (the name on the side its conductor does not take)
    sc.txt(x + (dx > 0 ? -2.6 : 2.6), dir > 0 ? y + 3 : y - 1.4, E.title, FS.el, 'sd-sb', dx > 0 ? 'end' : 'start', o);
    drawItem(sc, p, x1, y1, dir, E.feeds ? E.feeds.w : 'hv', E.d, E.S, false);
    return;
  }
  if (E.mode === 'to') {
    sc.pl([[x, y], [x, y + dir * 4.5]], C_COND, o);
    arrow(sc, x, y + dir * 4.5, dir, o);
    const tip = y + dir * 6.8, it = E.tx && E.tx.it, n = wrapName(E.title, 30, FS.bay).length;
    nameAt(sc, E.title, x, tip, dir, o);
    if (it) sc.txt(x, dir < 0 ? tip - 1.4 - n * LINE : tip + 3 + n * LINE, 'To ' + it.desig, FS.el, 'sd-s', 'middle', it.id);
    return;
  }
  if (E.open) {
    // A place for a circuit still to come: a short stub, left open
    sc.pl([[x, y], [x, y + dir * 3]], C_COND, o);
    sc.circ([x, y + dir * 3.8], 0.8, C_COND, o);
    return;
  }
  let yy = y;
  if (E.endType === 'cable') {
    yy = cableEnd(sc, E, x, yy, o);
    sc.pl([[x, yy], [x, yy + dir * 1.5]], C_COND, o);
    arrow(sc, x, yy + dir * 1.5, dir, o);
    yy += dir * 3.8;
  } else {
    sc.pl([[x, yy], [x, yy + dir * 4.5]], C_COND, o);
    arrow(sc, x, yy + dir * 4.5, dir, o);
    sc.used.add('line');
    yy += dir * 6.8;
  }
  nameAt(sc, E.title, x, yy, dir, o);
}
// A cable sealing end, its tag and the cable below it; gives where the cable ends
// (end: only the sealing end, the cable a conductor of the designer's own)
function cableEnd(sc, E, x, yy, o, end = false) {
  const dir = E.dir, oe = E.endEl ? E.endEl.id : o;
  sc.pl([[x, yy], [x, yy + dir * 0.8]], C_COND, o);
  sc.pl([[x - 1.6, yy + dir * 0.8], [x + 1.6, yy + dir * 0.8], [x, yy + dir * 3.4], [x - 1.6, yy + dir * 0.8]], C_EQ, oe);
  if (E.endEl) { sc.pick(x - 2, yy, x + 2, yy + dir * 3.4, oe); sc.txt(x + 3.4, yy + dir * 2 + 0.75, eqTag(sc.X.names, o, E.endEl.desig || 'X1'), FS.el, 'sd-s', 'start', oe); }
  sc.used.add('cse');
  if (end) return yy + dir * 3.4;
  sc.txt(x + 3, yy + dir * 6.2 + 0.7, cableOf(sc, E.endEl), FS.rt, 'sd-s sd-soft', 'start', o);
  sc.pl([[x, yy + dir * 3.4], [x, yy + dir * 8.5]], 'sd-cable sd-l', o);
  return yy + dir * 8.5;
}
function arrow(sc, x, y, dir, o) { sc.fill([[x - 1.2, y], [x + 1.2, y], [x, y + dir * 2.3]], 'sd-lvl', o); }

/* Gas-to-air bushings: the busduct as two lines along its conductor (IEC 60617 S01391), closed where
   the gas ends, and the bushing past it. from: y at the panel; gives where the air terminal is. duct:
   what the busduct belongs to. */
function gabSym(sc, p, x, y, dir, duct) {
  const o = p.it.id, P = p.R.P;
  sc.used.add('gab');
  ductSym(sc, x, y, dir, 1, duct, o);
  sc.pick(x - 2, y, x + 2, y + dir * 11, duct); sc.pick(x - 2.4, y + dir * 11, x + 2.4, y + dir * 14, o);
  plateText(sc, x + 3.8, dir > 0 ? y + 12.4 : y - 14, p.it.desig, [kvs(P.hv) + ', ' + P.Ir + ' A'], o);
  return y + dir * 14;
}
function ductSym(sc, x, y, dir, k, duct, o) {
  const q = (a, b) => [x + a * k, y + dir * b * k];
  sc.pl([q(0, 0), q(0, 11)], C_COND, duct);
  for (const a of [-1.2, 1.2]) sc.pl([q(a, 0.6), q(a, 11)], C_EQ, duct);
  sc.pl([q(-1.8, 11), q(1.8, 11), q(0, 14), q(-1.8, 11)], C_EQ, o);
}
/* What a transformer's nameplate says on the diagram: its tag and the lines under it */
// The resistor on an item's neutral, and an earthing transformer, as the diagram writes them
function nerPlate(X, it, on = '') {
  const ner = X.nerOf.get(it.id + on);
  if (!ner) return null;
  const NP = X.S.items[ner.id].P, amp = Math.round(NP.un * 1000 / Math.sqrt(3) / NP.ohm);
  if (isCoil(NP)) return { it: ner, on: it.id, under: it.type === 'zig', tag: ner.desig, coil: true, lines: [num1(NP.amps) + ' A, ' + num1(NP.un) + ' kV', 'arc suppr. coil'] };
  return { it: ner, on: it.id, under: it.type === 'zig', tag: ner.desig, lines: [num1(NP.ohm) + ' Ω', amp + ' A, ' + num1(NP.sec || 10) + ' s'] };
}
function zigPlate(X, it, on = null) {
  const P = X.S.items[it.id].P, ner = nerPlate(X, it);
  return { it, on, tag: it.desig, ner, missing: !!it.ner && !ner, lines: ['ZN' + (P.aux ? 'yn' : '') + ', ' + num1(P.amps) + ' A, ' + num1(P.sec) + ' s', P.aux ? 'aux ' + num1(P.aux) + ' kVA' : ''].filter(Boolean) };
}
function txPlate(sc, p) {
  const it = p.it, P = p.R.P, E = p.hv[0] || p.lv[0], X = sc.X;
  const tag = E && E.B ? eqTag(X.names, E.B.bay.id, it.desig) : it.desig;
  const cool = { ONAN: 'ONAN', ONAF: 'ONAN/ONAF', OFAF: 'OFAF' }[P.cooling] || P.cooling;
  const z = pos(P.z) || (P.hv >= 220 ? 14 : P.mva >= 30 ? 12 : 8);
  const oltc = P.oltc === 'detc' ? 'detc' : 'oltc';
  const taps = tstr(P.taps, oltc === 'oltc' ? '±10 %' : '±5 %');
  const k = v => String(Math.round(v * 100) / 100);
  const nerI = nerPlate(X, it), et = X.S.etOf && X.S.etOf.get(it.id);
  if (it.type === 'tx3') {
    const nerM = nerPlate(X, it, ':mn');
    return { tag, oltc, ner: { mv: nerM || (it.nerM ? 'missing' : null), lv: nerI || (it.ner ? 'missing' : null) }, et: et ? zigPlate(X, et, it.id) : null, etW: et ? earthedBy('tx3', P, +X.S.items[et.id].P.hv) : null,
      lines: [ratings('tx3', P) + ' MVA', [P.hv, P.mv, P.lv].map(k).join('/') + ' kV', [P.vector, cool].filter(Boolean).join(', '), 'Z ' + [z, P.zhl, P.zml].map(num1).join('/') + ' %', (oltc === 'oltc' ? 'OLTC ' : 'DETC ') + taps] };
  }
  return { tag, oltc, ner: nerI, et: et ? zigPlate(X, et, it.id) : null, lines: [P.mva + ' MVA', k(P.hv) + '/' + k(P.lv) + ' kV', [P.vector, cool].filter(Boolean).join(', '), 'Z ' + z + ' %', (oltc === 'oltc' ? 'OLTC ' : 'DETC ') + taps] };
}
function plateText(sc, x, y, tag, lines, o, anchor = 'start') {
  sc.txt(x, y, tag, FS.item, 'sd-sb', anchor, o);
  lines.filter(Boolean).forEach((l, i) => sc.txt(x, y + LINE * 1.1 + i * RP, clip(l), i ? FS.rt : FS.el, i ? 'sd-s sd-soft' : 'sd-s', anchor, o));
}
// The devices that stand on a transformer, a reactor or a capacitor bank, beside its plate
function itemBox(sc, x, yt, type, o) {
  if (!sc.X.prot) return;
  if (isTx(type) || twoEnded(type)) drawBox(sc, x, yt, BX('TRANSFORMER MOUNTED', ['63', '63B', '26', '71', '49'], null), o);
  else if (type === 'reactor') drawBox(sc, x, yt, BX('REACTOR PROTECTION', ['87R', '50/51', '63B'], null), o);
  else if (type === 'hfilter') drawBox(sc, x, yt, BX('BANK PROTECTION', ['50/51', '59', '46'], null), o);
  else if (type === 'capbank') drawBox(sc, x, yt, BX('BANK PROTECTION', ['50/51', '59', '46'], null), o);
}

/* A synchronous condenser with what stands before it: its step-up transformer, the branch to the unit's
   auxiliary transformer and the generator breaker, then the machine, a circle with its letters over a
   sine (IEC 60617: MS, a synchronous motor; IEEE 315: SYN). Gives the y of its far end. */
const syncHeight = P => (ownTx(P) ? 37 : 22);
function machineSym(sc, c, r, o) {
  sc.circ(c, r, C_EQ, o);
  if (r > 3) sc.txt(c[0], c[1] - 0.1, SYM === 'ieee' ? 'SYN' : 'MS', FS.item, 'sd-s', 'middle', o);
  const w = r * 0.42, yc = r > 3 ? c[1] + r * 0.45 : c[1], pts = [];
  for (let i = 0; i <= 16; i++) pts.push([c[0] - w + 2 * w * i / 16, yc - Math.sin(i / 8 * Math.PI) * r * 0.2]);
  sc.pl(pts, C_EQ, o);
}
function syncSym(sc, x, y, dir, P, lab, o) {
  for (const k of ['syncon', 'cb', 'aux']) sc.used.add(k);
  let yt = y;
  if (ownTx(P)) {
    const T = syTx(P);
    sc.used.add('tx');
    yt = txSym(sc, x, y, dir, T, 'hv', o, 1, { oltc: T.oltc });
    lab[1].forEach((l, i) => sc.txt(x + 6.2, (dir > 0 ? y : yt) + 3 + i * RP, l, FS.rt, 'sd-s sd-soft', 'start', o));
  }
  const yb = yt + dir * 2, xa = x - 7, ym = yb + dir * 7.3;
  sc.pl([[x, yt], [x, yb + dir * 1]], C_COND, o);
  sc.dot([x, yb], o);
  sc.pl([[x, yb], [xa, yb], [xa, yb + dir * 1.5]], C_COND, o);
  for (const v of [3.2, 5.6]) sc.circ([xa, yb + dir * v], 1.7, C_EQ, o);
  sc.pl([[xa, yb + dir * 7.3], [xa, yb + dir * 8.6]], C_COND, o);
  arrow(sc, xa, yb + dir * 8.6, dir, o);
  contact(sc, frame(x, yb + dir * 4.15, 0, dir, 0.7), 'cb', o, true);
  machineSym(sc, [x, ym + dir * 4.5], 4.5, o);
  plateText(sc, x + 6.2, Math.min(ym, ym + dir * 9) + 2.2, lab[0], lab[2], o);
  return ym + dir * 9;
}

/* A harmonic filter from a point (x, y) of its conductor (IEC 60617): the capacitor, the reactor, and
   beside it what the kind of filter has there, a resistor and a second capacitor; its star point under it,
   earthed or not. Gives back its length; with no scene only that. */
function filterSym(sc, x, y, dir, P, o, k = 1) {
  const T = P.ftype, A = (a, b) => [x + a * k, y + dir * b * k], pl = (pts, c = C_EQ) => sc && sc.pl(pts.map(p => A(...p)), c, o), dot = b => sc && k === 1 && sc.dot(A(0, b), o);
  const cap = (a, b) => { pl([[a - 1.8, b], [a + 1.8, b]]); pl([[a - 1.8, b + 1.2], [a + 1.8, b + 1.2]]); };
  const coil = (a, b) => sc && sc.pl(bumps(frame(...A(a, b), 0, dir, k), 0, 4.5, 3), C_EQ, o);
  const res = (a, b0, b1) => { const m = (b0 + b1) / 2; pl([[a, b0], [a, m - 2]]); pl([[a - 0.9, m - 2], [a + 0.9, m - 2], [a + 0.9, m + 2], [a - 0.9, m + 2], [a - 0.9, m - 2]]); pl([[a, m + 2], [a, b1]]); };
  let b = 4.4;
  pl([[0, 0], [0, 2]], C_COND); cap(0, 2); pl([[0, 3.2], [0, b]]);
  if (T === 'single' || T === 'double') { coil(0, b); b += 4.5; pl([[0, b], [0, b + 1.2]]); b += 1.2; }
  if (T !== 'single') {
    // The parts side by side, between the nodes at b0 and b
    const b0 = b;
    dot(b0); b += 1.2; pl([[0, b0], [0, b]]);
    if (T === 'c') { cap(0, b); pl([[0, b + 1.2], [0, b + 2.4]]); b += 2.4; }
    coil(0, b); b += 5.7; pl([[0, b - 1.2], [0, b]]); dot(b);
    if (T === 'double') { const m = (b0 + b) / 2; cap(-4.4, m - 0.6); pl([[0, b0], [-4.4, b0], [-4.4, m - 0.6]]); pl([[-4.4, m + 0.6], [-4.4, b], [0, b]]); }
    pl([[0, b0], [4.4, b0]]); pl([[4.4, b], [0, b]]); res(4.4, b0, b);
    pl([[0, b], [0, b + 2]]); b += 2;
  }
  if (P.conn === 'estar') { if (sc) earth(sc, frame(...A(0, b), 0, dir, k), 0, o); return (b + 1.5) * k; }
  if (P.conn === 'star') { for (const a of [-1.3, 1.3]) pl([[0, b], [a, b + 0.9]]); return (b + 1.1) * k; }
  return b * k;
}

/* A STATCOM in frame T, its supply coming in at 0: its coupling transformer where it has one, the phase
   reactor and the converter, a box with the sign of a converter (IEC 60617: AC on one side of the
   diagonal, DC on the other), the capacitor it holds its DC in under it. Gives how far it goes. */
const statLen = own => (own ? 8.5 : 0) + 17.8;
function statcomSym(sc, F, own, o) {
  const T = F.T, s = F.s, b0 = own ? 8.5 : 0, k = b0 + 1 + 5 + 0.8, h = 3.8, m = k + h;
  if (own) for (const b of [2.5, 6]) sc.circ(T(0, b), 2.5 * s, C_EQ, o);
  sc.pl([T(0, b0), T(0, b0 + 1)], own ? C_EQ : C_COND, o);
  sc.pl(bumps(F, b0 + 1, b0 + 6, 3), C_EQ, o);
  sc.pl([T(0, b0 + 6), T(0, k)], C_EQ, o);
  sc.pl([T(-h, k), T(h, k), T(h, k + 2 * h), T(-h, k + 2 * h), T(-h, k)], C_EQ, o);
  sc.pl([T(-h, k + 2 * h), T(h, k)], C_EQ, o);
  // (the waves and the two lines stand upright whichever way the bay goes)
  const put = (p, l) => l.map(([u, v]) => [p[0] + u * s, p[1] + v * s]), a = T(-1.7, m - 1.8), d = T(1.9, m + 1.9);
  sc.pl(put(a, Array.from({ length: 13 }, (_, i) => [-1.5 + 3 * i / 12, -0.65 * Math.sin(i / 12 * 2 * Math.PI)])), C_EQ, o);
  for (const v of [-0.5, 0.5]) sc.pl(put(d, [[-1.2, v], [1.2, v]]), C_EQ, o);
  const e = k + 2 * h;
  sc.pl([T(0, e), T(0, e + 0.9)], C_EQ, o);
  for (const b of [e + 0.9, e + 1.9]) sc.pl([T(-1.8, b), T(1.8, b)], C_EQ, o);
  return e + 1.9;
}

/* An item on the end of a conductor at (x, y) going on in dir: a transformer (winding w0 met
   first), a reactor, a capacitor bank or an auxiliary transformer, with its ratings. */
function drawItem(sc, p, x, y, dir, w0, d, S, loose) {
  const it = p.it, P = p.R.P, o = it.id;
  let lab = null, yEnd = y, px = 6.2;
  // (a set on no panel: its air terminal is up where a conductor lands, its duct hangs open)
  if (it.type === 'gab') { gabSym(sc, p, x, y + dir * 14, -dir, o); sc.circ([x, y + dir * 14.8], 0.8, C_COND, o); return y + dir * 15.6; }
  port(sc.X, o, w0 || 'hv', x, y - dir * 1.2);
  if (it.type === 'tx') {
    sc.used.add('tx');
    const pl = txPlate(sc, p);
    yEnd = txSym(sc, x, y, dir, P, w0 || 'hv', o, 1, { ner: pl.ner, missingNer: it.ner && !pl.ner, oltc: pl.oltc });
    lab = [pl.tag, pl.lines];
    if (loose && !wired(sc.X, o, 'lv')) sc.X.hit.terms.push({ item: o, w: 'lv', x, y: yEnd, dir });
    // The winding not met first: a stub out to where it goes
    if (pl.et) { if (w0 !== 'lv') zigSym(sc, x, yEnd + dir * 1.6, x - 11, pl.et); else zigSym(sc, x, y - dir * 1, x - 11, pl.et); }
    const other = w0 === 'lv' ? 'hv' : 'lv';
    if (!loose && wired(sc.X, o, other)) {
      sc.pl([[x, yEnd], [x, yEnd + dir * 3]], C_COND, o);
      sc.X.ports.set(o + '.' + other, { o, t: other, x, y: yEnd + dir * 3, loose: true });
    } else if (!loose) {
      sc.pl([[x, yEnd], [x, yEnd + dir * 3]], C_COND, o);
      arrow(sc, x, yEnd + dir * 3, dir, o);
      const tip = yEnd + dir * 5.3;
      if (!(other === 'lv' ? p.lv : p.hv).length) sc.X.hit.terms.push({ item: o, w: other, x, y: yEnd + dir * 3, dir });
      const t = other === 'lv' ? lvWhere(d, P.lv) : 'From ' + kvs(P.hv);
      const ls = wrapName(t, 26, FS.el);
      ls.forEach((l, i) => sc.txt(x, dir < 0 ? tip - 1.4 - (ls.length - 1 - i) * LINE : tip + 2.8 + i * LINE, l, FS.el, 'sd-s', 'middle', o));
    }
  } else if (it.type === 'tx3') {
    sc.used.add('tx3');
    const pl = txPlate(sc, p), w1 = w0 || 'hv', Q = tx3Sym(sc, x, y, dir, P, w1, o, 1, { ner: pl.ner, oltc: pl.oltc });
    yEnd = Q.y; px = Q.px; lab = [pl.tag, pl.lines];
    if (loose) for (const [w, xw] of [[Q.far, x], [Q.w, Q.x]]) { if (!wired(sc.X, o, w)) sc.X.hit.terms.push({ item: o, w, x: xw, y: yEnd, dir }); }
    else { onward(sc, p, Q.far, x, yEnd, dir, d); besideOut(sc, p, Q.w, Q.x, yEnd, dir, d); }
    if (pl.et) {
      if (pl.etW !== Q.w) zigSym(sc, x, pl.etW === w1 ? y - dir : yEnd + dir * 1.6, x - 11, pl.et);
      else if (dir > 0) { if (loose) sc.pl([[Q.x, yEnd], [Q.x, yEnd + 5]], C_COND, o); zigSym(sc, Q.x, yEnd + 5, Q.x, pl.et, 1); }
      else zigSym(sc, Q.x, yEnd - 1.6, Q.x + 36, pl.et);
    }
  } else if (it.type === 'pst') {
    sc.used.add('pst');
    const pl = pstPlate(sc, p), w1 = w0 || 'hv', w2 = w1 === 'hv' ? 'lv' : 'hv';
    yEnd = pstSym(sc, x, y, dir, P, w1, o); lab = [pl.tag, pl.lines];
    if (!loose) otherSide(sc, p, w2, x, yEnd, dir);
    else if (!wired(sc.X, o, w2)) sc.X.hit.terms.push({ item: o, w: w2, x, y: yEnd, dir });
  } else if (it.type === 'reactor') {
    sc.used.add('reactor');
    sc.pl([[x, y], [x, y + dir * 1.5]], C_COND, o);
    sc.pl(bumps(frame(x, y + dir * 1.5, 0, dir, 1), 0, 6, 3), C_EQ, o);
    sc.pl([[x, y + dir * 7.5], [x, y + dir * 9]], C_EQ, o);
    earth(sc, frame(x, y + dir * 9, 0, dir, 1), 0, o);
    yEnd = y + dir * 10.5;
    lab = [it.desig, [P.mvar + ' Mvar, ' + kvs(P.hv)]];
  } else if (it.type === 'statcom') {
    sc.used.add('statcom');
    yEnd = y + dir * statcomSym(sc, frame(x, y, 0, dir, 1), statTx(P), o);
    lab = [it.desig, ['±' + P.mvar + ' Mvar', statTx(P) ? kvs(P.hv).replace(' kV', '') + '/' + kvs(P.mv) : kvs(P.hv)]];
  } else if (it.type === 'capbank') {
    sc.used.add('capbank');
    sc.pl([[x, y], [x, y + dir * 2]], C_COND, o);
    sc.pl([[x - 2, y + dir * 2], [x + 2, y + dir * 2]], C_EQ, o);
    sc.pl([[x - 2, y + dir * 3.2], [x + 2, y + dir * 3.2]], C_EQ, o);
    sc.pl([[x, y + dir * 3.2], [x, y + dir * 4.6]], C_EQ, o);
    earth(sc, frame(x, y + dir * 4.6, 0, dir, 1), 0, o);
    yEnd = y + dir * 6;
    lab = [it.desig, [P.mvar + ' Mvar, ' + kvs(P.kv || 0)]];
  } else if (it.type === 'syncon') {
    const T = ownTx(P) ? syTx(P) : null, kv = v => String(Math.round(v * 100) / 100), E = p.hv[0];
    yEnd = syncSym(sc, x, y, dir, P, [E && E.B ? eqTag(sc.X.names, E.B.bay.id, it.desig) : it.desig,
      T ? [T.mva + ' MVA, ' + kv(T.hv) + '/' + kv(T.lv) + ' kV', T.vector + ', Z ' + num1(T.z) + ' %', 'DETC ' + T.taps] : [],
      [P.mvar + ' Mvar, ' + kvs(machineKv(P)), P.poles + ' poles', P.mws > 0 ? 'flywheel ' + num1(P.mws) + ' MWs' : '']], o);
  } else if (it.type === 'hfilter') {
    sc.used.add('hfilter');
    yEnd = y + dir * filterSym(sc, x, y, dir, P, o);
    px = P.ftype === 'single' ? 6.2 : 8;
    lab = [it.desig, [P.mvar + ' Mvar, ' + kvs(P.hv), filterName(P)]];
  } else if (it.type === 'zig') {
    const e = zigPlate(sc.X, it);
    yEnd = dir > 0 ? zigSym(sc, x, y, x, e) : y + dir * 1.5;
    if (dir < 0) { sc.pl([[x, y], [x, yEnd]], C_COND, o); zigSym(sc, x, yEnd, x - 9, e); }
    lab = null;
  } else if (it.type === 'aux') {
    sc.used.add('aux');
    const r = 2.5;
    sc.circ([x, y + dir * r], r, C_EQ, o); sc.circ([x, y + dir * (r + 3.5)], r, C_EQ, o);
    yEnd = y + dir * (2 * r + 3.5);
    port(sc.X, o, 'lv', x, yEnd, true);
    if (!loose && !wired(sc.X, o, 'lv')) {
      sc.pl([[x, yEnd], [x, yEnd + dir * 3]], C_COND, o);
      arrow(sc, x, yEnd + dir * 3, dir, o);
      sc.txt(x, dir < 0 ? yEnd - 6.7 : yEnd + 8.1, 'LV supplies', FS.el, 'sd-s', 'middle', o);
    }
    lab = [it.desig, [P.kva + ' kVA', kvs(P.hv).replace(' kV', '') + '/0.4 kV', tstr(P.vector, 'Dyn11')]];
  }
  const ys = Math.min(y, yEnd) + 2.6;
  if (lab) plateText(sc, x + px, ys, lab[0], lab[1], o);
  // (a filter's under its star point: beside it stand the bay's own boxes)
  if (lab && !loose && it.type === 'hfilter') itemBox(sc, x + px, dir > 0 ? yEnd + 2 : yEnd - 14, it.type, o);
  else if (lab && !loose) itemBox(sc, x + px + 42, Math.min(y, yEnd) + 1, it.type, o);
  sc.pick(x - 5, y, x + 5, yEnd, o);
  return yEnd;
}
/* A three-winding unit's winding that no bay drawn beside it takes: a stub out from (x, y) to where it
   goes, on in line (onward), or out to the right from the winding beside the other two (besideOut) */
const whereTo = (d, P, w) => (w === 'hv' ? 'From ' + kvs(P.hv) : lvWhere(d, P[w]));
const joinedAt = (sc, p, w, x, y, dir) => {
  const o = p.it.id;
  if (wired(sc.X, o, w)) { sc.X.ports.set(o + '.' + w, { o, t: w, x, y, loose: true }); return true; }
  if (!p.hv.concat(p.lv).some(E => windOf(E.fw) === w)) sc.X.hit.terms.push({ item: o, w, x, y, dir });
  return false;
};
function onward(sc, p, w, x, y, dir, d) {
  const o = p.it.id;
  sc.pl([[x, y], [x, y + dir * 3]], C_COND, o);
  if (joinedAt(sc, p, w, x, y + dir * 3, dir)) return;
  arrow(sc, x, y + dir * 3, dir, o);
  const tip = y + dir * 5.3, ls = wrapName(whereTo(d, p.R.P, w), 12, FS.el);
  ls.forEach((l, i) => sc.txt(x, dir < 0 ? tip - 1.4 - (ls.length - 1 - i) * LINE : tip + 2.8 + i * LINE, l, FS.el, 'sd-s', 'middle', o));
}
function besideOut(sc, p, w, x, y, dir, d) {
  const o = p.it.id, y1 = y + dir * 5, xe = x + 4;   // (past the last line of its ratings)
  if (wired(sc.X, o, w)) { sc.pl([[x, y], [x, y1]], C_COND, o); joinedAt(sc, p, w, x, y1, dir); return; }
  sc.pl([[x, y], [x, y1], [xe, y1]], C_COND, o);
  joinedAt(sc, p, w, xe, y1, dir);
  sc.fill([[xe, y1 - 1.2], [xe, y1 + 1.2], [xe + 2.3, y1]], 'sd-lvl', o);
  wrapName(whereTo(d, p.R.P, w), 26, FS.el).forEach((l, i) => sc.txt(xe + 3.3, y1 + 0.7 + i * LINE, l, FS.el, 'sd-s', 'start', o));
}
// Where a transformer's LV side goes when no yard on the site takes it: the building whose name
// carries its voltage, or just the voltage
function lvWhere(d, lv) {
  const k = kvs(lv);
  const b = d.items.find(i => i.type === 'bld' && i.P && i.P.label && i.P.label.indexOf(k) >= 0);
  return b ? 'To ' + b.desig + ', ' + b.P.label.charAt(0).toLowerCase() + b.P.label.slice(1) : 'To ' + k;
}

// Where the runs from the LV side start counting their lanes: under the lowest transformer of the band
const lane0 = band => band.zoneTop + 3 + 15.5 + band.sink;
/* The run from a winding at (x, yb), across in its lane yr, to the incomer L under it. Where the incomer
   stands under another transformer whose own run is in a lower lane, the two would be drawn along one
   line and read as joined: it goes down just left of that. */
function runDown(band, idx, x, yb, yr, L) {
  const xl = L.x;
  if (Math.abs(xl - x) < 0.01) return [[xl, L.yEnd], [x, yb]];
  const on = L.link !== 'cut' && band.lanes.some(([q, k], i) => i > idx && k !== 'back' && Math.abs(q.drop + (k === 'side' ? SIDE3 : 0) - xl) < 1);
  return on ? [[xl, L.yEnd], [xl, L.yEnd - 1.5], [xl - 2.4, L.yEnd - 1.5], [xl - 2.4, yr], [x, yr], [x, yb]] : [[xl, L.yEnd], [xl, yr], [x, yr], [x, yb]];
}
// How far down the reader moved a transformer of the zone, or the resistor or earthing transformer on it
function sunk(X, S, p) {
  const id = p.it.id, y = movedBy(X, id, p.zone.B.bay.id)[1], et = S.etOf && S.etOf.get(id);
  const ner = ['', ':mn'].map(k => X.nerOf.get(id + k)).filter(Boolean).map(n => movedBy(X, n.id, id)[1]);
  const on = et ? movedBy(X, et.id, id)[1] + Math.max(0, ...[X.nerOf.get(et.id)].filter(Boolean).map(n => movedBy(X, n.id, et.id)[1])) : 0;
  return Math.max(0, y) + Math.max(0, on, ...ner);
}
// How much further from its busbar the reader moved the plant at the end of a bay
function awayOf(E) {
  if (E.mode !== 'decor' || !E.tx || E.tx.it.type === 'gab' || E.B.h) return 0;
  return Math.max(0, E.dir * movedBy(E.X, E.tx.it.id, E.B.bay.id)[1]);
}
// The lane over the row each moved transformer's conductor crosses in: its own where two would meet
function jogs(X, band) {
  const taken = [];
  for (const p of band.txs) {
    const x = band.ox + p.zone.xRel, dx = movedBy(X, p.it.id, p.zone.B.bay.id)[0];
    p.drop = x + dx;
    if (!dx) continue;
    const a = Math.min(x, x + dx) - 1, b = Math.max(x, x + dx) + 1;
    let k = 0;
    while (k < 3 && taken.some(q => q[0] === k && q[1] < b && q[2] > a)) k++;
    p.jog = k; taken.push([k, a, b]);
  }
}
// A transformer in the zone under its band, joined to the bay above and the incomer below
function drawZoneTx(sc, band, p, d, S, far = []) {
  const E = p.zone, x0 = E.x, z0 = band.zoneTop + 3, down = p.lvEnd || (p.mid && p.mid.ends[0]);
  // Where the reader moved it to: its conductor across to it in a lane over the row they stand in,
  // so a move up stops short of the end of its bay
  const yh = -2.4 - (p.jog || 0) * 1.8, top = Math.max(E.yEnd, ...(p.hvMore || []).map(M => M.yEnd)) + 4 - yh - z0;
  const [dx, dy] = shiftOf(sc.X, p.it.id, E.B.bay.id, x0, z0, [-FAR, Math.min(0, top), FAR, FAR], down && down.x != null ? down.x : null);
  const x = p.x = x0 + dx, zt = p.zt = z0 + dy, yj = Math.min(z0, zt) - 1.2;
  onLine(sc, dx ? [[x0, E.yEnd], [x0, Math.min(z0, zt) + yh], [x, Math.min(z0, zt) + yh], [x, zt]] : [[x0, E.yEnd], [x0, zt]], E, E.o);
  port(sc.X, p.it.id, p.w0 || 'hv', x, zt - 1.2);
  // (a second bay on the same winding: joined just above the transformer)
  for (const M of p.hvMore || []) { onLine(sc, [[M.x, M.yEnd], [M.x, yj], [x, yj]], M, M.o); sc.dot([x, yj], M.o); }
  const it = p.it, P = p.R.P, o = it.id;
  sc.used.add(it.type);
  if (twoEnded(it.type)) { drawZonePst(sc, band, p, far); return; }
  const pl = txPlate(sc, p);
  if (it.type === 'tx3') { drawZoneTx3(sc, band, p, pl, d, far); return; }
  const yb = txSym(sc, x, zt, 1, P, 'hv', o, 1, { ner: pl.ner, missingNer: it.ner && !pl.ner, oltc: pl.oltc });
  sc.pick(x - 5, zt, x + 5, yb, o);
  plateText(sc, x + 6.2, zt + 2.6, pl.tag, pl.lines, o);
  itemBox(sc, x + 6.2 + 42, zt, 'tx', o);
  if (p.lvEnd) {
    const L = p.lvEnd, idx = band.lanes.findIndex(q => q[0] === p && q[1] === 'lv');
    const yr = lane0(band) + 4 + idx * 2.6;
    const xl = L.x;
    // (an earthing transformer on the side the run to the bay does not take)
    if (pl.et) zigSym(sc, x, yr, xl < x - 0.01 ? x + 11 : x - 11, pl.et);
    port(sc.X, o, 'lv', x, yr);
    onLine(sc, runDown(band, idx, x, yb, yr, L), L, o);
    for (const M of p.lvEnds.slice(1)) { onLine(sc, [[M.x, M.yEnd], [M.x, yr], [x, yr]], M, o); sc.dot([x, yr], o); if ((M.x - x) * (xl - x) > 0) sc.dot([Math.abs(M.x - x) < Math.abs(xl - x) ? M.x : xl, yr], o); }
  } else if (wired(sc.X, o, 'lv')) {
    sc.X.ports.set(o + '.lv', { o, t: 'lv', x, y: yb + 3, loose: true });
    sc.pl([[x, yb], [x, yb + 3]], C_COND, o);
    if (pl.et) zigSym(sc, x, yb + 1.6, x - 14, pl.et);
  } else {
    sc.pl([[x, yb], [x, yb + 3]], C_COND, o);
    arrow(sc, x, yb + 3, 1, o);
    if (pl.et) zigSym(sc, x, yb + 1.6, x - 14, pl.et);
    if (!p.lv.length) sc.X.hit.terms.push({ item: o, w: 'lv', x, y: yb + 3, dir: 1 });
    const ls = wrapName(lvWhere(d, P.lv), 26, FS.el);
    ls.forEach((l, i) => sc.txt(x, yb + 5.3 + 2.8 + i * LINE, l, FS.el, 'sd-s', 'middle', o));
  }
  void S;
}

/* A three-winding one there: its MV on down to its incomer, its LV from beside to its own, each across
   in its own lane. One whose switchyard is not the next band down is run round once all is drawn. */
function drawZoneTx3(sc, band, p, pl, d, far) {
  const { x, zt } = p, o = p.it.id, P = p.R.P;
  const Q = tx3Sym(sc, x, zt, 1, P, 'hv', o, 1, { ner: pl.ner, oltc: pl.oltc }), yb = Q.y;
  sc.pick(x - 5, zt, Q.x + 3, yb, o);
  plateText(sc, x + Q.px, zt + 2.6, pl.tag, pl.lines, o);
  itemBox(sc, x + Q.px + 42, zt, 'tx3', o);
  for (const [run, key, xs] of [[p.mid, 'lv', x], [p.side, 'side', Q.x]]) {
    const side = key === 'side', L = run.ends[0], et = pl.et && pl.etW === run.w ? pl.et : null;
    if (!L) {
      (side ? besideOut : onward)(sc, p, run.w, xs, yb, 1, d);
      if (et) { if (side) zigSym(sc, xs, yb + 5, xs, et, 1); else zigSym(sc, x, yb + 1.6, x - 14, et); }
      continue;
    }
    const idx = band.lanes.findIndex(q => q[0] === p && q[1] === key), yr = lane0(band) + 4 + idx * 2.6, xl = L.x;
    port(sc.X, o, run.w, xs, yr);
    if (et) { if (side) zigSym(sc, xs, yr, xs, et, 1); else zigSym(sc, x, yr, xl < x - 0.01 && !run.far ? x + 11 : x - 11, et); }
    if (run.far) { far.push({ o, run, xs, yb, yr }); continue; }
    onLine(sc, runDown(band, idx, xs, yb, yr, L), L, o);
    for (const M of run.ends.slice(1)) { onLine(sc, [[M.x, M.yEnd], [M.x, yr], [xs, yr]], M, o); sc.dot([xs, yr], o); if ((M.x - xs) * (xl - xs) > 0) sc.dot([Math.abs(M.x - xs) < Math.abs(xl - xs) ? M.x : xl, yr], o); }
  }
}
/* A phase-shifting transformer stands in line between two places at one voltage. planBoth: where it
   is drawn, under the band of the first bay on it that goes down (w0 the side that bay is on). The
   bays of its other side are in the same band, down beside it and back to it from below (back), or
   in a band further down, up to it as an incomer is (lvEnd). False when no bay goes down to it. */
function planBoth(bands, p) {
  const all = p.hv.concat(p.lv), at = E => bands.indexOf(E.band), Z = all.find(E => E.dir > 0 || E.B.h);
  if (!Z) return false;
  const k = at(Z), mate = E => E !== Z && E.band === Z.band && E.dir > 0 && !E.B.h, over = all.filter(E => E.fw !== Z.fw);
  p.zone = Z; p.w0 = Z.fw;
  p.hvMore = all.filter(E => E.fw === Z.fw && mate(E));
  const back = over.filter(mate), low = over.filter(E => at(E) > k && (E.dir < 0 || E.B.h));
  p.back = back.length ? back : null;
  p.lvEnds = low.filter(E => E.band === low[0].band); p.lvEnd = p.lvEnds[0] || null;
  p.far = !!p.lvEnd && at(p.lvEnd) > k + 1;
  if (p.far) p.lvEnd.band.farIn = (p.lvEnd.band.farIn || 0) + 1;
  Z.mode = 'zone';
  for (const E of p.hvMore.concat(back)) E.mode = 'zone';
  for (const E of p.lvEnds) E.mode = 'lvzone';
  for (const E of all) { if (!E.mode) E.mode = 'to'; E.tx = E.tx || p; }
  return true;
}
// Which way a bay leaves its busbar to a phase-shifting transformer: up when its other side is on a band above
function wayTo(X, y, f) {
  const at = id => X.order.findIndex(q => q.id === id), me = at(y.id);
  return X.S.bays.some(r => feedsOf(r.bay).some(g => g.item === f.item && g.w !== f.w) && at(r.yardId) < me) ? -1 : 1;
}
/* Its symbol: the two circles of a transformer, one line through them, with the arrow of a phase shift
   across both and phi at the arrow's tail (IEC 60617), its star point to earth and its two sides
   lettered as on the machine, S the source and L the load. Gives the far terminal. */
function pstSym(sc, x, y, dir, P, w0, o, s = 1) {
  const r = 4.5 * s, c1 = [x, y + dir * r], ye = y + dir * (2 * r + 6.5 * s), m = [x, (y + ye) / 2], a = 5.2 * s;
  port(sc.X, o, w0, x, y); port(sc.X, o, w0 === 'lv' ? 'hv' : 'lv', x, ye, true);
  sc.circ(c1, r, C_EQ, o); sc.circ([x, y + dir * (r + 6.5 * s)], r, C_EQ, o);
  const t = [m[0] - a, m[1] + a], h = [m[0] + a, m[1] - a];
  sc.pl([t, h], C_EQ, o);
  sc.fill([[h[0] + 0.3 * s, h[1] - 0.3 * s], [h[0] - 2.1 * s, h[1] - 0.4 * s], [h[0] - 0.4 * s, h[1] + 2.1 * s]], 'sd-lvl', o);
  if (!P) return ye;
  const q = [t[0] - 1.9, t[1] + 0.4];
  sc.circ(q, 0.85, C_EQ, o); sc.pl([[q[0] - 0.35, q[1] + 1.5], [q[0] + 0.35, q[1] - 1.5]], C_EQ, o);
  if (P.kind !== 'hex') {
    const c = dir > 0 ? c1 : [x, y + dir * (r + 6.5 * s)], ex = x - r - 2.4;
    sc.pl([[x - r * 0.98, c[1] - 0.8], [ex, c[1] - 0.8], [ex, c[1] + 0.4]], C_EQ, o);
    earth(sc, V(ex, c[1], 1), 0.4, o);
  }
  for (const [w, yt] of [[w0, y - dir * 1.2], [w0 === 'lv' ? 'hv' : 'lv', ye + dir * 1.2]]) sc.txt(x - 1.2, yt + 0.6, w === 'hv' ? 'S' : 'L', FS.rt, 'sd-s', 'end', o);
  return ye;
}
function pstPlate(sc, p) {
  const it = p.it, P = p.R.P, E = p.hv[0] || p.lv[0];
  const cool = { ONAN: 'ONAN', ONAF: 'ONAN/ONAF', OFAF: 'OFAF' }[P.cooling] || P.cooling;
  return { tag: E && E.B ? eqTag(sc.X.names, E.B.bay.id, it.desig) : it.desig,
    lines: [P.mva + ' MVA', kvs(P.hv), '±' + num1(P.ang) + '°, ' + (P.kind === 'quad' ? 'quadrature' : 'symmetrical'), [cool, 'Z ' + num1(P.z) + ' %'].filter(Boolean).join(', '), '±' + Math.round(P.steps) + ' steps'] };
}
// The side of it no line on the diagram goes to: a stub out, named by the bay it is on or by its voltage
function otherSide(sc, p, w, x, y, dir) {
  const o = p.it.id, on = p[w].find(E => E.mode === 'to');
  sc.pl([[x, y], [x, y + dir * 3]], C_COND, o);
  if (joinedAt(sc, p, w, x, y + dir * 3, dir)) return;
  arrow(sc, x, y + dir * 3, dir, o);
  const tip = y + dir * 5.3, ls = wrapName(on ? 'To ' + on.B.tag : (w === 'hv' ? 'Source side ' : 'Load side ') + kvs(p.R.P.hv), 26, FS.el);
  ls.forEach((l, i) => sc.txt(x, dir < 0 ? tip - 1.4 - (ls.length - 1 - i) * LINE : tip + 2.8 + i * LINE, l, FS.el, 'sd-s', 'middle', o));
}
function drawZonePst(sc, band, p, far) {
  const { x, zt } = p, o = p.it.id, w = p.w0 === 'hv' ? 'lv' : 'hv', pl = pstPlate(sc, p);
  const yb = pstSym(sc, x, zt, 1, p.R.P, p.w0, o), lane = k => band.lanes.findIndex(q => q[0] === p && q[1] === k) * 2.6;
  sc.pick(x - 5, zt, x + 5, yb, o);
  plateText(sc, x + 6.8, zt + 2.6, pl.tag, pl.lines, o);
  itemBox(sc, x + 6.8 + 42, zt, 'pst', o);
  if (!p.back && !p.lvEnd) { otherSide(sc, p, w, x, yb, 1); return; }
  for (const [ends, yr, away] of [[p.lvEnds, lane0(band) + 4 + lane('lv'), p.far], [p.back || [], lane0(band) + (band.low || 4) + lane('back'), false]]) {
    if (!ends.length) continue;
    port(sc.X, o, w, x, yr);
    if (away) { far.push({ o, run: { ends }, xs: x, yb, yr }); continue; }
    ends.forEach((E, i) => {
      onLine(sc, i ? [[E.x, E.yEnd], [E.x, yr], [x, yr]] : Math.abs(E.x - x) < 0.01 ? [[x, E.yEnd], [x, yb]] : [[E.x, E.yEnd], [E.x, yr], [x, yr], [x, yb]], E, o);
      if (i) sc.dot([x, yr], o);
    });
  }
}
// The run to a switchyard further down: out past the right of all that stands between, down, and back in over it
function drawFar(sc, { o, run, xs, yb, yr }) {
  const band = run.ends[0].band, i = band.farAt = (band.farAt || 0) + 1, ya = band.oy - band.up - 1.5 - (i - 1) * 2.6;
  let xr = xs;
  for (const p of sc.prims) {
    const b = bboxOf([p]);
    if (b.y1 > yr - 1 && b.y0 < ya + 1) xr = Math.max(xr, b.x1);
  }
  const xv = xr + 3;
  run.ends.forEach((E, k) => {
    onLine(sc, k ? [[E.x, E.yEnd], [E.x, ya]] : [[E.x, E.yEnd], [E.x, ya], [xv, ya], [xv, yr], [xs, yr], [xs, yb]], E, o);
    if (k) { if (E.x < run.ends[0].x) { sc.pl([[E.x, ya], [run.ends[0].x, ya]], C_COND, o); sc.dot([run.ends[0].x, ya], o); } else sc.dot([E.x, ya], o); }
  });
}

/* ---- Extents and output -------------------------------------------------------------------- */
// The box a line of text takes, at the most the sheet letters it
function boxOf(p) {
  const w = tw(p.s, p.size) * 1.3;
  if (p.rot === -90) {
    // (reading up the page: its baseline on x, the letters to its left)
    const ya = p.anchor === 'end' ? p.y : p.anchor === 'middle' ? p.y - w / 2 : p.y - w;
    return [p.x - p.size * 0.8, ya, p.x + p.size * 0.25, ya + w];
  }
  const xa = p.anchor === 'end' ? p.x - w : p.anchor === 'middle' ? p.x - w / 2 : p.x;
  return [xa, p.y - p.size * 0.8, xa + w, p.y + p.size * 0.25];
}
function bboxOf(prims) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const p of prims) {
    if (p.t === 'pl' || p.t === 'pg') for (const q of p.pts) add(q[0], q[1]);
    else if (p.t === 'c') { add(p.c[0] - p.r, p.c[1] - p.r); add(p.c[0] + p.r, p.c[1] + p.r); }
    else if (p.t === 'pk') { add(p.x0, p.y0); add(p.x1, p.y1); }
    else if (p.t === 'tx') { const b = boxOf(p); add(b[0], b[1]); add(b[2], b[3]); }
  }
  if (!isFinite(x0)) return { x0: 0, y0: 0, x1: 10, y1: 10 };
  return { x0, y0, x1, y1 };
}

// Line weights for a file, in millimetres
const PW = cls => /sd-bus/.test(cls) ? 0.7 : /sd-cond|sd-cable/.test(cls) ? 0.35 : /sd-future/.test(cls) ? 0.25 : 0.25;
// st: the drawing style (drawstyle.js): the words as it writes them, its line weights in print
// stat: the class an owner's status draws it with (sheet.js), else none
export function sldSvg(prims, k, ox, oy, print, ts = 1, st = null, stat = null) {
  const X = x => f2(ox + x * k), Y = y => f2(oy + y * k);
  const P = pts => pts.map(q => X(q[0]) + ',' + Y(q[1])).join(' ');
  const out = [];
  const dat = p => p.o && !print ? ' data-o="' + esc(p.o) + '"' : '';
  const sw = cls => print ? ' stroke-width="' + (st ? pen(PW(cls), st) : PW(cls)) + '"' : '';
  const is = p => stat ? stat(p.o) : '';
  // The diagram's labels are written in capitals where they are made (upper()); the ratings and
  // notes as written. Both follow the style's words, units and decimal marker; mixed lettering
  // leaves them as they are made.
  const word = s => st ? say(s, Object.assign({}, st, { case: 'mixed' })) : s;
  for (const p of prims) if (p.t === 'pk' && !print) out.push('<rect class="sd-pick"' + dat(p) + ' x="' + X(p.x0) + '" y="' + Y(p.y0) + '" width="' + f2((p.x1 - p.x0) * k) + '" height="' + f2((p.y1 - p.y0) * k) + '"/>');
  for (const p of prims) {
    if (p.t === 'pl') out.push('<polyline class="' + p.cls + is(p) + '"' + dat(p) + ' points="' + P(p.pts) + '"' + sw(p.cls) + (p.dash === 'dd' ? ' stroke-dasharray="' + (print ? [2.4, 0.7, 0.4, 0.7].map(v => f2(v * k)).join(' ') : '6 2 1 2') + '"' : p.dash ? ' stroke-dasharray="' + (print ? f2(1.4 * k) + ' ' + f2(0.9 * k) : '3 2') + '"' : '') + '/>');
    else if (p.t === 'pg') out.push('<polygon class="' + p.cls + is(p) + '"' + dat(p) + ' points="' + P(p.pts) + '"/>');
    else if (p.t === 'c') out.push('<circle class="' + p.cls + is(p) + '"' + dat(p) + ' cx="' + X(p.c[0]) + '" cy="' + Y(p.c[1]) + '" r="' + f2(p.r * k) + '"' + (p.bare ? ' stroke="none"' : p.cls === 'sd-dot' ? '' : sw(p.cls)) + '/>');
    else if (p.t === 'tx') out.push('<text class="' + p.cls + '"' + dat(p) + ' x="' + X(p.x) + '" y="' + Y(p.y) + '" text-anchor="' + p.anchor + '" font-size="' + f2(p.size * k * ts) + '"' + (p.rot ? ' transform="rotate(' + p.rot + ' ' + X(p.x) + ' ' + Y(p.y) + ')"' : '') + '>' + esc(word(p.s)) + '</text>');
  }
  return out.join('');
}

/* ---- The key to the symbols, for the sheet's side column ----------------------------------- */
const KEY = [
  ['bus', 'Busbar'], ['cb', 'Circuit breaker'], ['cbo', 'Circuit breaker, normally open'], ['ds', 'Disconnector'],
  ['dso', 'Disconnector, normally open'], ['hyb', 'Hybrid switchgear module'], ['es', 'Earthing switch'], ['esc', 'Earthing switch, normally closed'],
  ['ct', 'Current transformer'], ['vt', 'Voltage transformer'], ['cvt', 'Capacitor voltage transformer'],
  ['sa', 'Surge arrester'], ['lt', 'Line trap'], ['line', 'Overhead line'], ['cse', 'Cable sealing end and cable'],
  ['gab', 'Busduct and gas-to-air bushing'],
  ['tx', 'Power transformer'], ['tx3', 'Three-winding transformer'], ['reactor', 'Shunt reactor'], ['capbank', 'Capacitor bank'], ['aux', 'Auxiliary transformer'],
  ['hfilter', 'Harmonic filter bank'], ['zig', 'Earthing transformer, zigzag'],
  ['pst', 'Phase-shifting transformer'],
  ['statcom', 'STATCOM'],
  ['syncon', 'Synchronous condenser'],
  ['future', 'Future bay'], ['ner', 'Neutral earthing resistor'], ['asc', 'Arc suppression coil'], ['prot', 'Protection or meter (device number)'],
  ['wd', 'Withdrawable, its isolating contacts'],
  ['is-ex', 'Existing'], ['is-fu', 'Future'], ['is-rm', 'To be removed'],
];
/* The rows of the key for the symbols used, from (x, y) down, at most maxH tall. */
export function sldKey(used, x, y, w, maxH, print, rowH = 5.4, fs = 2.4, st = null) {
  const sc = scene(), have = new Set(used);
  if (st) SYM = st.std === 'asme' ? 'ieee' : 'iec';
  const rows = KEY.filter(r => have.has(r[0]));
  const n = Math.min(rows.length, Math.max(0, Math.floor(maxH / rowH)));
  const s = 0.48, xs = x + 4;
  rows.slice(0, n).forEach(([k, name], i) => {
    const yc = y + i * rowH + rowH / 2 - 1;
    if (k === 'bus') sc.pl([[xs - 3.5, yc], [xs + 3.5, yc]], C_BUS);
    else if (['cb', 'ds', 'hyb'].includes(k)) series(sc, k, V(xs, yc, s), undefined, 0, true);
    else if (k === 'wd') { series(sc, 'cb', V(xs, yc, s), undefined, 0, true); plugs(sc, V(xs, yc, s)); }
    else if (['cbo', 'dso'].includes(k)) series(sc, k.slice(0, 2), V(xs, yc, s));
    else if (['ct', 'lt'].includes(k)) series(sc, k, V(xs, yc, s));
    else if (k === 'esc') shunt(sc, 'es', V(xs, yc - 2.4, s * 0.95), undefined, true);
    else if (['vt', 'cvt', 'sa', 'es'].includes(k)) shunt(sc, k, V(xs, yc - 2.4, s * 0.95));
    else if (k === 'line') { sc.pl([[xs, yc + 2], [xs, yc - 0.6]], C_COND); arrow(sc, xs, yc - 0.6, -1); }
    else if (k === 'cse') { sc.pl([[xs - 1.2, yc + 1.6], [xs + 1.2, yc + 1.6], [xs, yc - 0.3], [xs - 1.2, yc + 1.6]], C_EQ); sc.pl([[xs, yc - 0.3], [xs, yc - 2.4]], 'sd-cable sd-l'); }
    else if (k === 'gab') ductSym(sc, xs, yc + 2.2, -1, 0.32);
    else if (k === 'tx') txSym(sc, xs, yc - 2.6, 1, null, 'hv', null, 0.36);
    else if (k === 'tx3') tx3Sym(sc, xs - 1, yc - 2.4, 1, null, 'hv', null, 0.32);
    else if (k === 'pst') pstSym(sc, xs, yc - 2.6, 1, null, 'hv', null, 0.36);
    else if (k === 'zig') { sc.circ([xs, yc], 2.2, C_EQ); winding(sc, [xs, yc], 1.4, 'zn'); }
    else if (k === 'aux') { sc.circ([xs, yc - 1], 1.2, C_EQ); sc.circ([xs, yc + 0.8], 1.2, C_EQ); }
    else if (k === 'reactor') sc.pl(bumps(V(xs, yc - 1.8, s), 0, 7.5, 3), C_EQ);
    else if (k === 'statcom') statcomSym(sc, V(xs, yc - 2.5, 0.31), false);
    else if (k === 'capbank') { sc.pl([[xs - 1.8, yc - 0.4], [xs + 1.8, yc - 0.4]], C_EQ); sc.pl([[xs - 1.8, yc + 0.6], [xs + 1.8, yc + 0.6]], C_EQ); sc.pl([[xs, yc - 2], [xs, yc - 0.4]], C_EQ); sc.pl([[xs, yc + 0.6], [xs, yc + 2]], C_EQ); }
    else if (k === 'syncon') machineSym(sc, [xs, yc], 2.2);
    else if (k === 'hfilter') filterSym(sc, xs - 0.6, yc - 2.5, 1, { ftype: 'hp', conn: '' }, undefined, 0.4);
    else if (k.startsWith('is-')) { sc.pl([[xs - 3.5, yc], [xs + 3.5, yc]], 'sd-cond sd-l sd-' + k); if (k === 'is-rm') sc.pl([[xs - 1.2, yc - 1.2], [xs + 1.2, yc + 1.2]], 'sd-rmx'), sc.pl([[xs - 1.2, yc + 1.2], [xs + 1.2, yc - 1.2]], 'sd-rmx'); }
    else if (k === 'future') sc.pl([[xs, yc + 2.2], [xs, yc - 2.2]], 'sd-future sd-l');
    else if (k === 'ner') { sc.pl([[xs - 0.8, yc - 2], [xs + 0.8, yc - 2], [xs + 0.8, yc + 1], [xs - 0.8, yc + 1], [xs - 0.8, yc - 2]], C_EQ); sc.pl([[xs, yc + 1], [xs, yc + 2.2]], C_EQ); }
    else if (k === 'asc') { sc.pl(bumps(V(xs, yc - 2, 1), 0, 3, 3), C_EQ); sc.pl([[xs, yc + 1], [xs, yc + 2.2]], C_EQ); }
    else if (k === 'prot') { sc.circ([xs, yc], 2.1, C_EQ); sc.txt(xs, yc + 0.6, '87', 1.7, 'sd-s', 'middle'); }
    sc.txt(x + 11, yc + fs * 0.35, name, fs, 'sd-s', 'start');
  });
  void w;
  return { svg: sldSvg(sc.prims, 1, 0, 0, print, 1, st), h: n * rowH, more: rows.length - n };
}
