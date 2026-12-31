/* Substation Designer: the app. One design (model.js) is the whole state; every change goes
   through commit(), which keeps an undo step, lays the design out again (layout.js), checks it
   (checks.js) and redraws whichever view is open. The mini cache (Persist, shared.js) keeps the
   design between visits as one object; Save and Open write and read the same object as a file.

   window.SDB exposes the app to the tests. */

import { layout, layoutItem } from './layout.js';
import { runChecks } from './checks.js';
import { ruleIssues, newBlocks, NOTED, eqFits } from './rules.js';
import { blankDesign, normalise, findAny, thingOf, clone, feedsItem, enText, nextId, allBays, isFree, freeAt, feedsOf } from './model.js';
import { pinBreaks, NEIGHBOURS } from './pins.js';
import { DEFS, BAY_KINDS, stateOf } from './library.js';
import { viewsOf, shapesOn } from './sheet.js';
import { letGo, MARKS, SYMBOLS } from './marks.js';
import { pruneSheets } from './sheetset.js';
import { extent } from './generator.js';
import * as E from './edit.js';
import { isIndoor } from './indoor.js';
import { isTx } from './windings.js';
import { earthed } from './fixes.js';
import * as SL from './sldedit.js';
import { takesBushings, hallAt } from './gasduct.js';
import { arrange, isFresh, clearRoutes, offered } from './arrange.js';
import { refit } from './refit.js';
import { judge, laidOut as laid, PLACE_RULES } from './verdict.js';
import { createAside } from './aside.js';
import * as NET from './net.js';
import { applyGrip } from './grips.js';
import * as OL from './outline.js';
import * as PM from './perimeter.js';
import { createStage, PART_MIME, dragging } from './ui/stage.js';
import { isPicture } from './ui/underlay.js';
import { withPicture } from './underlay.js';
import { limits } from './ui/fields.js';
import { createPalette } from './ui/palette.js';
import { createDrawPanel } from './ui/drawpanel.js';
import { createSheetPanel } from './ui/sheetpanel.js';
import { createInspector } from './ui/inspector.js';
import { askSwap } from './ui/swap.js';
import { askWorks } from './ui/works.js';
import { renderChecks } from './ui/panels.js';
import { createStart } from './ui/start.js';
import { createDrawStyle } from './ui/drawstyle.js';
import { LOOK_KEYS, SHOW_KEYS, sheetFor } from './drawstyle.js';
import { createView3d } from './view3d.js';
import { summary as rsSummary } from './rolling.js';
import * as X from './export.js';
import * as GRP from './group.js';
import * as SA from './standalone.js';
import { isOpen, settle, deviations } from './findings.js';
import * as CN from './conductors.js';
import { onSld } from './parts/connection.js';
import { roundOne, byPlant } from './noisewalls.js';
import { wire, linkOf, LINKED } from './agent.js';

const $ = id => document.getElementById(id);
const NS = 'substation-designer';
const HIST = 80;

const app = {
  d: blankDesign(), S: null, sel: null, view: 'plan', sec: '', rev: 0, qb: null, from: null,
  undo: [], redo: [], last: null,
  // A selection set (group.js): two or more owners picked together on the plan; empty otherwise
  multi: [],
};

/* ---- Snap, the drawing aid a CAD editor has (kept in this browser, not the design) ---- */
// step: 'auto' (0.5 m for plant and yards, 0.05 m for equipment along a bay, as before), 0 (off,
// to the centimetre) or a step in metres for everything
const SNAP_KEY = 'sdb-snap';
app.snap = (() => { try { const v = JSON.parse(localStorage.getItem(SNAP_KEY) || 'null'); if (v && (v.step === 'auto' || v.step >= 0)) return { step: v.step }; } catch (e) { /* default */ } return { step: 'auto' }; })();
app.snapItem = () => app.snap.step === 'auto' ? 0.5 : app.snap.step > 0 ? app.snap.step : 0.01;
app.snapEl = () => app.snap.step === 'auto' ? 0.05 : app.snap.step > 0 ? app.snap.step : 0.01;
app.setSnap = function (o) {
  Object.assign(app.snap, o);
  try { localStorage.setItem(SNAP_KEY, JSON.stringify(app.snap)); } catch (e) { /* private mode */ }
  for (const s of document.querySelectorAll('[data-snap]')) s.value = String(app.snap.step);
};
window.SDB = app;

/* ---- Changes ---- */
// A change laid out (verdict.js)
const laidOut = (d, S) => laid(d, app.S, S);
let nextView = null;   // the view asked for last and not on the page yet (openView)
let picked = null;
app.commit = function (label, fn, opts = {}) {
  if (plan) { plan.fn = fn; plan.opts = opts; throw plan; }   // (app.soon: only what the change is was asked)
  app.settle();
  const before = JSON.stringify(app.d);
  let made;
  app.grown = '';   // the land's new size, where this change grew it (opts.grow)
  try { made = editOf(fn, opts, before); }
  catch (e) { console.error(e); app.d = normalise(JSON.parse(before)); toast('That change could not be made: ' + (e && e.message ? e.message : e), 'error'); refresh(); return null; }
  const { res, joined, edited } = made;
  if (edited === before) { refresh(opts); return res; }
  const size0 = JSON.parse(before).site;
  // (what follows from it, worked out already where the change was made in steps: app.soon)
  const C = ready && ready.edited === edited && ready.before === before && ready.S0 === app.S ? ready.C : finish(followOf(before, edited, opts));
  app.d = C.d;
  if (C.same) { refresh(opts); return res; }
  if (C.refused) { app.d = normalise(JSON.parse(before)); toast(C.refused.title + '. ' + C.refused.text, 'warn'); refresh({ quiet: true, keepPanel: opts.keepPanel }); return null; }
  const now = Date.now();
  const merge = opts.merge && app.last && app.last.key === opts.merge && now - app.last.t < 1200;
  if (!merge) { app.undo.push({ s: before, label }); if (app.undo.length > HIST) app.undo.shift(); }
  app.last = { key: opts.merge || null, t: now };
  app.redo = [];
  if (opts.label) app.undo[app.undo.length - 1].label = opts.label();
  if (opts.grow && (size0.W !== app.d.site.W || size0.D !== app.d.site.D)) app.grown = app.d.site.W + ' × ' + app.d.site.D + ' m';
  // (almost nothing is refused: what the change newly breaks is told of, to put right or accept)
  const tell = !opts.force && !opts.style && !opts.record && !merge;
  // (opts.pick: what the change added is selected as it is drawn, not drawn and then selected)
  picked = opts.pick && typeof res === 'string' && findAny(app.d, res) ? { id: res, rev: app.rev + 1 } : null;
  if (picked) { app.sel = res; app.multi = []; }
  refresh(tell ? Object.assign({ tell }, opts) : opts, C.scene, C.rules);
  if (!opts.record && !opts.style) offerMoves(C.offer);
  if (joined) toast(joined + '. The SLD shows it.', 'ok', true);
  save();
  return res;
};
const finish = g => { let r; do r = g.next(); while (!r.done); return r.value; };
const drawsOnSld = opts => app.view === 'sld' || !!opts.sld;
// The change itself, made on app.d: what it gives back, and the design's text after it
function editOf(fn, opts, before) {
  // What the single line diagram shows of each part, to see what this change does to it (sldedit.js)
  const sig0 = opts.track === false || opts.style || opts.record ? null : SL.sigOf(app.d);
  let joined = null;
  const res = fn(app.d);
  PM.settleLine(app.d, opts.style || opts.record ? null : JSON.parse(before));   // (the fence and its gates as they now stand: perimeter.js)
  if (!opts.style && !opts.record) { CN.letGoWires(app.d, app.S); joined = CN.syncFeeds(app.d); }
  let edited = JSON.stringify(app.d);
  // (what the reader changed, before what follows from it moves: Arrange takes only theirs as placed)
  if (sig0 && edited !== before) { SL.track(app.d, sig0, drawsOnSld(opts)); edited = JSON.stringify(app.d); }
  return { res, joined, edited };
}
/* What follows from the change just made on app.d: the neighbours that keep their place round it,
   the layout, and the rules that can refuse it. A step at a time, for a page that has to answer in
   between (app.soon); the steps read and write app.d alone, from the design and the scene before. */
function* followOf(before, edited, opts) {
  const onSld = drawsOnSld(opts), C = { d: app.d, scene: undefined, rules: undefined, offer: null, refused: null, same: false };
  let pre = null, moved = null;
  // What the change left behind keeps its place round it (refit.js), but for a design just opened
  // or arranged, and on a site not laid out yet, which Arrange lays out whole
  if (!opts.force && !opts.style && !opts.record && !(onSld && isFresh(app.d))) {
    const was = JSON.parse(before), stay = !!app.d.nb;
    try {
      moved = refit(app.d, was, app.S, opts.grow, { stay });
      if (app.d.nb === 'ask') C.offer = wouldMove(edited, was, opts.grow, moved);
    } catch (e) { console.error(e); C.d = app.d = JSON.parse(edited); moved = null; }
    if (JSON.stringify(app.d) === before) { C.same = true; return C; }
    yield;
  }
  if (opts.grow && !(moved && moved.land)) { try { pre = growLand(app.d); } catch (e) { console.error(e); } yield; }
  // A change that newly breaks a connection or containment rule is not kept (rules.js)
  // A change of the drawing style alone (opts.style) leaves the layout and the checks as they were,
  // and so does one of the record (opts.record: a finding accepted, a status set)
  if (opts.style || opts.record) { C.scene = app.S; C.rules = app.rules; }
  else if (!opts.force) {
    let nb = [];
    try {
      C.scene = moved ? laidOut(app.d, pre) : pre || layout(app.d);
      yield;
      C.rules = ruleIssues(app.d, C.scene);
      nb = newBlocks(app.rules || [], C.rules);
      // (as on the diagram, a part a plan edit put down where the tool chose, such as the
      // transformer that comes with a transformer bay, waits for Arrange to find it a place)
      // (and what was moved to keep the arrangement is told of by the checks, not refused)
      if (onSld || opts.place) {
        const was = JSON.parse(before), there = f => f.ids.filter(id => !findAny(was, id));
        if (!onSld) SL.wait(app.d, nb.filter(f => PLACE_RULES.has(f.rule)).flatMap(there));
        nb = nb.filter(f => !PLACE_RULES.has(f.rule));
      }
      else if (moved && moved.size) nb = nb.filter(f => !(PLACE_RULES.has(f.rule) && f.ids.some(id => moved.has(id))));
      // (nothing pinned may move: pins.js)
      const was = JSON.parse(before), pb = pinBreaks(was, app.S, app.d, C.scene);
      if (pb.length) nb = [pinWords(was, pb)];
    } catch (e) { console.error(e); }
    if (nb.length) { C.refused = nb[0]; return C; }
  }
  // (what was drawn on a sheet or on a thing that is gone: with it, or left where it stood)
  if (!opts.style) try { tidyDrawn(JSON.parse(before)); } catch (e) { console.error(e); }
  return C;
}
/* ---- A change seen at once ----
   Letting go of a part puts it down there and then: the view (ui/stage.js) leaves what the drag
   showed where it is, and the change is worked out behind it, a step at a time, so the page never
   stops. act() is the change as it is made anywhere else, one app.commit in it. It is asked first
   what it would commit (plan), that is tried on a copy, the steps between which the page draws and
   answers, and its new drawing made ready (stage.prepare); then act() runs, and finds the work done
   (ready). Until then the design is the one before. Whatever is asked of it meanwhile, a press, a
   key, another change, finishes this one first (app.settle), so nothing meets a half-made design. */
let plan = null, ready = null, going = null, rest = null;
app.soon = function (act, tidy) {
  app.settle();
  const P = {};
  plan = P;
  try { act(); } catch (e) { if (e !== P) { plan = null; if (tidy) tidy(); throw e; } } finally { plan = null; }
  // (it only had something to say: there is no change to make)
  if (!P.fn) { if (tidy) tidy(); return; }
  const G = going = { act, tidy, to: null, wait: 0, run: 0 };
  G.steps = rehearse(P.fn, P.opts, G);
  carry(G);
};
// The steps of a change, one after another from the next frame on
function carry(G) {
  const run = ++G.run;
  const go = () => {
    if (going !== G || G.run !== run) return;
    if (pressed()) { setTimeout(go, 0); return; }
    let r = { done: true };
    try { r = G.steps.next(); } catch (e) { console.error(e); }
    if (r.done) make(G); else if (r.value === WAIT) setTimeout(go, 16); else soonest(go);
  };
  painted(go);
}
const WAIT = {};
// (a key or a press that has come in during the last step goes before the next one, where the browser can tell)
const pressed = () => { const s = navigator.scheduling; return !!(s && s.isInputPending && s.isInputPending()); };
/* The change at last: what the drag left on the drawing goes, and the new drawing comes, in one frame.
   Where the reader has asked for another view meanwhile (G.to: openView), that is the drawing that
   comes: the one they are leaving is not drawn again for it, and follows later (catchUp). */
function make(G) {
  const to = G.to;
  going = null;
  staged = true;
  away = !!to;
  stage.hold(away);
  try { if (G.tidy) G.tidy(); G.act(); }
  finally {
    away = false; stage.hold(false);
    try { if (to) turned(to); }
    finally { staged = false; ready = null; stage.prepare(null); if (app.view === '3d') view3d.prepare(null); }
  }
  // (the panels beside the drawing after it: refresh)
  if (rest) { const r = rest; painted(() => { if (rest === r) { rest = null; r(); } }); }
}
// (whether a change is still being worked out)
app.busy = () => !!going || !!nextView;
let away = false;   // a change being made whose drawing comes in another view
app.settle = function () {
  if (staged || plan) return;
  if (going) { const G = going; G.wait = 0; try { finish(G.steps); } catch (e) { console.error(e); } make(G); }
  else if (nextView) turned(nextView);
  if (rest) { const r = rest; rest = null; r(); }
};
function* rehearse(fn, opts, G) {
  const before = JSON.stringify(app.d), S0 = app.S, grown = app.grown;
  let d = JSON.parse(before);
  // (app.d is the copy while a step runs, and the design again between two steps)
  const on = f => { const own = app.d; app.d = d; try { return f(); } finally { d = app.d; app.d = own; app.grown = grown; } };
  const { edited } = on(() => editOf(fn, opts, before));
  yield;
  if (edited === before) return;
  const g = followOf(before, edited, opts);
  let r;
  while (!(r = on(() => g.next())).done) yield;
  const C = r.value;
  ready = { before, edited, S0, C };
  if (C.same || C.refused || !C.scene) return;
  yield;
  if (C.scene !== S0) C.scene.dev = deviations(C.d, settle(found, C.d));
  // The drawing it will be seen in: the view on the page, or the one asked for since
  const at = () => { const v = G.to ? G.to.v : app.view; return v === 'sec' ? app.sec : v; };
  for (let v = null; v !== at();) {
    v = at();
    const p = v === '3d' ? view3d.behind || app.view === '3d' ? view3d.prepare(C.scene) : null : stage.prepare(C.scene, C.d, v);
    if (p) while (v === at() && !on(() => p.next()).done) yield;
    // (a view's button is held down: which view it is to be is known as it is let go)
    while (v === at() && G.wait > performance.now()) yield WAIT;
  }
}
/* The other views the reader has opened follow a change while the page has nothing else to do, so
   that going back to one shows it as it stands without a wait. One never opened is not drawn until
   it is. A step at a time, and let go as soon as the design changes again or something is under way. */
