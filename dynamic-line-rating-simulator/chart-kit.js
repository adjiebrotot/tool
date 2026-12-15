/* Dynamic Line Rating Simulator: the chart pieces of its own, by name (ChartKit in
   ../chart-kit.js), so an embedded chart draws its axis as the tool does.

   dlr.dayTick   a time axis counted in days since 1 January 1970 on the reader's own clock
                 (the tool adds the time zone before plotting), written as a date, with the
                 hour when the tick falls inside a day.
   dlr.hourTick  an axis of the hours of a typical day, 0 to 23, written as 00:00 to 23:00. */
(function (global) {
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dayTick(v) {
    var ms = Math.round(+v * 86400000 / 60000) * 60000, d = new Date(ms);
    var date = d.getUTCDate() + ' ' + MON[d.getUTCMonth()];
    var hh = d.getUTCHours(), mm = d.getUTCMinutes();
    if (hh || mm) return date + ' ' + (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
    return d.getUTCDate() === 1 && d.getUTCMonth() === 0 ? date + ' ' + d.getUTCFullYear() : date;
  }
  function hourTick(v) { var h = Math.round(+v); return (h < 10 ? '0' : '') + h + ':00'; }
  if (global.ChartKit) { global.ChartKit.fn('dlr.dayTick', dayTick); global.ChartKit.fn('dlr.hourTick', hourTick); }
  global.DLRKit = { dayTick: dayTick, hourTick: hourTick };
})(typeof window !== 'undefined' ? window : this);
