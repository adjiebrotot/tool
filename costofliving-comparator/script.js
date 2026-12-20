(function(){
'use strict';

// ═══════════════════════════════════════════════════════════
// DATA (loaded async)
// ═══════════════════════════════════════════════════════════
let CITIES = [];
let RATES = {};      // bundled: units per USD the indices were priced at
let LIVE = null;     // {rates, date, source, url}: market units per USD, or null
let META_COL = '';
let META_RATE = '';
let RATE_DATE = '';  // bundled rates' YYYY-MM-DD, the floor for a live rate

// Build lookup
const CITY_MAP = {};

async function loadData() {
  const [colRes, rateRes] = await Promise.all([
    fetch('cost_of_living_indices_aggregated.json'),
    fetch('currency_rates.json')
  ]);
  const colJson = await colRes.json();
  const rateJson = await rateRes.json();
  const health = await loadHealth();

  META_COL = parseMonthYear(colJson.metadata.updated_on);
  META_RATE = parseMonthYear(rateJson.metadata.updated_on);
  RATE_DATE = rateJson.metadata.updated_on || '';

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
    health: healthIdx(health, c),
  })).filter(c => c.city && c.country);
  CITIES.sort((a, b) => a.city.localeCompare(b.city));
  CITIES.forEach(c => { CITY_MAP[c.city+'|'+c.country] = c; });

  rateJson.data.forEach(r => { RATES[r.currency] = r.usd_rate; });

  // A live rate saved on an earlier visit is used straight away, so the page
  // never opens on the old bundled rate and then jumps.
  const saved = readLiveCache();
  if(saved) LIVE = saved.live;
  updateDataText();

  init();

  if(!saved || Date.now() - saved.savedAt > LIVE_TTL) refreshLiveRates();
}

// ═══════════════════════════════════════════════════════════
// HEALTH PRICES
//
// health_price_index.json (built by _build/build-health.mjs from the World
// Bank's ICP 2021) holds, per country, how dear health care is next to
// everyday prices: GP and specialist visits, dental care, medicines and
// hospital procedures, priced as one basket in every economy. The ratio has no
// exchange rate in it, so it rides on the city's own cost-of-living index
// excluding housing, which is current and priced at the bundled rate like
// every other index. A country the ICP did not price, or a file that fails to
// load, leaves the index null and the row says "no estimate".
// ═══════════════════════════════════════════════════════════
let HEALTH_META = null;
async function loadHealth(){
  try {
    const r = await fetch('health_price_index.json');
    if(!r.ok) return {};
    const j = await r.json();
    HEALTH_META = j.metadata || null;
    const m = {};
    (j.data || []).forEach(d => { m[d.country] = d.health_ratio; });
    return m;
  } catch(e) { return {}; }
}
function healthIdx(ratios, c){
  const r = ratios[c.country];
  return (r > 0 && c.coli_no_housing > 0) ? r * c.coli_no_housing : null;
}

// ═══════════════════════════════════════════════════════════
// LIVE EXCHANGE RATES
//
// The bundled currency_rates.json is the rate the indices were priced at, so
// it stays the one the index estimates use (see the FX SHOCK note below: local
// prices are sticky, and a newer rate must not reprice a city in its own
// currency). Money that crosses the border is a different matter. It moves at
// today's market rate, so that one comes from a free, keyless, CORS-open daily
// feed, straight from the browser. Any failure falls back to the next source,
// then to the bundled file, so the tool always has a rate.
//
// Feeds publish once a day. The result is kept in localStorage and asked for
// again after LIVE_TTL, which keeps us well inside the feeds' fair-use limits.
// ═══════════════════════════════════════════════════════════
const LIVE_KEY = 'costofliving-comparator:live-fx';
const LIVE_TTL = 6 * 3600 * 1000;    // ask again after 6 hours
const LIVE_TIMEOUT = 8000;           // per source, in ms
// A live rate more than this many times off the bundled one is a feed error or
// a redenomination the feed has not caught up with (the two feeds once disagreed
// 100x on the Syrian pound), never a market move. That currency keeps the
// bundled rate.
const LIVE_SANITY = 5;

// Each source returns {date, rates} with rates in units per USD, upper-case
// codes, or throws.
const LIVE_SOURCES = [
  {
    name: 'ExchangeRate-API',
    home: 'https://www.exchangerate-api.com',
    url: 'https://open.er-api.com/v6/latest/USD',
    parse: j => {
      if(!j || j.result !== 'success' || !j.rates) throw new Error('bad payload');
      return { date: new Date(j.time_last_update_unix * 1000).toISOString().slice(0,10), rates: j.rates };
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

// Keeps only the currencies the dataset uses, and only rates that pass the
// sanity bound against the bundled one. null when nothing usable is left, or
// the feed is older than the bundled file.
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
    // Re-screen with the current bundled file, which may be newer than the cache.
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
      // Never trade a newer saved rate for an older one from a lagging mirror.
      if(LIVE && LIVE.date > live.date) return;
      LIVE = live;
      try { localStorage.setItem(LIVE_KEY, JSON.stringify({ savedAt: Date.now(), live })); } catch(e) {}
      updateDataText();
      rerenderForRates();
      return;
    } catch(e) { /* next source */ }
  }
}

// Redraw with the new rate, unless the user is typing in the results: a redraw
// would drop their cursor, and every field already redraws on blur.
function rerenderForRates(){
  const a = document.activeElement;
  if(a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.closest('#analysisArea, #simpleFxCard')) return;
  render();
}

function updateDataText(){
  renderAssumptions();
  const el = document.getElementById('dataUpdatedText');
  if(!el) return;
  el.textContent = `Cost of living data updated ${META_COL}. `;
  if(LIVE){
    el.append('Live exchange rates as of ' + fmtDay(LIVE.date) + ', from ');
    const a = document.createElement('a');
    a.href = LIVE.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = LIVE.source;
    el.append(a, '.');
  } else {
    el.append(`Exchange rates updated ${META_RATE} (live rates unavailable).`);
  }
  if(HEALTH_META){
    const a = document.createElement('a');
    a.href = HEALTH_META.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'World Bank ICP ' + HEALTH_META.year;
    el.append(' Health care prices from the ', a, '.');
  }
}

function fmtDay(iso){
  const p = String(iso).split('-');
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  return parseInt(p[2],10) + ' ' + (months[parseInt(p[1],10)-1] || p[1]) + ' ' + p[0];
}

// ═══════════════════════════════════════════════════════════
// WHAT THE PAGE ASSUMES (theme.js flips the day and night toggle)
// ═══════════════════════════════════════════════════════════
// Built from the cities, figures and rates on screen: every line names what it
// rests on, and a feature left unused (a custom rate, the rate slider, a typed
// override) says nothing.
function renderAssumptions(){
  const ul = document.getElementById('assumptions');
  if(!ul) return;
  const items = [];
  const updated = META_COL ? ', updated '+META_COL : '';
  // How money crosses between two currencies: the reader's rate, or the market's.
  const fxItem = (from, tos, customOf, shock) => {
    const crossing = tos.filter(t => t.city.currency !== from.currency);
    if(!crossing.length) return;
    const seen = new Set();
    const quote = crossing.filter(t => { const k = t.city.currency+'|'+(customOf(t)||''); if(seen.has(k)) return false; seen.add(k); return true; }).map(t => {
      const c = customOf(t);
      const r = c || marketFx(from.currency, t.city.currency);
      return '1 '+t.city.currency+' = '+fmtFx(r)+' '+from.currency+(c ? ' (your rate)' : '');
    }).join(', ');
    const anyCustom = crossing.some(t => customOf(t));
    const src = crossing.every(t => customOf(t)) ? 'your rate'
      : LIVE ? 'the live rate of '+fmtDay(LIVE.date) : 'the rate of '+(META_RATE || 'the dataset');
    let txt = '<strong>Money crossing currencies converts at '+src+':</strong> '+quote+'.';
    if(shock) txt += ' The rate slider moves '+crossing[0].city.currency+' '+(shock > 0 ? '+' : '')+shock+'% on top of that.';
    if(anyCustom || shock) txt += ' City estimates keep the rate the index was priced at.';
    items.push(txt);
  };
  const salaryItem = list => {
    const on = list.filter(x => x.amount > 0);
    if(!on.length) return;
    items.push('<strong>Salaries are after tax, as you entered them:</strong> '+
      on.map(x => fmtC(x.amount, x.curr)+' in '+x.city).join(', ')+'. Nothing here works out tax.');
  };
  const targetItem = () => {
    if(S.goal !== 'earn') return;
    items.push(S.savingsTarget === 'ratio'
      ? '<strong>The salary you need keeps your savings ratio,</strong> the share of income you save now.'
      : '<strong>The salary you need keeps the same amount of savings,</strong> converted at the market rate.');
  };

  if(S.mode === 'simple'){
    const from = getCity(S.fromKey), to = getCity(S.toKey);
    if(!from || !to){
      items.push('Pick a From and a To city to see what the comparison rests on.');
    } else {
      const ck = coliKey(), fi = getIdx(from, ck), ti = getIdx(to, ck);
      const housing = S.housing === 'include' ? 'with housing' : 'without housing, as when an employer pays for it';
      if(fi && ti){
        const fe = S.fromExpense || 0, te = estDestExpense(from, to, fe);
        items.push('<strong>'+to.city+' costs '+fmtP(ti/fi*100, 0)+' of what '+from.city+' does</strong> on the cost-of-living index '+housing+updated+'.'+
          (fe > 0 && isFinite(te) ? ' Your '+fmtC(fe, from.currency)+' a month of spending becomes '+fmtC(te, to.currency)+' there, for the same lifestyle.' : ''));
      }
      salaryItem([{amount: S.fromSalary||0, curr: from.currency, city: from.city}]
        .concat(S.goal === 'save' ? [{amount: S.toSalary||0, curr: to.currency, city: to.city}] : []));
      targetItem();
      fxItem(from, [{city: to}], () => simpleFx(from, to), fxShockPct());
    }
  } else {
    const from = getCity(S.detailFromKey);
    const tos = (S.detailToCities||[]).map((k, i) => ({city: getCity(k), i})).filter(t => t.city);
    if(!from || !tos.length){
      items.push('Pick a From city and at least one destination to see what the comparison rests on.');
    } else {
      const rows = S.detailRows.filter(r => (r.fromAmount||0) > 0 || (r.overrides && Object.keys(r.overrides).length));
      if(rows.length){
        const cats = [...new Set(rows.map(r => r.catId))].map(id => CATS.find(c => c.id === id) || CATS[0]);
        const scaled = cats.filter(c => c.index !== 'currency_only').map(c => c.label.replace(/^\S+\s/, '').toLowerCase());
        const fxOnly = cats.filter(c => c.index === 'currency_only').map(c => c.label.replace(/^\S+\s/, '').toLowerCase());
        let txt = '<strong>Each of your '+rows.length+' expense '+(rows.length === 1 ? 'row is' : 'rows is')+' scaled by its own category index</strong> from '+from.city+' to '+tos.map(t => t.city.city).join(', ')+updated+', for the same lifestyle';
        if(scaled.length) txt += ': '+scaled.join(', ');
        txt += '.';
        if(fxOnly.length) txt += ' '+fxOnly.join(' and ').replace(/^./, c => c.toUpperCase())+' change only by the exchange rate.';
        items.push(txt);
        if(cats.some(c => c.index === 'health')) items.push('<strong>Medical care and health insurance follow the World Bank\'s ICP 2021 health prices,</strong> set against everyday prices in each country and applied to each city\'s cost-of-living index. They assume the same care and cover, and leave out public schemes paid through tax.');
        const overrides = rows.reduce((n, r) => n + (r.overrides ? Object.keys(r.overrides).filter(k => tos.some(t => String(t.i) === k)).length : 0), 0);
        if(overrides) items.push('<strong>Your '+overrides+' typed '+(overrides === 1 ? 'figure replaces' : 'figures replace')+' the estimate</strong> in '+(overrides === 1 ? 'its cell' : 'those cells')+'.');
        if(S.customFreq && (rows.some(r => rowUnit(r) !== 'monthly') || validPeriod(S.detailIncomeFreq) !== 'monthly')){
          items.push('<strong>Every amount is turned into a month</strong> at its own period or unit price before it is compared.');
        }
      }
      salaryItem([{amount: fromSalaryMonthly(), curr: from.currency, city: from.city}]
        .concat(S.goal === 'save' ? tos.map(t => ({amount: (S.detailToSalaries[t.i]||0)*incomeMult(), curr: t.city.currency, city: t.city.city})) : []));
      targetItem();
      fxItem(from, tos, t => detailFx(t.i, from, t.city), 0);
    }
  }
  ul.innerHTML = items.map(t => '<li>'+t+'</li>').join('');
}

function parseMonthYear(dateStr) {
  if(!dateStr) return '';
  const parts = dateStr.split('-');
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  return (months[parseInt(parts[1],10)-1] || parts[1]) + ' ' + parts[0];
}

// ═══════════════════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════════════════
const S = {
  mode: 'simple', goal: 'save', housing: 'include', savingsTarget: 'ratio',
  fromKey: '', toKey: '',
  fromSalary: 0, toSalary: 0, fromExpense: 0,
  customFxSimple: null,      // null = use DB; number = fromCurr per 1 toCurr (e.g. IDR per AUD)
  fxShock: 0,                // simple mode: % move in the DESTINATION currency's strength (−20…+20)
  // Detailed
  detailFromKey: '', detailToCities: [], detailToSalaries: [],
  detailFromSalary: 0,
  detailRows: [{catId:'rent', fromAmount:0, overrides:{}}],
  customFxDetailed: [],      // per-destination: null = use DB; number = fromCurr per 1 destCurr
  // Custom frequency (detailed mode). Off = every amount is monthly, as before.
  customFreq: false,
  detailIncomeFreq: 'monthly',   // the period Net Income is typed (and required salary shown) in
  detailSavingsFreq: 'monthly',  // the period Savings is shown in; display only
  detailPrevIncomeFreq: null,    // remembered while the feature is off
};
// A Quick Start scenario opens from these, never from whatever is on screen.
const S_DEFAULTS = JSON.parse(JSON.stringify(S));
let persist = null; // mini cache handle (assigned at init)

// ═══════════════════════════════════════════════════════════
// FORMATTERS
// ═══════════════════════════════════════════════════════════
function fmtN(v,d=0){
  if(v==null||!isFinite(v))return'—';
  return Number(v).toLocaleString('en-AU',{minimumFractionDigits:d,maximumFractionDigits:d});
}
// ═══════════════════════════════════════════════════════════
// GLOBAL INCOME TAX CALCULATOR HINT
//
// The salaries here are net (take-home). Where a city's tax rules are loaded
// in the Global Income Tax Calculator (../global-income-tax-calculator/), a
// short line under the salary points there: in "I can save" to turn a known
// gross salary into this net one, in "I need to earn" to find the gross that
// leaves the net income needed. The link opens the calculator set to the city
// (#from=col, read by that tool's script.js), in a new tab so this comparison
// stays as it is. The coverage below mirrors the calculator's engine.js: a
// country whose rules are for one city (Zurich, Milan, Madrid, Tokyo,
// Shanghai) counts only for that city, a US state only once its rules are
// loaded, Canada for its four provinces, Portugal for the mainland.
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
// kind 'gross': the reader may know a gross salary there. kind 'need': the net
// income needed there, monthly, in the city's currency. compact: a table cell.
function gitcHint(city, kind, monthly, compact){
  const job = gitcJob(city);
  if(!job) return '';
  const q = Object.assign({ from: 'col' }, job, kind === 'need'
    ? { dir: 'net', amount: Math.max(0, Math.round(monthly || 0)), period: 'monthly' }
    : { dir: 'gross', period: 'monthly' });
  const href = '../global-income-tax-calculator/#' + Object.keys(q).map(k => k + '=' + encodeURIComponent(q[k])).join('&');
  const place = escAttr(city.city);
  const icon = '<svg class="gitc-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M3 10h14M10 3c1.9 2 2.9 4.4 2.9 7s-1 5-2.9 7c-1.9-2-2.9-4.4-2.9-7s1-5 2.9-7z"/></svg>';
  const go = kind === 'need' ? 'Find the gross salary' : 'Find your net salary';
  if(compact){
    const tip = kind === 'need'
      ? place + ' is covered by the Global Income Tax Calculator: find the gross salary that leaves this net income.'
      : 'Know the gross salary? ' + place + ' is covered by the Global Income Tax Calculator: find the net salary.';
    return `<a class="gitc-hint compact" href="${href}" target="_blank" rel="noopener" data-tip="${tip}" aria-label="${tip}">${icon}<span>${kind === 'need' ? 'Gross needed' : 'Gross to net'}</span><span aria-hidden="true">↗</span></a>`;
  }
  const lead = kind === 'need'
    ? `<strong>${place}</strong> is covered by the Global Income Tax Calculator.`
    : `Know the gross salary? <strong>${place}</strong> is covered by the Global Income Tax Calculator.`;
  const tail = kind === 'need' ? ' that leaves this net income' : '';
  return `<a class="gitc-hint" href="${href}" target="_blank" rel="noopener">${icon}<span class="gitc-text">${lead} <span class="gitc-go">${go}${tail} ↗</span></span></a>`;
}
const escAttr = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function fmtC(v,curr){
  if(v==null||!isFinite(v))return'—';
  const n=Number(v), abs=Math.abs(n), sign=n<0?'-':'';
  return sign+curr+' '+fmtN(abs);
}
function fmtP(v,d=1){return(v!=null&&isFinite(v))?Number(v).toFixed(d)+'%':'—';}
// Format an FX rate so it always carries meaningful precision. Large rates
// (e.g. 1 AUD = 10,800 IDR) show 2 decimals; sub-1 rates (e.g. 1 IDR =
// 0.000055 AUD) expand the decimals so at least 2 significant figures survive
// instead of collapsing to "0.00".
function fmtFx(v){
  if(!isFinite(v)||v===null||v<=0)return'—';
  if(v>=1)return fmtN(v,2);
  const d=Math.min(12,Math.max(2,-Math.floor(Math.log10(v))+1));
  return Number(v).toLocaleString('en-AU',{minimumFractionDigits:2,maximumFractionDigits:d});
}

