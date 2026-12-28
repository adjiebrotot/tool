/* The drawing sheet: a view of the scene (plan, section through a bay, or a yard elevation) laid
   on an ISO A-size sheet at a standard scale, with its frame and zone marks (ISO 5457), title
   block (ISO 7200), dimensions (ISO 129), centre lines, labels, legend and notes. Everything is
   in paper millimetres; the model is in metres, so a model length L draws as L * 1000 / scale.

   draw(S, design, view, opts) gives { svg, map } where map turns model to paper and back, for
   the pointer. opts.print draws for a file: black on white, line weights in millimetres, no
   pick targets. opts.rs draws the rolling sphere over the view (rolling.js): the zone it
   shields, and in red what it reaches. The view 'sld' is the single line diagram (sld.js), on
   the same sheet, not to scale. */

import { project, bboxOf, below } from './project.js';
import { SCHEMES, isEnd, isFree, findAny } from './model.js';
import { STATUS, statusMap, usedStatuses } from './status.js';
import { idsOf } from './findings.js';
import { foundWords } from './findwords.js';
import { marksSvg, marksOn, piecesOf, INKS } from './marks.js';
import { cutLine, cutOf, revsOf, notesOn, sideOf } from './sheetset.js';
import { DEFS, stateTag, bayQuantity } from './library.js';
import { footprint } from './checks.js';
import { itemFoot } from './rules.js';
import { designations } from './names.js';
import { sldScene, sldSvg, sldKey, SLD_FS_MIN, SLD_TS_MAX, ratingTextOf } from './sld.js';
import { eqTag } from './names.js';
import { PERIMETER } from './perimeter.js';
import { wallsOf } from './noisewalls.js';
import { pip } from './plot.js';
import { partName, ROLE, roleOf, gearOf } from './indoor.js';
import { devices } from './hybrid.js';
import { rsGeom, rsRuns } from './rolling.js';
import { styleOf, say, caps, len, ftin, level as levelText, dateText, scaleText, scalesFor, limits, pen, greyOf, mix, SCALES_METRIC, sheetLabel } from './drawstyle.js';

// ISO 216 A sizes and, for a sheet to ASME Y14.1, the ANSI sizes B to E (mm)
export const SHEETS = { A0: [1189, 841], A1: [841, 594], A2: [594, 420], A3: [420, 297], E: [1117.6, 863.6], D: [863.6, 558.8], C: [558.8, 431.8], B: [431.8, 279.4] };
// 'auto' is a sheet option too: A1, or A0 where A1 would force the plan below 1:500 or a section
// below 1:250 (ANSI D or E for a sheet to ASME)
export const SHEET_AUTO = 'auto';
export const SCALES = SCALES_METRIC;
export { caps };

/* The drawing style of the design being drawn (drawstyle.js). Each entry point sets it from the
   design before it draws anything (use), so every helper below reads the same one. */
let ST = styleOf(null);
const MEMO = new Map();
// What each owner is (status.js): existing plant drawn thin, future and removed plant dashed
let STAT = null;
const statCls = o => { const s = STAT && STAT.any && o ? STAT.get(o) : null; return s && s !== 'new' ? ' sd-is-' + s : ''; };
function use(d) {
  const s = styleOf(d);
  if (s !== ST) { ST = s; MEMO.clear(); }
  STAT = statusMap(d);
  return s;
}
/* A text as the sheet writes it: in the style's words, units, decimal marker and case. The result
   carries an invisible mark at its front, so a text already written that way (cut to a width,
   wrapped, measured) is never written over again. */
const MK = '\u2063';
function said(s) {
  s = String(s == null ? '' : s);
  if (s[0] === MK) return s;
  let t = MEMO.get(s);
  if (t === undefined) { t = MK + say(s, ST); if (MEMO.size > 4000) MEMO.clear(); MEMO.set(s, t); }
  return t;
}
const plain = s => String(s).replace(/\u2063/g, '');

const f2 = v => (Math.round(v * 100) / 100).toString();
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fm = v => (Math.round(v * 100) / 100).toFixed(2);
// A length the sheet writes bare (a dimension's figure): metres, millimetres or feet and inches
const fl = v => len(v, ST);

/* Line weight of each class: [paper mm when printed, screen px]. ISO 128-20's series (0.13,
   0.18, 0.25, 0.35, 0.5, 0.7 mm), thick to thin 2:1: the outlines of equipment and plant the
   view cuts or stands nearest 0.35, buildings and walls 0.5, structures and foundations a step
   lighter, every conductor one weight whatever its size (a busbar heavier), and what lies beyond
   a section's cutting plane thin and grey (bey). The style's pens and weight factor apply on
   printing (pen). */
const WT = {
  eq: [0.35, 1.0], ins: [0.25, 0.75], st: [0.25, 0.75], conc: [0.25, 0.6], cond: [0.35, 1.2], cable: [0.35, 1.0],
  thin: [0.18, 0.5], fence: [0.35, 1.0], road: [0.25, 0.7], trench: [0.25, 0.7], bld: [0.5, 1.3], wall: [0.5, 1.3],
  stone: [0.13, 0.45], bus: [0.5, 1.7], sub: [0.13, 0.4], kerb: [0.35, 0.9], cover: [0.18, 0.5], drain: [0.25, 0.7],
  grid: [0.18, 0.5], hid: [0.25, 0.6], bey: [0.18, 0.5],
};
const swOf = print => cls => print ? 'stroke-width="' + pen((WT[cls] || WT.eq)[0], ST) + '"' : '';

/* Character heights on the printed sheet, in mm. Each is ISO 3098-0's nominal height h, the
   height of a capital, at the minimum AS 1100.101 and BS EN ISO 3098-0 give for the sheet:
   notes, labels and dimensions 2.5 mm (3.5 on A0), titles and headings a size up, the drawing
   number a size above that. Field names in the title block may go down to 1.8 mm. The grid
   references are 3.5 mm on every size (ISO 5457). AS 1100.101 Table 4.1 asks a drawing title of
   at least 5 mm on A1 to A4 and 7 mm on A0, the same as the drawing number. ASME Y14.2 sets its
   own: notes and dimensions 3 mm, the drawing title, number, section letters and zone letters
   6 mm, block headings in the title block 2.5 mm. Lines of text sit 1.6 h apart; ISO 3098-0
   asks at least 1.5 h. The style's text size scales them all. */
const HEIGHTS = {
  A0: { note: 3.5, head: 5, title: 5, num: 7, lab: 2.5, zone: 3.5, sec: 7 },
  A1: { note: 2.5, head: 3.5, title: 3.5, num: 5, lab: 1.8, zone: 3.5, sec: 5 },
  asme: { note: 3, head: 3.5, title: 6, num: 6, lab: 2.5, zone: 6, sec: 6 },
};
const AS_TITLE = { A0: 7, A1: 5 };
const CAP = 0.7;   // a capital's height in DM Sans (and Arial) as a share of the font size
// Font sizes for the sheet: T.note is the font size whose capitals stand h.note high
export function textSizes(sheet) {
  const big = sheet === 'A0' || sheet === 'E' ? 'A0' : 'A1';
  const base = Object.assign({}, HEIGHTS[ST.family === 'ansi' ? 'asme' : big]), k = ST.tsize || 1, h = {}, T = { h, sheet };
  if (ST.std === 'as') base.title = Math.max(base.title, AS_TITLE[big]);
  for (const key of Object.keys(base)) h[key] = Math.round(base[key] * k * 100) / 100;
  for (const key of Object.keys(h)) T[key] = h[key] / CAP;
  T.pitch = 1.6 * h.note;
  return T;
}
// Roughly how wide a line of text runs at font size fs, for wrapping and keeping labels apart
// Width of a text in mm at size fs: advances per character, the wider of DM Sans and the Arial
// a sheet falls back to where DM Sans is missing, times the style's font's own width
const tw = (s, fs, bold) => {
  let w = 0;
  // (measured in capitals again: a text cut short in a unit, "3 k", is measured as it prints, "3 K")
  for (const ch of ST.case === 'mixed' ? plain(said(s)) : caps(plain(said(s)))) w += ch === ' ' ? 0.28 : /[A-Z]/.test(ch) ? 0.69 : /[0-9]/.test(ch) ? 0.56 : /[iljtf.,:;|!'()-]/.test(ch) ? (bold ? 0.31 : 0.27) : /[a-z]/.test(ch) ? (bold ? 0.57 : 0.52) : 0.6;
  return w * fs * (ST.fw || 1);
};

// The deviations accepted on this design (findings.js), as the checks last found them
const devs = S => (S.dev && S.dev.list) || [];

// A bay that stands across the busbars at a column, not in line with them or on its own
const inCol = b => !b.bay.inline && !isEnd(b.bay) && !isFree(b.bay);
// The legs of a switchyard its bays stand along: one, and one more past each bend of its busbars
const legsOf = yi => (yi.G ? yi.G.legs.map((_, k) => k) : [0]);
// The side elevations: one of each switchyard, along each leg of it
const sides = S => S.yards.flatMap(y => legsOf(y).map((k, _, l) => ({ id: 'side:' + y.id + (k ? '@' + k : ''), y, leg: k, name: y.yard.name + (l.length > 1 ? ', leg ' + (k + 1) : '') })));

export function viewsOf(S, d) {
  const v = [{ id: 'plan', name: 'Plan' }];
  for (const b of S.bays) if (!b.F.free || !b.noSec) v.push({ id: 'sec:' + b.id, name: 'Section through ' + b.bay.name, bay: b.id });
  for (const e of sides(S)) v.push({ id: e.id, name: 'Side elevation, ' + e.name, yard: e.y.id });
  for (const c of (d && d.cuts) || []) v.push({ id: 'cut:' + c.id, name: 'Section ' + cutLetter(S, d, c.id) + '–' + cutLetter(S, d, c.id) + (c.name ? ', ' + c.name : ''), cut: c.id });
  if (devs(S).length) v.push({ id: 'dev', name: 'Deviation register' });
  return v;
}

/* The shapes and frame of a view, in model metres. A section draws what lies beyond its cutting
   plane in thin grey. */
export function viewShapes(S, view, d) {
  if (view.startsWith('sec:')) {
    const b = S.bays.find(x => x.id === view.slice(4));
    if (b) {
      // (a switchgear panel is cut on its middle phase, looking at its far half: secWin)
      const h = [Math.cos(b.F.yaw), Math.sin(b.F.yaw)], hw = b.F.W / 2, win = b.F.secWin || [-hw, hw];
      const all = project(S.prims, { mode: 'elev', o: [b.F.origin[0], b.F.origin[1]], h, dmin: win[0], dmax: win[1] });
      // (a switchboard's section shows its room and a metre or two outside it: the cables run on)
      const far = b.indoor ? 1.5 : 8, set = ductReach(b, h), lo = Math.min(b.x0 - far, set[0]), long = b.bay.feeds && S.items[b.bay.feeds.item], on = long && long.item.type === 'syncon' && !b.indoor ? long : null;
      // (through a synchronous condenser it runs on to the far end of its hall)
      const hi = Math.max(b.x1 + far, set[1], on ? 2 + Math.max(...itemFoot(on).map(p => (p[0] - b.F.origin[0]) * h[0] + (p[1] - b.F.origin[1]) * h[1])) : -Infinity);
      let shapes = all.filter(s => { const bb = bboxOf([s]); return bb.x1 >= lo && bb.x0 <= hi; });
      // (and through the hall, not onto its near wall)
      if (on) shapes = shapes.filter(s => s.o !== on.item.id || !(s.dh < -on.out.machine.reach));
      layerSection(b, shapes);
      if (b.indoor) for (const s of shapes) if (s.pts && s.t !== 'line') s.pts = s.pts.map(p => [Math.min(hi, Math.max(lo, p[0])), p[1]]);
      // Kiosks and plant seen past the bay's ends say nothing about the bay: leave them out, so
      // they never cost the section its scale. Lines running on out of the bay (the overhead line
      // off the gantry, its earthwires) stop where the section's range ends.
      // So do trenches and other civil works off the bay's ends; one that runs along the cut is
      // drawn as far as the bay goes.
      const a0 = b.x0 - 2, a1 = b.x1 + 2;
      shapes = shapes.filter(s => { if ((s.ly !== 'bey' && s.L !== 'site') || (on && s.o === on.item.id)) return true; const bb = bboxOf([s]); return bb.x1 >= a0 && bb.x0 <= a1; });
      for (const s of shapes) if (s.L === 'site' && s.t === 'poly' && s.pts) s.pts = s.pts.map(p => [Math.min(a1, Math.max(a0, p[0])), p[1]]);
      for (const s of shapes) if (s.t === 'line' && s.pts.length > 1) s.pts = clipX(s.pts, lo, hi);
      return { kind: 'sec', bay: b, shapes, h, hRange: [lo, hi], letter: secLetter(S, b.id), typ: S.bays.filter(x => x.noSec && x.like === b.id).map(x => x.id) };
    }
  }
  if (view.startsWith('side:')) {
    const at = sideOf(view), y = S.yards.find(v => v.id === at.id);
    if (y) {
      // (the fence and its gates would stand in front of everything)
      const fenced = o => !!S.items[o] && PERIMETER.has(S.items[o].item.type);
      const leg = y.G && y.G.legs[at.leg] ? at.leg : 0, L = y.G ? y.G.legs[leg] : null, r = L ? 0 : y.yard.rot * Math.PI / 180, h = L ? [L.c, L.s] : [Math.cos(r), Math.sin(r)], org = L ? L.O : [y.yard.x, y.yard.y];
      let shapes = project(S.prims.filter(p => !fenced(p.o) && p.L !== 'tl'), { mode: 'elev', o: org, h, dmin: -1e9, dmax: 1e9 });
      // A switchboard is looked at from its operating aisle: the front wall, its doors and vents and
      // what stands outside them are left off, so the panels' fronts are seen
      if (y.indoor) shapes = shapes.filter(s => !(s.dh != null && s.dh < -0.05 && s.L !== 'site'));
      // The switchyard looked at is drawn full; another switchyard, plant and buildings seen past
      // it thin and grey, so its rows of equipment stay legible
      // (along one leg of a bent busbar: that leg's bays, and the busbars as far as its corners)
      const mine = b => b.yardId === y.id && (!y.G || y.G.straight || !inCol(b) || b.F.leg === leg), bent = y.G && !y.G.straight, u0 = bent ? L.u0 - (L.back || 0) : 0, u1 = bent ? L.u1 + (L.run || 0) : 0, bus = new Set(y.buses.map(v => v.id));
      const own = new Set([...bus].concat(S.bays.filter(mine).flatMap(b => [b.id, ...b.placed.map(R => R.el.id)])));
      if (bent) shapes = shapes.filter(s => { if (!bus.has(s.o)) return true; const bb = bboxOf([s]); if (bb.x1 < u0 - 1 || bb.x0 > u1 + 1) return false; if (s.pts && s.t === 'line') s.pts = clipX(s.pts, u0, u1); return true; });
      for (const s of shapes) { s.ly = own.has(s.o) ? 'cut' : 'bey'; if (below(s)) s.hid = 1; }
      if (y.indoor) {
        // A switchboard's front view is its room: the panels, the building, the ground, each cut at
        // a metre and a half past the end walls (the cables run on to the plant they feed)
        const o = y.indoor.outer, lo = o.u0 - 1.5, hi = o.u1 + 1.5;
        const inDepth = s => s.dl == null || (s.dl <= o.s1 + 0.5 && s.dh >= o.s0 - 0.5);
        const keep = shapes.filter(s => { if (!(own.has(s.o) || s.o === y.id || (s.L === 'site' && inDepth(s)))) return false; const bb = bboxOf([s]); return bb.x1 >= lo && bb.x0 <= hi; });
        for (const s of keep) if (s.pts) s.pts = s.t === 'line' ? clipX(s.pts, lo, hi) : s.pts.map(p => [Math.min(hi, Math.max(lo, p[0])), p[1]]);
        return { kind: 'side', yard: y, leg, o: org, shapes: keep, h };
      }
      // What lies past the switchyard's own ends (other plant, masts, the land and its roads)
      // is left out or stops a few metres past them, so it never costs the elevation its scale
      const ob = bboxOf(shapes.filter(s => s.ly === 'cut'));
      let keep = shapes;
      if (isFinite(ob.x0)) {
        const a0 = ob.x0 - 6, a1 = ob.x1 + 6;
        keep = shapes.filter(s => { if (s.ly === 'cut') return true; const bb = bboxOf([s]); return bb.x1 >= a0 && bb.x0 <= a1; });
        for (const s of keep) if (s.ly !== 'cut' && s.pts) s.pts = s.t === 'line' ? clipX(s.pts, a0, a1) : s.pts.map(p => [Math.min(a1, Math.max(a0, p[0])), p[1]]);
      }
      return { kind: 'side', yard: y, leg, o: org, shapes: keep, h };
    }
  }
  if (view.startsWith('cut:')) {
    const c = d && cutOf(d, view);
    if (c) return cutShapes(S, d, c);
  }
  return { kind: 'plan', shapes: project(S.prims, { mode: 'plan' }) };
}

/* A section on a line drawn on the plan (sheetset.js): what the plane cuts drawn full, what stands
   beyond it as far as the line sees thin and grey, from one end of the line to the other. */
function cutShapes(S, d, c) {
  const K = cutLine(d, c), all = project(S.prims.filter(p => p.L !== 'tl'), { mode: 'elev', o: K.o, h: K.h, dmin: -0.05, dmax: K.depth });
  const shapes = all.filter(s => { const bb = bboxOf([s]); return bb.x1 >= 0 && bb.x0 <= K.L; });
  const cuts = s => s.dl != null && s.dl <= 0.05 && s.dh >= -0.05, by = new Set();
  // (what is cut anywhere is drawn full as a whole, but for the site's own long things and the busbars)
  const long = s => s.L === 'bus' || s.L === 'site' || !s.o || s.o === 'site';
  for (const s of shapes) if (!long(s) && cuts(s)) by.add(s.o);
  for (const s of shapes) {
    s.ly = cuts(s) || (!long(s) && by.has(s.o)) ? 'cut' : 'bey';
    if (below(s)) s.hid = 1;
    if (s.pts) s.pts = s.t === 'line' ? clipX(s.pts, 0, K.L) : s.pts.map(p => [Math.min(K.L, Math.max(0, p[0])), p[1]]);
  }
  return { kind: 'cut', cut: c, line: K, shapes, h: K.h, letter: cutLetter(S, d, c.id) };
}
// (its letter follows those of the bays' sections)
export function cutLetter(S, d, id) { return letterAt(sectioned(S).length + Math.max(0, ((d && d.cuts) || []).findIndex(c => c.id === id))); }

/* A section is cut on the bay's centre line, looking across the bay (project.js: depth grows
   away from the viewer). Each shape gets its layer, ly: 'cut' for what the cutting plane passes
   through or what belongs to the bay (its own equipment and conductors, the busbars it cuts, the
   plant it feeds), 'bey' for the rest (bus portals and masts at the bay's edges, a neighbour's
   plant), drawn thin and grey under the cut so a portal leg behind a breaker never reads as a
   clash (ISO 128-50: visible outlines beyond the plane may be drawn, lighter). Bus structures are
   judged shape by shape: the plane cuts the busbar, not the portal beside it. Anything wholly
   under finished ground level is a hidden outline. */
function layerSection(b, shapes) {
  const tol = 0.05, own = new Set(b.placed.map(R => R.el.id).concat([b.id]));
  const cuts = s => s.dl != null && s.dl <= tol && s.dh >= -tol;
  const byO = new Map();
  for (const s of shapes) if (s.L !== 'bus' && s.o && cuts(s)) byO.set(s.o, 1);
  for (const s of shapes) {
    s.ly = s.L === 'bus' ? (cuts(s) ? 'cut' : 'bey') : own.has(s.o) || byO.has(s.o) ? 'cut' : 'bey';
    if (below(s)) s.hid = 1;
  }
}
// As far as a panel's gas-to-air bushings, where they stand on the cut: straight out from the panel (gasduct.js)
function ductReach(b, h) {
  const v = b.duct;
  if (!v || v.blocked || v.pts.length > 2) return [Infinity, -Infinity];
  const xs = [-1, 1].map(q => { const p = v.R.toWorld([q * (v.R.out.foot.x + 1), 0, 0]); return (p[0] - b.F.origin[0]) * h[0] + (p[1] - b.F.origin[1]) * h[1]; });
  return [Math.min(...xs), Math.max(...xs)];
}
function clipX(pts, lo, hi) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[i + 1];
    if (p[0] >= lo && p[0] <= hi) out.push(p);
    if (!q) break;
    for (const e of [lo, hi]) if ((p[0] - e) * (q[0] - e) < 0) { const t = (e - p[0]) / (q[0] - p[0]); out.push([e, p[1] + (q[1] - p[1]) * t]); }
  }
  // (the same array where nothing was trimmed off it: what is drawn of it is kept by the array)
  return out.length > 1 && !(out.length === pts.length && out.every((p, i) => p === pts[i])) ? out : pts;
}
/* Each bay's section has its own letter, in the order of the set: A, B, ... (I, O and Q left
   out, as they read as figures), then AA, AB and on. */
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
/* A switchboard's panels of one kind share one section, their first panel's (indoor.js noSec,
   like): its letter, its sheet. */
const sectioned = S => S.bays.filter(b => !b.noSec);
const secOf = (S, bayId) => { const b = S.bays.find(x => x.id === bayId); return b && b.noSec && b.like ? b.like : bayId; };
export function secLetter(S, bayId) {
  const i = sectioned(S).findIndex(b => b.id === secOf(S, bayId));
  return letterAt(Math.max(0, i));
}
function letterAt(i) {
  return i < LETTERS.length ? LETTERS[i] : LETTERS[Math.floor(i / LETTERS.length) - 1] + LETTERS[i % LETTERS.length];
}

// The sheet: its frame, the title block column and the drawing area left of it, in paper mm
function sheetGeom(d, sh) {
  const [SW, SH] = SHEETS[sh] || SHEETS.A1;
  const small = SW < 500;
  // ISO 5457: 20 mm on the left for filing, 10 mm elsewhere. ASME Y14.1 Table 4-1: 0.50 in all round
  const m = ST.family === 'ansi' ? 12.7 : 10, fr = { x0: ST.family === 'ansi' ? m : 20, y0: m, x1: SW - m, y1: SH - m };
  const colW = small ? 128 : 180;
  const area = { x0: fr.x0 + 6, y0: fr.y0 + 6, x1: fr.x1 - colW - 6, y1: fr.y1 - 6 };
  return { SW, SH, small, fr, colW, area, sh };
}

/* The model extents a view has to fit (metres): the site for a plan, the shapes for a section */
function modelBox(d, V) {
  let bb = bboxOf(V.shapes);
  if (V.kind === 'plan') bb = { x0: Math.min(bb.x0, 0), y0: Math.min(bb.y0, 0), x1: Math.max(bb.x1, d.site.W), y1: Math.max(bb.y1, d.site.D) };
  if (!isFinite(bb.x0)) bb = { x0: 0, y0: 0, x1: 10, y1: 10 };
  if (V.kind === 'cut') { bb.x0 = 0; bb.x1 = V.line.L; bb.y1 = Math.max(bb.y1, 3); }
  if (V.kind !== 'plan') bb.y0 = Math.min(bb.y0, -1.5);
  return bb;
}
/* The scale a view is drawn at on a sheet, and whether a plan is turned a quarter to get a larger
   one: the largest standard scale that fits, or the reader's own when it does. A plan lies turned
   (as real general arrangements are) only when that gives a larger scale, or when the reader's
   scale fits no other way. */
// Paper a section's levels take right of the view: the chain, the triangle and the longest name
const levelRoom = T => 24 + tw('+00.000 Earthwire peak', T.note);
function fitView(want, V, bb, G, canTurn) {
  const py = V.kind === 'plan' ? 30 : 34;
  // A section or elevation keeps room on its right for the height chain and the named levels
  const aw = G.area.x1 - G.area.x0 - (V.kind === 'plan' ? 52 : Math.max(56, 16 + levelRoom(textSizes(G.sh)))), ah = G.area.y1 - G.area.y0 - 2 * py;
  const mw = bb.x1 - bb.x0, mh = bb.y1 - bb.y0, turn = canTurn && V.kind === 'plan';
  const fits = (sc, r) => (r ? mh : mw) * 1000 / sc <= aw && (r ? mw : mh) * 1000 / sc <= ah;
  let scale, rot = 0;
  // (a scale the reader chose holds while the drawing fits the paper at it, and gives way when it does not)
  if (want > 0 && scalesFor(ST).includes(want) && (fits(want, 0) || (turn && fits(want, 1)))) { scale = want; if (!fits(scale, 0)) rot = 1; }
  else {
    // (a switchroom's section and front view are drawn as building drawings are, down to 1:20)
    const inside = (V.kind === 'sec' && V.bay && V.bay.indoor) || (V.kind === 'side' && V.yard && V.yard.indoor);
    const list = scalesFor(ST, inside), all = scalesFor(ST);
    const a = list.find(v => fits(v, 0)), b = turn ? list.find(v => fits(v, 1)) : undefined;
    scale = a;
    if (b && (!a || b < a)) { scale = b; rot = 1; }
    if (!scale) scale = all[all.length - 1];
  }
  return { scale, rot, mw, mh, aw, ah };
}
/* The sheet a design is drawn on. 'auto' is A1, stepping up to A0 when A1 would force the plan
   below 1:500 or a section below 1:250; every sheet of the set takes the same size. */
const sheetCache = new WeakMap();
export function effSheet(S, d) {
  use(d);
  const s = d.draw.sheet;
  if (s !== SHEET_AUTO) return SHEETS[s] ? s : 'A1';
  // (worked out once a scene, for each size family, set of scales and text size)
  const ansi = ST.family === 'ansi', key = ST.family + ST.units + ST.tsize, lim = limits(ST);
  let cs = sheetCache.get(S);
  if (!cs) { cs = {}; sheetCache.set(S, cs); }
  if (cs[key]) return cs[key];
  let c = ansi ? 'D' : 'A1';
  try {
    const G = sheetGeom(d, c);
    const pv = viewShapes(S, 'plan');
    if (fitView(0, pv, modelBox(d, pv), G, true).scale > lim.plan) c = ansi ? 'E' : 'A0';
    else for (const b of S.bays) {
      const sv = viewShapes(S, 'sec:' + b.id, d);
      if (sv.kind === 'sec' && fitView(0, sv, modelBox(d, sv), G, false).scale > lim.sec) { c = ansi ? 'E' : 'A0'; break; }
    }
  } catch (e) { c = ansi ? 'D' : 'A1'; }
  cs[key] = c;
  return c;
}

/* The single line diagram fitted in the drawing area: diagram units to paper mm by k. */
export function sldLaid(S, d) {
  use(d);
  const G = sheetGeom(d, effSheet(S, d)), scn = sldScene(S, d), pad = 14;
  const aw = G.area.x1 - G.area.x0 - 2 * pad, ah = G.area.y1 - G.area.y0 - 2 * pad;
  const k = Math.max(0.25, Math.min(aw / scn.W, ah / scn.H, G.small ? 1.25 : 1.7));
  const ox = (G.area.x0 + G.area.x1) / 2 - (scn.x0 + scn.W / 2) * k, oy = (G.area.y0 + G.area.y1) / 2 - (scn.y0 + scn.H / 2) * k;
  return Object.assign(G, { scn, k, ox, oy });
}

function drawSLD(S, d, opts) {
  use(d);
  const print = !!opts.print, L = sldLaid(S, d), { SW, SH, fr, colW, area } = L;
  const V = { kind: 'sld', legend: L.scn.legend.concat(STAT && STAT.any ? usedStatuses(STAT).filter(s => s !== 'new').map(s => 'is-' + s) : []) }, T = textSizes(L.sh);
  const sw = swOf(print);
  const out = [];
  out.push(svgHead(SW, SH, print, ' sd-sld'));
  out.push('<defs><clipPath id="sdClip"><rect x="' + area.x0 + '" y="' + area.y0 + '" width="' + (area.x1 - area.x0) + '" height="' + (area.y1 - area.y0) + '"/></clipPath></defs>');
  out.push('<rect class="sd-paper" x="0" y="0" width="' + SW + '" height="' + SH + '"/>');
  if (d.draw.sheetOn !== false || print) out.push(frame(fr, SW, SH, sw, T));
  // Labels at least the sheet's text height where the diagram has to shrink to fit
  const ts = Math.min(SLD_TS_MAX, Math.max(1, T.note / (SLD_FS_MIN * L.k)));
  // (map.sld: where the bays, symbols, free ends and windings are, in the diagram's own units; scn, ts:
  // the diagram itself with the lettering's scale, for a preview drawn over it, sldGhost)
  out.push('<g clip-path="url(#sdClip)">' + sldSvg(L.scn.prims, L.k, L.ox, L.oy, print, ts, ST, statCls) +
    '<g class="sd-annot">' + flags(S, d, L.scn.prims.filter(p => p.t !== 'tx' && p.t !== 'pk'), p => [L.ox + p[0] * L.k, L.oy + p[1] * L.k], L.k, T, V, opts, sldWords(L, ts)) + '</g></g>');
  const map = { k: L.k, rot: 0, ox: L.ox, oy: L.oy, ts, scn: L.scn, scale: 0, SW, SH, toModel: (px, py) => [(px - L.ox) / L.k, (py - L.oy) / L.k], toPaper: (x, y) => [L.ox + x * L.k, L.oy + y * L.k], dModel: (dx, dy) => [dx / L.k, dy / L.k], dPaper: (dx, dy) => [dx * L.k, dy * L.k], kind: 'sld', V, sld: L.scn.hit };
  if (!opts.idp) out.push(drawMarks(S, d, V, L.scn.prims, map, 'sld', print, sw, T, fr));
  if (!print) out.push('<g class="sd-overlay"></g>');
  if (d.draw.sheetOn !== false || print) out.push(sideColumn(S, d, V, fr, colW, 0, sw, 'sld', print, T));
  out.push('</svg>');
  let svg = out.join('');
  if (opts.idp) svg = svg.replace(/\bsdClip(\w*)\b/g, opts.idp + 'Clip$1');
  return { svg, map };
}

