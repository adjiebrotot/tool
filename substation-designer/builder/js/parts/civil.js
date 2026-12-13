/* Civil works: roads, cable trenches and duct crossings.

   Road. A straight length of carriageway (L along its local x, W kerb face to kerb face) with
   precast concrete kerbs on its edges, a sealed surface on a granular sub-base, and a centre
   line on the plan. Roads join into a network: an end may be open (it meets another road or
   runs out through the gate), kerbed (a dead end, as on a turning head), or turn through a
   quarter bend of inside radius R; either side may take junctions, each a branch of its own
   width where the kerb opens and turns into the branch on two fillets. Roads for transformer
   delivery are usually 5 to 6 m wide with 9 to 15 m inside radii, so a low loader can make the
   turn; inspection roads 3.5 to 4 m.

   Cable trench. Precast concrete U sections with loose covers: the covers' joints show on the
   plan and the U on a section. The covers stand a little proud of the finished surface so
   water runs off them.

   Duct crossing. Where a trench meets a road the cables go under it in PVC ducts cast in a
   concrete surround, the trench stopping either side. On the plan the duct bank shows as hidden
   lines across the road.                                                                      */

import { Geo, def, r2 } from './common.js';

export const KERB = 0.15;                               // precast kerb width
const only3d = p => { if (p) p.only3d = true; return p; }, noPlan = p => { if (p) p.noPlan = true; return p; };
const KERB_UP = 0.15, KERB_D = 0.3;                     // its upstand, and depth below FGL
const SURF = 0.25, SUBB = 0.2;                          // sealed surface and base; sub-base under it

/* Junctions on one side, from text "a w r; a w r": a the distance from the start to the
   branch's centre line, w its width, r the fillet radius. */
export function parseJunctions(s, Wd) {
  const out = [];
  for (const part of String(s || '').split(/[;|]/)) {
    const n = part.split(/[\s,]+/).filter(Boolean).map(Number).filter(isFinite);
    if (!n.length) continue;
    out.push({ a: n[0], w: n[1] > 0 ? n[1] : Wd, r: n.length > 2 && n[2] >= 0 ? n[2] : 6 });
  }
  return out;
}

// A chain of kerb blocks along an arc about (cx, cy), radius rk, angles a0 to a1 (radians)
function kerbArc(g, cx, cy, rk, a0, a1) {
  const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) * rk / 1.2));
  for (let i = 0; i < n; i++) {
    const t0 = a0 + (a1 - a0) * i / n, t1 = a0 + (a1 - a0) * (i + 1) / n, tm = (t0 + t1) / 2;
    const ch = 2 * rk * Math.sin(Math.abs(t1 - t0) / 2) + 0.02;
    g.box(cx + rk * Math.cos(tm), cy + rk * Math.sin(tm), -KERB_D, ch, KERB, KERB_D + KERB_UP, 'kerb', tm + Math.PI / 2);
  }
}
// Surface over the ring r0 to r1 about (cx, cy), angles a0 to a1: blocks radial to the arc
function ringSurface(g, cx, cy, r0, r1, a0, a1, m = 'asph', z0 = -SURF, dz = SURF, np = false) {
  const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) * r1 / 0.8));
  const dl = Math.abs(a1 - a0) / n;
  for (let i = 0; i < n; i++) {
    const tm = a0 + (a1 - a0) * (i + 0.5) / n;
    const ri = r0 * Math.cos(dl / 2), ro = r1 / Math.cos(dl / 2);
    const rc = (ri + ro) / 2, ch = 2 * ro * Math.tan(dl / 2) + 0.02;
    const b = g.box(cx + rc * Math.cos(tm), cy + rc * Math.sin(tm), z0, ro - ri, ch, dz, m, tm);
    if (np) b.noPlan = true;
  }
}
// The surface between a fillet arc (centre c, radius r, a0 to a1) and the corner it rounds:
// blocks standing on the arc's chords, outward from its centre
function filletSurface(g, cx, cy, r, a0, a1) {
  const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) * r / 0.8)), dl = Math.abs(a1 - a0) / n, h = 0.45 * r + 0.3;
  for (let i = 0; i < n; i++) {
    const tm = a0 + (a1 - a0) * (i + 0.5) / n, rc = r * Math.cos(dl / 2) + h / 2;
    g.box(cx + rc * Math.cos(tm), cy + rc * Math.sin(tm), -SURF, h, 2 * (r + h) * Math.tan(dl / 2) + 0.02, SURF, 'asph', tm);
  }
}
// A centre line, a drawing convention: on the plan only
function centreLine(g, pts) { const t = g.tube(pts.map(p => [p[0], p[1], 0.002]), 0.01, 'rdcl'); t.only2d = true; return t; }

