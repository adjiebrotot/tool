/* Fire wall (fw): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js.

   A transformer fire wall is a free-standing wall, rated for 2 h or more, that stops a burning
   unit's radiant heat and flying debris from reaching its neighbour. Its extent is set by the plant
   it screens (IEC 61936-1 clause 8.7.2.1: as high as the conservator top, as long as the oil sump;
   NFPA 850: 0.31 m over the casing and conservator, 0.61 m past the tank and radiators or to the
   edge of the containment). Four ways of building one are drawn:

     post    post and panel: precast panels laid horizontally between precast H columns, each panel
             end held in a groove in the column, the joints sealed with a fire rated sealant; the
             columns stand in pad footings and the bottom panels on a ground beam between them.
             Panels come out one at a time for repair (Oldcastle TruFireWall; FP McCann at
             Rothienorman: 10 m high, 200 mm panels 1 m high in bays of 4.25 to 4.45 m, 2.2 t the
             heaviest, columns 11.63 m long).
     cant    vertical precast panels, prestressed, about 2.4 m wide with tongue and groove edges,
             set as cantilevers in the pocket of a strip footing and grouted (FP McCann at Kings
             Lynn: 240 mm panels for 4 h, a 7.3 m panel 1.05 m into its foundation; 7.5 m at most).
     insitu  cast in place: a wall poured in lifts on a strip footing, with pilasters at the
             column spacing, horizontal construction joints between lifts, the marks of the
             shutter sheets and their tie holes, and a sealed movement joint about every 10 m.
     steel   a light screen where no crane can stand for concrete: two skins of fire board and
             steel faced board on a frame of channels, bolted to steel columns behind it, on a
             concrete plinth (Durasteel, National Grid Beddington: 8.7 x 8 m, EI 240). The frame is
             80 mm deep to 6 m high, 150 mm to 12 m and 175 mm to 15 m, its studs at most 1.2 m
             apart and its rails 2 m, 100 mm strips over the level joints (Invicta's EI 120 sheet).

   The columns, pilasters and footings grow with the height, as the wind on a taller wall needs,
   and with a bay over 5 m, as each column then holds more of it; a steel column is the lightest
   HEB that carries it. Footings are drawn hidden (dashed) on the plan. A precast coping, falling to
   both sides with a drip under each edge, tops a concrete wall. The end columns' reinforcement,
   and every steel column, is bonded to the earth grid by a copper tape. fireWallGeom() draws all of
   it; a transformer's or a reactor's own end walls (power.js, bund) are drawn by it too.

   The drawings keep plain boxes (only2d); in 3D the panels, columns and coping have their real
   edges, round a core that shows as the sealant in the joints and stops whoever walks into it. */

import { Detail } from './detail.js';
import { def, Geo } from './common.js';
import { rrect, I, HEB, gusset } from './shapes.js';

const r2 = v => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const CAP = 0.12;      // coping depth
const GB = 0.1;        // the ground beam (or the strip's haunch) stands this far over finished ground
const ARRIS = 0.015;   // the chamfer on a precast or formed edge
const WIND = 1.3;      // kPa on the wall: about 1 kPa of basic wind, 1.3 for a free-standing wall

/* Sizes that follow the height: what a fire wall's wind load asks of its columns and footings at a
   basic wind of about 1 kPa, as orders of size for a preliminary drawing. A bay over 5 m puts more
   wind on each column: its depth and its footing grow with the root of it.
     cw, cd   column width along the wall and depth across it
     B, tf    footing width across the wall and its thickness
     emb      how far a cantilever panel goes into its footing's pocket (about a sixth of the height)
     pil      how far a cast in place wall's pilasters stand out of each face */
export function fireWallSizes(H, T, build = 'post', maxD = Infinity, bay = 5) {
  const k = build === 'cant' ? 1 : Math.sqrt(Math.max(1, bay / 5));
  const cw = r2(clamp(0.38 + 0.016 * H, 0.45, 0.75));
  const cd = r2(Math.min(maxD, Math.max(T + 0.16, (0.22 + 0.034 * H) * k)));
  const B = r2(clamp((0.9 + 0.17 * H) * k, 1.3, 4.5));
  const tf = r2(clamp(0.35 + 0.03 * H, 0.4, 1.0));
  const emb = r2(clamp(0.16 * H, 0.5, 2.5));
  const pil = build === 'insitu' ? r2(Math.min((maxD - T) / 2, clamp((0.08 + 0.02 * H) * k, 0.15, 0.5))) : 0;
  return { cw, cd, B, tf, emb, pil };
}

