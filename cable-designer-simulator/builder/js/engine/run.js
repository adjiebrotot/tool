/* One run, from a document to everything the page shows. Used by the worker and by the audit. */

import { Section, circuitI } from './rating.js';
import { electric } from './electric.js';
import { daily, emergency, shortCircuit } from './studies.js';
import { crossings } from './crossing.js';
import { iec } from './iec60287.js';
import { METHODS } from './seabed.js';
import { fillDoc } from './build.js';
import { supportOf, sheet, MOUNTS, MATS } from './support.js';
import { optimiseAll } from './optimise.js';

/* Optimised cables are picked first, and the study is then run on the picks. Where one has no cable that passes there is no study: { kind, opt, none }. */
export function run(doc0, say = () => {}) {
  const t0 = performance.now(), O = (doc0.cables || []).some(c => c.opt) ? optimiseAll(doc0, { say }) : null;
  if (O && O.picks.some(p => !p.pick)) return { kind: doc0.study?.kind || 'amp', opt: O.picks, none: true, ms: performance.now() - t0 }; if (O) doc0 = O.doc;
  const doc = fillDoc(doc0), kind = doc.study.kind, S = new Section(doc, say), find = doc.circuits.map(c => c.load.mode === 'amp' && kind !== 'cur');
  // a first guess at the current from the standard makes the first pass a good one
  let std = null, sea = null; try { std = iec(doc, { find }); } catch { std = null; }
  if (doc.scene.type === 'subsea') sea = METHODS.map(([by, name]) => { let q = null; try { q = by === 'iec' ? std : iec(doc, { find, by }); } catch { q = null; } return { by, name, ...(q || { ok: false }) }; });
  const near = std?.ok ? std : sea && sea.find(q => q.ok), I0 = doc.circuits.map((c, i) => find[i] ? (near && near.circuits[i].I > 1 ? near.circuits[i].I : 500) : circuitI(doc, c));
  S.steady(find, I0, { say }); say('fields'); const rep = S.report(), out = { kind, rep, std, sea, note: S.note, passes: S.passes, nodes: S.F.n, tris: S.F.nt, minAngle: S.F.minAngle, find, ...(O?.picks.length ? { opt: O.picks } : {}) };
  if (doc.scene.type === 'air') out.support = supportOf(S);
  const el = electric(S); out.el = el.cables; out.cross = crossings(S, rep, find);
  if (kind === 'day') { say('day'); out.day = daily(S, find); out.dayStd = null; }
  if (kind === 'emer') { say('emer'); out.emer = emergency(S, { lf0: +doc.study.lf0, over: +doc.study.over, hours: +doc.study.hours, find: doc.study.find }); }
  if (kind === 'sup' && doc.scene.type === 'air') out.sup = supports(S, find, say);
  if (kind === 'sc') out.sc = S.C.P.map(k => ({ id: k.id, ...shortCircuit(k.c, k.L, { tsc: +doc.study.tsc, ti: doc.study.ti, tf: doc.study.tf, ts: doc.study.ts }) }));
  const F = S.F, f0 = S.fields?.[0], dc = S.dcField(), T = Float32Array.from(S.Tf);
  // closed air has one temperature: give it to the nodes inside
  const { regs } = S.C; for (const r of regs) if (r.cav !== undefined) for (const e of r.els) for (let i = 0; i < 6; i++) { const n = F.T[6 * e + i]; if (Number.isNaN(T[n])) T[n] = S.airT[r.cav]; }
  const B = f0 ? S.M.B(f0.ar, f0.aj) : new Float32Array(F.nt * 3); if (dc) for (let i = 0; i < B.length; i++) B[i] = Math.hypot(B[i], dc.B[i]);
  out.mesh = { X: Float32Array.from(F.X), T: F.T, r: F.r, np: F.np, n: F.n, nt: F.nt, geo: { cx: S.C.geo.cx, cy: S.C.geo.cy, R: S.C.geo.R }, regs: regs.map(r => ({ name: r.name, obj: r.obj || null, id: r.id ?? null, cab: r.cab ?? null, part: r.part, core: r.core ?? null, th: r.th, cav: r.cav ?? null, fluid: !!r.fluid, soil: !!r.soil })) };
  out.f = { T, B, J: S.J(), E: el.E, V: el.V, ar: f0 ? Float32Array.from(f0.ar) : null, aj: f0 ? Float32Array.from(f0.aj) : null, ad: dc ? Float32Array.from(dc.a) : null };
  out.amb = S.C.amb; out.ms = performance.now() - t0; out.places = S.C.P.map(k => ({ id: k.id, x: k.x, d: k.d })); return out;
}
/* The same layout on every support in every metal: [{ mount, mat, now, I, Tc, W, T, shut }], I and Tc by circuit.
   Only metal beside the cables and a sheet under them reach the cables, so the rest share one solution. */
function supports(S0, find, say) {
  const { mount, sup } = S0.doc.scene, kin = (m, q) => q !== 'grp' && (m === 'free' || sheet(m)) ? m + q : m === 'wall' || m === 'tray' ? m : 'open', all = MOUNTS.flatMap(m => m === 'wall' ? [[m, null]] : MATS.map(q => [m, q])), sets = new Map(); for (const [m, q] of all) { const k = kin(m, q ?? 'grp'); if (!sets.has(k)) sets.set(k, []); sets.get(k).push([m, q]); }
  const out = new Map(), own = kin(mount, sup.mat); let n = 0;
  for (const [k, list] of sets) {
    say('sup', ++n, sets.size); const at = ([m, q], doc) => ({ ...doc, scene: { ...doc.scene, mount: m, sup: { ...doc.scene.sup, mat: q ?? 'grp' } } }); let S = S0, bad = null; if (k !== own) try { S = new Section(at(list[0], S0.doc)); S.steady(find, S0.I.slice()); } catch (e) { bad = e.message; }
    const rep = bad ? null : S.report(); for (const c of list) { const u = bad ? null : supportOf(S, c[0], { ...sup, span: c[0] === mount ? sup.span : null, mat: c[1] ?? 'grp' }); out.set(c.join(), { mount: c[0], mat: c[1], now: c[0] === mount && (c[1] === null || c[1] === sup.mat), I: rep ? rep.circuits.map(z => z ? z.I : 0) : null, Tc: rep ? rep.circuits.map(z => z ? z.Tc : 0) : null, W: u ? u.W : null, T: u ? u.T : null, shut: !!u?.shut }); }
  }
  return all.map(c => out.get(c.join()));
}
export function buffers(o) { const l = new Set(), go = v => { if (!v || typeof v !== 'object') return; if (ArrayBuffer.isView(v)) { l.add(v.buffer); return; } for (const k in v) go(v[k]); }; go(o.mesh); go(o.f); if (o.day) go(o.day.harm); return [...l]; }
