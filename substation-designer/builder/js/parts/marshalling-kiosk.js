/* Marshalling kiosk (kiosk): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other buildings is in buildings.js.

   A bay marshalling kiosk the way utilities buy it. The practice and the figures are from
   POWERGRID's and TSGENCO's kiosk specifications as BHEL issued them (TB-409-510-016 and
   TB-4-387-510-050A, the second with an approved outline drawing: 850 x 600 x 1500 mm, 200 + 77
   terminals, 160 kg), EirGrid OFS-SSS-402 and Rittal's CS Outdoor Basic enclosures.
     - A folded and welded cabinet, IP55 (EirGrid IP54): stainless steel 1.6 mm, galvanised or
       painted steel 3 mm, aluminium 2 mm. It stands on a galvanised channel frame, bolted to a
       concrete plinth over its cable pit; the cables come up from the trench behind it (local +y).
     - Doors at the front (local -y), and at the back too for front and rear access. A wide kiosk
       is sections no wider than 1.6 m, so no leaf is over 0.8 m of a pair (EirGrid's indoor
       cabinets) or 0.9 m on its own (BHEL, a kiosk 850 mm wide). Hinges about 0.42 m apart (four
       on BHEL's 1.25 m door) keep the pressure on the gasket even. The opening leaf has a swing
       handle, three-point lock and padlock, about 1.1 m above ground; a small box takes a
       quarter-turn lock.
     - A rain canopy clear of the roof, folded down as a drip edge: it falls to the rear
       (POWERGRID), or from a ridge to both sides over two rows of doors (BHEL drawing). Its fall,
       1 in 14 or 1 in 10, is judged. Lifting eyes on a cabinet that needs a crane.
     - Louvres with mesh, low on the doors and high on the sides, for the heater to work against
       condensation; a weatherproof IEC 60309 socket box, 230 V and 32 A three-phase (EirGrid);
       two earth pads, one at each end of the frame, two bolts each (BHEL).

   Inside, drawn when its doors are open:
     - the gland plate, 150 mm over the foot of the base frame and split in two, and 250 mm of
       room from there to the lowest terminal (both BHEL);
     - vertical rows of terminals 165 mm apart: 72 mm of terminal, a 40 mm wiring duct and 25 mm
       clear on each side of it (EirGrid; BHEL draws 150 mm). A test-disconnect terminal such as
       URTK/S is 8.2 mm thick, so height sets the ways in a row and width the rows. All are
       drawn, the 20 % spare that BHEL and EirGrid ask for with them. With rear doors a second lot of rows faces the back;
     - over them in the first section the supplies: change-over, sockets and circuit breakers;
     - in a section 0.8 m deep and 0.75 m wide or more, a 19 inch swing frame in front of the
       terminals with the bay control unit (EirGrid's indoor cabinets: 600 mm deep as standard,
       800 mm with a swing frame). */

import { Detail, bolt, bolts, placard } from './detail.js';
import { def, Geo, riser } from './common.js';
import { place, cross } from '../geo.js';
import { plate, rrect, strip } from './shapes.js';
import { swing } from './buildings.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), UP = [0, 0, 1];

// Sheet: what it looks like, its thickness (m) and its density
export const KSHEET = { ss: { m: 'inox', t: 0.0016, rho: 7900 }, gs: { m: 'galv', t: 0.003, rho: 7850 }, ps: { m: 'paint', t: 0.003, rho: 7850 }, al: { m: 'paint', t: 0.002, rho: 2700 } };
const WAY = 0.0082, ROW = 0.165, TBW = 0.072, TBH = 0.059, U19 = 0.04445;

/* What its size sets: sections and leaves, the heights inside, how many rows of terminals and ways
   each face of each section takes, and its mass (sheet, one mounting plate a section and 30 g a
   way, which gives the 160 kg of BHEL's drawing) */
export function kioskFit(P) {
  const { L, W, H } = P, pz = P.base || 0.6, both = P.access === 'both', S = KSHEET[P.sheet] || KSHEET.ss;
  const nS = Math.max(1, Math.ceil((L - 0.02) / 1.6)), sw = L / nS, nl = sw >= 0.9 ? 2 : 1, wi = sw - 0.06;
  const zg = pz + 0.05, top = Math.min(pz + H - 0.07, Math.max(2.15, zg + 0.9));   // the gland plate; the highest anybody reaches from the ground
  const zb = zg + Math.min(0.25, (top - zg) * 0.35), room = top - zb;
  const sup = room >= 0.9 ? 0.27 : 0, mcb = room >= 0.55 ? 0.14 : 0;              // the supplies' panel and the row of breakers
  const rows = Math.max(1, Math.floor((wi - 0.05) / ROW)), swing19 = W >= 0.8 - 1e-9 && sw >= 0.75 && top - zg >= 1;
  const faces = both ? [-1, 1] : [-1], dp = Math.min(0.5, both ? W / 2 - 0.012 : W - 0.06);   // from the door in to the mounting plate
  const waysTo = z => Math.max(0, Math.floor((z - zb - 0.01) / WAY));
  const face = (i, fy) => { const first = i === 0, zt = top - (first ? sup + (fy < 0 ? mcb : 0) : 0); return { zt, n: waysTo(zt) }; };
  let ways = 0;
  for (let i = 0; i < nS; i++) for (const fy of faces) ways += rows * face(i, fy).n;
  const mass = 2 * (L * W + L * H + W * H) * S.t * S.rho + nS * wi * (top - zg) * 0.003 * 7850 + ways * 0.03;
  return { nS, sw, nl, wi, zg, zb, top, sup, mcb, rows, swing19, faces, dp, face, ways, mass, S };
}
export const kioskMass = P => Math.round(kioskFit(P).mass / 5) * 5;

