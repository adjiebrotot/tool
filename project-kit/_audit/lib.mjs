// Shared by the project kit's audit (run.mjs) and the S-Curve Generator's: a seeded generator, an
// independent calendar, and random networks and projects, so each audit draws the same kinds of project.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const PS = require('../engine.js');
const HOL = require('../holidays.js');

// A small seeded generator, so a failure can be replayed.
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export const iso = PS.iso;
export const P0 = PS.parseDate('2027-01-04');            // a Monday
export const pick = (r, list) => list[Math.floor(r() * list.length)];

/* ══ An independent calendar ═══════════════════════════════════════════
   Walks the days one at a time: a day is worked unless its weekday is in
   the weekend, it is a holiday, or it is a day in lieu. With in lieu on,
   each holiday on a weekend day, in date order, gives the next day that is
   not weekend, holiday or an earlier day in lieu. Working day i is the i-th
   worked day of the list; boundary i is the morning of working day i, and
   its end side the morning after working day i - 1. */
const LO_DAY = P0 - 2500, HI_DAY = P0 + 6000;
export const weekdayOf = d => new Date(d * 86400000).getUTCDay();
export function myCal(cal) {
  const biz = !!cal && cal.mode === 'business';
  const we = new Set(biz ? (cal.weekend && cal.weekend.length ? cal.weekend : [6, 0]) : []);
  const hol = new Set(biz ? (cal.hol || []).map(h => PS.parseDate(h.date)).filter(d => d != null) : []);
  const lieu = new Set();
  if (biz && cal.lieu) [...hol].sort((a, b) => a - b).forEach(d => {
    if (!we.has(weekdayOf(d))) return;
    let t = d + 1;
    while (we.has(weekdayOf(t)) || hol.has(t) || lieu.has(t)) t++;
    lieu.add(t);
  });
  const isWork = d => !we.has(weekdayOf(d)) && !hol.has(d) && !lieu.has(d);
  const work = [];
  for (let d = LO_DAY; d <= HI_DAY; d++) if (isWork(d)) work.push(d);
  const idx = d => { let a = 0, b = work.length; while (a < b) { const m = (a + b) >> 1; if (work[m] < d) a = m + 1; else b = m; } return a; };
  return { isWork, idx, day: i => work[i], bnd: (i, end) => (end ? work[i - 1] + 1 : work[i]), lieu, hol, we,
    count: (a, b) => idx(b + 1) - idx(a) };             // worked days from a to b, both counted
}
export const WEEKENDS = [[6, 0], [6, 0], [5, 6], [0], [6], [5], [5, 6, 0], [5, 0]];
export function randomCal(r) {
  if (r() < 0.3) return { mode: 'calendar', weekend: [6, 0], hol: [], lieu: false };
  const hol = [];
  if (r() < 0.4) hol.push(...HOL.hol(pick(r, HOL.LIST).key));
  const m = Math.floor(r() * 9);
  for (let i = 0; i < m; i++) hol.push({ date: iso(P0 - 5 + Math.floor(r() * 160)), name: 'Day ' + i });
  return { mode: 'business', weekend: pick(r, WEEKENDS).slice(), hol, lieu: r() < 0.5 };
}

/* ══ Random networks, as projects ═══════════════════════════════════════ */
// Links only from an earlier row to a later one, so no loop.
export function randomNet(r, opts = {}) {
  const n = 3 + Math.floor(r() * 22), acts = [], links = [];
  for (let i = 0; i < n; i++) {
    const ms = !opts.noMs && r() < 0.12, D = ms ? 0 : 1 + Math.floor(r() * 14);
    const deadline = !opts.noDeadline && r() < 0.15 ? P0 + 3 + Math.floor(r() * 90) : null;
    acts.push({ D, ms, deadline });
  }
  const seen = {};
  for (let b = 1; b < n; b++) {
    const k = r() < 0.15 ? 0 : 1 + Math.floor(r() * 3);
    for (let j = 0; j < k; j++) {
      const a = Math.floor(r() * b);
      if (seen[a + '>' + b]) continue;
      seen[a + '>' + b] = 1;
      const type = opts.fsOnly ? 'FS' : pick(r, ['FS', 'FS', 'SS', 'FF', 'SF']);
      const lag = opts.fsOnly ? 0 : (r() < 0.6 ? 0 : Math.floor(r() * 9) - 3);
      links.push({ a, b, type, lag });
    }
  }
  return { acts, links, res: [] };
}
export function netProject(net, cal, start, status) {
  return {
    v: 3, name: 'audit', start: iso(start), status: status != null ? iso(status) : '', cal: cal || { mode: 'calendar', weekend: [6, 0], hol: [], lieu: false },
    weightBy: net.weightBy || 'cost', etcBy: net.etcBy || 'cpi',
    rows: net.acts.map((a, i) => ({
      id: i + 1, lvl: 0, name: 'T' + (i + 1), dur: a.D, ms: !!a.ms, deadline: a.deadline != null ? iso(a.deadline) : '', col: false,
      asg: a.asg || [], aAsg: a.aAsg || [], pct: a.pct == null ? null : a.pct, aStart: a.as != null ? iso(a.as) : '', aFinish: a.af != null ? iso(a.af) : '',
    })),
    links: net.links.map(L => ({ from: L.a + 1, to: L.b + 1, type: L.type, lag: L.lag })),
    res: net.res || [], nextId: 2000,
  };
}

