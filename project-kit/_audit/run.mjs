// Project kit (Gantt Chart Maker, Project Schedule Network Diagram Maker): audit harness.
//
// Holds the engine (engine.js) to an INDEPENDENT replay of the critical path
// method as the page documents it, and drives the REAL page headless.
//
//   A. CPM replay on random networks: every link type, lags and leads,
//      milestones, typed starts and deadlines. The replay iterates the link
//      inequalities to a fixed point (Bellman-Ford style, no topological
//      order), where the engine sorts first and makes one pass each way, so
//      agreement is on the maths, not on a shared implementation.
//   B. The arrow diagram on random finish-to-start networks: activity b can be
//      reached from the end of activity a exactly when a precedes b, every
//      event's earliest time is the earliest start of what leaves it, and no
//      two activities join the same two events.
//   C. Fixed cases: the A to G exercise, a missed deadline, leads and
//      finish-only links at the project start, the Finish and Duration rules,
//      phases, loops.
//   D. The Excel workbook: LibreOffice recalculates every formula (the
//      cached results blanked) and must reach the engine's schedule, the
//      stored values must be what the formulas give, and inputs changed as in
//      Excel must recalculate to the engine's schedule of the changed project.
//   E. The page: each Quick Start shows the engine's figures, the float column
//      matches, the charts draw every activity, a downloaded workbook, the
//      template and a file saved by LibreOffice open again unchanged, a CSV
//      is refused, no page errors.
//   G. Start, Finish, Duration and the links agree: on random projects every
//      typed Start and Finish is the Scheduled one, or its cell says why not
//      (and only then); a row given all three at once (paste, file, AI link)
//      is settled as the schedule reads it, the schedule unchanged; the
//      workbook's guard (its data validation and highlight, in the template
//      too) refuses exactly what the engine flags, recalculated by LibreOffice;
//      and in the page, filling every field of a row never leaves it broken.
//   F. The diagrams' layouts (arrange.js), run before D: Compact on every
//      Quick Start and on random projects, both diagrams, every shape, never
//      puts a node on another or a lane through a node, lands near the shape
//      asked for, and reads back from the project unchanged; nodes dropped
//      anywhere, or missing from a saved layout, land on free spots.
//
// Run: node project-kit/_audit/run.mjs
// (D needs LibreOffice, E Playwright's Chromium and the SheetJS CDN.)
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const PS = require('../engine.js');
const F = require('../fileio.js');
const Q = require('../presets.js');
globalThis.PSched = PS;
require('../draw.js');
const AR = require('../arrange.js');

let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  console.log((ok ? '  PASS  ' : '✗ FAIL  ') + name + (detail ? '  — ' + detail : ''));
  ok ? pass++ : fail++;
};

// A small seeded generator, so a failure can be replayed.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const P0 = PS.parseDate('2027-01-04');

/* ══ A. The critical path method, replayed ═════════════════════════════ */
// Durations in days; ES and EF are day boundaries (EF = ES + D), so a task of
// D days starting on day s finishes on day s + D - 1. A task is entered one of
// five ways: a Duration (with or without a Start), a Start and a Finish (the
// duration between them), a Finish alone (from wherever its start falls to
// that Finish), a Finish and a Duration (planned back from the Finish), or a
// milestone. A typed Start is a floor, and so is the start a Finish and a
// Duration give; with nothing before it, that start is the task's own, as if
// typed. Any other task never starts before the project start p0. A Deadline,
// on any of them, only caps the backward pass.
const anchoredStart = (a, i, links) => (a.start == null && a.finAt != null && !links.some(L => L.b === i) ? a.finAt - a.D + 1 : null);
function replay(acts, links, p0) {
  const n = acts.length;
  const ES = acts.map((a, i) => (a.start != null ? a.start : anchoredStart(a, i, links) ?? (a.finAt != null ? Math.max(a.finAt - a.D + 1, p0) : p0)));
  const EF = acts.map((a, i) => (a.fill ? Math.max(a.finish + 1, ES[i] + 1) : ES[i] + a.D));
  for (let it = 0; it < 4 * n + 4; it++) {
    let moved = false;
    for (const L of links) {
      const a = L.a, b = L.b, B = acts[b];
      if (B.fill) {
        // Its start moves with FS and SS links, its finish with FF and SF.
        if (L.type === 'FS' && EF[a] + L.lag > ES[b]) { ES[b] = EF[a] + L.lag; moved = true; }
        if (L.type === 'SS' && ES[a] + L.lag > ES[b]) { ES[b] = ES[a] + L.lag; moved = true; }
        if (L.type === 'FF' && EF[a] + L.lag > EF[b]) { EF[b] = EF[a] + L.lag; moved = true; }
        if (L.type === 'SF' && ES[a] + L.lag > EF[b]) { EF[b] = ES[a] + L.lag; moved = true; }
        if (EF[b] <= ES[b]) { EF[b] = ES[b] + 1; moved = true; }
        continue;
      }
      let need;
      if (L.type === 'FS') need = EF[a] + L.lag;
      else if (L.type === 'SS') need = ES[a] + L.lag;
      else if (L.type === 'FF') need = EF[a] + L.lag - B.D;
      else need = ES[a] + L.lag - B.D;
      if (need > ES[b]) { ES[b] = need; EF[b] = need + B.D; moved = true; }
    }
    if (!moved) break;
  }
  const D = acts.map((a, i) => EF[i] - ES[i]);
  const finish = Math.max(...EF);
  const LF = acts.map(a => (a.deadline != null ? Math.min(finish, a.deadline + 1) : finish));
  for (let it = 0; it < 4 * n + 4; it++) {
    let moved = false;
    for (const L of links) {
      const a = L.a, b = L.b, lsb = LF[b] - D[b];
      let cap;
      if (L.type === 'FS') cap = lsb - L.lag;
      else if (L.type === 'SS') cap = lsb - L.lag + D[a];
      else if (L.type === 'FF') cap = LF[b] - L.lag;
      else cap = LF[b] - L.lag + D[a];
      if (cap < LF[a]) { LF[a] = cap; moved = true; }
    }
    if (!moved) break;
  }
  return acts.map((a, i) => {
    const ls = LF[i] - D[i], tf = ls - ES[i];
    const late = a.deadline != null ? Math.max(0, (EF[i] - 1) - a.deadline) : 0;
    return { es: ES[i], ef: EF[i], ls, lf: LF[i], tf, critical: tf <= 0, late };
  }).concat([{ finish }]);
}
// A random network: links only from an earlier row to a later one, so no loop.
function randomNet(r, opts) {
  const n = 4 + Math.floor(r() * 22);
  const acts = [], links = [];
  for (let i = 0; i < n; i++) {
    const kind = r();
    const dl = () => (!opts.noDeadline && r() < 0.12 ? P0 + 5 + Math.floor(r() * 60) : null);
    if (!opts.fsOnly && kind < 0.08) {                    // a Finish alone
      acts.push({ fill: true, finish: P0 + 4 + Math.floor(r() * 50), D: null, ms: false, start: null, deadline: dl() });
      continue;
    }
    if (!opts.fsOnly && kind < 0.14) {                    // a Start and a Finish
      const s = P0 + Math.floor(r() * 20), f = s + Math.floor(r() * 12);
      acts.push({ startFinish: true, start: s, finish: f, D: f - s + 1, ms: false, deadline: dl() });
      continue;
    }
    if (!opts.noStart && kind < 0.22) {                   // a Finish and a Duration, no Start
      const D = 1 + Math.floor(r() * 14);
      acts.push({ D, ms: false, start: null, finAt: P0 + 6 + Math.floor(r() * 50), deadline: dl() });
      continue;
    }
    const ms = !opts.noMs && r() < 0.12;
    const D = ms ? 0 : 1 + Math.floor(r() * 14);
    const start = !opts.noStart && r() < 0.15 ? P0 + Math.floor(r() * 20) : null;
    const deadline = !ms && !opts.noDeadline && r() < 0.15 ? P0 + 5 + Math.floor(r() * 60) : null;
    acts.push({ D, ms, start, deadline });
  }
  const seen = {};
  for (let b = 1; b < n; b++) {
    const k = r() < 0.15 ? 0 : 1 + Math.floor(r() * 3);
    for (let j = 0; j < k; j++) {
      const a = Math.floor(r() * b);
      if (seen[a + '>' + b]) continue;
      seen[a + '>' + b] = 1;
      const type = opts.fsOnly ? 'FS' : ['FS', 'FS', 'SS', 'FF', 'SF'][Math.floor(r() * 5)];
      const lag = opts.fsOnly ? 0 : (r() < 0.6 ? 0 : Math.floor(r() * 9) - 3);
      links.push({ a, b, type, lag });
    }
  }
  return { acts, links };
}
function toProject(net) {
  return {
    v: 2, name: 'audit', start: PS.iso(P0),
    rows: net.acts.map((a, i) => ({
      id: i + 1, lvl: 0, name: 'T' + (i + 1), ms: !!a.ms, asg: [], col: false,
      dur: a.fill || a.startFinish ? null : a.D,
      start: a.start != null ? PS.iso(a.start) : '',
      finish: a.fill || a.startFinish ? PS.iso(a.finish) : a.finAt != null ? PS.iso(a.finAt) : '',
      deadline: a.deadline != null ? PS.iso(a.deadline) : '',
    })),
    links: net.links.map(L => ({ from: L.a + 1, to: L.b + 1, type: L.type, lag: L.lag })),
    res: [], nextId: net.acts.length + 1,
  };
}

console.log('\n── A. Critical path method, against an independent replay ──');
{
  let nets = 0, acts = 0, bad = [];
  for (let seed = 1; seed <= 400; seed++) {
    const net = randomNet(rng(seed), {});
    const S = PS.schedule(toProject(net), { projectStart: P0 });
    const want = replay(net.acts, net.links, P0);
    const fin = want.pop().finish;
    nets++; acts += net.acts.length;
    if (S.finish !== fin) { bad.push(`seed ${seed}: finish ${S.finish - P0} vs ${fin - P0}`); continue; }
    net.acts.forEach((a, i) => {
      const x = S.rows[i], w = want[i];
      for (const f of ['es', 'ef', 'ls', 'lf', 'tf', 'critical', 'late']) {
        if (x[f] !== w[f]) { bad.push(`seed ${seed} T${i + 1} ${f}: ${x[f]} vs ${w[f]}`); break; }
      }
    });
  }
  check('A1 earliest and latest dates, float, critical and days late match on every activity', bad.length === 0,
    bad.length ? bad.slice(0, 4).join(' | ') : `${nets} networks, ${acts} activities: every link type with lags and leads, every way of entering a task`);
  let floor = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const net = randomNet(rng(seed), {});
    const S = PS.schedule(toProject(net), { projectStart: P0 });
    net.acts.forEach((a, i) => { if (a.start == null && anchoredStart(a, i, net.links) == null && S.rows[i].es < P0) floor++; });
  }
  check('A2 no activity without a typed or planned-back Start begins before the project start', floor === 0, floor ? floor + ' do' : 'leads and FF/SF links included');
}

