/* Connection points, and what may be run between two of them.

   A connection point is somewhere a conductor, a cable, an earth lead or a shield wire can end. Every
   component has its own, at the place the real thing is landed, and nothing is joined anywhere else:
     { key, o, t, label, ph: [[x, y, z] a phase], p (their middle), kv, takes, max, ... }
     o, t    what it belongs to and which of its points it is
     takes   the kinds of conductor it is made for (parts/connection.js), the usual one first
     also    kinds older designs have on it, kept without a word but not offered for a new one
     kv      its voltage level; null where it has none of its own (the level already on it, then)
     slots   how many circuits' conductors it is made for (none given: any number), why: the reason
     supply  how many LV supplies may come in to it, however many go out
     fed     its own cable is laid already, by the bay it belongs to
     ext     'on': an external connection point, where a circuit leaves the site
             'off': on a tower or pole, which the single line diagram does not draw. It may stand
             inside the fence or out, and is joined as any other component is
     hub     a control building, a switchboard or a kiosk: control and LV cables run to or from one
     neutral a winding's neutral, or the resistor that earths one ('ner')
     dir     the way a conductor leaves it, in plan; lead: the way a cable drops from it to the
             ground, [[x, y, z], ...]

   What each component has (t: what lands there):
     breaker, disconnector, CT, line trap    a, b   its two sides: conductor, tube (a pantograph under
                                                    its busbar, b alone)
     hybrid switchgear module                a, b   its two bushings: conductor, tube (a is the
                                                    busbar's, tied to it as a disconnector is)
                                             c      with two busbar bushings, the rear busbar's
     earth switch, VT, CVT, arrester         t      its top terminal: conductor, tube
     post insulator                          t      its clamps: tube, conductor
     cable sealing end                       t      its top terminal: conductor, tube
                                             end    its cable below, external: HV and MV cable
     line gantry                             t      its jumpers: conductor, tube
                                             end    its dead ends, external: overhead line, conductor
                                             peak0, peak1  external: shield wire
     busbar                                  u      anywhere along it: conductor, tube
     span strung to a gantry                 u      anywhere along it: conductor, tube (o: the gantry)
     busbar and span portals                 p0a..  their peaks: shield wire
     switchboard panel                       end    its cable out of the building, external: HV and MV cable
     phase-shifting transformer              hv, lv its source and load side, at one voltage, and n: as
                                                    a transformer's
     transformer, reactor, capacitor bank,   hv, mv, lv, tv   open bushings: conductor, tube; a cable box: HV
     earthing and auxiliary transformer             and MV cable; an auxiliary transformer's lv: LV cable
                                             n, mn, ln  its HV, MV and LV neutral: neutral cable, conductor, tube
     harmonic filter bank                    hv     conductor, tube
     gas-to-air bushings                     hv     their air terminals: conductor, tube
     neutral earthing resistor               n      neutral cable; on a roof bushing a conductor, tube too
     tower or pole                           c1, c2 its circuits' dead ends towards the substation:
                                                    overhead line, conductor
                                             l1, l2 the same towards the line (a suspension string has
                                                    one clamp for both ways, c1 or c2)
                                             cab    its riser: HV and MV cable
                                             tip, tip2  its peaks: shield wire
     lightning mast                          tip    shield wire
     control building, switchboard           ce     its cable entry: control and LV cables
     switchgear building                     mv     its cable entry: HV and MV cable
     marshalling kiosk                       base   control and LV cables
     standby generator                       g      its terminal box: LV cable
     anything with a cubicle                 base (bay equipment), mb (a marshalling box), aux: control cable
     fire wall, noise wall, barrier fence    pe alone: they carry no circuit
     anything on the ground                  base (bay equipment), pe (its earth stud): earth conductor

   How many (SLOTS). A terminal is rated for the pull and the current of the conductor on it (IEC
   62271-102 rated static mechanical terminal load), so:
     any number   a busbar; earth studs and bases; peaks and mast tips; a cable entry, a kiosk or a
                  marshalling box for control cables, and for the LV cables that go out of them
     three        a post insulator's clamps: a run through and a tee
     two          a disconnector's side (where the two busbar disconnectors of a bay meet); the top of
                  an arrester, VT or earth switch (in and out); a tower's suspension clamp (a span each
                  way); an auxiliary transformer or a generator (a second board)
     one          a side of a breaker, CT or line trap; a set of bushings; a cable box, a sealing end
                  or a panel; a gantry's jumpers and its dead ends; each side of a tower's circuit; a
                  neutral, and the resistor that earths it
     in, not out  an LV board two supplies (normal and standby, through a changeover), a kiosk one
   A tap that ends on an arrester, a VT, an earth switch, or an earthing or auxiliary transformer is not
   a circuit, and takes no slot: it carries next to nothing, and its pull is slight. The bay's own
   conductors count as those run by hand do. A point that is full can still be picked: the reader is
   asked whether to change what is on it or keep both (crowd, ui/swap.js), and the checks say where
   both were kept.

   The rules (mates): both ends take the kind; both are at one voltage (within
   LEVEL of each other); no conductor joins a component to itself or doubles one that is there; a
   neutral goes to its earthing resistor and nowhere else; control and LV cables have a building, a
   board or a kiosk at one end; an overhead line has a tower or pole at one end at least. The tool shows and takes only what passes (ui/wiring.js), the single line diagram the
   same (sldedit.js), and the checks say where a design breaks one (linkRules, conductors.js). */

import { DEFS } from './library.js';
import { isLive } from './parts/connection.js';
import { findAny, feedsOf, allBays } from './model.js';
import { isTx, resistorsOf } from './windings.js';

const hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const r2 = v => Math.round(v * 100) / 100;
const midOf = l => l.reduce((a, p) => a.map((v, i) => v + p[i] / l.length), [0, 0, 0]);
const unit = v => { const L = Math.hypot(v[0], v[1]); return L > 1e-6 ? [v[0] / L, v[1] / L] : null; };

/* ---- Busbars --------------------------------------------------------------------------------- */
// The nearest point (in plan) on a busbar's phase to world point P
export const nearestOnBus = (bus, k, P) => busAt(bus, k, P).q;
// The same, and the way the conductor runs there: { q, w }. A strung busbar's end is its dead-end clamp:
// inset, how far short of it a tap keeps
export function busAt(bus, k, P, inset = 0) {
  let pts = bus.phases[k] || bus.phases[0];
  if (inset && pts.length > 2) {
    const cut = p => { const h = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), t = Math.min(0.9, inset / (h || 1)); return [p[0].map((v, i) => v + (p[1][i] - v) * t), ...p.slice(1)]; };
    pts = cut(cut(pts).reverse()).reverse();
  }
  let best = { q: null, w: [1, 0, 0] }, bd = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    let t = L2 ? ((P[0] - a[0]) * dx + (P[1] - a[1]) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const q = [a[0] + dx * t, a[1] + dy * t, a[2] + (b[2] - a[2]) * t], dd = Math.hypot(q[0] - P[0], q[1] - P[1]);
    if (dd < bd) { bd = dd; best = { q, w: [dx, dy, b[2] - a[2]] }; }
  }
  return best;
}
// How far along a busbar, and how far off it, a plan point is
export function alongBus(B, p) {
  const m = B.phases[Math.floor(B.phases.length / 2)];
  let best = { dd: Infinity, u: 0, q: m[0] }, run = 0;
  for (let i = 0; i < m.length - 1; i++) {
    const a = m[i], b = m[i + 1], L = hyp(a, b) || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L)));
    const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], dd = hyp(p, q);
    if (dd < best.dd) best = { dd, u: run + L * t, q, w: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] };
    run += L;
  }
  return Object.assign(best, { L: run });
}
/* What a conductor can be joined to anywhere along it: the busbars, and the strung spans that end on
   a gantry (named by the gantry they end on). */
const linesOf = S => (S ? [...Object.values(S.buses || {}), ...Object.values(S.spans || {})] : []);
const lineAt = (S, id) => (S.buses && S.buses[id]) || (S.spans && S.spans[id]);
// (a switchboard's busbars run inside its panels: nothing is joined to them outside)
export const bareBus = B => !!(B.phases && B.phases.length && B.phases[0].length > 1);
function onBus(B, u) {
  const m = B.phases[Math.floor(B.phases.length / 2)];
  let run = 0;
  for (let i = 0; i < m.length - 1; i++) {
    const a = m[i], b = m[i + 1], L = hyp(a, b);
    if (u <= run + L + 1e-6 || i === m.length - 2) {
      const t = Math.max(0, Math.min(1, (u - run) / (L || 1)));
      return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], w: unit([b[0] - a[0], b[1] - a[1]]) || [1, 0] };
    }
    run += L;
  }
  return { p: m[0], w: [1, 0] };
}

/* ---- What each component has ------------------------------------------------------------------ */
const BARE = ['cond', 'tube'], CLAMP = ['tube', 'cond'], CABLE = ['cable'], DEAD = ['line', 'cond'], PEAK = ['ew'], LV = 0.4;
// (what stands on its own and can be put on a neutral: its arrester, earth switch, CT or insulator)
const SOLO = ['sa', 'es', 'ct', 'pi'];
// Bay equipment with a mechanism or a terminal box at its foot, which a control cable goes to
const CUBICLE = ['cb', 'cbdt', 'hyb', 'ds', 'es', 'ct', 'vt', 'cvt'];
/* Why a point holds no more than it does: { slots, why } */
const SLOTS = {
  gear: [1, 'It stands in one circuit. A second would share its protection and load a terminal rated for one.'],
  ds: [2, 'It takes its own circuit\u2019s conductor and one more.'],
  top: [2, 'A circuit passes over it, in on one side and out on the other.'],
  post: [3, 'Its clamps hold a conductor running through and one teed off it.'],
  bush: [1, 'One set of bushings carries one circuit. A fault on either of two would trip both.'],
  box: [1, 'A cable box is made for the cables of one circuit.'],
  term: [1, 'A sealing end carries one circuit.'],
  panel: [1, 'A switchboard panel feeds one circuit, through its own breaker.'],
  jump: [1, 'One circuit drops from a gantry\u2019s jumpers. A second bay on the same line shares its protection.'],
  dead: [1, 'Each string of a gantry holds the pull of one line.'],
  tower: [1, 'One circuit of a tower is one line.'],
  hung: [2, 'A suspension clamp carries one line through, a span each way.'],
  wind: [1, 'A second path to earth would split the earth fault current.'],
  ner: [1, 'A resistor shared by two transformers needs an isolator in each neutral.'],
  src: [2, 'It supplies its own board and at most one more.'],
};
const room = k => ({ slots: SLOTS[k][0], why: SLOTS[k][1] });
const IN = { board: { supply: 2, whyIn: 'An LV board takes a normal and a standby supply. A third needs a changeover of its own.' }, kiosk: { supply: 1, whyIn: 'A second supply would run two transformers in parallel through the kiosk.' } };
const cache = new WeakMap();

