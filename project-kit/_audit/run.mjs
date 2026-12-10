// Project kit (Gantt Chart Maker, Project Schedule Network Diagram Maker, S-Curve Generator): audit harness.
//
// Holds the engine (engine.js) to an INDEPENDENT replay of what the pages
// document, the workbook to a real spreadsheet, and drives the REAL pages.
//
//   K. The calendar: Calendar days, or Business days with any weekend of
//      Friday, Saturday and Sunday, holidays and days in lieu. Replayed by
//      walking the days one by one, where the engine counts weeks.
//   A. The critical path method on random networks, in every calendar:
//      every link type, lags and leads, milestones, deadlines (on working
//      days or not) and project starts on a day off. The replay iterates the
//      link inequalities to a fixed point (no topological order) over its own
//      list of working days, where the engine sorts first and makes one pass
//      each way over its week arithmetic.
//   H. The actuals on random projects: what each task could have done given
//      its predecessors (Scheduled start and finish), the schedule as it
//      stands on the status date (done tasks where they ran, tasks under way
//      with their remaining days, the rest after the status date once any
//      task has an actual), the float left, the flags, the forecast finish,
//      and the earned value: BAC, PV, EV, AC, ETC, EAC, task by task.
//   B. The arrow diagram on random finish-to-start networks: activity b can
//      be reached from the end of activity a exactly when a precedes b, each
//      event's earliest time is the earliest start of what leaves it, and no
//      two activities join the same two events.
//   C. Fixed cases worked by hand: the A to G exercise, a missed deadline,
//      the link types, a milestone, a phase, loops, resources, business days,
//      a holiday, days in lieu, a Friday and Saturday weekend, the plan before
//      the first actual, a task under way, actual resources, the office
//      refurbishment's earned value, the holiday Quick Starts.
//   F. The diagrams' layouts (arrange.js): Compact on every Quick Start and on
//      random projects never puts a node on another or a lane through one,
//      lands near the shape asked for, and reads back from the project
//      unchanged; nodes dropped anywhere, or missing from a saved layout, land
//      on free spots.
//   D. The Excel workbook: LibreOffice recalculates every formula (the cached
//      results blanked) and must reach the value the engine wrote beside it,
//      on every sheet; inputs changed as a reader would in Excel (durations,
//      % complete, actual dates and resources, prices, the status date, the
//      calendar, holidays, the weighting) recalculate to the engine's figures
//      for the changed project; every sheet is in the order Excel requires,
//      and the formulas fit Excel's limits.
//   E. The pages: each Quick Start shows the engine's figures in the summary,
//      the Plan and Actuals tables and the charts, with the status date
//      marked; the holidays dialog changes the calendar; a downloaded
//      workbook, the template and a file saved by LibreOffice open again
//      unchanged; a CSV is refused; no page errors.
//
// Run: node project-kit/_audit/run.mjs   (or name sections: node ... K A C)
// (D needs LibreOffice, E Playwright's Chromium and the SheetJS CDN.)
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import zlib from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const PS = require('../engine.js');
globalThis.PSched = PS;
const HOL = require('../holidays.js');
globalThis.PSHolidays = HOL;
const T = require('../template.js');
globalThis.PSTemplate = T;
const F = require('../fileio.js');
const Q = require('../presets.js');
require('../draw.js');
const AR = require('../arrange.js');

import { rng, iso, P0, pick, weekdayOf, myCal, WEEKENDS, randomCal, randomNet, netProject, randomProject } from './lib.mjs';

const ONLY = process.argv.slice(2).map(s => s.toUpperCase());
const run = sec => !ONLY.length || ONLY.includes(sec);
let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  console.log((ok ? '  PASS  ' : '✗ FAIL  ') + name + (detail ? '  — ' + detail : ''));
  ok ? pass++ : fail++;
};

/* ══ The plan, replayed ═════════════════════════════════════════════════
   Durations are working days; ES and EF are boundaries (EF = ES + D). A
   task with no predecessor, and any task's floor, is the project start's
   working day. A milestone held by a finish (FS or FF binding) sits at the
   end of that day. LF is the project finish, capped by a deadline (the
   evening of its day; the morning for a milestone that reads as its own
   day), and by each successor's needs. */
function linkNeed(L, ES, D) {
  if (L.type === 'FS') return ES[L.a] + D[L.a] + L.lag;
  if (L.type === 'SS') return ES[L.a] + L.lag;
  if (L.type === 'FF') return ES[L.a] + D[L.a] + L.lag - D[L.b];
  return ES[L.a] + L.lag - D[L.b];
}
function replayPlan(net, K, p0) {
  const n = net.acts.length, D = net.acts.map(a => a.D), P0W = K.idx(p0);
  const ES = new Array(n).fill(P0W);
  for (let it = 0; it < 4 * n + 4; it++) {
    let moved = false;
    for (const L of net.links) { const q = linkNeed(L, ES, D); if (q > ES[L.b]) { ES[L.b] = q; moved = true; } }
    if (!moved) break;
  }
  // A milestone reads at the end of a day when a finish sets it: a task's, or a milestone's that reads so. Never before the start.
  const end = new Array(n).fill(false);
  for (let b = 0; b < n; b++) end[b] = D[b] === 0 && ES[b] > P0W && net.links.some(L => L.b === b && (L.type === 'FS' || L.type === 'FF') && (D[L.a] > 0 || end[L.a]) && linkNeed(L, ES, D) === ES[b]);
  const EF = ES.map((s, i) => s + D[i]), finW = Math.max(...EF);
  const cap = i => { const dl = net.acts[i].deadline; if (dl == null) return Infinity; const c = K.idx(dl + 1); return D[i] === 0 && !end[i] ? c - 1 : c; };
  const LF = EF.map((_, i) => Math.min(finW, cap(i)));
  for (let it = 0; it < 4 * n + 4; it++) {
    let moved = false;
    for (const L of net.links) {
      const lsb = LF[L.b] - D[L.b];
      const c = L.type === 'FS' ? lsb - L.lag : L.type === 'SS' ? lsb - L.lag + D[L.a] : L.type === 'FF' ? LF[L.b] - L.lag : LF[L.b] - L.lag + D[L.a];
      if (c < LF[L.a]) { LF[L.a] = c; moved = true; }
    }
    if (!moved) break;
  }
  const rows = net.acts.map((a, i) => {
    const LS = LF[i] - D[i], tf = LS - ES[i];
    const es = D[i] === 0 ? K.bnd(ES[i], end[i]) : K.bnd(ES[i], false), ef = D[i] === 0 ? es : K.bnd(EF[i], true);
    const ls = D[i] === 0 ? K.bnd(LS, end[i]) : K.bnd(LS, false), lf = D[i] === 0 ? ls : K.bnd(LF[i], true);
    return { esW: ES[i], efW: EF[i], endSide: end[i], es, ef, ls, lf, tf, critical: tf <= 0, late: a.deadline != null ? Math.max(0, EF[i] - cap(i)) : 0 };
  });
  return { rows, finishW: finW, finish: K.bnd(finW, true), P0W };
}
// The dates a reader sees: a task's first and last day; a milestone's one day.
const shownFinish = o => (o.D === 0 ? (o.endSide ? o.es - 1 : o.es) : o.ef - 1);
const shownStart = o => (o.D === 0 ? shownFinish(o) : o.es);

/* ══ K. The calendar ════════════════════════════════════════════════════ */
if (run('K')) {
  console.log('\n── K. The calendar, against a day-by-day walk ──');
  const bad = [];
  let cals = 0, daysSeen = 0, offs = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const r = rng(seed), cal = randomCal(r), C = PS.calendar(cal), K = myCal(cal);
    cals++;
    for (let d = P0 - 400; d <= P0 + 800; d++) {
      daysSeen++;
      if (C.isWork(d) !== K.isWork(d)) { bad.push(`seed ${seed} ${iso(d)}: engine ${C.isWork(d) ? 'works' : 'rests'}`); break; }
      if (!K.isWork(d)) offs++;
      if (C.idx(d + 1) - C.idx(P0) !== K.idx(d + 1) - K.idx(P0)) { bad.push(`seed ${seed} ${iso(d)}: working days from 4 Jan 2027 ${C.idx(d + 1) - C.idx(P0)} vs ${K.idx(d + 1) - K.idx(P0)}`); break; }
      if (K.isWork(d) && C.day(C.idx(d)) !== d) { bad.push(`seed ${seed} ${iso(d)}: day(idx) is ${iso(C.day(C.idx(d)))}`); break; }
    }
    if (bad.length > 4) break;
  }
  check('K1 every day is worked or not, and counted, as a day-by-day walk of the weekend, holidays and days in lieu has it', !bad.length,
    bad.length ? bad.slice(0, 3).join(' | ') : `${cals} calendars, ${daysSeen} days, ${offs} of them off`);
  // In lieu: each weekend holiday gives exactly one day, never on another day off.
  const lieuBad = [];
  for (const L of HOL.LIST) {
    for (const we of WEEKENDS) {
      const cal = { mode: 'business', weekend: we, hol: HOL.hol(L.key), lieu: true }, C = PS.calendar(cal), K = myCal(cal);
      const onWeekend = [...K.hol].filter(d => K.we.has(weekdayOf(d))).length;
      if (C.lieu.length !== onWeekend || K.lieu.size !== onWeekend) lieuBad.push(`${L.key} ${we}: ${C.lieu.length} days in lieu for ${onWeekend} weekend holidays`);
      C.lieu.forEach(l => { if (K.hol.has(l.day) || K.we.has(weekdayOf(l.day)) || l.day <= l.of) lieuBad.push(`${L.key} ${we}: ${iso(l.day)} for ${iso(l.of)}`); });
    }
  }
  check('K2 with in lieu on, each holiday on the weekend gives one day off, after it, on a day that was a working day', !lieuBad.length, lieuBad.slice(0, 3).join(' | ') || `${HOL.LIST.length} lists × ${WEEKENDS.length} weekends`);
}

/* ══ A. The critical path method, replayed ═══════════════════════════════ */
if (run('A')) {
  console.log('\n── A. Critical path method, against an independent replay ──');
  let nets = 0, acts = 0, biz = 0;
  const bad = [], floor = [], span = [];
  for (let seed = 1; seed <= 500; seed++) {
    const r = rng(seed), net = randomNet(r), cal = randomCal(r), p0 = P0 + Math.floor(r() * 9) - 2;
    const S = PS.schedule(netProject(net, cal, p0), { today: P0 }), K = myCal(cal), W = replayPlan(net, K, p0);
    nets++; acts += net.acts.length; if (cal.mode === 'business') biz++;
    if (S.finish !== W.finish) { bad.push(`seed ${seed}: finish ${iso(S.finish)} vs ${iso(W.finish)}`); continue; }
    net.acts.forEach((a, i) => {
      const x = S.rows[i], w = W.rows[i];
      for (const f of ['es', 'ef', 'ls', 'lf', 'tf', 'critical', 'late']) {
        if (x[f] !== w[f]) { bad.push(`seed ${seed} T${i + 1} ${f}: ${typeof x[f] === 'number' && x[f] > 1000 ? iso(x[f]) : x[f]} vs ${typeof w[f] === 'number' && w[f] > 1000 ? iso(w[f]) : w[f]}`); break; }
      }
      if (x.es < p0) floor.push(`seed ${seed} T${i + 1}`);
      if (x.D > 0) {
        const s0 = PS.startShown(x), f0 = PS.finishShown(x);
        if (!K.isWork(s0) || !K.isWork(f0) || K.count(s0, f0) !== x.D) span.push(`seed ${seed} T${i + 1}: ${iso(s0)} to ${iso(f0)} for ${x.D} days`);
      }
    });
  }
  check('A1 earliest and latest dates, float, critical and days late match on every activity, in every calendar', bad.length === 0,
    bad.length ? bad.slice(0, 4).join(' | ') : `${nets} networks (${biz} in business days), ${acts} activities: every link type with lags and leads, milestones, deadlines`);
  check('A2 no activity begins before the project start, even one that falls on a day off', floor.length === 0, floor.slice(0, 3).join(' | ') || 'leads and FF/SF links included');
  check('A3 every task starts and finishes on a working day and spans exactly its Duration in working days', span.length === 0, span.slice(0, 3).join(' | '));
}