// A phase's name on the drawings, as the yard's utility writes it: L1 L2 L3 (IEC), red white blue
// (Australia), R S T (PLN)
const PHN = { L: ['L1', 'L2', 'L3'], RWB: ['R', 'W', 'B'], RST: ['R', 'S', 'T'], ABC: ['A', 'B', 'C'] };
export const phaseName = (d, i) => (PHN[d && d.draw && d.draw.phases] || PHN.L)[i] || 'L' + (i + 1);
const CSS_CACHE = new Map();
function printCss(st) {
  const key = JSON.stringify(st.col) + st.pal + st.pens + st.lw;
  let css = CSS_CACHE.get(key);
  if (css != null) return css;
  css = PRINT_CSS;
  if (st.pens !== 'iso' || st.lw !== 1) css = css.replace(/stroke-width:([\d.]+)/g, (m, w) => 'stroke-width:' + pen(w, st));
  if (st.pal !== 'std') {
    // Each colour of the standard sheet to the style's: ink, paper and the greys mixed from the
    // two, the conductors, cables, earth grid, clearance line and rolling sphere their own
    const c = st.col, own = { '#ffffff': c.paper, '#111111': c.ink, '#173f8a': c.cond, '#3b5fa8': c.cond, '#5a3b16': c.cable, '#1a7a3a': c.earth, '#b45309': c.safe, '#1f7f63': c.rs, '#c6382f': c.hit };
    css = css.replace(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi, (m, h) => {
      const x = '#' + (h.length === 3 ? h.split('').map(q => q + q).join('') : h).toLowerCase();
      if (own[x]) return own[x];
      return x.slice(1, 3) === x.slice(3, 5) && x.slice(3, 5) === x.slice(5, 7) ? greyOf(x, c) : m;
    });
  }
  CSS_CACHE.set(key, css);
  return css;
}
// The sheet's <svg> opening, in the style's lettering, with the printed colours and weights in a file
// On screen the sheet follows the day and night theme, or with the style's "screen: paper" it
// takes the sheet's own colours (the custom properties of style.css, set on the drawing itself)
function screenVars(st) {
  if (st.screen !== 'paper') return '';
  const c = st.col, m = t => mix(c.paper, c.ink, t);
  return ';--sd-paper:' + c.paper + ';--sd-ink:' + c.ink + ';--sd-soft:' + m(0.62) + ';--sd-faint:' + m(0.3) + ';--sd-fill:' + c.paper +
    ';--sd-cond:' + c.cond + ';--sd-cable:' + c.cable + ';--sd-earth:' + c.earth + ';--sd-safe:' + c.safe + ';--sd-rs:' + c.rs + ';--sd-rs-hit:' + c.hit +
    ';--sd-road:' + m(0.08) + ';--sd-stone:' + m(0.04) + ';--sd-bund:' + m(0.06);
}
function svgHead(SW, SH, print, cls) {
  const font = esc(ST.fontCss);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + SW + ' ' + SH + '"' + (print ? ' width="' + SW + 'mm" height="' + SH + 'mm"' : '') + ' class="sd-svg' + cls + (print ? ' sd-print' : '') + '" font-family="' + font + '" style="font-family:' + font + (print ? '' : screenVars(ST)) + '">' +
    (print ? '<style>' + printCss(ST) + '</style>' : '');
}
export function draw(S, d, view, opts = {}) {
  if (view === 'sld') return drawSLD(S, d, opts);
  if (view === 'dev') return drawRegister(S, d, opts);
  use(d);
  const V = viewShapes(S, view || 'plan', d);
  if (opts.rs) V.rs = rsGeom(S, d, V);
  const sh = effSheet(S, d), print = !!opts.print, T = textSizes(sh);
  const G = sheetGeom(d, sh), { SW, SH, fr, colW, area } = G;
  const bb = modelBox(d, V);
  // A picture on a page of its own (opts.idp) never turns; a sheet's plan may
  const own = V.kind === 'plan' && d.draw.scale > 0 ? d.draw.scale : 0, fit = fitView(own, V, bb, G, !opts.idp);
  // A long section or elevation that would land below 1:250 goes in two strips at the next larger
  // scale, cut in a gap between items (the reader's own scale is left alone)
  if (V.kind !== 'plan' && fit.scale > limits(ST).sec) {
    const st = planStrips(V, bb, G, fit);
    if (st) return drawStrips(S, d, V, view, opts, G, bb, st, T, sh);
  }
  const { scale, rot, mw, mh, aw } = fit;
  const k = 1000 / scale;
  // A section or an elevation carries its height chain and levels on its right: it sits left
  // of centre by as much as its width leaves free, so the scale is the one it always was
  // and never so far right that the named levels run into the side column
  const shift = V.kind === 'plan' ? 0 : -Math.min(10, Math.max(0, (aw - mw * k) / 2));
  let cx = (area.x0 + area.x1) / 2 + shift;
  if (V.kind !== 'plan') {
    const half = mw * k / 2, right = levelRoom(T);
    cx = Math.max(area.x0 + 8 + half, Math.min(cx, area.x1 - right - half));
  }
  const cy = (area.y0 + area.y1) / 2;
  const mx = bb.x0 + mw / 2, my = bb.y0 + mh / 2;
  // Model (x east, y north) to paper (y down). Turned a quarter counter-clockwise, east is up the
  // sheet and north to its left.
  const C = rot ? p => [cx - (p[1] - my) * k, cy - (p[0] - mx) * k] : p => [cx + (p[0] - mx) * k, cy - (p[1] - my) * k];
  const ox = cx - mx * k, oy = cy + my * k;
  const X = x => ox + x * k, Y = y => oy - y * k;
  const P = p => { const q = C(p); return f2(q[0]) + ',' + f2(q[1]); };
  const map = {
    k, ox, oy, rot, scale, SW, SH, kind: V.kind, V,
    toPaper: (x, y) => C([x, y]),
    toModel: rot ? (px, py) => [mx - (py - cy) / k, my - (px - cx) / k] : (px, py) => [(px - ox) / k, (oy - py) / k],
    // A step on paper to the step in the model, and back
    dModel: rot ? (dx, dy) => [-dy / k, -dx / k] : (dx, dy) => [dx / k, -dy / k],
    dPaper: rot ? (dx, dy) => [-dy * k, -dx * k] : (dx, dy) => [dx * k, -dy * k],
  };

  const sw = swOf(print);
  const out = [];
  out.push(svgHead(SW, SH, print, ''));
  out.push('<defs><clipPath id="sdClip"><rect x="' + area.x0 + '" y="' + area.y0 + '" width="' + (area.x1 - area.x0) + '" height="' + (area.y1 - area.y0) + '"/></clipPath>' +
    '<pattern id="sdEarth" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="2.4" class="sd-hatch"/></pattern>' +
    '<pattern id="sdWall" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1.6" class="sd-hatch"/></pattern></defs>');
  out.push('<rect class="sd-paper" x="0" y="0" width="' + SW + '" height="' + SH + '"/>');
  if (d.draw.sheetOn !== false || print) out.push(frame(fr, SW, SH, sw, T));

  out.push('<g clip-path="url(#sdClip)">');
  // Pick targets under the drawing: a bay's strip, a yard's area
  if (!print && V.kind === 'plan') {
    for (const b of S.bays) out.push('<polygon class="sd-pick" data-o="' + b.id + '" points="' + b.strip.map(P).join(' ') + '"/>');
  }
  if (V.kind !== 'plan') out.push(ground(bb, X, Y, k, sw, T, d));
  if (V.kind === 'plan') out.push(sitePlan(S, d, C, sw, print));
  if (V.rs) out.push(rsUnder(V.rs, P));
  // The drawing itself, far to near
  // In a section, what lies beyond the cut goes down first, so the cut is drawn over it
  const shapes = V.kind === 'plan' ? keyShapes(S, V.shapes) : V.shapes.slice().sort(farToNear);
  out.push(shapesSvg(shapes, P, C, k, sw, print, drawnAt([cx, cy, mx, my, k, rot])));
  if (V.rs) out.push(rsOver(V.rs, P, C, T, undefined, V.kind === 'plan' ? busyOf(V, S, C) : null));
  out.push('</g>');

  // Furniture and the view's title go by the extent of the drawing on paper, whichever way it lies
  let pbb = bb, PX = X, PY = Y;
  if (V.kind === 'plan') {
    const c0 = C([bb.x0, bb.y0]), c1 = C([bb.x1, bb.y1]);
    pbb = { x0: Math.min(c0[0], c1[0]), x1: Math.max(c0[0], c1[0]), y0: -Math.max(c0[1], c1[1]), y1: -Math.min(c0[1], c1[1]) };
    PX = x => x; PY = y => -y;
  }
  const words0 = out.length;
  out.push('<g class="sd-annot" clip-path="url(#sdClip)">');
  if (V.kind === 'plan') out.push(planAnnot(S, d, C, P, k, sw, opts, T, rot, V), cutMarks(S, d, C, T, opts, print));
  else if (V.kind === 'sec') out.push(secAnnot(S, d, V, X, Y, P, k, sw, bb, T));
  else if (V.kind === 'cut') out.push(cutAnnot(S, d, V, X, Y, k, sw, bb, T));
  else out.push(sideAnnot(S, d, V, X, Y, P, k, sw, bb, T));
  out.push(flags(S, d, V.shapes, C, k, T, V, opts, wordBoxes(out.slice(words0).join(''))));
  out.push(viewTitle(d, V, PX, PY, pbb, area, scale, T));
  out.push(furniture(S, d, V, PX, PY, pbb, area, T, rot));
  out.push('</g>');
  if (!opts.idp) out.push(drawMarks(S, d, V, V.shapes, map, view || 'plan', print, sw, T, fr));
  if (!print) out.push('<g class="sd-overlay"></g>');
  if (d.draw.sheetOn !== false || print) out.push(sideColumn(S, d, V, fr, colW, scale, sw, view, print, T));
  out.push('</svg>');
  let svg = out.join('');
  // More than one sheet on a page (the template pictures) keeps its own clip and patterns
  if (opts.idp) svg = svg.replace(/\bsd(Clip\w*|Earth|Wall)\b/g, opts.idp + '$1');
  return { svg, map };
}

/* Two strips for a long view: the next larger standard scale, and a cut in a gap between items
   near the middle, when two strips at that scale fit the drawing area. */
function planStrips(V, bb, G, fit) {
  const list = scalesFor(ST), i = list.indexOf(fit.scale);
  if (i < 1) return null;
  const sc = list[i - 1], k = 1000 / sc, mw = bb.x1 - bb.x0, mh = bb.y1 - bb.y0;
  const iv = [];
  for (const s of V.shapes) {
    // Only what the plane cuts has to stay whole: plant beyond it is drawn thin on both strips
    if (s.t === 'line' || !['eq', 'ins', 'st', 'conc', 'bld', 'wall'].includes(s.cls) || s.hid || s.ly === 'bey') continue;
    const b = bboxOf([s]);
    iv.push([b.x0 - 0.4, b.x1 + 0.4]);
  }
  let xc = null;
  for (let off = 0; off <= 0.16 * mw && xc == null; off += 0.25) for (const sg of [0, 1, -1]) {
    const c = bb.x0 + mw / 2 + sg * off;
    if (!iv.some(q => c > q[0] && c < q[1])) { xc = c; break; }
  }
  if (xc == null) return null;
  const wmax = Math.max(xc - bb.x0, bb.x1 - xc) * k, aw = G.area.x1 - G.area.x0 - 60, A = G.area.y1 - G.area.y0;
  if (wmax > aw || 2 * mh * k + 30 + 24 + 34 + 12 > A) return null;
  return { scale: sc, xc };
}

/* ---- Status and deviations ------------------------------------------------------------------ */
// The boxes the words of a drawn part take up (its SVG, as textAt() writes them)
function wordBoxes(svg) {
  const out = [];
  for (const m of svg.matchAll(/<text(?: stroke-width="[^"]*")? class="([^"]*)" x="([^"]*)" y="([^"]*)" text-anchor="(\w+)"(?: transform="rotate\(([-\d.]+)[^"]*")?(?: font-size="([^"]*)")?>([^<]*)</g)) {
    if (m[1] === 'sd-halo' || !m[6]) continue;
    const x = +m[2], y = +m[3], fs = +m[6], w = tw(MK + m[7], fs, /\bsd-b\b/.test(m[1])), h = fs * 0.72;
    const l = m[4] === 'middle' ? -w / 2 : m[4] === 'end' ? -w : 0, a = (+m[5] || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const q = [[l, 0], [l + w, 0], [l + w, -h], [l, -h]].map(p => [x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c]);
    out.push([Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))]);
  }
  return out;
}
// The same of the single line diagram's words
const sldWords = (L, ts) => L.scn.prims.filter(p => p.t === 'tx').map(p => {
  const fs = p.size * L.k * ts, w = tw(p.s, fs, /\bsd-b\b/.test(p.cls)), h = fs * 0.72, x = L.ox + p.x * L.k, y = L.oy + p.y * L.k, l = p.anchor === 'middle' ? -w / 2 : p.anchor === 'end' ? -w : 0;
  return p.rot ? [x - h, y - l - w, x, y - l] : [x + l, y - h, x + l + w, y];
});
/* Over the drawing, for what each owner's shapes take up on it (C: model to paper, k its scale):
   plant to be removed crossed out, and every item a deviation covers flagged with its number in a
   box. A section flags what belongs to its bay alone. */
function flags(S, d, shapes, C, k, T, V, opts, under) {
  const cross = new Set();
  if (STAT && STAT.any) for (const [id, s] of STAT) if (s === 'rm' && (S.els[id] || (S.items[id] && !DEFS[S.items[id].item.type].route && !['wire', 'duct'].includes(S.items[id].item.type)))) cross.add(id);
  const tags = new Map(), mine = V.kind === 'sec' ? new Set([V.bay.id, ...V.bay.placed.map(R => R.el.id)]) : null;
  if (!opts.idp && d.draw.labels !== false) for (const g of devs(S)) for (const c of g.found) {
    const id = c.o && c.o !== 'site' ? c.o : null;
    if (!id || (mine && !mine.has(id))) continue;
    if (!tags.has(id)) tags.set(id, []);
    if (!tags.get(id).includes(g.no)) tags.get(id).push(g.no);
  }
  if (!cross.size && !tags.size) return '';
  const box = new Map();
  for (const s of shapes) {
    if (!cross.has(s.o) && !tags.has(s.o)) continue;
    if (s.hid || s.ly === 'bey') continue;
    let b = box.get(s.o);
    if (!b) box.set(s.o, b = [Infinity, Infinity, -Infinity, -Infinity]);
    const r = (s.r || 0) * k, pts = s.pts || (s.c ? [s.c] : []);
    for (const p of pts) { const q = C(p); if (q[0] - r < b[0]) b[0] = q[0] - r; if (q[1] - r < b[1]) b[1] = q[1] - r; if (q[0] + r > b[2]) b[2] = q[0] + r; if (q[1] + r > b[3]) b[3] = q[1] + r; }
  }
  const o = [];
  for (const id of cross) {
    const b = box.get(id);
    if (b) o.push('<path class="sd-rmx" d="M' + f2(b[0]) + ' ' + f2(b[1]) + 'L' + f2(b[2]) + ' ' + f2(b[3]) + 'M' + f2(b[0]) + ' ' + f2(b[3]) + 'L' + f2(b[2]) + ' ' + f2(b[1]) + '"/>');
  }
  // Beside the item, on the first side that is clear of the words already there and of other flags
  // (the diagram writes a symbol's words on its right, so its flags go on the left)
  const put = under, sides = V.kind === 'sld' ? ['l', 'r'] : ['r', 'l'];
  for (const [id, nos] of tags) {
    const b = box.get(id);
    if (!b) continue;
    const words = nos.join(', '), h = T.h.lab + 1.6, w = tw(words, T.lab, true) + 2, xl = b[0] - w / 2 - 0.8, xr = b[2] + w / 2 + 0.8;
    const at = [];
    for (let i = 0; i < 12; i++) for (const q of sides) at.push([q === 'r' ? xr : xl, b[1] + h / 2 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * (h + 0.4) / 2]);
    at.push([(b[0] + b[2]) / 2, b[1] - h / 2 - 0.8], [(b[0] + b[2]) / 2, b[3] + h / 2 + 0.8]);
    const over = p => put.reduce((n, q) => n + Math.max(0, Math.min(q[2], p[0] + w / 2) - Math.max(q[0], p[0] - w / 2)) * Math.max(0, Math.min(q[3], p[1] + h / 2) - Math.max(q[1], p[1] - h / 2)), 0);
    let best = null;
    for (const p of at) { const n = over(p); if (!best || n < best[0] - 1e-6) best = [n, p]; if (n < 1e-6) break; }
    const [x, y] = best[1];
    put.push([x - w / 2 - 0.3, y - h / 2 - 0.3, x + w / 2 + 0.3, y + h / 2 + 0.3]);
    o.push('<path class="sd-devf" data-o="' + esc(id) + '" d="M' + f2(x - w / 2) + ' ' + f2(y - h / 2) + 'h' + f2(w) + 'v' + f2(h) + 'h' + f2(-w) + 'Z"/>' + text(x, y + T.h.lab / 2, words, 'sd-t sd-b sd-devt', 'middle', 0, T.lab));
  }
  return o.join('');
}
// What a deviation covers, by tag and name
function devItems(S, d, g) {
  const nm = designations(d), one = id => {
    if (!id || id === 'site') return plain(said('Site'));
    const f = findAny(d, id);
    if (!f) return '';
    if (f.kind === 'el') return eqTag(nm, f.bay.id, f.el.desig || DEFS[f.el.type].desig);
    if (f.kind === 'bay') return (nm.bays[f.bay.id] ? nm.bays[f.bay.id] + ' ' : '') + plain(said(f.bay.name));
    return f.kind === 'item' ? f.item.desig || f.item.name || plain(said(DEFS[f.item.type].name)) : f.wire ? f.wire.desig || '' : plain(said((f.bus || f.yard || {}).name || ''));
  };
  const all = [...new Set(g.found.map(c => idsOf(c).slice(0, 2).map(one).filter(Boolean).join(' / ') || one('site')))];
  return all.length > 30 ? all.slice(0, 28).concat(plain(said('+ ' + (all.length - 28) + ' more'))) : all;
}
/* The figures a deviation was found at and the one asked for (checks.js, m): 3.14 m, H = 3.55 m.
   Several findings give the range between their least and their most. */
function devFigures(g) {
  const M = g.found.map(c => c.m).filter(Boolean);
  if (!M.length) return ['', ''];
  const [, , u, sym, max] = M[0], say1 = v => u === 'mm' ? Math.round(v * 1000) + ' mm' : u === 'm' ? fm(v) + ' m' : u === 'm³' ? v.toFixed(1) + ' m³' : u === 'kA' ? Math.round(v * 10) / 10 + ' kA' : Math.round(v) + (u === '%' ? '%' : ' ' + u);
  const span = i => { const v = M.map(m => m[i]), a = say1(Math.min(...v)), b = say1(Math.max(...v)); return a === b ? a : a + ' to ' + b; };
  return [span(0), (sym ? sym + ' = ' : max ? '≤ ' : '≥ ') + span(1)];
}

/* The deviation register, a sheet of its own: every finding accepted, what it covers, the
   requirement, the reason and who accepted it. */
function drawRegister(S, d, opts) {
  use(d);
  const sh = effSheet(S, d), print = !!opts.print, T = textSizes(sh), G = sheetGeom(d, sh), { SW, SH, fr, colW, area } = G, sw = swOf(print);
  const V = { kind: 'dev', shapes: [] }, out = [svgHead(SW, SH, print, '')], h = T.h, cp = 1.6;
  out.push('<rect class="sd-paper" x="0" y="0" width="' + SW + '" height="' + SH + '"/>');
  if (d.draw.sheetOn !== false || print) out.push(frame(fr, SW, SH, sw, T));
  const x0 = area.x0 + 4, W = area.x1 - area.x0 - 8, yEnd = area.y1 - 6;
  const cols = [['No.', 0.03], ['Finding', 0.16], ['Items', 0.19], ['Found', 0.08], ['Required', 0.09], ['Basis', 0.13], ['Reason accepted', 0.18], ['By', 0.07], ['Date', 0.07]];
  const fold = (s, w) => wrapW(s, w - 2 * cp, T.note);
  const table = { rects: [], texts: [] };   // (as its DXF writes it, in paper mm)
  let y = area.y0 + 6 + h.head;
  table.texts.push([x0, y, 'DEVIATION REGISTER', T.head]);
  out.push('<g class="sd-annot">' + text(x0, y, 'DEVIATION REGISTER', 'sd-t sd-head', 'start', 0, T.head));
  y += 2 + T.pitch;
  out.push(text(x0, y, 'Findings of the design checks accepted for this project, each with its reason. The same numbers flag the items on the other sheets.', 'sd-t', 'start', 0, T.note));
  y += 3;
  const rowOf = (cells, hh, cls, fs, bold) => {
    let x = x0;
    cells.forEach((ls, i) => {
      const w = W * cols[i][1];
      out.push('<rect class="sd-tbc" x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(hh) + '"/>');
      table.rects.push([x, y, w, hh]);
      ls.forEach((l, j) => { const ty = y + 1.4 + h.note + j * T.pitch; table.texts.push([x + cp, ty, l, fs]); out.push(text(x + cp, ty, l, cls + (bold || !i ? ' sd-b' : ''), 'start', 0, fs)); });
      x += w;
    });
    y += hh;
  };
  const yT = y;
  rowOf(cols.map(c => [c[0]]), T.pitch + 1.8, 'sd-tbl', T.note, true);
  const list = devs(S);
  let shown = 0;
  for (const g of list) {
    const [is, need] = devFigures(g);
    const cells = [g.no, foundWords(g.code), MK + devItems(S, d, g).join(', '), is || '–', need || '–', g.ref || '–', MK + g.why, MK + (g.by || '–'), g.date ? dateText(g.date, ST) : '–'].map((s, i) => fold(s, W * cols[i][1]));
    const hh = Math.max(...cells.map(c => c.length)) * T.pitch + 1.8;
    if (y + hh > yEnd - T.pitch - 2) break;
    rowOf(cells, hh, 'sd-note', T.note);
    shown++;
  }
  out.push('<rect class="sd-tb" x="' + f2(x0) + '" y="' + f2(yT) + '" width="' + f2(W) + '" height="' + f2(y - yT) + '"/>');
  if (shown < list.length) out.push(text(x0, y + 1.5 + h.note, '+ ' + (list.length - shown) + ' more, see the schedule', 'sd-note', 'start', 0, T.note));
  out.push('</g>');
  const map = { k: 1, ox: 0, oy: 0, rot: 0, scale: 0, SW, SH, kind: 'dev', V, toPaper: (a, b) => [a, b], toModel: (a, b) => [a, b], dModel: (a, b) => [a, b], dPaper: (a, b) => [a, b] };
  if (!opts.idp) out.push(drawMarks(S, d, V, V.shapes, map, 'dev', print, sw, T, fr));
  if (!print) out.push('<g class="sd-overlay"></g>');
  if (d.draw.sheetOn !== false || print) out.push(sideColumn(S, d, V, fr, colW, 0, sw, 'dev', print, T));
  out.push('</svg>');
  return { svg: out.join(''), map, table };
}

/* The strips drawn: each its own part of the length, both at the one scale, with a match line at the cut */
function drawStrips(S, d, V, view, opts, G, bb, st, T, sh) {
  const print = !!opts.print, { SW, SH, fr, colW, area } = G, k = 1000 / st.scale, sw = swOf(print);
  const mh = bb.y1 - bb.y0, H = mh * k, gap = 30, total = 2 * H + gap + 24 + 34;
  const top1 = area.y0 + Math.max(6, (area.y1 - area.y0 - total) / 2), cx = (area.x0 + area.x1) / 2 - 12;
  const strips = [[bb.x0, st.xc], [st.xc, bb.x1]].map(([lo, hi], i) => {
    const top = top1 + i * (H + gap), mid = (lo + hi) / 2;
    return { lo, hi, top, X: x => cx + (x - mid) * k, Y: y => top + (bb.y1 - y) * k, bb: { x0: lo, x1: hi, y0: bb.y0, y1: bb.y1 } };
  });
  const out = [];
  out.push(svgHead(SW, SH, print, ''));
  out.push('<defs>' + strips.map((q, i) => '<clipPath id="sdClipS' + i + '"><rect x="' + f2(q.X(q.lo)) + '" y="' + f2(q.top - 8) + '" width="' + f2((q.hi - q.lo) * k) + '" height="' + f2(H + 12) + '"/></clipPath>').join('') +
    '<clipPath id="sdClip"><rect x="' + area.x0 + '" y="' + area.y0 + '" width="' + (area.x1 - area.x0) + '" height="' + (area.y1 - area.y0) + '"/></clipPath>' +
    '<pattern id="sdEarth" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="2.4" class="sd-hatch"/></pattern>' +
    '<pattern id="sdWall" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1.6" class="sd-hatch"/></pattern></defs>');
  out.push('<rect class="sd-paper" x="0" y="0" width="' + SW + '" height="' + SH + '"/>');
  if (d.draw.sheetOn !== false || print) out.push(frame(fr, SW, SH, sw, T));
  strips.forEach((q, i) => {
    const C = p => [q.X(p[0]), q.Y(p[1])], P = p => { const c = C(p); return f2(c[0]) + ',' + f2(c[1]); };
    out.push('<g clip-path="url(#sdClipS' + i + ')">');
    out.push(ground({ x0: q.lo, x1: q.hi }, q.X, q.Y, k, sw, T, d));
    if (V.rs) out.push(rsUnder(V.rs, P));
    const shapes = V.shapes.filter(s => { const b = bboxOf([s]); return b.x1 >= q.lo - 1 && b.x0 <= q.hi + 1; }).sort(farToNear);
    out.push(shapesSvg(shapes, P, C, k, sw, print, drawnAt([cx, q.lo, q.hi, q.top, bb.y1, k])));
    // (the lowest point is written on the strip it falls in)
    if (V.rs) out.push(rsOver(V.rs, P, C, T, x => x >= q.lo && x <= q.hi));
    out.push('</g>');
  });
  out.push('<g class="sd-annot" clip-path="url(#sdClip)">');
  strips.forEach((q, i) => {
    out.push(V.kind === 'sec' ? secAnnot(S, d, V, q.X, q.Y, () => '', k, sw, q.bb, T) : V.kind === 'cut' ? cutAnnot(S, d, V, q.X, q.Y, k, sw, q.bb, T) : sideAnnot(S, d, V, q.X, q.Y, () => '', k, sw, q.bb, T));
    // The match line: a chain-thick line at the cut, the same words at both ends
    const xm = q.X(st.xc), y0 = q.Y(bb.y1) - 3, y1 = q.Y(bb.y0) + 2;
    out.push('<line class="sd-match" x1="' + f2(xm) + '" y1="' + f2(y0) + '" x2="' + f2(xm) + '" y2="' + f2(y1) + '" ' + sw('wall') + '/>');
    out.push(text(xm, y0 - 1.2, 'Match line X–X, see ' + (i ? 'above' : 'below'), 'sd-t sd-b', 'middle', 0, T.note));
  });
  const q2 = strips[1], px0 = Math.min(...strips.map(q => q.X(q.lo))), px1 = Math.max(...strips.map(q => q.X(q.hi)));
  out.push(viewTitle(d, V, x => x, q2.Y, { x0: cx, x1: cx, y0: bb.y0, y1: bb.y1 }, area, st.scale, T));
  out.push(furniture(S, d, V, x => x, y => -y, { x0: px0, x1: px1, y0: -(q2.top + H), y1: -top1 }, area, T, 0));
  out.push('</g>');
  const pick = x => x > st.xc ? 1 : 0;
  const map = {
    k, ox: strips[0].X(0), oy: strips[0].Y(0), rot: 0, scale: st.scale, SW, SH, kind: V.kind, V, strips: 2,
    toPaper: (x, y) => { const q = strips[pick(x)]; return [q.X(x), q.Y(y)]; },
    toModel: (px, py) => { const i = py > (strips[0].top + H + strips[1].top) / 2 ? 1 : 0, q = strips[i]; return [(px - cx) / k + (q.lo + q.hi) / 2, bb.y1 - (py - q.top) / k]; },
    dModel: (dx, dy) => [dx / k, -dy / k], dPaper: (dx, dy) => [dx * k, -dy * k],
  };
  if (!opts.idp) out.push(drawMarks(S, d, V, V.shapes, map, view, print, sw, T, fr));
  if (!print) out.push('<g class="sd-overlay"></g>');
  if (d.draw.sheetOn !== false || print) out.push(sideColumn(S, d, V, fr, colW, st.scale, sw, view, print, T));
  out.push('</svg>');
  let svg = out.join('');
  if (opts.idp) svg = svg.replace(/\bsd(Clip\w*|Earth|Wall)\b/g, opts.idp + '$1');
  return { svg, map };
}

/* The shapes a drop would add, for the preview while a part is dragged over the drawing: the
   owners in ids, from the scene S of the design as it would be, drawn over the sheet that map
   came from. Those in soft are drawn fainter (equipment the drop pushes along its bay). main: the
   one that is selected once it is dropped (a bay, whose equipment then keeps its own colours). */
export function ghostSvg(S, map, ids, soft = [], d = null, main = null) {
  const on = new Set(ids), light = new Set(soft), keep = q => on.has(q.o) || light.has(q.o);
  let shapes;
  // The single line diagram: the diagram as the drop would leave it (sldGhost)
  if (map.kind === 'sld') return d ? sldGhost(map, S, d, null, ids).svg : '';
  const o = elevOrigin(map);
  if (map.kind === 'plan') shapes = project(S.prims.filter(keep), { mode: 'plan' });
  // A scene of loose items only (a drag's preview of one, layoutItem): seen as the view sees it
  else if (o && !S.bays) shapes = project(S.prims.filter(keep), { mode: 'elev', o, h: map.V.h, dmin: -1e9, dmax: 1e9 });
  else if (map.kind === 'sec' && map.V && map.V.bay) shapes = viewShapes(S, 'sec:' + map.V.bay.id, d).shapes.filter(keep);
  else return '';
  const C = p => map.toPaper(p[0], p[1]), P = p => { const q = C(p); return f2(q[0]) + ',' + f2(q[1]); };
  return shapes.sort((a, b) => b.d - a.d || (a.sub || 0) - (b.sub || 0))
    .map(q => shapeSvg(Object.assign({}, q, { o: null }), P, C, map.k, () => '', false).replace('class="', 'class="sd-gh' + (light.has(q.o) ? ' sd-gh-soft' : '') + (main && q.o !== main ? ' sd-gh-in' : '') + ' '))
    .join('');
}

/* The single line diagram as a change would leave it, drawn over the diagram on screen (map): the
   whole diagram of the design as it would be (S, d), lined up on the voltage level the change is
   made in (anchor, a yard's id; else the first level both have), so what stays where it is lies on
   itself. Every owner whose drawing the change alters is drawn where it goes: what is new (an
   owner the diagram on screen does not have, or one of ids) in the preview's colour, what moves
   or changes (the bays pushed along by a new one, tags numbered afresh, a busbar cut in two)
   fainter. dim: the owners whose shapes on screen show where they were, to be faded while the
   preview is up. */
const sigR = v => Math.round(v * 20) / 20;
function primSig(p, dx, dy) {
  const P = q => sigR(q[0] + dx) + ',' + sigR(q[1] + dy);
  if (p.t === 'pl' || p.t === 'pg') return p.t + '|' + p.cls + '|' + (p.dash ? 1 : 0) + '|' + p.pts.map(P).join(' ');
  if (p.t === 'c') return 'c|' + p.cls + '|' + P(p.c) + '|' + sigR(p.r);
  if (p.t === 'tx') return 'tx|' + p.cls + '|' + p.anchor + '|' + P([p.x, p.y]) + '|' + p.size + '|' + (p.rot || 0) + '|' + p.s;
  return '';
}
// Each owner's drawing as one signature (the shapes of no owner, each on its own: '#' + shape)
function ownSigs(prims, dx, dy) {
  const by = new Map();
  for (const p of prims) {
    if (p.t === 'pk') continue;
    const s = primSig(p, dx, dy), k = p.o || '#' + s;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(s);
  }
  const out = new Map();
  for (const [k, v] of by) out.set(k, v.sort().join('\n'));
  return out;
}
export function sldGhost(map, S, d, anchor, ids = []) {
  const scn = sldScene(S, d), H0 = map.sld || {}, H1 = scn.hit || {};
  const band = (H, id) => (H.bands || []).find(b => b.yard === id);
  let a0 = anchor ? band(H0, anchor) : null, a1 = anchor ? band(H1, anchor) : null;
  if (!a0 || !a1) { a0 = a1 = null; for (const b of H0.bands || []) { const c = band(H1, b.yard); if (c) { a0 = b; a1 = c; break; } } }
  const dx = a0 && a1 ? a0.x0 - a1.x0 : 0, dy = a0 && a1 ? a0.rows[0].y - a1.rows[0].y : 0;
  const was = map._own || (map._own = map.scn ? ownSigs(map.scn.prims, 0, 0) : new Map());
  const now = ownSigs(scn.prims, dx, dy), fresh = new Set(ids);
  const kind = new Map();
  for (const [k, s] of now) {
    if (!was.has(k)) kind.set(k, k[0] === '#' ? 'mv' : 'new');
    else if (was.get(k) !== s) kind.set(k, fresh.has(k) ? 'new' : 'mv');
  }
  for (const k of fresh) if (now.has(k)) kind.set(k, 'new');
  const dim = [...was.keys()].filter(k => k[0] !== '#' && (kind.has(k) || !now.has(k)));
  const keyOf = p => p.o || '#' + primSig(p, dx, dy);
  // New on top of what moves, each in its drawing order
  const pick = w => scn.prims.filter(p => p.t !== 'pk' && kind.get(keyOf(p)) === w);
  const paint = (prims, cls) => sldSvg(prims, map.k, map.ox + dx * map.k, map.oy + dy * map.k, false, map.ts || 1).replace(/ data-o="[^"]*"/g, '')
    .replace(/<(polyline|polygon|circle) class="([^"]*)"/g, (m, t, c) => '<' + t + ' class="sd-gh sd-gh-sld' + cls + ' ' + c + '"')
    .replace(/<text class="([^"]*)"/g, (m, c) => '<text class="sd-gh-tx' + cls + ' ' + c + '"');
  return { svg: paint(pick('mv'), ' sd-gh-mv') + paint(pick('new'), ''), dim, dx, dy };
}

// Where a section or an elevation is measured from (model x, y), with map.V.h the way it runs
// The shapes a sheet draws, in the units its marks stand in (marks.js)
export const shapesOn = (S, d, v) => v === 'sld' ? sldLaid(S, d).scn.prims : viewShapes(S, v, d).shapes;
export function elevOrigin(map) {
  if (!map || !map.V || !map.V.h) return null;
  if (map.kind === 'sec' && map.V.bay) return map.V.bay.F.origin;
  if (map.kind === 'side' && map.V.yard) return map.V.o;
  if (map.kind === 'cut') return map.V.line.o;
  return null;
}

/* ---- Shapes, far to near ----------------------------------------------------------------------
   A large yard is ten thousand shapes or more, and each element the page holds costs time every
   time the sheet is laid out and drawn. Shapes that follow one another in the drawing order with
   the same look and the same owner go into one path, as subpaths: lines always (they are
   unfilled, so their order among themselves shows nowhere), filled outlines only while none of
   them overlaps another of the run, so no outline is drawn over one that was nearer before.
   What it looks like, picks and lights up is the same.
   kept: what each shape came to at this place and scale (drawnAt), by its points: the shapes an
   edit leaves alone are the same objects as before it (project.js). */
function shapesSvg(shapes, P, C, k, sw, print, kept) {
  const out = [];
  let head = null, d = [], boxes = [], filled = false;
  const flush = () => { if (head) out.push('<path class="' + head.cls + '"' + head.o + ' d="' + d.join('') + '" ' + head.sw + '/>'); head = null; d = []; boxes = []; };
  for (const s of shapes) {
    if (s.t === 'ring') { flush(); out.push(shapeSvg(s, P, C, k, sw, print)); continue; }
    const st = shapeStyle(s);
    const cls = st.cls + (s.t === 'line' ? ' sd-l' : s.t === 'circle' && s.dot ? ' sd-dot' : '');
    const o = ownAttr(s), w = sw(st.wcls), key = cls + '|' + o + '|' + w;
    const fill = s.t !== 'line' && !/\bsd-(l|sub)\b/.test(cls);
    const by = s.pts || s.c, was = kept.get(by);
    let pd, bx;
    if (was) { if (!was.pd) continue; pd = was.pd; bx = was.bx || (fill ? was.bx = boxOn(s.pts, C) : null); }
    else if (s.t === 'circle') {
      const c = C(s.c), r = Math.max(s.r * k, s.dot ? 0.35 : 0.05);
      pd = 'M' + f2(c[0] - r) + ' ' + f2(c[1]) + 'a' + f2(r) + ' ' + f2(r) + ' 0 1 0 ' + f2(2 * r) + ' 0a' + f2(r) + ' ' + f2(r) + ' 0 1 0 ' + f2(-2 * r) + ' 0Z';
      bx = [c[0] - r, c[1] - r, c[0] + r, c[1] + r];
    } else {
      const q = s.pts.map(P);
      if (!q.length) { kept.set(by, {}); continue; }
      pd = 'M' + q.join('L') + (s.t === 'line' || s.open ? '' : 'Z');
      if (fill) bx = boxOn(s.pts, C);
    }
    if (!was) kept.set(by, { pd, bx });
    // Keep long dashed grid lines separate on screen. A single compound path
    // forces the browser to tessellate every off-screen dash at high zoom.
    if (head && (head.key !== key || head.fill !== fill || d.length >= 200 || (!print && s.cls === 'egrid' && !fill) ||
      (fill && boxes.some(b => bx[0] < b[2] + 0.05 && bx[2] > b[0] - 0.05 && bx[1] < b[3] + 0.05 && bx[3] > b[1] - 0.05)))) flush();
    if (!head) head = { key, fill, cls, o, sw: w };
    d.push(pd);
    if (fill) boxes.push(bx);
  }
  flush();
  return out.join('');
}

function boxOn(pts, C) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { const c = C(p); if (c[0] < x0) x0 = c[0]; if (c[0] > x1) x1 = c[0]; if (c[1] < y0) y0 = c[1]; if (c[1] > y1) y1 = c[1]; }
  return [x0, y0, x1, y1];
}
// What was drawn at a place and scale on the paper, for the last few of them
const DRAWN = new Map();
function drawnAt(at) {
  const k = at.join('|'), m = DRAWN.get(k) || new WeakMap();
  DRAWN.delete(k); DRAWN.set(k, m);
  if (DRAWN.size > 6) DRAWN.delete(DRAWN.keys().next().value);
  return m;
}
/* Far to near, and in a section what lies beyond the cut before what it cuts. The plan's shapes
   come in the order they were in last time but for the few an edit made afresh, so they are put in
   order from there (shapes at one height keep the order they came in). */
