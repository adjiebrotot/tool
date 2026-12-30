/* Solar Farm Site Optimiser: what a site brings. Weather, heights and the map's no-go ground
 * come once for a boundary; a stored site has them with it. A source that is down is named,
 * and the rest carries on without it. */
import { S, emit, landBox, centre, changed } from './state.js';
import { stored, covering } from './stored.js';
import { plane, box, overpassQuery, parseOverpass, MIRRORS, inside, toSegment } from '../../../farm-kit/land.js';
import { fetchHeights, browserTile, toPlane, readSurvey, surveyGrid } from '../../../farm-kit/heights.js';
import { ask } from './engine.js';
import { pick } from './inputs.js';

const say = (k, state, why) => { S.data[k] = state; S.why[k] = why || ''; emit('data', k); };
const lonlat = pad => { const b = landBox(); if (!b) return null; const q = [[b[0] - pad, b[1] - pad], [b[2] + pad, b[1] - pad], [b[0] - pad, b[3] + pad], [b[2] + pad, b[3] + pad]].map(p => S.P.back(...p)); return [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))]; };
let turn = 0, have = { wx: '', h: '', osm: '' };
export const year = () => +pick('wxYear') || 2025;

/* Everything the land needs, asking only for what has changed. */
export async function gather(force) {
  const my = ++turn; if (!S.doc.rings.length) { have = { wx: '', h: '', osm: '' }; S.wx = S.h = S.map = null; S.data = { wx: 'none', h: 'none', osm: 'none' }; emit('data'); return; }
  const b = lonlat(0), key = covering(b), f = key ? await stored(key).catch(() => null) : null; if (my !== turn) return;
  await Promise.all([weather(f, my, force), heights(f, my, force), nogo(f, my, force)]);
}
async function weather(f, my, force) {
  const c = centre(), yr = year(), lo = f && f.yr === yr ? f.lon : +c[0].toFixed(2), la = f && f.yr === yr ? f.lat : +c[1].toFixed(2), key = [lo, la, yr, S.doc.site.zone, S.doc.sun ? S.doc.sun.name + S.doc.sun.G.length : ''].join(); if (have.wx === key && !force) return;
  let wx = f && f.yr === yr ? f.wx : null; if (!wx) { say('wx', 'wait'); try { wx = await globalThis.REW.weather({ lat: la, lon: lo, yr }); } catch (e) { if (my === turn) { S.wx = null; have.wx = ''; say('wx', 'fail', e.message); } return; } } if (my !== turn) return;
  have.wx = key; S.wx = { wx, site: { lat: la, lon: lo, yr, zone: S.doc.site.zone || (f && f.zone) || '' }, own: S.doc.sun ? sunOf(S.doc.sun) : null, stored: !!f };
  try { const r = await ask('site', { wx, site: S.wx.site, own: S.wx.own }); S.wx.ghi = r.ghi; S.wx.dif = r.dif; say('wx', 'ok'); emit('work', { data: true }); } catch (e) { S.wx = null; have.wx = ''; say('wx', 'fail', e.message); }
}
const sunOf = s => ({ t0: s.t0, step: s.step, plane: s.plane, G: s.G });
async function heights(f, my, force) {
  const b = landBox(), key = [...b.map(v => Math.round(v / 50)), S.P.e0, S.P.n0, S.P.zone, S.doc.survey ? S.doc.survey.pts.length + S.doc.survey.name : ''].join(); if (have.h === key && !force) return;
  let base = null, why = ''; if (f) base = toPlane(f.map, f.source, S.P, S.doc.rings, 300); else { say('h', 'wait'); try { const r = await fetchHeights(lonlat(300), browserTile); base = toPlane(r.mosaic, r.source, S.P, S.doc.rings, 300); } catch (e) { why = e.message || 'The height map did not answer.'; } } if (my !== turn) return;
  if (S.doc.survey) { const s = surveyGrid(S.doc.survey.pts, base, S.doc.rings, 300); if (s) base = s; }
  S.h = base; have.h = base ? key : ''; await ask('site', { h: base }); say('h', base ? 'ok' : 'fail', why); emit('work', { data: true });
}
/* What OpenStreetMap shows within 400 m of the land, kept with the design. */
async function nogo(f, my, force) {
  const b = landBox(), key = [...b.map(v => Math.round(v / 100)), S.P.e0, S.P.n0].join(); if (have.osm === key && !force) return; if (!force && S.doc.found.length && have.osm === '' && S.doc.foundFor === key) { have.osm = key; say('osm', 'ok'); return; }
  let list = null, why = ''; if (f) list = f.found; else { say('osm', 'wait'); const q = overpassQuery((([w, s, e, n]) => [s, w, n, e])(lonlat(400))); for (const u of MIRRORS) { try { const c = new AbortController(), t = setTimeout(() => c.abort(), 25000), r = await fetch(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: c.signal }); clearTimeout(t); if (my !== turn) return; if (!r.ok) { why = `OpenStreetMap’s server answered ${r.status}.`; continue; } list = parseOverpass(await r.json()).map(x => ({ ...x, r: x.r.map(l => l.map(p => S.P.to(...p).map(v => Math.round(v * 10) / 10))) })); break; } catch (e) { why = 'OpenStreetMap’s servers did not answer.'; } if (my !== turn) return; } }
  if (my !== turn) return; if (!list) { have.osm = ''; say('osm', 'fail', why); return; }
  const near = f && !(S.doc.site.lon === f.doc.site.lon && S.doc.site.lat === f.doc.site.lat) ? move(list, f) : list, w = [b[0] - 400, b[1] - 400, b[2] + 400, b[3] + 400];
  S.doc.found = near.filter(x => { const q = box(x.r); return q[0] < w[2] && q[2] > w[0] && q[1] < w[3] && q[3] > w[1]; }).sort((a, z) => away(a) - away(z)).slice(0, 400).map(({ id, k, half, line, name, r }) => ({ id, k, half, line, ...(name ? { name } : {}), r })); S.doc.foundFor = key; have.osm = key; say('osm', 'ok'); changed('osm', { silent: true });
}
function move(list, f) { const Q = plane(f.doc.site.lon, f.doc.site.lat); return list.map(x => ({ ...x, r: x.r.map(l => l.map(p => S.P.to(...Q.back(...p)))) })); }
/* How far a feature is from the land, roughly, so the nearest are kept when there are too many. */
function away(x) { let d = Infinity; for (const l of x.r) for (let i = 0; i < l.length; i += Math.max(1, l.length >> 5)) for (const R of S.doc.rings) { if (inside(R, ...l[i])) return 0; for (let k = 0, j = R.length - 1; k < R.length; j = k++) d = Math.min(d, toSegment(l[i][0], l[i][1], R[j], R[k])); } return d; }
export const forget = () => { have = { wx: '', h: '', osm: '' }; };

