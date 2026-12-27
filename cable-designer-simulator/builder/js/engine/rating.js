/* The coupled solution: magnetic field -> losses -> temperatures -> resistances -> again, with the
   current corrected on each pass when it is the ampacity that is asked for. */

import { makeMesh } from './mesh.js';
import { Fem } from './fem.js';
import { Magnetic } from './magnetic.js';
import { Thermal, airFilm, waterFilm } from './thermal.js';
import { compile, check, fillDoc, cableName } from './build.js';
import { rsolve } from './sparse.js';
import { armour3 } from './iec60287.js';
import { sheetFilm } from './support.js';

const TAU = 2 * Math.PI, EPS0 = 8.854187817e-12;

/* Rac / Rdc of a lone round conductor: Re(z/2 I0(z)/I1(z)), z = (1+j) a / depth, by series.
   x2 = 8 pi f / R' 1e-7 ks, as in IEC 60287, so (a/depth)^2 = x2 / 4... taken from R alone. */
export function skin(f, R, ks) {
  if (!(f > 0) || !(ks > 0)) return 1;
  const q = f * 4e-7 * Math.PI * ks / R;            // (a / depth)^2 = pi a^2 f mu sigma = f mu / R
  let zr = 0, zj = 2 * q / 4, tr = 1, tj = 0, ar = 1, aj = 0, br = 1, bj = 0;   // z^2/4 = j q/2 ; I0 = sum t_k, I1/(z/2) = sum t_k/(k+1)
  for (let k = 1; k < 200; k++) { const r = (tr * zr - tj * zj) / (k * k), j = (tr * zj + tj * zr) / (k * k); tr = r; tj = j; ar += tr; aj += tj; br += tr / (k + 1); bj += tj / (k + 1); if (Math.hypot(tr, tj) < 1e-17 * Math.hypot(ar, aj)) break; }
  return (ar * br + aj * bj) / (br * br + bj * bj);
}
export const circuitI = (doc, c) => {
  const cab = doc.cables.find(q => q.id === c.cable); if (c.load.mode !== 'pow') return +c.load.I || 0;
  return cab.sys === 'dc' ? c.load.S * 1000 / (cab.U * (cab.cores > 1 ? 2 : c.poles)) : c.load.S * 1000 / (cab.cores === 2 ? cab.U : Math.sqrt(3) * cab.U);
};
export const dielectric = (c, L, f) => {   // capacitance F/m and loss W/m of one core
  const q = L.core.find(z => z.key === 'ins'); let a = q.r0, b = q.r1;
  if (L.S) { const s = Math.sqrt(c.con.area / 0.9 / Math.PI); b = s + (q.r1 - L.ro); a = s + (q.r0 - L.ro); }
  const C = TAU * L.p.eps * EPS0 / Math.log(b / a); return { C, W: c.sys === 'dc' ? 0 : TAU * f * C * (L.p.U0 * 1000) ** 2 * L.p.tan, a: a / 1000, b: b / 1000, E: L.p.U0 / (a * Math.log(b / a)), Eo: L.p.U0 / (b * Math.log(b / a)) };
};

