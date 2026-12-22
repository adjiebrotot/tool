/* Standby diesel generator (dg): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other buildings is in buildings.js. */

import { Detail, boltCircle, placard, dial } from './detail.js';
import { def, r2, Geo, riser } from './common.js';
import { TIP } from './cooling.js';
import { clamp, swing, circle, louvres } from './buildings.js';

const CANOPY_MAX = 1000;   // kVA: above it a standby set usually comes in an ISO container
const ISO_W = 2.44;
/* A vertical face of the set: p a point on it (its z the plinth top), n its outward normal. u runs to
   the right of someone facing it, z up from p, dep out from the face. */
function faceOf(p, n) {
  const r = [-n[1], n[0], 0], yaw = Math.atan2(r[1], r[0]);
  const at = (u, z, dep = 0) => [p[0] + r[0] * u + n[0] * dep, p[1] + r[1] * u + n[1] * dep, p[2] + z];
  const box = (G, u, z, w, h, dep, t, m) => {
    if (w <= 0.004 || h <= 0.004 || t <= 0) return null;
    const [x, y, zz] = at(u, z, dep + t / 2);
    return G.box(x, y, zz, w, t, h, m, yaw);
  };
  const out = (G, u, z, dep, len, rad, m, rb) => G.cylAx(at(u, z, dep), at(u, z, dep + len), rad, m, rb);
  const up = (G, u, z, dep, h, rad, m) => { const [x, y, zz] = at(u, z, dep); return G.cyl(x, y, zz, rad, h, m); };
  return { n, at, box, out, up };
}

