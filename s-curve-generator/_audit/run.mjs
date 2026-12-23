// S-Curve Generator: audit harness.
//
// Holds the curve (sc-engine.js, SCurve.build) to an INDEPENDENT replay of
// what the page documents, to the project engine's earned value, and drives
// the REAL page headless.
//
//   A. The curve on random projects (phases, every calendar, costs, actuals),
//      by Cost and by % complete, at day, week and month: planned value
//      spread over each task's planned working days, earned value and actual
//      cost over the days it really ran, the forecast over the days the
//      updated schedule gives the work left. Replayed day by day over its own
//      list of working days, with periods counted by JavaScript's Date (a
//      week from Monday, a calendar month), every point and period compared.
//   B. The curve meets the engine: at the status date its PV, EV, AC, ETC and
//      EAC are the schedule's; PV ends at the budget, the forecast at EAC (or
//      100%); no line falls; EV and AC stop at the status date and the
//      forecast starts there.
//   C. Fixed cases worked by hand: one task, the office refurbishment of the
//      docs (weekly, by cost and by % complete), a project with no cost, one
//      of milestones only, a status date far off, too many days for a day
//      scale.
//   E. The page: its title, description and structured data; each Quick
//      Start shows the engine's figures in the cards, a row a period in the
//      table and the four lines in the chart; % complete and Month switch
//      what they say; no page errors.
//
// Run: node s-curve-generator/_audit/run.mjs   (E needs Playwright's Chromium.)
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { rng, myCal, randomProject } from '../../project-kit/_audit/lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOOL = join(HERE, '..');
const require = createRequire(import.meta.url);
const PS = require('../../project-kit/engine.js');
globalThis.PSched = PS;
globalThis.PSHolidays = require('../../project-kit/holidays.js');
const Q = require('../../project-kit/presets.js');
const SC = require('../sc-engine.js');

let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  console.log((ok ? '  PASS  ' : '✗ FAIL  ') + name + (detail ? '  — ' + detail : ''));
  ok ? pass++ : fail++;
};
const near = (a, b, tol = 1e-7) => (a == null || b == null ? a === b : Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)));
const iso = PS.iso;

/* ══ The curve, replayed ═════════════════════════════════════════════════
   Each task's value is its budget (Cost) or its weight × 100 (% complete).
   A share goes on the working days of a span, or on every day of it when it
   has none, or on one day. Days and periods come from Date, not the engine. */
