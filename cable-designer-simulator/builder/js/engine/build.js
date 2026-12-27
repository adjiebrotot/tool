/* From the document the reader edits to what is solved: where every cable lies, the geometry to mesh,
   a table of regions, the pieces of metal, and what stops a run.

   In the document x runs across and d is the depth (m, down from the ground or seabed; negative is
   above it, which is how heights in open air are kept). */

import { shortCircuit } from './studies.js';
import { layers, samples, layerR20, fillCable } from './cable.js';
import { circle, cutCircle, areaFix, inPoly } from './mesh.js';
import { DUCT, FILL, METAL, SOIL_CV, CONDUCTOR, hole } from './materials.js';
import { airRow } from './thermal.js';
import { wireNu } from './magnetic.js';
import { metal as supMetal } from './support.js';

const TAU = 2 * Math.PI, S3 = Math.sqrt(3);

export const SCENE = {
  type: 'buried', f: 50, tAir: 25, tSoil: 20, rho: 1, cv: SOIL_CV, layers: [], dry: false, tCrit: 50, rhoDry: 2.5, surf: 'iso', hSurf: 15,
  solar: 0, wind: 0, absorb: 0.4, emis: 0.9, mount: 'free',
  tun: { shape: 'circ', w: 3, h: 3, wall: 0.2, rho: 1, d: 10, x: 0, tin: 20, v: 0, L: 500 },
  tSea: 10, rhoSea: 0.7, cvSea: 3.0, water: 0.1,
  /* What stands under the cables in open air (support.js). mat: 'grp' is glass fibre or wood, which no field sees.
     t: its sheet, h: the side of a ladder or tray, p: from rung to rung, arm: the leg of an angle, all mm. span:
     from support to support, m. */
  sup: { mat: 'grp', t: 2, h: 100, p: 300, arm: 75, span: null, mu: 200 }
};
export const fillScene = s => ({ ...SCENE, ...(s || {}), tun: { ...SCENE.tun, ...(s?.tun || {}) }, sup: { ...SCENE.sup, ...(s?.sup || {}) }, layers: (s?.layers || []).map(q => ({ ...q })) });
export const PART = {
  duct: { di: 150, do: 160, mat: 'pvc', rho: null, fill: 'air', rhoFill: null, rest: 'bottom', mu: 200 },
  bank: { rows: 2, cols: 3, px: 0.25, py: 0.25, w: 0.9, h: 0.65, rho: 1, cv: 2, di: 150, do: 160, mat: 'pvc', fill: 'air', rest: 'bottom' },
  fill: { w: 1, h: 0.6, rho: 0.8, cv: 2, dry: false, pts: null },
  trough: { w: 0.6, h: 0.3, wall: 0.06, cover: 0.06, rhoW: 1, fill: 'air', rho: 1.2 },
  heat: { dia: 300, mode: 'T', T: 90, W: 50, ins: 0, rhoIns: 25 },
  ecc: { mat: 'cu', area: 240, bond: 'open', circuit: null },
  plate: { shape: 'plate', w: 1, t: 5, h: 0.1, ang: 0, mat: 'steel', mu: 200, rho: null }
};
export const CIRCUIT = { form: 'flat', s: 250, x: 0, d: 1, np: 1, gs: 500, poles: 2, order: 'ABC', load: { mode: 'amp', I: 500, S: 100 }, lf: 0.8, curve: null, bond: 'single', minor: [1, 1, 1], share: 'equal', on: true, pos: null };
export function fillDoc(d) {
  const o = { v: 1, name: d?.name || '', cables: (d?.cables || []).map(fillCable), circuits: (d?.circuits || []).map(c => ({ ...CIRCUIT, ...c, load: { ...CIRCUIT.load, ...(c.load || {}) }, minor: [...(c.minor || [1, 1, 1])], pos: c.pos ? c.pos.map(p => ({ ...p })) : null })), parts: (d?.parts || []).map(p => ({ ...(PART[p.type] || {}), ...p })), scene: fillScene(d?.scene), crossings: (d?.crossings || []).map(c => ({ ang: 90, d: 0.5, kind: 'heat', W: 50, n: 1, s: 0.25, z: 0, ...c })), study: { kind: 'amp', ...STUDY, ...(d?.study || {}) }, mesh: { ...MESH, ...(d?.mesh || {}) } };
  return o;
}
export const STUDY = { days: 5, step: 30, lf0: 0.8, over: 1.3, hours: 6, find: 'time', tsc: 1, ti: null, tf: null, ts: null };
export const MESH = { q: 'medium', N: 48, g: 0.22, refine: 0, size: 1, tol: 0.01, max: 30 };
export const MESHQ = { coarse: { N: 32, g: 0.3 }, medium: { N: 48, g: 0.22 }, fine: { N: 72, g: 0.16 } };

