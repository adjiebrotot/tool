/* Road (road): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other civil works is in civil.js; how the pieces meet is in net.js.

   Width. 3.5 m at least for a yard's own vehicles and 5 m where a transformer moves (TasNetworks,
   Substation Civil Design and Construction Standard), 5.2 m at Endeavour Energy (SDI 514), 6 m at
   Western Power. What it is built of, and a concrete slab's joints: pavement and panels in civil.js.

   Kerbs. Upright, 150 mm wide and 150 mm up (SDI 514, figure 4), in 0.9 m units; a 45 degree face
   to ride over; or flush, which only holds the pavement's edge. Along an upstand the water runs to
   gully gratings, one within 25 m of the next (Hong Kong Highways Department, RD/GN/035D). The fall
   to them, about 2 % (SDI 514), is 45 mm across half of a 4.5 m road: it is left out, because the
   levels of everything beside the road are taken from it as flat.

   Painted lines are 100 mm wide, a centre line 1 m in every 4 and only on 4.9 m or more, the US
   MUTCD's 16 ft and its one to three.

   Height bar. Where conductors cross a road, SDI 514 asks for a bar at the entry points: galvanised
   steel coated safety yellow, the height that passes on it, the top part to lift off for a larger
   load. It stands 80 mm over the height it shows, the least that signs as that height by the UK
   Traffic Signs Manual, chapter 4, 7.5.1. */

import { def, Geo } from './common.js';
import { ALONE, KERB_UP, arcPts, band, centreLine, cutLine, joint, kerbRun, lengthOf, offsetLine, panels, pavement, surface } from './civil.js';
import { Detail, bolts, placard } from './detail.js';
import { rrect } from './shapes.js';

const PI = Math.PI;
// The kerbs by kind: their upstand, and how far the face leans back over it
const KERBS = { mount: [0.1, 0.1], flush: [0.004, 0] };
const PAINT = 0.1, GULLY = 25;

/* A gully grating against the kerb, cy its middle: a cast frame 450 mm square, its bars square to
   the kerb so a wheel does not drop in */
function gully(g, x, cy) {
  const d = new Detail(g), slot = (u, v) => [[u - 0.011, v - 0.085], [u + 0.011, v - 0.085], [u + 0.011, v + 0.085], [u - 0.011, v + 0.085]], holes = [];
  for (let i = -4; i <= 4; i++) for (const v of [-0.1, 0.1]) holes.push(slot(i * 0.042, v));
  d.box(x, cy, 0, 0.4, 0.4, 0.002, 'rubber');
  d.ext([x, cy, 0.001], [0, 0, 1], 0.005, rrect(0.45, 0.45), 'steelw', { u: [1, 0, 0], holes });
}

/* A height bar across the road at x: two posts clear of the kerbs on their footings, the bar bolted
   down on their caps so it lifts off, and on both its faces the height that passes */
function heightBar(g, x, W, veh) {
  const y = W / 2 + 0.5, z = veh + 0.08, span = 2 * y, h = Math.max(0.12, Math.round(span / 0.4) / 100), t = 0.1, d = new Detail(g), v3 = [0, 0, 1];
  for (const s of [-1, 1]) {
    g.box(x, s * y, 0, 0.5, 0.5, 0.04, 'conc');
    d.box(x, s * y, 0.04, 0.26, 0.26, 0.016, 'galv');
    bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [x + a * 0.095, s * y + b * 0.095, 0.056])), v3, 0.014);
    g.cyl(x, s * y, 0.04, 0.057, z - 0.056, 'warn');
    for (const k of [0.45, 0.95]) d.cyl(x, s * y, k, 0.0585, 0.2, 'rubber');
    // The post's cap and the bar's own plate on it
    d.box(x, s * y, z - 0.016, 0.2, 0.2, 0.014, 'warn'); d.box(x, s * y, z - 0.002, 0.2, 0.2, 0.014, 'warn');
    bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [x + a * 0.075, s * y + b * 0.075, z + 0.012])), v3, 0.012);
  }
  g.box(x, 0, z, t, span + 0.114, h, 'warn');
  const n = Math.max(2, Math.round((span - 0.8) / 2 / 0.6));   // black bands either side of the sign
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) d.box(x, s * (0.4 + (y - 0.4) * (i + 0.5) / n), z - 0.0015, t + 0.003, (y - 0.4) / n / 2, h + 0.003, 'rubber');
  for (const s of [-1, 1]) placard(g, [x + s * (t / 2 + 0.006), 0, z + 0.235], [s, 0, 0], 0.45, 0.45, 'height', { v: veh, back: 'galv' });
}

