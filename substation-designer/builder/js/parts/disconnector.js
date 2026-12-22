/* Disconnector (ds): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other disconnectors and earthing switches is in disconnectors.js. */

import { Detail, bolt, stays } from './detail.js';
import { def, STATE, SUPH, r2, interp, DS_CB, DS_DB, SUPPORT, SUPSTYLE, MAT, Geo, insR, pedestal, support } from './common.js';
import { PG_REACH, colR, column, palm, moving, mechBox, rod, ES_G, UP, QUARTER, sweep, arc, earthBlade, ringAx } from './disconnectors.js';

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

/* ---- The drive ------------------------------------------------------------------------------
   The makers' drives: the motor mechanism turns a vertical shaft; a lever on its top drives a
   rod (with adjustable rod ends) to a lever clamped on the turning part of a column's base
   bearing, just above the base frame, and on a common support one interpole tube carries every
   pole's lever round with it. The levers are equal and turn alike, so a rod between them goes
   round without turning (a parallel linkage): it is moved as a turn about one lever's pivot and
   the same turn back about its own pin, which keeps it on both pins all the way. Stop lugs on
   the bearing meet the lever at the ends of its stroke. A centre break's second column is turned
   the other way by a crossed tie rod between two short levers inside the base channel (Coelme
   CBD, Hitachi Energy GW55, Siemens Energy 3DN1); those levers do not turn alike, so its rod is
   carried by its first lever and turned about that pin as far as reaches the other lever's pin
   at the end of the stroke (within a centimetre or two of it mid-stroke). */
const LV = { t: 0.024, w: 0.06 };   // a lever arm's thickness and width (m)
const CH = { w: 0.24, t: 0.012 };   // the base channel's width and plate thickness (m)
// The angle that turns direction a onto direction b in plan
const turnTo = (a, b) => Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
const rot2 = (v, t) => [v[0] * Math.cos(t) - v[1] * Math.sin(t), v[0] * Math.sin(t) + v[1] * Math.cos(t)];
/* A lever on a turning shaft or bearing at (x, y), its arm at height z reaching r out at angle a0
   (closed), turning by ang about the vertical as the switch opens. hubR is the clamp's radius.
   Gives back the pin's position (closed). */
function lever(g, open, x, y, z, r, a0, ang, hubR, stops = true) {
  const u = [Math.cos(a0), Math.sin(a0)], tip = [x + u[0] * r, y + u[1] * r];
  moving(g, open, { k: 'rot', p: [x, y, z], a: UP, ang }, q => {
    q.cyl(x, y, z - 0.025, hubR, 0.05, 'galv').pin = 1;                                         // clamp
    const a = hubR - 0.01, L = r - a;
    q.box(x + u[0] * (a + L / 2), y + u[1] * (a + L / 2), z - LV.t / 2, L, LV.w, LV.t, 'galv', a0);   // arm
    q.cyl(tip[0], tip[1], z - LV.t / 2, 0.026, 0.07, 'galv').pin = 1;                           // pin boss
    for (const s of [-1, 1]) bolt(q, [x + u[0] * (hubR + 0.004) - s * u[1] * 0.02, y + u[1] * (hubR + 0.004) + s * u[0] * 0.02, z], [u[0], u[1], 0], 0.01);
  });
  if (stops) {
    // Stop lugs, bolted to the bearing, just past the arm at each end of its stroke
    const rho = hubR + 0.05, d = (LV.w / 2 + 0.026) / rho, sg = Math.sign(ang);
    for (const t of [a0 - sg * d, a0 + ang + sg * d]) {
      const v = [Math.cos(t), Math.sin(t)];
      g.box(x + v[0] * (hubR + rho) / 2, y + v[1] * (hubR + rho) / 2, z - 0.045, rho - hubR + 0.05, 0.03, 0.03, 'galv', t);
      g.box(x + v[0] * rho, y + v[1] * rho, z - 0.045, 0.04, 0.04, 0.057, 'galv', t);
    }
  }
  return tip;
}
/* A rod from pin p0 to pin p1 (plan, closed) at lever height z, with a rod-end eye on each pin
   and a turnbuckle in the middle. mv says how it moves. */
function rodLink(g, open, p0, p1, z, mv, r = 0.016) {
  moving(g, open, mv, q => {
    const ze = z + 0.0375;
    for (const p of [p0, p1]) q.cyl(p[0], p[1], z + 0.02, 0.032, 0.035, 'galv').pin = 1;          // rod-end eyes
    q.cylAx([p0[0], p0[1], ze], [p1[0], p1[1], ze], r, 'galv');
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    if (L > 0.3) {
      const m = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2], e = [(p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L];
      new Detail(q).cylAx([m[0] - e[0] * 0.07, m[1] - e[1] * 0.07, ze], [m[0] + e[0] * 0.07, m[1] + e[1] * 0.07, ze], r * 1.6, 'galv');   // turnbuckle
    }
  });
}
/* The drive train on a parallel linkage: the mechanism lever's pin m (on pivot mp), each pole
   lever's pin in pins, and one rigid run of tube joining them: from m out to y = ys, across to
   x = xr, along y past every pole, with a short stub to each pin. */