/* Where the cables of a circuit lie: [{ x, d, g: parallel group, ph: 0|1|2 }], before any duct moves them. */
export function formation(c, cab, De) {
  const D = De / 1000, s = Math.max(c.s / 1000, 0), multi = cab.cores > 1, dc = cab.sys === 'dc', n = multi ? 1 : dc ? c.poles : 3, np = Math.max(1, c.np | 0), out = [], ph = [...(c.order || 'ABC')].map(q => 'ABC'.indexOf(q));
  if (c.pos && c.form === 'custom') return c.pos.slice(0, n * np).map((p, i) => ({ x: p.x, d: p.d, g: Math.floor(i / n), ph: multi ? null : dc ? i % n : p.ph ?? ph[i % n] }));
  const form = c.form === 'custom' ? 'flat' : c.form;
  for (let g = 0; g < np; g++) {
    const gx = c.x + (g - (np - 1) / 2) * c.gs / 1000;
    if (n === 1) { out.push({ x: gx, d: c.d, g, ph: multi ? null : 0 }); continue; }
    for (let i = 0; i < n; i++) {
      const u = i - (n - 1) / 2; let p;
      if (form === 'flat') p = [u * Math.max(s, D), 0]; else if (form === 'touch') p = [u * D * 1.0005, 0]; else if (form === 'vert') p = [0, u * Math.max(s, D)];
      else { const a = form === 'tres' ? Math.max(s, D) : D * 1.0005; p = n === 2 ? [u * a, 0] : [[-a / 2, a / (2 * S3)], [0, -a / S3], [a / 2, a / (2 * S3)]][i]; }
      out.push({ x: gx + p[0], d: c.d + p[1], g, ph: dc ? i : ph[i] });
    }
  }
  return out;
}

const banks = p => { const o = []; for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.cols; c++) o.push({ id: p.id + '.' + (r * p.cols + c + 1), type: 'duct', parent: p.id, name: `${p.name || 'Duct bank'} ${r * p.cols + c + 1}`, x: p.x + (c - (p.cols - 1) / 2) * p.px, d: p.d + (r - (p.rows - 1) / 2) * p.py, di: p.di, do: p.do, mat: p.mat, rho: p.rhoD ?? null, fill: p.fill, rhoFill: p.rhoFill ?? null, rest: p.rest, mu: p.mu ?? 200 }); return o; };
/* A corrugated sheath is one layer to the reader, and three rings to the solver: the space under the waves,
   the metal at its mean diameter, and what fills the waves from outside. */
export const WAVE = 6;   // K.m/W of the space under the waves, as CIGRE TB 880 takes it
export const rings = l => l.flatMap((q, i) => { if (!q.cor) return [q]; const a = q.r0 + q.cor / 2, b = a + q.t, up = l[i + 1]; return [{ key: 'wave', name: 'Space under the corrugations', r0: q.r0, r1: a, rho: WAVE, cv: 1 }, { ...q, r0: a, r1: b, cor: 0 }, { key: 'wave', name: up?.name || q.name, r0: b, r1: q.r1, rho: up?.rho || WAVE, cv: up?.cv || 1 }]; });
export const ducts = doc => doc.parts.flatMap(p => p.type === 'duct' ? [p] : p.type === 'bank' ? banks(p) : []);

/* Every cable where it really lies, with a duct pulling its contents to its floor or its centre.
   Returns [{ id, ci: circuit index, n: index in it, c: design, L: layers, x, d, De (m), ph, duct }]. */
export function place(doc, cache = new Map()) {
  const out = [];
  doc.circuits.forEach((c, ci) => {
    const cab = doc.cables.find(q => q.id === c.cable); if (!cab) return;
    let L = cache.get(cab); if (!L) cache.set(cab, L = layers(cab));
    formation(c, cab, L.De).forEach((p, n) => out.push({ id: c.id + '.' + (n + 1), ci, n, c: cab, L, x: p.x, d: p.d, x0: p.x, d0: p.d, De: L.De / 1000, ph: p.ph, g: p.g, duct: null }));
  });
  for (const q of ducts(doc)) {
    const R = q.di / 2000, inn = out.filter(k => k.duct === null && Math.hypot(k.x - q.x, k.d - q.d) < R); if (!inn.length) continue;
    inn.forEach(k => { k.duct = q.id; }); q.n = inn.length;
    if (q.rest === 'free') continue;
    const mx = inn.reduce((s, k) => s + k.x, 0) / inn.length, md = inn.reduce((s, k) => s + k.d, 0) / inn.length; inn.forEach(k => { k.x += q.x - mx; k.d += q.d - md; });
    if (q.rest === 'bottom') {
      const gap = Math.min(0.0005, R * 0.01), room = t => Math.min(...inn.map(k => R - Math.hypot(k.x - q.x, k.d + t - q.d) - k.De / 2)); let lo = 0, hi = 2 * R;
      if (room(0) > gap) { for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (room(m) > gap) lo = m; else hi = m; } inn.forEach(k => { k.d += lo; }); }
    }
  }
  return out;
}
/* How something round of radius r (m) at depth d stands in the seabed: 'in', 'part' or 'out'. What is
   flush with it to a thousandth of its radius touches it and no more. */
