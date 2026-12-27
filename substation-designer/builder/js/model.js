/* The design: everything the reader builds, as plain JSON. This is what the mini cache, a saved
   file and Undo keep, so its keys are kept for good (see CLAUDE.md, "Change an existing tool with
   the least damage"): a new field defaults to the way things worked before it, and normalise()
   reads any older or partial design without throwing.

   design { v, meta, site, draw, yards[], items[], seq }
   yard   { id, name, kv, Um, LI, SI, x, y, rot, scheme, dsType, busType, indoor?, cbType?, std?, fig{}, kinds?{}, clr{}, buses[], bays[] }
          kv, Um, LI, SI: any figure (classes.js); clr: the basis, and any clearance typed over it (mm)
          fig: layout figures typed over the voltage's own; kinds: W and p by kind of bay
          std: the named standard they came from, kept in d.stds (standards.js)
          rot: the way its busbars run, degrees anticlockwise from east, any angle; x, y: where column 1 starts on them
          bends: [{ at, deg, run? }]  where they turn: before column at, by deg to the left (less than
          0, to the right), straight for run metres each side of the corner (absent, the least there is
          room in); see ground()
          free: [bay...]  equipment that stands on its own, clear of the columns: groups of kind
          'free' with free { u, s, rot } (metres along and across the yard's own axes, and the way the
          group runs in them) in place of a column
   bus    { id, name, s, z?, type?, from?, to? }          from/to: column range it covers, else every bay on it
   bay    { id, name, kind, col, side, inline?, span?, end?, bus?, feeds?{item, w}, feedA?{item, w}, eq[] }
          (feedA: on a breaker-and-a-half diameter, the plant on its circuit A, before bus 1)
                         end: 1 or -1, the bay stands at that end of its busbar (bus), in line with
                         it (1 past its last column, -1 before its first); absent, across it at col
                         flip: true, its phases taken off the busbars the other way round
   el     { id, type, x, dy?, rot, desig, bus?, link?{from, len?}, entry?, diag?, P{} }
                         dy: set off the bay's centre line, across it (m); absent, on it
                         entry: a gantry or sealing end's line comes from this true bearing; absent, straight out
                         diag: true, a bus disconnector kept on the diagonal whatever stands close to
                         it; absent, on it where its poles have room
   item   { id, type, x, y, rot, desig, name?, P{}, yard? }
   st     on a yard, bus, bay, el or item: 'ex' existing, 'fu' future, 'rm' to be removed, 'new'
                         (status.js); absent, as what it belongs to, and new where nothing says
   pin    on the same, true: it is not to be moved (pins.js); absent, it may be
   nb     'ask' or 'never': what the neighbours of a change do; absent, they move to keep their
                         clearances (pins.js, refit.js)
   accept [{ key, why, by, date, title, text }]  the findings accepted with a reason (findings.js)
   arr    { np?[], nw?[], fresh? }  the single line diagram drawn ahead of the plan: what it changed
                         (np) and added (nw) that the plan has not laid out yet; absent, none
   site   { W, D, fence, fenceH, gateSide, gatePos, gateW, north, e0?, n0?, ..., land?, fenceLine?, gateEdge?, geo?, raw?, watch? }
          e0, n0: the land's south-west corner on the designer's own grid; absent, 0, 0
          land, fenceLine: outlines of any shape (plot.js); without them the land is W by D and
          the fence is set in from it by fence, as before they existed
          fenceH, gateSide, gatePos, gateW, gateEdge, fenceLine: the fence and its main gate, read off
          the fence and gate items (perimeter.js mirror). Before version 4 they were the fence itself,
          and the items are made from them; raw, true while a design has only them (the generator)
          watch: true, an older design whose lighting and cameras, once drawn by themselves, are
          still to be put down as items (perimeter.js placeWatch, once it is laid out)          */

import { CLASSES, classOf, yardClass, levelsFor, ratingsOf, umFor, safety, CLR, BASES, KV_MAX } from './classes.js';
import { DEFS, resolveParams } from './library.js';
import { endsOf, setEnds, paramsOf } from './net.js';
import { cleanPg, settleLand } from './plot.js';
import { lay, mirror } from './perimeter.js';
import { cleanStyle } from './drawstyle.js';
import { windOf, isTx, resistorsOf } from './windings.js';
import { cleanWire } from './parts/connection.js';
import { portalCw, strainLen } from './parts/structures.js';
import { isStatus } from './status.js';
import { cleanAccept } from './findings.js';
import { cleanStandard } from './standards.js';
import { cleanMarks } from './marks.js';
import { cleanSheetSet, viewIn, pruneSheets } from './sheetset.js';
import { cleanUnder } from './underlay.js';

/* 2: a line trap sits on the coupled phases only (P.phases, two by default); a design from
   before it, without that key, keeps a trap on all three phases. */
/* 4: the fence, the gates, the lighting poles and the cameras are items. */
export const VERSION = 4;

export const SCHEMES = {
  sbb: 'Single busbar',
  sbbs: 'Single busbar, sectionalised',
  dbb: 'Double busbar',
  mtb: 'Main and transfer busbar',
  bh: 'Breaker and a half',
  dbrk: 'Double breaker',
  ring: 'Ring (mesh)',
  own: 'Own arrangement',
};
/* The schemes switched by diameters: breakers in series between two busbars with the circuits
   teed off between them, three in a breaker and a half, two in a double breaker (one circuit each)
   and two or three in a ring, which is two diameters closed by the busbars at their ends, each
   busbar a corner of the ring that takes a circuit of its own (y.nb). */
export const isDiam = y => !!y && !y.indoor && (y.scheme === 'bh' || y.scheme === 'dbrk' || y.scheme === 'ring');
export const breakersOf = y => y.scheme === 'dbrk' ? 2 : y.scheme === 'ring' ? (+y.nb === 3 ? 3 : 2) : 3;
/* A main and transfer yard's transfer busbar runs behind the main one, or (y.tbus 'past') past the
   bays: each bay goes on from its line side disconnector to one more on the transfer busbar, and its
   circuit leaves by a span from the point between them. */
