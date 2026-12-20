/* Dynamic Line Rating Simulator: the engine.

   The thermal rating of a bare overhead conductor by IEEE Std 738 and CIGRE TB 601, written
   again in JavaScript after pypacity (github.com/gteasoft/pypacity, GPL-3.0, Group of Advanced
   Electro-Technologies, Universidad de Cantabria). The heat balance of each method follows
   pypacity's ieee738.py and cigre601.py term by term:

     I²·R(Tc) + qs = qc + qr          steady state: the current that holds the conductor at Tc
     m·c·dTc/dt = I²·R(Tc) + qs − qc − qr   transient: the temperature a current drives it to

   What differs from pypacity, and why:
   - The conductor temperature at a given current is found by bisection on the heat balance,
     to a thousandth of a degree, in place of pypacity's Mueller iteration (IEEE) and 0.5 °C
     steps (CIGRE). Both find the same root; this one cannot exit the page.
   - Still air (no wind) keeps natural convection in both methods; pypacity's IEEE routine
     leaves the rating unset at zero wind.
   - A heat balance the sun alone overturns (qs above qc + qr at the limit) rates the line at
     0 A, where pypacity's CIGRE routine takes the absolute value.
   - The sun's position comes from the hour in UTC and the longitude (solar time with the
     equation of time), so it is right anywhere, not only in Spain's time zone.
   - Measured irradiance enters both methods as TB 601 takes it: qs = α · S · D.
   - The transient heat capacity is the conductor's own (aluminium and steel parts from the
     conductor table), with TB 601's temperature coefficients for CIGRE.

   Works in the browser (window.DLR) and in Node (module.exports) for the audit. */
