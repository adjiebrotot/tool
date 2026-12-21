/* Post insulator support (pi): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other arresters, line traps, post insulators and sealing ends is in line.js. */

import { Detail, bolt, boltCircle, stays } from './detail.js';
import { def, SUPH, r2, SUPPORT, MAT, Geo, support } from './common.js';
import { sheds, insProfile } from '../geo.js';

/* ---- Post insulator support ----------------------------------------------------------------
   A station post insulator (IEC 60273; IEC 62231 for composite) on its own steel column.

   Porcelain: a solid core of aluminous porcelain with alternating sheds, a galvanised malleable or
   ductile cast iron cap cemented over each end (Portland cement, a bitumen coat at the joint to
   take up the different expansion), units up to about 2.4 m stacked flange to flange. H is the
   height from the bottom fitting's face to the top fitting's face, set by the impulse level.

   The core is sized for the bending strength class (C4, C6, C8 ... the cantilever load in kN at the
   top): the moment grows down the post, so in a stack each unit is thicker than the one above
   it. The sheds are as deep as the creepage asks (IEC TS 60815), at most 95 mm: the height is
   fixed by the impulse level, so a dirtier site gets deeper sheds, not a taller post. Past
   that a porcelain post falls short, where a composite one (deeper, thinner sheds) still reaches.

   End fittings (IEC 60273): up to 170 kV BIL 4 × M12 tapped on a 76 mm circle, up to 750 kV BIL
   4 × M16 tapped on 127 mm (the cap screws come up through the steel from below); taller posts
   stand on a flange with Ø18 holes, 4 on 225 mm or 8 on 254 to 325 mm by strength (PPC, Lapp,
   NGK tables). The top fitting is 127 mm, 4 × M16 (76 mm on the smallest posts).

   Composite: a glass fibre rod or tube in a silicone housing, one piece at any height, with
   crimped end fittings. A grading ring at the top from 245 kV and at both ends from 550 kV;
   porcelain carries a corona ring at the top from 362 kV. */

// Bending strength classes in kN (the C number), and the class a post takes by default
const CLASSES = ['4', '6', '8', '10', '12.5', '16'];
const autoClass = c => {
  const LI = c.LI || 650, k = LI <= 650 ? 0 : LI <= 1050 ? 1 : 2;
  return +CLASSES[Math.min(CLASSES.length - 1, k + (c.busType === 'tubular' ? 1 : 0))];
};
// Core diameter (m) to carry F (kN) at a lever arm L (m): the bending stress at the section, 32 F L
// over π d³, held to about 60 MPa for porcelain. A composite rod is stronger, a thinner housing core.
const coreD = (F, L, poly) => {
  const d = Math.cbrt(32 * F * 1000 * Math.max(L, 0.1) / (Math.PI * (poly ? 180e6 : 60e6)));
  return Math.max(poly ? 0.07 : 0.09, d + (poly ? 0.012 : 0));
};
// Creepage (m) along one unit's profile, as the 3D view and the drawings draw it
function creepage(L, r, rc, n, m) {
  const pts = insProfile(L, r, rc, n, m);
  let s = 0;
  for (let i = 3; i < pts.length - 2; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return s;
}
// Shed radius giving a unit its share of the creepage: bisection on the overhang, 35 to 95 mm
function shedR(L, rc, n, m, need) {
  let lo = 0.035, hi = 0.095;
  if (creepage(L, rc + hi, rc, n, m) <= need) return rc + hi;
  if (creepage(L, rc + lo, rc, n, m) >= need) return rc + lo;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (creepage(L, rc + mid, rc, n, m) < need) lo = mid; else hi = mid; }
  return rc + (lo + hi) / 2;
}
// The base fitting: bolt circle, holes and whether they are tapped (screws from below)
function baseFit(H, F) {
  if (H <= 0.5) return { pcd: 0.076, nb: 4, tapped: true, b: 0.006 };
  if (H <= 1.75) return { pcd: 0.127, nb: 4, tapped: true, b: 0.008 };
  const pcd = F <= 6 ? (H <= 2.4 ? 0.225 : 0.254) : F <= 8 ? (H <= 2.4 ? 0.254 : 0.275) : F <= 10 ? 0.3 : 0.325;
  return { pcd, nb: pcd <= 0.23 ? 4 : 8, tapped: false, b: 0.008 };
}
// A hex nut on a bolt's end, facing a
const nut = (d, p, a, r) => Object.assign(d.cylAx(p, p.map((v, i) => v + a[i] * r * 1.6), r * 1.6, 'galv'), { hex: true });

