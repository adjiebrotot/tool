/* Solar Farm Site Optimiser: what the drawings, the 3D picture and the yield report read. One place turns the design on the
 * page into plain figures and words, so every document says the same thing. */
import { S } from './state.js';
import { num, txt, pick, on } from './inputs.js';
import { number } from './sheets.js';
import { fmt } from './dom.js';
import { tableSize } from './items.js';
import { sizeOf, outlineOf, isTable, isStation, across } from '../../sf-layout.js';
import { PART } from './parts/index.js';

export const VERSION = '1.0', PAGE = 'tool.adjiebrotots.com/solar-farm-optimiser';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dayText = iso => { const [y, m, d] = String(iso || '').split('-').map(Number); return y && m && d ? `${d} ${MONTHS[m - 1]} ${y}` : ''; };
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const isoDate = () => txt('sheetDate') || today();
export const project = () => txt('project') || S.doc.name || txt('siteName') || 'Solar farm';
export const siteText = () => txt('siteName') || placeText(), placeText = () => { const s = S.doc.site; return s ? `${Math.abs(s.lat).toFixed(3)}° ${s.lat < 0 ? 'S' : 'N'}, ${Math.abs(s.lon).toFixed(3)}° ${s.lon < 0 ? 'W' : 'E'}` : ''; };
export const MOUNT = { track: 'Trackers, one panel wide', fixed: 'Fixed tables', ew: 'East-west tables' };
/* One table's outline, hand-placed ones of another kind included. */
export function sizes() { const T = S.fig.T, base = tableSize(), odd = new Map((T.kinds || []).map(k => [k[0], sizeOf({ kind: k[1], tilt: k[2] }, S.job)])); return j => odd.get(j) || base; }
/* The bearing of true north on a grid drawing, clockwise: small, but a drawing says it. */
export const lossName = k => ({ panels: 'Panels: spread, first light, label' })[k];

