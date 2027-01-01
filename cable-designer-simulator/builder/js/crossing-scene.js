/* The crossing in space, and how it is seen: where the cables, what holds them and what crosses them lie
   in a block of ground, and the view that puts each metre of the route over the same metre of the graph
   under it. The 3D picture (crossing3d.js), the Crossing view (crossing-view.js), its flat stand-in and
   the Cable Study Report (report/drawn.js) all draw from here, so none of them can place a thing elsewhere.

   In the design z runs along the route, x across it and d is the depth. In space X is along the route to
   the right, Y is up and Z comes towards the eye, so that the cables lie in their order on the section
   when they are seen from their right end: X = z, Y = -d, Z = x0 - x, where x0 is the middle of the
   cables, from which the solver (engine/crossing.js) measures a crossing.

   The eye is far away: nothing gets smaller with distance, and a metre of the route is as wide at any
   depth. It turns only so far to either side and never goes under the ground, so the route always runs
   from left to right. The block is cut where the graph begins and where it ends. */

import { layers } from './engine/cable.js';
import { formation, ducts, partPolys, eccD } from './engine/build.js';

const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), S = v => +v.toFixed(1);
export const TURN = 40, TILT = [12, 90];   // degrees: to either side; from just over the ground to straight above
const LEAST = 1;   // m each way: the shortest stretch shown

/* What crosses, as parallel lines: o across its own direction, d deep, r its radius and ins what lies round it, m. */
export function lines(d, x) {
  if (x.kind === 'circuit') { const cab = d.cables.find(c => c.id === x.cable); if (!cab) return []; const De = layers(cab).De; return formation({ form: x.form, s: x.s0, x: 0, d: x.d, np: 1, gs: 0, poles: 2, order: 'ABC' }, cab, De).map(p => ({ o: p.x, d: p.d, r: De / 2000, ins: 0 })); }
  const n = Math.max(1, x.n), pipe = x.kind === 'pipe'; return Array.from({ length: n }, (_, i) => ({ o: (i - (n - 1) / 2) * x.s, d: x.d, r: pipe ? x.dia / 2000 : 0.05, ins: pipe ? x.ins / 1000 : 0 }));
}

/* Everything in the block. far: how far along the route the graph knows the temperature. */
export function sceneOf(d, P, far = 0) {
  const xs = P.map(k => k.x), x0 = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0, sea = d.scene.type === 'subsea', b = [Infinity, -Infinity, 0, 0.6], add = (x, z, rx, ry = rx) => { b[0] = Math.min(b[0], x - rx); b[1] = Math.max(b[1], x + rx); b[2] = Math.min(b[2], z - ry); b[3] = Math.max(b[3], z + ry); };
  P.forEach(k => add(k.x, k.d, k.De / 2)); if (!P.length) add(0, 1, 0.3);
  const near = [b[0] - 4, b[1] + 4], holds = [], tubes = [];   // (what lies further off than that is not at the crossing)
  const box = (pts, look, hole) => { const x = pts.map(q => q[0]), y = pts.map(q => q[1]), a = Math.min(...x), c = Math.max(...x), e = -Math.max(...y), f = -Math.min(...y); if (c < near[0] || a > near[1]) return; holds.push({ pts: pts.map(q => [q[0] - x0, q[1]]), look, hole: !!hole }); add((a + c) / 2, (e + f) / 2, (c - a) / 2, (f - e) / 2); };
  const tube = (x, z, r, look) => { if (x + r < near[0] || x - r > near[1]) return; tubes.push({ x: x - x0, d: z, r, look }); add(x, z, r); };
  for (const p of d.parts) {
    if (p.type === 'fill' || p.type === 'bank') box(partPolys(p)[0].pts, p.type); else if (p.type === 'trough') { const [a, c] = partPolys(p); box(a.pts, 'bank'); box(c.pts, 'room', true); }
    else if (p.type === 'heat') { if (p.ins > 0) tube(p.x, p.d, p.dia / 2000 + p.ins / 1000, 'ins'); tube(p.x, p.d, p.dia / 2000, 'hot'); } else if (p.type === 'ecc') tube(p.x, p.d, eccD(p) / 2000, p.mat);
    else if (p.type === 'plate') { if (p.shape !== 'plate') box(partPolys(p)[0].pts, p.mat); else { const a = p.ang * RAD, c = Math.cos(a), s = Math.sin(a), w = p.w / 2, t = Math.max(p.t / 2000, 0.004); box([[-w, -t], [w, -t], [w, t], [-w, t]].map(([u, v]) => [p.x + u * c + v * s, -p.d - u * s + v * c]), p.mat); } }
  }
  for (const q of ducts(d)) tube(q.x, q.d, q.do / 2000, 'duct');
  const cabs = P.map((k, i) => ({ i, x: k.x - x0, d: k.d, r: k.De / 2, on: d.circuits[k.ci].on, id: d.circuits[k.ci].id, c: k.c, L: k.L })), md = P.length ? P.reduce((a, k) => a + k.d, 0) / P.length : 1;
  const over = d.crossings.map(x => { const l = lines(d, x); for (const q of l) { b[2] = Math.min(b[2], q.d - q.r - q.ins); b[3] = Math.max(b[3], q.d + q.r + q.ins); } return { id: x.id, name: x.name, kind: x.kind, on: x.on, z: x.z, d: x.d, ang: x.ang, a: x.ang * RAD, under: x.d > md, lines: l }; });
  const deep = b[3] + Math.max(0.2, 0.1 * b[3]), m = Math.max(0.5, 0.3 * deep), zs = d.crossings.map(x => x.z);
  return { sea, x0, cabs, holds, tubes, over, lo: b[0] - x0 - m, hi: b[1] - x0 + m, top: Math.min(0, b[2]), deep, md, zs, len: Math.max(far, Math.max(0, ...d.crossings.map(x => Math.abs(x.z))) + 20) };
}

