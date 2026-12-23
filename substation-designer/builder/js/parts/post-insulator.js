/* Post insulator support (pi): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other arresters, line traps, post insulators and sealing ends is in line.js. */

import { Detail, bolts } from './detail.js';
import { def, SUPH, r2, SUPPORT, SUPSTYLE, MAT, Geo, support, legR, legW } from './common.js';
import { I, circle, pad, rrect, strip } from './shapes.js';
import { bundleN, BUNDLE_SP } from './structures.js';
import { rounded } from '../geo.js';

/* ---- Post insulator support ----------------------------------------------------------------
   A station post insulator (IEC 60273; IEC 62231 and IEC 62772 for composite) on its own steel
   column, with the clamp that holds the conductor.

   Porcelain: a solid core of aluminous porcelain with alternating sheds, a galvanised malleable or
   ductile cast iron cap over each end, set in Portland cement with a bitumen coat at the joint to
   take up the different expansion (PPC). Units up to about 2.4 m stack flange to flange. H is the
   height from the bottom fitting's face to the top fitting's face, set by the impulse level:
   445 mm at 170 kV, 770 at 325, 1220 at 550, 1500 at 650, 2300 at 1050, 3150 at 1425, 4400 at
   1950 (IEC 60273, as Dalian Hivolt's table gives it).

   The core is sized for the bending strength class (C4, C6, C8 ... the cantilever load in kN at the
   top): the moment grows down the post, so in a stack each unit is thicker than the one above
   it. The sheds are as deep as the creepage asks (IEC TS 60815), at most 95 mm: the height is
   fixed by the impulse level, so a dirtier site gets deeper sheds, not a taller post. With both,
   the shed diameters come out within 30 mm of Hivolt's for 33 posts from C4-170 to C16-1950 (185 mm
   for C4-325, 275 for C6-1050, 290 for C10-1425, 340 for C8-1950).

   Composite: one piece at any height. To Um 245 kV a solid glass fibre rod (IEC 62231), above that a
   foam filled tube (IEC 62772), much wider for its stiffness: at C10-1050 a 90 mm rod or a 206 mm
   tube does what 200 mm of porcelain does (TE). A grading ring at the top from 245 kV and at both
   ends from 550 kV; porcelain carries a corona ring at the top from 362 kV.

   The clamp is a casting on a round plate over the insulator's bolt circle (AFL Dossert bus
   supports: the plate 32 mm wider than the circle, a tube's two yokes 250 to 415 mm end to end). A
   tubular busbar is held fast at one post of a run and slides through the others. */

// Bending strength classes in kN (the C number), and the class a post takes by default
const CLASSES = ['4', '6', '8', '10', '12.5', '16'];
const autoClass = c => {
  const LI = c.LI || 650, k = LI <= 650 ? 0 : LI <= 1050 ? 1 : 2;
  return +CLASSES[Math.min(CLASSES.length - 1, k + (c.busType === 'tubular' ? 1 : 0))];
};
/* Core diameter (m) to carry F (kN) at a lever arm L (m): the bending stress at the section, 32 F L
   over pi d^3, held to about 60 MPa in porcelain and 320 MPa in a glass fibre rod (TE's 90 mm rod).
   The tube is TE's 206 mm at 10 kN and 2.3 m, in proportion; its 280 mm tube 7.2 m tall falls on
   the same line. The housing adds 5 mm to a composite core. */
const coreD = (F, L, make) => {
  const M = F * 1000 * Math.max(L, 0.1), d = S => Math.cbrt(32 * M / (Math.PI * S));
  return make === 'porc' ? Math.max(0.09, d(60e6)) : make === 'rod' ? Math.max(0.06, d(320e6)) + 0.01 : 0.206 * Math.cbrt(M / 23000) + 0.01;
};
/* How far the sheds stand out for a creepage of need (m) over an insulating length L, with a shed
   every pitch (m): fitted to Hivolt's table, 35 to 95 mm. Closer sheds need less. */
const overhang = (need, L, pitch, poly) => Math.min(0.095, Math.max(0.035, pitch * (need / L - 1) / (poly ? 1.7 : 1.95)));
/* The base fitting: its bolt circle and bolts. Small posts and light ones have holes tapped in the
   cap (4 x M12 on 76 mm, 4 x M16 on 127 mm); the rest stand on a flange with 18 mm holes, on the
   first standard circle the cap (hub radius R) leaves room for. That gives the circle in Hivolt's
   table for 30 of those 33 posts: 225 mm for C6-1050, 254 for C8-1050, 300 for C10-1425 and C8-1950. */