let catching = 0;
function* others() {
  for (let g; (g = stage.freshen());) yield* g;
  const g = view3d.stale && app.view !== '3d' ? view3d.prepare(app.S) : null;
  if (g) yield* g;
}
function catchUp() {
  clearTimeout(catching);
  const rev = app.rev, g = others(), idle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 4000 }) : f => setTimeout(f, 60);
  const later = t => { catching = setTimeout(() => idle(go), t); };
  const go = () => {
    if (app.rev !== rev) return;
    if (going || nextView || rest || due || document.hidden || stage.busy()) { later(400); return; }
    try { if (!g.next().done) idle(go); } catch (e) { console.error(e); }
  };
  later(500);
}
// Once what is on the page now is on the screen; and the next thing after that
function painted(f) {
  let done = false;
  const go = () => { if (!done) { done = true; f(); } };
  requestAnimationFrame(() => soonest(go)); setTimeout(go, 150);   // (a page out of sight draws no frame)
}
const line = new MessageChannel(), queue = [];
line.port1.onmessage = () => { const f = queue.shift(); if (f) f(); };
function soonest(f) { queue.push(f); line.port2.postMessage(0); }
let staged = false;
// (not a click: the one that ends the drag comes right after it, and any other is a press first; nor
// what only asks for another view: the change goes on behind it and lands in that one, openView)
const asksView = e => (e.type === 'keydown' && e.key >= '1' && e.key <= '4' && !e.ctrlKey && !e.metaKey && !e.altKey)
  || ((e.type === 'keydown' || e.type === 'pointerdown') && !!(e.target && e.target.closest && e.target.closest('#sdbViews')));
for (const t of ['pointerdown', 'keydown', 'dragstart', 'dragover', 'input', 'change']) window.addEventListener(t, e => {
  if (!asksView(e)) app.settle();
  else if (going && t === 'pointerdown') going.wait = performance.now() + 600;
}, { capture: true, passive: true });
/* Closed, loaded again or put away with a change still being made: it is finished and saved there and
   then. (The save on leaving, shared.js Persist, may already have run, and one booked never would.) */