/* The steel column of a wall H high in bays of `bay`: the lightest HEB (EN 10365) that holds the wind
   as a cantilever, at 1.5 times the load in S355 and leaning no more than a hundredth of its height.
   { h, b, tw, tf } in metres. */
const DEEP = [[320, 300, 11.5, 20.5], [360, 300, 12.5, 22.5], [400, 300, 13.5, 24], [450, 300, 14, 26], [500, 300, 14.5, 28], [550, 300, 15, 29], [600, 300, 15.5, 30], [700, 300, 17, 32], [800, 300, 17.5, 33], [900, 300, 18.5, 35], [1000, 300, 19, 36]];
export function fireWallColumn(H, bay) {
  const w = WIND * bay, M = 1.5 * w * H * H / 2;                     // kN/m, kNm
  const all = [...HEB.slice(3), ...DEEP].map(r => r.map(v => v / 1000));
  const fits = ([h, b, tw, tf]) => {
    const Ix = (b * h ** 3 - (b - tw) * (h - 2 * tf) ** 3) / 12;     // m4
    return Ix / (h / 2) * 355e3 >= M && w * H ** 4 / (8 * 210e6 * Ix) <= H / 100;
  };
  const [h, b, tw, tf] = all.find(fits) || all[all.length - 1];
  return { h, b, tw, tf };
}
// The channel its boards are fixed to, by height
export const fireWallFrame = H => (H <= 6 ? 0.08 : H <= 12 ? 0.15 : 0.175);

/* ---- Shapes drawn along the wall or up it ---- */
// An outline drawn along x from x0 to x1: its x runs out from the wall on side s, its y up
const level = (g, x0, x1, y, z, s, pg, m) => g.ext([s > 0 ? x0 : x1, y, z], [s, 0, 0], x1 - x0, pg, m, { u: [0, s, 0], flat: true, noWalk: true });
// An outline in plan (x along the wall, y across it) drawn up from z0 to z1
const upright = (g, x, y, z0, z1, pg, m, o) => g.ext([x, y, z0], [0, 0, 1], z1 - z0, pg, m, { u: [1, 0, 0], flat: true, ...o });
const flat2d = q => { q.only2d = true; return q; };

/* The wall along x, centred on (0, yc), standing on finished ground (z 0) and topped at H.
   o: { L, H, T, span (largest bay, column centres), build, yc, maxD (largest depth of a column
        or pilaster across the wall), side (+1 or -1: the face the earth tape runs down) }
   Gives the depth across the wall of what stands highest (cd) and the sizes used. */