const DAY = 86400000;
const ymd = d => { const t = new Date(d * DAY); return [t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), t.getUTCDay()]; };
const fromYmd = (y, m, dd) => Date.UTC(y, m, dd) / DAY;
const pStart = (d, k) => (k === 'week' ? d - ((ymd(d)[3] + 6) % 7) : k === 'month' ? fromYmd(ymd(d)[0], ymd(d)[1], 1) : d);
const pEnd = (s, k) => (k === 'week' ? s + 7 : k === 'month' ? fromYmd(ymd(s)[0], ymd(s)[1] + 1, 1) : s + 1);
function replayCurve(p, S, measureAsked, period) {
  const K = myCal(p.cal), SD = S.status, dd = SD + 1, EPS = 1e-9;
  const acts = S.acts.map(k => S.rows[k]);
  const hasCost = S.evm.bac > EPS, measure = measureAsked === 'cost' && !hasCost ? 'pct' : measureAsked;
  const value = x => (measure === 'cost' ? x.bac : x.weight * 100);
  const ms = o => (o.endSide ? o.es - 1 : o.es);
  const span = (a, b, at) => { const w = [], all = []; for (let d = a; d < b; d++) { all.push(d); if (K.isWork(d)) w.push(d); } return w.length ? w : all.length ? all : [at]; };
  let lo = Infinity, hi = -Infinity;
  acts.forEach(x => [x, x.u].forEach(o => { if (!o || o.es == null) return; if (x.D === 0) { lo = Math.min(lo, ms(o)); hi = Math.max(hi, ms(o) + 1); } else { lo = Math.min(lo, o.es); hi = Math.max(hi, o.ef); } }));
  if (hi <= lo) hi = lo + 1;
  const len = hi - lo;
  if (dd < lo && lo - dd <= len) lo = dd - 1;
  if (dd > hi && dd - hi <= len) hi = dd;
  const statusIn = dd > lo && dd <= hi;
  const lines = { pv: new Map(), ev: new Map(), ac: new Map(), fc: new Map() };
  const put = (line, days, amt) => { if (!amt) return; days.forEach(d => { const c = Math.min(hi - 1, Math.max(lo, d)); lines[line].set(c, (lines[line].get(c) || 0) + amt / days.length); }); };
  let total = 0, ev = 0, ac = 0, rem = 0;
  acts.forEach(x => {
    const v = value(x), earned = v * x.pct / 100, u = x.u;
    total += v;
    put('pv', x.D === 0 ? [ms(x)] : span(x.es, x.ef, x.es), v);
    if (x.st !== 'todo') {
      const ran = x.D === 0 ? [Math.min(ms(u), SD)] : span(u.es, Math.min(x.st === 'done' ? u.ef : dd, dd), Math.min(u.es, SD));
      put('ev', ran, earned); ev += earned;
      if (measure === 'cost') { put('ac', ran, x.ac); ac += x.ac; }
    }
  });
  const upTo0 = (line, b) => { let s = 0; for (const [d, v] of lines[line]) if (d < Math.max(lo, Math.min(hi, b))) s += v; return s; };
  // Cost: the work left divided by the project's index, as the forecast method says (budget 1, cpi EV/AC,
  // cpispi EV/AC x EV/PV), and 1 while the index it needs is not there yet. Percent: never scaled.
  let div = 1;
  if (measure === 'cost') {
    const by = ['budget', 'cpi', 'cpispi'].includes(p.etcBy) ? p.etcBy : 'cpi', pvT = upTo0('pv', dd);
    const cpi = ac > EPS && ev > EPS ? ev / ac : null, spi = pvT > EPS && ev > EPS ? ev / pvT : null;
    if (by === 'cpi' && cpi) div = cpi;
    if (by === 'cpispi' && cpi && spi) div = cpi * spi;
  }
  acts.forEach(x => {
    const v = value(x), u = x.u, left = Math.max(0, v - v * x.pct / 100) / div;
    if (left > EPS) {
      const a = Math.max(u.es, dd);
      put('fc', x.D === 0 ? [Math.max(ms(u), dd)] : span(a, Math.max(u.ef, a + 1), a), left);
      rem += left;
    }
  });
  const upTo = (line, b) => { let s = 0; const lim = Math.max(lo, Math.min(hi, b)); for (const [d, v] of lines[line]) if (d < lim) s += v; return s; };
  const base = measure === 'cost' ? ac : ev;
  const point = b => ({ x: b, pv: upTo('pv', b), ev: b <= dd ? upTo('ev', b) : null, ac: measure === 'cost' && b <= dd ? upTo('ac', b) : null, fc: b >= dd ? base + upTo('fc', b) : null });
  const first = pStart(lo, period), points = [point(first)], periods = [];
  for (let s = first; s < hi; s = pEnd(s, period)) {
    const e = pEnd(s, period);
    if (statusIn && dd > s && dd < e) points.push(point(dd));
    points.push(point(e));
    periods.push({ from: s, to: e, pv: upTo('pv', Math.min(e, hi)) - upTo('pv', Math.max(s, lo)), cumPv: upTo('pv', e),
      cumEv: s < dd ? upTo('ev', Math.min(e, dd)) : null, cumAc: measure === 'cost' && s < dd ? upTo('ac', Math.min(e, dd)) : null, cumFc: e > dd ? base + upTo('fc', e) : null });
  }
  return { measure, total, statusIn, points, periods, toDate: { pv: upTo('pv', dd), ev, ac, etc: rem, eac: measure === 'cost' ? ac + rem : ev + rem } };
}
const same = (a, b) => (a == null || b == null ? a == null && b == null : near(a, b, 1e-7));

