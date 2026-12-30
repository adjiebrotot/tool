/* Capacitor bank (capbank): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js.

   An open rack shunt bank as the makers build it (GE Vernova GEA-32044, Eaton CA230009, Hubbell
   BR_10_204, Vishay ESTA 13045, Hitachi Energy QBank): single phase units (cans) in stainless steel
   cases 345 mm across and 110 to 175 mm deep, two porcelain bushings 230 mm apart on the cover, a
   lug welded on each narrow end with its bolts 397 mm apart. They stand in rows with their broad
   faces to each other, bolted by the lugs to two rails, upright or lying on edge with the bushings
   out to the sides. A series group is a row of cans; two rows to a tier. A tier's frame is live: it is
   bonded to the point between its two groups, so a can's case never sees more than one group's
   voltage. Corner posts carry the stacking insulators and the next frame. A stack stands on base
   insulators at its corners over a galvanised frame.

   The way of the current: the line into the top of the damping reactor, out from its foot, to the
   line bus on the head of the last stack, down through the series groups to the neutral under the
   first. A phase too tall for wind and earthquake (PJM V.G) is split into stacks in series, each
   entered at its foot and left at its head, so no stack stands on insulators at line voltage. With
   fuses (external or internal) the cans of a group are in parallel on two buses; fuseless cans are
   in series strings, bushing to bushing. An external fuse is an expulsion tube bolted to a fuse bus,
   its leader held out by a spring on the bushing, which throws it clear when the fuse blows.

   The two halves of a rack are the two stars of a double star, with the unbalance CT between their
   neutrals; the two legs of an H-bridge, with a CT across their middles; or one star earthed through
   its neutral CT, usual above 34.5 kV (Saudi Electricity 43-SDMS-04, PJM V.G). The reactor is aluminium
   wound in concentric packages between spiders, on columns that form no closed loop near its field
   (GE Vernova GEA-31994). The bank stays charged after it is switched off (the cans' resistors bring
   them to 75 V in about 10 minutes), so the key of its gate is held by its earthing switch.

   Judged, no source found: the spacing between rows, the run of the links and the tubes' sizes. */

import { Detail, bolts, placard } from './detail.js';
import { def, r2, classOf, clearanceN, Geo, pad, insR, pedestal, riser } from './common.js';
import { capPlan, tierIns } from './power.js';
import { rrect, steel, upn, angle, plate, pad as palm } from './shapes.js';

const CP = 0.3;        // can pitch along a row, unless the rack is longer or shorter than its cans need
const CPS = [0.203, 0.45]; // the least pitch (Eaton: 8 in) and the most
const STACK_TIERS = 5; // tiers to a stack before the phase is split into another stack
const HB = 0.17;       // a bushing's porcelain, for units to 13.8 kV (Hubbell: 240 mm over the stud at 95 kV BIL)
const STUD = 0.05;     // where a lead is clamped, above the porcelain
const OUT = 0.15;      // a lead of one group's voltage passing a frame stands this far out from it (IEC 61936-1: 160 mm at 95 kV)

export const stacksOf = tiers => Math.max(1, Math.ceil(tiers / STACK_TIERS));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* One can for the bank's rating. Its height grows with its kvar and its depth steps up through the
   cases makers stock: 110 mm to 100 kvar, 135 mm to 300, 175 mm above (Vishay ESTA 13045 at 13.85 kV:
   190 mm high at 50 kvar, 360 at 150, 575 at 300, 770 at 550, 950 at 700). */
export function canOf(P, plan, edge) {
  const kvar = P.mvar * 1000 / (3 * plan.ns * plan.np), h = clamp(Math.min(0.25 + 0.001 * kvar, 0.095 + 0.0022 * kvar), 0.15, 0.95);
  return { kvar, w: r2(edge ? 0.35 : clamp(P.rw * 0.5 - 0.1, 0.15, 0.35)), d: kvar <= 100 ? 0.11 : kvar <= 300 ? 0.135 : 0.175,
    h: r2(edge ? clamp(h, 0.15, Math.max(0.15, P.rw / 2 - 0.05 - HB - STUD)) : h) };
}
// A rack's width for its cans: on edge, two of them back to back with their bushings out
export const rackWidth = (P, plan) => P.mount === 'edge' ? Math.ceil((canOf(Object.assign({ rw: 9 }, P), plan, true).h + HB + STUD + 0.05) * 40) / 20 : 1.0;
export const rackLength = plan => r2(Math.max(1.6, plan.np * CP + 1.0));
// The line current, A
const amps = P => P.mvar * 1000 / (Math.sqrt(3) * Math.max(1, P.kv));

// A channel for the arrangement drawings as a box, its real section in 3D (h its depth, along x or y)
export function channel(g, x, y, z, dx, dy, h, flip = 1) {
  g.box(x, y, z, dx, dy, h, 'steel').only2d = true;
  const U = upn(h), b = U[1][0] / 2, m = z + h / 2, f = flip;
  if (dx > dy) steel(g, [x - f * dx / 2, y - f * b, m], [x + f * dx / 2, y - f * b, m], U); else steel(g, [x + f * b, y - f * dy / 2, m], [x + f * b, y + f * dy / 2, m], U);
}
// A lead outside the racks: a conductor on the drawings, its own size in 3D
export const wire = (g, d, pts, r) => { g.tube(pts, r, 'cond').only2d = true; d.tube(pts, r, 'alu'); };

/* The racks of a bank, their middle on the origin and the line at +x: P its figures (kv the voltage across
   a phase, fuseOut a fuse bus further out from upright cans), plan its cans (capPlan). aux: how many series
   groups at the neutral end are a bank of their own, tapped where it meets the rest (a C-type filter's).
   Gives back where the leads leave. */