// Electrical hazard, ISO 7010 W012: a yellow triangle with a lightning flash. It has no words.
function flash(g, c, n, s) {
  const u = [-n[1], n[0], 0], h = s * 0.866, tri = k => [[-s / 2 * k, -h / 3 * k], [s / 2 * k, -h / 3 * k], [0, h * 2 / 3 * k]], on = c.map((x, i) => x + n[i] * 0.002);
  plate(g, c, n, tri(1), 0.002, 'warn', { u });
  plate(g, on, n, { pg: tri(0.97), holes: [tri(0.8)] }, 0.0008, 'rubber', { u });
  plate(g, on, n, [[-0.02, -0.17], [0.075, 0.05], [0, 0.03], [0.05, 0.27], [-0.02, 0.27], [-0.085, -0.03], [-0.01, -0.01], [-0.045, -0.13]].map(p => p.map(v => v * s)), 0.0008, 'rubber', { u });
}
/* A bank of louvres on a face: blades pressed out over a dark mesh, in a frame. c the middle of
   the bank on the face, n the way it looks */
function louvre(g, c, n, w, h, m) {
  const a = cross(n, UP), k = Math.max(3, Math.round(h / 0.028)), p = h / k, pg = [[-0.002, 0]], d = new Detail(g);
  for (let i = 0; i < k; i++) pg.push([0, (i + 0.42) * p], [0.011, (i + 0.1) * p], [0.011, (i + 0.1) * p + 0.0025], [0, (i + 0.95) * p]);
  pg.push([-0.002, h]);
  g.ext([c[0] - a[0] * w / 2, c[1] - a[1] * w / 2, c[2] - h / 2], a, w, pg, m, { u: n });
  d.box(c[0] + n[0] * 0.0008, c[1] + n[1] * 0.0008, c[2] - h / 2, n[0] ? 0.0016 : w, n[0] ? w : 0.0016, h, 'rubber');
  plate(g, c, n, { pg: rrect(w + 0.022, h + 0.022, 0.004), holes: [rrect(w, h)] }, 0.012, m);
}
// A row of like modules on a rail, each a pitch p of it, h out from the back: an outline along [out, along]
function modules(n, p, h) {
  const pg = [[0, 0]];
  for (let i = 0; i < n; i++) pg.push([h, i * p + p * 0.08], [h - Math.min(0.006, h * 0.1), (i + 1) * p]);
  pg.push([0, n * p]);
  return pg;
}

