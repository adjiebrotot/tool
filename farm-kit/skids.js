/* The plant of a wind or solar farm that a substation has none of: battery containers, inverter skids, string
   inverters, the ring main unit, weather stations and measuring masts. Each is a list of the Substation Designer's
   primitives (its geo.js, with its own small fittings and steel sections), z up in metres about the middle of the
   piece on finished ground, x along its length. farm-kit/plant.js meshes them. */
import { Geo } from '../substation-designer/builder/js/geo.js';
import { Detail, bolts, face, gland, hatch, placard } from '../substation-designer/builder/js/parts/detail.js';
import { FANS, axialFan } from '../substation-designer/builder/js/parts/cooling.js';
import { steel, upn, plate, rrect } from '../substation-designer/builder/js/parts/shapes.js';

const done = g => g.p.filter(q => !q.only2d && !q.planOnly);
/* A steel frame on concrete strips, its top at z, with lifting lugs at the corners */
function skid(g, L, W, z) {
  const d = new Detail(g), h = 0.16, n = Math.max(2, Math.round(L / 2.6) + 1);
  for (let i = 0; i < n; i++) g.box(-L / 2 + 0.35 + (L - 0.7) * i / (n - 1), 0, -0.25, 0.4, W + 0.3, z - h + 0.25, 'conc');
  for (const s of [-1, 1]) {
    steel(g, [-L / 2, s * (W / 2 - 0.001), z - h / 2], [L / 2, s * (W / 2 - 0.001), z - h / 2], upn(h), [0, 0, 1], 'paintd');
    steel(g, [s * L / 2, -W / 2, z - h / 2], [s * L / 2, W / 2, z - h / 2], upn(h), [0, 0, 1], 'paintd');
    for (const e of [-1, 1]) { plate(d, [e * (L / 2 - 0.3), s * (W / 2 + 0.002), z - h / 2], [0, s, 0], rrect(0.14, 0.13, 0.02), 0.014, 'warn', { holes: [[0, 0, 0.03]] }); d.box(e * (L / 2 - 0.12), s * (W / 2 + 0.05), z - h - 0.012, 0.16, 0.1, 0.012, 'galv'); bolts(g, [[e * (L / 2 - 0.12), s * (W / 2 + 0.07), z - h]], [0, 0, 1], 0.016); }
  }
}
function vents(g, p, normal, w, h, m = 'steelw') {
  const { panel } = face(g, p, normal), n = Math.max(3, Math.round(h / 0.07));
  panel(0, 0, w, h, 0, 0.006, 'steelw');
  for (let i = 0; i < n; i++) panel(0, (i + 0.3) * h / n, w * 0.94, h / n * 0.42, 0.006, 0.022, m);
}
/* A battery container: racks behind doors down both long sides, the liquid cooling plant at one end with its
   fans blowing out of the roof, pressure relief panels on the rest of it */