/* Everything placed that is neither table, station nor circuit. */
function extras() {
  const out = [], f = S.fig; for (const s of f.stations) if (s.bat) out.push({ kind: 'Battery at a station', ring: outlineOf({ kind: 'station', x: s.bat.x, y: s.bat.y, padW: s.bat.w, padL: s.bat.l, turn: s.bat.turn }, S.job), at: [s.bat.x, s.bat.y] });
  if (f.pick.battery && f.pick.battery.place === 'grid' && S.doc.grid && !f.over.none) { /* stands inside the grid connection's own ground */ }
  for (const p of S.doc.parts) { if (isTable(p.kind) || isStation(p.kind) || p.kind === 'string') continue; const n = (PART[p.kind] || {}).name || p.kind; if (p.line) out.push({ kind: n, line: p.line, fence: p.kind === 'fence', road: p.kind === 'road' && (p.width || 5), c: p.kind === 'fence' ? '#444' : p.kind === 'cable' ? '#b4500f' : '#8a6d3b', dash: p.kind === 'fence' ? '2.4 0.8 0.4 0.8' : p.kind === 'cable' ? '4 1' : undefined }); else out.push({ kind: n, name: p.name || n, ring: outlineOf(p, S.job), at: [p.x, p.y + sizeOf(p, S.job)[1] / 2] }); }
  return out;
}
export function facts() {
  const f = S.fig, D = S.job.D, p = f.pick, m = p.mount, l = f.land, b = p.battery, sum = f.T.kw.reduce((a, k) => a + k, 0) / 1000, rows = [['Panels', D.panels[p.panel].name], ['Mounting', m === 'fixed' ? `Fixed, ${fmt(p.tilt)}°` : m === 'ew' ? `East-west, ${fmt(p.tilt)}° each way` : 'Trackers, one panel wide'], [`${m === 'track' ? 'Tracker t' : 'T'}ables, ${D.table.L.toFixed(2)} × ${tableSize()[m === 'fixed' ? 1 : 0].toFixed(2)} m`, fmt(f.tables)], ['Panels, DC MW', sum.toFixed(2)], [f.stations.some(s => s.kind === 'string') || p.inv === 'string' ? 'Transformer stations' : 'Inverter stations', fmt(f.stations.length)], ['Grid limit, MW', D.gridMW ? fmt(D.gridMW, 1) : 'None set'], ['Row spacing, m', f.pitch.toFixed(2)], ['Ground covered by panels', fmt(f.cover, 1) + '%']];
  if (b) rows.push(['Battery', `${fmt(b.mw, 1)} MW, ${fmt(b.mwh, 0)} MWh`]); rows.push(['Land within the boundary, ha', l.drawn.toFixed(1)], ['Land clear for panels, ha', l.ha[1].toFixed(1)]); return rows;
}
const words = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
const surveyed = () => S.h && S.h.source.key === 'survey';
const heightWords = () => { const s = S.h.source; return surveyed() ? 'the survey points loaded by the user' : `${s.name}, an open map ${s.native ? `of about ${s.native} m` : ''}`.trim(); };
function planNotes(grid, every) {
  const f = S.fig, m = f.pick.mount, R = S.job.roads, P = f.posts, n = [];
  if (S.doc.qs) n.push('This is an example layout to show what the tool draws. It is not the real farm and it is not for construction.'); else n.push('Concept layout for comparing designs. It is not for construction.');
  n.push(`Coordinates: ${S.P.name}, metres. Grid crosses every ${fmt(grid)} m. ${Math.abs(S.P.turn) < 0.05 ? 'North is grid north, which is true north here.' : `North is grid north; true north is ${Math.abs(S.P.turn).toFixed(1)}° ${S.P.turn < 0 ? 'west' : 'east'} of it.`}`);
  n.push('Boundary as the user drew or imported it, not from a land title. Bearings are grid bearings.');
  if (S.h) n.push(`Existing contours every ${fmt(every, every < 1 ? 1 : 0)} m from ${heightWords()}.${surveyed() ? '' : ' They are not a survey.'}`); else n.push('No heights were loaded, so no levels are shown.');
  n.push(`Hatched ground is kept clear: the user’s own areas, features found on OpenStreetMap, ${fmt(S.job.land.clear)} m along the boundary${f.land.ha[3] > 0.05 ? ' and ground too steep' : ''}. Land the map does not show as unusable must be checked on site.`);
  if (m === 'track') n.push(`Trackers run north to south and turn east to west, up to ${fmt(S.job.D.limit)}° each way.${P && S.h ? ` Each table stands at its own height, so its posts show between ${P.lo.toFixed(2)} and ${P.hi.toFixed(2)} m.` : ''}`); else if (m === 'fixed') n.push(`Fixed tables run east to west and face the equator at ${fmt(f.pick.tilt)}°.`); else n.push(`Tables run north to south, with panels facing east and west at ${fmt(f.pick.tilt)}°.`);
  if (R) n.push(m === 'track' || m === 'ew' ? `Clear roads: ${fmt(R.road)} m between each pair of tables, ${fmt(R.blockRoad)} m extra after every ${fmt(R.block)} rows.` : `Clear roads: ${fmt(R.blockRoad)} m after every ${fmt(R.block)} tables.`);
  n.push('Circuits are drawn along their route. Trench positions, cable protection and earthing are not designed.'); if (S.h) n.push(`Finished levels and volumes are on drawing ${number('cut')}.`); n.push(`Drawing practice: ${STD().note}.`); return n;
}
function cutNotes(grid, every) {
  const s = S.h.source, J = S.job.S, dig = S.fig.soil.dug, n = [`Coordinates: ${S.P.name}. Contours every ${fmt(every, every < 1 ? 1 : 0)} m, existing thin and dashed, finished thick where the ground changes.`];
  n.push(surveyed() ? `Heights come from ${heightWords()}. Between the points the ground is interpolated.` : `Heights come from ${heightWords()}. They are not a survey, and can be out by a few metres. Digging decided on them is a guide, and the volumes on this sheet should be read as a range of ±25% on rolling ground, wider on flat ground.`);
  n.push(dig ? 'The layout trims the ground under the tables only where that pays for itself in posts or sunlight. Everything else is left as it is.' : 'Cut and fill for the layout is off, so only level pads and the user’s own earthworks are shown.');
  n.push(`Pads are level. Batters are 1 in ${fmt(J.batter)}. Pad levels are set so that cut equals fill unless the user set them.`); n.push('Volumes are measured surface to surface on a fine grid.');
  n.push(`Soil left after compacting is ${J.pack.toFixed(2)} of the volume dug. Topsoil is stripped ${J.strip.toFixed(2)} m deep, put back, and not counted in cut and fill.`); n.push('Not included: rock, unsuitable soil, drainage, trenches, access tracks and post foundations.'); n.push('In Detail A and the sections, C is cut and F is fill, in metres.'); n.push(`Drawing practice: ${STD().note}.`); return n;
}
let std = null; export const setStandards = s => { std = s; }; const STD = () => std[txt('standard') || pick('standard')] || std.iso;

