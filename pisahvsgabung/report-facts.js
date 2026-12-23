/* ──────────────────────────────────────────────────────────────────────────
   The facts under the downloaded report, and its figures

   Everything the report says that is not words. Loaded on the click, before
   report.js (English) or report-id.js (Indonesian); neither works anything
   out for itself.

       var F = PvgReport, x = F.facts(input);   // input: what data() in script.js returns
       var pics = F.draw(R, x, labels);         // the figures, with the labels a report gives them

   Amounts are whole rupiah a year unless a field says otherwise, shares and
   rates run from 0 to 1. A "way" is 'G' (Gabung Harta), 'P' (Pisah Harta) or
   'same' (less than Rp 1,000 apart, as on the page). The page's own keys run
   the other way round (its pisahTax is Gabung Harta): only facts() reads them.

   x.n            dependants, 0 to 3
   x.mode         'total' (household salary and a share) or 'individual' (a salary each)
   x.pay          h, w, all: gross salary of the husband, the wife, both · share: the wife's part ·
                  equal: the two are the same · only: 'h' or 'w' when the other earns nothing, else null
   x.bj           on: biaya jabatan is worked out · rate, cap · h, w: what it takes off each salary
   x.ded          the other deductions. any: some were entered · all, inH, inW: as entered (split by salary
                  in 'total') · h, w: what counted · cut: part of one did not fit inside that salary
   x.net          h, w, all: net income
   x.ptkp         base, married, spouse, each (for one dependant): the four amounts used · law: the same four
                  as the statute has them · edited: { base, married, spouse, each } true where they differ, any ·
                  K, TK: husband's and wife's allowance under G · KI: the couple's under P
   x.code         K, KI: the status codes ('K/1', 'K/I/1'; KI reads K/n where the wife has no net income)
   x.bands        the brackets: [{ from, to (null: no limit), rate, h, w, both, pair }], the last four the
                  taxable income inside it: his and hers under G, their sum, and the couple's under P
   x.bandsEdited  the brackets differ from the statute · x.rising: no rate is below the one before it
   x.G            pkpH, pkpW, pkp, taxH, taxW, tax, rate (tax over gross salary)
   x.P            pkp, tax, rate, taxH, taxW and shareH (the tax shared by net income)
   x.way, x.save  the cheaper way for this household and by how much · x.part: save over the dearer tax ·
                  x.slight: under 1% of it · x.nil: no tax either way
   x.why          what the difference is made of; P.tax - G.tax = ladder - allowance, to the rupiah.
                  ladder: what one run through the brackets costs over two, on the same taxable income ·
                  allowance: what P's larger use of the PTKP takes off (below 0: P's allowance is the smaller) ·
                  idleH, idleW: PTKP left unused under G · gap: the couple's PTKP under P less the two under G ·
                  oneRate: the only rate that applies either way, or null · topG, topP: the highest rate reached
   x.sweep        the same household at salaries from lo to hi, share and other deductions kept
     .rows        [{ s, G, P, d (P less G), way }] every Rp 1 million of salary, with the taxable income not rounded
     .table       the rows the page's own table shows, as the page has them: [{ s, G, P, d, rG, rP (tax over gross),
                  way, netH, netW, net, KI, pkpH, pkpW, taxH, taxW, pkp, payH, payW }], the first at lo, the last at hi
     .turns       every salary where the cheaper way changes: [{ at (read in a straight line between two rows), from, to
                  (ways), lo, hi (the rows on either side), level: 0, or the last salary at which the two cost the same
                  where they do for a while between lo and hi, and then say lo and hi rather than at }]
                  Where level is set, "from is cheaper up to lo, to is cheaper above level": every section quotes level,
                  not hi. Where .level is set, the first stretch is cheaper only above .level.to, so quote that too.
     .zones       the stretches between the turns: [{ way, lo, hi, first, last (where it is the cheaper), ties (level at
                  some salaries in it), gaps (level at some between first and last) }]; none when the two never differ
     .most        G, P: null, or for that way: max (its largest saving), at (the salary with it, the first if there are many), holds (it
                  stays there to hi), grows (it never shrinks before at), last (still growing at hi), end (saving at hi)
     .twoWays     each way is the cheaper somewhere in lo to hi, so a largest saving has to say whose it is
     .minor       the way that wins somewhere, but by under 2% of what the other saves at most; or null
     .level       { to, nil } the two are the same from lo up to this salary (nil: no tax there), or null
     .here        'in', 'below' or 'above': where this household's salary lies against lo to hi
     .zone        the stretch this household's salary lies in, or null
     .near        the turn within a tenth of this household's salary (none where the two are level around it), or null
   x.closeup      [lo, hi] of salary for a figure around the turns, or null when the main one shows them

   labels for draw(): gabung, pisah, cheaperG, cheaperP, level, here (the marker), salaryAxis, taxAxis,
   gapAxis, num(value, decimals) → text. It returns { tax, gap, near }; gap is null when the two never
   differ, near when there is no closeup.
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var F = global.PvgReport = {};
  var EVEN = 1000;                       // closer than this is "the same", as on the page
  var M = 1e6;

  function wayOf(d){ return Math.abs(d) < EVEN ? 'same' : d > 0 ? 'G' : 'P'; }

  /* An amount cut down for a sentence: { v: 18.6, d: 1, unit: 'M' } for 18,550,000. unit is '', 'M' (10⁶),
     'B' (10⁹) or 'T' (10¹²); exact says whether rounding left it alone. Half goes up, as on the page. */
  F.scale = function(x){
    var a = Math.abs(x), U = [['', 1, 0], ['M', 1e6, 1], ['B', 1e9, 2], ['T', 1e12, 2]], i = a >= 1e12 ? 3 : a >= 1e9 ? 2 : a >= 1e6 ? 1 : 0, v = half(a / U[i][1], U[i][2]);
    if(i && i < 3 && v >= 1000){ i++; v = half(v / 1000, U[i][2]); }
    var d = U[i][2];
    while(d && Math.abs(v - half(v, d - 1)) < 1e-9) d--;
    return { v: x < 0 ? -v : v, d: d, unit: U[i][0], exact: Math.abs(v * U[i][1] - a) < 0.5 };
  };
  function half(x, d){ return Number(Math.round(Number(x.toFixed(9) + 'e' + d)) + 'e-' + d); }

  F.facts = function(input){
    var S = input.s, c = input.state.summary.current, law = input.law, x = { n: S.dependents, mode: S.inputMode };
    var bands = S.brackets;
    function tax(p){ var t = 0, prev = 0; bands.forEach(function(b){ var top = b.to == null ? Infinity : b.to; t += Math.max(0, Math.min(p, top) - prev) * b.rate; prev = Math.max(prev, top); }); return t; }
    function inside(p, i){ var lo = i ? bands[i - 1].to : 0, hi = bands[i].to == null ? Infinity : bands[i].to; return Math.max(0, Math.min(p, hi) - lo); }
    function top(p){ var r = 0; bands.forEach(function(b, i){ if(inside(p, i) > 0) r = Math.max(r, b.rate); }); return r; }

    x.pay = { h: c.husbandGross, w: c.wifeGross, all: c.totalGross, share: c.totalGross > 0 ? c.wifeGross / c.totalGross : 0 };
    x.pay.equal = Math.abs(x.pay.h - x.pay.w) < 1;
    x.pay.only = x.pay.w < 1 ? 'h' : x.pay.h < 1 ? 'w' : null;
    x.net = { h: c.husbandNet, w: c.wifeNet, all: c.netIncome };
    var inH = S.inputMode === 'individual' ? S.husbandDeduction : S.deduction * (1 - x.pay.share), inW = S.inputMode === 'individual' ? S.wifeDeduction : S.deduction * x.pay.share;
    x.bj = { on: !!S.biayaJabatan, rate: input.bj.rate, cap: input.bj.cap, h: c.husbandBJ, w: c.wifeBJ };
    x.ded = { any: S.deduction > 0, all: S.deduction, inH: inH, inW: inW, h: x.pay.h - x.net.h - x.bj.h, w: x.pay.w - x.net.w - x.bj.w };
    x.ded.cut = inH - x.ded.h > 0.5 || inW - x.ded.w > 0.5;

    var P = { base: S.ptkpBase, married: S.ptkpMarried, spouse: S.ptkpSpouse, each: S.ptkpDependent };
    x.ptkp = P;
    P.law = law.ptkp;
    P.edited = { any: false };
    ['base', 'married', 'spouse', 'each'].forEach(function(k){ P.edited[k] = P[k] !== law.ptkp[k]; if(P.edited[k]) P.edited.any = true; });
    P.K = c.ptkpH; P.TK = c.ptkpW; P.KI = c.ptkpGabung;
    x.code = { K: 'K/' + x.n, KI: (x.net.w > 0 ? 'K/I/' : 'K/') + x.n };
    x.bandsEdited = JSON.stringify(bands.map(function(b){ return [b.to, b.rate]; })) !== JSON.stringify(law.brackets.map(function(b){ return [b.to, b.rate]; }));
    x.rising = bands.every(function(b, i){ return !i || b.rate >= bands[i - 1].rate; });

    var h = c.taxableH, w = c.taxableW, pair = c.taxableGabung;
    x.G = { pkpH: h, pkpW: w, pkp: h + w, taxH: tax(h), taxW: tax(w), tax: c.pisahTax, rate: c.pisahRate };
    x.P = { pkp: pair, tax: c.gabungTax, rate: c.gabungRate, shareH: x.net.all > 0 ? x.net.h / x.net.all : 0 };
    x.P.taxH = x.P.tax * x.P.shareH; x.P.taxW = x.P.tax - x.P.taxH;
    x.bands = bands.map(function(b, i){ return { from: i ? bands[i - 1].to : 0, to: b.to, rate: b.rate, h: inside(h, i), w: inside(w, i), both: inside(h, i) + inside(w, i), pair: inside(pair, i) }; });
    var diff = x.P.tax - x.G.tax, dear = Math.max(x.P.tax, x.G.tax);
    x.way = wayOf(diff); x.save = x.way === 'same' ? 0 : Math.abs(diff); x.part = dear > 0 ? x.save / dear : 0; x.slight = x.way !== 'same' && x.part < 0.01; x.nil = dear < 0.5;
    var used = {}; x.bands.forEach(function(b){ if(b.both > 0 || b.pair > 0) used[b.rate] = 1; });
    used = Object.keys(used);
    x.why = { ladder: tax(h + w) - x.G.taxH - x.G.taxW, allowance: tax(h + w) - x.P.tax, idleH: Math.max(0, P.K - x.net.h), idleW: Math.max(0, P.TK - x.net.w), gap: P.KI - P.K - P.TK,
              oneRate: used.length === 1 ? +used[0] : null, topG: Math.max(top(h), top(w)), topP: top(pair) };

    /* ── The same household at other salaries ── */
    var table = input.state.rows.map(function(r){
      return { s: r.totalGross, G: r.pisahTax, P: r.gabungTax, d: r.diff, rG: r.pisahRate, rP: r.gabungRate, way: wayOf(r.diff), netH: r.husbandNet, netW: r.wifeNet, net: r.netIncome, KI: r.ptkpGabung,
               pkpH: r.taxableH, pkpW: r.taxableW, taxH: r.taxH, taxW: r.taxW, pkp: r.taxableGabung, payH: r.taxH_g, payW: r.taxW_g };
    });
    // The page works at 86 salaries. What is said of the salaries between them needs closer steps, and the
    // taxable income as it is, since rounding it down would add steps of its own.
    function sum(s){
      var gw = s * x.pay.share, gh = s - gw, bj = function(g){ return x.bj.on ? Math.min(g * x.bj.rate, x.bj.cap) : 0; };
      var nh = Math.max(0, gh - bj(gh) - inH), nw = Math.max(0, gw - bj(gw) - inW), g = tax(Math.max(0, nh - P.K)) + tax(Math.max(0, nw - P.TK)), p = tax(Math.max(0, nh + nw - P.K - (nw > 0 ? P.spouse : 0)));
      return { s: s, G: g, P: p, d: p - g, way: wayOf(p - g) };
    }
    var rows = [], from = table[0].s, to = table[table.length - 1].s;
    for(var at = from; at <= to; at += M) rows.push(sum(at));
    var n = rows.length - 1, W = x.sweep = { rows: rows, lo: from, hi: to, turns: [], zones: [] }, last = null;
    W.table = [100, 150, 200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000].map(function(m){ return table.filter(function(r){ return r.s >= m * M; })[0]; })
      .filter(function(r, i, a){ return r && a.indexOf(r) === i; });
    rows.forEach(function(r){
      if(r.way === 'same') return;
      if(last && last.way !== r.way) W.turns.push({ at: last.s + (r.s - last.s) * Math.abs(last.d) / (Math.abs(last.d) + Math.abs(r.d)), from: last.way, to: r.way, lo: last.s, hi: r.s, level: r.s - last.s > (r.s < 1000 * M ? 3 : 15) * M ? r.s - M : 0 });
      last = r;
    });
    if(last) for(var i = 0; i <= W.turns.length; i++){
      var before = W.turns[i - 1], after = W.turns[i], lo = before ? before.hi : W.lo, hi = after ? after.lo : W.hi;
      var on = rows.filter(function(r){ return r.s >= lo && r.s <= hi && r.way !== 'same'; }), first = on[0].s, end = on[on.length - 1].s;
      W.zones.push({ way: on[0].way, lo: lo, hi: hi, first: first, last: end, ties: rows.some(function(r){ return r.s >= lo && r.s <= hi && r.way === 'same'; }), gaps: rows.some(function(r){ return r.s > first && r.s < end && r.way === 'same'; }) });
    }
    function most(way){
      var sign = way === 'G' ? 1 : -1, v = rows.map(function(r){ return Math.max(0, sign * r.d); }), max = Math.max.apply(null, v);
      if(max < EVEN) return null;
      var slack = Math.max(EVEN, max * 0.001), at = 0, peak = v.indexOf(max), best = rows[peak].s;
      // The top itself, which lies between two rows: closer and closer steps around it.
      [1e4, 100, 1].forEach(function(step){ var c = best, w = step * 100; for(var s = Math.max(W.lo, c - w); s <= Math.min(W.hi, c + w); s += step){ var q = sign * sum(s).d; if(q > max + 0.5){ max = q; best = s; } } });
      if(Math.abs(max - 100 * Math.round(max / 100)) < 2) max = 100 * Math.round(max / 100);
      while(v[at] < max - slack && at < peak) at++;
      var where = peak - at > 2 ? rows[at].s : best;
      var holds = W.hi - where >= 200 * M && v.slice(peak).every(function(q){ return q >= max - slack; }), grows = true, high = 0;
      var last = !holds && v[n] >= max - slack; if(last) where = W.hi;
      for(var j = 0; j <= at; j++){ if(v[j] < high - EVEN) grows = false; high = Math.max(high, v[j]); }
      return { max: max, at: where, holds: holds, grows: grows, last: last, end: wayOf(rows[n].d) === way ? v[n] : 0 };
    }
    W.most = { G: most('G'), P: most('P') };
    var g = W.most.G, p = W.most.P;
    W.twoWays = !!(g && p);
    W.minor = g && p ? (g.max < 0.02 * p.max ? 'G' : p.max < 0.02 * g.max ? 'P' : null) : null;
    var k = 0; while(k <= n && rows[k].way === 'same') k++;
    W.level = k ? { to: rows[k - 1].s, nil: rows[k - 1].G < EVEN && rows[k - 1].P < EVEN } : null;
    W.here = x.pay.all < W.lo ? 'below' : x.pay.all > W.hi ? 'above' : 'in';
    W.zone = W.here !== 'in' ? null : W.zones.filter(function(z){ return x.pay.all <= z.hi; })[0] || null;
    if(W.zone && x.pay.all < W.zone.lo && W.turns.some(function(t){ return x.pay.all > t.lo && x.pay.all < t.hi && (t.level || x.pay.all < t.at); })) W.zone = W.zones[W.zones.indexOf(W.zone) - 1];
    W.near = W.turns.filter(function(t){ return !t.level && Math.abs(t.at - x.pay.all) <= 0.1 * x.pay.all; })[0] || null;
    var end = W.turns.length ? W.turns[W.turns.length - 1].at : 0;
    x.closeup = end && end <= 800 * M && !W.minor ? [W.lo, Math.min(1000 * M, Math.max(300 * M, Math.ceil(end * 1.6 / (100 * M)) * 100 * M))] : null;
    return x;
  };

  /* ── The figures ── */
  F.draw = function(R, x, L){
    var W = x.sweep, heights = { tax: 288 };
    if(W.zones.length) heights.gap = 262;
    if(x.closeup) heights.near = 262;
    return R.stage(700, heights, function(els){
      var css = getComputedStyle(document.body), v = function(k){ return css.getPropertyValue(k).trim(); };
      var C = { G: v('--accent'), P: v('--gold'), same: '#7A879C', grid: v('--chart-grid'), text: v('--chart-text'), ink: v('--text') };
      var family = css.fontFamily, out = {};
      // This household's own salary, as a rule through the plot with its name on top.
      var mark = { id: 'pvgReportHere', afterDatasetsDraw: function(ch){
        var X = ch.scales.x, s = x.pay.all / M;
        if(W.here !== 'in' || s > X.max) return;
        var g = ch.ctx, a = ch.chartArea, px = X.getPixelForValue(s);
        g.save();
        g.strokeStyle = C.ink; g.lineWidth = 1; g.setLineDash([2, 3]);
        g.beginPath(); g.moveTo(px, a.top); g.lineTo(px, a.bottom); g.stroke();
        g.font = '600 12px ' + family; g.fillStyle = C.ink; g.textBaseline = 'bottom';
        var wide = g.measureText(L.here).width;
        g.textAlign = 'left';
        g.fillText(L.here, Math.min(Math.max(a.left, px - wide / 2), a.right - wide), a.top - 4);
        g.restore();
      } };
      function chart(key, datasets, yTitle, lo, hi){
        // Whole steps, so that nil is always one of the lines.
        var ys = [0].concat.apply([0], datasets.map(function(o){ return o.data.map(function(q){ return q.y; }).filter(isFinite); })), min = Math.min.apply(null, ys), max = Math.max.apply(null, ys);
        if(max - min < 0.001){ min = -1; max = 1; }
        var ten = Math.pow(10, Math.floor(Math.log((max - min) / 5) / Math.LN10)), unit = [1, 2, 5, 10].filter(function(q){ return q * ten * 6 >= max - min; })[0] * ten;
        var ticks = function(val, i, all){ var step = all.length > 1 ? Math.abs(all[1].value - all[0].value) : 1; return L.num(val, step < 0.0999 ? 2 : step < 0.999 ? 1 : 0); };
        var ch = new global.Chart(els[key].canvas, { type: 'line', data: { datasets: datasets }, plugins: [mark], options: {
          responsive: true, maintainAspectRatio: false, animation: false, events: [], layout: { padding: { top: 18, right: 16 } }, parsing: false, normalized: true,
          plugins: { tooltip: { enabled: false }, legend: { position: 'bottom', reverse: key === 'tax', labels: { usePointStyle: true, pointStyleWidth: 34, padding: 16, color: C.ink, font: { size: 12, family: family },
            generateLabels: function(c){ return c.data.datasets.map(function(o, i){ return { text: o.label, datasetIndex: i, pointStyle: 'line', strokeStyle: o.borderColor, lineWidth: 3, lineDash: o.borderDash, fontColor: C.ink }; }); } } } },
          scales: { x: { type: 'linear', min: lo, max: hi, title: { display: true, text: L.salaryAxis, color: C.text, font: { size: 12, family: family } }, ticks: { color: C.text, font: { size: 12, family: family }, callback: ticks }, grid: { color: C.grid } },
                    y: { min: Math.floor(min / unit + 1e-9) * unit, max: Math.ceil(max / unit - 1e-9) * unit, title: { display: true, text: yTitle, color: C.text, font: { size: 12, family: family } }, ticks: { stepSize: unit, color: C.text, font: { size: 12, family: family }, callback: ticks },
                         grid: { color: function(q){ return q.tick && q.tick.value === 0 ? C.text : C.grid; }, lineWidth: function(q){ return q.tick && q.tick.value === 0 ? 2 : 1; } } } }
        } });
        out[key] = R.picture(els[key].canvas);
        ch.destroy();
      }
      function line(label, color, data, dash){ return { label: label, data: data, borderColor: color, backgroundColor: color, borderWidth: 3, borderDash: dash || [], pointRadius: 0, tension: 0, spanGaps: false }; }
      // Dashes for the second line, so both are seen where one lies on the other.
      chart('tax', [line(L.pisah, C.P, W.rows.map(function(r){ return { x: r.s / M, y: r.P / M }; }), [7, 4]), line(L.gabung, C.G, W.rows.map(function(r){ return { x: r.s / M, y: r.G / M }; }))], L.taxAxis, W.lo / M, W.hi / M);

      function shade(o){ o.fill = 'origin'; o.backgroundColor = o.borderColor + '2A'; return o; }
      // The difference in the colour of the way that is cheaper there, parted where it passes nil.
      function gap(key, lo, hi){
        var sets = { G: [], P: [], same: [] }, rows = W.rows.filter(function(r){ return r.s >= lo && r.s <= hi; });
        function put(k, a, b){ var s = sets[k], q = s[s.length - 1]; if(!q || q.x !== a.x || q.y !== a.y){ if(q) s.push({ x: q.x, y: NaN }); s.push(a); } s.push(b); }
        for(var i = 1; i < rows.length; i++){
          var a = rows[i - 1], b = rows[i], A = { x: a.s / M, y: a.d / M }, B = { x: b.s / M, y: b.d / M };
          if(a.way !== 'same' && b.way !== 'same' && a.way !== b.way){
            var z = { x: A.x + (B.x - A.x) * Math.abs(a.d) / (Math.abs(a.d) + Math.abs(b.d)), y: 0 };
            put(a.way, A, z); put(b.way, z, B);
          } else put(a.way === 'same' ? b.way : a.way, A, B);
        }
        var list = [];
        if(sets.G.length) list.push(shade(line(L.cheaperG, C.G, sets.G)));
        if(sets.P.length) list.push(shade(line(L.cheaperP, C.P, sets.P)));
        if(sets.same.length) list.push(line(L.level, C.same, sets.same));
        chart(key, list, L.gapAxis, lo / M, hi / M);
      }
      if(heights.gap) gap('gap', W.lo, W.hi);
      if(heights.near) gap('near', x.closeup[0], x.closeup[1]);
      return { tax: out.tax, gap: out.gap || null, near: out.near || null };
    });
  };
})(window);