const leave = () => { if (!app.busy()) return; app.settle(); if (persist) persist.save(); };
for (const t of ['beforeunload', 'pagehide']) window.addEventListener(t, leave, { capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
for (const t of ['pointerup', 'pointercancel']) window.addEventListener(t, () => setTimeout(() => { if (going) going.wait = 0; }, 0), { capture: true, passive: true });

function tidyDrawn(d0) {
  pruneSheets(app.d);
  if (app.d.marks && app.S) letGo(app.S, d0, app.d, id => !!findAny(app.d, id), v => shapesOn(app.S, d0, v));
}
/* ---- The neighbours of a change (pins.js) ----
   Asked first: the change is made and the rest stays; what would move to keep its clearances is
   offered beside it, and moves as part of the same change if the reader says so. */
function wouldMove(edited, was, grow, stood) {
  const d = JSON.parse(edited), moved = refit(d, was, app.S, grow), ids = [...moved].filter(id => !stood.has(id));
  return ids.length ? { d: JSON.stringify(d), n: ids.length, ids } : null;
}
function offerMoves(o) {
  const box = $('sdbOffer');
  app.offer = o;
  box.hidden = !o;
  if (app.view !== '3d') stage.mark();
  if (o) $('sdbOfferText').textContent = (o.n === 1 ? '1 neighbour' : o.n + ' neighbours') + ' would move to keep ' + (o.n === 1 ? 'its' : 'their') + ' clearances.';
}
app.takeOffer = function (yes) {
  app.settle();
  const o = app.offer;
  offerMoves(null);
  if (!o || !yes) return;
  app.d = normalise(JSON.parse(o.d));
  app.last = null;
  refresh({}, laidOut(app.d));
  save();
  toast('Moved ' + (o.n === 1 ? '1 neighbour' : o.n + ' neighbours') + ' with it.', 'ok', true);
};
app.setNeighbours = v => app.commit('Neighbours: ' + NEIGHBOURS[v].toLowerCase(), d => { if (v === 'always') delete d.nb; else d.nb = v; }, { record: true });
// Pins put on or taken off, as one change of the record
app.pin = (ids, on) => app.commit((on ? 'Pin ' : 'Unpin ') + (ids.length > 1 ? ids.length + ' items' : app.nameOf(ids[0])), d => { for (const id of ids) { const f = findAny(d, id), o = thingOf(f); if (!o) continue; if (on) o.pin = true; else delete o.pin; } }, { record: true });
function pinWords(was, list) {
  const p = list[0], f = findAny(was, p.id), nm = f.item ? f.item.desig : f.wire ? f.wire.desig : f.el ? f.bay.name + ' ' + (f.el.desig || DEFS[f.el.type].short) : (f.bay || f.bus || f.yard).name, more = list.length > 1 ? ', and ' + (list.length - 1) + ' more' : '';
  return { title: nm + ' is pinned', text: 'This change would ' + (p.by == null ? 'take it away' : p.by < 0.05 ? 'move it' : 'move it ' + p.by.toFixed(2) + ' m') + more + '. Take the pin off first.' };
}
function restoreTo(entry, from, to) {
  to.push({ s: JSON.stringify(app.d), label: entry.label });
  app.d = normalise(JSON.parse(entry.s));
  if (app.sel && !findAny(app.d, app.sel) && app.sel !== 'site') app.sel = null;
  app.last = null;
  offerMoves(null);
  refresh();
  save();
}
app.doUndo = () => { app.settle(); const e = app.undo.pop(); if (!e) return; restoreTo(e, app.undo, app.redo); toast('Undone: ' + e.label); };
app.doRedo = () => { app.settle(); const e = app.redo.pop(); if (!e) return; restoreTo(e, app.redo, app.undo); toast('Redone: ' + e.label); };

// A whole new design (Quick Builder, a template, a file, Clear): one undo step. Every one but a
// file keeps the drawing style the reader set (opts.file: the file's own style)
app.load = function (design, label, opts = {}) {
  const had = !PM.isEmpty(app.d);
  const look = opts.file ? null : app.d.draw;
  app.commit(label, () => {
    app.d = PM.settleWatch(normalise(design), layout);
    if (look) {
      for (const k of LOOK_KEYS.concat(SHOW_KEYS, ['screen'])) { if (look[k] !== undefined) app.d.draw[k] = clone(look[k]); else delete app.d.draw[k]; }
      app.d.draw.sheet = sheetFor(app.d.draw.std || 'iso', app.d.draw.sheet);
    }
    app.sel = null;
    if (opts.qb) app.qb = opts.qb;
    app.from = opts.from || null;   // the options it was built from, which an AI link names (agent.js)
  }, { force: true, view: opts.view || 'plan', fit: true, track: false });
  if (had) toast(label, 'ok', true); else toast(label);
};
/* An empty site starts on the single line diagram, the way a substation is designed: the circuit
   first, then Arrange lays out the plan from it */
const blankSld = () => Object.assign(blankDesign(), { arr: { fresh: true } });
app.blank = function () { app.load(blankSld(), 'A blank site', { view: 'sld' }); };

/* ---- The checks, beside the page ----
   Checking a yard takes longer than laying it out and drawing it, and nothing on the drawing waits
   for it: the change is drawn first, and the findings follow a moment later from a worker
   (aside.js). app.found() is the list as last read, app.checks the list for the design as it
   stands now, checked here and then if it is still on its way. */
let found = [], due = null, told = new Set();   // due: { tell, had, then } while the findings of the last change are awaited
const aside = createAside(() => { if (due) setTimeout(checkNow, 30); });
app.found = () => found;
// Once they are in (at once, if none are awaited)
app.whenChecked = f => { if (due) due.then.push(f); else f(); };
Object.defineProperty(app, 'checks', { get() { app.settle(); if (due) checkNow(); return found; } });
function checkNow() {
  if (!due) return;
  let list = [], dev = null;
  try { list = runChecks(app.S, app.d, app.rules); dev = app.S.dev; } catch (e) { console.error(e); }
  checked(list, dev);
}
function checkSoon(opts) {
  // (what the change says is told against the findings before the first one still awaited)
  const tell = !!opts.tell || !!(due && due.tell && (opts.merge || opts.record)), was = due ? due.had : new Set(found.filter(isOpen).map(c => c.key));
  due = { tell, had: was, then: due ? due.then : [] };
  // The deviations until then: those accepted that were found the last time
  app.S.dev = deviations(app.d, settle(found, app.d));
  if (opts.force && (app.d.accept || []).length) { checkNow(); return; }
  waiting(true);
  const mine = due;
  if (!aside.ok) { setTimeout(() => { if (due === mine) checkNow(); }, 60); return; }
  aside.ask('check', { d: JSON.stringify(app.d) }, a => { if (due !== mine) return; if (a.err) { console.error(a.err); checkNow(); } else checked(a.list, a.dev); });
}
function waiting(on) {
  const box = $('sdbChecks');
  box.classList.toggle('is-wait', on);
  if (on) box.setAttribute('aria-busy', 'true'); else box.removeAttribute('aria-busy');
}
const devSig = v => JSON.stringify(((v && v.list) || []).map(g => [g.no, g.title, g.changed, g.found.map(c => [c.key, c.o, c.text, c.m])]));
function checked(list, dev) {
  const { tell, had, then } = due, was = devSig(app.S.dev), errs = l => l.filter(c => c.sev === 'error' && c.o && isOpen(c)).map(c => c.o).sort().join(), lit = errs(found);
  due = null;
  aside.drop('check');
  found = list;
  app.S.dev = dev || { list: [], stale: [] };
  waiting(false);
  const redraw = devSig(app.S.dev) !== was;
  if (redraw) { sections(); if (app.view !== '3d' && !stageStale) stage.render({ force: true }); if (activeTab === 'sheets') sheetPanel.render(); }
  else if (app.view !== '3d' && errs(found) !== lit) stage.mark();
  inspector.marks();
  showChecks();
  const fresh = tell ? found.filter(c => isOpen(c) && !had.has(c.key) && NOTED.has(c.code)) : [];
  if (fresh.length) toast(fresh[0].title + (fresh.length > 1 ? ', and ' + (fresh.length - 1) + ' more' : '') + '. See Checks.', 'warn');
  for (const f of then) f();
}
function showChecks() {
  const n = renderChecks(app, $('sdbChecks'));
  // (something newly found is read from the top)
  const open = new Set(found.filter(isOpen).map(c => c.key));
  if (activeTab !== 'checks' && [...open].some(k => !told.has(k))) app.topOf('checks', 0);
  told = open;
  badge($('sdbErrCount'), n.error, ' clearance or rule not met', ' clearances or rules not met');
  badge($('sdbWarnCount'), n.warn, ' to look at', ' to look at');
}

/* ---- Layout, redraw ---- */
let stageStale = false;
// A successful edit already laid out this exact revision to check it.
function refresh(opts = {}, scene, rules) {
  try { app.S = scene || layout(app.d); }
  catch (e) { console.error(e); showAlert('The design could not be laid out: ' + (e && e.message ? e.message : e)); return; }
  showAlert('');
  try { app.rules = rules || ruleIssues(app.d, app.S); } catch (e) { console.error(e); app.rules = []; }
  if (!opts.style) checkSoon(opts);
  app.rev++;
  if (app.sel && app.sel !== 'site' && !findAny(app.d, app.sel)) app.sel = null;
  if (opts.view) setView(opts.view, true);
  sections();
  for (const sel of document.querySelectorAll('[data-nb]')) sel.value = app.d.nb || 'always';
  // (while the Drawing style is open, the sheet behind it is drawn again once it closes)
  if (opts.style && app.drawStyle && app.drawStyle.isOpen()) { if (app.view !== '3d') stageStale = true; }
  else if (app.view === '3d') { if (!opts.style && !away) view3d.rebuild(); }
  else stage.render({ fit: opts.fit });
  if (!due || opts.record) showChecks();   // (a finding accepted or opened again shows at once; anything else once it is checked)
  $('sdbUndo').disabled = !app.undo.length;
  $('sdbRedo').disabled = !app.redo.length;
  emptyMsg();
  // (a change made in steps: the drawing is on the screen before the panels beside it are written)
  const beside = () => {
    rsNote();
    arrNote();
    if (!opts.keepPanel) inspector.render();
    if (activeTab === 'sheets' && !opts.keepPanel) sheetPanel.render();
    $('sdbUndo').title = app.undo.length ? 'Undo: ' + app.undo[app.undo.length - 1].label + ' (Ctrl+Z)' : 'Undo (Ctrl+Z)';
    $('sdbRedo').title = app.redo.length ? 'Redo: ' + app.redo[app.redo.length - 1].label + ' (Ctrl+Y)' : 'Redo (Ctrl+Y)';
    if (app.drawStyle) app.drawStyle.sync();
  };
  if (staged) rest = beside; else beside();
  catchUp();
}
app.refresh = refresh;
function badge(el, n, one, many) {
  el.hidden = !n;
  el.textContent = n > 99 ? '99+' : String(n);
  el.title = n + (n === 1 ? one : many);
}
function showAlert(t) { const a = $('sdbAlert'); a.textContent = t; }
function emptyMsg() {
  const m = $('sdbCanvasMsg');
  if (app.view === '3d') return;
  const empty = PM.isEmpty(app.d) && !(app.view === 'plan' && app.d.under);   // (a picture to trace over is a start)
  m.hidden = !empty;
  const k = app.view === 'sld' ? 'sld' : 'plan';
  if (empty && m.dataset.empty !== k) {
    m.dataset.empty = k;
    m.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'sdb-card';
    box.style.cssText = 'padding:16px 18px;text-align:left;box-shadow:var(--shadow-lg)';
    box.innerHTML = k === 'sld'
      ? '<p style="margin:0 0 10px;color:var(--text);font-weight:700">An empty site</p><p style="margin:0 0 12px;line-height:1.5">Add a voltage level, its bays and plant. Arrange then lays out the plan from the diagram.</p>'
      : '<p style="margin:0 0 10px;color:var(--text);font-weight:700">An empty site</p><p style="margin:0 0 12px;line-height:1.5">Add a switchyard and its bays, or let the Quick Builder lay one out.</p>';
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn-primary'; b.textContent = 'Open Quick start';
    b.addEventListener('click', () => start.open());
    box.appendChild(b);
    m.appendChild(box);
  }
  if (!empty) delete m.dataset.empty;
}

/* ---- Selection ---- */
app.select = function (id, opts = {}) {
  app.settle();
  if (picked && picked.id === id && picked.rev === app.rev && app.sel === id && !opts.reveal) { picked = null; return; }
  picked = null;
  app.sel = id || null;
  if (!opts.keepMulti) app.multi = [];
  if (opts.reveal && id) reveal(id);
  if (app.view !== '3d') stage.mark(); else if (!away) view3d.highlight();
  inspector.render();
  if (!opts.quiet && id && window.innerWidth <= 767 && activeTab === 'props') { /* the bottom sheet stays as it is */ }
};
/* The selection set: ids (owners picked on the plan) become the set when there are two or more,
   the last one picked shown in Properties' place by the set's own panel. A single id selects it. */
app.selectMany = function (ids) {
  const set = [...new Set(ids.map(id => GRP.memberOf(app.d, id)).filter(Boolean))];
  if (set.length < 2) { app.select(set[0] || null); return; }
  app.multi = set;
  app.select(set[set.length - 1], { keepMulti: true });
};
// Shift+click: an owner in or out of the set
app.toggleMember = function (id) {
  const m = GRP.memberOf(app.d, id);
  if (!m) { app.select(id); return; }
  const cur = app.multi.length ? app.multi.slice() : (app.sel ? [GRP.memberOf(app.d, app.sel)].filter(Boolean) : []);
  const i = cur.indexOf(m);
  if (i >= 0) cur.splice(i, 1); else cur.push(m);
  app.selectMany(cur);
};
app.moveGroup = function (dx, dy, opts = {}) {
  const ids = app.multi.slice();
  if (ids.length < 2 || (!dx && !dy)) return;
  app.commit('Move ' + GRP.groupWords(app.d, ids), d => GRP.moveGroup(d, ids, dx, dy), opts);
  app.multi = ids.filter(id => findAny(app.d, id));
  stage.mark(); inspector.render();
};
app.turnGroup = function (back) {
  const ids = app.multi.slice();
  if (ids.length < 2) return;
  app.commit('Turn ' + GRP.groupWords(app.d, ids), d => GRP.turnGroup(d, ids, back));
  app.multi = ids; stage.mark(); inspector.render();
};
app.removeGroup = function () {
  const ids = app.multi.slice();
  if (ids.length < 2) return;
  const words = GRP.groupWords(app.d, ids);
  app.commit('Delete ' + words, d => GRP.removeGroup(d, ids));
  app.select(null);
  toast('Deleted ' + words + '.', 'ok', true);
};
app.duplicateGroup = function () {
  const ids = app.multi.slice();
  if (ids.length < 2) return;
  // (the copy goes beside the set where nothing stops it: east, west, south or north of it)
  let off = null;
  for (const o of GRP.copyOffsets(app.d, ids)) {
    const t = clone(app.d);
    try { GRP.duplicateGroup(t, ids, o); const S = layout(t); if (!newBlocks(app.rules || [], ruleIssues(t, S)).length) { off = o; break; } } catch (e) { /* the next place */ }
  }
  const made = app.commit('Copy ' + GRP.groupWords(app.d, ids), d => GRP.duplicateGroup(d, ids, off || [6, 0]));
  if (made && made.length) app.selectMany(made);
  if (ids.some(id => app.d.yards.some(y => y.id === id))) toast('Switchyards are copied a bay at a time: the copy has the plant alone.', 'warn');
};
app.selOwners = function () {
  const id = app.sel;
  if (!id || id === 'site') return [];
  const f = findAny(app.d, id);
  if (!f) return [];
  if (f.kind === 'yard') return [id, ...f.yard.buses.map(b => b.id)];
  if (f.kind === 'bay') return [id, ...f.bay.eq.map(e => e.id)];
  return [id];
};
app.nameOf = function (o) {
  if (o === 'site') return 'Land';
  const f = findAny(app.d, o);
  if (!f) return o;
  if (f.kind === 'el') return f.bay.name + ' ' + (f.el.desig || '') + ' ' + (DEFS[f.el.type].short || DEFS[f.el.type].name);
  if (f.kind === 'bay') return f.bay.name + (isFree(f.bay) ? '' : ' conductors');
  if (f.kind === 'run') return f.bay.name + ' conductor ' + CN.runWords(app.d, f.key);
  if (f.kind === 'wire') return f.wire.desig + ' ' + CN.wireWords(app.d, f.wire);
  if (f.kind === 'bus') return f.yard.name + ' ' + f.bus.name;
  if (f.kind === 'yard') return f.yard.name;
  if (f.kind === 'mark') return (f.mark.k === 'sym' ? SYMBOLS[f.mark.sym] : MARKS[f.mark.k]).name.toLowerCase();
  if (f.kind === 'cut') return 'section line' + (f.cut.name ? ' ' + f.cut.name : '');
  if (f.kind === 'item') return f.item.desig + ' ' + (f.item.name || DEFS[f.item.type].short || DEFS[f.item.type].name);
  return o;
};
/* Operate a switch: a breaker, disconnector or earthing switch double-clicked in a drawing or the
   3D model changes its normal state, open to closed or closed to open, one undo step. Gives
   { from, to } (the states before and after) or null for anything that is not a switch. */
app.toggleSwitch = function (id) {
  const f = id && findAny(app.d, id);
  if (!f || f.kind !== 'el') return null;
  const from = stateOf(f.el);
  if (!from) return null;
  const to = from === 'open' ? 'closed' : 'open', nm = app.nameOf(id);
  app.commit((to === 'open' ? 'Open ' : 'Close ') + nm, d => { const g = findAny(d, id); g.el.P = Object.assign({}, g.el.P, { state: to }); });
  if (stateOf(findAny(app.d, id).el) !== to) return null;
  toast(nm + (to === 'open' ? ' opened' : ' closed') + '. Every drawing shows it ' + to + '.', 'ok', true);
  return { from, to };
};
// Bring what a check points at into view: its section if it is in another bay, else the plan
function reveal(id) {
  const f = findAny(app.d, id);
  if (f && (f.kind === 'mark' || f.kind === 'cut')) return;
  if (app.view === '3d' || app.view === 'sld') return;
  if (app.view === 'sec') {
    const bay = f && (f.kind === 'el' || f.kind === 'bay') ? f.bay : null;
    if (bay && app.sec === 'sec:' + bay.id) return;
    setView('plan');
  }
}

/* ---- Views ---- */
function sections() {
  const sel = $('sdbSection');
  const vs = viewsOf(app.S, app.d).filter(v => v.id !== 'plan');
  const key = vs.map(v => v.id + v.name).join('|');
  if (sel.dataset.key !== key) {
    sel.innerHTML = '';
    for (const v of vs) { const o = document.createElement('option'); o.value = v.id; o.textContent = v.name; sel.appendChild(o); }
    sel.dataset.key = key;
  }
  if (!vs.some(v => v.id === app.sec)) {
    // The section a reader most likely wants first: a line bay's
    const line = app.S.bays.find(b => b.bay.kind === 'line') || app.S.bays.find(b => b.bay.eq.length);
    app.sec = line ? 'sec:' + line.id : vs.length ? vs[0].id : '';
  }
  sel.value = app.sec;
  if (app.view === 'sec' && !app.sec) setView('plan', true);
}
function setView(v, quiet) {
  if (!staged) { nextView = null; if (going) going.to = null; }   // (the last view asked for is the one shown)
  app.settle();
  if (v === 'sec' && !viewsOf(app.S || layout(app.d), app.d).some(x => x.id !== 'plan')) { if (!quiet) toast('A section cuts through a bay: add a bay first.', 'warn'); v = 'plan'; }
  const was = app.view;
  $('sdbCanvas').classList.remove('is-turning');
  app.view = v;
  if (v !== 'plan') stage.stopRoute();
  for (const b of document.querySelectorAll('#sdbViews .seg-btn')) { const on = b.dataset.view === v; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  if (app.palette) app.palette.sync();
  if (was === 'sld' && v !== 'sld' && !quiet) arrNudge();
  $('sdbPlanbar').hidden = v !== 'plan';
  $('sdbViewbar').hidden = v !== 'sec';
  $('sdbCambar').hidden = v !== '3d';
  $('sdbStage').hidden = v === '3d';
  $('sdbStatus').hidden = v === '3d';
  for (const id of ['sdbZoomIn', 'sdbZoomOut']) $(id).disabled = v === '3d';
  for (const b of document.querySelectorAll('#sdbExportMenu [data-export]')) b.disabled = v === '3d' && (b.dataset.export === 'svg' || b.dataset.export === 'pdf' || b.dataset.export === 'dxf');
  if (v === '3d') { delete $('sdbCanvasMsg').dataset.empty; view3d.show(); }
  else {
    view3d.hide();
    // During refresh the caller draws once, after updating the list of sections.
    if (!quiet) stage.render({ fit: was !== '3d' });
    if (!quiet && activeTab === 'sheets') sheetPanel.render();
    emptyMsg();
  }
  save();
}
app.setView = v => setView(v);
/* A view asked for by the reader. One already drawn comes at once. One still to be drawn takes a
   moment, so what was pressed shows first and the old sheet fades, with a card over it if it is not
   quick (style.css .sdb-turn), and it is made ready a step at a time: another view can be asked for
   before it is there. Asked for while a change is still being worked out (a part let go a moment ago),
   it waits for the change, which then comes with it: the reader never sees it without the part. */
const TURN = { sld: 'Drawing the SLD', plan: 'Drawing the plan', sec: 'Drawing the section', '3d': 'Updating the 3D model' };
app.openView = v => openView(v);
function openView(v, then = () => setView(v)) {
  const T = nextView = { v, then }, canvas = $('sdbCanvas'), id = v === 'sec' ? app.sec : v;
  if (!going && (v === '3d' ? !view3d.behind : stage.current(id))) { turned(T); return; }
  for (const b of document.querySelectorAll('#sdbViews .seg-btn')) b.classList.toggle('active', b.dataset.view === v);
  let card = canvas.querySelector('.sdb-turn');
  if (!card) {
    card = document.createElement('div');
    card.className = 'sdb-turn'; card.setAttribute('role', 'status');
    card.innerHTML = '<div class="sdb-load"><span class="sdb-load-t"></span><span class="sdb-load-bar"><i></i></span></div>';
    canvas.appendChild(card);
  }
  card.querySelector('.sdb-load-t').textContent = TURN[v];
  canvas.classList.add('is-turning');
  if (app.view === '3d' && v !== '3d') view3d.leave();
  if (going) { going.to = T; going.wait = 0; carry(going); return; }
  const steps = v === '3d' ? view3d.prepare(app.S) : stage.prepare(app.S, app.d, id);
  const go = () => {
    if (nextView !== T) return;
    if (pressed()) { setTimeout(go, 0); return; }
    let end = true;
    try { end = !steps || steps.next().done; } catch (e) { console.error(e); }
    if (end) turned(T); else soonest(go);
  };
  painted(go);
}
function turned(T) {
  if (nextView === T) nextView = null;
  try { T.then(); } finally { $('sdbCanvas').classList.remove('is-turning'); if (!staged) stage.prepare(null); }
}
app.showSection = function (id) { app.sec = id; $('sdbSection').value = id; openView('sec'); };

/* ---- Adding, from the palette or Properties ---- */
function selYard() {
  const f = app.sel && findAny(app.d, app.sel);
  if (f && f.yard) return f.yard;
  if (f && f.kind === 'item' && f.item.yard) return app.d.yards.find(y => y.id === f.item.yard) || app.d.yards[0];
  return app.d.yards[0] || null;
}
function selBay() {
  const f = app.sel && findAny(app.d, app.sel);
  return f && (f.kind === 'bay' || f.kind === 'el') ? f.bay : null;
}
const nextKv = () => SL.nextKv(app.d);
// Grow the land round what was just added (opts.grow), so a one-click add never lands outside the
// fence. Gives the layout it was measured on where the land already fits: the change is checked on it.
function growLand(d) {
  const S = layout(d), key = JSON.stringify(d);
  E.fitLand(d, S, extent(d, S), false);
  return JSON.stringify(d) === key ? S : null;
}
function ensureYard(d) {
  if (d.yards.length) return d.yards[0];
  const id = E.addYard(d, 132, [20, Math.max(30, d.site.D / 2)]);
  return d.yards.find(y => y.id === id);
}
app.addYard = function (kv, at) {
  kv = kv || nextKv();
  const id = app.commit('Add a ' + kv + ' kV switchyard', d => {
    let p = at;
    if (!p) { const b = d.yards.length ? extent(d) : null; p = b ? [b.x1 + 18, (b.y0 + b.y1) / 2] : [20, Math.max(30, d.site.D / 2)]; }
    return E.addYard(d, kv, [Math.round(p[0] * 2) / 2, Math.round(p[1] * 2) / 2]);
  }, { place: true, grow: true, pick: true });
  if (id) { app.select(id); toast('Added a ' + kv + ' kV switchyard.' + (app.grown ? ' The land grew to ' + app.grown + '.' : '')); }
};
// An indoor switchboard (metal-clad or gas-insulated, by its voltage) where it was dropped on the plan
app.addBoard = function (at) {
  const kv = SL.boardKv(app.d);
  const id = app.commit('Add a ' + kv + ' kV switchboard', d => E.addBoard(d, kv, at || [app.d.site.W / 2, app.d.site.D / 2]), { place: true, pick: true });
  if (id) { app.select(id); toast('Added a ' + kv + ' kV indoor switchboard.'); }
};
// A drop on the plan made as the single line diagram makes it (a diameter's second circuit)
function planSl(part, t) {
  let res = null;
  const id = app.commit('Add a circuit', d => { res = SL.applyDrop(d, part, t); return res.id; }, { grow: true, pick: true, label: () => res.label });
  if (!id) { if (res && res.warn) toast(res.warn, 'warn'); return; }
  app.select(id);
  toast(res.text + '.' + (app.grown ? ' The land grew to ' + app.grown + '.' : ''), 'ok', true);
}
app.addBus = function (yardId) {
  const y = yardId ? app.d.yards.find(v => v.id === yardId) : selYard();
  if (y && y.indoor && y.buses.length && !E.canPair(y)) { toast(SL.ONE_BUS, 'warn'); return; }
  const id = app.commit('Add a busbar', d => { const yy = y ? d.yards.find(v => v.id === y.id) : ensureYard(d); return E.addBus(d, yy.id); }, { grow: true, pick: true });
  if (id) { app.select(id); if (app.grown) toast('The land grew to ' + app.grown + ' to fit it.'); }
};
app.addBay = function (kind, yardId, spot) {
  const y = yardId ? app.d.yards.find(v => v.id === yardId) : selYard();
  const r0 = app.rules || [];
  const id = app.commit('Add a ' + (BAY_KINDS[kind] ? BAY_KINDS[kind].short.toLowerCase() : 'panel'), d => {
    let yy = y ? d.yards.find(v => v.id === y.id) : null;
    if (!yy) { yy = ensureYard(d); if (!yy.buses.length) E.addBus(d, yy.id); }
    if (!yy.buses.length) E.addBus(d, yy.id);
    // (a transformer goes on a diameter that has a line and room for it, as the Quick Builder pairs them)
    const pair = !spot && kind === 'tx' && !isIndoor(yy) && yy.bays.find(b => sideOn(yy, b, 'tx') === 'B');
    if (pair) return SL.applyDrop(d, { kind: 'bay', type: 'tx' }, { kind: 'circuit', bay: pair.id, type: 'tx', side: 'B' }).id;
    return E.addBay(d, yy.id, kind, spot || (app.view === 'sld' ? {} : { side: E.sideFor(d, yy, kind) }));
  }, { place: true, grow: true, pick: true });
  if (id) {
    app.select(id);
    const placeLater = newBlocks(r0, app.rules || []).some(f => PLACE_RULES.has(f.rule));
    const f = findAny(app.d, id) || {}, on = f.kind === 'item' && app.d.yards.flatMap(v => v.bays).find(b => feedsOf(b).some(q => q.item === id));
    toast('Added ' + (f.bay ? f.bay.name : f.item ? f.item.desig + (on ? ' on ' + on.name : '') : 'a bay') + '.' + (app.grown ? ' The land grew to ' + app.grown + '.' : '') + (placeLater ? ' Arrange finds a place for what came with it.' : ''));
  }
  else if (kind === 'coupler') toast('A bus section goes between two bays. Add the bays of the first section first.', 'warn');
};
app.addEquipment = function (type, bayId, opts = {}) {
  const bay = bayId ? (findAny(app.d, bayId) || {}).bay : selBay();
  if (!bay) { toast('Select a bay first.', 'warn'); return; }
  const after = opts.after || !opts.x && app.sel && findAny(app.d, app.sel) && findAny(app.d, app.sel).kind === 'el' && findAny(app.d, app.sel).bay.id === bay.id ? app.sel : null;
  const id = app.commit('Add ' + (DEFS[type].short || DEFS[type].name).toLowerCase(), d => E.addEquipment(d, bay.id, type, { x: opts.x, after }), { pick: true });
  if (id) app.select(id);
};
app.addItem = function (type, at) {
  let p = at;
  if (!p) {
    // The middle of what the plan shows, else the middle of the site
    const m = app.view === 'plan' && stage.map ? stage.centre() : null;
    p = m || [app.d.site.W / 2, app.d.site.D / 2];
  }
  if (type === 'nwall' && !at) p = byPlant(app.S, app.d, p, app.sel);   // (from the list: round the transformer selected, else the nearest with none)
  const id = app.commit('Add ' + (DEFS[type].short || DEFS[type].name).toLowerCase(), d => E.addItem(d, type, Math.round(p[0] * 2) / 2, Math.round(p[1] * 2) / 2, { S: app.S }), { pick: true });
  if (id) app.select(id);
};
// The side of a diameter a new circuit goes on: a transformer past bus 2 and a line past bus 1, where free
const sideOn = (y, bay, type) => { const o = E.openSides(y, bay), w = type === 'tx' ? 'B' : 'A'; return o.includes(w) ? w : o[0] || null; };
// The busbar a bus section cuts where a yard has more than one: the one selected, else its first
const cutOf = y => (y.buses.find(u => u.id === app.sel) || y.buses[0] || {}).id;
app.addPart = function (part) {
  if (app.view === 'sld') { if (part.kind === 'wire') app.startWire(part.type); else sldAdd(part); return; }
  if (!(part.kind === 'item' && DEFS[part.type].route)) stage.stopRoute();
  if (part.kind === 'wire') { app.startWire(part.type); return; }
  // (a line, cable or transformer bay with a diameter selected that has a free side: its second circuit)
  const sb = part.kind === 'bay' ? selBay() : null, sy = sb ? (findAny(app.d, sb.id) || {}).yard : null;
  if (sb && sy && ['line', 'cable', 'tx'].includes(part.type)) {
    const side = sideOn(sy, sb, part.type);
    if (side) { planSl(part, { kind: 'circuit', bay: sb.id, type: part.type, side }); return; }
  }
  if (part.kind === 'bay' && part.type === 'vt' && !(selYard() || {}).indoor) toast('A busbar VT panel goes on a switchboard. Select one first.', 'warn');
  else if (part.kind === 'board') app.addBoard(app.view === 'plan' && stage.map ? stage.centre() : null);
  else if (part.kind === 'bay' && part.section && selYard() && !E.singleBus(selYard())) {
    // (of several busbars, the one selected or the first, past the bay selected or the last)
    const y = selYard(), at = sb && y.bays.includes(sb) && !sb.inline ? sb.col + 1 : Math.max(-1, ...y.bays.map(b => b.col + (b.inline ? (b.span || 1) - 1 : 0))) + 1;
    if (E.canCut(y)) app.addBay('coupler', y.id, { insert: at, cut: cutOf(y) }); else toast(SL.NO_CUT, 'warn');
  }
  else if (part.kind === 'bay') app.addBay(part.type);
  else if (part.kind === 'bus') app.addBus();
  else if (part.kind === 'yard') app.addYard();
  else if (part.kind === 'eq') app.addEquipment(part.type);
  else if (part.kind === 'item' && DEFS[part.type].route) app.startRoute(part.type);
  else if (part.kind === 'item' && part.type === 'gab' && selBay()) { const g = SL.bushingsAt(app.d, findAny(app.d, app.sel), [0, 0]); if (g && g.sl) planSl(part, g.sl); else toast(g ? g.warn : 'They go on the end of a line panel.', 'warn'); }
  else if (part.kind === 'item') app.addItem(part.type);
};

/* ---- Roads and trenches: drawn on the plan, piece by piece, joined where they meet (net.js) ---- */
const ROUTE_WORD = { road: 'road', trench: 'cable trench', fence: 'fence' };
app.startRoute = function (type, at) {
  if (app.view !== 'plan') setView('plan');
  stage.startRoute(type, at);
};
app.startWire = function (kind, at) {
  // (what carries the circuit is run on the diagram too, point to point; the rest on the plan)
  if (app.view !== 'plan' && !(app.view === 'sld' && onSld(kind))) setView('plan');
  stage.wiring.start(kind, at);
};
app.routeWord = t => ROUTE_WORD[t] || t;
// Draw a piece from a to b; gives back the ids made (empty when refused)
app.addRoute = (type, a, b) => app.commit('Draw ' + ROUTE_WORD[type], d => {
  const ids = NET.addRoute(d, type, a, b);
  // (a road taken out through the fence goes through a gate: the main one, or one more)
  if (type === 'road') PM.gateForRoad(d, ids);
  return ids;
}, { keepSel: true }) || [];
app.moveNode = function (type, from, to) {
  app.commit('Move the end of a ' + ROUTE_WORD[type], d => { NET.moveNode(d, type, from, to); });
};
/* A drag on a selected item's handles (grips.js): its new size, place and turn, as one step */
app.grip = function (id, res) {
  const it = app.d.items.find(i => i.id === id);
  if (!it || !res) return;
  const what = res.P && Object.keys(res.P).length ? 'Size' : 'Turn';
  app.commit(what + ' ' + (it.desig || DEFS[it.type].short), d => applyGrip(d, id, res));
};
// A gate to a new place, in the fence there or in none (gateTo in perimeter.js)
app.moveGate = function (g, opts = {}) {
  const it = g && app.d.items.find(i => i.id === g.id);
  if (!it || (Math.hypot(it.x - g.p[0], it.y - g.p[1]) < 0.005 && (it.rot || 0) === g.rot)) return;
  app.commit('Move ' + it.desig, d => { PM.putGate(d, g); }, opts);
};
// The land or the fence made a new outline (outline.js), the design moving with the land
app.setOutline = function (which, pg, what) {
  app.commit(what || (which === 'land' ? 'Change the land' : 'Change the fence'), d => { OL.setOutline(d, which, pg); });
};
// The land drawn on OpenStreetMap (ui/plotmap.js, loaded when first asked for)
app.drawPlot = async function () {
  const { openPlotMap } = await import('./ui/plotmap.js');
  const s = app.d.site;
  const r = await openPlotMap({ ll: OL.landLL(s), askAccess: false, title: 'Draw the land on the map', okText: 'Use this land', name: app.d.meta.site || '' });
  if (!r) return;
  let ok = true;
  app.commit('Draw the land on the map', d => { ok = OL.placeLand(d, r.ll); if (ok && r.name && !d.meta.site) d.meta.site = r.name; }, { fit: true });
  if (!ok) toast('That outline could not be used: its sides cross, or it is too small.');
};
app.setFenceBack = function () {
  app.commit('Set the fence back from the land', d => { OL.setBackAgain(d); });
};
// A fence with a gate round land that has none
app.fenceRound = function () {
  app.commit('Fence the land', d => { PM.fenceRound(d); });
};
// What every piece of the fence, and the gates in it, take from the piece P is read off (perimeter.js)
app.fenceAlike = function (id) {
  app.commit('Make the whole fence alike', d => { PM.alike(d, id); });
};
// Lighting poles or cameras round the yard, beside those there are
app.placeWatch = function (what) {
  const n = app.commit(what === 'cameras' ? 'Place cameras' : 'Place lighting', d => PM.placeWatch(d, app.S, { lights: what !== 'cameras', cameras: what === 'cameras' }).map(i => i.id), { keepSel: true });
  if (!n || !n.length) toast(what === 'cameras' ? 'No room for more cameras.' : 'No room for more lighting poles.', 'warn');
  else toast('Placed ' + n.length + (what === 'cameras' ? n.length === 1 ? ' camera' : ' cameras' : n.length === 1 ? ' lighting pole' : ' lighting poles') + '.', 'ok', true);
};
// Bend a piece: split it at p, and move the new joint to `to`
app.bendRoute = function (id, p, to) {
  const it = app.d.items.find(i => i.id === id);
  if (!it) return;
  app.commit('Bend ' + (it.desig || ROUTE_WORD[it.type]), d => { const m = NET.splitRoute(d, id, p); if (m) NET.moveNode(d, it.type, m, to); });
};
/* A drop on the drawing: m is the model point (plan: east, north; section: along, up). Where it
   would go: a bay and a place along it for equipment, a point for plant or a switchyard, a yard
   (and a column of it) for a busbar or a bay, or a warning when it cannot go there. */
// The outdoor switchyard whose busbars are nearest a place of the plan
function yardBy(m) {
  let y = null, best = Infinity;
  for (const v of app.d.yards) if (!v.indoor) { const s = E.yardSpot(v, m[0], m[1]), L = Math.abs(s.s) + Math.max(0, -s.u); if (L < best) { best = L; y = v; } }
  // (nearer a GIS's gas-to-air bushings, or with no yard outdoors: the open ground of that GIS, standalone.js openGround)
  for (const i of app.d.items) if (i.type === 'gab') { const v = app.d.yards.find(q => q.id === i.yard && takesBushings(q)), L = Math.hypot(i.x - m[0], i.y - m[1]); if (v && L < best) { best = L; y = v; } }
  return y || app.d.yards.find(takesBushings) || null;
}
function dropTarget(part, at) {
  const f = at.o && at.o !== 'site' ? findAny(app.d, at.o) : null;
  if (part.kind === 'eq') {
    let bay = f && (f.kind === 'el' || f.kind === 'bay') ? f.bay : null;
    if (!bay && at.kind === 'sec' && at.secBay) bay = (findAny(app.d, at.secBay) || {}).bay;
    // (off the bays: it stands there on its own, at the voltage of the switchyard it is dropped by)
    if (!bay && at.kind === 'plan') {
      const y = f && f.yard && !f.yard.indoor ? f.yard : yardBy(at.m);
      return y ? { free: y, at: [Math.round(at.m[0] * 2) / 2, Math.round(at.m[1] * 2) / 2] } : { warn: 'Place a switchyard first.' };
    }
    if (!bay) return { warn: 'It goes on a bay.' };
    const fit = eqFits(findAny(app.d, bay.id).yard, bay, part.type);
    if (fit && fit.level === 'block') return { warn: fit.text };
    const x = stage.bayX(bay.id, at.m, at.kind);
    // The single line diagram is not to scale: a part dropped on a symbol goes in after it
    const after = at.kind === 'sld' && f && f.kind === 'el' ? f.el.id : undefined;
    return { bay, x: x == null ? undefined : Math.round(x * 20) / 20, after };
  }
  if (at.kind !== 'plan' || (at.in3d && part.kind === 'wire')) return { warn: part.kind === 'wire' ? 'Switch to the plan to run it.' : 'Switch to the plan to place it.' };
  if (part.kind === 'wire') return wireDrop(part, at);
  if (at.in3d && part.kind === 'item' && DEFS[part.type].route) return { warn: 'Switch to the plan to draw it.' };
  /* On the plan as on the diagram: an earthing resistor dropped on a transformer earths its neutral;
     a transformer, reactor, capacitor bank or auxiliary transformer dropped on a bay no plant
     connects to goes on the bay's end, the bay fed to it */
  if (part.kind === 'item' && (part.type === 'ner' || part.type === 'zig') && f && f.kind === 'item' && (isTx(f.item.type) || (part.type === 'ner' && f.item.type === 'zig'))) return earthTarget(part.type, f.item);
  if (part.kind === 'item' && part.type === 'gab') {
    // (on the lettering of a panel or on the floor beside the row: the nearest panel of that hall)
    const y = hallAt(app.S, app.d, at.m), g = SL.bushingsAt(app.d, f, at.m) || (y && SL.bushingsAt(app.d, { kind: 'yard', yard: y }, at.m));
    if (g) return g;
  }
  if (part.kind === 'item' && SL.PLANT.includes(part.type) && f && (f.kind === 'bay' || f.kind === 'el') && !f.bay.inline && f.bay.kind !== 'coupler' && f.bay.kind !== 'spare' && !(f.bay.feeds && app.d.items.some(i => i.id === f.bay.feeds.item)))
    return { sl: { kind: 'feed', type: part.type, bay: f.bay.id } };
  if (part.kind === 'item' || part.kind === 'yard' || part.kind === 'board') return { at: [Math.round(at.m[0] * 2) / 2, Math.round(at.m[1] * 2) / 2] };
  /* A line, cable or transformer bay dropped on a diameter of a breaker-and-a-half yard that has
     a free side: its second circuit, teed off between the breakers as the Quick Builder and the
     single line diagram make it (edit.js diameterCircuit) */
  if (part.kind === 'bay' && f && f.bay && f.yard && ['line', 'cable', 'tx'].includes(part.type)) {
    const side = sideOn(f.yard, f.bay, part.type);
    if (side) return { sl: { kind: 'circuit', bay: f.bay.id, type: part.type, side } };
  }
  // A bay or a busbar: the yard under the pointer, else the nearest
  let y = f && f.yard ? f.yard : null;
  if (!y && app.d.yards.length) {
    let best = Infinity;
    for (const yy of app.d.yards) { const s = E.yardSpot(yy, at.m[0], at.m[1]); const L = Math.abs(s.s) + Math.max(0, -s.u); if (L < best) { best = L; y = yy; } }
  }
  if (part.kind === 'bus') return { yard: y };
  const spot = y ? E.yardSpot(y, at.m[0], at.m[1]) : null;
  if (part.type === 'vt' && !(y && y.indoor)) return { warn: 'A busbar VT panel goes on a switchboard. Outdoors, put a VT into a bay.' };
  // A coupler on a single busbar is a bus section: it cuts the busbar at the column it is dropped at
  if (y && spot && (part.type === 'coupler' || part.section) && E.singleBus(y)) return { yard: y, spot: { insert: spot.col } };
  // (of several busbars, the one it is dropped on or nearest to)
  if (y && spot && part.section && E.canCut(y) && y.buses.length) return { yard: y, spot: { insert: spot.col, cut: y.buses.slice().sort((a, b) => Math.abs(a.s - spot.s) - Math.abs(b.s - spot.s))[0].id } };
  if (part.section) return { warn: SL.NO_CUT };
  return { yard: y, spot: spot ? Object.assign({ col: spot.col, side: spot.side }, spot.end ? { end: spot.end } : {}) : {} };
}
// A conductor dropped from the parts list starts at the connection point it is let go on
function wireDrop(part, at) {
  const s = stage.wiring.near(part.type, at.m);
  return s.ok ? { at: at.m, pt: s.pt } : { warn: s.why || 'It starts on a connection point.' };
}
app.dropPart = function (part, at) {
  if (at.kind === 'sld' && part.kind === 'wire') { const w = onSld(part.type) ? wireDrop(part, at) : { warn: 'It is run on the plan.' }; if (w.warn) toast(w.warn, 'warn'); else app.startWire(part.type, at.m); return; }
  if (at.kind === 'sld') { const t = SL.dropTarget(app.d, sldHit(), part, at); if (t.warn) toast(t.warn, 'warn'); else sldApply(part, t); return; }
  const t = dropTarget(part, at);
  if (t.warn) { toast(t.warn, 'warn'); return; }
  if (t.sl) { planSl(part, t.sl); return; }
  if (part.kind === 'board') { app.addBoard(t.at); return; }
  if (part.kind === 'wire') { app.startWire(part.type, t.at); return; }
  if (t.free) {
    const id = app.commit('Add ' + (DEFS[part.type].short || DEFS[part.type].name).toLowerCase(), d => SA.addFree(d, t.free.id, part.type, t.at), { pick: true });
    if (id) { app.select(id); toast('It stands on its own, at ' + t.free.name + '\u2019s voltage.'); }
    return;
  }
  if (part.kind === 'eq') app.addEquipment(part.type, t.bay.id, { x: t.x, after: t.after });
  else if (part.kind === 'item' && DEFS[part.type].route) app.startRoute(part.type, t.at);
  else if (part.kind === 'item') app.addItem(part.type, t.at);
  else if (part.kind === 'yard') app.addYard(null, t.at);
  else if (part.kind === 'bus') app.addBus(t.yard ? t.yard.id : null);
  else if (part.kind === 'bay') app.addBay(part.type, t.yard ? t.yard.id : null, t.spot);
};
/* What a drop there would make, for the preview while a part is dragged over the drawing: the
   same edit on a copy of the design, laid out. ids are the owners it adds, moved the equipment
   it pushes along its bay, target what it goes into. Nothing in the design changes. */
function ownerIds(d) {
  const s = new Set();
  for (const y of d.yards) { s.add(y.id); for (const b of y.buses) s.add(b.id); for (const b of allBays(y)) { s.add(b.id); for (const e of b.eq) s.add(e.id); } }
  for (const it of [...d.items, ...(d.wires || [])]) s.add(it.id);
  return s;
}
/* The verdict on it (verdict.js: what moves for it, whether a rule refuses it) takes as long as an
   edit does, so it comes from the worker (aside.js) while the pointer moves on: until it is in,
   the preview says where the part goes and draws what can be drawn at once (wait), over the last
   verdict on the same place (last); then the view looks again, and finds it here. */
let looked = { key: '', res: null }, asked = null, lastLook = null;
// known: the verdict on this key, if it is in. ask: a verdict sent for, unless it is under way
function lookFor(key, fam, job, make) {
  key = app.rev + '|' + key; fam = app.rev + '|' + fam;
  if (looked.key === key) return looked.res;
  if (!aside.ok) { const v = judge(job.d, app.d, app.S, app.rules, job.o); return keepLook(key, fam, make(v, v.S)); }
  const next = { key, fam, job, make, rev: app.rev };
  if (asked) asked.next = asked.key === key ? null : next; else sendLook(next);
  return Object.assign({ wait: true, last: lastLook && lastLook.fam === fam ? lastLook.res : null }, job.now);
}
function keepLook(key, fam, res) { looked = { key, res }; lastLook = { fam, res }; return res; }
function sendLook(q) {
  asked = q;
  aside.ask('look', { base: JSON.stringify(app.d), d: JSON.stringify(q.job.d), own: q.job.own, o: q.job.o || {} }, a => {
    asked = null;
    if (q.rev === app.rev) try {
      if (a.err) throw new Error(a.err);
      // (a drawing that needs the whole scene lays the settled design out here)
      const d = a.warn ? null : JSON.parse(a.d);
      if (d) for (const k of Object.keys(q.job.d)) delete q.job.d[k];
      if (d) Object.assign(q.job.d, d);
      keepLook(q.key, q.fam, q.make(a, a.warn ? null : a.prims ? { prims: a.prims } : layout(q.job.d)));
    } catch (e) { console.error(e); keepLook(q.key, q.fam, { warn: 'That cannot go there.' }); }
    if (q.next && q.next.rev === app.rev) sendLook(q.next);
    if (q.rev === app.rev) { if (app.view === '3d') view3d.lookAgain(); else stage.lookAgain(); }
  });
}
app.previewDrop = function (part, at) {
  app.settle();
  if (at.kind === 'sld' && part.kind === 'wire') { const w = onSld(part.type) ? wireDrop(part, at) : { warn: 'It is run on the plan.' }; return w.warn ? w : { text: 'From ' + w.pt.label }; }
  if (at.kind === 'sld') return sldPreview(SL.dropTarget(app.d, sldHit(), part, at), (d, t) => SL.applyDrop(d, part, t));
  const t = dropTarget(part, at);
  if (t.warn) return { warn: t.warn };
  if (t.sl) return sldPreview(t.sl, (d, tt) => SL.applyDrop(d, part, tt));
  if (part.kind === 'board') return sldPreview({ kind: 'board', at: t.at }, d => { const id = E.addBoard(d, SL.boardKv(d), t.at); return { id, text: 'An indoor switchboard here' }; });
  if (part.kind === 'wire') return { S: app.S, ids: [], moved: [], text: 'From ' + t.pt.label };
  const d = clone(app.d), nm = part.type && DEFS[part.type] ? DEFS[part.type].short || DEFS[part.type].name : '';
  let id = null, target = null, text = '';
  try {
    if (t.free) {
      id = SA.addFree(d, t.free.id, part.type, t.at);
      text = nm + ' on its own, ' + t.free.name;
    } else if (part.kind === 'eq') {
      const swap = E.swapText(d, t.bay.id, part.type, { x: t.x, after: t.after });
      id = E.addEquipment(d, t.bay.id, part.type, { x: t.x, after: t.after });
      target = t.bay.id;
      const after = t.after && findAny(app.d, t.after);
      text = swap ? nm + swap + ' in ' + t.bay.name : nm + ' into ' + t.bay.name + (t.x != null ? ', x = ' + t.x.toFixed(2) + ' m' : after ? ', after ' + (after.el.desig || DEFS[after.el.type].short || DEFS[after.el.type].name) : '');
    } else if (part.kind === 'item' && DEFS[part.type].route) {
      return { S: app.S, ids: [], moved: [], text: 'Start drawing the ' + ROUTE_WORD[part.type] + ' here' };
    } else if (part.kind === 'item') {
      id = E.addItem(d, part.type, t.at[0], t.at[1], { S: app.S });
      const it = part.type === 'gate' && d.items.find(i => i.id === id), on = it && PM.gateTo(d, id, [it.x, it.y], true);
      text = on && on.on ? nm + ' ' + on.label.replace(/^In/, 'in') : nm + ' at ' + enText(app.d, t.at);
      if (part.type === 'nwall') { const T = roundOne(app.S, app.d, t.at); if (T) text = nm + ' round ' + app.nameOf(T.item.id); }
    } else if (part.kind === 'yard') {
      const kv = nextKv();
      id = E.addYard(d, kv, t.at);
      text = 'A ' + kv + ' kV switchyard here';
    } else if (part.kind === 'bus') {
      const yy = t.yard ? d.yards.find(v => v.id === t.yard.id) : ensureYard(d);
      id = E.addBus(d, yy.id); target = t.yard ? yy.id : null;
      text = 'A busbar for ' + yy.name;
    } else if (part.kind === 'bay') {
      let yy = t.yard ? d.yards.find(v => v.id === t.yard.id) : null;
      if (!yy) yy = ensureYard(d);
      if (!yy.buses.length) E.addBus(d, yy.id);
      id = E.addBay(d, yy.id, part.type, t.spot || {});
      target = t.yard ? yy.id : null;
      const b = findAny(d, id);
      if (b) text = b.bay.name + ' in ' + yy.name + (b.bay.end ? ', in line at the ' + (b.bay.end < 0 ? 'start' : 'end') + ' of the busbar' : ', column ' + (b.bay.col + 1) + (b.bay.side > 0 ? ', front' : ', back'));
    }
  } catch (e) { return { warn: 'That cannot go there.' }; }
  if (!id) return { warn: 'That cannot go there.' };
  const had = ownerIds(app.d), bay = part.kind === 'eq' && t.bay ? t.bay : null, spot = t.at || (bay ? [t.x, t.after] : t.spot);
  const fam = JSON.stringify([part, at.kind, at.in3d, target, t.free && t.free.id, t.at || bay ? '' : t.spot]);
  // (on the plan and in 3D only what is new or pushed along is drawn; a section is cut through the whole)
  const own = at.kind === 'plan' ? [...ownerIds(d)].filter(v => !had.has(v)).concat(bay ? bay.eq.map(e => e.id) : []) : null;
  const now = { id, ids: [], moved: [], target, text, at: t.at || null, yard: t.yard ? t.yard.id : null, spot: part.kind === 'bay' && t.yard ? t.spot : null };
  // (plant standing where it is put is drawn at once, as it is while a handle of it is dragged)
  if (part.kind === 'item' && aside.ok) { const it = d.items.find(i => i.id === id); try { if (it) Object.assign(now, { S: layoutItem(d, it), d, ids: [id] }); } catch (e) { /* drawn once the verdict is in */ } }
  return lookFor(fam + JSON.stringify(spot), fam, { d, own, now }, (v, S) => {
    if (v.warn) return { warn: v.warn, target };
    const ids = [...ownerIds(d)].filter(v => !had.has(v)), moved = [];
    if (bay) for (const e of bay.eq) { const g = findAny(d, e.id); if (g && Math.abs(g.el.x - e.x) > 0.005) moved.push(e.id); }
    return { S, d, id, ids, moved, target, text, at: t.at || null, bay: bay ? bay.id : null };
  });
};

/* ---- The single line diagram, edited like a diagram (sldedit.js) ----
   A part dropped where it goes in the circuit, a wire drawn from a free end to what it connects
   to, a bay or a piece of equipment dragged to its place in the order. Each is one undo step;
   what it adds or changes is marked for Arrange to lay out on the plan. */
const sldHit = () => (stage.map && stage.map.kind === 'sld' && stage.map.sld) || null;
function sldApply(part, t, quiet) {
  let res = null;
  const id = app.commit('Add to the SLD', d => { res = SL.applyDrop(d, part, t); return res.id; }, { sld: true, grow: true, pick: true, label: () => res.label });
  if (!id) { if (res && res.warn) toast(res.warn, 'warn'); return null; }
  app.select(id);
  if (!quiet) toast(res.text + '.' + (app.grown ? ' The land grew to ' + app.grown + '.' : ''), 'ok', true);
  return id;
}
// A click on a part in Components, on the diagram: into what is selected, or at the end
function sldAdd(part) {
  const f = app.sel && findAny(app.d, app.sel);
  const y = selYard(), bay = selBay();
  let t;
  if (part.kind === 'yard' || part.kind === 'board') t = { kind: part.kind };
  else if (part.kind === 'bus') {
    if (y && y.indoor && y.buses.length && !E.canPair(y)) { toast(SL.ONE_BUS, 'warn'); return; }
    t = { kind: 'bus', yard: y ? y.id : null };
  } else if (part.kind === 'bay') {
    if (part.type === 'vt' && !(y && y.indoor)) { toast('A busbar VT panel goes on a switchboard. Outdoors, put a VT into a bay.', 'warn'); return; }
    if (part.section && y && !E.canCut(y)) { toast(SL.NO_CUT, 'warn'); return; }
    const open = bay && y && ['line', 'cable', 'tx'].includes(part.type) ? E.openSides(y, bay) : [];
    if (open.length) t = { kind: 'circuit', yard: y.id, bay: bay.id, side: open.includes('B') ? 'B' : 'A', type: part.type };
    else t = { kind: 'bay', yard: y ? y.id : null, type: part.type, insert: bay && y && y.bays.includes(bay) && !bay.inline ? bay.col + 1 : undefined, section: part.section, cut: part.section && y && !E.singleBus(y) ? cutOf(y) : undefined };
  } else if (part.kind === 'eq') {
    if (!bay) { toast('Select a bay first.', 'warn'); return; }
    const by = findAny(app.d, bay.id).yard, type = part.brk ? SL.breakerOf(by) : part.type;
    const fit = eqFits(by, bay, type);
    if (fit && fit.level === 'block') { toast(fit.text, 'warn'); return; }
    t = { kind: 'eq', bay: bay.id, type, after: f && f.kind === 'el' && f.bay.id === bay.id && !(DEFS[type] && DEFS[type].role === 'end') ? f.el.id : undefined };
  } else if (part.kind === 'item' && (part.type === 'ner' || (part.type === 'zig' && f && f.kind === 'item' && isTx(f.item.type)))) {
    if (!f || f.kind !== 'item' || (!isTx(f.item.type) && f.item.type !== 'zig')) { toast('Select a transformer first.', 'warn'); return; }
    const r = earthTarget(part.type, f.item);
    if (r.warn) { toast(r.warn, 'warn'); return; }
    t = r.sl;
  } else if (part.kind === 'item' && part.type === 'gab') {
    const g = f && bay ? SL.bushingsAt(app.d, f, [0, 0]) : null;
    if (g && g.warn) { toast(g.warn, 'warn'); return; }
    t = g ? g.sl : f && f.kind === 'bus' && takesBushings(f.yard) ? { kind: 'busBay', type: 'gab', yard: f.yard.id, bus: f.bus.id, w: 'hv', insert: Math.max(-1, ...f.yard.bays.map(b => b.col + (b.inline ? (b.span || 1) - 1 : 0))) + 1 } : { kind: 'loose', type: 'gab' };
  } else if (part.kind === 'item' && SL.PLANT.includes(part.type)) {
    if (bay && !(bay.feeds && app.d.items.some(i => i.id === bay.feeds.item)) && !bay.inline && bay.kind !== 'coupler' && bay.kind !== 'spare') t = { kind: 'feed', type: part.type, bay: bay.id };
    else if (f && f.kind === 'bus') t = { kind: 'busBay', type: part.type, yard: f.yard.id, bus: f.bus.id, insert: Math.max(-1, ...f.yard.bays.map(b => b.col + (b.inline ? (b.span || 1) - 1 : 0))) + 1 };
    else t = { kind: 'loose', type: part.type };
  } else { toast('That part belongs on the plan.', 'warn'); return; }
  sldApply(part, t);
}
// A resistor or an earthing transformer dropped on a transformer, unless it has one
function earthTarget(type, it) {
  const has = earthed(app.d, it);
  if (type === 'zig' && has.et) return { warn: it.desig + ' has its earthing transformer already.' };
  if (type === 'ner' && has.ner) return { warn: it.desig + ' has its earthing resistor already.' };
  return { sl: { kind: type, tx: it.id } };
}
/* A preview on the diagram: the change made on a copy, whose diagram the ghost is drawn from. Its
   result stays while the target is the same, so a drag over the diagram costs one layout a target. */
let sldPv = { key: '', res: null };
function sldPreview(t, make) {
  app.settle();
  if (t.warn != null) return { warn: t.warn || '' };
  const key = app.rev + '|' + JSON.stringify(t);
  if (sldPv.key === key) return sldPv.res;
  const d = clone(app.d);
  let res;
  try { res = make(d, t); if (!res || !res.id) return { warn: 'That cannot go there.' }; }
  catch (e) { return { warn: e && e.message ? e.message : 'That cannot go there.' }; }
  const target = res.target || (t.bay || t.item || null), text = res.text;
  const now = { id: res.id, ids: [], moved: [], target, text };
  return lookFor('sld' + key, 'sld' + key, { d, own: null, now, o: { sld: true, fresh: isFresh(app.d) } }, (v, S) => {
    if (v.warn) return (sldPv = { key, res: { warn: v.warn, target } }).res;
    const had = ownerIds(app.d), ids = [...ownerIds(d)].filter(v => !had.has(v));
    // A wire adds nothing: what it connects lights up, and the diagram shows the new connection
    const lit = ids.length ? ids : [res.id];
    // (the voltage level it is made in stays where it is on the screen: the preview is lined up on it)
    const fb = t.bay && findAny(app.d, t.bay), anchor = t.yard || (fb && fb.yard ? fb.yard.id : null);
    return (sldPv = { key, res: { S, d, id: res.id, ids: lit, moved: [], target, text, anchor } }).res;
  });
}
// A wire from a free end ({ kind: 'end', bay }) or a free winding ({ kind: 'term', item, w })
app.previewWire = function (from, at) {
  const t = SL.wireTarget(app.d, sldHit(), from, at, app.S), r = sldPreview(t, (d, t) => SL.applyWire(d, t, app.S));
  return r && r.warn == null && r.text && SL.crowdOf(app.d, app.S, t).length ? Object.assign({}, r, { text: r.text + ', in use' }) : r;
};
// (onto something in use already: the reader says whether to change it, ui/swap.js)
app.connect = function (from, at) {
  const t = SL.wireTarget(app.d, sldHit(), from, at, app.S);
  askSwap(app, SL.crowdOf(app.d, app.S, t), edit => joinUp(t, edit));
};
// A conductor from one connection point to another, on the diagram (ui/wiring.js)
app.previewJoin = (a, b, kind) => sldPreview(SL.joinTarget(app.d, a, b, kind, app.S), (d, t) => SL.applyWire(d, t, app.S));
app.join = (a, b, kind, edit) => joinUp(SL.joinTarget(app.d, a, b, kind, app.S), edit);
function joinUp(t, edit) {
  if (t.warn != null) { if (t.warn) toast(t.warn, 'warn'); return null; }
  let res = null;
  const id = app.commit('Connect', d => { if (edit) edit(d); res = SL.applyWire(d, t, app.S); return res.id; }, { sld: true, pick: true, label: () => res.label });
  if (id) { app.select(id); toast(res.text + '.', 'ok', true); }
  return id;
}
// A bay dragged along its busbars, a piece of equipment along its bay: the order it would take
app.sldBayOrder = (bayId, m) => SL.bayOrder(app.d, sldHit(), bayId, m);
app.sldEqOrder = (elId, m) => SL.eqOrder(app.d, sldHit(), elId, m);
app.reorder = function (o) {
  if (!o) return;
  app.commit(o.label, d => { SL.applyOrder(d, o); }, { sld: true });
};
// The diagram as a new order would leave it, for the preview while a bay or a symbol is dragged
app.previewOrder = o => o ? sldPreview(o, (d, t) => ({ id: SL.applyOrder(d, t), text: t.text })) : null;

/* Plant moved on the diagram: its place there (item.sldAt, sld.js), nothing of the plan. m: what the
   diagram says of where it stands (hit.moves), at: how far from its own place, [0, 0] back in it. */
app.sldMoveOf = id => { const H = sldHit(); return (H && H.moves.find(m => m.id === id)) || null; };
function setSldAt(it, by, at) {
  const [x, y] = at.map(v => Math.round(v * 10) / 10 + 0);
  if (x || y) it.sldAt = { x, y, by }; else delete it.sldAt;
  return it;
}
let mvPv = { key: '', res: null };
app.previewSldMove = function (m, at) {
  app.settle();
  const key = app.rev + '|' + m.id + '|' + at;
  if (mvPv.key === key) return mvPv.res;
  const d = Object.assign({}, app.d, { items: app.d.items.map(i => i.id === m.id ? setSldAt(Object.assign({}, i), m.by, at) : i) });
  // (what earths it goes with it)
  const it = d.items.find(i => i.id === m.id), et = it && d.items.find(i => i.id === it.et), ids = [it, et].filter(Boolean).flatMap(i => [i.id, i.ner, i.nerM]).filter(Boolean);
  return (mvPv = { key, res: { S: app.S, d, id: m.id, ids } }).res;
};
app.sldMove = function (m, at, opts) {
  app.commit('Move ' + app.nameOf(m.id) + ' on the SLD', d => { const it = d.items.find(i => i.id === m.id); if (it) setSldAt(it, m.by, at); }, Object.assign({ style: true }, opts));
};
app.sldReset = id => app.commit('Reset ' + app.nameOf(id) + ' on the SLD', d => { const it = d.items.find(i => i.id === id); if (it) delete it.sldAt; }, { style: true });

/* ---- Arrange: the plan laid out from the single line diagram (arrange.js) ----
   What the diagram does not draw is asked first (ui/works.js) and only what is picked goes in. A site
   laid out whole and not changed since can be asked again: it is laid out anew from what it was. */
let whole = null;   // the last site laid out whole: { was: the design before it, from and to: its keys before and after, rev, works }
// (where plant was moved to on the diagram is none of the plan's)
const planKey = d => { const c = normalise(clone(d)); for (const i of c.items) delete i.sldAt; return JSON.stringify(Object.assign(c, { draw: 0, meta: 0 })); };
const laidWhole = () => !!whole && !arrDue() && planKey(app.d) === whole.to;
const arrDue = () => SL.staleCount(app.d) > 0 || isFresh(app.d);
app.arrange = function () {
  app.settle();
  if (PM.isEmpty(app.d)) { toast('There is nothing to lay out yet.', 'warn'); return; }
  const again = laidWhole();
  if (!again && !arrDue()) { toast('The plan matches the SLD already.'); return; }
  const o = offered(again ? normalise(JSON.parse(whole.was)) : app.d);
  if (!o.keys.length) { app.layOut({}); return; }
  askWorks(o, o.bays ? { kiosks: true, trenches: true } : whole && (again || planKey(app.d) === whole.from) ? whole.works : {}, works => app.layOut(works, again));
};
// The plan laid out with the works picked ({ key: true }); again: in place of the one just laid out
app.layOut = function (works, again = false) {
  const was = again ? whole.was : JSON.stringify(app.d);
  let rep = null;
  app.commit('Arrange the plan', d => {
    if (again) {
      const { draw, meta } = d, moved = new Map(d.items.map(i => [i.id, i.sldAt]));
      for (const k of Object.keys(d)) delete d[k];
      Object.assign(d, normalise(JSON.parse(was)), { draw, meta });
      for (const i of d.items) { const at = moved.get(i.id); if (at) i.sldAt = at; else delete i.sldAt; }
    }
    rep = arrange(d, works);
  }, { force: true, fit: true, track: false });
  if (rep && rep.whole) { whole = { was, from: planKey(JSON.parse(was)), to: planKey(app.d), rev: app.rev, works }; arrNote(); }
  // (the line that said the plan was behind is put away with it)
  if (rep && arrToast) { arrToast.remove(); arrToast = null; }
  if (rep) toast(rep.text, rep.warn ? 'warn' : 'ok', true);
  return rep;
};
// The Arrange buttons, and the views that are behind the diagram: marked while the plan is behind
let arrToldRev = -1, arrToast = null;
function arrNote() {
  const n = SL.staleCount(app.d), due = arrDue();
  const txt = !due ? '' : isFresh(app.d) ? 'Not laid out yet' : n === 1 ? '1 change on the diagram' : n + ' changes on the diagram';
  for (const b of document.querySelectorAll('[data-arrange]')) {
    b.classList.toggle('is-due', due);
    b.title = due ? 'Lay out the plan from the SLD' : whole && whole.rev === app.rev ? 'Choose the site works again' : 'The plan matches the SLD';
  }
  for (const nEl of document.querySelectorAll('[data-arr-note]')) { nEl.textContent = txt; nEl.hidden = !txt; }
  for (const b of document.querySelectorAll('#sdbViews .seg-btn')) b.classList.toggle('is-due', due && b.dataset.view !== 'sld');
}
// Leaving the diagram with the plan behind it: one line says so, once a change
function arrNudge() {
  if (!arrDue() || arrToldRev === app.rev) return;
  arrToldRev = app.rev;
  arrToast = toast(isFresh(app.d) ? 'The plan is not laid out yet. Arrange lays it out from the SLD.' : 'The SLD changed. Arrange updates the plan.', 'warn');
}

app.remove = function (id) {
  const f = findAny(app.d, id);
  if (!f) return;
  const name = f.kind === 'el' ? (f.el.desig || 'equipment') + ' from ' + f.bay.name : f.kind === 'bay' ? f.bay.name : f.kind === 'bus' ? f.bus.name : f.kind === 'yard' ? f.yard.name : f.kind === 'item' ? f.item.desig : app.nameOf(id);
  const parent = f.kind === 'el' || f.kind === 'run' ? f.bay.id : f.kind === 'bay' || f.kind === 'bus' ? f.yard.id : null;
  app.commit('Delete ' + name, d => { E.removeAny(d, id); }, { style: ['mark', 'cut'].includes(f.kind) });
  app.select(parent && findAny(app.d, parent) ? parent : null);
  toast('Deleted ' + name + '.', 'ok', true);
};
app.duplicate = function (id) {
  const f = findAny(app.d, id || app.sel);
  if (!f) return;
  let nid = null;
  if (f.kind === 'bay') { nid = app.commit('Duplicate ' + f.bay.name, d => E.duplicateBay(d, f.bay.id), { grow: true }); if (app.grown) toast('The land grew to ' + app.grown + ' to fit it.'); }
  else if (f.kind === 'item') nid = app.commit('Duplicate ' + f.item.desig, d => E.duplicateItem(d, f.item.id));
  else if (f.kind === 'el') nid = app.commit('Duplicate ' + (f.el.desig || 'equipment'), d => E.duplicateEl(d, f.el.id));
  else if (f.kind === 'mark' || f.kind === 'cut') {
    // (the copy a little to the right and below, on its own points)
    const k = f.kind === 'mark' ? 'marks' : 'cuts';
    nid = app.commit('Copy ' + app.nameOf(f[f.kind].id), d => { const o = clone(f[f.kind]); o.id = nextId(d, k === 'marks' ? 'm' : 'c'); d[k].push(o); return o.id; }, { style: true });
    if (nid) stage.draft.shift(nid, stage.map.dModel(8, 8), { merge: 'copy' + nid });
  }
  else return;
  if (nid) app.select(nid);
};
// A bay, or a piece out of one, taken out of the columns and left standing where it is
app.standAlone = function (id) {
  const name = app.nameOf(id).replace(/ conductors$/, ''), F = app.S.bays.find(b => b.id === (findAny(app.d, id) || { bay: {} }).bay.id);
  const nid = app.commit('Stand ' + name + ' on its own', d => SA.standAlone(d, id, F && F.F));
  if (!nid) return;
  app.select(nid);
  toast(name + ' stands on its own. Its conductors are run by hand.', 'ok', true);
};
// A switchyard, or what stands on its own, turned about its middle: by so many degrees, or to them
app.turnBy = function (id, by) {
  const f = findAny(app.d, id);
  if (!f || !by) return;
  app.turnTo(id, (f.kind === 'yard' ? f.yard.rot : freeAt(f.yard, f.bay).deg) + by);
};
app.turnTo = function (id, deg) {
  const f = findAny(app.d, id);
  if (!f || !Number.isFinite(deg)) return;
  if (f.kind === 'yard') app.commit('Turn ' + f.yard.name, d => { E.turnYard(d, id, deg); }, { grow: true });
  else app.commit('Turn ' + app.nameOf(id), d => { SA.placeFree(d, id, SA.midFree(f.yard, f.bay).p, deg); });
};
app.moveBay = function (bayId, col, side) {
  const f = findAny(app.d, bayId);
  if (!f) return;
  let ok = true;
  app.commit('Move ' + f.bay.name, d => { ok = E.moveBay(d, bayId, col, side); }, { grow: true });
  if (ok === 'across') toast('The transfer busbar stands on that side.', 'warn');
  else if (!ok) toast('That column holds a bus section.', 'warn');
};
// A bay stood across its busbar in a column, or in line with it at its start or its end (edit.js standBay)
app.standBay = function (bayId, at, bus) {
  const f = findAny(app.d, bayId);
  if (!f) return;
  let r = false;
  app.commit('Move ' + f.bay.name, d => { r = E.standBay(d, bayId, at, bus); if (r === true) { try { clearRoutes(d, new Set([bayId])); } catch (e) { console.error(e); } } }, { place: true, grow: true });
  if (r === 'taken') toast('A bay already stands at that end of the busbar. Move it first.', 'warn');
};
app.toast = (m, s) => toast(m, s);

/* ---- Nudge and turn the selection from the keyboard ---- */
function nudge(dx, dy, big) {
  if (app.multi.length > 1) { const st = big ? 10 * app.snapItem() : app.snapItem(); app.moveGroup(dx * st, dy * st, { merge: 'ngroup' }); return true; }
  const f = app.sel && findAny(app.d, app.sel);
  if (!f) return false;
  if (f.kind === 'item' && f.item.type === 'gate') {
    // Along the fence, onto the next piece at its end
    const st = big ? 5 : 0.5;
    app.moveGate(PM.gateTo(app.d, f.item.id, [f.item.x + dx * st, f.item.y + dy * st]), { merge: 'n' + f.item.id });
    return true;
  }
  if (f.kind === 'mark' || f.kind === 'cut') {
    const st = app.view === 'sld' ? (big ? 10 : 1) / stage.map.k : (big ? 10 : 1) * app.snapItem();
    stage.draft.shift(app.sel, app.view === 'sld' ? [dx * st, -dy * st] : [dx * st, dy * st], { merge: 'n' + app.sel });
    return true;
  }
  if (f.bay && isFree(f.bay) && (f.kind === 'bay' || f.bay.eq.length < 2)) {
    const st = (big ? 10 : 1) * app.snapItem();
    app.commit('Move ' + app.nameOf(app.sel), d => { SA.moveFree(d, f.bay.id, dx * st, dy * st); }, { merge: 'n' + f.bay.id });
    return true;
  }
  if (f.kind === 'el') {
    const s = (big ? 10 : 1) * app.snapEl() * (dx || dy);
    app.commit('Move ' + (f.el.desig || 'equipment'), d => { const g = findAny(d, f.el.id); g.el.x = Math.round((g.el.x + s) * 100) / 100; }, { merge: 'n' + f.el.id });
    return true;
  }
  // (on the diagram, where it stands on the diagram)
  if (app.view === 'sld' && f.kind === 'item') {
    const m = app.sldMoveOf(f.item.id), s = big ? 10 : 1;
    if (!m) return false;
    const to = (v, a, b) => Math.min(Math.max(v, a), b);
    app.sldMove(m, [to(m.dx + dx * s, m.lim[0], m.lim[2]), to(m.dy - dy * s, m.lim[1], m.lim[3])], { merge: 'ns' + m.id });
    return true;
  }
  const st = (big ? 10 : 1) * app.snapItem();
  if (f.kind === 'item' && DEFS[f.item.type].route) { app.commit('Move ' + f.item.desig, d => { NET.moveRoute(d, f.item.id, dx * st, dy * st); }, { merge: 'n' + f.item.id }); return true; }
  if (f.kind === 'item') { app.commit('Move ' + f.item.desig, d => { const i = d.items.find(v => v.id === f.item.id); i.x = Math.round((i.x + dx * st) * 100) / 100; i.y = Math.round((i.y + dy * st) * 100) / 100; }, { merge: 'n' + f.item.id }); return true; }
  if (f.kind === 'wire') {
    // (its bends and its loose ends: what is on a connection point stays on it)
    if (!f.wire.pts && !f.wire.a.at && !f.wire.b.at) return false;
    app.commit('Move ' + f.wire.desig, d => { const w = findAny(d, f.wire.id).wire; w.x = Math.round((w.x + dx * st) * 1000) / 1000; w.y = Math.round((w.y + dy * st) * 1000) / 1000; }, { merge: 'n' + f.wire.id });
    return true;
  }
  if (f.kind === 'yard' || f.kind === 'bus') {
    app.commit('Move ' + f.yard.name, d => {
      const y = d.yards.find(v => v.id === f.yard.id);
      y.x = Math.round((y.x + dx * st) * 100) / 100; y.y = Math.round((y.y + dy * st) * 100) / 100;
      for (const it of d.items) if (it.yard === y.id && y.bays.some(b => feedsItem(b, it.id))) { it.x = Math.round((it.x + dx * st) * 100) / 100; it.y = Math.round((it.y + dy * st) * 100) / 100; }
    }, { merge: 'n' + f.yard.id });
    return true;
  }
  return false;
}
function turn(back) {
  const f = app.sel && findAny(app.d, app.sel);
  if (!f) return;
  if (f.kind === 'yard') app.turnBy(f.yard.id, back ? -90 : 90);
  else if (f.bay && isFree(f.bay) && (f.kind === 'bay' || f.bay.eq.length < 2)) app.turnBy(f.bay.id, back ? -90 : 90);
  else if (f.kind === 'el') app.commit('Turn ' + (f.el.desig || 'equipment'), d => { const g = findAny(d, f.el.id); g.el.rot = g.el.rot === 180 ? 0 : 180; });
  else if (f.kind === 'mark' && (f.mark.k === 'sym' || f.mark.k === 'text')) app.commit('Turn ' + app.nameOf(app.sel), d => { const q = findAny(d, f.mark.id).mark; q.rot = (((q.rot || 0) + (back ? -90 : 90)) % 360 + 360) % 360; if (!q.rot) delete q.rot; }, { style: true });
  // (a gate in a fence swings out for in; a piece of fence faces the other way)
  else if (f.kind === 'item') app.commit('Turn ' + f.item.desig, d => { const i = d.items.find(v => v.id === f.item.id), by = i.type === 'gate' && PM.gateTo(d, i.id, [i.x, i.y], true).on ? 180 : back ? -90 : 90; i.rot = (((i.rot || 0) + by) % 360 + 360) % 360; });
}

/* ---- Toasts ---- */
limits.say = m => toast(m, 'warn');
function toast(msg, sev = 'ok', withUndo) {
  const box = $('sdbToasts');
  const t = document.createElement('div');
  t.className = 'sdb-toast' + (sev === 'warn' ? ' sdb-toast-warn' : sev === 'error' ? ' sdb-toast-error' : '');
  const m = document.createElement('span'); m.className = 'sdb-toast-msg'; m.textContent = msg; t.appendChild(m);
  if (withUndo) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-secondary'; b.textContent = '↶ Undo';
    b.addEventListener('click', () => { app.doUndo(); t.remove(); });
    t.appendChild(b);
  }
  while (box.children.length > 2) box.firstChild.remove();
  box.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, withUndo ? 6000 : 3500);
  return t;
}

/* ---- Persist: the design in the mini cache, as one object ---- */
let persist = null, restored = null;
function save() { if (persist) persist.schedule(); }

/* ---- Wiring ---- */
const stage = createStage(app, $('sdbStage'));
app.stage = stage;   // for the tests
// The 3D view frames the model in the same free area between the panels as the drawings
app.insets = ref => stage.insets(ref);
const view3d = createView3d(app, $('sdbThree'), $('sdbCanvasMsg'));
app.view3d = view3d;
// What a drag from the Components panel carries, for a drop on the 3D view
app.partDrag = { mime: PART_MIME, dragging };
const inspector = createInspector(app, $('sdbInspector'));
const sheetPanel = createSheetPanel(app, $('sdbSheets'));
const start = createStart(app, $('sdbStart'), $('sdbStartBody'));
const drawStyle = createDrawStyle(app);
app.drawStyle = drawStyle;
app.openDrawStyle = () => drawStyle.open();
app.onStyleClosed = () => { if (stageStale) { stageStale = false; if (app.view !== '3d') stage.render(); } };
/* The left panel's two sides: the Components, and what is drawn on the sheets by hand */
const palette = createPalette(app, $('sdbPalList'), $('sdbPalSearch')), drawPanel = createDrawPanel(app, $('sdbDrawList'));
app.palette = { render: palette.render, sync() { palette.sync(); drawPanel.sync(); } };
app.palTab = function (k) {
  for (const t of document.querySelectorAll('#sdbPalette .ctrl-tab')) { const on = t.dataset.pal === k; t.classList.toggle('active', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); }
  $('sdbPalParts').hidden = k !== 'parts'; $('sdbPalDraw').hidden = k !== 'draw';
  if (k !== 'draw') stage.draft.stop();
  drawPanel.sync();
};
for (const t of document.querySelectorAll('#sdbPalette .ctrl-tab')) t.addEventListener('click', () => app.palTab(t.dataset.pal));
// A drawing tool started, on the plan where it needs the plan
app.draw = function (k, opts = {}) {
  if (app.view === '3d' || !stage.draft.can(k)) setView('plan');
  // (a phone has the sheet to itself while something is drawn on it)
  if (window.innerWidth <= 767) { fold($('sdbSide'), $('sdbSideToggle'), true); fold($('sdbPalette'), $('sdbPalToggle'), true); }
  if (stage.draft.can(k)) stage.draft.start(k, opts); else toast(MARKS[k].name + ' is for ' + (k === 'lvl' ? 'sections and elevations' : 'the plan and the sections') + '.', 'warn');
};
for (const b of document.querySelectorAll('[data-arrange]')) b.addEventListener('click', () => app.arrange());
for (const sel of document.querySelectorAll('[data-nb]')) sel.addEventListener('change', () => app.setNeighbours(sel.value));
$('sdbOfferYes').addEventListener('click', () => app.takeOffer(true));
$('sdbOfferNo').addEventListener('click', () => app.takeOffer(false));
// Snap over the plan
for (const sel of document.querySelectorAll('[data-snap]')) sel.addEventListener('change', () => app.setSnap({ step: sel.value === 'auto' ? 'auto' : +sel.value }));
app.setSnap({});

// Tabs
let activeTab = 'props';
for (const t of document.querySelectorAll('#sdbSide .ctrl-tab')) t.addEventListener('click', () => setTab(t.dataset.tab));
const tabTop = {};   // how far down each tab was read
function setTab(k) {
  if (k !== activeTab) tabTop[activeTab] = $('sdbSideBody').scrollTop;
  const back = k !== activeTab;
  activeTab = k;
  for (const t of document.querySelectorAll('#sdbSide .ctrl-tab')) { const on = t.dataset.tab === k; t.classList.toggle('active', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); }
  for (const p of document.querySelectorAll('#sdbSideBody > .ctrl-panel')) p.classList.toggle('active', p.id === 'tab-' + k);
  const side = $('sdbSide');
  if (side.classList.contains('is-folded')) fold(side, $('sdbSideToggle'), false);
  if (k === 'sheets') sheetPanel.render();
  if (back) $('sdbSideBody').scrollTop = tabTop[k] || 0;
}
app.tab = () => activeTab;
app.topOf = (k, top) => { if (k === activeTab) $('sdbSideBody').scrollTop = top; else tabTop[k] = top; };

// Docks: fold, and drag by the title bar (double-click puts it back)
function fold(dock, btn, on) {
  dock.classList.toggle('is-folded', on);
  btn.setAttribute('aria-expanded', on ? 'false' : 'true');
}
for (const [dock, btn] of [[$('sdbPalette'), $('sdbPalToggle')], [$('sdbSide'), $('sdbSideToggle')]]) {
  btn.addEventListener('click', () => { fold(dock, btn, !dock.classList.contains('is-folded')); });
  const head = dock.querySelector('.sdb-dock-head');
  let drag = null;
  head.addEventListener('pointerdown', e => {
    if (window.innerWidth <= 767 || e.button !== 0 || e.target.closest('button, input, select, [role=tab], .tip-icon')) return;
    const r = dock.getBoundingClientRect(), pr = $('sdbApp').getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, pr };
    head.setPointerCapture(e.pointerId);
    dock.classList.add('is-dragging');
  });
  head.addEventListener('pointermove', e => {
    if (!drag) return;
    const x = Math.max(0, Math.min(drag.pr.width - 80, e.clientX - drag.pr.left - drag.dx));
    const y = Math.max(0, Math.min(drag.pr.height - 40, e.clientY - drag.pr.top - drag.dy));
    dock.classList.add('is-free');
    dock.style.left = x + 'px'; dock.style.top = y + 'px';
    dock.style.setProperty('--sdb-free-top', y + 'px');
  });
  const end = () => { if (drag) { drag = null; dock.classList.remove('is-dragging'); fitBarsSoon(); } };
  head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
  head.addEventListener('dblclick', e => { if (e.target.closest('button, [role=tab]')) return; dock.classList.remove('is-free'); dock.style.left = dock.style.top = ''; fitBarsSoon(); });
}
// A phone opens on the drawing: both panels folded to their title bars
if (window.innerWidth <= 767) { fold($('sdbSide'), $('sdbSideToggle'), true); fold($('sdbPalette'), $('sdbPalToggle'), true); }
// The walk in 3D needs neither panel: both fold for the walk and come back after (those that were
// open).
let walkFolded = [];
app.walkMode = function (on) {
  const docks = [[$('sdbPalette'), $('sdbPalToggle')], [$('sdbSide'), $('sdbSideToggle')]];
  if (on) { walkFolded = window.innerWidth > 767 ? docks.filter(([d]) => !d.classList.contains('is-folded')) : []; for (const [d, b] of walkFolded) fold(d, b, true); }
  else { for (const [d, b] of walkFolded) fold(d, b, false); walkFolded = []; }
};

