/* Fire wall (fw): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js.

   A transformer fire wall is a free-standing reinforced concrete wall, rated for 2 h or more, that
   stops a burning unit's radiant heat and flying debris from reaching its neighbour. Its extent is
   set by the plant it screens (IEC 61936-1 clause 8.7.2.1: as high as the conservator top, as long
   as the oil sump; NFPA 850: 0.31 m over the casing and conservator, 0.61 m past the tank and
   radiators or to the edge of the containment). Three ways of building one are drawn:

     post    post and panel: precast panels laid horizontally between precast columns, each panel
             end held in a groove in the column, the joints sealed with a fire rated sealant; the
             columns stand in pad footings and the bottom panels on a ground beam between them.
             Panels come out one at a time for repair (Oldcastle TruFireWall, Durisol, most utility
             standard drawings).
     cant    vertical precast panels, prestressed, about 2.4 m wide with tongue and groove edges,
             set as cantilevers in the pocket of a strip footing and grouted (FP McCann: 240 mm
             panels for 4 h, a 7.3 m panel 1.05 m into its foundation).
     insitu  cast in place: a wall poured in lifts on a strip footing, with pilasters at the
             column spacing, horizontal construction joints between lifts, the shutter tie holes
             plugged, and a sealed movement joint at every other pilaster.

   The columns, pilasters and footings grow with the height, as the wind on a taller wall needs;
   footings are drawn hidden (dashed) on the plan. A precast coping with a drip on both faces tops
   the wall. The end columns' reinforcement is bonded to the earth grid by a copper tape through a
   test link. fireWallGeom() draws all of it; a transformer's or a reactor's own end walls
   (power.js, bund) are drawn by it too. */

import { Detail } from './detail.js';
import { def, Geo } from './common.js';

const r2 = v => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const CAP = 0.12;      // coping depth
const GB = 0.1;        // the ground beam (or the strip's haunch) stands this far over finished ground

/* Sizes that follow the height: what a fire wall's wind load asks of its columns and footings at a
   basic wind of about 1 kPa, as orders of size for a preliminary drawing.
     cw, cd   column width along the wall and depth across it
     B, tf    footing width across the wall and its thickness
     emb      how far a cantilever panel goes into its footing's pocket (about a sixth of the height)
     pil      how far a cast in place wall's pilasters stand out of each face */
export function fireWallSizes(H, T, build = 'post', maxD = Infinity) {
  const cw = r2(clamp(0.38 + 0.016 * H, 0.45, 0.75));
  const cd = r2(Math.min(maxD, Math.max(T + 0.16, 0.22 + 0.034 * H)));
  const B = r2(clamp(0.9 + 0.17 * H, 1.3, 4.5));
  const tf = r2(clamp(0.35 + 0.03 * H, 0.4, 1.0));
  const emb = r2(clamp(0.16 * H, 0.5, 2.5));
  const pil = build === 'insitu' ? r2(Math.min((maxD - T) / 2, clamp(0.08 + 0.02 * H, 0.15, 0.5))) : 0;
  return { cw, cd, B, tf, emb, pil };
}

/* The wall along x, centred on (0, yc), standing on finished ground (z 0) and topped at H.
   o: { L, H, T, span (largest bay, column centres), build, yc, maxD (largest depth of a column
        or pilaster across the wall), side (+1 or -1: the face the earth tape runs down) }
   Gives the depth across the wall of what stands highest (cd) and the sizes used. */
export function fireWallGeom(g, o) {
  const { L, H, T } = o, build = o.build || 'post', yc = o.yc || 0, side = o.side || -1;
  const S = fireWallSizes(H, T, build, o.maxD);
  const d = new Detail(g);
  const zTop = H - CAP;                       // top of the panels and columns, under the coping
  // Columns (or pilasters) at equal bays that fit the length
  // (a wall too short for two full columns takes narrower ones, a quarter of its length)
  const cw = build === 'cant' ? 0 : r2(Math.min(build === 'insitu' ? 0.45 : S.cw, L / 4));
  S.cw = cw;
  const n = Math.max(1, Math.ceil((L - cw) / (o.span || 5) - 1e-9)), pitch = (L - cw) / n;
  const xs = Array.from({ length: n + 1 }, (_, i) => -L / 2 + cw / 2 + i * pitch);
  const cd = build === 'post' ? S.cd : T + 2 * S.pil;   // depth of what stands proud of the panels
  // Coping: precast units on a bed, overhanging both faces, a drip groove under each edge
  const capW = r2(Math.max(T, cd) + 0.12);
  g.box(0, yc, zTop, L + 0.06, capW, CAP, 'conc');
  for (const s of [-1, 1]) d.box(0, yc + s * (capW / 2 - 0.03), zTop - 0.004, L + 0.04, 0.012, 0.006, 'steelw');
  // Coping joints over every column, or about every 2.4 m
  const cj = build === 'cant' ? Math.max(1, Math.round(L / 2.4)) : n;
  for (let i = 1; i < cj; i++) d.box(-L / 2 + 0.03 + i * (L - 0.06) / cj, yc, zTop - 0.002, 0.012, capW + 0.004, CAP + 0.001, 'steelw');

  if (build === 'post') postAndPanel(g, d, o, S, xs, pitch, zTop);
  else if (build === 'cant') cantilever(g, d, o, S, zTop);
  else inSitu(g, d, o, S, xs, zTop);

  // Earth bond: a copper tape from the end columns' reinforcement, through a test link, into the ground
  for (const e of [-1, 1]) {
    const out = build === 'post' ? cd / 2 + 0.015 : build === 'cant' ? T / 2 + 0.12 : cd / 2;
    const x = e * (L / 2 - Math.max(cw, 0.4) / 2), y = yc + side * (out + 0.003);
    d.box(x, y, -0.1, 0.03, 0.004, 0.55, 'cu');
    d.box(x, y + side * 0.012, 0.32, 0.06, 0.02, 0.1, 'galv');
    for (const z of [0.345, 0.395]) d.cylAx([x, y + side * 0.022, z], [x, y + side * 0.034, z], 0.007, 'galv');
  }
  return { cd: Math.max(cd, capW), S };
}

