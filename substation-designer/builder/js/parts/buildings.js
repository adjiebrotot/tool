/* Buildings and secondary equipment: the control and relay building, the bay marshalling kiosks
   and the standby diesel generator.

   The control building is drawn as a building, not a box: external walls (250 mm) on a raised
   floor slab (finished floor level +0.30), internal partitions (150 mm), rooms laid out from its
   length and width the way a secondary design engineer would: battery room with its own outside
   door and ventilation (IEC 62485-2), LVAC and DC distribution room, relay and control room with
   rows of panels and an equipment double door, telecom room, and an entry with pantry and WC
   where the length allows. Doors open outward on the escape route (IEC 61936-1 7.5). Cables come
   in from the yard through the front wall (local -y, the doors' side) into a floor trench; in a
   switchgear building they leave from the trench under the panel row through the back wall. A flat roof sits
   behind a 600 mm parapet.

   Plan symbols: a wall over a door or window head is left out of the plan (noPlan), so the plan
   reads as a floor plan cut at about 1.2 m; door swings are drawn in the plan only (planOnly). */

import { Geo, def, r2 } from './common.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const XY = (ax, u, v) => ax === 'x' ? [u, v] : [v, u];

/* A straight wall along ax ('x' or 'y') whose centre line is at c across it, from a to b along
   it, t thick, z0 to z1. ops: openings { a, b, type: 'door' | 'win', head, sill, leaves, side,
   hinge, m } where side (+1 or -1) is the way a door opens across the wall, hinge ('a' or 'b')
   the jamb a single leaf hangs on and m what fills a window (glass, or a louvre). */
function wallRun(g, ax, c, a, b, t, z0, z1, ops = [], zf = 0.3) {
  const bx = (u0, u1, zA, zB, m, th = t, off = 0) => {
    if (u1 - u0 < 0.005 || zB - zA < 0.005) return null;
    const [x, y] = XY(ax, (u0 + u1) / 2, c + off), [dx, dy] = XY(ax, u1 - u0, th);
    return g.box(x, y, zA, dx, dy, zB - zA, m);
  };
  let u = a;
  for (const o of ops.slice().sort((p, q) => p.a - q.a)) {
    bx(u, o.a, z0, z1, 'bld');
    if (o.type === 'win') {
      bx(o.a, o.b, z0, o.sill, 'bld');
      bx(o.a, o.b, o.sill, o.head, o.m || 'glass', o.m ? t * 0.6 : 0.06);
      const hd = bx(o.a, o.b, o.head, z1, 'bld'); if (hd) hd.noPlan = 1;
      const sl = bx(o.a - 0.05, o.b + 0.05, o.sill - 0.05, o.sill, 'conc', t + 0.08, (o.side || 1) * 0.04); if (sl) sl.noPlan = 1;
    } else {
      const hd = bx(o.a, o.b, o.head, z1, 'bld'); if (hd) hd.noPlan = 1;
      const n = o.leaves || 1, w = (o.b - o.a) / n;
      for (let i = 0; i < n; i++) {
        const lf = bx(o.a + i * w + 0.01, o.a + (i + 1) * w - 0.01, zf, o.head, 'door', 0.05); if (lf) lf.noPlan = 1;
      }
      swing(g, ax, c, t, o, zf);
    }
    u = o.b;
  }
  bx(u, b, z0, z1, 'bld');
}
// The plan symbol of a door: each leaf drawn open at 90 degrees and the arc its edge sweeps.
function swing(g, ax, c, t, o, zf) {
  const n = o.leaves || 1, w = (o.b - o.a) / n, s = o.side || 1, z = zf + 0.02;
  const hinges = n === 2 ? [[o.a, 1], [o.b, -1]] : o.hinge === 'b' ? [[o.b, -1]] : [[o.a, 1]];
  for (const [hu, dir] of hinges) {
    const v0 = c + s * t / 2;
    const [x, y] = XY(ax, hu + dir * 0.025, v0 + s * w / 2), [dx, dy] = XY(ax, 0.05, w);
    g.box(x, y, z, dx, dy, 0.02, 'steelw').planOnly = 1;
    const pts = [];
    for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 * i / 10; pts.push([...XY(ax, hu + dir * w * Math.sin(a), v0 + s * w * Math.cos(a)), z + 0.02]); }
    g.tube(pts, 0.006, 'steelw').planOnly = 1;
  }
}
// A row of n cabinets along ax, centred on (u, v), each w wide and d deep.
function cabRow(g, ax, u, v, n, w, d, h, z, m = 'cab') {
  for (let i = 0; i < n; i++) {
    const [x, y] = XY(ax, u + (i - (n - 1) / 2) * w, v), [dx, dy] = XY(ax, w - 0.02, d);
    g.box(x, y, z, dx, dy, h, m);
  }
}