/* ══ H. The actuals, replayed ════════════════════════════════════════════ */
// Random actuals on a random network: tasks done (with or without their dates), under way (with or
// without a % complete), % complete alone, started early or out of sequence, now and then a date
// after the status date; resources planned and spent; sometimes no actual at all (still a plan).
function withActuals(r, net, W) {
  const n = net.acts.length;
  net.res = [
    { id: 901, name: 'Crew', type: 'man', cap: 5, price: r() < 0.2 ? null : 100 + Math.floor(r() * 500), from: '', to: '' },
    { id: 902, name: 'Rig', type: 'machine', cap: 2, price: r() < 0.3 ? null : Math.round(r() * 2000) / 4, from: '', to: '' },
    { id: 903, name: 'Budget', type: 'money', cap: null, from: '', to: '' }];
  net.weightBy = r() < 0.3 ? 'duration' : 'cost';
  net.etcBy = ['budget', 'cpi', 'cpispi'][Math.floor(r() * 3)];
  const noCost = r() < 0.12;
  net.acts.forEach(a => {
    a.asg = []; a.aAsg = [];
    if (noCost) return;
    if (r() < 0.6) a.asg.push({ r: 901, q: r() < 0.3 ? null : 1 + Math.floor(r() * 4) });
    if (r() < 0.25) a.asg.push({ r: 902, q: r() < 0.5 ? null : 0.5 });
    if (r() < 0.45) a.asg.push({ r: 903, q: r() < 0.08 ? null : Math.round(r() * 20000) });
  });
  const lastEf = Math.max(...W.rows.map(w => w.ef));
  const SD = P0 + Math.floor(r() * (lastEf - P0 + 12)) - 4;
  if (r() < 0.12) return SD;                                     // still a plan
  net.acts.forEach((a, i) => {
    const w = W.rows[i], k = r();
    if (r() < 0.1) return;
    if (a.D === 0) {
      if (w.es <= SD && k < 0.6) { if (r() < 0.7) a.af = w.es + Math.floor(r() * 3) - 1; if (r() < 0.4) a.pct = 100; if (a.af == null && a.pct == null) a.as = w.es; }
      return;
    }
    if (w.es <= SD) {
      const s = Math.min(SD, w.es + Math.floor(r() * 5) - 2);
      if (k < 0.45) {
        const f = Math.max(s, w.ef - 1 + Math.floor(r() * 7) - 3);
        if (f > SD && r() < 0.8) { a.as = s; a.pct = Math.round(r() * 90); return; }
        if (r() < 0.85) a.as = s;
        a.af = f;
        if (r() < 0.6) a.pct = 100; else if (r() < 0.3) a.pct = Math.round(r() * 99);
      } else if (k < 0.8) { if (r() < 0.9) a.as = s; a.pct = r() < 0.15 ? null : Math.round(r() * 990) / 10; if (a.as == null && a.pct == null) a.pct = 20; }
      else if (k < 0.88) a.pct = r() < 0.2 ? 100 : Math.round(r() * 99) + 1;
    } else if (k < 0.08) { a.as = SD - Math.floor(r() * 3); a.pct = 10; }                // started early
    else if (k < 0.1) { a.as = SD + 2; a.pct = 5; }                                    // an actual after the status date
    if (a.as != null || a.af != null || a.pct) {
      if (r() < 0.3) a.aAsg.push({ r: 901, q: 1 + Math.floor(r() * 5) });
      if (r() < 0.3) a.aAsg.push({ r: 903, q: Math.round(r() * 25000) });
      if (r() < 0.1) a.aAsg.push({ r: 902, q: null });
    }
  });
  return SD;
}
// The update, by the rules the engine's header gives, worked task by task as a recursion on predecessors.
function replayUpdate(net, K, p0, SD, W) {
  const n = net.acts.length, D = net.acts.map(a => a.D), P0W = K.idx(p0), ddW = K.idx(SD + 1);
  const st = net.acts.map(a => {
    const p = a.pct == null ? null : a.pct;
    if (a.D === 0) return a.as != null || a.af != null || (p != null && p > 0) ? 'done' : 'todo';
    return a.af != null || (p != null && p >= 100) ? 'done' : a.as != null || (p != null && p > 0) ? 'run' : 'todo';
  });
  const anyActual = net.acts.some(a => a.pct != null || a.as != null || a.af != null);
  const pushW = anyActual ? ddW : -Infinity;
  const preds = Array.from({ length: n }, () => []), succs = Array.from({ length: n }, () => []);
  net.links.forEach(L => { preds[L.b].push(L); succs[L.a].push(L); });
  const U = new Array(n), Sx = new Array(n), should = new Array(n), shouldEnd = new Array(n);
  const dates = (o, d) => { if (d === 0) { o.es = o.ef = K.bnd(o.esW, o.endSide); } else { o.es = K.bnd(o.esW, false); o.ef = K.bnd(o.efW, true); } o.D = d; return o; };
  function upd(b) {
    if (U[b]) return U[b];
    const a = net.acts[b], d = D[b];
    let best = P0W, end = false;
    preds[b].forEach(L => {
      const P = upd(L.a);
      const q = L.type === 'FS' ? P.efW + L.lag : L.type === 'SS' ? P.esW + L.lag : L.type === 'FF' ? P.efW + L.lag - d : P.esW + L.lag - d;
      const e = (L.type === 'FS' || L.type === 'FF') && (D[L.a] > 0 || P.endSide);
      if (q > best || (q === best && e && !end && q > P0W)) { best = q; end = e; }
    });
    should[b] = best; shouldEnd[b] = d === 0 && end;
    const s = { esW: best, endSide: d === 0 && end };
    if (st[b] === 'todo' && (s.esW < pushW || (s.esW === pushW && s.endSide))) { s.esW = pushW; s.endSide = false; }
    s.efW = s.esW + d;
    Sx[b] = dates(s, d);
    let u;
    if (st[b] === 'todo') u = dates({ esW: s.esW, efW: s.efW, endSide: s.endSide }, d);
    else if (st[b] === 'done') {
      const af = a.af != null ? a.af : d === 0 && a.as != null ? a.as : Math.min(shownFinish(s), SD);
      const as = a.as != null ? a.as : d === 0 ? af : Math.min(af, K.day(K.idx(af + 1) - d));
      u = { esW: K.idx(as), efW: Math.max(K.idx(as), K.idx(af + 1)), endSide: d === 0, D: d };
      if (d === 0) { u.esW = u.efW; u.es = u.ef = af + 1; } else { u.es = as; u.ef = af + 1; }
    } else {
      const as = a.as != null ? a.as : Math.min(shownStart(s), SD);
      const rem = Math.max(1, Math.round(d * (1 - (a.pct == null ? 0 : a.pct) / 100)));
      u = { esW: K.idx(as), endSide: false, D: d };
      u.efW = Math.max(ddW, u.esW) + rem;
      preds[b].forEach(L => { const P = upd(L.a); if (L.type === 'FF') u.efW = Math.max(u.efW, P.efW + L.lag); else if (L.type === 'SF') u.efW = Math.max(u.efW, P.esW + L.lag); });
      u.es = as; u.ef = K.bnd(u.efW, true);
    }
    u.dW = u.efW - u.esW;
    return (U[b] = u);
  }
  for (let b = 0; b < n; b++) upd(b);
  // Float left, from the forecast finish back: a done task has none; into a task under way only its finish binds.
  const fW = Math.max(...U.map(u => u.efW));
  const cap = b => { const dl = net.acts[b].deadline; if (dl == null) return Infinity; const c = K.idx(dl + 1); return D[b] === 0 && !U[b].endSide ? c - 1 : c; };
  const LF = U.map((u, b) => (st[b] === 'done' ? null : Math.min(fW, cap(b))));
  for (let it = 0; it < 4 * n + 4; it++) {
    let moved = false;
    for (const L of net.links) {
      if (st[L.a] === 'done' || st[L.b] === 'done') continue;
      if (st[L.b] === 'run' && (L.type === 'FS' || L.type === 'SS')) continue;
      const lsb = LF[L.b] - U[L.b].dW;
      const c = L.type === 'FS' ? lsb - L.lag : L.type === 'SS' ? lsb - L.lag + U[L.a].dW : L.type === 'FF' ? LF[L.b] - L.lag : LF[L.b] - L.lag + U[L.a].dW;
      if (c < LF[L.a]) { LF[L.a] = c; moved = true; }
    }
    if (!moved) break;
  }
  const finW = o => (o.D === 0 && !o.endSide ? o.efW : o.efW - 1);
  const rows = net.acts.map((a, b) => {
    const u = U[b], d = D[b];
    u.tf = st[b] === 'done' ? null : LF[b] - u.efW;
    u.critical = st[b] === 'done' ? false : u.tf <= 0;
    u.late = a.deadline != null ? Math.max(0, u.efW - cap(b)) : 0;
    const flags = [];
    if (a.as != null && a.as > SD) flags.push('future'); else if (a.af != null && a.af > SD) flags.push('future');
    if (st[b] !== 'todo' && u.esW > should[b]) flags.push('lateStart');
    if (st[b] === 'todo' && (d === 0 && shouldEnd[b] ? should[b] <= pushW : should[b] < pushW)) flags.push('notStarted');
    if (d > 0 && st[b] !== 'todo' && u.dW > d) flags.push('overrun');
    if (u.late > 0) flags.push('deadline');
    if (st[b] !== 'todo' && preds[b].some(L => (L.type === 'FS' && st[L.a] !== 'done') || (L.type === 'SS' && st[L.a] === 'todo'))) flags.push('seq');
    return { st: st[b], s: Sx[b], u, flags: flags.sort(), vari: finW(u) - finW(Object.assign({ D: d }, W.rows[b])) };
  });
  // Earned value: the plan's cost, its share planned by the status date, % complete, what was spent.
  const res = {};
  (net.res || []).forEach(x => { res[x.id] = x; });
  let tot = { bac: 0, pv: 0, ev: 0, ac: 0 }, cost = 0, dsum = 0;
  rows.forEach((x, b) => {
    const a = net.acts[b], d = D[b], w = W.rows[b];
    let bac = 0;
    (a.asg || []).forEach(g => { const R = res[g.r]; if (!R) return; bac += R.type === 'money' ? (g.q == null ? 0 : g.q) : R.price != null ? (g.q == null ? 1 : g.q) * d * R.price : 0; });
    x.pct = x.st === 'done' ? 100 : a.pct == null ? 0 : a.pct;
    x.bac = bac;
    x.pv = d > 0 ? bac * Math.max(0, Math.min(d, ddW - w.esW)) / d : ((w.endSide ? w.efW - 1 : w.efW) < ddW ? bac : 0);
    x.ev = bac * x.pct / 100;
    const ranW = x.st === 'todo' ? 0 : x.st === 'done' ? x.u.dW : Math.max(0, ddW - x.u.esW);
    const planned = new Map();
    (a.asg || []).forEach(g => { if (res[g.r] && !planned.has(g.r)) planned.set(g.r, g.q); });
    const given = new Map();
    (a.aAsg || []).forEach(g => { if (res[g.r] && !given.has(g.r)) given.set(g.r, g.q); });
    let ac = 0;
    new Set([...planned.keys(), ...given.keys()]).forEach(id => {
      const R = res[id], has = given.has(id), plan = planned.has(id) ? planned.get(id) : null;
      if (R.type === 'money') ac += has ? (given.get(id) == null ? 0 : given.get(id)) : x.st === 'todo' ? 0 : (plan || 0) * x.pct / 100;
      else if (R.price != null) ac += (has ? (given.get(id) == null ? 1 : given.get(id)) : (plan == null ? 1 : plan)) * ranW * R.price;
    });
    x.ac = ac;
    for (const f of Object.keys(tot)) tot[f] += x[f];
    cost += bac; dsum += d;
  });
  // The forecast: the work left over the whole project's index (budget 1, cpi EV/AC, cpispi EV/AC x EV/PV),
  // 1 while that index is not there yet; then the variances and indices, each task's and the project's.
  const ratio = (a, b) => (b > 1e-9 ? a / b : null), by0 = net.etcBy || 'cpi';
  const cpiT = ratio(tot.ev, tot.ac), spiT = ratio(tot.ev, tot.pv);
  let div = 1;
  if (by0 === 'cpi' && cpiT > 1e-9) div = cpiT;
  if (by0 === 'cpispi' && cpiT > 1e-9 && spiT > 1e-9) div = cpiT * spiT;
  const derive = x => { x.sv = x.ev - x.pv; x.cv = x.ev - x.ac; x.spi = ratio(x.ev, x.pv); x.cpi = ratio(x.ev, x.ac); x.vac = x.bac - x.eac; };
  tot.etc = 0; tot.eac = 0;
  rows.forEach(x => { x.etc = Math.max(0, x.bac - x.ev) / div; x.eac = x.ac + x.etc; derive(x); tot.etc += x.etc; tot.eac += x.eac; });
  derive(tot);
  tot.tcpi = tot.bac - tot.ac > 1e-9 ? Math.max(0, tot.bac - tot.ev) / (tot.bac - tot.ac) : null;
  const by = net.weightBy !== 'duration' && cost > 1e-9 ? 'cost' : 'days', all = by === 'cost' ? cost : dsum;
  let sw = 0, sp = 0, sa = 0;
  rows.forEach((x, b) => { const w = all > 0 ? (by === 'cost' ? x.bac : D[b]) / all : 0; sw += w; sp += w * x.pct; sa += x.pct; });
  return { rows, tot, anyActual, by, pct: sw > 1e-12 ? sp / sw : sa / rows.length, forecast: Math.max(...U.map(u => u.ef)) };
}
const near = (a, b, tol = 1e-6) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)));
const showDay = v => (typeof v === 'number' && v > 1000 ? iso(v) : v);
if (run('H')) {
  console.log('\n── H. Actuals: the schedule as it stands, flags and earned value, against a replay ──');
  let nets = 0, acts = 0, plans = 0, flagged = 0;
  const sched = [], flags = [], evm = [], tops = [], counts = { todo: 0, run: 0, done: 0 };
  for (let seed = 1; seed <= 500; seed++) {
    const r = rng(50000 + seed), net = randomNet(r), cal = randomCal(r), p0 = P0 + Math.floor(r() * 5) - 1, K = myCal(cal);
    const W = replayPlan(net, K, p0), SD = withActuals(r, net, W);
    const S = PS.schedule(netProject(net, cal, p0, SD)), H = replayUpdate(net, K, p0, SD, W);
    nets++; acts += net.acts.length; if (!H.anyActual) plans++;
    if (S.anyActual !== H.anyActual) tops.push(`seed ${50000 + seed}: anyActual ${S.anyActual}`);
    if (S.upd.finish !== H.forecast) tops.push(`seed ${50000 + seed}: forecast finish ${iso(S.upd.finish - 1)} vs ${iso(H.forecast - 1)}`);
    if (S.weightBy !== H.by || !near(S.pct, H.pct, 1e-9)) tops.push(`seed ${50000 + seed}: weight ${S.weightBy} ${S.pct} vs ${H.by} ${H.pct}`);
    for (const f of Object.keys(H.tot)) if (!(S.evm[f] == null && H.tot[f] == null) && !near(S.evm[f], H.tot[f])) { tops.push(`seed ${50000 + seed}: project ${f} ${S.evm[f]} vs ${H.tot[f]}`); break; }
    H.rows.forEach((h, i) => {
      const x = S.rows[i], tag = `seed ${50000 + seed} T${i + 1} (${h.st})`;
      counts[h.st]++;
      if (h.flags.length) flagged++;
      const got = { st: x.st, sEs: x.s.es, sEf: x.s.ef, uEs: x.u.es, uEf: x.u.ef, tf: x.u.tf, crit: x.u.critical, late: x.u.late, vari: x.vari };
      const want = { st: h.st, sEs: h.s.es, sEf: h.s.ef, uEs: h.u.es, uEf: h.u.ef, tf: h.u.tf, crit: h.u.critical, late: h.u.late, vari: h.vari };
      for (const f of Object.keys(want)) if (got[f] !== want[f]) { sched.push(`${tag} ${f}: ${showDay(got[f])} vs ${showDay(want[f])}`); break; }
      const fk = x.flags.map(q => q.k).sort().join(',');
      if (fk !== h.flags.join(',')) flags.push(`${tag}: ${fk || 'none'} vs ${h.flags.join(',') || 'none'}`);
      if (x.problem !== h.flags.length > 0) flags.push(`${tag}: problem ${x.problem}`);
      for (const f of ['bac', 'pv', 'ev', 'ac', 'etc', 'eac', 'sv', 'cv', 'spi', 'cpi', 'vac']) if (!(x[f] == null && h[f] == null) && !near(x[f], h[f])) { evm.push(`${tag} ${f}: ${x[f]} vs ${h[f]}`); break; }
    });
  }
  check('H1 every task\'s Scheduled start and finish, its dates as they stand, float left, days late and finish variance match the replay', !sched.length,
    sched.length ? sched.slice(0, 4).join(' | ') : `${nets} projects, ${acts} tasks: ${counts.done} done, ${counts.run} under way, ${counts.todo} not started; ${plans} with no actual yet`);
  check('H2 a task is flagged exactly when it started late, should have started, overran, misses its deadline, ran out of sequence or has an actual after the status date', !flags.length,
    flags.length ? flags.slice(0, 4).join(' | ') : `${flagged} tasks flagged`);
  check('H3 BAC, PV, EV, AC, ETC and EAC match on every task', !evm.length, evm.slice(0, 4).join(' | '));
  check('H4 the project\'s totals, % complete, weighting and forecast finish match', !tops.length, tops.slice(0, 4).join(' | '));
}

