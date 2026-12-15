/* Dynamic Line Rating Simulator: the chart pieces of its own, by name (ChartKit in
   ../chart-kit.js), so an embedded chart draws its axis as the tool does.

   dlr.dayTick   a time axis counted in days since 1 January 1970 on the reader's own clock
                 (the tool adds the time zone before plotting), written as a date, with the
                 hour when the tick falls inside a day.
   dlr.rethin    a year of hours is drawn thinned (the least and the most of each stretch, so no
                 peak is lost) and, zoomed or panned, thinned again from every hour in the window.
                 An embed carries the thinned points alone and keeps them. */
(function (global) {
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dayTick(v) {
    var ms = Math.round(+v * 86400000 / 60000) * 60000, d = new Date(ms);
    var date = d.getUTCDate() + ' ' + MON[d.getUTCMonth()];
    var hh = d.getUTCHours(), mm = d.getUTCMinutes();
    if (hh || mm) return date + ' ' + (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
    return d.getUTCDate() === 1 && d.getUTCMonth() === 0 ? date + ' ' + d.getUTCFullYear() : date;
  }
  // pts sorted by x, y may be null (a gap). Within [a, b], at most two points a bucket, in
  // time order; one point either side of the window so the line runs to its edges.
  var BUCKETS = 200;
  function thin(pts, a, b, n) {
    n = n || BUCKETS;
    var lo = 0, hi = pts.length - 1;
    if (isFinite(a)) while (lo < hi && pts[lo + 1].x < a) lo++;
    if (isFinite(b)) while (hi > lo && pts[hi - 1].x > b) hi--;
    if (hi - lo + 1 <= 2 * n + 2) return pts.slice(lo, hi + 1);
    var out = [pts[lo]], x0 = pts[lo + 1].x, w = (pts[hi - 1].x - x0) / n || 1, i = lo + 1, k;
    for (k = 0; k < n && i < hi; k++) {
      var end = x0 + (k + 1) * w, mn = null, mx = null, gap = null;
      for (; i < hi && (pts[i].x <= end || k === n - 1); i++) {
        var p = pts[i];
        if (p.y == null) { if (!gap) gap = p; continue; }
        if (!mn || p.y < mn.y) mn = p;
        if (!mx || p.y > mx.y) mx = p;
      }
      if (gap) out.push({ x: gap.x, y: null });
      if (mn && mx && mn !== mx) { if (mn.x < mx.x) out.push(mn, mx); else out.push(mx, mn); }
      else if (mn) out.push(mn);
    }
    out.push(pts[hi]);
    return out;
  }
  // The zoom plugin's onZoomComplete and onPanComplete: thin every hour in the new window.
  function rethin(ctx) {
    var chart = ctx && ctx.chart, full = chart && chart.$dlrFull;
    if (!full) return;
    var sc = chart.scales.x;
    chart.data.datasets.forEach(function (ds, i) { if (full[i]) ds.data = thin(full[i], sc.min, sc.max); });
    chart.update('none');
  }
  if (global.ChartKit) { global.ChartKit.fn('dlr.dayTick', dayTick); global.ChartKit.fn('dlr.rethin', rethin); }
  global.DLRKit = { dayTick: dayTick, thin: thin, rethin: rethin };
})(typeof window !== 'undefined' ? window : this);
