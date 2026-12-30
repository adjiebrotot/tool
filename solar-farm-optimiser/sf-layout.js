/* Solar Farm Site Optimiser: a design on its real ground.
 *
 *   land()      the usable ground for a mounting (engine step 1)
 *   place()     tables and stations for a design, round what the reader locked (step 5)
 *   figure()    heights, soil, circuits, energy and money of what is placed (steps 6 to 8)
 *   optimise()  the search, the best few on the real ground, and the final rank (step 4 to 8)
 *
 * job is plain data from the page: { land, D, C, M, L, S, P, E, K, goal parts }, see DEFAULTS.
 * ctx keeps what is slow to make between runs: { Y, h, memo, grounds }. Metres are on the
 * site's plane, x east and y north. */
import * as F from './sf-core.js';
import * as R from './sf-rows.js';
import * as A from '../farm-kit/land.js';
import { heightAt, slopeAt } from '../farm-kit/heights.js';
import * as G from '../farm-kit/earthworks.js';
import * as W from '../farm-kit/cable.js';
import * as B from '../farm-kit/battery.js';
import { cash, rates } from '../farm-kit/money.js';

export const KIT = { stationMW: 5, padL: 28, padW: 16, stringKW: 250, gridL: 60, gridW: 40, circuitMW: 30, kv: 33, cables: W.CABLES.map(c => ({ ...c })), feeder: 300 };
export const DEFAULTS = () => ({
  land: { rings: [], grid: null, keep: [], found: [], clears: {}, clear: 15, steep: { track: 0.15, ew: 0.15, fixed: 0.25 } },
  D: { goal: { kind: 'set', mw: 100, count: 'ac', limit: 0 }, panels: structuredClone(F.PANELS), inverters: structuredClone(F.INVERTERS), panel: 'one', inv: 'central', mount: 'track',
    battery: { mode: 'none', place: 'best', mw: 25, h: 4 }, eff: { inv: 0.87, grid: 0.85 }, price: { day: 60, eve: 60, from: 17, to: 21 }, albedo: 0.2, table: { L: 41, W: 2.38, kW: 21, rows: 1 }, coverLo: 16, coverHi: 70, cover: 0, ratio: 0, tilt: 0, limit: 60, slopes: false },
  C: structuredClone(F.COSTS), M: { life: 30, rate: 0.07, fade: 0.007, first: 2028, runMW: 17000, rent: 0, swapYear: 15, swapShare: 0, close: 0, lines: [] },
  L: { ...F.LOSSES, inside: F.INSIDE.map(r => [...r]) }, S: { ...R.SOIL }, P: { ...R.POSTS }, E: { dig: false, rule: 'cost', leave: 0.1 }, K: structuredClone(KIT), battery: { ...B.BATTERY },
  roads: { ...F.ROWS }, parts: [], gone: [], works: [], spread: null
});
const DEG = F.D2R, TABLES = new Set(['track', 'fixed', 'ew', 'block']);
const nameOf = i => 'ST' + String(i).padStart(2, '0');
export const isTable = k => TABLES.has(k), isStation = k => k === 'station' || k === 'transformer';

/* ── Sizes on the ground ── */
export const across = (D, mount, tilt) => { const t = F.tableOf(D, mount), c = Math.cos((tilt || 0) * DEG); return mount === 'track' ? t.W : mount === 'fixed' ? t.W * t.rows * c : 2 * t.W * c + 0.1; };
export const pitchOf = (D, mount, cover) => F.glassW(D, mount) / (cover / 100), coverOf = (D, mount, pitch) => 100 * F.glassW(D, mount) / pitch;
export const batterySize = mwh => [13, Math.max(5, +(0.5 * mwh).toFixed(1))], yardSize = mwh => { const a = Math.max(400, 15 * mwh), w = Math.sqrt(a * 1.5); return [Math.round(w), Math.round(a / w)]; };
/* A part's outline: w across (east-west before it is turned) and l along north. */
export function sizeOf(p, job) {
  const { D, K } = job;
  if (p.kind === 'fixed') return [D.table.L, across(D, 'fixed', p.tilt || 20)];
  if (isTable(p.kind) && p.kind !== 'block') return [across(D, p.kind, p.tilt || 10), D.table.L];
  if (p.kind === 'block') { const m = p.mount || 'track', t = p.pitch || 8.5, n = p.rows || 10, s = p.per || 2, w = (n - 1) * t + across(D, m, 20), l = s * D.table.L + (s - 1) * job.roads.gap; return m === 'fixed' ? [l, w] : [w, l]; }
  if (isStation(p.kind)) return [p.padW || K.padW, p.padL || K.padL];
  if (p.kind === 'string') return [1, 0.8]; if (p.kind === 'battery') { const [l, w] = batterySize(p.mwh || 10); return [w, l]; }
  if (p.kind === 'yard') return yardSize(p.mwh || 100); if (p.kind === 'grid') return [p.w || K.gridL, p.l || K.gridW]; if (p.kind === 'switching') return [p.w || 20, p.l || 12]; if (p.kind === 'weather') return [p.w || 10, p.l || 10];
  return [0, 0];
}
export const outlineOf = (p, job, more = 0) => { if (p.kind === 'road') return G.outline({ line: p.line, width: (p.width || 5) + 2 * more }); const [w, l] = sizeOf(p, job); return A.rect(p.x, p.y, w + 2 * more, l + 2 * more, p.turn || 0); };
/* The tables a hand part stands for. */
export function tablesOf(p, job) {
  if (p.kind !== 'block') return [{ x: p.x, y: p.y, turn: p.turn || 0, mount: p.kind, panel: p.panel, tilt: p.tilt, id: p.id }];
  const m = p.mount || 'track', t = p.pitch || 8.5, n = p.rows || 10, s = p.per || 2, L = job.D.table.L + job.roads.gap, c = Math.cos((p.turn || 0) * DEG), q = Math.sin((p.turn || 0) * DEG), out = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) { let u = (i - (n - 1) / 2) * t, v = (j - (s - 1) / 2) * L; if (m === 'fixed') [u, v] = [v, u]; out.push({ x: p.x + u * c + v * q, y: p.y - u * q + v * c, turn: p.turn || 0, mount: m, panel: p.panel, tilt: p.tilt, id: p.id }); }
  return out;
}

/* ── 1. The usable ground ── */
export function land(ctx, job, mount) {
  const { land: l, E } = job, steep = l.steep[mount], key = JSON.stringify([l.rings, l.keep, l.found && l.found.map(f => [f.id, f.on]), l.found && l.found.length, l.clears, l.clear, steep, E.dig, ctx.h && ctx.h.source, ctx.h && ctx.h.stamp]), kept = ctx.grounds || (ctx.grounds = new Map());
  if (kept.has(key)) return kept.get(key);
  const o = { rings: l.rings, clear: l.clear, keep: l.keep.map(k => ({ ...k, r: Array.isArray(k.r[0][0]) ? k.r : [k.r] })), found: l.found, clears: l.clears }, slope = ctx.h ? (x, y) => slopeAt(ctx.h, x, y) : null;
  const g = A.ground({ ...o, slope, steep }); A.sums(g);
  // With cut and fill, steeper ground may be shaped until it holds a table (E7).
  g.wide = g; if (E.dig && slope && g.ha[A.WHY.steep] > 0) { g.wide = A.ground({ ...o, slope, steep: steep * 1.6 }); A.sums(g.wide); }
  if (kept.size > 5) kept.delete(kept.keys().next().value); kept.set(key, g); return g;
}
function carve(g, rings) { // the ground less what the reader locked on it
  if (!rings.length) return g; const c = { ...g, free: g.free.slice() }, slack = g.cell * 0.71; for (const r of rings) { A.fill(c, [r], i => { c.free[i] = 0; }); A.stroke(c, r, true, slack, i => { c.free[i] = 0; }); } A.sums(c); return c;
}
const keepClear = p => isStation(p.kind) || ['battery', 'yard', 'grid', 'switching', 'weather', 'road'].includes(p.kind);
const baseParts = job => job.parts.filter(p => p.base);
const stationCount = (job, pac) => Math.max(1, Math.ceil(pac / job.K.stationMW - 1e-6));
/* How many tables of a mounting fit at a spacing, less the places the stations take. */
export function room(ctx, job, mount, pitch, tilt) {
  const g = land(ctx, job, mount).wide, base = baseParts(job), key = [mount, pitch.toFixed(3), tilt || 0, base.length, JSON.stringify(base)].join(), kept = g.kept || (g.kept = new Map()); if (kept.has(key)) return kept.get(key);
  const cut = base.length ? (g.cut && g.cut.k === JSON.stringify(base) ? g.cut.g : (g.cut = { k: JSON.stringify(base), g: carve(g, base.filter(p => p.kind !== 'fence' && p.kind !== 'cable').map(p => outlineOf(p, job, 1))) }).g) : g;
  const fixed = mount === 'fixed', r = A.rows(cut, { L: job.D.table.L, A: across(job.D, mount, tilt || (fixed ? 25 : 10)), pitch, alongX: fixed }, job.roads, 3), out = Math.floor(r.count * 0.993); kept.set(key, out); return out;
}