export const isPast = y => !!y && !y.indoor && y.scheme === 'mtb' && y.tbus === 'past';
// A bay that is a diameter: tied to two busbars, the breakers between them (a ring's other bays
// are circuits on its busbars)
export const diamBay = (y, bay) => isDiam(y) && !!bay && new Set(bay.eq.filter(e => e.bus && !e.link).map(e => e.bus)).size > 1;
/* Where a diameter's circuit tees off: past the first breaker's run (A, before the first busbar) or
   before the last breaker's (B, past the second); the same point between two breakers. */
export function teeOf(eq, side) {
  const run = eq.filter(e => !e.bus && !e.link && DEFS[e.type] && DEFS[e.type].role === 'series').sort((a, b) => a.x - b.x);
  const brk = run.map((e, i) => e.type === 'cb' || e.type === 'cbdt' || e.type === 'hyb' ? i : -1).filter(i => i >= 0);
  // (a hybrid module holds its own disconnector: the piece before it, not the one before that)
  const k = brk.length < 2 ? -1 : brk[side === 'A' ? 1 : brk.length - 1];
  return k < 0 ? null : run[k - (run[k].type === 'hyb' ? 1 : 2)] || null;
}

// A new design: its land, fenced, with a gate in the fence and nothing in it yet
export const blankDesign = () => lay(bareDesign());
// The same with the fence and the gate as the site's keys alone, for the generator to work on
export function bareDesign() {
  return {
    v: VERSION,
    meta: { title: 'New substation', project: '', client: '', dwg: 'SD-001', drawn: '', checked: '', approved: '', date: today(), status: 'Concept, not for construction', site: '', designed: '' },
    site: { W: 120, D: 90, fence: 3, fenceH: 2.5, gateSide: 's', gatePos: 0.5, gateW: 6, north: 0, Rs: 24, rho: 100, mesh: 0, ew: 'none', raw: true },
    // (ew: no shield wire but those run by hand. A saved design without the key has the ones it was
    // drawn with, normalise)
    // A new design leaves the earth grid off the drawings (draw.egrid false); a saved one without
    // the key keeps it on, as it was drawn (normalise)
    draw: { sheet: 'A1', scale: 0, dims: true, labels: true, sheetOn: true, clear: true, levels: true, cl: true, prot: false, egrid: false },
    yards: [], items: [], seq: 1,
  };
}

