// S-Curve Generator: audit harness.
//
// Holds the engine (sc-engine.js) to an INDEPENDENT replay of the maths the
// page documents, checks the Project Scheduler import against the shared
// template, and drives the REAL page headless.
//
//   A. The spread profiles: each runs from 0 to 1, never falls, the bell is
//      symmetric, and a task's day shares add to 1.
//   B. Simple mode on random tables: nominal and overall, per period and
//      cumulative, and Task % × weight, replayed with plain running sums; the
//      actual line stops at the last actual; earned schedule in periods. Then
//      the documented figures of the Quick Starts.
//   C. Detailed mode on random WBS tables, replayed in closed form: a task's
//      planned running total at the end of day D is its value × F((D − s + 1) / n)
//      for its profile F, its actual one its actual × the share of its actual
//      days gone. Dates are counted with JavaScript's Date, not the Project
//      Scheduler's day numbers. Periods, the status date figures, earned
//      schedule, Overall % readings. Then the fit-out and house figures.
//   D. The project file (the template the three project tools share): a workbook its own writer makes opens with
//      no changes and keeps every task's dates; a template changed (sheet
//      renamed, headings moved down, a heading renamed, columns reordered)
//      reaches the writer and this import alike with no change to this tool;
//      a sheet that does not match is refused naming each missing column.
//   E. The page: SEO tags and JSON-LD, each Quick Start shows the engine's
//      figures in the cards, the table and the chart, a downloaded Project
//      Scheduler workbook imports, a mismatched one is refused, no page errors.
//
// Run: node s-curve-generator/_audit/run.mjs
// (D and E need SheetJS, fetched once from cdnjs with curl; E needs Playwright.)
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOOL = join(HERE, '..');
const PSDIR = join(TOOL, '..', 'project-kit');
const require = createRequire(import.meta.url);
const SC = require('../sc-engine.js');
const QS = require('../presets.js');

let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  console.log((ok ? '  PASS  ' : '✗ FAIL  ') + name + (detail ? '  ' + detail : ''));
  ok ? pass++ : fail++;
};
const near = (a, b, tol = 1e-6) => a == null || b == null ? a === b : Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// Dates, independently: whole UTC days from an ISO date.
const DAY = 86400000;
const dn = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY;
const iso = (d) => new Date(d * DAY).toISOString().slice(0, 10);
const F = {
  even: x => x, front: x => 1 - (1 - x) ** 2, back: x => x * x, bell: x => 3 * x * x - 2 * x * x * x
};
const clip = (x) => Math.max(0, Math.min(1, x));

/* ══ A. The profiles ═══════════════════════════════════════════════════ */
console.log('\n── A. The spread profiles ──');
{
  let bad = [];
  for (const p of SC.PROFILES) {
    const f = SC.PROFILE_F[p];
    if (!near(f(0), 0) || !near(f(1), 1)) bad.push(p + ' ends');
    for (let i = 0; i < 200; i++) { const x = i / 200; if (f(x + 1 / 200) < f(x) - 1e-12) bad.push(p + ' falls at ' + x); if (!near(f(x), F[p](x), 1e-12)) bad.push(p + ' formula at ' + x); }
    for (const n of [1, 2, 3, 7, 30, 365]) {
      const sh = SC.dayShares(n, p), sum = sh.reduce((a, b) => a + b, 0);
      if (!near(sum, 1, 1e-12) || sh.some(v => v < -1e-12)) bad.push(p + ' shares over ' + n + ' days');
    }
  }
  check('A1 every profile runs 0 to 1, never falls, matches its formula, and its day shares add to 1', bad.length === 0, bad.slice(0, 3).join(' | '));
  const b = SC.PROFILE_F.bell, sym = [0.1, 0.25, 0.4].every(x => near(b(x) + b(1 - x), 1, 1e-12)) && near(b(0.5), 0.5, 1e-12);
  check('A2 the bell is symmetric (F(x) + F(1 − x) = 1) and half done at half time', sym);
}