export function capRacks(g, d, P, plan, aux = 0) {
  const L = P.L, rw = P.rw, ns = plan.ns, edge = P.mount === 'edge';
  const n = clamp(Math.round(P.tiers), 1, ns);   // no tier without a series group
  const S = clamp(Math.round(P.stacks || 1), 1, n);
  const pitch = P.pitch, Wt = 2 * pitch + rw, ys = [-pitch, 0, pitch], I = amps(P);
  const can = canOf(P, plan, edge), hti = tierIns(plan.uph / n), stud = can.h + HB + STUD, bq = can.w / 3;   // bushings at 230 mm
  const fuse = P.fuse === 'ext' ? 'ext' : P.fuse === 'int' ? 'int' : 'fuseless';
  const lugA = can.h - clamp(0.35 * can.h, 0.05, 0.34);   // the lugs, from the can's foot (Hubbell: 180 to 340 mm under the cover)
  // Tier height: the cans, room over them, and the stacking insulator
  const th = r2(edge ? can.w + 0.2 + hti : Math.max(1.05, can.h + HB + 0.2 + (fuse === 'ext' ? 0.14 : 0) + hti));

  // The tiers shared out among the stacks, and the series groups among the tiers, two to a tier while they last
  const per = Array.from({ length: S }, (_, j) => Math.floor(n / S) + (j < n % S ? 1 : 0)), rows = Math.min(ns, 2 * n);
  const first = []; per.reduce((a, b, j) => (first[j] = a, a + b), 0);
  const from = T => Math.min(rows, Math.ceil(T * rows / n - 1e-9));
  const hi = P.baseH, z0 = 0.6 + hi + 0.1;   // base insulators, and the first frame on them
  // Stacks along x, in series; between them the gap for twice a stack's voltage
  const k2 = classOf(2 * plan.uph / S * Math.sqrt(3));
  const gs = S > 1 ? r2(Math.max(1.0, clearanceN(k2.Um, k2.LI, k2.SI).pe / 1000 + 0.3)) : 0;
  const Lt = S * L + (S - 1) * gs, xs = per.map((_, j) => -Lt / 2 + L / 2 + j * (L + gs));

  // The cans of a half row: a longer rack opens their pitch, a shorter one closes it, then holds fewer
  const cp = clamp((L / 2 - 0.5) / (plan.np / 2), ...CPS), c0 = Math.min(0.3 + cp / 2, L / 2 - 0.1 - can.d / 2);
  const half = clamp(Math.floor((L / 2 - 0.1 - can.d / 2 - c0) / cp + 1e-6) + 1, 1, plan.np / 2), cx = i => c0 + i * cp;
  /* A row's own frame: a runs from the cans' feet to their bushings, b across the row (out from the
     rack, or up when the cans lie on edge). at() gives the place of (x, a, b) for row R of phase y. */
  const rowOff = rw / 2 - can.w / 2 - 0.075, a0 = Math.max(0.04, rw / 2 - stud);
  const zc = 0.137 + can.w / 2;   // on edge, the middle of a can over the foot of its frame
  const at = (R, x, a, b) => edge ? [x, R.y + R.side * (a0 + a), R.z + zc + b] : [x, R.y + R.side * (rowOff + b), R.z + 0.1 + a];
  const eDir = R => edge ? [0, R.side, 0] : [0, 0, 1], bDir = R => edge ? [0, 0, 1] : [0, R.side, 0];
  const yf = edge ? a0 + lugA : rw * 0.45;   // the posts and side channels, either side of the phase's middle
  const yL = edge ? a0 + stud : rw / 2 + OUT;   // the links between tiers, clear of the frame they pass
  // Series group r: its tier and row. A tier is entered on the side the one below left, so the link
  // stays on that side; tiers of one group take turns, so the weight stays over the middle.
  const G = [];
  for (let T = 0, s = -1, j = 0; T < n; T++) {
    if (j < S - 1 && T >= first[j + 1]) j++;
    const a = from(T), b = from(T + 1), z = z0 + (T - first[j]) * th;
    for (let r = a; r < b; r++) { const second = r > a; G.push({ r, T, j, z, x: xs[j], side: second ? -s : s, second, out: second ? 'o' : 'i' }); }
    s = -s;
  }
  const mid = P.conn === 'hbridge' && rows - aux > 1 ? G[aux + Math.floor((rows - aux) / 2) - 1] : null;   // the group an H-bridge's CT follows
  const tap = aux ? G[aux - 1] : null, met = Q => Q === mid || Q === tap;   // where the two halves of a phase join
  /* A group's two ends: i, the one at its frame's voltage, and o, the other, one group away. Fused
     cans have their fuse at o. node() gives where a lead is clamped there, bus() where the fuse bus runs. */
  const fo = can.w / 2 + 0.13 + (P.fuseOut || 0);
  const sgn = (R, q) => edge ? (R.second ? 1 : -1) * (q === 'o' ? 1 : -1) : q === 'o' ? 1 : -1;
  const node = (R, x, q) => at(R, x, stud, sgn(R, q) * bq);
  const bus = (R, x, q) => fuse !== 'ext' || q === 'i' ? node(R, x, q) : edge ? at(R, x, stud + 0.17, sgn(R, q) * (bq + 0.1)) : at(R, x, stud + 0.2, fo);
  const rl = clamp(0.007 + I / 60000, 0.008, 0.02);   // the leads, by the bank's current
  const rt = P.kv > 300 ? 0.06 : P.kv > 200 ? 0.04 : P.kv > 100 ? 0.03 : 0.022;   // the line bus, wider at a higher voltage against corona
  const rh = Math.max(rl, rt * 0.4);   // the leads at the head of a stack

  // Base: plinths at the ends of each phase (one between two phases that stand close), two channels
  // under each phase on ties across from plinth to plinth, earthed at the corners
  const kx = Math.max(1, Math.round(Lt / 5)), yb = yf * 0.85, yp = Math.min(rw / 2 + 0.1, yb + 0.22), yo = pitch + yp;
  const piers = [-yo, yo].concat(pitch - 2 * yp < 0.8 ? [-pitch / 2, pitch / 2] : [-1, 1].flatMap(s => [s * (pitch - yp), s * yp]));
  for (const y of ys) for (const s of [-1, 1]) channel(g, 0, y + s * yb, 0.15, Lt + 0.2, 0.08, 0.2, -s);
  for (let i = 0; i <= kx; i++) {
    const x = -Lt / 2 + i * Lt / kx;
    for (const y of piers) pad(g, x, y, 0.6);
    channel(g, x, 0, 0.15, 0.08, 2 * yo + 0.1, 0.2, i ? -1 : 1);
  }
  for (const s of [-1, 1]) for (const e of [-1, 1]) riser(g, s * (Lt / 2 + 0.02), e * (yo - 0.05), 0.3, s, 0);

  /* The posts of a tier: at its ends, and along a long rack every 2.5 m between two cans, each carrying
     a stacking insulator; a short one in the middle where only the rails or a fuse bus want holding. */
  const nk = Math.max(1, Math.round(L / 2.5)), xe = L / 2 - 0.04, mids = [];
  for (let i = 1; i < nk; i++) {
    const x = -L / 2 + i * L / nk;
    if (Math.abs(x) < 0.1) mids.push(0);
    else if (half > 1) mids.push(Math.sign(x) * (c0 + cp * (clamp(Math.round((Math.abs(x) - c0) / cp - 0.5), 0, half - 2) + 0.5)));
  }
  const stands = [...new Set([-xe, ...mids, xe])], stub = !mids.includes(0) && (fuse === 'ext' || L > 2.5);
  const zRail = edge ? zc + can.w / 2 + 0.056 : 0.1 + lugA - 0.052;   // the angles the rails rest on, over the foot of a frame
  const rp = insR(hi), rti = insR(hti), topZ = j => z0 + per[j] * th;
  // An angle upright, its heel to the outside of the corner (s, e)
  const upright = (x, y, z, h, s, e, w = 0.07) => g.ext([x + s * w / 2, y + e * w / 2, z], [0, 0, 1], h, s * e > 0 ? angle(w) : angle(w).map(([a, b]) => [a, -b]).reverse(), 'galv', { u: [-s, 0, 0] });
  // A can's bushing, or a fuse bus's support, from its foot at p along a: light enough for hundreds of cans
  const porcelain = (p, a) => d.rev(p, a, [[0, 0.03], [0.014, 0.03], [0.02, 0.021], [0.036, 0.044], [0.066, 0.021], [0.074, 0.044], [0.104, 0.021], [0.112, 0.044], [0.142, 0.021], [0.158, 0.019], [HB, 0.013]], 'porc', 8);

  for (let j = 0; j < S; j++) for (const y of ys) {
    const X = xs[j], pins = [];
    // Station post (base) insulators at the corners and along the sides, on bolted seats
    for (let i = 0; i <= nk; i++) {
      const x = X - L / 2 + 0.2 + i * (L - 0.4) / nk;
      for (const s of [-1, 1]) {
        const yy = y + s * yb;
        g.cyl(x, yy, 0.35, 0.07, 0.25, 'steel');
        for (const z of [0.35, 0.585]) d.box(x, yy, z, 0.2, 0.2, 0.015, 'galv');
        pins.push([x + 0.075, yy - 0.075, 0.6], [x - 0.075, yy + 0.075, 0.6]);
        g.ins(x, yy, 0.6, hi, rp.r, rp.rc);
        d.box(x, yy, z0 - 0.1, 0.18, 0.18, 0.035, 'galv');
      }
      channel(g, x, y, z0 - 0.065, 0.08, 2 * yf, 0.065);
    }
    // The tier frames: side channels, cross channels under the posts, the posts and their stacking insulators
    for (let t = 0; t < per[j]; t++) {
      const z = z0 + t * th, seat = z + th - hti, last = t === per[j] - 1 && j < S - 1;
      for (const s of [-1, 1]) channel(g, X, y + s * yf, z, L, 0.08, 0.08, -s);
      for (const x of new Set([...stands, 0])) channel(g, X + x, y, z, 0.08, (edge ? 2 * yf : rw * 0.9) + 0.08, 0.08, x > 0 ? -1 : 1);
      for (const x of stands) for (const e of [-1, 1]) {
        const px = X + x, py = y + e * yf, s = x > 0 ? 1 : -1, hold = !(last && x === 0);
        g.box(px, py, z + 0.08, 0.07, 0.07, seat - z - 0.08, 'steel').only2d = true;
        upright(px, py, z + 0.08, seat - z - 0.092, s, e);
        if (!hold) continue;   // the two halves' line hoops part here
        d.box(px, py, seat - 0.012, 0.16, 0.16, 0.012, 'galv');
        pins.push([px - s * 0.06, py + e * 0.06, seat], [px + s * 0.06, py - e * 0.06, seat]);
        g.ins(px, py, seat, hti, rti.r * 0.8, rti.rc);
      }
      // What the rails rest on: an angle across from post to post at their height
      const zr = z + zRail, ct = mid && mid.j === j && mid.T === first[j] + t;
      for (const x of [...stands, ...(stub ? [0] : [])]) if (x || !edge || !ct) { const o = X + x + (x < 0 ? 0 : x ? 0.035 : 0.025); steel(g, [o, y - yf, zr - 0.04], [o, y + yf, zr - 0.04], angle(0.04), [0, 0, 1], 'galv'); }   // (against the posts' outer legs)
      if (stub) for (const e of [-1, 1]) upright(X, y + e * yf, z + 0.08, edge ? zr - z - 0.08 : (fuse === 'ext' ? stud - 0.16 : lugA - 0.05), 1, e, 0.05);
    }
    bolts(g, pins);
    // Corona shields: a pipe round each end of a rack that stands over 100 kV to earth
    for (let t = 0; t < per[j]; t++) {
      const r = from(first[j] + t);
      if (plan.uph * (r + 1) / rows < 100) continue;
      const z = z0 + t * th + 0.04, o = 0.12;
      for (const s of [-1, 1]) d.tube([[X + s * (xe - 0.24), y - yf, z], [X + s * (xe - 0.12), y - yf - o, z], [X + s * (xe + 0.04), y - yf - o * 0.7, z], [X + s * (xe + o), y - yf + 0.04, z], [X + s * (xe + o), y + yf - 0.04, z], [X + s * (xe + 0.04), y + yf + o * 0.7, z], [X + s * (xe - 0.12), y + yf + o, z], [X + s * (xe - 0.24), y + yf, z]], 0.038, 'alu');
    }
    // The head of the stack on its top insulators: the line bus round the last stack, a hoop for each half on the others
    const zt = topZ(j) + 0.08;
    for (const x of stands) for (const e of [-1, 1]) if (x || j === S - 1) d.box(X + x, y + e * yf, topZ(j), 0.13, 0.13, 0.09 - rt, 'galv');
    if (j === S - 1) g.tube([[X - xe, y - yf, zt], [X + xe, y - yf, zt], [X + xe, y + yf, zt], [X - xe, y + yf, zt], [X - xe, y - yf, zt]], rt, 'alu');
    else for (const s of [-1, 1]) g.tube([[X + s * 0.15, y - yf, zt], [X + s * xe, y - yf, zt], [X + s * xe, y + yf, zt], [X + s * 0.15, y + yf, zt]], rt, 'alu');
  }

  // The cans, row by row
  const ends = [];
  const caseOf = rrect(can.w, can.d, 0.022, 2), rim = rrect(can.w + 0.012, can.d + 0.012, 0.028, 2), cy = [-1, 1].map(s => s * bq);
  const rail = edge ? 0.05 : clamp(rowOff - can.w / 2 - 0.012, 0.012, 0.05);   // an inner rail, where the two rows stand close
  const up = (p, v) => p.map((q, i) => q + v[i]);
  for (const [k, y] of ys.entries()) {
    ends[k] = { neutral: [] };
    for (const Q of G) {
      const R = Object.assign({}, Q, { y }), N = G[Q.r + 1] ? Object.assign({}, G[Q.r + 1], { y }) : null, e = eDir(R), u = bDir(R), nuts = [];
      const box3 = (x, a, b, dx, da, db, m) => { const c = at(R, x, a, b); return edge ? g.box(c[0], c[1], c[2] - db / 2, dx, da, db, m) : g.box(c[0], c[1], c[2] - da / 2, dx, db, da, m); };
      // The two rails, angles with the lugs on their flat
      const sg = edge ? -R.side : R.side, len = 2 * (xe - 0.036);
      for (const s of [-1, 1]) {
        const w = s < 0 ? rail : 0.05, b0 = can.w / 2 + 0.006, b1 = b0 + w, t = 0.005, pg = [[b0, -t], [b1 - t, -t], [b1 - t, -0.05], [b1, -0.05], [b1, 0], [b0, 0]];
        g.ext(at(R, R.x - sg * len / 2, lugA, 0), [sg, 0, 0], len, s > 0 ? pg : pg.map(([a, b]) => [-a, b]).reverse(), 'galv', { u });
      }
      for (const sx of [-1, 1]) {
        for (let i = 0; i < half; i++) {
          const x = R.x + sx * cx(i);
          box3(x, can.h / 2, 0, can.d, can.h, can.w, 'tank').only2d = true;
          g.ext(at(R, x, 0, 0), e, can.h - 0.012, caseOf, 'paint', { u });
          g.ext(at(R, x, can.h - 0.014, 0), e, 0.014, rim, 'paint', { u });          // the cover and its welded seam
          box3(x, lugA + 0.0025, 0, 0.11, 0.005, can.w + 0.08, 'galv').only3d = true; // the lugs on its narrow ends
          for (const s of [-1, 1]) nuts.push(at(R, x, lugA + 0.005, s * (can.w / 2 + 0.026)));
          for (const b of cy) {
            g.cylAx(at(R, x, can.h, b), at(R, x, can.h + HB, b), 0.035, 'porc').only2d = true;
            porcelain(at(R, x, can.h, b), e);
            d.cylAx(at(R, x, can.h + HB - 0.004, b), at(R, x, stud + 0.02, b), 0.009, 'brass');
          }
          if (edge) placard(g, at(R, x, can.h + 0.001, 0), [0, R.side, 0], Math.min(0.1, can.d - 0.03), 0.07, 'np');
          else placard(g, at(R, x, lugA + 0.06, can.w / 2 + 0.001), [0, R.side, 0], Math.min(0.1, can.d - 0.03), 0.07, 'np');
          if (fuse === 'ext') {
            // Expulsion fuse: its tube bolted to the bus, the leader from its open end to the ejector spring on the bushing
            const f = bus(R, x, 'o'), t = node(R, x, 'o'), v = f.map((q, i) => q - t[i]), on = m => t.map((q, i) => q + v[i] * m), tip = up(on(0.3), e.map(q => q * 0.035));
            d.cylAx(f, on(0.42), 0.014, 'porcg');
            d.cylAx(up(f, v.map(q => q * 0.06)), on(0.86), 0.019, 'galv');
            d.tube([t, up(t, e.map(q => q * 0.045)), tip, on(0.42)], 0.0035, 'steelw');
          }
        }
        const xa = R.x + sx * cx(0), xb = R.x + sx * cx(half - 1);
        // Joined along the half row: flexible jumpers from stud to stud, and for external fuses the fuse bus
        const tie = q => {
          if (fuse === 'ext' && q === 'o') {
            const p0 = bus(R, R.x + sx * 0.1, q), p1 = bus(R, R.x + sx * (xe + 0.03), q), a = angle(0.05);
            g.tube([p0, p1], 0.015, 'alu').only2d = true;
            steel(g, sx > 0 ? p0 : p1, sx > 0 ? p1 : p0, R.side > 0 ? a.map(([m, h]) => [-m, h]).reverse() : a, [0, 0, 1], 'alu');
            // held a bushing's length off the rack by bus supports: on plates at the head of the posts, or on arms out from the frame
            const ab = edge ? stud + 0.17 : stud + 0.2, as = ab - 0.17, bb = edge ? sgn(R, q) * (bq + 0.1) : fo, bp = yf - rowOff;
            for (const x of [0.12, ...stands.filter(v => v > 0.2)]) {
              porcelain(at(R, R.x + sx * x, as, bb), e);
              if (edge) box3(R.x + sx * x, (lugA + as) / 2, bb, 0.05, as - lugA, 0.05, 'galv').only3d = true;
              else box3(R.x + sx * (x > 0.2 ? x : 0.09), as - 0.006, (bb + bp) / 2, x > 0.2 ? 0.08 : 0.19, 0.012, Math.abs(bb - bp) + 0.09, 'galv').only3d = true;
            }
          } else if (half > 1) {
            const pts = [];
            for (let i = 0; i < half; i++) { const t = node(R, R.x + sx * cx(i), q); if (i) pts.push(up(t, [-sx * cp / 2, 0, 0].map((m, c) => m + e[c] * 0.04))); pts.push(t); }
            g.tube([pts[0], pts[pts.length - 1]], 0.01, 'alu').only2d = true;
            d.tube(pts, rl * 0.8, 'alu');
          }
        };
        const string = fuse === 'fuseless', foot = !Q.r || G[Q.r - 1].j !== R.j, headEnd = !N || N.j !== R.j;
        if (!string || foot) tie('o');
        if (!string || (headEnd && Q.out === 'i') || (met(Q) && Q.out === 'i')) tie('i');
        if (string && !foot && (headEnd || met(Q)) && Q.out === 'o') tie('o');
        // On to the next group: across the rack at the frame's own voltage, or up the outside to the next tier
        const lead = (pts, r) => { const q = g.tube(pts, r, 'alu'); if (string) q.only3d = true; };
        if (N && N.j === R.j) for (let i = string ? 0 : half - 1; i < half; i++) {
          const x = R.x + sx * cx(i), r = string ? rl * 0.7 : rl, x2 = x + sx * cp * 0.45;
          if (N.T === R.T) {
            const a = node(R, x, 'i'), b = node(N, x, 'i');
            lead(edge ? [a, [x2, a[1], a[2]], [x2, b[1], b[2]], b] : [a, [x, y, a[2] + 0.06], b], r);
          } else {
            const a = bus(R, x, R.out), b = bus(N, x, 'o'), yo = y + N.side * yL;
            lead(R.out === 'i' ? edge ? [a, [x2, a[1], a[2]], [x2, b[1], a[2]], b] : [a, [x2, a[1], a[2] + 0.02], [x2, yo, a[2] + 0.04], [x2, yo, b[2] - 0.04], b]
              : edge ? [a, b] : [a, [x, yo, a[2] + 0.02], [x, yo, b[2] - 0.04], b], r);
          }
        }
        // The head of the stack: up to its line bus or hoop; then for a stack with another after it, down the gap to that one's foot
        if (headEnd) {
          const zt = topZ(R.j) + 0.08, a = bus(R, xb, R.out);
          g.tube([a, [xb, y + R.side * yf, zt]], rh, 'alu');
          if (N) {
            const xg = R.x + L / 2 + gs / 2 - sx * 0.12, zg = zt - (sx < 0 ? 0.2 : 0), xn = sx > 0 ? N.x + cx(0) : N.x - cx(half - 1), b = bus(N, xn, 'o');
            const yo = y + N.side * (edge ? Math.abs(b[1] - y) + 0.12 : yL), zo = edge ? b[2] - 0.08 : b[2];
            g.tube([[R.x + sx * xe, y, zt], ...(sx < 0 ? [[R.x - xe, y, zg]] : []), [xg, y, zg], [xg, yo, zo], [xn, yo, zo], b], rh, 'alu');
          }
        }
        if (!Q.r) ends[k].neutral.push({ sx, p: bus(R, xa, 'o'), side: R.side });
        if (Q === mid) ends[k].mid = Object.assign(ends[k].mid || { R }, { [sx]: bus(R, xa, R.out) });
        if (Q === tap) ends[k].tap = Object.assign(ends[k].tap || { R }, { [sx]: bus(R, xa, R.out) });
      }
      bolts(g, nuts, e, 0.012);
      // Each tier frame bonded to the point between its two groups, so the rack stands at a known voltage
      if (!R.second) { const t = node(R, R.x - cx(half - 1), 'i'), x = R.x - xe + 0.02, f = at(R, x, lugA, edge ? can.w / 2 + 0.03 : -can.w / 2 - 0.03); d.tube([f, [x, t[1], f[2] + (t[2] - f[2]) * 0.8], t], 0.006, 'cu'); }
    }
    if (mid) {
      /* H-bridge: the CT across the midpoints of the two strings of this phase, between the halves, on the
         frame or on the angle that crosses it; its signal comes down an insulating tube to a box on the base */
      const { R } = ends[k].mid, zs = !edge && (stub || mids.includes(0)) ? zRail : 0.08, hc = clamp(th - 0.58 - zs, 0.15, 0.3);
      const zf = R.z + zs, zk = zf + 0.14 + hc, zp = zk + 0.13, ye = y + yb;
      g.box(R.x, y, zf, 0.24, 0.2, 0.14, 'tank');                                                      // foot, with its secondary terminals
      g.ins(R.x, y, zf + 0.14, hc, 0.075, 0.045);
      g.cyl(R.x, y, zk, 0.13, 0.24, 'tank').only2d = true;
      d.rev([R.x, y, zk], [0, 0, 1], [[0, 0.06], [0.015, 0.11], [0.05, 0.13], [0.19, 0.13], [0.225, 0.11], [0.24, 0]], 'tank', 16);
      d.cylAx([R.x - 0.16, y, zp], [R.x + 0.16, y, zp], 0.022, 'brass');
      for (const sx of [-1, 1]) {
        const t = ends[k].mid[sx], x = R.x + sx * 0.25, zu = zp + (edge ? 0.16 : 0.08);
        d.box(R.x + sx * 0.185, y, zp - 0.006, 0.09, 0.05, 0.012, 'alu');
        g.tube([t, [x, t[1], t[2]], ...(edge ? [[x, t[1], zu]] : []), [x, y, zu], [R.x + sx * 0.205, y, zp + 0.008]], rl, 'alu');
      }
      d.tube([[R.x + 0.12, y + 0.05, zf + 0.07], [R.x + 0.16, ye, zf + 0.05], [R.x + 0.16, ye, 0.5]], 0.012, 'poly');
      d.box(R.x + 0.16, ye, 0.35, 0.16, 0.1, 0.18, 'cab');
    }
  }
  return { n, S, can, L, Lt, xs, xe, yf, yL, yp, yo, ys, pitch, Wt, edge, z0, hi, rp, rl, rt, rh, topZ, ends, mid };
}

