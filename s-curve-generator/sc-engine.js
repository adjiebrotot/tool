/* S-Curve Generator: the curve, from the shared schedule.

   Pure functions, no page. The page (script.js) and the audit
   (_audit/run.mjs) call the same code. Loaded in the browser as
   window.SCurve, and in Node through module.exports. It takes what the
   project engine (../project-kit/engine.js, PSched.schedule) has already
   worked out, so the curve always agrees with the Table, the Gantt chart and
   the network diagrams: the same plan, the same status date, the same
   earned value.

   ── Measure ───────────────────────────────────────────────────────────────
     cost  money, from the Resources: each task's budget (BAC) is its cost.
     pct   percent complete: each task is worth its weight (by Cost or by
           Duration, as the project's Weight by says) of 100%.
   With nothing costed anywhere, cost has nothing to draw, so the curve is
   drawn as percent complete (`measure` says which was drawn, `asked` which
   was asked for).

   ── Four lines, one day at a time ─────────────────────────────────────────
     Planned value (PV)  each task's value spread evenly over its planned
                         working days (a milestone's on its day). Its total
                         to the status date is the engine's PV.
     Earned value (EV)   each task's value times its % complete, spread
                         evenly over the working days it has really run: its
                         Actual start to its Actual finish, or to the status
                         date while it runs. Stops at the status date.
     Actual cost (AC)    what each task has really cost (the engine's AC),
                         spread the same way. Cost only. Stops at the status
                         date.
     Forecast            from the status date on: the work left (ETC, the
                         value not yet earned) spread over the working days
                         the updated schedule gives it. Cost: it starts at AC
                         and ends at EAC = AC + ETC, ETC costed by the
                         project's forecast method (the engine's: the work
                         left divided by 1, CPI or CPI x SPI). Percent: it
                         starts at EV and ends at 100%.
   Days are summed into periods (a day, a week from Monday, a calendar
   month), and the curves run through each period's end and the status date.
   Percent is never scaled by an index: it is the share of the work done.   */