export function fireWallGeom(g, o) {
  const { L, H, T } = o, build = o.build || 'post', yc = o.yc || 0, side = o.side || -1;
  if (build === 'steel') return steelFrame(g, new Detail(g), o);
  // Columns (or pilasters) at equal bays that fit the length
  // (a wall too short for two full columns takes narrower ones, a quarter of its length)
  const cw = build === 'cant' ? 0 : r2(Math.min(build === 'insitu' ? 0.45 : fireWallSizes(H, T).cw, L / 4));
  const n = Math.max(1, Math.ceil((L - cw) / (o.span || 5) - 1e-9)), pitch = (L - cw) / n;
  const S = Object.assign(fireWallSizes(H, T, build, o.maxD, pitch), { cw });
  const d = new Detail(g);
  const zTop = H - CAP;                       // top of the panels and columns, under the coping
  const xs = Array.from({ length: n + 1 }, (_, i) => -L / 2 + cw / 2 + i * pitch);
  const cd = build === 'post' ? S.cd : T + 2 * S.pil;   // depth of what stands proud of the panels
  // Coping: precast units on a bed, overhanging both faces, falling from the middle to both edges,
  // a drip groove under each. Their joints fall over every column, or about every 2.4 m.
  const capW = r2(Math.max(T, cd) + 0.12), cj = build === 'cant' ? Math.max(1, Math.round(L / 2.4)) : n, h = capW / 2, cl = (L + 0.06) / cj;
  flat2d(g.box(0, yc, zTop, L + 0.06, capW, CAP, 'conc'));
  const unit = [[-h, 0], [0.024 - h, 0], [0.024 - h, 0.01], [0.038 - h, 0.01], [0.038 - h, 0], [h - 0.038, 0], [h - 0.038, 0.01], [h - 0.024, 0.01], [h - 0.024, 0], [h, 0], [h, CAP - 0.03], [0, CAP], [-h, CAP - 0.03]];
  for (let i = 0; i < cj; i++) level(g, -L / 2 - 0.03 + i * cl + (i ? 0.006 : 0), -L / 2 - 0.03 + (i + 1) * cl - (i < cj - 1 ? 0.006 : 0), yc, zTop, 1, unit, 'conc');
  if (cj > 1) d.box(0, yc, zTop + 0.012, L - 0.1, capW - 0.03, CAP - 0.05, 'rubber');   // the sealant between units

  if (build === 'post') postAndPanel(g, d, o, S, xs, pitch, zTop);
  else if (build === 'cant') cantilever(g, d, o, S, zTop);
  else inSitu(g, d, o, S, xs, pitch, zTop);

  // Earth bond: a cast-in earthing point on the end columns' reinforcement, a copper tape from it
  // down the face through a test link and into the ground
  for (const e of [-1, 1]) {
    const x = e * (L / 2 - Math.max(cw, 0.4) / 2), y = yc + side * (build === 'cant' ? T / 2 : cd / 2);
    d.box(x, y + side * 0.002, -0.1, 0.03, 0.004, 0.66, 'cu');
    d.bolts([[x, y + side * 0.004, 0.53]], [0, side, 0], 0.012).m = 'brass';
    d.box(x, y + side * 0.012, 0.32, 0.06, 0.02, 0.1, 'galv');
    d.bolts([[x, y + side * 0.022, 0.345], [x, y + side * 0.022, 0.395]], [0, side, 0], 0.008);
  }
  return { cd: Math.max(cd, capW), S };
}

// Pads under columns at xs: one each, or one strip where neighbouring pads would nearly meet, the end
// pads kept within 0.2 m of the wall's ends, off the column centre toward the wall
function pads(g, L, yc, xs, pitch, B, tf, zf) {
  const along = r2(Math.min(B, pitch - 0.3));
  if (along < Math.min(B, 1.2)) g.add({ k: 'box', c: [0, yc, zf - tf / 2], s: [L + 0.4, B, tf], yaw: 0, m: 'conc', hid: 1 });
  else for (const x of xs) {
    const xp = Math.sign(x) * Math.min(Math.abs(x), L / 2 + 0.2 - along / 2);
    g.add({ k: 'box', c: [xp, yc, zf - tf / 2], s: [along, B, tf], yaw: 0, m: 'conc', hid: 1 });
  }
}