def({
  type: 'road', name: 'Road', short: 'Road', group: 'site', desig: 'RD1', kind: 'item',
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 2, max: 600, step: 0.5, def: () => 30, tip: 'Straight length, start to end. A bend at the end comes on top of it.' },
    { k: 'W', label: 'Width', unit: 'm', min: 2, max: 15, step: 0.1, def: () => 4.5, tip: 'Kerb face to kerb face. 5 to 6 m for transformer delivery, 3.5 to 4 m for inspection.' },
    { k: 'kerb', label: 'Kerbs', opts: [['both', 'Both sides'], ['l', 'Left side only'], ['r', 'Right side only'], ['none', 'None']], def: () => 'both' },
    { k: 'e0', label: 'Start', opts: [['open', 'Open (joins a road or the gate)'], ['kerb', 'Kerbed end']], def: () => 'open' },
    { k: 'e1', label: 'End', opts: [['open', 'Open (joins a road or the gate)'], ['kerb', 'Kerbed end'], ['bendL', 'Bends to the left'], ['bendR', 'Bends to the right']], def: () => 'open' },
    { k: 'R', label: 'Bend inside radius', unit: 'm', min: 3, max: 40, step: 0.5, def: () => 12, tip: 'Inside kerb radius of a bend at the end. 9 to 15 m lets a low loader carrying a transformer turn.' },
    { k: 'jl', label: 'Junctions on the left', text: true, def: () => '', tip: 'Branches off the left side, each as distance from the start, branch width and fillet radius in m, as 20 5 9; 60 4 6.' },
    { k: 'jr', label: 'Junctions on the right', text: true, def: () => '', tip: 'Branches off the right side, the same way.' },
    { k: 'cl', label: 'Centre line', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'on' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'on' }],
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, x0 = -L / 2, x1 = L / 2;
    // Surface and sub-base
    // A kerbed (dead) end has radiused corners, as a hammerhead or turning head is built: rk is the
    // corner radius, the surface there a strip across and a quarter fan at each corner
    const rk = Math.min(2, W * 0.3), kd = P.kerb !== 'none' && rk >= 0.5;
    const r0 = kd && P.e0 === 'kerb' ? rk : 0, r1 = kd && P.e1 === 'kerb' ? rk : 0;
    g.box((r0 - r1) / 2, 0, -SURF, L - r0 - r1, W, SURF, 'asph');
    for (const [r, xe, se] of [[r0, x0, 1], [r1, x1, -1]]) {
      if (!r) continue;
      g.box(xe + se * r / 2, 0, -SURF, r, W - 2 * r, SURF, 'asph');
      for (const sd of [1, -1]) {
        const cx = xe + se * r, cy = sd * (W / 2 - r);
        const a0 = se > 0 ? (sd > 0 ? Math.PI / 2 : Math.PI) : (sd > 0 ? 0 : -Math.PI / 2);
        const a1 = a0 + Math.PI / 2;
        ringSurface(g, cx, cy, 0, r, a0 + (se > 0 ? 0 : 0), a1);
        kerbArc(g, cx, cy, r + KERB / 2, a0, a1);
      }
      g.box(xe - se * KERB / 2, 0, -KERB_D, KERB, W - 2 * r, KERB_D + KERB_UP, 'kerb');
    }
    noPlan(g.box(0, 0, -SURF - SUBB, L, W + 2 * KERB, SUBB, 'base'));   // under the surface: not on the plan
    // Kerbs, opened at the junctions, which turn into their branches on fillets
    for (const sd of [1, -1]) {
      const kerbed = !(P.kerb === 'none' || (P.kerb === 'l' && sd < 0) || (P.kerb === 'r' && sd > 0));
      const gaps = [];
      for (const j of parseJunctions(sd > 0 ? P.jl : P.jr, W)) {
        const xa = x0 + j.a - j.w / 2, xb = x0 + j.a + j.w / 2, r = j.r, yk = sd * W / 2;
        gaps.push([xa - r, xb + r]);
        if (r < 0.3) continue;
        const cA = [xa - r, yk + sd * r], cB = [xb + r, yk + sd * r];
        const aA0 = -sd * Math.PI / 2, aB1 = Math.PI + sd * Math.PI / 2;
        if (xa - r > x0 - 0.01) { filletSurface(g, cA[0], cA[1], r, aA0, 0); if (kerbed) kerbArc(g, cA[0], cA[1], r - KERB / 2, aA0, 0); }
        if (xb + r < x1 + 0.01) { filletSurface(g, cB[0], cB[1], r, Math.PI, aB1); if (kerbed) kerbArc(g, cB[0], cB[1], r - KERB / 2, Math.PI, aB1); }
      }
      if (!kerbed) continue;
      gaps.sort((a, b) => a[0] - b[0]);
      let x = x0;
      const runs = [];
      for (const [a, b] of gaps) { if (a > x) runs.push([x, Math.min(a, x1)]); x = Math.max(x, b); }
      if (x < x1) runs.push([x, x1]);
      const ext0 = r0 ? -r0 : P.e0 === 'kerb' ? KERB : 0, ext1 = r1 ? -r1 : P.e1 === 'kerb' ? KERB : 0;
      for (let [a, b] of runs) {
        if (Math.abs(a - x0) < 1e-6) a -= ext0;
        if (Math.abs(b - x1) < 1e-6) b += ext1;
        if (b - a < 0.05) continue;
        g.box((a + b) / 2, sd * (W / 2 + KERB / 2), -KERB_D, b - a, KERB, KERB_D + KERB_UP, 'kerb');
      }
    }
    if (!r0 && P.e0 === 'kerb' && P.kerb !== 'none') g.box(x0 - KERB / 2, 0, -KERB_D, KERB, W, KERB_D + KERB_UP, 'kerb');
    if (!r1 && P.e1 === 'kerb' && P.kerb !== 'none') g.box(x1 + KERB / 2, 0, -KERB_D, KERB, W, KERB_D + KERB_UP, 'kerb');
    // A quarter bend at the end, about a centre beside the end on the inside of the turn
    const cl = [[x0, 0], [x1, 0]];
    let bend = null;
    if (P.e1 === 'bendL' || P.e1 === 'bendR') {
      const sd = P.e1 === 'bendL' ? 1 : -1, R = P.R, cx = x1, cy = sd * (W / 2 + R);
      const a0 = -sd * Math.PI / 2, a1 = 0;
      ringSurface(g, cx, cy, R, R + W, a0, a1);
      ringSurface(g, cx, cy, R - KERB, R + W + KERB, a0, a1, 'base', -SURF - SUBB, SUBB, true);
      if (P.kerb !== 'none') { kerbArc(g, cx, cy, R - KERB / 2, a0, a1); kerbArc(g, cx, cy, R + W + KERB / 2, a0, a1); }
      for (let i = 1; i <= 16; i++) { const t = a0 + (a1 - a0) * i / 16; cl.push([cx + (R + W / 2) * Math.cos(t), cy + (R + W / 2) * Math.sin(t)]); }
      bend = { end: [cx + R + W / 2, cy], dir: sd * 90 };
    }
    if (P.cl !== 'off' && L > 3) centreLine(g, cl);
    return { prims: g.p, term: {}, bend, nolabel: P.tag === 'off' };
  },
});