/* ══ B. Simple mode ════════════════════════════════════════════════════ */
console.log('\n── B. Simple mode ──');
function replaySimple(rows, cum) {
  let rp = 0, ra = 0, last = -1;
  const P = [], A = [];
  rows.forEach((r, i) => {
    if (r.p !== '') rp = cum ? +r.p : rp + +r.p;
    if (r.a !== '') { ra = cum ? +r.a : ra + +r.a; last = i; }
    P.push(rp); A.push(ra);
  });
  return { P, A, last };
}
function esPeriods(P, v) {
  if (v <= 1e-9) return 0;
  const c = [0, ...P];
  for (let k = 0; k < P.length; k++) if (c[k + 1] >= v - 1e-9) { const st = c[k + 1] - c[k]; return k + (st > 1e-9 ? (v - c[k]) / st : 1); }
  return P.length;
}
{
  const R = rng(11), bad = [];
  for (let t = 0; t < 300; t++) {
    const n = 1 + Math.floor(R() * 30), cum = R() < 0.5, vt = R() < 0.5 ? 'nominal' : 'overall';
    const reported = Math.floor(R() * (n + 1));
    let runP = 0, runA = 0;
    const rows = [];
    for (let i = 0; i < n; i++) {
      const dp = Math.round(R() * 1000) / 10, da = Math.round(R() * 1000) / 10;
      runP += dp; runA += da;
      rows.push({ p: String(cum ? Math.round(runP * 10) / 10 : dp), a: i < reported ? String(cum ? Math.round(runA * 10) / 10 : da) : '' });
    }
    const kind = ['day', 'week', 'month', 'number'][t % 4];
    const r = SC.compute({ mode: 'simple', vtype: vt, period: kind, firstPeriod: '2027-01-15', entry: cum ? 'cumulative' : 'period', data: { simple: { rows } } });
    const x = replaySimple(rows, cum);
    const ok = r.rows.length === n && r.lastAct === x.last && r.rows.every((row, i) => near(row.cumPlan, x.P[i]) &&
      (i <= x.last ? near(row.cumAct, x.A[i]) && near(row.variance, x.A[i] - x.P[i]) && near(row.act, x.A[i] - (i ? x.A[i - 1] : 0)) : row.cumAct === null && row.variance === null) &&
      near(row.plan, x.P[i] - (i ? x.P[i - 1] : 0)));
    const okS = x.last < 0 ? r.planToDate === undefined : near(r.planToDate, x.P[x.last]) && near(r.actToDate, x.A[x.last]) &&
      near(r.timeVarPeriods, esPeriods(x.P, x.A[x.last]) - (x.last + 1), 1e-9);
    if (!ok || !okS) bad.push('case ' + t);
  }
  check('B1 nominal and overall, per period and cumulative: running totals, per-period steps, variance, where Actual stops and earned schedule match a replay (300 tables)', bad.length === 0, bad.slice(0, 4).join(', '));
}
{
  const R = rng(23), bad = [];
  for (let t = 0; t < 200; t++) {
    const ni = 1 + Math.floor(R() * 6), n = 1 + Math.floor(R() * 20), cum = R() < 0.5, rep = Math.floor(R() * (n + 1));
    const items = Array.from({ length: ni }, (_, j) => ({ name: 'I' + j, w: String(Math.round(R() * 50)) }));
    if (items.every(it => +it.w === 0)) items[0].w = '5';
    const runP = Array(ni).fill(0), runA = Array(ni).fill(0), grid = [];
    for (let i = 0; i < n; i++) {
      const g = { p: [], a: [] };
      for (let j = 0; j < ni; j++) {
        const dp = R() < 0.3 ? '' : Math.round(R() * 200) / 10, da = R() < 0.3 ? '' : Math.round(R() * 200) / 10;
        if (dp !== '') runP[j] += dp; if (da !== '' && i < rep) runA[j] += da;
        g.p.push(dp === '' ? '' : String(cum ? Math.round(runP[j] * 10) / 10 : dp));
        g.a.push(i >= rep || da === '' ? '' : String(cum ? Math.round(runA[j] * 10) / 10 : da));
      }
      grid.push(g);
    }
    // Replay: each item's running percent, then Σ w × percent ÷ Σ w.
    const W = items.reduce((s, it) => s + +it.w, 0), cp = Array(ni).fill(0), ca = Array(ni).fill(0);
    let last = -1;
    const P = [], A = [];
    grid.forEach((g, i) => {
      for (let j = 0; j < ni; j++) {
        if (g.p[j] !== '') cp[j] = cum ? +g.p[j] : cp[j] + +g.p[j];
        if (g.a[j] !== '') { ca[j] = cum ? +g.a[j] : ca[j] + +g.a[j]; last = i; }
      }
      P.push(items.reduce((s, it, j) => s + +it.w * cp[j], 0) / W);
      A.push(items.reduce((s, it, j) => s + +it.w * ca[j], 0) / W);
    });
    const r = SC.compute({ mode: 'simple', vtype: 'weighted', period: 'week', firstPeriod: '2027-02-01', entry: cum ? 'cumulative' : 'period', data: { simple: { items, grid } } });
    const ok = r.lastAct === last && r.rows.every((row, i) => near(row.cumPlan, P[i]) && (i <= last ? near(row.cumAct, A[i]) : row.cumAct === null));
    if (!ok) bad.push('case ' + t);
  }
  check('B2 Task % × weight: Σ weight × item percent ÷ Σ weight, per period and cumulative, matches a replay (200 tables)', bad.length === 0, bad.slice(0, 4).join(', '));
}
{
  const b = SC.compute(QS.periodState('building'));
  check('B3 Building cost: $1,530,000 planned and $1,380,000 actual to July 2027, $2,350,000 in all', b.planToDate === 1530000 && b.actToDate === 1380000 && b.total === 2350000 && b.lastAct === 6);
  // The plan reached $1,380,000 160/310 of the way through July: 6 + 160/310 months, against 7 gone.
  check('B4 Building cost: earned schedule 6 + 160/310 months, so −0.484 months', near(b.timeVarPeriods, 6 + 160 / 310 - 7, 1e-12), b.timeVarPeriods.toFixed(4));
  const s = SC.compute(QS.periodState('software'));
  check('B5 Weighted workstreams: (15×100 + 35×65 + 30×30 + 20×0) ÷ 100 = 46.75% actual against 51.5% planned after week 6',
    near(s.actToDate, 46.75, 1e-12) && near(s.planToDate, (15 * 100 + 35 * 70 + 30 * 40) / 100, 1e-12) && s.lastAct === 5);
  const w = SC.compute(QS.periodState('report'));
  check('B6 Weekly % report (cumulative): 45% against 53% at week 9, plan 100% at week 16', w.actToDate === 45 && w.planToDate === 53 && w.planFinishIdx === 15);
  const lab = SC.compute({ mode: 'simple', vtype: 'nominal', period: 'month', firstPeriod: '2027-11-20', data: { simple: { rows: [{ p: '1', a: '' }, { p: '1', a: '' }, { p: '1', a: '' }] } } });
  check('B7 monthly periods run by the calendar from the first month (Nov 2027, Dec 2027, Jan 2028)', lab.rows.map(r => r.label).join(',') === 'Nov 2027,Dec 2027,Jan 2028');
  const wk = SC.compute({ mode: 'simple', vtype: 'nominal', period: 'week', firstPeriod: '2027-01-04', data: { simple: { rows: [{ p: '1', a: '' }, { p: '1', a: '' }] } } });
  check('B8 weekly periods run seven days from the first date', iso(wk.rows[1].start + 0) === '2027-01-11' && wk.rows[1].end - wk.rows[1].start === 6,
    wk.rows.map(r => r.label).join(' | '));
  const junk = SC.compute({ mode: 'simple', vtype: 'nominal', period: 'week', firstPeriod: 'soon', data: { simple: { rows: [{ p: 'abc', a: '' }, { p: '5', a: '-' }] } } });
  check('B9 a bad date or figure is reported, never thrown', junk.problems.some(p => /not a date/.test(p.msg)) && junk.problems.some(p => p.level === 'error') && junk.rows.length === 2);
  // The examples typed in by period open as tasks in the Table: the same curves, period by period.
  const same = [];
  for (const k of ['building', 'software', 'report']) {
    const a = SC.compute(QS.periodState(k)), t = SC.compute(QS.state(k));
    const ok = t.rows.length === a.rows.length && near(t.total, a.total, 1e-6) && near(t.planToDate, a.planToDate, 1e-6) && near(t.actToDate, a.actToDate, 1e-6) &&
      a.rows.every((r, i) => near(r.cumPlan, t.rows[i].cumPlan, 1e-6) && (r.cumAct == null ? t.rows[i].cumAct == null : near(r.cumAct, t.rows[i].cumAct, 1e-6)));
    if (!ok) same.push(k + ': ' + JSON.stringify({ n: [a.rows.length, t.rows.length], plan: [a.planToDate, t.planToDate], act: [a.actToDate, t.actToDate] }));
  }
  check('B10 each example typed in by period draws the same curves from its tasks in the Table', same.length === 0, same.join(' | '));
}