function battery(L) {
  const g = new Geo(), d = new Detail(g), W = 2.44, z = 0.36, H = 2.9, top = H - 0.03, cool = 1.25, body = L - 0.02, x0 = -L / 2;
  skid(g, L, W, z);
  g.box(0, 0, z, body, W - 0.06, top - z, 'paint');
  // Corner posts with their castings, and the rails between them
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    g.box(e * (L / 2 - 0.08), s * (W / 2 - 0.08), z, 0.16, 0.16, top - z, 'paint');
    for (const h of [z, top - 0.12]) { d.box(e * (L / 2 - 0.089), s * (W / 2 - 0.081), h, 0.18, 0.164, 0.12, 'paintd'); d.box(e * (L / 2 - 0.09), s * (W / 2 + 0.0005), h + 0.035, 0.08, 0.004, 0.05, 'rubber'); }
  }
  for (const s of [-1, 1]) {
    g.box(0, s * (W / 2 - 0.03), top - 0.12, body - 0.32, 0.07, 0.12, 'paint'); g.box(0, s * (W / 2 - 0.03), z, body - 0.32, 0.07, 0.1, 'paint');
    const room = L - 0.32 - cool, n = Math.round(room / 0.92), w = room / n;
    for (let i = 0; i < n; i++) {
      const x = x0 + 0.16 + (i + 0.5) * w;
      hatch(g, [x, s * (W / 2 - 0.03), z + 0.12], [0, s, 0], w - 0.03, top - z - 0.28, 'paint');
      const F = face(g, [x, s * (W / 2 - 0.03), z + 0.12], [0, s, 0]);
      F.panel(0, (top - z) * 0.6, w * 0.5, 0.28, 0.027, 0.012, 'cab'); for (let j = 0; j < 4; j++) F.panel(0, (top - z) * 0.6 + 0.03 + j * 0.06, w * 0.42, 0.025, 0.039, 0.008, 'steelw');
    }
    placard(g, [x0 + 0.16 + w / 2, s * (W / 2 + 0.002), z + 1.18], [0, s, 0], 0.3, 0.2, 'hv');
    placard(g, [x0 + 0.16 + w * 1.5, s * (W / 2 + 0.002), z + 1.18], [0, s, 0], 0.3, 0.2, 'keepout');
    // The cooling plant's air comes in through its sides
    vents(g, [L / 2 - 0.16 - cool / 2, s * (W / 2 - 0.03), z + 0.2], [0, s, 0], cool - 0.12, top - z - 0.45);
    d.box(L / 2 - 0.25, s * (W / 2 + 0.03), z + 0.02, 0.05, 0.008, 0.16, 'cu');
  }
  // Roof: a low crown, relief panels over the racks, the fans over the cooling plant
  g.box(0, 0, top, L - 0.3, W - 0.3, 0.035, 'paint');
  const n = Math.max(2, Math.round((L - cool) / 1.45));
  for (let i = 0; i < n; i++) { const x = x0 + 0.3 + (i + 0.5) * (L - cool - 0.5) / n; d.box(x, 0, top + 0.03, 0.85, 0.85, 0.05, 'cab'); d.box(x, 0, top + 0.08, 0.72, 0.72, 0.012, 'paintd'); for (const s of [-1, 1]) d.box(x, s * 0.44, top + 0.05, 0.16, 0.05, 0.04, 'galv'); }
  for (const s of [-1, 1]) axialFan(g, [L / 2 - 0.16 - cool / 2, s * 0.55, top + 0.03], [0, 0, 1], FANS[800], { feet: false, ph: s });
  // The end: a control panel with its isolator and lamps, and the cables down into the ground
  hatch(g, [L / 2, 0.45, z + 0.15], [1, 0, 0], 0.9, 1.7, 'paint'); vents(g, [L / 2, -0.62, z + 0.25], [1, 0, 0], 0.85, 1.9);
  const E = face(g, [L / 2, 0.45, z + 1.2], [1, 0, 0]); [['indO', -0.1], ['warn', 0], ['indC', 0.1]].forEach(([m, u]) => d.cylAx(E.at(u, 0.42, 0.02), E.at(u, 0.42, 0.05), 0.022, m));
  hatch(g, [x0, 0, z + 0.15], [-1, 0, 0], 1.5, 2, 'paint'); placard(g, [x0 - 0.03, 0, z + 1.55], [-1, 0, 0], 0.45, 0.3, 'hv');
  for (let i = 0; i < 4; i++) d.cyl(x0 + 0.35 + i * 0.12, 0.6, 0, 0.045, z - 0.1, 'cable');
  return done(g);
}
/* A central inverter outdoors: power cabinets side by side on a skid, their air drawn in low and blown out at the
   top, the DC inputs behind the doors at one end and the busbar duct to the transformer at the other */
