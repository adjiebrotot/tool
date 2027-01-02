/* Transmission Line Optimal Router: the towers on the page. The engine is tlr-towers.js and runs
   in the worker; this file holds the Towers tab, the elevation layer, the profile, the schedule
   and what the downloads and the report say of the towers. script.js calls it.

   Saved state: towersOn and one field for each of TWR.DEF's figures (FIELDS). Never rename one.
   While the box is off and nothing in the tab was changed, a file and a link leave them out, so
   they stay what they were before this tab existed (untouched, strip). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var TWR = window.TWR, D = TWR.DEF;
  var FIELDS = { clear: 'twClear', margin: 'twMargin', weight: 'twWeight', area: 'twArea', modulus: 'twModulus', expansion: 'twExpansion', strength: 'twStrength', everyday: 'twEveryday', hot: 'twHot', cold: 'twCold',
    spanMin: 'twSpanMin', spanMax: 'twSpanMax', windS: 'twWindS', wtMinS: 'twWtMinS', wtMaxS: 'twWtMaxS', windT: 'twWindT', wtMinT: 'twWtMinT', wtMaxT: 'twWtMaxT', hMin: 'twHMin', hMax: 'twHMax', hStep: 'twHStep',
    cost: 'twCost', costPct: 'twCostPct', avoidWire: 'twAvoidWire' };
  var KEYS = Object.keys(FIELDS), MONEY = { cost: 1, avoidWire: 1 }, WIRE = ['weight', 'area', 'modulus', 'expansion', 'strength'];
  var RUPIAH = 16000;           // the page's rate for amounts in Rp (script.js, QUICK)
  var A = null;                 // what script.js lends: sym, money, grp, km, esc, cssVar, changed
  function grp(n, dp) { return A.grp(n, dp); }

  /* ── The form ── */
  function val(k) { return MONEY[k] ? SharedFmt.parseFormatted($(FIELDS[k]).value) : parseFloat($(FIELDS[k]).value); }
  function put(k, v) { $(FIELDS[k]).value = MONEY[k] ? Math.round(v).toLocaleString('en') : String(v); }
  // The figures as they start; amounts times rate.
  function defaults(rate) { KEYS.forEach(function (k) { put(k, MONEY[k] ? D[k] * (rate || 1) : D[k]); }); }
  function on() { return $('towersOn').checked; }
  // The run's tower inputs, or null with the box off.
  function read() {
    if (!on()) return null;
    var o = { on: true };
    KEYS.forEach(function (k) { var v = val(k), c = TWR.CLAMP[k]; o[k] = isFinite(v) && $(FIELDS[k]).value.trim() !== '' ? Math.max(c[0], Math.min(c[1], v)) : D[k]; });
    return o;
  }
  function untouched() {
    if (on()) return false;
    var rate = val('cost') === D.cost * RUPIAH ? RUPIAH : 1;
    return KEYS.every(function (k) { return val(k) === (MONEY[k] ? D[k] * rate : D[k]); });
  }
  function strip(fields) { delete fields['c:towersOn']; KEYS.forEach(function (k) { delete fields['v:' + FIELDS[k]]; }); }
  // State saved before the towers, or without them: the box is off and the figures start again.
  function reset(currency) { $('towersOn').checked = false; defaults(currency === 'Rp' ? RUPIAH : 1); }

  // A figure out of its range is brought back to it, and a pair the wrong way round is levelled.
  var PAIRS = [['spanMin', 'spanMax'], ['wtMinS', 'wtMaxS'], ['wtMinT', 'wtMaxT'], ['hMin', 'hMax']];
  function tidy(k) {
    var v = val(k), c = TWR.CLAMP[k];
    if (!isFinite(v) || $(FIELDS[k]).value.trim() === '') { put(k, D[k] * (MONEY[k] && A.sym() === 'Rp' ? RUPIAH : 1)); v = val(k); }
    else if (v < c[0] || v > c[1]) { v = Math.max(c[0], Math.min(c[1], v)); put(k, v); }
    PAIRS.forEach(function (q) {
      if (k === q[0] && val(q[1]) < v) put(q[1], v);
      if (k === q[1] && val(q[0]) > v) put(q[0], v);
    });
  }
  function wire(api) {
    A = api;
    KEYS.forEach(function (k) {
      if (MONEY[k]) SharedFmt.attachCurrencyInput($(FIELDS[k]), { maxDecimals: 2 });
      $(FIELDS[k]).addEventListener('change', function () { tidy(k); });
    });
    $('twWire').addEventListener('change', function () { if ($('twWire').value === 'drake') WIRE.forEach(function (k) { put(k, D[k]); }); });
    var w = 0;
    if (window.ResizeObserver) new ResizeObserver(function () { var n = $('profBox').clientWidth; if (n && n !== w) { w = n; drawProfile(); } }).observe($('profBox'));
    var tick = 0;
    $('profBox').addEventListener('scroll', function () { if (!tick) tick = requestAnimationFrame(function () { tick = 0; drawWindow(); if (at < 0) $('profRead').textContent = restText(); }); });
    $('profBox').addEventListener('pointermove', function (e) { if (e.pointerType !== 'touch') point(e, false); });
    $('profBox').addEventListener('click', function (e) { point(e, true); });
    $('profBox').addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') mark(-1); });
    $('profBox').addEventListener('keydown', function (e) {
      if (!T || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault(); mark(Math.max(0, Math.min(T.list.length - 1, at + (e.key === 'ArrowRight' ? 1 : -1))), true);
    });
    $('schedWrap').addEventListener('mouseover', function (e) { var r = e.target.closest('tr[data-t]'); if (r) mark(+r.getAttribute('data-t')); });
    $('schedWrap').addEventListener('mouseleave', function () { mark(-1); });
    $('schedWrap').addEventListener('click', function (e) { var r = e.target.closest('tr[data-t]'); if (r) mark(+r.getAttribute('data-t'), true); });
    $('towerCsvBtn').addEventListener('click', function () { if (T) A.save('transmission-line-towers-' + A.stamp() + '.csv', csv(), 'text/csv'); });
  }
  // What follows the inputs without a run. p: the page's params().
  function sync(p) {
    $('towerFields').hidden = !on();
    $('twWire').value = WIRE.every(function (k) { return val(k) === D[k]; }) ? 'drake' : 'own';
    if (!on()) return;
    var o = TWR.options(p.towers), f = TWR.flatTower(o), s = A.sym(), note, bad = false;
    if (f.none) { bad = true; note = 'No tower height clears ' + num(o.need) + ' m at a span these limits allow. Raise the tallest height or shorten the shortest span.'; }
    else {
      note = 'On flat open land: ' + num(f.h) + ' m towers every ' + grp(f.span) + ' m, ' + s + grp(f.perM, f.perM < 100 ? 2 : 0) + ' of the ' + s + grp(p.buildCost, p.buildCost < 100 ? 2 : 0) + ' a metre costs.';
      if (f.perM > p.buildCost) { bad = true; note = 'These towers cost ' + s + grp(f.perM) + ' a metre, more than the whole Construction cost of ' + s + grp(p.buildCost) + '.'; }
    }
    $('twNote').textContent = note; $('twNote').classList.toggle('neg', bad);
  }
  function num(v) { return String(Math.round(v * 100) / 100); }
  // A minus sign for the screen and the report; the downloads keep the hyphen a program reads.
  function minus(s) { return String(s).replace(/(^|\s)-(?=\d)/g, '$1−'); }

  /* ── The result ── */
  var T = null, out = null, at = -1, onMark = null;
  var KIND = { straight: 'Straight', tension: 'Tension', angle: 'Angle', end: 'End' };
  function count(t) { var c = { straight: 0, tension: 0, angle: 0, end: 0 }; t.list.forEach(function (q) { c[q.kind]++; }); return c; }
  function weight(q) { return [Math.min(q.cold, q.hot), Math.max(q.cold, q.hot)]; }
  // One broken limit in words: which tower or span, its figure and the limit.
  function breakText(b, t) {
    var o = t.options, m = function (v) { return grp(v) + ' m'; };
    if (b.span != null) {
      var q = t.spans[b.span], who = 'Span ' + (b.span + 1) + ' to ' + (b.span + 2);
      if (b.kind === 'clearance' && q.clear < 0) return who + ' runs ' + (-q.clear).toFixed(1) + ' m into the ground, where ' + num(o.need) + ' m of clearance is needed.';
      if (b.kind === 'clearance') return who + ' clears the ground by ' + q.clear.toFixed(1) + ' m, under ' + num(o.need) + ' m.';
      return who + ' is ' + m(q.L) + ', ' + (b.kind === 'short' ? 'under the shortest, ' + m(o.spanMin) : 'over the longest, ' + m(o.spanMax)) + '.';
    }
    var w = t.list[b.tower], S = w.kind === 'straight', n = 'Tower ' + (b.tower + 1), wt = weight(w);
    if (b.kind === 'wind') return n + ' has a wind span of ' + m(w.wind) + ', over ' + m(S ? o.windS : o.windT) + '.';
    if (b.kind === 'uplift') return n + ' has a weight span of ' + m(wt[0]) + ', under ' + m(S ? o.wtMinS : o.wtMinT) + '.';
    if (b.kind === 'heavy') return n + ' has a weight span of ' + m(wt[1]) + ', over ' + m(S ? o.wtMaxS : o.wtMaxT) + '.';
    return n + ' stands where no tower may.';
  }
  function breaksOf(t, k) { return t.breaks.filter(function (b) { return b.tower === k || b.span === k; }); }
  // The figures the cards, the verdict and the report share.
  function facts(t) {
    var L = t.spans.map(function (s) { return s.L; }), sum = L.reduce(function (a, b) { return a + b; }, 0), long = 0, low = 0, tall = 0;
    L.forEach(function (v, i) { if (v > L[long]) long = i; });
    t.spans.forEach(function (s, i) { if (s.clear < t.spans[low].clear) low = i; });
    t.list.forEach(function (q, i) { if (q.h > t.list[tall].h) tall = i; });
    var c = t.cost, total = c.towers + c.wires + c.easement + c.over;
    return { n: t.list.length, kinds: count(t), mean: sum / L.length, long: long, low: low, tall: tall, total: total, share: total ? c.towers / total : 0, near: t.list.filter(function (q) { return q.near != null; }).length };
  }
  function kindsText(c) {
    return ['straight', 'tension', 'angle', 'end'].filter(function (k) { return c[k]; }).map(function (k) { return c[k] + ' ' + k; }).join(', ');
  }
  function ok(o) { return !!(o && o.found && o.towers && o.towers.status === 'ok'); }
  function show(o) {
    out = o; T = ok(o) ? o.towers : null; at = -1; view = null;
    ['towerMetrics', 'profileCard', 'scheduleCard'].forEach(function (id) { $(id).hidden = !T; });
    if (!T) { $('profBox').innerHTML = ''; $('schedWrap').innerHTML = ''; return; }
    var f = facts(T), kpi = function (id, v, sub, neg) { $(id).textContent = v; $(id).classList.toggle('neg', !!neg); $(id + 'Sub').textContent = sub; };
    kpi('mTow', grp(f.n), kindsText(f.kinds));
    kpi('mSpan', grp(f.mean) + ' m', 'The longest ' + grp(T.spans[f.long].L) + ' m, from tower ' + (f.long + 1));
    kpi('mTall', num(T.list[f.tall].h) + ' m', 'Tower ' + (f.tall + 1) + ', at ' + A.km(T.list[f.tall].x));
    kpi('mClear', minus(T.spans[f.low].clear.toFixed(1)) + ' m', num(T.options.need) + ' m needed, from tower ' + (f.low + 1) + ' to ' + (f.low + 2), T.spans[f.low].clear < T.options.need - 0.01);
    kpi('mTowCost', A.money(T.cost.towers), Math.round(f.share * 100) + '% of the line; the rest is ' + A.money(f.total - T.cost.towers));
    drawProfile(); drawSchedule();
  }

  /* ── The profile ──
     Drawn to one scale for the ground, the towers and the wires (the heights exaggerated over the
     distances together). A level parabola is one quadratic curve, so each span is one Q. */
  var view = null;
  function niceStep(v) { var p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f > 5 ? 10 : f > 2 ? 5 : f > 1 ? 2 : 1) * p; }
  // The lowest and the highest ground between two chainages.
  function groundSpan(t, x0, x1) {
    var G = t.ground, lo = Infinity, hi = -Infinity;
    for (var i = 0; i < G.x.length; i++) if (G.x[i] >= x0 - 1 && G.x[i] <= x1 + 1) { lo = Math.min(lo, G.z[i]); hi = Math.max(hi, G.z[i]); }
    return [lo, hi];
  }
  function tallest(t) { return t.list.reduce(function (h, q) { return Math.max(h, q.h); }, t.options.need); }
  // t: the towers; o: { w, h (the plot, px), from, to (chainage), lo, hi (the levels at the bottom and
  // the top), colour(name), scroll (a window that slides: its labels keep still), every (number each
  // n-th tower) }. Returns the axis and the plot as SVG text, with the scales used.
  function profileParts(t, o) {
    var G = t.ground, L = G.x[G.x.length - 1], x0 = o.from || 0, x1 = o.to || L, need = t.options.need, i, lo = o.lo, hi = o.hi;
    var top = 10, bot = o.h - 24, X = function (x) { return (x - x0) / (x1 - x0) * o.w; }, Y = function (z) { return top + (hi - z) / (hi - lo) * (bot - top); }, r = function (v) { return Math.round(v * 10) / 10; }, C = o.colour;
    // Never more ground points than the plot has pixels to show: of each pixel the highest stays.
    var pts = [], px = -1;
    for (i = 0; i < G.x.length; i++) {
      if (G.x[i] < x0 - 40 || G.x[i] > x1 + 40) continue;
      var q = Math.round(X(G.x[i])), last = pts[pts.length - 1];
      if (q === px && last && i < G.x.length - 1) { if (G.z[i] > last[1]) { last[0] = G.x[i]; last[1] = G.z[i]; } } else { pts.push([G.x[i], G.z[i]]); px = q; }
    }
    var line = pts.map(function (p, k) { return (k ? 'L' : 'M') + r(X(p[0])) + ' ' + r(Y(p[1])); }).join('');
    var clear = pts.map(function (p, k) { return (k ? 'L' : 'M') + r(X(p[0])) + ' ' + r(Y(p[1] + need)); }).join('');
    var s = '', axis = '', dz = niceStep((hi - lo) / 4), z;
    for (z = Math.ceil(lo / dz) * dz; z <= hi; z += dz) {
      s += '<line x1="0" x2="' + r(o.w) + '" y1="' + r(Y(z)) + '" y2="' + r(Y(z)) + '" stroke="' + C('grid') + '" stroke-width="1"/>';
      if (Y(z) < bot - 6) axis += '<text x="' + (AXIS - 6) + '" y="' + r(Y(z) + 4) + '" text-anchor="end" font-size="11" fill="' + C('muted') + '">' + grp(Math.round(z)) + (z + dz > hi ? ' m' : '') + '</text>';
    }
    var dx = niceStep((x1 - x0) / Math.max(2, o.w / 90));
    for (var x = Math.ceil(x0 / dx) * dx; x <= x1 + 1e-6; x += dx) {
      var tx = r(X(x)), end = tx > o.w - 22, word = String(Math.round(x / 10) / 100) + (x + dx > x1 ? ' km' : '');
      s += '<line x1="' + tx + '" x2="' + tx + '" y1="' + bot + '" y2="' + (bot + 4) + '" stroke="' + C('muted') + '"/>' +
        '<text x="' + tx + '" y="' + (bot + 17) + '" text-anchor="' + (tx < 14 && (!o.scroll || x < 1) ? 'start' : end && (!o.scroll || x1 > L - 1) ? 'end' : 'middle') + '" font-size="11" fill="' + C('muted') + '">' + word + '</text>';
    }
    s += '<path d="' + line + 'L' + r(X(pts[pts.length - 1][0])) + ' ' + bot + 'L' + r(X(pts[0][0])) + ' ' + bot + 'Z" fill="' + C('ground') + '" fill-opacity="0.38"/>' +
      '<path d="' + line + '" fill="none" stroke="' + C('ground') + '" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<path d="' + clear + '" fill="none" stroke="' + C('need') + '" stroke-width="1.1" stroke-dasharray="4 3"/>';
    var fine = '', broken = '', bad = {};
    t.breaks.forEach(function (b) { if (b.span != null) bad[b.span] = 1; });
    t.spans.forEach(function (p, k) {
      var a = t.list[k], b = t.list[k + 1];
      if (b.x < x0 || a.x > x1) return;
      var za = a.z + a.h, zb = b.z + b.h, d = 'M' + r(X(a.x)) + ' ' + r(Y(za)) + 'Q' + r(X((a.x + b.x) / 2)) + ' ' + r(Y((za + zb) / 2 - p.L * p.L / (4 * p.k))) + ' ' + r(X(b.x)) + ' ' + r(Y(zb));
      if (bad[k]) broken += d; else fine += d;
    });
    if (fine) s += '<path d="' + fine + '" fill="none" stroke="' + C('wire') + '" stroke-width="1.3"/>';
    if (broken) s += '<path d="' + broken + '" fill="none" stroke="' + C('bad') + '" stroke-width="1.8"/>';
    var post = { straight: '', tension: '', angle: '', end: '' }, dense = o.w * L / Math.max(1, t.spans.length) / (x1 - x0) < 7;
    t.list.forEach(function (p) { if (p.x >= x0 - 1 && p.x <= x1 + 1) post[p.kind] += 'M' + r(X(p.x)) + ' ' + r(Y(p.z)) + 'V' + r(Y(p.z + p.h)); });
    Object.keys(post).forEach(function (k) { if (post[k]) s += '<path d="' + post[k] + '" stroke="' + C(k) + '" stroke-width="' + (k === 'straight' ? (dense ? 1 : 1.8) : dense ? 1.6 : 2.6) + '" fill="none"/>'; });
    if (o.every) t.list.forEach(function (p, k) {
      if ((k === 0 || (k + 1) % o.every === 0) && p.x >= x0 && p.x < x1 - (x1 < L - 1 ? 1 : -1)) s += '<text x="' + r(Math.max(4, Math.min(o.w - 8, X(p.x)))) + '" y="' + r(Y(p.z + p.h) - 5) + '" text-anchor="middle" font-size="9.5" fill="' + C('muted') + '">' + (k + 1) + '</text>';
    });
    return { axis: axis, plot: s, X: X, Y: Y, times: (bot - top) / (hi - lo) / (o.w / (x1 - x0)) };
  }
  function colour(name) {
    return A.cssVar({ grid: '--border', muted: '--muted', ground: '--tl-ground', need: '--negative', bad: '--negative-em', wire: '--text', straight: '--tl-route', tension: '--tl-tension', angle: '--tl-angle', end: '--tl-angle' }[name]);
  }
  /* The box is as wide as the line's spans need and scrolls over them; the drawing is a window that
     stays in view and is drawn for the stretch under it, so a line of a thousand towers draws no
     more than a screenful. One scale holds along the whole line, the largest at which its steepest
     screenful fits, and the window rises and falls with the ground. */
  var AXIS = 52, SPAN_W = 96;
  function drawProfile() {
    var box = $('profBox');
    if (!T || !box.clientWidth) return;
    var room = box.clientWidth - AXIS, h = window.innerWidth < 640 ? 230 : 280, L = T.ground.x[T.ground.x.length - 1];
    var w = Math.max(room, Math.round(T.spans.length * SPAN_W)), was = view ? view.from / view.L : 0, wide = room / w * L, most = 0;
    for (var x = 0; ; x += wide / 8) {
      var g = groundSpan(T, Math.min(x, L - wide), Math.min(x, L - wide) + wide); most = Math.max(most, g[1] - g[0]);
      if (x >= L - wide) break;
    }
    view = { w: w, h: h, room: room, L: L, tall: (most + tallest(T)) * 1.12 };
    box.innerHTML = '<div class="prof-in" style="width:' + (w + AXIS) + 'px;height:' + h + 'px"><div class="prof-win" style="width:' + (room + AXIS) + 'px"><svg width="' + AXIS + '" height="' + h + '" aria-hidden="true"></svg>' +
      '<svg class="prof-plot" width="' + room + '" height="' + h + '" viewBox="0 0 ' + room + ' ' + h + '" tabindex="0" role="img" aria-label="Elevation profile: the ground, ' + T.list.length + ' towers and the conductor at its hottest"></svg></div></div>';
    box.scrollLeft = was * w;
    var key = function (cls, name) { return '<span class="lg-key"><span class="' + cls + '"></span>' + name + '</span>'; }, c = count(T);
    $('profKey').innerHTML = key('pk-ground', 'Ground') + key('pk-need', 'Clearance needed, ' + num(T.options.need) + ' m') + key('pk-wire', 'Conductor at ' + num(T.options.hot) + ' °C') + (T.breaks.some(function (b) { return b.span != null; }) ? key('pk-bad', 'Span breaking a limit') : '') +
      ['straight', 'tension', 'angle'].filter(function (k) { return c[k]; }).map(function (k) { return key('pk-' + k, KIND[k] + ' tower'); }).join('');
    drawWindow();
    mark(at);
  }
  function drawWindow() {
    if (!T || !view) return;
    var v = view, svg = $('profBox').querySelectorAll('.prof-win svg'), s = v.w > v.room ? Math.max(0, Math.min(v.w - v.room, $('profBox').scrollLeft)) : 0;
    v.from = s / v.w * v.L; v.to = (s + v.room) / v.w * v.L;
    var g = groundSpan(T, v.from, v.to), mid = (g[0] + g[1] + tallest(T)) / 2;
    v.p = profileParts(T, { w: v.room, h: v.h, from: v.from, to: v.to, lo: mid - v.tall / 2, hi: mid + v.tall / 2, colour: colour, scroll: true });
    svg[0].innerHTML = v.p.axis;
    svg[1].innerHTML = v.p.plot + '<g id="profAt"></g>';
    drawAt();
  }
  function drawAt() {
    var g = $('profAt'), q = at >= 0 && T ? T.list[at] : null, r = function (n) { return Math.round(n * 10) / 10; };
    if (!g) return;
    if (!q || q.x < view.from - 1 || q.x > view.to + 1) { g.innerHTML = ''; return; }
    var x = r(view.p.X(q.x)), c = A.cssVar('--accent2');
    g.innerHTML = '<line x1="' + x + '" x2="' + x + '" y1="' + r(view.p.Y(q.z)) + '" y2="' + r(view.p.Y(q.z + q.h)) + '" stroke="' + c + '" stroke-width="4"/><circle cx="' + x + '" cy="' + r(view.p.Y(q.z + q.h)) + '" r="5" fill="' + c + '" stroke="' + A.cssVar('--panel') + '" stroke-width="1.5"/>';
  }
  function restText() { return view && view.p ? 'Heights are drawn ' + (view.p.times >= 10 ? Math.round(view.p.times) : view.p.times.toFixed(1)) + ' times the distances.' : ''; }
  function towerText(k) {
    var q = T.list[k], s = T.spans[k], b = breaksOf(T, k);
    return 'Tower ' + (k + 1) + ', ' + KIND[q.kind].toLowerCase() + ': ' + num(q.h) + ' m at ' + A.km(q.x) + (s ? ', next ' + grp(s.L) + ' m on, clearing ' + minus(s.clear.toFixed(1)) + ' m' : '') + (b.length ? '. ' + b.map(function (x) { return breakText(x, T); }).join(' ') : '');
  }
  function point(e, tap) {
    if (!T || !view) return;
    var svg = $('profBox').querySelector('.prof-plot'), x = e.clientX - svg.getBoundingClientRect().left, best = -1, d = Infinity;
    if (x < -4) return;
    T.list.forEach(function (q, k) { var v = Math.abs(view.p.X(q.x) - x); if (v < d) { d = v; best = k; } });
    mark(best, tap);
  }
  // Tower k picked out in the profile, in the schedule and on the map; -1 for none. go: bring it into view.
  function mark(k, go) {
    at = T && k >= 0 ? k : -1;
    var q = at >= 0 ? T.list[at] : null;
    if (q && go && view && (q.x < view.from || q.x > view.to)) { $('profBox').scrollLeft = q.x / view.L * view.w - view.room / 2; drawWindow(); }
    $('profRead').textContent = q ? towerText(at) : restText();
    $('profRead').classList.toggle('neg', !!q && breaksOf(T, at).length > 0);
    if (view) drawAt();
    $('schedWrap').querySelectorAll('tr.is-at').forEach(function (r) { r.classList.remove('is-at'); });
    if (q) { var row = $('schedWrap').querySelector('tr[data-t="' + at + '"]'); if (row) row.classList.add('is-at'); }
    if (onMark) onMark(at, !!go);
  }

  /* ── The schedule ── */
  var HEAD = [['No.', ''], ['Type', ''], ['Latitude', '°'], ['Longitude', '°'], ['Chainage', 'km'], ['Ground', 'm'], ['Height', 'm'], ['Span back', 'm'], ['Span ahead', 'm'], ['Wind span', 'm'], ['Weight span, least', 'm'], ['Weight span, most', 'm'], ['Clearance ahead', 'm'], ['Existing line', 'm'], ['Broken limit', '']];
  function rows(t) {
    return t.list.map(function (q, k) {
      var w = weight(q), b = t.spans[k - 1], a = t.spans[k];
      return [String(k + 1), KIND[q.kind], q.lat.toFixed(6), q.lon.toFixed(6), (q.x / 1000).toFixed(3), q.z.toFixed(1), num(q.h), b ? b.L.toFixed(0) : '', a ? a.L.toFixed(0) : '', q.wind.toFixed(0), w[0].toFixed(0), w[1].toFixed(0), a ? a.clear.toFixed(1) : '', q.near == null ? '' : q.near.toFixed(0),
              breaksOf(t, k).map(function (x) { return breakText(x, t); }).join(' ')];
    });
  }
  function drawSchedule() {
    var o = T.options, f = facts(T);
    $('schedUnits').textContent = 'Height is to the lowest conductor. Weight spans are for ' + num(o.cold) + ' to ' + num(o.hot) + ' °C.' +
      (f.near ? ' ' + f.near + ' tower' + (f.near === 1 ? '' : 's') + ' within ' + num(T.half) + ' m of a mapped line, half the easement.' : '');
    var html = '';
    if (T.breaks.length) html += '<div class="tw-breaks" role="alert"><strong>' + T.breaks.length + ' limit' + (T.breaks.length === 1 ? ' is' : 's are') + ' broken on the best line found:</strong><ul>' + T.breaks.map(function (b) { return '<li>' + A.esc(minus(breakText(b, T))) + '</li>'; }).join('') + '</ul></div>';
    html += '<div class="table-wrap sched-wrap"><table class="data-table land-table sched-table"><thead><tr>' + HEAD.map(function (h) { return '<th>' + A.esc(h[0]) + (h[1] ? ' <span class="th-unit">' + h[1] + '</span>' : '') + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows(T).forEach(function (r, k) {
      html += '<tr data-t="' + k + '"' + (r[14] ? ' class="is-broken"' : '') + '>' + r.map(function (v, i) { return i === 1 ? '<td class="name"><span class="tw-dot ' + T.list[k].kind + '"></span>' + v + '</td>' : i === 14 ? '<td class="tw-why">' + A.esc(minus(v)) + '</td>' : '<td class="num' + (i === 13 && v ? ' tw-near' : '') + '">' + minus(v) + '</td>'; }).join('') + '</tr>';
    });
    $('schedWrap').innerHTML = html + '</tbody></table></div>';
  }
  function csv() {
    var q = function (v) { return /[",]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return [HEAD.map(function (h) { return q(h[0] + (h[1] ? ' (' + (h[1] === '°' ? 'deg' : h[1]) + ')' : '')); }).join(',')].concat(rows(T).map(function (r) { return r.map(q).join(','); })).join('\n');
  }
  // The towers for the GeoJSON and the KML.
  function features() {
    if (!T) return [];
    return T.list.map(function (q, k) {
      var s = T.spans[k], w = weight(q), pr = { role: 'tower', number: k + 1, type: q.kind, chainage_m: q.x, ground_m: q.z, height_m: q.h, wind_span_m: q.wind, weight_span_least_m: w[0], weight_span_most_m: w[1] }, b = breaksOf(T, k);
      if (s) { pr.span_ahead_m = s.L; pr.clearance_ahead_m = s.clear; }
      if (q.near != null) pr.existing_line_m = q.near;
      if (b.length) pr.broken_limits = b.map(function (x) { return breakText(x, T); });
      return { type: 'Feature', properties: pr, geometry: { type: 'Point', coordinates: [q.lon, q.lat, q.z] } };
    });
  }
  function kml() {
    if (!T) return '';
    return '<Folder><name>Towers</name>' + T.list.map(function (q, k) {
      return '<Placemark><name>' + (k + 1) + '</name><description>' + A.esc(towerText(k)) + '</description><Point><coordinates>' + q.lon + ',' + q.lat + ',' + q.z + '</coordinates></Point></Placemark>';
    }).join('') + '</Folder>';
  }

  /* ── The ground's colours ── */
  var STEPS = 6;
  function ramp() { var c = []; for (var i = 0; i < STEPS; i++) c.push(A.rgbOf(A.cssVar('--tl-e' + i))); return c; }
  // The elevation picture's pixels: clear outside the corridor.
  function paint(pic) {
    var C = ramp(), px = new Uint8ClampedArray(pic.w * pic.h * 4), span = Math.max(1, pic.max - pic.min);
    for (var i = 0; i < pic.z.length; i++) {
      var z = pic.z[i]; if (z !== z) continue;
      var u = Math.max(0, Math.min(STEPS - 1, (z - pic.min) / span * (STEPS - 1))), k = Math.min(STEPS - 2, Math.floor(u)), f = u - k, a = C[k], b = C[k + 1], o = i * 4;
      px[o] = a[0] + f * (b[0] - a[0]); px[o + 1] = a[1] + f * (b[1] - a[1]); px[o + 2] = a[2] + f * (b[2] - a[2]); px[o + 3] = 255;
    }
    return px;
  }
  // The picture small enough to keep with the last result: at most 320 pixels a side, a height a byte (0: outside the corridor).
  function pack(pic) {
    var s = Math.max(1, pic.w / 320, pic.h / 320), w = Math.max(1, Math.round(pic.w / s)), h = Math.max(1, Math.round(pic.h / s)), span = Math.max(1e-6, pic.max - pic.min), t = '';
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var z = pic.z[Math.min(pic.h - 1, Math.floor((y + 0.5) * pic.h / h)) * pic.w + Math.min(pic.w - 1, Math.floor((x + 0.5) * pic.w / w))];
      t += String.fromCharCode(z === z ? 1 + Math.round((z - pic.min) / span * 254) : 0);
    }
    return { w: w, h: h, z: btoa(t), bounds: pic.bounds, min: pic.min, max: pic.max };
  }
  function unpack(o) {
    try {
      var t = atob(o.z), z = new Float32Array(o.w * o.h);
      if (t.length !== z.length) return null;
      for (var i = 0; i < z.length; i++) { var c = t.charCodeAt(i); z[i] = c ? o.min + (c - 1) / 254 * (o.max - o.min) : NaN; }
      return { w: o.w, h: o.h, z: z, bounds: o.bounds, min: o.min, max: o.max };
    } catch (e) { return null; }
  }
  // The same colours in bands, for the drawing (script.js, routeDrawing) and the report.
  var BANDS = 12;
  function bandOf(pic, z) { return Math.max(0, Math.min(BANDS - 1, Math.floor((z - pic.min) / Math.max(1e-6, pic.max - pic.min) * BANDS))); }
  function bandColour(b) {
    var C = ramp(), u = (b + 0.5) / BANDS * (STEPS - 1), k = Math.min(STEPS - 2, Math.floor(u)), f = u - k;
    return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(C[k][i] + f * (C[k + 1][i] - C[k][i])).toString(16)).slice(-2); }).join('');
  }
  function groundKey(pic) {
    var stops = []; for (var i = 0; i < STEPS; i++) stops.push('var(--tl-e' + i + ')');
    var mid = [0, 0.5, 1].map(function (f) { return '<span>' + minus(grp(Math.round(pic.min + f * (pic.max - pic.min)))) + ' m</span>'; }).join('');
    return '<span class="elev-key"><span class="elev-bar" style="background:linear-gradient(90deg,' + stops.join(',') + ')"></span><span class="elev-ticks">' + mid + '</span></span>';
  }

  window.TLRTowers = {
    FIELDS: FIELDS, RUPIAH: RUPIAH, KIND: KIND, HEAD: HEAD,
    wire: wire, defaults: defaults, read: read, untouched: untouched, strip: strip, reset: reset, sync: sync,
    ok: ok, show: show, facts: facts, kindsText: kindsText, breakText: breakText, minus: minus, rows: rows, count: count, features: features, kml: kml, towerText: towerText,
    profileParts: profileParts, groundSpan: groundSpan, tallest: tallest, AXIS: AXIS, redraw: drawProfile, mark: mark, onMark: function (f) { onMark = f; },
    paint: paint, pack: pack, unpack: unpack, groundKey: groundKey, BANDS: BANDS, bandOf: bandOf, bandColour: bandColour, get at() { return at; }
  };
})();