/* ---- The view ----
   v: { zm: the middle of the stretch, half: its length each way, turn, tilt (degrees), lift (m, up) },
   in a picture of W by H px whose graph begins and ends pad px from its sides. */
export const padOf = W => Math.round(clamp(W * 0.08, 42, 64));
const across = (W, pad) => Math.max(40, W - 2 * pad);
/* How tall the block stands: a + b for each m of half. */
const tall = (q, v) => { const s = Math.sin(v.tilt * RAD), c = Math.cos(v.tilt * RAD); return [(q.deep - q.top) * c + (q.hi - q.lo) * s * Math.cos(v.turn * RAD), 2 * s * Math.abs(Math.sin(v.turn * RAD))]; };
/* Where the view starts: everything that crosses, unless they lie too far apart to be seen at once; then the
   one that is picked. */
export function home(q, W, H, pick, { turn = 24, tilt = 30, pad = padOf(W) } = {}) {
  const w = across(W, pad), h = Math.max(60, H - 46), a = Math.min(...q.zs), b = Math.max(...q.zs), whole = b - a <= 40, zm = whole ? (a + b) / 2 : q.over.find(x => x.id === pick)?.z ?? q.zs[0];
  const least = clamp(w / 100, 3, 6), v = { zm, half: least, turn: Math.min(turn, Math.atan(0.3 * h / (w * Math.sin(tilt * RAD))) / RAD), tilt, lift: 0 }, [A, B] = tall(q, v), k = w / (2 * Math.cos(v.turn * RAD));   // (on a wide screen it turns less, or the route would run off the foot of it)
  v.half = Math.max(least, whole ? (b - a) / 2 + 3 : 0, k * A / Math.max(20, h - k * B)); return hold(q, v);
}
/* A view held to what the graph can show. */
export function hold(q, v) {
  v.turn = clamp(v.turn, -TURN, TURN); v.tilt = clamp(v.tilt, ...TILT); v.half = clamp(v.half, LEAST, q.len); v.zm = clamp(v.zm, v.half - q.len, q.len - v.half); const r = q.deep - q.top; v.lift = clamp(v.lift, -r, r); return v;
}
/* The view turned: the scale stays, so a longer stretch comes in from the sides, and the graph shows it. */
export const turned = (v, turn, tilt) => { const t = clamp(turn, -TURN, TURN); return { ...v, turn: t, tilt: clamp(tilt, ...TILT), half: v.half * Math.cos(v.turn * RAD) / Math.cos(t * RAD) }; };

/* The view as figures. at(z, x, d): where a point falls, px; col(z): the column of a metre of the route, the
   same as the graph's; back(px, py, d): the point at depth d under a pixel, [z, x]; zOf(px). */