/* ══ B. The arrow diagram ════════════════════════════════════════════════ */
if (run('B')) {
  console.log('\n── B. Arrow diagram (activity on arrow) ──');
  let bad = [], times = [], pairs = [], nets = 0, dummies = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const r = rng(1000 + seed), net = randomNet(r, { fsOnly: true, noDeadline: true, noMs: true }), cal = randomCal(r);
    const S = PS.schedule(netProject(net, cal, P0), { today: P0 });
    const A = PS.aoa(S);
    nets++;
    dummies += A.arrows.filter(a => a.kind === 'dummy').length;
    const n = net.acts.length;
    const pre = Array.from({ length: n }, () => new Array(n).fill(false));
    net.links.forEach(L => { pre[L.a][L.b] = true; });
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) if (pre[i][k]) for (let j = 0; j < n; j++) if (pre[k][j]) pre[i][j] = true;
    const out = {};
    A.arrows.forEach(a => { (out[a.from] = out[a.from] || []).push(a.to); });
    const reach = from => { const seen = new Set([from]), stk = [from]; while (stk.length) { const v = stk.pop(); (out[v] || []).forEach(w => { if (!seen.has(w)) { seen.add(w); stk.push(w); } }); } return seen; };
    const act = {};
    A.arrows.forEach(a => { if (a.kind === 'act') act[a.row] = a; });
    for (let i = 0; i < n && bad.length < 5; i++) {
      const rc = reach(act[i].to);
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (rc.has(act[j].from) !== pre[i][j]) { bad.push(`seed ${1000 + seed}: T${i + 1}→T${j + 1} ${pre[i][j] ? 'in the table but not drawn' : 'drawn but not in the table'}`); break; }
      }
    }
    A.arrows.forEach(a => {
      if (a.kind !== 'act') return;
      const x = S.rows[a.row], F0 = A.byKey[a.from], T0 = A.byKey[a.to];
      // Event times count working days from the first task's start.
      if (F0.eet !== x.esW - S.startW) times.push(`seed ${1000 + seed} T${a.row + 1}: tail ${F0.eet} vs ES ${x.esW - S.startW}`);
      if (T0.eet < x.efW - S.startW) times.push(`seed ${1000 + seed} T${a.row + 1}: head ${T0.eet} before EF ${x.efW - S.startW}`);
      if (F0.let > x.lsW - S.startW) times.push(`seed ${1000 + seed} T${a.row + 1}: tail latest ${F0.let} after LS ${x.lsW - S.startW}`);
    });
    const seenPair = {};
    A.arrows.forEach(a => { if (a.kind !== 'act') return; const k = a.from + '>' + a.to; if (seenPair[k]) pairs.push(`seed ${1000 + seed}`); seenPair[k] = 1; });
  }
  check('B1 an activity follows another in the diagram exactly when it does in the table', bad.length === 0, bad.length ? bad.slice(0, 3).join(' | ') : `${nets} networks, ${dummies} dummies`);
  check('B2 each event\'s earliest time is the earliest start of the work leaving it, and no later than its latest start', times.length === 0, times.slice(0, 3).join(' | '));
  check('B3 no two activities join the same pair of events', pairs.length === 0, pairs.slice(0, 3).join(' | '));
}