// Precast columns in pad footings, horizontal panels in their grooves, a ground beam under them
function postAndPanel(g, d, o, S, xs, pitch, zTop) {
  const { T } = o, yc = o.yc || 0, n = xs.length - 1;
  const { cw, cd, B, tf } = S, zf = -0.6;    // top of the pads, under the ground beam
  // Pads: one under each column, or one strip where neighbouring pads would nearly meet
  const along = r2(Math.min(B, pitch - 0.3));
  if (along < Math.min(B, 1.2)) g.add({ k: 'box', c: [0, yc, zf - tf / 2], s: [o.L + 0.4, B, tf], yaw: 0, m: 'conc', hid: 1 });
  // (the end pads kept within 0.2 m of the wall's ends, off the column centre toward the wall)
  else for (const x of xs) {
    const xp = Math.sign(x) * Math.min(Math.abs(x), o.L / 2 + 0.2 - along / 2);
    g.add({ k: 'box', c: [xp, yc, zf - tf / 2], s: [along, B, tf], yaw: 0, m: 'conc', hid: 1 });
  }
  // Ground beam between the columns, its top a little over ground so water runs off the bottom panel
  const gbW = r2(T + 0.1);
  for (let i = 0; i < n; i++) g.box((xs[i] + xs[i + 1]) / 2, yc, zf, pitch - cw + 0.02, gbW, GB - zf, 'conc');
  // Columns from the pads to under the coping, a grout collar at their foot, chamfered arrises
  for (const x of xs) {
    g.box(x, yc, zf, cw, cd, zTop - zf, 'wall');
    d.box(x, yc, GB - 0.02, cw + 0.03, cd + 0.03, 0.04, 'conc');
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) d.box(x + sx * (cw / 2 - 0.006), yc + sy * (cd / 2 - 0.006), GB + 0.02, 0.014, 0.014, zTop - GB - 0.02, 'conc');
  }
  // Panels: courses of about 1.5 m (what a precaster casts on a bed and a small crane lifts),
  // their ends 50 mm into the columns' grooves, 15 mm sealed joints between courses
  const h0 = GB, run = zTop - h0, m = Math.max(1, Math.round(run / 1.5)), ph = run / m, J = 0.015;
  for (let i = 0; i < n; i++) {
    const x = (xs[i] + xs[i + 1]) / 2, len = pitch - cw + 0.1;
    for (let j = 0; j < m; j++) {
      const z = h0 + j * ph, lo = j ? J / 2 : 0, hi = j < m - 1 ? J / 2 : 0;
      g.box(x, yc, z + lo, len, T, ph - lo - hi, 'wall');
      if (j) d.box(x, yc, z - J / 2, len - 0.02, T - 0.03, J, 'rubber');
    }
    // Fire rated sealant down the joint between each panel end and the column, on both faces
    for (const e of [-1, 1]) for (const s of [-1, 1]) {
      d.box(x + e * (pitch / 2 - cw / 2 - 0.008), yc + s * (T / 2 - 0.005), h0, 0.016, 0.012, run, 'rubber');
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
  for (const s of [-1, 1]) g.add({ k: 'box', c: [0, yc + s * (T / 2 + 0.15), (zb - 0.05) / 2], s: [L + 0.4, 0.3, 0.05 - zb], yaw: 0, m: 'conc', hid: 1 });
  for (const s of [-1, 1]) g.box(0, yc + s * (T / 2 + 0.06), -0.02, L + 0.12, 0.12, GB + 0.02, 'conc');
  for (let i = 0; i < np; i++) {
    const x = -L / 2 + (i + 0.5) * pw;
    g.box(x, yc, zb, pw - J, T, zTop - zb, 'wall');
    // Sealant in the tongue and groove joint on both faces
    if (i) for (const s of [-1, 1]) d.box(x - pw / 2, yc + s * (T / 2 - 0.005), GB, J, 0.012, zTop - GB, 'rubber');
    // Cast-in lifting sockets near the top, plugged after erection
    for (const s of [-1, 1]) for (const e of [-1, 1]) d.cylAx([x + e * pw / 4, yc + s * T / 2, zTop - 0.35], [x + e * pw / 4, yc + s * (T / 2 + 0.003), zTop - 0.35], 0.03, 'trench');
  }
}

// Cast in place on a strip footing: pilasters, lifts with construction joints, tie hole plugs
function inSitu(g, d, o, S, xs, zTop) {
  const { L, T } = o, yc = o.yc || 0;
  const { B, tf, pil } = S, zf = -0.6, pw = S.cw;
  g.add({ k: 'box', c: [0, yc, zf - tf / 2], s: [L + 0.4, B, tf], yaw: 0, m: 'conc', hid: 1 });
  g.box(0, yc, zf, L, T, zTop - zf, 'wall');
  for (const x of xs) g.box(x, yc, zf, pw, T + 2 * pil, zTop - zf, 'wall');
  // The kicker's joint at the foot (the first short pour the shutters stand on)
  for (const s of [-1, 1]) d.box(0, yc + s * (T / 2 + 0.002), GB - 0.01, L - 0.02, 0.004, 0.012, 'steelw');
  // Lifts of about 3 m with a construction joint between; plugged tie holes on a grid in each lift
  const lifts = Math.max(1, Math.round((zTop - GB) / 3)), lh = (zTop - GB) / lifts;
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i] + pw / 2, x1 = xs[i + 1] - pw / 2, bl = x1 - x0;
    const nt = Math.max(1, Math.round(bl / 1.2));
    for (const s of [-1, 1]) for (let j = 0; j < lifts; j++) {
      const z = GB + j * lh, y = yc + s * T / 2;
      if (j) d.box((x0 + x1) / 2, y + s * 0.001, z - 0.006, bl, 0.004, 0.012, 'steelw');
      for (const zt of [z + 0.3, z + lh - 0.3]) for (let k = 0; k < nt; k++) {
        const u = x0 + (k + 0.5) * bl / nt;
        d.cylAx([u, y, zt], [u, y + s * 0.002, zt], 0.03, 'steelw');
        d.cylAx([u, y, zt], [u, y + s * 0.004, zt], 0.024, 'trench');
      }
    }
  }
  // Sealed movement joints through every other inner pilaster (about every 10 m)
  for (let i = 2; i < xs.length - 1; i += 2) for (const s of [-1, 1]) d.box(xs[i], yc + s * (T / 2 + pil + 0.002), GB, 0.02, 0.004, zTop - GB, 'rubber');
}