// Precast H columns in pad footings, horizontal panels in their grooves, a ground beam under them
function postAndPanel(g, d, o, S, xs, pitch, zTop) {
  const { T } = o, yc = o.yc || 0, n = xs.length - 1;
  const { cw, cd, B, tf } = S, zf = -0.6;    // top of the pads, under the ground beam
  pads(g, o.L, yc, xs, pitch, B, tf, zf);
  // Ground beam between the columns, its top a little over ground so water runs off the bottom panel
  const gbW = r2(T + 0.1);
  for (let i = 0; i < n; i++) g.box((xs[i] + xs[i + 1]) / 2, yc, zf, pitch - cw + 0.02, gbW, GB - zf, 'conc');
  /* Columns from the pads to under the coping, their arrises chamfered, a groove 60 mm deep and
     20 mm wider than the panel on each side that has one (an end column's outer face is plain), a
     grout collar at the foot, and near the top the hole the column was lifted by. */
  const a = cw / 2, b = cd / 2, c = ARRIS, t = T / 2 + 0.01, dp = Math.min(0.06, cw / 4);
  const half = grooved => (grooved ? [[a, -b + c], [a, -t], [a - dp, -t], [a - dp, t], [a, t], [a, b - c]] : [[a, -b + c], [a, b - c]]);
  xs.forEach((x, i) => {
    flat2d(g.box(x, yc, zf, cw, cd, zTop - zf, 'wall'));
    upright(g, x, yc, zf, zTop, [[-a + c, -b], [a - c, -b], ...half(i < n), [a - c, b], [-a + c, b], ...half(i > 0).map(([u, v]) => [-u, -v])], 'wall');
    d.box(x, yc, GB - 0.02, cw + 0.03, cd + 0.03, 0.04, 'conc');
    if (zTop > 2) d.cylAx([x, yc - b - 0.002, zTop - 0.4], [x, yc + b + 0.002, zTop - 0.4], 0.035, 'steelw');
  });
  /* Panels: courses of about 1.5 m, or less where a panel would pass 5.5 t (what a small crane sets
     down between two columns), their ends 50 mm into the columns' grooves, 15 mm sealed joints
     between courses, chamfered edges */
  const len = pitch - cw + 2 * (dp - 0.01), ph0 = clamp(5.5 / (2.5 * T * len), 0.6, 1.5);
  const h0 = GB, run = zTop - h0, m = Math.max(1, Math.round(run / ph0)), ph = run / m, J = 0.015;
  for (let i = 0; i < n; i++) {
    const x = (xs[i] + xs[i + 1]) / 2;
    for (let j = 0; j < m; j++) {
      const lo = j ? J / 2 : 0, hi = j < m - 1 ? J / 2 : 0, z = h0 + j * ph + lo, h = ph - lo - hi;
      flat2d(g.box(x, yc, z, len, T, h, 'wall'));
      level(g, x - len / 2, x + len / 2, yc, z + h / 2, 1, rrect(T, h, ARRIS, 1), 'wall');
    }
    // The sealant between courses, seen in the joints (3D: one core down the bay)
    d.box(x, yc, h0, len - 0.02, T - 2 * ARRIS - 0.004, run, 'rubber');
    // Fire rated sealant down the joint between each panel end and the column, on both faces
    for (const e of [-1, 1]) for (const s of [-1, 1]) {
      d.box(x + e * (pitch / 2 - cw / 2 + 0.006), yc + s * (T / 2 + 0.003), h0, 0.028, 0.014, run, 'rubber');
    }
  }
}

// Vertical prestressed panels in the pocket of a strip footing, tongue and groove joints between
function cantilever(g, d, o, S, zTop) {
  const { L, T } = o, yc = o.yc || 0;
  const { B, tf, emb } = S;
  const np = Math.max(1, Math.ceil(L / Math.min(o.span || 5, 3.0) - 1e-9)), pw = L / np, J = 0.015;
  const zb = -emb;                           // panel foot, on shims in the pocket
  g.add({ k: 'box', c: [0, yc, zb - 0.05 - tf / 2], s: [L + 0.4, B, tf], yaw: 0, m: 'conc', hid: 1 });
  // The pocket's walls, poured with the strip, and the grout that fills it, finished as a haunch
  // that sheds water off the panels
  for (const s of [-1, 1]) g.add({ k: 'box', c: [0, yc + s * (T / 2 + 0.15), (zb - 0.05) / 2], s: [L + 0.4, 0.3, 0.05 - zb], yaw: 0, m: 'conc', hid: 1 });
  for (const s of [-1, 1]) {
    flat2d(g.box(0, yc + s * (T / 2 + 0.06), -0.02, L + 0.12, 0.12, GB + 0.02, 'conc'));
    level(g, -L / 2 - 0.06, L / 2 + 0.06, yc + s * T / 2, -0.02, s, [[-0.02, 0], [0.12, 0], [0.12, 0.05], [0, GB + 0.02], [-0.02, GB + 0.02]], 'conc');
  }
  for (const e of [-1, 1]) d.box(e * (L / 2 + 0.03), yc, -0.02, 0.06, T + 0.02, GB + 0.02, 'conc');   // and round the ends
  /* The panels in plan: chamfered edges, a tongue on one and the groove it enters on the other, so
     the wall shows a tongue at one end and a groove at the other */
  const a = (pw - J) / 2, b = T / 2, c = ARRIS, k = T / 6, e = Math.min(0.04, T / 5);
  const pg = [[-a + c, -b], [a - c, -b], [a, -b + c], [a, -k], [a + e, -k * 0.6], [a + e, k * 0.6], [a, k], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, k], [-a + e, k * 0.6], [-a + e, -k * 0.6], [-a, -k], [-a, -b + c]];
  for (let i = 0; i < np; i++) {
    const x = -L / 2 + (i + 0.5) * pw;
    flat2d(g.box(x, yc, zb, pw - J, T, zTop - zb, 'wall'));
    upright(g, x, yc, zb, zTop, pg, 'wall', { noWalk: true });
    // Cast-in lifting sockets near the top, plugged after erection
    for (const s of [-1, 1]) for (const f of [-1, 1]) d.cylAx([x + f * pw / 4, yc + s * T / 2, zTop - 0.35], [x + f * pw / 4, yc + s * (T / 2 + 0.002), zTop - 0.35], 0.025, 'steelw');
  }
  // The sealant in the joints (one core along the wall, as in the others)
  d.box(0, yc, GB - 0.05, L - 0.12, T - 2 * ARRIS - 0.004, zTop - GB + 0.05, 'rubber');
}