const TOP = 600;   // °C: past this a conductor is lost, whatever the arithmetic says
export class Section {
  constructor(doc, say = () => {}) {
    this.doc = doc = fillDoc(doc); const bad = check(doc).filter(q => q.sev === 'e'); if (bad.length) { const e = new Error(bad[0].msg); e.findings = bad; throw e; }
    const t0 = performance.now(), C = this.C = compile(doc); say('mesh');
    this.mesh = makeMesh(C.geo, C.opt); const F = this.F = new Fem(this.mesh); this.t = { mesh: performance.now() - t0 };
    const { regs, doms, P } = C; for (const r of regs) r.els = []; for (let e = 0; e < F.nt; e++) regs[F.r[e]].els.push(e);
    regs.forEach(r => { r.area = r.els.reduce((s, e) => s + F.area[e], 0); if (r.dom !== undefined) doms[r.dom].els.push(...r.els); });
    doms.forEach((d, i) => { d.i = i; d.area = d.els.reduce((s, e) => s + F.area[e], 0); d.reg = regs.findIndex(r => r.dom === i); });
    this.f = doc.scene.f; this.on = doc.circuits.map(c => !!c.on);
    this.isDC = doc.circuits.map(c => doc.cables.find(q => q.id === c.cable)?.sys === 'dc');
    this.surfaces(); this.wire();
    this.Wd = P.map(k => this.on[k.ci] ? dielectric(k.c, k.L, this.f) : { ...dielectric(k.c, k.L, this.f), W: 0 });
    this.T = doms.map(d => d.obj === 'cable' ? d.part === 'con' ? P[d.cab].L.p.lim.c : P[d.cab].L.p.lim.c - 12 : C.amb + 20);
    this.Tf = null; this.passes = 0; this.emSolves = 0;
  }
  sigma(d, i) { const T = this.T[i], k = 1 + (d.al || 0) * (T - 20); return d.R20 !== undefined ? 1 / (d.R20 * k * d.area) : 1 / (d.rho * k); }

  /* Which edge of the mesh is a surface of what. */
  surfaces() {
    const { F, C } = this, { regs, doms, P, doc, cav, amb } = C, s = doc.scene, E = F.edge, X = F.X, groups = new Map(), fixed = new Map(), far = [], surf = P.map(() => []);
    for (let i = 0; i < E.a.length; i++) {
      const a = regs[F.r[E.el[i]]], b = E.er[i] < 0 ? null : regs[F.r[E.er[i]]];
      const ka = a.obj === 'cable' ? a.cab : -1, kb = b && b.obj === 'cable' ? b.cab : -1; if (ka !== kb) { if (ka >= 0) surf[ka].push(i); if (kb >= 0) surf[kb].push(i); }
      if (a.th === (b ? b.th : false)) { if (!b && a.th) far.push(i); continue; }
      if (!b) { far.push(i); continue; }
      const solid = a.th ? a : b, gas = a.th ? b : a, nd = [E.a[i], E.b[i], F.np + i], round = solid.obj === 'cable' || (solid.obj === 'duct' && cav[gas.cav]?.id !== solid.id) || solid.obj === 'heat' || solid.obj === 'ecc';
      if (solid.obj === 'sup') { const key = 'sup' + solid.tie, d = doms[solid.dom]; if (!groups.has(key)) groups.set(key, { kind: 'sheet', tie: solid.tie, w: d.w, up: s.mount === 'free', open: s.mount === 'perf', h: 6, rise: 0, edges: [] }); groups.get(key).edges.push(i); continue; }
      if (gas.cav === undefined && !round) { if (s.surf === 'conv' && s.type !== 'subsea') { if (!groups.has('g')) groups.set('g', { kind: 'ground', h: s.hSurf, rise: 0, edges: [] }); groups.get('g').edges.push(i); } else nd.forEach(n => fixed.set(n, 0)); continue; }
      const key = (gas.cav ?? 'o') + '|' + (round ? solid.obj + (solid.cab ?? solid.id) : 'wall');
      if (!groups.has(key)) {
        const g = { edges: [], cav: gas.cav, h: 8, rise: gas.cav === undefined ? (s.type === 'air' || s.type === 'subsea' ? 0 : s.tAir - amb) : 0 };
        if (round) { const k = solid.obj === 'cable' ? P[solid.cab] : null, q = k ? null : solid.obj === 'duct' ? C.D.find(d => d.id === solid.id) : doc.parts.find(p => p.id === solid.id); Object.assign(g, { kind: 'round', cab: k ? solid.cab : null, De: k ? k.De : solid.obj === 'duct' ? q.do / 1000 : solid.obj === 'heat' ? q.dia / 1000 + q.ins / 500 : 0.02, row: k ? k.row || 'one' : 'one' }); if (gas.cav === undefined && s.type !== 'subsea') g.sun = s.absorb * s.solar / Math.PI; }
        else { const c = cav[gas.cav]; g.kind = 'wall'; if (c.gas) g.h = 6; if (c.v > 0) { const Dh = c.A && 2 * Math.sqrt(c.A / Math.PI), Re = c.v * Dh / 1.55e-5; g.h = 5.5 + Math.max(2.5, 0.023 * Re ** 0.8 * 0.71 ** 0.4 * 0.026 / Dh); } }
        groups.set(key, g);
      }
      groups.get(key).edges.push(i);
    }
    for (const [r, T] of C.held) for (const e of regs[r].els) for (let i = 0; i < 6; i++) fixed.set(F.T[6 * e + i], T - amb);
    this.surf = surf; this.films = [...groups.values()];
    this.th = new Thermal(F, regs, { fixed, far: C.air ? null : { edges: far.filter(i => regs[F.r[E.el[i]]].th), R: C.geo.R }, films: this.films, cav });
  }

