/* S-Curve Generator: the engine.

   Pure functions, no page. The page (script.js), the file import (import.js)
   and the audit (_audit/run.mjs) all call the same code. Loaded in the
   browser as window.SCurve, and in Node through module.exports. Dates are
   whole day numbers, as in the Project Scheduler (PSched, engine.js there):
   days since 1 January 1970, so there is no time zone in the maths.

   ── What goes in ──────────────────────────────────────────────────────────
   One value type for Planned and Actual alike, so the two lines always
   measure the same thing:
     nominal   an amount in the reader's unit ($, hours, m³)
     weighted  each task's percent complete times its weight, summed to an
               overall percent: sum(w × pct) / sum(w)
     overall   the whole project's percent complete, entered directly

   Simple mode: one row a period. nominal and overall take a Planned and an
   Actual value a row; weighted takes a weight per work item and, a row, each
   item's Planned and Actual percent. Values are entered per period or as
   running (cumulative) totals. The Actual line stops at the last period
   with an Actual entered.

   Detailed mode: one row a WBS task with its planned Start and Finish.
     Planned  spread over the task's days by a profile, F(x) on the share x of
              the task's time gone: even x, front-loaded 1 - (1 - x)^2,
              back-loaded x^2, bell 3x^2 - 2x^3. Day k of n gets F((k+1)/n) -
              F(k/n), so each task's days sum to exactly its whole value.
     Actual   nominal: the actual value to date, weighted: percent complete
              times weight, each spread evenly from the actual start (else the
              planned start) to the actual finish, or to the status date while
              the task is still running. overall: readings of the whole
              project's percent complete on dates, joined by straight lines
              from 0 the day before the project starts.
     overall's Planned line weights every task by its planned days, so a
     milestone adds nothing.

   ── What comes out ────────────────────────────────────────────────────────
   Periods (day, week or month, or plain numbered periods in Simple mode),
   each with its Planned and Actual value, both running totals and the
   variance, cumulative Actual minus cumulative Planned. Weeks run from the
   first period's date (Detailed: the earliest date in the plan); months are
   calendar months.                                                        */
