/* The design: everything the reader set, drew or placed, as one plain object. It is what undo, the mini cache,
   a saved file and a link carry. Places are in map metres of the UTM zone of `at`. What is worked out from it
   (roads, cable, energy, money) is never in here, with one exception: the turbines' places that Optimise found,
   since a search can't be repeated to the metre in another browser. */
import { short } from '../../../farm-kit/builder-shell.js';

export const KINDS = ['wt', 'tx', 'sw', 'bat', 'inv', 'mast', 'road', 'mv', 'fence', 'home', 'keep', 'level', 'slope', 'raise', 'strip', 'drain', 'basin', 'free', 'lock'];
export const LINES = { road: 1, mv: 1, strip: 1, drain: 1 };
export const AREAS = { fence: 1, keep: 1, level: 1, slope: 1, raise: 1, basin: 1, free: 1, lock: 1 };
export const WORKS = { level: 1, slope: 1, raise: 1, strip: 1, drain: 1, basin: 1 };

const today = () => { const d = new Date(), p = n => (n < 10 ? '0' : '') + n; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
export function fresh() {
  return {
    v: 1, name: '', place: '', at: null, zone: null, src: null,
    rings: [], hub: null, grid: { mw: null, kv: 220 },
    land: { home: null, by: 'm', road: 250, line: 250, rail: 250, steep: 15, homes: true, nature: true, there: false, off: [] },
    goal: { kind: 'set', mw: null, limit: 0 },
    tech: { type: 'nrel-5.5-175', all: false, own: [], price: {} },
    hubs: { opt: true, lo: null, hi: null, at: 130, two: false }, tip: 250, clear: 12,
    near: 3, along: 0, rows: false,
    wind: { v: null, h: 80, shear: null, ti: 0.1, rho: null, table: null, own: null },
    battery: { mode: 'none', mw: 50, h: 4, usd: 334, eff: 85, upkeep: 2.5, renewYear: 15, renew: 50 },
    road: { w: 5, climb: 14, tilt: 2, bend: 40 }, cable: { cap: 33, kv: 33 }, pad: { l: 60, w: 40, slope: 1 }, base: { w: 24, d: 3 },
    earth: { on: false, dig: 11.9, bring: 52, take: 17.9, top: 0.62, keep: 0.9, batter: 4 },
    money: { rotor: 1112000, nacelle: 1574000, tower: 911000, base: 396000, erect: 330000, transport: 1779000, pad: 310000, road: 200, cable: 120, grid: null, upkeep: 43000, rent: null, close: null, life: 30, disc: 7, fade: 0, price: null, eve: null, priceOn: true, priceFrom: 1, priceTo: null, priceChange: 0, lines: [], parts: [] },
    loss: { run: 6, elec: 2, blade: 2.1, curve: 2, stop: 1.5, past: 0 }, unc: { wind: null, years: null, height: null, site: null, wake: null, loss: null },
    items: [], next: 1,
    sheet: { title: 'Wind farm layout', project: '', site: '', no: 'WF-GA-001', rev: 'A', by: '', chk: '', status: 'CONCEPT', date: today(), std: 'iso', size: 'auto', scale: 'auto', contour: 'auto', notes: '' },
  };
}

/* ── How sure the energy is: a list of causes in % of it, added as squares, or 15% for all of them ── */
export const CAUSES = [['wind', 'Measured wind speed'], ['years', 'Good and poor years'], ['height', 'Wind rising with height'], ['site', 'Wind across the site'], ['wake', 'Wakes'], ['loss', 'Power curve and other losses']];
export const sureOf = d => { const v = CAUSES.map(c => +d.unc[c[0]] || 0); return v.some(q => q > 0) ? Math.sqrt(v.reduce((s, q) => s + q * q, 0)) / 100 : 0.15; };
export const P75 = 0.6745, P90 = 1.2816;

const r1 = v => Math.round(v * 10) / 10, isNum = v => typeof v === 'number' && isFinite(v);
/* Any object, however old or broken, into a whole design: unknown keys fall away, missing ones take their default */
export function normalise(o) {
  const d = fresh(); if (!o || typeof o !== 'object') return d;
  function mix(def, got) {
    if (Array.isArray(def)) return Array.isArray(got) ? got : def;
    if (def && typeof def === 'object') { const out = {}; for (const k in def) out[k] = got && typeof got === 'object' && k in got ? mix(def[k], got[k]) : def[k]; return out; }
    if (def == null) return got === undefined ? def : got;
    if (got == null) return def;
    if (typeof def === 'number') return isNum(+got) ? +got : def;
    return typeof got === typeof def ? got : typeof def === 'string' ? String(got) : def;
  }
  const m = mix(d, o), pt = p => Array.isArray(p) && isNum(+p[0]) && isNum(+p[1]) ? [r1(+p[0]), r1(+p[1])] : null, line = l => (Array.isArray(l) ? l.map(pt).filter(Boolean) : []);
  m.at = pt4(o.at); m.zone = isNum(+o.zone) && +o.zone >= 1 && +o.zone <= 60 ? +o.zone : null; m.src = typeof o.src === 'string' ? o.src : null;
  m.rings = m.rings.map(line).filter(r => r.length > 2); m.hub = o.hub && isNum(+o.hub.x) && isNum(+o.hub.y) ? { x: r1(+o.hub.x), y: r1(+o.hub.y) } : null;
  for (const [k, lo, hi] of [['near', 2, 20], ['along', 0, 30], ['tip', 30, 500], ['clear', 0, 200]]) m[k] = Math.max(lo, Math.min(hi, m[k]));
  if (!m.at) { m.rings = []; m.hub = null; }
  let top = 0; const ids = new Set();
  m.items = (m.at ? m.items : []).filter(q => q && KINDS.includes(q.k)).map(q => {
    const t = { ...q }; if (!isNum(t.id) || ids.has(t.id)) t.id = null; else { ids.add(t.id); top = Math.max(top, t.id); }
    if (LINES[t.k] || AREAS[t.k]) { t.p = line(t.p); if (t.p.length < (LINES[t.k] ? 2 : 3)) return null; } else { if (!isNum(+t.x) || !isNum(+t.y)) return null; t.x = r1(+t.x); t.y = r1(+t.y); }
    return t;
  }).filter(Boolean).slice(0, 2000);
  m.items.forEach(q => { if (q.id == null) q.id = ++top; }); m.next = top + 1;
  m.money.lines = m.money.lines.filter(q => q && typeof q === 'object').slice(0, 40); m.money.parts = m.money.parts.filter(q => q && isNum(+q.year) && isNum(+q.usd)).map(q => ({ year: +q.year, usd: +q.usd }));
  m.tech.price = {}; const pr = o.tech && o.tech.price; if (pr && typeof pr === 'object') for (const k in pr) if (+pr[k] > 0) m.tech.price[k] = +pr[k];
  m.tech.own = m.tech.own.filter(q => q && q.id && Array.isArray(q.v) && Array.isArray(q.kw) && Array.isArray(q.ct)).slice(0, 12);
  return m;
}
const pt4 = p => (Array.isArray(p) && isNum(+p[0]) && isNum(+p[1]) && Math.abs(p[0]) <= 84 && Math.abs(p[1]) <= 180 ? [+(+p[0]).toFixed(5), +(+p[1]).toFixed(5)] : null);

/* ── Smaller, for a link: only what differs from a new design, and the tool's own turbines as one string ── */
export function pack(d) {
  const def = fresh();
  function diff(a, b) {
    if (Array.isArray(a) || a == null || typeof a !== 'object') return JSON.stringify(a) === JSON.stringify(b) ? undefined : a;
    const out = {}; let any = false; for (const k in a) { const v = diff(a[k], b ? b[k] : undefined); if (v !== undefined) { out[k] = v; any = true; } } return any ? out : undefined;
  }
  const o = diff({ ...d, items: undefined, next: undefined }, { ...def, items: undefined, next: undefined }) || {}, plain = [], rest = [];
  o.v = 1; delete o.items; delete o.next;
  d.items.forEach(q => (q.k === 'wt' && q.auto && !q.lock && !q.pad && !q.t && !q.ghost ? plain : rest).push(q));
  if (plain.length) { // tenths of a metre from the corner of them all, in base 36, five places each way; then the id; a height of its own after a dash
    const x0 = Math.min(...plain.map(q => q.x)), y0 = Math.min(...plain.map(q => q.y)), b = v => Math.round(v * 10).toString(36);
    o.wt = b(x0) + ',' + b(y0) + ';' + plain.map(q => b(q.x - x0) + ',' + b(q.y - y0) + ',' + q.id.toString(36) + (q.H ? '-' + short(q.H, 1) : '')).join(';');
  }
  if (rest.length) o.items = rest;
  return o;
}
export function unpack(o) {
  if (!o || typeof o !== 'object') return fresh(); const q = { ...o, items: Array.isArray(o.items) ? o.items.slice() : [] };
  if (typeof o.wt === 'string') {
    const [c, ...l] = o.wt.split(';'), n = s => parseInt(s, 36) / 10, [x0, y0] = c.split(',').map(n), auto = l.map(s => { const [a, H] = s.split('-'), [x, y, id] = a.split(','); const t = { k: 'wt', id: parseInt(id, 36), x: r1(x0 + n(x)), y: r1(y0 + n(y)), auto: true }; if (H) t.H = +H; return t; }).filter(t => isNum(t.x) && isNum(t.y));
    q.items = auto.concat(q.items).sort((a, b) => a.id - b.id);
  }
  delete q.wt; return normalise(q);
}

/* ── Reading it ── */
export const item = (d, id) => d.items.find(q => q.id === id) || null;
export const turbs = d => d.items.filter(q => q.k === 'wt');
export const own = d => d.items.filter(q => q.k === 'wt' && !q.ghost);
export const isEmpty = d => !d.rings.length && !d.items.length && !d.hub;
export function add(d, q) { q.id = d.next++; d.items.push(q); return q; }
export function names(d) { const m = new Map(); let n = 0, g = 0; turbs(d).forEach(q => m.set(q.id, q.ghost ? 'N' + pad(++g) : 'T' + pad(++n))); return m; }
const pad = n => (n < 10 ? '0' : '') + n;
export const move = (q, dx, dy) => { if (q.p) q.p = q.p.map(p => [r1(p[0] + dx), r1(p[1] + dy)]); else { q.x = r1(q.x + dx); q.y = r1(q.y + dy); } if (q.pad && q.pad.cx != null) { q.pad.cx = r1(q.pad.cx + dx); q.pad.cy = r1(q.pad.cy + dy); } };
export const centre = q => (q.p ? [q.p.reduce((s, p) => s + p[0], 0) / q.p.length, q.p.reduce((s, p) => s + p[1], 0) / q.p.length] : [q.x, q.y]);
