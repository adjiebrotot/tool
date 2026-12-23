/* Control building (bld): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other buildings is in buildings.js.

   A single-storey building of precast panels or rendered blockwork on a raised slab, laid out as the
   utilities ask, with the services a reader would see walking round it. Where each figure is from:

     floor     at least 300 mm over the site (Western Power, Substation Buildings), 500 mm over the 1 in
               100 year flood (Ausgrid NS185, Transport for NSW TS 03882)
     doors     out, with panic bars and closers, two ways out of a long room, an equipment door as high
               as the largest cubicle (Western Power, PJM V.O); a landing at floor level at each
     walls     a sealed joint every 7.6 m or 1.5 times the wall's height, whichever is less (NCMA TEK
               10-2C), moved clear of openings; security bars on low windows (NS185)
     roof      flat, falling to outlets with an overflow beside each, or steel sheet at 5 degrees with
               eaves gutters (the least slope in NS185); downpipes stop 75 mm over a grated sump (NS185)
     lightning IEC 62305-3 class III: a 15 m mesh and a down conductor every 15 m, at least one near each
               corner, a test clamp on each; a steel roof is its own mesh
     panels    0.9 m behind the first row, 3.1 m clear between rows, 2.1 m to the front wall (TasNetworks
               civil standard); 0.9 m in front of and behind each where they are packed closer (PJM V.O)
     cooling   two units each sized for the whole room, or three for half each (Ausgrid NS200)
     switchroom vents of 1 % of the floor, inlets low and outlets high on the opposite wall, blades 100 mm
               deep and 55 % open (NS200); arc relief flaps behind the board that open at 1.0 to 1.5 kPa,
               held by chains, clear of doors, ladder and air conditioners (Ausgrid NS188, Western Power,
               National Grid EE SPEC 140)
     battery   a low inlet and a high extract on another wall (IEC 62485-2, Western Power)

   Judged, with no source: a downpipe for each 75 m2 of roof, the size of a relief flap and one for each
   three panels, where a trench widens, a third air conditioner over 24 panels, the fall of the flat roof
   (1 in 60). The needed relief area depends on the fault and the room (NS188) and is not worked out here. */