export const BLADE = 0.07;    // a spider's blades, on edge
/* The winding of an air core reactor from z up, r its radius and h its height: aluminium wound in
   concentric packages between two spiders of arms blades, the first along +x, finished in m. */
export function airCoil(g, d, x, y, z, { r, h, packs, arms, rings, m = 'coil', wind = 0.028, duct = 0.026 }) {
  const blade = BLADE;
  const star = Array.from({ length: arms }, (_, i) => { const a = i * 2 * Math.PI / arms, c = Math.cos(a), s = Math.sin(a), R = r + 0.012, t = 0.006, b = a + Math.PI / arms, q = t / Math.sin(Math.PI / arms); return [[R * c + t * s, R * s - t * c], [R * c - t * s, R * s + t * c], [q * Math.cos(b), q * Math.sin(b)]]; }).flat();
  const outer = g.cyl(x, y, z, r, h, 'coil'); outer.bore = r - wind;
  if (m !== 'coil') { outer.only2d = true; d.cyl(x, y, z, r, h, m).bore = r - wind; }
  for (let i = 1; i < packs; i++) d.cyl(x, y, z, r - i * (wind + duct), h, m).bore = r - i * (wind + duct) - wind;
  for (const zs of [z - blade, z + h]) d.ext([x, y, zs], [0, 0, 1], blade, star, 'alu', { u: [1, 0, 0] });
  // Fibreglass sticks between the packages keep the cooling ducts open
  for (let i = 0; i < arms; i++) { const a = (i + 0.5) * 2 * Math.PI / arms, q = r - wind - duct / 2; d.box(x + q * Math.cos(a), y + q * Math.sin(a), z + 0.004, duct, 0.012, h - 0.002, 'sign', a); }
  // Corona rings round both ends at EHV, open at one point so they carry no induced current
  if (rings) for (const zs of [z - blade / 2, z + h + blade / 2]) d.tube(Array.from({ length: 21 }, (_, i) => { const a = Math.PI + 0.12 + i * (2 * Math.PI - 0.24) / 20; return [x + (r + 0.05) * Math.cos(a), y + (r + 0.05) * Math.sin(a), zs]; }), 0.03, 'alu');
}

