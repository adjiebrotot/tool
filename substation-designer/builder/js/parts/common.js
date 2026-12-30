/* Shared pieces of the component library: the registry every part file adds to, the
   interpolation tables, structures and parameter helpers more than one component uses. */

import { Detail, hatch, bolt, bolts } from './detail.js';
import { Geo, insR, span, sheds } from '../geo.js';
import { plate, gusset, steel, upn } from './shapes.js';
import { classOf, clearanceN } from '../classes.js';
export { Geo, insR, span, classOf, clearanceN };

export const r2 = v => Math.round(v * 100) / 100;

// Linear interpolation of a [Um, ...values] table at Um.
export function interp(rows, Um) {
  if (Um <= rows[0][0]) return rows[0].slice(1);
  for (let i = 1; i < rows.length; i++) {
    if (Um <= rows[i][0]) {
      const a = rows[i - 1], b = rows[i], t = (Um - a[0]) / (b[0] - a[0]);
      return a.slice(1).map((v, j) => v + (b[j + 1] - v) * t);
    }
  }
  return rows[rows.length - 1].slice(1);
}
/* Disconnector column spacing A, overall height B and insulator height C (mm) by Um (kV). C is
   the IEC 60273 / IEC 62231 station post the makers fit, the same for a disconnector and an
   earthing switch at one insulation level: 770 mm at 72.5 kV, 1500 at 145, 2300 at 245, 2650 at
   300 (its 850 kV switching impulse), 3150 at 362, 3650 at 420 (LIWL 1425 kV), 4400 at 550 (EGP
   SGF, Hapam SSBIII and GSSB, Hitachi Energy SDF). */
export const DS_CB = [[36, 700, 1000, 450], [72.5, 1000, 1400, 770], [123, 1500, 1813, 1220], [145, 1700, 2093, 1500], [170, 2000, 2261, 1700], [245, 2600, 3131, 2300], [300, 2600, 3481, 2650], [362, 3300, 4080, 3150], [420, 4100, 5007, 3650], [550, 5200, 6000, 4400]];
export const DS_DB = [[36, 950, 795, 500], [72.5, 1500, 1326, 1000], [123, 1800, 1744, 1150], [145, 2130, 1917, 1430], [170, 2450, 2417, 1800], [245, 3200, 2980, 2500], [300, 3200, 2980, 2500], [420, 5280, 4595, 3500], [550, 6600, 5700, 4400]];
/* A knee type's column spacing (mm) by Um, over its three columns, the operating insulator's to the
   fixed contact's: 1920 mm at 126 kV and 5760 mm at 550 kV (GE GW11A). At 245 to 420 kV between the
   GW11A's (3125, 4200 and 4760 mm at 252, 363 and 420 kV) and the Coelme OH's, whose shields either
   side of the break take some of the gap. From its hinge column that is 3.1, 3.8, 4.1, 4.5 and 5.2 m
   at 245, 300, 362, 420 and 550 kV, where the makers have 2.6 to 3.3, 3.0 to 4.2, 3.5 to 4.2, 4.0 to
   4.6 and 4.8 to 5.4 m (Hapam VKSBIII, GE Vernova SPO, Coelme OH; 4.0 m in IPTO's specification
   TD-63 at 420 kV). Under 123 kV, where no maker's table was found, on the class's own isolating
   distance. */
export const DS_KN = [[36, 950], [72.5, 1350], [123, 1920], [145, 2150], [170, 2450], [245, 3500], [300, 4200], [362, 4500], [420, 5000], [550, 5760]];

/* ---- Structures ------------------------------------------------------------------------
   Equipment stands on galvanised steel supports bolted to concrete plinths that stand a little
   proud of the finished ground level. A support either carries the three poles on one frame
   (two legs at the ends of the phase row and a beam across them, the way a breaker or a
   disconnector is mounted on a "common" structure) or gives each pole its own column. The legs
   are lattice (the angle-iron towers most AIS yards use) or tubular steel. */