const rank = s => s.ly === 'bey' ? 0 : 1;
const farToNear = (a, b) => rank(a) - rank(b) || b.d - a.d || (a.sub || 0) - (b.sub || 0);
let lastOrder = [];
function inOrder(shapes) {
  const at = new Map();
  shapes.forEach((s, i) => at.set(s, i));
  if (at.size !== shapes.length) return shapes.slice().sort(farToNear);
  const l = [];
  for (const s of lastOrder) if (at.has(s)) l.push(s);
  if (l.length < shapes.length) { const had = new Set(l); for (const s of shapes) if (!had.has(s)) l.push(s); }
  return lastOrder = l.sort((a, b) => farToNear(a, b) || at.get(a) - at.get(b));
}

// Whose it is: its owner, and of a bay's conductors which (conductors.js, bay~run)
const OWN = new Map();
function ownAttr(s) {
  if (!s.o) return '';
  const k = s.ru ? s.o + '~' + s.ru : s.o;
  let t = OWN.get(k);
  if (t == null) { if (OWN.size > 9000) OWN.clear(); OWN.set(k, t = ' data-o="' + esc(s.o) + '"' + (s.ru ? ' data-ru="' + esc(k) + '"' : '')); }
  return t;
}
// A shape's classes: what it is drawn as on screen (cls) and its printed line weight (wcls)
function shapeStyle(s) {
  let cls = 'sd-' + (s.L === 'bus' && s.cls === 'cond' ? 'bus' : s.cls);
  if (s.sub) cls = 'sd-sub sd-' + s.cls;
  let wcls = s.sub ? 'sub' : s.L === 'bus' && s.cls === 'cond' ? 'bus' : s.cls;
  // Hidden outlines dashed, what lies beyond a section's cut thin and grey (ISO 128-20)
  if (s.hid) { cls += ' sd-hid'; if (!s.sub) wcls = 'hid'; }
  if (s.ly === 'bey') { cls += ' sd-bey'; wcls = s.sub ? 'sub' : 'bey'; }
  const q = statCls(s.o);
  if (q) { cls += q; if (q === ' sd-is-ex') wcls = 'sub'; }
  return { cls, wcls };
}

/* ---- One shape ----------------------------------------------------------------------------- */
function shapeSvg(s, P, C, k, sw, print) {
  const o = ownAttr(s);
  const { cls, wcls } = shapeStyle(s);
  if (s.t === 'line') {
    // Every conductor one weight, whatever its diameter: a single line, as drawing practice has it
    return '<polyline class="' + cls + ' sd-l"' + o + ' points="' + s.pts.map(P).join(' ') + '" ' + sw(wcls) + '/>';
  }
  if (s.t === 'circle') {
    const r = Math.max(s.r * k, s.dot ? 0.35 : 0.05);
    return '<circle class="' + cls + (s.dot ? ' sd-dot' : '') + '"' + o + ' cx="' + f2(C(s.c)[0]) + '" cy="' + f2(C(s.c)[1]) + '" r="' + f2(r) + '" ' + sw(wcls) + '/>';
  }
  if (s.t === 'ring') {
    const cx = C(s.c)[0], cy = C(s.c)[1], R = s.r * k, r = s.r0 * k;
    return '<path class="' + cls + '"' + o + ' fill-rule="evenodd" d="M' + f2(cx - R) + ' ' + f2(cy) + 'a' + f2(R) + ' ' + f2(R) + ' 0 1 0 ' + f2(2 * R) + ' 0a' + f2(R) + ' ' + f2(R) + ' 0 1 0 ' + f2(-2 * R) + ' 0Z M' + f2(cx - r) + ' ' + f2(cy) + 'a' + f2(r) + ' ' + f2(r) + ' 0 1 0 ' + f2(2 * r) + ' 0a' + f2(r) + ' ' + f2(r) + ' 0 1 0 ' + f2(-2 * r) + ' 0Z" ' + sw(wcls) + '/>';
  }
  const tag = s.open ? 'polyline' : 'polygon';
  return '<' + tag + ' class="' + cls + '"' + o + ' points="' + s.pts.map(P).join(' ') + '" ' + sw(wcls) + '/>';
}

/* ---- Sheet frame and zones ------------------------------------------------------------------ */
/* The grid reference fields. ISO 5457 Table 2 gives each A size its fields, long side by short
   side, 50 mm long measured out from the sheet's axes of symmetry, so the fields at the ends take
   what is left to the frame. ASME Y14.1 Table 4-1 gives each ANSI size its zones, the frame
   divided evenly. */
const FIELDS_ISO = { A0: [24, 16], A1: [16, 12], A2: [12, 8], A3: [8, 6], A4: [6, 4] };
const ZONES_ASME = { B: [4, 2], C: [4, 4], D: [8, 4], E: [8, 8] };
// Field letters: capitals, I and O left out (ISO 5457, ASME Y14.1, AS 1100.101), then AA, BB...
const ZLETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const zoneLetter = j => j < ZLETTERS.length ? ZLETTERS[j] : ZLETTERS[j % ZLETTERS.length].repeat(Math.floor(j / ZLETTERS.length) + 1);
// The edges of the fields along one side, from lo to hi on the frame: n fields
function fieldEdges(lo, hi, mid, n, even) {
  if (even) return Array.from({ length: n + 1 }, (_, i) => lo + (hi - lo) * i / n);
  const half = n / 2, e = [];
  for (let i = -half + 1; i < half; i++) e.push(mid + 50 * i);
  return [lo].concat(e.filter(v => v > lo + 5 && v < hi - 5), [hi]);
}
export function zoneGrid(fr, SW, SH, sheet) {
  const tab = (ST.family === 'ansi' ? ZONES_ASME : FIELDS_ISO)[sheet];
  const zw = fr.x1 - fr.x0, zh = fr.y1 - fr.y0;
  // (a sheet with no row in its table keeps 50 mm fields from its axes)
  const nx = tab ? tab[0] : Math.max(4, 2 * Math.round(zw / 100)), ny = tab ? tab[1] : Math.max(2, 2 * Math.round(zh / 100));
  const even = ST.family === 'ansi';
  return { xs: fieldEdges(fr.x0, fr.x1, SW / 2, nx, even), ys: fieldEdges(fr.y0, fr.y1, SH / 2, ny, even) };
}
function frame(fr, SW, SH, sw, T) {
  const o = [], zs = T.zone, zh2 = T.h.zone / 2;
  const heavy = sw('bld') ? 'stroke-width="' + pen(0.7, ST) + '"' : '';
  o.push('<rect class="sd-frame" x="' + fr.x0 + '" y="' + fr.y0 + '" width="' + (fr.x1 - fr.x0) + '" height="' + (fr.y1 - fr.y0) + '" ' + heavy + '/>');
  // Centring marks: four, at both ends of both axes of symmetry, from the trimmed edge to 5 mm
  // into the drawing space, 0.7 mm (ISO 5457)
  const ln = (x1, y1, x2, y2) => '<line class="sd-frame" x1="' + f2(x1) + '" y1="' + f2(y1) + '" x2="' + f2(x2) + '" y2="' + f2(y2) + '" ' + heavy + '/>';
  const centring = ln(SW / 2, 0, SW / 2, fr.y0 + 5) + ln(SW / 2, fr.y1 - 5, SW / 2, SH) + ln(0, SH / 2, fr.x0 + 5, SH / 2) + ln(fr.x1 - 5, SH / 2, SW, SH / 2);
  if (!ST.zones) return o.join('') + centring;
  // ISO 5457 numbers the fields from the left and letters them from the top; ASME Y14.1 numbers
  // them from the right and letters them from the bottom
  const { xs, ys } = zoneGrid(fr, SW, SH, T.sheet), nx = xs.length - 1, ny = ys.length - 1;
  const asme = ST.zorder === 'asme';
  const numAt = i => String(asme ? nx - i : i + 1), letAt = j => zoneLetter(asme ? ny - 1 - j : j);
  for (let i = 1; i < nx; i++) {
    const x = xs[i];
    o.push('<line class="sd-zone" x1="' + f2(x) + '" y1="' + f2(fr.y0 - 5) + '" x2="' + f2(x) + '" y2="' + fr.y0 + '"/><line class="sd-zone" x1="' + f2(x) + '" y1="' + fr.y1 + '" x2="' + f2(x) + '" y2="' + f2(fr.y1 + 5) + '"/>');
  }
  // Grid references centred in their fields in the border, letters down the sides, numbers along
  const yTop = fr.y0 / 2 + zh2, yBot = (fr.y1 + SH) / 2 + zh2;
  for (let i = 0; i < nx; i++) {
    const x = (xs[i] + xs[i + 1]) / 2;
    o.push(textAt(x, yTop, numAt(i), 'sd-zt', 'middle', 0, zs) + textAt(x, yBot, numAt(i), 'sd-zt', 'middle', 0, zs));
  }
  for (let j = 1; j < ny; j++) {
    const y = ys[j];
    o.push('<line class="sd-zone" x1="' + f2(fr.x0 - 5) + '" y1="' + f2(y) + '" x2="' + fr.x0 + '" y2="' + f2(y) + '"/><line class="sd-zone" x1="' + fr.x1 + '" y1="' + f2(y) + '" x2="' + f2(fr.x1 + 5) + '" y2="' + f2(y) + '"/>');
  }
  for (let j = 0; j < ny; j++) {
    const y = (ys[j] + ys[j + 1]) / 2 + zh2, L = letAt(j);
    o.push(textAt(fr.x0 >= 15 ? fr.x0 - 3.5 : fr.x0 / 2, y, L, 'sd-zt', 'middle', 0, zs) + textAt((fr.x1 + SW) / 2, y, L, 'sd-zt', 'middle', 0, zs));
  }
  return o.join('') + centring;
}

/* ---- Site in plan: boundary, fence symbols, gate ----------------------------------------- */
function sitePlan(S, d, C, sw, print) {
  const o = [], st = S.site, P = p => C(p).map(f2).join(',');
  o.push('<polygon class="sd-boundary" data-o="site" points="' + st.boundary.map(P).join(' ') + '" ' + sw('eq') + '/>');
  // Fence: crosses along every piece, the drawing symbol for a fence line, clear of the gates
  for (const { a, b } of st.runs) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.floor(L / 8));
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n, px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t, [x, y] = C([px, py]);
      if (st.gates.some(g => { const W = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]); return Math.hypot(px - (g.a[0] + g.b[0]) / 2, py - (g.a[1] + g.b[1]) / 2) < (g.ped ? W / 2 + 1 : W); })) continue;
      o.push('<path class="sd-fencex" d="M' + f2(x - 0.9) + ' ' + f2(y - 0.9) + 'l1.8 1.8M' + f2(x - 0.9) + ' ' + f2(y + 0.9) + 'l1.8 -1.8"/>');
    }
  }
  return o.join('');
}

function ground(bb, X, Y, k, sw, T, d) {
  const x0 = X(bb.x0 - 4), x1 = X(bb.x1 + 4), y = Y(0);
  const yr = Y(-0.15), ye = Y(-0.6), eg = !(d && d.draw && d.draw.egrid === false);
  return '<rect class="sd-earth" x="' + f2(x0) + '" y="' + f2(y) + '" width="' + f2(x1 - x0) + '" height="3"/>' +
    '<line class="sd-ground" x1="' + f2(x0) + '" y1="' + f2(y) + '" x2="' + f2(x1) + '" y2="' + f2(y) + '" ' + sw('wall') + '/>' +
    // Crushed rock surfacing, 150 mm, and the earth grid 0.6 m down (IEEE 80), both typical
    '<line class="sd-rock" x1="' + f2(x0) + '" y1="' + f2(yr) + '" x2="' + f2(x1) + '" y2="' + f2(yr) + '"/>' +
    (eg ? '<line class="sd-egrid" x1="' + f2(x0) + '" y1="' + f2(ye) + '" x2="' + f2(x1) + '" y2="' + f2(ye) + '"/>' : '') +
    textAt(x0 + 1, (eg ? ye : yr) + T.h.lab + 1.2, eg ? 'Earth grid 0.6 m below FGL. 150 mm crushed rock' : '150 mm crushed rock', 'sd-tbl', 'start', 0, T.lab);
}

/* ---- The rolling sphere (rolling.js), when the reader has it on ------------------------------
   A light tint under the drawing where the sphere cannot reach; over it, the edge of that zone
   (the plan's line at each switchyard's height, an elevation's lowest reach of the sphere) and, in
   red, each stretch of busbar or conductor the sphere touches. */
const ringD = (rings, P) => rings.map(r => 'M' + r.map(P).join('L') + 'Z').join('');
function rsUnder(R, P) {
  const o = [];
  if (R.kind === 'plan') for (const z of R.zones) o.push('<path class="sd-rs-fill" fill-rule="evenodd" d="' + ringD(z.rings, P) + '"/>');
  else for (const r of rsRuns(R.profile || [])) o.push('<polygon class="sd-rs-fill" points="' + [[r[0][0], 0]].concat(r, [[r[r.length - 1][0], 0]]).map(P).join(' ') + '"/>');
  return o.length ? '<g class="sd-rs">' + o.join('') + '</g>' : '';
}
function rsOver(R, P, C, T, here = () => true, busy = null) {
  const o = [], fs = T.note, h = T.h.note;
  if (R.kind === 'plan') {
    // Each level written once, on one of its rings where the words cover the least of the
    // drawing (and none of another level's words): the longer rings first, then the top
    R.zones.forEach(z => {
      o.push('<path class="sd-rs-line" d="' + ringD(z.rings, P) + '"/>');
      const w = tw(rsLabel(z.level), fs), len = r => r.reduce((a, p, j) => j ? a + Math.hypot(p[0] - r[j - 1][0], p[1] - r[j - 1][1]) : 0, 0);
      let best = null;
      z.rings.map(r => [len(r), r]).sort((a, b) => b[0] - a[0]).forEach(([, r], ri) => {
        const step = Math.max(1, Math.floor(r.length / 160));
        for (let j = 0; j < r.length - 1; j += step) {
          const q = C(r[j]), box = [q[0] - w / 2 - 1, q[1] - h * 0.9, q[0] + w / 2 + 1, q[1] + h * 0.9];
          const score = (busy ? busy.count(box) : 0) + ri * 0.5 + q[1] * 1e-4;
          if (!best || score < best[0]) best = [score, q, box];
        }
      });
      if (!best) return;
      z.label = best[1];
      if (busy) busy.take(best[2]);
    });
  } else {
    for (const r of rsRuns(R.profile || [])) o.push('<polyline class="sd-rs-line" points="' + r.map(P).join(' ') + '"/>');
  }
  // The parts the sphere reaches; a stretch seen end on is a dot. A few are ringed as well, so a
  // two-metre stretch is found on the whole sheet (many need no help)
  const hits = R.hits || [];
  for (const l of hits) o.push('<polyline class="sd-rs-hit" points="' + (l.length > 1 ? l : [l[0], l[0]]).map(P).join(' ') + '"/>');
  if (hits.length <= 12) for (const l of hits) {
    const ps = l.map(C), x0 = Math.min(...ps.map(p => p[0])), x1 = Math.max(...ps.map(p => p[0])), y0 = Math.min(...ps.map(p => p[1])), y1 = Math.max(...ps.map(p => p[1]));
    o.push('<circle class="sd-rs-ring" cx="' + f2((x0 + x1) / 2) + '" cy="' + f2((y0 + y1) / 2) + '" r="' + f2(Math.max(3, Math.hypot(x1 - x0, y1 - y0) / 2 + 1.5)) + '"/>');
  }
  if (R.kind === 'plan') {
    for (const z of R.zones) if (z.label) o.push(haloed(z.label[0], z.label[1] + h / 2, rsLabel(z.level), 'sd-t sd-t-rs', 'middle', 0, fs));
  } else if (R.low && here(R.low[0])) {
    const q = C(R.low);
    o.push(haloed(q[0], q[1] - h * 0.8, rsLabel(R.low[1]), 'sd-t sd-t-rs', 'middle', 0, fs));
  }
  return '<g class="sd-rs">' + o.join('') + '</g>';
}
const rsLabel = v => 'Shielded to ' + (Math.floor(v * 10 + 1e-6) / 10).toFixed(1) + ' m';
/* How much of the plan lies under a box on the paper: the drawing's linework, sampled every
   couple of millimetres, and the labels' places, counted in 2 mm cells; take() marks a box as
   used, so the next label keeps off it. */
function busyOf(V, S, C) {
  const cell = 2, m = new Map(), key = (i, j) => i * 100003 + j;
  const mark = (q, n = 1) => { const k = key(Math.floor(q[0] / cell), Math.floor(q[1] / cell)); m.set(k, (m.get(k) || 0) + n); };
  for (const s of V.shapes) {
    if (s.c) mark(C(s.c));
    const pts = s.pts ? s.pts.map(C) : [];
    for (let j = 0; j < pts.length; j++) {
      const a = pts[j], b = pts[j + 1] || (s.t === 'poly' ? pts[0] : null);
      mark(a);
      if (!b) continue;
      const n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / cell);
      for (let t = 1; t < n && t < 400; t++) mark([a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n]);
    }
  }
  for (const L of S.labels || []) if (L.at) mark(C(L.at), 4);
  const each = (b, f) => { for (let i = Math.floor(b[0] / cell); i <= Math.floor(b[2] / cell); i++) for (let j = Math.floor(b[1] / cell); j <= Math.floor(b[3] / cell); j++) f(key(i, j)); };
  return {
    count: b => { let n = 0; each(b, k => { n += m.get(k) || 0; }); return n; },
    take: b => each(b, k => m.set(k, (m.get(k) || 0) + 1000)),
  };
}

/* ---- Annotation helpers -------------------------------------------------------------------- */
function text(x, y, s, cls = 'sd-t', anchor = 'middle', rot = 0, size) { return textAt(x, y, s, cls, anchor, rot, size); }
// A label over linework: the same text first in the paper colour, stroked wide, so a conductor
// passing behind breaks around it (a second text rather than paint-order, which not every
// program that opens the SVG reads)
function haloed(x, y, s, cls, anchor, rot, size) {
  return textAt(x, y, s, 'sd-halo', anchor, rot, size).replace('<text ', '<text stroke-width="' + f2(0.3 * size) + '" ') + textAt(x, y, s, cls, anchor, rot, size);
}
function textAt(x, y, s, cls = 'sd-t', anchor = 'middle', rot = 0, size) {
  const t = rot ? ' transform="rotate(' + f2(rot) + ' ' + f2(x) + ' ' + f2(y) + ')"' : '';
  const fs = size ? ' font-size="' + f2(size) + '"' : '';
  return '<text class="' + cls + '" x="' + f2(x) + '" y="' + f2(y) + '" text-anchor="' + anchor + '"' + t + fs + '>' + esc(ST.case === 'mixed' ? plain(said(s)) : caps(plain(said(s)))) + '</text>';
}
/* A linear dimension between paper points a and b, its line offset by off (mm) to the left of
   a→b, value in metres. The value stands over the line, read from the bottom or the right
   (ISO 129-1), and goes outside the extension lines when it would not fit between them. With
   the style's figures always level (ASME Y14.5, unidirectional), a figure on a line that is not
   level stands level across it, the line broken round it by the paper's colour. The line's ends
   are the style's terminator: a filled arrow, a narrow one (3:1), an open one, an oblique tick
   or a dot. */
function dim(a, b, off, value, sw, label, T, lettering = text, bases = null) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  if (L < 0.5) return '';
  // (AS 1100.101 4.3.3: arrowheads 3 to 5 mm long)
  const amin = ST.std === 'as' ? 3 : 2.5, fs = T ? T.note : 3.57, ah = T ? Math.max(amin, T.h.note) : amin;
  const ux = dx / L, uy = dy / L, nx = uy, ny = -ux;
  const A = [a[0] + nx * off, a[1] + ny * off], B = [b[0] + nx * off, b[1] + ny * off];
  const sg = Math.sign(off) || 1;
  // (bases: where the extension lines start, for a line that is not beside its points)
  const ext = (p, q) => bases ? extTo(p === a ? bases[0] : bases[1], q) : '<line class="sd-dimx" x1="' + f2(p[0] + nx * sg * 1) + '" y1="' + f2(p[1] + ny * sg * 1) + '" x2="' + f2(q[0] + nx * sg * 1.5) + '" y2="' + f2(q[1] + ny * sg * 1.5) + '"/>';
  const ar = (p, s) => terminator(p, ux * s, uy * s, ah);
  let ang = Math.atan2(dy, dx) * 180 / Math.PI;
  if (ang > 90.01) ang -= 180; if (ang < -90.01) ang += 180;
  const tx = label != null ? label : fl(value);
  const w = tw(tx, fs);
  const inside = L > 2 * ah + 2;
  // Over the line: "up" for text turned by ang
  const r = ang * Math.PI / 180, upx = Math.sin(r), upy = -Math.cos(r), gap = 0.25 * fs;
  let mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
  const hc = T ? T.h.note : 2.5;
  if (w + 2 > L && Math.abs(Math.abs(ang) - 90) < 1 && L >= hc + 1) {
    // A short step in a vertical chain: the figure turns level beside it, so it never runs
    // into the next step's
    const sx = Math.sign(upx) || -1;
    return ext(a, A) + ext(b, B) + '<line class="sd-dim" x1="' + f2(A[0]) + '" y1="' + f2(A[1]) + '" x2="' + f2(B[0]) + '" y2="' + f2(B[1]) + '"/>' +
      (inside ? ar(A, 1) + ar(B, -1) : ar(A, -1) + ar(B, 1)) +
      lettering(mx + sx * (gap + 0.6), my + hc / 2, tx, 'sd-dt', sx < 0 ? 'end' : 'start', 0, fs);
  }
  if (w + 2 > L) {   // too long to sit between: beside the end the text reads towards
    const e = ux * Math.cos(r) + uy * Math.sin(r) >= 0 ? B : A, dir = e === B ? 1 : -1;
    mx = e[0] + ux * dir * (w / 2 + ah + 1); my = e[1] + uy * dir * (w / 2 + ah + 1);
  }
  const line = ext(a, A) + ext(b, B) + '<line class="sd-dim" x1="' + f2(A[0]) + '" y1="' + f2(A[1]) + '" x2="' + f2(B[0]) + '" y2="' + f2(B[1]) + '"/>' +
    (inside ? ar(A, 1) + ar(B, -1) : ar(A, -1) + ar(B, 1));
  if (ST.dimText === 'horiz' && Math.abs(ang) > 1) {
    // Level across a line that is not: centred on it, the line broken round the figure
    const cx = w + 2 > L ? mx : (A[0] + B[0]) / 2, cy = w + 2 > L ? my : (A[1] + B[1]) / 2;
    return line + haloed(cx, cy + hc / 2, tx, 'sd-dt', 'middle', 0, fs);
  }
  return line + lettering(mx + upx * gap, my + upy * gap, tx, 'sd-dt', 'middle', ang, fs);
}
// An extension line from a point to its end of the dimension line: a millimetre off the one, past the other
function extTo(p, q) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (L < 1.2) return '';
  const u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
  return '<line class="sd-dimx" x1="' + f2(p[0] + u[0]) + '" y1="' + f2(p[1] + u[1]) + '" x2="' + f2(q[0] + u[0] * 1.5) + '" y2="' + f2(q[1] + u[1] * 1.5) + '"/>';
}
/* What the designer drew on the sheet (marks.js), in the sheet's own lettering, dimensions, arrowheads
   and level marks; the designer's words stay as they wrote them, in the sheet's case */