/* ══ C. Fixed cases ══════════════════════════════════════════════════════ */
const CAL = { mode: 'calendar', weekend: [6, 0], hol: [], lieu: false };
const BIZ = (o = {}) => Object.assign({ mode: 'business', weekend: [6, 0], hol: [], lieu: false }, o);
const proj = (rows, links, o = {}) => ({
  v: 3, name: 't', start: o.start || '2027-01-04', status: o.status || '', cal: o.cal || CAL, weightBy: o.weightBy || 'cost', etcBy: o.etcBy || 'cpi',
  rows: rows.map((r, i) => Object.assign({ id: i + 1, lvl: 0, name: 'T' + (i + 1), dur: null, ms: false, deadline: '', asg: [], aAsg: [], pct: null, aStart: '', aFinish: '', col: false }, r)),
  links: (links || []).map(L => ({ from: L[0], to: L[1], type: L[2] || 'FS', lag: L[3] || 0 })), res: o.res || [], nextId: 100,
});
const sched = (p, today) => PS.schedule(p, { today: today != null ? today : PS.parseDate('2027-01-04') });
const fin = x => iso(PS.finishShown(x)), sta = x => iso(PS.startShown(x));
if (run('C')) {
  console.log('\n── C. Fixed cases ──');
  {
    const p = Q.build('textbook'), S = PS.schedule(p), A = PS.aoa(S);
    const crit = S.acts.filter(k => S.rows[k].critical).map(k => S.rows[k].name).join('');
    const tf = S.acts.map(k => S.rows[k].name + S.rows[k].tf).join(' ');
    check('C1 A to G: 15 days, critical path A D F G, the textbook floats', S.spanW === 15 && crit === 'ADFG' && tf === 'A0 B1 C1 D0 E1 F0 G0', `${S.spanW} days, ${crit}, ${tf}`);
    check('C2 A to G as an arrow diagram: 7 events, 2 dummies', A.nodes.length === 7 && A.arrows.filter(a => a.kind === 'dummy').length === 2,
      `${A.nodes.length} events, ${A.arrows.filter(a => a.kind === 'dummy').length} dummies`);
  }
  {
    // A 5 days, then B 4 days with a deadline of 10 Jan, then C 3 days: B misses it by 2.
    const S = sched(proj([{ dur: 5 }, { dur: 4, deadline: '2027-01-10' }, { dur: 3 }], [[1, 2], [2, 3]]));
    const [a, b, c] = S.rows;
    check('C3 a missed deadline: 2 days late, float -2 back along its chain, none after it', b.late === 2 && b.tf === -2 && a.tf === -2 && c.tf === 0 && fin(b) === '2027-01-12' && S.counts.late === 1,
      `late ${b.late}, float A ${a.tf} B ${b.tf} C ${c.tf}, B finishes ${fin(b)}`);
  }
  {
    const S = sched(proj([{ dur: 5 }, { dur: 6 }, { dur: 2 }], [[2, 3]], { cal: BIZ() }));
    check('C4 in business days, 5 days from Monday 4 Jan end Friday 8 Jan; 6 end Monday 11 Jan; the next task starts Tuesday 12 Jan',
      fin(S.rows[0]) === '2027-01-08' && fin(S.rows[1]) === '2027-01-11' && sta(S.rows[2]) === '2027-01-12', [fin(S.rows[0]), fin(S.rows[1]), sta(S.rows[2])].join(', '));
  }
  {
    const S = sched(proj([{ dur: 3 }, { dur: 2 }, { dur: 2 }, { dur: 4 }, { dur: 10 }, { dur: 2 }], [[1, 2], [1, 3, 'FS', 7], [1, 4, 'SS', 1], [1, 5, 'FF', 0], [4, 6, 'FS', -2]]));
    const d = i => iso(S.rows[i].es);
    check('C5 FS starts the day after; FS+7 a week later; SS+1 a day after the start', d(1) === '2027-01-07' && d(2) === '2027-01-14' && d(3) === '2027-01-05', [d(1), d(2), d(3)].join(', '));
    check('C6 a finish-to-finish link never pulls a task ahead of the project start', d(4) === '2027-01-04' && fin(S.rows[4]) === '2027-01-13', d(4));
    check('C7 a lead (FS-2) starts before the predecessor finishes', d(5) === '2027-01-07', d(5) + ', predecessor finishes ' + fin(S.rows[3]));
  }
  {
    const S = sched(proj([{ dur: 5 }, { dur: 0, ms: true }], [[1, 2]]));
    check('C8 a milestone after a 5-day task falls on its last day, start and finish shown alike',
      fin(S.rows[1]) === '2027-01-08' && PS.startShown(S.rows[1]) === PS.finishShown(S.rows[1]), fin(S.rows[1]));
  }
  {
    // A milestone after a milestone keeps its day; after a task it is that task's last day; nothing reads before the start.
    const S = sched(proj([{ dur: 0, ms: true }, { dur: 0, ms: true }, { dur: 3 }, { dur: 0, ms: true }, { dur: 0, ms: true }, { dur: 1 }, { dur: 0, ms: true }],
      [[1, 2], [2, 3], [3, 4], [4, 5, 'FS', 2], [6, 7, 'FS', -1]], { cal: BIZ() }));
    const d = S.rows.map(fin);
    check('C8b a milestone after a start milestone is on the start day too; one after a task on its last day; one 2 days after that, 2 working days on; a lead never puts one before the start',
      d[0] === '2027-01-04' && d[1] === '2027-01-04' && d[2] === '2027-01-06' && d[3] === '2027-01-06' && d[4] === '2027-01-08' && d[6] === '2027-01-04', d.join(', '));
  }
  {
    const S = sched(proj([{ dur: 4 }, { name: 'Phase' }, { lvl: 1, dur: 3 }, { lvl: 1, dur: 6 }], [[1, 2]]));
    const ph = S.rows[1];
    check('C9 a phase spans its tasks, and an FS link into it holds both back', ph.isParent && iso(S.rows[2].es) === '2027-01-08' && iso(S.rows[3].es) === '2027-01-08' && ph.es === S.rows[2].es && ph.ef === S.rows[3].ef,
      `${iso(ph.es)} to ${iso(ph.ef - 1)}`);
  }
  {
    const p = proj([{ dur: 1 }, { dur: 1 }, { dur: 1 }], [[1, 2], [2, 3]]);
    const loop = PS.loopWith(p, [{ from: 3, to: 1, type: 'FS', lag: 0 }]);
    check('C10 a link that closes a loop is found, with the loop named', Array.isArray(loop) && loop.join(' ') === '1 2 3 1', loop && loop.join(' → '));
    let r = null, err = '';
    try { r = F.fromTables([['WBS', 'Task name', 'Duration (days)', 'Predecessors'], ['1', 'A', 2, '3'], ['2', 'B', 2, '1'], ['3', 'C', 2, '2']], null, { fileName: 'loop.xlsx' }); } catch (e) { err = e.message; }
    const said = r ? r.report.errors.filter(m => /circle/i.test(m)) : [];
    check('C11 a loop read from a file is cut where it closes, and said so', !!r && r.project.links.length === 2 && sched(r.project).links.length === 2 && said.length === 1, err || said[0] || 'no message');
  }
  {
    const S = PS.schedule(Q.build('event'));
    const org = S.res.find(x => x.name === 'Organisers'), bud = S.res.find(x => x.name === 'Budget');
    check('C12 resources: Organisers over capacity on 5 days, the budget over by 1,000', org && bud && org.overDays === 5 && org.peak === 3 && bud.total === 36000 && S.counts.conflicts === 2,
      org && bud ? `${org.overDays} days, peak ${org.peak}; budget spent ${bud.total} of 35000; ${S.counts.conflicts} conflicts` : 'resources missing');
  }
  {
    const S = sched(proj([{ dur: 10 }, { dur: 4, deadline: '2027-01-15' }, { dur: 2, deadline: '2027-03-01' }], [[1, 2], [1, 3]]));
    const [, b, c] = S.rows;
    // C ends 15 Jan; the project ends 17 Jan, before C's deadline: its float runs to the project's end, not the deadline.
    check('C13 a Deadline never moves the task: 2 days late, float -2; one after the project ends adds no float', fin(b) === '2027-01-17' && b.late === 2 && b.tf === -2 && c.late === 0 && c.tf === 2,
      `late ${b.late}, float ${b.tf}; later deadline: float ${c.tf}`);
  }
  {
    // Australia Day, Tuesday 26 Jan 2027: 5 days from Monday 25 Jan end Monday 1 Feb.
    const S = sched(proj([{ dur: 5 }], [], { start: '2027-01-25', cal: BIZ({ hol: [{ date: '2027-01-26', name: 'Australia Day' }] }) }));
    check('C14 a holiday is skipped: 5 working days from Monday 25 Jan, Tuesday 26 off, end Monday 1 Feb', fin(S.rows[0]) === '2027-02-01', fin(S.rows[0]));
  }
  {
    // Christmas 2027 is a Saturday, Boxing Day a Sunday: in lieu, Monday 27 and Tuesday 28 are off.
    const xmas = [{ date: '2027-12-25', name: 'Christmas Day' }, { date: '2027-12-26', name: 'Boxing Day' }];
    const on = sched(proj([{ dur: 5 }], [], { start: '2027-12-23', cal: BIZ({ hol: xmas, lieu: true }) }));
    const off = sched(proj([{ dur: 5 }], [], { start: '2027-12-23', cal: BIZ({ hol: xmas, lieu: false }) }));
    const C = PS.calendar(BIZ({ hol: xmas, lieu: true }));
    check('C15 in lieu: Christmas on Saturday and Boxing Day on Sunday give Monday 27 and Tuesday 28 Dec off; 5 days from Thursday 23 end Friday 31, or Wednesday 29 without',
      fin(on.rows[0]) === '2027-12-31' && fin(off.rows[0]) === '2027-12-29' && C.lieu.map(l => iso(l.day)).join(',') === '2027-12-27,2027-12-28' && /in lieu/.test(C.off(PS.parseDate('2027-12-27'))),
      `${fin(on.rows[0])} with, ${fin(off.rows[0])} without; ${C.lieu.map(l => iso(l.day)).join(', ')}`);
  }
  {
    const fs = sched(proj([{ dur: 5 }], [], { start: '2027-01-03', cal: BIZ({ weekend: [5, 6] }) }));
    const three = sched(proj([{ dur: 5 }], [], { cal: BIZ({ weekend: [5, 6, 0] }) }));
    const sun = sched(proj([{ dur: 7 }], [], { cal: BIZ({ weekend: [0] }) }));
    check('C16 a Friday and Saturday weekend: 5 days from Sunday 3 Jan end Thursday 7; Friday to Sunday off: 5 from Monday 4 end Monday 11; Sunday only: 7 end Monday 11',
      fin(fs.rows[0]) === '2027-01-07' && fin(three.rows[0]) === '2027-01-11' && fin(sun.rows[0]) === '2027-01-11', [fin(fs.rows[0]), fin(three.rows[0]), fin(sun.rows[0])].join(', '));
  }
  {
    // Deadline Saturday 9 Jan: 5 days from Monday end Friday 8, met; 6 days end Monday 11, one working day late.
    const S = sched(proj([{ dur: 5, deadline: '2027-01-09' }, { dur: 6, deadline: '2027-01-09' }], [], { cal: BIZ() }));
    check('C17 a deadline on a weekend counts working days: Friday meets it, the Monday after is 1 day late', S.rows[0].late === 0 && S.rows[1].late === 1 && S.rows[1].tf === -1,
      `late ${S.rows[0].late} and ${S.rows[1].late}, float ${S.rows[1].tf}`);
  }
  {
    // Started 1 Feb, status 15 Feb, nothing reported: still the plan. One % complete: what has not started moves past the status date.
    // A and B both start 1 Feb; the status date is 15 Feb.
    const o = { start: '2027-02-01', status: '2027-02-15' };
    const plan = sched(proj([{ dur: 5 }, { dur: 5 }, { dur: 3 }], [[1, 3]], o));
    const one = sched(proj([{ dur: 5, pct: 50, aStart: '2027-02-01' }, { dur: 5 }, { dur: 3 }], [[1, 3]], o));
    const same = plan.rows.every(x => x.s.es === x.es && x.u.ef === x.ef && !x.flags.length);
    const [a, b, c] = one.rows;
    // With 50% of A: its 3 days left (2.5 rounded) run 16 to 18 Feb; B moves to 16 Feb, flagged; C follows A on 19 Feb, not flagged.
    check('C18 before the first actual the project is a plan: nothing moved past the status date, nothing flagged; with one, a task not started moves after it and is flagged',
      !plan.anyActual && same && one.anyActual && iso(a.u.ef - 1) === '2027-02-18' && iso(b.u.es) === '2027-02-16' && b.flags.some(f => f.k === 'notStarted') && iso(c.u.es) === '2027-02-19' && !c.flags.length,
      `plan: ${same ? 'as planned' : 'moved'}; with 50% on A: A to ${iso(a.u.ef - 1)}, B from ${iso(b.u.es)} (${b.flags.map(f => f.k).join(',')}), C from ${iso(c.u.es)}`);
    const late = sched(proj([{ dur: 5, pct: 100, aStart: '2027-02-01', aFinish: '2027-02-05' }, { dur: 5 }], [[1, 2]], { start: '2027-02-01', status: '2027-02-15' }));
    check('C19 a task that should have started by the status date and has not is flagged, and starts the day after it',
      late.rows[1].flags.some(f => f.k === 'notStarted') && iso(late.rows[1].u.es) === '2027-02-16' && late.rows[1].vari === 10,
      `${late.rows[1].flags.map(f => f.msg).join('; ')}, now ${iso(late.rows[1].u.es)}, ${late.rows[1].vari} days later`);
  }
  {
    // 10 days at 40% on Wednesday 13 Jan: 6 days left from Thursday 14 Jan end Tuesday 19. Beside it, 15 days at 50%: 8 left (7.5
    // rounded), to Thursday 21; an FF link from it holds the first one's finish there too.
    const S = sched(proj([{ dur: 10, pct: 40, aStart: '2027-01-04' }, { dur: 15, pct: 50, aStart: '2027-01-04' }], [], { status: '2027-01-13' }));
    const S2 = sched(proj([{ dur: 10, pct: 40, aStart: '2027-01-04' }, { dur: 15, pct: 50, aStart: '2027-01-04' }], [[2, 1, 'FF', 0]], { status: '2027-01-13' }));
    check('C20 a task under way runs its days left after the status date; an FF link can still hold its finish', iso(S.rows[0].u.ef - 1) === '2027-01-19' && S.rows[0].u.rem === 6 && iso(S2.rows[1].u.ef - 1) === '2027-01-21' && iso(S2.rows[0].u.ef - 1) === '2027-01-21',
      `${iso(S.rows[0].u.ef - 1)} (${S.rows[0].u.rem} left); with FF ${iso(S2.rows[0].u.ef - 1)}`);
  }
  {
    // Actual resources: Money left blank is spent in step with % complete; Crew left blank at its planned rate for the days run; one given is used as given.
    const res = [{ id: 50, name: 'Crew', type: 'man', cap: 5, price: 100 }, { id: 51, name: 'Budget', type: 'money', cap: null }];
    const S = sched(proj([
      { dur: 10, pct: 40, aStart: '2027-01-04', asg: [{ r: 50, q: 2 }, { r: 51, q: 5000 }] },
      { dur: 10, pct: 40, aStart: '2027-01-04', asg: [{ r: 50, q: 2 }, { r: 51, q: 5000 }], aAsg: [{ r: 50, q: 3 }, { r: 51, q: 1234 }] },
      { dur: 4, pct: 100, aStart: '2027-01-04', aFinish: '2027-01-09', asg: [{ r: 50, q: 1 }] },
    ], [], { status: '2027-01-08', res, etcBy: 'budget' }));
    const [a, b, c] = S.rows;
    // a: BAC 2*10*100 + 5000 = 7000; EV 2800; AC 2*5*100 + 2000 = 3000. b: AC 3*5*100 + 1234 = 2734. c: ran 6 days at 1 a day: AC 600.
    check('C21 actual cost: a blank Money resource in step with % complete, a blank Crew at its planned rate for the days run, given figures as given',
      a.bac === 7000 && a.ev === 2800 && a.ac === 3000 && a.eac === 7200 && b.ac === 2734 && c.ac === 600 && c.ev === 400 && c.etc === 0,
      `A ${a.bac}/${a.ev}/${a.ac}/${a.eac}, B AC ${b.ac}, C AC ${c.ac}`);
  }
  {
    // The office refurbishment of the S-curve docs: worked by hand in agent-notes.
    const p = proj([
      { name: 'Strip-out' }, { lvl: 1, name: 'Demolition', dur: 10, asg: [{ r: 90, q: 20000 }], aStart: '2027-03-01', aFinish: '2027-03-12', pct: 100, aAsg: [{ r: 90, q: 23500 }] },
      { name: 'Fit-out' }, { lvl: 1, name: 'Electrical', dur: 15, asg: [{ r: 90, q: 50000 }], aStart: '2027-03-15', pct: 50 },
      { lvl: 1, name: 'Joinery', dur: 20, asg: [{ r: 90, q: 90000 }] }, { lvl: 1, name: 'Painting', dur: 10, asg: [{ r: 90, q: 40000 }] }, { lvl: 1, name: 'Handover', dur: 0, ms: true },
    ], [[2, 4], [4, 5], [5, 6], [6, 7]], { start: '2027-03-01', status: '2027-03-26', cal: BIZ(), res: [{ id: 90, name: 'Budget', type: 'money', cap: 200000 }] });
    const S = sched(p), E = S.evm, r2 = v => Math.round(v * 100) / 100;
    // CPI 45,000 / 48,500; the $155,000 left over it is $167,055.56; SPI 45,000 / 53,333.33 = 0.84375.
    check('C22 the office refurbishment: PV 53,333.33, EV 45,000, AC 48,500, SV −8,333.33, CV −3,500, CPI 0.93, ETC 167,055.56, EAC 215,555.56, VAC −15,555.56, TCPI 1.02, planned 14 May, forecast 19 May',
      r2(E.pv) === 53333.33 && E.ev === 45000 && E.ac === 48500 && r2(E.sv) === -8333.33 && E.cv === -3500 && r2(E.cpi) === 0.93 && r2(E.spi) === 0.84 && r2(E.etc) === 167055.56 && r2(E.eac) === 215555.56 &&
      r2(E.vac) === -15555.56 && r2(E.tcpi) === 1.02 && iso(S.finish - 1) === '2027-05-14' && iso(S.upd.finish - 1) === '2027-05-19' && S.counts.flagged === 1,
      `PV ${r2(E.pv)}, EV ${E.ev}, AC ${E.ac}, SV ${r2(E.sv)}, CV ${E.cv}, CPI ${r2(E.cpi)}, ETC ${r2(E.etc)}, EAC ${r2(E.eac)}, VAC ${r2(E.vac)}, TCPI ${r2(E.tcpi)}, ${iso(S.finish - 1)} → ${iso(S.upd.finish - 1)}, ${S.counts.flagged} flagged`);
    const B = sched(Object.assign(p, { etcBy: 'budget' })).evm, X = sched(Object.assign(p, { etcBy: 'cpispi' })).evm;
    check('C22b the same project at the budget rate (ETC 155,000, EAC 203,500) and at CPI × SPI (ETC 197,991.77, EAC 246,491.77)',
      B.etc === 155000 && B.eac === 203500 && r2(X.etc) === 197991.77 && r2(X.eac) === 246491.77, `budget ${B.etc} / ${B.eac}, CPI × SPI ${r2(X.etc)} / ${r2(X.eac)}`);
  }
  {
    // The weighting: by Cost, or by Duration when asked (or when nothing costs anything).
    const res = [{ id: 60, name: 'Budget', type: 'money', cap: null }];
    const rows = [{ dur: 10, pct: 50, aStart: '2027-01-04', asg: [{ r: 60, q: 1000 }] }, { dur: 30, asg: [{ r: 60, q: 3000 }] }];
    const byCost = sched(proj(rows, [], { status: '2027-01-08', res })), byDays = sched(proj(rows, [], { status: '2027-01-08', res, weightBy: 'duration' }));
    check('C23 % complete weighted by Cost (12.5%) or by Duration (12.5% of 40 days... 10 of 40: 12.5%) agree here, and differ when costs and days part',
      near(byCost.pct, 12.5) && near(byDays.pct, 12.5) && byDays.weightBy === 'days', `${byCost.pct}% by cost, ${byDays.pct}% by duration`);
    const rows2 = [{ dur: 10, pct: 50, aStart: '2027-01-04', asg: [{ r: 60, q: 3000 }] }, { dur: 30, asg: [{ r: 60, q: 1000 }] }];
    const c2 = sched(proj(rows2, [], { status: '2027-01-08', res })), d2 = sched(proj(rows2, [], { status: '2027-01-08', res, weightBy: 'duration' }));
    check('C24 weighted by Cost a costly task counts for more (37.5%), by Duration a long one (12.5%)', near(c2.pct, 37.5) && near(d2.pct, 12.5), `${c2.pct}% by cost, ${d2.pct}% by duration`);
  }
  {
    // The holiday Quick Starts: real dates in 2027, one a day, named, in order; each region's own count.
    const bad = [];
    HOL.LIST.forEach(L => {
      const ds = L.days.map(d => d[0]);
      if (ds.some(d => PS.parseDate(d) == null || !/^2027-/.test(d))) bad.push(L.key + ': a date outside 2027');
      if (new Set(ds).size !== ds.length) bad.push(L.key + ': a day twice');
      if (ds.some((d, i) => i && d < ds[i - 1])) bad.push(L.key + ': out of order');
      if (L.days.some(d => !String(d[1] || '').trim())) bad.push(L.key + ': a holiday without a name');
      if (L.days.length < 10 || L.days.length > 30) bad.push(`${L.key}: ${L.days.length} days`);
    });
    check('C25 the six holiday Quick Starts hold real 2027 dates, each once, named and in order', !bad.length && HOL.LIST.length === 6, bad.slice(0, 4).join(' | ') || HOL.LIST.map(L => L.key + ' ' + L.days.length).join(', '));
  }
  {
    // A status date that is not a date, and actual dates after it.
    const S = sched(proj([{ dur: 5, aStart: '2027-01-20', pct: 10 }], [], { status: '2027-01-08' }));
    check('C26 an actual after the status date is refused as an error on its cell and flagged', S.problems.some(q => q.col === 'aStart' && q.kind === 'future' && q.level === 'error') && S.rows[0].flags.some(f => f.k === 'future'),
      S.problems.map(q => q.msg).join(' | '));
  }
  {
    // Progress settled as a scheduling app does: a finish makes it 100%, 100% fills the finish from the schedule (never after the status date).
    const x = { es: PS.parseDate('2027-01-04'), ef: PS.parseDate('2027-01-09'), D: 5 }, sd = PS.parseDate('2027-01-20');
    const r1 = { aFinish: '2027-01-08' }; PS.agreeProgress(r1, x, 'aFinish', sd);
    const r2 = { pct: 100 }; PS.agreeProgress(r2, x, 'pct', sd);
    const r3 = { pct: 100 }; PS.agreeProgress(r3, x, 'pct', PS.parseDate('2027-01-06'));
    const r4 = { aStart: '2027-01-05', aFinish: '2027-01-08', pct: 100 }; PS.agreeProgress(r4, x, 'pct', sd); r4.pct = 60; PS.agreeProgress(r4, x, 'pct', sd);
    check('C27 an Actual finish makes a task 100% with its start; 100% fills both from the schedule, never after the status date; under 100% clears the finish',
      r1.pct === 100 && r1.aStart === '2027-01-04' && r2.aFinish === '2027-01-08' && r2.aStart === '2027-01-04' && r3.aFinish === '2027-01-06' && !r4.aFinish && r4.aStart === '2027-01-05',
      JSON.stringify([r1, r2, r3, r4]));
  }
}