export function points(S) {
  if (!S) return [];
  const n = Object.keys(S.items || {}).length + Object.keys(S.els || {}).length;
  const was = cache.get(S);
  if (was && was.n === n) return was.list;
  const list = [];
  const add = (o, t, ph, more) => { const pts = ph.filter(Boolean); if (pts.length) list.push(Object.assign({ key: o + ':' + t, o, t, ph: pts, p: midOf(pts), also: [] }, more)); };
  for (const R of Object.values(S.els || {})) bayPoints(R, add);
  for (const R of Object.values(S.items || {})) itemPoints(R, add);
  // A switchboard's building, where its control and LV cables go in
  for (const y of S.yards || []) if (y.house) {
    const [a, , , d] = y.house, w = unit([y.house[1][0] - a[0], y.house[1][1] - a[1]]) || [1, 0], v = unit([d[0] - a[0], d[1] - a[1]]) || [0, 1];
    add(y.id, 'ce', [[d[0] + w[0] * 1.2 + v[0] * 0.3, d[1] + w[1] * 1.2 + v[1] * 0.3, 0]], { yard: y.id, kv: LV, label: y.yard.name + ', cable entry', takes: ['ctrl', 'lv'], hub: true, rank: 2, ...IN.board });
  }
  // The peaks of the busbar and span portals (a gantry's are its own points)
  const nth = new Map();
  for (const T of S.ewTips || []) {
    if (!T.o || (S.els && S.els[T.o])) continue;
    const k = nth.get(T.o) || 0, B = S.buses && S.buses[T.o], b = B ? null : (S.bays || []).find(q => q.id === T.o);
    nth.set(T.o, k + 1);
    T.pts.forEach((p, i) => add(T.o, 'p' + k + 'abcd'[i], [p], { yard: T.yardId || null, bay: b ? b.id : undefined, kv: null, label: (B ? B.bus.name : b ? b.bay.name : 'Portal') + ', portal peak', takes: PEAK }));
  }
  // (a sealing end whose cable the bay runs on to its transformer)
  for (const B of S.bays || []) for (const c of B.cables || []) for (const t of (c.ru || '').split('>')) if (/\.end$/.test(t)) { const p = list.find(q => q.o + '.' + q.t === t); if (p) p.fed = true; }
  cache.set(S, { n, list, by: new Map(list.map(p => [p.key, p])) });
  return list;
}
export const forgetPoints = S => cache.delete(S);

function bayPoints(R, add) {
  const el = R.el, id = el.id, ty = el.type, nm = (R.bay ? R.bay.name + ' ' : '') + (el.desig || DEFS[ty].desig), W = R.toWorld, y = { yard: R.yard.id, bay: R.bay.id, kv: R.c.kv };
  if (R.indoor) {
    if (R.gland) add(id, 'end', R.gland, { ...y, label: nm + ', cable', takes: CABLE, ...room('panel'), ext: 'on', fed: R.fed });
    return;
  }
  const T = R.term || [], role = R.defn.role, free = R.bay.kind === 'free', has = T.filter(t => t && t.a && t.b), top = T.filter(t => t && t.t);
  if (free && SOLO.includes(ty)) y.solo = true;
  // (a post insulator or a sealing end has one place, whichever name it goes by)
  const one = top.length && has.every(t => hyp(t.a, t.t) < 0.05 && hyp(t.b, t.t) < 0.05) ? { takes: [], also: BARE, as: 't' } : null;
  if (has.length && !(R.defn.reachesBus && R.defn.reachesBus(R.P))) {
    const xa = has.reduce((s, t) => s + t.a[0], 0) / has.length, xb = has.reduce((s, t) => s + t.b[0], 0) / has.length;
    for (const k of ['a', 'b']) {
      const ph = has.map(t => W(t[k])), far = has.map(t => W(t[k === 'a' ? 'b' : 'a'])), m = midOf(ph), f = midOf(far), first = (k === 'a') === (xa <= xb);
      add(id, k, ph, { ...y, label: nm + (free ? (first ? ', first side' : ', second side') : first ? ', busbar side' : ', line side'), dir: unit([m[0] - f[0], m[1] - f[1]]), takes: BARE, ...room(ty === 'ds' ? 'ds' : ty === 'pi' ? 'post' : 'gear'), side: first ? -1 : 1, ...one });
    }
    // (a hybrid module's bushing to the busbar behind)
    if (has.every(t => t.c)) { const ph = has.map(t => W(t.c)), m = midOf(ph), f = midOf(has.map(t => W(t.a))); add(id, 'c', ph, { ...y, label: nm + ', rear busbar side', dir: unit([m[0] - f[0], m[1] - f[1]]), takes: BARE, ...room('gear'), side: -1 }); }
  } else if (has.length) add(id, 'b', has.map(t => W(t.b)), { ...y, label: nm + ', circuit side', takes: BARE, ...room('ds') });
  if (top.length) add(id, 't', top.map(t => W(t.t)), { ...y, label: nm + (role === 'support' ? ', clamps' : ty === 'gantry' ? ', jumpers' : ''), takes: role === 'support' ? CLAMP : BARE, ...room(role === 'support' ? 'post' : ty === 'gantry' ? 'jump' : ty === 'cse' ? 'term' : 'top'), ...(['sa', 'es', 'vt', 'cvt'].includes(ty) ? { stub: true } : {}) });
  if (R.ends && R.ends.length) {
    const ph = R.ends.map(v => W(v)), m = midOf(ph), c = W([el.x, 0, 0]);
    if (ty === 'cse') add(id, 'end', ph, { ...y, label: nm + ', cable', takes: CABLE, ...room('term'), ext: 'on' });
    else add(id, 'end', ph, { ...y, label: nm + ', dead ends', takes: DEAD, ...room('dead'), ext: 'on', dir: unit([m[0] - c[0], m[1] - c[1]]) });
  }
  (R.tips || []).forEach((t, i) => add(id, 'peak' + i, [W(t)], { ...y, kv: null, label: nm + ' peak ' + (i + 1), takes: PEAK, ext: 'on' }));
  const cub = CUBICLE.includes(ty);
  add(id, 'base', [W([el.x, el.dy || 0, 0])], { ...y, kv: null, label: nm + ', base', takes: cub ? ['ctrl', 'earth'] : ['earth'], also: cub ? [] : ['ctrl'] });
}