export const FLUSH = 0.999;
export const laid = (d, r) => d >= r * FLUSH ? 'in' : d <= -r * FLUSH ? 'out' : 'part';
export const phaseName = k => k.ph === null ? '' : k.c.sys === 'dc' ? (k.ph === 0 ? '+' : '−') : 'ABC'[k.ph];
export function cableName(doc, k) { const c = doc.circuits[k.ci], one = doc.circuits.length && place1(c, k); return (c.name || 'Circuit ' + (k.ci + 1)) + (one ? '' : ' ' + phaseName(k) + (c.np > 1 ? k.g + 1 : '')); }
const place1 = (c, k) => k.ph === null && (c.np || 1) === 1;

/* Outlines used both to mesh and to look for overlaps. y up, metres. */
export function rect(x, d, w, h) { return [[x - w / 2, -d - h / 2], [x + w / 2, -d - h / 2], [x + w / 2, -d + h / 2], [x - w / 2, -d + h / 2]]; }
export function partPolys(p) {
  if (p.type === 'fill') return [{ pts: p.pts ? p.pts.map(q => [q[0], -q[1]]) : rect(p.x, p.d, p.w, p.h), role: 'fill' }];
  if (p.type === 'bank') return [{ pts: rect(p.x, p.d, p.w, p.h), role: 'fill' }];
  if (p.type === 'trough') { const t = p.wall, H = p.h + p.cover + t; return [{ pts: rect(p.x, p.d + (t - p.cover) / 2, p.w + 2 * t, H), role: 'wall' }, { pts: rect(p.x, p.d, p.w, p.h), role: 'in' }]; }
  if (p.type === 'plate' && p.shape !== 'plate') {
    const t = p.t / 1000, W = p.w / 2, H = p.h, y = -p.d, o = p.shape === 'box' ? [[-W, -H / 2], [W, -H / 2], [W, H / 2], [-W, H / 2]] : [[-W, -H / 2], [W, -H / 2], [W, H / 2], [W - t, H / 2], [W - t, -H / 2 + t], [-W + t, -H / 2 + t], [-W + t, H / 2], [-W, H / 2]];
    const at = q => q.map(([a, b]) => [p.x + a, y + b]); return p.shape === 'box' ? [{ pts: at(o), role: 'metal' }, { pts: at([[-W + t, -H / 2 + t], [W - t, -H / 2 + t], [W - t, H / 2 - t], [-W + t, H / 2 - t]]), role: 'hole' }] : [{ pts: at(o), role: 'metal' }];
  }
  return [];
}
export function tunnelPolys(t) {
  const ring = (w, h) => t.shape === 'rect' ? rect(t.x, t.d, w, h) : Array.from({ length: 48 }, (_, i) => { const a = TAU * (i + 0.5) / 48, f = areaFix(48); return [t.x + w / 2 * f * Math.cos(a), -t.d + w / 2 * f * Math.sin(a)]; });
  const h = t.shape === 'rect' ? t.h : t.w; return [{ pts: ring(t.w + 2 * t.wall, h + 2 * t.wall), role: 'wall' }, { pts: ring(t.w, h), role: 'in' }];
}
export const eccD = p => 2 * Math.sqrt(p.area / 0.87 / Math.PI);