export const PLINTH = 0.2;
export function legR(h) { return 0.09 + 0.014 * h; }
export function legW(h) { return Math.min(0.5, Math.max(0.3, 0.22 + 0.045 * h)); }
// A concrete plinth (foundation pier) seen above ground: w square, h high.
export function pad(g, x, y, w = 0.8, h = 0.15) { g.box(x, y, 0, w, w, h, 'conc'); }
/* An earth riser: a copper strip from the earth grid (0.6 m down) up the face of a leg, bolted to
   it at zTop. (dx, dy) is the side of the leg it runs up. 3D only: on a plan it is a dot. */
export function riser(g, x, y, zTop, dx = 1, dy = 0) {
  const a = g.box(x, y, -0.6, Math.abs(dx) ? 0.008 : 0.04, Math.abs(dx) ? 0.04 : 0.008, zTop + 0.6, 'cu');
  a.earthTail = true;
  const b = g.box(x - dx * 0.02, y - dy * 0.02, zTop - 0.06, 0.05, 0.05, 0.06, 'brass');
  for (const q of [a, b]) if (q) q.only3d = true;
}
// A flat bolted palm with a pair of fixings each side of the conductor.
// The hardware is illustrative. Bolt centres are not a drilling template.
export function palm(g, x0, y, z, dx, w = 0.12) {
  g.box(x0 + dx / 2, y, z - 0.0125, Math.abs(dx), w, 0.025, 'alu').only2d = true;
  const L = Math.abs(dx), e = Math.min(0.012, w * 0.12), at = [], holes = [];
  for (const f of [0.42, 0.82]) for (const side of [-1, 1]) { at.push([x0 + dx * f, y + side * w * 0.29]); holes.push([L * f, side * w * 0.29, 0.008]); }
  plate(g, [x0, y, z - 0.0125], [0, 0, 1], [[0, -w / 2], [L - e, -w / 2], [L, -w / 2 + e], [L, w / 2 - e], [L - e, w / 2], [0, w / 2]], 0.025, 'alu', { u: [Math.sign(dx), 0, 0], holes });
  bolts(g, at.map(p => [...p, z + 0.0125]));
  bolts(g, at.map(p => [...p, z - 0.0125]), [0, 0, -1]);
}

// Four holding-down studs with heavy washers and nuts, the thread standing proud. Keep the small
// hardware off general arrangement sheets, where it would obscure the plate.
export function anchors(g, x, y, z, w, d = w) {
  const at = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) at.push([x + sx * (w / 2 - 0.045), y + sy * (d / 2 - 0.045), z]);
  bolts(g, at, [0, 0, 1], 0.021);
  for (const [X, Y] of at) g.cyl(X, Y, z + 0.024, 0.012, 0.022, 'galv').only3d = true;
}
// Four tapered ribs between the tubular leg and the welded base plate.
function gussets(g, x, y, r) {
  const z = PLINTH + 0.03;
  for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) gusset(g, [x + ux * (r - 0.004), y + uy * (r - 0.004), z], [ux * 0.1, uy * 0.1, 0], [0, 0, 0.18], 0.012);
}
/* A single column from the plinth to h: a tapered steel tube on a base plate with a cap plate
   on top (style 'tube'), or a square lattice tower (style 'lattice'). Gives back its half width. */