function itemPoints(R, add) {
  const it = R.item, id = it.id, ty = it.type, nm = it.desig || R.defn.desig, T = R.term || {}, out = R.out || {}, P = R.P || {}, W = R.toWorld, y = { yard: it.yard || null };
  if (ty === 'road' || ty === 'trench' || ty === 'duct' || ty === 'fence' || ty === 'gate') return;
  const f = out.foot || { x: 1, y: 1 }, base = [it.x, it.y, 0];
  if (ty === 'tower') {
    // Each circuit's dead ends, towards the substation (c) and towards the line (l)
    const kv = +P.kv || null, hung = P.duty === 'susp' && !(T.cab && T.cab.length), way = [Math.cos(R.yaw || 0), Math.sin(R.yaw || 0)];
    for (const n of ['1', '2']) {
      const c = T['c' + n] || [], l = T['l' + n] || [], one = { ...y, kv, ext: 'off', label: nm + ' circuit ' + n };
      if (hung && c.length) { add(id, 'c' + n, c, { ...one, takes: DEAD, ...room('hung') }); add(id, 'l' + n, c, { ...one, takes: [], also: DEAD, as: 'c' + n, ...room('hung') }); continue; }
      if (c.length) add(id, 'c' + n, c, { ...one, label: one.label + ', substation side', takes: DEAD, ...room('tower'), dir: [-way[0], -way[1]] });
      if (l.length) add(id, 'l' + n, l, { ...one, label: one.label + ', line side', takes: DEAD, ...room('tower'), dir: way });
    }
    if (T.cab && T.cab.length) add(id, 'cab', T.cab, { ...y, kv, ext: 'off', label: nm + ' cable riser', takes: CABLE, ...room('tower') });
    (T.ew || []).forEach((t, i) => add(id, i ? 'tip2' : 'tip', [t], { ...y, kv: null, ext: 'off', label: nm + ' peak' + (T.ew.length > 1 ? ' ' + (i + 1) : ''), takes: PEAK }));
    add(id, 'base', [base], { ...y, kv: null, label: nm + ', base', takes: ['earth'] });
    return;
  }
  if (ty === 'mast') add(id, 'tip', [[it.x, it.y, P.h]], { ...y, kv: null, label: nm + ' tip', takes: PEAK });
  const row = ph => (ph.length > 1 ? unit([ph.at(-1)[0] - ph[0][0], ph.at(-1)[1] - ph[0][1]]) : null);
  for (const w of ['hv', 'mv', 'lv', 'tv']) {
    // (a phase-shifting transformer's L1 is where the bay its source side ends has it, and straight through to its load side)
    const box = T[w + 'Cable'], ph = box || (ty === 'pst' && T[w] ? T[w].slice().reverse() : T[w]);
    if (!ph || !ph.length) continue;
    const m = midOf(ph), r = row(ph), off = [m[0] - it.x, m[1] - it.y];
    // (out from its row of bushings, away from the tank)
    const s = r ? off[0] * -r[1] + off[1] * r[0] : 0, dir = r && Math.abs(s) > 0.05 ? [-r[1] * Math.sign(s), r[0] * Math.sign(s)] : unit(off);
    if (ty === 'aux' && w === 'lv') {
      const d = dir || [1, 0], q = [m[0] + d[0] * 0.45, m[1] + d[1] * 0.45];
      add(id, w, ph, { ...y, kv: LV, dir, label: nm + ' LV terminals', takes: ['lv'], also: BARE, ...room('src'), rank: 3, lead: [[...m], [...q, m[2]], [...q, -0.5]] });
      continue;
    }
    const kv = +P[w] || (w === 'hv' ? +P.hv || +P.kv : 0) || null;
    // (gas-to-air bushings: the air side alone. The panel's busduct is no conductor on it,
    // and what lands here is of the switchyard outdoors it comes from, not of the hall)
    if (ty === 'gab') { add(id, w, ph, { yard: null, kv, dir, label: nm + ' air terminals', takes: BARE, ...room('bush') }); continue; }
    add(id, w, ph, { ...y, kv, dir, label: nm + ' ' + (ty === 'pst' ? (w === 'lv' ? 'load' : 'source') + ' side' : w.toUpperCase() + (box ? ' cable box' : ' bushings')), takes: box ? CABLE : BARE, ...room(box ? 'box' : 'bush'), wind: w, ...(w === 'hv' && (ty === 'zig' || ty === 'aux') ? { stub: true } : {}) });
  }
  /* A neutral: its cable leaves it level, clear of the tank, and drops to the ground. A reactor
     with a neutral reactor of its own has it joined already. */
  const L = out.term || {};
  for (const k of ['n', 'mn', 'ln']) {
    const q = T[k] && (Array.isArray(T[k][0]) ? T[k][0] : T[k]), l = q && (Array.isArray(L[k][0]) ? L[k][0] : L[k]);
    if (!q || out.ngr) continue;
    if (ty === 'ner') {
      const t = W(out.entry);
      add(id, k, [q], { ...y, kv: +P.un || null, label: nm + (out.boxed ? ' cable box' : ' bushing'), takes: out.boxed ? ['neu'] : ['neu', 'cond', 'tube'], also: ['cond', 'tube', 'cable'], ...room('ner'), neutral: 'ner', lead: [t] });
      continue;
    }
    const lv = k !== 'n', w = { mn: 'mv', ln: 'lv' }[k] || 'hv', big = isTx(ty) || ty === 'reactor' || ty === 'pst', sg = big ? (lv ? -1 : 1) : Math.sign(l[0]) || 1;
    const x = out.leadX != null ? out.leadX : big ? sg * (P.W / 2 + (L[w + 'Cable'] ? 1.2 : 0.45)) : sg * (f.x + 0.15), o = W([x, l[1], l[2]]);
    add(id, k, [q], { ...y, kv: (lv ? +P[w] : +P.hv || +P.kv) || null, label: nm + (isTx(ty) ? ' ' + w.toUpperCase() + ' neutral' : ' neutral'), takes: ['neu', 'cond', 'tube'], also: ['cable'], ...room('wind'), neutral: 'wind', dir: unit([o[0] - q[0], o[1] - q[1]]), lead: [q, o, [o[0], o[1], -0.6]] });
  }
  // Its own cables: a building's entry, a kiosk's foot, a generator's terminal box, a marshalling box
  const hub = { ...y, kv: LV, hub: true, takes: ['ctrl', 'lv'], rank: ty === 'kiosk' ? 1 : 2, ...IN[ty === 'kiosk' ? 'kiosk' : 'board'] };
  if (ty === 'bld') {
    const ce = out.ce ? W(out.ce) : W([0, -f.y - 0.6, 0]), sw = P.use === 'swgr';
    add(id, 'ce', [ce], { ...hub, label: nm + ', cable entry' });
    if (sw) { const q = out.ce ? [out.ce[0] + (out.ce[0] > 0 ? -1.2 : 1.2), out.ce[1], 0] : [1.2, -f.y - 0.6, 0]; add(id, 'mv', [W(q)], { ...y, kv: null, label: nm + ', switchgear cables', takes: CABLE }); }
  } else if (ty === 'dg') add(id, 'g', [W([-f.x - 0.1, 0, 0])], { ...y, kv: LV, label: nm + ' terminals', takes: ['lv'], ...room('src'), rank: 3 });
  if (out.mb) add(id, 'mb', [W(out.mb)], { ...y, kv: null, label: nm + ', marshalling box', takes: ['ctrl'] });
  else if (['capbank', 'hfilter', 'aux', 'zig', 'ner', 'dg', 'reactor', 'pst', 'statcom', 'syncon'].includes(ty)) add(id, 'aux', [W([ty === 'ner' ? f.x : -f.x, -f.y * 0.6, 0])], { ...y, kv: null, label: nm + ', terminal box', takes: ['ctrl'] });
  // Its earth stud, where its earthing conductor goes into the ground
  const st = (out.prims || []).find(p => p.earthTail), q = st && (st.pts ? st.pts.at(-1) : st.c);
  if (q) { const e = W(q); add(id, 'pe', [[e[0], e[1], 0]], { ...y, kv: null, label: nm + ', earth stud', takes: ['earth'] }); }
  // (its middle, where older designs land all of these: a kiosk is small enough to keep it)
  if (ty === 'kiosk') add(id, 'base', [base], { ...hub, label: nm + ', cable entry', also: ['cable', 'earth'] });
  else add(id, 'base', [base], { ...y, kv: null, label: nm + (ty === 'bld' ? ', cable entry' : ', base'), takes: q ? [] : ['earth'], also: ['bld', 'dg', 'aux'].includes(ty) ? ['cable', 'ctrl', 'earth'] : ['ctrl', 'earth'], hub: ty === 'bld' || undefined });
}