// ═══════════════════════════════════════════════════════════
// NUMBER INPUT HELPERS
// ═══════════════════════════════════════════════════════════
function parseNum(val) {
  if(typeof val === 'number') return isFinite(val) ? val : 0;
  const cleaned = String(val ?? '').replace(/,/g,'').replace(/[^\d.-]/g,'').trim();
  if(cleaned === '' || cleaned === '-') return 0;
  const n = Number(cleaned);
  return isFinite(n) ? n : 0;
}
// Money fields keep cents and keep a minus sign: "6543.21" must stay 6,543.21
// (not 654,321) and "-5000" must stay −5,000 (not +5,000).
const MONEY_FMT = {maxDecimals:2, allowNegative:true};
function liveMoney(el, fmt) {
  if(!el) return;
  // An empty field stays empty — otherwise clearing an overridden cell would
  // type a "0" override instead of reverting to the estimate.
  if(String(el.value ?? '').trim() === '') return;
  SharedFmt.liveFormat(el, fmt || MONEY_FMT);
}
function formatMoneyValue(val) {
  const n = parseNum(val);
  if(!isFinite(n)) return '';
  // Whole amounts stay whole; cents always show two places ("3,499.20", never "3,499.2").
  return n.toLocaleString('en-AU', {minimumFractionDigits:Number.isInteger(n)?0:2, maximumFractionDigits:2});
}
function formatMoneyInput(el) {
  if(!el) return;
  const raw = String(el.value ?? '').replace(/,/g,'').trim();
  if(raw === '') { el.value = ''; return; }
  el.value = formatMoneyValue(raw);
}

// ═══════════════════════════════════════════════════════════
// CITY UTILITIES
// ═══════════════════════════════════════════════════════════
function getCity(key){return key?CITY_MAP[key]:null;}
function cityKey(c){return c.city+'|'+c.country;}
function cityDisplay(c){return c.city+', '+c.country;}

// Returns 0 (falsy) for a currency with no known USD rate so the conversion
// guards below fire and the UI shows "—" instead of silently converting 1:1.
// This is the bundled rate the indices were priced at.
function getRate(curr){return RATES[curr]||0;}

// fromCurr per 1 toCurr at today's market rate: the live feed when it has
// both currencies, else the bundled pair. Never one of each, which would
// splice two different days into one rate. 0 when neither knows them.
function marketFx(fromCurr,toCurr){
  const lf=LIVE&&LIVE.rates[fromCurr], lt=LIVE&&LIVE.rates[toCurr];
  if(lf&&lt)return lf/lt;
  const fr=getRate(fromCurr), tr=getRate(toCurr);
  return(fr&&tr)?fr/tr:0;
}


// Convert expense from one city to another.
// customRate: fromCurr per toCurr (null = use DB).
// Returns null when no honest estimate exists (a missing index or a missing FX
// rate) so the caller renders "—" instead of a fabricated number.
// An indexed estimate is a ratio of local prices, so it rides the rate the
// indices were priced at, never the custom rate, exactly as Simple mode's does
// (see the FX SHOCK note below). A category with no index (remittance, travel)
// is money crossing the border, so it takes the custom rate when there is one,
// else today's market rate.
// The custom rate also stands in when the dataset has no rate for one of the
// two currencies, since some rate beats no estimate.
function convertExpense(amount, fromCity, toCity, indexKey, customRate){
  if(!fromCity||!toCity)return null;
  if(!amount)return 0;
  const fi=getIdx(fromCity,indexKey), ti=getIdx(toCity,indexKey);
  if(fi==null||ti==null||fi<=0)return null;
  const fr=getRate(fromCity.currency), tr=getRate(toCity.currency);
  const custom=customRate!=null&&customRate>0;
  if(custom&&(indexKey==='currency_only'||!fr||!tr))return amount/customRate*(ti/fi);
  if(indexKey==='currency_only'){const fx=marketFx(fromCity.currency,toCity.currency);return fx?amount/fx:null;}
  if(!fr||!tr)return null;
  return amount/fr*(ti/fi)*tr;
}

// Money crossing the border, so it moves at the market rate.
function convertCurr(amount,fromCurr,toCurr){
  const fx=marketFx(fromCurr,toCurr);
  if(!fx)return NaN; // unknown rate → let the display fall back to "—"
  return amount/fx;
}

// Composite "utilities" weights (they must sum to 1 for a complete city).
const UTIL_PARTS=[['electricity','elec',0.5],['water','water',0.2],['gas','gas',0.3]];

// Index lookup. `idx` is null when the dataset has no value for that component
// (never a stand-in of 100, the base city's level), which would silently invent
// data. For the utilities composite the surviving weights are renormalised and
// the dropped components are reported in `missing` so the UI can say so.
function idxInfo(city, key){
  if(!city)return{idx:null,missing:[]};
  const val=v=>({idx:(v!=null&&v>0)?v:null,missing:[]});
  if(key==='rent')return val(city.rent_index_med);
  if(key==='groceries')return val(city.groceries_index);
  if(key==='eating_out')return val(city.eating_out_index);
  if(key==='electricity')return val(city.elec);
  if(key==='water')return val(city.water);
  if(key==='gas_util')return val(city.gas);
  if(key==='fuel')return val(city.fuel);
  if(key==='health')return val(city.health);
  if(key==='coli_no_housing')return val(city.coli_no_housing);
  if(key==='coli_with_housing')return val(city.coli_with_housing);
  if(key==='currency_only')return{idx:100,missing:[]}; // no index applies, FX only
  if(key==='utilities'){
    let acc=0,wt=0; const missing=[];
    UTIL_PARTS.forEach(([label,prop,w])=>{
      const v=city[prop];
      if(v!=null&&v>0){acc+=w*v;wt+=w;} else missing.push(label);
    });
    return{idx:wt>0?acc/wt:null,missing};
  }
  return{idx:null,missing:[]};
}
function getIdx(city, key){return idxInfo(city,key).idx;}

function coliKey(){return S.housing==='include'?'coli_with_housing':'coli_no_housing';}

// Simple mode's headline estimate: what the source city's monthly expense buys
// for in the destination, quoted in the destination's currency. A ratio of
// local prices, so it rides the priced-at rate (M.idxMult) and never the custom
// rate or the scenario slider — see the FX SHOCK note below.
// 0 when there is nothing to convert; NaN when the data cannot answer.
function estDestExpense(from,to,fe){
  if(!fe)return 0;
  const ck=coliKey();
  const fi=getIdx(from,ck), ti=getIdx(to,ck);
  return(fi&&ti)?fe*simpleMults(from,to).idxMult*(ti/fi):NaN;
}

// ═══════════════════════════════════════════════════════════
// CUSTOM FX GUARDS
// A custom rate only means something between two different currencies. These
// readers are the ONLY way the engine sees a custom rate, so a rate left over
// from an earlier city can never be applied invisibly.
// ═══════════════════════════════════════════════════════════
function usableFx(rate,fromCity,toCity){
  if(!fromCity||!toCity||fromCity.currency===toCity.currency)return null;
  return(rate!=null&&rate>0&&isFinite(rate))?rate:null;
}
function simpleFx(fromCity,toCity){return usableFx(S.customFxSimple,fromCity,toCity);}
function detailFx(ci,fromCity,toCity){return usableFx(S.customFxDetailed[ci],fromCity,toCity);}

// Drops custom rates that no longer apply (city cleared, or both sides now on
// the same currency). Called on every city change and on cache restore.
function pruneCustomFx(){
  S.fxShock=fxShockPct();   // a cached value from an older build can be out of range
  if(!simpleFx(getCity(S.fromKey),getCity(S.toKey)))S.customFxSimple=null;
  if(!Array.isArray(S.customFxDetailed))S.customFxDetailed=[];
  if(!Array.isArray(S.detailToCities)||!S.detailToCities.length)S.detailToCities=[''];
  S.customFxDetailed.length=S.detailToCities.length;
  const df=getCity(S.detailFromKey);
  S.detailToCities.forEach((k,i)=>{
    if(!detailFx(i,df,getCity(k)))S.customFxDetailed[i]=null;
  });
}

// ═══════════════════════════════════════════════════════════
// FX SHOCK (simple mode)
//
// S.fxShock is a percentage move in the DESTINATION currency's strength against
// the source currency, applied on top of whatever base rate is in force (the
// live market rate, or the user's custom rate).
//
// Local prices are sticky and the exchange rate is not. A weaker Rupiah does
// not reprice a Perth lunch in AUD, and it does not reprice a Jakarta lunch in
// IDR either. What it changes is only the bridge between the two: the Perth
// lunch costs an Indonesian more IDR, while an Australian notices nothing.
//
// The maths already works this way. The cost-of-living indices are USD-
// normalised against a base city (this dataset is rebased to Perth = 100, not
// the source's New York; the choice does not matter because it cancels below), so
// index_c = P_c / (e_c * P_base) * 100, where P is the local price of the
// basket and e is units of local currency per USD. Substituting that into the
// estimate makes both the base and the FX terms cancel outright:
//
//   est = expense * (e_dst/e_src) * (I_dst/I_src)  =  expense * P_dst/P_src
//
// A ratio of LOCAL prices, with no rate left in it. So the destination's cost
// in its own currency, and the savings ratio built from it, must hold still
// under any rate the user can touch. Only figures that cross the two currencies
// reprice. Two rules follow, and both are enforced in simpleMults():
//
//   1. The shock slider never reaches the estimate.
//   2. Neither does the custom FX rate. It is a market rate for converting
//      money across the border, NOT a correction to the rate the indices were
//      priced at (that one is the source's, baked into the index, and unknowable
//      from here). Letting it move the estimate would say a Perth lunch got
//      dearer in AUD because the Rupiah slipped, which is exactly wrong.
// ═══════════════════════════════════════════════════════════
const FX_SHOCK_LIMIT = 20;   // +/-%, wide enough for a realistic swing

function fxShockPct(){
  const v = Number(S.fxShock);
  if(!isFinite(v)) return 0;
  return Math.max(-FX_SHOCK_LIMIT, Math.min(FX_SHOCK_LIMIT, Math.round(v)));
}
// 1 (no shock) when the shock cannot mean anything: a city is unset, or both
// sides already share a currency.
function fxShockMult(fromCity,toCity){
  if(!fromCity||!toCity||fromCity.currency===toCity.currency) return 1;
  return 1 + fxShockPct()/100;
}
// Every multiplier simple mode needs, all quoted as fromCurr per 1 toCurr.
// NaN propagates from a missing rate so the UI renders the "no data" dash
// rather than a wrong 1:1 conversion.
function simpleMults(fromCity,toCity){
  const fr = getRate(fromCity?fromCity.currency:''), tr = getRate(toCity?toCity.currency:'');
  const cfx = simpleFx(fromCity,toCity);
  // The rate the indices were priced at. Falls back to the user's rate only
  // when the dataset has none at all, since some rate beats no estimate.
  const priced = (fr&&tr) ? fr/tr : (cfx || NaN);
  // The rate money actually crosses at: the user's if given, else today's
  // market rate, then the scenario on top.
  const today = marketFx(fromCity?fromCity.currency:'', toCity?toCity.currency:'');
  const market = (cfx || today || priced) * fxShockMult(fromCity,toCity);
  return {
    priced, market,
    idxMult:    1/priced,   // src->dst, index estimate only (local prices are sticky)
    fromToMult: 1/market,   // src->dst, for money crossing the border
    toFromMult: market,     // dst->src, for money crossing the border
  };
}

// A destination cell override is an amount in that destination's currency, so
// it stops meaning anything the moment the column changes currency.
function clearColOverrides(ci){
  const k=String(ci);
  S.detailRows.forEach(r=>{if(r.overrides)delete r.overrides[k];});
}
function currOf(city){return city?city.currency:'';}

// ═══════════════════════════════════════════════════════════
// CITY PICKER WIDGET
// ═══════════════════════════════════════════════════════════
// Pickers are rebuilt on every render, so one listener keeps whichever list
// is open pinned to its field.
function placeOpenCityDrops(){document.querySelectorAll('.city-dropdown.open').forEach(d=>d._place&&d._place());}
window.addEventListener('scroll',placeOpenCityDrops,{passive:true,capture:true});
window.addEventListener('resize',placeOpenCityDrops,{passive:true});
function buildCityPicker(containerId, currentKey, onSelect){
  const wrap = document.getElementById(containerId);
  if(!wrap) return;
  const current = getCity(currentKey);
  const input = document.createElement('input');
  input.type='text'; input.className='city-search combo-input'; input.placeholder='Search city…';
  input.autocomplete='off';
  if(current){input.value=cityDisplay(current);input.title=input.value;input.classList.add('has-value');}
  const drop = document.createElement('div');
  drop.className='city-dropdown combo-list';
  drop.setAttribute('role','listbox');
  const btnClear=document.createElement('button');
  btnClear.type='button'; btnClear.className='city-clear'; btnClear.innerHTML=SharedIcon.svg('clear');
  btnClear.setAttribute('tabindex','-1'); btnClear.setAttribute('aria-label','Clear'); btnClear.title='Clear';
  // The city picked, so a blur can put its name back over half-typed text.
  let selKey=current?cityKey(current):'';
  btnClear.addEventListener('mousedown',e=>{
    e.preventDefault();
    input.value=''; input.classList.remove('has-value');
    drop.classList.remove('open');
    selKey='';
    onSelect(null);
    input.focus();
  });
  wrap.innerHTML=''; wrap.appendChild(input); wrap.appendChild(btnClear); wrap.appendChild(drop);

  let focusIdx=-1;
  function renderDrop(q){
    // Every word typed must appear somewhere in the city, state, country or
    // currency, so "paris france" and the shown "Basel, Switzerland" both match.
    const terms=q.toLowerCase().split(/[\s,]+/).filter(Boolean);
    const filtered=CITIES.filter(c=>{
      const hay=(c.city+' '+c.country+' '+c.currency).toLowerCase();
      return terms.every(t=>hay.includes(t));
    });
    // Cities whose own name starts with what was typed come first, then names
    // that hold it, so "Lon" puts London above Barcelona and Enter picks it.
    if(terms.length){
      const t0=terms[0], rank=c=>{const n=c.city.toLowerCase(); return n.startsWith(t0)?0:n.includes(t0)?1:2;};
      filtered.sort((a,b)=>rank(a)-rank(b));
    }
    filtered.splice(60);
    // City (and state, when the data has one) up front; the country rides in a
    // chip on the right so the list scans by city.
    const curKey=current?cityKey(current):'';
    drop.innerHTML=filtered.length
      ? filtered.map((c,i)=>{const k=cityKey(c);return `<div class="city-opt combo-opt${k===curKey?' selected':''}" role="option" data-key="${k}" data-idx="${i}"><span class="combo-main">${c.city}</span><span class="combo-chip" title="${c.country}">${c.country}</span></div>`;}).join('')
      : '<div class="combo-empty">No city matches</div>';
    focusIdx=-1;
    drop.querySelectorAll('.city-opt').forEach(el=>{
      el.addEventListener('mousedown',e=>{
        e.preventDefault();
        const key=el.dataset.key;
        const city=getCity(key);
        input.value=cityDisplay(city); input.classList.add('has-value');
        drop.classList.remove('open');
        selKey=key;
        input.blur();
        onSelect(key);
      });
    });
  }

  // Placed by the site's shared helper (dropdown.js): fixed to the viewport so
  // it can be wider than its field and is not clipped by the table scroller.
  function placeDrop(){
    if(drop.classList.contains('open'))SharedDropdown.place(input,drop,{minWidth:300,maxHeight:260,onAway:()=>{drop.classList.remove('open');input.blur();}});
  }
  drop._place=placeDrop;
  function openDrop(){drop.classList.add('open');placeDrop();}

  // As the Map View's picker: focus selects the name and lists every city,
  // Enter takes the first match, and leaving puts the picked city back (and
  // closes the list, so no document listener piles up on each rebuild).
  input.addEventListener('focus',()=>{input.select();renderDrop('');openDrop();});
  input.addEventListener('input',()=>{renderDrop(input.value);openDrop();input.classList.remove('has-value');});
  input.addEventListener('blur',()=>setTimeout(()=>{
    drop.classList.remove('open');
    const c=getCity(selKey);
    input.value=c?cityDisplay(c):'';
    input.title=input.value;
    input.classList.toggle('has-value',!!c);
  },150));
  input.addEventListener('keydown',e=>{
    const opts=drop.querySelectorAll('.city-opt');
    if(e.key==='ArrowDown'){e.preventDefault();focusIdx=Math.min(focusIdx+1,opts.length-1);}
    else if(e.key==='ArrowUp'){e.preventDefault();focusIdx=Math.max(focusIdx-1,-1);}
    else if(e.key==='Enter'){e.preventDefault();const o=opts[focusIdx<0?0:focusIdx];if(o)o.dispatchEvent(new MouseEvent('mousedown'));return;}
    else if(e.key==='Escape'){input.blur();return;}
    opts.forEach((o,i)=>o.classList.toggle('focused',i===focusIdx));
    if(focusIdx>=0)opts[focusIdx].scrollIntoView({block:'nearest'});
  });
}

