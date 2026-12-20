/* ============================================================
   SALARY MAP — script.js
   The Cost of Living Comparator, run from one city against every
   other city at once and drawn on a world map.

   The money is the comparator's own: the same dataset, the same
   index estimates, the same live exchange rates under the same
   cache key, the same required-salary formulas. Its maths is
   copied here function for function rather than shared, so this
   page can never move the comparator's figures, and
   _audit/run.mjs holds the two pages to the same answer for the
   same pair of cities.

   The map is the World Clock's (../../worldclock/zones.json, in
   the same plain Mercator), drawn on one canvas: land and borders,
   then a dot per city coloured by how dear it is against yours,
   then as many labels as fit.
   ============================================================ */
(function(){
'use strict';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

// ═══════════════════════════════════════════════════════════
// DATA
// ═══════════════════════════════════════════════════════════
let CITIES = [];
const CITY_MAP = {};
let RATES = {};      // bundled: units per USD the indices were priced at
let LIVE = null;     // {rates, date, source, url}: market units per USD, or null
let META_COL = '', META_RATE = '', RATE_DATE = '';
let HEALTH_META = null;  // health_price_index.json's source line, for the footer
let COORDS = {};     // "city|country" -> [lat, lon, population]
let WAGES = null;    // wages.json: each city's pay yardsticks, or null when it failed to load
let dataReady = false;

async function getJson(url){
  const r = await fetch(url);
  if(!r.ok) throw new Error(url + ': HTTP ' + r.status);
  return r.json();
}

async function loadData(){
  const [colJson, rateJson, coords, healthJson, wageJson] = await Promise.all([
    getJson('../cost_of_living_indices_aggregated.json'),
    getJson('../currency_rates.json'),
    getJson('city_coords.json'),
    // The comparator's health prices (see its HEALTH PRICES note). Optional: a
    // failed load leaves the medical rows without an estimate.
    getJson('../health_price_index.json').catch(() => null),
    // Scaled salary mode's pay figures (see _build/build-wages.mjs). Optional:
    // a failed load leaves that mode without an estimate and nothing else.
    getJson('wages.json').catch(() => null),
  ]);
  WAGES = wageJson && wageJson.cities ? wageJson : null;
  const health = {};
  ((healthJson && healthJson.data) || []).forEach(d => { health[d.country] = d.health_ratio; });
  HEALTH_META = healthJson && healthJson.metadata || null;
  META_COL = parseMonthYear(colJson.metadata.updated_on);
  META_RATE = parseMonthYear(rateJson.metadata.updated_on);
  RATE_DATE = rateJson.metadata.updated_on || '';
  COORDS = coords;
  // The comparator's own reading of the file, field for field.
  CITIES = colJson.data.map(c => ({
    city: c.city,
    country: c.country,
    currency: c.currency,
    coli_no_housing: c.coli_no_housing,
    coli_with_housing: c.coli_with_housing,
    rent_index_med: c.rent_index && c.rent_index.med != null ? c.rent_index.med : null,
    groceries_index: c.groceries_index,
    eating_out_index: c.eating_out_index,
    elec: c.utilities_index && c.utilities_index.electricity ? c.utilities_index.electricity.Median || null : null,
    water: c.utilities_index && c.utilities_index.water ? c.utilities_index.water.Median || null : null,
    gas: c.utilities_index && c.utilities_index.gas ? c.utilities_index.gas.Median || null : null,
    fuel: c.utilities_index && c.utilities_index.fuel ? c.utilities_index.fuel.Median || null : null,
    health: health[c.country] > 0 && c.coli_no_housing > 0 ? health[c.country] * c.coli_no_housing : null,
  })).filter(c => c.city && c.country);
  CITIES.sort((a, b) => a.city.localeCompare(b.city));
  CITIES.forEach(c => {
    CITY_MAP[c.city + '|' + c.country] = c;
    const co = COORDS[c.city + '|' + c.country];
    c.lat = co ? co[0] : null; c.lon = co ? co[1] : null; c.pop = co ? co[2] : 0;
    c.capital = !!(co && co[3]);
    c.wage = WAGES && WAGES.cities[c.city + '|' + c.country] || null;
  });
  // Major cities, the ones the map keeps when Major cities only is on: every
  // national capital, the largest city of each country in the dataset, and
  // any city of a million people or more.
  const largest = {};
  CITIES.forEach(c => { if(c.lat != null && (!largest[c.country] || c.pop > largest[c.country].pop)) largest[c.country] = c; });
  CITIES.forEach(c => { c.major = c.capital || largest[c.country] === c || c.pop >= MAJOR_POP; });
  rateJson.data.forEach(r => { RATES[r.currency] = r.usd_rate; });

  const saved = readLiveCache();
  if(saved) LIVE = saved.live;
  dataReady = true;
  updateDataText();
  init();
  if(!saved || Date.now() - saved.savedAt > LIVE_TTL) refreshLiveRates();
}

function parseMonthYear(dateStr){
  if(!dateStr) return '';
  const p = dateStr.split('-');
  return (MONTHS[parseInt(p[1], 10) - 1] || p[1]) + ' ' + p[0];
}
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
function fmtDay(iso){
  const p = String(iso).split('-');
  return parseInt(p[2], 10) + ' ' + (MONTHS[parseInt(p[1], 10) - 1] || p[1]) + ' ' + p[0];
}

// ═══════════════════════════════════════════════════════════
// LIVE EXCHANGE RATES
// The comparator's feeds, screen and cache key, so the two pages quote one
// rate on one day and a rate fetched on either serves both. The bundled file
// stays the rate the indices were priced at; only money crossing a border
// moves at the market rate.
// ═══════════════════════════════════════════════════════════
const LIVE_KEY = 'costofliving-comparator:live-fx';
const LIVE_TTL = 6 * 3600 * 1000;
const LIVE_TIMEOUT = 8000;
const LIVE_SANITY = 5;
const LIVE_SOURCES = [
  {
    name: 'ExchangeRate-API',
    home: 'https://www.exchangerate-api.com',
    url: 'https://open.er-api.com/v6/latest/USD',
    parse: j => {
      if(!j || j.result !== 'success' || !j.rates) throw new Error('bad payload');
      return { date: new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10), rates: j.rates };
    }
  },
  ...['https://latest.currency-api.pages.dev/v1/currencies/usd.min.json',
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json'
  ].map(url => ({
    name: 'Fawaz Ahmed\'s Currency API',
    home: 'https://github.com/fawazahmed0/exchange-api',
    url,
    parse: j => {
      if(!j || !j.usd || !j.date) throw new Error('bad payload');
      const rates = {};
      Object.keys(j.usd).forEach(k => { rates[k.toUpperCase()] = j.usd[k]; });
      return { date: j.date, rates };
    }
  })),
];
function cleanLive(raw, src){
  if(!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date) || raw.date < RATE_DATE) return null;
  const rates = {};
  Object.keys(RATES).forEach(c => {
    const v = Number(raw.rates[c]), b = RATES[c];
    if(isFinite(v) && v > 0 && b > 0 && v/b < LIVE_SANITY && b/v < LIVE_SANITY) rates[c] = v;
  });
  if(!Object.keys(rates).length) return null;
  return { rates, date: raw.date, source: src.name, url: src.home };
}
function readLiveCache(){
  try {
    const raw = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null');
    if(!raw || !raw.live || !raw.live.rates || !isFinite(raw.savedAt)) return null;
    const live = cleanLive(raw.live, { name: raw.live.source, home: raw.live.url });
    return live ? { live, savedAt: raw.savedAt } : null;
  } catch(e) { return null; }
}
async function fetchJson(url){
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), LIVE_TIMEOUT) : 0;
  try {
    const res = await fetch(url, { cache: 'no-cache', signal: ctl ? ctl.signal : undefined });
    if(!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally { clearTimeout(t); }
}
async function refreshLiveRates(){
  for(const src of LIVE_SOURCES){
    try {
      const live = cleanLive(src.parse(await fetchJson(src.url)), src);
      if(!live) continue;
      if(LIVE && LIVE.date > live.date) return;
      LIVE = live;
      try { localStorage.setItem(LIVE_KEY, JSON.stringify({ savedAt: Date.now(), live })); } catch(e) {}
      updateDataText();
      requestRender();
      return;
    } catch(e) { /* next source */ }
  }
}
function updateDataText(){
  const el = $('dataUpdatedText');
  if(!el) return;
  el.textContent = 'Cost of living data updated ' + META_COL + '. ';
  if(LIVE){
    el.append('Live exchange rates as of ' + fmtDay(LIVE.date) + ', from ');
    const a = document.createElement('a');
    a.href = LIVE.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = LIVE.source;
    el.append(a, '.');
  } else {
    el.append('Exchange rates updated ' + META_RATE + ' (live rates unavailable).');
  }
  if(HEALTH_META){
    const a = document.createElement('a');
    a.href = HEALTH_META.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'World Bank ICP ' + HEALTH_META.year;
    el.append(' Health care prices from the ', a, '.');
  }
  if(WAGES){
    const link = (href, text) => { const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = text; return a; };
    el.append(' Scaled salary: average net salaries from ', 'a crowd-sourced survey', ' (' + fmtDay(WAGES.metadata.avg.date) + '), median-to-average ratios from ',
      link(WAGES.metadata.median.url, 'ILOSTAT'), ' and national statistics offices, minimum wages from each country\'s, state\'s or city\'s own order.');
  }
}

// ═══════════════════════════════════════════════════════════
// THE COMPARATOR'S MATHS
// Copied from ../script.js. Change both or neither: _audit/run.mjs replays
// every city from the raw files and against the comparator page itself.
// ═══════════════════════════════════════════════════════════
function getCity(key){ return key ? CITY_MAP[key] : null; }
function cityKey(c){ return c.city + '|' + c.country; }
function getRate(curr){ return RATES[curr] || 0; }
// fromCurr per 1 toCurr at today's market rate: the live feed when it has
// both currencies, else the bundled pair, never one of each. 0 when unknown.
function marketFx(fromCurr, toCurr){
  const lf = LIVE && LIVE.rates[fromCurr], lt = LIVE && LIVE.rates[toCurr];
  if(lf && lt) return lf / lt;
  const fr = getRate(fromCurr), tr = getRate(toCurr);
  return (fr && tr) ? fr / tr : 0;
}
const UTIL_PARTS = [['electricity','elec',0.5],['water','water',0.2],['gas','gas',0.3]];
function idxInfo(city, key){
  if(!city) return {idx: null, missing: []};
  const val = v => ({idx: (v != null && v > 0) ? v : null, missing: []});
  if(key === 'rent') return val(city.rent_index_med);
  if(key === 'groceries') return val(city.groceries_index);
  if(key === 'eating_out') return val(city.eating_out_index);
  if(key === 'electricity') return val(city.elec);
  if(key === 'water') return val(city.water);
  if(key === 'gas_util') return val(city.gas);
  if(key === 'fuel') return val(city.fuel);
  if(key === 'health') return val(city.health);
  if(key === 'coli_no_housing') return val(city.coli_no_housing);
  if(key === 'coli_with_housing') return val(city.coli_with_housing);
  if(key === 'currency_only') return {idx: 100, missing: []};
  if(key === 'utilities'){
    let acc = 0, wt = 0; const missing = [];
    UTIL_PARTS.forEach(([label, prop, w]) => {
      const v = city[prop];
      if(v != null && v > 0){ acc += w * v; wt += w; } else missing.push(label);
    });
    return {idx: wt > 0 ? acc / wt : null, missing};
  }
  return {idx: null, missing: []};
}
function getIdx(city, key){ return idxInfo(city, key).idx; }
// One expense row from one city to another, at the rate the indices were
// priced at. Remittance and travel are money crossing the border, so they
// move at today's market rate. null when no honest estimate exists.
function convertExpense(amount, fromCity, toCity, indexKey){
  if(!fromCity || !toCity) return null;
  if(!amount) return 0;
  const fi = getIdx(fromCity, indexKey), ti = getIdx(toCity, indexKey);
  if(fi == null || ti == null || fi <= 0) return null;
  if(indexKey === 'currency_only'){ const fx = marketFx(fromCity.currency, toCity.currency); return fx ? amount / fx : null; }
  const fr = getRate(fromCity.currency), tr = getRate(toCity.currency);
  if(!fr || !tr) return null;
  return amount / fr * (ti / fi) * tr;
}
const CATS = [
  {id:'rent',        label:'Rent',                 index:'rent'},
  {id:'groceries',   label:'Groceries',            index:'groceries'},
  {id:'eating_out',  label:'Eating out',           index:'eating_out'},
  {id:'utilities',   label:'Utilities',            index:'utilities'},
  {id:'electricity', label:'Electricity',          index:'electricity'},
  {id:'water',       label:'Water',                index:'water'},
  {id:'gas_util',    label:'Gas',                  index:'gas_util'},
  {id:'fuel',        label:'Fuel',                 index:'fuel'},
  {id:'medical',     label:'Medical care',         index:'health'},
  {id:'health_insurance', label:'Health insurance', index:'health'},
  {id:'remittance',  label:'Remittance',           index:'currency_only'},
  {id:'intl_travel', label:'International travel', index:'currency_only'},
  {id:'other',       label:'Other',                index:'coli_no_housing'},
];
const catOf = id => CATS.find(c => c.id === id) || CATS[CATS.length - 1];

// ═══════════════════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════════════════
const VIEWS = {
  required: [['salary', 'Required net salary'], ['living', 'Living cost'], ['savings', 'Nominal savings'], ['ratio', 'Savings ratio']],
  global:   [['living', 'Living cost'], ['savings', 'Nominal savings'], ['ratio', 'Savings ratio']],
  scaled:   [['salary', 'Scaled salary'], ['living', 'Living cost'], ['savings', 'Nominal savings'], ['ratio', 'Savings ratio']],
};
const MODES = Object.keys(VIEWS);
const VIEW_DEFAULT = { required: 'salary', global: 'savings', scaled: 'salary' };
// Scaled salary mode's yardsticks: what your salary is a multiple of.
const SCALES = {
  min:    { label: 'Minimum wage',   word: 'minimum wage' },
  avg:    { label: 'Average salary', word: 'average net salary' },
  median: { label: 'Median salary',  word: 'median net salary' },
};
// A city this populous counts as major whether or not it is a capital.
const MAJOR_POP = 1e6;
const S = {
  fromKey: '', salary: 0,
  detail: 'simple', expense: 0, housing: 'include',
  rows: [{catId: 'rent', amount: 0}],
  mode: 'required', target: 'ratio',
  scale: 'avg',                   // Scaled salary mode's yardstick
  views: clone(VIEW_DEFAULT),     // the view each mode was last left on
  majorOnly: false,               // the map shows major cities only (state saved before it existed shows all)
};
const S_DEFAULTS = clone(S);
let persist = null;

// Repairs a restored or hand-edited state so every field holds a value the
// page can draw.
function normalise(){
  const num = v => { const n = Number(v); return isFinite(n) && n > 0 ? n : 0; };
  if(!getCity(S.fromKey)) S.fromKey = '';
  S.salary = num(S.salary); S.expense = num(S.expense);
  if(S.detail !== 'detailed') S.detail = 'simple';
  if(S.housing !== 'exclude') S.housing = 'include';
  if(!MODES.includes(S.mode)) S.mode = 'required';
  if(S.target !== 'nominal') S.target = 'ratio';
  if(!SCALES[S.scale]) S.scale = 'avg';
  if(!Array.isArray(S.rows) || !S.rows.length) S.rows = clone(S_DEFAULTS.rows);
  S.rows = S.rows.map(r => ({catId: catOf(r && r.catId).id, amount: num(r && r.amount)}));
  if(!S.views || typeof S.views !== 'object') S.views = clone(VIEW_DEFAULT);
  MODES.forEach(m => {
    if(!VIEWS[m].some(v => v[0] === S.views[m])) S.views[m] = VIEW_DEFAULT[m];
  });
  S.majorOnly = S.majorOnly === true;
}
// The views a mode offers right now. In Required salary mode the target is
// matched in every city, so its own view would read the same everywhere and
// is left out. The view saved for a mode is kept, and shown again once it
// tells cities apart.
const viewsOf = mode => VIEWS[mode].filter(([k]) => !(mode === 'required' && k === (S.target === 'ratio' ? 'ratio' : 'savings')));
const view = () => viewsOf(S.mode).some(v => v[0] === S.views[S.mode]) ? S.views[S.mode] : VIEW_DEFAULT[S.mode];
const fromExpense = () => S.detail === 'detailed' ? S.rows.reduce((s, r) => s + (r.amount || 0), 0) : (S.expense || 0);
const coliKey = () => S.housing === 'include' ? 'coli_with_housing' : 'coli_no_housing';

// ═══════════════════════════════════════════════════════════
// ENGINE
// Every city's month, worked out the way the comparator works out one
// column. All money is a month, net of tax.
//
//   E     the same lifestyle's cost there, in its own currency
//   fx    your currency per 1 of its currency, at today's market rate
//   Required salary mode, Savings ratio target:   salary = E / (1 - r)
//   Required salary mode, Nominal savings target: salary = E + savings / fx
//   Global salary mode:                           salary = your salary / fx
//   Scaled salary mode:                           salary = your salary / W_home * W
//
// where r is the share of pay you save now and W is a city's pay yardstick in
// its own currency (its average or median net salary, or its minimum wage), so
// a scaled salary keeps the same multiple of local pay and no exchange rate
// enters it. Savings are salary - E, the ratio savings / salary. Every figure
// is shown in your currency (x fx) first.
//
// One number orders every view: q, the city's living cost in your currency
// over yours. Each view is a monotone function of it, so the dots are
// coloured on q alone and keep their colour as the view changes.
//
// Scaled salary mode pays each city differently, so q no longer orders it.
// Its colour is cq, the share of pay the lifestyle takes there over the share
// it takes at home: (E / salary) / (your living cost / your salary). Below 1
// your pay goes further. In Global salary mode cq is q exactly, and in every
// mode a city falls short where cq passes your salary over your living cost.
// Outside Scaled salary mode cq is set to q itself.
// ═══════════════════════════════════════════════════════════
function destExpense(from, to, fe){
  if(S.detail === 'detailed'){
    let tot = 0;
    for(const row of S.rows){
      const v = convertExpense(row.amount || 0, from, to, catOf(row.catId).index);
      if(v == null || !isFinite(v)) return null;
      tot += v;
    }
    return tot;
  }
  // The comparator's estDestExpense: a ratio of local prices.
  if(!fe) return 0;
  const ck = coliKey(), fi = getIdx(from, ck), ti = getIdx(to, ck);
  const fr = getRate(from.currency), tr = getRate(to.currency);
  const priced = (fr && tr) ? fr / tr : NaN;
  if(!fi || !ti || !isFinite(priced)) return null;
  return fe * (1 / priced) * (ti / fi);
}

// A city's yardstick for Scaled salary mode, a month in its own currency:
// {v} or {v: null, why}.
function wageOf(c, scale){
  scale = scale || S.scale;
  const w = c && c.wage;
  if(!WAGES) return { v: null, why: 'The pay data could not load.' };
  if(!w) return { v: null, why: 'No pay data for ' + c.city + '.' };
  if(scale === 'min') return w.min > 0 ? { v: w.min } : { v: null, why: 'No minimum wage: ' + w.min_why + '.' };
  if(!(w.avg > 0)) return { v: null, why: 'No average salary: ' + (w.avg_why || 'the survey has no salary data for it') + '.' };
  if(scale === 'avg') return { v: w.avg };
  const k = WAGES.countries[c.country] || {};
  return k.ratio > 0 ? { v: w.avg * k.ratio } : { v: null, why: 'No median for ' + c.country + ': ' + (k.ratio_why || 'no survey reports one') + '.' };
}

let RESULT = null;
function compute(){
  const from = getCity(S.fromKey);
  if(!from || !CITIES.length) return null;
  const fc = from.currency;
  const fe = fromExpense(), sal = S.salary || 0, fSav = sal - fe;
  const r = sal > 0 ? fSav / sal : 0;
  const ready = sal > 0 && fe > 0;
  const scaled = S.mode === 'scaled';
  const wh = scaled ? wageOf(from) : null;
  const mult = wh && wh.v > 0 ? sal / wh.v : null;
  const rows = CITIES.map(c => {
    const o = { key: cityKey(c), c, cur: c.currency, home: c === from, E: null, fx: 0, sal: null, sav: null, ratio: null, q: null, cq: null, W: null, neg: false };
    if(scaled) o.W = wageOf(c).v;
    o.E = destExpense(from, c, fe);
    o.fx = marketFx(fc, c.currency);
    if(o.E == null || !(o.fx > 0)) return o;
    if(S.mode === 'global'){
      o.sal = sal / o.fx;
    } else if(scaled){
      // The home city's own yardstick cancels, so it keeps your salary exactly.
      o.sal = o.home ? sal : (mult != null && o.W > 0 ? mult * o.W : null);
    } else if(S.target === 'ratio'){
      // A 100% ratio, or a city with nothing to spend, is matched at any
      // salary, so there is no single figure.
      o.sal = (o.E > 0 && r < 1) ? o.E / (1 - r) : null;
    } else {
      // Written as each comparator mode writes it, so the two agree to the
      // last binary digit: Simple multiplies by 1/rate, Detailed divides.
      o.sal = o.E + (S.detail === 'detailed' ? fSav / o.fx : fSav * (1 / o.fx));
    }
    if(o.sal != null){
      o.sav = o.sal - o.E;
      o.ratio = o.sal > 0 ? o.sav / o.sal : null;
    }
    if(fe > 0) o.q = o.E * o.fx / fe;
    o.cq = !scaled ? o.q : (o.q != null && o.sal > 0 && sal > 0) ? (o.E / o.sal) / (fe / sal) : null;
    // Below zero by more than rounding noise: the city costs more than the
    // salary it is given, which only a salary fixed from outside can do.
    o.neg = S.mode !== 'required' && o.sav != null && o.sav < -1e-9 * Math.max(1, Math.abs(o.sal));
    return o;
  });
  const home = rows.find(o => o.home);
  const valid = rows.filter(o => o.cq != null && isFinite(o.cq) && o.sal != null);
  const byQ = valid.slice().sort((a, b) => a.cq - b.cq || a.c.city.localeCompare(b.c.city));
  const cheaper = valid.filter(o => !o.home && o.cq < 1 - 5e-4).length;
  const dearer = valid.filter(o => !o.home && o.cq > 1 + 5e-4).length;
  const short = valid.filter(o => o.neg).length;
  RESULT = { from, fc, fe, sal, fSav, r, ready, rows, home, valid, byQ, cheaper, dearer, short, wh, mult,
             nodata: rows.filter(o => o.cq == null || o.sal == null).length };
  RESULT.scale = buildScale(RESULT);
  return RESULT;
}

// The figure a view shows for a city: [in your currency, in its own] or a
// ratio. null when the city has none.
function viewValue(o, v){
  v = v || view();
  if(v === 'ratio') return o.ratio == null ? null : { ratio: o.ratio };
  const local = v === 'salary' ? o.sal : v === 'living' ? o.E : o.sav;
  if(local == null || !isFinite(local) || !(o.fx > 0)) return null;
  return { from: local * o.fx, local };
}

// ═══════════════════════════════════════════════════════════
// COLOUR
// A diverging scale on log q around your city: blue for cheaper, amber for
// dearer, each arm stretched to its own most extreme city so the cheapest
// and the dearest wear the deepest shade. In Global salary mode a city whose
// costs outrun the salary takes the red arm instead, from break-even out to
// the dearest city. Scaled salary mode draws the same scale on cq, and its
// red arm too.
// ═══════════════════════════════════════════════════════════
let C = {};
function readColors(){
  const cs = getComputedStyle(document.body), v = n => cs.getPropertyValue(n).trim();
  C = {
    sea: v('--cm-sea'), land: v('--cm-land'), border: v('--cm-border'), coast: v('--cm-coast'),
    label: v('--cm-label'), muted: v('--cm-label-muted'), halo: v('--cm-halo'),
    mid: v('--cm-mid'), home: v('--cm-home'), nodata: v('--cm-nodata'), ring: v('--cm-ring'), hover: v('--cm-hover'),
    cheap: [1, 2, 3].map(i => v('--cm-cheap-' + i)),
    dear: [1, 2, 3].map(i => v('--cm-dear-' + i)),
    neg: [1, 2, 3].map(i => v('--cm-neg-' + i)),
  };
}
function hexRgb(h){
  h = String(h).replace('#', '');
  if(h.length === 3) h = h.split('').map(x => x + x).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
// t in 0..1 along mid -> stop1 -> stop2 -> stop3.
function ramp(stops, t){
  const pts = [C.mid].concat(stops).map(hexRgb);
  t = Math.max(0, Math.min(1, t)) * 3;
  const i = Math.min(2, Math.floor(t)), f = t - i, a = pts[i], b = pts[i + 1];
  return 'rgb(' + a.map((x, j) => Math.round(x + (b[j] - x) * f)).join(',') + ')';
}
function buildScale(R){
  const qs = R.valid.map(o => o.cq).filter(q => q > 0);
  const lo = Math.min(1, ...qs), hi = Math.max(1, ...qs);
  // Where the salary is fixed from outside, the break-even is salary over living cost.
  const qb = S.mode !== 'required' && R.fe > 0 ? R.sal / R.fe : Infinity;
  const dearTop = Math.max(1, Math.min(hi, qb));
  return { lo, hi, qb, dearTop };
}
// 0..1 along an arm. Mid-scale cities get a slight lift (t^0.8) so a city
// 10% off yours already reads as a colour.
const lift = t => Math.pow(Math.max(0, Math.min(1, t)), 0.8);
function colorOf(o){
  const R = RESULT, sc = R && R.scale;
  const q = o.cq;
  if(!sc || q == null || o.sal == null || !(q > 0)) return null;
  if(o.neg){
    const span = Math.log(sc.hi / sc.qb);
    return ramp(C.neg, span > 0 ? 0.25 + 0.75 * lift(Math.log(q / sc.qb) / span) : 1);
  }
  if(q < 1){
    const span = Math.log(sc.lo);
    return span < 0 ? ramp(C.cheap, lift(Math.log(q) / span)) : C.mid;
  }
  const span = Math.log(sc.dearTop);
  return span > 0 ? ramp(C.dear, lift(Math.log(q) / span)) : C.mid;
}
// Which arm a city is on, for the audit and the legend: cheap, dear, neg, mid.
function armOf(o){
  if(o.cq == null || o.sal == null) return 'nodata';
  if(o.neg) return 'neg';
  if(o.cq < 1 - 5e-4) return 'cheap';
  if(o.cq > 1 + 5e-4) return 'dear';
  return 'mid';
}

// ═══════════════════════════════════════════════════════════
// FORMATTERS
// ═══════════════════════════════════════════════════════════
function fmtN(v, d = 0){
  if(v == null || !isFinite(v)) return '—';
  return Number(v).toLocaleString('en-AU', {minimumFractionDigits: d, maximumFractionDigits: d});
}
function fmtC(v, curr, compact){
  if(v == null || !isFinite(v)) return '—';
  const n = Number(v), abs = Math.abs(n), sign = n < 0 ? '-' : '';
  if(compact && abs >= 1e9) return sign + curr + ' ' + (abs / 1e9).toFixed(1) + 'B';
  if(compact && abs >= 1e6) return sign + curr + ' ' + (abs / 1e6).toFixed(abs >= 1e8 ? 0 : 1) + 'M';
  if(compact && abs >= 1e5) return sign + curr + ' ' + Math.round(abs / 1e3) + 'K';
  return sign + curr + ' ' + fmtN(abs);
}
const fmtP = (v, d = 1) => (v != null && isFinite(v)) ? (v * 100).toFixed(d) + '%' : '—';
// "23% cheaper than Perth" from q.
function relText(o, homeName){
  if(o.home) return 'Your city, the baseline';
  if(o.q == null) return '';
  const d = o.q - 1;
  if(Math.abs(d) < 5e-4) return 'Same living cost as ' + homeName;
  return Math.round(Math.abs(d) * 100) + '% ' + (d < 0 ? 'cheaper' : 'dearer') + ' than ' + homeName;
}
// "-12%" or "+8%" against your city; under half a percent either way is "same".
const pctRel = q => { const p = Math.round(Math.abs(q - 1) * 100); return p ? (q < 1 ? '-' : '+') + p + '%' : 'same'; };
// "1.35×" for your salary as a multiple of a yardstick.
const fmtX = m => (m != null && isFinite(m)) ? (m >= 10 ? m.toFixed(1) : m.toFixed(2)) + '×' : '—';
// "Pay goes 23% further than in Perth" from cq, for Scaled salary mode.
function reachText(o, homeName){
  if(o.home) return 'Your city, the baseline';
  if(o.cq == null) return '';
  const d = 1 / o.cq - 1;
  if(Math.abs(d) < 5e-4) return 'Pay goes as far as in ' + homeName;
  return 'Pay goes ' + Math.round(Math.abs(d) * 100) + '% ' + (d > 0 ? 'further' : 'less far') + ' than in ' + homeName;
}

// ═══════════════════════════════════════════════════════════
// MONEY FIELDS
// ═══════════════════════════════════════════════════════════
const MONEY_FMT = {maxDecimals: 2};
function parseNum(val){
  if(typeof val === 'number') return isFinite(val) ? val : 0;
  const n = Number(String(val == null ? '' : val).replace(/,/g, '').replace(/[^\d.]/g, ''));
  return isFinite(n) ? n : 0;
}
const moneyText = n => n > 0 ? Number(n).toLocaleString('en-AU', {minimumFractionDigits: 0, maximumFractionDigits: 2}) : '';
function wireMoney(el, onValue){
  el.addEventListener('input', () => {
    if(String(el.value).trim() !== '') SharedFmt.liveFormat(el, MONEY_FMT);
    onValue(parseNum(el.value));
    requestRender();
  });
  // SharedBounds pulls a value past data-max back on change; follow it.
  el.addEventListener('change', () => { onValue(parseNum(el.value)); requestRender(); });
  el.addEventListener('blur', () => { el.value = moneyText(parseNum(el.value)); });
}

// ═══════════════════════════════════════════════════════════
// CITY PICKER (the comparator's searchable combobox)
// ═══════════════════════════════════════════════════════════
function placeOpenCityDrops(){ document.querySelectorAll('.city-dropdown.open').forEach(d => d._place && d._place()); }
window.addEventListener('scroll', placeOpenCityDrops, {passive: true, capture: true});
window.addEventListener('resize', placeOpenCityDrops, {passive: true});
function buildCityPicker(containerId, currentKey, onSelect){
  const wrap = $(containerId);
  if(!wrap) return;
  const current = getCity(currentKey);
  const input = document.createElement('input');
  input.type = 'text'; input.className = 'city-search combo-input txt-input'; input.placeholder = 'Search city…';
  input.autocomplete = 'off'; input.id = 'fromSearch';
  input.setAttribute('aria-label', 'Your city');
  if(current){ input.value = current.city + ', ' + current.country; input.classList.add('has-value'); }
  const drop = document.createElement('div');
  drop.className = 'city-dropdown combo-list';
  drop.setAttribute('role', 'listbox');
  const btnClear = document.createElement('button');
  btnClear.type = 'button'; btnClear.className = 'city-clear'; btnClear.innerHTML = SharedIcon.svg('clear');
  btnClear.setAttribute('tabindex', '-1'); btnClear.setAttribute('aria-label', 'Clear'); btnClear.title = 'Clear';
  btnClear.addEventListener('mousedown', e => {
    e.preventDefault();
    input.value = ''; input.classList.remove('has-value');
    drop.classList.remove('open');
    onSelect(null);
    input.focus();
  });
  wrap.innerHTML = ''; wrap.appendChild(input); wrap.appendChild(btnClear); wrap.appendChild(drop);
  let focusIdx = -1;
  function renderDrop(q){
    const terms = q.toLowerCase().split(/[\s,]+/).filter(Boolean);
    const filtered = CITIES.filter(c => {
      const hay = (c.city + ' ' + c.country + ' ' + c.currency).toLowerCase();
      return terms.every(t => hay.includes(t));
    });
    // Cities whose own name starts with what was typed come first, then names
    // that hold it, so "Lon" puts London above Barcelona.
    if (terms.length) {
      const t0 = terms[0], rank = c => { const n = c.city.toLowerCase(); return n.startsWith(t0) ? 0 : n.includes(t0) ? 1 : 2; };
      filtered.sort((a, b) => rank(a) - rank(b));
    }
    filtered.splice(60);
    const curKey = current ? cityKey(current) : '';
    drop.innerHTML = filtered.length
      ? filtered.map((c, i) => { const k = cityKey(c); return `<div class="city-opt combo-opt${k === curKey ? ' selected' : ''}" role="option" data-key="${esc(k)}" data-idx="${i}"><span class="combo-main">${esc(c.city)}</span><span class="combo-chip" title="${esc(c.country)}">${esc(c.country)}</span></div>`; }).join('')
      : '<div class="combo-empty">No city matches</div>';
    focusIdx = -1;
    drop.querySelectorAll('.city-opt').forEach(el => {
      el.addEventListener('mousedown', e => {
        e.preventDefault();
        const city = getCity(el.dataset.key);
        input.value = city.city + ', ' + city.country; input.classList.add('has-value');
        drop.classList.remove('open');
        input.blur();
        onSelect(el.dataset.key);
      });
    });
  }
  function placeDrop(){ if(drop.classList.contains('open')) SharedDropdown.place(input, drop, {minWidth: 300, maxHeight: 260, onAway: () => { drop.classList.remove('open'); input.blur(); }}); }
  drop._place = placeDrop;
  function openDrop(){ drop.classList.add('open'); placeDrop(); }
  input.addEventListener('focus', () => { input.select(); renderDrop(''); openDrop(); });
  input.addEventListener('input', () => { renderDrop(input.value); openDrop(); input.classList.remove('has-value'); });
  input.addEventListener('blur', () => setTimeout(() => {
    drop.classList.remove('open');
    const c = getCity(S.fromKey);
    input.value = c ? c.city + ', ' + c.country : '';
    input.classList.toggle('has-value', !!c);
  }, 150));
  input.addEventListener('keydown', e => {
    const opts = drop.querySelectorAll('.city-opt');
    if(e.key === 'ArrowDown'){ e.preventDefault(); focusIdx = Math.min(focusIdx + 1, opts.length - 1); }
    else if(e.key === 'ArrowUp'){ e.preventDefault(); focusIdx = Math.max(focusIdx - 1, -1); }
    else if(e.key === 'Enter'){ e.preventDefault(); const o = opts[focusIdx < 0 ? 0 : focusIdx]; if(o) o.dispatchEvent(new MouseEvent('mousedown')); return; }
    else if(e.key === 'Escape'){ input.blur(); return; }
    opts.forEach((o, i) => o.classList.toggle('focused', i === focusIdx));
    if(focusIdx >= 0) opts[focusIdx].scrollIntoView({block: 'nearest'});
  });
}
function mountFromPicker(){
  buildCityPicker('fromPicker', S.fromKey, key => {
    S.fromKey = key || '';
    clearPresetMark();
    syncInputs();
    requestRender();
    if(key && mapReady) flyTo(homeTransform(), 900);
  });
}

// ═══════════════════════════════════════════════════════════
// INPUTS
// ═══════════════════════════════════════════════════════════
const TIPS = {
  housing: {
    include: '<strong>Include:</strong> rent or a mortgage is part of your living cost, scaled by the index with housing.',
    exclude: '<strong>Exclude:</strong> your living cost leaves housing out, as when an employer pays for it.',
  },
  mode: {
    required: '<strong>Required salary:</strong> the net salary each city needs for your lifestyle and your savings target.',
    global: '<strong>Global salary:</strong> your own salary in every city, at today\'s exchange rate, and what it leaves you after the same lifestyle.',
    scaled: '<strong>Scaled salary:</strong> your salary as a multiple of your city\'s pay, given the same multiple of each city\'s pay, and what it leaves you after the same lifestyle.',
  },
  target: {
    ratio: '<strong>Savings ratio:</strong> each city\'s salary saves the same share of pay as you save now.',
    nominal: '<strong>Nominal savings:</strong> each city\'s salary saves the same amount as you save now, at today\'s exchange rate.',
  },
};
function setSeg(groupId, val){
  document.querySelectorAll('#' + groupId + ' .seg-btn').forEach(b => {
    const on = b.dataset.val === val;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}
// ═══════════════════════════════════════════════════════════
// GLOBAL INCOME TAX CALCULATOR LINK
//
// Salaries here are net. Where a city's tax rules are loaded in the Global
// Income Tax Calculator, a short link points there: under your own salary to
// turn a known gross into net, and on a city's card to find the gross that
// leaves the net salary it shows. Copied from the comparator's gitcHint (keep
// the coverage lists the same as ../script.js, which mirrors that tool's
// engine.js). Opens in a new tab so the map stays as it is.
// ═══════════════════════════════════════════════════════════
const GITC_COUNTRY = {
  'Australia':'AU','Singapore':'SG','United Kingdom':'GB','Germany':'DE','United States':'US','Canada':'CA','France':'FR',
  'Netherlands':'NL','Belgium':'BE','Switzerland':'CH','Italy':'IT','Spain':'ES','Portugal':'PT','Norway':'NO','Sweden':'SE',
  'Finland':'FI','Estonia':'EE','Japan':'JP','South Korea':'KR','China':'CN','Taiwan (China)':'TW','Hong Kong (China)':'HK',
  'Indonesia':'ID','Malaysia':'MY','Thailand':'TH','United Arab Emirates':'AE','Saudi Arabia':'SA','Qatar':'QA','Bahrain':'BH',
  'Kuwait':'KW','Oman':'OM'
};
const GITC_ONE_CITY = { CH:'Zurich', IT:'Milan', ES:'Madrid', JP:'Tokyo', CN:'Shanghai' };
const GITC_US_NOT_LOADED = ['AL','CT','ME','MN','NM','OH','OR','RI','SC','UT','WI'];
const GITC_CA_PROV = {
  'Toronto':'ON','Markham':'ON','Ottawa':'ON','Hamilton':'ON','London':'ON','Kitchener':'ON','Mississauga':'ON','Kingston':'ON',
  'Brampton':'ON','St.Catharines':'ON','Windsor':'ON','Victoria':'BC','Nanaimo, BC':'BC','Vancouver':'BC','Kamloops':'BC',
  'Surrey':'BC','Kelowna':'BC','Calgary':'AB','Edmonton':'AB','Red Deer':'AB','Quebec City':'QC','Montreal':'QC'
};
const GITC_SCOTLAND = ['Glasgow','Edinburgh','Aberdeen','Dundee','Inverness','Stirling','Perth'];
const GITC_PT_ISLANDS = ['Funchal','Ponta Delgada','Angra do Heroismo'];
// The calculator's fields for a city, or null when its rules are not loaded there.
function gitcJob(city){
  if(!city) return null;
  const code = GITC_COUNTRY[city.country];
  if(!code) return null;
  if(GITC_ONE_CITY[code] && GITC_ONE_CITY[code] !== city.city) return null;
  const job = { country: code };
  if(code === 'US'){
    const m = /,\s*([A-Z]{2})$/.exec(city.city);
    if(!m || GITC_US_NOT_LOADED.includes(m[1])) return null;
    job.usState = m[1];
    if(m[1] === 'NY' && /^New York\b/.test(city.city)) job.usNyc = 'true';
  } else if(code === 'CA'){
    if(!GITC_CA_PROV[city.city]) return null;
    job.caProv = GITC_CA_PROV[city.city];
  } else if(code === 'GB'){
    job.ukRegion = GITC_SCOTLAND.includes(city.city) ? 'sco' : 'ruk';
  } else if(code === 'PT' && GITC_PT_ISLANDS.includes(city.city)) return null;
  return job;
}
// kind 'gross': the reader may know a gross salary there. kind 'need': the
// net salary there, monthly, in the city's currency.
function gitcLink(city, kind, monthly){
  const job = gitcJob(city);
  if(!job) return '';
  const q = Object.assign({ from: 'col' }, job, kind === 'need'
    ? { dir: 'net', amount: Math.max(0, Math.round(monthly || 0)), period: 'monthly' }
    : { dir: 'gross', period: 'monthly' });
  const href = '../../global-income-tax-calculator/#' + Object.keys(q).map(k => k + '=' + encodeURIComponent(q[k])).join('&');
  const place = esc(city.city);
  const icon = '<svg class="gitc-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M3 10h14M10 3c1.9 2 2.9 4.4 2.9 7s-1 5-2.9 7c-1.9-2-2.9-4.4-2.9-7s1-5 2.9-7z"/></svg>';
  const lead = kind === 'need'
    ? '<strong>' + place + '</strong> is covered by the Global Income Tax Calculator.'
    : 'Know the gross salary? <strong>' + place + '</strong> is covered by the Global Income Tax Calculator.';
  const go = kind === 'need' ? 'Find the gross salary that leaves this net income' : 'Find your net salary';
  return '<a class="gitc-hint" href="' + href + '" target="_blank" rel="noopener">' + icon + '<span class="gitc-text">' + lead + ' <span class="gitc-go">' + go + ' ↗</span></span></a>';
}

function syncInputs(){
  const from = getCity(S.fromKey);
  const cur = from ? from.currency : '';
  document.querySelectorAll('.cur-tag').forEach(t => { t.textContent = cur || '¤'; });
  $('fromCurrNote').textContent = from ? 'Every figure leads with ' + cur + ', the ' + from.city + ' currency.' : 'Its currency is the one every figure leads with.';
  const gitc = gitcLink(from, 'gross');
  $('fromGitc').innerHTML = gitc; $('fromGitc').hidden = !gitc;
  if(document.activeElement !== $('salary')) $('salary').value = moneyText(S.salary);
  if(document.activeElement !== $('expense')) $('expense').value = moneyText(S.expense);
  setSeg('detailGroup', S.detail); setSeg('housingGroup', S.housing);
  setSeg('modeGroup', S.mode); setSeg('targetGroup', S.target); setSeg('scaleGroup', S.scale);
  $('housingTip').setAttribute('data-tip', TIPS.housing[S.housing]);
  $('modeTip').setAttribute('data-tip', TIPS.mode[S.mode]);
  $('targetTip').setAttribute('data-tip', TIPS.target[S.target]);
  $('simpleBox').hidden = S.detail !== 'simple';
  $('detailBox').hidden = S.detail !== 'detailed';
  $('targetRow').hidden = S.mode !== 'required';
  $('scaleRow').hidden = S.mode !== 'scaled';
  renderRows();
  renderViewSeg();
  syncMajorBtn();
}
function renderRows(){
  const box = $('rows'), cur = (getCity(S.fromKey) || {}).currency || '¤';
  const active = document.activeElement;
  if(active && box.contains(active) && active.classList.contains('row-amt')) { updateRowsTotal(); return; }
  box.innerHTML = S.rows.map((r, i) => `
    <div class="exp-row" data-i="${i}">
      <select class="row-cat" aria-label="Category of row ${i + 1}">${CATS.map(c => `<option value="${c.id}"${c.id === r.catId ? ' selected' : ''}>${c.label}</option>`).join('')}</select>
      <div class="affix-wrap"><span class="prefix cur-tag">${esc(cur)}</span><input class="affix-input row-amt" type="text" inputmode="decimal" data-min="0" data-max="100000000000" placeholder="0" autocomplete="off" value="${moneyText(r.amount)}" aria-label="${esc(catOf(r.catId).label)} a month"/></div>
      ${S.rows.length > 1 ? SharedIcon.button('trash', 'Remove this row', 'row-del', `data-i="${i}"`) : '<span></span>'}
    </div>`).join('');
  box.querySelectorAll('.exp-row').forEach(el => {
    const i = +el.dataset.i;
    el.querySelector('.row-cat').addEventListener('change', e => { S.rows[i].catId = catOf(e.target.value).id; clearPresetMark(); syncInputs(); requestRender(); });
    wireMoney(el.querySelector('.row-amt'), v => { S.rows[i].amount = v; clearPresetMark(); updateRowsTotal(); });
    const del = el.querySelector('.row-del');
    if(del) del.addEventListener('click', () => { S.rows.splice(i, 1); clearPresetMark(); syncInputs(); requestRender(); });
  });
  updateRowsTotal();
}
function updateRowsTotal(){
  const cur = (getCity(S.fromKey) || {}).currency || '¤';
  $('rowsTotal').innerHTML = '<span>Living cost</span><strong>' + fmtC(fromExpense(), cur) + ' /mo</strong>';
}
function renderViewSeg(){
  const g = $('viewGroup');
  // Keyed on the labels too: two modes can share views under different names.
  const want = viewsOf(S.mode).map(v => v.join(':')).join(',');
  if(g.dataset.views !== want){
    g.dataset.views = want;
    g.innerHTML = viewsOf(S.mode).map(([k, l]) => `<button class="seg-btn" type="button" data-val="${k}">${l}</button>`).join('');
  }
  setSeg('viewGroup', view());
}
function wireInputs(){
  wireMoney($('salary'), v => { S.salary = v; clearPresetMark(); });
  wireMoney($('expense'), v => { S.expense = v; clearPresetMark(); });
  const seg = (id, fn) => $(id).addEventListener('click', e => {
    const b = e.target.closest('.seg-btn');
    if(!b) return;
    fn(b.dataset.val);
    syncInputs();
    requestRender();
  });
  seg('detailGroup', v => { S.detail = v; clearPresetMark(); });
  seg('housingGroup', v => { S.housing = v; clearPresetMark(); });
  seg('modeGroup', v => { S.mode = v; clearPresetMark(); });
  seg('targetGroup', v => { S.target = v; clearPresetMark(); });
  seg('scaleGroup', v => { S.scale = v; clearPresetMark(); });
  seg('viewGroup', v => { S.views[S.mode] = v; });
  $('addRow').addEventListener('click', () => {
    const used = new Set(S.rows.map(r => r.catId));
    const next = CATS.find(c => !used.has(c.id)) || catOf('other');
    S.rows.push({catId: next.id, amount: 0});
    clearPresetMark(); syncInputs(); requestRender();
    const amts = document.querySelectorAll('#rows .row-amt');
    if(amts.length) amts[amts.length - 1].focus();
  });
  $('themeToggle').addEventListener('click', () => {
    document.body.classList.toggle('light');
    $('themeToggle').textContent = document.body.classList.contains('light') ? '🌙 Dark' : '☀️ Light';
    readColors();
    requestRender();
  });
}

// ═══════════════════════════════════════════════════════════
// QUICK START
// A single professional's month, net of tax, in each home city's currency,
// leaving a round savings ratio. Five are the comparator's own budgets; Perth
// is a one-bedroom renter driving to work. Each opens from the defaults.
// ═══════════════════════════════════════════════════════════
const QUICK_START = {
  sg:  {from: ['Singapore', 'Singapore'], salary: 8000,
        rows: [['rent', 3500], ['groceries', 600], ['eating_out', 700], ['utilities', 200], ['other', 1000]]},
  jkt: {from: ['Jakarta', 'Indonesia'], salary: 25000000,
        rows: [['rent', 7000000], ['groceries', 3000000], ['eating_out', 2500000], ['utilities', 1200000], ['fuel', 800000], ['other', 3000000]]},
  per: {from: ['Perth', 'Australia'], salary: 6500,
        rows: [['rent', 2400], ['groceries', 600], ['eating_out', 400], ['utilities', 250], ['fuel', 250], ['other', 650]]},
  nyc: {from: ['New York, NY', 'United States'], salary: 8500,
        rows: [['rent', 4000], ['groceries', 600], ['eating_out', 700], ['utilities', 200], ['other', 1300]]},
  lon: {from: ['London', 'United Kingdom'], salary: 4500,
        rows: [['rent', 2100], ['groceries', 350], ['eating_out', 400], ['utilities', 250], ['other', 500]]},
  dxb: {from: ['Dubai', 'United Arab Emirates'], salary: 30000,
        rows: [['rent', 9000], ['groceries', 2000], ['eating_out', 2000], ['utilities', 800], ['fuel', 400], ['other', 3800]]},
};
function applyQuickStart(id){
  const q = QUICK_START[id];
  if(!q || !CITIES.length) return;
  const majorOnly = S.majorOnly;   // how the map is filtered is the reader's, not the preset's
  Object.keys(S).forEach(k => { delete S[k]; });
  Object.assign(S, clone(S_DEFAULTS));
  S.majorOnly = majorOnly;
  const c = CITIES.find(x => x.city === q.from[0] && x.country === q.from[1]);
  S.fromKey = c ? cityKey(c) : '';
  S.salary = q.salary;
  S.detail = 'detailed';
  S.rows = q.rows.map(([catId, amount]) => ({catId, amount}));
  // The same budget as one figure, for a reader who switches to Simple.
  S.expense = S.rows.reduce((s, r) => s + r.amount, 0);
  mountFromPicker();
  syncInputs();
  document.querySelectorAll('.quick-start-btn').forEach(b => b.classList.toggle('active', b.dataset.preset === id));
  render();
  if(persist) persist.save();
  if(mapReady) flyTo(homeTransform(), 900);
}
function clearPresetMark(){ document.querySelectorAll('.quick-start-btn.active').forEach(b => b.classList.remove('active')); }

// ═══════════════════════════════════════════════════════════
// AI ASSISTANT LINKS (SharedAgent in shared.js; the shared helpers are in ../ai-link.js)
// A chatbot's #load link opens the map on a person. The net salary and the expense
// total are this page's own fields (salary, expense), so they need nothing but a hand
// across to S in patch(); the rest of the plan is the state S, so its keys are the
// adapter's, and the same words the comparator uses where they mean the same thing:
//   cities=<home city>                  matched to the page's own list by name
//   detail=simple|detailed  housing=include|exclude  target=ratio|nominal
//   salaryMode=required|global|scaled   scale=min|avg|median (Scaled only)
//   rows=<category>:<monthly amount>,... Detailed rows, home currency
// Display choices (which view the map shows, major cities only) are the reader's and
// are not set by a link. Amounts are monthly, in the home city's currency.
// ═══════════════════════════════════════════════════════════
const AGENT_WORDS = {
  detail:     {simple: 'Simple', detailed: 'Detailed'},
  housing:    {include: 'Include', exclude: 'Exclude'},
  salaryMode: {required: 'Required', global: 'Global', scaled: 'Scaled'},
  target:     {ratio: 'Savings ratio', nominal: 'Nominal savings'},
  scale:      {min: 'Minimum wage', avg: 'Average salary', median: 'Median salary'},
};
const AGENT_ALIAS = {scale: {'min wage': 'min', average: 'avg'}, salaryMode: {'required salary': 'required', 'global salary': 'global', 'scaled salary': 'scaled'}};
let agentIn = {}, agentRes = {}, agentFly = false, agentReadyResolve = null;
const agentReady = new Promise(r => { agentReadyResolve = r; });

function agentChoice(key){
  return function(raw, extra, api){
    const v = ColAI.choice(raw, AGENT_WORDS[key], AGENT_ALIAS[key]);
    if(!v){ api.error(key + ' "' + ColAI.clip(ColAI.decode(raw), 30) + '": not one of ' + Object.keys(AGENT_WORDS[key]).join(', ')); return false; }
    agentIn[key] = v;
    return agentRes[key] = {value: AGENT_WORDS[key][v]};
  };
}
function agentCities(raw, extra, api){
  const r = ColAI.cities(raw, CITIES), e = r.entries[0];
  if(!e) return false;
  if(r.entries.length > 1) api.error('cities: the map has one home city, so only "' + e.text + '" was used and the others were skipped');
  if(e.status === 'none'){ api.unknown('cities.' + e.text); return false; }
  if(e.status === 'ambiguous'){
    api.error('cities "' + e.text + '" fits more than one city (' + e.options.join('; ') + '): write the country too, as in "' + e.options[0] + '"');
    return false;
  }
  agentIn.cities = e.key;
  return agentRes.cities = {value: ColAI.display(e.city)};
}
function agentRows(raw, extra, api){
  const r = ColAI.rows(raw, api, {dests: false});
  if(!r) return false;
  agentIn.rows = r.rows;
  return agentRes.rows = {value: r.text};
}
// Last, once every key is read. The two fields arrive in the snapshot's __fields, which the page's own
// restore would redraw from S, so the link's figures are written into S here as well.
function agentPatch(extra, api){
  const a = agentIn, res = agentRes;
  agentIn = {}; agentRes = {};
  const named = k => a[k] !== undefined;
  const homeBefore = extra.fromKey || '';
  if(named('cities')){
    extra.fromKey = a.cities;
    agentFly = true;
    const was = (getCity(homeBefore) || {}).currency, now = (getCity(a.cities) || {}).currency;
    // A Quick Start's figures are in its own home currency: for another one they would be read as that
    // currency, so whatever the link does not replace is cleared.
    if(was && now && was !== now){
      const cleared = [];
      if(!api.given('salary') && extra.salary){ extra.salary = 0; cleared.push('salary'); }
      if(!api.given('expense') && !named('rows') && extra.expense){ extra.expense = 0; cleared.push('expense'); }
      if(!named('rows') && (extra.rows || []).some(r => r.amount)){ extra.rows = [{catId: 'rent', amount: 0}]; cleared.push('rows'); }
      if(cleared.length) api.error('cities: the home city is now paid in ' + now + ', so the ' + cleared.join(' and ') + ' from the Quick Start (in ' + was + ') were cleared; send them in ' + now);
    }
  }
  ['detail', 'housing', 'target', 'scale'].forEach(k => { if(named(k)) extra[k] = a[k]; });
  if(named('salaryMode')) extra.mode = a.salaryMode;
  if(api.given('salary')) extra.salary = api.num('salary', 0);
  if(api.given('expense')) extra.expense = api.num('expense', 0);
  if(named('rows')){
    extra.rows = a.rows.map(r => ({catId: r.catId, amount: r.amount}));
    if(!named('detail')) extra.detail = 'detailed';
    // As the Quick Start does: the same budget as one figure, for a reader who switches to Simple.
    if(!api.given('expense')) extra.expense = a.rows.reduce((t, r) => t + r.amount, 0);
  }
  const cur = (getCity(extra.fromKey) || {}).currency;
  if(res.rows && cur) res.rows.value += ' (' + cur + ' a month)';
}
const AGENT_LABELS = {
  cities: ['Your city', 'fromPicker'], detail: ['Lifestyle detail', 'detailGroup'], housing: ['Housing', 'housingGroup'],
  salaryMode: ['Salary', 'modeGroup'], target: ['Target', 'targetGroup'], scale: ['Pay to scale your salary by', 'scaleGroup'],
  rows: ['Expense rows', 'rows']
};
if(window.SharedAgent) SharedAgent.register({
  tool: 'costofliving-comparator-map',
  // The data loads after the page does, and the mini cache starts with it.
  ready: () => Promise.race([agentReady, new Promise(r => setTimeout(r, 20000))]),
  compact: {
    cities: agentCities, detail: agentChoice('detail'), housing: agentChoice('housing'), salaryMode: agentChoice('salaryMode'),
    target: agentChoice('target'), scale: agentChoice('scale'), rows: agentRows
  },
  patch: agentPatch,
  describe: function(key){
    const d = Object.prototype.hasOwnProperty.call(AGENT_LABELS, key) ? AGENT_LABELS[key] : null;
    return d ? {label: d[0], el: $(d[1])} : null;
  }
});

/* What the docs print for each Quick Start (_ref/agent-lib.mjs, colmapQuickStarts), from the same data the buttons use. */
window.COLMAP_QS = {
  keys: Object.keys(QUICK_START),
  ready: agentReady,
  link: function(key){
    const q = QUICK_START[key];
    if(!q || !CITIES.length) return null;
    const c = CITIES.find(x => x.city === q.from[0] && x.country === q.from[1]);
    return {
      salary: String(q.salary), expense: String(q.rows.reduce((t, r) => t + r[1], 0)), detail: 'detailed',
      cities: c ? ColAI.label(c, CITIES) : q.from[0],
      rows: q.rows.map(r => r[0] + ':' + r[1]).join(',')
    };
  }
};

// ═══════════════════════════════════════════════════════════
// GUIDED-TOUR DEMO DATA
// The tour (tour.js) narrates the Perth Quick Start, so it loads it before
// the steps that point at a form or a result, and hands the reader's own plan
// back when it ends. The tour can start before the city data is in; the
// snapshot and the demo then wait for it, so a plan the mini cache restores
// late is still the one given back.
// ═══════════════════════════════════════════════════════════
const TOUR_DEMO = 'per';
let tourBox = null, tourSeeded = false, tourSeedWanted = false;
function tourSnapshot(){
  if(!S.fromKey && !S.salary && !fromExpense()) return null;   // nothing of theirs: the demo can stay
  const on = document.querySelector('.quick-start-btn.active');
  return { s: clone(S), preset: on ? on.dataset.preset : null };
}
function tourSeed(){
  if(tourSeeded) return;
  if(!dataReady){ tourSeedWanted = true; return; }
  tourSeeded = true;
  applyQuickStart(TOUR_DEMO);
}
function tourSave(){
  tourSeeded = false; tourSeedWanted = false;
  tourBox = dataReady ? { snap: tourSnapshot() } : { late: true, snap: null };
  return tourBox;
}
function tourRestore(box){
  tourSeeded = false; tourSeedWanted = false;
  if(tourBox === box) tourBox = null;
  const snap = box && box.snap;
  if(!snap || !dataReady) return;
  Object.keys(S).forEach(k => { delete S[k]; });
  Object.assign(S, clone(S_DEFAULTS), clone(snap.s));
  normalise();
  mountFromPicker();
  syncInputs();
  document.querySelectorAll('.quick-start-btn').forEach(b => b.classList.toggle('active', !!snap.preset && b.dataset.preset === snap.preset));
  render();
  if(persist) persist.save();
  if(mapReady) flyTo(homeTransform(), 600);
}
// Called from init once the data and the mini cache are in.
function tourCatchUp(){
  if(tourBox && tourBox.late){ tourBox.late = false; tourBox.snap = tourSnapshot(); }
  if(tourSeedWanted){ tourSeedWanted = false; tourSeed(); }
}
window.__COLMAP_TOUR = { seed: tourSeed, saveState: tourSave, restoreState: tourRestore };

// ═══════════════════════════════════════════════════════════
// RENDER
// ═══════════════════════════════════════════════════════════
let renderQueued = false;
function requestRender(){
  if(renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; render(); });
}
function render(){
  if(!dataReady) return;
  normalise();
  if(persist) persist.schedule();
  compute();
  renderMapNote();
  renderMetrics();
  renderMapHead();
  renderTable();
  renderAssumptions();
  if(cardKey) renderCard();
  requestDraw();
}

const VIEW_WORD = { salary: 'net salary', living: 'living cost', savings: 'savings', ratio: 'savings ratio' };
// The map's title names the figure; what qualifies it (a month, on which
// salary, at which multiple) goes in its tip and in the city card.
function mapTitle(){
  const R = RESULT, v = view();
  const name = { salary: S.mode === 'scaled' ? 'Scaled net salary' : 'Required net salary', living: 'Living cost', savings: 'Nominal savings', ratio: 'Savings ratio' }[v];
  const bits = [];
  if(v !== 'ratio') bits.push('a month');
  if(R && R.ready && v !== 'living'){
    if(S.mode === 'global') bits.push('on ' + fmtC(R.sal, R.fc));
    else if(S.mode === 'scaled'){ if(R.mult != null) bits.push('at ' + fmtX(R.mult) + ' the local ' + SCALES[S.scale].word); }
    else bits.push(S.target === 'ratio' ? 'keeping your ' + fmtP(R.r) + ' savings ratio' : 'keeping your ' + fmtC(R.fSav, R.fc) + ' a month of savings');
  }
  return { name, bits, full: [name].concat(bits).join(', ') };
}

// The map, its metrics and the table carry the answer. The note under the
// map title only says what is still missing before the map can fill.
function mapNote(text, warn){
  const el = $('mapSub');
  el.textContent = text || '';
  el.classList.toggle('neg', !!warn);
}
function renderMapNote(){
  const R = RESULT;
  if(!R){ mapNote('Pick your city to map the world against it, then enter your net salary and living cost, or press a Quick Start.'); return; }
  const name = R.from.city;
  if(!(R.sal > 0) || !(R.fe > 0)){
    mapNote('Enter your ' + (!(R.sal > 0) && !(R.fe > 0) ? 'net salary and living cost' : !(R.sal > 0) ? 'net salary' : 'living cost') + ' in ' + name + ' to fill the map.');
    return;
  }
  if(S.mode === 'scaled' && R.mult == null){
    mapNote('There is no ' + SCALES[S.scale].word + ' for ' + name + ' to scale your salary by. ' + R.wh.why + ' Pick another yardstick under Scale by.');
    return;
  }
  if(!R.byQ[0]){ mapNote('No city can be estimated from ' + name + '. The dataset lacks an index your lifestyle needs.'); return; }
  if(S.mode === 'scaled' && !R.valid.some(o => !o.home)){ mapNote('No other city has a ' + SCALES[S.scale].word + ' to scale by. Pick another yardstick under Scale by.'); return; }
  mapNote(R.fSav < 0 ? 'Your living cost is more than your salary, so every figure carries that shortfall.' : '', R.fSav < 0);
}

function setMetric(i, label, value, sub, neg){
  $('mLabel' + i).textContent = label;
  const v = $('mVal' + i);
  v.innerHTML = value;
  v.classList.toggle('neg', !!neg);
  $('mSub' + i).innerHTML = sub || '';
}
function fmtView(o, v, compact){
  const x = viewValue(o, v);
  if(!x) return '—';
  if('ratio' in x) return fmtP(x.ratio);
  return fmtC(x.from, RESULT.fc, compact);
}
function localOf(o, v){
  const x = viewValue(o, v);
  if(!x || 'ratio' in x || o.cur === RESULT.fc) return '';
  return '<span class="nowrap">(' + fmtC(x.local, o.cur) + ')</span>';
}
function renderMetrics(){
  const R = RESULT;
  if(!R || !R.ready || !R.byQ.length){
    ['Your city', 'Cheapest', 'Dearest', 'Cheaper than you'].forEach((l, i) => setMetric(i, l, '—', ''));
    return;
  }
  const v = view(), lo = R.byQ[0], hi = R.byQ[R.byQ.length - 1], others = R.valid.length - 1;
  const isNeg = o => { const x = viewValue(o, v); return !!x && ('ratio' in x ? x.ratio < 0 : x.from < 0); };
  if(S.mode === 'global'){
    setMetric(0, 'Your salary', fmtC(R.sal, R.fc), 'Saves ' + fmtC(R.fSav, R.fc) + ' in ' + esc(R.from.city) + ' (' + fmtP(R.r) + ')', false);
    setMetric(1, 'Saves the most', fmtView(lo, v), esc(lo.c.city) + ', ' + esc(lo.c.country) + ' ' + localOf(lo, v), isNeg(lo));
    setMetric(2, hi.neg ? 'Falls furthest short' : 'Saves the least', fmtView(hi, v), esc(hi.c.city) + ', ' + esc(hi.c.country) + ' ' + localOf(hi, v), isNeg(hi));
    setMetric(3, 'Falls short in', R.short + ' of ' + others, R.short ? 'cities where ' + fmtC(R.sal, R.fc) + ' does not cover the lifestyle' : 'Your salary covers it everywhere', R.short > 0);
    return;
  }
  if(S.mode === 'scaled'){
    const word = SCALES[S.scale].word;
    if(R.mult == null || R.valid.length < 2){
      setMetric(0, 'Your multiple', '—', R.mult == null ? 'No ' + word + ' for ' + esc(R.from.city) : 'No other city to scale to');
      ['Goes furthest', 'Goes least far', 'Falls short in'].forEach((l, i) => setMetric(i + 1, l, '—', ''));
      return;
    }
    setMetric(0, 'Your multiple', fmtX(R.mult), 'of the ' + word + ' in ' + esc(R.from.city) + ', ' + fmtC(R.wh.v, R.fc), false);
    // Ordered by the share of pay the lifestyle takes, so each leads with the
    // share it leaves: the savings ratio, whatever the view.
    const saving = o => esc(o.c.city) + ', ' + esc(o.c.country) + ', ' + (o.sav < 0 ? 'short by ' + fmtC(-o.sav * o.fx, R.fc) : 'saving ' + fmtC(o.sav * o.fx, R.fc)) + ' a month';
    setMetric(1, 'Goes furthest', fmtP(lo.ratio), saving(lo), lo.ratio < 0);
    setMetric(2, hi.neg ? 'Falls furthest short' : 'Goes least far', fmtP(hi.ratio), saving(hi), hi.ratio < 0);
    setMetric(3, 'Falls short in', R.short + ' of ' + others, R.short ? 'cities where the scaled salary does not cover the lifestyle' : 'The scaled salary covers it everywhere', R.short > 0);
    return;
  }
  setMetric(0, 'Your city', fmtView(R.home, v), esc(R.from.city) + ', the baseline', isNeg(R.home));
  setMetric(1, 'Cheapest', fmtView(lo, v), esc(lo.c.city) + ', ' + esc(lo.c.country) + ' ' + localOf(lo, v), isNeg(lo));
  setMetric(2, 'Dearest', fmtView(hi, v), esc(hi.c.city) + ', ' + esc(hi.c.country) + ' ' + localOf(hi, v), isNeg(hi));
  setMetric(3, 'Cheaper than ' + R.from.city, R.cheaper + ' of ' + others, R.dearer + (R.dearer === 1 ? ' city is dearer' : ' cities are dearer'), false);
}

function renderMapHead(){
  const t = mapTitle(), tip = t.bits.join(', ');
  $('mapTitle').textContent = t.name;
  $('mapTitleTip').hidden = !tip;
  $('mapTitleTip').setAttribute('data-tip', tip ? esc(tip.charAt(0).toUpperCase() + tip.slice(1)) + '.' : '');
  renderLegend();
}
function renderLegend(){
  const R = RESULT, el = $('legend');
  if(!R || !R.ready || !R.byQ.length){
    el.innerHTML = '<div class="lg-keys"><span class="lg-key"><span class="lg-dot nodata"></span>Pick your city and enter your salary and living cost to colour the map.</span></div>';
    return;
  }
  const sc = R.scale, name = esc(R.from.city);
  const steps = (stops, n, from, to) => Array.from({length: n}, (_, i) => ramp(stops, from + (to - from) * (i + 0.5) / n));
  const cheapCols = steps(C.cheap, 6, 1, 0), dearCols = steps(C.dear, 6, 0, 1);
  const negOn = S.mode !== 'required' && R.short > 0;
  const scaled = S.mode === 'scaled';
  // Each arm's width follows its share of the log range, so the bar reads
  // like the scale it stands for.
  const lc = Math.max(0, -Math.log(sc.lo)), ld = Math.max(0, Math.log(sc.dearTop)), ln = negOn ? Math.max(0, Math.log(sc.hi / sc.qb)) : 0;
  const tot = (lc + ld + ln) || 1;
  const seg = (cols, w) => cols.map(c => `<span style="background:${c};width:${(w / cols.length * 100 / tot).toFixed(3)}%"></span>`).join('');
  const bar = seg(cheapCols, lc) + seg(dearCols, ld) + (negOn ? seg(steps(C.neg, 6, 0.25, 1), ln) : '');
  // Your city sits where the arms meet; its tick is kept clear of the ends.
  const at = lc / tot * 100, tickAt = Math.max(24, Math.min(76, at));
  el.innerHTML = `
    <div class="lg-scale">
      <div class="lg-title">${scaled ? 'Share of local pay the lifestyle takes, against ' + name : 'Living cost against ' + name + ', for the same lifestyle'}</div>
      <div class="lg-barwrap"><div class="lg-bar" aria-hidden="true">${bar}</div><span class="lg-mark" style="left:${at.toFixed(2)}%"></span></div>
      <div class="lg-ticks"><span class="t-lo">${pctRel(sc.lo) !== 'same' ? pctRel(sc.lo) + ' cheapest' : ''}</span><span class="t-mid" style="left:${tickAt.toFixed(2)}%">${name}</span><span class="t-hi">${pctRel(sc.hi) !== 'same' ? 'dearest ' + pctRel(sc.hi) : ''}</span></div>
    </div>
    <div class="lg-keys">
      <span class="lg-key"><span class="lg-dot" style="background:${ramp(C.cheap, 1)}"></span>${scaled ? 'Pay goes further' : 'Cheaper'}</span>
      <span class="lg-key"><span class="lg-dot" style="background:${ramp(C.dear, 1)}"></span>${scaled ? 'Pay goes less far' : 'Dearer'}</span>
      ${negOn ? `<span class="lg-key"><span class="lg-tri"></span>${scaled ? 'Scaled salary' : 'Salary'} does not cover it</span>` : ''}
      <span class="lg-key"><span class="lg-dot home"></span>${name}</span>
      ${R.nodata ? `<span class="lg-key"><span class="lg-dot nodata"></span>No estimate (${R.nodata})</span>` : ''}
    </div>`;
  // On a narrow legend your city's name would run into an end label; the
  // mark on the bar and the key below still say where it is.
  const mid = el.querySelector('.t-mid'), a = mid.getBoundingClientRect();
  if(['.t-lo', '.t-hi'].some(s => { const b = el.querySelector(s).getBoundingClientRect(); return a.left < b.right + 6 && a.right + 6 > b.left; })) mid.hidden = true;
}

// ── Table ────────────────────────────────────────────────────────────────
const COLS = () => {
  const fc = RESULT ? RESULT.fc : '';
  const salHead = S.mode === 'global' ? 'Your salary there' : S.mode === 'scaled' ? 'Scaled salary' : 'Net salary needed';
  return [
    {k: 'city', h: 'City'}, {k: 'country', h: 'Country'},
    ...(S.mode === 'scaled' ? [{k: 'wage', h: SCALES[S.scale].label + ' (local)', num: 1}] : []),
    {k: 'salF', h: salHead + ' (' + fc + ')', num: 1}, {k: 'salL', h: salHead + ' (local)', num: 1},
    {k: 'liveF', h: 'Living cost (' + fc + ')', num: 1}, {k: 'liveL', h: 'Living cost (local)', num: 1},
    {k: 'savF', h: 'Savings (' + fc + ')', num: 1}, {k: 'ratio', h: 'Savings ratio', num: 1},
    {k: 'rel', h: 'Living cost vs ' + (RESULT ? RESULT.from.city : 'yours'), num: 1},
  ];
};
let tableFilter = '';
function tableRowsOrdered(){
  const R = RESULT;
  if(!R) return [];
  const rest = R.rows.filter(o => !R.valid.includes(o)).sort((a, b) => a.c.city.localeCompare(b.c.city));
  return R.byQ.concat(rest);
}
function renderTable(){
  const R = RESULT, cols = COLS();
  $('tableHead').innerHTML = cols.map(c => `<th class="${c.num ? 'num' : ''}">${esc(c.h)}</th>`).join('');
  if(!R || !R.ready){
    $('tableRows').innerHTML = `<tr><td colspan="${cols.length}" class="ctry">Pick your city and enter your salary and living cost.</td></tr>`;
    return;
  }
  const terms = tableFilter.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const fc = R.fc;
  const html = tableRowsOrdered().filter(o => {
    if(!terms.length) return true;
    const hay = (o.c.city + ' ' + o.c.country + ' ' + o.cur).toLowerCase();
    return terms.every(t => hay.includes(t));
  }).map(o => {
    const col = colorOf(o);
    const sw = col ? `<span class="sw" style="background:${col}"></span>` : '<span class="sw" style="border:1.5px solid var(--cm-nodata)"></span>';
    const money = (v, c) => v == null || !isFinite(v) ? '—' : `<span class="${v < 0 ? 'neg' : ''}">${fmtC(v, c)}</span>`;
    const ok = o.sal != null && o.fx > 0;
    return `<tr data-key="${esc(o.key)}" class="${o.home ? 'home' : ''}">
      <td class="name">${sw}${esc(o.c.city)}</td><td class="ctry">${esc(o.c.country)}</td>
      ${S.mode === 'scaled' ? `<td class="num">${o.W > 0 ? money(o.W, o.cur) : '—'}</td>` : ''}
      <td class="num">${ok ? money(o.sal * o.fx, fc) : '—'}</td><td class="num">${ok ? money(o.sal, o.cur) : '—'}</td>
      <td class="num">${o.E != null && o.fx > 0 ? money(o.E * o.fx, fc) : '—'}</td><td class="num">${o.E != null ? money(o.E, o.cur) : '—'}</td>
      <td class="num">${ok && o.sav != null ? money(o.sav * o.fx, fc) : '—'}</td>
      <td class="num">${o.ratio != null ? `<span class="${o.ratio < 0 ? 'neg' : ''}">${fmtP(o.ratio)}</span>` : '—'}</td>
      <td class="num">${o.home ? 'baseline' : o.q != null ? pctRel(o.q) : 'no estimate'}</td>
    </tr>`;
  }).join('');
  $('tableRows').innerHTML = html || `<tr><td colspan="${cols.length}" class="ctry">No city matches.</td></tr>`;
}
function wireTable(){
  $('tableFind').addEventListener('input', e => { tableFilter = e.target.value; renderTable(); });
  $('tableRows').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-key]');
    if(!tr || !mapReady) return;
    const o = RESULT && RESULT.rows.find(x => x.key === tr.dataset.key);
    if(!o || o.c.lat == null) return;
    $('mapCard').scrollIntoView({behavior: reduceMotion ? 'auto' : 'smooth', block: 'center'});
    flyTo(cityTransform(o.c), 900).then(() => {
      const [x, y] = screenOf(o.c);
      showCard(o.key, x, y, true);
    });
  });
  $('csvBtn').addEventListener('click', downloadCsv);
  SharedFold.attach($('tableCard'), { key: 'costofliving-map', bodies: [$('tableBody')] });
}
function downloadCsv(){
  const R = RESULT;
  if(!R || !R.ready) return;
  const fc = R.fc, n = v => v == null || !isFinite(v) ? '' : (Math.round(v * 100) / 100).toFixed(2);
  const scaled = S.mode === 'scaled';
  const head = ['City', 'Country', 'Currency', ...(scaled ? [SCALES[S.scale].label + ' (local)'] : []),
    (S.mode === 'global' ? 'Salary' : scaled ? 'Scaled salary' : 'Net salary needed') + ' (' + fc + ')', 'Salary (local)',
    'Living cost (' + fc + ')', 'Living cost (local)', 'Savings (' + fc + ')', 'Savings (local)', 'Savings ratio (%)',
    'Living cost vs ' + R.from.city + ' (%)', fc + ' per 1 local'];
  const q = s => /[",\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : s;
  const lines = [head.map(q).join(',')].concat(tableRowsOrdered().map(o => {
    const ok = o.sal != null && o.fx > 0;
    return [o.c.city, o.c.country, o.cur, ...(scaled ? [o.W > 0 ? n(o.W) : ''] : []),
      ok ? n(o.sal * o.fx) : '', ok ? n(o.sal) : '',
      o.E != null && o.fx > 0 ? n(o.E * o.fx) : '', o.E != null ? n(o.E) : '',
      ok && o.sav != null ? n(o.sav * o.fx) : '', ok && o.sav != null ? n(o.sav) : '',
      o.ratio != null ? n(o.ratio * 100) : '', o.q != null ? n((o.q - 1) * 100) : '', o.fx > 0 ? String(o.fx) : ''].map(q).join(',');
  }));
  const blob = new Blob([lines.join('\n') + '\n'], {type: 'text/csv'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'salary-map-' + R.from.city.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase() + '.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ── What this assumes ────────────────────────────────────────────────────
function renderAssumptions(){
  const ul = $('assumptions'), R = RESULT, items = [];
  if(!R){
    items.push('Pick your city to see what the map rests on.');
  } else {
    const fc = R.fc, name = esc(R.from.city), updated = META_COL ? ', updated ' + META_COL : '';
    if(R.fe > 0){
      if(S.detail === 'simple'){
        items.push('<strong>Each city\'s living cost is your ' + fmtC(R.fe, fc) + ' a month scaled by its cost-of-living index</strong> ' +
          (S.housing === 'include' ? 'with housing' : 'without housing, as when an employer pays for it') + updated + ', for the same lifestyle.');
      } else {
        const used = S.rows.filter(r => r.amount > 0).map(r => catOf(r.catId));
        const scaled = [...new Set(used.filter(c => c.index !== 'currency_only').map(c => c.label.toLowerCase()))];
        const fxOnly = [...new Set(used.filter(c => c.index === 'currency_only').map(c => c.label.toLowerCase()))];
        let t = '<strong>Each of your ' + used.length + ' expense ' + (used.length === 1 ? 'row is' : 'rows is') + ' scaled by its own category index</strong>' + updated;
        if(scaled.length) t += ': ' + scaled.join(', ');
        t += '.';
        if(fxOnly.length) t += ' ' + fxOnly.join(' and ').replace(/^./, c => c.toUpperCase()) + ' change only by the exchange rate.';
        items.push(t);
        if(used.some(c => c.index === 'utilities'))
          items.push('<strong>Utilities blend electricity 50%, water 20% and gas 30%.</strong> Where a city has no price for one, the other two are reweighted.');
      }
    }
    if(R.sal > 0) items.push('<strong>Salaries are after tax, as you entered them:</strong> ' + fmtC(R.sal, fc) + ' a month in ' + name + '. Nothing here works out tax.');
    if(R.ready){
      if(S.mode === 'global') items.push('<strong>Your ' + fmtC(R.sal, fc) + ' is converted to each city\'s currency at today\'s rate</strong> and spends on the same lifestyle there.');
      else if(S.mode === 'scaled') scaledAssumptions(R, items);
      else if(S.target === 'ratio') items.push('<strong>Each city\'s salary keeps your ' + fmtP(R.r) + ' savings ratio,</strong> the share of pay you save now.');
      else items.push('<strong>Each city\'s salary keeps your ' + fmtC(R.fSav, fc) + ' a month of savings,</strong> converted at today\'s rate.');
    }
    const crossing = R.valid.some(o => o.cur !== fc);
    if(crossing){
      items.push('<strong>Money crossing currencies converts at ' + (LIVE ? 'the live rate of ' + fmtDay(LIVE.date) : 'the rate of ' + (META_RATE || 'the dataset')) +
        '.</strong> City estimates keep the rate the index was priced at, since local prices do not move with the exchange rate.');
    }
    if(R.ready && R.nodata){
      // In Scaled salary mode a city can also lack the yardstick itself.
      const noE = R.rows.filter(o => o.E == null || !(o.fx > 0)).length, noW = R.nodata - noE;
      if(noE) items.push('<strong>' + noE + (noE === 1 ? ' city has' : ' cities have') + ' no estimate</strong> for this lifestyle: the dataset lacks an index it needs, or an exchange rate.');
      if(S.mode === 'scaled' && noW > 0 && R.mult != null) items.push('<strong>' + noW + (noW === 1 ? ' city has' : ' cities have') + ' no ' + SCALES[S.scale].word + ' to scale by,</strong> each named on its card: ' +
        (S.scale === 'min' ? 'some countries set no minimum by law, and a few set only a symbolic one.' : S.scale === 'median' ? 'not every country publishes both a median and an average wage.' : 'the survey has no trustworthy salary figure for them.'));
    }
  }
  ul.innerHTML = items.map(t => '<li>' + t + '</li>').join('');
}

// What Scaled salary mode rests on, line by line, for the yardstick in use.
function scaledAssumptions(R, items){
  const fc = R.fc, name = esc(R.from.city), word = SCALES[S.scale].word;
  if(R.mult == null){ items.push('<strong>No ' + word + ' for ' + name + ',</strong> so nothing can be scaled. ' + esc(R.wh.why)); return; }
  items.push('<strong>Your ' + fmtC(R.sal, fc) + ' is ' + fmtX(R.mult) + ' the ' + word + ' in ' + name + ' (' + fmtC(R.wh.v, fc) + '), and each city pays you ' + fmtX(R.mult) + ' its own.</strong> ' +
    'It assumes you would hold the same place in the local pay scale; pay for one job can differ by far more than this between cities.');
  const meta = WAGES.metadata;
  if(S.scale === 'min'){
    items.push('<strong>Minimum wages are gross, for a full-time month:</strong> hourly rates times 40 hours a week, daily rates times 26 days. ' +
      'The city\'s own, its state\'s, province\'s or prefecture\'s where one is set, else the country\'s. Your salary is net, so a country that taxes low pay harder looks better paid than it is.');
  } else {
    const older = R.valid.filter(o => o.c.wage && o.c.wage.avg_from).length;
    items.push('<strong>Average net salaries come from a crowd-sourced survey,</strong> city by city, worked out from its purchasing power and cost of living indices of ' + fmtDay(meta.avg.date) + '. ' +
      'They are after-tax averages, rough where few people contributed' + (older ? '; ' + older + ' cities missing from the current table use an older one' : '') + '.');
    if(S.scale === 'median') items.push('<strong>Each median is the city\'s average times its country\'s median-to-average ratio of earnings,</strong> from ILOSTAT, the OECD, Eurostat or the national statistics office. ' +
      'One ratio for the whole country: a big city\'s pay is usually more spread out, so its median is likely lower than shown. The ratio is of gross pay; tax narrows the spread, so net medians sit a little higher.');
  }
}

// ═══════════════════════════════════════════════════════════
// THE MAP
// The World Clock's projection and geometry: plain Mercator in "base units",
// the world W wide, cropped to 82°N and 58°S. The land is every time zone
// polygon filled; a country border is an edge two zones of different
// countries share.
// ═══════════════════════════════════════════════════════════
const W = 1024, RAD = Math.PI / 180, RW = W / (2 * Math.PI);
const projX = lon => (lon + 180) / 360 * W;
const projY = lat => W / 2 - RW * Math.log(Math.tan(Math.PI / 4 + Math.max(-85, Math.min(85, lat)) * RAD / 2));
const Y0 = projY(82), Y1 = projY(-58), H = Y1 - Y0;
const LOD_TOL = [0.35, 0.1, 0];
const MAX_K = 80;
const cv = $('mapCanvas'), ctx = cv.getContext('2d'), wrapEl = $('mapWrap');
let geo = null, mapReady = false;
let T = {x: 0, y: 0, k: 1}, minK = 1, vw = 0, vh = 0, DPR = 1;

function simplify(a, tol){
  const n = a.length / 2;
  if(!tol || n <= 2) return a;
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const stack = [0, n - 1], t2 = tol * tol;
  while(stack.length){
    const b = stack.pop(), s = stack.pop();
    const ax = a[2 * s], ay = a[2 * s + 1], dx = a[2 * b] - ax, dy = a[2 * b + 1] - ay, L = dx * dx + dy * dy;
    let max = 0, idx = -1;
    for(let i = s + 1; i < b; i++){
      const px = a[2 * i] - ax, py = a[2 * i + 1] - ay;
      let u = L ? (px * dx + py * dy) / L : 0;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const ex = px - u * dx, ey = py - u * dy, d = ex * ex + ey * ey;
      if(d > max){ max = d; idx = i; }
    }
    if(max > t2){ keep[idx] = 1; stack.push(s, idx, idx, b); }
  }
  let m = 0;
  for(let i = 0; i < n; i++) m += keep[i];
  const out = new Float64Array(m * 2);
  for(let i = 0, j = 0; i < n; i++) if(keep[i]){ out[j++] = a[2 * i]; out[j++] = a[2 * i + 1]; }
  return out;
}
function buildGeo(topo){
  const [sx, sy] = topo.transform.scale, [tx, ty] = topo.transform.translate;
  const full = topo.arcs.map(arc => {
    const out = new Float64Array(arc.length * 2);
    let x = 0, y = 0;
    for(let i = 0; i < arc.length; i++){
      x += arc[i][0]; y += arc[i][1];
      out[2 * i] = projX(x * sx + tx); out[2 * i + 1] = projY(y * sy + ty);
    }
    return out;
  });
  const polysOf = g => g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
  // Time zones are not countries: tzdb files northern Vietnam under
  // Asia/Bangkok, so the parts of that zone east of Thailand's easternmost
  // point (105.64°E) are Vietnam's, or the map would draw a border across it.
  const ccOf = (g, p) => g.properties.id === 'Asia/Bangkok' && p[0].some(a => full[a < 0 ? ~a : a].some((v, q) => !(q & 1) && v > projX(105.7))) ? 'VN' : g.properties.cc;
  const owners = full.map(() => new Set());
  const zones = topo.objects.zones.geometries.map((g, i) => {
    const polys = polysOf(g), ccs = polys.map(p => ccOf(g, p));
    polys.forEach((p, pi) => p.forEach(r => r.forEach(a => owners[a < 0 ? ~a : a].add(ccs[pi]))));
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    polys.forEach(p => p[0].forEach(a => {
      const arr = full[a < 0 ? ~a : a];
      for(let q = 0; q < arr.length; q += 2){
        if(arr[q] < b[0]) b[0] = arr[q]; if(arr[q] > b[2]) b[2] = arr[q];
        if(arr[q + 1] < b[1]) b[1] = arr[q + 1]; if(arr[q + 1] > b[3]) b[3] = arr[q + 1];
      }
    }));
    return { gi: i, polys, ccs, bbox: b, paths: [] };
  }).filter(z => z.polys.length);
  // An edge between two countries is a border; one owned by a single zone
  // is coast. Edges inside one country are not drawn.
  const kind = owners.map(s => s.size >= 2 ? 1 : 0);
  const refs = full.map(() => 0);
  topo.objects.zones.geometries.forEach(g => polysOf(g).forEach(p => p.forEach(r => r.forEach(a => { refs[a < 0 ? ~a : a]++; }))));
  refs.forEach((n, i) => { if(n !== 1 && kind[i] === 0) kind[i] = -1; });
  // An edge only one zone uses is not always coast. Two zones are laid on top
  // of another rather than cut out of it (Asia/Urumqi over Asia/Shanghai
  // across Xinjiang, Asia/Hebron over Asia/Jerusalem across the West Bank),
  // and neighbours' edges do not always meet, often where a border is
  // disputed. So look just off each side of it: sea on one side is coast, the
  // same one country on both is nothing, anything else a border. Where an
  // overlay lies, it alone decides the country; where two countries' zones
  // overlap, both count, so a disputed area keeps both lines.
  // An overlay is found as the World Clock finds it: every edge it shares
  // with other zones runs the same way as one zone's, its base's.
  const geoms = topo.objects.zones.geometries, tally = full.map(() => new Map()), baseOf = new Map();
  geoms.forEach((g, i) => polysOf(g).forEach(p => p.forEach(r => r.forEach(a => {
    const m = tally[a < 0 ? ~a : a]; m.set(i, (m.get(i) || 0) + (a < 0 ? -1 : 1));
  }))));
  geoms.forEach((g, i) => {
    let base = -1, ok = true;
    polysOf(g).forEach(p => p.forEach(r => r.forEach(a => {
      const m = tally[a < 0 ? ~a : a];
      if(m.size === 1) return;
      const same = [...m].filter(([j, s]) => j !== i && Math.sign(s) === Math.sign(m.get(i))).map(([j]) => j);
      if(base < 0 && same.length === 1) base = same[0];
      if(!same.includes(base)) ok = false;
    })));
    if(ok && base >= 0) baseOf.set(i, base);
  });
  const ringsOf = zones.map(z => z.polys.map(p => p.map(r => ringPoints(r, full))));
  const inRing = (x, y, r) => {
    let c = false;
    for(let i = 0, j = r.length - 2; i < r.length; j = i, i += 2){
      const yi = r[i + 1], yj = r[j + 1];
      if((yi > y) !== (yj > y) && x < (r[j] - r[i]) * (y - yi) / (yj - yi) + r[i]) c = !c;
    }
    return c;
  };
  const ccsAt = (x, y) => {
    const hits = [];
    zones.forEach((z, zi) => {
      const b = z.bbox;
      if(x < b[0] || x > b[2] || y < b[1] || y > b[3]) return;
      ringsOf[zi].forEach((p, pi) => { if(p.reduce((c, r) => inRing(x, y, r) ? !c : c, false)) hits.push([z.gi, z.ccs[pi]]); });
    });
    const under = new Set(hits.map(([gi]) => baseOf.get(gi)));
    return [...new Set(hits.filter(([gi]) => !under.has(gi)).map(([, cc]) => cc))].sort().join();
  };
  refs.forEach((n, i) => {
    if(n !== 1) return;
    const a = full[i];
    if(a.length < 4) return;
    let q = 0, len = -1;
    for(let p = 0; p + 3 < a.length; p += 2){
      const d = Math.hypot(a[p + 2] - a[p], a[p + 3] - a[p + 1]);
      if(d > len){ len = d; q = p; }
    }
    if(!(len > 0)) return;
    const mx = (a[q] + a[q + 2]) / 2, my = (a[q + 1] + a[q + 3]) / 2;
    const e = Math.min(0.004, len / 4), nx = -(a[q + 3] - a[q + 1]) / len * e, ny = (a[q + 2] - a[q]) / len * e;
    const c1 = ccsAt(mx + nx, my + ny), c2 = ccsAt(mx - nx, my - ny);
    if(c1 && c2) kind[i] = c1 === c2 && !c1.includes(',') ? -1 : 1;
  });
  geo = { full, arcsLod: [], zones, kind, lines: [] };
  geo.arcsLod[LOD_TOL.length - 1] = full;
}
function arcsAt(l){
  if(!geo.arcsLod[l]) geo.arcsLod[l] = geo.full.map(a => simplify(a, LOD_TOL[l]));
  return geo.arcsLod[l];
}
function ringPoints(ring, arcs){
  const pts = [];
  ring.forEach((i, j) => {
    const a = arcs[i < 0 ? ~i : i], n = a.length / 2;
    if(i >= 0) for(let p = j ? 1 : 0; p < n; p++) pts.push(a[2 * p], a[2 * p + 1]);
    else for(let p = n - (j ? 2 : 1); p >= 0; p--) pts.push(a[2 * p], a[2 * p + 1]);
  });
  return pts;
}
function zonePath(z, l){
  if(z.paths[l]) return z.paths[l];
  const arcs = arcsAt(l), path = new Path2D();
  for(const poly of z.polys) for(const ring of poly){
    const pts = ringPoints(ring, arcs);
    if(pts.length < 6) continue;
    path.moveTo(pts[0], pts[1]);
    for(let i = 2; i < pts.length; i += 2) path.lineTo(pts[i], pts[i + 1]);
    path.closePath();
  }
  return (z.paths[l] = path);
}
function linesAt(l){
  if(geo.lines[l]) return geo.lines[l];
  const arcs = arcsAt(l), coast = new Path2D(), border = new Path2D();
  arcs.forEach((a, i) => {
    const k = geo.kind[i];
    if(k < 0 || a.length < 4) return;
    const p = k === 1 ? border : coast;
    p.moveTo(a[0], a[1]);
    for(let q = 2; q < a.length; q += 2) p.lineTo(a[q], a[q + 1]);
  });
  return (geo.lines[l] = { coast, border });
}
function lodFor(k){
  for(let l = 0; l < LOD_TOL.length - 1; l++) if(LOD_TOL[l] * k <= 0.5) return l;
  return LOD_TOL.length - 1;
}

// ── View transform ───────────────────────────────────────────────────────
function constrain(t){
  const k = Math.max(minK, Math.min(MAX_K, t.k));
  const hi = -Y0 * k, lo = vh - Y1 * k;
  const y = lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, t.y));
  // x wraps: keep it within one world width so it never drifts far.
  const wk = W * k;
  let x = t.x;
  x = ((x % wk) + wk) % wk - wk;
  return {x, y, k};
}
function copies(){
  const wk = W * T.k, out = [];
  for(let c = Math.floor(-T.x / wk) - 1; c <= Math.floor((vw - T.x) / wk) + 1; c++) out.push(c);
  return out;
}
function centreX(){ return (vw / 2 - T.x) / T.k; }
function worldTransform(lon){
  const cx = lon == null ? centreX() : projX(lon);
  return constrain({x: vw / 2 - cx * minK, y: vh / 2 - (Y0 + H / 2) * minK, k: minK});
}
function boxTransform(cx, cy, bw, bh){
  const k = Math.max(minK, Math.min(MAX_K, Math.min(vw / bw, vh / bh)));
  // The nearest copy of the place, so a fly never spins the globe.
  const cur = centreX();
  cx += Math.round((cur - cx) / W) * W;
  return constrain({x: vw / 2 - cx * k, y: vh / 2 - cy * k, k});
}
// Your region: about 70° by 36° around your city.
function homeTransform(){
  // From the state, not the last result: a new city flies before the redraw.
  const c = getCity(S.fromKey);
  if(!c || c.lat == null) return worldTransform();
  const x = projX(c.lon), y = projY(c.lat);
  return boxTransform(x, y, W * 70 / 360, Math.abs(projY(Math.min(84, c.lat + 18)) - projY(Math.max(-84, c.lat - 18))));
}
function cityTransform(c){
  const x = projX(c.lon), y = projY(c.lat);
  return boxTransform(x, y, W * 24 / 360, Math.abs(projY(Math.min(84, c.lat + 7)) - projY(Math.max(-84, c.lat - 7))));
}
function screenOf(c){
  const bx = projX(c.lon), wk = W * T.k;
  let x = T.x + bx * T.k;
  x = x - Math.floor((x - 0) / wk) * wk;   // first copy right of the left edge
  if(x > vw) x -= wk;
  // Pick the copy nearest the centre.
  const alt = x + wk;
  if(Math.abs(alt - vw / 2) < Math.abs(x - vw / 2)) x = alt;
  return [x, T.y + projY(c.lat) * T.k];
}
let flyRaf = 0;
function setT(t){ T = constrain(t); requestDraw(); followCard(); }
function flyTo(target, dur){
  cancelAnimationFrame(flyRaf);
  if(reduceMotion || !dur || !vw){ setT(target); return Promise.resolve(); }
  const from = {...T}, t0 = performance.now();
  // Interpolate in log scale, about the screen centre, so the fly reads as one move.
  const cxF = (vw / 2 - from.x) / from.k, cyF = (vh / 2 - from.y) / from.k;
  let cxT = (vw / 2 - target.x) / target.k;
  cxT += Math.round((cxF - cxT) / W) * W;
  const cyT = (vh / 2 - target.y) / target.k;
  return new Promise(res => {
    const step = now => {
      const u = Math.min(1, (now - t0) / dur), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const k = Math.exp(Math.log(from.k) + (Math.log(target.k) - Math.log(from.k)) * e);
      const cx = cxF + (cxT - cxF) * e, cy = cyF + (cyT - cyF) * e;
      setT({x: vw / 2 - cx * k, y: vh / 2 - cy * k, k});
      if(u < 1) flyRaf = requestAnimationFrame(step); else res();
    };
    flyRaf = requestAnimationFrame(step);
  });
}
function zoomAt(px, py, f){
  const k2 = Math.max(minK, Math.min(MAX_K, T.k * f));
  setT({x: px - (px - T.x) * k2 / T.k, y: py - (py - T.y) * k2 / T.k, k: k2});
}

// ── Drawing ──────────────────────────────────────────────────────────────
let drawQueued = false;
function requestDraw(){
  if(drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => { drawQueued = false; draw(); });
}
const F_NAME = '600 10.5px "DM Sans", system-ui, sans-serif';
const F_HEAD = '700 12px "DM Mono", ui-monospace, monospace';
const F_HOME = '700 13px "DM Mono", ui-monospace, monospace';
const F_LOCAL = '500 10px "DM Mono", ui-monospace, monospace';
const twCache = new Map();
function tw(font, s){
  const key = font + '|' + s;
  let w = twCache.get(key);
  if(w === undefined){ ctx.font = font; w = ctx.measureText(s).width; twCache.set(key, w); }
  return w;
}
let lastLabels = [], hoverKey = null, dotsOnScreen = [];
function dotRadius(){ return Math.max(2.8, Math.min(6, 2.8 + Math.log2(T.k / minK) * 0.9)); }
function draw(){
  if(!vw || !vh) return;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = C.sea;
  ctx.fillRect(0, 0, vw, vh);
  if(geo){
    const k = T.k, l = lodFor(k), L = linesAt(l);
    for(const c of copies()){
      const ox = T.x + c * W * k;
      const x0 = -ox / k, x1 = (vw - ox) / k, y0 = -T.y / k, y1 = (vh - T.y) / k;
      if(x1 < 0 || x0 > W) continue;
      ctx.setTransform(DPR * k, 0, 0, DPR * k, DPR * ox, DPR * T.y);
      ctx.fillStyle = C.land;
      for(const z of geo.zones){
        const b = z.bbox;
        if(b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) continue;
        ctx.fill(zonePath(z, l), 'evenodd');
      }
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = C.coast; ctx.lineWidth = 0.7 / k; ctx.stroke(L.coast);
      ctx.strokeStyle = C.border; ctx.lineWidth = 0.9 / k; ctx.stroke(L.border);
    }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  drawCities();
}
function drawCities(){
  const R = RESULT;
  dotsOnScreen = [];
  lastLabels = [];
  if(!R) return;
  const r = dotRadius(), wk = W * T.k, cs = copies();
  const shown = [];
  for(const o of R.rows){
    if(o.c.lat == null) continue;
    // Major cities only keeps your city and the one whose card is open.
    if(S.majorOnly && !o.c.major && !o.home && o.key !== cardKey) continue;
    const bx = projX(o.c.lon), sy = T.y + projY(o.c.lat) * T.k;
    if(sy < -20 || sy > vh + 20) continue;
    for(const c of cs){
      const sx = T.x + (bx + c * W) * T.k;
      if(sx < -20 || sx > vw + 20) continue;
      shown.push({o, sx, sy, col: R.ready ? colorOf(o) : null});
    }
  }
  // Dearest drawn last, then home on top of all.
  shown.sort((a, b) => (a.o.home - b.o.home) || ((a.o.cq || 0) - (b.o.cq || 0)));
  for(const d of shown){
    const {o, sx, sy, col} = d;
    const hov = o.key === hoverKey || o.key === cardKey;
    const rr = o.home ? r + 2 : hov ? r + 1.5 : r;
    ctx.beginPath();
    if(o.neg){
      // Secondary encoding: below zero is a downward triangle, not only red.
      const h = rr * 1.25;
      ctx.moveTo(sx - h, sy - h * 0.75); ctx.lineTo(sx + h, sy - h * 0.75); ctx.lineTo(sx, sy + h); ctx.closePath();
    } else ctx.arc(sx, sy, rr, 0, 2 * Math.PI);
    if(col){ ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = C.ring; ctx.stroke(); }
    else { ctx.lineWidth = 1.4; ctx.strokeStyle = C.nodata; ctx.stroke(); }
    if(o.home){
      ctx.beginPath(); ctx.arc(sx, sy, rr + 2.2, 0, 2 * Math.PI);
      ctx.lineWidth = 2; ctx.strokeStyle = C.home; ctx.stroke();
    } else if(hov){
      ctx.beginPath(); ctx.arc(sx, sy, rr + 2, 0, 2 * Math.PI);
      ctx.lineWidth = 1.6; ctx.strokeStyle = C.hover; ctx.stroke();
    }
    dotsOnScreen.push({key: o.key, sx, sy});
  }
  if(R.ready) drawLabels(shown);
}
// Labels: home first, then the city under the pointer, then by population,
// each tried right, left, above and below its dot, and dropped when it would
// sit on one already placed.
function drawLabels(shown){
  const R = RESULT, v = view(), r = dotRadius();
  const obstacles = [];
  const zb = document.querySelector('.map-zoom');
  if(zb){ const a = wrapEl.getBoundingClientRect(), b = zb.getBoundingClientRect(); obstacles.push({x: b.left - a.left - 4, y: b.top - a.top - 4, w: b.width + 8, h: b.height + 8}); }
  const cands = shown.filter(d => d.col && viewValue(d.o, v)).map(d => ({...d,
    pri: d.o.home ? 3e12 : d.o.key === cardKey || d.o.key === hoverKey ? 2e12 : (d.o.c.pop || 0)}));
  cands.sort((a, b) => b.pri - a.pri);
  const placed = [];
  const hits = b => obstacles.concat(placed).some(p => b.x < p.x + p.w + 2 && b.x + b.w + 2 > p.x && b.y < p.y + p.h + 1 && b.y + b.h + 1 > p.y);
  ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const seen = new Set();
  for(const d of cands){
    if(seen.has(d.o.key) && !d.o.home) continue;
    const x = viewValue(d.o, v);
    const lines = [{t: d.o.c.city.replace(/, [A-Z]{2}$/, ''), f: F_NAME, h: 13, c: C.muted}];
    if('ratio' in x) lines.push({t: fmtP(x.ratio), f: d.o.home ? F_HOME : F_HEAD, h: 15, c: C.label});
    else {
      lines.push({t: fmtC(x.from, R.fc, true), f: d.o.home ? F_HOME : F_HEAD, h: 15, c: C.label});
      if(d.o.cur !== R.fc) lines.push({t: '(' + fmtC(x.local, d.o.cur, true) + ')', f: F_LOCAL, h: 12, c: C.muted});
    }
    let w = 0, h = 0;
    for(const ln of lines){ w = Math.max(w, tw(ln.f, ln.t)); h += ln.h; }
    w += 4;
    const gap = r + 4;
    const tries = [
      {x: d.sx + gap, y: d.sy - h / 2, align: 'left'},
      {x: d.sx - gap - w, y: d.sy - h / 2, align: 'left'},
      {x: d.sx - w / 2, y: d.sy - gap - h, align: 'left'},
      {x: d.sx - w / 2, y: d.sy + gap, align: 'left'},
    ];
    for(const b of tries){
      const box = {x: b.x, y: b.y, w, h};
      if(box.x < 2 || box.y < 2 || box.x + w > vw - 2 || box.y + h > vh - 2 || hits(box)) continue;
      placed.push(box);
      seen.add(d.o.key);
      lastLabels.push({key: d.o.key, x: box.x, y: box.y, w, h, text: lines.map(ln => ln.t)});
      let y = box.y;
      ctx.textAlign = 'left';
      for(const ln of lines){
        ctx.font = ln.f;
        ctx.lineWidth = 3.2; ctx.strokeStyle = C.halo; ctx.strokeText(ln.t, box.x + 2, y + ln.h / 2);
        ctx.fillStyle = ln.c; ctx.fillText(ln.t, box.x + 2, y + ln.h / 2);
        y += ln.h;
      }
      break;
    }
  }
}

// ── Hover and tap card ───────────────────────────────────────────────────
let cardKey = null, cardPinned = false, cardMap = null;
function cityAt(x, y){
  let best = null, bd = 11 * 11;
  for(const d of dotsOnScreen){
    const dd = (d.sx - x) ** 2 + (d.sy - y) ** 2;
    if(dd <= bd){ bd = dd; best = d.key; }
  }
  return best;
}
function showCard(key, x, y, pin){
  cardKey = key; cardPinned = !!pin;
  cardMap = [(x - T.x) / T.k, (y - T.y) / T.k];
  const card = $('placeCard');
  card.hidden = false;
  card.classList.toggle('pinned', cardPinned);
  renderCard();
  placeCard(x, y);
  requestDraw();
}
function hideCard(){
  cardKey = null; cardPinned = false;
  $('placeCard').hidden = true;
  requestDraw();
}
function placeCard(x, y){
  const card = $('placeCard'), w = card.offsetWidth, h = card.offsetHeight;
  let left = x + 14, top = y + 14;
  if(left + w > vw - 8) left = x - w - 14;
  if(top + h > vh - 8) top = y - h - 14;
  card.style.transform = 'translate(' + Math.max(8, left) + 'px,' + Math.max(8, top) + 'px)';
}
function followCard(){
  if(!cardKey || !cardMap) return;
  const x = T.x + cardMap[0] * T.k, y = T.y + cardMap[1] * T.k;
  if(x < 0 || y < 0 || x > vw || y > vh){ hideCard(); return; }
  placeCard(x, y);
}
function noEstimateWhy(o){
  const R = RESULT, from = R.from;
  if(!(o.fx > 0)) return 'No exchange rate for ' + o.cur + '.';
  if(S.mode === 'scaled'){
    if(R.mult == null) return 'No ' + SCALES[S.scale].word + ' for ' + from.city + ' to scale by.';
    if(!(o.W > 0)) return wageOf(o.c).why;
  }
  if(S.detail === 'detailed'){
    const miss = S.rows.filter(r => r.amount > 0).map(r => catOf(r.catId)).filter(c => getIdx(o.c, c.index) == null || getIdx(from, c.index) == null);
    if(miss.length) return 'No ' + miss[0].label.toLowerCase() + ' data for ' + (getIdx(o.c, miss[0].index) == null ? o.c.city : from.city) + ' in the dataset.';
  } else if(getIdx(o.c, coliKey()) == null) return 'No cost-of-living index for ' + o.c.city + ' in the dataset.';
  if(S.mode === 'required' && S.target === 'ratio' && o.E != null && o.E <= 0) return 'With nothing to spend, any salary keeps the ratio.';
  return 'Not enough data for an estimate.';
}
function renderCard(){
  const R = RESULT, card = $('placeCard');
  const o = R && R.rows.find(x => x.key === cardKey);
  if(!o){ hideCard(); return; }
  const close = cardPinned ? SharedIcon.button('close', 'Close', 'pop-x', 'data-close') : '';
  let html = '<div class="pop-head"><div><div class="pop-name">' + esc(o.c.city) + '</div><div class="pop-country">' + esc(o.c.country) + ' · ' + esc(o.cur) + '</div></div>' + close + '</div>';
  if(!R.ready){
    html += '<div class="pop-what">Enter your salary and living cost to see this city\'s figures.</div>';
  } else if(o.sal == null || o.q == null){
    html += '<div class="pop-what">No estimate. ' + esc(noEstimateWhy(o)) + '</div>';
  } else {
    const v = view(), x = viewValue(o, v), fc = R.fc;
    const neg = n => n < 0 ? ' class="neg"' : '';
    const both = (vl) => fmtC(vl * o.fx, fc) + (o.cur !== fc ? ' <span class="pop-local">(' + fmtC(vl, o.cur) + ')</span>' : '');
    if('ratio' in x) html += '<div class="pop-big"' + neg(x.ratio) + '>' + fmtP(x.ratio) + '</div>';
    else html += '<div class="pop-big"' + neg(x.from) + '>' + fmtC(x.from, fc) + '</div>' + (o.cur !== fc ? '<div class="pop-local">(' + fmtC(x.local, o.cur) + ')</div>' : '');
    html += '<div class="pop-what">' + esc(mapTitle().full) + '</div><div class="pop-rows">';
    const rows = [];
    if(v !== 'salary') rows.push([S.mode === 'global' ? 'Your salary' : S.mode === 'scaled' ? 'Scaled salary' : 'Net salary needed', both(o.sal)]);
    if(S.mode === 'scaled' && o.W > 0) rows.push([SCALES[S.scale].label, both(o.W)]);
    if(v !== 'living') rows.push(['Living cost', both(o.E)]);
    if(v !== 'savings') rows.push(['Savings', '<span' + neg(o.sav) + '>' + both(o.sav) + '</span>']);
    if(v !== 'ratio') rows.push(['Savings ratio', '<span' + neg(o.ratio) + '>' + fmtP(o.ratio) + '</span>']);
    if(o.cur !== fc) rows.push(['Rate', '1 ' + esc(o.cur) + ' = ' + fmtFx(o.fx) + ' ' + esc(fc)]);
    html += rows.map(([a, b]) => '<span>' + a + '</span><span>' + b + '</span>').join('') + '</div>';
    if(S.mode === 'scaled'){
      html += '<div class="pop-rel">' + esc(reachText(o, R.from.city)) + (o.neg ? '. The scaled salary does not cover the lifestyle here.' : '') + '</div>';
      html += '<div class="pop-src">' + esc(wageSource(o.c)) + '</div>';
    } else html += '<div class="pop-rel">' + esc(relText(o, R.from.city)) + (o.neg ? '. Your salary does not cover the lifestyle here.' : '') + '</div>';
    if(o.sal > 0) html += gitcLink(o.c, 'need', o.sal);
  }
  card.innerHTML = html;
}
// Where a city's yardstick comes from, for its card.
function wageSource(c){
  const w = c.wage || {}, has = wageOf(c);
  if(has.v == null) return has.why;
  if(S.scale === 'min') return 'Minimum wage: ' + w.min_src + ', ' + w.min_year + '.';
  const avg = 'Average from the survey' + (w.avg_from ? '\'s ' + w.avg_from + ' table' : '');
  if(S.scale === 'avg') return avg + '.';
  const k = WAGES.countries[c.country] || {};
  return avg + ', times ' + c.country + '\'s median-to-average ratio of ' + (k.ratio * 100).toFixed(0) + '% (' + k.ratio_src + ', ' + k.ratio_year + ').';
}
function fmtFx(v){
  if(!isFinite(v) || v <= 0) return '—';
  if(v >= 1) return fmtN(v, 2);
  const d = Math.min(12, Math.max(2, -Math.floor(Math.log10(v)) + 1));
  return Number(v).toLocaleString('en-AU', {minimumFractionDigits: 2, maximumFractionDigits: d});
}

// ── Gestures ─────────────────────────────────────────────────────────────
// Drag pans. Ctrl or ⌘ with the wheel zooms (a trackpad pinch arrives as
// that too). A plain wheel scrolls the page past the map until the map is
// clicked: from then until the pointer leaves it, the wheel is the map's and
// zooms it, and a soft blue ring round the map says so.
// On a phone one finger scrolls the page up and down and pans sideways, and
// two fingers pinch. With the map filling the screen there is no page to
// scroll, so a plain wheel zooms and one finger pans either way.
const ptrs = new Map();
let drag = null, pinch = null, hintTimer = 0, lastTap = 0;
function localXY(e){ const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
function hint(text){
  const h = $('mapHint');
  h.textContent = text; h.hidden = false;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => { h.hidden = true; }, 1300);
}
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
let wheelOn = false;
function setWheel(on){ wheelOn = on; wrapEl.classList.toggle('is-active', on); }
wrapEl.addEventListener('pointerdown', () => setWheel(true));
wrapEl.addEventListener('pointerleave', e => { if(e.pointerType === 'mouse') setWheel(false); });
cv.addEventListener('wheel', e => {
  if(!mapReady) return;
  if(e.ctrlKey || e.metaKey || mapFull || wheelOn){
    e.preventDefault();
    const [x, y] = localXY(e);
    zoomAt(x, y, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0022)));
  } else if(Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    hint(isMac ? 'Click the map, or hold ⌘, to zoom with the wheel' : 'Click the map, or hold Ctrl, to zoom with the wheel');
  }
}, {passive: false});
cv.addEventListener('pointerdown', e => {
  if(!mapReady) return;
  const [x, y] = localXY(e);
  ptrs.set(e.pointerId, {x, y});
  try { cv.setPointerCapture(e.pointerId); } catch(err) {}
  if(ptrs.size === 1){ drag = {x, y, sx: x, sy: y, moved: false, type: e.pointerType}; }
  else if(ptrs.size === 2){
    const [a, b] = [...ptrs.values()];
    pinch = {d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2};
    drag = null;
  }
});
cv.addEventListener('pointermove', e => {
  if(!mapReady) return;
  const [x, y] = localXY(e);
  if(ptrs.has(e.pointerId)) ptrs.set(e.pointerId, {x, y});
  if(pinch && ptrs.size === 2){
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    setT({x: T.x + cx - pinch.cx, y: T.y + cy - pinch.cy, k: T.k});
    if(pinch.d > 0) zoomAt(cx, cy, d / pinch.d);
    pinch = {d, cx, cy};
    return;
  }
  if(drag && ptrs.has(e.pointerId)){
    if(!drag.moved && Math.hypot(x - drag.sx, y - drag.sy) > 4){ drag.moved = true; cv.classList.add('dragging'); if(!cardPinned) hideCard(); }
    if(drag.moved){ setT({x: T.x + x - drag.x, y: T.y + y - drag.y, k: T.k}); }
    drag.x = x; drag.y = y;
    return;
  }
  if(e.pointerType === 'mouse' && !e.buttons){
    const key = cityAt(x, y);
    cv.classList.toggle('over-city', !!key);
    if(key !== hoverKey){ hoverKey = key; requestDraw(); }
    if(cardPinned) return;
    if(key) showCard(key, x, y, false); else if(cardKey) hideCard();
  }
});
function endPointer(e){
  const wasDrag = drag, [x, y] = localXY(e);
  ptrs.delete(e.pointerId);
  if(ptrs.size < 2) pinch = null;
  if(ptrs.size === 0){
    cv.classList.remove('dragging');
    drag = null;
    if(e.type === 'pointerup' && wasDrag && !wasDrag.moved){
      const now = performance.now();
      if(now - lastTap < 300 && e.pointerType !== 'mouse'){ zoomAt(x, y, 2); lastTap = 0; return; }
      lastTap = now;
      const key = cityAt(x, y);
      if(key){ hoverKey = key; showCard(key, x, y, true); }
      else { hoverKey = null; hideCard(); }
    }
  } else if(ptrs.size === 1){
    const [p] = [...ptrs.values()];
    drag = {x: p.x, y: p.y, sx: p.x, sy: p.y, moved: true};
  }
}
cv.addEventListener('pointerup', endPointer);
cv.addEventListener('pointercancel', endPointer);
cv.addEventListener('pointerleave', e => {
  if(e.pointerType !== 'mouse') return;
  if(hoverKey){ hoverKey = null; requestDraw(); }
  if(!cardPinned && cardKey) hideCard();
});
cv.addEventListener('dblclick', e => { if(!mapReady) return; const [x, y] = localXY(e); zoomAt(x, y, 2); });
$('placeCard').addEventListener('click', e => { if(e.target.closest('[data-close]')){ hoverKey = null; hideCard(); } });
const zoomBy = f => { if(mapReady) flyTo(constrain({x: vw / 2 - (vw / 2 - T.x) * f, y: vh / 2 - (vh / 2 - T.y) * f, k: T.k * f}), 250); };
$('zoomIn').addEventListener('click', () => zoomBy(1.8));
$('zoomOut').addEventListener('click', () => zoomBy(1 / 1.8));
$('zoomHome').addEventListener('click', () => { if(mapReady) flyTo(homeTransform(), 900); });
$('zoomWorld').addEventListener('click', () => { if(mapReady) flyTo(worldTransform(), 700); });

// ⤢ lifts the map card (title, View, legend and map) out of the page to fill
// the window and puts it back on a second press or Esc. It is the same card,
// so the view, the pinned city and the position all carry over; the
// ResizeObserver below refits the canvas and keeps the same spot centred.
let mapFull = false;
function setMapFull(on){
  on = !!on;
  if(on === mapFull) return;
  mapFull = on;
  $('mapCard').classList.toggle('is-full', on);
  document.documentElement.classList.toggle('map-full-open', on);
  const b = $('mapFull'), label = on ? 'Put the map back in the page' : 'Enlarge the map to fill the screen';
  b.setAttribute('aria-pressed', String(on));
  b.title = label; b.setAttribute('aria-label', label);
  if(!on) $('mapCard').scrollIntoView({block: 'nearest'});
}
$('mapFull').addEventListener('click', () => setMapFull(!mapFull));
function syncMajorBtn(){
  const b = $('majorOnly'), label = S.majorOnly ? 'Show all cities' : 'Show major cities only';
  b.setAttribute('aria-pressed', String(S.majorOnly));
  b.title = label; b.setAttribute('aria-label', label);
}
$('majorOnly').addEventListener('click', () => {
  S.majorOnly = !S.majorOnly;
  syncMajorBtn();
  if(mapReady) hint(S.majorOnly ? 'Major cities only' : 'All cities');
  if(persist) persist.schedule();
  draw();
});
document.addEventListener('keydown', e => {
  if(e.key !== 'Escape' || !mapFull || e.defaultPrevented) return;
  if(cardPinned){ hoverKey = null; hideCard(); return; }
  setMapFull(false);
});

function resize(){
  const oldW = vw, oldH = vh;
  vw = wrapEl.clientWidth; vh = wrapEl.clientHeight;
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(vw * DPR); cv.height = Math.round(vh * DPR);
  minK = Math.min(vw / W, vh / H);
  if(oldW && T) T = constrain({x: T.x + (vw - oldW) / 2, y: T.y + (vh - oldH) / 2, k: Math.max(minK, T.k)});
  requestDraw();
}
if(window.ResizeObserver) new ResizeObserver(() => resize()).observe(wrapEl);
else window.addEventListener('resize', resize);

function loadMap(){
  fetch('../../worldclock/zones.json')
    .then(r => { if(!r.ok) throw new Error(r.status); return r.json(); })
    .then(topo => {
      buildGeo(topo);
      resize();
      const c = getCity(S.fromKey);
      T = worldTransform(c && c.lon != null ? c.lon : 20);
      mapReady = true;
      $('mapLoading').hidden = true;
      requestDraw();
    })
    .catch(err => { console.error(err); $('mapLoading').textContent = 'The map could not load. The table below has every city.'; });
  if(document.fonts && document.fonts.load){
    Promise.all([document.fonts.load(F_HEAD), document.fonts.load(F_NAME), document.fonts.load(F_LOCAL)])
      .then(() => { twCache.clear(); requestDraw(); }).catch(() => {});
  }
}

// ═══════════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════════
function init(){
  readColors();
  mountFromPicker();
  wireInputs();
  wireTable();
  document.querySelectorAll('.quick-start-btn').forEach(b => b.addEventListener('click', () => applyQuickStart(b.dataset.preset)));
  syncInputs();
  render();
  // The whole plan lives in S; the form is redrawn from it on a revisit.
  persist = Persist.init('costofliving-comparator-map', {
    onRestore(){
      normalise(); mountFromPicker(); syncInputs(); render();
      // A link that names the city moves the map to it (a Quick Start does through applyQuickStart).
      if(agentFly){ agentFly = false; if(mapReady) flyTo(homeTransform(), 600); }
    },
    extra: {
      save(){ return S; },
      restore(e){ if(e && typeof e === 'object'){ Object.keys(S).forEach(k => { delete S[k]; }); Object.assign(S, clone(S_DEFAULTS), clone(e)); } }
    }
  });
  SharedScenario.mount('.quick-start-row', { tool: 'costofliving-comparator-map', persist });
  agentReadyResolve();   // a #load link waits for the data, the picker and the mini cache
  loadMap();
  tourCatchUp();

  // Test hook for the audit harness: read-only views of the live state.
  window.__colmap = {
    state: () => clone(S),
    rows: () => (RESULT ? RESULT.rows.map(o => ({ key: o.key, cur: o.cur, home: o.home, E: o.E, fx: o.fx, sal: o.sal, sav: o.sav,
      ratio: o.ratio, q: o.q, cq: o.cq, W: o.W, neg: o.neg, arm: armOf(o), color: colorOf(o), lat: o.c.lat, lon: o.c.lon })) : []),
    summary: () => (RESULT ? { from: RESULT.from && cityKey(RESULT.from), fc: RESULT.fc, fe: RESULT.fe, sal: RESULT.sal, r: RESULT.r,
      cheaper: RESULT.cheaper, dearer: RESULT.dearer, short: RESULT.short, nodata: RESULT.nodata, scale: RESULT.scale } : null),
    live: () => LIVE && { date: LIVE.date, source: LIVE.source },
    marketFx,
    view,
    wage: (key, scale) => { const c = getCity(key); return c ? wageOf(c, scale) : null; },
    scaled: () => (RESULT ? { mult: RESULT.mult, wh: RESULT.wh && RESULT.wh.v } : null),
    labels: () => clone(lastLabels),
    transform: () => ({ ...T, minK, vw, vh }),
    mapReady: () => mapReady,
    arcKinds: () => (geo ? Array.from(geo.kind) : null),
    screenOf: key => { const c = getCity(key); return c && c.lat != null ? screenOf(c) : null; },
    flyTo: (key, dur) => { const c = getCity(key); return c ? flyTo(cityTransform(c), dur || 0) : Promise.resolve(); },
    card: () => (cardKey && !$('placeCard').hidden ? $('placeCard').innerText : null),
    full: () => mapFull,
    shownKeys: () => [...new Set(dotsOnScreen.map(d => d.key))],
  };
}

loadData().catch(err => {
  console.error(err);
  mapNote('The cost of living data could not load. Check your connection and reload the page.', true);
});
})();