// The connection point an end names, laid out as it stands now; null when what it was on is gone
export function pointOf(S, ref) {
  if (!S || !ref || !ref.o) return null;
  const B = ref.t === 'u' && lineAt(S, ref.o);
  if (B && !bareBus(B)) return null;
  if (B) {
    const q = onBus(B, ref.u || 0);
    return { key: ref.o + ':u', o: ref.o, t: 'u', u: ref.u || 0, bus: B, label: B.bus.name, ph: B.phases.map((_, k) => nearestOnBus(B, k, q.p)), p: q.p, run: q.w, kv: (S.yards.find(y => y.id === B.yardId) || { yard: {} }).yard.kv, yard: B.yardId, takes: BARE, also: [] };
  }
  points(S);
  return cache.get(S).by.get(ref.o + ':' + ref.t) || null;
}
// The busbars conductors can be joined to, each as the point at its start
export const busPoints = S => linesOf(S).filter(bareBus).map(B => pointOf(S, { o: B.id, t: 'u', u: 0 }));

export const accepts = (p, kind) => p.takes.includes(kind) || p.also.includes(kind);

/* The connection point at a plan place within r (metres): the nearest that takes the kind asked
   for, before the nearest of any other kind; a busbar where no terminal is as near. want: a test of
   its own for what fits (the tool's, which knows the other end). */
