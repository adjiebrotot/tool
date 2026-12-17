/* DCA Scenario Explorer: money (both pages, simulator and portfolio)

   What a run is counted in and what that money buys over time:

     - The base currency. Every price is converted into it at the day's
       exchange rate, so an Australian buying SPY pays in Australian dollars
       and sees the dollar's moves in the result. A ticker's own currency comes
       from the Worker (Yahoo's meta.currency, newer deployments), else from its
       exchange suffix (.AX is AUD, .L is pence), else the reader's choice in
       the asset list. Pence, cents and agorot (GBp, ZAc, ILA) are a hundredth
       of their currency.
     - Consumer prices, for Adjust for Inflation: a monthly CPI per country,
       read between months on a straight line in log terms, so a day's figure
       sits between its two months.

   Where the numbers come from, all fetched straight from the browser (each
   answers with Access-Control-Allow-Origin: *, no key, no proxy):

     Exchange rates  api.frankfurter.dev/v1  the ECB's daily reference rates,
                                             30 currencies, from 1999 (fast)
                     api.frankfurter.dev/v2  the same service with 130 central
                                             banks behind it, for every other
                                             currency and for the years before
                                             the ECB's series begin
     Consumer prices api.imf.org (SDMX 3.0)  the IMF's CPI dataset, monthly,
                                             quarterly where a country only
                                             publishes quarters (Australia,
                                             New Zealand)
                     ec.europa.eu/eurostat   the euro area's HICP, which the
                                             IMF does not carry

   Each answer is kept in localStorage (dca_fx_v1, dca_cpi_v1), so a rerun
   costs nothing, and rates are topped up at the tail as days pass. When a
   source is down the last answer kept is used, however old; with nothing
   kept, money-data.json beside this file (monthly rates and CPI, written by
   _build/build-money.mjs) stands in, and the run says so. */