// ═══════════════════════════════════════════════════════════
// EXPENSE CATEGORIES (Detailed mode)
// ═══════════════════════════════════════════════════════════
const CATS=[
  {id:'rent',label:'🏠 Rent',index:'rent',tip:'Monthly rent, estimated from the median rent index of each city.'},
  {id:'groceries',label:'🛒 Groceries',index:'groceries',tip:'Supermarket and grocery shopping, eating at home rather than out.'},
  {id:'eating_out',label:'🍽️ Eating Out',index:'eating_out',tip:'Meals bought out: restaurants, cafes and takeaway.'},
  {id:'utilities',label:'⚡ Utilities',index:'utilities',tip:'A blended utility bill, weighted 50% electricity, 20% water and 30% gas.'},
  {id:'electricity',label:'💡 Electricity',index:'electricity',tip:'Residential electricity bills on their own.'},
  {id:'water',label:'💧 Water',index:'water',tip:'Water and sewage bills on their own.'},
  {id:'gas_util',label:'🔥 Gas',index:'gas_util',tip:'Gas utility bills on their own.'},
  {id:'fuel',label:'⛽ Fuel',index:'fuel',tip:'Vehicle fuel, whether petrol or diesel.'},
  {id:'medical',label:'🩺 Medical Care',index:'health',tip:'GP and dentist visits, medicines and procedures you pay for. Scaled by World Bank ICP health prices; public cover is not modelled.'},
  {id:'health_insurance',label:'🛡️ Health Insurance',index:'health',tip:'Your health insurance premium, for the same cover, scaled by the same ICP health prices. Schemes paid through tax are not modelled.'},
  {id:'remittance',label:'💸 Remittance',index:'currency_only',tip:'Money you send abroad. The amount is the same wherever you live, so only the exchange rate changes it between cities.'},
  {id:'intl_travel',label:'✈️ International Travel',index:'currency_only',tip:'International travel, such as flights booked abroad. The price is the same wherever you live, so only the exchange rate changes it between cities.'},
  {id:'other',label:'🌐 Other',index:'coli_no_housing',tip:'Everything else, scaled by the cost-of-living index excluding housing.'},
];

// ═══════════════════════════════════════════════════════════
// CUSTOM FREQUENCY (Detailed mode)
//
// A conversion add-on and nothing more: the engine still works in months. Each
// row carries a unit, and its amounts (the source figure and any destination
// override) are in that unit. rowMult() says how many of them make a month:
//
//   a period   per week        52/12
//   a price    per meal        meals per period x periods a month
//
// Every switch of unit re-expresses the amounts so the money they stand for is
// unchanged (amount x old multiplier = new amount x new multiplier). The state
// keeps the exact figure and the field shows it to its own precision, so a
// round trip gives back exactly what was typed. Rounding 2 trips a year to
// 0.04 a week would quietly book 2.08. So the only things that ever move a
// total are a typed amount and a typed quantity.
//
// The index ratio is linear, so estimating a destination's price per meal and
// multiplying by the meals gives exactly the estimate of the monthly bill.
// ═══════════════════════════════════════════════════════════
const PERIODS={weekly:'week',fortnightly:'fortnight',monthly:'month',yearly:'year'};
const US_GALLON=3.785411784;   // litres
const UNITS={
  meal:  {cat:'eating_out', one:'meal',   many:'meals',   qty:2,   per:'weekly'},
  kwh:   {cat:'electricity',one:'kWh',    many:'kWh',     qty:450, per:'monthly'},
  litre: {cat:'fuel',       one:'litre',  many:'litres',  qty:75,  per:'monthly', litres:1},
  gallon:{cat:'fuel',       one:'gallon', many:'gallons', qty:75/US_GALLON, per:'monthly', litres:US_GALLON},
  trip:  {cat:'intl_travel',one:'trip',   many:'trips',   qty:2,   per:'yearly'},
};
function perMonth(period){return SharedFreq.perYear[period]/12;}
function validPeriod(p){return PERIODS[p]?p:'monthly';}
function unitAllowed(catId,u){return !!PERIODS[u]||!!(UNITS[u]&&UNITS[u].cat===catId);}
function rowUnit(row){return unitAllowed(row.catId,row.unit)?row.unit:'monthly';}
function isUnitPrice(row){return !!UNITS[rowUnit(row)];}
function rowQty(row){const q=Number(row.qty);return isFinite(q)&&q>0?q:0;}
// How many of this row's unit make one month.
function rowMult(row){
  const u=rowUnit(row);
  if(PERIODS[u])return perMonth(u);
  return rowQty(row)*perMonth(validPeriod(row.qtyPer));
}
// Monthly multipliers for the two whole-table figures. Savings is display only,
// and shows monthly while the feature is off.
function incomeMult(){return perMonth(validPeriod(S.detailIncomeFreq));}
function savingsFreq(){return S.customFreq?validPeriod(S.detailSavingsFreq):'monthly';}
function savingsMult(){return perMonth(savingsFreq());}

// Re-express a row in another unit without changing its money. Destination
// overrides are amounts in the same unit, so they move by the same factor.
function setRowUnit(row,to){
  if(!row.overrides)row.overrides={};
  const from=rowUnit(row);
  if(!unitAllowed(row.catId,to)||to===from){row.unit=from;return;}
  const m1=rowMult(row);
  const U=UNITS[to];
  if(U){
    const F=UNITS[from];
    if(F&&F.litres&&U.litres){
      // litre <-> gallon: the same fuel in another measure
      row.qty=rowQty(row)*F.litres/U.litres;
    } else if(row.qtyUnit!==to||!rowQty(row)){
      row.qty=U.qty; row.qtyPer=U.per;
    }
    row.qtyUnit=to;
    if(!rowQty(row)){row.qty=U.qty;row.qtyPer=U.per;}
  }
  row.unit=to;
  const m2=rowMult(row);
  const k=m2>0?m1/m2:0;
  row.fromAmount=(row.fromAmount||0)*k;
  Object.keys(row.overrides).forEach(key=>{row.overrides[key]=(row.overrides[key]||0)*k;});
}
// The quantity's own period follows the SharedFreq rule: 2 meals a week is
// 8.67 a month, not 2.
function rescale(v,from,to){return(Number(v)||0)*SharedFreq.perYear[from]/SharedFreq.perYear[to];}
function setRowQtyPer(row,to){
  const from=validPeriod(row.qtyPer);
  to=validPeriod(to);
  if(from===to)return;
  row.qty=rescale(rowQty(row),from,to);
  row.qtyPer=to;
}
function setIncomeFreq(to){
  const from=validPeriod(S.detailIncomeFreq);
  to=validPeriod(to);
  if(from===to){S.detailIncomeFreq=to;return;}
  const cv=v=>rescale(v,from,to);
  S.detailFromSalary=cv(S.detailFromSalary);
  S.detailToSalaries=(S.detailToSalaries||[]).map(cv);
  S.detailIncomeFreq=to;
}
// Switching the feature off puts every amount back on a month, so the table
// is exactly the monthly one it always was. The units are remembered and put
// back when it is switched on again.
function setCustomFreq(on){
  on=!!on;
  if(on===!!S.customFreq)return;
  if(!on){
    S.detailRows.forEach(r=>{
      const u=rowUnit(r);
      r.prevUnit=u==='monthly'?null:u;
      setRowUnit(r,'monthly');
    });
    const inc=validPeriod(S.detailIncomeFreq);
    S.detailPrevIncomeFreq=inc==='monthly'?null:inc;
    setIncomeFreq('monthly');
  } else {
    S.detailRows.forEach(r=>{
      const u=r.prevUnit; delete r.prevUnit;
      if(u&&unitAllowed(r.catId,u))setRowUnit(r,u);
    });
    if(S.detailPrevIncomeFreq)setIncomeFreq(S.detailPrevIncomeFreq);
    S.detailPrevIncomeFreq=null;
  }
  S.customFreq=on;
}
// Repairs a restored or hand-edited state so the invariant holds: with the
// feature off, every row and the income are monthly.
function normaliseFreq(){
  S.customFreq=!!S.customFreq;
  S.detailIncomeFreq=validPeriod(S.detailIncomeFreq);
  S.detailSavingsFreq=validPeriod(S.detailSavingsFreq);
  S.detailRows.forEach(r=>{
    if(!r.overrides)r.overrides={};
    r.unit=rowUnit(r);
    r.qtyPer=validPeriod(r.qtyPer);
    if(!S.customFreq&&r.unit!=='monthly')setRowUnit(r,'monthly');
  });
  if(!S.customFreq&&S.detailIncomeFreq!=='monthly')setIncomeFreq('monthly');
}
function unitOptions(catId,cur){
  const opts=Object.entries(PERIODS).map(([k,v])=>[k,'per '+v]);
  Object.entries(UNITS).forEach(([k,U])=>{if(U.cat===catId)opts.push([k,'per '+U.one+(k==='gallon'?' (US)':'')]);});
  return opts.map(([k,l])=>`<option value="${k}" ${k===cur?'selected':''}>${l}</option>`).join('');
}
function periodOptions(cur){
  return Object.entries(PERIODS).map(([k,v])=>`<option value="${k}" ${k===cur?'selected':''}>${v}</option>`).join('');
}
// Unit prices can be small (AUD 0.3081 a kWh, the way tariffs are quoted), so
// their fields and figures keep four decimals; everything else keeps cents.
const UNIT_FMT={maxDecimals:4, allowNegative:true};
function fmtDec(v,d){return Number(v).toLocaleString('en-AU',{minimumFractionDigits:0,maximumFractionDigits:d});}
function rowFieldValue(v,row){
  if(!isUnitPrice(row))return formatMoneyValue(v);
  const n=parseNum(v);
  return fmtDec(n,Math.abs(n)<100?4:2);
}
function fmtRowC(v,curr,row){
  if(!isUnitPrice(row)||v==null||!isFinite(v)||Math.abs(v)>=1000)return fmtC(v,curr);
  const n=Number(v);
  return(n<0?'-':'')+curr+' '+fmtDec(Math.abs(n),Math.abs(n)<100?4:2);
}
// "= AUD 60 a week": what a unit-priced row comes to over its quantity's period.
function unitTotalLine(price,curr,row){
  if(!isUnitPrice(row)||price==null||!isFinite(price))return'';
  const per=validPeriod(row.qtyPer);
  return`<div class="sub-num" style="text-align:right;margin-top:2px;">= ${fmtC(price*rowQty(row),curr)} a ${PERIODS[per]}</div>`;
}

// ═══════════════════════════════════════════════════════════
// RENDER ORCHESTRATOR
// ═══════════════════════════════════════════════════════════
function render(){
  pruneCustomFx();                // never carry a custom rate that no longer applies
  if(persist) persist.schedule(); // render is the universal funnel — save the current S
  // Housing row visibility
  document.getElementById('housingRow').style.display=S.mode==='simple'?'flex':'none';
  document.getElementById('simpleCityCard').style.display=S.mode==='simple'?'flex':'none';
  document.getElementById('freqRow').style.display=S.mode==='detailed'?'flex':'none';
  const fchk=document.getElementById('customFreqChk');
  if(fchk)fchk.checked=!!S.customFreq;
  syncSwapButton();

  if(S.mode==='simple'){
    renderSimpleFxSection(getCity(S.fromKey),getCity(S.toKey));
  } else {
    // Emptied as well as hidden: its inputs would otherwise stay on the page, and in the mini cache's fields.
    const fxCard=document.getElementById('simpleFxCard');
    if(fxCard){fxCard.style.display='none';fxCard.innerHTML='';}
  }
  renderAnalysisArea();
}

// Results only. Kept separate from render() so dragging the FX slider can
// refresh the numbers without rebuilding (and so killing the drag of) the
// slider element itself.
function renderAnalysisArea(){
  const area=document.getElementById('analysisArea');
  if(S.mode==='simple'){
    const from=getCity(S.fromKey), to=getCity(S.toKey);
    if(!from||!to){
      area.innerHTML=`<div class="card placeholder"><div class="icon">🗺️</div><div>Select a From and To city above to begin your analysis.</div></div>`;
      renderAssumptions();
      return;
    }
    S.goal==='save'?renderSimpleSave(area,from,to):renderSimpleEarn(area,from,to);
  } else {
    renderDetailed(area);
  }
  renderAssumptions();
}

function renderSimpleFxSection(from,to){
  const card=document.getElementById('simpleFxCard');
  if(!card)return;
  if(!from||!to||from.currency===to.currency){card.style.display='none';card.innerHTML='';return;}
  const fc=from.currency, tc=to.currency;
  const defRate=marketFx(fc,tc);
  const defFmt=defRate?fmtFx(defRate):'—';
  const pct=fxShockPct();
  card.style.display='flex';
  card.innerHTML=`
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;width:100%;">
      <span style="font-size:0.78rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;white-space:nowrap;">Custom FX Rate</span>
      <span style="font-size:0.88rem;white-space:nowrap;">1&nbsp;<strong>${tc}</strong>&nbsp;=</span>
      <input type="text" inputmode="decimal" class="num-input" id="simpleFxInput" data-unit="${fc}" data-min="0" data-max="1000000000"
        value="${S.customFxSimple!=null?fmtFx(S.customFxSimple):''}"
        placeholder="${defFmt}"
        style="width:130px;"/>
      <span style="font-size:0.88rem;font-family:'DM Mono',monospace;white-space:nowrap;"><strong>${fc}</strong></span>
      <span style="font-size:0.78rem;color:var(--muted);white-space:nowrap;">Default: ${defFmt}&nbsp;${fc}</span>
    </div>
    <div class="fx-shock ${pct?'shocked':''}" id="fxShockBlock">
      <div class="fx-shock-head">
        <span class="fx-shock-title">What if ${tc} moves?</span>
        <span class="fx-shock-val" id="fxShockVal">${fxShockReadout(from,to)}</span>
      </div>
      <input type="range" id="fxShockSlider" data-unit="%" min="-${FX_SHOCK_LIMIT}" max="${FX_SHOCK_LIMIT}" step="1" value="${pct}"
        aria-label="Exchange rate scenario, percent change in ${tc} against ${fc}"/>
      <div class="fx-shock-note">
        <span>${to.city} costs stay the same in ${tc}. Only ${fc} conversions move.</span>
        <button type="button" class="fx-shock-reset" id="fxShockReset">Reset</button>
      </div>
    </div>`;
  const inp=document.getElementById('simpleFxInput');
  if(inp){
    inp.addEventListener('input',()=>{
      const raw=String(inp.value).replace(/,/g,'').trim();
      const v=parseFloat(raw);
      S.customFxSimple=(isFinite(v)&&v>0)?v:null;
      if(persist)persist.schedule();
    });
    inp.addEventListener('blur',()=>{render();});
  }
  const sl=document.getElementById('fxShockSlider');
  // Both ends named under it, like every finance slider (drawn here because
  // this card is built after the page's first pass).
  if(sl && window.SharedSlider) SharedSlider.enhance(sl);
  if(sl){
    // Refresh the readout and the results in place. A full render() here would
    // replace the range input mid-drag and the gesture would die.
    sl.addEventListener('input',()=>{
      S.fxShock=Number(sl.value)||0;
      updateFxShockUI(from,to);
      renderAnalysisArea();
      if(persist)persist.schedule();
    });
  }
  const rst=document.getElementById('fxShockReset');
  if(rst)rst.addEventListener('click',()=>{
    S.fxShock=0;
    if(sl)sl.value='0';
    updateFxShockUI(from,to);
    renderAnalysisArea();
    if(persist)persist.schedule();
  });
}

// "+8%  1 AUD = 13,667 IDR": the scenario and the rate it implies.
function fxShockReadout(from,to){
  const pct=fxShockPct();
  const M=simpleMults(from,to);
  const rate=isFinite(M.market)?fmtFx(M.market)+' '+from.currency:'—';
  return `${pct>0?'+':''}${pct}%  ·  1 ${to.currency} = ${rate}`;
}

// In-place refresh of just the readout (never the range input, which would kill
// the drag).
function updateFxShockUI(from,to){
  const val=document.getElementById('fxShockVal');
  if(val)val.textContent=fxShockReadout(from,to);
  const blk=document.getElementById('fxShockBlock');
  if(blk)blk.classList.toggle('shocked',!!fxShockPct());
}