/* ── 5. Tables and stations ──
   pick: { mount, panel, inv, tilt, cover, pac, pdc, battery: { mw, mwh, place } | null }. */
export function place(ctx, job, pick) {
  const { D, K, land: l } = job, m = pick.mount, fixed = m === 'fixed', L = D.table.L, acr = across(D, m, pick.tilt), pitch = pick.pitch || pitchOf(D, m, pick.cover), kW = F.tableKW(D, m, pick.panel), base = baseParts(job), G0 = land(ctx, job, m), wide = G0.wide;
  const rings = base.filter(p => p.kind !== 'fence' && p.kind !== 'cable').map(p => outlineOf(p, job, 1)); if (l.grid) rings.push(outlineOf({ kind: 'grid', ...l.grid }, job, 2));
  const g = carve(wide, rings), rw = A.rows(g, { L, A: acr, pitch, alongX: fixed }, job.roads, job.tries || 6); let list = rw.list();
  const south = l.lat == null ? !(ctx.Y && !ctx.Y.south) : l.lat < 0, h = ctx.h, P = job.P, np = P.n, mid = (np - 1) / 2;
  const have = base.filter(p => isTable(p.kind)).reduce((s, p) => s + tablesOf(p, job).length, 0), mine = base.filter(p => isStation(p.kind)), nS = Math.max(0, stationCount(job, pick.pac) - mine.length);
  // The same number of tables for every station, so all are loaded alike.
  const all = Math.round(pick.pdc * 1000 / kW), even = nS + mine.length, want = Math.max(0, (even > 1 && all > 6 * even ? even * Math.ceil(all / even - 0.02) : all) - have), bat = pick.battery, beside = bat && bat.place !== 'grid';
  const cell = beside ? batterySize(bat.mwh / Math.max(1, nS + mine.length)) : null, padW = K.padW + (cell ? cell[1] + 3 : 0), padL = K.padL, slots = Math.max(1, Math.ceil((padW + 2 - (pitch - acr)) / pitch));
  // Every place gets a price: ground a table can't stand on, distance to the grid point, and
  // places with nobody beside them, which cost cable and roads.
  const at = l.grid || { x: list.reduce((s, t) => s + t.x, 0) / (list.length || 1), y: list.reduce((s, t) => s + t.y, 0) / (list.length || 1) }, seen = new Set(list.map(t => t.k * 8192 + t.s));
  for (const t of list) {
    let v = 0.12 * (Math.abs(t.x - at.x) + Math.abs(t.y - at.y)); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!seen.has((t.k + a) * 8192 + t.s + b)) v += 40;
    if (h) { let sz = 0, sy = 0, sq = 0; const z = []; for (let q = 0; q < np; q++) { const y = (q - mid) * P.gap, e = heightAt(h, fixed ? t.x + y : t.x, fixed ? t.y : t.y + y); z.push(e); sz += e; sy += y * e; sq += y * y; } const a = sy / sq; let lo = 0, hi = 0; z.forEach((e, q) => { const r = e - sz / np - a * (q - mid) * P.gap; lo = Math.min(lo, r); hi = Math.max(hi, r); }); t.bad = hi - lo > P.hi - P.lo - 0.05 || Math.abs(a) > P.climb; if (t.bad) v += job.E.dig ? 4000 : 1e6; }
    if (wide !== G0) { const i = Math.floor((t.x - G0.x0) / G0.cell), j = Math.floor((t.y - G0.y0) / G0.cell); if (G0.why[j * G0.W + i] === A.WHY.steep) v += 3000; }
    t.v = v;
  }
  const holds = list.length; if (!job.E.dig) list = list.filter(t => t.v < 1e6);
  const need = want + nS * slots; if (list.length > need) { list.sort((a, b) => a.v - b.v); list.length = need; }
  // Stations: groups of equal size, each at the pair of places nearest its middle whose pad is
  // all on clear ground. A group with none of its own takes the nearest elsewhere.
  const stations = mine.map(p => ({ id: p.id, x: p.x, y: p.y, turn: p.turn || 0, mw: p.mw || K.stationMW, padL: p.padL || K.padL, padW: p.padW || K.padW, level: p.level, name: p.name, hand: true, kind: p.kind }));
  if (nS && list.length) {
    const n = Math.min(nS + mine.length, list.length), each = Array.from({ length: n }, (_, i) => Math.floor((i + 1) * list.length / n) - Math.floor(i * list.length / n)), sh = W.share(list, each, [...mine.map(p => ({ x: p.x, y: p.y })), ...Array(Math.max(0, n - mine.length)).fill(null)]), gone = new Set();
    const by = new Map(); list.forEach((t, i) => by.set(t.k * 8192 + t.s, i));
    const fits = (x, y) => fixed ? A.clear(g, x - padL / 2, y - padW / 2, x + padL / 2, y + padW / 2) : A.clear(g, x - padW / 2, y - padL / 2, x + padW / 2, y + padL / 2), pads = [];
    const free = (x, y) => fits(x, y) && !pads.some(p => Math.abs(p.x - x) < (fixed ? padL : padW) + 1 && Math.abs(p.y - y) < (fixed ? padW : padL) + 1);
    for (let q = mine.length; q < n; q++) {
      let best = null; for (const own of [true, false]) { if (!best) for (let i = 0; i < list.length; i++) if ((sh.own[i] === q || !own) && !gone.has(i)) {
        const t = list[i], run = [i]; for (let w = 1; w < slots; w++) { const j = by.get((t.k + w) * 8192 + t.s); if (j == null || gone.has(j)) break; run.push(j); }
        const e = list[run[run.length - 1]], x = (t.x + e.x) / 2, y = (t.y + e.y) / 2, d = Math.abs(x - sh.cx[q]) + Math.abs(y - sh.cy[q]) + (slots - run.length) * 400 + ((fixed ? e.y - t.y : e.x - t.x) > (slots - 1) * pitch + 1 ? 30 : 0); if ((!best || d < best.d) && free(x, y)) best = { d, x, y, run };
      } }
      if (!best) continue; pads.push(best); const [hx, hy] = fixed ? [(padL + L) / 2, (padW + acr) / 2] : [(padW + acr) / 2, (padL + L) / 2]; list.forEach((t, i) => { if (Math.abs(t.x - best.x) < hx && Math.abs(t.y - best.y) < hy && !gone.has(i) && !best.run.includes(i)) best.run.push(i); }); best.run.forEach(i => gone.add(i));
      // A battery stands beside its station on the same strip.
      const off = cell ? (cell[1] + 3) / 2 : 0, s = { id: '', x: best.x - (fixed ? 0 : off), y: best.y - (fixed ? off : 0), turn: fixed ? 90 : 0, mw: K.stationMW, padL, padW: K.padW, kind: pick.inv === 'string' ? 'transformer' : 'station', slots: best.run.map(i => [list[i].k, list[i].s]) }; stations.push(s);
    }
    list = list.filter((_, i) => !gone.has(i));
  }
  if (list.length > want) { list.sort((a, b) => a.v - b.v); list.length = want; }
  list.sort((a, b) => a.s - b.s || a.k - b.k);
  stations.sort((a, b) => Math.round((b.y - a.y) / 200) || a.x - b.x).forEach((s, i) => { if (!s.name) s.name = nameOf(i + 1); if (!s.id) s.id = s.name; });
  const first = list[0] || { x: 0, y: 0, k: 0, s: 0 };
  return { pick: { ...pick, pitch }, tables: list.map(t => ({ x: t.x, y: t.y, k: t.k, s: t.s })), stations, holds, south, first: { x: first.x, y: first.y, k: first.k, s: first.s }, short: list.length + have < Math.round(pick.pdc * 1000 / kW), count: rw.count };
}