/* ══ B. The arrow diagram ══════════════════════════════════════════════ */
console.log('\n── B. Arrow diagram (activity on arrow) ──');
{
  let bad = [], times = [], pairs = [], nets = 0, dummies = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const net = randomNet(rng(1000 + seed), { fsOnly: true, noStart: true, noDeadline: true });
    const S = PS.schedule(toProject(net), { projectStart: P0 });
    const A = PS.aoa(S);
    nets++;
    dummies += A.arrows.filter(a => a.kind === 'dummy').length;
    const n = net.acts.length;
    // Precedence in the table, closed transitively.
    const pre = Array.from({ length: n }, () => new Array(n).fill(false));
    net.links.forEach(L => { pre[L.a][L.b] = true; });
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) if (pre[i][k]) for (let j = 0; j < n; j++) if (pre[k][j]) pre[i][j] = true;
    // Reachability among events.
    const out = {};
    A.arrows.forEach(a => { (out[a.from] = out[a.from] || []).push(a.to); });
    const reach = from => { const seen = new Set([from]), st = [from]; while (st.length) { const v = st.pop(); (out[v] || []).forEach(w => { if (!seen.has(w)) { seen.add(w); st.push(w); } }); } return seen; };
    const act = {};
    A.arrows.forEach(a => { if (a.kind === 'act') act[a.row] = a; });
    for (let i = 0; i < n && bad.length < 5; i++) {
      const r = reach(act[i].to);
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const got = r.has(act[j].from);
        if (got !== pre[i][j]) { bad.push(`seed ${1000 + seed}: T${i + 1}→T${j + 1} ${got ? 'drawn but not in the table' : 'in the table but not drawn'}`); break; }
      }
    }
    // Event times.
    A.arrows.forEach(a => {
      if (a.kind !== 'act') return;
      const x = S.rows[a.row], F0 = A.byKey[a.from], T0 = A.byKey[a.to];
      if (F0.eet !== x.es - S.p0) times.push(`seed ${1000 + seed} T${a.row + 1}: tail ${F0.eet} vs ES ${x.es - S.p0}`);
      if (T0.eet < x.ef - S.p0) times.push(`seed ${1000 + seed} T${a.row + 1}: head ${T0.eet} before EF ${x.ef - S.p0}`);
      if (F0.let > x.ls - S.p0) times.push(`seed ${1000 + seed} T${a.row + 1}: tail latest ${F0.let} after LS ${x.ls - S.p0}`);
    });
    const seenPair = {};
    A.arrows.forEach(a => { if (a.kind !== 'act') return; const k = a.from + '>' + a.to; if (seenPair[k]) pairs.push(`seed ${1000 + seed}`); seenPair[k] = 1; });
  }
  check('B1 an activity follows another in the diagram exactly when it does in the table', bad.length === 0, bad.length ? bad.slice(0, 3).join(' | ') : `${nets} networks, ${dummies} dummies`);
  check('B2 each event\'s earliest time is the earliest start of the work leaving it, and no later than its latest start', times.length === 0, times.slice(0, 3).join(' | '));
  check('B3 no two activities join the same pair of events', pairs.length === 0, pairs.slice(0, 3).join(' | '));
}

/* ══ C. Fixed cases ════════════════════════════════════════════════════ */
console.log('\n── C. Fixed cases ──');
const sched = p => PS.schedule(p, { projectStart: p.start ? PS.parseDate(p.start) : null });
const proj = (rows, links, start) => ({ v: 2, name: 't', start: start || '2027-01-04', rows: rows.map((r, i) => Object.assign({ id: i + 1, lvl: 0, name: 'T' + (i + 1), start: '', finish: '', dur: null, ms: false, asg: [], col: false }, r)), links: (links || []).map(L => ({ from: L[0], to: L[1], type: L[2] || 'FS', lag: L[3] || 0 })), res: [], nextId: rows.length + 1 });
{
  const p = Q.build('textbook'), S = sched(p), A = PS.aoa(S);
  const crit = S.acts.filter(k => S.rows[k].critical).map(k => S.rows[k].name).join('');
  const tf = S.acts.map(k => S.rows[k].name + S.rows[k].tf).join(' ');
  check('C1 A to G: 15 days, critical path A D F G, the textbook floats', S.span === 15 && crit === 'ADFG' && tf === 'A0 B1 C1 D0 E1 F0 G0', `${S.span} days, ${crit}, ${tf}`);
  check('C2 A to G as an arrow diagram: 7 events, 2 dummies', A.nodes.length === 7 && A.arrows.filter(a => a.kind === 'dummy').length === 2,
    `${A.nodes.length} events, ${A.arrows.filter(a => a.kind === 'dummy').length} dummies`);
}
{
  const S = sched(Q.build('house'));
  const w = S.rows.find(x => x.name === 'Windows and doors');
  const chain = S.rows.filter(x => !x.isParent && x.tf === -2).length;
  check('C3 a missed deadline: 2 days late, float -2 back along its chain', w.late === 2 && w.tf === -2 && PS.iso(PS.finishShown(w)) === '2027-05-19' && chain >= 9,
    `late ${w.late}, float ${w.tf}, finishes ${PS.iso(PS.finishShown(w))}, ${chain} activities at -2`);
}
{
  // Start + Duration, Start + Finish, Finish only, Finish + Duration with nothing before it.
  const S = sched(proj([
    { start: '2027-01-04', dur: 5 },
    { start: '2027-01-04', finish: '2027-01-10' },
    { finish: '2027-01-08' },
    { finish: '2027-02-12', dur: 3 },
  ]));
  const r = S.rows;
  check('C4 Start + Duration 5 from Monday 4 Jan finishes Friday 8 Jan', PS.iso(PS.finishShown(r[0])) === '2027-01-08', PS.iso(PS.finishShown(r[0])));
  check('C5 Start + Finish gives the duration, both days counted', r[1].D === 7, 'D = ' + r[1].D);
  check('C6 Finish only runs from the project start to the Finish', r[2].D === 5 && r[2].es === P0, 'D = ' + r[2].D);
  check('C7 Finish + Duration with no Start or predecessor is planned back from the Finish', PS.iso(r[3].es) === '2027-02-10' && r[3].late === 0, PS.iso(r[3].es));
}
{
  // FS link: the next day. FS+7 and a lead. SS, FF, SF.
  const S = sched(proj([
    { start: '2027-01-04', dur: 3 }, { dur: 2 }, { dur: 2 }, { dur: 4 }, { dur: 10 }, { dur: 2 },
  ], [[1, 2], [1, 3, 'FS', 7], [1, 4, 'SS', 1], [1, 5, 'FF', 0], [4, 6, 'FS', -2]]));
  const d = i => PS.iso(S.rows[i].es);
  check('C8 FS starts the day after; FS+7 a week later; SS+1 a day after the start', d(1) === '2027-01-07' && d(2) === '2027-01-14' && d(3) === '2027-01-05', [d(1), d(2), d(3)].join(', '));
  check('C9 a finish-to-finish link never pulls a task ahead of the project start', d(4) === '2027-01-04' && PS.iso(PS.finishShown(S.rows[4])) === '2027-01-13', d(4));
  check('C10 a lead (FS-2) starts before the predecessor finishes', d(5) === '2027-01-07', d(5) + ', predecessor finishes ' + PS.iso(PS.finishShown(S.rows[3])));
}
{
  // A milestone after a task sits on that task's last day.
  const S = sched(proj([{ start: '2027-01-04', dur: 5 }, { dur: 0, ms: true }], [[1, 2]]));
  check('C11 a milestone after a 5-day task falls on its last day, start and finish shown alike',
    PS.iso(PS.finishShown(S.rows[1])) === '2027-01-08' && PS.startShown(S.rows[1]) === PS.finishShown(S.rows[1]), PS.iso(PS.finishShown(S.rows[1])));
}
{
  // A phase rolls up its tasks, and a link into it holds back every task in it.
  const S = sched(proj([
    { start: '2027-01-04', dur: 4 },
    { lvl: 0, name: 'Phase' }, { lvl: 1, dur: 3 }, { lvl: 1, dur: 6, start: '2027-01-05' },
  ], [[1, 2]]));
  const ph = S.rows[1];
  check('C12 a phase spans its tasks, and an FS link into it holds both back', ph.isParent && PS.iso(S.rows[2].es) === '2027-01-08' && PS.iso(S.rows[3].es) === '2027-01-08' && ph.es === S.rows[2].es && ph.ef === S.rows[3].ef,
    `${PS.iso(ph.es)} to ${PS.iso(ph.ef - 1)}`);
}
{
  const p = proj([{ dur: 1 }, { dur: 1 }, { dur: 1 }], [[1, 2], [2, 3]]);
  const loop = PS.loopWith(p, [{ from: 3, to: 1, type: 'FS', lag: 0 }]);
  check('C13 a link that closes a loop is found, with the loop named', Array.isArray(loop) && loop.join(' ') === '1 2 3 1', loop && loop.join(' → '));
  const r = F.fromTables([['WBS', 'Task name', 'Duration (days)', 'Predecessors'], ['1', 'A', 2, '3'], ['2', 'B', 2, '1'], ['3', 'C', 2, '2']], null, null, 'loop.xlsx');
  check('C14 a loop in a file is cut where it closes, and said so', r.project.links.length === 2 && r.report.errors.some(m => /circle/i.test(m)),
    r.report.errors.filter(m => /circle/i.test(m))[0] || 'no message');
}
{
  const S = sched(Q.build('event'));
  const org = S.res.find(x => x.name === 'Organisers'), bud = S.res.find(x => x.name === 'Budget');
  check('C15 resources: Organisers over capacity on 5 days, the budget over by 1,000', org.overDays === 5 && org.peak === 3 && bud.total === 36000 && S.counts.conflicts === 2,
    `${org.overDays} days, peak ${org.peak}; budget spent ${bud.total} of 35000`);
}

