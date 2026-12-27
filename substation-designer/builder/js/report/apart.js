/* What sets a design apart from another: the kinds of equipment it uses and how it is arranged, the least
   common first. Each is something the 3D pictures can light up; the words for it are in report-facts.js. */

import { isTx } from '../windings.js';
import { isDiam } from '../model.js';
import { houseOf } from '../indoor.js';
import { statusMap } from '../status.js';

// How much of a sight each is: a kind that most substations have comes low
const RARE = {
  'ds:pg': 10, 'ds:kn': 10, 'ds:vb': 9, 'ds:db': 8, 'ds:cb': 7, hyb: 10, cbdt: 9, 'cb:quad': 9, 'cb:double': 8, 'cb:vac': 6, 'cb:single': 5,
  'bus:ring': 9, 'bus:dbrk': 9, 'bus:bh': 9, 'bus:mtb': 8, 'bus:dbb': 8, 'bus:sbbs': 5, 'bus:tubular': 6, 'bus:strung': 5.5, 'indoor:gis': 8, 'indoor:mc': 6,
  pst: 9, statcom: 9, syncon: 9, hfilter: 8, reactor: 8, capbank: 7, lt: 8, 'gantry:opgw': 6, gantry: 4, tower: 5, mast: 5, nwall: 6, fw: 5, ner: 5, zig: 5, dg: 4, cvt: 4, 'ct:tank': 5, 'ct:head': 3, sa: 4, cse: 4,
};
const PLANT = ['pst', 'statcom', 'syncon', 'hfilter', 'reactor', 'capbank', 'tower', 'mast', 'nwall', 'fw', 'ner', 'zig', 'dg'];

/* → [{ key, n, where: [[a switchyard's name, how many]] (none for plant of the site), kv (the highest), glow
   (the owners lit), P (of the one shown), and what its words need }], at most `most`, a disconnector always
   among them. What is to be removed is counted, as in the rest of the document, and never the one shown. face: how far to the front a point stands, so that the one shown has nothing before it. */
export function apart(S, d, f, face, most = 6) {
  const B = f.box, sm = statusMap(d), stays = id => sm.get(id) !== 'rm', out = [];
  const mid = id => { const b = B.get(id); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; }, front = L => L.slice().sort((a, b) => face(mid(b)) - face(mid(a)))[0];
  const put = (key, o) => out.push({ key, score: RARE[key], ...o });
  const yards = f.yards.map(y => ({ y, yi: S.yards.find(v => v.id === y.id) })), open = yards.filter(q => !q.y.indoor);
  // The equipment of the bays, by kind: the one shown stands in the switchyard of the highest voltage
  const kinds = new Map();
  for (const { y } of open) for (const R of Object.values(S.els)) {
    const t = R.el.type;
    if (!R.yard || R.yard.id !== y.id || !B.has(R.el.id)) continue;
    const key = t === 'ds' || t === 'cb' || t === 'ct' ? t + ':' + R.P.variant : t === 'gantry' && R.P.opgw && R.P.opgw !== 'none' ? 'gantry:opgw' : t;
    if (!RARE[key]) continue;
    if (!kinds.has(key)) kinds.set(key, []);
    kinds.get(key).push({ y, id: R.el.id, P: R.P });
  }
  // (a disconnector tells its type best open, and a pantograph closed: one that stands so is taken where there is one)
  for (const [key, L] of kinds) {
    const on = L.filter(q => stays(q.id));
    if (!on.length) continue;
    const top = on.filter(q => q.y.id === on[0].y.id), told = top.filter(q => q.P.state === (key === 'ds:pg' ? 'closed' : 'open')), id = front((/^ds/.test(key) && told.length ? told : top).map(q => q.id)), where = open.map(({ y }) => [y.name, L.filter(q => q.y.id === y.id).length]).filter(w => w[1]);
    put(key, { n: L.length, where, kv: on[0].y.kv, glow: [id], P: L.find(q => q.id === id).P, h: Math.round(B.get(id).z1 * 10) / 10 });
  }
  // The busbars and how the circuits are switched to them
  const bars = new Map();
  for (const { y, yi } of open) {
    const ids = yi.buses.filter(b => b.phases.length && B.has(b.id)).map(b => b.id);
    if (!ids.length) continue;
    const types = [...new Set(yi.buses.map(b => b.type))], type = types.length === 1 ? types[0] : '', o = { yard: y.name, type, tube: Math.round(yi.c.tube * 1000), z: Math.round(yi.c.busZ * 10) / 10, buses: ids.length };
    const add = (key, glow) => { if (!bars.has(key)) bars.set(key, { ...o, kv: y.kv, glow, where: [] }); bars.get(key).where.push([y.name, 0]); };
    if (isDiam(yi.yard)) {
      // (the breakers of one row between the busbars, or all of a ring)
      const rows = S.bays.filter(b => b.yardId === y.id).map(b => b.placed.filter(R => /^(cb|cbdt|hyb)$/.test(R.el.type) && B.has(R.el.id)).map(R => R.el.id)).filter(l => l.length > 1);
      if (rows.length) add('bus:' + y.key, y.key === 'ring' ? rows.flat() : rows.sort((a, b) => face(mid(b[0])) - face(mid(a[0])))[0]);
    } else if (y.key === 'dbb' && ids.length > 1 || y.key === 'mtb' && ids.length > 1 || y.key === 'sbbs' && ids.length > 1) add('bus:' + y.key, ids);
    if (type && !bars.has('bus:' + y.key)) add('bus:' + type, ids); else if (type && isDiam(yi.yard)) add('bus:' + type, ids);
  }
  for (const [key, o] of bars) put(key, o);
  // The switchboards in their buildings, shown with the roof off
  for (const gear of ['gis', 'mc']) {
    const L = yards.filter(q => q.y.indoor && q.yi.indoor.gear === gear && B.has(q.y.id));
    if (!L.length) continue;
    const { y, yi } = L[0], H = houseOf(yi.indoor);
    put('indoor:' + gear, { where: L.map(q => [q.y.name, 0]), kv: y.kv, one: L.length === 1, L: Math.round(H.L), W: Math.round(H.W), panels: yi.indoor.panels.length, inside: y.id, glow: S.bays.filter(b => b.yardId === y.id).flatMap(b => [b.id, ...b.placed.map(R => R.el.id)]).concat(yi.buses.map(b => b.id)) });
  }
  for (const key of PLANT) {
    const L = Object.values(S.items).filter(R => R.item.type === key && !isTx(R.item.type) && B.has(R.item.id)).map(R => R.item.id), on = L.filter(stays);
    if (on.length) { const id = front(on); put(key, { n: L.length, where: [], glow: [id], P: S.items[id].P, h: Math.round(B.get(id).z1 * 10) / 10 }); }
  }
  const all = out.sort((a, b) => b.score - a.score || (b.kv || 0) - (a.kv || 0)), L = all.slice(0, most), ds = all.find(q => /^ds:/.test(q.key));
  if (ds && !L.includes(ds)) L[L.length - 1] = ds;
  return L;
}
