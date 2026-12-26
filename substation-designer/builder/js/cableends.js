/* Plant whose bushings stand in air, on a cable: the cable comes up in sealing ends of the plant's own, in a
   row beside its ground on the side its bushings face, and short leads go up from those to the bushings.
   A side of a phase-shifting transformer its bay is not ahead of has them (layout.js), and all such plant fed
   from a switchgear hall, whose cables go in to it by the trenches or round what stands between (indoor.js). */

import { DEFS, resolveParams } from './library.js';
import { place, xf } from './geo.js';
import { wayRound, beside } from './round.js';

const unit = (p, q) => { const x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const on = (p, h, m) => [p[0] + h[0] * m, p[1] + h[1] * m];
const mid = l => l.reduce((s, p) => [s[0] + p[0] / l.length, s[1] + p[1] / l.length], [0, 0]);
const rank = (l, m, h) => l.map((p, i) => [(p[1] - m[1]) * h[0] - (p[0] - m[0]) * h[1], i]).sort((p, q) => p[0] - q[0]).map(v => v[1]);

/* The sealing ends of side w of the item it (its layout), made for the class c: E, where each one's cable
   goes down (site), z, how deep; into, the way the cable heads to them; top(j) and bush[j], the lead's two
   ends; put(o, straight), draws them as the item's, on bay o's cable. */
export function sealingEnds(S, it, w, c, W) {
  const out = w === 'hv' ? 1 : -1, B = it.out, T = xf([it.item.x, it.item.y, 0], it.yaw), pit = Math.max((B.bund && B.bund.bx) || 0, (B.foot && B.foot.x) || 0) || 4;
  const X = out * (pit + 1.6), ys = B.term[w].map(p => p[1]), P = resolveParams(DEFS.cse, {}, c);
  const far = DEFS.cse.build(P, { c, ph: ys.map(y => y * out), W, live: [] }), yaw = it.yaw + (out > 0 ? 0 : Math.PI), at = xf(T([X, 0, 0]), yaw);
  return {
    E: far.ends.map(p => at([p[0], p[1], 0])), z: far.ends.map(p => p[2]), into: unit(T([out, 0, 0]), T([0, 0, 0])), top: j => at(far.term[j].t), bush: it.term[w],
    put(o, straight) {
      // (they are the plant's: what keeps clear of it keeps clear of them)
      for (const p of place(far.prims, T([X, 0, 0]), yaw, it.item.id, 'item')) S.prims.push(p);
      const xs = far.prims.filter(p => p.k === 'box').flatMap(p => [p.c[0] - p.s[0] / 2, p.c[0] + p.s[0] / 2]), r = Math.max(...ys) + 1;
      const rect = (x0, x1) => [[x0, -r], [x1, -r], [x1, r], [x0, r]].map(p => at([p[0], p[1], 0]));
      S.ends.push({ o, item: it.item.id, poly: rect(Math.min(...xs), Math.max(...xs)), room: rect(Math.min(...xs), far.ends[0][0] + (straight ? 0 : 2.5)) });
    },
  };
}

/* The cables' way in plan from A, where each phase's goes down, setting off along go, to the sealing ends Q.
   boxes: what they go round. trench(a, b): a way by the site's trenches, or null. Gives for each its end j
   and the points between, or null where there is no way. */
export function cableWays(A, go, Q, boxes, trench) {
  const { E, into } = Q, a = mid(A), e = mid(E), ra = rank(A, a, go), re = rank(E, e, into);
  const left = (e[1] - a[1]) * go[0] - (e[0] - a[0]) * go[1], ahead = (e[0] - a[0]) * go[0] + (e[1] - a[1]) * go[1];
  const straight = go[0] * into[0] + go[1] * into[1] > 0.9 && Math.abs(left) < 2 && ahead > 0.3, to = on(e, into, -2);
  const by = straight || !trench ? null : trench(a, to), way = straight || by ? null : wayRound({ from: on(a, go, 2), dir: go, to, into }, boxes);
  if (!straight && !by && !way) return null;
  const side = (m, h, k) => [m[0] - h[1] * k, m[1] + h[0] * k];
  return {
    straight,
    list: A.map((P0, i) => {
      const n = ra.indexOf(i), j = re[n], lane = (n - (A.length - 1) / 2) * (by ? 0.16 : 0.35), P1 = E[j];
      const line = straight ? [] : by ? [...beside(by.slice(1), lane, unit(by[0], by[1]), into), side(on(e, into, -1), into, lane), on(P1, into, -1)]
        : [on(P0, go, 1), side(on(a, go, 1), go, lane), ...beside(way, lane, go, into), side(on(e, into, -1), into, lane), on(P1, into, -1)];
      return { j, line };
    }),
  };
}