  /* The circuits: what current goes where, and which metal is joined to which. */
  wire() {
    const { C, doc } = this, { doms, P } = C, ac = this.ac = [], dcs = this.dcs = [], w = this.groups = [], cross = this.cross = [], dw = this.dgroups = [];
    doms.forEach((d, i) => { if (d.obj === 'cable' && this.isDC[d.cir]) { if (d.part === 'con') dcs.push(i); } else ac.push(i); });
    if (!this.on.some((o, c) => o && !this.isDC[c])) ac.length = 0;
    const at = new Map(ac.map((d, i) => [d, i])), da = new Map(dcs.map((d, i) => [d, i])), ph = k => [Math.cos(TAU * k / 3), -Math.sin(TAU * k / 3)];
    const eccs = doms.map((d, i) => [d, i]).filter(([d]) => d.obj === 'ecc');
    doc.circuits.forEach((c, ci) => {
      const ks = P.filter(k => k.ci === ci), np = Math.max(1, c.np | 0), byPh = new Map();
      for (const k of ks) k.dom.con.forEach((d, core) => {
        const n = k.c.cores, p = n === 1 ? k.ph : core; let z = [0, 0];
        if (this.isDC[ci]) z = [p === 0 ? 1 : -1, 0]; else if (n === 2) z = [p ? -1 : 1, 0]; else if (p < 3) z = ph(p);
        const list = this.isDC[ci] ? dw : w, id = this.isDC[ci] ? da.get(d) : at.get(d); if (id === undefined) return;
        if (c.share === 'imp' && np > 1 && !this.isDC[ci]) { if (!byPh.has(p)) { byPh.set(p, { k: [], c: ci, z }); list.push(byPh.get(p)); } byPh.get(p).k.push(id); } else list.push({ k: [id], c: ci, z: [z[0] / np, z[1] / np] });
      });
      if (this.isDC[ci]) return;
      const sets = ks.flatMap(k => { const m = new Map(); for (const [d, core] of k.dom.sh) { if (!m.has(core)) m.set(core, []); m.get(core).push(at.get(d)); } return [...m.values()].map(v => ({ v, k })); }).filter(q => q.v[0] !== undefined), arms = ks.filter(k => k.dom.arm !== null).map(k => at.get(k.dom.arm)).filter(v => v !== undefined);
      const mine = eccs.filter(([d]) => d.bond === 'bonded' && (d.circuit ? d.circuit === c.id : ci === 0)).map(([, i]) => at.get(i));
      if (c.on && c.bond === 'both' && sets.length + arms.length + mine.length > 1) w.push({ k: [...sets.flatMap(q => q.v), ...arms, ...mine] });
      else {
        const single = ks.every(k => k.c.cores === 1);
        if (c.on && c.bond === 'cross' && single && sets.length === 3 * np && !(c.minor[0] === c.minor[1] && c.minor[1] === c.minor[2])) for (let g = 0; g < np; g++) cross.push({ sets: sets.filter(q => q.k.g === g).map(q => q.v), L: c.minor.map(Number) }); else for (const q of sets) w.push({ k: q.v });
        for (const a of arms) w.push({ k: [a] }); for (const m of mine) w.push({ k: [m] });
      }
    });
    // the two rails of a ladder are one conductor, joined at every rung
    const rails = new Map(); doms.forEach((d, i) => { if (d.obj === 'sup' && at.has(i)) { if (!rails.has(d.tie)) rails.set(d.tie, []); rails.get(d.tie).push(at.get(i)); } }); for (const k of rails.values()) w.push({ k });
    const used = new Set([...w.flatMap(g => g.k), ...cross.flatMap(c => c.sets.flat())]); ac.forEach((_, i) => { if (!used.has(i)) w.push({ k: [i] }); });
    // metal that belongs to no circuit warms with the nearest one that carries current
    this.owner = doms.map(d => { if (d.cir !== undefined) return d.cir; const o = this.F.centre(d.els[0]); let m = Infinity, b = 0; for (const k of P) if (this.on[k.ci]) { const q = Math.hypot(k.x - o[0], -k.d - o[1]); if (q < m) { m = q; b = k.ci; } } return b; });
  }