// ═══════════════════════════════════════════════════════════
// SIMPLE – I CAN SAVE
// ═══════════════════════════════════════════════════════════
function renderSimpleSave(area,from,to){
  const fc=from.currency, tc=to.currency;
  const fs=S.fromSalary||0, fe=S.fromExpense||0, ts=S.toSalary||0;
  const M=simpleMults(from,to);
  const fromToMult=M.fromToMult, toFromMult=M.toFromMult;
  const te=estDestExpense(from,to,fe);
  const fSav=fs-fe, tSav=ts-te;
  // A savings ratio needs a positive salary to divide by — otherwise show "—"
  // rather than a made-up 0%.
  const fRatio=fs>0?fSav/fs*100:null, tRatio=ts>0?tSav/ts*100:null;

  // Cross-currency display (uses custom FX if set)
  const xc=(a,c1,c2)=>{if(c1===c2)return a;return(c1===fc)?a*fromToMult:a*toFromMult;};
  const cc=(a,c1,c2)=>c1!==c2?`<div class="field-approx">≈ ${fmtC(xc(a,c1,c2),c2)}</div>`:'';

  area.innerHTML=`
<section class="analysis-card card">
  <div class="verdict summary-box" id="ss_summary"></div>
  <div class="compare-cols">
    <div class="col-card">
      <div class="col-header">📍 ${from.city}, ${from.country}</div>
      <div class="col-sub">${fc}</div>
      <div class="field-row">
        <div class="field-label">Net salary</div>
        <div class="input-wrap"><span class="curr-tag">${fc}</span><input type="text" inputmode="decimal" class="num-input has-per" id="ss_fs" data-min="0" data-max="100000000000" value="${formatMoneyValue(fs)||''}" placeholder="0"/><span class="per-tag">/mo</span></div>
        ${cc(fs,fc,tc)}
        ${gitcHint(from,'gross')}
      </div>
      <div class="field-row">
        <div class="field-label">Expenses</div>
        <div class="input-wrap"><span class="curr-tag">${fc}</span><input type="text" inputmode="decimal" class="num-input has-per" id="ss_fe" data-min="0" data-max="100000000000" value="${formatMoneyValue(fe)||''}" placeholder="0"/><span class="per-tag">/mo</span></div>
        ${cc(fe,fc,tc)}
      </div>
      <div class="field-row">
        <div class="field-label">Monthly savings</div>
        <div class="sav-block ${fSav>=0?'positive':'negative'}">
          <div class="sav-val">${fmtC(fSav,fc)}</div>
          ${cc(fSav,fc,tc)}
          <div class="sav-ratio">${fRatio!=null?fmtP(fRatio)+' savings ratio':'—'}</div>
        </div>
      </div>
    </div>
    <div class="col-card">
      <div class="col-header">🏁 ${to.city}, ${to.country}</div>
      <div class="col-sub">${tc}</div>
      <div class="field-row">
        <div class="field-label">Net salary</div>
        <div class="input-wrap"><span class="curr-tag">${tc}</span><input type="text" inputmode="decimal" class="num-input has-per" id="ss_ts" data-min="0" data-max="100000000000" value="${formatMoneyValue(ts)||''}" placeholder="0"/><span class="per-tag">/mo</span></div>
        ${cc(ts,tc,fc)}
        ${gitcHint(to,'gross')}
      </div>
      <div class="field-row">
        <div class="field-label">
          Estimated monthly expenses
          <span class="tip-icon" data-tip="Estimated using ${S.housing==='include'?'full cost-of-living':'non-housing cost-of-living'} index ratio between cities. Data updated ${META_COL}.${estTipFx(from,to)}">?</span>
        </div>
        <div class="sav-block neutral">
          <div class="sav-val mono">${fmtC(te,tc)}</div>
          ${cc(te,tc,fc)}
        </div>
      </div>
      <div class="field-row">
        <div class="field-label">Monthly savings</div>
        <div class="sav-block ${tSav>=0?'positive':'negative'}">
          <div class="sav-val">${fmtC(tSav,tc)}</div>
          ${cc(tSav,tc,fc)}
          <div class="sav-ratio">${tRatio!=null?fmtP(tRatio)+' savings ratio':'—'}</div>
        </div>
      </div>
    </div>
  </div>
</section>`;
  SharedVerdict.set('ss_summary',Object.assign({tone:''},buildSaveSummary(from,to,fc,tc,fromToMult,toFromMult,fSav,tSav,fRatio,tRatio)));

  const fsEl = document.getElementById('ss_fs');
  if(fsEl) {
    fsEl.addEventListener('input', e => { liveMoney(e.target); S.fromSalary = parseNum(e.target.value); });
    fsEl.addEventListener('blur', e => { formatMoneyInput(e.target); render(); });
  }
  const feEl = document.getElementById('ss_fe');
  if(feEl) {
    feEl.addEventListener('input', e => { liveMoney(e.target); S.fromExpense = parseNum(e.target.value); });
    feEl.addEventListener('blur', e => { formatMoneyInput(e.target); render(); });
  }
  const tsEl = document.getElementById('ss_ts');
  if(tsEl) {
    tsEl.addEventListener('input', e => { liveMoney(e.target); S.toSalary = parseNum(e.target.value); });
    tsEl.addEventListener('blur', e => { formatMoneyInput(e.target); render(); });
  }
}

// The "I can save" answer: one sentence (the savings gap), then the ratio
// comparison and any FX scenario under it, through SharedVerdict.
function buildSaveSummary(from,to,fc,tc,fromToMult,toFromMult,fSav,tSav,fRatio,tRatio){
  if(!S.fromSalary&&!S.toSalary)return{title:'Enter your salaries above to see the comparison summary.'};
  // A gap built on a blank salary would be a confident wrong answer.
  if(!S.fromSalary)return{title:`Enter your net salary in ${from.city} to compare.`};
  if(!S.toSalary)return{title:`Enter a net salary in ${to.city} to compare.`};
  // Nominal-savings gap, expressed in the destination currency (and the source
  // currency), converted with the same custom-aware FX the on-screen cells use.
  const nomDiffTC=tSav-fSav*fromToMult;
  const nomDiffFC=nomDiffTC*toFromMult;
  const ratDiff=tRatio-fRatio;
  const nomPos=nomDiffTC>=0, ratPos=ratDiff>=0;
  const contradict=(nomPos!==ratPos)&&Math.abs(ratDiff)>0.5&&Math.abs(nomDiffTC)>0.5;
  const gap=`${fmtC(Math.abs(nomDiffTC),tc)}${fc!==tc?' (≈ '+fmtC(Math.abs(nomDiffFC),fc)+')':''}`;
  let title;
  if(Math.abs(nomDiffTC)<0.5)title=`Living in ${to.city} gives roughly the same nominal savings as ${from.city}.`;
  else title=`Living in ${to.city} gives you <span class="v-num" style="color:var(${nomPos?'--positive-em':'--negative-em'});font-weight:700;">${gap}</span> ${nomPos?'more':'less'} in monthly savings.`;
  // The nominal gap crosses currencies, so it is the half that moves with the
  // slider; the ratio comparison is FX-free.
  const shock=fxShockLine(from,to,true);
  if(tRatio==null||fRatio==null)return{title,body:shock};
  let rat;
  if(Math.abs(ratDiff)<0.5)rat=`The savings ratio is similar: ${fmtP(tRatio)} vs ${fmtP(fRatio)}.`;
  else{
    const word=ratPos?'higher':'lower';
    const lead=contradict?`But the savings ratio is ${word}`:`The savings ratio is ${word}${Math.abs(nomDiffTC)<0.5?'':' too'}`;
    rat=`${lead}: ${fmtP(tRatio)} vs ${fmtP(fRatio)} (${ratPos?'+':'−'}${fmtP(Math.abs(ratDiff))}).`;
  }
  return{title,body:rat+(shock?' '+shock:'')};
}

// ═══════════════════════════════════════════════════════════
// SIMPLE – I NEED TO EARN
// ═══════════════════════════════════════════════════════════
function renderSimpleEarn(area,from,to){
  const fc=from.currency, tc=to.currency;
  const fs=S.fromSalary||0, fe=S.fromExpense||0;
  const M=simpleMults(from,to);
  const fromToMult=M.fromToMult, toFromMult=M.toFromMult;
  const fSav=fs-fe, fRatio=fs>0?fSav/fs:0;
  const te=estDestExpense(from,to,fe);

  // toReq === null means "no single answer" (see reqSalNote): matching a 100%
  // savings ratio, or a ratio against zero destination expenses, is true at any
  // salary, so quoting a number (the old "SGD 0") would be nonsense.
  let toReq=null,toSav=null,toRatio=null;
  if(S.savingsTarget==='ratio'){
    if(isFinite(te)&&te>0&&fRatio<1)toReq=te/(1-fRatio);
  } else {
    const fSavInTo=fSav*fromToMult;
    if(isFinite(te)&&isFinite(fSavInTo))toReq=te+fSavInTo;
  }
  if(toReq!=null){toSav=toReq-te; toRatio=toReq>0?toSav/toReq*100:0;}

  const xc=(a,c1,c2)=>{if(c1===c2)return a;return(c1===fc)?a*fromToMult:a*toFromMult;};
  const cc=(a,c1,c2)=>(c1!==c2&&a!=null)?`<div class="field-approx">≈ ${fmtC(xc(a,c1,c2),c2)}</div>`:'';
  const fRatPct=fRatio*100;
  const reqTip=toReq!=null?'':reqSalNote(te,fRatio,to,tc);

  area.innerHTML=`
<section class="analysis-card card">
  <div class="target-row">
    <span style="font-size:0.85rem;color:var(--muted);">Target:</span>
    <div class="seg-group" id="targetGroup">
      <button class="seg-btn ${S.savingsTarget==='ratio'?'active':''}" type="button" aria-pressed="${S.savingsTarget==='ratio'}" data-val="ratio">Savings ratio</button>
      <button class="seg-btn ${S.savingsTarget==='nominal'?'active':''}" type="button" aria-pressed="${S.savingsTarget==='nominal'}" data-val="nominal">Nominal savings</button>
    </div>
  </div>
  <div class="verdict summary-box" id="ss_summary"></div>
  <div class="compare-cols">
    <div class="col-card">
      <div class="col-header">📍 ${from.city}, ${from.country}</div>
      <div class="col-sub">${fc}</div>
      <div class="field-row">
        <div class="field-label">Net salary</div>
        <div class="input-wrap"><span class="curr-tag">${fc}</span><input type="text" inputmode="decimal" class="num-input has-per" id="se_fs" data-min="0" data-max="100000000000" value="${formatMoneyValue(fs)||''}" placeholder="0"/><span class="per-tag">/mo</span></div>
        ${cc(fs,fc,tc)}
        ${gitcHint(from,'gross')}
      </div>
      <div class="field-row">
        <div class="field-label">Expenses</div>
        <div class="input-wrap"><span class="curr-tag">${fc}</span><input type="text" inputmode="decimal" class="num-input has-per" id="se_fe" data-min="0" data-max="100000000000" value="${formatMoneyValue(fe)||''}" placeholder="0"/><span class="per-tag">/mo</span></div>
        ${cc(fe,fc,tc)}
      </div>
      <div class="field-row">
        <div class="field-label">Monthly savings</div>
        <div class="sav-block ${fSav>=0?'positive':'negative'}">
          <div class="sav-val">${fmtC(fSav,fc)}</div>
          ${cc(fSav,fc,tc)}
          <div class="sav-ratio">${fs>0?fmtP(fRatPct)+' savings ratio':'—'}</div>
        </div>
      </div>
    </div>
    <div class="col-card">
      <div class="col-header">🏁 ${to.city}, ${to.country}</div>
      <div class="col-sub">${tc}</div>
      <div class="field-row">
        <div class="field-label">Required net monthly salary${reqTip?` <span class="tip-icon" data-tip="${reqTip}">?</span>`:''}</div>
        <div class="sav-block positive">
          <div class="req-val">${fmtC(toReq,tc)}</div>
          ${cc(toReq,tc,fc)}
        </div>
        ${toReq!=null&&isFinite(toReq)&&toReq>0?gitcHint(to,'need',toReq):''}
      </div>
      <div class="field-row">
        <div class="field-label">
          Estimated monthly expenses
          <span class="tip-icon" data-tip="Estimated using ${S.housing==='include'?'full cost-of-living':'non-housing cost-of-living'} index ratio. Data updated ${META_COL}.${estTipFx(from,to)}">?</span>
        </div>
        <div class="sav-block neutral">
          <div class="sav-val mono">${fmtC(te,tc)}</div>
          ${cc(te,tc,fc)}
        </div>
      </div>
      <div class="field-row">
        <div class="field-label">Monthly savings</div>
        <div class="sav-block ${toSav==null?'neutral':(toSav>=0?'positive':'negative')}">
          <div class="sav-val">${fmtC(toSav,tc)}</div>
          ${cc(toSav,tc,fc)}
          <div class="sav-ratio">${toRatio!=null?fmtP(toRatio)+' savings ratio':'—'}</div>
        </div>
      </div>
    </div>
  </div>
</section>`;
  SharedVerdict.set('ss_summary',Object.assign({tone:''},buildEarnSummary(from,to,fc,tc,M,toReq,fSav,fRatPct,toRatio,te,fRatio)));

  const sefsEl = document.getElementById('se_fs');
  if(sefsEl) {
    sefsEl.addEventListener('input', e => { liveMoney(e.target); S.fromSalary = parseNum(e.target.value); });
    sefsEl.addEventListener('blur', e => { formatMoneyInput(e.target); render(); });
  }
  const sefeEl = document.getElementById('se_fe');
  if(sefeEl) {
    sefeEl.addEventListener('input', e => { liveMoney(e.target); S.fromExpense = parseNum(e.target.value); });
    sefeEl.addEventListener('blur', e => { formatMoneyInput(e.target); render(); });
  }
  document.getElementById('targetGroup').querySelectorAll('.seg-btn').forEach(btn=>{
    btn.addEventListener('click',()=>{S.savingsTarget=btn.dataset.val;render();});
  });
}

// Why a required salary has no single answer. Also used as the tooltip next to
// the "—" so the user is told, not left guessing.
function reqSalNote(te,fRatio,to,tc){
  if(!isFinite(te))return`No exchange rate for ${tc}, so the ${to.city} expenses cannot be estimated.`;
  if(S.savingsTarget==='ratio'&&(te<=0||fRatio>=1))
    return`With no monthly expenses your savings ratio is 100% at any salary, so no single salary matches it. Add your expenses, or switch the target to nominal savings.`;
  return`Not enough data to work out a required salary for ${to.city}.`;
}

function buildEarnSummary(from,to,fc,tc,M,toReq,fSav,fRatPct,toRatio,te,fRatio){
  if(!S.fromSalary)return{title:'Enter your current salary and expenses to calculate what you need to earn in '+to.city+'.'};
  if(toReq==null)return{title:reqSalNote(te,fRatio,to,tc)};
  const cross=fc!==tc?' (≈ '+fmtC(toReq*M.toFromMult,fc)+')':'';
  const need=`<strong class="v-num">${fmtC(toReq,tc)}</strong>${cross}`;
  if(S.savingsTarget==='ratio'){
    // A ratio target is FX-free on both sides: the required salary and the
    // expenses it has to cover are both in the destination currency.
    return{title:`To keep the same ${fmtP(fRatPct)} savings ratio in ${to.city}, you need a net monthly salary of ${need}.`,
      body:fxShockLine(from,to,false)};
  } else {
    const fSavInTo=fSav*M.fromToMult;
    const cross2=fc!==tc?' (≈ '+fmtC(fSav,fc)+')':'';
    return{title:`To keep the same nominal savings of ${fmtC(fSavInTo,tc)}${cross2} in ${to.city}, you need a net monthly salary of ${need}.`,
      body:fxShockLine(from,to,true)};
  }
}

// Appended to the estimated-expenses tooltip while the slider is off zero, so
// the one figure the shock does NOT move is explained rather than suspected.
function estTipFx(from,to){
  if(!fxShockPct()||fxShockMult(from,to)===1)return'';
  return` The FX scenario does not change this: it is a ratio of local prices, and a currency move does not reprice ${to.city}'s shops.`;
}

// Appended to a summary while the slider is off zero, so a scenario figure is
// never mistaken for the live one. `exposed` says whether the headline number
// moves with the rate; for a savings-ratio target it does not.
function fxShockLine(from,to,exposed){
  const pct=fxShockPct();
  if(!pct||fxShockMult(from,to)===1)return'';   // no shock, or same currency both sides
  return`💱 Scenario: ${to.currency} ${Math.abs(pct)}% `
    +`${pct>0?'stronger':'weaker'}. `
    +(exposed?`This figure moves with the rate.`:`This ${to.currency} figure does not move with the rate.`);
}

// ═══════════════════════════════════════════════════════════
// DETAILED MODE
// ═══════════════════════════════════════════════════════════
function renderDetailed(area){
  if(!S.detailToCities||S.detailToCities.length===0) S.detailToCities=[''];
  if(!S.detailToSalaries||S.detailToSalaries.length!==S.detailToCities.length){
    S.detailToSalaries=S.detailToCities.map((_,i)=>S.detailToSalaries?.[i]||0);
  }
  if(!S.detailRows||S.detailRows.length===0) S.detailRows=[{catId:'rent',fromAmount:0,overrides:{}}];
  normaliseFreq();
  pruneCustomFx();
  if(persist) persist.schedule();

  const fromCity=getCity(S.detailFromKey);
  const toCities=S.detailToCities.map(k=>getCity(k));

  area.innerHTML=`<section class="analysis-card card" id="detailSec">${buildDetailHTML(fromCity,toCities)}</section>`;
  SharedVerdict.set('dt_summary',Object.assign({tone:''},buildDetailSummary(fromCity,toCities)));
  wireDetail(fromCity,toCities);
}