// Cast in place on a strip footing: pilasters, lifts with construction joints, shutter marks and tie holes
function inSitu(g, d, o, S, xs, pitch, zTop) {
  const { L, T } = o, yc = o.yc || 0;
  const { B, tf, pil } = S, zf = -0.6, pw = S.cw;
  g.add({ k: 'box', c: [0, yc, zf - tf / 2], s: [L + 0.4, B, tf], yaw: 0, m: 'conc', hid: 1 });
  flat2d(g.box(0, yc, zf, L, T, zTop - zf, 'wall'));
  d.box(0, yc, zf, L - 0.02, T, zTop - zf, 'wall');       // (its ends just inside the end pilasters)
  for (const x of xs) {
    flat2d(g.box(x, yc, zf, pw, T + 2 * pil, zTop - zf, 'wall'));
    upright(g, x, yc, zf, zTop, rrect(pw, T + 2 * pil, 0.02, 1), 'wall');   // a 20 mm fillet in the shutters' corners
  }
  // The kicker's joint at the foot (the first short pour the shutters stand on)
  for (const s of [-1, 1]) d.box(0, yc + s * (T / 2 + 0.002), GB - 0.01, L - 0.02, 0.004, 0.012, 'steelw');
  // Lifts of about 3 m with a construction joint between; the shutters' sheets, about 1.2 m wide, leave
  // a line at each edge, and their ties a hole every 1.2 m or so each way, plugged below the face
  const lifts = Math.max(1, Math.round((zTop - GB) / 3)), lh = (zTop - GB) / lifts, rows = Math.max(2, Math.round((lh - 0.6) / 1.2) + 1);
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i] + pw / 2, x1 = xs[i + 1] - pw / 2, bl = x1 - x0;
    const nt = Math.max(1, Math.round(bl / 1.2));
    for (const s of [-1, 1]) {
      const y = yc + s * T / 2;
      for (let k = 1; k < nt; k++) d.box(x0 + k * bl / nt, y, GB, 0.005, 0.002, zTop - GB, 'trench');
      for (let j = 0; j < lifts; j++) {
        const z = GB + j * lh;
        if (j) d.box((x0 + x1) / 2, y + s * 0.001, z - 0.006, bl, 0.004, 0.012, 'steelw');
        for (let q = 0; q < rows; q++) for (let k = 0; k < nt; k++) {
          const u = x0 + (k + 0.5) * bl / nt, zt = z + 0.3 + q * (lh - 0.6) / (rows - 1);
          d.cylAx([u, y, zt], [u, y + s * 0.002, zt], 0.02, 'steelw');
        }
      }
    }
  }
  // Movement joints through an inner pilaster about every 10 m, sealed on both faces
  const step = Math.max(1, Math.floor(10 / pitch + 1e-9));
  for (let i = step; i < xs.length - 1; i += step) d.box(xs[i], yc, GB, 0.02, T + 2 * pil + 0.004, zTop - GB, 'rubber');
}

/* A screen of fire board on a channel frame, bolted to steel columns behind it (on the +y side), all
   on a concrete plinth over the columns' pads. Its materials are ones shield.js does not take for a
   lightning mast: the wall is no air terminal. */