def({
  type: 'bld', name: 'Control building', short: 'Control building', group: 'site', desig: 'B1', kind: 'item',
  params: [
    { k: 'L', label: 'Length', unit: 'm', min: 3, max: 120, step: 0.5, def: () => 24 },
    { k: 'W', label: 'Width', unit: 'm', min: 2, max: 60, step: 0.5, def: () => 10 },
    { k: 'H', label: 'Height', unit: 'm', min: 2.5, max: 20, step: 0.1, def: () => 4.5, tip: 'Finished ground to the top of the roof slab. The parapet stands 0.6 m above it.' },
    { k: 'label', label: 'Name on the drawing', text: true, def: () => 'Control and relay building' },
    { k: 'use', label: 'Use', opts: [['control', 'Control and relay'], ['swgr', 'Indoor switchgear with control']], def: (c, P) => /switchgear|switchroom/i.test(P.label || '') ? 'swgr' : 'control', tip: 'Sets the rooms. Control and relay: battery, LVAC and DC, relay and control, telecom, entry and WC. Indoor switchgear adds a switchroom with a row of panels.' },
    { k: 'rooms', label: 'Rooms', opts: [['on', 'Laid out'], ['off', 'Shell only']], def: () => 'on', tip: 'Cables come in through the front wall, where the doors are (the back wall, behind the panels, in a switchgear building). Turn the building so that wall faces the yard.' },
  ],
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, H = Math.max(2.5, P.H);
    const F = 0.3, t = L >= 6 && W >= 4 ? 0.25 : 0.2, ti = 0.15, Hp = H + 0.6, slab = 0.2;
    const xi0 = -L / 2 + t, xi1 = L / 2 - t, yi0 = -W / 2 + t, yi1 = W / 2 - t, Li = xi1 - xi0, Wi = yi1 - yi0;
    const labels = [];
    // Paved apron and the raised floor slab
    g.box(0, 0, 0, L + 2, W + 2, 0.1, 'conc');
    g.box(0, 0, 0, L + 0.1, W + 0.1, F, 'conc');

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
      if (k.id === 'amen') door(front, k.xc, 1.0, { side: -1, hinge: 'b' });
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
    for (const k of cols) for (let j = 0, nj = Math.max(1, Math.ceil(Wi / 5)); j < nj; j++) g.box(k.xc, yi0 + Wi * (j + 0.5) / nj, H - slab, k.w + ti, Wi / nj, slab, 'roof').noPlan = 1;
    for (const [u, v, dx, dy] of [[0, -W / 2 + t / 2, L, t + 0.06], [0, W / 2 - t / 2, L, t + 0.06], [-L / 2 + t / 2, 0, t + 0.06, W - 2 * t], [L / 2 - t / 2, 0, t + 0.06, W - 2 * t]]) g.box(u, v, Hp, dx, dy, 0.06, 'conc').noPlan = 1;
    for (const u of [-L / 2 + 0.2, L / 2 - 0.2]) g.cyl(u, W / 2 + 0.08, 0.1, 0.05, H - 0.1, 'steelw').noPlan = 1;
    // A step up to the floor at each outside door
    for (const o of front) g.box((o.a + o.b) / 2, -W / 2 - 0.5, 0.1, o.b - o.a + 0.4, 1.0, 0.1, 'conc');

    // Fit-out
    for (const k of cols) {
      const w = k.w;
      if (k.id === 'bat') {
        // Two battery stands (duplicate 110 V DC banks) with an aisle between
        const sl = clamp(Wi - 2.6, 1.5, 6), yc = yi1 - 0.3 - sl / 2;
        if (w >= 2.8) { g.box(k.x0 + 0.5, yc, F, 0.8, sl, 1.1, 'batt'); g.box(k.x1 - 0.5, yc, F, 0.8, sl, 1.1, 'batt'); }
        else g.box(k.xc, yc, F, 0.8, sl, 1.1, 'batt');
        g.box(-L / 2 + t / 2, yi1 - 0.8, H - 1.0, t + 0.12, 0.5, 0.5, 'door').noPlan = 1;
        labels.push({ text: 'Battery', at: [k.xc, (yi0 + yc - sl / 2) / 2, F] });
      }
      if (k.id === 'lv') {
        // LVAC board on one wall, DC board and chargers on the other, the aisle between
        const n1 = Math.max(1, Math.floor(Math.min(Wi - 3.2, 4.8) / 0.8)), n2 = Math.max(1, Math.floor(Math.min(Wi - 3.6, 3.2) / 0.8));
        cabRow(g, 'y', yi1 - 0.3 - n1 * 0.4, k.x0 + 0.4, n1, 0.8, 0.6, 2.2, F);
        if (w >= 3) cabRow(g, 'y', yi1 - 0.3 - n2 * 0.4, k.x1 - 0.35, n2, 0.8, 0.5, 2.0, F);
        labels.push({ text: 'LVAC and DC', at: [k.xc, (yi0 + yi1) / 2 - 1.2, F] });
      }
      if (k.id === 'relay') {
        // Rows of protection and control panels with rear access, a floor trench under each row
        const nr = clamp(Math.floor((Wi - 0.8 - 2.6 + 1.4) / 2.0), 0, 3), np = Math.floor((w - 2.0) / 0.8);
        if (np >= 1 && nr >= 1) {
          for (let r = 0; r < nr; r++) {
            const yb = yi1 - 0.8 - r * 2.0 - 0.3;
            g.box(k.xc, yb, F - 0.02, np * 0.8 + 0.2, 0.7, 0.04, 'trench');
            cabRow(g, 'x', k.xc, yb, np, 0.8, 0.6, 2.2, F);
          }
          // The trench the cables come in by, from the front wall to the rows
          const xt = k.x1 - Math.min(1.5, w / 4), yEnd = yi1 - 0.8 - (nr - 1) * 2.0;
          g.box(xt, (yi0 + yEnd) / 2, F - 0.02, 0.6, yEnd - yi0, 0.04, 'trench');
          k.cableX = xt;
        }
        // Operator's desk by the front wall, clear of the double door
        if (w >= 7) g.box(k.x1 - 3.2, yi0 + 1.0, F, 2.4, 0.8, 0.75, 'cab');
        labels.push({ text: 'Relay and control', at: [k.xc, nr >= 1 ? yi1 - 0.8 - nr * 2.0 + 0.3 : 0, F] });
      }
      if (k.id === 'swgr') {
        // One row of metal-clad switchgear panels, rear access 1 m, the operating aisle in front
        const dP = clamp(Wi * 0.2, 1.3, 2.4), np = Math.floor((w - 2.0) / 0.8), yb = yi1 - 1.0 - dP / 2;
        if (np >= 1) {
          g.box(k.xc, yb, F - 0.02, np * 0.8, 0.8, 0.04, 'trench');
          cabRow(g, 'x', k.xc, yb, np, 0.8, dP, 2.3, F);
          // The cables run in a trench under the row and leave through the back wall behind it
          k.cableX = k.x1 - Math.min(2, w / 3); k.cableBack = true;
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
    }
    // Air conditioning condensers on the ground behind the main room
    const ac = col('relay') || col('swgr') || cols[0];
    if (ac.w >= 3) for (const u of [ac.x0 + ac.w / 3, ac.x0 + 2 * ac.w / 3]) if (!ce || !ce.cableBack || Math.abs(u - ce.cableX) > 1.2) g.box(u, W / 2 + 0.55, 0.1, 1.0, 0.45, 0.8, 'cab');
    return { prims: g.p, term: {}, foot: { x: L / 2, y: W / 2 }, labels: P.rooms === 'off' ? [] : labels };
  },
});

def({
  type: 'kiosk', name: 'Marshalling kiosk', short: 'Kiosk', group: 'site', desig: 'K1', kind: 'item',
  params: [{ k: 'L', label: 'Width', unit: 'm', min: 0.4, max: 6, step: 0.05, def: () => 1.2 },
    { k: 'W', label: 'Depth', unit: 'm', min: 0.3, max: 3, step: 0.05, def: () => 0.6 },
    { k: 'H', label: 'Height', unit: 'm', min: 0.5, max: 3.5, step: 0.05, def: () => 1.9, tip: 'Height of the cabinet on its plinth. An outdoor IP55 kiosk is usually 1.8 to 2.2 m.' }],
  // Doors at the front (local -y); the cables come up into it from the trench behind (local +y).
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, H = P.H, pz = 0.2;
    g.box(0, 0, 0, L + 0.4, W + 0.4, pz, 'conc');
    g.box(0, 0, pz, L, W, H, 'cab');
    g.box(0, 0.02, pz + H, L + 0.08, W + 0.12, 0.05, 'cab').noPlan = 1;   // rain hood
    const n = L >= 0.9 ? 2 : 1, w = L / n;
    for (let i = 0; i < n; i++) g.box(-L / 2 + (i + 0.5) * w, -W / 2 - 0.01, pz + 0.05, w - 0.04, 0.02, H - 0.1, 'door').noPlan = 1;
    swing(g, 'x', -W / 2, 0, { a: -L / 2, b: L / 2, leaves: n, side: -1 }, pz);
    for (const s of [-1, 1]) g.box(s * (L / 2 + 0.005), 0, pz + H - 0.45, 0.01, W * 0.6, 0.25, 'door').noPlan = 1;   // vent louvres
    return { prims: g.p, term: {}, foot: { x: L / 2 + 0.2, y: W / 2 + 0.2 } };
  },
});

