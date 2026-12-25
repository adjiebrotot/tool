/* Transmission towers inside the substation, under a long way out. A line leaves its gantry on a
   slack span: about 25 m plus 6 cm a kV of Um to the first structure (lines.js). On a big plot, or
   with the yard far from the side its lines cross, the land's edge is much further than that, and the
   Quick Builder stands towers between the two (generator.js fitSite): the Transmission tower component
   and line spans from the gantry to it and on to the next, as they would be placed by hand.

   How long is long is a judgement, taken from no standard: a gantry's span up to twice the slack span
   above, and a span between two towers, each a dead end, up to three times that. */

import { layoutItem } from './layout.js';
import { lineRows } from './lines.js';
import { formFor } from './parts/transmission-tower.js';
import { itemFoot, groundOf, gapBetween } from './rules.js';
import { addWire, pointOf } from './conductors.js';
import { landOf, fenceOf, sdist } from './plot.js';

const R2 = v => Math.round(v * 100) / 100, deg = u => R2((Math.atan2(u[1], u[0]) * 180 / Math.PI + 360) % 360);
export const reachOf = Um => 2 * (25 + 0.06 * Um);
const BETWEEN = 3;
// Clear ground round a tower's legs, by what stands there
const ROOM = { road: 4, trench: 1, duct: 1, bld: 3, tx: 3, tx3: 3, pst: 3, reactor: 3, statcom: 3, syncon: 3 };

// The lines out of design d (S its layout) with a span longer than its gantry takes: { row, F, D, reach }, D the span
export function longLines(d, S, land = landOf(d.site)) {
  const out = [];
  for (const row of lineRows(S, land)) {
    const F = row.set[0];
    if (F.cable || F.tower) continue;
    const D = row.row - Math.max(...row.set.map(q => row.along(q.mid))), reach = reachOf(F.Um);
    if (D > reach) out.push({ row, F, D, reach });
  }
  return out;
}

/* The towers under those lines, and the spans to them, added to d. A line with no clear ground on its
   way is left as it is. relay: d laid out again. Gives how many towers it stood. */
export function supportLines(d, S, relay) {
  const lines = longLines(d, S);
  if (!lines.length) return 0;
  const fence = fenceOf(d.site).pg, ground = [], ways = lineRows(S, landOf(d.site)).filter(q => !q.set[0].cable);
  for (const R of Object.values(S.items)) if (R.item.type !== 'barrier') ground.push([groundOf(R), ROOM[R.item.type] || 2]);
  for (const b of S.bays) if (b.strip) ground.push([b.strip, 2]);
  for (const y of S.yards) if (y.house) ground.push([y.house, ROOM.bld]);
  const spot = (q, s) => [0, 1].map(i => R2(q.u[i] * (q.row - s) + q.n[i] * q.cLat));   // (s: how far short of the structure past the land)
  // The corridor of a line that leaves another way, from its gantry to past the land
  const across = (q, p, half) => ways.some(w => {
    if (w === q || w.u[0] * q.u[0] + w.u[1] * q.u[1] > 0.99) return false;
    const t = w.along(p), a = Math.min(...w.set.map(F => w.along(F.mid))), wide = Math.max(...w.set.flatMap(F => F.ends.map(e => Math.abs(w.lat(e) - w.cLat))));
    return t > a - half && t < w.row + half && Math.abs(w.lat(p) - w.cLat) < wide + half + 3;
  });
  const free = (q, it) => {
    const R = layoutItem(d, it).items[it.id], pg = itemFoot(R);
    return pg.every(p => sdist(p, fence) > 2) && !ground.some(([g, m]) => gapBetween(pg, g) < m) && !across(q, [it.x, it.y], R.out.foot.y) ? pg : null;
  };
  const chains = [];
  let n = 0;
  for (const { row: q, F, D, reach } of lines) {
    const pair = q.set.length === 2, chain = [], rot = deg(q.u);
    const stand = (at, lo, hi) => {
      for (let k = 0; k <= 2 * (hi - lo); k++) {
        const s = at + (k % 2 ? 1 : -1) * Math.ceil(k / 2) / 2;
        if (s < lo || s > hi) continue;
        const [x, y] = spot(q, D - s), it = { id: 'tw' + (n + 1), type: 'tower', x, y, rot, desig: 'TW' + (n + 1), yard: F.yard, P: { form: formFor(F.Um, !pair) } }, pg = free(q, it);
        if (pg) { ground.push([pg, 2]); chain.push(it); n++; return s; }
      }
      return null;
    };
    // The first midway, or as far out as the gantry's span goes; the rest of the way in even spans
    let s = stand(Math.min(D / 2, reach), reach / 2, D - reach / 2);
    while (s != null && D - s > BETWEEN * reach) {
      const step = (D - s) / Math.ceil((D - s) / (BETWEEN * reach));
      s = stand(s + step, s + step * 0.7, Math.min(s + step * 1.3, D - reach / 2));
    }
    if (chain.length) { d.items.push(...chain); chains.push({ q, chain }); }
  }
  if (!n) return 0;
  const L = relay(d), at = (o, t) => pointOf(L, { o, t });
  for (const { q, chain } of chains) q.set.forEach((F, j) => {
    // (of a pair, the one on the right looking out takes the right arms)
    const c = q.set.length === 2 && j === 0 ? '2' : '1';
    let from = at(F.R.el.id, 'end');
    for (const it of chain) { addWire(d, from, at(it.id, 'c' + c), { kind: 'line' }); from = at(it.id, 'l' + c); }
  });
  return n;
}