/* The drawings' model. */
export function drawModel() {
  const f = S.fig, D = S.job.D, m = f.pick.mount, g = S.doc.grid, b = S.land || f.land, K = S.job.K, P = f.posts || {}, R = S.job.P, half = m === 'track' ? D.limit : f.pick.tilt, bx = S.doc.rings, far = g && bx.length ? (() => { let d = Infinity; for (const r of bx) for (const p of r) d = Math.min(d, Math.hypot(p[0] - g.x, p[1] - g.y)); return d > 1500; })() : false;
  const [gw, gl] = g ? sizeOf({ kind: 'grid', ...g }, S.job) : [0, 0], W = m === 'fixed' ? D.table.W : D.table.W, w = num('contourEvery') || 1;
  return { P: S.P, h: S.h, fig: f, rings: bx, land: b, grid: g && !far ? { x: g.x, y: g.y, w: gw, l: gl } : null, mw: D.gridMW || f.pac, kv: num('gridKV') || K.kv, extras: extras(), size: sizes(), clear: [...S.job.land.keep.flatMap(k => k.r.map(r => ({ r }))), ...S.job.land.found.filter(q => q.on).flatMap(q => q.r.map(r => ({ r, line: q.line })))], soil: S.job.S, facts: facts(), every: w, scale: pick('sheetScale') === 'auto' ? 0 : +pick('sheetScale'), paper: pick('paper'), std: pick('standard'), roads: S.job.roads,
    row: { mount: m, W, L: D.table.L, rows: m === 'fixed' ? D.table.rows || 1 : 1, tilt: f.pick.tilt || 0, turn: half, pitch: f.pitch, side: (S.doc.site ? S.doc.site.lat : -30) < 0 ? 1 : -1, lo: P.lo || R.lo, hi: P.hi || R.hi, usual: R.usual, n: R.n, gap: R.gap, name: m === 'track' ? 'Tracker tables' : m === 'fixed' ? 'Fixed tables' : 'East-west tables' },
    notes: { plan: planNotes, cut: cutNotes }, meta: { owner: '', project: project(), site: siteText(), title: txt('sheetTitle') || 'Solar farm layout', designed: txt('designed'), drawn: 'Site Optimiser', checked: txt('checked'), date: isoDate(), status: txt('status') || 'CONCEPT', no: number('plan'), cutNo: number('cut'), rev: txt('revision') || 'A' } };
}

/* What the 3D view adds to the drawings' model: how each kind of table is built, and the solids that stand on their own pads. */
export function solidModel() {
  const d = drawModel(), f = S.fig, J = S.job, D = J.D, side = d.row.side, base = { mount: f.pick.mount, tilt: f.pick.tilt || 0 }, odd = new Map((f.T.kinds || []).map(k => [k[0], { mount: k[1] === 'block' ? base.mount : k[1], tilt: k[2] || (k[1] === 'ew' ? 10 : 20) }])), kinds = new Map(), one = q => { const key = q.mount + ',' + q.tilt; if (!kinds.has(key)) kinds.set(key, { key, ...q, W: D.table.W, L: D.table.L, rows: q.mount === 'fixed' ? D.table.rows || 1 : 1, side }); return kinds.get(key); }, solids = [];
  const put = (p, kind, o = {}) => { const part = PART[kind]; if (!part || !part.solid) return; const wl = sizeOf({ ...p, kind }, J), shapes = part.solid(p, wl, J); if (shapes.length) solids.push({ x: p.x, y: p.y, turn: p.turn || 0, z: o.z, shapes, kit: part.kit ? part.kit(p, wl, J) : [], pad: wl[0] > 3 ? wl : null, marker: o.marker }); };
  f.stations.forEach(s => { put(s, s.kind === 'transformer' ? 'transformer' : 'station', { z: s.made }); if (s.bat) { const b = s.bat; solids.push({ x: b.x, y: b.y, turn: b.turn || 0, z: s.made, shapes: PART.battery.solid(b, [b.w, b.l]), kit: PART.battery.kit(b, [b.w, b.l]), pad: [b.w, b.l] }); } }); if (d.grid) put(S.doc.grid, 'grid', { z: f.gridLevel, marker: true }); if (f.pick.battery && f.pick.battery.place === 'grid' && d.grid) { const [w, l] = sizeOf({ kind: 'yard', mwh: f.pick.battery.mwh }, J), g = S.doc.grid, c = S.doc.rings[0], mx = c ? c.reduce((a, p) => a + p[0], 0) / c.length : g.x, dir = mx < g.x ? 1 : -1; solids.push({ x: g.x + dir * (d.grid.w / 2 + w / 2 + 6), y: g.y, turn: 0, shapes: PART.yard.solid({ mwh: f.pick.battery.mwh }, [w, l]), kit: PART.yard.kit({}, [w, l]), pad: [w, l] }); }
  for (const p of S.doc.parts) { if (isTable(p.kind) || isStation(p.kind) || p.line) continue; put(p, p.kind); } return { ...d, features: J.land.found, side, posts: { n: J.P.n, gap: J.P.gap, usual: J.P.usual }, kindOf: j => one(odd.get(j) || base), solids };
}
export { across };
