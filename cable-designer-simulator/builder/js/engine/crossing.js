/* Heat sources that cross the route: the conductor's temperature along the cable, after
   IEC 60287-3-3. Every crossing line warms the ground round the cable; the conductor carries part of
   that heat away along itself. Solved as a balance per metre,

     T'' / RL = (T - Ta - Tu(z)) / Rt - W(T),

   where RL is the resistance along the conductor, Rt the resistance from conductor to ambient (from
   the section's own solution, neighbours included) and Tu the undisturbed heating of the crossing. */

import { iec } from './iec60287.js';
import { fillDoc } from './build.js';
import { layers, fillCable } from './cable.js';

/* Heat of what crosses, as parallel lines: [{ s: offset across its own direction, d, W }]. */
export function sources(doc, x, amb, rho) {
  if (x.kind === 'circuit') {
    const cab = doc.cables.find(c => c.id === x.cable); if (!cab) return [];
    const seabed = doc.scene.type === 'subsea', ask = by => iec({ cables: [cab], circuits: [{ id: 'x', cable: cab.id, form: x.form || 'flat', s: x.s0 || 250, x: 0, d: x.d, bond: x.bond || 'single', load: { mode: 'cur', I: x.I || 0 } }], scene: { ...doc.scene, type: seabed ? 'subsea' : 'buried', dry: false, layers: [] } }, { find: [false], by }); let r = ask('iec'); if (seabed && r && !r.ok) r = ask('ms');   // too near the seabed for the standard
    if (!r || !r.ok) return []; const f = fillDoc({ cables: [cab], circuits: [{ id: 'x', cable: cab.id, form: x.form || 'flat', s: x.s0 || 250, x: 0, d: x.d }] }), De = layers(fillCable(cab)).De / 1000;
    return place0(f, De).map((p, i) => ({ s: p.x, d: p.d, W: r.cables[i].Wc + r.cables[i].Ws + r.cables[i].Wa + r.cables[i].Wd }));
  }
  const n = Math.max(1, x.n | 0), out = []; let W = x.W;
  if (x.kind === 'pipe') { const r = (x.dia || 300) / 2000, ro = r + (x.ins || 0) / 1000, u = Math.max(1.0001, x.d / ro), R = rho / (2 * Math.PI) * Math.log(u + Math.sqrt(u * u - 1)) + (x.ins ? (x.rhoIns || 25) / (2 * Math.PI) * Math.log(ro / r) : 0); W = Math.max(0, (x.T - amb) / R); }
  for (let i = 0; i < n; i++) out.push({ s: (i - (n - 1) / 2) * (x.s || 0), d: x.d, W });
  return out;
}
import { formation } from './build.js';
const place0 = (f, De) => formation(f.circuits[0], f.cables[0], De * 1000);

/* The undisturbed rise at depth d, a distance z along the route from the crossing. */
export const undisturbed = (src, d, z, sin, rho) => src.reduce((a, q) => { const e = z * sin + q.s; return a + q.W * rho / (4 * Math.PI) * Math.log(((d + q.d) ** 2 + e * e) / ((d - q.d) ** 2 + e * e)); }, 0);

/* One conductor along the route. o: { Tmax, Ta, Td (dielectric rise), W0 (loss per metre at Tmax and the
   uncrossed current), Rt, RL, al, bumps(z) }. Returns the current ratio and the profile. */
export function along(o, len, nz = 1601, fixed = null) {
  const h = 2 * len / (nz - 1), z = Array.from({ length: nz }, (_, i) => -len + i * h), Tu = z.map(o.bumps), at = 1 / (1 / o.al + o.Tmax - 20), g = 1 / (o.RL * h * h);
  const solve = x => {   // x: loss relative to W0
    const c = 1 / o.Rt - x * o.W0 * at, a = new Float64Array(nz), b = new Float64Array(nz), T = new Float64Array(nz);
    for (let i = 0; i < nz; i++) { const end = i === 0 || i === nz - 1, dia = c + (end ? g : 2 * g), r = (o.Ta + o.Td + Tu[i]) / o.Rt + x * o.W0 * (1 - at * o.Tmax), p = i ? a[i - 1] : 0, q = i ? b[i - 1] : 0, m = dia - (i ? g * p : 0); a[i] = g / m; b[i] = (r + (i ? g * q : 0)) / m; }
    T[nz - 1] = b[nz - 1]; for (let i = nz - 2; i >= 0; i--) T[i] = b[i] + a[i] * T[i + 1]; return T;
  };
  if (fixed !== null) { const T = solve(fixed * fixed); return { f: fixed, z, T: Array.from(T), peak: Math.max(...T) }; }
  let lo = 0, hi = 1; if (Math.max(...solve(0)) >= o.Tmax) return { f: 0, z, T: Array.from(solve(0)), peak: Math.max(...solve(0)) };
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (Math.max(...solve(m)) > o.Tmax) hi = m; else lo = m; } const T = solve(lo); return { f: Math.sqrt(lo), z, T: Array.from(T), peak: Math.max(...T) };
}