export function pedestal(g, x, y, h, style = 'tube', r) {
  if (style === 'lattice') {
    const w = legW(h);
    pad(g, x, y, w + 0.5, PLINTH);
    g.box(x, y, PLINTH, w + 0.14, w + 0.14, 0.03, 'steel');
    anchors(g, x, y, PLINTH + 0.03, w + 0.14);
    g.lat([x, y, PLINTH + 0.03], [x, y, h - 0.03], w);
    g.box(x, y, h - 0.03, w + 0.1, w + 0.1, 0.03, 'steel');
    riser(g, x + w / 2 + 0.01, y + w / 2 - 0.05, PLINTH + 0.35);
    return w / 2;
  }
  const rr = r || legR(h);
  pad(g, x, y, Math.max(0.7, rr * 2 + 0.45), PLINTH);
  g.box(x, y, PLINTH, rr * 2 + 0.22, rr * 2 + 0.22, 0.03, 'steel');
  anchors(g, x, y, PLINTH + 0.03, rr * 2 + 0.22);
  gussets(g, x, y, rr);
  g.cyl(x, y, PLINTH + 0.03, rr, h - PLINTH - 0.06, 'steel', rr * 0.82);
  g.box(x, y, h - 0.03, rr * 2 + 0.12, rr * 2 + 0.12, 0.03, 'steel');
  riser(g, x + rr + 0.01, y, PLINTH + 0.35);
  return rr;
}
/* The support for a row of three poles, at each x in xs, with its top (the face the equipment
   bolts to) at h. Common: two legs just outside the outer phases and a beam (a steel channel)
   across them, knee braced; with more than one x the frames are tied together along the bay.
   Individual: a column under each pole (dx moves pole k along x; r sets a tube's radius). Beam: one across
   the whole bay (overBeam). Gives back null for
   individual supports, else { y0, y1, w } (the leg centre lines and the leg width) and face and web,
   how far the beam's sides and its channels' webs are from its line (truss, of the beam across the bay: number-plates.js). */
export function support(g, ctx, P, xs, h, dx, r) {
  const ph = ctx.ph, off = dx || ph.map(() => 0);
  const indiv = P.support === 'individual';
  const style = P.supStyle || (indiv ? 'tube' : 'lattice');
  if (indiv) {
    ph.forEach((y, k) => xs.forEach(x => pedestal(g, x + off[k], y, h, style, r)));
    return null;
  }
  if (P.support === 'beam') return overBeam(g, ctx, xs, h, style, P.post !== false);
  const w = style === 'lattice' ? legW(h) : 2 * legR(h);
  const y0 = Math.min(...ph) - 0.45 - w / 2, y1 = Math.max(...ph) + 0.45 + w / 2;
  const bd = h > 4 ? 0.3 : 0.22, zl = h - bd, width = Math.max(0.2, w * 0.7), S = upn(bd), gap = Math.max(0.03, width / 2 - S[1][0]);
  for (const x of xs) {
    for (const y of [y0, y1]) {
      if (style === 'lattice') {
        pad(g, x, y, w + 0.5, PLINTH);
        g.box(x, y, PLINTH, w + 0.14, w + 0.14, 0.03, 'steel');
        anchors(g, x, y, PLINTH + 0.03, w + 0.14);
        g.lat([x, y, PLINTH + 0.03], [x, y, zl], w);
      } else {
        pad(g, x, y, w + 0.45, PLINTH);
        g.box(x, y, PLINTH, w + 0.22, w + 0.22, 0.03, 'steel');
        anchors(g, x, y, PLINTH + 0.03, w + 0.22);
        gussets(g, x, y, w / 2);
        g.cyl(x, y, PLINTH + 0.03, w / 2, zl - PLINTH - 0.03, 'steel', w * 0.41);
      }
      riser(g, x + w / 2 + 0.01, y, PLINTH + 0.35);   // each leg bonded to the grid
      // Knee brace from the leg to the beam
      const s = y === y0 ? 1 : -1, kb = Math.min(0.7, zl * 0.25);
      g.cylAx([x, y + s * w / 2, zl - kb], [x, y + s * (w / 2 + kb), zl], 0.025, 'steel');
      // (bolted to a plate across a lattice leg's face, and to one under the beam's two channels)
      const pl = new Detail(g);
      if (style === 'lattice') pl.box(x, y + s * (w / 2 + 0.005), zl - kb - 0.08, w, 0.01, 0.16, 'steel');
      pl.box(x, y + s * (w / 2 + kb), zl - 0.012, Math.max(0.2, w * 0.7), 0.14, 0.012, 'steel');
    }
    const Y = (y0 + y1) / 2, length = y1 - y0 + w + 0.1;
    g.box(x, Y, zl, width, length, bd, 'steel').only2d = true;
    // Two channels back to back, with batten plates across them under each pole and on the legs
    const d = new Detail(g);
    for (const s of [-1, 1]) steel(g, [x + s * gap, Y - s * length / 2, zl + bd / 2], [x + s * gap, Y + s * length / 2, zl + bd / 2], S.map(v => [-v[0], v[1]]).reverse(), [0, 0, 1], 'steel');
    for (const y of [y0, ...ph, y1]) {
      const leg = y === y0 || y === y1;
      d.box(x, y, zl + 0.02, 2 * gap, 0.012, bd - 0.04, 'steel');
      d.box(x, y, leg ? zl - 0.012 : h - 0.008, width, leg ? w + 0.06 : 0.16, 0.012, 'steel');
      if (leg) bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [x + a * (gap + (width / 2 - gap) * 0.55), y + b * w * 0.4, zl + 0.016])), [0, 0, 1], 0.015);
    }
  }
  if (xs.length > 1) {
    const xa = Math.min(...xs), xb = Math.max(...xs), zt = zl - Math.min(0.9, zl * 0.3);
    for (const y of [y0, y1]) style === 'lattice' ? g.lat([xa + w / 2, y, zt], [xb - w / 2, y, zt], Math.min(0.25, w * 0.6)) : g.cylAx([xa, y, zt], [xb, y, zt], 0.05, 'steel');
  }
  return { y0, y1, w, bd, face: gap + S[1][0], web: gap };
}
/* A support with nothing under the poles: a lattice beam right across the bay from a leg on one
   column line to a leg on the other, the poles on saddles across the beam. The ground below stays
   clear, for a breaker under a disconnector as in a box or rack structure; the next bay's beam
   lands on the same leg. in: the leg's inner face is the side a mechanism hangs on (x, its line). */