const PL = 0.3;       // the plinth's top, as high as a bund wall
const SKIN = 0.0245;  // a skin: 15 mm of fire board and 9.5 mm of steel faced board
function steelFrame(g, d, o) {
  const { L, H } = o, yc = o.yc || 0;
  const bayOf = b => { const in0 = b / 2 + 0.15, n = Math.max(1, Math.ceil((L - 2 * in0) / (o.span || 5) - 1e-9)); return { in0, n, pitch: (L - 2 * in0) / n }; };
  const C = fireWallColumn(H, bayOf(0.26).pitch), { in0, n, pitch } = bayOf(C.b);
  const xs = Array.from({ length: n + 1 }, (_, i) => -L / 2 + in0 + i * pitch);
  const fr = fireWallFrame(H), ts = fr + 2 * SKIN, { B, tf } = fireWallSizes(H, ts, 'steel', Infinity, pitch);
  // The plinth, 0.1 m proud of the boards and of the base plates' far edge
  const back = 0.16, w = r2(0.1 + ts + C.h + back + 0.1), y0 = yc - w / 2 + 0.1, y1 = y0 + ts, y2 = y1 + C.h, zf = -0.6;
  const zTop = H - 0.04, zc = H - 0.12;
  pads(g, L, yc, xs, pitch, B, tf, zf);
  g.box(0, yc, zf, L + 0.2, w, PL - zf, 'conc');
  // The screen, and its cover strips: rails at most 2 m apart, a strip over the joint at each, the
  // boards' upright joints on the studs at most 1.2 m apart
  g.box(0, (y0 + y1) / 2, PL, L, ts, zTop - PL, 'cab');
  const run = zTop - PL, nr = Math.max(1, Math.ceil(run / 2 - 1e-9)), ns = Math.max(1, Math.ceil(L / 1.2 - 1e-9));
  for (const [y, s] of [[y0, -1], [y1, 1]]) {
    for (let j = 1; j < nr; j++) d.box(0, y + s * 0.0015, PL + j * run / nr - 0.05, L, 0.003, 0.1, 'tcov');
    for (let k = 1; k < ns; k++) d.box(-L / 2 + k * L / ns, y, PL, 0.004, 0.003, run, 'steelw');
    d.box(0, y + s * 0.002, PL, L, 0.004, 0.06, 'tcov');                 // the base track's leg
  }
  d.box(0, (y0 + y1) / 2, PL - 0.004, L, ts + 0.012, 0.012, 'rubber');   // fire sealant under the track
  // A folded capping, falling both ways and lapping the boards
  const h = ts / 2 + 0.012;
  flat2d(g.box(0, (y0 + y1) / 2, zTop - 0.06, L + 0.02, 2 * h, 0.1, 'cab'));
  level(g, -L / 2 - 0.01, L / 2 + 0.01, (y0 + y1) / 2, zTop, 1, [[-h, -0.06], [0.003 - h, -0.06], [0.003 - h, 0], [h - 0.003, 0], [h - 0.003, -0.06], [h, -0.06], [h, 0.02], [0, 0.04], [-h, 0.02]], 'tcov');

  const zb = PL + 0.03, tp = r2(clamp(C.h / 10, 0.02, 0.05)), yo = (y1 + y2) / 2;
  const nTie = H > 4 ? Math.max(1, Math.round(H / 5)) : 0;
  xs.forEach((x, i) => {
    // The column: on the drawings its flanges and web, in 3D the rolled section
    for (const y of [y1 + C.tf / 2, y2 - C.tf / 2]) flat2d(g.box(x, y, PL, C.b, C.tf, zc - PL, 'rad'));
    flat2d(g.box(x, yo, PL, C.tw, C.h - 2 * C.tf, zc - PL, 'rad'));
    upright(g, x, yo, zb + tp, zc, I(C.h, C.b, C.tw, C.tf), 'rad');
    // Its base: a plate on a grout bed, ribs at the far flange, holding down bolts beside and behind it
    const pw = C.b + 0.24, pl = C.h + back;
    d.box(x, y1 + pl / 2, PL - 0.005, pw + 0.03, pl, 0.035, 'conc');
    d.box(x, y1 + pl / 2, zb, pw, pl, tp, 'rad');
    for (const u of [-1, 0, 1]) gusset(d, [x + u * (C.b / 2 - 0.006), y2, zb + tp], [0, back - 0.02, 0], [0, 0, 0.22], 0.012, 'rad');
    const at = [[-C.b / 4, C.h + 0.08], [C.b / 4, C.h + 0.08], ...[-1, 1].flatMap(s => [[s * (C.b / 2 + 0.06), 0.06], [s * (C.b / 2 + 0.06), C.h - 0.04]])].map(([u, v]) => [x + u, y1 + v, zb + tp]);
    d.bolts(at, [0, 0, 1], 0.022);
    // Clips from the frame's rails to the near flange, one each side at every rail
    const clips = Array.from({ length: nr }, (_, j) => PL + (j + 0.5) * run / nr).filter(z => z < zc - 0.1);
    for (const z of clips) d.box(x, y1 + C.tf + 0.004, z - 0.03, C.b + 0.12, 0.008, 0.06, 'galv');
    d.bolts(clips.flatMap(z => [-1, 1].map(s => [x + s * (C.b / 2 + 0.03), y1 + C.tf + 0.008, z])), [0, 1, 0], 0.009);
    for (const z of clips) for (const s of [-1, 1]) d.box(x + s * (C.b / 2 + 0.03), y1 + C.tf / 2, z - 0.03, 0.05, C.tf, 0.06, 'galv');
    // Tubes that hold the far flanges from turning, web to web
    if (i < n) for (let j = 1; j <= nTie; j++) {
      const z = PL + j * (zc - PL) / (nTie + 1) + 0.15, y = y2 - C.tf - 0.05;
      d.cylAx([x + C.tw / 2 + 0.01, y, z], [xs[i + 1] - C.tw / 2 - 0.01, y, z], 0.038, 'rad');
      for (const e of [x + C.tw / 2 + 0.005, xs[i + 1] - C.tw / 2 - 0.005]) d.box(e, y, z - 0.05, 0.01, 0.1, 0.1, 'rad');
    }
    // Every column bonded to the grid: a tail from a boss on its far flange, down the plinth
    const xe = x + C.b * 0.3 * (i < n ? 1 : -1), yp = yc + w / 2 + 0.008, ze = Math.min(0.9, PL + 0.65 * (zc - PL));
    d.tube([[xe, y2 + 0.006, ze], [xe, y2 + 0.05, ze - 0.06], [xe, yp, PL + 0.02], [xe, yp, -0.1]], 0.006, 'cu');
    d.bolts([[xe, y2, ze]], [0, 1, 0], 0.013).m = 'brass';
  });
  return { cd: w, S: { cw: C.b, cd: C.h, B, tf, emb: 0, pil: 0 }, col: C, frame: fr };
}