  mag() {
    if (this.M || !this.ac.length) return; const { regs } = this.C, F = this.F;
    this.M = new Magnetic(F, this.ac.map(i => this.C.doms[i]).map(d => ({ ...d })), e => { const r = regs[F.r[e]]; return r.nu || r.mu || null; }, this.C.geo.R);
  }
  /* Loss (W/m) of every piece of metal at these circuit currents and the temperatures held in this.T. */
  em(I, fresh = true) {
    const { doms, regs } = this.C, P = new Float64Array(doms.length); this.hy = new Float64Array(doms.length);
    this.dcs.forEach(i => { const d = doms[i]; const c = this.doc.circuits[d.cir], cur = this.on[d.cir] ? I[d.cir] / Math.max(1, c.np | 0) : 0; P[i] = cur * cur * d.R20 * (1 + d.al * (this.T[i] - 20)); });
    if (!this.ac.length) return P;
    this.mag(); const M = this.M; if (fresh || !this.R) { this.R = M.respond(this.f, this.ac.map(i => { const d = doms[i]; return this.sigma(d, i) * d.ks; })); this.emSolves++; }
    const G = this.groups.map(g => ({ k: g.k, I: g.z && this.on[g.c] ? [g.z[0] * I[g.c], g.z[1] * I[g.c]] : [0, 0] }));
    this.sols = M.circuit(this.R, G, this.cross); this.fields = this.sols.map(s => M.field(this.R, s));
    this.fields.forEach((q, s) => { const w = this.sols[s].weight; this.ac.forEach((i, k) => { const d = doms[i]; let p = q.loss[k] * d.ks; if (d.part === 'con' && d.ks !== d.kp) { const J2 = q.I[k][0] ** 2 + q.I[k][1] ** 2, R = d.R20 * (1 + d.al * (this.T[i] - 20)); if (J2 > 0) { const a = skin(this.f, R, d.ks); p = J2 * R * (a + (p / (J2 * R) - a) * (d.kp / d.ks) ** 2); } } P[i] += w * p; }); for (const [r, h] of q.hyst) { P[regs[r].dom] += w * h; this.hy[regs[r].dom] += w * h; } });
    this.armour(P); return P;
  }
  /* Steel armour round several cores loses most through the twist of its wires, which a flat section
     cannot show, so its loss is the standard's unless the reader asks for the field's own. */
  armour(P) {
    const { doms, P: C } = this.C; for (const k of C) {
      const i = k.dom.arm; if (i === null || k.c.cores < 3 || k.c.arm.loss === 'fem' || !(doms[i].R20 > 0) || !this.on[k.ci] || this.isDC[k.ci]) continue;
      const arm = k.L.outer.find(q => q.key === 'arm'); if (!(arm.metal.mu > 1)) continue; const w = TAU * this.f, Wc = k.dom.con.reduce((s, d) => s + P[d], 0), Ws = k.dom.sh.reduce((s, [d]) => s + P[d], 0), c0 = doms[k.dom.con[0]], R = c0.R20 * (1 + c0.al * (this.T[k.dom.con[0]] - 20)) * 1.05, kA = arm.wires ? Math.min(1.4, 1.2 + 0.0667 * Math.max(0, arm.wires.d - 2)) : 1, RA = doms[i].R20 * (1 + doms[i].al * (this.T[i] - 20)) * kA;
      const G = k.dom.sh.filter(([, n]) => n === 0).reduce((s, [d]) => s + 1 / (doms[d].R20 * (1 + doms[d].al * (this.T[d] - 20))), 0);
      P[i] = Math.max(P[i], armour3(k, arm, R, RA, w, this.f) * (G ? Math.max(0, 1 - R * G * (Wc ? Ws / Wc : 0)) : 1) * Wc);
    }
  }