/* ══ A and B ═════════════════════════════════════════════════════════════ */
console.log('\n── A. The curve, against a day-by-day replay ──');
{
  const bad = [], meet = [], shape = [];
  let curves = 0, pts = 0, cost = 0, pct = 0, coarse = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const p = randomProject(rng(4000 + seed)); p.etcBy = ['budget', 'cpi', 'cpispi'][seed % 3]; const S = PS.schedule(p);
    if (!S.acts.length) continue;
    for (const m of ['cost', 'pct']) for (const k of ['day', 'week', 'month']) {
      const R = SC.build(S, { measure: m, period: k });
      curves++;
      if (R.period !== k) { coarse++; continue; }
      R.measure === 'cost' ? cost++ : pct++;
      const W = replayCurve(p, S, m, k), tag = `seed ${4000 + seed} ${m} ${k}`;
      if (R.measure !== W.measure || !near(R.total, W.total) || R.statusIn !== W.statusIn) { bad.push(`${tag}: ${R.measure} ${R.total} vs ${W.measure} ${W.total}`); continue; }
      if (R.points.length !== W.points.length || R.periods.length !== W.periods.length) { bad.push(`${tag}: ${R.points.length} points, ${R.periods.length} periods vs ${W.points.length}, ${W.periods.length}`); continue; }
      let off = null;
      R.points.forEach((q, i) => { const w = W.points[i]; pts++; if (!off && (q.x !== w.x || !['pv', 'ev', 'ac', 'fc'].every(f => same(q[f], w[f])))) off = `point ${i} (${iso(q.x)}): ${JSON.stringify([q.pv, q.ev, q.ac, q.fc])} vs ${JSON.stringify([w.pv, w.ev, w.ac, w.fc])}`; });
      R.periods.forEach((q, i) => { const w = W.periods[i]; if (!off && (q.from !== w.from || q.to !== w.to || !['pv', 'cumPv', 'cumEv', 'cumAc', 'cumFc'].every(f => same(q[f], w[f])))) off = `period ${i} (${iso(q.from)}): ${JSON.stringify(q)} vs ${JSON.stringify(w)}`; });
      if (off) bad.push(`${tag} ${off}`);
      for (const f of ['pv', 'ev', 'ac', 'etc', 'eac']) if (!same(R.toDate[f], W.toDate[f])) { bad.push(`${tag} to date ${f}: ${R.toDate[f]} vs ${W.toDate[f]}`); break; }
      // B: against the engine.
      if (R.measure === 'cost') {
        for (const f of ['pv', 'ev', 'ac', 'etc', 'eac', 'bac']) if (!near(R.toDate[f], S.evm[f], 1e-7)) { meet.push(`${tag} ${f}: curve ${R.toDate[f]} vs engine ${S.evm[f]}`); break; }
      } else if (R.total > 1e-9 && (!near(R.toDate.ev, S.pct, 1e-7) || !near(R.total, 100, 1e-9))) meet.push(`${tag}: EV ${R.toDate.ev}% vs ${S.pct}%, total ${R.total}`);
      const last = R.points[R.points.length - 1];
      if (!near(last.pv, R.total, 1e-7)) shape.push(`${tag}: PV ends at ${last.pv} of ${R.total}`);
      if (R.statusIn && last.fc != null && !near(last.fc, R.toDate.eac, 1e-7)) shape.push(`${tag}: forecast ends at ${last.fc}, EAC ${R.toDate.eac}`);
      for (const f of ['pv', 'ev', 'ac', 'fc']) {
        const v = R.points.map(q => q[f]).filter(x => x != null);
        if (v.some((x, i) => i && x < v[i - 1] - 1e-7)) { shape.push(`${tag}: ${f} falls`); break; }
      }
      if (R.points.some(q => (q.x > S.dd && (q.ev != null || q.ac != null)) || (q.x < S.dd && q.fc != null))) shape.push(`${tag}: a line past its side of the status date`);
    }
  }
  check('A1 every point and period of the curve matches a day-by-day replay, by Cost and by % complete, a day, a week and a month at a time', !bad.length,
    bad.length ? bad.slice(0, 3).join(' | ') : `${curves} curves on 150 random projects (${cost} by cost, ${pct} in %, ${coarse} drawn coarser), ${pts} points`);
  check('B1 at the status date the curve is the engine\'s PV, EV, AC, ETC and EAC (by % complete, EV is the project\'s % complete)', !meet.length, meet.slice(0, 3).join(' | '));
  check('B2 PV ends at the budget and the forecast at EAC; no line falls; EV and AC stop at the status date and the forecast starts there', !shape.length, shape.slice(0, 3).join(' | '));
}