export function markKit(S, d, T, print, sw) {
  return { T, tw, print, len: fl, pen: w => pen(w, ST), terminator, text: (x, y, s, cls, an, fs, fig) => text(x, y, fig ? s : MK + s, cls, an, 0, fs),
    dim: q => dim(q.A, q.B, 0, q.v, sw, MK + plain(q.s), T, text, [q.a, q.b]), level: (x, y, v, s) => level(x, y, v, T, '', false, s ? MK + s : '') };
}
function drawMarks(S, d, V, shapes, map, view, print, sw, T, fr) {
  const K = markKit(S, d, T, print, sw), g = marksSvg(S, d, shapes, map, view, K);
  // (for the DXF, which writes the same pieces, and the drawing tools, which draw one being made)
  map.marks = { T, K, shapes, pieces: () => marksOn(d, view).map(m => ({ m, L: piecesOf(S, d, shapes, map, m, K) })) };
  return g && '<clipPath id="sdClipMk"><rect x="' + fr.x0 + '" y="' + fr.y0 + '" width="' + (fr.x1 - fr.x0) + '" height="' + (fr.y1 - fr.y0) + '"/></clipPath><g clip-path="url(#sdClipMk)">' + g + '</g>';
}
// A dimension line's end at p, pointing along (ux, uy) into the line, ah long
function terminator(p, ux, uy, ah) {
  const x = p[0], y = p[1], t = ST.term;
  if (t === 'tick') {
    // An oblique stroke through the end, 45° clockwise from the dimension line (AS 1100.301)
    const c = Math.SQRT1_2, h = ah * 0.5, vx = (ux - uy) * c * h, vy = (uy + ux) * c * h;
    return '<line class="sd-dimx sd-tick" x1="' + f2(x - vx) + '" y1="' + f2(y - vy) + '" x2="' + f2(x + vx) + '" y2="' + f2(y + vy) + '" stroke-width="' + pen(0.35, ST) + '"/>';
  }
  // (AS 1100.101 4.3.4: a dot at least 1.5 mm across)
  if (t === 'dot') return '<circle class="sd-arrow" cx="' + f2(x) + '" cy="' + f2(y) + '" r="' + f2(ST.std === 'as' ? Math.max(0.75, ah * 0.18) : ah * 0.18) + '"/>';
  const w = ah * (t === 'narrow' ? 1 / 6 : 0.24);
  const p1 = f2(x + ux * ah - uy * w) + ' ' + f2(y + uy * ah + ux * w), p2 = f2(x + ux * ah + uy * w) + ' ' + f2(y + uy * ah - ux * w);
  if (t === 'open') return '<path class="sd-dimx" d="M' + p1 + 'L' + f2(x) + ' ' + f2(y) + 'L' + p2 + '"/>';
  return '<path class="sd-arrow" d="M' + f2(x) + ' ' + f2(y) + 'L' + p1 + 'L' + p2 + 'Z"/>';
}

/* ---- Plan annotation ----------------------------------------------------------------------- */
function planAnnot(S, d, xy, P, k, sw, opts, T, rot, V) {
  const o = [], site = S.site, names = designations(d);
  // Bay centre lines
  for (const b of S.bays) {
    const W = b.F.toWorld, a = W([b.x0 - 1, 0, 0]), e = W([b.x1 + 1, 0, 0]);
    if (b.indoor) continue;   // a switchboard's panels: their section marks say where they are cut
    if (d.draw.cl !== false) { const pa = xy(a), pe = xy(e); o.push('<line class="sd-cl" x1="' + f2(pa[0]) + '" y1="' + f2(pa[1]) + '" x2="' + f2(pe[0]) + '" y2="' + f2(pe[1]) + '"/>'); }
    if (b.bay.kind === 'spare' && !b.placed.length) {
      o.push('<polygon class="sd-future" points="' + b.strip.map(P).join(' ') + '"/>');
    }
  }
  // What a mark or a bubble keeps off: plant that stands on its own, and other bays
  const pbox = pg => [Math.min(...pg.map(q => q[0])), Math.min(...pg.map(q => q[1])), Math.max(...pg.map(q => q[0])), Math.max(...pg.map(q => q[1]))];
  const hitAny = (b, list) => list.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
  const plant = [];
  for (const R of Object.values(S.items)) {
    if (DEFS[R.item.type].route) continue;
    try { plant.push(pbox(footprint(R).map(xy))); } catch (e) { /* an item with no outline */ }
  }
  const stripB = S.bays.map(b => pbox(b.strip.map(xy)));
  // ...and the bands the bay dimensions take, past each switchyard's bays
  if (d.draw.dims !== false) for (const yi of S.yards) for (const leg of legsOf(yi)) {
    const G = yardGeom(S, yi, d, k, T, xy, leg);
    if (!G) continue;
    const a = G.U(G.at(G.c0), G.sMax), e = G.U(G.at(G.c1 + 1), G.sMax), q = G.U(G.at(G.c0), G.sMax - G.sg);
    const L = Math.hypot(a[0] - q[0], a[1] - q[1]) || 1, nx = (a[0] - q[0]) / L, ny = (a[1] - q[1]) / L, w = G.c1 > G.c0 ? 18 : 10;
    plant.push(pbox([a, e, [a[0] + nx * w, a[1] + ny * w], [e[0] + nx * w, e[1] + ny * w]]));
  }
  // Section marks (ISO 128-44): every bay has its section, cut on its centre line. A short thick
  // stroke on the centre line past the bay's end, an arrow the way the section looks and the
  // section's letter: past the far end where that is clear, else further out, else past the
  // busbar end. The bay the stage shows has its mark in colour.
  const reserved = [];
  if (d.draw.cl !== false) S.bays.forEach((b, bi) => {
    if (b.noSec) return;   // a panel drawn by its like's section
    const others = stripB.filter((q, j) => j !== bi && !S.bays[j].indoor), tries = [];
    if (b.indoor) {
      // A switchboard's panels stand close: their marks take turns behind and in front of the building
      const nth = S.bays.filter(q => q.indoor && !q.noSec && q.yardId === b.yardId).indexOf(b), back = nth % 2 === 0;
      for (const a of [1, 2.5, 4, 5.5, 7]) tries.push(back ? [b.x1 + a, 1] : [b.x0 - a, -1]);
      for (const a of [1, 2.5, 4]) tries.push(back ? [b.x0 - a, -1] : [b.x1 + a, 1]);
    }
    for (const a of [1, 3, 5, 8, 12, 16, 22]) tries.push([b.x1 + a, 1]);
    for (const a of [1, 3, 5]) tries.push([b.x0 - a, -1]);
    let m = null;
    for (const [a, dir] of tries) {
      const q = secMark(S, b, xy, T, a, dir, b.F.W * k < 16);
      if (!hitAny(q.box, plant) && !hitAny(q.box, others) && !hitAny(q.box, reserved)) { m = q; break; }
    }
    if (!m) m = secMark(S, b, xy, T, b.x1 + 1, 1, b.F.W * k < 16);
    o.push(m.svg.replace('class="sd-secm"', 'class="sd-secm' + (opts.secBay === b.id ? ' sd-secon' : '') + '"'));
    reserved.push(m.box);
  });
  // Bay titles (IEC 81346 tag over the bay's name) at each bay's outer end, staggered outwards from
  // the end until clear of the plant, the other bays and each other, before the section marks
  // take what is left
  const obs = planObstacles(V, xy);
  const sb0 = pbox(site.boundary.map(xy)), titles = [];
  if (d.draw.labels !== false) S.bays.forEach((b, bi) => {
    // The tag alone: the bay's name is in the reference drawings, against its section
    const tag = names.bays[b.id] || b.bay.name || '', nm = '', W = b.F.toWorld;
    if (!tag) return;
    if (b.indoor) {
      // A panel's tag in its own outline, along its depth, where it fits
      const p = b.panels[0], yi = S.yards.find(y => y.id === b.yardId), D = yi && yi.indoor ? yi.indoor.D : 1;
      if (p.w * k < T.h.note + 0.4 || D * k < tw(tag, T.note) + 1) return;
      const c0 = xy(W([D / 2, 0, 0])), c1 = xy(W([D / 2 + 1, 0, 0]));
      let ang = Math.atan2(c1[1] - c0[1], c1[0] - c0[0]) * 180 / Math.PI;
      if (ang > 90.01) ang -= 180; if (ang < -90.01) ang += 180;
      const r = ang * Math.PI / 180;
      titles.push(haloed(c0[0] - Math.sin(r) * T.h.note / 2, c0[1] + Math.cos(r) * T.h.note / 2, tag, 'sd-t sd-t-bay', 'middle', ang, T.note));
      return;
    }
    const w = tw(tag, T.note, true) + 1.6, bh = T.h.note + 1;
    const e0 = xy(W([b.x1, 0, 0])), e1 = xy(W([b.x1 + 1, 0, 0]));
    let ex = e1[0] - e0[0], ey = e1[1] - e0[1]; const el = Math.hypot(ex, ey) || 1; ex /= el; ey /= el;
    const vert = Math.abs(ey) >= Math.abs(ex) * 0.7, others = stripB.filter((q, j) => j !== bi);
    let placed = false;
    for (let i = 0; i < 24; i++) {
      const a = 1 + 1.4 * i, Pp = xy(W([b.x1 + a, 0, 0]));
      let bb, ax, an;
      if (vert) { bb = [Pp[0] - w / 2, ey > 0 ? Pp[1] : Pp[1] - bh, Pp[0] + w / 2, ey > 0 ? Pp[1] + bh : Pp[1]]; ax = Pp[0]; an = 'middle'; }
      else { bb = ex > 0 ? [Pp[0], Pp[1] - bh / 2, Pp[0] + w, Pp[1] + bh / 2] : [Pp[0] - w, Pp[1] - bh / 2, Pp[0], Pp[1] + bh / 2]; ax = ex > 0 ? Pp[0] + 0.8 : Pp[0] - 0.8; an = ex > 0 ? 'start' : 'end'; }
      if (bb[0] < sb0[0] || bb[2] > sb0[2] || bb[1] < sb0[1] || bb[3] > sb0[3] || hitAny(bb, plant) || hitAny(bb, others) || hitAny(bb, reserved)) continue;
      const y1 = bb[1] + T.h.note + 0.4;
      titles.push(haloed(ax, y1, tag, 'sd-t sd-t-bay', an, 0, T.note));
      reserved.push(bb);
      placed = true;
      break;
    }
    if (placed) return;
    // No room at the end: inside the bay on its centre line (over conductors, never over
    // equipment), then on a leader from a free spot near the end
    const fits = (bb) => !(bb[0] < sb0[0] || bb[2] > sb0[2] || bb[1] < sb0[1] || bb[3] > sb0[3] || hitAny(bb, reserved) || obs.boxes.some(q => bb[0] < q[2] && bb[2] > q[0] && bb[1] < q[3] && bb[3] > q[1]));
    for (let a = b.x1 - 1; a > b.x0 + 1 && !placed; a -= 1) {
      const Pp = xy(W([a, 0, 0])), bb = [Pp[0] - w / 2, Pp[1] - bh / 2, Pp[0] + w / 2, Pp[1] + bh / 2], y1 = bb[1] + T.h.note + 0.4;
      if (!fits(bb)) continue;
      titles.push(haloed(Pp[0], y1, tag, 'sd-t sd-t-bay', 'middle', 0, T.note));
      reserved.push(bb); placed = true;
    }
    for (const r of [10, 16, 22, 30, 40]) for (let q = 0; q < 8 && !placed; q++) {
      const ang = q * Math.PI / 4, cx = e0[0] + Math.cos(ang) * (r + w / 2), cy = e0[1] + Math.sin(ang) * (r + bh / 2);
      const bb = [cx - w / 2, cy - bh / 2, cx + w / 2, cy + bh / 2];
      if (!fits(bb) || hitAny(bb, others) || obs.hits(bb)) continue;
      const y1 = bb[1] + T.h.note + 0.4, lx = Math.max(bb[0], Math.min(bb[2], e0[0])), ly = Math.max(bb[1], Math.min(bb[3], e0[1]));
      titles.push('<line class="sd-lead" x1="' + f2(e0[0]) + '" y1="' + f2(e0[1]) + '" x2="' + f2(lx) + '" y2="' + f2(ly) + '"/><circle class="sd-ldot" cx="' + f2(e0[0]) + '" cy="' + f2(e0[1]) + '" r="0.4"/>' +
        textAt(cx, y1, tag, 'sd-t sd-t-bay', 'middle', 0, T.note));
      reserved.push(bb); placed = true;
    }
  });
  o.push(...titles);
  // The structure grid: a bubble on each line between bays, numbered along the busbars, out past
  // the bay dimensions (moved further out where plant stands there)
  if (d.draw.cl !== false) for (const yi of S.yards) for (const leg of legsOf(yi)) {
    const G = yardGeom(S, yi, d, k, T, xy, leg);
    if (!G) continue;
    const { U, sMax, sg, c0, c1, at, n0 } = G, rb = 0.62 * T.h.head + 1.4;
    if ((at(c1 + 1) - at(c0)) / (c1 - c0 + 1) * k < 2.6 * rb) continue;   // too small a scale for a bubble a bay
    let out = (d.draw.dims !== false ? (c1 > c0 ? 14 : 6) : 0) + 3, put = null;
    for (let step = 0; step < 8 && !put; step++, out += 4) {
      const list = [];
      for (let i = c0; i <= c1 + 1; i++) {
        const a = U(at(i), sMax), q = U(at(i), sMax - sg), L = Math.hypot(a[0] - q[0], a[1] - q[1]) || 1;
        const nx = (a[0] - q[0]) / L, ny = (a[1] - q[1]) / L, cc = [a[0] + nx * (out + rb + 3), a[1] + ny * (out + rb + 3)];
        list.push({ a, nx, ny, cc, box: [cc[0] - rb - 0.5, cc[1] - rb - 0.5, cc[0] + rb + 0.5, cc[1] + rb + 0.5], n: n0 + i - c0 });
      }
      if (!list.some(g => hitAny(g.box, plant) || hitAny(g.box, reserved)) || step === 7) put = list;
    }
    for (const g of put) {
      o.push('<line class="sd-gl" x1="' + f2(g.a[0] + g.nx) + '" y1="' + f2(g.a[1] + g.ny) + '" x2="' + f2(g.cc[0] - g.nx * rb) + '" y2="' + f2(g.cc[1] - g.ny * rb) + '"/>');
      o.push('<circle class="sd-gbub" cx="' + f2(g.cc[0]) + '" cy="' + f2(g.cc[1]) + '" r="' + f2(rb) + '"/>');
      o.push(text(g.cc[0], g.cc[1] + T.h.note / 2, String(g.n), 'sd-t sd-b', 'middle', 0, T.note));
      reserved.push(g.box);
    }
  }
  // The bays' dimension chains, drawn later, keep labels off their band
  if (d.draw.dims !== false) for (const yi of S.yards) for (const leg of legsOf(yi)) {
    const G = yardGeom(S, yi, d, k, T, xy, leg);
    if (!G) continue;
    const { U, sMax, sg, c0, c1, at } = G, a = U(at(c0), sMax), b = U(at(c1 + 1), sMax), q = U(at(c0), sMax - sg);
    const L = Math.hypot(a[0] - q[0], a[1] - q[1]) || 1, nx = (a[0] - q[0]) / L, ny = (a[1] - q[1]) / L, h = (c1 > c0 ? 14 : 6) + T.h.note + 1;
    const pts = [a, b, [a[0] + nx * h, a[1] + ny * h], [b[0] + nx * h, b[1] + ny * h]];
    reserved.push([Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))]);
  }
  // How far down the marks and bubbles reach: the view's title goes under them
  planLow = Math.max(-Infinity, ...reserved.map(b => b[3]));
  // Labels: equipment designations, bays, buses, yards, items, kept clear of each other
  if (d.draw.labels !== false) {
    const boxes = reserved.slice(), solid = [];
    const hit = (b, list) => list.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    // A label's box on paper, from its anchor: a label drawn from its start runs right of x
    // Labels stay inside the site boundary: its dimensions run just outside it
    const sb = pbox(site.boundary.map(xy));
    const take = (b, avoidSolid) => { if (hit(b, boxes) || (avoidSolid && hit(b, solid)) || b[0] < sb[0] || b[2] > sb[2] || b[1] < sb[1] || b[3] > sb[3]) return false; boxes.push(b); return true; };
    const free = (x, y, w, h, anchor = 'middle', avoidSolid = false) => {
      const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
      return take([x0, y - h, x0 + w, y + 0.6], avoidSolid);
    };
    // Plant that stands on its own (a transformer, a building, a reactor) keeps names of bays and
    // switchyards off it; roads and trenches carry their own names and may be crossed.
    // A switchyard's title also keeps off the bays' equipment
    const strips = S.bays.map(b => { const pg = b.strip.map(xy); return [Math.min(...pg.map(q => q[0])), Math.min(...pg.map(q => q[1])), Math.max(...pg.map(q => q[0])), Math.max(...pg.map(q => q[1]))]; });
    for (const R of Object.values(S.items)) {
      if (DEFS[R.item.type].route) continue;
      if (R.item.type === 'nwall') { for (const w of wallsOf(R)) solid.push(pbox(w.pg.map(xy))); continue; }   // (its transformer's tag goes inside it)
      let pg; try { pg = footprint(R).map(xy); } catch (e) { continue; }
      solid.push([Math.min(...pg.map(q => q[0])), Math.min(...pg.map(q => q[1])), Math.max(...pg.map(q => q[0])), Math.max(...pg.map(q => q[1]))]);
    }
    // A building's room names go on the plan only where every one of them fits inside its
    // outline, clear of the others; at a small scale the building is drawn bare (its own
    // drawing names the rooms)
    const roomOk = new Set();
    {
      const by = new Map();
      for (const L of S.labels) if (L.kind === 'el' && !S.els[L.o] && S.items[L.o]) { if (!by.has(L.o)) by.set(L.o, []); by.get(L.o).push(L); }
      for (const [id, list] of by) {
        let fb; try { fb = pbox(footprint(S.items[id]).map(xy)); } catch (e) { continue; }
        const bx = list.map(L => { const p = xy(L.at), w = tw(L.text, T.note) + 1; return [p[0] - w / 2, p[1] - T.h.note - 0.6, p[0] + w / 2, p[1]]; });
        const ok = bx.every((b, i) => b[0] > fb[0] + 0.3 && b[2] < fb[2] - 0.3 && b[1] > fb[1] + 0.3 && b[3] < fb[3] - 0.3 && !bx.some((q, j) => j !== i && b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]));
        if (ok) roomOk.add(id);
      }
    }
    const order = { yard: 0, item: 1, bay: 2, bus: 3, wire: 3.5, el: 4 };
    for (let L of S.labels.slice().sort((a, b) => order[a.kind] - order[b.kind])) {
      const p = xy(L.at);
      // On screen a label picks what it names
      const text = (...a) => { const t = textAt(...a); return opts.print || !L.o ? t : t.replace('<text ', '<text data-o="' + esc(L.o) + '" '); };
      const hal = (...a) => { const t = haloed(...a); return opts.print || !L.o ? t : t.replace(/<text class="sd-t /, '<text data-o="' + esc(L.o) + '" class="sd-t '); };
      const fn = T.note, hn = T.h.note;
      if (L.kind === 'yard') {
        const fy = T.title, w = tw(L.text, fy, true);
        for (const c of [{ at: L.at, anchor: 'start' }, ...(L.alts || [])]) {
          const q = xy(c.at), x0 = c.anchor === 'end' ? q[0] - w : q[0], b = [x0, q[1] - T.h.title - 0.6, x0 + w, q[1] + 0.6];
          if (hit(b, strips)) continue;
          if (take(b, true)) { o.push(text(q[0], q[1], L.text, 'sd-t sd-t-yard', c.anchor, 0, fy)); break; }
        }
        continue;
      }
      if (L.kind === 'item') {
        // The tag alone, as a drawing keys its plant: what it is and its rating are in the
        // equipment table beside the plan
        L = Object.assign({}, L, { sub: '' });
        const w = tw(L.text, fn, true), hh = hn + 0.8;
        // Inside the item's outline where it fits; beside a small one (a mast, a kiosk), on the
        // first side that is free, so the name never sits over the symbol
        let fb = null;
        try { const pg = footprint(S.items[L.o]).map(xy); fb = [Math.min(...pg.map(q => q[0])), Math.min(...pg.map(q => q[1])), Math.max(...pg.map(q => q[0])), Math.max(...pg.map(q => q[1]))]; } catch (e) { fb = null; }
        // Inside only a road or a trench: over a building's rooms or a transformer's
        // tank, radiators and bushings the tag would hide the drawing, so it stands beside
        const bare = { road: 1, trench: 1 }[(S.items[L.o] || { item: {} }).item.type];
        const inside = !fb || (bare && w + 4 < fb[2] - fb[0] && hh + 4 < fb[3] - fb[1]);
        const cands = inside ? [[p[0], p[1] - 0.2 * T.pitch, 'middle']] : [
          [fb[2] + 1.2, (fb[1] + fb[3]) / 2 - hh / 2 + hn, 'start'], [fb[0] - 1.2, (fb[1] + fb[3]) / 2 - hh / 2 + hn, 'end'],
          [(fb[0] + fb[2]) / 2, fb[3] + 1 + hn, 'middle'], [(fb[0] + fb[2]) / 2, fb[1] - 1 - hh + hn, 'middle'], [p[0], p[1] - 0.2 * T.pitch, 'middle', 1]];
        for (const [x, y1, an, last] of cands) {
          const y2 = y1 + T.pitch;
          if (free(x, (L.sub ? y2 : y1) + 0.2, w, hh, an, !inside && !last)) {
            o.push(inside ? text(x, y1, L.text, 'sd-t sd-t-item', an, 0, fn) : hal(x, y1, L.text, 'sd-t sd-t-item', an, 0, fn));
            if (L.sub) o.push(inside ? text(x, y2, L.sub, 'sd-t sd-t-sub', an, 0, fn) : hal(x, y2, L.sub, 'sd-t sd-t-sub', an, 0, fn));
            break;
          }
        }
        continue;
      }
      // A conductor's: beside its runs, the longest first, on whichever side is free
      if (L.kind === 'wire') {
        const q = L.route.map(xy), w = tw(L.text, fn, true), hh = hn + 0.8, runs = q.slice(1).map((b, i) => ({ a: q[i], b, L: Math.hypot(b[0] - q[i][0], b[1] - q[i][1]) })).filter(r => r.L > 0.5).sort((a, b) => b.L - a.L);
        let put = false;
        for (const r of runs) for (const t of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const s of [1, -1]) {
          if (put) break;
          const x = r.a[0] + (r.b[0] - r.a[0]) * t, y0 = r.a[1] + (r.b[1] - r.a[1]) * t, nx = -(r.b[1] - r.a[1]) / r.L * s, ny = (r.b[0] - r.a[0]) / r.L * s;
          const cx = x + nx * (w / 2 + 1), cy = y0 + ny * (hh / 2 + 0.8) + hn / 2;
          if (free(cx, cy, w, hh, 'middle', true)) { o.push(hal(cx, cy, L.text, 'sd-t sd-t-item', 'middle', 0, fn)); put = true; }
        }
        if (!put) o.push(hal(p[0], p[1] - 0.2 * T.pitch, L.text, 'sd-t sd-t-item', 'middle', 0, fn));
        continue;
      }
      if (L.kind === 'bay') continue;   // (its number is on its section's mark)
      if (L.kind === 'bus') {
        const w = tw(L.text, fn, true), yb = p[1] + hn / 2, bb = [p[0] - w, yb - hn - 0.4, p[0], yb + 0.6];
        if (!hit(bb, strips) && take(bb)) o.push(text(p[0], yb, L.text, 'sd-t sd-t-bus', 'end', 0, fn));
        continue;
      }
      // Equipment: its code on a short leader ending in a dot on the outer phase, the text in the
      // first clear place beside the bay (clear of conductors, plant and the other tags)
      const R = S.els[L.o];
      if (R && R.F && R.F.ph && R.F.ph.length) {
        const F = R.F, x = R.el.x, W = F.toWorld, tg = stateTag(R.el), code = (R.el.desig || R.defn.desig) + (tg ? ' ' + tg : ''), tws = tw(code, fn, true) + 1.2, hh = hn + 0.9;
        const lats = [F.ph[F.ph.length - 1], F.ph[0]], dones = [];
        let put = false;
        for (const rr of [3.4, 5, 7, 10, 14]) {
          for (let si = 0; si < lats.length && !put; si++) {
            const lat = lats[si], sg = si ? -1 : 1, A = xy(W([x, lat, 0])), Q = xy(W([x, lat + sg, 0])), Tn = xy(W([x + 1, lat, 0]));
            let ex = Q[0] - A[0], ey = Q[1] - A[1], el = Math.hypot(ex, ey) || 1; ex /= el; ey /= el;
            let tx = Tn[0] - A[0], ty = Tn[1] - A[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
            for (const along of [0, 2.2, -2.2, 4.4, -4.4]) {
              const cx = A[0] + ex * rr + tx * along, cy = A[1] + ey * rr + ty * along;
              const an = ex > 0.35 ? 'start' : ex < -0.35 ? 'end' : 'middle';
              const yy = an === 'middle' ? cy + ey * hh / 2 : cy;
              const x0 = an === 'start' ? cx : an === 'end' ? cx - tws : cx - tws / 2, bx = [x0, yy - hh / 2, x0 + tws, yy + hh / 2];
              if (bx[0] < sb[0] || bx[2] > sb[2] || bx[1] < sb[1] || bx[3] > sb[3] || hit(bx, boxes) || obs.hits(bx)) continue;
              boxes.push(bx);
              const ex2 = an === 'start' ? cx - 0.3 : an === 'end' ? cx + 0.3 : cx, ey2 = an === 'middle' ? yy - ey * hh / 2 : yy;
              o.push('<line class="sd-lead" x1="' + f2(A[0]) + '" y1="' + f2(A[1]) + '" x2="' + f2(ex2) + '" y2="' + f2(ey2) + '"/><circle class="sd-ldot" cx="' + f2(A[0]) + '" cy="' + f2(A[1]) + '" r="0.4"/>');
              o.push(textAt(an === 'middle' ? cx : (an === 'start' ? cx + 0.6 : cx - 0.6), yy + hn / 2, code, 'sd-t sd-t-el', an, 0, fn));
              put = true; break;
            }
          }
          if (put) break;
        }
        if (!put) { const wl = tws; if (free(p[0], p[1], wl, hn + 0.6)) o.push(haloed(p[0], p[1] - 0.6, code, 'sd-t sd-t-el', 'middle', 0, fn)); }
        continue;
      }
      if (S.items[L.o] && !roomOk.has(L.o)) continue;
      const wl = tw(L.text, fn) + 1;
      if (free(p[0], p[1] - 0.6 + 0.6, wl, hn + 0.6)) o.push(haloed(p[0], p[1] - 0.6, L.text, 'sd-t sd-t-el', 'middle', 0, fn));
    }
  }
  if (d.draw.dims !== false) {
    // Site: overall width and depth outside the boundary, the fence setback
    const B = site.boundary, dimText = S.tl ? haloed : text;
    // Offset to the side away from the site's centre, whichever way the boundary runs
    const cen = xy([site.W / 2, site.D / 2]);
    // and past any grid bubbles or marks that stand outside the boundary there
    const outOff = (a, b, off, side) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = dy / L, ny = -dx / L;
      const m0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], sgn = side || (Math.hypot(m0[0] + nx - cen[0], m0[1] + ny - cen[1]) > Math.hypot(m0[0] - cen[0], m0[1] - cen[1]) ? 1 : -1);
      for (let o2 = off; o2 < off + 40; o2 += 2) {
        const e = sgn * o2, h = T.h.note + 1;
        const lo = [a[0] + nx * (e - sgn * 1.5), a[1] + ny * (e - sgn * 1.5)], hi = [b[0] + nx * (e + sgn * h), b[1] + ny * (e + sgn * h)];
        const r = [Math.min(lo[0], hi[0]), Math.min(lo[1], hi[1]), Math.max(lo[0], hi[0]), Math.max(lo[1], hi[1])];
        if (!reserved.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) return e;
      }
      return sgn * off;
    };
    if (site.poly) {
      // Land of any shape: the length of each side of 4 m or more, outside it. The side of the
      // line a dimension stands on is the one away from the land, tested a step off its middle.
      const PB = B.map(xy), n = B.length;
      for (let i = 0; i < n; i++) {
        const a = B[i], b = B[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L < 4) continue;
        const pa = PB[i], pb = PB[(i + 1) % n], dx = pb[0] - pa[0], dy = pb[1] - pa[1], l = Math.hypot(dx, dy) || 1;
        const out = !pip([(pa[0] + pb[0]) / 2 + dy / l * 0.5, (pa[1] + pb[1]) / 2 - dx / l * 0.5], PB);
        o.push(dim(pa, pb, outOff(pa, pb, 10, out ? 1 : -1), Math.round(L * 10) / 10, sw, null, T, dimText));
      }
    } else {
      o.push(dim(xy(B[0]), xy(B[1]), outOff(xy(B[0]), xy(B[1]), 14), site.W, sw, null, T, dimText));
      o.push(dim(xy(B[3]), xy(B[0]), outOff(xy(B[3]), xy(B[0]), 14), site.D, sw, null, T, dimText));
      if (site.f > 0) o.push(dim(xy(B[1]), xy([B[1][0], site.f]), -6, site.f, sw, null, T, dimText));
    }
    // A switchboard's building: its length and width outside it
    for (const yi of S.yards) if (yi.house) {
      const H = yi.house.map(xy), cH = [H.reduce((t, q) => t + q[0], 0) / H.length, H.reduce((t, q) => t + q[1], 0) / H.length];
      for (const [i, j] of [[0, 1], [1, 2]]) {
        const a = H[i], e = H[j], L = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, n = [(e[1] - a[1]) / L, -(e[0] - a[0]) / L], m = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2];
        const out = Math.hypot(m[0] + n[0] - cH[0], m[1] + n[1] - cH[1]) > Math.hypot(m[0] - cH[0], m[1] - cH[1]) ? 1 : -1;
        o.push(dim(a, e, out * 5, Math.hypot(yi.house[j][0] - yi.house[i][0], yi.house[j][1] - yi.house[i][1]), sw, null, T));
      }
    }
    // Each yard: the bay chain along its busbars, the bay length
    for (const yi of S.yards) for (const leg of legsOf(yi)) {
      if (leg) o.push(bendDim(yi, leg, xy, k, T, sw));
      const G = yardGeom(S, yi, d, k, T, xy, leg);
      if (!G) continue;
      const { U, sMax, sg, c0, c1, at, bays } = G;
      const D = (u0, u1, off, v) => o.push(sg > 0 ? dim(U(u0, sMax), U(u1, sMax), off, v, sw, null, T) : dim(U(u1, sMax), U(u0, sMax), off, v, sw, null, T));
      for (let i = c0; i <= c1; i++) D(at(i), at(i + 1), 6, at(i + 1) - at(i));
      if (c1 > c0) D(at(c0), at(c1 + 1), 14, at(c1 + 1) - at(c0));
      // Bay length, bus centre line to the end of the longest bay on the + side
      const lb = bays.filter(b => b.bay.side > 0 && b.placed.length).sort((a, b) => b.x1 - a.x1)[0];
      if (lb && yi.buses.length) {
        const W = lb.F.toWorld, s0 = Math.min(...yi.buses.map(v => v.s));
        const last = lb.placed[lb.placed.length - 1].el.x;
        o.push(dim(xy(W([s0, -lb.F.W / 2 - 1, 0])), xy(W([last, -lb.F.W / 2 - 1, 0])), -6, last - s0, sw, null, T));
      }
    }
  }
  // Where each line goes (lines.js lineRoutes): out from its bay to the first structure, then on
  // toward the bearing its line comes from, an arrow and the bay's name with the bearing
  // (a label that would sit on one put down already steps on, away from the site, a line at a time)
  const took = [];
  for (const r of S.routes || []) {
    const p = r.pts.map(xy), e = p[p.length - 1], q = p[p.length - 2];
    const L = Math.hypot(e[0] - q[0], e[1] - q[1]) || 1, ux = (e[0] - q[0]) / L, uy = (e[1] - q[1]) / L, al = 3.2, aw = 1.2;
    o.push('<polyline class="sd-lr' + (r.cable ? ' sd-lrc' : '') + '" data-route="' + r.o + '" points="' + p.map(v => f2(v[0]) + ',' + f2(v[1])).join(' ') + '"/>');
    o.push('<path class="sd-arrow" d="M' + f2(e[0] + ux * al) + ' ' + f2(e[1] + uy * al) + 'L' + f2(e[0] - uy * aw) + ' ' + f2(e[1] + ux * aw) + 'L' + f2(e[0] + uy * aw) + ' ' + f2(e[1] - ux * aw) + 'Z"/>');
    const tx = e[0] + ux * (al + 2), anchor = ux < -0.3 ? 'end' : ux > 0.3 ? 'start' : 'middle';
    const words = String(r.name || '').toUpperCase() + ', ' + compass16(r.bearing) + ' ' + String(r.bearing).padStart(3, '0') + '°';
    const w = tw(words, T.note), h = T.note * 1.6, x0 = anchor === 'end' ? tx - w : anchor === 'start' ? tx : tx - w / 2;
    let ty = e[1] + uy * (al + 2) + 1;
    const hits = y => took.some(b => x0 < b[2] && x0 + w > b[0] && y - h < b[3] && y > b[1]);
    for (let k = 0; k < 12 && hits(ty); k++) ty += uy > 0.3 ? h : -h;
    took.push([x0, ty - h, x0 + w, ty]);
    o.push(text(tx, ty, words, 'sd-t sd-lrt', anchor, 0, T.note));
  }
  return o.join('');
}
// A bearing as the compass point nearest it (N, NNE, NE ... in sixteenths)
function compass16(b) { return ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round((((+b || 0) % 360) + 360) % 360 / 22.5) % 16]; }