/* ══ C. Detailed mode ══════════════════════════════════════════════════ */
console.log('\n── C. Detailed mode ──');
// Closed-form running totals at the end of day D.
function planAt(tasks, amount, profile, D) {
  return tasks.reduce((s, t, k) => s + (amount[k] > 0 ? amount[k] * F[profile](clip((D - t.s + 1) / (t.f - t.s + 1))) : 0), 0);
}
function actAt(spans, D) { return spans.reduce((s, x) => s + x.v * clip((D - x.a + 1) / (x.b - x.a + 1)), 0); }
function monthEnd(d) { const x = new Date(d * DAY); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 1) / DAY - 1; }
function periodEnds(kind, lo, hi) {
  const out = [];
  if (kind === 'day') for (let d = lo; d <= hi; d++) out.push(d);
  else if (kind === 'week') for (let d = lo + 6; ; d += 7) { out.push(d); if (d >= hi) break; }
  else for (let d = monthEnd(lo); ; d = monthEnd(d + 1)) { out.push(d); if (d >= hi) break; }
  return out;
}
function replayDetailed(st) {
  const vt = st.vtype, prof = st.spread, status = st.statusDate ? dn(st.statusDate) : null;
  const tasks = st.data.detailed.rows.filter(r => !r.phase).map(r => ({ s: dn(r.start), f: dn(r.finish), ms: !!r.ms, plan: r.plan === '' ? 0 : +r.plan,
    as: r.aStart ? dn(r.aStart) : null, af: r.aFinish ? dn(r.aFinish) : null, prog: r.prog === '' ? null : +r.prog, actv: r.actv === '' ? null : +r.actv }));
  let amount = tasks.map(t => vt === 'overall' ? (t.ms ? 0 : t.f - t.s + 1) : t.plan);
  const raw = amount.reduce((a, b) => a + b, 0);
  if (vt !== 'nominal') amount = amount.map(v => v / raw * 100);
  const act = tasks.map((t, k) => {
    if (vt === 'weighted') { const p = t.prog != null ? t.prog : t.af != null ? 100 : null; return p == null ? null : amount[k] * p / 100; }
    if (vt === 'nominal') return t.actv != null ? t.actv : t.af != null ? amount[k] : null;
    return null;
  });
  const asOf = status;   // the cases below always carry a status date
  const spans = [];
  tasks.forEach((t, k) => {
    if (act[k] == null || act[k] <= 0) return;
    let a = t.as != null ? t.as : t.s, b = t.af != null ? t.af : asOf;
    if (b > asOf) b = asOf; if (a > asOf) a = asOf; if (b < a) b = a;
    spans.push({ a, b, v: act[k] });
  });
  const rd = vt === 'overall' ? st.data.detailed.readings.map(x => ({ d: dn(x.date), v: +x.pct })).sort((x, y) => x.d - y.d) : [];
  let lo = Infinity, hi = -Infinity;
  tasks.forEach((t, k) => { lo = Math.min(lo, t.s); hi = Math.max(hi, t.f); if (act[k] != null) { lo = Math.min(lo, t.as != null ? t.as : t.s); if (t.af != null) hi = Math.max(hi, t.af); } });
  rd.forEach(x => { lo = Math.min(lo, x.d); hi = Math.max(hi, x.d); });
  lo = Math.min(lo, asOf); hi = Math.max(hi, asOf);
  const reading = (D) => { let pd = lo - 1, pv = 0; for (const x of rd) { if (x.d >= D) return x.d === pd ? x.v : pv + (x.v - pv) * (D - pd) / (x.d - pd); pd = x.d; pv = x.v; } return pv; };
  const kind = st.period, first = kind === 'month' ? Date.UTC(new Date(lo * DAY).getUTCFullYear(), new Date(lo * DAY).getUTCMonth(), 1) / DAY : lo;
  const ends = periodEnds(kind, first, hi);
  const P = ends.map(e => planAt(tasks, amount, prof, Math.min(e, hi)));
  const A = ends.map(e => vt === 'overall' ? reading(Math.min(e, rd[rd.length - 1].d)) : actAt(spans, Math.min(e, hi)));
  const planS = planAt(tasks, amount, prof, asOf), actS = vt === 'overall' ? reading(Math.min(asOf, rd[rd.length - 1].d)) : actAt(spans, asOf);
  // Earned schedule: the first day whose planned total reaches actS, then a straight line across it.
  let es = null;
  if (actS <= 1e-9) es = lo;
  else for (let d = lo; d <= hi; d++) { const c = planAt(tasks, amount, prof, d); if (c >= actS - 1e-9) { const p0 = planAt(tasks, amount, prof, d - 1); es = d + (c - p0 > 1e-9 ? (actS - p0) / (c - p0) : 1); break; } }
  if (es == null) es = hi + 1;
  const hasAct = vt === 'overall' ? rd.length > 0 : act.some(a => a != null);
  return { P, A, planS, actS, tv: es - (asOf + 1), total: vt === 'nominal' ? raw : 100, ends, first, hasAct };
}
{
  const R = rng(37), bad = [];
  const base = dn('2027-03-01');
  for (let t = 0; t < 240; t++) {
    const vt = SC.TYPES[t % 3], prof = SC.PROFILES[Math.floor(t / 3) % 4], kind = ['day', 'week', 'month'][Math.floor(t / 12) % 3];
    const n = 1 + Math.floor(R() * 10), rows = [];
    const statusD = base + 5 + Math.floor(R() * 80);
    if (R() < 0.5) rows.push({ wbs: '1', name: 'Phase', phase: true, lvl: 0 });
    for (let k = 0; k < n; k++) {
      const s = base + Math.floor(R() * 90), len = R() < 0.1 ? 0 : 1 + Math.floor(R() * 40), f = s + Math.max(0, len - 1);
      const started = s <= statusD && R() < 0.8, done = started && f < statusD && R() < 0.7;
      const as = started ? s + Math.floor(R() * 5) - 2 : null, af = done ? Math.min(statusD, f + Math.floor(R() * 7) - 3) : null;
      const plan = String(Math.round(R() * 1000) * 10);
      rows.push({ wbs: '1.' + (k + 1), name: 'T' + k, lvl: 1, start: iso(s), finish: iso(f), ms: len === 0, plan,
        aStart: as != null ? iso(as) : '', aFinish: af != null && af >= as ? iso(af) : '',
        prog: started && vt === 'weighted' && !(done && R() < 0.5) ? String(Math.round(R() * 100)) : '',
        actv: started && vt === 'nominal' && !(done && R() < 0.5) ? String(Math.round(R() * 8000)) : '' });
    }
    if (rows.filter(r => !r.phase).every(r => +r.plan === 0)) rows[rows.length - 1].plan = '100';
    if (vt === 'overall' && rows.filter(r => !r.phase).every(r => r.ms)) { rows[rows.length - 1].ms = false; }
    const readings = vt === 'overall' ? [{ date: iso(statusD - 20), pct: '8' }, { date: iso(statusD), pct: String(10 + Math.floor(R() * 40)) }] : [];
    const st = { mode: 'detailed', vtype: vt, period: kind, statusDate: iso(statusD), spread: prof, data: { detailed: { rows, readings } } };
    const r = SC.compute(st), x = replayDetailed(st);
    const tol = 1e-7;
    const okP = r.rows.length === x.ends.length && r.rows.every((row, i) => near(row.cumPlan, x.P[i], tol) && row.end === x.ends[i]);
    const okA = r.rows.every((row, i) => row.cumAct == null || near(row.cumAct, x.A[i], tol));
    const okS = !x.hasAct ? r.lastAct === -1 && r.planToDate === undefined : near(r.planToDate, x.planS, tol) && near(r.actToDate, x.actS, tol) && near(r.total, x.total, tol) && near(r.timeVarDays, x.tv, 1e-6);
    if (!okP || !okA || !okS) bad.push(`case ${t} (${vt}, ${prof}, ${kind}): ${!okP ? 'plan ' : ''}${!okA ? 'actual ' : ''}${!okS ? 'status ' + [r.planToDate, x.planS, r.actToDate, x.actS, r.timeVarDays, x.tv].map(v => +(+v).toFixed(4)).join('/') : ''}`);
  }
  check('C1 planned and actual curves, period ends, figures at the status date and earned schedule match a closed-form replay (240 WBS tables, every value type, profile and period)',
    bad.length === 0, bad.slice(0, 3).join(' | '));
}
{
  const r = SC.compute(QS.state('fitout'));
  check('C2 Office fit-out: $507,000 planned in all, $133,312 planned and $116,500 of work done by 23 Apr 2027',
    near(r.total, 507000, 1e-12) && Math.round(r.planToDate) === 133312 && Math.round(r.actToDate) === 116500, [r.total, r.planToDate.toFixed(2), r.actToDate.toFixed(2)].join(' / '));
  const x = replayDetailed(QS.state('fitout'));
  check('C3 Office fit-out: the replay gives the same figures', near(r.planToDate, x.planS, 1e-9) && near(r.actToDate, x.actS, 1e-9) && near(r.timeVarDays, x.tv, 1e-9));
  const h = SC.compute(QS.state('house'));
  check('C4 House build: weighted by Budget cost, 49.48% planned and 33.51% done by 10 May 2027, no errors',
    near(h.planToDate, 49.48, 2e-4) && near(h.actToDate, 33.51, 2e-4) && !h.problems.some(p => p.level === 'error'), h.planToDate.toFixed(3) + ' / ' + h.actToDate.toFixed(3));
  const one = SC.compute({ mode: 'detailed', vtype: 'nominal', period: 'week', statusDate: '2027-01-07', spread: 'even',
    data: { detailed: { rows: [{ wbs: '1', name: 'A', start: '2027-01-04', finish: '2027-01-13', plan: '1000', aStart: '2027-01-04', aFinish: '', actv: '300', prog: '' }] } } });
  // 4 of 10 days gone: $400 planned. Actual $300 over 4 days. The plan reached $300 at 3 days: 1 day behind.
  check('C5 hand case: one $1,000 task over 10 days, 4 days in, $300 done: $400 planned, $300 actual, 1 day behind',
    near(one.planToDate, 400, 1e-12) && near(one.actToDate, 300, 1e-12) && near(one.timeVarDays, -1, 1e-12));
  const sw = SC.compute({ mode: 'detailed', vtype: 'weighted', period: 'week', statusDate: '2027-01-10', spread: 'even',
    data: { detailed: { rows: [{ wbs: '1', name: 'A', start: '2027-01-04', finish: '2027-01-08', plan: '1', aStart: '2027-01-04', aFinish: '2027-01-08', prog: '' },
      { wbs: '2', name: 'B', start: '2027-01-11', finish: '2027-01-15', plan: '3' }] } } });
  check('C6 weights scale to 100% and a finished task with no % counts as 100%: 25% done of a 1:3 split', near(sw.actToDate, 25, 1e-12) && near(sw.total, 100, 1e-12));
}