// The Detailed answer in one sentence: what each destination must pay (I need
// to earn), or what each leaves you (I can save), in the table's own periods.
function joinList(a){return a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];}
function buildDetailSummary(fromCity,toCities){
  const dests=toCities.map((tc,ci)=>({tc,ci})).filter(d=>d.tc);
  if(!fromCity||!dests.length)return{title:'Pick a From city and at least one destination to compare.'};
  const fSalM=fromSalaryMonthly();
  if(!fSalM)return{title:`Enter your net salary in ${fromCity.city} to compare.`};
  const fc=fromCity.currency, fSavM=fSalM-fromTotalExp();
  const incP=PERIODS[validPeriod(S.detailIncomeFreq)], savP=PERIODS[savingsFreq()];
  if(S.goal==='earn'){
    const got=dests.map(d=>{const m=calcReqSal(d.ci,fromCity,d.tc);return m==null?null:`${fmtC(m/incomeMult(),d.tc.currency)} in ${d.tc.city}`;}).filter(Boolean);
    if(!got.length)return{title:'No destination has a single required salary yet.',body:'The ? beside each figure in the Net salary row says why.'};
    const keep=S.savingsTarget==='ratio'
      ?`To keep your ${fmtP(fSavM/fSalM*100)} savings ratio from ${fromCity.city}`
      :`To keep saving ${fmtC(fSavM/savingsMult(),fc)} a ${savP} as in ${fromCity.city}`;
    return{title:`${keep}, you need a net salary a ${incP} of ${joinList(got)}.`};
  }
  const got=dests.map(d=>{
    const sal=(S.detailToSalaries[d.ci]||0)*incomeMult(), exp=destTotalExp(d.ci,fromCity,d.tc);
    if(!sal||exp==null)return null;
    return`${fmtC((sal-exp)/savingsMult(),d.tc.currency)} (${fmtP((sal-exp)/sal*100)}) in ${d.tc.city}`;
  }).filter(Boolean);
  if(!got.length)return{title:'Enter a net salary for each destination to compare savings.'};
  return{title:`You save ${fmtC(fSavM/savingsMult(),fc)} a ${savP} (${fmtP(fSavM/fSalM*100)}) in ${fromCity.city}, against ${joinList(got)}.`};
}

// A column's grip: n counts the city columns, From first.
function gripHtml(n,tip){
  return`<button type="button" class="col-grip" data-col-grip="${n}" title="${tip}" aria-label="${tip} Arrow keys move it one place.">⠿</button>`;
}

function buildDetailHTML(fromCity,toCities){
  const fc=fromCity?fromCity.currency:'—';
  const tcs=toCities.map(c=>c?c.currency:'—');

  // City search headers using inline selects for detail mode
  let thFrom=`<th class="city-th">
    <div style="font-size:0.72rem;color:var(--muted);margin-bottom:3px;display:flex;align-items:center;gap:4px;">
      ${gripHtml(0,'Drag to move the From city. The city that lands first becomes the From city.')}
      <span>📍 FROM CITY</span>
    </div>
    <div class="city-picker" id="dtFromPicker" style="min-width:160px;"></div>
    <div class="sub-num" style="margin-top:3px;">${fc}</div>
  </th>`;

  let thTos=toCities.map((tc,i)=>{
    const destCurr=tcs[i];
    return`<th class="city-th">
    <div style="font-size:0.72rem;color:var(--muted);margin-bottom:3px;display:flex;align-items:center;gap:4px;">
      ${gripHtml(i+1,'Drag to move this city. Drop it first to make it the From city, keeping its figures.')}
      <span>🏁 DESTINATION ${i+1}</span>
      ${SharedIcon.button('trash', 'Remove destination', 'sm rmv-city-btn', `data-ci="${i}"`)}
    </div>
    <div class="city-picker" id="dtToPicker${i}" style="min-width:140px;"></div>
    <div class="sub-num" style="margin-top:3px;">${destCurr}</div>
  </th>`;
  }).join('');

  // FX Rate row (custom) — one cell per destination; empty when not needed
  const anyFx=toCities.some((tc,i)=>tc&&fromCity&&tcs[i]!==fc);
  let fxFrom=`<td></td>`;
  let fxTos=toCities.map((tc,i)=>{
    const destCurr=tcs[i];
    if(!tc||!fromCity||destCurr===fc)return`<td class="num-td"></td>`;
    const defFx=fmtFx(marketFx(fc,destCurr));
    const curCustomFx=detailFx(i,fromCity,tc);
    return`<td class="num-td">
      <div style="display:flex;align-items:center;gap:4px;justify-content:flex-end;flex-wrap:wrap;">
        <span style="font-size:0.75rem;white-space:nowrap;">1&nbsp;<strong>${destCurr}</strong>&nbsp;=</span>
        <input type="text" inputmode="decimal" class="num-input dt-fx-inp" data-ci="${i}" data-unit="${fc}" data-min="0" data-max="1000000000"
          value="${curCustomFx!=null?fmtFx(curCustomFx):''}"
          placeholder="${defFx}"
          style="width:80px;padding:4px 6px;font-size:0.78rem;"/>
        <span style="font-size:0.75rem;font-family:'DM Mono',monospace;"><strong>${fc}</strong></span>
      </div>
      <div class="sub-num" style="text-align:right;margin-top:2px;">Default: ${defFx} ${fc}</div>
    </td>`;
  }).join('');

  let thAdd=`<th><button class="btn-add" id="addCityBtn">+ City</button></th>`;

  // Target toggle. The goal itself lives in the mode card at the top of the
  // page (#goalRow), which is on screen in both modes — a second copy here
  // would be the same state under two labels, and the two would drift apart.
  const goalHtml=S.goal==='earn'?`<div style="margin-bottom:14px;">
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
      <span style="font-size:0.85rem;color:var(--muted);">Target:</span>
      <div class="seg-group" id="dtTargetGroup">
        <button class="seg-btn ${S.savingsTarget==='ratio'?'active':''}" type="button" aria-pressed="${S.savingsTarget==='ratio'}" data-val="ratio">Savings ratio</button>
        <button class="seg-btn ${S.savingsTarget==='nominal'?'active':''}" type="button" aria-pressed="${S.savingsTarget==='nominal'}" data-val="nominal">Nominal savings</button>
      </div>
    </div>
  </div>`:'';

  const cf=!!S.customFreq;
  const incFreq=validPeriod(S.detailIncomeFreq), savFreq=savingsFreq();
  const incLabel=cf?`<br><select class="freq-sel" id="dtIncomeFreq" aria-label="Net income frequency">${unitOptions('',incFreq)}</select>`:'';
  const savLabel=cf?`<br><select class="freq-sel" id="dtSavingsFreq" aria-label="Savings frequency">${unitOptions('',savFreq)}</select>`:'';

  // Salary row
  let salFrom=`<td><div class="input-wrap"><span class="curr-tag" style="font-size:0.78rem;">${fc}</span><input type="text" inputmode="decimal" class="num-input" id="dt_fs" data-min="0" data-max="100000000000" value="${formatMoneyValue(S.detailFromSalary)||''}" placeholder="0" style="width:110px;"/></div>${gitcHint(fromCity,'gross',0,true)}</td>`;
  let salTos=toCities.map((tc,i)=>{
    const curr=tc?tc.currency:'—';
    if(S.goal==='earn'){
      // Worked out a month at a time, shown in the Net Income period.
      const reqM=calcReqSal(i,fromCity,tc);
      const req=reqM==null?null:reqM/incomeMult();
      const why=(req==null&&fromCity&&tc)?` <span class="tip-icon" data-tip="${reqSalNoteDetail(i,fromCity,tc)}">?</span>`:'';
      return`<td class="num-td"><div class="req-cell"><span class="req-val">${fmtC(req,curr)}</span><span class="req-meta"><span class="sub-num">required${why}</span>${reqM!=null&&reqM>0?gitcHint(tc,'need',reqM,true):''}</span></div></td>`;
    }
    return`<td><div class="input-wrap"><span class="curr-tag" style="font-size:0.78rem;">${curr}</span><input type="text" inputmode="decimal" class="num-input dt-to-sal" data-ci="${i}" data-min="0" data-max="100000000000" value="${formatMoneyValue(S.detailToSalaries[i])||''}" placeholder="0" style="width:100px;"/></div>${gitcHint(tc,'gross',0,true)}</td>`;
  }).join('');

  // Expense rows
  let expRows=S.detailRows.map((row,ri)=>{
    const cat=CATS.find(c=>c.id===row.catId)||CATS[0];
    const fv=row.fromAmount||0;
    const unit=rowUnit(row), U=UNITS[unit];
    const unitHtml=cf?`<select class="freq-sel dt-unit" data-ri="${ri}" aria-label="${cat.label.replace(/^\S+\s/,'')} frequency">${unitOptions(row.catId,unit)}</select>
      ${U?`<div class="qty-line">
        <input type="text" inputmode="decimal" class="num-input dt-qty" data-ri="${ri}" data-min="0" data-max="100000" value="${fmtDec(rowQty(row),4)}" aria-label="${U.many} per period"/>
        <span>${U.many} a</span>
        <select class="dt-qty-per" data-ri="${ri}" aria-label="Period for ${U.many}">${periodOptions(validPeriod(row.qtyPer))}</select>
      </div>`:''}`:'';
    let cols=`<td class="cat-td">
      <div style="display:flex;align-items:center;gap:6px;">
        <select class="cat-sel" data-ri="${ri}">${CATS.map(c=>`<option value="${c.id}" ${c.id===row.catId?'selected':''}>${c.label}</option>`).join('')}</select>
        <span class="tip-icon" data-tip="${cat.tip}">?</span>
      </div>
      ${unitHtml}
    </td>
    <td><div class="input-wrap"><span class="curr-tag" style="font-size:0.78rem;">${fc}</span><input type="text" inputmode="decimal" class="num-input dt-from-exp" data-ri="${ri}" data-min="0" data-max="100000000000" value="${rowFieldValue(fv,row)||''}" placeholder="0" style="width:110px;"/></div>${fromCity?unitTotalLine(fv,fc,row):''}</td>`;

    toCities.forEach((tc,ci)=>{
      if(!tc||!fromCity){cols+=`<td class="num-td">—</td>`;return;}
      // Overrides are keyed by destination column only (they already live on the
      // row object), so they survive inserting/removing OTHER expense rows.
      const ovKey=String(ci);
      const isOv=row.overrides&&(ovKey in row.overrides);
      const cfxCi=detailFx(ci,fromCity,tc);
      const calc=convertExpense(fv,fromCity,tc,cat.index,cfxCi??null);   // null = no estimate
      const hasCalc=calc!=null&&isFinite(calc);
      const dispVal=isOv?row.overrides[ovKey]:calc;
      const backToFc=hasCalc?(cfxCi?calc*cfxCi:convertCurr(calc,tc.currency,fc)):null;
      cols+=`<td class="num-td ${isOv?'overridden':''}">
        <div style="display:flex;align-items:center;gap:4px;justify-content:flex-end;">
          <span class="curr-tag" style="font-size:0.73rem;">${tc.currency}</span>
          <input type="text" inputmode="decimal" class="num-input dt-to-exp" data-ri="${ri}" data-ci="${ci}" data-min="0" data-max="100000000000"
            value="${isOv&&dispVal!=null?rowFieldValue(dispVal,row):''}"
            placeholder="${hasCalc?(calc>0?(isUnitPrice(row)?rowFieldValue(calc,row):fmtN(calc)):'0'):'—'}"
            title="Edit to override estimate"
            style="width:90px;${isOv?'background:var(--override-bg);border-color:var(--override-border);':''}"/>
        </div>
        ${isOv?'':(hasCalc
          ?`<div class="sub-num" style="text-align:right;margin-top:2px;">≈ ${fmtRowC(backToFc,fc,row)}${renormTip(fromCity,tc,cat)}</div>`
          :`<div class="sub-num" style="text-align:right;margin-top:2px;">no data <span class="tip-icon" data-tip="${noEstimateReason(fromCity,tc,cat)}">?</span></div>`)}
        ${(isOv||hasCalc)?unitTotalLine(dispVal,tc.currency,row):''}
      </td>`;
    });

    cols+=`<td>${S.detailRows.length>1?SharedIcon.button('trash', 'Remove this row', 'rmv-row-btn', `data-ri="${ri}"`):''}</td>`;
    return`<tr data-ri="${ri}">${cols}</tr>`;
  }).join('');

  // Savings row. Worked out a month at a time, then shown in the Savings
  // period; the ratio is the same in any period.
  const fSalM=fromSalaryMonthly();
  const fSav=fSalM-fromTotalExp();
  const fRat=fSalM>0?fSav/fSalM*100:null;
  const sm=savingsMult();
  let savFrom=`<td class="num-td dt-sav-from">
    <div style="color:${fSav>=0?'var(--positive-em)':'var(--negative-em)'};font-weight:700;">${fmtC(fSav/sm,fc)}</div>
    <div class="sub-num">${fRat!=null?fmtP(fRat)+' ratio':'—'}</div>
  </td>`;
  let savTos=toCities.map((tc,ci)=>{
    if(!tc)return`<td class="num-td">—</td>`;
    const curr=tc.currency;
    const totExp=destTotalExp(ci,fromCity,tc);
    let toSal=S.goal==='earn'?calcReqSal(ci,fromCity,tc):(S.detailToSalaries[ci]||0)*incomeMult();
    const sav=(totExp==null||toSal==null)?null:toSal-totExp;
    const rat=(sav!=null&&toSal>0)?sav/toSal*100:null;
    return`<td class="num-td dt-sav" data-ci="${ci}">
      <div style="color:${sav!=null&&sav<0?'var(--negative-em)':'var(--positive-em)'};font-weight:700;">${fmtC(sav==null?null:sav/sm,curr)}</div>
      <div class="sub-num">${rat!=null?fmtP(rat)+' ratio':'—'}</div>
    </td>`;
  }).join('');

  return`
${goalHtml}
<div class="verdict" id="dt_summary"></div>
${cf?'':'<p class="unit-note">Every amount here is monthly.</p>'}
<div class="detail-scroll">
  <table class="dt">
    <thead>
      <tr>
        <th>Category</th>
        ${thFrom}
        ${thTos}
        ${thAdd}
      </tr>
    </thead>
    <tbody>
      <tr class="salary-tr">
        <td class="cat-td" style="font-weight:700;">💵 Net salary${incLabel}</td>
        ${salFrom}${salTos}
        <td></td>
      </tr>
      ${anyFx?`<tr class="fx-tr">
        <td class="cat-td">💱 FX Rate (custom)</td>
        ${fxFrom}${fxTos}
        <td></td>
      </tr>`:''}
      ${expRows}
      <tr>
        <td colspan="${3 + toCities.length}" style="padding:6px 8px;border-top:1px dashed var(--border);">
          <button class="btn-add" id="addRowBtn" style="width:100%;">+ Add expense row</button>
        </td>
      </tr>
      <tr class="savings-tr">
        <td class="cat-td">💰 Savings${savLabel}</td>
        ${savFrom}${savTos}
        <td></td>
      </tr>
    </tbody>
  </table>
</div>
<div class="util-note" style="margin-top:8px;">Drag <span class="col-grip" style="cursor:default;display:inline;padding:0;" aria-hidden="true">⠿</span> to move a city column. The first city is the From city, and every figure keeps its value when a column moves. Data in cells with <span style="display:inline-block;padding:1px 6px;background:var(--override-bg);border:1px solid var(--override-border);border-radius:3px;font-size:0.75rem;font-family:'DM Mono',monospace;">yellow background</span> has been manually overridden. Clear the field to revert to the calculated estimate.</div>`;
}


// Why a cell has no estimate, for the on-demand tooltip.
function noEstimateReason(fromCity,toCity,cat){
  const label=cat.label.replace(/^\S+\s/,'');
  if(getIdx(toCity,cat.index)==null)return`No ${label.toLowerCase()} data for ${toCity.city} in the dataset. Type your own figure to override.`;
  if(getIdx(fromCity,cat.index)==null)return`No ${label.toLowerCase()} data for ${fromCity.city} in the dataset. Type your own figure to override.`;
  if(!getRate(fromCity.currency))return`No exchange rate for ${fromCity.currency}. Type your own figure to override.`;
  if(!getRate(toCity.currency))return`No exchange rate for ${toCity.currency}. Type your own figure to override.`;
  return`No estimate available. Type your own figure to override.`;
}

// Flags a utilities estimate that had to drop a component. Renormalised, never
// filled in with a stand-in index.
function renormTip(fromCity,toCity,cat){
  if(cat.index!=='utilities')return'';
  const miss=[...new Set(idxInfo(fromCity,'utilities').missing.concat(idxInfo(toCity,'utilities').missing))];
  if(!miss.length)return'';
  const kept=UTIL_PARTS.filter(p=>!miss.includes(p[0])).map(p=>p[0]).join(' and ');
  return` <span class="tip-icon" data-tip="No ${miss.join(' or ')} price data for ${miss.some(m=>idxInfo(toCity,'utilities').missing.includes(m))?toCity.city:fromCity.city}. The estimate renormalises the remaining weights over ${kept}.">!</span>`;
}

// Total destination expenses for one column. null when any row cannot be
// estimated, so savings and required salary say "—" instead of quietly
// treating an unknown cost as zero.
// All three totals are a month's worth: each row's amount times its rowMult().
function destTotalExp(ci,fromCity,toCity){
  const customFx=detailFx(ci,fromCity,toCity);
  const ovKey=String(ci);
  let tot=0, known=true;
  S.detailRows.forEach(row=>{
    const m=rowMult(row);
    if(row.overrides&&(ovKey in row.overrides)){tot+=(row.overrides[ovKey]||0)*m;return;}
    const cat=CATS.find(c=>c.id===row.catId)||CATS[0];
    const v=convertExpense(row.fromAmount||0,fromCity,toCity,cat.index,customFx??null);
    if(v==null||!isFinite(v)){known=false;return;}
    tot+=v*m;
  });
  return known?tot:null;
}
function fromTotalExp(){return S.detailRows.reduce((s,r)=>s+(r.fromAmount||0)*rowMult(r),0);}
function fromSalaryMonthly(){return(S.detailFromSalary||0)*incomeMult();}