/* A post type CT on an insulator hi high: its core and its head at the neutral's voltage, its secondary box
   on the column at earth. lead(side, height) joins on at each of its two terminals. */
export function postCT(g, d, x, y, hi, lead) {
  const rp = insR(hi), zcT = 0.6 + hi;
  pedestal(g, x, y, 0.6); g.ins(x, y, 0.6, hi, rp.r, rp.rc);
  g.cyl(x, y, zcT, 0.22, 0.45, 'tank').only2d = true;
  d.rev([x, y, zcT], [0, 0, 1], [[0, 0.1], [0, 0.17], [0.03, 0.17], [0.05, 0.2], [0.09, 0.22], [0.37, 0.22], [0.42, 0.19], [0.45, 0.1], [0.45, 0]], 'tank', 20);
  d.cylAx([x - 0.27, y, zcT + 0.26], [x + 0.27, y, zcT + 0.26], 0.03, 'brass');
  for (const sx of [-1, 1]) {
    d.box(x + sx * 0.3, y, zcT + 0.254, 0.1, 0.07, 0.012, 'alu');
    lead(sx, zcT);
  }
  d.box(x, y - 0.19, 0.3, 0.2, 0.14, 0.24, 'tank');
  d.cyl(x, y - 0.19, -0.1, 0.018, 0.4, 'steelw');
}