/* What a tag keeps off on the plan: the outlines of equipment and structures as boxes, the
   conductors as segments, in paper mm. Big shapes (roads, the site) are not obstacles; a tag may
   stand on them. */
function planObstacles(V, xy) {
  const boxes = [], segs = [], BOX = { eq: 1, ins: 1, st: 1, bld: 1, conc: 1, wall: 1 }, SEG = { cond: 1, cable: 1 };
  for (const s of V && V.shapes || []) {
    if (s.t === 'line' && SEG[s.cls] || (s.t === 'line' && s.L === 'bus')) {
      const q = s.pts.map(xy);
      for (let i = 0; i < q.length - 1; i++) segs.push([q[i], q[i + 1], Math.min(q[i][0], q[i + 1][0]), Math.min(q[i][1], q[i + 1][1]), Math.max(q[i][0], q[i + 1][0]), Math.max(q[i][1], q[i + 1][1])]);
    } else if (BOX[s.cls]) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      const add = q => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); };
      if (s.t === 'circle' || s.t === 'ring') { const c = xy(s.c), r = s.r * (xy([1, 0])[0] - xy([0, 0])[0] === 0 ? Math.abs(xy([0, 1])[1] - xy([0, 0])[1]) : Math.abs(xy([1, 0])[0] - xy([0, 0])[0])); add([c[0] - r, c[1] - r]); add([c[0] + r, c[1] + r]); }
      else if (s.pts && s.t !== 'line') s.pts.map(xy).forEach(add);
      else continue;
      if (x1 - x0 < 60 && y1 - y0 < 60) boxes.push([x0, y0, x1, y1]);
    }
  }
  const ov = (b, q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1];
  const segHit = (sg, r) => {
    // Liang-Barsky: does the segment cross the rectangle?
    let t0 = 0, t1 = 1;
    const dx = sg[1][0] - sg[0][0], dy = sg[1][1] - sg[0][1];
    for (const [p, q] of [[-dx, sg[0][0] - r[0]], [dx, r[2] - sg[0][0]], [-dy, sg[0][1] - r[1]], [dy, r[3] - sg[0][1]]]) {
      if (Math.abs(p) < 1e-9) { if (q < 0) return false; } else { const t = q / p; if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } }
    }
    return true;
  };
  // Both kept in a grid of 8 mm cells by their bounds, so a tag's box asks only what is near it
  // (a large yard has thousands of each, and the labels ask hundreds of times)
  const CELL = 8, cells = new Map(), ck = (i, j) => i * 65536 + j;
  const put = (o, b0, b1, b2, b3) => {
    for (let i = Math.floor(b0 / CELL); i <= Math.floor(b2 / CELL); i++) for (let j = Math.floor(b1 / CELL); j <= Math.floor(b3 / CELL); j++) {
      const k = ck(i, j); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(o);
    }
  };
  for (const q of boxes) put(q, q[0], q[1], q[2], q[3]);
  for (const sg of segs) put(sg, sg[2], sg[3], sg[4], sg[5]);
  const hits = r => {
    for (let i = Math.floor(r[0] / CELL); i <= Math.floor(r[2] / CELL); i++) for (let j = Math.floor(r[1] / CELL); j <= Math.floor(r[3] / CELL); j++) {
      const c = cells.get(ck(i, j));
      if (c) for (const q of c) {
        if (q.length === 4) { if (ov(r, q)) return true; }
        else if (q[2] < r[2] && q[4] > r[0] && q[3] < r[3] && q[5] > r[1] && segHit(q, r)) return true;
      }
    }
    return false;
  };
  return { boxes, segs, hits };
}

const FAR_PLANT = new Set(['statcom', 'syncon', 'pst', 'hfilter']);
/* A switchyard's frame on the plan: U(u, s) to paper, its bays, the columns they use and sMax,
   the line past the bays' far ends the bay dimensions hang from */
// Whether two convex outlines meet
function meet(A, B) {
  for (const [P, Q] of [[A, B], [B, A]]) for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length], n = [q[1] - p[1], p[0] - q[0]], on = pg => pg.map(v => v[0] * n[0] + v[1] * n[1]), a = on(P), b = on(Q);
    if (Math.max(...a) <= Math.min(...b) || Math.max(...b) <= Math.min(...a)) return false;
  }
  return true;
}
function yardGeom(S, yi, d, k, T, xy, leg = 0) {
  if (yi.indoor) return null;   // a switchboard has no bays on a grid: its building is dimensioned
  const y = yi.yard, c = yi.c, at = yi.gr.edge, all = S.bays.filter(b => b.yardId === y.id && inCol(b)), bays = all.filter(b => b.F.leg === leg);   // (a bay in line at a busbar's end has no column)
  if (!bays.length) return null;
  const U = (u, s) => xy(yi.G.at(u, s, leg));
  const pad = d.draw.cl !== false ? Math.max(3, 1 + (21 + T.h.sec) / k) : d.draw.labels !== false ? Math.max(3, 1 + 10 / k) : 3;
  const colsUsed = [...new Set(bays.map(b => b.bay.col))].sort((a, b) => a - b);
  // (a leg runs from the bend before it to the one after it, whatever columns there are free)
  const c0 = leg ? yi.G.legs[leg].col : colsUsed[0], c1 = leg < yi.G.legs.length - 1 ? yi.G.legs[leg + 1].col - 1 : colsUsed[colsUsed.length - 1];
  // Its first line's number: the lines of the legs before it are counted on
  const n0 = c0 - Math.min(...all.map(b => b.bay.col)) + leg + 1;
  // The dimensions and grid bubbles go past the bays on the side that is clear: the front (+s)
  // unless plant or another switchyard's bays stand there (a transformer beside an LV yard)
  // (and past the plant a bay ends on, where that goes on far beyond the bay: a STATCOM, a synchronous condenser)
  const ends = bays.map(b => b.bay.feeds && S.items[b.bay.feeds.item]).filter(R => R && FAR_PLANT.has(R.item.type)).flatMap(R => footprint(R).map(q => yi.G.on(leg, q[0], q[1])[1]));
  const edge = sg => sg > 0 ? Math.max(...bays.map(b => b.bay.side > 0 ? b.x1 : -b.x0), ...ends) + pad : Math.min(...bays.map(b => b.bay.side > 0 ? b.x0 : -b.x1), ...ends) - pad;
  const others = [];
  for (const R of Object.values(S.items)) { if (DEFS[R.item.type].route || R.item.type === 'duct') continue; try { others.push(footprint(R).map(xy)); } catch (e) { /* no outline */ } }
  for (const b of S.bays) if ((b.yardId !== y.id || b.F.leg !== leg && inCol(b)) && b.strip) others.push(b.strip.map(xy));
  const hits = sg => {
    const sE = edge(sg), w = 40 / k, B = [U(at(c0), sE), U(at(c1 + 1), sE), U(at(c1 + 1), sE + sg * w), U(at(c0), sE + sg * w)];
    // (a bend draws the two legs' dimensions together on its inside)
    const legs = yi.G.legs, turn = (leg ? legs[leg].deg - legs[leg - 1].deg : 0) + (leg < legs.length - 1 ? legs[leg + 1].deg - legs[leg].deg : 0);
    return others.filter(q => meet(B, q)).length + (sg * turn > 0 ? 0.5 : 0);
  };
  const sg = hits(1) > hits(-1) ? -1 : 1;
  let sMax = edge(sg);
  for (const line of S.lines || []) {
    if (line.set[0].yard !== y.id) continue;
    const [x, yEnd] = line.end;
    const along = yi.G.on(leg, x, yEnd)[1];
    if (sg * along > sg * sMax) sMax = along + sg * 2 / k;
  }
  return { U, sMax, sg, c0, c1, c, at, bays, n0 };
}
/* Where the busbars bend before leg `leg`: both legs' axes run on to the corner, the angle they turn
   through and how far the corner is from the last line before it and the first after it */
function bendDim(yi, leg, xy, k, T, sw) {
  const A = yi.G.legs[leg - 1], B = yi.G.legs[leg], C = xy(A.corner), turn = B.deg - A.deg, P = q => f2(q[0]) + ',' + f2(q[1]);
  const a = xy(yi.G.at(A.u1, 0, leg - 1)), b = xy(yi.G.at(B.u0, 0, leg)), on = [C[0] - a[0], C[1] - a[1]], L = Math.hypot(...on) || 1, u = [on[0] / L, on[1] / L], v = [(b[0] - C[0]) / L, (b[1] - C[1]) / L];
  const r = Math.max(7, 2.4 * T.h.note), past = [C[0] + u[0] * (r + 4), C[1] + u[1] * (r + 4)], p = [C[0] + u[0] * r, C[1] + u[1] * r], q = [C[0] + v[0] * r, C[1] + v[1] * r];
  const m = [u[0] + v[0], u[1] + v[1]], ml = Math.hypot(...m) || 1, w = T.note * 2.6, at = [C[0] + m[0] / ml * (r + 0.6 * w), C[1] + m[1] / ml * (r + 0.6 * w) + T.h.note / 2];
  return '<polyline class="sd-cl" points="' + [a, C, past].map(P).join(' ') + '"/><polyline class="sd-cl" points="' + P(b) + ' ' + P(C) + '"/><path class="sd-dim" fill="none" d="M' + P(p) + 'A' + f2(r) + ' ' + f2(r) + ' 0 0 ' + (turn > 0 ? 0 : 1) + ' ' + P(q) + '"/>' +
    haloed(at[0], at[1], String(Math.round(Math.abs(turn) * 10) / 10) + '°', 'sd-t', 'middle', 0, T.note) + ((A.run || 0) * k > 8 ? dim(a, C, 0, A.run, sw, null, T) + dim(C, b, 0, A.run, sw, null, T) : '');
}
/* A section mark for bay b on the plan: { svg, box } in paper mm */
function secMark(S, b, xy, T, at, dir, small) {
  const W = b.F.toWorld, L = secLetter(S, b.id);
  if (small) T = Object.assign({}, T, { sec: T.head, h: Object.assign({}, T.h, { sec: T.h.head }) });
  const e0 = xy(W([at, 0, 0])), e1 = xy(W([at + dir, 0, 0]));
  let ux = e1[0] - e0[0], uy = e1[1] - e0[1];
  const n = Math.hypot(ux, uy) || 1; ux /= n; uy /= n;
  const st = small ? 4 : 6, p1 = [e0[0] + ux * st, e0[1] + uy * st];
  // The way the section looks: along +depth, to the left of the bay's x (project.js), on paper
  const q0 = xy([0, 0]), q1 = xy([-Math.sin(b.F.yaw), Math.cos(b.F.yaw)]), vl = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) || 1, vx = (q1[0] - q0[0]) / vl, vy = (q1[1] - q0[1]) / vl, al = 4.5, aw = 1.1;
  const t = [p1[0] + vx * al, p1[1] + vy * al];
  const lc = [t[0] + vx * (0.9 * T.h.sec), t[1] + vy * (0.9 * T.h.sec)];
  const svg = '<line class="sd-secm" x1="' + f2(e0[0]) + '" y1="' + f2(e0[1]) + '" x2="' + f2(p1[0]) + '" y2="' + f2(p1[1]) + '"/>' +
    '<line class="sd-dim" x1="' + f2(p1[0]) + '" y1="' + f2(p1[1]) + '" x2="' + f2(t[0] - vx * 1.6) + '" y2="' + f2(t[1] - vy * 1.6) + '" style="stroke-width:0.35"/>' +
    '<path class="sd-arrow" d="M' + f2(t[0]) + ' ' + f2(t[1]) + 'L' + f2(t[0] - vx * 2.2 - vy * aw) + ' ' + f2(t[1] - vy * 2.2 + vx * aw) + 'L' + f2(t[0] - vx * 2.2 + vy * aw) + ' ' + f2(t[1] - vy * 2.2 - vx * aw) + 'Z"/>' +
    (S.tl ? haloed : text)(lc[0], lc[1] + T.h.sec / 2, L, 'sd-sec', 'middle', 0, T.sec);
  const xs = [e0[0], p1[0], t[0], lc[0] - T.h.sec, lc[0] + T.h.sec], ys = [e0[1], p1[1], t[1], lc[1] - T.h.sec * 0.7, lc[1] + T.h.sec * 0.7];
  return { svg, box: [Math.min(...xs) - 0.5, Math.min(...ys) - 0.5, Math.max(...xs) + 0.5, Math.max(...ys) + 0.5] };
}

/* North arrow: a circle, a half-filled arrow and N, turned by the site's north (degrees,
   clockwise from up the sheet) */
function north(x, y, deg, T) {
  const r = 7, a = 'rotate(' + f2(deg || 0) + ' ' + f2(x) + ' ' + f2(y) + ')';
  return '<g transform="' + a + '"><circle class="sd-na-o" cx="' + f2(x) + '" cy="' + f2(y) + '" r="' + r + '"/>' +
    '<path class="sd-na" d="M' + f2(x) + ' ' + f2(y - r - 2) + 'L' + f2(x + 2.6) + ' ' + f2(y + r - 2) + 'L' + f2(x) + ' ' + f2(y + r - 4.2) + 'Z"/>' +
    '<path class="sd-na-o" d="M' + f2(x) + ' ' + f2(y - r - 2) + 'L' + f2(x - 2.6) + ' ' + f2(y + r - 2) + 'L' + f2(x) + ' ' + f2(y + r - 4.2) + 'Z"/>' +
    text(x, y - r - 3.2, 'N', 'sd-t sd-head', 'middle', 0, T.head) + '</g>';
}

/* ---- Section annotation -------------------------------------------------------------------- */
/* Where the section's cutting plane (the bay's centre line) crosses each busbar phase: along the
   view and up, with the phase's index. A busbar that stops short of the plane is shown where it
   comes nearest, as it is then seen end on. */
function busCuts(S, b) {
  const yard = S.yards.find(y => y.id === b.yardId), O = b.F.origin, h = [Math.cos(b.F.yaw), Math.sin(b.F.yaw)];
  const along = q => (q[0] - O[0]) * h[0] + (q[1] - O[1]) * h[1], depth = q => -(q[0] - O[0]) * h[1] + (q[1] - O[1]) * h[0];
  const out = [];
  for (const bus of yard ? yard.buses : []) {
    const ph = [];
    bus.phases.forEach((pl, i) => {
      let best = null;
      for (let j = 0; j < pl.length - 1; j++) {
        const a = pl[j], e = pl[j + 1], da = depth(a), de = depth(e);
        const t = Math.abs(de - da) < 1e-9 ? 0 : Math.max(0, Math.min(1, da / (da - de)));
        const p = [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t, a[2] + (e[2] - a[2]) * t], m = Math.abs(depth(p));
        if (!best || m < best.m) best = { m, x: along(p), z: p[2], i };
      }
      if (best) ph.push(best);
    });
    if (ph.length) out.push({ bus, ph, yard });
  }
  return out;
}

function secAnnot(S, d, V, X, Y, P, k, sw, bb, T) {
  if (V.bay.indoor) return indoorSecAnnot(S, d, V, X, Y, k, sw, bb, T);
  const o = [], b = V.bay, sf = b.sf, c = b.c, fn = T.note, hn = T.h.note;
  const yard = S.yards.find(y => y.id === b.yardId);
  // Level line at the minimum height of live parts
  // 2 m out from the drawing, but never more than 8 mm on paper: a large scale keeps it on the sheet
  const out = Math.min(2 * k, 8), xH0 = X(bb.x0) - out, xH1 = X(bb.x1) + out, yH = Y(sf.H / 1000);
  if (d.draw.clear !== false) {
    o.push('<line class="sd-safe" x1="' + f2(xH0) + '" y1="' + f2(yH) + '" x2="' + f2(xH1) + '" y2="' + f2(yH) + '"/>');
    o.push(haloed(xH0 + 1, yH - 1, 'H = ' + fm(sf.H / 1000) + ' m, minimum height of live parts (' + (sf.typed.includes('H') ? sf.ref.split(', else ')[0] : 'IEC 61936-1') + ')', 'sd-t sd-t-safe', 'start', 0, fn));
  }
  // Finished ground level: its level mark at the left end of the ground line
  o.push(level(xH0 + 0.65 * hn + 0.5, Y(0), 0, T, 'FGL ', true));
  // The busbars the plane cuts: each phase a small circle on its centre, marked L1 L2 L3, the
  // phase spacing dimensioned over them and the busbar named above (IEC 61936-1 phase to phase)
  const cuts = busCuts(S, b).filter(q => q.ph.some(p => p.x > bb.x0 - 1 && p.x < bb.x1 + 1));
  const seen = [];   // labels so far, [x centre, baseline, width], for the designations to keep off
  for (const q of cuts) {
    const tube = q.bus.type === 'tubular', rm = (tube ? q.yard.c.tube : q.yard.c.cond) / 2, r = Math.max(rm * k, 0.9);
    const ph = q.ph.slice().sort((a, e) => a.x - e.x);
    for (const p of ph) {
      o.push('<circle class="sd-buscut" cx="' + f2(X(p.x)) + '" cy="' + f2(Y(p.z)) + '" r="' + f2(r) + '" ' + sw('cond') + '/>');
      if (d.draw.labels !== false) {
        const lx = X(p.x) + r + 0.6, ly = Y(p.z) + r + hn + 0.4, lw = tw(phaseName(d, p.i), fn, true);
        o.push(haloed(lx, ly, phaseName(d, p.i), 'sd-t sd-t-ph', 'start', 0, fn));
        seen.push([lx + lw / 2, ly, lw + 1]);
      }
    }
    const zt = Math.max(...ph.map(p => p.z)), yd = Y(zt) - r - 5;
    if (d.draw.dims !== false) for (let i = 0; i < ph.length - 1; i++) {
      const a = ph[i], e = ph[i + 1];
      if ((e.x - a.x) * k < 3) continue;
      o.push(dim([X(a.x), Y(a.z) - r], [X(e.x), Y(e.z) - r], Y(a.z) - r - yd, Math.hypot(e.x - a.x, e.z - a.z), sw, null, T));
    }
    if (d.draw.labels !== false) {
      const xm = X((ph[0].x + ph[ph.length - 1].x) / 2);
      const yb = yd - (d.draw.dims !== false ? hn + 2.6 : 1);
      o.push(haloed(xm, yb, q.bus.bus.name, 'sd-t sd-t-bus', 'middle', 0, fn));
      seen.push([xm, yb, tw(q.bus.bus.name, fn, true) + 1]);
    }
  }
  if (d.draw.dims !== false) {
    // Equipment positions along the bay, chained under the ground line
    const xs = b.placed.map(R => R.el.x).filter(x => x >= bb.x0 - 1e-6 && x <= bb.x1 + 1e-6).sort((a, b) => a - b);
    const busXs = cuts.map(q => q.ph.reduce((t, p) => t + p.x, 0) / q.ph.length).filter(x => x > bb.x0 - 1 && x < bb.x1 + 1);
    const pts = [...new Set(xs.concat(busXs).map(v => Math.round(v * 100) / 100))].sort((a, b) => a - b);
    for (let i = 0; i < pts.length - 1; i++) o.push(dim([X(pts[i]), Y(0)], [X(pts[i + 1]), Y(0)], -10, pts[i + 1] - pts[i], sw, null, T));
    if (pts.length > 2) o.push(dim([X(pts[0]), Y(0)], [X(pts[pts.length - 1]), Y(0)], -18, pts[pts.length - 1] - pts[0], sw, null, T));
  }
  if (d.draw.dims !== false && d.draw.levels !== false) {
    // Levels up the right side, each named: ground, top of supports, the lowest live part, the
    // busbars, the gantry beam and its earthwire peak
    const lv = [[0, 'FGL']];
    const sup = b.placed.find(R => R.P.supH)?.P.supH;
    if (sup) lv.push([sup, 'Top of supports']);
    const lows = b.placed.flatMap(R => R.live.map(l => l.lowZ)).filter(v => v > 0);
    if (lows.length) lv.push([Math.min(...lows), 'Lowest live part']);
    for (const bus of yard.buses) lv.push([bus.z, bus.bus.name]);
    const g = b.placed.find(R => R.el.type === 'gantry');
    if (g) { lv.push([g.P.beamZ, 'Gantry beam']); if (g.P.peak > 0) lv.push([g.P.beamZ + g.P.peak, 'Earthwire peak']); }
    else if (b.bay.eq.some(e => e.link)) lv.push([c.spanZ, 'Span']);
    // Levels too close to letter apart on the sheet keep the lower one
    const L = [];
    for (const [v, n] of lv.map(([v, n]) => [Math.round(v * 100) / 100, n]).sort((a, e) => a[0] - e[0])) {
      if (L.length && Math.abs(v - L[L.length - 1][0]) < 1e-6) { if (!L[L.length - 1][1].split(', ').includes(n)) L[L.length - 1][1] += ', ' + n; continue; }
      if (!L.length || (v - L[L.length - 1][0]) * k >= T.pitch + 0.5) L.push([v, n]);
    }
    // A step too short for its figure has it level beside the chain: room for it off the view
    const turned = L.slice(1).map((v, i) => tw(fl(v[0] - L[i][0]), T.note)).filter((w, i) => w + 2 > (L[i + 1][0] - L[i][0]) * k);
    const xr = X(bb.x1) + 8 + (turned.length ? Math.max(...turned) + 1 : 0);
    for (let i = 0; i < L.length - 1; i++) o.push(dim([xr, Y(L[i][0])], [xr, Y(L[i + 1][0])], 0, L[i + 1][0] - L[i][0], sw, null, T));
    for (const [v, n] of L) o.push(level(xr + 9, Y(v), v, T, '', false, v ? n : ''));
  }
  if (d.draw.labels !== false) {
    // Designations (IEC 81346) over the equipment, each on a leader ending in a dot on it
    for (const R of b.placed) {
      if (R.el.x < bb.x0 - 1e-6 || R.el.x > bb.x1 + 1e-6) continue;
      const top = Math.max(...R.term.flatMap(t => Object.values(t).map(v => v[2])), 1);
      const x = X(R.el.x);
      const tg = stateTag(R.el), s = (R.el.desig || R.defn.desig) + (tg ? ' ' + tg : ''), w = tw(s, fn, true) + 2;
      let y = Y(top) - 6 - hn;
      while (seen.some(q => Math.abs(q[0] - x) < (q[2] + w) / 2 && Math.abs(q[1] - y) < T.pitch)) y -= T.pitch + 0.5;
      seen.push([x, y, w]);
      o.push('<line class="sd-lead" x1="' + f2(x) + '" y1="' + f2(y + 1) + '" x2="' + f2(x) + '" y2="' + f2(Y(top)) + '"/>');
      o.push('<circle class="sd-ldot" cx="' + f2(x) + '" cy="' + f2(Y(top)) + '" r="0.45"/>');
      o.push(haloed(x, y, s, 'sd-t sd-t-el', 'middle', 0, fn));
    }
  }
  return o.join('');
}
/* ---- A switchboard's section and front view (indoor.js) ------------------------------------
   The section is cut on the panel's middle phase, across the room: the operating aisle in front,
   the panel, the access corridor behind, the trench under the cable compartment. Under it the
   room's widths; up the right its levels; in the aisle each part named on a leader. */
// The switchyards the notes name the busbars of: one that is only the open ground of a GIS has none (standalone.js)
const withBus = S => { const l = S.yards.filter(yi => (yi.yard.buses || []).length); return l.length ? l : S.yards; };
function indoorSub(d, V) {
  const b = V.bay, nm = designations(d).bays, p = b.panels[0], tag = nm[b.id] ? nm[b.id] + ' ' : '';
  const typ = (V.typ || []).map(id => nm[id]).filter(Boolean);
  return tag + b.bay.name + (typ.length ? ', typical of ' + typ.join(', ') : '') + '. Panel ' + fm(p.w) + ' m wide, ' + fm(p.D || p.sp.D) + ' m deep';
}
function levelsAt(L0, k, T, xr, sw) {
  const o = [], L = [];
  for (const [v, n] of L0.map(([v, n]) => [Math.round(v * 100) / 100, n]).sort((a, e) => a[0] - e[0])) {
    if (L.length && Math.abs(v - L[L.length - 1][0]) < 1e-6) { if (!L[L.length - 1][1].split(', ').includes(n)) L[L.length - 1][1] += ', ' + n; continue; }
    if (!L.length || (v - L[L.length - 1][0]) * k >= T.pitch + 0.5) L.push([v, n]);
  }
  return { L, xr };
}
function drawLevels(o, L0, Y, k, T, xr, sw) {
  const { L } = levelsAt(L0, k, T, xr, sw);
  for (let i = 0; i < L.length - 1; i++) o.push(dim([xr, Y(L[i][0])], [xr, Y(L[i + 1][0])], 0, L[i + 1][0] - L[i][0], sw, null, T));
  for (const [v, n] of L) o.push(level(xr + 9, Y(v), v, T, '', false, v ? n : ''));
}
function roomLevels(G, yi) {
  const lv = [[0, 'FGL'], [G.F, 'FFL'], [G.F + G.H, 'Top of panels'], [G.F + G.room, 'Ceiling'], [G.Hr, 'Roof'], [G.trench.z, G.base ? 'Cable room floor' : 'Trench floor']];
  if (G.Hd > G.H + 0.05) lv.push([G.F + G.Hd, 'Arc gas duct']);
  for (const bus of yi.buses) if (bus.z > 0) lv.push([bus.z, 'Busbars']);
  return lv;
}
function indoorSecAnnot(S, d, V, X, Y, k, sw, bb, T) {
  const o = [], b = V.bay, yi = S.yards.find(y => y.id === b.yardId), G = yi && yi.indoor, fn = T.note, hn = T.h.note;
  if (!G) return '';
  const I = G.inner, top = G.Hr + 0.6, gear = G.gear;
  o.push(level(X(Math.min(bb.x0, ductReach(b, V.h)[0])) - Math.min(2 * k, 8) + 0.65 * hn + 0.5, Y(0), 0, T, 'FGL ', true));
  if (d.draw.dims !== false) {
    // Over the roof: the operating aisle, the panel, the access corridor behind it, and the room
    const pts = [I.s0, 0, G.D, I.s1];
    for (let i = 0; i < pts.length - 1; i++) o.push(dim([X(pts[i]), Y(top)], [X(pts[i + 1]), Y(top)], 8, pts[i + 1] - pts[i], sw, null, T));
    o.push(dim([X(I.s0), Y(top)], [X(I.s1), Y(top)], 16, I.s1 - I.s0, sw, null, T));
    if (d.draw.levels !== false) drawLevels(o, roomLevels(G, yi), Y, k, T, X(bb.x1) + 8, sw);
  }
  if (d.draw.labels !== false) {
    // The room's parts, written in them
    const mid = (I.s0 + 0) / 2;
    if ((0 - I.s0) * k > tw('Operating aisle', fn) + 2) o.push(haloed(X(mid), Y(G.F + 0.12), 'Operating aisle', 'sd-t sd-t-bus', 'middle', 0, fn));
    const tm = (G.trench.s0 + G.trench.s1) / 2;
    const under = G.base ? 'Cable room' : 'Cable trench';
    if ((G.trench.s1 - G.trench.s0) * k > tw(under, fn) + 1) o.push(haloed(X(tm), Y(G.trench.z + 0.12) - 0.4, under, 'sd-t sd-t-bus', 'middle', 0, fn));
    // Each part (IEC 81346 designation and what it is) at the panel front on a leader to it
    const marks = [];
    for (const R of b.placed) {
      const own = V.shapes.filter(s => s.o === R.el.id && s.ly === 'cut');
      if (!own.length) continue;
      const q = bboxOf(own), cx = Math.max(q.x0, Math.min(q.x1, (q.x0 + q.x1) / 2)), cz = (q.y0 + q.y1) / 2;
      const nm = partName(R.el.type, gear, G.hv, b.duct), tg = stateTag(R.el);
      marks.push({ x: cx, z: cz, s: (R.el.desig || R.defn.desig) + (tg ? ' ' + tg : '') + (nm ? '  ' + nm : '') });
    }
    marks.sort((a, e) => e.z - a.z);
    // A column at the panel front, in the aisle where the words fit there, else outside the front wall
    const wMax = Math.max(0, ...marks.map(m => tw(m.s, fn))), inAisle = X(-0.08) - 2 - wMax > X(I.s0) + 1;
    const xa = inAisle ? X(-0.08) : X(G.outer.s0) - 2, seen = [];
    for (const m of marks) {
      let y = Y(m.z);
      while (seen.some(v => Math.abs(v - y) < T.pitch)) y += T.pitch;
      seen.push(y);
      const tx = xa - 2 - tw(m.s, fn);
      o.push('<line class="sd-lead" x1="' + f2(xa - 1.5) + '" y1="' + f2(y - hn / 2 + 0.2) + '" x2="' + f2(X(m.x)) + '" y2="' + f2(Y(m.z)) + '"/>');
      o.push('<circle class="sd-ldot" cx="' + f2(X(m.x)) + '" cy="' + f2(Y(m.z)) + '" r="0.45"/>');
      o.push(haloed(tx, y, m.s, 'sd-t sd-t-el', 'start', 0, fn));
    }
  }
  // The gas-to-air bushings outside, where they stand on the cut: their tag, and their terminals over the ground
  const reach = ductReach(b, V.h);
  if (reach[0] < reach[1]) {
    const R = b.duct.R, t = R.term.hv[1], at = (t[0] - b.F.origin[0]) * V.h[0] + (t[1] - b.F.origin[1]) * V.h[1], left = at < 0, xd = X(left ? reach[0] : reach[1]) + (left ? 17 : -4);
    if (d.draw.labels !== false) o.push(haloed(X(at), Y(t[2]) - 3, R.item.desig || 'GAB1', 'sd-t sd-t-el', 'middle', 0, fn));
    if (d.draw.dims !== false) o.push(dim([xd, Y(0)], [xd, Y(t[2])], 0, t[2], sw, null, T));
  }
  return o.join('');
}
/* The front view: the line-up seen from the aisle, each panel's width under it and its tag and
   name over it, the room's levels up the right. */
