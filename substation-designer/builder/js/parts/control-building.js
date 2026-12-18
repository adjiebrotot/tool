/* Control building (bld): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other buildings is in buildings.js. */

import { Detail } from './detail.js';
import { def, Geo, riser } from './common.js';
import { clamp, louvres, wallRun, panel, cabRow, circle } from './buildings.js';

def({
  type: 'bld', name: 'Control building', short: 'Control building', group: 'site', desig: 'B1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'W', z: { k: 'H' }, rot: true },
  params: [
    { k: 'L', label: 'Length', unit: 'm', min: 3, max: 120, step: 0.5, def: () => 24 },
    { k: 'W', label: 'Width', unit: 'm', min: 2, max: 60, step: 0.5, def: () => 10 },
    { k: 'H', label: 'Height', unit: 'm', min: 2.5, max: 20, step: 0.1, def: () => 4.5, tip: 'Finished ground to the top of the roof slab. The parapet stands 0.6 m above it.' },
    { k: 'label', label: 'Name on the drawing', text: true, def: () => 'Control and relay building' },
    { k: 'use', label: 'Use', opts: [['control', 'Control and relay'], ['swgr', 'Indoor switchgear with control']], def: (c, P) => /switchgear|switchroom/i.test(P.label || '') ? 'swgr' : 'control', tip: '', tipOpts: {
      control: 'rooms for the battery, LVAC and DC, relay and control, telecom, the entry and a WC.',
      swgr: 'the control and relay rooms, plus a switchroom with a row of panels.' } },
    { k: 'panels', label: 'Protection panels', min: 0, max: 80, step: 1, def: () => 0, tip: '0 sizes the rows to the room. A number sets how many protection and control panels stand in the relay room (one per bay plus spares is usual).' },
    { k: 'pw', label: 'Switchgear panel width', unit: 'm', min: 0.4, max: 1.2, step: 0.05, def: (c) => (c && c.Um >= 24) ? 0.8 : 0.6, tip: 'Width of one metal-clad panel in the indoor switchgear room: about 0.6 m at 11 kV, 0.8 m at 33 kV.' },
    { k: 'rooms', label: 'Rooms', opts: [['on', 'Laid out'], ['off', 'Shell only']], def: () => 'on', tip: 'Cables come in through the front wall, with the doors (the back wall in a switchgear building). Turn the building so that wall faces the yard.' },
  ],
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, H = Math.max(2.5, P.H);
    const F = 0.3, t = L >= 6 && W >= 4 ? 0.25 : 0.2, ti = 0.15, Hp = H + 0.6, slab = 0.2;
    const xi0 = -L / 2 + t, xi1 = L / 2 - t, yi0 = -W / 2 + t, yi1 = W / 2 - t, Li = xi1 - xi0, Wi = yi1 - yi0;
    const labels = [];
    // Paved apron and the raised floor slab
    g.box(0, 0, 0, L + 2, W + 2, 0.1, 'conc');
    g.box(0, 0, 0, L + 0.1, W + 0.1, F, 'conc');
    // Earth risers at two opposite corners: the building's earth bar and the slab's rebar to the grid
    riser(g, L / 2 + 0.06, -W / 2 + 0.4, F + 0.4); riser(g, -L / 2 - 0.06, W / 2 - 0.4, F + 0.4, -1, 0);

    // Rooms along the length: battery, LVAC and DC, then the main room, then the rest
    const swgr = P.use === 'swgr';
    let cols;
    if (P.rooms === 'off' || L < 9 || W < 4.5) cols = [{ id: swgr ? 'swgr' : 'relay' }];
    else {
      cols = swgr
        ? [{ id: 'bat', w: clamp(0.12 * L, 3, 5) }, { id: 'lv', w: clamp(0.14 * L, 3.5, 6) }, { id: 'relay', w: clamp(0.22 * L, 4.5, 9) }, { id: 'swgr' }]
        : [{ id: 'bat', w: clamp(0.15 * L, 3, 5.5) }, { id: 'lv', w: clamp(0.18 * L, 3.5, 6) }, { id: 'relay' }, { id: 'amen', w: clamp(0.12 * L, 2.4, 4) }, { id: 'tel', w: clamp(0.12 * L, 2.5, 4) }];
      const main = swgr ? 'swgr' : 'relay', drop = swgr ? ['relay', 'lv'] : ['tel', 'amen', 'lv'];
      for (;;) {
        const fixed = cols.filter(k => k.id !== main).reduce((s, k) => s + k.w, 0) + ti * (cols.length - 1);
        if (Li - fixed >= 6 || !drop.length) break;
        const id = drop.shift();
        cols = cols.filter(k => k.id !== id);
      }
    }
    const mainId = cols.some(k => k.id === 'swgr') ? 'swgr' : 'relay';
    cols.find(k => k.id === mainId).w = Li - cols.filter(k => k.id !== mainId).reduce((s, k) => s + k.w, 0) - ti * (cols.length - 1);
    let x = xi0;
    for (const k of cols) { k.x0 = x; k.x1 = x + k.w; k.xc = (k.x0 + k.x1) / 2; x = k.x1 + ti; }
    const col = id => cols.find(k => k.id === id);

    // Openings in the walls
    const front = [], back = [], endL = [], endR = [], parts = cols.slice(0, -1).map(() => []);
    const door = (list, uc, w, extra = {}) => list.push(Object.assign({ a: uc - w / 2, b: uc + w / 2, type: 'door', head: F + 2.1 }, extra));
    const win = (list, uc, w, sill = 1.0, head = 2.2) => list.push({ a: uc - w / 2, b: uc + w / 2, type: 'win', sill: F + sill, head: F + head, side: 1 });
    for (const k of cols) {
      if (k.id === 'bat') door(front, k.xc, 1.0, { side: -1, hinge: 'a' });
      if (k.id === 'lv') door(front, k.xc, 1.0, { side: -1, hinge: 'b' });
      if (k.id === 'relay' || k.id === 'swgr') {
        // An equipment double door (2.4 m wide) the panels come in by
        const big = Math.min(2.4, k.w - 1.2);
        if (big >= 1.6) door(front, k.x0 + Math.min(k.w / 2, big / 2 + 1.0), big, { leaves: 2, side: -1, head: F + (k.id === 'swgr' ? 2.7 : 2.4) });
        else door(front, k.xc, Math.min(1.0, k.w - 0.4), { side: -1 });
        if (k.id === 'swgr' && k.w >= 10) door(front, k.x1 - 1.0, 1.0, { side: -1, hinge: 'b' });   // a second way out of a long switchroom
        if (k.id === 'relay' || !col('relay')) for (let n = Math.floor(k.w / 4.5), i = 0; i < n; i++) win(back, k.x0 + k.w * (i + 0.5) / n, 1.2);
      }
      if (k.id === 'amen') door(front, k.xc, 1.0, { side: -1, hinge: 'b', head: F + 2.4 });   // the main entry, 2400 x 1000
    }
    // Internal doors: each room opens off the main room or the entry
    const toilet = col('amen') && Wi >= 5;
    const yWC = toilet ? yi1 - Math.min(2.4, Wi * 0.4) : null;
    cols.forEach((k, i) => {
      if (i === cols.length - 1) return;
      const pair = k.id + '-' + cols[i + 1].id, yc = yi0 + 1.9;
      if (['lv-relay', 'lv-swgr', 'relay-swgr', 'amen-tel', 'relay-tel'].includes(pair)) door(parts[i], yc, 1.0, { side: 1, hinge: 'a' });
      if (pair === 'relay-amen') door(parts[i], yc, 1.0, { side: -1, hinge: 'a' });
    });
    // Battery room ventilation: a low inlet louvre in the end wall and a high extract fan
    if (col('bat') && Wi >= 4) endL.push({ a: yi0 + 0.6, b: yi0 + 1.4, type: 'win', sill: F + 0.25, head: F + 0.75, side: -1, m: 'door' });
    if (toilet) back.push({ a: col('amen').xc - 0.3, b: col('amen').xc + 0.3, type: 'win', sill: F + 1.7, head: F + 2.2, side: 1 });

    // External walls up to the parapet; the end walls fit between the long ones
    wallRun(g, 'x', -W / 2 + t / 2, -L / 2, L / 2, t, F, Hp, front);
    wallRun(g, 'x', W / 2 - t / 2, -L / 2, L / 2, t, F, Hp, back);
    wallRun(g, 'y', -L / 2 + t / 2, yi0, yi1, t, F, Hp, endL);
    wallRun(g, 'y', L / 2 - t / 2, yi0, yi1, t, F, Hp, endR);
    // Partitions, up to the underside of the roof slab
    cols.forEach((k, i) => { if (i < cols.length - 1) wallRun(g, 'y', k.x1 + ti / 2, yi0, yi1, ti, F, H - slab, parts[i]); });
    // Roof slab inside the parapet, a coping along its top, downpipes at the back corners
    // (in bays over the rooms, the way it is poured, which also keeps each face small for the renderers)
    for (const k of cols) for (let j = 0, nj = Math.max(1, Math.ceil(Wi / 5)); j < nj; j++) Object.assign(g.box(k.xc, yi0 + Wi * (j + 0.5) / nj, H - slab, k.w + ti, Wi / nj, slab, 'roof'), { noPlan: 1, lid: 1 });
    for (const [u, v, dx, dy] of [[0, -W / 2 + t / 2, L, t + 0.06], [0, W / 2 - t / 2, L, t + 0.06], [-L / 2 + t / 2, 0, t + 0.06, W - 2 * t], [L / 2 - t / 2, 0, t + 0.06, W - 2 * t]]) g.box(u, v, Hp, dx, dy, 0.06, 'conc').noPlan = 1;
    for (const u of [-L / 2 + 0.2, L / 2 - 0.2]) for (const s of [-1, 1]) g.cyl(u, s * (W / 2 + 0.08), 0.1, 0.05, H - 0.1, 'steelw').noPlan = 1;
    if (col('bat') && Wi >= 4) louvres(g, 'y', yi0 + 1, -L / 2 + t * 0.2, F + 0.25, 0.8, 0.5);
    // A step up to the floor at each outside door
    const detail = new Detail(g);
    // Parapet flashing, rainwater heads, pipe straps and outlet shoes.
    for (const s of [-1, 1]) {
      detail.box(0, s * (W / 2 - t / 2), Hp - 0.03, L, t + 0.08, 0.035, 'roof');
      for (const x of [-L / 2 + 0.2, L / 2 - 0.2]) {
        const y = s * (W / 2 + 0.08);
        detail.box(x, y, H - 0.14, 0.24, 0.22, 0.25, 'steelw');
        detail.cylAx([x, y, 0.24], [x, y + s * 0.17, 0.16], 0.054, 'steelw');
        for (let z = 0.45; z < H - 0.2; z += 1.45) {
          detail.cyl(x, y, z, 0.062, 0.043, 'galv');
          detail.box(x, y - s * 0.056, z, 0.15, 0.08, 0.043, 'galv');
        }
      }
    }
    for (const o of front) {
      const x = (o.a + o.b) / 2, width = o.b - o.a;
      detail.box(x, -W / 2 - 0.29, o.head + 0.14, width + 0.3, 0.59, 0.06, 'roof');
      for (const s of [-1, 1]) {
        const u = x + s * (width / 2 + 0.075);
        detail.cylAx([u, -W / 2, o.head - 0.22], [u, -W / 2 - 0.43, o.head + 0.15], 0.018, 'steel');
      }
      detail.box(x, -W / 2 - 0.07, o.head + 0.045, 0.34, 0.14, 0.09, 'sign');
    }
    for (const o of front) g.box((o.a + o.b) / 2, -W / 2 - 0.5, 0.1, o.b - o.a + 0.4, 1.0, 0.1, 'conc');

    // Fit-out
    for (const k of cols) {
      const w = k.w;
      if (k.id === 'bat') {
        // Two battery stands (duplicate 110 V DC banks) with an aisle between
        const sl = clamp(Wi - 2.6, 1.5, 6), yc = yi1 - 0.3 - sl / 2;
        // Each stand: a steel rack of two tiers of cells (0.4 m and 0.9 m up) on an acid-proof bund kerb
        const stand = u => {
          g.box(u, yc, F, 1.0, sl + 0.1, 0.05, 'kerb');
          g.box(u, yc, F + 0.05, 0.7, sl, 0.1, 'steelw');
          for (const z of [0.15, 0.65]) g.box(u, yc, F + z, 0.62, sl - 0.1, 0.4, 'batt');
          g.box(u, yc, F + 1.1, 0.7, sl, 0.05, 'steelw');
        };
        if (w >= 2.8) { stand(k.x0 + 0.65); stand(k.x1 - 0.65); } else stand(k.xc);
        // Eyewash station by the door and a floor sump, as IEC 62485-2 asks for a vented lead-acid room
        g.box(k.x1 - 0.3, yi0 + 0.3, F, 0.3, 0.25, 1.1, 'door');
        g.box(k.x0 + 0.4, yi0 + 0.4, F - 0.02, 0.4, 0.4, 0.04, 'trench');
        g.box(-L / 2 + t / 2, yi1 - 0.8, H - 1.0, t + 0.12, 0.5, 0.5, 'door').noPlan = 1;
        labels.push({ text: 'Battery', at: [k.xc, (yi0 + yc - sl / 2) / 2, F] });
      }
      if (k.id === 'lv') {
        // LVAC board on one wall, DC board and chargers on the other, the aisle between
        const n1 = Math.max(1, Math.floor(Math.min(Wi - 3.2, 4.8) / 0.8)), n2 = Math.max(1, Math.floor(Math.min(Wi - 3.6, 3.2) / 0.8));
        for (let i = 0; i < n1; i++) panel(g, 'y', yi1 - 0.3 - n1 * 0.4 + (i - (n1 - 1) / 2) * 0.8 + n1 * 0.0, k.x0 + 0.4, 0.8, 0.6, 2.2, F, 'cab', 1);
        if (w >= 3) for (let i = 0; i < n2; i++) panel(g, 'y', yi1 - 0.3 - n2 * 0.4 + (i - (n2 - 1) / 2) * 0.8, k.x1 - 0.35, 0.8, 0.5, 2.0, F, 'cab', -1);
        labels.push({ text: 'LVAC and DC', at: [k.xc, (yi0 + yi1) / 2 - 1.2, F] });
      }
      if (k.id === 'relay') {
        // Rows of protection and control panels with rear access, a floor trench under each row.
        // 0.9 m behind the first row, 3.1 m clear between rows (a door swinging in from each side
        // still leaves a way through), 2.1 m from the last row to the front wall (TasNetworks).
        const RP = 0.6 + 3.1;
        let nr = clamp(Math.floor((Wi - 0.9 - 0.6 - 2.1) / RP) + 1, 0, 3), np = Math.floor((w - 2.0) / 0.8);
        if (Wi - 0.9 - 0.6 - 2.1 < 0) nr = 0;
        if (P.panels > 0 && nr > 0) { nr = Math.min(nr, Math.ceil(P.panels / Math.max(1, np))); np = Math.min(np, Math.ceil(P.panels / nr)); }
        if (np >= 1 && nr >= 1) {
          for (let r = 0; r < nr; r++) {
            const yb = yi1 - 0.9 - r * RP - 0.3;
            g.box(k.xc, yb, F - 0.02, np * 0.8 + 0.2, 0.7, 0.04, 'trench');
            for (let i = 0; i < np; i++) panel(g, 'x', k.xc + (i - (np - 1) / 2) * 0.8, yb, 0.8, 0.6, 2.2, F);
          }
          // The trench the cables come in by, from the front wall to the rows
          const xt = k.x1 - Math.min(1.5, w / 4), yEnd = yi1 - 0.9 - (nr - 1) * RP;
          g.box(xt, (yi0 + yEnd) / 2, F - 0.02, 0.6, yEnd - yi0, 0.04, 'trench');
          k.cableX = xt;
          labels.push({ text: 'Trench 600, chequer plate', at: [xt - 0.5, yi0 + 1.6, F] });
        }
        // Fire indication panel by the equipment door, wall mounted
        g.box(k.x0 + 0.4, yi0 + 0.1, F + 1.3, 0.4, 0.12, 0.5, 'cab');
        // Wall-mounted split air conditioner over the front panel row, on the back wall
        if (w >= 6) for (const u of [k.x0 + w * 0.3, k.x0 + w * 0.7]) g.box(u, yi1 - 0.12, F + 2.3, 1.0, 0.22, 0.3, 'paint').noPlan = 1;
        // Operator's desk by the front wall, clear of the double door
        if (w >= 7) g.box(k.x1 - 3.2, yi0 + 1.0, F, 2.4, 0.8, 0.75, 'cab');
        labels.push({ text: 'Relay and control', at: [k.xc, nr >= 1 ? yi1 - 0.9 - (nr - 1) * RP - 1.6 : 0, F] });
      }
      if (k.id === 'swgr') {
        // One row of metal-clad switchgear panels, rear access 1 m, the operating aisle in front
        // Front aisle at least 1.5 m (2 m to pull a breaker truck out) before the depth is taken
        const pw = P.pw || 0.8, dP = clamp(Math.min(Wi * 0.2, Wi - 1.0 - 2.0), 1.3, 2.6), np = Math.floor((w - 2.0) / pw), yb = yi1 - 1.0 - dP / 2;
        if (np >= 1) {
          g.box(k.xc, yb, F - 0.02, np * pw, 0.8, 0.04, 'trench');
          for (let i = 0; i < np; i++) {
            panel(g, 'x', k.xc + (i - (np - 1) / 2) * pw, yb, pw, dP, 2.3, F);
            // Pressure relief flap on the roof of each panel, and the busbar chamber line in plan
            g.box(k.xc + (i - (np - 1) / 2) * pw, yb + dP * 0.2, F + 2.3, pw * 0.6, dP * 0.3, 0.12, 'galv').noPlan = 1;
          }
          // The cables run in a trench under the row and leave through the back wall behind it
          k.cableX = k.x1 - Math.min(2, w / 3); k.cableBack = true;
          labels.push({ text: 'Trench 800, GRP covers', at: [k.xc, yb - dP / 2 - 0.35, F] });
        }
        labels.push({ text: 'Switchroom', at: [k.xc, (yi0 + yb - dP / 2) / 2, F] });
      }
      if (k.id === 'tel') {
        cabRow(g, 'x', k.xc, yi1 - 0.9, clamp(Math.floor((w - 0.6) / 0.6), 1, 5), 0.6, 0.8, 2.2, F);
        labels.push({ text: 'Telecom', at: [k.xc, (yi0 + yi1 - 1.3) / 2, F] });
      }
      if (k.id === 'amen') {
        if (toilet) {
          wallRun(g, 'x', yWC - ti / 2, k.x0, k.x1, ti, F, H - slab, [{ a: k.x0 + 0.3, b: k.x0 + 1.1, type: 'door', head: F + 2.1, side: -1, hinge: 'a' }]);
          g.box(k.x1 - 0.45, yi1 - 0.35, F, 0.4, 0.7, 0.4, 'porc');
          g.box(k.x0 + 0.35, yi1 - 0.25, F + 0.8, 0.5, 0.4, 0.15, 'porc');
          labels.push({ text: 'WC', at: [k.xc, (yWC + yi1) / 2, F] });
        }
        // Pantry bench on the far wall
        const yTop = toilet ? yWC : yi1, bl = Math.min(1.8, (yTop - yi0) / 2);
        g.box(k.x1 - 0.3, yTop - 0.3 - bl / 2, F, 0.6, bl, 0.9, 'cab');
        labels.push({ text: 'Entry', at: [k.xc, (yi0 + yTop) / 2, F] });
      }
    }
    // Cable entry through the wall facing the yard: ducts through the wall and a draw pit outside
    const ce = cols.find(k => k.id === 'swgr' && k.cableX != null) || cols.find(k => k.cableX != null);
    if (ce) {
      const sy = ce.cableBack ? 1 : -1;
      g.box(ce.cableX, sy * (W / 2 + 0.9), 0, 0.9, 1.8, 0.12, 'trench');
      g.box(ce.cableX, sy * (W / 2 - t / 2), F - 0.25, 0.6, t + 0.02, 0.2, 'trench');
      labels.push({ text: 'Cable entry', at: [ce.cableX + 1.4, sy * (W / 2 + 0.9), 0] });
    }
    // Air conditioning condensers on the ground behind the main room
    const ac = col('relay') || col('swgr') || cols[0];
    if (ac.w >= 3) for (const u of [ac.x0 + ac.w / 3, ac.x0 + 2 * ac.w / 3]) if (!ce || !ce.cableBack || Math.abs(u - ce.cableX) > 1.2) { g.box(u, W / 2 + 0.55, 0.1, 1.0, 0.45, 0.8, 'cab'); circle(g, u, W / 2 + 0.55, 0.92, 0.18);
      detail.cyl(u, W / 2 + 0.55, 0.9, 0.19, 0.01, 'steelw');
      for (const r of [0.065, 0.12, 0.18]) detail.ring(u, W / 2 + 0.55, 0.916, r, 0.006, 'galv');
      for (let i = 0; i < 4; i++) detail.box(u, W / 2 + 0.55, 0.918, 0.37, 0.009, 0.01, 'steel', i * Math.PI / 4); }
    return { prims: g.p, term: {}, foot: { x: L / 2, y: W / 2 }, labels: P.rooms === 'off' ? [] : labels };
  },
});
