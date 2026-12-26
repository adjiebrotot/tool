/* A hybrid switchgear module on the single line diagram: the devices it holds in their order from the
   busbar, with the symbols and tags the separate parts have, inside the dash-dot line that marks what
   is one unit (IEC 60617, the boundary of a group). sld.js draws a bay's stations and hands this one
   over with its own symbols (K). */

import { devices, twoBars } from './hybrid.js';

const LEN = 9, NODE = 3.4, GAP = 1.4, END = 1.8, SIDE = 12.6;   // a device; a branch to earth; between two devices; the conductor inside each end; the box past the earthing switches
/* Its stations: { v: the device, b0, b1 } along it from the end met first (way -1: the line's), and its
   length. least(v): the least length of a device's place, for its tag. two: a name stands over the tag.
   One with a bushing to each of two busbars has two legs at their end (fork: how long, and where its
   middle bushing's, a, and its end bushing's, c, run beside the bay's line), busbar 1's on the left:
   near, which of the two the module stands under. */
export function hybPlan(P, desig, way = 1, least = () => 0, two = false, near = 2) {
  const all = devices(P, desig, near), legs = twoBars(P), list = legs ? all.slice(4) : all, at = [];
  const es = v => v && v.k === 'es', row = way < 0 ? list.slice().reverse() : list, end = v => END + (es(v) ? (two ? 6.6 : 3.6) : v.k === 'ct' ? 3 : 0);   // (room for its tag, for its ratings)
  const L = legs ? END + LEN + 1 + NODE + (two ? 7 : 2.6) : 0, a = near === 1 ? -5 : 5, fork = legs ? { L, a, c: -a, at: all.slice(0, 4).map((v, i) => ({ v, a: i < 2 ? -a : a, b0: i % 2 ? END + LEN + 1 : END, b1: i % 2 ? END + LEN + 1 + NODE : END + LEN + 1 })) } : null;
  let b = legs && way > 0 ? L + GAP : end(row[0]);
  row.forEach((v, i) => { const l = es(v) ? NODE : Math.max(LEN, least(v)); if (i && !es(v) && !es(row[i - 1])) b += GAP; at.push({ v, b0: b, b1: b + l }); b += l; });
  const side = all.some(es) ? (two ? 15.6 : SIDE) : 4.2;
  if (fork) return { at, len: b + (way > 0 ? end(row[row.length - 1]) : L + GAP), side, legs: side + 5, fork, way };
  return { at, len: b + end(row[row.length - 1]), side };
}
/* Drawn from (x, y): down or up the page (dir 1 or -1), or along a busbar to the right (flat), its
   earthing switches on the left, or below. Gives its box { x0, y0, x1, y1 } and its CTs' places. */