export function pointAt(S, m, r, kind = null, want = null) {
  const ok = p => want ? want(p) : !kind || p.takes.includes(kind);
  let best = null;
  for (const p of points(S)) {
    if (!p.takes.length) continue;
    const dd = Math.min(hyp(p.p, m), ...p.ph.map(q => hyp(q, m) + 0.02));
    if (dd > r) continue;
    const fits = ok(p), s = dd + (fits ? 0 : 1000);
    if (!best || s < best.s) best = Object.assign({ s, dd, fits }, p);
  }
  if ((!best || !best.fits) && (!kind || BARE.includes(kind))) for (const B of linesOf(S)) {
    if (!bareBus(B)) continue;
    const h = alongBus(B, m), half = B.phases.length > 1 ? hyp(nearestOnBus(B, 0, h.q), h.q) : 0;
    if (h.dd > half + r) continue;
    const p = pointOf(S, { o: B.id, t: 'u', u: r2(h.u) }), fits = ok(p), s = Math.max(0, h.dd - half) + (fits ? 0 : 1000);
    if (!best || s < best.s) best = Object.assign({ s, dd: h.dd, fits }, p);
  }
  return best;
}
export const refOf = p => p.t === 'u' ? { o: p.o, t: 'u', u: r2(p.u) } : { o: p.o, t: p.t };
export const refIs = (a, b) => !!a && !!b && a.o === b.o && a.t === b.t;
// The kind of conductor two points are joined by: the one asked for where both take it, else one both do
export function kindFor(a, b, want) {
  const all = ['cond', 'tube', 'line', 'cable', 'lv', 'neu', 'ew', 'ctrl', 'earth'], on = [a, b].filter(Boolean);
  const ok = k => on.every(p => p.takes.includes(k)), old = k => on.every(p => accepts(p, k));
  // (a tower's span is a line first)
  if (!want && on.length === 2 && on.some(p => p.ext === 'off') && ok('line')) return 'line';
  return want && old(want) ? want : all.find(ok) || all.find(old) || want || 'cond';
}

/* ---- What may be joined ----------------------------------------------------------------------- */
// Two voltages within this much of each other are one level (a 66 kV yard and a 69 kV transformer)
export const LEVEL = 0.1;
export const sameKv = (a, b) => Math.abs(a - b) <= LEVEL * Math.max(a, b) + 1e-9;
export const kvWords = kv => kv < 1 ? Math.round(kv * 1000) + ' V' : Math.round(kv * 10) / 10 + ' kV';
const A_KIND = { cond: 'a flexible conductor', tube: 'a tubular conductor', line: 'an overhead line', cable: 'an HV or MV power cable', lv: 'an LV power cable', neu: 'a neutral cable', earth: 'an earth conductor', ew: 'a shield wire', ctrl: 'a control cable' };
export const aKind = k => A_KIND[k] || 'a conductor';
export const listed = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' or ' + l.at(-1) : l[0] || '';
export const takesWords = p => listed(p.takes.map(aKind));
// Which kinds are run at a voltage: the rest are at earth potential, or carry signals
export const hasLevel = k => isLive(k) || k === 'lv' || k === 'neu';

const kindOf = w => (w.P && w.P.kind) || 'cond';
// The conductors on each point, a point that goes by two names under the one: { key: [wire, ...] }
export function wiresAt(d, S) {
  const on = new Map();
  for (const w of d.wires || []) for (const e of [w.a, w.b]) {
    if (!e || !e.o) continue;
    const p = e.t === 'u' ? null : pointOf(S, e), k = e.o + ':' + ((p && p.as) || e.t);
    if (!on.has(k)) on.set(k, []);
    on.get(k).push(w);
  }
  return on;
}
const at = p => p.o + ':' + (p.as || p.t);
/* The voltage level of a point: its own, or where it has none that of the conductors already on it */
export function levelOf(p, on, own) {
  if (p.kv) return p.kv;
  for (const w of (on && on.get(at(p))) || []) if (w.id !== own && hasLevel(kindOf(w)) && w.P && +w.P.kv) return +w.P.kv;
  return null;
}

// Why a conductor of this kind cannot start or end here, or null where it can (how many are there: crowd)
export function fits(kind, p) {
  if (!accepts(p, kind)) return p.label + ' does not take ' + aKind(kind) + (p.takes.length ? ': it takes ' + takesWords(p) : '');
  return null;
}
/* Why a conductor of this kind cannot join a to b, or null where it can. kv: the level it was
   started at, where a says none; checked: the voltages were looked at already. */
export function mates(d, S, kind, a, b, { on = wiresAt(d, S), own = null, kv = null, checked = false } = {}) {
  const no = fits(kind, a) || fits(kind, b);
  if (no) return no;
  if (at(a) === at(b)) return 'Both ends are on ' + a.label;
  if (a.o === b.o && kind !== 'ew') return 'Both ends are on the same component';
  if (hasLevel(kind) && !checked) {
    const ka = levelOf(a, on, own) || kv, kb = levelOf(b, on, own);
    if (ka && kb && !sameKv(ka, kb)) return b.label + ' is at ' + kvWords(kb) + ' and the conductor at ' + kvWords(ka);
  }
  if (kind === 'line' && a.ext !== 'off' && b.ext !== 'off') return 'An overhead line runs to or from a tower or pole';
  if (a.neutral || b.neutral) {
    const w = [a, b].filter(p => p.neutral === 'wind').length, r = [a, b].filter(p => p.neutral === 'ner').length, solo = [a, b].some(p => p.solo) && kind !== 'neu';
    if (!(w === 1 && (r === 1 || solo))) return w ? 'A neutral goes to its earthing resistor' : 'An earthing resistor takes a winding\u2019s neutral';
  }
  if ((kind === 'ctrl' || kind === 'lv') && !a.hub && !b.hub) return (kind === 'ctrl' ? 'A control cable' : 'An LV cable') + ' runs to or from a control building, a switchboard or a kiosk';
  if (kind !== 'ctrl' && kind !== 'lv') {
    const twin = ((on && on.get(at(a))) || []).find(w => w.id !== own && [w.a, w.b].some(e => e && e.o === b.o && (e.t === b.t || (pointOf(S, e) || {}).as === b.t) && (b.t !== 'u' || Math.abs((e.u || 0) - b.u) < 2)));
    if (twin) return (twin.desig || 'A conductor') + ' joins the two already';
    if (isLive(kind) && ownRun(d, S, a, b)) return 'The bay\u2019s own conductor joins the two already';
  }
  return null;
}
// A bay's own conductor between the two (layout.js), or its feed to a winding, still in place
function ownRun(d, S, a, b) {
  const names = p => (p.t === 'u' ? ['bus:' + p.o] : p.t === 't' ? ['t', 'a', 'b'].map(k => p.o + '.' + k) : [p.o + '.' + p.t]);
  for (const B of S.bays || []) {
    if (B.id !== a.bay && B.id !== b.bay) continue;
    for (const c of B.conds || []) {
      if (!c.ru) continue;
      const [x, y] = c.ru.split('>');
      if ((names(a).includes(x) && names(b).includes(y)) || (names(b).includes(x) && names(a).includes(y))) return true;
    }
  }
  return false;
}
/* ---- How many ---------------------------------------------------------------------------------- */
/* What the bays run to each point on their own (layout.js), by the point: Map key -> [{ bay, key, ks,
   to }], ks its phases, to the point at its other end. Made once for a layout. */