{
  // Finish and Deadline apart: a Finish is where the task ends, a Deadline only the target.
  const S = sched(proj([
    { start: '2027-01-04', dur: 10 },
    { dur: 3, finish: '2027-01-08' },                     // after task 1: held to finish later than its Finish
    { dur: 3, finish: '2027-01-30' },                     // after task 1: planned back from its Finish
    { start: '2027-01-04', dur: 5, finish: '2027-01-20' }, // all three, not agreeing
    { dur: 4, deadline: '2027-01-15' },                   // after task 1: misses its deadline by 2 days
    { dur: 2, deadline: '2027-03-01' },                   // a deadline with room: float to it
  ], [[1, 2], [1, 3], [1, 5], [1, 6]]));
  const r = S.rows, warn = (i, re) => r[i].warns.some(w => w.col === 'finish' && re.test(w.msg));
  check('C16 Finish + Duration after a predecessor is a "finish no earlier than": pushed later, and said', PS.iso(PS.finishShown(r[1])) === '2027-01-16' && warn(1, /holds its finish/),
    PS.iso(PS.finishShown(r[1])));
  check('C17 Finish + Duration after a predecessor that leaves room finishes on its Finish, and is no deadline', PS.iso(PS.finishShown(r[2])) === '2027-01-30' && r[2].deadline == null && r[2].late === 0,
    PS.iso(PS.finishShown(r[2])));
  check('C18 Start, Duration and a Finish that disagrees: Start and Duration are used, and the Finish is flagged', PS.iso(PS.finishShown(r[3])) === '2027-01-08' && warn(3, /does not agree/),
    PS.iso(PS.finishShown(r[3])));
  check('C19 a Deadline never moves the task: 2 days late, float -2, and a later one gives float up to it', PS.iso(PS.finishShown(r[4])) === '2027-01-17' && r[4].late === 2 && r[4].tf === -2 && r[5].tf === S.rows[5].lf - S.rows[5].ef && r[5].late === 0,
    `late ${r[4].late}, float ${r[4].tf}`);
}
{
  // A project saved before Deadline: a Finish beside a Duration was the deadline, and still reads so.
  const old = { v: 1, name: 'old', start: '2027-01-04', nextId: 5, res: [], rows: [
    { id: 1, lvl: 0, name: 'A', start: '2027-01-04', finish: '', dur: 6, ms: false, asg: [] },
    { id: 2, lvl: 0, name: 'B', start: '', finish: '2027-01-12', dur: 4, ms: false, asg: [] },          // after A: was a deadline
    { id: 3, lvl: 0, name: 'C', start: '', finish: '2027-02-20', dur: 3, ms: false, asg: [] },          // nothing before it: planned back
    { id: 4, lvl: 0, name: 'D', start: '', finish: '2027-01-14', dur: 0, ms: true, asg: [] } ],         // milestone after B: was a deadline
    links: [{ from: 1, to: 2, type: 'FS', lag: 0 }, { from: 2, to: 4, type: 'FS', lag: 0 }] };
  const m = PS.migrateDeadline(old), S1 = sched(old), S2 = sched(m);
  const same = S1.rows.every((x, i) => ['es', 'ef', 'ls', 'lf', 'tf', 'late'].every(f => x[f] === S2.rows[i][f]));
  check('C20 an old project: a Finish beside a Duration becomes the Deadline, the plan unchanged', m.v === 2 && old.v === 1 && m.rows[1].finish === '' && m.rows[1].deadline === '2027-01-12' &&
    m.rows[2].finish === '2027-02-20' && m.rows[2].deadline === '2027-02-20' && m.rows[3].deadline === '2027-01-14' && S2.rows[1].late === 1 && same,
    m.rows.map(r => r.name + ' ' + (r.finish || '-') + '/' + (r.deadline || '-')).join(', ') + `, B ${S2.rows[1].late} d late`);
  const H = ['WBS', 'Task name', 'Start', 'Finish', 'Duration (days)', 'Predecessors'];
  const a = F.fromTables([H, ['1', 'A', '2027-01-04', '', 6, ''], ['2', 'B', '', '2027-01-12', 4, '1']], null, null, 'old.xlsx');
  const b = F.fromTables([H.concat(['Deadline']), ['1', 'A', '2027-01-04', '', 6, '', ''], ['2', 'B', '', '2027-01-12', 4, '1', '2027-01-10']], null, null, 'new.xlsx');
  check('C21 a workbook with no Deadline column reads a Finish beside a Duration as the deadline; one with it reads Finish as the finish',
    a.project.rows[1].deadline === '2027-01-12' && a.project.rows[1].finish === '' && a.report.notes.some(n => /Deadline/.test(n)) &&
    b.project.rows[1].deadline === '2027-01-10' && b.project.rows[1].finish === '2027-01-12' && b.project.v === 2,
    `old: ${a.project.rows[1].finish || '-'}/${a.project.rows[1].deadline}; new: ${b.project.rows[1].finish}/${b.project.rows[1].deadline}`);
}


/* ══ G. Start, Finish, Duration and the links agree ═══════════════════════ */
console.log('\n── G. Start, Finish, Duration and the links agree ──');
// A random task table entered every way a reader can: two of Start, Finish and Duration, all three (agreeing
// or not), a Finish alone, a milestone with or without its dates; links of every type with lags and leads.
function typedNet(seed) {
  const r = rng(seed), n = 2 + Math.floor(r() * 7), T4 = ['FS', 'SS', 'FF', 'SF'], rows = [], links = [];
  for (let i = 0; i < n; i++) {
    const row = { id: i + 1, lvl: 0, name: 'T' + (i + 1), start: '', finish: '', deadline: '', dur: null, ms: false, asg: [] };
    const s = P0 + Math.floor(r() * 25), d = Math.floor(r() * 9), mode = Math.floor(r() * 8);
    if (mode === 0) { row.start = PS.iso(s); row.dur = d; }
    else if (mode === 1) row.dur = d;
    else if (mode === 2) { row.start = PS.iso(s); row.finish = PS.iso(s + Math.floor(r() * 9) - 1); }
    else if (mode === 3) row.finish = PS.iso(s + 6);
    else if (mode === 4) { row.finish = PS.iso(s + 6); row.dur = d; }
    else if (mode === 5) { row.start = PS.iso(s); row.dur = d; row.finish = PS.iso(s + Math.max(d, 1) - 1 + (r() < 0.5 ? 0 : Math.floor(r() * 5) - 2)); }
    else if (mode === 6) { row.ms = true; row.dur = 0; if (r() < 0.6) row.start = PS.iso(s); if (r() < 0.3) row.finish = PS.iso(s + Math.floor(r() * 2)); }
    else { row.start = PS.iso(s); row.finish = PS.iso(s + 3); row.dur = 4; }
    if (row.dur === 0) row.ms = true;
    if (r() < 0.15) row.deadline = PS.iso(s + 10);
    rows.push(row);
    const k = r() < 0.75 ? 1 + Math.floor(r() * 2) : 0;
    for (let j = 0; j < k && i > 0; j++) {
      const a = Math.floor(r() * i) + 1;
      if (!links.some(L => L.from === a && L.to === i + 1)) links.push({ from: a, to: i + 1, type: T4[Math.floor(r() * 4)], lag: Math.floor(r() * 7) - 3 });
    }
  }
  return { v: 2, rows, links, res: [] };
}
{
  let nets = 0, tasks = 0, silent = [], false_ = [], span = [], broken = [], who = [];
  for (let seed = 1; seed <= 3000; seed++) {
    const p = typedNet(seed), S = PS.schedule(p, { projectStart: P0, today: P0 });
    nets++;
    S.acts.forEach(k => {
      tasks++;
      const x = S.rows[k], row = p.rows[k];
      const on = col => S.problems.filter(q => q.row === k && q.col === col);
      if (x.ef - x.es !== x.D || (x.D > 0 && PS.finishShown(x) - PS.startShown(x) + 1 !== x.D)) span.push(seed + ':' + x.code);
      const ts = row.start ? PS.parseDate(row.start) : null, tf = row.finish ? PS.parseDate(row.finish) : null;
      // A typed Start the schedule does not keep says so on its cell, and one it keeps says nothing of being held.
      if (ts != null && PS.startShown(x) !== ts && !on('start').length) silent.push(seed + ':' + x.code + ' start');
      if (ts != null && PS.startShown(x) === ts && on('start').some(q => q.kind === 'held')) false_.push(seed + ':' + x.code + ' start');
      if (tf != null && PS.finishShown(x) !== tf && !on('finish').length) silent.push(seed + ':' + x.code + ' finish');
      if (tf != null && PS.finishShown(x) === tf && on('finish').some(q => q.kind === 'held')) false_.push(seed + ':' + x.code + ' finish');
      // "Does not agree" is about the three fields themselves: said exactly when they disagree.
      if (!!PS.agreeRow(JSON.parse(JSON.stringify(row))) !== on('finish').some(q => q.kind === 'agree')) false_.push(seed + ':' + x.code + ' agree');
      if (typeof row.dur === 'number' && !x.ms && x.D !== row.dur) silent.push(seed + ':' + x.code + ' dur');
      on('start').filter(q => q.kind === 'held').forEach(q => {
        const drv = x.preds.filter(e => e.slack === 0 || (e.type === 'FS' && S.rows[e.a].ef + e.lag === x.es)).map(e => S.rows[e.a].code);
        if (!drv.some(c => q.msg.startsWith(c + ' ') || q.msg.startsWith(c + '(') || q.msg.startsWith(c))) who.push(seed + ':' + x.code + ' ' + q.msg.slice(0, 40));
      });
    });
    S.links.forEach(e => { if (e.slack < 0) broken.push(seed + ':' + S.rows[e.a].code + e.type + S.rows[e.b].code); });
  }
  check('G1 every link holds, and every task\'s Finish less its Start is its Duration', !broken.length && !span.length, `${nets} projects, ${tasks} tasks` + (broken.length || span.length ? ': ' + broken.concat(span).slice(0, 4).join(', ') : ''));
  check('G2 a typed Start or Finish that is not the Scheduled one is flagged on its cell, never in silence', !silent.length, silent.slice(0, 5).join(', ') || 'held by a link, or all three typed and disagreeing');
  check('G3 a typed date the schedule keeps is never flagged as held, and "does not agree" is said exactly when the three fields disagree', !false_.length, false_.slice(0, 5).join(', '));
  check('G4 a held Start names the predecessor that holds it', !who.length, who.slice(0, 3).join(' | '));
}
{
  // agreeRow: a row given all three that disagree keeps Start and Duration; the schedule is the one it was.
  let settled = 0, changed = [], kept = [], twice = [];
  for (let seed = 1; seed <= 1500; seed++) {
    const p = typedNet(seed), before = PS.schedule(p, { projectStart: P0, today: P0 });
    const q = JSON.parse(JSON.stringify(p)), was = JSON.stringify(q.rows);
    q.rows.forEach((r, i) => {
      const a = PS.agreeRow(r);
      if (a) { settled++; if (p.rows[i].finish === '' || r.finish !== '') changed.push(seed); }
      else if (JSON.stringify(r) !== JSON.stringify(p.rows[i])) kept.push(seed);
    });
    if (q.rows.some(r => PS.agreeRow(JSON.parse(JSON.stringify(r))))) twice.push(seed);
    const after = PS.schedule(q, { projectStart: P0, today: P0 });
    const sig = S => S.acts.map(k => [S.rows[k].es, S.rows[k].ef, S.rows[k].tf, S.rows[k].late].join(',')).join('|');
    if (sig(before) !== sig(after)) changed.push(seed);
    if (after.problems.some(x => x.kind === 'agree')) twice.push(seed);
    void was;
  }
  check('G5 a row given Start, Finish and Duration that disagree keeps Start and Duration, and every date, float and lateness stays as it was',
    !changed.length && !kept.length && !twice.length && settled > 100, `${settled} rows settled` + (changed.length + kept.length + twice.length ? ': ' + changed.concat(kept, twice).slice(0, 5).join(', ') : ', none left disagreeing'));
  const H = ['WBS', 'Task name', 'Start', 'Finish', 'Duration (days)', 'Predecessors', 'Deadline'];
  const f = F.fromTables([H, ['1', 'A', '2027-01-04', '2027-01-12', 5, '', ''], ['2', 'B', '2027-01-04', '2027-01-08', 5, '', ''], ['3', 'C', '', '2027-01-20', 3, '1', '']], null, null, 'all-three.xlsx');
  const rw = f.project.rows;
  check('G6 a workbook row with all three disagreeing opens with the Finish cleared and said; one that agrees, or lacks one, is read as typed',
    rw[0].finish === '' && rw[0].dur === 5 && rw[1].finish === '2027-01-08' && rw[2].finish === '2027-01-20' && f.report.warns.some(m => /Row 2: the Finish, 12 Jan 2027, did not agree/.test(m)),
    f.report.warns.join(' | ').slice(0, 160));
}