def({
  type: 'dg', name: 'Standby diesel generator', short: 'Diesel generator', group: 'site', desig: 'DG1', kind: 'item',
  params: [{ k: 'kva', label: 'Rating', unit: 'kVA', min: 20, max: 2500, step: 10, def: () => 200, tip: 'Backs up the LVAC supply when both station service transformers are out.' },
    { k: 'L', label: 'Length', unit: 'm', min: 1.5, max: 14, step: 0.1, def: (c, P) => r2(clamp(2.6 + P.kva / 120, 3, 12)) },
    { k: 'W', label: 'Width', unit: 'm', min: 0.8, max: 4, step: 0.05, def: (c, P) => r2(clamp(1.1 + P.kva / 1500, 1.2, 2.5)) },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 4, step: 0.05, def: (c, P) => r2(clamp(1.8 + P.kva / 3000, 1.9, 2.8)) }],
  // A sound-proofed enclosure on its base fuel tank, on a bunded plinth; radiator end at local +x.
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, H = P.H, bL = L + 1.2, bW = W + 1.2;
    g.box(0, 0, 0, bL, bW, 0.2, 'conc');
    for (const [u, v, dx, dy] of [[0, -bW / 2 + 0.075, bL, 0.15], [0, bW / 2 - 0.075, bL, 0.15], [-bL / 2 + 0.075, 0, 0.15, bW - 0.3], [bL / 2 - 0.075, 0, 0.15, bW - 0.3]]) g.box(u, v, 0.2, dx, dy, 0.25, 'conc');
    g.box(0, 0, 0.2, L, W, 0.5, 'tank');
    g.box(0, 0, 0.7, L, W, H - 0.5, 'cab');
    g.box(L / 2 + 0.01, 0, 0.9, 0.02, W * 0.8, H - 0.8, 'door').noPlan = 1;
    for (const s of [-1, 1]) for (const u of [-L / 4, L / 6]) g.box(u, s * (W / 2 + 0.01), 0.75, Math.min(1.0, L / 4), 0.02, H - 0.7, 'door').noPlan = 1;
    g.cyl(-L / 2 + 0.4, 0, 0.2 + H, 0.09, 1.1, 'steel');
    return { prims: g.p, term: {}, foot: { x: bL / 2, y: bW / 2 } };
  },
});
