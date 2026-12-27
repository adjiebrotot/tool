/* What each report is written from: the design's facts, and its pictures. Loaded on the click of a report
   (app.js); the words are in report-schedule.js, report-lightning.js and report-facts.js beside the page. */

import { facts, showBay, bayParts } from './facts.js';
import { apart } from './apart.js';
import { planOf, sidesOf, bayOf, sphereDrawn, sweepOf } from './drawn.js';
import { lightning } from './lightning.js';
import { camera } from './shots.js';
import { schedule, cableRuns } from '../schedule.js';
import { designations } from '../names.js';
import { mainGate } from '../perimeter.js';
import { landOf, bbox } from '../plot.js';

const OUT = { s: [0, -1], n: [0, 1], e: [1, 0], w: [-1, 0] };
const WIDE = 0.46;    // how high, for its width, a picture is that shares its row with another
const COVER = 0.47;   // the cover's picture, low enough for the contents to stay under it
const tick = () => new Promise(r => setTimeout(r, 0));   // (between pictures, so the dialog's bar moves)

/* The side the site is come to from: the one its main gate is in, the south where there is none. */
function frontOf(S, d) {
  const g = mainGate(d), st = S.site, G = g && ((st.gates || []).find(q => q.id === g.id) || null);
  if (!G) return { k: 's', gate: null };
  const m = [(G.a[0] + G.b[0]) / 2, (G.a[1] + G.b[1]) / 2], b = bbox(landOf(d.site)), gap = { w: m[0] - b.x0, e: b.x1 - m[0], s: m[1] - b.y0, n: b.y1 - m[1] };
  return { k: Object.keys(gap).sort((a, c) => gap[a] - gap[c])[0], gate: m };
}
const beside = k => (k === 's' || k === 'n' ? 'e' : 's'), back = k => ({ s: 'n', n: 's', e: 'w', w: 'e' })[k];
// Looked at from over the corner between the gate's side and the one beside it
const corner = (k, up, t = 1) => { const a = OUT[k], b = OUT[beside(k)]; return [a[0] * 0.95 + b[0] * 0.7 * t, a[1] * 0.95 + b[1] * 0.7 * t, up]; };
const siteBox = (S, d, h) => { const b = bbox(S.site.fence && S.site.fence.length > 2 ? S.site.fence : landOf(d.site)); return [b.x0, b.x1].flatMap(x => [b.y0, b.y1].flatMap(y => [[x, y, 0], [x, y, h]])); };

/* ---- The fact sheet ---- */
export async function factSheet(app, input, at = () => {}) {
  const { S, d } = app, f = facts(app), F = f.features.map((q, i) => ({ ...q, no: i + 1 })), front = frontOf(S, d), pics = {};
  const marks = F.map(q => ({ n: q.no, at: q.mid, one: q.one }));
  pics.plan = planOf(S, d, { marks });
  await tick();
  const side = F.filter(q => !['road', 'ner', 'aux', 'gate', 'dg', 'zig'].includes(q.key)).map(q => ({ n: q.no, at: q.at, h: q.h }));
  const sides = [front.k, beside(front.k)], word = k => 'Seen from the ' + f.compass(...OUT[k]);
  if (S.prims.some(q => q.L !== 'tl' && q.L !== 'site')) pics.sides = sidesOf(S, d, sides, { marks: side, name: word });
  await tick();
  const sb = showBay(S), parts = sb ? bayParts(S, sb, f.box) : [], kinds = [...new Set(parts.map(p => p.key))];
  if (sb) pics.bay = bayOf(S, d, sb.id, { marks: parts.map(p => ({ n: kinds.indexOf(p.key) + 1, x: p.x, h: p.h })), man: true });
  await tick();
  const o = OUT[front.k], q = OUT[beside(front.k)], special = apart(S, d, f, p => p[0] * (o[0] + q[0]) + p[1] * (o[1] + q[1]));
  const cam = await camera(app);
  // (the 3D pictures take most of the time)
  let done = 0; const next = () => { at(++done / (F.length + special.length + 2)); return tick(); };
  if (cam) try {
    const tall = Math.max(6, f.tall ? f.tall.h : 0, ...f.features.map(q => q.tall || 0)), box = siteBox(S, d, tall);
    // From over the four corners of a thing, the one the reader sees the site from first
    const round = up => [[front.k, 1], [front.k, -1], [back(front.k), 1], [back(front.k), -1]].map(([k, t]) => corner(k, up, t)), about = ids => ids.map(id => f.box.get(id)).filter(Boolean).flatMap(b => [b.x0, b.x1].flatMap(x => [b.y0, b.y1].flatMap(y => [[x, y, 0], [x, y, b.z1]])));
    pics.cover = cam.take({ from: corner(front.k, 0.42), pts: box, room: [-0.96, 0.96, -0.76, 0.74], crop: COVER });
    await next();
    // The whole site once for each thing on it, with that thing lit (a site deeper than it is wide from further round, to fill the picture)
    const X = box.map(p => p[0]), Y = box.map(p => p[1]), across = Math.max(...X) - Math.min(...X), deep = Math.max(...Y) - Math.min(...Y), turn = (/[ew]/.test(front.k) ? across / deep : deep / across) > 1.3 ? 1.35 : 0.45;
    const seen = await cam.each({ from: corner(front.k, 0.7, turn), pts: box, room: [-0.97, 0.97, -0.9, 0.9], crop: 0.52, px: 760 }, F.map(q => q.ids), next);
    F.forEach((q, i) => { q.pic = seen[i]; });
    // (those in a building last: its roof is taken off for them)
    for (const q of special.slice().sort((a, b) => !!a.inside - !!b.inside)) {
      const pts = about(q.glow), wide = q.glow.length > 1;
      q.pic = cam.take({ from: round(q.inside ? 1.2 : wide ? 0.7 : 0.45), pts, glow: q.glow, roofs: !q.inside, fov: 34, room: wide ? [-0.86, 0.86, -0.72, 0.72] : [-0.72, 0.72, -0.68, 0.68], crop: WIDE, px: 1000 });
      await next();
    }
    const tx = f.tx[0];
    if (tx) pics.tx = cam.take({ from: round(0.5), pts: about([tx.id]), glow: [tx.id], fov: 34, room: [-0.8, 0.8, -0.82, 0.82] });
  } finally { cam.close(); }
  Object.assign(input, { f, F, special, pics, front: { side: f.compass(...OUT[front.k]), gate: !!front.gate }, sides: sides.map(k => f.compass(...OUT[k])), bay: sb ? { name: sb.bay.name, kind: sb.bay.kind, yard: (S.yards.find(y => y.id === sb.yardId) || { yard: {} }).yard.name, parts: kinds.map((k, i) => ({ n: i + 1, key: k, name: parts.find(p => p.key === k).name, h: Math.max(...parts.filter(p => p.key === k).map(p => p.h)), many: parts.filter(p => p.key === k).length })) } : null });
}

