/* The one-hour calculator on the method pages (ieee-738/, cigre-tb-601/): the rating of one
   conductor in one hour's weather, by the page's method and, beside it, by the other, on the
   simulator's own engine (dlr-core.js). The sun is given as irradiance on the conductor, as the
   simulator's measured sun and static rating take it: qs = absorptivity × S × D.
   An optional current gives the steady-state conductor temperature it holds. */
(function () {
  'use strict';
  var DLR = window.DLR, box = document.querySelector('.lx-calc');
  if (!DLR || !box) return;
  var main = box.getAttribute('data-method') === 'cigre' ? 'cigre' : 'ieee';
  var other = main === 'ieee' ? 'cigre' : 'ieee';
  var NAME = { ieee: 'IEEE 738', cigre: 'CIGRE TB 601' };
  var PAGE = { ieee: '../ieee-738/', cigre: '../cigre-tb-601/' };
  var $ = function (id) { return document.getElementById(id); };
  var sel = $('cCond');
  sel.innerHTML = DLR.CONDUCTORS.map(function (c) { return '<option value="' + c.id + '">' + c.name + '</option>'; }).join('');
  sel.value = 'DRAKE';
  function num(id, d) { var v = parseFloat($(id).value); return isFinite(v) ? v : d; }
  function f(v, dp) { return Number(v).toLocaleString('en', { minimumFractionDigits: dp, maximumFractionDigits: dp }); }
  function draw() {
    var c = DLR.conductor(sel.value);
    var Tmax = num('cTmax', 75), alpha = Math.min(1, Math.max(0.2, num('cAlpha', 0.5)));   // 0.2 to 1, as the simulator's sliders
    var w = { Ta: num('cTa', 40), V: Math.max(0, num('cV', 0.61)), angle: Math.min(90, Math.max(0, num('cAngle', 90))),
              elev: num('cElev', 0), eps: Math.min(1, Math.max(0.2, num('cEps', 0.5))) };
    w.qs = alpha * Math.max(0, num('cS', 1000)) * c.D / 1000;
    var r = DLR.rating(main, c, w, Tmax), k = DLR[main + 'Cooling'](c, w, Tmax), o = DLR.rating(other, c, w, Tmax);
    $('oRating').textContent = Tmax <= w.Ta ? '0 A' : f(Math.round(r.I), 0) + ' A';
    var natural = k.qcn >= k.qcf;
    $('oConv').textContent = f(r.qc, 2) + ' W/m';
    $('oConvWhy').textContent = w.V > 0 ? (natural ? 'natural; forced would be ' + f(k.qcf, 2) + ' W/m' : 'forced; natural would be ' + f(k.qcn, 2) + ' W/m') : 'natural, in still air';
    $('oRad').textContent = f(r.qr, 2) + ' W/m';
    $('oSun').textContent = f(r.qs, 2) + ' W/m';
    $('oR').textContent = f(r.R * 1e6, 2) + ' µΩ/m';
    var d = r.I > 0 ? o.I / r.I - 1 : 0;
    $('oOther').innerHTML = '<a href="' + PAGE[other] + '">' + NAME[other] + '</a> on the same inputs: ' + f(Math.round(o.I), 0) + ' A' +
      (r.I > 0 ? ' (' + (d >= 0 ? '+' : '−') + f(Math.abs(d) * 100, 1) + '%)' : '') + '.';
    var I = parseFloat($('cI').value), t = $('oTemp');
    if (isFinite(I) && I >= 0) {
      var T = DLR.temperature(main, c, w, I);
      t.hidden = false;
      t.textContent = 'At ' + f(I, 0) + ' A the conductor settles at ' + f(T, 1) + ' °C' + (T > Tmax + 0.05 ? ', past its ' + f(Tmax, 0) + ' °C limit.' : '.');
    } else t.hidden = true;
  }
  box.addEventListener('input', draw);
  box.addEventListener('change', draw);
  draw();
})();