/* The bank's earthing switch, open: the neutral (at zN, on insulators hi high) on its jaw, an earthed blade on a
   hinge under it that swings up into the jaw. Its key frees the gate only once the bank is earthed.
   he: its insulator's own height. Gives back the height of its jaw. */
export function bankSwitch(g, d, ex, ey, zN, hi, he = clamp(hi * 0.6, 0.3, 0.9)) {
  const zh = Math.max(0.9, zN - 0.12 - he), zj = zh + he + 0.03, yh = ey + 0.3;
  pedestal(g, ex, ey, zh - 0.1, 'tube', 0.075);
  channel(g, ex, ey + 0.12, zh - 0.1, 0.1, 0.56, 0.1);
  g.ins(ex, ey, zh, he, 0.075, 0.042);
  g.tube([[ex, ey, zj], [ex, yh - 0.03, zj]], 0.016, 'alu');
  for (const s of [-1, 1]) d.box(ex + s * 0.022, yh, zj - 0.05, 0.01, 0.07, 0.09, 'cu');                    // jaw
  g.tube([[ex, yh, zh + 0.04], [ex, yh + zj - zh - 0.04, zh + 0.04]], 0.016, 'alu');                          // blade
  for (const s of [-1, 1]) d.box(ex + s * 0.035, yh, zh, 0.012, 0.08, 0.075, 'galv');
  d.cylAx([ex - 0.11, yh, zh + 0.04], [ex + 0.06, yh, zh + 0.04], 0.016, 'galv');                            // hinge shaft and its crank
  d.box(ex - 0.11, yh - 0.05, zh + 0.03, 0.014, 0.12, 0.022, 'galv');
  const zb = Math.max(0.35, zh - 0.62);
  g.box(ex - 0.2, ey, zb, 0.22, 0.26, 0.4, 'cab');                                                           // mechanism
  d.box(ex - 0.08, ey, zb + 0.1, 0.06, 0.16, 0.2, 'galv');
  d.box(ex - 0.32, ey, zb + 0.22, 0.02, 0.09, 0.09, 'brass');                                                // key interlock
  d.cylAx([ex - 0.11, ey + 0.1, zb + 0.4], [ex - 0.11, yh - 0.09, zh + 0.04], 0.013, 'galv');
  d.tube([[ex + 0.05, yh, zh + 0.03], [ex + 0.1, yh - 0.1, zh - 0.12], [ex + 0.09, ey + 0.03, zh - 0.2]], 0.009, 'cu');   // braid to the earthed column
  return zj;
}