function driveTrain(g, open, mp, m, pins, xr, ys, z, ang) {
  moving(g, open, parallel(mp, m, z, ang), q => {
    const ze = z + 0.0425, r = 0.02, seg = (a, b) => { if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-6) q.cylAx([a[0], a[1], ze], [b[0], b[1], ze], r, 'galv'); };
    for (const p of [m, ...pins]) q.cyl(p[0], p[1], z + 0.02, 0.032, 0.035, 'galv').pin = 1;       // rod-end eyes
    const lo = Math.min(...pins.map(p => p[1]));
    seg(m, [m[0], ys]); seg([m[0], ys], [xr, ys]); seg([xr, ys], [xr, lo]);
    for (const p of pins) seg(p, [xr, p[1]]);
    const y0 = Math.min(ys, Math.max(...pins.map(p => p[1]))), ym = (ys + y0) / 2;
    if (ys - y0 > 0.3) new Detail(q).cylAx([xr, ym - 0.07, ze], [xr, ym + 0.07, ze], r * 1.3, 'galv');   // turnbuckle
  });
}
// A rod carried round by equal levers that turn alike: about the pivot, and back about its pin
const parallel = (pivot, pin, z, ang) => ({ k: 'seq', steps: [{ p: [pivot[0], pivot[1], z], a: UP, ang }, { p: [pin[0], pin[1], z], a: UP, ang: -ang }] });
/* The mechanism's own fittings, on its cabinet (mechBox's): the output coupling under the drive
   shaft, the socket for the hand crank on the side with its padlockable shutter, and the
   position indicator window (Acrastyle, Siemens Energy 3DV8: manual or motor operation,
   padlock, auxiliary switches). */
function mechFittings(g, x, y, m) {
  const d = new Detail(g), zt = m.z + m.h + 0.04, xs = x + m.w / 2;
  d.cyl(x, y, zt + 0.075, 0.045, 0.03, 'galv');                                                  // shaft coupling
  for (let i = 0; i < 4; i++) { const t = Math.PI / 4 + i * Math.PI / 2; bolt(g, [x + 0.032 * Math.cos(t), y + 0.032 * Math.sin(t), zt + 0.105], [0, 0, 1], 0.007); }
  const zc = m.z + m.h * 0.62;
  d.cylAx([xs, y, zc], [xs + 0.035, y, zc], 0.03, 'steelw');                                    // hand crank socket
  d.box(xs + 0.006, y, zc - 0.1, 0.012, 0.07, 0.05, 'steelw');                                  // its shutter, padlocked
  d.cylAx([xs + 0.012, y, zc - 0.13], [xs + 0.04, y, zc - 0.13], 0.012, 'brass');
  d.box(xs + 0.004, y, m.z + m.h * 0.82, 0.008, 0.09, 0.05, 'sign');                            // position indicator
}
/* The main to earth interlock's trapped key (Castell, Fortress; makers fit it beside the
   mechanical and electrical interlocks): a lock on the main mechanism and one on each earthing
   switch drive. The key is held in the main lock while the main blades are closed; once they are
   open it can be turned out and carried to an earthing drive, whose lock then holds it while the
   earthing blades are closed. keyed says whether the key is in this lock. */