function overBeam(g, ctx, xs, h, style, post) {
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, spread = Math.max(...xs) - Math.min(...xs), half = (ctx.W || 2 * (Math.max(...ctx.ph) + 1)) / 2;
  // (on a rack: two channels between its column lines, which the rack's own cross beams carry; a
  // post under one end for the mechanism of what stands on it)
  if (ctx.c && ctx.c.busType === 'rack') {
    const pw = 0.09, two = spread > 0.4, xx = two ? [Math.min(...xs), Math.max(...xs)] : [x];
    for (const q of xx) g.box(q, 0, h - 0.12, 0.09, 2 * half, 0.12, 'steel');
    if (two) for (const y of [-half + 0.12, ...ctx.ph, half - 0.12]) g.box(x, y, h - 0.1, spread, 0.07, 0.08, 'steel');
    if (two && post) { const n0 = g.p.length; pad(g, x, half - 0.12, 0.3, PLINTH); g.box(x, half - 0.12, PLINTH, pw, pw, h - 0.12 - PLINTH, 'steel'); for (const q of g.p.slice(n0)) q.foot = 'm'; }
    return { y0: -half + 0.12, y1: half - 0.12, w: pw, bd: 0.12, x, in: true, truss: { x, face: (two ? spread / 2 : 0) + 0.045, z: h - 0.06, d: 0.12 } };
  }
  const w = style === 'lattice' ? Math.max(legW(h), 0.4) : 2 * legR(h), bw = Math.max(0.45, Math.min(1.2, spread * 0.45)), bd = Math.min(0.9, Math.max(0.4, half / 8)), sd = 0.16, zt = h - sd, zl = zt - bd;
  for (const y of [-half, half]) {
    const n0 = g.p.length;
    if (style === 'lattice') {
      pad(g, x, y, w + 0.5, PLINTH);
      g.box(x, y, PLINTH, w + 0.14, w + 0.14, 0.03, 'steel');
      anchors(g, x, y, PLINTH + 0.03, w + 0.14);
      g.lat([x, y, PLINTH + 0.03], [x, y, zt], w);
    } else {
      pad(g, x, y, w + 0.45, PLINTH);
      g.box(x, y, PLINTH, w + 0.22, w + 0.22, 0.03, 'steel');
      anchors(g, x, y, PLINTH + 0.03, w + 0.22);
      gussets(g, x, y, w / 2);
      g.cyl(x, y, PLINTH + 0.03, w / 2, zt - PLINTH - 0.03, 'steel', w * 0.41);
    }
    riser(g, x + w / 2 + 0.01, y, PLINTH + 0.35);
    for (const q of g.p.slice(n0)) q.foot = y < 0 ? 'a' : 'b';   // (one column with what stands in the same place: layout.js shareLegs)
    g.box(x, y, zt - 0.03, Math.max(w, bw) + 0.12, w + 0.12, 0.03, 'steel');
  }
  // Two trusses side by side, tied across at the legs and under each pole
  const e = bw / 2 - 0.1, chord = bd * 0.94;
  for (const s of [-1, 1]) g.lat([x + s * e, -half + w / 2, zl + bd / 2], [x + s * e, half - w / 2, zl + bd / 2], chord > 0.45 ? 0.45 : chord);
  const sw = 0.2, len = Math.max(bw, spread + 0.3);
  for (const y of ctx.ph) for (const s of spread > 0.4 ? [-1, 1] : [0]) g.box(x, y + s * 0.13, zt, len, spread > 0.4 ? 0.1 : sw, sd, 'steel');
  const cs = Math.min(0.45, chord);
  return { y0: -half, y1: half, w, bd: 0.3, x, in: true, truss: { x, face: e + cs / 2, z: zl + bd / 2, d: cs } };
}
/* An outdoor control or operating mechanism cabinet: a steel box (w along x, d along y, h high,
   from z up) with a rain hood over it. */