export function project(q, v, W, H, pad = padOf(W)) {
  const t = v.turn * RAD, e = v.tilt * RAD, ct = Math.cos(t), st = Math.sin(t), ce = Math.cos(e), se = Math.sin(e), s = across(W, pad) / (2 * v.half * ct), cx = pad + across(W, pad) / 2;
  // The middle of the block, and nearer to the cables and what crosses them the closer it is seen
  const A = tall(q, v), room = (A[0] + A[1] * v.half) * s, k = clamp(1.35 - 0.35 * room / H, 0, 1), on = q.over.filter(x => x.on), dd = on.length ? (q.md + on.reduce((a, x) => a + x.d, 0) / on.length) / 2 : q.md, ym = -((q.top + q.deep) / 2 * k + dd * (1 - k)) + v.lift, xm = (q.lo + q.hi) / 2 * k, cy = H / 2 - 6;
  const at = (z, x, d) => [cx + s * ((z - v.zm) * ct + x * st), cy + s * ((z - v.zm) * st * se + (d + ym) * ce - (x - xm) * ct * se)];
  return { s, W, H, pad, cx, cy, xm, ym, ct, st, ce, se, v, z0: v.zm - v.half, z1: v.zm + v.half, at, col: z => cx + s * ct * (z - v.zm), zOf: px => v.zm + (px - cx) / (s * ct), back(px, py, d) { const u = (px - cx) / s, w = (cy - py) / s - (-d - ym) * ce, n = w / se + xm * ct; return [v.zm + u * ct - n * st, u * st + n * ct]; } };
}
/* One line of a crossing: where it enters the block and where it leaves it, as lengths along it from its own
   middle, and the point there. null: it does not touch the stretch that is shown. It runs on a little past
   the walls. */
export function run(q, p, x, l, past = 0.12) {
  const c = Math.cos(x.a), s = Math.sin(x.a), z = x.z - l.o * s, y = l.o * c, w = [(q.lo - y) / s, (q.hi - y) / s], e = c > 1e-6 ? [(p.z0 - z) / c, (p.z1 - z) / c] : z > p.z0 && z < p.z1 ? [-Infinity, Infinity] : [1, -1], a = Math.max(w[0], e[0]), b = Math.min(w[1], e[1]); if (!(b > a)) return null;
  const g = Math.min(past, 40 / p.s); return { a: a - g, b: b + g, point: t => [z + t * c, y + t * s, l.d] };
}

/* ---- What is written over the picture: SVG ----
   o: { ink(text, x, y, kind: '' | 'b' | 'n', anchor), line, dot: colours, step: between the figures of the
   scale, sel, pick: what is picked and its colour, grips: may it be turned by hand, letter: how wide one is, px } */