  /* Conductivity of one element at the temperatures of the last pass. */
  kOf(e) {
    const r = this.C.regs[this.F.r[e]], s = this.doc.scene;
    if (r.soil && s.dry && this.Tf) { const f = this.Tf, q = 6 * e, T = this.F.T, v = (f[T[q]] + f[T[q + 1]] + f[T[q + 2]]) / 3, u = Math.max(0, Math.min(1, (v - s.tCrit + 0.5))), k = this.dryK ? this.dryK[e] : r.k; const want = 1 / (1 / r.k + u * (Math.max(s.rhoDry, 1 / r.k) - 1 / r.k)); return this.dryK ? k + 0.7 * (want - k) : want; }
    return r.k;
  }
  /* Films and duct air at the last temperatures. Returns whether anything here depends on them. */
  relax(first) {
    const { doc, amb, cav } = this.C, s = doc.scene; let live = false;
    for (const f of this.films) {
      const g = f.cav !== undefined && cav[f.cav].gas; if (g && g.De) { live = true; const T4 = g.U / (1 + 0.1 * (g.V + g.Y * (this.airT?.[f.cav] ?? 60)) * g.De); f.h = 2 / (T4 * Math.PI * (f.kind === 'round' ? f.De * g.n : g.Di)); continue; }
      if (f.kind === 'sheet') { live = true; f.h = sheetFilm(f, f.Ts ?? amb + 10, amb, s.wind); continue; } if (f.kind !== 'round') continue;
      if (f.cab !== null && this.C.P[f.cab].onTray !== null) { const t = this.films.find(q => q.kind === 'sheet' && q.tie === this.C.P[f.cab].onTray); if (t && t.Ts) f.rise += (f.rise ? 0.7 : 1) * ((t.Ts - amb) / 2 - f.rise); }   // half of it faces the sheet, whose heat swings with the current it allows
      live = true; const Ta = f.cav === undefined ? amb + f.rise : this.airT?.[f.cav] ?? amb + 15, Ts = f.Ts ?? Ta + 20;
      f.h = s.type === 'subsea' && f.cav === undefined ? waterFilm(f.De, s.water, Ts - Ta) : airFilm({ row: f.row, De: f.De, dT: Ts - Ta, wind: f.cav === undefined ? s.wind : 0, emis: s.emis, Ts, Ta });
    }
    return live || (s.dry && !this.C.air);
  }
  loads(P) {   // right-hand sides: one constant, one per circuit
    const { C, th } = this, { regs, doms } = C, b0 = th.zero(), bc = this.doc.circuits.map(() => th.zero());
    C.P.forEach((k, i) => { const w = this.Wd[i]; if (!(w.W > 0)) return; for (const [r, q] of k.regs) if (q.key === 'ins') { const g = regs[r], o = k.L.cores[g.core ?? 0], x = k.x + o.x / 1000, y = -k.d + o.y / 1000, A = w.W / (TAU * Math.log(w.b / w.a)); th.heat(b0, g.els, k.L.S ? w.W / g.area : (px, py) => A / ((px - x) ** 2 + (py - y) ** 2)); } });
    for (const [r, W] of C.heat) th.heat(b0, regs[r].els, W / regs[r].area);
    th.constant(b0);
    doms.forEach((d, i) => { if (P[i] > 0) th.heat(bc[this.owner[i]], d.els, P[i] / d.area); });
    return { b0, bc };
  }