export function today() {
  const d = new Date(), p = n => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

// A bay that stands at an end of its busbar, in line with it, rather than across it at a column
export const isEnd = b => !!b && !b.inline && (b.end === 1 || b.end === -1);
// Where a bay falls among the columns: a bay at a busbar's end goes half a column past that end
export function colOf(y, b) {
  if (!isEnd(b)) return b.col;
  const plain = y.bays.filter(v => !v.inline && !isEnd(v)).map(v => v.col), u = y.buses.find(v => v.id === b.bus) || y.buses[0];
  if (b.end < 0) return (u && u.from != null ? u.from : plain.length ? Math.min(...plain) : 0) - 0.5;
  return (u && u.to != null ? u.to : plain.length ? Math.max(...plain) : 0) + 0.5;
}

export function nextId(d, prefix) { d.seq = (d.seq || 1) + 1; return prefix + d.seq; }

// The figures a yard is laid out with: its class defaults, then the reader's own. Its ratings
// (Ir, Irf, Ik, tk, see ratingsOf) ride along, so a part's rating defaults can read them from c.
export function figs(yard) {
  const c = Object.assign({}, classOf(yard.kv, yard.Um > 40.5 ? yard.Um : 0));
  c.kv = yard.kv; c.Um = yard.Um || c.Um; c.LI = yard.LI || c.LI; c.SI = yard.SI != null ? yard.SI : c.SI;
  c.clr = yard.clr || {};
  Object.assign(c, ratingsOf(c.Um));
  const f = yard.fig || {};
  for (const k of ['p', 'W', 'pitch', 'sup', 'ins', 'busZ', 'spanZ', 'bp', 'cond', 'tube', 'Ir', 'Irf', 'Ik', 'tk']) if (isFinite(f[k]) && f[k] > 0) c[k] = +f[k];
  c.dsType = yard.dsType || 'cb';
  c.busType = yard.busType || 'strung';
  if (c.busType === 'stacked' && yard.kv) Object.assign(c, stackFigs(yard, f.bp, c.busZ));
  c.basis = (yard.clr && yard.clr.basis) || 'iec';
  return c;
}

/* A busbar with its phases one above another on poles: bv the height between two phases, arm how far
   the conductors stand off the poles, and bp how far the bays' disconnectors stand off the
   conductors, clear of the poles (in place of a flat busbar's phase spacing across the bay). */
function stackFigs(yard, h, bz) {
  const sf = safety(yard), N = sf.N / 1000, bv = h > 0 ? +h : Math.ceil((sf.Npp / 1000 + 0.35) * 20) / 20;
  const arm = Math.ceil((N + 0.17 + 0.011 * (bz + bv + 0.45)) * 20) / 20;   // (N past the pole at its foot: layout.js stackedBus)
  return { bv, arm, bp: Math.ceil((arm + N + 0.6) * 20) / 20 };
}

/* The figures of one bay: its switchyard's, with the width and the phase spacing typed on it (bay.W,
   bay.p) or given to its kind (yard.kinds). A bus section has the busbars' own. */
const ownFig = (y, b, k) => +b[k] > 0 ? +b[k] : y.kinds && y.kinds[b.kind] && y.kinds[b.kind][k] > 0 ? y.kinds[b.kind][k] : 0;
export function bayFigs(y, b, c = figs(y)) {
  const W = b.inline || y.indoor ? 0 : ownFig(y, b, 'W'), p = b.inline || y.indoor ? 0 : ownFig(y, b, 'p');
  return W || p ? Object.assign({}, c, { W: W || c.W, p: p || c.p }) : c;
}
/* The columns of a switchyard along its busbars, each as wide as the wider of the bays in it (front
   and back): edge(i) where column i starts, mid(i) its centre line, w(i) its width, at(u) the column a
   place falls in, c(i) the figures of the bays in it (their widest phase spacing), key what they are. */
export function colGrid(y, c = figs(y)) {
  const own = new Map();
  if (!y.indoor) for (const b of y.bays) if (!b.inline && !isEnd(b)) { const f = bayFigs(y, b, c), o = own.get(b.col); own.set(b.col, o ? { W: Math.max(o.W, f.W), p: Math.max(o.p, f.p) } : { W: f.W, p: f.p }); }
  // (a bus section with a length of its own, shared out over its columns)
  if (!y.indoor) for (const b of y.bays) if (b.inline && +b.W > 0) for (let i = 0; i < (b.span || 1); i++) own.set(b.col + i, { W: +b.W / (b.span || 1), p: c.p });
  const odd = [...own].filter(v => Math.abs(v[1].W - c.W) > 1e-6).map(([i, f]) => [i, f.W - c.W]);
  const w = i => own.has(i) ? own.get(i).W : c.W;
  const edge = i => odd.reduce((u, [k, dw]) => k >= 0 && k < i ? u + dw : k < 0 && k >= i ? u - dw : u, i * c.W);
  const at = u => { let i = Math.floor(u / c.W + 1e-9); while (edge(i) > u + 1e-9) i--; while (edge(i + 1) <= u + 1e-9) i++; return i; };
  return { edge, mid: i => edge(i) + w(i) / 2, w, at, even: !odd.length, key: odd.length ? JSON.stringify(odd) : '', c: i => own.has(i) && (own.get(i).W !== c.W || own.get(i).p !== c.p) ? Object.assign({}, c, own.get(i)) : c };
}

/* ---- The ground a switchyard stands on --------------------------------------------------------
   u runs along the busbars from the start of column 0 and s across them. Straight, that is one frame,
   turned y.rot; where the busbars bend it is a leg on each side of the bend, u going on from one to
   the next as the columns do, the corner itself lying between them. */
const R2 = v => Math.round(v * 100) / 100, D2R = Math.PI / 180;
export const deg360 = a => ((R2(a) % 360) + 360) % 360;
// The bends of a yard that part two of its columns, in order (one inside a bus section, at its far side)
export function bendsOf(y) {
  if (y.indoor || !y.bends || !y.bends.length) return [];
  const cols = y.bays.filter(b => !isEnd(b)).flatMap(b => [b.col, b.col + (b.inline ? b.span || 1 : 1) - 1]).concat(y.buses.flatMap(u => [u.from, u.to]).filter(v => v != null));
  const lo = Math.min(...cols), hi = Math.max(...cols), out = [];
  for (const b of y.bends.slice().sort((p, q) => p.at - q.at)) {
    const over = y.bays.find(v => v.inline && b.at > v.col && b.at < v.col + (v.span || 1)), at = over ? over.col + (over.span || 1) : b.at;
    if (b.deg && at > lo && at <= hi && !out.some(v => v.at === at)) out.push(Object.assign({}, b, { at }));
  }
  return out;
}
/* How far the busbars run from the last column to the corner, and on from it to the next column: on
   the inside of the bend the end structures of the two legs stand clear of each other, and the span
   across the corner takes a full strain string at each end. */
export function bendRun(y, b, c = figs(y)) {
  const half = Math.abs(b.deg) / 2 * D2R, sg = Math.sign(b.deg), sf = safety(y), cw = portalCw(c.Um);
  const least = Math.max(1.5, ...y.buses.map(u => {
    const strung = !['tubular', 'rack'].includes(u.type || y.busType), s = sg * u.s + c.bp;
    if (!strung) return Math.max(0, s + 0.6) * Math.tan(half) + 1.2;
    return Math.max(Math.max(0, s + Math.max(1.8, sf.N / 1000 + cw / 2 + 0.5) / Math.cos(half) + cw) * Math.tan(half) + 0.6, s * Math.tan(half) + (strainLen(c.Um) + cw / 2 + 0.6) / Math.cos(half));
  }));
  return { least: R2(least), run: Math.max(R2(least), +b.run || 0) };
}
export function ground(y, gr = colGrid(y)) {
  const legs = [{ O: [y.x, y.y], deg: y.rot, col: -Infinity, u0: -Infinity, u1: Infinity }], bends = bendsOf(y);
  if (bends.length) {
    const c = figs(y);
    for (const b of bends) {
      const L = legs[legs.length - 1], U = gr.edge(b.at), t = bendRun(y, b, c).run, a = L.deg * D2R, deg = L.deg + b.deg, r = deg * D2R;
      const C = [L.O[0] + (U + t) * Math.cos(a), L.O[1] + (U + t) * Math.sin(a)];
      L.u1 = U; L.corner = C; L.run = t;
      legs.push({ O: [C[0] + (t - U) * Math.cos(r), C[1] + (t - U) * Math.sin(r)], deg, col: b.at, u0: U, u1: Infinity, back: t });
    }
  }
  for (const L of legs) { L.c = Math.cos(L.deg * D2R); L.s = Math.sin(L.deg * D2R); }
  const pick = f => { let k = legs.length - 1; while (k > 0 && !f(legs[k])) k--; return k; };
  // (the leg a place along the busbars, or a column, is on)
  const legAt = u => pick(L => L.u0 <= u + 1e-6), legOf = col => pick(L => L.col <= col);
  const at = (u, s, k = legAt(u)) => { const L = legs[k]; return [L.O[0] + u * L.c - s * L.s, L.O[1] + u * L.s + s * L.c]; };
  const on = (L, x, z) => [(x - L.O[0]) * L.c + (z - L.O[1]) * L.s, -(x - L.O[0]) * L.s + (z - L.O[1]) * L.c];
  // A place on the site as [u, s, leg]: of the leg whose columns it is abreast of, else the nearest
  const us = (x, z) => {
    if (legs.length === 1) return [...on(legs[0], x, z), 0];
    let best = null;
    legs.forEach((L, k) => {
      const [u, s] = on(L, x, z), off = Math.max(0, L.u0 - (L.back || 0) - u, u - L.u1 - (L.run || 0)), w = off * 1000 + Math.abs(s);
      if (!best || w < best.w) best = { w, r: [u, s, k] };
    });
    return best.r;
  };
  // The way a leg runs (degrees), and a step du, ds in its directions on the site
  const step = (du, ds, k = 0) => [du * legs[k].c - ds * legs[k].s, du * legs[k].s + ds * legs[k].c];
  return { gr, legs, legAt, legOf, at, us, on: (k, x, z) => on(legs[k], x, z), step, deg: k => legs[k].deg, straight: legs.length === 1 };
}
/* What stands at a bay, taken where the bay went: from its leg of the ground G0 to its leg of G1, du
   on along the busbars, turned as the leg is. Changes { x, y, rot } in place. */
export function carryOver(o, G0, k0, G1, k1, du = 0) {
  const [u, s] = G0.on(k0, o.x, o.y), p = G1.at(u + du, s, k1), turn = G1.deg(k1) - G0.deg(k0);
  o.x = R2(p[0]); o.y = R2(p[1]);
  if (turn) o.rot = deg360((o.rot || 0) + turn);
}
// The way a bay runs out from the busbars (degrees)
export const bayDeg = (y, b, G = ground(y)) => G.deg(G.legOf(b.col)) + (b.side > 0 ? 90 : -90);

/* ---- Equipment that stands on its own -------------------------------------------------------- */
export const isFree = b => !!b && !!b.free;
// Every bay of a switchyard, with what stands on its own in it
export const allBays = y => (y.free && y.free.length ? y.bays.concat(y.free) : y.bays);
// Where a group stands on the site, and the way it runs (degrees): it keeps its place in the yard's
// own axes, whatever its columns do
export function freeAt(y, b) {
  const a = y.rot * D2R, { u, s, rot } = b.free;
  return { p: [y.x + u * Math.cos(a) - s * Math.sin(a), y.y + u * Math.sin(a) + s * Math.cos(a)], deg: y.rot + rot };
}
// The same turned round: the group stood at a place of the site, running a way
export function setFree(y, b, p, deg) {
  const a = y.rot * D2R, dx = p[0] - y.x, dy = p[1] - y.y;
  b.free = { u: R2(dx * Math.cos(a) + dy * Math.sin(a)), s: R2(-dx * Math.sin(a) + dy * Math.cos(a)), rot: deg360(deg - y.rot) };
}

// The insulation of a voltage in the design, for plant that stands in no bay: a switchyard's of that
// voltage, or its class's
export function insulationAt(d, kv) {
  const y = d && d.yards.find(v => Math.abs(v.kv - kv) < 0.005) || d && d.yards.find(v => !v.indoor && Math.abs(v.kv - kv) < 0.06 * kv);
  if (y) return { kv, Um: y.Um, LI: y.LI, SI: y.SI, clr: y.clr || {}, std: y.std };
  const c = classOf(kv);
  return { kv, Um: c.Um, LI: c.LI, SI: c.SI, clr: {} };
}

export function newYard(d, kv, opts = {}) {
  const c = yardClass(kv), top = levelsFor(c.Um).slice(-1)[0];
  const y = {
    id: nextId(d, 'y'), name: opts.name || (kv + ' kV switchyard'), kv: c.kv, Um: c.Um, LI: top.LI, SI: top.SI,
    x: opts.x != null ? opts.x : 20, y: opts.y != null ? opts.y : 40, rot: opts.rot || 0,
    scheme: opts.scheme || 'sbb', dsType: opts.dsType || 'cb', busType: opts.busType || 'strung',
    fig: {}, clr: { basis: 'iec' }, buses: [], bays: [],
  };
  return y;
}

export function newEl(d, type, x, extra = {}) {
  const defn = DEFS[type];
  return Object.assign({ id: nextId(d, 'e'), type, x: Math.round(x * 100) / 100, rot: 0, desig: defn ? defn.desig : '', P: {} }, extra);
}

/* Read any design (the cache, a file, an old version) into the current shape. Unknown keys are
   dropped, missing ones take their defaults, and nothing here throws on bad input. */
export function normalise(src) {
  if (!src || typeof src !== 'object') return blankDesign();
  const d = bareDesign();
  const num = (v, def) => (isFinite(+v) && v !== null && v !== '' ? +v : def);
  const str = (v, def) => (typeof v === 'string' ? v : def);
  Object.keys(d.meta).forEach(k => { if (src.meta && typeof src.meta[k] === 'string') d.meta[k] = src.meta[k]; });
  if (src.site) {
    const s = src.site;
    d.site.W = Math.max(10, num(s.W, d.site.W)); d.site.D = Math.max(10, num(s.D, d.site.D));
    d.site.fence = Math.max(0, num(s.fence, d.site.fence)); d.site.fenceH = Math.max(1, num(s.fenceH, d.site.fenceH));
    d.site.gateSide = ['n', 's', 'e', 'w'].includes(s.gateSide) ? s.gateSide : 's';
    d.site.gatePos = Math.min(1, Math.max(0, num(s.gatePos, 0.5)));
    d.site.gateW = Math.max(0, num(s.gateW, 6)); d.site.north = num(s.north, 0);
    for (const k of ['e0', 'n0']) if (num(s[k], 0)) d.site[k] = num(s[k], 0);
    d.site.Rs = Math.min(60, Math.max(5, num(s.Rs, 24)));
    if (s.peaks === false) d.site.peaks = false;
    // The shield wires: none but those run by hand (ew 'none'), strung between the structures (ewLink),
    // or, with neither key, each structure's own, as every design had before ew
    if (s.ew !== 'none' || s.ewLink === true) delete d.site.ew;
    if (s.ewLink === true) d.site.ewLink = true;
    d.site.rho = Math.min(10000, Math.max(5, num(s.rho, 100)));
    d.site.mesh = num(s.mesh, 0) > 0 ? Math.min(20, Math.max(2, num(s.mesh, 0))) : 0;
    if (num(s.If, 0) > 0) d.site.If = Math.min(100, num(s.If, 0));
    // An outline of any shape for the land or the fence (plot.js); a bad one is left out
    const land = cleanPg(s.land), fl = cleanPg(s.fenceLine);
    if (land) d.site.land = land;
    if (fl) d.site.fenceLine = fl;
    if (isFinite(+s.gateEdge) && s.gateEdge !== null && s.gateEdge !== '' && +s.gateEdge >= 0) d.site.gateEdge = Math.round(+s.gateEdge);
    if (s.geo && isFinite(+s.geo.lat) && isFinite(+s.geo.lon) && Math.abs(+s.geo.lat) <= 90 && Math.abs(+s.geo.lon) <= 360) d.site.geo = { lat: +s.geo.lat, lon: +s.geo.lon, a: num(s.geo.a, 0) };
  }
  if (!src.draw) delete d.draw.egrid;
  if (src.draw) {
    const w = src.draw;
    // (B to E: the ANSI sizes, for a sheet to ASME)
    d.draw.sheet = ['A0', 'A1', 'A2', 'A3', 'B', 'C', 'D', 'E', 'auto'].includes(w.sheet) ? w.sheet : 'A1';
    d.draw.scale = num(w.scale, 0);
    for (const k of ['dims', 'labels', 'sheetOn', 'clear', 'levels', 'cl', 'prot']) if (typeof w[k] === 'boolean') d.draw[k] = w[k];
    if (w.egrid !== false) delete d.draw.egrid;   // the earth grid left off the drawings; on unless said
    if (w.tl === true) d.draw.tl = true;            // the lines outside the fence drawn; off unless said
    if (w.phases === 'RWB' || w.phases === 'RST' || w.phases === 'ABC') d.draw.phases = w.phases;
    // The drawing style (drawstyle.js): the standard, language, units, lettering, weights,
    // colours and what the sheet carries; each absent key draws as before it existed
    cleanStyle(w, d.draw);
  }
  const v1 = !(num(src.v, 1) >= 2);
  let maxId = 1;
  // (what it is to the site, status.js, and whether it may be moved, pins.js)
  const mark = (o, s) => { if (s && isStatus(s.st)) o.st = s.st; if (s && s.pin === true) o.pin = true; return o; };
  const seen = id => { const n = parseInt(String(id).replace(/\D/g, ''), 10); if (n > maxId) maxId = n; return id; };
  for (const y of Array.isArray(src.yards) ? src.yards : []) {
    if (!y || typeof y !== 'object') continue;
    const c = yardClass(Math.min(KV_MAX, Math.max(1, num(y.kv, 132)))), Um = Math.min(1200, Math.max(1, num(y.Um, umFor(c.kv)))), top = levelsFor(Um).slice(-1)[0];
    const yard = mark({
      id: seen(str(y.id, 'y' + (++maxId))), name: str(y.name, c.kv + ' kV switchyard'), kv: c.kv, Um,
      LI: num(y.LI, top.LI), SI: Um > 245 ? num(y.SI, top.SI) : 0, x: num(y.x, 20), y: num(y.y, 40), rot: deg360(num(y.rot, 0)),
      scheme: SCHEMES[y.scheme] ? y.scheme : 'sbb', ...(y.scheme === 'ring' && +y.nb === 3 ? { nb: 3 } : {}), ...(y.scheme === 'mtb' && y.tbus === 'past' ? { tbus: 'past' } : {}), dsType: ['cb', 'db', 'vb', 'pg', 'kn'].includes(y.dsType) ? y.dsType : 'cb',
      busType: ['tubular', 'stacked', 'rack'].includes(y.busType) ? y.busType : 'strung',
      fig: {}, clr: { basis: y.clr && BASES[y.clr.basis] ? y.clr.basis : 'iec' }, buses: [], bays: [],
    }, y);
    if (y.indoor === 'mc' || y.indoor === 'gis') yard.indoor = y.indoor;   // indoor switchgear (indoor.js); absent, an outdoor switchyard
    if (y.cbType === 'cbdt') yard.cbType = 'cbdt';   // the breakers chosen for a yard with none yet (edit.js yardBreaker); absent, live tank
    if (yard.indoor) { yard.SI = 0; if (!str(y.name, '')) yard.name = c.kv + ' kV switchgear'; }
    if (y.fig && typeof y.fig === 'object') for (const k of Object.keys(y.fig)) if (isFinite(+y.fig[k]) && +y.fig[k] > 0) yard.fig[k] = +y.fig[k];
    if (y.clr) { for (const k of Object.keys(CLR)) if (isFinite(+y.clr[k]) && +y.clr[k] > 0) yard.clr[k] = +y.clr[k]; if (str(y.clr.ref, '')) yard.clr.ref = y.clr.ref.slice(0, 120); }
    // What each kind of bay has its own width and phase spacing by, and the standard it all came from
    if (y.kinds && typeof y.kinds === 'object') for (const [k, v] of Object.entries(y.kinds)) { const q = {}; for (const f of ['W', 'p']) if (v && num(v[f], 0) > 0) q[f] = num(v[f], 0); if (Object.keys(q).length) (yard.kinds = yard.kinds || {})[k] = q; }
    if (str(y.std, '')) yard.std = y.std;
    for (const b of Array.isArray(y.buses) ? y.buses : []) {
      if (!b) continue;
      const bus = mark({ id: seen(str(b.id, 'u' + (++maxId))), name: str(b.name, 'Bus'), s: num(b.s, 0) }, b);
      if (isFinite(+b.z) && b.z !== null && b.z !== '') bus.z = +b.z;
      if (b.type === 'tubular' || b.type === 'strung') bus.type = b.type;
      if (isFinite(+b.from) && b.from !== null) bus.from = Math.round(+b.from);
      if (isFinite(+b.to) && b.to !== null) bus.to = Math.round(+b.to);
      yard.buses.push(bus);
    }
    const readBay = b => {
      const bay = { id: seen(str(b.id, 'b' + (++maxId))), name: str(b.name, 'Bay'), kind: str(b.kind, 'custom'), col: Math.round(num(b.col, 0)), side: num(b.side, 1) < 0 ? -1 : 1, eq: [] };
      mark(bay, b);
      for (const k of ['W', 'p']) if ((k === 'W' || (!bay.inline && !b.inline)) && num(b[k], 0) > 0) bay[k] = Math.min(200, num(b[k], 0));   // (its own width and phase spacing; a bus section's length)
      // (a longer piece of busbar in front of a gas-insulated bay of an indoor board, m; absent, none)
      if (yard.indoor && num(b.gap, 0) > 0) bay.gap = Math.min(20, num(b.gap, 0));
      if (b.inline) { bay.inline = true; bay.bus = str(b.bus, ''); bay.span = Math.max(1, Math.round(num(b.span, 1))); }
      // At an end of its busbar, in line with it; absent, across the busbar at its column, as before the field
      else if (+b.end === 1 || +b.end === -1) { bay.end = +b.end; bay.bus = str(b.bus, ''); }
      // (by: the conductor that connects them, where one is run by hand: conductors.js)
      for (const k of ['feeds', 'feedA']) if (b[k] && b[k].item) bay[k] = Object.assign({ item: String(b[k].item), w: windOf(b[k].w) }, typeof b[k].by === 'string' ? { by: b[k].by } : {});
      // Its phases taken off the busbars the other way round (layout.js; a yard without busbars has none to turn)
      if (b.flip === true && !b.inline) bay.flip = true;
      // Which way it leaves its busbar on the single line diagram, -1 up or 1 down, where the reader
      // turned it; absent, the way the diagram draws its kind, as before the field (sld.js)
      if (+b.sldDir === 1 || +b.sldDir === -1) bay.sldDir = +b.sldDir;
      for (const e of Array.isArray(b.eq) ? b.eq : []) {
        if (!e || !DEFS[e.type] || DEFS[e.type].kind !== 'bay') continue;
        const el = { id: seen(str(e.id, 'e' + (++maxId))), type: e.type, x: num(e.x, 0), rot: +e.rot === 180 ? 180 : 0, desig: str(e.desig, DEFS[e.type].desig), P: cleanP(e.type, e.P) };
        mark(el, e);
        if (v1 && e.type === 'lt' && !('phases' in el.P)) el.P.phases = 'all';
        if (e.otherEndP && (e.type === 'gantry' || e.type === 'cse')) el.otherEndP = cleanP(e.type === 'gantry' ? 'cse' : 'gantry', e.otherEndP);
        if (e.bus) el.bus = String(e.bus);
        // Set off the bay's centre line, across the bay (m); absent, on it, as before the field
        if (isFinite(+e.dy) && e.dy !== null && e.dy !== '' && Math.abs(+e.dy) >= 0.005) el.dy = Math.max(-30, Math.min(30, Math.round(+e.dy * 100) / 100));
        // Kept on the diagonal under its busbar whatever stands next to it (refit.js); absent, on it
        // where its poles have room, as before the field
        if (e.diag === true && e.type === 'ds' && e.bus) el.diag = true;
        if (e.link && e.link.from) el.link = Object.assign({ from: String(e.link.from) }, num(e.link.len, 0) > 0 ? { len: Math.min(300, num(e.link.len, 0)) } : {});   // (len: how far off the span's inner gantry stands; absent, just past its drop)
        // Where the line or cable this end takes comes from (a gantry or sealing end where the circuit
        // leaves the site): a true bearing, degrees clockwise from north; absent, straight out of
        // the bay, as every design before the field
        if (e.entry !== null && e.entry !== '' && e.entry !== undefined && isFinite(+e.entry) && (e.type === 'gantry' || e.type === 'cse')) el.entry = ((Math.round(+e.entry) % 360) + 360) % 360;
        bay.eq.push(el);
      }
      const runs = cleanRuns(b.runs);
      if (runs) bay.runs = runs;
      return bay;
    };
    for (const b of Array.isArray(y.bays) ? y.bays : []) if (b) yard.bays.push(readBay(b));
    // What stands on its own, and where the busbars turn
    if (!yard.indoor) {
      const free = (Array.isArray(y.free) ? y.free : []).filter(b => b && b.free && Array.isArray(b.eq) && b.eq.length).map(b => {
        const g = readBay(b);
        for (const k of ['feeds', 'feedA', 'inline', 'end', 'bus', 'span', 'sldDir']) delete g[k];
        for (const e of g.eq) { delete e.bus; delete e.link; delete e.diag; }
        return Object.assign(g, { kind: 'free', col: 0, side: 1, free: { u: num(b.free.u, 0), s: num(b.free.s, 0), rot: deg360(num(b.free.rot, 0)) } });
      }).filter(g => g.eq.length);
      if (free.length) yard.free = free;
      const turns = (Array.isArray(y.bends) ? y.bends : []).filter(b => b && isFinite(+b.at) && Math.abs(num(b.deg, 0)) >= 1)
        .map(b => Object.assign({ at: Math.round(+b.at), deg: Math.max(-135, Math.min(135, R2(+b.deg))) }, num(b.run, 0) > 0 ? { run: Math.min(500, num(b.run, 0)) } : {}));
      if (turns.length) yard.bends = turns.sort((p, q) => p.at - q.at);
    }
    d.yards.push(yard);
  }
  const bends = [];
  for (const it of Array.isArray(src.items) ? src.items : []) {
    if (!it || !DEFS[it.type] || DEFS[it.type].kind !== 'item') continue;
    const item = { id: seen(str(it.id, 'i' + (++maxId))), type: it.type, x: num(it.x, 0), y: num(it.y, 0), rot: num(it.rot, 0), desig: str(it.desig, DEFS[it.type].desig), P: cleanP(it.type, it.P, num(src.v, 1)) };
    mark(item, it);
    if (typeof it.name === 'string') item.name = it.name;
    for (const { k } of resistorsOf(it.type)) if (typeof it[k] === 'string') item[k] = it[k];
    if (isTx(it.type) && typeof it.et === 'string') item.et = it.et;
    if (it.yard) item.yard = String(it.yard);
    // Where the reader moved it to on the single line diagram, from its place there by what it is on
    // (sld.js movedBy); absent, in its place, as before the field
    if (it.sldAt && typeof it.sldAt === 'object') {
      const at = k => Math.max(-300, Math.min(300, Math.round(num(it.sldAt[k], 0) * 10) / 10)) + 0;
      if (at('x') || at('y')) item.sldAt = { x: at('x'), y: at('y'), by: str(it.sldAt.by, '') };
    }
    if (Array.isArray(it.bays)) item.bays = it.bays.map(String);   // the bays a kiosk serves
    d.items.push(item);
    if (it.type === 'road' && it.P && (it.P.e1 === 'bendL' || it.P.e1 === 'bendR')) bends.push({ item, sd: it.P.e1 === 'bendL' ? 1 : -1 });
  }
  // The conductors run by hand from one connection point to another (conductors.js)
  const wires = (Array.isArray(src.wires) ? src.wires : []).filter(w => w && typeof w === 'object').map(w => mark(cleanWire({ id: seen(str(w.id, 'w' + (++maxId))), type: 'wire', x: num(w.x, 0), y: num(w.y, 0), desig: str(w.desig, 'C'), P: cleanP('wire', w.P), ...(w.yard ? { yard: String(w.yard) } : {}) }, w), w));
  if (wires.length) d.wires = wires;
  d.seq = Math.max(num(src.seq, 1), maxId + 1);
  // What the plan has not caught up with (arrange.js): absent, the plan is the design as it is
  const arr = cleanArr(d, src.arr);
  if (arr) d.arr = arr;
  const stds = (Array.isArray(src.stds) ? src.stds : []).map(cleanStandard).filter(Boolean);
  if (stds.length) d.stds = stds;
  if (src.nb === 'ask' || src.nb === 'never') d.nb = src.nb;
  // A picture under the plan to trace over (underlay.js); absent, none
  const under = cleanUnder(src.under);
  if (under) d.under = under;
  const acc = cleanAccept(src.accept);
  if (acc.length) d.accept = acc;
  // The drawing set (sheetset.js) and what is drawn on it (marks.js)
  for (const k of ['marks', 'cuts']) for (const o of Array.isArray(src[k]) ? src[k] : []) if (o && typeof o.id === 'string') seen(o.id);
  d.seq = Math.max(d.seq, maxId + 1);
  cleanSheetSet(src, d);
  const marks = cleanMarks(src.marks, v => viewIn(d, v));
  if (marks.length) d.marks = marks;
  migrateBends(d, bends);
  settleLand(d);
  // The fence and its gate: items since version 4, made from the site's keys in a design from before
  // it, whose lighting and cameras come with them (watch)
  const old = !(num(src.v, 1) >= 4) || (src.site && src.site.raw === true);
  if (old && !d.items.some(i => i.type === 'fence')) { lay(d); if (!(num(src.v, 1) >= 4) || src.site.watch === true) d.site.watch = true; }
  else { delete d.site.raw; if (src.site && src.site.watch === true) d.site.watch = true; mirror(d); }
  return d;
}

/* Roads before they were drawn as networks (net.js) carried a quarter bend at their end
   (P.e1 'bendL' or 'bendR', inside radius R) and the next road started where the bend ended.
   Now two pieces meeting at a corner make the bend themselves: this piece runs on to the corner
   and so does the one the bend led into (or a new piece takes its place), with the same R. Its
   old ends and junction lists (e0, e1, jl, jr) are not kept: what the ends meet says it all. */
function migrateBends(d, bends) {
  for (const { item, sd } of bends) {
    const P = paramsOf(item), [a, b] = endsOf(item, P), u = [(b[0] - a[0]) / P.L, (b[1] - a[1]) / P.L];
    const Rc = P.R + P.W / 2, corner = [b[0] + u[0] * Rc, b[1] + u[1] * Rc];
    const out = [corner[0] - u[1] * sd * Rc, corner[1] + u[0] * sd * Rc];
    setEnds(item, a, corner);
    const next = d.items.find(i => i !== item && i.type === 'road' && endsOf(i).some(e => Math.hypot(e[0] - out[0], e[1] - out[1]) < 0.5));
    if (next) {
      const e = endsOf(next), k = Math.hypot(e[0][0] - out[0], e[0][1] - out[1]) < 0.5 ? 0 : 1;
      e[k] = corner;
      setEnds(next, e[0], e[1]);
    } else {
      const it = { id: nextId(d, 'i'), type: 'road', x: 0, y: 0, rot: 0, desig: item.desig, P: Object.assign({}, item.P, { tag: 'off' }) };
      if (item.yard) it.yard = item.yard;
      setEnds(it, corner, out);
      d.items.push(it);
    }
  }
}

/* The single line diagram drawn ahead of the plan. arr { np?, fresh? }: np, the owners added or
   changed on the diagram since the plan was last arranged (ids, those still in the design);
   fresh, a design begun on the diagram and never arranged, which Arrange lays out whole. */
function cleanArr(d, a) {
  if (!a || typeof a !== 'object') return null;
  const out = {};
  const have = new Set();
  for (const y of d.yards) { have.add(y.id); for (const b of y.buses) have.add(b.id); for (const b of allBays(y)) { have.add(b.id); for (const e of b.eq) have.add(e.id); } }
  for (const it of d.items) have.add(it.id);
  for (const k of ['np', 'nw', 'pl']) {
    if (!Array.isArray(a[k])) continue;
    const ids = [...new Set(a[k].filter(id => typeof id === 'string' && have.has(id)))].slice(0, 5000);
    if (ids.length) out[k] = ids;
  }
  if (a.fresh === true) out.fresh = true;
  return Object.keys(out).length ? out : null;
}

/* What the designer changed about a bay's own conductors, by the two points each joins (layout.js):
   off, taken out; k, flexible or tube; d, its diameter; n, conductors a phase; spec, its make. */
function cleanRuns(src) {
  const out = {};
  if (src && typeof src === 'object') for (const [key, v] of Object.entries(src)) {
    if (!v || typeof v !== 'object' || !/^[\w:.]+>[\w:.]+$/.test(key)) continue;
    const o = {};
    if (v.off === true) o.off = true;
    if (v.k === 'cond' || v.k === 'tube') o.k = v.k;
    if (+v.d > 0) o.d = Math.min(400, +v.d);
    if (+v.n >= 1) o.n = Math.min(6, Math.round(+v.n));
    if (typeof v.spec === 'string' && v.spec) o.spec = v.spec.slice(0, 120);
    if (Object.keys(o).length) out[key] = o;
  }
  return Object.keys(out).length ? out : null;
}

// Keep only parameters the component knows, as numbers or one of its options.
function cleanP(type, P, v = VERSION) {
  const out = {}, defn = DEFS[type];
  if (!P || typeof P !== 'object' || !defn) return out;
  for (const p of defn.params) {
    if (!(p.k in P)) continue;
    const v = P[p.k];
    if (p.opts) { if (p.opts.some(o => o[0] === v)) out[p.k] = v; }
    else if (p.text) { if (typeof v === 'string') out[p.k] = v.slice(0, 120); }
    else if (isFinite(+v) && v !== null && v !== '') out[p.k] = +v;
  }
  // A capacitor bank saved with its old overall rack width W keeps its phases at least W/3 apart
  if (type === 'capbank' && +P.W > 0 && !('pitch' in out)) {
    const d = resolveParams(defn, out, {}).pitch;
    if (+P.W / 3 > d) out.pitch = Math.round(+P.W / 3 * 100) / 100;
  }
  // Before version 3 a transformer's impedance did not size its tank: one set by hand keeps the tank
  // and the oil the design was drawn with
  if (type === 'tx' && v < 3 && 'z' in out) {
    const { z, ...rest } = out, was = resolveParams(defn, rest, {}), now = resolveParams(defn, out, {});
    for (const k of ['L', 'W', 'oil']) if (!(k in out) && now[k] !== was[k]) out[k] = was[k];
  }
  // Nor did a variable reactor's lowest rating: its tank stays the one drawn for the usual 50%
  if (type === 'reactor' && v < 3 && out.reg === 'vsr' && 'vmin' in out && !('vwind' in out)) out.vwind = 50;
  return out;
}

/* Lookups */
// What a bay feeds: the plant past its end and, on a diameter, the plant on its circuit A too
export const feedsOf = bay => [bay.feeds, bay.feedA].filter(f => f && f.item);
export const feedsItem = (bay, id) => feedsOf(bay).some(f => f.item === id);
/* Plant a bay may feed, and what stands beside a transformer and goes where it goes: the resistor on
   its neutral (ner; nerM on a three-winding unit's MV), the earthing transformer on a delta winding (et) and that one's own resistor. */
export const PLANT = ['tx', 'tx3', 'pst', 'reactor', 'capbank', 'hfilter', 'statcom', 'syncon', 'zig', 'aux', 'gab'];
export function beside(d, it) {
  const at = id => id && d.items.find(i => i.id === id), et = at(it.et);
  return [at(it.ner), at(it.nerM), et, et && at(et.ner)].filter(Boolean);
}
/* A place on the designer's own grid: the site's coordinates start at the land's south-west corner,
   which stands at site.e0, site.n0 there. enText: as the panels write it. */
export const gridOf = d => [d.site.e0 || 0, d.site.n0 || 0];
export const enText = (d, p, dp = 1) => 'E ' + (p[0] + (d.site.e0 || 0)).toFixed(dp) + ', N ' + (p[1] + (d.site.n0 || 0)).toFixed(dp);
export const besideIds = (d, it) => beside(d, it).map(i => i.id);
// The transformer (or earthing transformer) an item stands beside, if any
export const besideOf = (d, id) => d.items.find(t => t.ner === id || t.nerM === id || t.et === id);
// The object a lookup found, for its status and its pin (one of a bay's own conductors has none)
export const thingOf = f => !f || f.kind === 'run' ? null : f.el || f.bus || f.bay || f.item || f.wire || f.yard || null;
// Taking item id off what a bay feeds
export function unfeed(bay, id) { if (bay.feeds && bay.feeds.item === id) delete bay.feeds; if (bay.feedA && bay.feedA.item === id) delete bay.feedA; }
export function findAny(d, id) {
  for (const y of d.yards) {
    if (y.id === id) return { kind: 'yard', yard: y };
    for (const b of y.buses) if (b.id === id) return { kind: 'bus', yard: y, bus: b };
    for (const bay of allBays(y)) {
      if (bay.id === id) return { kind: 'bay', yard: y, bay };
      for (const el of bay.eq) if (el.id === id) return { kind: 'el', yard: y, bay, el };
    }
  }
  for (const it of d.items) if (it.id === id) return { kind: 'item', item: it };
  for (const w of d.wires || []) if (w.id === id) return { kind: 'wire', wire: w };
  // (a bay's own conductor, by the two points it joins: b12~e14.b>e15.a)
  const k = String(id).indexOf('~');
  if (k > 0) { const f = findAny(d, id.slice(0, k)); if (f && f.kind === 'bay') return Object.assign({}, f, { kind: 'run', key: id.slice(k + 1), id }); }
  for (const [k, kind] of [['marks', 'mark'], ['cuts', 'cut']]) for (const o of d[k] || []) if (o.id === id) return { kind, [kind]: o };
  return null;
}

export { pruneSheets };
export function clone(o) { return JSON.parse(JSON.stringify(o)); }

export { CLASSES };