/* The bars over the drawing (the Plan's, the section's, the 3D camera's) share the top row with the
   panels' title bars, so each is centred in the room between the two and, where that is narrow,
   packs up a step at a time until it fits: no label and closer camera buttons, then no Rolling
   sphere verdict (the red marks and Checks still give it), then its controls in rows. On a phone the
   panels fold away and the stylesheet wraps the bar itself. */
const BARS = [...document.querySelectorAll('.sdb-viewbar')], BAR_STEPS = ['is-tight', 'is-tighter', 'is-rows'];
function fitBars() {
  const phone = window.innerWidth <= 767, ar = $('sdbApp').getBoundingClientRect();
  const pal = $('sdbPalette'), side = $('sdbSide');
  const l = pal.classList.contains('is-free') ? 12 : pal.getBoundingClientRect().right - ar.left + 12;
  const r = side.classList.contains('is-free') ? ar.width - 12 : side.getBoundingClientRect().left - ar.left - 12;
  const room = Math.max(180, r - l);
  for (const b of BARS) {
    if (b.hidden) continue;
    b.classList.remove(...BAR_STEPS);
    if (phone) { b.style.left = b.style.maxWidth = ''; continue; }
    b.style.left = Math.round((l + r) / 2) + 'px';
    b.style.maxWidth = 'none';
    for (const k of BAR_STEPS) { if (b.offsetWidth <= room) break; b.classList.add(k); }
    b.style.maxWidth = room + 'px';
    // Too narrow even in rows (a small tablet): one row across the middle, over the title bars
    if (b.scrollWidth > b.clientWidth + 1) { b.classList.remove('is-rows'); b.style.left = b.style.maxWidth = ''; }
  }
}
let barFrame = 0;
function fitBarsSoon() { if (!barFrame) barFrame = requestAnimationFrame(() => { barFrame = 0; fitBars(); }); }
window.addEventListener('resize', fitBarsSoon);
// A bar shown, or its verdict or note changed, and a panel folded or opened, all change its size
if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(fitBarsSoon); for (const e of [...BARS, $('sdbPalette'), $('sdbSide')]) ro.observe(e); }