def({
  type: 'road', name: 'Road', short: 'Road', group: 'site', desig: 'RD1', kind: 'item', route: true,
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 2, max: 600, step: 0.5, def: () => 30, hide: true },
    { k: 'W', label: 'Width', unit: 'm', min: 2, max: 15, step: 0.1, def: () => 4.5, tip: 'Kerb face to kerb face. 5 to 6 m for transformer delivery, 3.5 to 4 m for inspection.' },
    { k: 'surf', label: 'Surface', opts: [['asph', 'Asphalt'], ['conc', 'Concrete slab'], ['grav', 'Crushed rock, unsealed']], def: () => 'asph', tip: '', tipOpts: {
      asph: 'asphalt and base 250 mm thick on 200 mm of sub-base.',
      conc: 'a slab 200 mm thick, 250 mm on a road 5 m wide or more, on 150 mm of sub-base, cut by sealed joints into panels up to 5 m long.',
      grav: '150 mm of compacted rock on 150 mm of sub-base. It takes no paint.' } },
    { k: 'veh', label: 'Tallest vehicle', unit: 'm', min: 1.5, max: 8, step: 0.1, def: () => 4.5, tip: 'The height the checks keep clear of live parts over and beside this road, and the height a height bar shows: the vehicle with its load, 4.5 m for a low loader, about 2.5 to 3 m for an inspection vehicle.' },
    { k: 'bar', label: 'Height bar', opts: [['none', 'None'], ['both', 'At both ends'], ['start', 'At the start'], ['end', 'At the far end']], def: () => 'none', tip: 'A yellow bar over the road that stops a load taller than the tallest vehicle before it reaches live conductors. Its top lifts off for a larger load.' },
    { k: 'R', label: 'Corner radius', unit: 'm', min: 1, max: 40, step: 0.5, def: () => 12, tip: 'Inside kerb radius where it turns a corner; a branch off another road turns in on half of it. 9 to 15 m lets a low loader carrying a transformer turn.' },
    { k: 'widen', label: 'Bend widening', opts: [['off', 'None: one width all round the bend'], ['auto', 'For a 24 m low loader, on a road 5 m wide or more'], ['rigid', 'For a rigid truck or mobile crane']], def: () => 'off', tip: '', tipOpts: {
      off: 'the kerbs are arcs about one centre, the corner radius inside and that plus the width outside.',
      auto: 'the inside of the bend is paved out to the low loader\'s swept path.',
      rigid: 'the inside of the bend is paved out to the swept path of a truck with a 7.6 m wheelbase. A wide road on an easy bend needs none.' } },
    { k: 'kerb', label: 'Kerbs', opts: [['both', 'Both sides'], ['l', 'Left side only'], ['r', 'Right side only'], ['mount', 'Both sides, sloped to drive over'], ['flush', 'Both sides, flush with the road'], ['none', 'None']], def: () => 'both' },
    { k: 'cl', label: 'Centre line', opts: [['on', 'On the plan'], ['paint', 'Painted on the road, with edge lines'], ['off', 'Not shown']], def: () => 'on', tip: '', tipOpts: {
      paint: 'white lines along both edges, and a broken one down the middle of a road 4.9 m wide or more.' } },
    { k: 'tag', label: 'Label on the plan', opts: [['on', 'Shown'], ['off', 'Not shown']], def: () => 'on' }],
  build(P, ctx) {
    const g = new Geo(), L = P.L, W = P.W, w = W / 2, N = (ctx && ctx.net) || ALONE(), [E0, E1] = N.ends;
    const x0 = -L / 2 + E0.trim, x1 = L / 2 - E1.trim, whole = !ctx?.outlineOnly, kerbs = whole && P.kerb !== 'none';
    const kerbOn = sd => kerbs && !((P.kerb === 'l' && sd < 0) || (P.kerb === 'r' && sd > 0));
    const st = (E, sd) => E.st ? E.st[sd] : E.trim;
    const lay = whole ? pavement(P.surf, W) : null, slab = lay && P.surf === 'conc' ? panels(W, lay.t) : null, paint = whole && P.cl === 'paint' && P.surf !== 'grav';
    const pave = (pg, as = lay) => surface(g, pg, true, as);
    // An edge of the road, its kerb (on: there is one) and its painted line; sb the side the kerb's back is on
    const [up, lean] = KERBS[P.kerb] || [KERB_UP, 0];
    const edge = (pts, sb, on) => {
      if (on) kerbRun(g, pts, sb, up, lean);
      if (paint) band(g, offsetLine(pts, -sb * 1.5 * PAINT), PAINT, 0.003, 'sign');
    };
    let area = 0;
    // A dead end has radiused corners, as a hammerhead or turning head is built (rk the radius)
    const ends = Number(E0.kind === 'dead') + Number(E1.kind === 'dead');
    const rk = Math.min(2, W * 0.3, Math.max(0, x1 - x0) / Math.max(1, ends)), kd = P.kerb !== 'none' && rk >= 0.5;
    const r0 = kd && E0.kind === 'dead' ? rk : 0, r1 = kd && E1.kind === 'dead' ? rk : 0;
    // The surface: one outline from end to end, square across where it meets another piece, its
    // edges run on to the kerb line of a road it branches off, rounded at a dead end
    if (x1 - x0 > 0.05) {
      const pg = [];
      if (r0) pg.push(...arcPts(x0 + r0, w - r0, r0, PI / 2, PI), ...arcPts(x0 + r0, -w + r0, r0, PI, 1.5 * PI));
      else pg.push([-L / 2 + st(E0, 1), w], [-L / 2 + st(E0, -1), -w]);
      if (r1) pg.push(...arcPts(x1 - r1, -w + r1, r1, -PI / 2, 0), ...arcPts(x1 - r1, w - r1, r1, 0, PI / 2));
      else pg.push([L / 2 - st(E1, -1), -w], [L / 2 - st(E1, 1), w]);
      area += pave(pg);
    }
    // Kerbs along each side, opened where a branch comes in, with the gullies along them
    for (const sd of [1, -1]) {
      if (!kerbOn(sd) && !paint) continue;
      const a0 = -L / 2 + E0.kt[sd], b0 = L / 2 - E1.kt[sd];
      const gaps = N.gaps.filter(q => q.side === sd).map(q => [q.x0, q.x1]).sort((p, q) => p[0] - q[0]);
      let x = a0;
      const runs = [];
      for (const [a, b] of gaps) { if (a > x) runs.push([x, Math.min(a, b0)]); x = Math.max(x, b); }
      if (x < b0) runs.push([x, b0]);
      for (let [a, b] of runs) {
        if (Math.abs(a - a0) < 1e-6 && r0) a = x0 + r0;
        if (Math.abs(b - b0) < 1e-6 && r1) b = x1 - r1;
        if (b - a < 0.05) continue;
        edge([[a, sd * w], [b, sd * w]], sd, kerbOn(sd));
        const n = kerbOn(sd) && up > 0.02 && b - a >= 6 ? Math.ceil((b - a) / GULLY) : 0;
        for (let i = 0; i < n; i++) gully(g, a + (b - a) * (i + 0.5) / n, sd * (w - 0.235));
      }
    }
    // Round a dead end: one kerb from the last of one side, round the corners and across, to the other
    if ((kerbs || paint) && E0.kind === 'dead' && x1 - x0 > 0.05) edge(r0 ? [...arcPts(x0 + r0, w - r0, r0, PI / 2, PI), ...arcPts(x0 + r0, -w + r0, r0, PI, 1.5 * PI)] : [[x0, w], [x0, -w]], -1, kerbs);
    if ((kerbs || paint) && E1.kind === 'dead' && x1 - x0 > 0.05) edge(r1 ? [...arcPts(x1 - r1, -w + r1, r1, -PI / 2, 0), ...arcPts(x1 - r1, w - r1, r1, 0, PI / 2)] : [[x1, -w], [x1, w]], -1, kerbs);
    // The fillets where a branch turns in: paving from the corner of the two kerb lines out to the
    // arc, and the kerb round the arc, meeting the kerbs of both roads where they stop
    for (const f of N.fil) {
      const arc = arcPts(f.cx, f.cy, f.r, f.a0, f.a1);
      area += pave([f.K, ...arc], whole ? pavement(f.surf, f.W) : null);
      if (kerbOn(f.side) || paint) edge(arc, f.a1 > f.a0 ? 1 : -1, kerbOn(f.side));
    }
    // A bend at an end: an arc about a centre on the inside of the turn
    const cls = [];
    for (const A of N.arcs) {
      const ccw = A.a1 > A.a0 ? 1 : -1, outer = arcPts(A.cx, A.cy, A.ro, A.a0, A.a1);
      // The inside edge, and where it is widened for a vehicle the paving out to a wider arc that
      // meets the same two kerb lines further back (net.js)
      const tight = A.ri > 0.05 ? arcPts(A.cx, A.cy, A.ri, A.a0, A.a1) : [[A.cx, A.cy]], wd = A.wide, inner = wd ? arcPts(wd.cx, wd.cy, wd.r, A.a0, A.a1) : tight;
      area += pave([...outer, ...tight.slice().reverse()]);
      if (wd) area += pave([...inner, ...tight.slice().reverse()]);
      if ((kerbOn(A.sIn) || paint) && (wd || A.ri > 0.2)) edge(inner, ccw, kerbOn(A.sIn));
      if (kerbOn(-A.sIn) || paint) edge(outer, -ccw, kerbOn(-A.sIn));
      cls.push(arcPts(A.cx, A.cy, A.rc, A.a0, A.a1, 0.6));
      // A slab's joints round it: the lanes' on arcs, the crosswise ones out from the centre
      if (slab) {
        const n = Math.max(1, Math.ceil(Math.abs(A.a1 - A.a0) * A.ro / slab.s - 0.02));
        for (let i = 0; i <= n; i++) {
          const c = Math.cos(A.a0 + (A.a1 - A.a0) * i / n), s = Math.sin(A.a0 + (A.a1 - A.a0) * i / n);
          joint(g, [[A.cx + A.ro * c, A.cy + A.ro * s], reach([A.cx, A.cy], [c, s], inner, A.ri)]);
        }
        for (let i = wd && A.ri > 0.5 ? 0 : 1; i < slab.n; i++) joint(g, arcPts(A.cx, A.cy, A.ri + W * i / slab.n, A.a0, A.a1, 0.6));
      }
    }
    // A paved square where pieces meet at no clear through road
    for (const q of N.pads) area += pave(arcPts(q.x, q.y, q.r, 0, 2 * PI, 0.4)) / 2;
    const c0 = -L / 2 + E0.ct, c1 = L / 2 - E1.ct;
    if (c1 - c0 > 0.5) cls.unshift([[c0, 0], [c1, 0]]);
    if (whole && P.cl !== 'off' && L > 3) for (const pts of cls) {
      centreLine(g, pts);
      if (paint && W >= 4.9) for (let s = 1.5, l = lengthOf(pts); s + 1 < l; s += 4) band(g, cutLine(pts, s, s + 1), PAINT, 0.003, 'sign');
    }
    // A slab's joints along the straight, and one across each mouth, where the branch's slab moves on its own
    if (slab && x1 - x0 > 0.05) {
      const n = Math.max(1, Math.ceil((x1 - x0) / slab.s - 0.02));
      for (let i = E0.kind === 'dead' ? 1 : 0; i <= (E1.kind === 'dead' ? n - 1 : n); i++) {
        if ((i === 0 && E0.kind === 'tee') || (i === n && E1.kind === 'tee')) continue;
        const x = x0 + (x1 - x0) * i / n;
        joint(g, [[x, -w], [x, w]]);
      }
      for (let i = 1; i < slab.n; i++) joint(g, [[x0, -w + W * i / slab.n], [x1, -w + W * i / slab.n]]);
      for (const q of N.gaps) { const a = Math.max(q.x0, x0), b = Math.min(q.x1, x1); if (b - a > 0.1) joint(g, [[a, q.side * w], [b, q.side * w]]); }
    }
    // Height bars, where the straight run has got clear of a corner and of any road branching off
    if (whole && P.bar !== 'none') {
      const clear = (E, dir) => {
        let u = Math.max(E.trim, E.kt[1], E.kt[-1]) + (E.kind === 'dead' ? rk : 0) + 0.6;
        const mouths = N.gaps.map(q => dir > 0 ? [q.x0 + L / 2, q.x1 + L / 2] : [L / 2 - q.x1, L / 2 - q.x0]).sort((a, b) => a[0] - b[0]);
        for (const [a, b] of mouths) if (u > a - 0.6 && u < b + 0.6) u = b + 0.6;
        return dir * (u - L / 2);
      };
      const a = clear(E0, 1), b = clear(E1, -1), at = P.bar === 'start' ? [a] : P.bar === 'end' ? [b] : b - a > 4 ? [a, b] : [a];
      for (const x of at) if (x > x0 && x < x1) heightBar(g, x, W, P.veh);
    }
    return { prims: g.p, term: {}, nolabel: P.tag === 'off', area, run: Math.max(0, x1 - x0) };
  },
});

// Where a ray from c along the unit vector u first meets a path, or at r along it when it does not
function reach(c, u, pts, r) {
  for (let i = 1; i < pts.length; i++) {
    const a = [pts[i - 1][0] - c[0], pts[i - 1][1] - c[1]], b = [pts[i][0] - c[0], pts[i][1] - c[1]], ca = u[0] * a[1] - u[1] * a[0], cb = u[0] * b[1] - u[1] * b[0];
    if (ca * cb > 0 || Math.abs(ca - cb) < 1e-9) continue;
    const t = ca / (ca - cb), k = (a[0] + (b[0] - a[0]) * t) * u[0] + (a[1] + (b[1] - a[1]) * t) * u[1];
    if (k > 0) return [c[0] + u[0] * k, c[1] + u[1] * k];
  }
  return [c[0] + u[0] * r, c[1] + u[1] * r];
}