function reqSalNoteDetail(ci,fromCity,toCity){
  if(destTotalExp(ci,fromCity,toCity)==null)
    return`Some ${toCity.city} costs cannot be estimated, so the total is unknown. Override those cells to get a figure.`;
  if(S.savingsTarget==='ratio')
    return`With no expenses entered your savings ratio is 100% at any salary, so no single salary matches it. Add your expenses, or switch the target to nominal savings.`;
  return`No exchange rate for ${toCity.currency}, so your savings cannot be converted.`;
}

// A month's required salary. null = no single answer (see reqSalNoteDetail).
function calcReqSal(ci,fromCity,toCity){
  if(!fromCity||!toCity)return null;
  const customFx=detailFx(ci,fromCity,toCity);
  const totToExp=destTotalExp(ci,fromCity,toCity);
  if(totToExp==null)return null;
  const fSal=fromSalaryMonthly();
  const fSav=fSal-fromTotalExp();
  const fRat=fSal>0?fSav/fSal:0;
  if(S.savingsTarget==='ratio'){
    // A 100% source ratio (or zero destination expenses) is matched at ANY
    // salary, so there is no number to quote.
    if(totToExp<=0||fRat>=1)return null;
    return totToExp/(1-fRat);
  }
  const fSavInTo=customFx?fSav/customFx:convertCurr(fSav,fromCity.currency,toCity.currency);
  if(!isFinite(fSavInTo))return null;
  return totToExp+fSavInTo;
}

// ═══════════════════════════════════════════════════════════
// COLUMN DRAG (Detailed mode)
//
// The table's city columns are one list, From first: column 0 is the From
// city and column i+1 is destination i. Dragging a column reorders that list,
// and whichever city lands first becomes the From city.
//
// A move rearranges the table and changes no figure. Every cell keeps the
// value it showed, in its own city's currency:
//
//   Net Income  the new From city's income is the figure its column showed:
//               the required salary under "I need to earn", or its typed
//               income under "I can save". The old From city's income goes
//               to its new column as that column's typed income.
//   Expenses    the new From city's amounts are the figures its column
//               showed, estimate or override. Every destination cell keeps
//               its figure too: where the estimate from the new From city
//               already gives it (the usual case, as the index ratio cancels
//               through the middle city) the cell stays an estimate, and
//               where it would not (a custom rate, or an override in the new
//               From column) the figure is kept as an override.
//   FX rate     a custom rate is quoted as From currency per 1 destination
//               currency, so it is re-quoted against the new From city: the
//               same crossing rates, seen from another side. The old From
//               city's column takes the inverse of the rate that was on the
//               new From city's column.
// ═══════════════════════════════════════════════════════════
function sameFig(a,b){return Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b));}
function moveDetailColumn(from,to){
  const n=S.detailToCities.length+1;
  if(from===to||from<0||to<0||from>=n||to>=n)return;
  // perm[new column] = old column
  const perm=[...Array(n).keys()];
  perm.splice(to,0,perm.splice(from,1)[0]);

  // Everything each old column shows, read before anything changes.
  const keys=[S.detailFromKey,...S.detailToCities];
  const cities=keys.map(getCity);
  const fromCity=cities[0], fc=currOf(fromCity);
  const custom=[null,...S.detailToCities.map((_,i)=>detailFx(i,fromCity,cities[i+1]))];
  // From currency per 1 unit of each column's currency, as the table uses it.
  const rate=cities.map((c,j)=>j===0?1:(custom[j]||(c&&fromCity?marketFx(fc,c.currency):0)));
  const shown=S.detailRows.map(row=>{
    const cat=CATS.find(c=>c.id===row.catId)||CATS[0];
    return keys.map((_,j)=>{
      if(j===0)return{v:row.fromAmount||0,ov:false};
      const k=String(j-1);
      if(row.overrides&&(k in row.overrides))return{v:row.overrides[k]||0,ov:true};
      const v=(fromCity&&cities[j])?convertExpense(row.fromAmount||0,fromCity,cities[j],cat.index,custom[j]??null):null;
      return{v:(v!=null&&isFinite(v))?v:null,ov:false};
    });
  });
  const salary=keys.map((_,j)=>{
    if(j===0)return S.detailFromSalary||0;
    const typed=S.detailToSalaries[j-1]||0;
    if(S.goal!=='earn')return typed;
    const req=calcReqSal(j-1,fromCity,cities[j]);
    return req==null?typed:req/incomeMult();
  });

  // The new layout.
  const p=perm[0], rest=perm.slice(1);
  S.detailFromKey=keys[p]||'';
  S.detailToCities=rest.map(q=>keys[q]||'');
  S.detailFromSalary=salary[p];
  S.detailToSalaries=rest.map(q=>q===0?salary[0]:(S.detailToSalaries[q-1]||0));
  const nf=currOf(cities[p]);
  S.customFxDetailed=rest.map(q=>{
    if(p===0)return custom[q];                   // same From city: rates stand
    if(!custom[p]&&!custom[q])return null;       // both on the market rate already
    const c=cities[q];
    if(!c||!cities[p]||!rate[p]||!rate[q])return null;
    const r=rate[q]/rate[p];
    if(!isFinite(r)||r<=0)return null;
    const def=marketFx(nf,c.currency);
    return(def&&sameFig(r,def))?null:r;
  });
  S.detailRows.forEach((row,ri)=>{
    const sp=shown[ri][p];
    row.fromAmount=sp.v==null?0:sp.v;
    row.overrides={};
  });
  pruneCustomFx();

  // Each destination cell keeps its figure: an override where the estimate
  // from the new From city would not give it back.
  const nFrom=getCity(S.detailFromKey);
  S.detailRows.forEach((row,ri)=>{
    const cat=CATS.find(c=>c.id===row.catId)||CATS[0];
    rest.forEach((q,j)=>{
      const old=shown[ri][q];
      if(old.v==null&&!old.ov)return;
      const c=getCity(S.detailToCities[j]);
      const est=(nFrom&&c)?convertExpense(row.fromAmount,nFrom,c,cat.index,detailFx(j,nFrom,c)??null):null;
      if(old.ov||est==null||!isFinite(est)||!sameFig(est,old.v))row.overrides[String(j)]=old.v;
    });
  });
}

function wireDetail(fromCity,toCities){
  // From picker — a custom rate is quoted in the FROM currency, so changing that
  // currency invalidates every custom rate. Clear them instead of just hiding
  // the row, or a stale rate keeps dividing into the results unseen.
  buildCityPicker('dtFromPicker',S.detailFromKey,key=>{
    const prevCurr=currOf(getCity(S.detailFromKey));
    S.detailFromKey=key;
    if(currOf(getCity(key))!==prevCurr)S.customFxDetailed=S.detailToCities.map(()=>null);
    pruneCustomFx();
    renderDetailArea();
  });

  // To pickers — a cell override is an amount in the destination currency, so
  // it is cleared when that column changes currency (never relabelled).
  toCities.forEach((_,i)=>{
    const pickerId=`dtToPicker${i}`;
    if(document.getElementById(pickerId)){
      buildCityPicker(pickerId,S.detailToCities[i],key=>{
        const prevCurr=currOf(getCity(S.detailToCities[i]));
        S.detailToCities[i]=key;
        S.customFxDetailed[i]=null;
        if(currOf(getCity(key))!==prevCurr)clearColOverrides(i);
        renderDetailArea();
      });
    }
  });

  // Add city — keep the per-destination arrays the same length as the city list
  // so custom rates and overrides stay keyed to their own column.
  const acBtn=document.getElementById('addCityBtn');
  if(acBtn)acBtn.addEventListener('click',()=>{S.detailToCities.push('');S.detailToSalaries.push(0);S.customFxDetailed.push(null);renderDetailArea();});

  // Remove city
  document.querySelectorAll('.rmv-city-btn').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const ci=+btn.dataset.ci;
      S.detailToCities.splice(ci,1); S.detailToSalaries.splice(ci,1); S.customFxDetailed.splice(ci,1);
      // Overrides are keyed by destination column — drop the removed column and
      // shift the higher columns down one.
      S.detailRows.forEach(r=>{const nb={};Object.entries(r.overrides||{}).forEach(([k,v])=>{const oci=Number(k);if(oci!==ci)nb[String(oci>ci?oci-1:oci)]=v;});r.overrides=nb;});
      renderDetailArea();
    });
  });

  // Add expense row
  const arBtn=document.getElementById('addRowBtn');
  if(arBtn)arBtn.addEventListener('click',()=>{S.detailRows.push({catId:'other',fromAmount:0,overrides:{}});renderDetailArea();});

  // Remove expense row
  document.querySelectorAll('.rmv-row-btn').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const ri=+btn.dataset.ri;
      if(S.detailRows.length>1){S.detailRows.splice(ri,1);renderDetailArea();}
    });
  });

  // Cat selects. A unit the new category does not offer (a price per meal on
  // a groceries row) goes back to a month first, so the money carries over.
  document.querySelectorAll('.cat-sel').forEach(sel=>{
    sel.addEventListener('change',()=>{
      const row=S.detailRows[+sel.dataset.ri];
      if(!unitAllowed(sel.value,rowUnit(row)))setRowUnit(row,'monthly');
      if(row.prevUnit&&!unitAllowed(sel.value,row.prevUnit))delete row.prevUnit;
      row.catId=sel.value;
      renderDetailArea();
    });
  });

  // Custom frequency: a row's unit, a unit price's quantity and its period
  document.querySelectorAll('.dt-unit').forEach(sel=>{
    sel.addEventListener('change',()=>{setRowUnit(S.detailRows[+sel.dataset.ri],sel.value);renderDetailArea();});
  });
  document.querySelectorAll('.dt-qty').forEach(inp=>{
    inp.addEventListener('input',()=>{
      SharedFmt.liveFormat(inp,{maxDecimals:4});
      S.detailRows[+inp.dataset.ri].qty=Math.max(0,parseNum(inp.value));
    });
    inp.addEventListener('blur',()=>{renderDetailArea();});
  });
  document.querySelectorAll('.dt-qty-per').forEach(sel=>{
    sel.addEventListener('change',()=>{setRowQtyPer(S.detailRows[+sel.dataset.ri],sel.value);renderDetailArea();});
  });
  const incSel=document.getElementById('dtIncomeFreq');
  if(incSel)incSel.addEventListener('change',()=>{setIncomeFreq(incSel.value);renderDetailArea();});
  const savSel=document.getElementById('dtSavingsFreq');
  if(savSel)savSel.addEventListener('change',()=>{S.detailSavingsFreq=validPeriod(savSel.value);renderDetailArea();});

  // From expense inputs
  document.querySelectorAll('.dt-from-exp').forEach(inp=>{
    const row=S.detailRows[+inp.dataset.ri];
    inp.addEventListener('input', () => { liveMoney(inp, isUnitPrice(row)?UNIT_FMT:MONEY_FMT); row.fromAmount = parseNum(inp.value); });
    inp.addEventListener('blur', () => { renderDetailArea(); });
  });

  // To expense inputs (override)
  document.querySelectorAll('.dt-to-exp').forEach(inp=>{
    inp.addEventListener('input',()=>{ liveMoney(inp, isUnitPrice(S.detailRows[+inp.dataset.ri])?UNIT_FMT:MONEY_FMT); });
    inp.addEventListener('change',()=>{
      const ri=+inp.dataset.ri, ci=+inp.dataset.ci;
      const key=String(ci);
      if(!S.detailRows[ri].overrides)S.detailRows[ri].overrides={};
      const v=parseNum(inp.value);
      if(inp.value===''||inp.value.replace(/,/g,'').trim()===''){delete S.detailRows[ri].overrides[key];}
      else{S.detailRows[ri].overrides[key]=v;}
      renderDetailArea();
    });
    inp.addEventListener('blur', e => { formatMoneyInput(e.target); });
  });

  // FX rate inputs (per destination)
  document.querySelectorAll('.dt-fx-inp').forEach(inp=>{
    inp.addEventListener('input',()=>{
      const ci=+inp.dataset.ci;
      const raw=String(inp.value).replace(/,/g,'').trim();
      const v=parseFloat(raw);
      S.customFxDetailed[ci]=(isFinite(v)&&v>0)?v:null;
      if(persist)persist.schedule();
    });
    inp.addEventListener('blur',()=>{renderDetailArea();});
  });

  // From salary
  const dtfs=document.getElementById('dt_fs');
  if(dtfs) {
    dtfs.addEventListener('input', () => { liveMoney(dtfs); S.detailFromSalary = parseNum(dtfs.value); });
    dtfs.addEventListener('blur', e => { formatMoneyInput(e.target); renderDetailArea(); });
  }

  // To salaries
  document.querySelectorAll('.dt-to-sal').forEach(inp=>{
    inp.addEventListener('input', () => { liveMoney(inp); S.detailToSalaries[+inp.dataset.ci] = parseNum(inp.value); });
    inp.addEventListener('blur', e => { formatMoneyInput(e.target); renderDetailArea(); });
  });

  // Column drag: From is column 0, destination i is column i+1.
  SharedColDrag.attach(document.querySelector('#detailSec table.dt'),{
    scope:document.getElementById('analysisArea'),
    onMove:(from,to)=>{moveDetailColumn(from,to);renderDetailArea();}
  });

  // Target toggle (earn mode)
  const dtTarget=document.getElementById('dtTargetGroup');
  if(dtTarget)dtTarget.querySelectorAll('.seg-btn').forEach(btn=>{
    btn.addEventListener('click',()=>{S.savingsTarget=btn.dataset.val;renderDetailArea();});
  });
}

// Every Detailed edit redraws through here, so What this assumes is rebuilt
// with the table rather than left describing the rows as they stood before.
function renderDetailArea(){
  const area=document.getElementById('analysisArea');
  renderDetailed(area);
  renderAssumptions();
}

// ═══════════════════════════════════════════════════════════
// GLOBAL TOGGLE WIRING
// ═══════════════════════════════════════════════════════════
function wireGlobalToggles(){
  function wireGroup(groupId, stateKey){
    const grp=document.getElementById(groupId);
    if(!grp)return;
    grp.querySelectorAll('.seg-btn').forEach(btn=>{
      btn.addEventListener('click',()=>{
        S[stateKey]=btn.dataset.val;
        grp.querySelectorAll('.seg-btn').forEach(b=>{b.classList.toggle('active',b===btn);b.setAttribute('aria-pressed',String(b===btn));});
        render();
      });
    });
  }
  wireGroup('modeGroup','mode');
  wireGroup('goalGroup','goal');
  wireGroup('housingGroup','housing');

  const swapBtn=document.getElementById('swapCities');
  if(swapBtn)swapBtn.addEventListener('click',swapSimpleCities);

  const fchk=document.getElementById('customFreqChk');
  if(fchk)fchk.addEventListener('change',()=>{setCustomFreq(fchk.checked);render();});
}

// ═══════════════════════════════════════════════════════════
// SWAP (simple mode)
// Turns the comparison around: the destination becomes home and home becomes
// the destination. Everything that is tied to a side travels with it — the two
// salaries swap, and the FX inputs are inverted rather than dropped, since both
// are quoted as fromCurr per 1 toCurr and that direction has just flipped.
//
// The monthly expense has no counterpart to trade with, so it takes the
// estimate the tool was already showing for the destination: the figure in the
// "Est. Monthly Expenses" box becomes the typed expense for the new source
// city. It is the tool's own answer, in the right currency, and a better start
// than a stale number under a new currency tag. It stays editable, and it is
// left alone when the estimate is not computable.
// ═══════════════════════════════════════════════════════════
function swapSimpleCities(){
  const est=estDestExpense(getCity(S.fromKey),getCity(S.toKey),S.fromExpense||0);
  if(isFinite(est))S.fromExpense=Math.round(est);

  const k=S.fromKey; S.fromKey=S.toKey; S.toKey=k;
  const sal=S.fromSalary; S.fromSalary=S.toSalary; S.toSalary=sal;

  const cfx=Number(S.customFxSimple);
  S.customFxSimple=(isFinite(cfx)&&cfx>0)?1/cfx:null;

  // The shock is a % move in the destination currency's strength, so the same
  // scenario seen from the other side is the reciprocal multiplier.
  const pct=fxShockPct();
  if(pct){
    const inv=(1/(1+pct/100)-1)*100;
    S.fxShock=Math.max(-FX_SHOCK_LIMIT,Math.min(FX_SHOCK_LIMIT,Math.round(inv)));
  }

  buildCityPicker('fromPicker',S.fromKey,key=>{S.fromKey=key;S.customFxSimple=null;render();});
  buildCityPicker('toPicker',S.toKey,key=>{S.toKey=key;S.customFxSimple=null;render();});
  render();
}

// Nothing to swap until at least one side is set.
function syncSwapButton(){
  const btn=document.getElementById('swapCities');
  if(btn)btn.disabled=!(S.fromKey||S.toKey);
}