/* The parts the reader added after the layout was placed, and the places they emptied. */
export function overlay(placed, job) {
  const late = job.parts.filter(p => !p.base), base = baseParts(job); let tables = placed.tables, stations = placed.stations;
  if (job.gone.length) { const near = (t, q) => Math.abs(t.x - q[0]) < 1.2 && Math.abs(t.y - q[1]) < 1.2, on = new Map(); for (const q of job.gone) { const k = Math.round(q[0] / 8) * 1e5 + Math.round(q[1] / 8); on.set(k, [...(on.get(k) || []), q]); } const hit = t => { const a = Math.round(t.x / 8), b = Math.round(t.y / 8); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = on.get((a + i) * 1e5 + b + j); if (l && l.some(q => near(t, q))) return true; } return false; }; tables = tables.filter(t => !hit(t)); stations = stations.filter(s => s.hand || !hit(s)); }
  // Tables give way to a part dropped on them, unless the reader told them to stay.
  const push = late.filter(p => p.push !== false && p.kind !== 'cable' && p.kind !== 'fence' && p.kind !== 'string'); if (push.length) { const fx = placed.pick.mount === 'fixed', D = job.D, a = across(D, placed.pick.mount, placed.pick.tilt), w = fx ? D.table.L : a, l = fx ? a : D.table.L; for (const p of push) { const r = outlineOf(p, job, isTable(p.kind) ? 0.3 : 1), b = A.box([r]); tables = tables.filter(t => t.x + w / 2 < b[0] || t.x - w / 2 > b[2] || t.y + l / 2 < b[1] || t.y - l / 2 > b[3] || !A.overlap(r, A.rect(t.x, t.y, w, l))); } }
  const hand = [...base, ...late].filter(p => isTable(p.kind)).flatMap(p => tablesOf(p, job)), added = late.filter(p => isStation(p.kind)).map(p => ({ id: p.id, x: p.x, y: p.y, turn: p.turn || 0, mw: p.mw || job.K.stationMW, padL: p.padL || job.K.padL, padW: p.padW || job.K.padW, level: p.level, name: p.name, hand: true, kind: p.kind }));
  const used = new Set([...stations, ...added].map(s => s.name)); let no = 0; added.forEach(s => { if (!s.name) { while (used.has(nameOf(++no))); s.name = nameOf(no); used.add(s.name); } });
  return { ...placed, tables: [...tables, ...hand], stations: [...stations, ...added] };
}

/* ── Energy of one technology at a spacing ── */
const slopesKey = (job, pick) => [pick.mount, pick.panel, pick.inv, pick.tilt || 0, pick.pitch.toFixed(3), job.D.limit, job.D.albedo, JSON.stringify(job.L), JSON.stringify(job.D.panels[pick.panel]), JSON.stringify(job.D.inverters[pick.inv]), JSON.stringify(job.D.table)].join('|');
function light(ctx, job, pick) {
  const k = 'light|' + slopesKey(job, pick), memo = ctx.memo; if (memo.has(k)) return memo.get(k);
  const { D, L } = job, rows = F.tableOf(D, pick.mount).rows, inv = D.inverters[pick.inv], pw = pick.pitch / (D.table.W * rows), g = F.geometry({ mount: pick.mount, pw, limit: (D.limit || 60) * DEG, tilt: (pick.tilt || 0) * DEG, rows, W: D.table.W * rows });
  const o = { panel: D.panels[pick.panel], albedo: D.albedo, b0: L.reflect, skyGlass: L.skyGlass, rows, keep: F.keepBefore(L, inv) }, y = F.lightYear(ctx.Y, g, o), out = { g, o, y }; memo.set(k, out); return out;
}
function curves(ctx, job, pick, ratio, slopes) {
  const r = +ratio.toFixed(2), k = 'curve|' + slopesKey(job, pick) + r + slopes, memo = ctx.memo; if (memo.has(k)) return memo.get(k);
  const l = light(ctx, job, pick), c = F.slopeCurves(ctx.Y, l.g, { ...l.o, slopes }, job.D.inverters[pick.inv].eff, r); memo.set(k, c); return c;
}