const PCD = [0.2, 0.225, 0.254, 0.275, 0.3, 0.325, 0.356, 0.4, 0.45, 0.5];
function baseFit(H, F, R) {
  if (H <= 0.5 && F < 12.5) return { pcd: 0.076, nb: 4, tapped: true, b: 0.009 };
  if (F * H <= 6.9 || (H <= 0.8 && F <= 12.5)) return { pcd: 0.127, nb: 4, tapped: true, b: 0.012 };
  const pcd = PCD.find(v => v >= 2 * (R + 0.018) - 1e-9) || PCD[PCD.length - 1];
  return { pcd, nb: pcd < 0.24 ? 4 : 8, tapped: false, b: 0.012 };
}
// The top fitting: 76 or 127 mm, wider on the tallest and strongest posts (Hivolt)
function topFit(H, F) {
  if (H <= 0.5 && F < 12.5) return { pcd: 0.076, nb: 4, b: 0.009 };
  if (H > 4.2 || (F >= 16 && H > 2.2)) return { pcd: 0.254, nb: F >= 12.5 && H > 4.2 ? 8 : 4, b: 0.012 };
  return F >= 12.5 && H > 3.3 ? { pcd: 0.225, nb: 8, b: 0.012 } : { pcd: 0.127, nb: 4, b: 0.012 };
}
const X = [1, 0, 0], Y = [0, 1, 0], UP = [0, 0, 1], DOWN = [0, 0, -1];
const ringOf = (R, n, x = 0, y = 0) => Array.from({ length: n }, (_, j) => { const a = (j + 0.5) * 2 * Math.PI / n; return [x + Math.cos(a) * R, y + Math.sin(a) * R]; });
const arc = (r, a, b, n, z = 0) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [r * Math.cos(t), z + r * Math.sin(t)]; });

/* A split yoke round a conductor of radius r, its middle h over the face it stands on: the lower
   half on a foot 2 f wide with an ear each side, the keeper bolted down on the ears. [y, z] outlines
   from the middle of the foot, with the ears' bolts. */
function yoke(r, h, f) {
  const wall = 0.012, e = r + 0.036, te = 0.014 + 0.05 * r, ro = r + wall, n = r > 0.03 ? 8 : 5, a = Math.asin(Math.min(0.9, te / ro));
  const low = [[-f, 0], [f, 0], [f, Math.max(0.006, h - ro - 0.012)], [Math.max(f, ro * 0.92), h - ro * 0.45], [e, h - te], [e, h - 0.001], [r, h - 0.001], ...arc(r, 0, -Math.PI, n, h).slice(1, -1), [-r, h - 0.001], [-e, h - 0.001], [-e, h - te], [-Math.max(f, ro * 0.92), h - ro * 0.45], [-f, Math.max(0.006, h - ro - 0.012)]];
  const top = [[r, h + 0.001], [e, h + 0.001], [e, h + te], ...arc(ro, a, Math.PI - a, n, h), [-e, h + te], [-e, h + 0.001], [-r, h + 0.001], ...arc(r, Math.PI, 0, n, h).slice(1, -1)];
  return { low, top, te, at: r + 0.022, e };
}

// The clamp a post takes by default: the busbar's kind says it
const clampOf = (P, c) => P.clamp && P.clamp !== 'auto' ? P.clamp : c.busType === 'tubular' ? 'fixed' : 'cable';
const SUPPORT_STYLE = { ...SUPSTYLE, def: (c, P) => (P.support === 'common' ? 'lattice' : 'tube') };

