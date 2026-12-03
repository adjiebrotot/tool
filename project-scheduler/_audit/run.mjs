// Project Scheduler: audit harness.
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
//   D. Files: a CSV written and read back schedules the same.
//   E. The page: each Quick Start shows the engine's figures, the float column
//      matches, the charts draw every activity, no page errors.
//
// Run: node project-scheduler/_audit/run.mjs   (E needs Playwright's Chromium)
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const PS = require('../engine.js');
const F = require('../fileio.js');
const Q = require('../presets.js');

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
// D days starting on day s finishes on day s + D - 1. A task with a Start
// typed keeps it as a floor. One with a Finish and a Duration and nothing
// before it is planned back from that Finish, as if that start were typed.
// Any other task never starts before the project start p0.
const anchoredStart = (a, i, links) => (a.start == null && a.deadline != null && !links.some(L => L.b === i) ? a.deadline - a.D + 1 : null);
function replay(acts, links, p0) {
  const n = acts.length;
  const ES = acts.map((a, i) => (a.start != null ? a.start : anchoredStart(a, i, links) ?? p0));
  const EF = () => ES.map((s, i) => s + acts[i].D);
  for (let it = 0; it < n + 2; it++) {
    let moved = false;
    const ef = EF();
    for (const L of links) {
      const a = L.a, b = L.b, d = acts[b].D;
      let need;
      if (L.type === 'FS') need = ef[a] + L.lag;
      else if (L.type === 'SS') need = ES[a] + L.lag;
      else if (L.type === 'FF') need = ef[a] + L.lag - d;
      else need = ES[a] + L.lag - d;
      if (need > ES[b]) { ES[b] = need; moved = true; }
    }
    if (!moved) break;
  }
  const ef = EF();
  const finish = Math.max(...ef);
  const LF = acts.map(a => (a.deadline != null ? Math.min(finish, a.deadline + 1) : finish));
  for (let it = 0; it < n + 2; it++) {
    let moved = false;
    for (const L of links) {
      const a = L.a, b = L.b, da = acts[a].D, lsb = LF[b] - acts[b].D;
      let cap;
      if (L.type === 'FS') cap = lsb - L.lag;
      else if (L.type === 'SS') cap = lsb - L.lag + da;
      else if (L.type === 'FF') cap = LF[b] - L.lag;
      else cap = LF[b] - L.lag + da;
      if (cap < LF[a]) { LF[a] = cap; moved = true; }
    }
    if (!moved) break;
  }
  return acts.map((a, i) => {
    const ls = LF[i] - a.D, tf = ls - ES[i];
    const late = a.deadline != null ? Math.max(0, (ef[i] - 1) - a.deadline) : 0;
    return { es: ES[i], ef: ef[i], ls, lf: LF[i], tf, critical: tf <= 0, late };
  }).concat([{ finish }]);
}
// A random network: links only from an earlier row to a later one, so no loop.
function randomNet(r, opts) {
  const n = 4 + Math.floor(r() * 22);
  const acts = [], links = [];
  for (let i = 0; i < n; i++) {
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
    v: 1, name: 'audit', start: PS.iso(P0),
    rows: net.acts.map((a, i) => ({
      id: i + 1, lvl: 0, name: 'T' + (i + 1), ms: a.ms, asg: [], col: false, dur: a.D,
      start: a.start != null ? PS.iso(a.start) : '',
      finish: a.deadline != null ? PS.iso(a.deadline) : '',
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
    bad.length ? bad.slice(0, 4).join(' | ') : `${nets} networks, ${acts} activities, all four link types with lags and leads`);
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
const proj = (rows, links, start) => ({ v: 1, name: 't', start: start || '2027-01-04', rows: rows.map((r, i) => Object.assign({ id: i + 1, lvl: 0, name: 'T' + (i + 1), start: '', finish: '', dur: null, ms: false, asg: [], col: false }, r)), links: (links || []).map(L => ({ from: L[0], to: L[1], type: L[2] || 'FS', lag: L[3] || 0 })), res: [], nextId: rows.length + 1 });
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
  check('C7 Finish + Duration with no Start or predecessor is planned back from the deadline', PS.iso(r[3].es) === '2027-02-10' && r[3].late === 0, PS.iso(r[3].es));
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
  const text = 'WBS,Task name,Duration (days),Predecessors\n1,A,2,3\n2,B,2,1\n3,C,2,2\n';
  const r = F.readCsvText(text, 'loop.csv');
  check('C14 a loop in a file is cut where it closes, and said so', r.project.links.length === 2 && r.report.errors.some(m => /circle/i.test(m)),
    r.report.errors.filter(m => /circle/i.test(m))[0] || 'no message');
}
{
  const S = sched(Q.build('event'));
  const org = S.res.find(x => x.name === 'Organisers'), bud = S.res.find(x => x.name === 'Budget');
  check('C15 resources: Organisers over capacity on 5 days, the budget over by 1,000', org.overDays === 5 && org.peak === 3 && bud.total === 36000 && S.counts.conflicts === 2,
    `${org.overDays} days, peak ${org.peak}; budget spent ${bud.total} of 35000`);
}

/* ══ D. Files ══════════════════════════════════════════════════════════ */
console.log('\n── D. Files ──');
{
  const bad = [];
  let n = 0;
  for (const key of Q.keys) {
    const p = Q.build(key), S = sched(p);
    const r = F.readCsvText(F.writeCsv(p, S), key + '.csv'), S2 = sched(r.project);
    n++;
    const same = S2.finish === S.finish && S2.counts.critical === S.counts.critical && S2.counts.late === S.counts.late && S2.counts.conflicts === S.counts.conflicts &&
      S.rows.every((x, i) => S2.rows[i] && S2.rows[i].code === x.code && S2.rows[i].es === x.es && S2.rows[i].tf === x.tf);
    if (!same || r.report.errors.length) bad.push(key + (r.report.errors.length ? ': ' + r.report.errors[0] : ''));
  }
  for (let seed = 1; seed <= 60; seed++) {
    const p = toProject(randomNet(rng(5000 + seed), {})), S = sched(p);
    const r = F.readCsvText(F.writeCsv(p, S), 'r.csv'), S2 = sched(r.project);
    n++;
    if (!S.rows.every((x, i) => S2.rows[i].es === x.es && S2.rows[i].ef === x.ef && S2.rows[i].tf === x.tf)) bad.push('seed ' + (5000 + seed));
  }
  check('D1 every Quick Start and 60 random projects read back from CSV with the same schedule', bad.length === 0, bad.length ? bad.slice(0, 3).join(' | ') : n + ' files');
  const tpl = F.template(), St = sched(tpl), rt = F.readCsvText(F.writeCsv(tpl, St), 't.csv');
  check('D2 the template reads back with no errors and no conflicts', !rt.report.errors.length && sched(rt.project).counts.conflicts === 0, rt.report.errors.join(' | '));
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
  // Stub the CDN scripts (ads, analytics, the coffee widget); keep the page's own.
  await page.route(/^https?:\/\//, route => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await page.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('psched-tour-v1-seen', '1'); } catch (e) {} });
  await page.goto(pathToFileURL(join(HERE, '..', 'index.html')).href, { waitUntil: 'load' });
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
    await page.evaluate(() => PSApp.setView('arrow'));
    const nodes = await page.evaluate(() => document.querySelectorAll('#arrowSvg .a-node').length);
    const A = PS.aoa(S);
    check(`E3 ${key}: the Gantt chart has a row for every task and phase, the arrow diagram every event`, bars === S.rows.length && nodes === A.nodes.length, `${bars} rows, ${nodes} events`);
    await page.evaluate(() => PSApp.setView('table'));
  }
  // Weekly: the float column is in weeks.
  await page.click('.quick-start-btn[data-preset="textbook"]');
  await page.evaluate(() => { const s = document.getElementById('scaleSel'); s.value = 'week'; s.dispatchEvent(new Event('change', { bubbles: true })); });
  const wk = await page.evaluate(() => ({ unit: document.getElementById('floatUnit').textContent, b: document.querySelectorAll('#sheetBody [data-o="tf"]')[1].textContent, span: document.getElementById('mSpan').textContent }));
  check('E4 Weekly shows float and length in weeks, still counted from days', wk.unit === 'weeks' && wk.span === '2.1 weeks' && wk.b === '0.1', JSON.stringify(wk));
  check('E5 no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await browser.close();
}

console.log(`\nproject-scheduler audit: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