// ═══════════════════════════════════════════════════════════
// GUIDED-TOUR DEMO DATA
// The guided tour (tour.js) calls these so each step spotlights a
// populated result, the Jakarta to Perth example the tour narrates,
// instead of an empty "select a city" placeholder. The seed always
// applies: the tour names those two cities out loud, so leaving a
// different pair on screen would contradict what the step just said.
// ═══════════════════════════════════════════════════════════
function findCityKey(name, country){
  if(!CITIES.length) return '';
  const lc=name.toLowerCase(), lcc=country?country.toLowerCase():'';
  const m = CITIES.find(c=>c.city.toLowerCase()===lc && c.country.toLowerCase()===lcc)
         || CITIES.find(c=>c.city.toLowerCase()===lc)
         || CITIES.find(c=>c.city.toLowerCase().includes(lc));
  return m ? cityKey(m) : '';
}
// Push mode/goal/housing from S back onto their segmented buttons. Used by
// the demo seeds, by the tour's restore, and by the mini-cache restore.
function syncSegButtons(){
  ['mode','goal','housing'].forEach(key=>{
    const grp=document.getElementById(key+'Group');
    if(grp) grp.querySelectorAll('.seg-btn').forEach(b=>{
      b.classList.toggle('active', b.dataset.val===S[key]);
      b.setAttribute('aria-pressed', String(b.dataset.val===S[key]));
    });
  });
  const fchk=document.getElementById('customFreqChk');
  if(fchk) fchk.checked=!!S.customFreq;
}
function seedSimpleDemo(){
  S.mode='simple';
  S.fromKey=findCityKey('Jakarta','Indonesia');
  S.toKey=findCityKey('Perth','Australia');
  S.fromSalary=20000000; S.fromExpense=12000000; S.toSalary=6500;
  S.customFxSimple=null; S.fxShock=0;
  buildCityPicker('fromPicker',S.fromKey,key=>{S.fromKey=key;S.customFxSimple=null;render();});
  buildCityPicker('toPicker',S.toKey,key=>{S.toKey=key;S.customFxSimple=null;render();});
  syncSegButtons();
  render();
}
function seedDetailedDemo(){
  S.mode='detailed';
  S.detailFromKey=findCityKey('Jakarta','Indonesia');
  S.detailToCities=[findCityKey('Perth','Australia')];
  S.detailFromSalary=20000000;
  S.detailToSalaries=[6500];
  S.detailRows=[
    {catId:'rent',      fromAmount:5000000, overrides:{}},
    {catId:'groceries', fromAmount:2500000, overrides:{}},
    {catId:'eating_out',fromAmount:1500000, overrides:{}},
    {catId:'utilities', fromAmount:1000000, overrides:{}},
  ];
  S.customFxDetailed=[null];
  // The tour narrates monthly figures, so the demo is the plain monthly table.
  S.customFreq=false; S.detailIncomeFreq='monthly'; S.detailSavingsFreq='monthly'; S.detailPrevIncomeFreq=null;
  syncSegButtons();
  render();
}
// The seeds above overwrite whatever was on screen, so the tour also gets a
// way to put the user's own comparison back when it finishes. Returning null
// means they had not picked a city yet, and the demo can simply stay.
function tourSaveState(){
  const hasInput = !!(S.fromKey || S.toKey || S.detailFromKey ||
                      S.detailToCities.some(Boolean));
  return hasInput ? JSON.parse(JSON.stringify(S)) : null;
}
function tourRestoreState(snap){
  Object.keys(S).forEach(k=>{ delete S[k]; });
  Object.assign(S, JSON.parse(JSON.stringify(snap)));
  buildCityPicker('fromPicker',S.fromKey,key=>{S.fromKey=key;S.customFxSimple=null;render();});
  buildCityPicker('toPicker',S.toKey,key=>{S.toKey=key;S.customFxSimple=null;render();});
  syncSegButtons();
  render();
}
// ═══════════════════════════════════════════════════════════
// QUICK START
// Each scenario opens the Detailed table on one home city and its regional
// peers, with the goal set to "I need to earn" and the target to the savings
// ratio, so the Net Income row answers one question: what each destination
// must pay to save the same share of pay as home does.
//
// Every figure is monthly, net of tax, in the home city's currency, and a
// plausible single professional's budget there. Each budget leaves a round
// savings ratio (20, 25, 30 or 40%) so the target reads at a glance. Rows the
// home city's people rarely pay (fuel in Singapore, New York, London or Tokyo,
// where most commute by train) are left out rather than set to zero.
// ═══════════════════════════════════════════════════════════
const QUICK_START={
  'sg-au':{from:['Singapore','Singapore'],to:[['Sydney','Australia'],['Melbourne','Australia'],['Brisbane','Australia'],['Perth','Australia']],
    salary:8000,       rows:[['rent',3500],['groceries',600],['eating_out',700],['utilities',200],['other',1000]]},
  'sea':{from:['Jakarta','Indonesia'],to:[['Kuala Lumpur','Malaysia'],['Bangkok','Thailand'],['Ho Chi Minh City','Vietnam']],
    salary:25000000,   rows:[['rent',7000000],['groceries',3000000],['eating_out',2500000],['utilities',1200000],['fuel',800000],['other',3000000]]},
  'us':{from:['New York, NY','United States'],to:[['San Francisco, CA','United States'],['Seattle, WA','United States'],['Austin, TX','United States']],
    salary:8500,       rows:[['rent',4000],['groceries',600],['eating_out',700],['utilities',200],['other',1300]]},
  'eu':{from:['London','United Kingdom'],to:[['Paris','France'],['Amsterdam','Netherlands'],['Berlin','Germany']],
    salary:4500,       rows:[['rent',2100],['groceries',350],['eating_out',400],['utilities',250],['other',500]]},
  'me':{from:['Dubai','United Arab Emirates'],to:[['Abu Dhabi','United Arab Emirates'],['Doha','Qatar'],['Riyadh','Saudi Arabia']],
    salary:30000,      rows:[['rent',9000],['groceries',2000],['eating_out',2000],['utilities',800],['fuel',400],['other',3800]]},
  'ea':{from:['Tokyo','Japan'],to:[['Seoul','South Korea'],['Hong Kong','Hong Kong (China)'],['Shanghai','China']],
    salary:450000,     rows:[['rent',140000],['groceries',50000],['eating_out',45000],['utilities',15000],['other',65000]]},
};
// Exact city and country only: London, Canada must never stand in for London.
function exactCityKey(name,country){
  const c=CITIES.find(x=>x.city===name&&x.country===country);
  return c?cityKey(c):'';
}
// A scenario opened in Detailed also fills Simple, for a reader who switches:
// the From city and its income and spending, and the first destination.
function fillSimpleFromDetailed(){
  S.fromKey=S.detailFromKey||'';
  S.toKey=S.detailToCities.find(Boolean)||'';
  S.fromSalary=S.detailFromSalary||0;
  S.fromExpense=Math.round(fromTotalExp()*100)/100;
  const ti=S.detailToCities.indexOf(S.toKey);
  S.toSalary=ti>=0?(S.detailToSalaries[ti]||0):0;
  S.customFxSimple=null;
}
function applyQuickStart(id){
  const q=QUICK_START[id];
  if(!q||!CITIES.length)return;
  // From the defaults, so no mode, override, custom rate or simple-mode figure
  // from the comparison before survives the switch.
  Object.keys(S).forEach(k=>{delete S[k];});
  Object.assign(S,JSON.parse(JSON.stringify(S_DEFAULTS)));
  S.mode='detailed'; S.goal='earn'; S.savingsTarget='ratio';
  S.detailFromKey=exactCityKey(q.from[0],q.from[1]);
  S.detailToCities=q.to.map(t=>exactCityKey(t[0],t[1]));
  S.detailToSalaries=q.to.map(()=>0);
  S.customFxDetailed=q.to.map(()=>null);
  S.detailFromSalary=q.salary;
  S.detailRows=q.rows.map(([catId,amt])=>({catId,fromAmount:amt,overrides:{}}));
  fillSimpleFromDetailed();
  buildCityPicker('fromPicker',S.fromKey,key=>{S.fromKey=key;S.customFxSimple=null;render();});
  buildCityPicker('toPicker',S.toKey,key=>{S.toKey=key;S.customFxSimple=null;render();});
  syncSegButtons();
  document.querySelectorAll('.quick-start-btn').forEach(b=>b.classList.toggle('active',b.dataset.preset===id));
  render();
  if(persist)persist.save();
}
function wireQuickStart(){
  document.querySelectorAll('.quick-start-btn').forEach(btn=>
    btn.addEventListener('click',()=>applyQuickStart(btn.dataset.preset)));
}

// ═══════════════════════════════════════════════════════════
// AI ASSISTANT LINKS (SharedAgent in shared.js; the shared helpers are in ai-link.js)
// A chatbot's #load link opens this page on a comparison. The page has no form
// fields of its own (the whole comparison is the state S), so every key below is
// the adapter's. Each reads one piece of S and writes it, after the Quick Start
// the link names, into the same snapshot a saved file would load; nothing here
// computes a figure, and a link only ever sets inputs.
//   detail=simple|detailed  goal=save|earn  housing=include|exclude  target=ratio|nominal
//   cities=<home>,<destination>,...      matched to the page's own list by name
//   salary=<monthly net, home currency>  expense=<monthly, home currency> (Simple)
//   toSalaries=<n>,<n>,...               each destination's net salary, its own currency
//   rows=<category>:<amount>[:<unit>][:qty=<n>][:per=<period>][:to<N>=<amount>],...    Detailed rows
//   customFx=<rate>,<rate>,...  fxShock=<-20 to 20>
//   freq=<period>  incomeFreq=<period>  savingsFreq=<period>   the custom frequency (Detailed)
// Amounts are monthly unless the link names a frequency: freq, incomeFreq, savingsFreq or a row's
// own unit turns the custom frequency on, with the page's own PERIODS and UNITS as the values, and
// writes the same S fields the page's controls do. Keys are read in
// any order and applied together in patch(), so a cities list that moves the home
// city can clear the old home's figures first. Home and destination arrays are
// filled in both modes, so a reader who flips the Detail switch finds the same cities.
// ═══════════════════════════════════════════════════════════
const AGENT_WORDS = {
  detail:  {simple:'Simple', detailed:'Detailed'},
  goal:    {save:'I can save', earn:'I need to earn'},
  housing: {include:'Include housing', exclude:'Exclude housing'},
  target:  {ratio:'Savings ratio', nominal:'Nominal savings'},
};
const AGENT_ALIAS = {goal:{'can save':'save','need to earn':'earn'}, housing:{included:'include',excluded:'exclude'}};
const AGENT_MAX_DESTS = 8;
let agentIn = {};      // what the keys of this link said, until patch() applies it
let agentRes = {};     // the banner's value for each, which patch() may make fuller
let agentReadyResolve = null;
const agentReady = new Promise(r => { agentReadyResolve = r; });

