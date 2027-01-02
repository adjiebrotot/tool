/* The pick of an Optimised cable in words and figures: what the drawing, the panels, the editor, the files and the
   report say of it. p is one of the picks of engine/optimise.js, r one of its rows, d the design. */

import { fmt, show } from './dom.js';
import { LIMITS } from './engine/optimise.js';

const METAL = { cu: 'Cu', al: 'Al' }, FULL = { cu: 'copper', al: 'aluminium' }, WITH = { wire: 'copper wires', alw: 'aluminium wires', al: 'aluminium sheath', pb: 'lead sheath' };
const big = v => +v >= 1000 ? (+v).toLocaleString('en-US') : fmt(+v), one = v => show(v, 1), and = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
export const amps = v => show(v, 0), cost = (v, whole = v >= 9.995) => show(v, whole ? 0 : 2), perMetre = c => c === 'USD' ? 'US$/m' : c + '/m', money = (v, c, whole) => c === 'USD' ? 'US$' + cost(v, whole) : c + ' ' + cost(v, whole);   // whole: a difference of two costs is rounded as they are
export const size = (mat, area) => `${area.toLocaleString('en-US')} mm² ${METAL[mat] || ''}`.trim(), sizeFull = (mat, area) => `${area.toLocaleString('en-US')} mm² ${FULL[mat] || ''}`.trim();

/* ---- Names ---- */
/* What a cable keeps as its pick (opt.pick), named: { name, maker, mat, area } */
export function named(o) {
  const k = o.pick; if (!k) return null; const r = k.row && o.list.rows[k.row - 1]; if (r) return { name: r.name || size(r.metal, r.size || 0), maker: r.maker || '', mat: r.metal, area: r.size };
  return k.size ? { name: size(k.metal, k.size) + (WITH[k.screen] ? ', ' + WITH[k.screen] : ''), maker: '', mat: k.metal, area: k.size } : null;
}
export const makerOf = (o, r) => o.method === 'list' && o.list.rows[r.i - 1]?.maker || '';
/* The maker in front, unless the name has it */
export const withMaker = (maker, name) => maker && !name.toLowerCase().includes(maker.toLowerCase()) ? maker + ' ' + name : name;

/* ---- The limits ---- in the order of LIMITS. ask: what it asks, in a sentence; asked: the same as a figure; has: what a
   cable has of it; fails: why it does not hold, after "but"; over: by how much it misses; least: it has to reach the figure */