const laid = new WeakMap();
function laidAt(S) {
  if (laid.has(S)) return laid.get(S);
  const by = new Map(), all = points(S), name = p => p ? at(p) : null;
  // (a strung span is named by its two pieces: on each, the point its conductor comes down to)
  const near = (o, tips) => { let best = null, bd = Infinity; for (const p of all) if (p.o === o && ['a', 'b', 't', 'end'].includes(p.t)) for (const q of p.ph) for (const m of tips) { const dd = Math.hypot(q[0] - m[0], q[1] - m[1], q[2] - m[2]); if (dd < bd - 1e-6) { bd = dd; best = p; } } return best; };
  const end = (t, tips) => {
    if (t.startsWith('bus:')) return t.slice(4) + ':u';
    if (!t || t === 'tee' || t === '?') return null;
    const [o, k] = t.split('.');
    return k ? name(pointOf(S, { o, t: k })) || o + ':' + k : name(near(o, tips));
  };
  for (const B of S.bays || []) for (const c of [...(B.conds || []), ...(B.cables || [])]) {
    if (!c.ru) continue;
    const [x, y] = c.ru.split('>'), tips = x.includes('.') && y.includes('.') ? null : (B.conds || []).filter(q => q.ru === c.ru).flatMap(q => [q.pts[0], q.pts[q.pts.length - 1]]), a = end(x, tips), b = end(y, tips);
    for (const [p, q] of [[a, b], [b, a]]) {
      if (!p || p.endsWith(':u')) continue;
      if (!by.has(p)) by.set(p, []);
      let r = by.get(p).find(v => v.bay === B.id && v.key === c.ru);
      if (!r) by.get(p).push(r = { bay: B.id, key: c.ru, ks: new Set(), to: q });
      r.ks.add(c.k);
    }
  }
  laid.set(S, by);
  return by;
}
/* What is on a point: [{ wire } | { bay, key, ks } | { bay, feed } | { item, ner }], each with to (the
   point at its other end) and, for an LV cable, into (whether it brings a supply in here). skip: a
   conductor being moved; more: one about to be run, { kind, a, b }. */
export function heldBy(d, S, p, { on = wiresAt(d, S), skip = null, more = null } = {}) {
  const out = [], me = at(p), rank = q => (q && q.rank) || 0;
  const put = (e, a, b, kind) => { const here = same(a) ? a : b, q = here === a ? b : a; out.push(Object.assign(e, { to: q ? at(q) : null, stub: !!(q && q.stub && isLive(kind)), kind, into: kind === 'lv' && !!q && (rank(q) > rank(p) || (rank(q) === rank(p) && here === b)) })); };
  const same = q => !!q && at(q) === me;
  for (const w of on.get(me) || []) if (w.id !== skip) put({ wire: w.id }, pointOf(S, w.a), pointOf(S, w.b), kindOf(w));
  if (more) put({ fresh: true }, more.a, more.b, more.kind);
  const bays = (d.yards || []).flatMap(allBays), bay = id => bays.find(b => b.id === id);
  for (const r of laidAt(S).get(me) || []) {
    const b = bay(r.bay), f = b && p.wind && feedsOf(b).find(v => v.item === p.o && (v.w || 'hv') === p.t);
    if (!b || (b.runs && b.runs[r.key] && b.runs[r.key].off) || (p.wind && !f)) continue;
    const q = r.to && pointOf(S, refAt(r.to));
    out.push({ bay: r.bay, key: r.key, ks: r.ks, to: r.to, stub: !!(q && q.stub), feed: f || undefined });
  }
  // (a panel's cable to the winding it feeds is laid with no conductor of the bay's to show for it)
  if (p.wind) for (const b of bays) for (const f of feedsOf(b)) if (f.item === p.o && (f.w || 'hv') === p.t && !f.by && !out.some(e => e.bay === b.id) && !cut(b, p)) out.push({ bay: b.id, feed: f, to: null });
  if (p.fed && !out.some(e => e.bay)) { const b = bay(p.bay), f = b && feedsOf(b).find(v => !v.by); if (f) out.push({ bay: b.id, feed: f, to: f.item + ':' + (f.w || 'hv') }); }
  // (the lead the tool lays from a neutral to its resistor, where none is run by hand)
  if (p.neutral) for (const it of d.items) {
    for (const { t, k } of resistorsOf(it.type)) {
      const id = it[k];
      if (!id || !(p.neutral === 'ner' ? id === p.o : it.id === p.o && p.t === t)) continue;
      const n = it.id + ':' + t, hand = (on.get(n) || []).some(w => w.id !== skip && [w.a, w.b].some(e => e && e.o === id));
      if (!hand) out.push({ item: it.id, ner: id, to: p.neutral === 'ner' ? n : id + ':n' });
    }
  }
  return out;
}
const refAt = k => { const i = k.lastIndexOf(':'); return { o: k.slice(0, i), t: k.slice(i + 1) }; };
// (a bay whose own conductor to the winding was taken out)
const cut = (b, p) => Object.entries(b.runs || {}).some(([k, v]) => v.off && k.endsWith('>' + p.o + '.' + p.t));
/* Whether what a tap goes to has nothing else on it: the dead end of an arrester, a VT, an earth switch,
   or an earthing or auxiliary transformer. Led on from there, it is a circuit. */