// Toolbar
$('sdbUndo').addEventListener('click', app.doUndo);
$('sdbRedo').addEventListener('click', app.doRedo);
for (const b of document.querySelectorAll('#sdbViews .seg-btn')) b.addEventListener('click', () => openView(b.dataset.view));
$('sdbSection').addEventListener('change', e => { app.sec = e.target.value; openView('sec', () => { stage.render({ fit: true }); if (app.palette) app.palette.sync(); if (activeTab === 'sheets') sheetPanel.render(); save(); }); });
$('sdbZoomIn').addEventListener('click', () => stage.zoom(1.3));
$('sdbZoomOut').addEventListener('click', () => stage.zoom(1 / 1.3));
// Look: the ready view the camera is in stays marked until the reader moves the eye
const camBtns = [...document.querySelectorAll('#sdbCambar [data-cam]')];
const markCam = n => { for (const b of camBtns) { const on = b.dataset.cam === n; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } };
for (const b of camBtns) b.addEventListener('click', () => view3d.preset(b.dataset.cam));
view3d.onCam = markCam;
markCam(view3d.cam);
$('sdbRoofs').addEventListener('change', e => view3d.setRoofs(e.currentTarget.checked));
/* Rolling sphere: one switch in each view's bar (Plan, Section, 3D), all the one setting, off on
   every load like Roofs. On, each view draws the zone the sphere cannot reach and, in red, what it
   touches (rolling.js), and the bar says how much it touches. */
