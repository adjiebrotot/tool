/* Solar and wind from the weather, for the optimiser tools.

   The Capacity Expansion Planner and the ED/UC Simulator both offer a solar
   or wind farm's profile Based on location: NASA POWER's hourly weather at the
   farm, a year of it, turned into what the farm gives each hour as a share of
   its rating (AC, for solar). Only the place search's list touches the page
   (REW.placeField), so the Quick Starts' bake script and the audits load this
   file in Node too.

   ── A location, as the tools save it (keys frozen) ──
     lat, lon  degrees, north and east positive
     name      the place's name, as the search found it ('' for coordinates)
     yr        the weather year (absent: REW.YEAR0)
     tz        the clock: '' the time zone at the place (zone, once found, so
               a link opens on the same clock without looking it up), or a
               fixed offset from UTC in hours
     zone      the IANA zone found there, '' for none yet (the longitude's hour)
     solar:    trk  'fix' fixed and tilted toward the equator, '1ax' a single-
                    axis tracker (the default), '2ax' a dual-axis tracker
               tilt (fixed) degrees from flat, '' for the latitude's
               ilr  the DC:AC ratio, panels' rating over the inverters'
     wind:     hub  hub height, m
               ci, vr, co  the turbine's cut-in, rated and cut-out wind, m/s
   A value missing or out of range takes its default (REW.read).

   ── The weather ──
   One download a place and a weather year: NASA POWER's hourly point API
   (community RE, in UTC) from 31 December of the year before to 31 January
   of the year after, so a clock ahead of or behind UTC, and a horizon that
   runs into January, still has its hours. Each value is the mean over the
   hour its time stamp starts. -999 is NASA's mark for no value.
     ALLSKY_SFC_SW_DWN   sunlight on the ground (GHI), W/m²
     ALLSKY_SFC_SW_DIFF  its diffuse part (DHI); the beam is the rest
     T2M                 air at 2 m, °C
     WS10M, WS50M        wind at 10 m and at 50 m, m/s
     PS                  surface pressure, kPa

   ── Solar ──
   The sun's place every 10 minutes of the hour (NOAA's formulas) and the
   panels' angle at each, fixed or turned by the tracker. The hour's beam on
   the panels is the horizontal beam times the ratio of the two over the
   sunlit minutes (Duffie and Beckman's hourly Rb), with ASHRAE's incidence
   loss (b0 0.05); the sky by Hay and Davies; the ground at an albedo of 0.2.
   The cells' heat by Faiman's model (U0 25, U1 6.84, the wind at 10 m × 0.8),
   −0.35%/°C of power, 14% of DC losses and a 96% inverter (PVWatts's), and
   the DC:AC ratio clipped at the inverters' rating.
     '1ax'  the axis level and north-south, turning ±60° and backtracking at a
            ground cover ratio of 0.35 (pvlib's singleaxis)
     '2ax'  always facing the sun
     'fix'  facing the equator, tilted to the latitude unless tilt says

   ── Wind ──
   The wind at hub height from the one at 50 m, with each hour's own shear
   between 10 and 50 m (a power law, its exponent held from 0 to 0.6), and
   corrected to the air's density at the ground (IEC 61400-12-1, pitch
   controlled). Through the turbine's curve: nothing below cut-in, rising with
   the cube of the wind to rated, full to cut-out, nothing above. A farm's
   turbines do not all feel one wind, so the curve is smoothed with a Gaussian
   of 0.2 + 0.2 v m/s (Renewables.ninja's VWF defaults), and 15% is lost to
   wakes, outages and the electrical system (NREL's ATB puts a new farm's
   losses at 13% to 18%). */