/* ---- Fire wall (free standing) --------------------------------------------------------------- */
def({
  type: 'fw', name: 'Fire wall', short: 'Fire wall', group: 'site', desig: 'FW1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'T', z: { k: 'H' }, rot: true },
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 40, step: 0.1, def: () => 10, tip: 'As long as the bund it screens: a 60 MVA unit\'s bund is about 13 m long and 7 m wide. NFPA 850 asks for 0.6 m past the tank and radiators, or to the edge of the bund.' },
    { k: 'build', label: 'Construction', opts: [['post', 'Precast panels between columns'], ['cant', 'Vertical precast panels'], ['insitu', 'Cast in place'], ['steel', 'Fire board on a steel frame']], def: () => 'post', tip: '', tipOpts: {
      post: 'panels laid between precast columns, each end in a groove, on a ground beam. One can be lifted out for repair. Made to about 10 m high.',
      cant: 'prestressed panels about 2.4 m wide, tongue and groove, set in the pocket of a strip footing and grouted. Made to about 7.5 m high.',
      insitu: 'poured in lifts on a strip footing, with pilasters at the column spacing.',
      steel: 'boards on a frame of channels, bolted to steel columns on a plinth. Light, for a site with no room for a large crane. The columns need the same fire rating as the boards.' } },
    { k: 'panelSpan', label: 'Maximum panel span', unit: 'm', min: 1, max: 8, step: 0.1, def: () => 5, tip: 'Maximum distance between column centres. Equal bays fit the wall length. Over 5 m the columns and footings grow, and panels get lower to stay light enough to lift. Vertical panels are kept to 3 m wide.' },
    { k: 'T', label: 'Thickness', unit: 'm', min: 0.1, max: 1, step: 0.05, def: () => 0.3, when: P => P.build !== 'steel', tip: 'Of the panels. About 130 mm of concrete gives 2 h (ACI 216.1) and 120 mm gives EI 120 (EN 1992-1-2). One maker rates its precast panels at 3 h for 160 mm and 4 h for 200 mm.' },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 20, step: 0.1, def: () => 7, tip: 'IEC 61936-1 asks for a wall as high as the conservator top, or the tank top where there is none. NFPA 850 adds 0.3 m.' }],
  build(P) {
    const g = new Geo();
    const o = fireWallGeom(g, { L: P.L, H: P.H, T: P.T, span: P.panelSpan, build: P.build || 'post' });
    return { prims: g.p, term: {}, foot: { x: P.L / 2, y: o.cd / 2 } };
  },
});
