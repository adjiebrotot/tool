/* Solar Farm Site Optimiser: the design being worked on, and what follows from it.
 *
 * doc holds what the reader drew and chose beyond the plain fields. Places are metres on the
 * land's own plane (P), rounded to a centimetre. The rows and stations the tool places are not
 * kept: they are worked out again from the fields, doc.pick and doc.gone (section 11.5). */
import { plane, box, centroid } from '../../../farm-kit/land.js';
import { readJob, readPick, putPick, put, num, on as isOn, pick as pickField, pitchOf, coverOf, startTilt, el } from './inputs.js';
import { Undo, debounce } from '../../../farm-kit/builder-shell.js';

export const blank = () => ({ v: 1, site: null, rings: [], keep: [], found: [], off: [], offKinds: [], grid: null, parts: [], gone: [], works: [], lines: [], pick: null, price: {}, sun: null, survey: null, next: 1, qs: null });
export const S = { doc: blank(), P: null, job: null, pick: null, fig: null, land: null, wx: null, h: null, box: null, map: null, sel: new Set(), view: 'map', data: { wx: 'none', h: 'none', osm: 'none' }, why: {}, busy: false, searching: false, stale: false, results: null };
const subs = new Map();
export const on = (names, f) => { for (const n of names.split(' ')) { if (!subs.has(n)) subs.set(n, []); subs.get(n).push(f); } };
export const emit = (n, ...a) => { for (const f of subs.get(n) || []) f(...a); };
export const r2 = v => Math.round(v * 100) / 100, pt = p => [r2(p[0]), r2(p[1])];
export const newId = k => k + S.doc.next++;
export const lat = () => S.doc.site ? S.doc.site.lat : -30;

/* ── The place ── A new plane when the land is somewhere else. */
export function setSite(lon, la, zone) { S.doc.site = { lon: +lon.toFixed(3), lat: +la.toFixed(3), zone: zone || zoneFor(lon) }; S.P = plane(S.doc.site.lon, S.doc.site.lat); }
/* The clock the evening hours are read on: the reader's own zone near home, else the longitude's hour. */
function zoneFor(lon) { try { if (Math.abs(-new Date().getTimezoneOffset() / 60 - lon / 15) <= 1.6) return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* the longitude's */ } return ''; }
export const landBox = () => S.doc.rings.length ? box(S.doc.rings) : null;
export const farGrid = () => { const b = landBox(), g = S.doc.grid; return !!(b && g && (g.x < b[0] - 600 || g.x > b[2] + 600 || g.y < b[1] - 600 || g.y > b[3] + 600)); };
export function centre() { const r = S.doc.rings; if (!r.length) return S.doc.site ? [S.doc.site.lon, S.doc.site.lat] : null; const c = centroid(r[0]); return S.P.back(...c); }

/* ── Saving ── The page's Persist keeps the fields and doc together. */
let persist = null; export const setPersist = p => { persist = p; }; export const getPersist = () => persist;
export const save = () => S.doc;
export function restore(d) { S.doc = tidy(d); S.P = S.doc.site ? plane(S.doc.site.lon, S.doc.site.lat) : null; S.sel.clear(); }
/* What a file, a link or an older version brings, made whole. */
export function tidy(d) {
  const o = { ...blank(), ...(d && typeof d === 'object' ? d : {}) }, arr = k => { if (!Array.isArray(o[k])) o[k] = []; }; ['rings', 'keep', 'found', 'off', 'offKinds', 'parts', 'gone', 'works', 'lines'].forEach(arr);
  const ok = r => Array.isArray(r) && r.length > 2 && r.every(p => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])); o.rings = o.rings.filter(ok); o.keep = o.keep.filter(k => k && ok(k.r)); o.works = o.works.filter(w => w && (ok(w.r) || (Array.isArray(w.line) && w.line.length > 1))); o.parts = o.parts.filter(p => p && p.kind && (isFinite(p.x) || Array.isArray(p.line)));
  if (!o.site || !isFinite(o.site.lat) || !isFinite(o.site.lon)) { o.site = null; if (o.rings.length || o.grid) { o.rings = []; o.grid = null; o.keep = []; o.found = []; o.parts = []; o.works = []; } }
  if (o.grid && !(isFinite(o.grid.x) && isFinite(o.grid.y))) o.grid = null; let n = +o.next || 1; for (const x of [...o.keep, ...o.parts, ...o.works, ...o.lines]) { const m = /(\d+)$/.exec(x.id || ''); if (m) n = Math.max(n, +m[1] + 1); } o.next = n; if (!o.price || typeof o.price !== 'object') o.price = {}; return o;
}
/* Undo keeps what is heavy and rarely changes by reference, out of its text. */
const heavy = [], ref = v => { if (!v || (Array.isArray(v) && !v.length)) return null; let i = heavy.indexOf(v); if (i < 0) i = heavy.push(v) - 1; return i; };
export const undo = new Undo(() => { const b = persist ? { f: persist.collect() } : {}, { found, sun, survey, ...d } = S.doc; return JSON.stringify({ ...b, d, h: [ref(found), ref(sun), ref(survey)] }); },
  t => { const o = JSON.parse(t), [a, b, c] = o.h; const d = { ...o.d, found: a == null ? [] : heavy[a], sun: b == null ? null : heavy[b], survey: c == null ? null : heavy[c] }, was = S.doc; persist.load({ __fields: o.f, __extra: '' }); S.doc = d; S.P = d.site ? plane(d.site.lon, d.site.lat) : null; persist.schedule(); emit('restored', was); }, () => emit('undo'));