(function(global){
  'use strict';

  /* ── What a reader can pick ─────────────────────────────────────────── */
  // code, name, how an amount is written, the CPI series Auto picks for it.
  var BASES = [
    ['USD','US dollar','$','USA'],
    ['EUR','Euro','€','EA'],
    ['GBP','British pound','£','GBR'],
    ['JPY','Japanese yen','¥','JPN'],
    ['AUD','Australian dollar','A$','AUS'],
    ['CAD','Canadian dollar','C$','CAN'],
    ['CHF','Swiss franc','CHF ','CHE'],
    ['CNY','Chinese yuan','CN¥','CHN'],
    ['HKD','Hong Kong dollar','HK$','HKG'],
    ['SGD','Singapore dollar','S$','SGP'],
    ['NZD','New Zealand dollar','NZ$','NZL'],
    ['IDR','Indonesian rupiah','Rp','IDN'],
    ['MYR','Malaysian ringgit','RM','MYS'],
    ['THB','Thai baht','฿','THA'],
    ['PHP','Philippine peso','₱','PHL'],
    ['VND','Vietnamese dong','₫','VNM'],
    ['INR','Indian rupee','₹','IND'],
    ['PKR','Pakistani rupee','Rs ','PAK'],
    ['LKR','Sri Lankan rupee','Rs ','LKA'],
    ['NPR','Nepalese rupee','Rs ','NPL'],
    ['KRW','South Korean won','₩','KOR'],
    ['SEK','Swedish krona','SEK ','SWE'],
    ['NOK','Norwegian krone','NOK ','NOR'],
    ['DKK','Danish krone','DKK ','DNK'],
    ['ISK','Icelandic króna','ISK ','ISL'],
    ['PLN','Polish złoty','zł','POL'],
    ['CZK','Czech koruna','Kč','CZE'],
    ['HUF','Hungarian forint','Ft','HUN'],
    ['TRY','Turkish lira','₺','TUR'],
    ['RUB','Russian ruble','₽','RUS'],
    ['ILS','Israeli shekel','₪','ISR'],
    ['ZAR','South African rand','R','ZAF'],
    ['BRL','Brazilian real','R$','BRA'],
    ['MXN','Mexican peso','MX$','MEX'],
    ['NGN','Nigerian naira','₦','NGA'],
    ['AED','UAE dirham','Dh','ARE']
  ];
  var BASE = {};
  BASES.forEach(function(b){ BASE[b[0]] = { code:b[0], name:b[1], prefix:b[2], area:b[3] }; });

  // CPI series: the IMF's country codes, and EA for the euro area (Eurostat).
  var AREAS = [
    ['EA','Euro area'], ['ARE','United Arab Emirates'], ['AUS','Australia'], ['AUT','Austria'],
    ['BEL','Belgium'], ['BRA','Brazil'], ['CAN','Canada'], ['CHE','Switzerland'], ['CHN','China'],
    ['CZE','Czechia'], ['DEU','Germany'], ['DNK','Denmark'], ['ESP','Spain'], ['FIN','Finland'],
    ['FRA','France'], ['GBR','United Kingdom'], ['GRC','Greece'], ['HKG','Hong Kong'],
    ['HUN','Hungary'], ['IDN','Indonesia'], ['IND','India'], ['IRL','Ireland'], ['ISL','Iceland'],
    ['ISR','Israel'], ['ITA','Italy'], ['JPN','Japan'], ['KOR','South Korea'], ['LKA','Sri Lanka'],
    ['MEX','Mexico'], ['MYS','Malaysia'], ['NGA','Nigeria'], ['NLD','Netherlands'], ['NOR','Norway'],
    ['NPL','Nepal'], ['NZL','New Zealand'], ['PAK','Pakistan'], ['PHL','Philippines'], ['POL','Poland'],
    ['PRT','Portugal'], ['RUS','Russia'], ['SGP','Singapore'], ['SWE','Sweden'], ['THA','Thailand'],
    ['TUR','Türkiye'], ['USA','United States'], ['VNM','Vietnam'], ['ZAF','South Africa']
  ];
  var AREA = {};
  AREAS.forEach(function(a){ AREA[a[0]] = a[1]; });

  // A hundredth of a currency, as Yahoo quotes some exchanges.
  var SUBUNIT = { GBP:'GBP', GBp:'GBP', GBX:'GBP', ZAc:'ZAR', ZAC:'ZAR', ILA:'ILS', ILa:'ILS' };
  var SUBUNIT_SCALE = { GBp:0.01, GBX:0.01, ZAc:0.01, ZAC:0.01, ILA:0.01, ILa:0.01 };

  /* ── A ticker's own currency ───────────────────────────────────────── */
  // Yahoo's exchange suffixes.
  var SUFFIX = {
    AX:'AUD', NZ:'NZD', JK:'IDR', KL:'MYR', SI:'SGD', BK:'THB', PS:'PHP', VN:'VND',
    KS:'KRW', KQ:'KRW', TW:'TWD', TWO:'TWD', T:'JPY', HK:'HKD', SS:'CNY', SZ:'CNY',
    NS:'INR', BO:'INR', L:'GBp', IL:'USD', DE:'EUR', F:'EUR', BE:'EUR', DU:'EUR',
    HM:'EUR', MU:'EUR', SG:'EUR', PA:'EUR', AS:'EUR', BR:'EUR', LS:'EUR', MC:'EUR',
    MI:'EUR', VI:'EUR', HE:'EUR', IR:'EUR', AT:'EUR', SW:'CHF', ST:'SEK', OL:'NOK',
    CO:'DKK', IC:'ISK', WA:'PLN', PR:'CZK', BD:'HUF', IS:'TRY', TA:'ILA', JO:'ZAc',
    SA:'BRL', MX:'MXN', TO:'CAD', V:'CAD', CN:'CAD', NE:'CAD', BA:'ARS', SN:'CLP',
    SR:'SAR', QA:'QAR', KW:'KWD', CA:'EGP', ME:'RUB'
  };
  // Indices, which carry no suffix; any other ^ index is taken as US dollars.
  var INDEX = {
    '^JKSE':'IDR', '^JKLQ45':'IDR', '^AXJO':'AUD', '^AORD':'AUD', '^N225':'JPY', '^HSI':'HKD',
    '^FTSE':'GBP', '^FTMC':'GBP', '^GDAXI':'EUR', '^FCHI':'EUR', '^STOXX50E':'EUR', '^IBEX':'EUR',
    '^AEX':'EUR', '^FTSEMIB.MI':'EUR', '^STI':'SGD', '^KLSE':'MYR', '^NSEI':'INR', '^BSESN':'INR',
    '^KS11':'KRW', '^TWII':'TWD', '^NZ50':'NZD', '^GSPTSE':'CAD', '^BVSP':'BRL', '^MXX':'MXN',
    '^SSMI':'CHF', '^SET.BK':'THB', '^PSEI.PS':'PHP', '^OMX':'SEK', '^SSEC':'CNY', '000001.SS':'CNY'
  };
  // Spot currency and metal codes, for pairs written USDIDR or EURUSD=X.
  var PAIR = {
    USD:1,EUR:1,GBP:1,JPY:1,AUD:1,NZD:1,CAD:1,CHF:1,CNY:1,CNH:1,HKD:1,SGD:1,
    IDR:1,INR:1,MYR:1,KRW:1,THB:1,PHP:1,VND:1,TWD:1,ZAR:1,BRL:1,MXN:1,RUB:1,
    TRY:1,SEK:1,NOK:1,DKK:1,PLN:1,CZK:1,HUF:1,AED:1,SAR:1,ILS:1,
    XAU:1,XAG:1,XPT:1,XPD:1
  };
  function inferQuote(ticker){
    var t = String(ticker || '').trim().toUpperCase();
    if(!t) return 'USD';
    if(INDEX[t]) return INDEX[t];
    var core = t.replace(/=X$/, '');
    if(/=X$/.test(t) && /^[A-Z]{3}$/.test(core)) return core === 'CNH' ? 'CNY' : core;   // JPY=X is yen per dollar
    if(/^[A-Z]{6}$/.test(core) && PAIR[core.slice(0,3)] && PAIR[core.slice(3)]){
      var q = core.slice(3);
      return q === 'CNH' ? 'CNY' : q;
    }
    if(/=F$/.test(t)) return 'USD';                                 // futures: COMEX, NYMEX, CBOT
    var dash = /^[A-Z0-9]+-([A-Z]{3})$/.exec(t);                      // BTC-USD, ETH-EUR (BRK-B stays US)
    if(dash && (BASE[dash[1]] || PAIR[dash[1]])) return dash[1];
    var dot = t.lastIndexOf('.');
    if(dot > 0){
      var sfx = t.slice(dot + 1);
      if(SUFFIX[sfx]) return SUFFIX[sfx];
    }
    return 'USD';
  }
  // The currency a code names and how many of it one quoted unit is.
  function unitOf(q){
    q = String(q || '');
    if(SUBUNIT_SCALE[q]) return { code: SUBUNIT[q], scale: SUBUNIT_SCALE[q] };
    var c = q.toUpperCase();
    return { code: c === 'CNH' ? 'CNY' : c, scale: 1 };
  }
  // A quote currency a reader may type or pick: GBp keeps its case.
  function cleanQuote(q){
    var s = String(q == null ? '' : q).trim();
    if(SUBUNIT_SCALE[s]) return s;
    var u = s.toUpperCase();
    return /^[A-Z]{3}$/.test(u) ? u : '';
  }

  /* ── Bases from the old symbol picker ──────────────────────────────── */
  // The symbol a code was drawn with before the picker converted anything.
  function legacySymbol(code){
    if(global.SharedCurrency && SharedCurrency.toSymbol){
      var s = SharedCurrency.toSymbol(code, '');
      if(s) return s;
    }
    return BASE[code] ? BASE[code].prefix.trim() : '$';
  }
  // The base a saved symbol meant. A symbol several currencies share (¥, kr,
  // Rs) takes the one the scenario's first priced ticker is quoted in, else
  // the first listed. '$' was every page's default, so it says nothing a
  // reader chose: like None (''), it follows the first ticker's own currency
  // ('$' over DHHF.AX is Australian dollars, over BBCA.JK rupiah), so nothing
  // is converted that was not before. Failing that, US dollars.
  var SYMBOL_BASES = {
    '$':['USD','AUD','CAD','NZD','SGD','HKD','MXN'], '€':['EUR'], '£':['GBP'], '¥':['JPY','CNY'],
    '₹':['INR'], 'Rs':['PKR','LKR','NPR'], 'Rp':['IDR'], 'RM':['MYR'], '₱':['PHP'], '฿':['THB'],
    '₫':['VND'], '₩':['KRW'], 'CHF':['CHF'], 'Dh':['AED'], 'kr':['SEK','NOK','DKK','ISK'],
    'zł':['PLN'], '₺':['TRY'], '₽':['RUB'], '₪':['ILS'], 'R':['ZAR'], 'R$':['BRL'], '₦':['NGN'],
    '₿':['USD']
  };
  function baseFromSymbol(sym, firstQuote){
    var fq = firstQuote ? unitOf(firstQuote).code : '';
    if(sym === '' || sym == null || sym === '$'){ return BASE[fq] ? fq : 'USD'; }
    var list = SYMBOL_BASES[sym];
    if(!list) return 'USD';
    return list.indexOf(fq) >= 0 ? fq : list[0];
  }
  function isBase(code){ return !!(code && BASE[code]); }
  function prefix(code){ return BASE[code] ? BASE[code].prefix : '$'; }
  function baseName(code){ return BASE[code] ? BASE[code].name : code; }
  function autoArea(code){ return BASE[code] ? BASE[code].area : 'USA'; }
  function isArea(a){ return !!(a && AREA[a]); }
  function areaName(a){ return AREA[a] || a; }
  // The name as it reads in a sentence: "prices in the United States".
  var AREA_THE = { EA:1, ARE:1, GBR:1, USA:1, NLD:1, PHL:1 };
  function areaIn(a){ return a === 'EA' ? 'the euro area' : (AREA_THE[a] ? 'the ' : '') + areaName(a); }
  // The CPI series a setting means: 'auto' follows the base.
  function areaFor(setting, base){ return isArea(setting) ? setting : autoArea(base); }

  function fillBaseSelect(sel){
    if(!sel || sel.options.length) return;
    BASES.forEach(function(b){
      var o = document.createElement('option');
      o.value = b[0]; o.textContent = b[0] + ' ' + b[1];
      sel.appendChild(o);
    });
    sel.value = 'USD';
  }
  function fillAreaSelect(sel){
    if(!sel || sel.options.length) return;
    var o = document.createElement('option');
    o.value = 'auto'; o.textContent = 'Auto (from base currency)';
    sel.appendChild(o);
    AREAS.forEach(function(a){
      var x = document.createElement('option');
      x.value = a[0]; x.textContent = a[1];
      sel.appendChild(x);
    });
    sel.value = 'auto';
  }
  // A select for a ticker's own currency: the bases, the subunits and any
  // other code it already holds.
  var QUOTE_CHOICES = BASES.map(function(b){ return b[0]; }).concat(['GBp','ZAc','ILA','TWD','ARS','CLP','SAR','QAR','KWD','EGP']);
  function quoteOptions(current){
    var list = QUOTE_CHOICES.slice();
    if(current && list.indexOf(current) < 0) list.push(current);
    return list.map(function(c){
      return '<option value="' + c + '"' + (c === current ? ' selected' : '') + '>' + c + '</option>';
    }).join('');
  }
  function quoteLabel(q){
    if(q === 'GBp' || q === 'GBX') return 'GBp, pence';
    if(q === 'ZAc' || q === 'ZAC') return 'ZAc, cents';
    if(q === 'ILA' || q === 'ILa') return 'ILA, agorot';
    return q;
  }

  /* ── Dates ─────────────────────────────────────────────────────────── */
  var ISO = /^\d{4}-\d{2}-\d{2}$/;
  function dayNum(iso){ var p = String(iso).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5; }
  function dayIso(n){ return new Date(n * 864e5).toISOString().slice(0, 10); }
  function todayNum(){ return Math.floor(Date.now() / 864e5); }

  /* ── Storage ───────────────────────────────────────────────────────── */
  var FX_KEY = 'dca_fx_v1', CPI_KEY = 'dca_cpi_v1';
  // An embedded chart draws from its link and never writes over the reader's keeps.
  function embedded(){ return !!(global.SharedShare && global.SharedShare.embedded); }
  function readStore(key){
    try { var raw = localStorage.getItem(key); var o = raw ? JSON.parse(raw) : null; return o && typeof o === 'object' ? o : {}; }
    catch(e){ return {}; }
  }
  function writeStore(key, obj){
    if(embedded()) return;
    try { localStorage.setItem(key, JSON.stringify(obj)); } catch(e){}
  }
  function sig(v){ return +v.toPrecision(7); }

  /* ── Fetching ──────────────────────────────────────────────────────── */
  function fetchJson(url, ms){
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function(){ ctl.abort(); }, ms || 15000) : null;
    return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function(r){
      if(!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).finally(function(){ if(timer) clearTimeout(timer); });
  }
  var bundled = null;
  function scriptBase(){
    var s = document.currentScript || document.querySelector('script[src*="money.js"]');
    return s && s.src ? s.src.replace(/[^/]*$/, '') : '';
  }
  var HERE = scriptBase();
  function loadBundled(){
    if(!bundled) bundled = fetchJson(HERE + 'money-data.json', 20000).catch(function(e){ bundled = null; throw e; });
    return bundled;
  }

  /* ── Exchange rates: units of a currency per US dollar ─────────────────
     fx[code] = { d:[day numbers], r:[rates], a, b (covered days), t (kept at), src } */
  var ECB = { AUD:1,BGN:1,BRL:1,CAD:1,CHF:1,CNY:1,CZK:1,DKK:1,EUR:1,GBP:1,HKD:1,HUF:1,IDR:1,ILS:1,
    INR:1,ISK:1,JPY:1,KRW:1,MXN:1,MYR:1,NOK:1,NZD:1,PHP:1,PLN:1,RON:1,SEK:1,SGD:1,THB:1,TRY:1,ZAR:1 };
  var ECB_FROM = dayNum('1999-01-04');
  var fx = {}, fxNote = {};
  // Rates a Share link carried, for its own window: drawn before anything kept.
  var linkFx = {};
  (function load(){
    var s = readStore(FX_KEY);
    Object.keys(s).forEach(function(c){
      var e = s[c];
      if(!e || typeof e.s !== 'number' || !Array.isArray(e.g) || !Array.isArray(e.r) || e.g.length !== e.r.length) return;
      var d = [], n = e.s;
      for(var i = 0; i < e.g.length; i++){ n += e.g[i]; d.push(n); }
      fx[c] = { d: d, r: e.r.slice(), a: e.a, b: e.b, t: e.t || 0, src: e.src || '' };
    });
  })();
  function saveFx(){
    var out = {};
    Object.keys(fx).forEach(function(c){
      var e = fx[c];
      if(e.src === 'bundled' || !e.d.length) return;
      var g = [], prev = e.d[0];
      for(var i = 0; i < e.d.length; i++){ g.push(e.d[i] - prev); prev = e.d[i]; }
      out[c] = { s: e.d[0], g: g, r: e.r.map(sig), a: e.a, b: e.b, t: e.t, src: e.src };
    });
    writeStore(FX_KEY, out);
  }
  function mergeObs(e, obs){
    var m = {};
    for(var i = 0; i < e.d.length; i++) m[e.d[i]] = e.r[i];
    obs.forEach(function(o){ if(o[1] > 0 && isFinite(o[1])) m[o[0]] = o[1]; });
    var keys = Object.keys(m).map(Number).sort(function(x, y){ return x - y; });
    e.d = keys; e.r = keys.map(function(k){ return m[k]; });
  }
  function v1(code, a, b){
    var url = 'https://api.frankfurter.dev/v1/' + dayIso(a) + '..' + dayIso(b) + '?base=USD&symbols=' + code;
    return fetchJson(url, 15000).then(function(j){
      var out = [], rates = j && j.rates || {};
      Object.keys(rates).forEach(function(d){ var v = rates[d] && rates[d][code]; if(ISO.test(d) && v > 0) out.push([dayNum(d), +v]); });
      return out;
    });
  }
  // The wider service answers a long stretch slowly the first time it is
  // asked, so it is asked a calendar year at a time, a few years at once: a
  // past year's address never changes, and its answer stays in the
  // service's own cache for everyone after.
  function v2Year(code, a, b){
    var url = 'https://api.frankfurter.dev/v2/rates?from=' + dayIso(a) + '&to=' + dayIso(b) + '&base=USD&quotes=' + code;
    return fetchJson(url, 30000).then(function(j){
      var out = [];
      (Array.isArray(j) ? j : []).forEach(function(o){ if(o && o.quote === code && ISO.test(o.date) && o.rate > 0) out.push([dayNum(o.date), +o.rate]); });
      return out;
    });
  }
  function v2(code, a, b){
    var parts = [], y0 = +dayIso(a).slice(0, 4), y1 = +dayIso(b).slice(0, 4);
    for(var y = y0; y <= y1; y++){
      var ya = dayNum(y + '-01-01'), yb = dayNum(y + '-12-31');
      // Whole past years keep one address; the stretch asked for is cut from it.
      parts.push([ya, Math.min(yb, todayNum())]);
    }
    if(parts.length === 1) parts[0] = [a, b];
    var out = [], next = 0;
    function worker(){
      if(next >= parts.length) return Promise.resolve();
      var p = parts[next++];
      return v2Year(code, p[0], p[1]).then(function(obs){ out = out.concat(obs); return worker(); });
    }
    var pool = [];
    for(var k = 0; k < Math.min(6, parts.length); k++) pool.push(worker());
    return Promise.all(pool).then(function(){
      return out.filter(function(o){ return o[0] >= a - 10 && o[0] <= b; });
    });
  }
  // One stretch of days: the ECB's series where it runs (fast), the wider
  // service for the rest and whenever the first fails.
  function fetchStretch(code, a, b){
    if(!ECB[code] || b < ECB_FROM) return v2(code, a, b);
    var from = Math.max(a, ECB_FROM);
    return v1(code, from, b).then(function(obs){
      var first = obs.length ? obs.reduce(function(m, o){ return Math.min(m, o[0]); }, Infinity) : Infinity;
      // The ECB started some currencies late (the lira in 2005): fill the head.
      if(first > a + 10) return v2(code, a, Math.min(b, first - 1)).then(function(h){ return h.concat(obs); }, function(){ return obs; });
      return obs;
    }, function(){ return v2(code, a, b); });
  }
  function useBundled(code){
    return loadBundled().then(function(B){
      var col = B && B.fx && B.fx.rates && B.fx.rates[code];
      if(!Array.isArray(col)) throw new Error('no bundled rate');
      var p = String(B.fx.from).split('-'), y = +p[0], m = +p[1] - 1, d = [], r = [];
      col.forEach(function(v, i){
        if(v > 0){ d.push(Date.UTC(y, m + i, 15) / 864e5); r.push(v); }
      });
      if(!d.length) throw new Error('no bundled rate');
      fx[code] = { d: d, r: r, a: d[0] - 15, b: d[d.length - 1] + 16, t: 0, src: 'bundled', made: B.made };
    });
  }
  var FX_TTL = 6 * 3600e3;
  function ensureOne(code, a, b){
    var L = linkFx[code];
    if(L && L.a <= a + 10 && L.b >= b) return Promise.resolve();
    var e = fx[code];
    if(e && e.src === 'bundled') return Promise.resolve();
    var jobs = [];
    if(!e || !e.d.length) jobs.push([a, b]);
    else {
      if(a < e.a) jobs.push([a, e.a - 1]);
      // The tail: from a couple of weeks before what is kept, once it has aged.
      if(b > e.b && (Date.now() - e.t > FX_TTL || b - e.b > 3)) jobs.push([Math.max(a, e.b - 14), b]);
    }
    if(!jobs.length) return Promise.resolve();
    return Promise.all(jobs.map(function(j){ return fetchStretch(code, j[0], j[1]); })).then(function(parts){
      var obs = [].concat.apply([], parts);
      if(!obs.length && !(e && e.d.length)) throw new Error('no rates');
      if(!e) e = fx[code] = { d: [], r: [], a: a, b: b, t: 0, src: 'Frankfurter' };
      mergeObs(e, obs);
      e.a = Math.min(e.a, a); e.b = Math.max(e.b, b); e.t = Date.now(); e.src = 'Frankfurter';
      delete fxNote[code];
    }, function(err){
      if(e && e.d.length){ fxNote[code] = 'stale'; return; }       // the last answer kept, however old
      return useBundled(code).then(function(){ fxNote[code] = 'bundled'; });
    });
  }
  // Rates for every code in `codes` over [start, end], fetched where missing.
  // Resolves with the codes it could not price at all (an empty list when
  // all is well).
  function ensureFx(codes, start, end){
    var a = dayNum(start) - 10, b = Math.min(dayNum(end), todayNum());
    if(b < a) b = a;
    var want = [];
    (codes || []).forEach(function(c){ c = unitOf(c).code; if(c && c !== 'USD' && want.indexOf(c) < 0) want.push(c); });
    var failed = [];
    return Promise.all(want.map(function(c){
      return ensureOne(c, a, b).catch(function(){ failed.push(c); });
    })).then(function(){ saveFx(); return failed; });
  }
  function rateAt(code, day){
    if(code === 'USD') return 1;
    var L = linkFx[code];
    var e = L && day >= L.a && day <= L.b ? L : fx[code];
    if(!e || !e.d.length) return NaN;
    var d = e.d, lo = 0, hi = d.length - 1;
    if(day <= d[0]) return e.r[0];
    if(day >= d[hi]) return e.r[hi];
    while(lo < hi){ var mid = (lo + hi + 1) >> 1; if(d[mid] <= day) lo = mid; else hi = mid - 1; }
    return e.r[lo];
  }
  function hasFx(code){ code = unitOf(code).code; return code === 'USD' || !!(fx[code] && fx[code].d.length) || !!linkFx[code]; }
  // Base currency per unit of the quote on each date: the day's own rate, or
  // the last one before it (a weekend or a holiday at the central bank).
  function factors(quote, base, dates){
    var q = unitOf(quote), out = new Array(dates.length);
    for(var i = 0; i < dates.length; i++){
      var day = dayNum(dates[i]);
      out[i] = q.code === base ? q.scale : q.scale * rateAt(base, day) / rateAt(q.code, day);
    }
    return out;
  }
  // A price series ({prices, opens?, highs?, lows?}) in the base currency.
  function convert(series, dates, quote, base){
    var q = unitOf(quote);
    if(q.code === base && q.scale === 1) return series;
    var f = factors(quote, base, dates), out = {};
    ['prices','opens','highs','lows'].forEach(function(k){
      var a = series[k];
      if(!Array.isArray(a)) return;
      out[k] = a.map(function(v, i){ return v == null ? v : v * f[i]; });
    });
    Object.keys(series).forEach(function(k){ if(!(k in out)) out[k] = series[k]; });
    return out;
  }
  function needsConversion(quote, base){ var q = unitOf(quote); return !(q.code === base && q.scale === 1); }

  /* ── Consumer prices ───────────────────────────────────────────────────
     cpi[area] = { m0 (first month, y*12+m), v:[monthly index], t, src, last } */
  var cpi = {}, cpiNote = {};
  // A Share link's own CPI, used in place of anything kept or fetched.
  var linkCpi = {};
  (function load(){
    var s = readStore(CPI_KEY);
    Object.keys(s).forEach(function(a){
      var e = s[a];
      if(e && typeof e.m0 === 'number' && Array.isArray(e.v) && e.v.length) cpi[a] = e;
    });
  })();
  function saveCpi(){
    var out = {};
    Object.keys(cpi).forEach(function(a){ if(cpi[a].src !== 'bundled') out[a] = cpi[a]; });
    writeStore(CPI_KEY, out);
  }
  function monthOf(y, m){ return y * 12 + (m - 1); }
  function monthIso(n){ var y = Math.floor(n / 12), m = n - y * 12 + 1; return y + '-' + (m < 10 ? '0' : '') + m; }
  // Monthly figures (sparse) into one run with no holes: quarterly figures
  // sit at each quarter's middle month and fill the months the monthly
  // series lacks, scaled to meet it; any month still missing is read on the
  // line between its neighbours.
  function monthlyRun(M, Q){
    var mk = Object.keys(M).map(Number).sort(function(a, b){ return a - b; });
    var qk = Object.keys(Q).map(Number).sort(function(a, b){ return a - b; });
    if(!mk.length && !qk.length) return null;
    var all = {};
    mk.forEach(function(k){ all[k] = M[k]; });
    if(qk.length){
      var qAt = function(m){
        if(m <= qk[0]) return Q[qk[0]];
        if(m >= qk[qk.length - 1]) return Q[qk[qk.length - 1]];
        for(var i = 1; i < qk.length; i++) if(qk[i] >= m){
          var a = qk[i - 1], b = qk[i], w = (m - a) / (b - a);
          return Math.exp(Math.log(Q[a]) * (1 - w) + Math.log(Q[b]) * w);
        }
        return NaN;
      };
      var lo = qk[0] - 1, hi = qk[qk.length - 1] + 1;
      if(!mk.length){ for(var m = lo; m <= hi; m++) all[m] = qAt(m); }
      else {
        var headK = M[mk[0]] / qAt(mk[0]), tailK = M[mk[mk.length - 1]] / qAt(mk[mk.length - 1]);
        for(var h = lo; h < mk[0]; h++) all[h] = qAt(h) * headK;
        for(var t = mk[mk.length - 1] + 1; t <= hi; t++) all[t] = qAt(t) * tailK;
      }
    }
    var keys = Object.keys(all).map(Number).filter(function(k){ return all[k] > 0; }).sort(function(a, b){ return a - b; });
    var m0 = keys[0], m1 = keys[keys.length - 1], v = [];
    for(var k = m0, j = 0; k <= m1; k++){
      if(all[k] > 0){ v.push(all[k]); while(keys[j] < k) j++; continue; }
      while(keys[j] < k) j++;
      var p = keys[j - 1], n = keys[j], w2 = (k - p) / (n - p);
      v.push(Math.exp(Math.log(all[p]) * (1 - w2) + Math.log(all[n]) * w2));
    }
    return { m0: m0, v: v.map(sig), last: monthIso(mk.length ? Math.max(mk[mk.length - 1], qk.length ? qk[qk.length - 1] : -Infinity) : qk[qk.length - 1]) };
  }
  function imf(area){
    var url = 'https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/CPI/+/' + area + '.CPI._T.IX.M+Q';
    return fetchJson(url, 20000).then(function(j){
      var st = j.data.structures[0], ser = st.dimensions.series;
      var fi = -1; ser.forEach(function(d, i){ if(d.id === 'FREQUENCY') fi = i; });
      var tv = st.dimensions.observation[0].values.map(function(x){ return x.value || x.id; });
      var M = {}, Q = {}, series = j.data.dataSets[0].series;
      Object.keys(series).forEach(function(key){
        var freq = ser[fi].values[+key.split(':')[fi]].id, obs = series[key].observations || {};
        Object.keys(obs).forEach(function(oi){
          var v = parseFloat(obs[oi][0]), p = tv[+oi], mm;
          if(!(v > 0) || !p) return;
          if(freq === 'M' && (mm = /^(\d{4})-M(\d{2})$/.exec(p))) M[monthOf(+mm[1], +mm[2])] = v;
          else if(freq === 'Q' && (mm = /^(\d{4})-Q([1-4])$/.exec(p))) Q[monthOf(+mm[1], (+mm[2] - 1) * 3 + 2)] = v;
        });
      });
      var run = monthlyRun(M, Q);
      if(!run) throw new Error('no CPI');
      run.src = 'IMF';
      return run;
    });
  }
  function eurostat(){
    var url = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=EA&unit=I15&coicop18=TOTAL';
    return fetchJson(url, 20000).then(function(j){
      var idx = j.dimension.time.category.index, M = {};
      Object.keys(idx).forEach(function(p){
        var v = j.value[idx[p]], mm = /^(\d{4})-(\d{2})$/.exec(p);
        if(mm && v > 0) M[monthOf(+mm[1], +mm[2])] = +v;
      });
      var run = monthlyRun(M, {});
      if(!run) throw new Error('no HICP');
      run.src = 'Eurostat';
      return run;
    });
  }
  var CPI_TTL = 7 * 864e5;
  var cpiBusy = {};
  function ensureCpi(area){
    if(!isArea(area)) return Promise.reject(new Error('unknown area'));
    if(linkCpi[area]) return Promise.resolve();
    var e = cpi[area];
    if(e && (e.src === 'bundled' && cpiNote[area] || Date.now() - (e.t || 0) < CPI_TTL)) return Promise.resolve();
    if(cpiBusy[area]) return cpiBusy[area];
    var job = (area === 'EA' ? eurostat() : imf(area)).then(function(run){
      run.t = Date.now();
      cpi[area] = run; delete cpiNote[area];
      saveCpi();
    }, function(){
      if(e && e.v && e.v.length && e.src !== 'bundled'){ cpiNote[area] = 'stale'; return; }
      return loadBundled().then(function(B){
        var c = B && B.cpi && B.cpi[area];
        if(!c || !Array.isArray(c.v) || !c.v.length) throw new Error('no CPI for ' + area);
        var p = String(c.s).split('-');
        cpi[area] = { m0: monthOf(+p[0], +p[1]), v: c.v.slice(), t: 0, src: 'bundled', last: c.last || monthIso(monthOf(+p[0], +p[1]) + c.v.length - 1), made: B.made };
        cpiNote[area] = 'bundled';
      });
    });
    cpiBusy[area] = job.then(function(){ delete cpiBusy[area]; }, function(err){ delete cpiBusy[area]; throw err; });
    return cpiBusy[area];
  }
  function cpiOf(area){ return linkCpi[area] || cpi[area]; }
  function hasCpi(area){ var e = cpiOf(area); return !!(e && e.v.length); }
  // The index on a day, on the line (in logs) between the two months either
  // side of it, each read at its middle. Past the last published month it
  // runs on at the pace of the year before; before the first it stays flat.
  function cpiAt(area, iso){
    var e = cpiOf(area);
    if(!e) return NaN;
    var p = String(iso).split('-'), y = +p[0], m = +p[1], d = +p[2];
    var dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var pos = monthOf(y, m) + (d - 0.5) / dim - 0.5 - e.m0;
    var n = e.v.length, lv = function(i){
      if(i < 0) return Math.log(e.v[0]);
      if(i < n) return Math.log(e.v[i]);
      var back = Math.min(12, n - 1), g = back > 0 ? (Math.log(e.v[n - 1]) - Math.log(e.v[n - 1 - back])) / back : 0;
      return Math.log(e.v[n - 1]) + g * (i - n + 1);
    };
    var i0 = Math.floor(pos), w = pos - i0;
    return Math.exp(lv(i0) * (1 - w) + lv(i0 + 1) * w);
  }
  // What a unit of money on each date is worth in money of the first date.
  function deflators(area, dates){
    if(!dates || !dates.length || !hasCpi(area)) return null;
    var c0 = cpiAt(area, dates[0]);
    return dates.map(function(d){ return c0 / cpiAt(area, d); });
  }
  // The monthly run itself, for _build/build-money.mjs.
  function cpiSeries(area){
    var e = cpiOf(area);
    return e ? { s: monthIso(e.m0), v: e.v.slice(), last: e.last, src: e.src } : null;
  }
  function cpiInfo(area){
    var e = cpiOf(area);
    if(!e) return null;
    return { area: area, name: areaName(area), src: e.src, last: e.last, first: monthIso(e.m0),
      note: cpiNote[area] || '', made: e.made || '' };
  }
  function fxInfo(code){
    code = unitOf(code).code;
    var e = linkFx[code] || fx[code];
    if(code === 'USD') return { code: code, src: '', note: '' };
    if(!e) return null;
    return { code: code, src: e.src, note: fxNote[code] || '', made: e.made || '' };
  }

  /* ── Share links ───────────────────────────────────────────────────────
     An embedded chart redraws from its link alone, so the rates and CPI a
     scenario was counted at ride in it, for its own window only:
       f: { CODE: { s: first day, g: [day gaps], r: [rates] } }
       c: { AREA: { m: first month, v: [index], l: last published month } }
     A link is anyone's to write: anything malformed is dropped. */
  function snap(codes, areas, start, end){
    var a = dayNum(start) - 10, b = dayNum(end), out = {}, any = false;
    (codes || []).forEach(function(c){
      c = unitOf(c).code;
      if(c === 'USD' || (out.f && out.f[c])) return;
      var src = linkFx[c] || fx[c];
      if(!src) return;
      var g = [], r = [], first = null, prev = null;
      for(var i = 0; i < src.d.length; i++){
        var d = src.d[i];
        if(d < a || d > b) continue;
        if(first === null){ first = d; prev = d; }
        g.push(d - prev); r.push(sig(src.r[i])); prev = d;
      }
      // The day before the window opens, so its first trade has a rate.
      if(first === null || first > a + 10){
        var at = rateAt(c, a);
        if(!(at > 0)) return;
        if(first === null){ first = a; prev = a; g = [0]; r = [sig(at)]; }
        else { g[0] = first - a; g.unshift(0); r.unshift(sig(at)); first = a; }
      }
      // And its last day, so its last trade has one too (a bundled month's
      // figure can be weeks old by then).
      if(prev < b){ g.push(b - prev); r.push(sig(rateAt(c, b))); }
      (out.f = out.f || {})[c] = { s: first, g: g, r: r };
      any = true;
    });
    (areas || []).forEach(function(ar){
      var e = cpiOf(ar);
      if(!e || (out.c && out.c[ar])) return;
      var p = String(start).split('-'), from = Math.max(0, monthOf(+p[0], +p[1]) - 2 - e.m0);
      (out.c = out.c || {})[ar] = { m: e.m0 + from, v: e.v.slice(from).map(sig), l: e.last, src: e.src };
      any = true;
    });
    return any ? out : null;
  }
  function restore(m){
    if(!m || typeof m !== 'object') return;
    var f = m.f && typeof m.f === 'object' ? m.f : {};
    Object.keys(f).forEach(function(c){
      var e = f[c];
      if(!/^[A-Z]{3}$/.test(c) || !e || !Number.isInteger(e.s) || !Array.isArray(e.g) || !Array.isArray(e.r) ||
         e.g.length !== e.r.length || !e.g.length || e.g.length > 40000) return;
      var d = [], n = e.s;
      for(var i = 0; i < e.g.length; i++){
        if(!(Number.isInteger(e.g[i]) && e.g[i] >= 0 && e.g[i] < 4000) || !(typeof e.r[i] === 'number' && e.r[i] > 0)) return;
        n += e.g[i]; d.push(n);
      }
      linkFx[c] = { d: d, r: e.r.slice(), a: d[0], b: d[d.length - 1] + 10, src: 'link' };
    });
    var cc = m.c && typeof m.c === 'object' ? m.c : {};
    Object.keys(cc).forEach(function(ar){
      var e = cc[ar];
      if(!isArea(ar) || !e || !Number.isInteger(e.m) || !Array.isArray(e.v) || !e.v.length || e.v.length > 4000) return;
      if(!e.v.every(function(v){ return typeof v === 'number' && v > 0; })) return;
      linkCpi[ar] = { m0: e.m, v: e.v.slice(), last: typeof e.l === 'string' && /^\d{4}-\d{2}$/.test(e.l) ? e.l : monthIso(e.m + e.v.length - 1),
        src: typeof e.src === 'string' ? e.src.slice(0, 12) : 'link', t: Date.now() };
    });
  }

  global.DcaMoney = {
    BASES: BASES, AREAS: AREAS,
    isBase: isBase, prefix: prefix, baseName: baseName, legacySymbol: legacySymbol,
    baseFromSymbol: baseFromSymbol, autoArea: autoArea, isArea: isArea, areaName: areaName, areaIn: areaIn, areaFor: areaFor,
    fillBaseSelect: fillBaseSelect, fillAreaSelect: fillAreaSelect, quoteOptions: quoteOptions, quoteLabel: quoteLabel,
    inferQuote: inferQuote, unitOf: unitOf, cleanQuote: cleanQuote, needsConversion: needsConversion,
    ensureFx: ensureFx, hasFx: hasFx, factors: factors, convert: convert, fxInfo: fxInfo,
    ensureCpi: ensureCpi, hasCpi: hasCpi, cpiAt: cpiAt, deflators: deflators, cpiInfo: cpiInfo,
    cpiSeries: cpiSeries, snap: snap, restore: restore
  };
})(window);