export function cabinet(g, x, y, z = 0.9, w = 0.6, d = 0.45, h = 1.1, door = true) {
  g.box(x, y, z, w, d, h, 'cab');
  if (door) hatch(g, [x, y - d / 2, z + h * 0.04], [0, -1, 0], w * 0.93, h * 0.9);
  new Detail(g).box(x, y, z + h - 0.015, w + 0.04, d + 0.04, 0.015, 'steelw');
  g.box(x, y, z + h, w + 0.06, d + 0.06, 0.04, 'cab');
}

/* ---- Parameter helpers ------------------------------------------------------------------- */
export const SUPPORT = { k: 'support', label: 'Support structure', opts: [['common', 'Common, one for three phases'], ['individual', 'One per phase']] };
// The same with the poles carried overhead (overBeam), for what may stand on a rack's steel
export const SUPPORT_UP = { k: 'support', label: SUPPORT.label, opts: [...SUPPORT.opts, ['beam', 'Beam across the bay, clear below']], tip: 'The beam\u2019s legs stand on the bay\u2019s column lines, so a breaker can go under it. Set the support height to suit.' };
// On a rack (a yard's busType) what it carries stands clear over the breakers
export const upH = c => c.busType === 'rack' ? Math.round((c.sup + 1) * 100) / 100 : c.sup;
export const SUPH = { k: 'supH', label: 'Support height', unit: 'm', min: 1, max: 20, step: 0.05, def: c => c.sup, tip: (P, c) => 'To the base of the insulation. At least ' + (c && c.basis === 'au' ? '2.44 m (AS 2067)' : '2.25 m (IEC 61936-1)') + ' where people walk.' };
export const SUPSTYLE = { k: 'supStyle', label: 'Support steel', opts: [['lattice', 'Lattice'], ['tube', 'Tubular']], def: (c, P) => P.support === 'individual' || c.basis === 'au' ? 'tube' : 'lattice', tip: (P, c) => c && c.basis === 'au' ? 'Australian utilities ask for tubular steel without bracing.' : '' };
export const MAT = { k: 'mat', label: 'Insulation', opts: [['porc', 'Porcelain'], ['poly', 'Composite (silicone)']], def: () => 'porc' };