function indoorSideAnnot(S, d, V, X, Y, k, sw, bb, T) {
  const o = [], yi = V.yard, G = yi.indoor, fn = T.note, names = designations(d).bays;
  o.push(level(X(bb.x0) - Math.min(2 * k, 8) + 0.65 * T.h.note + 0.5, Y(0), 0, T, 'FGL ', true));
  const ps = G.panels;
  if (d.draw.dims !== false && ps.length) {
    // (under the trench, clear of the cables in it)
    const yb = Y(G.trench.z - 0.3);
    for (const p of ps) o.push(dim([X(p.u0), yb], [X(p.u1), yb], -4, p.w, sw, null, T));
    o.push(dim([X(ps[0].u0), yb], [X(ps[ps.length - 1].u1), yb], -12, ps[ps.length - 1].u1 - ps[0].u0, sw, null, T));
    const ext = [ps[ps.length - 1].u1, ps[ps.length - 1].u1 + G.ext];
    if (G.ext > 0.1) o.push(dim([X(ext[0]), yb], [X(ext[1]), yb], -4, G.ext, sw, 'Extension ' + fl(G.ext), T));
    if (d.draw.levels !== false) drawLevels(o, roomLevels(G, yi), Y, k, T, X(bb.x1) + 8 + T.note * 2, sw);
  }
  if (d.draw.labels !== false) {
    const yt = Y(G.F + G.Hd) - 2;
    for (const p of ps) {
      const tag = (names[p.bay.id] || '') + (p.part === 'riser' ? '.2' : p.part === 'bt' ? '.1' : '');
      const nm = p.part ? ROLE[p.part] : p.bay.name, w = p.w * k;
      if (tag && tw(tag, fn) < w - 0.6) o.push(haloed(X(p.uc), yt, tag, 'sd-t sd-t-bay', 'middle', 0, fn));
      if (tw(nm, fn) < w - 0.6) o.push(text(X(p.uc), Y(G.F + 0.12), nm, 'sd-t', 'middle', 0, fn));
      else if (G.F + p.sp.H > 0 && tw(nm, fn) < (p.sp.H - 0.3) * k) o.push(text(X(p.uc) + T.h.note / 2, Y(G.F + 0.15), nm, 'sd-t', 'start', -90, fn));
    }
  }
  return o.join('');
}

/* A level mark (ISO 129-1, ISO 7519): a filled triangle standing on the level, the figure in
   metres beside it, then what the level is, if named. pre goes before the figure (FGL). */
function level(x, y, v, T, pre = '', zero = false, name = '') {
  const h = T.h.note, w = 0.65 * h;
  const fig = pre + levelText(v, ST, zero);
  return '<path class="sd-lvl" d="M' + f2(x - w) + ' ' + f2(y - h) + 'h' + f2(2 * w) + 'l' + f2(-w) + ' ' + f2(h) + 'z"/>' +
    '<line class="sd-lvll" x1="' + f2(x - w - 1) + '" y1="' + f2(y) + '" x2="' + f2(x + w + 1 + (name ? 0 : 0)) + '" y2="' + f2(y) + '"/>' +
    text(x + w + 0.8, y - 0.9, fig, 'sd-t sd-t-lvl', 'start', 0, T.note) +
    (name ? text(x + w + 1.6 + tw(fig, T.note), y - 0.9, name, 'sd-t sd-t-lvn', 'start', 0, T.note) : '');
}

/* The section lines the designer drew (sheetset.js), on the plan: a chain line, a heavy stroke and an
   arrow the way it is looked at from each end, and its letter */
function cutMarks(S, d, xy, T, opts, print) {
  const o = [];
  for (const c of d.cuts || []) {
    const K = cutLine(d, c), a = xy(K.o), e = xy(K.e), L = Math.hypot(e[0] - a[0], e[1] - a[1]);
    if (L < 1) continue;
    const u = [(e[0] - a[0]) / L, (e[1] - a[1]) / L], q = xy([K.o[0] - K.h[1], K.o[1] + K.h[0]]), vl = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1, v = [(q[0] - a[0]) / vl, (q[1] - a[1]) / vl];
    const id = print ? '' : ' data-o="' + c.id + '"', on = opts.secBay === 'cut:' + c.id ? ' sd-secon' : '', w = 6, al = 5, lt = cutLetter(S, d, c.id);
    o.push('<line class="sd-secl"' + id + ' x1="' + f2(a[0]) + '" y1="' + f2(a[1]) + '" x2="' + f2(e[0]) + '" y2="' + f2(e[1]) + '"/>');
    if (!print) o.push('<line class="sd-mkhit"' + id + ' x1="' + f2(a[0]) + '" y1="' + f2(a[1]) + '" x2="' + f2(e[0]) + '" y2="' + f2(e[1]) + '"/>');
    for (const [p, s] of [[a, 1], [e, -1]]) {
      const i = [p[0] + u[0] * s * w, p[1] + u[1] * s * w], t = [p[0] + v[0] * al, p[1] + v[1] * al], g = [t[0] + v[0] * 0.95 * T.h.sec, t[1] + v[1] * 0.95 * T.h.sec];
      o.push('<g' + id + '><line class="sd-secm' + on + '" x1="' + f2(p[0]) + '" y1="' + f2(p[1]) + '" x2="' + f2(i[0]) + '" y2="' + f2(i[1]) + '"/><line class="sd-dim" x1="' + f2(p[0]) + '" y1="' + f2(p[1]) + '" x2="' + f2(t[0] - v[0] * 1.6) + '" y2="' + f2(t[1] - v[1] * 1.6) + '" style="stroke-width:0.35"/>' +
        '<path class="sd-arrow" d="M' + f2(t[0]) + ' ' + f2(t[1]) + 'L' + f2(t[0] - v[0] * 2.4 - v[1] * 1.2) + ' ' + f2(t[1] - v[1] * 2.4 + v[0] * 1.2) + 'L' + f2(t[0] - v[0] * 2.4 + v[1] * 1.2) + ' ' + f2(t[1] - v[1] * 2.4 - v[0] * 1.2) + 'Z"/>' + haloed(g[0], g[1] + T.h.sec / 2, lt, 'sd-sec', 'middle', 0, T.sec) + '</g>');
    }
  }
  return o.join('');
}
/* A section on a line drawn on the plan: ground level, the busbars the plane cuts with their phases,
   the equipment it passes through named and chained, the switchyard's height H over what it cuts, and
   the levels up the right side */
// Where a site place stands on a cut: along its line, and off it
const onCut = K => q => [(q[0] - K.o[0]) * K.h[0] + (q[1] - K.o[1]) * K.h[1], (q[1] - K.o[1]) * K.h[0] - (q[0] - K.o[0]) * K.h[1]];
// The part of a cut each outdoor switchyard takes, over which its live parts keep their height
export function cutHeights(S, V) {
  const out = [];
  for (const yi of S.yards) {
    if (yi.indoor) continue;
    const own = new Set(S.bays.filter(b => b.yardId === yi.id).flatMap(b => [b.id, ...b.placed.map(R => R.el.id)]).concat(yi.buses.map(b => b.id)));
    const q = bboxOf(V.shapes.filter(s => s.ly === 'cut' && own.has(s.o)));
    if (isFinite(q.x0)) out.push({ yi, x0: q.x0, x1: q.x1 });
  }
  return out;
}
// What a cut passes through within a metre of its centre: [along it, id, tag, name]
export function cutThings(S, d, V) {
  const at = onCut(V.line);
  const names = designations(d), on = [];
  for (const R of Object.values(S.els)) { const p = at(R.F.toWorld([R.el.x, R.el.dy || 0, 0])); if (R.F.W && Math.abs(p[1]) <= 1 + Math.abs(R.F.ph[2] || 0)) on.push([p[0], R.el.id, eqTag(names, R.bay.id, R.el.desig || R.defn.desig), R.defn.short || R.defn.name]); }
  for (const R of Object.values(S.items)) { if (DEFS[R.item.type].route) continue; const p = at([R.item.x, R.item.y]); if (Math.abs(p[1]) <= 1) on.push([p[0], R.item.id, R.item.desig || DEFS[R.item.type].name, '']); }
  return on.sort((a, e) => a[0] - e[0]);
}
function cutAnnot(S, d, V, X, Y, k, sw, bb, T) {
  const o = [], K = V.line, fn = T.note, hn = T.h.note, seen = [], lv = [[0, 'FGL']], at = onCut(K);
  const inX = x => x >= bb.x0 - 1e-6 && x <= bb.x1 + 1e-6;
  o.push(level(X(bb.x0) - Math.min(2 * k, 8) + 0.65 * hn + 0.5, Y(0), 0, T, 'FGL ', true));
  // The height live parts keep over each switchyard's part of the section
  if (d.draw.clear !== false) for (const { yi, x0, x1 } of cutHeights(S, V)) {
    if (x1 < bb.x0 || x0 > bb.x1) continue;
    const a = X(Math.max(x0, bb.x0)) - 3, e = X(Math.min(x1, bb.x1)) + 3, y = Y(yi.sf.H / 1000);
    o.push('<line class="sd-safe" x1="' + f2(a) + '" y1="' + f2(y) + '" x2="' + f2(e) + '" y2="' + f2(y) + '"/>', haloed(a + 1, y - 1, 'H = ' + fm(yi.sf.H / 1000) + ' m, ' + yi.yard.name, 'sd-t sd-t-safe', 'start', 0, fn));
  }
  // The busbars it cuts
  for (const yi of S.yards) for (const bus of yi.buses) {
    if (!bus.phases) continue;
    const ph = [];
    bus.phases.forEach((pl, i) => { for (let j = 0; j + 1 < pl.length; j++) { const a = at(pl[j]), e = at(pl[j + 1]); if (a[1] * e[1] > 0 || Math.abs(a[1] - e[1]) < 1e-6) continue; const t = a[1] / (a[1] - e[1]), x = a[0] + (e[0] - a[0]) * t; if (inX(x)) ph.push({ i, x, z: pl[j][2] + (pl[j + 1][2] - pl[j][2]) * t }); } });
    if (!ph.length) continue;
    ph.sort((a, e) => a.x - e.x);
    const r = Math.max((bus.type === 'tubular' ? yi.c.tube : yi.c.cond) / 2 * k, 0.9), yd = Y(Math.max(...ph.map(p => p.z))) - r - 5;
    for (const p of ph) {
      o.push('<circle class="sd-buscut" cx="' + f2(X(p.x)) + '" cy="' + f2(Y(p.z)) + '" r="' + f2(r) + '" ' + sw('cond') + '/>');
      if (d.draw.labels !== false) { const s = phaseName(d, p.i), w = tw(s, fn, true), x = X(p.x) + r + 0.6, y = Y(p.z) + r + hn + 0.4; o.push(haloed(x, y, s, 'sd-t sd-t-ph', 'start', 0, fn)); seen.push([x + w / 2, y, w + 1]); }
    }
    if (d.draw.dims !== false) for (let i = 0; i + 1 < ph.length; i++) if ((ph[i + 1].x - ph[i].x) * k >= 3) o.push(dim([X(ph[i].x), Y(ph[i].z) - r], [X(ph[i + 1].x), Y(ph[i + 1].z) - r], Y(ph[i].z) - r - yd, ph[i + 1].x - ph[i].x, sw, null, T));
    if (d.draw.labels !== false) { const x = X((ph[0].x + ph[ph.length - 1].x) / 2), y = yd - (d.draw.dims !== false ? hn + 2.6 : 1); o.push(haloed(x, y, bus.bus.name, 'sd-t sd-t-bus', 'middle', 0, fn)); seen.push([x, y, tw(bus.bus.name, fn, true) + 1]); }
    lv.push([Math.max(...ph.map(p => p.z)), bus.bus.name]);
  }
  // What it passes through within a metre of its centre: named, and chained under the ground
  const on = cutThings(S, d, V).filter(q => inX(q[0]));
  if (d.draw.dims !== false) {
    const pts = [...new Set([bb.x0, bb.x1].concat(on.map(q => q[0])).map(v => Math.round(v * 100) / 100))].sort((a, e) => a - e).filter((v, i, l) => !i || (v - l[i - 1]) * k >= 2);
    if (pts.length > 2) for (let i = 0; i + 1 < pts.length; i++) o.push(dim([X(pts[i]), Y(0)], [X(pts[i + 1]), Y(0)], -10, pts[i + 1] - pts[i], sw, null, T));
    o.push(dim([X(bb.x0), Y(0)], [X(bb.x1), Y(0)], pts.length > 2 ? -18 : -10, bb.x1 - bb.x0, sw, null, T));
  }
  if (d.draw.labels !== false) for (const [x0, id, s] of on) {
    const q = bboxOf(V.shapes.filter(v => v.o === id && !v.hid));
    if (!isFinite(q.y1)) continue;
    const x = X(x0), top = Y(q.y1), w = tw(s, fn, true) + 2;
    let y = top - 6 - hn;
    while (seen.some(v => Math.abs(v[0] - x) < (v[2] + w) / 2 && Math.abs(v[1] - y) < T.pitch)) y -= T.pitch + 0.5;
    seen.push([x, y, w]);
    o.push('<line class="sd-lead" x1="' + f2(x) + '" y1="' + f2(y + 1) + '" x2="' + f2(x) + '" y2="' + f2(top) + '"/><circle class="sd-ldot" cx="' + f2(x) + '" cy="' + f2(top) + '" r="0.45"/>', haloed(x, y, s, 'sd-t sd-t-el', 'middle', 0, fn));
  }
  if (d.draw.dims !== false && d.draw.levels !== false) {
    const top = bboxOf(V.shapes.filter(s => s.ly === 'cut'));
    if (isFinite(top.y1) && top.y1 > 0.5) lv.push([top.y1, 'Highest point cut']);
    drawLevels(o, lv, Y, k, T, X(bb.x1) + 8 + T.note * 2, sw);
  }
  return o.join('');
}

function sideAnnot(S, d, V, X, Y, P, k, sw, bb, T) {
  if (V.yard.indoor) return indoorSideAnnot(S, d, V, X, Y, k, sw, bb, T);
  const o = [];
  o.push(level(X(bb.x0) - Math.min(2 * k, 8) + 0.65 * T.h.note + 0.5, Y(0), 0, T, 'FGL ', true));
  if (d.draw.dims !== false) {
    const yi = V.yard, at = yi.gr.edge, cols = S.bays.filter(b => b.yardId === yi.id && inCol(b) && b.F.leg === V.leg).map(b => b.bay.col);
    if (cols.length) {
      const c0 = Math.min(...cols), c1 = Math.max(...cols);
      for (let i = c0; i <= c1; i++) if (at(i + 1) >= bb.x0 && at(i) <= bb.x1) o.push(dim([X(at(i)), Y(0)], [X(at(i + 1)), Y(0)], -10, at(i + 1) - at(i), sw, null, T));
      // Each column's bays named under its width, when the name fits it
      if (d.draw.labels !== false) for (let i = c0; i <= c1; i++) {
        if (at(i + 1) < bb.x0 || at(i) > bb.x1) continue;
        const names = S.bays.filter(b => b.yardId === yi.id && inCol(b) && b.bay.col === i).map(b => b.bay.name).join(' / ');
        if (names && tw(names, T.note) < (at(i + 1) - at(i)) * k - 1) o.push(text(X((at(i) + at(i + 1)) / 2), Y(0) + 10 + T.pitch + 1.5, names, 'sd-t', 'middle', 0, T.note));
      }
    }
  }
  if (d.draw.dims !== false && d.draw.levels !== false) {
    // Levels up the right side: ground, the busbars, the highest gantry beam
    const yi = V.yard, lv = [[0, 'FGL']];
    for (const bus of yi.buses) lv.push([bus.z, bus.bus.name]);
    const gs = Object.values(S.els).filter(R => R.yard && R.yard.id === yi.id && R.el.type === 'gantry');
    if (gs.length) lv.push([Math.max(...gs.map(R => R.P.beamZ)), 'Gantry beam']);
    const L = [];
    for (const [v, n] of lv.map(([v, n]) => [Math.round(v * 100) / 100, n]).sort((a, e) => a[0] - e[0])) {
      if (L.length && Math.abs(v - L[L.length - 1][0]) < 1e-6) { if (!L[L.length - 1][1].split(', ').includes(n)) L[L.length - 1][1] += ', ' + n; continue; }
      if (!L.length || (v - L[L.length - 1][0]) * k >= T.pitch + 0.5) L.push([v, n]);
    }
    const xr = X(bb.x1) + 8 + T.note * 2;
    for (let i = 0; i < L.length - 1; i++) o.push(dim([xr, Y(L[i][0])], [xr, Y(L[i + 1][0])], 0, L[i + 1][0] - L[i][0], sw, null, T));
    for (const [v, n] of L) o.push(level(xr + 9, Y(v), v, T, '', false, v ? n : ''));
  }
  return o.join('');
}

/* ---- North arrow and legend, in a free corner of the drawing area ----------------------------- */
function furniture(S, d, V, X, Y, bb, area, T, rot) {
  const o = [], m = V.kind === 'plan' ? [26, 30, 26, 30] : [30, 22, 78, 52];   // left, top, right, bottom
  const busy = [X(bb.x0) - m[0], Y(bb.y1) - m[1], X(bb.x1) + m[2], Y(bb.y0) + m[3]];
  const hit = (b, q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1];
  const taken = [busy];
  const corner = (w, h, order) => {
    for (const c of order) {
      const x0 = c[0] ? area.x1 - 4 - w : area.x0 + 4, y0 = c[1] ? area.y1 - 4 - h : area.y0 + 4, b = [x0, y0, x0 + w, y0 + h];
      if (!taken.some(q => hit(b, q))) { taken.push(b); return b; }
    }
    return null;
  };
  if (V.kind === 'plan' && ST.north) {
    const b = corner(22, 26, [[1, 0], [0, 0], [1, 1], [0, 1]]);
    if (b) o.push(north((b[0] + b[2]) / 2, b[1] + 15, (d.site.north || 0) - 90 * (rot || 0), T));
  }
  const rows = ST.legend ? legendItems(S, V) : [];
  if (!rows.length) return o.join('');
  const rh = Math.max(T.pitch * 1.25, 5), sx = 14, pad = 2.5;
  const w = pad * 2 + sx + 3 + Math.max(tw('LEGEND', T.head, true) - sx - 3, ...rows.map(r => tw(r[1], T.note))), h = pad * 2 + T.h.head + 2 + rows.length * rh;
  const b = corner(w, h, [[0, 1], [0, 0], [1, 1], [1, 0]]);
  if (!b) return o.join('');
  o.push('<rect class="sd-lgb" x="' + f2(b[0]) + '" y="' + f2(b[1]) + '" width="' + f2(w) + '" height="' + f2(h) + '"/>');
  o.push(text(b[0] + pad, b[1] + pad + T.h.head, 'LEGEND', 'sd-t sd-head', 'start', 0, T.head));
  rows.forEach(([k, label], i) => {
    const yc = b[1] + pad + T.h.head + 2 + rh * (i + 0.5), x0 = b[0] + pad, x1 = x0 + sx, xm = (x0 + x1) / 2;
    const ln = cls => '<line class="' + cls + '" x1="' + f2(x0) + '" y1="' + f2(yc) + '" x2="' + f2(x1) + '" y2="' + f2(yc) + '"/>';
    let g = '';
    if (k === 'boundary') g = ln('sd-boundary');
    else if (k === 'fence') g = ln('sd-fence') + '<path class="sd-fencex" d="M' + f2(xm - 0.9) + ' ' + f2(yc - 0.9) + 'l1.8 1.8M' + f2(xm - 0.9) + ' ' + f2(yc + 0.9) + 'l1.8 -1.8"/>';
    else if (k === 'cl') g = ln('sd-cl');
    else if (k === 'secm') g = '<line class="sd-secm" x1="' + f2(x0) + '" y1="' + f2(yc) + '" x2="' + f2(x0 + 5) + '" y2="' + f2(yc) + '"/><path class="sd-arrow" d="M' + f2(x0 + 5) + ' ' + f2(yc + 3) + 'l-1 -2.2h2z"/>' + text(x0 + 9, yc + T.h.note / 2, 'A', 'sd-sec', 'middle', 0, T.note);
    else if (k === 'grid') g = '<circle class="sd-gbub" cx="' + f2(xm) + '" cy="' + f2(yc) + '" r="' + f2(rh * 0.38) + '"/>' + text(xm, yc + T.h.lab / 2, '1', 'sd-t sd-b', 'middle', 0, T.lab);
    else if (k === 'bus') g = ln('sd-bus sd-l');
    else if (k === 'cond') g = ln('sd-cond sd-l');
    else if (k === 'road') g = '<rect class="sd-road" x="' + f2(x0) + '" y="' + f2(yc - 1.5) + '" width="' + sx + '" height="3"/>';
    else if (k === 'trench') g = '<rect class="sd-trench" x="' + f2(x0) + '" y="' + f2(yc - 1.2) + '" width="' + sx + '" height="2.4"/>';
    else if (k === 'cut') g = '<rect class="sd-eq" x="' + f2(x0 + 2) + '" y="' + f2(yc - 1.6) + '" width="' + (sx - 4) + '" height="3.2"/>';
    else if (k === 'bey') g = '<rect class="sd-eq sd-bey" x="' + f2(x0 + 2) + '" y="' + f2(yc - 1.6) + '" width="' + (sx - 4) + '" height="3.2"/>';
    else if (k === 'hid') g = '<polyline class="sd-eq sd-hid" points="' + f2(x0) + ',' + f2(yc) + ' ' + f2(x1) + ',' + f2(yc) + '"/>';
    else if (k.startsWith('is-')) { const q = [f2(x0 + 2), f2(yc - 1.6), f2(x1 - 2), f2(yc + 1.6)]; g = '<rect class="sd-eq sd-' + k + '" x="' + q[0] + '" y="' + q[1] + '" width="' + (sx - 4) + '" height="3.2"/>' + (k === 'is-rm' ? '<path class="sd-rmx" d="M' + q[0] + ' ' + q[1] + 'L' + q[2] + ' ' + q[3] + 'M' + q[0] + ' ' + q[3] + 'L' + q[2] + ' ' + q[1] + '"/>' : ''); }
    else if (k === 'egrid') g = ln('sd-egrid');
    else if (k === 'buscut') g = ln('sd-dimx') .replace('sd-dimx', 'sd-dimx" style="stroke:none') + '<circle class="sd-buscut" cx="' + f2(xm) + '" cy="' + f2(yc) + '" r="1"/>' + text(xm + 1.8, yc + T.h.lab / 2 + 0.3, phaseName(d, 0), 'sd-t sd-t-ph', 'start', 0, T.lab);
    else if (k === 'safe') g = ln('sd-safe');
    else if (k === 'lvl') g = '<path class="sd-lvl" d="M' + f2(xm - 1.2) + ' ' + f2(yc - 1.8) + 'h2.4l-1.2 1.8z"/><line class="sd-lvll" x1="' + f2(x0 + 2) + '" y1="' + f2(yc) + '" x2="' + f2(x1 - 2) + '" y2="' + f2(yc) + '"/>';
    else if (k === 'ground') g = '<rect class="sd-earth" x="' + f2(x0) + '" y="' + f2(yc) + '" width="' + sx + '" height="2"/>' + ln('sd-ground');
    else if (k === 'rsz') g = '<rect class="sd-rs-fill" x="' + f2(x0) + '" y="' + f2(yc - 1.6) + '" width="' + sx + '" height="3.2"/><rect class="sd-rs-line" x="' + f2(x0) + '" y="' + f2(yc - 1.6) + '" width="' + sx + '" height="3.2"/>';
    else if (k === 'rsl') g = '<rect class="sd-rs-fill" x="' + f2(x0) + '" y="' + f2(yc) + '" width="' + sx + '" height="1.8"/>' + ln('sd-rs-line');
    else if (k === 'rshit') g = ln('sd-rs-hit');
    o.push(g + text(x1 + 3, yc + T.h.note / 2, label, 'sd-t', 'start', 0, T.note));
  });
  return o.join('');
}
function legendItems(S, V) {
  const rows = legendBase(S, V), R = V.rs;
  if (STAT && STAT.any) for (const s of usedStatuses(STAT)) if (s !== 'new') rows.push(['is-' + s, STATUS[s].name]);
  if (R) {
    if (R.kind === 'plan' ? R.zones.length : (R.profile || []).some(q => q[1] > 0.05)) rows.push(R.kind === 'plan' ? ['rsz', 'Shielded to the height marked, sphere R ' + R.Rs + ' m'] : ['rsl', 'Lowest reach of the sphere, R ' + R.Rs + ' m']);
    if ((R.hits || []).length) rows.push(['rshit', 'Reached by the sphere']);
  }
  return rows;
}
function legendBase(S, V) {
  const has = t => Object.values(S.items).some(R => R.item.type === t);
  if (V.kind === 'plan') {
    return [['boundary', 'Site boundary'], S.site && S.site.runs.length ? ['fence', 'Perimeter fence'] : null, ['cl', 'Bay centre line'], ['secm', 'Section mark'],
      ['grid', 'Structure grid'], ['bus', 'Busbar'], ['cond', 'Conductor'], has('road') ? ['road', 'Road'] : null, has('trench') ? ['trench', 'Cable trench, covered'] : null,
      S.site && S.site.grid && S.site.gridShown !== false ? ['egrid', 'Earth grid, 0.6 m deep'] : null].filter(Boolean);
  }
  const rows = [['cut', 'Cut or near the plane'], ['bey', 'Beyond the plane']];
  if (!V.shapes.some(s => s.ly === 'bey')) rows.splice(1, 1);
  if (V.shapes.some(s => s.hid)) rows.push(['hid', 'Hidden outline']);
  const inside = V.kind === 'sec' ? V.bay.indoor : V.yard && V.yard.indoor;
  if ((V.kind === 'sec' || V.kind === 'cut') && !inside) rows.push(['buscut', 'Busbar cut, its phase']);
  if (!inside) rows.push(['safe', 'H, least height of live parts']);
  rows.push(['lvl', ST.units === 'imperial' ? 'Level above FGL, ft' : 'Level above FGL, m'], ['ground', 'Finished ground level']);
  if (inside && V.kind === 'side') { rows[0][1] = 'The switchboard'; for (const r of rows) if (r[0] === 'bey') r[1] = 'Seen beyond it'; return rows; }
  if (V.kind === 'side') { rows[0][1] = 'This switchyard'; for (const r of rows) if (r[0] === 'bey') r[1] = 'Seen beyond it'; return rows.filter(r => r[0] !== 'safe'); }
  return rows;
}

/* ---- The drawing set: each sheet's number and name ----------------------------------------- */
// A sheet's number and name: the designer's own (d.sheets), else what it shows
export function sheetOf(S, d, v) { const q = sheetBase(S, d, v), own = d.sheets && d.sheets[v]; return own ? { no: own.no || q.no, name: own.name || q.name } : q; }
export function sheetBase(S, d, v) {
  const base = d.meta.dwg || 'SD-001';
  if (v === 'sld') return { no: base + '-00', name: 'Single line diagram' };
  if (v.startsWith('sec:')) {
    const L = sectioned(S), i = L.findIndex(b => b.id === secOf(S, v.slice(4)));
    if (i >= 0) { const tg = designations(d).bays[L[i].id]; return { no: base + '-1' + String(i + 1).padStart(2, '0'), name: 'Section ' + secLetter(S, L[i].id) + '–' + secLetter(S, L[i].id) + ', ' + (tg ? tg + ' ' : '') + L[i].bay.name + (L[i].indoor ? ' panel' : '') }; }
  }
  if (v.startsWith('side:')) {
    const l = sides(S), i = l.findIndex(e => e.id === v);
    if (i >= 0) return { no: base + '-2' + String(i + 1).padStart(2, '0'), name: 'Side elevation, ' + l[i].name };
  }
  if (v.startsWith('cut:')) {
    const c = cutOf(d, v), i = (d.cuts || []).indexOf(c), L = c && cutLetter(S, d, c.id);
    if (c) return { no: base + '-3' + String(i + 1).padStart(2, '0'), name: 'Section ' + L + '–' + L + (c.name ? ', ' + c.name : '') };
  }
  if (v === 'dev') return { no: base + '-90', name: 'Deviation register' };
  return { no: base + '-01', name: 'General arrangement, plan' };
}
// The file name a sheet's copies go by (no extension): the title and the sheet's number, as the title block says
export function sheetFile(S, d, view) {
  return (String(d.meta.title || 'substation').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'substation') + '-' + sheetOf(S, d, view || 'plan').no.toLowerCase();
}
// The drawing set in order: the single line diagram, the plan, the sections, the elevations, the section
// lines, the register; those the designer left out of the set are not in it
export const allSheets = (S, d) => ['sld', 'plan'].concat(sectioned(S).map(b => 'sec:' + b.id), sides(S).map(e => e.id), (d.cuts || []).map(c => 'cut:' + c.id), devs(S).length ? ['dev'] : []);
const setOf = (S, d) => allSheets(S, d).filter(v => !(d.sheets && d.sheets[v] && d.sheets[v].off));
const viewIdOf = V => V.kind === 'cut' ? 'cut:' + V.cut.id : V.kind === 'sec' ? 'sec:' + V.bay.id : V.kind === 'side' ? 'side:' + V.yard.id + (V.leg ? '@' + V.leg : '') : V.kind;