/* ══ F. The diagrams' layouts ═══════════════════════════════════════════ */
console.log('\n── F. Diagram layouts: Compact, dragged nodes, saved layouts ──');
{
  const FITS = { '1:1': 1, '4:3': 4 / 3, '16:9': 16 / 9, '21:9': 21 / 9 };
  const r = rng(707);
  let n = 0, overlaps = [], through = [], trips = [], drops = [], lost = [], off = [];
  const nearQS = [];
  function layouts(P, tag, qs) {
    const S = PS.schedule(P, { projectStart: P0 });
    if (!S.acts.length) return;
    for (const kind of ['arrow', 'node']) {
      const A = kind === 'arrow' ? PS.aoa(S) : PS.aon(S);
      for (const gran of kind === 'arrow' ? ['day', 'month'] : ['day']) {
        const geo = AR.geo(kind, A, gran), K = AR.keys(kind, A, S);
        for (const fit in FITS) {
          n++;
          const L = AR.compact(A, S, kind, FITS[fit], geo), where = `${tag} ${kind} ${gran} ${fit}`;
          const ov = AR.overlaps(L, geo), cr = AR.crossings(L, A, geo);
          if (ov.length) overlaps.push(where + ': ' + ov[0]);
          if (cr.length) through.push(where + ': ' + cr[0]);
          const miss = Math.abs(Math.log(AR.shape(L, geo) / FITS[fit]));
          if (qs) nearQS.push(miss);
          const lay = AR.record(L, K), L2 = AR.build(A, S, kind, JSON.parse(JSON.stringify(lay)), geo);
          if (!Object.keys(L.V).every(k => Math.abs(L.V[k].x - L2.V[k].x) < 1 && Math.abs(L.V[k].y - L2.V[k].y) < 1) ||
              !L2.chains.every((c, i) => c.length === L.chains[i].length)) trips.push(where);
          // Nodes dropped anywhere (even off the top left): each on a free spot, the drawing back to its margin.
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
          // A saved layout that has lost half its nodes (the links changed since): all placed, none on another.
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
  check(`F1 Compact never puts a node on another (${n} layouts)`, !overlaps.length, overlaps.slice(0, 3).join('; '));
  check('F2 no lane or straight run of an arrow passes through a node it does not join', !through.length, through.slice(0, 3).join('; '));
  check('F3 on the Quick Starts, Compact lands within 25% of the shape asked for, in 3 of 4 cases', nearQS[Math.floor(nearQS.length * 0.75)] < Math.log(1.25),
    'worst three-quarters within ' + Math.round((Math.exp(nearQS[Math.floor(nearQS.length * 0.75)]) - 1) * 100) + '%');
  check('F4 a layout written into the project draws back exactly as it was made', !trips.length, trips.slice(0, 3).join('; '));
  check('F5 nodes dropped anywhere land on free spots, none on another', !drops.length, drops.slice(0, 3).join('; '));
  check('F6 after a drop the drawing sits against its top left margin', !off.length, off.slice(0, 3).join('; '));
  check('F7 nodes missing from a saved layout are placed, clear of the rest', !lost.length, lost.slice(0, 3).join('; '));
}

/* ══ D. The Excel workbook, recalculated by a real spreadsheet ═════════ */
// The workbook's calculated columns are formulas. LibreOffice opens each file
// with every cached result blanked, recalculates it, and its answers must be
// the engine's. Then inputs are changed as a reader would in Excel (the
// formulas stay as written) and the recalculated file must match the engine
// run on the changed project.
console.log('\n── D. Excel workbook, recalculated in LibreOffice ──');
// A random project with phases, every way of entering a task, every link type,
// and links into and out of phases.
function randomProject(r) {
  const n = 5 + Math.floor(r() * 26), rows = [];
  let lvl = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) { const u = r(); if (u < 0.22 && lvl < 3) lvl++; else if (u < 0.45 && lvl > 0) lvl--; }
    rows.push({ id: i + 1, lvl, name: 'R' + (i + 1), start: '', finish: '', deadline: '', dur: null, ms: false, asg: [], col: false });
  }
  const day = (lo, span) => PS.iso(P0 + lo + Math.floor(r() * span));
  rows.forEach((row, i) => {
    if (i + 1 < n && rows[i + 1].lvl > row.lvl) return;          // a phase
    const k = r();
    if (k < 0.12) {                                                 // a milestone, three ways
      row.dur = 0; row.ms = r() < 0.6; if (row.ms && r() < 0.25) row.dur = 3;
      if (r() < 0.3) row.start = day(0, 30);
      if (r() < 0.35) row.finish = day(5, 60);
      if (r() < 0.3) row.deadline = day(5, 60);
    } else if (k < 0.22) row.finish = day(5, 60);                    // a Finish alone
    else if (k < 0.30) { const s0 = Math.floor(r() * 20); row.start = PS.iso(P0 + s0); row.finish = PS.iso(P0 + s0 + Math.floor(r() * 12)); }
    else if (k < 0.33) { /* nothing entered: one day */ }
    else {                                                           // a Duration, with a Start, a Finish, both or neither
      row.dur = 1 + Math.floor(r() * 14);
      if (r() < 0.2) row.start = day(0, 25);
      if (r() < 0.22) row.finish = row.start && r() < 0.5 ? PS.iso(PS.parseDate(row.start) + row.dur - 1) : day(5, 60);
    }
    if (r() < 0.2) row.deadline = day(5, 60);                        // a Deadline, on any kind of task
  });
  const ol = PS.outline(rows), under = (i, j) => { for (let q = ol.parent[j]; q >= 0; q = ol.parent[q]) if (q === i) return true; return false; };
  const links = [], seen = {};
  for (let b = 1; b < n; b++) {
    const k = r() < 0.25 ? 0 : 1 + Math.floor(r() * 2);
    for (let j = 0; j < k; j++) {
      const a = Math.floor(r() * b);
      if (seen[a + '>' + b] || under(a, b) || under(b, a)) continue;
      seen[a + '>' + b] = 1;
      links.push({ from: a + 1, to: b + 1, type: ['FS', 'FS', 'SS', 'FF', 'SF'][Math.floor(r() * 5)], lag: r() < 0.6 ? 0 : Math.floor(r() * 9) - 3 });
    }
  }
  const p = { v: 2, name: 'Random', start: r() < 0.75 ? PS.iso(P0) : '', rows, links, res: [], nextId: n + 1 };
  if (!p.start && !rows.some(x => x.start)) { const lf = rows.findIndex((x, i) => !(i + 1 < n && rows[i + 1].lvl > x.lvl)); rows[lf].start = PS.iso(P0 + 2); }
  // Costs and progress, drawn apart so the schedule above is as it always was: Man and Machine at a unit price
  // (or none), Money amounts, and a % complete on some tasks. Some projects have no cost at all, so they weigh by days.
  const r2 = rng(Math.floor(r() * 1e9)), k0 = r2();
  if (k0 > 0.25) {
    const price = () => (r2() < 0.2 ? undefined : Math.round(20 + r2() * 600) / (r2() < 0.3 ? 4 : 1));
    p.res = [{ id: n + 1, name: 'Crew', type: 'man', cap: 6, price: k0 < 0.4 ? undefined : price(), from: '', to: '' },
             { id: n + 2, name: 'Rig', type: 'machine', cap: 2, price: k0 < 0.4 ? undefined : price(), from: '', to: '' },
             { id: n + 3, name: 'Budget', type: 'money', cap: null, from: '', to: '' }];
    p.nextId = n + 4;
    rows.forEach((row, i) => {
      if (i + 1 < n && rows[i + 1].lvl > row.lvl) return;
      if (r2() < 0.5) row.asg.push({ r: n + 1, q: r2() < 0.3 ? null : 1 + Math.floor(r2() * 4) });
      if (r2() < 0.25) row.asg.push({ r: n + 2, q: r2() < 0.5 ? null : 0.5 });
      if (k0 > 0.6 && r2() < 0.3) row.asg.push({ r: n + 3, q: Math.round(r2() * 9000) });
    });
  }
  rows.forEach((row, i) => {
    if (i + 1 < n && rows[i + 1].lvl > row.lvl) return;
    if (r2() < 0.55) row.pct = r2() < 0.3 ? 100 : Math.round(r2() * 1000) / 10;
  });
  // Actual dates, drawn after everything else, so the projects above are as they always were: some tasks
  // started, some done, some (as a reader may leave them) not agreeing with their % complete.
  rows.forEach((row, i) => {
    if (i + 1 < n && rows[i + 1].lvl > row.lvl) return;
    const k = r2();
    if (k < 0.35) { const s0 = Math.floor(r2() * 30); row.aStart = PS.iso(P0 + s0); if (r2() < 0.6) row.aFinish = PS.iso(P0 + s0 + Math.floor(r2() * 15)); }
    else if (k < 0.45) row.aFinish = PS.iso(P0 + Math.floor(r2() * 40));
  });
  return p;
}
// What a reader might change in Excel: durations, starts, finishes, deadlines, milestones, the resources a
// task uses (an amount changed, one added, one taken off), % complete, unit prices, the project start.
function editInExcel(p, r) {
  const q = JSON.parse(JSON.stringify(p)), ol = PS.outline(q.rows);
  q.rows.forEach((row, i) => {
    if (ol.isParent[i] || r() > 0.35) return;
    const k = r();
    if (k < 0.25) row.dur = 1 + Math.floor(r() * 20);
    else if (k < 0.37) row.start = row.start ? '' : PS.iso(P0 + Math.floor(r() * 30));
    else if (k < 0.49) row.finish = row.finish ? '' : PS.iso(P0 + 5 + Math.floor(r() * 60));
    else if (k < 0.58) row.deadline = row.deadline ? '' : PS.iso(P0 + 5 + Math.floor(r() * 60));
    else if (k < 0.68) row.ms = !row.ms;
    else if (k < 0.75) row.dur = 0;
    else if (k < 0.81) row.dur = null;
    else if (k < 0.93 && q.res.length) {
      const res = q.res[Math.floor(r() * q.res.length)], a = row.asg.find(x => x.r === res.id);
      if (a && r() < 0.4) row.asg = row.asg.filter(x => x !== a);
      else if (a) a.q = res.type === 'money' ? Math.round(r() * 7000) : r() < 0.3 ? null : Math.round(r() * 40) / 4;
      else row.asg.push({ r: res.id, q: res.type === 'money' ? Math.round(r() * 7000) : r() < 0.3 ? null : 1 + Math.floor(r() * 3) });
    }
    else row.pct = row.pct == null ? Math.round(r() * 100) : undefined;
  });
  q.res.forEach(x => { if (x.type !== 'money' && r() < 0.3) x.price = Math.round(r() * 300); });
  q.start = q.start && r() < 0.6 ? PS.iso(PS.parseDate(q.start) + Math.floor(r() * 9) - 4) : PS.iso(P0 - 2);
  return q;
}
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
// A value as LibreOffice prints it: a date (MM/DD/YYYY) as Excel's day number.
function loValue(s) {
  let m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (m) return PS.parseDate(m[3] + '-' + m[1] + '-' + m[2]) + 25569;
  if (s === 'TRUE' || s === 'FALSE') return s === 'TRUE';
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}
const ser = d => d + 25569;
// The calculated columns, by the keys template.js gives them, then a phase's % complete (a formula on a phase only).
const KEYS = ['sStart', 'sFinish', 'dUsed', 'tf', 'ff', 'crit', 'late', 'cost', 'wt', 'pct'];
function expected(S) {
  return S.rows.map(x => x.isParent
    ? [ser(x.es), ser(x.ef - 1), x.ef - x.es, x.tf, '', x.critical ? 'Yes' : 'No', x.late || 0, x.cost, x.weight * 100, x.pct]
    : [ser(PS.startShown(x)), ser(PS.finishShown(x)), x.D, x.tf, x.ff, x.critical ? 'Yes' : 'No', x.late || 0, x.cost, x.weight * 100, x.pctIn == null ? '' : x.pctIn]);
}
function summary(S) {
  return [ser(S.start), ser(S.finish - 1), S.span, S.acts.length, S.counts.critical, S.counts.late, ser(S.p0),
    S.cost, S.acts.reduce((t, k) => t + Math.max(0, S.rows[k].D), 0), S.weightBy === 'cost' ? 'Cost' : 'Duration', S.pct];
}
// Equal, or for a figure worked out in floating point, equal to 9 significant digits (LibreOffice prints 15).
const near = (a, b) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)));
function blanked(files) {
  return files.map(f => /worksheets/.test(f.name)
    ? { name: f.name, text: f.text.replace(/(<f(?: [^>]*)?>[^<]*<\/f>)<v>[^<]*<\/v>/g, '$1').replace(/ t="(str|b)"(><f[ >])/g, '$2') } : f);
}
function formulas(files) { return files.filter(f => /worksheets/.test(f.name)).map(f => (f.text.match(/<f(?: [^>]*)?>[^<]*<\/f>/g) || []).join('')).join('|'); }
function cached(files, sheet) {
  const out = {}, t = files.find(f => f.name === 'xl/worksheets/sheet' + sheet + '.xml').text;
  for (const m of t.matchAll(/<c r="([A-Z]+\d+)"(?: s="\d+")?(?: t="(\w+)")?><f(?: [^>]*)?>[^<]*<\/f>(?:<v>([^<]*)<\/v>)?<\/c>/g)) {
    out[m[1]] = m[2] === 'b' ? m[3] === '1' : m[2] === 'str' ? (m[3] || '') : Number(m[3]);
  }
  return out;
}
const { execFileSync } = await import('node:child_process');
const { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync } = await import('node:fs');
const { tmpdir } = await import('node:os');
let soffice = null;
for (const c of ['/usr/bin/soffice', '/usr/local/bin/soffice', '/Applications/LibreOffice.app/Contents/MacOS/soffice']) if (existsSync(c)) { soffice = c; break; }
const WORK = mkdtempSync(join(tmpdir(), 'psched-audit-'));
function recalc(named) {
  // named: { base: files }. LibreOffice recalculates every formula on load and writes each sheet as CSV.
  const prof = join(WORK, 'profile'), out = join(WORK, 'out-' + Math.random().toString(36).slice(2));
  mkdirSync(join(prof, 'user'), { recursive: true });
  writeFileSync(join(prof, 'user', 'registrymodifications.xcu'), '<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    '<item oor:path="/org.openoffice.Office.Calc/Formula/Load"><prop oor:name="OOXMLRecalcMode" oor:op="fuse"><value>0</value></prop></item></oor:items>');
  const paths = Object.keys(named).map(b => { const f = join(WORK, b + '.xlsx'); writeFileSync(f, F.zip(named[b])); return f; });
  execFileSync(soffice, ['-env:UserInstallation=file://' + prof, '--headless', '--convert-to', 'csv:Text - txt - csv (StarCalc):44,34,76,1,,0,false,true,false,false,false,-1', '--outdir', out].concat(paths), { stdio: 'ignore', timeout: 600000 });
  const res = {};
  for (const b of Object.keys(named)) {
    const rd = s => { const f = join(out, b + '-' + s + '.csv'); return existsSync(f) ? parseCsv(readFileSync(f, 'utf8')).map(r => r.map(loValue)) : null; };
    res[b] = { act: rd('Activities'), proj: rd('Project') };
  }
  return res;
}
function compare(S, got, label, bad) {
  if (!got.act || !got.proj) { bad.push(label + ': LibreOffice wrote nothing'); return; }
  const want = expected(S), order = Object.keys(F.COL);
  for (let i = 0; i < want.length; i++) {
    const row = got.act[i + 1] || [];
    for (let c = 0; c < KEYS.length; c++) {
      const j = order.indexOf(KEYS[c]);
      if (!near(row[j], want[i][c])) { bad.push(`${label} row ${i + 2} ${F.COL[KEYS[c]]}: ${row[j]} vs ${want[i][c]}`); return; }
    }
  }
  const sw = summary(S);
  for (let k = 0; k < sw.length; k++) if (!near((got.proj[k + 4] || [])[1], sw[k])) { bad.push(`${label} Project!B${k + 5}: ${(got.proj[k + 4] || [])[1]} vs ${sw[k]}`); return; }
}
if (!soffice) check('D0 LibreOffice is installed, to recalculate the workbook', false, 'not found: install LibreOffice to run D');
else {
  const sets = {};
  Q.keys.forEach(k => { sets['qs-' + k] = Q.build(k); });
  sets.template = F.template();
  for (let seed = 1; seed <= 150; seed++) sets['r' + seed] = randomProject(rng(7000 + seed));
  const named = {}, S0 = {};
  for (const b of Object.keys(sets)) { S0[b] = sched(sets[b]); named[b] = blanked(F.xlsxFiles(sets[b], S0[b])); }
  const got = recalc(named), bad = [];
  let rowsChecked = 0;
  for (const b of Object.keys(sets)) { compare(S0[b], got[b], b, bad); rowsChecked += S0[b].rows.length; }
  check('D1 every calculated column, recalculated from its formulas, is the engine\'s schedule', bad.length === 0,
    bad.length ? bad.slice(0, 3).join(' | ') : `${Object.keys(sets).length} workbooks, ${rowsChecked} rows: 4 Quick Starts, the template, 150 random projects with phases, costs and % complete`);
  // The values each formula carries, for an app that shows them without recalculating.
  const bad3 = [];
  for (const b of Object.keys(sets)) {
    const files = F.xlsxFiles(sets[b], S0[b]), c1 = cached(files, 1), c3 = cached(files, 3);
    const g = got[b];
    for (const ref of Object.keys(c1)) {
      const m = /^([A-Z]+)(\d+)$/.exec(ref), col = m[1].split('').reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1, row = +m[2] - 1;
      const lo = (g.act[row] || [])[col], mine = c1[ref];
      if (!near(lo, mine) && !(lo === '' && mine === '')) { bad3.push(`${b} Activities!${ref}: carries ${mine}, recalculates to ${lo}`); break; }
    }
    for (const ref of Object.keys(c3)) {
      const row = +ref.slice(1) - 1, lo = (g.proj[row] || [])[1];
      if (!near(lo, c3[ref])) { bad3.push(`${b} Project!${ref}: carries ${c3[ref]}, recalculates to ${lo}`); break; }
    }
  }
  check('D2 the value stored with every formula, the hidden working included, is what it recalculates to', bad3.length === 0, bad3.slice(0, 3).join(' | '));
  // Changed in Excel: the same formulas, new inputs.
  const named2 = {}, S2 = {}, same = [];
  for (let seed = 1; seed <= 120; seed++) {
    const b = 'r' + ((seed - 1) % 150 + 1), q = editInExcel(sets[b], rng(9000 + seed)), k = 'e' + seed;
    S2[k] = sched(q);
    const before = F.xlsxFiles(sets[b], S0[b]), after = F.xlsxFiles(q, S2[k]);
    if (formulas(before) !== formulas(after)) same.push(k);
    named2[k] = blanked(after);
  }
  check('D3 the formulas do not depend on what is typed, so editing the inputs in Excel keeps them', same.length === 0, same.length ? same.slice(0, 5).join(', ') : '120 edited projects, formulas identical to the originals');
  const got2 = recalc(named2), bad2 = [];
  for (const k of Object.keys(named2)) compare(S2[k], got2[k], k, bad2);
  check('D4 durations, starts, finishes, deadlines, milestones, the Resources each task uses, % complete, unit prices and the project start changed in Excel recalculate to the engine\'s new schedule, costs and progress', bad2.length === 0,
    bad2.length ? bad2.slice(0, 3).join(' | ') : '120 projects edited and recalculated');
  // A Resources cell typed in Excel the way people do: any case, spaces, ; for , and thousands commas.
  // The template's "Agree the scope" (5 days, Team at 400 a day) typed as "team [3]; Budget[1,500], Nobody"
  // costs 3 x 5 x 400 + 1,500 = 7,500, Nobody (not on the Resources sheet) nothing.
  const tf = blanked(F.xlsxFiles(F.template())), s1 = tf.find(f => f.name === 'xl/worksheets/sheet1.xml');
  const typed = s1.text.replace('>Team[2]</t>', '>team [3]; Budget[1,500], Nobody</t>');
  const got5 = typed !== s1.text ? recalc({ typed: tf.map(f => f === s1 ? { name: f.name, text: typed } : f) }).typed : null;
  const costAt = F.COL.cost.split('').reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  const c5 = got5 && got5.act ? (got5.act[2] || [])[costAt] : null;
  check('D5 a task\'s Cost reads its Resources cell as typed in Excel: any case, spaces, ; or , between, 1,500 as a thousand and a half, an unknown name as nothing',
    c5 === 7500, 'Cost ' + c5 + ', expected 7500');
}

/* ══ G (with LibreOffice). The workbook's own guard ═══════════════════════
   The data validation on Start, Finish and Duration (and the amber highlight
   of the same rule), as written into the template and every workbook, is
   taken from a written workbook and recalculated by LibreOffice on random
   rows: it must refuse exactly the rows the engine flags as disagreeing. */
console.log('\n── G7. The workbook guard on Start, Finish and Duration ──');
if (!soffice) check('G7 LibreOffice is available', false, 'not installed');
else {
  const tp = F.template(), ts = PS.schedule(tp, { projectStart: PS.parseDate(tp.start) });
  const sheet = F.xlsxFiles(tp, ts).find(f => /worksheets\/sheet1\.xml$/.test(f.name)).text;
  const un = t => t.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const dvs = [...sheet.matchAll(/<dataValidation type="custom"[^>]*error="([^"]*)"[^>]*sqref="([^"]*)"><formula1>([^<]*)<\/formula1>/g)].map(m => ({ msg: un(m[1]), sqref: m[2], f: un(m[3]) }));
  const cf = un((sheet.match(/<cfRule type="expression" dxfId="3" priority="1"><formula>([^<]*)<\/formula>/) || [])[1] || '');
  const C = F.COL, row0 = PS.parseDate('2027-03-01');
  const covers = k => dvs.some(d => d.sqref.split(' ').some(r => r.startsWith(C[k] + '2:')));
  const r = rng(4242), cases = [];
  for (let i = 0; i < 400; i++) {
    const s = r() < 0.85 ? row0 + Math.floor(r() * 10) : null, f = r() < 0.85 ? row0 + Math.floor(r() * 14) : null;
    const dv = [null, 0, 1, 2, 3, 4, 5, 7, 2.4][Math.floor(r() * 9)], ms = r() < 0.2;
    cases.push({ s, f, dv, ms });
  }
  // The engine's verdict on the row alone: its fields disagree (or a Finish before its Start).
  const truth = cases.map(c => {
    const row = { id: 1, lvl: 0, name: 'A', start: c.s == null ? '' : PS.iso(c.s), finish: c.f == null ? '' : PS.iso(c.f), deadline: '', dur: c.dv, ms: c.ms || c.dv === 0, asg: [] };
    const S = PS.schedule({ v: 2, rows: [row], links: [], res: [] }, { projectStart: row0, today: row0 });
    return S.problems.some(q => q.col === 'finish' && (q.kind === 'agree' || /before Start/.test(q.msg)));
  });
  // Rows laid out in the workbook's own columns, from row 2, the guard's formula in column A.
  const width = Math.max(...['start', 'finish', 'dur', 'ms'].map(k => C[k].charCodeAt(0) - 64));
  const lines = [new Array(width).fill('h').join(',')];
  const formula = cf.replace(/^NOT\(([\s\S]*)\)$/, '$1');
  cases.forEach((c, i) => {
    const cells = new Array(width).fill(''), at = k => C[k].charCodeAt(0) - 65, dt = d => { const y = PS.ymd(d); return '"=DATE(' + y.y + ',' + y.m + ',' + y.d + ')"'; };
    if (c.s != null) cells[at('start')] = dt(c.s);
    if (c.f != null) cells[at('finish')] = dt(c.f);
    if (c.dv != null) cells[at('dur')] = String(c.dv);
    if (c.ms) cells[at('ms')] = 'Yes';
    cells[0] = '"=' + formula.replace(/\$([A-Z]+)2\b/g, '$$$1' + (i + 2)).replace(/"/g, '""') + '"';
    lines.push(cells.join(','));
  });
  const csv = join(WORK, 'guard.csv'), out = join(WORK, 'guard-out');
  writeFileSync(csv, lines.join('\n') + '\n');
  execFileSync(soffice, ['-env:UserInstallation=file://' + join(WORK, 'profile'), '--headless', '--infilter=CSV:44,34,76,1,,0,false,false,true,false,false,-1',
    '--convert-to', 'csv:Text - txt - csv (StarCalc):44,34,76', '--outdir', out, csv], { stdio: 'ignore', timeout: 120000 });
  const res = existsSync(join(out, 'guard.csv')) ? parseCsv(readFileSync(join(out, 'guard.csv'), 'utf8')).slice(1).map(x => String(x[0]).trim()) : [];
  const off = [];
  cases.forEach((c, i) => { const ok = /^(1|TRUE)$/i.test(res[i]); if (ok === truth[i]) off.push(JSON.stringify(c) + ' → ' + res[i]); });
  check('G7 the workbook\'s guard on Start, Finish and Duration (in the template too) refuses exactly the rows the engine flags, recalculated by LibreOffice',
    res.length === cases.length && !off.length && covers('start') && covers('finish') && covers('dur') && dvs.every(d => !/errorStyle/.test(d.msg)),
    res.length !== cases.length ? 'LibreOffice gave ' + res.length + ' of ' + cases.length + ' rows' : off.length ? off.slice(0, 3).join(' | ') : `${cases.length} rows, ${truth.filter(Boolean).length} refused, on Start, Finish and Duration`);
  check('G8 the guard\'s formulas and messages fit Excel\'s 255 characters, and it refuses rather than warns',
    dvs.length === 2 && dvs.every(d => d.f.length <= 255 && d.msg.length <= 255) && /errorStyle="stop"[^>]*errorTitle="Start, Finish and Duration"/.test(sheet),
    dvs.map(d => d.f.length + '/' + d.msg.length).join(', '));
}

/* ══ P. Progress in the workbook ══════════════════════════════════════════
   Actual start, Actual finish and % complete: the amber flag the workbook
   gives a row whose three disagree, recalculated by LibreOffice on random
   rows, must mark exactly the rows the tool settles when it opens the file
   (PSched.agreeProgress); opening a workbook settles them, an AI link's
   rows do not; and Excel's green triangles are off on every sheet. */
console.log('\n── P. Progress in the workbook ──');
{
  const tp = F.template(), files = F.xlsxFiles(tp), sheets = files.filter(f => /worksheets\/sheet\d+\.xml$/.test(f.name));
  const quiet = sheets.filter(f => /<ignoredErrors><ignoredError sqref="A1:[A-Z]+\d+" formula="1" formulaRange="1" unlockedFormula="1" emptyCellReference="1" numberStoredAsText="1"\/><\/ignoredErrors><\/worksheet>$/.test(f.text));
  const first = sheets[0].text.match(/<ignoredError sqref="A1:([A-Z]+)(\d+)"/) || [];
  check('P1 every sheet turns off Excel\'s "Inconsistent formula" and other green triangles, over every column and the rows the dropdowns reach, last in the sheet as Excel requires',
    quiet.length === sheets.length && first[1] === F.COL[Object.keys(F.COL).pop()] && +first[2] >= 1000, quiet.length + ' of ' + sheets.length + ' sheets, Activities to ' + first[1] + first[2]);
  const C = F.COL, Hd = ['WBS', 'Task name', 'Actual start', 'Actual finish', '% complete', 'Duration (days)'];
  const settled = F.fromTables([Hd, ['1', 'A', '', '2027-01-08', 60, 5], ['2', 'B', '', '', 100, 3], ['3', 'C', '', '', 40, 2]], null, [['Project start', '2027-01-04']], 'p.xlsx', { settleProgress: true });
  const left = F.fromTables([Hd, ['1', 'A', '', '2027-01-08', 60, 5]], null, [['Project start', '2027-01-04']], 'p.xlsx', { legacyFinish: true });
  const sr = settled.project.rows.map(r => [r.aStart || '', r.aFinish || '', r.pct]);
  check('P2 a workbook opened in the tool has its progress made to agree, an Actual finish winning, missing dates from the schedule, and says which rows; an AI link\'s rows load as written',
    JSON.stringify(sr) === JSON.stringify([['2027-01-04', '2027-01-08', 100], ['2027-01-04', '2027-01-06', 100], ['2027-01-04', '', 40]]) &&
      settled.report.warns.some(w => /^Row 2: an Actual finish means the task is done/.test(w)) && settled.report.notes.some(w => /^Row 3: 100% complete with no Actual finish/.test(w)) &&
      left.project.rows[0].pct === 60 && !left.project.rows[0].aStart,
    JSON.stringify(sr) + ' | ' + settled.report.warns.concat(settled.report.notes).join(' | '));
  // Phases in the workbook: the earliest Actual start under them, the latest Actual finish once all are done.
  const ph = { v: 2, name: 'Ph', start: '2027-01-04', nextId: 9, res: [], links: [],
    rows: [{ id: 1, lvl: 0, name: 'P', asg: [] }, { id: 2, lvl: 1, name: 'A', dur: 3, aStart: '2027-01-05', aFinish: '2027-01-07', pct: 100, asg: [] },
           { id: 3, lvl: 1, name: 'Q', asg: [] }, { id: 4, lvl: 2, name: 'B', dur: 2, aStart: '2027-01-04', pct: 50, asg: [] }, { id: 5, lvl: 2, name: 'C', dur: 2, asg: [] }] };
  const s1 = F.xlsxFiles(ph).find(f => f.name === 'xl/worksheets/sheet1.xml').text;
  const val = (k, row) => { const m = s1.match(new RegExp('<c r="' + C[k] + row + '"[^>]*><f>[^<]*</f><v>([^<]*)</v>')); return m ? m[1] : null; };
  check('P3 a phase\'s Actual start is the earliest of its tasks\', its Actual finish blank until every task under it has one',
    val('aStart', 2) === String(PS.parseDate('2027-01-04') + 25569) && val('aFinish', 2) === '' && val('aStart', 4) === String(PS.parseDate('2027-01-04') + 25569) && val('aFinish', 4) === '',
    [val('aStart', 2), val('aFinish', 2), val('aStart', 4), val('aFinish', 4)].join(', '));
  if (!soffice) check('P4 LibreOffice is available', false, 'not installed');
  else {
    const sheet = F.xlsxFiles(tp).find(f => /worksheets\/sheet1\.xml$/.test(f.name)).text;
    const un = t => t.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
    const m = sheet.match(/<conditionalFormatting sqref="([^"]*)"><cfRule type="expression" dxfId="3" priority="4"><formula>([^<]*)<\/formula>/) || [];
    const sq = m[1] || '', cf = un(m[2] || '');
    const covers = k => sq.split(' ').some(r => r.startsWith(C[k] + '2:'));
    const r = rng(5151), row0 = PS.parseDate('2027-03-01'), cases = [];
    for (let i = 0; i < 400; i++) {
      const as = r() < 0.5 ? row0 + Math.floor(r() * 12) : null, af = r() < 0.5 ? row0 + Math.floor(r() * 12) : null;
      const pct = [null, 0, 0, 25, 60, 99.5, 100, 100][Math.floor(r() * 8)];
      cases.push({ as, af, pct, leaf: r() < 0.85 ? 1 : r() < 0.5 ? 0 : '' });
    }
    // The tool's verdict: opening the row would change it. A phase (Leaf 0) never is.
    const truth = cases.map(c => {
      if (c.leaf === 0) return false;
      const row = { id: 1, lvl: 0, name: 'A', start: PS.iso(row0), dur: 4, asg: [] };
      if (c.as != null) row.aStart = PS.iso(c.as);
      if (c.af != null) row.aFinish = PS.iso(c.af);
      if (c.pct != null) row.pct = c.pct;
      const S = PS.schedule({ v: 2, rows: [row], links: [], res: [] }, { projectStart: row0 });
      return PS.agreeProgress(row, S.rows[0], null).length > 0;
    });
    const at = k => k.split('').reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    const width = Math.max(...['aStart', 'aFinish', 'pct', 'leaf'].map(k => at(C[k]))) + 1;
    const lines = [new Array(width).fill('h').join(',')];
    cases.forEach((c, i) => {
      const cells = new Array(width).fill(''), dt = d => { const y = PS.ymd(d); return '"=DATE(' + y.y + ',' + y.m + ',' + y.d + ')"'; };
      if (c.as != null) cells[at(C.aStart)] = dt(c.as);
      if (c.af != null) cells[at(C.aFinish)] = dt(c.af);
      if (c.pct != null) cells[at(C.pct)] = String(c.pct);
      if (c.leaf !== '') cells[at(C.leaf)] = String(c.leaf);
      cells[0] = '"=' + cf.replace(/\$([A-Z]+)2\b/g, '$$$1' + (i + 2)).replace(/"/g, '""') + '"';
      lines.push(cells.join(','));
    });
    const csv = join(WORK, 'progress.csv'), out = join(WORK, 'progress-out');
    writeFileSync(csv, lines.join('\n') + '\n');
    execFileSync(soffice, ['-env:UserInstallation=file://' + join(WORK, 'profile'), '--headless', '--infilter=CSV:44,34,76,1,,0,false,false,true,false,false,-1',
      '--convert-to', 'csv:Text - txt - csv (StarCalc):44,34,76', '--outdir', out, csv], { stdio: 'ignore', timeout: 120000 });
    const res = existsSync(join(out, 'progress.csv')) ? parseCsv(readFileSync(join(out, 'progress.csv'), 'utf8')).slice(1).map(x => String(x[0]).trim()) : [];
    const off = [];
    cases.forEach((c, i) => { const on = /^(1|TRUE)$/i.test(res[i]); if (on !== truth[i]) off.push(JSON.stringify(c) + ' → ' + res[i]); });
    check('P4 the workbook marks amber exactly the rows whose Actual start, Actual finish and % complete the tool settles on opening, recalculated by LibreOffice, never a phase',
      cf && res.length === cases.length && !off.length && covers('aStart') && covers('aFinish') && covers('pct'),
      !cf ? 'no rule found' : res.length !== cases.length ? 'LibreOffice gave ' + res.length + ' of ' + cases.length + ' rows' : off.length ? off.slice(0, 3).join(' | ') : `${cases.length} rows, ${truth.filter(Boolean).length} amber`);
  }
}

/* ══ E. The page ═══════════════════════════════════════════════════════ */
console.log('\n── E. The page ──');
let pw = null;
try { pw = require('playwright'); } catch (e) { try { pw = require('/opt/node22/lib/node_modules/playwright'); } catch (e2) {} }
if (!pw) check('E0 Playwright is available', false, 'not installed');
else {
  const browser = await pw.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  // Stub the CDN scripts (ads, analytics, the coffee widget), but let the Excel reader load.
  await page.route(/^https?:\/\//, route => /cdnjs\.cloudflare\.com\/ajax\/libs\/xlsx\//.test(route.request().url())
    ? route.continue() : route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await page.addInitScript(() => { try { if (!sessionStorage.getItem('audit-cleared')) { localStorage.clear(); sessionStorage.setItem('audit-cleared', '1'); } ['psched-tour-v1-seen', 'gantt-tour-v1-seen', 'network-tour-v1-seen'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} });
  const GANTT = pathToFileURL(join(HERE, '..', '..', 'gantt-chart-maker', 'index.html')).href;
  const NET = pathToFileURL(join(HERE, '..', '..', 'network-diagram-maker', 'index.html')).href;
  const net = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  net.on('pageerror', e => errors.push('network: ' + String(e)));
  await net.route(/^https?:\/\//, route => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await net.addInitScript(() => { try { ['gantt-tour-v1-seen', 'network-tour-v1-seen'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {} });
  await net.goto(NET, { waitUntil: 'load' });
  await net.waitForFunction(() => !!window.PSApp);
  await page.goto(GANTT, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.PSApp);
  for (const key of Q.keys) {
    const S = sched(Q.build(key));
    await page.click(`.quick-start-btn[data-preset="${key}"]`);
    await page.waitForTimeout(150);
    const got = await page.evaluate(() => ({
      finish: document.getElementById('mFinish').textContent, span: document.getElementById('mSpan').textContent,
      crit: document.getElementById('mCrit').textContent, late: document.getElementById('mLate').textContent, res: document.getElementById('mRes').textContent,
      floats: Array.from(document.querySelectorAll('#sheetBody tr[data-k]')).map(tr => tr.querySelector('[data-o="tf"]').textContent),
    }));
    const want = { finish: PS.fmt(S.finish - 1), span: S.span + ' days', crit: S.counts.critical + ' of ' + S.counts.activities, late: String(S.counts.late), res: String(S.counts.conflicts) };
    const kpi = Object.keys(want).every(k => got[k] === want[k]);
    check(`E1 ${key}: the summary shows the engine's finish, length, critical count, deadlines and conflicts`, kpi, kpi ? `${got.finish}, ${got.span}, ${got.crit}` : JSON.stringify(got).slice(0, 200));
    const floats = S.rows.map(x => (x.tf == null ? '' : String(x.tf)));
    check(`E2 ${key}: the Total float column matches the engine row by row`, JSON.stringify(got.floats) === JSON.stringify(floats), got.floats.join(','));
    await page.evaluate(() => PSApp.setView('gantt'));
    const bars = await page.evaluate(() => document.querySelectorAll('#ganttSvg .g-hit').length);
    await net.click(`.quick-start-btn[data-preset="${key}"]`);
    await net.waitForTimeout(150);
    await net.evaluate(() => PSApp.setView('arrow'));
    const nodes = await net.evaluate(() => document.querySelectorAll('#arrowSvg .a-node').length);
    await net.evaluate(() => PSApp.setView('node'));
    const boxes = await net.evaluate(() => document.querySelectorAll('#nodeSvg .n-hit, #nodeSvg .n-node').length);
    const ev = await net.evaluate(() => document.getElementById('mEvents').textContent);
    const A = PS.aoa(S), dm = A.arrows.filter(e => e.kind === 'dummy').length;
    check(`E3 ${key}: the Gantt chart has a row for every task and phase, the arrow diagram every event, the node diagram every activity`, bars === S.rows.length && nodes === A.nodes.length && boxes >= S.counts.activities && ev === A.nodes.length + ' · ' + dm, `${bars} rows, ${nodes} events, ${boxes} boxes, ${ev}`);
    await page.evaluate(() => PSApp.setView('table'));
  }
  // Weekly: the float column is in weeks.
  await page.click('.quick-start-btn[data-preset="textbook"]');
  await page.evaluate(() => { const s = document.getElementById('scaleSel'); s.value = 'week'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  const wk = await page.evaluate(() => ({ unit: document.getElementById('floatUnit').textContent, b: document.querySelectorAll('#sheetBody [data-o="tf"]')[1].textContent, span: document.getElementById('mSpan').textContent }));
  check('E4 Weekly shows float and length in weeks, still counted from days', wk.unit === 'weeks' && wk.span === '2.1 weeks' && wk.b === '0.1', JSON.stringify(wk));
  await page.evaluate(() => { const s = document.getElementById('scaleSel'); s.value = 'day'; s.dispatchEvent(new Event('change', { bubbles: true })); });

  // Files: what the page downloads opens again as the same project.
  const shape = () => page.evaluate(() => { const S = PSApp.schedule(); return { finish: S.finish, crit: S.counts.critical, late: S.counts.late, res: S.counts.conflicts,
    rows: S.rows.map(x => [x.code, x.name, x.es, x.ef, x.tf].join('|')).join(';'), links: PSApp.project().links.length, nres: PSApp.project().res.length }; });
  const grab = async sel => {
    const dl = page.waitForEvent('download');
    await page.click(sel);
    const d = await dl, name = d.suggestedFilename(), dir = mkdtempSync(join(WORK, 'dl-')), path = join(dir, name);
    writeFileSync(path, readFileSync(await d.path()));
    await page.waitForTimeout(700);
    await page.keyboard.press('Escape');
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
    await page.click(`.quick-start-btn[data-preset="${key}"]`);
    await page.waitForTimeout(120);
    const before = await shape(), f = await grab('#downloadBtn');
    await page.click('.quick-start-btn[data-preset="' + (key === 'textbook' ? 'house' : 'textbook') + '"]');
    const r = await open(f.path), after = await shape();
    files.push({ key, ok: JSON.stringify(before) === JSON.stringify(after) && !/bad|warn/.test(r.cls) && /\.xlsx$/.test(f.name), r: r.title, f });
  }
  check('E6 every Quick Start downloads as an .xlsx and opens again as the same project and schedule', files.every(x => x.ok),
    files.filter(x => !x.ok).map(x => x.key + ': ' + x.r).join(' | ') || files.map(x => x.f.name).join(', '));
  const tpl = await grab('#templateBtn'), tr = await open(tpl.path), tshape = await shape();
  check('E7 the template downloads as an .xlsx and opens with no errors', /\.xlsx$/.test(tpl.name) && !/bad|warn/.test(tr.cls) && tshape.rows.split(';').length === 8, tpl.name + ': ' + tr.title);
  if (soffice) {
    // The same workbook after LibreOffice has opened and saved it (shared strings, compressed parts).
    const house = files.find(x => x.key === 'house').f.path, out = join(WORK, 'resaved');
    mkdirSync(out, { recursive: true });
    const src = join(WORK, 'house-download.xlsx');
    writeFileSync(src, readFileSync(house));
    execFileSync(soffice, ['-env:UserInstallation=file://' + join(WORK, 'profile'), '--headless', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', out, src], { stdio: 'ignore', timeout: 120000 });
    await page.click('.quick-start-btn[data-preset="house"]');
    const before = await shape();
    await page.click('.quick-start-btn[data-preset="textbook"]');
    const r = await open(join(out, 'house-download.xlsx')), after = await shape();
    check('E8 a workbook saved again by a spreadsheet app opens as the same project', JSON.stringify(before) === JSON.stringify(after), r.title);
  }
  {
    const csv = join(WORK, 'old.csv');
    writeFileSync(csv, 'WBS,Task name,Duration (days)\n1,A,2\n');
    await page.click('.quick-start-btn[data-preset="software"]');
    const before = await shape(), r = await open(csv), after = await shape();
    check('E9 a CSV file is refused with a clear message, and the project is left as it was', /Nothing was loaded/.test(r.title) && JSON.stringify(before) === JSON.stringify(after), r.title);
  }
  const xmlBad = await page.evaluate(() => PSFile.xlsxFiles(PSPresets.build('house')).filter(f => {
    const d = new DOMParser().parseFromString(f.text, 'application/xml');
    return d.getElementsByTagName('parsererror').length > 0;
  }).map(f => f.name));
  check('E10 every part of the workbook is well-formed XML', xmlBad.length === 0, xmlBad.join(', ') || 'content types, relationships, workbook, 4 sheets, styles');
  check('E5 no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  // G9-G13: filling a row's fields in the table never leaves Start, Finish and Duration at odds.
  {
    await page.evaluate(() => { PSApp.setView('table'); PSApp.load({ v: 2, name: 'Guards', start: '2027-01-04', nextId: 10, res: [],
      rows: [{ id: 1, lvl: 0, name: 'A', start: '2027-01-04', finish: '', deadline: '', dur: 5, ms: false, asg: [] },
             { id: 2, lvl: 0, name: 'B', start: '', finish: '', deadline: '', dur: 3, ms: false, asg: [] }],
      links: [{ from: 1, to: 2, type: 'FS', lag: 0 }] }); });
    const put = (k, f, v, ev) => page.evaluate(([k, f, v, ev]) => {
      const el = document.querySelector('#sheetBody tr[data-k="' + k + '"] [data-f="' + f + '"]');
      el.focus(); el.value = v; el.dispatchEvent(new Event(ev, { bubbles: true })); el.blur();
    }, [k, f, v, ev]);
    const state = () => page.evaluate(() => {
      const P = PSApp.project(), S = PSApp.schedule(), n = document.getElementById('sheetNote');
      return { rows: P.rows.map(r => ({ start: r.start, finish: r.finish, dur: r.dur })), D: S.rows.map(x => x.D), es: S.rows.map(x => x.es),
        note: n.hidden ? '' : n.textContent, warnB: document.querySelector('#sheetBody tr[data-k="1"] td[data-c="start"]').classList.contains('is-warn') };
    });
    await put(0, 'finish', '2027-01-10', 'change'); await page.waitForTimeout(200);
    let g = await state();
    check('G9 a Finish typed beside a Start and a Duration clears the Duration, which then runs from Start to Finish, and says so',
      g.rows[0].dur == null && g.rows[0].finish === '2027-01-10' && g.D[0] === 7 && /Duration is now 7 days/.test(g.note), JSON.stringify(g.rows[0]) + ' ' + g.note.slice(0, 60));
    await put(0, 'dur', 'x', 'input'); await page.waitForTimeout(300);
    const half = (await state()).rows[0];
    await put(0, 'dur', '4', 'input'); await page.waitForTimeout(300);
    g = await state();
    check('G10 a Duration typed beside both dates clears the Finish, which then follows it; one half typed (not yet a number) clears nothing',
      half.finish === '2027-01-10' && g.rows[0].dur === 4 && g.rows[0].finish === '' && g.D[0] === 4, 'half typed: ' + JSON.stringify(half) + '; then ' + JSON.stringify(g.rows[0]));
    await put(0, 'finish', '2027-01-01', 'change'); await page.waitForTimeout(200);
    g = await state();
    check('G11 a Finish typed before the Start moves the Start back, keeping the task\'s days, never a Finish before its Start',
      g.rows[0].start === '2026-12-29' && g.rows[0].finish === '2027-01-01' && g.D[0] === 4 && /Start moved to 29 Dec 2026, keeping its 4 days/.test(g.note), JSON.stringify(g.rows[0]) + ' ' + g.note.slice(0, 80));
    // A now runs 29 Dec to 1 Jan; B, after it, starts on the project start, 4 Jan. A Start typed on B is the lag of
    // its link, never a date of its own; one before the project start cannot be, and the link is left as it was.
    await put(1, 'start', '2027-01-06', 'change'); await page.waitForTimeout(200);
    g = await state();
    const lagB = await page.evaluate(() => PSApp.project().links[0].lag);
    check('G12 a Start typed on a task with a predecessor becomes the lag of the link that sets it, said in words, the Start left blank',
      g.rows[1].start === '' && lagB === 4 && g.es[1] === PS.parseDate('2027-01-06') && /^2 starts 4 days after 1 finishes\./.test(g.note) && !g.warnB, 'lag ' + lagB + ' ' + JSON.stringify(g.rows[1]) + ' ' + g.note.slice(0, 120));
    await put(1, 'start', '2026-12-30', 'change'); await page.waitForTimeout(200);
    g = await state();
    const lagB2 = await page.evaluate(() => PSApp.project().links[0].lag);
    check('G12b one typed before the project start goes as early as it can, the lead it cannot take given back, and says why',
      g.rows[1].start === '' && lagB2 === 2 && g.es[1] === PS.parseDate('2027-01-04') && /cannot start before 4 Jan 2027, the project start/.test(g.note), 'lag ' + lagB2 + ' ' + g.note.slice(0, 120));
    // A block pasted from a spreadsheet: Start, Finish and Duration that disagree.
    await page.evaluate(() => {
      const el = document.querySelector('#sheetBody tr[data-k="0"] [data-f="start"]'), dt = new DataTransfer();
      dt.setData('text/plain', '2027-01-04\t2027-01-20\t5');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await page.waitForTimeout(200);
    g = await state();
    check('G13 a pasted row whose Start, Finish and Duration disagree keeps Start and Duration, the Finish cleared and said',
      g.rows[0].start === '2027-01-04' && g.rows[0].finish === '' && g.rows[0].dur === 5 && /did not agree with the Start and Duration/.test(g.note), JSON.stringify(g.rows[0]) + ' ' + g.note.slice(0, 100));
  }
  // G16: a project opened with a Start or Finish beside predecessors (a file, a Share or AI link, an old cache)
  // keeps what it says, as it was saved and scheduled. That date typed a day later and back by the reader, on
  // each such row, becomes the row's Duration and the lag of its link: the row keeps no date of its own, and no scheduled
  // date moves (a milestone may move a successor a day: one typed on a morning, a link ends the day before).
  {
    const nets = [];
    for (let seed = 1; seed <= 200; seed++) nets.push(typedNet(seed));
    const r = await page.evaluate(nets => {
      const PS = window.PSched, out = { changed: [], moved: [], kept: [], held: [], retyped: 0 };
      const shown = S => S.rows.map(x => x.isParent || x.es == null ? '' : PS.startShown(x) + ':' + PS.finishShown(x));
      const fields = P => JSON.stringify(P.rows.map(r => [r.start, r.finish, r.dur]).concat(P.links.map(L => [L.type, L.lag])));
      nets.forEach((p, i) => {
        p.start = '2027-01-04';
        const ref = PS.schedule(JSON.parse(JSON.stringify(p)), { projectStart: PS.parseDate(p.start) }), before = shown(ref);
        PSApp.load(p);
        let S = PSApp.schedule(), P = PSApp.project();
        const was = fields(P);
        let after = shown(S);
        before.forEach((b, k) => { if (b !== after[k]) out.moved.push('load ' + (i + 1) + ':' + S.rows[k].code + ' ' + b + '→' + after[k]); });
        if (was !== fields(JSON.parse(JSON.stringify(p)))) out.changed.push(i + 1);
        if (i >= 80) return;
        // Retype each linked row's Start (its Finish where it has only that), in schedule order.
        S.order.slice().forEach(k => {
          S = PSApp.schedule(); P = PSApp.project();
          const x = S.rows[k], row = P.rows[k];
          if (x.isParent || !x.preds.length || !row.start === !row.finish || x.ms) return;   // one date of the two
          if ((row.start && PS.parseDate(row.start) == null) || (row.finish && PS.parseDate(row.finish) == null)) return;
          const f = row.start ? 'start' : 'finish', day = f === 'start' ? PS.startShown(x) : PS.finishShown(x), b = shown(S);
          if (!document.querySelector('#sheetBody tr[data-k="' + k + '"] [data-f="' + f + '"]')) return;
          // A day later, then back: the same date typed over itself changes nothing.
          const type = v => { const e = document.querySelector('#sheetBody tr[data-k="' + k + '"] [data-f="' + f + '"]'); e.focus(); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); e.blur(); };
          type(PS.iso(day + 1)); type(PS.iso(day));
          out.retyped++;
          S = PSApp.schedule(); P = PSApp.project(); after = shown(S);
          b.forEach((v, j) => {
            if (v === after[j]) return;
            const succOfMs = S.rows[j].preds.some(q => S.rows[q] && S.rows[q].ms);
            if (!succOfMs) out.moved.push((i + 1) + ':' + S.rows[j].code + ' after ' + x.code + ' ' + v + '→' + after[j]);
          });
          if (P.rows[k].start || P.rows[k].finish) out.kept.push((i + 1) + ':' + x.code);
          out.held.push(...S.problems.filter(q => q.kind === 'held' && q.row === k).map(q => (i + 1) + ':' + x.code));
        });
      });
      return out;
    }, nets);
    check('G16 a project opened with dates beside predecessors keeps them as saved, every date where it was',
      !r.changed.length && !r.moved.filter(m => m.startsWith('load')).length, (r.changed.slice(0, 4).join(', ') + ' ' + r.moved.filter(m => m.startsWith('load')).slice(0, 3).join(', ')).trim() || '200 random projects');
    check('G16b the date typed a day later and back on each linked row becomes its Duration and the lag of its link, no scheduled date moving',
      r.retyped > 20 && !r.moved.filter(m => !m.startsWith('load')).length && !r.kept.length && !r.held.length,
      (r.moved.filter(m => !m.startsWith('load')).concat(r.kept, r.held).slice(0, 4).join(', ')) || r.retyped + ' rows retyped in 80 projects');
  }
  // G14-G15: dragging a bar on the Gantt chart keeps its typed dates true, where a link already holds it.
  {
    await page.evaluate(() => { PSApp.load({ v: 2, name: 'Drag', start: '2027-01-04', nextId: 10, res: [],
      rows: [{ id: 1, lvl: 0, name: 'A', start: '2027-01-04', finish: '', deadline: '', dur: 5, ms: false, asg: [] },
             { id: 2, lvl: 0, name: 'B', start: '2027-01-02', finish: '2027-01-03', deadline: '', dur: null, ms: false, asg: [] },
             { id: 3, lvl: 0, name: 'C', start: '', finish: '2027-01-05', deadline: '', dur: 2, ms: false, asg: [] }],
      links: [{ from: 1, to: 2, type: 'FS', lag: 0 }, { from: 1, to: 3, type: 'FS', lag: 0 }] }); PSApp.setView('gantt'); });
    await page.selectOption('#scaleSel', 'day').catch(() => {});
    await page.waitForTimeout(250);
    const bar = k => page.evaluate(k => {
      const el = [...document.querySelectorAll('#ganttSvg [data-k="' + k + '"]')].find(e => !e.classList.contains('g-hit') && e.tagName === 'rect');
      const r = el.getBoundingClientRect(); return { x0: r.left, x1: r.right, y: r.top + r.height / 2 };
    }, k);
    const drag = async (x, y, dx) => { await page.mouse.move(x, y); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(x + dx * i / 6, y); await page.mouse.up(); await page.waitForTimeout(250); };
    const sch = () => page.evaluate(() => PSApp.schedule().rows.map(x => [x.es, x.D]));
    const b0 = await bar(1), ppd = (b0.x1 - b0.x0) / 2;
    await drag(b0.x1 - 2, b0.y, 2 * ppd);
    let g = await sch();
    check('G14 a bar held later by a link and stretched 2 days takes exactly those days, from where it is (Start + Finish rows no longer count from the Start typed)',
      g[1][0] === PS.parseDate('2027-01-09') && g[1][1] === 4, PS.iso(g[1][0]) + ', ' + g[1][1] + ' days');
    const c0 = await bar(2);
    await drag((c0.x0 + c0.x1) / 2, c0.y, ppd);
    g = await sch();
    check('G15 a bar planned back from its Finish, held later by a link, moves the day it is dragged (not from the Finish typed)',
      g[2][0] === PS.parseDate('2027-01-10') && g[2][1] === 2, PS.iso(g[2][0]) + ', ' + g[2][1] + ' days');
    await page.evaluate(() => PSApp.setView('table'));
  }
  await browser.close();
}

console.log(`\nproject-kit audit: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