def({
  type: 'kiosk', name: 'Marshalling kiosk', short: 'Kiosk', group: 'site', desig: 'K1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'W', z: { k: 'H', base: P => P.base || 0.6 }, rot: true },
  params: [{ k: 'L', label: 'Width', unit: 'm', min: 0.4, max: 6, step: 0.05, def: () => 1.2, tip: 'Sets the rows of terminals, one each 165 mm: 0.85 m takes 4, 1.2 m takes 6. A kiosk wider than 1.6 m is built as sections side by side, each with its own doors.' },
    { k: 'W', label: 'Depth', unit: 'm', min: 0.3, max: 3, step: 0.05, def: () => 0.6, tip: 'About 0.6 m for terminals. From 0.8 m the first section also takes a 19 inch swing frame with the bay control unit.' },
    { k: 'H', label: 'Height', unit: 'm', min: 0.5, max: 3.5, step: 0.05, def: () => 1.5, tip: 'Height of the cabinet itself, under its rain canopy. It sets the terminals in a row, one each 8.2 mm. On a 0.6 m plinth a 1.5 m cabinet keeps its switches, fuses and terminals 0.9 to 2 m above ground.' },
    { k: 'base', label: 'Plinth height', unit: 'm', min: 0.1, max: 1.2, step: 0.05, def: () => 0.6, tip: 'Ground to the base of the cabinet, its base frame included: at least 600 mm, clear of splash and flood water at the gland plate (TransGrid).' },
    { k: 'access', label: 'Doors', opts: [['front', 'Front only'], ['both', 'Front and rear']], def: () => 'front', tip: 'Front only where the kiosk backs onto the cable trench or space is tight. Front and rear where the terminal rails are worked from both sides (EirGrid bay kiosks): twice the terminals in the same width, under a ridged canopy.' },
    { k: 'sheet', label: 'Cabinet', opts: [['ss', 'Stainless steel'], ['gs', 'Galvanised steel'], ['ps', 'Painted steel'], ['al', 'Aluminium, powder coated']], def: () => 'ss', tip: 'Stainless steel 1.6 mm (POWERGRID), galvanised or painted steel 3 mm (EirGrid, TSGENCO), aluminium 2 mm (Rittal). It sets the finish and the mass on the rating plate.' },
    { k: 'open', label: 'Doors shown', opts: [['no', 'Closed'], ['yes', 'Open']], def: () => 'no', tip: 'Open shows the inside in 3D: terminals, wiring ducts, supplies, heater and cable glands. The drawings stay the same.' }],
  build(P) {
    const g = new Geo(), d = new Detail(g), L = P.L, W = P.W, H = P.H, pz = P.base || 0.6, F = kioskFit(P), { nS, sw, nl, S } = F, m = S.m, open = P.open === 'yes', both = P.access === 'both';
    const fb = Math.min(0.1, pz * 0.5), zc = pz - fb;   // the base frame's height, the plinth's top
    // Plinth over the cable pit, and the slot through it under the gland plate
    g.box(0, 0, 0, L + 0.3, W + 0.3, zc, 'conc');
    g.box(0, Math.max(0, W / 2 - 0.15), zc - 0.01, Math.max(0.15, Math.min(0.6, L - 0.2)), Math.min(0.2, W - 0.1), 0.02, 'trench');
    // Base frame: galvanised channels round the foot of the cabinet, bolted down at its corners
    const cw = Math.min(0.05, L / 8, W / 8), hf = Math.min(fb, 0.06), cleat = [[0, 0], [0.06, 0], [0.06, 0.006], [0.006, 0.006], [0.006, hf], [0, hf]];
    for (const s of [-1, 1]) {
      g.box(0, s * (W / 2 - cw / 2), zc, L, cw, fb, 'galv').noPlan = 1;
      g.box(s * (L / 2 - cw / 2), 0, zc, cw, W - 2 * cw, fb, 'galv').noPlan = 1;
      for (const t of [-1, 1]) {
        const y = t * Math.max(0.04, W / 2 - 0.07);
        g.ext([s * L / 2, y + s * 0.04, zc], [0, -s, 0], 0.08, cleat, 'galv', { u: [s, 0, 0] });   // angle cleat
        bolts(g, [[s * (L / 2 + 0.035), y, zc + 0.006]], UP, 0.0095);                      // M12 anchor (14 mm holes)
        if (hf > 0.035) bolt(g, [s * (L / 2 + 0.006), y, zc + hf * 0.62], [s, 0, 0], 0.008);
      }
      // Earth: a strap from the grid up the plinth, over its edge to a pad on the base frame, one at each end
      const ye = Math.min(W * 0.25, Math.max(0.04, W / 2 - 0.07) - 0.065), zs = zc + fb * 0.5;
      riser(g, s * (L / 2 + 0.154), ye, zc, s);
      d.box(s * (L / 2 + 0.077), ye, zc, 0.154, 0.04, 0.006, 'cu');
      d.box(s * (L / 2 + 0.003), ye, zc, 0.006, 0.04, fb * 0.8, 'cu');
      bolts(g, [-1, 1].map(e => [s * (L / 2 + 0.006), ye, zs + e * Math.min(0.018, fb * 0.2) + fb * 0.05]), [s, 0, 0], Math.min(0.0095, fb * 0.12));
    }

    // The cabinet: a folded box in the drawings and with its doors shut, its sheets with them open
    g.box(0, 0, pz, L, W, H, 'cab').only2d = true;
    if (!open) g.ext([0, 0, pz], UP, H, rrect(L, W, 0.008), m, { u: [1, 0, 0] });

    /* Rain canopy: a folded sheet clear of the roof, overhanging 60 mm at the front, 40 mm at the
       sides, 30 mm at the back. zk(y) its height at a depth y */
    const oF = 0.06, oS = 0.04, oB = 0.03, yf = -W / 2 - oF, yr = W / 2 + oB, zr = pz + H + 0.015, rise = both ? Math.min(0.1, (W / 2 + oF) * 0.1) : Math.min(0.12, (yr - yf) / 14);
    const zk = y => both ? zr + rise * (1 - Math.abs(y) / -yf) : zr + rise * (yr - y) / (yr - yf), zf = zk(yf), zb = zk(yr), xo = L / 2 + oS;
    const run = [[yf, zf - 0.05], [yf, zf], ...(both ? [[0, zr + rise]] : []), [yr, zb], [yr, zb - 0.03]];
    g.ext([-xo, 0, 0], [1, 0, 0], 2 * xo, strip(run, 0.003), m, { u: [0, 1, 0] });
    for (const s of [-1, 1]) {
      g.ext([s * xo - 0.0015, 0, 0], [1, 0, 0], 0.003, [...run.slice(0, 1), run[run.length - 1], ...run.slice(1, -1).reverse()], m, { u: [0, 1, 0] });
      const e = g.tube(run.slice(1, -1).map(p => [s * xo, ...p]), 0.003, 'cab'); e.only2d = true; e.noPlan = 1;
      const b = g.tube([[s * xo, ...run[0]], [s * xo, ...run[run.length - 1]]], 0.002, 'cab'); b.only2d = true; b.noPlan = 1;
    }
    for (const [y, z, h] of [[yf + 0.002, zf, 0.05], [yr - 0.002, zb, 0.03]]) Object.assign(g.box(0, y, z - h, 2 * xo, 0.004, h, 'cab'), { only2d: true, noPlan: 1 });
    for (const f of L > 1.7 ? [-1, 0, 1] : [-1, 1]) for (const t of [-1, 1]) { const y = t * (W / 2 - 0.05); d.box(f * (L / 2 - 0.06), y, pz + H, 0.04, 0.03, zk(y) - pz - H, 'steelw'); }
    if (H >= 0.8) for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const x = s * (L / 2 - 0.13), y = t * (W / 2 - 0.09), z = zk(y);
      d.cyl(x, y, z - 0.002, 0.013, 0.007, 'rubber');                                      // sealing washer
      d.cyl(x, y, pz + H, 0.0055, z - pz - H + 0.014, 'galv');
      d.ringAx([x, y, z + 0.03], [0, 1, 0], 0.016, 0.0048, 'galv', [6, 14]);               // lifting eye, screwed into the roof frame
    }

    // Doors, in sections no wider than 1.6 m
    const mg = 0.02, gap = 0.01, dz0 = pz + Math.min(0.05, H * 0.06), dz1 = pz + H - Math.min(0.05, H * 0.06), dh = dz1 - dz0, lw = (sw - 2 * mg - (nl - 1) * gap) / nl, zm = (dz0 + dz1) / 2;
    const swung = (nS > 1 ? 84 : 110) * Math.PI / 180;   // open on its stay (Rittal 110 degrees); side by side they stop square
    for (const fy of F.faces) {
      const yo = v => fy * (W / 2 + v), n = [0, fy, 0];   // a depth out from this face
      for (let i = 0; i < nS; i++) {
        const a = -L / 2 + i * sw, b = a + sw;
        if (i) d.box(a, yo(0.008), pz, 0.03, 0.016, H, m);   // the fixed post between sections
        for (let j = 0; j < nl; j++) {
          const x0 = a + mg + j * (lw + gap), x1 = x0 + lw, u = (x0 + x1) / 2, side = j === 0 ? 1 : -1, last = j === nl - 1;
          Object.assign(g.box(u, yo(0.01), dz0, lw, 0.02, dh, 'door'), { only2d: true, noPlan: 1 });
          // The leaf as it shuts, then turned about its hinges
          const q = new Geo(), e = new Detail(q), xh = side > 0 ? x0 - 0.004 : x1 + 0.004, yh = yo(0.024);
          plate(q, [u, yo(0), zm], n, { pg: rrect(lw - 0.004, dh - 0.004, 0.004), holes: [rrect(lw - 0.06, dh - 0.06)] }, 0.005, 'rubber');   // gasket all round
          plate(q, [u, yo(0.005), zm], n, rrect(lw, dh, 0.005), 0.015, m);
          // Lift-off hinges on the outer edge of each leaf (a single leaf hangs on its left)
          const hl = Math.min(0.08, dh * 0.12), nh = Math.max(2, Math.round(dh / 0.42) + 1), pin = [];
          for (let k = 0; k <= 9; k++) { const t = 0.35 + k * (2 * Math.PI - 0.7) / 9; pin.push([0.009 * Math.cos(t), 0.009 * Math.sin(t)]); }
          for (let k = 0; k < nh; k++) q.ext([xh, yh, dz0 + dh * (0.08 + 0.84 * k / (nh - 1)) - hl / 2], UP, hl, side * fy < 0 ? [...pin, [0.036, -0.004], [0.036, 0.001]].map(p => [p[0], p[1]]) : [...pin, [0.036, -0.001], [0.036, 0.004]], 'galv', { u: [side, 0, 0] });
          if (dh >= 0.8 && lw >= 0.3) louvre(q, [u, yo(0.02), dz0 + 0.07 + Math.min(0.2, dh * 0.14) / 2], n, lw * 0.62, Math.min(0.2, dh * 0.14), m);   // inlet, low on the leaf
          // The opening leaf (the second of a pair, or a single leaf) carries the lock
          if (last) {
            const ux = nl === 2 ? x0 + 0.055 : x1 - 0.055;
            if (dh >= 0.6 && lw >= 0.25) {
              const zh = clamp(1.1, dz0 + 0.16, dz1 - 0.16);
              Object.assign(g.box(ux, yo(0.024), zh - 0.095, 0.046, 0.008, 0.19, 'steelw'), { only2d: true, noPlan: 1 });
              plate(q, [ux, yo(0.02), zh], n, rrect(0.044, 0.2, 0.02), 0.009, 'steelw');            // the handle's dished housing
              plate(q, [ux, yo(0.029), zh - 0.018], n, rrect(0.024, 0.13, 0.011), 0.011, 'alu');    // swing handle, folded down
              e.cylAx([ux, yo(0.028), zh + 0.068], [ux, yo(0.036), zh + 0.068], 0.0095, 'brass');   // lock cylinder
              e.box(ux, yo(0.036), zh - 0.099, 0.004, 0.016, 0.018, 'galv');                         // hasp, and its padlock (7 mm shackle at most, EirGrid)
              if (!open) { e.ringAx([ux, yo(0.038), zh - 0.106], [0, 1, 0], 0.011, 0.0028, 'steel', [5, 12]); e.box(ux, yo(0.038), zh - 0.142, 0.034, 0.013, 0.03, 'brass'); }
              if (open) {   // three-point lock: rods to the head and the foot of the leaf
                e.box(ux, yo(-0.012), zh - 0.05, 0.034, 0.024, 0.14, 'steelw');
                for (const [zA, zB] of [[zh + 0.09, dz1 - 0.04], [dz0 + 0.04, zh - 0.05]]) e.cylAx([ux, yo(-0.013), zA], [ux, yo(-0.013), zB], 0.005, 'galv');
              }
            } else {
              const zh = dz0 + dh * 0.5;
              e.cylAx([ux, yo(0.02), zh], [ux, yo(0.03), zh], 0.012, 'steelw');              // quarter-turn lock
              e.box(ux, yo(0.033), zh - 0.009, 0.006, 0.006, 0.018, 'alu');
            }
          }
          // Front, first leaf: the kiosk nameplate, the maker's rating plate and the danger sign under it
          const sign = fy < 0 && i === 0 && j === 0, tri = Math.min(0.13, lw * 0.3);
          let zt = Math.min(dz1 - Math.min(0.1, dh * 0.15), Math.max(2, dz0 + dh * 0.6));   // at eye level on a tall one
          if (sign) {
            const pw = Math.min(0.3, lw * 0.7), ph = Math.min(0.075, dh * 0.15), A = placard(q, [u, -W / 2 - 0.0232, zt], n, pw, ph, 'kiosk');
            Object.assign(g.box(u, -W / 2 - 0.025, zt - A.h / 2, A.w, 0.01, A.h, 'sign'), { only2d: true, noPlan: 1 });
            plate(q, [u, yo(0.02), zt], n, rrect(A.w + 0.006, A.h + 0.006, 0.004), 0.003, 'sign');
            if (dh >= 0.9 && lw >= 0.25) placard(q, [u, -W / 2 - 0.0215, zt - A.h / 2 - 0.08], n, 0.13, 0.09, 'np');
            zt -= A.h / 2 + (dh >= 0.9 && lw >= 0.25 ? 0.2 : 0.06);
          }
          if (nl === 1 ? dh >= 0.6 : sign || (fy > 0 && !j)) flash(q, [u, yo(0.02), zt - (sign ? tri * 0.4 : 0.05)], n, tri);
          if (open) {
            // Inside the leaf: the wiring diagram pasted on it, a pocket for the drawings
            const zd = Math.min(1.5, dz1 - 0.28), ud = u + side * -0.02;
            if (lw >= 0.4 && dh >= 0.9) { plate(q, [ud, yo(0.005), zd], [0, -fy, 0], rrect(0.297, 0.21), 0.001, 'sign'); if (last) { e.box(ud, yo(-0.012), zd - 0.42, 0.25, 0.034, 0.2, 'paintd'); e.box(ud, yo(-0.008), zd - 0.22, 0.21, 0.012, 0.03, 'sign'); } }
          }
          const th = open ? fy * side * swung : 0, c = Math.cos(th), s = Math.sin(th);
          g.p.push(...(open ? place(q.p, [xh - xh * c + yh * s, yh - xh * s - yh * c, 0], th) : q.p));
          if (open) {
            // The stay that holds it open in wind, from the head of the frame, and its earth braid
            const far = Math.min(0.3, lw * 0.5), on = (r, z) => [xh + side * r * c + fy * 0.03 * s, yh + side * r * s - fy * 0.03 * c, z];
            d.tube([[xh + side * far * 0.9, yo(-0.012), dz1 - 0.022], on(far, dz1 - 0.022)], 0.005, 'galv');
            d.tube([[xh + side * 0.05, yo(-0.004), dz0 + 0.16], [xh + side * 0.03, yo(0.05), dz0 + 0.12], on(0.06, dz0 + 0.16)], 0.004, 'cu');
          }
        }
        swing(g, 'x', fy * W / 2, 0, { a, b, leaves: nl, side: fy }, pz);
        if (open) inside(g, P, F, i, fy, (a + b) / 2, dz0, dz1);
      }
    }
    if (open) shell(g, P, F, dz0, dz1);

    // Outlet louvres high on both sides, mesh behind, a hood over them
    const vh2 = Math.min(0.25, H * 0.17), vw2 = Math.min(W * 0.6, 0.6), vz2 = pz + H - 0.08 - vh2;
    if (H >= 0.7) for (const s of [-1, 1]) {
      Object.assign(g.box(s * (L / 2 + 0.005), 0, vz2, 0.01, W * 0.6, vh2, 'door'), { only2d: true, noPlan: 1 });
      louvre(g, [s * L / 2, 0, vz2 + vh2 / 2], [s, 0, 0], vw2 - 0.03, vh2 - 0.02, m);
      g.ext([s * L / 2, -s * (vw2 / 2 + 0.01), vz2 + vh2 + 0.004], [0, s, 0], vw2 + 0.02, [[0, 0], [0.03, -0.012], [0.03, -0.009], [0, 0.003]], m, { u: [s, 0, 0] });
    }
    // Socket outlet box on the right-hand side, about 1 m above ground: 230 V blue, 400 V 32 A red, IEC 60309
    const zs = clamp(1.0, pz + 0.14, pz + H - 0.2);
    if (W >= 0.4 && H >= 0.9 && zs + 0.09 < (H >= 0.7 ? vz2 : pz + H) - 0.04) {
      const yb = -W * 0.12, x0 = L / 2, bw = Math.min(0.26, W * 0.6), r = Math.min(0.035, bw * 0.17), ax = [Math.cos(0.35), 0, -Math.sin(0.35)];
      d.box(x0 + 0.045, yb, zs - 0.09, 0.09, bw, 0.18, 'paint');
      for (const [k, c] of [[-1, 'phB'], [1, 'indC']]) {
        const p = [x0 + 0.082, yb + k * bw * 0.24, zs], at = t => p.map((v, i) => v + ax[i] * t);
        plate(g, [x0 + 0.09, p[1], zs], [1, 0, 0], rrect(r * 2.5, r * 2.7, 0.008), 0.004, c);              // flange
        g.rev(p, ax, [[0, 0], [0, r], [0.045, r], [0.047, r * 1.12], [0.053, r * 1.12], [0.055, r * 1.05], [0.062, r * 1.05], [0.066, r * 0.8], [0.066, 0]], c, 14);   // angled outlet under its spring lid
        d.cylAx([at(0.056)[0] + r * 0.35, p[1] - 0.014, at(0.056)[2] + r * 1.08], [at(0.056)[0] + r * 0.35, p[1] + 0.014, at(0.056)[2] + r * 1.08], 0.005, 'steelw');
      }
    }
    return { prims: g.p, term: {}, foot: { x: L / 2 + 0.15, y: W / 2 + 0.15 } };
  },
});