/* The view's own title under it, underlined, with its scale and a scale bar: PLAN, SECTION B–B,
   SIDE ELEVATION. A section's title names its bay and gives the bay width and phase spacing,
   the two figures the section cannot show. */
let planLow = -Infinity;
function viewTitle(d, V, X, Y, bb, area, scale, T) {
  const name = V.kind === 'plan' ? 'PLAN' : V.kind === 'sec' || V.kind === 'cut' ? 'SECTION ' + V.letter + '–' + V.letter : 'SIDE ELEVATION';
  const sub = V.kind === 'sec' && V.bay.indoor ? indoorSub(d, V)
    : V.kind === 'sec' ? (designations(d).bays[V.bay.id] ? designations(d).bays[V.bay.id] + ' ' : '') + V.bay.bay.name + (V.bay.bay.free ? '. Phase spacing ' : '. Bay width ' + fm(V.bay.F.W) + ' m, phase spacing ') + fm(Math.abs(V.bay.F.ph[1] - V.bay.F.ph[0]) || V.bay.c.p) + ' m'
    : V.kind === 'side' && V.yard.indoor ? V.yard.yard.name + ', front view of the switchboard from the operating aisle'
    : V.kind === 'side' ? V.yard.yard.name + (legsOf(V.yard).length > 1 ? ', leg ' + (V.leg + 1) : '') : V.kind === 'cut' ? V.cut.name || '' : '';
  const board = V.kind === 'side' && V.yard.indoor;
  const under = V.kind === 'plan' ? Math.max(Y(bb.y0) + (d.draw.dims !== false ? 24 : 8), planLow + 4)
    : board ? Math.max(Y(bb.y0), Y(V.yard.indoor.trench.z - 0.3) + (d.draw.dims !== false ? 18 : 6)) + 4
    : Math.max(Y(bb.y0), Y(0) + (d.draw.dims !== false ? 18 : 6)) + 4 + (V.kind === 'side' && d.draw.labels !== false ? T.pitch : 0);
  const y1 = under + T.h.head + 2, y2 = y1 + T.h.note + 2.4, y3 = y2 + (sub ? T.pitch : 0), ybar = y3 + 2.5;
  if (y2 > area.y1 - 2) return '';
  const x = Math.max(area.x0 + 60, Math.min(area.x1 - 60, X((bb.x0 + bb.x1) / 2)));
  const w = tw(name, T.head, true);
  let o = text(x, y1, name, 'sd-t sd-head', 'middle', 0, T.head) +
    '<line class="sd-uline" x1="' + f2(x - w / 2) + '" y1="' + f2(y1 + 1) + '" x2="' + f2(x + w / 2) + '" y2="' + f2(y1 + 1) + '"/>';
  if (sub) o += text(x, y2, sub, 'sd-t', 'middle', 0, T.note);
  o += text(x, y3, 'Scale ' + scaleText(scale, ST), 'sd-t', 'middle', 0, T.note);
  if (ST.sbar && ybar + 3 + T.h.note < area.y1 - 2) o += scaleBar(x, ybar, scale, T);
  return o;
}
/* A scale bar of five parts, about 60 to 120 mm long, its ends figured in metres (feet in imperial) */
function scaleBar(xc, y, scale, T) {
  const imp = ST.units === 'imperial', k = (imp ? 304.8 : 1000) / scale, steps = imp ? [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000] : [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  const L = steps.find(m => m * k >= 60) || steps[steps.length - 1], n = 5, seg = L * k / n, x0 = xc - L * k / 2, hb = 1.2;
  let o = '';
  for (let i = 0; i < n; i++) o += '<rect class="sd-sbar' + (i % 2 ? '' : ' sd-sbar-on') + '" x="' + f2(x0 + i * seg) + '" y="' + f2(y) + '" width="' + f2(seg) + '" height="' + hb + '"/>';
  const yn = y + hb + 1 + T.h.note;
  o += text(x0, yn, '0', 'sd-t sd-dt', 'middle', 0, T.note) + text(x0 + 2 * seg, yn, String(Math.round(2 * L / n * 100) / 100), 'sd-t sd-dt', 'middle', 0, T.note) +
    text(x0 + L * k, yn, imp ? MK + L + ' ft' : L + ' m', 'sd-t sd-dt', 'middle', 0, T.note);
  return o;
}

/* The notes a sheet prints of itself, each with the key it can be left off by (d.noteOff) and all of
   them true to the drawing: [[key, words]] */
export function stdNotes(S, d, V) {
  use(d);
  const imp = ST.units === 'imperial', fgl = 'finished ground level (FGL ' + levelText(0, ST, true) + '), unless noted.', cut = V.kind === 'sec' || V.kind === 'cut', o = [];
  const add = (k, s) => o.push([k, s]);
  if (V.kind === 'dev') { add('found', 'Each finding is as the checks read it on the date of this drawing. A finding that reads differently later has to be accepted again.'); return o; }
  if (V.kind === 'sld') {
    add('nts', 'Not to scale. One line stands for the three phases.');
    // (IEEE 315 on a sheet to ASME; Australia's AS/NZS 1102 takes its symbols from IEC 60617)
    add('symbols', 'Symbols to ' + (ST.std === 'asme' ? 'IEEE 315' : ST.std === 'as' ? 'AS/NZS 1102 (IEC 60617)' : 'IEC 60617') + '. Designations as on the plan.');
    add('order', 'Each bay shows its equipment in the order it stands in the bay. ' + (d.draw && d.draw.prot ? 'Protection and metering are shown by device number (IEEE C37.2); settings and secondary wiring are not.' : 'Protection, control and metering circuits are not shown.'));
    for (const yi of withBus(S)) { const yd = yi.yard; add('yards', yd.name + ': ' + (SCHEMES[yd.scheme] || '').toLowerCase() + ', Um ' + yd.Um + ' kV, LIWV ' + yd.LI + ' kV' + (yd.SI ? ', SIWV ' + yd.SI + ' kV' : '') + '.'); }
    return o;
  }
  add('units', imp ? 'All dimensions in feet and inches and levels in feet above ' + fgl : ST.dimu === 'mm' ? 'All dimensions in millimetres and levels in metres above ' + fgl : 'All dimensions in metres and levels in metres above ' + fgl);
  add('prelim', 'Preliminary layout for planning, not for construction. Equipment outlines are typical; replace them with the chosen manufacturer\'s data before detailed design.');
  if (V.kind === 'sec' && V.bay.indoor) add('cut', 'Section cut on the middle phase of the panel, looking the way the arrows on the plan point. Heavy lines are cut or near the plane; thin grey lines lie beyond it. Panel outline and compartments are typical of the gear named; the maker\'s drawings govern.');
  else if (cut) add('cut', 'Section cut on the ' + (V.kind === 'cut' ? 'line marked ' + V.letter + '–' + V.letter + ' on the plan' : 'bay centre line') + ', looking the way the arrows on the plan point. Heavy lines are cut or near the plane; thin grey lines lie beyond it' + (V.kind === 'cut' && V.cut.depth ? ', as far as ' + fm(V.cut.depth) + ' m' : '') + '. Busbars cut by the plane are drawn as circles, phases ' + [0, 1, 2].map(i => phaseName(d, i)).join(', ') + '.');
  if (V.kind !== 'plan') add('footings', 'Foundations are typical, 1.2 m deep, shown dashed. ' + (S.site && S.site.gridShown === false ? 'The earth grid is not shown.' : 'The earth grid (IEEE 80) is shown chain-dotted 0.6 m below FGL, under 150 mm of crushed rock.'));
  if (V.kind === 'plan') add('marks', 'Section marks, letters A, B and on, refer to the section sheets listed under reference drawings. The structure grid numbers the lines between bays along the busbars.');
  if (!S.yards.length) return o;
  add('busbars', 'Busbars: ' + withBus(S).map(yi => yi.yard.name + ', ' + (SCHEMES[yi.yard.scheme] || '').toLowerCase()).join('; ') + '.');
  const tables = [...new Set(S.yards.map(yi => { const r = String(yi.sf.ref); return r.startsWith('IEC') ? r.split(',')[0].trim() : r; }))];
  add('clear', 'Clearances in the table to ' + tables.join(' and ') + ': N phase to earth and phase to phase, H the least height of live parts over access ways, E from live parts to the fence.');
  add('tags', 'Tags in the IEC 81346 form with the older DIN 40719-2 letter codes: =A01 is a bay, then -Q0 the circuit breaker, -Q1 a busbar disconnector, -T1 an instrument transformer, -F1 an arrester. ' + (V.kind === 'plan' ? 'The bay tag stands at the bay\'s end; the reference drawings give each bay\'s name. The plan shows tags only: what each tag is and its rating are in the equipment table.' : V.kind === 'cut' ? '' : 'The bay tag stands on the bay title.'));
  const G = S.site && S.site.grid && S.site.gridShown !== false && S.site.grid;
  // (with no mast and no shield wire there is no shielding to speak of, and the note says so)
  const bare = S.ewNone && !Object.values(S.items || {}).some(R => R.item.type === 'mast') && !Object.values(S.wires || {}).some(R => R.P.kind === 'ew');
  add('earth', (G ? 'Earth grid (IEEE 80), chain-dotted: bare copper 0.6 m deep at ' + G.mesh + ' m mesh, a grading ring 1 m outside the fence with rods, a riser to every structure, kiosk and fence post. ' : '') + (bare ? 'No lightning masts or shield wires are placed: the lightning shielding (IEEE 998) is still to be designed.' + (G ? ' The grid is a concept estimate; verify it with measured soil resistivity before detailed design.' : '') : 'Lightning shielding (IEEE 998) by masts and earthwires, checked by rolling sphere. Both are concept estimates; verify them with measured soil resistivity and a shielding study before detailed design.'));
  return o;
}

/* ---- The side column: notes, legend, key plan, reference drawings, revisions, title block --- */
function sideColumn(S, d, V, fr, colW, scale, sw, view, print, T) {
  const o = [], m = d.meta, h = T.h, x0 = fr.x1 - colW, x1 = fr.x1, pad = 3, cw = colW - 2 * pad;
  const me = sheetOf(S, d, viewIdOf(V));
  const cell = (x, y, w, hh) => '<rect class="sd-tbc" x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(hh) + '"/>';
  const frameOf = (x, y, w, hh) => '<rect class="sd-tb" x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(hh) + '"/>';
  // Every table alike: thin rules in a heavier outline, text 1.2 mm in from the rules and
  // centred in its row, a label row of 1.8 mm text over rows at the notes' size
  const cp = 1.2, rH = h.lab + 2.8, rV = h.note + 2.8, mid = (y, rh, cap) => y + (rh + cap) / 2;
  // Text that fits a width: at its size, else down to the smallest allowed, else cut short
  const fit = (s, w, fs, min, bold) => {
    s = said(s);
    while (tw(s, fs, bold) > w && fs > min + 0.01) fs = Math.max(min, fs / Math.SQRT2);
    let n = s.length;
    while (n > 1 && tw(clip(s, n), fs, bold) > w) n--;
    return { s: clip(s, n), fs };
  };
  o.push('<line class="sd-frame" x1="' + x0 + '" y1="' + fr.y0 + '" x2="' + x0 + '" y2="' + fr.y1 + '"/>');

  /* Title block, from the bottom up: the fields of ISO 7200 and AS 1100.101 */
  const sh = T.sheet, yardNames = S.yards.map(yi => yi.yard.name);
  const t1 = m.title || 'Substation';
  const own = d.sheets && d.sheets[viewIdOf(V)], t2 = V.kind === 'cut' ? V.cut.name || yardNames.join(' and ') : V.kind === 'sld' || V.kind === 'dev' ? yardNames.join(' and ') : V.kind === 'plan' ? yardNames.join(' and ') : V.kind === 'sec' ? ((S.yards.find(y => y.id === V.bay.yardId) || {}).yard || {}).name || '' : V.yard.yard.name;
  const t3 = own && own.name ? own.name : V.kind === 'cut' ? 'Section ' + V.letter + '–' + V.letter : V.kind === 'dev' ? 'Deviation register' : V.kind === 'sld' ? 'Single line diagram' : V.kind === 'plan' ? 'General arrangement plan' : V.kind === 'sec' ? 'Section ' + V.letter + '–' + V.letter + ', ' + (designations(d).bays[V.bay.id] ? designations(d).bays[V.bay.id] + ' ' : '') + V.bay.bay.name : 'Side elevation';
  // The document type, the sheet in the set and the file a CAD copy goes by
  const type = V.kind === 'dev' ? 'Register' : V.kind === 'sld' ? 'Single line diagram' : V.kind === 'plan' ? 'General arrangement' : V.kind === 'sec' || V.kind === 'cut' ? 'Section' : 'Elevation';
  const set = setOf(S, d), nth = set.indexOf(viewIdOf(V)) + 1;
  const fileName = (String(m.title || 'substation').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'substation') + '-' + me.no.toLowerCase() + '.dxf';
  const nm = (v) => v || '–', revs = revsOf(d), last = revs[revs.length - 1];
  const rows = [
    { h: 14, cells: [{ w: 0.26, kind: 'logo', lab: 'Owner logo' }, { w: 0.74, lab: 'Owner / client', val: nm(m.client || m.owner), size: 'title' }] },
    { cells: [{ w: 0.5, lab: 'Project', val: nm(m.project) }, { w: 0.5, lab: 'Site / location', val: nm(m.site) }] },
    { cells: [{ w: 1, lab: 'Drawing title', lines: [t1, t2, t3], size: 'title' }] },
    { cells: [['Designed', m.designed], ['Drawn', m.drawn], ['Checked', m.checked], ['Approved', m.approved]].map(([lab, v]) => ({ w: 0.25, lab, val: nm(v), date: m.date && v ? dateText(m.date, ST) : '' })) },
    // ISO 7200 asks the document type and the date of issue in their own fields, and gives the
    // language code (ISO 639) as an optional one; ASME Y14.1 asks the design activity's
    // identification (the CAGE code) in its place
    { cells: [{ w: 0.44, lab: 'Document type', val: type }, { w: 0.3, lab: 'Date of issue', val: m.date ? dateText(m.date, ST) : '–' },
      ST.family === 'ansi' ? { w: 0.26, lab: 'CAGE code', val: '–' } : { w: 0.26, lab: 'Language', val: MK + String(ST.lang).split('-')[0] }] },
    { h: 12, cells: [{ w: 0.4, lab: 'Status', val: m.status || 'Concept', stamp: 1 }, { w: 0.2, lab: 'Scale at ' + sheetLabel(sh), val: V.kind === 'sld' || V.kind === 'dev' ? 'NTS' : scaleText(scale, ST) }, { w: 0.14, lab: 'Size', val: sheetLabel(sh) }, { w: 0.26, kind: 'proj', lab: 'Projection' }] },
    { cells: [{ w: 0.6, lab: 'Drawing no.', val: me.no, size: 'num' }, { w: 0.22, lab: 'Sheet', val: (nth || '–') + ' of ' + set.length, size: 'title' }, { w: 0.18, lab: 'Rev', val: last.r || '–', size: 'num' }] },
    { foot: ['Do not scale. Use figured dimensions.', (ST.units === 'imperial' ? 'Levels in feet to FGL ' : 'Levels in metres to FGL ') + levelText(0, ST, true) + '. Copyright reserved.', 'File ' + fileName] },
  ];
  const rowH = r => r.foot ? 3 * (h.lab + 1.1) + 1 : Math.max(r.h || 0, ...r.cells.map(c => h.lab + 2.6 + (c.lines ? c.lines.length * (h[c.size || 'note'] + 1.4) : h[c.size || 'note'] + 1.4)));
  const tbH = rows.reduce((t, r) => t + rowH(r), 0);
  let y = fr.y1 - tbH;
  const tbTop = y;
  o.push('<rect class="sd-tb" x="' + x0 + '" y="' + f2(y) + '" width="' + colW + '" height="' + f2(tbH) + '"/>');
  for (const row of rows) {
    const rh = rowH(row);
    if (row.foot) {
      o.push(cell(x0, y, colW, rh));
      row.foot.forEach((t, i) => o.push(text(x0 + cp, y + 1.1 + h.lab + i * (h.lab + 1.1), t, 'sd-tbl', 'start', 0, T.lab)));
      y += rh;
      continue;
    }
    let x = x0;
    for (const c of row.cells) {
      const cw2 = colW * c.w;
      o.push(cell(x, y, cw2, rh));
      o.push(text(x + cp, y + 1.1 + h.lab, c.lab, 'sd-tbl', 'start', 0, T.lab));
      if (c.kind === 'logo') {
        o.push('<rect class="sd-tbc" x="' + f2(x + cp) + '" y="' + f2(y + 2.6 + h.lab) + '" width="' + f2(cw2 - 2 * cp) + '" height="' + f2(rh - 4 - h.lab) + '" stroke-dasharray="1 1"/>');
      } else if (c.kind === 'proj') {
        // The projection symbol (ISO 5456-2): a truncated cone's side view and its end view, two
        // circles. The cone lies the same way in both methods, its narrow end on the left; first
        // angle draws the end view right of the side view (the wide end facing the circles),
        // third angle left of it (the narrow end facing them). ISO 5456-2 Annex A: the large
        // diameter twice the small, the side view as long as the large diameter, the line h/10
        // of the lettering height h the small diameter is.
        const third = ST.proj === 'third', hh = Math.min(rh - 3.4 - h.lab, 8) / 2, w1 = Math.min(2 * hh, (cw2 - 2 * cp - 3 * hh) / 1.1);
        const gap = Math.max(1.2, 0.5 * hh), pw = w1 + gap + 2 * hh, xl = x + cw2 / 2 - pw / 2;
        const px = third ? xl + 2 * hh + gap : xl, cxr = third ? xl + hh : xl + w1 + gap + hh, cy = y + 1.8 + h.lab + (rh - h.lab - 2.4) / 2;
        const lw = 'stroke-width="' + f2(Math.max(0.18, hh / 10) * (ST.lw || 1)) + '"';
        o.push('<path class="sd-tbc" data-proj="' + (third ? 'third' : 'first') + '" ' + lw + ' d="M' + f2(px) + ' ' + f2(cy - hh / 2) + 'L' + f2(px + w1) + ' ' + f2(cy - hh) + 'L' + f2(px + w1) + ' ' + f2(cy + hh) + 'L' + f2(px) + ' ' + f2(cy + hh / 2) + 'Z"/>' +
          '<circle class="sd-tbc" ' + lw + ' cx="' + f2(cxr) + '" cy="' + f2(cy) + '" r="' + f2(hh) + '"/><circle class="sd-tbc" ' + lw + ' cx="' + f2(cxr) + '" cy="' + f2(cy) + '" r="' + f2(hh / 2) + '"/>' +
          '<line class="sd-dimx" x1="' + f2(xl - 1) + '" y1="' + f2(cy) + '" x2="' + f2(xl + pw + 1) + '" y2="' + f2(cy) + '"/>' +
          '<line class="sd-dimx" x1="' + f2(cxr) + '" y1="' + f2(cy - hh - 0.6) + '" x2="' + f2(cxr) + '" y2="' + f2(cy + hh + 0.6) + '"/>');
      } else if (c.lines) {
        let yy = y + 2.4 + h.lab + h[c.size || 'note'];
        for (const ln of c.lines) { const v = fit(ln, cw2 - 2 * cp, T[c.size || 'note'], T.lab, true); o.push(text(x + cp, yy, v.s, 'sd-tbv', 'start', 0, v.fs)); yy += h[c.size || 'note'] + 1.4; }
      } else {
        const v = fit(c.val, cw2 - 2 * cp - (c.date ? tw(c.date, T.lab) + 1 : 0), T[c.size || 'note'], T.lab, true);
        if (c.stamp) o.push('<rect class="sd-tbc" x="' + f2(x + cp) + '" y="' + f2(y + 2 + h.lab) + '" width="' + f2(cw2 - 2 * cp) + '" height="' + f2(rh - 3.2 - h.lab) + '" stroke-width="0.35"/>');
        o.push(text(c.stamp ? x + cw2 / 2 : x + cp, y + rh - (c.stamp ? 2.4 : 1.7), v.s, 'sd-tbv', c.stamp ? 'middle' : 'start', 0, v.fs));
        if (c.date) o.push(text(x + cw2 - cp, y + rh - 1.7, c.date, 'sd-tbl', 'end', 0, T.lab));
      }
      x += cw2;
    }
    y += rh;
  }

  /* Revisions. ISO and AS: over the title block, its headings next to the title block and the
     revisions going up from them, the newest on top, with ruled rows kept for the ones to come.
     ASME Y14.1 (7.1) and Y14.35: a revision history block in the upper right corner of the
     sheet, headed REVISIONS, with a zone column, the revisions going down. */
  const asmeRev = ST.family === 'ansi';
  const rvCols = asmeRev ? [['Zone', 0.1], ['Rev', 0.08], ['Description', 0.38], ['Date', 0.16], ['Approved', 0.28]]
    : [['Rev', 0.08], ['Date', 0.16], ['Description', 0.42], ['Drn', 0.1], ['Chk', 0.1], ['App', 0.14]];
  // (the newest are what there is room for, and a ruled row is kept for the next)
  const rvHead = rH, rvRow = rV, shown = revs.slice(-9), rvN = Math.max(4, shown.length + 1);
  const cellsOf = r => asmeRev ? ['–', r.r || '–', r.s, r.date ? dateText(r.date, ST) : '–', r.app || '–'] : [r.r || '–', r.date ? dateText(r.date, ST) : '–', r.s, r.drn || '–', r.chk || '–', r.app || '–'];
  let rvTop = tbTop, revBottom = fr.y0;
  if (ST.revs) {
    const yT = asmeRev ? fr.y0 : tbTop - rvHead - rvN * rvRow, yHead = asmeRev ? yT + rvHead : tbTop - rvHead;
    const rowY = i => asmeRev ? yHead + rvHead + i * rvRow : yHead - (i + 1) * rvRow;
    if (asmeRev) o.push(cell(x0, yT, colW, rvHead), text(x0 + colW / 2, mid(yT, rvHead, h.lab), 'Revisions', 'sd-tbl', 'middle', 0, T.lab));
    let x = x0;
    rvCols.forEach(([lab, w], i) => {
      const c = colW * w;
      o.push(cell(x, yHead, c, rvHead), text(x + cp, mid(yHead, rvHead, h.lab), lab, 'sd-tbl', 'start', 0, T.lab));
      for (let r = 0; r < rvN; r++) {
        o.push(cell(x, rowY(r), c, rvRow));
        if (shown[r]) { const v = fit(cellsOf(shown[r])[i], c - 2 * cp, T.note, T.lab); o.push(text(x + cp, mid(rowY(r), rvRow, h.note), v.s, 'sd-note', 'start', 0, v.fs)); }
      }
      x += c;
    });
    if (asmeRev) { revBottom = rowY(rvN); o.push(frameOf(x0, yT, colW, revBottom - yT)); }
    else { rvTop = yT; o.push(frameOf(x0, rvTop, colW, tbTop - rvTop)); }
  }
  const credit = rvTop - 1.6;
  o.push(text(x1 - cp, credit, 'Drawn with Adjie Brotools Substation Designer', 'sd-tbl', 'end', 0, T.lab));
  const yBottom = credit - h.lab - 4;

  /* From the top down, each block a heading and its lines: notes, the clearances, the legend,
     the key plan, the other drawings of the set. */
  let top = (revBottom > fr.y0 ? revBottom : fr.y0) + pad;
  const gapHL = 0.55 * T.pitch, gapB = 0.9 * T.pitch, headH = h.head + gapHL;
  const heading = s => { o.push(text(x0 + pad, top + h.head, s, 'sd-head', 'start', 0, T.head)); return top + headH + h.note; };
  const notes = stdNotes(S, d, V).filter(n => !(d.noteOff || []).includes(n[0])).map(n => n[1]).concat(notesOn(d, viewIdOf(V)).map(n => MK + n.s));
  if (ST.notes && notes.length) {
    let y = heading('NOTES');
    const ind = 2.6 * h.note, per = Math.floor((cw - ind) / (T.note * 0.62 * (ST.fw || 1)));
    notes.forEach((n, i) => {
      // (written out whole first, then wrapped: a line's words are never looked up on their own)
      wrap(plain(said(n)), per).forEach((l, j) => {
        if (!j) o.push(text(x0 + pad, y, (i + 1) + '.', 'sd-note', 'start', 0, T.note));
        o.push(text(x0 + pad + ind, y, MK + l, 'sd-note', 'start', 0, T.note));
        y += T.pitch;
      });
      y += 0.35 * h.note;
    });
    top = y - h.note + gapB;
  }
  /* Electrical clearances, one row a switchyard */
  if (V.kind !== 'sld' && V.kind !== 'dev' && S.yards.length && ST.ctab) {
    const si = S.yards.some(yi => yi.yard.SI), imp = ST.units === 'imperial', mmv = v => imp && isFinite(+v) ? MK + ftin(+v / 1000) : v;
    // Each heading over its unit, so the figures' columns stay narrow on a small sheet
    const cols = [['Switchyard', '', yi => yi.yard.name], ['Um', 'kV', yi => yi.yard.Um], ['LIWV', 'kV', yi => yi.yard.LI]]
      .concat(si ? [['SIWV', 'kV', yi => yi.yard.SI || '–']] : [])
      .concat([['N ph–e', imp ? 'ft-in' : 'mm', yi => mmv(yi.sf.N)], ['N ph–ph', imp ? 'ft-in' : 'mm', yi => mmv(yi.sf.Npp)], ['H', imp ? 'ft-in' : 'mm', yi => mmv(yi.sf.H)], ['E', imp ? 'ft-in' : 'mm', yi => mmv(yi.sf.E)]]
        // (a switchboard's clearances are inside its type-tested panels, IEC 62271-200)
        .map(([l, u, f]) => [l, u, yi => yi.indoor ? '–' : f(yi)]));
    const nv = cols.length - 1, vMin = Math.max(...cols.slice(1).map(c => tw(c[0], T.lab) + 2 * cp), tw('00000', T.note) + 2 * cp);
    const nW = Math.min(cw - nv * vMin, Math.max(tw('Switchyard', T.lab), ...S.yards.map(yi => tw(yi.yard.name, T.note, true))) + 2 * cp);
    const vW = (cw - nW) / nv, rH2 = 2 * h.lab + 1.2 + 2.8;
    let y = heading('ELECTRICAL CLEARANCES') - h.note;
    const y0 = y;
    let x = x0 + pad;
    cols.forEach(([lab, unit], i) => {
      const w = i ? vW : nW, tx = i ? x + w - cp : x + cp, an = i ? 'end' : 'start';
      o.push(cell(x, y, w, rH2));
      o.push(text(tx, y + 1.4 + h.lab, fit(lab, w - 2 * cp, T.lab, T.lab).s, 'sd-tbl', an, 0, T.lab));
      if (unit) o.push(text(tx, y + rH2 - 1.4, unit, 'sd-tbl', an, 0, T.lab));
      x += w;
    });
    y += rH2;
    for (const yi of S.yards) {
      x = x0 + pad;
      cols.forEach(([, , val], i) => { const w = i ? vW : nW, v = fit(val(yi), w - 2 * cp, T.note, T.note, !i); o.push(cell(x, y, w, rV)); o.push(text(i ? x + w - cp : x + cp, mid(y, rV, h.note), v.s, i ? 'sd-note' : 'sd-note sd-b', i ? 'end' : 'start', 0, v.fs)); x += w; });
      y += rV;
    }
    o.push(frameOf(x0 + pad, y0, cw, y - y0));
    top = y + gapB;
  }

  /* Deviations accepted: each number, what it is, what it covers and why. At most a third of what
     is left, the rest on the register. A section lists those of its own bay. */
  if (V.kind !== 'dev' && devs(S).length) {
    const mine = V.kind === 'sec' ? new Set([V.bay.id, ...V.bay.placed.map(R => R.el.id)]) : null;
    const list = devs(S).filter(g => !mine || g.found.some(c => idsOf(c).some(id => mine.has(id))));
    if (list.length) {
      const ind = Math.max(...list.map(g => tw(g.no, T.note, true))) + 2, stop = top + Math.max((yBottom - top) / 3, headH + 5 * T.pitch);
      let y = heading('DEVIATIONS'), n = 0;
      for (const g of list) {
        const its = devItems(S, d, g).join(', '), fig = devFigures(g).filter(Boolean).map(s => plain(said(s))).join('; ');
        const ls = wrapW(MK + plain(said(foundWords(g.code))) + (fig ? ' (' + fig + ')' : '') + (its ? ': ' + its : '') + '. ' + g.why, cw - ind, T.note);
        const cut = ls.length > 4 ? ls.slice(0, 3).concat(clipW(ls.slice(3).join(' '), cw - ind, T.note)) : ls;
        if (n && y + cut.length * T.pitch > stop - T.pitch) break;
        cut.forEach((l, j) => { if (!j) o.push(text(x0 + pad, y, g.no, 'sd-note sd-b', 'start', 0, T.note)); o.push(text(x0 + pad + ind, y, l, 'sd-note', 'start', 0, T.note)); y += T.pitch; });
        y += 0.35 * h.note; n++;
      }
      o.push(text(x0 + pad + ind, y, (n < list.length ? '+ ' + (list.length - n) + ' more. ' : '') + 'Register: ' + sheetOf(S, d, 'dev').no, 'sd-note', 'start', 0, T.note));
      top = y + T.pitch - h.note + gapB;
    }
  }

  /* What is left down to the revisions: the legend, the key plan and the list of the other
     drawings share it, each given what it needs at least before any gets more. */
  const room = yBottom - top;
  const kp = (V.kind === 'sec' || V.kind === 'side' || V.kind === 'cut') && ST.kplan;
  const legRows = V.kind === 'sld' ? null : ST.etab && V.kind !== 'dev' ? legendRows(S, V, d) : [];
  const kf = 1.3, keyRowH = Math.max(5.4, (2 * h.note + 0.6) / kf);
  // The table's columns, and its rows as deep as their words need
  const legT = legRows && legRows.length ? (() => {
    const w = (head, i, bold) => Math.max(tw(head, T.lab) + 2 * cp, ...legRows.map(r => tw(r[i], T.note, bold) + 2 * cp));
    const qw = w('Qty', 2), dw = Math.min(cw * 0.3, w('Item', 0, true)), rw = Math.min(cw * 0.3, w('Rating', 3)), nw = cw - dw - qw - rw;
    const rows = legRows.map(r => { const b = wrapW(r[1], nw - 2 * cp, T.note), t = r[3] ? wrapW(r[3], rw - 2 * cp, T.note) : [''], n = Math.max(b.length, t.length); return { r, b, t, h: rV + (n - 1) * T.pitch }; });
    return { dw, qw, rw, nw, rows, h: rows.reduce((a, q) => a + q.h, 0) };
  })() : null;
  // How many of its rows stand in a height, and how deep they are
  const rowsIn = hh => { let n = 0, y = 0; while (legT && n < legT.rows.length && y + legT.rows[n].h <= hh + 0.01) y += legT.rows[n++].h; return { n, h: y }; };
  const legNeed = V.kind === 'sld' && !ST.etab ? 0 : V.kind === 'sld' ? headH + kf * sldKey(V.legend, 0, 0, cw, 1e6, print, keyRowH, T.note, ST).h + gapB : legT ? headH + rH + legT.h + gapB : 0;
  const others = ST.refs ? setOf(S, d).filter(v => v !== viewIdOf(V)) : [];
  const refNeed = others.length ? headH + others.length * T.pitch + gapB : 0;
  const kb = keyBounds(S, d), kpNeed = kp ? headH + 2 * h.head + Math.min(cw * kb.h / kb.w, 200) + gapB : 0;
  const want = [legNeed, kpNeed, refNeed];
  const least = [Math.min(legNeed, V.kind === 'sld' ? headH + 3 * T.pitch + gapB : headH + rH + 3 * rV + gapB), kp ? headH + 45 + gapB : 0, Math.min(refNeed, headH + 2 * T.pitch + gapB)];
  const got = [0, 0, 0];
  let left = room;
  for (let i = 0; i < 3; i++) if (least[i] > 0 && least[i] <= left) { got[i] = least[i]; left -= least[i]; }
  if (!got[0] && legNeed && left > headH + rH + rV) { got[0] = left; left = 0; }
  for (let i = 0; i < 3; i++) if (got[i]) { const g = Math.min(want[i] - got[i], left); got[i] += g; left -= g; }
  // The equipment table takes whole rows: what is over goes on to the key plan, else the list
  if (got[0] && V.kind !== 'sld') {
    const spare = got[0] - (headH + rH + rowsIn(got[0] - gapB - headH - rH).h + gapB);
    if (spare > 0) {
      got[0] -= spare;
      const j = got[1] && got[1] < want[1] ? 1 : got[2] ? 2 : -1;
      if (j >= 0) got[j] += spare;
    }
  }

  /* Legend: the key to the symbols, or what the drawing shows by designation */
  if (got[0]) {
    const yEnd = top + got[0] - gapB;
    if (V.kind === 'sld') {
      const y = heading('SYMBOLS');
      // The symbols drawn a little larger than on the diagram, their names at the notes' size
      const kx = x0 + pad, ky = y - h.note - 1.2;
      const K = sldKey(V.legend, kx, ky, cw / kf, (yEnd - ky) / kf, print, keyRowH, T.note / kf, ST);
      o.push('<g transform="translate(' + f2(kx) + ' ' + f2(ky) + ') scale(' + kf + ') translate(' + f2(-kx) + ' ' + f2(-ky) + ')">' + K.svg + '</g>');
      if (K.more > 0) o.push(text(kx, ky + K.h * kf + h.note, '+ ' + K.more + ' more', 'sd-note', 'start', 0, T.note));
    } else {
      // A table like the clearances: designation, what it is, how many
      let y = heading(V.kind === 'sec' ? 'EQUIPMENT IN THIS BAY' : 'EQUIPMENT') - h.note;
      const y0 = y, xa = x0 + pad, { dw, qw, rw, nw } = legT;
      const max = rowsIn(yEnd - y - rH).n, shown = legRows.length > max ? Math.max(0, max - 1) : legRows.length;
      const row = (hh, a, b, r, c, cls, fs, cap, bold) => {
        o.push(cell(xa, y, dw, hh), cell(xa + dw, y, nw, hh), cell(xa + dw + nw, y, rw, hh), cell(xa + dw + nw + rw, y, qw, hh));
        const yb = mid(y, bold ? rV : hh, cap), lines = (l, x, w) => l.forEach((s, i) => { if (s) o.push(text(x, yb + i * T.pitch, clipW(s, w - 2 * cp, fs), cls, 'start', 0, fs)); });
        o.push(text(xa + cp, yb, clipW(a, dw - 2 * cp, fs, bold), bold ? cls + ' sd-b' : cls, 'start', 0, fs));
        lines(b, xa + dw + cp, nw); lines(r, xa + dw + nw + cp, rw);
        o.push(text(xa + cw - cp, yb, c, cls, 'end', 0, fs));
        y += hh;
      };
      row(rH, 'Item', ['Description'], ['Rating'], 'Qty', 'sd-tbl', T.lab, h.lab);
      legT.rows.slice(0, shown).forEach(q => row(q.h, q.r[0], q.b, q.t, q.r[2], 'sd-note', T.note, h.note, true));
      o.push(frameOf(xa, y0, cw, y - y0));
      if (shown < legRows.length) o.push(text(xa, y + 1.2 + h.note, '+ ' + (legRows.length - shown) + ' more, see the schedule', 'sd-note', 'start', 0, T.note));
    }
    top += got[0];
  }

  /* Key plan: where the section is cut, or which side the elevation looks at */
  if (got[1]) {
    heading('KEY PLAN');
    o.push(keyPlan(S, d, V, kb, { x0: x0 + pad, y0: top + headH, x1: x1 - pad, y1: top + got[1] - gapB }, T));
    top += got[1];
  }

  /* Reference drawings: the rest of the set, numbered as their title blocks number them. What
     is left under them stays free, over the revisions, for the revisions to come. */
  if (got[2]) {
    const max = Math.max(0, Math.floor((got[2] - headH - gapB) / T.pitch + 0.01));
    const shown = others.length > max ? Math.max(0, max - 1) : others.length;
    let y = heading('REFERENCE DRAWINGS');
    const nums = others.slice(0, shown).map(v => sheetOf(S, d, v));
    const nw = Math.max(10, ...nums.map(q => tw(q.no, T.note, true) + 3));
    for (const q of nums) {
      o.push(text(x0 + pad, y, q.no, 'sd-note sd-b', 'start', 0, T.note));
      o.push(text(x0 + pad + nw, y, clipW(q.name, cw - nw, T.note), 'sd-note', 'start', 0, T.note));
      y += T.pitch;
    }
    if (shown < others.length) o.push(text(x0 + pad, y, '+ ' + (others.length - shown) + ' more', 'sd-note', 'start', 0, T.note));
  }
  return o.join('');
}

/* A small plan of the site: the general arrangement itself at the key's scale (equipment,
   busbars and conductors, gantries, buildings, roads, trenches and the fence, in fine lines), the
   bay the section cuts tinted over it and the cut marked A–A, or for a side elevation the
   switchyard tinted and the way it is seen. */
// The plan's shapes for the key plan, worked out once for a scene however many sheets ask
const KEY_SHAPES = new WeakMap();
function keyShapes(S, shapes) {
  let sh = KEY_SHAPES.get(S);
  if (!sh) { sh = inOrder(shapes || project(S.prims, { mode: 'plan' })); KEY_SHAPES.set(S, sh); }
  return sh;
}
// The part of a sheet's drawing that is kept with the scene, made ahead of the rest (ui/stage.js prepare)
export function warmView(S, view, d) {
  if (view === 'sld' || view === 'dev') return;
  use(d);
  keyShapes(S);
}
function keyBounds(S, d) {
  let x0 = 0, y0 = 0, x1 = d.site.W, y1 = d.site.D;
  for (const b of S.bays) for (const p of b.strip) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return { x0, y0, x1, y1, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}
function keyPlan(S, d, V, kb, box, T) {
  const o = [];
  const bx0 = kb.x0, by0 = kb.y0;
  const mw = kb.w, mh = kb.h, bw = box.x1 - box.x0, bh = box.y1 - box.y0 - 2 * T.h.head;
  if (mw <= 0 || mh <= 0 || bh < 20) return '';
  const k = Math.min(bw / mw, bh / mh);
  const ox = box.x0 + (bw - mw * k) / 2 - bx0 * k, oy = box.y0 + T.h.head + (bh + mh * k) / 2 + by0 * k;
  const X = x => ox + x * k, Y = y => oy - y * k, C = p => [X(p[0]), Y(p[1])], P = p => f2(X(p[0])) + ',' + f2(Y(p[1]));
  const st = S.site;
  // The plan's own shapes, far to near as the plan draws them. Left out: alternate positions and
  // swept paths (dashed, too fine to read here) and anything under a fifth of a millimetre across.
  const min = 0.2 / k, kept = drawnAt(['key', ox, oy, k]);
  const shown = q => {
    if (q.hid || q.cls === 'sym') return false;
    if (q.t === 'circle' || q.t === 'ring') return q.r >= min / 2;
    const bb = bboxOf([q]);
    return bb.x1 - bb.x0 >= min || bb.y1 - bb.y0 >= min;
  };
  const clip = 'sdClipKey';
  o.push('<clipPath id="' + clip + '"><rect x="' + f2(box.x0) + '" y="' + f2(box.y0) + '" width="' + f2(bw) + '" height="' + f2(box.y1 - box.y0) + '"/></clipPath>');
  o.push('<g class="sd-kpg" clip-path="url(#' + clip + ')">');
  // (each kept as it was drawn here before)
  for (const q of keyShapes(S)) {
    let t = kept.get(q);
    if (t == null) kept.set(q, t = shown(q) ? shapeSvg(q.o ? Object.assign({}, q, { o: null }) : q, P, C, k, () => '', true) : '');
    if (t) o.push(t);
  }
  o.push('</g>');
  o.push('<polygon class="sd-kp sd-kp-site" points="' + st.boundary.map(P).join(' ') + '"/>');
  for (const r of st.runs) o.push('<path class="sd-kp sd-kp-fence" d="M' + P(r.a) + 'L' + P(r.b) + '"/>');
  // What the view shows, tinted over the plan
  const on = b => (V.kind === 'sec' && b.id === V.bay.id) || (V.kind === 'side' && b.yardId === V.yard.id && (!inCol(b) || (b.F.leg || 0) === V.leg));
  for (const b of S.bays) if (on(b)) o.push('<polygon class="sd-kp sd-kp-on" points="' + b.strip.map(P).join(' ') + '"/>');
  // The cutting plane (ISO 128-44): a chain line along the bay, arrows the way it is seen
  const arrow = (p, dx, dy, lab) => {
    const L = Math.max(4, 1.6 * T.h.head), w = 0.32 * L, ex = p[0] + dx * L, ey = p[1] + dy * L;
    let s = '<line class="sd-kp-cut" x1="' + f2(p[0]) + '" y1="' + f2(p[1]) + '" x2="' + f2(ex) + '" y2="' + f2(ey) + '"/>' +
      '<path class="sd-arrow sd-kp-arrow" d="M' + f2(ex + dx * w) + ' ' + f2(ey + dy * w) + 'L' + f2(ex - dy * w * 0.8) + ' ' + f2(ey + dx * w * 0.8) + 'L' + f2(ex + dy * w * 0.8) + ' ' + f2(ey - dx * w * 0.8) + 'Z"/>';
    if (lab) s += text(ex + dx * (w + 0.8 + T.h.head * 0.6), ey + dy * (w + 0.8 + T.h.head * 0.6) + T.h.head / 2, lab, 'sd-head', 'middle', 0, T.head);
    return s;
  };
  if (V.kind === 'sec') {
    const b = V.bay, W = b.F.toWorld, ext = Math.max(2, 4 / k);
    const a = W([b.x0 - ext, 0, 0]), e = W([b.x1 + ext, 0, 0]), pa = [X(a[0]), Y(a[1])], pe = [X(e[0]), Y(e[1])];
    o.push('<line class="sd-kp-cut sd-kp-chain" x1="' + f2(pa[0]) + '" y1="' + f2(pa[1]) + '" x2="' + f2(pe[0]) + '" y2="' + f2(pe[1]) + '"/>');
    // Seen from the right of the bay's axis, looking left (project.js)
    const dx = -Math.sin(b.F.yaw), dy = -Math.cos(b.F.yaw);
    o.push(arrow(pa, dx, dy, V.letter) + arrow(pe, dx, dy, V.letter));
  } else if (V.kind === 'cut') {
    const K = V.line, pa = [X(K.o[0]), Y(K.o[1])], pe = [X(K.e[0]), Y(K.e[1])], dx = -K.h[1], dy = -K.h[0];
    o.push('<line class="sd-kp-cut sd-kp-chain" x1="' + f2(pa[0]) + '" y1="' + f2(pa[1]) + '" x2="' + f2(pe[0]) + '" y2="' + f2(pe[1]) + '"/>', arrow(pa, dx, dy, V.letter), arrow(pe, dx, dy, V.letter));
  } else if (V.kind === 'side') {
    const r = Math.atan2(V.h[1], V.h[0]), [ox, oy] = V.o, strips = S.bays.filter(on).flatMap(b => b.strip);
    if (strips.length) {
      // From the side the depth runs away from: behind the yard's lowest s, looking along +s
      const sv = p => -(p[0] - ox) * Math.sin(r) + (p[1] - oy) * Math.cos(r), uv = p => (p[0] - ox) * Math.cos(r) + (p[1] - oy) * Math.sin(r);
      const s0 = Math.min(...strips.map(sv)) - 3 / k - T.h.head * 1.2 / k, u0 = Math.min(...strips.map(uv)), u1 = Math.max(...strips.map(uv));
      const at = u => [ox + u * Math.cos(r) - s0 * Math.sin(r), oy + u * Math.sin(r) + s0 * Math.cos(r)];
      const dx = -Math.sin(r), dy = -Math.cos(r);
      for (const u of [u0 + (u1 - u0) * 0.25, u0 + (u1 - u0) * 0.75]) { const q = at(u); o.push(arrow([X(q[0]) - dx * 5, Y(q[1]) - dy * 5], dx, dy, '')); }
    }
  }
  return '<g class="sd-kplan">' + o.join('') + '</g>';
}

/* The equipment list: rows of [tags, description, qty, rating]. Identical items with the same rating
   share a row and list their tags (K1 to K11 as a range). A section's list gives each piece its full
   tag (=A01-Q0). */
function legendRows(S, V, d) {
  const rate = e => { try { return ratingTextOf(S, e).filter(Boolean).join(', '); } catch (err) { return ''; } };
  if (V.kind === 'sec') {
    const nm = designations(d);
    return V.bay.placed.map(R => [eqTag(nm, V.bay.id, R.el.desig || R.defn.desig), R.indoor ? partName(R.el.type, gearOf(R.yard), R.c.Um > 40.5, V.bay.duct) || R.defn.name : R.defn.name + paramNote(R), '×' + bayQuantity(R), rate(R.el)]);
  }
  const groups = new Map();
  const add = (tag, name, rating) => {
    const key = name + '|' + rating;
    if (!groups.has(key)) groups.set(key, { name, rating, tags: new Set(), n: 0 });
    const g = groups.get(key); g.tags.add(tag); g.n++;
  };
  const is = id => { const s = STAT && STAT.any ? STAT.get(id) : 'new'; return s && s !== 'new' ? ', ' + STATUS[s].word : ''; };
  for (const R of Object.values(S.els)) if (!R.indoor) add(R.el.desig || R.defn.desig, R.defn.name + ' ' + R.c.kv + ' kV' + is(R.el.id), rate(R.el));
  // A switchboard by its panels: one row a kind of panel and rating, tagged by panel
  const nm = designations(d);
  for (const B of S.bays) {
    if (!B.indoor) continue;
    const yi = S.yards.find(v => v.id === B.yardId), kv = yi ? yi.yard.kv : '', role = roleOf(B.bay);
    for (const p of B.panels || []) {
      const kind = p.part || role;
      add((nm.bays[B.id] || B.id) + (p.part === 'bt' ? '.1' : p.part === 'riser' ? '.2' : ''), (ROLE[kind] || 'Switchgear') + (yi && yi.indoor && yi.indoor.hv ? ' bay ' : ' panel ') + kv + ' kV', kind === 'vt' ? '' : p.Ir + ' A');
    }
  }
  // What the plan used to write under an item's tag (a transformer's MVA, a mast's height, a
  // building's use) is its rating here, or a building's name
  const subs = {};
  for (const L of S.labels) if (L.kind === 'item' && L.sub) subs[L.o] = L.sub;
  // (a road or a trench is one thing however many pieces it is drawn in: by its length)
  const runs = new Map();
  for (const R of Object.values(S.items)) {
    if (DEFS[R.item.type].route) { const k = (R.item.desig || R.defn.desig) + '|' + R.defn.name + is(R.item.id); runs.set(k, (runs.get(k) || 0) + (R.out.area > 0 && R.P.W ? R.out.area / R.P.W : R.out.len != null ? R.out.len : R.out.run != null ? R.out.run : R.P.L || 0)); continue; }
    const sub = subs[R.item.id] || '', plain = !sub || sub === R.defn.short || sub === R.defn.name;
    if (R.item.type === 'bld' && sub) add(R.item.desig || R.defn.desig, sub + is(R.item.id), '');
    else add(R.item.desig || R.defn.desig, R.defn.name + is(R.item.id), plain ? '' : sub);
  }
  for (const [k, L] of runs) { const [tag, name] = k.split('|'); add(tag, name, L > 0 ? Math.round(L) + ' m' : ''); }
  for (const L of S.labels) if (L.kind === 'item' && L.o === 'site' && L.sub) add(L.text, L.sub, '');
  const range = set => {
    const t = [...set].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })), out = [];
    for (let i = 0; i < t.length;) {
      const m = /^(=?[A-Za-z]+)(\d+)$/.exec(t[i]);
      let j = i;
      while (m && j + 1 < t.length) { const n = /^(=?[A-Za-z]+)(\d+)$/.exec(t[j + 1]); if (n && n[1] === m[1] && +n[2] === +/^=?[A-Za-z]+(\d+)$/.exec(t[j])[1] + 1) j++; else break; }
      out.push(j - i >= 2 ? t[i] + '–' + t[j] : t.slice(i, j + 1).join(', '));
      i = j + 1;
    }
    return out.join(', ');
  };
  return [...groups.values()].sort((a, b) => [...a.tags][0].localeCompare([...b.tags][0], 'en', { numeric: true })).map(g => [range(g.tags), g.name, String(g.n), g.rating]);
}
function paramNote(R) {
  const P = R.P, tg = stateTag(R.el), st = tg === 'N.O.' ? ', normally open' : tg === 'N.C.' ? ', normally closed' : '';
  if (R.el.type === 'ds') {
    const kind = { cb: 'centre break', db: 'double break', vb: 'vertical break', pg: 'pantograph', kn: 'knee type' }[P.variant];
    const closed = [P.earthA === 'closed' && 'bus', P.earthB === 'closed' && 'line'].filter(Boolean);
    const earth = closed.length ? ', ' + closed.join(' and ') + ' earth closed' : P.es !== 'none' ? ', earthing switch' : '';
    return ', ' + kind + st + earth;
  }
  if (R.el.type === 'hyb') return ' (' + devices(P, R.el.desig || 'Q0').map(v => v.d).join(', ') + ')' + st;
  if (R.el.type === 'cb') return ', ' + ({ single: 'I-type', double: 'T-type', quad: 'T-type, four breaks', vac: 'vacuum' }[P.variant]) + st;
  return st;
}