/* ── A place by name or coordinates ── */
export async function find(q) {
  const m = /^\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*([NS])?[\s,;]+([+-]?\d+(?:\.\d+)?)\s*°?\s*([EW])?\s*$/i.exec(q.replace(/−/g, '-')); if (m) { let a = +m[1], b = +m[3]; if (/s/i.test(m[2] || '')) a = -Math.abs(a); if (/w/i.test(m[4] || '')) b = -Math.abs(b); if (Math.abs(a) > 90 && Math.abs(b) <= 90) [a, b] = [b, a]; return Math.abs(a) <= 84 && Math.abs(b) <= 180 ? [{ name: `${a}, ${b}`, lat: a, lon: b }] : []; }
  const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=en&q=' + encodeURIComponent(q)); if (!r.ok) throw new Error('The place search did not answer.'); return (await r.json()).map(x => ({ name: x.display_name, lat: +x.lat, lon: +x.lon, box: x.boundingbox && x.boundingbox.map(Number) }));
}

/* ── Files ── */
/* Rings and points of a KML or GeoJSON file, in longitude and latitude. */
export function readShapes(text, name) {
  const rings = [], points = [], role = s => /^(Stations|Tables|Circuits|Other parts)$/.test(s) ? 'skip' : /kept?.?clear|exclu|no.?go/i.test(s) ? 'keep' : '', ring = (r, w) => { if (w !== 'skip') { r.role = w; rings.push(r); } }; if (/\.(geo)?json$/i.test(name) || /^\s*\{/.test(text)) {
    const go = (g, w = '') => { if (!g) return; if (g.type === 'FeatureCollection') g.features.forEach(f => go(f)); else if (g.type === 'Feature') { const q = g.properties || {}; go(g.geometry, role(q.part || q.name || q.Name || '')); } else if (g.type === 'GeometryCollection') g.geometries.forEach(q => go(q, w)); else if (g.type === 'Polygon') ring(g.coordinates[0], w); else if (g.type === 'MultiPolygon') g.coordinates.forEach(c => ring(c[0], w)); else if (g.type === 'LineString' && g.coordinates.length > 3) ring(g.coordinates, w); else if (g.type === 'Point') points.push(g.coordinates); }; go(JSON.parse(text));
  } else { const d = new DOMParser().parseFromString(text, 'application/xml'); if (d.querySelector('parsererror')) throw new Error('This file is not a KML or GeoJSON file.'); const co = e => e.textContent.trim().split(/\s+/).map(s => s.split(',').map(Number)).filter(p => p.length > 1 && p.every(isFinite)); const all = n => [...d.getElementsByTagNameNS('*', n)], named = e => { for (let q = e.parentNode, w; q && q.localName; q = q.parentNode) if (q.localName === 'Folder' || q.localName === 'Placemark') { const t = [...q.children].find(c => c.localName === 'name'); w = t ? role(t.textContent.trim()) : ''; if (w) return w; } return ''; }; for (const p of all('Polygon')) { const o = [...p.getElementsByTagNameNS('*', 'outerBoundaryIs')][0] || p, c = [...o.getElementsByTagNameNS('*', 'coordinates')][0]; if (c) ring(co(c), named(p)); } if (!rings.length) for (const l of all('LineString')) { const c = [...l.getElementsByTagNameNS('*', 'coordinates')][0], r = c && co(c); if (r && r.length > 3) ring(r, named(l)); } for (const p of all('Point')) { const c = [...p.getElementsByTagNameNS('*', 'coordinates')][0]; if (c) points.push(co(c)[0]); } }
  const shut = r => { const a = r.map(p => [p[0], p[1]]); const z = a[a.length - 1]; if (a.length > 3 && Math.abs(a[0][0] - z[0]) < 1e-9 && Math.abs(a[0][1] - z[1]) < 1e-9) a.pop(); a.role = r.role; return a; }; return { rings: rings.map(shut).filter(r => r.length > 2), points };
}
/* The reader's own sunlight: lines of a time and a value, W/m² flat or on the panels (C17). */
export function readSun(text, name) {
  const rows = []; let flat = true; for (const line of text.split(/\r?\n/)) { const c = line.split(/[,;\t]/).map(s => s.trim().replace(/^"|"$/g, '')); if (c.length < 2) continue; let s = c[0]; const m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})(.*)$/.exec(s); if (m) s = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}${m[4]}`; s = s.trim().replace(' ', 'T'); if (/T\d{2}:\d{2}/.test(s) && !/(Z|[+-]\d{2}:?\d{2})$/.test(s)) s += 'Z'; const t = Date.parse(s), v = parseFloat(c[1]); if (!isFinite(t)) { if (/plane|poa|tilt|panel/i.test(line)) flat = false; continue; } rows.push([t, isFinite(v) ? v : null]); }
  if (rows.length < 100) throw new Error('No sunlight record found. Each line needs a time and a value in W/m².'); rows.sort((a, b) => a[0] - b[0]); const gaps = new Map(); for (let i = 1; i < rows.length; i++) { const g = Math.round((rows[i][0] - rows[i - 1][0]) / 60000); if (g > 0) gaps.set(g, (gaps.get(g) || 0) + 1); } const step = [...gaps].sort((a, b) => b[1] - a[1])[0][0]; if (step > 60 || 60 % step) throw new Error(`Its steps are ${step} minutes. Use 5, 10, 15, 30 or 60.`);
  const t0 = rows[0][0], n = Math.round((rows[rows.length - 1][0] - t0) / 60000 / step) + 1, G = new Array(n).fill(null); for (const [t, v] of rows) { const i = Math.round((t - t0) / 60000 / step); if (i >= 0 && i < n) G[i] = v == null ? null : Math.max(0, Math.round(v * 10) / 10); }
  return { name, t0, step, G, plane: flat ? 'flat' : 'panel' };
}
export { readSurvey };
