/* Disconnector (ds): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other disconnectors and earthing switches is in disconnectors.js. */

import { Detail, bolt, stays } from './detail.js';
import { def, STATE, SUPH, r2, interp, DS_CB, DS_DB, SUPPORT, SUPSTYLE, MAT, Geo, insR, pedestal, support } from './common.js';
import { PG_REACH, colR, column, palm, moving, mechBox, rod, ES_G, UP, QUARTER, sweep, arc, earthBlade } from './disconnectors.js';

/* ---- Disconnector --------------------------------------------------------------------------
   Each pole: a base frame on the support, the insulator columns on bearings in it, the current
   path on top. A motor mechanism on the support turns the poles through a drive shaft and
   interpole rods. */
/* How far an open blade swings out across the phases from a pole's centre line, and the half width
   of a pole's live head, as the phase to phase check reads them (a centre or double break blade
   turns flat across the bay, a vertical break one stands up). The generator picks a variant by
   the same figures. */
export function bladeReach(P, c) {
  const reach = P.variant === 'vb' ? 0.25 : P.variant === 'db' ? P.A / 2 + 0.05 : P.A / 2 + 0.1;
  return { reach, halfW: c.Um >= 300 ? 0.34 : 0.15 };
}
def({
  type: 'ds', name: 'Disconnector', short: 'Disconnector', group: 'switch', desig: 'Q1', role: 'series', kind: 'bay', reachesBus: P => P.variant === 'pg',
  params: [
    { k: 'variant', label: 'Type', opts: [['cb', 'Centre break'], ['db', 'Double break'], ['vb', 'Vertical break'], ['pg', 'Pantograph']], def: c => c.dsType || 'cb', tip: '', tipOpts: {
      cb: 'two rotating columns whose blades meet in the middle. The open blades swing across the bay, so it needs the widest phase spacing.',
      db: 'the centre of three columns turns a blade that opens at both ends. Open, it swings to either side of the pole, so give it the phase spacing.',
      vb: 'the blade lifts to open, so the phase spacing can be tight, but it needs height above it.',
      pg: 'a scissor arm reaches up to the busbar phase right above it, so the poles stand on a diagonal. Made from 72.5 kV.' } },
    STATE('ds'),
    SUPH,
    { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(interp(P.variant === 'db' ? DS_DB : DS_CB, c.Um)[2] / 1000) },
    { k: 'A', label: 'Column spacing', unit: 'm', min: 0.4, max: 9, step: 0.05, def: (c, P) => r2((P.variant === 'db' ? interp(DS_DB, c.Um)[0] : P.variant === 'pg' ? 600 : interp(DS_CB, c.Um)[0]) / 1000), when: P => P.variant !== 'pg', tip: 'Centre to centre of the outer insulator columns of one pole.' },
    { k: 'es', label: 'Earthing switch', when: P => P.variant !== 'pg', opts: [['none', 'None'], ['a', 'On the busbar side'], ['b', 'On the line side'], ['both', 'Both sides']], def: () => 'none' },
    ...['a', 'b'].map(side => ({
      k: 'earth' + side.toUpperCase(), label: side === 'a' ? 'Bus side earth' : 'Line side earth',
      opts: [['open', 'Open'], ['closed', 'Closed']], def: () => 'open',
      when: P => P.variant !== 'pg' && (P.es === side || P.es === 'both'),
      tip: 'Position of the integral blade. Its mechanical interlock requires the main blades to be open. Check isolation separately.'
    })),
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 400, max: 8000, step: 50, def: c => c.Irf || 2000, tip: 'Sizes the blade tube.' },
    { k: 'Ik', label: 'Short-time current', unit: 'kA', min: 5, max: 100, step: 1, def: c => c.Ik || 40 },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: (c, P) => P.variant === 'pg' || c.Um >= 300 ? 'individual' : 'common' },
    SUPSTYLE,
    MAT,
  ],
  len: P => P.variant === 'pg' ? 1.2 : P.A + 0.9,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, C = P.insH, A = P.A, ri = insR(C), term = [];
    const big = c.Um >= 300, hv = c.Um >= 245, zi = P.supH, open = P.state === 'open';
    const fh = r2(0.14 + 0.0002 * c.Um), bh = r2(0.1 + 0.0002 * c.Um);
    const zf1 = zi - bh, zf0 = zf1 - fh;                 // base frame top, and its bottom (the support top)
    const k0 = Math.min(1.25, Math.max(0.9, Math.sqrt((P.Ir || c.Irf || 2000) / (c.Irf || 2000))));
    const rb = (0.035 + 0.00008 * c.Um) * k0;            // blade tube radius, a little larger for a heavier rating
    const indiv = P.support === 'individual';
    const style = P.supStyle || (indiv ? 'tube' : 'lattice');

    if (P.variant === 'pg') {
      const dx = ctx.link ? ctx.link.dx : ctx.ph.map(() => 0);
      const reach = interp(PG_REACH, c.Um)[0];
      // Under a busbar the pedestal rises (never the arms stretch) so the counter contact falls in reach
      ctx.ph.forEach((y, k) => {
        const x = dx[k], busZ = ctx.link ? (ctx.link.zs?.[k] ?? ctx.link.z) : null;
        const zfc = busZ == null ? null : busZ - 0.35;
        const zi2 = zfc != null ? Math.max(zi, zfc - 0.08 - reach - 0.38 - C) : zi;
        const zf1p = zi2 - bh, zf0p = zf1p - fh;
        const rc = pedestal(g, x, y, zf0p, style, colR(zf0p, c));
        g.box(x - 0.15, y, zf0p, 0.9, 0.3, fh, 'galv');                 // bearing frame
        g.cyl(x, y, zf1p, 0.15, bh, 'galv');
        g.cyl(x - 0.45, y, zf1p, 0.13, bh, 'galv');
        column(g, x, y, zi2, C, ri, P.mat);
        column(g, x - 0.45, y, zi2, C, { r: ri.r * 0.75, rc: ri.rc * 0.8 }, P.mat);   // rotating insulator
        const zh = zi2 + C;
        // The drive housing on the support insulator, the weight-compensating springs inside it
        g.box(x - 0.15, y, zh, 0.8, 0.4, 0.38, 'alu');
        g.cyl(x + 0.12, y, zh + 0.38, 0.09, 0.08, 'alu');
        palm(g, x + 0.25, y, zh + 0.19, 0.35);
        const zb = zh + 0.38;
        const zfx = zfc != null ? zfc : zb + 0.08 + reach;
        // Four arms on current-carrying rotary joints: risen to grip the counter contact when
        // closed, folded down onto the housing when open (their knees out along the bay)
        const z0 = zb + 0.05, height = Math.max(0.5, zfx - 0.10 - z0);
        const z1 = z0 + height, zm = (z0 + z1) / 2;
        const full = reach - 0.07, knee = Math.min(0.6, Math.max(0.25, full / 6));
        const width = Math.sqrt(knee ** 2 + Math.max(0, full ** 2 - height ** 2) / 4);
        const joint = (side, jointId, draw) => moving(g, open, {
          k: 'scissor', ax: [[1, 0, 0]], height, width, folded: 0.25, side, joint: jointId
        }, draw);
        const pin = (q, X, Z) => {
          q.cylAx([X, y - 0.12, Z], [X, y + 0.12, Z], 0.045, 'alu');
          for (const s of [-1, 1]) bolt(q, [X, y + s * 0.12, Z], [0, s, 0], 0.027);
        };
        pin(g, x, z0);
        for (const s of [-1, 1]) joint(s, 1, q => {
          for (const sy of [-0.07, 0.07])
            q.tube([[x, y + sy, z0], [x + s * width, y + sy, zm], [x, y + sy, z1]], 0.035, 'alu');
          pin(q, x + s * width, zm);
        });
        joint(0, 2, q => {
          pin(q, x, z1);
          q.box(x, y, z1, 0.25, 0.25, 0.06, 'alu');
          // The two contact strips bear against the underside of the suspended bar.
          for (const s of [-1, 1]) q.cylAx([x + s * 0.06, y - 0.2, z1 + 0.055], [x + s * 0.06, y + 0.2, z1 + 0.055], 0.02, 'cu');
        });
        // The counter contact belongs to the assembly. Even in a standalone
        // outline its suspension clamp must meet the declared upper terminal.
        g.cylAx([x - 0.6, y, zfx], [x + 0.6, y, zfx], 0.025, 'alu');
        for (const s of [-1, 1]) g.cylAx([x + s * 0.55, y, zfx], [x + s * 0.15, y, zfx + 0.35], 0.02, 'alu');
        g.cylAx([x - 0.18, y, zfx + 0.35], [x + 0.18, y, zfx + 0.35], 0.05, 'alu');
        if (big) g.ring(x, y, zh + 0.45, 0.3, 0.035);
        // The motor mechanism on the pedestal, a drive rod across to the rotating insulator
        mechBox(g, x, y + rc + 0.22, zf0p - 0.05, false, y + rc);
        rod(g, [x, y + rc + 0.22, zf0p - 0.05], [x - 0.45, y + rc + 0.22, zf0p - 0.05], 0.025);
        rod(g, [x - 0.45, y + rc + 0.22, zf0p - 0.05], [x - 0.45, y, zf0p - 0.05], 0.025);
        term.push({ a: [x, y, zfx + 0.35], b: [x + 0.6, y, zh + 0.19] });
        ctx.live.push({ k, lowZ: zh, insBase: zi2, halfW: 0.35, reach: 0.5, contactGap: Math.max(0, z1 + 0.10 - zfx) });
      });
      return { prims: g.p, term };
    }

    const cols = P.variant === 'db' ? [-A / 2, 0, A / 2] : [-A / 2, A / 2];
    const rotating = P.variant === 'cb' ? cols : P.variant === 'db' ? [0] : [-A / 2 + 0.45];
    const line = ctx.lineSide || 1;
    const esSides = P.es === 'both' ? [-1, 1] : P.es === 'a' ? [-line] : P.es === 'b' ? [line] : [];
    const G = ES_G(c.Um), hinge = s => s * (A / 2 + G);
    const xL = -(A / 2 + (esSides.includes(-1) ? G + 0.1 : 0.25)), xR = A / 2 + (esSides.includes(1) ? G + 0.1 : 0.25);
    const yo = ri.r + 0.14;                              // the earthing blade lies this far off the column line
    const xd = P.variant === 'db' ? 0 : rotating[0];     // the column the mechanism drives
    const sup = indiv ? null : support(g, ctx, P, [-A / 2, A / 2], zf0);
    const zt = zi + C, zh = zt + 0.12, zb = zh + 0.06 + rb;
    const Lb = Math.min(C + bh - 0.22, A + 0.3);         // earthing blade length
    ctx.ph.forEach((y, k) => {
      let rcol = 0;
      if (indiv) for (const x of [-A / 2, A / 2]) rcol = pedestal(g, x, y, zf0, style, colR(zf0, c));
      g.box((xL + xR) / 2, y, zf0, xR - xL, 0.24, fh, 'galv');                                  // base frame (a channel)
      for (const x of cols) {
        const turns = rotating.includes(x);
        g.cyl(x, y, zf1, turns ? 0.16 : 0.13, bh, 'galv');                                      // bearing housing
        column(g, x, y, zi, C, ri, P.mat);
        g.cyl(x, y, zt, 0.13, 0.12, 'alu');                                                      // head casting
        const d = new Detail(g);
        d.cyl(x, y, zf1 + bh * 0.3, turns ? 0.164 : 0.134, 0.018, 'steelw');
        if (big) stays(g, x, y, zt + 0.07, zb, 0.3);
        if (big) g.ring(x, y, zb, 0.3, 0.035);
      }
      const reach = bladeReach(P, c).reach;
      if (P.variant === 'db') {
        // The blade on the centre column, its contacts at both ends entering jaws on the outer columns
        // The centre column turns the blade and its head a quarter, across the bay, to open
        const Lr = A / 2 - 0.1;
        moving(g, open, { k: 'rot', p: [0, y, zb], a: UP, ang: QUARTER }, q => {
          for (const s of [-1, 1]) new Detail(q).cylAx([s * Lr, y, zb], [s * (Lr - 0.13), y, zb], rb * 1.1, 'cu');
          q.box(0, y, zh, 0.36, 0.2, 0.12, 'alu');
          q.tube([[-A / 2 + 0.1, y, zb], [A / 2 - 0.1, y, zb]], rb, 'alu');
        });
        for (const s of [-1, 1]) {
          g.box(s * A / 2, y, zh, 0.26, 0.22, 0.12 + rb * 2, 'alu');
          g.cylAx([s * (A / 2 - 0.08), y, zb], [s * (A / 2 - 0.2), y, zb], rb * 1.5, 'alu');
        }
        if (hv) g.ring(0, y, zb, 0.28, 0.035);
        for (const s of [-1, 1]) sweep(g, arc(0, y, zb, Lr, s > 0 ? 0 : Math.PI, s > 0 ? Math.PI / 2 : 3 * Math.PI / 2));
      } else if (P.variant === 'vb') {
        // Operating insulator beside the hinge column, its crank to the hinge gearbox
        const xo = rotating[0], Lv = A - 0.12;
        g.cyl(xo, y, zf1, 0.14, bh, 'galv');
        // The rotating insulator is rated as the supports: the same post, full phase to earth at its top
        column(g, xo, y, zi, C, ri, P.mat);
        rod(g, [xo, y, zi + C], [-A / 2, y, zh + 0.1], 0.03);
        g.box(-A / 2 - 0.05, y, zh - 0.05, 0.42, 0.28, 0.3, 'alu');                 // hinge gearbox
        const d = new Detail(g);
        d.cylAx([-A / 2 + 0.1, y - 0.16, zb], [-A / 2 + 0.1, y + 0.16, zb], 0.066, 'steel');
        for (const s of [-1, 1]) bolt(g, [-A / 2 + 0.1, y + s * 0.16, zb], [0, s, 0], 0.03);
        // The blade lifts on its hinge to stand upright when open
        moving(g, open, { k: 'rot', p: [-A / 2 + 0.1, y, zb], a: [0, -1, 0], ang: QUARTER }, q => {
          q.tube([[-A / 2 + 0.1, y, zb], [A / 2 - 0.02, y, zb]], rb, 'alu');
          new Detail(q).cylAx([A / 2 - 0.18, y, zb], [A / 2 - 0.02, y, zb], rb * 1.08, 'cu');
        });
        g.box(A / 2, y, zh, 0.24, 0.24, 0.12 + rb * 2, 'alu');                        // jaw
        g.cylAx([-A / 2 + 0.1, y + 0.1, zh - 0.1], [-A / 2 + A * 0.3, y + 0.1, zb - 0.05], 0.035, 'galv');   // balance spring
        g.cylAx([-A / 2 - 0.3, y, zb], [-A / 2 - 0.3, y, zb - 0.35], 0.07, 'galv');  // counterweight
        const pts = [];
        for (let i = 0; i <= 9; i++) { const a = Math.PI / 2 * i / 9; pts.push([-A / 2 + 0.1 + Lv * Math.cos(a), y, zb + Lv * Math.sin(a)]); }
        sweep(g, pts);
      } else {
        // Crossed coupling rod between the two rotary pedestals' levers, under the frame: it turns
        // the columns opposite ways
        rod(g, [-A / 2 + 0.2, y - 0.16, zf0 + fh / 2], [A / 2 - 0.2, y + 0.16, zf0 + fh / 2], 0.02);
        // Open: the arms turn 90 degrees opposite ways and end parallel, at right angles to the
        // frame on the same side of the pole, each sweeping a quarter circle. Each column turns its
        // head and arm: the male rod on the left arm, the finger contact (and its corona ring) on
        // the right one
        const Lr = A / 2 - 0.09;
        for (const s of [-1, 1]) {
          moving(g, open, { k: 'rot', p: [s * A / 2, y, zb], a: UP, ang: -s * QUARTER }, q => {
            q.box(s * A / 2, y, zh, 0.3, 0.18, 0.1, 'alu');
            q.tube([[s * A / 2, y, zb], [s * 0.09, y, zb]], rb, 'alu');
            const d = new Detail(q);
            for (const f of [0.19, 0.24]) d.cylAx([s * f, y, zb], [s * (f + 0.025), y, zb], rb * 1.24, 'steel');
            for (const side of [-1, 1]) bolt(q, [s * A / 2, y + side * 0.061, zh + 0.1]);
            if (s < 0) q.cylAx([-0.09, y, zb], [0.12, y, zb], rb * 0.55, 'cu');
            else {
              q.cylAx([0.2, y, zb], [0.14, y, zb], rb * 1.6, 'alu');
              for (const side of [-1, 1]) {
                const yf = y + side * rb * 0.8;
                q.box(0.095, yf, zb - rb * 0.6, 0.11, 0.5 * rb, 1.2 * rb, 'cu');
              }
              if (hv) q.ring(0.04, y, zb, 0.28, 0.035);
            }
          });
        }
        sweep(g, arc(-A / 2, y, zb, Lr, 0, Math.PI / 2));
        sweep(g, arc(A / 2, y, zb, Lr, Math.PI, Math.PI / 2));
      }
      for (const s of [-1, 1]) {
        palm(g, s * (A / 2 + 0.08), y, zt + 0.04, s * 0.26);                                  // terminal pad
        g.tube([[s * (A / 2 + 0.1), y, zt + 0.04], [s * (A / 2 + 0.02), y, zh + 0.05]], 0.018, 'alu');   // flexible connector to the head
      }
      // Integral earthing switches: one per side, on opposite sides of the frame
      for (const s of esSides) earthBlade(g, { xh: hinge(s), s, y, yc: y + s * yo, zf1, zt, xs: s * (A / 2 + 0.1), Lb, closed: P[s === line ? 'earthB' : 'earthA'] === 'closed' });
      term.push({ a: [-(A / 2 + 0.34), y, zt + 0.04], b: [A / 2 + 0.34, y, zt + 0.04] });
      ctx.live.push({ k, lowZ: zt, insBase: zi, halfW: bladeReach(P, c).halfW, reach, top: P.variant === 'vb' ? zb + A : zb + (big ? 0.04 : 0) });
      // On individual supports each pole has its own mechanisms
      if (indiv) {
        const xm = -A / 2;
        mechBox(g, xm, y + rcol + 0.22, zf0 - 0.08, false, y + rcol);
        rod(g, [xm, y + rcol + 0.22, zf0 - 0.08], [xm, y + 0.16, zf0 - 0.08], 0.025);
        rod(g, [xm, y + 0.16, zf0 - 0.08], [xd, y + 0.16, zf0 - 0.08], 0.025);
        for (const s of esSides) {
          const ym = y - rcol - 0.2;
          mechBox(g, s * A / 2, ym, zf0 - 0.08, true, y - rcol);
          rod(g, [s * A / 2, ym, zf0 - 0.08], [hinge(s), ym, zf0 - 0.08], 0.02);
          rod(g, [hinge(s), ym, zf0 - 0.08], [hinge(s), ym, zf1 + 0.06], 0.02);
          rod(g, [hinge(s), ym, zf1 + 0.06], [hinge(s), y + s * yo, zf1 + 0.06], 0.02);
        }
      }
    });
    if (sup) {
      // One motor mechanism on an end leg, its shaft up to an interpole rod under the frames
      const ym = sup.y1 + sup.w / 2 + 0.22, xm = -A / 2, xr = xd === 0 ? -0.3 : xd + 0.3;
      const zr = zf0 - sup.bd - 0.1;
      mechBox(g, xm, ym, zr, false, sup.y1 + sup.w / 2);
      rod(g, [xm, ym, zr], [xr, ym, zr], 0.025);
      rod(g, [xr, Math.min(...ctx.ph), zr], [xr, ym, zr], 0.03);
      for (const y of ctx.ph) rod(g, [xr, y, zr], [xr, y, zf0], 0.03);
      // The earthing switch drive on the other end leg, its shaft through the blade hinges
      for (const s of esSides) {
        const xe = s * A / 2, ye = sup.y0 - sup.w / 2 - 0.2;
        mechBox(g, xe, ye, zf1 + 0.06, true, sup.y0 - sup.w / 2);
        rod(g, [xe, ye, zf1 + 0.06], [hinge(s), ye, zf1 + 0.06], 0.02);
        rod(g, [hinge(s), ye, zf1 + 0.06], [hinge(s), Math.max(...ctx.ph) + yo, zf1 + 0.06], 0.025);
      }
    }
    return { prims: g.p, term };
  },
});