/* ---- Fire wall (free standing) --------------------------------------------------------------- */
def({
  type: 'fw', name: 'Fire wall', short: 'Fire wall', group: 'site', desig: 'FW1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'T', z: { k: 'H' }, rot: true },
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 40, step: 0.1, def: () => 10, tip: 'As long as the bund it screens: a 60 MVA unit\'s bund is about 13 m long and 7 m wide. NFPA 850 asks for 0.6 m past the tank and radiators, or to the edge of the bund.' },
    { k: 'build', label: 'Construction', opts: [['post', 'Precast panels between columns'], ['cant', 'Vertical precast panels'], ['insitu', 'Cast in place']], def: () => 'post', tip: '', tipOpts: {
      post: 'panels laid between precast columns, each end in a groove, on a ground beam. One can be lifted out for repair.',
      cant: 'prestressed panels about 2.4 m wide, tongue and groove, set in the pocket of a strip footing and grouted.',
      insitu: 'poured in lifts on a strip footing, with pilasters at the column spacing.' } },
    { k: 'panelSpan', label: 'Maximum panel span', unit: 'm', min: 1, max: 8, step: 0.1, def: () => 5, tip: 'Maximum distance between column centres. Equal bays fit the wall length. Vertical panels are kept to 3 m wide.' },
    { k: 'T', label: 'Thickness', unit: 'm', min: 0.1, max: 1, step: 0.05, def: () => 0.3, tip: 'Of the panels. About 130 mm of concrete gives 2 h (ACI 216.1) and 120 mm gives EI 120 (EN 1992-1-2); 240 mm precast panels are sold for 4 h.' },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 20, step: 0.1, def: () => 7, tip: 'IEC 61936-1 asks for a wall as high as the conservator top, or the tank top where there is none. NFPA 850 adds 0.3 m.' }],
  build(P) {
    const g = new Geo();
    const o = fireWallGeom(g, { L: P.L, H: P.H, T: P.T, span: P.panelSpan, build: P.build || 'post' });
    return { prims: g.p, term: {}, foot: { x: P.L / 2, y: o.cd / 2 } };
  },
});