const fault = who => ({ least: true, sub: v => `${big(v[1])} s`, ask: v => `The ${who} has to hold ${big(v[0])} kA for ${big(v[1])} s.`, asked: v => `${big(v[0])} kA for ${big(v[1])} s`, has: q => one(q.val) + ' kA', holds: q => `${q.all ? 'hold' : 'holds'} ${one(q.val)} kA`, fails: (q, v) => `its ${who} holds ${one(q.val)} kA, under ${big(v[0])} kA`, over: q => `Its ${who} is short by ${one(q.max - q.val)} kA.`, of: (q, v) => `${big(v[0])} of ${one(q.val)} kA` });
export const LIM = {
  current: { name: 'Continuous current' },
  conductor: { name: 'Conductor fault', ...fault('conductor') }, screen: { name: 'Screen fault', ...fault('screen') },
  stress: { name: 'Electric stress', ask: v => `The electric stress has to stay within ${big(v[0])} and ${big(v[1])} kV/mm.`, asked: v => `${big(v[0])} and ${big(v[1])} kV/mm`, has: q => `${one(q.both[0])} and ${one(q.both[1])} kV/mm`, fails: (q, v) => `its stress is ${one(q.both[0])} and ${one(q.both[1])} kV/mm, over ${big(v[0])} and ${big(v[1])}`, over: q => `Its stress is ${one(q.val - q.max)} kV/mm over.`, of: (q, v) => `${one(q.both[0])} of ${big(v[0])}, ${one(q.both[1])} of ${big(v[1])} kV/mm`, best: 'The lowest' },
  daily: { name: 'Daily load' },
  emergency: { name: 'Emergency overload', least: true, sub: v => `${big(v[1])} h`, ask: v => `It has to carry ${big(v[0])} × the load for ${big(v[1])} h.`, asked: v => `${big(v[0])} × the load for ${big(v[1])} h`, has: q => `${show(q.val, 2)} × the load`, holds: q => `${q.all ? 'carry' : 'carries'} ${show(q.val, 2)} × the load`, fails: (q, v) => `carries ${show(q.val, 2)} × the load for ${big(v[1])} h, under ${big(v[0])}`, over: q => `It is short by ${show(q.max - q.val, 2)} × the load.`, of: (q, v) => `${big(v[0])} of ${show(q.val, 2)} × the load` },
  drop: { name: 'Voltage drop', sub: v => `${big(v[1])} km`, ask: v => `The voltage drop has to stay within ${big(v[0])}% over ${big(v[1])} km.`, asked: v => `${big(v[0])}% over ${big(v[1])} km`, has: q => show(q.val, 2) + '%', fails: (q, v) => `its voltage drop is ${show(q.val, 2)}%, over ${big(v[0])}%`, over: q => `Its voltage drop is ${show(q.val - q.max, 2)}% over.`, of: (q, v) => `${show(q.val, 2)} of ${big(v[0])}%`, best: 'The lowest' },
  sheath: { name: 'Sheath voltage', sub: v => `${big(v[1])} km`, ask: v => `The sheath voltage has to stay within ${big(v[0])} V over ${big(v[1])} km.`, asked: v => `${big(v[0])} V over ${big(v[1])} km`, has: q => one(q.val) + ' V', fails: (q, v) => `its sheath is at ${one(q.val)} V, over ${big(v[0])} V`, over: q => `Its sheath voltage is ${one(q.val - q.max)} V over.`, of: (q, v) => `${one(q.val)} of ${big(v[0])} V`, best: 'The lowest' },
  field: { name: 'Magnetic field', ask: v => `The magnetic field has to stay within ${big(v)} µT, 1 m above the ground.`, asked: v => `${big(v)} µT`, has: q => one(q.val) + ' µT', fails: (q, v) => `its field is ${one(q.val)} µT, over ${big(v)} µT`, over: q => `Its field is ${one(q.val - q.max)} µT over.`, of: (q, v) => `${one(q.val)} of ${big(v)} µT`, best: 'The lowest' },
  diameter: { name: 'Largest diameter', ask: v => `The cable has to stay within ${big(v)} mm across.`, asked: v => `${big(v)} mm`, has: q => one(q.val) + ' mm', fails: (q, v) => `is ${one(q.val)} mm across, over ${big(v)} mm`, over: q => `It is ${one(q.val - q.max)} mm too wide.`, of: (q, v) => `${one(q.val)} of ${big(v)} mm`, best: 'The smallest' }
};
export const limitsOn = o => Object.keys(LIMITS).filter(k => o.limits[k]);
export const GOAL = {
  cost: { name: 'Lowest cable cost', sub: 'Price, or materials × 3', more: 'Costs more', first: 'Cheapest first.', best: 'cheapest' }, life: { name: 'Lowest lifetime cost', sub: 'Adds the losses over the years', more: 'Costs more over its life', first: 'Lowest lifetime cost first.', best: 'cheapest over its life' },
  diameter: { name: 'Smallest diameter', sub: 'For ducts and drums', more: 'Larger', first: 'Smallest first.', best: 'smallest' }, losses: { name: 'Lowest losses', sub: 'At the load typed', more: 'Loses more', first: 'Lowest losses first.', best: 'one that loses least' }
};
/* The state of a row in words, and its colour: 'on' | 'no' | '' */
export const stateOf = (p, r) => r.state === 'pick' ? 'The pick' : r.state === 'more' ? GOAL[p.goal].more : r.state === 'small' ? 'Too small' : r.state === 'limit' ? LIM[r.why].name : r.why, toneOf = r => r.state === 'pick' ? 'on' : r.state === 'small' || r.state === 'limit' ? 'no' : '';

/* ---- The circuits it serves ---- T of a row goes by the circuits of the design, I by p.loads */
export const tempOf = (d, p, r, j) => r.T?.[d.circuits.findIndex(c => c.id === p.loads[j].id)] ?? null;
/* The circuit that is hottest with a cable: what it is sized for */
export const hotOf = (d, p, r = p.pick) => { let b = 0; if (r) p.loads.forEach((_, j) => { if ((tempOf(d, p, r, j) ?? -1e9) > (tempOf(d, p, r, b) ?? -1e9)) b = j; }); return b; };
/* Why a row cannot do it, after "but" */
export function fails(d, p, r, o) {
  const no = r.state === 'limit' ? r.why : r.lim.find(q => q.key === 'emergency' && !q.ok)?.key; if (no) return LIM[no].fails(r.lim.find(q => q.key === no), o.limits[no]);
  const j = hotOf(d, p, r), I = r.I?.[j], need = p.loads[j].I, where = p.loads.length > 1 ? ' in ' + p.loads[j].name : ''; if (!I) return 'carries less than it has to';
  if (I < need) return `carries ${amps(I) === amps(need) ? one(I) : amps(I)} A${where}`; const T = tempOf(d, p, r, j); return r.solved && T ? `is at ${one(T)} °C${where} when solved in full` : 'carries less than it has to';   // the formulas passed it, and the full solve did not
}
/* The next cheaper one, and why it is not the pick. null: none is */
export function whyNot(d, p, o) {
  const r = p.cheaper && p.rows.find(q => q.i === p.cheaper); if (!r || !p.pick) return null; const k = p.pick, gap = { cost: k.cost - r.cost, life: k.life - r.life, diameter: k.De - r.De, losses: k.loss - r.loss }[p.goal];
  const saves = !(gap > 0.005) ? { diameter: 'is as wide', losses: 'loses as much' }[p.goal] || 'costs the same' : p.goal === 'diameter' ? `is ${one(gap)} mm smaller` : p.goal === 'losses' ? `loses ${one(gap)} W/m less` : `saves ${money(gap, p.currency, k.cost >= 9.995 && gap >= 0.95)}/m${p.goal === 'life' ? ' over its life' : ''}`; return `${r.name} ${saves} but ${fails(d, p, r, o)}.`;
}
/* The reason a row was left out, for a file: '' where it was not */
export function reasonOf(d, p, r, o) { if (r.state === 'pick' || r.state === 'more') return ''; if (r.state === 'bad') return r.why; const t = fails(d, p, r, o); return t[0].toUpperCase() + t.slice(1) + '.'; }