function central() {
  const g = new Geo(), d = new Detail(g), L = 6.1, W = 2.3, z = 0.4, H = 2.75, n = 5, w = (L - 0.2) / n;
  skid(g, L, W, z);
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + 0.1 + (i + 0.5) * w, dc = i === 0;
    g.box(x, 0, z, w - 0.02, W - 0.3, H - z - 0.12, 'cab');
    for (const s of [-1, 1]) {
      hatch(g, [x, s * (W / 2 - 0.15), z + 0.06], [0, s, 0], w - 0.08, H - z - 0.62, 'cab');
      vents(g, [x, s * (W / 2 - 0.15), H - 0.5], [0, s, 0], w - 0.16, 0.34);
      if (!dc) vents(g, [x, s * (W / 2 - 0.12), z + 0.16], [0, s, 0], w - 0.3, 0.55);
    }
    // Rain hood over the outlet, higher at the back
    g.box(x, 0, H - 0.12, w - 0.06, W - 0.1, 0.07, 'paintd');
  }
  placard(g, [-L / 2 + 0.1 + w / 2, -(W / 2 - 0.115), 1.75], [0, -1, 0], 0.45, 0.3, 'hv'); placard(g, [-L / 2 + 0.1 + w / 2, W / 2 - 0.115, 1.75], [0, 1, 0], 0.45, 0.3, 'hv');
  const F = face(g, [-L / 2 + 0.1 + 1.5 * w, -(W / 2 - 0.12), 1.55], [0, -1, 0]); F.panel(0, 0, 0.32, 0.22, 0, 0.02, 'steelw'); F.panel(0, 0.03, 0.24, 0.16, 0.02, 0.004, 'glass'); [['indO', -0.09], ['warn', 0], ['indC', 0.09]].forEach(([m, u]) => d.cylAx(F.at(u, -0.08, 0.01), F.at(u, -0.08, 0.035), 0.018, m));
  d.cylAx(F.at(0.32, 0.05, 0), F.at(0.32, 0.05, 0.05), 0.035, 'valve');
  // The DC cables come up at the end, each through a gland, and the duct leaves at the other
  g.box(-L / 2 - 0.12, 0, z + 0.15, 0.3, 1.7, 1.1, 'cab'); hatch(g, [-L / 2 - 0.27, 0, z + 0.2], [-1, 0, 0], 1.5, 0.95, 'cab');
  for (let i = 0; i < 12; i++) { const y = -0.75 + i * 0.136; d.cyl(-L / 2 - 0.12, y, -0.05, 0.028, z + 0.16, 'cable'); gland(g, -L / 2 - 0.12, y, z + 0.15, 0.026); }
  g.box(L / 2 + 0.28, 0, z + 0.7, 0.6, 0.62, 0.42, 'paintd');
  for (const s of [-1, 1]) d.box(L / 2 - 0.4, s * (W / 2 + 0.02), z - 0.13, 0.05, 0.008, 0.14, 'cu');
  return done(g);
}
/* The ring main unit in its own walk-in kiosk */
function rmu() {
  const g = new Geo(), d = new Detail(g), L = 2.4, W = 2, z = 0.35, H = 2.4;
  skid(g, L, W, z);
  g.box(0, 0, z, L - 0.1, W - 0.1, H - z - 0.1, 'paint'); g.box(0, 0, H - 0.1, L + 0.1, W + 0.1, 0.09, 'paintd'); d.box(0, 0, H - 0.01, L * 0.7, W * 0.7, 0.03, 'paintd');
  for (const s of [-1, 1]) {
    for (const x of [-0.56, 0.56]) hatch(g, [x, s * (W / 2 - 0.05), z + 0.06], [0, s, 0], 1.08, H - z - 0.26, 'paint');
    vents(g, [s * (L / 2 - 0.05), 0, H - 0.6], [s, 0, 0], 1.2, 0.34); vents(g, [s * (L / 2 - 0.05), 0, z + 0.14], [s, 0, 0], 1.2, 0.34);
    placard(g, [-0.56, s * (W / 2 - 0.02), 1.65], [0, s, 0], 0.45, 0.3, 'hv');
  }
  return done(g);
}
/* A string inverter under its canopy on two posts, x across its front */
function strings() {
  const g = new Geo(), d = new Detail(g), w = 1.05, h = 0.68, z = 0.72, y = -0.2;
  for (const s of [-1, 1]) { steel(g, [s * 0.42, 0, -0.5], [s * 0.42, 0, 1.72], upn(0.08), [0, 1, 0], 'galv'); g.cyl(s * 0.42, 0, -0.3, 0.14, 0.33, 'conc'); }
  for (const v of [0.86, 1.28]) steel(g, [-0.55, -0.04, v], [0.55, -0.04, v], upn(0.08), [0, 0, 1], 'galv');
  // Its body, with the cooling fins on its back and the fans' grilles in its sides
  g.box(0, y, z, w, 0.24, h, 'paint'); for (let i = 0; i < 26; i++) d.box(-w / 2 + 0.04 + i * (w - 0.08) / 25, y + 0.15, z + 0.05, 0.006, 0.07, h - 0.1, 'alu');
  for (const s of [-1, 1]) vents(g, [s * w / 2, y, z + 0.2], [s, 0, 0], 0.18, 0.34);
  const F = face(g, [0, y - 0.12, z], [0, -1, 0]);
  F.panel(0, 0.03, w - 0.05, h - 0.06, 0, 0.012, 'paint'); F.panel(0, 0.4, 0.2, 0.035, 0.012, 0.003, 'indO'); F.panel(-0.36, 0.52, 0.2, 0.06, 0.012, 0.002, 'steelw'); placard(g, [0.36, y - 0.136, z + 0.5], [0, -1, 0], 0.15, 0.1, 'hv');
  for (const u of [-0.3, 0.3]) { d.cylAx(F.at(u, 0.1, 0.01), F.at(u, 0.1, 0.05), 0.035, 'rubber'); F.panel(u, 0.075, 0.014, 0.05, 0.05, 0.018, 'warn'); }
  // Two dozen DC plugs under it, their cables gathered down, the AC cable at one side
  for (let i = 0; i < 16; i++) { const x = -0.42 + i * 0.044; for (const k of [0, 1]) d.cyl(x, y - 0.05 + k * 0.07, z - 0.06, 0.009, 0.06, k ? 'valve' : 'rubber'); if (i % 2 === 0) g.tube([[x, y - 0.03, z - 0.05], [x * 0.9, y, z - 0.25], [-0.1 + x * 0.25, 0.02, 0.35], [-0.1 + x * 0.2, 0.03, -0.1]], 0.006, 'cable'); }
  g.tube([[0.42, y, z], [0.42, y, z - 0.22], [0.36, 0.05, 0.3], [0.36, 0.06, -0.1]], 0.026, 'cable'); gland(g, 0.42, y, z, 0.026);
  g.box(0, y - 0.02, 1.56, w + 0.24, 0.62, 0.012, 'galv').yaw = 0; for (const s of [-1, 1]) d.cylAx([s * 0.42, 0.04, 1.5], [s * 0.42, y - 0.26, 1.56], 0.012, 'galv');
  return done(g);
}
/* A weather station: a 10 m tilting pole with cups and a vane on its arm, and at chest height the logger with its
   own small panel and the two pyranometers a farm's output is checked against */