def({
  type: 'pi', name: 'Post insulator support', short: 'Post insulator', group: 'bus', desig: 'P1', role: 'support', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(c.ins) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: () => 'individual' }, MAT,
    { k: 'glaze', label: 'Glaze', opts: [['brown', 'Brown'], ['grey', 'Grey']], def: () => 'brown', when: P => P.mat !== 'poly',
      tip: 'Brown is the usual IEC glaze. Grey is the ANSI colour, chosen where a brown post would stand out.' },
    { k: 'cls', label: 'Bending strength', opts: [['auto', 'By voltage'], ...CLASSES.map(v => [v, v + ' kN (C' + v + ')'])], def: () => 'auto',
      tip: 'The cantilever load the post takes at its top (IEC 60273 class). By voltage: C4 to 650 kV BIL, C6 to 1050, C8 above, one class more under a tubular busbar. A stronger post has a thicker core and a bigger base flange.' },
    { k: 'creep', label: 'Specific creepage', unit: 'mm/kV', min: 16, max: 53.7, step: 0.1, def: () => 25,
      tip: 'Creepage over Um for the site\'s pollution (IEC TS 60815-1): 16 light, 20 medium, 25 heavy, 31 very heavy. The impulse level fixes the height, so the sheds get deeper instead, up to 95 mm. Past that a porcelain post falls short; a composite one goes further.' }],
  len: () => 0.9,
  build(P, ctx) {
    const g = new Geo(), d = new Detail(g), c = ctx.c, z0 = P.supH, H = P.insH, term = [];
    const poly = P.mat === 'poly', m = poly ? 'poly' : P.glaze === 'grey' ? 'porcg' : 'porc', fm = 'galv';
    const F = P.cls && P.cls !== 'auto' ? +P.cls : autoClass(c);
    const n = poly ? 1 : Math.max(1, Math.ceil(H / 2.4 - 1e-6)), uh = H / n;
    const pitch = P.shedPitch || (poly ? 50 : 65);
    const need = (P.creep || 25) * (c.Um || 145) / 1000 / n;     // creepage each unit gives, m
    const bf = baseFit(H, F), topPcd = H <= 0.5 ? 0.076 : 0.127, ft = 0.022;
    // Each unit: its core (from the moment at its foot), cap height, insulating length and sheds
    const units = [];
    for (let i = 0; i < n; i++) {
      const dc = coreD(F, H - i * uh, poly), rc = dc / 2;
      const fh = Math.min(poly ? 0.16 : 0.11, Math.max(0.045, uh * (poly ? 0.06 : 0.05)));
      const inset = fh - Math.min(0.06, uh * 0.06) - 0.004;   // the body runs into the caps
      const L = uh - 2 * inset, ns = sheds(L, pitch), r = shedR(L, rc, ns, m, need);
      units.push({ z: z0 + i * uh, rc, fh, inset, L, r, R: Math.max(rc * (poly ? 1.3 : 1.45), rc + 0.025) });
    }
    const top = units[n - 1], zt = z0 + H;
    support(g, ctx, P, [0], z0);
    ctx.ph.forEach((y, k) => {
      units.forEach((u, i) => {
        const za = u.z, zb = u.z + uh;
        g.ins(0, y, za + u.inset, u.L, u.r, u.rc, m);
        // The caps over the ends. At a joint both caps carry a bolted flange; the foot of the
        // stack a flange or a tapped face; the top a tapped face for the clamp.
        if (i > 0 || !bf.tapped) {
          const fl = i > 0 ? units[i - 1].R + 0.035 : Math.max(bf.pcd / 2 + 0.032, u.R + 0.02);
          g.cyl(0, y, za, fl, ft, fm);
          g.cyl(0, y, za + ft, u.R, u.fh - ft, fm, u.R * 0.93);
          // Cast ribs between the hub and the flange
          const rm = (u.R + fl) / 2;
          for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2; d.box(Math.cos(a) * rm, y + Math.sin(a) * rm, za + ft, Math.abs(Math.cos(a)) > 0.5 ? fl - u.R : 0.012, Math.abs(Math.cos(a)) > 0.5 ? 0.012 : fl - u.R, Math.min(0.045, u.fh - ft), fm); }
        } else if (poly) {
          // Crimped fitting: a sleeve over the rod and a tapped base plate
          g.cyl(0, y, za, bf.pcd / 2 + 0.03, 0.02, fm);
          g.cyl(0, y, za + 0.02, u.R, u.fh - 0.02, fm);
        } else g.cyl(0, y, za, Math.max(u.R, bf.pcd / 2 + 0.03), u.fh, fm, Math.max(u.R, bf.pcd / 2 + 0.03) * 0.93);
        if (i < n - 1) {
          g.cyl(0, y, zb - u.fh, u.R * 0.93, u.fh - ft, fm, u.R);
          g.cyl(0, y, zb - ft, u.R + 0.035, ft, fm);
        } else if (poly) {
          g.cyl(0, y, zb - u.fh, u.R, u.fh - 0.02, fm);
          g.cyl(0, y, zb - 0.02, topPcd / 2 + 0.028, 0.02, fm);
        } else { const Rt = Math.max(u.R, topPcd / 2 + 0.028); g.cyl(0, y, zb - u.fh, Rt * 0.93, u.fh, fm, Rt); }
        // The cemented joint's bitumen seal where the body leaves each cap
        for (const [zs, s] of [[za + u.fh, 1], [zb - u.fh, -1]]) d.cylAx([0, y, zs], [0, y, zs + s * 0.008], u.rc * 1.16, 'rubber');
      });
      // Joints between units: flange to flange, bolts down through both with nuts under
      for (let i = 1; i < n; i++) {
        const zj = units[i].z, R = units[i - 1].R + 0.018, nb = R > 0.13 ? 8 : 4;
        for (let j = 0; j < nb; j++) {
          const a = (j + 0.5) * 2 * Math.PI / nb, x = Math.cos(a) * R, yy = y + Math.sin(a) * R;
          bolt(g, [x, yy, zj + ft], [0, 0, 1], 0.009);
          nut(d, [x, yy, zj - ft], [0, 0, -1], 0.009);
          d.cylAx([x, yy, zj - ft - 0.016], [x, yy, zj + ft + 0.018], 0.0065, 'galv');
        }
      }
      // Fixing to the steel: cap screws up into the tapped holes from under the plate, or bolts
      // down through the flange
      const R0 = bf.pcd / 2;
      if (bf.tapped) {
        for (let j = 0; j < 4; j++) { const a = (j + 0.5) * Math.PI / 2; bolt(g, [Math.cos(a) * R0, y + Math.sin(a) * R0, z0 - 0.03], [0, 0, -1], bf.b * 1.2); }
      } else boltCircle(g, [0, y, z0 + ft], R0, bf.nb, [0, 0, 1], 0.012);
      // The clamp: a cast aluminium base screwed to the top fitting, a saddle and a keeper round
      // the conductor (or the tube), two bolts each side
      const D = c.busType === 'tubular' ? (c.tube || 0.12) : (c.cond || 0.03);
      const wb = Math.max(topPcd + 0.065, D + 0.08), Lk = Math.max(0.12, D * 2.2), zc = zt + 0.024 + Math.max(0.05, D * 0.6) + D / 2;
      g.box(0, y, zt, wb, wb, 0.024, 'alu');
      for (let j = 0; j < 4; j++) { const a = (j + 0.5) * Math.PI / 2; bolt(g, [Math.cos(a) * topPcd / 2, y + Math.sin(a) * topPcd / 2, zt + 0.024], [0, 0, 1], 0.01); }
      g.box(0, y, zt + 0.024, Lk * 0.8, D + 0.05, zc - zt - 0.024, 'alu');
      g.cylAx([-Lk / 2, y, zc], [Lk / 2, y, zc], D / 2 + 0.012, 'alu');
      const ey = D / 2 + 0.03;
      for (const s of [-1, 1]) {
        d.box(0, y + s * ey, zc - 0.012, Lk, 0.04, 0.024, 'alu');
        for (const x of [-Lk * 0.3, Lk * 0.3]) {
          bolt(g, [x, y + s * ey, zc + 0.012], [0, 0, 1], 0.008);
          nut(d, [x, y + s * ey, zc - 0.012], [0, 0, -1], 0.008);
        }
      }
      // Corona and grading rings on the caps, on three arms clamped to a band
      const ringTop = poly ? c.Um >= 245 : c.Um >= 362, ringBot = poly && c.Um >= 550;
      const Rr = 0.2 + 0.0004 * c.Um, rr = c.Um >= 550 ? 0.04 : 0.03;
      let low = zt - top.fh, half = Math.max(0.16, units[0].r, top.r, wb / 2);
      if (ringTop) {
        const zr = zt - top.fh - 0.06;
        d.cyl(0, y, zt - top.fh * 0.7, top.R + 0.008, Math.min(0.04, top.fh * 0.4), 'alu');
        stays(g, 0, y, zt - top.fh * 0.5, zr, Rr);
        g.ring(0, y, zr, Rr, rr);
        low = Math.min(low, zr - rr);
        half = Math.max(half, Rr + rr);
      }
      if (ringBot) {
        const b = units[0], zr = z0 + b.fh + 0.08, R = Rr * 0.55;
        d.cyl(0, y, z0 + b.fh * 0.3, b.R + 0.008, Math.min(0.04, b.fh * 0.4), 'alu');
        stays(g, 0, y, z0 + b.fh * 0.5, zr, R);
        g.ring(0, y, zr, R, rr * 0.75);
      }
      const t = [0, y, zc];
      term.push({ a: t, b: t, t });
      ctx.live.push({ k, lowZ: low, insBase: z0, halfW: half });
    });
    return { prims: g.p, term };
  },
});