/* ── After any change ── */
export function refresh() { S.job = readJob(S.doc, lat()); S.pick = readPick(S.doc, S.job); return S; }
/* tag: a run of changes of one kind is one step back. quiet: nothing new to work out. */
export function changed(tag, o = {}) {
  if (o.pick) S.doc.pick = { ...(S.doc.pick || {}), ...o.pick }; refresh(); sync(); if (persist) persist.schedule(); if (!o.silent) undo.mark(tag); emit('change', o); if (!o.quiet) emit('work', o); sought();
}
/* The search's own question: when it differs from the last one answered, Optimise has more to say. */
const ask = (land = S.job.land) => { const j = S.job, { cover, ratio, tilt, ...D } = j.D; return JSON.stringify([D, j.C, j.M, j.L, j.S, j.P, j.E, j.K, j.battery, j.roads, land, j.works, isOn('lockCover') && cover, isOn('lockRatio') && ratio, isOn('lockTilt') && tilt, S.doc.parts.filter(p => p.lock).map(p => [p.id, p.x, p.y, p.turn]), !!S.doc.sun, !!S.doc.survey]); };
/* The same question with whatever OpenStreetMap has answered so far left aside: an AI link asks it of a stored site. */
export const question = () => ask({ ...S.job.land, found: null });
let answered = null; export function settle() { answered = S.job ? ask() : null; S.stale = false; emit('stale'); }
/* An opened design is up to date while its data loads: held is the question it came with. */
let held = null; export function hold() { settle(); held = question(); }
export function release() { const q = held; held = null; if (q == null) return; if (question() === q) settle(); else unsettle(); }
export function unsettle() { held = null; answered = null; sought(); }
export function sought() { if (held != null) return; const v = !!(S.doc.rings.length && (answered == null || ask() !== answered)); if (v !== S.stale) { S.stale = v; emit('stale'); } }

/* Fields that show one figure two ways, and rows that belong to a choice. */
export function sync(from) {
  const j = S.job, D = j.D, p = S.pick, m = p.mount; if (from === 'pitch') put('cover', +coverOf(D, m, Math.max(1, parseFloat(el('pitch').value) || 8.5)).toFixed(2)); if (from !== 'pitch') put('pitch', +pitchOf(D, m, num('cover')).toFixed(2));
  if (from !== 'gridMW2') put('gridMW2', el('gridMW').value); const show = (id, v) => { const e = el(id); if (e) e.hidden = !v; }, most = pickField('goal') === 'most', b = pickField('battery');
  show('goalSet', !most); show('goalMost', most); show('batSet', b !== 'none'); const bw = el('batSet').querySelector('.field-cols'); if (bw) bw.hidden = b !== 'set'; show('albRow', D.panel === 'all' || D.panels[D.panel].back > 0); show('tiltRow', D.mount !== 'track' && m !== 'track'); show('turnRow', D.mount === 'track' || D.mount === 'all'); show('lockTiltRow', D.mount !== 'track'); show('digRows', isOn('dig')); show('leaveRow', pickField('digRule') === 'even'); show('ownRows', isOn('ownOn'));
}
export { putPick, startTilt };

/* ── Choosing ── */
export function choose(ids, add) { const n = add ? new Set(S.sel) : new Set(); for (const i of [].concat(ids || [])) if (add && n.has(i)) n.delete(i); else n.add(i); const a = [...n], b = [...S.sel]; if (a.length === b.length && a.every((v, i) => v === b[i])) return; S.sel = n; emit('sel'); }
export const only = () => S.sel.size === 1 ? [...S.sel][0] : null;
export const saveSoon = debounce(() => persist && persist.save(), 300);
