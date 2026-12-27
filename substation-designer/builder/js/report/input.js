/* What each report is written from: the design's facts, and its pictures. Loaded on the click of a report
   (app.js); the words are in report-schedule.js, report-lightning.js and report-facts.js beside the page. */

import { facts, showBay, bayParts } from './facts.js';
import { planOf, sidesOf, bayOf, sphereDrawn, sweepOf } from './drawn.js';
import { lightning } from './lightning.js';
import { camera } from './shots.js';
import { schedule, cableRuns } from '../schedule.js';
import { designations } from '../names.js';
import { mainGate } from '../perimeter.js';
import { landOf, bbox } from '../plot.js';
import { isTx } from '../windings.js';

const OUT = { s: [0, -1], n: [0, 1], e: [1, 0], w: [-1, 0] };
const COVER = 0.47;   // the cover's picture, low enough for the contents to stay under it
const tick = () => new Promise(r => setTimeout(r, 0));   // (between pictures, so the dialog's bar moves)

/* The side the site is come to from: the one its main gate is in, the south where there is none. */
function frontOf(S, d) {
  const g = mainGate(d), st = S.site, G = g && ((st.gates || []).find(q => q.id === g.id) || null);
  if (!G) return { k: 's', gate: null };
  const m = [(G.a[0] + G.b[0]) / 2, (G.a[1] + G.b[1]) / 2], b = bbox(landOf(d.site)), gap = { w: m[0] - b.x0, e: b.x1 - m[0], s: m[1] - b.y0, n: b.y1 - m[1] };
  return { k: Object.keys(gap).sort((a, c) => gap[a] - gap[c])[0], gate: m };
}
const beside = k => (k === 's' || k === 'n' ? 'e' : 's');
// Looked at from over the corner between the gate's side and the one beside it
const corner = (k, up) => { const a = OUT[k], b = OUT[beside(k)]; return [a[0] * 0.95 + b[0] * 0.7, a[1] * 0.95 + b[1] * 0.7, up]; };
const siteBox = (S, d, h) => { const b = bbox(S.site.fence && S.site.fence.length > 2 ? S.site.fence : landOf(d.site)); return [b.x0, b.x1].flatMap(x => [b.y0, b.y1].flatMap(y => [[x, y, 0], [x, y, h]])); };

/* ---- The fact sheet ---- */
export async function factSheet(app, input) {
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
  const cam = await camera(app);
  if (cam) try {
    const tall = Math.max(6, f.tall ? f.tall.h : 0, ...f.features.map(q => q.tall || 0)), box = siteBox(S, d, tall), one = q => (q.one ? near(q.at, S, front) : q.at);
    pics.cover = cam.take({ from: corner(front.k, 0.42), pts: box, room: [-0.96, 0.96, -0.76, 0.74], crop: COVER });
    await tick();
    // (one number to a kind of thing here: the plan has every one of them)
    pics.view = cam.take({ from: corner(front.k, 0.72), pts: box, room: [-0.94, 0.94, -0.9, 0.8], marks: F.map(q => ({ n: q.no, at: (q.one ? one(q) : [q.at[0]])[0] })) });
    await tick();
    const inside = f.yards.filter(y => y.indoor && f.box.get(y.id));
    if (inside.length) {
      const b = inside.map(y => f.box.get(y.id)), pts = b.flatMap(q => [q.x0, q.x1].flatMap(x => [q.y0, q.y1].flatMap(y => [[x, y, 0], [x, y, q.z1]])));
      pics.inside = cam.take({ from: corner(front.k, 1.3), pts, roofs: false, fov: 32, room: [-0.86, 0.86, -0.84, 0.84] });
      await tick();
    }
    const tx = Object.values(S.items).find(R => isTx(R.item.type));
    if (tx) {
      const q = f.box.get(tx.item.id), pts = [q.x0, q.x1].flatMap(x => [q.y0, q.y1].flatMap(y => [[x, y, 0], [x, y, q.z1]]));
      pics.tx = cam.take({ from: corner(front.k, 0.5), pts, fov: 34, room: [-0.8, 0.8, -0.82, 0.82] });
    }
  } finally { cam.close(); }
  Object.assign(input, { f, F, pics, front: { side: f.compass(...OUT[front.k]), gate: !!front.gate }, sides: sides.map(k => f.compass(...OUT[k])), bay: sb ? { name: sb.bay.name, kind: sb.bay.kind, yard: (S.yards.find(y => y.id === sb.yardId) || { yard: {} }).yard.name, parts: kinds.map((k, i) => ({ n: i + 1, key: k, name: parts.find(p => p.key === k).name, h: Math.max(...parts.filter(p => p.key === k).map(p => p.h)), many: parts.filter(p => p.key === k).length })) } : null });
}
// Of several alike, the one nearest whoever looks from the front
function near(at, S, front) { const o = OUT[front.k], b = OUT[beside(front.k)], v = p => p[0] * (o[0] + b[0]) + p[1] * (o[1] + b[1]); return [at.slice().sort((p, q) => v(q) - v(p))[0]]; }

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