const ends = (d, S, e, o) => e.stub && !!e.to && heldBy(d, S, pointOf(S, refAt(e.to)), o).length < 2;
/* The circuits on a point: { n, on: [what heldBy gives], in: the LV supplies among them } */
export function circuitsAt(d, S, p, o = {}) {
  const v = Object.assign({ on: wiresAt(d, S) }, o), l = heldBy(d, S, p, v), cir = l.filter(e => !ends(d, S, e, v)), k = [0, 1, 2, 3].map(i => cir.filter(e => e.ks && e.ks.has(i)).length);
  // (what a bay lays out itself, a bypass or a strung jumper beside its own run, is one circuit there)
  const runs = Math.max(...k);
  return { n: cir.filter(e => !e.ks).length + (p.wind || !p.slots ? runs : Math.min(runs, p.slots)), on: cir, in: l.filter(e => e.into) };
}
/* Where a conductor from a to b (either may be null: a loose end) would put more on a point than it is
   made for: [{ p, n, slots, on, why, supply?, only? }], on: what is there now, only: it cannot stay. The points past a tap count
   too: an arrester led on to a second bay puts that bay on the bushings it was tapped from. */
export function crowd(d, S, kind, a, b, { on = wiresAt(d, S), own: skip = null } = {}) {
  const more = { kind, a, b }, out = [], see = new Map();
  for (const p of [a, b]) if (p && p.t !== 'u') {
    see.set(at(p), p);
    if (p.stub) for (const e of heldBy(d, S, p, { on, skip })) { const q = e.to && pointOf(S, refAt(e.to)); if (q && q.t !== 'u') see.set(e.to, q); }
  }
  for (const p of see.values()) {
    if (!p.slots && !p.supply) continue;
    const now = circuitsAt(d, S, p, { on, skip }), then = circuitsAt(d, S, p, { on, skip, more });
    if (p.slots && then.n > p.slots && then.n > now.n) { const l = then.on.filter(e => !e.fresh); out.push({ p, n: then.n, slots: p.slots, on: l, why: p.why, only: p.neutral === 'wind' && l.some(e => e.ner) }); }
    else if (p.supply && then.in.length > p.supply && then.in.length > now.in.length) out.push({ p, n: then.in.length, slots: p.supply, on: now.in, why: p.whyIn, supply: true });
  }
  return out;
}
// Whether one more circuit is more than a point is made for
export const isFull = (d, S, p, kind, o = {}) => p.t !== 'u' && !!p.slots && circuitsAt(d, S, p, o).n >= p.slots;
/* Takes one of them (heldBy) off the point it is on, in d */
export function takeOff(d, e, drop) {
  if (e.wire) { drop(d, w => w.id === e.wire); return; }
  if (e.ner) { const it = d.items.find(i => i.id === e.item); if (it) for (const { k } of resistorsOf(it.type)) if (it[k] === e.ner) delete it[k]; return; }
  const f = findAny(d, e.bay);
  if (!f) return;
  if (e.feed) { for (const k of ['feeds', 'feedA']) if (f.bay[k] && f.bay[k].item === e.feed.item && (f.bay[k].w || 'hv') === (e.feed.w || 'hv')) delete f.bay[k]; } else f.bay.runs = Object.assign({}, f.bay.runs, { [e.key]: { off: true } });
}

/* Every point a conductor of this kind can be landed on, from the point it starts at or, with none,
   to start from: [{ ...point, busy }], the busbars among them (t: 'u'). busy: it has all it is made
   for on it, so taking it asks first. */
export function validPoints(d, S, kind, from = null, { own = null, kv = null } = {}) {
  const on = wiresAt(d, S), all = points(S).filter(p => p.takes.includes(kind)).concat(BARE.includes(kind) ? busPoints(S) : []);
  const said = (p, yes) => yes ? Object.assign({}, p, { busy: true }) : p;
  if (from) return all.filter(p => !mates(d, S, kind, from, p.t === 'u' ? pointOf(S, { o: p.o, t: 'u', u: alongBus(p.bus, from.p).u }) : p, { on, own, kv }))
    .map(p => said(p, p.t !== 'u' && crowd(d, S, kind, from, p, { on, own }).some(c => at(c.p) !== at(from))));
  return all.filter(p => !fits(kind, p)).map(p => said(p, isFull(d, S, p, kind, { on, skip: own })));
}
/* The points a conductor of this kind can start from: those that take it, and have somewhere to go */
export function startPoints(d, S, kind) {
  const all = validPoints(d, S, kind), on = wiresAt(d, S), to = p => q => !mates(d, S, kind, p.t === 'u' ? pointOf(S, { o: p.o, t: 'u', u: alongBus(p.bus, q.p).u }) : p, q.t === 'u' && p.t !== 'u' ? pointOf(S, { o: q.o, t: 'u', u: alongBus(q.bus, p.p).u }) : q, { on });
  const gone = new Set();
  return all.filter(p => {
    if (gone.has(p.key)) return true;
    const q = all.find(to(p));
    // (what it goes to can start one back)
    if (q) gone.add(q.key);
    return !!q;
  });
}