app.rs = false;
const rsBoxes = [...document.querySelectorAll('[data-rs]')];
app.setRs = function (on) {
  app.rs = !!on;
  for (const b of rsBoxes) b.checked = app.rs;
  view3d.setRs(app.rs);
  if (app.view === 'plan' || app.view === 'sec') stage.render({ force: true });
  rsNote();
};
for (const b of rsBoxes) b.addEventListener('change', e => app.setRs(e.currentTarget.checked));
function rsNote() {
  let txt = '', cls = '', tip = '';
  if (app.rs && app.S) {
    try {
      const r = rsSummary(app.S, app.d), R = r.Rs + ' m rolling sphere';
      if (!r.n) { txt = 'Nothing live outdoors'; cls = 'is-none'; }
      else if (!r.stretches) { txt = 'All shielded'; tip = R; }
      else { txt = r.stretches + ' exposed'; cls = 'is-bad'; tip = R + ', stretches of busbar or conductor marked red'; }
    } catch (e) { console.error(e); }
  }
  // (looked up here, not held: a refresh may run before this part of the file has)
  for (const n of document.querySelectorAll('[data-rs-note]')) { n.textContent = txt; n.title = tip; n.className = 'sdb-rs-note' + (cls ? ' ' + cls : ''); n.hidden = !txt; }
}
$('sdbFit').addEventListener('click', () => { if (app.view === '3d') view3d.fit(); else stage.fit(); });
$('sdbQsBtn').addEventListener('click', () => start.open());
$('sdbSave').addEventListener('click', () => {
  try { X.exportJSON(app.d); toast('Saved the design to a file.'); }
  catch (e) { console.error(e); toast('The design could not be saved: ' + (e && e.message ? e.message : e), 'error'); }
});
$('sdbOpen').addEventListener('click', () => $('sdbOpenInput').click());
// The picture to trace over (ui/underlay.js)
app.pickPicture = () => $('sdbOpenInput').click();
app.showPlan = () => { if (app.view !== 'plan') openView('plan'); };
app.renderPanel = () => inspector.render();
app.showDesign = () => { app.select(null); };
app.tracePanel = () => stage.under.panel();
app.say = (text, kind) => toast(text, kind);
$('sdbOpenInput').addEventListener('change', e => {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (isPicture(file)) { stage.under.open(file); return; }
  file.text().then(txt => {
    let obj;
    try { obj = JSON.parse(txt); } catch (_) { toast('That file is neither a design (JSON) nor a picture to trace.', 'error'); return; }
    if (!obj || !Array.isArray(obj.yards)) { toast('That file is not a Substation Designer design.', 'error'); return; }
    app.load(obj, 'Opened ' + file.name, { file: true });
  });
});
$('sdbClear').addEventListener('click', () => {
  if (PM.isEmpty(app.d)) return;
  if (!confirm('Clear the whole design? Undo brings it back.')) return;
  app.load(blankSld(), 'Cleared the design', { view: 'sld' });
});