function weather() {
  const g = new Geo(), d = new Detail(g), H = 10;
  g.box(0, 0, -0.4, 0.8, 0.8, 0.5, 'conc'); plate(g, [0, 0, 0.1], [0, 0, 1], rrect(0.34, 0.34, 0.02), 0.02, 'galv'); bolts(g, [[0.12, 0.12, 0.12], [-0.12, 0.12, 0.12], [0.12, -0.12, 0.12], [-0.12, -0.12, 0.12]], [0, 0, 1], 0.02);
  g.cyl(0, 0, 0.12, 0.07, 5, 'galv', 0.06); g.cyl(0, 0, 5.12, 0.045, H - 5.12, 'galv', 0.036); g.cyl(0, 0, H, 0.008, 0.9, 'alu');
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; g.tube([[0.05 * Math.cos(a), 0.05 * Math.sin(a), 6.6], [3.2 * Math.cos(a), 3.2 * Math.sin(a), 0.05]], 0.006, 'steelw'); g.box(3.2 * Math.cos(a), 3.2 * Math.sin(a), -0.3, 0.3, 0.3, 0.34, 'conc'); }
  g.tube([[-1.2, 0, H - 0.4], [1.2, 0, H - 0.4]], 0.022, 'galv');
  cups(d, 1.2, 0, H - 0.38); vane(d, -1.2, 0, H - 0.38);
  g.box(0.05, -0.2, 1.15, 0.5, 0.24, 0.65, 'paint'); hatch(g, [0.05, -0.32, 1.18], [0, -1, 0], 0.46, 0.58, 'paint');
  g.tube([[0, 0, 2.1], [0, 1.5, 2.1]], 0.02, 'galv'); g.tube([[0, 0.05, 1.7], [0, 0.8, 2.08]], 0.012, 'galv');
  for (const y of [0.8, 1.35]) { d.cyl(0, y, 2.12, 0.075, 0.05, 'paint'); d.cyl(0, y, 2.17, 0.045, 0.04, 'rubber'); d.sph(0, y, 2.2, 0.036, 'glass'); }
  const s = 0.7; g.ext([0, -0.3, 2.5], [0, -Math.sin(s), Math.cos(s)], 0.03, rrect(0.7, 0.5, 0.01), 'batt', { u: [1, 0, 0] }); g.tube([[0, 0, 2.55], [0, -0.3, 2.5]], 0.018, 'galv');
  for (let i = 0; i < 7; i++) d.cyl(0.32, 0.05, 3 + i * 0.045, 0.075, 0.012, 'paint'); g.tube([[0, 0, 3.15], [0.32, 0.05, 3.15]], 0.012, 'galv');
  return done(g);
}
function cups(d, x, y, z) { d.cyl(x, y, z, 0.016, 0.16, 'alu'); for (let i = 0; i < 3; i++) { const a = i * 2.094; d.tube([[x, y, z + 0.17], [x + 0.13 * Math.cos(a), y + 0.13 * Math.sin(a), z + 0.17]], 0.005, 'steelw'); d.sph(x + 0.15 * Math.cos(a), y + 0.15 * Math.sin(a), z + 0.17, 0.034, 'rubber'); } }
function vane(d, x, y, z) { d.cyl(x, y, z, 0.016, 0.18, 'alu'); d.tube([[x - 0.18, y, z + 0.19], [x + 0.2, y, z + 0.19]], 0.007, 'steelw'); d.box(x + 0.26, y, z + 0.12, 0.16, 0.006, 0.15, 'rubber'); }
/* A guyed lattice mast h metres high, booms with cups and a vane on both sides at half, three quarters and the top */
export function mast(h) {
  const g = new Geo(), d = new Detail(g), w = 0.5, n = Math.max(3, Math.round(h / 28)), R = h * 0.45;
  g.box(0, 0, -0.8, 1.6, 1.6, 1.05, 'conc');
  for (let z = 0.25; z < h - 0.1; z += 12) g.lat([0, 0, z], [0, 0, Math.min(h, z + 12)], w, 'galv', { br: 'x', leg: [0.06, 0.006], bl: [0.04, 0.004] });
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3 + 0.5, c = Math.cos(a), s = Math.sin(a);
    for (let k = 1; k <= n; k++) { const z = h * k / (n + 0.12), out = R * (k > n / 2 ? 1 : 0.55); g.tube([[c * w * 0.6, s * w * 0.6, z], [c * out, s * out, 0.35]], 0.024, 'steelw'); if (i < 3) d.box(c * w * 0.5, s * w * 0.5, z - 0.06, 0.2, 0.2, 0.12, 'galv'); }
    for (const out of n > 1 ? [R, R * 0.55] : [R]) { g.box(c * out, s * out, -0.7, 1.4, 1.4, 0.9, 'conc', a); d.box(c * out, s * out, 0.2, 0.3, 0.04, 0.25, 'galv', a); }
  }
  for (const f of [0.5, 0.75, 0.985]) { const z = h * f; for (const s of [-1, 1]) { g.tube([[s * w / 2, 0, z], [s * 3.6, 0, z]], 0.03, 'galv'); g.tube([[s * w / 2, 0, z - 1], [s * 1.9, 0, z]], 0.018, 'galv'); } cups(d, 3.55, 0, z + 0.03); vane(d, -3.55, 0, z + 0.03); }
  g.cyl(0, 0, h, 0.016, 2.4, 'alu', 0.006); for (const z of [h, h * 0.5]) g.cyl(w * 0.62, w * 0.62, z - 0.3, 0.12, 0.34, 'valve');
  g.box(0.5, -0.4, 1.3, 0.6, 0.3, 0.8, 'paint'); hatch(g, [0.5, -0.55, 1.34], [0, -1, 0], 0.54, 0.7, 'paint'); placard(g, [0, -w / 2 - 0.05, 2.6], [0, -1, 0], 0.3, 0.45, 'climb', { back: 'galv' });
  return done(g);
}
export const SKIDS = { bat6: () => battery(6.06), bat12: () => battery(12.2), inverter: central, rmu, strings, weather };