export function marks(q, p, o) {
  const out = [], path = l => 'M' + l.map(a => S(a[0]) + ' ' + S(a[1])).join('L'), { W, H } = p, line = (d, w, op, more = '') => `<path d="${d}" fill="none" stroke="${o.line}" stroke-width="${w}" stroke-opacity="${op}"${more}/>`, hits = [], tops = [], boxes = [];
  // a line over the ground at each figure, and the figure in the column it has on the graph
  let g = ''; for (let z = Math.ceil(p.z0 / o.step - 1e-6) * o.step; z <= p.z1 + 1e-9; z += o.step) { g += path([p.at(z, q.lo, 0), p.at(z, q.hi, 0)]); const t = (Math.abs(z) < 1e-9 ? '0' : String(+z.toPrecision(5)).replace('-', '−')) + ' m', x = p.col(z); if (x < W - 12) tops.push(o.ink(t, x, H - 6, '', 'middle')); } out.push(line(g, 1, 0.16));
  for (const x of q.over) {
    const l = x.lines.map(k => run(q, p, x, k)).filter(Boolean); if (!l.length) continue; const on = o.sel === x.id, c = [x.z, 0, x.d], m = { o: 0, d: x.d, r: 0 }, r = run(q, p, x, m), u = [Math.cos(x.a), Math.sin(x.a)], seen = x.z > p.z0 && x.z < p.z1;
    const wide = Math.max(14, ...x.lines.map(k => 2 * (Math.abs(k.o) + k.r + k.ins) * p.s)); if (r && o.grips) hits.push(`<path data-x="${x.id}" d="${path([p.at(...r.point(r.a)), p.at(...r.point(r.b))])}" fill="none" stroke="#000" stroke-opacity="0" stroke-width="${S(Math.min(wide, 400))}"/>`);
    const fade = x.on ? '' : ' opacity=".5"', own = [];
    if (seen) {   // straight down from the ground to what crosses, and on to its mark on the graph
      const a = p.at(x.z, 0, 0), b = p.at(...c); own.push(line(path([a, b]), 1.3, 0.75, ' stroke-dasharray="4 3"'), line(path([b, [b[0], H - 20]]), 1, 0.35, ' stroke-dasharray="2 4"'), `<circle cx="${S(a[0])}" cy="${S(a[1])}" r="2.4" fill="${o.line}"/><circle cx="${S(b[0])}" cy="${S(b[1])}" r="2.4" fill="${o.line}"/>`);
      const R = clamp(46 / p.s, 0.05, 4), arc = Array.from({ length: 13 }, (_, i) => { const w = x.a * i / 12; return p.at(x.z - R * Math.cos(w), -R * Math.sin(w), x.d); }), mid = p.at(x.z - 1.5 * R * Math.cos(x.a / 2), -1.5 * R * Math.sin(x.a / 2), x.d); own.push(line(path(arc), 1.4, 0.8), line(path([b, p.at(x.z - 1.25 * R, 0, x.d)]), 1, 0.5), o.ink(x.ang + '°', mid[0], mid[1] + 4, 'b', 'middle'));
    }
    if (!r) { out.push(`<g${fade}>${own.join('')}</g>`); continue; }
    // the grip stands just past its near end, which nothing hides, or as near to it as is still in the picture
    let e = r.a - (o.grips ? 15 / p.s : 0); const from = e; for (let i = 1; i <= 40; i++) { const [a, b] = p.at(...r.point(e)); if (a > 14 && a < W - 14 && b > 14 && b < H - 34) break; e = from + (Math.min(0, r.b) - from) * i / 40; } const h = p.at(...r.point(e)), t = `${x.name}, ${+x.d.toPrecision(6)} m deep, ${x.under ? 'under' : 'over'} the cables`, w = t.length * (o.letter || 6.5), side = h[0] + 14 + w < W - 4 ? 1 : h[0] - 14 - w > 4 ? -1 : 0;
    let bx = side > 0 ? h[0] + 14 : side < 0 ? h[0] - 14 - w : clamp(h[0] - w / 2, 4, Math.max(4, W - w - 4)), by = side ? h[1] + 4 : h[1] + (h[1] < H - 50 ? 24 : -14); by = Math.max(13, by); while (boxes.some(k => bx < k[0] + k[2] && k[0] < bx + w && Math.abs(by - k[1]) < 15) && by < H - 40) by += 16; boxes.push([bx, by, w]);
    out.push(`<g${fade}>${own.join('')}</g>`); tops.push(`<g${fade}>${o.grips ? `<circle data-turn="${x.id}" cx="${S(h[0])}" cy="${S(h[1])}" r="8" fill="${o.paper}" stroke="${on ? o.pick : o.dot}" stroke-width="2.5"/>` : ''}${o.ink(t, side < 0 ? bx + w : bx, by, 'n', side < 0 ? 'end' : '')}</g>`);
  }
  return out.join('') + hits.join('') + tops.join('');
}
/* The cut through the ground at one place along the route, and every cable of cols there: what the graph is read at. */
export function slice(q, p, z, cols, line) {
  const f = [[q.lo, Math.min(0, q.top)], [q.hi, Math.min(0, q.top)], [q.hi, q.deep], [q.lo, q.deep]].map(([x, d]) => p.at(z, x, d)); return `<path d="M${f.map(a => S(a[0]) + ' ' + S(a[1])).join('L')}Z" fill="${line}" fill-opacity=".07" stroke="${line}" stroke-opacity=".55" stroke-dasharray="4 3"/>` + q.cabs.filter(k => cols.has(k.i)).map(k => { const a = p.at(z, k.x, k.d); return `<circle cx="${S(a[0])}" cy="${S(a[1])}" r="4" fill="${cols.get(k.i)}" stroke="#fff" stroke-width="1.5"/>`; }).join('');
}

/* ---- Flat: where there is no WebGL, the same from straight above, in lines ---- */
export const flatly = v => ({ ...v, turn: 0, tilt: 90, lift: 0 });
export function flat(q, p, o) {
  const wide = (r, least) => S(Math.max(least, 2 * r * p.s)), seg = (a, b, c, w, op = 1) => `<path d="M${S(a[0])} ${S(a[1])}L${S(b[0])} ${S(b[1])}" fill="none" stroke="${c}" stroke-width="${w}"${op < 1 ? ` stroke-opacity="${op}"` : ''}/>`, a = p.at(p.z0, q.lo, 0), b = p.at(p.z1, q.hi, 0);
  const cross = under => q.over.filter(x => x.under === under).flatMap(x => x.lines.map(l => { const r = run(q, p, x, l); return r ? seg(p.at(...r.point(r.a)), p.at(...r.point(r.b)), o.sel === x.id ? o.pick : x.kind === 'circuit' ? HUE.circuit : HUE.hot, wide(l.r + l.ins, 2.5), x.on ? 0.9 : 0.35) : ''; })).join('');
  return `<path d="M${S(a[0])} ${S(a[1])}H${S(b[0])}V${S(b[1])}H${S(a[0])}Z" fill="${q.sea ? '#7c94a8' : '#a89a80'}" fill-opacity=".26"/>` + cross(true) + q.cabs.map(k => seg(p.at(p.z0, k.x, 0), p.at(p.z1, k.x, 0), o.cols.get(k.i) || HUE.cable, wide(k.r, 3), k.on ? 1 : 0.45)).join('') + cross(false);
}
export const HUE = { hot: '#c8463b', circuit: '#a0541e', cable: '#3b4452' };