export function drawHyb(sc, K, e, x, y, dir, plan, flat, cls) {
  const id = e.id, at = (b, a) => flat ? [x + b, y - a] : [x + a, y + dir * b], cts = [];
  const wire = (b0, b1) => { if (b1 - b0 > 1e-6) sc.pl([at(b0, 0), at(b1, 0)], cls.eq, id); };
  const F = plan.fork;
  let wide = plan.legs;   // (how far out the outline goes past the two legs and their labels)
  let b = F && plan.way > 0 ? F.L : 0;
  for (const { v, b0, b1 } of plan.at) {
    const m = (b0 + b1) / 2, c = at(m, 0), q = { type: v.k, desig: v.d, P: v.k === 'ct' ? {} : { state: v.closed ? 'closed' : 'open' } };
    sc.used.add(K.useOf(q));
    if (v.k === 'es') {
      const p = at(m, -2);
      wire(b, b1); sc.pl([c, p], cls.eq, id); sc.dot(c, id);
      K.shunt(sc, 'es', K.frame(p[0], p[1], flat ? 0 : -1, flat ? 1 : 0), id, v.closed);
      const t = K.tag(q);
      if (flat) sc.txt(p[0] + 1.6, y + 11.4, (K.over(q) ? K.over(q) + ' ' : '') + t, K.FS.rt, 'sd-s', 'start', id);
      else { sc.txt(p[0] - 1, p[1] - 2.8, t, K.FS.rt, 'sd-s', 'end', id); if (K.over(q)) sc.txt(p[0] - 1, p[1] - 2.8 - K.RP, K.over(q), K.FS.rt, 'sd-s', 'end', id); }
    } else {
      const h = v.k === 'ct' ? 4 : LEN / 2;
      wire(b, m - h); wire(m + h, b1);
      K.series(sc, v.k, flat ? K.H(c[0], c[1]) : K.V(c[0], c[1]), id, v.k === 'ct' ? K.cores : 0, !!v.closed);
      const rl = K.lines(v.k);
      if (flat) { sc.txt(c[0], y - 5.6 - rl.length * K.RP, K.tag(q), K.FS.el, 'sd-s', 'middle', id); rl.forEach((l, i) => sc.txt(c[0], y - 5.6 - (rl.length - 1 - i) * K.RP, l, K.FS.rt, 'sd-s sd-soft', 'middle', id)); }
      else { sc.txt(x + 5, c[1] + 0.75, K.tag(q), K.FS.el, 'sd-s', 'start', id); rl.forEach((l, i) => sc.txt(x + 5, c[1] + 0.75 + (i + 1) * K.RP, l, K.FS.rt, 'sd-s sd-soft', 'start', id)); }
      if (v.k === 'ct') cts.push({ s: v.s, x: c[0], y: c[1] });
    }
    b = b1;
  }
  wire(b, F && plan.way < 0 ? plan.len - F.L : plan.len);
  if (F) {
    const from = q => (plan.way > 0 ? q : plan.len - q), line = (q0, q1, a) => sc.pl([at(from(q0), a), at(from(q1), a)], cls.eq, id);
    for (const { v, a, b0, b1 } of F.at) {
      const m = v.k === 'ds' ? b0 + LEN / 2 : (b0 + b1) / 2, c = at(from(m), a), s = Math.sign(a), q = { type: v.k, desig: v.d, P: { state: v.closed ? 'closed' : 'open' } }, end = s < 0 ? 'end' : 'start';
      sc.used.add(K.useOf(q));
      if (v.k === 'ds') {
        line(0, b0, a);
        K.series(sc, 'ds', flat ? K.H(c[0], c[1]) : K.V(c[0], c[1]), id, 0, !!v.closed);
        const rl = K.lines('ds'), x1 = c[0] + s * 3.8;
        if (!flat) wide = Math.max(wide, 11 + K.wide(K.tag(q)));
        if (flat) sc.txt(c[0], c[1] - s * 5.6, K.tag(q), K.FS.el, 'sd-s', 'middle', id);
        else { sc.txt(x1, c[1] + 0.75, K.tag(q), K.FS.el, 'sd-s', end, id); rl.forEach((l, i) => sc.txt(x1, c[1] + 0.75 + (i + 1) * K.RP, l, K.FS.rt, 'sd-s sd-soft', end, id)); }
      } else {
        const p = at(from(m), a + 2 * s);
        line(b0 - 1, F.L, a); sc.pl([c, p], cls.eq, id); sc.dot(c, id);
        K.shunt(sc, 'es', K.frame(p[0], p[1], flat ? 0 : s, flat ? -s : 0), id, v.closed);
        // (its tag on the side away from its disconnector's)
        const over = K.over(q), t = [p[0] + s, p[1] + (from(1) > from(0) === dir > 0 && !flat ? 4.2 + (over ? K.RP : 0) : -2.8)];
        sc.txt(t[0], t[1], K.tag(q), K.FS.rt, 'sd-s', end, id); if (over) sc.txt(t[0], t[1] - K.RP, over, K.FS.rt, 'sd-s', end, id);
      }
    }
    sc.pl([at(from(F.L), -5), at(from(F.L), 5)], cls.eq, id); sc.dot(at(from(F.L), 0), id);
  }
  const far = flat ? Math.min(plan.side, SIDE) : plan.side;
  if (F) {
    // (wider round the two legs than round the rest)
    const q = [0.5, F.L + 0.9, plan.len - 0.5].map(v => (plan.way > 0 ? v : plan.len - v)), out = [at(q[0], -wide), at(q[0], wide), at(q[1], wide), at(q[1], 4.2), at(q[2], 4.2), at(q[2], -far), at(q[1], -far), at(q[1], -wide)], xs = out.map(v => v[0]), ys = out.map(v => v[1]);
    sc.pl([...out, out[0]], cls.thin, id, 'dd');
    sc.used.add('hyb');
    return { box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, cts };
  }
  const p = at(0.5, -far), r = at(plan.len - 0.5, 4.2);
  const box = { x0: Math.min(p[0], r[0]), y0: Math.min(p[1], r[1]), x1: Math.max(p[0], r[0]), y1: Math.max(p[1], r[1]) };
  sc.pl([[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1], [box.x0, box.y0]], cls.thin, id, 'dd');
  sc.used.add('hyb');
  return { box, cts: cts.sort((a, b) => (a.s === 'b' ? 0 : 1) - (b.s === 'b' ? 0 : 1)) };
}