/* The cabinet's sheets with the doors open: walls, roof and floor, and round each row of doors the
   frame the gasket closes on */
function shell(g, P, F, dz0, dz1) {
  const { L, W, H } = P, pz = P.base || 0.6, d = new Detail(g), { t, m } = F.S, both = P.access === 'both', x = L / 2 - t / 2, y = W / 2 - t / 2;
  if (both) for (const s of [-1, 1]) d.box(s * x, 0, pz, t, W, H, m);
  else g.ext([0, 0, pz], UP, H, strip([[-x, -W / 2], [-x, y], [x, y], [x, -W / 2]], t), m, { u: [1, 0, 0] });
  d.box(0, 0, pz + H - t, L - 2 * t, W, t, m);
  d.box(0, 0, F.zg - 0.004, L - 2 * t, W - 0.004, 0.004, m);
  for (const fy of F.faces) plate(g, [0, fy * (W / 2 - 0.022), pz + H / 2], [0, fy, 0], { pg: rrect(L - 2 * t, H), holes: Array.from({ length: F.nS }, (_, i) => rrect(F.sw - 0.09, dz1 - dz0 - 0.06, 0.004).map(([u, v]) => [u + (i - (F.nS - 1) / 2) * F.sw, v + (dz0 + dz1) / 2 - pz - H / 2])) }, 0.022, m);
}