/* What stops a run (e) or deserves a word (w): [{ sev, ids, msg }]. */
export function check(doc, P = place(doc)) {
  const out = [], s = doc.scene, e = (msg, ...ids) => out.push({ sev: 'e', msg, ids }), w = (msg, ...ids) => out.push({ sev: 'w', msg, ids }), nm = k => cableName(doc, k), D = ducts(doc);
  if (!P.length) { e('Lay at least one cable.'); return out; }
  const on = P.filter(k => doc.circuits[k.ci].on), ground = s.type !== 'air';
  if (!on.length) e('Every circuit is out of service.');
  for (const k of P) {
    if (k.c.con.shape === 'hollow' && k.c.con.di >= k.c.con.d) e(`The duct inside the conductor of ${k.c.name} is as wide as the conductor.`, k.c.id);
    else if (['con', 'ins'].some(n => !k.L.core.some(q => q.key === n)) || k.L.core.some(q => !(q.r1 > q.r0)) || !(k.De > 0)) e(`${k.c.name} has a layer with no thickness.`, k.c.id);
    else { const { shape, area, d, di } = k.c.con; if (shape !== 'sector' && area > Math.PI / 4 * (d * d - (shape === 'hollow' ? di * di : 0)) * 1.002) w(`${k.c.name}: ${+area.toFixed(0)} mm² of metal does not fit in a ${+d.toFixed(1)} mm conductor.`, k.c.id); }
    if (doc.circuits[k.ci].load.mode !== 'amp' && !(doc.circuits[k.ci].load.mode === 'cur' ? doc.circuits[k.ci].load.I >= 0 : doc.circuits[k.ci].load.S >= 0)) e(`${doc.circuits[k.ci].name || 'A circuit'} has no load.`, doc.circuits[k.ci].id);
  }
  const O = [...P.filter(k => !k.duct).map(k => ({ n: nm(k), id: k.id, x: k.x, y: -k.d, r: k.De / 2 })), ...D.map(q => ({ n: q.name || 'Duct', id: q.parent || q.id, x: q.x, y: -q.d, r: q.do / 2000 })), ...doc.parts.filter(q => q.type === 'heat').map(q => ({ n: q.name || 'Heat source', id: q.id, x: q.x, y: -q.d, r: q.dia / 2000 + q.ins / 1000 })), ...doc.parts.filter(q => q.type === 'ecc').map(q => ({ n: q.name || 'Earth conductor', id: q.id, x: q.x, y: -q.d, r: eccD(q) / 2000 }))];
  for (let i = 0; i < O.length; i++) for (let j = i + 1; j < O.length; j++) if (Math.hypot(O[i].x - O[j].x, O[i].y - O[j].y) < (O[i].r + O[j].r) * 0.9985 - 1e-5) e(`${O[i].n} and ${O[j].n} overlap.`, O[i].id, O[j].id);
  for (const q of D) {
    if (!(q.do > q.di)) e(`${q.name || 'A duct'} needs a larger outer diameter.`, q.parent || q.id);
    const k = P.filter(z => z.duct === q.id), R = q.di / 2000;
    if (k.some(z => Math.hypot(z.x - q.x, z.d - q.d) + z.De / 2 > R + 1e-6)) e(`${nm(k[0])} does not fit in ${q.name || 'its duct'}.`, k[0].id, q.parent || q.id);
    for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) if (Math.hypot(k[i].x - k[j].x, k[i].d - k[j].d) < (k[i].De + k[j].De) / 2 * 0.9985) e(`${nm(k[i])} and ${nm(k[j])} overlap.`, k[i].id, k[j].id);
  }
  // edges of trenches, troughs, tunnels and plates may not cut through round things
  const polys = [...doc.parts.flatMap(p => partPolys(p).map(q => ({ ...q, n: p.name || { fill: 'Backfill', bank: 'Duct bank', trough: 'Trough', plate: 'Plate' }[p.type], id: p.id }))), ...(s.type === 'tunnel' ? tunnelPolys(s.tun).map(q => ({ ...q, n: 'the tunnel wall', id: 'scene' })) : [])];
  for (const p of doc.parts) if (p.type === 'plate' && p.shape === 'plate') { const c = Math.cos(p.ang * Math.PI / 180) * p.w / 2, q = -Math.sin(p.ang * Math.PI / 180) * p.w / 2; polys.push({ line: [[p.x - c, -p.d - q], [p.x + c, -p.d + q]], half: p.t / 2000, n: p.name || 'Plate', id: p.id }); }
  const sd = (x, y, a, b) => { const ux = b[0] - a[0], uy = b[1] - a[1], L = ux * ux + uy * uy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / L)) : 0; return Math.hypot(x - a[0] - t * ux, y - a[1] - t * uy); };
  for (const o of O) {
    for (const q of polys) { const E = q.line ? [q.line] : q.pts.map((a, i) => [a, q.pts[(i + 1) % q.pts.length]]); if (E.some(([a, b]) => sd(o.x, o.y, a, b) < o.r + (q.half || 0) - 1e-6)) { e(`${o.n} crosses the edge of ${q.n}.`, o.id, q.id); break; } }
    if (ground && s.type !== 'subsea' && Math.abs(o.y) < o.r - 1e-6) e(`${o.n} breaks the ground surface.`, o.id);
    else if (ground && o.y - o.r > 1e-6 && s.type !== 'subsea') w(`${o.n} is above ground, so it is rated in open air.`, o.id);
    if (s.type !== 'air') for (const q of s.layers) if (Math.abs(o.y + q.d) < o.r) e(`${o.n} sits on the boundary between two soil layers.`, o.id);
  }
  const metal = polys.filter(q => q.line || doc.parts.find(p => p.id === q.id)?.type === 'plate'), sides = q => q.line ? [q.line] : q.pts.map((a, i) => [a, q.pts[(i + 1) % q.pts.length]]), hit = ([a, b], [c, d]) => { const z = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return z(a, b, c) * z(a, b, d) < 0 && z(c, d, a) * z(c, d, b) < 0 || [[a, [c, d]], [b, [c, d]], [c, [a, b]], [d, [a, b]]].some(([p, [u, v]]) => sd(p[0], p[1], u, v) < 0.004); };
  for (let i = 0; i < metal.length; i++) for (let j = i + 1; j < metal.length; j++) if (metal[i].id !== metal[j].id && sides(metal[i]).some(a => sides(metal[j]).some(b => hit(a, b))) && !out.some(f => f.ids[0] === metal[i].id && f.ids[1] === metal[j].id)) e(`${metal[i].n} and ${metal[j].n} touch. Leave a gap or make them one.`, metal[i].id, metal[j].id);
  if (s.type === 'tunnel') { const [, q] = tunnelPolys(s.tun); for (const k of P) if (!k.duct && !inPoly(q.pts, k.x, -k.d)) w(`${nm(k)} is outside the tunnel.`, k.id); }
  if (ground) for (const p of doc.parts) for (const q of partPolys(p)) if (q.role !== 'hole' && q.pts.some(v => v[1] > 1e-6)) e(`${p.name || 'A component'} rises above the ground.`, p.id);
  if (s.type === 'air') { const { shut } = supMetal(doc, P); if (shut) w(shut === 'free' ? 'The ladder has no room for its rails, so their loss is left out.' : 'The tray has no room round the cables, so its loss is left out.', 'scene'); }
  if (P.length > 40) w('More than 40 cables. This will take a while.');
  if (doc.study?.kind === 'sc') for (const k of new Map(on.map(k => [k.c.id, k])).values()) { const t = doc.study, q = shortCircuit(k.c, k.L, { tsc: +t.tsc, ti: t.ti, tf: t.tf, ts: t.ts }); if (!(q.con.ad > 0)) e(`${k.c.name}: its conductor has to end the fault hotter than it starts.`, 'study'); else if (q.sh && !(q.sh.ad > 0)) e(`${k.c.name}: its sheath starts the fault hotter than it may end it.`, 'study'); }
  return out.filter((f, i) => out.findIndex(g => g.msg === f.msg) === i);
}