(function (global) {
  'use strict';
  var PS = global.PSched || (typeof require === 'function' ? require('../project-scheduler/engine.js') : null);

  var TYPES = ['nominal', 'weighted', 'overall'];
  var PERIODS = ['day', 'week', 'month', 'number'];
  var PROFILES = ['even', 'front', 'back', 'bell'];
  var MAX_PERIODS = 1000;          // a plan longer than this many periods is a typo
  var MAX_DAYS = 36600;            // 100 years
  var EPS = 1e-9;

  /* ── Numbers as typed: 12,000  12k  $1.2m  45%  blank ── */
  function num(v) {
    if (v == null) return null;
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v).trim().replace(/%$/, '').trim();
    if (!s) return null;
    var n = PS.parseAmount(s);
    return n == null ? null : n;
  }
  function isNum(n) { return typeof n === 'number' && isFinite(n); }

  /* ── The profiles: share of a task's value done by the share x of its time ── */
  var PROFILE_F = {
    even: function (x) { return x; },
    front: function (x) { return 1 - (1 - x) * (1 - x); },
    back: function (x) { return x * x; },
    bell: function (x) { return x * x * (3 - 2 * x); }
  };
  // Shares of a whole over n days, by profile: they sum to 1.
  function dayShares(n, profile) {
    var F = PROFILE_F[profile] || PROFILE_F.even, out = new Array(n), prev = 0;
    for (var k = 0; k < n; k++) { var c = F((k + 1) / n); out[k] = c - prev; prev = c; }
    return out;
  }

  /* ── Periods ── */
  function monthStart(day) { var p = PS.ymd(day); return PS.dayOf(p.y, p.m, 1); }
  function addMonths(day, k) { var p = PS.ymd(day), m = p.m - 1 + k; return PS.dayOf(p.y + Math.floor(m / 12), ((m % 12) + 12) % 12 + 1, 1); }
  // n periods of a kind from a first day (null for numbered periods).
  function makePeriods(kind, first, n) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var s = null, e = null;
      if (first != null) {
        if (kind === 'day') { s = first + i; e = s; }
        else if (kind === 'week') { s = first + 7 * i; e = s + 6; }
        else if (kind === 'month') { s = addMonths(first, i); e = addMonths(first, i + 1) - 1; }
      }
      out.push({ i: i, start: s, end: e, label: label(kind, i, s, e), short: short(kind, i, s) });
    }
    return out;
  }
  // The periods that cover day a to day b, Detailed mode.
  function coverPeriods(kind, a, b) {
    if (kind === 'number') kind = 'week';
    var first = kind === 'month' ? monthStart(a) : a, n;
    if (kind === 'day') n = b - a + 1;
    else if (kind === 'week') n = Math.floor((b - a) / 7) + 1;
    else { var pa = PS.ymd(a), pb = PS.ymd(b); n = (pb.y - pa.y) * 12 + (pb.m - pa.m) + 1; }
    return makePeriods(kind, first, Math.max(1, n));
  }
  function label(kind, i, s, e) {
    if (kind === 'number' || s == null) return 'Period ' + (i + 1);
    if (kind === 'day') return PS.fmt(s);
    if (kind === 'week') return 'Week ' + (i + 1) + ', ' + span(s, e);
    var p = PS.ymd(s);
    return PS.MONTHS[p.m - 1] + ' ' + p.y;
  }
  function span(s, e) {
    var a = PS.ymd(s), b = PS.ymd(e);
    if (a.y === b.y && a.m === b.m) return a.d + ' to ' + PS.fmt(e);
    if (a.y === b.y) return PS.fmt(s, true) + ' to ' + PS.fmt(e);
    return PS.fmt(s) + ' to ' + PS.fmt(e);
  }
  function short(kind, i, s) {
    if (kind === 'number' || s == null) return 'P' + (i + 1);
    if (kind === 'day') return PS.fmt(s, true);
    if (kind === 'week') return 'W' + (i + 1);
    var p = PS.ymd(s);
    return PS.MONTHS[p.m - 1] + ' ' + String(p.y).slice(2);
  }
  function periodOf(periods, day) {
    // Periods are in order and touch end to start.
    var lo = 0, hi = periods.length - 1;
    if (day < periods[0].start) return -1;
    if (day > periods[hi].end) return periods.length;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (periods[mid].end < day) lo = mid + 1; else hi = mid; }
    return lo;
  }

  function Problems() {
    var list = [];
    return {
      list: list,
      add: function (msg, level, where) { list.push({ msg: msg, level: level || 'warn', where: where || null }); }
    };
  }

  /* ══ Simple mode ═════════════════════════════════════════════════════════
     data.rows  [{ p, a }]                       nominal and overall
     data.items [{ name, w }], data.grid [{ p: [], a: [] }]   weighted        */
  function simple(o, data, P) {
    var kind = PERIODS.indexOf(o.period) >= 0 ? o.period : 'week';
    var first = kind === 'number' ? null : PS.parseDate(o.firstPeriod);
    if (kind !== 'number' && o.firstPeriod && first == null) P.add('First period "' + o.firstPeriod + '" is not a date, so the periods are numbered.', 'warn', 'firstPeriod');
    if (kind === 'month' && first != null) first = monthStart(first);
    var cum = o.entry === 'cumulative';
    var planC = [], actC = [], lastAct = -1, n;

    if (o.vtype === 'weighted') {
      var items = (data.items || []).map(function (it, j) {
        var w = num(it && it.w);
        if (w == null) w = 0;
        if (!isNum(w) || w < 0) { P.add('Work item ' + (j + 1) + ': the weight "' + it.w + '" is not a number of 0 or more, so it counts as 0.', 'error', 'w' + j); w = 0; }
        return { name: String(it && it.name || 'Item ' + (j + 1)), w: w };
      });
      var W = items.reduce(function (s, it) { return s + it.w; }, 0);
      var grid = (data.grid || []).slice(0, MAX_PERIODS);
      n = grid.length;
      if (!items.length) P.add('Add a work item with a weight.', 'info');
      else if (W <= 0) P.add('Give at least one work item a weight above 0.', 'error');
      // Each item's running percent, then weighted together.
      var runP = items.map(function () { return 0; }), runA = items.map(function () { return 0; });
      var itemLastA = items.map(function () { return -1; });
      grid.forEach(function (g, r) {
        items.forEach(function (it, j) {
          var pv = cell(g && g.p ? g.p[j] : null, 'Period ' + (r + 1) + ', ' + it.name + ' planned', P);
          var av = cell(g && g.a ? g.a[j] : null, 'Period ' + (r + 1) + ', ' + it.name + ' actual', P);
          if (pv != null) runP[j] = cum ? pv : runP[j] + pv;
          if (av != null) { runA[j] = cum ? av : runA[j] + av; itemLastA[j] = r; if (r > lastAct) lastAct = r; }
        });
        planC.push(W > 0 ? items.reduce(function (s, it, j) { return s + it.w * runP[j]; }, 0) / W : 0);
        actC.push(W > 0 ? items.reduce(function (s, it, j) { return s + it.w * runA[j]; }, 0) / W : 0);
      });
      items.forEach(function (it, j) {
        if (runP[j] > 100 + 0.05) P.add(it.name + ' is planned to ' + round(runP[j], 1) + '%, past 100%.', 'warn');
        else if (n && it.w > 0 && Math.abs(runP[j] - 100) > 0.05) P.add(it.name + ' is planned to reach ' + round(runP[j], 1) + '%, not 100%, by the last period.', 'warn');
        if (runA[j] > 100 + 0.05) P.add(it.name + ' is ' + round(runA[j], 1) + '% complete, past 100%.', 'warn');
      });
      var out = { items: items, weightTotal: W };
      return finish(o, kind, makePeriods(kind, first, n), planC, actC, lastAct, P, out);
    }

    var rows = (data.rows || []).slice(0, MAX_PERIODS);
    n = rows.length;
    var rp = 0, ra = 0;
    rows.forEach(function (r, i) {
      var pv = cell(r && r.p, 'Period ' + (i + 1) + ' planned', P), av = cell(r && r.a, 'Period ' + (i + 1) + ' actual', P);
      if (pv != null) rp = cum ? pv : rp + pv;
      if (av != null) { ra = cum ? av : ra + av; lastAct = i; }
      planC.push(rp); actC.push(ra);
    });
    if ((data.rows || []).length > MAX_PERIODS) P.add('Only the first ' + MAX_PERIODS + ' periods are used.', 'warn');
    return finish(o, kind, makePeriods(kind, first, n), planC, actC, lastAct, P, {});
  }
  function cell(v, where, P) {
    var n = num(v);
    if (n == null) return null;
    if (!isNum(n)) { P.add(where + ': "' + v + '" is not a number, so it was left out.', 'error'); return null; }
    return n;
  }

  /* ══ Detailed mode ═══════════════════════════════════════════════════════
     data.rows  [{ wbs, name, start, finish, ms, phase, plan, aStart, aFinish, prog, actv }]
     data.readings [{ date, pct }]                                           */
  function detailed(o, data, P) {
    var kind = o.period === 'number' ? 'week' : (PERIODS.indexOf(o.period) >= 0 ? o.period : 'week');
    var profile = PROFILES.indexOf(o.spread) >= 0 ? o.spread : 'even';
    var vt = o.vtype;
    var status = o.statusDate ? PS.parseDate(o.statusDate) : null;
    if (o.statusDate && status == null) P.add('Status date "' + o.statusDate + '" is not a date, so it was left out.', 'error', 'statusDate');

    var tasks = [];
    (data.rows || []).forEach(function (r, i) {
      if (!r || r.phase) return;
      var nm = String(r.name || '').trim() || (r.wbs ? 'Task ' + r.wbs : 'Row ' + (i + 1));
      var where = (r.wbs ? r.wbs + ' ' : '') + nm;
      var s = r.start ? PS.parseDate(r.start) : null, f = r.finish ? PS.parseDate(r.finish) : null;
      if (r.start && s == null) P.add(where + ': Start "' + r.start + '" is not a date.', 'error', i);
      if (r.finish && f == null) P.add(where + ': Finish "' + r.finish + '" is not a date.', 'error', i);
      if (s == null && f == null) { if (r.start || r.finish || r.plan || r.name) P.add(where + ': needs a Start and a Finish, so it was left out.', 'warn', i); return; }
      if (s == null) s = f;
      if (f == null) f = s;
      if (f < s) { P.add(where + ': Finish is before Start, so the two were swapped.', 'warn', i); var t = s; s = f; f = t; }
      var plan = cell(r.plan, where + ', ' + (vt === 'nominal' ? 'planned value' : 'weight'), P);
      if (plan != null && plan < 0) { P.add(where + ': a negative ' + (vt === 'nominal' ? 'planned value' : 'weight') + ' counts as 0.', 'error', i); plan = 0; }
      var as = r.aStart ? PS.parseDate(r.aStart) : null, af = r.aFinish ? PS.parseDate(r.aFinish) : null;
      if (r.aStart && as == null) P.add(where + ': Actual start "' + r.aStart + '" is not a date.', 'error', i);
      if (r.aFinish && af == null) P.add(where + ': Actual finish "' + r.aFinish + '" is not a date.', 'error', i);
      var prog = cell(r.prog, where + ', percent complete', P), actv = cell(r.actv, where + ', actual value', P);
      if (prog != null && (prog < 0 || prog > 100)) { P.add(where + ': percent complete ' + prog + '% was held between 0% and 100%.', 'warn', i); prog = Math.max(0, Math.min(100, prog)); }
      if (actv != null && actv < 0) { P.add(where + ': a negative actual value counts as 0.', 'error', i); actv = 0; }
      tasks.push({ i: i, where: where, s: s, f: f, ms: !!r.ms, plan: plan, as: as, af: af, prog: prog, actv: actv });
    });
    var readings = [];
    if (vt === 'overall') (data.readings || []).forEach(function (rd, j) {
      if (!rd || (!rd.date && (rd.pct == null || rd.pct === ''))) return;
      var d = rd.date ? PS.parseDate(rd.date) : null, v = cell(rd.pct, 'Reading ' + (j + 1), P);
      if (d == null) { P.add('Reading ' + (j + 1) + ': "' + (rd.date || '') + '" is not a date, so it was left out.', 'error', 'r' + j); return; }
      if (v == null) return;
      if (v < 0 || v > 100) { P.add('Reading ' + (j + 1) + ': ' + v + '% was held between 0% and 100%.', 'warn', 'r' + j); v = Math.max(0, Math.min(100, v)); }
      readings.push({ d: d, v: v, j: j });
    });
    readings.sort(function (a, b) { return a.d - b.d || a.j - b.j; });

    if (!tasks.length) {
      P.add('Add a task with a Start and a Finish, or import a Project Scheduler file.', 'info');
      return finish(o, kind, [], [], [], -1, P, { tasks: 0 });
    }

    // Weights and amounts.
    var amount = tasks.map(function (t) {
      if (vt === 'overall') return t.ms ? 0 : t.f - t.s + 1;
      return t.plan == null ? 0 : t.plan;
    });
    var total = amount.reduce(function (s, v) { return s + v; }, 0);
    if (vt !== 'overall' && total <= 0) P.add(vt === 'nominal' ? 'Give the tasks a planned value.' : 'Give the tasks a weight.', 'error');
    var rawTotal = total;
    if (vt === 'overall' && total <= 0) P.add('Every task is a milestone, so there is no planned work to spread.', 'error');
    // A weight or a day is a share of 100%.
    if (vt !== 'nominal' && total > 0) { amount = amount.map(function (v) { return v / total * 100; }); total = 100; }
    var unnamed = tasks.filter(function (t) { return vt !== 'overall' && t.plan == null; }).length;
    if (unnamed && total > 0) P.add(unnamed + (unnamed === 1 ? ' task has no ' : ' tasks have no ') + (vt === 'nominal' ? 'planned value' : 'weight') + ', so ' + (unnamed === 1 ? 'it counts' : 'they count') + ' as 0.', 'warn');

    // Actual, as an amount a task in the same units as Planned.
    var anyRunning = false, lastFinish = null;
    var act = tasks.map(function (t, k) {
      var a = 0, done = t.af != null;
      if (vt === 'weighted') {
        var pct = t.prog != null ? t.prog : (done ? 100 : null);
        if (pct == null) return null;
        a = amount[k] * pct / 100;
        if (pct > 0 && pct < 100 && !done) anyRunning = true;
      } else if (vt === 'nominal') {
        var v = t.actv != null ? t.actv : (done ? amount[k] : null);
        if (t.actv == null && done) P.add(t.where + ' is finished with no actual value, so it counts at its planned value.', 'info', t.i);
        if (v == null) return null;
        a = v;
        if (!done && v > 0) anyRunning = true;
      } else return null;
      if (done) lastFinish = lastFinish == null ? t.af : Math.max(lastFinish, t.af);
      return a;
    });
    var asOf = status;
    if (vt !== 'overall' && asOf == null) {
      if (anyRunning) { asOf = PS.today(); P.add('There is no status date, so progress is counted to today, ' + PS.fmt(asOf) + '.', 'warn', 'statusDate'); }
      else if (lastFinish != null) asOf = lastFinish;
    }
    if (vt === 'overall' && asOf == null && readings.length) asOf = readings[readings.length - 1].d;

    // The days the curve covers.
    var lo = Infinity, hi = -Infinity;
    tasks.forEach(function (t, k) {
      lo = Math.min(lo, t.s); hi = Math.max(hi, t.f);
      if (act[k] != null) { var as = t.as != null ? t.as : t.s; lo = Math.min(lo, as); if (t.af != null) hi = Math.max(hi, t.af); }
    });
    readings.forEach(function (rd) { lo = Math.min(lo, rd.d); hi = Math.max(hi, rd.d); });
    if (asOf != null) { lo = Math.min(lo, asOf); hi = Math.max(hi, asOf); }
    if (hi - lo > MAX_DAYS) {
      P.add('The plan runs over 100 years. Check the dates for a typo.', 'error');
      return finish(o, kind, [], [], [], -1, P, { tasks: tasks.length });
    }
    var N = hi - lo + 1;
    var dayPlan = new Float64Array(N), dayAct = new Float64Array(N);
    tasks.forEach(function (t, k) {
      if (amount[k] <= 0) return;
      var n = t.f - t.s + 1, sh = dayShares(n, profile);
      for (var d = 0; d < n; d++) dayPlan[t.s - lo + d] += amount[k] * sh[d];
    });
    var actUntil = asOf;
    if (vt !== 'overall') tasks.forEach(function (t, k) {
      if (act[k] == null || act[k] <= 0) return;
      var as = t.as != null ? t.as : t.s;
      if (t.as == null) P.add(t.where + ' has progress but no actual start, so its planned start is used.', 'info', t.i);
      var ae = t.af != null ? t.af : asOf;
      if (asOf != null && ae > asOf) {
        if (t.af != null) P.add(t.where + ': the actual finish is after the status date, so its progress is counted to the status date.', 'warn', t.i);
        ae = asOf;
      }
      if (asOf != null && as > asOf) { P.add(t.where + ': the actual start is after the status date, so its progress is counted on the status date.', 'warn', t.i); as = asOf; }
      if (ae < as) ae = as;
      var n = ae - as + 1;
      for (var d = 0; d < n; d++) dayAct[as - lo + d] += act[k] / n;
    });

    var periods = coverPeriods(kind, lo, hi);
    // Running totals at each period's last day.
    var planC = [], actC = [], cp = 0, ca = 0, k0 = 0;
    var dayCumPlan = new Float64Array(N);
    for (var d = 0; d < N; d++) { cp += dayPlan[d]; dayCumPlan[d] = cp; }
    periods.forEach(function (p) {
      var e = Math.min(p.end, hi) - lo;
      planC.push(e >= 0 ? dayCumPlan[e] : 0);
    });
    var lastAct = -1, sIdx = asOf != null ? periodOf(periods, asOf) : -1;
    if (vt === 'overall') {
      periods.forEach(function (p, i) {
        if (!readings.length || p.start > readings[readings.length - 1].d) { actC.push(0); return; }
        actC.push(readingAt(readings, Math.min(p.end, readings[readings.length - 1].d), lo));
        lastAct = i;
      });
    } else {
      var hasAct = act.some(function (a) { return a != null; });
      var stop = asOf != null ? asOf - lo : -1;
      periods.forEach(function (p, i) {
        var e = Math.min(p.end, hi) - lo;
        for (; k0 <= e && k0 < N; k0++) ca += dayAct[k0];
        actC.push(ca);
        if (hasAct && stop >= 0 && p.start - lo <= stop) lastAct = i;
      });
    }
    var extra = { tasks: tasks.length, rawTotal: rawTotal, asOf: asOf, lo: lo, hi: hi, profile: profile, statusIdx: sIdx, readings: readings.length };
    // The figures at the status date itself, to the day.
    if (asOf != null && lastAct >= 0) {
      var sd = Math.max(0, Math.min(N - 1, asOf - lo));
      extra.planAtStatus = asOf < lo ? 0 : dayCumPlan[sd];
      if (vt === 'overall') extra.actAtStatus = readingAt(readings, Math.min(asOf, readings[readings.length - 1].d), lo);
      else { var s = 0; for (var q = 0; q <= sd; q++) s += dayAct[q]; extra.actAtStatus = s; }
      // When the plan reached what has been done: the day, between two days' totals.
      extra.esDay = earnedDay(dayCumPlan, extra.actAtStatus, lo);
    }
    return finish(o, kind, periods, planC, actC, lastAct, P, extra);
  }
  // A reading line's value on a day: 0 the day before lo, straight lines between readings.
  function readingAt(rd, day, lo) {
    var pd = lo - 1, pv = 0;
    for (var i = 0; i < rd.length; i++) {
      if (rd[i].d >= day) {
        if (rd[i].d === pd) return rd[i].v;
        return pv + (rd[i].v - pv) * (day - pd) / (rd[i].d - pd);
      }
      pd = rd[i].d; pv = rd[i].v;
    }
    return pv;
  }
  /* The point in time, in days counted like the plan's (the end of day lo is
     lo + 1), at which the planned running total reached v: the earned
     schedule. Between the end of one day and the next it moves in a line. */
  function earnedDay(cum, v, lo) {
    var N = cum.length;
    if (v <= EPS) return lo;
    var prev = 0;
    for (var d = 0; d < N; d++) {
      if (cum[d] >= v - EPS) {
        var step = cum[d] - prev;
        return lo + d + (step > EPS ? (v - prev) / step : 1);
      }
      prev = cum[d];
    }
    return lo + N;
  }

  /* ── Both modes end here: per-period values, variance and the summary ── */
  function finish(o, kind, periods, planC, actC, lastAct, P, extra) {
    var vt = o.vtype, n = periods.length;
    var rows = periods.map(function (p, i) {
      var cpv = planC[i], prevP = i ? planC[i - 1] : 0;
      var has = i <= lastAct;
      var cav = has ? actC[i] : null, prevA = i ? actC[i - 1] : 0;
      return { i: i, label: p.label, short: p.short, start: p.start, end: p.end,
        plan: cpv - prevP, act: has ? cav - prevA : null, cumPlan: cpv, cumAct: cav, variance: has ? cav - cpv : null };
    });
    rows.forEach(function (r) {
      if (r.plan < -EPS) P.add(r.label + ': the planned running total goes down.', 'warn');
      if (r.act != null && r.act < -EPS) P.add(r.label + ': the actual running total goes down.', 'warn');
    });
    var total = n ? planC[n - 1] : 0;
    if (vt !== 'nominal' && n && total > 0 && Math.abs(total - 100) > 0.05 && o.mode === 'simple' && vt === 'overall')
      P.add('The plan reaches ' + round(total, 1) + '% by the last period, not 100%.', 'warn');
    var res = { mode: o.mode, vtype: vt, period: kind, pct: vt !== 'nominal', rows: rows, total: total, lastAct: lastAct, problems: P.list };
    Object.keys(extra || {}).forEach(function (k) { res[k] = extra[k]; });
    // The summary at the last period with an Actual (Simple), or the status date (Detailed).
    if (lastAct >= 0) {
      var r = rows[lastAct];
      var detailedStatus = o.mode === 'detailed' && res.planAtStatus != null;
      res.planToDate = detailedStatus ? res.planAtStatus : r.cumPlan;
      res.actToDate = detailedStatus ? res.actAtStatus : r.cumAct;
      res.varToDate = res.actToDate - res.planToDate;
      res.ratio = res.planToDate > EPS ? res.actToDate / res.planToDate : null;
      // Earned schedule, in periods: how far along the plan the work done sits, against the time gone.
      if (detailedStatus) {
        res.timeVarDays = res.esDay - (res.asOf + 1);
      } else {
        var cum = [0].concat(rows.map(function (x) { return x.cumPlan; })), v = res.actToDate, es = n;
        for (var k = 0; k < n; k++) {
          if (cum[k + 1] >= v - EPS) { var step = cum[k + 1] - cum[k]; es = k + (step > EPS ? (v - cum[k]) / step : 1); if (v <= EPS) es = 0; break; }
        }
        res.timeVarPeriods = es - (lastAct + 1);
      }
    }
    // When the plan finishes: the first period that reaches its total.
    for (var j = 0; j < n; j++) if (total > 0 && rows[j].cumPlan >= total - Math.max(EPS, total * 1e-9)) { res.planFinishIdx = j; break; }
    return res;
  }
  function round(v, dp) { var f = Math.pow(10, dp || 0); return Math.round(v * f) / f; }

  /* state: { mode, vtype, period, firstPeriod, entry, statusDate, spread, data } */
  function compute(state) {
    var o = state || {}, P = Problems();
    var opt = { mode: o.mode === 'detailed' ? 'detailed' : 'simple', vtype: TYPES.indexOf(o.vtype) >= 0 ? o.vtype : 'nominal',
      period: o.period, firstPeriod: o.firstPeriod || '', entry: o.entry === 'cumulative' ? 'cumulative' : 'period',
      statusDate: o.statusDate || '', spread: o.spread };
    var data = o.data || {};
    return opt.mode === 'detailed' ? detailed(opt, data.detailed || {}, P) : simple(opt, data.simple || {}, P);
  }

  var api = { TYPES: TYPES, PERIODS: PERIODS, PROFILES: PROFILES, PROFILE_F: PROFILE_F, compute: compute, dayShares: dayShares,
    makePeriods: makePeriods, coverPeriods: coverPeriods, num: num, readingAt: readingAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.SCurve = api;
})(typeof window !== 'undefined' ? window : globalThis);