/* ══ C. Fixed cases ══════════════════════════════════════════════════════ */
console.log('\n── C. Fixed cases ──');
const BIZ = { mode: 'business', weekend: [6, 0], hol: [], lieu: false };
const proj = (rows, links, o = {}) => ({
  v: 3, name: 't', start: o.start || '2027-01-04', status: o.status || '', cal: o.cal || BIZ, weightBy: o.weightBy || 'cost',
  rows: rows.map((r, i) => Object.assign({ id: i + 1, lvl: 0, name: 'T' + (i + 1), dur: null, ms: false, deadline: '', asg: [], aAsg: [], pct: null, aStart: '', aFinish: '', col: false }, r)),
  links: (links || []).map(L => ({ from: L[0], to: L[1], type: L[2] || 'FS', lag: L[3] || 0 })), res: o.res || [], nextId: 100,
});
const at = (R, day) => R.points.find(q => q.x === PS.parseDate(day));
{
  // One $1,000 task over 10 working days from Monday 4 Jan, 30% done on Thursday 7 Jan: $400 planned, $300 earned and spent; the
  // $700 left runs its 7 days (70% of 10) from Friday 8 to Monday 18 Jan, $100 a day. Points sit at day ends (x is the next day).
  const p = proj([{ dur: 10, pct: 30, aStart: '2027-01-04', asg: [{ r: 90, q: 1000 }] }], [], { status: '2027-01-07', res: [{ id: 90, name: 'Budget', type: 'money', cap: null }] });
  const R = SC.build(PS.schedule(p), { measure: 'cost', period: 'day' }), t = R.toDate;
  const p12 = at(R, '2027-01-12'), p20 = at(R, '2027-01-19'), p08 = at(R, '2027-01-08'), last = R.points[R.points.length - 1];
  check('C1 one task: $400 planned, $300 earned and spent to 7 Jan; the forecast adds $100 a working day to $1,000 at the end of Monday 18 Jan',
    t.pv === 400 && t.ev === 300 && t.ac === 300 && t.etc === 700 && t.eac === 1000 && p08.ev === 300 && p08.fc === 300 && p12 && near(p12.fc, 500) && p20 && near(p20.fc, 1000) && last === p20 && p12.ev == null,
    `PV ${t.pv}, EV ${t.ev}, AC ${t.ac}, ETC ${t.etc}, EAC ${t.eac}; forecast ${p08.fc} by the end of 7 Jan, ${p12 && p12.fc} of 11 Jan, ${p20 && p20.fc} of 18 Jan, last point ${PS.iso(last.x)}`);
}
const office = () => proj([
  { name: 'Strip-out' }, { lvl: 1, name: 'Demolition', dur: 10, asg: [{ r: 90, q: 20000 }], aStart: '2027-03-01', aFinish: '2027-03-12', pct: 100, aAsg: [{ r: 90, q: 23500 }] },
  { name: 'Fit-out' }, { lvl: 1, name: 'Electrical', dur: 15, asg: [{ r: 90, q: 50000 }], aStart: '2027-03-15', pct: 50 },
  { lvl: 1, name: 'Joinery', dur: 20, asg: [{ r: 90, q: 90000 }] }, { lvl: 1, name: 'Painting', dur: 10, asg: [{ r: 90, q: 40000 }] }, { lvl: 1, name: 'Handover', dur: 0, ms: true },
], [[2, 4], [4, 5], [5, 6], [6, 7]], { start: '2027-03-01', status: '2027-03-26', res: [{ id: 90, name: 'Budget', type: 'money', cap: 200000 }] });
{
  const S = PS.schedule(office()), R = SC.build(S, { measure: 'cost', period: 'week' }), t = R.toDate, r2 = v => Math.round(v * 100) / 100;
  const last = R.periods[R.periods.length - 1], st = R.periods[R.statusIdx];
  // The $155,000 left at CPI 45,000 / 48,500 is $167,055.56, so the forecast ends at $215,555.56.
  check('C2 the office refurbishment, weekly: 12 weeks from Monday 1 Mar; to 26 Mar PV 53,333.33, EV 45,000, AC 48,500; ETC 167,055.56, EAC 215,555.56 reached the week of 17 May',
    R.periods.length === 12 && iso(R.periods[0].from) === '2027-03-01' && r2(t.pv) === 53333.33 && t.ev === 45000 && t.ac === 48500 && r2(t.etc) === 167055.56 && r2(t.eac) === 215555.56 &&
    iso(last.from) === '2027-05-17' && near(last.cumFc, 215555.5555555556) && near(last.cumPv, 200000) && iso(st.from) === '2027-03-22',
    `${R.periods.length} weeks, status in the week of ${st && iso(st.from)}; PV ${r2(t.pv)}, EV ${t.ev}, AC ${t.ac}, EAC ${t.eac}`);
  const P = SC.build(S, { measure: 'pct', period: 'week' });
  check('C3 the same project in % complete: 100% in all, 22.5% done (45,000 of 200,000 by cost), 26.67% planned', P.measure === 'pct' && near(P.total, 100) && near(P.toDate.ev, 22.5) && near(P.toDate.pv, 26.666666666666668) && P.toDate.ac === 0,
    `${P.total}% in all, ${P.toDate.ev}% done, ${P.toDate.pv.toFixed(2)}% planned`);
  const D = SC.build(PS.schedule(Object.assign(office(), { weightBy: 'duration' })), { measure: 'pct', period: 'week' });
  // By duration: 10 of 55 days done, 7.5 more of the electrical's 15 (half): 17.5 / 55.
  check('C4 weighted by Duration: (10 + 7.5) of 55 days, 31.82% done', near(D.toDate.ev, 17.5 / 55 * 100), D.toDate.ev.toFixed(2) + '%');
}
{
  const noCost = SC.build(PS.schedule(proj([{ dur: 5, pct: 40, aStart: '2027-01-04' }, { dur: 5 }], [[1, 2]], { status: '2027-01-06' })), { measure: 'cost', period: 'week' });
  const onlyMs = SC.build(PS.schedule(proj([{ dur: 0, ms: true }, { dur: 0, ms: true }], [[1, 2]])), { measure: 'pct', period: 'week' });
  const far = SC.build(PS.schedule(proj([{ dur: 5, asg: [{ r: 90, q: 100 }] }], [], { status: '2030-01-01', res: [{ id: 90, name: 'Budget', type: 'money', cap: null }] })), { measure: 'cost', period: 'week' });
  const keys = R => R.notes.map(n => n.key).join(',');
  check('C5 with no cost anywhere the curve is % complete and says so; milestones alone weigh nothing and say so; a status date years off is left off the chart and said',
    noCost.measure === 'pct' && noCost.asked === 'cost' && /noCost/.test(keys(noCost)) && near(noCost.toDate.ev, 20) && /noWeight/.test(keys(onlyMs)) && /statusFar/.test(keys(far)) && !far.statusIn,
    `${noCost.measure} (${keys(noCost)}), ${keys(onlyMs)}, ${keys(far)}`);
  const long = SC.build(PS.schedule(proj([{ dur: 1500, asg: [{ r: 90, q: 100 }] }], [], { cal: { mode: 'calendar', weekend: [6, 0], hol: [], lieu: false }, res: [{ id: 90, name: 'Budget', type: 'money', cap: null }] })), { measure: 'cost', period: 'day' });
  check('C6 over 1,000 days a day at a time, the curve is drawn by the week and says so', long.period === 'week' && /coarse/.test(keys(long)) && long.periods.length <= 1000, `${long.period}, ${long.periods.length} periods`);
  const m = SC.build(PS.schedule(office()), { measure: 'cost', period: 'month' });
  check('C7 months run by the calendar: Mar 2027 to May 2027, the status date in March', m.periods.map(r => r.label).join(',') === 'Mar 2027,Apr 2027,May 2027' && m.statusIdx === 0, m.periods.map(r => r.label).join(', '));
}