/* A bank's fence from x fx0 to fx1 and y fy either side: posts and a top rail, and a double gate gw wide
   on the -x side with its key interlock and signs. */
export function bankFence(g, d, fx0, fx1, fy, gw) {
  const fh = 2.4;
  const sides = [[[fx0, -fy], [fx1, -fy]], [[fx1, -fy], [fx1, fy]], [[fx1, fy], [fx0, fy]], [[fx0, fy], [fx0, gw / 2]], [[fx0, -gw / 2], [fx0, -fy]]];
  for (const [i, [a, b]] of sides.entries()) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.1) continue;
    const k = Math.max(1, Math.round(len / 2.5));
    for (let i = 0; i <= k; i++) g.cyl(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k, 0, 0.04, fh, 'steel');
    g.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.05, Math.abs(b[0] - a[0]) || 0.03, Math.abs(b[1] - a[1]) || 0.03, fh - 0.1, 'fence');
    d.cylAx([...a, fh - 0.05], [...b, fh - 0.05], 0.022, 'galv');
    // A danger sign on each side a person can come up to, on the panel next to its middle
    const nx = [0, 1, 0, 0, 0][i], ny = [-1, 0, 1, 0, 0][i], f = (Math.floor(k / 2) + 0.5) / k;
    if (nx || ny) placard(g, [a[0] + (b[0] - a[0]) * f + nx * 0.02, a[1] + (b[1] - a[1]) * f + ny * 0.02, 1.6], [nx, ny, 0], 0.45, 0.3, 'hv', { back: 'sign' });
  }
  for (const s of [-1, 1]) {
    riser(g, fx0, s * (gw / 2 + 0.05), 0.3, 0, s);   // the gate posts earthed
    const x = fx0 - 0.02, y = s * gw / 4, w = gw / 2 - 0.08;
    g.box(x, y, 0.1, 0.05, w, fh - 0.2, 'gate').only2d = true;
    d.box(x, y, 0.1, 0.018, w, fh - 0.2, 'fence');
    for (const z of [0.1, fh / 2, fh - 0.15]) d.box(x, y, z, 0.06, w, 0.05, 'gate');
    for (const side of [-1, 1]) d.box(x, y + side * (w / 2 - 0.022), 0.1, 0.06, 0.044, fh - 0.2, 'gate');
    d.cylAx([x, y + s * w / 2, 0.15], [x, y - s * w / 2, fh - 0.15], 0.019, 'gate');
    for (const h of [0.32, fh - 0.45]) d.cyl(x, s * (gw / 2 - 0.03), h, 0.044, 0.12, 'steelw');
  }
  // The gate's lock: a key interlock lock that takes the key the earthing switch frees
  d.box(fx0 - 0.06, 0, 1.16, 0.036, 0.27, 0.09, 'steelw');
  d.box(fx0 - 0.085, -0.09, 1.07, 0.04, 0.09, 0.12, 'brass');
  // The bank's name and number on the leaf beside the lock (Transpower TP.OG 41.10: at the enclosure's entrance)
  placard(g, [fx0 - 0.043, -gw / 4, 1.36], [-1, 0, 0], Math.min(0.6, gw / 2 - 0.25), 0.2, 'label', { back: 'sign' });
  // On the gate's brace: danger, and the stored charge notice (wait, then earth)
  placard(g, [fx0 - 0.043, gw / 4, 1.36], [-1, 0, 0], 0.3, 0.2, 'hv', { back: 'sign' });
  placard(g, [fx0 - 0.043, gw / 4, 1.0], [-1, 0, 0], 0.3, 0.2, 'cap', { back: 'sign' });
}