/* A switch's normal state, the one every drawing shows: the single line diagram's symbol, the
   blade drawn solid in the plan and the sections (the other position dashed), the 3D model, and
   N.O. or N.C. by its tag where it stands other than its kind usually does. Breakers and
   disconnectors are closed in service unless set open (a normally open bus section, bypass or
   standby feeder); earthing switches are open. Saved designs carry no state and keep these. */
export const SWITCH_STATE = { cb: 'closed', cbdt: 'closed', ds: 'closed', es: 'open', hyb: 'closed' };
export const STATE = type => ({
  k: 'state', label: 'Normally', opts: [['closed', 'Closed'], ['open', 'Open']], def: () => SWITCH_STATE[type],
  tip: type === 'es' ? 'Marked N.C. on the drawings when closed.' : 'Marked N.O. on the drawings when open.',
});
// The normal state of an element, from what the reader set or its kind's default; null for a non-switch
export function stateOf(el) {
  const d = el && SWITCH_STATE[el.type];
  if (!d) return null;
  const v = el.P && el.P.state;
  return v === 'open' || v === 'closed' ? v : d;
}
// N.O. or N.C. where the state is not the kind's usual one, else ''
export function stateTag(el) {
  const s = stateOf(el);
  return !s || s === SWITCH_STATE[el.type] ? '' : s === 'open' ? 'N.O.' : 'N.C.';
}

/* ---- Bay equipment ------------------------------------------------------------------------ */

export const DEFS = {};
export function def(o) {
  const hasHousing = o.params.some(p => p.k === 'mat') || ['gantry', 'tx', 'tx3', 'reactor', 'aux', 'ner', 'capbank'].includes(o.type);
  if (hasHousing) {
    const string = o.type === 'gantry';
    o.params.push({
      k: 'shedPitch', label: string ? 'Disc spacing' : 'Shed pitch', unit: 'mm', min: 40, max: 200, step: 1,
      def: (c, P) => string ? (P.ins === 'poly' ? 55 : 146) : P.mat === 'poly' ? 50 : 65,
      when: P => (o.type !== 'lt' || P.mount === 'post')
        && (o.type !== 'aux' || P.mount === 'pole' || P.hvTerm === 'bush')
        && (o.type !== 'ner' || P.entry === 'bush' || (P.entry === 'auto' && P.un > 11)),
      tip: 'Changes the drawn profile only.'
    });
    const build = o.build;
    o.build = function (P, ctx) {
      const out = build.call(this, P, ctx);
      const d = new Detail({ p: out.prims });
      for (const q of out.prims) {
        if (q.k !== 'ins' || q.len < 0.2) continue;
        if (P.shedPitch && (string || q.m !== 'glass' && !q.disc)) q.n = sheds(q.len, P.shedPitch);
        // Metal ferrules follow the actual axis, including V bushings and
        // horizontal interrupters. Separate cap-and-pin links on glass strings.
        const at = s => q.p.map((x, i) => x + q.a[i] * s);
        const h = Math.min(0.06, q.len * 0.06);
        if (q.m === 'glass' || q.disc) {
          const pitch = (q.len - 2 * h) / q.n;
          for (let i = 0; i <= q.n; i++) {
            const z = h + i * pitch;
            d.cylAx(at(z - pitch * 0.18), at(z + pitch * 0.18), q.rc * 1.55, 'galv', q.rc * 1.15);
          }
        } else if (!q.bare) {   // bare: sheds moulded straight onto a cable, no end fittings
          const r = Math.min(q.r, q.rc * 1.29);
          d.cylAx(at(0), at(h), r, 'galv');
          d.cylAx(at(q.len - h), at(q.len), r, 'galv');
        }
      }
      return out;
    };
  }
  DEFS[o.type] = o;
  return o;
}