import { Detail, face, placard } from './detail.js';
import { recessedFan } from './cooling.js';
import { def, Geo, riser } from './common.js';
import { rrect, steel, strip } from './shapes.js';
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
    { k: 'floor', label: 'Floor above ground', unit: 'm', min: 0.15, max: 1, step: 0.05, def: () => 0.3, tip: 'Utilities ask for 0.3 m, or 0.5 m above the 1 in 100 year flood. Over 0.45 m the doors get landings, steps and rails, and the equipment door a loading platform.' },
    { k: 'roof', label: 'Roof', opts: [['flat', 'Flat with parapet'], ['pitched', 'Pitched steel sheet']], def: () => 'flat', tip: '', tipOpts: {
      flat: 'a concrete slab falling to outlets at the long walls, behind a 0.6 m parapet.',
      pitched: 'ribbed steel sheet at 5 degrees over the slab, with a gutter along each long side and no parapet.' } },
    { k: 'label', label: 'Name on the drawing', text: true, def: () => 'Control and relay building', tip: 'Also printed on the name board over the main door.' },
    { k: 'use', label: 'Use', opts: [['control', 'Control and relay'], ['swgr', 'Indoor switchgear with control']], def: (c, P) => /switchgear|switchroom/i.test(P.label || '') ? 'swgr' : 'control', tip: '', tipOpts: {
      control: 'rooms for the battery, LVAC and DC, relay and control, telecom, the entry and a WC.',
      swgr: 'the control and relay rooms, plus a switchroom with a row of panels.' } },
    { k: 'panels', label: 'Protection panels', min: 0, max: 80, step: 1, def: () => 0, tip: '0 sizes the rows to the room. A number sets how many stand in the relay room (one per bay plus spares is usual); past what fits at 0.8 m wide they become 0.6 m wide, then the rows close up, until the room is full. More panels also widen the cable trench and add an air conditioner.' },
    { k: 'pw', label: 'Switchgear panel width', unit: 'm', min: 0.4, max: 1.2, step: 0.05, def: (c) => (c && c.Um >= 24) ? 0.8 : 0.6, tip: 'Width of one metal-clad panel in the switchroom: about 0.6 m at 11 kV, 0.8 m at 33 kV. It sets how many fit, and the arc relief flaps in the wall behind them.' },
    { k: 'rooms', label: 'Rooms', opts: [['on', 'Laid out'], ['off', 'Shell only']], def: () => 'on', tip: 'Cables come in through the front wall, with the doors (the back wall in a switchgear building). Turn the building so that wall faces the yard.' },
  ],
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, H = Math.max(2.5, P.H);
    const slab = 0.2, F = clamp(P.floor || 0.3, 0.15, Math.max(0.3, H - slab - 2.0));   // (2 m of headroom at least)
    const t = L >= 6 && W >= 4 ? 0.25 : 0.2, ti = 0.15, pitched = P.roof === 'pitched', Hp = pitched ? H : H + 0.6;   // Hp: the top of the walls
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
    const door = (list, uc, w, extra = {}) => list.push(Object.assign({ a: uc - w / 2, b: uc + w / 2, type: 'door', head: F + 2.1, hinges: 3 }, extra)) && list[list.length - 1];
    const win = (list, uc, w, sill = 1.0, head = 2.2) => { const top = Math.min(F + head, H - slab - 0.1); if (top - F - sill > 0.4) list.push({ a: uc - w / 2, b: uc + w / 2, type: 'win', sill: F + sill, head: top, side: 1, bars: 1 }); };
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
      if (k.id === 'amen') door(front, k.xc, 1.0, { side: -1, hinge: 'b', head: F + 2.4, main: 1 });   // the main entry, 2400 x 1000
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
    if (toilet) back.push({ a: col('amen').xc - 0.3, b: col('amen').xc + 0.3, type: 'win', sill: Math.min(F + 1.7, H - slab - 0.6), head: Math.min(F + 2.2, H - slab - 0.1), side: 1 });
    // A door is never higher than the ceiling
    for (const o of [...front, ...parts.flat()]) if (o.type === 'door') o.head = Math.min(o.head, H - slab - 0.02);
    const mainDoor = front.find(o => o.main) || front.find(o => o.leaves === 2) || front[0];

    // External walls up to the parapet or the eaves; the end walls fit between the long ones
    const skin = { skin: true };
    wallRun(g, 'x', -W / 2 + t / 2, -L / 2, L / 2, t, F, Hp, front, F, skin);
    wallRun(g, 'x', W / 2 - t / 2, -L / 2, L / 2, t, F, Hp, back, F, skin);
    wallRun(g, 'y', -L / 2 + t / 2, yi0, yi1, t, F, Hp, endL, F, skin);
    wallRun(g, 'y', L / 2 - t / 2, yi0, yi1, t, F, Hp, endR, F, skin);
    // Partitions, up to the underside of the roof slab
    cols.forEach((k, i) => { if (i < cols.length - 1) wallRun(g, 'y', k.x1 + ti / 2, yi0, yi1, ti, F, H - slab, parts[i], F); });
    // Roof slab in bays over the rooms, the way it is poured, which also keeps each face small for the renderers
    const detail = new Detail(g), up = [0, 0, 1], roofed = q => Object.assign(q, { lid: 1 }), lie = q => Object.assign(q, { noWalk: true });
    for (const k of cols) for (let j = 0, nj = Math.max(1, Math.ceil(Wi / 5)); j < nj; j++) Object.assign(g.box(k.xc, yi0 + Wi * (j + 0.5) / nj, H - slab, k.w + ti, Wi / nj, slab, 'roof'), { noPlan: 1, lid: 1 });
    // Its top falls 1 in 60 from the middle to the outlets along the long walls
    const fall = Wi / 120;
    if (!pitched) {
      lie(roofed(detail.ext([xi0, 0, H + 0.002], [1, 0, 0], Li, [[-Wi / 2, 0], [Wi / 2, 0], [0, fall]], 'roof', { u: [0, 1, 0] })));
      // The parapet's coping and flashing
      for (const [u, v, dx, dy] of [[0, -W / 2 + t / 2, L, t + 0.06], [0, W / 2 - t / 2, L, t + 0.06], [-L / 2 + t / 2, 0, t + 0.06, W - 2 * t], [L / 2 - t / 2, 0, t + 0.06, W - 2 * t]]) g.box(u, v, Hp, dx, dy, 0.06, 'conc').noPlan = 1;
      for (const s of [-1, 1]) detail.box(0, s * (W / 2 - t / 2), Hp - 0.03, L, t + 0.08, 0.035, 'roof');
    }
    /* A steel roof: ribbed sheets on purlins from the ridge to the eaves, at the least slope sheet is
       laid at (5 degrees, NS185), a ridge cap, barge flashings and closed gables, and the gutters. */
    const tan = Math.tan(5 * Math.PI / 180), cos = Math.cos(5 * Math.PI / 180), oh = 0.3, og = 0.15, zRoof = y => H + 0.1 + (W / 2 - Math.abs(y)) * tan;   // zRoof: the underside of the sheet
    const yG = W / 2 + oh + 0.065, zG = H - 0.06;   // the gutter: its middle and its floor
    if (pitched) {
      const n = Math.max(4, Math.round((L + 2 * og) / 0.7)), w = (L + 2 * og) / n, rib = 0.035;
      const pan = [-w / 2, ...[-w / 4, w / 4].flatMap(x => [x - 0.045, x - 0.02, x + 0.02, x + 0.045]), w / 2].map((x, i, l) => [x, i > 0 && i < l.length - 1 && [2, 3].includes(i % 4) ? rib : 0]);
      const sheet = strip(pan, 0.004), run = (W / 2 + oh + 0.03) / cos;
      for (const s of [-1, 1]) {
        for (let i = 0; i < n; i++) roofed(detail.ext([-L / 2 - og + w * (i + 0.5), 0, zRoof(0) + 0.004], [0, s * cos, -Math.sin(5 * Math.PI / 180)], run, sheet, 'roof', { u: [-s, 0, 0] }));
        for (const x of [-L / 2 - og, L / 2 + og]) steel(detail, [x, 0, zRoof(0) - 0.03], [x, s * (W / 2 + oh), zRoof(W / 2 + oh) - 0.03], rrect(0.02, 0.17), up, 'roof');
        detail.box(0, s * (W / 2 + oh), H - 0.06, L + 2 * og, 0.016, 0.14, 'roof');
        detail.box(0, s * (W / 2 + oh / 2), H - 0.06, L + 2 * og, oh, 0.012, 'paint');
        // The gutter and its brackets off the fascia
        steel(detail, [-L / 2 - og, s * yG, zG + 0.05], [L / 2 + og, s * yG, zG + 0.05], strip([[-0.055, 0.05], [-0.055, -0.05], [0.055, -0.05], [0.055, 0.04]], 0.004), up, 'paint');
        for (const x of [-L / 2 - og, L / 2 + og]) detail.box(x, s * yG, zG, 0.004, 0.11, 0.1, 'paint');
      }
      roofed(detail.ext([-L / 2 - og, 0, zRoof(0) + rib + 0.006], [1, 0, 0], L + 2 * og, strip([[-0.22, -0.22 * tan], [0, 0], [0.22, -0.22 * tan]], 0.003), 'roof', { u: [0, 1, 0] }));
      for (const x of [-L / 2, L / 2 - t]) lie(detail.ext([x, 0, H], [1, 0, 0], t, [[-W / 2, 0], [W / 2, 0], [W / 2, 0.095], [0, 0.095 + W / 2 * tan], [-W / 2, 0.095]], 'bld', { u: [0, 1, 0] }));
      // Its outline on the elevations: the verges, the eaves and the ridge
      const E = s => [s * (W / 2 + oh), zRoof(W / 2 + oh)], line = pts => Object.assign(g.tube(pts, 0.005, 'roof'), { only2d: true, noPlan: 1 });
      for (const x of [-L / 2 - og, L / 2 + og]) line([[x, ...E(-1)], [x, 0, zRoof(0) + 0.04], [x, ...E(1)]]);
      for (const p of [E(-1), E(1), [0, zRoof(0) + 0.04]]) line([[-L / 2 - og, ...p], [L / 2 + og, ...p]]);
    }
    if (col('bat') && Wi >= 4) louvres(g, 'y', yi0 + 1, -L / 2 + t * 0.2, F + 0.25, 0.8, 0.5);
    // A canopy over each outside door
    for (const o of front) {
      const x = (o.a + o.b) / 2, width = o.b - o.a;
      detail.box(x, -W / 2 - 0.29, o.head + 0.14, width + 0.3, 0.59, 0.06, 'roof');
      for (const s of [-1, 1]) {
        const u = x + s * (width / 2 + 0.075);
        detail.cylAx([u, -W / 2, o.head - 0.22], [u, -W / 2 - 0.43, o.head + 0.15], 0.018, 'steel');
      }
    }
    // Security bars in the reveal of a low window, outside the glass (NS185 asks for a grille where the sill is under 2.4 m)
    for (const o of back) if (o.bars) {
      const n = Math.ceil((o.b - o.a) / 0.12), y = W / 2 - 0.05;
      for (let i = 1; i < n; i++) detail.cyl(o.a + (o.b - o.a) * i / n, y, o.sill, 0.007, o.head - o.sill, 'sign');
      detail.box((o.a + o.b) / 2, y, (o.sill + o.head) / 2, o.b - o.a, 0.008, 0.03, 'sign');
    }
    /* Outside each door a landing at floor level, then steps of at most 170 mm down to the apron. At
       the usual floor the equipment door has a ramp in their place, the way panels come in on a pallet
       jack (PJM V.O); over 0.45 m it is a platform a truck can deliver to (Western Power), and every
       landing has rails. */
    const rise = F - 0.1, high = F > 0.45, nS = Math.max(0, Math.ceil(rise / 0.17 - 1e-6) - 1), yw = -W / 2;
    for (const o of front) {
      const x = (o.a + o.b) / 2, wd = o.b - o.a + 0.6, big = o.leaves === 2, z0 = high ? -0.15 : 0.1;   // (past the apron, on a footing of its own)
      const edge = (xc, y, z, w) => detail.box(xc, y + 0.025, z - 0.002, w, 0.05, 0.006, 'warn');   // (the step's nosing)
      if (big && !high) {
        const run = rise * 3.75;
        g.box(x, yw - 0.125, 0.1, wd, 0.25, rise, 'conc');
        for (let i = 0, n = 10; i < n; i++) {   // the drawings show its fall as lifts
          const dy = run * (n - i) / n, q = g.box(x, yw - 0.25 - dy / 2, 0.1, wd, dy, rise * (i + 0.5) / n, 'conc');
          q.only2d = q.onSlab = true; if (i) q.noPlan = 1;
        }
        lie(detail.ext([x - wd / 2, yw - 0.25, 0.1], [1, 0, 0], wd, [[0, 0], [0, rise], [-run, 0.004], [-run, 0]], 'conc', { u: [0, 1, 0] }));
        continue;
      }
      const dl = !high ? 0.6 : big ? 1.8 : 1.2, go = high ? 0.3 : 0.35, ws = big ? 1.2 : wd, xs = x - wd / 2 + ws / 2;
      g.box(x, yw - dl / 2, z0, wd, dl, F - z0, 'conc');
      if (nS || high) edge(xs, yw - dl, F, ws);
      for (let i = 1; i <= nS; i++) {
        const y = yw - dl - (i - 0.5) * go, z = F - i * rise / (nS + 1);
        g.box(xs, y, z0, ws, go, z - z0, 'conc');
        edge(xs, y - go / 2, z, ws);
      }
      if (!high) continue;
      // Rails: down both sides of the landing and the steps, and a lift-out rail across the rest of a platform's edge
      const yL = yw - dl + 0.05, yF = yw - dl - nS * go, post = (a, b, z) => detail.cyl(a, b, z, 0.021, 1.0, 'galv');
      const steps = (a, b) => { for (const h of [0.5, 1.0]) detail.tube([...b.map(y => [a, y, F + h]), [a, yF + 0.05, 0.1 + rise / (nS + 1) + h]], 0.021, 'galv'); post(a, yF + 0.05, 0.1 + rise / (nS + 1)); };
      const xa = x - wd / 2 + 0.05, xb = x + wd / 2 - 0.05, xm = xs + ws / 2 - 0.05;
      steps(xa, [yw - 0.08, yL]); steps(big ? xm : xb, big ? [yL] : [yw - 0.08, yL]);
      for (const a of [xa, xb]) for (const y of [yw - 0.08, yL]) post(a, y, F);
      if (big) { post(xm, yL, F); for (const h of [0.5, 1.0]) detail.tube([[xb, yw - 0.08, F + h], [xb, yL, F + h], [xm, yL, F + h]], 0.021, 'galv'); }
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
        const room = Wi - 0.9 - 0.6 - 2.1;   // from the first row's front to the last row's
        let wP = 0.8, RP = 0.6 + 3.1, per = Math.floor((w - 2.0) / wP), nr = room < 0 ? 0 : clamp(Math.floor(room / RP) + 1, 0, 3), n = nr * per;
        if (P.panels > 0 && nr > 0) {
          // The number asked for: more rows where the room is wide enough, then 0.6 m cubicles, then
          // rows with 0.9 m behind one and 0.9 m in front of the next, until the room is full
          for (const [pw, gap] of [[0.8, 3.1], [0.6, 3.1], [0.6, 1.8]]) if (P.panels > n) { wP = pw; RP = 0.6 + gap; per = Math.floor((w - 2.0) / wP); nr = Math.floor(room / RP + 1e-9) + 1; n = nr * per; }
          n = Math.min(P.panels, n); nr = Math.min(nr, Math.ceil(n / Math.max(1, per)));
        }
        if (per >= 1 && nr >= 1) {
          for (let r = 0; r < nr; r++) {
            const yb = yi1 - 0.9 - r * RP - 0.3, np = Math.floor(n / nr) + (r < n % nr ? 1 : 0);
            (k.rows = k.rows || []).push({ y: yb, len: np * wP });
            g.box(k.xc, yb, F - 0.02, np * wP + 0.2, 0.7, 0.04, 'trench');
            for (let i = 0; i < np; i++) panel(g, 'x', k.xc + (i - (np - 1) / 2) * wP, yb, wP, 0.6, 2.2, F);
          }
          // The trench the cables come in by, from the front wall to the rows: 600 mm, wider for more panels
          const xt = k.x1 - Math.min(1.5, w / 4), yEnd = yi1 - 0.9 - (nr - 1) * RP;
          k.n = n; k.trench = P.panels > 36 && n > 36 ? 1.2 : P.panels > 18 && n > 18 ? 0.9 : 0.6;
          g.box(xt, (yi0 + yEnd) / 2, F - 0.02, k.trench, yEnd - yi0, 0.04, 'trench');
          k.cableX = xt;
          labels.push({ text: 'Trench ' + 1000 * k.trench + ', chequer plate', at: [xt - 0.5, yi0 + 1.6, F] });
        }
        // Fire indication panel by the equipment door, wall mounted
        g.box(k.x0 + 0.4, yi0 + 0.06, F + 1.3, 0.4, 0.12, 0.5, 'cab');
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
          k.board = { n: np, len: np * pw };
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
          wallRun(g, 'x', yWC - ti / 2, k.x0, k.x1, ti, F, H - slab, [{ a: k.x0 + 0.3, b: k.x0 + 1.1, type: 'door', head: F + 2.1, side: -1, hinge: 'a' }], F);
          g.box(k.x1 - 0.45, yi1 - 0.35, F, 0.4, 0.7, 0.4, 'porc');
          g.box(k.x0 + 0.35, yi1 - 0.2, F + 0.8, 0.5, 0.4, 0.15, 'porc');
          labels.push({ text: 'WC', at: [k.xc, (yWC + yi1) / 2, F] });
        }
        // Pantry bench on the far wall
        const yTop = toilet ? yWC : yi1, bl = Math.min(1.8, (yTop - yi0) / 2);
        g.box(k.x1 - 0.3, yTop - 0.3 - bl / 2, F, 0.6, bl, 0.9, 'cab');
        labels.push({ text: 'Entry', at: [k.xc, (yi0 + yTop) / 2, F] });
      }
    }
    // Cable entry through the wall facing the yard: ducts through the wall and a draw pit outside,
    // as wide as the trench asks, its covers in three with lifting eyes
    const ce = cols.find(k => k.id === 'swgr' && k.cableX != null) || cols.find(k => k.cableX != null);
    if (ce) {
      const sy = ce.cableBack ? 1 : -1, wt = ce.trench || 0.6, wp = wt + 0.3, yp = sy * (W / 2 + 0.9);
      g.box(ce.cableX, yp, 0, wp, 1.8, 0.12, 'trench').only2d = true;
      g.box(ce.cableX, sy * (W / 2 - t / 2), F - 0.25, wt, t + 0.02, 0.2, 'trench');
      for (const s of [-1, 1]) detail.box(ce.cableX + s * (wp / 2 - 0.05), yp + sy * 0.025, 0, 0.1, 1.75, 0.12, 'kerb');
      for (const v of [0.1, 1.75]) detail.box(ce.cableX, sy * (W / 2 + v), 0, wp - 0.2, 0.1, 0.12, 'kerb');
      for (let i = 0; i < 3; i++) {
        const y = sy * (W / 2 + 0.15 + (i + 0.5) * 1.55 / 3);
        detail.box(ce.cableX, y, 0.085, wp - 0.21, 1.55 / 3 - 0.008, 0.025, 'tcov');
        for (const s of [-1, 1]) detail.box(ce.cableX + s * (wp / 2 - 0.2), y, 0.11, 0.09, 0.02, 0.003, 'steelw');
      }
      labels.push({ text: 'Cable entry', at: [ce.cableX + wp / 2 + 0.95, yp, 0] });
    }
    // Air conditioning: two split systems, duty and standby, each sized for the whole room; three at
    // half each over 24 panels. The condensers stand on the ground behind the main room, each with its
    // isolator on the wall and its refrigerant pipes in a covered duct up the wall to the head unit
    // inside over the back row.
    const ac = col('relay') || col('swgr') || cols[0], zc = H - slab, zU = Math.min(F + 2.3, zc - 0.35);
    const clearOf = (list, u, pad) => list.every(o => u < o.a - pad || u > o.b + pad);
    const nAC = P.panels > 24 && ac.n > 24 && ac.w >= 4.8 ? 3 : 2, acU = [];
    if (ac.w >= 3) for (let i = 1; i <= nAC; i++) { const u = ac.x0 + ac.w * i / (nAC + 1); if (!ce || !ce.cableBack || Math.abs(u - ce.cableX) > 1.2) acU.push(u); }
    for (const u of acU) {
      condenser(g, detail, u, W / 2 + 0.55, 0.1);
      // the finned coil on the condenser's back face, and its isolator on the wall beside it
      detail.box(u, W / 2 + 0.55 - 0.23, 0.18, 0.92, 0.012, 0.64, 'galv');
      if (clearOf(back, u - 0.7, 0.1)) detail.box(u - 0.7, W / 2 + 0.04, F + 0.7, 0.12, 0.08, 0.18, 'cab');
      if (zU < F + 1.6 || (zU < F + 2.25 && !clearOf(back, u, 0.55))) continue;
      g.box(u, yi1 - 0.12, zU, 1.0, 0.22, 0.3, 'paint').noPlan = 1;
      const ud = [u, u + 0.6, u - 0.6, u + 0.75, u - 0.75].find(v => clearOf(back, v, 0.08));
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

    /* ---- Outside the walls ----
       Each thing on a long wall takes a place clear of the openings and of what is there already:
       spot() finds the nearest to where it is wanted and keeps it. */
    const S = [[-1, front, []], [1, back, []]];
    const spot = ([, ops, taken], u, half, { pad = 0.12, reach = 2, lo = -L / 2, hi = L / 2 } = {}) => {
      for (let d = 0; d <= reach; d += 0.05) for (const s of [1, -1]) {
        const v = u + s * d;
        if (v - half < lo || v + half > hi || !clearOf(ops, v, half + pad) || taken.some(([a, b]) => Math.abs(v - a) < half + b)) continue;
        taken.push([v, half]);
        return v;
      }
      return null;
    };
    for (const u of acU) S[1][2].push([u, 0.85]);
    if (ce && ce.cableBack) S[1][2].push([ce.cableX, 0.45]);

    /* The ladder to the roof stands on the back wall near an end, clear of its windows and the condensers
       (the end walls may abut a switch hall, and the battery room's vents are on the left one): a lockable
       guard at its foot, a safety cage once it climbs over 6 m (AS 1657). */
    const xl = Hp >= 2.5 && L >= 4 ? [-L / 2 + 1.0, L / 2 - 1.0].find(u => clearOf(back, u, 0.45) && acU.every(a => Math.abs(u - a) > 1.3) && (!ce || !ce.cableBack || Math.abs(u - ce.cableX) > 1.2)) : null;
    if (xl != null) {
      const ys = W / 2 + (pitched ? oh + 0.4 : 0.2), zTop = Hp + (pitched ? 1.1 : 1.0), yIn = W / 2 - t;   // (out past the gutter of a pitched roof)
      S[1][2].push([xl, 0.4]);
      for (const s of [-1, 1]) {
        detail.box(xl + s * 0.225, ys, 0.1, 0.012, 0.065, zTop - 0.1, 'galv');
        detail.box(xl + s * 0.225, (yIn + ys) / 2, zTop - 0.1, 0.012, ys - yIn, 0.05, 'galv');
        detail.box(xl + s * 0.225, yIn, pitched ? zRoof(yIn) + 0.04 : Hp + 0.06, 0.012, 0.05, zTop - 0.05 - (pitched ? zRoof(yIn) + 0.04 : Hp + 0.06), 'galv');
        for (let z = 0.6; z < zTop - (pitched ? 1.4 : 0.2); z += 1.5) detail.box(xl + s * 0.225, (W / 2 + ys) / 2, z, 0.05, ys - W / 2, 0.012, 'galv');
      }
      for (let z = 0.4; z < zTop - 0.2; z += 0.3) detail.cylAx([xl - 0.22, ys, z], [xl + 0.22, ys, z], 0.013, 'galv');
      detail.box(xl, ys + 0.038, 0.4, 0.5, 0.012, 1.8, 'galv');
      if (zTop - 0.1 > 6) {
        for (let z = 2.2; z < zTop; z += 0.9) detail.ring(xl, ys + 0.35, z, 0.35, 0.012, 'galv');
        for (const a of [-0.7, 0, 0.7]) detail.box(xl + 0.35 * Math.sin(a), ys + 0.35 + 0.35 * Math.cos(a), 2.2, 0.04, 0.012, zTop - 2.2, 'galv');
      }
    }

    // Rainwater: a downpipe at each corner and one for each 75 m2 of roof between them, at most one in
    // 12 m, from a head under its outlet (or from the gutter) to 75 mm over a grated sump in the apron
    const nP = Math.max(2, Math.min(Math.ceil(L / 12) + 1, Math.ceil(L * W / 150)));
    for (const w of S) for (let i = 0; i < nP; i++) {
      const s = w[0], end = i === 0 || i === nP - 1, u0 = -L / 2 + 0.2 + (L - 0.4) * i / (nP - 1), x = end ? u0 : spot(w, u0, 0.15);
      if (x == null) continue;
      if (end) { w[2].push([x, 0.15]); g.cyl(x, s * (W / 2 + 0.08), 0.1, 0.05, H - 0.1, 'steelw').noPlan = 1; g.p[g.p.length - 1].only2d = true; }
      const y = s * (W / 2 + 0.11), zp = 0.175, zh = pitched ? H - 0.55 : H - 0.24;
      detail.cyl(x, y, zp, 0.05, zh - zp, 'paint');
      if (pitched) detail.tube([[x, s * yG, zG + 0.01], [x, s * yG, zG - 0.12], [x, y, zh - 0.02], [x, y, zh - 0.1]], 0.05, 'paint');
      else {
        detail.ext([x, y, zh], up, 0.1, rrect(0.1, 0.1), 'paint', { s2: [2.4, 2.2] });
        detail.box(x, y, zh + 0.1, 0.24, 0.22, 0.25, 'paint');
        detail.box(x, s * (W / 2 - t / 2 + 0.03), H + 0.005, 0.18, t + 0.06, 0.07, 'galv');
        // The overflow: a spout through the parapet over the outlet's level, where it can be seen running
        const xo = x + (x > 0 ? -0.3 : 0.3);
        detail.cylAx([xo, s * (W / 2 - t - 0.01), H + 0.17], [xo, s * (W / 2 + 0.12), H + 0.15], 0.035, 'paint');
      }
      for (let z = 0.6; z < zh - 0.1; z += 1.45) {
        detail.cyl(x, y, z, 0.056, 0.035, 'galv');
        detail.box(x, s * (W / 2 + 0.03), z, 0.14, 0.06, 0.035, 'galv');
      }
      detail.box(x, s * (W / 2 + 0.2), 0.1, 0.3, 0.3, 0.012, 'kerb');
      detail.box(x, s * (W / 2 + 0.2), 0.112, 0.22, 0.22, 0.004, 'steelw');
    }

    /* Arc relief and the switchroom's vents. Along the wall behind the board one place for each three
       panels: two hold a relief flap, hinged at its foot so a blast goes up, on chains; the third a high
       outlet. The inlets are low in the front wall. */
    const sg = col('swgr'), louvre = (s, u, z, w, h) => {
      const y = s * (W / 2 + 0.012), n = Math.max(3, Math.round(h / 0.1)), blade = strip([[-0.022, s * 0.032], [0.022, -s * 0.032]], 0.004);
      detail.box(u, y, z, w, 0.024, h, 'steelw');
      for (const e of [-1, 1]) detail.box(u + e * (w / 2 + 0.02), y + s * 0.012, z - 0.04, 0.04, 0.048, h + 0.08, 'paint');
      for (const v of [z - 0.04, z + h]) detail.box(u, y + s * 0.012, v, w, 0.048, 0.04, 'paint');
      for (let i = 0; i < n; i++) steel(detail, [u - w / 2, y + s * 0.024, z + (i + 0.5) * h / n], [u + w / 2, y + s * 0.024, z + (i + 0.5) * h / n], blade, up, 'paint');
    };
    if (sg && sg.board) {
      const hf = Math.min(0.6, zc - 0.1 - (F + 2.5)), n = Math.max(1, Math.round(sg.board.n / 3)), wf = Math.min(0.9, sg.board.len / n - 0.3), zf = zc - 0.1 - hf, lim = { reach: 0.6, lo: sg.x0 + 0.1, hi: sg.x1 - 0.1, pad: -1e3 };
      if (hf >= 0.3 && wf >= 0.4) for (let i = 0; i < n; i++) {
        const u = spot(S[1], sg.xc + sg.board.len * ((i + 0.5) / n - 0.5), wf / 2 + 0.08, lim);
        if (u == null) continue;
        if (i % 3 === 1) { louvre(1, u, zf + 0.04, wf - 0.08, hf - 0.08); continue; }
        const y = W / 2;
        detail.box(u, y + 0.02, zf, wf, 0.04, hf, 'galv');
        detail.box(u, y + 0.046, zf + 0.03, wf - 0.06, 0.012, hf - 0.06, 'paint');
        detail.box(u, y + 0.045, zf + hf, wf + 0.06, 0.09, 0.012, 'galv');
        detail.cylAx([u - wf / 2 + 0.05, y + 0.05, zf + 0.03], [u + wf / 2 - 0.05, y + 0.05, zf + 0.03], 0.012, 'steelw');
        for (const s of [-1, 1]) detail.tube([[u + s * (wf / 2 - 0.02), y + 0.044, zf + hf * 0.55], [u + s * (wf / 2 - 0.05), y + 0.07, zf + hf * 0.35], [u + s * (wf / 2 - 0.09), y + 0.056, zf + hf * 0.8]], 0.005, 'steelw');
      }
      // 1 % of the floor in free opening, the blades 55 % open
      // (spread along the longest stretch of the wall between its doors)
      const hl = 0.6, wl = 0.9, ends = [sg.x0, ...front.filter(o => o.b > sg.x0 && o.a < sg.x1).sort((p, q) => p.a - q.a).flatMap(o => [o.a - 0.5, o.b + 0.5]), sg.x1];
      let at = [0, 0];
      for (let i = 0; i < ends.length; i += 2) if (ends[i + 1] - ends[i] > at[1] - at[0]) at = [ends[i], ends[i + 1]];
      const nl = clamp(Math.ceil(0.01 * sg.w * Wi / (0.55 * hl * wl)), 1, Math.floor((at[1] - at[0]) / 1.1));
      for (let i = 0; i < nl; i++) { const u = spot(S[0], at[0] + (at[1] - at[0]) * (i + 0.5) / nl, wl / 2 + 0.05, { reach: 0.3 }); if (u != null) louvre(-1, u, F + 0.3, wl, hl); }
    }

    // The building's name over its main door, or on the wall beside it where the ceiling is too low for that
    if (mainDoor && String(P.label || '').trim()) {
      const z = mainDoor.head + 0.26, h = Hp - 0.06 - z, x = (mainDoor.a + mainDoor.b) / 2, over = h >= 0.15;
      const wb = over ? Math.min(2.4, 2 * (L / 2 - Math.abs(x)) - 1.2) : [1.2, 0.9, 0.6].find(v => spot(S[0], x, v / 2 + 0.05, { pad: 0.7, reach: L }) != null);
      const u = over ? x : wb && S[0][2][S[0][2].length - 1][0];
      if (wb > 0.3) {
        const b = placard(g, [u, yw - 0.02, 0], [0, -1, 0], wb, over ? h : 0.4, 'board', { text: P.label }), z0 = over ? Math.min(z + 0.12, Hp - 0.06 - b.h) : F + 1.7;
        b.q.c[2] = z0 + b.h / 2;
        detail.box(u, yw - 0.01, z0 - 0.015, b.w + 0.03, 0.018, b.h + 0.03, 'galv');
        if (over) S[0][2].push([u, b.w / 2 + 0.05]);
      }
    }

    /* Lightning protection to class III: a tape round the parapet, joined across the roof where a bay of
       the mesh would pass 15 m, and down conductors 15 m apart at most, each to an earth rod in a pit
       through a test clamp. A steel roof is bonded to them as it is. */
    if (!pitched) {
      const e = 0.055, zt = Hp + 0.06;
      for (const s of [-1, 1]) { detail.box(0, s * (W / 2 - e), zt, L - 2 * e, 0.025, 0.004, 'alu'); detail.box(s * (L / 2 - e), 0, zt, 0.025, W - 2 * e, 0.004, 'alu'); }
      const across = (n, at) => { for (let i = 1; i < n; i++) at(i / n - 0.5); }, zb = H + fall + 0.09;
      // (on blocks 1 m apart, clear of the falls)
      const mesh = (ax, c, half, up0) => {
        const q = Math.max(2, Math.round(2 * half));
        roofed(detail.box(...xy(ax, 0, c), zb, ...xy(ax, 2 * half, 0.025), 0.004, 'alu'));
        for (const s of [-1, 1]) { roofed(detail.box(...xy(ax, s * (half - 0.002), c), zb, ...xy(ax, 0.004, 0.025), zt - zb, 'alu')); detail.box(...xy(ax, s * (half + up0 / 2), c), zt, ...xy(ax, up0, 0.025), 0.004, 'alu'); }
        for (let i = 0; i < q; i++) { const v = half * ((2 * i + 1) / q - 1), y = ax === 'y' ? v : c, z = H + fall * (1 - Math.abs(y) / (Wi / 2)); roofed(detail.box(...xy(ax, v, c), z, 0.12, 0.12, zb - z, 'conc')); }
      };
      across(Math.ceil(L / 15), f => mesh('y', L * f, Wi / 2, t - e));
      across(Math.ceil(W / 15), f => mesh('x', W * f, Li / 2, t - e));
    }
    const nD = Math.max(2, Math.ceil((L - 1) / 13) + 1);   // (so one moved clear of a door stays within 15 m of the next)
    for (const w of S) for (let i = 0; i < nD; i++) {
      const u0 = -L / 2 + 0.5 + (L - 1) * i / (nD - 1), x = spot(w, u0, 0.04, { pad: 0.7 }) ?? spot(w, u0, 0.04), s = w[0], y = s * (W / 2 + 0.045);
      if (x == null) continue;
      const z1 = pitched ? H - 0.06 : Hp + 0.064, zk = F + 1.2, low = s * (W / 2 + 0.075);
      detail.box(x, y, zk, 0.025, 0.004, z1 - zk, 'paint');
      if (!pitched) detail.box(x, s * (W / 2 - 0.005), Hp + 0.06, 0.025, 0.1, 0.004, 'paint');
      for (let z = zk + 0.5; z < z1 - 0.15; z += 1) detail.box(x, s * (W / 2 + 0.024), z, 0.045, 0.05, 0.02, 'galv');
      detail.box(x, s * (W / 2 + 0.045), zk - 0.05, 0.06, 0.09, 0.07, 'brass');
      detail.box(x, low, 0.1, 0.04, 0.02, zk - 0.05 - 0.1, 'cu');
      detail.box(x, s * (W / 2 + 0.2), 0.1, 0.24, 0.3, 0.012, 'kerb');
    }

    // The sealed joints between the wall's panels, from the plinth to the coping
    const pitch = Math.min(7.6, 1.5 * (Hp - F));
    for (const w of S) for (let i = 1, n = Math.ceil(L / pitch); i < n; i++) { const u = L * (i / n - 0.5), x = spot(w, u, 0.03, { pad: 0.65, reach: pitch / 4 }) ?? spot(w, u, 0.03, { pad: 0.1 }); if (x != null) detail.box(x, w[0] * W / 2, F, 0.018, 0.004, Hp - F, 'porcg'); }
    for (const s of [-1, 1]) for (const e of [-1, 1]) detail.box(s * L / 2, e * (W / 2 - t), F, 0.004, 0.018, Hp - F, 'porcg');
    for (const [s, ops] of [[-1, endL], [1, endR]]) for (let i = 1, n = Math.ceil(W / pitch); i < n; i++) {
      const y = [0, 0.5, -0.5, 1, -1].map(d => W * (i / n - 0.5) + d).find(v => clearOf(ops, v, 0.1) && !(s < 0 && col('bat') && Math.abs(v - yi1 + 0.8) < 0.4));
      if (y != null) detail.box(s * L / 2, y, F, 0.004, 0.018, Hp - F, 'porcg');
    }
    // A water tap at each end of the back wall, 0.7 m up (TasNetworks)
    if (L >= 9) for (const s of [-1, 1]) {
      const x = spot(S[1], s * (L / 2 - 1.7), 0.08), y = W / 2 + 0.065;
      if (x == null) continue;
      detail.cyl(x, y, 0.1, 0.011, 0.6, 'cu'); detail.box(x, W / 2 + 0.03, 0.55, 0.05, 0.06, 0.025, 'galv');
      detail.cylAx([x, y - 0.012, 0.7], [x, y + 0.09, 0.7], 0.014, 'brass'); detail.cyl(x, y + 0.075, 0.63, 0.011, 0.07, 'brass'); detail.box(x, y + 0.03, 0.714, 0.06, 0.014, 0.012, 'brass');
    }

    // On the roof: a hydrogen vent cowl over the battery room, and a GPS antenna for the relays' time sync
    const bt = col('bat'), yc = (yi0 + yi1) / 2, zv = pitched ? zRoof(yc) - 0.1 : H;
    if (bt) for (const [z, r, h, r2] of [[zv - 0.02, 0.08, 0.57], [zv + 0.55, 0.02, 0.06], [zv + 0.6, 0.2, 0.05, 0.06]]) roofed(detail.cyl(bt.xc, yc, z, r, h, 'galv', r2));
    const ga = col('tel') || rl || cols[0], yg = pitched ? 0 : W / 2 - t / 2, zg = pitched ? zRoof(0) + 0.04 : Hp + 0.06;
    for (const q of [detail.box(ga.xc, yg, zg, 0.12, 0.12, 0.02, 'galv'), detail.cyl(ga.xc, yg, zg + 0.02, 0.02, 0.45, 'galv'), detail.cyl(ga.xc, yg, zg + 0.47, 0.055, 0.07, 'sign', 0.03)]) if (pitched) roofed(q);
    return { prims: g.p, term: {}, foot: { x: L / 2, y: W / 2 }, labels: P.rooms === 'off' ? [] : labels };
  },
});