(function (global) {
  'use strict';

  var D2R = Math.PI / 180, R2D = 180 / Math.PI;

  /* ── Conductors ──
     The first seven are pypacity's cable_db.csv as published: D outside diameter, D1 the
     steel core, d the outer wire (mm); RLO and RHI the AC resistance in Ω/km at TLO and THI
     (°C); HNH the aluminium layers; HEATOUT and HEATCORE the heat capacity of the aluminium
     and the steel in J/(m·°C). Absorptivity and emissivity are set on the page. */
  var CONDUCTORS = [
    { id: 'DRAKE',  name: 'Drake (ACSR 795 kcmil 26/7)', D: 28.12, D1: 10.40, d: 4.44, TLO: 25, THI: 75, RLO: 0.07284, RHI: 0.08689, HNH: 3, HEATOUT: 1139.5, HEATCORE: 351.7 },
    { id: 'LA-180', name: 'LA-180 (ACSR 147-AL1/34-ST1A)', D: 17.50, D1: 7.50, d: 2.50, TLO: 5, THI: 85, RLO: 0.21993, RHI: 0.25197, HNH: 2, HEATOUT: 379.81, HEATCORE: 128.16 },
    { id: 'LA-280', name: 'LA-280 Hawk (ACSR 242-AL1/39-ST1A)', D: 21.80, D1: 8.04, d: 3.44, TLO: 5, THI: 85, RLO: 0.13384, RHI: 0.15707, HNH: 2, HEATOUT: 623.22, HEATCORE: 147.22 },
    { id: 'HERON',  name: 'Heron (ACSR)', D: 22.96, D1: 8.61, d: 3.60, TLO: 5, THI: 85, RLO: 0.11220, RHI: 0.15070, HNH: 3, HEATOUT: 623.0, HEATCORE: 147.0 },
    { id: 'LA-455', name: 'LA-455 Condor (ACSR 402-AL1/52-ST1A)', D: 27.72, D1: 9.24, d: 4.00, TLO: 5, THI: 85, RLO: 0.06750, RHI: 0.09060, HNH: 3, HEATOUT: 971.4, HEATCORE: 220.0 },
    { id: 'LA-125', name: 'LA-125 (ACSR)', D: 14.30, D1: 4.77, d: 4.77, TLO: 25, THI: 75, RLO: 0.26968, RHI: 0.37966, HNH: 2, HEATOUT: 379.81, HEATCORE: 128.16 },
    { id: 'LA-110', name: 'LA-110 (ACSR 94-AL1/22-ST1A)', D: 14.00, D1: 6.00, d: 2.00, TLO: 20, THI: 70, RLO: 0.30660, RHI: 0.37100, HNH: 2, HEATOUT: 379.81, HEATCORE: 128.16 }
  ];
  function conductor(id) {
    for (var i = 0; i < CONDUCTORS.length; i++) if (CONDUCTORS[i].id === id) return CONDUCTORS[i];
    return null;
  }

  // Resistance in Ω/m at Tc, straight through the two table points (both methods).
  function resistance(c, Tc) {
    return (c.RLO + (Tc - c.TLO) * (c.RHI - c.RLO) / (c.THI - c.TLO)) / 1000;
  }

  // The angle between the wind and the line's axis, 0 to 90°, from two compass bearings.
  function attackAngle(windDeg, lineDeg) {
    var a = Math.abs(windDeg - lineDeg) % 360;
    if (a >= 180) a -= 180;
    return Math.min(a, 180 - a);
  }

  /* ── The sun ──
     Solar hour from a time in UTC and the longitude (east positive): UTC + lon/15 + the
     equation of time (Spencer, as pypacity's solar.py writes it). */
  function dayOfYear(ms) {
    var d = new Date(ms), y = d.getUTCFullYear();
    return Math.floor((Date.UTC(y, d.getUTCMonth(), d.getUTCDate()) - Date.UTC(y, 0, 1)) / 86400000) + 1;
  }
  function eqOfTime(N) {
    var B = (N - 1) * 2 * Math.PI / 365;
    return 229.2 * (0.000075 + 0.001868 * Math.cos(B) - 0.032077 * Math.sin(B) - 0.014615 * Math.cos(2 * B) - 0.04089 * Math.sin(2 * B));
  }
  function solarHour(ms, lon) {
    var d = new Date(ms), N = dayOfYear(ms);
    var h = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600 + lon / 15 + eqOfTime(N) / 60;
    return ((h % 24) + 24) % 24;
  }

  /* IEEE 738 solar heat gain (W/m) from the sun's position and the clear or industrial
     atmosphere's polynomial, as pypacity's _solar. */
  function ieeeSolar(o) {
    var lat = o.lat * D2R;
    var decl = 23.4583 * Math.sin((284 + o.N) / 365 * 2 * Math.PI) * D2R;
    var omegaDeg = (o.sunTime - 12) * 15, omega = omegaDeg * D2R;
    var Hc = Math.asin(Math.cos(lat) * Math.cos(decl) * Math.cos(omega) + Math.sin(lat) * Math.sin(decl));
    var H = Hc * R2D, Q3;
    if (o.industrial) Q3 = 53.1821 + 14.211 * H + 0.66138 * H * H - 0.031658 * Math.pow(H, 3) + 5.4654e-4 * Math.pow(H, 4) - 4.3446e-6 * Math.pow(H, 5) + 1.3236e-8 * Math.pow(H, 6);
    else Q3 = -42.2391 + 63.8044 * H - 1.922 * H * H + 0.034692 * Math.pow(H, 3) - 3.6112e-4 * Math.pow(H, 4) + 1.9432e-6 * Math.pow(H, 5) - 4.0761e-9 * Math.pow(H, 6);
    if (H <= 0) return { qs: 0, Hc: H, Zc: 0, Q3: 0 };
    var chi = Math.sin(omega) / (Math.sin(lat) * Math.cos(omega) - Math.cos(lat) * Math.tan(decl));
    var C = (omegaDeg < 0 && chi >= 0) ? 0 : (omegaDeg >= 0 && chi < 0) ? 360 : 180;
    var Zc = C + Math.atan(chi) * R2D;
    var E1 = Math.cos(Hc) * Math.cos((Zc - o.lineDeg) * D2R);
    var sinTheta = Math.sqrt(Math.max(0, 1 - E1 * E1));
    var K = 1 + 1.148e-4 * o.elev - 1.108e-8 * o.elev * o.elev;
    var qs = o.alpha * Q3 * sinTheta * o.D / 1000 * K;
    return { qs: qs > 0 ? qs : 0, Hc: H, Zc: Zc, Q3: Q3 };
  }

  /* CIGRE TB 601 solar heat gain (W/m) from the sun's position, a clearness ratio Ns and
     the ground's albedo, as pypacity's solarx with SOLAR = 1. */
  function cigreSolar(o) {
    var Z = 15 * (12 - o.sunTime);
    var ds = 23.3 * Math.sin(2 * Math.PI * (284 + o.N) / 365);
    var sin = function (a) { return Math.sin(a * D2R); }, cos = function (a) { return Math.cos(a * D2R); };
    var Hs = Math.asin(sin(o.lat) * sin(ds) + cos(o.lat) * cos(ds) * cos(Z)) * R2D;
    if (Hs < 0) return { qs: 0, Hs: Hs, IT: 0 };
    /* The sun's compass azimuth from its east and north parts. TB 601 prints an asin here,
       which cannot tell a sun north of the east-west line from one south of it. */
    var gs = Math.atan2(cos(ds) * sin(Z), sin(ds) * cos(o.lat) - cos(ds) * sin(o.lat) * cos(Z)) * R2D;
    var IB0 = o.Ns * 1280 * sin(Hs) / (sin(Hs) + 0.314);
    var IBy = IB0 > 0 ? IB0 * (1 + 1.4e-4 * o.elev * (1367 / IB0 - 1)) : 0;
    var Id = (430.5 - 0.3288 * IBy) * sin(Hs);
    var eta = Math.acos(Math.max(-1, Math.min(1, cos(Hs) * cos(gs - o.lineDeg)))) * R2D;
    var F = o.albedo || 0;
    var IT = IBy * (sin(eta) + Math.PI / 2 * F * sin(Hs)) + Id * (1 + Math.PI / 2 * F);
    return { qs: Math.max(0, o.alpha * o.D / 1000 * IT), Hs: Hs, IT: IT };
  }

  /* ── IEEE 738 cooling (W/m), pypacity's _thermal_rating with D in mm ── */
  function ieeeCooling(c, w, Tc) {
    var Ta = w.Ta, D = c.D, dT = Tc - Ta;
    var Tf = (Tc + Ta) / 2;
    var mu = 1.458e-6 * Math.pow(Tf + 273, 1.5) / (Tf + 383.4);
    var rho = (1.2932 - 1.525e-4 * w.elev + 6.379e-9 * w.elev * w.elev) / (1 + 0.00367 * Tf);
    var kf = 0.02424 + 7.477e-5 * Tf - 4.407e-9 * Tf * Tf;
    var qr = 0.0178 * w.eps * D * (Math.pow((Tc + 273) / 100, 4) - Math.pow((Ta + 273) / 100, 4));
    if (dT <= 0) return { qc: 0, qr: qr, qcn: 0, qcf: 0 };
    var qcn = 0.0205 * Math.sqrt(rho) * Math.pow(D, 0.75) * Math.pow(dT, 1.25), qcf = 0;
    if (w.V > 0) {
      var phi = w.angle * D2R;
      var Kang = 1.194 - Math.cos(phi) + 0.194 * Math.cos(2 * phi) + 0.368 * Math.sin(2 * phi);
      var Z = D * rho * w.V / mu;                          // the Reynolds number × 1000
      var q1 = 0.0119 * Math.pow(Z, 0.6) * kf * dT;
      var q2 = (1.01 + 0.0372 * Math.pow(Z, 0.52)) * kf * dT;
      qcf = Math.max(q1, q2) * Kang;
    }
    return { qc: Math.max(qcn, qcf), qr: qr, qcn: qcn, qcf: qcf };
  }

  /* ── CIGRE TB 601 cooling (W/m), pypacity's convection and radiation ── */
  function cigreCooling(c, w, Tc) {
    var Ta = w.Ta, Dm = c.D / 1000, dT = Tc - Ta;
    var Tf = 0.5 * (Tc + Ta);
    var lam = 2.368e-2 + 7.23e-5 * Tf - 2.763e-8 * Tf * Tf;
    var mu = (17.239 + 4.635e-2 * Tf - 2.03e-5 * Tf * Tf) * 1e-6;
    var gamma = (1.293 - 1.525e-4 * w.elev + 6.379e-9 * w.elev * w.elev) / (1 + 0.00367 * Tf);
    var nu = mu / gamma;
    var qr = Math.PI * Dm * 5.6697e-8 * w.eps * (Math.pow(Tc + 273, 4) - Math.pow(Ta + 273, 4));
    if (dT <= 0) return { qc: 0, qr: qr, qcn: 0, qcf: 0 };
    var Pr = 1006 * mu / lam;
    var GrPr = Dm * Dm * Dm * dT * 9.81 / ((Tf + 273) * nu * nu) * Pr;
    var A, m;
    if (GrPr < 1e2) { A = 1.02; m = 0.148; }
    else if (GrPr < 1e4) { A = 0.85; m = 0.188; }
    else if (GrPr < 1e7) { A = 0.48; m = 0.25; }
    else { A = 0.125; m = 0.333; }
    var qcn = Math.PI * lam * dT * A * Math.pow(GrPr, m), qcf = 0;
    if (w.V > 0) {
      var Re = w.V * Dm / nu;
      var Rs = c.d / (2 * (c.D - c.d));
      var B, n;
      if (Re < 2650) { B = 0.641; n = 0.471; }
      else if (Rs <= 0.05) { B = 0.178; n = 0.633; }
      else { B = 0.048; n = 0.8; }
      var Nu90 = B * Math.pow(Re, n), s = Math.sin(w.angle * D2R);
      var Nud = w.angle <= 24 ? Nu90 * (0.42 + 0.68 * Math.pow(s, 1.08)) : Nu90 * (0.42 + 0.58 * Math.pow(s, 0.90));
      qcf = Math.PI * lam * dT * Nud;
    }
    return { qc: Math.max(qcn, qcf), qr: qr, qcn: qcn, qcf: qcf };
  }

  var COOL = { ieee: ieeeCooling, cigre: cigreCooling };

  /* The steady-state rating (A): the current that holds the conductor at Tmax.
     w: { Ta, V, angle, elev, eps, qs }. */
  function rating(method, c, w, Tmax) {
    var k = COOL[method](c, w, Tmax), R = resistance(c, Tmax);
    var net = k.qc + k.qr - w.qs;
    return { I: net > 0 ? Math.sqrt(net / R) : 0, qc: k.qc, qr: k.qr, qs: w.qs, R: R, natural: k.qcn >= k.qcf };
  }

  // The steady-state conductor temperature (°C) a current holds, by bisection.
  function temperature(method, c, w, I) {
    var f = function (T) { var k = COOL[method](c, w, T); return I * I * resistance(c, T) + w.qs - k.qc - k.qr; };
    var lo = w.Ta - 30, hi = w.Ta + 60;
    while (f(lo) < 0 && lo > w.Ta - 200) lo -= 30;
    var n = 0;
    while (f(hi) > 0 && n++ < 40) hi += 60;
    if (f(hi) > 0) return hi;
    for (var i = 0; i < 80 && hi - lo > 1e-4; i++) {
      var mid = (lo + hi) / 2;
      if (f(mid) > 0) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  // Heat capacity a metre (J/°C): TB 601 lets it rise with temperature.
  function heatCap(method, c, Tc) {
    if (method === 'cigre') return c.HEATOUT * (1 + 3.8e-4 * (Tc - 20)) + c.HEATCORE * (1 + 1.0e-4 * (Tc - 20));
    return c.HEATOUT + c.HEATCORE;
  }

  /* ── Weather to heat inputs ──
     h: one hour { t (ms UTC), Ta, V, dir, S (W/m², or null) }; s: the study's settings. */
  function heatInputs(method, h, s) {
    // A file without a wind direction: the wind is taken to meet the line at 45°.
    var angle = h.dir == null || !isFinite(h.dir) ? 45 : attackAngle(h.dir, s.lineDeg);
    var V = Math.max(0, h.V * s.windFactor);
    var qs = 0, src = 'none';
    if (s.solar !== 'off') {
      if (s.solar === 'measured' && h.S != null && h.S >= 0) { qs = s.alpha * h.S * s.cond.D / 1000; src = 'measured'; }
      else {
        var N = dayOfYear(h.t), st = solarHour(h.t, s.lon);
        if (method === 'cigre') qs = cigreSolar({ lat: s.lat, N: N, sunTime: st, lineDeg: s.lineDeg, elev: s.elev, alpha: s.alpha, D: s.cond.D, Ns: s.Ns, albedo: s.albedo }).qs;
        else qs = ieeeSolar({ lat: s.lat, N: N, sunTime: st, lineDeg: s.lineDeg, elev: s.elev, alpha: s.alpha, D: s.cond.D, industrial: s.atmosphere === 'industrial' }).qs;
        src = 'computed';
      }
    }
    return { Ta: h.Ta, V: V, angle: angle, elev: s.elev, eps: s.eps, qs: qs, src: src };
  }

  /* ── The whole study ──
     hours: [{ t, Ta, V, dir, S, I }]; s: { cond, Tmax, alpha, eps, lat, lon, lineDeg, elev,
     windFactor, solar: 'measured'|'clear'|'off', atmosphere, Ns, albedo, methods: ['ieee',…],
     load: null | number (A, every hour) | 'file', thermal: 'steady'|'transient', dt (s),
     stat: { Ta, V, angle, S } }. Returns per method the hourly rating and, with a load, the
     conductor temperature. */
  function study(hours, s) {
    var out = { methods: {}, n: hours.length, fallback: 0 };
    s.methods.forEach(function (m) {
      var r = new Float64Array(hours.length), qs = new Float64Array(hours.length), qc = new Float64Array(hours.length), qr = new Float64Array(hours.length);
      var ang = new Float64Array(hours.length), tc = null;
      for (var i = 0; i < hours.length; i++) {
        var w = heatInputs(m, hours[i], s);
        if (m === s.methods[0] && s.solar === 'measured' && w.src === 'computed') out.fallback++;
        var x = rating(m, s.cond, w, s.Tmax);
        r[i] = x.I; qs[i] = x.qs; qc[i] = x.qc; qr[i] = x.qr; ang[i] = w.angle;
      }
      var res = { rating: r, qs: qs, qc: qc, qr: qr, angle: ang };
      // The static rating: the same conductor under the fixed, cautious weather.
      var sw = { Ta: s.stat.Ta, V: s.stat.V, angle: s.stat.angle, elev: s.elev, eps: s.eps, qs: s.alpha * s.stat.S * s.cond.D / 1000 };
      res.stat = rating(m, s.cond, sw, s.Tmax);
      if (s.load != null) res.temp = conductorTemps(m, hours, s);
      out.methods[m] = res;
    });
    return out;
  }

  function loadAt(hours, i, s) {
    if (s.load === 'file') { var v = hours[i].I; return v == null || !(v >= 0) ? 0 : v; }
    return s.load;
  }

  /* The conductor's temperature under the load, hour by hour: steady state each hour, or
     carried through time by the heat balance (explicit steps of s.dt seconds, the weather
     and current held through each hour, as pypacity's TCDR_vs_time), starting from the
     first hour's steady state. */
  function conductorTemps(m, hours, s) {
    var n = hours.length, T = new Float64Array(n);
    if (!n) return T;
    var cool = COOL[m];
    if (s.thermal !== 'transient') {
      for (var i = 0; i < n; i++) T[i] = temperature(m, s.cond, heatInputs(m, hours[i], s), loadAt(hours, i, s));
      return T;
    }
    var dt = s.dt || 60;
    var w0 = heatInputs(m, hours[0], s);
    var Tc = s.T0 != null ? s.T0 : temperature(m, s.cond, w0, loadAt(hours, 0, s));
    T[0] = Tc;
    for (i = 1; i < n; i++) {
      // The hour that ends at hours[i] runs under the previous hour's weather and current.
      var w = heatInputs(m, hours[i - 1], s), I = loadAt(hours, i - 1, s);
      var span = Math.max(dt, Math.min(6 * 3600, (hours[i].t - hours[i - 1].t) / 1000));
      var steps = Math.max(1, Math.round(span / dt)), h = span / steps;
      for (var k = 0; k < steps; k++) {
        var q = cool(s.cond, w, Tc);
        Tc += (I * I * resistance(s.cond, Tc) + w.qs - q.qc - q.qr) * h / heatCap(m, s.cond, Tc);
      }
      T[i] = Tc;
    }
    return T;
  }

  // Percentile (0 to 100) of a numeric array, linear between ranks.
  function percentile(arr, p) {
    var a = Array.prototype.slice.call(arr).filter(function (v) { return isFinite(v); }).sort(function (x, y) { return x - y; });
    if (!a.length) return NaN;
    var r = (p / 100) * (a.length - 1), lo = Math.floor(r), hi = Math.ceil(r);
    return a[lo] + (a[hi] - a[lo]) * (r - lo);
  }

  // Initial compass bearing from A to B (°, clockwise from north) and the midpoint.
  function bearing(a, b) {
    var p1 = a.lat * D2R, p2 = b.lat * D2R, dl = (b.lon - a.lon) * D2R;
    var y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return (Math.atan2(y, x) * R2D + 360) % 360;
  }
  function midpoint(a, b) {
    var p1 = a.lat * D2R, p2 = b.lat * D2R, l1 = a.lon * D2R, dl = (b.lon - a.lon) * D2R;
    var Bx = Math.cos(p2) * Math.cos(dl), By = Math.cos(p2) * Math.sin(dl);
    var lat = Math.atan2(Math.sin(p1) + Math.sin(p2), Math.sqrt((Math.cos(p1) + Bx) * (Math.cos(p1) + Bx) + By * By));
    var lon = l1 + Math.atan2(By, Math.cos(p1) + Bx);
    return { lat: lat * R2D, lon: ((lon * R2D + 540) % 360) - 180 };
  }
  function distanceKm(a, b) {
    var dLat = (b.lat - a.lat) * D2R, dLon = (b.lon - a.lon) * D2R;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  var DLR = {
    CONDUCTORS: CONDUCTORS, conductor: conductor, resistance: resistance, attackAngle: attackAngle,
    dayOfYear: dayOfYear, eqOfTime: eqOfTime, solarHour: solarHour, ieeeSolar: ieeeSolar, cigreSolar: cigreSolar,
    ieeeCooling: ieeeCooling, cigreCooling: cigreCooling, rating: rating, temperature: temperature, heatCap: heatCap,
    heatInputs: heatInputs, study: study, conductorTemps: conductorTemps, percentile: percentile,
    bearing: bearing, midpoint: midpoint, distanceKm: distanceKm
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = DLR;
  else global.DLR = DLR;
})(typeof window !== 'undefined' ? window : this);