(function(root){
  'use strict';
  var REW = root.REW = root.REW || {};
  var D2R = Math.PI / 180, HOUR = 3600000, DAY = 86400000;
  var own = Object.prototype.hasOwnProperty;

  REW.POWER = 'https://power.larc.nasa.gov/api/temporal/hourly/point';
  REW.PARAMS = ['ALLSKY_SFC_SW_DWN', 'ALLSKY_SFC_SW_DIFF', 'T2M', 'WS10M', 'WS50M', 'PS'];
  REW.FIRST_YEAR = 2001;
  // The weather year a saved location without one means (frozen).
  REW.YEAR0 = 2025;
  // The last whole year NASA POWER has sunlight for: its irradiance runs some months behind.
  REW.lastYear = function(now){ return Math.max(REW.YEAR0, new Date((now == null ? Date.now() : now) - 150 * DAY).getUTCFullYear() - 1); };
  REW.TRACKS = ['1ax', 'fix', '2ax'];
  REW.TRACK_LABEL = { '1ax': 'Single-axis tracker', fix: 'Fixed tilt', '2ax': 'Dual-axis tracker' };
  REW.DEF = { trk: '1ax', tilt: '', ilr: 1.3, hub: 100, ci: 3, vr: 11, co: 25 };
  // The model's fixed figures, said in each tool's What this assumes.
  REW.PV = { gcr: 0.35, maxAngle: 60, albedo: 0.2, b0: 0.05, gamma: -0.0035, loss: 0.14, inv: 0.96, u0: 25, u1: 6.84 };
  REW.WIND = { loss: 0.15, sd0: 0.2, sdV: 0.2, rho0: 1.225, maxShear: 0.6 };

  function num(v){ var x = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof x === 'number' && isFinite(x) ? x : NaN; }
  function clamp(v, lo, hi){ return Math.min(hi, Math.max(lo, v)); }
  function r(v, dp){ var k = Math.pow(10, dp); return Math.round(v * k) / k; }

  /* A location read back from anything: null if it has no place. kind 'pv'
     keeps the solar keys, 'wind' the wind's. Never throws. */
  REW.read = function(raw, kind){
    if(!raw || typeof raw !== 'object') return null;
    var lat = num(raw.lat), lon = num(raw.lon);
    if(isNaN(lat) || isNaN(lon) || Math.abs(lat) > 90) return null;
    lon = ((lon + 540) % 360) - 180;
    var o = { lat: r(clamp(lat, -89.9, 89.9), 4), lon: r(lon, 4) };
    o.name = typeof raw.name === 'string' ? raw.name.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80) : '';
    var yr = Math.round(num(raw.yr));
    o.yr = isNaN(yr) ? REW.YEAR0 : clamp(yr, REW.FIRST_YEAR, REW.lastYear());
    var tz = num(raw.tz);
    o.tz = raw.tz === '' || raw.tz == null || isNaN(tz) ? '' : r(clamp(tz, -12, 14), 2);
    o.zone = typeof raw.zone === 'string' && /^[A-Za-z_]+(\/[A-Za-z0-9_+\-]+){0,2}$/.test(raw.zone) ? raw.zone.slice(0, 40) : '';
    if(kind === 'wind'){
      o.hub = r(clamp(isNaN(num(raw.hub)) ? REW.DEF.hub : num(raw.hub), 10, 250), 1);
      o.ci = r(clamp(isNaN(num(raw.ci)) ? REW.DEF.ci : num(raw.ci), 0.5, 10), 2);
      o.vr = r(clamp(isNaN(num(raw.vr)) ? REW.DEF.vr : num(raw.vr), o.ci + 0.5, 30), 2);
      o.co = r(clamp(isNaN(num(raw.co)) ? REW.DEF.co : num(raw.co), o.vr + 0.5, 40), 2);
    } else {
      o.trk = REW.TRACKS.indexOf(raw.trk) >= 0 ? raw.trk : REW.DEF.trk;
      var tl = num(raw.tilt);
      o.tilt = raw.tilt === '' || raw.tilt == null || isNaN(tl) ? '' : r(clamp(tl, 0, 90), 1);
      o.ilr = r(clamp(isNaN(num(raw.ilr)) ? REW.DEF.ilr : num(raw.ilr), 0.8, 2.5), 3);
    }
    return o;
  };
  // Only what differs from the defaults, for the saved form.
  REW.compact = function(loc, kind){
    if(!loc) return null;
    var o = { lat: loc.lat, lon: loc.lon };
    if(loc.name) o.name = loc.name;
    if(loc.yr !== REW.YEAR0) o.yr = loc.yr;
    if(loc.tz !== '') o.tz = loc.tz;
    if(loc.zone) o.zone = loc.zone;
    (kind === 'wind' ? ['hub', 'ci', 'vr', 'co'] : ['trk', 'tilt', 'ilr']).forEach(function(k){ if(loc[k] !== REW.DEF[k]) o[k] = loc[k]; });
    return o;
  };
  // The tilt a fixed array takes: its own, else the latitude's.
  REW.tiltOf = function(loc){ return loc.tilt === '' ? Math.round(Math.min(60, Math.abs(loc.lat))) : loc.tilt; };
  // The key of the weather a location needs: its place and year.
  REW.key = function(loc){ return loc.lat.toFixed(3) + ',' + loc.lon.toFixed(3) + ',' + loc.yr; };
  // The key of everything that changes its hours, for knowing when they are out of date.
  REW.sig = function(loc, kind){ return JSON.stringify(REW.compact(loc, kind)); };

  /* ── The clock ──
     Every hour is kept in UTC and read on the location's clock: its zone
     (daylight saving included, through the browser's own zone data), a fixed
     offset, or with neither the longitude's hour. */
  var zoneFmt = {};
  function zoneShift(zone, t){
    var f = zoneFmt[zone] || (zoneFmt[zone] = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
    var o = {};
    f.formatToParts(t).forEach(function(x){ o[x.type] = x.value; });
    return Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour % 24, +o.minute, +o.second) - Math.floor(t / 1000) * 1000;
  }
  REW.zoneWorks = function(zone){ try { zoneShift(zone, 0); return true; } catch(e){ return false; } };
  // shift(t): how far the clock runs ahead of UTC at UTC time t, in ms.
  REW.clock = function(loc){
    if(loc.tz !== '' && isFinite(loc.tz)){ var k = loc.tz * HOUR; return { label: 'UTC' + (loc.tz < 0 ? '−' : '+') + fmtOff(Math.abs(loc.tz)), shift: function(){ return k; } }; }
    if(loc.zone && REW.zoneWorks(loc.zone)){
      var memo = {}, z = loc.zone;
      return { label: z.replace(/_/g, ' '), zone: z, shift: function(t){ var q = Math.floor(t / 900000); return q in memo ? memo[q] : (memo[q] = zoneShift(z, q * 900000)); } };
    }
    var h = clamp(Math.round(loc.lon / 15), -12, 14), m = h * HOUR;
    return { label: 'UTC' + (h < 0 ? '−' : '+') + Math.abs(h) + ', the longitude’s hour', shift: function(){ return m; } };
  };
  function fmtOff(h){ var w = Math.floor(h), mi = Math.round((h - w) * 60); return w + (mi ? ':' + (mi < 10 ? '0' : '') + mi : ''); }
  // A wall-clock time (as if it were UTC) to UTC.
  REW.toUtc = function(clock, L){ var o = clock.shift(L); o = clock.shift(L - o); return L - o; };

  /* ── The weather, fetched once a place and year ── */
  function ymd(ms){ var d = new Date(ms); return d.getUTCFullYear() + ('0' + (d.getUTCMonth() + 1)).slice(-2) + ('0' + d.getUTCDate()).slice(-2); }
  REW.span = function(yr){ return [Date.UTC(yr - 1, 11, 31), Date.UTC(yr + 1, 0, 31, 23)]; };
  REW.url = function(loc){
    var s = REW.span(loc.yr);
    return REW.POWER + '?parameters=' + REW.PARAMS.join(',') + '&community=RE&longitude=' + loc.lon.toFixed(3) + '&latitude=' + loc.lat.toFixed(3) +
      '&start=' + ymd(s[0]) + '&end=' + ymd(Math.min(s[1], Date.now() - DAY)) + '&format=JSON&time-standard=UTC';
  };
  var COLS = { G: 'ALLSKY_SFC_SW_DWN', F: 'ALLSKY_SFC_SW_DIFF', T: 'T2M', W10: 'WS10M', W50: 'WS50M', P: 'PS' };
  // NASA's answer as columns from t0, an hour apart; null where it has no value.
  REW.unpack = function(j){
    var p = j && j.properties && j.properties.parameter;
    if(!p || !p.T2M) throw new Error('NASA POWER sent no hourly weather for this place.');
    var keys = Object.keys(p.T2M).sort(), t0 = stamp(keys[0]), n = keys.length ? Math.round((stamp(keys[keys.length - 1]) - t0) / HOUR) + 1 : 0;
    var wx = { t0: t0, n: n };
    Object.keys(COLS).forEach(function(c){
      var col = p[COLS[c]] || {}, a = new Array(n);
      for(var i = 0; i < n; i++) a[i] = null;
      keys.forEach(function(k){ var v = col[k]; if(typeof v === 'number' && v > -998) a[Math.round((stamp(k) - t0) / HOUR)] = v; });
      wx[c] = a;
    });
    var g = j.geometry && j.geometry.coordinates;
    wx.elev = g && isFinite(g[2]) ? +g[2] : null;
    return wx;
  };
  function stamp(k){ return Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), +k.slice(8, 10)); }
  // Rounded for keeping: a tenth of a W/m² or a degree, a hundredth of a m/s or a kPa.
  REW.pack = function(wx){
    var o = { t0: wx.t0, n: wx.n, elev: wx.elev };
    Object.keys(COLS).forEach(function(c){ var dp = c === 'G' || c === 'F' || c === 'T' ? 1 : 2; o[c] = wx[c].map(function(v){ return v == null ? null : r(v, dp); }); });
    return o;
  };
  // Hours the year needs that NASA has no value for, sunlight or wind.
  REW.gaps = function(wx, loc, kind){
    var y0 = Date.UTC(loc.yr, 0, 1), y1 = Date.UTC(loc.yr + 1, 0, 1), cols = kind === 'wind' ? ['W50'] : ['G'], n = 0;
    for(var i = 0; i < wx.n; i++){
      var t = wx.t0 + i * HOUR;
      if(t < y0 || t >= y1) continue;
      for(var c = 0; c < cols.length; c++) if(wx[cols[c]][i] == null){ n++; break; }
    }
    return n;
  };

  var mem = {}, busy = {}, KEEP = 'abt:rew:wx', KEEP_N = 3;
  function kept(key){
    try { var a = JSON.parse(localStorage.getItem(KEEP) || '[]'); for(var i = 0; i < a.length; i++) if(a[i] && a[i].key === key && a[i].wx) return a[i].wx; } catch(e){}
    return null;
  }
  function keep(key, wx){
    try {
      var a = JSON.parse(localStorage.getItem(KEEP) || '[]').filter(function(x){ return x && x.key !== key; });
      a.unshift({ key: key, wx: wx });
      localStorage.setItem(KEEP, JSON.stringify(a.slice(0, KEEP_N)));
    } catch(e){
      try { localStorage.setItem(KEEP, JSON.stringify([{ key: key, wx: wx }])); } catch(e2){}
    }
  }
  // The weather already here (this visit, or kept from the last few), without asking NASA.
  REW.have = function(loc){
    var key = REW.key(loc);
    if(mem[key]) return mem[key];
    var k = kept(key);
    if(k){ mem[key] = k; return k; }
    return null;
  };
  // Weather given ahead (a Quick Start's, baked), used as if it had been fetched.
  REW.give = function(loc, wx){ mem[REW.key(loc)] = wx; };
  REW.weather = function(loc, fetchFn){
    var key = REW.key(loc), got = REW.have(loc);
    if(got) return Promise.resolve(got);
    if(busy[key]) return busy[key];
    var f = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    if(!f) return Promise.reject(new Error('No way to reach NASA POWER here.'));
    // NASA can take half a minute for a year of hours; past a minute and a half it is not coming.
    var ab = typeof AbortController !== 'undefined' && !fetchFn ? new AbortController() : null, timer = ab ? setTimeout(function(){ ab.abort(); }, 90000) : null;
    busy[key] = f(REW.url(loc), ab ? { signal: ab.signal } : undefined).then(function(res){
      return res.json().catch(function(){ return null; }).then(function(j){
        if(!res.ok){
          var why = j && (j.messages || j.message || j.detail || j.errors);
          throw new Error('NASA POWER answered ' + res.status + (why ? ': ' + String(Array.isArray(why) ? why.join(' ') : typeof why === 'object' ? JSON.stringify(why) : why).slice(0, 200) : '.'));
        }
        var wx = REW.pack(REW.unpack(j));
        mem[key] = wx; keep(key, wx);
        return wx;
      });
    }, function(){ throw new Error('NASA POWER did not answer. Check the connection, or try again in a minute.'); });
    busy[key].then(function(){ delete busy[key]; clearTimeout(timer); }, function(){ delete busy[key]; clearTimeout(timer); });
    return busy[key];
  };

  /* ── The sun (NOAA's general solar position formulas) ──
     At UTC time t: the cosine of its zenith, its azimuth from north, clockwise,
     in radians, and the sunlight above the air, W/m². */
  function sun(t, lat, lon){
    var d = new Date(t), y0 = Date.UTC(d.getUTCFullYear(), 0, 1), doy = Math.floor((t - y0) / DAY);
    var hr = (t - y0 - doy * DAY) / HOUR, ny = (Date.UTC(d.getUTCFullYear() + 1, 0, 1) - y0) / DAY;
    var g = 2 * Math.PI / ny * (doy + (hr - 12) / 24);
    var eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    var dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    var ha = ((hr * 60 + eq + 4 * lon) / 4 - 180) * D2R, ph = lat * D2R;
    var cz = Math.sin(ph) * Math.sin(dec) + Math.cos(ph) * Math.cos(dec) * Math.cos(ha);
    var az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(ph) - Math.tan(dec) * Math.cos(ph)) + Math.PI;
    var i0 = 1361 * (1.00011 + 0.034221 * Math.cos(g) + 0.00128 * Math.sin(g) + 0.000719 * Math.cos(2 * g) + 0.000077 * Math.sin(2 * g));
    return { cz: clamp(cz, -1, 1), az: az, i0: i0 };
  }
  REW.sun = sun;
  // The panels' tilt and the cosine of the sun's angle on them, for a tracker turned to face it.
  function track1(s, P){
    var sz = Math.sqrt(Math.max(0, 1 - s.cz * s.cz)), se = sz * Math.sin(s.az);
    var th = Math.atan2(se, s.cz), t = Math.cos(th) / P.gcr;
    if(t < 1) th -= (th > 0 ? 1 : -1) * Math.acos(t);           // backtracking
    var lim = P.maxAngle * D2R;
    th = clamp(th, -lim, lim);
    return { tilt: Math.abs(th), ca: Math.sin(th) * se + Math.cos(th) * s.cz };
  }
  function iam(ca, b0){ return ca <= 0.05 ? 0 : Math.max(0, 1 - b0 * (1 / ca - 1)); }
  // Erbs: the diffuse share of sunlight from the clearness, when NASA has no split.
  function erbs(kt){ return kt <= 0.22 ? 1 - 0.09 * kt : kt <= 0.8 ? 0.9511 - 0.1604 * kt + 4.388 * kt * kt - 16.638 * Math.pow(kt, 3) + 12.336 * Math.pow(kt, 4) : 0.165; }

  // A solar farm's AC output as a share of its rating, every hour of the weather (NaN where it has none).
  REW.solar = function(wx, loc){
    var P = REW.PV, n = wx.n, out = new Array(n), lat = loc.lat, lon = loc.lon, trk = loc.trk || REW.DEF.trk, ilr = loc.ilr || REW.DEF.ilr;
    var tiltF = REW.tiltOf(Object.assign({ tilt: '' }, loc)) * D2R, azF = lat >= 0 ? Math.PI : 0, rest = trk === 'fix' ? tiltF : 0;
    for(var i = 0; i < n; i++){
      var G = wx.G[i];
      if(G == null){ out[i] = NaN; continue; }
      if(!(G > 0)){ out[i] = 0; continue; }
      var t = wx.t0 + i * HOUR, sCz = 0, sB = 0, sR = 0, sSky = 0, sGnd = 0, up = 0, i0 = 1361;
      for(var k = 0; k < 6; k++){
        var s = sun(t + (5 + 10 * k) * 60000, lat, lon);
        i0 = s.i0;
        if(s.cz <= 0) continue;
        var tilt, ca;
        if(trk === '1ax'){ var q = track1(s, P); tilt = q.tilt; ca = q.ca; }
        else if(trk === '2ax'){ tilt = Math.acos(s.cz); ca = 1; }
        else { tilt = tiltF; ca = Math.cos(tiltF) * s.cz + Math.sin(tiltF) * Math.sqrt(1 - s.cz * s.cz) * Math.cos(s.az - azF); }
        up++; sCz += s.cz;
        if(ca > 0){ sR += ca; sB += ca * iam(ca, P.b0); }
        sSky += (1 + Math.cos(tilt)) / 2; sGnd += (1 - Math.cos(tilt)) / 2;
      }
      var poa;
      if(!up || sCz < 0.02){
        // Twilight in the hour's mean: all of it diffuse, on the panels at rest.
        poa = G * ((1 + Math.cos(rest)) / 2 + P.albedo * (1 - Math.cos(rest)) / 2);
      } else {
        var cz = sCz / 6, F = wx.F[i];
        if(F == null) F = G * erbs(clamp(G / (i0 * cz), 0, 1));
        F = clamp(F, 0, G);
        var Bh = G - F, rb = Math.min(sR / sCz, 10), ai = clamp(Bh / (i0 * cz), 0, 1);
        poa = Bh * Math.min(sB / sCz, 10) + F * (ai * rb + (1 - ai) * sSky / up) + G * P.albedo * sGnd / up;
      }
      var ws = wx.W10[i] == null ? 1 : wx.W10[i] * 0.8, Ta = wx.T[i] == null ? 25 : wx.T[i];
      var Tc = Ta + poa / (P.u0 + P.u1 * ws);
      var pdc = ilr * poa / 1000 * (1 + P.gamma * (Tc - 25)) * (1 - P.loss);
      out[i] = clamp(pdc * P.inv, 0, 1);
    }
    return out;
  };

  /* ── Wind ── */
  // The turbine's own curve, as a share of its rating at wind v.
  REW.turbine = function(loc, v){
    if(v < loc.ci || v > loc.co) return 0;
    if(v >= loc.vr) return 1;
    var a = loc.ci * loc.ci * loc.ci;
    return (v * v * v - a) / (loc.vr * loc.vr * loc.vr - a);
  };
  // The farm's curve, smoothed, every 0.1 m/s from 0 to 40.
  var curves = {};
  REW.farmCurve = function(loc){
    var key = [loc.ci, loc.vr, loc.co].join(',');
    if(curves[key]) return curves[key];
    var W = REW.WIND, out = new Array(401);
    for(var j = 0; j <= 400; j++){
      var v = j / 10, sd = W.sd0 + W.sdV * v, s = 0, du = 0.05;
      for(var u = Math.max(0, v - 4 * sd); u <= v + 4 * sd; u += du){
        var z = (u - v) / sd;
        s += REW.turbine(loc, u) * Math.exp(-0.5 * z * z) * du;
      }
      out[j] = s / (sd * Math.sqrt(2 * Math.PI));
    }
    return (curves[key] = out);
  };
  REW.farmAt = function(curve, v){
    if(!(v > 0)) return 0;
    var x = v * 10, j = Math.floor(x);
    if(j >= 400) return curve[400];
    return curve[j] + (curve[j + 1] - curve[j]) * (x - j);
  };
  // The wind at hub height, density corrected, every hour (NaN where it has none).
  REW.hubWind = function(wx, loc){
    var W = REW.WIND, n = wx.n, out = new Array(n), hub = loc.hub || REW.DEF.hub, ln5 = Math.log(5);
    for(var i = 0; i < n; i++){
      var w50 = wx.W50[i], w10 = wx.W10[i];
      if(w50 == null){ out[i] = NaN; continue; }
      var a = w10 != null && w10 > 0.5 && w50 > 0.5 ? clamp(Math.log(w50 / w10) / ln5, 0, W.maxShear) : 1 / 7;
      var v = w50 * Math.pow(hub / 50, a);
      var T = wx.T[i], P = wx.P[i];
      if(T != null && P != null) v *= Math.cbrt(P * 1000 / (287.05 * (T + 273.15)) / W.rho0);
      out[i] = v;
    }
    return out;
  };
  REW.wind = function(wx, loc){
    var curve = REW.farmCurve(loc), v = REW.hubWind(wx, loc), keepShare = 1 - REW.WIND.loss;
    return v.map(function(x){ return isNaN(x) ? NaN : REW.farmAt(curve, x) * keepShare; });
  };
  REW.output = function(wx, loc, kind){ return kind === 'wind' ? REW.wind(wx, loc) : REW.solar(wx, loc); };
  /* How often each wind blows at the hub over the weather year: the share of
     its hours in each 1 m/s from 0, for the curve's drawing. */
  REW.windShare = function(wx, loc){
    var v = REW.hubWind(wx, loc), y0 = Date.UTC(loc.yr, 0, 1), y1 = Date.UTC(loc.yr + 1, 0, 1), bins = [], n = 0;
    for(var i = 0; i < wx.n; i++){
      var t = wx.t0 + i * HOUR;
      if(t < y0 || t >= y1 || isNaN(v[i])) continue;
      var b = Math.min(39, Math.floor(v[i]));
      while(bins.length <= b) bins.push(0);
      bins[b]++; n++;
    }
    return bins.map(function(c){ return n ? c / n : 0; });
  };

  /* The power curve drawn as the tools draw a profile's line (their .prof-line
     classes, viewBox -8 -6 256 62): wind from 0 along the bottom, output as a
     share of the rating up the side, the turbine's curve dashed and the farm's,
     smoothed and after its losses, solid. share, if given, is REW.windShare's,
     as faint bars of how often each wind blows. at is a wind to read off. */
  REW.curveTop = function(loc){ return Math.min(40, Math.max(20, Math.ceil((loc.co + 3) / 5) * 5)); };
  REW.curveSvg = function(loc, share, at){
    var top = REW.curveTop(loc), X = function(v){ return v / top * 240; }, Y = function(f){ return 42 - Math.max(0, Math.min(1, f)) * 38; };
    var curve = REW.farmCurve(loc), keepShare = 1 - REW.WIND.loss, s = '<rect x="-8" y="-6" width="256" height="62" fill="transparent"/>', d = '', t = '', v;
    if(share && share.length){
      var most = Math.max.apply(null, share) || 1;
      share.forEach(function(c, b){ if(b < top && c > 0) s += '<rect class="pl-area" x="' + X(b).toFixed(1) + '" y="' + (42 - c / most * 18).toFixed(1) + '" width="' + (X(1) - 0.6).toFixed(1) + '" height="' + (c / most * 18).toFixed(1) + '"/>'; });
    }
    for(v = 0; v <= top + 1e-9; v += 0.25){
      d += (d ? 'L' : 'M') + X(v).toFixed(1) + ' ' + Y(REW.farmAt(curve, v) * keepShare).toFixed(1);
      t += (t ? 'L' : 'M') + X(v).toFixed(1) + ' ' + Y(REW.turbine(loc, v)).toFixed(1);
    }
    s += '<path class="pb-ref" d="M0 ' + Y(1).toFixed(1) + 'H240"/><path class="pb-ref lc-turb" d="' + t + '"/><path class="pl" d="' + d + '"/><path class="pb-axis" d="M0 42.5H240"/>';
    for(v = 0; v <= top; v += 5) s += '<text class="pb-t" x="' + X(v).toFixed(1) + '" y="52" text-anchor="' + (v ? v === top ? 'end' : 'middle' : 'start') + '">' + v + (v === top ? ' m/s' : '') + '</text>';
    s += '<text class="pb-t" x="0" y="' + (Y(1) - 2).toFixed(1) + '">100%</text>';
    if(at != null && isFinite(at) && at >= 0 && at <= top){
      var f = REW.farmAt(curve, at) * keepShare, b = Math.floor(at);
      s += '<circle class="pl-dot" cx="' + X(at).toFixed(1) + '" cy="' + Y(f).toFixed(1) + '" r="2.4"/><text class="pb-v" x="' + Math.max(70, Math.min(170, X(at))).toFixed(1) + '" y="0" text-anchor="middle">' +
        String(at) + ' m/s  ' + Math.round(f * 100) + '%' + (share && share[b] != null ? ', ' + (share[b] * 100).toFixed(share[b] < 0.1 ? 1 : 0) + '% of hours' : '') + '</text>';
    }
    return s;
  };
  // The wind under x, in the drawing's units.
  REW.curveAt = function(loc, x){ return Math.round(Math.max(0, Math.min(240, x)) / 240 * REW.curveTop(loc) * 2) / 2; };

  /* ── On the location's clock ──
     n hours from wall-clock time L0 (ms, as if UTC): each the share of the
     UTC hours under it, so a clock half an hour off UTC takes half of each. An
     hour with no weather borrows the same hour a day before or after. */
  REW.local = function(wx, out, clock, L0, n){
    var v = new Array(n), miss = 0;
    var at = function(i){ return i >= 0 && i < wx.n && !isNaN(out[i]) ? out[i] : NaN; };
    for(var j = 0; j < n; j++){
      var u = REW.toUtc(clock, L0 + j * HOUR), x = (u - wx.t0) / HOUR, i = Math.floor(x + 1e-9), f = x - i;
      var a = at(i), b = f > 1e-6 ? at(i + 1) : a;
      for(var d = 1; d <= 7 && (isNaN(a) || isNaN(b)); d++){
        if(isNaN(a)) a = !isNaN(at(i - 24 * d)) ? at(i - 24 * d) : at(i + 24 * d);
        if(isNaN(b)) b = !isNaN(at(i + 1 - 24 * d)) ? at(i + 1 - 24 * d) : at(i + 1 + 24 * d);
      }
      if(isNaN(a) || isNaN(b)){ miss++; v[j] = 0; continue; }
      v[j] = (1 - f) * a + f * b;
    }
    return { v: v, miss: miss };
  };
  // The weather year's hours on the location's clock, 1 January 00:00 to 31 December 24:00.
  REW.year = function(wx, loc, kind){
    var out = REW.output(wx, loc, kind), y0 = Date.UTC(loc.yr, 0, 1), n = Math.round((Date.UTC(loc.yr + 1, 0, 1) - y0) / HOUR);
    var got = REW.local(wx, out, REW.clock(loc), y0, n);
    got.days = n / 24; got.y0 = y0;
    return got;
  };
  // The mean of a run of shares.
  REW.mean = function(a){ var s = 0; for(var i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : 0; };

  /* ── Finding the place ──
     A typed latitude and longitude, or a name searched with Photon
     (OpenStreetMap's, as the Dynamic Line Rating Simulator does), and the
     time zone there from the World Clock's map of zones, fetched the first
     time a place needs one. */
  var COORD = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*°?\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*$/;
  REW.parseCoord = function(s){
    var m = COORD.exec(String(s || ''));
    if(!m) return null;
    var lat = +m[1], lon = +m[2];
    return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? [lat, lon] : null;
  };
  REW.coordText = function(lat, lon){ return lat.toFixed(4) + ', ' + lon.toFixed(4); };
  function distanceKm(a, b){
    var p1 = a.lat * D2R, p2 = b.lat * D2R, dp = p2 - p1, dl = (b.lon - a.lon) * D2R;
    var h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  var PHOTON = 'https://photon.komoot.io/api/';
  var KIND_W = { country: 6, state: 5.2, city: 5, county: 4, town: 4.2, district: 3.4, village: 3.2, suburb: 3, locality: 2.6, hamlet: 2.4, island: 3.2, substation: 3.4, plant: 3.6, airport: 3.4, aerodrome: 3.4 };
  function kindOf(pr){
    if(pr.osm_key === 'power') return pr.osm_value === 'substation' ? 'substation' : pr.osm_value === 'plant' ? 'plant' : 'power';
    if(pr.osm_key === 'aeroway' || pr.osm_key === 'place') return pr.osm_value;
    return pr.type || pr.osm_value || '';
  }
  REW.search = function(q, bias, signal){
    var url = PHOTON + '?limit=10&lang=en&q=' + encodeURIComponent(q);
    if(bias) url += '&lat=' + bias.lat.toFixed(3) + '&lon=' + bias.lon.toFixed(3) + '&zoom=6&location_bias_scale=0.3';
    return fetch(url, { signal: signal }).then(function(res){
      if(!res.ok) throw new Error('Place search answered ' + res.status);
      return res.json();
    }).then(function(fc){
      var ql = q.trim().toLowerCase(), seen = {}, out = [];
      ((fc && fc.features) || []).forEach(function(f, i){
        var pr = f.properties || {}, g = f.geometry && f.geometry.coordinates;
        if(!g || !pr.name) return;
        var lat = +g[1], lon = +g[0], kind = kindOf(pr);
        var small = kind !== 'country' && kind !== 'state' && kind !== 'city' && kind !== 'county';
        var where = [small ? pr.district || pr.locality : '', pr.city || pr.county, pr.state, pr.country].filter(function(x, j, all){ return x && x !== pr.name && all.indexOf(x) === j; });
        var key = (pr.name + '|' + where.join('|')).toLowerCase();
        if(seen[key] && distanceKm(seen[key], { lat: lat, lon: lon }) < 15) return;
        seen[key] = { lat: lat, lon: lon };
        var nl = pr.name.toLowerCase();
        var score = (KIND_W[kind] || 1.5) - 0.25 * i + (nl === ql ? 2 : nl.indexOf(ql) === 0 ? 1.5 : nl.indexOf(ql) >= 0 ? 0.5 : 0);
        if(bias) score -= 0.8 * Math.log10(1 + distanceKm(bias, { lat: lat, lon: lon }) / 50);
        var kl = kind === 'substation' ? 'Substation' : kind === 'plant' ? 'Power station' : '';
        out.push({ lat: lat, lon: lon, main: pr.name, sub: (kl ? kl + ' · ' : '') + where.join(', '), name: [pr.name].concat(where.slice(-2)).join(', '), score: score });
      });
      out.sort(function(a, b){ return b.score - a.score; });
      return out.slice(0, 6);
    });
  };

  var zoneMap = null, zoneAt = {};
  function buildZones(topo){
    var sx = topo.transform.scale[0], sy = topo.transform.scale[1], tx = topo.transform.translate[0], ty = topo.transform.translate[1];
    var arcs = topo.arcs.map(function(arc){
      var o = new Float64Array(arc.length * 2), x = 0, y = 0;
      for(var i = 0; i < arc.length; i++){ x += arc[i][0]; y += arc[i][1]; o[2 * i] = x * sx + tx; o[2 * i + 1] = y * sy + ty; }
      return o;
    });
    var ring = function(rg){
      var pts = [];
      rg.forEach(function(i, j){
        var a = arcs[i < 0 ? ~i : i], n = a.length / 2, q;
        if(i >= 0) for(q = j ? 1 : 0; q < n; q++) pts.push(a[2 * q], a[2 * q + 1]);
        else for(q = n - (j ? 2 : 1); q >= 0; q--) pts.push(a[2 * q], a[2 * q + 1]);
      });
      return pts;
    };
    var aliases = (topo.meta && topo.meta.aliases) || {};
    return topo.objects.zones.geometries.map(function(g){
      var polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [], rings = [], box = [Infinity, Infinity, -Infinity, -Infinity];
      polys.forEach(function(poly){ poly.forEach(function(rg){
        var pts = ring(rg);
        for(var i = 0; i < pts.length; i += 2){ box[0] = Math.min(box[0], pts[i]); box[1] = Math.min(box[1], pts[i + 1]); box[2] = Math.max(box[2], pts[i]); box[3] = Math.max(box[3], pts[i + 1]); }
        rings.push(pts);
      }); });
      // A browser too old for a renamed zone (Europe/Kyiv) still knows it by its old name.
      var id = g.properties.id;
      if(!REW.zoneWorks(id)) id = Object.keys(aliases).filter(function(old){ return aliases[old] === id && REW.zoneWorks(old); })[0] || '';
      return { id: id, rings: rings, box: box, area: (box[2] - box[0]) * (box[3] - box[1]) };
    }).filter(function(z){ return z.id && z.rings.length; });
  }
  function inRing(pts, x, y){
    var c = false;
    for(var i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2){
      var xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
      if((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  REW.zoneIn = function(list, lat, lon){
    var best = null;
    list.forEach(function(z){
      if(lon < z.box[0] || lon > z.box[2] || lat < z.box[1] || lat > z.box[3]) return;
      var inside = false;
      z.rings.forEach(function(rg){ if(inRing(rg, lon, lat)) inside = !inside; });
      if(inside && (!best || z.area < best.area)) best = z;
    });
    return best ? best.id : '';
  };
  REW.buildZones = buildZones;
  // The zone already found at a place: a string, or undefined until it is looked up.
  REW.zoneCached = function(lat, lon){ var k = lat.toFixed(3) + ',' + lon.toFixed(3); return own.call(zoneAt, k) ? zoneAt[k] : undefined; };
  // The zone at a place, '' at sea or when the map will not load. url: the World Clock's zones.json.
  REW.findZone = function(lat, lon, url){
    var k = lat.toFixed(3) + ',' + lon.toFixed(3);
    if(own.call(zoneAt, k)) return Promise.resolve(zoneAt[k]);
    if(!zoneMap) zoneMap = fetch(url || '../worldclock/zones.json').then(function(res){ if(!res.ok) throw new Error(res.status); return res.json(); })
      .then(buildZones, function(){ zoneMap = null; return null; });
    return zoneMap.then(function(list){ return (zoneAt[k] = list ? REW.zoneIn(list, lat, lon) : ''); });
  };

  /* ── The place field: a text box that takes a name or coordinates ──
     A list of places as the reader types (the site's .combo-list), Enter or
     a pick to choose; onPick({ lat, lon, name }) gets the place. */
  REW.placeField = function(input, list, onPick, bias){
    if(!input || !list || input.__rew) return;
    input.__rew = true;
    var shown = null, timer = 0, seq = 0, ctl = null;
    function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function hide(){ list.hidden = true; list.innerHTML = ''; shown = null; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
    function mark(){
      Array.prototype.forEach.call(list.children, function(o, i){ var on = shown && i === shown.at; o.classList.toggle('focused', on); o.setAttribute('aria-selected', String(on)); });
      if(shown && shown.at >= 0) input.setAttribute('aria-activedescendant', list.id + '-' + shown.at); else input.removeAttribute('aria-activedescendant');
    }
    function show(items){
      shown = { list: items, at: 0 };
      list.innerHTML = items.map(function(x, i){
        return '<div class="combo-opt" role="option" id="' + list.id + '-' + i + '" data-i="' + i + '"><span class="combo-text"><span class="combo-main">' + esc(x.main) + '</span>' +
          (x.sub ? '<span class="combo-sub">' + esc(x.sub) + '</span>' : '') + '</span></div>';
      }).join('');
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      mark();
    }
    function empty(msg){ shown = null; list.innerHTML = '<div class="combo-empty">' + esc(msg) + '</div>'; list.hidden = false; }
    function pick(x){ hide(); onPick({ lat: x.lat, lon: x.lon, name: x.name || '' }); }
    function choose(){
      var raw = input.value.trim(), c = REW.parseCoord(raw);
      if(shown && shown.list.length && !list.hidden){ pick(shown.list[Math.max(0, shown.at)]); return; }
      if(c){ pick({ lat: c[0], lon: c[1], name: '' }); return; }
      if(raw.length >= 2) find(raw, true);
    }
    function find(raw, take){
      if(ctl) ctl.abort();
      ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var my = ++seq;
      REW.search(raw, typeof bias === 'function' ? bias() : null, ctl && ctl.signal).then(function(items){
        if(my !== seq || input.value.trim() !== raw) return;
        if(!items.length){ empty('No place found. Keep typing, or give a latitude and longitude.'); return; }
        if(take) pick(items[0]); else if(document.activeElement === input) show(items);
      }, function(e){ if(!e || e.name !== 'AbortError') empty('The place search did not answer. A latitude and longitude still work.'); });
    }
    input.addEventListener('input', function(){
      clearTimeout(timer);
      var raw = input.value.trim();
      if(raw.length < 2 || REW.parseCoord(raw)){ hide(); return; }
      timer = setTimeout(function(){ find(raw, false); }, 250);
    });
    input.addEventListener('keydown', function(ev){
      if(ev.key === 'ArrowDown' || ev.key === 'ArrowUp'){
        if(!shown || list.hidden) return;
        ev.preventDefault();
        var n = shown.list.length;
        shown.at = (shown.at + (ev.key === 'ArrowDown' ? 1 : -1) + n) % n;
        mark();
      } else if(ev.key === 'Enter'){ ev.preventDefault(); choose(); }
      else if(ev.key === 'Escape' && !list.hidden){ ev.preventDefault(); hide(); }
    });
    input.addEventListener('blur', function(){ setTimeout(hide, 150); });
    list.addEventListener('mousedown', function(ev){
      var o = ev.target.closest && ev.target.closest('[data-i]');
      if(!o || !shown) return;
      ev.preventDefault();
      pick(shown.list[+o.getAttribute('data-i')]);
    });
    return { choose: choose, hide: hide };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