  /* The steady state. I: starting currents; find[c]: whether circuit c's current is what is asked.
     over: the load is scaled by it (used for a fixed multiple). */
  steady(find, I, { say = () => {}, tol = this.doc.mesh.tol, max = this.doc.mesh.max } = {}) {
    const { C, th, F, doc } = this, { doms, P, amb } = C, nc = doc.circuits.length; I = I.map((v, c) => this.on[c] ? Math.max(find[c] ? 1 : 0, v) : 0);
    const set = I.map((v, c) => this.on[c] && !find[c]), any = set.some(Boolean); let last = null, live, k0 = true, note = '', was = null, jump = 1;
    for (let it = 1; ; it++) {
      live = this.relax(it === 1); say('solve', it, last);
      const loss = this.em(I, it === 1 || this.moved > 0.02);
      if (k0 || live) { const kk = e => this.kOf(e); if (doc.scene.dry) { const nk = new Float64Array(F.nt); for (const e of th.els) nk[e] = this.kOf(e); th.factor(e => nk[e]); this.dryK = nk; } else th.factor(kk); k0 = false; }
      const { b0, bc } = this.loads(loss), S0 = th.solve(b0, true), S = bc.map(b => th.solve(b, false));
      const x = this.scale(find, S0, S, I), nI = I.map((v, c) => find[c] && this.on[c] ? Math.max(1, v * Math.sqrt(x[c])) : v * Math.sqrt(x[c]));   // (1 A keeps a circuit that can carry nothing in the equations)
      const u = Float64Array.from(S0.u); S.forEach((s, c) => { if (x[c]) for (let i = 0; i < u.length; i++) u[i] += x[c] * s.u[i]; });
      const nT = doms.map(d => amb + th.meanEls(d.els, u, true)), dT = Math.max(...nT.map((v, i) => Math.abs(v - this.T[i]))), dI = Math.max(0, ...nI.map((v, c) => I[c] ? Math.abs(v / I[c] - 1) : 0));
      // A current that is given can heat its conductor for ever: more heat, more resistance, more heat
      if (any) for (const k of P) if (set[k.ci] && k.dom.con.some(d => nT[d] > TOP && nT[d] >= this.T[d])) throw Object.assign(new Error(`${doc.circuits[k.ci].name || 'A circuit'} cannot settle at ${Math.round(I[k.ci]).toLocaleString('en-US')} A: its conductor would pass ${TOP} °C.`), { plain: true, ids: [doc.circuits[k.ci].id] });
      for (const k of P) if (this.stuck.includes(k.ci) && k.dom.con.some(d => nT[d] > TOP)) throw Object.assign(new Error(`${doc.circuits[k.ci].name || 'A circuit'} passes ${TOP} °C before any current flows.`), { plain: true });
      // Close to that point each pass closes little of the gap: take the rest of it in one step
      const d = nT.map((v, i) => v - this.T[i]); let go = 1; if (any && was && jump === 1 && it > 2) { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { a += d[i] * was[i]; b += was[i] * was[i]; } const q = b ? a / b : 0; if (q > 0.2 && q < 1) go = Math.min(12, 1 / (1 - q)); } was = d; jump = go;
      const damp = go > 1 ? go : live && it > 6 ? 0.7 : 1; this.moved = dT * go; this.T = this.T.map((v, i) => v + damp * (nT[i] - v)); this.Tf = th.full(u, amb); this.u = u; this.loss = loss.map((v, i) => v * x[this.owner[i]]);
      this.airT = S0.air.map((v, j) => amb + v + S.reduce((s, q, c) => s + x[c] * q.air[j], 0));
      for (const f of this.films) if (f.kind === 'round' || f.kind === 'sheet') f.Ts = amb + th.meanEdges(f.edges, u, true);
      I = nI; this.passes = it; last = { I: Math.max(...I), dT };
      if ((dT < tol && dI < 1e-4) || it >= max) { if (it >= max) note = 'unsettled'; break; }
    }
    for (const c of this.stuck) I[c] = 0; this.I = I; this.note = note; return this;
  }
  /* x[c]: how the loss of each circuit has to be scaled. */
  scale(find, S0, S, I) {
    const { C, th } = this, { P, amb } = C, n = S.length, x = S.map((_, c) => this.on[c] ? 1 : 0), ask = find.map((f, c) => f && this.on[c] ? c : -1).filter(c => c >= 0); this.stuck = [];
    if (!ask.length) return x;
    const rows = ask.map(c => { const out = []; P.forEach((k, i) => { if (k.ci !== c) return; const lim = k.L.p.lim; for (const d of k.dom.con) { const els = C.doms[d].els; out.push({ i, kind: 'c', a: S.map(s => th.meanEls(els, s.u, false)), r: lim.c - amb - th.meanEls(els, S0.u, true) }); } if (lim.s) out.push({ i, kind: 's', a: S.map(s => th.meanEdges(this.surf[i], s.u, false)), r: lim.s - amb - th.meanEdges(this.surf[i], S0.u, true) }); }); return out; });
    this.limit = [];
    let open = ask.map((_, j) => j);
    for (let t = 0; t < 8; t++) {
      const pick = open.map(j => { const c = ask[j]; let best = null, m = -Infinity; for (const q of rows[j]) { const own = q.a[c], rest = q.r - S.reduce((s, _, d) => d === c ? s : s + q.a[d] * x[d], 0), v = rest <= 0 ? 1e9 - rest : own / rest; if (v > m) { m = v; best = q; } } return best; });
      if (!open.length) break;
      const A = open.map((_, r) => open.map(j => pick[r].a[ask[j]])), b = open.map((_, r) => pick[r].r - S.reduce((s, _, d) => ask.includes(d) ? s : s + pick[r].a[d] * x[d], 0)), z = rsolve(A, b);
      const neg = open.filter((_, r) => !(z[r] > 1e-9)); open.forEach((j, r) => { this.limit[ask[j]] = { i: pick[r].i, kind: pick[r].kind }; });
      if (neg.length) { for (const j of neg) { x[ask[j]] = 1e-12; this.stuck.push(ask[j]); } open = open.filter(j => !neg.includes(j)); continue; }
      const d = Math.max(...open.map((j, r) => Math.abs(z[r] - x[ask[j]]) / z[r])); open.forEach((j, r) => { x[ask[j]] = z[r]; }); if (d < 1e-7) break;
    }
    return x;
  }

