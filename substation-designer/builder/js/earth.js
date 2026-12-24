/* The earth grid's concept check: IEEE 80-2013, as AS 2067 Section 8 and ENA EG-0 take it at
   concept stage. A rectangular mesh of bare copper (120 mm², about 12.4 mm across) at depth h,
   rods on its perimeter, under 150 mm of crushed rock (3000 Ω·m wet) in a soil of uniform
   resistivity ρ. It gives the grid resistance, the ground potential rise, the mesh (touch) and
   step voltages and what a 50 kg person tolerates for a fault cleared in ts.

   The current into the grid: the reader's figure, or 60% of the highest switchgear short-circuit
   rating (the rest returns by earthwires and cable sheaths), with no decrement factor. Where every
   switchboard is indoors every circuit comes in by cable, its screens bonded to the grid, and they
   carry most of the fault current back to its source: 30% goes into the soil (the reduction factor
   of a cable with a copper screen, IEC 60909-3). A concept figure only: the design itself takes
   measured soil, the real fault split and a full study. */

import { roundedRun } from './geo.js';
import { isTx, neutralsOf, resistorsOf, earthedBy } from './windings.js';
import { segNear, offset, area, bbox, perimeter, clipSeg, sdist, edgeNear } from './plot.js';

const RHO_S = 3000, HS = 0.15, TS = 0.5, DIA = 0.0124;

// The fault current into the grid, A
export function gridCurrent(d, S) {
  if (d.site && d.site.If > 0) return d.site.If * 1000;
  const ik = Math.max(0, ...(S.yards || []).map(y => (y.c && y.c.Ik) || 0));
  return (cabledIn(S) ? 0.3 : 0.6) * (ik || 25) * 1000;
}
// Every circuit in by cable: every bay on the site is a panel or a bay of an indoor board
export function cabledIn(S) {
  return !!(S.bays && S.bays.length && S.bays.every(b => b.indoor));
}

// The grid's geometry for a mesh: conductors along x and y over the yard, the ring outside the fence.
// P, when the site is an outline: { fence, land } as polygons (plot.js).
export function gridGeom(f, W, D, mesh, P) {
  if (P) return polyGrid(P, mesh);
  const x0 = f + 0.5, x1 = W - f - 0.5, y0 = f + 0.5, y1 = D - f - 0.5;
  if (x1 - x0 < 2 || y1 - y0 < 2) return null;
  const ro = Math.min(1.0, f - 0.2), ring = ro > 0.3;
  const X0 = ring ? f - ro : x0, X1 = ring ? W - f + ro : x1, Y0 = ring ? f - ro : y0, Y1 = ring ? D - f + ro : y1;
  const nx = Math.max(1, Math.round((x1 - x0) / mesh)), ny = Math.max(1, Math.round((y1 - y0) / mesh));
  let len = (nx + 1) * (Y1 - Y0) + (ny + 1) * (X1 - X0), rods = 0;
  if (ring) {
    len += 2 * (X1 - X0) + 2 * (Y1 - Y0);
    for (const L of [X1 - X0, Y1 - Y0, X1 - X0, Y1 - Y0]) rods += Math.max(1, Math.round(L / 20));
  }
  return { x0, x1, y0, y1, X0, X1, Y0, Y1, ring, nx, ny, len, rods, rodL: 3.0, mesh, Lx: X1 - X0, Ly: Y1 - Y0, A: (X1 - X0) * (Y1 - Y0), depth: 0.6, D: Math.max((x1 - x0) / nx, (y1 - y0) / ny) };
}

/* The same over a fence of any shape. The mesh lines keep to the plan's x and y, at the spacing a
   rectangle round the yard would give them, cut where they meet the ring (or, with no room for a
   ring, the perimeter conductor 0.5 m inside the fence, which an outline needs drawn as its own
   conductor). The ring sits ro outside the fence, where the land leaves room for it. */