def({
  type: 'trench', name: 'Cable trench', short: 'Cable trench', group: 'site', desig: 'W1', kind: 'item',
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 400, step: 0.5, def: () => 20 },
    { k: 'W', label: 'Width', unit: 'm', min: 0.3, max: 3, step: 0.05, def: () => 0.9, tip: 'Outside width of the precast section.' },
    { k: 'D', label: 'Depth', unit: 'm', min: 0.3, max: 2.5, step: 0.05, def: (c, P) => r2(Math.max(0.6, Math.min(1.5, 0.3 + 0.7 * P.W))), tip: 'Finished ground level to the underside of the base.' },
    { k: 'cv', label: 'Cover length', unit: 'm', min: 0.3, max: 2, step: 0.05, def: () => 0.75, tip: 'Length of each precast cover along the trench; a joint shows between them.' },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: (c, P) => P.L >= 12 ? 'on' : 'off' }],
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, D = P.D, t = Math.min(0.1, Math.max(0.06, W * 0.1)), base = 0.1, up = 0.05, ct = 0.08;
    const hw = D - base + up - ct;
    g.box(0, 0, -D, L, W, base, 'conc');
    for (const sd of [1, -1]) g.box(0, sd * (W / 2 - t / 2), -D + base, L, t, hw, 'conc');
    for (const sx of [1, -1]) g.box(sx * (L / 2 - t / 2), 0, -D + base, t, W - 2 * t, hw, 'conc');
    const n = Math.max(1, Math.round(L / P.cv)), cl = L / n;
    for (let i = 0; i < n; i++) g.box(-L / 2 + cl * (i + 0.5), 0, up - ct, cl - 0.01, W, ct, 'tcov');
    // A galvanised angle along each top edge, which the covers bed on and which takes the traffic's knocks
    if (W >= 0.5) for (const sd of [1, -1]) only3d(g.box(0, sd * (W / 2 - 0.025), up - ct - 0.005, L, 0.05, 0.005, 'galv'));
    // Cables on the base, seen where a section cuts the trench: power cables spaced a diameter apart
    // and a small control cable; the covers hide them in the plan
    if (W >= 0.5 && D >= 0.5) {
      const cx = [], r = Math.min(0.04, W / 14);
      for (let y = -W / 2 + t + 0.06 + r; y < W / 2 - t - 0.04 - r && cx.length < 6; y += 2.6 * r) cx.push(y);
      for (const y of cx) noPlan(g.cylAx([-L / 2 + t, y, -D + base + r], [L / 2 - t, y, -D + base + r], r, 'cable'));
    }
    return { prims: g.p, term: {}, nolabel: P.tag === 'off' };
  },
});