// Export menu
const menu = $('sdbExportMenu'), exBtn = $('sdbExport'), reports = [];
function menuOpen(on) {
  menu.hidden = !on;
  exBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
  if (on) {
    for (const r of reports) r.sync();
    const r = exBtn.getBoundingClientRect(), pr = $('sdbApp').getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(pr.width - 300, r.right - pr.left - 292)) + 'px';
    menu.style.top = (r.bottom - pr.top + 8) + 'px';
    const first = menu.querySelector('button:not(:disabled)'); if (first) first.focus();
  }
}
exBtn.addEventListener('click', e => { e.stopPropagation(); menuOpen(menu.hidden); });
document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target) && e.target !== exBtn) menuOpen(false); });
menu.addEventListener('keydown', e => {
  const items = [...menu.querySelectorAll('button:not(:disabled)')];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  else if (e.key === 'Escape') { menuOpen(false); exBtn.focus(); }
});
for (const b of menu.querySelectorAll('[data-export]')) b.addEventListener('click', async () => {
  menuOpen(false);
  const k = b.dataset.export, v = app.view === 'sec' ? app.sec : app.view === 'sld' ? 'sld' : 'plan';
  try {
    checkNow();   // (the deviations print on the sheets)
    // (a sheet goes out as it is on screen: with the rolling sphere, if it is on)
    const o = { rs: app.rs && v !== 'sld' };
    if (k === 'svg') X.exportSVG(app.S, app.d, v, o);
    else if (k === 'png') { if (app.view === '3d') { const u = view3d.snapshot(); if (u) X.exportPNGData(u, app.d); } else await X.exportPNG(app.S, app.d, v, o); }
    else if (k === 'pdf') X.exportPDF(app.S, app.d, v, o);
    else if (k === 'dxf') X.exportDXF(app.S, app.d, v, o);
    else if (k === 'glb') { toast('Building the 3D model…'); const blob = await view3d.exportGLB(); X.download(blob, X.slug(app.d.meta.title) + '.glb'); }
    else if (k === 'csv') X.exportCSV(app.S, app.d);
  } catch (e) {
    console.error(e);
    toast(k === 'glb' ? 'The 3D model needs three.js from the jsDelivr CDN, and it did not load.' : 'That file could not be made: ' + (e && e.message ? e.message : e), 'error');
  }
});