function polyGrid(P, mesh) {
  const inner = offset(P.fence, -0.5).pg;
  if (!inner || Math.abs(area(inner)) < 4) return null;
  const b = bbox(inner), x0 = b.x0, x1 = b.x1, y0 = b.y0, y1 = b.y1;
  if (x1 - x0 < 2 || y1 - y0 < 2) return null;
  let room = Infinity;
  for (const p of P.fence) room = Math.min(room, sdist(p, P.land));
  for (const p of P.land) room = Math.min(room, edgeNear(p, P.fence).d);
  const ro = Math.min(1.0, room - 0.2), outer = ro > 0.3 ? offset(P.fence, ro).pg : null, ring = !!outer;
  const edge = ring ? outer : inner, B = bbox(edge);
  const nx = Math.max(1, Math.round((x1 - x0) / mesh)), ny = Math.max(1, Math.round((y1 - y0) / mesh));
  const segs = [];
  let len = 0;
  const put = (a, c) => { for (const [p, q] of clipSeg(a, c, edge)) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > 0.05) { segs.push([p, q]); len += L; } } };
  for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx; put([x, B.y0 - 1], [x, B.y1 + 1]); }
  for (let j = 0; j <= ny; j++) { const y = y0 + (y1 - y0) * j / ny; put([B.x0 - 1, y], [B.x1 + 1, y]); }
  len += perimeter(inner);                       // the perimeter conductor inside the fence
  let rods = 0;
  if (ring) {
    len += perimeter(outer);
    for (let i = 0; i < outer.length; i++) { const p = outer[i], q = outer[(i + 1) % outer.length]; rods += Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 20)); }
  }
  // IEEE 80's shape factors for a grid that is not a rectangle: nc from its area against the
  // rectangle round it, nd from its longest span against that rectangle's diagonal
  const A = Math.abs(area(edge)), Lx = B.x1 - B.x0, Ly = B.y1 - B.y0;
  let Dm = 0;
  for (const p of edge) for (const q of edge) Dm = Math.max(Dm, Math.hypot(q[0] - p[0], q[1] - p[1]));
  const nc = Math.pow(Lx * Ly / A, 0.7 * A / (Lx * Ly)), nd = Math.min(1, Dm / Math.hypot(Lx, Ly));
  return { x0, x1, y0, y1, X0: B.x0, X1: B.x1, Y0: B.y0, Y1: B.y1, ring, nx, ny, len, rods, rodL: 3.0, mesh, Lx, Ly, A, depth: 0.6, D: Math.max((x1 - x0) / nx, (y1 - y0) / ny),
    poly: true, segs, inner, outer, Lp: perimeter(edge), nc, nd };
}

// IEEE 80 for a grid g in soil rho with Ig into it
export function gridCalc(g, rho, Ig) {
  const h = g.depth, D = g.D, Lc = g.len, LR = g.rods * g.rodL, Lr = g.rodL, A = g.A, Lp = g.Lp || 2 * (g.Lx + g.Ly);
  const LT = Lc + LR;
  const Rg = rho * (1 / LT + 1 / Math.sqrt(20 * A) * (1 + 1 / (1 + h * Math.sqrt(20 / A))));
  const na = 2 * Lc / Lp, nb = Math.sqrt(Lp / (4 * Math.sqrt(A))), n = na * nb * (g.nc || 1) * (g.nd || 1);
  const Kii = 1, Kh = Math.sqrt(1 + h / 1);
  const Km = (1 / (2 * Math.PI)) * (Math.log(D * D / (16 * h * DIA) + (D + 2 * h) ** 2 / (8 * D * DIA) - h / (4 * DIA)) + Kii / Kh * Math.log(8 / (Math.PI * (2 * n - 1))));
  const Ki = 0.644 + 0.148 * n;
  const LM = Lc + (1.55 + 1.22 * Lr / Math.sqrt(g.Lx * g.Lx + g.Ly * g.Ly)) * LR;
  const Em = rho * Ig * Km * Ki / LM;
  const Ks = (1 / Math.PI) * (1 / (2 * h) + 1 / (D + h) + (1 / D) * (1 - Math.pow(0.5, n - 2)));
  const Es = rho * Ig * Ks * Ki / (0.75 * Lc + 0.85 * LR);
  const Cs = 1 - 0.09 * (1 - rho / RHO_S) / (2 * HS + 0.09);
  const Et = (1000 + 1.5 * Cs * RHO_S) * 0.116 / Math.sqrt(TS), Est = (1000 + 6 * Cs * RHO_S) * 0.116 / Math.sqrt(TS);
  return { Rg, GPR: Ig * Rg, Em, Es, Et, Est, Ig, ok: Ig * Rg <= Et || (Em <= Et && Es <= Est), ts: TS };
}

