/* What a hybrid switchgear module (hyb) holds. It is one piece of equipment and several devices: a
   circuit breaker, the disconnectors and earthing switches either side of it and its current
   transformers. The rules, the single line diagram, the schedule and the plates ask here, so each
   takes the module for the same things.

     a is the end towards the busbar, b the end towards the line, whichever way the bay runs.
     sides    which ends have a disconnector: a three-position switch, closed, open or earthed.
              Earthed, it stands open and connects the breaker's side of it to earth
     swA, swB where each stands in service
     es       a fast-acting earthing switch on the circuit, outside the disconnector (b), or none
     earthB   where it stands
     cts      the ends with current transformers, between the breaker and the disconnector
     bars     its bushings to busbars: one, or two for a double busbar. With two (PASS M0 DBB, and
              the makers' like forms) the middle bushing, a, goes to the busbar the module stands
              under and the one at its end, c, to the next busbar behind it (busBehind), each through
              a three-position switch of its own; its transformers are on the circuit's side
     swC      where the switch to the busbar behind stands */

export const HYB = { state: 'closed', sides: 'both', swA: 'closed', swB: 'closed', es: 'b', earthB: 'open', cts: 'b', bars: 'one', swC: 'open' };
export const isHyb = e => !!e && e.type === 'hyb';
const val = (P, k) => (P && P[k] != null ? P[k] : HYB[k]);
export const twoBars = P => val(P, 'bars') === 'two';
export const hasSw = (P, s) => (twoBars(P) && s !== 'b') || ['both', s].includes(val(P, 'sides'));
export const hasCt = (P, s) => twoBars(P) ? s === 'b' && val(P, 'cts') !== 'none' : ['both', s].includes(val(P, 'cts'));
export const hasEs = P => val(P, 'es') === 'b';
const sw = (P, s) => val(P, 'sw' + s.toUpperCase());

/* Its devices in order from the busbar out, each { k: its kind as a part (cb, ds, es, ct), s: its
   end, d: its designation, closed }. An earthing switch comes on the side of the disconnector it
   earths: the breaker's for a three-position switch, the circuit's for the fast one. desig: the
   module's own designation, its breaker's; the nth of a diameter's (Q02) has disconnectors Q21 and
   Q22 and transformers T12, as the separate parts there, and earthing switches Q25, Q26 and Q28.
   near: which of a double busbar's two, 1 or 2, the module stands under, for one with a bushing to
   each: Q1 goes to busbar 1 and Q2 to busbar 2, as the separate disconnectors do. */
export function devices(P, desig = 'Q0', near = 2) {
  const out = [], three = s => sw(P, s), n = (/^Q0([1-9])$/.exec(desig) || [])[1], ds = { a: n ? 'Q' + n + '1' : 'Q1', b: n ? 'Q' + n + '2' : 'Q9' }, ct = i => n ? 'T' + i + n : 'T' + i, es = n ? { a: 'Q' + n + '5', b: 'Q' + n + '6', line: 'Q' + n + '8' } : { a: 'Q51', b: 'Q52', line: 'Q8' };
  if (twoBars(P)) for (const [s, b] of [['c', 3 - near], ['a', near]]) out.push({ k: 'ds', s, d: 'Q' + b, closed: three(s) === 'closed' }, { k: 'es', s, d: b === 1 ? 'Q51' : 'Q53', closed: three(s) === 'earthed' });
  else if (hasSw(P, 'a')) out.push({ k: 'ds', s: 'a', d: ds.a, closed: three('a') === 'closed' }, { k: 'es', s: 'a', d: es.a, closed: three('a') === 'earthed' });
  if (hasCt(P, 'a')) out.push({ k: 'ct', s: 'a', d: ct(hasCt(P, 'b') ? 2 : 1) });
  out.push({ k: 'cb', s: null, d: desig, closed: val(P, 'state') === 'closed' });
  if (hasCt(P, 'b')) out.push({ k: 'ct', s: 'b', d: ct(1) });
  if (hasSw(P, 'b')) out.push({ k: 'es', s: 'b', d: es.b, closed: three('b') === 'earthed' }, { k: 'ds', s: 'b', d: ds.b, closed: three('b') === 'closed' });
  if (hasEs(P)) out.push({ k: 'es', s: 'b', d: es.line, closed: val(P, 'earthB') === 'closed', fast: true });
  return out;
}