/* ---- The lightning protection report ---- */
export async function lightningReport(app, input) {
  const { S, d } = app, f = facts(app), L = lightning(app), front = frontOf(S, d), pics = {};
  await tick();
  pics.idea = sphereDrawn();
  pics.plan = planOf(S, d, { rs: true });
  pics.sweep = sweepOf(L);
  await tick();
  // One section for each switchyard: the bay the sphere reaches most, or the one that shows the most
  const cuts = [];
  L.yards.slice(0, 3).forEach((y, i) => {
    const id = L.worst[i] || (S.bays.filter(b => b.yardId === y.id && b.placed.length && !b.F.inline).sort((a, b) => b.placed.length - a.placed.length)[0] || {}).id;
    const pic = id && bayOf(S, d, id, { rs: true });
    if (pic) cuts.push({ yard: y.name, bay: (S.bays.find(b => b.id === id) || { bay: {} }).bay.name, reached: !!L.worst[i], pic });
  });
  await tick();
  const cam = await camera(app);
  if (cam) try {
    const tall = Math.max(8, ...L.levels) + 3;
    pics.cover = cam.take({ from: corner(front.k, 0.55), pts: siteBox(S, d, tall), rs: true, room: [-0.96, 0.96, -0.76, 0.74], crop: COVER });
  } finally { cam.close(); }
  Object.assign(input, { f, L, pics, cuts });
}

/* ---- The schedule ---- */
export async function scheduleReport(app, input) {
  const { S, d } = app, f = facts(app), names = designations(d), pics = {};
  // (each bay's tag stands at its outer end, clear of its equipment)
  const labels = S.bays.filter(b => !b.indoor && names.bays[b.id]).map(b => { const xs = b.placed.map(R => +R.el.x || 0), x = xs.length ? (Math.max(...xs) > -Math.min(...xs) ? Math.max(...xs) + 4 : Math.min(...xs) - 4) : 6; return { at: b.F.toWorld([x, 0, 0]), text: '=' + names.bays[b.id].replace(/^=/, '') }; });
  if (S.prims.length) pics.plan = planOf(S, d, { labels });
  Object.assign(input, { f, tagged: labels.length, rows: schedule(S, d), cables: cableRuns(S, d), devs: ((S.dev && S.dev.list) || []).map(g => ({ no: g.no, why: g.why || '', by: g.by || '', date: g.date || '', found: g.found.map(c => ({ title: c.title, text: c.text, ref: c.ref || '' })) })), pics,
    bays: S.bays.map(b => ({ tag: names.bays[b.id] || '', name: b.bay.name, yard: (S.yards.find(y => y.id === b.yardId) || { yard: { name: '' } }).yard.name })).sort((a, b) => a.tag.localeCompare(b.tag, 'en', { numeric: true })) });
}