// A random project with phases, links into and out of them, costs, a calendar and actuals.
export function randomProject(r) {
  const n = 5 + Math.floor(r() * 26), rows = [];
  let lvl = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) { const u = r(); if (u < 0.22 && lvl < 3) lvl++; else if (u < 0.45 && lvl > 0) lvl--; }
    rows.push({ id: i + 1, lvl, name: 'R' + (i + 1), dur: null, ms: false, deadline: '', asg: [], aAsg: [], pct: null, aStart: '', aFinish: '', col: false });
  }
  const isPh = i => i + 1 < n && rows[i + 1].lvl > rows[i].lvl;
  rows.forEach((row, i) => {
    if (isPh(i)) return;
    const k = r();
    if (k < 0.1) { row.dur = 0; row.ms = true; }
    else if (k < 0.13) { /* nothing typed: one day, said */ }
    else row.dur = 1 + Math.floor(r() * 14);
    if (r() < 0.18) row.deadline = iso(P0 + 5 + Math.floor(r() * 70));
  });
  const ol = PS.outline(rows), under = (i, j) => { for (let q = ol.parent[j]; q >= 0; q = ol.parent[q]) if (q === i) return true; return false; };
  const links = [], seen = {};
  for (let b = 1; b < n; b++) {
    const k = r() < 0.25 ? 0 : 1 + Math.floor(r() * 2);
    for (let j = 0; j < k; j++) {
      const a = Math.floor(r() * b);
      if (seen[a + '>' + b] || under(a, b) || under(b, a)) continue;
      seen[a + '>' + b] = 1;
      const types = isPh(a) && isPh(b) ? ['FS'] : isPh(a) ? ['FS', 'FS', 'FF'] : isPh(b) ? ['FS', 'FS', 'SS'] : ['FS', 'FS', 'SS', 'FF', 'SF'];
      links.push({ from: a + 1, to: b + 1, type: pick(r, types), lag: r() < 0.6 ? 0 : Math.floor(r() * 9) - 3 });
    }
  }
  const start = P0 + Math.floor(r() * 5);
  const p = { v: 3, name: 'Random', start: iso(start), status: '', cal: randomCal(r), weightBy: r() < 0.3 ? 'duration' : 'cost', rows, links, res: [], nextId: n + 10 };
  const r2 = rng(Math.floor(r() * 1e9)), k0 = r2();
  if (k0 > 0.2) {
    const price = () => (r2() < 0.2 ? null : Math.round(20 + r2() * 600) / (r2() < 0.3 ? 4 : 1));
    p.res = [{ id: n + 1, name: 'Crew', type: 'man', cap: 6, price: price(), from: '', to: '' },
             { id: n + 2, name: 'Rig', type: 'machine', cap: 2, price: price(), from: '', to: '' },
             { id: n + 3, name: 'Budget', type: 'money', cap: k0 > 0.7 ? 50000 : null, from: '', to: '' }];
    rows.forEach((row, i) => {
      if (isPh(i)) return;
      if (r2() < 0.5) row.asg.push({ r: n + 1, q: r2() < 0.3 ? null : 1 + Math.floor(r2() * 4) });
      if (r2() < 0.25) row.asg.push({ r: n + 2, q: r2() < 0.5 ? null : 0.5 });
      if (k0 > 0.5 && r2() < 0.35) row.asg.push({ r: n + 3, q: Math.round(r2() * 9000) });
    });
  }
  // A status date part way through the plan, and actuals around it.
  const S0 = PS.schedule(p, { today: start });
  const SD = start + Math.floor(r2() * Math.max(5, S0.finish - start + 10)) - 3;
  p.status = iso(SD);
  if (r2() < 0.15) return p;
  rows.forEach((row, i) => {
    if (isPh(i)) return;
    const x = S0.rows[i], k = r2();
    if (x.es > SD) { if (k < 0.06) { row.aStart = iso(SD - 1); row.pct = 10; } return; }
    if (k < 0.4) { row.aStart = iso(x.es + Math.floor(r2() * 3) - 1); const f = PS.finishShown(x) + Math.floor(r2() * 5) - 2; if (f <= SD) { row.aFinish = iso(Math.max(f, PS.parseDate(row.aStart))); row.pct = r2() < 0.8 ? 100 : null; } else row.pct = Math.round(r2() * 90); }
    else if (k < 0.75) { row.aStart = iso(Math.min(SD, x.es + Math.floor(r2() * 4))); row.pct = r2() < 0.15 ? null : Math.round(r2() * 950) / 10; }
    else if (k < 0.82) row.pct = Math.round(r2() * 100);
    if (row.aStart && p.res.length && r2() < 0.35) {
      row.aAsg.push({ r: p.res[0].id, q: 1 + Math.floor(r2() * 5) });
      if (r2() < 0.5) row.aAsg.push({ r: p.res[2].id, q: Math.round(r2() * 8000) });
    }
  });
  return p;
}
