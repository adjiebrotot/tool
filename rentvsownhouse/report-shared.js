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

   RvoReport.draw(R, charts)   charts: { key: { x, y, tick(v), lines, legend, h } } → { key: picture }
     x, y     axis titles; tick(v) writes a value on the y axis
     lines    [{ color (a hex colour or a CSS variable name), dash, data: one a year from 0, band: [lo, hi] }]
     legend   [{ label, color, dash }]
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var EVEN = 0.5;
  function side(d){ return d > EVEN ? 'a' : d < -EVEN ? 'b' : 'tie'; }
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
  global.RvoReport = { lead: lead, draw: draw };
})(window);