/* The bay's equipment with each module taken apart into what it holds, in its place along the bay:
   what the rules read (rules.js). Each piece keeps the module's id, so a finding points at the module,
   and says what it is of. A three-position switch is a disconnector with its earthing switch on the
   breaker's side, as one part is. The busbar comes to the module's own disconnector, or, where it has
   none on that side, straight to the breaker. y: the switchyard. */
export function unfold(bay, y) {
  if (!bay.eq.some(isHyb)) return bay.eq;
  return bay.eq.flatMap(e => {
    if (!isHyb(e)) return [e];
    const way = lineWay(e, bay, y), two = twoBars(e.P), far = busBehind(e, bay, y), list = devices(e.P, e.desig || 'Q0', nearOf(e, bay, y)).filter(v => v.k !== 'es' || v.fast), n0 = list.findIndex(v => v.k === 'cb'), tie = two ? 1 : list[0].k === 'ds' ? 0 : n0;
    return list.map((v, i) => Object.assign({ id: e.id, type: v.k, desig: v.d, x: e.x + way * (i - n0) * 0.05, of: e, P: { ...(v.k === 'ds' ? { es: v.s === 'b' ? 'a' : 'b' } : {}) } },
      two && !i && far ? { bus: far.id } : {}, e.bus && i === tie ? { bus: e.bus } : {}, e.link && i === tie ? { link: e.link } : {}));
  });
}
// Which way along the bay its circuit lies from it: 1 out from the busbars, -1 where its own busbar is past it
export function lineWay(e, bay, y) {
  const u = e.bus && !bay.inline && !bay.end && !bay.free && y.buses.find(b => b.id === e.bus);
  return u && bay.side * u.s > e.x + 0.5 ? -1 : 1;
}
/* The busbar the bushing at a module's end reaches: the next one behind the busbar the module is on,
   away from its circuit, over the same column. Null where it has no such bushing or no busbar is there. */
export function busBehind(e, bay, y) {
  if (!isHyb(e) || !twoBars(e.P) || !e.bus || e.link || !y || bay.inline || bay.end || bay.free || bay.kind === 'coupler') return null;
  const u = y.buses.find(b => b.id === e.bus), way = lineWay(e, bay, y) * bay.side;
  if (!u) return null;
  return y.buses.filter(b => way * (u.s - b.s) > 0.5 && (b.from == null || bay.col >= b.from) && (b.to == null || bay.col <= b.to)).sort((a, b) => way * (b.s - a.s))[0] || null;
}
// Which of the two, 1 or 2 in the order the switchyard names them, it stands under
export function nearOf(e, bay, y) {
  const far = busBehind(e, bay, y);
  return far && y.buses.indexOf(far) > y.buses.findIndex(b => b.id === e.bus) ? 1 : 2;
}
/* What cannot stand closed together in it, or null: the interlocks a maker builds in. 'line': the line
   disconnector and the fast earthing switch. 'bus': the busbar through closed contacts to an earthing
   switch that is closed. */