def({
  type: 'duct', name: 'Duct crossing', short: 'Duct crossing', group: 'site', desig: 'DC1', kind: 'item',
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 60, step: 0.5, def: () => 8 },
    { k: 'n', label: 'Ducts', unit: '', min: 1, max: 24, step: 1, def: () => 4 },
    { k: 'd', label: 'Duct diameter', unit: 'm', min: 0.05, max: 0.3, step: 0.01, def: () => 0.15 },
    { k: 'c', label: 'Cover to the ducts', unit: 'm', min: 0.3, max: 2, step: 0.05, def: () => 0.6, tip: 'Finished ground level to the top of the upper ducts.' }],
  build(P) {
    const g = new Geo(), L = P.L, n = Math.max(1, Math.round(P.n)), d = P.d, r = d / 2;
    const rows = n > 3 ? 2 : 1, per = Math.ceil(n / rows), pitch = d + 0.06;
    const bw = per * pitch + 0.15, bh = rows * pitch + 0.15, zt = -P.c + 0.075;
    g.box(0, 0, zt - bh, L, bw, bh, 'trench');
    let k = 0;
    for (let i = 0; i < rows; i++) for (let j = 0; j < per && k < n; j++, k++) {
      const y = -bw / 2 + 0.075 + pitch * (j + 0.5), z = zt - 0.075 - pitch * (i + 0.5);
      g.cylAx([-L / 2, y, z], [L / 2, y, z], r, 'duct');
    }
    // On the plan: the duct bank as hidden lines over whatever crosses it
    const m = g.box(0, 0, KERB_UP + 0.01, L, bw, 0.001, 'hid'); m.only2d = true;
    return { prims: g.p, term: {}, nolabel: true, foot: { x: L / 2, y: bw / 2 } };
  },
});