/* ══ D. The Project Scheduler import ═══════════════════════════════════ */
console.log('\n── D. The project file ──');
const SHEETJS = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const XLIB = join(tmpdir(), 'sheetjs-0.18.5.full.min.js');
let X = null;
try {
  if (!existsSync(XLIB)) execFileSync('curl', ['-sSfL', SHEETJS, '-o', XLIB], { timeout: 60000 });
  X = require(XLIB);
} catch (e) { X = null; }
const WORK = mkdtempSync(join(tmpdir(), 'sc-audit-'));
const fresh = () => {
  for (const f of ['template.js', 'engine.js', 'fileio.js', 'presets.js']) delete require.cache[require.resolve(join(PSDIR, f))];
  delete require.cache[require.resolve('../import.js')];
};
if (!X) check('D0 SheetJS is available', false, 'could not fetch ' + SHEETJS);
else {
  fresh();
  const PS = require(join(PSDIR, 'engine.js')), PF = require(join(PSDIR, 'fileio.js')), PQ = require(join(PSDIR, 'presets.js')), IM = require('../import.js');
  const sig = (rows) => rows.map(r => [r.wbs, r.name, r.phase ? 'P' : r.start + '>' + r.finish, r.phase ? '' : r.plan].join('|')).join(';');
  let allSame = true, notes = [];
  for (const key of PQ.keys) {
    const p = PQ.build(key), bytes = PF.xlsxBytes(p);
    writeFileSync(join(WORK, key + '.xlsx'), Buffer.from(bytes));
    const out = IM.fromWorkbook(X, X.read(bytes, { type: 'array' }), key + '.xlsx');
    const want = IM.fromProject(p);
    if (sig(out.rows) !== sig(want.rows) || out.report.errors.length) { allSame = false; notes.push(key); }
  }
  check('D1 every Project Scheduler Quick Start, downloaded by its own writer, imports with no changes and the same tasks, dates and values', allSame, notes.join(', '));
  const house = IM.fromWorkbook(X, X.read(readFileSync(join(WORK, 'house.xlsx')), { type: 'array' }), 'house.xlsx');
  const p = PQ.build('house'), S = PS.schedule(p, { projectStart: PS.parseDate(p.start) });
  const datesOk = house.rows.every((r, i) => r.phase ? S.rows[i].isParent : r.start === PS.iso(PS.startShown(S.rows[i])) && r.finish === PS.iso(PS.finishShown(S.rows[i])));
  const cost = house.rows.reduce((s, r) => s + (r.phase ? 0 : +r.plan), 0);
  check('D2 the house build keeps the scheduler\'s dates for every task and its Budget costs as planned values', datesOk && house.planFrom === 'money' && cost > 0, 'total ' + cost);

  // A template change: the sheet renamed, headings on row 3, a heading renamed, columns reordered.
  fresh();
  const T = require(join(PSDIR, 'template.js'));
  const a = T.SHEETS.activities;
  a.name = 'Schedule plan'; a.headerRow = 3;
  const nc = a.columns.find(c => c.key === 'name'); nc.heading = 'Activity title'; nc.match = /^(activity title)$/;
  const di = a.columns.findIndex(c => c.key === 'dur'); const [dc] = a.columns.splice(di, 1); a.columns.splice(1, 0, dc);
  T.SHEETS.resources.columns.reverse();
  const PF2 = require(join(PSDIR, 'fileio.js')), IM2 = require('../import.js');
  const bytes2 = PF2.xlsxBytes(PQ.build('house')), wb2 = X.read(bytes2, { type: 'array' });
  const head2 = X.utils.sheet_to_json(wb2.Sheets['Schedule plan'] || {}, { header: 1 })[2] || [];
  const out2 = IM2.fromWorkbook(X, wb2, 'house-new.xlsx');
  check('D3 a changed template (sheet "Schedule plan", headings on row 3, "Activity title", Duration second) reaches the writer and this import with no change to this tool',
    wb2.SheetNames[0] === 'Schedule plan' && head2[1] === 'Duration (days)' && head2[2] === 'Activity title' && sig(out2.rows) === sig(house.rows) && !out2.report.errors.length,
    wb2.SheetNames.join(',') + ' | ' + head2.slice(0, 4).join(', '));
  let refused = null;
  try { IM2.fromWorkbook(X, X.read(readFileSync(join(WORK, 'house.xlsx')), { type: 'array' }), 'house-old.xlsx'); } catch (e) { refused = e; }
  check('D4 under the changed template, a file in the old layout is refused naming the renamed column', !!(refused && refused.validation && refused.validation.missing.includes('Activity title')),
    refused ? refused.message.slice(0, 160) : 'not refused');
  fresh();

  const IM3 = require('../import.js');
  const bad = X.utils.book_new();
  X.utils.book_append_sheet(bad, X.utils.aoa_to_sheet([['WBS', 'Task', 'Start', 'Cost'], ['1', 'Dig', '2027-01-04', 100]]), 'Activities');
  let e3 = null;
  try { IM3.fromWorkbook(X, X.read(X.write(bad, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer' }), 'bad.xlsx'); } catch (e) { e3 = e; }
  const v = e3 && e3.validation;
  check('D5 a sheet missing Duration and Predecessors is refused naming both, and the heading it does not know', !!v && v.missing.join() === 'Duration (days),Predecessors' && v.unknown.join() === 'Cost' &&
    /Missing columns: Duration \(days\), Predecessors/.test(e3.message), e3 ? e3.message.slice(0, 140) : 'not refused');
  writeFileSync(join(WORK, 'bad.xlsx'), X.write(bad, { type: 'buffer', bookType: 'xlsx' }));
  const own = X.utils.book_new();
  const p4 = PQ.build('abc') || PQ.build(PQ.keys[0]);
  const rows4 = X.utils.sheet_to_json(X.read(PF.xlsxBytes(p4), { type: 'array' }).Sheets.Activities, { header: 1, defval: '' });
  // Actual start is this tool's own column, set beside the template's; % complete is the template's own, typed into.
  // Actual start is the template's own column now, as % complete is.
  const pc = rows4[0].indexOf('% complete'), ac = rows4[0].indexOf('Actual start');
  const lc = rows4[0].indexOf('Is a task (calculated)'), firstTask = rows4.findIndex((r, i) => i > 0 && r[lc] === 1);
  rows4[firstTask][ac] = '2027-01-04'; rows4[firstTask][pc] = 50;
  X.utils.book_append_sheet(own, X.utils.aoa_to_sheet(rows4), 'Activities');
  const o4 = IM3.fromWorkbook(X, X.read(X.write(own, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer' }), 'own.xlsx');
  const t1 = o4.rows.find(r => !r.phase);
  check('D6 the template\'s progress columns are read (Actual start, % complete)', t1 && t1.aStart === '2027-01-04' && t1.prog === '50',
    t1 ? t1.aStart + ' ' + t1.prog : '');
  // Unit prices weigh the tasks: Crew[2] for 5 days at 400 is 4,000, Rig for 3 days at 1,000 is 3,000, beside a Money
  // amount of 2,000. % complete typed as Excel's own percent (0.45 shown as 45%) reads as 45, as typed plainly does.
  const p7 = { v: 1, name: 'Priced', start: '2027-01-04', nextId: 20,
    rows: [{ id: 1, lvl: 0, name: 'Works' }, { id: 2, lvl: 1, name: 'Dig', dur: 5, asg: [{ r: 10, q: 2 }], pct: 100 },
      { id: 3, lvl: 1, name: 'Pour', dur: 3, asg: [{ r: 11, q: null }, { r: 12, q: 2000 }] }, { id: 4, lvl: 1, name: 'Cure', dur: 7 }],
    links: [{ from: 2, to: 3, type: 'FS', lag: 0 }, { from: 3, to: 4, type: 'FS', lag: 0 }],
    res: [{ id: 10, name: 'Crew', type: 'man', cap: 4, price: 400 }, { id: 11, name: 'Rig', type: 'machine', cap: 1, price: 1000 }, { id: 12, name: 'Budget', type: 'money', cap: 9000 }] };
  const wb7 = X.read(PF.xlsxBytes(p7), { type: 'array' }), ws7 = wb7.Sheets.Activities;
  const h7 = X.utils.sheet_to_json(ws7, { header: 1, defval: '' })[0], pcol = X.utils.encode_col(h7.indexOf('% complete'));
  ws7[pcol + '4'] = { t: 'n', v: 0.45, z: '0%' };
  const o7 = IM3.fromWorkbook(X, X.read(X.write(wb7, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer' }), 'priced.xlsx');
  const t7 = o7.rows.filter(r => !r.phase);
  check('D7 a task\'s planned value is its cost with Man and Machine at their unit prices, and a % complete in Excel\'s percent format reads as typed',
    o7.planFrom === 'money' && t7.map(r => r.plan).join() === '4000,5000,0' && t7.map(r => r.prog).join() === '100,45,' && !o7.report.errors.length,
    t7.map(r => r.name + ' ' + r.plan + ' ' + (r.prog || '-')).join(', '));
}

/* ══ E. The page ═══════════════════════════════════════════════════════ */
console.log('\n── E. The page ──');
{
  const html = readFileSync(join(TOOL, 'index.html'), 'utf8');
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  const canon = (html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || '';
  const h1 = (html.match(/<h1>[\s\S]*?<\/svg>([^<]*)<\/h1>/) || [])[1] || '';
  check('E1 title, meta description, H1 and canonical carry the keywords', /^S-Curve Generator/.test(title) && /S-Curve Maker/i.test(title) && desc.length >= 120 && desc.length <= 165 &&
    /s-curve generator/i.test(desc) && /planned vs actual/i.test(desc) && h1.trim() === 'S-Curve Generator' && canon === 'https://tool.adjiebrotots.com/s-curve-generator/',
    `title ${title.length} chars, description ${desc.length} chars`);
  const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => { try { return JSON.parse(m[1]); } catch (e) { return { bad: m[1].slice(0, 60) }; } });
  const app = lds.find(o => o['@type'] === 'WebApplication'), faq = lds.find(o => o['@type'] === 'FAQPage');
  check('E2 every JSON-LD block parses; the WebApplication names the tool, its URL, its maker and its alternate name', lds.length && !lds.some(o => o.bad) && app &&
    app.name === 'S-Curve Generator' && app.url === canon && app.author && app.author['@id'] === 'https://www.adjiebrotots.com/#person' && /S-Curve Maker/.test(JSON.stringify(app.alternateName)),
    lds.map(o => o['@type'] || 'unparsed').join(', '));
  check('E3 the FAQPage block matches the Questions card', !!faq && faq.mainEntity.length === JSON.parse(readFileSync(join(TOOL, 'faq.json'), 'utf8')).en.length);
}
let pw = null;
try { pw = require('playwright'); } catch (e) { try { pw = require('/opt/node22/lib/node_modules/playwright'); } catch (e2) {} }
if (!pw) check('E0 Playwright is available', false, 'not installed');
else {
  const browser = await pw.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.route(/^https?:\/\//, route => {
    const u = route.request().url();
    if (/cdnjs\.cloudflare\.com\/ajax\/libs\/xlsx\//.test(u) && X) return route.fulfill({ path: XLIB, contentType: 'text/javascript' });
    if (/cdnjs\.cloudflare\.com\/ajax\/libs\/(Chart\.js|hammer\.js|chartjs-plugin-zoom)\//.test(u)) return route.continue();
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  });
  // The control card opens folded (SharedCtrl); this drives the Quick Starts inside it.
  await page.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('scurve-tour-v2-seen', '1'); localStorage.setItem('abt:ctrl:' + location.pathname.replace(/index\.html?$/, ''), '1'); } catch (e) {} });
  await page.goto(pathToFileURL(join(TOOL, 'index.html')).href, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.SCApp);
  const money = (s) => +String(s).replace(/[^0-9.\-−]/g, '').replace('−', '-');
  const bad = [];
  for (const key of QS.keys) {
    await page.click(`.quick-start-btn[data-sc="${key}"]`);
    await page.waitForTimeout(150);
    const r = SC.compute(QS.state(key));
    const got = await page.evaluate(() => ({
      plan: document.getElementById('mPlan').textContent, act: document.getElementById('mAct').textContent, v: document.getElementById('mVar').textContent,
      rows: document.querySelectorAll('#resultBody tr').length, cols: document.querySelectorAll('#resultHead th').length,
      verdict: document.getElementById('verdict').textContent,
      chart: (() => { const c = Chart.getChart('chartCanvas'); return c ? { n: c.data.datasets[0].data.length, p: c.data.datasets[0].data, a: c.data.datasets[1].data } : null; })()
    }));
    const pct = r.pct;
    const rnd = (v) => pct ? Math.round(v * 10) / 10 : Math.round(v);
    const ok = money(got.plan) === rnd(r.planToDate) && money(got.act) === rnd(r.actToDate) && Math.abs(money(got.v) - rnd(r.varToDate)) <= (pct ? 0.1 : 1) &&
      got.rows === r.rows.length && got.cols === 6 && got.chart && got.chart.n === r.rows.length &&
      got.chart.p.every((v, i) => near(v, r.rows[i].cumPlan, 1e-9)) && got.chart.a.every((v, i) => (v == null) === (r.rows[i].cumAct == null) && (v == null || near(v, r.rows[i].cumAct, 1e-9))) &&
      /behind|ahead|on plan/.test(got.verdict);
    if (!ok) bad.push(key + ': ' + JSON.stringify({ plan: got.plan, act: got.act, v: got.v, rows: got.rows }));
  }
  check('E4 every Quick Start shows the engine\'s figures in the cards, a six-column table of every period and both curves in the chart', bad.length === 0, bad.slice(0, 2).join(' | '));
  if (X) {
    // The toolbar's Upload opens the project file the three project tools share.
    await page.setInputFiles('#fileInput', join(WORK, 'house.xlsx'));
    await page.waitForFunction(() => { const r = document.getElementById('fileReport'); return !r.hidden && /Opened|Nothing was loaded/.test(r.textContent); }, null, { timeout: 15000 });
    const imp = await page.evaluate(() => ({ rep: document.getElementById('fileReport').textContent, name: PSApp.project().name, n: PSApp.project().rows.length,
      total: window.SCApp.result().total }));
    check('E5 a project workbook opens on the page and draws the curve from its schedule: 23 rows, named, with its Budget total', /Opened/.test(imp.rep) && imp.n === 23 &&
      imp.name === 'Two-storey house build' && imp.total > 0, imp.rep.slice(0, 80) + ' | ' + imp.name);
    await page.click('#fileReport .fr-close').catch(() => {});
    writeFileSync(join(WORK, 'old.csv'), 'WBS,Task name,Duration (days)\n1,A,2\n');
    await page.setInputFiles('#fileInput', join(WORK, 'old.csv'));
    await page.waitForFunction(() => { const r = document.getElementById('fileReport'); return !r.hidden && /Nothing was loaded/.test(r.textContent); }, null, { timeout: 15000 });
    const rf = await page.evaluate(() => ({ rep: document.getElementById('fileReport').innerText, n: PSApp.project().rows.length }));
    check('E6 a file that is not a workbook is refused on the page, and the project is kept', /Nothing was loaded from old\.csv/.test(rf.rep) && rf.n === 23, rf.rep.split('\n')[0]);
    await page.click('#fileReport .fr-close').catch(() => {});
  }
  // State saved before the redesign (Detailed mode's WBS rows) opens as the project.
  const v1 = await page.evaluate(() => {
    PSApp.persist().load({ __fields: { 'v:projName': 'Old fit-out', 'v:mode': 'detailed', 'v:vtype': 'nominal', 'v:unit': '€', 'v:period': 'month', 'v:statusDate': '2027-03-20', 'v:spread': 'even' },
      __extra: { v: 1, simple: { rows: [], items: [], grid: [] }, detailed: { readings: [], rows: [
        { wbs: '1', name: 'Survey', lvl: 0, start: '2027-03-01', finish: '2027-03-10', plan: '1000', aStart: '2027-03-01', aFinish: '', actv: '400' },
        { wbs: '2', name: 'Layout', lvl: 0, start: '2027-03-11', finish: '2027-03-20', plan: '3000' } ] } } });
    return null;
  }).then(() => page.waitForTimeout(100)).then(() => page.evaluate(() => {
    const P = PSApp.project(), R = SCApp.result();
    return { name: P.name, pct: P.rows[0].pct, scale: document.getElementById('scaleSel').value, total: R.total, act: R.actToDate, unit: document.getElementById('unit').value };
  }));
  check('E9 a cache, file or link saved before the redesign opens: its WBS rows are the project, an actual value its % complete, its period the Scale',
    v1.name === 'Old fit-out' && v1.pct === 40 && v1.scale === 'month' && near(v1.total, 4000, 1e-9) && Math.round(v1.act) === 400 && v1.unit === '€', JSON.stringify(v1));
  // A saved state from before any change opens the same (the mini cache's extra slot).
  await page.click('.quick-start-btn[data-sc="software"]');
  // Saved by period (the Periods input, now gone): malformed, it loads without throwing;
  // whole, its periods become tasks in the Table, on the same curve.
  const junk = await page.evaluate(() => {
    try { PSApp.persist().load({ __fields: { 'v:mode': 'simple', 'v:period': 'week' }, __extra: { v: 2, project: PSApp.project(), simple: { rows: 'nonsense', items: [{ name: 'X' }], grid: [{ p: ['5'] }] } } }); return 'ok'; }
    catch (e) { return String(e); }
  });
  const per = await page.evaluate(() => {
    PSApp.persist().load({ __fields: { 'v:mode': 'simple', 'v:period': 'month', 'v:firstPeriod': '2027-01-01', 'v:vtype': 'nominal' },
      __extra: { v: 2, project: PSApp.project(), simple: { rows: [{ p: '100', a: '60' }, { p: '200', a: '' }] } } });
    return null;
  }).then(() => page.waitForTimeout(150)).then(() => page.evaluate(() => {
    const R = SCApp.result();
    return { n: PSApp.project().rows.length, total: R.total, scale: document.getElementById('scaleSel').value, mode: !!document.getElementById('mode') };
  }));
  check('E7 a table saved by period loads without throwing, and its periods open as tasks on the same curve', junk === 'ok' && per.n >= 2 && near(per.total, 300, 1e-9) && per.scale === 'month' && !per.mode,
    junk + ' ' + JSON.stringify(per));
  check('E8 no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await browser.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