/* ── 6 to 8. Everything a placed layout comes to ── */
export async function figure(ctx, job, placed, o = {}) {
  const { D, C, M, L, S, P, E, K, land: l } = job, pick = placed.pick, tick = o.tick || (async () => {}), h = ctx.h, m = pick.mount, fixed = m === 'fixed', pitch = pick.pitch, kW0 = F.tableKW(D, m, pick.panel), np = P.n, mid = (np - 1) / 2;
  const T = placed.tables, n = T.length, inv = D.inverters[pick.inv], k = rates(M);
  const kw = Float64Array.from(T, t => t.mount ? F.tableKW(D, t.mount, t.panel || pick.panel) : kW0), pdc = kw.reduce((a, b) => a + b, 0) / 1000;
  const handBat = job.parts.filter(p => (p.kind === 'battery' || p.kind === 'yard')), sumB = handBat.reduce((a, p) => ({ mw: a.mw + (+p.mw || 0), mwh: a.mwh + (+p.mwh || 0) }), { mw: 0, mwh: 0 });
  const pb = pick.battery, bat = pb || sumB.mw ? { mw: (pb ? pb.mw : 0) + sumB.mw, mwh: (pb ? pb.mwh : 0) + sumB.mwh, place: (pb && pb.place === 'grid') || (!pb && handBat.every(p => p.kind === 'yard')) ? 'grid' : 'inv' } : null;
  // The stations' own rating caps the farm too.
  const stations = placed.stations.map(s => ({ ...s })), rated = stations.reduce((a, s) => a + s.mw, 0), pac = Math.min(pick.pac, rated || pick.pac), ratio = pac > 0 ? pdc / pac : 1, res = { pick, pdc, pac, ratio, n, stations };
  const cover = coverOf(D, m, pitch), kindOf = t => t.mount ? [t.mount, t.panel || pick.panel, t.tilt || pick.tilt || (t.mount === 'ew' ? 10 : 25), t.turn || 0].join() : '', odd = i => !!T[i].mount && (T[i].mount !== m || !!T[i].turn || (T[i].panel && T[i].panel !== pick.panel) || (m !== 'track' && T[i].tilt && T[i].tilt !== pick.tilt));

  /* Heights */
  let ground = null; const V = Math.max(0, k.mwh * -1), li = light(ctx, job, pick), eff = inv.eff, ps = F.priceSteps(ctx.Y, D.price), top = F.clip(li.y.x, eff, ratio || 1, ctx.Y, ps), after = F.keepAfter(L);
  const cut = 1 - (bat && bat.place !== 'grid' || ctx.Y.stepH <= 0.25 ? 0 : F.insideLoss(ratio, L.inside)), day = D.price.day || 0, eve = D.price.eve == null ? day : D.price.eve;
  // What a year of one table's energy is worth today, for weighing it against soil and posts.
  const worth = -(k.mwh * (top.kd + top.ke) + k.value * (top.vd * day + top.ve * eve)) * kW0 / 1000 * cut * after;
  const slopes = !!D.slopes, z = h ? (x, y) => heightAt(h, x, y) : () => 0, areaPost = pitch * (P.gap * (np - 1) + (D.table.L - P.gap * (np - 1))) / np, pads = [], ring = l.rings, box = ring.length ? A.box(ring) : [-500, -500, 500, 500];
  const locks = job.works.filter(w => w.kind === 'lock').map(w => w.r), zones = job.works.filter(w => w.kind === 'decide').map(w => w.r), hand = job.works.filter(w => w.kind !== 'lock' && w.kind !== 'decide');
  const digs = (E.dig || zones.length > 0) && h && (!h.source || h.source.dig !== false);
  if (h && n) {
    const far = l.grid && (l.grid.x < box[0] - 600 || l.grid.x > box[2] + 600 || l.grid.y < box[1] - 600 || l.grid.y > box[3] + 600), pts = stations.map(s => [s.x, s.y]); if (l.grid && !far) pts.push([l.grid.x, l.grid.y]);
    const wb = A.box([...ring, ...(pts.length ? [pts] : []), ...hand.map(G.outline)]), win = [wb[0] - 40, wb[1] - 40, wb[2] + 40, wb[3] + 40], cell = (win[2] - win[0]) * (win[3] - win[1]) > 1.4e7 ? 4 : (win[2] - win[0]) * (win[3] - win[1]) > 8e6 ? 3 : 2;
    stations.forEach(s => pads.push({ of: s, kind: 'level', r: A.rect(s.x, s.y, s.padW, s.padL, s.turn || 0), level: s.level, auto: s.level == null || s.level === '', pack: S.pack }));
    if (l.grid && !far) pads.push({ of: l.grid, grid: true, kind: 'level', r: outlineOf({ kind: 'grid', ...l.grid }, job), level: l.grid.level, auto: l.grid.level == null || l.grid.level === '', pack: S.pack });
    if (pb && pb.place !== 'grid') { const [bl, bw] = batterySize(pb.mwh / Math.max(1, stations.length)); stations.forEach(s => { const off = (s.padW + bw) / 2 + 3, c = Math.cos((s.turn || 0) * DEG), q = Math.sin((s.turn || 0) * DEG); s.bat = { x: s.x + off * c, y: s.y - off * q, w: bw, l: bl, turn: s.turn || 0, mw: pb.mw / stations.length, mwh: pb.mwh / stations.length }; pads.push({ of: s.bat, battery: true, kind: 'level', r: A.rect(s.bat.x, s.bat.y, bw + 2, bl + 2, s.turn || 0), auto: true, pack: S.pack }); }); }
    handBat.forEach(p => pads.push({ of: p, battery: true, kind: 'level', r: outlineOf(p, job, 1), auto: true, pack: S.pack }));
    // Hand earthworks first: the tables stand on what the reader shaped.
    const W0 = hand.length ? G.finished({ h, win, cell, works: hand, locks, batter: S.batter }) : null, z0 = W0 ? (x, y) => z(x, y) + G.changeAt(W0, x, y) : z;
    const gp = new Float32Array(n * np), at = (i, q) => { const t = T[i], d = (q - mid) * P.gap, a = (t.turn || 0) * DEG, fx = (t.mount || m) === 'fixed'; return fx ? [t.x + d * Math.cos(a), t.y - d * Math.sin(a)] : [t.x + d * Math.sin(a), t.y + d * Math.cos(a)]; };
    for (let i = 0; i < n; i++) for (let q = 0; q < np; q++) { const p = at(i, q); gp[i * np + q] = z0(p[0], p[1]); }
    // Lines of tables: placed ones by their row, a hand table beside them joins their line.
    const F0 = placed.first, pr = 2 * D.table.L + job.roads.gap + job.roads.road, along = t => fixed ? t.x : t.y, line = i => { const t = T[i]; if (t.s != null) return t.s; if (odd(i)) return 1e6 + i; const u = along(t) - along(F0) + (((F0.s % 2) + 2) % 2) * (D.table.L + job.roads.gap), q = Math.floor(u / pr + 0.25), r = u - q * pr; return Math.floor(F0.s / 2) * 2 + 2 * q + (r > (D.table.L + job.roads.gap) / 2 ? 1 : 0); };
    // Posts on locked ground, outside the areas the tool may change, or on ground shaped by hand keep the ground they have.
    const byHand = (x, y) => { if (!W0) return false; const i = Math.floor((x - win[0]) / cell), j = Math.floor((y - win[1]) / cell); return i >= 0 && j >= 0 && i < W0.W && j < W0.H && W0.hard[j * W0.W + i] === 1; };
    const held = locks.length || zones.length || W0 ? i => { let m = 0; for (let q = 0; q < np; q++) { const p = at(i, q); if (locks.some(r => A.inside(r, p[0], p[1])) || (zones.length > 0 && !zones.some(r => A.inside(r, p[0], p[1]))) || byHand(p[0], p[1])) m |= 1 << q; } return m; } : () => 0, list = T.map((t, i) => ({ x: t.x, y: t.y, s: line(i), still: held(i) })), ch = R.chains(list, pitch, fixed, placed.south);
    const base = { list, chains: ch, g: gp, cv: curves(ctx, job, pick, ratio || 1, slopes), V: worth, P, area: areaPost };
    const flat = R.solve(base); await tick(0.1);
    // The pads and the reader's own ground, by themselves.
    const levels = new Map(), raster = (r, shift, dug) => {
      const D0 = W0 ? W0.D.slice() : null, hard = W0 ? W0.hard.slice() : null, wp = pads.map(p => { const v = p.auto ? (levels.has(p) ? levels.get(p) : (levels.set(p, G.balanced(p.r, z0, S.pack)), levels.get(p))) + shift : +p.level; p.made = v; return { kind: 'level', r: p.r, level: v }; });
      return under({ h, win, cell, D0, hard, works: wp, locks, batter: S.batter }, r, dug);
    };
    const cellsUnder = (g, r, i, q) => { // paint one post's ground
      const d = r.ground[i * np + q] - gp[i * np + q]; if (Math.abs(d) < 0.004) return; const p = at(i, q), t = T[i], a = (t.turn || 0) * DEG, fx = (t.mount || m) === 'fixed', la = D.table.L / np, w = fx ? la : pitch, len = fx ? pitch : la, c = Math.cos(a), s = Math.sin(a), rr = Math.hypot(w, len) / 2, i0 = Math.max(0, Math.floor((p[0] - rr - g.x0) / cell)), i1 = Math.min(g.W - 1, Math.ceil((p[0] + rr - g.x0) / cell)), j0 = Math.max(0, Math.floor((p[1] - rr - g.y0) / cell)), j1 = Math.min(g.H - 1, Math.ceil((p[1] + rr - g.y0) / cell));
      for (let y = j0; y <= j1; y++) for (let x = i0; x <= i1; x++) { const u = g.x0 + (x + 0.5) * cell - p[0], v = g.y0 + (y + 0.5) * cell - p[1], X = u * c - v * s, Y = u * s + v * c; if (X >= -w / 2 && X < w / 2 && Y >= -len / 2 && Y < len / 2) { const nn = y * g.W + x; if (W0 && W0.hard[nn]) continue; g.D[nn] = (W0 ? W0.D[nn] : 0) + d; g.hard[nn] = 1; } }
    };
    const under = (w, r, dug) => {
      if (dug) { const W1 = Math.max(2, Math.ceil((win[2] - win[0]) / cell)), H1 = Math.max(2, Math.ceil((win[3] - win[1]) / cell)), g = { x0: win[0], y0: win[1], W: W1, H: H1, D: w.D0 || new Float32Array(W1 * H1), hard: w.hard || new Uint8Array(W1 * H1) }; for (let i = 0; i < n; i++) if (r.up[i]) for (let q = 0; q < np; q++) cellsUnder(g, r, i, q); w.D0 = g.D; w.hard = g.hard; }
      return G.finished({ ...w, base: w.D0 });
    };
    // Pads on ground nobody else shapes are worked out one small window at a time.
    const alone = () => { const near = stations.map(q => pads.filter(p => p.of === q || p.of === q.bat)), rest = pads.filter(p => !near.some(a => a.includes(p))); return [...near, ...rest.map(p => [p])].filter(a => a.length); };
    const small = shift => { let cut = 0, fill = 0; for (const a of alone()) { const b = A.box(a.map(p => p.r)), wp = a.map(p => ({ kind: 'level', r: p.r, level: p.auto ? (levels.has(p) ? levels.get(p) : (levels.set(p, G.balanced(p.r, z0, S.pack)), levels.get(p))) + shift : +p.level })), x0 = win[0] + Math.floor((b[0] - 24 - win[0]) / cell) * cell, y0 = win[1] + Math.floor((b[1] - 24 - win[1]) / cell) * cell, v = G.finished({ h, win: [x0, y0, b[2] + 24, b[3] + 24], cell, works: wp, locks, batter: S.batter }); cut += v.cut; fill += v.fill; } return { cut, fill }; };
    const settled = (r, dug) => { // pads move together until the soil balances
      if (!dug && !W0 && pads.some(p => p.auto)) { const areaP = pads.reduce((a, p) => a + (p.auto ? Math.abs(A.area(p.r)) * 1.25 : 0), 0); let s0 = 0, v = small(0), b0 = S.pack * v.cut - v.fill, s1 = b0 / areaP, sh = 0, bb = b0; for (let i = 0; i < 6 && Math.abs(bb) > 0.003 * Math.max(v.fill, 60) && Math.abs(s1 - s0) > 1e-5; i++) { v = small(s1); const b1 = S.pack * v.cut - v.fill; if (Math.abs(b1) < Math.abs(bb)) { bb = b1; sh = s1; } const s2 = b1 === b0 ? s1 : s1 - b1 * (s1 - s0) / (b1 - b0); s0 = s1; b0 = b1; s1 = Math.max(-0.5, Math.min(0.5, s2)); } return raster(r, sh, false); }
      if (!pads.some(p => p.auto)) return raster(r, 0, dug); let s0 = 0, v0 = raster(r, 0, dug), b0 = S.pack * v0.cut - v0.fill, best = v0, bb = b0, sh = 0; const areaP = pads.reduce((a, p) => a + (p.auto ? Math.abs(A.area(p.r)) * 1.25 : 0), 0); let s1 = Math.max(-0.4, Math.min(0.4, b0 / areaP));
      for (let i = 0; i < 5 && Math.abs(bb) > 0.004 * Math.max(best.fill, 100) && Math.abs(s1 - s0) > 1e-4; i++) { const v = raster(r, s1, dug), b1 = S.pack * v.cut - v.fill; if (Math.abs(b1) < Math.abs(bb)) { best = v; bb = b1; sh = s1; } const s2 = b1 === b0 ? s1 : s1 - b1 * (s1 - s0) / (b1 - b0); s0 = s1; b0 = b1; s1 = Math.max(-0.5, Math.min(0.5, s2)); }
      if (pads.some(p => p.auto && Math.abs(p.made - levels.get(p) - sh) > 1e-6)) best = raster(r, sh, dug); return best;
    };
    let r = flat, dug = false; const plain = settled(flat, false), bill0 = G.soilBill(plain, S); await tick(0.25);
    let bill = bill0, vol = plain, extraTables = 0, blocks = null;
    if (digs) {
      const extra = S.pack * plain.cut - plain.fill;
      if (E.rule === 'even') {
        const bs = new Map(); T.forEach((t, i) => { if (t.k == null) return; const key = [Math.floor(t.k / job.roads.block), Math.floor(t.s / 2)], id = key.join(), b = bs.get(id) || { ids: [], key, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, hw = (fixed ? D.table.L : pitch) / 2, hl = (fixed ? pitch : D.table.L) / 2; b.ids.push(i); b.x0 = Math.min(b.x0, t.x - hw); b.x1 = Math.max(b.x1, t.x + hw); b.y0 = Math.min(b.y0, t.y - hl); b.y1 = Math.max(b.y1, t.y + hl); bs.set(id, b); });
        const bl = [...bs.values()]; if (fixed) bl.forEach(b => b.key.reverse()); blocks = R.evenBlocks({ blocks: bl, height: z0, leave: E.leave });
        const shaped = dz => { const g2 = new Float32Array(gp); bl.forEach((b, j) => { const f = blocks.planes[j]; for (const i of b.ids) for (let q = 0; q < np; q++) if (!(list[i].still >> q & 1)) { const p = at(i, q), v = f.at(p[0], p[1]) + dz; if (Math.abs(v - gp[i * np + q]) > E.leave) g2[i * np + q] = v; } }); return g2; };
        const net = g2 => { let c = 0, f = 0; for (let i = 0; i < g2.length; i++) { const d = gp[i] - g2[i]; if (d > 0) c += d; else f -= d; } return (S.pack * c - f) * areaPost + extra; };
        let lo = -0.5, hi = 0.5, g2 = shaped(0); for (let i = 0; i < 18; i++) { const md = (lo + hi) / 2; g2 = shaped(md); if (net(g2) > 0) lo = md; else hi = md; } r = R.solve({ ...base, g: g2 }); r.ground = g2;
      } else {
        const w = ctx.warm, key = [pitch.toFixed(3), m, E.rule, n > 0].join(), wl = !o.full && w && w.key === key ? warmth(w, T, flat) : null;
        r = await R.digBest({ ...base, S, full: o.full, extra, last: wl, soil: wl ? w.soil : null }, tick); if (o.keep) ctx.quick = !!wl; if (o.keep) ctx.warm = { key, soil: r.soil, at: new Map(T.map((t, i) => [Math.round(t.x * 4) * 1e6 + Math.round(t.y * 4), [r.c[i], r.a[i], r.up[i]]])) };
        // A table that costs more in soil than it can earn is left out.
        const own = -(k.build * tableBuild(job, pick, kW0) + k.dc * kW0 / 1000 + k.ha * F.haPerTable(D, pitch, job.roads)) + worth; let drop = 0; for (let i = 0; i < n; i++) if (r.up[i]) { let c = 0; for (let q = 0; q < np; q++) c += Math.abs(gp[i * np + q] - r.ground[i * np + q]) * areaPost * S.cut; if (own > 0 && c * k.build > own) { r.up[i] = 0; drop++; for (let q = 0; q < np; q++) r.ground[i * np + q] = gp[i * np + q]; } } if (drop) r = R.finish({ ...base, S, c: r.c, a: r.a, up: r.up, fin: r.ground, dE: r.dE, cost: r.cost, soil: r.soil });
        for (let i = 0; i < n; i++) if (r.up[i] && !flat.up[i]) extraTables++;
      }
      dug = true; await tick(0.8); vol = settled(r, true); bill = G.soilBill(vol, S);
    }
    ground = { r, flat, gp, z0, at, vol, bill, plain, bill0, dug, base, extraTables, gap: blocks && blocks.gap, win, hand: W0 }; res.pads = pads.map(p => ({ of: p.of.id || (p.grid ? 'grid' : 'battery'), r: p.r, level: p.made, grid: !!p.grid, battery: !!p.battery })); pads.forEach(p => { if (!p.grid) p.of.made = p.made; else res.gridLevel = p.made; });
  }
  await tick(0.85);

  /* Tables that stand, and the stations that take them */
  const up = ground ? ground.r.up : new Uint8Array(n).fill(1), stand = []; for (let i = 0; i < n; i++) if (up[i]) stand.push(i);
  const own = new Int16Array(n).fill(-1);
  if (stations.length && stand.length) { const tot = stations.reduce((a, s) => a + s.mw, 0); let run = 0, last = 0; const size = stations.map(s => { run += s.mw; const v = Math.round(stand.length * run / tot); const c = v - last; last = v; return c; }), sh = W.share(stand.map(i => T[i]), size, stations); stand.forEach((i, j) => { own[i] = sh.own[j]; }); }
  stations.forEach((s, j) => { s.tables = 0; s.dc = 0; s.i = j; }); for (const i of stand) if (own[i] >= 0) { const s = stations[own[i]]; s.tables++; s.dc += kw[i] / 1000; }
  const share = rated > pick.pac ? pick.pac / rated : 1; stations.forEach(s => { s.out = s.mw * share; s.allowed = Math.max(s.tables, Math.ceil(s.mw * ratio * share * 1000 / kW0 - 0.01)); s.over = s.dc > s.mw * share * ratio * 1.02 + 2 * kW0 / 1000; });

  /* Circuits */
  const sw = job.parts.find(p => p.kind === 'switching'), grid = l.grid ? { x: l.grid.x, y: l.grid.y } : null, root = sw ? { x: sw.x, y: sw.y } : grid; res.circuits = []; let mv = null, len = 0;
  if (root && stations.length) {
    const g = land(ctx, job, m), pts = [...stations.map(s => [s.x, s.y]), [root.x, root.y], ...(grid ? [[grid.x, grid.y]] : [])], b = A.box([...ring, pts]), inside = q => ring.some(r => A.inside(r, q.x, q.y));
    const { xs, ys } = gaps(job, placed, b); xs.push(root.x); ys.push(root.y); xs.sort((a, c) => a - c); ys.sort((a, c) => a - c);
    const N = W.net(g, xs, ys, () => true, !inside(root) || (grid && !inside(grid))), rt = { ...root, straight: !inside(root) }, links = [];
    for (const p of job.parts.filter(q => q.kind === 'cable')) { const end = q => { let b = -2, d = 60; stations.forEach((s, i) => { const e = Math.hypot(s.x - q[0], s.y - q[1]); if (e < d) { d = e; b = i; } }); if (Math.hypot(root.x - q[0], root.y - q[1]) < Math.min(d, 60)) b = -1; return b; }, a = end(p.line[0]), c = end(p.line[p.line.length - 1]); if (a > -2 && c > -2 && a !== c) links.push(a < 0 ? [c, a, [...p.line].reverse()] : [a, c, p.line]); }
    const c = W.circuits({ N, stations: stations.map(s => ({ x: s.x, y: s.y, mw: s.out })), grid: rt, limit: K.circuitMW, sizes: K.cables, starts: o.starts || 8, links });
    c.list.forEach((q, i) => { q.id = 'C' + (i + 1); q.stations.forEach(j => { stations[j].circuit = q.id; }); }); res.circuits = c.list; mv = c.cost; len = c.length;
    if (sw && grid) { const w = W.ways(N, grid), p = W.trace(N, w, root); res.feeder = { pts: p.pts, length: W.pathLength(p.pts) }; mv += res.feeder.length * K.feeder; len += res.feeder.length; }
  }
  res.cable = { length: len, cost: mv };
  if (pick.inv === 'string') res.strings = strings(job, placed, stations, own, T, stand, pac);
  await tick(0.92);

  /* Energy */
  const total = (sol, useUp) => { let s = 0, w = 0; for (let i = 0; i < n; i++) if (useUp[i]) { const f = odd(i) ? oddShare(ctx, job, pick, T[i], ratio, top) : 1; s += kw[i] * f * (1 + (sol ? sol.dE[i] : 0)); w += kw[i]; } return { kw: w, eq: s }; };
  const run = (sol, useUp, soil, posts, count) => {
    const q = total(sol, useUp), dc = q.kw / 1000, rr = pac > 0 ? dc / pac : 1, s = q.kw ? q.eq / q.kw : 1, e = F.clip(li.y.x, eff, rr || 1, ctx.Y, ps), cut1 = 1 - (bat && bat.place !== 'grid' || ctx.Y.stepH <= 0.25 ? 0 : F.insideLoss(rr, L.inside)); let mwh, value, b = null;
    if (bat && pac > 0) { const x = new Float32Array(ctx.Y.N); for (let i = 0; i < ctx.Y.n; i++) x[ctx.Y.k[i]] = li.y.x[i] * eff * rr * s; b = F.runBattery({ D, Y: ctx.Y, twoPrice: B.twoPrice, anyPrice: B.anyPrice }, x, ps, { P: bat.mw / pac, E: bat.mwh / pac, place: bat.place }, true); mwh = b.sold * pac * cut1 * after; value = b.value * pac * cut1 * after; }
    else { mwh = (e.kd + e.ke) * dc * s * cut1 * after; value = (e.vd * day + e.ve * eve) * dc * s * cut1 * after; }
    const ha = count * F.haPerTable(D, pitch, job.roads), bc = bat ? { ...B.batteryCost(bat.mw, bat.mwh, job.battery), mw: bat.mw, mwh: bat.mwh, place: bat.place } : null;
    const parts = F.buildParts({ panel: pick.panel, mount: m, inv: pick.inv, cover, pdc: dc, pac, ha, wm2: D.panels[pick.panel].wm2, posts, soil, battery: bc, cable: mv }, { ...C, other: (C.other || 0) + job.parts.reduce((a, p) => a + (+p.cost || 0), 0) });
    const f = { pac, pdc: dc, ha, mwh, value, build: parts.total, inverter: parts.inverters, battery: bc }; return { ...f, parts, money: cash(f, M), s, battery: b, bc, e, cut: cut1, ratio: rr };
  };
  const count = stand.length, now = run(ground && ground.r, up, ground ? ground.bill.total : 0, ground ? ground.r.posts : 0, count);
  Object.assign(res, { facts: { pac: now.pac, pdc: now.pdc, ha: now.ha, mwh: now.mwh, value: now.value, build: now.build, inverter: now.inverter, battery: now.bc }, parts: now.parts, money: now.money, mwh: now.mwh, tables: count, slope: now.s - 1, cover, pitch, ha: now.ha, pdc: now.pdc, ratio: now.ratio });
  res.npc = now.money.npc; const span = f => cash({ ...res.facts, mwh: now.mwh * f, value: now.value * f }, M).npc; res.range = [span(1.15), span(0.85)];
  res.over = overTime(ctx, li.y.x, eff, now, ps, bat); res.chain = chain(ctx, job, pick, li, now, !!(ground && ground.dug), bat); if (now.battery) { const { trace, ...b } = now.battery; const q = pac * now.cut * after; res.battery = { ...bat, stored: b.stored * q, lost: b.lost * q, moved: (b.moved || 0) * q, sold: b.sold * q, spilt: b.spilt * q, flat: !(eve * (bat.place === 'grid' ? D.eff.grid : D.eff.inv) > day) }; }

  if (ground) {
    const { r, vol, bill } = ground, g = ground, c = r.c, a = r.a;
    res.T = pack(T, stand, own, r, g, np, kw, placed);
    res.soil = { cut: vol.cut, fill: vol.fill, deep: vol.deep, high: vol.high, worked: vol.worked, ...bill, under: beneath(g, r, stand, np, areaPost), x0: vol.x0, y0: vol.y0, cell: vol.cell, W: vol.W, H: vol.H, D: vol.D, dug: g.dug, gap: g.gap, source: h.source, need: S.pack * vol.cut };
    let lo = Infinity, hi = -Infinity, steep = 0, step = 0; for (const i of stand) { for (let q = 0; q < np; q++) { const v = c[i] * 0.05 + a[i] * 0.005 * (q - mid) * P.gap - r.ground[i * np + q]; lo = Math.min(lo, v); hi = Math.max(hi, v); } steep = Math.max(steep, Math.abs(a[i]) * 0.005); }
    for (const q of g.base.chains) for (let j = 1; j < q.ids.length; j++) if (up[q.ids[j]] && up[q.ids[j - 1]]) step = Math.max(step, Math.abs(c[q.ids[j]] - c[q.ids[j - 1]]) * 0.05 / q.gaps[j - 1]);
    res.posts = { lo, hi, metres: r.metres, cost: r.posts, climb: steep, step }; res.dropped = n - stand.length;
    // Without digging, and with the trackers turning the other way (E1, D15).
    if (g.dug) { let cn = 0; for (let i = 0; i < n; i++) cn += g.flat.up[i]; const p = run(g.flat, g.flat.up, g.bill0.total, g.flat.posts, cn); res.plain = { npc: p.money.npc, mwh: p.mwh, build: p.build, tables: cn, cut: g.plain.cut, fill: g.plain.fill }; const both = new Uint8Array(n); for (let i = 0; i < n; i++) both[i] = up[i] && g.flat.up[i] ? 1 : 0; const q = run(g.r, both, g.bill.total, g.r.posts, cn); res.split = { tables: g.extraTables, places: q.money.npc - res.npc, light: res.plain.npc - q.money.npc }; }
    if (m === 'track' && !o.quick) { const cv = curves(ctx, job, pick, ratio || 1, !slopes), s2 = R.solve({ ...g.base, g: r.ground, cv }), both = new Uint8Array(n); for (let i = 0; i < n; i++) both[i] = up[i] && s2.up[i] ? 1 : 0; const p = run(s2, both, g.bill.total, s2.posts, count); res.other = { slopes: !slopes, npc: p.money.npc, mwh: p.mwh, s: p.s - 1 }; }
    if (g.dug && !o.quick) res.noise = noise(job, g.base, h, n) * k.build;
  } else res.T = pack(T, stand, own, null, null, np, kw, placed);
  await tick(1); return res;
}
// The last answer's heights, for a run after a small change.
function warmth(w, T, flat) { const c = new Int32Array(T.length), a = new Int16Array(T.length); let miss = 0; T.forEach((t, i) => { const v = w.at.get(Math.round(t.x * 4) * 1e6 + Math.round(t.y * 4)); if (v && v[2]) { c[i] = v[0]; a[i] = v[1]; } else { miss++; c[i] = flat.c[i]; a[i] = flat.a[i]; } }); return miss < T.length * 0.03 ? { c, a } : null; }
/* The soil under the tables, and how many of them stand on ground that was changed. */
function beneath(g, r, stand, np, area) { let cut = 0, fill = 0, tables = 0; if (g.dug) for (const i of stand) { let far = 0; for (let q = i * np; q < (i + 1) * np; q++) { const d = g.gp[q] - r.ground[q]; far = Math.max(far, Math.abs(d)); if (d > 0) cut += d; else fill -= d; } if (far > 0.02) tables++; } return { cut: cut * area, fill: fill * area, tables }; }
const tableBuild = (job, pick, kW) => { const p = F.buildParts({ panel: pick.panel, mount: pick.mount, inv: pick.inv, cover: pick.cover || coverOf(job.D, pick.mount, pick.pitch), pdc: kW / 1000, pac: 0, ha: 0, wm2: job.D.panels[pick.panel].wm2 }, { ...job.C, connection: 0, other: 0 }); return p.total; };

/* The layout as columns of numbers, one entry a table that stands. */
function pack(T, stand, own, r, g, np, kw, placed) {
  const n = stand.length, o = { n, x: new Float32Array(n), y: new Float32Array(n), k: new Int16Array(n), s: new Int16Array(n), own: new Int16Array(n), turn: new Float32Array(n), kw: new Float32Array(n), c: new Float32Array(n), a: new Float32Array(n), e: new Float32Array(n), g0: new Float32Array(n * np), g1: new Float32Array(n * np), np, kinds: null, hand: {} }; const kinds = [];
  stand.forEach((i, j) => { const t = T[i]; o.x[j] = t.x; o.y[j] = t.y; o.k[j] = t.k == null ? -30000 : t.k; o.s[j] = t.s == null ? -30000 : t.s; o.own[j] = own[i]; o.turn[j] = t.turn || 0; o.kw[j] = kw[i]; if (t.id) o.hand[j] = t.id; if (t.mount) kinds.push([j, t.mount, t.tilt || 0, t.panel || '']); if (r) { o.c[j] = r.c[i] * 0.05; o.a[j] = r.a[i] * 0.005; o.e[j] = r.dE[i]; for (let q = 0; q < np; q++) { o.g0[j * np + q] = g.gp[i * np + q]; o.g1[j * np + q] = r.ground[i * np + q]; } } });
  o.kinds = kinds; return o;
}
/* A table of another type, or turned: its year against the layout's own, at the same spacing. */
function oddShare(ctx, job, pick, t, ratio, top) {
  const key = 'odd|' + slopesKey(job, pick) + [t.mount, t.panel, t.tilt, t.turn, ratio.toFixed(2)].join(), memo = ctx.memo; if (memo.has(key)) return memo.get(key);
  const { D, L } = job, rows = F.tableOf(D, t.mount).rows, p = t.panel || pick.panel, tilt = t.tilt || pick.tilt || (t.mount === 'ew' ? 10 : 25), g = F.geometry({ mount: t.mount, pw: Math.max(1.2, pick.pitch / (D.table.W * rows)) * (t.mount === 'ew' ? 1.6 : 1), limit: (D.limit || 60) * DEG, tilt: tilt * DEG, rows, W: D.table.W * rows }), inv = D.inverters[pick.inv];
  const y = F.lightYear(ctx.Y, g, { panel: D.panels[p], albedo: D.albedo, b0: L.reflect, skyGlass: L.skyGlass, rows, keep: F.keepBefore(L, inv), turn: t.turn || 0 }), e = F.clip(y.x, inv.eff, ratio, ctx.Y), v = (e.kd + e.ke) / (top.kd + top.ke || 1); memo.set(key, v); return v;
}
/* The lines cables may follow: the roads and gaps between tables. */
function gaps(job, placed, b) {
  const { D, roads: Q } = job, f = placed.first, fixed = placed.pick.mount === 'fixed', pitch = placed.pick.pitch, pr = 2 * D.table.L + Q.gap + Q.road, u = [], v = [], [cu, cv, u0, u1, v0, v1] = fixed ? [f.y, f.x, b[1], b[3], b[0], b[2]] : [f.x, f.y, b[0], b[2], b[1], b[3]];
  const at = k => cu + (k - f.k) * pitch + (Math.floor(k / Q.block) - Math.floor(f.k / Q.block)) * Q.blockRoad, k0 = f.k - Math.ceil((cu - u0 + 80) / pitch), every = Math.max(1, Math.min(4, Math.round(34 / pitch)));
  for (let k = k0, x; (x = at(k)) < u1 + 60; k++) if (x > u0 - 60 && (((k % Q.block) + Q.block) % Q.block) % every === every - 1) u.push((x + at(k + 1)) / 2);
  const o = cv - D.table.L / 2 - (((f.s % 2) + 2) % 2) * (D.table.L + Q.gap); for (let q = Math.floor((v0 - 60 - o) / pr); q * pr + o < v1 + 60; q++) for (const d of [-Q.road / 2, D.table.L + Q.gap / 2]) { const y = o + q * pr + d; if (y > v0 - 60) v.push(y); }
  return fixed ? { xs: v, ys: u } : { xs: u, ys: v };
}
/* String inverters: one for so many neighbouring tables, at the end of the middle one. */
function strings(job, placed, stations, own, T, stand, pac) {
  const n = Math.max(1, Math.ceil(pac * 1000 / job.K.stringKW - 1e-6)), per = Math.max(1, stand.length / n), out = [], fixed = placed.pick.mount === 'fixed', L = job.D.table.L;
  stations.forEach((s, q) => { const ids = stand.filter(i => own[i] === q).sort((a, b) => (T[a].s || 0) - (T[b].s || 0) || (T[a].k || 0) - (T[b].k || 0)), m = Math.max(1, Math.round(ids.length / per)); for (let j = 0; j < m; j++) { const a = Math.floor(j * ids.length / m), b = Math.floor((j + 1) * ids.length / m), t = T[ids[(a + b) >> 1]]; if (t) out.push({ x: fixed ? t.x + L / 2 + 0.8 : t.x, y: fixed ? t.y : t.y - L / 2 - 0.8, of: q, tables: b - a }); } });
  return { list: out, kw: job.K.stringKW, per };
}
/* A kW's yearly energy for one design in another year's weather (C6), on its own clock. */
export function otherYear(Y, job, pick, ratio) {
  const li = light({ Y, memo: new Map() }, job, pick), top = F.clip(li.y.x, job.D.inverters[pick.inv].eff, ratio || 1, Y, F.priceSteps(Y, job.D.price)); return { x: top.kd + top.ke, ghi: Y.ghi };
}
/* Energy by month and by hour of the day, in MWh, on the site's own clock. */
function overTime(ctx, x, eff, now, ps, bat) {
  const Y = ctx.Y, months = new Float64Array(12), hours = new Float64Array(24), eveMonths = new Float64Array(12), lost = new Float64Array(12); let s = 0;
  if (now.battery && now.battery.trace) { const t = now.battery.trace; for (let j = 0; j < Y.N; j++) { const v = t.s[j] + t.d[j]; s += v; months[Y.monthOf[j]] += v; hours[Y.hourOf[j]] += v; eveMonths[Y.monthOf[j]] += t.d[j]; lost[Y.monthOf[j]] += t.c[j]; } }
  else { const top = now.ratio > 0 ? 1 / now.ratio : 1; for (let i = 0; i < Y.n; i++) { const j = Y.k[i], v = ps.cls[j] === 2 ? 0 : Math.min(top, x[i] * eff); s += v; months[Y.monthOf[j]] += v; hours[Y.hourOf[j]] += v; } }
  const f = s > 0 ? now.mwh / s : 0; return { months: Array.from(months, v => v * f), hours: Array.from(hours, v => v * f), sent: Array.from(eveMonths, v => v * f), stored: Array.from(lost, v => v * f), yr: Y.yr };
}
/* The losses one by one: kWh a year for each kW of panels after every step (Y2). */
function chain(ctx, job, pick, li, now, dug, bat) {
  const Y = ctx.Y, { D, L } = job, rows = F.tableOf(D, pick.mount).rows, inv = D.inverters[pick.inv], o = { ...li.o, panel: { ...D.panels[pick.panel], back: 0 } }, gk = 'open|' + slopesKey(job, pick); let op = ctx.memo.get(gk);
  if (!op) { const g = F.geometry({ mount: pick.mount, pw: 40, limit: (D.limit || 60) * DEG, tilt: (pick.tilt || 0) * DEG, rows, W: D.table.W * rows, back: false }), a = F.lightYear(Y, g, { ...o, open: true }), one = D.panels[pick.panel].back ? F.lightYear(Y, li.g, o).light : li.y.light; op = { poa: a.poa, glass: a.glass, one }; ctx.memo.set(gk, op); }
  const out = [{ k: 'sun', name: 'Sunlight on flat ground', v: Y.ghi }], add = (k, name, f, more) => { out.push({ k, name, f, v: out[out.length - 1].v * f, ...more }); };
  add('turn', pick.mount === 'track' ? 'Turning to the sun' : 'Tilting to the sun', op.poa / Y.ghi); add('glass', 'Reflection off the glass', op.glass / op.poa); add('rows', 'Shade between rows', op.one / op.glass);
  if (D.panels[pick.panel].back) add('back', 'Light on the back', li.y.light / op.one);
  add('slope', dug ? 'Shade from slopes, after cut and fill' : 'Shade from slopes', now.s); add('heat', 'Panel heat', li.y.dc / li.y.light); add('dirt', 'Dirt', 1 - L.dirt);
  add('panels', 'Panels: spread, first light, label', (1 - L.unlike) * (1 - inv.unlike) * (1 - L.first) * (1 - L.label)); add('wiring', 'Wiring and joints', (1 - L.wiring) * (1 - L.joints)); add('inverter', 'Inverter', inv.eff);
  const v = out[out.length - 1].v, after = F.keepAfter(L), end = now.pdc ? now.mwh / now.pdc / after : 0;
  if (now.battery) { const b = now.battery, p = now.pac / now.pdc * now.cut; add('limit', 'Over the grid limit', (end + (b.lost || 0) * p) / v); add('battery', 'Lost in the battery', end / (end + (b.lost || 0) * p)); } else add('limit', 'Over the grid limit', end / v);
  add('station', 'Station, and cable to the grid', 1 - L.station); add('stops', 'Stops', 1 - L.stops); add('real', 'What real farms still miss', 1 - L.real); return out;
}
/* What digging would seem to gain on dead flat ground, through the height map's own bumps
   alone (E11). The bumps are 0.3 m either way every 30 m for the open map. */
function noise(job, base, h, n) {
  const own = h.source && h.source.key === 'survey', sd = own ? 0.03 : 0.3, cell = own ? 10 : 30, rnd = W.rng(11), nr = () => { let s = 0; for (let i = 0; i < 12; i++) s += rnd(); return s - 6; }, Wd = 40, Ht = 80, z = Float32Array.from({ length: Wd * Ht }, () => sd * nr()), at = (x, y) => { const u = Math.min(Wd - 1.01, x / cell), v = Math.min(Ht - 1.01, y / cell), i = u | 0, j = v | 0, a = u - i, b = v - j; return (z[j * Wd + i] * (1 - a) + z[j * Wd + i + 1] * a) * (1 - b) + (z[(j + 1) * Wd + i] * (1 - a) + z[(j + 1) * Wd + i + 1] * a) * b; };
  const { P } = base, np = P.n, list = [], g = [], d = base.chains.find(c => c.gaps.length); if (!d) return 0; const pitch = Math.min(...d.gaps), ny = Math.floor((Ht - 1) * cell / 47); for (let s = 0; s < Math.min(24, ny); s++) for (let q = 0; q < 28; q++) { list.push({ x: q * pitch, y: s * 47 + 22, s }); for (let r = 0; r < np; r++) g.push(at(q * pitch + 5, s * 47 + 22 + (r - (np - 1) / 2) * P.gap)); }
  const o = { ...base, list, g: Float32Array.from(g), chains: R.chains(list, pitch, false, true) }, a = R.solve(o), b = R.solve({ ...o, S: job.S, soil: job.S.cut / 2 }); return Math.max(0, a.cost - b.cost) / list.length * n;
}

/* ── 4 to 8. Optimise ── */
export async function optimise(ctx, job, say) {
  const { D, C, M, L } = job, hold = (steps => ({ ...steps }))({}), S = { Y: ctx.Y, D: { ...D, coverHi: Math.min(70, D.coverHi) }, C, M, L, rates: rates(M), memo: ctx.memo, batteryCost: (a, b) => B.batteryCost(a, b, job.battery), twoPrice: B.twoPrice, anyPrice: B.anyPrice, fits: (m, pitch) => room(ctx, job, m, pitch) };
  await say({ step: 3, note: 'land', ha: land(ctx, job, D.mount === 'all' ? 'track' : D.mount).ha }); let found = null; const trail = [];
  S.tick = async (f, best, tried) => { if (best && (!trail.length || best.npc < trail[trail.length - 1] - 1)) trail.push(best.npc); await say({ step: 4, share: f, tried, trail, best: best && brief(best) }); };
  found = await F.search(S); if (!found) return null; hold.found = found;
  // Whether the land's size, and not the price, set the spacing: the best cover were there room for any.
  let wide = null; const w = found.best; if (D.goal.kind === 'set' && !D.cover && !D.tilt && !w.battery && w.pdc * 1000 / F.tableKW(D, w.mount, w.panel) > room(ctx, job, w.mount, pitchOf(D, w.mount, w.cover - 1), w.tilt) * 0.999) { const z = await F.search({ ...S, D: { ...S.D, panel: w.panel, mount: w.mount, inv: w.inv, battery: { ...D.battery, mode: 'none' } }, fits: () => Infinity, tick: () => say({ step: 4, share: 1, trail, best: brief(w) }) }); if (z && z.best.cover < w.cover - 0.6) wide = z.best.cover; }
  const few = []; for (const d of found.few) { if (few.length >= 5) break; if (d.short === found.best.short) few.push(d); } if (!few.includes(found.best)) few.unshift(found.best); few.length = Math.min(few.length, 5);
  const done = [], out = () => ({ few: done, best: done.length ? done.reduce((a, b) => better(D.goal, b.fig, a.fig) ? b : a) : null, found: { techs: found.techs.map(T => brief(T.best)), covers: found.covers, near: found.near.map(brief), gap: found.gap, tried: found.tried, why: found.why, lines: Object.fromEntries(Object.entries(found.lines).map(([r, z]) => [r, Object.values(z).map(brief).sort((a, b) => a.cover - b.cover)])), sizes: found.sizes(), wide, best: brief(found.best), short: found.best.short } });
  const picks = few.map(d => ({ d, pick: pickOf(d) })); hold.out = out;
  for (const p of picks) { p.placed = overlay(place(ctx, job, p.pick), job); await say({ step: 5, left: picks.length - picks.indexOf(p) - 1, few: few.map(brief), trail, best: brief(found.best) }); }
  for (const p of picks) { p.fig = await figure(ctx, job, p.placed, { quick: true, tick: f => say({ step: f > 0.85 ? 6 : 7, share: (picks.indexOf(p) + f) / picks.length, left: picks.length - picks.indexOf(p), few: few.map(brief), trail, best: brief(found.best), partial: out }) }); done.push(p); }
  await say({ step: 8, trail, best: brief(found.best), few: few.map(brief), partial: out }); const r = out(); r.best.fig = await figure(ctx, job, r.best.placed, {}); return r;
}
export const pickOf = d => ({ mount: d.mount, panel: d.panel, inv: d.inv, tilt: d.tilt, cover: d.cover, pitch: d.pitch, pac: d.pac, pdc: d.pdc, battery: d.battery ? { mw: d.battery.mw, mwh: d.battery.mwh, place: d.battery.place } : null });
export const brief = d => ({ mount: d.mount, panel: d.panel, inv: d.inv, tilt: d.tilt, cover: d.cover, pitch: d.pitch, ratio: d.ratio, pac: d.pac, pdc: d.pdc, npc: d.npc, build: d.build, mwh: d.mwh, tables: d.tables, short: d.short, battery: d.battery ? { mw: d.battery.mw, mwh: d.battery.mwh, place: d.battery.place } : null });
const better = (goal, a, b) => goal.kind === 'most' ? ((a.npc <= goal.limit) !== (b.npc <= goal.limit) ? a.npc <= goal.limit : a.npc <= goal.limit ? a.pac > b.pac * 1.0001 || (a.pac > b.pac * 0.9999 && a.npc < b.npc) : a.npc / a.pac < b.npc / b.pac) : a.npc < b.npc;
