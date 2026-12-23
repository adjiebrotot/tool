/* Control building (bld): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other buildings is in buildings.js. */

import { Detail, face, placard } from './detail.js';
import { recessedFan } from './cooling.js';
import { def, Geo, riser } from './common.js';
import { clamp, louvres, wallRun, panel, cabRow, circle } from './buildings.js';

/* An air conditioner's outdoor unit against a wall on its -y side, centred on (x, y), its feet at z:
   a coated steel casing on two rails, the fan in its front face blowing away from the wall, the
   service panel with its grille beside the fan, the finned coil at its back. */
function condenser(g, d, x, y, z) {
  const w = 1.0, dp = 0.45, h = 0.8, dep = 0.2, xf = x - 0.18, r = 0.275, zf = z + 0.42;
  g.box(x, y, z, w, dp, h, 'cab').only2d = true;
  circle(g, x, y, z + h + 0.02, 0.18);
  for (const s of [-1, 1]) d.box(x + s * 0.36, y, z, 0.05, dp + 0.06, 0.04, 'galv');
  d.box(x, y - dep / 2, z + 0.04, w, dp - dep, h - 0.04, 'cab');
  // The front part of the casing, open round the fan
  d.box(x, y + dp / 2 - dep / 2, z + 0.04, dep, w, h - 0.04, 'cab', Math.PI / 2).bores = [[x - xf, zf - z - 0.04 - (h - 0.04) / 2, r]];
  recessedFan(g, [xf, y + dp / 2, zf], [0, 1, 0], r, dep, { ph: x });
  d.box(x, y, z + h, w + 0.02, dp + 0.02, 0.012, 'cab');
  // Service panel: its grille, the maker's label and the pipe valves on the side
  const F = face(g, [x + 0.32, y + dp / 2, z], [0, 1, 0]);
  F.panel(0, 0.1, 0.004, h - 0.14, 0, 0.001, 'steelw');
  for (let i = 0; i < 9; i++) F.panel(0, 0.4 + i * 0.032, 0.24, 0.012, 0, 0.004, 'steelw');
  F.panel(0.03, 0.16, 0.12, 0.05, 0, 0.002, 'sign');
  for (const v of [0, 0.07]) { d.cylAx([x + w / 2, y - 0.06 + v, z + 0.2], [x + w / 2 + 0.05, y - 0.06 + v, z + 0.2], 0.014, 'brass'); d.cylAx([x + w / 2 + 0.05, y - 0.06 + v, z + 0.2], [x + w / 2 + 0.065, y - 0.06 + v, z + 0.2], 0.018, 'brass').hex = true; }
}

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
      if (k.id === 'bat') door(front, k.xc, 1.0, { side: -1, hinge: 'a', room: 'bat' });
      if (k.id === 'lv') door(front, k.xc, 1.0, { side: -1, hinge: 'b', room: 'lv' });
      if (k.id === 'relay' || k.id === 'swgr') {
        // An equipment double door (2.4 m wide) the panels come in by
        const big = Math.min(2.4, k.w - 1.2);
        if (big >= 1.6) door(front, k.x0 + Math.min(k.w / 2, big / 2 + 1.0), big, { leaves: 2, side: -1, head: F + (k.id === 'swgr' ? 2.7 : 2.4), room: k.id });
        else door(front, k.xc, Math.min(1.0, k.w - 0.4), { side: -1, room: k.id });
        if (k.id === 'swgr' && k.w >= 10) door(front, k.x1 - 1.0, 1.0, { side: -1, hinge: 'b', room: 'swgr' });   // a second way out of a long switchroom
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
    // Outside each door a landing at floor level (+0.30), so a door that swings out never opens over
    // a step, then one 100 mm step down to the apron. The equipment double door gets a ramp in its
    // place instead, the way panels come in on a pallet jack (PJM relay building guide; Western Power
    // asks for an equipment landing a board can be delivered over).
    for (const o of front) {
      const x = (o.a + o.b) / 2, wd = o.b - o.a + 0.6;
      if (o.leaves === 2) {
        g.box(x, -W / 2 - 0.125, 0.1, wd, 0.25, F - 0.1, 'conc');
        // The ramp from the landing down to the apron, poured on a fall: drawn as thin lifts
        for (let i = 0, n = 10; i < n; i++) {
          const dy = 0.75 * (n - i) / n;
          const q = g.box(x, -W / 2 - 0.25 - dy / 2, 0.1, wd, dy, (F - 0.1) * (i + 0.5) / n, 'conc');
          if (i) q.noPlan = 1;
        }
      } else {
        g.box(x, -W / 2 - 0.3, 0.1, wd, 0.6, F - 0.1, 'conc');
        g.box(x, -W / 2 - 0.775, 0.1, wd, 0.35, (F - 0.1) / 2, 'conc');
      }
    }

    // Fit-out
    for (const k of cols) {
      const w = k.w;
      if (k.id === 'bat') {
        // Two battery stands (duplicate 110 V DC banks) with an aisle between
        const sl = clamp(Wi - 2.6, 1.5, 6), yc = yi1 - 0.3 - sl / 2;
        // Each stand: a steel rack of two tiers of cells (0.4 m and 0.9 m up) on an acid-proof bund kerb
        // Each tier is a row of 2 V vented or valve regulated cells, 200 mm apart (55 cells make
        // 110 V: about 28 a tier), joined by bolted intercell links, with the bank's fused isolator
        // at the end of the stand nearest the door.
        const stand = u => {
          g.box(u, yc, F, 1.0, sl + 0.1, 0.05, 'kerb');
          g.box(u, yc, F + 0.05, 0.7, sl, 0.1, 'steelw');
          g.box(u, yc, F + 0.15, 0.62, sl - 0.1, 0.9, 'batt').planOnly = 1;
          const n = Math.max(1, Math.floor((sl - 0.1) / 0.2)), y0 = yc - (n - 1) * 0.1;
          for (const z of [0.15, 0.65]) {
            if (z > 0.2) g.box(u, yc, F + z - 0.04, 0.7, sl, 0.04, 'steelw').noPlan = 1;
            for (let i = 0; i < n; i++) { detail.box(u, y0 + i * 0.2, F + z, 0.5, 0.18, 0.33, 'batt'); detail.box(u, y0 + i * 0.2, F + z + 0.33, 0.48, 0.17, 0.03, 'paint'); }
            for (const s of [-1, 1]) detail.box(u + s * 0.14, yc, F + z + 0.36, 0.035, (n - 1) * 0.2 + 0.06, 0.012, 'cu');
          }
          for (let y = yc - sl / 2 + 0.02; y <= yc + sl / 2 - 0.01; y += Math.max(0.6, (sl - 0.04) / Math.max(1, Math.round((sl - 0.04) / 1.2)))) {
            for (const s of [-1, 1]) detail.box(u + s * 0.33, y, F + 0.15, 0.04, 0.04, 1.0, 'steelw');
          }
          // open at the top, so the cells can be read and topped up from the aisle
          for (const s of [-1, 1]) g.box(u + s * 0.33, yc, F + 1.1, 0.05, sl, 0.05, 'steelw');
          detail.box(u, yc - sl / 2 - 0.1, F + 0.6, 0.34, 0.2, 0.42, 'cab');
        };
        if (w >= 2.8) { stand(k.x0 + 0.65); stand(k.x1 - 0.65); } else stand(k.xc);
        // Eyewash station by the door and a floor sump, as IEC 62485-2 asks for a vented lead-acid room
        g.box(k.x1 - 0.3, yi0 + 0.3, F, 0.3, 0.25, 1.1, 'door');
        g.box(k.x0 + 0.4, yi0 + 0.4, F - 0.02, 0.4, 0.4, 0.04, 'trench');
        // The extract fan high in the end wall, an axial fan in a wall sleeve blowing out through its guard
        const ye = yi1 - 0.8, ze = H - 0.75;
        Object.assign(g.box(-L / 2 + t / 2, ye, H - 1.0, t + 0.12, 0.5, 0.5, 'door'), { noPlan: 1, only2d: true });
        detail.box(-L / 2 + t / 2 + 0.03, ye, H - 1.0, t + 0.06, 0.5, 0.5, 'paint');
        detail.box(-L / 2 - 0.08, ye, H - 1.0, 0.16, 0.5, 0.5, 'paint').bores = [[0, 0, 0.2]];
        recessedFan(g, [-L / 2 - 0.16, ye, ze], [-1, 0, 0], 0.2, 0.16);
        for (const s of [-1, 1]) detail.box(-L / 2 - 0.13, ye + s * 0.255, H - 1.0, 0.26, 0.012, 0.52, 'galv');   // rain hood
        detail.box(-L / 2 - 0.14, ye, H - 0.49, 0.28, 0.522, 0.012, 'galv');
        // Hydrogen rises: a detector on the ceiling over the cells, and a spill kit by the eyewash
        if (H - slab - F > 2.2) detail.cyl(k.xc, yc, H - slab - 0.06, 0.06, 0.06, 'sign');
        detail.box(k.x1 - 0.75, yi0 + 0.25, F, 0.45, 0.3, 0.55, 'warn');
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
            (k.rows = k.rows || []).push({ y: yb, len: np * 0.8 });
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
        // Operator's desk by the front wall, clear of the double door
        if (w >= 7) {
          g.box(k.x1 - 3.2, yi0 + 1.0, F, 2.4, 0.8, 0.75, 'cab');
          // The station HMI: two screens and a keyboard on the desk, the operator facing the front wall
          for (const s of [-1, 1]) {
            detail.box(k.x1 - 3.2 + s * 0.33, yi0 + 0.78, F + 0.75, 0.2, 0.16, 0.02, 'steelw');
            detail.box(k.x1 - 3.2 + s * 0.33, yi0 + 0.78, F + 0.77, 0.05, 0.04, 0.2, 'steelw');
            detail.box(k.x1 - 3.2 + s * 0.33, yi0 + 0.74, F + 0.9, 0.6, 0.04, 0.36, 'steelw');
            detail.box(k.x1 - 3.2 + s * 0.33, yi0 + 0.765, F + 0.92, 0.56, 0.01, 0.32, 'glass');
          }
          detail.box(k.x1 - 3.2, yi0 + 1.1, F + 0.75, 0.45, 0.15, 0.02, 'steelw');
        }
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
    // Air conditioning: two split systems (duty and standby, each sized for the whole room), the
    // condensers on the ground behind the main room, each with its isolator on the wall and its
    // refrigerant pipes in a covered duct up the wall to the head unit inside over the back row.
    const ac = col('relay') || col('swgr') || cols[0], zc = H - slab, zU = Math.min(F + 2.3, zc - 0.35);
    const clearOf = (list, u, pad) => list.every(o => u < o.a - pad || u > o.b + pad);
    if (ac.w >= 3) for (const u of [ac.x0 + ac.w / 3, ac.x0 + 2 * ac.w / 3]) if (!ce || !ce.cableBack || Math.abs(u - ce.cableX) > 1.2) { condenser(g, detail, u, W / 2 + 0.55, 0.1);
      // the finned coil on the condenser's back face, and its isolator on the wall beside it
      detail.box(u, W / 2 + 0.55 - 0.23, 0.18, 0.92, 0.012, 0.64, 'galv');
      if (clearOf(back, u - 0.7, 0.1)) detail.box(u - 0.7, W / 2 + 0.04, 1.0, 0.12, 0.08, 0.18, 'cab');
      if (zU < F + 1.6 || (zU < F + 2.25 && !clearOf(back, u, 0.55))) continue;
      g.box(u, yi1 - 0.12, zU, 1.0, 0.22, 0.3, 'paint').noPlan = 1;
      const ud = [u, u + 0.6, u - 0.6].find(v => clearOf(back, v, 0.08));
      if (ud == null) continue;
      detail.box(ud, W / 2 + 0.06, 0.45, 0.1, 0.12, zU + 0.15 - 0.45, 'paint');
      if (Math.abs(ud - u) > 0.01) detail.box((u + ud) / 2, W / 2 + 0.06, zU + 0.1, Math.abs(ud - u) + 0.1, 0.12, 0.1, 'paint');
      detail.box(u, W / 2 - t / 2, zU + 0.1, 0.12, t + 0.14, 0.1, 'paint');
      detail.cylAx([ud, W / 2 + 0.08, 0.45], [ud, W / 2 + 0.33, 0.45], 0.012, 'cu');
    }

    // ---- Building services, fixings and the roof ----------------------------------------------
    const zt = F + Math.min(2.55, zc - F - 0.35);   // overhead cable ladder, clear over the 2.2 m panels
    const xy = (ax, u, v) => ax === 'x' ? [u, v] : [v, u];
    // A galvanised cable ladder along x or y on trapeze hangers from the slab, its rungs 300 mm apart
    // and a bare copper earth wire run along one rail (PJM: a continuous earth on every tray)
    const ladder = (ax, a, b, v, z, wd) => {
      const ln = Math.abs(b - a), m = (a + b) / 2;
      if (ln < 0.3) return;
      for (const s of [-1, 1]) detail.box(...xy(ax, m, v + s * wd / 2), z, ...xy(ax, ln, 0.012), 0.08, 'galv');
      const nR = Math.min(300, Math.floor(ln / 0.3));
      for (let i = 0; i <= nR; i++) detail.box(...xy(ax, Math.min(a, b) + ln * i / nR, v), z + 0.005, ...xy(ax, 0.025, wd), 0.012, 'galv');
      detail.box(...xy(ax, m, v + wd / 2 - 0.02), z + 0.02, ...xy(ax, ln, 0.008), 0.008, 'cu');
      const nH = Math.max(1, Math.round(ln / 1.8));
      for (let i = 0; i <= nH; i++) {
        const u = Math.min(a, b) + 0.1 + (ln - 0.2) * i / nH;
        detail.box(...xy(ax, u, v), z - 0.04, ...xy(ax, 0.04, wd + 0.12), 0.04, 'galv');
        for (const s of [-1, 1]) detail.cyl(...xy(ax, u, v + s * (wd / 2 + 0.04)), z - 0.04, 0.006, zc - z + 0.04, 'steel');
      }
    };
    const inRoom = u => cols.find(k => u > k.x0 + 0.15 && u < k.x1 - 0.15);
    if (zt >= F + 2.3) {
      // Over each panel row a ladder the panel wiring drops into; a cross ladder over the cable
      // trench; and a spine near the front wall through every room the DC and telecom cables reach,
      // with a fire-stop pillow box where it goes through each partition.
      const rl = col('relay'), ys = yi0 + 0.45;
      if (rl && rl.rows) {
        for (const r of rl.rows) ladder('x', rl.xc - r.len / 2, rl.xc + r.len / 2, r.y, zt, 0.45);
        const xr = rl.cableX != null ? rl.cableX : rl.xc;
        ladder('y', ys + 0.25, Math.max(...rl.rows.map(r => r.y)) - 0.25, xr, zt, 0.3);
      }
      const sp = cols.filter(k => k.id !== 'swgr');
      if (sp.length) {
        const xa = sp.length > 1 ? sp[0].xc : sp[0].x0 + 0.4, xb = sp.length > 1 ? sp[sp.length - 1].xc : sp[0].x1 - 0.4;
        ladder('x', xa, xb, ys, zt, 0.3);
        cols.forEach((k, i) => { const x = k.x1 + ti / 2; if (i < cols.length - 1 && x > xa && x < xb) detail.box(x, ys, zt - 0.02, ti + 0.1, 0.42, 0.18, 'paint'); });
      }
    }
    // Ceiling lights (LED battens about 3 m apart), and an aspirating smoke detection pipe along the
    // ceiling through every room to its detector by the fire indication panel (VESDA, as Western
    // Power specifies for relay rooms)
    for (const k of cols) {
      const nx = clamp(Math.round(k.w / 3), 1, 14), ny = clamp(Math.round(Wi / 3), 1, 10);
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x = k.x0 + k.w * (i + 0.5) / nx, y = yi0 + Wi * (j + 0.5) / ny;
        detail.box(x, y, zc - 0.07, 0.16, Math.min(1.2, Wi / ny - 0.3), 0.07, 'sign');
      }
    }
    if (zc - F > 2.2) {
      const yv = (yi0 + yi1) / 2 + 0.3;
      g.tube([[cols[0].x0 + 0.3, yv, zc - 0.05], [cols[cols.length - 1].x1 - 0.3, yv, zc - 0.05]], 0.0125, 'indC').only3d = true;
      const rl = col('relay');
      if (rl) {
        const xv = rl.x0 + 0.95;
        detail.box(xv, yi0 + 0.08, F + 1.3, 0.35, 0.14, 0.3, 'cab');
        g.tube([[xv, yi0 + 0.1, F + 1.6], [xv, yi0 + 0.1, zc - 0.05], [xv, yv, zc - 0.05]], 0.0125, 'indC').only3d = true;
      }
    }

    // At every outside door: a panic bar on each leaf and a closer inside, a lit exit sign over it,
    // a CO2 extinguisher on the wall beside it, and a bulkhead light outside (PJM: emergency and
    // doorway lighting, exits with panic bars; Western Power: self-closing doors)
    const yLeaf = -W / 2 + t / 2 + 0.025;
    for (const o of front) {
      if (o.type !== 'door') continue;
      const n = o.leaves || 1, lw = (o.b - o.a) / n;
      for (let i = 0; i < n; i++) {
        const a = o.a + i * lw, hingeA = n === 2 ? i === 0 : o.hinge !== 'b';
        detail.box(a + lw / 2, yLeaf + 0.04, F + 0.95, lw - 0.2, 0.05, 0.07, 'alu');
        for (const e of [0.1, lw - 0.1]) detail.box(a + e, yLeaf + 0.025, F + 0.92, 0.05, 0.05, 0.13, 'steelw');
        const xc = hingeA ? a + 0.3 : a + lw - 0.3;
        detail.box(xc, yLeaf + 0.04, o.head - 0.13, 0.28, 0.06, 0.07, 'steelw');
        detail.box(xc + (hingeA ? 0.12 : -0.12), yLeaf + 0.1, o.head - 0.06, 0.04, 0.12, 0.025, 'steelw');
      }
      if (o.head + 0.32 < zc) detail.box((o.a + o.b) / 2, yi0 + 0.03, o.head + 0.12, 0.36, 0.05, 0.16, 'indO');
      const xe = [o.b + 0.4, o.a - 0.4].find(u => inRoom(u) && clearOf(front, u, 0.15));
      if (xe != null) {
        detail.box(xe, yi0 + 0.02, F + 0.4, 0.14, 0.04, 0.08, 'steelw');
        detail.cyl(xe, yi0 + 0.13, F + 0.42, 0.085, 0.62, 'indC');
        detail.cyl(xe, yi0 + 0.13, F + 1.04, 0.025, 0.12, 'steelw');
        detail.cylAx([xe + 0.03, yi0 + 0.13, F + 1.1], [xe + 0.14, yi0 + 0.2, F + 0.62], 0.018, 'rubber');
        if (zc - F > 2.0) detail.box(xe, yi0 + 0.01, F + 1.55, 0.2, 0.02, 0.2, 'indC');
      }
      const hw = (o.b - o.a) / 2, xl = [(o.a + o.b) / 2 + hw + 0.32, (o.a + o.b) / 2 - hw - 0.32].find(u => Math.abs(u) < L / 2 - 0.35 && clearOf(front, u, 0.12));
      if (xl != null) {
        detail.box(xl, -W / 2 - 0.05, o.head - 0.05, 0.26, 0.1, 0.16, 'alu');
        detail.box(xl, -W / 2 - 0.101, o.head - 0.03, 0.2, 0.004, 0.11, 'sign');
      }
    }
    // By each room's outside door, on the latch side at eye height, the room's sign: what it is
    // and what it warns of (no smoking or naked flames at the battery room, danger at a switchroom)
    for (const o of front) {
      if (o.type !== 'door' || !o.room || P.rooms === 'off') continue;
      const sw = 0.45, gap = 0.15 + sw / 2, latchB = o.leaves === 2 || o.hinge !== 'b';
      const u = (latchB ? [o.b + gap, o.a - gap] : [o.a - gap, o.b + gap]).find(v => Math.abs(v) < L / 2 - sw / 2 - 0.1 && clearOf(front, v, sw / 2 + 0.05));
      if (u != null) placard(g, [u, -W / 2 - 0.001, F + 1.6], [0, -1, 0], sw, sw / 2, 'room', { room: o.room });
    }
    // The building's main earth bar by the cable entry, bonded down into the trench to the grid
    const rl = col('relay');
    if (rl && rl.cableX != null) {
      const xb = rl.cableX + (rl.cableX + 1.1 < rl.x1 ? 0.65 : -0.65);
      detail.box(xb, yi0 + 0.055, F + 0.3, 0.6, 0.012, 0.05, 'cu');
      for (const s of [-1, 1]) detail.box(xb + s * 0.25, yi0 + 0.025, F + 0.3, 0.04, 0.05, 0.05, 'porcg');
      detail.box(xb - 0.25, yi0 + 0.06, F - 0.02, 0.03, 0.006, 0.33, 'cu');
    }

    // The roof: an outlet through the parapet at each rainwater head, a hydrogen vent cowl over the
    // battery room, a GPS antenna on the parapet for the relays' time sync, and a galvanised ladder
    // to the roof (a lockable guard at its foot, a safety cage once it climbs over 6 m, AS 1657)
    for (const s of [-1, 1]) for (const x of [-L / 2 + 0.2, L / 2 - 0.2]) detail.box(x, s * (W / 2 - t / 2 + 0.03), H + 0.005, 0.18, t + 0.06, 0.07, 'galv');
    const bt = col('bat');
    if (bt) {
      detail.cyl(bt.xc, (yi0 + yi1) / 2, H - 0.02, 0.08, 0.57, 'galv');
      detail.cyl(bt.xc, (yi0 + yi1) / 2, H + 0.55, 0.02, 0.06, 'galv');
      detail.cyl(bt.xc, (yi0 + yi1) / 2, H + 0.6, 0.2, 0.05, 'galv', 0.06);
    }
    const ga = col('tel') || rl || cols[0];
    detail.box(ga.xc, W / 2 - t / 2, Hp + 0.06, 0.12, 0.12, 0.02, 'galv');
    detail.cyl(ga.xc, W / 2 - t / 2, Hp + 0.08, 0.02, 0.45, 'galv');
    detail.cyl(ga.xc, W / 2 - t / 2, Hp + 0.53, 0.055, 0.07, 'sign', 0.03);
    // The ladder stands on the back wall near an end, clear of its windows and the condensers
    // (the end walls may abut a switch hall, and the battery room's vents are on the left one)
    const xl = Hp >= 2.6 && L >= 4 ? [-L / 2 + 1.0, L / 2 - 1.0].find(u => clearOf(back, u, 0.45) && Math.abs(u - ac.x0 - ac.w / 3) > 1.3 && Math.abs(u - ac.x0 - 2 * ac.w / 3) > 1.3 && (!ce || !ce.cableBack || Math.abs(u - ce.cableX) > 1.2)) : null;
    if (xl != null) {
      const ys = W / 2 + 0.2, zTop = Hp + 1.0;
      for (const s of [-1, 1]) {
        detail.box(xl + s * 0.225, ys, 0.1, 0.012, 0.065, zTop - 0.1, 'galv');
        detail.box(xl + s * 0.225, (W / 2 - t + ys) / 2, zTop - 0.1, 0.012, ys - W / 2 + t, 0.05, 'galv');
        for (let z = 0.6; z < zTop - 0.2; z += 1.5) detail.box(xl + s * 0.225, W / 2 + 0.1, z, 0.05, 0.2, 0.012, 'galv');
      }
      for (let z = 0.4; z < zTop - 0.2; z += 0.3) detail.cylAx([xl - 0.22, ys, z], [xl + 0.22, ys, z], 0.013, 'galv');
      detail.box(xl, ys + 0.06, 0.4, 0.5, 0.012, 1.8, 'galv');
      if (zTop - 0.1 > 6) {
        for (let z = 2.2; z < zTop; z += 0.9) detail.ring(xl, ys + 0.35, z, 0.35, 0.012, 'galv');
        for (const a of [-0.7, 0, 0.7]) detail.box(xl + 0.35 * Math.sin(a), ys + 0.35 + 0.35 * Math.cos(a), 2.2, 0.04, 0.012, zTop - 2.2, 'galv');
      }
    }
    return { prims: g.p, term: {}, ce: ce ? [ce.cableX, (ce.cableBack ? 1 : -1) * (W / 2 + 0.9), 0] : null, foot: { x: L / 2, y: W / 2 }, labels: P.rooms === 'off' ? [] : labels };
  },
});