def({
  type: 'pi', name: 'Post insulator support', short: 'Post insulator', group: 'bus', desig: 'P1', role: 'support', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(c.ins),
    tip: 'Base to top fitting. IEC 60273 sets it by the lightning impulse level: 0.77 m at 325 kV, 1.5 at 650, 2.3 at 1050, 3.15 at 1425, 4.4 at 1950. Porcelain over 2.4 m is stacked in units.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: () => 'individual' }, SUPPORT_STYLE, MAT,
    { k: 'glaze', label: 'Glaze', opts: [['brown', 'Brown'], ['grey', 'Grey']], def: () => 'brown', when: P => P.mat !== 'poly',
      tip: 'Brown is the usual IEC glaze. Grey is the ANSI colour, chosen where a brown post would stand out.' },
    { k: 'cls', label: 'Bending strength', opts: [['auto', 'By voltage'], ...CLASSES.map(v => [v, v + ' kN (C' + v + ')'])], def: () => 'auto',
      tip: 'The cantilever load the post takes at its top (IEC 60273 class). By voltage: C4 to 650 kV BIL, C6 to 1050, C8 above, one class more under a tubular busbar. A stronger post has a thicker core and a bigger base flange.' },
    { k: 'creep', label: 'Specific creepage', unit: 'mm/kV', min: 16, max: 53.7, step: 0.1, def: () => 25,
      tip: 'Creepage over Um for the site\'s pollution (IEC TS 60815-1): 16 light, 20 medium, 25 heavy, 31 very heavy. The impulse level fixes the height, so the sheds get deeper instead, up to 95 mm. Past that a porcelain post falls short; a composite one goes further.' },
    { k: 'clamp', label: 'Conductor clamp', def: () => 'auto',
      opts: [['auto', 'By busbar type'], ['fixed', 'Tube, fixed'], ['slide', 'Tube, sliding'], ['exp', 'Tube, expansion joint'], ['cable', 'Stranded conductor'], ['bundle', 'Bundled conductor'], ['pad', 'Flat terminal pad']],
      tip: 'What holds the conductor. By busbar type: a fixed tube clamp in a tubular yard, a stranded conductor clamp in a strung one. From 245 kV a bay\'s level runs are tube in either yard, so pick a tube clamp there. A run of tube is fixed at one post and slides through the rest as it warms. The bundle clamp holds the twin (from 300 kV) or quad (from 500 kV) open at its spacing.' }],
  len: () => 0.9,
  build(P, ctx) {
    const g = new Geo(), d = new Detail(g), c = ctx.c, z0 = P.supH, H = P.insH, term = [];
    const poly = P.mat === 'poly', tube = poly && c.Um > 245, make = tube ? 'tube' : poly ? 'rod' : 'porc', m = poly ? 'poly' : P.glaze === 'grey' ? 'porcg' : 'porc', fm = tube ? 'alu' : 'galv';
    const F = P.cls && P.cls !== 'auto' ? +P.cls : autoClass(c), kind = clampOf(P, c);
    const n = poly ? 1 : Math.max(1, Math.ceil(H / 2.4 - 1e-6)), uh = H / n;
    const pitch = (P.shedPitch || (poly ? 50 : 65)) / 1000, need = (P.creep || 25) * (c.Um || 145) / 1000 / n;   // creepage each unit gives, m
    // Each unit: its core (from the moment at its foot), cap height, insulating length and sheds
    const units = [];
    for (let i = 0; i < n; i++) {
      const rc = coreD(F, H - i * uh, make) / 2, fh = Math.min(poly ? 0.16 : 0.11, Math.max(0.045, uh * (poly ? 0.06 : 0.05)));
      const inset = fh - Math.min(0.06, uh * 0.06) - 0.004, L = uh - 2 * inset;   // the body runs into the caps
      units.push({ z: z0 + i * uh, rc, fh, inset, L, r: rc + overhang(need, uh - 2 * fh, pitch, poly), R: tube ? rc + 0.02 : Math.max(rc * 1.42, rc + 0.025) });
    }
    const top = units[n - 1], zt = z0 + H, ft = Math.min(0.022, units[0].fh * 0.5), bf = baseFit(H, F, units[0].R), tf = topFit(H, F);
    const fl = bf.tapped ? Math.max(units[0].R, bf.pcd / 2 + 0.03) : bf.pcd / 2 + 0.032;   // the base fitting's radius

    /* The steel, its top an adapter plate under the post: the post is screwed to the plate, and the
       plate bolted to the column's cap (or the beam's channels) outside the fitting, where a
       spanner reaches. The column widens with a flange too big for its cap. */
    const tA = 0.02, h = z0 - tA, half = fl + 0.025;
    const frame = support(g, ctx, P, [0], h, null, Math.max(legR(h), half - 0.06)), at = [], style = P.supStyle || (frame ? 'lattice' : 'tube');
    let px = half, py = half, bx = half - 0.03, by = bx, tp = 0.03;
    if (frame) {
      const w = style === 'lattice' ? legW(h) : 2 * legR(h), wide = Math.max(0.2, w * 0.7) / 2, web = Math.max(0.03, wide - (frame.bd > 0.25 ? 0.1 : 0.08));
      bx = web + (wide - web) * 0.55; by = Math.max(0.08, Math.sqrt(Math.max(0, (fl + 0.024) ** 2 - bx * bx)));
      px = Math.max(wide, fl + 0.008); py = by + 0.03; tp = 0.013;
    }
    ctx.ph.forEach(y => { g.box(0, y, h, 2 * px, 2 * py, tA, 'steel'); for (const a of [-1, 1]) for (const b of [-1, 1]) at.push([a * bx, y + b * by, z0]); });
    bolts(g, at, UP, 0.012);
    bolts(g, at.map(v => [v[0], v[1], h - tp]), DOWN, 0.012);

    /* ---- The clamp's sizes: round the conductor of the bay, its tube 0.8 of the busbar's (layout.js
       jumperRadius). The height follows the busbar's own tube. ---- */
    const tubed = ['fixed', 'slide', 'exp'].includes(kind), Dz = tubed ? (c.tube || 0.12) : (c.cond || 0.03), D = tubed ? Math.max(0.08, Dz * 0.8) : Dz, nb = kind === 'bundle' ? bundleN(c.Um) : 1, sp = BUNDLE_SP;
    const wb = Math.max(tf.pcd + 0.065, Dz + 0.08), zb = zt + 0.024, zc = zb + Math.max(0.05, Dz * 0.6) + Dz / 2 + (nb >= 4 ? sp / 2 : 0);
    const ringTop = poly ? c.Um >= 245 : c.Um >= 362, ringBot = poly && c.Um >= 550, Rr = 0.2 + 0.0004 * c.Um, rr = c.Um >= 550 ? 0.04 : 0.03, ts = ringTop ? 0.006 : 0;
    const f = Math.max(0.011, tf.pcd * 0.354 - tf.b * 1.6);                // half the casting's foot, between the screws
    const Lk = kind === 'exp' ? Math.max(0.36, D * 3.2) : tubed ? Math.max(0.12, Dz * 2.2) : 0.19;
    const jw = kind === 'cable' ? 0.045 : Math.min(0.1, 0.045 + 0.16 * D), up = [], dn = [], screws = [], feet = [], jt = [], jb = [];
    // One yoke along x from xa, its middle at (y, z), standing h over its face
    const grip = (xa, w, y, z, hh, ff) => {
      const k = yoke(D / 2, hh, ff);
      d.ext([xa, y, z - hh], X, w, k.low, 'alu', { u: Y });
      d.ext([xa, y, z - hh], X, w, k.top, 'alu', { u: Y });
      for (const s of [-1, 1]) { up.push([xa + w / 2, y + s * k.at, z + k.te]); dn.push([xa + w / 2, y + s * k.at, z - k.te]); }
      return k.e;
    };
    let reach = Math.max(0.16, units[0].r, top.r, wb / 2);

    ctx.ph.forEach((y, k) => {
      const o = [0, y, 0], at = z => [0, y, z];
      units.forEach((u, i) => {
        g.ins(0, y, u.z + u.inset, u.L, u.r, u.rc, m).bare = true;   // (the caps here cover its ends)
        const za = u.z, zu = u.z + uh, foot = i === 0, last = i === n - 1, lip = 0.012, seat = u.rc * 0.98;
        // The foot of the stack: a flange or a tapped face
        if (foot) {
          const flat = bf.tapped && !poly, hub = flat ? fl * 0.95 : u.R;
          d.rev(at(za), UP, rounded([[0, fl], ...(flat ? [] : [[ft, fl, 0.004], [ft, hub * 1.04, 0.008]]), [u.fh, hub, lip], [u.fh, seat]], 2), fm);
          g.cyl(0, y, za, fl, flat ? u.fh : ft, fm).only2d = true;
          if (!flat) g.cyl(0, y, za + ft, u.R, u.fh - ft, fm).only2d = true;
        } else {
          // A joint: the cap under it and the cap over it, flange to flange
          const v = units[i - 1], Rj = v.R + 0.035;
          d.rev(at(za), UP, rounded([[-v.fh, v.rc * 0.98], [-v.fh, v.R, lip], [-ft, v.R * 1.04, 0.008], [-ft, Rj, 0.004], [-0.003, Rj], [0, Rj - 0.006], [0.003, Rj], [ft, Rj, 0.004], [ft, u.R * 1.04, 0.008], [u.fh, u.R, lip], [u.fh, seat]], 2), fm);
          g.cyl(0, y, za - ft, Rj, 2 * ft, fm).only2d = true;
          g.cyl(0, y, za - v.fh, v.R, v.fh - ft, fm).only2d = true;
          g.cyl(0, y, za + ft, u.R, u.fh - ft, fm).only2d = true;
          for (const q of ringOf(v.R + 0.018, v.R > 0.112 ? 8 : 4, 0, y)) { jt.push([...q, za + ft]); jb.push([...q, za - ft]); }
        }
        // The top: a tapped face for the clamp
        if (last) {
          const Rt = Math.max(u.R, tf.pcd / 2 + 0.028), slim = poly || Rt > u.R * 1.35;
          d.rev(at(zu), UP, rounded([[-u.fh, seat], [-u.fh, slim ? u.R : Rt * 0.94, lip], ...(slim ? [[-ft, u.R * 1.04, 0.008], [-ft, Rt, 0.004]] : []), [0, Rt], [0, 0]], 2), fm);
          if (slim) { g.cyl(0, y, zu - u.fh, u.R, u.fh - ft, fm).only2d = true; g.cyl(0, y, zu - ft, Rt, ft, fm).only2d = true; } else g.cyl(0, y, zu - u.fh, Rt, u.fh, fm).only2d = true;
        }
        // The bitumen coat on the cemented joint, where the body leaves each cap
        if (!poly) for (const [z, s] of [[za + u.fh, 1], [zu - u.fh, -1]]) d.rev(at(z), [0, 0, s], [[-0.002, u.rc + 0.012], [0.004, u.rc + 0.01], [0.009, u.rc]], 'rubber', 16);
      });
      if (!bf.tapped) for (const q of ringOf(bf.pcd / 2, bf.nb, 0, y)) feet.push([...q, z0 + ft]);

      /* ---- The clamp ---- */
      g.cyl(0, y, zt + ts, wb / 2, zb - zt - ts, 'alu');
      for (const q of ringOf(tf.pcd / 2, tf.nb, 0, y)) screws.push([...q, zb]);
      const hh = zc - zb, xj = Lk / 2 - jw, t = at(zc);
      const flat = (w, dp, z, dz) => { g.box(0, y, z, w, dp, dz, 'alu').only2d = true; };
      if (kind === 'pad') {
        // A flat pad on a stem, drilled for a palm: 100 mm square, 125 mm from 300 kV (TE)
        const s = c.Um >= 300 ? 0.125 : 0.1, q = s > 0.11 ? 3 : 2;
        flat(s, s, zc - 0.016, 0.016);
        flat(2 * f, 2 * f, zb, hh - 0.016);
        pad(d, [-s / 2, y, zc - 0.008], X, UP, s, s, 0.016, 'alu', { nx: q, ny: q });
        d.rev(at(zb), UP, rounded([[0, f + 0.012], [0.012, f, 0.008], [hh - 0.03, f, 0.012], [hh - 0.015, s * 0.45]], 2), 'alu');
      } else if (nb > 1) {
        // A yoke plate across the bay that holds the sub-conductors open at their spacing: a bar for a
        // twin, an H on its side for a quad, a small clamp on it under each
        const hj = D / 2 + 0.016, arm = sp + 0.09, zl = nb >= 4 ? zc - sp / 2 : zc, ta = Math.min(0.04, zl - hj - zb), zArm = zl - hj - ta;
        const pg = nb >= 4 ? I(sp + ta, arm, 0.09, ta) : rrect(arm, ta, 0.008, 2);
        d.ext([-0.02, y, zArm + ta / 2 + (nb >= 4 ? sp / 2 : 0)], X, 0.04, pg, 'alu', { u: Y });
        if (zArm - zb > 0.003) d.rev(at(zb), UP, [[0, f + 0.012], [0.01, f], [zArm - zb + 0.002, f]], 'alu', 16);
        flat(0.04, arm, zArm, ta);
        if (nb >= 4) { flat(0.04, arm, zArm + sp, ta); flat(0.04, 0.09, zArm, sp); }
        for (const a of [-1, 1]) for (const z of nb >= 4 ? [zl, zl + sp] : [zl]) reach = Math.max(reach, sp / 2 + grip(-0.03, 0.06, y + a * sp / 2, z, hj, 0.02));
        for (const a of [-1, 1]) for (const z of nb >= 4 ? [zl, zl + sp] : [zl]) g.box(0, y + a * sp / 2, z - hj, 0.06, D + 0.07, hj + D / 2 + 0.012, 'alu').only2d = true;
      } else {
        g.cylAx([-Lk / 2, y, zc], [Lk / 2, y, zc], D / 2 + 0.012, 'alu').only2d = true;
        flat(Lk * 0.8, D + 0.05, zb, hh);
        if (kind === 'slide') {
          // One arched casting, its bore clear of the tube, a stainless spring liner that stops it
          // chattering, a lip each side of the foot
          const r = D / 2, ro = r + 0.024, w = Math.max(0.03, Math.min(0.09, 2 * f)), e = Math.max(ro, Math.min(ro + 0.02, wb / 2 - 0.004)), bore = [circle(r + 0.007, 16, 0, hh)];
          d.ext([-w / 2, y, zb], X, w, [[-e, 0], [e, 0], [e, 0.014], [ro, Math.min(0.04, hh * 0.5)], ...arc(ro, 0, Math.PI, 10, hh), [-ro, Math.min(0.04, hh * 0.5)], [-e, 0.014]], 'alu', { u: Y, holes: bore });
          d.ext([-w / 2 - 0.01, y, zb], X, w + 0.02, circle(r + 0.007, 16, 0, hh), 'steelw', { u: Y, holes: [circle(r + 0.003, 16, 0, hh)] });
        } else {
          // Two yokes on the ends of a bed, bolted down on the conductor
          const hb = Math.min(hh - D / 2 - 0.004, 0.02 + 0.09 * D), fy = Math.min(f, 0.02 + 0.3 * D);
          d.ext([-Lk / 2 + 0.008, y, zb], X, Lk - 0.016, [[-fy * 0.92, 0], [fy * 0.92, 0], [fy * 0.7, hb], [-fy * 0.7, hb]], 'alu', { u: Y });
          for (const x of [-Lk / 2, xj]) { const e = grip(x, jw, y, zc, hh, fy); reach = Math.max(reach, e); }
          if (kind === 'exp') {
            // The tube ends meet here: laminated straps bowed out each side carry the current past
            // the gap and give as the ends move
            const y0 = D / 2 + 0.027, bow = 0.06 + 0.25 * D, zs = Math.min(0.08, 0.03 + 0.25 * D);
            for (const s of [-1, 1]) d.ext([0, y, zc - zs / 2], UP, zs, strip(Array.from({ length: 9 }, (_, i) => { const u = i / 4 - 1; return [u * (xj + 0.004), s * (y0 + bow * Math.cos(u * Math.PI / 2) ** 1.4)]; }), 0.012), 'cond', { u: X });
            g.box(0, y, zc - zs / 2, Lk * 0.6, 2 * (y0 + bow), zs, 'alu').only2d = true;
            reach = Math.max(reach, y0 + bow + 0.006);
          }
        }
      }
      /* Corona and grading rings. The top one hangs on a flat strap held under the clamp's plate, the
         bottom one on two arms from the foot's flange */
      let low = zt - top.fh;
      if (ringTop) {
        const zr = zt - top.fh - 0.06, x = Math.max(wb / 2, top.R) + 0.012, e = Rr - rr * 0.6;
        d.ext([-0.025, y, zt], X, 0.05, strip([[-e, zr - zt], [-x, 0.003], [x, 0.003], [e, zr - zt]], 0.006), 'alu', { u: Y });
        g.ring(0, y, zr, Rr, rr);
        low = Math.min(low, zr - rr);
      }
      if (ringBot) {
        const b = units[0], zr = z0 + b.fh + 0.08, R = Math.max(Rr * 0.55, b.r + 0.05);
        for (const s of [-1, 1]) d.ext([-0.02, y, z0 + ft], X, 0.04, strip([[s * (b.R + 0.012), 0.004], [s * (fl + 0.004), 0.004], [s * R, zr - z0 - ft - rr * 0.5]], 0.006), 'alu', { u: Y });
        if (!bf.tapped) for (const s of [-1, 1]) feet.push([0, y + s * bf.pcd / 2, z0 + ft + 0.007]);
        g.ring(0, y, zr, R, rr * 0.75);
      }
      term.push({ a: t, b: t, t });
      ctx.live.push({ k, lowZ: low, insBase: z0, halfW: ringTop ? Math.max(reach, Rr + rr) : reach, ...(nb > 1 ? { wide: true } : {}) });   // (wide: the bundle stays open here, layout.js)
    });
    // The bolts, a joint's heads and nuts at once
    if (feet.length) bolts(g, feet, UP, bf.b);
    if (jt.length) { bolts(g, jt, UP, 0.012); bolts(g, jb, DOWN, 0.012); }
    bolts(g, screws, UP, tf.b);
    if (up.length) { bolts(g, up, UP, 0.0095); bolts(g, dn, DOWN, 0.0095); }
    return { prims: g.p, term };
  },
});