function clip(s, n) { s = String(s); return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; }
// Cut a string to a width on the sheet (mm at font size fs), measured the way the sheet measures
function clipW(s, w, fs, bold) {
  s = said(s);
  if (tw(s, fs, bold) <= w + 0.01) return s;
  while (s.length > 2 && tw(s + '…', fs, bold) > w) s = s.slice(0, -1);
  return s.replace(/[\s,;:]+$/, '') + '…';
}
// Lines of a text that fit a width on the sheet (mm at font size fs), its words translated whole
function wrapW(s, w, fs) {
  const out = [];
  let line = '';
  for (const q of plain(said(s)).match(/\S*\d\s(?:kV|kA|kVA|MVA|MVAr|mm|m|m²|m³|A|s|V|mH|Hz)(?![A-Za-z0-9])\S*|\S+/g) || []) {
    const t = line ? line + ' ' + q : q;
    if (line && tw(MK + t, fs) > w) { out.push(MK + line); line = q; } else line = t;
  }
  if (line) out.push(MK + line);
  return out;
}
function wrap(s, n) {
  const words = String(s).split(/\s+/), out = [];
  let line = '';
  for (const w of words) { if ((line + ' ' + w).trim().length > n && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); }
  if (line) out.push(line);
  return out;
}

/* Colours and weights for a file: black and white, the conductors in a dark blue. These are the
   standard palette's; printCss() puts the style's colours and line weights in their place. */
const PRINT_CSS = [
  '.sd-paper{fill:#fff}', 'text{fill:#111}',
  'polygon,circle,path,polyline,rect{stroke:#111;fill:#fff;stroke-linejoin:round;stroke-linecap:round}',
  '.sd-l,.sd-sub,polyline.sd-l{fill:none}', '.sd-cond,.sd-bus{stroke:#173f8a;fill:none}', '.sd-bus{stroke:#173f8a}',
  '.sd-conc{stroke:#555}', '.sd-thin{stroke:#333;fill:none}', '.sd-cable{stroke:#5a3b16;fill:none}',
  '.sd-road{fill:#ececec;stroke:#444}', '.sd-rsf{fill:#ececec;stroke:#ececec;stroke-width:.2;stroke-linejoin:round}', '.sd-trench{fill:#f4f4f4;stroke:#444;stroke-dasharray:2 1}', '.sd-stone{fill:#f7f7f7;stroke:#999}',
  '.sd-wall{fill:url(#sdWall)}', '.sd-fence{stroke:#111;fill:none;stroke-dasharray:3 1.2}', '.sd-fencex{stroke:#111;stroke-width:0.25;fill:none}',
  '.sd-boundary{fill:none;stroke:#111;stroke-width:0.5;stroke-dasharray:8 1.5 1.5 1.5}',
  '.sd-cl{stroke:#444;stroke-width:0.13;stroke-dasharray:6 1.2 1 1.2;fill:none}', '.sd-lr{stroke:#173f8a;stroke-width:0.35;stroke-dasharray:5 1.5;fill:none}', '.sd-lrc{stroke:#5a3b16}', '.sd-secl{stroke:#111;stroke-width:0.35;stroke-dasharray:8 1.5 1.5 1.5}',
  '.sd-dim,.sd-dimx{stroke:#111;stroke-width:0.13;fill:none}', '.sd-arrow{fill:#111;stroke:none}', '.sd-lead{stroke:#111;stroke-width:0.13}',
  '.sd-safe{stroke:#b45309;stroke-width:0.25;stroke-dasharray:4 1 1 1;fill:none}', '.sd-t-safe{fill:#b45309}',
  '.sd-earth{fill:url(#sdEarth);stroke:none}', '.sd-hatch{stroke:#666;stroke-width:0.13}', '.sd-ground{stroke:#111;stroke-width:0.7}',
  '.sd-frame{fill:none;stroke:#111;stroke-width:0.7}', '.sd-zone{stroke:#111;stroke-width:0.35}', '.sd-zt{fill:#111}',
  '.sd-tb{fill:none;stroke:#111;stroke-width:0.5}', '.sd-tbc{fill:none;stroke:#111;stroke-width:0.18}', '.sd-tbl{fill:#444}', '.sd-tbv{fill:#111;font-weight:600}',
  '.sd-future{fill:none;stroke:#666;stroke-width:0.25;stroke-dasharray:3 1.5}', '.sd-lvl{fill:#111;stroke:none}',
  '.sd-t-yard,.sd-t-bay,.sd-t-bus,.sd-t-item,.sd-sec{font-weight:700}',
  '.sd-head{font-weight:700}', '.sd-b{font-weight:700}', '.sd-dot{fill:#173f8a;stroke:#173f8a}',
  '.sd-kp{fill:none;stroke:#555;stroke-width:0.13}', '.sd-kp-site{stroke:#111;stroke-width:0.25;stroke-dasharray:4 1 1 1}', '.sd-kp-fence{stroke-dasharray:1.5 0.8}',
  '.sd-kp-road{fill:#ececec}', '.sd-kp-on{fill:#3b5fa8;fill-opacity:0.22;stroke:#111;stroke-width:0.25}',
  '.sd-kpg *{stroke-width:0.07;stroke:#555}', '.sd-kpg .sd-cond,.sd-kpg .sd-bus{stroke:#173f8a}', '.sd-kpg .sd-bus{stroke-width:0.13}', '.sd-kpg .sd-bld,.sd-kpg .sd-wall{stroke:#222;stroke-width:0.1}', '.sd-kpg .sd-dot{fill:#173f8a;stroke:none}',
  '.sd-kpg .sd-fence,.sd-kpg .sd-trench,.sd-kpg .sd-drain,.sd-kpg .sd-cable{stroke-dasharray:0.8 0.4}', '.sd-kpg .sd-cl,.sd-kpg .sd-gl{display:none}', '.sd-kp-bus{stroke:#173f8a;stroke-width:0.35;fill:none}',
  '.sd-kp-cut{stroke:#111;stroke-width:0.5;fill:none}', '.sd-kp-chain{stroke-width:0.25;stroke-dasharray:6 1 1 1}', '.sd-kp-arrow{fill:#111}',
  '.sd-pick{fill:none;stroke:none}', '.sd-halo{fill:#fff;stroke:#fff;stroke-linejoin:round}',
  '.sd-sb{font-weight:700}', '.sd-sbus{font-weight:700;fill:#173f8a}', '.sd-soft{fill:#444}',
  // Hidden outlines, what lies beyond a section's cut, cut busbars, civil linework
  '.sd-hid{fill:none;stroke-dasharray:2.4 0.8}', '.sd-match{stroke:#111;stroke-dasharray:8 1.5 1.5 1.5;fill:none}', '.sd-rock{stroke:#666;stroke-width:0.13;stroke-dasharray:0.4 0.8;fill:none}', '.sd-egrid{stroke:#1a7a3a;stroke-width:0.25;stroke-dasharray:6 1 1 1;fill:none}', '.sd-bey,.sd-bey.sd-cond,.sd-bey.sd-bus,.sd-bey.sd-sub{stroke:#9a9a9a}', '.sd-bey.sd-dot{fill:#9a9a9a}',
  '.sd-buscut{fill:#fff;stroke:#173f8a}', '.sd-t-ph{font-weight:700;fill:#173f8a}', '.sd-ldot{fill:#111;stroke:none}', '.sd-lvll{stroke:#111;stroke-width:0.18}',
  '.sd-t-lvn{fill:#444}', '.sd-uline{stroke:#111;stroke-width:0.35}', '.sd-sbar{fill:#fff;stroke:#111;stroke-width:0.18}', '.sd-sbar-on{fill:#111}',
  '.sd-kerb{fill:none;stroke:#111}', '.sd-cover{fill:#f4f4f4;stroke:#444}', '.sd-drain{fill:none;stroke:#444;stroke-dasharray:3 1}', '.sd-grid{fill:none;stroke:#666;stroke-dasharray:4 1}',
  '.sd-secm{stroke:#111;stroke-width:0.7;fill:none}', '.sd-secon{stroke:#173f8a}', '.sd-gbub{fill:#fff;stroke:#111;stroke-width:0.25}', '.sd-gl{stroke:#777;stroke-width:0.13;stroke-dasharray:6 1.2 1 1.2;fill:none}',
  // The rolling sphere: the zone it shields in green, what it reaches in red
  '.sd-rs-fill{fill:#1f7f63;fill-opacity:0.08;stroke:none}', '.sd-rs-line{fill:none;stroke:#1f7f63;stroke-width:0.3;stroke-dasharray:3 1.2}',
  '.sd-rs-hit{fill:none;stroke:#c6382f;stroke-width:0.9;stroke-linecap:round}', '.sd-rs-ring{fill:none;stroke:#c6382f;stroke-width:0.3}', '.sd-t-rs{fill:#1f7f63;font-weight:700}',
  // Status: existing thin and grey, future in long dashes, to be removed in short red ones, crossed out
  '.sd-is-ex.sd-is-ex{stroke:#8a8a8a}', '.sd-is-ex.sd-dot{fill:#8a8a8a}', '.sd-is-fu.sd-is-fu{stroke-dasharray:3 1.2}', '.sd-is-rm.sd-is-rm{stroke:#c6382f;stroke-dasharray:1.4 0.9}', '.sd-is-rm.sd-dot{fill:#c6382f}',
  '.sd-rmx{fill:none;stroke:#c6382f;stroke-width:0.35}', '.sd-devf{fill:#fff;stroke:#111;stroke-width:0.25}',
  // What the designer drew: in ink, or in one of the drafting colours
  '.sd-mk{stroke:#111;fill:none}', '.sd-mk-full{fill:#111}', '.sd-mk-paper{fill:#fff}', '.sd-mk-shade{fill:#111;fill-opacity:0.08}', '.sd-mk-hatch{fill:url(#sdEarth)}',
  ...Object.keys(INKS).filter(k => k !== 'ink').map(k => { const c = INKS[k][1], q = '.sd-mk-' + k + ' '; return q + '.sd-mk,' + q + '.sd-dim,' + q + '.sd-dimx,' + q + '.sd-lvll{stroke:' + c + '}' + q + '.sd-mk-full,' + q + '.sd-arrow,' + q + '.sd-lvl,' + q + 'text{fill:' + c + '}' + q + '.sd-mk-shade{fill:' + c + ';fill-opacity:0.12}'; }),
  '.sd-na{fill:#111;stroke:#111;stroke-width:0.25}', '.sd-na-o{fill:#fff;stroke:#111;stroke-width:0.25}', '.sd-lgb{fill:#fff;stroke:#111;stroke-width:0.35}',
].join('');