function keyLock(g, x, y, m, keyed) {
  const d = new Detail(g), xs = x + m.w / 2, zk = m.z + m.h * 0.25;          // under the crank socket's padlock
  d.box(xs + 0.004, y, zk - 0.05, 0.008, 0.075, 0.1, 'steelw');                                 // its mounting plate
  d.cylAx([xs + 0.008, y, zk], [xs + 0.036, y, zk], 0.017, 'brass');                            // lock barrel
  if (keyed) {
    d.cylAx([xs + 0.036, y, zk], [xs + 0.056, y, zk], 0.004, 'steelw');                         // the key's shank
    d.box(xs + 0.068, y, zk - 0.012, 0.012, 0.032, 0.024, 'brass');                             // its bow, stamped with its number
  }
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
    { k: 'horns', label: 'Arcing horns', when: P => P.variant !== 'pg', opts: [['none', 'None'], ['bt', 'Bus-transfer horns']], def: () => 'none',
      tip: 'A copper horn on each side of every break. When the disconnector opens on a bus-transfer current, or on the small charging or magnetising current of an unloaded busbar, line end or transformer, the arc runs out along the horns and breaks there, not on the contacts (IEC 62271-102 Annex B). An option the makers fit to order.' },
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 50, max: 12000, step: 50, def: c => c.Irf || 2000, tip: 'Sizes the blade tube.' },
    { k: 'Ik', label: 'Short-time current', unit: 'kA', min: 1, max: 125, step: 1, def: c => c.Ik || 40 },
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
    /* Bus-transfer arcing horns: copper rods, one on each side of every break, that stand clear of
       each other where the contacts meet. The arc that forms as the contacts part runs up onto
       them and is drawn out until it goes out (Siemens Energy, Hitachi Energy, GE Vernova offer
       them for bus-transfer and small inductive or capacitive currents, IEC 62271-102 Annex B).
       On a turning blade they stand at two heights so that, closed, one crosses over the other. */
    const horns = P.horns === 'bt' && P.variant !== 'pg', hr = 0.012;
    const hLo = r2(0.16 + 0.0001 * c.Um), hHi = r2(hLo + 0.08);
    const horn = (q, pts) => q.tube(pts, hr, 'cu');
    const style = P.supStyle || (indiv ? 'tube' : 'lattice');

    if (P.variant === 'pg') {
      const dx = ctx.link ? ctx.link.dx : ctx.ph.map(() => 0);
      const reach = interp(PG_REACH, c.Um)[0];
      // Under a busbar the pedestal rises (never the arms stretch) so the counter contact falls in reach
      ctx.ph.forEach((y, k) => {
        const x = dx[k], busZ = ctx.link ? (ctx.link.zs?.[k] ?? ctx.link.z) : null;
        const zfc = busZ == null ? null : busZ - 0.35;
        const zi2 = zfc != null ? Math.max(zi, zfc - 0.09 - reach - 0.38 - C) : zi;
        const zf1p = zi2 - bh, zf0p = zf1p - fh;
        const rc = pedestal(g, x, y, zf0p, style, colR(zf0p, c));
        g.box(x - 0.15, y, zf0p, 0.9, 0.3, fh, 'galv');                 // bearing frame
        g.cyl(x, y, zf1p, 0.15, bh, 'galv');
        g.cyl(x - 0.45, y, zf1p, 0.13, bh, 'galv');
        column(g, x, y, zi2, C, ri, P.mat);
        column(g, x - 0.45, y, zi2, C, { r: ri.r * 0.75, rc: ri.rc * 0.8 }, P.mat);   // rotating insulator
        const zh = zi2 + C;
        // The gearbox on the support insulator and the rotating insulator beside it; the balance
        // springs in tubes along its sides
        g.box(x - 0.15, y, zh, 0.8, 0.4, 0.38, 'alu');
        for (const side of [-1, 1]) g.cylAx([x - 0.5, y + side * 0.25, zh + 0.2], [x + 0.2, y + side * 0.25, zh + 0.2], 0.06, 'alu');
        palm(g, x + 0.25, y, zh + 0.19, 0.35);
        const zb = zh + 0.38;
        /* The scissor: two lower arms on bearings on the gearbox (pivots x +- b), driven round
           opposite ways, and two upper arms pinned to them at the knees and to the head at the top.
           Each upper arm turns back as far as its lower arm turns, so the head rises and falls
           straight and level. On the head two contact jaws close round the fixed contact, a
           tube hung from the busbar. Opening, the jaws let go first, then the arms fold down
           nearly flat; closing, the arms rise and the jaws close last. */
        const b = 0.1, z0 = zb + 0.09, hj = 0.3, rw = 0.025;
        const zfx = zfc != null ? zfc : z0 + reach;
        const ra = r2(0.032 + 0.00003 * c.Um), ru = r2(0.026 + 0.00002 * c.Um), py = ru + ra + 0.012;
        let L = (reach - hj) / (2 * Math.sin(1.257));                    // 72 degrees closed at full reach
        const H = Math.max(0.6, zfx - hj - z0);
        L = Math.max(L, H / (2 * 0.97));
        const ac = Math.asin(H / (2 * L)), ao = 8 * Math.PI / 180, th = ac - ao, z1 = z0 + H;
        const ARMS = { t0: 0.1, t1: 1 }, JAWS = { t0: 0, t1: 0.15 };
        const chain = s => {
          const knee = [x + s * (b + L * Math.cos(ac)), y, z0 + L * Math.sin(ac)];
          return {
            knee, steps: [
              Object.assign({ p: [x + s * b, y, z0], a: [0, s, 0], ang: th }, ARMS),
              Object.assign({ p: knee, a: [0, s, 0], ang: -2 * th }, ARMS),
              Object.assign({ p: [x + s * b, y, z1], a: [0, s, 0], ang: th }, ARMS),
              Object.assign({ p: [x + s * 0.07, y, z1 + 0.14], a: [0, s, 0], ang: 0.7 }, JAWS),
            ]
          };
        };
        const pinY = (q, X, Z, w, r = 0.03, nuts = true) => { const n = q.cylAx([X, y - w, Z], [X, y + w, Z], r, 'steel'); n.pin = 1; if (nuts) for (const sd of [-1, 1]) bolt(q, [X, y + sd * w, Z], [0, sd, 0], 0.02); };
        for (const s of [-1, 1]) {
          const ch = chain(s), [kx, , kz] = ch.knee;
          for (const side of [-1, 1]) g.box(x + s * b, y + side * (py + ra + 0.025), zb, 0.12, 0.03, 0.15, 'alu');   // bearing lugs
          pinY(g, x + s * b, z0, py + ra + 0.045);
          moving(g, open, { k: 'seq', steps: ch.steps.slice(0, 1) }, q => {                  // lower arm, a pair of tubes
            for (const side of [-1, 1]) q.tube([[x + s * b, y + side * py, z0], [kx, y + side * py, kz]], ra, 'alu');
            pinY(q, kx, kz, py + ra + 0.02, 0.028);
          });
          moving(g, open, { k: 'seq', steps: ch.steps.slice(0, 2) }, q => {                  // upper arm
            q.tube([[kx, y, kz], [x + s * b, y, z1]], ru, 'alu');
          });
          moving(g, open, { k: 'seq', steps: ch.steps }, q => {                               // contact jaw, a pair of fingers
            const xp = x + s * 0.07, zp = z1 + 0.14, xf = x + s * (rw + 0.012);
            for (const side of [-1, 1]) {
              const yy = y + side * 0.035;
              q.tube([[xp, yy, zp], [xf, yy, zfx - 0.07]], 0.014, 'alu');
              q.tube([[xf, yy, zfx - 0.07], [xf, yy, zfx + 0.018], [x + s * 0.016, yy, zfx + rw + 0.013]], 0.012, 'cu');
            }
            pinY(q, xp, zp, 0.078, 0.018, false);
          });
        }
        moving(g, open, { k: 'seq', steps: chain(1).steps.slice(0, 3) }, q => {                // the head: a fork for the upper arms
          for (const side of [-1, 1]) q.box(x, y + side * (ru + 0.03), z1 - 0.07, 2 * b + 0.16, 0.02, 0.19, 'alu');
          q.box(x, y, z1 + 0.07, 2 * b + 0.16, 2 * (ru + 0.04), 0.05, 'alu');
          for (const s of [-1, 1]) for (const side of [-1, 1]) q.box(x + s * 0.07, y + side * 0.065, z1 + 0.12, 0.06, 0.02, 0.04, 'alu');
          for (const s of [-1, 1]) { const n = q.cylAx([x + s * b, y - ru - 0.045, z1], [x + s * b, y + ru + 0.045, z1], 0.026, 'steel'); n.pin = 1; }
          if (big) q.ring(x, y, z1 + 0.07, 0.3, 0.035);
        });
        // The fixed contact: a tube along the busbar, hung from it by two clamps
        g.cylAx([x, y - 0.5, zfx], [x, y + 0.5, zfx], rw, 'alu');
        for (const side of [-1, 1]) {
          g.cylAx([x, y + side * 0.42, zfx], [x, y + side * 0.42, zfx + 0.3], 0.018, 'alu');
          g.box(x, y + side * 0.42, zfx + 0.29, 0.12, 0.08, 0.12, 'alu');
        }
        if (big) g.ring(x, y, zh - 0.12, 0.3, 0.035);
        // The motor mechanism on the pedestal: its shaft rises beside the bearing frame to a lever,
        // and a rod turns the lever on the rotating insulator's bearing (both swing on the
        // mechanism's side, so the rod passes clear of the support insulator)
        const ym = y + rc + 0.22, zlp = zf1p + 0.05, a0 = QUARTER / 2;
        mechFittings(g, x, ym, mechBox(g, x, ym, zlp - 0.025, false, y + rc));
        g.box(x, (y + 0.15 + ym + 0.05) / 2, zlp - 0.085, 0.08, ym + 0.05 - y - 0.15, 0.025, 'galv');
        g.cyl(x, ym, zlp - 0.09, 0.04, 0.035, 'galv');
        const mt = lever(g, open, x, ym, zlp, 0.2, a0, QUARTER, 0.045, false);
        const pt = lever(g, open, x - 0.45, y, zlp, 0.2, a0, QUARTER, 0.145);
        rodLink(g, open, mt, pt, zlp, parallel([x, ym], mt, zlp, QUARTER), 0.02);
        term.push({ a: [x, y, zfx + 0.35], b: [x + 0.6, y, zh + 0.19] });
        ctx.live.push({ k, lowZ: zh, insBase: zi2, halfW: 0.35, reach: 0.5, contactGap: Math.max(0, zfx - (z1 + hj)) });
      });
      return { prims: g.p, term };
    }

    // A vertical break's operating insulator stands beside its hinge column, clear of its sheds
    const xo = -A / 2 + r2(2 * ri.r + 0.08);
    const cols = P.variant === 'db' ? [-A / 2, 0, A / 2] : P.variant === 'vb' ? [-A / 2, xo, A / 2] : [-A / 2, A / 2];
    const rotating = P.variant === 'cb' ? cols : P.variant === 'db' ? [0] : [xo];
    const line = ctx.lineSide || 1;
    const esSides = P.es === 'both' ? [-1, 1] : P.es === 'a' ? [-line] : P.es === 'b' ? [line] : [];
    // Where the interlock key is: in the main mechanism's lock, unless the main blades are open and
    // an earthing switch is closed, whose drive then holds it (0 for the main mechanism)
    const keyAt = (open && esSides.find(s => P[s === line ? 'earthB' : 'earthA'] === 'closed')) || 0;
    const G = ES_G(c.Um), hinge = s => s * (A / 2 + G);
    const xL = -(A / 2 + (esSides.includes(-1) ? G + 0.1 : 0.25)), xR = A / 2 + (esSides.includes(1) ? G + 0.1 : 0.25);
    const yo = ri.r + 0.14;                              // the earthing blade lies this far off the column line
    const xd = P.variant === 'db' ? 0 : rotating[0];     // the column the mechanism drives
    const sup = indiv ? null : support(g, ctx, P, [-A / 2, A / 2], zf0);
    const zt = zi + C;                                   // the top flange of the insulator columns
    // The contacts: a flat copper knife (wm wide, tm thick) slides out sideways from between an
    // upper and a lower row of spring-loaded fingers, the way a horizontally turning blade leaves
    // its jaw. Nothing stands beside the knife, so nothing is in its way.
    const tm = r2(0.016 + 0.00002 * c.Um), wm = Math.max(0.06, rb * 1.5), rf = 0.011, lf = r2(0.08 + 0.00016 * c.Um);
    const fingers = (q, xFace, dir, zc, n = 3) => {
      for (const side of [-1, 1]) {
        const zf = zc + side * (tm / 2 + rf);
        for (let i = 0; i < n; i++) {
          const yf = y0 => y0 + (i - (n - 1) / 2) * (wm / n);
          q.fin.push([xFace, xFace + dir * lf, zf, yf]);
        }
      }
    };
    const drawFingers = (q, y, list) => {
      for (const [x0, x1, zf, yf] of list) q.cylAx([x0, yf(y), zf], [x1, yf(y), zf], rf, 'cu');
    };
    const zh = zt + (big ? 0.22 : 0.15);                 // top of a rotating head, where the arm is clamped
    const zb = zh + 0.06;                                 // the current path's centre line
    const Lb = Math.min(C + bh - 0.22, A + 0.3);         // earthing blade length
    let top = zb + (big ? 0.04 : 0), reachTip = 0;
    // The drive: the levers' height, just above the base frame and under a folded earthing blade,
    // and their length, as long as the room to the next column allows (Q: a quarter turn)
    // and their length, as long as the room to the next column allows: the run of tube past the
    // driven column clears its bearing (xoff out) and, carried round, the next column's
    const zl = zf1 + 0.05, pins = [];
    const D = P.variant === 'cb' ? A - 0.16 : P.variant === 'db' ? A / 2 - 0.13 : A / 2 - 0.13 - xo;
    const rd0 = D - 0.025 >= 0.27 ? Math.min(0.3, D - 0.025) : Math.max(0.2, Math.min(0.27, (D - 0.215) / 0.293));   // at least the clamp's radius and an arm
    /* The drive's tubes cross the earthing blades' lines, where each folded blade's rest stands
       on the frame (as earthBlade places it). The lever is shortened, or the run moved past a
       rest, until nothing the drive carries round meets one. */
    const yo0 = ri.r + 0.14;
    const rests = esSides.map(s => ({ x: hinge(s) - s * Math.max(0.19, Math.min(Lb, zt - 0.32 - zf1) - 0.22), y: s * yo0 }));
    const meets = (r, xo2) => {
      const c2 = r * Math.SQRT1_2, sw = r - c2, x1 = xd + Math.max(c2, xo2) + sw + 0.025;
      return x1 > xd + D || rests.some(t => {
        if (t.y + 0.055 < -c2 - 0.03) return false;                                   // below everything
        // a rest beyond the stubs' reach meets only the run; nearer, the stubs too
        const x0 = xd + (Math.abs(t.y) - 0.055 > c2 + 0.03 ? xo2 : Math.min(c2, xo2)) - 0.025;
        const xr1 = xd + (Math.abs(t.y) - 0.055 > c2 + 0.03 ? xo2 : Math.max(c2, xo2)) + sw + 0.025;
        return x0 < t.x + 0.04 && xr1 > t.x - 0.04;
      });
    };
    let rd = r2(rd0), xoff = Math.max(rd * Math.SQRT1_2, 0.19);
    search: for (let r = r2(rd0); r >= 0.2; r = r2(r - 0.01)) {
      for (const xo2 of [Math.max(r * Math.SQRT1_2, 0.19), ...rests.flatMap(t => [t.x + 0.065 - xd, t.x - 0.065 - (r - r * Math.SQRT1_2) - xd])]) {
        if (xo2 >= 0.19 && !meets(r, xo2)) { rd = r; xoff = xo2; break search; }
      }
    }
    // The mechanism's cross tube runs beyond a rest on its own side
    const yAbove = rests.some(t => t.y > 0) ? yo0 + 0.08 : 0.21;
    ctx.ph.forEach((y, k) => {
      let rcol = 0;
      if (indiv) for (const x of [-A / 2, A / 2]) rcol = pedestal(g, x, y, zf0, style, colR(zf0, c));
      // Base frame: a galvanised channel, its web on top under the bearings and its flanges down
      // (the drive's tie rod and levers run inside it)
      g.box((xL + xR) / 2, y, zf1 - CH.t, xR - xL, CH.w, CH.t, 'galv');
      for (const side of [-1, 1]) g.box((xL + xR) / 2, y + side * (CH.w - CH.t) / 2, zf0, xR - xL, CH.t, fh - CH.t, 'galv');
      for (const x of cols) {
        const turns = rotating.includes(x);
        g.cyl(x, y, zf1, turns ? 0.16 : 0.13, bh, 'galv');                                      // bearing housing
        column(g, x, y, zi, C, ri, P.mat);
        const d = new Detail(g);
        d.cyl(x, y, zf1 + bh * 0.3, turns ? 0.164 : 0.134, 0.018, 'steelw');
        const rr = (turns ? 0.16 : 0.13) + 0.03;                                                 // its bolts through the web
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(g, [x + sx * rr, y + sy * 0.06, zf1]);
      }
      if (P.variant === 'db') {
        // The centre column turns its head and the blade a quarter turn, flat across the bay. The
        // blade's knives leave the fixed contacts on the outer columns sideways; the contacts stand
        // on brackets outside the circle the knife tips sweep (radius R), so the blade clears them.
        const R = r2(A / 2 - 0.09 - 0.4 * lf), Lt = R - lf - 0.01, cl = Math.min(0.42, 2 * (R - lf - 0.02));
        reachTip = R;
        moving(g, open, { k: 'rot', p: [0, y, zb], a: UP, ang: QUARTER }, q => {
          q.cyl(0, y, zt + 0.03, 0.15, zh - zt - 0.09, 'alu');                                   // rotating head
          q.box(0, y, zh - 0.06, cl, 0.2, 0.12, 'alu');                                           // blade clamp
          q.tube([[-Lt, y, zb], [Lt, y, zb]], rb, 'alu');
          for (const s of [-1, 1]) {
            q.box(s * (R - (lf + 0.04) / 2), y, zb - tm / 2, lf + 0.04, wm, tm, 'cu');            // contact knife
            q.cylAx([s * (Lt + 0.02), y, zb], [s * (Lt - 0.06), y, zb], rb * 1.12, 'alu');        // knife ferrule
          }
          if (hv) { q.ring(0, y, zt + 0.08, 0.3, 0.035); stays(q, 0, y, zt + 0.05, zt + 0.08, 0.28); }
          for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(q, [sx * (cl / 2 - 0.05), y + sy * 0.06, zh + 0.06]);
          // The blade's horn at each end: up from the tube, then out over its fixed contact
          if (horns) for (const s of [-1, 1]) {
            const xr = s * (Lt - 0.1);
            horn(q, [[xr, y, zb], [xr, y, zb + hLo - 0.05], [xr + s * 0.05, y, zb + hLo], [s * (R + 0.06), y, zb + hLo]]);
            new Detail(q).box(xr, y, zb + rb * 0.7, 0.05, 0.04, 0.03, 'cu');                    // its clamp on the tube
          }
        });
        for (const s of [-1, 1]) {
          const xc = s * A / 2, xF = s * (R + 0.03);
          g.cyl(xc, y, zt, 0.13, 0.12, 'alu');                                                   // head casting
          g.box(xc, y, zt + 0.12, 0.16, 0.14, zb - 0.06 - zt - 0.12, 'alu');                     // contact pedestal
          g.box((xF + s * (A / 2 + 0.05)) / 2, y, zb - 0.06, Math.abs(s * (A / 2 + 0.05) - xF), 0.13, 0.12, 'alu');   // finger holder
          const q = { fin: [] }; fingers(q, xF, -s, zb); drawFingers(g, y, q.fin);
          for (const side of [-1, 1]) g.box(xF - s * 0.035, y, zb + side * (tm / 2 + 2 * rf + 0.004) - 0.004, 0.07, wm + 0.02, 0.008, 'steel');   // spring plates
          palm(g, s * (A / 2 + 0.12), y, zt + 0.06, s * 0.26);                                  // terminal pad
          if (hv) ringAx(g, [s * (A / 2 + 0.06), y, zb], [1, 0, 0], 0.2, 0.03);                 // shield round the outer end
          // The fixed contact's horn: up from the finger holder and back in, above the blade's horn
          if (horns) horn(g, [[xc, y, zb + 0.05], [xc, y, zb + hHi - 0.05], [xc - s * 0.05, y, zb + hHi], [s * (R - 0.05), y, zb + hHi]]);
        }
        sweep(g, arc(0, y, zb, R, 0, Math.PI / 2)); sweep(g, arc(0, y, zb, R, Math.PI, 3 * Math.PI / 2));
        top = zb + (horns ? hHi + hr : 0.06);
      } else if (P.variant === 'vb') {
        // Hinge end: a gearbox bridges the hinge column and the rotating insulator beside it; the
        // insulator turns a crank inside it that lifts the blade on its hinge to stand upright.
        // Jaw end: fingers either side of the blade's contact rod, open at the top, with guide horns.
        const xg0 = -A / 2 - 0.2, xg1 = xo + 0.18, zg = zt + r2(0.18 + 0.0002 * c.Um);
        const xp = -A / 2 + 0.1, zp = zg + rb * 1.35 + 0.025, rc = Math.max(0.022, rb * 0.5);
        const xc = A / 2 + 0.04, Lv = xc - xp;
        reachTip = Lv;
        g.box((xg0 + xg1) / 2, y, zt, xg1 - xg0, r2(0.25 + 0.00015 * c.Um), zg - zt, 'alu');                         // hinge gearbox
        for (const side of [-1, 1]) {
          g.cylAx([xg0 + 0.08, y + side * r2(0.155 + 0.000075 * c.Um), (zt + zg) / 2], [xg1 - 0.08, y + side * r2(0.155 + 0.000075 * c.Um), (zt + zg) / 2], 0.05, 'alu');   // balance spring tubes
          g.box(xp, y + side * (rb * 1.35 + 0.06), zg, 0.16, 0.03, zp - zg + 0.07, 'alu');       // hinge cheeks
        }
        const pin = g.cylAx([xp, y - rb * 1.35 - 0.08, zp], [xp, y + rb * 1.35 + 0.08, zp], 0.03, 'steel'); pin.pin = 1;
        moving(g, open, { k: 'rot', p: [xp, y, zp], a: [0, -1, 0], ang: QUARTER }, q => {
          q.cylAx([xp, y - rb * 1.35 - 0.04, zp], [xp, y + rb * 1.35 + 0.04, zp], rb * 1.35, 'alu');   // blade hub
          q.tube([[xp, y, zp], [A / 2 - 0.17, y, zp]], rb, 'alu');
          q.cylAx([A / 2 - 0.2, y, zp], [A / 2 - 0.13, y, zp], rb * 1.12, 'alu');                  // ferrule
          q.cylAx([A / 2 - 0.19, y, zp], [xc, y, zp], rc, 'cu');
          for (const side of [-1, 1]) bolt(q, [xp + 0.12, y + side * rb * 0.5, zp + rb], [0, 0, 1], 0.012);   // blade clamp bolts                                   // contact rod
          // The blade's horn: up from the contact rod between the finger carriers, its tip turned out
          if (horns) horn(q, [[A / 2 - 0.01, y, zp], [A / 2 - 0.01, y, zp + hLo - 0.04], [A / 2 + 0.02, y, zp + hLo]]);
        });
        // The jaw
        g.cyl(A / 2, y, zt, 0.13, 0.12, 'alu');
        const zj = zp - rc - 0.06;
        g.box(A / 2 + 0.02, y, zt + 0.12, 0.26, 0.2, zj - zt - 0.12, 'alu');
        for (const side of [-1, 1]) {
          const yf = y + side * (rc + rf);
          for (const dz of [-0.014, 0.014]) g.cylAx([A / 2 - 0.08, yf, zp + dz], [A / 2 + 0.08, yf, zp + dz], rf, 'cu');
          g.box(A / 2, y + side * (rc + 2 * rf + 0.008), zj, 0.18, 0.016, zp + 0.03 - zj, 'alu');   // finger carrier
          g.cylAx([A / 2, y + side * (rc + 2 * rf + 0.01), zp + 0.03], [A / 2 - 0.04, y + side * (rc + 0.16), zp + 0.24], 0.012, 'alu');   // guide horn
        }
        g.box(A / 2 + 0.12, y, zj, 0.04, 0.12, zp + 0.04 - zj, 'alu');                         // end stop
        // The jaw's horn: beside the blade's plane, up from the jaw base and back over the jaw, so
        // the blade's horn rises past it as the blade lifts
        if (horns) {
          const yh = y + 0.095;
          horn(g, [[A / 2 + 0.13, yh, zj], [A / 2 + 0.13, yh, zp + hHi - 0.05], [A / 2 + 0.08, yh, zp + hHi], [A / 2 - 0.1, yh, zp + hHi]]);
          new Detail(g).box(A / 2 + 0.13, yh, zj, 0.05, 0.03, 0.04, 'cu');                      // its foot
        }
        palm(g, xg0 - 0.0, y, zt + 0.06, -0.26);
        palm(g, A / 2 + 0.16, y, zt + 0.06, 0.26);
        if (big) { g.ring(A / 2, y, zt + 0.05, 0.3, 0.035); stays(g, A / 2, y, zt, zt + 0.05, 0.28); }
        const pts = [];
        for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 * i / 6; pts.push([xp + Lv * Math.cos(a), y, zp + Lv * Math.sin(a)]); }   // coarse enough that the elevations keep its top point
        sweep(g, pts);
        top = zp + Lv + rc;
      } else {
        // The crossed tie rod inside the base channel, between short levers on the two bearings'
        // shafts, turns the columns opposite ways
        {
          const zc = zf0 + (fh - CH.t) * 0.4, rt = 0.11, O1 = [-A / 2, y], O2 = [A / 2, y];
          for (const [x0] of [O1, O2]) g.cyl(x0, y, zf0 + 0.02, 0.03, fh - CH.t - 0.02, 'steel').pin = 1;   // shaft stubs
          const t1 = lever(g, open, O1[0], y, zc, rt, -QUARTER / 2, QUARTER, 0.045, false);
          const t2 = lever(g, open, O2[0], y, zc, rt, QUARTER / 2, -QUARTER, 0.045, false);
          // Carried round by the first lever, then turned about its pin onto the second lever's pin open
          const b1 = [O2[0] + rt * Math.cos(-QUARTER / 2), y + rt * Math.sin(-QUARTER / 2)];
          const back = rot2([b1[0] - O1[0], b1[1] - O1[1]], -QUARTER), tgt = [O1[0] + back[0], O1[1] + back[1]];
          const phi = turnTo([t2[0] - t1[0], t2[1] - t1[1]], [tgt[0] - t1[0], tgt[1] - t1[1]]);
          rodLink(g, open, t1, t2, zc, { k: 'seq', steps: [{ p: [O1[0], y, zc], a: UP, ang: QUARTER }, { p: [t1[0], t1[1], zc], a: UP, ang: phi }] }, 0.014);
        }
        // Open: each column turns its head and arm 90 degrees, opposite ways, and the arms end
        // parallel, at right angles to the frame on the same side of the pole. The knife on the
        // left arm leaves the right arm's finger rows sideways; each arm's shield sits behind its
        // own contact, where the other arm never reaches.
        const e = 0.06, gap = 0.03, hl = 0.08, g0 = 0.16, Lr = A / 2 + e;
        reachTip = Lr;
        for (const s of [-1, 1]) {
          const xc = s * A / 2;
          const bc = g.cyl(xc, y, zt, 0.16, 0.05, 'alu'); bc.pin = 1;                             // stationary bearing ring, the terminal on it
          palm(g, s * (A / 2 + 0.13), y, zt + 0.05, s * 0.26);
          /* The current transfer from the turning head to the fixed terminal: a bundle of flexible
             tinned copper foils wound part way round the head, which takes up its quarter turn
             (Siemens Energy BC; Hitachi Energy, Coelme: a maintenance free flexible connection) */
          {
            const a0 = s > 0 ? 0 : Math.PI, n = 12, R = 0.148, zf = zt + 0.064, pts = [];
            for (let i = 0; i <= n; i++) { const t = a0 + s * (i / n) * 0.85 * Math.PI; pts.push([xc + R * Math.cos(t), y + R * Math.sin(t), zf]); }
            g.tube(pts, 0.012, 'cond').only3d = true;
            new Detail(g).box(xc + s * (R + 0.012), y, zt + 0.05, 0.04, 0.045, 0.025, 'alu');                 // its clamp on the terminal ring
          }
          moving(g, open, { k: 'rot', p: [xc, y, zb], a: UP, ang: -s * QUARTER }, q => {
            q.cyl(xc, y, zt + 0.05, 0.13, zh - zt - 0.11, 'alu');                                 // rotating head
            const kl = Math.min(0.34, A * 0.3);
            q.box(xc - s * (kl / 2 - 0.13), y, zh - 0.06, kl, 0.18, 0.12, 'alu');               // arm clamp
            for (const side of [-1, 1]) bolt(q, [xc - s * (kl - 0.22), y + side * 0.06, zh + 0.06]);
            const xe = s < 0 ? -g0 : e + gap + hl;
            q.tube([[xc, y, zb], [xe, y, zb]], rb, 'alu');
            q.cylAx([xe + s * 0.07, y, zb], [xe, y, zb], rb * 1.12, 'alu');                       // end ferrule
            if (s < 0) q.box((-g0 - 0.04 + e) / 2, y, zb - tm / 2, e + g0 + 0.04, wm, tm, 'cu');   // the knife
            else {
              q.box(e + gap + hl / 2, y, zb - 0.06, hl, wm + 0.04, 0.12, 'alu');                   // finger holder
              const f = { fin: [] }; fingers(f, e + gap, -1, zb); drawFingers(q, y, f.fin);
              for (const side of [-1, 1]) q.box(e + gap - 0.035, y, zb + side * (tm / 2 + 2 * rf + 0.004) - 0.004, 0.07, wm + 0.02, 0.008, 'steel');
            }
            if (hv) ringAx(q, [s < 0 ? -g0 - 0.06 : e + gap + hl + 0.06, y, zb], [1, 0, 0], 0.17, 0.03);
            /* The horns: the knife arm's rises from the knife and reaches high across the meeting
               point; the finger arm's rises from its holder and reaches lower the other way. The
               arms turn about their own columns, mirror images of each other, so the horns pass
               only where one is above the other. */
            if (horns) {
              if (s < 0) horn(q, [[-0.13, y, zb], [-0.13, y, zb + hHi - 0.05], [-0.08, y, zb + hHi], [r2(0.12 + 0.0001 * c.Um), y, zb + hHi]]);
              else horn(q, [[e + gap + hl / 2, y, zb + 0.05], [e + gap + hl / 2, y, zb + hLo - 0.05], [0.08, y, zb + hLo], [-0.08, y, zb + hLo]]);
            }
            if (big) { q.ring(xc, y, zt + 0.12, 0.3, 0.035); stays(q, xc, y, zt + 0.06, zt + 0.12, 0.28); }
          });
        }
        sweep(g, arc(-A / 2, y, zb, Lr, 0, Math.PI / 2));
        sweep(g, arc(A / 2, y, zb, Lr, Math.PI, Math.PI / 2));
        if (horns) top = Math.max(top, zb + hHi + hr);
      }
      // Integral earthing switches: one per side, on opposite sides of the frame
      for (const s of esSides) earthBlade(g, { xh: hinge(s), s, y, yc: y + s * yo, zf1, zt, xs: s * (A / 2 + 0.1), Lb, closed: P[s === line ? 'earthB' : 'earthA'] === 'closed' });
      const zpad = zt + (P.variant === 'cb' ? 0.05 : 0.06);
      term.push({ a: [-(A / 2 + 0.34), y, zpad], b: [A / 2 + 0.34, y, zpad] });
      ctx.live.push({ k, lowZ: zt, insBase: zi, halfW: bladeReach(P, c).halfW, reach: bladeReach(P, c).reach, top });
      // The drive lever on the driven column's bearing, with its stops
      pins.push(lever(g, open, xd, y, zl, rd, -QUARTER / 2, QUARTER, 0.175));
      // On individual supports each pole has its own mechanisms: the main one's shaft rises beside
      // the frame to a lever level with the column's, in a bearing on a bracket off the channel
      if (indiv) {
        const xm = -A / 2, ym = y + Math.max(rcol + 0.22, 0.43);   // clear of the pole lever and its stops
        const mb = mechBox(g, xm, ym, zl - 0.025, false, y + rcol);
        mechFittings(g, xm, ym, mb);
        if (esSides.length) keyLock(g, xm, ym, mb, keyAt === 0);
        g.box(xm, (y + CH.w / 2 + ym + 0.05) / 2, zl - 0.085, 0.08, ym + 0.05 - y - CH.w / 2, 0.025, 'galv');
        g.cyl(xm, ym, zl - 0.09, 0.04, 0.035, 'galv');
        const mt = lever(g, open, xm, ym, zl, rd, -QUARTER / 2, QUARTER, 0.045, false);
        driveTrain(g, open, [xm, ym], mt, [pins[k]], xd + xoff, Math.max(mt[1], y + yAbove), zl, QUARTER);
        for (const s of esSides) {
          const ym = y - rcol - 0.2;
          keyLock(g, s * A / 2, ym, mechBox(g, s * A / 2, ym, zf0 - 0.08, true, y - rcol, s === line ? 'b' : 'a'), keyAt === s);
          rod(g, [s * A / 2, ym, zf0 - 0.08], [hinge(s), ym, zf0 - 0.08], 0.02);
          rod(g, [hinge(s), ym, zf0 - 0.08], [hinge(s), ym, zf1 + 0.06], 0.02);
          rod(g, [hinge(s), ym, zf1 + 0.06], [hinge(s), y + s * yo, zf1 + 0.06], 0.02);
        }
      }
    });
    if (sup) {
      // One motor mechanism on an end leg. Its shaft rises past the beam's end to a lever level
      // with the poles' levers, in a bearing on a post off the beam, and one interpole tube
      // carries every pole's lever round with it
      const ym = sup.y1 + sup.w / 2 + 0.22, xm = -A / 2, yb = sup.y1 + sup.w / 2;
      const mb = mechBox(g, xm, ym, zl - 0.025, false, sup.y1 + sup.w / 2);
      mechFittings(g, xm, ym, mb);
      if (esSides.length) keyLock(g, xm, ym, mb, keyAt === 0);
      g.box(xm, yb, zf0, 0.06, 0.06, zl - 0.085 - zf0, 'galv');                                  // bearing post
      g.box(xm, (yb + ym + 0.05) / 2, zl - 0.085, 0.08, ym + 0.05 - yb, 0.025, 'galv');
      g.cyl(xm, ym, zl - 0.09, 0.04, 0.035, 'galv');
      const mt = lever(g, open, xm, ym, zl, rd, -QUARTER / 2, QUARTER, 0.045, false);
      driveTrain(g, open, [xm, ym], mt, pins, xd + xoff, mt[1], zl, QUARTER);
      // The earthing switch drive on the other end leg, its shaft through the blade hinges
      for (const s of esSides) {
        const xe = s * A / 2, ye = sup.y0 - sup.w / 2 - 0.2;
        keyLock(g, xe, ye, mechBox(g, xe, ye, zf1 + 0.06, true, sup.y0 - sup.w / 2, s === line ? 'b' : 'a'), keyAt === s);
        rod(g, [xe, ye, zf1 + 0.06], [hinge(s), ye, zf1 + 0.06], 0.02);
        rod(g, [hinge(s), ye, zf1 + 0.06], [hinge(s), Math.max(...ctx.ph) + yo, zf1 + 0.06], 0.025);
      }
    }
    return { prims: g.p, term };
  },
});