export function clash(P) {
  const on = devices(P), is = (k, s, fast) => on.find(v => v.k === k && v.s === s && !!v.fast === !!fast), shut = v => !v || v.closed;
  const fast = is('es', 'b', true), dsB = is('ds', 'b');
  if (dsB && dsB.closed && fast && fast.closed) return 'line';
  const two = twoBars(P), eC = two && is('es', 'c'), eA = eC && eC.closed ? eC : is('es', 'a'), eB = is('es', 'b'), n1 = two ? is('ds', 'a').closed || is('ds', 'c').closed : shut(is('ds', 'a')), n2 = n1 && shut(is('cb', null)), n3 = n2 && shut(dsB);
  return (n1 && eA && eA.closed) || (n2 && eB && eB.closed) || (n3 && fast && fast.closed) ? 'bus' : null;
}
// What it holds, in the words of the equipment schedule: what is bought, then a switch not standing as usual
export function holds(P) {
  const at = v => ({ both: 'both sides', a: 'bus side', b: 'line side' }[v]), out = [twoBars(P) ? 'disconnector and earthing switch to each of two busbars' + (hasSw(P, 'b') ? ' and line side' : '') : 'disconnector and earthing switch ' + at(val(P, 'sides'))];
  if (hasEs(P)) out.push('fast-acting line earthing switch');
  out.push(val(P, 'cts') === 'none' ? 'no CTs' : 'CTs ' + at(twoBars(P) ? 'b' : val(P, 'cts')));
  if (P && P.frame === 'pole') out.push('a frame for each pole');
  for (const s of ['a', 'b']) if (hasSw(P, s) && sw(P, s) !== 'closed') out.push((twoBars(P) && s === 'a' ? 'front busbar' : at(s)) + ' disconnector ' + (sw(P, s) === 'open' ? 'open' : 'open and earthed'));
  if (twoBars(P)) out.push('rear busbar disconnector ' + { closed: 'closed', open: 'open', earthed: 'open and earthed' }[sw(P, 'c')]);
  if (hasEs(P) && val(P, 'earthB') === 'closed') out.push('line earthed');
  return out;
}
/* What a module put into a bay takes the place of: the breaker nearest to where it is put, the current
   transformers and earthing switches beside that breaker, and the next disconnector on either side.
   run: the bay's pieces in line, in order, without those on a busbar; head: the disconnector on the
   bay's only busbar, or null where it has several, whose disconnectors all stay (a module has one
   connection to a busbar). Gives { brk, out: what goes, bus: whether head goes, P: its own settings,
   read from theirs } or null where no breaker stands. */
export function standsFor(run, head, near = null) {
  const brks = run.filter(e => e.type === 'cb' || e.type === 'cbdt');
  if (!brks.length) return null;
  const brk = near == null ? brks[0] : brks.slice().sort((a, b) => Math.abs(a.x - near) - Math.abs(b.x - near))[0], i = run.indexOf(brk);
  const side = dir => {
    const got = [], es = e => e && e.type === 'es';
    let k = i + dir;
    for (; run[k] && (run[k].type === 'ct' || es(run[k])); k += dir) got.push(run[k]);
    const ds = run[k] && run[k].type === 'ds' ? run[k] : null;
    if (ds) { got.push(ds); if (dir > 0 && es(run[k + 1])) got.push(run[k + 1]); }
    return { got, ds, ct: got.find(e => e.type === 'ct'), es: got.some(es) };
  };
  const A = side(-1), B = side(1), dsA = A.ds || (i - A.got.length <= 0 ? head : null), P = {};
  const take = (e, ks) => { for (const k of ks) if (e && e.P && e.P[k] != null) P[k] = e.P[k]; };
  take(brk, ['state', 'Ir', 'Isc', 'mat']); take(B.ct || A.ct, ['ratio', 'cores']);
  const sides = dsA && B.ds ? 'both' : dsA ? 'a' : 'b', cts = A.ct && B.ct ? 'both' : A.ct ? 'a' : 'b', es = B.ds || B.es || !dsA ? 'b' : 'none';
  for (const [k, v] of Object.entries({ sides, cts, es })) if (v !== HYB[k]) P[k] = v;
  if (dsA && dsA.P && dsA.P.state === 'open') P.swA = 'open';
  if (B.ds && B.ds.P && B.ds.P.state === 'open') P.swB = 'open';
  return { brk, out: [...A.got, ...B.got, ...(dsA && dsA === head ? [head] : [])], bus: !!dsA && dsA === head, P };
}