/* The PDF reports: their words, facts and pictures load on the click (the site's report engine, ../../../report/).
   A row is off while the design has nothing to report on. */
const tellRep = (id, report, files, build, off) => {
  const b = $(id);
  b.addEventListener('click', () => menuOpen(false));
  return ToolReport.attach({ tool: 'substation-designer/builder', report, button: b, files, label: false, staleTitle: off.why,
    state: () => (off.when() ? 'stale' : 'ready'), data: () => { checkNow(); return {}; }, prepare: (input, at) => import('./report/input.js').then(m => m[build](app, input, at)) });
};
const bare = { when: () => PM.isEmpty(app.d), why: 'The design is empty.' };
reports.push(
  tellRep('sdbRepSchedule', 'substation-schedule-report', ['report-schedule.js'], 'scheduleReport', bare),
  tellRep('sdbRepLightning', 'substation-lightning-protection-report', ['report-eq.js', 'report-lightning.js'], 'lightningReport', { when: () => PM.isEmpty(app.d) || !rsSummary(app.S, app.d).n, why: 'No live conductor stands outdoors.' }),
  tellRep('sdbRepFacts', 'substation-fact-sheet', ['report-facts.js'], 'factSheet', bare));

/* Links: the whole design packed (SharedShare), or its options by name, which a chatbot can read and change */
async function copyLink(t, said) { try { await navigator.clipboard.writeText(t); toast(said); } catch (e) { window.prompt('Copy this link:', t); } }
for (const b of menu.querySelectorAll('[data-link]')) b.addEventListener('click', async () => {
  menuOpen(false);
  const less = app.d.under ? ' without the traced picture.' : '.';
  try {
    app.settle();
    if (b.dataset.link === 'ai') await copyLink(linkOf(app), 'AI link copied' + less);
    else await copyLink(await SharedShare.shareLink(document.querySelector('[data-share="tool"]')), 'Link copied' + less);
  } catch (e) { console.error(e); toast('The link could not be made: ' + (e && e.message ? e.message : e), 'error'); }
});

// Footer
$('sdbFootMore').addEventListener('click', () => { const f = $('sdbFoot'), on = !f.classList.contains('is-open'); f.classList.toggle('is-open', on); $('sdbFootMore').setAttribute('aria-expanded', on ? 'true' : 'false'); });

// Keyboard
document.addEventListener('keydown', e => {
  if (start.isOpen) return;
  const t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  const mod = e.ctrlKey || e.metaKey;
  // (the Drawing style takes Undo and Redo, and no other key of the editor)
  if (drawStyle.isOpen() && !(mod && !typing && /^[zZyY]$/.test(e.key))) return;
  if (mod && !e.altKey && (e.key === 'z' || e.key === 'Z')) { if (typing) return; e.preventDefault(); if (e.shiftKey) app.doRedo(); else app.doUndo(); return; }
  if (mod && (e.key === 'y' || e.key === 'Y')) { if (typing) return; e.preventDefault(); app.doRedo(); return; }
  if (typing) return;
  if (mod && (e.key === 'd' || e.key === 'D')) { e.preventDefault(); if (app.multi.length > 1) app.duplicateGroup(); else app.duplicate(); return; }
  if (mod && (e.key === 's' || e.key === 'S')) { e.preventDefault(); $('sdbSave').click(); return; }
  if (mod) return;
  if (e.key === 'Escape') { if (!menu.hidden) menuOpen(false); else if (stage.toolEsc()) { /* the drawing tool took it */ } else if (app.sel || app.multi.length) app.select(null); return; }
  if (stage.wiring.on && (e.key === 'Enter' || e.key === 'Backspace')) { e.preventDefault(); if (e.key === 'Enter') stage.wiring.finish(); else stage.wiring.back(); return; }
  if (stage.draft.on && e.key === 'Enter') { e.preventDefault(); stage.draft.finish(); return; }
  if (stage.draft.on && e.key === 'Backspace') { e.preventDefault(); stage.draft.back(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && app.multi.length > 1) { e.preventDefault(); app.removeGroup(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && app.sel && app.sel !== 'site') { e.preventDefault(); app.remove(app.sel); return; }
  if ((e.key === 'r' || e.key === 'R') && app.multi.length > 1) { app.turnGroup(e.shiftKey); return; }
  if (e.key === 'r' || e.key === 'R') { turn(e.shiftKey); return; }
  if (e.key.startsWith('Arrow') && app.sel) {
    const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (nudge(dx, dy, e.shiftKey)) e.preventDefault();
    return;
  }
  if (e.key >= '1' && e.key <= '4') openView(['sld', 'plan', 'sec', '3d'][e.key - 1]);
  else if (e.key === 'f' || e.key === 'F') $('sdbFit').click();
});

/* ---- Start ---- */
let up = false;   // the page is drawn: what is kept is laid over it, not started from
const kept = obj => {
  const o = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  app.qb = o(obj.qb); app.from = o(obj.from); app.sec = typeof obj.sec === 'string' ? obj.sec : '';
};
/* A Share link, an AI link or its Undo, over the design there is, as one undo step */
function reopen(obj) {
  if (!obj || !obj.d || typeof obj.d !== 'object') return;
  if (start.isOpen) start.close();
  if (app.drawStyle && app.drawStyle.isOpen()) app.drawStyle.close();
  const v = ['plan', 'sec', '3d', 'sld'].includes(obj.view) ? obj.view : 'plan';
  app.commit('Open the link', () => { app.d = PM.settleWatch(normalise(obj.d), layout); app.sel = null; app.multi = []; kept(obj); },
    { force: true, view: v === '3d' ? 'plan' : v, fit: true, track: false });
  if (v === '3d') openView('3d');
  save();
}
if (window.Persist && typeof Persist.init === 'function') {
  try {
    persist = Persist.init(NS, {
      extra: { save: () => ({ d: withPicture(app.d), view: app.view, sec: app.sec, qb: app.qb, from: app.from }), restore: obj => { if (up) reopen(obj); else restored = obj; } },
      onRestore: () => {},
      debounce: 600,
    });
  } catch (e) { console.warn('[Substation Designer] mini cache:', e && e.message ? e.message : e); }
}
let first = true;
if (restored && restored.d && typeof restored.d === 'object') {
  app.d = PM.settleWatch(normalise(restored.d), layout);
  kept(restored);
  first = PM.isEmpty(app.d) && !app.d.under;
}
const v0 = restored && ['plan', 'sec', '3d', 'sld'].includes(restored.view) ? restored.view : 'plan';
refresh({ fit: true, view: v0 === '3d' ? 'plan' : v0 });
if (first && !LINKED) start.open();
up = true;
app.persist = persist;
wire(app);
/* A Share link carries the design and its view. The picture traced over is too big for one and stays here. */
if (window.SharedShare) SharedShare.state({
  save: () => { const s = persist.snapshot(), x = s.__extra; if (x.d.under) { x.d = Object.assign({}, x.d); delete x.d.under; } return s; },
  load: s => persist.load(s),
});
if (window.SharedIcon && SharedIcon.hydrate) SharedIcon.hydrate(document);
