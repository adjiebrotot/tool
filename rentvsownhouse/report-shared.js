/* ──────────────────────────────────────────────────────────────────────────
   What the two Rent vs Own reports share, in both languages: how one series
   passes another, and the line chart their figures are. No words.

   RvoReport.lead(a, b)   a, b: one value a year from year 0.
     .way    'a', 'b' or 'tie' (less than 0.5 apart) in the last year
     .turns  [{ year, to }]: each year the side that is ahead changes, years level not counted
     .first  the side ahead the first time the two differ, or null when they never do
     .since  the first year of the stretch the last year's side has been ahead without a break
             (a level year ends a stretch); null when level at the end
     .never  { a, b } true when that side is ahead in no year
     .level  how many years the two are level
     .up, .down   { at, v }: the year a is furthest ahead and furthest behind (null when it never is)
     .widens the gap never narrows from .since to the end (needs two years or more)

   RvoReport.collected(S)   the Quick Start home whose price and rent these inputs still are, or null
     .type    its key in RVO_QUICKSTART.types, with .city, .month (its data's, YYYY-MM)
     .whole   costs, growth, rates and loan are still its own too
     .sources [{ name, url }]: what it was collected from, all of its city's when .whole

   RvoReport.draw(R, charts)   charts: { key: { x, y, tick(v), lines, legend, h } } → { key: picture }
     x, y     axis titles; tick(v) writes a value on the y axis
     lines    [{ color (a hex colour or a CSS variable name), dash, data: one a year from 0, band: [lo, hi] }]
     legend   [{ label, color, dash }]
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var EVEN = 0.5;
  function side(d){ return d > EVEN ? 'a' : d < -EVEN ? 'b' : 'tie'; }
  var REST = ['downPaymentPct', 'mortgageTerm', 'houseGrowth', 'sellingCostPct', 'setupCost', 'setupCostType', 'ownOngoingCost', 'ownOngoingCostFreq', 'ownOngoingCostType', 'ownOngoingInflation',
    'rentInflation', 'rentOngoingCost', 'rentOngoingCostFreq', 'rentOngoingCostType', 'rentOngoingInflation', 'riskFreeRate'];
  // Whether a source of the Quick Start is about this home at all: its kind, its place and its number of bedrooms.
  var PLACE = /\b(Subiaco|Richmond|South Yarra|Surry Hills|South Brisbane|Nerima|Manhattan|Queens|Staten Island|Lakeview|South Loop|Portage Park|Andheri West|Powai|Chembur|Binh Thanh|Denpasar|Kerobokan|Jimbaran)\b/;
  function about(name, k, where){
    var apt = /\b(condos?|apartments?|flats?(?! \d)|units?|co-op|non-landed|studio|attached dwellings)\b/i.test(name), house = /\b(houses|villas?|townhouses?|detached|single-family|house (median|sale|rents?|prices by d.partement))\b/i.test(name);
    var place = PLACE.exec(name), beds = /\b(\d)[ -]?(BHK|BR|bedroom)\b/i.exec(name);
    if(/cross-check|by type of dwelling/i.test(name)) return false;
    if(/^apt/.test(k) ? house && !apt : apt && !house) return false;
    // A place named only to compare with is not where the home is.
    var there = String(where).replace(/\bthan an? [^.,;]*/g, '');
    return !(place && there.indexOf(place[1]) < 0) && !(beds && k.indexOf('-' + beds[1]) < 0);
  }
  /* The Quick Start home a state still is, with the sources of the figures it still holds, or null.
     whole: every figure stands, and the city's sources count too. Once a figure has been changed only the price and the
     rent are the Quick Start's, with the sources given for that home; a changed price or rent leaves none.
     few: only the price and the rent are wanted. */
  function collected(S, few){
    var QS = global.RVO_QS, D = global.RVO_QUICKSTART, best = null;
    if(!QS || !D) return null;
    D.cities.forEach(function(c){
      Object.keys(c.homes).forEach(function(k){
        var p = QS.preset(QS.id(c.key, k));
        if(Number(S.propertyPrice) !== p.propertyPrice || Number(S.rentAmount) !== p.rentAmount || S.rentFreq !== p.rentFreq) return;
        var n = REST.filter(function(f){ return String(S[f]) === String(p[f]); }).length, span = function(q){ return JSON.stringify((q.ratePeriods || []).map(function(r){ return [Number(r.toYear), Number(r.rateMin), Number(r.rateMax)]; })); };
        var loan = S.mortgageMode === p.mortgageMode && (p.mortgageMode === 'detailed' ? span(S) === span(p) : Number(S.mortgageRate) === p.mortgageRate);
        if(best && best.n >= n) return;
        var whole = !few && n === REST.length && loan && S.ownCostsMode !== 'detailed' && S.rentCostsMode !== 'detailed', h = c.homes[k], own = h.sources || [], seen = {};
        best = { n: n, type: k, city: c.city, month: c.asOf, whole: whole, sources: (whole ? own.concat(c.sources.filter(function(s){ return about(s.name, k, h.where); })) : own.filter(function(s){ return !/budget/i.test(s.name); }))
          .filter(function(s){ return !seen[s.url] && (seen[s.url] = 1); }) };
      });
    });
    return best && best.sources.length ? best : null;
  }
  // The same for several states at once, each with all its figures or, where one of them is changed, with its price and rent only.
  function collectedAll(list){
    var sets = list.map(function(S){ return collected(S); });
    return sets.every(function(s){ return !s || s.whole; }) ? sets : list.map(function(S){ return collected(S, true); });
  }
  function lead(a, b){
    var turns = [], first = null, last = null, level = 0, up = null, down = null;
    a.forEach(function(v, y){
      var d = v - b[y], s = side(d);
      if(s === 'tie'){ level++; return; }
      if(!first) first = s;
      if(last && s !== last) turns.push({ year: y, to: s });
      last = s;
      if(d > 0 && (!up || d > up.v)) up = { at: y, v: d };
      if(d < 0 && (!down || -d > down.v)) down = { at: y, v: -d };
    });
    var n = a.length - 1, way = side(a[n] - b[n]), since = null;
    if(way !== 'tie') for(since = n; since > 0 && side(a[since - 1] - b[since - 1]) === way; since--);
    var widens = since !== null && n - since >= 1;
    for(var i = since + 1; widens && i <= n; i++) if(Math.abs(a[i] - b[i]) < Math.abs(a[i - 1] - b[i - 1]) - EVEN) widens = false;
    return { way: way, turns: turns, first: first, since: since, level: level, up: up, down: down, widens: widens,
             never: { a: !up, b: !down } };
  }

  function draw(R, charts){
    var keys = Object.keys(charts), heights = {};
    keys.forEach(function(k){ heights[k] = charts[k].h || 310; });
    return R.stage(700, heights, function(els){
      var css = getComputedStyle(document.body), v = function(n){ return n.indexOf('--') === 0 ? css.getPropertyValue(n).trim() : n; };
      var C = { grid: v('--chart-grid'), text: v('--chart-text'), ink: v('--text') }, font = { size: 12, family: css.fontFamily }, out = {};
      keys.forEach(function(key){
        var o = charts[key], sets = [], n = o.lines[0].data.length - 1;
        o.lines.forEach(function(l){
          var color = v(l.color), pts = function(a){ return a.map(function(y, x){ return { x: x, y: y }; }); };
          sets.push({ data: pts(l.data), borderColor: color, borderWidth: 3.2, borderDash: l.dash || [], pointRadius: n < 2 ? 3 : 0, pointBackgroundColor: color, tension: 0 });
          if(l.band){
            sets.push({ data: pts(l.band[1]), borderWidth: 0, pointRadius: 0, tension: 0 });
            sets.push({ data: pts(l.band[0]), borderWidth: 0, pointRadius: 0, tension: 0, fill: '-1', backgroundColor: color + '30' });
          }
        });
        var all = [0];
        sets.forEach(function(s){ s.data.forEach(function(q){ all.push(q.y); }); });
        var min = Math.min.apply(null, all), max = Math.max.apply(null, all);
        if(max - min < 1){ max = min + 1; }
        var ten = Math.pow(10, Math.floor(Math.log((max - min) / 5) / Math.LN10));
        var unit = [1, 2, 2.5, 5, 10].filter(function(q){ return q * ten * 6 >= max - min; })[0] * ten;
        var chart = new global.Chart(els[key].canvas, { type: 'line', data: { datasets: sets }, options: {
          responsive: true, maintainAspectRatio: false, animation: false, events: [], layout: { padding: { top: 8, right: 16 } }, parsing: false, normalized: true,
          plugins: { tooltip: { enabled: false }, legend: { position: 'bottom', labels: { usePointStyle: true, pointStyleWidth: 34, padding: 14, color: C.ink, font: font,
            generateLabels: function(){ return o.legend.map(function(g){ return { text: g.label, pointStyle: 'line', strokeStyle: v(g.color), lineWidth: 3, lineDash: g.dash || [], fontColor: C.ink }; }); } } } },
          scales: { x: { type: 'linear', min: 0, max: n, title: { display: true, text: o.x, color: C.text, font: font },
                         ticks: { color: C.text, font: font, maxTicksLimit: 12, precision: 0 }, grid: { color: C.grid } },
                    y: { min: Math.floor(min / unit + 1e-9) * unit, max: Math.ceil(max / unit - 1e-9) * unit, title: { display: true, text: o.y, color: C.text, font: font },
                         ticks: { stepSize: unit, color: C.text, font: font, callback: function(q){ return o.tick(q); } },
                         grid: { color: function(q){ return q.tick && q.tick.value === 0 ? C.text : C.grid; } } } }
        } });
        out[key] = R.picture(els[key].canvas);
        chart.destroy();
      });
      return out;
    });
  }
  global.RvoReport = { collected: collected, collectedAll: collectedAll, lead: lead, draw: draw };
})(window);