(function (global) {
  'use strict';
  var PS = global.PSched || (typeof require === 'function' ? require('../project-kit/engine.js') : null);

  var PERIODS = ['day', 'week', 'month'];
  var MAX_PERIODS = 1000;          // past this many, the next coarser period is used
  var MAX_DAYS = 36600;            // 100 years
  var EPS = 1e-9;
  var MON = PS.MONTHS || ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ── Periods ── */
  function periodStart(d, k) {
    if (k === 'week') return d - ((PS.dow(d) + 6) % 7);           // Monday
    if (k === 'month') { var t = PS.ymd(d); return PS.dayOf(t.y, t.m, 1); }
    return d;
  }
  function periodEnd(s, k) {
    if (k === 'week') return s + 7;
    if (k === 'month') { var t = PS.ymd(s); return t.m === 12 ? PS.dayOf(t.y + 1, 1, 1) : PS.dayOf(t.y, t.m + 1, 1); }
    return s + 1;
  }
  function label(s, k) {
    var t = PS.ymd(s);
    if (k === 'month') return { label: MON[t.m - 1] + ' ' + t.y, short: MON[t.m - 1] + ' ' + String(t.y).slice(2) };
    if (k === 'week') return { label: 'Week of ' + PS.fmt(s), short: t.d + ' ' + MON[t.m - 1] };
    return { label: PS.DOW[PS.dow(s)] + ' ' + PS.fmt(s), short: t.d + ' ' + MON[t.m - 1] };
  }

  /* ── The days a share is spread over: the working days in [a, b), else every
     day in it, else the one day `at`. ── */
  function daysIn(C, a, b, at) {
    var out = [], all = [];
    for (var d = a; d < b && out.length < MAX_DAYS; d++) { all.push(d); if (C.isWork(d)) out.push(d); }
    if (out.length) return out;
    if (all.length) return all;
    return [at];
  }
  function msDay(o) { return o.endSide ? o.es - 1 : o.es; }

  /* S: PSched.schedule(project). opts: { measure: 'cost' | 'pct', period }. */
  function build(S, opts) {
    opts = opts || {};
    var C = S.cal, R = S.rows, SD = S.status, dd = S.dd, notes = [];
    var hasCost = S.evm.bac > EPS;
    var asked = opts.measure === 'pct' ? 'pct' : 'cost';
    var measure = asked === 'cost' && !hasCost ? 'pct' : asked;
    var period = PERIODS.indexOf(opts.period) >= 0 ? opts.period : 'week';
    var acts = S.acts.map(function (k) { return R[k]; });
    var out = {
      measure: measure, asked: asked, hasCost: hasCost, period: period, periods: [], points: [], notes: notes,
      status: SD, dd: dd, statusIn: false, statusIdx: -1, weightBy: S.weightBy
    };
    if (!acts.length) { out.total = 0; out.toDate = { pv: 0, ev: 0, ac: 0, etc: 0, eac: 0, bac: 0 }; return out; }
    if (asked === 'cost' && !hasCost) notes.push({ level: 'info', key: 'noCost', msg: 'Nothing in the project has a cost yet, so the curve is percent complete. Give tasks a Money amount, or Man and Machine a unit price, in the Resources to draw it in money.' });

    // Each task's value in the measure, and what of it is earned.
    function value(x) { return measure === 'cost' ? x.bac : x.weight * 100; }
    var total = 0;
    acts.forEach(function (x) { total += value(x); });
    if (measure === 'pct' && total <= EPS) notes.push({ level: 'warn', key: 'noWeight', msg: 'Every task weighs nothing (milestones only), so there is no curve to draw.' });

    // The span: the plan and the update, and the status date when it is near.
    var lo = Infinity, hi = -Infinity;
    acts.forEach(function (x) {
      [x, x.u].forEach(function (o) {
        if (!o || o.es == null) return;
        if (x.D === 0) { var m = msDay(o); lo = Math.min(lo, m); hi = Math.max(hi, m + 1); }
        else { lo = Math.min(lo, o.es); hi = Math.max(hi, o.ef); }
      });
    });
    if (!isFinite(lo)) { lo = S.start; hi = S.finish; }
    if (hi <= lo) hi = lo + 1;
    // Near is one span of the plan, and never under two weeks, so a short plan keeps a status date days after it.
    var span = hi - lo, near = Math.max(span, 14);
    if (dd < lo && lo - dd <= near) lo = dd - 1;
    if (dd > hi && dd - hi <= near) hi = dd;
    out.statusIn = dd > lo && dd <= hi;
    if (!out.statusIn) notes.push({ level: 'info', key: 'statusFar', msg: 'The status date, ' + PS.fmt(SD) + ', is far ' + (dd <= lo ? 'before the project starts' : 'after it finishes') + ', so the chart leaves it out.' });
    if (hi - lo > MAX_DAYS) { hi = lo + MAX_DAYS; notes.push({ level: 'warn', key: 'long', msg: 'The project runs over 100 years: the curve shows the first 100.' }); }

    // A day's share of each line, from lo.
    var n = hi - lo;
    var pv = new Float64Array(n), ev = new Float64Array(n), ac = new Float64Array(n), fc = new Float64Array(n);
    function put(arr, list, amt) {
      if (!amt) return;
      var each = amt / list.length;
      list.forEach(function (d) { var i = Math.min(n - 1, Math.max(0, d - lo)); arr[i] += each; });
    }
    var sum = { pv: 0, ev: 0, ac: 0, rem: 0 };
    acts.forEach(function (x) {
      var v = value(x), u = x.u, earned = v * x.pct / 100;
      // Planned value: the plan's working days.
      if (x.D === 0) put(pv, [msDay(x)], v);
      else put(pv, daysIn(C, x.es, x.ef, x.es), v);
      // What it really ran: to its Actual finish, or to the status date.
      if (x.st !== 'todo') {
        var ran;
        if (x.D === 0) ran = [Math.min(msDay(u), SD)];
        else ran = daysIn(C, u.es, Math.min(x.st === 'done' ? u.ef : dd, dd), Math.min(u.es, SD));
        put(ev, ran, earned);
        if (measure === 'cost') put(ac, ran, x.ac);
        sum.ev += earned;
        if (measure === 'cost') sum.ac += x.ac;
      }
      // The work left, on the days the update gives it, from the status date on.
      // Cost: the engine's ETC, the work left costed by the project's forecast method. Percent: the value not yet earned.
      var left = measure === 'cost' ? x.etc : Math.max(0, v - earned);
      if (left > EPS) {
        var rest;
        if (x.D === 0) rest = [Math.max(msDay(u), dd)];
        else {
          var a = Math.max(u.es, dd), b = Math.max(u.ef, a + 1);
          rest = daysIn(C, a, b, a);
        }
        put(fc, rest, left);
        sum.rem += left;
      }
    });

    // Periods: lo to hi, coarser when there are too many.
    var k = period;
    for (;;) {
      var count = 0, s0 = periodStart(lo, k);
      for (var s = s0; s < hi && count <= MAX_PERIODS; s = periodEnd(s, k)) count++;
      if (count <= MAX_PERIODS || k === 'month') break;
      notes.push({ level: 'info', key: 'coarse', msg: 'Over ' + MAX_PERIODS + ' ' + k + 's, so the curve is drawn by ' + (k === 'day' ? 'week' : 'month') + '.' });
      k = k === 'day' ? 'week' : 'month';
    }
    out.period = k;
    // Running totals to a boundary day b (the morning of b): days before it.
    var cpv = [0], cev = [0], cac = [0], cfc = [0];
    for (var i = 0; i < n; i++) {
      cpv.push(cpv[i] + pv[i]); cev.push(cev[i] + ev[i]); cac.push(cac[i] + ac[i]); cfc.push(cfc[i] + fc[i]);
    }
    function at(c, b) { return c[Math.max(0, Math.min(n, b - lo))]; }
    var baseFc = measure === 'cost' ? sum.ac : sum.ev;     // where the forecast starts
    function point(b, kind, lab) {
      var past = b <= dd;
      return {
        x: b, kind: kind, label: lab,
        pv: at(cpv, b),
        ev: past ? at(cev, b) : null,
        ac: measure === 'cost' && past ? at(cac, b) : null,
        fc: b >= dd ? baseFc + at(cfc, b) : null
      };
    }
    var first = periodStart(lo, k);
    out.points.push(point(first, 'start', 'Start'));
    for (var p = first, pi = 0; p < hi; p = periodEnd(p, k), pi++) {
      var e = periodEnd(p, k), L = label(p, k);
      // The status date inside this period: a point of its own.
      if (out.statusIn && dd > p && dd < e) out.points.push(point(dd, 'status', 'Status date, ' + PS.fmt(SD)));
      var pt = point(e, 'end', L.label);
      pt.from = p;
      if (e === dd && out.statusIn) { pt.kind = 'status'; pt.label = 'Status date, ' + PS.fmt(SD); }
      out.points.push(pt);
      var a0 = Math.max(p, lo), a1 = Math.min(e, hi);
      var row = {
        i: pi, from: p, to: e, label: L.label, short: L.short,
        pv: at(cpv, a1) - at(cpv, a0), cumPv: at(cpv, e),
        ev: p < dd ? at(cev, Math.min(e, dd)) - at(cev, a0) : null, cumEv: p < dd ? at(cev, Math.min(e, dd)) : null,
        ac: measure === 'cost' && p < dd ? at(cac, Math.min(e, dd)) - at(cac, a0) : null,
        cumAc: measure === 'cost' && p < dd ? at(cac, Math.min(e, dd)) : null,
        fc: e > dd ? at(cfc, a1) - at(cfc, Math.max(a0, dd)) : null, cumFc: e > dd ? baseFc + at(cfc, e) : null,
        isStatus: SD >= p && SD < e
      };
      if (row.isStatus) out.statusIdx = pi;
      out.periods.push(row);
    }
    out.total = total;
    out.toDate = {
      pv: at(cpv, dd), ev: sum.ev, ac: sum.ac, etc: sum.rem,
      eac: measure === 'cost' ? sum.ac + sum.rem : sum.ev + sum.rem, bac: total
    };
    out.pctPlan = total > EPS ? out.toDate.pv / total * 100 : 0;
    out.pctDone = total > EPS ? out.toDate.ev / total * 100 : 0;
    return out;
  }

  var api = { build: build, PERIODS: PERIODS, periodStart: periodStart, periodEnd: periodEnd, label: label };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.SCurve = api;
})(typeof window !== 'undefined' ? window : globalThis);