/* Everything the solver needs. */
export function compile(doc) {
  const s = doc.scene, P = place(doc), q = MESHQ[doc.mesh.q] || { N: doc.mesh.N, g: doc.mesh.g }, N = Math.max(16, Math.round(q.N / 4) * 4), regs = [], doms = [], stacks = [], polys = [], strips = [], segs = [], D = ducts(doc);
  const air = s.type === 'air', sea = s.type === 'subsea', amb = air ? s.tAir : sea ? s.tSea : s.tSoil, rho0 = sea ? s.rhoSea : s.rho, cv0 = (sea ? s.cvSea : s.cv) * 1e6;
  const reg = o => { regs.push({ th: true, k: 1, cv: 2e6, ...o }); return regs.length - 1; };
  const dom = o => { doms.push({ str: false, ks: 1, kp: 1, els: [], ...o }); return doms.length - 1; };
  const NOTH = { th: false, k: 0 };
  const rAir = reg({ ...NOTH, part: 'air', name: sea ? 'Water' : 'Air', fluid: true });
  // soil, in layers
  const Ls = air ? [] : [...s.layers].filter(l => l.d > 0).sort((a, b) => a.d - b.d); let top = 0;
  const soils = Ls.map(l => { const r = reg({ part: 'soil', name: 'Soil layer', k: 1 / l.rho, cv: cv0, soil: true }); const o = { r, d: l.d }; top = l.d; return o; });
  const rSoil = reg({ part: 'soil', name: sea ? 'Seabed' : 'Soil', k: 1 / rho0, cv: cv0, soil: true });
  const bg = air ? () => rAir : (x, y) => { if (y > 0) return rAir; for (const l of soils) if (-y < l.d) return l.r; return rSoil; };

  // a ring of samples; in the seabed's way, with a node where the seabed meets it
  const flush = (d, r) => sea && Math.abs(d) < r && laid(d, r) !== 'part' ? Math.sign(d) * r : d;
  const ring = (x, d, n, r, a = r * 0.9997) => { d = flush(d, r); const q = sea && laid(d, r) === 'part' ? cutCircle(x, -d, n, d, a) : circle(x, -d, n); q.rd = true; q.fix ??= areaFix(n); return q; };
  for (const k of P) if (!k.duct) k.d = flush(k.d, k.De / 2);
  // one cable as a stack of rings, with its cores inside it
  const cableStack = (k, ki) => {
    const { L, c } = k, x = k.x, y = -k.d, cir = doc.circuits[k.ci], dc = c.sys === 'dc', many = c.cores > 1, Nc = many ? Math.max(24, Math.round(N * 0.75 / 4) * 4) : N, fc = areaFix(Nc);
    k.dom = { con: [], sh: [], arm: null }; k.regs = [];
    // ks holds the hole of a hollow conductor, which the mesh has too: it may not count twice
    const h = c.con.shape === 'hollow' ? hole(c.con.d, c.con.di) : 1, sf = Math.min(1, L.p.ks / h), pull = { ks: sf, kp: sf * L.p.kp / L.p.ks, sk: L.p.ks };
    const region = (q, core, cx, cy) => {
      const o = { obj: 'cable', cab: ki, core, part: q.key, name: q.name, cv: (q.cv || 2) * 1e6, k: q.rho ? 1 / q.rho : 1 }, c0 = [cx, cy];
      if (q.metal) {
        const con = q.key === 'con', R20 = con ? L.p.r20 / 1000 * 1 : layerR20(q), al = q.metal.a, fillf = con ? 1 : Math.min(1, q.cover ?? (q.wires ? q.A / (Math.PI * (q.r1 ** 2 - q.r0 ** 2)) : 1));
        if (con) o.k = q.metal.k;
        else if (q.wires || q.key === 'arm') { const p = Math.min(0.97, fillf), kf = 0.25; o.k = [p * q.metal.k + (1 - p) * kf, 1 / (p / q.metal.k + (1 - p) / kf), c0]; }
        else o.k = q.metal.k;
        const d = dom({ obj: 'cable', cab: ki, cir: k.ci, core, part: q.key, name: q.name, R20, al, str: !con && !!q.str, ...(con ? pull : {}), th: q.r1 - q.r0 });
        o.dom = d; if (con) k.dom.con.push(d); else if (q.key === 'arm') k.dom.arm = d; else k.dom.sh.push([d, core]);
        if (q.metal.mu > 1) { if (q.wires) o.nu = { ...wireNu(q.metal.mu, q.ang, Math.min(0.985, fillf)), c: c0 }; else { const a = q.ang * Math.PI / 180, z = [Math.cos(a) / q.metal.mu, Math.sin(a) / q.metal.mu]; o.nu = { rr: z, tt: z, c: c0 }; } }
      }
      const r = reg(o); k.regs.push([r, q]); return r;
    };
    const subl = (q, n) => { const w = q.r1 - q.r0; if (q.key === 'con') return 4; const p = TAU * q.r1 / n * 1.6; return Math.max(q.key === 'ins' ? (dc ? 6 : 3) : 1, Math.min(8, Math.round(w / p))); };
    const build = (list, n, ff, smp, core, cx, cy, outerTop) => {   // outside in
      const L2 = rings(list).reverse(), st = { s: smp, r: [], reg: [], m: [], round: smp.rd, inner: 'solid' };
      L2.forEach((q, i) => { const g = smp.rd ? (i === 0 && outerTop ? 0.9997 : ff) : 1; let r = q.r1 / 1000 * g; if (i) r = Math.min(r, st.r[i - 1] - 0.6 * (L2[i - 1].r1 - L2[i - 1].r0) / 1000); st.r.push(r); st.reg.push(region(q, core, cx, cy)); st.m.push(subl(q, n)); });   // a foil keeps its thickness where the outer ring is drawn in
      return st;
    };
    const coreAt = (i, outerTop) => {
      const o = L.cores[i], cx = x + o.x / 1000, cy = y + o.y / 1000, S = L.S ? L.S.map(v => [v[0] / 1000, v[1] / 1000]) : [[0, 0]], smp = L.S ? samples(S, L.ro / 1000, Nc, o.rot, cx, cy) : circle(cx, cy, Nc); smp.rd = !L.S;
      const st = build(L.core, Nc, outerTop ? areaFix(N) : fc, smp, i, cx, cy, true); if (L.core[0].key === 'duct') st.m[st.r.length - 2] = 4; return st;
    };
    if (!many) {
      const smp = ring(x, k.d, N, k.De / 2), st = build([...L.core, ...L.outer], N, smp.fix, smp, 0, x, y, true); if (L.core[0].key === 'duct') st.m[st.r.length - 2] = 4; return st;
    }
    const smp = ring(x, k.d, N, k.De / 2), st = build(L.outer, N, smp.fix, smp, null, x, y, true); st.inner = 'free'; st.kids = L.cores.map((_, i) => coreAt(i, false)); return st;
  };

  const cav = [], inDuct = new Map(D.map(q => [q.id, []])), cs = P.map((k, i) => { const st = cableStack(k, i); if (k.duct) inDuct.get(k.duct).push([k, st]); else stacks.push(st); return st; });
  for (const q of D) {
    const M = DUCT[q.mat] || DUCT.pvc, F = FILL[q.fill] || FILL.air, kids = inDuct.get(q.id), smp = ring(q.x, q.d, N, q.do / 2000), met = M.metal && METAL[M.metal];
    const wall = reg({ obj: 'duct', id: q.id, part: 'wall', name: q.name || 'Duct', k: 1 / (q.rho ?? M.rho), cv: 1.7e6 });
    if (met) { const mu = M.metal === 'steel' ? q.mu || 200 : 1; regs[wall].k = met.k; if (mu > 1) regs[wall].mu = mu; regs[wall].dom = dom({ obj: 'duct', id: q.id, part: 'wall', name: q.name || 'Duct', rho: met.rho, al: met.a, mu }); }
    const inn = { part: 'fill', obj: 'duct', id: q.id, name: 'Inside ' + (q.name || 'a duct') }; let fr;
    // air: one temperature, with the resistance of IEC 60287-2-1 shared between the cable's surface and the duct's
    if (q.fill === 'air') { const n = kids.length; fr = reg({ ...inn, ...NOTH, part: 'cav', cav: cav.length }); cav.push({ id: q.id, name: inn.name, Cav: 0, L: 1, rise: 0, gas: { U: M.U, V: M.V, Y: M.Y, Di: q.di / 1000, n, De: n ? kids[0][0].L.De * [1, 1, 1.65, 2.15, 2.5][Math.min(4, n)] : 0 } }); }
    else fr = reg({ ...inn, cv: F.cv * 1e6, k: 1 / (q.rhoFill ?? F.rho) });
    const d = met && met.mu > 1 ? 0.8 * Math.sqrt(2 * met.rho / (TAU * s.f * 4e-7 * Math.PI * (q.mu || 200))) : Infinity;
    stacks.push({ s: smp, round: true, r: [q.do / 2000 * 0.9997, q.di / 2000 * smp.fix], reg: [wall, fr], m: [Math.max(1, Math.min(10, Math.ceil((q.do - q.di) / 2000 / d)))], inner: 'free', kids: kids.map(z => z[1]) });
  }
  const held = [], heat = [];
  const sup = supMetal(doc, P); P.forEach(k => { k.onTray = null; });
  for (const p of [...doc.parts, ...sup.parts]) {
    if (p.type === 'heat') {
      const r = p.dia / 2000, n = Math.max(24, Math.round(N * 0.75 / 4) * 4), smp = ring(p.x, p.d, n, r + p.ins / 1000), ff = smp.fix;
      const core = reg({ obj: 'heat', id: p.id, part: 'core', name: p.name || 'Heat source', k: 50, cv: 3e6 }), st = { s: smp, round: true, r: [], reg: [], m: [], inner: 'solid' };
      if (p.ins > 0) { st.r.push((r + p.ins / 1000) * 0.9997); st.reg.push(reg({ obj: 'heat', id: p.id, part: 'ins', name: 'Pipe insulation', k: 1 / p.rhoIns, cv: 1e5 })); st.m.push(Math.max(2, Math.min(6, Math.round(p.ins / 1000 / (TAU * r / n * 1.6))))); }
      st.r.push(r * (p.ins > 0 ? ff : 0.9997)); st.reg.push(core); stacks.push(st); if (p.mode === 'T') held.push([core, p.T]); else heat.push([core, p.W]);
    } else if (p.type === 'ecc') {
      const M = CONDUCTOR[p.mat] || CONDUCTOR.cu, dd = eccD(p), n = 24, smp = ring(p.x, p.d, n, dd / 2000, dd / 2000);
      const d = dom({ obj: 'ecc', id: p.id, part: 'ecc', name: p.name || 'Earth conductor', R20: M.rho / (p.area * 1e-6) * 1.03, al: M.a, bond: p.bond, circuit: p.circuit });
      stacks.push({ s: smp, round: true, r: [dd / 2000], reg: [reg({ obj: 'ecc', id: p.id, part: 'ecc', name: p.name || 'Earth conductor', k: M.k, cv: M.cv * 1e6, dom: d })], m: [], inner: 'solid' });
    } else if (p.type === 'fill' || p.type === 'bank') polys.push({ pts: partPolys(p)[0].pts, reg: reg({ obj: p.type, id: p.id, part: 'fill', name: p.name || (p.type === 'bank' ? 'Duct bank' : 'Backfill'), k: 1 / p.rho, cv: p.cv * 1e6, soil: p.type === 'fill' && p.dry }) });
    else if (p.type === 'plate') {
      const M = METAL[p.mat] || METAL.steel, mu = p.mat === 'steel' ? p.mu : 1, del = Math.sqrt(2 * (p.rho ?? M.rho) / (TAU * s.f * 4e-7 * Math.PI * mu)), nm = p.name || 'Plate', obj = p.id === 'sup' ? 'sup' : 'plate', o = { obj, id: p.id, tie: p.tie, part: 'metal', name: nm, k: M.k, cv: M.cv * 1e6, mu: mu > 1 ? mu : undefined };
      const d = dom({ obj, id: p.id, tie: p.tie, w: p.w, part: 'metal', name: nm, rho: p.rho ?? M.rho, al: M.a, mu }), r = reg({ ...o, dom: d });
      if (p.shape === 'plate') strips.push({ x: p.x, y: -p.d, w: p.w, t: p.t / 1000, a: -p.ang * Math.PI / 180, reg: r, m: Math.max(2, Math.min(12, Math.ceil(p.t / 1000 / (0.9 * del)))), h: Math.max(p.t / 1000 * 1.5, p.w / 90) });
      else { const near = obj === 'sup' ? 1.6 : 1, h = Math.max(p.t / 1000 / 3, Math.min(p.t / 1000 * near, 0.8 * del * near)), pp = partPolys(p); polys.push({ pts: pp[0].pts, reg: r, h }); if (pp[1]) polys.push({ pts: pp[1].pts, reg: -1, hole: p, h }); }
    }
  }
  // closed air spaces
  for (const p of doc.parts) if (p.type === 'trough') {
    const [a, b] = partPolys(p); polys.push({ pts: a.pts, reg: reg({ obj: 'trough', id: p.id, part: 'wall', name: p.name || 'Trough', k: 1 / p.rhoW, cv: 2e6 }) });
    if (p.fill === 'air') { polys.push({ pts: b.pts, reg: reg({ ...NOTH, part: 'cav', name: 'Air in ' + (p.name || 'the trough'), cav: cav.length }) }); cav.push({ id: p.id, name: p.name || 'Trough', pts: b.pts, Cav: 0, L: 1, rise: 0 }); }
    else polys.push({ pts: b.pts, reg: reg({ obj: 'trough', id: p.id, part: 'fill', name: 'Fill of ' + (p.name || 'the trough'), k: 1 / p.rho, cv: 1.8e6 }) });
  }
  if (s.type === 'tunnel') {
    const t = s.tun, [a, b] = tunnelPolys(t); polys.unshift({ pts: a.pts, reg: reg({ obj: 'tunnel', part: 'wall', name: 'Tunnel lining', k: 1 / t.rho, cv: 2e6 }) }, { pts: b.pts, reg: reg({ ...NOTH, part: 'cav', name: 'Tunnel air', cav: cav.length }) });
    const A = t.shape === 'rect' ? t.w * t.h : Math.PI * t.w ** 2 / 4; cav.push({ id: 'scene', name: 'Tunnel', pts: b.pts, Cav: 1200 * t.v * A, L: t.L, rise: t.tin - amb, tin: t.tin, v: t.v, A });
  }
  for (const p of polys) if (p.hole) { const c = p.pts.reduce((a, v) => [a[0] + v[0] / 4, a[1] + v[1] / 4], [0, 0]); let z = bg(...c); for (const o of polys) if (o !== p && !o.hole && o.reg >= 0 && regs[o.reg].obj !== 'plate' && inPoly(o.pts, ...c)) z = o.reg; p.reg = z; }

  // how much of the world is solved
  const pts = [...P.map(k => [k.x, -k.d, k.De / 2]), ...D.map(k => [k.x, -k.d, k.do / 2000]), ...doc.parts.filter(p => p.type !== 'duct' && p.x !== undefined).map(p => [p.x, -p.d, Math.max(p.w || 0, p.h || 0, (p.dia || 0) / 1000) / 2]), ...(s.type === 'tunnel' ? [[s.tun.x, -s.tun.d, s.tun.w / 2]] : [])];
  const cx = (Math.min(...pts.map(p => p[0] - p[2])) + Math.max(...pts.map(p => p[0] + p[2]))) / 2, cy = air ? (Math.min(...pts.map(p => p[1])) + Math.max(...pts.map(p => p[1]))) / 2 : 0;
  const ext = Math.max(...pts.map(p => Math.hypot(p[0] - cx, p[1] - cy) + p[2])), lay = Ls.length ? 3 * Ls[Ls.length - 1].d : 0, R = Math.max(air ? 4 : 12, 10 * ext, lay) * (doc.mesh.size || 1);
  if (!air) { segs.push([cx - R, 0, cx + R, 0]); for (const l of Ls) if (l.d < R * 0.9) { const h = Math.sqrt(R * R - l.d * l.d); segs.push([cx - h, -l.d, cx + h, -l.d]); } }
  // the row of the IEC table each cable takes in the air it shares
  const spaces = new Map(); P.forEach((k, i) => { if (k.duct) return; const y = -k.d, c = cav.findIndex(q => q.pts && inPoly(q.pts, k.x, y)); k.cav = c; k.part = sea && laid(k.d, k.De / 2) === 'part'; k.open = c >= 0 || air || y > 0; if (k.open) { if (!spaces.has(c)) spaces.set(c, []); spaces.get(c).push(i); } });
  for (const [, l] of spaces) { const g = l.map(i => ({ x: P[i].x, y: -P[i].d, De: P[i].De })); l.forEach((i, j) => { P[i].row = airRow(g, j, air && s.mount); }); }
  // a cable over a tray with no openings has the sheet under it
  if (air && s.mount === 'tray') for (const k of P) if (!k.duct) k.onTray = sup.parts.find(p => Math.abs(k.x - p.x) < p.w / 2 && -k.d > -p.d - p.h / 2 && -k.d < -p.d + p.h / 2 + 1)?.tie ?? null;
  return { doc, P, D, sup, regs, doms, cav, amb, sea, air, held, heat, geo: { cx, cy, R, stacks, polys, strips, segs, bg }, opt: { g: q.g, refine: doc.mesh.refine | 0 }, rAir };
}