/* ---- Nothing passes ---- */
export const asksFor = (p, k, o) => k === 'current' ? (p.loads.length > 1 ? `The circuits have to carry ${and(p.loads.map(l => amps(l.I)))} A.` : `It has to carry ${amps(p.loads[0].I)} A.`) : LIM[k].ask(o.limits[k]);
export function bestOf(p, k) {
  const R = p.rows.filter(r => r.lim.some(q => q.key === k)), n = R.length, who = n === 1 ? 'The only cable' : `The best of ${n}`; if (!n) return ''; if (k === 'current') { const b = R.filter(r => r.I).sort((a, c) => c.room - a.room)[0]; return b ? `${who} carries about ${and(b.I.map(amps))} A.` : ''; }
  const L = R.map(r => r.lim.find(q => q.key === k)), least = LIM[k].least, b = L.reduce((a, q) => (least ? q.val > a.val : q.val / q.max < a.val / a.max) ? q : a), all = n > 1 && L.every(q => LIM[k].has(q) === LIM[k].has(b));
  return least ? `${all ? `All ${n} cables` : who} ${LIM[k].holds({ ...b, all })}.` : all ? `All ${n} cables have ${LIM[k].has(b)}.` : n === 1 ? `The only cable has ${LIM[k].has(b)}.` : `${LIM[k].best} of ${n} is ${LIM[k].has(b)}.`;
}
/* [what stops it, the best that there is] */
export const stopped = (p, o) => !p.none ? ['None of the sizes to try is in this range.', ''] : p.none.why ? [p.none.why, ''] : [asksFor(p, p.none.key, o), bestOf(p, p.none.key)];
/* What is drawn while nothing passes, and by how much it misses */
export function drawnFor(d, p) {
  const r = p.rows.find(q => q.i === p.drawn); if (!r) return null; const no = r.lim.filter(q => !q.ok), q = no.find(z => z.key === p.none?.key); if (!q) return [`${r.name}.`, ''];
  const j = hotOf(d, p, r); return [`${r.name}, the ${GOAL[p.goal].best} that misses ${no.length > 1 ? `only ${no.length} limits` : 'only this limit'}.`, q.key === 'current' ? (r.I ? `It is short by about ${amps(p.loads[j].I - r.I[j])} A${p.loads.length > 1 ? ' in ' + p.loads[j].name : ''}.` : '') : LIM[q.key].over(q)];
}
/* Each limit that is on, as a bar: [name, figure, share, holds]. The day has no figure of its own: it is in the temperature */
export function bars(d, p, o) {
  const r = p.pick, j = hotOf(d, p), T = r.lim.find(q => q.key === 'current'); return limitsOn(o).flatMap(k => {
    const q = r.lim.find(z => z.key === k), v = o.limits[k], n = LIM[k]; if (k === 'daily') return T ? [[n.name, `${one(T.val)} of ${big(T.max)} °C`, T.val / T.max, T.ok]] : []; if (!q) return []; if (k === 'current') return r.I ? [[n.name, `${amps(p.loads[j].I)} of ${amps(r.I[j])} A`, p.loads[j].I / r.I[j], q.ok]] : [];
    return [[n.name + (n.sub ? ', ' + n.sub(v) : ''), n.of(q, v), n.least ? q.max / q.val : q.val / q.max, q.ok]];
  });
}
/* What a limit asks for, as a figure: for the current, the loads */
export const askedFor = (p, k, o) => k === 'current' ? and(p.loads.map(l => amps(l.I))) + ' A' : LIM[k].asked(o.limits[k]);