/* The mesh to draw: the reader's, or with none set (0) the widest of 7 to 2.5 m that passes (a
   compact site, an indoor substation's, needs the closest), else 3 m. */
export function pickMesh(d, S, f, W, D, P) {
  const s = d.site || {}, rho = s.rho || 100, Ig = gridCurrent(d, S);
  if (s.mesh > 0) return s.mesh;
  for (const m of [7, 6, 5, 4, 3, 2.5]) {
    const g = gridGeom(f, W, D, m, P);
    if (!g) return 6;
    if (gridCalc(g, rho, Ig).ok) return m;
  }
  return 3;
}

// Resolve one resistor per star neutral. Generated designs keep the explicit
// association across reordering and movement. For older drawings, match the
// nearest unused resistor of the right winding voltage, as on the SLD.
export function connectEarth(S) {
  const G = S.site.grid, items = Object.values(S.items);
  const tx = items.filter(R => isTx(R.item.type));
  const resistors = items.filter(R => R.item.type === 'ner');
  const zigs = items.filter(R => R.item.type === 'zig');
  const assigned = new Set([...tx, ...zigs].flatMap(R => resistorsOf(R.item.type).map(n => R.item[n.k])).filter(Boolean));
  // (a neutral run to a resistor by hand, conductors.js: that is its cable, and no other is laid)
  const hand = new Map();
  for (const w of Object.values(S.wires || {})) for (const [p, q] of [w.ends, w.ends.slice().reverse()]) if (p && q && p.neutral === 'wind' && q.neutral === 'ner') { hand.set(p.o + '.' + p.t, q.o); assigned.add(q.o); }
  const used = new Set();
  S.nerOf = new Map();                           // what each stands on: an item's id, or id + ':mn' for a tx3's MV neutral
  S.earthIssues = [];
  S.connections = [];
  const grids = [];
  if (G?.poly) {
    grids.push(...G.segs);
    G.inner.forEach((a,i) => grids.push([a,G.inner[(i+1)%G.inner.length]]));
  } else if (G) {
    for (let i = 0; i <= G.nx; i++) {
      const x = G.x0 + (G.x1-G.x0)*i/G.nx;
      grids.push([[x,G.Y0],[x,G.Y1]]);
    }
    for (let i = 0; i <= G.ny; i++) {
      const y = G.y0 + (G.y1-G.y0)*i/G.ny;
      grids.push([[G.X0,y],[G.X1,y]]);
    }
  }
  const wire = (o, pts, kind, only3d = false) => {
    const earth = kind === 'earth';
    S.connections.push({ o, pts, kind });
    if ((earth && !S.site.gridShown) || (only3d && S.drawingOnly)) return;
    S.prims.push({ k: 'tube', pts, o, L: earth ? 'site' : 'cond', ck: kind,
      m: earth ? 'cu' : 'cable', r: earth ? 0.008 : 0.025, only3d, hid: earth });
  };
  const bond = (o, p, only3d) => {
    let best;
    for (const [a,b] of grids) {
      const hit = segNear(p,a,b);
      if (!best || hit.d < best.d) best = hit;
    }
    if (!best) return;
    const pts = [p];
    if (Math.abs(p[2]+0.6) > 1e-5) pts.push([p[0],p[1],-0.6]);
    if (best.d > 1e-5) pts.push([...best.q,-0.6]);
    if (pts.length > 1) wire(o, pts, 'earth', only3d);
  };
  for (const p of S.prims) if (p.earthTail) {
    bond(p.o, p.pts ? p.pts.at(-1) : [p.c[0],p.c[1],-0.6], p.only3d);
  }
  /* An earthing transformer: its winding across the system it earths, by cable from the transformer
     that names it (et), and its neutral to earth, through its resistor if it has one. */
  S.etOf = new Map();
  for (const Z of zigs) {
    const z = Z.item, T = tx.find(R => R.item.et === z.id), byHand = hand.get(z.id + '.n'), at = byHand || z.ner, ner = at && resistors.find(n => n.item.id === at);
    if (ner) { used.add(at); S.nerOf.set(z.id, ner.item); } else if (z.ner) S.earthIssues.push(z);
    if (T) S.etOf.set(T.item.id, z);
    const w = T && earthedBy(T.item.type, T.P, +Z.P.hv);
    if (T && T.term[w] && Z.out.term.hv) {
      const to = Z.out.term.hvCable || Z.out.term.hv, box = T.term[w + 'Cable'], x = -(T.P.W / 2 + (box ? 0 : 0.45));
      T.out.term[w].forEach((p, k) => {
        const q = Z.toWorld(to[k]), a = box ? box[k] : null;
        const pts = a ? [a, [a[0], a[1], -0.7]] : [T.term[w][k], T.toWorld([x, p[1], p[2]]), T.toWorld([x, p[1], -0.7])];
        wire(z.id, roundedRun([...pts, [q[0], q[1], -0.7], q], 0.3), 'lvCable');
      });
    }
    if (byHand) continue;
    const n = Z.term.n, foot = Z.out.foot, side = Z.toWorld([-foot.x + 0.12, Z.out.term.n[1], n[2]]);
    const path = [n, side, [side[0], side[1], ner ? -0.9 : -0.6]];
    if (ner) {
      const t = ner.toWorld(ner.out.entry);
      if (t[2] > 0) path.push(ner.toWorld([1.45, 0, -0.9]), ner.toWorld([1.45, 0, t[2]]));
      path.push(t);
    }
    if (ner || !z.ner) { wire(z.id, roundedRun(path, 0.3), 'lvNeutral'); if (!ner) bond(z.id, path.at(-1)); }
  }
  for (const R of tx) {
    const { item, term, P } = R;
    const distance = n => Math.hypot(item.x-n.item.x,item.y-n.item.y);
    for (const { t: key, w, k: own } of neutralsOf(item.type)) {
      const kv = P[w], match = n => !used.has(n.item.id) && Math.abs(n.P.un-kv) <= 0.15*kv;
      const byHand = own && hand.get(item.id + '.' + key);
      const ner = !own ? null : byHand ? resistors.find(n => n.item.id === byHand) : term[key] && resistors.filter(n => match(n) &&
        (item[own] ? item[own] === n.item.id : !assigned.has(n.item.id) && distance(n) <= 20))
        .sort((a,b) => distance(a)-distance(b))[0];
      if (ner) {
        used.add(ner.item.id);
        S.nerOf.set(key === 'mn' ? item.id + ':mn' : item.id, ner.item);
      } else if (own && item[own] && !S.earthIssues.includes(item)) S.earthIssues.push(item);
      const start = term[key], lv = key !== 'n';
      // Never substitute a direct bond for a missing specified resistor.
      if (!start || (own && item[own] && !ner) || hand.has(item.id + '.' + key)) continue;
      const target = lv && ner ? ner.toWorld(ner.out.entry) : null;
      const side = lv ? -1 : 1, local = R.out.term[key];
      const x = side * (P.W/2 + (term[w + 'Cable'] ? 1.2 : 0.45));
      const at = z => R.toWorld([x,local[1],z]);
      const path = [start, at(start[2]), at(target ? -0.9 : -0.6)];
      if (target) {
        if (target[2] > 0) {
          // A roof bushing takes a lead up beside the enclosure.
          path.push(ner.toWorld([1.45,0,-0.9]),ner.toWorld([1.45,0,target[2]]));
        }
        path.push(target);
      }
      wire(item.id, roundedRun(path,0.3), lv ? 'lvNeutral' : 'hvNeutral');
      if (!target) bond(item.id,path.at(-1));
    }
  }
}