def({
  type: 'dg', name: 'Standby diesel generator', short: 'Diesel generator', group: 'site', desig: 'DG1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'W', z: { k: 'H', base: () => 0.2 }, rot: true },
  params: [{ k: 'kva', label: 'Rating', unit: 'kVA', min: 20, max: 2500, step: 10, def: () => 200, tip: 'Backs up the LVAC supply when both station service transformers are out.' },
    { k: 'encl', label: 'Enclosure', opts: [['canopy', 'Sound-attenuated canopy'], ['container', 'ISO container']], def: (c, P) => P.kva > CANOPY_MAX ? 'container' : 'canopy', tip: 'Makers put sets up to about 1000 kVA in a steel canopy on the base tank (Cummins, Cat, FG Wilson). Bigger sets come in a 20 ft or 40 ft high-cube ISO container, the silencers on the roof and the radiator blowing up through a hood.' },
    { k: 'L', label: 'Length', unit: 'm', min: 1.5, max: 14, step: 0.1, def: (c, P) => P.encl === 'container' ? (P.kva <= 1400 ? 6.06 : 12.19) : r2(clamp(P.kva < 200 ? 1.9 + (P.kva - 20) / 90 : 2.9 + P.kva / 200, 1.8, 12)), tip: 'Of the canopy or container. Makers give about 1.9 m at 20 kVA, 4.0 m at 200 kVA and 5.2 m at 500 kVA; an ISO container is 6.06 m (20 ft) or 12.19 m (40 ft).' },
    { k: 'W', label: 'Width', unit: 'm', min: 0.8, max: 4, step: 0.05, def: (c, P) => P.encl === 'container' ? ISO_W : r2(clamp(P.kva < 200 ? 0.93 + P.kva * 0.00135 : 0.73 + P.kva / 430, 0.9, 2.5)), tip: 'Of the canopy: about 1.0 m at 20 kVA, 1.2 m at 200 kVA, 1.9 m at 500 kVA and 2.5 m at 1000 kVA. An ISO container is 2.44 m.' },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 4, step: 0.05, def: (c, P) => P.encl === 'container' ? 3.2 : r2(clamp(P.kva < 200 ? 1.35 + P.kva * 0.0053 : 2.27 + P.kva / 1430, 1.3, 3.4)), tip: 'Overall, base tank and canopy or container: about 1.5 m at 20 kVA, 2.5 m at 200 kVA and 2.6 m at 500 kVA. A high-cube container (2.9 m) on its tank is about 3.2 m.' },
    { k: 'fuel', label: 'Base tank', unit: 'L', min: 100, max: 20000, step: 10, def: (c, P) => Math.round((P.kva < 200 ? 150 + (P.kva - 20) * 4.72 : 730 + 1.33 * P.kva) / 10) * 10, tip: 'Fuel in the base tank: about 150 L at 20 kVA, 1000 L at 200 kVA and 1400 L at 500 kVA, roughly a day at full load on the smaller sets. The bund kerb is set to hold 110% of it.' }],
  /* The set stands on its double-wall base tank (the skid), inside a bunded slab whose kerb is as high
     as holding 110 % of the tank takes (AS 1940, at least 0.15 m). The alternator and controller are at
     local -x, the radiator and its fan at local +x, the engine between them. Cooling air comes in at the
     alternator end, is drawn over the alternator and engine by the fan and leaves through the radiator.
     A canopy has lockable doors down both sides, intake louvres near the alternator end, the discharge
     louvre at the radiator end, the silencer inside and only its outlet above the roof (Cat C13 to C18,
     Cummins F-1493, FG Wilson). A container (Cat XQ2280) has corrugated walls and corner castings,
     cargo doors at the alternator end, personnel doors and intake louvres down the sides, the radiator
     lying under a discharge hood on the roof and the silencers on the roof. Fuel fill, gauge and drains
     are on the base tank; the frame is bonded to the earth grid at two corners. */
  build(P) {
    const g = new Geo(), d = new Detail(g), L = P.L, W = P.W, H = P.H, kva = P.kva || 200, box = P.encl === 'container';
    const bL = L + 1.2, bW = W + 1.2, zb = 0.2;
    const V = (P.fuel || 0) / 1000, net = Math.max(0.5, (bL - 0.3) * (bW - 0.3) - L * W);
    const hk = r2(clamp(Math.ceil(1.1 * V / net * 20) / 20 + 0.05, 0.15, 0.8));   // kerb: 110 % of the tank plus 50 mm freeboard
    const ht = r2(Math.min(clamp(V / (L * W * 0.85), 0.3, 0.9), H * 0.4));          // base tank depth
    const h = H - ht, z1 = H;                                                         // the enclosure, from ht to z1 over the plinth
    g.box(0, 0, 0, bL, bW, zb, 'conc');
    for (const [u, v, dx, dy] of [[0, -bW / 2 + 0.075, bL, 0.15], [0, bW / 2 - 0.075, bL, 0.15], [-bL / 2 + 0.075, 0, 0.15, bW - 0.3], [bL / 2 - 0.075, 0, 0.15, bW - 0.3]]) g.box(u, v, zb, dx, dy, hk, 'conc');
    g.box(-bL / 2 + 0.4, bW / 2 - 0.4, zb - 0.01, 0.4, 0.4, 0.02, 'trench');   // sump in the bund
    const SM = faceOf([0, -W / 2, zb], [0, -1, 0]), SP = faceOf([0, W / 2, zb], [0, 1, 0]);   // the long sides: u = x on -y, -x on +y
    const EA = faceOf([-L / 2, 0, zb], [-1, 0, 0]), ER = faceOf([L / 2, 0, zb], [1, 0, 0]);   // alternator end (u = -y), radiator end (u = y)
    const ux = (F, x) => F === SP ? -x : x;   // u on a long side at x

    // ---- Base tank: lifting lugs, forklift pockets, fuel fill, gauge, drains, earth studs
    g.box(0, 0, zb, L, W, ht, 'tank');
    d.box(0, 0, zb + ht - 0.025, L + 0.03, W + 0.03, 0.025, 'steelw');   // the flange the enclosure sits on
    d.box(0, 0, zb, L + 0.02, W + 0.02, Math.min(0.08, ht * 0.25), 'steelw');   // bottom rail
    for (const F of [SM, SP]) for (const x of L > 2.4 ? [-L / 2 + 0.3, L / 2 - 0.3] : [-L / 2 + 0.2, L / 2 - 0.2]) {   // lifting and drag lugs both sides (FG Wilson)
      const u = ux(F, x), z = ht * 0.45;
      F.box(d, u, z - 0.06, 0.03, 0.12, 0, 0.09, 'galv');
      d.cylAx(F.at(u - 0.017, z, 0.05), F.at(u + 0.017, z, 0.05), 0.022, 'steelw');
    }
    if (!box && L <= 6.5) for (const F of [SM, SP]) for (const x of [-L * 0.18, L * 0.18]) {   // forklift pockets through the frame (Aggreko)
      const hp = Math.min(0.1, ht * 0.3);
      F.box(d, ux(F, x), 0.035, 0.26, hp + 0.03, 0, 0.012, 'steelw');
      F.box(d, ux(F, x), 0.05, 0.22, hp, 0.006, 0.008, 'rubber');
    }
    // Fuel fill in a lockable box, contents gauge, vent and the transfer connections, on the -y side at the radiator end
    const xf = L / 2 - Math.min(0.6, L * 0.17), fh = Math.min(0.24, ht - 0.07), fw = Math.min(0.32, L * 0.12), fz = ht - 0.03 - fh;
    SM.box(g, xf, fz, fw, fh, 0, 0.13, 'cab');
    SM.box(d, xf, fz + fh * 0.88, fw + 0.02, fh * 0.12, 0.13, 0.012, 'steelw');   // the lid's hinge line
    SM.out(d, xf + fw * 0.3, fz + fh * 0.5, 0.13, 0.012, 0.011, 'alu');           // its lock
    SM.box(d, xf - fw * 0.1, fz + fh * 0.4, fw * 0.4, fh * 0.18, 0.13, 0.002, 'warn');   // the fuel label
    { const [x, y, z] = SM.at(xf - fw * 0.3, ht - 0.03, 0.065);
      d.cyl(x, y, z, 0.012, 0.09, 'galv'); d.cyl(x, y, z + 0.09, 0.03, 0.025, 'galv', 0.018); }   // vent and its mushroom cap
    dial(g, SM.at(xf - fw / 2 - 0.12, ht * 0.5, 0), [0, -1, 0], Math.min(0.055, ht * 0.18));
    for (const [i, u] of [[0, -W * 0.32], [1, -W * 0.32 + 0.11]]) {   // fuel supply and return for a day tank or a tanker, capped, at the radiator end
      ER.out(d, u, ht * 0.5, 0, 0.07, 0.02, 'galv'); ER.out(d, u, ht * 0.5, 0.07, 0.02, 0.026, i ? 'indC' : 'warn');
    }
    for (const [x, m] of [[-L * 0.05, 'rubber'], [L * 0.12, 'indO']]) {   // lube oil and coolant drains piped to the side rail, valved
      SP.out(d, ux(SP, x), ht * 0.3, 0, 0.06, 0.012, 'galv');
      SP.box(d, ux(SP, x), ht * 0.3 + 0.012, 0.07, 0.014, 0.045, 0.012, m);
    }
    // Earth studs on the frame, each bonded to a riser from the grid
    riser(g, bL / 2 - 0.2, -bW / 2 + 0.3, 0.6); riser(g, -bL / 2 + 0.2, bW / 2 - 0.3, 0.6, -1, 0);
    for (const [F, x, R] of [[SM, L / 2 - 0.1, [bL / 2 - 0.22, -bW / 2 + 0.3, 0.57]], [SP, -L / 2 + 0.1, [-bL / 2 + 0.22, bW / 2 - 0.3, 0.57]]]) {
      const u = ux(F, x), s = F.at(u, 0.09, 0.02);
      F.box(d, u, 0.06, 0.07, 0.06, 0, 0.02, 'brass');
      d.tube([R, [(R[0] + s[0]) / 2, (R[1] + s[1]) / 2, zb + 0.04], s], 0.007, 'cu');
    }

    // ---- The enclosure
    // (in the 3D view a canopy's body stops short of its radiator end, which is open behind the louvre)
    const open = Math.min(0.42, L * 0.14), xo = L / 2 - open;
    if (box) g.box(0, 0, zb + ht, L, W, h, 'cab');
    else {
      g.box(0, 0, zb + ht, L, W, h, 'cab').only2d = true;
      d.box((xo - L / 2) / 2, 0, zb + ht, xo + L / 2, W, h, 'cab');
    }
    /* A door on face F, centred on u, w wide, from z0 up hd; its hinges on its left edge (hinge -1) or its
       right (+1). in: the share of its height a louvre panel fills from the bottom. */
    const door = (F, u, w, z0, hd, hinge, o = {}) => {
      F.box(d, u, z0 - 0.012, w + 0.024, hd + 0.024, 0, 0.006, 'steelw');   // the gap round the leaf
      const leaf = F.box(g, u, z0, w, hd, 0.004, 0.018, 'cab'); if (leaf) leaf.noPlan = 1;
      const nh = hd > 1.3 ? 3 : 2, ue = u + hinge * (w / 2 - 0.01), ul = u - hinge * (w / 2 - 0.09);
      for (let i = 0; i < nh; i++) F.up(d, ue, z0 + hd * (0.1 + 0.8 * i / (nh - 1)) - 0.04, 0.027, 0.08, 0.011, 'steelw');
      const zl = z0 + clamp(1.05 - ht, hd * 0.3, hd * 0.6);   // a lift-and-turn handle and its key, at about 1.1 m
      F.box(d, ul, zl - 0.075, 0.06, 0.15, 0.022, 0.006, 'steelw');
      F.box(d, ul, zl - 0.045, 0.024, 0.09, 0.028, 0.016, 'galv');
      F.out(d, ul, zl + 0.045, 0.022, 0.012, 0.008, 'alu');
      if (o.in > 0 && hd * o.in > 0.25) {
        const lh = hd * o.in - 0.12, lz = z0 + 0.06, endF = Math.abs(F.n[0]) > 0.5;
        F.box(d, u, lz, w - 0.14, lh, 0.022, 0.004, 'fan');   // the opening behind the blades
        const [x, y] = F.at(u, 0, 0.034);
        louvres(g, endF ? 'y' : 'x', endF ? y : x, endF ? x : y, zb + lz, w - 0.16, lh);
      }
      if (o.sign && hd > 0.6) {
        const [x, y, z] = F.at(u, z0 + hd * 0.9, 0.024);
        const S = placard(g, [x, y, z], F.n, Math.min(0.3, w * 0.38), 0.075, 'access');
        F.box(d, u, z0 + hd * 0.9 - S.h / 2, S.w, S.h, 0.022, 0.002, 'sign');
        // and under it the warning that the set starts by itself
        if (hd > 1.0) placard(g, F.at(u, z0 + hd * 0.9 - S.h / 2 - 0.14, 0.024), F.n, Math.min(0.3, w * 0.38), 0.2, 'autostart');
      }
    };
    // The emergency stop: a red mushroom in a yellow guard collar on a yellow plate, outside by the controller
    const estop = (F, u, z) => {
      F.box(d, u, z - 0.06, 0.12, 0.12, 0, 0.012, 'warn');
      F.out(d, u, z, 0.012, 0.03, 0.04, 'warn', 0.036);
      F.out(d, u, z, 0.03, 0.03, 0.016, 'indC');
      F.out(d, u, z, 0.06, 0.018, 0.028, 'indC', 0.03);
    };
    // The controller's door with its viewing window (FG Wilson, Cat)
    const ctrl = (F, u, w, z0, hd) => {
      door(F, u, w, z0, hd, -1);
      F.box(d, u + 0.02, z0 + hd * 0.3, w * 0.66, hd * 0.55, 0.022, 0.006, 'steelw');
      F.box(d, u + 0.02, z0 + hd * 0.33, w * 0.6, hd * 0.49, 0.028, 0.004, 'glass');
    };
    // Beside the controller: the maker's rating plate
    const ratings = (F, u, zp, pw) => placard(g, F.at(u, zp, 0.003), F.n, pw, pw * 0.7, 'np');
    const zf = zb + ht + 0.02;   // the level of the door swings in plan
    const rp = clamp(0.025 + 0.0032 * Math.sqrt(kva), 0.035, 0.16);   // exhaust pipe: about DN80 at 20 kVA, DN250 at 1000 kVA
    const hs = clamp(0.45 + kva / 800, 0.45, 1.1);                     // stack above the roof or silencer
    /* A stack up from zs: a flanged joint, and at the top a hinged rain flap with its counterweight, held a
       little open the way the exhaust holds it (it drops shut when the set stops). */
    const stack = (x, y, zs, len) => {
      g.cyl(x, y, zs, rp, len, 'steel');
      const fj = zs + len * 0.45, zt = zs + len, t = 0.5, hx = x - rp;
      d.cyl(x, y, fj, rp * 1.45, 0.022, 'steelw');
      boltCircle(g, [x, y, fj + 0.022], rp * 1.25, 6, [0, 0, 1], 0.008);
      d.cyl(x, y, zt - 0.04, rp * 1.08, 0.04, 'steel');
      for (const s of [-1, 1]) d.box(hx - 0.01, y + s * rp * 0.55, zt - 0.05, 0.03, 0.01, 0.07, 'galv');   // hinge lugs
      const c = [hx + rp * Math.cos(t), y, zt + 0.01 + rp * Math.sin(t)], nrm = [-Math.sin(t), 0, Math.cos(t)];
      d.cylAx(c, c.map((v, i) => v + nrm[i] * 0.006), rp * 1.08, 'steel');
      const cw = [hx - 0.1 * Math.cos(t), y, zt + 0.01 - 0.1 * Math.sin(t)];
      d.cylAx([hx, y, zt + 0.01], cw, 0.008, 'steelw');   // counterweight arm
      d.sph(cw[0], cw[1], cw[2], 0.022, 'steelw');
    };

    if (!box) {
      // Canopy: cambered roof with a drip rail, a radiator fill hatch, a lifting eye where the set is small
      g.box(0, 0, zb + z1, L + 0.06, W + 0.06, 0.04, 'cab').noPlan = 1;
      g.box(0, 0, zb + z1 + 0.04, L + 0.02, W * 0.55, 0.018, 'cab').noPlan = 1;
      d.box(0, 0, zb + z1 - 0.06, L + 0.05, W + 0.05, 0.02, 'steelw');   // drip rail over the doors
      d.box(0, 0, zb + ht, L + 0.012, W + 0.012, 0.03, 'rubber');      // seal on the tank
      const xh = L / 2 - Math.min(0.35, L * 0.1);
      d.box(xh, -W * 0.15, zb + z1 + 0.04, 0.3, 0.3, 0.015, 'steelw');
      d.box(xh, -W * 0.15, zb + z1 + 0.055, 0.27, 0.27, 0.01, 'cab');   // flush radiator fill cover
      if (kva <= 700 && L <= 6) {   // single-point lift on the beam inside, over the centre of gravity
        const xl = -L * 0.05, zl = zb + z1 + 0.058, k = clamp(W / 1.4, 0.6, 1);
        d.box(xl, 0, zl, 0.24 * k, 0.18 * k, 0.02, 'galv');
        d.box(xl, 0, zl + 0.02, 0.16 * k, 0.025 * k, 0.06 * k, 'galv');
        const pts = []; for (let i = 0; i <= 16; i++) { const a = Math.PI * 2 * i / 16; pts.push([xl + 0.05 * k * Math.cos(a), 0, zl + 0.02 + 0.11 * k + 0.05 * k * Math.sin(a)]); }
        d.tube(pts, 0.014 * k, 'galv');
      }
      // Doors down both sides; those at the alternator end carry the intake louvres
      const dn = Math.max(1, Math.round(L / 1.6)), pitch = L / dn, dw = Math.min(1.0, pitch - 0.2);
      const z0 = ht + 0.07, hd = Math.max(0.3, h - 0.2);
      for (const F of [SM, SP]) for (let i = 0; i < dn; i++) {
        const x = -L / 2 + (i + 0.5) * pitch, hinge = i % 2 ? 1 : -1;
        door(F, ux(F, x), dw, z0, hd, F === SP ? -hinge : hinge, { in: x < -L / 2 + Math.max(1.0, L * 0.4) ? 0.62 : 0, sign: true });
        swing(g, 'x', F === SM ? -W / 2 : W / 2, 0, { a: x - dw / 2, b: x + dw / 2, side: F === SM ? -1 : 1, hinge: hinge < 0 ? 'a' : 'b' }, zf);
      }
      // Alternator end: an intake grille low, the controller's door over it and the emergency stop beside it
      const cw = Math.min(0.8, W * 0.55), ch = Math.min(0.75, h * 0.42), cz = H - 0.12 - ch;
      ctrl(EA, -0.04 * W, cw, cz, ch);
      estop(EA, Math.min(W / 2 - 0.09, cw / 2 - 0.04 * W + 0.12), cz + ch * 0.35);
      const pw = Math.min(0.18, W / 2 - 0.04 * W - cw / 2 - 0.08);
      if (pw >= 0.12) ratings(EA, -0.04 * W - cw / 2 - 0.03 - pw / 2, cz + ch * 0.6, pw);
      const gz = ht + 0.08, gh = cz - 0.1 - gz;
      if (gh > 0.15) {
        const n = Math.max(2, Math.round(gh / 0.075));
        EA.box(g, 0, gz, W * 0.8, gh, 0, 0.022, 'steelw').noPlan = 1;
        EA.box(d, 0, gz + 0.03, W * 0.76, gh - 0.06, 0.022, 0.003, 'fan');
        for (let i = 0; i < n; i++) EA.box(d, 0, gz + (i + 0.36) * gh / n, W * 0.76, gh * 0.28 / n, 0.022, 0.022, 'galv');
      }
      /* Radiator end: the discharge louvre, and behind it the radiator's tubes and the engine's fan in
         its shroud, blowing out through them (the fan drawn in plan) */
      const rz = ht + 0.08, rh = h - 0.22, rw = W * 0.82, Rf = Math.min(0.4, W * 0.33, h * 0.4);
      Object.assign(ER.box(g, 0, rz - 0.03, rw + 0.06, rh + 0.06, 0, 0.012, 'steelw') || {}, { noPlan: 1, only2d: true });
      { const [x, y] = ER.at(0, 0, 0.03), k = g.p.length; louvres(g, 'y', y, x, zb + rz, rw, rh); g.p.slice(k).forEach(q => { q.only2d = true; }); }
      circle(g, L / 2 - 0.45, 0, zb + z1 + 0.1, Rf);
      const side = (W - rw) / 2, zr0 = zb + rz, zm = zr0 + rh / 2, xe = L / 2;
      for (const s of [-1, 1]) {
        d.box(xo + open / 2, s * (W - side) / 2, zb + ht, open, side, h, 'cab');
        d.box(xe + 0.006, s * (rw / 2 + 0.015), zr0 - 0.03, 0.012, 0.03, rh + 0.06, 'steelw');
      }
      d.box(xo + open / 2, 0, zb + ht, open, rw, rz - ht, 'cab');
      d.box(xo + open / 2, 0, zr0 + rh, open, rw, zb + z1 - zr0 - rh, 'cab');
      for (const z of [zr0 - 0.03, zr0 + rh]) d.box(xe + 0.006, 0, z, 0.012, rw, 0.03, 'steelw');
      d.box(xo + 0.003, 0, zr0, 0.006, rw, rh, 'rubber');
      // Louvre: thin blades on two mullions, open enough to see through
      const nb = Math.max(3, Math.round(rh / 0.095));
      for (let i = 0; i < nb; i++) d.box(xe - 0.006, 0, zr0 + (i + 0.5) * rh / nb - 0.006, 0.05, rw, 0.012, 'galv');
      for (const s of [-1, 1]) d.box(xe - 0.012, s * rw / 6, zr0, 0.02, 0.014, rh, 'galv');
      // Radiator: its tanks top and bottom and the tubes between
      const xc = xe - open * 0.3, nt = Math.round(rw / 0.055);
      for (const z of [zr0, zr0 + rh - 0.05]) d.box(xc, 0, z, 0.06, rw, 0.05, 'fan');
      for (let i = 0; i <= nt; i++) d.box(xc, (i / nt - 0.5) * (rw - 0.02), zr0 + 0.05, 0.03, 0.008, rh - 0.1, 'steelw');
      // The fan: its shroud, the belt-driven shaft it runs on
      const xs = xo + open * 0.36, R = Math.min(Rf, rh / 2 - 0.05, rw / 2 - 0.05) - TIP, w = Math.min(open * 0.3, R * 0.4);
      if (R > 0.08) {
        g.rotor([xs, 0, zm], [-1, 0, 0], { r: R, rh: R * 0.24, n: R > 0.3 ? 7 : 6, w, ph: 0.3 }, 'galv');
        d.rev([xs - w * 0.6, 0, zm], [1, 0, 0], [[0, R + TIP + 0.004], [w * 1.2, R + TIP + 0.004], [w * 1.2, R + TIP], [0, R + TIP], [0, R + TIP + 0.004]], 'fan', 40);
        d.cylAx([xo, 0, zm], [xs - w / 2 - 0.004, 0, zm], R * 0.12, 'steelw');
        d.cylAx([xs - w / 2 - 0.03, 0, zm], [xs - w / 2 - 0.006, 0, zm], R * 0.22, 'steelw');
      }
      // The silencer is inside, over the engine: only the outlet comes up through the roof, in a flashing collar
      const xr = L / 2 - Math.min(0.9, L * 0.22), yr = W * 0.18, zr = zb + z1 + 0.04;
      d.cyl(xr, yr, zr, rp * 2.1, 0.05, 'cab', rp * 1.3);
      stack(xr, yr, zr, hs);
    } else {
      // Container: ISO corner posts, castings and rails; corrugated walls between the doors and louvres
      const zc = zb + ht, cp = 0.15;
      g.box(0, 0, zb + z1, L, W, 0.02, 'cab').noPlan = 1;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        d.box(sx * (L / 2 - cp / 2), sy * (W / 2 - cp / 2), zc, cp + 0.01, cp + 0.01, h, 'cab');
        for (const z of [zc, zc + h - 0.118]) {
          d.box(sx * (L / 2 - 0.089), sy * (W / 2 - 0.081), z, 0.188, 0.172, 0.118, 'steelw');
          d.box(sx * (L / 2 + 0.006), sy * (W / 2 - 0.081), z + 0.03, 0.002, 0.065, 0.06, 'rubber');
          d.box(sx * (L / 2 - 0.089), sy * (W / 2 + 0.006), z + 0.03, 0.08, 0.002, 0.06, 'rubber');
        }
      }
      for (const z of [zc, zc + h - 0.1]) {
        for (const sy of [-1, 1]) d.box(0, sy * (W / 2 + 0.005), z, L - 0.36, 0.02, 0.1, 'cab');
        d.box(L / 2 + 0.005, 0, z, 0.02, W - 0.34, 0.1, 'cab');
      }
      // Side openings: a personnel door (two on a 40 ft), intake louvres along the alternator half
      const lw = Math.min(1.2, L * 0.3), pw = 0.9, ph = Math.min(2.0, h - 0.35), lz = 0.25, lh = Math.min(h - 0.6, 2.0);
      const doorsAt = (L > 9 ? [-L * 0.08, L * 0.3] : [L * 0.08]).filter(x => Math.abs(x) + pw / 2 < L / 2 - 0.3);
      const louvAt = [];
      for (let x = -L / 2 + 0.5 + lw / 2; x + lw / 2 < Math.min(-L / 2 + Math.max(lw + 0.6, L * 0.45), L / 2 - cp - 0.05); x += lw + 0.3) {
        if (!doorsAt.some(xd => x + lw / 2 > xd - pw / 2 - 0.15 && x - lw / 2 < xd + pw / 2 + 0.15)) louvAt.push(x);
      }
      for (const F of [SM, SP]) {
        const taken = [];
        for (const x of doorsAt) {
          door(F, ux(F, x), pw, ht + 0.1, ph, F === SM ? 1 : -1, { sign: true });
          F.box(d, ux(F, x), ht + 0.1 + ph + 0.02, pw + 0.1, 0.03, 0, 0.06, 'cab');   // rain hood over it
          swing(g, 'x', F === SM ? -W / 2 : W / 2, 0, { a: x - pw / 2, b: x + pw / 2, side: F === SM ? -1 : 1, hinge: 'b' }, zf);
          taken.push([x - pw / 2 - 0.1, x + pw / 2 + 0.1]);
        }
        for (const x of louvAt) {
          const u = ux(F, x);
          F.box(g, u, ht + lz, lw + 0.08, lh + 0.08, 0, 0.015, 'steelw').noPlan = 1;
          F.box(d, u, ht + lz + 0.04, lw, lh, 0.015, 0.003, 'fan');
          const [xx, yy] = F.at(u, 0, 0.035);
          louvres(g, 'x', xx, yy, zb + ht + lz + 0.04, lw, lh);
          F.box(d, u, ht + lz + lh + 0.08, lw + 0.16, 0.04, 0, 0.1, 'cab');   // weather hood
          taken.push([x - lw / 2 - 0.05, x + lw / 2 + 0.05]);
        }
        if (F === SM && doorsAt.length) {   // the controller, reached from outside beside the first door, and the emergency stop
          const cwc = 0.6, xa = doorsAt[0] + pw / 2 + 0.15, xcc = xa + cwc / 2, chc = Math.min(0.8, h - 1.3);
          if (xcc + cwc / 2 + 0.3 < L / 2 - cp && chc > 0.3) {
            ctrl(F, xcc, cwc, ht + 1.0, chc);
            estop(F, xcc + cwc / 2 + 0.15, ht + 1.25);
            if (h >= 1.9) ratings(F, ux(F, xcc + cwc / 2 + 0.15), ht + 1.55, 0.15);
            taken.push([xa - 0.05, xcc + cwc / 2 + 0.25]);
          } else if (xa + 0.12 < L / 2 - cp) { estop(F, xa + 0.06, ht + 1.2); taken.push([xa - 0.05, xa + 0.15]); }
        }
        // Trapezoidal corrugation at the ISO 278 mm pitch, between the posts and round the openings
        for (let x = -L / 2 + cp + 0.14; x < L / 2 - cp - 0.06; x += 0.278) if (!taken.some(([a, b]) => x + 0.06 > a && x - 0.06 < b)) F.box(d, ux(F, x), ht + 0.1, 0.07, h - 0.2, 0, 0.03, 'cab');
      }
      for (let y = -W / 2 + cp + 0.14; y < W / 2 - cp - 0.06; y += 0.278) ER.box(d, y, ht + 0.1, 0.07, h - 0.2, 0, 0.03, 'cab');
      // Alternator end: ISO cargo doors, four locking bars with their cam keepers and handles
      const wl = (W - 2 * cp) / 2, dz0 = ht + 0.1, dh = h - 0.2;
      for (const s of [-1, 1]) {
        const uc = s * wl / 2;
        const leaf = EA.box(g, uc, dz0, wl - 0.02, dh, 0, 0.02, 'cab'); if (leaf) leaf.noPlan = 1;
        for (let x = -wl / 2 + 0.12; x < wl / 2 - 0.08; x += 0.278) EA.box(d, uc + x, dz0 + 0.12, 0.07, dh - 0.24, 0.02, 0.025, 'cab');
        for (const f of [0.08, 0.36, 0.64, 0.92]) EA.box(d, s * (wl - 0.02), dz0 + dh * f - 0.05, 0.05, 0.1, 0.02, 0.03, 'steelw');   // hinges
        for (const f of [0.25, 0.75]) {
          const u = uc + s * (f - 0.5) * wl * 0.8;
          EA.up(d, u, dz0 - 0.02, 0.06, dh + 0.04, 0.014, 'galv');
          for (const z of [dz0 + 0.01, dz0 + dh - 0.03]) EA.box(d, u, z, 0.06, 0.04, 0.04, 0.03, 'steelw');
          EA.box(d, u + s * 0.08, dz0 + Math.min(1.1, dh * 0.45), 0.16, 0.03, 0.06, 0.025, 'galv');
        }
      }
      swing(g, 'y', -L / 2, 0, { a: -wl, b: wl, leaves: 2, side: -1 }, zf);
      // Roof: the radiator lies under a hood at the radiator end and blows up through it
      const Lr = Math.min(3.0, L * 0.3), hr = Math.min(0.6, h * 0.2), xrh = L / 2 - 0.25 - Lr / 2, zr = zb + z1 + 0.02;
      const wh = W - 0.3, tw = 0.04;
      g.box(xrh, 0, zr, Lr, wh, hr, 'cab').only2d = true;
      for (const s of [-1, 1]) {
        d.box(xrh, s * (wh - tw) / 2, zr, Lr, tw, hr, 'cab');
        d.box(xrh + s * (Lr - tw) / 2, 0, zr, tw, wh - 2 * tw, hr, 'cab');
      }
      // Open at the top under a grille of flat bars: the radiator core lying in the hood, the electric fans over it
      const Rc = Math.max(0.1, Math.min(0.9, (W - 0.5) / 2, Lr / 2 - 0.05)), nf = Lr > 2.4 ? 2 : 1, xs = Array.from({ length: nf }, (_, i) => xrh + (i - (nf - 1) / 2) * Lr / nf);
      circle(g, xrh, 0, zr + hr + 0.05, Rc);
      d.box(xrh, 0, zr, Lr - 2 * tw, wh - 2 * tw, hr * 0.3, 'fan');
      for (let i = 0, n = Math.round(Lr / 0.12); i < n; i++) d.box(xrh - Lr / 2 + (i + 0.5) * Lr / n, 0, zr + hr * 0.3, 0.012, wh - 0.1, 0.02, 'steelw');
      for (let i = 0, n = Math.max(3, Math.round((Lr - 0.1) / 0.13)); i < n; i++) d.box(xrh - (Lr - 0.1) / 2 + (i + 0.5) * (Lr - 0.1) / n, 0, zr + hr - 0.012, 0.012, wh - 2 * tw, 0.03, 'galv');
      for (const s of [-1, 0, 1]) d.box(xrh, s * wh / 4, zr + hr - 0.02, Lr - 2 * tw, 0.012, 0.012, 'galv');
      const R = Math.min(Rc, Lr / nf / 2 - 0.1) - TIP, w = Math.min(hr * 0.3, R * 0.35), zf2 = zr + hr * 0.66;
      if (R > 0.08) xs.forEach((x, i) => {
        g.rotor([x, 0, zf2], [0, 0, -1], { r: R, rh: R * 0.2, n: 7, w, ph: i }, 'galv');
        d.rev([x, 0, zf2 - w * 0.6], [0, 0, 1], [[-0.02, R + TIP + 0.03], [0, R + TIP], [w * 1.2, R + TIP], [w * 1.2, R + TIP + 0.02], [0, R + TIP + 0.02], [-0.02, R + TIP + 0.03]], 'fan', 44);
        d.cyl(x, 0, zr + hr * 0.3, R * 0.17, zf2 - w / 2 - 0.006 - zr - hr * 0.3, 'steelw');              // motor
        d.box(x, 0, zr + hr * 0.34, 0.05, wh - 2 * tw, hr * 0.09, 'steelw');                             // on its beam
      });
      // Silencers on saddles on the roof (two above 1800 kVA, one for each bank of a V engine), the stack at their radiator end
      const ns = kva > 1800 ? 2 : 1, rs = Math.min(rp * 2.3, W * 0.2), x1 = xrh - Lr / 2 - 0.25;
      const Ls = Math.min(3.2, Math.max(1.0, L * 0.28), x1 + L / 2 - 0.2), x0 = x1 - Ls;
      for (let k = 0; k < ns; k++) {
        const y = ns > 1 ? (k ? 1 : -1) * W * 0.22 : 0, zs = zr + 0.12 + rs, xo = x1 - rp - 0.05;
        if (Ls < 0.5) { stack(x1, y, zr, hs + rs); continue; }
        g.cylAx([x0, y, zs], [x1, y, zs], rs, 'steel');
        for (const f of [0.18, 0.82]) {
          const x = x0 + f * Ls;
          d.box(x, y, zr, 0.12, rs * 1.6, 0.12 + rs * 0.6, 'galv');
          d.cylAx([x - 0.03, y, zs], [x + 0.03, y, zs], rs + 0.008, 'steelw');
        }
        for (const x of [x0, x1]) d.cylAx([x - 0.012, y, zs], [x + 0.012, y, zs], rs + 0.015, 'steel');   // the end plates' rolled seams
        g.cylAx([x0 + Math.min(0.25, Ls * 0.2), y, zr], [x0 + Math.min(0.25, Ls * 0.2), y, zs - rs * 0.6], rp * 0.9, 'steel');   // from the engine up into it
        g.cyl(xo, y, zs, rp, rs * 0.7, 'steel');
        stack(xo, y, zs + rs * 0.7, hs);
      }
    }
    return { prims: g.p, term: {}, foot: { x: bL / 2, y: bW / 2 } };
  },
});