/* Every cable of the section past every crossing. S: a solved Section. find[c]: rate the circuit. */
export function crossings(S, rep, find) {
  const doc = S.doc, X = doc.crossings.filter(x => x.on !== false); if (!X.length || S.C.air || doc.scene.type === 'tunnel') return null;
  const { P, doms, amb } = S.C, sea = S.C.sea, rho = sea ? doc.scene.rhoSea : doc.scene.rho, all = X.map(x => ({ x, src: sources(doc, x, amb, rho), sin: Math.sin(x.ang * Math.PI / 180), cos: Math.cos(x.ang * Math.PI / 180) }));
  const S0 = S.th.solve(S.loads(new Float64Array(doms.length)).b0, true), far = Math.max(...X.map(x => Math.abs(x.z || 0))), out = []; let len = far + 20;
  const x0 = P.reduce((a, k) => a + k.x, 0) / P.length;
  P.forEach((k, i) => {
    if (!S.on[k.ci] || k.open || k.part) return; const d0 = k.dom.con[0], q = rep.cables[i].con[0], T = q.T, Td = S.th.meanEls(doms[d0].els, S0.u, true), con = k.L.core.find(z => z.key === 'con'), A = k.c.con.area * 1e-6;
    const o = { Tmax: T, Ta: amb, Td, W0: q.W, Rt: (T - amb - Td) / q.W, RL: 1 / con.metal.k / (A * (k.c.cores > 1 ? 1 : 1)), al: doms[d0].al, bumps: z => all.reduce((a, c) => a + undisturbed(c.src, k.d, z - (c.x.z || 0) - (c.sin < 0.9999 ? (k.x - x0) * c.cos / c.sin : 0), c.sin, rho), 0) };
    if (!(q.W > 0)) return; o.lim = k.L.p.lim.c; const m = 1 / Math.sqrt(o.RL * (1 / o.Rt - o.W0 / (1 / o.al + T - 20))); len = Math.max(len, far + Math.min(80, 12 * m + 10)); out.push({ i, ci: k.ci, o });
  });
  const f = S.doc.circuits.map(() => Infinity);
  for (const q of out) { if (find[q.ci]) { q.o.Tmax = q.o.lim; const r = along({ ...q.o, Tmax: q.o.lim, W0: q.o.W0 * (1 + q.o.al * (q.o.lim - 20)) / (1 + q.o.al * (rep.cables[q.i].con[0].T - 20)) }, len); f[q.ci] = Math.min(f[q.ci], r.f); } else f[q.ci] = 1; }
  const cables = out.map(q => { const T0 = rep.cables[q.i].con[0].T, r = along({ ...q.o, Tmax: T0 }, len, 1601, f[q.ci]), n = [], step = [8, 4, 2].find(v => v * len / 800 <= 0.1) || 1;   // (a point each 0.1 m, so that the graph is smooth however near it is seen)
    for (let i = 0; i < r.z.length; i += step) n.push([r.z[i], r.T[i]]); return { i: q.i, ci: q.ci, name: rep.cables[q.i].name, z: n.map(v => v[0]), T: n.map(v => v[1]), peak: r.peak, far: r.T[0], lim: q.o.lim }; });
  // a crossing that lies closer to a cable than the two of them allow
  const clash = []; for (const c of all) for (const q of c.src) P.forEach((k, i) => { const r = c.x.kind === 'circuit' ? k.De / 2 : c.x.kind === 'pipe' ? (c.x.dia || 300) / 2000 + (c.x.ins || 0) / 1000 : 0; if (Math.abs(k.d - q.d) < k.De / 2 + r) clash.push({ x: c.x.id, i }); });
  return { f: f.map(v => v === Infinity ? 1 : v), cables, len, src: all.map(c => ({ id: c.x.id, ang: c.x.ang, z: c.x.z || 0, src: c.src })), clash };
}