function agentSplit(raw){
  const t = ColAI.decode(raw);
  return t.split(/;/.test(t) ? ';' : ',').map(s => s.trim());
}
function agentChoice(key){
  return function(raw, extra, api){
    const v = ColAI.choice(raw, AGENT_WORDS[key], AGENT_ALIAS[key]);
    if(!v){ api.error(key + ' "' + ColAI.clip(ColAI.decode(raw), 30) + '": not one of ' + Object.keys(AGENT_WORDS[key]).join(', ')); return false; }
    agentIn[key] = v;
    return agentRes[key] = {value: AGENT_WORDS[key][v]};
  };
}
// A monthly amount, 0 to the field's own ceiling.
function agentAmount(key){
  return function(raw, extra, api){
    const text = ColAI.decode(raw), n = api.number(text);
    if(!isFinite(n)){ api.error(key + ' "' + ColAI.clip(text, 30) + '": not a number'); return false; }
    const used = Math.min(ColAI.MAX_AMOUNT, Math.max(0, n));
    if(used !== n) api.clamp(key, n, used);
    agentIn[key] = Math.round(used * 100) / 100;
    return agentRes[key] = {value: ColAI.money(agentIn[key])};
  };
}
// A list that keeps its places: a blank item leaves that destination as it was. salaries are amounts
// (2 decimals); rates keep their own precision, since a rate can be 0.000055.
function agentNumbers(key, rate){
  return function(raw, extra, api){
    const items = agentSplit(raw);
    if(items.length > AGENT_MAX_DESTS) api.error(key + ': only the first ' + AGENT_MAX_DESTS + ' were used');
    const list = items.slice(0, AGENT_MAX_DESTS).map(s => {
      if(s === '') return null;
      const n = api.number(s);
      if(!isFinite(n) || n < 0 || (rate && n <= 0)){ api.error(key + ' "' + ColAI.clip(s, 20) + '": not ' + (rate ? 'a rate above 0' : 'an amount')); return null; }
      const used = Math.min(rate ? 1000000000 : ColAI.MAX_AMOUNT, n);
      if(used !== n) api.clamp(key, n, used);
      return rate ? used : Math.round(used * 100) / 100;
    });
    if(!list.some(v => v != null)) return false;
    agentIn[key] = list;
    return agentRes[key] = {value: list.map(v => v == null ? '-' : ColAI.money(v)).join(', ')};
  };
}
function agentCities(raw, extra, api){
  const r = ColAI.cities(raw, CITIES), seen = {};
  if(r.entries.length > AGENT_MAX_DESTS + 1){
    api.error('cities: only the home city and the first ' + AGENT_MAX_DESTS + ' destinations were used');
    r.entries.length = AGENT_MAX_DESTS + 1;
  }
  r.entries.forEach((e, i) => {
    if(e.status === 'none'){ api.unknown('cities.' + e.text); return; }
    if(e.status === 'ambiguous'){
      api.error('cities "' + e.text + '" fits more than one city (' + e.options.join('; ') + '): write the country too, as in "' + e.options[0] + '"');
      e.key = ''; return;
    }
    if(seen[e.key]){ api.error('cities: ' + ColAI.display(e.city) + ' is listed twice, so the second was skipped'); e.key = ''; return; }
    seen[e.key] = 1;
  });
  if(!r.entries.some(e => e.key)) return false;
  agentIn.cities = r.entries.map(e => e.key || '');
  const names = r.entries.map(e => e.key ? ColAI.display(e.city) : '');
  return agentRes.cities = {value: (names[0] ? 'From ' + names[0] : '') + (names.slice(1).filter(Boolean).length ? (names[0] ? ' to ' : 'To ') + names.slice(1).filter(Boolean).join('; ') : '')};
}
// A period as the page names it (weekly, week, per week), or null.
const AGENT_PERIOD_ALIAS = {annual:'yearly', annually:'yearly', biweekly:'fortnightly'};
function agentBare(text){ return ColAI.norm(ColAI.decode(text)).replace(/^(per|a|an|each|every) /, ''); }
function agentPeriodOf(text){ return ColAI.choice(agentBare(text), PERIODS, AGENT_PERIOD_ALIAS); }
// A row's unit: a period, or one of this category's unit prices (meal, kwh, litre, gallon, trip).
function agentUnitOf(catId, text){
  const p = agentPeriodOf(text);
  if(p) return p;
  const s = agentBare(text).replace(/^liters?$/, 'litre').replace(/^litres$/, 'litre');
  for(const k in UNITS){
    const U = UNITS[k];
    if(U.cat === catId && (ColAI.norm(k) === s || ColAI.norm(U.one) === s || ColAI.norm(U.many) === s)) return k;
  }
  return null;
}
const AGENT_PER = {weekly:'a week', fortnightly:'a fortnight', monthly:'a month', yearly:'a year'};
function agentPeriod(key){
  return function(raw, extra, api){
    const p = agentPeriodOf(raw);
    if(!p){ api.error(key + ' "' + ColAI.clip(ColAI.decode(raw), 30) + '": not one of ' + Object.keys(PERIODS).join(', ')); return false; }
    agentIn[key] = p;
    return agentRes[key] = {value: 'Per ' + PERIODS[p]};
  };
}
function agentRows(raw, extra, api){
  const r = ColAI.rows(raw, api, {dests: true, units: {unit: agentUnitOf, period: agentPeriodOf}});
  if(!r) return false;
  r.rows.forEach(row => {
    if((row.qty != null || row.per) && !(row.unit && UNITS[row.unit])){
      api.error('rows "' + ColAI.CAT_LABEL[row.catId] + '": qty and per go with a unit price (meal, kwh, litre, gallon, trip), so they were skipped');
      delete row.qty; delete row.per;
    }
  });
  agentIn.rows = r.rows;
  return agentRes.rows = {value: r.text};
}
function agentCurrency(key){ const c = getCity(key); return c ? c.currency : ''; }
// Runs last, once every key has been read: the link's pieces onto S, as the page's own controls would write them.
function agentPatch(extra, api){
  const a = agentIn, res = agentRes;
  agentIn = {}; agentRes = {};
  if(!Object.keys(a).length) return;
  const named = k => a[k] !== undefined;
  const homeBefore = extra.detailFromKey || extra.fromKey || '';

  // Cities: the home city, then up to eight destinations. A name that matched nothing keeps its place, so
  // the figures that follow still belong to the right city.
  let home, dests = [], at = {};   // at: the link's destination number (1 first) -> its place in dests
  if(named('cities')){
    home = a.cities[0] || '';
    a.cities.slice(1).forEach((k, i) => { if(k){ at[i + 1] = dests.length; dests.push(k); } });
    if(home){
      const i = dests.indexOf(home);
      if(i >= 0){ api.error('cities: ' + ColAI.display(getCity(home)) + ' is the home city, so it was not added as a destination'); dests.splice(i, 1); Object.keys(at).forEach(n => { if(at[n] === i) delete at[n]; else if(at[n] > i) at[n]--; }); }
    }
  } else {
    dests = (extra.detailToCities || []).slice();
    dests.forEach((k, i) => { if(k) at[i + 1] = i; });
  }

  // Mode: named, else Detailed when the link brings what only Detailed holds.
  // The custom frequency is Detailed's: naming a period or a row's unit asks for it.
  const freqNamed = named('freq') || named('incomeFreq') || named('savingsFreq') || (named('rows') && a.rows.some(r => r.unit));
  const many = dests.filter(Boolean).length > 1 || named('rows') || freqNamed || (named('toSalaries') && a.toSalaries.length > 1) || (named('customFx') && a.customFx.length > 1);
  extra.mode = named('detail') ? a.detail : (many || extra.mode === 'detailed' ? 'detailed' : 'simple');
  const useFreq = freqNamed && extra.mode === 'detailed';
  if(freqNamed && !useFreq) api.error('freq: the custom frequency is in Detailed only, so it was not used and the amounts are read as monthly; leave detail out or send detail=detailed');
  // incP: the period Net income is in; defP: the period of rows without their own unit; savP: the savings shown.
  const startInc = validPeriod(extra.detailIncomeFreq);
  const incP = useFreq ? (a.incomeFreq || a.freq || startInc) : 'monthly';
  const defP = useFreq && a.freq ? a.freq : 'monthly';
  const savP = useFreq ? (a.savingsFreq || (a.freq || a.incomeFreq ? incP : validPeriod(extra.detailSavingsFreq))) : 'monthly';
  const monthly = (v, p) => Math.round(v * perMonth(p) * 100) / 100;   // Simple has no frequency: its figures stay monthly
  ['goal', 'housing'].forEach(k => { if(named(k)) extra[k] = a[k]; });
  if(named('target')) extra.savingsTarget = a.target;

  if(named('cities')){
    const was = agentCurrency(homeBefore), now = agentCurrency(home);
    extra.fromKey = home; extra.toKey = dests[0] || ''; extra.customFxSimple = null;
    extra.detailFromKey = home; extra.detailToCities = dests.length ? dests : [''];
    const n = extra.detailToCities.length;
    extra.detailToSalaries = new Array(n).fill(0); extra.customFxDetailed = new Array(n).fill(null);
    extra.toSalary = 0;
    (extra.detailRows || []).forEach(r => { r.overrides = {}; });
    // A Quick Start's figures are in its own home currency: kept for another one they would be read as that
    // currency, so whatever the link does not replace is cleared.
    if(was && now && was !== now){
      const cleared = [];
      if(!named('salary') && (extra.fromSalary || extra.detailFromSalary)){ extra.fromSalary = 0; extra.detailFromSalary = 0; cleared.push('salary'); }
      if(!named('expense') && extra.fromExpense){ extra.fromExpense = 0; cleared.push('expense'); }
      if(!named('rows') && (extra.detailRows || []).some(r => r.fromAmount)){ extra.detailRows = [{catId: 'rent', fromAmount: 0, overrides: {}}]; cleared.push('rows'); }
      if(cleared.length) api.error('cities: the home city is now paid in ' + now + ', so the ' + cleared.join(' and ') + ' from the Quick Start (in ' + was + ') were cleared; send them in ' + now);
    }
  }
  // Net income moves to its new period with the money unchanged, as the page's own selector does; what the link names replaces it.
  if(useFreq && incP !== startInc){
    if(extra.detailFromSalary) extra.detailFromSalary = rescale(extra.detailFromSalary, startInc, incP);
    extra.detailToSalaries = (extra.detailToSalaries || []).map(v => v ? rescale(v, startInc, incP) : v);
  }
  if(named('salary')){ extra.fromSalary = useFreq ? monthly(a.salary, incP) : a.salary; extra.detailFromSalary = a.salary; }
  if(named('expense')){
    extra.fromExpense = useFreq ? monthly(a.expense, defP) : a.expense;
    if(extra.mode === 'detailed' && !named('rows')) api.error('expense counts only in Simple; Detailed takes its expenses as rows');
  }
  if(named('fxShock')) extra.fxShock = a.fxShock;
  if(named('rows')){
    extra.detailRows = a.rows.map(r => {
      const overrides = {};
      Object.keys(r.ov).forEach(n => {
        if(at[n] != null) overrides[String(at[n])] = r.ov[n];
        else api.error('rows "' + ColAI.CAT_LABEL[r.catId] + '": to' + n + ' is not a destination');
      });
      const row = {catId: r.catId, fromAmount: r.amount, overrides, unit: 'monthly', qtyPer: 'monthly'};
      const u = useFreq ? (r.unit || defP) : 'monthly';
      row.unit = u;
      if(UNITS[u]){   // a unit price: how many, and in what period, as the page's own unit selector starts them
        row.qtyUnit = u; row.qty = r.qty != null ? r.qty : UNITS[u].qty; row.qtyPer = r.per || UNITS[u].per;
      }
      return row;
    });
  }
  if(useFreq){ extra.customFreq = true; extra.detailIncomeFreq = incP; extra.detailSavingsFreq = savP; }
  const perDest = (key, put) => {
    a[key].forEach((v, i) => {
      if(v == null) return;
      if(at[i + 1] == null){ api.error(key + ': figure ' + (i + 1) + ' has no destination ' + (i + 1) + ' to belong to'); return; }
      put(at[i + 1], v);
    });
  };
  if(named('toSalaries')) perDest('toSalaries', (j, v) => {
    if(!Array.isArray(extra.detailToSalaries)) extra.detailToSalaries = [];
    extra.detailToSalaries[j] = v; if(j === 0) extra.toSalary = useFreq ? monthly(v, incP) : v;
  });
  if(named('customFx')) perDest('customFx', (j, v) => {
    if(!Array.isArray(extra.customFxDetailed)) extra.customFxDetailed = [];
    extra.customFxDetailed[j] = v; if(j === 0) extra.customFxSimple = v;
  });

  // The banner names the money: the home currency for the home figures, each destination's for its own.
  const hc = agentCurrency(extra.mode === 'detailed' ? extra.detailFromKey : extra.fromKey);
  const month = (r, p) => { if(r) r.value = (hc ? hc + ' ' : '') + r.value + ' ' + AGENT_PER[p]; };
  month(res.salary, incP); month(res.expense, defP);
  ['freq', 'incomeFreq', 'savingsFreq'].forEach(k => { if(res[k] && !useFreq) res[k].value += ' (not used in Simple)'; });
  if(useFreq && res.rows){
    const unitText = (r, u) => {
      if(!UNITS[u]) return AGENT_PER[u];
      const U = UNITS[u];
      return 'a ' + U.one + ' (' + ColAI.money(r.qty != null ? r.qty : U.qty) + ' ' + AGENT_PER[r.per || U.per] + ')';
    };
    res.rows.value = a.rows.map(r => ColAI.CAT_LABEL[r.catId] + ' ' + ColAI.money(r.amount) + ' ' + unitText(r, r.unit || defP)).join(', ');
  }
  const nameOf = j => { const c = getCity(dests[j]); return c ? c.city : 'destination ' + (j + 1); };
  if(res.toSalaries) res.toSalaries.value = a.toSalaries.map((v, i) => v == null || at[i + 1] == null ? null :
    nameOf(at[i + 1]) + ' ' + agentCurrency(dests[at[i + 1]]) + ' ' + ColAI.money(v)).filter(Boolean).join('; ') + ' ' + AGENT_PER[incP];
  if(res.customFx) res.customFx.value = a.customFx.map((v, i) => v == null || at[i + 1] == null ? null :
    '1 ' + agentCurrency(dests[at[i + 1]]) + ' = ' + ColAI.money(v) + ' ' + hc).filter(Boolean).join('; ');
  if(res.fxShock) res.fxShock.value = (a.fxShock > 0 ? '+' : '') + a.fxShock + '%';
}
const AGENT_LABELS = {
  detail: ['Detail', 'modeGroup'], goal: ['I want to know how much', 'goalGroup'], housing: ['As part of my expenses', 'housingGroup'],
  target: ['Target', 'analysisArea'], cities: ['Cities', () => S.mode === 'simple' ? 'simpleCityCard' : 'analysisArea'],
  salary: ['Net salary', 'analysisArea'], expense: ['Expenses', 'analysisArea'], toSalaries: ['Net salary in each destination', 'analysisArea'],
  rows: ['Expense rows', 'analysisArea'], customFx: ['Custom exchange rates', () => S.mode === 'simple' ? 'simpleFxCard' : 'analysisArea'],
  fxShock: ['What if the destination currency moves', 'simpleFxCard'],
  freq: ['At a custom frequency', 'freqRow'], incomeFreq: ['Net income frequency', 'analysisArea'], savingsFreq: ['Savings frequency', 'analysisArea']
};
if(window.SharedAgent) SharedAgent.register({
  tool: 'costofliving-comparator',
  // The data loads after the page does, and the mini cache starts with it.
  ready: () => Promise.race([agentReady, new Promise(r => setTimeout(r, 20000))]),
  compact: {
    detail: agentChoice('detail'), goal: agentChoice('goal'), housing: agentChoice('housing'), target: agentChoice('target'),
    cities: agentCities, salary: agentAmount('salary'), expense: agentAmount('expense'),
    toSalaries: agentNumbers('toSalaries', false), rows: agentRows,
    customFx: agentNumbers('customFx', true),
    freq: agentPeriod('freq'), incomeFreq: agentPeriod('incomeFreq'), savingsFreq: agentPeriod('savingsFreq'),
    fxShock: function(raw, extra, api){
      const n = api.number(ColAI.decode(raw));
      if(!isFinite(n)){ api.error('fxShock "' + ColAI.clip(ColAI.decode(raw), 20) + '": not a number'); return false; }
      const used = Math.max(-FX_SHOCK_LIMIT, Math.min(FX_SHOCK_LIMIT, Math.round(n)));
      if(used !== n && Math.abs(n - used) >= 1) api.clamp('fxShock', n, used);
      agentIn.fxShock = used;
      return agentRes.fxShock = {value: String(used)};
    }
  },
  patch: agentPatch,
  describe: function(key){
    const d = Object.prototype.hasOwnProperty.call(AGENT_LABELS, key) ? AGENT_LABELS[key] : null;
    return d ? {label: d[0], el: document.getElementById(typeof d[1] === 'function' ? d[1]() : d[1])} : null;
  }
});

/* What the docs print for each Quick Start (_ref/agent-lib.mjs, colQuickStarts), built from the same
   data the buttons use. The city names are the shortest ones that find the city again. */
window.COL_QS = {
  keys: Object.keys(QUICK_START),
  ready: agentReady,
  link: function(key){
    const q = QUICK_START[key];
    if(!q || !CITIES.length) return null;
    const name = t => { const c = CITIES.find(x => x.city === t[0] && x.country === t[1]); return c ? ColAI.label(c, CITIES) : t[0]; };
    return {
      detail: 'detailed', goal: 'earn', target: 'ratio', salary: String(q.salary),
      cities: [q.from].concat(q.to).map(name).join(','),
      rows: q.rows.map(r => r[0] + ':' + r[1]).join(',')
    };
  }
};
/* The checks type into the page the way a reader would (_ref/agent-check.mjs): the two figures a link
   names that have a number box once cities are picked. */
window.__COL_AGENT = {
  get: function(key){
    return String(key === 'salary' ? (S.mode === 'detailed' ? S.detailFromSalary : S.fromSalary) : key === 'expense' ? S.fromExpense : '');
  },
  set: function(key, value){
    const v = parseNum(value);
    if(key === 'salary'){ if(S.mode === 'detailed') S.detailFromSalary = v; else S.fromSalary = v; }
    else if(key === 'expense') S.fromExpense = v;
    render();
  }
};

window.__COL_TOUR = {
  seedSimple: seedSimpleDemo, seedDetailed: seedDetailedDemo,
  saveState: tourSaveState, restoreState: tourRestoreState
};

// ═══════════════════════════════════════════════════════════
// FROM THE GLOBAL INCOME TAX CALCULATOR
// The calculator's verdict links here (colLink in global-income-tax-calculator/
// script.js) with each job's net pay, a month in its own currency:
//   #from=gitc&cities=<city|country>;<city|country>...&nets=<n>;<n>...
// The first city is From, the rest are destinations. It opens Detailed on
// "I can save" and a starting budget for From of 30% rent, 10% groceries,
// 10% eating out and 30% other, a 20% savings ratio, which the table carries
// to each destination at its prices. The hash leaves the address so a reload
// keeps the reader's own edits. A city not in the data, a repeat or a figure
// that is not a positive number is skipped, never thrown on.
// ═══════════════════════════════════════════════════════════
const GITC_BUDGET=[['rent',0.30],['groceries',0.10],['eating_out',0.10],['other',0.30]];
function openFromCalculator(){
  const h=location.hash||'';
  if(!/^#from=gitc(&|$)/.test(h))return;
  window.__COL_FROM_GITC=true;
  try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}
  const q=new URLSearchParams(h.slice(1));
  const keys=String(q.get('cities')||'').split(';'), nets=String(q.get('nets')||'').split(';');
  const picks=[], seen={};
  keys.slice(0,9).forEach((k,i)=>{
    const n=Number(nets[i]);
    if(!getCity(k)||seen[k]||!isFinite(n)||n<=0)return;
    seen[k]=1;
    picks.push({key:k,net:Math.round(Math.min(n,ColAI.MAX_AMOUNT)*100)/100});
  });
  if(!picks.length)return;
  const from=picks[0], dests=picks.slice(1);
  Object.keys(S).forEach(k=>{delete S[k];});
  Object.assign(S,JSON.parse(JSON.stringify(S_DEFAULTS)));
  S.mode='detailed'; S.goal='save'; S.housing='include'; S.savingsTarget='ratio';
  S.detailFromKey=from.key;
  S.detailFromSalary=from.net;
  S.detailToCities=dests.length?dests.map(d=>d.key):[''];
  S.detailToSalaries=dests.length?dests.map(d=>d.net):[0];
  S.customFxDetailed=S.detailToCities.map(()=>null);
  S.detailRows=GITC_BUDGET.map(([catId,p])=>({catId,fromAmount:Math.round(from.net*p*100)/100,overrides:{}}));
  fillSimpleFromDetailed();
  buildCityPicker('fromPicker',S.fromKey,key=>{S.fromKey=key;S.customFxSimple=null;render();});
  buildCityPicker('toPicker',S.toKey,key=>{S.toKey=key;S.customFxSimple=null;render();});
  document.querySelectorAll('.quick-start-btn').forEach(b=>b.classList.remove('active'));
  syncSegButtons();
  render();
  if(persist)persist.save();
  const name=k=>getCity(k).city;
  const note=document.createElement('div');
  note.className='from-gitc card';
  note.setAttribute('role','status');
  note.innerHTML='<span class="from-gitc-text"><strong>From the Global Income Tax Calculator.</strong> '
    +(dests.length
      ? 'Your net pay in '+escAttr(picks.map(p=>name(p.key)).join(', '))+', with '+escAttr(name(from.key))+' as From'
      : 'Your net pay in '+escAttr(name(from.key)))
    +' and a starting budget of 30% rent, 10% groceries, 10% eating out and 30% other, so you save 20% there. '
    +(dests.length?'Each row is scaled to the other cities\' prices. ':'Add a city to compare. ')
    +'Change any row to your own figures.</span>'
    +SharedIcon.button('close','Dismiss','from-gitc-close');
  note.querySelector('.from-gitc-close').addEventListener('click',()=>note.remove());
  const area=document.getElementById('analysisArea');
  area.parentNode.insertBefore(note,area);
}

// ═══════════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════════
function init(){
  S.fromKey=''; S.toKey='';
  S.detailFromKey=''; S.detailToCities=[''];

  buildCityPicker('fromPicker',S.fromKey,key=>{S.fromKey=key;S.customFxSimple=null;render();});
  buildCityPicker('toPicker',S.toKey,key=>{S.toKey=key;S.customFxSimple=null;render();});

  wireGlobalToggles();
  wireQuickStart();
  render();

  /* ── Mini cache ──────────────────────────────────────────────────────────
     The whole comparison lives in the JS state object S (selected cities,
     mode/goal/housing, salaries, custom FX and cost overrides), so persist S
     and rebuild the UI from it on revisit. */
  persist = Persist.init('costofliving-comparator', {
    onRestore: function(){
      syncSegButtons();
      buildCityPicker('fromPicker',S.fromKey,key=>{S.fromKey=key;S.customFxSimple=null;render();});
      buildCityPicker('toPicker',S.toKey,key=>{S.toKey=key;S.customFxSimple=null;render();});
      render();
    },
    extra: {
      save: function(){ return S; },
      restore: function(e){ if(e && typeof e==='object') Object.assign(S, e); }
    }
  });
  SharedScenario.mount('.quick-start-row', { tool: 'costofliving-comparator', persist: persist });
  openFromCalculator();
  agentReadyResolve();   // a #load link waits for the data, the pickers and the mini cache
}

loadData().catch(err=>{
  console.error(err);
  const area=document.getElementById('analysisArea');
  if(area)area.innerHTML='<div class="card placeholder"><div>The cost of living data could not load. Check your connection and reload the page.</div></div>';
});
})();