def({
  type: 'capbank', name: 'Capacitor bank', short: 'Capacitor bank', group: 'tx', desig: 'C1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [{ k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 400, step: 1, def: () => 20 },
    { k: 'kv', label: 'Voltage', unit: 'kV', min: 1, max: 800, step: 1, def: c => c.kv || 33, tip: 'Sets the series groups, the insulators and the entry reactors.' },
    { k: 'conn', label: 'Connection', opts: [['dstar', 'Double star'], ['hbridge', 'H-bridge'], ['estar', 'Earthed star']], def: () => 'dstar', tipOpts: { dstar: 'an unbalance CT between the two neutrals.', hbridge: 'a CT across the midpoints of each phase\'s two strings.', estar: 'usual above 34.5 kV on an earthed system.' } },
    { k: 'mount', label: 'Units mounted', opts: [['upright', 'Upright'], ['edge', 'On edge']], def: () => 'upright', tipOpts: { edge: 'lower tiers and a wider rack, usual in tall stacks.' } },
    { k: 'L', label: 'Rack length', unit: 'm', min: 1.2, max: 30, step: 0.1, def: (c, P) => rackLength(capPlan(P)), tip: 'Of one stack.' },
    { k: 'rw', label: 'Rack width (each phase)', unit: 'm', min: 0.5, max: 3, step: 0.05, def: (c, P) => rackWidth(P, capPlan(P)), tip: 'Two rows of cans back to back.' },
    { k: 'fuse', label: 'Unit protection', opts: [['fuseless', 'Fuseless strings'], ['int', 'Internally fused'], ['ext', 'External fuses']], def: (c, P) => P.kv <= 35 ? 'ext' : 'fuseless', tipOpts: {
      fuseless: 'watched by the unbalance CT, usual above 35 kV.',
      int: 'a fuse on each element inside the can, at any voltage.',
      ext: 'an expulsion fuse on each can, usual up to 35 kV.' } },
    { k: 'tiers', label: 'Tiers', min: 1, max: 12, step: 1, def: (c, P) => capPlan(P).tiers, tip: 'Two series groups to a tier, on cans of up to 13.8 kV.' },
    { k: 'stacks', label: 'Stacks per phase', min: 1, max: 6, step: 1, def: (c, P) => stacksOf(P.tiers), tip: 'Each holds up to five tiers by default.' },
    { k: 'baseH', label: 'Base insulators', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => clamp(classOf(P.kv).ins, 0.45, 2.2), tip: 'Under the racks. The last of several stacks in series stands at most of the phase voltage.' },
    { k: 'pitch', label: 'Phase spacing', unit: 'm', min: 0.8, max: 12, step: 0.05, def: (c, P) => { const k = classOf(P.kv); return r2(P.rw + clearanceN(k.Um, k.LI, k.SI).pp / 1000 + 0.1 + (P.fuse === 'ext' ? P.mount === 'edge' ? 0.4 : 0.25 : 0)); }, tip: 'Between rack centres. Keeps N between the racks by default.' },
    { k: 'fenceM', label: 'Fence clearance', unit: 'm', min: 0.5, max: 6, step: 0.1, def: (c, P) => r2(Math.max(1.5, classOf(P.kv).ins + 0.8)), tip: 'From the racks.' }],
  build(P) {
    const g = new Geo(), d = new Detail(g), cl = classOf(P.kv), plan = capPlan(P), I = amps(P), term = { hv: [] };
    const rw = P.rw, { S, can, L, Lt, xs, xe, yL, ys, pitch, Wt, edge, z0, hi, rl, rh, topZ, ends } = capRacks(g, d, P, plan);

    /* Damping reactors (air core), one per phase: aluminium windings in resin, in concentric packages with
       cooling ducts between, held between two spiders of blades on edge; the line in at the hub on top,
       out from an arm at the foot to the line bus. They grow with the bank's current and take more
       packages. Each column stands and is earthed on its own: a closed loop of steel would heat. */
    const rr = r2(clamp(0.38 + I / 5000, 0.4, 0.75)), hr = r2(clamp(0.45 + I / 4000, 0.5, 0.9));
    const xr = Lt / 2 + 0.85 + rr, ri = insR(cl.ins), rpo = rr * 0.72, zr = 1.8 + cl.ins;
    const np = cl.kv >= 220 && rpo > ri.r * 1.75 ? 6 : 4;   // columns: six where their sheds clear each other
    const packs = I < 250 ? 2 : I < 700 ? 3 : 4, arms = 2 * np, blade = BLADE;
    for (const [k, y] of ys.entries()) {
      pad(g, xr, y, 2 * rpo + 0.5, 0.2);
      const seats = [], feet = [];
      for (let i = 0; i < np; i++) {
        const a = (i + 0.5) * 2 * Math.PI / np, px = xr + rpo * Math.cos(a), py = y + rpo * Math.sin(a);
        g.box(px, py, 0.2, 0.2, 0.2, 0.02, 'steel');
        g.cyl(px, py, 0.22, 0.065, 1.55 - blade, 'steel', 0.055);
        g.box(px, py, 1.77 - blade, 0.18, 0.18, 0.03, 'steel');
        g.ins(px, py, 1.8 - blade, cl.ins, ri.r * 0.75, ri.rc * 0.75);
        for (const s of [-1, 1]) { feet.push([px + s * 0.078, py + s * 0.078, 0.22]); seats.push([px + s * 0.066, py - s * 0.066, 1.8 - blade]); }
        riser(g, px + Math.sign(Math.cos(a)) * 0.07, py, 0.45, Math.sign(Math.cos(a)), 0);
      }
      bolts(g, feet, [0, 0, 1], 0.018); bolts(g, seats);
      airCoil(g, d, xr, y, zr, { r: rr, h: hr, packs, arms, rings: cl.kv >= 220 });
      g.cyl(xr, y, zr + hr, 0.1, 0.12, 'alu').only2d = true;
      d.cyl(xr, y, zr + hr, 0.045, 0.1, 'alu');
      bolts(g, palm(g, [xr - 0.07, y, zr + hr + 0.11], [1, 0, 0], [0, 0, 1], 0.14, 0.1, 0.02), [0, 0, 1], 0.011);
      const xp = xr - rr - 0.01, zp = zr - blade / 2;
      bolts(g, palm(g, [xp, y, zp], [-1, 0, 0], [0, 0, 1], 0.14, 0.1, 0.012), [0, 0, 1], 0.011);
      term.hv.push([xr, y, zr + hr + 0.12]);
      // From the reactor's foot up to the line bus on the last stack
      const zt = topZ(S - 1) + 0.08, x0 = xs[S - 1] + xe, zq = zr + hr;
      wire(g, d, [[x0, y, zt], ...(zt > zq + 0.3 ? [[xr - rr - 0.35, y, zt - 0.12], [xr - rr - 0.22, y, zq]] : [[(x0 + xp) / 2 - 0.1, y, (zt + zp) / 2 + 0.05]]), [xp - 0.09, y, zp + 0.012]], Math.max(0.014, rh));
    }

    /* The neutral, on a bus under the racks, clear of their frames: the two stars joined through the
       unbalance CT, both legs of an H-bridge on one bus, or one star earthed through its CT. It is carried
       on post insulators between the phases where they are far apart. */
    const xn = xs[0], zN = z0 - 0.3, hb = P.conn === 'hbridge', one = P.conn !== 'dstar', yc = -(pitch + rw / 2 + 1.0);
    const xBus = sx => hb ? xn - L / 2 - 0.2 : xn + (one ? -1 : sx) * 0.25;
    const m = P.fenceM, ex = -Lt / 2 - Math.min(1.2, m + 0.2), ey = -Wt / 2 - (hb ? Math.min(0.4, m - 0.4) : 0.4);
    let yTop = -Infinity;
    for (const [k, y] of ys.entries()) for (const e of ends[k].neutral) {
      const yo = edge ? e.p[1] : y + e.side * yL;
      yTop = Math.max(yTop, yo);
      wire(g, d, [e.p, ...(edge ? [] : [[e.p[0], yo, e.p[2] - 0.03]]), [e.p[0], yo, zN], [xBus(e.sx), yo, zN]], rl);
    }
    if (pitch > 3) for (const y of [-pitch / 2, pitch / 2]) {
      const hp = clamp(zN - 0.55, 0.25, 0.6), rpn = insR(0.45), at2 = one ? [xBus(-1)] : [xBus(-1), xBus(1)], x0 = (at2[0] + at2[at2.length - 1]) / 2, zb = zN - 0.02 - hp;
      pad(g, x0, y, 0.5, 0.2); g.cyl(x0, y, 0.2, 0.06, zb - 0.28, 'steel');
      g.box(x0, y, zb - 0.08, at2.length > 1 ? 0.68 : 0.2, 0.16, 0.08, 'steel');
      for (const x of at2) g.ins(x, y, zb, hp, rpn.r * 0.8, rpn.rc * 0.8);
    }
    if (hb) g.tube([[xBus(1), yTop, zN], [xBus(1), ey, zN]], 0.02, 'alu');
    else {
      postCT(g, d, xn, yc, hi, (sx, zcT) => {
        if (!one || sx < 0) g.tube([[xBus(sx), yTop, zN], [xBus(sx), yc + 0.12, zN], [xn + sx * 0.31, yc, zcT + 0.275]], 0.02, 'alu');
        else g.tube([[xn + 0.31, yc, zcT + 0.275], [xn + 0.36, yc, zcT + 0.1], [xn + 0.36, yc, 0.25], [xn + 0.36, yc, -0.3]], 0.014, 'cu');
      });
    }

    // Earthing switch between the racks and the gate
    const zj = bankSwitch(g, d, ex, ey, zN, hi);
    g.tube([[ex, ey, zj], [ex + 0.18, ey, (zj + zN) / 2 + 0.06], [xBus(-1), ey, zN]], 0.016, 'alu');

    // Fence with posts and a top rail, and a double gate on the -x side
    const fx0 = -Lt / 2 - m - 0.6, fx1 = xr + rr + m * 0.8 - 0.45, fy = Wt / 2 + m + (hb ? 0 : 1.3), gw = Math.min(2 * fy - 1, 3.0);
    bankFence(g, d, fx0, fx1, fy, gw);
    return { prims: g.p, term, foot: { x: Math.max(-fx0, fx1), y: fy }, gate: { x: fx0, w: gw }, plan: { series: plan.ns, parallel: plan.np, cans: 3 * plan.ns * plan.np, kvar: Math.round(can.kvar), stacks: S } };
  },
});