/* What stands behind one section's doors at one face, x its middle: the gland plate and cables,
   the mounting plate with its rows of terminals and ducts, the supplies over them, heater, lamp */
function inside(g, P, F, i, fy, x, dz0, dz1) {
  const { W, H } = P, pz = P.base || 0.6, d = new Detail(g), { zg, zb, top, rows, dp, wi } = F, { zt, n } = F.face(i, fy), nrm = [0, fy, 0], both = P.access === 'both';
  const Y = v => fy * (W / 2 - dp + v);   // v out from the mounting plate towards the door
  const xr = k => x + (k - (rows - 1) / 2) * ROW, out = Math.min(0.09, dp * 0.4), zd = zg + Math.min(0.13, (zb - zg) * 0.5), dd = Math.min(0.045, (zb - zg) * 0.25);
  // Mounting plate, zinc plated, on two angles (one pair serves both faces)
  if (fy < 0) for (const s of [-1, 1]) d.box(x + s * (wi / 2 - 0.02), both ? 0 : Y(-0.012), zg, 0.03, both ? 2 * Math.abs(Y(-0.003)) : 0.018, pz + H - zg - 0.002, 'galv');
  plate(g, [x, Y(-0.003), (zd + top) / 2], nrm, rrect(wi, top - zd), 0.003, 'galv');
  // Gland plate in two halves; two cables a row through brass glands, clipped to a rail, into the duct
  const gw = wi - 0.06, gd = Math.min(0.175, dp * 0.6), up = [], v0 = Math.max(out, gd / 2 + 0.005);
  for (const s of [-1, 1]) d.box(x + s * (gw / 4 + 0.002), Y(v0), zg, gw / 2 - 0.004, gd, 0.003, 'steel');
  for (let k = 0; k < rows; k++) for (const s of [-1, 1]) {
    const cx = xr(k) + s * 0.036;
    up.push([cx, Y(v0), zg + 0.003]);
    d.tube([[cx, Y(v0), zg - 0.02], [cx, Y(v0), zg + (zd - zg) * 0.5], [cx, Y(0.03), zd + 0.005]], 0.0105, 'cable');
  }
  g.bolts(up, UP, 0.017, 'brass');
  if (zd - zg > 0.1) d.box(x, Y(v0 - 0.014), zg + 0.05, wi, 0.005, 0.02, 'galv');
  // Ducts: one across under the terminals, one up each side of every row
  d.box(x, Y(0.03), zd, wi - 0.02, 0.06, dd, 'paint');
  for (let k = 0; k <= rows; k++) d.box(x + (k - rows / 2) * ROW, Y(0.03), zd + dd, 0.04, 0.06, zt - zd - dd, 'paint');
  // Earth bar over the lower duct, its screws 50 mm apart (EirGrid 30 mm at least)
  const ze = zd + dd + 0.012, eb = wi - 0.06;
  if (zb - ze > 0.03) { d.box(x, Y(0.068), ze, eb, 0.005, 0.02, 'cu'); for (const s of [-1, 1]) d.box(x + s * (eb / 2 - 0.006), Y(0.0328), ze + 0.004, 0.012, 0.0655, 0.012, 'galv'); g.bolts(Array.from({ length: Math.floor(eb / 0.05) }, (_, k) => [x + (k + 0.5) * 0.05 - eb / 2, Y(0.0705), ze + 0.01]), nrm, 0.004, 'brass'); }
  // Rows of terminals on their rails, each with its marking strip
  if (n) for (let k = 0; k < rows; k++) {
    g.ext([xr(k) - fy * TBW / 2, Y(0), zb], [fy, 0, 0], TBW, modules(n, WAY, TBH), k === 0 && fy < 0 && i === 0 ? 'coil' : 'rad', { u: nrm });
    d.box(xr(k), Y(TBH - 0.002), zb, 0.009, 0.006, n * WAY, 'sign');
  }
  if (i === 0 && F.mcb && fy < 0) {
    // Miniature circuit breakers, 17.5 mm a pole, their toggles through the cover
    const c = Math.floor((wi - 0.14) / 0.0175), w = c * 0.0175, z = zt + 0.03;
    g.ext([x + fy * w / 2, Y(0), z], UP, 0.082, modules(c, 0.0175, 0.05).map(([a, b]) => [a, -b * fy]).reverse(), 'sign', { u: nrm });
    d.box(x, Y(0.056), z + 0.034, w - 0.01, 0.016, 0.011, 'rubber');
  }
  if (i === 0 && F.sup) {
    // The panel over them. Front: two supplies, change-over between them. Rear: breaker, heater switch, socket, thermostat
    const w = wi - 0.06, h = F.sup - 0.03, z = top - F.sup + 0.02 + h / 2, vf = 0.075, put = (u, v, a, b, t, c) => d.box(x + u * w, Y(vf + t / 2), z + v * h - b / 2, a, t, b, c);
    plate(g, [x, Y(0), z], nrm, rrect(w, h, 0.006), vf, 'paint');
    bolts(g, [-1, 1].flatMap(p => [-1, 1].map(q => [x + p * (w / 2 - 0.02), Y(vf), z + q * (h / 2 - 0.02)])), nrm, 0.005);
    if (fy < 0) {
      for (const s of [-1, 1]) { put(s * 0.36, -0.12, 0.072, 0.085, 0.022, 'rubber'); put(s * 0.36, -0.12, 0.05, 0.012, 0.032, 'sign'); put(s * 0.2, -0.12, 0.056, 0.08, 0.03, 'steelw'); put(s * 0.07, -0.12, 0.036, 0.075, 0.02, 'sign'); put(s * 0.3, 0.3, 0.1, 0.03, 0.01, 'sign'); }
      for (const [u, c] of [[-0.12, 'indC'], [-0.04, 'indO'], [0.04, 'indC'], [0.12, 'warn']]) d.cylAx([x + u * w, Y(vf), z + 0.3 * h], [x + u * w, Y(vf + 0.012), z + 0.3 * h], 0.009, c);
    } else {
      put(-0.33, 0, 0.036, 0.085, 0.02, 'sign'); put(-0.33, 0, 0.026, 0.012, 0.03, 'rubber'); put(0.06, 0, 0.086, 0.086, 0.012, 'sign'); put(0.33, 0, 0.05, 0.07, 0.03, 'sign');
      for (const [p, q] of [[0, 0.018], [-0.013, -0.01], [0.013, -0.01]]) d.cylAx([x + 0.06 * w + p, Y(vf + 0.011), z + q], [x + 0.06 * w + p, Y(vf + 0.0128), z + q], 0.0045, 'rubber');
      for (const u of [-0.14, 0.33]) d.cylAx([x + u * w, Y(vf + (u > 0 ? 0.03 : 0)), z], [x + u * w, Y(vf + 0.04), z], 0.014, 'rubber');
    }
  }
  // Heater low on the side wall, its fins upright; lamp under the roof and the door switch that lights it
  const xw = x - F.sw / 2 + F.S.t, yh = fy * (W / 2 - Math.min(0.12, dp * 0.4));
  if (top - zg > 0.6) {
    const fins = [[0, 0]]; for (let k = 0; k < 7; k++) fins.push([0.05, k * 0.014 + 0.002], [0.05, k * 0.014 + 0.008], [0.015, k * 0.014 + 0.008], [0.015, k * 0.014 + 0.014]); fins.push([0, 0.098]);
    if (i === 0) g.ext([xw, yh - 0.049, zg + 0.06], UP, 0.16, fins, 'steelw', { u: [1, 0, 0] });
    d.box(x, yh, pz + H - 0.075, 0.3, 0.045, 0.073, 'sign');
    d.box(x + F.sw / 2 - 0.075, fy * (W / 2 - 0.04), dz1 - 0.075, 0.03, 0.036, 0.055, 'rubber');
  }
  if (i || fy > 0 || !F.swing19) return;

  /* The 19 inch swing frame, hinged on the left: test switches, the bay control unit with its mimic
     and keys, the network switch, blanks below */
  const fw = 0.56, fx = x - F.sw / 2 + 0.075 + fw / 2, yv = v => -(W / 2 - 0.13 + -v), z0 = zg + 0.12, un = Math.min(38, Math.floor((top + 0.02 - z0 - 0.06) / U19)), fh = un * U19 + 0.06;
  plate(g, [fx, yv(0) + 0.03, z0 + fh / 2], [0, -1, 0], { pg: rrect(fw, fh, 0.004), holes: [rrect(0.45, un * U19)] }, 0.03, 'paint');
  d.cyl(fx - fw / 2 - 0.012, yv(0) + 0.015, zg, 0.012, pz + H - zg - 0.002, 'galv');   // its post, floor to roof
  let zu = z0 + fh - 0.03;
  for (const [k, what] of [[2, 'mcb'], [6, 'bcu'], [1, ''], [1, 'net'], [3, 'test'], [un - 13, '']]) {
    if (k < 1) continue;
    const h = Math.min(k, 40) * U19, zc = zu - h / 2, box = (u, v, a, b, t, c) => d.box(fx + u, yv(0) - 0.004 - t / 2, zc + v - b / 2, a, t, b, c);
    zu -= h;
    if (zu < z0 + 0.02) break;
    d.box(fx, yv(0) - 0.002, zc - h / 2 + 0.0008, 0.4826, 0.004, h - 0.0016, what === 'bcu' ? 'steelw' : 'cab');
    if (what === 'mcb') { box(0, 0, 0.35, 0.06, 0.004, 'sign'); box(0, 0, 0.34, 0.012, 0.014, 'rubber'); }
    if (what === 'bcu') {
      box(0, 0, 0.44, h - 0.02, 0.012, 'paintd'); box(-0.07, 0.035, 0.2, 0.13, 0.014, 'rubber'); box(-0.07, 0.035, 0.18, 0.11, 0.015, 'glass');
      g.bolts([0, 1, 2, 3].flatMap(p => [0, 1, 2].map(q => [fx + 0.09 + p * 0.032, yv(0) - 0.016, zc - 0.045 + q * 0.034])), [0, -1, 0], 0.008, 'cab');
      g.bolts([0, 1, 2, 3, 4, 5, 6, 7].map(p => [fx - 0.2, yv(0) - 0.016, zc + 0.085 - p * 0.022]), [0, -1, 0], 0.004, 'indO');
      box(-0.03, -0.085, 0.3, 0.02, 0.014, 'cab');
    }
    if (what === 'net') { box(-0.03, 0, 0.32, 0.024, 0.006, 'rubber'); box(0.19, 0, 0.03, 0.02, 0.008, 'indO'); }
    if (what === 'test') for (const s of [-1, 1]) { box(s * 0.11, 0, 0.17, 0.1, 0.03, 'rubber'); g.bolts([0, 1, 2, 3, 4, 5, 6].map(p => [fx + s * 0.11 + (p - 3) * 0.022, yv(0) - 0.034, zc]), [0, -1, 0], 0.006, 'brass'); }
  }
}