/* ══ E. The page ═════════════════════════════════════════════════════════ */
console.log('\n── E. The page ──');
{
  const html = readFileSync(join(TOOL, 'index.html'), 'utf8');
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  const canon = (html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || '';
  const h1 = ((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').trim();
  check('E1 title, meta description, H1 and canonical carry the keywords', /^S-Curve Generator/.test(title) && /S-Curve Maker/i.test(title) && desc.length >= 120 && desc.length <= 165 &&
    /s-curve generator/i.test(desc) && /earned value/i.test(desc) && h1 === 'S-Curve Generator' && canon === 'https://tool.adjiebrotots.com/s-curve-generator/',
    `title ${title.length} characters, description ${desc.length}`);
  const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => { try { return JSON.parse(m[1]); } catch (e) { return { bad: m[1].slice(0, 60) }; } });
  const app = lds.find(o => o['@type'] === 'WebApplication'), faq = lds.find(o => o['@type'] === 'FAQPage');
  check('E2 every JSON-LD block parses; the WebApplication names the tool, its URL, its maker and its alternate names', lds.length && !lds.some(o => o.bad) && app &&
    app.name === 'S-Curve Generator' && app.url === canon && app.author && app.author['@id'] === 'https://www.adjiebrotots.com/#person' && /S-Curve Maker/.test(JSON.stringify(app.alternateName)),
    lds.map(o => o['@type'] || 'unparsed').join(', '));
  check('E3 the FAQPage block matches the Questions', !!faq && faq.mainEntity.length === JSON.parse(readFileSync(join(TOOL, 'faq.json'), 'utf8')).en.length);
}
let pw = null;
try { pw = require('playwright'); } catch (e) { try { pw = require('/opt/node22/lib/node_modules/playwright'); } catch (e2) {} }
if (!pw) check('E0 Playwright is available', false, 'not installed');
else {
  const browser = await pw.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.route(/^https?:\/\//, route => (/cdnjs\.cloudflare\.com\/ajax\/libs\/(Chart\.js|hammer\.js|chartjs-plugin-zoom|xlsx)\//.test(route.request().url())
    ? route.continue() : route.fulfill({ status: 200, contentType: 'text/javascript', body: '' })));
  await page.addInitScript(() => { try { if (!sessionStorage.getItem('audit-cleared')) { localStorage.clear(); sessionStorage.setItem('audit-cleared', '1'); } localStorage.setItem('scurve-tour-v3-seen', '1'); localStorage.setItem('psched-tour-v1-seen', '1'); } catch (e) {} });
  await page.goto(pathToFileURL(join(TOOL, 'index.html')).href, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.SCApp && !!window.PSApp && !!PSApp.schedule());
  const setSel = (id, v) => page.evaluate(([id, v]) => { const s = document.getElementById(id); if (s.value !== v) { s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); } }, [id, v]);
  const digits = s => +String(s).replace(/[^\d.]/g, '');
  await setSel('vtype', 'nominal');
  await setSel('scaleSel', 'week');
  const bad = [];
  for (const key of Q.keys) {
    await page.evaluate(k => { PSApp.preset(k); PSApp.setView && PSApp.setView('chart'); }, key);
    await page.waitForTimeout(120);
    const S = PS.schedule(Q.build(key)), R = SC.build(S, { measure: 'cost', period: 'week' });
    const got = await page.evaluate(() => ({
      cards: ['mPv', 'mEv', 'mAc', 'mEtc', 'mEac', 'mFore'].map(id => document.getElementById(id).textContent),
      rows: document.querySelectorAll('#resultBody tr').length,
      chart: (() => { const c = Chart.getChart('chartCanvas'); return c ? c.data.datasets.map(d => d.label + ':' + d.data.filter(p => p && p.y != null).length) : null; })(),
    }));
    const want = R.measure === 'cost' ? [R.toDate.pv, R.toDate.ev, R.toDate.ac, R.toDate.etc, R.toDate.eac] : null;
    const cardsOk = !want || want.every((v, i) => Math.abs(digits(got.cards[i]) - Math.round(v)) <= 1 || Math.abs(digits(got.cards[i]) - v) < 0.01);
    const lines = got.chart ? got.chart.length : 0;
    if (!cardsOk || got.rows !== R.periods.length || lines < (R.measure === 'cost' ? 4 : 3)) bad.push(`${key}: ${got.cards.join(' / ')}, ${got.rows} rows of ${R.periods.length}, ${JSON.stringify(got.chart)}`);
  }
  check('E4 every Quick Start shows the engine\'s PV, EV, AC, ETC and EAC in the cards, a row a week in the table and its lines in the chart', !bad.length, bad.slice(0, 2).join(' | ') || Q.keys.join(', '));
  await page.evaluate(() => PSApp.preset('fitout'));
  await setSel('vtype', 'weighted');
  await setSel('scaleSel', 'month');
  await page.waitForTimeout(120);
  const S = PS.schedule(Q.build('fitout')), P = SC.build(S, { measure: 'pct', period: 'month' });
  const pc = await page.evaluate(() => ({ ev: document.getElementById('mEv').textContent, rows: [...document.querySelectorAll('#resultBody tr td.r-per')].map(td => td.textContent.replace(/status date/, '').trim()) }));
  check('E5 % complete and Month: the cards in %, a row a calendar month', /%/.test(pc.ev) && Math.abs(parseFloat(pc.ev) - P.toDate.ev) < 0.06 && pc.rows.join(',') === P.periods.map(r => r.label).join(','),
    `${pc.ev}; ${pc.rows.join(', ')}`);
  await setSel('vtype', 'nominal');
  await setSel('scaleSel', 'week');
  // A scenario file saved while the page had a save button: Upload opens it whole, Undo goes back, another tool's is refused.
  const put = async o => {
    await page.setInputFiles('#fileInput', { name: 's-curve-generator-scenario.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(o)) });
    await page.waitForTimeout(400);
    return page.evaluate(() => ({ name: PSApp.project().name, rows: PSApp.project().rows.length, scale: document.getElementById('scaleSel').value, bad: document.getElementById('fileReport').classList.contains('bad') }));
  };
  const old = { tool: 's-curve-generator', kind: 'scenario', version: 1, state: { __fields: { 'v:viewSel': 'scurve', 'v:scaleSel': 'month' }, __extra: { ...Q.build('software'), name: 'Saved before' } } };
  const before = await page.evaluate(() => PSApp.project().name), opened = await put(old);
  await page.click('#fileReport .fr-undo');
  const undone = await page.evaluate(() => PSApp.project().name), other = await put({ ...old, tool: 'borrowingcapacity' });
  check('E6 a scenario file saved before opens through Upload with its fields, and one from another tool is refused',
    opened.name === 'Saved before' && opened.rows === old.state.__extra.rows.length && opened.scale === 'month' && !opened.bad && undone === before && other.bad && other.name === before,
    JSON.stringify({ opened, other, undone }));
  check('E7 no page errors', !errors.length, errors.slice(0, 2).join(' | '));
  await browser.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
