/* ──────────────────────────────────────────────────────────────────────────
   WF: the wind farm engine. Wind, wakes, energy and the search for places

   No page and no network in here, so the builder, the worker (wf-worker.js) and
   the test plan (_audit/run.mjs) all run the same code.

   The wind        WF.stats, WF.typed      twelve directions, each with its share of
                                           the year, a Weibull curve and its shear
   The wakes       WF.score                Bastankhah and Porté-Agel's Gaussian wake
                                           with a straight sum; TurbOPark beside it
   The search      WF.search               one turbine moved at a time, from a seed

   Distances are metres, x to the east and y to the north. A direction is where
   the wind comes from, in degrees from north, clockwise. Energy is MWh a year.
   ────────────────────────────────────────────────────────────────────────── */
(function(root, make){
  var api = make();
  if(typeof module === 'object' && module.exports) module.exports = api; else root.WF = api;
})(typeof self !== 'undefined' ? self : this, function(){
  'use strict';
  var WF = {}, D2R = Math.PI / 180, HOURS = 8760, HOUR = 3600000;
  WF.VERSION = '1.0';
  WF.SECTORS = 12;

  /* ── Small sums ── */
  // Lanczos' gamma, good to 1e-13 for the arguments a Weibull curve asks for.
  var LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function gamma(x){
    if(x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
    x -= 1;
    var a = LG[0], t = x + 7.5;
    for(var i = 1; i < 9; i++) a += LG[i] / (x + i);
    return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a;
  }
  WF.gamma = gamma;
  function clamp(x, a, b){ return x < a ? a : x > b ? b : x; }
  // A repeatable run of chances: the same seed gives the same farm.
  WF.random = function(seed){
    var a = (seed >>> 0) || 1;
    return function(){ a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };

  /* ── A turbine, made ready ──
     Its power and thrust curves are read off tables every 0.05 m/s, made once. */
  var STEP = 0.05, TOP = 60, NT = Math.round(TOP / STEP) + 2;
  function curve(v, y, x){
    var n = v.length;
    if(x < v[0] || x > v[n - 1]) return 0;
    var a = 0, b = n - 1;
    while(b - a > 1){ var m = (a + b) >> 1; if(v[m] <= x) a = m; else b = m; }
    return y[a] + (y[b] - y[a]) * (v[b] === v[a] ? 0 : (x - v[a]) / (v[b] - v[a]));
  }
  WF.curve = curve;
  /* rec: { id, name, mw, rotor, v:[m/s], kw:[kW], ct:[none] }.
     Past the last wind speed at which it still gives power, a turbine stops. */
  WF.turbine = function(rec){
    var t = { id: rec.id, name: rec.name, mw: rec.mw, D: rec.rotor, rec: rec, p: new Float64Array(NT), ct: new Float64Array(NT), eps: new Float64Array(NT) };
    var n = rec.v.length, last = n - 1;
    while(last > 0 && !(rec.kw[last] > 0)) last--;
    t.out = rec.out || rec.v[last];
    for(var i = 0; i < NT; i++){
      var x = i * STEP, stop = x > t.out + 1e-9;
      t.p[i] = stop ? 0 : Math.max(0, curve(rec.v, rec.kw, x)) / 1000;
      t.ct[i] = stop ? 0 : clamp(curve(rec.v, rec.ct, x), 0, 0.96);
      var q = Math.sqrt(1 - t.ct[i]);
      t.eps[i] = 0.2 * Math.sqrt(0.5 * (1 + q) / q);
    }
    return t;
  };
  function read(tab, v){
    var q = v / STEP;
    if(!(q > 0)) return tab[0];
    if(q >= NT - 1) return 0;
    var i = q | 0;
    return tab[i] + (tab[i + 1] - tab[i]) * (q - i);
  }
  WF.power = function(t, v){ return read(t.p, v); };
  WF.thrust = function(t, v){ return read(t.ct, v); };

  /* ── The wind ──
     rec: { v: speeds at the upper height, dir, lo: speeds at the lower height or null,
            T: °C or null, P: kPa or null, h: upper height, hLo: lower height } */
  function weibull(m1, m3){
    // The Weibull curve with the record's mean and mean cube, so its energy is kept
    if(!(m1 > 0)) return { A: 0.1, k: 2 };
    var want = m3 / (m1 * m1 * m1), lo = 1.05, hi = 9;
    for(var i = 0; i < 60; i++){
      var k = (lo + hi) / 2, g = gamma(1 + 1 / k), r = gamma(1 + 3 / k) / (g * g * g);
      if(r > want) lo = k; else hi = k;
    }
    k = (lo + hi) / 2;
    return { A: m1 / gamma(1 + 1 / k), k: k };
  }
  WF.weibull = weibull;
  WF.stats = function(rec){
    var S = WF.SECTORS, w = 360 / S, n = rec.v.length, N = new Float64Array(S), m1 = new Float64Array(S), m3 = new Float64Array(S), lo = new Float64Array(S), hi = new Float64Array(S), all = 0;
    var BANDS = [0, 3, 6, 9, 12, 60], rose = [], rho = 0, nr = 0, sT = 0, sP = 0;
    for(var s = 0; s < S; s++) rose.push([0, 0, 0, 0, 0]);
    for(var i = 0; i < n; i++){
      var v = rec.v[i], d = rec.dir[i];
      if(!(v >= 0) || !(d >= 0)) continue;
      s = Math.floor(((d + w / 2) % 360) / w) % S;
      N[s]++; all++; m1[s] += v; m3[s] += v * v * v;
      if(rec.lo && rec.lo[i] >= 0){ lo[s] += rec.lo[i]; hi[s] += v; }
      for(var b = 0; b < 5; b++) if(v < BANDS[b + 1]){ rose[s][b]++; break; }
      if(rec.Tm == null && rec.T && rec.P && rec.P[i] > 0 && rec.T[i] > -90){ rho += rec.P[i] * 1000 / (287.05 * (rec.T[i] + 273.15)); sT += rec.T[i]; sP += rec.P[i]; nr++; }
    }
    if(!all) return null;
    if(rec.Tm != null && rec.Pm > 0){ nr = 1; sT = rec.Tm; sP = rec.Pm; rho = rec.Pm * 1000 / (287.05 * (rec.Tm + 273.15)); }
    var tm1 = 0, tm3 = 0, tlo = 0, thi = 0;
    for(s = 0; s < S; s++){ tm1 += m1[s]; tm3 += m3[s]; tlo += lo[s]; thi += hi[s]; }
    var whole = weibull(tm1 / all, tm3 / all), L = rec.lo && rec.hLo > 0 && rec.h > rec.hLo ? Math.log(rec.h / rec.hLo) : 0;
    var mid = L && tlo > 0 ? clamp(Math.log(thi / tlo) / L, 0, 0.6) : 0.14;
    var out = { kind: 'sectors', h: rec.h, f: [], A: [], k: [], a: [], n: all, rho: nr ? rho / nr : null, T: nr ? sT / nr : null, P: nr ? sP / nr : null, mean: tm1 / all, k0: whole.k, a0: mid, shearFrom: L ? 'record' : 'default', bands: BANDS, rose: rose.map(function(r){ return r.map(function(c){ return c / all; }); }) };
    for(s = 0; s < S; s++){
      var few = N[s] < 30, W = few ? whole : weibull(m1[s] / N[s], m3[s] / N[s]);
      out.f.push(N[s] / all); out.A.push(W.A); out.k.push(W.k);
      out.a.push(L && !few && lo[s] > 0 ? clamp(Math.log(hi[s] / lo[s]) / L, 0, 0.6) : mid);
    }
    return out;
  };
  // The average speed at a height, over the whole year.
  WF.meanAt = function(wind, H){
    if(wind.kind === 'states') return wind.states.reduce(function(s, q){ return s + q.f * q.v.reduce(function(a, v, i){ return a + v * q.p[i]; }, 0); }, 0);
    var s = 0;
    for(var i = 0; i < wind.f.length; i++) s += wind.f[i] * wind.A[i] * gamma(1 + 1 / wind.k[i]) * Math.pow(H / wind.h, wind.a[i]);
    return s;
  };
  function copy(wind){ return Object.assign({}, wind, { f: wind.f.slice(), A: wind.A.slice(), k: wind.k.slice(), a: wind.a.slice() }); }
  // One shear for every direction, as the reader typed it.
  WF.withShear = function(wind, a){ if(wind.kind === 'states') return wind; var w = copy(wind); w.a = w.a.map(function(){ return a; }); w.a0 = a; w.shearFrom = 'typed'; return w; };
  // The record keeps its shape and takes the typed average, at the height it was typed for.
  WF.typed = function(wind, speed, H){
    if(wind.kind === 'states') return wind;
    var w = copy(wind), q = speed / WF.meanAt(wind, H);
    w.A = w.A.map(function(A){ return A * q; });
    w.scale = (wind.scale || 1) * q; w.typed = { speed: speed, h: H };
    w.mean = wind.mean * q;
    return w;
  };
  // Air density at the hub: the record's, carried up from the ground.
  WF.density = function(rho, H, T){ return rho * Math.exp(-9.80665 * H / (287.05 * ((T == null ? 15 : T) + 273.15))) ; };
  // The direction the most energy comes from, as an axis: the two ends of a wind rose count together.
  WF.mainWind = function(wind){
    var c = 0, s = 0;
    if(wind.kind === 'states') wind.states.forEach(function(q){ c += q.f * Math.cos(2 * q.dir * D2R); s += q.f * Math.sin(2 * q.dir * D2R); });
    else for(var i = 0; i < wind.f.length; i++){ var e = wind.f[i] * Math.pow(wind.A[i], 3) * gamma(1 + 3 / wind.k[i]), t = 2 * i * 360 / wind.f.length * D2R; c += e * Math.cos(t); s += e * Math.sin(t); }
    return ((Math.atan2(s, c) / D2R / 2) + 360) % 180;
  };

  /* The states a year is made of: a direction, the speeds in it and the share of the year of each.
     per: how many directions to a sector. dv: the step between speeds. */
  WF.states = function(wind, per, dv){
    if(wind.kind === 'states') return wind.states.map(function(q){ return { dir: q.dir, a: 0, v: Float64Array.from(q.v), w: Float64Array.from(q.p, function(p){ return p * q.f; }) }; });
    var S = wind.f.length, w = 360 / S, out = [], nv = Math.round(36 / dv);
    for(var s = 0; s < S; s++){
      if(!(wind.f[s] > 0)) continue;
      var v = new Float64Array(nv), p = new Float64Array(nv), A = wind.A[s], k = wind.k[s];
      for(var i = 0; i < nv; i++){
        v[i] = (i + 0.5) * dv;
        p[i] = (Math.exp(-Math.pow(i * dv / A, k)) - Math.exp(-Math.pow((i + 1) * dv / A, k))) * wind.f[s] / per;
      }
      for(var j = 0; j < per; j++) out.push({ dir: ((s * w + w * ((j + 0.5) / per - 0.5)) + 360) % 360, sector: s, a: wind.a[s], v: v, w: p });
    }
    return out;
  };

  /* ── The rotor in a bell-shaped wake ──
     The share of the wake's centre loss that a whole rotor sees: q how far its hub is off the
     centre line and a its radius, both in widths (σ) of the wake. Read from a table. */
  var NQ = 71, NA = 41, DQ = 0.1, DA = 0.1, LAP = null;
  function lap(){
    LAP = new Float64Array(NQ * NA);
    var nr = 10, nt = 16;
    for(var ia = 0; ia < NA; ia++) for(var iq = 0; iq < NQ; iq++){
      var a = ia * DA, q = iq * DQ, s = 0;
      for(var i = 0; i < nr; i++){
        var r = a * Math.sqrt((i + 0.5) / nr);
        for(var j = 0; j < nt; j++){ var t = (j + 0.5) / nt * Math.PI; s += Math.exp(-(q * q + r * r + 2 * q * r * Math.cos(t)) / 2); }
      }
      LAP[ia * NQ + iq] = s / (nr * nt);
    }
  }
  function overlap(q, a){
    var fq = q / DQ, fa = a / DA;
    if(fq >= NQ - 1) return 0;
    if(fa >= NA - 1) fa = NA - 1.001;
    var iq = fq | 0, ia = fa | 0, tq = fq - iq, ta = fa - ia, o = ia * NQ + iq;
    return (LAP[o] * (1 - tq) + LAP[o + 1] * tq) * (1 - ta) + (LAP[o + NQ] * (1 - tq) + LAP[o + NQ + 1] * tq) * ta;
  }
  WF.overlap = function(q, a){ if(!LAP) lap(); return overlap(q, a); };

  /* ── How wide a wake is ──
     Bastankhah and Porté-Agel: σ/D = kw·x/D + 0.2√β, kw = 0.38·I + 0.004.
     TurbOPark (Nygaard and others, 2022): its growth slows as the turbulence behind the turbine fades. */
  WF.spread = function(ti){ return 0.38 * ti + 0.004; };
  function parkSigma(xD, ct, ti){
    var A = 0.04, c1 = 1.5, c2 = 0.8, q = Math.sqrt(1 - Math.min(ct, 0.96)), eps = 0.25 * Math.sqrt(0.5 * (1 + q) / q);
    if(ct < 1e-4) return eps;
    var al = c1 * ti, be = c2 * ti / Math.sqrt(ct), z = al + be * xD, r0 = Math.sqrt(1 + al * al), rz = Math.sqrt(1 + z * z);
    return eps + A * ti / be * (rz - r0 - Math.log((rz + 1) * al / ((r0 + 1) * z)));
  }
  WF.parkSigma = parkSigma;
  var park = {};
  function parkTable(ti){
    var key = ti.toFixed(4), T = park[key];
    if(T) return T;
    var nx = 401, nc = 50, S = new Float64Array(nx * nc);
    for(var c = 0; c < nc; c++) for(var x = 0; x < nx; x++) S[c * nx + x] = parkSigma(x * x * 0.0025, c * 0.02, ti);
    return park[key] = { nx: nx, nc: nc, S: S };
  }
  function parkRead(T, xD, ct){
    var fx = Math.sqrt(xD / 0.0025), fc = ct / 0.02;
    if(fx >= T.nx - 1) fx = T.nx - 1.001;
    if(fc >= T.nc - 1) fc = T.nc - 1.001;
    var ix = fx | 0, ic = fc | 0, tx = fx - ix, tc = fc - ic, o = ic * T.nx + ix;
    return (T.S[o] * (1 - tx) + T.S[o + 1] * tx) * (1 - tc) + (T.S[o + T.nx] * (1 - tx) + T.S[o + T.nx + 1] * tx) * tc;
  }

  /* ── The wind over the ground behind the turbines, for a picture ──
     One direction and one free speed at hub height. win: { x0, y0, nx, ny, cell }. Gives m/s at each point, row by row from the south west. */
  WF.flow = function(turbs, o){
    var s = WF.score(turbs, { wind: { kind: 'states', h: null, states: [{ dir: o.dir, f: 1, v: [o.v], p: [1] }] }, ti: o.ti, rho: o.rho, states: [{ dir: o.dir, a: 0, v: Float64Array.of(o.v), w: Float64Array.of(1) }] });
    var g = o.win, out = new Float32Array(g.nx * g.ny).fill(o.v), th = o.dir * D2R, sn = Math.sin(th), cs = Math.cos(th), kw = WF.spread(o.ti == null ? 0.1 : o.ti);
    turbs.forEach(function(t, n){
      var v = t.ghost ? o.v : s.each[n].v, ct = read(t.t.ct, v), D = t.t.D, eps = read(t.t.eps, v);
      if(ct <= 0) return;
      for(var j = 0; j < g.ny; j++) for(var i = 0; i < g.nx; i++){
        var dx = g.x0 + i * g.cell - t.x, dy = g.y0 + j * g.cell - t.y, x = -(dx * sn + dy * cs) / D;
        if(x < 0.05) continue;
        var y = (dx * cs - dy * sn) / D, sg = kw * x + eps;
        if(y > 4 * sg || y < -4 * sg) continue;
        out[j * g.nx + i] -= (1 - Math.sqrt(Math.max(0, 1 - ct / (8 * sg * sg)))) * Math.exp(-0.5 * y * y / (sg * sg)) * v;
      }
    });
    return out;
  };

  /* ── The full wake model ──
     turbs: [{ x, y, H, t }], t a turbine made ready. Turbines of neighbour farms (ghost: true)
     wake the others and make no energy here.
     o: { wind, ti, rho (at the hub), per, dv, method: 'main' | 'park' | 'iea', loss (0…1),
          grid: MW (0 for none), matrix: true to keep the farm's output in every state }
     The energy it gives back is before the other losses, but for `sold`: after them and under the
     grid's limit. */
  WF.score = function(turbs, o){
    if(!LAP) lap();
    var n = turbs.length, wind = o.wind, per = o.per || (n > 90 ? 3 : 6), dv = o.dv || (n > 90 ? 1 : 0.5), states = o.states || WF.states(wind, per, dv), href = wind.h || 100;
    var method = o.method || 'main', isPark = method === 'park', isIea = method === 'iea', ti = o.ti == null ? 0.1 : o.ti, kw = isIea ? 0.0324555 : WF.spread(ti), T = isPark ? parkTable(ti) : null;
    var thin = Math.pow((o.rho || 1.225) / 1.225, 1 / 3), keep = 1 - (o.loss || 0), cap = o.grid > 0 ? o.grid : Infinity;
    var e = new Float64Array(n), free = new Float64Array(n), vs = new Float64Array(n), us = new Float64Array(n), X = new Float64Array(n), Y = new Float64Array(n), U = new Float64Array(n), V = new Float64Array(n), up = new Float64Array(n), ord = [];
    var byDir = [], sold = 0, whole = 0, grossAll = 0, over = 0, matrix = o.matrix ? [] : null, i, j;
    for(i = 0; i < n; i++) ord.push(i);
    var pa = [], cap2 = n * (n - 1) / 2, PJ = new Int32Array(cap2), PX = new Float64Array(cap2), PR = new Float64Array(cap2), PM = isPark ? new Float64Array(cap2) : null, from = new Int32Array(n + 1);
    for(var d = 0; d < states.length; d++){
      var st = states[d], th = st.dir * D2R, sn = Math.sin(th), cs = Math.cos(th), nv = st.v.length;
      for(i = 0; i < n; i++){ X[i] = -(turbs[i].x * sn + turbs[i].y * cs); Y[i] = turbs[i].x * cs - turbs[i].y * sn; up[i] = isIea ? 1 : Math.pow(turbs[i].H / href, st.a); }
      ord.sort(function(a, b){ return X[a] - X[b]; });
      // Which turbines stand in which wakes, for this direction
      var np = 0;
      for(var q = 0; q < n; q++){
        i = ord[q]; from[q] = np;
        for(var p = 0; p < q; p++){
          j = ord[p];
          var Dj = turbs[j].t.D, x = (X[i] - X[j]) / Dj;
          if(x < (isIea ? 1e-9 : 0.05)) continue;
          var dy = Y[i] - Y[j], dz = turbs[i].H - turbs[j].H, r = Math.sqrt(dy * dy + dz * dz) / Dj;
          var wide = isPark ? 0.55 + 0.055 * x : isIea ? 0.3536 + kw * x : 0.34 + kw * x;
          if(!isIea && Math.abs(dy) / Dj > 5 * wide + 0.6) continue;
          PJ[np] = p; PX[np] = x; PR[np] = r;
          if(isPark){ var m = turbs[i].H + turbs[j].H; PM[np] = Math.sqrt(dy * dy + m * m) / Dj; }
          np++;
        }
      }
      from[n] = np;
      var row = matrix ? new Float64Array(nv) : null, dirE = 0, dirF = 0;
      for(var k = 0; k < nv; k++){
        var w = st.w[k] * HOURS, farm = 0;
        for(q = 0; q < n; q++){
          i = ord[q];
          var ti_ = turbs[i].t, u = st.v[k] * up[i], loss = 0, Ri = ti_.D / 2;
          for(var z = from[q]; z < from[q + 1]; z++){
            j = PJ[z]; var tj = turbs[ord[j]].t, vj = V[j], xx = PX[z], sg, c, dl;
            if(isIea){ sg = kw * xx + 0.35355339059327373; c = 1 - Math.sqrt(1 - 0.8888888888888888 / (8 * sg * sg)); dl = c * Math.exp(-0.5 * PR[z] * PR[z] / (sg * sg)); loss += dl * dl; continue; }
            var ct = read(tj.ct, vj);
            if(ct <= 0) continue;
            if(isPark){
              sg = parkRead(T, xx, ct);
              c = 1 - Math.sqrt(Math.max(0, 1 - ct / (8 * sg * sg)));
              var ar = Ri / tj.D / sg;
              dl = c * overlap(PR[z] / sg, ar); loss += dl * dl;
              dl = c * overlap(PM[z] / sg, ar); loss += dl * dl;
            } else {
              sg = kw * xx + read(tj.eps, vj);
              c = 1 - Math.sqrt(Math.max(0, 1 - ct / (8 * sg * sg)));
              loss += c * overlap(PR[z] / sg, Ri / tj.D / sg) * vj / U[j];
            }
          }
          if(isPark || isIea) loss = Math.sqrt(loss);
          var vi = Math.max(0, u * (1 - loss));
          U[q] = u; V[q] = vi;
          if(turbs[i].ghost || !(w > 0)) continue;
          var mw, f;
          if(isIea && o.cubic){ mw = o.cubic(vi); f = o.cubic(u); }
          else { mw = read(ti_.p, vi * thin); f = read(ti_.p, u * thin); }
          e[i] += w * mw; free[i] += w * f; vs[i] += w * vi; us[i] += w * u; farm += mw; dirF += w * f;
        }
        dirE += w * farm;
        if(row) row[k] = farm;
        var out = farm * keep;
        if(out > cap){ over += w * (out - cap); out = cap; }
        sold += w * out;
      }
      whole += dirE; grossAll += dirF;
      byDir.push({ dir: st.dir, sector: st.sector, e: dirE, free: dirF });
      if(matrix) matrix.push(row);
    }
    var year = states.reduce(function(s, q){ var t = 0; for(var i = 0; i < q.w.length; i++) t += q.w[i]; return s + t; }, 0) * HOURS;
    return { e: whole, free: grossAll, wake: grossAll > 0 ? 1 - whole / grossAll : 0, sold: sold, over: over, byDir: byDir, matrix: matrix, states: matrix ? states : null,
             each: turbs.map(function(t, i){ return { e: e[i], free: free[i], wake: free[i] > 0 ? 1 - e[i] / free[i] : 0, v: vs[i] / year, u: us[i] / year }; }) };
  };

  /* ── The quick sum the search moves turbines by ──
     A field is one turbine type at one hub height in one wind: the wake it leaves, as a map, and
     the energy it makes in each direction against the wind it loses there. A move then costs a few
     look-ups for each neighbour. */
  var FX = 0.5, FY = 0.125, FNY = 65;
  WF.field = function(t, H, o){
    if(!LAP) lap();
    var wind = o.wind, per = o.per || 3, states = WF.states(wind, per, 0.5), nd = states.length, ti = o.ti == null ? 0.1 : o.ti, iea = o.method === 'iea', kw = iea ? 0.0324555 : WF.spread(ti), thin = Math.pow((o.rho || 1.225) / 1.225, 1 / 3);
    // The thrust a turbine has when it makes most of its energy stands for every speed; how the wake fades above rated is in the table
    var ct0 = 0, i;
    for(i = 0; i < NT; i++) if(t.p[i] > 0.02 * t.mw && t.p[i] < 0.85 * t.mw) ct0 = Math.max(ct0, t.ct[i]);
    if(iea) ct0 = 8 / 9;
    var eps0 = iea ? Math.sqrt(1 / 8) : 0.2 * Math.sqrt(0.5 * (1 + Math.sqrt(1 - ct0)) / Math.sqrt(1 - ct0));
    var nx = 401, map = new Float32Array(nx * FNY);
    for(var ix = 0; ix < nx; ix++){
      var x = Math.max(0.05, ix * FX), sg = kw * x + eps0, c = 1 - Math.sqrt(Math.max(0, 1 - ct0 / (8 * sg * sg)));
      for(var iy = 0; iy < FNY; iy++) map[ix * FNY + iy] = c * (iea ? Math.exp(-0.5 * Math.pow(iy * FY / sg, 2)) : overlap(iy * FY / sg, 0.5 / sg));
    }
    // How strong a wake is at speed v against ct0, seven rotors behind
    var sg7 = kw * 7 + eps0, c7 = 1 - Math.sqrt(1 - ct0 / (8 * sg7 * sg7)), rel = new Float64Array(NT);
    for(i = 0; i < NT; i++){ var s7 = kw * 7 + t.eps[i]; rel[i] = iea ? 1 : (1 - Math.sqrt(Math.max(0, 1 - t.ct[i] / (8 * s7 * s7)))) / c7; }
    var NL = 141, DL = 0.005, E = new Float64Array(nd * NL);
    for(var d = 0; d < nd; d++){
      var st = states[d], up = iea ? 1 : Math.pow(H / wind.h, st.a);
      for(var k = 0; k < st.v.length; k++){
        var w = st.w[k] * HOURS; if(!(w > 0)) continue;
        var u = st.v[k] * up, g = read(rel, u);
        for(var l = 0; l < NL; l++){ var v = u * (1 - l * DL * g); E[d * NL + l] += w * (o.cubic ? o.cubic(v) : read(t.p, v * thin)); }
      }
    }
    var fr = 0; for(d = 0; d < nd; d++) fr += E[d * NL];
    var dirs = states.map(function(q){ return q.dir; });
    return { t: t, H: H, D: t.D, nd: nd, dirs: dirs, sin: dirs.map(function(q){ return Math.sin(q * D2R); }), cos: dirs.map(function(q){ return Math.cos(q * D2R); }), map: map, nx: nx, E: E, NL: NL, DL: DL, free: fr, rss: iea };
  };
  function wakeAt(F, xm, rm){
    var fx = xm / F.D / FX, fy = rm / F.D / FY;
    if(fy >= FNY - 1 || fx >= F.nx - 1) return 0;
    var ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, o = ix * FNY + iy, M = F.map;
    return (M[o] * (1 - ty) + M[o + 1] * ty) * (1 - tx) + (M[o + FNY] * (1 - ty) + M[o + FNY + 1] * ty) * tx;
  }
  function energyAt(F, d, loss){
    var q = (F.rss ? Math.sqrt(loss) : loss) / F.DL, o = d * F.NL;
    if(q >= F.NL - 1) return F.E[o + F.NL - 1];
    var i = q | 0;
    return F.E[o + i] + (F.E[o + i + 1] - F.E[o + i]) * (q - i);
  }

  /* ── The shortest set of straight lines that joins every point (Prim) ──
     Returns its length; with `links` it writes the parent of each point. */
  var tb = new Float64Array(0), tp = new Int32Array(0), td = new Uint8Array(0);
  function tree(px, py, n, links){
    if(tb.length < n){ tb = new Float64Array(n + 64); tp = new Int32Array(n + 64); td = new Uint8Array(n + 64); }
    var i, len = 0, cur = 0;
    for(i = 0; i < n; i++){ tb[i] = Infinity; td[i] = 0; tp[i] = -1; }
    td[0] = 1;
    for(var k = 1; k < n; k++){
      var best = Infinity, at = -1, cx = px[cur], cy = py[cur];
      for(i = 1; i < n; i++){
        if(td[i]) continue;
        var dx = px[i] - cx, dy = py[i] - cy, d = dx * dx + dy * dy;
        if(d < tb[i]){ tb[i] = d; tp[i] = cur; }
        if(tb[i] < best){ best = tb[i]; at = i; }
      }
      len += Math.sqrt(best); td[at] = 1; cur = at;
    }
    if(links) for(i = 0; i < n; i++) links[i] = tp[i];
    return len;
  }
  WF.tree = tree;

  /* ── The search for places ──
     P: { fields: [WF.field …], n, fixed: [{ x, y, f, ghost }] kept where they are, f the field they use,
          free: how many the search may place, f: the field of those,
          ok(x, y): may a turbine stand here, pick(rnd): a random point where one may, or null,
          near: rotor widths apart, along: rotor widths apart down the main wind (0 for the same), axis: that wind,
          hub: [{ x, y }] the grid connection, line: US$ a metre of road and cable, worth: US$ for each MWh a year,
          cost(x, y): what standing here adds, US$ (ground), or null }
     o: { seed, moves, start: places to begin from, tick(done, best), stop() }
     Returns { turbs, value, energy, length }: value is what the search lowers, US$. */
  WF.search = function(P, o){
    if(!P.line) P = Object.assign({}, P, { line: 0 });
    var rnd = WF.random(o.seed || 1), F = P.fields, nf = P.fixed ? P.fixed.length : 0, n = nf + P.free, nd = F[0].nd, i, j, d;
    var x = new Float64Array(n), y = new Float64Array(n), f = new Int32Array(n), ghost = new Uint8Array(n), S = new Float64Array(n * nd), En = new Float64Array(n), cost = P.cost, G = new Float64Array(n);
    var F0 = F[P.f || 0], half = 180 / nd, near = P.near || 3, along = P.along || 0, ax = Math.sin((P.axis || 0) * D2R), ay = Math.cos((P.axis || 0) * D2R);
    for(i = 0; i < nf; i++){ x[i] = P.fixed[i].x; y[i] = P.fixed[i].y; f[i] = P.fixed[i].f || 0; ghost[i] = P.fixed[i].ghost ? 1 : 0; }
    var Ds = new Float64Array(n); for(i = 0; i < n; i++) Ds[i] = F[i < nf ? f[i] : P.f || 0].D;
    function clash(px, py, me, Dm, ease){
      for(var j = 0; j < n; j++){
        if(j === me || !(j < nf || placed[j])) continue;
        var dx = x[j] - px, dy = y[j] - py, lim = near * (Dm > Ds[j] ? Dm : Ds[j]) * ease, d2 = dx * dx + dy * dy;
        if(along > near){
          var a = dx * ax + dy * ay, c = dx * ay - dy * ax, la = along / near * lim;
          if(a * a / (la * la) + c * c / (lim * lim) < 1) return true;
        } else if(d2 < lim * lim) return true;
      }
      return false;
    }
    /* First places: as far apart as they will go, by throwing darts and easing the distance until all fit */
    var placed = new Uint8Array(n), got = 0;
    for(i = 0; i < nf; i++) placed[i] = 1;
    if(o.lattice && P.box && P.free > 3) o = Object.assign({}, o, { start: lattice(), heat: o.heat == null ? 0.015 : o.heat });
    if(o.start) for(i = nf; i < n && i - nf < o.start.length; i++){ var s0 = o.start[i - nf]; f[i] = P.f || 0; if(P.ok(s0.x, s0.y) && !clash(s0.x, s0.y, i, F0.D, 1)){ x[i] = s0.x; y[i] = s0.y; placed[i] = 1; got++; } }
    var order = []; for(i = nf; i < n; i++){ f[i] = P.f || 0; if(!placed[i]) order.push(i); }
    var ease = o.start ? 1 : 2.2, tries = 0, most = 120 + 20 * P.free;
    while(order.length){
      var pt = P.pick(rnd);
      if(!pt) break;
      if(!clash(pt.x, pt.y, -1, F0.D, ease)){ i = order.pop(); x[i] = pt.x; y[i] = pt.y; placed[i] = 1; got++; tries = 0; continue; }
      if(++tries > most){ tries = 0; if(ease <= 1.0001) break; ease = Math.max(1, ease * 0.9); }
    }
    if(order.length && P.squeeze !== false){ got = squeeze(order); }
    if(order.length) return { full: false, fits: got, turbs: listed().filter(function(q){ return !q.fixed; }) };

    /* A start on a grid of chance spacing, lean and direction that holds about as many as are wanted */
    function lattice(){
      var B = P.box, cx = (B.x0 + B.x1) / 2, cy = (B.y0 + B.y1) / 2, R = Math.hypot(B.x1 - B.x0, B.y1 - B.y0) / 2, in_ = 0, c, best = null;
      for(c = 0; c < 400; c++) if(P.ok(B.x0 + rnd() * (B.x1 - B.x0), B.y0 + rnd() * (B.y1 - B.y0))) in_++;
      var area = (B.x1 - B.x0) * (B.y1 - B.y0) * Math.max(in_, 4) / 400;
      for(var go = 0; go < 24; go++){
        var th = rnd() * Math.PI, sn = Math.sin(th), cs = Math.cos(th), asp = Math.exp((rnd() - 0.5) * 1.4), one = Math.sqrt(area / P.free * (0.85 + 0.35 * rnd())), a = Math.max(near * F0.D, one * asp), b = Math.max(near * F0.D, one / asp), lean = rnd() < 0.5 ? 0 : 0.5, oa = rnd(), ob = rnd(), pts = [];
        for(var q = -Math.ceil(R / b) - 1; q * b <= R + b; q++) for(var p = -Math.ceil(R / a) - 1; p * a <= R + a; p++){
          var u = (p + oa + (q & 1 ? lean : 0)) * a, v = (q + ob) * b, X = cx + u * cs - v * sn, Y = cy + u * sn + v * cs;
          if(P.ok(X, Y)) pts.push({ x: X, y: Y });
        }
        if(!best || Math.abs(pts.length - P.free) < Math.abs(best.length - P.free)) best = pts;
        if(best.length === P.free) break;
      }
      for(c = best.length - 1; c > 0; c--){ var z = (rnd() * (c + 1)) | 0, tmp = best[c]; best[c] = best[z]; best[z] = tmp; }
      return best.slice(0, P.free);
    }
    /* Dense land: throw all of them and push them apart, so a tight farm still finds its places */
    function squeeze(left){
      for(var round = 0; round < 6 && left.length; round++){
        for(var g = 0; g < 4000 && left.length; g++){
          var pt = P.pick(rnd); if(!pt) return n - nf - left.length;
          var hit = -1, many = 0, lim = near * F0.D;
          for(var j = 0; j < n && many < 2; j++) if(placed[j]){ var dx = x[j] - pt.x, dy = y[j] - pt.y; if(dx * dx + dy * dy < lim * lim){ hit = j; many++; } }
          if(many === 0){ if(!clash(pt.x, pt.y, -1, F0.D, 1)){ var i = left.pop(); x[i] = pt.x; y[i] = pt.y; placed[i] = 1; } continue; }
          if(many === 1 && hit >= nf){
            // one in the way: put the newcomer in its place and see whether that frees room later
            if(!clash(pt.x, pt.y, hit, F0.D, 1)){ x[hit] = pt.x; y[hit] = pt.y; }
          }
        }
      }
      return n - nf - left.length;
    }
    function listed(){ var out = []; for(var i = 0; i < n; i++) if(placed[i]) out.push({ x: x[i], y: y[i], f: f[i], fixed: i < nf, ghost: !!ghost[i], e: En[i] }); return out; }

    /* Wakes between two turbines, only in the directions that line them up. Each loss it changes is
       written down once (cells, was), so a refused move is put back and only those energies are summed. */
    var hubs = P.hub || [], px = new Float64Array(n + hubs.length), py = new Float64Array(n + hubs.length), rss = F0.rss, ts = F0.sin, tc = F0.cos, step = 360 / nd, off = F0.dirs[0], turn = nd / 2;
    var mark = new Int32Array(n * nd), stamp = 0, cells = new Int32Array(n * nd), was = new Float64Array(n * nd), nc = 0;
    // The wakes a pair of turbines leave on each other, kept so that a move only has to work out its own new ones
    var WP = 2 * (2 * Math.ceil(75 / step) + 2), keptN = new Uint8Array(n * n), keptC = new Int32Array(n * n * WP), keptW = new Float64Array(n * n * WP), newN = new Uint8Array(n), newC = new Int32Array(n * WP), newW = new Float64Array(n * WP);
    var ts3 = new Float64Array(3 * nd), tc3 = new Float64Array(3 * nd); for(i = 0; i < 3 * nd; i++){ ts3[i] = ts[i % nd]; tc3[i] = tc[i % nd]; }
    function put(c, w){ if(mark[c] !== stamp){ mark[c] = stamp; cells[nc] = c; was[nc++] = S[c]; } S[c] += w; }
    // The wake a leaves at b and the one b leaves at a, written from place o of C and W on. Returns how many.
    function pair(a, b, xa, ya, xb, yb, C, W, o){
      var dx = xb - xa, dy = yb - ya, r = Math.sqrt(dx * dx + dy * dy), Da = Ds[a], Dm = Da > Ds[b] ? Da : Ds[b], m = 0;
      if(r > Dm * 200) return 0;
      // The wind direction that carries a's wake to b, to a fifth of a degree: the cone it is looked for in has room
      var ux = dx < 0 ? -dx : dx, uy = dy < 0 ? -dy : dy, lo_ = ux < uy, q_ = lo_ ? ux / uy : uy / ux, g_ = q_ * (45 + 15.64 * (1 - q_)), bear = lo_ ? g_ : 90 - g_;
      bear = dx <= 0 ? (dy <= 0 ? bear : 180 - bear) : (dy > 0 ? 180 + bear : 360 - bear);
      var wide = 7 + 125 * Dm / r; if(wide > 75) wide = 75;
      var lo = Math.ceil((bear - off - wide) / step) | 0, hi = Math.floor((bear - off + wide) / step) | 0;
      if(lo > hi) return 0;
      var Fa = F[f[a]], Fb = F[f[b]], dz = Fa.H - Fb.H, wa = !ghost[b], wb = !ghost[a];
      for(var q = lo + nd, e = hi + nd; q <= e; q++){
        var s = ts3[q], c = tc3[q], X = -(dx * s + dy * c);
        if(X <= 1) continue;
        var Y = dx * c - dy * s, rr = dz ? Math.sqrt(Y * Y + dz * dz) : Y < 0 ? -Y : Y, w, k = q >= 2 * nd ? q - 2 * nd : q >= nd ? q - nd : q;
        if(wa){ w = wakeAt(Fa, X, rr); if(w > 0){ C[o + m] = b * nd + k; W[o + m++] = rss ? w * w : w; } }
        if(wb){ if(Fb !== Fa) w = wakeAt(Fb, X, rr); else if(!wa) w = wakeAt(Fb, X, rr); if(w > 0){ C[o + m] = a * nd + (k >= turn ? k - turn : k + turn); W[o + m++] = rss ? w * w : w; } }
      }
      return m;
    }
    function one(i){ if(ghost[i]) return 0; var s = 0, o = i * nd, Fi = F[f[i]]; for(var k = 0; k < nd; k++) s += energyAt(Fi, k, S[o + k] > 0 ? S[o + k] : 0); return s; }
    function length(){
      if(!P.line) return 0;
      var c = 0, h;
      for(h = 0; h < hubs.length; h++){ px[c] = hubs[h].x; py[c++] = hubs[h].y; }
      for(var i = 0; i < n; i++) if(!ghost[i]){ px[c] = x[i]; py[c++] = y[i]; }
      return tree(px, py, c);
    }
    var tot = 0, len, val;
    function whole(){
      S.fill(0); tot = 0; stamp++; nc = 0;
      for(i = 0; i < n; i++) for(j = 0; j < i; j++){ var o = (i * n + j) * WP, m = keptN[i * n + j] = pair(i, j, x[i], y[i], x[j], y[j], keptC, keptW, o); for(var q = 0; q < m; q++) S[keptC[o + q]] += keptW[o + q]; }
      for(i = 0; i < n; i++){ En[i] = one(i); tot += En[i]; G[i] = cost ? cost(x[i], y[i]) : 0; }
      len = length(); val = -tot * P.worth + len * P.line; if(cost) for(i = 0; i < n; i++) val += G[i];
    }
    if(n === 0) return { full: true, turbs: [], value: 0, energy: 0, length: 0 };
    whole();
    // What a small wake costs in each direction, MWh: enough to tell a good place from a bad one
    var slope = new Float64Array(nd), z, sl = rss ? 0.01 : 0.05; for(d = 0; d < nd; d++) slope[d] = (F0.E[d * F0.NL] - energyAt(F0, d, sl)) / sl;
    var moves = o.moves == null ? 4000 * Math.max(4, P.free) : o.moves, best = val, bx = Float64Array.from(x), by = Float64Array.from(y);
    var span = P.span || 2000, hot = (o.heat == null ? 0.04 : o.heat) * F0.free * P.worth, cool = o.cool || 0.004, big = span / 4, acc = 0, seen = 0, heat0 = 1, every = Math.max(50, Math.round(moves / 60));
    if(P.free > 0) for(var mv = 0; mv < moves; mv++){
      if(mv % every === 0){
        if(o.tick) o.tick(mv / moves, best);
        if(o.stop && o.stop()) break;
        // Steps that are taken about one time in four are about the right length
        if(seen > 40){ big = clamp(big * (acc / seen > 0.25 ? 1.25 : 0.8), F0.D * 0.05, span / 2); acc = seen = 0; }
        // Rounding adds up over many moves: sum afresh now and then
        if(mv && mv % (every * 10) === 0) whole();
      }
      var t = mv / moves, heat = hot * Math.pow(cool, t / 0.85);
      // The last stretch only goes downhill, from the best places seen
      if(t >= 0.85){ if(heat0){ heat0 = 0; x.set(bx); y.set(by); whole(); big = F0.D * 0.5; } heat = 0; }
      i = nf + ((rnd() * P.free) | 0);
      var nxp, nyp, jump = rnd() < (o.jump == null ? 0.15 : o.jump) * (1 - t);
      if(jump){
        // Somewhere else altogether: the best of a few places, by the wakes it would stand in and cast
        var bw = Infinity, kj = o.look || 10;
        for(var tr = 0; tr < kj; tr++){
          pt = P.pick(rnd); if(!pt) break;
          if(clash(pt.x, pt.y, i, Ds[i], 1)) continue;
          var sw = 0;
          for(j = 0; j < n; j++) if(j !== i){ var mm = pair(i, j, pt.x, pt.y, x[j], y[j], newC, newW, 0); for(z = 0; z < mm; z++) sw += slope[newC[z] % nd] * newW[z]; }
          if(cost) sw += cost(pt.x, pt.y) / P.worth;
          if(sw < bw){ bw = sw; nxp = pt.x; nyp = pt.y; }
        }
        if(bw === Infinity) continue;
      }
      else {
        // One step in five is ten times shorter, to settle, or longer, to look past a neighbour
        var g0 = rnd(), g1 = Math.sqrt(-2 * Math.log(1 - rnd())) * big * (g0 < 0.1 ? 0.1 : g0 < 0.2 ? 4 : 1), g2 = 2 * Math.PI * rnd();
        nxp = x[i] + g1 * Math.cos(g2); nyp = y[i] + g1 * Math.sin(g2); seen++;
        if(!P.ok(nxp, nyp)){
          // Over the edge: stop at it. The best places are often along the boundary
          var a0 = 0, a1 = 1; for(var h = 0; h < 7; h++){ var am = (a0 + a1) / 2; if(P.ok(x[i] + (nxp - x[i]) * am, y[i] + (nyp - y[i]) * am)) a0 = am; else a1 = am; }
          if(a0 < 0.02) continue;
          nxp = x[i] + (nxp - x[i]) * a0; nyp = y[i] + (nyp - y[i]) * a0;
        }
      }
      if(clash(nxp, nyp, i, F[f[i]].D, 1)) continue;
      // What the move does to the energy of every turbine it touches
      var ox = x[i], oy = y[i], de = 0, c;
      stamp++; nc = 0;
      for(j = 0; j < n; j++) if(j !== i){
        var id = i > j ? i * n + j : j * n + i, kn = keptN[id], ko = id * WP, no = j * WP;
        for(z = 0; z < kn; z++) put(keptC[ko + z], -keptW[ko + z]);
        var nn = newN[j] = pair(i, j, nxp, nyp, x[j], y[j], newC, newW, no);
        for(z = 0; z < nn; z++) put(newC[no + z], newW[no + z]);
      }
      for(c = 0; c < nc; c++){ var at = cells[c], nw = S[at], ol = was[c]; if(nw !== ol){ var who = (at / nd) | 0, dr = at - who * nd, Fw = F[f[who]]; de += energyAt(Fw, dr, nw > 0 ? nw : 0) - energyAt(Fw, dr, ol > 0 ? ol : 0); } }
      var ng = cost ? cost(nxp, nyp) : 0, dv = -de * P.worth + ng - G[i];
      // A road can't shorten by more than the move itself, so most losing moves are known before it is measured
      var bar = heat > 0 ? -heat * Math.log(1 - rnd()) : 0, nl = len, yes = dv < bar;
      if(P.line){
        var gone = Math.sqrt((nxp - ox) * (nxp - ox) + (nyp - oy) * (nyp - oy));
        yes = dv - 3 * gone * P.line < bar;
        x[i] = nxp; y[i] = nyp;
        if(yes){ nl = length(); dv += (nl - len) * P.line; yes = dv < bar; }
      } else { x[i] = nxp; y[i] = nyp; }
      if(yes){
        tot += de; len = nl; val += dv; G[i] = ng;
        for(j = 0; j < n; j++) if(j !== i){ id = i > j ? i * n + j : j * n + i; ko = id * WP; no = j * WP; keptN[id] = newN[j]; for(z = 0; z < newN[j]; z++){ keptC[ko + z] = newC[no + z]; keptW[ko + z] = newW[no + z]; } }
        if(!jump) acc++;
        if(val < best - 1e-9){ best = val; bx.set(x); by.set(y); }
      } else { x[i] = ox; y[i] = oy; for(c = 0; c < nc; c++) S[cells[c]] = was[c]; }
    }
    x.set(bx); y.set(by); whole();
    return { full: true, turbs: listed(), value: val, energy: tot, length: len };
  };

  /* ── Straight rows ──
     The same land and the same sum, with the turbines on a grid: how far apart along a row, how far
     between rows, the way the rows point and where they start. */
  WF.rows = function(P, o){
    var rnd = WF.random(o.seed || 1), D = P.fields[P.f || 0].D, near = P.near || 3, box = P.box, best = null, tries = o.tries || 240;
    var cur = null;
    function lay(q){
      var c = Math.cos(q.dir * D2R), s = Math.sin(q.dir * D2R), cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2, R = Math.hypot(box.x1 - box.x0, box.y1 - box.y0) / 2, pts = [];
      for(var b = -Math.ceil(R / q.b) - 1; b * q.b <= R + q.b; b++) for(var a = -Math.ceil(R / q.a) - 1; a * q.a <= R + q.a; a++){
        var u = a * q.a + q.oa * q.a + (b & 1 ? q.lean * q.a : 0), v = b * q.b + q.ob * q.b, x = cx + u * s + v * c, y = cy + u * c - v * s;
        if(P.ok(x, y)) pts.push({ x: x, y: y });
      }
      return pts;
    }
    for(var t = 0; t < tries; t++){
      if(o.stop && o.stop()) break;
      if(o.tick && t % 10 === 0) o.tick(t / tries, best ? best.value : 0);
      var wide = t < tries / 2 || !cur, g = function(k, lo, hi, step){ return wide ? lo + rnd() * (hi - lo) : clamp(cur[k] + (rnd() - 0.5) * step, lo, hi); };
      var top = D * Math.max(near + 1, 12);
      var q = { a: g('a', near * D, top, D), b: g('b', near * D, top, D), dir: g('dir', 0, 180, 12), oa: g('oa', 0, 1, 0.3), ob: g('ob', 0, 1, 0.3), lean: rnd() < 0.5 ? 0 : 0.5 };
      var pts = lay(q);
      if(pts.length < P.free) continue;
      // Too many: leave out the ones farthest from the grid connection's side, a whole row end at a time
      var hub = P.hub && P.hub[0] || { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
      pts.sort(function(a, b){ return Math.hypot(a.x - hub.x, a.y - hub.y) - Math.hypot(b.x - hub.x, b.y - hub.y); });
      pts = pts.slice(0, P.free);
      var r = WF.search(Object.assign({}, P, { free: 0, near: 0.1, along: 0, fixed: (P.fixed || []).concat(pts.map(function(p){ return { x: p.x, y: p.y, f: P.f || 0 }; })) }), { seed: 1, moves: 0 });
      if(!best || r.value < best.value){ best = r; cur = q; best.rows = q; }
    }
    if(best){ var nf = (P.fixed || []).length; best.turbs.forEach(function(q, i){ q.fixed = i < nf; }); }
    return best || { full: false, fits: 0, turbs: [] };
  };

  /* ── NASA POWER's hourly wind, as one file for all the years ── */
  WF.POWER = { base: 'https://power.larc.nasa.gov/api/temporal/hourly/point', params: ['WS10M', 'WS50M', 'WD10M', 'WD50M', 'T2M', 'PS'], y0: 2012, y1: 2024 };
  WF.powerUrl = function(lat, lon, y0, y1){
    return WF.POWER.base + '?parameters=' + WF.POWER.params.join(',') + '&community=RE&longitude=' + (+lon).toFixed(3) + '&latitude=' + (+lat).toFixed(3) + '&start=' + (y0 || WF.POWER.y0) + '0101&end=' + (y1 || WF.POWER.y1) + '1231&format=CSV&time-standard=UTC';
  };
  // Into a record of whole hours, −1 where the source has none.
  WF.powerRead = function(text){
    var at = text.indexOf('YEAR,'), nl = text.indexOf('\n', at);
    if(at < 0) throw new Error('NASA POWER sent something that is not a table of hours.');
    var head = text.slice(at, nl).trim().split(','), col = {}, up = /Average for[^=]*=\s*(-?[\d.]+)/.exec(text.slice(0, at));
    head.forEach(function(h, i){ col[h] = i; });
    var rows = text.slice(nl + 1).split('\n'), n = 0, t0 = null, V = [], Lo = [], Dir = [], T = [], P = [];
    for(var i = 0; i < rows.length; i++){
      if(rows[i].length < 10) continue;
      var c = rows[i].split(',');
      if(t0 == null) t0 = Date.UTC(+c[0], +c[1] - 1, +c[2], +c[3]);
      var v = +c[col.WS50M], d = +c[col.WD50M], lo = +c[col.WS10M];
      V.push(v >= 0 ? v : -1); Dir.push(d >= 0 ? d % 360 : -1); Lo.push(lo >= 0 ? lo : -1); T.push(+c[col.T2M]); P.push(+c[col.PS]); n++;
    }
    if(!n) throw new Error('NASA POWER sent no hours for this place.');
    return { t0: t0, n: n, h: 50, hLo: 10, v: Float32Array.from(V), lo: Float32Array.from(Lo), dir: Float32Array.from(Dir), T: Float32Array.from(T), P: Float32Array.from(P), up: up ? +up[1] : null, src: 'NASA POWER' };
  };
  // A record in a quarter of the space, for a Quick Start's file and the browser's own store: steps of an eighth of a metre a second, 2 degrees, and one average for the air.
  WF.pack = function(rec){
    var n = rec.n, b = new Uint8Array(n * 3), i, sT = 0, sP = 0, k = 0;
    for(i = 0; i < n; i++){
      b[i] = rec.v[i] < 0 ? 255 : Math.min(254, Math.round(rec.v[i] * 8));
      b[n + i] = !rec.lo || rec.lo[i] < 0 ? 255 : Math.min(254, Math.round(rec.lo[i] * 8));
      b[2 * n + i] = rec.dir[i] < 0 ? 255 : Math.round(rec.dir[i] / 2) % 180;
      if(rec.Tm == null && rec.T && rec.P && rec.P[i] > 0){ sT += rec.T[i]; sP += rec.P[i]; k++; }
    }
    return { t0: rec.t0, n: n, h: rec.h, hLo: rec.hLo, T: k ? +(sT / k).toFixed(2) : null, P: k ? +(sP / k).toFixed(2) : null, src: rec.src, up: rec.up, bytes: b };
  };
  WF.unpack = function(q){
    var n = q.n, b = q.bytes, v = new Float32Array(n), lo = new Float32Array(n), dir = new Float32Array(n), any = false;
    for(var i = 0; i < n; i++){ v[i] = b[i] === 255 ? -1 : b[i] / 8; lo[i] = b[n + i] === 255 ? -1 : b[n + i] / 8; if(lo[i] >= 0) any = true; dir[i] = b[2 * n + i] === 255 ? -1 : b[2 * n + i] * 2; }
    return { t0: q.t0, n: n, h: q.h, hLo: q.hLo, v: v, lo: any ? lo : null, dir: dir, T: null, P: null, Tm: q.T, Pm: q.P, src: q.src, up: q.up };
  };

  /* ── The farm hour by hour ──
     The farm's output in every state (WF.score with matrix) read at each hour of the record, after the
     other losses and before the grid's limit. scale: what the typed average did to the record. */
  WF.hours = function(rec, wind, S, o){
    var st = S.states, nd = st.length, M = S.matrix, keep = 1 - (o.loss || 0), out = new Float32Array(rec.n), q = wind.scale || 1, dv = st[0].v[1] - st[0].v[0], nv = st[0].v.length, per = nd / wind.f.length, w = 360 / wind.f.length;
    for(var i = 0; i < rec.n; i++){
      var v = rec.v[i], d = rec.dir[i];
      if(v < 0 || d < 0){ out[i] = -1; continue; }
      var a = ((d + w / 2) % 360) / 360 * nd, k = Math.min(nd - 1, a | 0), fv = v * q / dv - 0.5, iv = Math.max(0, Math.min(nv - 2, Math.floor(fv))), tv = clamp(fv - iv, 0, 1), row = M[k];
      out[i] = (row[iv] * (1 - tv) + row[iv + 1] * tv) * keep;
    }
    return out;
  };

  return WF;
});