/* ══ F. Diagram layouts ══════════════════════════════════════════════════ */
if (run('F')) {
  console.log('\n── F. Diagram layouts: Compact, dragged nodes, saved layouts ──');
  const FITS = { '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '21:9': 21 / 9 };
  const r = rng(707);
  let n = 0;
  const overlaps = [], through = [], trips = [], drops = [], lost = [], off = [], nearQS = [], plain = [];
  let nPlain = 0;
  function layouts(P, tag, qs) {
    const S = PS.schedule(P);
    if (!S.acts.length) return;
    for (const kind of ['arrow', 'node']) {
      const A = kind === 'arrow' ? PS.aoa(S) : PS.aon(S);
      // As drawn before any layout is kept: the diagram's own columns, at every scale.
      for (const gran of kind === 'arrow' ? ['day', 'week', 'month'] : ['day']) {
        const geo = AR.geo(kind, A, gran), L0 = globalThis.PSDraw.aoaLayout(A, S, { colW: geo.colW, gapY: geo.gapY, padX: geo.padX, padY: geo.padY });
        nPlain++;
        const ov = AR.overlaps(L0, geo);
        if (ov.length) plain.push(`${tag} ${kind} ${gran}: ${ov[0]}`);
      }
      for (const gran of kind === 'arrow' ? ['day', 'month'] : ['day']) {
        const geo = AR.geo(kind, A, gran), K = AR.keys(kind, A, S);
        for (const fit in FITS) {
          n++;
          const L = AR.compact(A, S, kind, FITS[fit], geo), where = `${tag} ${kind} ${gran} ${fit}`;
          const ov = AR.overlaps(L, geo), cr = AR.crossings(L, A, geo);
          if (ov.length) overlaps.push(where + ': ' + ov[0]);
          if (cr.length) through.push(where + ': ' + cr[0]);
          if (qs) nearQS.push(Math.abs(Math.log(AR.shape(L, geo) / FITS[fit])));
          const lay = AR.record(L, K), L2 = AR.build(A, S, kind, JSON.parse(JSON.stringify(lay)), geo);
          if (!Object.keys(L.V).every(k => Math.abs(L.V[k].x - L2.V[k].x) < 1 && Math.abs(L.V[k].y - L2.V[k].y) < 1) ||
              !L2.chains.every((c, i) => c.length === L.chains[i].length)) trips.push(where);
          const lay2 = JSON.parse(JSON.stringify(lay)), keys = Object.keys(lay2.n);
          for (let d = 0; d < 6; d++) {
            const key = keys[Math.floor(r() * keys.length)];
            const others = keys.filter(k => k !== key).map(k => ({ key: k, x: lay2.n[k][0], y: lay2.n[k][1] }));
            lay2.n[key] = AR.freeSpot(geo, others, lay2.n[key][0] + (r() - 0.5) * 1200, lay2.n[key][1] + (r() - 0.5) * 800);
            AR.tidy(lay2, geo);
          }
          const L3 = AR.build(A, S, kind, lay2, geo);
          if (AR.overlaps(L3, geo).length) drops.push(where + ': ' + AR.overlaps(L3, geo)[0]);
          if (Object.keys(L3.V).some(k => L3.V[k].x - geo.padX < AR.M - 0.5 || L3.V[k].y - geo.padY < AR.M - 0.5)) off.push(where);
          const lay4 = { n: {}, w: lay.w };
          keys.forEach((k, i) => { if (i % 2) lay4.n[k] = lay.n[k]; });
          const L4 = AR.build(A, S, kind, lay4, geo);
          if (AR.overlaps(L4, geo).length || Object.keys(L4.V).length !== A.nodes.length) lost.push(where);
        }
      }
    }
  }
  for (const k of Q.keys) layouts(Q.build(k), k, true);
  for (let i = 0; i < 80; i++) layouts(randomProject(r), 'random ' + i, false);
  nearQS.sort((a, b) => a - b);
  const q3 = nearQS[Math.floor(nearQS.length * 0.75)];
  check(`F0 as first drawn, at day, week or month scale, no event or box sits on another (${nPlain} diagrams)`, !plain.length, plain.slice(0, 3).join('; '));
  check(`F1 Compact never puts a node on another (${n} layouts)`, !overlaps.length, overlaps.slice(0, 3).join('; '));
  check('F2 no lane or straight run of an arrow passes through a node it does not join', !through.length, through.slice(0, 3).join('; '));
  check('F3 on the Quick Starts, Compact lands within 25% of the shape asked for, in 3 of 4 cases', q3 < Math.log(1.25), 'worst three-quarters within ' + Math.round((Math.exp(q3) - 1) * 100) + '%');
  check('F4 a layout written into the project draws back exactly as it was made', !trips.length, trips.slice(0, 3).join('; '));
  check('F5 nodes dropped anywhere land on free spots, none on another', !drops.length, drops.slice(0, 3).join('; '));
  check('F6 after a drop the drawing sits against its top left margin', !off.length, off.slice(0, 3).join('; '));
  check('F7 nodes missing from a saved layout are placed, clear of the rest', !lost.length, lost.slice(0, 3).join('; '));
}

/* ══ D. The Excel workbook, recalculated by a real spreadsheet ═══════════ */
// Every calculated cell is a formula with the engine's answer stored beside it. LibreOffice opens each
// file with those answers blanked, recalculates, and must reach them again. Then inputs are changed as a
// reader would in Excel (the formulas left as written) and the recalculated file must hold what the
// engine writes for the changed project.
const { execFileSync } = await import('node:child_process');
const { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync, readdirSync } = await import('node:fs');
const { tmpdir } = await import('node:os');
let soffice = null;
for (const c of ['/usr/bin/soffice', '/usr/local/bin/soffice', '/opt/libreoffice/program/soffice', '/Applications/LibreOffice.app/Contents/MacOS/soffice']) if (existsSync(c)) { soffice = c; break; }
const WORK = mkdtempSync(join(tmpdir(), 'psched-audit-'));
const ser = d => d + 25569;
const xmlUnesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const xmlEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// The parts of an .xlsx, read from its bytes (stored or deflated).
function unzip(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  const count = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16);
  const out = {};
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nl), at = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const data = buf.subarray(at, at + size);
    out[name] = (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
    p += 46 + nl + xl + cl;
  }
  return out;
}
// Every cell of every sheet, by sheet name: { ref: { v, f } }, v a number, a string or a boolean, f a formula's text.
function bookCells(parts) {
  const sst = [];
  if (parts['xl/sharedStrings.xml']) for (const m of parts['xl/sharedStrings.xml'].matchAll(/<si>([\s\S]*?)<\/si>/g)) sst.push(xmlUnesc([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(t => t[1]).join('')));
  const target = {};
  for (const m of (parts['xl/_rels/workbook.xml.rels'] || '').matchAll(/<Relationship [^>]*>/g)) {
    const id = /Id="([^"]+)"/.exec(m[0])[1], t = /Target="([^"]+)"/.exec(m[0])[1];
    target[id] = t.replace(/^\/?xl\//, '').replace(/^\//, '');
  }
  const out = {};
  for (const m of parts['xl/workbook.xml'].matchAll(/<sheet [^>]*>/g)) {
    const name = xmlUnesc(/name="([^"]+)"/.exec(m[0])[1]), rid = /r:id="([^"]+)"/.exec(m[0])[1], xml = parts['xl/' + target[rid]];
    const cells = {};
    for (const c of xml.matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const t = (/ t="(\w+)"/.exec(c[2]) || [])[1], body = c[3] || '', fm = /<f[^>]*>([\s\S]*?)<\/f>|<f[^>]*\/>/.exec(body);
      const v = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1];
      let val;
      if (t === 's') val = sst[+v];
      else if (t === 'inlineStr') val = xmlUnesc([...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''));
      else if (t === 'str' || t === 'e') val = v == null ? '' : xmlUnesc(v);
      else if (t === 'b') val = v === '1' || v === 'TRUE';
      else val = v == null ? '' : Number(v);
      cells[c[1]] = { v: val, f: fm ? xmlUnesc(fm[1] || '') : null };
    }
    out[name] = cells;
  }
  return out;
}
const partsOf = files => Object.fromEntries(files.map(f => [f.name, f.text]));
// Circular references, read from the formulas as written (as Excel does: it follows every reference,
// taken branch or not; LibreOffice only the branches it takes, so it misses some). Returns the cells
// of the first loop found, or null.
function circular(files) {
  const parts = partsOf(files), book = bookCells(parts), names = {};
  for (const m of parts['xl/workbook.xml'].matchAll(/<definedName name="([^"]+)"[^>]*>([^<]*)<\/definedName>/g)) names[m[1]] = xmlUnesc(m[2]);
  const colN = c => c.split('').reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0);
  const byCol = {};                                   // sheet!col → [rows with a formula]
  for (const sh of Object.keys(book)) for (const ref of Object.keys(book[sh])) if (book[sh][ref].f) {
    const k = sh + '!' + ref.replace(/\d+/, '');
    (byCol[k] = byCol[k] || []).push(+ref.replace(/[A-Z]+/, ''));
  }
  const RE = /(?:'([^']+)'!|([A-Za-z][A-Za-z0-9_]*)!)?\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?/g;
  function refs(sheet, f, out) {
    let g = f.replace(/"[^"]*"/g, '""');
    for (const nm of Object.keys(names)) {
      const re = new RegExp('(?<![A-Za-z0-9_!.])' + nm + '(?![A-Za-z0-9_(])', 'g');
      if (re.test(g)) { refs(sheet, names[nm], out); g = g.replace(re, '0'); }
    }
    for (const m of g.matchAll(RE)) {
      const sh = m[1] || m[2] || sheet, c1 = colN(m[3]), r1 = +m[4], c2 = m[5] ? colN(m[5]) : c1, r2 = m[6] ? +m[6] : r1;
      for (let c = c1; c <= c2; c++) {
        let L = ''; for (let n = c; n; n = Math.floor((n - 1) / 26)) L = String.fromCharCode(65 + (n - 1) % 26) + L;
        for (const r of byCol[sh + '!' + L] || []) if (r >= r1 && r <= r2) out.add(sh + '!' + L + r);
      }
    }
    return out;
  }
  const G = {};
  for (const sh of Object.keys(book)) for (const ref of Object.keys(book[sh])) if (book[sh][ref].f) G[sh + '!' + ref] = [...refs(sh, book[sh][ref].f, new Set())];
  // Tarjan's strongly connected components, without recursion.
  const idx = {}, low = {}, on = new Set(), stack = [];
  let n = 0;
  for (const v0 of Object.keys(G)) {
    if (idx[v0] != null) continue;
    const work = [[v0, 0]];
    idx[v0] = low[v0] = n++; stack.push(v0); on.add(v0);
    while (work.length) {
      const top = work[work.length - 1], v = top[0], ws = G[v];
      if (top[1] < ws.length) {
        const w = ws[top[1]++];
        if (w === v) return [v];
        if (idx[w] == null) { idx[w] = low[w] = n++; stack.push(w); on.add(w); work.push([w, 0]); }
        else if (on.has(w)) low[v] = Math.min(low[v], idx[w]);
      } else {
        work.pop();
        if (work.length) { const u = work[work.length - 1][0]; low[u] = Math.min(low[u], low[v]); }
        if (low[v] === idx[v]) {
          const comp = [];
          let w;
          do { w = stack.pop(); on.delete(w); comp.push(w); } while (w !== v);
          if (comp.length > 1) return comp;
        }
      }
    }
  }
  return null;
}
function blanked(files) {
  return files.map(f => (/worksheets/.test(f.name)
    ? { name: f.name, text: f.text.replace(/(<f(?: [^>]*)?>[^<]*<\/f>)<v>[^<]*<\/v>/g, '$1').replace(/ t="(str|b)"(><f[ >])/g, '$2') } : f));
}
function recalc(named) {
  // named: { base: files }. LibreOffice recalculates every formula on load (the profile says always) and saves .xlsx.
  const prof = join(WORK, 'profile'), out = join(WORK, 'out-' + Math.random().toString(36).slice(2)), inDir = join(WORK, 'in-' + Math.random().toString(36).slice(2));
  mkdirSync(join(prof, 'user'), { recursive: true }); mkdirSync(inDir, { recursive: true });
  writeFileSync(join(prof, 'user', 'registrymodifications.xcu'), '<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    '<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item></oor:items>');
  const paths = Object.keys(named).map(b => { const f = join(inDir, b + '.xlsx'); writeFileSync(f, F.zip(named[b])); return f; });
  for (let i = 0; i < paths.length; i += 40)
    execFileSync(soffice, ['-env:UserInstallation=file://' + prof, '--headless', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', out].concat(paths.slice(i, i + 40)), { stdio: 'ignore', timeout: 900000 });
  const res = {};
  for (const b of Object.keys(named)) { const f = join(out, b + '.xlsx'); res[b] = existsSync(f) ? bookCells(unzip(readFileSync(f))) : null; }
  return res;
}
const sameCell = (a, b) => {
  if (a === b) return true;
  if (typeof a === 'boolean' || typeof b === 'boolean') return (a === '' || b === '') ? false : Number(a) === Number(b);
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
  return String(a) === String(b);
};
// The value the engine wrote beside each formula, against what LibreOffice worked out from the formula.
function compareBook(want, got, label, bad, seen) {
  if (!got) { bad.push(label + ': LibreOffice wrote nothing'); return; }
  for (const sh of Object.keys(want)) {
    const W = want[sh], G = got[sh] || {};
    for (const ref of Object.keys(W)) {
      if (W[ref].f == null) continue;
      seen.n++;
      const g = G[ref] ? G[ref].v : '';
      if (!sameCell(W[ref].v, g)) {
        const col = ref.replace(/\d+/, ''), head = sh === 'Project' ? (W['A' + ref.replace(/[A-Z]+/, '')] || {}).v : Object.keys(W).filter(k => k.replace(/\d+/, '') === col && /^[A-Z]+1$/.test(k)).map(k => W[k].v)[0];
        bad.push(`${label} ${sh}!${ref} (${head}): ${JSON.stringify(W[ref].v)} vs ${JSON.stringify(g)}`);
        return;
      }
    }
  }
}
// A cell typed as a reader would: a number, a date as its serial, text, or cleared. Keeps the cell's style.
function setCell(files, sheetKey, ref, value) {
  const f = files.find(x => x.name === 'xl/worksheets/sheet' + (T.ORDER.indexOf(sheetKey) + 1) + '.xml');
  const re = new RegExp('<c r="' + ref + '"([^>]*?)(?:/>|>[\\s\\S]*?</c>)'), m = re.exec(f.text);
  const s = m ? (/ s="\d+"/.exec(m[1]) || [''])[0] : '';
  const cell = value == null || value === '' ? (s ? `<c r="${ref}"${s}/>` : '')
    : typeof value === 'number' ? `<c r="${ref}"${s}><v>${value}</v></c>`
    : `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(value)}</t></is></c>`;
  if (m) { f.text = f.text.slice(0, m.index) + cell + f.text.slice(m.index + m[0].length); return; }
  const row = +ref.replace(/[A-Z]+/, ''), colN = c => c.split('').reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0), col = colN(ref.replace(/\d+/, ''));
  const rm = new RegExp('<row r="' + row + '"[^>]*?(?:/>|>([\\s\\S]*?)</row>)').exec(f.text);
  if (!rm) throw new Error('no row ' + row + ' in ' + sheetKey);
  if (rm[0].endsWith('/>')) { f.text = f.text.slice(0, rm.index) + rm[0].slice(0, -2) + '>' + cell + '</row>' + f.text.slice(rm.index + rm[0].length); return; }
  let at = rm.index + rm[0].length - '</row>'.length;
  for (const c of rm[0].matchAll(/<c r="([A-Z]+)\d+"/g)) if (colN(c[1]) > col) { at = rm.index + c.index; break; }
  f.text = f.text.slice(0, at) + cell + f.text.slice(at);
}
// Where a field sits: the Plan and Actuals columns from fileio, the Project rows by their labels, the Resources by its headings.
const PROJ_ROW = {};
T.sheet('project').fields.forEach((fl, i) => { PROJ_ROW[fl.key] = i + 1; });
function resCol(files, re) {
  const cells = bookCells(partsOf(files)).Resources;
  const ref = Object.keys(cells).find(k => /^[A-Z]+\d+$/.test(k) && typeof cells[k].v === 'string' && re.test(cells[k].v) && +k.replace(/[A-Z]+/, '') <= 3);
  return ref ? ref.replace(/\d+/, '') : null;
}
function resRow(files, name) {
  const cells = bookCells(partsOf(files)).Resources;
  const ref = Object.keys(cells).find(k => /^A\d+$/.test(k) && cells[k].v === name);
  return ref ? +ref.slice(1) : null;
}
const clone = o => JSON.parse(JSON.stringify(o));
// What a reader might change in Excel, on a random project: the plan's durations, deadlines and milestones, the actuals,
// the status date, the weighting.
function editRandom(p, r, cells) {
  const q = clone(p), ol = PS.outline(q.rows);
  q.rows.forEach((row, i) => {
    if (ol.isParent[i] || r() > 0.3) return;
    const k = r(), at = i + 2;
    if (k < 0.25) { row.dur = 1 + Math.floor(r() * 20); row.ms = false; cells.push(['plan', F.PC.dur + at, row.dur], ['plan', F.PC.ms + at, null]); }
    else if (k < 0.35) { row.deadline = row.deadline ? '' : iso(P0 + 5 + Math.floor(r() * 60)); cells.push(['plan', F.PC.deadline + at, row.deadline ? ser(PS.parseDate(row.deadline)) : null]); }
    else if (k < 0.55) { row.pct = r() < 0.3 ? 100 : Math.round(r() * 100); cells.push(['actuals', F.AC.pct + at, row.pct]); }
    else if (k < 0.7) { const d = PS.parseDate(q.status) - Math.floor(r() * 8); row.aStart = iso(d); cells.push(['actuals', F.AC.aStart + at, ser(d)]); }
    else if (k < 0.82) { const d = PS.parseDate(q.status) - Math.floor(r() * 3); row.aFinish = iso(d); cells.push(['actuals', F.AC.aFinish + at, ser(d)]); }
    else if (k < 0.9) { row.pct = null; row.aStart = ''; row.aFinish = ''; cells.push(['actuals', F.AC.pct + at, null], ['actuals', F.AC.aStart + at, null], ['actuals', F.AC.aFinish + at, null]); }
  });
  if (r() < 0.4) { const d = PS.parseDate(q.status) + Math.floor(r() * 15) - 5; q.status = iso(d); cells.push(['project', 'B' + PROJ_ROW.status, ser(d)]); }
  if (r() < 0.2) { q.weightBy = q.weightBy === 'duration' ? 'cost' : 'duration'; cells.push(['project', 'B' + PROJ_ROW.weightBy, q.weightBy === 'duration' ? 'Duration' : 'Cost']); }
  if (r() < 0.3) { const k = ['budget', 'cpi', 'cpispi'][Math.floor(r() * 3)]; q.etcBy = k; cells.push(['project', 'B' + PROJ_ROW.etcBy, { budget: 'Budget rate', cpi: 'CPI', cpispi: 'CPI × SPI' }[k]]); }
  return q;
}
if (run('D')) {
  console.log('\n── D. Excel workbook, recalculated in LibreOffice ──');
  // The order CT_Worksheet gives its parts: Excel refuses a sheet whose parts come in any other order.
  const ORDER = ['sheetPr', 'dimension', 'sheetViews', 'sheetFormatPr', 'cols', 'sheetData', 'sheetCalcPr', 'sheetProtection', 'protectedRanges', 'scenarios', 'autoFilter', 'sortState',
    'dataConsolidate', 'customSheetViews', 'mergeCells', 'phoneticPr', 'conditionalFormatting', 'dataValidations', 'hyperlinks', 'printOptions', 'pageMargins', 'pageSetup', 'headerFooter',
    'rowBreaks', 'colBreaks', 'customProperties', 'cellWatches', 'ignoredErrors', 'smartTags', 'drawing', 'legacyDrawing', 'legacyDrawingHF', 'picture', 'oleObjects', 'controls',
    'webPublishItems', 'tableParts', 'extLst'];
  const sets = {};
  Q.keys.forEach(k => { sets['qs-' + k] = Q.build(k); });
  sets.template = F.template();
  { const v = Q.build('house'); v.cal = { mode: 'calendar', weekend: [6, 0], hol: [], lieu: false }; sets['house-calendar'] = v; }
  { const v = Q.build('fitout'); v.weightBy = 'duration'; v.cal = { mode: 'business', weekend: [5, 6], hol: HOL.hol('nsw-2027'), lieu: true }; sets['fitout-lieu'] = v; }
  { const v = Q.build('textbook'); v.start = iso(PS.today() - 30); sets['plan-past'] = v; }
  { const v = Q.build('house'); v.rows.forEach(r => { r.pct = null; r.aStart = ''; r.aFinish = ''; r.aAsg = []; }); sets['plan-house'] = v; }
  for (let seed = 1; seed <= 60; seed++) sets['r' + seed] = randomProject(rng(7000 + seed));
  // The order of every sheet's parts, and Excel's limits on a formula.
  const orderBad = [], limits = [];
  let nf = 0, longest = 0, deepest = 0;
  for (const b of Object.keys(sets)) {
    const files = F.xlsxFiles(sets[b], PS.schedule(sets[b]));
    files.filter(f => /worksheets/.test(f.name)).forEach(f => {
      const body = f.text.replace(/^[\s\S]*?<worksheet[^>]*>/, '').replace(/<\/worksheet>\s*$/, '');
      const tops = [];
      let depth = 0;
      for (const m of body.matchAll(/<(\/?)([A-Za-z]+)[^>]*?(\/?)>/g)) {
        if (m[1]) { depth--; continue; }
        if (depth === 0 && tops[tops.length - 1] !== m[2]) tops.push(m[2]);
        if (!m[3]) depth++;
      }
      const at = tops.map(t => ORDER.indexOf(t));
      if (at.some(i => i < 0) || at.some((i, k) => k && i < at[k - 1])) orderBad.push(`${b} ${f.name}: ${tops.join(' ')}`);
      for (const m of f.text.matchAll(/<f[^>]*>([^<]*)<\/f>/g)) {
        const fx = xmlUnesc(m[1]);
        nf++;
        longest = Math.max(longest, fx.length);
        let d = 0, mx = 0;
        for (const ch of fx.replace(/"[^"]*"/g, '')) { if (ch === '(') mx = Math.max(mx, ++d); else if (ch === ')') d--; }
        deepest = Math.max(deepest, mx);
        if (fx.length > 8192 || mx > 64) limits.push(`${b} ${f.name}: ${fx.length} characters, ${mx} deep`);
        if (/_xlfn\.|\bLET\(|\bLAMBDA\(|\bFILTER\(|\bXLOOKUP\(|\bSEQUENCE\(|\bUNIQUE\(|\bTEXTJOIN\(|\bIFS\(|\bMAXIFS\(|\bMINIFS\(|\bCONCAT\(/.test(fx)) limits.push(`${b} ${f.name}: a function older Excel lacks in ${fx.slice(0, 60)}`);
      }
      for (const m of f.text.matchAll(/<formula1>([^<]*)<\/formula1>/g)) if (xmlUnesc(m[1]).length > 255) limits.push(`${b} ${f.name}: a validation of ${xmlUnesc(m[1]).length} characters`);
    });
  }
  check('D1 every sheet\'s parts are in the order Excel requires', !orderBad.length, orderBad.slice(0, 2).join(' | ') || `${Object.keys(sets).length} workbooks`);
  check('D2 every formula fits Excel\'s limits (8,192 characters, 64 levels) and uses only functions Excel 2010 has', !limits.length,
    limits.slice(0, 3).join(' | ') || `${nf} formulas, the longest ${longest} characters, the deepest ${deepest} levels`);
  if (!soffice) check('D0 LibreOffice is installed, to recalculate the workbook', false, 'not found: install LibreOffice to run D3 and D4');
  else {
    const named = {}, want = {};
    for (const b of Object.keys(sets)) {
      const files = F.xlsxFiles(sets[b], PS.schedule(sets[b]));
      want[b] = bookCells(partsOf(files));
      named[b] = blanked(files);
    }
    // Inputs changed in Excel: named edits on the Quick Starts, then random ones.
    const edits = {};
    // unordered: { sheet: [columns] } whose rows follow the order the cells were typed in, where the
    // engine writes them sorted: those columns are compared as a whole, not row by row.
    const add = (name, base, fn, unordered) => {
      const files = F.xlsxFiles(base, PS.schedule(base)), w = clone(base), cells = [];
      fn(w, cells, base, files);
      cells.forEach(([sh, ref, v]) => setCell(files, sh, ref, v));
      edits[name] = { files: blanked(files), want: bookCells(partsOf(F.xlsxFiles(w, PS.schedule(w)))), cells, unordered };
    };
    const leaf = (p, pred) => { const ol = PS.outline(p.rows); return p.rows.findIndex((r, i) => !ol.isParent[i] && pred(r, i)); };
    const stOf = (p, want) => { const S = PS.schedule(p); return S.rows.findIndex(x => !x.isParent && want(x, S)); };
    const SDq = p => PS.schedule(p).status;
    add('e-dur', Q.build('fitout'), (p, c) => { const i = leaf(p, r => r.dur > 2); p.rows[i].dur += 3; c.push(['plan', F.PC.dur + (i + 2), p.rows[i].dur]); });
    add('e-finish', Q.build('fitout'), (p, c) => { const i = stOf(p, x => x.st === 'run'), d = SDq(p) - 1; p.rows[i].aFinish = iso(d); p.rows[i].pct = 100; c.push(['actuals', F.AC.aFinish + (i + 2), ser(d)], ['actuals', F.AC.pct + (i + 2), 100]); });
    add('e-start', Q.build('house'), (p, c) => { const i = stOf(p, x => x.st === 'todo' && x.D > 0), d = SDq(p) - 2; p.rows[i].aStart = iso(d); p.rows[i].pct = 30; c.push(['actuals', F.AC.aStart + (i + 2), ser(d)], ['actuals', F.AC.pct + (i + 2), 30]); });
    add('e-status', Q.build('house'), (p, c) => { const d = PS.today() + 10; p.status = iso(d); c.push(['project', 'B' + PROJ_ROW.status, ser(d)]); });
    add('e-calendar', Q.build('software'), (p, c) => { p.cal.mode = 'calendar'; c.push(['project', 'B' + PROJ_ROW.mode, 'Calendar days']); });
    add('e-weight', Q.build('event'), (p, c) => { p.weightBy = 'duration'; c.push(['project', 'B' + PROJ_ROW.weightBy, 'Duration']); });
    add('e-hols', Q.build('fitout'), (p, c) => {
      const H = [{ date: '2026-12-25', name: 'Christmas Day' }, { date: '2026-12-26', name: 'Boxing Day' }, { date: '2027-01-01', name: "New Year's Day" }, { date: '2027-01-26', name: 'Australia Day' }];
      const n0 = p.cal.hol.length;
      p.cal.hol = H; p.cal.lieu = true; p.cal.weekend = [5, 6, 0];
      for (let k = 0; k < Math.max(n0, H.length); k++) c.push(['holidays', 'A' + (k + 2), H[k] ? ser(PS.parseDate(H[k].date)) : null], ['holidays', 'B' + (k + 2), H[k] ? H[k].name : null]);
      c.push(['project', 'B' + PROJ_ROW.lieu, 'Yes'], ['project', 'B' + PROJ_ROW.fri, 'Yes']);
    });
    // Holidays typed out of date order, one twice: the day in lieu is the engine's (the days sorted, a repeat once).
    add('e-hols-order', Q.build('house'), (p, c) => {
      let sat = PS.today() + 7; while (PS.dow(sat) !== 6) sat++;
      const H = [{ date: iso(sat + 8), name: 'A Sunday' }, { date: iso(sat), name: 'A Saturday' }, { date: iso(sat), name: 'The same Saturday' }, { date: iso(sat + 2), name: 'A Monday' }];
      const n0 = p.cal.hol.length;
      p.cal = { mode: 'business', weekend: [6, 0], hol: H, lieu: true };
      for (let k = 0; k < Math.max(n0, H.length); k++) c.push(['holidays', 'A' + (k + 2), H[k] ? ser(PS.parseDate(H[k].date)) : null], ['holidays', 'B' + (k + 2), H[k] ? H[k].name : null]);
      c.push(['project', 'B' + PROJ_ROW.mode, 'Business days'], ['project', 'B' + PROJ_ROW.fri, 'No'], ['project', 'B' + PROJ_ROW.sat, 'Yes'], ['project', 'B' + PROJ_ROW.sun, 'Yes'], ['project', 'B' + PROJ_ROW.lieu, 'Yes']);
      const C = PS.calendar(p.cal);
      if (C.lieu.map(l => iso(l.day)).join() !== [iso(sat + 3), iso(sat + 9)].join()) throw new Error('e-hols-order: the engine gives ' + C.lieu.map(l => iso(l.day)).join());
    }, { Holidays: ['C', 'D', 'E'] });
    add('e-cost', Q.build('house'), (p, c, b, files) => {
      const k = stOf(p, x => x.st === 'run'), man = p.res.find(r => r.type !== 'money' && r.price), m = p.res.find(r => r.type === 'money');
      p.rows[k].aAsg = [{ r: man.id, q: 3 }].concat(m ? [{ r: m.id, q: 1234.5 }] : []);
      c.push(['actuals', F.AC.ares + (k + 2), man.name + '[3]' + (m ? ', ' + m.name + '[1,234.5]' : '')]);
      man.price += 50;
      c.push(['resources', resCol(files, /price/i) + resRow(files, man.name), man.price]);
    });
    add('e-deadline', Q.build('software'), (p, c) => {
      const i = leaf(p, r => r.dur > 3), d = PS.schedule(p).rows[i].ef - 3;
      p.rows[i].deadline = iso(d); c.push(['plan', F.PC.deadline + (i + 2), ser(d)]);
      const j = leaf(p, r => r.ms); if (j >= 0) { p.rows[j].ms = false; p.rows[j].dur = 2; c.push(['plan', F.PC.ms + (j + 2), 'No'], ['plan', F.PC.dur + (j + 2), 2]); }
    });
    add('e-seq', Q.build('software'), (p, c) => {
      const i = stOf(p, (x, S) => x.st === 'todo' && x.preds.some(e => S.rows[e.a].st !== 'done')), d = SDq(p) - 1;
      p.rows[i].aStart = iso(d); p.rows[i].pct = 10; c.push(['actuals', F.AC.aStart + (i + 2), ser(d)], ['actuals', F.AC.pct + (i + 2), 10]);
    });
    add('e-future', Q.build('house'), (p, c) => {
      const i = stOf(p, x => x.st === 'todo' && x.D > 0), d = SDq(p) + 3;
      p.rows[i].aStart = iso(d); p.rows[i].pct = 5; c.push(['actuals', F.AC.aStart + (i + 2), ser(d)], ['actuals', F.AC.pct + (i + 2), 5]);
      const j = stOf(p, x => x.st === 'todo' && x.D === 0);
      if (j >= 0) { const f = SDq(p); p.rows[j].aFinish = iso(f); p.rows[j].pct = 100; c.push(['actuals', F.AC.aFinish + (j + 2), ser(f)], ['actuals', F.AC.pct + (j + 2), 100]); }
    });
    add('e-cleared', Q.build('house'), (p, c) => {
      const ol = PS.outline(p.rows);
      p.rows.forEach((r, i) => {
        if (ol.isParent[i]) return;
        if (r.pct != null) c.push(['actuals', F.AC.pct + (i + 2), null]);
        if (r.aStart) c.push(['actuals', F.AC.aStart + (i + 2), null]);
        if (r.aFinish) c.push(['actuals', F.AC.aFinish + (i + 2), null]);
        r.pct = null; r.aStart = ''; r.aFinish = '';
      });
    });
    add('e-first', Q.build('textbook'), (p, c) => {
      const d = PS.today() - 33; p.start = iso(d); c.push(['project', 'B' + PROJ_ROW.start, ser(d)]);
      p.rows[0].pct = 50; c.push(['actuals', F.AC.pct + 2, 50]);
    });
    for (let seed = 1; seed <= 40; seed++) {
      const r = rng(9100 + seed), base = randomProject(r);
      add('e-r' + seed, base, (p, c) => { const q = editRandom(base, r, c); Object.keys(p).forEach(k => delete p[k]); Object.assign(p, q); });
    }
    Object.keys(edits).forEach(k => { named[k] = edits[k].files; });
    const got = recalc(named), bad1 = [], bad2 = [], seen1 = { n: 0 }, seen2 = { n: 0 };
    for (const b of Object.keys(sets)) compareBook(want[b], got[b], b, bad1, seen1);
    for (const k of Object.keys(edits)) {
      const E = edits[k], want = E.want, label = k + ' (' + E.cells.length + ' cells typed)';
      for (const sh of Object.keys(E.unordered || {})) for (const col of E.unordered[sh]) {
        const W = want[sh], G = (got[k] || {})[sh] || {}, refs = Object.keys(W).filter(r => r.replace(/\d+/, '') === col && +r.slice(col.length) > 1 && W[r].f != null);
        const norm = v => (v === '' || v == null ? '' : String(v));
        const a = refs.map(r => norm(W[r].v)).sort().join('|'), b = refs.map(r => norm(G[r] ? G[r].v : '')).sort().join('|');
        seen2.n += refs.length;
        if (a !== b) bad2.push(`${label} ${sh}!${col} taken as a whole: ${b.replace(/\|+/g, ' ').trim().slice(0, 120)} vs ${a.replace(/\|+/g, ' ').trim().slice(0, 120)}`);
        refs.forEach(r => { W[r] = Object.assign({}, W[r], { f: null }); });
      }
      compareBook(want, got[k], label, bad2, seen2);
    }
    check('D3 every formula, recalculated by LibreOffice with its stored answer blanked, gives the engine\'s figure, on every sheet', !bad1.length,
      bad1.length ? bad1.slice(0, 3).join(' | ') : `${Object.keys(sets).length} workbooks, ${seen1.n} formulas: 5 Quick Starts, the template, 4 variants and 60 random projects with phases, calendars, costs and actuals`);
    check('D4 durations, deadlines, milestones, % complete, actual dates and resources, prices, the status date, the calendar, holidays, the weighting and the forecast method changed in Excel recalculate to the engine\'s figures', !bad2.length,
      bad2.length ? bad2.slice(0, 3).join(' | ') : `${Object.keys(edits).length} edited workbooks, ${seen2.n} formulas`);
  }
  // No formula leans on itself, through any branch: Excel would warn of a circular reference on opening.
  const loops = [];
  for (const b of Object.keys(sets)) { const c = circular(F.xlsxFiles(sets[b], PS.schedule(sets[b]))); if (c) loops.push(`${b}: ${c.length} cells, ${c.slice(0, 4).join(' ')}`); }
  check('D5 no circular reference anywhere, reading every branch of every formula as Excel does', !loops.length, loops.slice(0, 3).join(' | ') || `${Object.keys(sets).length} workbooks`);
}

/* ══ E. The pages ════════════════════════════════════════════════════════ */
let pw = null;
if (run('E')) {
  console.log('\n── E. The pages ──');
  try { pw = require('playwright'); } catch (e) { try { pw = require('/opt/node22/lib/node_modules/playwright'); } catch (e2) {} }
}
if (run('E') && !pw) check('E0 Playwright is available', false, 'not installed');
else if (run('E')) {
  const browser = await pw.chromium.launch();
  const errors = [];
  async function openPage(dir, label) {
    const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
    page.on('pageerror', e => errors.push(label + ': ' + String(e)));
    // Stub the outside scripts (ads, analytics, the coffee widget), but let the Excel reader load.
    await page.route(/^https?:\/\//, route => /cdnjs\.cloudflare\.com\/ajax\/libs\/xlsx\//.test(route.request().url())
      ? route.continue() : route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    await page.addInitScript(() => { try { if (!sessionStorage.getItem('audit-cleared')) { localStorage.clear(); sessionStorage.setItem('audit-cleared', '1'); } ['psched-tour-v1-seen', 'gantt-tour-v2-seen', 'network-tour-v2-seen', 'scurve-tour-v1-seen'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} });
    await page.goto(pathToFileURL(join(HERE, '..', '..', dir, 'index.html')).href, { waitUntil: 'load' });
    await page.waitForFunction(() => !!window.PSApp && !!PSApp.schedule());
    return page;
  }
  const page = await openPage('gantt-chart-maker', 'gantt'), net = await openPage('network-diagram-maker', 'network'), sc = await openPage('s-curve-generator', 's-curve');
  const side = (pg, v) => pg.evaluate(v => { const s = document.getElementById('sideSel'); if (s.value !== v) { s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); } }, v);
  let curNow = '';   // the Quick Start's own currency: the page writes each amount with it (engine.js moneyText)
  const money = v => PS.moneyText(v, curNow);
  for (const key of Q.keys) {
    curNow = Q.build(key).cur || '';
    const S = PS.schedule(Q.build(key)), anyCost = S.evm.bac > 1e-9;
    await page.evaluate(k => { PSApp.setView('table'); PSApp.preset(k); }, key);
    await side(page, 'plan');
    const got = await page.evaluate(() => ({
      line: document.getElementById('tbSummary').textContent.replace(/\s+/g, ' '),
      plan: Array.from(document.querySelectorAll('#sheetBody tr[data-k]')).map(tr => ['es', 'ef', 'tf', 'bac'].map(o => (tr.querySelector('[data-o="' + o + '"]') || {}).textContent || '').join('|')),
    }));
    // The toolbar's line: Finish <date> · <span> · N critical [· Forecast <date> (…)] [· N late] [· N conflict(s)]
    const L = got.line, hasF = /Finish (\d+ \w+ \d+)/.exec(L), hasFore = /Forecast (\d+ \w+ \d+)/.exec(L), cr = /(\d+) critical/.exec(L), lt = /(\d+) late/.exec(L), cf = /(\d+) conflict/.exec(L);
    const got2 = { finish: hasF && hasF[1], fore: hasFore ? hasFore[1] : '–', crit: cr && cr[1], late: lt ? lt[1] : '0', res: cf ? cf[1] : '0' };
    const want = { finish: PS.fmt(S.finish - 1), fore: S.anyActual ? PS.fmt(S.upd.finish - 1) : '–', crit: String(S.counts.critical), late: String(S.counts.late), res: String(S.counts.conflicts) };
    const kpi = Object.keys(want).every(k => got2[k] === want[k]);
    check(`E1 ${key}: the toolbar summary shows the engine's planned and forecast finish, critical count, deadlines missed and conflicts`, kpi, kpi ? `${got2.finish} → ${got2.fore}, ${got2.crit}` : JSON.stringify([got2, want]));
    // A phase shows its items' span: the earliest shown start under it to the latest shown finish.
    const under = i => { const out = []; for (let j = i + 1; j < S.rows.length && S.rows[j].level > S.rows[i].level; j++) if (!S.rows[j].isParent) out.push(S.rows[j]); return out; };
    const leafStart = (y, o) => { const q = Object.assign({}, o, { D: y.D }); return y.D === 0 ? (q.endSide ? q.es - 1 : q.es) : q.es; };
    const leafFin = (y, o) => { const q = Object.assign({}, o, { D: y.D }); return y.D === 0 ? (q.endSide ? q.es - 1 : q.es) : q.ef - 1; };
    const spanOf = (i, pick) => { const v = under(i).filter(y => pick(y) && pick(y).es != null); return v.length ? [Math.min(...v.map(y => leafStart(y, pick(y)))), Math.max(...v.map(y => leafFin(y, pick(y))))] : [null, null]; };
    const planWant = S.rows.map((x, i) => { const sp = x.isParent ? spanOf(i, y => y) : [leafStart(x, x), leafFin(x, x)]; return [PS.fmt(sp[0]), PS.fmt(sp[1]), x.tf == null ? '' : String(x.tf), anyCost ? money(x.bac) : ''].join('|'); });
    const pBad = planWant.map((w, i) => (w === got.plan[i] ? null : `row ${i + 1}: ${got.plan[i]} vs ${w}`)).filter(Boolean);
    check(`E2 ${key}: the Plan table's start, finish, float and budget match the engine row by row`, !pBad.length && got.plan.length === S.rows.length, pBad.slice(0, 2).join(' | ') || `${got.plan.length} rows`);
    await side(page, 'act');
    const act = await page.evaluate(() => Array.from(document.querySelectorAll('#sheetBody tr[data-k]')).map(tr => ['ss', 'sf', 'var'].map(o => (tr.querySelector('[data-o="' + o + '"]') || {}).textContent || '').join('|')));
    const actWant = S.rows.map(x => {
      const i = S.rows.indexOf(x), now = y => (y.st === 'done' ? y.s || y : y.u || y);
      const ss = x.isParent ? spanOf(i, y => y.s || y)[0] : leafStart(x, x.s || x);
      const sf = x.isParent ? spanOf(i, now)[1] : leafFin(x, now(x));
      return [ss == null ? '' : PS.fmt(ss), sf == null ? '' : PS.fmt(sf), x.vari == null ? '' : x.vari > 0 ? '+' + x.vari : String(x.vari)].join('|');
    });
    const aBad = actWant.map((w, i) => (w === act[i] ? null : `row ${i + 1}: ${act[i]} vs ${w}`)).filter(Boolean);
    check(`E3 ${key}: the Actuals table's Scheduled start and finish and finish variance match the engine row by row`, !aBad.length, aBad.slice(0, 2).join(' | ') || `${act.length} rows`);
    await side(page, 'metric');
    const MK = ['bac', 'pv', 'ev', 'ac', 'sv', 'spi', 'cv', 'cpi', 'etc', 'eac', 'vac'];
    const met = await page.evaluate(MK => Array.from(document.querySelectorAll('#sheetBody tr[data-k]')).map(tr => MK.map(o => (tr.querySelector('[data-o="' + o + '"]') || {}).textContent || '').join('|')), MK);
    const idx = v => (v == null ? '–' : v.toFixed(2));
    const metWant = S.rows.map(x => MK.map(k => (!anyCost ? '' : k === 'spi' || k === 'cpi' ? idx(x[k]) : money(x[k]))).join('|'));
    const mBad = metWant.map((w, i) => (w === met[i] ? null : `row ${i + 1}: ${met[i]} vs ${w}`)).filter(Boolean);
    const panel = await page.evaluate(() => { const p = document.getElementById('evmPanel'); return { shown: !p.hidden, text: p.textContent }; });
    const E = S.evm, pOk = !anyCost || (panel.shown && [E.bac, E.pv, E.ev, E.ac, E.sv, E.cv, E.etc, E.eac, E.vac].every(v => panel.text.includes(money(v))) && (E.cpi == null || panel.text.includes(idx(E.cpi))) && (E.spi == null || panel.text.includes(idx(E.spi))));
    check(`E3b ${key}: the Metrics table's BAC to VAC match the engine row by row, and the panel shows the project's`, !mBad.length && pOk, mBad.slice(0, 2).join(' | ') || (pOk ? `${met.length} rows` : 'the panel misses a figure'));
    await side(page, 'plan');
    await page.evaluate(() => { PSApp.setView('gantt'); const a = document.getElementById('gActual'); if (!a.checked) a.click(); });
    const g = await page.evaluate(() => ({ rows: document.querySelectorAll('#ganttStage .g-hit').length, text: Array.from(document.querySelectorAll('#ganttStage svg text')).map(t => t.textContent) }));
    const tag = 'Status ' + PS.fmt(S.status, true);
    await net.evaluate(k => PSApp.preset(k), key);
    await net.evaluate(() => PSApp.setView('arrow'));
    const nodes = await net.evaluate(() => document.querySelectorAll('svg .a-node').length);
    await net.evaluate(() => PSApp.setView('node'));
    const boxes = await net.evaluate(() => document.querySelectorAll('svg .n-box').length);
    const A = PS.aoa(S);
    check(`E4 ${key}: the Gantt chart has a row for every task and phase and marks the status date; the arrow diagram has every event, the node diagram every activity`,
      g.rows === S.rows.length && g.text.includes(tag) && nodes === A.nodes.length && boxes >= S.counts.activities,
      `${g.rows} rows, ${g.text.includes(tag) ? tag : 'no status tag'}, ${nodes} events, ${boxes} boxes`);
    await page.evaluate(() => PSApp.setView('table'));
  }
  {
    // The S-curve page: its figures are the engine's earned value.
    const S = PS.schedule(Q.build('fitout'));
    await sc.evaluate(() => PSApp.preset('fitout'));
    const got = await sc.evaluate(() => ['mPv', 'mEv', 'mAc', 'mEtc', 'mEac', 'mFore'].map(id => document.getElementById(id).textContent));
    const digits = s => s.replace(/[^\d]/g, '');
    const ok = [S.evm.pv, S.evm.ev, S.evm.ac, S.evm.etc, S.evm.eac].every((v, i) => digits(got[i]) === digits(money(v)) || Math.abs(+digits(got[i]) - Math.round(v)) <= 1) && got[5] === PS.fmt(S.upd.finish - 1);
    check('E5 the S-curve page shows the engine\'s PV, EV, AC, ETC, EAC and forecast finish', ok, got.join(' · '));
  }
  {
    // The holidays dialog: Business days, a Friday off, WA's holidays, in lieu on.
    await page.evaluate(() => { PSApp.setView('table'); PSApp.preset('textbook'); const s = document.getElementById('projCal'); s.value = 'business'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.click('#calBtn');
    await page.waitForSelector('#calDialog [data-we="5"]', { state: 'visible' });
    await page.click('#calDialog [data-we="5"]');
    await page.click('#calDialog [data-hol="wa-2027"]');
    await page.click('#calLieu');
    const cal = await page.evaluate(() => JSON.parse(JSON.stringify(PSApp.project().cal)));
    const p = await page.evaluate(() => JSON.parse(JSON.stringify(PSApp.project())));
    const S = PS.schedule(p), fin0 = await page.evaluate(() => (/Finish (\d+ \w+ \d+)/.exec(document.getElementById('tbSummary').textContent) || [])[1]);
    const hol = HOL.hol('wa-2027');
    const ok = cal.mode === 'business' && cal.weekend.slice().sort().join() === [0, 5, 6].sort().join() && cal.lieu === true && JSON.stringify(cal.hol.map(h => h.date)) === JSON.stringify(hol.map(h => h.date)) && fin0 === PS.fmt(S.finish - 1);
    await page.click('#calDialog [data-act="cal-close"]').catch(() => {});
    check('E6 the holidays dialog sets the weekend, a holiday Quick Start and in lieu, and the schedule follows', ok, `${cal.mode}, weekend ${cal.weekend}, ${cal.hol.length} holidays, lieu ${cal.lieu}, finish ${fin0}`);
  }
  // Files: what the page downloads opens again as the same project.
  const shape = () => page.evaluate(() => {
    const S = PSApp.schedule(), P = PSApp.project();
    return { finish: S.finish, fore: S.upd.finish, crit: S.counts.critical, late: S.counts.late, res: S.counts.conflicts, flagged: S.counts.flagged, evm: Object.values(S.evm).map(v => Math.round(v * 100)),
      cal: JSON.stringify(P.cal), status: P.status, weightBy: P.weightBy, rows: S.rows.map(x => [x.code, x.name, x.es, x.ef, x.tf, x.st, x.u && x.u.ef, x.pct].join('|')).join(';'), links: P.links.length, nres: P.res.length };
  });
  const grab = async sel => {
    const dl = page.waitForEvent('download');
    await page.click(sel);
    const d = await dl, name = d.suggestedFilename(), dir = mkdtempSync(join(WORK, 'dl-')), path = join(dir, name);
    writeFileSync(path, readFileSync(await d.path()));
    await page.waitForTimeout(500);
    await page.keyboard.press('Escape');
    // The site's note after a download (what was saved, and an ad) closes from its button.
    await page.locator('.dl-note-overlay.is-open .dl-note-close').click({ timeout: 2500 }).catch(() => {});
    return { path, name };
  };
  const open = async path => {
    await page.setInputFiles('#fileInput', path);
    await page.waitForFunction(() => { const r = document.getElementById('fileReport'); return !r.hidden && /Opened|Nothing was loaded/.test(r.textContent); }, null, { timeout: 30000 });
    const r = await page.evaluate(() => ({ title: document.querySelector('#fileReport h3').textContent, cls: document.getElementById('fileReport').className }));
    await page.click('#fileReport .fr-close').catch(() => {});
    return r;
  };
  const files = [];
  for (const key of Q.keys) {
    await page.evaluate(k => PSApp.preset(k), key);
    const before = await shape(), f = await grab('#downloadBtn');
    await page.evaluate(k => PSApp.preset(k), key === 'textbook' ? 'house' : 'textbook');
    const r = await open(f.path), after = await shape();
    const diff = Object.keys(before).filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
    files.push({ key, ok: !diff.length && !/bad/.test(r.cls) && /\.xlsx$/.test(f.name), r: r.title + (diff.length ? ' (' + diff.join(', ') + ' changed)' : ''), f });
  }
  check('E7 every Quick Start downloads as an .xlsx and opens again as the same project, actuals and schedule', files.every(x => x.ok),
    files.filter(x => !x.ok).map(x => x.key + ': ' + x.r).join(' | ') || files.map(x => x.f.name).join(', '));
  const tpl = await grab('#templateBtn'), tr = await open(tpl.path), tshape = await shape();
  check('E8 the template downloads as an .xlsx and opens with no errors', /\.xlsx$/.test(tpl.name) && !/bad/.test(tr.cls) && tshape.rows.split(';').length >= 6, tpl.name + ': ' + tr.title);
  if (soffice) {
    // The same workbook after LibreOffice has opened and saved it (shared strings, compressed parts, its own styles).
    const house = files.find(x => x.key === 'house').f.path, out = join(WORK, 'resaved');
    mkdirSync(out, { recursive: true });
    const src = join(WORK, 'house-download.xlsx');
    writeFileSync(src, readFileSync(house));
    execFileSync(soffice, ['-env:UserInstallation=file://' + join(WORK, 'profile'), '--headless', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', out, src], { stdio: 'ignore', timeout: 120000 });
    await page.evaluate(() => PSApp.preset('house'));
    const before = await shape();
    await page.evaluate(() => PSApp.preset('textbook'));
    const r = await open(join(out, 'house-download.xlsx')), after = await shape();
    const diff = Object.keys(before).filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
    check('E9 a workbook saved again by a spreadsheet app opens as the same project', !diff.length, r.title + (diff.length ? ': ' + diff.join(', ') + ' changed' : ''));
  }
  {
    const csv = join(WORK, 'old.csv');
    writeFileSync(csv, 'WBS,Task name,Duration (days)\n1,A,2\n');
    await page.evaluate(() => PSApp.preset('software'));
    const before = await shape(), r = await open(csv), after = await shape();
    check('E10 a CSV file is refused with a clear message, and the project is left as it was', /Nothing was loaded/.test(r.title) && JSON.stringify(before) === JSON.stringify(after), r.title);
  }
  const xmlBad = await page.evaluate(() => PSFile.xlsxFiles(PSPresets.build('house')).filter(f => {
    const d = new DOMParser().parseFromString(f.text, 'application/xml');
    return d.getElementsByTagName('parsererror').length > 0;
  }).map(f => f.name));
  check('E11 every part of the workbook is well-formed XML', xmlBad.length === 0, xmlBad.join(', ') || 'content types, relationships, workbook, 6 sheets, styles');
  check('E12 no page errors on the three pages', errors.length === 0, errors.slice(0, 2).join(' | '));
  await browser.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