  /* Numbers by cable, by circuit, by component. */
  report() {
    const { C, doc, th, F } = this, { doms, P, amb } = C, loss = this.em(this.I, false), f0 = this.fields?.[0], at = new Map(this.ac.map((d, i) => [d, i])), mag = z => Math.hypot(...z);
    const cables = P.map((k, i) => {
      const con = k.dom.con.map((d, n) => { const j = at.get(d); return { T: this.T[d], W: loss[d], I: j !== undefined ? mag(f0.I[j]) : this.on[k.ci] ? this.I[k.ci] / Math.max(1, doc.circuits[k.ci].np | 0) : 0, Rdc: doms[d].R20 * (1 + doms[d].al * (this.T[d] - 20)) }; });
      const sh = k.dom.sh.map(([d, core]) => { const j = at.get(d); return { core, part: doms[d].part, T: this.T[d], W: loss[d], I: j !== undefined ? mag(f0.I[j]) : 0, E: j !== undefined ? mag(f0.E[j]) * 1000 : 0 }; }), arm = k.dom.arm !== null ? { T: this.T[k.dom.arm], W: loss[k.dom.arm], hyst: this.hy[k.dom.arm] || 0, I: at.has(k.dom.arm) ? mag(f0.I[at.get(k.dom.arm)]) : 0 } : null;
      const Wc = con.reduce((s, q) => s + q.W, 0), Ws = sh.reduce((s, q) => s + q.W, 0), Wa = arm ? arm.W : 0, Wd = this.Wd[i].W * k.c.cores, Rac = con[0].I > 0 ? con[0].W / con[0].I ** 2 : null;
      return { id: k.id, name: cableName(doc, k), ci: k.ci, on: this.on[k.ci], x: k.x, d: k.d, De: k.De, ph: k.ph, duct: k.duct, Tc: Math.max(...con.map(q => q.T)), Ts: sh.length ? Math.max(...sh.map(q => q.T)) : null, Tj: amb + th.meanEdges(this.surf[i], this.u, true), con, sh, arm, Wc, Ws, Wa, Wd, W: Wc + Ws + Wa + Wd, Rac, Rdc: con[0].Rdc, l1: Wc ? Ws / Wc : 0, l2: Wc ? Wa / Wc : 0, I: con[0].I, C: this.Wd[i].C, E: this.Wd[i].E, lim: k.L.p.lim };
    });
    const circuits = doc.circuits.map((c, ci) => { const ks = cables.filter(k => k.ci === ci), cab = doc.cables.find(q => q.id === c.cable), I = this.I[ci]; if (!ks.length) return null; const hot = ks.reduce((a, b) => b.Tc > a.Tc ? b : a); return { id: c.id, name: c.name || 'Circuit ' + (ci + 1), on: this.on[ci], I, S: cab.sys === 'dc' ? I * cab.U * (cab.cores > 1 ? 2 : c.poles) / 1000 : I * cab.U * (cab.cores === 2 ? 1 : Math.sqrt(3)) / 1000, dc: cab.sys === 'dc', Tc: hot.Tc, hot: hot.id, hotName: hot.name, W: ks.reduce((s, k) => s + k.W, 0), limit: this.limit?.[ci] || null, stuck: !!this.stuck?.includes(ci) }; });
    const parts = doms.map((d, i) => [d, i]).filter(([d]) => d.obj !== 'cable').map(([d, i]) => ({ id: d.id, name: d.name, W: loss[i], T: this.T[i], I: at.has(i) ? mag(f0.I[at.get(i)]) : 0 }));
    // heat balance: what leaves through every boundary against what is generated
    const gen = cables.reduce((s, k) => s + k.W, 0) + parts.reduce((s, p) => s + p.W, 0) + C.heat.reduce((s, q) => s + q[1], 0);
    return { cables, circuits, parts, gen, air: this.airT.map((T, j) => ({ name: C.cav[j].name, id: C.cav[j].id, T })) };
  }
  /* |J| rms at element corners, A/m2. */
  J() {
    const { F, C } = this, out = new Float32Array(F.nt * 3), f = this.fields?.[0];
    this.dcs.forEach(i => { const d = C.doms[i], j = this.on[d.cir] ? this.I[d.cir] / Math.max(1, this.doc.circuits[d.cir].np | 0) / d.area : 0; for (const e of d.els) out.fill(j, 3 * e, 3 * e + 3); });
    if (f) this.ac.forEach((i, k) => { const d = C.doms[i]; if (d.str) { const j = Math.hypot(...f.I[k]) / d.area; for (const e of d.els) out.fill(j, 3 * e, 3 * e + 3); return; } const s = this.R.sig[k], [er, ej] = f.E[k]; for (const e of d.els) for (let v = 0; v < 3; v++) { const n = F.T[6 * e + v]; out[3 * e + v] = s * Math.hypot(er + this.R.w * f.aj[n], ej - this.R.w * f.ar[n]); } });
    return out;
  }
  /* The steady field of the direct currents, as a second magnetic problem at 0 Hz. */
  dcField() {
    if (!this.dcs.length || !this.I.some((v, c) => v && this.isDC[c])) return null; const { doms, regs } = this.C, F = this.F;
    const M = new Magnetic(F, this.dcs.map(i => ({ ...doms[i] })), e => { const r = regs[F.r[e]]; return r.mu || (r.nu ? 1 / r.nu.tt[0] : null); }, this.C.geo.R), R = M.respond(0, this.dcs.map(i => this.sigma(doms[i], i)));
    const s = M.circuit(R, this.dgroups.map(g => ({ k: g.k, I: this.on[g.c] ? [g.z[0] * this.I[g.c], 0] : [0, 0] }))), q = M.field(R, s[0]); return { a: q.ar, B: M.B(q.ar) };
  }
}
